// Obsidian Prism 全 18 通道表驱动挂载、3 级关键路径流水线、按需 Ch8 下发、配置广播收敛与拆卸引擎（消费 CHANNEL_REGISTRY）
import {
  ENTRY_FSM_STATES, ensureEntryFsm, transitionEntryState, recordEntryCh1Outcome,
  recordChannelSuccess, recordChannelSkipped,
} from './session-fsm.mjs';
import {
  cloneConfigSnapshot,
  evalFireAndForgetSafe,
  evalChannelExpressionSafe,
  extractChannelFailureDetail,
  recordChannelEvalFailure,
} from './channel-refresh-fastpath.mjs';
import {
  BINDING_BY_CHANNEL,
  BINDING_MANAGED_SET,
  TEARDOWN_BINDING_CHANNELS,
  PERSISTENT_SPECS,
  isAlwaysOnTrackable,
  isReverseHostI18nOff,
  isPersistentChannelEnabled,
  resetEntryChannelState,
  ensureChannelBinding,
  buildEffectiveCleanupExpr,
  removeChannelBinding,
  replaceEntryNewDocScript,
  syncPersistentNewDocScript,
  recordTrackableSkipOutcome,
  recordPersistentEvalOutcome,
} from './channel-sync-primitives.mjs';
import { runBroadcastConfigRefresh } from './channel-broadcast-refresh.mjs';

export {
  evalFireAndForgetSafe,
  evalChannelExpressionSafe,
  extractChannelFailureDetail,
  recordChannelEvalFailure,
  ensureChannelBinding,
  removeChannelBinding,
  replaceEntryNewDocScript,
  syncPersistentNewDocScript,
  recordTrackableSkipOutcome,
  runBroadcastConfigRefresh,
};

const HASH_RECONCILE_CHANNELS = new Set(['wallpaper', 'projectPartitions', 'prismDock']);
const BOOT_AFTER_CH1_YIELD_MS = 16;
const BOOT_TIER2_STAGGER_MS = 32;
const BOOT_TIER3_STAGGER_MS = 40;
const BOOT_STAGGER_BATCH_SIZE = 2;

const yieldBootStagger = (entry, ms) =>
  !entry || entry.session?.closed || !(ms > 0)
    ? Promise.resolve()
    : new Promise((r) => {
        setTimeout(r, ms);
      });

function isTier2PipelineSpec(spec) {
  return spec.tier === 'core' || spec.tier === 'i18n' || spec.id === 'telemetry' || spec.id === 'homeStudio';
}

// Ch8 按需拉取完整 8 模块包并自动接管轻桩（由 request-periodic-picker 控制信道触发）
export async function deliverPeriodicPickerFullToEntry(orch, entry, executionContextId = null) {
  if (!orch || !entry || entry.session?.closed || entry._periodicPickerFullInFlight) return false;
  const cdp = orch.getCdp();
  const cfgNow = typeof cdp?.readConfig === 'function' ? cdp.readConfig() : null;
  const spec = orch.getRegisteredChannel('periodicPicker');
  if (!spec || !orch.isChannelEnabled(spec, cfgNow) || !orch.hasChannelFile(spec)) return false;
  if (typeof cdp?.buildPeriodicPickerExpression !== 'function') return false;

  const opts = orch.getChannelCacheOpts(true);
  const fullExpr = opts
    ? cdp.buildPeriodicPickerExpression(cfgNow, opts)
    : cdp.buildPeriodicPickerExpression(cfgNow);
  if (!fullExpr) return false;
  if (opts && orch.isRunning()) orch.scheduleBundleCacheFlush();

  entry._periodicPickerFullInFlight = true;
  try {
    const evalParams = { expression: fullExpr, returnByValue: true };
    if (typeof executionContextId === 'number' && executionContextId > 0) evalParams.contextId = executionContextId;
    let caughtErr = null;
    const res = await entry.session.send('Runtime.evaluate', evalParams, 8000).catch((err) => {
      caughtErr = err;
      return null;
    });
    const val = res?.result?.value;
    if (val?.ok) {
      entry.periodicPickerMounted = !val.skippedByLiveCfg;
      entry.periodicPickerFullDelivered = !val.skippedByLiveCfg;
      const stubExpr = orch.getChannelExpr('periodicPicker');
      const stubHash = stubExpr ? orch.getChannelExprHash(spec, stubExpr) : orch.getChannelExprHash(spec, fullExpr);
      const stubSig = stubExpr ? orch.getChannelCfgSig(spec, cfgNow, stubExpr) : orch.getChannelCfgSig(spec, cfgNow, fullExpr);
      if (stubSig) entry.lastPeriodicPickerSig = stubSig;
      if (val.skippedByLiveCfg) recordChannelSkipped(entry, 'periodicPicker', { codeHash: stubHash });
      else recordChannelSuccess(entry, 'periodicPicker', { codeHash: stubHash, scriptId: entry.periodicPickerScriptId });
      return true;
    }
    const errObj = caughtErr
      ? { ok: false, status: 'eval-error', error: String(caughtErr.message || caughtErr).slice(0, 300), stack: String(caughtErr.stack || '').slice(0, 600) }
      : res?.exceptionDetails
        ? { ok: false, status: 'eval-error', error: String(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'exception').slice(0, 300) }
        : val;
    recordChannelEvalFailure(orch, entry, 'periodicPicker', errObj, { stage: 'on-demand-rpc' });
    return false;
  } finally {
    entry._periodicPickerFullInFlight = false;
  }
}

