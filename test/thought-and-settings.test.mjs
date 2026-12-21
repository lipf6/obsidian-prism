import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cdp = require('../cdp.js');
const i18nCore = require('../i18n-core.js');
const i18nLocales = require('../i18n-locales.js');
const settingsPanel = require('../settings-panel.js');
const { PrismDaemon } = await import('../sidecars/daemon/main.mjs');

function createMockDomEnv(initialTheme = 'dark') {
  const storeMap = new Map([['ag-prism:settings-open', '1']]);
  const storage = {
    getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
    setItem: (k, v) => storeMap.set(k, String(v)),
    removeItem: (k) => storeMap.delete(k),
  };

  function matchesSimple(el, rawSel) {
    const sel = rawSel.trim();
    if (!sel) return false;
    if (sel.startsWith('#')) return el.id === sel.slice(1);
    let rest = sel;
    let tagPart = '';
    const tagMatch = rest.match(/^[a-zA-Z0-9-]+/);
    if (tagMatch) {
      tagPart = tagMatch[0].toUpperCase();
      rest = rest.slice(tagMatch[0].length);
    }
    if (tagPart && el.tagName !== tagPart) return false;
    const clsMatches = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)];
    for (const m of clsMatches) {
      if (!el.classList.contains(m[1])) return false;
    }
    const attrMatches = [...rest.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)];
    for (const m of attrMatches) {
      const k = m[1];
      const v = m[2];
      if (!el._attrs.has(k)) return false;
      if (v !== undefined && el._attrs.get(k) !== v) return false;
    }
    return true;
  }

  function matchesChain(el, selectorList) {
    const groups = selectorList.split(',').map((s) => s.trim()).filter(Boolean);
    return groups.some((chain) => {
      const parts = chain.split(/\s+/);
      let cur = el;
      for (let i = parts.length - 1; i >= 0; i--) {
        if (!cur) return false;
        if (i === parts.length - 1) {
          if (!matchesSimple(cur, parts[i])) return false;
          cur = cur.parentElement;
        } else {
          while (cur && !matchesSimple(cur, parts[i])) cur = cur.parentElement;
          if (!cur) return false;
          cur = cur.parentElement;
        }
      }
      return true;
    });
  }

  function makeElement(tag, ownerDoc) {
    const clsSet = new Set();
    const attrs = new Map();
    const listeners = new Map();
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      ownerDocument: ownerDoc,
      id: '',
      _className: '',
      _text: '',
      innerHTML: '',
      hidden: false,
      disabled: false,
      value: '',
      files: null,
      style: {},
      children: [],
      parentElement: null,
      parentNode: null,
      _attrs: attrs,
      get isConnected() {
        let p = el;
        while (p) {
          if (p === ownerDoc.documentElement) return true;
          p = p.parentElement;
        }
        return false;
      },
      get className() {
        return el._className;
      },
      set className(v) {
        el._className = String(v || '');
        clsSet.clear();
        for (const c of el._className.split(/\s+/).filter(Boolean)) clsSet.add(c);
      },
      get textContent() {
        if (el.children.length === 0) return el._text;
        return el._text + el.children.map((c) => c.textContent).join('');
      },
      set textContent(v) {
        el._text = String(v ?? '');
        el.children.length = 0;
      },
      classList: {
        add: (...cs) => {
          cs.forEach((c) => c && clsSet.add(c));
          el._className = [...clsSet].join(' ');
        },
        remove: (...cs) => {
          cs.forEach((c) => clsSet.delete(c));
          el._className = [...clsSet].join(' ');
        },
        contains: (c) => clsSet.has(c),
        toggle: (c, force) => {
          const on = force === undefined ? !clsSet.has(c) : Boolean(force);
          if (on) clsSet.add(c);
          else clsSet.delete(c);
          el._className = [...clsSet].join(' ');
          return on;
        },
      },
      setAttribute(k, v) {
        const s = String(v);
        attrs.set(k, s);
        if (k === 'id') el.id = s;
        if (k === 'hidden') el.hidden = true;
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      hasAttribute(k) {
        return attrs.has(k);
      },
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'hidden') el.hidden = false;
      },
      toggleAttribute(k, force) {
        const on = force === undefined ? !attrs.has(k) : Boolean(force);
        if (on) attrs.set(k, '');
        else attrs.delete(k);
        return on;
      },
      get nextSibling() {
        const p = el.parentElement;
        if (!p) return null;
        const idx = p.children.indexOf(el);
        return idx >= 0 ? p.children[idx + 1] || null : null;
      },
      appendChild(child) {
        if (!child) return child;
        if (child.parentElement) child.remove();
        child.parentElement = el;
        child.parentNode = el;
        el.children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        if (!child) return child;
        if (child.parentElement) child.remove();
        child.parentElement = el;
        child.parentNode = el;
        const idx = ref ? el.children.indexOf(ref) : -1;
        if (idx < 0) el.children.push(child);
        else el.children.splice(idx, 0, child);
        return child;
      },
      removeChild(child) {
        const idx = el.children.indexOf(child);
        if (idx >= 0) {
          el.children.splice(idx, 1);
          child.parentElement = null;
          child.parentNode = null;
        }
        return child;
      },
      remove() {
        if (el.parentElement) el.parentElement.removeChild(el);
      },
      closest(sel) {
        let cur = el;
        while (cur) {
          if (matchesChain(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (node) => {
          for (const c of node.children) {
            if (matchesChain(c, sel)) out.push(c);
            walk(c);
          }
        };
        walk(el);
        return out;
      },
      querySelector(sel) {
        return el.querySelectorAll(sel)[0] || null;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatchEvent(ev) {
        const evt = ev || { type: 'click' };
        evt.target = evt.target || el;
        evt.stopPropagation = evt.stopPropagation || (() => {});
        evt.preventDefault = evt.preventDefault || (() => {});
        for (const fn of listeners.get(evt.type) || []) {
          fn(evt);
        }
      },
      click() {
        el.dispatchEvent({ type: 'click' });
      },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 60, height: 28 }),
    };
    return el;
  }

  const doc = {
    documentElement: null,
    head: null,
    body: null,
    createElement: (tag) => makeElement(tag, doc),
    getElementById(id) {
      return doc.documentElement.querySelector('#' + id);
    },
    querySelectorAll(sel) {
      return doc.documentElement.querySelectorAll(sel);
    },
    querySelector(sel) {
      return doc.documentElement.querySelector(sel);
    },
  };
  doc.documentElement = makeElement('html', doc);
  doc.documentElement.setAttribute('data-ag-cs-theme', initialTheme);
  doc.head = makeElement('head', doc);
  doc.body = makeElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  // Build host Appearance dialog structure expected by mountOrSyncSettingsSection
  const dialog = makeElement('div', doc);
  dialog.setAttribute('role', 'dialog');
  const panel = makeElement('div', doc);
  panel.className = 'p-6';
  const h2 = makeElement('h2', doc);
  h2.textContent = 'Appearance';
  const hostSpace = makeElement('div', doc);
  hostSpace.className = 'space-y-2';
  panel.appendChild(h2);
  panel.appendChild(hostSpace);
  dialog.appendChild(panel);
  doc.body.appendChild(dialog);

  const clipboardWrites = [];
  const win = {
    document: doc,
    localStorage: storage,
    navigator: {
      clipboard: {
        writeText: (txt) => {
          clipboardWrites.push(String(txt));
          return Promise.resolve();
        },
      },
    },
  };

  return { doc, win, storage, clipboardWrites };
}

