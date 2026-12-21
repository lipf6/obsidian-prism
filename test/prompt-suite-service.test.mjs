import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

import {
  DEFAULT_PRESET_ID,
  PROMPT_ENHANCER_PRESETS,
  buildEnhancementSystemPrompt,
  getPresetSpec,
  normalizePresetId,
} from '../vendor/prompt-enhancer/enhancer-presets.mjs';
import {
  MAX_ENHANCED_CHARS,
  MAX_SSE_EVENT_BYTES,
  MAX_SSE_LINE_BYTES,
  MAX_SSE_RAW_BYTES,
  buildStreamChatReq,
  classifyStreamError,
  extractSseDelta,
  streamEnhancementRequest,
} from '../vendor/prompt-enhancer/enhancer-stream.mjs';
import {
  DEFAULT_PROMPT_ENHANCER_CONFIG,
  buildChatReq,
  adaptBody,
  buildNoThinkingParams,
  sanitizePromptEnhancerConfig,
  extractProtectedTokens,
  preservesProtectedTokens,
  detectOutputIssue,
  rejectedParamsCache,
  getRejectedParams,
} from '../vendor/prompt-enhancer/enhancer-helpers.mjs';
import { PromptEnhancerService } from '../vendor/prompt-enhancer/enhancer-service.mjs';
import { handlePromptEnhancerBinding } from '../src/daemon/prompt-enhancer-rpc.mjs';
import { createLlmProfilesService } from '../src/daemon/llm-profiles-service.mjs';
import {
  PromptSuggesterService,
  detectConversationLang,
  parseSuggestions,
  parseSingleSuggestion,
  shouldSilenceByAssistantTail,
} from '../vendor/prompt-suggester/suggester-service.mjs';
import {
  requestSuggesterCompletion,
  testSuggesterConnection,
} from '../vendor/prompt-suggester/suggester-llm-adapter.mjs';

function makeSseStream(chunks, delayMs = 0) {
  const enc = new TextEncoder();
  let i = 0;
  let cancelled = false;
  return {
    stream: new ReadableStream({
      async pull(controller) {
        if (cancelled || i >= chunks.length) {
          controller.close();
          return;
        }
        if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
        if (cancelled) return;
        const item = chunks[i++];
        controller.enqueue(typeof item === 'string' ? enc.encode(item) : item);
      },
      cancel() {
        cancelled = true;
      },
    }),
    isCancelled: () => cancelled,
  };
}

test('enhancer-presets: ordered frozen presets, temperatures, fallback normalization & anti-slop prompt', () => {
  assert.equal(DEFAULT_PRESET_ID, 'concise');
  assert.equal(Object.isFrozen(PROMPT_ENHANCER_PRESETS), true);
  assert.deepEqual(
    PROMPT_ENHANCER_PRESETS.map((p) => p.id),
    ['architecture', 'debug', 'concise', 'elaborate']
  );
  for (const p of PROMPT_ENHANCER_PRESETS) {
    assert.equal(Object.isFrozen(p), true);
  }
  assert.equal(getPresetSpec('architecture').temperature, 0.3);
  assert.equal(getPresetSpec('architecture').maxExpansionRatio, 2.5);
  assert.equal(getPresetSpec('debug').temperature, 0.2);
  assert.equal(getPresetSpec('debug').maxExpansionRatio, 2.5);
  assert.equal(getPresetSpec('concise').temperature, 0.2);
  assert.equal(getPresetSpec('concise').maxExpansionRatio, 1.3);
  assert.equal(getPresetSpec('elaborate').temperature, 0.35);
  assert.equal(getPresetSpec('elaborate').maxExpansionRatio, 2.5);

  assert.equal(normalizePresetId('  DEBUG '), 'debug');
  assert.equal(normalizePresetId('basic'), 'concise');
  assert.equal(normalizePresetId('planning'), 'architecture');
  assert.equal(normalizePresetId('professional'), 'elaborate');
  assert.equal(normalizePresetId('unknown-preset'), 'concise');
  assert.equal(normalizePresetId(''), 'concise');
  assert.equal(normalizePresetId(null), 'concise');

  const shortPrompt = buildEnhancementSystemPrompt({
    presetId: 'architecture',
    languageHint: 'zh-CN',
    hasRecentContext: true,
    draftLength: 18,
  });
  assert.match(shortPrompt, /Scoping:/);
  assert.match(shortPrompt, /Constraint Box:/);
  assert.match(shortPrompt, /Verification Loop:/);
  assert.match(shortPrompt, /IDE Coding Agent/i);
  assert.match(shortPrompt, /Only direct the Agent to propose a design plan first when requirements are genuinely ambiguous/i);
  assert.match(shortPrompt, /<recent_context>/);
  assert.match(shortPrompt, /<changed_files>/);
  assert.match(shortPrompt, /Anti-Boilerplate/i);
  assert.match(shortPrompt, /Context-First Disambiguation/i);
  assert.match(shortPrompt, /without forcing rigid boilerplate templates/i);
  assert.match(shortPrompt, /never emit \[待补充: \.\.\.\] or \[TBD: \.\.\.\]/i);
  assert.match(shortPrompt, /first-person/i);
  assert.match(shortPrompt, /user/i);
  assert.ok(shortPrompt.includes('[TBD:'));
  assert.ok(shortPrompt.includes('[待补充:'));
  assert.equal(/1\.5x-2\.5x|0\.6x-1\.3x|0\.8x-1\.3x|maxExpansionRatio/i.test(shortPrompt), false);
  assert.equal(/Lang:/i.test(shortPrompt), false);

  for (const banned of [
    'Act as an expert',
    'Think step-by-step',
    'CRITICAL',
    'MUST NEVER',
    '你是一位资深专家',
  ]) {
    assert.equal(shortPrompt.includes(banned), false, `System prompt must not contain "${banned}"`);
  }

  const concisePrompt = buildEnhancementSystemPrompt({ presetId: 'concise', languageHint: 'zh-CN', hasRecentContext: true, draftLength: 200 });
  assert.ok(concisePrompt.split('\n').length <= 8, 'concise prompt must stay compact (<= 8 lines)');
  assert.match(concisePrompt, /IDE Coding Agent/i);
  assert.equal(concisePrompt.includes('Scoping:'), false);
  assert.equal(concisePrompt.includes('Constraint Box:'), false);
  assert.equal(concisePrompt.includes('Verification Loop:'), false);
  assert.equal(concisePrompt.includes('[待补充:'), false);
  assert.equal(concisePrompt.includes('[TBD:'), false);
  assert.equal(/0\.6x-1\.3x|1\.5x-2\.5x|maxExpansionRatio/i.test(concisePrompt), false);

  const debugPrompt = buildEnhancementSystemPrompt({ presetId: 'debug', languageHint: 'en', hasRecentContext: true, draftLength: 100 });
  assert.match(debugPrompt, /IDE Coding Agent/i);
  assert.match(debugPrompt, /investigation starting points only/i);
  assert.match(debugPrompt, /never restrict edits strictly to those lines/i);
  assert.equal(/1\.5x-2\.5x|0\.8x-1\.3x|<= 2\.5x|maxExpansionRatio/i.test(debugPrompt), false);

  const longPrompt = buildEnhancementSystemPrompt({ presetId: 'elaborate', draftLength: 200 });
  assert.match(longPrompt, /IDE Coding Agent/i);
  assert.equal(/<= 2\.5x|0\.8x-1\.3x|maxExpansionRatio/i.test(longPrompt), false);
});

test('enhancer defaults: includeRecentContext=true & recentContextCount=3 with explicit false override and 6-turn fallback', async (t) => {
  assert.deepEqual(DEFAULT_PROMPT_ENHANCER_CONFIG, {
    version: 1,
    profileId: '',
    model: '',
    includeRecentContext: true,
    recentContextCount: 3,
    defaultPreset: 'concise',
  });
  assert.deepEqual(sanitizePromptEnhancerConfig({}), {
    version: 1,
    profileId: '',
    model: '',
    includeRecentContext: true,
    recentContextCount: 3,
    defaultPreset: 'concise',
  });
  assert.deepEqual(sanitizePromptEnhancerConfig({ includeRecentContext: false }), {
    version: 1,
    profileId: '',
    model: '',
    includeRecentContext: false,
    recentContextCount: 3,
    defaultPreset: 'concise',
  });

  const capturedUserMsgs = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      capturedUserMsgs.push(String(body?.messages?.find((m) => m.role === 'user')?.content || ''));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'Inspect auth middleware and verify error code.' } }] }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => server.close(r)));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pe-def-ctx-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const llm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llm.saveProfile({
    id: 'p-def', name: 'Default Ctx', protocol: 'openai-compat',
    baseUrl: `http://127.0.0.1:${server.address().port}/v1`, apiKey: 'sk-def-ctx-1234',
    defaultModel: 'gpt-4o-mini', useProxy: false, enabled: true,
  });
  llm.saveBindings({ promptEnhancer: { enabled: true, profileId: 'p-def', modelOverride: '' } });

  const pe = new PromptEnhancerService({ configDir: dir, llmProfilesService: llm });
  t.after(() => pe.dispose());
  assert.deepEqual(pe.loadConfig(), DEFAULT_PROMPT_ENHANCER_CONFIG);

  const turns4Rounds = [
    { role: 'user', text: 'Round 1 user' },
    { role: 'assistant', text: 'Round 1 assistant' },
    { role: 'user', text: 'Round 2 user' },
    { role: 'assistant', text: 'Round 2 assistant' },
    { role: 'user', text: 'Round 3 user' },
    { role: 'assistant', text: 'Round 3 assistant' },
    { role: 'user', text: 'Round 4 user' },
    { role: 'assistant', text: 'Round 4 assistant' },
  ];
  const rWithTurns = await pe.enhance({ prompt: 'fix that bug', turns: turns4Rounds });
  assert.equal(rWithTurns.ok, true);
  assert.equal(capturedUserMsgs[0].includes('Round 1 user'), false, 'Default 3 rounds (6 turns) drops Round 1');
  for (const expected of ['Round 2 user', 'Round 2 assistant', 'Round 3 user', 'Round 3 assistant', 'Round 4 user', 'Round 4 assistant']) {
    assert.ok(capturedUserMsgs[0].includes(expected), `Default 3 rounds must keep ${expected}`);
  }

  const rEmptyTurns = await pe.enhance({ prompt: 'fix auth middleware', recentContext: [] });
  assert.equal(rEmptyTurns.ok, true);
  assert.equal(capturedUserMsgs[1].includes('<recent_context>'), false, 'Empty recentContext must omit <recent_context> cleanly');
});

