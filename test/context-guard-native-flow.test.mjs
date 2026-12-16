import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cgI18n = require('../vendor/context-guard/context-guard-i18n.js');
const cgShield = require('../vendor/context-guard/context-guard-shield.js');
const cgClient = require('../vendor/context-guard/context-guard-client.js');

function createFlowHarness({ cid = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', lang = 'zh-CN', fiberServices = null } = {}) {
  const settingsCalls = [];
  function makeEl(tag = 'div') {
    const attrs = new Map();
    const handlers = new Map();
    const children = [];
    let text = '';
    const el = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      id: '',
      className: '',
      children,
      childNodes: children,
      parentNode: null,
      parentElement: null,
      disabled: false,
      hidden: false,
      isConnected: true,
      value: '',
      style: {},
      shadowRoot: null,
      get textContent() { return text || children.map((c) => c.textContent).join(''); },
      set textContent(v) { text = String(v ?? ''); },
      setAttribute(k, v) { attrs.set(String(k), String(v)); if (k === 'id') el.id = String(v); },
      getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
      hasAttribute(k) { return attrs.has(String(k)); },
      removeAttribute(k) { attrs.delete(String(k)); },
      appendChild(c) { if (!c) return c; c.parentNode = el; c.parentElement = el; c.isConnected = el.isConnected; children.push(c); return c; },
      insertBefore(n, ref) {
        n.parentNode = el; n.parentElement = el; n.isConnected = el.isConnected;
        const idx = children.indexOf(ref);
        if (idx >= 0) children.splice(idx, 0, n); else children.push(n);
        return n;
      },
      remove() {
        if (el.parentNode) {
          const idx = el.parentNode.children.indexOf(el);
          if (idx >= 0) el.parentNode.children.splice(idx, 1);
          el.parentNode = null; el.parentElement = null;
        }
        el.isConnected = false;
      },
      contains(node) { return node === el || children.some((c) => c === node || c.contains?.(node)); },
      matches(sel) {
        return String(sel).split(',').map((s) => s.trim()).filter(Boolean).some((part) => {
          if (part.startsWith('#')) return el.id === part.slice(1);
          if (part.startsWith('.')) return String(el.className || '').split(/\s+/).includes(part.slice(1));
          const ma = /^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(part);
          if (ma) return ma[2] !== undefined ? el.getAttribute(ma[1]) === ma[2] : el.hasAttribute(ma[1]);
          const mp = /^\[([a-zA-Z0-9_-]+)\*="([^"]*)"\]$/.exec(part);
          if (mp) return String(el.getAttribute(mp[1]) || '').includes(mp[2]);
          const mb = /^([a-zA-Z0-9]+)\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(part);
          if (mb) return el.tagName.toLowerCase() === mb[1].toLowerCase() && (mb[3] !== undefined ? el.getAttribute(mb[2]) === mb[3] : el.hasAttribute(mb[2]));
          return el.tagName.toLowerCase() === part.toLowerCase();
        });
      },
      closest(sel) {
        for (let cur = el; cur; cur = cur.parentNode) if (cur.matches?.(sel)) return cur;
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const c of n.children || []) { if (c.matches?.(sel)) out.push(c); walk(c); } };
        walk(el);
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      addEventListener(ev, fn) { if (!handlers.has(ev)) handlers.set(ev, []); handlers.get(ev).push(fn); },
      removeEventListener(ev, fn) { const arr = handlers.get(ev); if (!arr) return; const i = arr.indexOf(fn); if (i >= 0) arr.splice(i, 1); },
      click() { for (const fn of [...(handlers.get('click') || [])]) fn({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} }); },
    };
    return el;
  }

  const html = makeEl('html');
  html.setAttribute('data-ag-cs-lang', lang);
  const head = makeEl('head');
  const body = makeEl('body');
  html.appendChild(head);
  html.appendChild(body);

  const convView = makeEl('div');
  convView.setAttribute('data-testid', 'conversation-view');
  convView.setAttribute('data-cascade-id', cid);
  const inputBox = makeEl('div');
  inputBox.setAttribute('data-testid', 'agent-input-box');
  const editor = makeEl('textarea');
  editor.setAttribute('data-testid', 'composer-editor-input');
  editor.value = 'keep-my-draft';
  let focusCalls = 0;
  editor.focus = () => { focusCalls += 1; };
  inputBox.appendChild(editor);
  convView.appendChild(inputBox);
  body.appendChild(convView);

  if (fiberServices) {
    convView.__reactFiber$root = {
      return: {
        memoizedProps: {
          value: fiberServices.ls ? { languageServerClient: fiberServices.ls } : {},
          store: fiberServices.store,
          agentManager: fiberServices.agentMgr,
        },
        return: null,
      },
      child: fiberServices.inputProps ? { memoizedProps: fiberServices.inputProps, child: null, sibling: null } : null,
    };
  }

  const pulseHost = makeEl('div');
  pulseHost.setAttribute('id', 'ag-prism-pulse-bar');
  const shadow = makeEl('shadow-root');
  const ctxCard = makeEl('div');
  ctxCard.setAttribute('id', 'context-card');
  const ctxNote = makeEl('div');
  ctxNote.setAttribute('id', 'context-note');
  ctxCard.appendChild(ctxNote);
  shadow.appendChild(ctxCard);
  shadow.getElementById = (id) => shadow.querySelector(`#${id}`);
  pulseHost.shadowRoot = shadow;
  body.appendChild(pulseHost);

  const doc = {
    documentElement: html,
    head,
    body,
    activeElement: body,
    title: 'Antigravity',
    createElement: (t) => makeEl(t),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    getElementById: (id) => html.querySelector(`#${id}`),
    addEventListener: (ev, fn) => html.addEventListener(ev, fn),
    removeEventListener: (ev, fn) => html.removeEventListener(ev, fn),
  };

  const win = {
    document: doc,
    location: { pathname: `/c/${cid}`, search: '', hash: '' },
    navigator: { language: lang },
    __agPrismSetting: (raw) => settingsCalls.push(JSON.parse(raw)),
  };

  return {
    win, doc, convView, editor, pulseHost, shadow, ctxCard, makeEl, settingsCalls,
    getFocusCalls: () => focusCalls,
  };
}