test('settings-panel Wave 0b native Settings -> Prism Dock bridge mounts on 2.39.0 & legacy dialogs, switches 9 locales cleanly, forwards tabs, exports sanitized JSON, and clears 16 keys', async () => {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevStorage = globalThis.localStorage;
  const prevDock = globalThis.__agPrismDock;
  const prevCE = globalThis.CustomEvent;

  try {
    const { doc, win, storage } = createMockDomEnv('dark');
    const dispatchedEvents = [];
    const dockCalls = [];
    win.dispatchEvent = (ev) => {
      dispatchedEvents.push(ev);
      return true;
    };
    win.CustomEvent = class FakeCustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    };
    globalThis.document = doc;
    globalThis.window = win;
    globalThis.localStorage = storage;
    globalThis.CustomEvent = win.CustomEvent;

    let currentLang = 'zh-CN';
    const remount = () =>
      settingsPanel.mountOrSyncSettingsSection({
        version: '1.0.9',
        lang: currentLang,
        getLang: () => currentLang,
        document: doc,
      });

    // 1. Mounts cleanly in legacy [role="dialog"] without .innerHTML or 38 heavy setting rows
    const mountRes = remount();
    assert.equal(mountRes.mounted, true);
    assert.equal(mountRes.locale, 'zh-CN');
    const sec = doc.getElementById(settingsPanel.SETTINGS_SEC_ID);
    assert.ok(sec, 'Bridge section must mount inside Appearance dialog');
    assert.equal(sec.getAttribute('data-ag-owned'), '1');
    assert.equal(sec.getAttribute('data-ag-no-i18n'), '1');
    assert.equal(sec.getAttribute('data-ag-prism-settings-bridge'), '1');
    assert.equal(sec.querySelectorAll('[data-ag-cs-row]').length, 0, 'Heavy legacy rows must be physically removed');
    const ctaBtn = sec.querySelector('[data-ag-prism-open-dock-btn="1"]');
    assert.ok(ctaBtn && ctaBtn.textContent.includes('Prism Dock'));

    // 2. Inside legacy [role="dialog"], click calls stopPropagation() and defers openSettings by one tick (Issue #421), while CustomEvent fallback works
    let dialogStopped = false;
    ctaBtn.dispatchEvent({
      type: 'click',
      stopPropagation() { dialogStopped = true; },
      preventDefault() {},
    });
    assert.equal(dialogStopped, true, 'CTA click must stopPropagation inside legacy [role="dialog"]');
    assert.equal(dispatchedEvents.length, 0, 'Inside [role="dialog"], openSettings must defer by 0ms tick to avoid focus-trap flicker');
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(dispatchedEvents.length, 1);
    assert.equal(dispatchedEvents[0].type, 'ag-prism-open-dock');
    assert.deepEqual(dispatchedEvents[0].detail, { tab: 'appearance' });

    win.__agPrismDock = {
      open: (arg) => {
        dockCalls.push(['open', arg]);
        return true;
      },
      toggle: (arg) => {
        dockCalls.push(['toggle', arg]);
        return true;
      },
    };
    ctaBtn.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.deepEqual(settingsPanel.openSettings('wallpaper'), { ok: true, tab: 'wallpaper' });
    assert.deepEqual(settingsPanel.openSettings('modules'), { ok: true, tab: 'system' });
    assert.deepEqual(settingsPanel.openSettings('ai'), { ok: true, tab: 'ai' });
    assert.deepEqual(settingsPanel.toggleSettings('workspace'), { ok: true, tab: 'workspace' });
    assert.deepEqual(dockCalls, [
      ['open', { tab: 'appearance' }],
      ['open', { tab: 'wallpaper' }],
      ['open', { tab: 'system' }],
      ['open', { tab: 'ai' }],
      ['toggle', { tab: 'workspace' }],
    ]);

    // 3. 9 locales + legacy yue -> zh-CN switch cleanly with 0 Hanzi in non-CJK locales
    const HANZI_RE = /[\u3400-\u4dbf\u4e00-\u9fff]/;
    for (const [inputLang, expectedLocale] of [
      ['zh-CN', 'zh-CN'],
      ['zh-TW', 'zh-TW'],
      ['yue', 'zh-CN'],
      ['en', 'en'],
      ['ja', 'ja'],
      ['ko', 'ko'],
      ['es', 'es'],
      ['fr', 'fr'],
      ['de', 'de'],
      ['tr', 'tr'],
    ]) {
      currentLang = inputLang;
      const r = remount();
      assert.equal(r.locale, expectedLocale);
      assert.equal(sec.getAttribute('data-ag-locale'), expectedLocale);
      const copyText = sec.textContent;
      assert.ok(copyText.includes('Prism Dock'));
      if (['en', 'ko', 'es', 'fr', 'de', 'tr'].includes(expectedLocale)) {
        assert.equal(HANZI_RE.test(copyText), false, `Hanzi leak in ${expectedLocale}: ${copyText}`);
      }
    }

    // 4. Antigravity 2.39.0 full-page /settings scroller & sidebar compatibility
    doc.querySelector('[role="dialog"]').remove();
    const scroller = doc.createElement('div');
    scroller.setAttribute('data-testid', 'settings-main-scroller');
    const anchor = doc.createElement('div');
    anchor.setAttribute('data-prism-anchor', 'appearance');
    const siblingAfter = doc.createElement('div');
    scroller.appendChild(anchor);
    scroller.appendChild(siblingAfter);
    doc.body.appendChild(scroller);
    currentLang = 'en';
    assert.equal(remount().mounted, true);
    const mountedInScroller = doc.getElementById(settingsPanel.SETTINGS_SEC_ID);
    assert.equal(mountedInScroller.parentElement, scroller);
    assert.equal(scroller.children[1], mountedInScroller, '2.39.0 bridge must mount directly after [data-prism-anchor="appearance"]');

    // 5. Export sanitization strips secrets & clearPrismLocalStorage clears all 16 keys + prefix
    const mockSk = 'sk' + '-SECRET123';
    const exported = settingsPanel.buildSanitizedConfigExport(
      { palette: 'warm', apiKey: mockSk, _internal: 1, nestedSecret: 1, nested: { authToken: 'tok-999', ok: 2 } },
      { stylePreset: 'technical', profiles: [{ name: 'Local', apiKey: mockSk }] },
      '1.0.9'
    );
    assert.equal(exported.schema, 'obsidian-prism-config-v1');
    assert.equal(exported.version, '1.0.9');
    assert.equal(exported.settings.palette, 'warm');
    assert.equal(exported.settings.apiKey, undefined);
    assert.equal(exported.settings._internal, undefined);
    assert.equal(exported.settings.nestedSecret, undefined);
    assert.equal(exported.settings.nested.authToken, undefined);
    assert.equal(exported.settings.nested.ok, 2);
    assert.equal(exported.thought.profiles[0].apiKey, undefined);

    for (const k of settingsPanel.PRISM_STORAGE_KEYS) storage.setItem(k, '1');
    assert.equal(settingsPanel.PRISM_STORAGE_KEYS.length, 16);
    const cleared = settingsPanel.clearPrismLocalStorage(storage);
    assert.equal(cleared, 16);
    for (const k of settingsPanel.PRISM_STORAGE_KEYS) assert.equal(storage.getItem(k), null);
  } finally {
    if (prevDock === undefined) delete globalThis.__agPrismDock;
    else globalThis.__agPrismDock = prevDock;
    if (prevCE === undefined) delete globalThis.CustomEvent;
    else globalThis.CustomEvent = prevCE;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevStorage;
  }
});

