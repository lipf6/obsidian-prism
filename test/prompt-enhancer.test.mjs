import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const builders = require('../src/channels/builders-ch23-ch24.cjs');
const peI18n = require('../vendor/prompt-enhancer/prompt-enhancer-i18n.js');
const pePanel = require('../vendor/prompt-enhancer/prompt-enhancer-panel.js');
const peClient = require('../vendor/prompt-enhancer/prompt-enhancer-client.js');
import {
  PromptEnhancerService,
  isReasoningModel,
  buildEnhancementSystemPrompt,
  stripPromptAsterisks,
  cleanEnhancedOutput,
  extractUrls,
  restoreMissingUrls,
  detectOutputIssue,
  sanitizeEnhancerTurns,
  extractProtectedTokens,
  preservesProtectedTokens,
} from '../vendor/prompt-enhancer/enhancer-service.mjs';
import { createLlmProfilesService } from '../src/daemon/llm-profiles-service.mjs';
import { applyProviderCompatHeaders } from '../src/daemon/llm-profiles-ops.mjs';
import { buildChatReq, buildModelsReq, inferProto } from '../vendor/prompt-enhancer/enhancer-helpers.mjs';
import { ThoughtTranslatorService } from '../vendor/thought-translator/translator-service.mjs';

function createMockDom({ initialText = '', cascadeId = 'cid-alpha', language = 'en' } = {}) {
  const listeners = [];
  let listenerBalance = 0;

  function makeEl(tagName = 'div') {
    const attrs = new Map();
    const handlers = new Map();
    const children = [];
    const el = {
      tagName: tagName.toUpperCase(),
      nodeType: 1,
      id: '',
      className: '',
      children,
      childNodes: children,
      parentNode: null,
      hidden: false,
      disabled: false,
      isConnected: true,
      value: tagName === 'textarea' ? initialText : '',
      textContent: '',
      style: {},
      setAttribute(k, v) {
        attrs.set(String(k), String(v));
        if (k === 'id') el.id = String(v);
      },
      getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
      hasAttribute(k) { return attrs.has(String(k)); },
      removeAttribute(k) { attrs.delete(String(k)); },
      appendChild(c) {
        if (!c) return c;
        c.parentNode = el;
        c.isConnected = el.isConnected;
        children.push(c);
        return c;
      },
      remove() {
        if (el.parentNode) {
          const idx = el.parentNode.children.indexOf(el);
          if (idx >= 0) el.parentNode.children.splice(idx, 1);
          el.parentNode = null;
        }
        el.isConnected = false;
      },
      contains(node) {
        if (node === el) return true;
        return children.some((c) => c === node || c.contains?.(node));
      },
      matches(sel) {
        const parts = String(sel).split(',').map((s) => s.trim()).filter(Boolean);
        return parts.some((p) => {
          if (p.startsWith('#')) return el.id === p.slice(1);
          if (p.startsWith('.')) return el.className.split(/\s+/).includes(p.slice(1));
          const m = /^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(p);
          if (m) return m[2] !== undefined ? el.getAttribute(m[1]) === m[2] : el.hasAttribute(m[1]);
          const mp = /^\[([a-zA-Z0-9_-]+)\^="([^"]*)"\]$/.exec(p);
          if (mp) return String(el.getAttribute(mp[1]) || '').startsWith(mp[2]);
          return el.tagName.toLowerCase() === p.toLowerCase();
        });
      },
      closest(sel) {
        let cur = el;
        while (cur) {
          if (cur.matches?.(sel)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (c.matches?.(sel)) out.push(c);
            walk(c);
          }
        };
        walk(el);
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      addEventListener(ev, fn, opts) {
        if (!handlers.has(ev)) handlers.set(ev, []);
        handlers.get(ev).push({ fn, opts });
        listeners.push({ el, ev, fn });
        listenerBalance += 1;
      },
      removeEventListener(ev, fn) {
        const arr = handlers.get(ev);
        if (!arr) return;
        const i = arr.findIndex((x) => x.fn === fn);
        if (i >= 0) {
          arr.splice(i, 1);
          listenerBalance -= 1;
        }
      },
      dispatchEvent(ev) {
        const evt = typeof ev === 'object' ? ev : { type: String(ev) };
        if (!evt.target) evt.target = el;
        evt.preventDefault = evt.preventDefault || (() => {});
        evt.stopPropagation = evt.stopPropagation || (() => {});
        for (const h of [...(handlers.get(evt.type) || [])]) h.fn(evt);
        return true;
      },
      click() { el.dispatchEvent({ type: 'click', target: el }); },
      focus() {},
      getBoundingClientRect() { return { width: 420, height: 80, top: 10, left: 10 }; },
      get ownerDocument() { return doc; },
    };
    return el;
  }

  const html = makeEl('html');
  html.setAttribute('data-ag-cs-lang', language);
  const head = makeEl('head');
  const body = makeEl('body');
  html.appendChild(head);
  html.appendChild(body);

  const convView = makeEl('div');
  convView.setAttribute('data-testid', 'conversation-view');
  convView.setAttribute('data-cascade-id', cascadeId);
  const uMsg = makeEl('div');
  uMsg.setAttribute('data-testid', 'user-message-bubble');
  uMsg.textContent = 'Implement safe retry queue';
  convView.appendChild(uMsg);

  const rootBox = makeEl('div');
  rootBox.setAttribute('data-testid', 'agent-input-box');
  const editor = makeEl('textarea');
  editor.setAttribute('data-testid', 'composer-editor-input');
  editor.value = initialText;
  const footer = makeEl('div');
  footer.setAttribute('data-testid', 'composer-footer');
  rootBox.appendChild(editor);
  rootBox.appendChild(footer);
  convView.appendChild(rootBox);
  body.appendChild(convView);

  const storeMap = new Map();
  const ss = {
    getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
    setItem: (k, v) => storeMap.set(k, String(v)),
    removeItem: (k) => storeMap.delete(k),
  };

  const doc = {
    documentElement: html,
    head,
    body,
    title: 'Antigravity',
    createElement: (t) => makeEl(t),
    createElementNS: (_ns, t) => makeEl(t),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    getElementById: (id) => html.querySelector(`#${id}`),
    addEventListener: (ev, fn, o) => html.addEventListener(ev, fn, o),
    removeEventListener: (ev, fn, o) => html.removeEventListener(ev, fn, o),
    dispatchEvent: (ev) => html.dispatchEvent(ev),
    execCommand: () => false,
  };

  const domBusHandlers = new Set();
  const win = {
    document: doc,
    location: { protocol: 'https:', href: 'https://127.0.0.1/chat' },
    navigator: { language, clipboard: { writeText: async () => {} } },
    sessionStorage: ss,
    top: null,
    self: null,
    Event: class MockEvent { constructor(type) { this.type = type; } },
    MutationObserver: class MockMO {
      constructor(cb) { this.cb = cb; }
      observe() {}
      disconnect() {}
    },
    __agPrismDomBus: {
      subscribe(id, cb, opts) {
        const sub = { id, cb, opts };
        domBusHandlers.add(sub);
        return () => domBusHandlers.delete(sub);
      },
    },
    emitDomMutations(muts) {
      for (const sub of [...domBusHandlers]) {
        if (typeof sub?.cb === 'function') sub.cb(muts);
      }
    },
    get listenerBalance() { return listenerBalance; },
    get domBusCount() { return domBusHandlers.size; },
    setCascadeId(nextId) { convView.setAttribute('data-cascade-id', nextId); },
  };
  win.top = win;
  win.self = win;
  return { win, doc, editor, footer, rootBox, sessionStorage: ss };
}

test('Ch23 builder defaults off to 0B and round-trips mount/remove cleanly', () => {
  assert.equal(builders.buildPromptEnhancerChannel({}), '');
  assert.equal(builders.buildPromptEnhancerChannel({ promptEnhancer: 'off' }), '');
  assert.equal(builders.buildPromptEnhancerChannel({ promptEnhancer: 'on', features: { ai: false } }), '');
  assert.equal(builders.buildPromptEnhancerChannel({ promptEnhancer: 'on', hiddenDockTabs: 'ai' }), '');

  const code = builders.buildPromptEnhancerChannel({ promptEnhancer: 'on', language: 'en' }, { noCache: true });
  assert.ok(code.length > 1000);
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(code), false);
  assert.equal(/:has\(/.test(code), false);

  const { win, doc, sessionStorage } = createMockDom({ initialText: 'hello' });
  const ctx = vm.createContext({
    globalThis: null, window: win, document: doc, sessionStorage,
    setTimeout, clearTimeout, setInterval, clearInterval, URL, Map, Set, Promise, Object, Array, JSON, Error, Date, Number, String, Boolean, RegExp, Math,
  });
  ctx.globalThis = ctx;
  ctx.window = win;
  win.globalThis = ctx;

  const res = vm.runInContext(code, ctx);
  assert.equal(res.ok, true);
  assert.equal(res.status, 'mounted');
  assert.ok(ctx.__agPrismPromptEnhancer);
  assert.ok(doc.querySelector('[data-testid="prism-prompt-enhancer-btn"]'));
  assert.ok(win.domBusCount === 1);

  win.__agPrismPromptEnhancerChunk = () => {};
  const rmRes = vm.runInContext(builders.PROMPT_ENHANCER_REMOVE_EXPRESSION, ctx);
  assert.equal(rmRes.ok, true);
  assert.equal(ctx.__agPrismPromptEnhancer, undefined);
  assert.equal(ctx.__agPrismPromptEnhancerFactory, undefined);
  assert.equal(ctx.__agPrismPromptEnhancerPanelFactory, undefined);
  assert.equal(ctx.__agPrismPromptEnhancerI18n, undefined);
  assert.equal(ctx.__agPrismPromptEnhancerChunk, undefined);
  assert.equal(doc.querySelector('[data-testid="prism-prompt-enhancer-btn"]'), null);
  assert.equal(doc.getElementById('ag-prism-prompt-enhancer-css'), null);
  assert.equal(win.listenerBalance, 0);
  assert.equal(win.domBusCount, 0);
});

