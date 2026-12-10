// Binding RPC table dispatcher & main-frame host context guard (Tier 2)
import { createRequire } from 'node:module';
import { OMNI_BINDING } from '../../vendor/omni-viewer/omni-server.mjs';
import { sanitizeSecretText } from '../../sidecars/daemon/redact.mjs';
import {
  METRICS_BINDING, REPO_BINDING, THOUGHT_BINDING, USAGE_BINDING, INLINE_DIFF_BINDING,
  SIDEBAR_BINDING, WALLPAPER_BINDING, SUGGESTER_BINDING, PROMPT_ENHANCER_BINDING, COMPOSER_DRAFTS_BINDING, PARTITIONS_BINDING, PRISM_DOCK_BINDING,
  WALLPAPER_MAX_PAYLOAD_BYTES, WALLPAPER_ALLOWED_ACTIONS, SUGGESTER_MAX_PAYLOAD_BYTES, SUGGESTER_ALLOWED_ACTIONS,
} from './constants.mjs';
import { serializeJsonForEval, formatJsonArgForEval } from './fs-atomic.mjs';
import { isAutomatedTestRuntime } from './pid-lock.mjs';
import { INLINE_DIFF_MAX_PAYLOAD_BYTES, INLINE_DIFF_MAX_URI_LENGTH } from './inline-diff-filter.mjs';
import { readSafeInlineDiff } from './inline-diff-service.mjs';
import { readProjectGitStatus } from './project-git-service.mjs'; // Ch27 侧栏项目 Git 角标，复用本绑定的可信上下文校验
import { deliverPeriodicPickerFullToEntry } from './channel-sync-engine.mjs';
import { buildMetricsBindingReply } from './metrics-delta.mjs';
import { handleProjectPartitionsBinding } from './project-partitions-rpc.mjs';
import { handlePromptEnhancerBinding } from './prompt-enhancer-rpc.mjs';
import { handleComposerDraftsBinding } from './composer-drafts-rpc.mjs';
import { createPrismDockDispatcher } from './rpc-dock-dispatch.mjs';
import { handlePrismDockBinding, REFRESH_DOCK_AI, refreshLlmCacheFromLegacy } from './prism-dock-rpc.mjs';

const require = createRequire(import.meta.url);
const { applyLegacyMascotTogglePatch } = require('../config/schema.cjs');
import {
  detectActiveThemeFromConfig, detectActiveSkinFromConfig, deliverWallpaperRuntimeToEntry,
  deliverWallpaperHudToEntry, dispatchWallpaperUiCommand, broadcastWallpaperConfigToWindows, executeWallpaperRpc,
} from './wallpaper-studio-server.mjs';
export {
  detectActiveThemeFromConfig, detectActiveSkinFromConfig, deliverWallpaperRuntimeToEntry,
  deliverWallpaperHudToEntry, dispatchWallpaperUiCommand, broadcastWallpaperConfigToWindows, executeWallpaperRpc,
};

function sendFireAndForgetEval(session, expr, executionContextId = null, timeoutMs = 0, { rethrow = false } = {}) {
  if (!session || session.closed || !expr) return Promise.resolve();
  let trimmed = String(expr).trim();
  while (trimmed.endsWith(';')) trimmed = trimmed.slice(0, -1).trimEnd();
  const params = { expression: `${trimmed};void 0`, returnByValue: false, awaitPromise: false };
  if (typeof executionContextId === 'number' && executionContextId > 0) params.contextId = executionContextId;
  const p = timeoutMs > 0 ? session.send('Runtime.evaluate', params, timeoutMs) : session.send('Runtime.evaluate', params);
  return rethrow ? p : p.catch(() => {});
}

export function isTrustedMainFrameBindingCall(entry, executionContextId) {
  if (!entry) return false;
  const hasCtxId = typeof executionContextId === 'number';
  const contexts = entry.contextFrames instanceof Map ? entry.contextFrames : null;
  const meta = hasCtxId && contexts ? contexts.get(executionContextId) : null;
  if (meta) {
    if (meta.isDefault !== true) return false;
    if (meta.type && meta.type !== 'default') return false;
    if (!entry.mainFrameId || !meta.frameId || meta.frameId !== entry.mainFrameId) return false;
    return true;
  }
  if (entry.hasFrameTree || entry.mainFrameId) return false;
  if (contexts && contexts.size > 0) return false;
  if (hasCtxId) return false;
  return isAutomatedTestRuntime();
}

export function isTrustedHostContext(
  entry, ctxId, expectedDocGen = null,
  { stopped = false, expectedContext = undefined, requireTrackedFrames = false, strictContextType = false } = {}
) {
  if (stopped || !entry || entry.session?.closed) return false;
  if (entry.sidebarHostVerified !== true) return false;
  const contexts = entry.contextFrames instanceof Map ? entry.contextFrames : null;
  const hasTrackedFrames = Boolean(entry.hasFrameTree || entry.mainFrameId || (contexts && contexts.size > 0));
  if (!requireTrackedFrames && !hasTrackedFrames) {
    return isTrustedMainFrameBindingCall(entry, ctxId) && isAutomatedTestRuntime();
  }
  if (typeof ctxId !== 'number' || !contexts) return false;
  const currentMeta = contexts.get(ctxId);
  if (!currentMeta) return false;
  if (expectedContext !== undefined && currentMeta !== expectedContext) return false;
  if (currentMeta.isDefault !== true) return false;
  if (strictContextType ? currentMeta.type !== 'default' : currentMeta.type && currentMeta.type !== 'default') return false;
  if (!entry.mainFrameId || currentMeta.frameId !== entry.mainFrameId) return false;
  if (typeof entry.sidebarDocument === 'number') {
    if (typeof entry.sidebarVerifiedDocument === 'number' && entry.sidebarVerifiedDocument !== entry.sidebarDocument) return false;
    if (expectedDocGen !== null && entry.sidebarDocument !== expectedDocGen) return false;
    if (typeof currentMeta.docGen === 'number' && currentMeta.docGen !== entry.sidebarDocument) return false;
  }
  if (typeof entry.sidebarHostContextId === 'number' && entry.sidebarHostContextId !== ctxId) return false;
  return true;
}