test('UX-A2 Effort Slider full Prism integration: data-ag-cs-motion="off", data-ag-cs-accent="mono|amber|iris|cobalt", .ces-set suppression, and English "Fixed" single-level label', () => {
  const sliderCoexist = require('../vendor/effort-slider/slider-coexist.js');
  const upstream = require('../vendor/effort-slider/upstream-client.js');

  const prevDoc = globalThis.document;
  let rootAttrs = { 'data-ag-cs-motion': 'ultra', 'data-ag-cs-accent': 'follow', 'data-ag-cs-lang': 'en' };
  const makeNode = (tag) => {
    const attrs = new Map();
    const cls = new Set();
    const children = [];
    const style = {
      setProperty(k, v) { style[k] = v; },
      removeProperty(k) { delete style[k]; },
      getPropertyValue(k) { return style[k] || ''; },
    };
    return {
      tagName: tag.toUpperCase(),
      className: '',
      innerHTML: '',
      style,
      children,
      classList: {
        add: (...cs) => cs.forEach((c) => cls.add(c)),
        remove: (...cs) => cs.forEach((c) => cls.delete(c)),
        contains: (c) => cls.has(c),
        toggle: (c, f) => (f ? cls.add(c) : cls.delete(c)),
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      hasAttribute: (k) => attrs.has(k),
      removeAttribute: (k) => attrs.delete(k),
      appendChild: (c) => { children.push(c); return c; },
      removeChild: (c) => { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); },
      remove() {},
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, width: 120, top: 0, height: 24 }),
    };
  };

  const mockDoc = {
    documentElement: {
      getAttribute: (k) => rootAttrs[k] || null,
      appendChild() {},
    },
    head: makeNode('head'),
    body: makeNode('body'),
    createElement: makeNode,
    getElementById: () => null,
    querySelectorAll: () => [],
  };
  globalThis.document = mockDoc;

  try {
    // 1. motionMode preserves crisp 'fast' detent feel by default under motion="ultra" (#242) and switches to 'quick' when 'off'
    assert.equal(upstream.motionMode({ document: mockDoc }, null, mockDoc), 'fast');
    rootAttrs['data-ag-cs-motion'] = 'off';
    assert.equal(upstream.motionMode({ document: mockDoc }, null, mockDoc), 'quick');

    // 2. valueColorFor & fillColorFor obey html[data-ag-cs-accent]
    rootAttrs['data-ag-cs-accent'] = 'mono';
    assert.equal(upstream.valueColorFor('High', 2, 3, true, false, false), '', 'Mono accent must suppress colored effort label');
    assert.equal(upstream.fillColorFor(1, 0, 0.5, false), '#d4d4d8', 'Mono accent must use silver-zinc fill');

    rootAttrs['data-ag-cs-accent'] = 'amber';
    assert.equal(upstream.valueColorFor('High', 2, 3, true, false, false), '#f59e0b');
    rootAttrs['data-ag-cs-accent'] = 'iris';
    assert.equal(upstream.valueColorFor('High', 2, 3, true, false, false), '#a78bfa');
    rootAttrs['data-ag-cs-accent'] = 'cobalt';
    assert.equal(upstream.valueColorFor('High', 2, 3, true, false, false), '#38bdf8');

    // 3. Single-level model resolves "Fixed" in English instead of hardcoded Chinese "固定"
    const singleProf = upstream.resolveModelEffortProfile(
      { selectedModel: { label: 'Gemini 4 Flash' }, effortIndex: new Map(), modelOptions: [{ label: 'Gemini 4 Flash' }] },
      { label: 'Gemini 4 Flash' },
      new Map()
    );
    assert.equal(singleProf.locked, true);
    assert.equal(singleProf.currentLabel, 'Fixed');

    // 4. Mounted slider with motion="off" forces data-energy="0" (0fps stars/sweep)
    const box = makeNode('div');
    const mounted = upstream.mountCodexEffortSlider({
      container: box,
      document: mockDoc,
      window: { document: mockDoc },
      seat: { getLevels: () => ['low', 'medium', 'high'], getIndex: () => 2, setIndex() {} },
    });
    assert.equal(box.children[0].getAttribute('data-energy'), '0', 'motion="off" must disable starfield/sweep energy');
    mounted.unmount();

    // 5. slider-coexist HIDE_CSS_TEXT covers real .ces-set class
    const styles = new Map();
    const coexistDoc = {
      ...mockDoc,
      head: { appendChild: (s) => styles.set(s.id, s) },
      getElementById: (id) => styles.get(id) || null,
    };
    const ctl = sliderCoexist.createEffortSliderController({ window: { document: coexistDoc }, document: coexistDoc });
    ctl.sync({ effortSliderModule: 'off' });
    assert.ok(styles.get('ag-prism-effort-slider-hide')?.textContent.includes('.ces-set'));
    ctl.destroy();
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('settings-panel Wave 0b bridge is idempotent, replaces non-bridge stale DOM, keeps ASCII/no-:has CSS, and destroys cleanly', () => {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevStorage = globalThis.localStorage;

  const { doc, win, storage } = createMockDomEnv('dark');
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.localStorage = storage;

  try {
    // Seed a legacy non-bridge node with __agMascotStageApi to ensure bridge upgrade disposes & replaces it cleanly
    let staleDisposed = false;
    const stale = doc.createElement('div');
    stale.id = settingsPanel.SETTINGS_SEC_ID;
    stale.__agMascotStageApi = { dispose() { staleDisposed = true; } };
    doc.querySelector('[role="dialog"] .p-6').appendChild(stale);

    let lang = 'zh-CN';
    const r1 = settingsPanel.mountOrSyncSettingsSection({ lang, getLang: () => lang, document: doc });
    assert.equal(r1.mounted, true);
    assert.equal(staleDisposed, true);
    const bridgeCss = doc.getElementById('ag-prism-settings-bridge-css');
    assert.ok(bridgeCss, 'Bridge CSS style tag must be mounted');
    assert.equal(bridgeCss.textContent.includes(':has('), false);
    assert.equal(/[^\x09\x0a\x0d\x20-\x7e]/.test(bridgeCss.textContent), false);

    lang = 'en';
    const r2 = settingsPanel.mountOrSyncSettingsSection({ lang, getLang: () => lang, document: doc });
    assert.equal(r2.mounted, true);
    assert.equal(r2.locale, 'en');
    assert.equal(doc.querySelectorAll('#' + settingsPanel.SETTINGS_SEC_ID).length, 1);
    assert.equal(doc.querySelectorAll('#ag-prism-settings-bridge-css').length, 1);
    assert.equal(doc.getElementById(settingsPanel.SETTINGS_SEC_ID).getAttribute('data-ag-locale'), 'en');

    settingsPanel.destroy(doc);
    assert.equal(doc.getElementById(settingsPanel.SETTINGS_SEC_ID), null);
    assert.equal(doc.getElementById('ag-prism-settings-bridge-css'), null);
    assert.equal('__agSettingsReady' in win, false);
    assert.equal('__agOpenSettings' in win, false);
    assert.equal('__agToggleSettings' in win, false);
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevStorage;
  }
});

test('Channel 9 hot-reload destroys stale settings node and PrismDaemon self-heals settings & wallpaper hashes without spinning', async () => {
  const ch9Expr = cdp.buildSettingsChannelExpression(null, { noDiskCache: true });
  assert.ok(Buffer.byteLength(ch9Expr, 'utf8') < 8192, 'Ch9 bridge expression must stay under 8,192 B budget');
  const hashMatch = /const targetHash = "([^"]+)"/.exec(ch9Expr);
  assert.ok(hashMatch && hashMatch[1], 'Channel 9 expression must embed targetHash');
  const expectedHash = hashMatch[1];

  const { doc } = createMockDomEnv('dark');
  const panel = doc.querySelector('.p-6') || doc.body;
  const staleSec = doc.createElement('div');
  staleSec.id = 'ag-cs-settings-sec';
  let mascotDisposed = false;
  staleSec.__agMascotStageApi = { dispose() { mascotDisposed = true; } };
  panel.appendChild(staleSec);

  let syncCalls = 0;

  const sandbox = {
    document: doc,
    window: null,
    globalThis: null,
    setTimeout,
    clearTimeout,
    console,
    Map,
    Set,
    WeakMap,
    WeakSet,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Math,
    Date,
    Promise,
    Error,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.top = sandbox;
  sandbox.__agPrismSettingsPanel = { __prismCodeHash: 'stale-old-hash-1286lph' };
  sandbox.__agPrism = {
    sync() {
      syncCalls += 1;
      sandbox.__agPrismSettingsPanel?.mountOrSyncSettingsSection?.({ lang: 'en', document: doc });
    },
  };

  const res = vm.runInNewContext(ch9Expr, sandbox);
  assert.equal(res.ok, true);
  assert.equal(res.codeHash, expectedHash);
  assert.equal(res.reused, undefined, 'stale settingsCodeHash must not be reused');
  assert.equal(sandbox.__agSettingsReady, true);
  assert.equal(mascotDisposed, true);
  assert.equal(syncCalls, 1);
  const mountedSec = doc.getElementById('ag-cs-settings-sec');
  assert.ok(mountedSec);
  assert.equal(mountedSec.getAttribute('data-ag-prism-settings-bridge'), '1');

  const reuseRes = vm.runInNewContext(ch9Expr, sandbox);
  assert.equal(reuseRes.ok, true);
  assert.equal(reuseRes.reused, true);
  assert.equal(reuseRes.codeHash, expectedHash);
  assert.equal(syncCalls, 1, 'Matching hash with healthy bridge must reuse without extra sync');

  const daemon = new PrismDaemon({
    rootDir: ROOT,
    enableStorageGuardTimer: false,
    enableAutoUpdateTimer: false,
    silent: true,
  });
  daemon.cdp = {
    ...cdp,
    PLUGIN_VERSION: cdp.PLUGIN_VERSION,
    readConfig: () => ({
      ...cdp.DEFAULT_CONFIG,
      mascot: 'off',
      homeLayout: 'off',
      periodicModelPicker: 'off',
      telemetryModule: 'off',
      omniModule: 'off',
      sidebarStudio: 'off',
      hostLocalization: 'off',
      thoughtTranslate: 'off',
    }),
  };
  daemon.codeHash = 'ch1-same-hash';
  daemon.injectExpr = '(() => ({ status: "ok" }))()';

  const makeEntry = (probeResult, extra = {}) => {
    const events = [];
    const entry = {
      wsUrl: 'ws://127.0.0.1/page/1',
      pageId: 'p1',
      title: 'Antigravity',
      url: 'https://127.0.0.1:13605/c/1',
      sidebarHostVerified: true,
      inlineDiffSkipped: true,
      wallpaperSkipped: true,
      suggesterSkipped: true,
      ...extra,
      session: {
        closed: false,
        evaluate: async (expr) => {
          if (typeof expr === 'string' && expr.includes('__agPrismWallpaper') && !expr.includes('hasWallpaperUi')) {
            events.push('wp-eval');
            return { ok: true, status: 'mounted' };
          }
          return probeResult;
        },
        send: async (method, params) => {
          if (method === 'Page.removeScriptToEvaluateOnNewDocument') {
            events.push(`rm:${params.identifier}`);
            return {};
          }
          if (method === 'Page.addScriptToEvaluateOnNewDocument') {
            events.push('add-doc-script');
            return { identifier: 'wp-script-new' };
          }
          if (method === 'Runtime.evaluate' && params?.expression?.includes('__agPrismSettingsPanel')) {
            events.push('ch9-deliver');
            return { result: { value: { ok: true, codeHash: expectedHash } } };
          }
          return { result: { value: null } };
        },
      },
    };
    return { entry, events };
  };

  const baseProbe = {
    ready: true,
    isHostDom: true,
    prismAttr: cdp.PLUGIN_VERSION,
    hasPrism: true,
    hasRepoBridge: true,
    hasThoughtBridge: true,
    hasUsageBridge: true,
    hasLegacyCss: false,
    codeHash: 'ch1-same-hash',
  };

  // Case A: Fresh page (never opened settings) -> 0 Channel 9 delivery
  const fresh = makeEntry({ ...baseProbe, hasSettingsPanel: false, hasSettingsDialog: false, settingsCodeHash: '', needsSettingsChannel: false });
  await daemon.verifyAndHealEntry(fresh.entry, true);
  assert.equal(fresh.events.filter((e) => e === 'ch9-deliver').length, 0);

  // Case B: Previously opened settings (now closed), stale settingsCodeHash -> 1 Channel 9 delivery
  const staleClosed = makeEntry({ ...baseProbe, hasSettingsPanel: true, hasSettingsDialog: false, settingsCodeHash: '1286lph', needsSettingsChannel: false });
  await daemon.verifyAndHealEntry(staleClosed.entry, true);
  assert.equal(staleClosed.events.filter((e) => e === 'ch9-deliver').length, 1);

  // Case C: Up-to-date settingsCodeHash -> 0 Channel 9 delivery
  const upToDate = makeEntry({ ...baseProbe, hasSettingsPanel: true, hasSettingsDialog: true, settingsCodeHash: expectedHash, needsSettingsChannel: false });
  await daemon.verifyAndHealEntry(upToDate.entry, true);
  assert.equal(upToDate.events.filter((e) => e === 'ch9-deliver').length, 0);

  // Case D: Non-settings dialog without settings panel/hash -> must NOT falsely trigger settingsHashMismatch
  const nonSettingsDialog = makeEntry({ ...baseProbe, hasSettingsPanel: false, hasSettingsDialog: true, settingsCodeHash: '', needsSettingsChannel: false });
  await daemon.verifyAndHealEntry(nonSettingsDialog.entry, true);
  assert.equal(nonSettingsDialog.events.filter((e) => e === 'ch9-deliver').length, 0);

  // Case E & F: Stale wallpaperCodeHash + stale settingsCodeHash -> replaces wallpaperScriptId, evaluates wallpaperExpr BEFORE Channel 9, and stops spinning once hash matches
  daemon.wallpaperExpr = '(() => { const targetHash = "wp-hash-new"; window.__agPrismWallpaper = { __prismCodeHash: targetHash }; return { ok: true }; })()';
  daemon._wallpaperHashSource = daemon.wallpaperExpr;
  daemon.wallpaperCodeHash = 'wp-hash-new';
  const wpHeal = makeEntry(
    {
      ...baseProbe,
      hasWallpaper: true,
      hasWallpaperUi: true,
      wallpaperCodeHash: 'wp-hash-old',
      hasSettingsPanel: true,
      hasSettingsDialog: true,
      settingsCodeHash: '1286lph',
      needsSettingsChannel: false,
    },
    {
      wallpaperSkipped: false,
      wallpaperMounted: true,
      wallpaperScriptId: 'wp-script-old',
      lastWallpaperScriptHash: 'wp-hash-old',
    }
  );
  await daemon.verifyAndHealEntry(wpHeal.entry, true);
  assert.ok(wpHeal.events.includes('rm:wp-script-old'), 'must remove stale wallpaperScriptId on hash mismatch');
  assert.equal(wpHeal.entry.wallpaperScriptId, 'wp-script-new');
  assert.equal(wpHeal.entry.lastWallpaperScriptHash, 'wp-hash-new');
  assert.ok(wpHeal.events.includes('wp-eval'), 'must evaluate wallpaperExpr on wallpaperHashMismatch to break infinite spin');
  assert.ok(wpHeal.events.includes('ch9-deliver'));
  assert.ok(
    wpHeal.events.indexOf('wp-eval') < wpHeal.events.indexOf('ch9-deliver'),
    'Channel 9 delivery must run AFTER wallpaper hot-reload to avoid double rebuild'
  );

  // Follow-up probe with updated wallpaperCodeHash must NOT re-evaluate or spin
  wpHeal.events.length = 0;
  wpHeal.entry.session.evaluate = async () => ({
    ...baseProbe,
    hasWallpaper: true,
    hasWallpaperUi: true,
    wallpaperCodeHash: 'wp-hash-new',
    hasSettingsPanel: true,
    hasSettingsDialog: true,
    settingsCodeHash: expectedHash,
    needsSettingsChannel: false,
  });
  await daemon.verifyAndHealEntry(wpHeal.entry, true);
  assert.equal(wpHeal.events.length, 0, 'Once wallpaperCodeHash matches, verifyAndHealEntry must settle with 0 further heals');

  await daemon.stop(false, { skipAutoArchive: true });
});

