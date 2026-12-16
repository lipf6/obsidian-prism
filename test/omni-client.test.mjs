import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = import.meta.dirname;
const ROOT_DIR = path.join(__dirname, '..');
const CLIENT_PATH = path.join(ROOT_DIR, 'vendor', 'omni-viewer', 'omni-client.js');

const omniMod = require(CLIENT_PATH);

// ── Deterministic Lightweight DOM + Highlight + MutationObserver Harness ────
function splitSelectorTopLevelCommas(selectorList) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < selectorList.length; i++) {
    const ch = selectorList[i];
    if (ch === '[' || ch === '(') depth++;
    else if (ch === ']' || ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function matchesSimpleToken(el, rawSel) {
  if (!el || el.nodeType !== 1) return false;
  const sel = rawSel.trim();
  if (!sel) return false;
  if (sel === '*') return true;

  if (/\s/.test(sel)) {
    const tokens = sel.replace(/\s*>\s*/g, ' > ').trim().split(/\s+/);
    let idx = tokens.length - 1;
    if (!matchesSimpleToken(el, tokens[idx])) return false;
    idx--;
    let cur = el.parentElement;
    while (idx >= 0) {
      if (tokens[idx] === '>') {
        idx--;
        if (!cur || !matchesSimpleToken(cur, tokens[idx])) return false;
        cur = cur.parentElement;
        idx--;
      } else {
        while (cur && !matchesSimpleToken(cur, tokens[idx])) {
          cur = cur.parentElement;
        }
        if (!cur) return false;
        cur = cur.parentElement;
        idx--;
      }
    }
    return true;
  }

  let rem = sel;
  const notStyleMatch = rem.match(/:not\(\[style\*="([^"]+)"\]\)/);
  if (notStyleMatch) {
    const curStyle = String(el.getAttribute('style') || '');
    if (curStyle.includes(notStyleMatch[1])) return false;
    rem = rem.replace(notStyleMatch[0], '');
  }

  const idMatch = rem.match(/#([A-Za-z0-9_\\.-]+)/);
  if (idMatch) {
    const wantId = idMatch[1].replace(/\\/g, '');
    if (el.id !== wantId) return false;
    rem = rem.replace(idMatch[0], '');
  }

  const tagMatch = rem.match(/^[A-Za-z0-9-]+/);
  if (tagMatch) {
    if (el.tagName.toLowerCase() !== tagMatch[0].toLowerCase()) return false;
    rem = rem.slice(tagMatch[0].length);
  }

  for (const cm of rem.matchAll(/\.([A-Za-z0-9_-]+)/g)) {
    if (!el.classList.contains(cm[1])) return false;
  }
  rem = rem.replace(/\.[A-Za-z0-9_-]+/g, '');

  for (const am of rem.matchAll(/\[([A-Za-z0-9_:-]+)(?:(\^=|\*=|=)"([^"]*)")?\]/g)) {
    const attrName = am[1];
    const op = am[2];
    const expected = am[3];
    if (!el.hasAttribute(attrName)) return false;
    if (op) {
      const actual = String(el.getAttribute(attrName) ?? '');
      if (op === '=' && actual !== expected) return false;
      if (op === '^=' && !actual.startsWith(expected)) return false;
      if (op === '*=' && !actual.includes(expected)) return false;
    }
  }
  return true;
}

function matchesSelectorList(el, selectorList) {
  for (const part of splitSelectorTopLevelCommas(String(selectorList || ''))) {
    if (matchesSimpleToken(el, part)) return true;
  }
  return false;
}

function createFakeDomEnvironment(opts = {}) {
  const mutationObservers = new Set();

  class FakeEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
      this.cancelable = init.cancelable !== false;
      this.button = init.button ?? 0;
      this.ctrlKey = Boolean(init.ctrlKey);
      this.metaKey = Boolean(init.metaKey);
      this.shiftKey = Boolean(init.shiftKey);
      this.altKey = Boolean(init.altKey);
      this.clientX = init.clientX ?? 120;
      this.clientY = init.clientY ?? 140;
      this.key = init.key || '';
      this.data = init.data ?? null;
      this.origin = init.origin ?? '';
      this.source = init.source ?? null;
      this.inputType = init.inputType || '';
      this.defaultPrevented = false;
      this._stopped = false;
      this.target = null;
      this.currentTarget = null;
    }
    preventDefault() {
      if (this.cancelable) this.defaultPrevented = true;
    }
    stopPropagation() {
      this._stopped = true;
    }
  }

  function notifyMutations(record) {
    for (const obs of Array.from(mutationObservers)) {
      obs._deliver([record]);
    }
  }

  class FakeNode {
    constructor(nodeType) {
      this.nodeType = nodeType;
      this.parentNode = null;
      this.childNodes = [];
      this._listeners = new Map();
    }
    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }
    get firstChild() {
      return this.childNodes[0] || null;
    }
    get isConnected() {
      let cur = this;
      while (cur.parentNode) cur = cur.parentNode;
      return cur === doc || cur === doc.documentElement;
    }
    addEventListener(type, fn, optsOrCap = false) {
      const capture = typeof optsOrCap === 'boolean' ? optsOrCap : Boolean(optsOrCap?.capture);
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push({ fn, capture });
    }
    removeEventListener(type, fn, optsOrCap = false) {
      const capture = typeof optsOrCap === 'boolean' ? optsOrCap : Boolean(optsOrCap?.capture);
      const list = this._listeners.get(type);
      if (!list) return;
      this._listeners.set(
        type,
        list.filter((item) => !(item.fn === fn && item.capture === capture))
      );
    }
    dispatchEvent(ev) {
      if (!ev.target) ev.target = this;
      const chain = [];
      let cur = this;
      while (cur) {
        chain.push(cur);
        cur = cur.parentNode;
      }
      for (let i = chain.length - 1; i >= 0; i--) {
        if (ev._stopped) break;
        const node = chain[i];
        const list = node._listeners.get(ev.type) || [];
        for (const item of [...list]) {
          if (item.capture) {
            ev.currentTarget = node;
            item.fn.call(node, ev);
            if (ev._stopped) break;
          }
        }
      }
      const maxBubble = ev.bubbles ? chain.length : 1;
      for (let i = 0; i < maxBubble; i++) {
        if (ev._stopped) break;
        const node = chain[i];
        const list = node._listeners.get(ev.type) || [];
        for (const item of [...list]) {
          if (!item.capture) {
            ev.currentTarget = node;
            item.fn.call(node, ev);
            if (ev._stopped) break;
          }
        }
      }
      return !ev.defaultPrevented;
    }
  }

  class FakeTextNode extends FakeNode {
    constructor(text) {
      super(3);
      this._val = String(text ?? '');
    }
    get nodeValue() {
      return this._val;
    }
    set nodeValue(v) {
      this._val = String(v ?? '');
      notifyMutations({ type: 'characterData', target: this, addedNodes: [], removedNodes: [] });
    }
    get textContent() {
      return this._val;
    }
    set textContent(v) {
      this.nodeValue = v;
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }
  }

  class FakeFragment extends FakeNode {
    constructor() {
      super(11);
    }
    appendChild(node) {
      if (node.parentNode) node.parentNode.removeChild(node);
      node.parentNode = this;
      this.childNodes.push(node);
      return node;
    }
  }

  class FakeElement extends FakeNode {
    constructor(tagName) {
      super(1);
      this.tagName = String(tagName || 'DIV').toUpperCase();
      this._attrs = new Map();
      this.style = {};
      this.hidden = false;
      this.disabled = false;
      this.tabIndex = 0;
      this._rect = { left: 800, top: 60, width: 520, height: 760, x: 800, y: 60 };
      const self = this;
      const clsSet = new Set();
      this.classList = {
        _sync(str) {
          clsSet.clear();
          for (const t of String(str || '').split(/\s+/).filter(Boolean)) clsSet.add(t);
        },
        add(...toks) {
          for (const t of toks) if (t) clsSet.add(t);
          self._attrs.set('class', Array.from(clsSet).join(' '));
        },
        remove(...toks) {
          for (const t of toks) clsSet.delete(t);
          const s = Array.from(clsSet).join(' ');
          if (s) self._attrs.set('class', s);
          else self._attrs.delete('class');
        },
        contains(t) {
          return clsSet.has(t);
        },
      };
      if (this.tagName === 'IFRAME') {
        this._postedMessages = [];
        this.contentWindow = {
          postMessage: (msg, origin) => {
            this._postedMessages.push({ msg, origin });
          },
        };
      }
    }
    get id() { return this._attrs.get('id') || ''; }
    set id(v) { if (v) this.setAttribute('id', v); else this.removeAttribute('id'); }
    get className() { return this._attrs.get('class') || ''; }
    set className(v) { this.setAttribute('class', v); }
    get src() { return this._attrs.get('src') || ''; }
    set src(v) { this.setAttribute('src', v); }
    get title() { return this._attrs.get('title') || ''; }
    set title(v) { this.setAttribute('title', v); }
    get firstElementChild() { return this.childNodes.find((n) => n.nodeType === 1) || null; }
    get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
    get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
    set textContent(v) {
      for (const c of this.childNodes) c.parentNode = null;
      this.childNodes = [];
      if (v !== '' && v !== null && v !== undefined) {
        const tn = new FakeTextNode(String(v));
        tn.parentNode = this;
        this.childNodes.push(tn);
      }
    }
    get outerHTML() {
      const attrs = Array.from(this._attrs.entries())
        .map(([k, val]) => `${k}="${String(val).replace(/"/g, '&quot;')}"`)
        .join(' ');
      const open = attrs ? `<${this.tagName.toLowerCase()} ${attrs}>` : `<${this.tagName.toLowerCase()}>`;
      const inner = this.childNodes
        .map((c) => (c.nodeType === 1 ? c.outerHTML : c.nodeValue))
        .join('');
      return `${open}${inner}</${this.tagName.toLowerCase()}>`;
    }
    setAttribute(name, val) {
      const s = String(val);
      this._attrs.set(name, s);
      if (name === 'class') this.classList._sync(s);
      notifyMutations({ type: 'attributes', target: this, attributeName: name, addedNodes: [], removedNodes: [] });
    }
    getAttribute(name) { return this._attrs.has(name) ? this._attrs.get(name) : null; }
    hasAttribute(name) { return this._attrs.has(name); }
    removeAttribute(name) {
      this._attrs.delete(name);
      if (name === 'class') this.classList._sync('');
      notifyMutations({ type: 'attributes', target: this, attributeName: name, addedNodes: [], removedNodes: [] });
    }
    appendChild(node) {
      if (node.nodeType === 11) {
        const moved = [...node.childNodes];
        node.childNodes = [];
        for (const ch of moved) {
          ch.parentNode = this;
          this.childNodes.push(ch);
        }
        notifyMutations({ type: 'childList', target: this, addedNodes: moved, removedNodes: [] });
        return node;
      }
      if (node.parentNode) node.parentNode.removeChild(node);
      node.parentNode = this;
      this.childNodes.push(node);
      notifyMutations({ type: 'childList', target: this, addedNodes: [node], removedNodes: [] });
      return node;
    }
    insertBefore(newNode, refNode) {
      const idx = this.childNodes.indexOf(refNode);
      if (idx === -1) throw new Error("NotFoundError: Failed to execute 'insertBefore' on 'Node'");
      if (newNode.nodeType === 11) {
        const moved = [...newNode.childNodes];
        newNode.childNodes = [];
        for (const ch of moved) ch.parentNode = this;
        this.childNodes.splice(idx, 0, ...moved);
        notifyMutations({ type: 'childList', target: this, addedNodes: moved, removedNodes: [] });
        return newNode;
      }
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      newNode.parentNode = this;
      this.childNodes.splice(idx, 0, newNode);
      notifyMutations({ type: 'childList', target: this, addedNodes: [newNode], removedNodes: [] });
      return newNode;
    }
    replaceChild(newNode, oldNode) {
      const idx = this.childNodes.indexOf(oldNode);
      if (idx === -1) throw new Error("NotFoundError: Failed to execute 'replaceChild' on 'Node'");
      oldNode.parentNode = null;
      if (newNode.nodeType === 11) {
        const moved = [...newNode.childNodes];
        newNode.childNodes = [];
        for (const ch of moved) ch.parentNode = this;
        this.childNodes.splice(idx, 1, ...moved);
        notifyMutations({ type: 'childList', target: this, addedNodes: moved, removedNodes: [oldNode] });
        return oldNode;
      }
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      newNode.parentNode = this;
      this.childNodes.splice(idx, 1, newNode);
      notifyMutations({ type: 'childList', target: this, addedNodes: [newNode], removedNodes: [oldNode] });
      return oldNode;
    }
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx === -1) throw new Error("NotFoundError: Failed to execute 'removeChild' on 'Node'");
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
      notifyMutations({ type: 'childList', target: this, addedNodes: [], removedNodes: [child] });
      return child;
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }
    normalize() {
      const merged = [];
      for (const ch of this.childNodes) {
        if (ch.nodeType === 3 && merged.length && merged[merged.length - 1].nodeType === 3) {
          merged[merged.length - 1]._val += ch._val;
          ch.parentNode = null;
        } else {
          merged.push(ch);
        }
      }
      this.childNodes = merged;
    }
    matches(sel) { return matchesSelectorList(this, sel); }
    querySelectorAll(sel) {
      const hits = [];
      const walk = (n) => {
        for (const ch of n.childNodes) {
          if (ch.nodeType === 1) {
            if (matchesSelectorList(ch, sel)) hits.push(ch);
            walk(ch);
          }
        }
      };
      walk(this);
      return hits;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    getBoundingClientRect() { return { ...this._rect }; }
    focus() { doc.activeElement = this; }
    click() {
      const ev = new FakeEvent('click', { bubbles: true, cancelable: true, button: 0 });
      this.dispatchEvent(ev);
    }
  }

  class FakeMutationObserver {
    constructor(cb) {
      this._cb = cb;
      this._opts = null;
      this._target = null;
    }
    observe(target, options = {}) {
      this._target = target;
      this._opts = options;
      mutationObservers.add(this);
    }
    disconnect() { mutationObservers.delete(this); }
    _deliver(records) {
      if (!this._opts) return;
      const filtered = records.filter((r) => {
        if (r.type === 'attributes') {
          if (!this._opts.attributes) return false;
          if (this._target && r.target !== this._target && !this._opts.subtree) return false;
          if (Array.isArray(this._opts.attributeFilter) && !this._opts.attributeFilter.includes(r.attributeName)) {
            return false;
          }
          return true;
        }
        return Boolean(this._opts.childList || this._opts.characterData);
      });
      if (filtered.length) this._cb(filtered);
    }
  }

  const doc = new FakeNode(9);
  doc.hidden = false;
  doc.documentElement = new FakeElement('HTML');
  doc.documentElement.parentNode = doc;
  doc.childNodes.push(doc.documentElement);
  doc.head = new FakeElement('HEAD');
  doc.body = new FakeElement('BODY');
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  doc.activeElement = doc.body;

  doc.createElement = (tag) => new FakeElement(tag);
  doc.createTextNode = (txt) => new FakeTextNode(txt);
  doc.createDocumentFragment = () => new FakeFragment();
  doc.querySelectorAll = (sel) => doc.documentElement.querySelectorAll(sel);
  doc.querySelector = (sel) => doc.documentElement.querySelector(sel);
  doc.getElementById = (id) => doc.querySelector(`#${id}`);

  let clipboardText = '';
  let selectionText = '';
  let mockCaretHit = null;

  const win = new FakeNode(9);
  win.document = doc;
  win.innerWidth = 1440;
  win.innerHeight = 900;
  win.location = opts.location || {
    href: 'https://127.0.0.1:1714/c/11111111-2222-4333-8444-555555555555',
    pathname: '/c/11111111-2222-4333-8444-555555555555',
    search: '',
  };
  win.Event = FakeEvent;
  win.InputEvent = FakeEvent;
  win.MutationObserver = FakeMutationObserver;

  if (opts.enableCssHighlights) {
    win.Highlight = class FakeHighlight extends Set {};
    win.CSS = { highlights: new Map() };
    doc.createRange = () => ({
      startContainer: null,
      startOffset: 0,
      endContainer: null,
      endOffset: 0,
      setStart(n, o) { this.startContainer = n; this.startOffset = o; },
      setEnd(n, o) { this.endContainer = n; this.endOffset = o; },
      getClientRects() {
        return [{ left: 10, top: 10, right: 500, bottom: 40 }];
      },
    });
    doc.caretRangeFromPoint = () => mockCaretHit;
  }

  win.navigator = {
    clipboard: {
      writeText: async (txt) => { clipboardText = String(txt); },
    },
  };
  win.getSelection = () => ({ toString: () => selectionText });

  const externalOpened = [];
  const revealedFiles = [];
  const rpcCalls = [];

  win.electronNative = {
    openExternal: async (target) => { externalOpened.push(target); },
    revealInFilePicker: async (target) => { revealedFiles.push(target); },
    ...(opts.wcvBrowser ? { wcvBrowser: opts.wcvBrowser } : {}),
  };

  win.__agPrismOmniCall = (jsonStr) => {
    const req = JSON.parse(jsonStr);
    rpcCalls.push(req);
    if (typeof opts.onRpc === 'function') {
      const reply = opts.onRpc(req);
      if (reply !== undefined) {
        queueMicrotask(() => {
          win.__agPrismOmniResolve?.(req.id, reply);
        });
      }
    }
  };

  return {
    window: win,
    document: doc,
    FakeEvent,
    externalOpened,
    revealedFiles,
    rpcCalls,
    getClipboard: () => clipboardText,
    setSelection: (txt) => { selectionText = txt; },
    setCaretHit: (node, offset) => {
      mockCaretHit = node ? { startContainer: node, startOffset: offset } : null;
    },
  };
}

// Mounts a realistic Antigravity `#root` React Fiber with Redux `store` (`sidePanel` + `sidePanelV2`) & optional `browserCtx`
function mountMockHostRoot(document, { withBrowserCtx = true, withV2 = true, overviewOpen = false } = {}) {
  const cascadeId = '11111111-2222-4333-8444-555555555555';
  const dispatched = [];
  const state = {
    multiConvoLayout: {
      rootNode: { type: 'pane', id: 'pane-1', cascadeId },
      focusedPaneId: 'pane-1',
    },
    sidePanel: {
      conversationPanes: {
        [cascadeId]: { tabs: [], activeTabId: 'overview', isPaneOpen: false },
      },
    },
    ...(withV2
      ? {
          sidePanelV2: {
            conversationPanes: {
              [cascadeId]: { tabs: [], activeTabId: undefined },
            },
            overviewPanelOpen: { [cascadeId]: overviewOpen },
          },
        }
      : {}),
  };

  const store = {
    getState: () => state,
    dispatch: (action) => {
      dispatched.push(action);
      const { type, payload } = action || {};
      if (type === 'sidePanel/setSidePanelOpen' && (payload?.panelScope || payload?.treeId)?.kind === 'cascadeId') {
        const cid = (payload.panelScope || payload.treeId).cascadeId;
        state.sidePanel.conversationPanes[cid] ??= { tabs: [], isPaneOpen: false };
        state.sidePanel.conversationPanes[cid].isPaneOpen = Boolean(payload.isOpen);
      } else if (type === 'sidePanelV2/setOverviewPanelOpen' && payload?.cascadeId) {
        state.sidePanelV2.overviewPanelOpen[payload.cascadeId] = Boolean(payload.open);
      } else if (type === 'sidePanelV2/setContent' && (payload?.panelScope || payload?.treeId)?.kind === 'cascadeId') {
        const cid = (payload.panelScope || payload.treeId).cascadeId;
        const pane = (state.sidePanelV2.conversationPanes[cid] ??= { tabs: [] });
        const idx = pane.tabs.findIndex((t) => t.id === payload.tabId);
        const tabObj = { id: payload.tabId, content: payload.content, isPreview: false };
        if (idx >= 0) pane.tabs[idx] = tabObj;
        else pane.tabs.push(tabObj);
        if (!payload.background) pane.activeTabId = payload.tabId;
      } else if (type === 'sidePanelV2/setActiveTab' && (payload?.panelScope || payload?.treeId)?.kind === 'cascadeId') {
        const pane = state.sidePanelV2.conversationPanes[(payload.panelScope || payload.treeId).cascadeId];
        if (pane) pane.activeTabId = payload.tabId;
      } else if (type === 'sidePanel/setContent' && payload?.treeId?.kind === 'cascadeId') {
        const cid = payload.treeId.cascadeId;
        const pane = (state.sidePanel.conversationPanes[cid] ??= { tabs: [] });
        const idx = pane.tabs.findIndex((t) => t.id === payload.tabId);
        const tabObj = { id: payload.tabId, content: payload.content, isPreview: false };
        if (idx >= 0) pane.tabs[idx] = tabObj;
        else pane.tabs.push(tabObj);
        if (!payload.background) pane.activeTabId = payload.tabId;
      }
      return action;
    },
  };

  const contextCalls = [];
  const browserCtxNode = withBrowserCtx
    ? {
        memoizedProps: {
          value: {
            isBrowserPaneAvailable: true,
            getTargetTreeId: () => ({ kind: 'cascadeId', cascadeId }),
            openUrlInBrowserPane: (url, opts = {}) => {
              contextCalls.push({ url, opts });
              const tabId = opts.preferredTabId || `browser__native_${contextCalls.length}`;
              const target = withV2 ? 'sidePanelV2/setContent' : 'sidePanel/setContent';
              store.dispatch({
                type: target,
                payload: {
                  treeId: opts.targetTreeId || { kind: 'cascadeId', cascadeId },
                  tabId,
                  keepOpen: true,
                  background: false,
                  content: {
                    type: 'customView',
                    customView: {
                      customPaneKey: 'browser',
                      serializedInputs: JSON.stringify({ tabId, initialUrl: url, entryUrl: url }),
                    },
                  },
                },
              });
              return true;
            },
          },
        },
        child: null,
        sibling: null,
      }
    : null;

  const rootEl = document.createElement('div');
  rootEl.id = 'root';
  rootEl.__reactContainer$test = {
    memoizedProps: { store },
    child: browserCtxNode,
    sibling: null,
  };
  document.body.appendChild(rootEl);

  return { rootEl, store, state, dispatched, contextCalls, cascadeId };
}

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 18));
}