test('Scenario 1: Verified Fiber silent RPC payload preserves draft, 0 focus steal, 0 queued card, 0 floating overlays', async () => {
  const sent = [];
  const compactInfo = { name: 'compact', type: 1, icon: 'collapse_all', description: 'Compact chat' };
  const ls = { sendUserCascadeMessage: async (payload) => { sent.push(payload); } };
  const store = {
    dispatch() {},
    getState: () => ({
      trajectorySummaries: { summaries: { 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee': { status: 1 } } },
      modelSelection: { byConversation: { 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee': { value: 'MODEL_CLAUDE_SONNET' } } },
    }),
  };
  const agentMgr = { peek: () => ({ getState: () => ({ agentState: { fullyIdle: true } }) }) };
  const inputProps = { currentModelConfig: { value: 'MODEL_FALLBACK' }, slashCommandItems: [{ title: 'compact', info: compactInfo }] };

  const h = createFlowHarness({ lang: 'en', fiberServices: { ls, store, agentMgr, inputProps } });
  const ctrl = cgClient.createContextGuardController({
    win: h.win, doc: h.doc, enabled: true, compactThreshold: '80', lang: 'en',
    settleMs: 0, autoPoll: false,
    getContextSnapshot: async ({ cascadeId }) => ({ cascadeId, usedFraction: 0.86, compactedCount: 0 }),
  });

  await ctrl.evaluateNow();
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0], {
    cascadeId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    items: [{
      chunk: {
        case: 'item',
        value: { scopeItem: { case: 'slashCommand', value: { info: compactInfo, argumentValues: {} } } },
      },
    }],
    media: [],
    cascadeConfig: { plannerConfig: { planModel: 'MODEL_CLAUDE_SONNET' }, conversationHistoryConfig: {} },
    deliveryStrategy: 1,
  });
  assert.equal(h.editor.value, 'keep-my-draft');
  assert.equal(h.getFocusCalls(), 0);
  assert.equal(h.doc.querySelector('[data-testid="queued-messages-card"]'), null);
  assert.equal(h.doc.querySelector('[data-testid="ag-prism-context-guard-countdown"]'), null);
  assert.equal(h.doc.querySelector('[data-testid="ag-prism-cg-brief-drawer"]'), null);
  assert.equal(ctrl.getStatus().state, 'compacting');
  ctrl.destroy();
});

test('Scenario 2: Subagent / background task active while status===1 fires NEXT_INVOCATION immediately and holds 120s horizon', async () => {
  const CID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  let now = 10000;
  let pct = 0.86;
  let compactedCount = 0;
  const sent = [];
  const ls = { sendUserCascadeMessage: async (payload) => { sent.push(payload); } };
  const store = {
    dispatch() {},
    getState: () => ({
      modelSelection: { byConversation: { [CID]: { model: 1532 } } },
      trajectorySummaries: {
        summaries: { [CID]: { status: 1, notFullyIdle: true, hasRunningSubagents: true, backgroundTaskCount: 1 } },
      },
    }),
  };
  const h = createFlowHarness({ cid: CID, lang: 'zh-CN', fiberServices: { ls, store } });
  const ctrl = cgClient.createContextGuardController({
    win: h.win, doc: h.doc, enabled: true, compactThreshold: '80', lang: 'zh-CN',
    now: () => now, settleMs: 0, autoPoll: false,
    getContextSnapshot: async ({ cascadeId }) => ({ cascadeId, usedFraction: pct, compactedCount }),
  });

  await ctrl.evaluateNow();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].deliveryStrategy, 1);
  assert.equal(ctrl.getStatus().state, 'queued-ls');
  assert.equal(ctrl.getDebugState().backgroundHeld, true);
  assert.equal(h.ctxCard.querySelector('[data-ag-pcg-status="1"]').textContent, cgI18n.getCopyText('stQueuedLs', 0));

  // Advance past 30s default timeout to 35s -> MUST NOT falsely time out under 120s horizon!
  now += 35000;
  await ctrl.evaluateNow();
  assert.equal(ctrl.getStatus().state, 'queued-ls');
  assert.equal(ctrl.getDebugState().lastError, '');

  // Now background task yields and compaction lands
  pct = 0.34;
  compactedCount = 1;
  await ctrl.evaluateNow();
  assert.equal(ctrl.getStatus().state, 'done');
  assert.equal(ctrl.getStatus().tone, 'ok');
  assert.equal(ctrl.getStatus().statusText, `${cgI18n.getCopyText('stFreed', 0)} 86%\u219234%`);
  ctrl.destroy();
});