test('schema.cjs + settings-panel export sanitization regression for ext-beta4 settings and periodicModelPicker 3-state roundtrip', () => {
  const schema = require('../src/config/schema.cjs');
  const { DEFAULT_CONFIG, reconcileConfigAliases, validateConfigEntry } = schema;
  const { buildSanitizedConfigExport } = settingsPanel;

  // 1. DEFAULT_CONFIG includes all 47+ keys (ext-beta4 + periodicModelPicker 3-state) with exact defaults
  assert.ok(Object.keys(DEFAULT_CONFIG).length >= 47);
  assert.equal(DEFAULT_CONFIG.telemetryQuotaMode, 'compact');
  assert.equal(DEFAULT_CONFIG.projectPartitions, 'off');
  assert.equal(DEFAULT_CONFIG.performanceMode, 'balanced');
  assert.equal(DEFAULT_CONFIG.ignoreReducedMotion, false);
  assert.equal(DEFAULT_CONFIG.chatFont, 'default');
  assert.equal(DEFAULT_CONFIG.chatFontCustom, '');
  assert.equal(DEFAULT_CONFIG.codeFont, 'default');
  assert.equal(DEFAULT_CONFIG.codeFontCustom, '');
  assert.equal(DEFAULT_CONFIG.periodicModelPicker, 'standard');

  // 2. buildSanitizedConfigExport keeps valid settings, defaults version to package.json#version, and strips secret/internal keys
  const pkgVersion = require('../package.json').version;
  const mockSk = 'sk' + '-LIVEKEY123';
  const exportedValid = buildSanitizedConfigExport(
    {
      telemetryQuotaMode: 'both',
      projectPartitions: 'on',
      performanceMode: 'quality',
      ignoreReducedMotion: true,
      chatFont: 'harmony',
      chatFontCustom: 'Inter, Noto Sans SC',
      codeFont: 'custom',
      codeFontCustom: 'JetBrains Mono, Fira Code',
      periodicModelPicker: 'keyboard3d',
      apiKey: mockSk,
      _privateFlag: true,
    },
    { stylePreset: 'concise', profiles: [{ id: 'p1', apiKey: mockSk }] }
  );
  assert.equal(exportedValid.schema, 'obsidian-prism-config-v1');
  assert.equal(exportedValid.version, pkgVersion);
  assert.equal(exportedValid.settings.telemetryQuotaMode, 'both');
  assert.equal(exportedValid.settings.projectPartitions, 'on');
  assert.equal(exportedValid.settings.performanceMode, 'quality');
  assert.equal(exportedValid.settings.ignoreReducedMotion, true);
  assert.equal(exportedValid.settings.chatFont, 'harmony');
  assert.equal(exportedValid.settings.chatFontCustom, 'Inter, Noto Sans SC');
  assert.equal(exportedValid.settings.codeFont, 'custom');
  assert.equal(exportedValid.settings.codeFontCustom, 'JetBrains Mono, Fira Code');
  assert.equal(exportedValid.settings.periodicModelPicker, 'keyboard3d');
  assert.equal(exportedValid.settings.apiKey, undefined);
  assert.equal(exportedValid.settings._privateFlag, undefined);
  assert.equal(exportedValid.thought.profiles[0].apiKey, undefined);

  // 3. reconcileConfigAliases handles periodicModelPicker legacy aliases, bool coercions, and legacy performanceMode
  for (const [rawVal, expected] of [
    ['standard', 'standard'],
    ['keyboard3d', 'keyboard3d'],
    ['off', 'off'],
    ['on', 'standard'],
    ['2d', 'standard'],
    ['lowpower', 'standard'],
    ['true', 'standard'],
    [true, 'standard'],
    ['3d', 'keyboard3d'],
    ['3D', 'keyboard3d'],
    ['false', 'off'],
    [false, 'off'],
  ]) {
    const rec = reconcileConfigAliases({ periodicModelPicker: rawVal });
    assert.equal(rec.periodicModelPicker, expected, `periodicModelPicker=${JSON.stringify(rawVal)} must reconcile cleanly`);
    assert.equal(validateConfigEntry('periodicModelPicker', rec.periodicModelPicker), true);
  }

  const coerced = reconcileConfigAliases({
    projectPartitions: true,
    performanceMode: 'eco',
    ignoreReducedMotion: 'on',
    language: 'yue',
  });
  assert.equal(coerced.projectPartitions, 'on');
  assert.equal(coerced.performanceMode, 'performance');
  assert.equal(coerced.ignoreReducedMotion, true);
  assert.equal(coerced.language, 'zh-CN');

  const perfAuto = reconcileConfigAliases({ performanceMode: 'auto', projectPartitions: false, ignoreReducedMotion: 'off' });
  assert.equal(perfAuto.performanceMode, 'balanced');
  assert.equal(perfAuto.projectPartitions, 'off');
  assert.equal(perfAuto.ignoreReducedMotion, false);

  // 4. validateConfigEntry accepts safe custom fonts up to 160 chars and rejects invalid/control inputs
  assert.equal(validateConfigEntry('chatFontCustom', 'A'.repeat(160)), true);
  assert.equal(validateConfigEntry('chatFontCustom', 'A'.repeat(161)), false);
  assert.equal(validateConfigEntry('chatFontCustom', 'Inter\nBad'), false);
  assert.equal(validateConfigEntry('codeFontCustom', 'Fira\0Code'), false);
  assert.equal(validateConfigEntry('telemetryQuotaMode', 'full'), false);
  assert.equal(validateConfigEntry('projectPartitions', 'maybe'), false);
  assert.equal(validateConfigEntry('performanceMode', 'turbo'), false);
  assert.equal(validateConfigEntry('ignoreReducedMotion', 'yes'), false);
  assert.equal(validateConfigEntry('chatFont', 'comic-sans'), false);
  assert.equal(validateConfigEntry('codeFont', 'unknown-font'), false);
  assert.equal(validateConfigEntry('periodicModelPicker', 'hologram'), false);
});

