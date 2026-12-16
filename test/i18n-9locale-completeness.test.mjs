// 前端 UI 9 语种全量完备性与非 CJK 零汉字泄漏回归测试
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runBroadcastConfigRefresh } from '../src/daemon/channel-sync-engine.mjs';
import { computeSpecCfgSig } from '../src/daemon/channel-coordinator.mjs';
import { buildPeriodic3dZip } from '../scripts/build-dlc-pack.mjs';
import { importOfflineZip } from '../src/dlc/dlc-manager.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const LOCALES_9 = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const NON_CJK_6 = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const BANNED_RE = /八方旅人|octopath/i;

async function waitForCondition(pred, timeoutMs = 1200, stepMs = 15) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (pred()) return true;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  return Boolean(pred());
}

function makeMiniNode(tagName, nodeType = 1, textValue = '') {
  const attrs = new Map();
  const classes = new Set();
  const listeners = new Map();
  const styleObj = {
    _props: new Map(),
    setProperty(k, v) { this._props.set(k, String(v)); },
    removeProperty(k) { this._props.delete(k); },
    getPropertyValue(k) { return this._props.get(k) || ''; },
  };
  const node = {
    nodeType,
    tagName: nodeType === 1 ? String(tagName || 'DIV').toUpperCase() : undefined,
    nodeName: nodeType === 1 ? String(tagName || 'DIV').toUpperCase() : '#text',
    parentNode: null,
    get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; },
    childNodes: [],
    get children() { return this.childNodes.filter((c) => c.nodeType === 1); },
    get childElementCount() { return this.children.length; },
    get firstChild() { return this.childNodes[0] || null; },
    get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; },
    get nextSibling() {
      if (!this.parentNode) return null;
      const i = this.parentNode.childNodes.indexOf(this);
      return i >= 0 ? this.parentNode.childNodes[i + 1] || null : null;
    },
    get isConnected() {
      let c = this;
      while (c) {
        if (c._isRootDoc) return true;
        c = c.parentNode;
      }
      return false;
    },
    _nodeValue: String(textValue || ''),
    get nodeValue() { return this.nodeType === 3 ? this._nodeValue : null; },
    set nodeValue(v) { if (this.nodeType === 3) this._nodeValue = String(v ?? ''); },
    get textContent() {
      if (this.nodeType === 3) return this._nodeValue;
      return this.childNodes.map((c) => c.textContent).join('');
    },
    set textContent(v) {
      if (this.nodeType === 3) {
        this._nodeValue = String(v ?? '');
      } else {
        for (const c of this.childNodes) c.parentNode = null;
        this.childNodes = [];
        const s = String(v ?? '');
        if (s) this.appendChild(makeMiniNode('', 3, s));
      }
    },
    get className() { return [...classes].join(' '); },
    set className(v) {
      classes.clear();
      for (const tok of String(v || '').split(/\s+/).filter(Boolean)) classes.add(tok);
    },
    classList: {
      add(...ts) { for (const t of ts) if (t) classes.add(t); },
      remove(...ts) { for (const t of ts) classes.delete(t); },
      contains(t) { return classes.has(t); },
      toggle(t, force) {
        const next = force !== undefined ? Boolean(force) : !classes.has(t);
        if (next) classes.add(t);
        else classes.delete(t);
        return next;
      },
    },
    style: styleObj,
    dataset: {},
    disabled: false,
    title: '',
    placeholder: '',
    value: '',
    type: '',
    id: '',
    appendChild(child) {
      if (!child) return child;
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (!child) return child;
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      const idx = ref ? this.childNodes.indexOf(ref) : -1;
      if (idx >= 0) this.childNodes.splice(idx, 0, child);
      else this.childNodes.push(child);
      return child;
    },
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    },
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    },
    setAttribute(k, v) {
      const s = String(v);
      attrs.set(k, s);
      if (k === 'id') this.id = s;
      else if (k === 'class') this.className = s;
      else if (k === 'title') this.title = s;
      else if (k === 'placeholder') this.placeholder = s;
    },
    getAttribute(k) {
      if (k === 'id' && this.id) return this.id;
      if (k === 'class' && classes.size) return this.className;
      if (k === 'title' && this.title) return this.title;
      if (k === 'placeholder' && this.placeholder) return this.placeholder;
      return attrs.has(k) ? attrs.get(k) : null;
    },
    hasAttribute(k) { return this.getAttribute(k) !== null; },
    removeAttribute(k) {
      attrs.delete(k);
      if (k === 'id') this.id = '';
      else if (k === 'title') this.title = '';
    },
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const arr = listeners.get(ev);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatch(ev, extra = {}) {
      const evt = {
        type: ev,
        target: this,
        currentTarget: this,
        prevented: false,
        stopped: false,
        preventDefault() { this.prevented = true; },
        stopPropagation() { this.stopped = true; },
        stopImmediatePropagation() { this.stopped = true; },
        ...extra,
      };
      for (const fn of (listeners.get(ev) || []).slice()) fn(evt);
      return evt;
    },
    contains(other) {
      let c = other;
      while (c) {
        if (c === this) return true;
        c = c.parentNode;
      }
      return false;
    },
    matches(sel) {
      if (!sel) return false;
      const parts = String(sel).split(',').map((s) => s.trim()).filter(Boolean);
      return parts.some((p) => {
        if (p.startsWith('#')) return this.id === p.slice(1);
        if (p.startsWith('.')) return classes.has(p.slice(1));
        const dm = p.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
        if (dm) {
          const val = this.getAttribute(dm[1]);
          return dm[2] === undefined ? val !== null : val === dm[2];
        }
        return this.tagName === p.toUpperCase();
      });
    },
    closest(sel) {
      let c = this;
      while (c && c.nodeType === 1) {
        if (c.matches(sel)) return c;
        c = c.parentElement;
      }
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (c.matches(sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    getBoundingClientRect() { return { left: 20, top: 40, right: 276, bottom: 720, width: 256, height: 680 }; },
    focus() {},
    select() {},
    click() { this.dispatch('click'); },
    showPopover() {},
    hidePopover() {},
  };
  return node;
}

function makeMiniDoc() {
  const html = makeMiniNode('html');
  html._isRootDoc = true;
  const head = makeMiniNode('head');
  const body = makeMiniNode('body');
  html.appendChild(head);
  html.appendChild(body);
  const docListeners = new Map();
  const doc = {
    documentElement: html,
    head,
    body,
    title: 'Antigravity',
    hidden: false,
    activeElement: null,
    createElement: (tag) => makeMiniNode(tag, 1),
    createElementNS: (_ns, tag) => makeMiniNode(tag, 1),
    createTextNode: (t) => makeMiniNode('', 3, t),
    getElementById: (id) => html.querySelector('#' + id),
    querySelector: (sel) => html.querySelector(sel),
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const arr = docListeners.get(ev);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatch(ev, extra = {}) {
      const evt = {
        type: ev,
        target: extra.target || body,
        preventDefault() {},
        stopPropagation() {},
        stopImmediatePropagation() {},
        ...extra,
      };
      for (const fn of (docListeners.get(ev) || []).slice()) fn(evt);
      return evt;
    },
    createTreeWalker(root, whatToShow) {
      const nodes = [];
      const walk = (n) => {
        for (const c of n.childNodes) {
          if (whatToShow === 4) {
            if (c.nodeType === 3) nodes.push(c);
          } else if (whatToShow === 1) {
            if (c.nodeType === 1) nodes.push(c);
          } else {
            nodes.push(c);
          }
          walk(c);
        }
      };
      walk(root);
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return idx < nodes.length ? nodes[idx] : null;
        },
      };
    },
  };
  return doc;
}

