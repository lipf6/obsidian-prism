import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { buildRendererRpcExpression, normalizeRendererQuotaSummary, normalizeRendererUserStatus } from '../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs';
import { quotaMetrics } from '../vendor/pulse-dashboard/sidecars/panel/metrics.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const usageCore = require(path.join(ROOT, 'usage-core.js'));
const inlineMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'inline-fallback.js'));

test('Active 5h summary survives a later full fallback until reset (including cold-start Proto3 omitted 0 remainingFraction)', async (t) => {
  const { MetricsStore } = await import('../vendor/pulse-dashboard/sidecars/panel/store.mjs');
  const now = Date.now(), at = minutes => new Date(now + minutes * 60000).toISOString();
  const summary = { bucketId: '3p-5h', window: '5h', remainingFraction: 0, resetTime: at(83) };
  const live = { remainingFraction: 1, window: '5h', resetTime: at(300) };
  let includeSummary = true;
  const store = new MetricsStore({
    async discover() { return { pid: 1, mode: 'renderer-proxy' }; },
    async call() {
      return {
        userStatus: { cascadeModelConfigData: { clientModelConfigs: [
          { label: 'Claude Sonnet', quotaInfo: { window: '5h', ...(summary.remainingFraction > 0 ? { remainingFraction: summary.remainingFraction } : {}), resetTime: summary.resetTime } },
          { label: 'GPT-OSS 120B', quotaInfo: live },
        ] } },
        ...(includeSummary ? {
          quotaSummaryAt: now - 60000,
          quotaSummary: { groups: [{ displayName: 'Claude / GPT', buckets: [summary,
            { bucketId: '3p-weekly', window: 'weekly', remainingFraction: 0.49, resetTime: at(3120) },
          ] }] },
        } : {}),
      };
    },
  }, { background: null, transcripts: null });
  t.after(() => store.dispose());
  async function check(remaining, reset) {
    await store.refreshQuota(true);
    const windows = store.quota[0].windows;
    assert.deepEqual([windows['5h'].remaining, windows['5h'].resetAt, windows.weekly.remaining], [remaining, at(reset), 0.49]);
  }
  await check(0, 83);
  summary.remainingFraction = 0.25;
  await check(0.25, 83);
  summary.resetTime = at(-1);
  await check(1, 300);
  summary.resetTime = at(300);
  live.remainingFraction = 0.1;
  await check(0.1, 300);

  // Cold start without quotaSummary: Proto3 omitted remainingFraction (0) + future resetTime must still win over sibling 100% live model
  includeSummary = false;
  delete summary.remainingFraction;
  summary.resetTime = at(83);
  live.remainingFraction = 1;
  await store.refreshQuota(true);
  assert.equal(store.quota[0].windows['5h'].remaining, 0);
  assert.equal(store.quota[0].windows['5h'].resetAt, at(83));
});

test('Risk #0: renderer-rpc-adapter physically blocks RetrieveUserQuotaSummary & GetUserStatus preserves WeakMap cache + isUsingLocalGeminiApiKey', async () => {
  assert.throws(() => buildRendererRpcExpression('RetrieveUserQuotaSummary', {}), /Unsupported renderer RPC method: RetrieveUserQuotaSummary/);

  const futureReset = { seconds: BigInt(Math.floor(Date.parse('2026-12-15T03:00:00Z') / 1000)), nanos: 0 };
  let unrelatedReads = 0;
  const unrelatedProvider = {
    memoizedProps: {
      value: {
        core: {
          get cloudCodeService() {
            unrelatedReads += 1;
            return {};
          },
        },
      },
    },
  };
  let statusCalls = 0;
  let apiKeyFlag = false;
  const ls = {
    async getUserStatus() {
      statusCalls += 1;
      return {
        userStatus: {
          email: 'v239-passive@example.com',
          isUsingLocalGeminiApiKey: apiKeyFlag,
          cascadeModelConfigData: {
            clientModelConfigs: [
              { label: 'Gemini 4 Neon', modelOrAlias: { model: 'MODEL_GEMINI_4_NEON' }, quotaInfo: { remainingFraction: 0.74, resetTime: futureReset } },
            ],
          },
        },
      };
    },
    getCascadeTrajectory() {},
  };
  const lsProvider = { memoizedProps: { value: ls } };
  unrelatedProvider.sibling = lsProvider;
  const root = { '__reactContainer$test': { child: unrelatedProvider } };
  const context = vm.createContext({
    document: { getElementById: () => root },
    WeakMap,
    WeakRef: globalThis.WeakRef,
    Set,
    Map,
    Date,
    Object,
    Array,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
  });
  context.window = context;
  context.globalThis = context;

  const r1 = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', {}), context);
  assert.equal(r1.ok, true, r1.error);
  const norm1 = normalizeRendererUserStatus(r1.data);
  assert.equal(norm1.userStatus.isUsingLocalGeminiApiKey, false);
  const unrelatedAfterScan = unrelatedReads;

  apiKeyFlag = true;
  const r2 = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', {}), context);
  assert.equal(r2.ok, true);
  assert.equal(unrelatedReads, unrelatedAfterScan, 'WeakRef cache must avoid scanning unrelated Fiber nodes on repeat polls');
  assert.equal(normalizeRendererUserStatus(r2.data).userStatus.isUsingLocalGeminiApiKey, true);
  assert.equal(statusCalls, 2);
});

const UNIFIED_GEMINI_POOL = {
  id: 'gemini',
  name: 'Gemini Models',
  description:
    'Models within this group: Gemini 4 Neon, Gemini 4 Carbon, Gemini 4 Argon, Gemini 4 Hydrogen, Orchestrator (Neon), Orchestrator (Carbon), Orchestrator (Argon), Gemini 3.8 Flash',
  windows: {
    '5h': { available: true, id: 'gemini-5h', remaining: 0.78, resetAt: '2026-11-28T18:00:00.000Z' },
    weekly: { available: true, id: 'gemini-weekly', remaining: 0.64, resetAt: '2026-12-03T00:00:00.000Z' },
  },
};

const CLAUDE_POOL = {
  id: 'claude',
  name: 'Claude / GPT',
  description: 'Models within this group: Claude Opus 4.6, Claude Sonnet 4.6, GPT-OSS',
  windows: {
    '5h': { available: true, id: 'claude-5h', remaining: 0.91, resetAt: '2026-11-28T18:00:00.000Z' },
    weekly: { available: true, id: 'claude-weekly', remaining: 0.88, resetAt: '2026-12-03T00:00:00.000Z' },
  },
};

test('quotaGroupKind & qKind unify Gemini, Neon, Carbon, Hydrogen, Orchestrator & legacy Argon into official Gemini + Claude dual pools', () => {
  assert.equal(usageCore.quotaGroupKind(UNIFIED_GEMINI_POOL), 'gemini');
  assert.equal(usageCore.quotaGroupLabel(UNIFIED_GEMINI_POOL, 'en'), 'Gemini');
  assert.equal(usageCore.quotaGroupLabel(UNIFIED_GEMINI_POOL, 'zh-CN'), 'Gemini');
  assert.equal(inlineMod.qKind(UNIFIED_GEMINI_POOL), 'gemini');

  const geminiPro = {
    id: 'gemini-pro',
    name: 'Gemini Pro',
    description: 'Models within this group: Gemini 4 Carbon, Gemini 4 Neon',
    windows: { '5h': { available: true, id: 'gemini-pro-5h', remaining: 0.5 } },
  };
  const geminiFlash = {
    groupId: 'gemini-flash',
    label: 'Gemini Flash',
    description: 'Models within this group: Gemini 3.8 Flash',
    fiveHour: { available: true, id: 'gemini-flash-5h', remaining: 0.9 },
  };
  const legacyArgonPool = {
    id: 'gemini-argon-wtu',
    name: 'Gemini (Argon)',
    windows: { weekly: { available: true, id: 'gemini-argon-wtu-weekly', remaining: 0.4 } },
  };
  assert.equal(usageCore.quotaGroupKind(geminiPro), 'gemini');
  assert.equal(usageCore.quotaGroupLabel(geminiPro, 'en'), 'Gemini');
  assert.equal(inlineMod.qKind(geminiPro), 'gemini');
  assert.equal(usageCore.quotaGroupKind(geminiFlash), 'gemini');
  assert.equal(inlineMod.qKind(geminiFlash), 'gemini');
  assert.equal(usageCore.quotaGroupKind(legacyArgonPool), 'gemini');
  assert.equal(usageCore.quotaGroupLabel(legacyArgonPool, 'en'), 'Gemini');
  assert.equal(inlineMod.qKind(legacyArgonPool), 'gemini');
});

test('quotaGroupKind & qKind classify Gemini family variants and Claude / GPT across id/groupId/name/label/window.id', () => {
  assert.equal(usageCore.quotaGroupKind(CLAUDE_POOL), 'claude');
  assert.equal(usageCore.quotaGroupLabel(CLAUDE_POOL, 'en'), 'Claude / GPT');
  assert.equal(inlineMod.qKind(CLAUDE_POOL), 'claude');

  const neonByWindow = {
    id: 'group-2',
    name: 'Quota Group 3',
    windows: { weekly: { available: true, id: 'gemini-neon-weekly', remaining: 0.4 } },
  };
  const orchByLabel = {
    groupId: 'pool-a',
    label: 'Orchestrator (Carbon)',
    fiveHour: { available: true, id: 'pool-a-5h', remaining: 0.6 },
  };
  const claudeByDisplayName = {
    id: 'pool-b',
    displayName: 'Anthropic Claude',
  };
  assert.equal(usageCore.quotaGroupKind(neonByWindow), 'gemini');
  assert.equal(inlineMod.qKind(neonByWindow), 'gemini');
  assert.equal(usageCore.quotaGroupKind(orchByLabel), 'gemini');
  assert.equal(inlineMod.qKind(orchByLabel), 'gemini');
  assert.equal(usageCore.quotaGroupKind(claudeByDisplayName), 'claude');
  assert.equal(inlineMod.qKind(claudeByDisplayName), 'claude');
});

test('quotaGroupKind & qKind fall back to description only when explicit identifiers are missing or generic', () => {
  const genericUnified = {
    id: 'group-0',
    name: 'Quota Group 1',
    description: 'Models within this group: Gemini 4 Carbon, Gemini 4 Neon, Gemini 3.8 Flash',
  };
  assert.equal(usageCore.quotaGroupKind(genericUnified), 'gemini');
  assert.equal(usageCore.quotaGroupLabel(genericUnified, 'en'), 'Gemini');
  assert.equal(inlineMod.qKind(genericUnified), 'gemini');

  const generic3p = {
    id: '3p',
    name: 'Third-party Models',
    description: 'Models within this group: Claude Sonnet 4.6, GPT-5.2',
  };
  assert.equal(usageCore.quotaGroupKind(generic3p), 'claude');
  assert.equal(inlineMod.qKind(generic3p), 'claude');

  const genericOrchDesc = {
    id: 'group-9',
    name: 'Special Pool',
    description: 'Orchestrator (Argon) and Gemini models',
  };
  assert.equal(usageCore.quotaGroupKind(genericOrchDesc), 'gemini');
  assert.equal(inlineMod.qKind(genericOrchDesc), 'gemini');

  assert.equal(usageCore.quotaGroupKind(null), 'other');
  assert.equal(usageCore.quotaGroupKind({ id: 'custom-pool', name: 'Custom Pool' }), 'other');
  assert.equal(inlineMod.qKind(null), 'other');
  assert.equal(inlineMod.qKind({ id: 'custom-pool', name: 'Custom Pool' }), 'other');
});

