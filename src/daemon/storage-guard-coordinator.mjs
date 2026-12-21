// Obsidian Prism 存储守卫协调引擎（还原、弹窗、退出自动归档、GoMemLimit、Addons 与卸载，Tier 1，无原型 Mixin）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { isLabEnabled as isAddonsLabEnabled } from '../../sidecars/daemon/addon-registry.mjs';
import { getGoMemLimitStatus, setGoMemLimit, clearGoMemLimit } from '../../sidecars/daemon/gomemlimit-service.mjs';
import { buildStorageGuardBannerExpression, buildStorageGuardDismissExpression } from '../../sidecars/daemon/storage-guard-ui.mjs';
import * as conversationArchive from '../../sidecars/daemon/conversation-archive.mjs';
import { sanitizeSecretText } from '../../sidecars/daemon/redact.mjs';
import { resolveUninstallRunnerPath } from './uninstall-runner.mjs';
import { DEFAULT_ROOT_DIR, discoverActivePort } from './constants.mjs';
import { resolveUsageScopeKey } from './telemetry-scope.mjs';
import {
  getAutoArchiveOnExitSetting,
  readStorageGuardState,
  writeStorageGuardState,
  flushCatalogIndexFromMemory,
  checkActiveHostIdleState,
  resolveCdpQuitTarget,
  scheduleOfflineArchiveTask,
  scheduleOfflineArchiveTaskAndAwaitClaim,
  tryClaimArchiveInFlight,
  resolveValidatedArchiveBatch,
  handleStorageAction,
} from './storage-guard-actions.mjs';
import serviceLocale from '../utils/service-locale.cjs';
import storageMessages from '../utils/service-messages-storage.cjs';

const { normalizeServiceLocale, detectSystemServiceLocale, resolveServiceLocale } = serviceLocale;
const { getStorageMessage } = storageMessages;

const require = createRequire(import.meta.url);
const LANG_PROBE_EXPR =
  "(() => { try { const pick = (v) => (typeof v === 'string' && v.trim() && v.trim().toLowerCase() !== 'auto' ? v.trim() : ''); const r = typeof document !== 'undefined' ? document.documentElement : null; const nav = typeof navigator !== 'undefined' ? navigator : null; return pick(r && r.getAttribute && r.getAttribute('data-ag-cs-lang')) || pick(nav && nav.language) || pick(nav && Array.isArray(nav.languages) && nav.languages[0]) || pick(r && r.lang) || ''; } catch { return ''; } })()";