// ── P0-1: host-i18n-runtime.js 土耳其语零中文注入守卫 ──
test('P0-1: host-i18n-runtime.js injects 0 Chinese into tr locale while preserving zh-CN', () => {
  const revSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'reverse-patterns.js'), 'utf8');
  const rtSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'host-i18n-runtime.js'), 'utf8');
  const trDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'tr.json'), 'utf8'));
  const zhDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));

  const runForLocale = (locale, dict) => {
    const doc = makeMiniDoc();
    // Case 1: plan-command-fyi-alert (matches real DOM <span>Type <code>/plan</code> to plan</span>)
    const alertDiv = doc.createElement('div');
    alertDiv.setAttribute('data-testid', 'plan-command-fyi-alert');
    const pAlert = doc.createElement('span');
    pAlert.appendChild(doc.createTextNode('Type'));
    const codeSpan = doc.createElement('code');
    codeSpan.appendChild(doc.createTextNode('/plan'));
    pAlert.appendChild(codeSpan);
    pAlert.appendChild(doc.createTextNode(' to plan'));
    alertDiv.appendChild(pAlert);
    doc.body.appendChild(alertDiv);

    // Case 2: Also includes ... when working in this project.
    const incDiv = doc.createElement('div');
    incDiv.appendChild(doc.createTextNode('Also includes'));
    const chip = doc.createElement('span');
    chip.appendChild(doc.createTextNode('AGENTS.md'));
    incDiv.appendChild(chip);
    incDiv.appendChild(doc.createTextNode('when working in this project.'));
    doc.body.appendChild(incDiv);

    const sandbox = {
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      document: doc,
      Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
      NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 },
      MutationObserver: class { observe() {} disconnect() {} },
      performance: { now: () => 0 },
      requestAnimationFrame: (fn) => setTimeout(fn, 0),
      cancelAnimationFrame: clearTimeout,
      location: { href: 'vscode-file://vscode-app/index.html', protocol: 'vscode-file:' },
      navigator: { language: locale },
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.runInNewContext(revSrc, sandbox);
    for (const part of ['host-i18n-detect.js', 'host-i18n-engine.js']) {
      vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', part), 'utf8'), sandbox);
    }
    vm.runInNewContext(rtSrc, sandbox);
    const factory = sandbox.__agPrismHostI18nFactory;
    assert.equal(typeof factory.mountHostI18n, 'function');
    const inst = factory.mountHostI18n({ window: sandbox, document: doc, dict, mode: 'on', locale });
    const out = { alertText: alertDiv.textContent, incText: incDiv.textContent };
    inst.destroy();
    return out;
  };

  const trOut = runForLocale('tr', trDict);
  assert.equal(CJK_RE.test(trOut.alertText), false, `tr plan-command-fyi-alert leaked Chinese: ${trOut.alertText}`);
  assert.equal(CJK_RE.test(trOut.incText), false, `tr Also-includes leaked Chinese: ${trOut.incText}`);
  assert.ok(trOut.alertText.includes('Yazın'), `tr alert should translate Type -> Yazın, got: ${trOut.alertText}`);
  assert.equal(trOut.incText.includes('在此项目中工作时'), false, 'tr must not receive Chinese sandwich rewrite');

  const zhOut = runForLocale('zh-CN', zhDict);
  assert.ok(zhOut.alertText.includes('输入'), `zh-CN alert must still inject 输入, got: ${zhOut.alertText}`);
  assert.ok(zhOut.incText.includes('在此项目中工作时，也包含'), `zh-CN sandwich rewrite must stay intact, got: ${zhOut.incText}`);
});

