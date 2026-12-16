// Upstream: ATtacK030130/antigrative-dashboard v0.9.1 (MIT License — Copyright (c) 2026 AG Pulse contributors)
// Integrated & adapted for Obsidian Prism under GPL-3.0-only compatibility terms.
// Pure transforms. No credentials, prompts, or message text enter the public result.
import { classifyRates, RATE_VERSION, RATE_REASONS } from './rate-quality.mjs';
import { firstValidIso, resolveContextMetrics, safeNonNegInt, isStepFailedOrCanceled, chatPromptTokens } from './context-resolver.mjs';
import { formatModelName, modelContextCapacity } from './context.mjs';
export function seconds(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value === 'string' && /^\d+(?:\.\d+)?s$/.test(value)) {
    const n = Number(value.slice(0, -1));
    return Number.isFinite(n) ? n : null;
  }
  if (value && typeof value === 'object') {
    if (value.seconds === undefined && value.nanos === undefined) return null;
    const whole = Number(value.seconds ?? 0), nanos = Number(value.nanos ?? 0);
    if (!Number.isSafeInteger(whole) || whole < 0 || !Number.isInteger(nanos) || nanos < 0 || nanos >= 1e9) return null;
    const n = whole + nanos / 1e9;
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  return null;
}

export function tokenCount(value) {
  if (typeof value === 'bigint') {
    if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    return Number(value);
  }
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value))) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function canonicalModelBase(raw) {
  let s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s.startsWith('ccs-')) {
    const idx = s.indexOf('--');
    if (idx > 0) s = s.slice(idx + 2);
  }
  const suffixRe = /(?:\s*\[\s*\d+(?:\.\d+)?\s*[km](?:-context)?\s*\]|\s*\((?:extra[\s_-]*high|x?high|medium|med|low|minimal|max|default|thinking)\)|[-_\s]+(?:extra[\s_-]*high|x?high|medium|med|low|minimal|max|default|thinking))$/i;
  let prev;
  do {
    prev = s;
    s = s.replace(suffixRe, '').trim();
  } while (s !== prev);
  return s.replace(/[^a-z0-9]+/g, ' ').trim();
}

const cleanStr = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 256) : '');
const QUOTA_KNOWN_RE = /gemini|claude|anthropic|sonnet|opus|haiku|gpt|openai|\bo[134]\b|codex|argon|neon|carbon|hydrogen|orchestrator|deepseek|minimax/i;

function modelFamilyOf(raw) {
  const s = (formatModelName(raw) || String(raw || '')).toLowerCase();
  if (!s) return '';
  if (/claude|anthropic|sonnet|opus|haiku/.test(s)) return 'claude';
  if (/gemini|orchestrator|neon|carbon|argon|hydrogen/.test(s)) return 'gemini';
  if (/gpt|openai|\bo[134]\b|codex/.test(s)) return 'openai';
  if (/deepseek/.test(s)) return 'deepseek';
  if (/minimax/.test(s)) return 'minimax';
  return '';
}