test('mountOrSyncSettingsSection mounts via Turkish Görünüm fallback and prioritizes data-prism-anchor="appearance"', () => {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevStorage = globalThis.localStorage;

  const runMount = (setupDialog) => {
    const { doc, win, storage } = createMockDomEnv('dark');
    globalThis.document = doc;
    globalThis.window = win;
    globalThis.localStorage = storage;
    setupDialog(doc);
    settingsPanel.mountOrSyncSettingsSection({
      version: '1.0.9',
      lang: 'tr',
      getLang: () => 'tr',
      document: doc,
    });
    return doc;
  };

  try {
    // 1) Fallback title match with Turkish 'Görünüm'
    const docTr = runMount((doc) => {
      const h2 = doc.querySelector('[role="dialog"] h2');
      h2.textContent = 'Görünüm';
    });
    const mountedTr = docTr.getElementById(settingsPanel.SETTINGS_SEC_ID);
    assert.ok(mountedTr, 'Settings bridge must mount on Turkish Görünüm heading');
    assert.equal(mountedTr.getAttribute('data-ag-locale'), 'tr');

    // 2) Stable anchor attribute priority beats earlier title-matched panel and arbitrary future wordings
    const docAnchored = runMount((doc) => {
      const dlg = doc.querySelector('[role="dialog"]');
      const firstH2 = dlg.querySelector('h2');
      firstH2.textContent = 'Appearance';
      const secondPanel = doc.createElement('div');
      secondPanel.className = 'p-6';
      secondPanel.id = 'anchored-target-panel';
      const anchoredH2 = doc.createElement('h2');
      anchoredH2.textContent = 'Custom Renamed Appearance';
      anchoredH2.setAttribute('data-prism-anchor', 'appearance');
      const space = doc.createElement('div');
      space.className = 'space-y-2';
      secondPanel.appendChild(anchoredH2);
      secondPanel.appendChild(space);
      dlg.appendChild(secondPanel);
    });
    const mounted = docAnchored.getElementById(settingsPanel.SETTINGS_SEC_ID);
    assert.ok(mounted, 'Settings bridge must mount via data-prism-anchor="appearance"');
    assert.equal(mounted.closest('div.p-6')?.id, 'anchored-target-panel', 'Anchored heading must take priority over title fallback');
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevStorage;
  }
});