// ── P0-2: Dock v2 i18n storage workbench & Ch9 Settings bridge 9 语完备（含 tr）──
test('P0-2: Dock v2 storage workbench i18n and settings-panel.js bridge cover all 11 locales with 0 CJK in non-CJK locales', () => {
  const ctx = {};
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-i18n-v2-cjk.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-i18n-v2-latin.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-i18n-v2-vi.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-i18n-v2-pt-br.js'), 'utf8'), ctx);
  const packs = ctx.__agPrismDockI18n?.packs || {};
  const wbKeys = [
    'sysHealthTitle', 'sysHealthProbe', 'sysHealthSum', 'sysLsMem', 'sysRefresh',
    'sysGoMemTitle', 'sysGoMemDesc', 'sysGoMemApply', 'sysGoMemClear', 'sysGoMemUnset', 'sysGoMemApplied',
    'sysRestoreBtn', 'sysRestoreTitle', 'sysRestoreEmpty', 'sysRestoreRun', 'sysRestoreScript',
    'sysStorageTools', 'sysPrepSub', 'sysPrepOldMain', 'sysScriptReady',
  ];
  assert.equal(Object.prototype.hasOwnProperty.call(packs, 'yue'), false, 'no standalone yue in dock-i18n-v2');
  for (const lang of LOCALES_9) {
    const p = packs[lang];
    assert.ok(p, `dock-i18n-v2 missing ${lang}`);
    for (const k of wbKeys) {
      const val = String(p[k] || '');
      assert.ok(val.trim().length > 0, `dock-i18n-v2[${lang}].${k} missing`);
      assert.equal(BANNED_RE.test(val), false, `banned word in dock-i18n-v2.${lang}.${k}`);
      if (NON_CJK_6.includes(lang)) {
        assert.equal(CJK_RE.test(val), false, `CJK leak in dock-i18n-v2.${lang}.${k}: ${val}`);
      }
    }
  }
  assert.notEqual(packs.tr.sysHealthTitle, packs.en.sysHealthTitle, 'tr sysHealthTitle must be localized Turkish');
  assert.ok(packs.tr.sysHealthTitle.includes('Depolama'), 'tr sysHealthTitle should be Turkish');

  const sp = require(path.join(ROOT, 'settings-panel.js'));
  for (const lang of LOCALES_9) {
    assert.equal(sp.resolveLocale(lang), lang, `settings-panel resolveLocale(${lang}) mismatch`);
  }
  assert.equal(sp.resolveLocale('yue'), 'zh-CN');
});

// ── P0-3: usage-core.js 9 语全覆盖（含 tr）且 Ch12 不超预算 ──
test('P0-3: usage-core.js covers all 9 locales including tr with 0 CJK in non-CJK locales', () => {
  const usageCore = require('../usage-core.js');
  const cdp = require('../cdp.js');
  const nowMs = Date.UTC(2026, 4, 10, 12, 0, 0);
  const sampleRecs = [{
    cascadeId: 'c1',
    days: {
      '2026-05-10': {
        input: 50000, output: 10000, cacheRead: 20000, cacheWrite: 5000, total: 85000, calls: 4,
        hours: Object.assign(new Array(24).fill(0), { 14: 4 }),
        models: { 'Gemini 4 Neon': { input: 50000, output: 10000, cacheRead: 20000, cacheWrite: 5000, total: 85000, calls: 4 } },
      },
    },
  }];
  const exhaustGroup = { id: 'g', windows: { '5h': { remaining: 0.2, resetAt: nowMs + 3600000 } } };
  const okGroup = { id: 'g', windows: { '5h': { remaining: 0.85, resetAt: nowMs + 7200000 } } };
  const idleGroup = { id: 'g', windows: { '5h': { remaining: 1, resetAt: nowMs + 7200000 } } };

  for (const lang of LOCALES_9) {
    assert.equal(usageCore.resolveLang(lang), lang);
    const vals = [
      usageCore.homeRangeLabel('all', lang),
      usageCore.homeRangeLabel('30d', lang),
      usageCore.homeRangeLabel('7d', lang),
      usageCore.formatHomeHour(14, lang),
      usageCore.shortEta(3720000, lang),
      usageCore.shortEta(0, lang),
      usageCore.quotaGroupLabel({}, lang),
      usageCore.fmtResetTime(Math.floor(nowMs / 1000) + 3720, lang, Math.floor(nowMs / 1000)),
      usageCore.fmtResetTime(Math.floor(nowMs / 1000) - 10, lang, Math.floor(nowMs / 1000)),
      usageCore.aggregateUsageRollup(sampleRecs, 'all', 0.01, lang, new Date(nowMs)).funBook,
      usageCore.groupQuotaPace(exhaustGroup, lang, nowMs).label,
      usageCore.groupQuotaPace(exhaustGroup, lang, nowMs).detail,
      usageCore.groupQuotaPace(okGroup, lang, nowMs).label,
      usageCore.groupQuotaPace(okGroup, lang, nowMs).detail,
      usageCore.groupQuotaPace(idleGroup, lang, nowMs).label,
    ];
    for (const v of vals) {
      assert.ok(typeof v === 'string' && v.length > 0, `usage-core empty string for ${lang}`);
      assert.equal(BANNED_RE.test(v), false, `banned word in usage-core (${lang}): ${v}`);
      if (NON_CJK_6.includes(lang)) {
        assert.equal(CJK_RE.test(v), false, `CJK leak in usage-core (${lang}): ${v}`);
      }
    }
  }
  // Confirm tr is genuinely Turkish, not English fallback
  assert.equal(usageCore.homeRangeLabel('all', 'tr'), 'Tümü');
  assert.notEqual(usageCore.quotaGroupLabel({}, 'tr'), usageCore.quotaGroupLabel({}, 'en'));
  assert.notEqual(usageCore.shortEta(0, 'tr'), usageCore.shortEta(0, 'en'));
  assert.ok(usageCore.shortEta(3720000, 'tr').includes('sa'), 'tr ETA should use sa');
  assert.ok(usageCore.aggregateUsageRollup(sampleRecs, 'all', 0.01, 'tr', new Date(nowMs)).funBook.includes('token kullandınız'));

  const ch12 = cdp.buildHomeStudioChannelExpression({ language: 'tr' }, { noDiskCache: true });
  assert.ok(Buffer.byteLength(ch12, 'utf8') <= 86016, `Ch12 homeStudio exceeded 86,016 B: ${Buffer.byteLength(ch12, 'utf8')}`);
});