export function resolveTrustedBroadcastContextId(other) {
  if (!other || other.session?.closed || other.sidebarHostVerified !== true) return { ok: false, contextId: undefined };
  const contexts = other.contextFrames instanceof Map ? other.contextFrames : null;
  const hasTrackedFrames = Boolean(other.hasFrameTree || other.mainFrameId || (contexts && contexts.size > 0));
  if (!hasTrackedFrames) {
    return isAutomatedTestRuntime()
      ? { ok: true, contextId: typeof other.sidebarHostContextId === 'number' ? other.sidebarHostContextId : undefined }
      : { ok: false, contextId: undefined };
  }
  if (!isTrustedHostContext(other, other.sidebarHostContextId, null, { requireTrackedFrames: true })) return { ok: false, contextId: undefined };
  return { ok: true, contextId: other.sidebarHostContextId };
}

async function reconcileWallpaperOnThemeSetting(rpc, parsed) {
  const e = parsed.action === 'patch-batch' ? parsed.entries : null;
  const touches = e ? (Object.hasOwn(e, 'themeOverride') || Object.hasOwn(e, 'skin') || Object.hasOwn(e, 'theme')) : (parsed.key === 'themeOverride' || parsed.key === 'skin' || parsed.key === 'theme');
  if (!touches) return;
  const svcs = rpc.channelOrchestrator?.services;
  if (svcs?._wallpaperStopped) return;
  const wpSvc = svcs?._lazyWallpaperService || (svcs?._wallpaperServicePromise ? await svcs._wallpaperServicePromise.catch(() => null) : null) || (!svcs ? await rpc.channelOrchestrator?.ensureWallpaperService?.().catch(() => null) : null);
  if (typeof wpSvc?.reconcileActiveLiveScene !== 'function') return;
  const cdp = rpc.getCdp?.();
  const ov = e ? e.themeOverride : (parsed.key === 'themeOverride' ? parsed.value : undefined);
  const hasSkin = e ? Object.hasOwn(e, 'skin') : parsed.key === 'skin';
  const cfgOv = cdp?.readConfig?.()?.themeOverride;
  const det = detectActiveThemeFromConfig(cdp);
  const baseT = !hasSkin && (!cfgOv || cfgOv === 'auto') && (rpc._lastHostTheme === 'light' || rpc._lastHostTheme === 'dark') ? rpc._lastHostTheme : det;
  const activeTheme = ov === 'auto' && (parsed.effectiveTheme === 'light' || parsed.effectiveTheme === 'dark') ? parsed.effectiveTheme : baseT;
  rpc._lastHostTheme = activeTheme;
  await wpSvc.reconcileActiveLiveScene('theme-change', { activeTheme });
  const latestCfg = wpSvc.getConfigSync?.(activeTheme);
  if (latestCfg && typeof latestCfg === 'object') await broadcastWallpaperConfigToWindows(rpc, latestCfg, { excludeEntry: null });
}

async function handleSettingBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 8192) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  if (!parsed || typeof parsed !== 'object') return;
  const reqId = Number.isSafeInteger(parsed.id) ? parsed.id : null;
  const reply = async (res) => {
    if (reqId !== null && !entry?.session?.closed) {
      await sendFireAndForgetEval(entry.session, `window.__agPrismSettingResolve?.(${reqId | 0},${formatJsonArgForEval(res)})`, executionContextId);
    }
    return res;
  };
  try {
    if (parsed.action === 'request-settings-panel') { await rpc.channelOrchestrator.deliverSettingsChannelToEntry(entry, executionContextId); return; }
    if (parsed.action === 'request-home-studio-panel') { await rpc.channelOrchestrator.deliverHomeStudioChannelToEntry(entry, executionContextId); return; }
    if (parsed.action === 'request-periodic-picker') { await deliverPeriodicPickerFullToEntry(rpc.channelOrchestrator, entry, executionContextId); return; }
    const orch = rpc.channelOrchestrator;
    const isBatch = parsed.action === 'patch-batch' && parsed.entries && typeof parsed.entries === 'object';
    const patch = applyLegacyMascotTogglePatch(isBatch ? { ...parsed.entries } : { [parsed.key]: parsed.value }, rpc.getCdp?.());
    let res;
    if (typeof orch.updateConfigBatchWithResult === 'function') {
      res = orch.updateConfigBatchWithResult(patch);
    } else {
      const ok = Boolean((isBatch || Object.keys(patch).length > 1) && typeof orch.updateConfigBatch === 'function' ? orch.updateConfigBatch(patch) : orch.updateConfigSetting(parsed.key, parsed.value));
      res = { ok, config: rpc.getCdp?.()?.readConfig?.() || null, ...(ok ? {} : { error: 'config_write_failed' }) };
    }
    if (res.ok) {
      if (entry && Number.isSafeInteger(parsed.clientEpoch) && parsed.clientEpoch > 0) entry.pendingAckEpoch = Math.max(Number(entry.pendingAckEpoch || 0), parsed.clientEpoch);
      const mode = isBatch ? parsed.entries?.thoughtTranslate : parsed.key === 'thoughtTranslate' ? parsed.value : undefined;
      if (mode !== undefined) refreshLlmCacheFromLegacy(rpc, rpc.getCdp?.()?.readConfig?.()?.features?.ai === false ? 'off' : mode);
      await rpc.invokeBroadcastConfigRefresh();
      await reconcileWallpaperOnThemeSetting(rpc, parsed);
    }
    return await reply(res);
  } catch (err) {
    return await reply({ ok: false, config: rpc.getCdp?.()?.readConfig?.() || null, error: sanitizeSecretText(err?.message || 'config_write_failed') });
  }
}