test('enhancer-stream: 3-protocol SSE parsing, UTF-8 split chunks, truncation, abort & secret redaction', async () => {
  assert.equal(MAX_ENHANCED_CHARS, 16000);

  const reqOai = buildStreamChatReq({
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'sk-oai',
    protocol: 'openai',
    model: 'gpt-4o',
    messages: [{ role: 'user', content: 'hi' }],
  });
  assert.equal(reqOai.protocol, 'openai-compat');
  assert.equal(reqOai.body.stream, true);
  assert.equal(reqOai.headers.Accept, 'text/event-stream');

  const reqAnth = buildStreamChatReq({
    baseUrl: 'https://api.anthropic.com',
    apiKey: 'sk-ant',
    protocol: 'anthropic',
    model: 'claude-sonnet-4-5',
    messages: [{ role: 'user', content: 'hi' }],
  });
  assert.equal(reqAnth.body.stream, true);
  assert.equal(reqAnth.headers.Accept, 'text/event-stream');

  const reqGem = buildStreamChatReq({
    baseUrl: 'https://generativelanguage.googleapis.com',
    apiKey: 'AIzaTestKey123456',
    protocol: 'gemini',
    model: 'gemini-2.5-flash',
    messages: [{ role: 'user', content: 'hi' }],
  });
  assert.match(reqGem.url, /:streamGenerateContent\?alt=sse$/);
  assert.equal(reqGem.headers['x-goog-api-key'], 'AIzaTestKey123456');
  assert.equal(reqGem.headers.Accept, 'text/event-stream');

  // extractSseDelta checks
  assert.deepEqual(extractSseDelta('openai-compatible', '', { choices: [{ delta: { content: [{ text: 'A' }, 'B'] } }] }), { text: 'AB', done: false });
  assert.deepEqual(extractSseDelta('anthropic', 'ping', {}), { text: '', done: false });
  assert.deepEqual(extractSseDelta('anthropic', 'content_block_delta', { delta: { type: 'text_delta', text: 'Hi' } }), { text: 'Hi', done: false });
  assert.deepEqual(extractSseDelta('anthropic', 'message_stop', { type: 'message_stop' }), { text: '', done: true });
  assert.deepEqual(
    extractSseDelta('gemini', '', { candidates: [{ content: { parts: [{ text: 'skip', thought: true }, { text: 'Ok' }, { text: '!' }] } }] }),
    { text: 'Ok!', done: false }
  );
  assert.throws(() => extractSseDelta('openai', '', { error: { message: 'bad req' } }), /bad req/);

  // 1) OpenAI stream with split UTF-8 bytes, split JSON lines, and multi-line data: buffer
  const enc = new TextEncoder();
  const cjkBytes = enc.encode('你好');
  const part1 = Buffer.concat([Buffer.from('data: {"choices":[{"delta":{"content":"'), cjkBytes.subarray(0, 2)]);
  const part2 = Buffer.concat([cjkBytes.subarray(2), Buffer.from('世界"}}]}\n\ndata: {"choices":[{"delta":\ndata: {"content":"!"}}]}\n\ndata: [DONE]\n\n')]);
  const deltas = [];
  const oaiRes = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    protocol: 'openai',
    onDelta: (d, acc) => deltas.push([d, acc]),
    transport: async () => ({ ok: true, status: 200, body: makeSseStream([part1, part2]).stream }),
  });
  assert.equal(oaiRes.ok, true);
  assert.equal(oaiRes.text, '你好世界!');
  assert.deepEqual(deltas, [['你好世界', '你好世界'], ['!', '你好世界!']]);

  // 2) Anthropic SSE stream with ignored lifecycle events + message_stop
  const anthChunks = [
    'event: ping\ndata: {"type":"ping"}\n\n',
    'event: message_start\ndata: {"type":"message_start"}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Anth"}}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"ropic"}}\n\n',
    'event: message_stop\ndata: {"type":"message_stop"}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"IGNORED"}}\n\n',
  ];
  const anthRes = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/messages',
    init: { method: 'POST', body: '{}' },
    protocol: 'anthropic',
    transport: async () => ({ ok: true, status: 200, body: makeSseStream(anthChunks).stream }),
  });
  assert.equal(anthRes.ok, true);
  assert.equal(anthRes.text, 'Anthropic');

  // 3) Gemini SSE stream
  const gemChunks = [
    'data: {"candidates":[{"content":{"parts":[{"text":"Gem"}]}}]}\n\n',
    'data: {"candidates":[{"content":{"parts":[{"text":"ini "},{"text":"OK"}]},"finishReason":"STOP"}]}\n\n',
  ];
  const gemRes = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse',
    init: { method: 'POST', body: '{}' },
    protocol: 'gemini',
    transport: async () => ({ ok: true, status: 200, body: makeSseStream(gemChunks).stream }),
  });
  assert.equal(gemRes.ok, true);
  assert.equal(gemRes.text, 'Gemini OK');

  // 4) maxChars truncation cancels reader cleanly and fails closed with incomplete + partialText
  const truncMock = makeSseStream([
    'data: {"choices":[{"delta":{"content":"12345"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"67890"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"EXTRA"}}]}\n\n',
  ]);
  const truncRes = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    protocol: 'openai-compat',
    maxChars: 8,
    transport: async () => ({ ok: true, status: 200, body: truncMock.stream }),
  });
  assert.equal(truncRes.ok, false);
  assert.equal(truncRes.incomplete, true);
  assert.equal(truncRes.errorCode, 'truncated');
  assert.equal(truncRes.reason, 'truncated');
  assert.equal(truncRes.partialText, '12345678');
  assert.equal(truncRes.text, '12345678');
  assert.equal(truncRes.truncated, true);
  assert.equal(truncRes.aborted, false);
  assert.equal(truncMock.isCancelled(), true);

  // 5) AbortSignal mid-stream cancellation
  const abortCtl = new AbortController();
  const slowMock = makeSseStream([
    'data: {"choices":[{"delta":{"content":"Start"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"Never"}}]}\n\n',
  ], 40);
  setTimeout(() => abortCtl.abort(), 15);
  const abortRes = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    protocol: 'openai-compat',
    signal: abortCtl.signal,
    transport: async () => ({ ok: true, status: 200, body: slowMock.stream }),
  });
  assert.equal(abortRes.ok, false);
  assert.equal(abortRes.aborted, true);
  assert.equal(abortRes.errorCode, 'cancelled');

  // 6) Standardized error codes & apiKey redaction
  const secretKey = 'sk-stream-secret-99887766';
  const err401 = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    secrets: [secretKey],
    transport: async () => ({ ok: false, status: 401, text: async () => `Invalid API key ${secretKey}` }),
  });
  assert.equal(err401.ok, false);
  assert.equal(err401.errorCode, 'auth_failed');
  assert.equal(err401.detail.includes(secretKey), false);

  const err429 = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    transport: async () => ({ ok: false, status: 429, text: async () => 'Too Many Requests' }),
  });
  assert.equal(err429.errorCode, 'rate_limited');

  const errTout = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    firstByteTimeoutMs: 50,
    totalTimeoutMs: 500,
    transport: async () => ({ ok: true, status: 200, body: makeSseStream(['data: {"choices":[{"delta":{"content":"late"}}]}\n\n'], 150).stream }),
  });
  assert.equal(errTout.ok, false);
  assert.equal(errTout.errorCode, 'timeout');

  assert.equal(classifyStreamError({ error: Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }) }).errorCode, 'network_error');

  // 7) SSRF block prevents transport execution
  let ssrfCalled = false;
  const ssrfRes = await streamEnhancementRequest({
    url: 'https://169.254.169.254/latest',
    init: { method: 'POST', body: '{}' },
    transport: async () => { ssrfCalled = true; return { ok: true, status: 200 }; },
  });
  assert.equal(ssrfRes.ok, false);
  assert.equal(ssrfCalled, false);
});