test('Scenario 3: pendingApproval / mainStreaming / hostCompacting pause in waiting and auto-fire once cleared', async () => {
  const CID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  let statusCode = 2;
  let pendingApproval = false;
  let sentCount = 0;
  const store = {
    dispatch() {},
    getState: () => ({
      modelSelection: { byConversation: { [CID]: { model: 1532 } } },
      trajectorySummaries: { summaries: { [CID]: { status: statusCode } } },
    }),
  };
  const h = createFlowHarness({ cid: CID, lang: 'en', fiberServices: { ls: { sendUserCascadeMessage: async () => { sentCount += 1; } }, store } });
  const ctrl = cgClient.createContextGuardController({
    win: h.win, doc: h.doc, enabled: true, compactThreshold: '80', lang: 'en',
    settleMs: 0, autoPoll: false,
    getContextSnapshot: async ({ cascadeId }) => ({ cascadeId, usedFraction: 0.87, compactedCount: 0, pendingApproval }),
  });

  await ctrl.evaluateNow();
  assert.equal(ctrl.getStatus().state, 'waiting');
  assert.equal(ctrl.getDebugState().blockedReason, 'streaming');
  assert.equal(sentCount, 0);

  statusCode = 1;
  pendingApproval = true;
  await ctrl.evaluateNow();
  assert.equal(ctrl.getStatus().state, 'waiting');
  assert.equal(ctrl.getDebugState().blockedReason, 'pending-approval');
  assert.equal(sentCount, 0);

  pendingApproval = false;
  const hostComp = h.makeEl('div');
  hostComp.setAttribute('data-compacting', 'true');
  h.convView.appendChild(hostComp);
  await ctrl.evaluateNow();
  assert.equal(ctrl.getStatus().state, 'waiting');
  assert.equal(ctrl.getDebugState().blockedReason, 'host-compacting');
  assert.equal(sentCount, 0);

  hostComp.remove();
  await ctrl.evaluateNow();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sentCount, 1);
  assert.equal(ctrl.getStatus().state, 'compacting');
  ctrl.destroy();
});

