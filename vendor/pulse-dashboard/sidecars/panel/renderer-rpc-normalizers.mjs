// Host Renderer LS-RPC response normalizers (split from renderer-rpc-adapter.mjs for Law 2 size ratchet)

import {
  optNonNegInt,
  protoTsSec,
  normalizeTrajectoryMeta,
  normalizeParentReferences,
  resolveForkBase,
  rebaseForkContext,
  normalizeStepList,
  normalizeGeneratorMetadataList,
} from './ephemeral-fork.mjs';

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STEP_STATUS_NAMES = Object.freeze({
  0: 'CORTEX_STEP_STATUS_UNSPECIFIED', 1: 'CORTEX_STEP_STATUS_PENDING', 2: 'CORTEX_STEP_STATUS_RUNNING',
  3: 'CORTEX_STEP_STATUS_DONE', 4: 'CORTEX_STEP_STATUS_INVALID', 5: 'CORTEX_STEP_STATUS_CLEARED',
  6: 'CORTEX_STEP_STATUS_CANCELED', 7: 'CORTEX_STEP_STATUS_ERROR', 8: 'CORTEX_STEP_STATUS_GENERATING',
  9: 'CORTEX_STEP_STATUS_WAITING', 11: 'CORTEX_STEP_STATUS_QUEUED', 12: 'CORTEX_STEP_STATUS_INTERRUPTED',
});

function estimateSummaryTextTokens(val) {
  if (typeof val === 'number') return Number.isFinite(val) && val > 0 ? Math.round(val) : 0;
  if (typeof val === 'bigint') { const n = Number(val); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; }
  if (val && typeof val === 'object' && typeof val.tokens === 'number' && Number.isFinite(val.tokens) && val.tokens > 0) return Math.round(val.tokens);
  if (typeof val !== 'string' || !val) return 0;
  let nonAscii = 0;
  for (let i = 0; i < val.length; i += 1) if (val.charCodeAt(i) > 127) nonAscii += 1;
  return Math.ceil((val.length - nonAscii) / 4 + nonAscii / 1.5);
}

function normalizeStepStatus(rawStatus) {
  if (typeof rawStatus === 'string' && rawStatus.trim()) return rawStatus.trim();
  if (typeof rawStatus === 'number' || typeof rawStatus === 'bigint') {
    const n = Number(rawStatus);
    if (Number.isInteger(n) && n >= 0) return STEP_STATUS_NAMES[n] || `CORTEX_STEP_STATUS_${n}`;
  }
  return undefined;
}

function normalizeContextWindowUsage(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const est = Number(raw.estimatedTokensUsed);
  if (!Number.isSafeInteger(est) || est < 0) return undefined;
  const mx = raw.maxContextTokens !== undefined && raw.maxContextTokens !== null ? Number(raw.maxContextTokens) : undefined;
  const gmIdx = raw.generatorMetadataIndex !== undefined && raw.generatorMetadataIndex !== null ? Number(raw.generatorMetadataIndex) : undefined;
  const lastIdx = raw.lastStepIndex !== undefined && raw.lastStepIndex !== null ? Number(raw.lastStepIndex) : undefined;
  return {
    estimatedTokensUsed: est,
    ...(Number.isSafeInteger(mx) && mx > 0 ? { maxContextTokens: mx } : {}),
    ...(Number.isSafeInteger(gmIdx) && gmIdx >= 0 ? { generatorMetadataIndex: gmIdx } : {}),
    ...(Number.isSafeInteger(lastIdx) && lastIdx >= 0 ? { lastStepIndex: lastIdx } : {}),
    estimatedAfterCompaction: raw.estimatedAfterCompaction === true,
  };
}

function normalizeCompactedIndices(raw) {
  const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.compactedAtStepIndices) ? raw.compactedAtStepIndices : null;
  if (!arr || !arr.length) return undefined;
  const out = [];
  for (const item of arr) { const n = Number(item); if (Number.isSafeInteger(n) && n >= 0) out.push(n); }
  return out.length ? out.slice(-64) : undefined;
}