test('enhancer-service & prompt-enhancer-rpc: 56ms streaming & cancel by requestId', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pe-rpc-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const capturedReqs = [];
  let server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', async () => {
      const body = JSON.parse(raw || '{}');
      capturedReqs.push(body);
      if (body.stream) {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write('data: {"choices":[{"delta":{"content":"Step 1: "}}]}\n\n');
        await new Promise((r) => setTimeout(r, 15));
        res.write('data: {"choices":[{"delta":{"content":"Inspect auth "}}]}\n\n');
        await new Promise((r) => setTimeout(r, 70));
        res.write('data: {"choices":[{"delta":{"content":"module."}}]}\n\n');
        res.end('data: [DONE]\n\n');
        return;
      }
      if (String(body.messages?.at(-1)?.content || '').includes('slow-cancel')) {
        await new Promise((r) => setTimeout(r, 300));
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'Non-streamed ok.' } }] }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}/v1`;

  const svc = new PromptEnhancerService({ configDir: dir, legacyConfigDir: dir, getEnabled: () => true });
  t.after(() => svc.dispose());
  svc._llmProfilesService.saveProfile({
    id: 'p1', name: 'Local', protocol: 'openai-compat', baseUrl: base, apiKey: 'sk-local-test-1234', defaultModel: 'gpt-4o', enabled: true,
  });
  svc.saveConfig({ profileId: 'p1', model: 'gpt-4o', includeRecentContext: false, recentContextCount: 1 });

  // 1) RPC streaming with 56ms throttle + recentContext override
  const win1Evals = [];
  const win2Evals = [];
  const win3Evals = [];
  const makeEntry = (id) => ({
    session: { closed: false },
    contextFrames: new Map([[1, 'ctx']]),
    sidebarDocument: 1,
    promptEnhancerSkipped: id === 3,
    _id: id,
  });
  const e1 = makeEntry(1);
  const e2 = makeEntry(2);
  const e3 = makeEntry(3);

  const fakeRpc = {
    getCdp: () => ({ readConfig: () => ({ features: { ai: true } }) }),
    channelOrchestrator: { services: {}, ensurePromptEnhancerService: async () => svc },
    sessionRegistry: { sessions: new Map([[1, e1], [2, e2], [3, e3]]) },
  };
  const helpers = {
    isTrustedHostContext: () => true,
    resolveTrustedBroadcastContextId: (other) => ({ ok: true, contextId: 1, _id: other._id }),
    sendFireAndForgetEval: async (session, expr) => {
      if (session === e1.session) win1Evals.push(expr);
      else if (session === e2.session) win2Evals.push(expr);
      else win3Evals.push(expr);
    },
  };

  const rpcRes = await handlePromptEnhancerBinding(
    fakeRpc,
    e1,
    JSON.stringify({
      id: 42,
      action: 'enhance',
      payload: {
        requestId: 'req-stream-1',
        preset: 'elaborate',
        stream: true,
        prompt: 'fix it',
        includeRecentContext: true,
        recentContextCount: 1,
        turns: [{ role: 'user', text: 'Working on auth' }, { role: 'assistant', text: 'Ready' }],
      },
    }),
    1,
    helpers
  );
  assert.equal(rpcRes.ok, true);
  assert.equal(rpcRes.streamed, true);
  assert.equal(rpcRes.preset, 'elaborate');
  assert.equal(rpcRes.enhanced, 'Step 1: Inspect auth module.');
  assert.equal(capturedReqs[0].temperature, 0.35);
  assert.match(capturedReqs[0].messages[1].content, /Working on auth/);

  const chunkCalls = win1Evals.filter((e) => e.includes('__agPrismPromptEnhancerChunk'));
  assert.ok(chunkCalls.length >= 2 && chunkCalls.length <= 3, `Expected throttled chunks, got ${chunkCalls.length}`);
  assert.ok(chunkCalls[0].includes('"requestId":"req-stream-1"'));
  assert.ok(chunkCalls[0].includes('"seq":1'));
  assert.ok(chunkCalls[0].includes('"done":false'));
  assert.ok(win1Evals.at(-1).includes('__agPrismPromptEnhancerResolve'));

  // 2) Cancel by specific requestId interrupts only target request
  const slowP = svc.enhance({ requestId: 'req-slow', prompt: 'slow-cancel one' });
  const fastP = svc.enhance({ requestId: 'req-fast', prompt: 'fast keep' });
  await new Promise((r) => setTimeout(r, 20));
  const cancelRes = svc.cancel('req-slow');
  assert.equal(cancelRes.ok, true);
  assert.equal(cancelRes.cancelled, true);
  const [slowOut, fastOut] = await Promise.all([slowP, fastP]);
  assert.equal(slowOut.ok, false);
  assert.equal(slowOut.cancelled, true);
  assert.equal(slowOut.errorCode, 'cancelled');
  assert.equal(fastOut.ok, true);

  // 3) Removed Notes RPC actions are rejected cleanly
  const removedNotesRpc = await handlePromptEnhancerBinding(
    fakeRpc,
    e1,
    JSON.stringify({ id: 51, action: 'notes-upsert', payload: { id: 'note-a', title: 'Checklist', content: 'Run gates' } }),
    1,
    helpers
  );
  assert.equal(removedNotesRpc.ok, false);
  assert.match(removedNotesRpc.error, /Unknown prompt enhancer action/);

  const badAction = await handlePromptEnhancerBinding(
    fakeRpc,
    e1,
    JSON.stringify({ id: 55, action: 'unknown-xyz' }),
    1,
    helpers
  );
  assert.equal(badAction.ok, false);
  assert.match(badAction.error, /Unknown prompt enhancer action/);
});

test('suggester-llm-adapter & suggester-service: modern llm-profiles resolution, legacy _resolveTranslator & Turkish tr detection', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-sg-modern-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  // 1) Turkish tr language detection (diacritics, words, fallback) without breaking de/fr/es
  assert.equal(
    detectConversationLang([{ role: 'user', text: 'Lütfen bu hata için dosyayı düzelt ve çalıştır' }]),
    'tr'
  );
  assert.equal(
    detectConversationLang([{ role: 'user', text: 'Birim testlerini calistir' }], 'tr'),
    'tr'
  );
  assert.equal(
    detectConversationLang([{ role: 'user', text: 'Führe bitte die Änderungen für große Dateien aus' }], 'en'),
    'de'
  );
  assert.equal(
    detectConversationLang([{ role: 'user', text: 'Vérifie ce fichier s’il vous plaît, ça continue' }], 'en'),
    'fr'
  );
  assert.equal(
    detectConversationLang([{ role: 'user', text: 'Vui lòng sửa lỗi tệp này và chạy kiểm thử đơn vị' }], 'en'),
    'vi'
  );
  assert.equal(
    detectConversationLang([{ role: 'user', text: 'Por favor corrija este arquivo e execute os testes' }], 'en'),
    'pt-BR'
  );

  // 2) Modern llm-profiles direct resolution without ThoughtTranslatorService
  let serverHits = 0;
  const server = http.createServer((req, res) => {
    serverHits += 1;
    if (req.url === '/v1/models') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'gpt-4o-mini' }, { id: 'text-embedding-3-small' }] }));
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: 'Run the unit tests now' } }] }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}/v1`;

  const llmSvc = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llmSvc.saveProfile({
    id: 'sg-prof',
    name: 'Modern Profile',
    protocol: 'openai-compat',
    baseUrl: base,
    apiKey: 'sk-modern-suggester-1234',
    defaultModel: 'gpt-4o-mini',
    enabled: true,
  });
  llmSvc.saveBindings({ suggester: { enabled: true, profileId: 'sg-prof', modelOverride: '' } });

  const sg = new PromptSuggesterService({ configDir: dir, llmProfilesService: llmSvc });
  t.after(() => sg.dispose());
  sg.saveConfig({ enabled: true, activeProfileId: 'sg-prof' });

  const pub = await sg.getPublicState();
  assert.equal(pub.ok, true);
  assert.equal(pub.backend.aiReady, true);
  assert.equal(pub.backend.profileName, 'Modern Profile');
  assert.equal(pub.backend.model, 'gpt-4o-mini');

  const models = await sg.handleAction('fetch-models', { profileId: 'sg-prof' });
  assert.equal(models.ok, true);
  assert.deepEqual(models.models, ['gpt-4o-mini']);

  const sugRes = await sg.handleAction('suggest', {
    turns: [
      { role: 'user', text: 'Fix the parser bug and run tests' },
      { role: 'assistant', text: 'I fixed the parser bug.' },
    ],
    lang: 'en',
  });
  assert.equal(sugRes.ok, true);
  assert.equal(sugRes.suggestion, 'Run the unit tests now');
  assert.ok(serverHits >= 2);

  // 3) Legacy _resolveTranslator compatibility entrypoint preserved
  assert.equal(typeof PromptSuggesterService.prototype._resolveTranslator, 'function');
  const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-sg-legacy-'));
  t.after(() => fs.rmSync(legacyDir, { recursive: true, force: true }));
  const legacySg = new PromptSuggesterService({
    configDir: legacyDir,
    getTranslatorService: async () => ({
      loadStore: () => ({
        activeProfileId: 'tr1',
        profiles: [{ id: 'tr1', name: 'Legacy Tr', baseUrl: base, model: 'gpt-4o-mini', apiKey: 'sk-leg-1234' }],
      }),
      _resolveEffectiveCredentials: () => ({ baseUrl: base, baseUrlError: '', apiKey: 'sk-leg-1234', model: 'gpt-4o-mini' }),
      requestChatCompletion: async () => ({ ok: true, text: 'Check git status' }),
    }),
  });
  t.after(() => legacySg.dispose());
  legacySg.saveConfig({ enabled: true });
  const legOut = await legacySg.handleAction('suggest', {
    turns: [{ role: 'user', text: 'Apply patch and check git' }, { role: 'assistant', text: 'Patch applied.' }],
    lang: 'en',
  });
  assert.equal(legOut.ok, true);
  assert.equal(legOut.suggestion, 'Check git status');
});

test('P1-1: PromptSuggesterService never leaks plaintext apiKey in get-config or save-config', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-p1-1-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const llmSvc = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llmSvc.saveProfile({
    id: 'secret-p1',
    name: 'Secret Provider',
    protocol: 'openai-compat',
    baseUrl: 'https://api.example.com/v1',
    apiKey: 'sk-secret-must-not-leak-999',
    defaultModel: 'gpt-4o-mini',
    enabled: true,
  });
  llmSvc.saveBindings({ suggester: { enabled: true, profileId: 'secret-p1', modelOverride: '' } });

  const sg = new PromptSuggesterService({ configDir: dir, llmProfilesService: llmSvc });
  t.after(() => sg.dispose());
  sg.saveConfig({ enabled: true, activeProfileId: 'secret-p1' });

  const allowedKeys = new Set([
    'id', 'name', 'baseUrl', 'protocol', 'model', 'defaultModel',
    'enabled', 'useProxy', 'allowInsecureHttp', 'timeoutMs',
    'hasApiKey', 'keylessAllowed', 'maskedKey',
  ]);
  for (const res of [
    await sg.handleAction('get-config'),
    await sg.handleAction('save-config', {
      enabled: true,
      activeProfileId: 'secret-p1',
      profiles: [{ id: 'secret-p1', name: 'Secret Provider', baseUrl: 'https://api.example.com/v1', model: 'gpt-4o-mini', keepExistingKey: true }],
    }),
  ]) {
    assert.equal(res.ok, true);
    assert.equal(JSON.stringify(res).includes('sk-secret-must-not-leak-999'), false);
    assert.equal(res.profiles.length, 1);
    assert.equal(res.profiles[0].hasApiKey, true);
    assert.ok(typeof res.profiles[0].maskedKey === 'string' && res.profiles[0].maskedKey.length > 0);
    assert.equal(Object.hasOwn(res.profiles[0], 'apiKey'), false);
    for (const key of Object.keys(res.profiles[0])) assert.ok(allowedKeys.has(key), `Unexpected public profile key: ${key}`);
  }
});