// ── P0-4: sidebar-client.js + sidebar-i18n.json + Ch3 全 9 语独立切换不掉简中 ──
test('P0-4: sidebar-client + sidebar-i18n.json + Ch3 support all 9 locales independently with 0 CJK leaks', async () => {
  const cdp = require('../cdp.js');
  const dictPath = path.join(ROOT, 'vendor', 'sidebar-studio', 'sidebar-i18n.json');
  const clientSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'sidebar-studio', 'sidebar-client.js'), 'utf8');
  const dict = JSON.parse(fs.readFileSync(dictPath, 'utf8'));

  assert.equal(Object.prototype.hasOwnProperty.call(dict, 'yue'), false, 'no standalone yue in sidebar-i18n.json');
  assert.equal(/const\s+isEn\s*=\s*getCurrentLang\(\)\s*===\s*['"]en['"]/.test(clientSrc), false, 'isEn binary check must be removed');
  assert.equal(/content:"[^"]*[\u3400-\u9FFF]/.test(clientSrc), false, 'CLIENT_CSS must not contain hardcoded Chinese content');

  const baseKeys = Object.keys(dict.en).sort();
  assert.ok(baseKeys.length >= 200);
  for (const lang of LOCALES_9) {
    assert.ok(dict[lang], `sidebar-i18n.json missing ${lang}`);
    assert.deepEqual(Object.keys(dict[lang]).sort(), baseKeys, `sidebar-i18n.json key mismatch for ${lang}`);
    const dumped = JSON.stringify(dict[lang]);
    assert.equal(BANNED_RE.test(dumped), false, `banned word in sidebar-i18n.json.${lang}`);
    if (NON_CJK_6.includes(lang)) {
      assert.equal(CJK_RE.test(dumped), false, `CJK leak in sidebar-i18n.json.${lang}`);
    }
    if (lang !== 'zh-CN') {
      assert.notEqual(dict[lang].newChat, dict['zh-CN'].newChat, `${lang} newChat must not fall back to zh-CN`);
      assert.notEqual(dict[lang].polTitle, dict['zh-CN'].polTitle, `${lang} polTitle must not fall back to zh-CN`);
    }
  }

  // Runtime test across all 9 locales via real Ch3 expression
  const { SIDEBAR_BINDING } = require('../src/config/schema.cjs');
  for (const lang of LOCALES_9) {
    const ch3 = cdp.buildSidebarStudioExpression(null, null, { noDiskCache: true, config: { sidebarStudio: 'on', language: lang } });
    const bytes = Buffer.byteLength(ch3, 'utf8');
    assert.ok(bytes > 20000 && bytes <= 147456, `Ch3 (${lang}) out of budget: ${bytes} B`);
    assert.equal(/setPrefValues?/i.test(ch3), false, `Ch3 (${lang}) must never contain setPrefValue`);

    const doc = makeMiniDoc();
    doc.documentElement.setAttribute('data-ag-cs-style', '1');
    doc.documentElement.setAttribute('data-ag-cs-lang', lang);
    const rootEl = doc.createElement('div');
    rootEl.id = 'root';
    const layoutEl = doc.createElement('div');
    const nativeSb = doc.createElement('aside');
    nativeSb.setAttribute('data-testid', 'conversation-list-sidebar');
    layoutEl.appendChild(nativeSb);
    const mainEl = doc.createElement('main');
    const runningBox = doc.createElement('div');
    runningBox.id = 'antigravity.agentSidePanelInputBox';
    const runningTrig = doc.createElement('button');
    runningTrig.setAttribute('data-testid', 'model-selector-trigger');
    runningBox.appendChild(runningTrig);
    mainEl.appendChild(runningBox);
    layoutEl.appendChild(mainEl);
    rootEl.appendChild(layoutEl);
    doc.body.appendChild(rootEl);

    const snap = {
      schemaVersion: 2,
      storeId: `store-i18n-${lang}`,
      rev: 1,
      activeMode: 'chat',
      currentView: '/',
      navRev: 1,
      draftRev: 1,
      chatDraft: { kind: 'knowledge', folderId: null, sparkProjectId: null },
      chatPolicy: {},
      knowledgeFolders: [],
      sparkProjects: [],
      assignments: {},
      chatSidebar: {
        knowledge: { rootItems: [{ cascadeId: 'chat-1', title: 'Sample Chat', updatedAt: Date.now() }], folders: [] },
        spark: { projects: [] },
        archived: { items: [], totalCount: 0 },
      },
      prefs: {},
    };

    const sandbox = {
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      MutationObserver: class { observe() {} disconnect() {} },
      performance: { now: () => 0 },
      requestAnimationFrame: (fn) => setTimeout(fn, 0),
      cancelAnimationFrame: clearTimeout,
      document: doc,
      location: { href: 'vscode-file://vscode-app/index.html', protocol: 'vscode-file:', pathname: '/' },
      navigator: { language: lang },
      getComputedStyle: () => ({ position: 'static' }),
      __agPrism: { getState: () => ({ cfg: { sidebarStudio: 'on', language: lang } }) },
      [SIDEBAR_BINDING]: (raw) => {
        const req = JSON.parse(raw);
        setTimeout(() => {
          sandbox.__agPrismSidebarResolve?.(req.id, { ok: true, snapshot: snap, result: {} });
        }, 0);
      },
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.runInNewContext(ch3, sandbox);
    const homeMounted = await waitForCondition(
      () => Boolean(doc.body.querySelector('[data-testid="prism-live-chat-home"]')),
      1200
    );

    // Verify rendered Chat Home & Sidebar UI text match target locale
    const home = doc.body.querySelector('[data-testid="prism-live-chat-home"]');
    assert.ok(homeMounted && home, `Ch3 (${lang}) must mount Chat Home`);
    const pane = doc.body.querySelector('[data-testid="prism-bipolar-chat-pane"]');
    assert.ok(pane, `Ch3 (${lang}) must mount Chat Pane`);

    const modelBtn = home.querySelectorAll('.ag-prism-ghost-btn').find((b) => b.textContent.includes('Gemini'));
    assert.ok(modelBtn, `Ch3 (${lang}) model button must exist`);
    modelBtn.dispatch('click');
    const pop = doc.body.querySelector('[data-testid="prism-chat-home-model-menu"]');
    assert.ok(pop, `Ch3 (${lang}) model menu must open`);

    const policyBtn = pane.querySelector('[data-testid="prism-sb-policy-btn"]');
    assert.ok(policyBtn, `Ch3 (${lang}) policy button must exist`);
    policyBtn.dispatch('click');
    const modal = doc.body.querySelector('.ag-prism-modal-wide');
    assert.ok(modal, `Ch3 (${lang}) policy modal must open`);

    const renderedText = [pane.textContent, home.textContent, pop.textContent, modal.textContent].join('\n');
    assert.ok(pane.textContent.includes(dict[lang].newChat), `Ch3 (${lang}) pane missing newChat "${dict[lang].newChat}"`);
    assert.ok(pop.textContent.includes(dict[lang].modelsTitle), `Ch3 (${lang}) model menu missing modelsTitle "${dict[lang].modelsTitle}"`);
    assert.ok(pop.textContent.includes(dict[lang].effortTitle), `Ch3 (${lang}) model menu missing effortTitle "${dict[lang].effortTitle}"`);
    assert.ok(modal.textContent.includes(dict[lang].polTitle), `Ch3 (${lang}) modal missing polTitle "${dict[lang].polTitle}"`);
    const styleEl = doc.head.querySelector('#ag-prism-sidebar-studio-css');
    assert.ok(styleEl && styleEl.textContent.includes(JSON.stringify(dict[lang].phAskShort)), `Ch3 (${lang}) CSS var missing localized placeholder`);
    if (NON_CJK_6.includes(lang)) {
      assert.equal(CJK_RE.test(renderedText), false, `Ch3 (${lang}) rendered DOM leaked Chinese:\n${renderedText.slice(0, 300)}`);
    }
    if (lang !== 'zh-CN') {
      assert.equal(pane.textContent.includes('新建对话'), false, `Ch3 (${lang}) must not fall back to zh-CN`);
      assert.equal(modal.textContent.includes('Chat 能力与扩展'), false, `Ch3 (${lang}) modal must not fall back to zh-CN`);
    }
    sandbox.__agPrismSidebar?.destroy?.();
  }
});