test('Scenario 4: Native mid-run host compaction Cases A/B/C (done receipt, 120s + +5% rebound hold, notice lag hold, manual override)', async () => {
  const CID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  let now = 50000;
  let pct = 0.88;
  let compactedCount = 0;
  let rpcCalls = 0;
  const h = createFlowHarness({ cid: CID, lang: 'en' });
  const ctrl = cgClient.createContextGuardController({
    win: h.win, doc: h.doc, enabled: true, compactThreshold: '80', lang: 'en',
    now: () => now, settleMs: 0, autoPoll: false,
    getContextSnapshot: async ({ cascadeId }) => ({ cascadeId, usedFraction: pct, compactedCount }),
    sendSilentCompactRpc: async () => { rpcCalls += 1; return { ok: true }; },
  });

  // Case A: host self-compacts mid-run -> shows done receipt & sets 120s + +5% baseline hold
  const notice = h.makeEl('div');
  notice.setAttribute('data-testid', 'cleared-step-notice');
  h.convView.appendChild(notice);
  // Seed initial state first
  const hostComp = h.makeEl('div');
  hostComp.setAttribute('data-compacting', 'true');
  h.convView.appendChild(hostComp);
  notice.remove();
  await ctrl.evaluateNow();
  hostComp.remove();

  // Host completes native compaction (compactedCount 0 -> 1, pct 88 -> 81)
  compactedCount = 1;
  pct = 0.81;
  await ctrl.evaluateNow();
  assert.equal(ctrl.getStatus().state, 'done');
  assert.equal(ctrl.getStatus().statusText, `${cgI18n.getCopyText('stFreed', 2)} 88%\u219281%`);
  assert.equal(rpcCalls, 0);

  // Case B: after 5.5s done clears, within 120s cooldown & < 81%+5% rebound -> MUST hold auto trigger
  now += 5500;
  pct = 0.83;
  await ctrl.evaluateNow();
  assert.equal(ctrl.getStatus().state, 'idle');
  assert.equal(rpcCalls, 0);

  // Past 120s cooldown, still < 86% (81% + 5%) -> MUST still hold!
  now += 125000;
  pct = 0.84;
  await ctrl.evaluateNow();
  assert.equal(rpcCalls, 0);

  // Case C: cleared-step-notice appears before metrics drop -> holds for 8s
  const lagNotice = h.makeEl('div');
  lagNotice.setAttribute('data-testid', 'cleared-step-notice');
  h.convView.appendChild(lagNotice);
  pct = 0.89;
  await ctrl.evaluateNow();
  assert.equal(ctrl.getDebugState().blockedReason, 'host-compacting');
  assert.equal(rpcCalls, 0);

  // Manual override bypasses native cooldown & lag hold
  const manualRes = await ctrl.triggerSilentCompact(CID, { manual: true });
  assert.equal(manualRes.ok, true);
  assert.equal(rpcCalls, 1);
  ctrl.destroy();
});

test('Scenario 5: RPC unavailable / error enters error state, enforces 120s anti-storm cooldown, allows manual retry', async () => {
  const CID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  let now = 20000;
  let shouldFail = true;
  let attempts = 0;
  const h = createFlowHarness({ cid: CID, lang: 'en' });
  const ctrl = cgClient.createContextGuardController({
    win: h.win, doc: h.doc, enabled: true, compactThreshold: '80', lang: 'en',
    now: () => now, settleMs: 0, autoPoll: false,
    getContextSnapshot: async ({ cascadeId }) => ({ cascadeId, usedFraction: 0.9, compactedCount: 0 }),
    sendSilentCompactRpc: async () => {
      attempts += 1;
      return shouldFail ? { ok: false, reason: 'rpc-unavailable' } : { ok: true };
    },
  });

  await ctrl.evaluateNow();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(attempts, 1);
  assert.equal(ctrl.getStatus().state, 'error');
  assert.equal(ctrl.getStatus().tone, 'warn');
  assert.equal(ctrl.getDebugState().lastError, 'rpc-unavailable');

  // Re-evaluate within 120s -> NO retry storm
  now += 30000;
  await ctrl.evaluateNow();
  assert.equal(attempts, 1);

  // Manual button retry bypasses cooldown and recovers
  shouldFail = false;
  h.ctxCard.querySelector('button[data-ag-pcg-act="compact-now"]').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(attempts, 2);
  assert.equal(ctrl.getStatus().state, 'compacting');
  ctrl.destroy();
});