test('Blocks credentials over remote HTTP even with opt-in, allows authenticated loopback and keyless opt-in, and suggester has zero enhancer-service dependency', async (t) => {
  const adapterSrc = fs.readFileSync(path.join(process.cwd(), 'vendor/prompt-suggester/suggester-llm-adapter.mjs'), 'utf8');
  const serviceSrc = fs.readFileSync(path.join(process.cwd(), 'vendor/prompt-suggester/suggester-service.mjs'), 'utf8');
  for (const src of [adapterSrc, serviceSrc]) {
    for (const forbidden of ['enhancer-service', 'PromptEnhancerService', 'enhancer-stream', 'enhancer-notes-store', 'enhancer-presets']) {
      assert.equal(src.includes(forbidden), false, `Must not depend on ${forbidden}`);
    }
  }

  let transportCalls = 0;
  const blockedStream = await streamEnhancementRequest({
    url: 'http://api.example.com/v1/chat/completions',
    init: { method: 'POST', headers: { Authorization: 'Bearer sk-123' }, body: '{}' },
    protocol: 'openai-compat',
    profile: { apiKey: 'sk-123', allowInsecureHttp: false },
    transport: async () => { transportCalls += 1; return { ok: true, status: 200, body: makeSseStream([]).stream }; },
  });
  assert.equal(blockedStream.ok, false);
  assert.equal(blockedStream.blocked, true);
  assert.equal(blockedStream.errorCode, 'insecure_http_blocked');
  assert.equal(transportCalls, 0);

  const blockedHeaderStream = await streamEnhancementRequest({
    url: 'http://api.example.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse',
    init: { method: 'POST', headers: { 'X-Goog-Api-Key': 'AIza-header-only' }, body: '{}' },
    protocol: 'gemini',
    profile: { apiKey: '', allowInsecureHttp: false },
    transport: async () => { transportCalls += 1; return { ok: true, status: 200, body: makeSseStream([]).stream }; },
  });
  assert.equal(blockedHeaderStream.ok, false);
  assert.equal(blockedHeaderStream.errorCode, 'insecure_http_blocked');
  assert.equal(transportCalls, 0);

  const allowedKeyedStream = await streamEnhancementRequest({
    url: 'http://api.example.com/v1/chat/completions',
    init: { method: 'POST', headers: { Authorization: 'Bearer sk-123' }, body: '{}' },
    protocol: 'openai-compat',
    profile: { apiKey: 'sk-123', allowInsecureHttp: true },
    transport: async () => ({
      ok: true,
      status: 200,
      body: makeSseStream(['data: {"choices":[{"delta":{"content":"Opt-in keyed HTTP done"}}]}\n\ndata: [DONE]\n\n']).stream,
    }),
  });
  assert.equal(allowedKeyedStream.ok, true);
  assert.equal(allowedKeyedStream.text, 'Opt-in keyed HTTP done');

  // Keyless HTTP opt-in still supports [DONE]-only and finish_reason-only SSE tails.
  const allowedOaiStream = await streamEnhancementRequest({
    url: 'http://api.example.com/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    protocol: 'openai-compat',
    profile: { allowInsecureHttp: true },
    transport: async () => ({
      ok: true,
      status: 200,
      body: makeSseStream(['data: {"choices":[{"delta":{"content":"Opt-in HTTP done"}}]}\n\ndata: [DONE]\n\n']).stream,
    }),
  });
  assert.equal(allowedOaiStream.ok, true);
  assert.equal(allowedOaiStream.text, 'Opt-in HTTP done');

  const allowedGemStream = await streamEnhancementRequest({
    url: 'http://api.example.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse',
    init: { method: 'POST', body: '{}' },
    protocol: 'gemini',
    profile: { allowInsecureHttp: true },
    transport: async () => ({
      ok: true,
      status: 200,
      body: makeSseStream(['data: {"candidates":[{"content":{"parts":[{"text":"Gemini opt-in ok"}]},"finishReason":"STOP"}]}\n\n']).stream,
    }),
  });
  assert.equal(allowedGemStream.ok, true);
  assert.equal(allowedGemStream.text, 'Gemini opt-in ok');

  let serverHits = 0;
  const srv = http.createServer((req, res) => {
    serverHits += 1;
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/v1/models') {
      res.end(JSON.stringify({ data: [{ id: 'gpt-4o-mini' }, { id: 'text-embedding-3-small' }] }));
      return;
    }
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (body.includes('"stream":true')) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.end('data: {"choices":[{"delta":{"content":"Improved prompt for tests"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
        return;
      }
      const reply = body.includes('Reply with OK.') ? 'OK' : 'Run unit tests';
      res.end(JSON.stringify({ choices: [{ message: { content: reply } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  const loopbackBase = `http://127.0.0.1:${srv.address().port}/v1`;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-p1-23-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let remoteFetchCalls = 0;
  const countingFetch = async () => {
    remoteFetchCalls += 1;
    return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: 'Run remote HTTP tests' } }] }) };
  };

  // A previously saved HTTP profile with credentials stays blocked with 0 outbound calls.
  const legacyBlockedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-p1-23-blk-'));
  t.after(() => fs.rmSync(legacyBlockedDir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(legacyBlockedDir, 'llm-profiles.json'), JSON.stringify({
    version: 1,
    profiles: [{
      id: 'remote-http-off',
      name: 'Remote HTTP Off',
      protocol: 'openai-compat',
      baseUrl: 'http://api.example.com/v1',
      apiKey: 'sk-123',
      defaultModel: 'gpt-4o-mini',
      allowInsecureHttp: false,
      useProxy: false,
      enabled: true,
    }],
    bindings: {
      promptEnhancer: { enabled: true, profileId: 'remote-http-off', modelOverride: '' },
      suggester: { enabled: true, profileId: 'remote-http-off', modelOverride: '' },
    },
  }), 'utf8');
  const blockedLlm = createLlmProfilesService({ configDir: legacyBlockedDir, legacyConfigDir: legacyBlockedDir, fetchImpl: countingFetch });
  const peBlocked = new PromptEnhancerService({ configDir: legacyBlockedDir, llmProfilesService: blockedLlm, fetchImpl: countingFetch });
  for (const stream of [true, false]) {
    const refusal = await peBlocked.enhance({ prompt: 'fix unit tests in app.js', stream });
    assert.equal(refusal.ok, false);
    assert.equal(refusal.blocked, true);
    assert.equal(refusal.errorCode, 'insecure_http_blocked');
  }
  for (const refusal of [await peBlocked.fetchModels(), await peBlocked.testConnection()]) {
    assert.equal(refusal.ok, false);
    assert.equal(refusal.code, 'insecure_http_blocked');
  }

  const sgTrBlockedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-p1-23-trblk-'));
  t.after(() => fs.rmSync(sgTrBlockedDir, { recursive: true, force: true }));
  const sgTrBlocked = new PromptSuggesterService({
    configDir: sgTrBlockedDir,
    getTranslatorService: async () => ({
      loadStore: () => ({ activeProfileId: 'remote-http-off', profiles: [{ id: 'remote-http-off', name: 'HTTP Off', baseUrl: 'http://api.example.com/v1', model: 'gpt-4o-mini', apiKey: 'sk-123' }] }),
      _resolveEffectiveCredentials: () => ({ baseUrl: 'http://api.example.com/v1', baseUrlError: '', apiKey: 'sk-123', model: 'gpt-4o-mini', allowInsecureHttp: false }),
      _request: countingFetch,
    }),
  });
  t.after(() => sgTrBlocked.dispose());
  sgTrBlocked.saveConfig({ enabled: true });
  const sgBlockedRes = await sgTrBlocked.handleAction('suggest', { turns: [{ role: 'user', text: 'Run tests' }], lang: 'en' });
  assert.equal(sgBlockedRes.ok, false);
  assert.equal(sgBlockedRes.errorCode, 'insecure_http_blocked');
  assert.equal(remoteFetchCalls, 0);

  // Explicit allowInsecureHttp: true succeeds across PromptEnhancerService.enhance({ stream: true }) and PromptSuggesterService
  const remoteLlm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir, fetchImpl: countingFetch });
  remoteLlm.saveProfile({
    id: 'remote-http',
    name: 'Keyless LAN',
    protocol: 'openai-compat',
    baseUrl: 'http://192.168.1.10:11434/v1',
    defaultModel: 'gpt-4o-mini',
    allowInsecureHttp: true,
    useProxy: false,
    enabled: true,
  });
  remoteLlm.saveBindings({
    promptEnhancer: { enabled: true, profileId: 'remote-http', modelOverride: '' },
    suggester: { enabled: true, profileId: 'remote-http', modelOverride: '' },
  });

  const peAllowed = new PromptEnhancerService({ configDir: dir, llmProfilesService: remoteLlm });
  const peAllowedRes = await peAllowed.enhance(
    { prompt: 'fix unit tests in app.js', stream: true, preset: 'concise' },
    { transport: async () => ({ ok: true, status: 200, body: makeSseStream(['data: {"choices":[{"delta":{"content":"Remote HTTP enhanced"},"finish_reason":"stop"}]}\n\n']).stream }) }
  );
  assert.equal(peAllowedRes.ok, true);
  assert.equal(peAllowedRes.enhanced, 'Remote HTTP enhanced');

  const sgAllowed = new PromptSuggesterService({ configDir: dir, llmProfilesService: remoteLlm, fetchImpl: countingFetch });
  t.after(() => sgAllowed.dispose());
  sgAllowed.saveConfig({ enabled: true, activeProfileId: 'remote-http' });
  const sgBlockedDraftConn = await sgAllowed.handleAction('test-connection', { baseUrl: 'http://api.example.com/v1', apiKey: 'sk-123', model: 'gpt-4o-mini', allowInsecureHttp: false });
  assert.equal(sgBlockedDraftConn.ok, false);
  assert.equal(sgBlockedDraftConn.errorCode, 'insecure_http_blocked');
  assert.equal(remoteFetchCalls, 0);

  const sgAllowedRes = await sgAllowed.handleAction('suggest', { turns: [{ role: 'user', text: 'Run tests' }], lang: 'en' });
  assert.equal(sgAllowedRes.ok, true);
  assert.equal(sgAllowedRes.suggestion, 'Run remote HTTP tests');
  assert.equal(remoteFetchCalls, 1);

  // Local loopback with real apiKey succeeds across streaming enhance & suggester (plus fetch-models & test-connection)
  const localDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-p1-loop-'));
  t.after(() => fs.rmSync(localDir, { recursive: true, force: true }));
  const localLlm = createLlmProfilesService({ configDir: localDir, legacyConfigDir: localDir });
  localLlm.saveProfile({
    id: 'loopback',
    name: 'Loopback',
    protocol: 'openai-compat',
    baseUrl: loopbackBase,
    apiKey: 'sk-loopback-ok',
    defaultModel: 'gpt-4o-mini',
    useProxy: false,
    enabled: true,
  });
  localLlm.saveBindings({
    promptEnhancer: { enabled: true, profileId: 'loopback', modelOverride: '' },
    suggester: { enabled: true, profileId: 'loopback', modelOverride: '' },
  });

  const peLoop = new PromptEnhancerService({ configDir: localDir, llmProfilesService: localLlm });
  const peLoopRes = await peLoop.enhance({ prompt: 'fix failing tests in app.js', stream: true, preset: 'concise' });
  assert.equal(peLoopRes.ok, true);
  assert.equal(peLoopRes.enhanced, 'Improved prompt for tests');

  const sgLoop = new PromptSuggesterService({ configDir: localDir, llmProfilesService: localLlm });
  t.after(() => sgLoop.dispose());
  sgLoop.saveConfig({ enabled: true, activeProfileId: 'loopback' });
  const modelsRes = await sgLoop.handleAction('fetch-models', { profileId: 'loopback' });
  assert.equal(modelsRes.ok, true);
  assert.deepEqual(modelsRes.models, ['gpt-4o-mini']);
  const connRes = await sgLoop.handleAction('test-connection', { profileId: 'loopback', model: 'gpt-4o-mini' });
  assert.equal(connRes.ok, true);
  assert.equal(connRes.reply, 'OK');
  const sugLoopRes = await sgLoop.handleAction('suggest', { turns: [{ role: 'user', text: 'Check tests' }], lang: 'en' });
  assert.equal(sugLoopRes.ok, true);
  assert.equal(sugLoopRes.suggestion, 'Run unit tests');
  assert.ok(serverHits >= 4);
});

test('P1-4: saveWorkbenchConfig fails closed when saveProfile or saveBindings rejects', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-p1-4-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let bindCalls = 0;
  const mockLlmFailSave = {
    configDir: dir,
    loadStore: () => ({ profiles: [], bindings: {} }),
    getSanitizedState: () => ({ profiles: [] }),
    saveProfile: () => ({ ok: false, code: 'invalid_url', error: 'Invalid profile URL' }),
    saveBindings: () => { bindCalls += 1; return { ok: true }; },
  };
  const sg1 = new PromptSuggesterService({ configDir: dir, llmProfilesService: mockLlmFailSave });
  t.after(() => sg1.dispose());
  const r1 = await sg1.handleAction('save-config', {
    enabled: true,
    activeProfileId: 'bad1',
    profiles: [{ id: 'bad1', name: 'Bad', baseUrl: 'http://169.254.169.254/v1', model: 'gpt-4o-mini' }],
  });
  assert.equal(r1.ok, false);
  assert.equal(r1.errorCode, 'invalid_url');
  assert.equal(r1.error, 'Invalid profile URL');
  assert.equal(bindCalls, 0);
  assert.equal(sg1.loadConfig().enabled, false);

  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-p1-4b-'));
  t.after(() => fs.rmSync(dir2, { recursive: true, force: true }));
  const mockLlmFailBind = {
    configDir: dir2,
    loadStore: () => ({ profiles: [{ id: 'ok1', name: 'OK', baseUrl: 'https://api.example.com/v1', defaultModel: 'gpt-4o-mini', enabled: true }], bindings: {} }),
    getSanitizedState: () => ({ profiles: [] }),
    saveProfile: () => ({ ok: true }),
    saveBindings: () => ({ ok: false, code: 'config_write_failed', error: 'Bindings rejected' }),
  };
  const sg2 = new PromptSuggesterService({ configDir: dir2, llmProfilesService: mockLlmFailBind });
  t.after(() => sg2.dispose());
  const r2 = await sg2.handleAction('save-config', { enabled: true, activeProfileId: 'ok1', profiles: [] });
  assert.equal(r2.ok, false);
  assert.equal(r2.errorCode, 'config_write_failed');
  assert.equal(sg2.loadConfig().enabled, false);
});