export async function handleRestoreArchiveAction(upd, rawInput = {}, _testOverrides = null) {
  try {
    const arch = conversationArchive;
    const reqLang = resolveServiceLocale(
      {
        lang: rawInput && typeof rawInput === 'object' ? (rawInput.lang || rawInput.locale) : '',
        getConfig: () => upd?.getCdp?.()?.readConfig?.(),
      },
      'en'
    );
    const convDir = _testOverrides?.convDir || arch.getDefaultConversationsDir();
    const archiveDir = _testOverrides?.archiveDir || arch.getDefaultArchiveDir();
    const batches = arch.listArchiveBatches(archiveDir);
    const lastArchiveResult = arch.readLastArchiveResult(archiveDir);
    if (rawInput?.listOnly === true) {
      return { ok: true, action: 'restore-archive', batches, lastArchiveResult };
    }
    if (rawInput?.confirm !== true) {
      return { ok: false, action: 'restore-archive', error: 'confirmation_required', batches };
    }
    const lockClaim = tryClaimArchiveInFlight(upd, archiveDir, reqLang, _testOverrides);
    if (!lockClaim.claimed) {
      return { ...lockClaim.errorResult, action: 'restore-archive', batches };
    }
    try {
      if (_testOverrides?.forceBusy !== true) {
        const idleState = await checkActiveHostIdleState(upd, _testOverrides);
        if (!idleState?.idle) {
          return {
            ok: false,
            action: 'restore-archive',
            code: 'HOST_BUSY',
            error: getStorageMessage('hostBusyRestore', reqLang),
            idleState,
            batches,
          };
        }
      }
      const batchRes = resolveValidatedArchiveBatch(batches, rawInput, { reqLang, requireNonEmpty: true });
      if (!batchRes.ok) {
        return { ...batchRes.errorResult, action: 'restore-archive' };
      }
      const resolvedBatchName = batchRes.batch.batchName;
      const cdp = upd.getCdp();
      let host = null;
      if (typeof _testOverrides?.detectHost === 'function') {
        host = await _testOverrides.detectHost();
      } else if (typeof cdp?.detectRunningAntigravityHost === 'function') {
        try { host = await cdp.detectRunningAntigravityHost(); } catch {}
      }
      const cdpTarget = resolveCdpQuitTarget(upd, _testOverrides);
      const spawnRes = await scheduleOfflineArchiveTaskAndAwaitClaim(
        upd,
        arch,
        {
          action: 'restore-and-restart',
          convDir,
          archiveDir,
          hostPid: host?.pid || 0,
          ownDaemonPid: process.pid,
          cdpPort: cdpTarget.cdpPort,
          cdpBrowserWsPath: cdpTarget.cdpBrowserWsPath,
          exePath: host?.exePath || '',
          gracefulQuit: true,
          relaunch: true,
          includeBrain: rawInput?.includeBrain !== false,
          batchName: resolvedBatchName,
          settleMs: 4000,
          lang: reqLang,
        },
        _testOverrides
      );
      if (spawnRes?.spawned) {
        upd._autoArchiveExitRan = true;
        if (!_testOverrides) upd._archiveScheduledAt = Date.now();
      }
      upd.invalidateStorageHealthCache();
      return {
        ok: Boolean(spawnRes?.spawned),
        ...(spawnRes?.spawned
          ? {}
          : {
              code: spawnRes?.code || 'SPAWN_FAILED',
              error: spawnRes?.error || 'Failed to launch detached restore task',
              ...(spawnRes?.watcherRequired ? { watcherRequired: true } : {}),
            }),
        action: 'restore-archive',
        scheduled: Boolean(spawnRes?.spawned),
        batchName: resolvedBatchName,
        batchesCount: batches.length,
        method: spawnRes?.method || 'custom',
      };
    } finally {
      upd._archiveActionInFlight = false;
    }
  } catch (err) {
    return { ok: false, action: 'restore-archive', error: sanitizeSecretText(err?.message || err) };
  }
}

export async function handleStorageSnoozeAction(upd, rawInput = {}) {
  const hours = Math.max(1, Math.min(168, Number(rawInput?.hours) || 24));
  const snoozeUntilMs = Date.now() + hours * 3600000;
  writeStorageGuardState(upd, { snoozeUntilMs });
  upd.invalidateStorageHealthCache();
  const dismissExpr = buildStorageGuardDismissExpression();
  for (const entry of upd.getSessions().values()) {
    if (entry && !entry.session?.closed) {
      await entry.session.evaluate(dismissExpr).catch(() => {});
    }
  }
  const act = rawInput?.action === 'storage-guard-snooze' ? 'storage-guard-snooze' : 'storage-snooze';
  return { ok: true, action: act, hours, snoozeUntilMs };
}

export async function handleGoMemLimitAction(action, rawInput = {}) {
  const testOpts = rawInput?._testOverrides && typeof rawInput._testOverrides === 'object' ? rawInput._testOverrides : {};
  if (action === 'gomemlimit-set' || action === 'gomemlimit-apply') {
    const value = typeof rawInput?.value === 'string' && rawInput.value.trim() ? rawInput.value.trim() : '2GiB';
    const res = await setGoMemLimit(value, testOpts);
    return { ...res, action };
  }
  if (action === 'gomemlimit-clear') {
    const res = await clearGoMemLimit(testOpts);
    return { ...res, action };
  }
  const res = await getGoMemLimitStatus(testOpts);
  return { ...res, action: 'gomemlimit-status' };
}

export async function handleMemoryFlushCacheAction(upd, _rawInput = {}) {
  const memBefore = process.memoryUsage();
  const beforeRssMb = Number((memBefore.rss / 1048576).toFixed(1));
  const tel = upd?.telemetry;
  const busy = Boolean(
    Number(tel?._telemetryInFlight || 0) > 0 ||
    tel?._usageCacheFlushPromise ||
    tel?._lazyUsage?.syncing ||
    (tel?._lazyUsage?.ledger?.diskWrites || 0) > 0
  );
  const releasedTelemetry = Boolean(tel?.releaseIdle?.(true));
  if (!busy) {
    try { upd?.invalidateStorageHealthCache?.(); } catch {}
    if (upd && typeof upd === 'object') upd._lastStorageIndexRefreshAt = 0;
  }
  try { if (typeof globalThis.gc === 'function') globalThis.gc(); } catch {}
  const memAfter = process.memoryUsage();
  const afterRssMb = Number((memAfter.rss / 1048576).toFixed(1));
  const freedMb = Number(Math.max(0, beforeRssMb - afterRssMb).toFixed(1));
  return {
    ok: true,
    action: 'memory-flush-cache',
    released: releasedTelemetry,
    releasedTelemetry,
    busy,
    beforeMb: beforeRssMb,
    afterMb: afterRssMb,
    beforeRssMb,
    afterRssMb,
    freedMb,
  };
}

