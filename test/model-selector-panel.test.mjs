import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

function readSliderCss() {
  const source = fs.readFileSync(path.join(ROOT, 'vendor/effort-slider/upstream-client.js'), 'utf8');
  const literal = source.match(/var SLIDER_CSS = ("(?:\\.|[^"\\])*");/);
  assert.ok(literal, 'SLIDER_CSS string literal must remain readable');
  return JSON.parse(literal[1]);
}

test('Issue #257 / beta.4: outer glass shell & inner model panel share unified 368px width without protruding overflow', () => {
  const css = readSliderCss();

  // 1. Outer visible glass overlay shell owns the fixed compact width via min/max clamp (defeats Tailwind v4 @layer utilities !w-max & max-w-80)
  const shellRule = css.match(
    /html \[data-ces-panel-shell='1'\],html \.agy-overlay\[data-ag-cs-model-overlay='1'\]\{([^}]+)\}/
  );
  assert.ok(shellRule, 'outer model overlay shell width rule must exist');
  const shellDecls = shellRule[1];
  assert.match(shellDecls, /(?:^|;)width:min\(368px,calc\(100vw - 24px\)\)!important(?:;|$)/);
  assert.match(shellDecls, /(?:^|;)min-width:min\(368px,calc\(100vw - 24px\)\)!important(?:;|$)/);
  assert.match(shellDecls, /(?:^|;)max-width:min\(368px,calc\(100vw - 24px\)\)!important(?:;|$)/);
  assert.match(shellDecls, /(?:^|;)box-sizing:border-box!important(?:;|$)/);
  // Issue #410: outer overlay shell must NOT set overflow-x:clip!important so nested Floating UI submenus (e.g. View Usage) escape freely
  assert.equal(shellDecls.includes('overflow-x:clip'), false, 'outer model overlay shell must not clip nested Floating UI submenus (#410)');
  assert.equal(shellDecls.includes('overflow-x:hidden'), false, 'outer model overlay shell must not hide nested Floating UI submenus (#410)');

  // 2. Standalone panel fallback keeps the same compact 368px clamp when no separate shell exists
  const panelRule = css.match(/\[data-testid='model-selector-panel'\]\.ces-ag-panel-enhanced\{([^}]+)\}/);
  assert.ok(panelRule, 'enhanced model panel rule must exist');
  const panelDecls = panelRule[1];
  assert.match(panelDecls, /(?:^|;)width:min\(368px,calc\(100vw - 24px\)\)!important(?:;|$)/);
  assert.match(panelDecls, /(?:^|;)min-width:min\(368px,calc\(100vw - 24px\)\)!important(?:;|$)/);
  assert.match(panelDecls, /(?:^|;)max-width:min\(368px,calc\(100vw - 24px\)\)!important(?:;|$)/);
  assert.match(panelDecls, /(?:^|;)box-sizing:border-box!important(?:;|$)/);
  assert.match(panelDecls, /(?:^|;)overflow-x:hidden!important(?:;|$)/);
  assert.match(panelDecls, /(?:^|;)max-height:26rem!important(?:;|$)/);

  // 3. Nested panel inside outer shell strictly fills 100% of shell content-box (0px protrusion)
  const nestedPanelRule = css.match(
    /html \[data-ces-panel-shell='1'\] \[data-testid='model-selector-panel'\]\.ces-ag-panel-enhanced,html \.agy-overlay\[data-ag-cs-model-overlay='1'\] \[data-testid='model-selector-panel'\]\.ces-ag-panel-enhanced\{([^}]+)\}/
  );
  assert.ok(nestedPanelRule, 'nested model-selector-panel must clamp to 100% of outer shell');
  assert.match(nestedPanelRule[1], /(?:^|;)width:100%!important(?:;|$)/);
  assert.match(nestedPanelRule[1], /(?:^|;)min-width:0!important(?:;|$)/);
  assert.match(nestedPanelRule[1], /(?:^|;)max-width:100%!important(?:;|$)/);

  // Must never revert to the 478px mismatch that protruded past host max-w-80
  assert.equal(css.includes('478px'), false, 'SLIDER_CSS must not hardcode 478px width');

  // 4. Menuitem rows, inner model-name containers & effort row stay clamped within 100% width
  const rowRule = css.match(/\[data-testid='model-selector-panel'\] \[role='menuitem'\]\{([^}]+)\}/);
  assert.ok(rowRule, 'model-selector-panel menuitem clamping rule must exist');
  assert.match(rowRule[1], /(?:^|;)max-width:100%(?:;|$)/);
  assert.match(rowRule[1], /(?:^|;)min-width:0(?:;|$)/);
  assert.match(rowRule[1], /(?:^|;)box-sizing:border-box(?:;|$)/);

  const labelRule = css.match(
    /\[data-testid='model-selector-panel'\] \[role='menuitem'\]>:is\(div,span\):not\(\.shrink-0\):not\(\.rounded-full\):not\(\[data-ces-has-icon='1'\]\),\[data-testid='model-selector-panel'\] \[role='menuitem'\] \[data-testid='model-selector-effort-group'\]\{([^}]+)\}/
  );
  assert.ok(labelRule, 'model-selector-panel menuitem label truncation rule must exist');
  assert.match(labelRule[1], /(?:^|;)min-width:0(?:;|$)/);
  assert.match(labelRule[1], /(?:^|;)overflow-x:clip(?:;|$)/);
  assert.match(labelRule[1], /(?:^|;)overflow-y:visible(?:;|$)/);
  assert.match(labelRule[1], /(?:^|;)text-overflow:ellipsis(?:;|$)/);

  const sectionFlexRule = css.match(/(?:^|\})\.ces-ag-section,\.ces-ag-effort-row\{([^}]+)\}/);
  assert.ok(sectionFlexRule, '.ces-ag-section,.ces-ag-effort-row layout rule must exist');
  assert.match(sectionFlexRule[1], /(?:^|;)width:100%(?:;|$)/);
  assert.match(sectionFlexRule[1], /(?:^|;)max-width:100%(?:;|$)/);
  assert.match(sectionFlexRule[1], /(?:^|;)min-width:0(?:;|$)/);

  // Preserve Antigravity 2.38.0 pointer-events, effort title ellipsis, and effort value flex-shrink:0
  const sectionRule = css.match(/(?:^|\})\.ces-ag-section\{([^}]+)\}/);
  assert.ok(sectionRule && /(?:^|;)pointer-events:auto!important(?:;|$)/.test(sectionRule[1]), '.ces-ag-section must keep pointer-events:auto!important');
  const titleRule = css.match(/\.ces-ag-effort-title\{([^}]+)\}/);
  assert.ok(
    titleRule &&
      /(?:^|;)min-width:0(?:;|$)/.test(titleRule[1]) &&
      /(?:^|;)overflow:hidden(?:;|$)/.test(titleRule[1]) &&
      /(?:^|;)text-overflow:ellipsis(?:;|$)/.test(titleRule[1]),
    '.ces-ag-effort-title must keep ellipsis truncation'
  );
  const valueRule = css.match(/\.ces-ag-effort-value\{([^}]+)\}/);
  assert.ok(valueRule && /(?:^|;)flex-shrink:0(?:;|$)/.test(valueRule[1]), '.ces-ag-effort-value must keep flex-shrink:0');

  // CSS hygiene: 0 :has(, 0 [class*=], pure ASCII
  assert.equal(css.includes(':has('), false, 'SLIDER_CSS must contain 0 :has(');
  assert.equal(/\[class[\*\^\$]=/.test(css), false, 'SLIDER_CSS must contain 0 [class*=] triggers');
  assert.equal(/[^\x00-\x7F]/.test(css), false, 'SLIDER_CSS must stay pure ASCII');
});