export async function cleanupChannelOnEntry(orch, entry, spec, { forceSidebarCleanup = false, timeoutMs = 3500 } = {}) {
  if (!entry || !spec) return;
  const f = spec.fields;
  if (f.scriptField) await replaceEntryNewDocScript(entry, f.scriptField, '');
  if (spec.id === 'sidebar' || BINDING_MANAGED_SET.has(spec.id)) await removeChannelBinding(orch, entry, spec.id);
  if (!entry.session.closed) {
    const cleanupExpr = buildEffectiveCleanupExpr(orch, spec, forceSidebarCleanup);
    if (cleanupExpr) await evalFireAndForgetSafe(entry.session, cleanupExpr, timeoutMs);
  }
  resetEntryChannelState(entry, spec, false);
}

export async function teardownAllEntryChannelScripts(
  orch,
  entry,
  session = entry?.session,
  { markSkippedNonHost = false, removeBindings = true, resetMascot = true, resetHomeStudio = true } = {}
) {
  if (!entry) return;
  await replaceEntryNewDocScript(entry, 'scriptId', '', session);

  for (const spec of PERSISTENT_SPECS) {
    if ((spec.id === 'mascot' && !resetMascot) || (spec.id === 'homeStudio' && !resetHomeStudio)) continue;
    const f = spec.fields;
    if (f.scriptField) await replaceEntryNewDocScript(entry, f.scriptField, '', session);
    resetEntryChannelState(entry, spec, markSkippedNonHost);
  }

  if (removeBindings) {
    for (const id of TEARDOWN_BINDING_CHANNELS) await removeChannelBinding(orch, entry, id);
  }
}