test('Scenario 6: #context-card 5-threshold rail switching, manual button, and file hygiene', async () => {
  let rpcCalls = 0;
  const h = createFlowHarness({ lang: 'zh-CN' });
  const ctrl = cgClient.createContextGuardController({
    win: h.win, doc: h.doc, enabled: true, compactThreshold: '80', lang: 'zh-CN',
    settleMs: 0, autoPoll: false,
    getContextSnapshot: async ({ cascadeId }) => ({ cascadeId, usedFraction: 0.5, compactedCount: 0 }),
    sendSilentCompactRpc: async () => { rpcCalls += 1; return { ok: true }; },
  });

  const btns = h.ctxCard.querySelectorAll('button[data-ag-pcg-th]');
  assert.deepEqual(btns.map((b) => b.getAttribute('data-ag-pcg-th')), ['75', '80', '85', '90', 'off']);
  assert.equal(h.ctxCard.querySelector('button[data-ag-pcg-th="80"]').getAttribute('aria-pressed'), 'true');

  h.ctxCard.querySelector('button[data-ag-pcg-th="off"]').click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(ctrl.getDebugState().threshold, 'off');
  assert.equal(ctrl.getStatus().state, 'off');
  assert.deepEqual(h.settingsCalls[0], { key: 'compactThreshold', value: 'off' });

  // Manual compact works even when auto threshold is off
  h.ctxCard.querySelector('button[data-ag-pcg-act="compact-now"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(rpcCalls, 1);
  assert.equal(ctrl.getStatus().state, 'compacting');
  ctrl.destroy();

  // Check file & CSS hygiene across Ch24 modules and this test
  for (const rel of [
    'vendor/context-guard/context-guard-i18n.js',
    'vendor/context-guard/context-guard-shield.js',
    'vendor/context-guard/context-guard-client.js',
    'test/context-guard-native-flow.test.mjs',
  ]) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    const txt = buf.toString('utf8');
    assert.ok(buf.length <= 40960, `${rel} exceeds 40KB (${buf.length})`);
    assert.ok(txt.split('\n').length <= 800, `${rel} exceeds 800 lines`);
    assert.equal(txt.includes('\r'), false, `${rel} contains CRLF`);
    assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, `${rel} has BOM`);
    if (rel.startsWith('vendor/')) {
      assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(txt), false, `${rel} contains HTML sink`);
      assert.equal(/:has\(/.test(txt), false, `${rel} contains :has(`);
    }
  }
  assert.equal(/^[\x20-\x7e]*$/.test(cgI18n.ASSETS.CARD_CSS), true);
  assert.equal(typeof cgShield.sendSilentCompactRpc, 'function');
  assert.equal(typeof cgShield.readHostBusyState, 'function');
});