async function handleRepoBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 4096) return;
  let parsed; try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  const action = parsed?.action || parsed?.type || parsed?.input?.action || parsed?.payload?.action || 'status';
  const inputPayload = parsed?.input && typeof parsed.input === 'object' && !Array.isArray(parsed.input) ? { ...parsed.input }
    : (parsed?.payload && typeof parsed.payload === 'object' && !Array.isArray(parsed.payload) ? { ...parsed.payload } : {});
  delete inputPayload._testOverrides; delete inputPayload.forceBusy; delete inputPayload.convDir; delete inputPayload.archiveDir;
  const passthroughKeys = ['confirm', 'purgeData', 'force', 'manual', 'channel', 'updateChannel', 'version', 'value', 'batchName', 'batch', 'lang', 'mode', 'oldMain', 'hours', 'listOnly', 'autoArchiveOnExit', 'addonId', 'manifestUrl', 'expectedManifestSha256'];
  for (const k of passthroughKeys) { if (inputPayload[k] === undefined && parsed?.[k] !== undefined) inputPayload[k] = parsed[k]; }
  if (inputPayload.version === undefined && typeof parsed?.input === 'string') inputPayload.version = parsed.input;
  const result = await rpc.invokeExecuteRepoAction({ ...inputPayload, action });
  if (reqId !== null) {
    const safeId = Number(reqId) | 0, payloadExpr = formatJsonArgForEval(result);
    await sendFireAndForgetEval(entry.session, `(() => { const r = ${payloadExpr}; if (window.__agPrismRepoBridge && typeof window.__agPrismRepoBridge.resolve === 'function') window.__agPrismRepoBridge.resolve(${safeId}, r); else if (typeof window.__agPrismRepoResolve === 'function') window.__agPrismRepoResolve(${safeId}, r); })()`, executionContextId);
  }
}

async function handleMetricsBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 4096) return;
  let parsed; try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (!reqId) return;
  const tel = rpc.telemetrySubsystem, documentGeneration = entry.sidebarDocument;
  let result;
  if (!tel._customMetricsProvider && tel.isDisabled()) {
    tel.releaseIdle(true); result = { connection: 'disabled', speed: null, groups: [] };
  } else {
    tel.beginActivity();
    try { result = await (await tel.ensureMetricsCollector(entry))(parsed.input || {}); }
    catch (err) { result = { connection: 'offline', error: sanitizeSecretText(err?.message || 'Metrics unavailable'), speed: null, groups: [] }; }
    finally { tel.endActivity(); if (!tel._customMetricsProvider && tel.isDisabled() && tel._telemetryInFlight === 0) tel.releaseIdle(true); }
  }
  if (entry.session.closed || entry.sidebarDocument !== documentGeneration) return;
  result = buildMetricsBindingReply(result, parsed?.input);
  await sendFireAndForgetEval(entry.session, `window.__agPrismMetricsResolve && window.__agPrismMetricsResolve(${Number(reqId) | 0}, ${formatJsonArgForEval(result)})`, executionContextId);
}

function logThoughtFailure(rpc, action, res) {
  if (res?.ok !== false || res?.cancelled) return;
  const host = typeof rpc?.log === 'function' ? rpc : typeof rpc?.channelOrchestrator?.log === 'function' ? rpc.channelOrchestrator : typeof rpc?.updateStorageSubsystem?.log === 'function' ? rpc.updateStorageSubsystem : null;
  if (!host) return;
  const err = sanitizeSecretText(res.error || res.reason || res.code || 'unknown').replace(/\s+/g, ' ').slice(0, 160);
  const now = typeof rpc._now === 'function' ? rpc._now() : Date.now();
  const key = `${action}|${err}`, prev = rpc._thoughtErrLog;
  if (prev && prev.key === key && now - prev.at < 15000) { prev.suppressed += 1; return; }
  const sup = prev && prev.key === key && prev.suppressed > 0 ? ` (+${prev.suppressed} suppressed)` : '';
  rpc._thoughtErrLog = { key, at: now, suppressed: 0 };
  host.log(`[!] thought:${action} failed: ${err}${sup}`);
}