export async function healSingleChannelOnEntry(orch, entry, spec, cfg, probe, { afterCh1Heal = false, hashMismatch = false, forceEval = false, now = Date.now() } = {}) {
  const id = spec.id;
  const f = spec.fields;

  if (id === 'omni' && !afterCh1Heal) {
    await orch.ensureOmniServer().catch(() => null);
    await ensureChannelBinding(orch, entry, 'omni', 2600);
  } else if (id === 'sidebar' && !afterCh1Heal) {
    await orch.ensureSidebarService().catch(() => null);
    await ensureChannelBinding(orch, entry, 'sidebar', 2600);
  } else if ((id === 'thought' || id === 'inlineDiff') && !afterCh1Heal) {
    await ensureChannelBinding(orch, entry, id, 2600);
  } else if (BINDING_MANAGED_SET.has(id)) {
    await ensureChannelBinding(orch, entry, id, 2600);
  }

  const activeExpr = orch.ensureChannelExpr(spec, cfg);
  if (!activeExpr || entry.session.closed) return;

  const chHash = orch.getChannelExprHash(spec, activeExpr);
  const chSig = id === 'omni' ? activeExpr : orch.getChannelCfgSig(spec, cfg, activeExpr);
  const isAlwaysOnTrack = isAlwaysOnTrackable(spec);
  const expectedScriptSig = id === 'wallpaper' && chHash ? chHash : chSig;
  const needScriptReplace = Boolean(
    f.scriptField && id !== 'sidebar' && (
      !entry[f.scriptField] ||
      (HASH_RECONCILE_CHANNELS.has(id) && Boolean(chHash && entry[f.scriptSigField] !== chHash)) ||
      (id !== 'omni' && id !== 'thought' && !isAlwaysOnTrack && Boolean(expectedScriptSig && entry[f.scriptSigField] !== expectedScriptSig))
    )
  );

  const docSkip = entry?.channelStates?.[id];
  const isSkipped = Boolean(
    (spec.tracksSkippedNonHost && f.skippedField && entry[f.skippedField]) ||
      (docSkip?.status === 'skipped' && docSkip.skippedDocGen === (typeof entry.sidebarDocument === 'number' ? entry.sidebarDocument : 0))
  );

  let needsEval = !isSkipped && (forceEval || afterCh1Heal || !probe);
  if (!isSkipped && !needsEval) {
    if (id === 'omni' || id === 'sidebar') needsEval = true;
    else if (id === 'thought') needsEval = !probe.hasThought || !probe.hasThoughtSettingsUi || !entry.thoughtMounted;
    else if (id === 'inlineDiff') needsEval = !probe.hasInlineDiff || !entry.inlineDiffMounted;
    else if (id === 'wallpaper') needsEval = !probe.hasWallpaper || !probe.hasWallpaperUi || hashMismatch || !entry.wallpaperMounted;
    else if (id === 'suggester') needsEval = probe.hasSuggester === false || !entry.suggesterMounted;
    else needsEval = !probe[f.probeHasField] || Boolean(chHash && f.probeHashField && probe[f.probeHashField] !== chHash) || (id === 'hostPerf' && Boolean(chSig && f.sigField && entry[f.sigField] !== chSig));
  }

  const nextScriptSig = expectedScriptSig;
  const evalTimeoutMs = id === 'omni' || id === 'sidebar' ? 3500 : 4500;
  const scriptTask = needScriptReplace
    ? replaceEntryNewDocScript(entry, f.scriptField, activeExpr).then((addedId) => {
        if (f.scriptSigField) entry[f.scriptSigField] = addedId ? nextScriptSig : '';
        return addedId;
      })
    : Promise.resolve(entry[f.scriptField]);
  const evalTask = needsEval && !entry.session.closed
    ? evalChannelExpressionSafe(entry.session, activeExpr, evalTimeoutMs)
    : Promise.resolve(null);

  const [scriptId, evalRes] = await Promise.all([scriptTask, evalTask]);
  if (isSkipped || !needsEval || !evalRes) return;

  await recordPersistentEvalOutcome(orch, entry, spec, evalRes, {
    chHash,
    chSig,
    scriptId: scriptId || entry[f.scriptField],
    stage: 'heal',
    now,
    resetThoughtOnFail: afterCh1Heal,
  });
}

