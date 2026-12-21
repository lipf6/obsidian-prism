// Prism Dock Ch20 通道注册、文件/CSS 卫生、9 语种词典与 Shadow DOM 运行时集成测试
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createSettingsMiniDom, assertCssHygiene, assertFileHygiene } from './helpers/mini-dom.mjs';
import { AGY_DOCK_MANAGED_HIDE_CSS } from '../scripts/build-agy-dock-zip.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const VENDOR_DOCK_DIR = path.join(ROOT, 'vendor', 'prism-dock');
const BUILDER_FILE = path.join(ROOT, 'src', 'channels', 'builders-prism-dock.cjs');
const cdp = require(path.join(ROOT, 'cdp.js'));

const CANONICAL_9_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr'];
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const BANNED_TERM_RE = /octopath|八方旅人/i;
const DOM_SINK_RE = /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/;

const DOCK_RUNTIME_FILES = [
  'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
  'dock-i18n-v2-vi.js', 'dock-i18n-v2-pt-br.js',
  'dock-i18n-v3-cjk.js', 'dock-i18n-v3-latin.js', 'dock-bridges.js',
  'dock-store.js', 'dock-ui-kit.js', 'dock-specimen.js',
  'dock-tab-appearance.js', 'dock-tab-themes.js', 'dock-tab-wallpaper-optics.js', 'dock-tab-wallpaper.js',
  'dock-tab-workspace.js', 'dock-tab-mascot.js', 'dock-tab-ai-profiles.js',
  'dock-tab-ai.js', 'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
  'dock-host-trigger.js', 'dock-shell.js',
];

function findUniversalSelectors(css) {
  const clean = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
  const hits = [];
  let depth = 0;
  let buf = '';
  for (const ch of clean) {
    if (ch === '{') {
      if (depth === 0) {
        const header = buf.trim();
        if (header && !header.startsWith('@') && header.replace(/\[[^\]]*\]/g, '').includes('*')) {
          hits.push(header);
        }
      }
      depth += 1;
      buf = '';
    } else if (ch === '}') {
      depth = Math.max(0, depth - 1);
      buf = '';
    } else if (depth === 0) {
      buf += ch;
    }
  }
  return hits;
}

function createDockTestEnv() {
  const { doc } = createSettingsMiniDom();
  const origCreateElement = doc.createElement.bind(doc);

  const patchEl = (node) => {
    if (!node || node.__agDockPatched) return node;
    node.__agDockPatched = true;
    const listeners = new Map();
    Object.defineProperty(node, 'childNodes', { get: () => node.children, configurable: true });
    node.focus = () => {};
    node.select = () => {};
    node.scrollIntoView = () => {};
    const origAppend = node.appendChild.bind(node);
    node.appendChild = (child) => {
      if (child?.parentElement && child.parentElement !== node) child.parentElement.removeChild(child);
      return origAppend(child);
    };
    node.insertBefore = (child, ref) => {
      if (child?.parentElement) child.parentElement.removeChild(child);
      const idx = ref ? node.children.indexOf(ref) : -1;
      child.parentElement = node;
      child.parentNode = node;
      if (idx >= 0) node.children.splice(idx, 0, child);
      else node.children.push(child);
      return child;
    };
    node.replaceChildren = (...next) => {
      while (node.children.length) node.removeChild(node.children[0]);
      for (const ch of next) {
        if (typeof ch === 'string') node.appendChild(doc.createTextNode(ch));
        else if (ch) node.appendChild(ch);
      }
    };
    node.addEventListener = (ev, fn) => {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    };
    node.removeEventListener = (ev, fn) => {
      const list = listeners.get(ev);
      const idx = list ? list.indexOf(fn) : -1;
      if (idx >= 0) list.splice(idx, 1);
    };
    node.dispatchEvent = (ev) => {
      const e = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
      if (!e.target) e.target = node;
      if (!e.preventDefault) e.preventDefault = () => {};
      if (!e.stopPropagation) e.stopPropagation = () => {};
      for (const fn of [...(listeners.get(e.type) || [])]) fn(e);
      return true;
    };
    node.click = () => { if (!node.disabled) node.dispatchEvent({ type: 'click', target: node }); };
    node.classList = {
      add(...cs) {
        const set = new Set(node.className ? node.className.split(/\s+/).filter(Boolean) : []);
        for (const c of cs) if (c) set.add(String(c));
        node.className = [...set].join(' ');
      },
      remove(...cs) {
        const drop = new Set(cs.map(String));
        node.className = (node.className || '').split(/\s+/).filter((x) => x && !drop.has(x)).join(' ');
      },
      contains(c) { return (node.className || '').split(/\s+/).includes(String(c)); },
      toggle(c, force) {
        const on = force === undefined ? !this.contains(c) : Boolean(force);
        if (on) this.add(c);
        else this.remove(c);
        return on;
      },
    };
    const styleProps = new Map();
    node.style = {
      cssText: '',
      setProperty(k, v) { styleProps.set(String(k), String(v ?? '')); node.style[k] = String(v ?? ''); },
      removeProperty(k) { const prev = styleProps.get(String(k)) || ''; styleProps.delete(String(k)); delete node.style[k]; return prev; },
      getPropertyValue(k) { return styleProps.get(String(k)) || ''; },
    };
    node.attachShadow = ({ mode = 'open' } = {}) => {
      const sr = patchEl(origCreateElement('shadow-root'));
      sr.nodeType = 11;
      sr.mode = mode;
      sr.host = node;
      node.shadowRoot = sr;
      return sr;
    };
    return node;
  };

  doc.createElement = (tag) => patchEl(origCreateElement(tag));
  doc.createElementNS = (_ns, tag) => doc.createElement(tag);
  doc.createTextNode = (text) => {
    const t = {
      nodeType: 3, tagName: '#TEXT', id: '', textContent: String(text ?? ''),
      children: [], parentElement: null, parentNode: null,
      classList: { contains: () => false }, hasAttribute: () => false, getAttribute: () => null,
      remove() { if (t.parentElement) t.parentElement.removeChild(t); },
    };
    return t;
  };
  patchEl(doc.documentElement);
  patchEl(doc.head);
  patchEl(doc.body);

  const toolbar = doc.createElement('div');
  toolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  const overviewBtn = doc.createElement('button');
  overviewBtn.setAttribute('data-testid', 'toggle-overview-panel');
  toolbar.appendChild(overviewBtn);
  const auxSplit = doc.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  doc.body.appendChild(toolbar);
  doc.body.appendChild(auxSplit);

  let now = 0;
  let nextTid = 1;
  const timers = new Map();
  const fakeSetTimeout = (fn, ms = 0) => {
    const id = nextTid++;
    timers.set(id, { fn, due: now + Math.max(0, Number(ms) || 0) });
    return id;
  };
  const fakeClearTimeout = (id) => { timers.delete(id); };
  const advanceTimersBy = (ms) => {
    const target = now + ms;
    while (true) {
      let pickedId = null;
      let picked = null;
      for (const [id, item] of timers.entries()) {
        if (item.due <= target && (!picked || item.due < picked.due)) { pickedId = id; picked = item; }
      }
      if (!picked) break;
      timers.delete(pickedId);
      now = picked.due;
      picked.fn();
    }
    now = target;
  };

  const winListeners = new Map();
  const settingPatches = [];
  const dockCalls = [];
  const sandbox = {
    document: doc,
    navigator: { language: 'zh-CN' },
    console,
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
    requestAnimationFrame: (fn) => fakeSetTimeout(fn, 16),
    cancelAnimationFrame: fakeClearTimeout,
    MutationObserver: class MockMutationObserver { observe() {} disconnect() {} },
    CustomEvent: class MockCustomEvent {
      constructor(type, opts = {}) { this.type = type; this.detail = opts.detail ?? null; }
    },
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const list = winListeners.get(ev);
      const idx = list ? list.indexOf(fn) : -1;
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(ev) {
      const e = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
      if (!e.preventDefault) e.preventDefault = () => {};
      if (!e.stopPropagation) e.stopPropagation = () => {};
      for (const fn of [...(winListeners.get(e.type) || [])]) fn(e);
      return true;
    },
    __agPrismSetting(raw) { settingPatches.push(JSON.parse(raw)); },
    __agPrismDockCall(raw) {
      const req = JSON.parse(raw);
      dockCalls.push(req);
      if (req.action === 'module-enable') {
        const cur = String(sandbox.__agPrismDock?.getState?.()?.config?.hiddenDockTabs || '');
        const next = cur.split(',').map((s) => s.trim()).filter((s) => s && s !== req.payload?.moduleId).join(',');
        sandbox.__agPrismDockResolve?.(req.id, { ok: true, config: { hiddenDockTabs: next } });
      } else if (req.action === 'module-overhead') {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true, modules: [] });
      } else if (req.action === 'dlc-state') {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true, installed: [], packs: [] });
      } else {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true });
      }
    },
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  for (const file of DOCK_RUNTIME_FILES) {
    const fp = path.join(VENDOR_DOCK_DIR, file);
    vm.runInContext(fs.readFileSync(fp, 'utf8'), ctx, { filename: fp });
  }
  return { doc, sandbox, toolbar, overviewBtn, auxSplit, settingPatches, dockCalls, advanceTimersBy };
}