// ── 1. Pure Parsers, Stable Hash & Path Utilities ───────────────────────────
test('URI decoding, line range parsing, relative path calculation, stable hash & preview kind mapping', () => {
  const winParsed = omniMod.parseFileUriToPath(
    'file:///d%3A/projects/prism-app/src/main.tsx#L18-L42'
  );
  assert.equal(winParsed.filePath, 'd:\\projects\\prism-app\\src\\main.tsx');
  assert.equal(winParsed.lineStart, 18);
  assert.equal(winParsed.lineEnd, 42);

  const posixParsed = omniMod.parseFileUriToPath('file:///opt/work/demo/report.csv:95:4');
  assert.equal(posixParsed.filePath, '/opt/work/demo/report.csv');
  assert.equal(posixParsed.lineStart, 95);
  assert.equal(posixParsed.lineEnd, null);

  const ideScheme = omniMod.parseFileUriToPath('antigravity-ide://file/d:/projects/prism-app/README.md#L7');
  assert.equal(ideScheme.filePath, 'd:\\projects\\prism-app\\README.md');
  assert.equal(ideScheme.lineStart, 7);

  assert.equal(
    omniMod.computeRelativePath('D:\\projects\\prism-app\\src\\ui\\card.ts#L10-L20', 'd:/projects/prism-app'),
    'src/ui/card.ts#L10-L20'
  );
  assert.equal(omniMod.shortStableHash('assets/intro.mp4'), omniMod.shortStableHash('assets/intro.mp4'));
  assert.notEqual(omniMod.shortStableHash('assets/intro.mp4'), omniMod.shortStableHash('assets/outro.mp4'));
  assert.equal(omniMod.detectPreviewKind('/media/demo.mp4'), 'video');
  assert.equal(omniMod.detectPreviewKind('/media/voice.wav'), 'audio');
  assert.equal(omniMod.detectPreviewKind('/media/icon.svg'), 'svg');
  assert.equal(omniMod.detectPreviewKind('/media/data.jsonl'), 'table');
  assert.equal(omniMod.detectPreviewKind('/media/mono.woff2'), 'font');
  assert.equal(omniMod.detectPreviewKind('/media/page.html'), 'html');
  assert.equal(omniMod.detectPreviewKind('/media/spec.pdf'), 'pdf');
});

// ── 2. Native Host Browser Tab Routing (Yields Host `<a href>`, Handles `.ag-prism-thought-overlay a` & Bare Links) ─
test('yields host-native http(s) <a href> to Antigravity v2.33.0+ router, while routing .ag-prism-thought-overlay links with Ctrl/Cmd inversion & zero .ag-omni-dock', async () => {
  const env = createFakeDomEnvironment();
  const { window, document, FakeEvent, externalOpened } = env;
  const host = mountMockHostRoot(document, { withBrowserCtx: true, withV2: true, overviewOpen: true });

  // Plant a stale legacy `.ag-omni-dock` and polluted `mainPane.style.flex` to verify automatic cleanup!
  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  const mainPane = document.createElement('div');
  mainPane.style.flex = '1 1 0%';
  mainPane.style.minWidth = '320px';
  const staleDock = document.createElement('aside');
  staleDock.className = 'ag-omni-dock';
  staleDock.setAttribute('data-testid', 'ag-omni-dock');
  auxSplit.appendChild(mainPane);
  auxSplit.appendChild(staleDock);

  const resp = document.createElement('div');
  resp.setAttribute('data-testid', 'planner-response-text');

  // Host-native Markdown `<a href>` (must yield 100% to Antigravity's native `defaultLinkOpenTarget` & `S4a` menu!)
  const hostLink = document.createElement('a');
  hostLink.setAttribute('href', 'https://antigravity.google/docs');
  hostLink.textContent = 'Host Native Link';
  resp.appendChild(hostLink);

  // Prism-owned `.ag-prism-thought-overlay` link (no host React `uB()` hook -> handled by Omni!)
  const thoughtOverlay = document.createElement('div');
  thoughtOverlay.className = 'ag-prism-thought-overlay';
  const link = document.createElement('a');
  link.setAttribute('href', 'https://github.com/org/repo');
  link.textContent = 'GitHub Repo';
  thoughtOverlay.appendChild(link);
  resp.appendChild(thoughtOverlay);

  const dlLink = document.createElement('a');
  dlLink.setAttribute('href', 'https://example.org/release.zip');
  dlLink.setAttribute('download', 'release.zip');
  dlLink.textContent = 'Download ZIP';
  thoughtOverlay.appendChild(dlLink);

  mainPane.appendChild(resp);
  document.body.appendChild(auxSplit);

  const client = omniMod.createOmniClient({ window, document });
  client.sync(
    { omniModule: 'on', linkTarget: 'builtin' },
    { baseUrl: 'http://127.0.0.1:43999', token: 'tok123' }
  );

  // Legacy `.ag-omni-dock` is purged immediately on `sync()` and `mainPane` flex is healed!
  assert.equal(document.querySelector('.ag-omni-dock'), null);
  assert.equal(mainPane.style.flex, '');
  assert.equal(mainPane.style.flexGrow, '1');
  assert.equal(mainPane.style.minWidth, '300px');

  // Host-native `<a href="https://...">` left-click AND right-click MUST NOT be intercepted!
  const hostClickEv = new FakeEvent('click', { bubbles: true, cancelable: true, button: 0 });
  hostLink.dispatchEvent(hostClickEv);
  assert.equal(hostClickEv.defaultPrevented, false, 'Must yield host-native <a href> left-click to official router');
  assert.equal(host.contextCalls.length, 0);

  const hostCtxEv = new FakeEvent('contextmenu', { bubbles: true, cancelable: true });
  hostLink.dispatchEvent(hostCtxEv);
  assert.equal(hostCtxEv.defaultPrevented, false, 'Must yield host-native <a href> right-click to official S4a menu');
  assert.equal(document.querySelector('[data-testid="ag-omni-context-menu"]'), null);

  // `<a download>` must NOT be intercepted even inside `.ag-prism-thought-overlay`
  const dlEv = new FakeEvent('click', { bubbles: true, cancelable: true, button: 0 });
  dlLink.dispatchEvent(dlEv);
  assert.equal(dlEv.defaultPrevented, false);

  // `.ag-prism-thought-overlay` link opens via host React Context `openUrlInBrowserPane` with ZERO `.ag-omni-dock`!
  const clickEv1 = new FakeEvent('click', { bubbles: true, cancelable: true, button: 0 });
  link.dispatchEvent(clickEv1);
  await flushMicrotasks();

  assert.equal(clickEv1.defaultPrevented, true);
  assert.equal(externalOpened.length, 0);
  assert.equal(document.querySelector('.ag-omni-dock'), null, 'Must NEVER create rogue .ag-omni-dock');
  assert.equal(host.contextCalls.length, 1);
  assert.equal(host.contextCalls[0].url, 'https://github.com/org/repo');
  assert.equal(host.state.sidePanel.conversationPanes[host.cascadeId].isPaneOpen, true);
  assert.equal(host.state.sidePanelV2.overviewPanelOpen[host.cascadeId], false);
  assert.equal(client.getState().lastOpenedTab?.method, 'context');

  // Ctrl+Click inverts to external system browser
  link.dispatchEvent(new FakeEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true }));
  await flushMicrotasks();
  assert.deepEqual(externalOpened, ['https://github.com/org/repo']);

  // Switch linkTarget to 'external': plain click opens external, Meta+Click opens native host tab
  client.sync({ linkTarget: 'external' });
  link.dispatchEvent(new FakeEvent('click', { bubbles: true, cancelable: true, button: 0 }));
  await flushMicrotasks();
  assert.equal(externalOpened.length, 2);

  link.setAttribute('href', 'https://github.com/org/repo/pulls');
  link.dispatchEvent(new FakeEvent('click', { bubbles: true, cancelable: true, button: 0, metaKey: true }));
  await flushMicrotasks();
  assert.equal(host.contextCalls.length, 2);
  assert.equal(host.contextCalls[1].url, 'https://github.com/org/repo/pulls');

  client.destroy();
});

// ── 3. Direct Redux `sidePanelV2` Fallback Dispatch & Title Synchronization ──
test('falls back to Redux sidePanelV2/setContent + setActiveTab when React Context is absent and sets friendly pageTitle', async () => {
  const env = createFakeDomEnvironment();
  const { window, document } = env;
  const host = mountMockHostRoot(document, { withBrowserCtx: false, withV2: true });

  const client = omniMod.createOmniClient({ window, document });
  client.sync(
    { omniModule: 'on', linkTarget: 'builtin' },
    { baseUrl: 'http://127.0.0.1:43999', token: 'tok_rdx' }
  );

  await client.openUrl('https://developer.mozilla.org/en-US/docs/Web', 'builtin');
  assert.equal(client.getState().lastOpenedTab?.method, 'redux');
  assert.equal(host.state.sidePanel.conversationPanes[host.cascadeId].isPaneOpen, true);

  const v2SetContent = host.dispatched.find((a) => a.type === 'sidePanelV2/setContent');
  const v2SetActive = host.dispatched.find((a) => a.type === 'sidePanelV2/setActiveTab');
  assert.deepEqual(v2SetContent?.payload?.panelScope, { kind: 'cascadeId', cascadeId: host.cascadeId });
  assert.deepEqual(v2SetActive?.payload?.panelScope, { kind: 'cascadeId', cascadeId: host.cascadeId });

  const paneTabs = host.state.sidePanelV2.conversationPanes[host.cascadeId].tabs;
  assert.equal(paneTabs.length, 1);
  assert.equal(paneTabs[0].content.type, 'customView');
  assert.equal(paneTabs[0].content.customView.customPaneKey, 'browser');
  const parsedWebInputs = JSON.parse(paneTabs[0].content.customView.serializedInputs);
  assert.equal(parsedWebInputs.initialUrl, 'https://developer.mozilla.org/en-US/docs/Web');

  // Opening a local file routes directly to native host `fileView` (0 browser address bar!) with `file__<uri>` tab id
  await client.openFile('/workspace/demo/video/preview.mp4', { lineStart: 12, lineEnd: 24 });
  assert.equal(paneTabs.length, 2);
  const fileTab = paneTabs[1];
  assert.equal(fileTab.id, 'file__file:///workspace/demo/video/preview.mp4');
  assert.equal(fileTab.content.type, 'fileView');
  assert.equal(fileTab.content.fileView.fileUri, 'file:///workspace/demo/video/preview.mp4');
  assert.equal(client.getState().lastOpenedTab?.method, 'fileView');

  // Re-opening the same file reuses the exact same `fileView` tab without tab bloat!
  await client.openFile('/workspace/demo/video/preview.mp4');
  assert.equal(paneTabs.length, 2);

  client.destroy();
});