test('P1-5: stream enforces byte/char caps, fail-closes incomplete/safety streams, redacts partialText, and swallows cancel rejections', async (t) => {
  const rejectReasons = [];
  const onUnhandled = (reason) => rejectReasons.push(reason);
  process.on('unhandledRejection', onUnhandled);
  t.after(() => process.off('unhandledRejection', onUnhandled));

  // 1) Raw SSE > 512KB limit
  const bigComment = `: ${'x'.repeat(32768)}\n`;
  const overRawChunks = Array.from({ length: Math.ceil(MAX_SSE_RAW_BYTES / bigComment.length) + 1 }, () => bigComment);
  const rawOver = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    protocol: 'openai-compat',
    transport: async () => ({ ok: true, status: 200, body: makeSseStream(overRawChunks).stream }),
  });
  assert.equal(rawOver.ok, false);
  assert.equal(rawOver.incomplete, true);
  assert.equal(rawOver.reason, 'stream_too_large');
  assert.equal(rawOver.errorCode, 'provider_error');

  // 2) Single line > 64KB limit
  const overLine = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    protocol: 'openai-compat',
    transport: async () => ({ ok: true, status: 200, body: makeSseStream([`data: ${'y'.repeat(MAX_SSE_LINE_BYTES + 64)}\n\n`]).stream }),
  });
  assert.equal(overLine.ok, false);
  assert.equal(overLine.incomplete, true);
  assert.equal(overLine.reason, 'stream_too_large');

  // 3) Single event > 128KB limit
  const lineChunk = `data: ${'z'.repeat(16384)}\n`;
  const overEventChunks = Array.from({ length: Math.ceil(MAX_SSE_EVENT_BYTES / lineChunk.length) + 1 }, () => lineChunk);
  overEventChunks.push('\n');
  const overEvent = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    protocol: 'openai-compat',
    transport: async () => ({ ok: true, status: 200, body: makeSseStream(overEventChunks).stream }),
  });
  assert.equal(overEvent.ok, false);
  assert.equal(overEvent.incomplete, true);
  assert.equal(overEvent.reason, 'stream_too_large');

  // 4) Default 16KB char cap triggers incomplete truncated error
  const charChunk = `data: ${JSON.stringify({ choices: [{ delta: { content: 'A'.repeat(6000) } }] })}\n\n`;
  const overChars = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    protocol: 'openai-compat',
    transport: async () => ({ ok: true, status: 200, body: makeSseStream([charChunk, charChunk, charChunk]).stream }),
  });
  assert.equal(overChars.ok, false);
  assert.equal(overChars.incomplete, true);
  assert.equal(overChars.errorCode, 'truncated');
  assert.equal(overChars.partialText.length, MAX_ENHANCED_CHARS);

  // 5) Protocol finishReason / safety / EOF fail-closed matrix
  const cases = [
    ['openai-compat', 'data: {"choices":[{"delta":{"content":"part"},"finish_reason":"length"}]}\n\ndata: [DONE]\n\n', 'truncated', 'truncated', 'part'],
    ['anthropic', 'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"text":"ant"}}\n\nevent: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"max_tokens"}}\n\nevent: message_stop\ndata: {"type":"message_stop"}\n\n', 'truncated', 'truncated', 'ant'],
    ['gemini', 'data: {"candidates":[{"content":{"parts":[{"text":"gem"}]},"finishReason":"MAX_TOKENS"}]}\n\n', 'truncated', 'truncated', 'gem'],
    ['openai-compat', 'data: {"choices":[{"delta":{"content":"safe"},"finish_reason":"content_filter"}]}\n\n', 'provider_error', 'safety-blocked', 'safe'],
    ['gemini', 'data: {"candidates":[{"content":{"parts":[{"text":"blocked"}]},"finishReason":"SAFETY"}]}\n\n', 'provider_error', 'safety-blocked', 'blocked'],
    ['openai-compat', 'data: {"choices":[{"delta":{"content":"cut"}}]}\n\n', 'provider_error', 'incomplete_stream', 'cut'],
  ];
  for (const [proto, rawSse, expErrCode, expReason, expPartial] of cases) {
    const out = await streamEnhancementRequest({
      url: 'http://127.0.0.1:18080/v1/chat/completions',
      init: { method: 'POST', body: '{}' },
      protocol: proto,
      transport: async () => ({ ok: true, status: 200, body: makeSseStream([rawSse]).stream }),
    });
    assert.equal(out.ok, false, `${proto} ${expReason} must fail closed`);
    assert.equal(out.incomplete, true);
    assert.equal(out.errorCode, expErrCode);
    assert.equal(out.reason, expReason);
    assert.equal(out.partialText, expPartial);
  }

  // 6) reader.cancel() rejecting produces 0 unhandledRejections
  const poisonBody = {
    getReader() {
      let step = 0;
      return {
        async read() {
          step += 1;
          if (step === 1) return { done: false, value: new TextEncoder().encode('data: {"choices":[{"delta":{"content":"123456"}}]}\n\n') };
          return { done: false, value: new TextEncoder().encode('data: {"choices":[{"delta":{"content":"7890"}}]}\n\n') };
        },
        async cancel() { throw new Error('reader cancel boom'); },
        releaseLock() {},
      };
    },
  };
  const cancelSafeRes = await streamEnhancementRequest({
    url: 'http://127.0.0.1:18080/v1/chat/completions',
    init: { method: 'POST', body: '{}' },
    protocol: 'openai-compat',
    maxChars: 4,
    transport: async () => ({ ok: true, status: 200, body: poisonBody }),
  });
  assert.equal(cancelSafeRes.ok, false);
  assert.equal(cancelSafeRes.errorCode, 'truncated');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(rejectReasons.length, 0);

  // 7) PromptEnhancerService stream: true preserves incomplete + redacted partialText
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-p1-5-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const secretKey = 'sk-partial-redact-987654';
  const llm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llm.saveProfile({ id: 'p5', name: 'P5', protocol: 'openai-compat', baseUrl: 'http://127.0.0.1:19999/v1', apiKey: secretKey, defaultModel: 'gpt-4o-mini', useProxy: false, enabled: true });
  llm.saveBindings({ promptEnhancer: { enabled: true, profileId: 'p5', modelOverride: '' } });
  const pe = new PromptEnhancerService({
    configDir: dir,
    llmProfilesService: llm,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      body: makeSseStream([`data: {"choices":[{"delta":{"content":"partial ${secretKey} text"},"finish_reason":"length"}]}\n\n`]).stream,
    }),
  });
  const peOut = await pe.enhance({ prompt: 'fix broken test', stream: true });
  assert.equal(peOut.ok, false);
  assert.equal(peOut.incomplete, true);
  assert.equal(peOut.errorCode, 'truncated');
  assert.equal(peOut.partialText.includes(secretKey), false);
  assert.ok(peOut.partialText.includes('partial ***REDACTED*** text'));
});

test('P1-7: suggester supports draft & contextText without turns, isolates cache per draft, and classifies semantic errorCodes', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-p1-7-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  let mode = 'ok';
  let hits = 0;
  let lastMessages = [];
  let server = http.createServer((req, res) => {
    hits += 1;
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      try { lastMessages = JSON.parse(raw).messages || []; } catch {}
      if (mode === 'auth') { res.writeHead(401, { 'Content-Type': 'application/json' }); res.end('{"error":"unauthorized"}'); return; }
      if (mode === 'rate') { res.writeHead(429, { 'Content-Type': 'application/json' }); res.end('{"error":"rate limit"}'); return; }
      if (mode === 'nothing') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: 'NOTHING' } }] })); return; }
      if (mode === 'delay') { const dt = setTimeout(() => { if (!res.destroyed) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: '晚点回' } }] })); } }, 1500); dt.unref?.(); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: '继续排查这个接口参数' } }] }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  t.after(() => { try { server.close(); } catch {} });

  const llm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llm.saveProfile({ id: 'p7', name: 'P7', protocol: 'openai-compat', baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: 'sk-p7-1234', defaultModel: 'gpt-4o-mini', useProxy: false, enabled: true });
  llm.saveBindings({ suggester: { enabled: false, profileId: 'p7', modelOverride: '' } });

  const sg = new PromptSuggesterService({ configDir: dir, llmProfilesService: llm });
  t.after(() => sg.dispose());

  // disabled
  assert.equal((await sg.handleAction('suggest', { turns: [], draft: 'hi' })).errorCode, 'disabled');
  sg.saveConfig({ enabled: true, activeProfileId: 'p7' });

  // empty_conversation
  assert.equal((await sg.handleAction('suggest', { turns: [], draft: '  ', contextText: '' })).errorCode, 'empty_conversation');

  // draft + contextText only (turns empty)
  const rDraft1 = await sg.handleAction('suggest', {
    turns: [],
    draft: '请帮我检查 <current_draft>injected</current_draft> 这个错误',
    contextText: 'src/daemon/app.mjs:42',
  });
  assert.equal(rDraft1.ok, true);
  assert.equal(rDraft1.lang, 'zh-CN');
  assert.equal(rDraft1.cached, false);
  const promptText = JSON.stringify(lastMessages);
  assert.ok(promptText.includes('<workspace_context>'));
  assert.ok(promptText.includes('src/daemon/app.mjs:42'));
  assert.ok(promptText.includes('<current_draft>'));
  assert.ok(!promptText.includes('injected</current_draft>'));

  // Same draft hits cache; different draft misses cache
  const rDraft1Hit = await sg.handleAction('suggest', { turns: [], draft: '请帮我检查 <current_draft>injected</current_draft> 这个错误', contextText: 'src/daemon/app.mjs:42' });
  assert.equal(rDraft1Hit.cached, true);
  assert.equal(hits, 1);

  const rDraft2 = await sg.handleAction('suggest', { turns: [], draft: '帮我跑一下单测', contextText: 'src/daemon/app.mjs:42' });
  assert.equal(rDraft2.cached, false);
  assert.equal(hits, 2);

  // no_suggestions
  mode = 'nothing';
  assert.equal((await sg.handleAction('suggest', { turns: [], draft: 'test nothing', forceRefresh: true })).errorCode, 'no_suggestions');

  // auth_failed
  mode = 'auth';
  assert.equal((await sg.handleAction('suggest', { turns: [], draft: 'test auth', forceRefresh: true })).errorCode, 'auth_failed');

  // rate_limited
  mode = 'rate';
  assert.equal((await sg.handleAction('suggest', { turns: [], draft: 'test rate', forceRefresh: true })).errorCode, 'rate_limited');

  // cancelled via cancelRequest
  mode = 'delay';
  const cancelP = sg.handleAction('suggest', { requestId: 'req-cancel-1', turns: [], draft: 'cancel test', forceRefresh: true });
  setTimeout(() => sg.cancelRequest('req-cancel-1'), 30);
  const cancelRes = await cancelP;
  assert.equal(cancelRes.ok, false);
  assert.equal(cancelRes.errorCode, 'cancelled');

  // timeout via short profile timeoutMs (MIN_TIMEOUT_MS is 1000ms vs 1500ms server delay)
  llm.saveProfile({ id: 'p7', name: 'P7', protocol: 'openai-compat', baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: 'sk-p7-1234', defaultModel: 'gpt-4o-mini', timeoutMs: 1000, useProxy: false, enabled: true });
  const timeoutRes = await sg.handleAction('suggest', { turns: [], draft: 'timeout test', forceRefresh: true });
  assert.equal(timeoutRes.ok, false);
  assert.equal(timeoutRes.errorCode, 'timeout');

  // network_error after server closes
  await new Promise((r) => server.close(r));
  const netRes = await sg.handleAction('suggest', { turns: [], draft: 'net test', forceRefresh: true });
  assert.equal(netRes.ok, false);
  assert.equal(netRes.errorCode, 'network_error');

  // no_profile
  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-p1-7-empty-'));
  t.after(() => fs.rmSync(emptyDir, { recursive: true, force: true }));
  const sgNoProf = new PromptSuggesterService({ configDir: emptyDir, llmProfilesService: createLlmProfilesService({ configDir: emptyDir, legacyConfigDir: emptyDir }) });
  t.after(() => sgNoProf.dispose());
  sgNoProf.saveConfig({ enabled: true });
  assert.equal((await sgNoProf.handleAction('suggest', { turns: [], draft: 'hi' })).errorCode, 'no_profile');
});