test('A1/A2/A3/A4/A5/A6 + B1/B2/B3 context-guard hardening regressions', async () => {
  const CID = 'dddddddd-1111-4222-8333-444444444444';
  const CID_B = 'eeeeeeee-1111-4222-8333-444444444444';
  const { contextMetrics, safeContext } = await import('../vendor/pulse-dashboard/sidecars/panel/context.mjs');

  // A4: contextMetrics & safeContext preserve compactedCount
  const cm = contextMetrics({ estimatedTokensUsed: 40000, maxContextTokens: 100000 }, { model: 'gemini-4-carbon', compacted: true, compactedCount: 2 });
  assert.equal(cm.compactedCount, 2);
  assert.equal(safeContext(cm).compactedCount, 2);

  // A6: 2.40.1 modelSelection choice.value works & auto mode without modelSelection fails closed
  const sentAuto = [];
  const lsFail = { sendUserCascadeMessage: async (...a) => sentAuto.push(a) };
  const hNoModel = createFlowHarness({
    cid: CID,
    fiberServices: {
      ls: lsFail,
      store: { dispatch() {}, getState: () => ({ trajectorySummaries: { summaries: { [CID]: { status: 1 } } } }) },
      inputProps: { slashCommandChoices: [{ name: 'compact', type: 1 }] },
    },
  });
  const resFail = await cgShield.sendSilentCompactRpc(hNoModel.win, hNoModel.doc, CID, hNoModel.convView, { manual: false });
  assert.equal(resFail.ok, false);
  assert.equal(resFail.reason, 'model-unavailable');
  assert.equal(sentAuto.length, 0);

  const hChoiceVal = createFlowHarness({
    cid: CID,
    fiberServices: {
      ls: lsFail,
      store: { dispatch() {}, getState: () => ({ modelSelection: { byConversation: { [CID]: { value: 1532 } } } }) },
      inputProps: { slashCommandChoices: [{ name: 'compact', type: 1 }] },
    },
  });
  const resChoice = await cgShield.sendSilentCompactRpc(hChoiceVal.win, hChoiceVal.doc, CID, hChoiceVal.convView, { manual: false });
  assert.equal(resChoice.ok, true);
  assert.equal(sentAuto.length, 1);

  const hAliasChoice = createFlowHarness({
    cid: CID,
    fiberServices: {
      ls: lsFail,
      store: { dispatch() {}, getState: () => ({ userStatus: { cascadeModelConfigData: { clientModelConfigs: [{ modelOrAlias: { choice: { value: 1532 } } }] } } }) },
      inputProps: { slashCommandChoices: [{ name: 'compact', type: 1 }] },
    },
  });
  const resAlias = await cgShield.sendSilentCompactRpc(hAliasChoice.win, hAliasChoice.doc, CID, hAliasChoice.convView, { manual: false });
  assert.equal(resAlias.ok, true);
  assert.equal(sentAuto.length, 2);

  // A1: reject foreign convView Pulse card & cross-session trigger
  const h1 = createFlowHarness({ cid: CID, lang: 'en' });
  const foreignConv = h1.makeEl('div');
  foreignConv.setAttribute('data-testid', 'conversation-view');
  foreignConv.setAttribute('data-cascade-id', CID_B);
  const foreignPulse = h1.makeEl('div');
  foreignPulse.setAttribute('id', 'ag-prism-pulse-bar');
  foreignConv.appendChild(foreignPulse);
  h1.doc.body.insertBefore(foreignPulse, h1.pulseHost);
  foreignPulse.remove();
  foreignConv.appendChild(foreignPulse);
  assert.equal(cgShield.getPulseHost(h1.doc, h1.convView), h1.pulseHost);

  // A2: per-cid inFlight lock blocks duplicate RPC across rapid A->B->A switch
  let rpcCount = 0;
  let resolveRpc;
  let curCid = CID;
  let curFrac = 0.88;
  let curBusy = false;
  let curOffline = false;
  let curEstAfter = false;
  const ctrl = cgClient.createContextGuardController({
    win: h1.win, doc: h1.doc, enabled: true, compactThreshold: '80', lang: 'en', autoPoll: false, settleMs: 10,
    getContextSnapshot: async ({ cascadeId }) => ({
      cascadeId, verifiedCid: true,
      usedFraction: cascadeId === CID ? curFrac : 0.3,
      compactedCount: 0,
      estimatedAfterCompaction: curEstAfter,
      connection: curOffline ? 'offline' : 'live',
      restoredFromHistory: curOffline,
      streaming: curBusy,
      pendingApproval: false,
    }),
    sendSilentCompactRpc: async () => {
      rpcCount += 1;
      return new Promise((r) => { resolveRpc = r; });
    },
  });
  // A3: offline/restoredFromHistory skipped
  curOffline = true;
  await ctrl.evaluateNow();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(rpcCount, 0);
  curOffline = false;

  // Trigger A auto-compact & switch A->B->A while inFlight
  await ctrl.evaluateNow();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(rpcCount, 1);
  curCid = CID_B;
  h1.convView.setAttribute('data-cascade-id', CID_B);
  h1.win.location.pathname = `/c/${CID_B}`;
  await ctrl.evaluateNow();
  curCid = CID;
  h1.convView.setAttribute('data-cascade-id', CID);
  h1.win.location.pathname = `/c/${CID}`;
  await ctrl.evaluateNow();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(rpcCount, 1);
  resolveRpc({ ok: true });
  await new Promise((r) => setTimeout(r, 20));
  ctrl.destroy();

  // A5: drop 88% -> 73% (< 80% without needing <= 70%) unlocks & clears autoSentAtPct after cooldown
  const hA5 = createFlowHarness({ cid: CID, lang: 'en' });
  let a5Clock = 100000;
  let a5Frac = 0.88;
  let a5Rpc = 0;
  const ctrlA5 = cgClient.createContextGuardController({
    win: hA5.win, doc: hA5.doc, enabled: true, compactThreshold: '80', lang: 'en', autoPoll: false, settleMs: 10, now: () => a5Clock,
    getContextSnapshot: async () => ({
      cascadeId: CID, verifiedCid: true, usedFraction: a5Frac, compactedCount: a5Rpc, streaming: false, pendingApproval: false,
    }),
    sendSilentCompactRpc: async () => { a5Rpc += 1; return { ok: true }; },
  });
  await ctrlA5.evaluateNow();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(a5Rpc, 1);
  a5Frac = 0.73;
  await ctrlA5.evaluateNow();
  assert.equal(ctrlA5.getStatus().state, 'done');
  assert.equal(ctrlA5.getDebugState().autoSentAtPct, null);
  a5Clock += 125000;
  a5Frac = 0.84;
  await ctrlA5.evaluateNow();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(a5Rpc, 2);
  ctrlA5.destroy();

  // A4: estimatedAfterCompaction drop triggers native compaction guard
  const hEst = createFlowHarness({ cid: CID, lang: 'en' });
  let estRpc = 0;
  let estPhase = 0;
  const ctrlEst2 = cgClient.createContextGuardController({
    win: hEst.win, doc: hEst.doc, enabled: true, compactThreshold: '80', lang: 'en', autoPoll: false, settleMs: 100,
    getContextSnapshot: async () => ({
      cascadeId: CID, verifiedCid: true,
      usedFraction: estPhase === 0 ? 0.86 : 0.52,
      compactedCount: 0,
      estimatedAfterCompaction: estPhase > 0,
      streaming: false, pendingApproval: false,
    }),
    sendSilentCompactRpc: async () => { estRpc += 1; return { ok: true }; },
  });
  await ctrlEst2.evaluateNow();
  estPhase = 1;
  await ctrlEst2.evaluateNow();
  await new Promise((r) => setTimeout(r, 130));
  assert.equal(estRpc, 0);
  assert.equal(ctrlEst2.getStatus().state, 'done');
  ctrlEst2.destroy();

  // B1: manual compact-now while busy enters waiting with stWaitTip & auto-fires on idle
  const hBusy = createFlowHarness({ cid: CID, lang: 'en' });
  let isBusy = true;
  let busyRpc = 0;
  const ctrlBusy = cgClient.createContextGuardController({
    win: hBusy.win, doc: hBusy.doc, enabled: true, compactThreshold: 'off', lang: 'en', autoPoll: false, settleMs: 10,
    getContextSnapshot: async () => ({
      cascadeId: CID, verifiedCid: true, usedFraction: 0.4, compactedCount: 0, streaming: isBusy, pendingApproval: false,
    }),
    sendSilentCompactRpc: async () => { busyRpc += 1; return { ok: true }; },
  });
  await ctrlBusy.evaluateNow();
  hBusy.ctxCard.querySelector('button[data-ag-pcg-act="compact-now"]').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(busyRpc, 0);
  assert.equal(ctrlBusy.getStatus().state, 'waiting');
  assert.ok(ctrlBusy.getStatus().statusTip.length > 0);
  isBusy = false;
  await ctrlBusy.evaluateNow();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(busyRpc, 1);
  ctrlBusy.destroy();

  // B3: idleLowBypass skips doc.querySelectorAll when idle below threshold (after init)
  const hLow = createFlowHarness({ cid: CID, lang: 'en' });
  let qsaCalls = 0;
  const origQsa = hLow.doc.querySelectorAll;
  hLow.doc.querySelectorAll = (sel) => { qsaCalls += 1; return origQsa(sel); };
  const ctrlLow = cgClient.createContextGuardController({
    win: hLow.win, doc: hLow.doc, enabled: true, compactThreshold: '80', lang: 'en', autoPoll: false,
    getContextSnapshot: async () => ({ cascadeId: CID, verifiedCid: true, usedFraction: 0.35, compactedCount: 0 }),
  });
  await ctrlLow.evaluateNow();
  qsaCalls = 0;
  await ctrlLow.evaluateNow();
  assert.equal(qsaCalls, 0);
  ctrlLow.destroy();

  // B2: all 11 locales updated wsContextGuardSafeHint
  for (const rel of ['dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js', 'dock-i18n-v2-vi.js', 'dock-i18n-v2-pt-br.js']) {
    require(`../vendor/prism-dock/${rel}`);
  }
  const packs = globalThis.__agPrismDockI18n?.packs || {};
  for (const loc of ['en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']) {
    assert.ok(String(packs[loc]?.wsContextGuardSafeHint || '').includes('/compact'), `missing /compact hint in ${loc}`);
  }
});