test('1. Ch20 prismDock registration, compiled budget (<= 294,912 B), and PRISM_DOCK_REMOVE_EXPRESSION cleanup', () => {
  const ch = cdp.findChannel('prismDock');
  assert.ok(ch, 'cdp.findChannel("prismDock") must exist');
  assert.equal(ch.channelNumber, 20);
  assert.equal(ch.budgetBytes, 294912);
  assert.equal(typeof cdp.buildPrismDockExpression, 'function');

  const expr = cdp.buildPrismDockExpression(cdp.DEFAULT_CONFIG, { noDiskCache: true });
  assert.equal(typeof expr, 'string');
  const bytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(bytes > 0, 'buildPrismDockExpression must return a non-empty payload');
  assert.ok(bytes <= 294912, `Ch20 compiled payload ${bytes} B must stay <= 294,912 B`);

  assert.equal(typeof cdp.PRISM_DOCK_REMOVE_EXPRESSION, 'string');
  const { doc } = createSettingsMiniDom();
  const trig = doc.createElement('button');
  trig.setAttribute('data-testid', 'ag-prism-dock-trigger');
  const host = doc.createElement('div');
  host.setAttribute('data-testid', 'ag-prism-dock-host');
  const portal = doc.createElement('div');
  portal.setAttribute('id', 'ag-prism-overlay-portal');
  doc.body.appendChild(trig);
  doc.body.appendChild(host);
  doc.body.appendChild(portal);

  let destroyed = 0;
  let disposed = 0;
  const sandbox = {
    document: doc,
    __agPrismDock: { destroy() { destroyed += 1; } },
    __agPrismDockBridge: { dispose() { disposed += 1; } },
    __agPrismDockModules: { appearance: {} },
    __agPrismDockSlots: [],
    __agPrismDockI18n: { packs: {} },
    __agPrismDockBridges: {},
    __agPrismDockStore: {},
    __agPrismDockUiKit: {},
    __agPrismDockSpecimen: {},
    __agPrismDockCssText: '.prism-dock{}',
    __agPrismDockCodeHash: 'abc123',
    __agPrismDockWpGallery: { renderGallery() {} },
    __agPrismDockWpGalleryHash: 'gal123',
    __agPrismDockResolve: () => {},
    __agPrismAgyDockManaged: true,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const res = vm.runInNewContext(cdp.PRISM_DOCK_REMOVE_EXPRESSION, sandbox);
  assert.deepEqual({ ...res }, { ok: true, status: 'off' });
  assert.equal(destroyed, 1);
  assert.equal(disposed, 1);
  assert.equal(doc.querySelector('[data-testid="ag-prism-dock-trigger"]'), null);
  assert.equal(doc.querySelector('[data-testid="ag-prism-dock-host"]'), null);
  assert.equal(doc.getElementById('ag-prism-overlay-portal'), null);
  for (const key of [
    '__agPrismDock', '__agPrismDockModules', '__agPrismDockSlots', '__agPrismDockI18n',
    '__agPrismDockBridges', '__agPrismDockStore', '__agPrismDockUiKit', '__agPrismDockSpecimen', '__agPrismDockCssText', '__agPrismDockCodeHash',
    '__agPrismDockBridge', '__agPrismDockResolve', '__agPrismAgyDockManaged',
    '__agPrismHostSettingsBridge', '__agPrismDockSystemAbout',
    '__agPrismDockAiProfiles', '__agPrismDockWallpaperOptics',
    '__agPrismDockWpGallery', '__agPrismDockWpGalleryHash',
  ]) {
    assert.equal(sandbox[key], undefined, `${key} must be deleted by PRISM_DOCK_REMOVE_EXPRESSION`);
  }

  // Non-empty #ag-prism-overlay-portal (shared by other channels) MUST be preserved
  const sharedPortal = doc.createElement('div');
  sharedPortal.setAttribute('id', 'ag-prism-overlay-portal');
  sharedPortal.appendChild(doc.createElement('div'));
  doc.body.appendChild(sharedPortal);
  const res2 = vm.runInNewContext(cdp.PRISM_DOCK_REMOVE_EXPRESSION, sandbox);
  assert.deepEqual({ ...res2 }, { ok: true, status: 'off' });
  assert.ok(doc.getElementById('ag-prism-overlay-portal'), 'non-empty #ag-prism-overlay-portal must be preserved');
});

test('2. File & CSS hygiene for vendor/prism-dock/* and src/channels/builders-prism-dock.cjs', () => {
  assert.ok(fs.existsSync(BUILDER_FILE), 'src/channels/builders-prism-dock.cjs must exist');
  const vendorFiles = fs.readdirSync(VENDOR_DOCK_DIR, { withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => path.join(VENDOR_DOCK_DIR, d.name))
    .sort();
  assert.ok(vendorFiles.length > 0, 'vendor/prism-dock must contain files');

  const allFiles = [...vendorFiles, BUILDER_FILE];
  assertFileHygiene(allFiles);

  let cssCount = 0;
  for (const fp of allFiles) {
    const rel = path.relative(ROOT, fp).replace(/\\/g, '/');
    const buf = fs.readFileSync(fp);
    assert.ok(buf.length <= 40960, `${rel} size ${buf.length} B must be <= 40,960 B`);
    const text = buf.toString('utf8');
    const lines = text.endsWith('\n') ? text.split('\n').length - 1 : text.split('\n').length;
    assert.ok(lines <= 800, `${rel} lines ${lines} must be <= 800`);
    assert.equal(DOM_SINK_RE.test(text), false, `${rel} must contain 0 innerHTML/outerHTML/insertAdjacentHTML`);
    if (fp.endsWith('.css')) {
      cssCount += 1;
      assertCssHygiene(text, rel);
      assert.deepEqual(findUniversalSelectors(text), [], `${rel} must contain 0 * universal selectors`);
    }
  }
  assert.ok(cssCount >= 4, 'Expected at least 4 CSS files in vendor/prism-dock (including dock-swiss.css)');
});

test('3. 9-locale parity, 0 Hanzi in dock-i18n-latin.js, and 0 banned game terms in vendor/prism-dock/*', () => {
  const cjkPath = path.join(VENDOR_DOCK_DIR, 'dock-i18n-cjk.js');
  const latinPath = path.join(VENDOR_DOCK_DIR, 'dock-i18n-latin.js');
  const cjkV2Path = path.join(VENDOR_DOCK_DIR, 'dock-i18n-v2-cjk.js');
  const latinV2Path = path.join(VENDOR_DOCK_DIR, 'dock-i18n-v2-latin.js');
  const latinSrc = fs.readFileSync(latinPath, 'utf8');
  const latinV2Src = fs.readFileSync(latinV2Path, 'utf8');
  assert.equal(CJK_RE.test(latinSrc), false, 'dock-i18n-latin.js must have 0 Hanzi');
  assert.equal(CJK_RE.test(latinV2Src), false, 'dock-i18n-v2-latin.js must have 0 Hanzi');

  const box = {};
  box.window = box;
  box.globalThis = box;
  const ctx = vm.createContext(box);
  vm.runInContext(fs.readFileSync(cjkPath, 'utf8'), ctx, { filename: cjkPath });
  vm.runInContext(latinSrc, ctx, { filename: latinPath });
  vm.runInContext(fs.readFileSync(cjkV2Path, 'utf8'), ctx, { filename: cjkV2Path });
  vm.runInContext(latinV2Src, ctx, { filename: latinV2Path });

  const packs = box.__agPrismDockI18n?.packs;
  assert.ok(packs && typeof packs === 'object', '__agPrismDockI18n.packs must be populated');
  const enKeys = Object.keys(packs.en || {}).sort();
  assert.ok(enKeys.length > 0, 'en pack must be non-empty');

  const TRACK_B_KEYS = [
    'appUiFont', 'appUiFontCustom', 'appTerminalFont', 'appTerminalFontCustom', 'ao.nerdMono',
    'appCustomCss', 'appCustomCssDesc', 'appCustomCssOpen', 'appCustomCssTemplate', 'appCustomCssReload',
    'wsTelSpeedCard', 'wsTelMetrics', 'wsTelMetricsMinOne', 'wsMetAuto', 'wsMetFive', 'wsMetWeek',
    'wsMetSpeed', 'wsMetTtft', 'wsMetCache', 'wsMetTokens', 'wsMetContext', 'wsGrpContextGuard',
    'wsContextGuard', 'wsCompactThreshold', 'wsContextGuardSafeHint', 'wsSidePanelVtabs',
    'dock.ai.promptEnhancer', 'masCodexTitle', 'masCodexDesc', 'masCodexBtn', 'masCodexSummary',
    'dock.sys.storageGuard', 'dock.sys.storageGuardDesc', 'wsInlineDiff', 'wsInlineDiffDesc',
    'wsStrictInputFocus', 'wsStrictInputFocusDesc',
  ];
  for (const k of TRACK_B_KEYS) assert.ok(enKeys.includes(k), `missing Track B i18n key in en: ${k}`);

  for (const loc of CANONICAL_9_LOCALES) {
    assert.ok(packs[loc] && typeof packs[loc] === 'object', `missing locale pack: ${loc}`);
    assert.deepEqual(Object.keys(packs[loc]).sort(), enKeys, `locale ${loc} key parity mismatch vs en`);
    for (const k of enKeys) {
      assert.equal(typeof packs[loc][k], 'string', `${loc}.${k} must be a string`);
      assert.ok(packs[loc][k].trim().length > 0, `${loc}.${k} must be non-empty`);
      assert.equal(/[|\n]/.test(packs[loc][k]), false, `${loc}.${k} must not contain | or newline`);
      if (loc === 'ko' || loc === 'en' || loc === 'es' || loc === 'fr' || loc === 'de' || loc === 'tr') {
        assert.equal(CJK_RE.test(packs[loc][k]), false, `non-CJK/ko locale ${loc}.${k} must have 0 Hanzi`);
      }
    }
  }

  for (const name of fs.readdirSync(VENDOR_DOCK_DIR)) {
    const fp = path.join(VENDOR_DOCK_DIR, name);
    if (!fs.statSync(fp).isFile()) continue;
    assert.equal(BANNED_TERM_RE.test(fs.readFileSync(fp, 'utf8')), false, `vendor/prism-dock/${name} banned term`);
  }

  // Verify dock-wp-gallery.js embedded 9-locale I18N parity & 0 Hanzi in non-CJK locales
  const galBox = {};
  galBox.window = galBox;
  galBox.globalThis = galBox;
  const galPath = path.join(VENDOR_DOCK_DIR, 'dock-wp-gallery.js');
  vm.runInContext(fs.readFileSync(galPath, 'utf8'), vm.createContext(galBox), { filename: galPath });
  const galI18n = galBox.__agPrismDockWpGallery?.I18N;
  assert.ok(galI18n && typeof galI18n === 'object', 'dock-wp-gallery.js must export I18N');
  assert.equal('yue' in galI18n, false, 'dock-wp-gallery.js I18N must not include standalone yue');
  const galEnKeys = Object.keys(galI18n.en || {}).sort();
  assert.ok(galEnKeys.length >= 20, 'dock-wp-gallery.js I18N en keys must be populated');
  const NON_CJK = new Set(['en', 'ko', 'es', 'fr', 'de', 'tr']);
  for (const loc of CANONICAL_9_LOCALES) {
    assert.ok(galI18n[loc] && typeof galI18n[loc] === 'object', `dock-wp-gallery missing locale: ${loc}`);
    assert.deepEqual(Object.keys(galI18n[loc]).sort(), galEnKeys, `dock-wp-gallery ${loc} key parity mismatch vs en`);
    for (const k of galEnKeys) {
      assert.equal(typeof galI18n[loc][k], 'string', `dock-wp-gallery ${loc}.${k} must be a string`);
      assert.ok(galI18n[loc][k].trim().length > 0, `dock-wp-gallery ${loc}.${k} must be non-empty`);
      if (NON_CJK.has(loc)) {
        assert.equal(CJK_RE.test(galI18n[loc][k]), false, `dock-wp-gallery ${loc}.${k} must have 0 Hanzi`);
      }
    }
  }

  // Verify dock-bridges.js alias translation resolves sub-module namespace keys to zh-CN without falling back to English
  vm.runInContext(fs.readFileSync(path.join(VENDOR_DOCK_DIR, 'dock-bridges.js'), 'utf8'), ctx);
  const trZh = box.__agPrismDockBridges.createTranslator({ lang: 'zh-CN', config: { language: 'zh-CN' } });
  assert.equal(trZh('dock.sys.subManage'), packs['zh-CN'].sysSubManage);
  assert.equal(trZh('wallpaper.directorMood'), packs['zh-CN'].wpOpticsMood);
  assert.equal(trZh('dock.ai.hostBridgeTitle'), packs['zh-CN'].aiHostBridgeTitle);
  assert.equal(trZh('dock.common.save'), '保存');
});

test('4. Runtime Shadow DOM integration: trigger mount, shortcuts, pin, hidden tabs search, ghost slider, managed hide', async () => {
  const { doc, sandbox, toolbar, overviewBtn, auxSplit, settingPatches, dockCalls, advanceTimersBy } = createDockTestEnv();
  const dock = sandbox.__agPrismDock;
  assert.ok(dock && typeof dock.open === 'function', '__agPrismDock must mount on sandbox');

  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  assert.ok(hostEl && hostEl.shadowRoot, 'dock host must attach open Shadow DOM');
  const shadow = hostEl.shadowRoot;
  const dockEl = shadow.querySelector('.prism-dock');
  assert.ok(dockEl, 'Shadow DOM must contain .prism-dock');

  // 4a) Trigger button mounts BEFORE toggle-overview-panel with data-ag-no-i18n="1"
  const triggerBtn = toolbar.querySelector('[data-testid="ag-prism-dock-trigger"]');
  assert.ok(triggerBtn, 'trigger button must mount in pane-titlebar-toolbar');
  assert.equal(triggerBtn.getAttribute('data-ag-no-i18n'), '1');
  assert.ok(toolbar.children.indexOf(triggerBtn) < toolbar.children.indexOf(overviewBtn));

  // 4b) Alt+Shift+P and CustomEvent('ag-prism-open-dock') open dock; Escape closes it
  assert.equal(dock.getState().open, false);
  sandbox.dispatchEvent({ type: 'keydown', altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, code: 'KeyP', key: 'P' });
  assert.equal(dock.getState().open, true);
  assert.equal(dockEl.classList.contains('is-closed'), false);
  sandbox.dispatchEvent({ type: 'keydown', key: 'Escape', code: 'Escape' });
  assert.equal(dock.getState().open, false);
  assert.equal(dockEl.classList.contains('is-closed'), true);

  sandbox.dispatchEvent(new sandbox.CustomEvent('ag-prism-open-dock', { detail: { tab: 'appearance' } }));
  assert.equal(dock.getState().open, true);
  sandbox.dispatchEvent({ type: 'keydown', key: 'Escape', code: 'Escape' });
  assert.equal(dock.getState().open, false);

  // 4c) Pin button toggles layout between overlay & pinned and patches prismDockPinned
  dock.open();
  assert.equal(dock.getState().layout, 'overlay');
  assert.equal(hostEl.getAttribute('data-dock-layout'), 'overlay');
  const pinBtn = shadow.querySelector('[data-dock-action="pin"]');
  assert.ok(pinBtn, 'pin button must exist');
  pinBtn.click();
  assert.equal(dock.getState().layout, 'pinned');
  assert.equal(hostEl.getAttribute('data-dock-layout'), 'pinned');
  assert.equal(hostEl.parentNode, auxSplit);
  assert.deepEqual(
    { key: settingPatches.at(-1)?.key, value: settingPatches.at(-1)?.value },
    { key: 'prismDockPinned', value: true }
  );

  pinBtn.click();
  assert.equal(dock.getState().layout, 'overlay');
  assert.equal(hostEl.getAttribute('data-dock-layout'), 'overlay');
  assert.equal(hostEl.parentNode?.id, 'ag-prism-overlay-portal');
  assert.deepEqual(
    { key: settingPatches.at(-1)?.key, value: settingPatches.at(-1)?.value },
    { key: 'prismDockPinned', value: false }
  );

  // 4d) hiddenDockTabs="wallpaper,ai" hides rail buttons, search penetrates & re-enable calls module-enable
  dock.sync({ hiddenDockTabs: 'wallpaper,ai' });
  assert.equal(shadow.querySelector('.rail-btn[data-tab="wallpaper"]').hidden, true);
  assert.equal(shadow.querySelector('.rail-btn[data-tab="ai"]').hidden, true);
  assert.equal(shadow.querySelector('.rail-btn[data-tab="appearance"]').hidden, false);

  const searchInput = shadow.querySelector('.dock-search-input');
  searchInput.value = 'opacity';
  searchInput.dispatchEvent({ type: 'input', target: searchInput });
  advanceTimersBy(65);
  const reenableBtn = shadow.querySelector('[data-reenable-module="wallpaper"]');
  assert.ok(reenableBtn, 'search must penetrate disabled wallpaper module and show re-enable button');
  reenableBtn.click();
  await new Promise((r) => setImmediate(r));
  assert.ok(dockCalls.some((c) => c.action === 'module-enable' && c.payload?.moduleId === 'wallpaper'));
  assert.equal(shadow.querySelector('.rail-btn[data-tab="wallpaper"]').hidden, false);

  // 4e) Ghost slider deadzone (4px) + 120ms timer adds .is-ghosting and pointerup clears it
  dock.switchTab('wallpaper', 'optics');
  const rangeEl = shadow.querySelector('[data-testid="prism-wp-slider-opacity"]');
  assert.ok(rangeEl, 'wallpaper optics ghost slider must render');
  rangeEl.dispatchEvent({ type: 'pointerdown', clientX: 100, clientY: 100 });
  rangeEl.dispatchEvent({ type: 'pointermove', clientX: 103, clientY: 100 });
  advanceTimersBy(200);
  assert.equal(dockEl.classList.contains('is-ghosting'), false, 'movement < 4px must stay within deadzone');

  rangeEl.dispatchEvent({ type: 'pointermove', clientX: 105, clientY: 100 });
  advanceTimersBy(100);
  assert.equal(dockEl.classList.contains('is-ghosting'), false, 'must wait for 120ms ghost delay');
  advanceTimersBy(25);
  assert.equal(dockEl.classList.contains('is-ghosting'), true, 'movement >= 4px + 120ms must add .is-ghosting');

  rangeEl.dispatchEvent({ type: 'pointerup' });
  advanceTimersBy(180);
  assert.equal(dockEl.classList.contains('is-ghosting'), false, 'pointerup must clear .is-ghosting');

  // 4f) Tab 6 about renders managed-hide hooks and AGY_DOCK_MANAGED_HIDE_CSS hides them
  dock.switchTab('system', 'about');
  assert.ok(shadow.querySelector('[data-ag-prism-managed-hide="update"]'));
  assert.ok(shadow.querySelector('[data-ag-prism-managed-hide="uninstall"]'));
  assertCssHygiene(AGY_DOCK_MANAGED_HIDE_CSS, 'AGY_DOCK_MANAGED_HIDE_CSS');
  assert.ok(
    AGY_DOCK_MANAGED_HIDE_CSS.includes('[data-ag-prism-managed-hide=update]') &&
      AGY_DOCK_MANAGED_HIDE_CSS.includes('[data-ag-prism-managed-hide=uninstall]') &&
      AGY_DOCK_MANAGED_HIDE_CSS.includes('display:none!important')
  );

  dock.destroy();
});

test('5. Stage 4 frontend regressions: P0-2 mascot modal, P0-3 openModal error retention, P1-5 lifecycle, P1-6 rerender, P1-8 polish & AGY Dock guard', async () => {
  const { doc, sandbox, dockCalls, advanceTimersBy } = createDockTestEnv();
  // Enable 220ms animated close by simulating prefers-reduced-motion: false
  sandbox.matchMedia = () => ({ matches: false });
  const prevCall = sandbox.__agPrismDockCall;
  sandbox.__agPrismDockCall = (raw) => {
    const req = JSON.parse(raw);
    if (req.action === 'module-disable') {
      dockCalls.push(req);
      const cur = String(sandbox.__agPrismDock?.getState?.()?.config?.hiddenDockTabs || '');
      const list = cur.split(',').map((s) => s.trim()).filter(Boolean);
      if (req.payload?.moduleId && !list.includes(req.payload.moduleId)) list.push(req.payload.moduleId);
      sandbox.__agPrismDockResolve?.(req.id, { ok: true, undoToken: 'undo-mascot-1', config: { hiddenDockTabs: list.join(',') } });
      return;
    }
    if (req.action === 'module-undo') {
      dockCalls.push(req);
      const cur = String(sandbox.__agPrismDock?.getState?.()?.config?.hiddenDockTabs || '');
      const next = cur.split(',').map((s) => s.trim()).filter((s) => s && s !== 'mascot').join(',');
      sandbox.__agPrismDockResolve?.(req.id, { ok: true, moduleId: 'mascot', enabled: true, config: { hiddenDockTabs: next } });
      return;
    }
    if (req.action === 'repo-command') {
      dockCalls.push(req);
      sandbox.__agPrismDockResolve?.(req.id, { ok: true, fromRepo: true });
      return;
    }
    return prevCall(raw);
  };

  const dock = sandbox.__agPrismDock;
  const bridges = sandbox.__agPrismDockBridges;
  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  const shadow = hostEl.shadowRoot;
  const dockEl = shadow.querySelector('.prism-dock');

  // P1-8: modifiedPill starts hidden when modifiedCount === 0, un-hides when modified
  const modPill = shadow.querySelector('.modified-pill');
  assert.ok(modPill, 'modified-pill must exist');
  assert.equal(modPill.classList.contains('is-hidden'), true, 'modifiedPill must have .is-hidden at 0 modified');
  dock.sync({ themeOverride: 'light' });
  assert.equal(modPill.classList.contains('is-hidden'), false, 'modifiedPill must show when config differs from default');
  dock.sync({ themeOverride: cdp.DEFAULT_CONFIG.themeOverride || 'auto' });

  // P1-8: renderResetDot uses subtle '\u21ba' button without .dot-core
  const dot = bridges.renderResetDot(doc, 'themeMode', 'auto', () => {});
  assert.equal(dot.querySelector('.dot-core'), null, 'reset button must NOT include .dot-core');
  assert.ok(String(dot.textContent || '').includes('\u21ba'), 'reset button must include \\u21ba');

  // P0-3: openModal keeps modal open and shows .dock-modal-error when onConfirm returns false or rejects
  const modalLayer = shadow.querySelector('.dock-modal-layer');
  let failMode = 'false';
  bridges.openModal(modalLayer, {
    title: 'Test Modal',
    body: 'Body text',
    confirmText: 'Save',
    cancelText: 'Cancel',
    async onConfirm() {
      if (failMode === 'false') return false;
      if (failMode === 'reject') throw new Error('Validation boom');
      return true;
    },
  }, { doc });
  assert.equal(modalLayer.hidden, false);
  const modalBtns = modalLayer.querySelectorAll('button');
  const confirmBtn = modalLayer.querySelector('.is-primary') || modalBtns[modalBtns.length - 1];
  assert.ok(confirmBtn, 'modal confirm button must render');
  confirmBtn.click();
  await new Promise((r) => setImmediate(r));
  assert.equal(modalLayer.hidden, false, 'modal must stay open when onConfirm returns false');

  failMode = 'reject';
  confirmBtn.click();
  await new Promise((r) => setImmediate(r));
  assert.equal(modalLayer.hidden, false, 'modal must stay open when onConfirm rejects');
  const modalErrText = modalLayer.querySelector('.dock-modal-error')?.textContent || '';
  assert.ok(modalErrText.trim().length > 0, 'modal error banner must show localized human error');
  assert.equal(modalErrText.includes('Validation boom'), false, 'modal error banner must not leak raw internal Error message');

  failMode = 'pass';
  confirmBtn.click();
  await new Promise((r) => setImmediate(r));
  assert.equal(modalLayer.hidden, true, 'modal must close once onConfirm succeeds');

  // P0-2 & P1-6 (v2.1 Undo-first): Mascot disable takes effect immediately with 6s Undo Toast and 0 blocking modal
  dock.open();
  dock.switchTab('mascot');
  assert.equal(dock.getState().activeTab, 'mascot');
  const mascotDisableBtn = shadow.querySelector('[data-mascot-disable]') ||
    Array.from(shadow.querySelectorAll('button')).find((b) => /Disable|停用/.test(b.textContent));
  assert.ok(mascotDisableBtn, 'mascot disable button must exist');
  mascotDisableBtn.click();
  await new Promise((r) => setImmediate(r));
  assert.equal(modalLayer.hidden, true, 'v2.1 undo-first disable must not block with a confirmation modal');
  assert.ok(dockCalls.some((c) => c.action === 'module-disable' && c.payload?.moduleId === 'mascot'));
  assert.equal(shadow.querySelector('.rail-btn[data-tab="mascot"]').hidden, true, 'mascot tab must hide immediately');
  assert.equal(dock.getState().activeTab, 'appearance', 'hidden activeTab must fall back to appearance');
  const toastEl = shadow.querySelector('.dock-toast');
  assert.ok(toastEl, '6s undo toast must render');
  const toastBtns = toastEl.querySelectorAll('.dock-toast-btn');
  assert.equal(toastBtns.length, 2, '6s undo toast must expose Undo and Clear Cache actions');
  const undoToastBtn = toastEl.querySelector('.dock-toast-btn.is-primary');
  assert.ok(undoToastBtn, 'undo toast primary action button must exist');
  undoToastBtn.click();
  await new Promise((r) => setImmediate(r));
  assert.ok(dockCalls.some((c) => c.action === 'module-undo' && c.payload?.undoToken === 'undo-mascot-1'));
  assert.equal(shadow.querySelector('.rail-btn[data-tab="mascot"]').hidden, false, 'mascot tab must restore after undo');
  assert.equal(dock.getState().activeTab, 'mascot', 'undo must restore mascot tab focus');

  // P1-5: Animated close adds .is-closing then .is-closed after 220ms; destroy() closes before dead=true
  dock.open();
  dock.switchTab('appearance');
  assert.equal(dockEl.classList.contains('is-open'), true);
  dock.close();
  assert.equal(dockEl.classList.contains('is-closing'), true, 'close() must play .is-closing when reducedMotion=false');
  advanceTimersBy(230);
  assert.equal(dockEl.classList.contains('is-closed'), true, 'close() must transition to .is-closed after 220ms');

  dock.open();
  dock.destroy();
  assert.equal(dock.getState().open, false, 'destroy() must close dock before setting dead=true');
  assert.equal(dockEl.classList.contains('is-closed'), true, 'destroy() must close immediately');

  // P1-8: AGY Dock managed short-circuit in callRepo + search filter skips managedHide items
  sandbox.__agPrismAgyDockManaged = true;
  const managedDock = dock.createDockShell({ agyDockManaged: true });
  managedDock.open();
  const managedShadow = doc.querySelector('[data-testid="ag-prism-dock-host"]').shadowRoot;
  const repoCallsBefore = dockCalls.filter((c) => c.action === 'repo-command').length;
  const updRes = await bridges.callRepo('update', {}, sandbox);
  assert.equal(updRes.ok, false);
  assert.equal(updRes.managedByAgyDock, true);
  assert.equal(dockCalls.filter((c) => c.action === 'repo-command').length, repoCallsBefore, 'AGY Dock managed mode must short-circuit callRepo update');

  const searchInput = managedShadow.querySelector('.dock-search-input');
  searchInput.value = 'uninstall';
  searchInput.dispatchEvent({ type: 'input', target: searchInput });
  advanceTimersBy(65);
  const searchCards = managedShadow.querySelectorAll('.dock-search-card');
  assert.equal(searchCards.some((c) => /uninstall|卸载|解除安裝/i.test(c.textContent)), false, 'managedHide search items must be hidden when agyDockManaged=true');
  managedDock.destroy();
});

test('6. P0-B regressions: browser WebContentsView dual-track yield, PR#104 scope minLeft, pinned closed zero-width, shared clientEpoch, bootCfg/FRESH_OVR & teardowns', async () => {
  const hostSelectors = require(path.join(ROOT, 'src', 'compat', 'host-selectors.cjs'));
  assert.equal(hostSelectors.HOST_SELECTOR_CONTRACTS.length, 13, 'Must preserve 13 core HOST_SELECTOR_CONTRACTS');
  assert.equal(hostSelectors.HOST_INTERACTION_SELECTORS.agySheet, '.agy-sheet');
  assert.equal(hostSelectors.HOST_INTERACTION_SELECTORS.browserHoleActive, '[data-browser-hole]:not([data-browser-hole="false"])');

  // Verify OMNI_REMOVE_EXPRESSION & PRISM_DOCK_REMOVE_EXPRESSION clean #ag-prism-aux-portal and data-ag-dock-sheet-yield
  {
    const { doc } = createSettingsMiniDom();
    const auxPortal = doc.createElement('div');
    auxPortal.setAttribute('id', 'ag-prism-aux-portal');
    doc.body.appendChild(auxPortal);
    doc.documentElement.setAttribute('data-ag-dock-sheet-yield', '1');
    doc.documentElement.setAttribute('data-ag-dock-right-slot-yield', '1');
    doc.documentElement.style.setProperty('--ag-dock-user-width', '480px');
    const sb = { document: doc };
    sb.window = sb;
    sb.globalThis = sb;
    vm.runInNewContext(cdp.OMNI_REMOVE_EXPRESSION, sb);
    assert.equal(doc.getElementById('ag-prism-aux-portal'), null, 'OMNI_REMOVE_EXPRESSION must clean #ag-prism-aux-portal');
    vm.runInNewContext(cdp.PRISM_DOCK_REMOVE_EXPRESSION, sb);
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-sheet-yield'), null, 'PRISM_DOCK_REMOVE_EXPRESSION must strip data-ag-dock-sheet-yield');
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), null, 'PRISM_DOCK_REMOVE_EXPRESSION must strip data-ag-dock-right-slot-yield');
    assert.equal(
      (typeof doc.documentElement.style.getPropertyValue === 'function'
        ? doc.documentElement.style.getPropertyValue('--ag-dock-user-width')
        : doc.documentElement.style['--ag-dock-user-width']) || '',
      '',
      'PRISM_DOCK_REMOVE_EXPRESSION must clear --ag-dock-user-width on documentElement'
    );
  }

  // Verify dock-layout.css & TRIG_CSS rules
  const layoutCss = fs.readFileSync(path.join(VENDOR_DOCK_DIR, 'dock-layout.css'), 'utf8');
  assert.ok(layoutCss.includes(':host([data-dock-layout="pinned"][data-dock-open="0"])'), 'dock-layout.css must hide closed pinned host');
  assert.ok(layoutCss.includes('var(--dock-right-offset, 0px)'), 'dock-layout.css must bind --dock-right-offset');

  // Verify browser yield, PR#104 scope minLeft, maximized flexYield, closed portal return, shared clientEpoch, uiFontSize & sync(cfg, wpState)
  const { doc, sandbox, auxSplit, settingPatches, dockCalls, advanceTimersBy } = createDockTestEnv();
  const sheet = doc.createElement('div');
  sheet.className = 'agy-sheet';
  auxSplit.parentNode.appendChild(sheet);
  sheet.appendChild(auxSplit);

  const scope = doc.createElement('div');
  scope.setAttribute('data-side-panel-focus-scope', 'true');
  const hole = doc.createElement('div');
  hole.setAttribute('data-browser-hole', 'true');
  scope.appendChild(hole);
  sheet.appendChild(scope);
  hole.closest = (sel) => (sel === '[data-side-panel-focus-scope="true"]' ? scope : null);

  let holeRect = { left: 1320, right: 1800, width: 480, height: 900 };
  let scopeRect = { left: 1260, right: 1800, width: 540, height: 900 };
  hole.getBoundingClientRect = () => holeRect;
  scope.getBoundingClientRect = () => scopeRect;
  sandbox.innerWidth = 1800;

  let roDisconnects = 0;
  let roConnected = false;
  let roCb = null;
  sandbox.ResizeObserver = class {
    constructor(cb) { roCb = cb; }
    observe() { roConnected = true; }
    disconnect() { roConnected = false; roDisconnects += 1; }
  };

  const dock = sandbox.__agPrismDock;
  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  const trigCssText = doc.getElementById('ag-prism-dock-trigger-css')?.textContent || '';
  assert.ok(trigCssText.includes('html[data-ag-dock-sheet-yield="1"] .agy-sheet>[data-testid="aux-pane-split"]'), 'TRIG_CSS must yield aux-pane-split inside .agy-sheet');

  // 1) Active right browser hole + PR #104 scope (minLeft=1260 >= 396) -> overlay right offset = 1800 - 1260 = 540px
  const getStyleVar = (el, k) => (typeof el.style.getPropertyValue === 'function' ? el.style.getPropertyValue(k) : el.style[k]) || '';
  doc.body.setAttribute('data-has-browser-hole', 'true');
  dock.open();
  assert.equal(dock.getState().layout, 'overlay');
  assert.equal(getStyleVar(hostEl, '--dock-right-offset'), '540px', 'Overlay yield must take Math.min(hole.left, scope.left)');
  assert.equal(hostEl.getAttribute('data-dock-yield'), '1');
  assert.equal(doc.documentElement.getAttribute('data-ag-dock-sheet-yield'), null);
  assert.equal(roConnected, true, 'ResizeObserver must connect while open with active browser hole');
  assert.equal(roDisconnects, 0, 'ResizeObserver must NOT disconnect when targets stay identical');

  // Window resize while open must refresh browser hole right offset
  sandbox.innerWidth = 1760;
  sandbox.dispatchEvent({ type: 'resize' });
  advanceTimersBy(20);
  assert.equal(getStyleVar(hostEl, '--dock-right-offset'), '500px', 'Window resize must refresh --dock-right-offset');
  sandbox.innerWidth = 1800;

  // 2) Maximized / narrow browser (minLeft=320 < 396) -> ResizeObserver -> auto flexYield into .agy-sheet
  holeRect = { left: 320, right: 1800, width: 1480, height: 900 };
  scopeRect = { left: 320, right: 1800, width: 1480, height: 900 };
  assert.equal(typeof roCb, 'function');
  roCb();
  advanceTimersBy(20);
  assert.equal(roDisconnects, 0, 'ResizeObserver cycle with unchanged targets must NOT disconnect/re-observe');
  assert.equal(hostEl.parentNode, sheet, 'Narrow/maximized browser hole must mount host into .agy-sheet');
  assert.equal(doc.documentElement.getAttribute('data-ag-dock-sheet-yield'), '1');
  assert.equal(getStyleVar(hostEl, '--dock-right-offset'), '');

  // 2b) P0-B3 anti-oscillation + 24px hysteresis (396->420) + OPT-09 ly() zero-FSL read-before-write
  hostEl.getBoundingClientRect = () => ({ width: 420, height: 900 });
  holeRect = { left: 320, right: 1380, width: 1060, height: 900 };
  scopeRect = { left: 320, right: 1380, width: 1060, height: 900 };
  roCb();
  advanceTimersBy(20);
  assert.equal(dock.getState().layout, 'pinned', 'Shrunk right edge (1380+420=1800) must stay pinned without oscillating back to overlay');
  assert.equal(hostEl.parentNode, sheet);
  assert.equal(doc.documentElement.getAttribute('data-ag-dock-sheet-yield'), '1');

  // Hysteresis: left=410 (>=396 but <420) must hold pinned while already yielded
  holeRect = { left: 410, right: 1380, width: 970, height: 900 };
  scopeRect = { left: 410, right: 1380, width: 970, height: 900 };
  roCb();
  advanceTimersBy(20);
  assert.equal(dock.getState().layout, 'pinned', 'Hysteresis band (410 < 420) must keep pinned layout');
  assert.equal(doc.documentElement.getAttribute('data-ag-dock-sheet-yield'), '1');

  // Exit threshold: left=425 (>=420) returns cleanly to overlay; also verify read-before-write (no FSL)
  const fslOps = [];
  const wrapRead = (obj, method) => {
    const orig = obj[method].bind(obj);
    obj[method] = (...a) => { fslOps.push(`read:${method}`); return orig(...a); };
    return () => { obj[method] = orig; };
  };
  const wrapWrite = (obj, method) => {
    const orig = obj[method].bind(obj);
    obj[method] = (...a) => { fslOps.push(`write:${method}`); return orig(...a); };
    return () => { obj[method] = orig; };
  };
  const unwraps = [
    wrapRead(hostEl, 'getBoundingClientRect'),
    wrapRead(hole, 'getBoundingClientRect'),
    wrapRead(scope, 'getBoundingClientRect'),
    wrapWrite(hostEl, 'setAttribute'),
    wrapWrite(hostEl.style, 'setProperty'),
    wrapWrite(doc.documentElement, 'setAttribute'),
    wrapWrite(doc.documentElement, 'removeAttribute'),
  ];
  holeRect = { left: 425, right: 1380, width: 955, height: 900 };
  scopeRect = { left: 425, right: 1380, width: 955, height: 900 };
  roCb();
  advanceTimersBy(20);
  for (const fn of unwraps) fn();
  const firstWriteIdx = fslOps.findIndex((op) => op.startsWith('write:'));
  assert.ok(firstWriteIdx > 0, 'ly() must perform layout reads before writes');
  assert.equal(fslOps.slice(firstWriteIdx).some((op) => op.startsWith('read:')), false, `ly() must not read layout after DOM writes (ops=${fslOps.join(',')})`);
  assert.equal(dock.getState().layout, 'overlay', 'Widening beyond 420px hysteresis threshold must exit flexYield back to overlay');
  assert.equal(hostEl.parentNode?.id, 'ag-prism-overlay-portal');
  assert.equal(doc.documentElement.getAttribute('data-ag-dock-sheet-yield'), null);
  assert.equal(getStyleVar(hostEl, '--dock-right-offset'), '1375px');

  // Re-enter pinned for step 3 close check
  holeRect = { left: 320, right: 1800, width: 1480, height: 900 };
  scopeRect = { left: 320, right: 1800, width: 1480, height: 900 };
  roCb();
  advanceTimersBy(20);
  assert.equal(dock.getState().layout, 'pinned');

  // 3) Closing dock returns host to Portal, strips data-ag-dock-sheet-yield, and disconnects ResizeObserver
  dock.close({ immediate: true });
  assert.equal(hostEl.parentNode?.id, 'ag-prism-overlay-portal', 'Closed dock must return to overlay portal');
  assert.equal(doc.documentElement.getAttribute('data-ag-dock-sheet-yield'), null);
  assert.equal(roConnected, false, 'ResizeObserver must disconnect when dock closes');
  assert.ok(roDisconnects >= 1);

  // 4) uiFontSize syncs --ag-dock-font-size & shared __agPrismWriteEpoch prevents stale epoch drops
  doc.body.removeAttribute('data-has-browser-hole');
  sandbox.__agPrismWriteEpoch = 10;
  dock.open();
  const shadow = hostEl.shadowRoot;
  shadow.querySelector('[data-testid="prism-dock-ctrl-uiFontSize"]').querySelector('[data-value="16px"]').click();
  assert.equal(getStyleVar(hostEl, '--ag-dock-font-size'), '16px', 'uiFontSize must update --ag-dock-font-size on host');
  assert.equal(settingPatches.at(-1)?.clientEpoch, 11, 'patchConfig must advance shared __agPrismWriteEpoch (10 -> 11)');
  assert.equal(sandbox.__agPrismWriteEpoch, 11);
  sandbox.__agPrismSettingResolve?.(settingPatches.at(-1).id, { ok: true });

  // Verify dock-bridges callDock mirrors clientEpoch at top-level alongside payload.clientEpoch
  const resizeHandle = shadow.querySelector('[data-testid="prism-dock-resize-handle"]');
  assert.ok(resizeHandle, 'dock-resize-handle must exist');
  resizeHandle.dispatchEvent({ type: 'keydown', key: 'ArrowLeft' });
  const widthReq = dockCalls.filter((c) => c.action === 'dock-set-width').at(-1);
  assert.ok(widthReq && widthReq.clientEpoch > 11 && widthReq.payload?.clientEpoch === widthReq.clientEpoch, 'callDock RPC must expose clientEpoch at both top-level and payload');

  dock.sync({ language: 'zh-CN' }, { enabled: true, slots: { dark: { blurPx: 6 } } });
  assert.equal(sandbox.__agPrismDockStore.getState().wallpaper.config.enabled, true, 'dock.sync(cfg, wpState) must sync wallpaper state');

  // Verify rSt() aligns with FRESH_OVR for configVersion>=2 (reset dot hidden even if caller passes static DEFAULT_CONFIG)
  const uiKit = sandbox.__agPrismDockUiKit;
  const freshBtn = uiKit.resetButton({
    doc, win: sandbox, uiKit, bridges: sandbox.__agPrismDockBridges, store: sandbox.__agPrismDockStore,
    state: { config: { ...sandbox.__agPrismDockStore.DEFAULT_CONFIG, configVersion: 2, homeGlow: false, mascot: 'off' } },
  }, { key: 'homeGlow', defaultValue: true });
  assert.equal(freshBtn.hidden, true, 'rSt() must hide reset dot for FRESH_OVR keys when configVersion>=2');

  // Verify open() silent get-state does NOT overwrite unpersisted pending kPd keys
  dock.close({ immediate: true });
  await new Promise((r) => setImmediate(r));
  const prevDockCall = sandbox.__agPrismDockCall;
  let resolveGetState = null;
  sandbox.__agPrismDockCall = (raw) => {
    const req = JSON.parse(raw);
    dockCalls.push(req);
    if (req.action === 'get-state') {
      return new Promise((r) => { resolveGetState = () => r({ ok: true, config: { ambientIntensity: '100', uiFontSize: '14px' } }); });
    }
    return prevDockCall(raw);
  };
  dock.open();
  assert.equal(typeof resolveGetState, 'function', 'open() must trigger silent get-state');
  // Trigger in-flight setting write for ambientIntensity before get-state resolves
  let resolvePatch = null;
  sandbox.__agPrismSetting = (raw) => {
    settingPatches.push(JSON.parse(raw));
    return new Promise((r) => { resolvePatch = r; });
  };
  shadow.querySelector('[data-testid="prism-dock-ctrl-ambientIntensity"]').querySelector('[data-value="35"]').click();
  resolveGetState();
  await new Promise((r) => setImmediate(r));
  assert.equal(dock.getState().config.ambientIntensity, '35', 'get-state must NOT overwrite in-flight kPd pending key');
  assert.equal(dock.getState().config.uiFontSize, '14px', 'get-state must apply non-pending disk keys');
  resolvePatch?.({ ok: true });
  await new Promise((r) => setImmediate(r));

  // Verify pSet > 32 eviction clears kPd instead of leaking permanent skip
  sandbox.__agPrismSetting = (raw) => {
    settingPatches.push(JSON.parse(raw));
    return new Promise(() => {});
  };
  shadow.querySelector('[data-testid="prism-dock-ctrl-uiFontSize"]').querySelector('[data-value="12px"]').click();
  for (let idx = 1; idx < 34; idx += 1) {
    shadow.querySelector('[data-testid="prism-dock-ctrl-ambientIntensity"]').querySelector(`[data-value="${idx % 2 ? '35' : '70'}"]`).click();
  }
  let resolveEvictGetState = null;
  sandbox.__agPrismDockCall = (raw) => {
    const req = JSON.parse(raw);
    dockCalls.push(req);
    if (req.action === 'get-state') {
      return new Promise((r) => { resolveEvictGetState = () => r({ ok: true, config: { uiFontSize: '14px' } }); });
    }
    return prevDockCall(raw);
  };
  dock.close({ immediate: true });
  await new Promise((r) => setImmediate(r));
  dock.open();
  resolveEvictGetState?.();
  await new Promise((r) => setImmediate(r));
  assert.equal(dock.getState().config.uiFontSize, '14px', 'Evicted pSet>32 write must clear kPd so subsequent get-state updates uiFontSize');

  // Verify mid-drag destroy() cleans up window pointermove/pointerup listeners without ReferenceError
  let movedAfterDestroy = 0;
  resizeHandle.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 500, pointerId: 1 });
  dock.destroy();
  const origSetTimeout = sandbox.setTimeout;
  sandbox.setTimeout = () => { movedAfterDestroy += 1; return 999; };
  sandbox.dispatchEvent({ type: 'pointermove', clientX: 460 });
  sandbox.setTimeout = origSetTimeout;
  assert.equal(movedAfterDestroy, 0, 'Mid-drag destroy() must unbind window pointermove/pointerup listeners');

  // 5) bootCfg + gE() + FRESH_OVR rSt alignment & malformed BasE91 guard
  const schema = require(path.join(ROOT, 'src', 'config', 'schema.cjs'));
  const freshCfg = schema.createFreshInstallConfig();
  const freshExpr = cdp.buildPrismDockExpression(freshCfg, { noDiskCache: true });
  assert.ok(freshExpr.includes('"configVersion":2') && freshExpr.includes('"pollIntervalMs":2500'), 'bootCfg must retain configVersion & pollIntervalMs');
  const { PACK_DEFLATE_B91_DEC } = require(path.join(ROOT, 'src', 'compiler', 'pack-deflate-b91.cjs'));
  assert.ok(freshExpr.includes(`(${PACK_DEFLATE_B91_DEC})(`), 'Compiled Ch20 must include shared hardened BasE91+Deflate decoder');
  const decSrc = `(${PACK_DEFLATE_B91_DEC})`;
  assert.throws(() => vm.runInNewContext(`${decSrc}("A",10)`, {}), /b91/, 'Truncated/empty stored block must throw cleanly');
  assert.throws(() => vm.runInNewContext(`${decSrc}("bad\\"",10)`, {}), /b91/, 'Invalid BasE91 character must throw cleanly');
});