test('Dock Workspace blocks keyboard3d when DLC is missing/corrupted, wakes sleeping DLC, and Ch9 bridge forwards openSettings', async () => {
  const fs = require('node:fs');
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevDock = globalThis.__agPrismDock;

  try {
    const { doc, win } = createMockDomEnv('dark');
    const sb = { document: doc, console, setTimeout, clearTimeout };
    sb.window = sb;
    sb.globalThis = sb;
    const dockDir = path.join(ROOT, 'vendor', 'prism-dock');
    const vmCtx = vm.createContext(sb);
    for (const f of ['dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js', 'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-workspace.js']) {
      vm.runInContext(fs.readFileSync(path.join(dockDir, f), 'utf8'), vmCtx);
    }

    const state = { ...cdp.DEFAULT_CONFIG, periodicModelPicker: 'standard', showDownloadableContent: true };
    const toasts = [];
    const patches = [];
    const dockCalls = [];
    const host = doc.createElement('div');
    const st = { lang: 'en', activeSubtab: 'models', config: state, dlcState: { ok: true, packs: [{ id: 'periodic-keyboard-3d', installed: false }] } };
    const br = sb.__agPrismDockBridges;
    const renderWs = () =>
      sb.__agPrismDockModules.workspace.render(host, {
        doc, win: sb, lang: 'en', uiKit: sb.__agPrismDockUiKit, bridges: br,
        store: sb.__agPrismDockStore, el: br.createEl(doc), t: br.createTranslator(st, { doc, win: sb }),
        state: st, toast: (m, tn) => toasts.push([m, tn]), showHumanError: () => {},
        patchConfig: (p) => { patches.push(p); Object.assign(state, p); return Promise.resolve({ ok: true }); },
        callDock: async (a, p) => {
          dockCalls.push([a, p]);
          if (a === 'dlc-set-enabled') {
            return { ok: true, config: { periodicModelPicker: 'keyboard3d' } };
          }
          if (a === 'dlc-state') return st.dlcState;
          return { ok: true };
        },
        refresh: async () => renderWs(),
      });

    renderWs();
    const click3d = () => host.querySelector('[data-prism-key="periodicModelPicker"]').querySelector('button[data-value="keyboard3d"]').click();

    // 1. Missing/uninstalled DLC blocks keyboard3d and emits info hint
    click3d();
    assert.equal(state.periodicModelPicker, 'standard');
    assert.equal(toasts.at(-1)?.[1], 'info');

    // 2. Corrupted DLC blocks keyboard3d, emits error toast, and mounts integrity error card
    st.dlcState = { ok: true, packs: [{ id: 'periodic-keyboard-3d', installed: true, verified: false, corrupted: true, enabled: false }] };
    renderWs();
    click3d();
    assert.equal(state.periodicModelPicker, 'standard');
    assert.equal(toasts.at(-1)?.[1], 'error');
    assert.ok(host.querySelector('[data-testid="prism-ws-dlc-error"]').children.length > 0);

    // 3. Sleeping DLC wakes via dlc-set-enabled when user clicks keyboard3d
    st.dlcState = { ok: true, packs: [{ id: 'periodic-keyboard-3d', installed: true, verified: true, enabled: false, sleeping: true }] };
    renderWs();
    click3d();
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(dockCalls.some(([a, p]) => a === 'dlc-set-enabled' && p?.id === 'periodic-keyboard-3d'));

    // 4. Usable & enabled DLC commits periodicModelPicker='keyboard3d' directly via patchConfig
    st.dlcState = { ok: true, packs: [{ id: 'periodic-keyboard-3d', installed: true, verified: true, enabled: true, sleeping: false }] };
    renderWs();
    click3d();
    assert.equal(state.periodicModelPicker, 'keyboard3d');
    assert.equal(patches.at(-1)?.periodicModelPicker, 'keyboard3d');

    // 5. Ch9 settingsPanel.openSettings forwards workspace & system tabs to __agPrismDock.open
    const openCalls = [];
    win.__agPrismDock = { open: (arg) => openCalls.push(arg) };
    globalThis.document = doc;
    globalThis.window = win;
    settingsPanel.openSettings('workspace');
    settingsPanel.openSettings('modules');
    assert.deepEqual(openCalls, [{ tab: 'workspace' }, { tab: 'system' }]);
  } finally {
    if (prevDock === undefined) delete globalThis.__agPrismDock;
    else globalThis.__agPrismDock = prevDock;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

test('Thought AI allowInsecureHttp passthrough, daemon RPC failure logging (redacted+throttled), and client insecure_http triage', async (t) => {
  const fs = await import('node:fs');
  const http = await import('node:http');
  const os = await import('node:os');
  const { ThoughtTranslatorService } = await import('../vendor/thought-translator/translator-service.mjs');
  const { RpcDispatcher } = await import('../src/daemon/rpc-dispatcher.mjs');
  const { THOUGHT_BINDING } = await import('../src/daemon/constants.mjs');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-thought-http-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  // 1) Local HTTP proxy forwarding http://203.0.113.10/v1/* (real proxy-fetch-transport path, 0 transport stub)
  const proxiedPaths = [];
  const proxyServer = http.createServer((req, res) => {
    proxiedPaths.push(`${req.method} ${req.url}`);
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.url.endsWith('/v1/models')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: [{ id: 'glm-5.3-flash' }] }));
        return;
      }
      let parsed = {};
      try { parsed = JSON.parse(body || '{}'); } catch {}
      if (parsed.stream) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '我先检查一下配置文件。' } }] })}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }
      const userMsg = String(parsed?.messages?.find((m) => m.role === 'user')?.content || '');
      const reply = userMsg.startsWith('[0]') ? '[0] 正在检查配置文件' : '你好';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: reply }, finish_reason: 'stop' }] }));
    });
  });
  await new Promise((resolve) => proxyServer.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => proxyServer.close(resolve)));
  const proxyPort = proxyServer.address().port;

  const cfgPath = path.join(tmpDir, 'thought.json');
  const cachePath = path.join(tmpDir, 'cache.json');
  fs.writeFileSync(cfgPath, JSON.stringify({
    activeProfileId: 'p-http',
    proxyMode: 'auto',
    profiles: [{
      id: 'p-http', name: 'HTTP Relay', protocol: 'openai-compat',
      baseUrl: 'http://relay.lan/v1',
      model: 'glm-5.3-flash', useProxy: true, allowInsecureHttp: true,
    }],
  }), 'utf8');

  const svc = new ThoughtTranslatorService({
    configDir: tmpDir,
    configFile: cfgPath,
    cacheFile: cachePath,
    allowInsecureHttp: false,
    allowPrivateIp: false,
    proxyEnv: { HTTP_PROXY: `http://127.0.0.1:${proxyPort}` },
    dnsLookup: async () => [{ address: '203.0.113.10', family: 4 }],
  });

  // Instance default remains false, while profile opt-in allowInsecureHttp:true succeeds across all AI entrypoints
  assert.equal(svc._allowInsecureHttp, false);
  const creds = svc._resolveEffectiveCredentials({});
  assert.equal(creds.allowInsecureHttp, true);

  const diag = await svc.diagnose({ mode: 'ai' });
  assert.equal(diag.connectivity.ok, true, diag.connectivity.error);
  assert.equal(diag.connectivity.status, 200);

  const modelsRes = await svc.fetchModels({});
  assert.equal(modelsRes.ok, true, modelsRes.error);
  assert.deepEqual(modelsRes.models, ['glm-5.3-flash']);

  const connRes = await svc.testConnection({});
  assert.equal(connRes.ok, true, connRes.error);
  assert.equal(connRes.status, 200);

  const trRes = await svc.translateThought({
    text: 'Let me inspect the configuration files before updating the runtime behavior.',
    mode: 'ai',
    force: true,
  });
  assert.equal(trRes.ok, true, trRes.error);
  assert.equal(trRes.engine, 'ai');
  assert.equal(trRes.text, '我先检查一下配置文件。');

  const toolRes = await svc.translateToolSummariesBatch({
    items: ['Inspecting configuration files in workspace'],
    mode: 'ai',
    force: true,
  });
  assert.equal(toolRes.ok, true, toolRes.error);
  assert.equal(toolRes.engine, 'ai');
  assert.equal(toolRes.items[0], '正在检查配置文件');
  assert.ok(proxiedPaths.length >= 5, `expected real proxied requests, got ${proxiedPaths.length}`);

  // Direct calls without profile opt-in STILL fail closed on plain http:// (both proxy & pinned direct)
  await assert.rejects(
    () => svc._request('http://203.0.113.10/v1/models', { method: 'GET' }),
    /Plain HTTP requires allowInsecureHttp/
  );
  await assert.rejects(
    () => svc._request('http://203.0.113.10/v1/models', { method: 'GET' }, { proxyMode: 'direct' }),
    /Plain HTTP requires allowInsecureHttp/
  );
  await assert.rejects(
    () => svc.requestChatCompletion({
      baseUrl: 'http://203.0.113.10/v1', apiKey: 'sk-test-key', model: 'glm-5.3-flash',
      messages: [{ role: 'user', content: 'hi' }],
      allowInsecureHttp: false,
    }),
    { code: 'INSECURE_HTTP' }
  );
  const optInChat = await svc.requestChatCompletion({
    baseUrl: 'http://203.0.113.10/v1', apiKey: 'sk-test-key', model: 'glm-5.3-flash',
    messages: [{ role: 'user', content: 'hi' }],
    allowInsecureHttp: true,
  });
  assert.equal(optInChat.ok, true);
  assert.ok(String(optInChat.text || '').length > 0, `expected non-empty reply text, got ${JSON.stringify(optInChat.text)}`);

  // Profile with allowInsecureHttp:false stays strictly blocked on a fresh service instance
  const blockedCfgPath = path.join(tmpDir, 'thought-blocked.json');
  fs.writeFileSync(blockedCfgPath, JSON.stringify({
    activeProfileId: 'p-blocked',
    proxyMode: 'auto',
    profiles: [{
      id: 'p-blocked', name: 'Blocked HTTP', protocol: 'openai-compat',
      baseUrl: 'http://203.0.113.10/v1', apiKey: 'sk-test-blocked-key-1234',
      model: 'glm-5.3-flash', useProxy: true, allowInsecureHttp: false,
    }],
  }), 'utf8');
  const blockedSvc = new ThoughtTranslatorService({
    configDir: tmpDir,
    configFile: blockedCfgPath,
    cacheFile: path.join(tmpDir, 'cache-blocked.json'),
    allowInsecureHttp: false,
    allowPrivateIp: false,
    proxyEnv: { HTTP_PROXY: `http://127.0.0.1:${proxyPort}` },
    dnsLookup: async () => [{ address: '203.0.113.10', family: 4 }],
  });
  const blockedDiag = await blockedSvc.diagnose({ mode: 'ai' });
  assert.equal(blockedDiag.connectivity.ok, false);
  assert.equal(blockedDiag.connectivity.reason, 'invalid_base_url');
  const blockedTr = await blockedSvc.translateThought({
    text: 'Checking whether plaintext http stays blocked when opt-in is false.',
    mode: 'ai',
    force: true,
  });
  assert.equal(blockedTr.ok, false);
  assert.match(blockedTr.error, /Plaintext http:\/\//i);

  // 2) RpcDispatcher handleThoughtBinding logs redacted & throttled failures to daemon log and skips cancelled
  const rpcLogs = [];
  let fakeNow = 100000;
  let mockOutcome = { ok: false, error: 'Plain HTTP requires allowInsecureHttp token=sk-supersecret1234567890' };
  const rpc = new RpcDispatcher({
    channelOrchestrator: {
      log: (m) => rpcLogs.push(m),
      ensureThoughtService: async () => ({
        async translateThought() {
          if (mockOutcome instanceof Error) throw mockOutcome;
          return mockOutcome;
        },
      }),
    },
    clock: { now: () => fakeNow, setTimeout, clearTimeout },
  });
  const evals = [];
  const fakeEntry = {
    session: { closed: false, send: async (_m, p) => { evals.push(p.expression); return {}; } },
    contextFrames: new Map(),
  };
  const sendThoughtRpc = (id) => rpc.handleBindingCall(fakeEntry, {
    name: THOUGHT_BINDING,
    payload: JSON.stringify({ id, action: 'translate-stream', input: { text: 'hello', mode: 'ai' } }),
    executionContextId: undefined,
  });

  await sendThoughtRpc(1);
  assert.equal(rpcLogs.length, 1);
  assert.ok(rpcLogs[0].includes('[!] thought:translate-stream failed: Plain HTTP requires allowInsecureHttp'));
  assert.equal(rpcLogs[0].includes('sk-supersecret1234567890'), false, 'daemon log must redact API keys');

  // Same error within 15s is suppressed; after 15s logs once with (+1 suppressed)
  fakeNow += 5000;
  await sendThoughtRpc(2);
  assert.equal(rpcLogs.length, 1);
  fakeNow += 16000;
  await sendThoughtRpc(3);
  assert.equal(rpcLogs.length, 2);
  assert.ok(rpcLogs[1].includes('(+1 suppressed)'));

  // Cancelled translation produces 0 error logs
  mockOutcome = { ok: false, cancelled: true };
  fakeNow += 20000;
  await sendThoughtRpc(4);
  assert.equal(rpcLogs.length, 2);

  // Thrown exception is caught, redacted, and logged
  mockOutcome = new Error('Crash with Bearer secret_bearer_token_987654321');
  fakeNow += 20000;
  await sendThoughtRpc(5);
  assert.equal(rpcLogs.length, 3);
  assert.equal(rpcLogs[2].includes('secret_bearer_token_987654321'), false);

  // 3) thought-client.js classifies Plain HTTP / allowInsecureHttp as insecure_http with 9-locale non-CJK purity
  const clientSrc = fs.readFileSync(path.join(ROOT, 'vendor/thought-translator/thought-client.js'), 'utf8');
  const classifyMatch = clientSrc.match(/function classifyFailureReason\(resOrErr\) \{[\s\S]*?\n  \}/);
  assert.ok(classifyMatch, 'classifyFailureReason must exist');
  const classify = vm.runInNewContext(`(() => { const currentMode = 'ai'; ${classifyMatch[0]}; return classifyFailureReason; })()`);
  assert.equal(classify({ ok: false, error: 'Plain HTTP requires allowInsecureHttp' }), 'insecure_http');
  assert.equal(classify({ ok: false, error: 'Plaintext http:// is blocked for non-loopback endpoints' }), 'insecure_http');
  assert.equal(classify({ ok: false, reason: 'insecure_http' }), 'insecure_http');
  assert.equal(classify({ ok: false, error: 'AI HTTP 500: internal error' }), 'generic');
  assert.equal(classify({ ok: false, error: 'HTTP 401: invalid api key' }), 'auth');
  assert.equal(classify({ ok: false, error: 'The operation was aborted' }), 'timeout');
  assert.equal(classify({ ok: false, error: 'The operation was aborted due to timeout' }), 'timeout');
  const packMatch = clientSrc.match(/const ZH_TW_PACK = ([\s\S]*?);\n  const CLIENT_I18N = (\{[\s\S]*?\n  \});/);
  assert.ok(packMatch, 'CLIENT_I18N block must be parseable');
  const packs = vm.runInNewContext(`(() => { const ZH_TW_PACK = ${packMatch[1]}; return ${packMatch[2]}; })()`);
  const hanRe = /[\u4e00-\u9fff]/;
  for (const loc of ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr']) {
    assert.equal(packs[loc].length, 27, `CLIENT_I18N[${loc}] must have 27 entries (0..26)`);
    assert.ok(packs[loc][25] && packs[loc][26], `CLIENT_I18N[${loc}] must define insecure_http error & badge text`);
    if (['en', 'es', 'fr', 'de', 'tr'].includes(loc)) {
      assert.equal(hanRe.test(packs[loc][25]) || hanRe.test(packs[loc][26]), false, `Non-CJK ${loc} must contain 0 Han chars`);
    }
  }
});