async function handleThoughtBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 131072) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (reqId === null) return;
  const input = parsed?.input && typeof parsed.input === 'object' ? parsed.input : {};
  const action = parsed?.action || input.action || 'get-config';

  let svc = null, result;
  try {
    svc = await rpc.channelOrchestrator.ensureThoughtService();
    if (!svc) result = { ok: false, error: 'thought_service_unavailable' };
    else if (action === 'get-config') result = svc.getSanitizedConfig();
    else if (action === 'save-config') result = svc.saveConfig(input);
    else if (action === 'get-cache') {
      if (typeof svc._ensureCacheLoadedAsync === 'function') await svc._ensureCacheLoadedAsync();
      result = svc.getWarmCacheSnapshot(Number(input.limit) > 0 ? Number(input.limit) : 40, Number(input.maxChars) > 0 ? Number(input.maxChars) : 80000);
    } else if (action === 'cache-stats') {
      if (typeof svc._ensureCacheLoadedAsync === 'function') await svc._ensureCacheLoadedAsync();
      result = svc.getCacheStats();
    } else if (action === 'clear-cache') result = svc.clearCache();
    else if (action === 'cancel-translate') result = svc.cancelPending(input.requestId !== undefined || input.key !== undefined ? input : parsed?.requestId ?? parsed?.key ?? input);
    else if (action === 'fetch-models') result = await svc.fetchModels(input);
    else if (action === 'test-connection') result = await svc.testConnection(input);
    else if (action === 'diagnose') result = typeof svc.diagnose === 'function' ? await svc.diagnose(input) : { ok: false, error: 'diagnose_not_supported' };
    else if (action === 'translate-stream') {
      const THOUGHT_STREAM_FRAME_MS = 56;
      let lastSent = '', pendingPartial = null, sendingPartial = false, lastFrameAt = 0, frameTimer = null, streamDone = false;
      const clearFrameTimer = () => { if (frameTimer !== null) { rpc._clearTimeout(frameTimer); frameTimer = null; } };
      const scheduleFlushPartial = () => {
        if (streamDone || sendingPartial || pendingPartial === null || !entry || entry.session.closed) return;
        const elapsed = lastFrameAt > 0 ? rpc._now() - lastFrameAt : THOUGHT_STREAM_FRAME_MS;
        if (elapsed >= THOUGHT_STREAM_FRAME_MS) { clearFrameTimer(); void flushPartial(); return; }
        if (frameTimer === null) {
          frameTimer = rpc._setTimeout(() => { frameTimer = null; if (!streamDone && pendingPartial !== null) void flushPartial(); }, THOUGHT_STREAM_FRAME_MS - elapsed);
          frameTimer?.unref?.();
        }
      };
      const flushPartial = async () => {
        if (sendingPartial) return;
        sendingPartial = true;
        try {
          while (pendingPartial !== null) {
            if (streamDone || !entry || entry.session.closed) { pendingPartial = null; break; }
            const target = pendingPartial;
            pendingPartial = null;
            if (target === lastSent) continue;
            const frame = lastSent.length > 0 && target.startsWith(lastSent) ? { a: target.slice(lastSent.length), o: lastSent.length } : target;
            const safeId = Number(reqId) | 0;
            const chunkExpr = `window.__agPrismThoughtOnChunk && window.__agPrismThoughtOnChunk(${safeId}, ${serializeJsonForEval(frame)})`;
            try {
              await sendFireAndForgetEval(entry.session, chunkExpr, executionContextId, 0, { rethrow: true });
              lastSent = target;
              lastFrameAt = rpc._now();
            } catch { lastSent = ''; }
            if (pendingPartial !== null && !streamDone && rpc._now() - lastFrameAt < THOUGHT_STREAM_FRAME_MS) break;
          }
        } finally {
          sendingPartial = false;
          if (!streamDone && pendingPartial !== null) scheduleFlushPartial();
        }
      };
      try {
        result = await svc.translateThought({
          text: input.text || '', mode: input.mode || 'ai', priority: Number(input.priority || 0),
          requestId: input.requestId ? String(input.requestId) : '', force: Boolean(input.force),
          bypassCache: Boolean(input.bypassCache), targetLang: input.targetLang || input.lang || '',
          onPartial: (partialText) => {
            if (streamDone || !entry || entry.session.closed) return;
            pendingPartial = String(partialText || '');
            scheduleFlushPartial();
          },
        });
      } finally { streamDone = true; pendingPartial = null; clearFrameTimer(); }
    } else {
      result = { ok: false, error: `Unknown thought action: ${action}` };
    }
  } catch (err) {
    result = { ok: false, error: sanitizeSecretText(err?.message || err) };
  }
  logThoughtFailure(rpc, action, result);
  const saved = action === 'save-config' && result?.ok;
  if (saved) refreshLlmCacheFromLegacy(rpc, rpc.getCdp?.()?.readConfig?.()?.features?.ai === false ? 'off' : undefined, input, svc?.configFile);
  if (!entry.session.closed) {
    await sendFireAndForgetEval(entry.session, `window.__agPrismThoughtResolve && window.__agPrismThoughtResolve(${Number(reqId) | 0}, ${formatJsonArgForEval(result)})`, executionContextId);
  }
  if (saved) {
    const sync = "try { window.__agPrismSuggesterSettingsUi?.reloadProfiles?.(); window.__agPrismSuggester?.sync?.(); } catch {}";
    const selfExpr = `(() => { ${sync} ${REFRESH_DOCK_AI} })()`;
    const peerExpr = `(() => { ${sync} ${REFRESH_DOCK_AI} try { (document.getElementById?.('ag-cs-settings-sec') || document.getElementById?.('ag-prism-settings-sec'))?.__prismThoughtUiHandle?.reloadConfig?.(); } catch {} })()`;
    const tasks = entry.session.closed ? [] : [sendFireAndForgetEval(entry.session, selfExpr, executionContextId, 2000)];
    for (const other of rpc.sessionRegistry.sessions.values()) {
      if (!other || other === entry) continue;
      const target = resolveTrustedBroadcastContextId(other);
      if (target.ok) tasks.push(sendFireAndForgetEval(other.session, peerExpr, target.contextId, 2000));
    }
    if (tasks.length > 0) await Promise.allSettled(tasks);
  }
}