// ── P1-5: periodic-2d-view.js & periodic-picker.js + periodic-i18n-9loc.js ──
test('P1-5: periodic-2d-view & 3D periodic-picker support all 9 locales, accents, and zh-TW Traditional elements', () => {
  const cdp = require('../cdp.js');
  const p2dSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'periodic-picker', 'periodic-2d-view.js'), 'utf8');
  const i18n9 = require('../vendor/periodic-picker/periodic-i18n-9loc.js');

  // 1) periodic-2d-view.js accents, localized mkEff & zh-TW element map
  assert.equal(p2dSrc.includes('EFF_EN'), false, 'periodic-2d-view.js must not reuse English EFF_EN for es/fr');
  assert.ok(p2dSrc.includes('Periódica') && p2dSrc.includes('Mín.') && p2dSrc.includes('Máx.') && p2dSrc.includes('rápido'), 'es must include proper accents');
  assert.ok(p2dSrc.includes('Sélecteur') && p2dSrc.includes('réflexion') && p2dSrc.includes('Arrêt'), 'fr must include proper accents');
  assert.ok(p2dSrc.includes('schließen') && p2dSrc.includes('Übergangsmetall') && p2dSrc.includes('Prüfung'), 'de must include proper umlauts/eszett');
  assert.ok(p2dSrc.includes('Düşük') && p2dSrc.includes('Yüksek') && p2dSrc.includes('Kapalı'), 'tr must include Turkish diacritics');
  assert.ok(p2dSrc.includes('ZH_TW_EL_MAP') && p2dSrc.includes('矽') && p2dSrc.includes('氫'), '2D view must map Traditional element names for zh-TW');

  // 2) periodic-i18n-9loc.js all 9 locales + 0 CJK in non-CJK + zh-TW Traditional element conversion
  assert.equal(Object.prototype.hasOwnProperty.call(i18n9.PACKS, 'yue'), false);
  assert.equal(i18n9.toZhTwElement('氢'), '氫');
  assert.equal(i18n9.toZhTwElement('硅'), '矽');
  assert.equal(i18n9.toZhTwElement('铁'), '鐵');
  const dlcTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-i18n-3d-'));
  const dlcDir = path.join(dlcTmp, 'dlc');
  try {
    const built3d = buildPeriodic3dZip({ rootDir: ROOT, outDir: path.join(dlcTmp, 'out') });
    assert.equal(importOfflineZip(built3d.zipPath, { dlcDir }).ok, true);
    for (const lang of LOCALES_9) {
      const pk = i18n9.getPack(lang);
      assert.ok(pk && pk.groups && pk.eff && pk.elTag && pk.elLore && pk.elScenes && pk.auxTag && pk.auxScenes, `missing pack fields for ${lang}`);
      const dumped = JSON.stringify(pk);
      assert.equal(BANNED_RE.test(dumped), false, `banned word in periodic-i18n-9loc.${lang}`);
      if (NON_CJK_6.includes(lang)) {
        assert.equal(CJK_RE.test(dumped), false, `CJK leak in periodic-i18n-9loc.${lang}`);
      }
      // Verify sliceRuntimeScript works and Ch8 3D fits budget
      const sliceJs = i18n9.sliceRuntimeScript(lang);
      const sb = {};
      sb.globalThis = sb;
      sb.window = sb;
      vm.runInNewContext(sliceJs, sb);
      assert.ok(sb.__agPeriodicI18n9Loc && typeof sb.__agPeriodicI18n9Loc.toZhTwElement === 'function');
      if (lang === 'zh-TW') {
        assert.equal(sb.__agPeriodicI18n9Loc.toZhTwElement('硅'), '矽');
      }
      const ch8 = cdp.buildPeriodicPickerExpression({ language: lang, periodicModelPicker: 'keyboard3d' }, { noDiskCache: true, dlcDir });
      assert.ok(ch8.includes('createKeyboard3DRenderer'), `Ch8 3D (${lang}) must compile full 3D when DLC is installed`);
      assert.ok(Buffer.byteLength(ch8, 'utf8') <= 839680, `Ch8 3D (${lang}) exceeded 839,680 B: ${Buffer.byteLength(ch8, 'utf8')}`);
    }
  } finally {
    fs.rmSync(dlcTmp, { recursive: true, force: true });
  }
});