async function applySinglePersistentChannel(orch, entry, spec, getCurrentCfg) {
  if (entry.session.closed) return;
  const cfgNow = getCurrentCfg();
  const id = spec.id;
  const f = spec.fields;
  if (f.skippedField && typeof entry[f.skippedField] !== 'boolean') entry[f.skippedField] = false;
  const hadBefore = Boolean((f.scriptField && entry[f.scriptField]) || (f.mountedField && entry[f.mountedField]) || (id === 'omni' && entry.lastOmniExpr));

  const hostI18nOffNow = isReverseHostI18nOff(cfgNow);
  if (id === 'hostI18n' && hostI18nOffNow && !entry.session.closed) {
    await orch.swarmManager.syncIsolatedHostI18n(entry, true);
  }

  const enabledNow = isPersistentChannelEnabled(orch, spec, cfgNow);

  if (enabledNow) {
    if (id === 'sidebar' && !orch.services.sidebarService) await orch.ensureSidebarService().catch(() => null);
    if (BINDING_BY_CHANNEL[id]) await ensureChannelBinding(orch, entry, id);
    const activeExpr = id === 'omni' ? orch.getChannelExpr('omni') : orch.ensureChannelExpr(spec, cfgNow);
    if (activeExpr) {
      const chHash = orch.getChannelExprHash(spec, activeExpr);
      const chSig = id === 'omni' ? activeExpr : orch.getChannelCfgSig(spec, cfgNow, activeExpr);
      const nextScriptSig = id === 'wallpaper' && chHash ? chHash : chSig;
      const [addedId, evalRes] = await Promise.all([
        f.scriptField ? replaceEntryNewDocScript(entry, f.scriptField, activeExpr) : Promise.resolve(null),
        evalChannelExpressionSafe(entry.session, activeExpr, 0),
      ]);
      if (f.scriptSigField) entry[f.scriptSigField] = addedId ? nextScriptSig : '';
      if (id === 'sidebar') entry.lastSidebarScriptSig = addedId ? chSig : '';
      await recordPersistentEvalOutcome(orch, entry, spec, evalRes, {
        chHash,
        chSig,
        scriptId: addedId,
        stage: 'apply',
        resetThoughtOnFail: true,
      });
    } else if (hadBefore) {
      await cleanupChannelOnEntry(orch, entry, spec, { forceSidebarCleanup: hadBefore, timeoutMs: 0 });
    } else {
      if (f.scriptField && entry[f.scriptField]) await replaceEntryNewDocScript(entry, f.scriptField, '');
      resetEntryChannelState(entry, spec, false);
    }
  } else if (id === 'sidebar') {
    await Promise.all([
      f.scriptField && entry[f.scriptField] ? replaceEntryNewDocScript(entry, f.scriptField, '') : Promise.resolve(null),
      removeChannelBinding(orch, entry, 'sidebar'),
      evalFireAndForgetSafe(entry.session, buildEffectiveCleanupExpr(orch, spec, hadBefore), 0),
    ]);
    entry.sidebarMounted = false;
    entry.lastSidebarSig = '';
    entry.lastSidebarScriptSig = '';
    resetEntryChannelState(entry, spec, false);
  } else if (hadBefore) {
    await cleanupChannelOnEntry(orch, entry, spec, { timeoutMs: 0 });
  } else {
    if (f.scriptField && entry[f.scriptField]) await replaceEntryNewDocScript(entry, f.scriptField, '');
    resetEntryChannelState(entry, spec, false);
  }

  if (id === 'hostI18n' && !hostI18nOffNow && entry.isolatedHostI18nPaused && !entry.session.closed) {
    await orch.swarmManager.syncIsolatedHostI18n(entry, false);
  }
}

