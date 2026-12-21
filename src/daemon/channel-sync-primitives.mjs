// 通道同步底层原语（绑定管理、NewDoc 脚本原子替换、可追踪跳过/持久化结果落账与状态复位）
import { OMNI_BINDING } from '../../vendor/omni-viewer/omni-server.mjs';
import {
  THOUGHT_BINDING, SIDEBAR_BINDING, INLINE_DIFF_BINDING,
  WALLPAPER_BINDING, SUGGESTER_BINDING, PROMPT_ENHANCER_BINDING, COMPOSER_DRAFTS_BINDING, PARTITIONS_BINDING, PRISM_DOCK_BINDING, CODEX_MEDIA_BINDING, VISUAL_CAPTURE_BINDING,
  THEME_ASSET_BINDING,
} from './constants.mjs';
import {
  recordChannelSuccess, recordChannelSkipped, recordChannelOff,
} from './session-fsm.mjs';
import { CHANNEL_STATIC_SPECS, buildSidebarCleanupExpression } from './channel-coordinator.mjs';
import { recordChannelEvalFailure } from './channel-refresh-fastpath.mjs';

export const BINDING_BY_CHANNEL = Object.freeze({
  omni: { name: () => OMNI_BINDING, addedField: 'omniBindingAdded' },
  sidebar: { name: () => SIDEBAR_BINDING, addedField: 'sidebarBindingAdded' },
  thought: { name: () => THOUGHT_BINDING, addedField: 'thoughtBindingAdded' },
  inlineDiff: { name: () => INLINE_DIFF_BINDING, addedField: 'inlineDiffBindingAdded' },
  wallpaper: { name: (cdp) => cdp?.WALLPAPER_BINDING || WALLPAPER_BINDING, addedField: 'wallpaperBindingAdded' },
  suggester: { name: (cdp) => cdp?.SUGGESTER_BINDING || SUGGESTER_BINDING, addedField: 'suggesterBindingAdded' },
  promptEnhancer: { name: (cdp) => cdp?.PROMPT_ENHANCER_BINDING || PROMPT_ENHANCER_BINDING, addedField: 'promptEnhancerBindingAdded' },
  composerDrafts: { name: (cdp) => cdp?.COMPOSER_DRAFTS_BINDING || COMPOSER_DRAFTS_BINDING, addedField: 'composerDraftsBindingAdded' },
  projectPartitions: { name: (cdp) => cdp?.PARTITIONS_BINDING || PARTITIONS_BINDING, addedField: 'projectPartitionsBindingAdded' },
  prismDock: { name: (cdp) => cdp?.PRISM_DOCK_BINDING || PRISM_DOCK_BINDING, addedField: 'prismDockBindingAdded' },
  codexFlow: { name: (cdp) => cdp?.CODEX_MEDIA_BINDING || CODEX_MEDIA_BINDING, addedField: 'codexFlowBindingAdded' },
  sideStage: { name: (cdp) => cdp?.VISUAL_CAPTURE_BINDING || VISUAL_CAPTURE_BINDING, addedField: 'sideStageBindingAdded' },
  themePack: { name: (cdp) => cdp?.THEME_ASSET_BINDING || THEME_ASSET_BINDING, addedField: 'themePackBindingAdded' },
});

export const BINDING_MANAGED_CHANNELS = Object.freeze([
  'thought', 'inlineDiff', 'wallpaper', 'suggester', 'promptEnhancer', 'composerDrafts', 'projectPartitions', 'prismDock', 'codexFlow', 'sideStage', 'themePack',
]);
export const BINDING_MANAGED_SET = new Set(BINDING_MANAGED_CHANNELS);
export const TEARDOWN_BINDING_CHANNELS = Object.freeze(['sidebar', ...BINDING_MANAGED_CHANNELS]);

export const PERSISTENT_SPECS = Object.freeze(
  CHANNEL_STATIC_SPECS.filter((s) => s.injectMode === 'main-page-persistent').sort((a, b) => a.order - b.order)
);

export const PERIODIC_STUB_CLEANUP_SNIPPET =
  "try{window.__agPrismPeriodicStub?.destroy?.()}catch{}for(const k of['__agPrismPeriodicStub','__agPrismPeriodicStubFactory','__agPeriodicPendingOpen','__agPeriodicFullLoaded','__agPeriodicStubHash','__prismPickerMode']){try{delete window[k]}catch{}try{delete globalThis[k]}catch{}}";

export function isAlwaysOnTrackable(spec) {
  return Boolean(spec?.tracksSkippedNonHost && !spec?.fields?.cdpShouldFn);
}

export const isReverseHostI18nOff = (cfg) => cfg?.hostLocalization === 'off' && cfg?.compatSeeded !== true;