test('7. Track B runtime alignment: store/schema 13-key parity and positional open("workspace", "telemetry") navigation', async () => {
  const schema = require(path.join(ROOT, 'src', 'config', 'schema.cjs'));
  const { sandbox } = createDockTestEnv();
  const dock = sandbox.__agPrismDock;
  const storeDef = sandbox.__agPrismDockStore.DEFAULT_CONFIG;
  for (const k of [
    'sidePanelVerticalTabs', 'customCss', 'uiFont', 'uiFontCustom', 'terminalFont', 'terminalFontCustom',
    'promptEnhancer', 'contextGuard', 'compactThreshold', 'telemetryMetrics', 'telemetrySpeedCard',
    'telemetryCardOrder', 'telemetryVialMode', 'storageGuard', 'hostPerf', 'composerDrafts', 'inlineDiff', 'strictInputFocus', 'batterySaver',
  ]) {
    assert.equal(storeDef[k], schema.DEFAULT_CONFIG[k], `store.DEFAULT_CONFIG.${k} must match schema.cjs`);
  }
  assert.equal(sandbox.__agPrismDockStore.normCfgVal('inlineDiff', false), 'off');
  assert.equal(sandbox.__agPrismDockStore.normCfgVal('inlineDiff', true), 'on');
  assert.equal(sandbox.__agPrismDockStore.normCfgVal('strictInputFocus', false), 'off');
  assert.equal(sandbox.__agPrismDockStore.normCfgVal('strictInputFocus', true), 'on');
  assert.equal(sandbox.__agPrismDockStore.normCfgVal('batterySaver', false), 'off');
  assert.equal(sandbox.__agPrismDockStore.normCfgVal('batterySaver', true), 'on');

  dock.open('workspace', 'telemetry');
  await new Promise((r) => setImmediate(r));
  let st = dock.getState();
  assert.equal(st.open, true);
  assert.equal(st.activeTab, 'workspace');
  assert.equal(st.activeSubtab, 'telemetry');

  dock.open('workspace', 'sidebar');
  await new Promise((r) => setImmediate(r));
  assert.equal(dock.getState().activeSubtab, 'sidebar');

  dock.open({ tab: 'workspace', subtab: 'telemetry' });
  await new Promise((r) => setImmediate(r));
  st = dock.getState();
  assert.equal(st.activeTab, 'workspace');
  assert.equal(st.activeSubtab, 'telemetry');
  dock.destroy();
});