test('chooseQuotaGroup & chooseQuotaGroupFallback unify Gemini, Neon, Carbon, Orchestrator & legacy Argon into official Gemini + Claude dual pools', () => {
  const unifiedGroups = [CLAUDE_POOL, UNIFIED_GEMINI_POOL];
  assert.equal(usageCore.chooseQuotaGroup(unifiedGroups, 'Gemini 4 Carbon (High)')?.id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(unifiedGroups, 'Gemini 4 Neon (XHigh)')?.id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(unifiedGroups, 'Gemini 4 Argon (High)')?.id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(unifiedGroups, 'Orchestrator (Argon)')?.id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(unifiedGroups, 'Claude Opus 4.6')?.id, 'claude');
  assert.equal(inlineMod.chooseQuotaGroupFallback(unifiedGroups, 'Gemini 4 Carbon (High)')?.id, 'gemini');
  assert.equal(inlineMod.chooseQuotaGroupFallback(unifiedGroups, 'Gemini 4 Argon (High)')?.id, 'gemini');
  assert.equal(inlineMod.chooseQuotaGroupFallback(unifiedGroups, 'Orchestrator (Argon)')?.id, 'gemini');
  assert.equal(inlineMod.chooseQuotaGroupFallback(unifiedGroups, 'Claude Opus 4.6')?.id, 'claude');
});

test('inline-fallback preserves Wave P3-D delta cache markers alongside quota classification fix', () => {
  const src = fs.readFileSync(path.join(ROOT, 'vendor', 'pulse-dashboard', 'inline-fallback.js'), 'utf8');
  assert.ok(src.includes('__agPrismMetricsLast'), 'Wave P3-D __agPrismMetricsLast delta cache must remain intact');
  assert.ok(src.includes('unchanged'), 'Wave P3-D unchanged short-circuit must remain intact');
  assert.equal(/\.\s*innerHTML\s*=/.test(src), false, 'inline-fallback.js must keep 0 innerHTML writes');
  assert.equal(/:has\(/.test(src), false, 'inline-fallback.js must keep 0 :has() selectors');
});

test('usageCore.quotaRemaining & chooseQuotaGroup handle expired resetAt and Neon/Orchestrator models', () => {
  const now = Date.parse('2026-12-06T02:00:00.000Z');
  assert.equal(
    usageCore.quotaRemaining({ available: true, remaining: 0.42, expired: false, resetAt: '2026-12-06T01:55:00.000Z' }, now),
    1,
    'Expired ISO resetAt must resolve remaining quota to 1 even when stale snapshot had expired:false'
  );
  assert.equal(
    usageCore.quotaRemaining({ available: true, remaining: 0.42, expired: false, resetAt: now - 5000 }, now),
    1,
    'Expired epoch resetAt must resolve remaining quota to 1'
  );
  assert.equal(
    usageCore.quotaRemaining({ available: true, remaining: 0.64, expired: false, resetAt: '2026-12-06T05:00:00.000Z' }, now),
    0.64
  );

  const unifiedGroups = [CLAUDE_POOL, UNIFIED_GEMINI_POOL];
  assert.equal(usageCore.chooseQuotaGroup(unifiedGroups, 'Gemini 4 Neon (High)')?.id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(unifiedGroups, 'Orchestrator (Neon)')?.id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(unifiedGroups, 'Orchestrator (Carbon)')?.id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(unifiedGroups, 'Orchestrator (Argon)')?.id, 'gemini');
  assert.equal(inlineMod.chooseQuotaGroupFallback(unifiedGroups, 'Orchestrator (Neon)')?.id, 'gemini');
  assert.equal(inlineMod.chooseQuotaGroupFallback(unifiedGroups, 'Orchestrator (Argon)')?.id, 'gemini');
});

test('MetricsStore.refreshQuota uses passive GetUserStatus only (0 forceRefresh / 0 RetrieveUserQuotaSummary), tracks live expiration, and exposes isUsingLocalGeminiApiKey', async (t) => {
  const { MetricsStore } = await import('../vendor/pulse-dashboard/sidecars/panel/store.mjs');
  const calls = [];
  const realNow = Date.now;
  let clock = Date.parse('2026-12-06T01:00:00.000Z');
  Date.now = () => clock;
  t.after(() => { Date.now = realNow; });

  let phase = 'beforeReset';
  const store = new MetricsStore({
    async discover() { return { pid: 1, mode: 'renderer-proxy' }; },
    async call(method, body) {
      calls.push({ method, body: body || {} });
      if (method === 'GetUserStatus') {
        if (phase === 'localApiKey') {
          return { userStatus: { email: 'api@example.test', isUsingLocalGeminiApiKey: true, cascadeModelConfigData: { clientModelConfigs: [] } } };
        }
        const remaining = phase === 'afterReset' ? 1 : 0.48;
        const resetTime = phase === 'afterReset' ? '2026-12-13T01:00:30.000Z' : '2026-12-06T01:00:30.000Z';
        return {
          userStatus: {
            email: 'quota-sync@example.test',
            cascadeModelConfigData: {
              clientModelConfigs: [{ label: 'Gemini 4 Neon', modelOrAlias: { model: 'MODEL_GEMINI_4_NEON' }, quotaInfo: { remainingFraction: remaining, window: 'weekly', resetTime } }],
            },
          },
        };
      }
      return {};
    },
  }, { background: null, transcripts: null });
  t.after(() => store.dispose());

  // 1) Initial passive GetUserStatus fetch sends {} (zero forceRefresh, zero RetrieveUserQuotaSummary)
  await store.refreshQuota(false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'GetUserStatus');
  assert.equal(calls[0].body.forceRefresh, undefined);
  assert.equal(store.quota[0].windows.weekly.remaining, 0.48);
  assert.equal(store.quota[0].windows.weekly.expired, false);

  // 2) Inside 60s TTL & before resetAt -> 0 extra RPCs
  clock += 10_000;
  await store.refreshQuota(false);
  assert.equal(calls.length, 1);

  // 3) Advance past resetAt (within 60s TTL!) -> refreshes once passively, and keeps elapsed resetAt marked expired when still stale
  phase = 'staleAfterReset';
  clock += 25_000; // 01:00:35Z > 01:00:30Z
  await store.refreshQuota(false);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].body.forceRefresh, undefined);
  assert.equal(store.quota[0].windows.weekly.expired, true);

  // 4) Subsequent poll inside 60s cooldown does NOT hammer GetUserStatus
  clock += 5_000;
  await store.refreshQuota(false);
  assert.equal(calls.length, 2, 'resetDue cooldown must prevent repeated GetUserStatus hammering inside 60s');
  assert.equal(store.quota[0].windows.weekly.expired, true, 'Live TTL check must mark elapsed resetAt as expired');

  // 5) Once 60s cooldown passes, fresh resetDue succeeds cleanly
  phase = 'afterReset';
  clock += 60_000;
  await store.refreshQuota(false);
  assert.equal(calls.length, 3);
  assert.equal(store.quota[0].windows.weekly.remaining, 1);
  assert.equal(store.quota[0].windows.weekly.expired, false);

  // 6) isUsingLocalGeminiApiKey propagates into snapshot() without entering degraded quota state
  phase = 'localApiKey';
  await store.refreshQuota(true);
  const snap = await store.snapshot({ selectLatest: false });
  assert.equal(snap.isUsingLocalGeminiApiKey, true);
  assert.equal(snap.connection, 'live');
  assert.deepEqual(snap.groups, []);
});

test('MetricsStore.refreshQuota backs off on GetUserStatus failures without hammering, while allowing force=true recovery', async (t) => {
  const { MetricsStore } = await import('../vendor/pulse-dashboard/sidecars/panel/store.mjs');
  const realNow = Date.now;
  let clock = Date.parse('2026-12-06T02:00:00.000Z');
  Date.now = () => clock;
  t.after(() => { Date.now = realNow; });

  let statusCalls = 0;
  let shouldFail = true;
  const store = new MetricsStore({
    async discover() { return { pid: 1 }; },
    async call(method) {
      if (method === 'GetUserStatus') {
        statusCalls += 1;
        if (shouldFail) throw new Error('upstream_unavailable');
        return { userStatus: { email: 'backoff@example.test' } };
      }
      if (method === 'RetrieveUserQuotaSummary') {
        return { response: { groups: [] } };
      }
      return {};
    },
  }, { background: null, transcripts: null });
  t.after(() => store.dispose());

  await assert.rejects(() => store.refreshQuota(false), /upstream_unavailable/);
  assert.equal(statusCalls, 1);

  // Inside 5s initial backoff: non-forced calls must not hit GetUserStatus
  clock += 2_000;
  await assert.rejects(() => store.refreshQuota(false), /upstream_unavailable/);
  assert.equal(statusCalls, 1, 'Non-forced refresh inside failure cooldown must not hammer GetUserStatus');

  // After 5s backoff expires: non-forced call retries and recovers cleanly
  shouldFail = false;
  clock += 3_500;
  await store.refreshQuota(false);
  assert.equal(statusCalls, 2, 'After cooldown elapses, GetUserStatus must retry and recover');
});

