import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import {
  ALLOWED_SUGGESTER_ACTIONS,
  PromptSuggesterService,
  curateChatModelList,
  detectConversationLang,
  parseSingleSuggestion,
  parseSuggestions,
  sanitizeConversationTurns,
  sanitizeSuggesterConfig,
} from '../vendor/prompt-suggester/suggester-service.mjs';
import {
  PrismDaemon,
  SUGGESTER_BINDING,
  THOUGHT_BINDING,
} from '../sidecars/daemon/main.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const cdp = require(path.join(ROOT_DIR, 'cdp.js'));

const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;

// 轻量 FakeDOM 工厂：支持标签+属性、复合选择器、捕获/冒泡事件及可选 Observer/Listener 计数探针
function createFakeSuggesterDom(opts = {}) {
  const {
    lang = 'zh-CN',
    withMutationObserverSpy = false,
    withComposer = true,
  } = opts;

  class FakeElement {
    constructor(tagName, ownerDocument) {
      this.tagName = String(tagName || 'DIV').toUpperCase();
      this.nodeType = 1;
      this.ownerDocument = ownerDocument;
      this.parentNode = null;
      this.childNodes = [];
      this.attributes = new Map();
      this.listeners = new Map();
      this.className = '';
      this.id = '';
      this.hidden = false;
      this.isConnected = true;
      this._text = '';
      const styleMap = new Map();
      this.style = {
        display: '',
        visibility: '',
        opacity: '',
        setProperty: (k, v) => styleMap.set(k, String(v)),
        getPropertyValue: (k) => styleMap.get(k) || '',
        removeProperty: (k) => styleMap.delete(k),
      };
    }
    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }
    get firstChild() {
      return this.childNodes[0] || null;
    }
    get lastElementChild() {
      for (let i = this.childNodes.length - 1; i >= 0; i--) {
        if (this.childNodes[i].nodeType === 1) return this.childNodes[i];
      }
      return null;
    }
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 ? this.parentNode.childNodes[idx + 1] || null : null;
    }
    get textContent() {
      if (this.childNodes.length === 0) return this._text;
      return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
    }
    set textContent(v) {
      this.childNodes = [];
      this._text = String(v ?? '');
    }
    setAttribute(k, v) {
      const val = String(v);
      this.attributes.set(k, val);
      if (k === 'id') this.id = val;
      if (k === 'class') this.className = val;
    }
    getAttribute(k) {
      if (k === 'id' && this.id) return this.id;
      if (k === 'class' && this.className) return this.className;
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    hasAttribute(k) {
      return this.attributes.has(k);
    }
    removeAttribute(k) {
      this.attributes.delete(k);
      if (k === 'id') this.id = '';
      if (k === 'class') this.className = '';
    }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      child.isConnected = true;
      this.childNodes.push(child);
      return child;
    }
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
        child.isConnected = false;
      }
      return child;
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    matches(sel) {
      return sel.split(',').some((raw) => {
        const s = raw.trim();
        if (!s) return false;
        if (s.startsWith('#') && !s.includes(' ') && !s.includes('[')) return this.id === s.slice(1);
        if (s.startsWith('.') && !s.includes(' ') && !s.includes('[')) {
          return this.className.split(/\s+/).includes(s.slice(1));
        }
        const tagAttrEq = /^([a-zA-Z0-9_-]+)\[([^=\]]+)="([^"]*)"\]$/.exec(s);
        if (tagAttrEq) {
          return this.tagName === tagAttrEq[1].toUpperCase() && this.getAttribute(tagAttrEq[2]) === tagAttrEq[3];
        }
        const tagAttrHas = /^([a-zA-Z0-9_-]+)\[([^=\]]+)\]$/.exec(s);
        if (tagAttrHas) {
          return this.tagName === tagAttrHas[1].toUpperCase() && this.hasAttribute(tagAttrHas[2]);
        }
        const attrEq = /^\[([^=\]]+)="([^"]*)"\]$/.exec(s);
        if (attrEq) return this.getAttribute(attrEq[1]) === attrEq[2];
        const attrHas = /^\[([^=\]]+)\]$/.exec(s);
        if (attrHas) return this.hasAttribute(attrHas[1]);
        if (/^(?:\[[^=\]]+(?:="[^"]*")?\]){2,}$/.test(s)) {
          return [...s.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)].every((m) =>
            m[2] === undefined ? this.hasAttribute(m[1]) : this.getAttribute(m[1]) === m[2]
          );
        }
        const attrPrefixAndEq = /^\[([a-zA-Z0-9_-]+)\^="([^"]*)"\]\[([^=\]]+)="([^"]*)"\]$/.exec(s);
        if (attrPrefixAndEq) {
          const v = this.getAttribute(attrPrefixAndEq[1]) || '';
          return v.startsWith(attrPrefixAndEq[2]) && this.getAttribute(attrPrefixAndEq[3]) === attrPrefixAndEq[4];
        }
        const compoundCls = /^\.([\w-]+)\s+\.([\w-]+)$/.exec(s);
        if (compoundCls) {
          return (
            this.className.split(/\s+/).includes(compoundCls[2]) &&
            Boolean(this.parentElement?.closest(`.${compoundCls[1]}`))
          );
        }
        const compound = /^\.([\w-]+)\s+\[([^=\]]+)="([^"]*)"\]$/.exec(s);
        if (compound) {
          return (
            this.getAttribute(compound[2]) === compound[3] &&
            Boolean(this.closest(`.${compound[1]}`))
          );
        }
        return this.tagName === s.toUpperCase();
      });
    }
    closest(sel) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const visit = (n) => {
        for (const c of n.childNodes) {
          if (c.nodeType === 1) {
            if (c.matches(sel)) out.push(c);
            visit(c);
          }
        }
      };
      visit(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    addEventListener(type, fn, optsArg) {
      const cap = Boolean(typeof optsArg === 'object' ? optsArg?.capture : optsArg);
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push({ fn, cap });
    }
    removeEventListener(type, fn, optsArg) {
      const cap = Boolean(typeof optsArg === 'object' ? optsArg?.capture : optsArg);
      const arr = this.listeners.get(type);
      if (!arr) return;
      this.listeners.set(
        type,
        arr.filter((x) => !(x.fn === fn && x.cap === cap))
      );
    }
    dispatchEvent(ev) {
      ev.target = ev.target || this;
      const chain = [];
      let cur = this;
      while (cur) {
        chain.unshift(cur);
        cur = cur.parentNode || (cur !== this.ownerDocument ? this.ownerDocument : null);
      }
      for (const node of chain) {
        const list = node.listeners?.get(ev.type) || [];
        for (const item of [...list]) {
          if (item.cap) {
            item.fn(ev);
            if (ev._immediateStopped) return !ev.defaultPrevented;
          }
        }
        if (ev._stopped) return !ev.defaultPrevented;
      }
      for (let i = chain.length - 1; i >= 0; i--) {
        const list = chain[i].listeners?.get(ev.type) || [];
        for (const item of [...list]) {
          if (!item.cap) {
            item.fn(ev);
            if (ev._immediateStopped) return !ev.defaultPrevented;
          }
        }
        if (ev._stopped) return !ev.defaultPrevented;
      }
      return !ev.defaultPrevented;
    }
    focus() {
      this.ownerDocument.activeElement = this;
    }
  }

  let execCommandCount = 0;
  let lexicalDispatchCount = 0;
  let insertedBuffer = '';
  let lexicalEl = null;

  const docListenerStats = {
    captureAdded: 0,
    captureRemoved: 0,
    get activeCaptureCount() {
      let n = 0;
      for (const arr of fakeDoc.listeners.values()) {
        for (const item of arr) {
          if (item.cap) n += 1;
        }
      }
      return n;
    },
  };

  const fakeDoc = {
    nodeType: 9,
    readyState: 'complete',
    listeners: new Map(),
    activeElement: null,
    execCommand(cmd, _ui, val) {
      if (cmd === 'insertText' && lexicalEl) {
        execCommandCount += 1;
        Promise.resolve().then(() => {
          insertedBuffer += val;
          lexicalEl.__lexicalTextContent = insertedBuffer;
          lexicalEl.textContent = insertedBuffer;
        });
        return true;
      }
      return false;
    },
    createElement(tag) {
      return new FakeElement(tag, fakeDoc);
    },
    createElementNS(_ns, tag) {
      return new FakeElement(tag, fakeDoc);
    },
    createTextNode(v) {
      return { nodeType: 3, nodeValue: String(v) };
    },
    addEventListener(type, fn, optsArg) {
      const cap = Boolean(typeof optsArg === 'object' ? optsArg?.capture : optsArg);
      if (cap) docListenerStats.captureAdded += 1;
      return FakeElement.prototype.addEventListener.call(this, type, fn, optsArg);
    },
    removeEventListener(type, fn, optsArg) {
      const cap = Boolean(typeof optsArg === 'object' ? optsArg?.capture : optsArg);
      if (cap) docListenerStats.captureRemoved += 1;
      return FakeElement.prototype.removeEventListener.call(this, type, fn, optsArg);
    },
    getElementById(id) {
      if (fakeDoc.documentElement.id === id) return fakeDoc.documentElement;
      return fakeDoc.documentElement.querySelector(`#${id}`);
    },
    querySelector(sel) {
      if (fakeDoc.documentElement.matches(sel)) return fakeDoc.documentElement;
      return fakeDoc.documentElement.querySelector(sel);
    },
    querySelectorAll(sel) {
      const out = [];
      if (fakeDoc.documentElement.matches(sel)) out.push(fakeDoc.documentElement);
      return out.concat(fakeDoc.documentElement.querySelectorAll(sel));
    },
  };

  fakeDoc.documentElement = new FakeElement('html', fakeDoc);
  if (lang) fakeDoc.documentElement.setAttribute('data-ag-cs-lang', lang);
  fakeDoc.head = new FakeElement('head', fakeDoc);
  fakeDoc.body = new FakeElement('body', fakeDoc);
  fakeDoc.documentElement.appendChild(fakeDoc.head);
  fakeDoc.documentElement.appendChild(fakeDoc.body);

  let convView = null;
  let composer = null;
  let caretHost = null;
  let footer = null;
  let sgSlot = null;

  if (withComposer) {
    convView = fakeDoc.createElement('div');
    convView.setAttribute('data-testid', 'conversation-view');
    convView.setAttribute('data-cascade-id', 'cascade-a');
    const uMsg = fakeDoc.createElement('div');
    uMsg.setAttribute('data-testid', 'user-message-content');
    uMsg.appendChild(fakeDoc.createTextNode('验证4060迁移效果'));
    convView.appendChild(uMsg);
    fakeDoc.body.appendChild(convView);

    composer = fakeDoc.createElement('div');
    composer.className = 'surface-composer';
    caretHost = fakeDoc.createElement('div');
    caretHost.setAttribute('data-ag-cs-caret-host', '1');
    lexicalEl = fakeDoc.createElement('div');
    lexicalEl.setAttribute('contenteditable', 'true');
    lexicalEl.setAttribute('data-lexical-editor', 'true');
    lexicalEl.__lexicalTextContent = '';
    const ctrlCmd = { type: 'CONTROLLED_TEXT_INSERTION_COMMAND' };
    lexicalEl.__lexicalEditor = {
      _commands: new Map([[ctrlCmd, true]]),
      focus() {
        lexicalEl.focus();
      },
      dispatchCommand(cmd, payload) {
        if (cmd === ctrlCmd) {
          lexicalDispatchCount += 1;
          Promise.resolve().then(() => {
            insertedBuffer += payload;
            lexicalEl.__lexicalTextContent = insertedBuffer;
            lexicalEl.textContent = insertedBuffer;
          });
          return true;
        }
        return false;
      },
    };
    const placeholder = fakeDoc.createElement('p');
    placeholder.setAttribute('data-ag-cs-placeholder', '描述任务或提出问题');
    caretHost.appendChild(lexicalEl);
    caretHost.appendChild(placeholder);

    footer = fakeDoc.createElement('div');
    footer.className = 'agy-composer-footer';
    composer.appendChild(caretHost);
    composer.appendChild(footer);
    fakeDoc.body.appendChild(composer);
  }

  sgSlot = fakeDoc.createElement('div');
  sgSlot.setAttribute('data-testid', 'prism-suggester-slot');
  sgSlot.hidden = true;
  sgSlot.style.display = 'none';
  fakeDoc.body.appendChild(sgSlot);

  const observerStats = {
    created: 0,
    observed: 0,
    disconnected: 0,
    active: 0,
  };

  class FakeMutationObserver {
    constructor(cb) {
      this._cb = cb;
      this._observing = false;
      observerStats.created += 1;
    }
    observe() {
      if (!this._observing) {
        this._observing = true;
        observerStats.observed += 1;
        observerStats.active += 1;
      }
    }
    disconnect() {
      if (this._observing) {
        this._observing = false;
        observerStats.disconnected += 1;
        observerStats.active = Math.max(0, observerStats.active - 1);
      }
    }
  }

  class FakeEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
      this.defaultPrevented = false;
    }
    preventDefault() {
      this.defaultPrevented = true;
    }
    stopPropagation() {
      this._stopped = true;
    }
    stopImmediatePropagation() {
      this._immediateStopped = true;
      this._stopped = true;
    }
  }

  let fakeNow = 1_000_000;
  const fakeWin = {
    document: fakeDoc,
    Date: { now: () => fakeNow },
    location: { href: 'vscode-file://vscode-app/workbench.html' },
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Event: FakeEvent,
    ...(withMutationObserverSpy ? { MutationObserver: FakeMutationObserver } : {}),
  };
  fakeWin.window = fakeWin;
  fakeWin.self = fakeWin;
  fakeWin.top = fakeWin;
  fakeDoc.defaultView = fakeWin;

  return {
    FakeElement,
    fakeDoc,
    fakeWin,
    convView,
    composer,
    caretHost,
    lexicalEl,
    footer,
    sgSlot,
    observerStats,
    docListenerStats,
    getNow: () => fakeNow,
    advanceNow: (ms) => {
      fakeNow += ms;
    },
    getCounts: () => ({ execCommandCount, lexicalDispatchCount, insertedBuffer }),
    resetInserted: () => {
      insertedBuffer = '';
      if (lexicalEl) {
        lexicalEl.__lexicalTextContent = '';
        lexicalEl.__lexicalTextContent = '';
  lexicalEl.textContent = '';
      }
    },
  };
}