test('8. P0-2 dock-shell + ui-runtime 4 epoch paths and browser hole without .agy-sheet anti-oscillation', async () => {
  // Part A: dock-shell + ui-runtime sharing the same window/sandbox (__agEp & __agPrismWriteEpoch)
  {
    const { doc, sandbox, advanceTimersBy } = createDockTestEnv();
    const lsMap = new Map();
    doc.readyState = 'complete';
    doc.hidden = false;
    doc.addEventListener = () => {};
    doc.removeEventListener = () => {};
    Object.assign(sandbox, {
      location: { pathname: '/' },
      innerWidth: 1200,
      innerHeight: 800,
      devicePixelRatio: 1,
      localStorage: {
        getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
        setItem: (k, v) => { lsMap.set(k, String(v)); },
        removeItem: (k) => { lsMap.delete(k); },
      },
      matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
      getComputedStyle: () => ({ backgroundColor: 'rgb(11, 11, 14)', getPropertyValue: () => '' }),
      ResizeObserver: class { observe() {} disconnect() {} },
      setInterval: () => 1,
      clearInterval: () => {},
      performance: { now: () => Date.now() },
    });

    const wpCalls = [];
    sandbox.__agPrismWallpaperCall = (raw) => {
      const req = JSON.parse(raw);
      wpCalls.push(req);
      sandbox.__agPrismWallpaperResolve?.(req.id, { ok: true, config: { enabled: !!req.payload?.enabled } });
    };

    vm.runInContext(
      cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', language: 'en' }, { noDiskCache: true }),
      sandbox
    );
    assert.equal(sandbox.__agPrism.getState().cfg.palette, 'obsidian');

    let capturedCtx = null;
    sandbox.__agPrismDockSlots.push({
      id: 'epoch-probe-slot',
      tab: 'appearance',
      render(_w, c) { capturedCtx = c; },
    });
    const dock = sandbox.__agPrismDock;
    dock.open('appearance');
    assert.ok(capturedCtx, 'dock slot must capture real dock-shell ctx');

    // (a) cW('save-config') uses independent wpEp and must NOT advance window.__agPrismWriteEpoch
    const baseEpoch = Number(sandbox.__agPrismWriteEpoch || 0);
    const wpRes = await capturedCtx.callWallpaper('save-config', { enabled: true });
    assert.equal(wpRes.ok, true);
    assert.equal(wpCalls.at(-1)?.action, 'save-config');
    assert.equal(Number(sandbox.__agPrismWriteEpoch || 0), baseEpoch, 'cW("save-config") must NOT increment window.__agPrismWriteEpoch');
    sandbox.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, palette: 'warm', __fromFile: true, __ackEpoch: 0 });
    assert.equal(sandbox.__agPrism.getState().cfg.palette, 'warm', 'External __fromFile refresh must apply warm (preserveLocal === false)');

    // (b) config-reset (frc=true) with pending kPd increments writeEpoch ONLY ONCE
    let resolveInFlightPatch = null;
    sandbox.__agPrismSetting = () => new Promise((r) => { resolveInFlightPatch = r; });
    capturedCtx.patchConfig({ cornerStyle: 'sharp' });
    const epBeforeReset = Number(sandbox.__agPrismWriteEpoch || 0);
    assert.ok(epBeforeReset > baseEpoch, 'in-flight patchConfig must advance writeEpoch');

    let resetResp = { ok: true, config: { ...cdp.DEFAULT_CONFIG, cornerStyle: 'balanced' } };
    const origDockCall = sandbox.__agPrismDockCall;
    sandbox.__agPrismDockCall = (raw) => {
      const req = JSON.parse(raw);
      if (req.action === 'config-reset') {
        sandbox.__agPrismDockResolve?.(req.id, resetResp);
        return;
      }
      return origDockCall(raw);
    };

    const resetOut = await capturedCtx.callDock('config-reset', {});
    assert.equal(resetOut.ok, true);
    assert.equal(
      Number(sandbox.__agPrismWriteEpoch || 0),
      epBeforeReset + 1,
      'config-reset (frc=true) must increment __agPrismWriteEpoch ONLY ONCE (not twice inside aCfg)'
    );
    assert.equal(dock.getState().config.cornerStyle, 'balanced', 'config-reset frc=true must override pending kPd key');

    sandbox.__agPrism.refreshConfig({
      ...cdp.DEFAULT_CONFIG,
      palette: 'obsidian',
      __fromFile: true,
      __ackEpoch: sandbox.__agPrismWriteEpoch,
    });
    sandbox.__agPrism.refreshConfig({
      ...cdp.DEFAULT_CONFIG,
      palette: 'warm',
      __fromFile: true,
      __ackEpoch: 0,
    });
    assert.equal(sandbox.__agPrism.getState().cfg.palette, 'warm', 'After acking reset epoch, external __fromFile refresh must apply warm');

    // Settle the earlier in-flight patch so pSet is empty for (c)
    resolveInFlightPatch?.({ ok: true });
    await new Promise((r) => setImmediate(r));

    // (c1) Write RPC failure via patchConfig (__agPrismSetting returns ok:false)
    sandbox.__agPrismSetting = () => Promise.resolve({ ok: false, code: 'config_write_failed' });
    capturedCtx.patchConfig({ accentTone: 'iris' });
    await new Promise((r) => setImmediate(r));
    assert.ok(
      Number(sandbox.__agEp?.a || 0) >= Number(sandbox.__agPrismWriteEpoch || 0),
      'Failed patchConfig must advance __agEp.a >= __agPrismWriteEpoch so preserveLocal never locks'
    );
    sandbox.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, accentTone: 'amber', __fromFile: true, __ackEpoch: 0 });
    assert.equal(sandbox.__agPrism.getState().cfg.accentTone, 'amber', 'External refreshConfig must apply amber after failed patchConfig');

    // (c2) Write RPC failure via callDock('config-reset') returning ok:false
    resetResp = { ok: false, code: 'config_write_failed' };
    const failReset = await capturedCtx.callDock('config-reset', {});
    assert.equal(failReset.ok, false);
    assert.ok(
      Number(sandbox.__agEp?.a || 0) >= Number(sandbox.__agPrismWriteEpoch || 0),
      'Failed callDock write must advance __agEp.a >= __agPrismWriteEpoch'
    );
    sandbox.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, accentTone: 'cobalt', __fromFile: true, __ackEpoch: 0 });
    assert.equal(sandbox.__agPrism.getState().cfg.accentTone, 'cobalt', 'External refreshConfig must apply cobalt after failed callDock');

    // (c3) Write RPC timeout via patchConfig (15s timeout fires aFl)
    sandbox.__agPrismSetting = () => new Promise(() => {});
    capturedCtx.patchConfig({ accentTone: 'iris' });
    advanceTimersBy(15100);
    assert.ok(
      Number(sandbox.__agEp?.a || 0) >= Number(sandbox.__agPrismWriteEpoch || 0),
      'Timed-out patchConfig must advance __agEp.a >= __agPrismWriteEpoch'
    );
    sandbox.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, accentTone: 'mono', __fromFile: true, __ackEpoch: 0 });
    assert.equal(sandbox.__agPrism.getState().cfg.accentTone, 'mono', 'External refreshConfig must apply mono after timed-out patchConfig');

    // (c4) Offline fallback (both transports removed)
    delete sandbox.__agPrismSetting;
    delete sandbox.__agPrismDockCall;
    delete sandbox.__agPrismDockBridge;
    capturedCtx.patchConfig({ accentTone: 'iris' });
    assert.ok(
      Number(sandbox.__agEp?.a || 0) >= Number(sandbox.__agPrismWriteEpoch || 0),
      'Offline patchConfig must advance __agEp.a >= __agPrismWriteEpoch'
    );
    sandbox.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, accentTone: 'amber', __fromFile: true, __ackEpoch: 0 });
    assert.equal(sandbox.__agPrism.getState().cfg.accentTone, 'amber', 'External refreshConfig must apply amber after offline patchConfig');

    dock.destroy();
    sandbox.__agPrism.destroy();
  }

  // Part B: Browser hole without .agy-sheet mounted into aux-pane-split anti-oscillation
  {
    const { doc, sandbox, auxSplit, advanceTimersBy } = createDockTestEnv();
    assert.equal(doc.querySelector('.agy-sheet'), null, 'DOM must NOT contain .agy-sheet');
    assert.equal(auxSplit.parentNode, doc.body, 'aux-pane-split must sit directly in doc.body');

    const hole = doc.createElement('div');
    hole.setAttribute('data-browser-hole', 'true');
    doc.body.appendChild(hole);

    let holeRect = { left: 320, right: 1800, width: 1480, height: 900 };
    hole.getBoundingClientRect = () => holeRect;
    sandbox.innerWidth = 1800;

    let roCb = null;
    sandbox.ResizeObserver = class {
      constructor(cb) { roCb = cb; }
      observe() {}
      unobserve() {}
      disconnect() {}
    };

    const dock = sandbox.__agPrismDock;
    const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
    doc.body.setAttribute('data-has-browser-hole', 'true');

    dock.open();
    assert.equal(dock.getState().layout, 'pinned', 'Narrow browser hole without .agy-sheet must enter pinned layout');
    assert.equal(hostEl.parentNode, auxSplit, 'Host must mount directly into aux-pane-split when .agy-sheet is absent');
    assert.ok(!doc.documentElement.getAttribute('data-ag-dock-sheet-yield'), 'data-ag-dock-sheet-yield must stay empty without .agy-sheet');

    // Simulate next frame after Dock squeezed the hole
    hostEl.getBoundingClientRect = () => ({ width: 420, height: 900 });
    holeRect = { left: 320, right: 1380, width: 1060, height: 900 };
    assert.equal(typeof roCb, 'function', 'ResizeObserver callback must be registered');
    roCb();
    advanceTimersBy(20);
    assert.equal(dock.getState().layout, 'pinned', 'Squeezed hole without .agy-sheet must stay pinned with ZERO oscillation');
    assert.equal(hostEl.parentNode, auxSplit, 'Host must remain mounted in aux-pane-split after ResizeObserver');

    // Manual dock.setPinned(true) with a right-side hole (left=1260, right=1380, hostEl width=420)
    holeRect = { left: 1260, right: 1380, width: 120, height: 900 };
    dock.setPinned(true, { persist: false });
    roCb();
    advanceTimersBy(20);
    assert.equal(dock.getState().layout, 'pinned', 'Manual setPinned(true) with right-side hole must remain pinned');
    assert.equal(hostEl.parentNode, auxSplit, 'Manual setPinned(true) must stay mounted in aux-pane-split');

    dock.destroy();
  }
});