export async function handleAddonsAction(upd, action, rawInput = {}) {
  const envOverride = rawInput?._testOverrides?.env || process.env;
  if (!isAddonsLabEnabled(envOverride)) {
    return { ok: false, action, error: 'addons_lab_disabled' };
  }
  const registry = rawInput?._testOverrides?.addonRegistry || upd.addonRegistry;
  if (!registry) {
    return { ok: false, action, error: 'addon_registry_unavailable' };
  }
  if (action === 'addons-list') {
    const res = registry.listAddons();
    return { ...res, action, labEnabled: true };
  }
  if (action === 'addons-status') {
    const targetId = rawInput?.id || rawInput?.addonId || '';
    if (typeof targetId === 'string' && targetId.trim()) {
      const res = registry.getAddonStatus(targetId.trim());
      return { ...res, action, labEnabled: true };
    }
    const res = registry.listAddons();
    return { ...res, action, labEnabled: true };
  }
  if (action === 'addons-install') {
    const res = await registry.install({
      manifestUrl: rawInput?.manifestUrl,
      expectedManifestSha256: rawInput?.expectedManifestSha256 ?? null,
      id: rawInput?.id || rawInput?.addonId || null,
    });
    return { ...res, action, labEnabled: true };
  }
  if (action === 'addons-remove') {
    const res = registry.remove(rawInput?.id || rawInput?.addonId);
    return { ...res, action, labEnabled: true };
  }
  return { ok: false, action, error: 'unknown_addons_action' };
}

export async function resolveStorageGuardLanguage(upd, targetEntry, cfg = null, _testOverrides = null) {
  let normalizeLang = normalizeServiceLocale;
  try {
    const i18nCore = require(path.join(upd.rootDir, 'i18n-core.js'));
    if (typeof i18nCore?.normalizeLanguage === 'function') normalizeLang = i18nCore.normalizeLanguage;
  } catch {}

  const rawCfgLang = String((cfg && (cfg.language || cfg.lang)) || '').trim();
  if (rawCfgLang && rawCfgLang.toLowerCase() !== 'auto') {
    return normalizeLang(rawCfgLang, 'en');
  }

  let pageLang = '';
  if (typeof _testOverrides?.pageLang === 'string') {
    const ovLang = _testOverrides.pageLang.trim();
    if (ovLang && ovLang.toLowerCase() !== 'auto') pageLang = ovLang;
  } else if (targetEntry?.session && !targetEntry.session.closed && typeof targetEntry.session.send === 'function') {
    try {
      const probeRes = await targetEntry.session.send(
        'Runtime.evaluate',
        { expression: LANG_PROBE_EXPR, returnByValue: true },
        1500
      );
      const val = probeRes?.result?.value;
      if (typeof val === 'string' && val.trim() && val.trim().toLowerCase() !== 'auto') {
        pageLang = val.trim();
      }
    } catch {}
  }
  if (pageLang) {
    const normPage = normalizeLang(pageLang, '');
    if (normPage) return normPage;
  }

  let sysLocale = typeof _testOverrides?.systemLocale === 'string' ? _testOverrides.systemLocale.trim() : '';
  if (!sysLocale) {
    try {
      sysLocale = String(upd.getCdp?.()?.detectSystemUiLocale?.() || '').trim();
    } catch {
      sysLocale = '';
    }
  }
  return detectSystemServiceLocale({
    systemLocale: sysLocale,
    normalizeFn: normalizeLang,
    fallback: 'en',
  });
}

export function isStorageGuardDisabled(upd, _testOverrides = null) {
  if (_testOverrides?.storageGuard !== undefined) {
    return _testOverrides.storageGuard === 'off' || _testOverrides.storageGuard === false;
  }
  if (_testOverrides?.config?.storageGuard !== undefined) {
    return _testOverrides.config.storageGuard === 'off' || _testOverrides.config.storageGuard === false;
  }
  try {
    const cfg = upd?.getCdp?.()?.readConfig?.();
    return cfg?.storageGuard === 'off' || cfg?.storageGuard === false;
  } catch {
    return false;
  }
}