// ── 4. Right-Click Menu, Thought Code Chips, Composer @Mention & Aux Origin-Locked Sync ─
test('right-clicking file pills & thought code chips opens native workbench tab, reveals, inserts @mention, and locks Aux postMessage origin', async () => {
  const env = createFakeDomEnvironment({
    onRpc(req) {
      if (req.action === 'getServerInfo') {
        return { ok: true, baseUrl: 'http://127.0.0.1:45120', token: 'sec_tok_99' };
      }
      if (req.action === 'resolvePath') {
        return {
          ok: true,
          exists: true,
          absPath: '/projects/demo/assets/intro.mp4',
          relPath: 'assets/intro.mp4',
        };
      }
      return { ok: true };
    },
  });
  const { window, document, FakeEvent, revealedFiles, getClipboard } = env;
  const host = mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  document.documentElement.setAttribute('data-ag-cs-theme', 'dark');
  document.documentElement.setAttribute('data-ag-cs-palette', 'obsidian');
  document.documentElement.setAttribute('data-ag-cs-accent', 'cobalt');
  document.documentElement.setAttribute('data-ag-cs-lang', 'zh-CN');

  const composerBox = document.createElement('div');
  composerBox.setAttribute('data-testid', 'agent-input-box');
  const ce = document.createElement('div');
  ce.setAttribute('contenteditable', 'true');
  ce.textContent = '请检查这个视频';
  composerBox.appendChild(ce);
  document.body.appendChild(composerBox);

  const pill = document.createElement('button');
  pill.className = 'inline-pill';
  pill.setAttribute('data-uri', 'file:///projects/demo/assets/intro.mp4');
  pill.setAttribute('title', '/projects/demo/assets/intro.mp4');
  pill.textContent = 'intro.mp4';
  document.body.appendChild(pill);

  const thoughtCode = document.createElement('code');
  thoughtCode.className = 'ag-prism-thought-code';
  thoughtCode.textContent = 'vendor/omni-viewer/omni-server.mjs#L114';
  document.body.appendChild(thoughtCode);
  const tcMeta = omniMod.extractTargetMeta(thoughtCode);
  assert.equal(tcMeta?.kind, 'file');
  assert.equal(tcMeta?.filePath, 'vendor/omni-viewer/omni-server.mjs');
  assert.equal(tcMeta?.lineStart, 114);

  // Also mount host strip with [data-testid="more-actions-overflow"] + native Aux `binary-file-no-preview` view
  const strip = document.createElement('div');
  strip.setAttribute('data-side-panel-strip', 'true');
  const overflowBtn = document.createElement('button');
  overflowBtn.setAttribute('data-testid', 'more-actions-overflow');
  strip.appendChild(overflowBtn);
  document.body.appendChild(strip);

  const binShell = document.createElement('div');
  binShell.className = 'relative h-full w-full';
  const binLeaf = document.createElement('div');
  binLeaf.setAttribute('data-testid', 'binary-file-no-preview');
  binLeaf.setAttribute('data-file-uri', 'file:///projects/demo/assets/intro.mp4');
  binShell.appendChild(binLeaf);
  document.body.appendChild(binShell);

  const client = omniMod.createOmniClient({ window, document });
  client.sync({ omniModule: 'on' });

  // Composer editable area is never hijacked
  const ceCtx = new FakeEvent('contextmenu', { bubbles: true, cancelable: true });
  ce.dispatchEvent(ceCtx);
  assert.equal(ceCtx.defaultPrevented, false);

  // Right-click `.inline-pill` -> insert @mention -> reveal -> copy-rel-path -> open-preview (in native host tab!)
  pill.dispatchEvent(new FakeEvent('contextmenu', { bubbles: true, cancelable: true }));
  document.querySelector('[data-omni-action="insert-mention"]').click();
  assert.match(ce.textContent, /^请检查这个视频 @[A-Za-z0-9_./-]*intro\.mp4 $/);

  pill.dispatchEvent(new FakeEvent('contextmenu', { bubbles: true, cancelable: true }));
  document.querySelector('[data-omni-action="reveal-folder"]').click();
  await flushMicrotasks();
  assert.equal(revealedFiles.length, 1);

  pill.dispatchEvent(new FakeEvent('contextmenu', { bubbles: true, cancelable: true }));
  document.querySelector('[data-omni-action="copy-rel-path"]').click();
  await flushMicrotasks();
  assert.equal(getClipboard(), 'assets/intro.mp4');

  pill.dispatchEvent(new FakeEvent('contextmenu', { bubbles: true, cancelable: true }));
  document.querySelector('[data-omni-action="open-preview"]').click();
  await flushMicrotasks();

  const paneTabs = host.state.sidePanelV2.conversationPanes[host.cascadeId].tabs;
  assert.equal(paneTabs.length, 1);
  assert.equal(paneTabs[0].content.type, 'fileView');
  assert.equal(paneTabs[0].content.fileView.fileUri, 'file:///projects/demo/assets/intro.mp4');

  // Inline Aux switcher mounts in #ag-prism-aux-portal (zero React DOM mutation) & frameless header toggle mounts before overflowBtn
  const auxLayer = document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
  assert.ok(auxLayer, 'Aux layer must mount inside #ag-prism-aux-portal');
  assert.equal(auxLayer.querySelector('.ag-omni-aux-bar'), null, 'Old .ag-omni-aux-bar must be completely removed');
  assert.equal(binShell.children.length, 1, 'React container binShell must keep exact original child count');
  assert.equal(binShell.hasAttribute('data-omni-aux-mounted'), false, 'React container must not receive data-omni-aux-mounted');
  assert.equal(binLeaf.hasAttribute('data-omni-aux-mounted'), false);
  const toggleBtn = strip.querySelector('[data-testid="ag-omni-aux-toggle"]');
  assert.ok(toggleBtn, 'Frameless toggle icon must mount in side-panel strip before more-actions-overflow');
  assert.equal(strip.children[0], toggleBtn);
  assert.equal(strip.children[1], overflowBtn);
  toggleBtn.click();
  await flushMicrotasks();

  const auxIframe = auxLayer.querySelector('[data-testid="ag-omni-aux-iframe"]');
  assert.ok(auxIframe);
  assert.equal(auxIframe._postedMessages.at(-1).origin, 'http://127.0.0.1:45120');

  const countBeforeSpoof = auxIframe._postedMessages.length;
  window.dispatchEvent(
    new FakeEvent('message', {
      data: { type: 'ag-prism-workbench-ready' },
      origin: 'https://evil.example.com',
      source: auxIframe.contentWindow,
    })
  );
  assert.equal(auxIframe._postedMessages.length, countBeforeSpoof);

  window.dispatchEvent(
    new FakeEvent('message', {
      data: { type: 'ag-prism-workbench-ready' },
      origin: 'http://127.0.0.1:45120',
      source: auxIframe.contentWindow,
    })
  );
  assert.equal(auxIframe._postedMessages.length, countBeforeSpoof + 1);

  client.destroy();
});

// ── 5a. HS-2 Zero-DOM-Mutation `CSS.highlights` Engine (React 19 Safe!) ──────
test('CSS.highlights engine highlights bare URLs & paths with ZERO TextNode splitting so React removeChild never throws', async () => {
  const env = createFakeDomEnvironment({ enableCssHighlights: true });
  const { window, document, FakeEvent, setCaretHit } = env;
  const host = mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const resp = document.createElement('div');
  resp.setAttribute('data-testid', 'planner-response-text');

  const streamingPara = document.createElement('p');
  streamingPara.setAttribute('data-ag-cs-spark-streaming', '1');
  streamingPara.textContent = 'Streaming https://partial.example.org';
  resp.appendChild(streamingPara);

  const para = document.createElement('p');
  const origTextNode = document.createTextNode(
    'Check https://docs.example.com/api(v2)。 Also src/core/engine.ts#L15-L30!'
  );
  para.appendChild(origTextNode);
  resp.appendChild(para);
  document.body.appendChild(resp);

  const client = omniMod.createOmniClient({ window, document });
  client.sync({ omniModule: 'on', linkTarget: 'builtin' }, { baseUrl: 'http://127.0.0.1:47000', token: 'tok_hl' });

  assert.equal(client.getState().highlightMode, 'css-highlights');
  assert.equal(para.childNodes.length, 1);
  assert.equal(para.firstChild, origTextNode);
  assert.equal(document.querySelectorAll('.ag-omni-autolink').length, 0);

  const urlHl = window.CSS.highlights.get('ag-omni-url');
  const pathHl = window.CSS.highlights.get('ag-omni-path');
  assert.equal(urlHl.size, 1);
  assert.equal(pathHl.size, 1);

  setCaretHit(origTextNode, 10);
  para.dispatchEvent(new FakeEvent('mousemove', { bubbles: true, clientX: 80, clientY: 20 }));
  assert.equal(para.getAttribute('data-ag-omni-hover-token'), '1');
  assert.equal(document.documentElement.hasAttribute('data-ag-omni-hover-token'), false, 'Hover token cursor must be scoped to local element, never <html>');

  // Left-clicking at token coordinates opens native host Browser Tab
  para.dispatchEvent(new FakeEvent('click', { bubbles: true, cancelable: true, button: 0, clientX: 80, clientY: 20 }));
  await flushMicrotasks();
  assert.equal(host.contextCalls.at(-1)?.url, 'https://docs.example.com/api(v2)');

  // Right-clicking at file path coordinates opens file context menu
  setCaretHit(origTextNode, 52);
  para.dispatchEvent(new FakeEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 20 }));
  assert.ok(document.querySelector('[data-testid="ag-omni-context-menu"]'));

  // Simulate React 19 `commitDeletion` removing original `HostText` node -> ZERO `NotFoundError`!
  assert.doesNotThrow(() => para.removeChild(origTextNode));

  client.destroy();
  assert.equal(window.CSS.highlights.size, 0);
});

// ── 5b. Fallback `<span>` Linkifier (Headless Environments Without CSS.highlights) ─
test('fallback span linkifier works when CSS.highlights is unavailable and strictly skips pre/code/composer/thought-overlay', () => {
  const env = createFakeDomEnvironment({ enableCssHighlights: false });
  const { window, document } = env;

  const resp = document.createElement('div');
  resp.setAttribute('data-testid', 'planner-response-text');

  const para = document.createElement('p');
  para.textContent =
    '(See https://docs.example.com/api(v2))。 Also check localhost:5173/health and src/core/engine.ts#L15-L30!';

  const pre = document.createElement('pre');
  const code = document.createElement('code');
  code.textContent = 'const url = "https://do-not-touch.example.com"; // src/secret/raw.ts';
  pre.appendChild(code);

  const thoughtOverlay = document.createElement('div');
  thoughtOverlay.className = 'ag-prism-thought-overlay';
  thoughtOverlay.textContent = 'Translated thought mentioning https://skip-thought.example.com and lib/a.js';

  resp.appendChild(para);
  resp.appendChild(pre);
  resp.appendChild(thoughtOverlay);
  document.body.appendChild(resp);

  const client = omniMod.createOmniClient({ window, document });
  client.sync({ omniModule: 'on' });

  assert.equal(client.getState().highlightMode, 'span-fallback');
  const autolinks = para.querySelectorAll('.ag-omni-autolink');
  assert.equal(autolinks.length, 3);
  assert.equal(autolinks[0].getAttribute('data-omni-url'), 'https://docs.example.com/api(v2)');
  assert.equal(autolinks[1].getAttribute('data-omni-url'), 'http://localhost:5173/health');
  assert.equal(autolinks[2].getAttribute('data-omni-path'), 'src/core/engine.ts');

  assert.equal(pre.querySelectorAll('.ag-omni-autolink').length, 0);
  assert.equal(thoughtOverlay.querySelectorAll('.ag-omni-autolink').length, 0);

  client.sync({ omniModule: 'off' });
  assert.equal(document.querySelectorAll('.ag-omni-autolink').length, 0);
  assert.equal(
    para.textContent,
    '(See https://docs.example.com/api(v2))。 Also check localhost:5173/health and src/core/engine.ts#L15-L30!'
  );
  client.destroy();
});