async function handleUsageBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 65536) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (reqId === null) return;
  const tel = rpc.telemetrySubsystem;
  const cfg = rpc.getCdp?.()?.readConfig?.() || {};
  let result = { ok: true, disabled: true, usage: null };
  if (cfg.telemetryModule !== 'off' && cfg.telemetryModule !== false && !tel.isDisabled?.(cfg)) {
    tel.beginActivity();
    try {
      const scopeKey = typeof parsed.scopeKey === 'string' ? parsed.scopeKey.trim() : '';
      result = await tel.fetchUsageRollupBatch(parsed.items, {
        action: parsed.action || 'fetch-batch', includeSummaries: Boolean(parsed.includeSummaries), entry,
        ...(scopeKey ? { scopeKey } : {}),
      });
    } catch (err) {
      result = { ok: false, error: sanitizeSecretText(err?.message || err), records: [] };
    } finally { tel.endActivity(); }
  }
  if (!entry.session.closed) {
    const safeId = Number(reqId) | 0;
    const resolveExpr = `window.__agPrismUsageResolve && window.__agPrismUsageResolve(${safeId}, ${formatJsonArgForEval(result)})`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
}

async function handleInlineDiffBinding(_rpc, entry, payload, executionContextId) {
  const initialCtx = typeof executionContextId === 'number' ? entry.contextFrames?.get(executionContextId) : undefined;
  const expectedDocGen = typeof entry.sidebarDocument === 'number' ? entry.sidebarDocument : null;
  const checkCtx = () =>
    isTrustedHostContext(entry, executionContextId, expectedDocGen, {
      expectedContext: initialCtx,
      requireTrackedFrames: true,
    });
  if (!checkCtx()) return;
  if (typeof payload !== 'string' || payload.length > INLINE_DIFF_MAX_PAYLOAD_BYTES) return;
  if (Buffer.byteLength(payload, 'utf8') > INLINE_DIFF_MAX_PAYLOAD_BYTES) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
  if (!Number.isSafeInteger(parsed.id) || parsed.id < 0) return;
  if (parsed.action === 'readProjectGitStatus') {
    const gitResp = await readProjectGitStatus(parsed.projects).catch(() => ({ ok: false, error: 'internal_error' }));
    if (checkCtx()) await sendFireAndForgetEval(entry.session, `window.__agPrismProjectGitResolve?.(${serializeJsonForEval(Math.trunc(Number(parsed.id)))}, ${formatJsonArgForEval(gitResp)})`, executionContextId);
    return gitResp;
  }
  if (parsed.action !== 'readInlineDiff') return;
  if (typeof parsed.uri !== 'string' || parsed.uri.length > INLINE_DIFF_MAX_URI_LENGTH) return;

  const reqId = serializeJsonForEval(Math.trunc(Number(parsed.id)));
  const hints =
    parsed.hints && typeof parsed.hints === 'object' && !Array.isArray(parsed.hints)
      ? {
          additions: Number.isSafeInteger(parsed.hints.additions) && parsed.hints.additions >= 0 ? parsed.hints.additions : 0,
          deletions: Number.isSafeInteger(parsed.hints.deletions) && parsed.hints.deletions >= 0 ? parsed.hints.deletions : 0,
          ...(parsed.hints.isCreated === true ? { isCreated: true } : {}),
        }
      : undefined;
  const rpcOpts = {};
  if (hints) rpcOpts.hints = hints;
  if (parsed.expand === true) rpcOpts.expand = true;
  let resp;
  try {
    resp = await readSafeInlineDiff(parsed.uri, rpcOpts);
  } catch {
    resp = { ok: false, error: 'internal_error' };
  }
  if (checkCtx()) {
    const resolveExpr = `window.__agPrismInlineDiffResolve?.(${reqId}, ${formatJsonArgForEval(resp)})`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
  return resp;
}

async function handleOmniBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 65536) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (reqId === null) return;
  const action = typeof parsed.action === 'string' ? parsed.action : '';
  const mergedParams = {
    ...parsed,
    ...(parsed.params && typeof parsed.params === 'object' ? parsed.params : {}),
    ...(parsed.input && typeof parsed.input === 'object' ? parsed.input : {}),
    ...(parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : {}),
  };
  let result;
  if (!rpc.channelOrchestrator.isChannelEnabled('omni')) {
    result = { ok: false, error: 'omni_disabled' };
  } else {
    try {
      const srv = await rpc.channelOrchestrator.ensureOmniServer();
      result = await srv.handleRpcAction(action, mergedParams);
    } catch (err) {
      result = { ok: false, error: sanitizeSecretText(err?.message || err) };
    }
  }
  if (!entry.session.closed) {
    const safeId = Number(reqId) | 0;
    const jsonRes = formatJsonArgForEval(result);
    const resolveExpr = `(() => { const r = ${jsonRes}; const b = window.__agPrismOmniBridge; if (b && typeof b.resolve === 'function') b.resolve(${safeId}, r); if (typeof window.__agPrismOmniResolve === 'function' && (!b || window.__agPrismOmniResolve !== b.resolve)) window.__agPrismOmniResolve(${safeId}, r); })()`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
}