export async function dismissStorageGuardBanners(target) {
  if (!target) return 0;
  if (typeof target === 'object' && !Array.isArray(target) && !(target instanceof Map)) {
    target._storageGuardEpoch = Number(target._storageGuardEpoch || 0) + 1;
    if (Object.prototype.hasOwnProperty.call(target, '_storageGuardBannerShownAt')) {
      target._storageGuardBannerShownAt = 0;
    }
  }
  let entries;
  if (typeof target.getSessions === 'function') entries = [...target.getSessions().values()];
  else if (target instanceof Map) entries = [...target.values()];
  else if (typeof target[Symbol.iterator] === 'function') entries = [...target];
  else return 0;
  const active = entries.filter((entry) => entry && entry.session && !entry.session.closed);
  if (active.length === 0) return 0;
  const dismissExpr = buildStorageGuardDismissExpression();
  await Promise.allSettled(
    active.map((entry) => {
      if (typeof entry.session.evaluate === 'function') {
        return entry.session.evaluate(dismissExpr).catch(() => {});
      }
      if (typeof entry.session.send === 'function') {
        return entry.session.send('Runtime.evaluate', { expression: dismissExpr, returnByValue: false, awaitPromise: false }, 2000).catch(() => {});
      }
      return Promise.resolve();
    })
  );
  return active.length;
}