export function isPersistentChannelEnabled(orch, spec, cfg) {
  if (isAlwaysOnTrackable(spec)) return true;
  const id = spec.id;
  return (
    orch.isChannelEnabled(spec, cfg) &&
    (id === 'omni' || id === 'sidebar' || id === 'hostI18n' || id === 'thought' || orch.hasChannelFile(spec))
  );
}

export function resetEntryChannelState(entry, spec, markSkipped = false) {
  const f = spec.fields;
  if (f.mountedField) entry[f.mountedField] = false;
  if (f.sigField) entry[f.sigField] = '';
  if (f.scriptSigField) entry[f.scriptSigField] = '';
  if (f.skippedField) entry[f.skippedField] = Boolean(markSkipped);
  if (spec.id === 'sidebar') {
    entry.lastSidebarSig = '';
    entry.lastSidebarScriptSig = '';
  }
  if (spec.id === 'hostI18n') entry.hostI18nSkippedByLiveCfg = false;
  if (spec.id === 'periodicPicker') entry.periodicPickerFullDelivered = false;
  if (spec.id === 'wallpaper') {
    entry.wallpaperRuntimeMounted = false;
    entry.wallpaperRuntimeHash = '';
    entry.wallpaperHudMounted = false;
  }
  recordChannelOff(entry, spec.id);
}

export async function ensureChannelBinding(orch, entry, channelId, timeoutMs = 2600, force = false) {
  const meta = BINDING_BY_CHANNEL[channelId];
  if (!meta || !entry || entry.session.closed) return false;
  if (meta.addedField && !force && entry[meta.addedField]) return true;
  const bindingName = meta.name(orch.getCdp());
  if (!bindingName) return false;
  const ok = await entry.session.send('Runtime.addBinding', { name: bindingName }, timeoutMs).then(() => true).catch(() => false);
  if (ok && meta.addedField) entry[meta.addedField] = true;
  return ok;
}

export function buildEffectiveCleanupExpr(orch, spec, forceSidebarCleanup = false) {
  if (spec.id === 'sidebar') return buildSidebarCleanupExpression(forceSidebarCleanup);
  const base = orch.getChannelCleanupExpression(spec);
  if (spec.id === 'periodicPicker') {
    return `(() => { ${PERIODIC_STUB_CLEANUP_SNIPPET} ${base ? `try { (${base}); } catch {}` : ''} })()`;
  }
  return base;
}

export async function removeChannelBinding(orch, entry, channelId, timeoutMs = 2000) {
  const meta = BINDING_BY_CHANNEL[channelId];
  if (!meta || !entry || entry.session.closed) return;
  if (channelId === 'sidebar' && !entry.sidebarBindingAdded) return;
  if (channelId === 'projectPartitions' && !entry.projectPartitionsBindingAdded) return;
  if (channelId === 'inlineDiff' && !entry.inlineDiffBindingAdded) return;
  if (channelId === 'codexFlow' && !entry.codexFlowBindingAdded) return;
  if (channelId === 'sideStage' && !entry.sideStageBindingAdded) return;
  if (channelId === 'themePack' && !entry.themePackBindingAdded) return;
  const bindingName = meta.name(orch.getCdp());
  if (bindingName) {
    await entry.session.send('Runtime.removeBinding', { name: bindingName }, timeoutMs).catch(() => {});
  }
  if (meta.addedField) entry[meta.addedField] = false;
}

export async function replaceEntryNewDocScript(entry, scriptProp, source, sessionOverride = null) {
  const session = sessionOverride || entry?.session;
  if (!entry || !scriptProp) return null;
  if (!entry._newDocLocks) entry._newDocLocks = new Map();
  const prev = entry._newDocLocks.get(scriptProp) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  entry._newDocLocks.set(scriptProp, gate);
  await prev;
  try {
    if (entry[scriptProp] && session && !session.closed) {
      await session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry[scriptProp] }).catch(() => {});
    }
    entry[scriptProp] = null;
    if (!source || !session || session.closed) return null;
    const addRes = await session.send('Page.addScriptToEvaluateOnNewDocument', { source }).catch(() => null);
    if (addRes && addRes.identifier) {
      entry[scriptProp] = addRes.identifier;
      return addRes.identifier;
    }
    return null;
  } finally {
    if (entry._newDocLocks.get(scriptProp) === gate) entry._newDocLocks.delete(scriptProp);
    release();
  }
}

export async function syncPersistentNewDocScript(entry, enabled, source, scriptProp, sigProp, targetSig) {
  if (!scriptProp) return;
  if (!enabled || !source) {
    if (entry[scriptProp]) {
      await replaceEntryNewDocScript(entry, scriptProp, '');
    }
    if (sigProp) entry[sigProp] = '';
    return;
  }
  if (!entry.session.closed && (!entry[scriptProp] || (sigProp && entry[sigProp] !== targetSig))) {
    const id = await replaceEntryNewDocScript(entry, scriptProp, source);
    if (id && sigProp) entry[sigProp] = targetSig;
  }
}