async function handleSidebarBinding(rpc, entry, payload, executionContextId) {
  const initialCtx = typeof executionContextId === 'number' ? entry.contextFrames?.get(executionContextId) : undefined;
  const services = rpc.channelOrchestrator.services;
  const checkHost = () => isTrustedHostContext(entry, executionContextId, null, { stopped: Boolean(services._sidebarStopped), expectedContext: initialCtx, requireTrackedFrames: true, strictContextType: true });
  if (!checkHost()) return;
  const cdp = rpc.getCdp();
  if (cdp?.readConfig?.()?.sidebarStudio !== 'on') {
    return { ok: false, error: 'Chat Beta is disabled' };
  }
  if (typeof payload !== 'string') return;
  const SIDEBAR_MAX_PAYLOAD_BYTES = 12 * 1024 * 1024;
  if (payload.length > SIDEBAR_MAX_PAYLOAD_BYTES) return;
  const payloadBytes = Buffer.byteLength(payload, 'utf8');
  if (payloadBytes > SIDEBAR_MAX_PAYLOAD_BYTES) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  if (!parsed || typeof parsed !== 'object' || !Number.isSafeInteger(parsed.id) || parsed.id < 1) return;
  if (parsed.action !== 'import-spark-file' && payloadBytes > 128 * 1024) return;
  const { id, input: _transportCopy, ...request } = parsed;
  const safeId = serializeJsonForEval(Math.trunc(Number(id)));
  const unavailable = {
    ok: false,
    error: { code: 'CAPABILITY_UNAVAILABLE', message: 'Sidebar Studio service unavailable', retryable: true },
  };
  let result = unavailable;
  try {
    if (rpc.getCdp()?.readConfig?.()?.sidebarStudio === 'on') {
      const svc = await rpc.channelOrchestrator.ensureSidebarService();
      if (!checkHost()) return;
      if (typeof svc?.handleRpc === 'function') result = await svc.handleRpc(request);
    } else {
      result = { ok: false, error: 'Chat Beta is disabled' };
    }
  } catch {}
  if (checkHost()) {
    const jsonRes = formatJsonArgForEval(result);
    const resolveExpr = `(() => { const r = ${jsonRes}; const b = window.__agPrismSidebarBridge; if (b && typeof b.resolve === 'function') b.resolve(${safeId}, r); if (typeof window.__agPrismSidebarResolve === 'function' && (!b || window.__agPrismSidebarResolve !== b.resolve)) window.__agPrismSidebarResolve(${safeId}, r); })()`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
  return result;
}

async function sendStudioResolve(entry, ctxId, reqId, payload, ns, raw = false) {
  const safeId = Number(reqId) | 0;
  const rExpr = raw ? serializeJsonForEval(payload) : formatJsonArgForEval(payload);
  const expr = `(() => { const r = ${rExpr}; if (typeof window.__agPrism${ns}Resolve === 'function') window.__agPrism${ns}Resolve(${safeId}, r); else if (window.__agPrism${ns}Bridge && typeof window.__agPrism${ns}Bridge.resolve === 'function') window.__agPrism${ns}Bridge.resolve(${safeId}, r); })()`;
  await sendFireAndForgetEval(entry.session, expr, ctxId);
}

function parseStudioBinding(rpc, entry, payload, ctxId, maxBytes, stopKey) {
  const expectedContext = typeof ctxId === 'number' ? entry.contextFrames?.get(ctxId) : undefined;
  const expectedDocGen = typeof entry.sidebarDocument === 'number' ? entry.sidebarDocument : null;
  const services = rpc.channelOrchestrator.services;
  const checkCtx = () => isTrustedHostContext(entry, ctxId, expectedDocGen, { stopped: Boolean(services[stopKey]), expectedContext });
  if (!checkCtx() || typeof payload !== 'string' || payload.length > maxBytes || Buffer.byteLength(payload, 'utf8') > maxBytes) return null;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return null; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const reqId = Number.isSafeInteger(parsed.id) && parsed.id >= 0 ? parsed.id : null;
  if (reqId === null) return null;
  const action = typeof parsed.action === 'string' ? parsed.action.trim() : '';
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  return { checkCtx, parsed, reqId, action, actionPayload: isObj(parsed.payload) ? parsed.payload : (isObj(parsed.input) ? parsed.input : {}) };
}

async function handleWallpaperBinding(rpc, entry, payload, executionContextId) {
  const req = parseStudioBinding(rpc, entry, payload, executionContextId, WALLPAPER_MAX_PAYLOAD_BYTES, '_wallpaperStopped');
  if (!req) return;
  const { checkCtx, parsed, reqId, action, actionPayload } = req;
  if (action !== 'set-theme' && !WALLPAPER_ALLOWED_ACTIONS.has(action)) {
    const errRes = { ok: false, error: `Unknown wallpaper action: ${action || 'empty'}` };
    if (checkCtx()) await sendStudioResolve(entry, executionContextId, reqId, errRes, 'Wallpaper', true);
    return errRes;
  }
  const rawEp = Number(parsed.clientEpoch ?? parsed.payload?.clientEpoch ?? parsed.input?.clientEpoch);
  const clientEp = Number.isSafeInteger(rawEp) && rawEp > 0 ? rawEp : 0;
  let prevAck = 0, acked = false;
  if (clientEp > 0 && action === 'set-theme' && checkCtx()) {
    prevAck = Number(entry.pendingAckEpoch || 0);
    entry.pendingAckEpoch = Math.max(prevAck, clientEp);
    acked = true;
  }
  const revertAck = () => { if (acked && entry.pendingAckEpoch === clientEp && prevAck < clientEp) entry.pendingAckEpoch = prevAck; };
  let result;
  try { result = await rpc.executeWallpaperRpc(action, actionPayload, { entry, executionContextId, broadcastAll: true }); }
  catch (err) { revertAck(); throw err; }
  if (result?.ok === false) revertAck();
  if (checkCtx()) await sendStudioResolve(entry, executionContextId, reqId, result, 'Wallpaper');
  return result;
}

async function handleSuggesterBinding(rpc, entry, payload, executionContextId) {
  const req = parseStudioBinding(rpc, entry, payload, executionContextId, SUGGESTER_MAX_PAYLOAD_BYTES, '_suggesterStopped');
  if (!req) return;
  const { checkCtx, reqId, action, actionPayload } = req;
  if (!SUGGESTER_ALLOWED_ACTIONS.has(action)) {
    const errRes = { ok: false, error: `Unknown suggester action: ${action || 'empty'}` };
    if (checkCtx()) await sendStudioResolve(entry, executionContextId, reqId, errRes, 'Suggester', true);
    return errRes;
  }

  let result;
  let svc = null;
  try {
    svc = await rpc.channelOrchestrator.ensureSuggesterService();
    result = !svc || typeof svc.handleAction !== 'function'
      ? { ok: false, error: 'suggester_service_unavailable' }
      : await svc.handleAction(action, actionPayload);
  } catch (err) {
    result = { ok: false, error: sanitizeSecretText(err?.message || err) };
  }
  const saved = action === 'save-config' && result?.ok;
  if (saved) refreshLlmCacheFromLegacy(rpc, rpc.getCdp?.()?.readConfig?.()?.features?.ai === false ? 'off' : undefined);

  if (checkCtx()) await sendStudioResolve(entry, executionContextId, reqId, result, 'Suggester');

  const shouldBroadcastSync =
    saved ||
    (action === 'test-connection' && Boolean(Array.isArray(actionPayload?.profiles) || (result && result.ok)));
  if (shouldBroadcastSync) {
    let syncConfig = result?.config && typeof result.config === 'object' ? result.config : null;
    let syncBackend = result?.backend !== undefined ? result.backend : null;
    if (!syncConfig && svc) {
      try {
        if (typeof svc.getPublicState === 'function') {
          const pub = await svc.getPublicState();
          if (pub && typeof pub === 'object') {
            syncConfig = pub.config && typeof pub.config === 'object' ? pub.config : null;
            syncBackend = pub.backend !== undefined ? pub.backend : null;
          }
        } else if (typeof svc.getConfigSync === 'function') {
          syncConfig = svc.getConfigSync();
        }
      } catch {}
    }
    const applyStmt = syncConfig
      ? `try { window.__agPrismSuggester?.applyConfig?.(${serializeJsonForEval(syncConfig)}, ${serializeJsonForEval(syncBackend)}); } catch {}`
      : '';
    const thoughtReloadStmt =
      "try { const sec = document.getElementById?.('ag-cs-settings-sec') || document.getElementById?.('ag-prism-settings-sec'); sec?.__prismThoughtUiHandle?.reloadConfig?.(); } catch {}";
    const selfSyncExpr = `(() => { ${thoughtReloadStmt} ${applyStmt} ${saved ? REFRESH_DOCK_AI : ''} })()`;
    const peerSyncExpr = `(() => { ${applyStmt} try { window.__agPrismSuggesterSettingsUi?.reloadProfiles?.(); } catch {} ${thoughtReloadStmt} ${saved ? REFRESH_DOCK_AI : ''} })()`;
    const broadcastTasks = [];
    if (checkCtx()) {
      broadcastTasks.push(sendFireAndForgetEval(entry.session, selfSyncExpr, executionContextId, 2000));
    }
    for (const other of rpc.sessionRegistry.sessions.values()) {
      if (!other || other === entry || other.suggesterSkipped) continue;
      const target = resolveTrustedBroadcastContextId(other);
      if (!target.ok) continue;
      broadcastTasks.push(sendFireAndForgetEval(other.session, peerSyncExpr, target.contextId, 2000));
    }
    if (broadcastTasks.length > 0) await Promise.allSettled(broadcastTasks);
  }
  return result;
}

const PARTITIONS_RPC_HELPERS = Object.freeze({ isTrustedHostContext, resolveTrustedBroadcastContextId, sendFireAndForgetEval });
const dispatchProjectPartitionsBinding = (rpc, entry, payload, ctxId) => handleProjectPartitionsBinding(rpc, entry, payload, ctxId, PARTITIONS_RPC_HELPERS);
const dispatchPromptEnhancerBinding = (rpc, entry, payload, ctxId) => handlePromptEnhancerBinding(rpc, entry, payload, ctxId, PARTITIONS_RPC_HELPERS);
const dispatchComposerDraftsBinding = (rpc, entry, payload, ctxId) => handleComposerDraftsBinding(rpc, entry, payload, ctxId, PARTITIONS_RPC_HELPERS);
const dispatchPrismDockBinding = createPrismDockDispatcher(handlePrismDockBinding, PARTITIONS_RPC_HELPERS);

const STATIC_BINDING_TABLE = Object.freeze({
  [REPO_BINDING]: handleRepoBinding, [METRICS_BINDING]: handleMetricsBinding, [THOUGHT_BINDING]: handleThoughtBinding,
  [USAGE_BINDING]: handleUsageBinding, [INLINE_DIFF_BINDING]: handleInlineDiffBinding, [OMNI_BINDING]: handleOmniBinding,
  [SIDEBAR_BINDING]: handleSidebarBinding, [WALLPAPER_BINDING]: handleWallpaperBinding, [SUGGESTER_BINDING]: handleSuggesterBinding,
  [PROMPT_ENHANCER_BINDING]: dispatchPromptEnhancerBinding, [PARTITIONS_BINDING]: dispatchProjectPartitionsBinding,
  [COMPOSER_DRAFTS_BINDING]: dispatchComposerDraftsBinding,
  [PRISM_DOCK_BINDING]: dispatchPrismDockBinding,
});

export class RpcDispatcher {
  constructor({
    getCdp = () => null, sessionRegistry = null, channelOrchestrator = null, telemetrySubsystem = null,
    updateStorageSubsystem = null, invokeExecuteRepoAction = null, invokeBroadcastConfigRefresh = null,
    invokeEnsureMainFrameId = null, invokeVerifyAndHealEntry = null, clock = null,
  } = {}) {
    this._getCdp = getCdp; this.sessionRegistry = sessionRegistry; this.channelOrchestrator = channelOrchestrator;
    this.telemetrySubsystem = telemetrySubsystem; this.updateStorageSubsystem = updateStorageSubsystem;
    this._invokeExecuteRepoAction = invokeExecuteRepoAction; this._invokeBroadcastConfigRefresh = invokeBroadcastConfigRefresh;
    this._invokeEnsureMainFrameId = invokeEnsureMainFrameId; this._invokeVerifyAndHealEntry = invokeVerifyAndHealEntry;
    this._now = typeof clock?.now === 'function' ? clock.now : Date.now;
    this._setTimeout = typeof clock?.setTimeout === 'function' ? clock.setTimeout : setTimeout;
    this._clearTimeout = typeof clock?.clearTimeout === 'function' ? clock.clearTimeout : clearTimeout;
  }

  getCdp() { return this._getCdp(); }
  resolveTrustedBroadcastContextId(other) { return resolveTrustedBroadcastContextId(other); }

  invokeExecuteRepoAction(payload) { return typeof this._invokeExecuteRepoAction === 'function' ? this._invokeExecuteRepoAction(payload) : this.updateStorageSubsystem.executeRepoAction(payload); }
  invokeBroadcastConfigRefresh() { return typeof this._invokeBroadcastConfigRefresh === 'function' ? this._invokeBroadcastConfigRefresh() : this.channelOrchestrator.broadcastConfigRefresh(); }
  invokeEnsureMainFrameId(entry, timeoutMs, retries) { return typeof this._invokeEnsureMainFrameId === 'function' ? this._invokeEnsureMainFrameId(entry, timeoutMs, retries) : this.sessionRegistry.ensureMainFrameId(entry, timeoutMs, retries); }
  invokeVerifyAndHealEntry(entry, force = false) { return typeof this._invokeVerifyAndHealEntry === 'function' ? this._invokeVerifyAndHealEntry(entry, force) : this.channelOrchestrator?.verifyAndHealEntry?.(entry, force); }
  deliverWallpaperRuntimeToEntry(e, ctx) { return deliverWallpaperRuntimeToEntry(this, e, ctx); }
  deliverWallpaperHudToEntry(e, ctx, opts) { return deliverWallpaperHudToEntry(this, e, ctx, opts); }
  dispatchWallpaperUiCommand(cmd, opts) { return dispatchWallpaperUiCommand(this, cmd, opts); }
  broadcastWallpaperConfigToWindows(cfg, opts) { return broadcastWallpaperConfigToWindows(this, cfg, opts); }
  executeWallpaperRpc(action, payload, opts) { return executeWallpaperRpc(this, action, payload, opts); }

  async handleBindingCall(entry, { name, payload, executionContextId }) {
    if (!isTrustedMainFrameBindingCall(entry, executionContextId)) {
      if (!entry || entry.mainFrameId || entry.session?.closed) return;
      const meta = typeof executionContextId === 'number' && entry.contextFrames instanceof Map ? entry.contextFrames.get(executionContextId) : null;
      if (meta && (meta.isDefault !== true || (meta.type && meta.type !== 'default'))) return;
      await this.invokeEnsureMainFrameId(entry, 3000, 0);
      if (!isTrustedMainFrameBindingCall(entry, executionContextId)) return;
    }
    const cdp = this.getCdp();
    if (name === cdp?.SETTING_BINDING || name === cdp?.LEGACY_SETTING_BINDING) return handleSettingBinding(this, entry, payload, executionContextId);
    if (name === (cdp?.WALLPAPER_BINDING || WALLPAPER_BINDING)) return handleWallpaperBinding(this, entry, payload, executionContextId);
    if (name === (cdp?.SUGGESTER_BINDING || SUGGESTER_BINDING)) return handleSuggesterBinding(this, entry, payload, executionContextId);
    if (name === (cdp?.PROMPT_ENHANCER_BINDING || PROMPT_ENHANCER_BINDING)) return dispatchPromptEnhancerBinding(this, entry, payload, executionContextId);
    if (name === (cdp?.COMPOSER_DRAFTS_BINDING || COMPOSER_DRAFTS_BINDING)) return dispatchComposerDraftsBinding(this, entry, payload, executionContextId);
    if (name === (cdp?.PARTITIONS_BINDING || PARTITIONS_BINDING)) return dispatchProjectPartitionsBinding(this, entry, payload, executionContextId);
    const handler = STATIC_BINDING_TABLE[name];
    if (typeof handler === 'function') return handler(this, entry, payload, executionContextId);
  }
}