test('Ch23 P1-1 hot reload / undo hydration & P1-2 zero leaked listeners', async () => {
  const { win, doc, editor, sessionStorage } = createMockDom({ initialText: 'draft one', language: 'en' });
  let calls = 0;
  win.__agPrismPromptEnhancerCall = (jsonStr) => {
    const req = JSON.parse(jsonStr);
    calls += 1;
    setTimeout(() => {
      win.__agPrismPromptEnhancerResolve(req.id, { ok: true, enhanced: 'Structured goal:\n- Build retry queue cleanly.' });
    }, 5);
  };

  // First-boot default enables includeRecentContext=true (3 turns) with graceful empty fallback
  doc.querySelector('[data-testid="user-message-bubble"]')?.remove();
  let lastReqPayload = null;
  const rt = peClient.createRuntime({ win, doc, config: { enabled: true, lang: 'en' } });
  const prevCall = win.__agPrismPromptEnhancerCall;
  win.__agPrismPromptEnhancerCall = (jsonStr) => { lastReqPayload = JSON.parse(jsonStr).payload; prevCall(jsonStr); };
  const st1 = rt.getDebugState();
  assert.equal(st1.active, true);
  assert.equal(st1.includeRecentContext, true);
  assert.ok(st1.activeListeners > 0);
  assert.equal(win.domBusCount, 1);

  const enhanceOut = await rt.triggerEnhancement({ preview: false });
  assert.equal(enhanceOut.ok, true);
  assert.equal(lastReqPayload.includeRecentContext, true);
  assert.equal(lastReqPayload.recentContextCount, 3);
  assert.deepEqual(lastReqPayload.recentContext, []);
  assert.equal(calls, 1);
  assert.equal(editor.value, 'Structured goal:\n- Build retry queue cleanly.');

  // Explicit includeRecentContext: false disables context extraction even when conversation has messages
  const convView = doc.querySelector('[data-testid="conversation-view"]');
  const sampleMsg = doc.createElement('div');
  sampleMsg.setAttribute('data-testid', 'user-message-bubble');
  sampleMsg.textContent = 'Should not be sent when disabled';
  convView.appendChild(sampleMsg);
  rt.applyConfig({ enabled: true, lang: 'en', includeRecentContext: false });
  editor.value = 'draft with ctx disabled';
  const enhanceDisabledOut = await rt.triggerEnhancement({ preview: false });
  assert.equal(enhanceDisabledOut.ok, true);
  assert.equal(lastReqPayload.includeRecentContext, false);
  assert.deepEqual(lastReqPayload.recentContext, []);
  sampleMsg.remove();

  // Disable via hot-reload applyConfig (P1-2: zero leaked listeners)
  rt.applyConfig({ enabled: false });
  assert.equal(rt.getDebugState().active, false);
  assert.equal(rt.getDebugState().activeListeners, 0);
  assert.equal(win.listenerBalance, 0);
  assert.equal(win.domBusCount, 0);
  assert.equal(doc.querySelector('[data-testid="prism-prompt-enhancer-btn"]'), null);

  // Re-enable via hot-reload applyConfig (P1-1: remounts cleanly with localized labels)
  rt.applyConfig({ enabled: true, lang: 'zh-CN' });
  assert.equal(rt.getDebugState().active, true);
  assert.equal(doc.querySelector('[data-testid="prism-prompt-enhancer-btn"]').getAttribute('aria-label'), '优化提示词（右键选风格 · Alt+Shift+E）');

  // Enhance again from a clean draft, then simulate real browser reload preserving sessionStorage undo
  editor.value = 'draft before reload';
  const enhanceOut2 = await rt.triggerEnhancement({ preview: false });
  assert.equal(enhanceOut2.ok, true);
  assert.equal(editor.value, 'Structured goal:\n- Build retry queue cleanly.');

  // Simulate reload on fresh runtime sharing the same DOM + sessionStorage (previous runtime unmounted by page unload)
  const rt2 = peClient.createRuntime({ win, doc, sessionStorage, config: { enabled: true, lang: 'en' } });
  const restoreBtn2 = doc.querySelector('[data-testid="prism-prompt-enhancer-restore"]');
  assert.ok(restoreBtn2);
  assert.equal(restoreBtn2.hidden, false);

  const undoRes = rt2.restoreDraft();
  assert.equal(undoRes.ok, true);
  assert.equal(editor.value, 'draft before reload');

  rt2.destroy();
  rt.destroy();
  assert.equal(win.listenerBalance, 0);
  assert.equal(win.domBusCount, 0);
});

test('Ch23 P2-2 oversize >10k skips API cleanly without truncating/overwriting, and conflict preserves draft', async () => {
  const bigPrompt = 'X'.repeat(10005);
  const { win, doc, editor } = createMockDom({ initialText: bigPrompt, language: 'en' });
  let rpcCount = 0;
  win.__agPrismPromptEnhancerCall = () => { rpcCount += 1; };

  const rt = peClient.createRuntime({ win, doc, config: { enabled: true, lang: 'en' } });
  const tooLongRes = await rt.triggerEnhancement();
  assert.equal(tooLongRes.ok, false);
  assert.equal(tooLongRes.reason, 'too-long');
  assert.equal(rpcCount, 0);
  assert.equal(editor.value, bigPrompt);
  assert.equal(editor.value.length, 10005);

  // Mid-flight draft modification must NOT overwrite the user's new draft
  editor.value = 'initial short prompt';
  win.__agPrismPromptEnhancerCall = (jsonStr) => {
    const req = JSON.parse(jsonStr);
    // Simulate user editing composer while AI is generating
    editor.value = 'user kept typing something important';
    setTimeout(() => {
      win.__agPrismPromptEnhancerResolve(req.id, { ok: true, enhanced: 'Enhanced version of initial prompt' });
    }, 5);
  };

  const conflictRes = await rt.triggerEnhancement({ preview: false });
  assert.equal(conflictRes.conflict, true);
  assert.equal(editor.value, 'user kept typing something important');
  assert.ok(doc.querySelector('[data-testid="prism-prompt-enhancer-panel"]'));
  assert.ok(doc.querySelector('[data-testid="prism-prompt-enhancer-notice"]'));
  assert.equal(pePanel.sanitizeEnhancedText('```markdown\nClean prompt\n```'), 'Clean prompt');

  // Leading/trailing whitespace edit mid-flight triggers conflict instead of silent overwrite
  editor.value = 'initial short prompt';
  win.__agPrismPromptEnhancerCall = (jsonStr) => {
    const req = JSON.parse(jsonStr);
    editor.value = '  initial short prompt';
    setTimeout(() => {
      win.__agPrismPromptEnhancerResolve(req.id, { ok: true, enhanced: 'Whitespace-safe enhanced output' });
    }, 5);
  };
  const wsConflict = await rt.triggerEnhancement({ preview: false });
  assert.equal(wsConflict.conflict, true);
  assert.equal(editor.value, '  initial short prompt');

  rt.destroy();
  assert.equal(win.listenerBalance, 0);
});