// ── 6. Mermaid `#raw=` Native Tab Zoom + Real Host Aux Selectors + Re-Entrant Sync ─
test('Mermaid zoom opens native Browser Tab with #raw=<svg> hash, decorates real host Aux selectors, and supports re-entrant sync', async () => {
  const env = createFakeDomEnvironment();
  const { window, document } = env;
  const host = mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const mermaidWrap = document.createElement('div');
  mermaidWrap.className = 'mermaid';
  const svg = document.createElement('svg');
  svg.setAttribute('id', 'mermaid-diagram-1');
  svg.setAttribute('viewBox', '0 0 200 100');
  mermaidWrap.appendChild(svg);
  document.body.appendChild(mermaidWrap);

  const stripM = document.createElement('div');
  stripM.setAttribute('data-side-panel-strip', 'true');
  const overflowM = document.createElement('button');
  overflowM.setAttribute('data-testid', 'more-actions-overflow');
  stripM.appendChild(overflowM);
  document.body.appendChild(stripM);

  const binShell = document.createElement('div');
  binShell.className = 'relative h-full w-full';
  const binLeaf = document.createElement('div');
  binLeaf.setAttribute('data-testid', 'binary-file-no-preview');
  binLeaf.__reactFiber$mock = {
    return: { memoizedProps: { fileUri: 'file:///projects/demo/fonts/JetBrainsMono.woff2' } },
  };
  binShell.appendChild(binLeaf);
  document.body.appendChild(binShell);

  const csvBox = document.createElement('div');
  csvBox.setAttribute('data-testid', 'csv-file-viewer');
  csvBox.__reactFiber$mock = { return: { key: 'file:///projects/demo/data/bench.tsv', memoizedProps: {} } };
  document.body.appendChild(csvBox);

  const normalVideoShell = document.createElement('div');
  normalVideoShell.className = 'relative h-full w-full';
  normalVideoShell.__reactFiber$mock = { return: { memoizedProps: { fileUri: 'file:///projects/demo/media/clip-80mb.mp4' } } };
  normalVideoShell.appendChild(document.createElement('video'));
  document.body.appendChild(normalVideoShell);

  const client = omniMod.createOmniClient({ window, document });
  client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46000', token: 'tok_mmd' });

  const zoomBtn = mermaidWrap.querySelector('[data-testid="ag-omni-mermaid-zoom"]');
  assert.ok(zoomBtn);
  zoomBtn.click();
  await flushMicrotasks();

  const paneTabs = host.state.sidePanelV2.conversationPanes[host.cascadeId].tabs;
  assert.equal(paneTabs.length, 1);
  assert.equal(paneTabs[0].id, 'prism-omni__mermaid');
  const mmdInputs = JSON.parse(paneTabs[0].content.customView.serializedInputs);
  assert.match(mmdInputs.initialUrl, /^http:\/\/127\.0\.0\.1:46000\/viewer\?token=tok_mmd.*kind=mermaid/);
  assert.match(decodeURIComponent(mmdInputs.initialUrl), /#raw=<svg id="mermaid-diagram-1"/);

  const auxLayers = document.querySelectorAll('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
  assert.equal(auxLayers.length, 1, 'Only unsupported binary-file-no-preview must get an Omni rescue layer in portal');
  assert.ok(stripM.querySelector('[data-testid="ag-omni-aux-toggle"]'), 'Unsupported binary-file-no-preview must mount header toggle');
  assert.equal(binShell.children.length, 1, 'React binShell must not be mutated');
  assert.equal(csvBox.querySelectorAll('[data-testid="ag-omni-aux-toggle"]').length, 0, 'Must yield native csv-file-viewer');
  assert.equal(normalVideoShell.querySelectorAll('[data-testid="ag-omni-aux-toggle"]').length, 0, 'Must yield native <=200MB <video>');

  client.destroy();
  client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46000', token: 'tok_mmd' });
  assert.equal(client.getState().enabled, true);
  client.destroy();
});

// ── 6b. #236/#241 >20MB Video Host Error Auto-Takeover & Same-Slot File Switch ─
test('auto-replaces host >20MB File Pane error (UHc without data-testid) with inline streaming viewer and reconciles same-slot file switches', async () => {
  const env = createFakeDomEnvironment();
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const stripV = document.createElement('div');
  stripV.setAttribute('data-side-panel-strip', 'true');
  const overflowV = document.createElement('button');
  overflowV.setAttribute('data-testid', 'more-actions-overflow');
  stripV.appendChild(overflowV);
  document.body.appendChild(stripV);

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  const mainPane = document.createElement('div');
  const rightPane = document.createElement('div');
  auxSplit.appendChild(mainPane);
  auxSplit.appendChild(rightPane);
  document.body.appendChild(auxSplit);

  // Build exact host File Pane DOM (`Ey` .relative.h-full.w-full -> scroll div -> `UHc` error div without data-testid)
  const fileShell = document.createElement('div');
  fileShell.className = 'relative h-full w-full';
  const fiberState = {
    memoizedProps: {
      fileUri: 'file:///d%3A/projects/demo/media/launch-1080p60.mp4',
      tabId: 'file__mp4_1',
    },
  };
  fileShell.__reactFiber$host = { return: fiberState };

  const scrollBox = document.createElement('div');
  scrollBox.className = 'flex flex-col h-full w-full pl-2 overflow-y-auto';
  const errBox = document.createElement('div');
  errBox.className = 'flex flex-col items-center justify-center w-full h-full text-center';
  const errTitle = document.createElement('p');
  errTitle.textContent = 'Failed to read file content';
  const errDetail = document.createElement('p');
  errDetail.textContent = 'File exceeds the 20MB display limit (36MB).';
  errBox.appendChild(errTitle);
  errBox.appendChild(errDetail);
  scrollBox.appendChild(errBox);
  fileShell.appendChild(scrollBox);
  rightPane.appendChild(fileShell);

  const client = omniMod.createOmniClient({ window, document });
  client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46500', token: 'tok_vid' });
  await flushMicrotasks();

  // Immediately auto-activates inline Workbench streaming iframe in #ag-prism-aux-portal with zero React DOM mutation!
  const layer1 = document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
  assert.ok(layer1, 'Must mount Aux layer in #ag-prism-aux-portal for UHc >20MB error shell');
  const toggle1 = stripV.querySelector('[data-testid="ag-omni-aux-toggle"]');
  const iframe1 = layer1.querySelector('[data-testid="ag-omni-aux-iframe"]');
  assert.ok(toggle1, 'Must mount frameless Aux toggle in header strip');
  assert.ok(iframe1, 'Must auto-mount inline streaming iframe without user clicking button');
  assert.equal(iframe1.hidden, false);
  assert.equal(iframe1.style.opacity, '1', 'Workbench iframe must cover error card with solid opacity 1');
  assert.equal(fileShell.children.length, 1, 'React fileShell must not receive injected Prism children');
  assert.equal(fileShell.hasAttribute('data-omni-aux-mounted'), false);
  assert.equal(fileShell.style.display, undefined, 'React fileShell.style must stay untouched');
  assert.equal(scrollBox.style.display, undefined, 'React scrollBox.style.display must stay untouched');
  assert.match(iframe1.src, /^http:\/\/127\.0\.0\.1:46500\/viewer\?token=tok_vid.*launch-1080p60\.mp4/);
  assert.match(iframe1.src, /kind=video/);

  // Same-slot switch to a second >200MB video (v2.33.0+ media limit) updates the inline streaming iframe!
  fiberState.memoizedProps = {
    fileUri: 'file:///d%3A/projects/demo/media/keynote-4k.mp4',
    tabId: 'file__mp4_2',
  };
  errDetail.replaceChild(
    document.createTextNode('File exceeds the 200MB display limit (273MB).'),
    errDetail.firstChild
  );
  await new Promise((r) => setTimeout(r, 95));

  const iframe2 = document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-iframe"]');
  assert.ok(iframe2);
  assert.match(iframe2.src, /keynote-4k\.mp4/);

  // Same-slot switch to an <=200MB video supported natively by Antigravity v2.33.0+ cleanly unmounts the Omni overlay!
  fiberState.memoizedProps = {
    fileUri: 'file:///d%3A/projects/demo/media/short-demo-40mb.mp4',
    tabId: 'file__mp4_3',
  };
  errBox.remove();
  const nativeVideo = document.createElement('video');
  nativeVideo.setAttribute('src', 'blob:https://127.0.0.1:10725/native-vid');
  scrollBox.appendChild(nativeVideo);
  await new Promise((r) => setTimeout(r, 85));

  assert.equal(document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]'), null, 'Must yield to native <=200MB video');
  assert.equal(document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-iframe"]'), null);
  assert.equal(scrollBox.style.display, undefined, 'Native <=200MB video scroll box style must remain untouched');

  client.destroy();
});

// ── 6c. Battle 3: Aux Auto-Preview for .html/.htm/.svg + Sandbox Badge + 8-Locale + Clean Unmount ─
test('auto-previews normal .html/.htm/.svg in aux-pane-split without error banner, toggles Source, unmounts on .ts, excludes native containers, and renders 9-locale 5+1 sandbox badge in portal layer', async () => {
  const env = createFakeDomEnvironment({
    onRpc(req) {
      if (req.action === 'resolvePath') return { ok: true, exists: true, size: 2048 };
      return { ok: true };
    },
  });
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });
  document.documentElement.setAttribute('data-ag-cs-lang', 'zh-CN');

  const stripB3 = document.createElement('div');
  stripB3.setAttribute('data-side-panel-strip', 'true');
  const overflowB3 = document.createElement('button');
  overflowB3.setAttribute('data-testid', 'more-actions-overflow');
  stripB3.appendChild(overflowB3);
  document.body.appendChild(stripB3);

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  const mainPane = document.createElement('div');
  const convView = document.createElement('div');
  convView.setAttribute('data-testid', 'conversation-view');
  const convShell = document.createElement('div');
  convShell.className = 'relative h-full w-full';
  convShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///projects/demo/ignored-in-conv.html' } } };
  convView.appendChild(convShell);
  mainPane.appendChild(convView);

  const rightPane = document.createElement('div');
  auxSplit.appendChild(mainPane);
  auxSplit.appendChild(rightPane);
  document.body.appendChild(auxSplit);

  // Excluded containers inside aux-pane-split that must NEVER be hijacked
  const asideBox = document.createElement('aside');
  const asideShell = document.createElement('div');
  asideShell.className = 'relative h-full w-full';
  asideShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///projects/demo/sidebar.html' } } };
  asideBox.appendChild(asideShell);
  rightPane.appendChild(asideBox);

  const homeBox = document.createElement('div');
  homeBox.className = 'agy-home';
  const homeShell = document.createElement('div');
  homeShell.className = 'relative h-full w-full';
  homeShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///projects/demo/home.svg' } } };
  homeBox.appendChild(homeShell);
  rightPane.appendChild(homeBox);

  const csvShell = document.createElement('div');
  csvShell.className = 'relative h-full w-full';
  csvShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///projects/demo/fake.html' } } };
  const csvChild = document.createElement('div');
  csvChild.setAttribute('data-testid', 'csv-file-viewer');
  csvShell.appendChild(csvChild);
  rightPane.appendChild(csvShell);

  const vidShell = document.createElement('div');
  vidShell.className = 'relative h-full w-full';
  vidShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///projects/demo/fake.svg' } } };
  vidShell.appendChild(document.createElement('video'));
  rightPane.appendChild(vidShell);

  // Normal host File Pane shell opening an ordinary .html file (NO error banner!)
  const fileShell = document.createElement('div');
  fileShell.className = 'relative h-full w-full';
  const fiberState = {
    memoizedProps: {
      fileUri: 'file:///projects/demo/landing/index.html',
      tabId: 'file__html_1',
    },
  };
  fileShell.__reactFiber$host = { return: fiberState };
  const editorBox = document.createElement('div');
  editorBox.className = 'monaco-editor-host';
  editorBox.textContent = '<!doctype html><h1>Preview Me</h1>';
  fileShell.appendChild(editorBox);
  rightPane.appendChild(fileShell);

  const client = omniMod.createOmniClient({ window, document });
  client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46600', token: 'tok_b3' });
  await flushMicrotasks();

  // 1) Excluded containers must have ZERO switchers; only 1 portal layer exists for fileShell
  const allLayers = document.querySelectorAll('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
  assert.equal(allLayers.length, 1, 'Only normal .html shell must create a portal aux layer');
  assert.equal(convShell.children.length, 0, 'conversation-view must be excluded');
  assert.equal(asideShell.children.length, 0, 'aside must be excluded');
  assert.equal(homeShell.children.length, 0, '.agy-home must be excluded');
  assert.equal(csvShell.children.length, 1, 'csv-file-viewer must be excluded');
  assert.equal(vidShell.children.length, 1, '<video> container must be excluded');

  // 2) Normal .html shell auto-activates rendered preview in portal layer with frameless header toggle (0 .ag-omni-aux-bar / 0 sandbox badge)
  const layer = allLayers[0];
  const toggleBtnB3 = stripB3.querySelector('[data-testid="ag-omni-aux-toggle"]');
  const iframe = layer.querySelector('[data-testid="ag-omni-aux-iframe"]');
  assert.equal(layer.querySelector('.ag-omni-aux-bar'), null, 'Old .ag-omni-aux-bar must be completely gone');
  assert.equal(layer.querySelector('[data-testid="ag-omni-sandbox-badge"]'), null, 'Redundant sandbox badge must be removed');
  assert.ok(toggleBtnB3, 'Normal .html shell must mount frameless header toggle inside side-panel strip');
  assert.equal(toggleBtnB3.getAttribute('data-active'), '1');
  assert.ok(iframe, 'Normal .html shell must auto-activate preview iframe inside portal layer');
  assert.equal(iframe.hidden, false);
  assert.equal(iframe.style.opacity, '1');
  assert.equal(layer.style.pointerEvents, 'none', 'Portal layer itself must keep pointer-events:none');
  assert.equal(fileShell.children.length, 1, 'React fileShell must keep exact original children');
  assert.equal(fileShell.hasAttribute('data-omni-aux-mounted'), false);
  assert.equal(fileShell.style.display, undefined);
  assert.equal(editorBox.style.display, undefined, 'Native source editor style must never be mutated');
  assert.match(iframe.src, /^http:\/\/127\.0\.0\.1:46600\/viewer\?token=tok_b3.*landing%2Findex\.html/);
  assert.match(iframe.src, /kind=html/);

  // 3) Frameless header toggle carries full anti-translate attributes & updates 9-locale aria-label with 0 CJK in non-CJK locales
  for (const [attr, expected] of [
    ['translate', 'no'],
    ['data-no-translate', 'true'],
    ['data-ag-localization-skip', 'true'],
    ['data-agy-no-translate', 'true'],
    ['data-antigravity-zh-skip', '1'],
    ['data-ag-no-i18n', ''],
  ]) {
    assert.equal(toggleBtnB3.getAttribute(attr), expected, `Header toggle must set ${attr}="${expected}"`);
  }
  const cjkRe = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  for (const lang of ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr']) {
    document.documentElement.setAttribute('data-ag-cs-lang', lang);
    client.sync({ omniModule: 'on' });
    assert.ok(toggleBtnB3.title.length > 0, `Header toggle title must be non-empty for ${lang}`);
    if (['en', 'ko', 'es', 'fr', 'de', 'tr'].includes(lang)) {
      assert.equal(cjkRe.test(toggleBtnB3.title), false, `${lang} toggle title must contain 0 CJK chars`);
    }
  }
  document.documentElement.setAttribute('data-ag-cs-lang', 'zh-CN');
  client.sync({ omniModule: 'on' });

  // 5) Clicking frameless toggle hides iframe cleanly; clicking again restores workbench iframe
  toggleBtnB3.click();
  await flushMicrotasks();
  assert.equal(iframe.hidden, true, 'Iframe must hide when toggled to raw/native');
  assert.equal(toggleBtnB3.getAttribute('data-active'), '0');
  assert.equal(layer.style.pointerEvents, 'none', 'Layer must keep pointer-events:none in raw mode');
  assert.equal(editorBox.style.display, undefined, 'Native editor style must remain untouched in raw mode');

  toggleBtnB3.click();
  await flushMicrotasks();
  assert.equal(iframe.hidden, false, 'Iframe must reappear when toggled back to workbench');
  assert.equal(toggleBtnB3.getAttribute('data-active'), '1');
  assert.equal(iframe.style.pointerEvents, 'auto');
  assert.equal(editorBox.style.display, undefined);

  // 6) Same-slot switch to .htm and then .svg keeps auto-preview & updates viewer kind
  fiberState.memoizedProps = { fileUri: 'file:///projects/demo/legacy/page.htm', tabId: 'file__htm_1' };
  editorBox.appendChild(document.createTextNode(' '));
  await new Promise((r) => setTimeout(r, 90));
  assert.match(layer.querySelector('[data-testid="ag-omni-aux-iframe"]').src, /page\.htm/);
  assert.match(layer.querySelector('[data-testid="ag-omni-aux-iframe"]').src, /kind=html/);

  fiberState.memoizedProps = { fileUri: 'file:///projects/demo/icons/logo.svg', tabId: 'file__svg_1' };
  editorBox.appendChild(document.createTextNode(' '));
  await new Promise((r) => setTimeout(r, 90));
  const svgIframe = layer.querySelector('[data-testid="ag-omni-aux-iframe"]');
  assert.ok(svgIframe);
  assert.match(svgIframe.src, /logo\.svg/);
  assert.match(svgIframe.src, /kind=svg/);
  assert.equal(layer.querySelector('[data-testid="ag-omni-sandbox-badge"]'), null);

  // 7) Switching same slot to a normal source file (.ts) cleanly unmounts portal layer
  fiberState.memoizedProps = { fileUri: 'file:///projects/demo/src/app.ts', tabId: 'file__ts_1' };
  editorBox.appendChild(document.createTextNode(' '));
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]'), null, 'Switching to .ts must unmount portal aux layer');
  assert.equal(editorBox.style.display, undefined, 'Native editor style remains untouched after switching to .ts');

  client.destroy();
});

// ── 6b. 0-rAF Pointer Fast Path, Dialog/Mascot Mutation Filtering & Streaming Debounce ─
test('pointermove takes 0-rAF fast path over non-highlighted DOM, ignores [role="dialog"] unless [data-omni-scan], and routes childList TextNodes to CSS.highlights', async () => {
  const env = createFakeDomEnvironment({ enableCssHighlights: true });
  const { window, document, FakeEvent, setCaretHit } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  let rafCalls = 0;
  window.requestAnimationFrame = (cb) => {
    rafCalls += 1;
    const id = rafCalls;
    queueMicrotask(() => cb(Date.now()));
    return id;
  };
  window.cancelAnimationFrame = () => {};

  const resp = document.createElement('div');
  resp.setAttribute('data-testid', 'agent-response');
  const hlPara = document.createElement('p');
  const hlText = document.createTextNode('Visit https://fastpath.example.com/docs now');
  hlPara.appendChild(hlText);
  const plainPara = document.createElement('p');
  plainPara.textContent = 'Plain paragraph without any bare links or file paths';
  resp.appendChild(hlPara);
  resp.appendChild(plainPara);
  document.body.appendChild(resp);

  const client = omniMod.createOmniClient({ window, document });
  client.sync({ omniModule: 'on', linkTarget: 'builtin' }, { baseUrl: 'http://127.0.0.1:47000', token: 'tok_perf' });

  const urlHl = window.CSS.highlights.get('ag-omni-url');
  assert.equal(urlHl.size, 1);

  // 1) Moving pointer across non-highlighted elements schedules ZERO requestAnimationFrame callbacks
  rafCalls = 0;
  for (let i = 0; i < 12; i++) {
    plainPara.dispatchEvent(new FakeEvent('mousemove', { bubbles: true, clientX: 40 + i, clientY: 30 }));
    document.body.dispatchEvent(new FakeEvent('mousemove', { bubbles: true, clientX: 50 + i, clientY: 60 }));
  }
  assert.equal(rafCalls, 0, 'Pointer moving over ordinary non-highlighted elements must return synchronously with 0 rAF');

  // Moving onto highlighted parent schedules rAF and activates hover cursor
  setCaretHit(hlText, 10);
  hlPara.dispatchEvent(new FakeEvent('mousemove', { bubbles: true, clientX: 80, clientY: 20 }));
  assert.equal(rafCalls, 1, 'Pointer over highlighted parent element must schedule 1 rAF');
  await new Promise((r) => queueMicrotask(r));
  assert.equal(hlPara.getAttribute('data-ag-omni-hover-token'), '1');
  assert.equal(document.documentElement.hasAttribute('data-ag-omni-hover-token'), false, 'Hover token cursor must never pollute <html>');

  // Moving back onto plain element clears hover cursor synchronously with 0 new rAF
  plainPara.dispatchEvent(new FakeEvent('mousemove', { bubbles: true, clientX: 40, clientY: 30 }));
  assert.equal(rafCalls, 1, 'Leaving highlighted element to ordinary region must not schedule extra rAF');
  assert.equal(hlPara.getAttribute('data-ag-omni-hover-token'), null);
  assert.equal(document.documentElement.getAttribute('data-ag-omni-hover-token'), null);

  // 2) Unmarked [role="dialog"], #ag-cs-settings-sec, sidebar rows, smooth caret & mascot nodes are ignored
  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  const dialogResp = document.createElement('div');
  dialogResp.setAttribute('data-testid', 'planner-response-text');
  dialogResp.textContent = 'https://ignored-dialog.example.com';
  dialog.appendChild(dialogResp);
  document.body.appendChild(dialog);

  const settingsSec = document.createElement('section');
  settingsSec.id = 'ag-cs-settings-sec';
  const secInner = document.createElement('div');
  secInner.className = 'markdown-body';
  secInner.textContent = 'https://ignored-settings.example.com';
  settingsSec.appendChild(secInner);
  document.body.appendChild(settingsSec);

  const sidebarRow = document.createElement('button');
  sidebarRow.setAttribute('data-testid', 'conversation-row-sidebar');
  sidebarRow.textContent = 'https://ignored-sidebar.example.com';
  document.body.appendChild(sidebarRow);

  const mascot = document.createElement('div');
  mascot.className = 'ag-v2-mascot-actor ag-v2-chroma-fx ag-cs-smooth-caret';
  mascot.textContent = 'https://ignored-mascot.example.com';
  document.body.appendChild(mascot);

  await new Promise((r) => setTimeout(r, 90));
  assert.equal(urlHl.size, 1, 'Mutations in unmarked [role="dialog"], #ag-cs-settings-sec, sidebar & mascot must be skipped');

  // Explicitly opted-in [role="dialog"][data-omni-scan="true"] is still scanned!
  const optInDialog = document.createElement('div');
  optInDialog.setAttribute('role', 'dialog');
  optInDialog.setAttribute('data-omni-scan', 'true');
  optInDialog.appendChild(document.createTextNode('Opt-in https://dialog-optin.example.com/ok'));
  document.body.appendChild(optInDialog);

  await new Promise((r) => setTimeout(r, 150));
  assert.equal(urlHl.size, 2, 'Dialog explicitly marked with data-omni-scan="true" must still be highlighted');

  // 3) Streaming childList new TextNode routes through 480ms text highlight debounce
  document.documentElement.setAttribute('data-ag-cs-stream-active', '1');
  const streamedText = document.createTextNode('Streamed https://streamed-fast.example.com/v1');
  plainPara.appendChild(streamedText);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(urlHl.size, 2, 'Streaming TextNode highlight must debounce past 200ms (480ms window)');
  await new Promise((r) => setTimeout(r, 340));
  assert.equal(urlHl.size, 3, 'Streaming TextNode must highlight cleanly after 480ms debounce');

  client.destroy();
});

// ── 7. CSS Token Alignment, Zero Legacy Dock Residue, vm.Script & Bundle Budget ─
test('omni-client.js has zero persist:ag-prism-omni or custom dock creation, aligns style.css tokens, passes vm.Script + buildOmniClientExpression', () => {
  const clientCode = fs.readFileSync(CLIENT_PATH, 'utf8');
  const testCode = fs.readFileSync(path.join(__dirname, 'omni-client.test.mjs'), 'utf8');

  assert.equal(clientCode.includes('persist:ag-prism-omni'), false, 'Must not contain rogue WCV partition');
  assert.equal(clientCode.includes('ensureDockMounted'), false, 'Must not contain custom dock builder');

  const lines = clientCode.split('\n');
  const emptyRatio = lines.filter((l) => !l.trim()).length / lines.length;
  assert.ok(emptyRatio < 0.12, `Expected clean low blank-line ratio (< 12%), got ${(emptyRatio * 100).toFixed(1)}%`);
  assert.equal(/\n\n\n/.test(clientCode), false, 'Must not contain consecutive blank line bloat');

  assert.match(clientCode, /--ag-cs-accent/);
  assert.match(clientCode, /--ag-cs-r-lg|--ag-cs-r-sm/);
  assert.match(clientCode, /--ag-cs-popover-bg/);
  assert.match(clientCode, /--ag-cs-mono-stack/);
  assert.equal(/--ag-accent\b|--ag-radius-md\b|--ag-code-font-family\b/.test(clientCode), false);

  assert.doesNotThrow(() => new vm.Script(clientCode, { filename: 'omni-client.js' }));

  const forbiddenPatterns = [
    new RegExp(['work', 'space_program'].join(''), 'i'),
    new RegExp(['Users', '\\\\', 'Administrator'].join(''), 'i'),
    new RegExp(['ema', '_persona'].join(''), 'i'),
    new RegExp(['\\bsk', '-[A-Za-z0-9]{12,}'].join('')),
  ];
  for (const re of forbiddenPatterns) {
    assert.equal(re.test(clientCode), false, `Forbidden pattern ${re} matched in omni-client.js`);
    assert.equal(re.test(testCode), false, `Forbidden pattern ${re} matched in omni-client.test.mjs`);
  }

  const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
  const staticExpr = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG);
  assert.ok(Buffer.byteLength(staticExpr, 'utf8') < 690 * 1024);

  if (typeof cdp.buildOmniClientExpression === 'function') {
    const omniExpr = cdp.buildOmniClientExpression({ baseUrl: 'http://127.0.0.1:48123', token: 'tok_2nd' });
    assert.doesNotThrow(() => new vm.Script(omniExpr, { filename: 'omni-2nd-channel.js' }));
    const env = createFakeDomEnvironment({ enableCssHighlights: true });
    env.document.title = 'Antigravity';
    const ctx = vm.createContext({
      window: env.window,
      document: env.document,
      globalThis: env.window,
      setTimeout,
      clearTimeout,
      queueMicrotask,
      Promise,
    });
    const res = vm.runInContext(omniExpr, ctx);
    assert.equal(res.ok, true);
    assert.equal(env.window.__agPrismOmni?.getState().highlightMode, 'css-highlights');
    env.window.__agPrismOmni.destroy();
  }
});