// ── P1-6: effort-slider/effort-i18n.js & upstream-client.js 9 语全覆盖 ──
test('P1-6: effort-slider supports all 9 locales in settings panel with 0 CJK in non-CJK locales', () => {
  const effortI18n = require('../vendor/effort-slider/effort-i18n.js');
  const upstreamSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'effort-slider', 'upstream-client.js'), 'utf8');
  const cdp = require('../cdp.js');

  const table = effortI18n.EFFORT_SETTINGS_I18N;
  assert.ok(table && typeof table === 'object');
  assert.equal(Object.prototype.hasOwnProperty.call(table, 'yue'), false);
  const baseKeys = Object.keys(table.en).sort();
  assert.ok(baseKeys.length >= 16);
  for (const lang of LOCALES_9) {
    const pk = effortI18n.getPack(lang);
    assert.ok(pk, `effort-i18n missing ${lang}`);
    assert.deepEqual(Object.keys(pk).sort(), baseKeys, `effort-i18n key mismatch for ${lang}`);
    const dumped = JSON.stringify(pk);
    assert.equal(BANNED_RE.test(dumped), false, `banned word in effort-i18n.${lang}`);
    if (NON_CJK_6.includes(lang)) {
      assert.equal(CJK_RE.test(dumped), false, `CJK leak in effort-i18n.${lang}`);
    }
    if (lang !== 'zh-CN' && lang !== 'en') {
      assert.notEqual(pk.closeBtn, table.en.closeBtn, `${lang} effort-i18n.closeBtn must be localized`);
      assert.notEqual(pk.closeBtn, table['zh-CN'].closeBtn, `${lang} effort-i18n.closeBtn must not fall back to zh-CN`);
      assert.notEqual(pk.resetBtn, table['zh-CN'].resetBtn, `${lang} effort-i18n.resetBtn must not fall back to zh-CN`);
      assert.notEqual(pk.motionLbl, table['zh-CN'].motionLbl, `${lang} effort-i18n.motionLbl must not fall back to zh-CN`);
    }
  }
  assert.equal(/function openSettingsPanel[\s\S]*?const zh = isZh\(\);/.test(upstreamSrc), false, 'openSettingsPanel must not use binary zh check');
  const ch14 = cdp.buildEffortSliderChannelExpression({ language: 'tr' }, { noDiskCache: true });
  assert.ok(Buffer.byteLength(ch14, 'utf8') <= 147456, `Ch14 effortSlider exceeded 147,456 B: ${Buffer.byteLength(ch14, 'utf8')}`);
});