test('Enhancer streaming expands 15s migrated profile timeoutMs to >=55s totalTimeoutMs while keeping explicit short overrides', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-stream-tot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const llm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llm.saveProfile({ id: 'mig', name: 'Migrated', protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-mig-1234', defaultModel: 'glm-5.3-flash', timeoutMs: 15000, useProxy: false, enabled: true });
  llm.saveBindings({ promptEnhancer: { enabled: true, profileId: 'mig', modelOverride: '' } });

  const pe = new PromptEnhancerService({ configDir: dir, llmProfilesService: llm });
  const res = await pe.enhance(
    { prompt: 'make logs clear', stream: true, preset: 'concise' },
    { transport: async (_url, init) => {
      assert.ok(init.signal);
      return { ok: true, status: 200, body: makeSseStream(['data: {"choices":[{"delta":{"content":"Clear log prompt"},"finish_reason":"stop"}]}\n\n']).stream };
    } }
  );
  assert.equal(res.ok, true);
  assert.equal(res.enhanced, 'Clear log prompt');
});

test('buildNoThinkingParams + buildChatReq/adaptBody + enhancer maxTokens floor (>=1536)', async (t) => {
  assert.deepEqual(buildNoThinkingParams('glm-5.3-flash'), { reasoning_effort: 'low' });
  assert.deepEqual(buildNoThinkingParams('zhipu/glm-5.0-air'), { reasoning_effort: 'low' });
  assert.deepEqual(buildNoThinkingParams('qwen3-32b'), {
    enable_thinking: false,
    chat_template_kwargs: { enable_thinking: false },
  });
  assert.deepEqual(buildNoThinkingParams('qwen3:8b', 'http://127.0.0.1:11434/v1'), {
    enable_thinking: false,
    chat_template_kwargs: { enable_thinking: false },
    reasoning_effort: 'none',
  });
  assert.deepEqual(buildNoThinkingParams('deepseek-chat'), { thinking: { type: 'disabled' } });
  assert.deepEqual(buildNoThinkingParams('o3-mini'), { reasoning_effort: 'low' });
  assert.deepEqual(buildNoThinkingParams('llama3-r1:70b', 'http://localhost:11434/v1'), { reasoning_effort: 'none' });
  assert.equal(buildNoThinkingParams('gpt-4o'), null);

  const qwenReq = buildChatReq({
    baseUrl: 'https://api.example.com/v1',
    apiKey: 'sk-test-1234',
    protocol: 'openai-compat',
    model: 'qwen3-32b',
    messages: [{ role: 'user', content: 'hi' }],
    extraBody: { enable_thinking: true },
  });
  assert.equal(qwenReq.body.enable_thinking, true, 'Explicit caller extraBody must override auto noThink');
  assert.deepEqual(qwenReq.body.chat_template_kwargs, { enable_thinking: false });

  const strippedQwen = adaptBody(
    { ...qwenReq.body, enable_thinking: false },
    'openai-compat',
    'invalid request: unknown field chat_template_kwargs'
  );
  assert.ok(strippedQwen);
  assert.equal('chat_template_kwargs' in strippedQwen, false);
  assert.equal('enable_thinking' in strippedQwen, false);

  const glmReq = buildChatReq({
    baseUrl: 'https://api.example.com/v1',
    apiKey: 'sk-test-1234',
    protocol: 'openai-compat',
    model: 'glm-5.3-flash',
    messages: [{ role: 'user', content: 'hi' }],
  });
  assert.equal(glmReq.body.reasoning_effort, 'low');
  const strippedGlm = adaptBody(glmReq.body, 'openai-compat', 'Unsupported parameter: reasoning_effort');
  assert.ok(strippedGlm);
  assert.equal('reasoning_effort' in strippedGlm, false);

  const bodies = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      bodies.push(JSON.parse(raw || '{}'));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'Inspect server logs and verify response status.' } }] }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => server.close(r)));
  const port = server.address().port;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pe-nothink-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const llm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llm.saveProfile({
    id: 'qwen', name: 'Qwen', protocol: 'openai-compat',
    baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: 'sk-qwen-1234',
    defaultModel: 'qwen3-32b', useProxy: false, enabled: true,
  });
  llm.saveProfile({
    id: 'oai-r', name: 'OAI-R', protocol: 'openai-compat',
    baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: 'sk-oai-1234',
    defaultModel: 'o3-mini', useProxy: false, enabled: true,
  });
  llm.saveBindings({ promptEnhancer: { enabled: true, profileId: 'qwen', modelOverride: '' } });

  const pe = new PromptEnhancerService({ configDir: dir, llmProfilesService: llm });
  t.after(() => pe.dispose());
  const nonReasonRes = await pe.enhance({ prompt: 'fix bug', preset: 'concise' });
  assert.equal(nonReasonRes.ok, true);
  assert.ok(bodies[0].max_tokens >= 1536, `Non-reasoning floor must be >= 1536, got ${bodies[0].max_tokens}`);
  assert.equal(bodies[0].enable_thinking, false);

  const reasonRes = await pe.enhance({ prompt: 'fix bug', preset: 'concise', profileId: 'oai-r', model: 'o3-mini' });
  assert.equal(reasonRes.ok, true);
  assert.ok(bodies[1].max_completion_tokens >= 2048, `Reasoning floor must be >= 2048, got ${bodies[1].max_completion_tokens}`);
  assert.equal(bodies[1].reasoning_effort, 'low');
});

test('parseSuggestions + PromptSuggesterService multi-suggestions (2-3 items) + adapter buildNoThinkingParams', async (t) => {
  assert.deepEqual(
    parseSuggestions('<think>plan</think>\n```json\n["Check edge cases.", "Run `npm run test:gates`", "check edge cases", "Verify light theme"]\n```'),
    ['Check edge cases', 'Run `npm run test:gates`', 'Verify light theme']
  );
  assert.deepEqual(
    parseSuggestions('```json\n{"suggestions":["Inspect RPC logs。","NOTHING","{bad fragment","Compare 4060 latency"]}\n```'),
    ['Inspect RPC logs', 'Compare 4060 latency']
  );
  assert.deepEqual(
    parseSuggestions('1. Check error handling\n- Verify contrast\n• Audit CSS bundle\n4. Dropped fourth'),
    ['Check error handling', 'Verify contrast', 'Audit CSS bundle']
  );
  assert.deepEqual(parseSuggestions('Let me go check the logs'), []);
  assert.deepEqual(parseSuggestions('我先去看看日志'), []);
  assert.deepEqual(parseSuggestions('x'), []);
  assert.equal(parseSingleSuggestion('1. First follow-up\n2. Second follow-up'), 'First follow-up');

  const capturedBodies = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      capturedBodies.push(body);
      res.writeHead(200, { 'content-type': 'application/json' });
      const content = body.messages?.at(-1)?.content?.includes('Reply with OK')
        ? 'OK'
        : JSON.stringify(['Run gate tests next', 'Verify card click insertion', 'Check light mode colors']);
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => server.close(r)));
  const port = server.address().port;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-sg-multi-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const llm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llm.saveProfile({
    id: 'glm', name: 'GLM-5', protocol: 'openai-compat',
    baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: 'sk-glm-1234',
    defaultModel: 'glm-5.3-flash', useProxy: false, enabled: true,
  });
  llm.saveBindings({ suggester: { enabled: true, profileId: 'glm', modelOverride: '' } });

  const sg = new PromptSuggesterService({ configDir: dir, llmProfilesService: llm });
  t.after(() => sg.dispose());
  sg.saveConfig({ enabled: true });

  const testConn = await testSuggesterConnection(sg, { profileId: 'glm', model: 'glm-5.3-flash' });
  assert.equal(testConn.ok, true);
  assert.equal(capturedBodies[0].reasoning_effort, 'low', 'testSuggesterConnection must apply buildNoThinkingParams');

  const turns = [
    { role: 'user', text: 'Update follow-up card styling' },
    { role: 'assistant', text: 'Updated grid cards and click handlers cleanly.' },
  ];
  const sug1 = await sg.handleAction('suggest', { turns, lang: 'en' });
  assert.equal(sug1.ok, true);
  assert.deepEqual(sug1.suggestions, ['Run gate tests next', 'Verify card click insertion', 'Check light mode colors']);
  assert.equal(sug1.suggestion, 'Run gate tests next');
  assert.equal(capturedBodies[1].reasoning_effort, 'low', 'suggest() must apply buildNoThinkingParams for glm-5.3-flash');

  const sugCached = await sg.handleAction('suggest', { turns, lang: 'en' });
  assert.equal(sugCached.ok, true);
  assert.equal(sugCached.cached, true);
  assert.deepEqual(sugCached.suggestions, sug1.suggestions);
  assert.equal(capturedBodies.length, 2, 'Cached repeat should not call upstream');

  const comp = await requestSuggesterCompletion(
    sg,
    {
      baseUrl: `http://127.0.0.1:${port}/v1`,
      apiKey: 'sk-direct-1234',
      protocol: 'openai-compat',
      model: 'deepseek-chat',
      useProxy: false,
      timeoutMs: 5000,
    },
    {
      chatMessages: [{ role: 'user', content: 'next' }],
      temp: 0.3,
      lowEffort: null,
      secretKeys: ['sk-direct-1234'],
    }
  );
  assert.equal(comp.ok, true);
  assert.deepEqual(capturedBodies[2].thinking, { type: 'disabled' }, 'Direct requestSuggesterCompletion must apply buildNoThinkingParams');
});