// ── 8. domBus Zero characterData, 6ms Time-Sliced Incremental Queue, and Pointer >=3px / Range-Rect Cache ─
test('omni-client omits domBus characterData:true, time-slices scheduleIncrementalScan at 6ms, and caches pointer >=3px jitter + last hit Range rect', async () => {
  const env = createFakeDomEnvironment({ enableCssHighlights: true });
  const { window, document, FakeEvent, setCaretHit } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const domBusSubs = [];
  let domBusCallback = null;
  window.__agDomBus = {
    subscribe(id, cb, opts) {
      domBusSubs.push({ id, opts });
      if (id === 'omni-dom') domBusCallback = cb;
      return () => {};
    },
  };

  // Provide Range.getClientRects for Range rect caching verification
  const origCreateRange = document.createRange.bind(document);
  document.createRange = () => {
    const r = origCreateRange();
    r.getClientRects = () => [{ left: 70, right: 190, top: 12, bottom: 28, width: 120, height: 16 }];
    return r;
  };

  let caretCalls = 0;
  const origCaret = document.caretRangeFromPoint.bind(document);
  document.caretRangeFromPoint = (x, y) => {
    caretCalls++;
    return origCaret(x, y);
  };

  let rafSeq = 1;
  const rafs = [];
  window.requestAnimationFrame = (cb) => {
    const id = rafSeq++;
    rafs.push(cb);
    return id;
  };
  window.cancelAnimationFrame = () => {};

  const resp = document.createElement('div');
  resp.setAttribute('data-testid', 'agent-response');
  const hlPara = document.createElement('p');
  const hlText = document.createTextNode('Visit https://cache-hit.example.com/guide now');
  hlPara.appendChild(hlText);
  resp.appendChild(hlPara);
  document.body.appendChild(resp);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on', linkTarget: 'builtin' }, { baseUrl: 'http://127.0.0.1:47000', token: 'tok_slice' });

    // 1) domBus subscription omits global characterData:true
    const omniSub = domBusSubs.find((s) => s.id === 'omni-dom');
    assert.ok(omniSub, 'omni-client must subscribe omni-dom via __agDomBus');
    assert.notEqual(omniSub.opts?.observeOptions?.characterData, true, 'omni-dom must not enable global characterData:true on domBus');
    assert.notEqual(omniSub.opts?.characterData, true);

    // 2) Pointer >=3px debounce + last-hit Range rect cache avoids redundant caretRangeFromPoint calls
    setCaretHit(hlText, 10);
    caretCalls = 0;
    hlPara.dispatchEvent(new FakeEvent('mousemove', { bubbles: true, clientX: 80, clientY: 20 }));
    while (rafs.length) rafs.shift()(16);
    assert.equal(caretCalls, 1, 'First pointer hit inside highlighted paragraph invokes caretRangeFromPoint once');
    assert.equal(hlPara.getAttribute('data-ag-omni-hover-token'), '1');

    // <3px jitter schedules 0 rAF and 0 caretRangeFromPoint
    hlPara.dispatchEvent(new FakeEvent('mousemove', { bubbles: true, clientX: 81, clientY: 20 }));
    hlPara.dispatchEvent(new FakeEvent('mousemove', { bubbles: true, clientX: 82, clientY: 21 }));
    assert.equal(rafs.length, 0, '<3px pointer jitter must be debounced before scheduling rAF');
    assert.equal(caretCalls, 1);

    // Larger moves (>=3px) inside cached Range rect [70..190, 12..28] hit lastHitCache with 0 extra caretRangeFromPoint
    hlPara.dispatchEvent(new FakeEvent('mousemove', { bubbles: true, clientX: 110, clientY: 20 }));
    while (rafs.length) rafs.shift()(32);
    hlPara.dispatchEvent(new FakeEvent('mousemove', { bubbles: true, clientX: 150, clientY: 22 }));
    while (rafs.length) rafs.shift()(48);
    assert.equal(caretCalls, 1, 'Moves inside cached Range bounding rect must reuse lastHitCache with 0 extra caretRangeFromPoint');
    assert.equal(hlPara.getAttribute('data-ag-omni-hover-token'), '1');

    // Moving outside cached Range rect re-queries caretRangeFromPoint
    hlPara.dispatchEvent(new FakeEvent('mousemove', { bubbles: true, clientX: 240, clientY: 20 }));
    while (rafs.length) rafs.shift()(64);
    assert.equal(caretCalls, 2, 'Moving outside cached Range rect must re-evaluate caretRangeFromPoint');

    // 3) scheduleIncrementalScan time-slices large batches at 6ms budget across yields instead of blocking one turn
    const origPerfNow = performance.now;
    let fakePerfNow = 1000;
    let perfReads = 0;
    performance.now = () => {
      perfReads++;
      // Advance simulated clock by 4ms on each budget check so batch yields after 2 items (>=6ms)
      fakePerfNow += 4;
      return fakePerfNow;
    };
    const origSetT = globalThis.setTimeout;
    let sliceYields = 0;
    globalThis.setTimeout = (fn, ms, ...args) => {
      if (ms === 0) sliceYields++;
      return origSetT(fn, ms, ...args);
    };
    try {
      const addedNodes = [];
      for (let i = 0; i < 8; i++) {
        const p = document.createElement('p');
        p.appendChild(document.createTextNode(`Batch link https://slice-${i}.example.com/item`));
        resp.appendChild(p);
        addedNodes.push(p);
      }
      domBusCallback([{ type: 'childList', target: resp, addedNodes, removedNodes: [] }]);
      const deadline = Date.now() + 1500;
      while (Date.now() < deadline && ((window.CSS.highlights.get('ag-omni-url')?.size || 0) < 9 || sliceYields < 2)) {
        await new Promise((r) => origSetT(r, 20));
      }
      assert.ok(sliceYields >= 2, `Expected 6ms time-sliced incremental queue to yield via setTimeout(..., 0) >=2 times, got ${sliceYields}`);
      assert.equal(window.CSS.highlights.get('ag-omni-url').size, 9, 'All 8 sliced incremental paragraphs plus initial link must finish highlighting');
    } finally {
      performance.now = origPerfNow;
      globalThis.setTimeout = origSetT;
    }
  } finally {
    client.destroy();
  }
});

test('Round 5: xhtml registration, artifactView selective opt-in (.svg/.json opt-in, .md/.html untouched)', async () => {
  assert.equal(omniMod.PREVIEW_KIND_BY_EXT.xhtml, 'html');
  assert.equal(omniMod.AUTO_PREVIEW_EXTS.has('xhtml'), true);

  const env = createFakeDomEnvironment();
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const strip = document.createElement('div');
  strip.setAttribute('data-side-panel-strip', 'true');
  const overflowBtn = document.createElement('button');
  overflowBtn.setAttribute('data-testid', 'more-actions-overflow');
  strip.appendChild(overflowBtn);
  document.body.appendChild(strip);

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  document.body.appendChild(auxSplit);

  // 1) artifactView with .md must NEVER mount aux toggle or overlay
  const artMdShell = document.createElement('div');
  artMdShell.className = 'relative h-full w-full';
  const artMdView = document.createElement('div');
  artMdView.setAttribute('data-testid', 'artifact-view');
  artMdShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/brain/1/plan.md' } } };
  artMdShell.appendChild(artMdView);
  auxSplit.appendChild(artMdShell);

  // 2) artifactView with .svg mounts opt-in header toggle (does NOT auto-activate iframe until clicked)
  const artSvgShell = document.createElement('div');
  artSvgShell.className = 'relative h-full w-full';
  const artSvgView = document.createElement('div');
  artSvgView.setAttribute('data-testid', 'artifact-view');
  artSvgShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/brain/1/diagram.svg' } } };
  artSvgShell.appendChild(artSvgView);
  auxSplit.appendChild(artSvgShell);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46800', token: 'tok_art' });
    await flushMicrotasks();

    const layers = document.querySelectorAll('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
    assert.equal(layers.length, 1, 'Only artifactView .svg (not .md) may mount aux toggle');
    assert.equal(layers[0].querySelector('[data-testid="ag-omni-aux-iframe"]'), null, 'artifactView .svg must NOT auto-cover until user clicks toggle');
    const toggle = strip.querySelector('[data-testid="ag-omni-aux-toggle"]');
    assert.ok(toggle);
    assert.equal(toggle.getAttribute('data-active'), '0');
    toggle.click();
    await flushMicrotasks();
    assert.ok(layers[0].querySelector('[data-testid="ag-omni-aux-iframe"]'), 'Clicking header toggle activates workbench for artifactView .svg');
    assert.equal(toggle.getAttribute('data-active'), '1');
  } finally {
    client.destroy();
  }
});

test('omni-client throttles pruneDisconnectedHighlights even at >=256 tracked nodes and deduplicates scanWorkQueue in O(1)', async () => {
  const { window, document } = createFakeDomEnvironment({ enableCssHighlights: true });
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const resp = document.createElement('div');
  resp.setAttribute('data-testid', 'agent-response');
  for (let i = 0; i < 264; i++) {
    const p = document.createElement('p');
    p.appendChild(document.createTextNode(`Link https://item-${i}.example.com/doc`));
    resp.appendChild(p);
  }
  document.body.appendChild(resp);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on', linkTarget: 'builtin' }, { baseUrl: 'http://127.0.0.1:45123', token: 'tok' });
    assert.equal(window.CSS.highlights.get('ag-omni-url').size, 264, 'All 264 links must be highlighted');

    // Disconnect one node and immediately rescan within <1200ms: throttled prune must NOT rescan all 264 nodes yet
    const firstP = resp.children[0];
    resp.removeChild(firstP);
    client._scanRoot(resp);
    assert.equal(
      window.CSS.highlights.get('ag-omni-url').size,
      264,
      'Prune must remain throttled (<1200ms) even when trackedHighlightNodes.size >= 256'
    );
  } finally {
    client.destroy();
  }
});