// ── 热切语言指纹收敛与跨语言缓存零串用（Ch3 sidebar & Ch8 keyboard3d）──
test('Hot-switch language cfgSig convergence, disk/mem cache isolation, and keyboard3d full-slice invalidation', async () => {
  const cdp = require('../cdp.js');
  const sbSpec = cdp.findChannel('sidebar');
  const ppSpec = cdp.findChannel('periodicPicker');
  assert.ok(sbSpec && ppSpec);

  // 1) cfgSig 必须随语言变化（兼容未传 language 的旧单测调用）
  assert.equal(sbSpec.cfgSig({ sidebarStudio: 'off', language: 'ja' }), 'off');
  assert.equal(sbSpec.cfgSig({ sidebarStudio: 'on' }), 'on');
  assert.equal(ppSpec.cfgSig({ periodicModelPicker: 'off', language: 'ja' }), 'off');
  assert.equal(ppSpec.cfgSig({ periodicModelPicker: 'standard', language: 'ja' }), 'standard');
  assert.equal(ppSpec.cfgSig({ periodicModelPicker: 'keyboard3d' }), 'keyboard3d');

  const sbSigs = new Set();
  const ppSigs = new Set();
  for (const lang of [...LOCALES_9, 'auto']) {
    const sSig = sbSpec.cfgSig({ sidebarStudio: 'on', language: lang });
    const pSig = ppSpec.cfgSig({ periodicModelPicker: 'keyboard3d', language: lang });
    assert.equal(sSig, lang === 'auto' ? 'on' : `on:${lang}`);
    assert.equal(pSig, lang === 'auto' ? 'keyboard3d' : `keyboard3d:${lang}`);
    sbSigs.add(sSig);
    ppSigs.add(pSig);
  }
  assert.equal(sbSigs.size, 12, 'sidebar.cfgSig must distinguish all 11 locales + auto');
  assert.equal(ppSigs.size, 12, 'periodicPicker.cfgSig (keyboard3d) must distinguish all 11 locales + auto');

  // 2) 同盘缓存路径 + 内存缓存跨语言连续编译绝不串语
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-i18n-cache-'));
  const cachePath = path.join(tmpDir, 'bundle-cache.json');
  const dlcDir = path.join(tmpDir, 'dlc');
  let stubExpr = '';
  let stubHash = 'stubhash';
  try {
    const built3d = buildPeriodic3dZip({ rootDir: ROOT, outDir: path.join(tmpDir, 'out') });
    assert.equal(importOfflineZip(built3d.zipPath, { dlcDir }).ok, true);
    const sbHashes = new Map();
    const ppHashes = new Map();
    for (const lang of ['zh-CN', 'ja', 'tr', 'zh-TW', 'en', 'zh-CN']) {
      const sbExpr = cdp.buildSidebarStudioExpression(null, null, { cachePath, config: { sidebarStudio: 'on', language: lang } });
      const sbHash = (sbExpr.match(/const sidebarHash = "([^"]+)"/) || [])[1] || '';
      assert.ok(sbHash, `Ch3 (${lang}) must emit sidebarHash`);
      assert.ok(sbExpr.includes(`l:${JSON.stringify(lang)}`) || sbExpr.includes(`l:"${lang}"`), `Ch3 (${lang}) must embed target lang slice`);
      if (sbHashes.has(lang)) {
        assert.equal(sbHash, sbHashes.get(lang), `Ch3 (${lang}) repeat build must stay deterministic`);
      } else {
        for (const [otherLang, otherHash] of sbHashes.entries()) {
          assert.notEqual(sbHash, otherHash, `Ch3 (${lang}) must not collide with cached ${otherLang}`);
        }
        sbHashes.set(lang, sbHash);
      }

      const ppExpr = cdp.buildPeriodicPickerExpression({ language: lang, periodicModelPicker: 'keyboard3d' }, { cachePath, dlcDir });
      assert.ok(ppExpr.includes('createKeyboard3DRenderer'), `Ch8 3D (${lang}) must compile full 3D`);
      const ppHash = (ppExpr.match(/const targetHash = "([^"]+)"/) || [])[1] || '';
      assert.ok(ppHash, `Ch8 3D (${lang}) must emit targetHash`);
      if (ppHashes.has(lang)) {
        assert.equal(ppHash, ppHashes.get(lang), `Ch8 3D (${lang}) repeat build must stay deterministic`);
      } else {
        for (const [otherLang, otherHash] of ppHashes.entries()) {
          assert.notEqual(ppHash, otherHash, `Ch8 3D (${lang}) must not collide with cached ${otherLang}`);
        }
        ppHashes.set(lang, ppHash);
      }
    }

    // 3) 端到端验证 runBroadcastConfigRefresh：3D 全量已投递状态下热切 language 必须拆旧全量、复位 periodicPickerFullDelivered 并重挂轻桩
    stubExpr = cdp.buildPeriodicPickerStubExpression({ periodicModelPicker: 'keyboard3d', language: 'zh-CN' }, { noDiskCache: true, dlcDir });
    stubHash = (stubExpr.match(/const targetHash = "([^"]+)"/) || [])[1] || 'stubhash';
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  const prevSig = computeSpecCfgSig(ppSpec, { periodicModelPicker: 'keyboard3d', language: 'zh-CN' }, stubHash);
  const nextCfg = { ...cdp.DEFAULT_CONFIG, periodicModelPicker: 'keyboard3d', language: 'ja', sidebarStudio: 'off', hostLocalization: 'off' };
  const evalCalls = [];
  const entry = {
    session: {
      closed: false,
      evaluate: async (expr) => {
        evalCalls.push(String(expr || ''));
        if (String(expr).includes('__agPrismConfigRefresh')) return { ok: true, refreshed: true };
        return { ok: true, status: 'stub', mode: 'keyboard3d', codeHash: stubHash };
      },
      send: async () => ({ identifier: 'script-1' }),
    },
    periodicPickerMounted: true,
    periodicPickerFullDelivered: true,
    periodicPickerScriptId: 'pp-script-1',
    lastPeriodicPickerSig: prevSig,
    lastPeriodicPickerScriptSig: prevSig,
    channelCircuits: new Map(),
  };
  const fakeCdp = {
    ...cdp,
    readConfig: () => nextCfg,
    buildConfigRefreshExpression: () => '(() => ({ ok: true, refreshed: true, __agPrismConfigRefresh: 1 }))()',
  };
  const exprMap = new Map([['periodicPicker', stubExpr]]);
  const orch = {
    _broadcastPending: false,
    _broadcastRunning: false,
    _broadcastWaiters: [],
    _configSeq: 2,
    injectExpr: '(() => ({ ok: true }))()',
    services: { omniServer: null, stopOmniServer: async () => {}, syncOptionalServices: async () => {} },
    sessionRegistry: {
      sessions: new Map([['t1', entry]]),
      runExclusive: async (_e, fn) => fn(),
    },
    swarmManager: {
      syncSwarmSessionsForConfig: async () => {},
      syncIsolatedHostI18n: async () => ({ ok: true }),
    },
    getCdp: () => fakeCdp,
    getRegisteredChannel: (id) => cdp.findChannel(id),
    isChannelEnabled: (spec) => spec.id === 'periodicPicker',
    hasChannelFile: (spec) => spec.id === 'periodicPicker',
    ensureOmniServer: async () => null,
    ensureSidebarService: async () => null,
    getChannelExpr: (id) => exprMap.get(id) || '',
    setChannelExpr: (id, v) => { exprMap.set(id, v); return v; },
    buildChannelExpr: (spec) => (spec.id === 'periodicPicker' ? stubExpr : ''),
    getChannelExprHash: (_spec, expr) => (String(expr).match(/const targetHash = "([^"]+)"/) || [])[1] || '',
    getChannelCfgSig: (spec, cfg, expr) => computeSpecCfgSig(spec, cfg, (String(expr).match(/const targetHash = "([^"]+)"/) || [])[1] || ''),
    getChannelCleanupExpression: (spec) => (spec.id === 'periodicPicker' ? cdp.PERIODIC_PICKER_REMOVE_EXPRESSION : ''),
    invokeRebuildBundle: () => {},
  };

  await runBroadcastConfigRefresh(orch);

  assert.equal(entry.periodicPickerFullDelivered, false, 'Hot-switching language in keyboard3d must reset periodicPickerFullDelivered');
  assert.equal(entry.lastPeriodicPickerSig, `keyboard3d:ja:${stubHash}`, 'lastPeriodicPickerSig must update to new language ja');
  const cleanupCallIdx = evalCalls.findIndex((s) => s.includes('__agPeriodicFullLoaded') && s.includes('__agPeriodicI18n9Loc') && s.includes("status: 'off'"));
  const stubReevalIdx = evalCalls.findIndex((s, i) => i > cleanupCallIdx && s.includes('__agPrismPeriodicStub'));
  assert.ok(cleanupCallIdx >= 0, 'Must evaluate Ch8 full cleanup expression before re-arming stub on 3D language hot-switch');
  assert.ok(stubReevalIdx > cleanupCallIdx, 'Must re-evaluate stub after cleaning up old-locale 3D full bundle');
});