test('Ch23 P2-1 reasoning models, llm-profiles 3 protocols, SSRF block & secret redaction', async () => {
  assert.equal(isReasoningModel('o1'), true);
  assert.equal(isReasoningModel('o3-mini'), true);
  assert.equal(isReasoningModel('o4-mini'), true);
  assert.equal(isReasoningModel('gpt-5'), true);
  assert.equal(isReasoningModel('deepseek-reasoner'), true);
  assert.equal(isReasoningModel('gemini-2.5-flash-thinking'), true);
  assert.equal(isReasoningModel('gpt-4o'), false);

  const capturedBodies = [];
  const logs = [];
  const secretKey = 'sk-test-secret-1234567890abcdef';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pe-test-'));

  let server;
  try {
    let openai400Once = true;
    server = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        const parsed = raw ? JSON.parse(raw) : null;
        capturedBodies.push({ url: req.url, headers: req.headers, body: parsed });

        if (req.url === '/v1/chat/completions') {
          if (openai400Once && parsed?.model === 'gpt-4o' && parsed?.top_p !== undefined) {
            openai400Once = false;
            res.writeHead(400, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ error: { message: 'Unsupported parameter: top_p' } }));
            return;
          }
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ choices: [{ message: { content: 'Refined task specification with concrete checks.' } }] }));
          return;
        }
        if (req.url === '/v1/messages') {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ content: [{ type: 'text', text: 'Anthropic refined specification.' }] }));
          return;
        }
        if (req.url.startsWith('/v1beta/models/')) {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Gemini refined specification.' }] } }] }));
          return;
        }
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: `Invalid key ${secretKey}` } }));
      });
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;

    // Write llm-profiles.json with 3 protocols
    const svc = new PromptEnhancerService({
      configDir: tmpDir,
      legacyConfigDir: tmpDir,
      getEnabled: () => true,
      logger: (m) => logs.push(m),
    });

    svc._llmProfilesService.saveProfile({
      id: 'p-openai', name: 'OpenAI', protocol: 'openai-compat',
      baseUrl: `${base}/v1`, apiKey: secretKey, defaultModel: 'o3-mini', enabled: true,
    });
    svc._llmProfilesService.saveProfile({
      id: 'p-anthropic', name: 'Anthropic', protocol: 'anthropic',
      baseUrl: base, apiKey: secretKey, defaultModel: 'claude-sonnet-4-5', enabled: true,
    });
    svc._llmProfilesService.saveProfile({
      id: 'p-gemini', name: 'Gemini', protocol: 'gemini',
      baseUrl: base, apiKey: secretKey, defaultModel: 'gemini-2.5-flash-thinking', enabled: true,
    });
    svc.saveConfig({ profileId: 'p-openai', model: 'o3-mini' });

    // 1. OpenAI o3-mini omits temperature/top_p and uses max_completion_tokens
    const rOpenAi = await svc.enhance({ prompt: 'fix auth bug', profileId: 'p-openai', model: 'o3-mini' });
    assert.equal(rOpenAi.ok, true);
    const req1 = capturedBodies.find((x) => x.url === '/v1/chat/completions');
    assert.equal(req1.body.temperature, undefined);
    assert.equal(req1.body.top_p, undefined);
    assert.equal(typeof req1.body.max_completion_tokens, 'number');
    assert.equal(req1.body.max_tokens, undefined);

    // 1b. Adaptive 400/422 retry strips offending parameter and succeeds
    const rAdaptive = await svc.enhance({ prompt: 'fix auth bug', profileId: 'p-openai', model: 'gpt-4o', extraBody: { top_p: 0.9 } });
    assert.equal(rAdaptive.ok, true);
    assert.equal(openai400Once, false);

    // 2. Anthropic protocol
    const rAnth = await svc.enhance({ prompt: 'fix cache bug', profileId: 'p-anthropic', model: 'claude-sonnet-4-5' });
    assert.equal(rAnth.ok, true);
    assert.match(rAnth.enhanced, /Anthropic refined/);

    // 3. Gemini thinking protocol omits temperature/topP in generationConfig
    const rGem = await svc.enhance({ prompt: 'optimize sql query', profileId: 'p-gemini', model: 'gemini-2.5-flash-thinking' });
    assert.equal(rGem.ok, true);
    const reqGem = capturedBodies.find((x) => x.url.startsWith('/v1beta/models/'));
    assert.equal(reqGem.body.generationConfig?.temperature, undefined);

    // 4. Reload config invalidation
    fs.writeFileSync(svc.configFile, JSON.stringify({ version: 1, profileId: 'p-anthropic', model: 'claude-sonnet-4-5' }), 'utf8');
    const reloaded = svc.reloadConfig();
    assert.equal(reloaded.profileId, 'p-anthropic');

    // 5. SSRF block (metadata IP, private IP, plain non-loopback HTTP)
    const ssrf1 = await svc.enhance({ prompt: 'hi', baseUrl: 'https://169.254.169.254/latest', model: 'gpt-4o', apiKey: secretKey });
    assert.equal(ssrf1.ok, false);
    assert.equal(ssrf1.blocked, true);

    const ssrf2 = await svc.enhance({ prompt: 'hi', baseUrl: 'http://api.example.com/v1', model: 'gpt-4o', apiKey: secretKey });
    assert.equal(ssrf2.ok, false);
    assert.equal(ssrf2.blocked, true);

    // 6. Redaction check on error body
    const fail401 = await svc._sendOutbound(`${base}/unauthorized`, { method: 'GET', headers: {} }, {
      id: 'x', protocol: 'openai-compat', baseUrl: base, apiKey: secretKey, timeoutMs: 3000, useProxy: false, allowInsecureHttp: false,
    });
    assert.equal(fail401.ok, false);
    assert.equal(String(fail401.error || '').includes(secretKey), false);
    assert.equal(logs.some((l) => l.includes(secretKey)), false);

    // 7. Helper sanity: context turns redaction + cleanEnhancedOutput + detectOutputIssue
    const turns = sanitizeEnhancerTurns([{ role: 'user', text: `Use ${secretKey}` }], [secretKey]);
    assert.equal(turns[0].text.includes(secretKey), false);
    assert.equal(cleanEnhancedOutput('Here is the enhanced prompt:\n\nBuild a clean module.'), 'Build a clean module.');
    assert.equal(detectOutputIssue('Fix the bug', 'Sorry, I cannot assist with that.'), 'safety-blocked');
    assert.equal(detectOutputIssue('Fix bug in foo.ts', 'Fix the bug cleanly.'), 'missing-tokens');

    // 8. Gemini models/ prefix normalization & testConnection reply secret redaction
    const rGemPrefixed = await svc.enhance({ prompt: 'add unit test', profileId: 'p-gemini', model: 'models/gemini-2.5-flash-thinking' });
    assert.equal(rGemPrefixed.ok, true);
    const prefixedReq = capturedBodies.find((x) => x.url.includes('/v1beta/models/gemini-2.5-flash-thinking:generateContent'));
    assert.ok(prefixedReq);

    const connRes = await svc.testConnection({ profileId: 'p-openai', model: 'o3-mini' });
    assert.equal(connRes.ok, true);
    assert.equal(String(connRes.reply || '').includes(secretKey), false);
  } finally {
    await new Promise((r) => (server ? server.close(r) : r()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Ch23 11 locales complete, non-CJK zero Han chars, yue mapped cleanly, files obey <=800 lines / 40KB / LF', () => {
  const expectedLocales = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  assert.deepEqual(Object.keys(peI18n.CLIENT_TEXT).sort(), [...expectedLocales].sort());
  const keys = Object.keys(peI18n.CLIENT_TEXT.en);
  for (const loc of expectedLocales) {
    assert.deepEqual(Object.keys(peI18n.CLIENT_TEXT[loc]).sort(), [...keys].sort());
    if (!['zh-CN', 'zh-TW', 'ja'].includes(loc)) {
      for (const [k, v] of Object.entries(peI18n.CLIENT_TEXT[loc])) {
        assert.equal(/[\u4e00-\u9fff]/.test(v), false, `Han char leaked in ${loc}.${k}`);
      }
    }
  }
  assert.equal(peI18n.resolveLocale('yue-HK'), 'zh-CN');

  for (const rel of [
    'vendor/prompt-enhancer/prompt-enhancer-i18n.js',
    'vendor/prompt-enhancer/prompt-enhancer-panel.js',
    'vendor/prompt-enhancer/prompt-enhancer-client.js',
    'vendor/prompt-enhancer/enhancer-helpers.mjs',
    'vendor/prompt-enhancer/enhancer-service.mjs',
    'src/channels/builders-ch23-ch24.cjs',
  ]) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    const txt = buf.toString('utf8');
    assert.ok(buf.length <= 40960, `${rel} exceeds 40KB (${buf.length})`);
    assert.ok(txt.split('\n').length <= 800, `${rel} exceeds 800 lines`);
    assert.equal(txt.includes('\r'), false, `${rel} contains CRLF`);
    assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, `${rel} has BOM`);
  }
});

test('Ch23 regression: 3-arg domBus onDomMutations mounts late editors, refresh() preserves top-level enabled, and deactivate() clears pending RPCs', async () => {
  const { handlePromptEnhancerBinding } = await import('../src/daemon/prompt-enhancer-rpc.mjs');
  const { win, doc, editor } = createMockDom({ initialText: 'hello world', language: 'en' });

  // 1) Start disabled -> refresh() receives getPublicState() shape { ok: true, enabled: true, config: { lang: 'zh-CN' } } (enabled at top-level!)
  let bridgeAction = '';
  win.__agPrismPromptEnhancerCall = (jsonStr) => {
    const req = JSON.parse(jsonStr);
    bridgeAction = req.action;
    if (req.action === 'get-config') {
      queueMicrotask(() => {
        win.__agPrismPromptEnhancerResolve(req.id, {
          ok: true,
          enabled: true,
          config: { lang: 'zh-CN', includeRecentContext: false, recentContextCount: 1, profileId: '', model: '' },
        });
      });
    }
    // Note: 'enhance' intentionally stays pending to test clearPending() on deactivate()
  };

  const rt = peClient.createRuntime({ win, doc, config: { enabled: false, lang: 'en' } });
  assert.equal(rt.getDebugState().active, false);
  assert.equal(win.domBusCount, 0);

  const ref1 = await rt.refresh();
  assert.equal(ref1.ok, true);
  assert.equal(bridgeAction, 'get-config');
  assert.equal(rt.getDebugState().active, true);
  assert.equal(rt.getDebugState().enabled, true);
  assert.equal(win.domBusCount, 1);
  assert.equal(doc.querySelector('[data-testid="prism-prompt-enhancer-btn"]').getAttribute('aria-label'), '优化提示词（右键选风格 · Alt+Shift+E）');

  // 2) Real 3-arg domBus.subscribe invokes onDomMutations when a second composer box appears (ignores own-node mutations)
  const ownBtn = doc.querySelector('[data-testid="prism-prompt-enhancer-btn"]');
  win.emitDomMutations([{ type: 'childList', target: ownBtn, addedNodes: [doc.createElement('span')], removedNodes: [] }]);
  assert.equal(rt.getDebugState().entryCount, 1);

  const lateBox = doc.createElement('div');
  lateBox.setAttribute('data-testid', 'agent-input-box');
  const lateEd = doc.createElement('textarea');
  lateEd.value = 'second box';
  const lateFoot = doc.createElement('div');
  lateFoot.className = 'agy-composer-footer';
  lateBox.appendChild(lateEd);
  lateBox.appendChild(lateFoot);
  doc.body.appendChild(lateBox);
  win.emitDomMutations([{ type: 'childList', target: doc.body, addedNodes: [lateBox], removedNodes: [] }]);
  assert.equal(rt.getDebugState().entryCount, 2);
  assert.ok(lateBox.querySelector('[data-testid="prism-prompt-enhancer-suite"]'));
  assert.ok(lateBox.querySelector('[data-testid="prism-prompt-enhancer-btn"]'));
  assert.equal(lateFoot.querySelector('[data-testid="prism-prompt-enhancer-btn"]'), null);

  // 3) In-flight enhance RPC resolves immediately with reason:'deactivated' when refresh() gets enabled:false (calls deactivate -> clearPending)
  editor.value = 'enhance me while deactivating';
  const enhancePromise = rt.triggerEnhancement({ preview: false });
  assert.equal(rt.getDebugState().loading, true);

  win.__agPrismPromptEnhancerCall = (jsonStr) => {
    const req = JSON.parse(jsonStr);
    if (req.action === 'get-config') {
      queueMicrotask(() => {
        win.__agPrismPromptEnhancerResolve(req.id, { ok: true, enabled: false, config: { lang: 'zh-CN' } });
      });
    }
  };
  await rt.refresh();
  assert.equal(rt.getDebugState().active, false);
  assert.equal(rt.getDebugState().enabled, false);
  const enhanceRes = await Promise.race([
    enhancePromise,
    new Promise((_, rej) => setTimeout(() => rej(new Error('clearPending timed out')), 500)),
  ]);
  assert.equal(enhanceRes.ok, false);
  assert.equal(enhanceRes.cancelled, true);

  // 4) RPC save-config broadcast merges top-level pub.enabled into applyConfig payload
  const evalExprs = [];
  const fakeRpc = {
    getCdp: () => ({ readConfig: () => ({ features: { ai: true } }) }),
    channelOrchestrator: {
      services: {},
      async ensurePromptEnhancerService() {
        return {
          async handleAction() { return { ok: true }; },
          async getPublicState() { return { ok: true, enabled: false, config: { lang: 'en', includeRecentContext: false } }; },
        };
      },
    },
    sessionRegistry: { sessions: new Map() },
  };
  await handlePromptEnhancerBinding(
    fakeRpc,
    { session: {}, contextFrames: new Map([[1, 'ctx']]), sidebarDocument: 1 },
    JSON.stringify({ id: 7, action: 'save-config', payload: { enabled: false } }),
    1,
    {
      isTrustedHostContext: () => true,
      resolveTrustedBroadcastContextId: () => ({ ok: false }),
      sendFireAndForgetEval: async (_s, expr) => { evalExprs.push(expr); },
    }
  );
  const broadcastExpr = evalExprs.find((e) => e.includes('applyConfig'));
  assert.ok(broadcastExpr, 'RPC save-config must broadcast applyConfig');
  assert.ok(broadcastExpr.includes('"enabled":false'), `broadcast applyConfig must include top-level enabled:false: ${broadcastExpr}`);

  rt.destroy();
});

