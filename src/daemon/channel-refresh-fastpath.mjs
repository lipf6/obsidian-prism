// Obsidian Prism 配置热刷新快路径（差量重编受影响通道 + 指纹比对 + 轻量 eval 封装，严守 Law 2）
import { recordChannelFailure } from './session-fsm.mjs';

export function cloneConfigSnapshot(cfg) {
  if (!cfg || typeof cfg !== 'object') return null;
  const out = {};
  for (const [k, v] of Object.entries(cfg)) {
    out[k] = v && typeof v === 'object' ? (Array.isArray(v) ? [...v] : { ...v }) : v;
  }
  return out;
}

export function diffConfigKeys(prevCfg, nextCfg) {
  const changed = new Set();
  const prev = prevCfg && typeof prevCfg === 'object' ? prevCfg : {};
  const next = nextCfg && typeof nextCfg === 'object' ? nextCfg : {};
  for (const key of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    const a = prev[key];
    const b = next[key];
    if (a === b) continue;
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      try {
        if (JSON.stringify(a) === JSON.stringify(b)) continue;
      } catch {}
    }
    changed.add(key);
  }
  return changed;
}

function shouldRebuildSpecOnDiff(orch, spec, cfg, changedKeys) {
  if (changedKeys.has('language') || changedKeys.has('lang')) return true;
  const keys = Array.isArray(spec.configKeys) ? spec.configKeys : [];
  if (keys.some((k) => changedKeys.has(k))) return true;
  if (changedKeys.has('features') && (keys.length === 0 || ['wallpaper', 'mascot', 'mascotBond', 'suggester', 'promptEnhancer'].includes(spec.id))) {
    return true;
  }
  if (orch.isChannelEnabled(spec, cfg) && !orch.getChannelExpr(spec.id)) return true;
  return false;
}

export function syncBundleForConfigRefresh(orch, preCfg, persistentSpecs, isEnabledFn) {
  const cdp = orch.getCdp?.();
  const canFastPath = Boolean(
    typeof orch.injectExpr === 'string' && orch.injectExpr.length > 0 &&
    orch._lastBroadcastCfg && typeof orch._lastBroadcastCfg === 'object' &&
    typeof orch.readCdpFileSig === 'function' && orch._cdpFileSig && orch.readCdpFileSig() === orch._cdpFileSig &&
    typeof orch.getChannelCacheOpts === 'function' && typeof orch.buildChannelExpr === 'function' &&
    typeof cdp?.buildInjectExpression === 'function'
  );
  if (!canFastPath) {
    orch.invokeRebuildBundle({ deferDiskCacheWrite: true });
    const latestCfg = typeof cdp?.readConfig === 'function' ? cdp.readConfig() : preCfg;
    if (latestCfg) orch._lastBroadcastCfg = cloneConfigSnapshot(latestCfg);
    return { fastPath: false, changedKeys: null, currentCfg: latestCfg || {} };
  }

  const currentCfg = typeof cdp.readConfig === 'function' ? cdp.readConfig() : (preCfg || {});
  const changedKeys = diffConfigKeys(orch._lastBroadcastCfg, currentCfg);
  if (changedKeys.size === 0) {
    const missingSpecs = persistentSpecs.filter(
      (spec) => isEnabledFn(orch, spec, currentCfg) && !(spec.id === 'omni' && !orch.services?.omniServer) && !orch.getChannelExpr?.(spec.id)
    );
    if (missingSpecs.length === 0) {
      return { fastPath: true, changedKeys, currentCfg };
    }
    const cacheOpts = orch.getChannelCacheOpts(true);
    let builtAny = false;
    if (cacheOpts && !cacheOpts.deferCacheWrite) cacheOpts.deferCacheWrite = true;
    for (const spec of missingSpecs) {
      orch.buildChannelExpr(spec, currentCfg, cacheOpts, { allowSidebarWithoutReadConfig: true });
      if (cacheOpts) builtAny = true;
    }
    if (builtAny && orch.isRunning?.()) orch.scheduleBundleCacheFlush?.();
    return { fastPath: true, changedKeys, currentCfg };
  }

  const cacheOpts = orch.getChannelCacheOpts(true);
  let builtAny = false;
  if (cacheOpts && !cacheOpts.deferCacheWrite) cacheOpts.deferCacheWrite = true;
  orch.injectExpr = cacheOpts ? cdp.buildInjectExpression(currentCfg, cacheOpts) : cdp.buildInjectExpression(currentCfg);
  const m = typeof orch.injectExpr === 'string' ? orch.injectExpr.match(/"codeHash":"([^"]+)"/) : null;
  orch.codeHash = m ? m[1] : '';
  if (cacheOpts) builtAny = true;

  if (changedKeys.has('language') || changedKeys.has('lang') || changedKeys.has('hostLocalization') || changedKeys.has('compatSeeded')) {
    orch.swarmManager?.resetCompiledCache?.();
    orch.setChannelExpr?.('settings', '');
  }

  for (const spec of persistentSpecs) {
    if (!shouldRebuildSpecOnDiff(orch, spec, currentCfg, changedKeys)) continue;
    if (!isEnabledFn(orch, spec, currentCfg) && spec.id !== 'omni' && (!spec.tracksSkippedNonHost || spec.id === 'composerDrafts')) {
      orch.setChannelExpr?.(spec.id, '');
      if (spec.id === 'composerDrafts') {
        const wasOn = Boolean(orch._lastBroadcastCfg && (orch._lastBroadcastCfg.composerDrafts === 'on' || orch._lastBroadcastCfg.composerDrafts === true));
        try { orch.releaseComposerDraftsOnOff?.({ purge: wasOn }); } catch {}
      }
      continue;
    }
    orch.buildChannelExpr(spec, currentCfg, cacheOpts, { allowSidebarWithoutReadConfig: true });
    if (cacheOpts) builtAny = true;
  }

  if (builtAny && orch.isRunning?.()) orch.scheduleBundleCacheFlush?.();
  orch._lastBroadcastCfg = cloneConfigSnapshot(currentCfg);
  return { fastPath: true, changedKeys, currentCfg };
}