export async function checkStorageGuardAndNotify(upd, _testOverrides = null) {
  if (!upd.isRunning() && !_testOverrides) return { shown: false, reason: 'not-running' };
  if (isStorageGuardDisabled(upd, _testOverrides)) return { shown: false, reason: 'disabled' };
  const epoch = Number(upd?._storageGuardEpoch || 0);
  const now = Number.isFinite(_testOverrides?.now) ? _testOverrides.now : Date.now();
  const state = readStorageGuardState(upd);
  if (state.snoozeUntilMs > now) {
    return { shown: false, reason: 'snoozed', snoozeUntilMs: state.snoozeUntilMs };
  }
  if (!_testOverrides && upd._storageGuardBannerShownAt > 0 && now - upd._storageGuardBannerShownAt < 1800000) {
    return { shown: false, reason: 'cooldown' };
  }
  const localEntries = [];
  for (const entry of upd.getSessions().values()) {
    if (!entry || entry.session?.closed) continue;
    if (resolveUsageScopeKey({ entry }) === 'local') localEntries.push(entry);
  }
  if (localEntries.length === 0) {
    return { shown: false, reason: 'no-local-window' };
  }

  const health = await handleStorageAction(upd, 'storage-health', _testOverrides, { force: Boolean(_testOverrides) });
  if (!health?.ok || !health.warn) {
    return { shown: false, reason: 'healthy', health };
  }
  const hasArchivableSubagents = Number(health.archivableSubagentCount || 0) > 0;
  const hasHighLsMemory = Number(health.lsMemoryMb || 0) >= conversationArchive.WARN_LS_MEMORY_MB;
  const pressureLevelNum = Number(health.memoryPressureLevel || 0) || 0;
  const warnReasons = Array.isArray(health.warnReasons) ? health.warnReasons : [];
  const osFreeMb = health.osFreeMb !== null && health.osFreeMb !== undefined && Number.isFinite(Number(health.osFreeMb)) ? Number(health.osFreeMb) : null;
  const onlyMildOsFreeLow =
    pressureLevelNum === 1 &&
    warnReasons.length > 0 &&
    warnReasons.every((r) => r === 'os-free-low');
  // macOS often reports kernel vm_pressure_level=2 even with >= 2.5 GB free RAM;
  // when Antigravity DB/brain/LS/family are all below thresholds, do not pop an archive banner.
  const onlyHealthyHostOsWarn =
    pressureLevelNum === 2 &&
    warnReasons.length > 0 &&
    warnReasons.every((r) => r === 'os-free-warn') &&
    osFreeMb !== null &&
    osFreeMb >= 2560;
  if (onlyHealthyHostOsWarn) {
    return { shown: false, reason: 'nothing-archivable', health };
  }
  const hasPressureWarning = pressureLevelNum >= 1 && !onlyMildOsFreeLow;
  if (!hasArchivableSubagents && !hasHighLsMemory && !hasPressureWarning) {
    return { shown: false, reason: 'nothing-archivable', health };
  }

  const idleState = await checkActiveHostIdleState(upd, _testOverrides);
  if (!idleState?.idle) {
    return { shown: false, reason: 'host-busy', idleState, health };
  }

  const targetEntry = localEntries[0];
  let ui = {};
  let resolvedLang = 'en';
  try {
    const cfg =
      _testOverrides?.config && typeof _testOverrides.config === 'object'
        ? _testOverrides.config
        : upd.getCdp()?.readConfig?.() || {};
    resolvedLang = await resolveStorageGuardLanguage(upd, targetEntry, cfg, _testOverrides);
    const locales = require(path.join(upd.rootDir, 'i18n-locales.js'));
    ui = locales.getUiStrings(resolvedLang) || {};
  } catch {}

  const fmtMb = (v) => (Number(v) >= 1024 ? `${(Number(v) / 1024).toFixed(2)} GB` : `${Math.round(Number(v) || 0)} MB`);
  const tpl = ui.storageGuardSummaryTpl || 'DB {0} · Subagents {1} ({2}) · LS Memory {3}';
  const summaryText = tpl
    .replace(/\{0\}/g, fmtMb(health.totalMb))
    .replace(/\{1\}/g, String(health.archivableSubagentCount || 0))
    .replace(/\{2\}/g, fmtMb(health.archivableSubagentMb || health.subagentMb || 0))
    .replace(/\{3\}/g, health.lsMemoryMb ? fmtMb(health.lsMemoryMb) : '—');

  const closeLabels = {
    'zh-CN': '关闭',
    'zh-TW': '關閉',
    en: 'Close',
    ja: '閉じる',
    ko: '닫기',
    es: 'Cerrar',
    fr: 'Fermer',
    de: 'Schließen',
    tr: 'Kapat',
    vi: 'Đóng',
    'pt-BR': 'Fechar',
  };
  const pressureLevel = Number(health.memoryPressureLevel || 0) || 0;
  const gomemlimitCurrent = typeof health.gomemlimitCurrent === 'string' ? health.gomemlimitCurrent : '';
  const expr = buildStorageGuardBannerExpression({
    autoArchiveOnExit: Boolean(health.autoArchiveOnExit),
    lang: resolvedLang,
    memoryPressureLevel: pressureLevel,
    metrics: {
      osFreeMb: health.osFreeMb ?? null,
      osTotalMb: health.osTotalMb ?? null,
      lsMemoryMb: health.lsMemoryMb ?? null,
      agyFamilyMb: health.agyFamilyMb ?? null,
      conversationsMb: health.totalMb ?? 0,
      brainMb: health.brainMb ?? 0,
      gomemlimitCurrent,
    },
    actions: {
      showGomemlimitPreset: !gomemlimitCurrent || gomemlimitCurrent === 'off',
      gomemlimitRecommended: '2GiB',
      showCompactAction: true,
      showFlushCacheAction: true,
      includeBrainDefault: true,
    },
    copy: {
      title: ui.storageGuardTitle || 'Memory & Conversation DB Guard',
      close: closeLabels[resolvedLang] || 'Close',
      summary: summaryText,
      archiveRestartBtn: ui.storageArchiveRestartBtn || 'Archive & Restart',
      enableAutoExitBtn: ui.storageGuardEnableAutoExitBtn || 'Enable Auto-Archive on Exit',
      autoExitEnabledMsg: ui.storageAutoExitEnabledMsg || 'Auto-archive on exit enabled',
      snooze24hBtn: ui.storageGuardSnooze24hBtn || 'Snooze 24h',
      confirmDesc:
        ui.storageArchiveRestartConfirmDesc ||
        'Will save token ledger, close Antigravity gracefully, move finished subagents (>2h) without deleting any files, keep all main chats, and restart.',
      cancelBtn: ui.uninstallCancelBtn || 'Cancel',
      confirmBtn: ui.storageArchiveRestartConfirmBtn || 'Confirm Archive & Restart',
      runningMsg: ui.storageArchiveRestartRunning || 'Saving token ledger & starting safe archiver...',
      scheduledMsg: ui.storageArchiveRestartScheduled || 'Safe offline archive & restart scheduled.',
      busyBlockedMsg: ui.storageGuardBusyMsg || 'AI or Swarm is running; retry when idle.',
      failedMsg: getStorageMessage('actionFailed', resolvedLang),
    },
  });

  if (isStorageGuardDisabled(upd, _testOverrides) || Number(upd?._storageGuardEpoch || 0) !== epoch) {
    return { shown: false, reason: 'disabled' };
  }
  const evalRes = await targetEntry.session
    .send('Runtime.evaluate', { expression: expr, returnByValue: true }, 4000)
    .catch(() => null);
  if (isStorageGuardDisabled(upd, _testOverrides) || Number(upd?._storageGuardEpoch || 0) !== epoch) {
    return { shown: false, reason: 'disabled' };
  }
  const mounted = Boolean(evalRes?.result?.value?.mounted);
  if (mounted) {
    upd._storageGuardBannerShownAt = now;
    if (!state.firstPromptShownAt) {
      writeStorageGuardState(upd, { firstPromptShownAt: now });
    }
  }
  return { shown: mounted, lang: resolvedLang, health, idleState };
}