test('Ch23 P1-3 regression: domBus filter and onDomMutations short-circuit Lexical editor typing childList with 0 reconcile scans while mounting new composers', () => {
  const domBusMod = require('../src/runtime/dom-bus.js');
  const { win, doc, rootBox } = createMockDom({ initialText: '', language: 'en' });

  // Replace textarea with Lexical contenteditable editor inside rootBox
  const oldTa = rootBox.querySelector('textarea');
  oldTa.remove();
  const lexEd = doc.createElement('div');
  lexEd.setAttribute('data-lexical-editor', 'true');
  lexEd.setAttribute('contenteditable', 'true');
  const p = doc.createElement('p');
  lexEd.appendChild(p);
  rootBox.appendChild(lexEd);

  const mos = [];
  win.MutationObserver = class RealMockMO {
    constructor(cb) { this.cb = cb; this.connected = false; mos.push(this); }
    observe(t, o) { this.connected = true; this.target = t; this.opts = o; }
    disconnect() { this.connected = false; }
    takeRecords() { return []; }
    emit(recs) { if (this.connected) this.cb(recs); }
  };

  const realBus = domBusMod.createInstance(doc, win);
  let subFilter = null;
  let subIgnoreEditor = false;
  const origSubscribe = realBus.subscribe.bind(realBus);
  win.__agPrismDomBus = Object.assign(Object.create(realBus), {
    subscribe(id, cb, opts) {
      subFilter = opts?.filter || null;
      subIgnoreEditor = Boolean(opts?.ignoreEditor);
      return origSubscribe(id, cb, opts);
    },
  });

  const rt = peClient.createRuntime({ win, doc, config: { enabled: true, lang: 'en' } });
  assert.equal(rt.getDebugState().entryCount, 1);
  assert.equal(typeof subFilter, 'function', 'prompt-enhancer must register a lightweight domBus filter');
  assert.equal(subIgnoreEditor, true, 'prompt-enhancer must opt into domBus ignoreEditor');

  // Instrument doc.querySelectorAll to prove 0 reconcile/discoverPairs scans run during typing
  let qsaCalls = 0;
  const origQsa = doc.querySelectorAll;
  doc.querySelectorAll = (sel) => { qsaCalls += 1; return origQsa(sel); };

  const typedSpan = doc.createElement('span');
  p.appendChild(typedSpan);
  const typingMut = { type: 'childList', target: p, addedNodes: [typedSpan], removedNodes: [] };
  const rootTypingMut = { type: 'childList', target: lexEd, addedNodes: [doc.createElement('p')], removedNodes: [] };
  assert.equal(subFilter(typingMut), false, 'filter must reject inner Lexical <p> typing childList');
  assert.equal(subFilter(rootTypingMut), false, 'filter must reject Lexical root typing childList');

  const rootMo = mos.find((m) => m.connected);
  assert.ok(rootMo);
  rootMo.emit([typingMut, rootTypingMut]);
  assert.equal(qsaCalls, 0, 'Pure Lexical typing mutations must trigger 0 reconcile()/querySelectorAll scans');

  // External new composer box mount must still pass filter and trigger reconcile()
  const lateBox = doc.createElement('div');
  lateBox.setAttribute('data-testid', 'agent-input-box');
  const lateEd = doc.createElement('textarea');
  const lateFoot = doc.createElement('div');
  lateFoot.className = 'agy-composer-footer';
  lateBox.appendChild(lateEd);
  lateBox.appendChild(lateFoot);
  doc.body.appendChild(lateBox);

  const mountMut = { type: 'childList', target: doc.body, addedNodes: [lateBox], removedNodes: [] };
  assert.equal(subFilter(mountMut), true, 'filter must allow external composer mount childList');
  rootMo.emit([mountMut]);
  assert.ok(qsaCalls > 0, 'External composer mount must invoke reconcile()');
  assert.equal(rt.getDebugState().entryCount, 2);

  doc.querySelectorAll = origQsa;
  rt.destroy();
  realBus.dispose(doc, win);
});

test('inferProto handles trailing DNS root dot and blocks substring host spoofing', () => {
  assert.equal(inferProto('', 'https://api.anthropic.com./v1'), 'anthropic');
  assert.equal(inferProto('', 'https://generativelanguage.googleapis.com./v1beta'), 'gemini');
  assert.equal(inferProto('', 'https://generativelanguage.googleapis.com./v1beta/openai'), 'openai-compat');
  assert.equal(inferProto('', 'https://evil.example/?x=generativelanguage.googleapis.com'), 'openai-compat');
});

test('PromptEnhancerService allows Fake-IP DNS under active proxy and thought save-config syncs network-proxy store', async (t) => {
  const { ThoughtTranslatorService } = await import('../vendor/thought-translator/translator-service.mjs');
  const { RpcDispatcher } = await import('../src/daemon/rpc-dispatcher.mjs');
  const { THOUGHT_BINDING } = await import('../src/daemon/constants.mjs');
  const { readProxySnapshotSync } = await import('../src/daemon/network-proxy-store.mjs');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pe-proxy-fakeip-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const proxiedPaths = [];
  const proxyServer = http.createServer((req, res) => {
    proxiedPaths.push(`${req.method} ${req.url}`);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: 'Enhanced prompt via proxy.' } }] }));
  });
  await new Promise((resolve) => proxyServer.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => proxyServer.close(resolve)));
  const proxyPort = proxyServer.address().port;

  // 1) Thought save-config syncs proxyMode + customProxyUrl to obsidian-prism-proxy.json
  const thoughtFile = path.join(tmpDir, 'obsidian-prism-thought.json');
  fs.writeFileSync(path.join(tmpDir, 'obsidian-prism-proxy.json'), JSON.stringify({
    version: 1,
    proxyMode: 'auto',
    customProxyUrl: '',
  }), 'utf8');
  const thoughtSvc = new ThoughtTranslatorService({
    configDir: tmpDir,
    configFile: thoughtFile,
    cacheFile: path.join(tmpDir, 'cache.json'),
  });
  t.after(() => thoughtSvc.dispose?.());

  const entry = {
    mainFrameId: 'MAIN-F1',
    hasFrameTree: true,
    sidebarHostVerified: true,
    contextFrames: new Map([[11, { frameId: 'MAIN-F1', type: 'default', isDefault: true, docGen: 1 }]]),
    session: { closed: false, async send() { return { result: { value: true } }; } },
  };
  const disp = new RpcDispatcher({
    getCdp: () => ({ readConfig: () => ({ features: { ai: true } }) }),
    sessionRegistry: { sessions: new Map([[1, entry]]) },
    channelOrchestrator: { ensureThoughtService: async () => thoughtSvc },
  });
  await disp.handleBindingCall(entry, {
    name: THOUGHT_BINDING,
    payload: JSON.stringify({
      id: 1,
      action: 'save-config',
      input: { proxyMode: 'custom', customProxyUrl: `http://127.0.0.1:${proxyPort}` },
    }),
    executionContextId: 11,
  });
  const proxySnap = readProxySnapshotSync({ thoughtConfigFile: thoughtFile });
  assert.equal(proxySnap.proxyMode, 'custom');
  assert.equal(proxySnap.customProxyUrl, `http://127.0.0.1:${proxyPort}`);

  // 2) PromptEnhancerService allows 198.18.x.x Fake-IP when proxy is active without failing DNS pinning check
  const peSvc = new PromptEnhancerService({
    configDir: tmpDir,
    legacyConfigDir: tmpDir,
    getEnabled: () => true,
    dnsLookup: async () => [{ address: '198.18.0.164', family: 4 }],
    proxyResolver: async () => new URL(`http://127.0.0.1:${proxyPort}`),
  });
  t.after(() => peSvc.dispose?.());
  peSvc._llmProfilesService.saveProfile({
    id: 'relay',
    name: 'Relay',
    protocol: 'openai-compat',
    baseUrl: 'http://203.0.113.20/v1',
    defaultModel: 'gpt-4o',
    useProxy: true,
    allowInsecureHttp: true,
    enabled: true,
  });
  const enhRes = await peSvc.enhance({
    prompt: 'Refine this prompt',
    profileId: 'relay',
    model: 'gpt-4o',
  });
  assert.equal(enhRes.ok, true, `Expected enhance via proxy+Fake-IP to succeed, got: ${JSON.stringify(enhRes)}`);
  assert.equal(enhRes.enhanced, 'Enhanced prompt via proxy.');
  assert.ok(proxiedPaths.some((p) => p.includes('/v1/chat/completions')));
});

test('discoverPairs deduplicates nested composer roots by editor while keeping split-view composers separate', () => {
  const { doc, win, rootBox, editor, footer } = createMockDom({ initialText: '', language: 'zh-CN' });
  editor.remove();
  rootBox.className = 'surface-composer';
  const innerWrap = doc.createElement('div');
  innerWrap.setAttribute('data-testid', 'composer-editor');
  const lexEd = doc.createElement('div');
  lexEd.setAttribute('data-lexical-editor', 'true');
  lexEd.setAttribute('contenteditable', 'true');
  innerWrap.appendChild(lexEd);
  rootBox.appendChild(innerWrap);
  footer.className = 'agy-composer-footer';

  const rt = peClient.createRuntime({ win, doc, config: { enabled: true, lang: 'zh-CN' } });
  assert.equal(rt.getDebugState().entryCount, 1);
  assert.equal(doc.querySelectorAll('[data-testid="prism-prompt-enhancer-suite"]').length, 1);
  assert.equal(doc.querySelectorAll('[data-testid="prism-prompt-enhancer-btn"]').length, 1);
  assert.ok(rootBox.querySelector('[data-testid="prism-prompt-enhancer-suite"]'));
  assert.ok(rootBox.querySelector('[data-testid="prism-prompt-enhancer-btn"]'));
  assert.equal(innerWrap.querySelector('[data-testid="prism-prompt-enhancer-suite"]'), null);
  assert.equal(innerWrap.querySelector('[data-testid="prism-prompt-enhancer-btn"]'), null);

  // Separate split-view composer still gets its own button
  const root2 = doc.createElement('div');
  root2.className = 'surface-composer';
  const ed2 = doc.createElement('div');
  ed2.setAttribute('contenteditable', 'true');
  const foot2 = doc.createElement('div');
  foot2.className = 'agy-composer-footer';
  root2.appendChild(ed2);
  root2.appendChild(foot2);
  doc.body.appendChild(root2);

  rt.sync();
  assert.equal(rt.getDebugState().entryCount, 2);
  assert.equal(doc.querySelectorAll('[data-testid="prism-prompt-enhancer-suite"]').length, 2);
  assert.equal(doc.querySelectorAll('[data-testid="prism-prompt-enhancer-btn"]').length, 2);
  assert.ok(root2.querySelector('[data-testid="prism-prompt-enhancer-suite"]'));
  assert.ok(root2.querySelector('[data-testid="prism-prompt-enhancer-btn"]'));
  rt.destroy();
});