export async function applyAllChannelsToEntry(orch, entry) {
  return orch.sessionRegistry.runExclusive(entry, async () => {
    if (!entry || entry.session.closed) return null;
    ensureEntryFsm(entry);
    transitionEntryState(entry, ENTRY_FSM_STATES.INJECTING_CH1, 'applyToEntry');
    const cdp = orch.getCdp();
    const readCfg = () => (typeof cdp?.readConfig === 'function' ? cdp.readConfig() : null);
    let cfgSeq = orch._configSeq;
    let cfg = readCfg();
    const getCurrentCfg = () => {
      if (orch._configSeq !== cfgSeq) {
        cfgSeq = orch._configSeq;
        cfg = readCfg();
      }
      return cfg;
    };

    const omniEnabledInit = orch.isChannelEnabled(orch.getRegisteredChannel('omni'), cfg);
    const sidebarEnabledInit = orch.isChannelEnabled(orch.getRegisteredChannel('sidebar'), cfg);
    const bgServices = Promise.all([
      omniEnabledInit ? orch.ensureOmniServer().catch(() => null) : Promise.resolve(null),
      sidebarEnabledInit ? orch.ensureSidebarService().catch(() => null) : Promise.resolve(null),
    ]);

    if (!orch.injectExpr) {
      const hasExistingSessions = Boolean(orch.sessionRegistry?.sessions && orch.sessionRegistry.sessions.size > 1);
      orch.rebuildBundle?.({ ch1Only: !hasExistingSessions });
    }
    if (!orch._lastBroadcastCfg) {
      const snapCfg = getCurrentCfg();
      if (snapCfg) orch._lastBroadcastCfg = cloneConfigSnapshot(snapCfg);
    }

    // Tier 1：Ch1 样式与运行期主框架零等待优先注入（与 newDoc 注册并发，不阻塞在后端服务/非首屏通道上）
    const sidebarDocument = entry.sidebarDocument;
    const [, mainRes] = await Promise.all([
      replaceEntryNewDocScript(entry, 'scriptId', orch.injectExpr),
      entry.session.evaluate(orch.injectExpr, false, 8000),
    ]);
    orch.sessionRegistry.markSidebarHostVerified(entry, sidebarDocument, mainRes?.status === 'ok');
    const ch1Outcome = recordEntryCh1Outcome(entry, mainRes, sidebarDocument);

    if (mainRes && mainRes.status === 'skipped-non-host') {
      await teardownAllEntryChannelScripts(orch, entry, entry.session, {
        markSkippedNonHost: true,
        resetMascot: false,
        resetHomeStudio: true,
      });
      return mainRes;
    }

    if (ch1Outcome.deferred) {
      entry.lastVerifyAt = Date.now();
      entry.verifyDirty = false;
      entry.lastVerifiedCodeHash = orch.codeHash || '';
      return mainRes;
    }

    // Tier 1.5：外置主题通道（themePack）紧贴 Ch1 零阶梯延迟立即挂载，彻底消除强刷 250~350ms 闪原版空窗
    const curBootCfg = getCurrentCfg(), dockPinned = curBootCfg?.prismDockPinned === true;
    const themePackSpec = orch.getRegisteredChannel('themePack');
    if (!entry.session.closed && themePackSpec && isPersistentChannelEnabled(orch, themePackSpec, curBootCfg)) {
      await applySinglePersistentChannel(orch, entry, themePackSpec, getCurrentCfg).catch(() => {});
    }

    // Ch1 外观已上屏，收口后台服务并按需编译/错峰注入 Tier 2/3（保留上游防 t=0 阻塞节奏）
    await bgServices;
    if (!omniEnabledInit) orch.setChannelExpr('omni', '');
    else if (!orch.getChannelExpr('omni') && orch.services?.omniServer) {
      const omniSpec = orch.getRegisteredChannel?.('omni') || 'omni';
      orch.buildChannelExpr(omniSpec, getCurrentCfg());
    }

    // Tier 2/3：关闭通道跳过清理，启用通道错峰分批（每批2个，让出32–40ms防t=0阻塞）
    const t2 = [], t3 = [], off = [];
    for (const s of PERSISTENT_SPECS) {
      if (s.id === 'themePack' && isPersistentChannelEnabled(orch, s, curBootCfg)) continue;
      if (!isPersistentChannelEnabled(orch, s, curBootCfg)) off.push(s);
      else if (isTier2PipelineSpec(s) && (s.id !== 'prismDock' || dockPinned)) t2.push(s);
      else t3.push(s);
    }
    if (!entry.session.closed && off.length) {
      await Promise.allSettled(off.map((s) => applySinglePersistentChannel(orch, entry, s, getCurrentCfg)));
    }
    const runBootBatches = async (list, gapMs) => {
      for (let i = 0; i < list.length && !entry.session.closed; i += BOOT_STAGGER_BATCH_SIZE) {
        if (i > 0) await yieldBootStagger(entry, gapMs);
        await Promise.allSettled(list.slice(i, i + BOOT_STAGGER_BATCH_SIZE).map((s) => applySinglePersistentChannel(orch, entry, s, getCurrentCfg)));
      }
    };
    if (!entry.session.closed && (t2.length || t3.length)) {
      await yieldBootStagger(entry, BOOT_AFTER_CH1_YIELD_MS);
      await runBootBatches(t2, BOOT_TIER2_STAGGER_MS);
      if (t2.length && t3.length) await yieldBootStagger(entry, BOOT_TIER3_STAGGER_MS);
      await runBootBatches(t3, BOOT_TIER3_STAGGER_MS);
    }

    entry.lastVerifyAt = Date.now();
    entry.healthyStreak = 1;
    entry.verifyDirty = false;
    entry.lastVerifiedCodeHash = orch.codeHash || '';
    entry.appliedConfigSeq = orch._configSeq;
    if (entry.fsmState === ENTRY_FSM_STATES.INJECTING_CH1) {
      transitionEntryState(entry, ENTRY_FSM_STATES.HEALTHY_BACKOFF, 'apply-complete');
    }
    return mainRes;
  });
}
