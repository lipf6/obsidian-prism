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

const antiMod = require(path.join(ROOT, 'vendor', 'codex-flow', 'codex-flow-antifrustration.js'));
const custNavMod = require(path.join(ROOT, 'vendor', 'codex-flow', 'codex-flow-customizations-nav.js'));
const flowClient = require(path.join(ROOT, 'vendor', 'codex-flow', 'codex-flow-client.js'));

const CANONICAL_11_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const NON_CJK_8_LOCALES = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const SVG_NS = 'http://www.w3.org/2000/svg';

function createMiniDom(initialPath = '/conversations/conv-a') {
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
    for (const m of rest.matchAll(/\[([^\]=*~|^$]+)(?:([*~|^$]?=)"([^"]*)"(\s+i)?)?\]/g)) {
      const attr = m[1], op = m[2], val = m[3], ci = Boolean(m[4]);
      if (!el.hasAttribute(attr)) return false;
      if (op) {
        const cur = String(el.getAttribute(attr) || '');
        const a = ci ? cur.toLowerCase() : cur;
        const b = ci ? String(val).toLowerCase() : String(val);
        if (op === '=' && a !== b) return false;
        if (op === '*=' && !a.includes(b)) return false;
      }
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
      this.scrollHeight = 1000;
      this.clientHeight = 500;
      this.disabled = false;
      this._text = '';
      this.scrolledIntoView = 0;
      this.focused = 0;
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
        toggle: (c, force) => {
          const has = this.classList.contains(c);
          const next = typeof force === 'boolean' ? force : !has;
          if (next) this.classList.add(c); else this.classList.remove(c);
          return next;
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
    focus() { this.focused += 1; doc.activeElement = this; }
    scrollIntoView() { this.scrolledIntoView += 1; }
    scrollTo(arg) { this.scrollTop = typeof arg === 'object' ? Number(arg.top) || 0 : Number(arg) || 0; }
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
    addEventListener(type, fn) {
      const list = listenersByNode.get(this) || [];
      list.push({ type, fn });
      listenersByNode.set(this, list);
    }
    removeEventListener(type, fn) {
      const list = listenersByNode.get(this) || [];
      listenersByNode.set(this, list.filter((e) => !(e.type === type && e.fn === fn)));
    }
    dispatchEvent(ev) {
      const event = Object.assign({ target: this, preventDefault() {}, stopPropagation() {} }, ev);
      const list = [...(listenersByNode.get(this) || [])];
      for (const e of list) if (e.type === event.type) e.fn(event);
      return true;
    }
    click() { this.dispatchEvent({ type: 'click', target: this }); }
  }

  const rafQueue = [];
  let rafId = 1;
  const winListeners = [];
  const historyStack = [initialPath];
  let historyIdx = 0;

  const doc = {
    documentElement: new MiniNode('html'),
    head: new MiniNode('head'),
    body: new MiniNode('body'),
    activeElement: null,
    createElement: (tag) => new MiniNode(tag),
    createElementNS: (ns, tag) => new MiniNode(tag, ns),
    getElementById: (id) => doc.documentElement.querySelector('#' + id),
    querySelector: (sel) => doc.documentElement.querySelector(sel),
    querySelectorAll: (sel) => doc.documentElement.querySelectorAll(sel),
  };
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  const location = { pathname: initialPath, search: '', hash: '' };
  const history = {
    pushState(_st, _title, url) {
      historyStack.splice(historyIdx + 1);
      historyStack.push(String(url));
      historyIdx = historyStack.length - 1;
      location.pathname = String(url);
    },
    replaceState(_st, _title, url) {
      historyStack[historyIdx] = String(url);
      location.pathname = String(url);
    },
    back() {
      if (historyIdx > 0) {
        historyIdx -= 1;
        location.pathname = historyStack[historyIdx];
        win.dispatchEvent({ type: 'popstate' });
      }
    },
  };

  class FakeEvent { constructor(type) { this.type = type; } }

  const win = {
    document: doc,
    location,
    history,
    Event: FakeEvent,
    PopStateEvent: FakeEvent,
    navigator: { language: 'zh-CN' },
    addEventListener(type, fn) { winListeners.push({ type, fn }); },
    removeEventListener(type, fn) {
      for (let i = winListeners.length - 1; i >= 0; i--) {
        if (winListeners[i].type === type && winListeners[i].fn === fn) winListeners.splice(i, 1);
      }
    },
    dispatchEvent(ev) {
      for (const e of [...winListeners]) if (e.type === ev.type) e.fn(ev);
      return true;
    },
    requestAnimationFrame(fn) { const id = rafId++; rafQueue.push({ id, fn }); return id; },
    cancelAnimationFrame(id) {
      const idx = rafQueue.findIndex((r) => r.id === id);
      if (idx >= 0) rafQueue.splice(idx, 1);
    },
  };

  return {
    win, doc,
    flushRaf: () => { const q = rafQueue.splice(0); for (const r of q) r.fn(); },
    getWinListenerCount: () => winListeners.length,
  };
}

test('S3 static hygiene & 11-locale checks (0 BOM/CRLF, line/byte caps, 0 DOM sinks, pure ASCII CSS, 0 CJK in 8 non-CJK)', () => {
  const checks = [
    ['vendor/codex-flow/codex-flow-antifrustration.js', 720, antiMod.ANTIFRUSTRATION_CSS, antiMod.I18N, antiMod.SUPPORTED_LOCALES],
    ['vendor/codex-flow/codex-flow-customizations-nav.js', 240, custNavMod.CUST_NAV_CSS, custNavMod.I18N, custNavMod.SUPPORTED_LOCALES],
  ];
  const bannedSink = new RegExp(['inner' + 'HTML', 'outer' + 'HTML', 'insertAdjacent' + 'HTML', 'DOM' + 'Parser', 'foreign' + 'Object'].join('|'));

  for (const [rel, maxLines, css, i18n, locales] of checks) {
    const buf = fs.readFileSync(path.join(ROOT, ...rel.split('/')));
    const src = buf.toString('utf8');
    assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, `${rel} must have 0 BOM`);
    assert.equal(/\r\n/.test(src), false, `${rel} must use LF`);
    assert.ok(src.split('\n').length <= maxLines, `${rel} lines ${src.split('\n').length} must be <= ${maxLines}`);
    assert.ok(buf.length <= 40960, `${rel} bytes ${buf.length} must be <= 40960`);
    assert.equal(bannedSink.test(src), false, `${rel} must have 0 HTML sinks`);
    assert.equal(/[^\x09\x0A\x0D\x20-\x7E]/.test(css), false, `${rel} CSS must be pure ASCII`);
    assert.equal(/:has\(/i.test(css), false, `${rel} CSS must have 0 :has(`);
    assert.equal(/#B6CEFF|#DCE6FF|rgba\(\s*164\s*,\s*196\s*,\s*255/i.test(css), false, `${rel} CSS must avoid hardcoded cold blue`);
    assert.ok(css.includes('--ag-prism-'), `${rel} CSS must use --ag-prism-* tokens`);

    assert.deepEqual([...locales], CANONICAL_11_LOCALES);
    assert.equal('yue' in i18n, false);
    const enKeys = Object.keys(i18n.en);
    for (const loc of CANONICAL_11_LOCALES) {
      assert.ok(i18n[loc], `${rel} missing locale ${loc}`);
      for (const k of enKeys) {
        const val = i18n[loc][k];
        assert.equal(typeof val, 'string');
        assert.ok(val.trim().length > 0);
        if (NON_CJK_8_LOCALES.includes(loc)) assert.equal(CJK_RE.test(val), false, `${rel} ${loc}.${k} leaked CJK`);
      }
    }
  }
});

test('S3 #267: scroll-up lock blocks host hijack, shows 6px dot on scroll-bottom, unlocks on click/bottom, restores LRU across cascadeIds', () => {
  const { win, doc, flushRaf } = createMiniDom('/conversations/conv-a');
  let now = 1000;
  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', 'conv-a');
  const vp = doc.createElement('div');
  vp.setAttribute('data-testid', 'autoscroll-viewport');
  vp.scrollHeight = 2000;
  vp.clientHeight = 600;
  vp.scrollTop = 1400; // at bottom
  const scrollBtn = doc.createElement('button');
  scrollBtn.className = 'agy-scroll-bottom';
  conv.appendChild(vp);
  conv.appendChild(scrollBtn);
  doc.body.appendChild(conv);

  const ctl = antiMod.createAntiFrustrationController({ win, doc, getLang: () => 'zh-CN', now: () => now });

  // 1) User scrolls up > 96px from bottom -> locks
  vp.dispatchEvent({ type: 'wheel', deltaY: -120 });
  vp.scrollTop = 500;
  vp.dispatchEvent({ type: 'scroll' });
  assert.equal(ctl.getDebugState().locked, true);

  // 2) Host streaming appends content and tries to hijack scrollTop to bottom -> blocked & 6px dot mounted (NO ugly pill)
  now += 800;
  vp.scrollHeight = 2400;
  vp.scrollTop = 1800;
  vp.dispatchEvent({ type: 'scroll' });
  assert.equal(vp.scrollTop, 500, 'scroll-up lock must block host auto-scroll hijack');
  assert.equal(doc.querySelector('.ag-af-new-out-pill'), null, 'legacy floating pill must be deleted');
  const dot = scrollBtn.querySelector('.ag-af-new-out-dot');
  assert.ok(dot, 'subtle 6px dot must mount on .agy-scroll-bottom');
  assert.equal(dot.getAttribute('aria-hidden'), 'true');
  assert.ok(dot.getAttribute('title'));

  // 3) Switch conversation to conv-b, then back to conv-a -> LRU restores scrollTop=500 & locked=true
  conv.setAttribute('data-cascade-id', 'conv-b');
  vp.scrollTop = 1200;
  ctl.sync();
  assert.equal(ctl.getDebugState().curCid, 'conv-b');
  conv.setAttribute('data-cascade-id', 'conv-a');
  vp.scrollTop = 1800;
  ctl.sync();
  flushRaf();
  assert.equal(vp.scrollTop, 500, 'LRU must restore remembered scrollTop on conversation switch');
  assert.equal(ctl.getDebugState().locked, true);

  // 4) User scrolling to bottom unlocks & removes dot cleanly
  vp.scrollHeight = 2400;
  vp.dispatchEvent({ type: 'wheel', deltaY: 120 });
  vp.scrollTop = 1800;
  vp.dispatchEvent({ type: 'scroll' });
  assert.equal(ctl.getDebugState().locked, false);
  assert.equal(doc.querySelector('.ag-af-new-out-dot'), null);

  ctl.destroy();
  assert.equal(doc.querySelector('.ag-af-new-out-dot'), null);
});

test('S3 #269: queued card injects 0 recall buttons (native Edit covers recall); permission card folds details while skipping editable aria-hidden overlays and approve/reject buttons', () => {
  const { win, doc } = createMiniDom();

  // Queued message card (both header and [data-queued-msg-id] rows must stay untouched)
  const qCard = doc.createElement('div');
  qCard.setAttribute('data-testid', 'queued-messages-card');
  const qHdr = doc.createElement('div');
  const qToggle = doc.createElement('button');
  qToggle.setAttribute('data-testid', 'queued-messages-expand-button');
  qHdr.appendChild(qToggle);
  const qRow = doc.createElement('div');
  qRow.setAttribute('data-queued-msg-id', 'q-1');
  const qText = doc.createElement('span');
  qText.textContent = 'Please refactor the parser after tests pass';
  const editBtn = doc.createElement('button');
  editBtn.setAttribute('data-queued-action', 'edit');
  const delBtn = doc.createElement('button');
  delBtn.setAttribute('data-queued-action', 'delete');
  qRow.appendChild(qText);
  qRow.appendChild(editBtn);
  qRow.appendChild(delBtn);
  qCard.appendChild(qHdr);
  qCard.appendChild(qRow);
  doc.body.appendChild(qCard);

  // Permission card with normal long code (>72 chars), 5-item dir list (>3), editable aria-hidden <pre> + textarea overlay, AND Approve/Reject buttons
  const permCard = doc.createElement('div');
  permCard.setAttribute('data-testid', 'inline-permission-card');
  const longCode = doc.createElement('code');
  longCode.textContent = 'C:\\workspace_program\\antigravity\\obsidian-prism-feats\\v110-codex-ux\\vendor\\codex-flow\\codex-flow-antifrustration.js --verify-strict';
  const editorGrid = doc.createElement('div');
  const overlayPre = doc.createElement('pre');
  overlayPre.setAttribute('aria-hidden', 'true');
  overlayPre.textContent = 'C:\\workspace_program\\antigravity\\obsidian-prism-feats\\v110-codex-ux\\vendor\\codex-flow\\editable-command-longer-than-72-chars.ps1';
  const targetEd = doc.createElement('textarea');
  targetEd.setAttribute('data-testid', 'permission-target-editor');
  editorGrid.appendChild(overlayPre);
  editorGrid.appendChild(targetEd);
  const dirList = doc.createElement('ul');
  for (let i = 1; i <= 5; i++) {
    const li = doc.createElement('li');
    li.textContent = `/workspace/dir-${i}`;
    dirList.appendChild(li);
  }
  const actionsWrap = doc.createElement('div');
  const approveBtn = doc.createElement('button');
  approveBtn.setAttribute('data-testid', 'approve-button');
  approveBtn.textContent = 'Approve';
  const rejectBtn = doc.createElement('button');
  rejectBtn.setAttribute('data-testid', 'reject-button');
  rejectBtn.textContent = 'Reject';
  actionsWrap.appendChild(approveBtn);
  actionsWrap.appendChild(rejectBtn);
  permCard.appendChild(longCode);
  permCard.appendChild(editorGrid);
  permCard.appendChild(dirList);
  permCard.appendChild(actionsWrap);
  doc.body.appendChild(permCard);

  const ctl = antiMod.createAntiFrustrationController({ win, doc, getLang: () => 'zh-CN' });

  // 1) Native queued edit/delete covers recall; Prism never injects .ag-af-recall-btn
  assert.equal(qCard.querySelector('.ag-af-recall-btn'), null, 'must never inject duplicate .ag-af-recall-btn');

  // 2) Normal long path & >3 list folded; editable aria-hidden overlay <pre> & Approve/Reject NEVER folded/hidden
  assert.equal(longCode.classList.contains('ag-af-perm-folded'), true);
  assert.equal(overlayPre.classList.contains('ag-af-perm-folded'), false, 'aria-hidden editable overlay <pre> must never be folded');
  assert.equal(editorGrid.querySelector('.ag-af-perm-toggle'), null, 'must not insert fold toggle beside permission-target-editor');
  assert.equal(dirList.children[2].classList.contains('ag-af-perm-item-hidden'), false);
  assert.equal(dirList.children[3].classList.contains('ag-af-perm-item-hidden'), true);
  assert.equal(dirList.children[4].classList.contains('ag-af-perm-item-hidden'), true);
  assert.equal(approveBtn.disabled, false);
  assert.equal(approveBtn.classList.contains('ag-af-perm-folded'), false);
  assert.equal(approveBtn.classList.contains('ag-af-perm-item-hidden'), false);
  assert.equal(rejectBtn.disabled, false);

  // Clicking toggle expands cleanly
  const toggles = permCard.querySelectorAll('.ag-af-perm-toggle');
  assert.equal(toggles.length, 2);
  toggles.forEach((b) => b.click());
  assert.equal(longCode.classList.contains('ag-af-perm-folded'), false);
  assert.equal(dirList.children[3].classList.contains('ag-af-perm-item-hidden'), false);

  ctl.destroy();
  assert.equal(permCard.querySelectorAll('.ag-af-perm-toggle').length, 0);
  assert.equal(qCard.querySelector('.ag-af-recall-btn'), null);
});

test('S3 #266 & #267 unread-badge yield: retires legacy side-bar & dead subagent badge while yielding .ag-af-new-out-dot to native unread badge', () => {
  const { win, doc } = createMiniDom();
  const strip = doc.createElement('div');
  strip.setAttribute('data-side-panel-strip', '1');
  const tab1 = doc.createElement('button');
  tab1.setAttribute('data-subagent-id', 'sub-1');
  tab1.textContent = 'Explore';
  strip.appendChild(tab1);
  doc.body.appendChild(strip);

  const subPane = doc.createElement('div');
  subPane.setAttribute('data-testid', 'subagent-tab-conversation');
  subPane.setAttribute('data-subagent-id', 'sub-1');
  const subPerm = doc.createElement('div');
  subPerm.setAttribute('data-testid', 'inline-permission-card');
  subPane.appendChild(subPerm);
  doc.body.appendChild(subPane);

  const scrollBtn = doc.createElement('button');
  scrollBtn.setAttribute('data-testid', 'scroll-to-bottom-button');
  const nativeUnread = doc.createElement('span');
  nativeUnread.setAttribute('data-testid', 'scroll-to-bottom-unread-badge');
  nativeUnread.textContent = '2';
  scrollBtn.appendChild(nativeUnread);
  doc.body.appendChild(scrollBtn);

  const ctl = antiMod.createAntiFrustrationController({ win, doc, getLang: () => 'zh-CN' });

  // 1) Legacy .ag-af-side-bar & dead 2.41.1-superseded .ag-af-subagent-badge never mount
  assert.equal(subPane.querySelector('.ag-af-side-bar'), null);
  assert.equal(tab1.querySelector('.ag-af-subagent-badge'), null);

  // 2) .ag-af-new-out-dot yields cleanly when native scroll-to-bottom-unread-badge is visible
  const vp = doc.createElement('div');
  vp.setAttribute('data-testid', 'conversation-view');
  vp.scrollHeight = 2000;
  vp.clientHeight = 500;
  vp.scrollTop = 200;
  doc.body.appendChild(vp);
  ctl.sync({ locked: true, hasNewOutput: true, vp });
  assert.equal(scrollBtn.querySelector('.ag-af-new-out-dot'), null, 'dot must yield when native unread badge is visible');

  ctl.destroy();
  assert.equal(subPane.querySelector('.ag-af-side-bar'), null);
});

test('S3 #270: 2500ms cooldown guards short chimes & Notification, NEVER blocks <video> or <audio controls>, 100% restored on destroy()', () => {
  const { win, doc } = createMiniDom();
  let now = 10000;
  let realPlayCalls = 0;
  function FakeHTMLMediaElement() {}
  FakeHTMLMediaElement.prototype.play = function origPlay() { realPlayCalls += 1; return Promise.resolve('played'); };
  win.HTMLMediaElement = FakeHTMLMediaElement;

  let realNotifies = 0;
  function FakeNotification(title) { realNotifies += 1; this.title = title; }
  FakeNotification.permission = 'granted';
  win.Notification = FakeNotification;

  const ctl = antiMod.createAntiFrustrationController({ win, doc, now: () => now, cooldownMs: 2500 });

  // 1) Short non-controlled <audio> chime: 1st plays, 2nd within 2500ms suppressed, 3rd after 2500ms plays
  const chime = Object.assign(new FakeHTMLMediaElement(), { tagName: 'AUDIO', controls: false, loop: false, duration: 1.1 });
  chime.play();
  now += 400;
  chime.play();
  assert.equal(realPlayCalls, 1);
  assert.equal(ctl.getDebugState().suppressedChimes, 1);

  // 2) <video> wallpaper, <audio controls>, and long audio (>4s) are NEVER intercepted even inside cooldown window
  const wallpaperVideo = Object.assign(new FakeHTMLMediaElement(), { tagName: 'VIDEO', controls: false, loop: true, duration: 2.0 });
  const controlledAudio = Object.assign(new FakeHTMLMediaElement(), { tagName: 'AUDIO', controls: true, loop: false, duration: 1.5 });
  const longAudio = Object.assign(new FakeHTMLMediaElement(), { tagName: 'AUDIO', controls: false, loop: false, duration: 45 });
  wallpaperVideo.play();
  controlledAudio.play();
  longAudio.play();
  assert.equal(realPlayCalls, 4, '<video>, <audio controls>, and long tracks must never be blocked');

  // After 2500ms cooldown expires, chime plays again
  now += 2200;
  chime.play();
  assert.equal(realPlayCalls, 5);

  // 3) Notification 2500ms cooldown
  const n1 = new win.Notification('Session 1 done');
  assert.equal(n1 instanceof FakeNotification, true);
  now += 300;
  const n2 = new win.Notification('Session 2 done');
  assert.equal(n2.suppressed, true);
  assert.equal(realNotifies, 1);
  assert.equal(ctl.getDebugState().suppressedNotifies, 1);
  now += 2300;
  new win.Notification('Session 3 done');
  assert.equal(realNotifies, 2);

  // 4) destroy() restores exact original play & Notification references
  ctl.destroy();
  assert.equal(FakeHTMLMediaElement.prototype.play.name, 'origPlay');
  assert.equal(win.Notification, FakeNotification);
});

test('S3 #225 & codex-flow-client integration: /customizations detail [<- Back] + scrollTop restore + 100% history restore on destroy()', () => {
  const { win, doc, flushRaf, getWinListenerCount } = createMiniDom('/customizations');
  const origPush = win.history.pushState;
  const origReplace = win.history.replaceState;

  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'customizations-list');
  listEl.scrollTop = 480;
  doc.body.appendChild(listEl);

  const flow = flowClient.createCodexFlowClient({ win, doc, config: { language: 'zh-CN' } });
  assert.equal(doc.querySelector('.ag-cf-cust-back'), null, 'list view must not show Back button');

  // User scrolls list to 480, then navigates to detail route
  listEl.dispatchEvent({ type: 'scroll' });
  win.history.pushState(null, '', '/customizations/skills/obsidian');
  const detailHdr = doc.createElement('div');
  detailHdr.setAttribute('data-testid', 'customizations-detail-header');
  doc.body.appendChild(detailHdr);
  flow.sync({ language: 'zh-CN' });

  const backBtn = doc.querySelector('.ag-cf-cust-back');
  assert.ok(backBtn, 'detail route must mount [<- Back] button');
  assert.equal(backBtn.getAttribute('data-ag-cs-prism-box'), '1');
  assert.equal(backBtn.getAttribute('data-ag-cs-prism-reflect'), 'bottom');
  assert.ok(backBtn.querySelector('svg'), 'back button SVG must render under read-only SVGElement.className');

  // Reset listEl.scrollTop to 0 (simulating remount) and click [<- Back]
  listEl.scrollTop = 0;
  backBtn.click();
  flushRaf();
  assert.equal(win.location.pathname, '/customizations');
  assert.equal(listEl.scrollTop, 480, 'returning to /customizations must restore saved scrollTop');
  assert.equal(doc.querySelector('.ag-cf-cust-back'), null, 'back button must unmount on list view');

  flow.destroy();
  assert.equal(win.history.pushState, origPush, 'destroy must restore original history.pushState');
  assert.equal(win.history.replaceState, origReplace, 'destroy must restore original history.replaceState');
  assert.equal(doc.getElementById(custNavMod.STYLE_ID), null);
  assert.equal(doc.getElementById(antiMod.STYLE_ID), null);
  assert.equal(getWinListenerCount(), 0);

  // Chained third-party wrapper after our hook: destroy() must degrade to transparent pass-through (zero null.apply crash!)
  const nav2 = custNavMod.createCustomizationsNavController({ win, doc, getLang: () => 'zh-CN' });
  const chainedPush = win.history.pushState;
  win.history.pushState = function thirdPartyWrap(...args) { return chainedPush.apply(this, args); };
  nav2.destroy();
  assert.doesNotThrow(() => win.history.pushState(null, '', '/customizations/after-destroy'));
  assert.equal(win.location.pathname, '/customizations/after-destroy');
  win.history.pushState = origPush;
});

test('S3 #267 top-prepend regression: loading older messages at top shifts scrollTop (+dH) without yanking back to 30 or lighting newOutput dot', () => {
  const { win, doc } = createMiniDom('/conversations/conv-long');
  let now = 1000;
  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', 'conv-long');
  const vp = doc.createElement('div');
  vp.setAttribute('data-testid', 'autoscroll-viewport');
  vp.scrollHeight = 2000;
  vp.clientHeight = 600;
  vp.scrollTop = 1400;
  const scrollBtn = doc.createElement('button');
  scrollBtn.className = 'agy-scroll-bottom';
  conv.appendChild(vp);
  conv.appendChild(scrollBtn);
  doc.body.appendChild(conv);

  const ctl = antiMod.createAntiFrustrationController({ win, doc, getLang: () => 'zh-CN', now: () => now });
  try {
    // 1) User wheels up near top (scrollTop = 30) -> locks at lockedTop = 30
    vp.dispatchEvent({ type: 'wheel', deltaY: -240 });
    vp.scrollTop = 30;
    vp.dispatchEvent({ type: 'scroll' });
    assert.equal(ctl.getDebugState().locked, true);

    // 2) Host prepends 2500px of older messages at top & native overflow-anchor shifts scrollTop from 30 -> 2530
    now += 300;
    vp.scrollHeight = 4500;
    vp.scrollTop = 2530;
    vp.dispatchEvent({ type: 'scroll' });
    assert.equal(vp.scrollTop, 2530, 'Top pagination scroll shift must NOT be yanked back to 30');
    assert.equal(ctl.getDebugState().hasNewOutput, false, 'Top pagination must NOT light hasNewOutput dot');
    assert.equal(doc.querySelector('.ag-af-new-out-dot'), null);

    // 3) Even if syncScrollGuard ticks right before the scroll event, pending top shift still prevents yank-back
    now += 300;
    vp.scrollHeight = 7000;
    ctl.sync();
    vp.scrollTop = 5030;
    vp.dispatchEvent({ type: 'scroll' });
    assert.equal(vp.scrollTop, 5030, 'Async syncScrollGuard + scroll top shift must NOT yank scrollTop back');
    assert.equal(ctl.getDebugState().hasNewOutput, false);

    // 4) Subsequent real auto-scroll hijack at bottom (without wheel) snaps back to shifted lockedTop=5030, NOT 30
    now += 300;
    vp.scrollHeight = 7400;
    vp.scrollTop = 6800;
    vp.dispatchEvent({ type: 'scroll' });
    assert.equal(vp.scrollTop, 5030, 'lockedTop must have advanced to 5030 so bottom hijack restores 5030');
    assert.equal(ctl.getDebugState().hasNewOutput, true);
  } finally {
    ctl.destroy();
  }
});

test('S3 #523 regression: unlocked sessions and first-frame switch scrollTop=0 never pollute LRU or yank back, while locked sessions (scrollTop > 0) restore anchor', () => {
  const { win, doc, flushRaf } = createMiniDom('/conversations/conv-u1');
  let now = 1000;
  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', 'conv-u1');
  const vp = doc.createElement('div');
  vp.setAttribute('data-testid', 'autoscroll-viewport');
  vp.scrollHeight = 2000;
  vp.clientHeight = 600;
  vp.scrollTop = 1400;
  conv.appendChild(vp);
  doc.body.appendChild(conv);

  const ctl = antiMod.createAntiFrustrationController({ win, doc, getLang: () => 'zh-CN', now: () => now });
  try {
    // 1) Initial session conv-u1 stays unlocked; sample normal scroll at bottom
    now += 600;
    vp.dispatchEvent({ type: 'scroll' });
    assert.equal(ctl.getDebugState().locked, false);
    assert.equal(ctl.getDebugState().lruSize, 0);

    // 2) Switch to conv-u2 where host first mounts viewport at scrollTop === 0 (before & during switch guard)
    conv.setAttribute('data-cascade-id', 'conv-u2');
    vp.scrollTop = 0;
    vp.dispatchEvent({ type: 'scroll' });
    ctl.sync();
    // Even if stray scroll or wheel-up fires on first frame while scrollTop === 0, must NOT lock or save scrollTop: 0
    now += 50;
    vp.dispatchEvent({ type: 'scroll' });
    vp.dispatchEvent({ type: 'wheel', deltaY: -120 });
    assert.equal(ctl.getDebugState().locked, false, 'first-frame switch scrollTop=0 must never lock');
    assert.equal(ctl.getDebugState().lruSize, 0, 'first-frame switch scrollTop=0 must never write scrollTop: 0 into LRU');

    // Host settles conv-u2 at bottom
    now += 600;
    vp.scrollTop = 1400;
    vp.dispatchEvent({ type: 'scroll' });
    assert.equal(ctl.getDebugState().locked, false);
    assert.equal(ctl.getDebugState().lruSize, 0);

    // 3) Switch to conv-locked where user genuinely scrolls up & locks (locked: true && scrollTop > 0)
    conv.setAttribute('data-cascade-id', 'conv-locked');
    vp.scrollHeight = 2400;
    vp.scrollTop = 1800;
    ctl.sync();
    now += 600;
    vp.dispatchEvent({ type: 'wheel', deltaY: -120 });
    vp.scrollTop = 420;
    vp.dispatchEvent({ type: 'scroll' });
    assert.equal(ctl.getDebugState().locked, true);
    assert.equal(ctl.getDebugState().lruSize, 1, 'only genuinely locked session with scrollTop > 0 writes LRU');

    // 4) Switch back to unlocked conv-u1 & conv-u2 -> vp.scrollTop stays at bottom, NEVER yanked to 0
    conv.setAttribute('data-cascade-id', 'conv-u1');
    vp.scrollHeight = 2000;
    vp.scrollTop = 1400;
    ctl.sync();
    flushRaf();
    assert.equal(vp.scrollTop, 1400, 'switching back to unlocked conv-u1 must never pull scrollTop to 0');
    assert.equal(ctl.getDebugState().locked, false);

    conv.setAttribute('data-cascade-id', 'conv-u2');
    vp.scrollTop = 1350;
    ctl.sync();
    flushRaf();
    assert.equal(vp.scrollTop, 1350, 'switching back to unlocked conv-u2 after prior switch scrollTop=0 must never pull scrollTop to 0');
    assert.equal(ctl.getDebugState().locked, false);

    // 5) Switch back to genuinely locked conv-locked -> restores exact reading anchor 420
    conv.setAttribute('data-cascade-id', 'conv-locked');
    vp.scrollHeight = 2400;
    vp.scrollTop = 1800;
    ctl.sync();
    flushRaf();
    assert.equal(vp.scrollTop, 420, 'genuinely locked session with scrollTop > 0 must restore reading anchor');
    assert.equal(ctl.getDebugState().locked, true);
  } finally {
    ctl.destroy();
  }
});

test('Wave 4 Slice 4-A: Write->Read reflow eliminated via readScrollSnapshot, one-time .ag-af-side-bar cleanup & detached foldedNodes pruning', () => {
  const { win, doc } = createMiniDom('/conversations/conv-r1');
  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', 'conv-r1');
  const vp = doc.createElement('div');
  vp.setAttribute('data-testid', 'autoscroll-viewport');
  let scrollHeightReads = 0;
  let innerH = 2000;
  Object.defineProperty(vp, 'scrollHeight', {
    get() { scrollHeightReads += 1; return innerH; },
    set(v) { innerH = v; },
    configurable: true,
  });
  vp.clientHeight = 600;
  vp.scrollTop = 1400;
  conv.appendChild(vp);
  doc.body.appendChild(conv);

  // Stale .ag-af-side-bar present at init is cleaned ONCE at init, NOT queried every tick
  const staleBar = doc.createElement('div');
  staleBar.className = 'ag-af-side-bar';
  doc.body.appendChild(staleBar);

  let sideBarQueries = 0;
  const origQsa = doc.querySelectorAll.bind(doc);
  doc.querySelectorAll = (sel) => {
    if (sel === '.ag-af-side-bar') sideBarQueries += 1;
    return origQsa(sel);
  };

  const ctl = antiMod.createAntiFrustrationController({ win, doc, getLang: () => 'zh-CN' });
  try {
    assert.equal(doc.querySelector('.ag-af-side-bar'), null, 'Stale .ag-af-side-bar removed at init');
    assert.equal(sideBarQueries, 1, '.ag-af-side-bar query must run once at init');
    ctl.sync();
    ctl.sync();
    assert.equal(sideBarQueries, 1, 'Repeated sync() ticks must NOT re-query .ag-af-side-bar');

    // readScrollSnapshot() performs reads BEFORE writes; passing snapshot to sync(snap) does ZERO extra scrollHeight reads
    scrollHeightReads = 0;
    const snap = ctl.readScrollSnapshot();
    const readsDuringSnap = scrollHeightReads;
    assert.ok(readsDuringSnap > 0);
    ctl.sync(snap);
    assert.equal(scrollHeightReads, readsDuringSnap, 'sync(snap) must reuse pre-read snapshot without Write->Read forced reflow');

    // foldedNodes prunes detached nodes on syncPermissionCards AND on cascade switch
    const perm1 = doc.createElement('div');
    perm1.setAttribute('data-testid', 'inline-permission-card');
    const long1 = doc.createElement('code');
    long1.textContent = 'x'.repeat(120);
    perm1.appendChild(long1);
    doc.body.appendChild(perm1);
    ctl.sync();
    assert.equal(ctl.getDebugState().foldedCount, 1);

    perm1.remove();
    ctl.sync();
    assert.equal(ctl.getDebugState().foldedCount, 0, 'syncPermissionCards must prune detached foldedNodes');

    const perm2 = doc.createElement('div');
    perm2.setAttribute('data-testid', 'inline-permission-card');
    const long2 = doc.createElement('code');
    long2.textContent = 'y'.repeat(120);
    perm2.appendChild(long2);
    doc.body.appendChild(perm2);
    ctl.sync();
    assert.equal(ctl.getDebugState().foldedCount, 1);

    perm2.remove();
    conv.setAttribute('data-cascade-id', 'conv-r2');
    ctl.sync();
    assert.equal(ctl.getDebugState().foldedCount, 0, 'Cascade switch (switchedCid) must prune detached foldedNodes');
  } finally {
    ctl.destroy();
  }
});

test('Issue #419: AGY 2.40.0 dual .agy-scroll-bottom mounts dot strictly on bottom btn, clears stray top dot, bottom click unlocks & top click records userScrollUpTs', () => {
  const { win, doc, getWinListenerCount } = createMiniDom('/conversations/conv-419');
  let now = 1000;
  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', 'conv-419');
  const vp = doc.createElement('div');
  vp.setAttribute('data-testid', 'autoscroll-viewport');
  vp.scrollHeight = 2400;
  vp.clientHeight = 600;
  vp.scrollTop = 1800;

  // DOM idx 0: top-4 Scroll to Top (with a stale dot to verify active cleanup)
  const topBtn = doc.createElement('button');
  topBtn.className = 'agy-scroll-bottom top-4';
  topBtn.setAttribute('aria-label', 'Scroll to Top');
  const staleDot = doc.createElement('span');
  staleDot.className = 'ag-af-new-out-dot';
  topBtn.appendChild(staleDot);

  // DOM idx 1: bottom-4 Scroll to Bottom
  const bottomBtn = doc.createElement('button');
  bottomBtn.className = 'agy-scroll-bottom bottom-4';
  bottomBtn.setAttribute('aria-label', '滚动到底部');
  const botIcon = doc.createElement('span');
  bottomBtn.appendChild(botIcon);

  conv.appendChild(vp);
  conv.appendChild(topBtn);
  conv.appendChild(bottomBtn);
  doc.body.appendChild(conv);

  const ctl = antiMod.createAntiFrustrationController({ win, doc, getLang: () => 'zh-CN', now: () => now });
  try {
    // 1) Scroll up and trigger host streaming -> dot mounts ONLY on bottomBtn, stale dot on topBtn is removed
    vp.dispatchEvent({ type: 'wheel', deltaY: -120 });
    vp.scrollTop = 500;
    vp.dispatchEvent({ type: 'scroll' });
    assert.equal(ctl.getDebugState().locked, true);

    now = 1800;
    vp.scrollHeight = 2800;
    vp.scrollTop = 2200;
    vp.dispatchEvent({ type: 'scroll' });
    assert.equal(vp.scrollTop, 500);
    assert.equal(ctl.getDebugState().hasNewOutput, true);
    assert.equal(ctl.getDebugState().lruSize, 1);
    assert.equal(topBtn.querySelector('.ag-af-new-out-dot'), null, 'Dot must never mount on top-4 Scroll to Top button');
    assert.ok(bottomBtn.querySelector('.ag-af-new-out-dot'), 'Dot must mount on bottom-4 Scroll to Bottom button');

    // 2) Clicking top-4 button records userScrollUpTs and does NOT unlock or clear dot/LRU
    now = 2500;
    win.dispatchEvent({ type: 'click', target: topBtn });
    assert.equal(ctl.getDebugState().userScrollUpTs, 2500);
    assert.equal(ctl.getDebugState().locked, true, 'Top button click must not unlock scroll lock');
    assert.equal(ctl.getDebugState().hasNewOutput, true);
    assert.equal(ctl.getDebugState().lruSize, 1);
    assert.ok(bottomBtn.querySelector('.ag-af-new-out-dot'));

    // 3) Clicking bottom-4 button (via inner child) immediately unlocks, clears dot, and deletes LRU
    now = 3200;
    win.dispatchEvent({ type: 'click', target: botIcon });
    assert.equal(ctl.getDebugState().locked, false, 'Bottom button click must immediately unlock');
    assert.equal(ctl.getDebugState().hasNewOutput, false, 'Bottom button click must clear hasNewOutput');
    assert.equal(ctl.getDebugState().lruSize, 0, 'Bottom button click must clear LRU entry');
    assert.equal(doc.querySelector('.ag-af-new-out-dot'), null, 'Bottom button click must remove dot');

    // 4) Clicking top-4 button when unlocked at bottom sets userScrollUpTs so native jump to top=0 locks cleanly
    vp.scrollTop = 2200;
    vp.dispatchEvent({ type: 'scroll' });
    now = 4000;
    win.dispatchEvent({ type: 'click', target: topBtn });
    assert.equal(ctl.getDebugState().userScrollUpTs, 4000);
    vp.scrollTop = 0;
    vp.dispatchEvent({ type: 'scroll' });
    assert.equal(ctl.getDebugState().locked, true, 'Scroll to top after top button click must lock at top');
  } finally {
    ctl.destroy();
  }
  assert.equal(getWinListenerCount(), 0, 'destroy() must remove click capture listener without leaking');
});

test('S3 #267 overlay scrollbar: held drag on host overlay-scrollbar outside the viewport scrolls down while locked (even > 1500ms), stream guard returns on release, listeners removed', () => {
  const { win, doc, getWinListenerCount } = createMiniDom('/conversations/conv-bar');
  let now = 1000;
  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', 'conv-bar');
  const vp = doc.createElement('div');
  vp.setAttribute('data-testid', 'autoscroll-viewport');
  vp.scrollHeight = 4000;
  vp.clientHeight = 600;
  vp.scrollTop = 3400;
  vp.getBoundingClientRect = () => ({ left: 0, right: 900, top: 0, bottom: 800 });
  const msg = doc.createElement('p');
  vp.appendChild(msg);
  conv.appendChild(vp);
  // Host mounts the overlay scrollbar OUTSIDE the viewport; its track runs below the viewport over the composer,
  // so a small thumb in a long conversation can sit entirely below the viewport bottom
  const bar = doc.createElement('div');
  bar.setAttribute('data-testid', 'overlay-scrollbar');
  bar.getBoundingClientRect = () => ({ left: 892, right: 900, top: 2, bottom: 900 });
  const thumb = doc.createElement('div');
  thumb.className = 'fixed';
  thumb.setAttribute('data-testid', 'overlay-scrollbar-thumb');
  thumb.getBoundingClientRect = () => ({ left: 892, right: 900, top: 850, bottom: 880 });
  bar.appendChild(thumb);
  // A side-panel overlay scrollbar far right of the main viewport must not unlock the main pane
  const sideBar = doc.createElement('div');
  sideBar.setAttribute('data-testid', 'overlay-scrollbar');
  sideBar.getBoundingClientRect = () => ({ left: 1500, right: 1508, top: 0, bottom: 800 });
  // A composer overlay scrollbar entirely below the viewport must not count either
  const composerBar = doc.createElement('div');
  composerBar.setAttribute('data-testid', 'overlay-scrollbar');
  composerBar.getBoundingClientRect = () => ({ left: 892, right: 900, top: 820, bottom: 900 });
  doc.body.appendChild(composerBar);
  doc.body.appendChild(conv);
  doc.body.appendChild(bar);
  doc.body.appendChild(sideBar);

  const ctl = antiMod.createAntiFrustrationController({ win, doc, getLang: () => 'zh-CN', now: () => now });
  const scrollTo = (top) => { vp.scrollTop = top; vp.dispatchEvent({ type: 'scroll' }); return vp.scrollTop; };
  try {
    vp.dispatchEvent({ type: 'wheel', deltaY: -120 });
    scrollTo(1000);
    assert.equal(ctl.getDebugState().locked, true);
    now = 3000;
    assert.equal(scrollTo(1500), 1000, 'non-user scroll down while locked must still snap back');

    // 1) Press the overlay thumb (outside viewport) -> dragging down follows the thumb, no snap-back
    now = 4000;
    win.dispatchEvent({ type: 'pointerdown', button: 0, target: thumb });
    assert.equal(ctl.getDebugState().ptrHeld, true, 'thumb below the viewport bottom must resolve to the track rect');
    assert.equal(scrollTo(1400), 1400, 'overlay scrollbar drag down must not snap back');
    win.dispatchEvent({ type: 'pointerup', isPrimary: false, target: thumb });
    assert.equal(ctl.getDebugState().ptrHeld, true, 'secondary touch cannot end primary hold');
    // 2) Long hold > 1500ms with no new pointer events stays user-driven
    now = 7000;
    assert.equal(scrollTo(2000), 2000, 'held drag beyond 1500ms must still be allowed');
    assert.equal(scrollTo(1800), 1800, 'dragging back up stays allowed');
    assert.equal(ctl.getDebugState().locked, true);

    // 3) Release: the trailing frame (< 400ms) still counts, later non-user scroll snaps back again
    now = 7200;
    win.dispatchEvent({ type: 'pointerup', button: 0, target: thumb });
    assert.equal(ctl.getDebugState().ptrHeld, false);
    now = 7300;
    assert.equal(scrollTo(1900), 1900, 'trailing scroll frame right after release is still user-driven');
    now = 9000;
    assert.equal(scrollTo(2600), 1900, 'after pointerup a non-user scroll down must snap back (stream guard preserved)');
    assert.equal(ctl.getDebugState().hasNewOutput, true);

    // 4) Non-primary button, far side-panel scrollbar and unrelated targets are ignored
    win.dispatchEvent({ type: 'pointerdown', button: 2, target: thumb });
    assert.equal(ctl.getDebugState().ptrHeld, false);
    win.dispatchEvent({ type: 'pointerdown', button: 0, target: sideBar });
    assert.equal(ctl.getDebugState().ptrHeld, false, 'side-panel overlay scrollbar must not unlock the main pane');
    win.dispatchEvent({ type: 'pointerdown', button: 0, target: composerBar });
    assert.equal(ctl.getDebugState().ptrHeld, false, 'overlay scrollbar below the viewport must not unlock the main pane');
    win.dispatchEvent({ type: 'pointerdown', button: 0, target: doc.body });
    assert.equal(ctl.getDebugState().ptrHeld, false);

    // 5) In-viewport hold is held until pointercancel; window blur also ends a hold
    win.dispatchEvent({ type: 'pointerdown', button: 0, target: msg });
    assert.equal(ctl.getDebugState().ptrHeld, true);
    win.dispatchEvent({ type: 'pointercancel', target: msg });
    assert.equal(ctl.getDebugState().ptrHeld, false);
    win.dispatchEvent({ type: 'pointerdown', button: 0, target: thumb });
    win.dispatchEvent({ type: 'blur', target: win });
    assert.equal(ctl.getDebugState().ptrHeld, false);
    win.dispatchEvent({ type: 'pointerdown', button: 0, target: thumb });
    ctl.sync({ vp, cid: 'other-chat', top: 1000, sh: 4000, dist: 2400 });
    assert.equal(ctl.getDebugState().ptrHeld, false, 'hold must not follow a conversation switch');
  } finally {
    ctl.destroy();
  }
  assert.equal(getWinListenerCount(), 0, 'destroy() must remove click + pointer capture and blur listeners');
  win.dispatchEvent({ type: 'pointerdown', button: 0, target: thumb });
  assert.equal(ctl.getDebugState().ptrHeld, false);
});