test('Round 5: xhtml registration, artifactView selective opt-in (.svg/.json opt-in, .md/.html untouched)', async () => {
  assert.equal(omniMod.PREVIEW_KIND_BY_EXT.xhtml, 'html');
  assert.equal(omniMod.AUTO_PREVIEW_EXTS.has('xhtml'), true);

  const env = createFakeDomEnvironment();
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const strip = document.createElement('div');
  strip.setAttribute('data-side-panel-strip', 'true');
  const overflowBtn = document.createElement('button');
  overflowBtn.setAttribute('data-testid', 'more-actions-overflow');
  strip.appendChild(overflowBtn);
  document.body.appendChild(strip);

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  document.body.appendChild(auxSplit);

  // 1) artifactView with .md must NEVER mount aux toggle or overlay
  const artMdShell = document.createElement('div');
  artMdShell.className = 'relative h-full w-full';
  const artMdView = document.createElement('div');
  artMdView.setAttribute('data-testid', 'artifact-view');
  artMdShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/brain/1/plan.md' } } };
  artMdShell.appendChild(artMdView);
  auxSplit.appendChild(artMdShell);

  // 2) artifactView with .svg mounts opt-in header toggle (does NOT auto-activate iframe until clicked)
  const artSvgShell = document.createElement('div');
  artSvgShell.className = 'relative h-full w-full';
  const artSvgView = document.createElement('div');
  artSvgView.setAttribute('data-testid', 'artifact-view');
  artSvgShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/brain/1/diagram.svg' } } };
  artSvgShell.appendChild(artSvgView);
  auxSplit.appendChild(artSvgShell);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46800', token: 'tok_art' });
    await flushMicrotasks();

    const layers = document.querySelectorAll('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
    assert.equal(layers.length, 1, 'Only artifactView .svg (not .md) may mount aux toggle');
    assert.equal(layers[0].querySelector('[data-testid="ag-omni-aux-iframe"]'), null, 'artifactView .svg must NOT auto-cover until user clicks toggle');
    const toggle = strip.querySelector('[data-testid="ag-omni-aux-toggle"]');
    assert.ok(toggle);
    assert.equal(toggle.getAttribute('data-active'), '0');
    toggle.click();
    await flushMicrotasks();
    assert.ok(layers[0].querySelector('[data-testid="ag-omni-aux-iframe"]'), 'Clicking header toggle activates workbench for artifactView .svg');
    assert.equal(toggle.getAttribute('data-active'), '1');
  } finally {
    client.destroy();
  }
});

// ── 9. Issue #220 Regression: Zero React DOM Mutation, ResizeObserver Sync, Async Race Guard, Shallow Probe & >128KB Circuit Breaker ─
test('aux portal layer never mutates React hostEl, syncs rect via ResizeObserver/resize/scroll, and hides when rect<=0 or disconnected', async () => {
  const env = createFakeDomEnvironment({
    onRpc(req) {
      if (req.action === 'resolvePath') return { ok: true, exists: true, size: 1024 };
      return { ok: true };
    },
  });
  const { window, document, FakeEvent } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const resizeObservers = [];
  window.ResizeObserver = class FakeResizeObserver {
    constructor(cb) { this.cb = cb; this.targets = new Set(); resizeObservers.push(this); }
    observe(el) { this.targets.add(el); }
    unobserve(el) { this.targets.delete(el); }
    disconnect() { this.targets.clear(); }
  };

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  const fileShell = document.createElement('div');
  fileShell.className = 'relative h-full w-full';
  fileShell._rect = { left: 640, top: 48, width: 500, height: 700, x: 640, y: 48 };
  fileShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///projects/demo/small.html' } } };
  const editorBox = document.createElement('div');
  editorBox.textContent = '<h1>Small HTML</h1>';
  fileShell.appendChild(editorBox);
  auxSplit.appendChild(fileShell);
  document.body.appendChild(auxSplit);

  // Guard every mutating DOM operation on React-owned fileShell & editorBox
  const origInsert = fileShell.insertBefore.bind(fileShell);
  const origAppend = fileShell.appendChild.bind(fileShell);
  const origRemove = fileShell.removeChild.bind(fileShell);
  const origSetAttr = fileShell.setAttribute.bind(fileShell);
  let reactMutations = 0;
  fileShell.insertBefore = (...a) => { reactMutations++; return origInsert(...a); };
  fileShell.appendChild = (...a) => { reactMutations++; return origAppend(...a); };
  fileShell.removeChild = (...a) => { reactMutations++; return origRemove(...a); };
  fileShell.setAttribute = (...a) => { reactMutations++; return origSetAttr(...a); };

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46700', token: 'tok_220a' });
    await flushMicrotasks();

    assert.equal(reactMutations, 0, 'Omni must execute 0 insertBefore/appendChild/removeChild/setAttribute on React hostEl');
    assert.deepEqual(Object.keys(fileShell.style), [], 'Omni must not mutate React hostEl.style');
    assert.deepEqual(Object.keys(editorBox.style), [], 'Omni must not mutate React child style');

    const layer = document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
    assert.ok(layer, 'Aux layer must mount inside #ag-prism-aux-portal');
    assert.equal(layer.getAttribute('data-ag-prism-omni-owned'), '1');
    assert.equal(layer.style.display, 'flex');
    assert.equal(layer.style.left, '640px');
    assert.equal(layer.style.top, '48px');
    assert.equal(layer.style.width, '500px');
    assert.equal(layer.style.height, '700px');
    assert.equal(resizeObservers.length, 1);
    assert.equal(resizeObservers[0].targets.has(fileShell), true);

    // ResizeObserver update moves layer
    fileShell._rect = { left: 720, top: 64, width: 420, height: 610 };
    resizeObservers[0].cb();
    assert.equal(layer.style.left, '720px');
    assert.equal(layer.style.width, '420px');

    // Zero width hides layer
    fileShell._rect = { left: 720, top: 64, width: 0, height: 610 };
    window.dispatchEvent(new FakeEvent('resize'));
    assert.equal(layer.style.display, 'none', 'Layer must hide when hostEl rect width <= 0');

    // Restore positive rect & then disconnect hostEl -> hides cleanly
    fileShell._rect = { left: 700, top: 50, width: 480, height: 600 };
    window.dispatchEvent(new FakeEvent('resize'));
    assert.equal(layer.style.display, 'flex');
    fileShell.remove();
    resizeObservers[0].cb();
    assert.equal(layer.style.display, 'none', 'Layer must hide when hostEl is disconnected');
  } finally {
    client.destroy();
  }
});

test('Round 5: xhtml registration, artifactView selective opt-in (.svg/.json opt-in, .md/.html untouched)', async () => {
  assert.equal(omniMod.PREVIEW_KIND_BY_EXT.xhtml, 'html');
  assert.equal(omniMod.AUTO_PREVIEW_EXTS.has('xhtml'), true);

  const env = createFakeDomEnvironment();
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const strip = document.createElement('div');
  strip.setAttribute('data-side-panel-strip', 'true');
  const overflowBtn = document.createElement('button');
  overflowBtn.setAttribute('data-testid', 'more-actions-overflow');
  strip.appendChild(overflowBtn);
  document.body.appendChild(strip);

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  document.body.appendChild(auxSplit);

  // 1) artifactView with .md must NEVER mount aux toggle or overlay
  const artMdShell = document.createElement('div');
  artMdShell.className = 'relative h-full w-full';
  const artMdView = document.createElement('div');
  artMdView.setAttribute('data-testid', 'artifact-view');
  artMdShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/brain/1/plan.md' } } };
  artMdShell.appendChild(artMdView);
  auxSplit.appendChild(artMdShell);

  // 2) artifactView with .svg mounts opt-in header toggle (does NOT auto-activate iframe until clicked)
  const artSvgShell = document.createElement('div');
  artSvgShell.className = 'relative h-full w-full';
  const artSvgView = document.createElement('div');
  artSvgView.setAttribute('data-testid', 'artifact-view');
  artSvgShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/brain/1/diagram.svg' } } };
  artSvgShell.appendChild(artSvgView);
  auxSplit.appendChild(artSvgShell);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46800', token: 'tok_art' });
    await flushMicrotasks();

    const layers = document.querySelectorAll('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
    assert.equal(layers.length, 1, 'Only artifactView .svg (not .md) may mount aux toggle');
    assert.equal(layers[0].querySelector('[data-testid="ag-omni-aux-iframe"]'), null, 'artifactView .svg must NOT auto-cover until user clicks toggle');
    const toggle = strip.querySelector('[data-testid="ag-omni-aux-toggle"]');
    assert.ok(toggle);
    assert.equal(toggle.getAttribute('data-active'), '0');
    toggle.click();
    await flushMicrotasks();
    assert.ok(layers[0].querySelector('[data-testid="ag-omni-aux-iframe"]'), 'Clicking header toggle activates workbench for artifactView .svg');
    assert.equal(toggle.getAttribute('data-active'), '1');
  } finally {
    client.destroy();
  }
});