test('writeEditor uses native Lexical commands and never falls back to duplicate textContent injection after execCommand succeeds', async () => {
  // 1) Lexical __lexicalEditor path: discrete SELECT_ALL -> REMOVE_TEXT -> CONTROLLED_TEXT_INSERTION, 0 execCommand/input
  const h1 = createMockDom({ initialText: '', language: 'zh-CN' });
  h1.editor.remove();
  const lexEd = h1.doc.createElement('div');
  delete lexEd.value;
  lexEd.setAttribute('data-lexical-editor', 'true');
  lexEd.setAttribute('contenteditable', 'true');
  lexEd.innerText = '原始\n草稿';
  lexEd.textContent = '原始草稿';
  const dispatched = [];
  const cmdSelect = { type: 'SELECT_ALL_COMMAND' };
  const cmdRemove = { type: 'REMOVE_TEXT_COMMAND' };
  const cmdInsert = { type: 'CONTROLLED_TEXT_INSERTION_COMMAND' };
  let discreteUpdates = 0;
  let execCalls = 0;
  let syntheticInputs = 0;
  lexEd.addEventListener('input', () => { syntheticInputs += 1; });
  h1.win.InputEvent = class MockInputEvent { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } };
  h1.doc.createRange = () => ({ selectNodeContents() {} });
  h1.win.getSelection = () => ({ removeAllRanges() {}, addRange() {} });
  h1.doc.execCommand = () => { execCalls += 1; return true; };
  lexEd.__lexicalEditor = {
    _commands: new Map([[cmdSelect, []], [cmdRemove, []], [cmdInsert, []]]),
    focus() {},
    update(fn, opts) {
      if (opts?.discrete) discreteUpdates += 1;
      fn();
    },
    dispatchCommand(cmd, payload) {
      dispatched.push([cmd.type, payload]);
      if (cmd === cmdInsert) {
        lexEd.innerText = String(payload);
        lexEd.textContent = String(payload).replace(/\n+/g, '');
      }
    },
  };
  h1.rootBox.appendChild(lexEd);

  let sentPrompt = '';
  h1.win.__agPrismPromptEnhancerCall = (raw) => {
    const req = JSON.parse(raw);
    sentPrompt = req.payload?.prompt || '';
    setTimeout(() => h1.win.__agPrismPromptEnhancerResolve(req.id, { ok: true, enhanced: '第一行\n\n- 列表项' }), 5);
  };
  const rt1 = peClient.createRuntime({ win: h1.win, doc: h1.doc, config: { enabled: true, lang: 'zh-CN' } });
  const r1 = await rt1.triggerEnhancement();
  assert.equal(r1.ok, true);
  assert.equal(sentPrompt, '原始\n草稿');
  assert.equal(discreteUpdates, 1);
  assert.deepEqual(dispatched, [
    ['SELECT_ALL_COMMAND', undefined],
    ['REMOVE_TEXT_COMMAND', undefined],
    ['CONTROLLED_TEXT_INSERTION_COMMAND', '第一行\n\n- 列表项'],
  ]);
  assert.equal(execCalls, 0);
  assert.equal(syntheticInputs, 0);
  const u1 = rt1.restoreDraft();
  assert.equal(u1.ok, true);
  assert.equal(lexEd.innerText, '原始\n草稿');
  rt1.destroy();

  // 2) execCommand('insertText') path on multiline contenteditable where textContent drops newlines: must NOT rewrite textContent
  const h2 = createMockDom({ initialText: '', language: 'zh-CN' });
  h2.editor.remove();
  const ce = h2.doc.createElement('div');
  delete ce.value;
  ce.setAttribute('contenteditable', 'true');
  ce.innerText = '草稿正文';
  let textContentSetterCalls = 0;
  let storedTextContent = '草稿正文';
  Object.defineProperty(ce, 'textContent', {
    get: () => storedTextContent,
    set: (v) => { textContentSetterCalls += 1; storedTextContent = String(v); },
  });
  let ceSyntheticInputs = 0;
  ce.addEventListener('input', () => { ceSyntheticInputs += 1; });
  h2.win.InputEvent = class MockInputEvent { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } };
  h2.doc.createRange = () => ({ selectNodeContents() {} });
  h2.win.getSelection = () => ({ removeAllRanges() {}, addRange() {} });
  const execSeq = [];
  h2.doc.execCommand = (cmd, _ui, val) => {
    execSeq.push(cmd);
    if (cmd === 'insertText') {
      ce.innerText = String(val);
      storedTextContent = String(val).replace(/\n+/g, '');
      return true;
    }
    return true;
  };
  h2.rootBox.appendChild(ce);
  h2.win.__agPrismPromptEnhancerCall = (raw) => {
    const req = JSON.parse(raw);
    setTimeout(() => h2.win.__agPrismPromptEnhancerResolve(req.id, { ok: true, enhanced: '第一段\n\n- 第二段' }), 5);
  };
  const rt2 = peClient.createRuntime({ win: h2.win, doc: h2.doc, config: { enabled: true, lang: 'zh-CN' } });
  const r2 = await rt2.triggerEnhancement();
  assert.equal(r2.ok, true);
  assert.deepEqual(execSeq, ['selectAll', 'insertText']);
  assert.equal(textContentSetterCalls, 0, 'Must not fall back to overwriting textContent after execCommand succeeds');
  assert.equal(ceSyntheticInputs, 0, 'Must not dispatch synthetic input event after execCommand succeeds');
  rt2.destroy();
});