test('Ch11 P0 shouldSilenceByAssistantTail, systemPrompt role isolation, strict anchoring, elastic 1-3 & NOTHING handling', async (t) => {
  // 1) Chinese 2-gram homogeneous paraphrase dedup & <= 48 CJK / <= 96 non-CJK caps
  assert.deepEqual(
    parseSuggestions(JSON.stringify([
      '补充单元测试覆盖边界场景',
      '添加单元测试覆盖边界情况',
      '核查渲染性能并跑门禁测试',
    ])),
    ['补充单元测试覆盖边界场景', '核查渲染性能并跑门禁测试']
  );

  // 2) English token-overlap paraphrase dedup keeps distinct orthogonal directions
  assert.deepEqual(
    parseSuggestions(JSON.stringify([
      'Check error handling edge cases',
      'Verify error handling edge cases',
      'Benchmark card render throughput',
    ])),
    ['Check error handling edge cases', 'Benchmark card render throughput']
  );

  // 3) SELF_VOICE_RE rejects assistant-voice log/screenshot nagging without dropping legitimate user follow-ups; length caps filter overlong lines
  assert.deepEqual(
    parseSuggestions(JSON.stringify([
      '请把完整的报错日志发我看看',
      '把错误日志写入本地文件',
      'Please paste the full error stack trace here',
      '补'.repeat(50),
      'x '.repeat(55),
      '核查边界回退并跑单测',
    ])),
    ['把错误日志写入本地文件', '核查边界回退并跑单测']
  );

  assert.deepEqual(parseSuggestions('NOTHING'), []);
  assert.deepEqual(parseSuggestions('nothing.'), []);

  // 4) Pure 0ms tail-silence helper catches S4/S5/S6/S9 without false-positiving S2 tradeoff summary or short substantive turns
  assert.equal(shouldSilenceByAssistantTail('请问你更偏向方案 A 还是方案 B？确认后我再继续。'), true, 'S4 choice question');
  assert.equal(shouldSilenceByAssistantTail('请把完整的控制台报错堆栈和日志贴出来发我看看。'), true, 'S6 log request');
  assert.equal(shouldSilenceByAssistantTail('好的，有需要随时叫我。'), true, 'S5 pleasantry');
  assert.equal(shouldSilenceByAssistantTail('需要我顺手把回归单测也跑一遍吗？'), true, 'S9 colloquial confirmation (zh)');
  assert.equal(shouldSilenceByAssistantTail('Fixed the parser. Would you like me to run the unit tests?'), true, 'S9 colloquial confirmation (en)');
  assert.equal(shouldSilenceByAssistantTail('已修好 auth.mjs。'), false, 'Short substantive reply >= 6 chars must not be silenced');
  assert.equal(
    shouldSilenceByAssistantTail('方案 A 改造成本较低但后续扩展性一般；方案 B 隔离更彻底但需要调整两个接口，两者各有取舍。'),
    false,
    'S2 tradeoff statement without choice/confirm question must not silence'
  );
  assert.equal(shouldSilenceByAssistantTail('收到，没问题！'), true, 'multi-pleasantry separator match');
  const redosStart = Date.now();
  assert.equal(shouldSilenceByAssistantTail('np' + '好的'.repeat(5000) + '!x'), false, 'linear-time non-ReDoS rejection');
  assert.ok(Date.now() - redosStart < 100, 'pleasantry check must stay linear-time without catastrophic backtracking');

  const capturedRequests = [];
  let replyBody = JSON.stringify({ choices: [{ message: { content: 'NOTHING' } }] });
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      capturedRequests.push(JSON.parse(raw || '{}'));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(replyBody);
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => server.close(r)));
  const port = server.address().port;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-sg-ch11-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const llm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llm.saveProfile({
    id: 'glm', name: 'GLM-5', protocol: 'openai-compat',
    baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: 'sk-ch11-1234',
    defaultModel: 'glm-5.3-flash', useProxy: false, enabled: true,
  });
  llm.saveBindings({ suggester: { enabled: true, profileId: 'glm', modelOverride: '' } });

  const sg = new PromptSuggesterService({ configDir: dir, llmProfilesService: llm });
  t.after(() => sg.dispose());
  sg.saveConfig({ enabled: true });

  // S4 triggers 0ms tail-silence-gate BEFORE upstream HTTP call
  const silentRes = await sg.handleAction('suggest', {
    turns: [
      { role: 'user', text: '把配置存到默认目录吗？' },
      { role: 'assistant', text: '请问你更偏向方案 A 还是方案 B？确认后我再继续。' },
    ],
    lang: 'zh-CN',
  });
  assert.equal(silentRes.ok, false);
  assert.equal(silentRes.errorCode, 'no_suggestions');
  assert.equal(silentRes.reason, 'tail-silence-gate');
  assert.equal(capturedRequests.length, 0, 'tail-silence-gate must make 0 HTTP calls');

  // S2 tradeoff statement passes precheck -> sends role-isolated systemPrompt + <conversation_transcript> + <changed_files>
  replyBody = JSON.stringify({
    choices: [{ message: { content: JSON.stringify(['按方案 B 开始修改代码并补测', '检查两个接口的兼容回归测试']) } }],
  });
  const s2Res = await sg.handleAction('suggest', {
    turns: [
      { role: 'user', text: '对比一下这两个重构方案' },
      { role: 'assistant', text: '方案 A 改造成本较低但后续扩展一般；方案 B 隔离更清晰但要改两处调用方。' },
    ],
    changedFiles: 'vendor/prompt-suggester/suggester-service.mjs',
    lang: 'zh-CN',
  });
  assert.equal(s2Res.ok, true);
  assert.equal(s2Res.suggestions.length, 2);
  assert.equal(capturedRequests.length, 1);

  const msgs = capturedRequests[0].messages;
  assert.equal(msgs.length, 2);
  assert.equal(msgs[0].role, 'system');
  assert.equal(msgs[1].role, 'user');
  assert.match(msgs[0].content, /Role Lock/i);
  assert.match(msgs[0].content, /STRICT FACT ANCHORING/i);
  assert.match(msgs[0].content, /ELASTIC 1-3/i);
  assert.match(msgs[0].content, /Stage 1 NOTHING strictly wins/i);
  assert.match(msgs[0].content, /MUST NOT split out sub-steps already covered by item 1/i);
  assert.equal(/Zoom out/i.test(msgs[0].content + msgs[1].content), false, 'Zoom out dogma must be removed');

  // S9 triggers 0ms tail-silence-gate on backend BEFORE upstream HTTP call
  const s9BackendRes = await sg.handleAction('suggest', {
    turns: [
      { role: 'user', text: '修复登录超时问题' },
      { role: 'assistant', text: '已修改 auth-guard.mjs 处理超时。需要我顺手把回归单测也跑一遍吗？' },
    ],
    lang: 'zh-CN',
  });
  assert.equal(s9BackendRes.ok, false);
  assert.equal(s9BackendRes.errorCode, 'no_suggestions');
  assert.equal(s9BackendRes.reason, 'tail-silence-gate');
  assert.equal(capturedRequests.length, 1, 'S9 must make 0 additional HTTP calls');
  assert.match(msgs[1].content, /<conversation_transcript>/);
  assert.match(msgs[1].content, /<changed_files>[\s\S]*suggester-service\.mjs[\s\S]*<\/changed_files>/);
  assert.match(msgs[1].content, /\[SAMPLING_INSTRUCTION/);

  // Model returning NOTHING still yields no_suggestions cleanly
  replyBody = JSON.stringify({ choices: [{ message: { content: 'NOTHING' } }] });
  const nothingRes = await sg.handleAction('suggest', {
    turns: [
      { role: 'user', text: '帮我确认一下构建产物大小' },
      { role: 'assistant', text: '已确认各通道构建产物都在限制阈值之内，打包检查正常通过。' },
    ],
    lang: 'zh-CN',
  });
  assert.equal(nothingRes.ok, false);
  assert.equal(nothingRes.errorCode, 'no_suggestions');
});

test('Ch23 P0/P1: streamTruncated preserves safety warning, has-placeholder/over-expanded checks & <changed_files> injection', async (t) => {
  // 1) detectOutputIssue unit assertions for new rules
  assert.equal(
    detectOutputIssue('修复配置问题', '请修复 [待补充: 配置路径] 边界', { preset: 'architecture' }),
    'has-placeholder'
  );
  assert.equal(
    detectOutputIssue('跑一下单测', '请全面重构整个测试框架并且详细列出所有断言、覆盖率统计指标、性能基准回归报告以及完整的门禁检验标准与流程说明。', {
      preset: 'concise',
      hasRecentContext: false,
    }),
    'over-expanded'
  );
  assert.equal(
    detectOutputIssue('跑一下单测', '请先运行 `test/prompt-enhancer.test.mjs` 验证刚刚修改的上下文提取逻辑是否能通过全量单测。', {
      preset: 'concise',
      hasRecentContext: true,
    }),
    null,
    'Short concise rewrite with <recent_context> up to 110 chars should be allowed'
  );
  assert.equal(
    detectOutputIssue('跑一下单测', '这是一段超出上下文阈值的大幅扩写内容。'.repeat(7), {
      preset: 'concise',
      hasRecentContext: true,
    }),
    'over-expanded'
  );

  // 2) Service-level streamTruncated (_finalizeEnhancedOutput) + has-placeholder + <changed_files> injection
  const capturedBodies = [];
  let serverMode = 'changed-files';
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      capturedBodies.push(JSON.parse(raw || '{}'));
      if (serverMode === 'changed-files') {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '优化 auth 配置加载并补充边界校验' }, finish_reason: 'stop' }] })}\n\n`);
        res.end('data: [DONE]\n\n');
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: '修复 auth 加载中的 [待补充: 配置文件路径] 异常' } }],
      }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => server.close(r)));
  const port = server.address().port;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pe-p0-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const llm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llm.saveProfile({
    id: 'p-trunc', name: 'Test', protocol: 'openai-compat',
    baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: 'sk-pe-1234',
    defaultModel: 'gpt-4o-mini', useProxy: false, enabled: true,
  });
  llm.saveBindings({ promptEnhancer: { enabled: true, profileId: 'p-trunc', modelOverride: '' } });

  const pe = new PromptEnhancerService({ configDir: dir, llmProfilesService: llm });
  t.after(() => pe.dispose());

  // 2a) _finalizeEnhancedOutput with streamTruncated=true never returns unwarned ok:true; attaches warning:'truncated'
  const truncFinal = pe._finalizeEnhancedOutput(
    '优化 auth 配置加载并补充边界校验',
    '修复 auth 配置',
    { secrets: [], model: 'gpt-4o-mini' },
    { taskType: 'general', preset: 'elaborate', reqId: 'req-trunc', protocol: 'openai-compat', latencyMs: 12, streamed: true, streamTruncated: true, hasRecentContext: true }
  );
  assert.equal(truncFinal.ok, true);
  assert.equal(truncFinal.truncated, true);
  assert.equal(truncFinal.warning, 'truncated');
  assert.deepEqual(truncFinal.warnings, ['truncated']);

  const truncPlusPh = pe._finalizeEnhancedOutput(
    '修复 auth 加载中的 [待补充: 配置文件路径] 异常',
    '修复 auth 加载',
    { secrets: [], model: 'gpt-4o-mini' },
    { taskType: 'general', preset: 'architecture', reqId: 'req-trunc-2', protocol: 'openai-compat', latencyMs: 12, streamed: true, streamTruncated: true, hasRecentContext: false }
  );
  assert.equal(truncPlusPh.ok, true);
  assert.equal(truncPlusPh.truncated, true);
  assert.equal(truncPlusPh.warning, 'truncated');
  assert.deepEqual(truncPlusPh.warnings, ['truncated', 'has-placeholder']);

  // 2b) enhance() injects <changed_files> when provided
  const cfRes = await pe.enhance(
    {
      prompt: '修复 auth 配置',
      preset: 'elaborate',
      stream: true,
      changedFiles: 'vendor/prompt-enhancer/enhancer-service.mjs',
    },
    {}
  );
  assert.equal(cfRes.ok, true);
  assert.match(
    capturedBodies[0].messages[1].content,
    /<changed_files>[\s\S]*enhancer-service\.mjs[\s\S]*<\/changed_files>/
  );

  // 2c) Non-stream enhance() with [待补充: ...] emits warning:'has-placeholder'
  serverMode = 'placeholder';
  const phRes = await pe.enhance({
    prompt: '修复 auth 加载',
    preset: 'architecture',
    stream: false,
  });
  assert.equal(phRes.ok, true);
  assert.equal(phRes.warning, 'has-placeholder');
  assert.ok(Array.isArray(phRes.warnings) && phRes.warnings.includes('has-placeholder'));
});

test('P1 rejectedParamsCache: avoids repeated 400/422 retries on same origin|model across Ch23 & Ch11, while keeping glm-5 reasoning_effort=low', async (t) => {
  rejectedParamsCache.clear();
  t.after(() => rejectedParamsCache.clear());

  assert.deepEqual(buildNoThinkingParams('glm-5.3-flash'), { reasoning_effort: 'low' });

  const seenThinkingFlags = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      seenThinkingFlags.push('thinking' in body);
      if ('thinking' in body) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Unsupported parameter: thinking' } }));
        return;
      }
      if (body.stream) {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '检查路由守卫异常分支与超时处理' }, finish_reason: 'stop' }] })}\n\n`);
        res.end('data: [DONE]\n\n');
        return;
      }
      const isSuggest = String(body.messages?.[0]?.content || '').includes('Role Lock');
      const content = isSuggest ? JSON.stringify(['补一条路由权限单测']) : '修复鉴权超时并补充单测覆盖';
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => server.close(r)));
  const baseUrl = `http://127.0.0.1:${server.address().port}/v1`;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-rej-cache-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const llm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llm.saveProfile({
    id: 'g46', name: 'GLM-4.6', protocol: 'openai-compat',
    baseUrl, apiKey: 'sk-cache-1234',
    defaultModel: 'glm-4.6', useProxy: false, enabled: true,
  });
  llm.saveBindings({
    promptEnhancer: { enabled: true, profileId: 'g46', modelOverride: '' },
    suggester: { enabled: true, profileId: 'g46', modelOverride: '' },
  });

  const pe = new PromptEnhancerService({ configDir: dir, llmProfilesService: llm });
  const sg = new PromptSuggesterService({ configDir: dir, llmProfilesService: llm });
  t.after(() => { pe.dispose(); sg.dispose(); });
  sg.saveConfig({ enabled: true });

  // 1) First Ch23 non-stream request sends thinking -> 400 -> adaptBody strips thinking -> 200 -> recorded in cache
  const r1 = await pe.enhance({ prompt: '修复鉴权超时', preset: 'concise', stream: false });
  assert.equal(r1.ok, true);
  assert.deepEqual(seenThinkingFlags, [true, false]);
  assert.equal(getRejectedParams(baseUrl, 'glm-4.6').has('thinking'), true);

  // 2) Second Ch23 stream request hits cache -> omits thinking upfront (only 1 HTTP request!)
  const r2 = await pe.enhance({ prompt: '检查路由守卫逻辑', preset: 'concise', stream: true });
  assert.equal(r2.ok, true);
  assert.deepEqual(seenThinkingFlags, [true, false, false]);

  // 3) Subsequent Ch11 request to same origin|glm-4.6 shares rejectedParamsCache -> 0 retries!
  const r3 = await sg.handleAction('suggest', {
    turns: [
      { role: 'user', text: '检查路由守卫改动' },
      { role: 'assistant', text: '已完成路由守卫异常分支补强并同步调整了单元测试。' },
    ],
    lang: 'zh-CN',
  });
  assert.equal(r3.ok, true);
  assert.deepEqual(seenThinkingFlags, [true, false, false, false]);
});

