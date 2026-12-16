import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const domBusMod = require(path.join(ROOT, 'src/runtime/dom-bus.js'));

const THOUGHT_CLIENT_SRC = fs.readFileSync(path.join(ROOT, 'vendor/thought-translator/thought-client.js'), 'utf8');
const THOUGHT_DEPS_SRC = ['thought-markdown-pills.js', 'thought-stream-dom.js'].map((f) => fs.readFileSync(path.join(ROOT, 'vendor/thought-translator', f), 'utf8')).join(';\n');
const THOUGHT_UI_SRC = fs.readFileSync(path.join(ROOT, 'vendor/thought-translator/thought-settings-ui.js'), 'utf8');

const CANONICAL_9_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr'];
const NON_CJK_LOCALES = ['en', 'ko', 'es', 'fr', 'de', 'tr'];
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;

function createDomSandbox(opts = {}) {
  function matchesSimple(el, rawSel) {
    const sel = String(rawSel || '').trim();
    if (!sel || !el || el.nodeType !== 1) return false;
    let rest = sel;
    const tagMatch = rest.match(/^[a-zA-Z0-9-]+/);
    if (tagMatch) {
      if (el.tagName !== tagMatch[0].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      if (!el.classList.contains(m[1])) return false;
    }
    for (const m of rest.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
      if (!el.hasAttribute(m[1])) return false;
      if (m[2] !== undefined && el.getAttribute(m[1]) !== m[2]) return false;
    }
    return true;
  }

  function matchesSelectorList(el, sel) {
    return String(sel || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .some((part) => matchesSimple(el, part));
  }

  function makeEl(tag, ownerDoc) {
    const attrs = new Map();
    const classes = new Set();
    const listeners = new Map();
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      ownerDocument: ownerDoc,
      children: [],
      childNodes: [],
      parentElement: null,
      hidden: false,
      disabled: false,
      value: '',
      placeholder: '',
      title: '',
      style: {
        minHeight: '',
        removeProperty(k) {
          if (k === 'min-height') this.minHeight = '';
        },
      },
      get isConnected() {
        let cur = el;
        while (cur) {
          if (cur === ownerDoc.documentElement) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      get nextElementSibling() {
        if (!el.parentElement) return null;
        const sibs = el.parentElement.children;
        const idx = sibs.indexOf(el);
        return idx >= 0 && idx + 1 < sibs.length ? sibs[idx + 1] : null;
      },
      get previousElementSibling() {
        if (!el.parentElement) return null;
        const sibs = el.parentElement.children;
        const idx = sibs.indexOf(el);
        return idx > 0 ? sibs[idx - 1] : null;
      },
      get firstChild() {
        return el.childNodes[0] || null;
      },
      classList: {
        add: (...cs) => cs.forEach((c) => c && classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c),
      },
      get className() {
        return [...classes].join(' ');
      },
      set className(v) {
        classes.clear();
        String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
      },
      get textContent() {
        if (el._text !== undefined && el.childNodes.length === 0) return el._text;
        return el.childNodes.map((n) => n.textContent ?? n.nodeValue ?? '').join('');
      },
      set textContent(v) {
        el.children.length = 0;
        el.childNodes.length = 0;
        el._text = String(v ?? '');
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      hasAttribute(k) {
        return attrs.has(k);
      },
      removeAttribute(k) {
        attrs.delete(k);
      },
      toggleAttribute(k, force) {
        const next = force === undefined ? !attrs.has(k) : Boolean(force);
        if (next) attrs.set(k, '');
        else attrs.delete(k);
        return next;
      },
      appendChild(child) {
        if (child.parentElement) child.parentElement.removeChild(child);
        child.parentElement = el;
        el.childNodes.push(child);
        if (child.nodeType === 1) el.children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        if (child.parentElement) child.parentElement.removeChild(child);
        child.parentElement = el;
        const idx = ref ? el.childNodes.indexOf(ref) : -1;
        if (idx >= 0) el.childNodes.splice(idx, 0, child);
        else el.childNodes.push(child);
        if (child.nodeType === 1) {
          const cIdx = ref ? el.children.indexOf(ref) : -1;
          if (cIdx >= 0) el.children.splice(cIdx, 0, child);
          else el.children.unshift(child);
        }
        return child;
      },
      removeChild(child) {
        const i = el.childNodes.indexOf(child);
        if (i >= 0) el.childNodes.splice(i, 1);
        const ci = el.children.indexOf(child);
        if (ci >= 0) el.children.splice(ci, 1);
        child.parentElement = null;
        return child;
      },
      remove() {
        if (el.parentElement) el.parentElement.removeChild(el);
      },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      removeEventListener(ev, fn) {
        const ls = listeners.get(ev);
        if (!ls) return;
        const idx = ls.indexOf(fn);
        if (idx >= 0) ls.splice(idx, 1);
      },
      dispatchEvent(ev) {
        const evt = typeof ev === 'string' ? { type: ev } : ev;
        evt.stopPropagation = evt.stopPropagation || (() => {});
        evt.preventDefault = evt.preventDefault || (() => {});
        for (const fn of listeners.get(evt.type) || []) fn(evt);
      },
      click() {
        el.dispatchEvent({ type: 'click' });
      },
      getBoundingClientRect() {
        return el._rect || { top: 60, bottom: 180, left: 20, right: 620, width: 600, height: 120 };
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const ch of n.children || []) {
            if (matchesSelectorList(ch, sel)) out.push(ch);
            walk(ch);
          }
        };
        walk(el);
        return out;
      },
      querySelector(sel) {
        return el.querySelectorAll(sel)[0] || null;
      },
    };
    return el;
  }

  const doc = {
    hidden: false,
    visibilityState: 'visible',
    documentElement: null,
    body: null,
    createElement(tag) {
      return makeEl(tag, doc);
    },
    createTextNode(txt) {
      const tn = {
        nodeType: 3,
        parentElement: null,
        _v: String(txt),
        get isConnected() {
          return Boolean(tn.parentElement && tn.parentElement.isConnected);
        },
        get nodeValue() { return tn._v; },
        set nodeValue(v) { tn._v = String(v ?? ''); },
        get textContent() { return tn._v; },
        set textContent(v) { tn._v = String(v ?? ''); },
      };
      return tn;
    },
    addEventListener() {},
    removeEventListener() {},
    querySelectorAll(sel) {
      return doc.documentElement.querySelectorAll(sel);
    },
    querySelector(sel) {
      return doc.documentElement.querySelector(sel);
    },
  };
  doc.documentElement = makeEl('html', doc);
  doc.documentElement.clientHeight = 900;
  doc.documentElement.clientWidth = 1440;
  doc.body = makeEl('body', doc);
  doc.documentElement.appendChild(doc.body);

  const storageMap = new Map();
  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    clear: () => storageMap.clear(),
  };

  const sandbox = {
    console,
    Date,
    Math,
    URL,
    Promise,
    Set,
    Map,
    WeakMap,
    WeakSet,
    setTimeout,
    clearTimeout,
    document: doc,
    localStorage,
    innerHeight: 900,
    innerWidth: 1440,
    navigator: { language: 'zh-CN', clipboard: { writeText: () => Promise.resolve() } },
    ...opts.windowProps,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return { doc, sandbox };
}

function appendThoughtBlock(doc, parent, idx, text) {
  const wrap = doc.createElement('div');
  const btn = doc.createElement('button');
  btn.setAttribute('data-testid', 'thinking-collapsible-trigger');
  btn.setAttribute('aria-expanded', 'true');
  btn.textContent = `Thought for ${idx + 1}s`;
  const panel = doc.createElement('div');
  const p = doc.createElement('p');
  p.appendChild(doc.createTextNode(text));
  panel.appendChild(p);
  wrap.appendChild(btn);
  wrap.appendChild(panel);
  parent.appendChild(wrap);
  return { wrap, btn, panel };
}

async function waitUntil(pred, timeoutMs = 1500, stepMs = 10) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (pred()) return true;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  return Boolean(pred());
}

test('1) P0 deadlock fix: cancelGroup("conv:") mid-flight never locks scanTimer === "bus" (async & same-tick races, 0 duplicate scans)', async () => {
  const { doc, sandbox } = createDomSandbox();
  const bus = domBusMod.createInstance(doc, sandbox);
  sandbox.__agDomBus = bus;
  sandbox.__agPrismDomBus = bus;

  const translatedReqs = [];
  sandbox.__agPrismThoughtBridge = {
    call: async () => ({ ok: true, entries: {} }),
    translateStream: async (payload) => {
      translatedReqs.push(payload.text);
      return { ok: true, text: `译文:${payload.text}` };
    },
  };

  vm.runInNewContext(`${THOUGHT_DEPS_SRC};\n${THOUGHT_CLIENT_SRC}`, sandbox);
  const api = sandbox.__agPrismThought;

  // Conversation A
  const convA = doc.createElement('div');
  convA.setAttribute('data-testid', 'conversation-view');
  convA.setAttribute('data-cascade-id', 'conv-a');
  appendThoughtBlock(doc, convA, 0, 'Checking architecture invariants and scheduling rules for conversation alpha.');
  doc.body.appendChild(convA);

  api.sync({ thoughtTranslate: 'machine', language: 'zh-CN', thoughtTrigger: 'expand' });
  // Trigger pending conv:thought-scan via domBus
  api.scan();
  assert.ok(bus.getDebugState().pendingTasks >= 1, 'conv:thought-scan should be queued in domBus');

  // Simulate ui-runtime switching conversation: abort conv: group mid-flight before callback executes
  const cancelled = bus.cancelGroup('conv:');
  assert.ok(cancelled >= 1, 'cancelGroup("conv:") must abort pending conv:thought-scan');

  // Switch DOM to Conversation B and trigger scan() after microtask flush
  convA.remove();
  const convB = doc.createElement('div');
  convB.setAttribute('data-testid', 'conversation-view');
  convB.setAttribute('data-cascade-id', 'conv-b');
  const blkB = appendThoughtBlock(doc, convB, 1, 'Analyzing proxy retry resilience and streaming buffer behavior for conversation beta.');
  doc.body.appendChild(convB);

  await Promise.resolve();
  api.scan();
  const gotB = await waitUntil(() => blkB.panel.getAttribute('data-op-zh-ready') === '1', 1200);
  assert.equal(gotB, true, 'Conversation B must translate normally after cancelGroup("conv:") without scanTimer deadlock');
  assert.equal(translatedReqs.filter((t) => t.includes('conversation beta')).length, 1, 'Must not fire duplicate concurrent scan requests for Conversation B');

  // Same-tick race: another unrelated task keeps pendingTasks > 0 while cancelGroup("conv:") aborts thought-scan
  // and new session calls scan() synchronously before the cancelled Promise microtask runs!
  const unrelated = bus.scheduleTask('other:keepalive', () => {}, { priority: 'background', delay: 500 });
  api.scan();
  bus.cancelGroup('conv:');
  assert.equal(bus.getDebugState().pendingTasks, 1, 'Unrelated task keeps pendingTasks > 0');

  convB.remove();
  const convC = doc.createElement('div');
  convC.setAttribute('data-testid', 'conversation-view');
  convC.setAttribute('data-cascade-id', 'conv-c');
  const blkC = appendThoughtBlock(doc, convC, 2, 'Verifying same-tick conversation handoff after group cancellation in conversation gamma.');
  doc.body.appendChild(convC);

  // Synchronous scan() right after cancelGroup('conv:') in the exact same turn
  api.scan();
  const gotC = await waitUntil(() => blkC.panel.getAttribute('data-op-zh-ready') === '1', 1200);
  assert.equal(gotC, true, 'Same-tick scan() after cancelGroup("conv:") must auto-reschedule and complete for Conversation C');
  assert.equal(translatedReqs.filter((t) => t.includes('conversation gamma')).length, 1, 'Same-tick handoff must execute once without duplicate scans');

  unrelated.cancel?.();
  api.destroy();
  bus.dispose();
});

test('2) scanNow 4ms time-slicing yields via single-source rAF across batches, drops 0 nodes, and safely aborts on conversation switch', async () => {
  let fakeClock = 100;
  let rafSeq = 0;
  const rafQueue = new Map();
  let cancelledRafs = 0;

  const { doc, sandbox } = createDomSandbox({
    windowProps: {
      performance: { now: () => fakeClock },
      requestAnimationFrame: (cb) => {
        const id = ++rafSeq;
        rafQueue.set(id, cb);
        return id;
      },
      cancelAnimationFrame: (id) => {
        if (rafQueue.delete(id)) cancelledRafs++;
      },
    },
  });

  const requestedTexts = [];
  sandbox.__agPrismThoughtBridge = {
    call: async () => ({ ok: true, entries: {} }),
    translateStream: async (payload) => {
      requestedTexts.push(payload.text);
      // Simulate heavy DOM/extract cost per trigger so each slice exceeds 4ms after 2 triggers
      fakeClock += 2.5;
      return { ok: true, text: `译文:${payload.text}` };
    },
  };

  vm.runInNewContext(`${THOUGHT_DEPS_SRC};\n${THOUGHT_CLIENT_SRC}`, sandbox);
  const api = sandbox.__agPrismThought;

  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', 'conv-long-1');
  const blocks = [];
  for (let i = 0; i < 8; i++) {
    blocks.push(
      appendThoughtBlock(
        doc,
        conv,
        i,
        `Long conversation reasoning block number ${i} verifying four millisecond frame slicing budget.`
      )
    );
  }
  doc.body.appendChild(conv);

  api.sync({ thoughtTranslate: 'machine', language: 'zh-CN', thoughtTrigger: 'expand' });
  api.scanImmediate();

  // First slice should stop around 4ms instead of synchronously burning through all 8 blocks
  assert.ok(requestedTexts.length >= 1 && requestedTexts.length < 8, `Expected partial first slice, got ${requestedTexts.length}/8`);
  assert.equal(rafQueue.size, 1, 'Exactly one single-source rAF continuation must be scheduled');

  // Drain rAF slices frame-by-frame
  let frames = 0;
  while (rafQueue.size > 0 && frames < 20) {
    assert.equal(rafQueue.size, 1, 'Must never accumulate multiple concurrent rAF timers');
    const [[id, cb]] = [...rafQueue.entries()];
    rafQueue.delete(id);
    frames++;
    cb();
  }
  assert.ok(frames >= 2, `Expected multi-frame continuation (>=2 frames), got ${frames}`);
  assert.equal(requestedTexts.length, 8, 'All 8 thought blocks must be processed with 0 dropped nodes');
  assert.equal(rafQueue.size, 0, 'No dangling rAF handles after completion');

  // Now verify conversation switch mid-slice cleanly cancels remaining stale work
  requestedTexts.length = 0;
  const conv2 = doc.createElement('div');
  conv2.setAttribute('data-testid', 'conversation-view');
  conv2.setAttribute('data-cascade-id', 'conv-long-2');
  for (let i = 0; i < 8; i++) {
    appendThoughtBlock(doc, conv2, i, `Stale session block ${i} that must abort when switching away.`);
  }
  conv.remove();
  doc.body.appendChild(conv2);

  api.scanImmediate();
  const processedBeforeSwitch = requestedTexts.length;
  assert.ok(processedBeforeSwitch >= 1 && processedBeforeSwitch < 8);
  assert.equal(rafQueue.size, 1);

  // Switch away from conv2 before next frame fires
  conv2.remove();
  const conv3 = doc.createElement('div');
  conv3.setAttribute('data-testid', 'conversation-view');
  conv3.setAttribute('data-cascade-id', 'conv-long-3');
  doc.body.appendChild(conv3);

  const [[staleId, staleCb]] = [...rafQueue.entries()];
  rafQueue.delete(staleId);
  staleCb();

  assert.equal(requestedTexts.length, processedBeforeSwitch, 'Stale slice must immediately abort after conversation switch');
  assert.equal(rafQueue.size, 0, 'Aborted stale slice must leave 0 scheduled rAF handles');

  // Destroy during active slice cancels pending rAF cleanly
  conv3.remove();
  const conv4 = doc.createElement('div');
  conv4.setAttribute('data-testid', 'conversation-view');
  conv4.setAttribute('data-cascade-id', 'conv-long-4');
  for (let i = 0; i < 6; i++) {
    appendThoughtBlock(doc, conv4, i, `Destroy test block ${i} for timer leak verification.`);
  }
  doc.body.appendChild(conv4);
  api.scanImmediate();
  assert.equal(rafQueue.size, 1);
  api.destroy();
  assert.equal(rafQueue.size, 0, 'destroy() must cancel active scan slice rAF handle');
  assert.ok(cancelledRafs >= 1, 'cancelAnimationFrame must be invoked on destroy()');
});

test('3) Issue #184: accurate 9-locale no-thought-body notice & diagnostics without false positives or CJK leakage', async () => {
  const { doc, sandbox } = createDomSandbox();
  sandbox.__agPrismThoughtBridge = {
    call: async () => ({
      ok: true,
      mode: 'machine',
      proxyMode: 'auto',
      effectiveProxy: '',
      osProxyDetected: '',
      profileReady: true,
      profileIssues: [],
      connectivity: { ok: true, latencyMs: 42 },
      suggestedCommands: [],
    }),
    cacheStats: async () => ({ ok: true, entries: 0 }),
  };

  vm.runInNewContext(THOUGHT_UI_SRC, sandbox);
  const { createThoughtAiConfigBox, probeConvThoughtBodyState } = sandbox.__agPrismThoughtSettingsUi;

  // (a) No conversation-view (Home page) -> must NOT warn
  assert.equal(probeConvThoughtBodyState(doc).noThoughtBody, false);

  // (b) Empty conversation-view (no response/tool activity yet) -> must NOT warn
  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  doc.body.appendChild(conv);
  assert.equal(probeConvThoughtBodyState(doc).noThoughtBody, false);

  // (c) Each of the 3 activity selectors without thinking-collapsible-trigger -> MUST detect noThoughtBody
  for (const tid of ['agent-response', 'worked-for-collapsible', 'tool-group-collapsible']) {
    const marker = doc.createElement('div');
    marker.setAttribute('data-testid', tid);
    conv.appendChild(marker);
    const st = probeConvThoughtBodyState(doc);
    assert.equal(st.noThoughtBody, true, `${tid} without thinking trigger must report noThoughtBody=true`);
    marker.remove();
  }

  // Mount UI with worked-for-collapsible present and 0 thinking-collapsible-trigger
  const worked = doc.createElement('div');
  worked.setAttribute('data-testid', 'worked-for-collapsible');
  conv.appendChild(worked);

  let curLang = 'zh-CN';
  const hostWrap = doc.createElement('div');
  doc.body.appendChild(hostWrap);
  const uiHandle = createThoughtAiConfigBox({
    mkEl: (t, c) => {
      const e = doc.createElement(t);
      if (c) e.className = c;
      return e;
    },
    btnClass: 'btn',
    getMode: () => 'machine',
    getLang: () => curLang,
    runGuardedMut: (fn) => fn(),
  });
  hostWrap.appendChild(uiHandle.box);
  uiHandle.onModeSwitched('machine');

  const card = hostWrap.querySelector('[data-testid="prism-thought-general-config"]');
  const banner = card.querySelector('[data-testid="thought-usage-banner"]');
  const notice = card.querySelector('[data-testid="thought-no-body-notice"]');
  const diagBtn = card.querySelector('[data-testid="thought-diagnose-btn"]');
  const remItem = card.querySelector('[data-testid="thought-diag-remedy"]');
  const cmdWrap = card.querySelector('[data-testid="thought-diag-cmd-wrap"]');

  assert.equal(banner.getAttribute('data-thought-body-state'), 'missing');
  assert.equal(notice.hidden, false);
  const expectedZh =
    '当前会话或所选模型未向界面输出可展开的思考正文（仅显示状态耗时），因此无思考正文可译；工具步骤摘要与会话标题翻译仍正常工作。';
  assert.equal(notice.textContent, expectedZh);

  // One-click diagnose surfaces the same accurate notice without showing error-recovery command
  await uiHandle.runDiagnostics();
  assert.equal(remItem.getAttribute('data-state'), 'warn');
  assert.ok(remItem.textContent.includes(expectedZh));
  assert.equal(cmdWrap.hidden, true, 'No-thought-body state is informational and must not show daemon error command');

  // Verify all 9 locales are non-empty, distinct, accurate, and 0 CJK in non-CJK locales
  const seenNotices = new Set();
  for (const loc of CANONICAL_9_LOCALES) {
    curLang = loc;
    doc.documentElement.setAttribute('data-ag-cs-lang', loc);
    uiHandle.onLanguageChanged(loc);
    const txt = notice.textContent.trim();
    assert.ok(txt.length > 20, `${loc} noThoughtBodyHint must be non-empty`);
    assert.ok(remItem.textContent.includes(txt), `${loc} diagnose remedy must reflect noThoughtBodyHint`);
    assert.equal(/当前宿主版本不显示思考正文/.test(txt), false, 'Must never blame the entire host version');
    if (NON_CJK_LOCALES.includes(loc)) {
      assert.equal(CJK_RE.test(txt), false, `Non-CJK locale ${loc} must have 0 CJK chars: "${txt}"`);
    }
    seenNotices.add(txt);
  }
  assert.equal(seenNotices.size, 9, 'All 9 locales must have dedicated localized noThoughtBodyHint strings');

  // (d) Once a thinking-collapsible-trigger exists (e.g. Neon model), notice MUST hide and diagnose returns healthy ok
  const trig = doc.createElement('button');
  trig.setAttribute('data-testid', 'thinking-collapsible-trigger');
  conv.appendChild(trig);
  assert.equal(probeConvThoughtBodyState(doc).noThoughtBody, false);

  curLang = 'zh-CN';
  uiHandle.onLanguageChanged('zh-CN');
  assert.equal(banner.getAttribute('data-thought-body-state'), 'available');
  assert.equal(notice.hidden, true);
  assert.equal(notice.textContent, '');

  await uiHandle.runDiagnostics();
  assert.equal(remItem.getAttribute('data-state'), 'ok');
  assert.equal(remItem.textContent.includes(expectedZh), false);
  assert.ok(diagBtn);
});

test('4) Budget & isolation: Ch5 stays within 160 KiB budget and Ch1 stays untouched (+0 B, < 450,000 B)', () => {
  const ch5 = cdp.findChannel('thought');
  assert.ok(ch5, 'Ch5 thought channel must be registered');
  const ch5Expr = ch5.build({ ...cdp.DEFAULT_CONFIG, thoughtTranslate: 'ai' }, { noDiskCache: true });
  const ch5Bytes = Buffer.byteLength(ch5Expr, 'utf8');
  assert.ok(ch5Bytes > 0 && ch5Bytes <= ch5.budgetBytes, `Ch5 ${ch5Bytes} B exceeds budget ${ch5.budgetBytes} B`);

  const ch1Expr = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: 'zh-CN' });
  const ch1Bytes = Buffer.byteLength(ch1Expr, 'utf8');
  assert.ok(ch1Bytes < 450000, `Ch1 ${ch1Bytes} B exceeds hard limit 450,000 B`);
  assert.equal(ch1Expr.includes('thought-no-body-notice'), false, 'Issue #184 notice must live strictly in Ch5, never Ch1');
  assert.equal(ch1Expr.includes('probeConvThoughtBodyState'), false, 'DOM probe must live strictly in Ch5, never Ch1');
});