export async function maybeRunAutoArchiveOnExit(upd, _testOverrides = null) {
  if (upd._autoArchiveInFlight || upd._autoArchiveExitRan) return { ran: false, reason: 'already-ran' };
  if (upd._archiveScheduledAt > 0 && Date.now() - upd._archiveScheduledAt < 60000) {
    return { ran: false, reason: 'manual-archive-scheduled' };
  }
  if (!upd._sawLiveHost && !_testOverrides?.forceSawHost) return { ran: false, reason: 'no-prior-host' };
  const enabled =
    _testOverrides?.autoArchiveOnExit !== undefined
      ? Boolean(_testOverrides.autoArchiveOnExit)
      : getAutoArchiveOnExitSetting(upd);
  if (!enabled) return { ran: false, reason: 'disabled-by-default' };

  upd._autoArchiveInFlight = true;
  try {
    const arch = conversationArchive;
    const sleepFn =
      typeof _testOverrides?.sleep === 'function' ? _testOverrides.sleep : (ms) => new Promise((r) => setTimeout(r, ms));
    const checkRunning =
      typeof _testOverrides?.checkRunning === 'function' ? _testOverrides.checkRunning : arch.isLanguageServerRunning;
    const safeRunning = () => {
      try { return Boolean(checkRunning()); } catch { return true; }
    };
    const settleMs = Number.isFinite(_testOverrides?.settleMs) ? _testOverrides.settleMs : 4000;
    const recheckGapMs = Number.isFinite(_testOverrides?.recheckGapMs) ? _testOverrides.recheckGapMs : 1500;
    const overridePort = upd.getOverridePort();
    const portFile = upd.getPortFile();

    if (settleMs > 0) await sleepFn(settleMs);
    if (safeRunning() || (!_testOverrides && discoverActivePort(overridePort, portFile))) {
      return { ran: false, reason: 'host-still-running' };
    }
    if (recheckGapMs > 0) await sleepFn(recheckGapMs);
    if (safeRunning() || (!_testOverrides && discoverActivePort(overridePort, portFile))) {
      return { ran: false, reason: 'host-restarted' };
    }

    const convDir = _testOverrides?.convDir || arch.getDefaultConversationsDir();
    const archiveDir = _testOverrides?.archiveDir || arch.getDefaultArchiveDir();
    flushCatalogIndexFromMemory(upd, arch, convDir, archiveDir);
    const res = arch.archiveConversations({
      convDir,
      archiveDir,
      mode: 'subagents',
      subagentMaxAgeHours: arch.AUTO_ARCHIVE_SUBAGENT_MAX_AGE_HOURS,
      checkRunning: safeRunning,
    });
    arch.writeLastArchiveResult(archiveDir, { ...res, action: 'auto-exit-archive', relaunched: false });
    upd._autoArchiveExitRan = true;
    upd._sawLiveHost = false;
    upd.invalidateStorageHealthCache();
    upd.log(`[storage-guard] Auto-archive on exit finished (ok=${res.ok}, moved=${res.movedCount || 0}, mb=${res.movedMb || 0})`);
    return { ran: true, result: res };
  } catch (err) {
    upd.log(`[storage-guard] Auto-archive on exit error: ${sanitizeSecretText(err?.message || err)}`);
    return { ran: false, reason: 'error', error: sanitizeSecretText(err?.message || err) };
  } finally {
    upd._autoArchiveInFlight = false;
  }
}