test('PR #411 placeholder skip & isUsingLocalGeminiApiKey 11-locale notice in capsule-skin, pulse-vial-bridge & home-studio-panel (0 CJK leaks)', async () => {
  const { fallbackQuotaFromUserStatus } = await import('../vendor/pulse-dashboard/sidecars/panel/store.mjs');
  const skinMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'capsule-skin.js'));
  const speedCardMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'telemetry-speed-card.js'));
  const bridgeMod = require(path.join(ROOT, 'pulse-vial-bridge.js'));
  const i18nLocales = require(path.join(ROOT, 'i18n-locales.js'));
  const homeStudioPanel = require(path.join(ROOT, 'home-studio-panel.js'));

  // 1) PR #411: unpopulated zero-fraction placeholder { remainingFraction: 0, resetTime: null, remainingAmount: undefined } is skipped,
  //    while real zero quota (with resetTime) and positive quota are retained
  const now = Date.parse('2026-12-11T18:00:00.000Z');
  const future5h = new Date(now + 4 * 3600_000).toISOString();
  const futureWeek = new Date(now + 4 * 86400_000).toISOString();
  const parsed = fallbackQuotaFromUserStatus({
    userStatus: {
      cascadeModelConfigData: {
        clientModelConfigs: [
          { label: 'Gemini 4 Neon', modelOrAlias: { model: 'MODEL_GEMINI_4_NEON' }, quotaInfo: { remainingFraction: 0 } },
          { label: 'Gemini 4 Carbon', modelOrAlias: { model: 'MODEL_GEMINI_4_CARBON' }, quotaInfo: { remainingFraction: 0.82, resetTime: futureWeek } },
          { label: 'Claude Opus 4.6', modelOrAlias: { model: 'MODEL_CLAUDE_OPUS_4_6' }, quotaInfo: { remainingFraction: 0, resetTime: future5h } },
        ],
      },
    },
  }, now);
  const gemGroup = parsed.find((g) => g.id === 'gemini');
  const claudeGroup = parsed.find((g) => g.id === 'claude');
  assert.equal(gemGroup?.windows?.weekly?.remaining, 0.82, 'Unpopulated zero placeholder must not override valid Gemini pool');
  assert.equal(claudeGroup?.windows?.['5h']?.remaining, 0, 'Exhausted pool with valid resetTime must remain 0%');

  // 2) All 11 locales carry apiKeyHint in capsule-skin & localApiKeyHint in i18n-locales with strict 0 Han chars in non-CJK locales
  const ALL_11 = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  const NON_CJK = new Set(['en', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
  const HAN_RE = /[\u4E00-\u9FFF]/;
  const fsMod = require('node:fs');
  const homePanelSrc = fsMod.readFileSync(path.join(ROOT, 'home-studio-panel.js'), 'utf8');
  const studioFbMap = Object.fromEntries(
    homePanelSrc.match(/`zh-CN\|[\s\S]*?pt-BR\|[^`]+`/)[0].slice(1, -1).split('\n').map((s) => {
      const parts = s.split('|');
      return [parts[0], parts.at(-1)];
    })
  );
  for (const lang of ALL_11) {
    const fbHint = skinMod.FB_I18N?.[lang]?.apiKeyHint;
    const uiHint = studioFbMap[lang];
    assert.ok(fbHint && fbHint.length >= 12, `capsule-skin FB_I18N apiKeyHint missing for ${lang}`);
    assert.ok(uiHint && uiHint.length >= 12, `home-studio-panel STUDIO_FB localApiKeyHint missing for ${lang}`);
    if (NON_CJK.has(lang)) {
      assert.equal(HAN_RE.test(fbHint), false, `capsule-skin apiKeyHint leaked Han chars in ${lang}`);
      assert.equal(HAN_RE.test(uiHint), false, `home-studio-panel localApiKeyHint leaked Han chars in ${lang}`);
    }
  }

  // 3) pulse-vial-bridge + capsule-skin renders #context-note[data-ag-ak="1"] when snapshot has isUsingLocalGeminiApiKey: true
  {
    const mkMini = (tag) => {
      const el = {
        tagName: String(tag || 'DIV').toUpperCase(),
        id: '',
        className: '',
        hidden: false,
        _txt: '',
        attrs: new Map(),
        children: [],
        parentElement: null,
        parentNode: null,
        shadowRoot: null,
        style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; }, getPropertyValue(k) { return this[k] || ''; } },
        setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'id') this.id = String(v); if (k === 'class') this.className = String(v); },
        getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; },
        hasAttribute(k) { return this.attrs.has(k); },
        removeAttribute(k) { this.attrs.delete(k); if (k === 'id') this.id = ''; if (k === 'class') this.className = ''; },
        addEventListener() {},
        removeEventListener() {},
        appendChild(ch) { if (ch) { ch.parentElement = this; ch.parentNode = this; this.children.push(ch); } return ch; },
        insertBefore(ch, ref) { if (ch) { ch.parentElement = this; ch.parentNode = this; const i = this.children.indexOf(ref); if (i >= 0) this.children.splice(i, 0, ch); else this.children.push(ch); } return ch; },
        remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((x) => x !== this); this.parentElement = this.parentNode = null; },
        get firstChild() { return this.children[0] || null; },
        get firstElementChild() { return this.children[0] || null; },
        get isConnected() { return true; },
        get textContent() { return this.children.length ? this._txt + this.children.map((c) => c.textContent).join('') : this._txt; },
        set textContent(v) { this._txt = String(v ?? ''); this.children = []; },
        attachShadow() {
          const sr = mkMini('#SHADOW');
          sr.host = this;
          this.shadowRoot = sr;
          return sr;
        },
        querySelectorAll(sel) {
          const out = [];
          const walk = (x) => {
            for (const c of x.children) {
              const hit = sel.split(',').some((p) => {
                p = p.trim();
                if (!p) return false;
                if (p.startsWith('#')) return c.id === p.slice(1);
                if (p.startsWith('.')) return c.className.split(/\s+/).includes(p.slice(1).split('[')[0]);
                const m = p.match(/^\[([a-z0-9_-]+)(?:=["']?([^"'\]]*)["']?)?\]$/i);
                if (m) return c.hasAttribute(m[1]) && (m[2] === undefined || c.getAttribute(m[1]) === m[2]);
                return false;
              });
              if (hit) out.push(c);
              walk(c);
            }
          };
          walk(this);
          return out;
        },
        querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
        getElementById(id) { return this.querySelector('#' + id); },
      };
      return el;
    };
    const fakeDoc = {
      documentElement: mkMini('html'),
      body: mkMini('body'),
      createElement: (t) => mkMini(t),
      getElementById: (id) => fakeDoc.body.getElementById(id),
      querySelectorAll: (s) => fakeDoc.body.querySelectorAll(s),
      querySelector: (s) => fakeDoc.body.querySelector(s),
      addEventListener() {},
      removeEventListener() {},
    };
    fakeDoc.documentElement.setAttribute('data-ag-cs-lang', 'en');
    const domParts = skinMod.createFallbackDom(fakeDoc, { id: 'ag-prism-pulse-bar', 'data-ag-prism-fallback': '1', 'data-ag-prism-pulse-bar': 'true' }, skinMod.FB_I18N.en);
    fakeDoc.body.appendChild(domParts.host);
    const apiSnap = {
      connection: 'live',
      isUsingLocalGeminiApiKey: true,
      groups: [],
      speed: { model: 'Gemini 4 Neon', context: { usedTokens: 12000, maxTokens: 512000, usedFraction: 0.023 } },
    };
    const fakeWin = {
      document: fakeDoc,
      __agCsTelemetrySpeedCard: speedCardMod,
      __agPrismCapsuleSkin: skinMod,
      __agPrismMetricsBridge: {
        getMetrics: async () => apiSnap,
        getLatestSnapshot: () => apiSnap,
      },
      __agPrismTelemetry: {
        getBars: () => [domParts.host],
        getActiveBar: () => domParts.host,
        getSnapshotForBar: () => apiSnap,
      },
    };
    const bridge = bridgeMod.mountPulseVialBridge({ win: fakeWin, doc: fakeDoc, autoPoll: false });
    try {
      await bridge.sync();
      const noteEl = domParts.sr.getElementById('context-note');
      assert.ok(noteEl);
      assert.equal(noteEl.hidden, false);
      assert.equal(noteEl.getAttribute('data-ag-ak'), '1');
      assert.equal(noteEl.textContent, skinMod.FB_I18N.en.apiKeyHint);
    } finally {
      bridge.destroy();
    }
  }

  // 4) home-studio-panel renders .ag-cs-quota-apikey-note on Quotas tab when isUsingLocalGeminiApiKey: true
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLs = globalThis.localStorage;
  try {
    const mkNode = (tag) => {
      const n = {
        tagName: String(tag || 'DIV').toUpperCase(),
        className: '',
        id: '',
        _txt: '',
        attrs: new Map(),
        children: [],
        parentElement: null,
        style: { setProperty() {} },
        setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'id') this.id = String(v); if (k === 'class') this.className = String(v); },
        getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; },
        removeAttribute(k) { this.attrs.delete(k); },
        addEventListener(ev, fn) { if (ev === 'click') this._onClick = fn; },
        click() { this._onClick?.(); },
        appendChild(ch) { if (ch) { ch.parentElement = this; this.children.push(ch); } return ch; },
        insertBefore(ch, ref) { if (ch) { ch.parentElement = this; const i = this.children.indexOf(ref); if (i >= 0) this.children.splice(i, 0, ch); else this.children.push(ch); } return ch; },
        removeChild(ch) { this.children = this.children.filter((x) => x !== ch); return ch; },
        get previousSibling() { const a = this.parentElement?.children || []; const i = a.indexOf(this); return i > 0 ? a[i - 1] : null; },
        get nextSibling() { const a = this.parentElement?.children || []; const i = a.indexOf(this); return i >= 0 && i + 1 < a.length ? a[i + 1] : null; },
        get isConnected() { let c = this; while (c) { if (c === root || c === head) return true; c = c.parentElement; } return false; },
        get textContent() { return this.children.length ? this._txt + this.children.map((c) => c.textContent).join('') : this._txt; },
        set textContent(v) { this._txt = String(v ?? ''); this.children = []; },
        querySelectorAll(sel) {
          const out = [];
          const m = sel.match(/^\[([a-z0-9_-]+)=["']?([^"'\]]*)["']?\]$/i);
          const walk = (x) => {
            if (sel.startsWith('.') && x.className.split(/\s+/).includes(sel.slice(1))) out.push(x);
            else if (m && x.getAttribute(m[1]) === m[2]) out.push(x);
            for (const c of x.children) walk(c);
          };
          walk(this);
          return out;
        },
        querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      };
      return n;
    };
    const root = mkNode('div');
    const home = mkNode('div');
    home.className = 'agy-home';
    const greeting = mkNode('div');
    greeting.setAttribute('data-testid', 'home-greeting');
    home.appendChild(greeting);
    root.appendChild(home);
    const head = mkNode('head');
    root.appendChild(head);
    const mockDoc = {
      documentElement: mkNode('html'),
      head,
      body: root,
      createElement: (t) => mkNode(t),
      getElementById: (id) => {
        const findId = (x) => { if (x.id === id) return x; for (const c of x.children || []) { const r = findId(c); if (r) return r; } return null; };
        return findId(root);
      },
      querySelector: (s) => (s === '.agy-home' ? home : root.querySelector(s)),
      querySelectorAll: (s) => root.querySelectorAll(s),
    };
    globalThis.document = mockDoc;
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    globalThis.window = {
      document: mockDoc,
      agPulseHost: {
        getMetrics: async () => ({ connection: 'live', isUsingLocalGeminiApiKey: true, groups: [] }),
      },
    };
    const ctl = homeStudioPanel.createHomeStudioPanelController({
      usageCore,
      storageUsageCacheKey: 'test:apikey:quotas',
      isDestroyed: () => false,
      getHomeLayout: () => 'studio',
      getLang: () => 'fr',
      uiText: (l) => i18nLocales.getUiStrings(l),
      getDisplayName: () => 'Dev',
      ensureHooks: () => null,
      canMountRealCanvas: () => false,
      setAttrIfChanged: (el, k, v) => el?.setAttribute?.(k, v),
      runGuardedMut: (fn) => fn(),
    });
    ctl.renderHomePanel(true);
    mockDoc.querySelector('[data-tab="quotas"]')?.click();
    await ctl.refreshLiveTelemetrySnapshot(true);
    await new Promise((r) => setTimeout(r, 20));
    const apiNote = mockDoc.querySelector('.ag-cs-quota-apikey-note');
    assert.ok(apiNote, 'Home Studio Quotas tab must render .ag-cs-quota-apikey-note when isUsingLocalGeminiApiKey is true');
    assert.equal(apiNote.getAttribute('data-local-api-key'), '1');
    assert.equal(apiNote.textContent, studioFbMap.fr);
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.localStorage = prevLs;
  }
});

test('Fix 2 regression: passive Redux modelQuotaApi.queries extraction via GetUserStatus, normalizer preservation & MetricsStore fallback', async (t) => {
  const { MetricsStore } = await import('../vendor/pulse-dashboard/sidecars/panel/store.mjs');
  const now = Date.parse('2026-12-12T04:00:00.000Z');
  const future5h = new Date(now + 4 * 3600_000);
  const futureWeek = new Date(now + 5 * 86400_000);

  // 1) Pure in-memory Redux store read inside GetUserStatus (0 retrieveUserQuotaSummary / 0 network calls, safe Date & BigInt)
  let getStatusCalls = 0;
  const reduxStore = {
    getState: () => ({
      modelQuotaApi: {
        queries: {
          'getOtherStuff(undefined)': {
            status: 'fulfilled',
            endpointName: 'getOtherStuff',
            fulfilledTimeStamp: now + 9999,
            data: { groups: [{ displayName: 'Wrong Pool', buckets: [{ bucketId: 'other-5h', window: '5h', remainingFraction: 0.1 }] }] },
          },
          'getModelQuota(undefined)': {
            status: 'fulfilled',
            endpointName: 'getModelQuota',
            fulfilledTimeStamp: now,
            data: {
              groups: [
                {
                  displayName: 'Gemini Models',
                  description: 'Gemini 4 Neon, Gemini 4 Carbon',
                  buckets: [
                    { bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.78, resetTime: future5h, disabled: false },
                    { bucketId: 'gemini-weekly', window: 'weekly', remaining: { case: 'remainingFraction', value: 0.41 }, remainingAmount: 250n, resetTime: { seconds: BigInt(Math.floor(futureWeek.getTime() / 1000)), nanos: 0 }, disabled: false },
                  ],
                },
                {
                  displayName: 'Claude / GPT',
                  description: 'Claude Sonnet 4.6',
                  buckets: [
                    { bucketId: 'claude-5h', window: '5h', remainingFraction: 0.91, resetTime: future5h.toISOString(), disabled: false },
                    { bucketId: 'claude-weekly', window: 'weekly', remainingFraction: 0.63, resetTime: futureWeek, disabled: false },
                  ],
                },
              ],
            },
          },
        },
      },
    }),
  };
  const anchorEl = {
    __reactFiber$anchor: {
      memoizedProps: {},
      dependencies: { firstContext: { memoizedValue: { store: reduxStore }, next: null } },
      return: null,
    },
  };
  const lsMock = {
    getUserStatus: async () => {
      getStatusCalls += 1;
      return {
        userStatus: {
          email: 'redux-quota@example.test',
          cascadeModelConfigData: {
            clientModelConfigs: [
              { label: 'Gemini 4 Carbon (High)', modelId: 'gemini-4-carbon-high', modelOrAlias: { choice: { case: 'model', value: 1427 } }, quotaInfo: { remainingFraction: 0.78, resetTime: future5h.toISOString() } },
            ],
          },
        },
      };
    },
    getCascadeTrajectory: async () => ({}),
  };
  const rootEl = { __reactContainer$q: { memoizedProps: { value: lsMock }, child: null, sibling: null } };
  const sandbox = vm.createContext({
    document: {
      getElementById: (id) => (id === 'root' ? rootEl : null),
      querySelectorAll: () => [anchorEl],
    },
    WeakRef: globalThis.WeakRef,
    Promise,
  });
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const rpcRes = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', {}), sandbox);
  assert.equal(rpcRes.ok, true);
  assert.equal(getStatusCalls, 1);
  assert.doesNotThrow(() => JSON.stringify(rpcRes), 'Serialized GetUserStatus payload must contain 0 BigInt / Date errors');
  assert.equal(rpcRes.data.quotaSummary?.groups?.length, 2);

  // 2) normalizeRendererUserStatus preserves quotaSummary cleanly and omits when absent
  const normalized = normalizeRendererUserStatus(rpcRes.data);
  assert.equal(normalized.quotaSummary?.groups?.length, 2);
  assert.equal(normalized.quotaSummary.groups[0].buckets[1].remainingFraction, 0.41);
  assert.equal(normalized.quotaSummary.groups[0].buckets[1].remainingAmount, '250');
  assert.equal(normalized.quotaSummary.groups[0].buckets[1].resetTime, futureWeek.toISOString());
  assert.equal(normalizeRendererUserStatus({ userStatus: { email: 'plain@example.test' } }).quotaSummary, undefined);

  // 3) MetricsStore.refreshQuota() restores 5h + weekly from quotaSummary & falls back to fallbackQuotaFromUserStatus when absent/invalid
  let mode = 'withSummary';
  const store = new MetricsStore({
    async discover() { return { pid: 1, mode: 'renderer-proxy' }; },
    async call(method) {
      if (method !== 'GetUserStatus') return {};
      if (mode === 'withSummary') return normalized;
      if (mode === 'invalidSummary') {
        return {
          userStatus: normalized.userStatus,
          quotaSummary: { groups: [{ displayName: 'Empty', buckets: [] }] },
        };
      }
      return { userStatus: normalized.userStatus };
    },
  }, { background: null, transcripts: null });
  t.after(() => store.dispose());

  await store.refreshQuota(true);
  const gem = store.quota.find((g) => g.id === 'gemini');
  assert.equal(gem?.windows?.['5h']?.remaining, 0.78);
  assert.equal(gem?.windows?.weekly?.available, true);
  assert.equal(gem?.windows?.weekly?.remaining, 0.41);

  mode = 'invalidSummary';
  await store.refreshQuota(true);
  assert.equal(store.quota[0]?.windows?.['5h']?.remaining, 0.78, 'Empty-bucket quotaSummary must smoothly fall back to fallbackQuotaFromUserStatus');
  assert.equal(store.quota[0]?.windows?.weekly?.available, false);

  mode = 'noSummary';
  await store.refreshQuota(true);
  assert.equal(store.quota[0]?.windows?.['5h']?.remaining, 0.78);
  assert.equal(store.quota[0]?.windows?.weekly?.available, false);
});

test('v2.40.0 consumption-driven quota sync: 0 idle calls, 300s cooldown, timestamp winner over stale Redux, email clear & 5h/weekly split freshness merge', async (t) => {
  const { MetricsStore } = await import('../vendor/pulse-dashboard/sidecars/panel/store.mjs');
  const future5h = '2026-12-12T09:00:00.000Z';
  const futureWeek = '2026-12-17T00:00:00.000Z';
  let fakeNow = Date.parse('2026-12-12T04:00:00.000Z');
  let queriesState = {};
  let summaryReads = 0;
  const trajSummariesState = new Proxy({}, { ownKeys() { summaryReads++; return []; } });
  let currentEmail = 'cold@example.test';
  let live5hFrac = 0.89;
  let nextCloudWeeklyFrac = 0.52;
  let nextCloud5hFrac = 0.89;
  let visState = 'visible';
  const cloudCalls = [];

  const reduxStore = {
    getState: () => ({
      modelQuotaApi: { queries: queriesState },
      trajectorySummaries: { summaries: trajSummariesState },
    }),
  };
  const anchorEl = {
    __reactFiber$cold: {
      memoizedProps: {
        value: {
          core: {
            cloudCodeService: {
              async retrieveUserQuotaSummary(arg) {
                cloudCalls.push(arg);
                return {
                  groups: [
                    {
                      displayName: 'Gemini Models',
                      description: 'Gemini 4 Neon, Gemini 4 Carbon',
                      buckets: [
                        { bucketId: 'gemini-5h', window: '5h', remainingFraction: nextCloud5hFrac, resetTime: future5h, disabled: false },
                        { bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: nextCloudWeeklyFrac, resetTime: futureWeek, disabled: false },
                      ],
                    },
                  ],
                };
              },
            },
          },
        },
      },
      dependencies: { firstContext: { memoizedValue: { store: reduxStore }, next: null } },
      return: null,
    },
  };
  const lsMock = {
    getUserStatus: async () => ({
      userStatus: {
        email: currentEmail,
        cascadeModelConfigData: {
          clientModelConfigs: [
            { label: 'Gemini 4 Neon', modelId: 'gemini-4-neon', quotaInfo: { remainingFraction: live5hFrac, resetTime: future5h, window: '5h' } },
          ],
        },
      },
    }),
    getCascadeTrajectory: async () => ({}),
  };
  const rootEl = { __reactContainer$cold: { memoizedProps: { value: lsMock }, child: null, sibling: null } };
  const FakeDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : [fakeNow])); }
    static now() { return fakeNow; }
    static parse(s) { return Date.parse(s); }
  };
  const docMock = {
    get visibilityState() { return visState; },
    getElementById: (id) => (id === 'root' ? rootEl : null),
    querySelectorAll: () => [anchorEl],
  };
  const sandbox = vm.createContext({
    document: docMock,
    WeakRef: globalThis.WeakRef,
    Date: FakeDate,
    Promise,
  });
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  // 0) Opt-in passive mode (passiveQuotaOnly: true): strictly 0 retrieveUserQuotaSummary calls even on cold start
  const r0 = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', { passiveQuotaOnly: true }), sandbox);
  assert.equal(r0.ok, true);
  assert.equal(summaryReads, 0, 'passive quota must not scan conversations');
  assert.deepEqual(cloudCalls, [], 'Opt-in passive GetUserStatus (passiveQuotaOnly: true) must emit 0 retrieveUserQuotaSummary calls');
  assert.equal(r0.data.quotaSummary, undefined);

  // 1) Default mode (passiveQuotaOnly omitted -> false) cold start (empty queries): triggers cloudCodeService.retrieveUserQuotaSummary(false) once
  const r1 = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', {}), sandbox);
  assert.equal(r1.ok, true);
  assert.deepEqual(cloudCalls, [false]);
  assert.equal(r1.data.quotaSummary?.groups?.[0]?.buckets?.[1]?.remainingFraction, 0.52);
  assert.equal(r1.data.quotaSummaryAt, fakeNow);

  // 2) Idle before reset boundary (2h later, no 5h consumption, no trajectory progress): strictly 0 extra calls!
  fakeNow += 2 * 3600_000;
  const r2 = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', { passiveQuotaOnly: false }), sandbox);
  assert.equal(r2.ok, true);
  assert.deepEqual(cloudCalls, [false], 'Idle window with no consumption must emit 0 retrieveUserQuotaSummary calls');
  assert.equal(r2.data.quotaSummary?.groups?.[0]?.buckets?.[1]?.remainingFraction, 0.52);

  // 2b) Crossing minResetMs refreshes once with retrieveUserQuotaSummary(false)
  fakeNow += 4 * 3600_000; // 10:00Z crosses future5h=09:00Z
  nextCloudWeeklyFrac = 0.50;
  const r2Reset = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', { passiveQuotaOnly: false }), sandbox);
  assert.equal(r2Reset.ok, true);
  assert.deepEqual(cloudCalls, [false, false], 'Crossing minResetMs must trigger 1 refresh');
  assert.equal(r2Reset.data.quotaSummary?.groups?.[0]?.buckets?.[1]?.remainingFraction, 0.5);

  // 3) Hidden tab + consumption does NOT call cloudCodeService until foreground visible
  fakeNow += 400_000;
  visState = 'hidden';
  live5hFrac = 0.72;
  nextCloud5hFrac = 0.72;
  nextCloudWeeklyFrac = 0.44;
  const r3Hidden = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', { passiveQuotaOnly: false }), sandbox);
  assert.deepEqual(cloudCalls, [false, false], 'Hidden window must make 0 retrieveUserQuotaSummary calls');
  assert.equal(r3Hidden.ok, true);

  // 4) Foreground visible + consumption + >=300s triggers passive false fetch and updates weekly
  visState = 'visible';
  const r4Consumed = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', { passiveQuotaOnly: false }), sandbox);
  assert.deepEqual(cloudCalls, [false, false, false]);
  assert.equal(r4Consumed.data.quotaSummary?.groups?.[0]?.buckets?.[1]?.remainingFraction, 0.44);

  // 5) Stale Redux zombie snapshot (older fulfilledTimeStamp than lazy.at) NEVER overwrites fresher lazy summary,
  // and MetricsStore splits 5h freshness from live GetUserStatus while keeping weekly from cooled summaryQuota
  const staleRxAt = fakeNow - 600_000;
  queriesState = {
    'getModelQuota(undefined)': {
      status: 'fulfilled',
      endpointName: 'getModelQuota',
      fulfilledTimeStamp: staleRxAt,
      data: {
        groups: [
          {
            displayName: 'Gemini Models',
            buckets: [
              { bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.99, resetTime: future5h, disabled: false },
              { bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.28, resetTime: futureWeek, disabled: false },
            ],
          },
        ],
      },
    },
  };
  fakeNow += 60_000; // still within 300s cooldown; live 5h changes to 0.65
  live5hFrac = 0.65;
  const r5 = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', { passiveQuotaOnly: false }), sandbox);
  assert.deepEqual(cloudCalls, [false, false, false]);
  assert.equal(r5.data.quotaSummary?.groups?.[0]?.buckets?.[1]?.remainingFraction, 0.44, 'Older Redux snapshot must never overwrite fresher lazy summary');

  const norm5 = normalizeRendererUserStatus(r5.data);
  const splitStore = new MetricsStore({
    async discover() { return { pid: 1, mode: 'renderer-proxy' }; },
    async call(method) { return method === 'GetUserStatus' ? norm5 : {}; },
  }, { background: null, transcripts: null });
  t.after(() => splitStore.dispose());
  const origDateNow = Date.now;
  Date.now = () => fakeNow;
  try {
    await splitStore.refreshQuota(true);
  } finally {
    Date.now = origDateNow;
  }
  const gemSplit = splitStore.quota.find((g) => g.id === 'gemini');
  assert.equal(gemSplit?.windows?.['5h']?.remaining, 0.65, 'Live GetUserStatus 5h must override stale cached summary 5h');
  assert.equal(gemSplit?.windows?.weekly?.remaining, 0.44, 'Weekly must stay from fresher cached quotaSummary');

  // 6) Newer manual View Usage in Redux (rx.at > lazy.at) wins immediately with 0 extra calls
  fakeNow += 400_000;
  queriesState['getModelQuota(undefined)'].fulfilledTimeStamp = fakeNow;
  queriesState['getModelQuota(undefined)'].data.groups[0].buckets[1].remainingFraction = 0.91;
  const r6 = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', { passiveQuotaOnly: false }), sandbox);
  assert.deepEqual(cloudCalls, [false, false, false]);
  assert.equal(r6.data.quotaSummary?.groups?.[0]?.buckets?.[1]?.remainingFraction, 0.91);

  // 7) Account switch clears lazy cache immediately
  currentEmail = 'other@example.test';
  nextCloudWeeklyFrac = 0.77;
  fakeNow += 400_000;
  const passive = () => vm.runInContext(buildRendererRpcExpression('GetUserStatus', { passiveQuotaOnly: true }), sandbox);
  assert.equal(sandbox.__agPrismLazyQuota, undefined, 'account cache must stay private');
  assert.equal((await passive()).data.quotaSummary, undefined, 'ignore previous account Redux snapshot');
  delete queriesState['getModelQuota(undefined)'].fulfilledTimeStamp;
  assert.equal((await passive()).data.quotaSummary, undefined, 'do not reuse an undated snapshot on subsequent reads');
  queriesState['getModelQuota(undefined)'].fulfilledTimeStamp = fakeNow;
  assert.equal((await passive()).data.quotaSummary?.groups?.[0]?.buckets?.[1]?.remainingFraction, 0.91,
    'accept a snapshot refreshed in the exact millisecond of the switch');
  currentEmail = 'next@example.test';
  fakeNow++;
  queriesState = {};
  const r7 = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', { passiveQuotaOnly: false }), sandbox);
  assert.deepEqual(cloudCalls, [false, false, false, false]);
  assert.equal(r7.data.quotaSummary?.groups?.[0]?.buckets?.[1]?.remainingFraction, 0.77);
});

test('A0 ①+②: canonical quota pool dedup (3p + claude -> single claude), live override of stale 100% weekly/5h & syncQuotaGroups dedup', async (t) => {
  const { MetricsStore, fallbackQuotaFromUserStatus } = await import('../vendor/pulse-dashboard/sidecars/panel/store.mjs');
  const speedCardMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'telemetry-speed-card.js'));
  const schemaMod = require(path.join(ROOT, 'src', 'config', 'schema.cjs'));
  const exampleCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.example.json'), 'utf8'));
  assert.equal(schemaMod.CONFIG_SCHEMA.telemetryPassiveQuotaOnly.default, false);
  assert.equal(exampleCfg.telemetryPassiveQuotaOnly, false);

  const now = Date.parse('2026-12-14T08:00:00.000Z');
  const origNow = Date.now;
  Date.now = () => now;
  t.after(() => { Date.now = origNow; });

  const reset5h = '2026-12-14T12:00:00.000Z';
  const resetWeek = '2026-12-20T00:00:00.000Z';
  const newerWeek = '2026-12-27T00:00:00.000Z';

  // 1) fallbackQuotaFromUserStatus matches infix/suffix 3p and third-party labels into single claude pool
  const fb = fallbackQuotaFromUserStatus({
    userStatus: {
      cascadeModelConfigData: {
        clientModelConfigs: [
          { label: 'Model 3P', modelId: 'pool-3p', quotaInfo: { remainingFraction: 0.72, window: '5h', resetTime: reset5h } },
          { label: 'Third-Party Weekly', modelId: 'third-party-wk', quotaInfo: { remainingFraction: 0.72, window: 'weekly', resetTime: resetWeek } },
          { label: 'Gemini 4 Neon', modelId: 'gemini-4-neon', quotaInfo: { remainingFraction: 0.85, window: '5h', resetTime: reset5h } },
        ],
      },
    },
  }, now);
  assert.deepEqual(fb.map((g) => g.id).sort(), ['claude', 'gemini']);
  assert.equal(fb.find((g) => g.id === 'claude')?.name, 'Claude / GPT');
  assert.equal(fb.find((g) => g.id === 'claude')?.windows?.weekly?.remaining, 0.72);

  // 2) Cached quotaSummary with '3p' (100%) + live GetUserStatus 'claude' (0.72) merge into ONE 'claude' group and live overrides stale 1.0
  let scenario = 'cached100';
  const store = new MetricsStore({
    async discover() { return { pid: 1, mode: 'renderer-proxy' }; },
    async call(method) {
      if (method !== 'GetUserStatus') return {};
      if (scenario === 'freshDup') {
        return {
          userStatus: { email: 'dedup@example.test', cascadeModelConfigData: { clientModelConfigs: [] } },
          quotaSummaryAt: now,
          quotaSummary: {
            groups: [
              { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.8, resetTime: reset5h }] },
              { displayName: '3P Models', buckets: [{ bucketId: '3p-5h', window: '5h', remainingFraction: 0.9, resetTime: reset5h }] },
              { displayName: 'Claude / GPT', buckets: [{ bucketId: 'claude-5h', window: '5h', remainingFraction: 0.72, resetTime: reset5h }, { bucketId: 'claude-weekly', window: 'weekly', remainingFraction: 0.65, resetTime: resetWeek }] },
            ],
          },
        };
      }
      if (scenario === 'newerReset') {
        return {
          userStatus: {
            email: 'dedup@example.test',
            cascadeModelConfigData: {
              clientModelConfigs: [
                { label: 'Claude Sonnet', modelId: 'claude-sonnet', quotaInfo: { remainingFraction: 0.95, window: 'weekly', resetTime: newerWeek } },
              ],
            },
          },
          quotaSummaryAt: now - 60_000,
          quotaSummary: {
            groups: [
              { displayName: 'Third-party Models', buckets: [{ bucketId: '3p-weekly', window: 'weekly', remainingFraction: 0.4, resetTime: resetWeek }] },
            ],
          },
        };
      }
      return {
        userStatus: {
          email: 'dedup@example.test',
          cascadeModelConfigData: {
            clientModelConfigs: [
              { label: 'Gemini 4 Neon', modelId: 'gemini-4-neon', quotaInfo: { remainingFraction: 0.88, window: '5h', resetTime: reset5h } },
              { label: 'Claude Opus 4.6', modelId: 'claude-opus-4-6', quotaInfo: { remainingFraction: 0.72, window: '5h', resetTime: reset5h } },
              { label: 'Claude Opus 4.6', modelId: 'claude-opus-4-6', quotaInfo: { remainingFraction: 0.72, window: 'weekly', resetTime: resetWeek } },
            ],
          },
        },
        quotaSummaryAt: now - 60_000,
        quotaSummary: {
          groups: [
            { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 1.0, resetTime: reset5h }, { bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.61, resetTime: resetWeek }] },
            { displayName: 'Third-party Models', buckets: [{ bucketId: '3p-5h', window: '5h', remainingFraction: 1.0, resetTime: reset5h }, { bucketId: '3p-weekly', window: 'weekly', remainingFraction: 1.0, resetTime: resetWeek }] },
          ],
        },
      };
    },
  }, { background: null, transcripts: null });
  t.after(() => store.dispose());

  await store.refreshQuota(true);
  assert.deepEqual(store.quota.map((g) => g.id), ['gemini', 'claude']);
  const claude = store.quota.find((g) => g.id === 'claude');
  const gem = store.quota.find((g) => g.id === 'gemini');
  assert.equal(claude.name, 'Claude / GPT');
  assert.equal(claude.windows['5h'].remaining, 0.72, 'Live GetUserStatus 5h must override stale cached 100%');
  assert.equal(claude.windows.weekly.remaining, 0.72, 'Live GetUserStatus weekly must override stale cached 100%');
  assert.equal(gem.windows['5h'].remaining, 0.88);
  assert.equal(gem.windows.weekly.remaining, 0.61, 'Cached weekly preserved when live lacks weekly');

  scenario = 'newerReset';
  await store.refreshQuota(true);
  assert.equal(store.quota.length, 1);
  assert.equal(store.quota[0].id, 'claude');
  assert.equal(store.quota[0].windows.weekly.remaining, 0.95, 'Newer live resetAt must win over older cached weekly');

  scenario = 'freshDup';
  await store.refreshQuota(true);
  assert.deepEqual(store.quota.map((g) => g.id), ['gemini', 'claude']);
  assert.equal(store.quota.find((g) => g.id === 'claude')?.windows?.['5h']?.remaining, 0.72);
  assert.equal(store.quota.find((g) => g.id === 'claude')?.windows?.weekly?.remaining, 0.65);

  // 3) syncQuotaGroups in telemetry-speed-card.js deduplicates both incoming & cached legacy '3p' + 'claude'
  const qBox = { q: null };
  const mergedIncoming = speedCardMod.syncQuotaGroups({
    quotaContext: 'ctx-1',
    quotaUpdatedAt: '2026-12-14T08:00:00.000Z',
    groups: [
      { id: 'gemini', name: 'Gemini Models', windows: { '5h': { available: true, id: 'gemini-5h', remaining: 0.9, resetAt: reset5h } } },
      { id: '3p', name: 'Third-party Models', windows: { '5h': { available: true, id: '3p-5h', remaining: 1.0, resetAt: reset5h }, weekly: { available: true, id: '3p-weekly', remaining: 0.55, resetAt: resetWeek } } },
      { id: 'claude', name: 'Claude / GPT', windows: { '5h': { available: true, id: 'claude-5h', remaining: 0.72, resetAt: reset5h } } },
    ],
  }, qBox, true);
  assert.deepEqual(mergedIncoming.groups.map((g) => g.id), ['gemini', 'claude']);
  assert.equal(mergedIncoming.groups[1].name, 'Claude / GPT');
  assert.equal(mergedIncoming.groups[1].windows['5h'].remaining, 0.72);
  assert.equal(mergedIncoming.groups[1].windows.weekly.remaining, 0.55);

  // Pre-seeded dirty Map cache box.qg also deduplicates on return
  const dirtyMapBox = new Map();
  dirtyMapBox.quotaContext = 'ctx-2';
  dirtyMapBox.qg = {
    qt: now + 5000,
    iso: '2026-12-14T08:00:05.000Z',
    gs: [
      { id: '3p', name: 'Third-party', windows: { weekly: { available: true, id: '3p-weekly', remaining: 1.0, resetAt: resetWeek } } },
      { id: 'claude', name: 'Claude / GPT', windows: { weekly: { available: true, id: 'claude-weekly', remaining: 0.42, resetAt: resetWeek } } },
    ],
  };
  const fromDirtyCache = speedCardMod.syncQuotaGroups({ quotaContext: 'ctx-2', quotaUpdatedAt: '2026-12-14T08:00:00.000Z', groups: [] }, dirtyMapBox, false);
  assert.equal(fromDirtyCache.groups.length, 1);
  assert.equal(fromDirtyCache.groups[0].id, 'claude');
  assert.equal(fromDirtyCache.groups[0].windows.weekly.remaining, 0.42);
});

test('A1+A2+P2: remote summaries error propagation, heavy rollup live metadata fetch, heavy scope/client skip steps & renderer GM projection', async (t) => {
  const { createScopedRendererClient, HEAVY_TRAJECTORY_DB_BYTES } = await import('../src/daemon/telemetry-scope.mjs');
  const { resolveHeavyTrajectoryRollupRecord } = await import('../src/daemon/telemetry-rollup-helpers.mjs');
  const { AntigravityClient } = await import('../vendor/pulse-dashboard/sidecars/panel/client.mjs');

  const heavyCid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const slowCid = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const stepHeavyCid = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const gmSample1 = { stepIndices: [0], chatModel: { modelDisplayName: 'Gemini 4 Neon', usage: { inputTokens: '100', outputTokens: '50' }, chatStartMetadata: { createdAt: '2026-12-14T07:00:00.000Z' } } };
  const gmSample2 = { stepIndices: [1], chatModel: { modelDisplayName: 'Gemini 4 Neon', usage: { inputTokens: '200', outputTokens: '80' }, chatStartMetadata: { createdAt: '2026-12-14T07:05:00.000Z' } } };

  // A1: remote GetAllCascadeTrajectories rejects with original error (no ReferenceError on rpcStartedAt/cid)
  const telErrMock = {
    _scopedSummariesCache: new Map(),
    _scopedSummariesInFlight: new Map(),
    invokeRendererLsRpc: async () => { throw new Error('remote_summaries_boom'); },
  };
  const remoteClient = createScopedRendererClient(telErrMock, { pageId: 'p1' }, 'ssh:devbox', { strictEntry: true });
  await assert.rejects(() => remoteClient.call('GetAllCascadeTrajectories', {}), /remote_summaries_boom/);
  assert.equal(telErrMock._scopedSummariesInFlight.size, 0, 'In-flight entry must be cleaned up on rejection');

  // A2 (telemetry-scope): heavy trajectory fetches PeekContextState + paginated GM (includeMessages:false), keeps steps:[]
  const scopeCalls = [];
  const telHeavyMock = {
    _disableHeavyDiskStat: true,
    _scopedTrajCache: new Map(),
    _scopedTrajInFlight: new Map(),
    invokeRendererLsRpc: async (method, body) => {
      scopeCalls.push({ method, body });
      if (method === 'PeekContextState') return { status: 'CASCADE_RUN_STATUS_IDLE', stepCount: 120, contextWindowUsage: { estimatedTokensUsed: 5000 } };
      if (method === 'GetCascadeTrajectoryGeneratorMetadata') {
        assert.equal(body.includeMessages, false);
        if (body.generatorMetadataOffset === 0) return { generatorMetadata: [gmSample1], numTotalGeneratorMetadata: 2, numTotalSteps: 120 };
        return { generatorMetadata: [gmSample2], numTotalGeneratorMetadata: 2, numTotalSteps: 120 };
      }
      throw new Error(`unexpected ${method}`);
    },
  };
  const heavyScopeClient = createScopedRendererClient(telHeavyMock, { pageId: 'p1' }, 'local', { strictEntry: true });
  const scopeTraj = await heavyScopeClient.trajectory(heavyCid, { dbSize: HEAVY_TRAJECTORY_DB_BYTES + 1024 });
  assert.equal(scopeTraj.heavyCircuitOpen, true);
  assert.deepEqual(scopeTraj.trajectory.steps, []);
  assert.equal(scopeTraj.trajectory.generatorMetadata.length, 2);
  assert.equal(scopeCalls.some((c) => c.method === 'GetCascadeTrajectory'), false);

  // A2 (resolveHeavyTrajectoryRollupRecord): stale diskHit is NOT frozen when metadata is returned; matching empty/error falls back cleanly
  const staleDiskHit = { stepCount: 50, record: { stepCount: 50, calls: 1, days: { '2026-12-14': { calls: 1, total: 100 } } } };
  const liveHeavyRes = await resolveHeavyTrajectoryRollupRecord({
    id: heavyCid,
    client: {
      call: async (method, body) => {
        if (method === 'PeekContextState') return { stepCount: 120 };
        if (method === 'GetCascadeTrajectoryGeneratorMetadata') {
          return body.generatorMetadataOffset === 0
            ? { generatorMetadata: [gmSample1], numTotalGeneratorMetadata: 2, numTotalSteps: 120 }
            : { generatorMetadata: [gmSample2], numTotalGeneratorMetadata: 2, numTotalSteps: 120 };
        }
        return {};
      },
    },
    usageCore,
    diskHit: staleDiskHit,
    sanitizeUsageRecord: (_id, rec) => ({ ...rec }),
    summaryStub: { stepCount: 120 },
    stepCount: 120,
    isForkConv: false,
    effSubagent: false,
    effParentId: '',
    workspace: 'demo',
    diskMeta: { dbSize: HEAVY_TRAJECTORY_DB_BYTES + 1024, dbMtimeSec: 1700000000 },
  });
  assert.equal(liveHeavyRes.heavyCircuitOpen, true);
  assert.equal(liveHeavyRes.record.calls, 2, 'Live GM metadata must produce updated calls count instead of stale diskHit');

  const fallbackRes = await resolveHeavyTrajectoryRollupRecord({
    id: heavyCid,
    client: {
      call: async (method) => {
        if (method === 'PeekContextState') return { stepCount: 50 };
        throw new Error('gm_unavailable');
      },
    },
    usageCore,
    diskHit: staleDiskHit,
    sanitizeUsageRecord: (_id, rec) => ({ ...rec }),
    summaryStub: { stepCount: 50 },
    stepCount: 50,
    isForkConv: false,
    effSubagent: false,
    effParentId: '',
    workspace: 'demo',
    diskMeta: { dbSize: HEAVY_TRAJECTORY_DB_BYTES + 1024, dbMtimeSec: 1700000000 },
  });
  assert.equal(fallbackRes.record.calls, 1, 'Matching diskHit stepCount must be reused when GM throws');

  // P2 (client.mjs): skips GetCascadeTrajectory on >50MB, heavyCircuitOpen, stepCount>=2000, and slow RPC >1200ms
  let fakeClock = 1000;
  const p2Calls = [];
  const p2Client = new AntigravityClient({
    now: () => fakeClock,
    rendererRpc: async (method, body) => {
      p2Calls.push({ method, body });
      if (method === 'Probe') return { available: true };
      if (method === 'PeekContextState') return { status: 'IDLE', stepCount: body.cascadeId === stepHeavyCid ? 2500 : 120 };
      if (method === 'GetCascadeTrajectoryGeneratorMetadata') {
        assert.equal(body.includeMessages, false);
        if (body.generatorMetadataOffset === 0) return { generatorMetadata: [gmSample1], numTotalGeneratorMetadata: 2, numTotalSteps: 120 };
        return { generatorMetadata: [gmSample2], numTotalGeneratorMetadata: 2, numTotalSteps: 120 };
      }
      if (method === 'GetCascadeTrajectory') {
        if (body.cascadeId === slowCid) fakeClock += 1500;
        return { status: 'IDLE', numTotalSteps: 40, trajectory: { cascadeId: body.cascadeId, steps: [{}], generatorMetadata: [gmSample1] } };
      }
      return {};
    },
  });
  t.after(() => p2Client.dispose());

  const p2Heavy = await p2Client.trajectory(heavyCid, { dbSize: HEAVY_TRAJECTORY_DB_BYTES + 1 });
  assert.equal(p2Heavy.heavyCircuitOpen, true);
  assert.deepEqual(p2Heavy.trajectory.steps, []);
  assert.equal(p2Heavy.trajectory.generatorMetadata.length, 2);
  assert.equal(p2Calls.some((c) => c.method === 'GetCascadeTrajectory'), false);

  const p2StepHeavy = await p2Client.trajectory(stepHeavyCid, { summary: { stepCount: 2500 } });
  assert.equal(p2StepHeavy.heavyCircuitOpen, true);
  assert.deepEqual(p2StepHeavy.trajectory.steps, []);
  assert.equal(p2Calls.some((c) => c.method === 'GetCascadeTrajectory'), false);

  // _fetchMetadataOnly on heavy trajectory must NOT recurse into GetCascadeTrajectory
  const p2MetaOnly = await p2Client._fetchMetadataOnly(heavyCid);
  assert.equal(p2MetaOnly.numTotalGeneratorMetadata, 2);
  assert.equal(p2Calls.some((c) => c.method === 'GetCascadeTrajectory'), false);

  // Slow RPC trips circuit so second call skips GetCascadeTrajectory
  await p2Client.trajectory(slowCid, {});
  assert.equal(p2Calls.filter((c) => c.method === 'GetCascadeTrajectory' && c.body.cascadeId === slowCid).length, 1);
  const p2Slow2 = await p2Client.trajectory(slowCid, { force: true });
  assert.equal(p2Slow2.heavyCircuitOpen, true);
  assert.equal(p2Calls.filter((c) => c.method === 'GetCascadeTrajectory' && c.body.cascadeId === slowCid).length, 1);

  // Renderer RPC adapter supports GetCascadeTrajectoryGeneratorMetadata (includeMessages:false, strips text/secrets)
  const gmSandbox = vm.createContext({
    document: {
      getElementById: (id) => (id === 'root' ? {
        __reactContainer$gm: {
          memoizedProps: {
            value: {
              getUserStatus: async () => ({}),
              getCascadeTrajectory: async () => ({}),
              getCascadeTrajectoryGeneratorMetadata: async (arg) => {
                assert.equal(arg.includeMessages, false);
                return {
                  numTotalGeneratorMetadata: 1,
                  numTotalSteps: 10,
                  generatorMetadata: [{
                    stepIndices: [0],
                    chatModel: {
                      modelDisplayName: 'Gemini 4 Neon',
                      usage: { inputTokens: 120n, outputTokens: 30n, secretText: 'must_strip' },
                    },
                  }],
                };
              },
            },
          },
          child: null,
          sibling: null,
        },
      } : null),
      querySelectorAll: () => [],
    },
    WeakRef: globalThis.WeakRef,
    Promise,
  });
  gmSandbox.window = gmSandbox;
  gmSandbox.globalThis = gmSandbox;
  const gmRes = await vm.runInContext(buildRendererRpcExpression('GetCascadeTrajectoryGeneratorMetadata', { cascadeId: heavyCid, generatorMetadataOffset: 0 }), gmSandbox);
  assert.equal(gmRes.ok, true);
  assert.equal(gmRes.data.numTotalSteps, 10);
  assert.equal(gmRes.data.generatorMetadata[0].chatModel.usage.inputTokens, '120');
  assert.equal(gmRes.data.generatorMetadata[0].chatModel.usage.secretText, undefined);
});

test('Issue #443: GetUserStatus resetTime fallback classifies >6h (e.g. 8h) as weekly and <=6h (e.g. 4h) as 5h', async (t) => {
  const { MetricsStore } = await import('../vendor/pulse-dashboard/sidecars/panel/store.mjs');
  const realNow = Date.now;
  const baseNow = Date.parse('2026-12-15T00:00:00.000Z');
  Date.now = () => baseNow;
  t.after(() => { Date.now = realNow; });

  const store = new MetricsStore({
    async discover() { return { pid: 1, mode: 'renderer-proxy' }; },
    async call(method) {
      if (method === 'GetUserStatus') {
        return {
          userStatus: {
            email: 'issue-443@example.test',
            cascadeModelConfigData: {
              clientModelConfigs: [
                {
                  label: 'Gemini 4 Neon',
                  modelOrAlias: { model: 'MODEL_GEMINI_4_NEON' },
                  quotaInfo: { remainingFraction: 0.62, resetTime: new Date(baseNow + 8 * 3600 * 1000).toISOString() },
                },
                {
                  label: 'Claude Opus 4.6',
                  modelOrAlias: { model: 'MODEL_CLAUDE_4_6_OPUS' },
                  quotaInfo: { remainingFraction: 0.45, resetTime: new Date(baseNow + 4 * 3600 * 1000).toISOString() },
                },
              ],
            },
          },
        };
      }
      return {};
    },
  }, { background: null, transcripts: null });
  t.after(() => store.dispose());

  await store.refreshQuota(true);
  const gem = store.quota.find((g) => g.id === 'gemini');
  const claude = store.quota.find((g) => g.id === 'claude');
  assert.equal(gem?.windows?.weekly?.remaining, 0.62, '8h resetTime (>6h) must classify as weekly');
  assert.equal(gem?.windows?.['5h']?.available, false);
  assert.equal(claude?.windows?.['5h']?.remaining, 0.45, '4h resetTime (<=6h) must classify as 5h');
  assert.equal(claude?.windows?.weekly?.available, false);
});

test('Official Antigravity 2.41.3+ manual quota force-refresh stays isolated from passive paths & obeys 60s guard cooldown', async (t) => {
  const vm = await import('node:vm');
  const { AntigravityClient } = await import('../vendor/pulse-dashboard/sidecars/panel/client.mjs');
  const { MetricsStore } = await import('../vendor/pulse-dashboard/sidecars/panel/store.mjs');
  const { QuotaForceRefreshGuard } = await import('../src/daemon/quota-guard.mjs');
  const { buildRendererRpcExpression, normalizeRendererUserStatus } = await import('../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs');

  let fakeNow = Date.parse('2026-12-18T00:00:00.000Z');
  const origDateNow = Date.now;
  Date.now = () => fakeNow;
  t.after(() => { Date.now = origDateNow; });

  let email = 'manual-quota@example.test';
  let isUsingLocalApiKey = false;
  let hostVersion = '2.41.3';
  const rpcLog = [];

  const mkGroups = (rem5h, remWeek) => ([
    {
      displayName: 'Claude',
      buckets: [
        { bucketId: 'claude-5h', window: '5h', remainingFraction: rem5h, resetTime: new Date(fakeNow + 2 * 3600_000).toISOString() },
        { bucketId: 'claude-weekly', window: 'weekly', remainingFraction: remWeek, resetTime: new Date(fakeNow + 48 * 3600_000).toISOString() },
      ],
    },
  ]);

  const anchorEl = {
    __reactFiber$manual: {
      memoizedProps: {
        value: {
          core: {
            cloudCodeService: {
              retrieveUserQuotaSummary: async (arg) => {
                rpcLog.push({ op: 'retrieveUserQuotaSummary', arg });
                assert.equal(typeof arg, 'boolean', '2.41.3+ cloudCodeService.retrieveUserQuotaSummary takes boolean, never object');
                return { groups: mkGroups(arg ? 0.77 : 0.88, arg ? 0.61 : 0.66) };
              },
            },
          },
        },
      },
      return: null,
    },
  };
  const FakeDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : [fakeNow])); }
    static now() { return fakeNow; }
    static parse(s) { return Date.parse(s); }
  };
  const sandbox = vm.createContext({
    document: {
      visibilityState: 'visible',
      getElementById: (id) => (id === 'root' ? {
        __reactContainer$manual: {
          memoizedProps: {
            value: {
              getUserStatus: async (arg) => {
                rpcLog.push({ op: 'getUserStatus', arg });
                if (hostVersion === '2.40.1') assert.equal(typeof arg, 'object');
                return {
                  userStatus: {
                    email,
                    isUsingLocalGeminiApiKey: isUsingLocalApiKey,
                    cascadeModelConfigData: {
                      clientModelConfigs: [
                        {
                          label: 'Claude Opus 4.6',
                          modelOrAlias: { model: 'MODEL_CLAUDE_4_6_OPUS' },
                          quotaInfo: { remainingFraction: rpcLog.length > 1 ? 0.77 : 0.88, resetTime: new Date(fakeNow + 2 * 3600_000).toISOString() },
                        },
                      ],
                    },
                  },
                };
              },
              getCascadeTrajectory: async () => ({}),
            },
          },
          child: null,
          sibling: null,
        },
      } : null),
      querySelectorAll: () => [anchorEl],
    },
    WeakRef: globalThis.WeakRef,
    Date: FakeDate,
    Promise,
  });
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const guard = new QuotaForceRefreshGuard({ cooldownMs: 60000, now: () => fakeNow });
  const client = new AntigravityClient({
    quotaGuard: guard,
    now: () => fakeNow,
    rendererRpc: async (method, body) => {
      const expr = buildRendererRpcExpression(method, body);
      const res = await vm.runInContext(expr, sandbox);
      if (!res?.ok) throw new Error(res?.error || 'rpc failed');
      return method === 'GetUserStatus' ? normalizeRendererUserStatus(res.data) : res.data;
    },
  });
  client.discover = async () => ({ pid: 99, mode: 'renderer-proxy', scopeKey: 'local' });

  const store = new MetricsStore(client, { background: null, transcripts: null });
  t.after(() => store.dispose());

  const plainLog = () => JSON.parse(JSON.stringify(rpcLog));
  // 1) Passive warmQuotaSnap path (quotaRefresh:true, NO manualQuotaForceRefresh) must NEVER pass forceRefresh:true or retrieveUserQuotaSummary(true)
  await store.snapshot({ quotaRefresh: true, selectLatest: false, includeConversations: false });
  assert.deepEqual(plainLog(), [
    { op: 'getUserStatus', arg: {} },
    { op: 'retrieveUserQuotaSummary', arg: false },
  ]);

  // 2) Trusted manual click sets manualQuotaForceRefresh:true -> passes { forceRefresh: true } & boolean true
  rpcLog.length = 0;
  fakeNow += 5000;
  const sManual1 = await store.snapshot({ force: true, quotaRefresh: true, manualQuotaForceRefresh: true, selectLatest: false, includeConversations: false });
  assert.deepEqual(plainLog(), [
    { op: 'getUserStatus', arg: { forceRefresh: true } },
    { op: 'retrieveUserQuotaSummary', arg: true },
  ]);
  assert.equal(sManual1.quotaCooldownMs, undefined);

  // 3) Second manual click inside 60s (<60s) downgrades cleanly to passive & reports quotaCooldownMs without issuing forceRefresh:true
  rpcLog.length = 0;
  fakeNow += 15000; // +20s total, still 45s left
  const sManual2 = await store.snapshot({ force: true, quotaRefresh: true, manualQuotaForceRefresh: true, selectLatest: false, includeConversations: false });
  assert.deepEqual(plainLog(), [
    { op: 'getUserStatus', arg: {} },
  ]);
  assert.ok(sManual2.quotaCooldownMs >= 44000 && sManual2.quotaCooldownMs <= 46000);

  // 4) Switching account resets cooldown immediately and permits forceRefresh:true inside 60s of prior account
  email = 'second-account@example.test';
  await store.snapshot({ force: true, quotaRefresh: false, selectLatest: false, includeConversations: false });
  rpcLog.length = 0;
  fakeNow += 1000;
  const sManual3 = await store.snapshot({ force: true, quotaRefresh: true, manualQuotaForceRefresh: true, selectLatest: false, includeConversations: false });
  assert.deepEqual(plainLog(), [
    { op: 'getUserStatus', arg: { forceRefresh: true } },
    { op: 'retrieveUserQuotaSummary', arg: true },
  ]);
  assert.equal(sManual3.quotaCooldownMs, undefined);

  // 5) passiveQuotaOnly or isUsingLocalGeminiApiKey never calls retrieveUserQuotaSummary(true)
  rpcLog.length = 0;
  isUsingLocalApiKey = true;
  fakeNow += 65000;
  const rLocalKey = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', { forceRefresh: true }), sandbox);
  assert.equal(rLocalKey.ok, true);
  assert.equal(rpcLog.some((c) => c.op === 'retrieveUserQuotaSummary'), false, 'Local Gemini API key must emit 0 retrieveUserQuotaSummary calls');

  isUsingLocalApiKey = false;
  rpcLog.length = 0;
  const rPassive = await vm.runInContext(buildRendererRpcExpression('GetUserStatus', { forceRefresh: true, passiveQuotaOnly: true }), sandbox);
  assert.equal(rPassive.ok, true);
  assert.deepEqual(plainLog(), [{ op: 'getUserStatus', arg: {} }]);

  // 6) Older host (<2.41.1) ignores extra props cleanly without throwing
  hostVersion = '2.40.1';
  rpcLog.length = 0;
  fakeNow += 65000;
  const sCompat = await store.snapshot({ force: true, quotaRefresh: true, manualQuotaForceRefresh: true, selectLatest: false, includeConversations: false });
  assert.equal(sCompat.connection, 'live');
});

test('Home Studio UI syncQuotaNow requires trusted event, isolates warmQuotaSnap, and shows cooldown badge', async () => {
  const { createRequire } = await import('node:module');
  const req = createRequire(import.meta.url);
  const { createHomeStudioPanelController } = req('../home-studio-panel.js');

  const calls = [];
  const listeners = new Map();
  const mkNode = (tag) => {
    const attrs = new Map(), ls = new Map(), children = [];
    const node = {
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      style: {},
      children,
      disabled: false,
      get firstChild() { return children[0] || null; },
      appendChild(c) { if (c) { c.parentElement = node; children.push(c); } return c; },
      insertBefore(c) { return this.appendChild(c); },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      removeAttribute(k) { attrs.delete(k); },
      remove() { this.parentElement?.removeChild?.(this); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      addEventListener(ev, fn) { if (!ls.has(ev)) ls.set(ev, []); ls.get(ev).push(fn); },
      dispatchEvent(ev) { for (const fn of ls.get(ev.type) || []) fn(ev); },
      querySelector(sel) {
        if (sel === '[data-testid="home-greeting"]') return greetingEl;
        const m = sel.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
        if (!m) return null;
        const stack = [...children];
        while (stack.length) {
          const cur = stack.shift();
          const val = cur.getAttribute?.(m[1]);
          if (val !== null && val !== undefined && (m[2] === undefined || val === m[2])) return cur;
          if (cur.children) stack.push(...cur.children);
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [], cls = sel.startsWith('.') ? sel.slice(1) : null, stack = [...children];
        while (stack.length) {
          const cur = stack.shift();
          if (cls && String(cur.className || '').split(/\s+/).includes(cls)) out.push(cur);
          if (cur.children) stack.push(...cur.children);
        }
        return out;
      },
      closest() { return null; },
      contains() { return false; },
    };
    return node;
  };

  const greetingEl = mkNode('div'), homeEl = mkNode('div'), bodyEl = mkNode('div'), headEl = mkNode('head');
  homeEl.className = 'agy-home';
  homeEl.appendChild(greetingEl);
  bodyEl.appendChild(homeEl);

  const origDoc = globalThis.document, origWin = globalThis.window;
  const fakeDoc = {
    head: headEl,
    body: bodyEl,
    documentElement: mkNode('html'),
    createElement: (t) => mkNode(t),
    createElementNS: (_ns, t) => mkNode(t),
    querySelector: (s) => (s === '.agy-home' ? homeEl : null),
    getElementById: () => null,
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    removeEventListener: (ev) => listeners.delete(ev),
  };
  let nextResp = {
    connection: 'live',
    quotaContext: 'local::acct1',
    groups: [{ id: 'claude', name: 'Claude', windows: { '5h': { available: true, remaining: 0.9, resetAt: new Date(Date.now() + 3600_000).toISOString() } } }],
  };
  const fakeWin = {
    agPulseHost: {
      getMetrics: async (reqBody) => {
        calls.push(reqBody);
        return nextResp;
      },
    },
  };
  globalThis.document = fakeDoc;
  globalThis.window = fakeWin;
  try {
    const usageCore = req('../usage-core.js');
    const ctl = createHomeStudioPanelController({
      usageCore,
      getHomeLayout: () => 'studio',
      getLang: () => 'en',
      uiText: () => ({}),
      getDisplayName: (m) => m,
      ensureHooks: () => {},
      canMountRealCanvas: () => false,
      setAttrIfChanged: () => {},
      runGuardedMut: (fn) => fn(),
    });
    ctl.renderHomePanel(true);

    // 1) Switching to Quotas tab warms passively -> manualQuotaForceRefresh must be absent
    const qTab = bodyEl.querySelector('[data-tab="quotas"]');
    assert.ok(qTab);
    qTab.dispatchEvent({ type: 'click', isTrusted: true });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].quotaRefresh, true);
    assert.equal(calls[0].manualQuotaForceRefresh, undefined);

    // 2) Untrusted synthetic click on Refresh button must NOT trigger a manual force refresh
    const rBtn0 = bodyEl.querySelectorAll('.ag-cs-quota-refresh')[0];
    assert.ok(rBtn0);
    rBtn0.dispatchEvent({ type: 'click', isTrusted: false });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(calls.length, 1, 'Untrusted click must not invoke getMetrics');

    // 3) Trusted click with backend cooldown response sets manualQuotaForceRefresh:true and shows cooldown badge without disabling after idle
    nextResp = { ...nextResp, quotaCooldownMs: 42000 };
    rBtn0.dispatchEvent({ type: 'click', isTrusted: true });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(calls.length, 2);
    assert.equal(calls[1].manualQuotaForceRefresh, true);
    const rBtn1 = bodyEl.querySelectorAll('.ag-cs-quota-refresh')[0];
    assert.ok(Number(rBtn1.getAttribute('data-quota-cooldown')) >= 40);
    assert.equal(rBtn1.disabled, false);

    ctl.dispose();
  } finally {
    globalThis.document = origDoc;
    globalThis.window = origWin;
  }
});

test('Gemini Helium (2He) classifies into unified Gemini quota pool across usage-keys, store, usage-core, speed-card, and capsule-skin', async () => {
  const { quotaModelFamily } = await import('../vendor/pulse-dashboard/sidecars/panel/usage-keys.mjs');
  const { fallbackQuotaFromUserStatus } = await import('../vendor/pulse-dashboard/sidecars/panel/store.mjs');
  const speedCard = require('../vendor/pulse-dashboard/telemetry-speed-card.js');

  assert.equal(quotaModelFamily('Gemini Helium (High)'), 'gemini');
  assert.equal(quotaModelFamily('gemini-helium-xhigh'), 'gemini');
  assert.equal(quotaModelFamily('Helium'), 'gemini');
  assert.equal(quotaModelFamily('Gemini 4 Argon (High)'), 'gemini');

  const futureIso = new Date(Date.now() + 3600_000).toISOString();
  const fbGroups = fallbackQuotaFromUserStatus({
    userStatus: {
      cascadeModelConfigData: {
        clientModelConfigs: [
          { label: 'Gemini Helium (High)', modelId: 'gemini-helium-high', quotaInfo: { remainingFraction: 0.82, resetTime: futureIso, window: '5h' } },
        ],
      },
    },
  });
  assert.equal(fbGroups.length, 1);
  assert.equal(fbGroups[0].id, 'gemini');
  assert.equal(fbGroups[0].name, 'Gemini');

  const groups = [
    { id: 'claude', name: 'Claude / GPT', windows: { '5h': { available: true, remaining: 0.5, resetAt: futureIso } } },
    { id: 'helium-5h', name: 'Helium', windows: { '5h': { available: true, remaining: 0.82, resetAt: futureIso } } },
  ];
  const normed = speedCard.syncQuotaGroups({ groups, quotaUpdatedAt: futureIso }, new Map(), true);
  assert.equal(normed.groups.find((g) => g.id === 'gemini')?.name, 'Gemini');

  assert.equal(usageCore.chooseQuotaGroup(normed.groups, 'Gemini Helium (Extra High)')?.id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(normed.groups, 'Helium')?.id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(normed.groups, 'Gemini 4 Argon')?.id, 'gemini');
  assert.equal(inlineMod.chooseQuotaGroupFallback(normed.groups, 'Gemini Helium (High)')?.id, 'gemini');
  assert.equal(inlineMod.chooseQuotaGroupFallback(normed.groups, 'Helium')?.id, 'gemini');
});