test('9. Pinned dock yields .agy-inset-shell right slot across macOS/Windows and aligns titlebar inset without double padding', () => {
  const getStyleVar = (el, k) => (typeof el.style.getPropertyValue === 'function' ? el.style.getPropertyValue(k) : el.style[k]) || '';

  // Part A: macOS (insetPx === 0) sets data-ag-dock-right-slot-yield="1" and mirrors --ag-dock-user-width on documentElement
  {
    const { doc, sandbox, auxSplit } = createDockTestEnv();
    sandbox.navigator = { platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)' };
    const sheet = doc.createElement('div');
    sheet.className = 'agy-sheet';
    auxSplit.parentNode.appendChild(sheet);
    sheet.appendChild(auxSplit);

    const dock = sandbox.__agPrismDock;
    const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
    const trigCssText = doc.getElementById('ag-prism-dock-trigger-css')?.textContent || '';
    assert.ok(
      trigCssText.includes('html[data-ag-dock-right-slot-yield="1"] .agy-inset-shell>div.absolute.right-0{right:calc(clamp('),
      'TRIG_CSS must shift .agy-inset-shell > div.absolute.right-0 by pinned width + 1px hairline when data-ag-dock-right-slot-yield is active'
    );

    // Overlay mode must NOT shift the right slot
    dock.open();
    assert.equal(dock.getState().layout, 'overlay');
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), null);

    // Pinned mode on macOS must set both sheet-yield and right-slot-yield
    dock.setPinned(true, { persist: false });
    assert.equal(dock.getState().layout, 'pinned');
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-sheet-yield'), '1');
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), '1');

    // Keyboard resize must mirror --ag-dock-user-width onto documentElement in lockstep with hostEl
    const resizeHandle = hostEl.shadowRoot.querySelector('[data-testid="prism-dock-resize-handle"]');
    assert.ok(resizeHandle, 'dock-resize-handle must exist');
    resizeHandle.dispatchEvent({ type: 'keydown', key: 'ArrowLeft' });
    const hostWidth = getStyleVar(hostEl, '--ag-dock-user-width');
    assert.ok(/^\d+px$/.test(hostWidth), 'resize must update host --ag-dock-user-width');
    assert.equal(getStyleVar(doc.documentElement, '--ag-dock-user-width'), hostWidth, 'documentElement must mirror --ag-dock-user-width for right-slot offset');

    // Closing or unpinning must clear data-ag-dock-right-slot-yield
    dock.setPinned(false, { persist: false });
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), null);
    dock.setPinned(true, { persist: false });
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), '1');
    dock.close({ immediate: true });
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), null);

    // destroy() must clear both attribute and CSS variable
    dock.destroy();
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), null);
    assert.equal(getStyleVar(doc.documentElement, '--ag-dock-user-width'), '');
  }

  // Part B: Non-macOS without .agy-inset-shell right slot (fallback) must NOT shift right slot
  {
    const { doc, sandbox, auxSplit } = createDockTestEnv();
    sandbox.navigator = { platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
    const sheet = doc.createElement('div');
    sheet.className = 'agy-sheet';
    auxSplit.parentNode.appendChild(sheet);
    sheet.appendChild(auxSplit);

    const dock = sandbox.__agPrismDock;
    dock.open();
    dock.setPinned(true, { persist: false });
    assert.equal(dock.getState().layout, 'pinned');
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-sheet-yield'), '1');
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), null, 'Non-macOS without right slot must not shift');
    dock.destroy();
  }

  // Part C: Windows with separate 30px titlebar + aux-sidebar toggle in .agy-inset-shell > div.absolute.right-0 aligns overlay & pinned at 30px and yields right slot
  {
    const { doc, sandbox, auxSplit } = createDockTestEnv();
    sandbox.navigator = { platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
    const titleBar = doc.createElement('div');
    titleBar.setAttribute('data-testid', 'title-menu-bar');
    titleBar.getBoundingClientRect = () => ({ top: 0, bottom: 30, height: 30, width: 1304 });
    auxSplit.parentNode.appendChild(titleBar);
    const insetShell = doc.createElement('div');
    insetShell.className = 'agy-inset-shell';
    insetShell.getBoundingClientRect = () => ({ top: 30, bottom: 900, height: 870, width: 1400 });
    const rightSlot = doc.createElement('div');
    rightSlot.className = 'absolute right-0';
    rightSlot.getBoundingClientRect = () => ({ top: 30, bottom: 70, height: 40, width: 36 });
    const auxBtn = doc.createElement('button');
    auxBtn.setAttribute('data-testid', 'toggle-aux-sidebar');
    rightSlot.appendChild(auxBtn);
    insetShell.appendChild(rightSlot);
    const sheet = doc.createElement('div');
    sheet.className = 'agy-sheet';
    sheet.getBoundingClientRect = () => ({ top: 30, bottom: 900, height: 870, width: 1200 });
    auxSplit.parentNode.appendChild(insetShell);
    insetShell.appendChild(sheet);
    sheet.appendChild(auxSplit);

    const dock = sandbox.__agPrismDock;
    const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
    dock.open();
    assert.equal(getStyleVar(hostEl, '--dock-titlebar-inset'), '30px', 'Windows overlay must align directly below 30px titlebar');
    dock.setPinned(true, { persist: false });
    assert.equal(dock.getState().layout, 'pinned');
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), '1', 'Windows aux-sidebar right slot must yield when pinned');
    assert.equal(getStyleVar(hostEl, '--dock-titlebar-inset'), '30px');
    assert.equal(getStyleVar(hostEl, '--dock-pin-inset'), '0px', 'Pinned inset must be 0px when right slot yields');
    dock.setPinned(false, { persist: false });
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), null, 'Unpinning on Windows must clear right-slot yield');
    assert.equal(getStyleVar(hostEl, '--dock-pin-inset'), '', 'Unpinning must clear --dock-pin-inset');
    dock.destroy();
  }

  // Part D: Windows with custom-window-controls inside .agy-inset-shell > div.absolute.right-0 preserves controls and uses relative overlap inset
  {
    const { doc, sandbox, auxSplit } = createDockTestEnv();
    sandbox.navigator = { platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
    const insetShell = doc.createElement('div');
    insetShell.className = 'agy-inset-shell';
    const rightSlot = doc.createElement('div');
    rightSlot.className = 'absolute right-0';
    rightSlot.getBoundingClientRect = () => ({ top: 34, bottom: 64, height: 30, width: 138 });
    const winCtrls = doc.createElement('div');
    winCtrls.setAttribute('data-testid', 'custom-window-controls');
    winCtrls.getBoundingClientRect = () => ({ top: 34, bottom: 64, height: 30, width: 138 });
    rightSlot.appendChild(winCtrls);
    insetShell.appendChild(rightSlot);
    const sheet = doc.createElement('div');
    sheet.className = 'agy-sheet';
    sheet.getBoundingClientRect = () => ({ top: 30, bottom: 900, height: 870, width: 1200 });
    auxSplit.parentNode.appendChild(insetShell);
    insetShell.appendChild(sheet);
    sheet.appendChild(auxSplit);

    const dock = sandbox.__agPrismDock;
    const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
    dock.open();
    dock.setPinned(true, { persist: false });
    assert.equal(dock.getState().layout, 'pinned');
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), null, 'Must not shift right slot containing custom-window-controls');
    assert.equal(getStyleVar(hostEl, '--dock-pin-inset'), '34px', 'Pinned inset must subtract sheet.top to avoid double titlebar padding');
    dock.destroy();
  }

  // Part E: Non-macOS right slot without toggle-aux-sidebar (e.g. Linux/unknown host window controls) must NOT yield
  {
    const { doc, sandbox, auxSplit } = createDockTestEnv();
    sandbox.navigator = { platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' };
    const insetShell = doc.createElement('div');
    insetShell.className = 'agy-inset-shell';
    const rightSlot = doc.createElement('div');
    rightSlot.className = 'absolute right-0';
    rightSlot.getBoundingClientRect = () => ({ top: 0, bottom: 36, height: 36, width: 96 });
    const genericBtn = doc.createElement('button');
    genericBtn.setAttribute('aria-label', 'Close');
    rightSlot.appendChild(genericBtn);
    insetShell.appendChild(rightSlot);
    const sheet = doc.createElement('div');
    sheet.className = 'agy-sheet';
    sheet.getBoundingClientRect = () => ({ top: 0, bottom: 900, height: 900, width: 1200 });
    auxSplit.parentNode.appendChild(insetShell);
    insetShell.appendChild(sheet);
    sheet.appendChild(auxSplit);

    const dock = sandbox.__agPrismDock;
    const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
    dock.open();
    dock.setPinned(true, { persist: false });
    assert.equal(dock.getState().layout, 'pinned');
    assert.equal(doc.documentElement.getAttribute('data-ag-dock-right-slot-yield'), null, 'Non-macOS right slot without toggle-aux-sidebar must not shift');
    assert.equal(getStyleVar(hostEl, '--dock-pin-inset'), '36px', 'Pinned inset must preserve top clearance when right slot does not yield');
    dock.destroy();
  }
});