export async function handleUninstallAction(upd, rawInput = {}) {
  if (rawInput?.confirm !== true) {
    return { ok: false, action: 'uninstall', error: 'confirmation_required' };
  }
  upd._isUninstalling = true;
  const purgeData = rawInput?.purgeData === true;
  const ov = rawInput?._testOverrides && typeof rawInput._testOverrides === 'object' ? rawInput._testOverrides : null;
  const platform = ov?.platform || process.platform;
  const lstatFn = typeof ov?.lstatSync === 'function' ? ov.lstatSync : fs.lstatSync;
  const spawnFn = typeof ov?.spawn === 'function' ? ov.spawn : spawn;

  let installerPath = null;
  if (ov && Object.prototype.hasOwnProperty.call(ov, 'installerPath')) {
    installerPath = ov.installerPath || null;
  } else if (platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    installerPath = path.join(localAppData, 'obsidian-prism', 'obsidian-prism-installer.exe');
  } else if (platform === 'darwin') {
    installerPath = path.join(os.homedir(), 'Library', 'Application Support', 'obsidian-prism', 'obsidian-prism-installer');
  }

  let engine = null;
  let spawnCmd = null;
  let spawnArgs = [];
  let spawnEnv = null;

  if (installerPath) {
    try {
      const lst = lstatFn(installerPath);
      if (lst && typeof lst.isSymbolicLink === 'function' && lst.isSymbolicLink()) {
        return { ok: false, action: 'uninstall', error: 'refused_symlink_installer' };
      }
      if (lst && typeof lst.isFile === 'function' && lst.isFile()) {
        engine = 'installer';
        spawnCmd = installerPath;
        spawnArgs = ['--uninstall', '--silent', ...(purgeData ? ['--purge-data'] : [])];
      }
    } catch (err) {
      if (err && err.code !== 'ENOENT') {
        return { ok: false, action: 'uninstall', error: sanitizeSecretText(err?.message || err) };
      }
    }
  }

  if (!spawnCmd) {
    engine = 'source-script';
    let scriptPath = null;
    if (ov && Object.prototype.hasOwnProperty.call(ov, 'installScriptPath')) {
      scriptPath = ov.installScriptPath || null;
    } else {
      const repoDir = upd.resolveGitRepoDir();
      const candidates = [
        repoDir ? path.join(repoDir, 'tools', 'install-plugin.cjs') : null,
        path.join(upd.rootDir, 'tools', 'install-plugin.cjs'),
      ].filter(Boolean);
      for (const cand of candidates) {
        try {
          const st = lstatFn(cand);
          if (st && !st.isSymbolicLink() && st.isFile()) {
            scriptPath = cand;
            break;
          }
        } catch {}
      }
    }

    const cdpPort = upd.getCdpPort();
    spawnCmd = process.execPath;
    spawnArgs = [resolveUninstallRunnerPath(upd.rootDir, DEFAULT_ROOT_DIR, lstatFn)];
    spawnEnv = {
      ...process.env,
      AG_PRISM_UNINSTALL_TARGET: upd.rootDir,
      AG_PRISM_PURGE_DATA: purgeData ? '1' : '0',
      ...(scriptPath ? { AG_PRISM_UNINSTALL_SCRIPT: scriptPath } : {}),
      ...(cdpPort ? { AG_PRISM_CDP_PORT: String(cdpPort) } : {}),
    };
  }

  const spawnOpts = {
    detached: true,
    cwd: os.tmpdir(),
    stdio: 'ignore',
    windowsHide: true,
    ...(spawnEnv ? { env: spawnEnv } : {}),
  };
  const child = spawnFn(spawnCmd, spawnArgs, spawnOpts);
  child?.unref?.();

  if (!ov?.skipStop) {
    const stopDelayMs = Number.isFinite(ov?.stopDelayMs) ? ov.stopDelayMs : 150;
    const stopFn = typeof ov?.stop === 'function' ? ov.stop : () => upd.invokeStop(!installerPath || engine !== 'installer');
    const exitFn = typeof ov?.exit === 'function' ? ov.exit : (code) => process.exit(code);
    const timer = setTimeout(() => {
      Promise.resolve(stopFn()).catch(() => {}).finally(() => exitFn(0));
    }, stopDelayMs);
    timer.unref?.();
  }

  return { ok: true, action: 'uninstall', scheduled: true, purgeData, engine };
}