test('Issue #257 / beta.4 runtime: installAntigravityObserver marks and cleanly unmarks outer .agy-overlay shell', () => {
  globalThis.__agCodexEffortSliderDisableAutoBoot = true;
  const upstream = require(path.join(ROOT, 'vendor/effort-slider/upstream-client.js'));

  const nodes = [];
  function createEl(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const classes = new Set(String(opts.className || '').split(/\s+/).filter(Boolean));
    const children = [];
    const styleProps = new Map();
    const style = {
      setProperty: (k, v) => styleProps.set(String(k), String(v)),
      removeProperty: (k) => styleProps.delete(String(k)),
      getPropertyValue: (k) => styleProps.get(String(k)) || '',
    };
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      style,
      children,
      childNodes: children,
      parentNode: null,
      parentElement: null,
      isConnected: true,
      get firstChild() { return children[0] || null; },
      get firstElementChild() { return children.find((c) => c.nodeType === 1) || null; },
      get lastElementChild() { for (let i = children.length - 1; i >= 0; i--) if (children[i].nodeType === 1) return children[i]; return null; },
      get nextSibling() {
        const sibs = el.parentNode?.children || [];
        const idx = sibs.indexOf(el);
        return idx >= 0 ? sibs[idx + 1] || null : null;
      },
      get nextElementSibling() { return el.nextSibling; },
      get className() { return Array.from(classes).join(' '); },
      set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      classList: {
        add: (...ks) => ks.forEach((k) => classes.add(k)),
        remove: (...ks) => ks.forEach((k) => classes.delete(k)),
        contains: (k) => classes.has(k),
        toggle: (k, force) => (force === undefined ? (classes.has(k) ? classes.delete(k) : classes.add(k)) : force ? classes.add(k) : classes.delete(k)),
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute: (k, v) => { attrs.set(k, String(v)); },
      removeAttribute: (k) => { attrs.delete(k); },
      hasAttribute: (k) => attrs.has(k),
      appendChild(ch) {
        if (ch.parentNode) ch.parentNode.removeChild(ch);
        ch.parentNode = ch.parentElement = el;
        children.push(ch);
        return ch;
      },
      insertBefore(ch, ref) {
        if (ch.parentNode) ch.parentNode.removeChild(ch);
        ch.parentNode = ch.parentElement = el;
        const idx = children.indexOf(ref);
        if (idx >= 0) children.splice(idx, 0, ch);
        else children.push(ch);
        return ch;
      },
      removeChild(ch) {
        const idx = children.indexOf(ch);
        if (idx >= 0) children.splice(idx, 1);
        ch.parentNode = ch.parentElement = null;
        return ch;
      },
      contains(other) {
        let cur = other;
        while (cur) { if (cur === el) return true; cur = cur.parentNode; }
        return false;
      },
      matches(sel) {
        return sel.split(',').map((s) => s.trim()).some((part) => {
          if (part === '.agy-overlay') return classes.has('agy-overlay');
          if (part === '.ces-ag-panel-enhanced') return classes.has('ces-ag-panel-enhanced');
          if (part === '.ces-ag-effort-title') return classes.has('ces-ag-effort-title');
          if (part === '[role="menu"]') return attrs.get('role') === 'menu';
          const attrM = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(part);
          if (attrM) return attrM[2] === undefined ? attrs.has(attrM[1]) : attrs.get(attrM[1]) === attrM[2];
          return false;
        });
      },
      closest(sel) {
        let cur = el;
        while (cur) { if (cur.matches && cur.matches(sel)) return cur; cur = cur.parentElement; }
        return null;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const ch of n.children || []) {
            if (ch.nodeType === 1) {
              if (ch.matches(sel)) out.push(ch);
              walk(ch);
            }
          }
        };
        walk(el);
        return out;
      },
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 356, height: 28, right: 356, bottom: 28 }; },
    };
    nodes.push(el);
    return el;
  }

  const head = createEl('head');
  const body = createEl('body');
  const html = createEl('html');
  html.appendChild(head);
  html.appendChild(body);

  const shell = createEl('div', {
    className: 'agy-overlay surface-glass min-w-64 max-w-80 !w-max',
    attrs: { role: 'menu' },
  });
  const panel = createEl('div', { attrs: { 'data-testid': 'model-selector-panel' } });
  const listWrap = createEl('div');
  panel.appendChild(listWrap);
  shell.appendChild(panel);
  body.appendChild(shell);

  const subMenuOverlay = createEl('div', {
    className: 'agy-overlay surface-glass',
    attrs: { role: 'menu', 'data-testid': 'context-menu-submenu-popup' },
  });
  body.appendChild(subMenuOverlay);

  const opts = [
    { label: 'Gemini 4 Neon (Low)', modelId: 'gemini-4-neon-low', value: 1534 },
    { label: 'Gemini 4 Neon (Medium)', modelId: 'gemini-4-neon-medium', value: 1533 },
    { label: 'Gemini 4 Neon (High)', modelId: 'gemini-4-neon-high', value: 1532 },
    { label: 'Gemini 4 Neon (Extra High)', modelId: 'gemini-4-neon-xhigh', value: 1535 },
  ];
  const effortIndex = new Map([
    ['gemini-4-neon', new Map([['low', opts[0]], ['medium', opts[1]], ['high', opts[2]], ['xhigh', opts[3]]])],
  ]);
  panel.__reactFiber$test = {
    memoizedProps: {
      value: {
        effortIndex,
        modelOptions: opts,
        selectedModel: opts[2],
        setSelectedModel() {},
      },
    },
    return: {
      memoizedProps: {
        open: true,
        modelOptions: opts,
        selectedModel: opts[2],
        setIsOpen() {},
        setSelectedModel() {},
      },
      return: null,
    },
  };

  const doc = {
    documentElement: html,
    head,
    body,
    createElement: (t) => createEl(t),
    createTextNode: (t) => ({ nodeType: 3, nodeValue: String(t), textContent: String(t) }),
    getElementById: (id) => nodes.find((n) => n.getAttribute('id') === id || n.id === id) || null,
    querySelector: (sel) => html.querySelector(sel),
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    addEventListener() {},
    removeEventListener() {},
  };
  const win = {
    document: doc,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    getComputedStyle: () => ({ backgroundColor: 'rgb(11, 11, 14)' }),
  };

  const observer = upstream.installAntigravityObserver({ document: doc, window: win, MutationObserver: null });
  assert.equal(panel.classList.contains('ces-ag-panel-enhanced'), true, 'panel must get .ces-ag-panel-enhanced');
  assert.equal(shell.getAttribute('data-ces-panel-shell'), '1', 'outer .agy-overlay shell must get data-ces-panel-shell="1"');
  assert.equal(subMenuOverlay.getAttribute('data-ces-panel-shell'), null, 'sibling submenu overlay must never be marked as panel shell');
  assert.equal(body.getAttribute('data-ces-panel-shell'), null, 'body must never be marked as panel shell');

  // Stopping must remove both outer shell marker and inner enhanced class with zero leftovers
  observer.stop();
  assert.equal(shell.getAttribute('data-ces-panel-shell'), null, 'stop() must clear data-ces-panel-shell on outer shell');
  assert.equal(panel.classList.contains('ces-ag-panel-enhanced'), false, 'stop() must clear .ces-ag-panel-enhanced on panel');
});