test('Regression #712-1: fire() re-samples live snapshot and cancels on drop below threshold, offline, or native compaction', async () => {
  const CID = 'eeeeeeee-2222-4333-8444-555555555555';
  for (const mode of ['drop', 'offline', 'native-compact']) {
    const h = createFlowHarness({ cid: CID, lang: 'en' });
    let phase = 0;
    let rpcCalls = 0;
    const ctrl = cgClient.createContextGuardController({
      win: h.win, doc: h.doc, enabled: true, compactThreshold: '80', lang: 'en', autoPoll: false, settleMs: 40,
      getContextSnapshot: async () => {
        if (phase === 0) return { cascadeId: CID, verifiedCid: true, usedFraction: 0.88, compactedCount: 0, streaming: false, pendingApproval: false };
        if (mode === 'drop') return { cascadeId: CID, verifiedCid: true, usedFraction: 0.45, compactedCount: 0, streaming: false, pendingApproval: false };
        if (mode === 'offline') return { cascadeId: CID, verifiedCid: true, connection: 'offline', usedFraction: 0.88, compactedCount: 0 };
        return { cascadeId: CID, verifiedCid: true, usedFraction: 0.81, compactedCount: 1, compacted: true, estimatedAfterCompaction: true, streaming: false, pendingApproval: false };
      },
      sendSilentCompactRpc: async () => { rpcCalls += 1; return { ok: true }; },
    });
    await ctrl.evaluateNow();
    phase = 1;
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(rpcCalls, 0, `fire() must cancel RPC for mode=${mode}`);
    if (mode === 'native-compact') assert.equal(ctrl.getStatus().state, 'done');
    ctrl.destroy();
  }
});