export function protoTimestampToIso(val) {
  if (val === undefined || val === null || val === '') return undefined;
  if (typeof val === 'bigint' || typeof val === 'number') {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return undefined;
    const d = new Date(num > 1e11 ? num : num * 1000);
    return Number.isFinite(d.getTime()) ? d.toISOString() : undefined;
  }
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
  }
  if (typeof val === 'object') {
    if (typeof val.toISOString === 'function') {
      const ms = typeof val.getTime === 'function' ? val.getTime() : NaN;
      return Number.isFinite(ms) ? val.toISOString() : undefined;
    }
    const sec = Number(val.seconds ?? 0);
    const nanos = Number(val.nanos ?? 0);
    if (!Number.isFinite(sec) || sec <= 0) return undefined;
    const ms = sec * 1000 + (Number.isFinite(nanos) && nanos >= 0 ? Math.floor(nanos / 1e6) : 0);
    if (!Number.isFinite(ms)) return undefined;
    const d = new Date(ms);
    return Number.isFinite(d.getTime()) ? d.toISOString() : undefined;
  }
  return undefined;
}

export function protoDurationToObject(val) {
  if (val === null || val === undefined) return undefined;
  if (typeof val === 'number') return Number.isFinite(val) && val >= 0 ? val : undefined;
  if (typeof val === 'string') return /^\d+(?:\.\d+)?s$/.test(val) ? val : undefined;
  if (typeof val === 'object') {
    if (val.seconds === undefined && val.nanos === undefined) return undefined;
    const sec = Math.trunc(Number(val.seconds ?? 0));
    const nanos = Math.trunc(Number(val.nanos ?? 0));
    if (!Number.isSafeInteger(sec) || sec < 0 || !Number.isInteger(nanos) || nanos < 0 || nanos >= 1e9) {
      return undefined;
    }
    return { seconds: sec, nanos };
  }
  return undefined;
}