test('async ensureServerMeta disconnect race and userToggled manual override are safely guarded', async () => {
  const pendingReplies = [];
  const env = createFakeDomEnvironment({
    onRpc(req) {
      if (req.action === 'getServerInfo') {
        pendingReplies.push(req);
        return undefined; // hold until manually resolved
      }
      return { ok: true, exists: true, size: 1024 };
    },
  });
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  const binShell = document.createElement('div');
  binShell.className = 'relative h-full w-full';
  const binLeaf = document.createElement('div');
  binLeaf.setAttribute('data-testid', 'binary-file-no-preview');
  binLeaf.setAttribute('data-file-uri', 'file:///projects/demo/media/big.mp4');
  binShell.appendChild(binLeaf);
  auxSplit.appendChild(binShell);
  document.body.appendChild(auxSplit);

  // Case A: hostEl disconnects while ensureServerMeta() is in flight
  const client = omniMod.createOmniClient({ window, document });
  client.sync({ omniModule: 'on' });
  assert.equal(pendingReplies.length, 1);
  binShell.remove();
  window.__agPrismOmniResolve(pendingReplies.shift().id, { ok: true, baseUrl: 'http://127.0.0.1:46701', token: 'tok_race1' });
  await flushMicrotasks();
  assert.equal(document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-iframe"]'), null, 'Disconnected hostEl must not spawn orphan iframe after async resolve');
  client.destroy();

  // Case B: User toggles raw/source while auto-activation ensureServerMeta() is still pending
  const stripR = document.createElement('div');
  stripR.setAttribute('data-side-panel-strip', 'true');
  const overflowR = document.createElement('button');
  overflowR.setAttribute('data-testid', 'more-actions-overflow');
  stripR.appendChild(overflowR);
  document.body.appendChild(stripR);

  const binShell2 = document.createElement('div');
  binShell2.className = 'relative h-full w-full';
  const binLeaf2 = document.createElement('div');
  binLeaf2.setAttribute('data-testid', 'binary-file-no-preview');
  binLeaf2.setAttribute('data-file-uri', 'file:///projects/demo/media/big2.mp4');
  binShell2.appendChild(binLeaf2);
  auxSplit.appendChild(binShell2);

  const client2 = omniMod.createOmniClient({ window, document });
  try {
    client2.sync({ omniModule: 'on' });
    assert.equal(pendingReplies.length, 1);
    const toggle2 = stripR.querySelector('[data-testid="ag-omni-aux-toggle"]');
    assert.ok(toggle2);
    // User explicitly clicks toggle (raw) before auto-activation resolves
    toggle2.click();
    window.__agPrismOmniResolve(pendingReplies.shift().id, { ok: true, baseUrl: 'http://127.0.0.1:46702', token: 'tok_race2' });
    await flushMicrotasks();
    assert.equal(document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-iframe"]'), null, 'Auto-activation must not overwrite manual user toggle');
    assert.equal(toggle2.getAttribute('data-active'), '0');
  } finally {
    client2.destroy();
  }
});

test('matchesShallowHostError short-circuits large subtrees, commentable-content, monaco-editor and >4096 text without reading .textContent', () => {
  const { window, document } = createFakeDomEnvironment();
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const poisonTextContent = (el) => {
    Object.defineProperty(el, 'textContent', {
      configurable: true,
      get() { throw new Error('FORBIDDEN_FULL_SUBTREE_TEXTCONTENT_READ'); },
    });
  };

  // 1) Container with >12 child elements
  const bigShell = document.createElement('div');
  bigShell.className = 'relative h-full w-full';
  for (let i = 0; i < 15; i++) {
    const p = document.createElement('p');
    p.appendChild(document.createTextNode('Failed to read file content'));
    bigShell.appendChild(p);
  }
  poisonTextContent(bigShell);
  assert.equal(omniMod.matchesShallowHostError(bigShell), false, '>12 children must short-circuit to false');

  // 2) commentable-content & monaco-editor & <pre> skipped even if containing error-like strings
  const commentWrap = document.createElement('div');
  commentWrap.className = 'relative h-full w-full';
  const commentBox = document.createElement('div');
  commentBox.setAttribute('data-testid', 'commentable-content');
  commentBox.appendChild(document.createTextNode('Failed to read file content inside user file'));
  const preBox = document.createElement('pre');
  preBox.appendChild(document.createTextNode('Preview is not available for this file type'));
  const monacoBox = document.createElement('div');
  monacoBox.className = 'monaco-editor';
  monacoBox.appendChild(document.createTextNode('Unable to display'));
  commentWrap.appendChild(commentBox);
  commentWrap.appendChild(preBox);
  commentWrap.appendChild(monacoBox);
  poisonTextContent(commentWrap);
  poisonTextContent(commentBox);
  assert.equal(omniMod.matchesShallowHostError(commentWrap), false, 'commentable-content / pre / monaco-editor must be skipped');

  // 3) Single text node > 4096 chars aborts immediately
  const longTextShell = document.createElement('div');
  longTextShell.className = 'relative h-full w-full';
  longTextShell.appendChild(document.createTextNode('x'.repeat(5000) + ' Failed to read file content'));
  poisonTextContent(longTextShell);
  assert.equal(omniMod.matchesShallowHostError(longTextShell), false, '>4096 char text node must abort to false');

  // 4) Shallow real host error card (<=12 elements, <=4096 chars) matches without calling .textContent
  const shallowErr = document.createElement('div');
  shallowErr.className = 'relative h-full w-full';
  const card = document.createElement('div');
  const title = document.createElement('p');
  title.appendChild(document.createTextNode('Failed to read file content'));
  const detail = document.createElement('p');
  detail.appendChild(document.createTextNode('File exceeds the 20MB display limit (36MB).'));
  card.appendChild(title);
  card.appendChild(detail);
  shallowErr.appendChild(card);
  poisonTextContent(shallowErr);
  poisonTextContent(card);
  assert.equal(omniMod.matchesShallowHostError(shallowErr), true, 'Shallow host error card must match safely');

  // 5) Full client scan over poisoned big containers never triggers .textContent getter
  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  auxSplit.appendChild(bigShell);
  auxSplit.appendChild(commentWrap);
  auxSplit.appendChild(longTextShell);
  document.body.appendChild(auxSplit);
  const client = omniMod.createOmniClient({ window, document });
  try {
    assert.doesNotThrow(() => client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46703', token: 'tok_shallow' }));
    assert.equal(document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]'), null);
  } finally {
    client.destroy();
  }
});

test('Round 5: xhtml registration, artifactView selective opt-in (.svg/.json opt-in, .md/.html untouched)', async () => {
  assert.equal(omniMod.PREVIEW_KIND_BY_EXT.xhtml, 'html');
  assert.equal(omniMod.AUTO_PREVIEW_EXTS.has('xhtml'), true);

  const env = createFakeDomEnvironment();
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const strip = document.createElement('div');
  strip.setAttribute('data-side-panel-strip', 'true');
  const overflowBtn = document.createElement('button');
  overflowBtn.setAttribute('data-testid', 'more-actions-overflow');
  strip.appendChild(overflowBtn);
  document.body.appendChild(strip);

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  document.body.appendChild(auxSplit);

  // 1) artifactView with .md must NEVER mount aux toggle or overlay
  const artMdShell = document.createElement('div');
  artMdShell.className = 'relative h-full w-full';
  const artMdView = document.createElement('div');
  artMdView.setAttribute('data-testid', 'artifact-view');
  artMdShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/brain/1/plan.md' } } };
  artMdShell.appendChild(artMdView);
  auxSplit.appendChild(artMdShell);

  // 2) artifactView with .svg mounts opt-in header toggle (does NOT auto-activate iframe until clicked)
  const artSvgShell = document.createElement('div');
  artSvgShell.className = 'relative h-full w-full';
  const artSvgView = document.createElement('div');
  artSvgView.setAttribute('data-testid', 'artifact-view');
  artSvgShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/brain/1/diagram.svg' } } };
  artSvgShell.appendChild(artSvgView);
  auxSplit.appendChild(artSvgShell);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46800', token: 'tok_art' });
    await flushMicrotasks();

    const layers = document.querySelectorAll('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
    assert.equal(layers.length, 1, 'Only artifactView .svg (not .md) may mount aux toggle');
    assert.equal(layers[0].querySelector('[data-testid="ag-omni-aux-iframe"]'), null, 'artifactView .svg must NOT auto-cover until user clicks toggle');
    const toggle = strip.querySelector('[data-testid="ag-omni-aux-toggle"]');
    assert.ok(toggle);
    assert.equal(toggle.getAttribute('data-active'), '0');
    toggle.click();
    await flushMicrotasks();
    assert.ok(layers[0].querySelector('[data-testid="ag-omni-aux-iframe"]'), 'Clicking header toggle activates workbench for artifactView .svg');
    assert.equal(toggle.getAttribute('data-active'), '1');
  } finally {
    client.destroy();
  }
});

test('auto-preview circuit breaker skips >128KB HTML/SVG via sync hint, resolvePath RPC, and /meta fetch fallback with 9-locale notice, manual override & slot reset', async () => {
  assert.equal(omniMod.AUTO_PREVIEW_MAX_BYTES, 131072);

  // Case 1: Async resolvePath returns >128KB -> stays raw with 9-locale notice, manual Preview click activates, switching to small file resets & auto-activates
  let rpcSize = 200 * 1024;
  const env1 = createFakeDomEnvironment({
    onRpc(req) {
      if (req.action === 'resolvePath') return { ok: true, exists: true, size: rpcSize };
      return { ok: true };
    },
  });
  mountMockHostRoot(env1.document, { withBrowserCtx: true, withV2: true });
  env1.document.documentElement.setAttribute('data-ag-cs-lang', 'zh-CN');

  const stripC = env1.document.createElement('div');
  stripC.setAttribute('data-side-panel-strip', 'true');
  const overflowC = env1.document.createElement('button');
  overflowC.setAttribute('data-testid', 'more-actions-overflow');
  stripC.appendChild(overflowC);
  env1.document.body.appendChild(stripC);

  const auxSplit1 = env1.document.createElement('div');
  auxSplit1.setAttribute('data-testid', 'aux-pane-split');
  const fileShell1 = env1.document.createElement('div');
  fileShell1.className = 'relative h-full w-full';
  const fiber1 = { memoizedProps: { fileUri: 'file:///projects/demo/huge-report.html' } };
  fileShell1.__reactFiber$host = { return: fiber1 };
  const editor1 = env1.document.createElement('div');
  editor1.appendChild(env1.document.createTextNode('<html><body>huge</body></html>'));
  fileShell1.appendChild(editor1);
  auxSplit1.appendChild(fileShell1);
  env1.document.body.appendChild(auxSplit1);

  const client1 = omniMod.createOmniClient({ window: env1.window, document: env1.document });
  try {
    client1.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46704', token: 'tok_big1' });
    await flushMicrotasks();

    const layer1 = env1.document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
    assert.ok(layer1);
    assert.equal(layer1.querySelector('[data-testid="ag-omni-aux-iframe"]'), null, '>128KB HTML must NOT auto-activate iframe');
    const toggleC = stripC.querySelector('[data-testid="ag-omni-aux-toggle"]');
    assert.ok(toggleC, 'Header toggle must display large-file circuit-breaker tooltip');
    assert.match(toggleC.title, /128KB/);

    // Verify all 9 locales render valid notice with 0 CJK in non-CJK locales
    const cjkRe = /[\u3400-\u9FFF\uF900-\uFAFF]/;
    for (const lang of ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr']) {
      env1.document.documentElement.setAttribute('data-ag-cs-lang', lang);
      client1.sync({ omniModule: 'on' });
      assert.ok(toggleC.title.includes('128KB'), `${lang} toggle title must mention 128KB`);
      if (['en', 'ko', 'es', 'fr', 'de', 'tr'].includes(lang)) {
        assert.equal(cjkRe.test(toggleC.title), false, `${lang} toggle title must have 0 CJK chars`);
      }
    }

    // Manual click on header toggle activates iframe even when >128KB
    toggleC.click();
    await flushMicrotasks();
    const manualIframe = layer1.querySelector('[data-testid="ag-omni-aux-iframe"]');
    assert.ok(manualIframe, 'Manual toggle click must activate iframe for >128KB HTML');
    assert.equal(manualIframe.hidden, false);

    // Same-slot switch to another >128KB HTML resets manual override and returns to raw circuit-breaker state
    fiber1.memoizedProps = { fileUri: 'file:///projects/demo/huge-report-2.html' };
    editor1.appendChild(env1.document.createTextNode(' '));
    await new Promise((r) => setTimeout(r, 95));
    assert.equal(manualIframe.hidden, true, 'Switching to another >128KB HTML must reset to raw mode');
    assert.match(toggleC.title, /128KB/);

    // Same-slot switch to small <=128KB SVG auto-activates preview cleanly
    rpcSize = 4096;
    fiber1.memoizedProps = { fileUri: 'file:///projects/demo/icon-small.svg' };
    editor1.appendChild(env1.document.createTextNode(' '));
    await new Promise((r) => setTimeout(r, 95));
    assert.equal(manualIframe.hidden, false, 'Switching to <=128KB SVG must auto-activate preview');
    assert.match(manualIframe.src, /icon-small\.svg/);
    assert.equal(layer1.querySelector('[data-testid="ag-omni-large-file-notice"]'), null);
  } finally {
    client1.destroy();
  }

  // Case 2: Sync Fiber/attribute size hint >128KB short-circuits with 0 RPC calls
  const env2 = createFakeDomEnvironment();
  mountMockHostRoot(env2.document, { withBrowserCtx: true, withV2: true });
  const strip2 = env2.document.createElement('div');
  strip2.setAttribute('data-side-panel-strip', 'true');
  const overflow2 = env2.document.createElement('button');
  overflow2.setAttribute('data-testid', 'more-actions-overflow');
  strip2.appendChild(overflow2);
  env2.document.body.appendChild(strip2);
  const auxSplit2 = env2.document.createElement('div');
  auxSplit2.setAttribute('data-testid', 'aux-pane-split');
  const fileShell2 = env2.document.createElement('div');
  fileShell2.className = 'relative h-full w-full';
  fileShell2.setAttribute('data-omni-file-size', String(180 * 1024));
  fileShell2.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///projects/demo/sync-big.html' } } };
  auxSplit2.appendChild(fileShell2);
  env2.document.body.appendChild(auxSplit2);
  const client2 = omniMod.createOmniClient({ window: env2.window, document: env2.document });
  try {
    client2.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46705', token: 'tok_big2' });
    await flushMicrotasks();
    assert.equal(env2.rpcCalls.length, 0, 'Sync data-omni-file-size must skip RPC');
    assert.equal(env2.document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-iframe"]'), null);
    assert.match(strip2.querySelector('[data-testid="ag-omni-aux-toggle"]')?.title || '', /128KB/);
  } finally {
    client2.destroy();
  }

  // Case 3: No RPC bridge -> /meta?token=...&path=...&headBytes=1 fetch fallback detects >128KB
  const env3 = createFakeDomEnvironment();
  delete env3.window.__agPrismOmniCall;
  const fetchedUrls = [];
  env3.window.fetch = async (url) => {
    fetchedUrls.push(String(url));
    return { ok: true, json: async () => ({ ok: true, size: 256 * 1024 }) };
  };
  mountMockHostRoot(env3.document, { withBrowserCtx: true, withV2: true });
  const strip3 = env3.document.createElement('div');
  strip3.setAttribute('data-side-panel-strip', 'true');
  const overflow3 = env3.document.createElement('button');
  overflow3.setAttribute('data-testid', 'more-actions-overflow');
  strip3.appendChild(overflow3);
  env3.document.body.appendChild(strip3);
  const auxSplit3 = env3.document.createElement('div');
  auxSplit3.setAttribute('data-testid', 'aux-pane-split');
  const fileShell3 = env3.document.createElement('div');
  fileShell3.className = 'relative h-full w-full';
  fileShell3.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///projects/demo/fetch-big.html' } } };
  auxSplit3.appendChild(fileShell3);
  env3.document.body.appendChild(auxSplit3);
  const client3 = omniMod.createOmniClient({ window: env3.window, document: env3.document });
  try {
    client3.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46706', token: 'tok_big3' });
    await flushMicrotasks();
    assert.equal(fetchedUrls.length, 1);
    assert.match(fetchedUrls[0], /\/meta\?token=tok_big3&path=.*fetch-big\.html&headBytes=1$/);
    assert.equal(env3.document.querySelector('#ag-prism-aux-portal [data-testid="ag-omni-aux-iframe"]'), null);
    assert.match(strip3.querySelector('[data-testid="ag-omni-aux-toggle"]')?.title || '', /128KB/);
  } finally {
    client3.destroy();
  }
});

test('fallback MutationObserver without dom-bus observes body without characterData: true', () => {
  const { window, document } = createFakeDomEnvironment();
  assert.equal(window.__agDomBus, undefined, 'test requires no __agDomBus');
  assert.equal(window.__agPrismDomBus, undefined, 'test requires no __agPrismDomBus');
  const observeCalls = [];
  const BaseMO = window.MutationObserver;
  window.MutationObserver = class SpyMutationObserver extends BaseMO {
    observe(target, options = {}) {
      observeCalls.push({ target, options });
      return super.observe(target, options);
    }
  };
  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46707', token: 'tok_mo_fallback' });
    const bodyCall = observeCalls.find((c) => c.target === document.body);
    assert.ok(bodyCall, 'fallback MutationObserver must observe document.body');
    assert.notEqual(bodyCall.options.characterData, true, 'fallback body MutationObserver must not enable characterData');
    assert.equal(bodyCall.options.childList, true);
    assert.equal(bodyCall.options.subtree, true);
    assert.equal(bodyCall.options.attributes, true);
    assert.ok(Array.isArray(bodyCall.options.attributeFilter) && bodyCall.options.attributeFilter.length > 0);
  } finally {
    client.destroy();
  }
});

test('Round 5: xhtml registration, artifactView selective opt-in (.svg/.json opt-in, .md/.html untouched)', async () => {
  assert.equal(omniMod.PREVIEW_KIND_BY_EXT.xhtml, 'html');
  assert.equal(omniMod.AUTO_PREVIEW_EXTS.has('xhtml'), true);

  const env = createFakeDomEnvironment();
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const strip = document.createElement('div');
  strip.setAttribute('data-side-panel-strip', 'true');
  const overflowBtn = document.createElement('button');
  overflowBtn.setAttribute('data-testid', 'more-actions-overflow');
  strip.appendChild(overflowBtn);
  document.body.appendChild(strip);

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  document.body.appendChild(auxSplit);

  // 1) artifactView with .md must NEVER mount aux toggle or overlay
  const artMdShell = document.createElement('div');
  artMdShell.className = 'relative h-full w-full';
  const artMdView = document.createElement('div');
  artMdView.setAttribute('data-testid', 'artifact-view');
  artMdShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/brain/1/plan.md' } } };
  artMdShell.appendChild(artMdView);
  auxSplit.appendChild(artMdShell);

  // 2) artifactView with .svg mounts opt-in header toggle (does NOT auto-activate iframe until clicked)
  const artSvgShell = document.createElement('div');
  artSvgShell.className = 'relative h-full w-full';
  const artSvgView = document.createElement('div');
  artSvgView.setAttribute('data-testid', 'artifact-view');
  artSvgShell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/brain/1/diagram.svg' } } };
  artSvgShell.appendChild(artSvgView);
  auxSplit.appendChild(artSvgShell);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46800', token: 'tok_art' });
    await flushMicrotasks();

    const layers = document.querySelectorAll('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
    assert.equal(layers.length, 1, 'Only artifactView .svg (not .md) may mount aux toggle');
    assert.equal(layers[0].querySelector('[data-testid="ag-omni-aux-iframe"]'), null, 'artifactView .svg must NOT auto-cover until user clicks toggle');
    const toggle = strip.querySelector('[data-testid="ag-omni-aux-toggle"]');
    assert.ok(toggle);
    assert.equal(toggle.getAttribute('data-active'), '0');
    toggle.click();
    await flushMicrotasks();
    assert.ok(layers[0].querySelector('[data-testid="ag-omni-aux-iframe"]'), 'Clicking header toggle activates workbench for artifactView .svg');
    assert.equal(toggle.getAttribute('data-active'), '1');
  } finally {
    client.destroy();
  }
});


test('Round 6: aux portal scopes inside [data-side-panel-focus-scope="true"] with zero clipPath cutout and exposes context helpers', async () => {
  const env = createFakeDomEnvironment();
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const focusScope = document.createElement('div');
  focusScope.setAttribute('data-side-panel-focus-scope', 'true');
  focusScope.getBoundingClientRect = () => ({ left: 500, top: 40, width: 700, height: 760, right: 1200, bottom: 800 });

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  const shell = document.createElement('div');
  shell.className = 'relative h-full w-full';
  shell.setAttribute('data-side-panel-body', '1');
  shell.getBoundingClientRect = () => ({ left: 500, top: 80, width: 700, height: 720, right: 1200, bottom: 800 });
  shell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/repo/demo.html' } } };
  focusScope.appendChild(shell);

  const comp = document.createElement('div');
  comp.setAttribute('data-testid', 'agent-input-box');
  comp.getBoundingClientRect = () => ({ left: 520, top: 680, width: 660, height: 96, right: 1180, bottom: 776 });
  focusScope.appendChild(comp);

  auxSplit.appendChild(focusScope);
  document.body.appendChild(auxSplit);

  const client = omniMod.createOmniClient({ window, document });
  try {
    for (const fn of ['openInBuiltinBrowser', 'openExternal', 'revealInFolder', 'insertFileMention', 'toRelativePath', 'resolvePath']) {
      assert.equal(typeof client[fn], 'function', `omni client must expose ${fn}`);
    }
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46801', token: 'tok_r6' });
    await flushMicrotasks();

    const scopedPortal = focusScope.querySelector('[data-ag-prism-aux-portal="1"]');
    assert.ok(scopedPortal, 'Aux portal must mount inside [data-side-panel-focus-scope="true"]');
    assert.equal(document.getElementById('ag-prism-aux-portal'), null, 'Body fallback portal must not be used when focusScope exists');
    const layer = scopedPortal.querySelector('[data-testid="ag-omni-aux-layer"]');
    assert.ok(layer);
    assert.equal(layer.style.position, 'absolute');
    assert.equal(layer.style.clipPath || '', '', 'Round 6 Module 1 must NEVER apply CSS clipPath cutout');
  } finally {
    client.destroy();
  }
});


test('Round 7: omni client exports hitTestAtPoint and closes context menu on ag-prism-workbench-dismiss', async () => {
  const env = createFakeDomEnvironment();
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const strip = document.createElement('div');
  strip.setAttribute('data-side-panel-strip', 'true');
  const overflowBtn = document.createElement('button');
  overflowBtn.setAttribute('data-testid', 'more-actions-overflow');
  strip.appendChild(overflowBtn);
  document.body.appendChild(strip);

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  const shell = document.createElement('div');
  shell.className = 'relative h-full w-full';
  shell.setAttribute('data-side-panel-body', '1');
  shell.getBoundingClientRect = () => ({ left: 500, top: 80, width: 700, height: 720, right: 1200, bottom: 800 });
  const artView = document.createElement('div');
  artView.setAttribute('data-testid', 'artifact-view');
  shell.__reactFiber$host = { return: { memoizedProps: { fileUri: 'file:///C:/repo/demo.svg' } } };
  shell.appendChild(artView);
  auxSplit.appendChild(shell);
  document.body.appendChild(auxSplit);

  let closedCalls = 0;
  window.__agPrismContextMenu = { close(force) { if (force) closedCalls++; } };

  const client = omniMod.createOmniClient({ window, document });
  try {
    assert.equal(typeof client.hitTestAtPoint, 'function');
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46809', token: 'tok_r7' });
    await flushMicrotasks();

    strip.querySelector('[data-testid="ag-omni-aux-toggle"]')?.click();
    await flushMicrotasks();

    const iframe = document.querySelector('[data-testid="ag-omni-aux-iframe"]');
    assert.ok(iframe);
    window.dispatchEvent({
      type: 'message',
      origin: 'http://127.0.0.1:46809',
      source: iframe.contentWindow,
      data: { type: 'ag-prism-workbench-dismiss' },
    });
    assert.equal(closedCalls, 1, 'ag-prism-workbench-dismiss must immediately close host context menu');
  } finally {
    client.destroy();
  }
});

test('Round 8: omni handleAuxAction close / close-others / close-right closes native tabs and skips main-tab btn', async () => {
  const env = createFakeDomEnvironment();
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const strip = document.createElement('div');
  strip.setAttribute('data-side-panel-strip', 'true');
  const closedLog = [];
  const mkTab = (id, withCloseOthers = false) => {
    const t = document.createElement('button');
    t.setAttribute('data-tab-id', id);
    const props = { onClose: () => closedLog.push(['close', id]) };
    if (withCloseOthers) props.onCloseOtherTabs = () => closedLog.push(['close-others', id]);
    t.__reactFiber$host = { return: { memoizedProps: props } };
    return t;
  };
  const t1 = mkTab('file__1', true);
  const t2 = mkTab('file__2', false);
  const t3 = mkTab('file__3', false);
  const mainBtn = document.createElement('button');
  mainBtn.setAttribute('role', 'tab');
  mainBtn.setAttribute('data-ag-ss-main-tab-btn', '1');
  mainBtn.__reactFiber$host = { return: { memoizedProps: { onClose: () => closedLog.push(['close', 'MAIN']) } } };
  strip.appendChild(t1); strip.appendChild(t2); strip.appendChild(t3); strip.appendChild(mainBtn);
  document.body.appendChild(strip);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46810', token: 'tok_r8' });
    assert.equal(client.handleAuxAction('close', { stripEl: strip, tabEl: t2, tabId: 'file__2' }), true);
    assert.equal(client.handleAuxAction('close-right', { stripEl: strip, tabEl: t1, tabId: 'file__1' }), true);
    assert.equal(client.handleAuxAction('close-others', { stripEl: strip, tabEl: t1, tabId: 'file__1' }), true);
    assert.equal(client.handleAuxAction('close-right', { stripEl: strip, tabEl: t3, tabId: 'file__3' }), false, 'Rightmost native tab must skip mainBtn and return false');
    assert.deepEqual(closedLog, [
      ['close', 'file__2'],
      ['close', 'file__3'],
      ['close', 'file__2'],
      ['close-others', 'file__1'],
    ]);
  } finally {
    client.destroy();
  }
});

test('Step 1-C P0 guard: subagent-tab-conversation / side-question-panel with .json inline-pill NEVER mounts aux workbench overlay', async () => {
  const env = createFakeDomEnvironment();
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  const subShell = document.createElement('div');
  subShell.className = 'relative h-full w-full';
  subShell.__reactFiber$host = { return: { memoizedProps: { tab: { content: { type: 'subagentView' } } } } };

  const subConv = document.createElement('div');
  subConv.setAttribute('data-testid', 'subagent-tab-conversation');
  const jsonPill = document.createElement('button');
  jsonPill.className = 'inline-pill';
  jsonPill.setAttribute('data-uri', 'file:///projects/demo/asset_registry.json');
  jsonPill.textContent = 'asset_registry.json';
  subConv.appendChild(jsonPill);
  subShell.appendChild(subConv);
  auxSplit.appendChild(subShell);
  document.body.appendChild(auxSplit);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46811', token: 'tok_sub' });
    await flushMicrotasks();
    assert.equal(document.querySelector('[data-testid="ag-omni-aux-layer"]'), null, 'subagent pane must never mount aux layer');
    assert.equal(document.querySelector('[data-testid="ag-omni-aux-iframe"]'), null, 'subagent pane must never mount json workbench iframe');
  } finally {
    client.destroy();
  }
});

test('Wave 4-B: omni-client dynamically binds mousemove only when highlights > 0 and focused/visible', async () => {
  const env = createFakeDomEnvironment({ enableCssHighlights: true });
  const { window, document, FakeEvent } = env;
  let focused = true;
  document.hidden = false;
  document.hasFocus = () => focused;

  let mousemoveAdds = 0;
  let mousemoveRemoves = 0;
  const origDocAdd = document.addEventListener.bind(document);
  const origDocRem = document.removeEventListener.bind(document);
  document.addEventListener = (type, fn, opts) => {
    if (type === 'mousemove') mousemoveAdds++;
    return origDocAdd(type, fn, opts);
  };
  document.removeEventListener = (type, fn, opts) => {
    if (type === 'mousemove') mousemoveRemoves++;
    return origDocRem(type, fn, opts);
  };

  const resp = document.createElement('div');
  resp.setAttribute('data-testid', 'agent-response');
  const p = document.createElement('p');
  p.textContent = 'No bare links here yet';
  resp.appendChild(p);
  document.body.appendChild(resp);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46812', token: 'tok_mm' });
    assert.equal(mousemoveAdds, 0, 'Must NOT bind mousemove when 0 highlights exist');

    // Adding a highlighted URL binds mousemove
    const urlText = document.createTextNode('Check https://dynamic-bind.example.com/ok now');
    p.appendChild(urlText);
    client._scanRoot(resp);
    assert.equal(mousemoveAdds - mousemoveRemoves, 1, 'Must bind mousemove once highlights > 0');

    // Window blur unbinds mousemove immediately
    focused = false;
    window.dispatchEvent(new FakeEvent('blur'));
    assert.equal(mousemoveAdds - mousemoveRemoves, 0, 'Must unbind mousemove on window blur');

    // Window focus rebinds mousemove
    focused = true;
    window.dispatchEvent(new FakeEvent('focus'));
    assert.equal(mousemoveAdds - mousemoveRemoves, 1, 'Must rebind mousemove on window focus');

    // Document hidden unbinds mousemove; becoming visible rebinds
    document.hidden = true;
    document.dispatchEvent(new FakeEvent('visibilitychange'));
    assert.equal(mousemoveAdds - mousemoveRemoves, 0, 'Must unbind mousemove when document.hidden is true');
    document.hidden = false;
    document.dispatchEvent(new FakeEvent('visibilitychange'));
    assert.equal(mousemoveAdds - mousemoveRemoves, 1, 'Must rebind mousemove when document becomes visible');

    // Removing the highlighted text returns highlight count to 0 -> unbinds mousemove
    urlText.nodeValue = 'Plain text again';
    client._scanRoot(resp);
    assert.equal(mousemoveAdds - mousemoveRemoves, 0, 'Must unbind mousemove when highlight sizes return to 0');
  } finally {
    client.destroy();
  }
  assert.equal(mousemoveAdds - mousemoveRemoves, 0, 'destroy() must leave 0 leaked mousemove listeners');
});