test('Regression #712-2: rejects nested speed.restoredFromHistory, transcriptRestoredFromHistory, and stale flags even when connection=live', async () => {
  const CID = 'ffffffff-2222-4333-8444-555555555555';
  const h = createFlowHarness({ cid: CID, lang: 'en' });
  h.pulseHost.remove();
  let curPayload = null;
  let rpcCalls = 0;
  h.win.__agPrismMetricsBridge = { getMetrics: async () => curPayload };
  const ctrl = cgClient.createContextGuardController({
    win: h.win, doc: h.doc, enabled: true, compactThreshold: '80', lang: 'en', autoPoll: false, settleMs: 0,
    sendSilentCompactRpc: async () => { rpcCalls += 1; return { ok: true }; },
  });
  for (const patch of [
    { speed: { conversationId: CID, restoredFromHistory: true, context: { usedFraction: 0.86 } } },
    { speed: { conversationId: CID, transcriptRestoredFromHistory: true, context: { usedFraction: 0.86 } } },
    { stale: true, speed: { conversationId: CID, context: { usedFraction: 0.86 } } },
  ]) {
    curPayload = { connection: 'live', conversationId: CID, ...patch };
    const snap = await ctrl.evaluateNow();
    assert.equal(snap.verifiedCid, false);
    assert.equal(snap.usedPct, null);
  }
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(rpcCalls, 0);
  ctrl.destroy();
});

test('Regression #712-3: tab-mode /btw & subagent containers are treated as side panel while maximized floating main composer is exempted', () => {
  const h = createFlowHarness({ lang: 'en' });
  h.pulseHost.remove();
  const scope = h.makeEl('div');
  scope.setAttribute('data-side-panel-focus-scope', 'true');
  h.doc.body.appendChild(scope);

  for (const [attr, val] of [
    ['data-side-panel-body', '1'],
    ['data-testid', 'side-question-tab-conversation'],
    ['data-testid', 'side-question-tab-content'],
    ['data-testid', 'side-question-tab-composer'],
    ['data-testid', 'subagent-tab-content'],
    ['data-testid', 'subagent-tab-composer'],
  ]) {
    const box = h.makeEl('div');
    box.setAttribute(attr, val);
    const sideBar = h.makeEl('div');
    sideBar.setAttribute('id', 'ag-prism-pulse-bar');
    box.appendChild(sideBar);
    scope.appendChild(box);
    assert.equal(cgShield.inSidePanel(sideBar), true, `expected ${attr}=${val} inSidePanel=true`);
  }

  const floatHost = h.makeEl('div');
  floatHost.setAttribute('data-testid', 'aux-pane-floating-composer');
  const mainBar = h.makeEl('div');
  mainBar.setAttribute('id', 'ag-prism-pulse-bar');
  floatHost.appendChild(mainBar);
  scope.appendChild(floatHost);
  assert.equal(cgShield.inSidePanel(mainBar), false);
  assert.equal(cgShield.getPulseHost(h.doc, h.convView), mainBar);

  const pillHost = h.makeEl('div');
  pillHost.className = 'agy-floating-composer-pill';
  const pillBar = h.makeEl('div');
  pillBar.setAttribute('data-ag-prism-pulse-bar', 'true');
  pillHost.appendChild(pillBar);
  scope.appendChild(pillHost);
  assert.equal(cgShield.inSidePanel(pillBar), false);
});