function normCompareBase(raw) {
  const s = cleanStr(raw).replace(/-\d{8}(?=$|\s|\[)/g, '').replace(/^model[-_]+(?!placeholder(?:[-_\s]|$))/i, '');
  if (!s) return '';
  return canonicalModelBase(formatModelName(s) || s);
}

const GRAY_ROUTE_SUFFIX_RE = /(?:^|[-_.])(?:tiered|canary|exp|preview|ab)(?:[-_.\d]|$)/i;
const TIERED_ROUTE_RE = /(?:^|[-_.])tiered(?:[-_.\d]|$)/i;
const NON_TIERED_GRAY_RE = /(?:^|[-_.])(?:canary|exp|preview|ab)(?:[-_.\d]|$)/i;
const FIXED_TIER_RE = /(?:^|[\s(_-])(?:minimal|low|medium|med|high|xhigh|extra[- ]?high|max)(?:$|[\s)_])/i;
const stripTiered = (raw) => String(raw || '').replace(/(?:^|[-_.\s])tiered(?=$|[-_.\d\s])/ig, '').trim();

function isKnownPublicEnum(knownModelEnums, modelEnum) {
  if (!knownModelEnums || !modelEnum) return true;
  if (knownModelEnums instanceof Set) return knownModelEnums.size === 0 || knownModelEnums.has(modelEnum);
  if (knownModelEnums instanceof Map) {
    if (knownModelEnums.size === 0) return true;
    if (knownModelEnums.has(modelEnum)) return true;
    for (const v of knownModelEnums.values()) if (v === modelEnum) return true;
    return false;
  }
  if (Array.isArray(knownModelEnums)) return knownModelEnums.length === 0 || knownModelEnums.includes(modelEnum);
  const vals = Object.values(knownModelEnums);
  return vals.length === 0 || vals.includes(modelEnum) || Object.hasOwn(knownModelEnums, modelEnum);
}

/** Zero-false-positive mismatch detector between UI-selected model and backend-routed model. */
export function detectRouteMismatch({ selectedModel = null, routedModel = null, modelEnum = null, knownModelEnums = null, customMetadata = null, apiProvider = null, requestedEnum = null } = {}) {
  const sel = cleanStr(selectedModel);
  const selFam = modelFamilyOf(sel);
  const routed = cleanStr(routedModel);
  const routedFam = modelFamilyOf(routed);
  const isStepGemini = routedFam === 'gemini' || (!routedFam && /GOOGLE_GEMINI/i.test(String(apiProvider || '')));
  if (
    selFam === 'gemini' &&
    !isStepGemini &&
    (customMetadata?.used_claude === 'true' || customMetadata?.used_claude === true || customMetadata?.used_non_gemini_model === 'true' || customMetadata?.used_non_gemini_model === true)
  ) {
    return true;
  }
  const enumStr = cleanStr(modelEnum);
  const hasExplicitFixedTier = Boolean(sel && FIXED_TIER_RE.test(sel));
  const isGenericSel = !sel || /^(?:auto|default|router|recommended|unknown|model #?\d+|\d+)$/i.test(sel);
  const baseWithTiered = (raw) => normCompareBase(!hasExplicitFixedTier ? stripTiered(raw) : raw);
  const selBase = baseWithTiered(sel);
  const routedBase = baseWithTiered(routed);
  const sameTieredBase = Boolean(
    isGenericSel ||
    !routedBase ||
    !selBase ||
    selBase === routedBase ||
    (selBase === 'gemini 4' && routedBase.startsWith('gemini 4 '))
  );
  const isAdaptiveTieredAllowed = Boolean(
    !hasExplicitFixedTier &&
    (!enumStr || !NON_TIERED_GRAY_RE.test(enumStr)) &&
    (!routed || !NON_TIERED_GRAY_RE.test(routed)) &&
    (!sel || !NON_TIERED_GRAY_RE.test(sel)) &&
    (TIERED_ROUTE_RE.test(routed) || TIERED_ROUTE_RE.test(enumStr)) &&
    (!selFam || !routedFam || selFam === routedFam) &&
    sameTieredBase
  );
  if (enumStr && !/^\d+$/.test(enumStr) && !isKnownPublicEnum(knownModelEnums, enumStr)) {
    const reqEnum = cleanStr(requestedEnum);
    const hasGray = Boolean(
      GRAY_ROUTE_SUFFIX_RE.test(enumStr) ||
      (routed && GRAY_ROUTE_SUFFIX_RE.test(routed)) ||
      (sel && GRAY_ROUTE_SUFFIX_RE.test(sel))
    );
    const matchesRequestOrNorm = Boolean(
      (reqEnum && !/^\d+$/.test(reqEnum) && reqEnum === enumStr) ||
      (normCompareBase(enumStr) &&
        normCompareBase(enumStr) === normCompareBase(routed) &&
        (!sel || normCompareBase(sel) === normCompareBase(routed)))
    );
    const secondaryGeminiEnumOk = Boolean(
      isStepGemini &&
      modelFamilyOf(enumStr) === 'gemini' &&
      (!selFam || selFam === 'gemini') &&
      !hasGray &&
      matchesRequestOrNorm
    );
    const enumTieredBase = baseWithTiered(enumStr);
    const enumFam = modelFamilyOf(enumStr);
    const adaptiveTieredEnumOk = Boolean(
      isAdaptiveTieredAllowed &&
      !NON_TIERED_GRAY_RE.test(enumStr) &&
      enumFam === (routedFam || selFam || enumFam) &&
      enumTieredBase &&
      (routedBase ? enumTieredBase === routedBase : (!selBase || enumTieredBase === selBase))
    );
    const placeholderMatchesSelAndRouted = Boolean(
      /^MODEL_PLACEHOLDER_M\d+$/i.test(enumStr) &&
      routed &&
      !GRAY_ROUTE_SUFFIX_RE.test(routed) &&
      (!sel || normCompareBase(sel) === normCompareBase(routed))
    );
    if (!secondaryGeminiEnumOk && !adaptiveTieredEnumOk && !placeholderMatchesSelAndRouted) return true;
  }
  if (routed && GRAY_ROUTE_SUFFIX_RE.test(routed) && !(sel && GRAY_ROUTE_SUFFIX_RE.test(sel))) {
    const tieredAllowedHere = Boolean(
      TIERED_ROUTE_RE.test(routed) &&
      !NON_TIERED_GRAY_RE.test(routed) &&
      !hasExplicitFixedTier &&
      (!selFam || !routedFam || selFam === routedFam)
    );
    if (!tieredAllowedHere) return true;
  }
  if (!sel || !routed) return false;
  if (/^(?:auto|default|router|recommended|unknown|model #?\d+|\d+)$/i.test(sel) || /^(?:auto|default|router|recommended|unknown|model #?\d+|\d+)$/i.test(routed)) {
    return false;
  }
  if (!routedFam && !modelContextCapacity(routed)) return false;
  if (selFam && routedFam && selFam !== routedFam) return true;
  if (!selBase || !routedBase || selBase === routedBase) return false;
  if (selBase === 'gemini 4' && routedBase.startsWith('gemini 4 ')) {
    return false;
  }
  return true;
}

function resolveChatRouting(chat, usage, knownModelEnums, knownModelLabels) {
  const rawKey = chat?.model ?? usage?.model;
  const keyStr = rawKey != null && String(rawKey) !== '0' ? String(rawKey) : '';
  const mapGet = (m, k) => (!m || !k ? '' : typeof m.get === 'function' ? m.get(k) : m[k]);
  const modelEnum = cleanStr(chat?.customMetadata?.model_enum) || cleanStr(chat?.modelEnum) || cleanStr(mapGet(knownModelEnums, keyStr)) || (keyStr && !/^\d+$/.test(keyStr) ? keyStr : '') || null;
  const selectedModel = cleanStr(chat?.selectedModel) || cleanStr(chat?.modelDisplayName) || cleanStr(mapGet(knownModelLabels, keyStr)) || null;
  const routedModel = cleanStr(chat?.responseModelFull) || cleanStr(chat?.responseModel) || modelEnum || null;
  const rawReqModel = cleanStr(typeof chat?.model === 'string' ? chat.model : '');
  const requestedEnum = rawReqModel && !/^\d+$/.test(rawReqModel) ? rawReqModel : null;
  const routeMismatch = detectRouteMismatch({
    selectedModel,
    routedModel,
    modelEnum,
    knownModelEnums,
    customMetadata: chat?.customMetadata,
    apiProvider: chat?.usage?.apiProvider ?? usage?.apiProvider ?? null,
    requestedEnum,
  });
  const routedRecognized = routedModel && (QUOTA_KNOWN_RE.test(formatModelName(routedModel) || routedModel) || modelContextCapacity(routedModel));
  const routedDisplay = routedRecognized ? (formatModelName(routedModel) || routedModel) : '';
  const effectiveModel = (routeMismatch && routedDisplay)
    ? routedDisplay
    : cleanStr(chat?.modelDisplayName) || selectedModel || routedDisplay || routedModel || keyStr || '';
  return { effectiveModel, routedModel, selectedModel, modelEnum, routeMismatch };
}

// Single source of truth for proto3 JSON zero-input omission: when cacheRead/cacheWrite
// is explicitly present and valid, an omitted inputTokens scalar means 0 uncached tokens.
export function resolveInputTokens(usage) {
  if (!usage || typeof usage !== 'object') return null;
  if (usage.inputTokens !== undefined) return tokenCount(usage.inputTokens);
  const hasCachePart = usage.cacheReadTokens !== undefined || usage.cacheWriteTokens !== undefined;
  if (!hasCachePart) return null;
  if ((usage.cacheReadTokens !== undefined && tokenCount(usage.cacheReadTokens) === null) ||
      (usage.cacheWriteTokens !== undefined && tokenCount(usage.cacheWriteTokens) === null)) return null;
  return 0;
}

export function requestCacheMetrics(usage) {
  if (!usage || typeof usage !== 'object') return null;
  if ((usage.cacheReadTokens !== undefined && tokenCount(usage.cacheReadTokens) === null) ||
      (usage.cacheWriteTokens !== undefined && tokenCount(usage.cacheWriteTokens) === null)) return null;
  const input = resolveInputTokens(usage);
  const read = tokenCount(usage.cacheReadTokens) ?? 0;
  const write = tokenCount(usage.cacheWriteTokens) ?? 0;
  const provider = String(usage.apiProvider || '');
  if (input === null) return null;
  // Antigravity ModelUsageStats normalizes inputTokens to uncached input,
  // including Gemini (verified against live records with cacheRead > input).
  // These are NOT upstream Gemini/OpenAI prompt_tokens. Add the separate
  // cache read/write counts exactly once for this local interface.
  const total = input + read + write;
  // A tool follow-up can explicitly report zero input. It is a valid neutral
  // sample, even though an all-zero denominator cannot produce a hit ratio.
  if (!Number.isSafeInteger(total) || total < 0 || read + write > total) return null;
  // A provider label is unnecessary for a validated zero denominator: it
  // contributes neither numerator nor denominator and never invents a ratio.
  if (total > 0 && !/GOOGLE_GEMINI|OPENAI|ANTHROPIC/.test(provider)) return null;
  return { inputTokens:total, cachedTokens:read, cacheWriteTokens:write, uncachedTokens:total-read-write };
}

function unionSeconds(intervals) {
  const sorted = intervals.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b >= a).sort((a, b) => a[0] - b[0]);
  let total = 0, start = null, end = null;
  for (const [a, b] of sorted) {
    if (start === null) { start = a; end = b; }
    else if (a <= end) end = Math.max(end, b);
    else { total += end - start; start = a; end = b; }
  }
  if (start !== null) total += end - start;
  return total / 1000;
}

export function trajectoryMetrics(response, storage = null, options = null) {
  const trajectory = response.trajectory || {};
  const generators = trajectory.generatorMetadata || [];
  const hasRealStorage = Boolean(storage && typeof storage.toolSeconds === 'function');
  const samples = storage?.samples || [], ids = storage?.ids || new Map();
  const knownModelEnums = options?.knownModelEnums || (!hasRealStorage && storage?.knownModelEnums) || null;
  const knownModelLabels = options?.knownModelLabels || (!hasRealStorage && storage?.knownModelLabels) || null;
  const steps = trajectory.steps || [];
  const counts = { input: 0, output: 0, responseOutput: 0, thinkingOutput: 0, cacheRead: 0, cacheWrite: 0 };
  let modelSeconds = 0, ttftSeconds = 0, ttftSamples = 0, missingTiming = 0;
  const cache = { inputTokens:0, cachedTokens:0, cacheWriteTokens:0, uncachedTokens:0, outputTokens:0, measuredRequests:0, missingRequests:0 };
  // Token availability is independent of cache-ratio availability. In particular,
  // a historical request may retain output usage but lack normalized input data.
  const tokens = { inputTokens:0, cachedTokens:0, cacheWriteTokens:0, uncachedTokens:0, outputTokens:0,
    measuredRequests:0, inputRequests:0, outputRequests:0, missingInputRequests:0, missingOutputRequests:0,
    uncachedRequests:0, cachedRequests:0, cacheWriteRequests:0 };
  let lastChatInfo = null, lastChatWithCw = null, lastValidPromptInfo = null;
  let activeModel = null, activeRouting = { effectiveModel: '', routedModel: null, selectedModel: null, modelEnum: null, routeMismatch: false };
  let latestTtftSeconds = null, prevCache = null, latestCache = null, cacheBreakCount = 0;
  for (const [index, generator] of generators.entries()) {
    const chat = generator?.chatModel;
    let isCheckpointOnly = false;
    if (chat && typeof chat === 'object') {
      const gSteps = Array.isArray(generator.stepIndices)
        ? generator.stepIndices.map(safeNonNegInt).filter(i => i !== null)
        : [];
      const maxStepIndex = gSteps.length ? Math.max(...gSteps) : null;
      const genStepObjs = gSteps.map(i => (i < steps.length ? steps[i] : null)).filter(Boolean);
      isCheckpointOnly =
        genStepObjs.length > 0 &&
        genStepObjs.every(
          s =>
            /CHECKPOINT|COMPACT/i.test(String(s.type || '')) ||
            s.stepCase === 'checkpoint' ||
            Boolean(s.checkpoint && typeof s.checkpoint === 'object')
        );
      const hasPlanner = genStepObjs.some(s => /PLANNER_RESPONSE/.test(String(s.type || '')));
      const hasFailedStep = genStepObjs.length > 0 && genStepObjs.every(s => isStepFailedOrCanceled(s.status));
      const hasValidPrompt = chatPromptTokens(chat, tokenCount) !== null;
      const rawCw = chat.chatStartMetadata?.contextWindowMetadata;
      const hasCw = Boolean(
        rawCw &&
        typeof rawCw === 'object' &&
        (tokenCount(rawCw.estimatedTokensUsed) !== null || (tokenCount(rawCw.maxContextTokens) ?? 0) > 0)
      );
      if (!isCheckpointOnly) {
        const startStepIndex = safeNonNegInt(chat.chatStartMetadata?.startStepIndex);
        const checkpointIndex = safeNonNegInt(chat.chatStartMetadata?.checkpointIndex);
        const createdAt = firstValidIso(chat.chatStartMetadata?.createdAt);
        const createdMs = createdAt ? Date.parse(createdAt) : NaN;
        const info = {
          index,
          chat,
          maxStepIndex,
          startStepIndex,
          // proto3 未设置标量常序列化为 0，仅在 startStepIndex > 0 时作为弱回退锚点，避免将 0 误判为有效步序锚点
          anchorStepIndex: maxStepIndex !== null ? maxStepIndex : (startStepIndex !== null && startStepIndex > 0 ? startStepIndex : null),
          checkpointIndex,
          createdAt,
          createdMs,
          isCheckpointOnly,
          hasPlanner,
          hasFailedStep,
          hasValidPrompt,
          hasCw,
        };
        lastChatInfo = info;
        if (!hasFailedStep && hasValidPrompt) {
          lastValidPromptInfo = info;
        }
        if (hasCw && !hasFailedStep && (hasValidPrompt || !lastValidPromptInfo)) {
          lastChatWithCw = info;
        }
      }
    }
    if (!chat?.usage) continue;
    const usage = chat.usage;
    // IDE executionId identifies a planner run/turn, not an individual model
    // request: tool follow-ups share it while having distinct responseIds.
    // Never collapse those follow-ups, even when no request ID was returned.
    const id = usage.responseId ? `response:${usage.apiProvider||''}:${usage.responseId}`
      : usage.messageId ? `message:${usage.messageId}` : `index:${index}`;
    const signature = JSON.stringify([usage.outputTokens,usage.responseOutputTokens,usage.thinkingOutputTokens,
      seconds(chat.streamingDuration),seconds(chat.timeToFirstToken),chat.responseModel,chat.model,usage.model]);
    if (ids.has(id)) {
      const previous = ids.get(id);
      if (previous.signature !== signature && !previous.sample.reasons.includes('duplicate-scope')) previous.sample.reasons.push('duplicate-scope');
      if(storage)ids.set(id,previous);
      continue;
    }
    const cached = requestCacheMetrics(usage);
    if(cached) {
      for(const key of ['inputTokens','cachedTokens','cacheWriteTokens','uncachedTokens'])cache[key]+=cached[key];
      cache.outputTokens+=tokenCount(usage.outputTokens)??0;
      cache.measuredRequests++;
      if (cached.inputTokens > 0 && !isCheckpointOnly) {
        const stepHit = cached.cachedTokens / cached.inputTokens;
        // Require actual prefix cache shrinkage on relative hit-rate drops so large
        // uncached tool outputs / attachments with intact prefix cache never false-alarm.
        const isBreak = Boolean(
          prevCache &&
          ((prevCache.hitRate >= 0.5 && stepHit <= prevCache.hitRate - 0.25 && cached.cachedTokens < prevCache.cachedTokens * 0.9) ||
            (prevCache.cachedTokens >= 20000 && cached.cachedTokens === 0))
        );
        if (isBreak) cacheBreakCount++;
        latestCache = {
          hitRate: stepHit,
          inputTokens: cached.inputTokens,
          cachedTokens: cached.cachedTokens,
          cacheWriteTokens: cached.cacheWriteTokens,
          isBreak,
        };
        prevCache = latestCache;
      }
    } else cache.missingRequests++;
    const output = tokenCount(usage.outputTokens);
    // These fields come from the local normalized ModelUsageStats contract,
    // not upstream prompt_tokens. Account for each readable component even
    // when another component (or the cache-ratio provider) is unavailable.
    const input = resolveInputTokens(usage);
    const read = usage.cacheReadTokens === undefined && input !== null ? 0 : tokenCount(usage.cacheReadTokens);
    const write = usage.cacheWriteTokens === undefined && input !== null ? 0 : tokenCount(usage.cacheWriteTokens);
    const parts = [['uncachedTokens','uncachedRequests',input],['cachedTokens','cachedRequests',read],['cacheWriteTokens','cacheWriteRequests',write]];
    for (const [field,coverage,value] of parts) if (value !== null) {
      tokens[field] = tokens[field] === null ? null : tokenCount(tokens[field]+value);
      tokens[coverage]++;
    }
    if (input !== null && read !== null && write !== null && tokenCount(input+read+write) !== null) tokens.inputRequests++;
    else tokens.missingInputRequests++;
    if (output !== null) { tokens.outputTokens = tokens.outputTokens === null ? null : tokenCount(tokens.outputTokens+output); tokens.outputRequests++; }
    else tokens.missingOutputRequests++;
    if (parts.some(([, ,value])=>value!==null) || output !== null) tokens.measuredRequests++;
    const visible = tokenCount(usage.responseOutputTokens);
    const thinking = tokenCount(usage.thinkingOutputTokens);
    // Antigravity streamingDuration spans both thinking and visible response
    // generation (TTFT ends at first streamed token, Corr(stream, output) > 0.98).
    // Use total outputTokens for true decode TPS while retaining responseTokens separately.
    const responseTokens = visible ?? (output !== null && thinking !== null ? Math.max(0, output - thinking) : output);
    const decodeTokens = output ?? responseTokens;
    const duration = seconds(chat.streamingDuration);
    const ttft = seconds(chat.timeToFirstToken);
    counts.input += input ?? 0;
    counts.output += output ?? 0;
    counts.responseOutput += responseTokens ?? 0;
    counts.thinkingOutput += thinking ?? 0;
    counts.cacheRead += read ?? 0;
    counts.cacheWrite += write ?? 0;
    if (ttft !== null) {
      ttftSeconds += ttft;
      ttftSamples++;
      if (!isCheckpointOnly) latestTtftSeconds = ttft;
    }
    modelSeconds += (ttft ?? 0) + (duration ?? 0);
    const reasons = [];
    if (['outputTokens','responseOutputTokens','thinkingOutputTokens'].some(key=>usage[key] !== undefined && tokenCount(usage[key]) === null) ||
        output !== null && (visible !== null && visible > output || thinking !== null && thinking > output ||
          visible !== null && thinking !== null && visible + thinking > output)) reasons.push('token-scope');
    // One retryInfos entry is the ordinary attempt record, not evidence of a retry.
    // Multiple differing usage records lack attempt-specific timing in this API.
    const attempts = (Array.isArray(chat.retryInfos) ? chat.retryInfos : []).filter(info=>info?.usage);
    if (attempts.length > 1 && attempts.some(info=>['outputTokens','responseOutputTokens','thinkingOutputTokens'].some(key=>
        tokenCount(info.usage[key]) !== tokenCount(usage[key])))) reasons.push('retry-scope');
    const planners = (generator.stepIndices || []).map(i=>Number.isInteger(i) && i >= 0 ? steps[i] : null)
      .filter(step=>/PLANNER_RESPONSE/.test(String(step?.type || '')));
    const toolOnly = planners.length > 0 && planners.every(step=>step.plannerResponse?.toolCalls?.length > 0 &&
      !String(step.plannerResponse?.response || '').trim());
    const basis = output !== null ? 'total-output' : (visible !== null || thinking !== null ? 'response' : 'all-output');
    const chatRouting = resolveChatRouting(chat, usage, knownModelEnums, knownModelLabels);
    const sampleModel = chatRouting.effectiveModel;
    if (!isCheckpointOnly && sampleModel) {
      activeModel = sampleModel;
      activeRouting = chatRouting;
    }
    const sample = { outputTokens: output, thinkingTokens: thinking, responseTokens, decodeTokens, duration, ttft, reasons, toolOnly,
      isCompaction: isCheckpointOnly,
      tps: decodeTokens !== null && duration > 0 ? decodeTokens / duration : null,
      responseTps: responseTokens !== null && duration > 0 ? responseTokens / duration : null,
      model: sampleModel, basis,
      profile: JSON.stringify([usage.apiProvider || '',chat.responseModel || usage.model || chat.model || chat.modelDisplayName || '',basis]) };
    samples.push(sample);
    ids.set(id,{signature,sample});
  }
  (hasRealStorage ? storage.classify : classifyRates)(samples);
  const timingReasons = Object.fromEntries(RATE_REASONS.map(reason=>[reason,0]));
  const pushRing = (ring, item) => { if (ring.length === 5) ring.shift(); ring.push(item); };
  const activeBase = canonicalModelBase(activeModel || lastChatInfo?.chat?.modelDisplayName || lastChatInfo?.chat?.selectedModel || lastChatInfo?.chat?.responseModel || '');
  const winModelRep = [], winModelAll = [], winAnyRep = [], winAnyAll = [];
  let acceptedCount = 0, excludedTiming = 0, rateWarnings = 0, streamingSeconds = 0, sampledTokens = 0;
  let responseStreamingSeconds = 0, sampledResponseTokens = 0, peakTps = null;
  let allSamplesCount = 0, accAllTotal = true, accAllResponse = true, allTotal = true, allResponse = true;
  let latest = null, latestNonComp = null;
  const recentTps = [];
  for (const s of samples) {
    allSamplesCount++;
    latest = s;
    if (!s.isCompaction) latestNonComp = s;
    if (s.basis !== 'total-output') allTotal = false;
    if (s.basis !== 'response') allResponse = false;
    for (const r of s.reasons || []) if (Object.hasOwn(timingReasons, r)) timingReasons[r]++;
    const tok = s.decodeTokens ?? s.responseTokens;
    if (s.status === 'missing' && tok > 0) missingTiming++;
    else if (s.status === 'unreliable') excludedTiming++;
    else if (s.status === 'ok') {
      acceptedCount++;
      if (s.duration < 1 || s.outlier) rateWarnings++;
      if (s.basis !== 'total-output') accAllTotal = false;
      if (s.basis !== 'response') accAllResponse = false;
      streamingSeconds += s.duration;
      sampledTokens += tok;
      if (s.responseTokens !== null && s.responseTokens !== undefined) {
        responseStreamingSeconds += s.duration;
        sampledResponseTokens += s.responseTokens;
      }
      if (typeof s.tps === 'number' && Number.isFinite(s.tps)) {
        if (peakTps === null || s.tps > peakTps) peakTps = s.tps;
        if (recentTps.length === 16) recentTps.shift();
        recentTps.push(Math.round(s.tps * 10) / 10);
      }
      pushRing(winAnyAll, s);
      if (!s.isCompaction) {
        if (tok >= 25) pushRing(winAnyRep, s);
        if (!activeBase || !s.model || canonicalModelBase(s.model) === activeBase) {
          pushRing(winModelAll, s);
          if (tok >= 25) pushRing(winModelRep, s);
        }
      }
    }
  }
  const chosenWin = winModelRep.length ? winModelRep : winModelAll.length ? winModelAll : winAnyRep.length ? winAnyRep : winAnyAll;
  let winTok = 0, winDur = 0;
  for (const s of chosenWin) { winTok += s.decodeTokens ?? s.responseTokens ?? 0; winDur += s.duration; }
  const windowTps = winDur > 0 ? winTok / winDur : null;
  const sessionTps = streamingSeconds > 0 ? sampledTokens / streamingSeconds : null;
  const responseTps = responseStreamingSeconds > 0 ? sampledResponseTokens / responseStreamingSeconds : null;
  const latestSample = latestNonComp || latest;
  const tools = steps.filter(s => /SEARCH_WEB|BROWSE|RUN_COMMAND|COMMAND|READ|WRITE|EDIT|CODE_ACTION|TOOL|MCP|LIST|GREP|VIEW|FIND|TERMINAL/i.test(String(s.type || '')) || s.metadata?.toolCall);
  const toolSeconds = hasRealStorage ? storage.toolSeconds() : unionSeconds(tools.map(s => [Date.parse(s.metadata?.startedAt || s.metadata?.createdAt), Date.parse(s.metadata?.completedAt)]));
  const lastChat = lastChatInfo?.chat || (hasRealStorage && storage.lastChat ? storage.lastChat() : null);
  if (!lastChatInfo && lastChat && typeof lastChat === 'object') {
    const startStepIndex = safeNonNegInt(lastChat.chatStartMetadata?.startStepIndex);
    const checkpointIndex = safeNonNegInt(lastChat.chatStartMetadata?.checkpointIndex);
    const createdAt = firstValidIso(lastChat.chatStartMetadata?.createdAt);
    lastChatInfo = {
      index: null,
      chat: lastChat,
      maxStepIndex: null,
      startStepIndex,
      anchorStepIndex: startStepIndex !== null && startStepIndex > 0 ? startStepIndex : null,
      checkpointIndex,
      createdAt,
      createdMs: createdAt ? Date.parse(createdAt) : NaN,
    };
  }
  if (!activeRouting.effectiveModel && lastChat) {
    activeRouting = resolveChatRouting(lastChat, lastChat.usage, knownModelEnums, knownModelLabels);
    if (!activeModel && activeRouting.effectiveModel) activeModel = activeRouting.effectiveModel;
  }
  const ctxChatInfo = lastChatInfo ? { ...lastChatInfo, ...(lastValidPromptInfo ? { lastValidPromptInfo } : {}) } : null;
  let lastActiveMs = NaN;
  const considerTime = value => {
    if (typeof value !== 'string') return;
    const ms = Date.parse(value);
    if (Number.isFinite(ms) && (!Number.isFinite(lastActiveMs) || ms > lastActiveMs)) lastActiveMs = ms;
  };
  considerTime(lastChat?.chatStartMetadata?.createdAt);
  for (let i = steps.length - 1, stop = Math.max(0, steps.length - 8); i >= stop; i--) {
    const meta = steps[i]?.metadata;
    considerTime(meta?.completedAt);
    considerTime(meta?.startedAt);
    considerTime(meta?.createdAt);
  }
  const lastActiveAt = Number.isFinite(lastActiveMs) ? new Date(lastActiveMs).toISOString() : null;
  const inputParts=[tokens.uncachedTokens,tokens.cachedTokens,tokens.cacheWriteTokens];
  tokens.inputTokens = tokenCount(inputParts.reduce((sum,value)=>sum+(value??0),0));
  const totalTokens=tokenCount((tokens.inputTokens??0)+(tokens.outputTokens??0));
  const avgCacheRate = cache.inputTokens > 0 ? cache.cachedTokens / cache.inputTokens : null;
  const latestCacheRate = latestCache ? latestCache.hitRate : null;
  return {
    source: 'Antigravity request metadata', status: response.status || null,
    conversationId: trajectory.cascadeId || null,
    steps: Number(response.numTotalSteps ?? steps.length), rounds: steps.filter(s => /USER_INPUT/.test(String(s.type))).length,
    requests: ids.size, measuredRequests: acceptedCount, missingTiming, excludedTiming, rateWarnings, timingReasons, rateVersion: RATE_VERSION, counts,
    tokens:{...tokens,totalTokens,
      complete:tokens.missingInputRequests===0&&tokens.missingOutputRequests===0&&inputParts.every(value=>value!==null)&&tokens.outputTokens!==null&&totalTokens!==null},
    cache:{...cache,totalTokens:cache.inputTokens+cache.outputTokens,hitRate:avgCacheRate,
      latestHitRate:latestCacheRate,latestInputTokens:latestCache?latestCache.inputTokens:null,
      latestCachedTokens:latestCache?latestCache.cachedTokens:null,latestCacheWriteTokens:latestCache?latestCache.cacheWriteTokens:null,
      breakCount:cacheBreakCount,latestBreak:latestCache?latestCache.isBreak:false,complete:cache.missingRequests===0},
    avgCacheRate, latestCacheRate,
    tps: windowTps ?? sessionTps, sessionTps, windowTps, responseTps, latestTps: latestSample?.status === 'ok' ? latestSample.tps : null,
    peakTps, recentTps, lastActiveAt,
    latestRateStatus: latestSample?.status ?? 'missing',
    rateBasis: acceptedCount ? (accAllTotal ? 'total-output' : accAllResponse ? 'response' : 'all-output')
      : (allSamplesCount ? (allTotal ? 'total-output' : allResponse ? 'response' : 'all-output') : 'all-output'),
    streamingSeconds, modelSeconds, toolSeconds,
    ttftSeconds: latestTtftSeconds ?? (ttftSamples ? ttftSeconds / ttftSamples : null),
    sessionTtftSeconds: ttftSamples ? ttftSeconds / ttftSamples : null, latestTtftSeconds,
    latestShortSample: latestSample?.status === 'ok' && latestSample.duration < 1,
    model: activeModel || latestSample?.model || null,
    routedModel: activeRouting.routedModel,
    selectedModel: activeRouting.selectedModel,
    modelEnum: activeRouting.modelEnum,
    routeMismatch: activeRouting.routeMismatch === true,
    context: resolveContextMetrics(response, trajectory, steps, ctxChatInfo, lastChatWithCw, lastActiveAt, tokenCount, activeRouting),
    complete: Number(response.numTotalGeneratorMetadata ?? generators.length) === generators.length,
    ...(trajectory._forkSliced === true ? { forkSliced: true } : {}),
  };
}

export function quotaMetrics(response, now = Date.now()) {
  const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
  const text=value=>typeof value==='string'?value:'';
  const root = object(response?.response)?response.response:object(response)?response:{};
  const normWindow=raw=>{
    const s=text(raw).trim().toLowerCase().replace(/^quota[_-]?window[_-]?/, '');
    if(/^(?:5h|5hr|5[_-]?hours?|five[_-]?hours?)$/.test(s))return '5h';
    if(/^(?:weekly|week|1w|7d|7[_-]?days?)$/.test(s))return 'weekly';
    return null;
  };
  const SUFFIX_RE=/[-_](5h|5hr|5[_-]?hours?|five[_-]?hours?|weekly|7[_-]?days?)$/i;
  const bucketFamily=bucket=>text(bucket?.bucketId).replace(SUFFIX_RE, '');
  const cadence=bucket=>{
    // Do not reinterpret an explicitly different cadence from its name.
    if(Object.hasOwn(bucket,'window'))return normWindow(bucket.window);
    const m=text(bucket.bucketId).match(SUFFIX_RE);
    return m?normWindow(m[1]):null;
  };
  const remainingValue=(bucket,field)=>Object.hasOwn(bucket,field)?bucket[field]
    :object(bucket.remaining)?bucket.remaining[field]:undefined;
  const fraction=value=>{
    // Proto JSON uses a number. Also accept decimal text from legacy adapters,
    // but never turn null, blanks, booleans or arrays into an exhausted quota.
    if(typeof value!=='number'&&!(typeof value==='string'&&/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value)))return null;
    const result=Number(value);return Number.isFinite(result)&&result>=0&&result<=1?result:null;
  };
  let groups=Array.isArray(root.groups)?root.groups.filter(object):[];
  if(!groups.length&&Array.isArray(root.buckets)){
    // Older summaries may return only a flat bucket list. Keep each bucket
    // family distinct so Argon's weekly allowance cannot replace Gemini's.
    const families=new Map();
    for(const [index,bucket]of root.buckets.entries()){
      if(!object(bucket))continue;
      const key=bucketFamily(bucket)||`group-${index}`;
      if(!families.has(key))families.set(key,{displayName:text(bucket.displayName)||key,buckets:[]});
      families.get(key).buckets.push(bucket);
    }
    groups=[...families.values()];
  }
  return groups.map((group, index) => ({
    id: (Array.isArray(group.buckets)?group.buckets.filter(object).map(bucketFamily).find(Boolean):null)||`group-${index}`,
    name: text(group.displayName) || `Quota Group ${index + 1}`, description: text(group.description),
    windows: Object.fromEntries(['5h', 'weekly'].map(window => {
      const bucket = (Array.isArray(group.buckets)?group.buckets:[]).find(b=>object(b)&&cadence(b)===window);
      if (!bucket) return [window, { available: false, reason: 'Quota window not returned by account' }];
      const remaining = fraction(remainingValue(bucket,'remainingFraction'));
      const date = typeof bucket.resetTime==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(bucket.resetTime)?Date.parse(bucket.resetTime):NaN;
      return [window, { available: true, id: text(bucket.bucketId), remaining, amount: tokenCount(remainingValue(bucket,'remainingAmount')),
        resetAt: Number.isFinite(date) ? new Date(date).toISOString() : null,
        expired: Number.isFinite(date) && date <= now, disabled: bucket.disabled === true, description: text(bucket.description) }];
    })),
  }));
}