test('10. Ch20 v3 11-locale dictionary parity, normalizeDockLocale/nLang vi & pt-BR, and per-locale slicing', () => {
  const { normalizeDockLocale, createPrismDockChannelBuilders } = require(BUILDER_FILE);
  const { resolveChannelLocaleSig } = require(path.join(ROOT, 'src', 'channels', 'channel-spec.cjs'));

  const CANONICAL_11 = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  const NON_CJK_11 = new Set(['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);

  const cjkV3Path = path.join(VENDOR_DOCK_DIR, 'dock-i18n-v3-cjk.js');
  const latinV3Path = path.join(VENDOR_DOCK_DIR, 'dock-i18n-v3-latin.js');
  const latinV3Src = fs.readFileSync(latinV3Path, 'utf8');
  assert.equal(CJK_RE.test(latinV3Src), false, 'dock-i18n-v3-latin.js must have 0 Hanzi');

  const v3Box = {};
  v3Box.window = v3Box;
  v3Box.globalThis = v3Box;
  const v3Ctx = vm.createContext(v3Box);
  vm.runInContext(fs.readFileSync(cjkV3Path, 'utf8'), v3Ctx, { filename: cjkV3Path });
  vm.runInContext(latinV3Src, v3Ctx, { filename: latinV3Path });
  const v3Packs = v3Box.__agPrismDockI18n?.packs || {};
  const v3Keys = Object.keys(v3Packs.en || {}).sort();
  assert.equal(v3Keys.length, 69, 'v3 packs must expose 69 keys');
  for (const borealisKey of ['appThemeBorealis', 'appBorealisHomePreset', 'ao.borealisTerracotta', 'ao.borealisPorcelain', 'ao.borealisLilacMint', 'ao.borealisDeepNight', 'tabThemes', 'themesExtHint', 'wpUnsupportedTitle', 'wpUnsupportedDesc', 'wpUnsupportedCta', 'masUnsupportedTitle', 'masUnsupportedDesc', 'modThemeUnsupported']) {
    assert.ok(v3Keys.includes(borealisKey), `v3 packs missing Borealis key: ${borealisKey}`);
  }
  for (const extraKey of ['er.upd.w', 'er.upa.w', 'dock.sys.updateManual', 'dock.sys.autoPromptRelaunch', 'dock.sys.autoPromptRelaunchDesc', 'wsTelVialMode', 'wsVialModeVial', 'wsVialModeBar']) {
    assert.ok(v3Keys.includes(extraKey), `v3 packs missing new key: ${extraKey}`);
  }
  for (const swKey of [
    'swSecCoreApp', 'swSecOpticsFine', 'swSecType', 'swSpecimenTag', 'swTypeSample',
    'swSecCoreWp', 'swSecWpAdv', 'swStatModRun', 'swStatAiReady', 'swStatAiIdle',
    'swStatWsReady', 'swStatMascotReady', 'swActionInstall', 'swActionEdit',
  ]) {
    assert.ok(v3Keys.includes(swKey), `v3 packs missing v2 Swiss key: ${swKey}`);
  }
  for (const loc of CANONICAL_11) {
    assert.ok(v3Packs[loc], `v3 pack missing locale ${loc}`);
    assert.deepEqual(Object.keys(v3Packs[loc]).sort(), v3Keys, `v3 locale ${loc} key parity mismatch`);
    for (const k of v3Keys) {
      assert.ok(typeof v3Packs[loc][k] === 'string' && v3Packs[loc][k].trim().length > 0);
      assert.equal(/[|\n]/.test(v3Packs[loc][k]), false);
      if (NON_CJK_11.has(loc)) assert.equal(CJK_RE.test(v3Packs[loc][k]), false, `v3 ${loc}.${k} must have 0 Hanzi`);
    }
  }

  assert.equal(normalizeDockLocale('zh-HK'), 'zh-TW');
  assert.equal(normalizeDockLocale('zh-MO'), 'zh-TW');
  assert.equal(normalizeDockLocale('zh-Hant'), 'zh-TW');
  assert.equal(normalizeDockLocale('zh'), 'zh-CN');
  assert.equal(normalizeDockLocale('yue'), 'zh-CN');
  assert.equal(normalizeDockLocale('pt'), 'pt-BR');
  assert.equal(normalizeDockLocale('pt-br'), 'pt-BR');
  assert.equal(normalizeDockLocale('vi-VN'), 'vi');
  assert.equal(normalizeDockLocale('unknown-xx'), 'en');
  assert.equal(resolveChannelLocaleSig({ language: 'vi-VN' }), 'vi');
  assert.equal(resolveChannelLocaleSig({ language: 'pt-BR' }), 'pt-BR');

  const bridgeBox = { __agCsI18nCore: require(path.join(ROOT, 'i18n-core.js')) };
  bridgeBox.window = bridgeBox;
  bridgeBox.globalThis = bridgeBox;
  vm.runInContext(fs.readFileSync(path.join(VENDOR_DOCK_DIR, 'dock-bridges.js'), 'utf8'), vm.createContext(bridgeBox));
  assert.equal(bridgeBox.__agPrismDockBridges.normalizeLang('vi-VN'), 'vi');
  assert.equal(bridgeBox.__agPrismDockBridges.normalizeLang('pt-BR'), 'pt-BR');
  assert.equal(bridgeBox.__agPrismDockBridges.normalizeLang('pt'), 'pt-BR');

  const builders = createPrismDockChannelBuilders({ rootDir: ROOT });
  const zhAssets = builders.readCompiledPrismDockAssets({ noDiskCache: true }, 'zh-CN');
  const enAssets = builders.readCompiledPrismDockAssets({ noDiskCache: true }, 'en');
  const viAssets = builders.readCompiledPrismDockAssets({ noDiskCache: true }, 'vi');
  assert.ok(zhAssets.sig.startsWith('loc-zh-CN|'));
  assert.ok(enAssets.sig.startsWith('loc-en|'));
  assert.ok(viAssets.sig.startsWith('loc-vi|'));
  assert.notEqual(zhAssets.codeHash, enAssets.codeHash);

  const runRuntimeI18n = (minRuntime) => {
    const { doc } = createSettingsMiniDom();
    const sandbox = { document: doc, setTimeout, clearTimeout, URL, Map, Set, Uint8Array, TextDecoder, atob };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.runInContext(minRuntime, vm.createContext(sandbox));
    return { packs: sandbox.__agPrismDockI18n?.packs || {}, bridges: sandbox.__agPrismDockBridges, doc };
  };
  const zhRt = runRuntimeI18n(zhAssets.minRuntime);
  assert.deepEqual(Object.keys(zhRt.packs).sort(), ['en', 'zh-CN']);
  const enRt = runRuntimeI18n(enAssets.minRuntime);
  assert.deepEqual(Object.keys(enRt.packs).sort(), ['en']);
  const viRt = runRuntimeI18n(viAssets.minRuntime);
  assert.deepEqual(Object.keys(viRt.packs).sort(), ['en', 'vi']);
  const trVi = viRt.bridges.createTranslator({ lang: 'vi', config: { language: 'vi' } });
  assert.equal(trVi('appAstraTitle'), v3Packs.vi.appAstraTitle);
  assert.equal(trVi('tabAppearance'), 'Giao diện');
});

test('11. Wave 3B-1: auto locale keeps [en, zh-CN, sys] and Ch20 hot-reload preserves open tab, subtab, and scrollTop', () => {
  const { createPrismDockChannelBuilders } = require(BUILDER_FILE);
  const builders = createPrismDockChannelBuilders({ rootDir: ROOT });

  const runRuntimeI18n = (minRuntime) => {
    const { doc } = createSettingsMiniDom();
    const sandbox = { document: doc, setTimeout, clearTimeout, URL, Map, Set, Uint8Array, TextDecoder, atob };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.runInContext(minRuntime, vm.createContext(sandbox));
    return Object.keys(sandbox.__agPrismDockI18n?.packs || {}).sort();
  };

  const autoEn = builders.readCompiledPrismDockAssets({ noDiskCache: true }, 'auto:en');
  assert.ok(autoEn.sig.startsWith('loc-auto-en|'));
  assert.deepEqual(runRuntimeI18n(autoEn.minRuntime), ['en', 'zh-CN']);

  const autoJa = builders.readCompiledPrismDockAssets({ noDiskCache: true }, 'auto:ja');
  assert.ok(autoJa.sig.startsWith('loc-auto-ja|'));
  assert.deepEqual(runRuntimeI18n(autoJa.minRuntime), ['en', 'ja', 'zh-CN']);

  const autoExprEn = cdp.buildPrismDockExpression(
    { ...cdp.DEFAULT_CONFIG, language: 'auto' },
    { noDiskCache: true, detectSystemUiLocale: () => 'en' }
  );
  const zhExpr = cdp.buildPrismDockExpression({ ...cdp.DEFAULT_CONFIG, language: 'zh-CN' }, { noDiskCache: true });
  assert.ok(autoExprEn.length <= 294912, `auto Ch20 bundle (${autoExprEn.length}) must stay within 294,912 B budget`);

  const { doc } = createSettingsMiniDom();
  doc.title = 'Antigravity';
  let destroyedOld = false;

  const sandbox = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/index.html', protocol: 'vscode-file:' },
    navigator: { language: 'zh-CN', platform: 'Win32' },
    setTimeout, clearTimeout, URL, Map, Set, Uint8Array, TextDecoder, atob,
    requestAnimationFrame: (cb) => { if (typeof cb === 'function') cb(); return 1; },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.top = sandbox;

  const ctx = vm.createContext(sandbox);
  const res1 = vm.runInContext(autoExprEn, ctx);
  assert.equal(res1?.status, 'mounted');
  assert.deepEqual(Object.keys(sandbox.__agPrismDockI18n?.packs || {}).sort(), ['en', 'zh-CN']);

  // Open real mounted Dock on wallpaper/weProps and scroll .dock-main before language switch triggers codeHash change
  const oldDock = sandbox.__agPrismDock;
  oldDock.open({ tab: 'wallpaper', subtab: 'weProps', force: true, skipHydrate: true });
  const oldHost = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  const oldMain = (oldHost?.shadowRoot || oldHost)?.querySelector('.dock-main');
  assert.ok(oldMain, 'Real mounted dock must expose .dock-main');
  oldMain.scrollTop = 240;
  const origDestroy = oldDock.destroy.bind(oldDock);
  sandbox.__agPrismDock = {
    ...oldDock,
    __prismCodeHash: oldDock.__prismCodeHash,
    destroy: () => { destroyedOld = true; origDestroy(); },
  };

  // Re-evaluate with zh-CN expression -> codeHash changes, remounts, and restores open/tab/subtab/scrollTop
  const res2 = vm.runInContext(zhExpr, ctx);
  assert.equal(res2?.status, 'mounted');
  assert.equal(destroyedOld, true, 'Old dock instance must be destroyed before remount');
  assert.equal(sandbox.__agPrismDockReopenState, undefined, '__agPrismDockReopenState must be cleared after reopen restore');
  const st2 = sandbox.__agPrismDock.getState();
  assert.equal(st2.open, true, 'Open state must be preserved across Ch20 hot-reload');
  assert.equal(st2.activeTab, 'wallpaper', 'Active tab must be preserved across Ch20 hot-reload');
  assert.equal(st2.activeSubtab, 'weProps', 'Active subtab must be preserved across Ch20 hot-reload');
  const newHost = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  const newMain = (newHost?.shadowRoot || newHost)?.querySelector('.dock-main');
  assert.ok(newMain, 'Remounted dock host must expose .dock-main');
  assert.equal(newMain.scrollTop, 240, 'Scroll offset must be preserved across Ch20 hot-reload');

  // Verify PRISM_DOCK_REMOVE_EXPRESSION cleans __agPrismDockReopenState if left set
  sandbox.__agPrismDockReopenState = { stale: true };
  vm.runInContext(cdp.PRISM_DOCK_REMOVE_EXPRESSION, ctx);
  assert.equal(sandbox.__agPrismDockReopenState, undefined, 'PRISM_DOCK_REMOVE_EXPRESSION must clean __agPrismDockReopenState');
});

test('12. Bug A: pinned dock width & right-slot-yield share unified --ag-dock-user-width/--dock-pin-width and block rightZ50 drag overlap', () => {
  const layoutCss = fs.readFileSync(path.join(VENDOR_DOCK_DIR, 'dock-layout.css'), 'utf8');
  const shellSrc = fs.readFileSync(path.join(VENDOR_DOCK_DIR, 'dock-shell.js'), 'utf8');

  const pinnedRule = layoutCss.match(/:host\(\[data-dock-layout="pinned"\]\)\s*\{[^}]+\}/);
  assert.ok(pinnedRule, 'dock-layout.css must define :host([data-dock-layout="pinned"])');
  assert.ok(
    pinnedRule[0].includes('var(--ag-dock-user-width, var(--dock-pin-width, 400px))'),
    'dock-layout.css pinned width must read unified --ag-dock-user-width/--dock-pin-width variable'
  );

  const trigMatch = shellSrc.match(/const TRIG_CSS='([^']+)';/);
  assert.ok(trigMatch, 'dock-shell.js must define TRIG_CSS');
  const trigCss = trigMatch[1];
  assert.ok(
    trigCss.includes('var(--ag-dock-user-width,var(--dock-pin-width,400px))'),
    'dock-shell.js right-slot yield must match unified --ag-dock-user-width/--dock-pin-width'
  );
  assert.ok(
    trigCss.includes('html[data-ag-dock-right-slot-yield="1"] .agy-inset-shell>div.absolute.right-0{') &&
      trigCss.includes('pointer-events:none!important') &&
      trigCss.includes('-webkit-app-region:no-drag!important') &&
      trigCss.includes('app-region:no-drag!important'),
    'rightZ50 yield wrapper must disable pointer-events and drag capture over side-panel tabs'
  );
  assert.ok(
    trigCss.includes('html[data-ag-dock-right-slot-yield="1"] .agy-inset-shell>div.absolute.right-0 :is(button,[role="button"],a,[data-testid="toggle-aux-sidebar"]){pointer-events:auto!important'),
    'rightZ50 interactive controls must remain clickable'
  );
});