test('Ch23 hardening: URL CJK boundary, in-place truncated URL fix, glob protection, lang guard, and 60s default timeout', async (t) => {
  // 1. CJK adjacent to URL must not be swallowed, and truncated query/hash must be restored in place
  const origWithCjk = '请查看https://example.com/docs/api?v=2#auth的说明';
  assert.deepEqual(extractUrls(origWithCjk), ['https://example.com/docs/api?v=2#auth']);
  const restored = restoreMissingUrls(origWithCjk, '请参考 (https://example.com/docs/api) 进行接口调试。');
  assert.equal(restored, '请参考 (https://example.com/docs/api?v=2#auth) 进行接口调试。');

  // 2. Glob patterns preserved while markdown emphasis and bullets are cleaned
  const globInput = '* 检查 `**keep**` 和 src/**/*.ts 以及 **/*.mjs，注意 **重点** 和 *细节*';
  assert.equal(
    stripPromptAsterisks(globInput),
    '- 检查 `**keep**` 和 src/**/*.ts 以及 **/*.mjs，注意 重点 和 细节'
  );

  // 3. System prompt must not emit contradictory Lang clause; detectOutputIssue catches language-mismatch both ways
  const sysPrompt = buildEnhancementSystemPrompt('debug', { lang: 'zh-CN', includeRecentContext: true });
  assert.equal(/Lang:/i.test(sysPrompt), false);
  assert.equal(
    detectOutputIssue('请帮我排查登录接口为什么返回五百错误', 'Please investigate why the login endpoint returns HTTP 500 errors.'),
    'language-mismatch'
  );
  assert.equal(
    detectOutputIssue('Please investigate why the login endpoint returns HTTP 500 errors.', '请排查登录接口返回五百错误的原因并给出修复方案。'),
    'language-mismatch'
  );
  assert.equal(
    detectOutputIssue('로그인 오류 원인을 조사해 주세요', 'Please investigate why the login endpoint returns HTTP 500 errors.'),
    'language-mismatch'
  );

  // 4. Service enhances with paired recentContext (maxTurns = recentContextCount * 2) and emits warning on language-mismatch
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pe-harden-'));
  let capturedUserMsg = '';
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      capturedUserMsg = String(body?.messages?.find((m) => m.role === 'user')?.content || '');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: 'Please debug the authentication handler thoroughly and inspect server logs.' } }],
      }));
    });
  });
  t.after(async () => {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/v1`;

  const svc = new PromptEnhancerService({ configDir: tmpDir, legacyConfigDir: tmpDir, getEnabled: () => true });
  svc._llmProfilesService.saveProfile({
    id: 'p1', name: 'P1', protocol: 'openai-compat', baseUrl: base, apiKey: 'sk-test-harden-1234', defaultModel: 'gpt-4o', enabled: true,
  });
  const enhRes = await svc.enhance({
    prompt: '请帮我排查登录接口为什么突然报错了',
    profileId: 'p1',
    model: 'gpt-4o',
    includeRecentContext: true,
    recentContextCount: 1,
    turns: [
      { role: 'user', text: '旧问题' },
      { role: 'assistant', text: '旧回答' },
      { role: 'user', text: '当前用户提问' },
      { role: 'assistant', text: '当前助手回答' },
    ],
  });
  assert.equal(enhRes.ok, true);
  assert.equal(enhRes.warning, 'language-mismatch');
  assert.ok(capturedUserMsg.includes('[user]\n当前用户提问'), 'recentContextCount=1 must keep paired user turn');
  assert.ok(capturedUserMsg.includes('[assistant]\n当前助手回答'), 'recentContextCount=1 must keep paired assistant turn');
  assert.equal(capturedUserMsg.includes('旧提问') || capturedUserMsg.includes('旧问题'), false);

  // 5. Default timeout in llm-profiles-service is 60000ms
  const profilesSvc = createLlmProfilesService({ configDir: tmpDir, legacyConfigDir: tmpDir });
  const saved = profilesSvc.saveProfile({
    id: 'p-default-timeout', name: 'Default Timeout', protocol: 'openai-compat', baseUrl: base, apiKey: 'sk-test-123456', defaultModel: 'gpt-4o',
  });
  assert.equal(saved.profile.timeoutMs, 60000);
});

test('Ch23 client guards: missing-tokens / language-mismatch open preview instead of overwriting, and extractContext pairs turns & filters noise', async () => {
  const { win, doc, editor } = createMockDom({ initialText: 'Fix `src/app.js` bug', language: 'en' });
  const convView = doc.querySelector('[data-testid="conversation-view"]');

  // Replace default single message with noisy reasoning + streaming + paired rounds + >1200 char assistant reply
  convView.querySelector('[data-testid="user-message-bubble"]')?.remove();

  const addBubble = (tid, text, extraAttr = null) => {
    const d = doc.createElement('div');
    d.setAttribute('data-testid', tid);
    if (extraAttr) d.setAttribute(extraAttr[0], extraAttr[1]);
    d.textContent = text;
    convView.appendChild(d);
    return d;
  };
  addBubble('user-message-bubble', 'Round 1 user');
  addBubble('agent-response', 'Round 1 assistant');
  addBubble('user-message-bubble', 'Round 2 user');
  const reasonWrap = doc.createElement('div');
  reasonWrap.setAttribute('data-message-type', 'reasoning');
  const reasonInner = doc.createElement('div');
  reasonInner.setAttribute('data-testid', 'agent-response');
  reasonInner.textContent = 'Internal chain of thought';
  reasonWrap.appendChild(reasonInner);
  convView.appendChild(reasonWrap);

  const longMid = 'X'.repeat(1300);
  addBubble('agent-response', `HEAD_MARKER ${longMid} TAIL_MARKER`);
  addBubble('agent-response', 'Streaming partial output', ['aria-busy', 'true']);

  let sentPayload = null;
  let mockRes = { ok: true, enhanced: 'Fix bug cleanly', tokensPreserved: false, warning: 'missing-tokens' };
  win.__agPrismPromptEnhancerCall = (jsonStr) => {
    const req = JSON.parse(jsonStr);
    if (req.action === 'enhance') {
      sentPayload = req.payload;
      queueMicrotask(() => win.__agPrismPromptEnhancerResolve(req.id, mockRes));
    }
  };

  const rt = peClient.createRuntime({
    win, doc, config: { enabled: true, lang: 'en', includeRecentContext: true, recentContextCount: 1 },
  });

  // Case A: missing-tokens must open preview panel and NOT overwrite editor
  const r1 = await rt.triggerEnhancement({ preview: false });
  assert.equal(r1.ok, true);
  assert.equal(r1.preview, true);
  assert.equal(r1.warning, 'missing-tokens');
  assert.equal(editor.value, 'Fix `src/app.js` bug');
  assert.ok(doc.querySelector('[data-testid="prism-prompt-enhancer-panel"]'));
  assert.match(doc.querySelector('[data-testid="prism-prompt-enhancer-notice"]').textContent, /identifiers may have changed/i);

  // Verify extractContext skipped reasoning & streaming, paired Round 2, and preserved head+tail of >1200 chars
  assert.equal(sentPayload.recentContext.length, 2);
  assert.equal(sentPayload.recentContext[0].text, 'Round 2 user');
  assert.ok(sentPayload.recentContext[1].text.startsWith('HEAD_MARKER'));
  assert.ok(sentPayload.recentContext[1].text.endsWith('TAIL_MARKER'));
  assert.equal(sentPayload.recentContext[1].text.includes('Internal chain of thought'), false);
  assert.equal(sentPayload.recentContext[1].text.includes('Streaming partial output'), false);

  // Case B: language-mismatch also opens preview panel instead of silently replacing
  doc.querySelector('[data-testid="prism-prompt-enhancer-close"]').click();
  mockRes = { ok: true, enhanced: '请修复这个问题', tokensPreserved: true, warning: 'language-mismatch' };
  const r2 = await rt.triggerEnhancement({ preview: false });
  assert.equal(r2.ok, true);
  assert.equal(r2.preview, true);
  assert.equal(r2.warning, 'language-mismatch');
  assert.equal(editor.value, 'Fix `src/app.js` bug');
  assert.match(doc.querySelector('[data-testid="prism-prompt-enhancer-notice"]').textContent, /Output language differs/i);

  rt.destroy();
});

test('Ch23 extractContext deduplicates nested user-message-bubble/content, skips Ch11 noise subtrees, and preserves BR/block newlines', () => {
  const { doc, rootBox } = createMockDom({ initialText: '', language: 'en' });
  const convView = doc.querySelector('[data-testid="conversation-view"]');
  convView.querySelector('[data-testid="user-message-bubble"]')?.remove();

  // Nested user-message-bubble + user-message-content + user-message-actions + button
  const uBubble = doc.createElement('div');
  uBubble.setAttribute('data-testid', 'user-message-bubble');
  const uLabel = doc.createElement('div');
  uLabel.textContent = 'You said';
  const uContent = doc.createElement('div');
  uContent.setAttribute('data-testid', 'user-message-content');
  const uP1 = doc.createElement('p');
  uP1.textContent = 'Check auth.ts';
  const uP2 = doc.createElement('p');
  const uT1 = { nodeType: 3, nodeValue: 'line A' };
  const uBr = doc.createElement('br');
  const uT2 = { nodeType: 3, nodeValue: 'line B' };
  uP2.appendChild(uT1);
  uP2.appendChild(uBr);
  uP2.appendChild(uT2);
  uContent.appendChild(uP1);
  uContent.appendChild(uP2);
  const uActs = doc.createElement('div');
  uActs.setAttribute('data-testid', 'user-message-actions');
  const copyBtn = doc.createElement('button');
  copyBtn.textContent = 'Copy message';
  uActs.appendChild(copyBtn);
  uBubble.appendChild(uLabel);
  uBubble.appendChild(uContent);
  uBubble.appendChild(uActs);
  convView.appendChild(uBubble);

  // Assistant planner-response-text with noisy subtrees + block pre/p newlines
  const aResp = doc.createElement('div');
  aResp.setAttribute('data-testid', 'planner-response-text');
  const worked = doc.createElement('div');
  worked.setAttribute('data-testid', 'worked-for-collapsible');
  worked.textContent = 'Worked for 8s';
  const toolGrp = doc.createElement('div');
  toolGrp.setAttribute('data-testid', 'tool-group-collapsible');
  toolGrp.textContent = 'Ran grep tool';
  const changed = doc.createElement('div');
  changed.setAttribute('data-testid', 'changed-files-card');
  changed.textContent = 'auth.ts +2 -1';
  const stepPlan = doc.createElement('div');
  stepPlan.setAttribute('data-testid', 'step-plan');
  stepPlan.textContent = 'Internal step plan';
  const thoughtOv = doc.createElement('div');
  thoughtOv.className = 'ag-prism-thought-overlay';
  thoughtOv.textContent = 'Translated thought';
  const thoughtToggle = doc.createElement('div');
  thoughtToggle.className = 'ag-prism-thought-raw-toggle';
  thoughtToggle.textContent = 'Show raw thought';
  const inlineBtn = doc.createElement('button');
  inlineBtn.textContent = 'Apply patch';
  const pFix = doc.createElement('p');
  pFix.textContent = 'Updated token check.';
  const pre = doc.createElement('pre');
  pre.textContent = 'if (!ok) {\n  return false;\n}';
  for (const ch of [worked, toolGrp, changed, stepPlan, thoughtOv, thoughtToggle, inlineBtn, pFix, pre]) aResp.appendChild(ch);
  convView.appendChild(aResp);

  // Ch11 follow-up cards inside view must be skipped
  const followCards = doc.createElement('div');
  followCards.setAttribute('data-testid', 'prism-followup-cards');
  const followCardInner = doc.createElement('div');
  followCardInner.setAttribute('data-testid', 'agent-response');
  followCardInner.textContent = 'Suggested follow-up noise';
  followCards.appendChild(followCardInner);
  convView.appendChild(followCards);

  const turns = pePanel.extractContext(doc, rootBox, 3);
  assert.equal(turns.length, 2);
  assert.equal(turns[0].role, 'user');
  assert.equal(turns[0].text, 'Check auth.ts\nline A\nline B');
  assert.equal(turns[1].role, 'assistant');
  assert.equal(turns[1].text, 'Updated token check.\nif (!ok) {\n  return false;\n}');
  for (const noise of ['You said', 'Copy message', 'Worked for', 'Ran grep tool', 'auth.ts +2', 'Internal step plan', 'Translated thought', 'Show raw thought', 'Apply patch', 'Suggested follow-up noise']) {
    assert.equal(turns.some((t) => t.text.includes(noise)), false, `Must skip noise "${noise}"`);
  }
});

test('Ch23 P0 token protection: bare {{var}}, @file, version literals, and word-boundary app vs application', () => {
  const tokens = extractProtectedTokens('Inspect {{api_token}} in @src/auth.mjs around v1.2.3 issue #42 for `app`');
  assert.ok(tokens.includes('{{api_token}}'));
  assert.ok(tokens.includes('@src/auth.mjs'));
  assert.ok(tokens.includes('v1.2.3') || tokens.includes('1.2.3'));
  assert.ok(tokens.includes('#42'));
  assert.ok(tokens.includes('app'));

  assert.equal(
    preservesProtectedTokens(
      'Check {{api_token}} in @src/auth.mjs on v1.2.3 (#42)',
      'Verify {{api_token}} inside @src/auth.mjs for v1.2.3 (#42).'
    ),
    true
  );
  assert.equal(
    preservesProtectedTokens('Fix {{api_token}} in @src/auth.mjs', 'Fix token in auth module'),
    false
  );
  assert.equal(
    preservesProtectedTokens('Fix `app` crash', 'Fix application crash'),
    false,
    'Identifier token "app" must not falsely match inside "application"'
  );
  assert.equal(
    preservesProtectedTokens('Update `src/a/b.js`', 'Update `src\\a\\b.js`'),
    true,
    'Path slash/backslash normalization remains supported'
  );
  for (const hyph of [
    'Check vendor/prompt-enhancer/enhancer-service.mjs#L487-L528 and test/prompt-enhancer.test.mjs',
    'Inspect @src/daemon/prompt-enhancer-rpc.mjs#L112-L148 with --max-old-space-size=4096',
  ]) {
    assert.equal(
      preservesProtectedTokens(hyph, hyph),
      true,
      `Self-preservation must succeed for hyphenated filenames: ${hyph}`
    );
  }
  assert.equal(
    preservesProtectedTokens('Build with --out-dir=dist', 'Build with --out-dir=dist/sub'),
    false,
    '--out-dir=dist must not falsely match --out-dir=dist/sub'
  );
  assert.equal(
    preservesProtectedTokens('Inspect @app.mjs#L12', 'Inspect @app.mjs#L123'),
    false,
    '@app.mjs#L12 must not falsely match @app.mjs#L123'
  );
  assert.equal(
    preservesProtectedTokens('Inspect @app.mjs#L12', 'Inspect #L123'),
    false,
    '@app.mjs#L12 must not falsely match bare #L123'
  );
});

test('Ch23 P1 DOM extraction: aBuf merges consecutive assistant bubbles, cross-view isolates unrelated rootEl, and changedFiles summarizes cleanly', async () => {
  const { win, doc, rootBox } = createMockDom({ initialText: 'Fix this', language: 'en' });
  const convView = doc.querySelector('[data-testid="conversation-view"]');
  convView.querySelector('[data-testid="user-message-bubble"]')?.remove();

  // User turn followed by two consecutive assistant response bubbles (must merge with newline, not overwrite)
  const u1 = doc.createElement('div');
  u1.setAttribute('data-testid', 'user-message-bubble');
  u1.textContent = 'Check auth module';
  convView.appendChild(u1);

  const a1 = doc.createElement('div');
  a1.setAttribute('data-testid', 'agent-response');
  a1.textContent = 'First assistant block.';
  convView.appendChild(a1);

  const a2 = doc.createElement('div');
  a2.setAttribute('data-testid', 'planner-response-text');
  const a2p = doc.createElement('p');
  a2p.textContent = 'Second assistant block.';
  a2.appendChild(a2p);
  const changedCard = doc.createElement('div');
  changedCard.setAttribute('data-testid', 'changed-files-card');
  const f1 = doc.createElement('span');
  f1.textContent = 'src/auth/token.mjs +12 -3';
  const f2 = doc.createElement('span');
  f2.textContent = 'src/auth/token.mjs +4 -1';
  const f3 = doc.createElement('span');
  f3.textContent = 'test/auth.test.mjs +8';
  changedCard.appendChild(f1);
  changedCard.appendChild(f2);
  changedCard.appendChild(f3);
  a2.appendChild(changedCard);
  convView.appendChild(a2);

  // 1) Consecutive assistant bubbles merge while changed-files-card stays excluded from turn prose
  const turns = peClient.extractCleanContext(doc, rootBox, 3);
  assert.equal(turns.length, 2);
  assert.equal(turns[1].role, 'assistant');
  assert.equal(turns[1].text, 'First assistant block.\nSecond assistant block.');
  assert.equal(turns[1].text.includes('src/auth/token.mjs'), false);

  // 2) changedFiles summary deduplicates relative filenames, strips +N -M counts, and caps at <= 240 chars
  const summary = peClient.extractChangedFilesSummary(convView, 240);
  assert.ok(summary.length > 0 && summary.length <= 240);
  assert.ok(summary.includes('src/auth/token.mjs'));
  assert.ok(summary.includes('test/auth.test.mjs'));
  assert.equal(summary.includes('+12'), false);
  assert.equal(summary.indexOf('src/auth/token.mjs'), summary.lastIndexOf('src/auth/token.mjs'));

  // 3) Cross-pane isolation: rootEl outside any conversation-view must return [] instead of stealing sibling view
  const orphanPane = doc.createElement('div');
  const orphanComposer = doc.createElement('textarea');
  orphanPane.appendChild(orphanComposer);
  doc.body.appendChild(orphanPane);
  assert.deepEqual(peClient.extractCleanContext(doc, orphanComposer, 3), []);

  // 4) triggerEnhancement attaches changedFiles in RPC payload
  let capturedPayload = null;
  win.__agPrismPromptEnhancerCall = (jsonStr) => {
    const req = JSON.parse(jsonStr);
    if (req.action === 'enhance') {
      capturedPayload = req.payload;
      queueMicrotask(() => win.__agPrismPromptEnhancerResolve(req.id, { ok: true, enhanced: 'Fix auth token expiry' }));
    }
  };
  const rt = peClient.createRuntime({ win, doc, config: { enabled: true, lang: 'en', includeRecentContext: true } });
  await rt.triggerEnhancement({ preview: false });
  assert.ok(capturedPayload);
  assert.equal(capturedPayload.changedFiles, summary);

  // 5) Reverse-order extractChangedFilesSummary prioritizes newest card under 240B cap & skips button/svg/hidden/noise
  for (let i = 0; i < 6; i++) {
    const oldCard = doc.createElement('div');
    oldCard.setAttribute('data-testid', 'changed-files-card');
    oldCard.textContent = `packages/historical-long-module-${i}/nested/component-${i}.mjs +10 -2`;
    convView.appendChild(oldCard);
  }
  const newCard = doc.createElement('div');
  newCard.setAttribute('data-testid', 'changed-files-card');
  const btnSkip = doc.createElement('button');
  btnSkip.textContent = 'Review button-ignored.js';
  const svgSkip = doc.createElement('svg');
  svgSkip.textContent = 'svg-ignored.svg';
  const hidSkip = doc.createElement('div');
  hidSkip.setAttribute('hidden', '');
  hidSkip.textContent = 'hidden-ignored.ts';
  const ariaSkip = doc.createElement('span');
  ariaSkip.setAttribute('aria-hidden', 'true');
  ariaSkip.textContent = 'aria-ignored.ts';
  const realSpan = doc.createElement('span');
  realSpan.textContent = 'node.js v1.0.rc1 42/42 apps/web/newest-change.tsx +5';
  for (const ch of [btnSkip, svgSkip, hidSkip, ariaSkip, realSpan]) newCard.appendChild(ch);
  convView.appendChild(newCard);

  const revSum = peClient.extractChangedFilesSummary(convView, 240);
  assert.ok(revSum.startsWith('apps/web/newest-change.tsx'), `Newest card must win 240B cap, got: ${revSum}`);
  for (const noise of ['button-ignored.js', 'svg-ignored.svg', 'hidden-ignored.ts', 'aria-ignored.ts', 'node.js', 'v1.0.rc1', '42/42']) {
    assert.equal(revSum.includes(noise), false, `Must filter noise ${noise}`);
  }

  // 6) draftChanged && warnCode merges notice (${replaceConflict} · ${warnNotice}) and keeps BOTH conflict + warning
  const ed = doc.querySelector('textarea');
  ed.value = 'Fix `src/app.js` bug';
  win.__agPrismPromptEnhancerCall = (jsonStr) => {
    const req = JSON.parse(jsonStr);
    if (req.action === 'enhance') {
      ed.value = 'User edited draft mid-flight';
      queueMicrotask(() => win.__agPrismPromptEnhancerResolve(req.id, {
        ok: true,
        enhanced: 'Bloated enhanced text',
        warning: 'over-expanded',
        warnings: ['over-expanded'],
      }));
    }
  };
  const bothRes = await rt.triggerEnhancement({ preview: false });
  assert.equal(bothRes.ok, false);
  assert.equal(bothRes.preview, true);
  assert.equal(bothRes.conflict, true);
  assert.equal(bothRes.reason, 'draft-conflict');
  assert.equal(bothRes.warning, 'over-expanded');
  const mergedNotice = doc.querySelector('[data-testid="prism-prompt-enhancer-notice"]').textContent;
  assert.ok(mergedNotice.includes('Draft changed') && mergedNotice.includes(' · '), `Expected merged conflict + warning notice, got: ${mergedNotice}`);

  rt.destroy();
});

test('Ch23 Batch 1: defaultPreset persistence, client savePreset/get-config refresh, enhance fallback & Dock prefs RPC validation', async (t) => {
  const http = await import('node:http');
  const { createLlmProfilesService } = await import('../src/daemon/llm-profiles-service.mjs');
  const { handleDockActions } = await import('../src/daemon/prism-dock-actions.mjs');
  const { PromptEnhancerService } = await import('../vendor/prompt-enhancer/enhancer-service.mjs');

  let capturedSystemPrompt = '';
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      capturedSystemPrompt = String(body?.messages?.find((m) => m.role === 'system')?.content || '');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'Inspect auth middleware and verify token check.' } }] }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => server.close(r)));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pe-prefs-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const llm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llm.saveProfile({
    id: 'p-1', name: 'Local', protocol: 'openai-compat',
    baseUrl: `http://127.0.0.1:${server.address().port}/v1`, apiKey: 'sk-test-key-1234',
    defaultModel: 'gpt-4o-mini', useProxy: false, enabled: true,
  });
  llm.saveBindings({ promptEnhancer: { enabled: true, profileId: 'p-1', modelOverride: '' } });

  const svc = new PromptEnhancerService({ configDir: dir, llmProfilesService: llm });
  t.after(() => svc.dispose());

  const env = { baseDir: dir, configDir: dir, readConfig: () => ({}), markConfig: () => {}, refresh: async () => true, ctx: { promptEnhancerService: svc } };
  const get1 = await handleDockActions('prompt-enhancer-prefs-get', {}, env);
  assert.equal(get1.ok, true);
  assert.equal(get1.defaultPreset, 'concise');
  assert.equal(get1.includeRecentContext, true);
  assert.equal(get1.recentContextCount, 3);

  for (const bad of [
    { defaultPreset: 'invalid' },
    { defaultPreset: 123 },
    { includeRecentContext: 'true' },
    { recentContextCount: '3' },
    { recentContextCount: NaN },
  ]) {
    const rej = await handleDockActions('prompt-enhancer-prefs-save', bad, env);
    assert.equal(rej.ok, false);
    assert.equal(rej.code, 'invalid_config');
  }

  const saved = await handleDockActions('prompt-enhancer-prefs-save', {
    defaultPreset: 'debug',
    includeRecentContext: false,
    recentContextCount: 99,
  }, env);
  assert.equal(saved.ok, true);
  assert.equal(saved.defaultPreset, 'debug');
  assert.equal(saved.includeRecentContext, false);
  assert.equal(saved.recentContextCount, 5);
  assert.equal(saved.config.defaultPreset, 'debug');

  const enhRes = await svc.enhance({ prompt: 'fix auth token bug', stream: false });
  assert.equal(enhRes.ok, true);
  assert.equal(enhRes.preset, 'debug');
  assert.match(capturedSystemPrompt, /Preset \(debug\)/);

  const { win, doc } = createMockDom({ initialText: 'hello', language: 'en' });
  const lsMap = new Map();
  win.localStorage = { getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null), setItem: (k, v) => { lsMap.set(k, String(v)); } };
  const calls = [];
  win.__agPrismPromptEnhancerCall = (jsonStr) => {
    const req = JSON.parse(jsonStr);
    calls.push(req);
    queueMicrotask(() => {
      if (req.action === 'get-config') {
        win.__agPrismPromptEnhancerResolve(req.id, {
          ok: true,
          enabled: true,
          config: { lang: 'en', defaultPreset: 'elaborate', includeRecentContext: false, recentContextCount: 4 },
        });
      } else if (req.action === 'save-config') {
        win.__agPrismPromptEnhancerResolve(req.id, { ok: true });
      }
    });
  };
  const rt = peClient.createRuntime({ win, doc, config: { enabled: true, lang: 'en', defaultPreset: 'architecture' } });
  assert.equal(rt.getDebugState().pePreset, 'architecture');
  assert.equal(win.localStorage.getItem('agPrism.promptEnhancer.preset.v1'), 'architecture');
  await rt.refresh();
  assert.equal(rt.getDebugState().pePreset, 'elaborate');
  assert.equal(rt.getDebugState().includeRecentContext, false);
  assert.equal(win.localStorage.getItem('agPrism.promptEnhancer.preset.v1'), 'elaborate');

  const suiteHost = doc.querySelector('[data-testid="prism-prompt-enhancer-suite"]');
  const mountRoot = suiteHost?.shadowRoot || suiteHost || doc;
  const btn = mountRoot.querySelector('[data-testid="prism-prompt-enhancer-btn"]');
  mountRoot.dispatchEvent({ type: 'contextmenu', target: btn, preventDefault() {}, stopPropagation() {} });
  const debugOpt = [...mountRoot.querySelectorAll('button')].find((b) => b.getAttribute('data-pe-act') === 'preset' && b.getAttribute('data-pe-arg') === 'debug');
  assert.ok(debugOpt, 'preset menu must render debug option');
  mountRoot.dispatchEvent({ type: 'click', target: debugOpt, preventDefault() {}, stopPropagation() {} });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(rt.getDebugState().pePreset, 'debug');
  assert.ok(calls.some((c) => c.action === 'save-config' && c.payload?.defaultPreset === 'debug'));
  rt.destroy();
});