test('Channel 1 stays strictly < 550,000 B and Channel 11 suggester sources obey 0 innerHTML, 0 :has(), pure ASCII CSS, and 0 brand name-dropping', () => {
  const ch1 = cdp.buildInjectExpression();
  const ch1Bytes = Buffer.byteLength(ch1, 'utf8');
  assert.ok(ch1Bytes < 550000, `Expected Channel 1 < 550,000 B, got ${ch1Bytes} B`);

  const ch11 = cdp.buildSuggesterExpression();
  assert.ok(ch11.length > 1000, 'Expected non-empty Channel 11 expression');
  new vm.Script(ch11);
  new vm.Script(cdp.SUGGESTER_REMOVE_EXPRESSION);

  for (const rel of [
    'vendor/prompt-suggester/suggester-client.js',
    'vendor/prompt-suggester/suggester-service.mjs',
  ]) {
    const src = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    const codeOnly = src.replace(/\/\/.*$/gm, '');
    assert.equal(/\binnerHTML\b/.test(codeOnly), false, `${rel} must not use innerHTML`);
    assert.equal(/:has\s*\(/.test(codeOnly), false, `${rel} must not use :has() selectors`);
    assert.equal(/t3\s*code/i.test(src), false, `${rel} must not expose third-party product names`);
    assert.equal(/Channel\s+8/i.test(src), false, `${rel} must use Channel 11 instead of legacy Channel 8`);
  }

  const clientSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'vendor', 'prompt-suggester', 'suggester-client.js'),
    'utf8'
  );
  const cssBlockMatch = clientSrc.match(/const FOLLOWUP_CSS = \[([\s\S]*?)\]\.join/);
  assert.ok(cssBlockMatch, 'Expected FOLLOWUP_CSS block');
  assert.equal(/[^\x00-\x7F]/.test(cssBlockMatch[1]), false, 'FOLLOWUP_CSS must be pure ASCII');
  assert.equal(/:has\(/.test(cssBlockMatch[1]), false, 'FOLLOWUP_CSS must contain zero :has() selectors');

  // 确认 daemon SUGGESTER_ALLOWED_ACTIONS 与 ALLOWED_SUGGESTER_ACTIONS 1:1 对齐
  const daemonSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'daemon', 'constants.mjs'), 'utf8');
  const allowMatch = daemonSrc.match(/const SUGGESTER_ALLOWED_ACTIONS = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(allowMatch, 'Expected SUGGESTER_ALLOWED_ACTIONS in src/daemon/constants.mjs');
  const daemonActions = Array.from(allowMatch[1].matchAll(/'([^']+)'/g), (m) => m[1]).sort();
  assert.deepEqual(daemonActions, Array.from(ALLOWED_SUGGESTER_ACTIONS).sort());

  // 确认 Wave 0b settings-panel.js 为轻量 Dock 桥接且 Channel 11 suggester 已摘除废弃 suggester-settings-ui.js
  const panelSrc = fs.readFileSync(path.join(ROOT_DIR, 'settings-panel.js'), 'utf8');
  assert.ok(Buffer.byteLength(panelSrc, 'utf8') <= 8192, 'Wave 0b settings-panel.js must remain lightweight bridge');
  assert.ok(fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'prism-dock', 'dock-tab-ai.js'), 'utf8').includes('suggester'));
  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'vendor', 'prompt-suggester', 'suggester-settings-ui.js')), false, 'Deprecated Ch9 suggester-settings-ui.js must be removed');
  const ch11Src = fs.readFileSync(path.join(ROOT_DIR, 'src', 'channels', 'builders-addons.cjs'), 'utf8');
  assert.equal(ch11Src.includes('suggester-settings-ui.js'), false, 'Channel 11 builder must no longer bundle suggester-settings-ui.js');
});