test('Thought stream always-thinking models use reasoning_effort=low directly/via 400 fallback & mid-stream TimeoutError is preserved', async (t) => {
  const fs = await import('node:fs');
  const http = await import('node:http');
  const os = await import('node:os');
  const { ThoughtTranslatorService, buildNoThinkingParams } = await import('../vendor/thought-translator/translator-service.mjs');
  const { fetchViaProxy } = await import('../sidecars/daemon/proxy-fetch-transport.mjs');

  // 1) GLM-5+ directly maps to reasoning_effort:'low', while GLM-4.x retains thinking.type='disabled'
  assert.deepEqual(buildNoThinkingParams('glm-5.3-flash', 'http://216.36.109.246/v1'), { reasoning_effort: 'low' });
  assert.deepEqual(buildNoThinkingParams('zhipu/glm-5', 'https://open.bigmodel.cn/api/paas/v4'), { reasoning_effort: 'low' });
  assert.deepEqual(buildNoThinkingParams('glm-4.5', 'https://open.bigmodel.cn/api/paas/v4'), { thinking: { type: 'disabled' } });

  // 2) Generic always-thinking model rejecting thinking.type='disabled' with 400 upgrades to reasoning_effort:'low' & caches it
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-always-think-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
  const sentBodies = [];
  const enc = new TextEncoder();
  const svc = new ThoughtTranslatorService({
    configDir: tmpDir,
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body || '{}'));
      sentBodies.push(body);
      if (body.thinking?.type === 'disabled') {
        return new Response(
          JSON.stringify({ error: { message: '该模型始终思考，不支持关闭思考；请使用 low、high 或 max。', code: '1210' } }),
          { status: 400, headers: { 'content-type': 'application/json' } }
        );
      }
      if (body.reasoning_effort !== 'low') {
        throw new Error('Must NOT drop to unbounded thinking when upstream requested low/high/max effort');
      }
      if (body.stream) {
        const stream = new ReadableStream({
          start(c) {
            c.enqueue(enc.encode('data: {"choices":[{"delta":{"reasoning_content":"brief"}}]}\n\n'));
            c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"我先核对布局缓存。"}}]}\n\n'));
            c.enqueue(enc.encode('data: [DONE]\n\n'));
            c.close();
          },
        });
        return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: '[0] 核对缓存' }, finish_reason: 'stop' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  svc.saveConfig({
    activeProfileId: 'always-think',
    proxyMode: 'direct',
    profiles: [{
      id: 'always-think', name: 'Always Think', protocol: 'openai-compat',
      baseUrl: 'https://relay.example.com/v1', apiKey: 'sk-test-always-think-1234', model: 'deepseek-r2-thinking',
    }],
  });

  const partials = [];
  const r1 = await svc.translateAiStream('Check layout cache before rendering sidebar.', (p) => partials.push(p));
  assert.equal(r1.text, '我先核对布局缓存。');
  assert.equal(sentBodies.length, 2, 'First call upgrades 400 thinking.disabled -> reasoning_effort:low');
  assert.deepEqual(sentBodies[0].thinking, { type: 'disabled' });
  assert.equal(sentBodies[1].reasoning_effort, 'low');
  assert.equal(sentBodies[1].thinking, undefined);
  assert.equal(svc._thinkingParamOverrides.get('https://relay.example.com/v1|deepseek-r2-thinking')?.reasoning_effort, 'low');
  assert.equal(svc._noThinkRejectedKeys.has('https://relay.example.com/v1|deepseek-r2-thinking'), false);

  // Second call & non-stream requestChatCompletion reuse cached reasoning_effort:'low' directly in 1 request
  sentBodies.length = 0;
  const r2 = await svc.translateAiStream('Second thought block to translate.');
  assert.equal(r2.text, '我先核对布局缓存。');
  assert.equal(sentBodies.length, 1);
  assert.equal(sentBodies[0].reasoning_effort, 'low');

  sentBodies.length = 0;
  const batchRes = await svc.translateToolSummariesBatch({ items: ['Inspecting cache state'], mode: 'ai', force: true });
  assert.equal(batchRes.ok, true);
  assert.equal(sentBodies.length, 1);
  assert.equal(sentBodies[0].reasoning_effort, 'low');

  // 3) Mid-stream TimeoutError through proxy-fetch-transport preserves TimeoutError instead of generic AbortError
  const stallProxy = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.write('data: {"choices":[{"delta":{"reasoning_content":"still thinking"}}]}\n\n');
    // Intentionally keep stream open to trigger mid-stream TimeoutError
  });
  await new Promise((resolve) => stallProxy.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => stallProxy.close(resolve)));
  const stallPort = stallProxy.address().port;

  const ctl = new AbortController();
  const timeoutTimer = setTimeout(() => {
    ctl.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
  }, 80);
  try {
    const res = await fetchViaProxy(
      'http://203.0.113.10/v1/chat/completions',
      { method: 'POST', body: '{}', signal: ctl.signal },
      { protocol: 'http:', hostname: '127.0.0.1', port: stallPort },
      { allowInsecureHttp: true, allowPrivateIp: false }
    );
    const reader = res.body.getReader();
    const first = await reader.read();
    assert.equal(first.done, false);
    await assert.rejects(() => reader.read(), (err) => err?.name === 'TimeoutError' && /timeout/i.test(String(err?.message || '')));
  } finally {
    clearTimeout(timeoutTimer);
  }
});