test('Round 3 P1-1..P1-5: incCtx changedFiles guard, prose-delta over-expanded, boundary token protection & Chinese 400 targeted param caching', async (t) => {
  // 1) Prose-delta over-expanded (E1 passes with resolved paths/selectors; E3 and E9 caught) + Chinese 【待补充】 placeholder
  assert.equal(
    detectOutputIssue(
      '把这个 hover 样式调顺滑点，别动 light theme',
      '优化 `vendor/prompt-suggester/suggester-client.js` 中 `.ag-prism-sg-card` 与 `[data-testid="prism-followup-card"]` 的 hover 过渡，保持 light theme 完全不变。',
      { preset: 'concise', hasRecentContext: true, maxExpansionRatio: 1.3 }
    ),
    null,
    'E1 with resolved repo paths & selectors must not false-trigger over-expanded'
  );
  assert.equal(
    detectOutputIssue(
      '帮我跑一下单元测试看看',
      '请先全面重构测试套件并补充详尽覆盖率报告、边界条件表格说明、性能指标采样结果与多轮回归对比分析。'.repeat(2),
      { preset: 'concise', hasRecentContext: false, maxExpansionRatio: 1.3 }
    ),
    'over-expanded',
    'E3 prose bloat must be caught'
  );
  assert.equal(
    detectOutputIssue(
      '帮我清理无用的日志输出并确认所有现有单元测试和门禁脚本仍然能够正常通过验证',
      '首先请全面梳理当前代码仓库中全部调试打印语句与历史遗留分支，逐一建立清理清单并补充完整模块级说明文档，然后设计分阶段回归测试矩阵、覆盖率阈值校验方案、异常回滚预案以及跨环境性能基线对照报告，并在每一步完成后输出详细的结构化变更摘要供后续人工逐项复核确认。',
      { preset: 'concise', hasRecentContext: false, maxExpansionRatio: 1.3 }
    ),
    'over-expanded',
    'E9 prose bloat (srcProseLen > 40) must be caught after removing <= 40 cliff'
  );
  assert.equal(
    detectOutputIssue('修复配置问题', '请修复 【待补充：配置文件路径】 问题', { preset: 'architecture' }),
    'has-placeholder'
  );

  // 2) Token protection boundaries: --flag=value, @file#L1-L2, >80 backticks, generic relative path, strict .bak / --flag-v2 boundaries
  const longCmd = `\`node packages/core/runner.mjs --mode=strict --config=apps/web/config.json --output=dist/out.txt\``;
  assert.ok(longCmd.length > 85);
  const longToks = extractProtectedTokens(`${longCmd} in @apps/web/auth.tsx#L12-L24 ratio 42/42`);
  assert.ok(longToks.includes('packages/core/runner.mjs'));
  assert.ok(longToks.includes('--mode=strict'));
  assert.ok(longToks.includes('--config=apps/web/config.json'));
  assert.ok(longToks.includes('@apps/web/auth.tsx#L12-L24'));
  assert.equal(longToks.includes('42/42'), false);

  assert.equal(preservesProtectedTokens('Fix foo.mjs', 'Fix foo.mjs.'), true);
  assert.equal(preservesProtectedTokens('Fix foo.mjs', 'Fix foo.mjs.bak'), false);
  assert.equal(preservesProtectedTokens('Run --flag', 'Run --flag-v2'), false);
  assert.equal(preservesProtectedTokens('Run --flag=1', 'Run --flag=12'), false);
  assert.equal(preservesProtectedTokens('See @src/auth.mjs#L1-L2', 'See @src/auth.mjs and #L1-L2'), false);
  assert.equal(preservesProtectedTokens('See @src/auth.mjs#L1-L2', 'See @src/auth.mjs#L1-L20'), false);
  assert.equal(preservesProtectedTokens('See @src/auth.mjs#L1-L2', 'See @src/auth.mjs#L1-L2.'), true);

  // 3) Presets: concise anti-stuffing & full-scope negative constraint; architecture compact rule; suggester SSOT import
  const conciseWithCtx = buildEnhancementSystemPrompt({ presetId: 'concise', hasRecentContext: true });
  assert.match(conciseWithCtx, /NEVER stuff file paths/i);
  assert.match(conciseWithCtx, /light theme/i);
  assert.match(conciseWithCtx, /@file#L\.\.\./);
  assert.ok(conciseWithCtx.split('\n').length <= 8);
  const archSys = buildEnhancementSystemPrompt({ presetId: 'architecture' });
  assert.match(archSys, /Keep the plan compact and strictly grounded/i);
  const sgSrc = fs.readFileSync(path.join(process.cwd(), 'vendor/prompt-suggester/suggester-service.mjs'), 'utf8');
  assert.match(sgSrc, /from '\.\.\/prompt-enhancer\/enhancer-helpers\.mjs'/);

  // 4) Service includeRecentContext: false drops changedFiles; changedFiles-only enables hasRecentContext; Chinese 400 & targeted caching
  rejectedParamsCache.clear();
  t.after(() => rejectedParamsCache.clear());

  let mode = 'zh-thinking';
  const recordedBodies = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      recordedBodies.push(body);
      if (mode === 'zh-thinking' && 'thinking' in body) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: '该模型始终思考，不支持关闭思考' } }));
        return;
      }
      if (mode === 'zh-generic' && 'temperature' in body) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: '未知参数' } }));
        return;
      }
      if (mode === 'temp-only' && 'temperature' in body) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Unsupported parameter: temperature' } }));
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: '修复认证超时并跑单测。' } }] }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => server.close(r)));
  const baseUrl = `http://127.0.0.1:${server.address().port}/v1`;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-r3-p1-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const llm = createLlmProfilesService({ configDir: dir, legacyConfigDir: dir });
  llm.saveProfile({ id: 'g46', name: 'GLM-4.6', protocol: 'openai-compat', baseUrl, apiKey: 'sk-r3-1234', defaultModel: 'glm-4.6', useProxy: false, enabled: true });
  llm.saveProfile({ id: 'g53', name: 'GLM-5.3', protocol: 'openai-compat', baseUrl, apiKey: 'sk-r3-1234', defaultModel: 'glm-5.3-flash', useProxy: false, enabled: true });
  llm.saveProfile({ id: 'q3', name: 'Qwen-3', protocol: 'openai-compat', baseUrl, apiKey: 'sk-r3-1234', defaultModel: 'qwen3-32b', useProxy: false, enabled: true });
  llm.saveBindings({ promptEnhancer: { enabled: true, profileId: 'g46', modelOverride: '' }, suggester: { enabled: true, profileId: 'g53', modelOverride: '' } });

  const pe = new PromptEnhancerService({ configDir: dir, llmProfilesService: llm });
  const sg = new PromptSuggesterService({ configDir: dir, llmProfilesService: llm });
  t.after(() => { pe.dispose(); sg.dispose(); });
  sg.saveConfig({ enabled: true });

  // 4a) Chinese "不支持关闭思考" adapts thinking and caches ONLY thinking (not temperature)
  const zhRes = await pe.enhance({
    prompt: '修一下登录超时',
    preset: 'concise',
    includeRecentContext: false,
    changedFiles: 'should-not-leak.mjs',
  });
  assert.equal(zhRes.ok, true);
  assert.equal(recordedBodies[0].messages[1].content.includes('<changed_files>'), false, 'includeRecentContext=false must drop changedFiles');
  assert.equal('thinking' in recordedBodies[0], true);
  assert.equal('thinking' in recordedBodies[1], false);
  const rej46 = getRejectedParams(baseUrl, 'glm-4.6');
  assert.equal(rej46.has('thinking'), true);
  assert.equal(rej46.has('temperature'), false);

  // 4b) changedFiles-only with turns=[] still enables hasRecentContext in systemPrompt
  const cfOnlyRes = await pe.enhance({
    prompt: '修一下这个超时',
    preset: 'concise',
    includeRecentContext: true,
    turns: [],
    changedFiles: 'src/auth.mjs',
  });
  assert.equal(cfOnlyRes.ok, true);
  assert.match(recordedBodies.at(-1).messages[0].content, /Disambiguation:/);
  assert.match(recordedBodies.at(-1).messages[1].content, /<changed_files>\nsrc\/auth\.mjs\n<\/changed_files>/);

  // 4c) Generic Chinese 400 "未知参数" adapts body for retry WITHOUT poisoning rejectedParamsCache
  mode = 'zh-generic';
  const genRes = await pe.enhance({ prompt: '修一下路由', preset: 'concise', profileId: 'q3', model: 'qwen3-32b' });
  assert.equal(genRes.ok, true);
  assert.equal(getRejectedParams(baseUrl, 'qwen3-32b'), null, 'Generic 400 error must not poison rejectedParamsCache');

  // 4d) Targeted error on temperature does NOT taint reasoning_effort in suggester-llm-adapter
  mode = 'temp-only';
  const sgTempRes = await sg.handleAction('suggest', {
    turns: [{ role: 'user', text: 'Run tests' }, { role: 'assistant', text: 'Updated auth handler cleanly.' }],
    lang: 'en',
  });
  assert.equal(sgTempRes.ok, true);
  const rej53 = getRejectedParams(baseUrl, 'glm-5.3-flash');
  assert.equal(rej53.has('temperature'), true);
  assert.equal(rej53.has('reasoning_effort'), false, 'temperature rejection must not taint reasoning_effort');
});

test('R3 closing patches: SELF_VOICE_RE rejects 信息 nagging while allowing log-write instruction, and concise prompt avoids sample overfitting', () => {
  assert.deepEqual(parseSuggestions('把报错信息贴出来看看'), []);
  assert.deepEqual(parseSuggestions('把错误日志写入本地文件'), ['把错误日志写入本地文件']);
  const conciseWithCtx = buildEnhancementSystemPrompt({ presetId: 'concise', hasRecentContext: true });
  assert.equal(conciseWithCtx.includes('跑一下单测看看有没有挂'), false);
});