export function evalFireAndForgetSafe(session, expr, timeoutMs = 0, executionContextId = null) {
  if (!session || session.closed || !expr) return Promise.resolve();
  let trimmed = String(expr).trim();
  while (trimmed.endsWith(';')) trimmed = trimmed.slice(0, -1).trimEnd();
  const expression = `${trimmed};void 0`;
  const hasCtx = typeof executionContextId === 'number' && executionContextId > 0;
  const hasOwnEval = Object.prototype.hasOwnProperty.call(session, 'evaluate') && typeof session.evaluate === 'function';
  if (typeof session.send === 'function' && (hasCtx || !hasOwnEval || Boolean(session.parent))) {
    const params = { expression, returnByValue: false, awaitPromise: false };
    if (hasCtx) params.contextId = executionContextId;
    const p = timeoutMs > 0 ? session.send('Runtime.evaluate', params, timeoutMs) : session.send('Runtime.evaluate', params);
    return p.catch(() => {});
  }
  if (typeof session.evaluate === 'function') {
    const p = timeoutMs > 0 ? session.evaluate(expr, false, timeoutMs) : session.evaluate(expr);
    return p.catch(() => {});
  }
  return Promise.resolve();
}

export async function evalChannelExpressionSafe(session, expr, timeoutMs) {
  try {
    return timeoutMs > 0 ? await session.evaluate(expr, false, timeoutMs) : await session.evaluate(expr);
  } catch (err) {
    return {
      ok: false,
      status: 'eval-error',
      error: String(err && err.message ? err.message : err || 'evaluate-threw').slice(0, 300),
      stack: String(err && err.stack ? err.stack : '').slice(0, 600),
    };
  }
}

export function extractChannelFailureDetail(evalRes) {
  if (!evalRes || typeof evalRes !== 'object') {
    return { error: 'empty-eval-result', stack: '', hasCrashDetail: false };
  }
  const errStr = typeof evalRes.error === 'string' && evalRes.error.trim() ? evalRes.error.trim() : '';
  const statusStr = typeof evalRes.status === 'string' && evalRes.status.trim() ? evalRes.status.trim() : '';
  const stackStr = typeof evalRes.stack === 'string' && evalRes.stack.trim() ? evalRes.stack.trim() : '';
  return {
    error: errStr || statusStr || 'channel-eval-failed',
    stack: stackStr,
    hasCrashDetail: Boolean(errStr || statusStr === 'error' || statusStr === 'eval-error'),
  };
}

export function recordChannelEvalFailure(orch, entry, channelId, evalRes, { now = Date.now(), stage = '' } = {}) {
  const detail = extractChannelFailureDetail(evalRes);
  const redactedErr = typeof orch?.redact === 'function' ? orch.redact(detail.error) : detail.error;
  const st = recordChannelFailure(entry, channelId, { now, error: redactedErr, stage });
  if (detail.hasCrashDetail && typeof orch?.log === 'function') {
    const stackPreview = detail.stack
      ? ` | ${String(typeof orch.redact === 'function' ? orch.redact(detail.stack) : detail.stack).replace(/[\r\n]+/g, ' ').slice(0, 220)}`
      : '';
    orch.log(`[!] Channel "${channelId}" failed [${stage || 'unknown'}] (fails=${st?.failCount || 1}): ${st?.lastError || redactedErr}${stackPreview}`);
  }
  return st;
}