test('Issue #278 (1): multi-trigger Effort Slider skips closed panels, syncs linked peers & independent split panes without override cross-talk', () => {
  const vm = require('node:vm');
  function createMultiTriggerEnv() {
    let timerSeq = 1;
    const timers = new Map();
    const docListeners = new Map();
    const winListeners = new Map();
    const observed = [];
    class FakeMO {
      constructor(cb) { this.cb = cb; }
      observe(target, opts) { observed.push({ inst: this, target, opts }); }
      disconnect() {}
      takeRecords() { return []; }
    }
    const splitAttrSel = (raw) => {
      const m = /^([a-z0-9-]*)((?:\.[a-z0-9_-]+)*)((?:\[[^\]=]+(?:="[^"]*")?\])*)$/i.exec(raw.trim());
      if (!m) return null;
      const cls = m[2] ? m[2].slice(1).split('.').filter(Boolean) : [];
      const attrs = [...m[3].matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)].map((a) => ({ k: a[1], v: a[2] }));
      return { tag: m[1].toUpperCase(), cls, attrs };
    };
    const matchOne = (el, sel) => {
      const sp = splitAttrSel(sel);
      if (!sp) return false;
      if (sp.tag && el.tagName !== sp.tag) return false;
      for (const c of sp.cls) if (!el.classList.contains(c)) return false;
      for (const a of sp.attrs) {
        if (a.v === undefined) { if (!el.hasAttribute(a.k)) return false; }
        else if (el.getAttribute(a.k) !== a.v) return false;
      }
      return true;
    };
    const makeNode = (tag, opts = {}) => {
      const attrs = new Map(Object.entries(opts.attrs || {}));
      const classes = new Set(String(opts.className || '').split(/\s+/).filter(Boolean));
      const children = [];
      const elListeners = new Map();
      const styleProps = new Map();
      const style = {
        color: '', opacity: '', fontWeight: '', display: '', visibility: '',
        setProperty: (k, v) => styleProps.set(String(k), String(v)),
        removeProperty: (k) => styleProps.delete(String(k)),
        getPropertyValue: (k) => styleProps.get(String(k)) || '',
      };
      const el = {
        nodeType: 1, tagName: tag.toUpperCase(), id: opts.id || '', hidden: false, disabled: false,
        style, children, childNodes: children, parentNode: null, parentElement: null,
        get isConnected() { let c = el; while (c) { if (c === doc || c === html) return true; c = c.parentNode; } return false; },
        get firstChild() { return children[0] || null; },
        get firstElementChild() { return children.find((c) => c.nodeType === 1) || null; },
        get lastElementChild() { for (let i = children.length - 1; i >= 0; i--) if (children[i].nodeType === 1) return children[i]; return null; },
        get nextSibling() { const s = el.parentNode?.children || []; const i = s.indexOf(el); return i >= 0 ? s[i + 1] || null : null; },
        get nextElementSibling() { let n = el.nextSibling; while (n && n.nodeType !== 1) n = n.nextSibling; return n || null; },
        get className() { return Array.from(classes).join(' '); },
        set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
        classList: {
          add: (...ks) => ks.forEach((k) => classes.add(k)),
          remove: (...ks) => ks.forEach((k) => classes.delete(k)),
          contains: (k) => classes.has(k),
          toggle: (k, f) => (f === undefined ? (classes.has(k) ? classes.delete(k) : classes.add(k)) : f ? classes.add(k) : classes.delete(k)),
        },
        getAttribute: (k) => (k === 'id' && el.id ? el.id : attrs.has(k) ? attrs.get(k) : null),
        setAttribute: (k, v) => { if (k === 'id') el.id = String(v); attrs.set(k, String(v)); },
        removeAttribute: (k) => { if (k === 'id') el.id = ''; attrs.delete(k); },
        hasAttribute: (k) => (k === 'id' ? Boolean(el.id) : attrs.has(k)),
        get textContent() { return children.map((c) => c.nodeType === 3 ? c.nodeValue : c.textContent).join(''); },
        set textContent(v) { children.length = 0; if (v !== '' && v !== null && v !== undefined) children.push({ nodeType: 3, nodeValue: String(v), parentNode: el }); },
        appendChild(ch) {
          if (ch.parentNode) ch.parentNode.removeChild(ch);
          ch.parentNode = ch.parentElement = el;
          children.push(ch);
          return ch;
        },
        insertBefore(ch, ref) {
          if (ch.parentNode) ch.parentNode.removeChild(ch);
          ch.parentNode = ch.parentElement = el;
          const idx = children.indexOf(ref);
          if (idx >= 0) children.splice(idx, 0, ch);
          else children.push(ch);
          return ch;
        },
        removeChild(ch) {
          const i = children.indexOf(ch);
          if (i >= 0) children.splice(i, 1);
          ch.parentNode = ch.parentElement = null;
          return ch;
        },
        remove() { el.parentNode?.removeChild(el); },
        replaceChildren(...items) {
          while (children.length) el.removeChild(children[0]);
          items.forEach((it) => el.appendChild(it));
        },
        contains(other) { let c = other; while (c) { if (c === el) return true; c = c.parentNode; } return false; },
        matches: (sel) => sel.split(',').some((p) => matchOne(el, p)),
        closest(sel) { let c = el; while (c && c.nodeType === 1) { if (c.matches(sel)) return c; c = c.parentElement; } return null; },
        querySelector: (sel) => el.querySelectorAll(sel)[0] || null,
        querySelectorAll(sel) {
          const out = [];
          const walk = (n) => {
            for (const c of n.children || []) {
              if (c.nodeType === 1) { if (c.matches(sel)) out.push(c); walk(c); }
            }
          };
          walk(el);
          return out;
        },
        addEventListener: (t, fn) => { const l = elListeners.get(t) || []; l.push(fn); elListeners.set(t, l); },
        removeEventListener: (t, fn) => { const l = elListeners.get(t); if (l) elListeners.set(t, l.filter((x) => x !== fn)); },
        dispatchEvent(ev) {
          const path = [];
          for (let c = el; c; c = c.parentNode) path.push(c);
          const eObj = Object.assign({ target: el, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} }, ev);
          for (let i = path.length - 1; i >= 0; i--) {
            const ls = docListeners.get(eObj.type);
            if (path[i] === el && docListeners.size) {}
            if (path[i].__dispatchCap) path[i].__dispatchCap(eObj);
          }
          (elListeners.get(eObj.type) || []).slice().forEach((fn) => fn(eObj));
          return !eObj.defaultPrevented;
        },
        setPointerCapture() {},
        getBoundingClientRect: () => ({ left: 10, top: 10, width: 280, height: 28, right: 290, bottom: 38 }),
        checkVisibility: () => !el.hidden && el.style.display !== 'none',
      };
      el.__dispatchCap = (eObj) => {
        if (el === doc) (docListeners.get(eObj.type) || []).slice().forEach((fn) => fn(eObj));
      };
      if (opts.text) el.textContent = opts.text;
      return el;
    };
    const html = makeNode('html');
    const head = makeNode('head');
    const body = makeNode('body');
    const doc = {
      nodeType: 9, documentElement: html, head, body, hidden: false,
      createElement: (t) => makeNode(t),
      createTextNode: (v) => ({ nodeType: 3, nodeValue: String(v), parentNode: null }),
      getElementById: (id) => html.querySelector(`[id="${id}"]`),
      querySelector: (sel) => html.querySelector(sel),
      querySelectorAll: (sel) => html.querySelectorAll(sel),
      addEventListener: (t, fn) => { const l = docListeners.get(t) || []; l.push(fn); docListeners.set(t, l); },
      removeEventListener: (t, fn) => { const l = docListeners.get(t); if (l) docListeners.set(t, l.filter((x) => x !== fn)); },
      dispatchDoc(ev) { (docListeners.get(ev.type) || []).slice().forEach((fn) => fn(ev)); },
    };
    html.parentNode = doc;
    html.appendChild(head);
    html.appendChild(body);
    const storageMap = new Map();
    const win = {
      document: doc,
      MutationObserver: FakeMO,
      addEventListener: (t, fn) => { const l = winListeners.get(t) || []; l.push(fn); winListeners.set(t, l); },
      removeEventListener: (t, fn) => { const l = winListeners.get(t); if (l) winListeners.set(t, l.filter((x) => x !== fn)); },
      setTimeout: (fn, ms) => { const id = timerSeq++; timers.set(id, { fn, ms }); return id; },
      clearTimeout: (id) => timers.delete(id),
      requestAnimationFrame: () => 1,
      cancelAnimationFrame() {},
      getComputedStyle: () => ({ backgroundColor: 'rgb(11, 11, 14)' }),
      localStorage: {
        getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: (k) => storageMap.delete(k),
      },
      __agCodexEffortSliderDisableAutoBoot: true,
    };
    doc.defaultView = win;
    const sb = {
      window: win, globalThis: win, self: win, document: doc,
      MutationObserver: FakeMO, setTimeout: win.setTimeout, clearTimeout: win.clearTimeout,
      queueMicrotask, Set, Map, WeakSet, WeakMap, Object, Array, Math, Number, String, Boolean, JSON, Date, Promise,
    };
    win.window = win; win.globalThis = win; win.self = win;
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor/effort-slider/model-sync-helper.js'), 'utf8'), sb);
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor/effort-slider/upstream-client.js'), 'utf8'), sb);
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor/effort-slider/slider-coexist.js'), 'utf8'), sb);
    return { doc, win, body, makeNode, timers, observed, docListeners, slider: win.AntigravityCodexEffortSlider, coexist: win.__agPrismEffortSlider };
  }

  const env = createMultiTriggerEnv();
  const { doc, win, body, makeNode } = env;

  const neonOpts = [
    { label: 'Gemini 4 Neon (Low)', modelId: 'g4n-l', value: 1 },
    { label: 'Gemini 4 Neon (Medium)', modelId: 'g4n-m', value: 2 },
    { label: 'Gemini 4 Neon (High)', modelId: 'g4n-h', value: 3 },
    { label: 'Gemini 4 Neon (Extra High)', modelId: 'g4n-x', value: 4 },
  ];
  const carbonOpts = [
    { label: 'Gemini 4 Carbon (Low)', modelId: 'g4c-l', value: 11 },
    { label: 'Gemini 4 Carbon (Medium)', modelId: 'g4c-m', value: 12 },
    { label: 'Gemini 4 Carbon (High)', modelId: 'g4c-h', value: 13 },
  ];
  const effortIndex = new Map([
    ['gemini-4-neon', new Map([['low', neonOpts[0]], ['medium', neonOpts[1]], ['high', neonOpts[2]], ['xhigh', neonOpts[3]]])],
    ['gemini-4-carbon', new Map([['low', carbonOpts[0]], ['medium', carbonOpts[1]], ['high', carbonOpts[2]]])],
  ]);
  const allOpts = [...neonOpts, ...carbonOpts];

  const makeTriggerSeat = (cid, initBase, initEffLbl, initOpt, onSetModel) => {
    const card = makeNode('div', { className: 'surface-composer-card', attrs: { 'data-cascade-id': cid } });
    const trig = makeNode('button', { attrs: { 'data-testid': 'model-selector-trigger' } });
    const minSpan = makeNode('span', { className: 'min-w-0' });
    minSpan.appendChild(doc.createTextNode(initBase));
    const effSpan = makeNode('span', { className: 'opacity-70', text: ` ${initEffLbl}` });
    minSpan.appendChild(effSpan);
    trig.appendChild(minSpan);
    const fiber = {
      memoizedProps: {
        conversationId: cid, placement: 'bottom', open: false, modelOptions: allOpts, selectedModel: initOpt,
        setIsOpen() {}, setSelectedModel: onSetModel, value: { effortIndex, modelOptions: allOpts, selectedModel: initOpt, setSelectedModel: onSetModel },
      },
      return: null,
    };
    trig.__reactFiber$test = fiber;
    card.appendChild(trig);
    body.appendChild(card);
    return { card, trig, minSpan, effSpan, fiber };
  };

  let sel1a = neonOpts[1], sel1b = neonOpts[1], sel2 = carbonOpts[0];
  const calls1b = [], calls2 = [];
  const p1a = makeTriggerSeat('conv-1', 'Gemini 4 Neon', 'Medium', sel1a, (o) => { sel1a = o; p1a.fiber.memoizedProps.selectedModel = p1a.fiber.memoizedProps.value.selectedModel = o; });
  const p1b = makeTriggerSeat('conv-1', 'Gemini 4 Neon', 'Medium', sel1b, (o) => { sel1b = o; calls1b.push(o.label); p1b.fiber.memoizedProps.selectedModel = p1b.fiber.memoizedProps.value.selectedModel = o; });
  const p2 = makeTriggerSeat('conv-2', 'Gemini 4 Carbon', 'Low', sel2, (o) => { sel2 = o; calls2.push(o.label); p2.fiber.memoizedProps.selectedModel = p2.fiber.memoizedProps.value.selectedModel = o; });

  // Stale closed panel MUST come before live open panel in DOM to guard against querySelector first-match bug
  const closedGhostPanel = makeNode('div', { attrs: { 'data-testid': 'model-selector-panel', 'data-state': 'closed', 'aria-hidden': 'true' } });
  const livePanel = makeNode('div', { attrs: { 'data-testid': 'model-selector-panel' } });
  const listWrap = makeNode('div');
  livePanel.appendChild(listWrap);
  const swapPanelFiber = (trigSeat) => {
    livePanel.__reactFiber$test = {
      memoizedProps: {
        conversationId: trigSeat.fiber.memoizedProps.conversationId, placement: 'menu', open: true,
        modelOptions: allOpts,
        get selectedModel() { return trigSeat.fiber.memoizedProps.selectedModel; },
        setSelectedModel: trigSeat.fiber.memoizedProps.setSelectedModel,
        setIsOpen() {},
        value: {
          effortIndex, modelOptions: allOpts,
          get selectedModel() { return trigSeat.fiber.memoizedProps.selectedModel; },
          setSelectedModel: trigSeat.fiber.memoizedProps.setSelectedModel,
        },
      },
      return: null,
    };
  };
  body.appendChild(closedGhostPanel);
  body.appendChild(livePanel);

  // 1) Closed ghost panel is skipped; pointerdown on trig1a opens livePanel for conv-1
  doc.dispatchDoc({ type: 'pointerdown', target: p1a.trig });
  swapPanelFiber(p1a);
  env.coexist.sync({ effortSliderModule: 'on', effortMemory: 'off' });

  assert.equal(env.slider.findAntigravityPanel(doc), livePanel, 'findAntigravityPanel must skip closed ghost panel');
  const rootSlider = livePanel.querySelector('.ces-root');
  assert.ok(rootSlider, 'slider must mount on open livePanel');

  // 2) Dragging slider on conv-1 trig1a to Extra High syncs BOTH linked triggers (trig1a + trig1b) while keeping conv-2 trig2 isolated
  const track = livePanel.querySelector('.ces-track');
  track.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 280, pointerId: 1 });
  track.dispatchEvent({ type: 'pointerup', button: 0, clientX: 280, pointerId: 1 });

  assert.equal(sel1a.label, 'Gemini 4 Neon (Extra High)');
  assert.equal(sel1b.label, 'Gemini 4 Neon (Extra High)', 'linked peer trig1b in same conv-1 must receive model update');
  assert.deepEqual(calls1b, ['Gemini 4 Neon (Extra High)']);
  assert.equal(p1a.effSpan.textContent.trim(), 'Extra High');
  assert.equal(p1b.effSpan.textContent.trim(), 'Extra High', 'linked peer trig1b visible text must sync to Extra High');
  assert.equal(p1b.effSpan.getAttribute('data-ces-part'), 'trigger-effort', 'linked peer trig1b must get effort color part');
  assert.ok(p1b.effSpan.style.color, 'linked peer trig1b effort color must be styled');

  assert.equal(sel2.label, 'Gemini 4 Carbon (Low)', 'independent conv-2 trig2 must NOT be overwritten by conv-1 commit');
  assert.deepEqual(calls2, []);
  assert.equal(p2.effSpan.textContent.trim(), 'Low');
  assert.equal(p2.effSpan.getAttribute('data-ces-part'), 'trigger-effort', 'independent trig2 must still receive its own effort color');

  // 3) Quickly switch to trig2 (conv-2) reusing the SAME livePanel DOM node: pending override from trig1a must NOT leak onto trig2!
  doc.dispatchDoc({ type: 'pointerdown', target: p2.trig });
  swapPanelFiber(p2);
  // Simulate slight React lag on trig1a before rescan, verify conv-2 immediately shows Carbon Low instead of conv-1 Extra High
  env.coexist.sync({ effortSliderModule: 'on', effortMemory: 'off' });
  assert.equal(livePanel.querySelector('.ces-ag-effort-value').textContent, 'Low', 'switching to conv-2 must not leak conv-1 Extra High override');

  // 4) Locking trig1a does NOT lock trig2 slider/trigger
  p1a.trig.disabled = true;
  p1a.trig.setAttribute('disabled', '');
  env.coexist.sync({ effortSliderModule: 'on', effortMemory: 'off' });
  assert.notEqual(livePanel.querySelector('.ces-root').getAttribute('aria-disabled'), 'true', 'locked conv-1 trigger must not lock conv-2 slider');

  // 5) Multi-trigger observers watch secondary triggers/composers (not just the first trigger)
  assert.equal(env.observed.some((o) => o.target === p2.trig || o.target === p2.card), true, 'observers must watch trig2 / Pane 2 composer too');

  env.coexist.destroy();
  assert.equal(livePanel.querySelector('.ces-ag-section'), null, 'destroy must remove effort slider cleanly');
  assert.equal(p1a.effSpan.getAttribute('data-ces-part'), null, 'destroy must clean trig1a attrs');
  assert.equal(p1b.effSpan.getAttribute('data-ces-part'), null, 'destroy must clean trig1b attrs');
  assert.equal(p2.effSpan.getAttribute('data-ces-part'), null, 'destroy must clean trig2 attrs');
});