test('Wave 4-B: positionSuite batches all layout reads BEFORE any DOM/style writes (including when un-hiding)', () => {
  const { win, doc } = createMockDom({ language: 'en' });
  const suite = pePanel.createSuite({ doc, win, onAction() {} });
  const ops = [];

  const anchor = doc.querySelector('[data-testid="agent-input-box"]');
  anchor.getBoundingClientRect = () => {
    ops.push('read:anchor');
    return { left: 20, right: 1260, top: 100, bottom: 180, width: 1240, height: 80 };
  };
  const frostBtn = doc.createElement('button');
  frostBtn.setAttribute('data-testid', 'holiday-frost-dismiss-button');
  frostBtn.getBoundingClientRect = () => {
    ops.push('read:frostBtn');
    return { left: 40, right: 120, top: 72, bottom: 96, width: 80, height: 24 };
  };
  anchor.appendChild(frostBtn);

  const ov = doc.createElement('div');
  ov.className = 'overview-panel-host-sibling';
  ov.getBoundingClientRect = () => {
    ops.push('read:ov');
    return { left: 1270, right: 1280, top: 0, bottom: 800, width: 10, height: 800 };
  };
  doc.body.appendChild(ov);

  // Mount first, then simulate hidden host -> un-hiding transition with open menu
  suite.mount(anchor);
  suite.els.host.style.display = 'none';
  suite.els.menu.hidden = false;
  suite.els.menu.getBoundingClientRect = () => {
    ops.push('read:menu');
    return { left: 20, top: 50, width: 190, height: 140 };
  };

  let hostDisp = 'none';
  Object.defineProperty(suite.els.host.style, 'display', {
    get() { return hostDisp; },
    set(v) { hostDisp = v; ops.push('write:host.display'); },
    configurable: true,
  });
  const origSetAttr = suite.els.host.setAttribute.bind(suite.els.host);
  suite.els.host.setAttribute = (k, v) => {
    if (k === 'data-pe-dock' || k === 'data-pe-undo-pos') ops.push(`write:${k}`);
    return origSetAttr(k, v);
  };
  let earLeft = '';
  Object.defineProperty(suite.els.earWrap.style, 'left', {
    get() { return earLeft; },
    set(v) { earLeft = v; ops.push('write:ear.left'); },
    configurable: true,
  });
  let menuLeft = '';
  Object.defineProperty(suite.els.menu.style, 'left', {
    get() { return menuLeft; },
    set(v) { menuLeft = v; ops.push('write:menu.left'); },
    configurable: true,
  });

  ops.length = 0;
  suite.positionTo(anchor);
  const lastRead = Math.max(ops.lastIndexOf('read:anchor'), ops.lastIndexOf('read:ov'), ops.lastIndexOf('read:frostBtn'), ops.lastIndexOf('read:menu'));
  const firstWrite = ops.findIndex((o) => o.startsWith('write:'));
  assert.ok(lastRead >= 0, `Expected layout reads, got ${JSON.stringify(ops)}`);
  assert.ok(firstWrite > lastRead, `All reads (last@${lastRead}) must precede all writes (first@${firstWrite}): ${JSON.stringify(ops)}`);
  assert.equal(hostDisp, '', 'Host display must be un-hidden');
  assert.equal(suite.dockMode, 'top', 'Narrow right gap must dock to top');
  assert.equal(earLeft, '108px', 'Top tab must clear holiday-frost-dismiss-button accurately');
  suite.unmount();
});

