// 局部通道按需直投与自定义资产单通道同步辅助（从 channel-orchestrator.mjs 解耦）
import { recordChannelSuccess, recordChannelSkipped } from './session-fsm.mjs';
import {
  replaceEntryNewDocScript,
  cleanupChannelOnEntry,
  healSingleChannelOnEntry,
  recordChannelEvalFailure,
} from './channel-sync-engine.mjs';

export async function deliverSettingsChannelToEntry(orch, entry, executionContextId = null) {
  if (!entry || entry.session.closed || entry._settingsChannelInFlight) return false;
  const expr = orch.ensureSettingsExpr();
  if (!expr) return false;
  entry._settingsChannelInFlight = true;
  try {
    const evalParams = { expression: expr, returnByValue: true };
    if (typeof executionContextId === 'number' && executionContextId > 0) evalParams.contextId = executionContextId;
    let caughtErr = null;
    const res = await entry.session.send('Runtime.evaluate', evalParams, 5000).catch((err) => {
      caughtErr = err;
      return null;
    });
    const val = res?.result?.value;
    if (val?.ok) {
      entry.settingsChannelDelivered = true;
      recordChannelSuccess(entry, 'settings', { codeHash: orch.getChannelExprHash('settings', expr) });
      return true;
    }
    const errObj = caughtErr
      ? { ok: false, status: 'eval-error', error: String(caughtErr.message || caughtErr).slice(0, 300), stack: String(caughtErr.stack || '').slice(0, 600) }
      : res?.exceptionDetails
        ? { ok: false, status: 'eval-error', error: String(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'exception').slice(0, 300) }
        : val;
    recordChannelEvalFailure(orch, entry, 'settings', errObj, { stage: 'apply' });
    return false;
  } finally {
    entry._settingsChannelInFlight = false;
  }
}

export async function deliverHomeStudioChannelToEntry(orch, entry, executionContextId = null) {
  if (!entry || entry.session.closed || entry._homeStudioChannelInFlight) return false;
  const cdp = orch.getCdp();
  const cfgNow = typeof cdp?.readConfig === 'function' ? cdp.readConfig() : null;
  const spec = orch.getRegisteredChannel('homeStudio');
  if (!orch.hasChannelFile(spec) || !orch.isChannelEnabled(spec, cfgNow)) return false;
  const expr = orch.ensureChannelExpr(spec, cfgNow);
  if (!expr) return false;
  const hsHash = orch.getChannelExprHash(spec, expr);
  const hsSig = orch.getChannelCfgSig(spec, cfgNow, expr);
  entry._homeStudioChannelInFlight = true;
  try {
    if (!entry.homeStudioScriptId || entry.lastHomeStudioScriptSig !== hsSig) {
      const id = await replaceEntryNewDocScript(entry, 'homeStudioScriptId', expr);
      if (id) entry.lastHomeStudioScriptSig = hsSig;
    }
    const evalParams = { expression: expr, returnByValue: true };
    if (typeof executionContextId === 'number' && executionContextId > 0) evalParams.contextId = executionContextId;
    let caughtErr = null;
    const res = await entry.session.send('Runtime.evaluate', evalParams, 5000).catch((err) => {
      caughtErr = err;
      return null;
    });
    const val = res?.result?.value;
    if (val?.ok) {
      entry.homeStudioMounted = !val.skippedByLiveCfg;
      entry.lastHomeStudioSig = hsSig;
      if (val.skippedByLiveCfg) recordChannelSkipped(entry, 'homeStudio', { codeHash: hsHash });
      else recordChannelSuccess(entry, 'homeStudio', { codeHash: hsHash, scriptId: entry.homeStudioScriptId });
      return true;
    }
    const errObj = caughtErr
      ? { ok: false, status: 'eval-error', error: String(caughtErr.message || caughtErr).slice(0, 300), stack: String(caughtErr.stack || '').slice(0, 600) }
      : res?.exceptionDetails
        ? { ok: false, status: 'eval-error', error: String(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'exception').slice(0, 300) }
        : val;
    recordChannelEvalFailure(orch, entry, 'homeStudio', errObj, { stage: 'apply' });
    return false;
  } finally {
    entry._homeStudioChannelInFlight = false;
  }
}

export async function syncChannelOnEntry(orch, id, entry, cfgOverride = null, { runCleanup = true } = {}) {
  const spec = orch.getRegisteredChannel(id);
  if (!spec || !entry || entry.session?.closed) return;
  const cdp = orch.getCdp();
  const cfg = cfgOverride || (typeof cdp?.readConfig === 'function' ? cdp.readConfig() : null);
  if (!orch.isChannelEnabled(spec, cfg) || !orch.hasChannelFile(spec)) {
    if (runCleanup) await cleanupChannelOnEntry(orch, entry, spec);
    return;
  }
  await healSingleChannelOnEntry(orch, entry, spec, cfg, null, { forceEval: true });
}

export async function refreshCustomAssetsChannel(orch, opts = {}) {
  const cdp = orch.getCdp();
  const cfg = typeof cdp?.readConfig === 'function' ? cdp.readConfig() : null;
  orch.buildChannelExpr('customAssets', cfg, opts?.forceEval ? { noCache: true } : orch.getChannelCacheOpts(true));
  let updated = 0;
  const sessions = orch.sessionRegistry?.sessions?.values?.();
  if (sessions) {
    for (const entry of sessions) {
      if (!entry || entry.session?.closed || !entry.sidebarHostVerified) continue;
      await syncChannelOnEntry(orch, 'customAssets', entry, cfg, { runCleanup: true });
      updated += 1;
    }
  }
  return { ok: true, refreshed: true, updated };
}