test('Issue #278 (2): 2D Periodic Picker isolates per-trigger comAux badges, syncs linked peers on commit, and switches on cross-trigger long-press', () => {
  const vm = require('node:vm');
  let now = 5000;
  let timerSeq = 1;
  const timers = new Map();
  const docListeners = new Map();
  const winListeners = new Map();

  class Ev {
    constructor(type, init = {}) {
      this.type = type; this.bubbles = Boolean(init.bubbles); this.cancelable = Boolean(init.cancelable);
      this.target = init.target || null; this.key = init.key || ''; this.defaultPrevented = false;
    }
    preventDefault() { this.defaultPrevented = true; }
    stopPropagation() {}
    stopImmediatePropagation() {}
  }
  class MouseEv extends Ev {
    constructor(type, init = {}) {
      super(type, init);
      this.button = init.button ?? 0; this.clientX = init.clientX ?? 0; this.clientY = init.clientY ?? 0;
    }
  }
  class PtrEv extends MouseEv {
    constructor(type, init = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1; this.pointerType = init.pointerType || 'mouse';
    }
  }
  const origNow = Date.now;
  Date.now = () => now;
  const advance = (ms) => {
    const end = now + ms;
    while (true) {
      let next = null;
      for (const [id, t] of timers.entries()) if (t.at <= end && (!next || t.at < next.at)) next = { id, ...t };
      if (!next) break;
      now = next.at;
      timers.delete(next.id);
      next.fn();
    }
    now = end;
  };
  try {
    const matchOne = (el, raw) => {
      const m = /^([a-z0-9-]*)((?:\.[a-z0-9_-]+)*)((?:\[[^\]=]+(?:="[^"]*")?\])*)$/i.exec(raw.trim());
      if (!m) return false;
      if (m[1] && el.tagName !== m[1].toUpperCase()) return false;
      if (m[2]) for (const c of m[2].slice(1).split('.')) if (c && !el.classList.contains(c)) return false;
      for (const a of m[3].matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
        if (a[2] === undefined) { if (!el.hasAttribute(a[1])) return false; }
        else if (el.getAttribute(a[1]) !== a[2]) return false;
      }
      return true;
    };
    const mkEl = (tag) => {
      const attrs = new Map(), cls = new Set(), children = [], ls = new Map();
      const style = { setProperty(k, v) { attrs.set(`style:${k}`, v); }, removeProperty(k) { attrs.delete(`style:${k}`); } };
      const el = {
        nodeType: 1, tagName: tag.toUpperCase(), id: '', hidden: false, style, children, childNodes: children, parentNode: null, parentElement: null,
        get isConnected() { let c = el; while (c) { if (c === html) return true; c = c.parentNode; } return false; },
        get firstChild() { return children[0] || null; },
        get nextSibling() { const s = el.parentNode?.children || []; const i = s.indexOf(el); return i >= 0 ? s[i + 1] || null : null; },
        get className() { return Array.from(cls).join(' '); },
        set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); },
        classList: {
          add: (...k) => k.forEach((x) => cls.add(x)), remove: (...k) => k.forEach((x) => cls.delete(x)),
          contains: (k) => cls.has(k), toggle: (k, f) => (f === undefined ? (cls.has(k) ? cls.delete(k) : cls.add(k)) : f ? cls.add(k) : cls.delete(k)),
        },
        getAttribute: (k) => (k === 'id' && el.id ? el.id : attrs.has(k) ? attrs.get(k) : null),
        setAttribute: (k, v) => { if (k === 'id') el.id = String(v); attrs.set(k, String(v)); },
        removeAttribute: (k) => { if (k === 'id') el.id = ''; attrs.delete(k); },
        hasAttribute: (k) => (k === 'id' ? Boolean(el.id) : attrs.has(k)),
        get textContent() { return children.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join(''); },
        set textContent(v) { children.length = 0; if (v !== '' && v != null) children.push({ nodeType: 3, nodeValue: String(v), parentNode: el }); },
        appendChild(ch) { if (ch.parentNode) ch.parentNode.removeChild(ch); ch.parentNode = ch.parentElement = el; children.push(ch); return ch; },
        insertBefore(ch, ref) {
          if (ch.parentNode) ch.parentNode.removeChild(ch);
          ch.parentNode = ch.parentElement = el;
          const idx = children.indexOf(ref);
          if (idx >= 0) children.splice(idx, 0, ch); else children.push(ch);
          return ch;
        },
        removeChild(ch) { const i = children.indexOf(ch); if (i >= 0) children.splice(i, 1); ch.parentNode = ch.parentElement = null; return ch; },
        remove() { el.parentNode?.removeChild(el); },
        contains(other) { let c = other; while (c) { if (c === el) return true; c = c.parentNode; } return false; },
        matches: (sel) => String(sel).split(',').some((p) => matchOne(el, p)),
        closest(sel) { let c = el; while (c && c.nodeType === 1) { if (c.matches(sel)) return c; c = c.parentElement; } return null; },
        querySelector: (sel) => el.querySelectorAll(sel)[0] || null,
        querySelectorAll(sel) {
          const out = [];
          const walk = (n) => { for (const c of n.children || []) if (c.nodeType === 1) { if (c.matches(sel)) out.push(c); walk(c); } };
          walk(el);
          return out;
        },
        addEventListener: (t, fn) => { const a = ls.get(t) || []; a.push(fn); ls.set(t, a); },
        removeEventListener: (t, fn) => { const a = ls.get(t); if (a) ls.set(t, a.filter((x) => x !== fn)); },
        dispatchEvent(ev) {
          ev.target = ev.target || el;
          (ls.get(ev.type) || []).slice().forEach((fn) => fn(ev));
          return !ev.defaultPrevented;
        },
        getBoundingClientRect: () => ({ left: 20, top: 20, width: 120, height: 28, right: 140, bottom: 48 }),
        blur() {}, focus() {},
      };
      return el;
    };
    const html = mkEl('html'), head = mkEl('head'), body = mkEl('body');
    const doc = {
      nodeType: 9, documentElement: html, head, body, hidden: false,
      createElement: mkEl,
      createElementNS: (_ns, t) => mkEl(t),
      createTextNode: (v) => ({ nodeType: 3, nodeValue: String(v), parentNode: null }),
      getElementById: (id) => html.querySelector(`[id="${id}"]`),
      querySelector: (sel) => html.querySelector(sel),
      querySelectorAll: (sel) => html.querySelectorAll(sel),
      addEventListener: (t, fn) => { const a = docListeners.get(t) || []; a.push(fn); docListeners.set(t, a); },
      removeEventListener: (t, fn) => { const a = docListeners.get(t); if (a) docListeners.set(t, a.filter((x) => x !== fn)); },
      dispatchDoc: (type, init = {}) => {
        const ev = type === 'pointerdown' || type === 'pointerup' ? new PtrEv(type, init) : new MouseEv(type, init);
        (docListeners.get(type) || []).slice().forEach((fn) => fn(ev));
        return ev;
      },
    };
    html.appendChild(head); html.appendChild(body);
    const win = {
      document: doc, innerWidth: 1024, innerHeight: 800, Event: Ev, MouseEvent: MouseEv, PointerEvent: PtrEv,
      addEventListener: (t, fn) => { const a = winListeners.get(t) || []; a.push(fn); winListeners.set(t, a); },
      removeEventListener: (t, fn) => { const a = winListeners.get(t); if (a) winListeners.set(t, a.filter((x) => x !== fn)); },
      setTimeout: (fn, ms) => { const id = timerSeq++; timers.set(id, { fn, at: now + Math.max(0, Number(ms) || 0) }); return id; },
      clearTimeout: (id) => timers.delete(id),
      setInterval: () => timerSeq++,
      clearInterval() {},
      requestAnimationFrame: () => 1,
      cancelAnimationFrame() {},
      getComputedStyle: () => ({ borderRadius: '8px', backgroundColor: 'rgb(11, 11, 14)', color: 'rgb(240, 244, 248)' }),
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    };
    doc.defaultView = win;
    const sb = {
      window: win, globalThis: win, self: win, document: doc,
      Event: Ev, MouseEvent: MouseEv, PointerEvent: PtrEv,
      setTimeout: win.setTimeout, clearTimeout: win.clearTimeout,
      setInterval: win.setInterval, clearInterval: win.clearInterval,
      Map, Set, WeakMap, WeakSet, Object, Array, Math, Number, String, Boolean, JSON, Date, Promise,
    };
    win.window = win; win.globalThis = win; win.self = win;
    for (const rel of [
      'vendor/periodic-picker/model-catalog.js',
      'vendor/periodic-picker/host-bridge.js',
      'vendor/periodic-picker/orch-live-badge.js',
      'vendor/periodic-picker/periodic-2d-style.js',
      'vendor/periodic-picker/periodic-2d-view.js',
      'vendor/periodic-picker/periodic-2d-sync.js',
      'vendor/periodic-picker/periodic-2d-picker.js',
    ]) {
      vm.runInNewContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sb);
    }

    const optOrch = { label: 'Orchestrator', modelId: 'orchestrator', value: 'orchestrator' };
    const optNeon = { label: 'Gemini 4 Neon (High)', modelId: 'g4n-h', value: 2 };
    const optCarb = { label: 'Gemini 4 Carbon (High)', modelId: 'g4c-h', value: 13 };
    const modelOptions = [optOrch, optNeon, optCarb];
    const effortIndex = new Map([
      ['gemini-4-neon', new Map([['high', optNeon]])],
      ['gemini-4-carbon', new Map([['high', optCarb]])],
    ]);

    const mkConvTrig = (cid, initOpt, onPick) => {
      const cv = mkEl('div');
      cv.setAttribute('data-testid', 'conversation-view');
      cv.setAttribute('data-cascade-id', cid);
      const box = mkEl('div');
      box.setAttribute('data-testid', 'agent-input-box');
      const btn = mkEl('button');
      btn.setAttribute('data-testid', 'model-selector-trigger');
      const lbl = mkEl('span');
      lbl.textContent = initOpt.label;
      btn.appendChild(lbl);
      const state = { opt: initOpt, pick: { model: optNeon, select() {} } };
      btn.__reactFiber$pp = {
        memoizedProps: {
          conversationId: cid, placement: 'bottom', modelOptions,
          get selectedModel() { return state.opt; },
          setSelectedModel: (o) => { state.opt = o; lbl.textContent = o.label; onPick(o); },
          setIsOpen() {},
          value: {
            effortIndex, modelOptions, orchestratorPlanners: [optNeon], orchestratorPick: state.pick,
            get selectedModel() { return state.opt; },
            setSelectedModel: (o) => { state.opt = o; lbl.textContent = o.label; onPick(o); },
          },
        },
        return: null,
      };
      box.appendChild(btn); cv.appendChild(box); body.appendChild(cv);
      return { cv, btn, lbl, state };
    };

    const peer1bLogs = [], peer2Logs = [];
    const t1a = mkConvTrig('conv-1', optCarb, () => {});
    const t1b = mkConvTrig('conv-1', optCarb, (o) => peer1bLogs.push(o.label));
    const t2 = mkConvTrig('conv-2', optCarb, (o) => peer2Logs.push(o.label));

    const picker = win.__agPeriodic2dPicker.mountPeriodicPicker({ root: win, doc, mode: 'on' });
    assert.equal(t1a.btn.querySelector('.ag-pp-mini-keycap')?.getAttribute('data-z'), '6');
    assert.equal(t2.btn.querySelector('.ag-pp-mini-keycap')?.getAttribute('data-z'), '6');

    // 1) Long-press t1a (450ms), latch Orchestrator + pick Neon planner -> sets per-trigger comAux badge 0·Ne on conv-1 while conv-2 is 6C
    doc.dispatchDoc('pointerdown', { target: t1a.btn, clientX: 50, clientY: 30 });
    advance(450);
    assert.equal(picker.isOpen(), true);
    doc.dispatchDoc('pointerup', { target: t1a.btn, clientX: 50, clientY: 30 });
    const ppRoot = doc.getElementById('ag-prism-periodic-picker-root');
    const orchAuxBtn = ppRoot?.querySelector('[data-aux-id="orchestrator"]');
    assert.ok(orchAuxBtn, 'Orchestrator aux cell must render');
    orchAuxBtn.dispatchEvent(new MouseEv('click', { bubbles: true }));
    assert.equal(t1a.state.opt.label, 'Orchestrator');
    assert.equal(t1b.state.opt.label, 'Orchestrator', 'linked peer t1b must sync to Orchestrator');

    // Close picker and syncBadges: conv-2 Carbon (6C) MUST NOT clear conv-1's committed comAux badge 0·10Ne!
    picker.close(true);
    picker.syncBadges();
    const t1aBadge = t1a.btn.querySelector('.ag-pp-mini-keycap');
    assert.equal(t1aBadge?.getAttribute('data-aux-id'), 'orchestrator', 'conv-2 badge sync must never wipe conv-1 comAux badge');
    assert.equal(t1aBadge?.textContent, '0·10Ne', 'conv-1 committed Orchestrator planner symbol 0·10Ne must survive syncBadges with conv-2 6C');
    assert.equal(t2.btn.querySelector('.ag-pp-mini-keycap')?.getAttribute('data-z'), '6');

    // 2) Cross-trigger long-press: open on t1a, then long-press DIFFERENT trigger t2 -> MUST switch picker to t2 (not close!)
    doc.dispatchDoc('pointerdown', { target: t1a.btn, clientX: 50, clientY: 30 });
    advance(450);
    doc.dispatchDoc('pointerup', { target: t1a.btn, clientX: 50, clientY: 30 });
    assert.equal(picker.isOpen(), true);

    doc.dispatchDoc('pointerdown', { target: t2.btn, clientX: 50, clientY: 30 });
    advance(450);
    doc.dispatchDoc('pointerup', { target: t2.btn, clientX: 50, clientY: 30 });
    assert.equal(picker.isOpen(), true, 'long-pressing a DIFFERENT trigger while open must switch anchor to t2');
    assert.equal(picker.getStatus().selectedZ, 6, 'switched picker must hydrate t2 model (Carbon Z=6)');

    // Re-long-pressing the SAME active trigger t2 MUST close the picker
    doc.dispatchDoc('pointerdown', { target: t2.btn, clientX: 50, clientY: 30 });
    advance(450);
    doc.dispatchDoc('pointerup', { target: t2.btn, clientX: 50, clientY: 30 });
    assert.equal(picker.isOpen(), false, 're-long-pressing the active trigger must close picker');

    // 3) Unlatch Orchestrator & pick Neon on t1a -> propagates to linked peer t1b (conv-1) while leaving t2 (conv-2) untouched
    picker.open(t1a.btn);
    const ppRoot2 = doc.getElementById('ag-prism-periodic-picker-root');
    ppRoot2.querySelector('[data-aux-id="orchestrator"]').dispatchEvent(new MouseEv('click', { bubbles: true }));
    const neonCell = ppRoot2.querySelector('[data-z="10"]');
    if (picker.getStatus().selectedZ !== 10 && neonCell) neonCell.dispatchEvent(new MouseEv('click', { bubbles: true }));
    assert.equal(t1a.state.opt.label, 'Gemini 4 Neon (High)');
    assert.equal(t1b.state.opt.label, 'Gemini 4 Neon (High)', 'linked peer t1b must sync to Neon');
    assert.deepEqual(peer2Logs, [], 'independent conv-2 t2 must never be modified');
    picker.syncBadges();
    assert.equal(t1b.btn.querySelector('.ag-pp-mini-keycap')?.getAttribute('data-z'), '10');
    assert.equal(t2.btn.querySelector('.ag-pp-mini-keycap')?.getAttribute('data-z'), '6');

    picker.destroy();
    assert.equal(picker.getStatus().status, 'destroyed');
    assert.equal(docListeners.get('pointerdown')?.length || 0, 0, 'destroy must remove doc pointerdown listener');
  } finally {
    Date.now = origNow;
  }
});