export async function recordTrackableSkipOutcome(orch, entry, spec, evalRes, hash, now = Date.now(), stage = 'apply') {
  const f = spec.fields;
  const codeHash = typeof hash === 'object' && hash !== null ? (hash.codeHash || '') : (hash || '');
  const sig = typeof hash === 'object' && hash !== null ? (hash.sig || codeHash) : codeHash;
  const isSkipped = Boolean(evalRes && typeof evalRes.status === 'string' && evalRes.status.startsWith('skipped-'));
  if (evalRes && evalRes.ok) {
    if (spec.respectSkippedByLiveCfg && evalRes.skippedByLiveCfg) {
      entry[f.mountedField] = false;
      if (f.skippedField) entry[f.skippedField] = false;
      entry[f.sigField] = sig;
      recordChannelSkipped(entry, spec.id, { codeHash });
      if (spec.id === 'projectPartitions' || spec.id === 'inlineDiff') await removeChannelBinding(orch, entry, spec.id);
    } else {
      entry[f.mountedField] = true;
      if (f.skippedField) entry[f.skippedField] = false;
      entry[f.sigField] = sig;
      recordChannelSuccess(entry, spec.id, { codeHash, scriptId: entry[f.scriptField] });
    }
  } else if (isSkipped) {
    entry[f.mountedField] = false;
    if (f.skippedField) entry[f.skippedField] = true;
    entry[f.sigField] = sig;
    recordChannelSkipped(entry, spec.id, { codeHash });
    if (evalRes.status === 'skipped-non-host') await removeChannelBinding(orch, entry, spec.id);
  } else {
    entry[f.mountedField] = false;
    if (f.skippedField) entry[f.skippedField] = false;
    entry[f.sigField] = '';
    recordChannelEvalFailure(orch, entry, spec.id, evalRes, { now, stage });
  }
}

export async function recordPersistentEvalOutcome(orch, entry, spec, evalRes, { chHash, chSig, scriptId, stage, now = Date.now(), resetThoughtOnFail = false }) {
  const id = spec.id;
  const f = spec.fields;
  if (spec.tracksSkippedNonHost) {
    await recordTrackableSkipOutcome(orch, entry, spec, evalRes, { codeHash: chHash, sig: chSig || chHash }, now, stage);
  } else if (id === 'omni') {
    if (evalRes && evalRes.ok !== false) recordChannelSuccess(entry, 'omni', { scriptId });
    else recordChannelEvalFailure(orch, entry, 'omni', evalRes, { now, stage });
  } else if (id === 'sidebar') {
    if (evalRes === null || evalRes?.status === 'error' || evalRes?.status === 'eval-error' || (evalRes?.ok === false && evalRes?.error)) {
      recordChannelEvalFailure(orch, entry, 'sidebar', evalRes, { now, stage });
    } else {
      entry.sidebarMounted = true;
      if (chSig) entry.lastSidebarSig = chSig;
      recordChannelSuccess(entry, 'sidebar', { scriptId });
    }
  } else if (id === 'hostI18n') {
    if (evalRes?.skippedByLiveCfg) {
      entry.hostI18nMounted = false;
      entry.hostI18nSkippedByLiveCfg = true;
      entry.lastHostI18nSig = chSig;
      recordChannelSkipped(entry, 'hostI18n', { codeHash: chSig });
    } else if (evalRes && evalRes.ok) {
      entry.hostI18nMounted = true;
      entry.hostI18nSkippedByLiveCfg = false;
      entry.lastHostI18nSig = chSig;
      recordChannelSuccess(entry, 'hostI18n', { codeHash: chSig, scriptId });
    } else {
      recordChannelEvalFailure(orch, entry, 'hostI18n', evalRes, { now, stage });
    }
  } else if (evalRes && evalRes.ok) {
    if (spec.respectSkippedByLiveCfg && evalRes.skippedByLiveCfg) {
      entry[f.mountedField] = false;
      if (f.sigField) entry[f.sigField] = chSig;
      recordChannelSkipped(entry, id, { codeHash: chHash || chSig });
    } else {
      if (f.mountedField) entry[f.mountedField] = true;
      if (f.sigField) entry[f.sigField] = chSig;
      recordChannelSuccess(entry, id, { codeHash: chHash || chSig, scriptId });
    }
  } else if (evalRes?.status === 'skipped-non-host') {
    if (f.mountedField) entry[f.mountedField] = false;
    if (f.skippedField) entry[f.skippedField] = true;
    const st = recordChannelSkipped(entry, id, { codeHash: chHash || chSig });
    if (st) st.skippedDocGen = typeof entry.sidebarDocument === 'number' ? entry.sidebarDocument : 0;
  } else {
    if (id === 'thought' && resetThoughtOnFail) {
      entry.thoughtMounted = false;
      entry.lastThoughtSig = '';
    }
    recordChannelEvalFailure(orch, entry, id, evalRes, { now, stage });
  }
}