test('13. Wave 2 Dock Themes standalone tab: TABS/1-7 keybinds, keyToTab routing, external .pd-theme-ext-slot lifecycle & Ad Astra 0-DOM', () => {
  const { doc } = createSettingsMiniDom();
  const slotEvents = [];
  const winListeners = new Map();
  const sandbox = {
    document: doc,
    location: { href: 'http://127.0.0.1:4458', protocol: 'http:' },
    navigator: { language: 'zh-CN', platform: 'Win32' },
    setTimeout, clearTimeout, URL, Map, Set, Uint8Array, TextDecoder, atob,
    requestAnimationFrame: (cb) => { if (typeof cb === 'function') cb(); return 1; },
    addEventListener(type, fn) { if (!winListeners.has(type)) winListeners.set(type, new Set()); winListeners.get(type).add(fn); },
    removeEventListener(type, fn) { winListeners.get(type)?.delete(fn); },
    __agPrismThemeDockSlots: {
      borealis: {
        mount(slotEl, ctx) {
          slotEvents.push(['mount', ctx.getThemeId(), ctx.getPreset(), ctx.isDark()]);
          const el = doc.createElement('div');
          el.setAttribute('data-testid', 'fake-borealis-slot');
          slotEl.appendChild(el);
        },
        unmount() { slotEvents.push(['unmount']); },
      },
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const file of DOCK_RUNTIME_FILES) {
    const src = fs.readFileSync(path.join(VENDOR_DOCK_DIR, file), 'utf8');
    vm.runInContext(src, ctx, { filename: file });
  }

  const ht = sandbox.__agPrismDockHostTrigger;
  assert.equal(ht.keyToTab('themeId'), 'themes');
  assert.equal(ht.keyToTab('borealisHomePreset'), 'themes');
  assert.equal(ht.keyToTab('themeOverride'), 'appearance');

  const dock = sandbox.__agPrismDock;
  dock.sync({ language: 'zh-CN', themeId: 'borealis', borealisHomePreset: 'terracotta', themeOverride: 'light' });
  dock.open({ tab: 'appearance' });

  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  const shadow = hostEl.shadowRoot || hostEl;
  const themesTabBtn = shadow.querySelector('.rail-btn[data-tab="themes"]');
  assert.ok(themesTabBtn && themesTabBtn.hidden === false, 'Core themes rail button must be visible');

  // Press '2' to jump to 2nd core tab ('themes') while dock has focus
  doc.activeElement = hostEl;
  for (const fn of winListeners.get('keydown') || []) {
    fn({ key: '2', code: 'Digit2', keyCode: 50, target: hostEl, preventDefault() {} });
  }
  assert.equal(dock.getState().activeTab, 'themes', 'Shortcut key "2" must switch to standalone themes tab');
  assert.ok(shadow.querySelector('[data-testid="fake-borealis-slot"]'), 'themes tab must mount registered __agPrismThemeDockSlots.borealis');
  assert.equal(shadow.querySelector('[data-testid="prism-astra-synergy-card"]'), null, 'Ad Astra absent must render 0 card DOM');
  assert.equal(shadow.querySelector('[data-testid="pd-theme-card-astra"]'), null, 'Ad Astra absent must render 0 gallery poster card');
  assert.deepEqual(slotEvents[0], ['mount', 'borealis', 'terracotta', false]);

  // Switch away to trigger unmount(slotEl)
  dock.switchTab('system');
  assert.ok(slotEvents.some((e) => e[0] === 'unmount'), 'Switching away from themes tab must call unmount(slotEl)');
  dock.destroy();
});