test('Wave 4-B: installAntigravityObserver narrows doc.body fallback once composer mounts, and installMenuObserver skips/disconnects when Antigravity trigger exists', () => {
  globalThis.__agCodexEffortSliderDisableAutoBoot = true;
  const upstream = require(path.join(ROOT, 'vendor/effort-slider/upstream-client.js'));

  const makeEl = (tag, attrs = {}, cls = '') => {
    const a = new Map(Object.entries(attrs));
    const cl = new Set(String(cls || '').split(/\s+/).filter(Boolean));
    const kids = [];
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      style: {},
      children: kids,
      childNodes: kids,
      parentNode: null,
      parentElement: null,
      isConnected: false,
      classList: { contains: (c) => cl.has(c), add: (c) => cl.add(c), remove: (c) => cl.delete(c) },
      get className() { return [...cl].join(' '); },
      set className(v) { cl.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => cl.add(c)); },
      getAttribute: (k) => (a.has(k) ? a.get(k) : null),
      setAttribute: (k, v) => a.set(k, String(v)),
      hasAttribute: (k) => a.has(k),
      removeAttribute: (k) => a.delete(k),
      appendChild(c) { c.parentNode = c.parentElement = el; c.isConnected = el.isConnected; kids.push(c); return c; },
      removeChild(c) { const i = kids.indexOf(c); if (i >= 0) kids.splice(i, 1); c.parentNode = c.parentElement = null; c.isConnected = false; return c; },
      contains(n) { for (let cur = n; cur; cur = cur.parentElement) if (cur === el) return true; return false; },
      matches(sel) {
        return String(sel).split(',').some((raw) => {
          const s = raw.trim();
          if (!s) return false;
          if (s.startsWith('#')) return el.id === s.slice(1) || a.get('id') === s.slice(1);
          if (s.startsWith('.')) return cl.has(s.slice(1));
          const m = /^\[([a-zA-Z0-9_-]+)(?:=["']([^"']*)["'])?\]$/.exec(s);
          if (m) return m[2] !== undefined ? a.get(m[1]) === m[2] : a.has(m[1]);
          return el.tagName.toLowerCase() === s.toLowerCase();
        });
      },
      closest(sel) { for (let cur = el; cur; cur = cur.parentElement) if (cur.matches(sel)) return cur; return null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const c of n.children) { if (c.matches(sel)) out.push(c); walk(c); } };
        walk(el);
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
    };
    return el;
  };

  const html = makeEl('html');
  html.isConnected = true;
  const body = makeEl('body');
  const head = makeEl('head');
  html.appendChild(head);
  html.appendChild(body);
  const doc = {
    documentElement: html,
    body,
    head,
    createElement: (t) => makeEl(t),
    getElementById: (id) => html.querySelector('#' + id),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener() {},
    removeEventListener() {},
  };
  const win = { document: doc, addEventListener() {}, removeEventListener() {} };

  const mos = [];
  class SpyMO {
    constructor(cb) { this.cb = cb; this.calls = []; this.disconnects = 0; mos.push(this); }
    observe(target, opts) { this.calls.push({ target, opts }); }
    disconnect() { this.disconnects++; }
  }

  // 1) Start with NO composer sR -> falls back to doc.body subtree:true
  const agObs = upstream.installAntigravityObserver({ document: doc, window: win, MutationObserver: SpyMO });
  assert.equal(mos.length, 1);
  const mo = mos[0];
  assert.equal(mo.calls.length, 1);
  assert.equal(mo.calls[0].target, body);
  assert.equal(mo.calls[0].opts.subtree, true);

  // Mount composer card later & trigger MO -> immediately disconnects and re-attaches narrowed sR + body(subtree:false)
  const composer = makeEl('div', { 'data-testid': 'composer' }, 'surface-composer-card');
  const trig = makeEl('button', { 'data-testid': 'model-selector-trigger' });
  composer.appendChild(trig);
  body.appendChild(composer);
  mo.cb([{ type: 'childList', target: body, addedNodes: [composer], removedNodes: [] }]);

  assert.equal(mo.disconnects, 1, 'Must disconnect broad doc.body fallback once connected sR appears');
  assert.equal(mo.calls.length, 3);
  assert.equal(mo.calls[1].target, composer);
  assert.equal(mo.calls[1].opts.subtree, true);
  assert.equal(mo.calls[2].target, body);
  assert.equal(mo.calls[2].opts.subtree, false);
  agObs.stop();

  // 2) installMenuObserver skips creating d.body MO when Antigravity trigger already exists
  const mosBeforeMenu = mos.length;
  const menuObs = upstream.installMenuObserver({ document: doc, window: win, MutationObserver: SpyMO });
  assert.equal(mos.length, mosBeforeMenu, 'installMenuObserver must skip d.body MO when Antigravity trigger is present');
  menuObs.stop();
});