test('Ch9 Wave 0b hot-upgrade compat: probe & reuse detect legacy unready Ch9, ui-runtime forwards full bridge context and requests Ch9 when absent', () => {
  const PAGE_HEALTH_PROBE_EXPRESSION = cdp.buildPageHealthProbeExpression();
  const ch9Expr = cdp.buildSettingsChannelExpression(null, { noDiskCache: true });
  const hashMatch = /const targetHash = "([^"]+)"/.exec(ch9Expr);
  assert.ok(hashMatch && hashMatch[1]);
  const ch9Hash = hashMatch[1];

  const { doc } = createMockDomEnv('dark');
  const dlg = doc.querySelector('[role="dialog"]');
  const legacySec = doc.createElement('div');
  legacySec.id = 'ag-cs-settings-sec';
  dlg.querySelector('.p-6').appendChild(legacySec);

  const probeSandbox = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/index.html', protocol: 'vscode-file:', hostname: '' },
    __agPrismSettingsPanel: { __prismCodeHash: ch9Hash, mountOrSyncSettingsSection: () => {} },
  };
  probeSandbox.window = probeSandbox;
  probeSandbox.globalThis = probeSandbox;
  const oldProbe = vm.runInNewContext(PAGE_HEALTH_PROBE_EXPRESSION, probeSandbox);
  assert.equal(oldProbe.hasSettingsPanel, false, 'Legacy Ch9 without __agSettingsReady=true must report hasSettingsPanel=false');
  assert.equal(oldProbe.needsSettingsChannel, true, 'Open dialog without ready Ch9 bridge must request Ch9 hot-upgrade');

  // Even if __prismCodeHash matched, Ch9 expression must NOT reuse unready legacy handle
  probeSandbox.setTimeout = setTimeout;
  probeSandbox.clearTimeout = clearTimeout;
  probeSandbox.console = console;
  probeSandbox.self = probeSandbox;
  probeSandbox.top = probeSandbox;
  probeSandbox.__agPrism = {
    sync() {
      probeSandbox.__agPrismSettingsPanel?.mountOrSyncSettingsSection?.({ lang: 'en', document: doc });
    },
  };
  const reloadRes = vm.runInNewContext(ch9Expr, probeSandbox);
  assert.equal(reloadRes.ok, true);
  assert.equal(reloadRes.reused, undefined, 'Must remount instead of reusing unready Ch9');
  assert.equal(probeSandbox.__agSettingsReady, true);
  assert.equal(doc.getElementById('ag-cs-settings-sec')?.getAttribute('data-ag-prism-settings-bridge'), '1');
  const upgradedProbe = vm.runInNewContext(PAGE_HEALTH_PROBE_EXPRESSION, probeSandbox);
  assert.equal(upgradedProbe.hasSettingsPanel, true);
  assert.equal(upgradedProbe.needsSettingsChannel, false);

  // ui-runtime ensureSettingsSection: requests Ch9 when __agPrismSettingsPanel is missing, and invokes bridge with runSettingsGroupGlide when ready
  const makeRtSandbox = (withBridge) => {
    const calls = [];
    const rtEnv = createMockDomEnv('dark');
    const rtTimers = new Set();
    let receivedCtx = null;
    const rtSb = {
      document: rtEnv.doc,
      location: { href: 'https://127.0.0.1:42000/', pathname: '/' },
      navigator: { language: 'en-US', languages: ['en-US'] },
      innerWidth: 1200,
      innerHeight: 800,
      devicePixelRatio: 1,
      addEventListener() {},
      removeEventListener() {},
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1', getPropertyValue: () => '' }),
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
      ResizeObserver: class { observe() {} disconnect() {} },
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
      setTimeout: (fn, ms) => { const id = setTimeout(fn, ms); rtTimers.add(id); return id; },
      clearTimeout: (id) => { rtTimers.delete(id); clearTimeout(id); },
      setInterval: () => 1,
      clearInterval: () => {},
      performance: { now: () => Date.now() },
      [cdp.SETTING_BINDING]: (p) => calls.push(JSON.parse(p)),
      ...(withBridge
        ? {
            __agSettingsReady: true,
            __agPrismSettingsPanel: {
              mountOrSyncSettingsSection(ctx) { receivedCtx = ctx; },
            },
          }
        : null),
    };
    rtSb.window = rtSb;
    rtSb.globalThis = rtSb;
    rtSb.self = rtSb;
    rtSb.top = rtSb;
    vm.runInNewContext(cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: 'en', palette: 'warm' }), rtSb);
    rtSb.__agPrism?.destroy?.();
    for (const id of rtTimers) clearTimeout(id);
    return { calls, receivedCtx };
  };

  const missingRes = makeRtSandbox(false);
  assert.ok(missingRes.calls.some((c) => c && c.action === 'request-settings-panel'), 'Missing Ch9 bridge must request Ch9');
  const readyRes = makeRtSandbox(true);
  assert.ok(readyRes.receivedCtx, 'Ready Ch9 bridge must receive context from ensureSettingsSection');
  assert.equal(readyRes.receivedCtx.lang, 'en');
  assert.equal(readyRes.receivedCtx.settings.palette, 'warm');
  assert.equal(typeof readyRes.receivedCtx.runSettingsGroupGlide, 'function');
});