test('Omni Aux Overlay: prevents HTML preview hijack on Markdown/Plan artifacts referencing index.html, multi-artifact Fiber lists, and async artifact hydration', async () => {
  const env = createFakeDomEnvironment({
    onRpc(req) {
      if (req.action === 'resolvePath') return { ok: true, exists: true, size: 2048 };
      return { ok: true };
    },
  });
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const strip = document.createElement('div');
  strip.setAttribute('data-side-panel-strip', 'true');
  const overflowBtn = document.createElement('button');
  overflowBtn.setAttribute('data-testid', 'more-actions-overflow');
  strip.appendChild(overflowBtn);
  document.body.appendChild(strip);

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  document.body.appendChild(auxSplit);

  // 1) Plan / Markdown view with commentable-content + nested index.html entity-pill & artifact-card refs
  const planShell = document.createElement('div');
  planShell.className = 'relative h-full w-full';
  const commentBody = document.createElement('div');
  commentBody.setAttribute('data-testid', 'commentable-content');
  const mdBody = document.createElement('div');
  mdBody.className = 'markdown-body';
  const pillRef = document.createElement('span');
  pillRef.setAttribute('data-testid', 'entity-pill');
  pillRef.setAttribute('data-uri', 'file:///projects/demo/index.html');
  pillRef.textContent = 'index.html';
  const cardRef = document.createElement('div');
  cardRef.setAttribute('data-testid', 'artifact-card');
  cardRef.setAttribute('data-file-uri', 'file:///projects/demo/index.html');
  mdBody.appendChild(pillRef);
  mdBody.appendChild(cardRef);
  commentBody.appendChild(mdBody);
  planShell.appendChild(commentBody);
  auxSplit.appendChild(planShell);

  // 2) Artifact tab whose shared ancestor Fiber holds multiple artifactUris starting with .html
  const multiArtShell = document.createElement('div');
  multiArtShell.className = 'relative h-full w-full';
  multiArtShell.__reactFiber$host = {
    return: {
      memoizedProps: {
        tab: { content: { type: 'artifactView' } },
        artifactUris: [
          'file:///projects/demo/index.html',
          'file:///C:/brain/1/implementation_plan.md',
        ],
      },
    },
  };
  auxSplit.appendChild(multiArtShell);

  // 3) Async hydration shell: starts as plain html fileShell, then hydrates into commentable-content
  const asyncShell = document.createElement('div');
  asyncShell.className = 'relative h-full w-full';
  asyncShell.__reactFiber$host = {
    return: {
      memoizedProps: { fileUri: 'file:///projects/demo/async-target.html' },
    },
  };
  auxSplit.appendChild(asyncShell);

  // 4) Control: ordinary .html fileView shell must still auto-preview cleanly
  const normalHtmlShell = document.createElement('div');
  normalHtmlShell.className = 'relative h-full w-full';
  normalHtmlShell.__reactFiber$host = {
    return: {
      memoizedProps: {
        tab: { content: { type: 'fileView' } },
        fileUri: 'file:///projects/demo/site/index.html',
      },
    },
  };
  const editorNode = document.createElement('div');
  editorNode.className = 'monaco-editor-host';
  normalHtmlShell.appendChild(editorNode);
  auxSplit.appendChild(normalHtmlShell);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46820', token: 'tok_plan_guard' });
    await flushMicrotasks();

    let layers = document.querySelectorAll('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
    let paths = Array.from(layers).map((el) => el.getAttribute('data-wb-path'));
    assert.equal(paths.includes('/projects/demo/index.html'), false, 'Plan markdown nested entity-pill/artifact-card must never trigger HTML overlay');
    assert.equal(paths.includes('/projects/demo/site/index.html'), true, 'Normal .html fileView must still auto-preview');
    assert.equal(paths.includes('/projects/demo/async-target.html'), true, 'Initial plain html shell mounts before artifact hydration');

    // Hydrate asyncShell with commentable-content -> reconcile must immediately unmount the stale HTML overlay
    const lateComment = document.createElement('div');
    lateComment.setAttribute('data-testid', 'commentable-content');
    asyncShell.appendChild(lateComment);
    client._scanRoot(auxSplit);
    await flushMicrotasks();

    layers = document.querySelectorAll('#ag-prism-aux-portal [data-testid="ag-omni-aux-layer"]');
    paths = Array.from(layers).map((el) => el.getAttribute('data-wb-path'));
    assert.equal(paths.includes('/projects/demo/async-target.html'), false, 'Async artifact hydration must unmount stale HTML overlay');
    assert.equal(paths.length, 1, 'Only the genuine .html fileView layer should remain mounted');
    assert.equal(paths[0], '/projects/demo/site/index.html');
  } finally {
    client.destroy();
  }
});

test('P4: syncAllAuxLayerRects batches all getBoundingClientRect reads before layer.style writes with 1 read per portal & composer', async () => {
  const env = createFakeDomEnvironment();
  const { window, document } = env;
  mountMockHostRoot(document, { withBrowserCtx: true, withV2: true });

  const trace = [];
  let portalReads = 0;
  let composerBaseReads = 0;
  let composerMenuReads = 0;
  let auxLayersCreated = 0;

  const origCreateEl = document.createElement.bind(document);
  document.createElement = (tag) => {
    const el = origCreateEl(tag);
    const origSetAttr = el.setAttribute.bind(el);
    el.setAttribute = (k, v) => {
      origSetAttr(k, v);
      if (k === 'data-ag-prism-aux-portal' && v === '1' && !el.__trappedPortal) {
        el.__trappedPortal = true;
        el.getBoundingClientRect = () => {
          portalReads += 1;
          trace.push(['read', 'portal']);
          return { left: 400, top: 40, width: 700, height: 760, right: 1100, bottom: 800 };
        };
      }
      if (k === 'data-testid' && v === 'ag-omni-aux-layer' && !el.__trappedLayer) {
        el.__trappedLayer = true;
        const idx = auxLayersCreated++;
        const rawStyle = el.style || {};
        el.style = new Proxy(rawStyle, {
          set(t, prop, val) {
            if (prop === 'display' || prop === 'position' || prop === 'left' || prop === 'top' || prop === 'width' || prop === 'height') {
              trace.push(['write', `layer${idx}.${String(prop)}`]);
            }
            t[prop] = val;
            return true;
          },
        });
      }
    };
    return el;
  };

  const focusScope = document.createElement('div');
  focusScope.setAttribute('data-side-panel-focus-scope', 'true');
  focusScope.getBoundingClientRect = () => ({ left: 400, top: 40, width: 700, height: 760, right: 1100, bottom: 800 });

  const auxSplit = document.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');

  const mkShell = (idx, fileUri, top) => {
    const sh = document.createElement('div');
    sh.className = 'relative h-full w-full';
    sh.setAttribute('data-side-panel-body', '1');
    sh.getBoundingClientRect = () => {
      trace.push(['read', `host${idx}`]);
      return { left: 400, top, width: 700, height: 340, right: 1100, bottom: top + 340 };
    };
    sh.__reactFiber$host = { return: { memoizedProps: { fileUri } } };
    return sh;
  };
  const s1 = mkShell(0, 'file:///C:/repo/one.html', 80);
  const s2 = mkShell(1, 'file:///C:/repo/two.html', 440);
  focusScope.appendChild(s1);
  focusScope.appendChild(s2);

  const compHost = document.createElement('div');
  compHost.setAttribute('data-testid', 'aux-pane-floating-composer-host');
  const compBase = document.createElement('div');
  compBase.getBoundingClientRect = () => {
    composerBaseReads += 1;
    trace.push(['read', 'composerBase']);
    return { left: 420, top: 700, width: 660, height: 80, right: 1080, bottom: 780 };
  };
  const compMenu = document.createElement('div');
  compMenu.setAttribute('role', 'menu');
  compMenu.getBoundingClientRect = () => {
    composerMenuReads += 1;
    trace.push(['read', 'composerMenu']);
    return { left: 420, top: 650, width: 300, height: 50, right: 720, bottom: 700 };
  };
  compHost.appendChild(compBase);
  compHost.appendChild(compMenu);
  focusScope.appendChild(compHost);

  auxSplit.appendChild(focusScope);
  document.body.appendChild(auxSplit);

  const client = omniMod.createOmniClient({ window, document });
  try {
    client.sync({ omniModule: 'on' }, { baseUrl: 'http://127.0.0.1:46899', token: 'tok_p4' });
    await flushMicrotasks();

    // Clear initial mount trace, then reset counters and invoke a fresh syncAllAuxLayerRects pass via resize
    trace.length = 0;
    portalReads = 0;
    composerBaseReads = 0;
    composerMenuReads = 0;
    window.dispatchEvent({ type: 'resize' });
    await new Promise((r) => setTimeout(r, 80));

    const firstWriteIdx = trace.findIndex(([kind]) => kind === 'write');
    const lastReadIdx = trace.map(([kind], i) => (kind === 'read' ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
    assert.ok(firstWriteIdx > 0 && lastReadIdx >= 0, `Expected batched reads and writes in syncAllAuxLayerRects trace: ${JSON.stringify(trace)}`);
    assert.ok(lastReadIdx < firstWriteIdx, `Every getBoundingClientRect read must happen BEFORE any style write (lastRead=${lastReadIdx}, firstWrite=${firstWriteIdx})`);
    assert.equal(portalReads, 1, 'Shared scoped portal getBoundingClientRect must be read once across all layers');
    assert.equal(composerBaseReads, 1, 'Floating composer base getBoundingClientRect must be read once per syncAllAuxLayerRects pass');
    assert.equal(composerMenuReads, 1, 'Floating composer menu getBoundingClientRect must be read once per syncAllAuxLayerRects pass');
  } finally {
    client.destroy();
  }
});
