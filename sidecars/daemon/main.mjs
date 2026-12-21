#!/usr/bin/env node
// Obsidian Prism 守护进程兼容入口壳（先激活 V8 compile-cache 再动态加载 daemon-runtime，兼保旧版 Watcher 兼容 ../daemon/main.mjs）
import { fileURLToPath } from 'node:url';
import { tryEnableEarlyDaemonCompileCache } from '../../src/daemon/compile-cache-guard.mjs';

tryEnableEarlyDaemonCompileCache();

const runtime = await import('./daemon-runtime.mjs');
const __filename = fileURLToPath(import.meta.url);

/**
 * 保留默认参数为本入口文件路径，兼容历史 CLI 与单测调用。
 */
export function isMainEntry(argv1, moduleFilename = __filename) {
  return runtime.isMainEntryBase(argv1, moduleFilename);
}

export const {
  sanitizeSecretText,
  sanitizeLogLine,
  copyUpdatedRuntimeFromRepo,
  METRICS_BINDING,
  REPO_BINDING,
  THOUGHT_BINDING,
  USAGE_BINDING,
  INLINE_DIFF_BINDING,
  SIDEBAR_BINDING,
  WALLPAPER_BINDING,
  SUGGESTER_BINDING,
  THEME_ASSET_BINDING,
  OmniServer,
  OMNI_BINDING,
  resolveStorageGuardStatePath,
  resolveUsageCachePath,
  normalizeUsageScopeKey,
  extractScopeKeyFromUri,
  extractScopeKeyFromTitle,
  resolveUsageScopeKey,
  hasRealUsageRecord,
  sanitizeGitRemoteUrl,
  writeFileAtomicSync,
  isSensitiveInlineDiffPath,
  readSafeInlineDiff,
  resolvePortFileCandidates,
  discoverActivePort,
  isEligibleTarget,
  isPluginEnabledInHostConfig,
  parseTasklistCsvImageName,
  queryWindowsProcessImageNameSync,
  verifyDaemonPidLockToken,
  isObsidianPrismDaemonCommandLine,
  PrismDaemon,
  DAEMON_SHUTDOWN_SIGNALS,
  registerDaemonShutdownSignals,
  isTrustedMainFrameBindingCall,
  isTrustedHostContext,
  HOST_FSM_STATES,
  ENTRY_FSM_STATES,
  CHANNEL_FSM_STATES,
  AWAITING_DOM_MAX_ATTEMPTS,
  CHANNEL_CIRCUIT_FAIL_THRESHOLD,
  ConfigFingerprintTracker,
  computeConfigFingerprint,
  extractSignificantTargetUrl,
  evaluateTargetInfoChange,
  runDaemonCli,
} = runtime;

if (isMainEntry(process.argv[1], __filename)) {
  runDaemonCli(process.argv);
}