test('Fail-Closed: sanitizeSuggesterConfig({}) and empty/corrupt disk config strictly default to enabled: false', async () => {
  assert.equal(sanitizeSuggesterConfig({}).enabled, false, 'Empty object must default to enabled: false');
  assert.equal(sanitizeSuggesterConfig(null).enabled, false, 'Null input must default to enabled: false');
  assert.equal(
    sanitizeSuggesterConfig({ ttlMinutes: 20, activeProfileId: 'p1' }).enabled,
    false,
    'Config omitting enabled must NEVER fail-open to enabled: true'
  );
  assert.equal(sanitizeSuggesterConfig({ enabled: true }).enabled, true);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-sg-failclosed-'));
  try {
    const cfgPath = path.join(tmpDir, 'obsidian-prism-suggester.json');
    let upstreamCalls = 0;
    const mockTr = {
      loadStore: () => ({ activeProfileId: 'p1', profiles: [{ id: 'p1', name: 'P1', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: 'sk-test1234567890' }] }),
      _resolveEffectiveCredentials: () => ({ baseUrl: 'https://api.openai.com/v1', baseUrlError: '', apiKey: 'sk-test1234567890', model: 'gpt-4o-mini' }),
      async _request() {
        upstreamCalls += 1;
        return { ok: true, status: 200, async text() { return '{}'; } };
      },
    };

    // 空 JSON 对象落盘
    fs.writeFileSync(cfgPath, '{}', 'utf8');
    const svc1 = new PromptSuggesterService({ configDir: tmpDir, translatorService: mockTr });
    assert.equal(svc1.loadConfig().enabled, false);
    const r1 = await svc1.handleAction('suggest', { turns: [{ role: 'assistant', text: 'Done.' }], lang: 'en' });
    assert.equal(r1.ok, false);
    assert.equal(r1.reason, 'disabled');
    assert.equal(upstreamCalls, 0);

    // 损坏 JSON 落盘
    fs.writeFileSync(cfgPath, '{corrupted json', 'utf8');
    const svc2 = new PromptSuggesterService({ configDir: tmpDir, translatorService: mockTr });
    assert.equal(svc2.loadConfig().enabled, false);
    const r2 = await svc2.handleAction('suggest', { turns: [{ role: 'assistant', text: 'Done.' }], lang: 'en' });
    assert.equal(r2.ok, false);
    assert.equal(r2.reason, 'disabled');
    assert.equal(upstreamCalls, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('PromptSuggesterService shares profiles bidirectionally while keeping independent activeProfileId, supports fetch-models, and redacts secrets across all profiles', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-sg-svc-'));
  try {
    // 1) Beta 默认严格关闭（enabled: false -> 0 意外 API 请求）
    const unconfSvc = new PromptSuggesterService({
      configDir: tmpDir,
      translatorService: {
        loadStore: () => ({ activeProfileId: 'empty', profiles: [{ id: 'empty', name: 'Default' }] }),
        _resolveEffectiveCredentials: () => ({
          baseUrl: 'https://api.openai.com/v1',
          baseUrlError: '',
          apiKey: '',
          model: '',
        }),
      },
    });
    assert.equal(unconfSvc.loadConfig().enabled, false, 'Beta feature must default to enabled: false');
    const disabledByDefaultRes = await unconfSvc.handleAction('suggest', {
      turns: [{ role: 'assistant', text: '需要继续吗？' }],
      lang: 'zh-CN',
    });
    assert.equal(disabledByDefaultRes.ok, false);
    assert.equal(disabledByDefaultRes.reason, 'disabled');

    // 1b) 开启但未配置密钥 -> 返回 ai-not-configured
    unconfSvc.saveConfig({ enabled: true });
    const unconfRes = await unconfSvc.handleAction('suggest', {
      turns: [{ role: 'assistant', text: '需要继续吗？' }],
      lang: 'zh-CN',
    });
    assert.equal(unconfRes.ok, false);
    assert.equal(unconfRes.reason, 'ai-not-configured');
    assert.equal(unconfRes.suggestion, undefined);

    // 2) 共享凭据池：多渠道联合脱敏 + 模型 ID 独立保存
    let upstreamCalls = 0;
    let lastBody = null;
    const sharedStore = {
      activeProfileId: 'p1',
      profiles: [
        {
          id: 'p1',
          name: 'Gemini AI Studio',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
          model: 'gemini-flash-lite-latest',
          apiKey: 'AIzaSySecretTestKey1234567890',
        },
        {
          id: 'p2',
          name: 'Custom Relay',
          baseUrl: 'https://relay.example.com/v1',
          model: 'custom-fast',
          apiKey: 'custom-nonstandard-token-987654321',
        },
      ],
    };

    const mockTranslator = {
      loadStore: () => sharedStore,
      getSanitizedConfig: () => ({
        ok: true,
        activeProfileId: sharedStore.activeProfileId,
        profiles: sharedStore.profiles.map((p) => ({
          id: p.id,
          name: p.name,
          baseUrl: p.baseUrl,
          model: p.model,
          hasApiKey: Boolean(p.apiKey),
          maskedKey: p.apiKey ? '••••' : '',
        })),
      }),
      saveConfig(input = {}) {
        const prevMap = new Map(sharedStore.profiles.map((p) => [p.id, p]));
        sharedStore.activeProfileId = input.activeProfileId || sharedStore.activeProfileId;
        sharedStore.profiles = input.profiles.map((p) => ({
          id: p.id,
          name: p.name,
          baseUrl: p.baseUrl,
          model: p.model,
          apiKey: p.apiKey || (p.keepExistingKey ? prevMap.get(p.id)?.apiKey || '' : ''),
        }));
        return { ok: true };
      },
      async fetchModels() {
        return { ok: true, count: 2, latencyMs: 12, models: ['gemini-3-flash-preview', 'gemini-flash-lite-latest'] };
      },
      _resolveEffectiveCredentials(input = {}) {
        const target = sharedStore.profiles.find((p) => p.id === (input.profileId || sharedStore.activeProfileId));
        if (target) {
          return {
            baseUrl: target.baseUrl,
            baseUrlError: '',
            apiKey: target.apiKey,
            model: input.model || target.model,
          };
        }
        return { baseUrl: 'https://api.openai.com/v1', baseUrlError: '', apiKey: '', model: '' };
      },
      async _request(_url, init) {
        upstreamCalls += 1;
        lastBody = JSON.parse(init.body);
        return {
          ok: true,
          status: 200,
          async text() {
            return JSON.stringify({
              choices: [
                {
                  message: {
                    content: '本地4060的实验跑完了，帮我看一下结果，这个方向还值得继续做吗？',
                  },
                },
              ],
            });
          },
        };
      },
    };

    const svc = new PromptSuggesterService({
      configDir: tmpDir,
      translatorService: mockTranslator,
    });

    const saveRes = await svc.handleAction('save-config', {
      enabled: true,
      activeProfileId: 'p1',
      profiles: [
        {
          id: 'p1',
          name: 'Gemini AI Studio',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
          model: 'gemini-3-flash-preview',
          apiKey: '',
          keepExistingKey: true,
        },
        {
          id: 'p2',
          name: 'Custom Relay',
          baseUrl: 'https://relay.example.com/v1',
          model: 'custom-fast',
          apiKey: '',
          keepExistingKey: true,
        },
      ],
    });
    assert.equal(saveRes.ok, true);
    assert.equal(
      sharedStore.profiles[0].model,
      'gemini-flash-lite-latest',
      'Modifying model in Suggester MUST NOT overwrite Thought Translator model on the same provider!'
    );
    assert.equal(saveRes.profiles[0].model, 'gemini-3-flash-preview');
    assert.equal(saveRes.backend.model, 'gemini-3-flash-preview');

    const modelsRes = await svc.handleAction('fetch-models', { profileId: 'p1' });
    assert.equal(modelsRes.ok, true);
    assert.deepEqual(modelsRes.models, ['gemini-3-flash-preview', 'gemini-flash-lite-latest']);

    const turns = [
      {
        role: 'user',
        text: '帮我接入 key AIzaSySecretTestKey1234567890、sk-abcdef1234567890 与 custom-nonstandard-token-987654321',
      },
      { role: 'assistant', text: '跑完后，把同轮 L4/4060 对照表和两条时间线发给我就够了。' },
    ];

    const res1 = await svc.handleAction('suggest', { turns, lang: 'zh-CN' });
    assert.equal(res1.ok, true);
    assert.equal(res1.engine, 'ai');
    assert.equal(res1.profileName, 'Gemini AI Studio');
    assert.equal(res1.suggestion, '本地4060的实验跑完了，帮我看一下结果，这个方向还值得继续做吗？');
    assert.deepEqual(res1.suggestions, [res1.suggestion]);
    assert.equal(upstreamCalls, 1);

    assert.equal(lastBody.model, 'gemini-3-flash-preview');
    assert.equal(lastBody.reasoning_effort, 'low');
    assert.equal(lastBody.messages.length, 2);
    assert.equal(lastBody.messages[0].role, 'system');
    assert.equal(lastBody.messages[1].role, 'user');
    assert.match(lastBody.messages[1].content, /<conversation_transcript>/);

    const sentUserContent = JSON.stringify(lastBody.messages);
    assert.equal(sentUserContent.includes('AIzaSySecretTestKey1234567890'), false);
    assert.equal(sentUserContent.includes('sk-abcdef1234567890'), false);
    assert.equal(
      sentUserContent.includes('custom-nonstandard-token-987654321'),
      false,
      'All saved profile apiKeys (even non-active profiles) must be redacted from turns'
    );
    assert.ok(sentUserContent.includes('***REDACTED***'));

    const res2 = await svc.handleAction('suggest', { turns, lang: 'zh-CN' });
    assert.equal(res2.ok, true);
    assert.equal(res2.cached, true);
    assert.equal(upstreamCalls, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('parseSingleSuggestion cleans output and detectConversationLang supports 8 languages without yue', () => {
  assert.equal(
    parseSingleSuggestion('太厉害了！帮我跑一下单元测试看看'),
    '帮我跑一下单元测试看看'
  );
  assert.equal(
    parseSingleSuggestion('Awesome! Run the test suite next\nSecond unwanted line'),
    'Run the test suite next'
  );
  assert.equal(parseSingleSuggestion('[实验数据或运行结果]'), '');
  assert.equal(
    parseSingleSuggestion('我去设置里看下现在Beta内容里的配置是不是清爽多了。'),
    '',
    'Self-action monologue MUST be rejected — suggestions must be prompts for the AI'
  );
  assert.equal(
    detectConversationLang([{ role: 'user', text: '你认为哪种模型提供方案好' }], 'zh-CN'),
    'zh-CN',
    'Simplified Chinese containing 方案 must NEVER be misclassified as zh-TW'
  );
  assert.equal(
    detectConversationLang([{ role: 'user', text: '請幫我檢查這個設定與驗證結果' }], 'zh-CN'),
    'zh-TW'
  );
  assert.equal(detectConversationLang([{ role: 'user', text: 'テストを実行してください' }]), 'ja');
  assert.equal(detectConversationLang([{ role: 'user', text: '단위 테스트를 실행해 주세요' }]), 'ko');
  assert.equal(
    detectConversationLang([{ role: 'user', text: 'Ejecuta las pruebas unitarias ahora' }], 'es'),
    'es',
    'Spanish fallback must NOT be overwritten to en by latinWords >= 2'
  );
  assert.equal(
    detectConversationLang([{ role: 'user', text: 'Lance les tests unitaires maintenant' }], 'fr'),
    'fr',
    'French fallback must NOT be overwritten to en by latinWords >= 2'
  );
  assert.equal(
    detectConversationLang([{ role: 'user', text: 'Fuehre bitte die Tests aus' }], 'de'),
    'de',
    'German fallback must NOT be overwritten to en by latinWords >= 2'
  );
  assert.equal(
    detectConversationLang([{ role: 'user', text: 'Vui lòng sửa lỗi tệp này và chạy kiểm thử đơn vị' }], 'en'),
    'vi'
  );
  assert.equal(
    detectConversationLang([{ role: 'user', text: 'Por favor corrija este arquivo e execute os testes' }], 'en'),
    'pt-BR'
  );
  assert.notEqual(
    detectConversationLang([{ role: 'user', text: '咁樣做唔好意思啊喺邊度' }], 'yue'),
    'yue',
    'Legacy yue must NEVER be returned'
  );
  assert.equal(sanitizeConversationTurns([{ role: 'user', text: 'hello' }]).length, 1);

  const curated = curateChatModelList([
    'antigravity-preview-latest',
    'aqa',
    'deep-research-preview-04-2026',
    'gemini-2.5-computer-use-preview-10-2025',
    'gemini-2.5-pro',
    'gemini-2.5-flash-image',
    'gemini-2.5-flash-native-audio-latest',
    'gemini-2.5-flash-preview-tts',
    'gemini-3-flash-preview',
    'gemini-embedding-001',
    'lyria-3.5',
    'genie-4',
    'whisper-1',
    'dall-e-3',
  ]);
  assert.deepEqual(
    curated,
    ['gemini-3-flash-preview', 'gemini-2.5-pro'],
    'Non-chat models must be filtered out and fast models ranked first'
  );
  assert.deepEqual(
    curateChatModelList(['custom-local-embedding-only']),
    ['custom-local-embedding-only'],
    'Safety fallback: never return empty list when a custom endpoint only has non-standard names'
  );
});

test('Auto-only Follow-up Cards UI: zero sparkle/ghost overlay, mounts cards after reply, zero Tab hijack, and single insertion on click', async () => {
  const dom = createFakeSuggesterDom({ lang: 'zh-CN' });
  const { fakeDoc, fakeWin, convView, lexicalEl, caretHost, footer, sgSlot } = dom;

  const returnFocusCalls = [];
  fakeWin.__agPrismStrictInputFocus = {
    allowReturnFocus(targetDoc, targetEl, ttlMs) {
      returnFocusCalls.push({ sameDoc: targetDoc === fakeDoc, sameEditor: targetEl === lexicalEl, ttlMs });
    },
  };

  // 植入旧版 ✨ 按钮与旧版幽灵层，验证启动时自动清除
  const legacySparkle = fakeDoc.createElement('button');
  legacySparkle.setAttribute('data-testid', 'prism-suggest-trigger');
  footer.appendChild(legacySparkle);
  const legacyGhost = fakeDoc.createElement('div');
  legacyGhost.setAttribute('data-testid', 'prism-ghost-overlay');
  caretHost.appendChild(legacyGhost);

  let suggestRpcCount = 0;
  const EXPECTED = '本地4060的实验跑完了，帮我看一下结果，这个方向还值得继续做吗？';
  const EXPECTED_2 = '把边界用例和门禁测试再跑一遍';
  const EXPECTED_3 = '检查浅色主题下的对比度';
  const storedCfg = { enabled: true, ttlMinutes: 15 };
  fakeWin.__agPrismSuggestCall = (rawPayload) => {
    const msg = JSON.parse(rawPayload);
    setTimeout(() => {
      if (msg.action === 'get-config') {
        fakeWin.__agPrismSuggesterResolve(msg.id, {
          ok: true,
          config: storedCfg,
          backend: { aiReady: true, profileName: 'Gemini AI Studio', model: 'gemini-3-flash-preview' },
        });
      } else if (msg.action === 'suggest') {
        suggestRpcCount += 1;
        fakeWin.__agPrismSuggesterResolve(msg.id, {
          ok: true,
          engine: 'ai',
          suggestions: [EXPECTED, EXPECTED_2, EXPECTED_3],
          suggestion: EXPECTED,
        });
      } else {
        fakeWin.__agPrismSuggesterResolve(msg.id, { ok: true });
      }
    }, 5);
  };

  const ctx = vm.createContext(fakeWin);
  const evalRes = vm.runInContext(cdp.buildSuggesterExpression(), ctx);
  assert.equal(evalRes.ok, true);
  await new Promise((r) => setTimeout(r, 20));

  // 1) 零 ✨ 按钮与零旧幽灵层（旧 Ch9 suggester-settings-ui 卡片已下线，配置统一归 Prism Dock AI Tab）
  assert.equal(fakeDoc.querySelector('[data-testid="prism-suggest-trigger"]'), null);
  assert.equal(fakeDoc.querySelector('[data-testid="prism-ghost-overlay"]'), null);
  assert.equal(suggestRpcCount, 0, 'Must NOT fire on static history load');

  // 2) 模拟主对话运行中 -> 完成状态切换
  const cancelBtn = fakeDoc.createElement('button');
  cancelBtn.setAttribute('data-testid', 'input-cancel-button');
  footer.appendChild(cancelBtn);
  fakeWin.__agPrismSuggester.checkAgentStateTransition();

  const aMsg = fakeDoc.createElement('div');
  aMsg.setAttribute('data-testid', 'planner-response-text');
  aMsg.appendChild(fakeDoc.createTextNode('跑完基准测试后把对照表发给我就够了，顺便核对延迟数据。'));
  convView.appendChild(aMsg);
  cancelBtn.remove();
  fakeWin.__agPrismSuggester.checkAgentStateTransition();

  await new Promise((r) => setTimeout(r, 820));
  assert.equal(suggestRpcCount, 1, 'Must fire suggest RPC once after turn completion');

  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(suggestRpcCount, 1, 'Must NEVER fire twice for the same completed reply');

  const cardsWrap = fakeDoc.querySelector('[data-testid="prism-followup-cards"]');
  assert.ok(cardsWrap, 'Follow-up cards container must mount after completion');
  assert.equal(cardsWrap.parentNode, convView, 'Fallback anchor must mount inside conversation-view');
  assert.equal(fakeDoc.querySelector('[data-testid="prism-ghost-overlay"]'), null, 'Must never mount ghost overlay');
  const cardBtns = cardsWrap.querySelectorAll('[data-testid="prism-followup-card"]');
  assert.equal(cardBtns.length, 3, 'Must render 3 follow-up cards');
  assert.equal(cardBtns[0].childNodes[0].textContent, EXPECTED);
  assert.equal(cardBtns[1].childNodes[0].textContent, EXPECTED_2);
  assert.equal(cardBtns[2].childNodes[0].textContent, EXPECTED_3);
  assert.equal(cardBtns[0].querySelectorAll('svg').length, 1, 'Each card must include return-arrow SVG');

  // 2b) 切换到历史空闲会话 cascade-b -> 立即隐藏且不发 RPC
  convView.setAttribute('data-cascade-id', 'cascade-b');
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  assert.equal(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'), null);
  await new Promise((r) => setTimeout(r, 820));
  assert.equal(suggestRpcCount, 1);

  // 2c) 从运行中会话 cascade-c 切回空闲会话 cascade-b -> 绝不误触发
  convView.setAttribute('data-cascade-id', 'cascade-c');
  footer.appendChild(cancelBtn);
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  convView.setAttribute('data-cascade-id', 'cascade-b');
  cancelBtn.remove();
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  await new Promise((r) => setTimeout(r, 820));
  assert.equal(suggestRpcCount, 1);

  // 2d) /btw 侧栏问答结束 -> 绝不误触发主对话追问卡
  const sidePanel = fakeDoc.createElement('div');
  sidePanel.setAttribute('data-testid', 'side-question-panel');
  const sideCancel = fakeDoc.createElement('button');
  sideCancel.setAttribute('data-testid', 'input-cancel-button');
  sidePanel.appendChild(sideCancel);
  fakeDoc.body.appendChild(sidePanel);
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  sideCancel.remove();
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  await new Promise((r) => setTimeout(r, 820));
  assert.equal(suggestRpcCount, 1);

  // 2e) 切回 cascade-a -> 0 额外 RPC 即时恢复内存追问卡
  convView.setAttribute('data-cascade-id', 'cascade-a');
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  assert.equal(suggestRpcCount, 1);
  const restoredWrap = fakeDoc.querySelector('[data-testid="prism-followup-cards"]');
  assert.ok(restoredWrap);
  const restoredBtns = restoredWrap.querySelectorAll('[data-testid="prism-followup-card"]');
  assert.equal(restoredBtns.length, 3);

  // 3) 焦点在主输入框按 Tab -> 绝不拦截 Tab 也不插入文本；点击第 2 张卡片 -> 单次 Lexical 上屏并授权回焦
  lexicalEl.focus();
  const tabEv = new fakeWin.Event('keydown', { bubbles: true });
  tabEv.key = 'Tab';
  lexicalEl.dispatchEvent(tabEv);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(tabEv.defaultPrevented, false, 'Tab must NEVER be hijacked by follow-up cards');
  assert.equal(dom.getCounts().lexicalDispatchCount, 0);
  assert.ok(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'));

  restoredBtns[1].dispatchEvent(new fakeWin.Event('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(dom.getCounts().lexicalDispatchCount, 1, 'Must dispatch Lexical insertion command exactly once');
  assert.equal(dom.getCounts().execCommandCount, 0, 'Must NOT also call execCommand when Lexical handled insertion');
  assert.equal(dom.getCounts().insertedBuffer, EXPECTED_2, 'Clicked card text must insert cleanly');
  assert.deepEqual(returnFocusCalls, [{ sameDoc: true, sameEditor: true, ttlMs: 250 }]);
  assert.equal(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'), null);

  // 3b) 卡片点击后该轮标记已关闭；清空输入也不会重复弹窗
  dom.advanceNow(200);
  dom.resetInserted();
  lexicalEl.dispatchEvent(new fakeWin.Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(suggestRpcCount, 1);
  assert.equal(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'), null);

  // 4) 后台任务完成 + TTL 过期 + 延迟 hydration
  dom.resetInserted();
  const rowFresh = fakeDoc.createElement('div');
  rowFresh.setAttribute('data-testid', 'conversation-row-sidebar');
  rowFresh.setAttribute('data-cascade-id', 'cascade-bg-fresh');
  rowFresh.setAttribute('data-ag-cs-row-running', '1');

  const rowStale = fakeDoc.createElement('div');
  rowStale.setAttribute('data-testid', 'conversation-row-sidebar');
  rowStale.setAttribute('data-cascade-id', 'cascade-bg-stale');
  rowStale.setAttribute('data-ag-cs-row-running', '1');

  fakeDoc.body.appendChild(rowFresh);
  fakeDoc.body.appendChild(rowStale);
  fakeWin.__agPrismSuggester.checkAgentStateTransition();

  rowFresh.removeAttribute('data-ag-cs-row-running');
  rowStale.removeAttribute('data-ag-cs-row-running');
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  assert.equal(suggestRpcCount, 1);

  dom.advanceNow(3 * 60 * 1000);
  convView.setAttribute('data-cascade-id', 'cascade-bg-fresh');
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  await new Promise((r) => setTimeout(r, 420));
  assert.equal(suggestRpcCount, 2);
  assert.ok(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'));

  dom.advanceNow(20 * 60 * 1000);
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  assert.equal(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'), null);

  convView.setAttribute('data-cascade-id', 'cascade-bg-stale');
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  await new Promise((r) => setTimeout(r, 420));
  assert.equal(suggestRpcCount, 2);
  assert.equal(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'), null);

  const rowHydrate = fakeDoc.createElement('div');
  rowHydrate.setAttribute('data-testid', 'conversation-row-sidebar');
  rowHydrate.setAttribute('data-cascade-id', 'cascade-bg-hydrate');
  const sbSpinner = fakeDoc.createElement('div');
  sbSpinner.setAttribute('data-testid', 'status-loading-spinner');
  rowHydrate.appendChild(sbSpinner);
  fakeDoc.body.appendChild(rowHydrate);
  fakeWin.__agPrismSuggester.checkAgentStateTransition();

  sbSpinner.remove();
  fakeWin.__agPrismSuggester.checkAgentStateTransition();

  const savedAgentNode = convView.querySelector('[data-testid="planner-response-text"]');
  if (savedAgentNode) savedAgentNode.remove();
  convView.setAttribute('data-cascade-id', 'cascade-bg-hydrate');
  fakeWin.__agPrismSuggester.checkAgentStateTransition();

  setTimeout(() => {
    const delayedReply = fakeDoc.createElement('div');
    delayedReply.setAttribute('data-testid', 'planner-response-text');
    delayedReply.appendChild(fakeDoc.createTextNode('已完成模型列表清洗，是否需要把闭环静默判定提到第一优先级？'));
    convView.appendChild(delayedReply);
    fakeWin.__agPrismSuggester.checkAgentStateTransition();
  }, 500);

  await new Promise((r) => setTimeout(r, 950));
  assert.equal(suggestRpcCount, 3);
  assert.ok(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'));

  fakeWin.__agPrismSuggester.dismissFollowupCards({ markDismissed: true });
  rowHydrate.appendChild(sbSpinner);
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  const nextReply = fakeDoc.createElement('div');
  nextReply.setAttribute('data-testid', 'planner-response-text');
  nextReply.appendChild(fakeDoc.createTextNode('已修复延迟挂载丢提示的问题，还要调整静默优先级吗？'));
  convView.appendChild(nextReply);
  sbSpinner.remove();
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  await new Promise((r) => setTimeout(r, 850));
  assert.equal(suggestRpcCount, 4);
  assert.ok(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'));
  fakeWin.__agPrismSuggester.destroy();
});

test('Zero-overhead disabled state: enabled: false starts 0 MutationObserver & 0 capture listeners, and toggling on -> off disconnects and releases immediately', async () => {
  const dom = createFakeSuggesterDom({ lang: 'en', withMutationObserverSpy: true });
  const { fakeDoc, fakeWin, observerStats, docListenerStats } = dom;

  fakeWin.__agPrismSuggestCall = (rawPayload) => {
    const msg = JSON.parse(rawPayload);
    setTimeout(() => {
      if (msg.action === 'get-config') {
        fakeWin.__agPrismSuggesterResolve(msg.id, {
          ok: true,
          config: { enabled: false, ttlMinutes: 15 },
          backend: { aiReady: true, profileName: 'Default', model: 'gpt-4o-mini' },
        });
      } else {
        fakeWin.__agPrismSuggesterResolve(msg.id, { ok: true });
      }
    }, 5);
  };

  const ctx = vm.createContext(fakeWin);
  const evalRes = vm.runInContext(cdp.buildSuggesterExpression(), ctx);
  assert.equal(evalRes.ok, true);
  await new Promise((r) => setTimeout(r, 25));

  // 默认关闭态：0 Observer、0 document 捕获监听、0 运行时样式标签
  const offState = fakeWin.__agPrismSuggester.getDebugState();
  assert.equal(offState.config.enabled, false);
  assert.equal(offState.active, false);
  assert.equal(offState.observerActive, false);
  assert.equal(offState.listenerCount, 0);
  assert.equal(observerStats.created, 0, 'Disabled state must NEVER create MutationObserver');
  assert.equal(observerStats.active, 0, 'Disabled state must have 0 active MutationObserver');
  assert.equal(docListenerStats.activeCaptureCount, 0, 'Disabled state must bind 0 document capture listeners');
  assert.equal(fakeDoc.getElementById('ag-prism-suggester-css'), null, 'Disabled state must NOT inject runtime CSS');

  // 切换到开启态 -> 启动监控与捕获监听
  fakeWin.__agPrismSuggester.applyConfig(
    { enabled: true, ttlMinutes: 15 },
    { aiReady: true, profileName: 'Default', model: 'gpt-4o-mini' }
  );
  const onState = fakeWin.__agPrismSuggester.getDebugState();
  assert.equal(onState.config.enabled, true);
  assert.equal(onState.active, true);
  assert.equal(onState.observerActive, true);
  assert.ok(onState.listenerCount > 0, 'Enabled state must register capture listeners');
  assert.equal(observerStats.active, 1, 'Enabled state must activate exactly 1 MutationObserver');
  assert.ok(docListenerStats.activeCaptureCount > 0);
  assert.ok(fakeDoc.getElementById('ag-prism-suggester-css'), 'Enabled state must inject runtime CSS');

  // 切回关闭态 -> 立即 disconnect()、清空监听、移除运行时样式
  fakeWin.__agPrismSuggester.applyConfig(
    { enabled: false, ttlMinutes: 15 },
    { aiReady: true, profileName: 'Default', model: 'gpt-4o-mini' }
  );
  const backOffState = fakeWin.__agPrismSuggester.getDebugState();
  assert.equal(backOffState.config.enabled, false);
  assert.equal(backOffState.active, false);
  assert.equal(backOffState.observerActive, false);
  assert.equal(backOffState.listenerCount, 0);
  assert.equal(observerStats.active, 0, 'Toggling back to off must disconnect MutationObserver immediately');
  assert.ok(observerStats.disconnected >= 1);
  assert.equal(docListenerStats.activeCaptureCount, 0, 'Toggling back to off must remove all capture listeners');
  assert.equal(fakeDoc.getElementById('ag-prism-suggester-css'), null, 'Toggling back to off must remove runtime CSS');

  fakeWin.__agPrismSuggester.destroy();
});

test('Follow-up card safety & primary anchor: mounts at autoscroll-viewport > mx-auto.w-full end, never hijacks Tab, hides on blocking UI', async () => {
  const dom = createFakeSuggesterDom({ lang: 'en' });
  const { fakeDoc, fakeWin, convView, lexicalEl, footer } = dom;
  const SUGGESTION = 'Run the full test suite next';
  const SUGGESTION_2 = 'Verify contrast in light theme';

  const vp = fakeDoc.createElement('div');
  vp.setAttribute('data-testid', 'autoscroll-viewport');
  const innerWrap = fakeDoc.createElement('div');
  innerWrap.className = 'mx-auto w-full flex flex-col';
  const turnsContainer = fakeDoc.createElement('div');
  turnsContainer.className = 'relative flex flex-col gap-y-3';
  const actionBar = fakeDoc.createElement('fieldset');
  actionBar.className = 'min-w-0';
  innerWrap.appendChild(turnsContainer);
  innerWrap.appendChild(actionBar);
  vp.appendChild(innerWrap);
  convView.appendChild(vp);

  const returnFocusCalls = [];
  fakeWin.__agPrismStrictInputFocus = {
    allowReturnFocus(targetDoc, targetEl, ttlMs) {
      returnFocusCalls.push({ sameDoc: targetDoc === fakeDoc, sameEditor: targetEl === lexicalEl, ttlMs });
    },
  };

  fakeWin.__agPrismSuggestCall = (rawPayload) => {
    const msg = JSON.parse(rawPayload);
    setTimeout(() => {
      if (msg.action === 'get-config') {
        fakeWin.__agPrismSuggesterResolve(msg.id, {
          ok: true,
          config: { enabled: true, ttlMinutes: 15 },
          backend: { aiReady: true, profileName: 'Default', model: 'gpt-4o-mini' },
        });
      } else if (msg.action === 'suggest') {
        fakeWin.__agPrismSuggesterResolve(msg.id, {
          ok: true,
          engine: 'ai',
          suggestions: [SUGGESTION, SUGGESTION_2],
          suggestion: SUGGESTION,
        });
      } else {
        fakeWin.__agPrismSuggesterResolve(msg.id, { ok: true });
      }
    }, 5);
  };

  const ctx = vm.createContext(fakeWin);
  vm.runInContext(cdp.buildSuggesterExpression(), ctx);
  await new Promise((r) => setTimeout(r, 20));

  // Trigger running -> idle completion with autoscroll-viewport anchor active
  const cancelBtn = fakeDoc.createElement('button');
  cancelBtn.setAttribute('data-testid', 'input-cancel-button');
  footer.appendChild(cancelBtn);
  fakeWin.__agPrismSuggester.checkAgentStateTransition();

  const aMsg = fakeDoc.createElement('div');
  aMsg.setAttribute('data-testid', 'planner-response-text');
  aMsg.appendChild(fakeDoc.createTextNode('All patches applied cleanly.'));
  turnsContainer.appendChild(aMsg);
  cancelBtn.remove();
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  await new Promise((r) => setTimeout(r, 820));

  const cardsWrap = fakeDoc.querySelector('[data-testid="prism-followup-cards"]');
  assert.ok(cardsWrap, 'Follow-up cards must mount');
  assert.equal(cardsWrap.parentNode, innerWrap, 'Primary anchor must be autoscroll-viewport > div.mx-auto.w-full');
  assert.equal(innerWrap.childNodes[innerWrap.childNodes.length - 1], cardsWrap, 'Cards must mount at the very end outside turns array and fieldset');
  assert.equal(fakeDoc.querySelector('[data-testid="prism-ghost-overlay"]'), null, 'Ghost overlay must not exist');

  // In-flow takeover card hides cards and restores cleanly on close; overlay menus / ctx-menu / picker do NOT remove cards
  fakeDoc.documentElement.setAttribute('data-ag-pp-open', '1');
  fakeDoc.documentElement.setAttribute('data-ag-cs-model-menu', '1');
  const ctxPortal = fakeDoc.createElement('div');
  ctxPortal.id = 'ag-prism-overlay-portal';
  const ctxMenu = fakeDoc.createElement('div');
  ctxMenu.className = 'ag-cs-ctx-menu';
  ctxMenu.setAttribute('data-ag-prism-ctx-menu', '1');
  ctxPortal.appendChild(ctxMenu);
  fakeDoc.body.appendChild(ctxPortal);
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  assert.ok(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'), 'Cards must remain visible when context menu or overlay pickers open');
  ctxPortal.remove();
  fakeDoc.documentElement.removeAttribute('data-ag-pp-open');
  fakeDoc.documentElement.removeAttribute('data-ag-cs-model-menu');

  const askCard = fakeDoc.createElement('div');
  askCard.setAttribute('data-testid', 'ask-question-card');
  fakeDoc.body.appendChild(askCard);
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  assert.equal(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'), null, 'Cards must hide when ask-question-card is open');
  askCard.remove();
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  assert.ok(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'), 'Cards restore once in-flow blocking card closes');

  // Tab is NEVER hijacked on composer OR external button
  lexicalEl.focus();
  const tabComposer = new fakeWin.Event('keydown', { bubbles: true });
  tabComposer.key = 'Tab';
  lexicalEl.dispatchEvent(tabComposer);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(tabComposer.defaultPrevented, false, 'Tab must NEVER be prevented on composer');
  assert.equal(dom.getCounts().lexicalDispatchCount, 0);

  const extBtn = fakeDoc.createElement('button');
  extBtn.id = 'external-toolbar-btn';
  extBtn.textContent = 'External';
  fakeDoc.body.appendChild(extBtn);
  extBtn.focus();
  const tabExt = new fakeWin.Event('keydown', { bubbles: true });
  tabExt.key = 'Tab';
  extBtn.dispatchEvent(tabExt);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(tabExt.defaultPrevented, false, 'Tab must NOT hijack external focus');

  // Clicking first card inserts into Lexical composer + calls allowReturnFocus without auto-sending
  const firstCard = fakeDoc.querySelectorAll('[data-testid="prism-followup-card"]')[0];
  firstCard.dispatchEvent(new fakeWin.Event('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(dom.getCounts().lexicalDispatchCount, 1);
  assert.equal(dom.getCounts().insertedBuffer, SUGGESTION);
  assert.deepEqual(returnFocusCalls, [{ sameDoc: true, sameEditor: true, ttlMs: 250 }]);
  assert.equal(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'), null);

  fakeWin.__agPrismSuggester.destroy();
});

test('Zero style leak: #ag-prism-suggester-css and [data-testid="prism-followup-cards"] are completely removed by destroy(), SUGGESTER_REMOVE_EXPRESSION, and REMOVE_EXPRESSION', async () => {
  const dom = createFakeSuggesterDom({ lang: 'en' });
  const { fakeDoc, fakeWin } = dom;

  fakeWin.__agPrismSuggestCall = (rawPayload) => {
    const msg = JSON.parse(rawPayload);
    setTimeout(() => {
      fakeWin.__agPrismSuggesterResolve(msg.id, {
        ok: true,
        config: { enabled: true, ttlMinutes: 15 },
        backend: { aiReady: true, profileName: 'Default', model: 'gpt-4o-mini' },
        profiles: [],
      });
    }, 5);
  };

  const ctx = vm.createContext(fakeWin);
  vm.runInContext(cdp.buildSuggesterExpression(), ctx);
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(fakeDoc.getElementById('ag-prism-suggester-css'), 'Runtime CSS must be injected when enabled');

  // 1) destroy() 彻底删除 #ag-prism-suggester-css
  assert.ok(fakeWin.__agPrismSuggester, 'Expected __agPrismSuggester instance');
  fakeWin.__agPrismSuggester.destroy();
  assert.equal(fakeDoc.getElementById('ag-prism-suggester-css'), null, 'destroy() must remove #ag-prism-suggester-css');

  // 2) 重新挂载并模拟残留 followup cards 节点后运行 SUGGESTER_REMOVE_EXPRESSION -> 全量清理
  vm.runInContext(cdp.buildSuggesterExpression(), ctx);
  await new Promise((r) => setTimeout(r, 20));
  const staleCards = fakeDoc.createElement('div');
  staleCards.setAttribute('data-testid', 'prism-followup-cards');
  fakeDoc.body.appendChild(staleCards);
  assert.ok(fakeDoc.getElementById('ag-prism-suggester-css'));
  vm.runInContext(cdp.SUGGESTER_REMOVE_EXPRESSION, ctx);
  assert.equal(fakeDoc.getElementById('ag-prism-suggester-css'), null, 'SUGGESTER_REMOVE_EXPRESSION must remove #ag-prism-suggester-css');
  assert.equal(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'), null, 'SUGGESTER_REMOVE_EXPRESSION must remove prism-followup-cards');
  assert.equal(fakeWin.__agPrismSuggester, undefined);
  assert.equal(fakeWin.__agPrismSuggesterFactory, undefined);

  // 3) 重新挂载后运行全量 REMOVE_EXPRESSION -> 同时删除 #ag-prism-suggester-css、prism-followup-cards 及属性
  vm.runInContext(cdp.buildSuggesterExpression(), ctx);
  await new Promise((r) => setTimeout(r, 20));
  const staleCards2 = fakeDoc.createElement('div');
  staleCards2.setAttribute('data-testid', 'prism-followup-cards');
  fakeDoc.body.appendChild(staleCards2);
  assert.ok(fakeDoc.getElementById('ag-prism-suggester-css'));
  vm.runInContext(cdp.REMOVE_EXPRESSION, ctx);
  assert.equal(fakeDoc.getElementById('ag-prism-suggester-css'), null, 'REMOVE_EXPRESSION must remove #ag-prism-suggester-css');
  assert.equal(fakeDoc.querySelector('[data-testid="prism-followup-cards"]'), null, 'REMOVE_EXPRESSION must remove prism-followup-cards');
  assert.equal(fakeWin.__agPrismSuggester, undefined);
});

test('9-language alignment (no yue, 0 CJK leak in non-CJK locales) and .bundle-cache.json channels.suggester disk cache hit', async () => {
  // 静态验证客户端源码词典不含 yue 键，且 FOLLOWUP_LABELS 覆盖完整 9 语
  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'prompt-suggester', 'suggester-client.js'), 'utf8');
  assert.equal(/^\s*['"]?yue['"]?\s*:/m.test(clientSrc), false, 'suggester-client.js must not declare yue locale key');
  const FOLLOWUP_9_LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  const FOLLOWUP_ZERO_CJK = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  const labelsMatch = clientSrc.match(/const FOLLOWUP_LABELS = \{([\s\S]*?)\};/);
  assert.ok(labelsMatch, 'Expected FOLLOWUP_LABELS in suggester-client.js');
  for (const l of FOLLOWUP_9_LANGS) {
    assert.ok(labelsMatch[1].includes(l), `FOLLOWUP_LABELS must cover ${l}`);
  }
  for (const l of FOLLOWUP_ZERO_CJK) {
    const m = new RegExp(`['"]?${l}['"]?\\s*:\\s*'([^']+)'`).exec(labelsMatch[1]);
    assert.ok(m, `Expected FOLLOWUP_LABELS.${l}`);
    assert.equal(CJK_RE.test(m[1]), false, `FOLLOWUP_LABELS.${l} must have 0 CJK`);
  }

  // Part B: .bundle-cache.json channels.suggester 磁盘缓存写入与冷重载命中
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-sg-cache-'));
  const cachePath = path.join(tmpDir, '.bundle-cache.json');
  try {
    cdp.resetBundleCacheStats();
    const coldExpr = cdp.buildSuggesterExpression(null, { cachePath });
    assert.ok(coldExpr.length > 1000);
    assert.equal(fs.existsSync(cachePath), true, '.bundle-cache.json must be written');
    const diskJson = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    assert.ok(diskJson.channels && diskJson.channels.suggester, 'channels.suggester must be persisted in .bundle-cache.json');
    assert.match(diskJson.channels.suggester.sourceHash, /^[0-9a-f]{64}$/);
    assert.match(diskJson.channels.suggester.payloadSha256, /^[0-9a-f]{64}$/);

    // 模拟冷启：清空 require.cache 重新加载 cdp.js，确认直接命中磁盘缓存 0 编译
    const cdpPath = require.resolve(path.join(ROOT_DIR, 'cdp.js'));
    delete require.cache[cdpPath];
    const freshCdp = require(cdpPath);
    freshCdp.resetBundleCacheStats();
    const hitExpr = freshCdp.buildSuggesterExpression(null, { cachePath });
    assert.equal(hitExpr, coldExpr, 'Disk cache hit must match cold compile byte-for-byte');
    const stats = freshCdp.getBundleCacheStats();
    assert.equal(stats.channelHitsByName.suggester, 1, 'channelHitsByName.suggester must be 1 on cold disk hit');
    assert.equal(stats.channelCompileRuns, 0, 'Cold disk hit must skip re-compiling suggester assets');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P0 cross-card & cross-window profiles bidirectional sync across THOUGHT_BINDING and SUGGESTER_BINDING (save-config & test-connection)', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-sg-sync-'));
  let daemon = null;
  try {
    const sharedStore = {
      activeProfileId: 'p1',
      profiles: [
        {
          id: 'p1',
          name: 'Gemini AI Studio',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
          model: 'gemini-flash-lite-latest',
          apiKey: 'AIzaSyInitialKey111111111',
        },
      ],
    };

    const mockThoughtSvc = {
      loadStore: () => sharedStore,
      getSanitizedConfig: () => ({
        ok: true,
        activeProfileId: sharedStore.activeProfileId,
        profiles: sharedStore.profiles.map((p) => ({
          id: p.id,
          name: p.name,
          baseUrl: p.baseUrl,
          model: p.model,
          hasApiKey: Boolean(p.apiKey),
          maskedKey: p.apiKey ? '••••' : '',
        })),
      }),
      saveConfig(input = {}) {
        if (Array.isArray(input.profiles)) {
          const prevMap = new Map(sharedStore.profiles.map((p) => [p.id, p]));
          sharedStore.profiles = input.profiles.map((p) => ({
            id: p.id,
            name: p.name,
            baseUrl: p.baseUrl,
            model: p.model,
            apiKey: p.apiKey || (p.keepExistingKey ? prevMap.get(p.id)?.apiKey || '' : ''),
          }));
        }
        if (input.activeProfileId) sharedStore.activeProfileId = input.activeProfileId;
        return { ok: true, activeProfileId: sharedStore.activeProfileId };
      },
      _resolveEffectiveCredentials(input = {}) {
        const target = sharedStore.profiles.find((p) => p.id === (input.profileId || sharedStore.activeProfileId));
        return target
          ? { baseUrl: target.baseUrl, baseUrlError: '', apiKey: target.apiKey, model: input.model || target.model }
          : { baseUrl: '', baseUrlError: '', apiKey: '', model: '' };
      },
      async testConnection() {
        return { ok: true, latencyMs: 18, model: 'gemini-3-flash-preview' };
      },
    };

    const sgSvc = new PromptSuggesterService({
      configDir: tmpDir,
      translatorService: mockThoughtSvc,
    });

    daemon = new PrismDaemon({
      rootDir: ROOT_DIR,
      thoughtService: mockThoughtSvc,
      suggesterService: sgSvc,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
    });

    const makeMockEntry = (id, ctxId, frameId) => {
      const evals = [];
      const entry = {
        wsUrl: `ws://127.0.0.1:9222/devtools/page/${id}`,
        mainFrameId: frameId,
        hasFrameTree: true,
        contextFrames: new Map([[ctxId, { frameId, isDefault: true, type: 'default', docGen: 1 }]]),
        sidebarHostVerified: true,
        sidebarVerifiedDocument: 1,
        sidebarDocument: 1,
        sidebarHostContextId: ctxId,
        suggesterSkipped: false,
        session: {
          closed: false,
          async send(method, params) {
            if (method === 'Runtime.evaluate') {
              evals.push({ expression: params.expression, contextId: params.contextId });
            }
            return { result: { value: true } };
          },
          close() {
            this.closed = true;
          },
        },
      };
      return { entry, evals };
    };

    const winA = makeMockEntry('winA', 101, 'frame-A');
    const winB = makeMockEntry('winB', 202, 'frame-B');
    daemon.sessions.set(winA.entry.wsUrl, winA.entry);
    daemon.sessions.set(winB.entry.wsUrl, winB.entry);

    // 1) THOUGHT_BINDING save-config -> 双向反向通知本窗口与另一窗口的 Suggester UI 重载 profiles（并同步另一窗口 Thought UI）
    await daemon.handleBindingCall(winA.entry, {
      name: THOUGHT_BINDING,
      executionContextId: 101,
      payload: JSON.stringify({
        id: 1,
        action: 'save-config',
        input: {
          activeProfileId: 'p1',
          profiles: [
            ...sharedStore.profiles,
            {
              id: 'p2',
              name: 'New Thought Provider',
              baseUrl: 'https://api.example.com/v1',
              model: 'fast-mini',
              apiKey: 'sk-brand-new-secret-999999',
            },
          ],
        },
      }),
    });

    assert.ok(
      winA.evals.some((e) => e.expression.includes('__agPrismSuggesterSettingsUi?.reloadProfiles?.()')),
      'THOUGHT_BINDING save-config must notify current window Suggester UI to reloadProfiles()'
    );
    assert.ok(
      winB.evals.some(
        (e) =>
          e.expression.includes('__agPrismSuggesterSettingsUi?.reloadProfiles?.()') &&
          e.expression.includes('__prismThoughtUiHandle?.reloadConfig?.()') &&
          e.contextId === 202
      ),
      'THOUGHT_BINDING save-config must broadcast reloadProfiles() and Thought UI reloadConfig() to peer windows'
    );

    winA.evals.length = 0;
    winB.evals.length = 0;

    // 2) SUGGESTER_BINDING save-config -> 同步全部窗口 applyConfig + reloadProfiles + 思考转译 UI reloadConfig
    await daemon.handleBindingCall(winA.entry, {
      name: SUGGESTER_BINDING,
      executionContextId: 101,
      payload: JSON.stringify({
        id: 2,
        action: 'save-config',
        payload: {
          enabled: true,
          activeProfileId: 'p1',
          profiles: [
            {
              id: 'p1',
              name: 'Gemini AI Studio',
              baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
              model: 'gemini-3-flash-preview',
              apiKey: '',
              keepExistingKey: true,
            },
          ],
        },
      }),
    });

    assert.ok(
      winA.evals.some((e) => e.expression.includes('__prismThoughtUiHandle?.reloadConfig?.()')),
      'SUGGESTER_BINDING save-config must notify current window Thought UI'
    );
    assert.ok(
      winB.evals.some(
        (e) =>
          e.expression.includes('__agPrismSuggester?.applyConfig?.(') &&
          e.expression.includes('__agPrismSuggesterSettingsUi?.reloadProfiles?.()') &&
          e.expression.includes('__prismThoughtUiHandle?.reloadConfig?.()') &&
          e.contextId === 202
      ),
      'SUGGESTER_BINDING save-config must broadcast applyConfig, reloadProfiles, and Thought UI reloadConfig to peer windows'
    );

    winA.evals.length = 0;
    winB.evals.length = 0;

    // 3) SUGGESTER_BINDING test-connection（内含 saveWorkbenchConfig）-> 同样触发全窗口同步并通知思考转译 UI
    await daemon.handleBindingCall(winA.entry, {
      name: SUGGESTER_BINDING,
      executionContextId: 101,
      payload: JSON.stringify({
        id: 3,
        action: 'test-connection',
        payload: {
          enabled: true,
          activeProfileId: 'p1',
          profiles: [
            {
              id: 'p1',
              name: 'Gemini AI Studio Updated',
              baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
              model: 'gemini-3-flash-preview',
              apiKey: 'AIzaSyRotatedKey222222222',
              keepExistingKey: false,
            },
          ],
        },
      }),
    });

    assert.equal(sharedStore.profiles[0].apiKey, 'AIzaSyRotatedKey222222222', 'test-connection must persist updated profile key');
    assert.ok(
      winA.evals.some(
        (e) =>
          e.expression.includes('__prismThoughtUiHandle?.reloadConfig?.()') &&
          e.expression.includes('__agPrismSuggester?.applyConfig?.(')
      ),
      'SUGGESTER_BINDING test-connection must sync current window Thought UI and Suggester config'
    );
    assert.ok(
      winB.evals.some(
        (e) =>
          e.expression.includes('__agPrismSuggester?.applyConfig?.(') &&
          e.expression.includes('__agPrismSuggesterSettingsUi?.reloadProfiles?.()') &&
          e.expression.includes('__prismThoughtUiHandle?.reloadConfig?.()') &&
          e.contextId === 202
      ),
      'SUGGESTER_BINDING test-connection must broadcast updated config & profiles sync to peer windows'
    );
  } finally {
    if (daemon) await daemon.stop(false).catch(() => {});
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Ch11 idempotent reuse: re-evaluating buildSuggesterExpression preserves existing instance by codeHash without remounting', async () => {
  const dom = createFakeSuggesterDom({ lang: 'en' });
  const { fakeWin } = dom;
  const ctx = vm.createContext(fakeWin);
  const expr = cdp.buildSuggesterExpression();
  const first = vm.runInContext(expr, ctx);
  assert.equal(first.status, 'mounted');
  const inst = fakeWin.__agPrismSuggester;
  assert.ok(inst);
  const second = vm.runInContext(expr, ctx);
  assert.equal(second.reused, true);
  assert.equal(fakeWin.__agPrismSuggester, inst, 'Re-evaluating same hash must reuse existing instance');
  inst.destroy();
});

test('ttlMinutes cache expiration: fresh entry hit keeps cachedAt, backdated entry is evicted and returns null', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-sg-ttl-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const svc = new PromptSuggesterService({ configDir: tmpDir });
  const saved = svc.saveConfig({ enabled: true, ttlMinutes: 2 });
  assert.equal(saved.enabled, true);
  assert.equal(saved.ttlMinutes, 2);

  svc._setCache('k1', { suggestion: 'Run tests', engine: 'ai', model: 'm1' });
  const entry = svc._memCache.get('k1');
  assert.ok(entry, 'Expected cache entry k1 to exist immediately after _setCache');
  assert.equal(typeof entry.cachedAt, 'number');
  assert.ok(Number.isFinite(entry.cachedAt) && entry.cachedAt > 0, 'Cache entry must carry a numeric cachedAt timestamp');

  const fresh = svc._getCache('k1');
  assert.ok(fresh, 'Fresh cache entry must be returned');
  assert.equal(fresh.suggestion, 'Run tests');
  assert.equal(fresh.engine, 'ai');
  assert.equal(fresh.model, 'm1');
  assert.equal(fresh.cachedAt, entry.cachedAt);
  assert.equal(svc._memCache.has('k1'), true, 'Fresh hit must re-insert the entry (LRU refresh)');

  // Backdate beyond ttlMinutes: 2 => 3 minutes old
  svc._memCache.get('k1').cachedAt = Date.now() - (3 * 60_000);
  const expired = svc._getCache('k1');
  assert.equal(expired, null, 'Entry older than ttlMinutes must return null');
  assert.equal(svc._memCache.has('k1'), false, 'Expired entry must be evicted from _memCache');
});

test('buildSuggesterExpression emits 0B no-op early-exit guard when features.ai=false or ai tab hidden', () => {
  const disabledExpr = cdp.buildSuggesterExpression({
    ...cdp.DEFAULT_CONFIG,
    features: { ...(cdp.DEFAULT_CONFIG.features || {}), ai: false },
  });
  assert.ok(disabledExpr.length < 512, `Expected tiny no-op guard for features.ai=false, got ${disabledExpr.length}B`);
  assert.equal(disabledExpr.includes('prompt-suggester'), false);

  const hiddenExpr = cdp.buildSuggesterExpression({
    ...cdp.DEFAULT_CONFIG,
    features: { ...(cdp.DEFAULT_CONFIG.features || {}), ai: true },
    hiddenDockTabs: ['ai'],
  });
  assert.ok(hiddenExpr.length < 512, `Expected tiny no-op guard when ai dock tab hidden, got ${hiddenExpr.length}B`);

  const enabledExpr = cdp.buildSuggesterExpression({
    ...cdp.DEFAULT_CONFIG,
    features: { ...(cdp.DEFAULT_CONFIG.features || {}), ai: true },
    hiddenDockTabs: [],
  });
  assert.ok(enabledExpr.length > 10000, 'Enabled prompt-suggester expression must include full runtime');
});

test('Ch11 silence gate: fromAuto skips <6 char / tail-silence replies, non-empty composer, and ask-question/permission cards while allowing short substantive turns', async () => {
  const dom = createFakeSuggesterDom({ lang: 'zh-CN' });
  const { fakeDoc, fakeWin, convView, lexicalEl, footer } = dom;
  let suggestRpcCount = 0;

  fakeWin.__agPrismSuggestCall = (rawPayload) => {
    const msg = JSON.parse(rawPayload);
    if (msg.action === 'suggest') suggestRpcCount += 1;
    setTimeout(() => {
      if (msg.action === 'get-config') {
        fakeWin.__agPrismSuggesterResolve(msg.id, {
          ok: true,
          config: { enabled: true, ttlMinutes: 15 },
          backend: { aiReady: true, profileName: 'Default', model: 'glm-5.3-flash' },
        });
      } else if (msg.action === 'suggest') {
        fakeWin.__agPrismSuggesterResolve(msg.id, {
          ok: true,
          engine: 'ai',
          suggestions: ['补充边界异常用例测试', '对比优化前后的延迟分布'],
          suggestion: '补充边界异常用例测试',
        });
      } else {
        fakeWin.__agPrismSuggesterResolve(msg.id, { ok: true });
      }
    }, 5);
  };

  const ctx = vm.createContext(fakeWin);
  vm.runInContext(cdp.buildSuggesterExpression(), ctx);
  await new Promise((r) => setTimeout(r, 20));

  // 1) Short assistant reply (< 6 chars) via running -> idle transition: auto skips with 0 RPC
  const cancelBtn = fakeDoc.createElement('button');
  cancelBtn.setAttribute('data-testid', 'input-cancel-button');
  footer.appendChild(cancelBtn);
  fakeWin.__agPrismSuggester.checkAgentStateTransition();

  const shortMsg = fakeDoc.createElement('div');
  shortMsg.setAttribute('data-testid', 'planner-response-text');
  shortMsg.appendChild(fakeDoc.createTextNode('完成。'));
  convView.appendChild(shortMsg);
  cancelBtn.remove();
  fakeWin.__agPrismSuggester.checkAgentStateTransition();
  await new Promise((r) => setTimeout(r, 820));
  assert.equal(suggestRpcCount, 0, 'Auto settle must skip <6 char assistant reply');

  const shortDirect = await fakeWin.__agPrismSuggester.triggerSuggest({ fromAuto: true });
  assert.equal(shortDirect.ok, false);
  assert.equal(shortDirect.reason, 'tail-silence-gate');
  assert.equal(suggestRpcCount, 0);

  // 2) Substantive assistant reply (>= 18 chars) while composer has user draft: auto skips with 0 RPC
  lexicalEl.__lexicalTextContent = '我想先改一下缓存策略';
  lexicalEl.textContent = '我想先改一下缓存策略';
  const longMsg = fakeDoc.createElement('div');
  longMsg.setAttribute('data-testid', 'planner-response-text');
  longMsg.appendChild(fakeDoc.createTextNode('已完成缓存键升级并同步清理了旧条目，请确认边界。'));
  convView.appendChild(longMsg);
  const draftDirect = await fakeWin.__agPrismSuggester.triggerSuggest({ fromAuto: true });
  assert.equal(draftDirect.ok, false);
  assert.equal(draftDirect.reason, 'composer-non-empty');
  assert.equal(suggestRpcCount, 0);

  // Manual trigger (without fromAuto) still fires cleanly once blocking UI is closed
  const manualRes = await fakeWin.__agPrismSuggester.triggerSuggest();
  assert.equal(manualRes.ok, true);
  assert.equal(suggestRpcCount, 1);

  // 3) Only in-flow takeover cards block triggerSuggest; overlay menus (ctx-menu / permissions-menu) do NOT block; hidden takeover cards via checkVisibility({checkOpacity,checkVisibilityCSS}) do NOT block
  lexicalEl.__lexicalTextContent = '';
  lexicalEl.textContent = '';
  for (const tid of ['interaction-takeover-card', 'ask-question-card', 'ask-question-writein']) {
    const blocker = fakeDoc.createElement('div');
    blocker.setAttribute('data-testid', tid);
    fakeDoc.body.appendChild(blocker);
    const blocked = await fakeWin.__agPrismSuggester.triggerSuggest({ fromAuto: true });
    assert.equal(blocked.ok, false, `${tid} must block suggester`);
    assert.equal(blocked.reason, 'agent-running', `${tid} must trigger blocking guard`);
    blocker.checkVisibility = (opts) => !(opts && opts.checkOpacity && opts.checkVisibilityCSS);
    const unblockedHidden = await fakeWin.__agPrismSuggester.triggerSuggest({ fromAuto: true });
    assert.notEqual(unblockedHidden.reason, 'agent-running', `${tid} hidden via opacity/visibility CSS must not block`);
    blocker.remove();
  }
  const ctxBlocker = fakeDoc.createElement('div');
  ctxBlocker.className = 'ag-cs-ctx-menu';
  fakeDoc.body.appendChild(ctxBlocker);
  const permMenu = fakeDoc.createElement('div');
  permMenu.setAttribute('data-testid', 'permissions-menu');
  fakeDoc.body.appendChild(permMenu);
  assert.equal(fakeWin.__agPrismSuggester.getDebugState().blocked, undefined);
  const afterOverlays = await fakeWin.__agPrismSuggester.triggerSuggest({ fromAuto: true });
  assert.notEqual(afterOverlays.reason, 'agent-running', 'Context menu and permissions-menu must not trigger blocking guard');
  ctxBlocker.remove();
  permMenu.remove();
  assert.equal(suggestRpcCount, 1);

  fakeWin.__agPrismSuggester.destroy();
});

test('Ch11 P0/P1 client tail-silence-gate skips S4/S5/S6 with 0 RPC, allows S2, and requestSuggestions avoids duplicating turns into contextText', async () => {
  const dom = createFakeSuggesterDom({ lang: 'zh-CN' });
  const { fakeDoc, fakeWin, convView } = dom;
  const sentPayloads = [];

  fakeWin.__agPrismSuggestCall = (rawPayload) => {
    const msg = JSON.parse(rawPayload);
    if (msg.action === 'suggest') sentPayloads.push(msg.payload);
    setTimeout(() => {
      if (msg.action === 'get-config') {
        fakeWin.__agPrismSuggesterResolve(msg.id, {
          ok: true,
          config: { enabled: true, ttlMinutes: 15 },
          backend: { aiReady: true, profileName: 'Default', model: 'glm-5.3-flash' },
        });
      } else if (msg.action === 'suggest') {
        fakeWin.__agPrismSuggesterResolve(msg.id, {
          ok: true,
          engine: 'ai',
          suggestions: ['按方案 A 修改代码并补测'],
          suggestion: '按方案 A 修改代码并补测',
        });
      } else {
        fakeWin.__agPrismSuggesterResolve(msg.id, { ok: true });
      }
    }, 5);
  };

  const ctx = vm.createContext(fakeWin);
  vm.runInContext(cdp.buildSuggesterExpression(), ctx);
  await new Promise((r) => setTimeout(r, 20));

  const sgRuntime = fakeWin.__agPrismSuggester;
  assert.equal(typeof sgRuntime.shouldSilenceByAssistantTail, 'function');
  assert.equal(typeof sgRuntime.extractChangedFilesSummary, 'function');

  // Helper to replace assistant bubble text cleanly
  const setTurnPair = (userText, assistantText, changedFileText = '') => {
    convView.innerHTML = '';
    const u = fakeDoc.createElement('div');
    u.setAttribute('data-testid', 'user-message-bubble');
    u.appendChild(fakeDoc.createTextNode(userText));
    const a = fakeDoc.createElement('div');
    a.setAttribute('data-testid', 'planner-response-text');
    a.appendChild(fakeDoc.createTextNode(assistantText));
    if (changedFileText) {
      const card = fakeDoc.createElement('div');
      card.setAttribute('data-testid', 'changed-files-card');
      const sp = fakeDoc.createElement('span');
      sp.appendChild(fakeDoc.createTextNode(changedFileText));
      card.appendChild(sp);
      a.appendChild(card);
    }
    convView.appendChild(u);
    convView.appendChild(a);
  };

  // S4, S5, S6, S9 must hit tail-silence-gate under fromAuto with 0 RPC calls
  for (const [label, reply] of [
    ['S4', '请问你更偏向方案 A 还是方案 B？确认后我再继续处理。'],
    ['S5', '好的没问题，有需要随时再叫我帮忙就好，祝顺利。'],
    ['S6', '请把完整的控制台报错堆栈和日志贴出来发我看看。'],
    ['S9-zh', '需要我顺手把回归单测也跑一遍吗？'],
    ['S9-en', 'Done updating auth. Would you like me to run the unit tests?'],
  ]) {
    setTurnPair('帮我排查一下这个问题', reply);
    const res = await sgRuntime.triggerSuggest({ fromAuto: true });
    assert.equal(res.ok, false, `${label} must silence`);
    assert.equal(res.reason, 'tail-silence-gate', `${label} must hit tail-silence-gate`);
    assert.equal(sentPayloads.length, 0, `${label} must send 0 RPCs`);
  }

  // Substantive short completion (< 18 chars, >= 6 chars) must NOT be silenced after removing < 18 gate
  setTurnPair('修一下 auth.mjs 边界', '已修好 auth.mjs。');
  const shortSubstRes = await sgRuntime.triggerSuggest({ fromAuto: true });
  assert.equal(shortSubstRes.ok, true);
  assert.equal(sentPayloads.length, 1);

  // S2 tradeoff statement (no question/log-nag) must NOT be silenced and forwards changedFiles with empty contextText
  setTurnPair(
    '分析下这两种实现方案的取舍',
    '方案 A 改造成本低但后续扩展一般；方案 B 隔离性更好且模块边界更清晰。',
    'vendor/prompt-suggester/suggester-client.js +15 -4'
  );
  const s2Res = await sgRuntime.triggerSuggest({ fromAuto: true });
  assert.equal(s2Res.ok, true);
  assert.equal(sentPayloads.length, 2);
  assert.equal(sentPayloads[1].contextText, undefined);
  assert.equal(sentPayloads[1].changedFiles, 'vendor/prompt-suggester/suggester-client.js');
  assert.equal(sentPayloads[1].turns[1].text.includes('suggester-client.js +15'), false);

  // Cache hit when unchanged, then invalidated when changedFiles card updates
  const s2Cached = await sgRuntime.triggerSuggest({ fromAuto: true });
  assert.equal(s2Cached.ok, true);
  assert.equal(s2Cached.cached, true);
  assert.equal(sentPayloads.length, 2);

  const newerCard = fakeDoc.createElement('div');
  newerCard.setAttribute('data-testid', 'changed-files-card');
  const newerSpan = fakeDoc.createElement('span');
  newerSpan.appendChild(fakeDoc.createTextNode('vendor/prompt-suggester/suggester-service.mjs +3 -1'));
  newerCard.appendChild(newerSpan);
  convView.appendChild(newerCard);
  const s2Invalidated = await sgRuntime.triggerSuggest({ fromAuto: true });
  assert.equal(s2Invalidated.ok, true);
  assert.equal(Boolean(s2Invalidated.cached), false);
  assert.equal(sentPayloads.length, 3);
  assert.ok(sentPayloads[2].changedFiles.startsWith('vendor/prompt-suggester/suggester-service.mjs'));

  // requestSuggestions: caches matching inputSig, invalidates on draft / contextText / changedFiles / turns changes
  const req1 = await sgRuntime.requestSuggestions({ draft: 'draft-1', contextText: 'ctx-1' });
  assert.equal(req1.ok, true);
  assert.equal(req1.source, 'live');
  assert.equal(sentPayloads.length, 4);
  assert.equal(sentPayloads[3].contextText, 'ctx-1');

  const req1Cache = await sgRuntime.requestSuggestions({ draft: 'draft-1', contextText: 'ctx-1' });
  assert.equal(req1Cache.ok, true);
  assert.equal(req1Cache.source, 'cache');
  assert.equal(sentPayloads.length, 4);

  const reqDraftDiff = await sgRuntime.requestSuggestions({ draft: 'draft-2', contextText: 'ctx-1' });
  assert.equal(reqDraftDiff.source, 'live');
  assert.equal(sentPayloads.length, 5);

  const reqCtxDiff = await sgRuntime.requestSuggestions({ draft: 'draft-2', contextText: 'ctx-2' });
  assert.equal(reqCtxDiff.source, 'live');
  assert.equal(sentPayloads.length, 6);

  const reqCfDiff = await sgRuntime.requestSuggestions({ draft: 'draft-2', contextText: 'ctx-2', changedFiles: 'other.mjs' });
  assert.equal(reqCfDiff.source, 'live');
  assert.equal(sentPayloads.length, 7);

  // Reverse-order extractChangedFilesSummary prioritizes newest card under 240B cap & skips button/svg/hidden/noise
  convView.innerHTML = '';
  for (let i = 0; i < 6; i++) {
    const oldCard = fakeDoc.createElement('div');
    oldCard.setAttribute('data-testid', 'changed-files-card');
    const oldText = fakeDoc.createElement('span');
    oldText.appendChild(fakeDoc.createTextNode(`packages/very-long-historical-module-dir-${i}/sub-component-${i}/file-${i}.mjs +10 -2`));
    oldCard.appendChild(oldText);
    convView.appendChild(oldCard);
  }
  const latestCard = fakeDoc.createElement('div');
  latestCard.setAttribute('data-testid', 'changed-files-card');
  const btnNoise = fakeDoc.createElement('button');
  btnNoise.appendChild(fakeDoc.createTextNode('Accept discard-button.js'));
  const svgNoise = fakeDoc.createElement('svg');
  svgNoise.appendChild(fakeDoc.createTextNode('icon-noise.svg'));
  const hiddenNoise = fakeDoc.createElement('div');
  hiddenNoise.setAttribute('hidden', '');
  hiddenNoise.appendChild(fakeDoc.createTextNode('hidden-secret.js'));
  const ariaHiddenNoise = fakeDoc.createElement('span');
  ariaHiddenNoise.setAttribute('aria-hidden', 'true');
  ariaHiddenNoise.appendChild(fakeDoc.createTextNode('aria-noise.js'));
  const validSpan = fakeDoc.createElement('span');
  validSpan.appendChild(fakeDoc.createTextNode('Node.js v1.0.rc1 42/42 apps/web/newest-target.tsx +4 -1'));
  for (const el of [btnNoise, svgNoise, hiddenNoise, ariaHiddenNoise, validSpan]) latestCard.appendChild(el);
  convView.appendChild(latestCard);

  const revSummary = sgRuntime.extractChangedFilesSummary(convView, 240);
  assert.ok(revSummary.startsWith('apps/web/newest-target.tsx'), `Expected newest file first, got: ${revSummary}`);
  for (const noise of ['discard-button.js', 'icon-noise.svg', 'hidden-secret.js', 'aria-noise.js', 'Node.js', 'v1.0.rc1', '42/42']) {
    assert.equal(revSummary.includes(noise), false, `Must exclude noise "${noise}"`);
  }

  sgRuntime.destroy();
});

test('Issue #525: anchorSig stability, SKIP_SEL/EXCLUDED_PANE_SEL completeness, idle send-button streaming guard & non-destructive triggerSuggest', async () => {
  const dom = createFakeSuggesterDom({ lang: 'zh-CN' });
  const { fakeDoc, fakeWin, convView, composer } = dom;
  let nextSuggestMode = 'ok-1';
  let holdSuggestResolve = null;
  let suggestCount = 0;

  fakeWin.__agPrismSuggestCall = (rawPayload) => {
    const msg = JSON.parse(rawPayload);
    if (msg.action === 'get-config') {
      setTimeout(() => {
        fakeWin.__agPrismSuggesterResolve(msg.id, {
          ok: true,
          config: { enabled: true, ttlMinutes: 15 },
          backend: { aiReady: true, profileName: 'Default', model: 'glm-5.3-flash' },
        });
      }, 2);
      return;
    }
    if (msg.action === 'suggest') {
      suggestCount += 1;
      if (nextSuggestMode === 'hold-fail') {
        holdSuggestResolve = () =>
          fakeWin.__agPrismSuggesterResolve(msg.id, { ok: false, reason: 'upstream-error', error: 'transient 503' });
        return;
      }
      setTimeout(() => {
        if (nextSuggestMode === 'ok-1') {
          fakeWin.__agPrismSuggesterResolve(msg.id, {
            ok: true,
            engine: 'ai',
            suggestions: ['继续验证边界用例', '补充回归测试'],
          });
        } else if (nextSuggestMode === 'ok-2') {
          fakeWin.__agPrismSuggesterResolve(msg.id, {
            ok: true,
            engine: 'ai',
            suggestions: ['检查新改动文件的单测'],
          });
        } else {
          fakeWin.__agPrismSuggesterResolve(msg.id, { ok: false, reason: 'upstream-error', error: 'transient 503' });
        }
      }, 2);
      return;
    }
    setTimeout(() => fakeWin.__agPrismSuggesterResolve(msg.id, { ok: true }), 2);
  };

  const ctx = vm.createContext(fakeWin);
  vm.runInContext(cdp.buildSuggesterExpression(), ctx);
  await new Promise((r) => setTimeout(r, 20));
  const sg = fakeWin.__agPrismSuggester;

  // Setup idle composer send button (visible and enabled)
  const sendBtn = fakeDoc.createElement('button');
  sendBtn.setAttribute('data-testid', 'send-button');
  composer.appendChild(sendBtn);

  const userMsg = fakeDoc.createElement('div');
  userMsg.setAttribute('data-testid', 'user-message-bubble');
  userMsg.appendChild(fakeDoc.createTextNode('帮我重构布局并稳定追问卡片'));

  const assistantMsg = fakeDoc.createElement('div');
  assistantMsg.setAttribute('data-testid', 'planner-response-text');
  const assistantTextNode = fakeDoc.createTextNode('已完成核心重构，现在可以继续验证边界。');
  assistantMsg.appendChild(assistantTextNode);

  // Owned/ignored markers inside assistantMsg must be skipped by extractCleanNodeText
  for (const attr of ['data-ag-ss-owned', 'data-ag-prism-suggester-owned', 'data-ag-no-i18n', 'data-agi18n-ignore', 'data-ag-cs-inline-diff']) {
    const owned = fakeDoc.createElement('div');
    owned.setAttribute(attr, '1');
    owned.appendChild(fakeDoc.createTextNode(`IGNORED_${attr}`));
    assistantMsg.appendChild(owned);
  }
  convView.appendChild(userMsg);
  convView.appendChild(assistantMsg);

  const turns = sg.extractConversationTurns();
  assert.equal(turns.length, 2);
  assert.equal(turns[1].text.includes('IGNORED_'), false, 'SKIP_SEL must strip owned/i18n/inline-diff subtrees');

  // 1) Initial suggest renders cards
  const r1 = await sg.triggerSuggest();
  assert.equal(r1.ok, true);
  assert.equal(fakeDoc.querySelectorAll('[data-testid="prism-followup-card"]').length, 2);

  // 2) Mutating assistant text (Ch4 i18n / M1 fold) or adding changed-files-card keeps rendered cards via anchorSig
  assistantTextNode.nodeValue = 'Completed core refactor; ready to verify edge cases.';
  const cfCard = fakeDoc.createElement('div');
  cfCard.setAttribute('data-testid', 'changed-files-card');
  const cfSpan = fakeDoc.createElement('span');
  cfSpan.appendChild(fakeDoc.createTextNode('ui-runtime.js +12 -2'));
  cfCard.appendChild(cfSpan);
  convView.appendChild(cfCard);
  sg.checkAgentStateTransition();
  assert.equal(fakeDoc.querySelectorAll('[data-testid="prism-followup-card"]').length, 2, 'DOM mutation in same turn must NOT wipe rendered cards');
  assert.equal(sg.getDebugState().cardsActive, true);

  // 3) Subagent/background running panels & stale streaming thought trigger (while send-button is idle) must NOT wipe cards
  const runningPanel = fakeDoc.createElement('div');
  runningPanel.setAttribute('data-testid', 'running-items-panel');
  const subRow = fakeDoc.createElement('div');
  subRow.setAttribute('data-testid', 'conversation-row-sidebar');
  subRow.setAttribute('data-cascade-id', convView.getAttribute('data-cascade-id') || 'default-main');
  subRow.setAttribute('data-ag-cs-row-running', '1');
  runningPanel.appendChild(subRow);
  fakeDoc.body.appendChild(runningPanel);

  const staleThink = fakeDoc.createElement('button');
  staleThink.setAttribute('data-testid', 'thinking-collapsible-trigger');
  staleThink.setAttribute('data-op-thought-state', 'streaming');
  convView.appendChild(staleThink);

  sg.checkAgentStateTransition();
  assert.equal(fakeDoc.querySelectorAll('[data-testid="prism-followup-card"]').length, 2, 'Excluded pane spinner & stale thought trigger with idle send button must NOT erase cards');
  assert.equal(sg.getDebugState().cardsActive, true);

  // 4) When changedFiles updates, triggerSuggest keeps existing cards visible during in-flight RPC and preserves them on transient failure (!forceRefresh)
  nextSuggestMode = 'hold-fail';
  const pendingPromise = sg.triggerSuggest({ fromAuto: true });
  assert.equal(fakeDoc.querySelectorAll('[data-testid="prism-followup-card"]').length, 2, 'In-flight triggerSuggest must not prematurely clear visible cards');
  holdSuggestResolve();
  const rFail = await pendingPromise;
  assert.equal(rFail.ok, false);
  assert.equal(rFail.preserved, true);
  assert.equal(fakeDoc.querySelectorAll('[data-testid="prism-followup-card"]').length, 2, 'Transient RPC failure must preserve valid existing cards when !forceRefresh');

  // 5) Once RPC succeeds for updated changedFiles, new cards commit cleanly
  nextSuggestMode = 'ok-2';
  const r2 = await sg.triggerSuggest({ fromAuto: true });
  assert.equal(r2.ok, true);
  assert.equal(fakeDoc.querySelectorAll('[data-testid="prism-followup-card"]').length, 1);
  assert.ok(suggestCount >= 3);

  sg.destroy();
});