export function camelToUpperSnake(str) {
  const s = String(str || '').trim();
  if (!s) return '';
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

export function normalizeApiProvider(provider, meta = {}) {
  if (typeof provider === 'string' && /GOOGLE_GEMINI|OPENAI|ANTHROPIC/i.test(provider)) {
    return provider;
  }
  const hint = `${meta.modelDisplayName || ''} ${meta.responseModel || ''} ${meta.responseModelFull || ''}`.toLowerCase();
  const custom = meta.customMetadata && typeof meta.customMetadata === 'object' ? meta.customMetadata : {};
  if (custom.used_claude === 'true' || /\bclaude\b|anthropic|\bsonnet\b|\bopus\b|\bhaiku\b/.test(hint) || Number(provider) === 26) {
    return 'API_PROVIDER_ANTHROPIC';
  }
  if (/\bgpt\b|openai|\bo[134]\b/.test(hint)) {
    return 'API_PROVIDER_OPENAI';
  }
  if (/\bgemini\b|neon|carbon|argon|hydrogen|helium|orchestrator/.test(hint) || Number(provider) === 24) {
    return 'API_PROVIDER_GOOGLE_GEMINI';
  }
  return typeof provider === 'string' ? provider : '';
}

export function extractModelLabelMap(userStatusPayload) {
  const map = new Map();
  const configs = userStatusPayload?.userStatus?.cascadeModelConfigData?.clientModelConfigs;
  if (!Array.isArray(configs)) return map;
  for (const cfg of configs) {
    if (!cfg || typeof cfg !== 'object') continue;
    const label = typeof cfg.label === 'string' ? cfg.label.trim() : '';
    if (!label) continue;
    const modelVal = cfg.modelOrAlias?.choice?.value ?? cfg.modelOrAlias?.model;
    if (modelVal !== undefined && modelVal !== null) {
      map.set(String(modelVal), label);
      const numVal = Number(modelVal);
      if (Number.isInteger(numVal) && numVal > 1000) {
        map.set(`MODEL_PLACEHOLDER_M${numVal - 1000}`, label);
      }
    }
    if (typeof cfg.modelId === 'string' && cfg.modelId.trim()) {
      map.set(cfg.modelId.trim(), label);
    }
  }
  return map;
}

export function extractModelEnums(userStatusPayload) {
  const map = new Map();
  const configs = userStatusPayload?.userStatus?.cascadeModelConfigData?.clientModelConfigs;
  if (!Array.isArray(configs)) return map;
  for (const cfg of configs) {
    if (!cfg || typeof cfg !== 'object') continue;
    const modelVal = cfg.modelOrAlias?.choice?.value ?? cfg.modelOrAlias?.model;
    const rawId = typeof cfg.modelId === 'string' ? cfg.modelId.trim() : '';
    const modelId = rawId || (typeof modelVal === 'string' && /^MODEL_/i.test(modelVal.trim()) ? modelVal.trim() : '');
    const numVal = modelVal !== undefined && modelVal !== null ? Number(modelVal) : NaN;
    const placeholder = Number.isInteger(numVal) && numVal > 1000 ? `MODEL_PLACEHOLDER_M${numVal - 1000}` : '';
    if (modelId && modelVal !== undefined && modelVal !== null) {
      map.set(String(modelVal), modelId);
    }
    if (placeholder) {
      map.set(placeholder, modelId || placeholder);
    }
    if (modelId) {
      map.set(modelId, modelId);
    }
  }
  return map;
}

export function normalizeRendererUserStatus(raw) {
  const us = raw?.userStatus && typeof raw.userStatus === 'object' ? raw.userStatus : {};
  const configs = Array.isArray(us?.cascadeModelConfigData?.clientModelConfigs)
    ? us.cascadeModelConfigData.clientModelConfigs.map((cfg) => ({
        label: typeof cfg?.label === 'string' ? cfg.label : '',
        modelId: typeof cfg?.modelId === 'string' ? cfg.modelId : '',
        modelOrAlias: cfg?.modelOrAlias || undefined,
        quotaInfo: cfg?.quotaInfo
          ? {
              remainingFraction: cfg.quotaInfo.remainingFraction,
              resetTime: protoTimestampToIso(cfg.quotaInfo.resetTime),
              ...(typeof cfg.quotaInfo.window === 'string' && cfg.quotaInfo.window ? { window: cfg.quotaInfo.window } : {}),
            }
          : undefined,
      }))
    : [];
  const rawSummary = raw?.quotaSummary;
  const quotaSummary =
    rawSummary && typeof rawSummary === 'object' && Array.isArray(rawSummary.groups) && rawSummary.groups.length > 0
      ? normalizeRendererQuotaSummary(rawSummary).response
      : undefined;
  return {
    userStatus: {
      email: typeof us.email === 'string' ? us.email : undefined,
      name: typeof us.name === 'string' ? us.name : undefined,
      ...(typeof us.isUsingLocalGeminiApiKey === 'boolean' ? { isUsingLocalGeminiApiKey: us.isUsingLocalGeminiApiKey } : {}),
      cascadeModelConfigData: { clientModelConfigs: configs },
    },
    ...(quotaSummary && Array.isArray(quotaSummary.groups) && quotaSummary.groups.length > 0
      ? {
          quotaSummary,
          ...(Number.isFinite(Number(raw?.quotaSummaryAt)) && Number(raw.quotaSummaryAt) > 0
            ? { quotaSummaryAt: Number(raw.quotaSummaryAt) }
            : {}),
        }
      : {}),
  };
}

const isObj = (v) => Boolean(v && typeof v === 'object');
const strOr = (v, fb = '') => (typeof v === 'string' ? v : fb);

export function normalizeRendererQuotaSummary(raw) {
  const root = isObj(raw?.response) ? raw.response : isObj(raw) ? raw : {};
  const groups = Array.isArray(root.groups)
    ? root.groups.filter(isObj).map((g) => ({
        displayName: strOr(g.displayName), description: strOr(g.description),
        buckets: Array.isArray(g.buckets) ? g.buckets.filter(isObj).map((b) => {
          const out = { bucketId: strOr(b.bucketId), displayName: strOr(b.displayName), description: strOr(b.description), disabled: b.disabled === true };
          if (typeof b.window === 'string') out.window = b.window;
          if (isObj(b.remaining)) {
            if (b.remaining.case === 'remainingFraction' && b.remaining.value !== undefined) out.remainingFraction = b.remaining.value;
            else if (b.remaining.case === 'remainingAmount' && b.remaining.value !== undefined) out.remainingAmount = b.remaining.value;
            else {
              if (b.remaining.remainingFraction !== undefined) out.remainingFraction = b.remaining.remainingFraction;
              if (b.remaining.remainingAmount !== undefined) out.remainingAmount = b.remaining.remainingAmount;
            }
          }
          if (b.remainingFraction !== undefined) out.remainingFraction = b.remainingFraction;
          if (b.remainingAmount !== undefined) out.remainingAmount = b.remainingAmount;
          const iso = protoTimestampToIso(b.resetTime);
          if (iso) out.resetTime = iso;
          return out;
        }) : [],
      }))
    : [];
  return { response: { groups } };
}

export function normalizeRendererSummaries(raw) {
  const out = {};
  const visibleMainIds = Array.isArray(raw?.visibleMainIds)
    ? Array.from(raw.visibleMainIds, (x) => String(x || '').trim().toLowerCase()).filter((x) => GUID_RE.test(x))
    : null;
  const discoveredSubagentIds = [];
  if (Array.isArray(raw?.discoveredSubagentIds)) {
    const seenSub = new Set();
    for (const item of raw.discoveredSubagentIds) {
      const id = String((typeof item === 'string' ? item : item?.id || item?.cascadeId) || '').trim().toLowerCase();
      if (!GUID_RE.test(id) || seenSub.has(id)) continue;
      seenSub.add(id);
      const pid = String((isObj(item) ? item.parentId || item.parentConversationId : '') || '').trim().toLowerCase();
      discoveredSubagentIds.push(GUID_RE.test(pid) && pid !== id ? { id, parentId: pid } : { id });
      if (discoveredSubagentIds.length >= 512) break;
    }
  }
  const extraFields = {
    ...(raw?.truncated ? { truncated: true } : {}),
    ...(visibleMainIds?.length ? { visibleMainIds } : {}),
    ...(discoveredSubagentIds.length ? { discoveredSubagentIds } : {}),
  };
  if (raw && isObj(raw.trajectorySummaries) && !Array.isArray(raw.trajectorySummaries)) {
    const strKeys = ['parentConversationId', 'parentId', 'parentCascadeId', 'rootConversationId', 'swarmId', 'subagentName'];
    for (const [id, sum] of Object.entries(raw.trajectorySummaries)) {
      if (!GUID_RE.test(id) || !isObj(sum)) continue;
      const modIso = protoTimestampToIso(sum.lastModifiedTime), createdIso = protoTimestampToIso(sum.createdTime);
      const stepCount = Number(sum.stepCount ?? sum.numTotalSteps ?? 0);
      const trajType = optNonNegInt(sum.trajectoryType);
      const pRefs = normalizeParentReferences(sum.parentReferences);
      const row = {
        summary: typeof sum.summary === 'string' ? sum.summary : typeof sum.title === 'string' ? sum.title : 'Untitled Conversation',
        ...(Number.isSafeInteger(stepCount) && stepCount > 0 ? { stepCount } : {}),
        ...(modIso ? { lastModifiedTime: modIso } : {}),
        ...(createdIso ? { createdTime: createdIso } : {}),
        ...(typeof sum.status === 'string' || typeof sum.status === 'number' ? { status: sum.status } : {}),
        ...(Array.isArray(sum.workspaces) ? { workspaces: sum.workspaces } : {}),
        ...(sum.subagent === true ? { subagent: true } : {}),
        ...(sum.isSubagent === true ? { isSubagent: true } : {}),
        ...(sum.ephemeralFork === true ? { ephemeralFork: true } : {}),
        ...(trajType !== undefined ? { trajectoryType: trajType } : {}),
        ...(pRefs ? { parentReferences: pRefs } : {}),
        ...(isObj(sum.trajectoryMetadata) ? { trajectoryMetadata: sum.trajectoryMetadata } : {}),
      };
      for (const k of strKeys) if (typeof sum[k] === 'string' && sum[k]) row[k] = sum[k];
      out[id.toLowerCase()] = row;
    }
    return { trajectorySummaries: out, ...extraFields };
  }
  for (const item of Array.isArray(raw?.results) ? raw.results : []) {
    const id = strOr(item?.cascadeId).trim();
    if (!GUID_RE.test(id)) { extraFields.truncated = true; continue; }
    const modIso = protoTimestampToIso(item.lastModifiedTime), ws = strOr(item.workspaceName).trim();
    out[id.toLowerCase()] = {
      summary: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : 'Untitled Conversation',
      ...(modIso ? { lastModifiedTime: modIso } : {}),
      ...(ws ? { workspaces: [{ workspaceFolderAbsoluteUri: ws }] } : {}),
    };
  }
  return { trajectorySummaries: out, ...extraFields };
}

export function normalizeRendererTrajectory(raw, cascadeId, modelLabelMap = null) {
  if (raw && raw.unchanged === true) {
    const rs = raw.status, st = typeof rs === 'string' && rs ? rs : rs != null ? `CASCADE_RUN_STATUS_${String(rs)}` : null;
    const ns = optNonNegInt(raw.numTotalSteps), ng = optNonNegInt(raw.numTotalGeneratorMetadata), rts = optNonNegInt(raw.rawTotalSteps);
    const cwu = normalizeContextWindowUsage(raw.contextWindowUsage), cmp = normalizeCompactedIndices(raw.compactedAtStepIndices ?? raw.compactionInfo);
    return {
      unchanged: true, status: st, cascadeId: String(cascadeId || '').toLowerCase(),
      ...(ns !== undefined ? { numTotalSteps: ns } : {}),
      ...(ng !== undefined ? { numTotalGeneratorMetadata: ng } : {}),
      ...(rts !== undefined ? { rawTotalSteps: rts } : {}),
      ...(typeof raw.lastStepSig === 'string' && raw.lastStepSig ? { lastStepSig: raw.lastStepSig } : {}),
      ...(cwu ? { contextWindowUsage: cwu } : {}), ...(cmp ? { compactedAtStepIndices: cmp } : {}),
    };
  }
  const traj = raw?.trajectory && typeof raw.trajectory === 'object' ? raw.trajectory : {};
  const rawSteps = Array.isArray(traj.steps) ? traj.steps : [];
  const rawGms = Array.isArray(traj.generatorMetadata) ? traj.generatorMetadata : [];
  const selfId = String(traj.cascadeId || cascadeId || '').trim().toLowerCase();
  const forkBase = resolveForkBase(traj, selfId, rawSteps.length);
  const alreadySliced = traj._forkSliced === true;
  const forkCreatedSec = forkBase > 0 && traj.metadata ? protoTsSec(traj.metadata.createdAt) : 0;

  const steps = normalizeStepList(rawSteps, forkBase, { protoTimestampToIso, camelToUpperSnake, normalizeStepStatus, estimateSummaryTextTokens });
  const { generatorMetadata, preForkCw } = normalizeGeneratorMetadataList(rawGms, forkBase, forkCreatedSec, modelLabelMap, { protoTimestampToIso, protoDurationToObject, normalizeApiProvider });

  const rawStatus = raw?.status, status = typeof rawStatus === 'string' && rawStatus ? rawStatus : rawStatus != null ? `CASCADE_RUN_STATUS_${String(rawStatus)}` : null;
  const numSteps = optNonNegInt(raw?.numTotalSteps), numGm = optNonNegInt(raw?.numTotalGeneratorMetadata), baseTotalSteps = numSteps ?? rawSteps.length;
  const rebased = rebaseForkContext({
    forkBase,
    contextWindowUsage: normalizeContextWindowUsage(raw?.contextWindowUsage ?? traj?.contextWindowUsage),
    compactedAtStepIndices: normalizeCompactedIndices(raw?.compactedAtStepIndices ?? raw?.compactionInfo ?? traj?.compactedAtStepIndices ?? traj?.compactionInfo),
    hasOwnGms: generatorMetadata.length > 0,
    preForkCw,
  });
  const rawTotalSteps = forkBase > 0 ? baseTotalSteps : optNonNegInt(raw?.rawTotalSteps);
  const trajectoryType = optNonNegInt(traj.trajectoryType);
  const metadata = normalizeTrajectoryMeta(traj.metadata, protoTimestampToIso);
  const parentReferences = normalizeParentReferences(traj.parentReferences);
  return {
    status,
    numTotalSteps: forkBase > 0 ? steps.length : baseTotalSteps,
    numTotalGeneratorMetadata: forkBase > 0 ? generatorMetadata.length : (numGm ?? generatorMetadata.length),
    ...(rawTotalSteps !== undefined ? { rawTotalSteps } : {}),
    ...(rebased.contextWindowUsage ? { contextWindowUsage: rebased.contextWindowUsage } : {}),
    ...(rebased.compactedAtStepIndices ? { compactedAtStepIndices: rebased.compactedAtStepIndices } : {}),
    ...(typeof raw?.lastStepSig === 'string' && raw.lastStepSig ? { lastStepSig: raw.lastStepSig } : {}),
    trajectory: {
      cascadeId: selfId,
      steps,
      generatorMetadata,
      ...(trajectoryType !== undefined ? { trajectoryType } : {}),
      ...(metadata ? { metadata } : {}),
      ...(parentReferences ? { parentReferences } : {}),
      ...(forkBase > 0 || alreadySliced ? { _forkSliced: true } : {}),
    },
  };
}