test('opencode.ai endpoints automatically attach stable x-opencode-session header without leaking elsewhere', async () => {
  const ocUrl = 'https://opencode.ai/zen/go/v1';
  const chatReq1 = buildChatReq({ baseUrl: ocUrl, apiKey: 'oc_test', model: 'deepseek-v4.1-flash', messages: [{ role: 'user', content: 'hi' }] });
  const chatReq2 = buildChatReq({ baseUrl: 'https://api.opencode.ai/zen/go/v1', apiKey: 'oc_test', model: 'deepseek-v4.1-flash', messages: [{ role: 'user', content: 'hi' }] });
  const chatReqTrailingDot = buildChatReq({ baseUrl: 'https://OPENCODE.AI./zen/go/v1', apiKey: 'oc_test', model: 'deepseek-v4.1-flash', messages: [{ role: 'user', content: 'hi' }] });
  const modelsReq = buildModelsReq({ baseUrl: ocUrl, apiKey: 'oc_test', protocol: 'openai-compat' });
  assert.match(chatReq1.headers['x-opencode-session'] || '', /^ses_[0-9a-f]{26}$/);
  assert.equal(chatReq1.headers['x-opencode-session'], chatReq2.headers['x-opencode-session']);
  assert.equal(chatReq1.headers['x-opencode-session'], chatReqTrailingDot.headers['x-opencode-session']);
  assert.equal(modelsReq.headers['x-opencode-session'], chatReq1.headers['x-opencode-session']);

  // Existing x-opencode-session header (case-insensitive) must not be overwritten
  const preserved = applyProviderCompatHeaders({ 'X-OpenCode-Session': 'ses_custom_keep' }, ocUrl);
  assert.equal(preserved['X-OpenCode-Session'], 'ses_custom_keep');
  assert.equal(preserved['x-opencode-session'], undefined);

  for (const otherUrl of [
    'https://api.openai.com/v1',
    'https://evil-opencode.ai/v1',
    'https://opencode.ai.evil.com/v1',
    'https://opencode.ai@evil.com/v1',
  ]) {
    const otherReq = buildChatReq({ baseUrl: otherUrl, apiKey: 'sk_test', model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'hi' }] });
    assert.equal(otherReq.headers['x-opencode-session'], undefined, `Must not attach header for ${otherUrl}`);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-opencode-hdr-'));
  try {
    const tt = new ThoughtTranslatorService({ configDir: tmpDir });
    const ttChat = tt._buildChatRequest({ baseUrl: ocUrl, apiKey: 'oc_test', model: 'deepseek-v4.1-flash', messages: [{ role: 'user', content: 'hi' }] });
    const ttModels = tt._buildModelsRequest(ocUrl, 'oc_test', 'openai-compat');
    assert.equal(ttChat.headers['x-opencode-session'], chatReq1.headers['x-opencode-session']);
    assert.equal(ttModels.headers['x-opencode-session'], chatReq1.headers['x-opencode-session']);
    assert.equal(tt._buildChatRequest({ baseUrl: 'https://evil-opencode.ai/v1', apiKey: 'sk', model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'hi' }] }).headers['x-opencode-session'], undefined);

    let probedHeaders = null;
    const svc = createLlmProfilesService({
      configDir: tmpDir,
      skipDnsLookup: true,
      fetchImpl: async (_url, init) => {
        probedHeaders = init?.headers || null;
        return { ok: true, status: 200, text: async () => JSON.stringify({ data: [{ id: 'deepseek-v4.1-flash' }] }) };
      },
    });
    const probeRes = await svc.testProfile({ baseUrl: ocUrl, apiKey: 'oc_test', protocol: 'openai-compat' }, { skipDnsLookup: true });
    assert.equal(probeRes.ok, true);
    assert.equal(probedHeaders?.['x-opencode-session'], chatReq1.headers['x-opencode-session']);

    probedHeaders = null;
    const otherProbeRes = await svc.testProfile({ baseUrl: 'https://evil-opencode.ai/v1', apiKey: 'sk', protocol: 'openai-compat' }, { skipDnsLookup: true });
    assert.equal(otherProbeRes.ok, true);
    assert.equal(probedHeaders?.['x-opencode-session'], undefined);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('PROMPT_ENHANCER_REMOVE_EXPRESSION enforces dual ownership directly without channel-teardowns .replace() patch', () => {
  const teardowns = require('../src/channels/channel-teardowns.cjs');
  const teardownSrc = fs.readFileSync(path.join(ROOT, 'src/channels/channel-teardowns.cjs'), 'utf8');
  assert.equal(teardownSrc.includes('RAW_PROMPT_ENHANCER_REMOVE_EXPRESSION'), false);
  assert.equal(/PROMPT_ENHANCER_REMOVE_EXPRESSION\.replace\(/.test(teardownSrc), false);
  assert.equal(teardowns.PROMPT_ENHANCER_REMOVE_EXPRESSION, builders.PROMPT_ENHANCER_REMOVE_EXPRESSION);
  for (const expr of [builders.PROMPT_ENHANCER_REMOVE_EXPRESSION, teardowns.PROMPT_ENHANCER_REMOVE_EXPRESSION]) {
    assert.ok(expr.includes("data-ag-prism-pe-owned') === '1'"));
    assert.ok(expr.includes("startsWith('prism-prompt-enhancer-')"));
  }

  const removed = [];
  const makeNode = (id, attrs) => ({
    getAttribute: (k) => (Object.hasOwn(attrs, k) ? attrs[k] : null),
    remove: () => removed.push(id),
  });
  const nodes = [
    makeNode('owned', { 'data-ag-prism-pe-owned': '1' }),
    makeNode('prefixed', { 'data-testid': 'prism-prompt-enhancer-panel' }),
    makeNode('foreign', { 'data-testid': 'unrelated-node' }),
  ];
  const ctx = vm.createContext({
    window: {},
    document: {
      getElementById: () => null,
      documentElement: { removeAttribute() {} },
      querySelectorAll: () => nodes,
    },
  });
  ctx.globalThis = ctx;
  const res = vm.runInContext(teardowns.PROMPT_ENHANCER_REMOVE_EXPRESSION, ctx);
  assert.equal(res.ok, true);
  assert.deepEqual(removed, ['owned', 'prefixed']);
});
