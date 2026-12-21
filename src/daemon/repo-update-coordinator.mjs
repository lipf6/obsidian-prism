// Obsidian Prism 更新检查、Git 热更协调与 Repo Action 统一分发引擎（Tier 1，无原型 Mixin，由 UpdateStorageSubsystem 组合调用）
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { isBlockedUncPath } from '../../vendor/omni-viewer/omni-server.mjs';
import { RELEASES_PAGE_URL } from '../../sidecars/daemon/update-service.mjs';
import { createProxyFetch } from '../../sidecars/daemon/proxy-fetch.mjs';
import { sanitizeSecretText } from '../../sidecars/daemon/redact.mjs';
import { copyUpdatedRuntimeFromRepo } from '../platform/repo-sync.cjs';
import { PKG_VERSION } from './constants.mjs';
import { execGit, sanitizeGitRemoteUrl } from './fs-atomic.mjs';
import { readProxySnapshotSync, resolveNetworkProxyPaths } from './network-proxy-store.mjs';
import { createDlcManagerService } from './dlc-manager-service.mjs';
import { checkAndAutoUpdateThemes } from './theme-auto-updater.mjs';
import { isAutomatedTestRuntime } from './pid-lock.mjs';

const require = createRequire(import.meta.url);
const { isValidLocalGitDir } = require('../channels/theme-pack-reader.cjs');

const GIT_PROXY_ENV_KEYS = ['HTTP_PROXY', 'http_proxy', 'HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy'];
const GIT_PROXY_ENV_UPPER = new Set(['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY']);

/** 解析 Git 代理配置来源：显式 thought/proxy 文件优先，其次 rootDir 本地配置，最后回落到 ~/.gemini/config。 */
function resolveRepoProxyFiles(upd) {
  const explicitThought = [upd?.thoughtConfigFile, upd?._thoughtConfigFile, upd?.channelOrchestrator?.services?._lazyThoughtService?.configFile]
    .find((p) => typeof p === 'string' && p.trim());
  const explicitProxy = [upd?.proxyConfigFile, upd?._proxyConfigFile].find((p) => typeof p === 'string' && p.trim());
  let thoughtConfigFile = explicitThought ? explicitThought.trim() : '';
  if (!thoughtConfigFile && !explicitProxy && !upd?.configDir && !upd?.legacyConfigDir && upd?.rootDir) {
    const localThought = path.join(upd.rootDir, 'obsidian-prism-thought.json');
    if (fs.existsSync(localThought) || fs.existsSync(path.join(upd.rootDir, 'obsidian-prism-proxy.json'))) thoughtConfigFile = localThought;
  }
  const { proxyFile, thoughtFile } = resolveNetworkProxyPaths({
    proxyConfigFile: explicitProxy ? explicitProxy.trim() : undefined,
    thoughtConfigFile: thoughtConfigFile || undefined,
    configDir: upd?.configDir,
    legacyConfigDir: upd?.legacyConfigDir,
  });
  // 仅在无显式来源时执行一次性迁移，避免测试中反复覆写 thought 配置被旧快照遮蔽。
  const snapshot = readProxySnapshotSync({ proxyConfigFile: proxyFile, thoughtConfigFile: thoughtFile, migrate: !explicitThought && !explicitProxy });
  return {
    proxyMode: snapshot.proxyMode || '',
    explicitProxy: explicitProxy ? explicitProxy.trim() : undefined,
    explicitThought: thoughtConfigFile || undefined,
  };
}

async function resolveGitProxyExecOpts(upd, rawRemoteUrl, baseNetGitCfg = [], repoDir = '') {
  const extraConfigs = [...baseNetGitCfg];
  if (!rawRemoteUrl || !/^(?:https?|ssh|git):\/\/|^[^/\\:\s]+@[^/\\:\s]+:/i.test(rawRemoteUrl)) return { extraConfigs, envOverride: null };
  const { proxyMode, explicitProxy, explicitThought } = resolveRepoProxyFiles(upd);
  const baseEnv = upd?._env || process.env;
  if (proxyMode === 'direct') {
    const cleanEnv = { ...baseEnv };
    for (const k of Object.keys(cleanEnv)) { if (GIT_PROXY_ENV_UPPER.has(k.toUpperCase())) delete cleanEnv[k]; }
    extraConfigs.push('-c', 'http.proxy=', '-c', 'https.proxy=');
    try {
      const proxyKeysOut = await execGit(['config', '--name-only', '--get-regexp', '^(http|remote)\\..*\\.proxy$'], repoDir || upd?.rootDir || process.cwd(), 2000);
      for (const k of proxyKeysOut.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) extraConfigs.push('-c', `${k}=`);
    } catch {}
    return { extraConfigs, envOverride: cleanEnv };
  }
  try {
    const pf = createProxyFetch({
      proxyConfigFile: explicitProxy || undefined,
      thoughtConfigFile: explicitThought || undefined,
      configDir: upd?.configDir || undefined,
      legacyConfigDir: upd?.legacyConfigDir,
      env: baseEnv,
      ...(typeof upd?._execFileAsyncFn === 'function' ? { execFileAsyncFn: upd._execFileAsyncFn } : {}),
    });
    const proxyInfo = await pf.resolveProxyForUrl(/^https?:\/\//i.test(rawRemoteUrl) ? rawRemoteUrl : 'https://github.com/');
    if (proxyInfo?.href) {
      const nextEnv = { ...baseEnv };
      for (const k of GIT_PROXY_ENV_KEYS) nextEnv[k] = proxyInfo.href;
      return { extraConfigs, envOverride: nextEnv };
    }
  } catch {}
  return { extraConfigs, envOverride: null };
}

function execGitWithProxy(upd, args, cwd, timeoutMs, extraConfigs = [], envOverride = null) {
  if (typeof upd?._execGitFn === 'function') return upd._execGitFn(args, cwd, timeoutMs, extraConfigs, envOverride);
  if (!envOverride) return execGit(args, cwd, timeoutMs, extraConfigs);
  const cfgFlags = ['-c', 'protocol.ext.allow=never', '-c', 'submodule.recurse=false', '-c', 'core.fsmonitor=false', ...extraConfigs];
  return new Promise((resolve, reject) => {
    execFile('git', [...cfgFlags, ...args], { cwd, env: envOverride, encoding: 'utf8', windowsHide: true, timeout: timeoutMs, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(String(stderr || err.message || 'git command failed').trim()));
      else resolve(String(stdout || '').trim());
    });
  });
}

export function resolveVerifiedDevRepoFromMeta(rootDir) {
  if (typeof rootDir !== 'string' || !rootDir.trim()) return null;
  const trimmedRoot = rootDir.trim();
  if (isBlockedUncPath(trimmedRoot)) return null;
  if (isValidLocalGitDir(trimmedRoot)) {
    try { return fs.realpathSync(trimmedRoot); } catch { return path.resolve(trimmedRoot); }
  }
  const metaPath = path.join(path.resolve(trimmedRoot), 'repo-meta.json');
  try {
    const st = fs.lstatSync(metaPath);
    if (st.isSymbolicLink() || !st.isFile() || st.size > 65536) return null;
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8').replace(/^\uFEFF/, ''));
    const rawSrc = typeof meta?.sourceRepoDir === 'string' ? meta.sourceRepoDir.trim() : '';
    if (!rawSrc || !path.isAbsolute(rawSrc) || isBlockedUncPath(rawSrc) || !isValidLocalGitDir(rawSrc)) return null;
    return fs.realpathSync(rawSrc);
  } catch {
    return null;
  }
}

export function resolveGitRepoDir(upd) {
  const candidates = [];
  if (upd.gitRepoDir) candidates.push(upd.gitRepoDir);
  candidates.push(upd.rootDir);

  const repoMetaPath = path.join(upd.rootDir, 'repo-meta.json');
  if (fs.existsSync(repoMetaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(repoMetaPath, 'utf8'));
      if (meta && meta.sourceRepoDir) {
        const src = path.resolve(meta.sourceRepoDir);
        candidates.push(src);
        const parent = path.dirname(src);
        candidates.push(path.join(parent, 'obsidian-prism'));
      }
    } catch {}
  }

  for (const cand of candidates) {
    try {
      if (cand && fs.existsSync(path.join(cand, '.git'))) {
        return cand;
      }
    } catch {}
  }
  return null;
}

export function getAutoUpdateSetting(upd) {
  try {
    const cdp = upd.getCdp();
    const cfg = typeof cdp?.readConfig === 'function' ? cdp.readConfig() : null;
    return cfg?.autoUpdate === 'on' ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

export async function inspectGitRepoState(upd, { fetchRemote = false } = {}) {
  const repoDir = upd.resolveGitRepoDir();
  const cdp = upd.getCdp();
  if (!repoDir) {
    return {
      isGitRepo: false,
      repoDir: null,
      repoPath: path.basename(upd.rootDir),
      branch: 'standalone',
      commit: cdp?.PLUGIN_VERSION || PKG_VERSION,
      dirty: false,
      remoteName: '',
      remoteUrl: '',
      hasRemote: false,
      noRemote: true,
      ahead: 0,
      behind: 0,
      netGitCfg: [],
      blockedUnc: false,
    };
  }

  let branch = 'HEAD';
  let commit = '';
  let dirty = false;
  let remoteName = '';
  let remoteUrl = '';

  try {
    branch = (await execGit(['rev-parse', '--abbrev-ref', 'HEAD'], repoDir, 5000)) || 'HEAD';
  } catch {
    branch = 'main';
  }
  try {
    commit = await execGit(['rev-parse', '--short', 'HEAD'], repoDir, 5000);
  } catch {
    commit = 'uncommitted';
  }
  try {
    const porcelain = await execGit(['status', '--porcelain'], repoDir, 5000);
    dirty = Boolean(porcelain.trim());
  } catch {}

  let isNetworkRemote = false;
  let blockedUnc = false;
  let remoteBranch = branch;
  try {
    const remotesRaw = await execGit(['remote'], repoDir, 4000);
    const remotes = remotesRaw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (remotes.length > 0) {
      let trackedRemote = '';
      let trackedMerge = '';
      if (branch && branch !== 'HEAD') {
        trackedRemote = (await execGit(['config', '--get', `branch.${branch}.remote`], repoDir, 4000).catch(() => '')).trim();
        trackedMerge = (await execGit(['config', '--get', `branch.${branch}.merge`], repoDir, 4000).catch(() => '')).trim();
      }
      remoteName = trackedRemote && remotes.includes(trackedRemote)
        ? trackedRemote
        : remotes.includes('origin')
          ? 'origin'
          : remotes[0];
      if (trackedRemote && trackedRemote === remoteName && trackedMerge.startsWith('refs/heads/')) {
        remoteBranch = trackedMerge.slice('refs/heads/'.length);
      }
      const rawRemoteUrl = await execGit(['remote', 'get-url', remoteName], repoDir, 4000).catch(() => '');
      if (rawRemoteUrl && isBlockedUncPath(rawRemoteUrl)) {
        blockedUnc = true;
      } else {
        isNetworkRemote = /^(?:https?|ssh|git):\/\/|^[^/\\:\s]+@[^/\\:\s]+:/i.test(rawRemoteUrl);
        remoteUrl = sanitizeGitRemoteUrl(rawRemoteUrl);
      }
    }
  } catch {}

  const netGitCfg = isNetworkRemote ? ['-c', 'protocol.file.allow=never'] : [];
  const safeRepoName = path.basename(repoDir);
  const hasRemote = Boolean(!blockedUnc && remoteName && remoteUrl);

  let ahead = 0;
  let behind = 0;
  if (hasRemote) {
    if (fetchRemote) {
      try {
        const proxyExec = await resolveGitProxyExecOpts(upd, remoteUrl, netGitCfg, repoDir);
        await execGitWithProxy(upd, ['fetch', '--quiet', '--no-recurse-submodules', remoteName], repoDir, 8000, proxyExec.extraConfigs, proxyExec.envOverride);
      } catch {}
    }
    try {
      const targetBranch = remoteBranch && remoteBranch !== 'HEAD' ? remoteBranch : branch;
      const targetRef = targetBranch && targetBranch !== 'HEAD' ? `${remoteName}/${targetBranch}` : '@{u}';
      const counts = await execGit(['rev-list', '--left-right', '--count', `HEAD...${targetRef}`], repoDir, 5000);
      const parts = counts.split(/\s+/).map((x) => parseInt(x, 10));
      if (Number.isInteger(parts[0])) ahead = parts[0];
      if (Number.isInteger(parts[1])) behind = parts[1];
    } catch {}
  }

  return {
    isGitRepo: true,
    repoDir,
    repoPath: safeRepoName,
    branch,
    remoteBranch,
    commit,
    dirty,
    remoteName,
    remoteUrl,
    hasRemote,
    noRemote: !hasRemote,
    ahead,
    behind,
    netGitCfg,
    blockedUnc,
  };
}

export const CORE_RELOAD_PATH_RE = /^(?:sidecars\/|src\/|installer\/|cdp\.js$)/;
export const EXTRA_CORE_RELOAD_PATH_RE =
  /^(?:package\.json$|vendor\/[^/]+\/sidecars\/|vendor\/.+\.mjs$)/;

export function isCoreDaemonReloadPath(relPath) {
  const norm = String(relPath || '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
  return Boolean(norm && (CORE_RELOAD_PATH_RE.test(norm) || EXTRA_CORE_RELOAD_PATH_RE.test(norm)));
}

function getChannelIdsSig(cdpMod) {
  if (!Array.isArray(cdpMod?.CHANNEL_REGISTRY) || cdpMod.CHANNEL_REGISTRY.length === 0) return '';
  return cdpMod.CHANNEL_REGISTRY
    .map((c) => String(c?.id || '').trim())
    .filter(Boolean)
    .sort()
    .join(',');
}

export async function executeGitPullHotReload(upd, gitState, actionName = 'pull') {
  const { repoDir, repoPath, branch, remoteBranch, commit: prevCommit, dirty, remoteName, remoteUrl, netGitCfg } = gitState;
  const cdp = upd.getCdp();
  try {
    const prevFullSha = await execGit(['rev-parse', 'HEAD'], repoDir, 5000).catch(() => '');
    const pullBranch = remoteBranch && remoteBranch !== 'HEAD' ? remoteBranch : branch;
    const pullArgs =
      pullBranch && pullBranch !== 'HEAD'
        ? ['pull', '--ff-only', '--no-recurse-submodules', remoteName, pullBranch]
        : ['pull', '--ff-only', '--no-recurse-submodules'];
    const proxyExec = await resolveGitProxyExecOpts(upd, remoteUrl, netGitCfg, repoDir);
    const pullOut = await execGitWithProxy(upd, pullArgs, repoDir, 15000, proxyExec.extraConfigs, proxyExec.envOverride);
    const nextCommit = await execGit(['rev-parse', '--short', 'HEAD'], repoDir, 5000).catch(() => prevCommit);
    const nextFullSha = await execGit(['rev-parse', 'HEAD'], repoDir, 5000).catch(() => prevFullSha);
    let updated = Boolean(nextCommit && nextCommit !== prevCommit);

    let changedFiles = [];
    if (prevFullSha && nextFullSha && prevFullSha !== nextFullSha) {
      try {
        const diffOut = await execGit(['diff', '--name-only', `${prevFullSha}..${nextFullSha}`], repoDir, 5000);
        changedFiles = diffOut.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      } catch {}
    }
    const prevVersion = cdp?.PLUGIN_VERSION || PKG_VERSION;
    const prevChannelSig = getChannelIdsSig(cdp);
    const needsHardReload = changedFiles.some((f) => isCoreDaemonReloadPath(f));

    let hotReloaded = false;
    const verifyRuntime = cdp.SYNC_ROOT_FILES?.includes('package.json') === true;
    if (updated || (verifyRuntime && !dirty && nextFullSha && nextFullSha === prevFullSha)) {
      const copied = copyUpdatedRuntimeFromRepo(repoDir, upd.rootDir, cdp.SYNC_ROOT_FILES, {
        syncSubdirs: cdp.SYNC_SUBDIRS, verifyRuntime, onlyIfChanged: !updated,
      });
      updated ||= copied > 0;
    }
    upd._suppressAutoDriftRestart = true;
    try {
      upd.invokeRebuildBundle({ forceReloadCdp: updated });
    } finally {
      upd._suppressAutoDriftRestart = false;
    }
    const latestCdp = upd.getCdp();
    const nextVersion = latestCdp?.PLUGIN_VERSION || PKG_VERSION;
    const nextChannelSig = getChannelIdsSig(latestCdp);
    const versionChanged = Boolean(updated && prevVersion && nextVersion && prevVersion !== nextVersion);
    const channelsChanged = Boolean(updated && prevChannelSig && nextChannelSig && prevChannelSig !== nextChannelSig);
    const shouldRestartDaemon = Boolean(
      updated && (needsHardReload || versionChanged || channelsChanged || changedFiles.length === 0)
    );
    const activeItems = [...upd.getSessions().values()].filter((item) => item && !item.session.closed);
    if (activeItems.length > 0) {
      await Promise.allSettled(activeItems.map((item) => upd.invokeApplyToEntry(item)));
      hotReloaded = true;
    }

    let daemonRestartScheduled = false;
    if (shouldRestartDaemon && typeof upd.scheduleDaemonRestart === 'function') {
      const restartRes = upd.scheduleDaemonRestart({
        reason: needsHardReload
          ? 'git-core-update'
          : channelsChanged
            ? 'git-channels-update'
            : versionChanged
              ? 'git-version-update'
              : 'git-update',
      });
      daemonRestartScheduled = Boolean(restartRes?.scheduled);
    }

    return {
      ok: true, action: actionName, isGitRepo: true, repoPath, branch, prevCommit,
      commit: nextCommit, shortHash: nextCommit, dirty, remoteName, remoteUrl,
      hasRemote: true, noRemote: false, ahead: 0, behind: 0, hasUpdates: false, upToDate: true,
      updated, hotReloaded, needsHardReload, needsHardReloadHint: needsHardReload,
      shouldRestartDaemon, daemonRestartScheduled, changedFiles, version: nextVersion,
      message: sanitizeSecretText(pullOut || (updated ? `Updated ${prevCommit} -> ${nextCommit}` : 'Already up to date')),
    };
  } catch (err) {
    const safeErr = sanitizeSecretText(err?.message || 'git pull --ff-only failed');
    return {
      ok: false, action: actionName, isGitRepo: true, repoPath, branch,
      commit: prevCommit, shortHash: prevCommit,
      dirty,
      remoteName,
      remoteUrl,
      hasRemote: true,
      noRemote: false,
      updated: false,
      version: cdp?.PLUGIN_VERSION || PKG_VERSION,
      error: safeErr,
      message: safeErr,
    };
  }
}

export function getUpdateChannelSetting(upd, cfgOverride = null) {
  try {
    const cfg = cfgOverride || upd.getCdp()?.readConfig?.();
    return cfg?.updateChannel === 'beta' ? 'beta' : 'stable';
  } catch {
    return 'stable';
  }
}

export function syncUpdateServiceChannel(upd, cfgOverride = null) {
  const ch = getUpdateChannelSetting(upd, cfgOverride);
  let changed = false;
  if (typeof upd.updateService?.setChannel === 'function') {
    changed = Boolean(upd.updateService.setChannel(ch));
  } else if (upd.updateService && typeof upd.updateService === 'object' && upd.updateService.channel !== ch) {
    upd.updateService.channel = ch;
    changed = true;
  }
  if (changed) {
    upd._lastUpdateState = null;
  }
  return { channel: ch, changed };
}

export function extractExplicitUpdateChannel(rawInput) {
  if (!rawInput || typeof rawInput !== 'object') return null;
  const candidates = [
    rawInput.channel,
    rawInput.updateChannel,
    rawInput.version && typeof rawInput.version === 'object' ? rawInput.version.channel : undefined,
    rawInput.version && typeof rawInput.version === 'object' ? rawInput.version.updateChannel : undefined,
    rawInput.input && typeof rawInput.input === 'object' ? rawInput.input.channel : undefined,
    rawInput.input && typeof rawInput.input === 'object' ? rawInput.input.updateChannel : undefined,
    rawInput.payload && typeof rawInput.payload === 'object' ? rawInput.payload.channel : undefined,
    rawInput.payload && typeof rawInput.payload === 'object' ? rawInput.payload.updateChannel : undefined,
  ];
  for (const c of candidates) {
    if (c === 'stable' || c === 'beta') return c;
  }
  return null;
}

export function buildCombinedUpdateStatus(
  upd,
  { relState = null, gitState = null, action = 'update-status', channelOverride = null } = {}
) {
  const cdp = upd.getCdp();
  const currentVersion = cdp?.PLUGIN_VERSION || upd.updateService?.currentVersion || PKG_VERSION;
  const rel = relState || upd.updateService?.getStatus?.() || {};
  const autoUpdate = getAutoUpdateSetting(upd);
  const explicitChannel = channelOverride === 'beta' || channelOverride === 'stable' ? channelOverride : null;
  const updateChannel = explicitChannel || getUpdateChannelSetting(upd);
  const channel = explicitChannel || (rel.channel === 'beta' || rel.channel === 'stable' ? rel.channel : updateChannel);
  const isGitRemote = Boolean(gitState?.hasRemote);
  const isPrerelease = isGitRemote ? false : Boolean(rel.isPrerelease);
  const gitHasUpdate = Boolean(isGitRemote && gitState.behind > 0);
  const relHasUpdate = Boolean(rel.hasUpdate);
  const hasUpdate = gitHasUpdate || relHasUpdate;
  const mode = isGitRemote ? 'git' : rel.mode || (process.platform === 'win32' || process.platform === 'linux' ? 'installer' : 'manual');
  const hotReloadCapable = isGitRemote ? true : Boolean(rel.hotReloadCapable);
  const manualRequired = isGitRemote ? false : Boolean(rel.manualRequired);
  const relError = rel.lastError || rel.error || null;
  const checkFailed = action === 'check-update' && !isGitRemote && (rel.ok === false || Boolean(relError));
  return {
    ok: !checkFailed,
    ...(checkFailed ? { error: relError || 'check_failed' } : {}),
    action, channel, updateChannel, isPrerelease, currentVersion,
    latestVersion: rel.latestVersion || currentVersion, latestTag: rel.latestTag || null,
    hasUpdate, autoUpdate, mode, hotReloadCapable, manualRequired,
    releaseUrl: rel.releaseUrl || RELEASES_PAGE_URL, downloadUrl: rel.downloadUrl || null,
    checkedAt: rel.checkedAt || (isGitRemote ? Date.now() : null),
    applying: Boolean(upd.updateService?.applying), lastError: relError,
    isGitRepo: Boolean(gitState?.isGitRepo), hasRemote: isGitRemote,
    behind: Number(gitState?.behind || 0),
    branch: gitState?.branch || 'standalone', commit: gitState?.commit || currentVersion,
  };
}

function maybeScheduleReleaseRestart(upd, applyRes, reason) {
  if (
    applyRes?.ok &&
    applyRes?.applied &&
    applyRes?.mode !== 'installer' &&
    !applyRes?.scheduled &&
    typeof upd?.scheduleDaemonRestart === 'function'
  ) {
    return Boolean(upd.scheduleDaemonRestart({ reason })?.scheduled);
  }
  return false;
}

export async function runUpdateCheck(upd, { force = false, manual = false, allowAutoApply = false, channel = null } = {}) {
  const explicitChannel = channel === 'beta' || channel === 'stable' ? channel : null;
  const { channel: activeChannel, changed: channelChanged } = explicitChannel
    ? syncUpdateServiceChannel(upd, { updateChannel: explicitChannel })
    : syncUpdateServiceChannel(upd);
  const effectiveForce = Boolean(force || channelChanged);
  if (upd._updateCheckInFlight && !channelChanged && upd._updateCheckInFlightChannel === activeChannel) {
    return upd._updateCheckInFlight;
  }
  const run = async () => {
    try {
      const gitState = await upd.inspectGitRepoState({ fetchRemote: true });
      let relState = null;
      try {
        relState = await upd.updateService.checkForUpdates({
          force: effectiveForce,
          manual,
          channel: activeChannel,
        });
      } catch (err) {
        relState = {
          ...(upd.updateService?.getStatus?.() || {}),
          channel: activeChannel,
          ok: false,
          lastError: String(err?.message || err || 'check_failed'),
        };
      }
      const combined = buildCombinedUpdateStatus(upd, {
        relState,
        gitState,
        action: manual ? 'check-update' : 'update-status',
        channelOverride: activeChannel,
      });
      const svcChannel = upd.updateService?.channel;
      const channelStillCurrent = !svcChannel || svcChannel === activeChannel;
      if (channelStillCurrent && (getUpdateChannelSetting(upd) === activeChannel || explicitChannel !== null)) {
        upd._lastUpdateState = combined;
      }

      if (channelStillCurrent && allowAutoApply && getAutoUpdateSetting(upd) === 'on' && combined.hasUpdate) {
        if (gitState.hasRemote && gitState.behind > 0) {
          const pullRes = await executeGitPullHotReload(upd, gitState, 'apply-update');
          upd._lastUpdateState = {
            ...combined,
            hasUpdate: false,
            behind: 0,
            commit: pullRes.commit || combined.commit,
            lastAutoApply: pullRes,
          };
        } else if (!gitState.hasRemote && relState?.hasUpdate) {
          const applyRes = await upd.updateService.applyReleaseUpdate({ confirm: true, auto: true });
          const daemonRestartScheduled = maybeScheduleReleaseRestart(upd, applyRes, 'release-auto-update');
          const mergedApply = daemonRestartScheduled ? { ...applyRes, daemonRestartScheduled } : applyRes;
          upd._lastUpdateState = {
            ...combined,
            lastError: mergedApply.ok ? null : mergedApply.error || combined.lastError,
            lastAutoApply: mergedApply,
          };
        }
      }
      if (!isAutomatedTestRuntime() && upd.rootDir) {
        const dlcOpts = upd.channelOrchestrator?._deps?.dlcOpts || {};
        void checkAndAutoUpdateThemes({
          dlcService: createDlcManagerService({ baseDir: upd.rootDir, ...dlcOpts }),
          readConfig: () => upd.getCdp?.()?.readConfig?.() || {},
          baseDir: upd.rootDir,
          dlcOpts,
          onThemeUpdated: async () => { await upd.channelOrchestrator?.broadcastConfigRefresh?.(); },
          log: (m) => upd.log?.(m),
        }).catch(() => {});
      }
      return channelStillCurrent ? upd._lastUpdateState || combined : combined;
    } finally {
      if (upd._updateCheckInFlight === p) {
        upd._updateCheckInFlight = null;
        upd._updateCheckInFlightChannel = null;
      }
    }
  };
  const p = run();
  upd._updateCheckInFlight = p;
  upd._updateCheckInFlightChannel = activeChannel;
  return p;
}

export async function executeRepoAction(upd, rawInput = {}, secondArg = undefined) {
  if (typeof rawInput === 'string') {
    const extra =
      secondArg && typeof secondArg === 'object' && !Array.isArray(secondArg)
        ? secondArg
        : typeof secondArg === 'string'
          ? { version: secondArg }
          : {};
    rawInput = { ...extra, action: rawInput };
  }
  if (
    rawInput?.action === 'storage-health' ||
    rawInput?.action === 'storage-detail' ||
    rawInput?.action === 'prepare-archive' ||
    rawInput?.action === 'prepare-restore' ||
    rawInput?.action === 'archive-and-restart'
  ) {
    return upd.handleStorageAction(rawInput.action, rawInput?._testOverrides || null, rawInput);
  }
  if (rawInput?.action === 'restore-archive') {
    return upd.handleRestoreArchiveAction(rawInput, rawInput?._testOverrides || null);
  }
  if (rawInput?.action === 'storage-snooze' || rawInput?.action === 'storage-guard-snooze') {
    return upd.handleStorageSnoozeAction(rawInput);
  }
  if (rawInput?.action === 'storage-auto-exit') {
    const enabled = rawInput?.autoArchiveOnExit === true || rawInput?.value === true || rawInput?.value === 'on';
    const updated = upd.updateConfigSetting('autoArchiveOnExit', enabled);
    if (updated) {
      upd.invalidateStorageHealthCache();
      await upd.invokeBroadcastConfigRefresh().catch(() => {});
    }
    return { ok: Boolean(updated), action: 'storage-auto-exit', autoArchiveOnExit: enabled };
  }
  if (
    rawInput?.action === 'gomemlimit-status' ||
    rawInput?.action === 'gomemlimit-set' ||
    rawInput?.action === 'gomemlimit-clear'
  ) {
    return upd.handleGoMemLimitAction(rawInput.action, rawInput);
  }
  if (rawInput?.action === 'uninstall') {
    return upd.handleUninstallAction(rawInput);
  }
  if (
    rawInput?.action === 'addons-list' ||
    rawInput?.action === 'addons-status' ||
    rawInput?.action === 'addons-install' ||
    rawInput?.action === 'addons-remove'
  ) {
    return upd.handleAddonsAction(rawInput.action, rawInput);
  }
  if (rawInput?.action === 'update-status') {
    const explicitChannel = extractExplicitUpdateChannel(rawInput);
    const { channel, changed } = explicitChannel
      ? syncUpdateServiceChannel(upd, { updateChannel: explicitChannel })
      : syncUpdateServiceChannel(upd);
    const gitState = await upd.inspectGitRepoState({ fetchRemote: false });
    const relState = upd.updateService?.getStatus?.() || null;
    const hasFreshCached = Boolean(
      upd._lastUpdateState &&
        !changed &&
        upd._lastUpdateState.channel === channel &&
        upd._lastUpdateState.checkedAt
    );
    if (hasFreshCached) {
      return {
        ...upd._lastUpdateState,
        ok: true,
        action: 'update-status',
        channel,
        updateChannel: channel,
        checking: false,
        autoUpdate: getAutoUpdateSetting(upd),
        applying: Boolean(upd.updateService?.applying),
      };
    }
    const baseState = buildCombinedUpdateStatus(upd, {
      relState,
      gitState,
      action: 'update-status',
      channelOverride: channel,
    });
    const shouldAwaitFreshCheck = changed || (explicitChannel !== null && !baseState.checkedAt);
    if (shouldAwaitFreshCheck) {
      const rawWait = Number(rawInput?.waitTimeoutMs);
      const waitMs = Number.isFinite(rawWait) && rawWait >= 0 ? Math.min(10000, rawWait) : 2500;
      const checkPromise = upd.runUpdateCheck({
        force: changed,
        manual: false,
        allowAutoApply: false,
        channel,
      });
      let timedOut = false;
      let timer = null;
      const settled = await Promise.race([
        checkPromise.then((res) => ({ done: true, res })).catch(() => ({ done: false, res: null })),
        new Promise((resolve) => {
          timer = setTimeout(() => {
            timedOut = true;
            resolve({ done: false, res: null });
          }, waitMs);
        }),
      ]);
      if (timer) clearTimeout(timer);
      if (settled?.done && settled.res && settled.res.channel === channel) {
        return {
          ...settled.res,
          ok: true,
          action: 'update-status',
          channel,
          updateChannel: channel,
          checking: false,
          autoUpdate: getAutoUpdateSetting(upd),
          applying: Boolean(upd.updateService?.applying),
        };
      }
      return {
        ...baseState,
        action: 'update-status',
        channel,
        updateChannel: channel,
        checking: Boolean(
          timedOut || (upd._updateCheckInFlight && upd._updateCheckInFlightChannel === channel)
        ),
      };
    }
    if (!baseState.checkedAt && getAutoUpdateSetting(upd) === 'on') {
      void upd.runUpdateCheck({ force: false, manual: false, allowAutoApply: false, channel }).catch(() => {});
      return { ...baseState, checking: true };
    }
    return { ...baseState, checking: false };
  }
  if (rawInput?.action === 'check-update') {
    const explicitChannel = extractExplicitUpdateChannel(rawInput);
    const res = await upd.runUpdateCheck({
      force: rawInput?.force !== false,
      manual: Boolean(rawInput?.manual),
      allowAutoApply: false,
      channel: explicitChannel,
    });
    const relError = res?.lastError || res?.error || null;
    if (!res?.hasRemote && (res?.ok === false || (Boolean(relError) && !res?.hasUpdate))) {
      return {
        ...res,
        ok: false,
        error: res?.error || relError || 'check_failed',
        lastError: relError,
        action: 'check-update',
      };
    }
    return { ...res, action: 'check-update' };
  }
  if (rawInput?.action === 'apply-update') {
    if (rawInput?.confirm !== true) {
      return { ok: false, action: 'apply-update', error: 'confirmation_required' };
    }
    const explicitChannel = extractExplicitUpdateChannel(rawInput);
    const { channel } = explicitChannel
      ? syncUpdateServiceChannel(upd, { updateChannel: explicitChannel })
      : syncUpdateServiceChannel(upd);
    const gitState = await upd.inspectGitRepoState({ fetchRemote: false });
    if (gitState.blockedUnc) {
      return { ok: false, action: 'apply-update', error: 'Remote UNC Git paths are blocked' };
    }
    if (gitState.hasRemote) {
      const pullRes = await executeGitPullHotReload(upd, gitState, 'apply-update');
      return {
        ...pullRes,
        channel,
        mode: 'git',
        hotReloadCapable: true,
        targetVersion: pullRes.commit,
      };
    }
    const applyRes = await upd.updateService.applyReleaseUpdate({ confirm: true, auto: false });
    const daemonRestartScheduled = maybeScheduleReleaseRestart(upd, applyRes, 'release-update');
    const cdp = upd.getCdp();
    return {
      ...applyRes,
      ...(daemonRestartScheduled ? { daemonRestartScheduled } : {}),
      action: 'apply-update',
      channel,
      currentVersion: cdp?.PLUGIN_VERSION || upd.updateService?.currentVersion || PKG_VERSION,
    };
  }

  const cdp = upd.getCdp();
  const action = rawInput?.action === 'pull' || rawInput?.action === 'sync' ? 'pull' : 'status';
  const gitState = await upd.inspectGitRepoState({ fetchRemote: action === 'status' });
  if (!gitState.isGitRepo) {
    const version = cdp?.PLUGIN_VERSION || PKG_VERSION;
    return {
      ok: true, action, isGitRepo: false, repoPath: path.basename(upd.rootDir), branch: 'standalone',
      commit: version, shortHash: version, dirty: false, remoteUrl: '',
      hasRemote: false, noRemote: true, ahead: 0, behind: 0, hasUpdates: false, upToDate: true, updated: false,
      version, message: 'Installed standalone plugin (no linked Git repository)',
    };
  }
  const base = { action, isGitRepo: true, repoPath: gitState.repoPath, branch: gitState.branch, commit: gitState.commit, shortHash: gitState.commit, dirty: gitState.dirty };
  if (gitState.blockedUnc) {
    return { ok: false, ...base, error: 'Remote UNC Git paths are blocked', message: 'Remote UNC Git paths are blocked' };
  }
  if (!gitState.hasRemote) {
    return {
      ok: true, ...base, remoteName: '', remoteUrl: '', hasRemote: false, noRemote: true,
      ahead: 0, behind: 0, hasUpdates: false, upToDate: true, updated: false,
      version: cdp?.PLUGIN_VERSION || PKG_VERSION, message: 'Local Git repository (no remote configured)',
    };
  }
  if (action === 'status') {
    return {
      ok: true, ...base, remoteName: gitState.remoteName, remoteUrl: gitState.remoteUrl,
      hasRemote: true, noRemote: false, ahead: gitState.ahead, behind: gitState.behind,
      hasUpdates: gitState.behind > 0, upToDate: gitState.behind === 0, updated: false,
      version: cdp?.PLUGIN_VERSION || PKG_VERSION,
      message: gitState.behind > 0 ? `${gitState.behind} commit(s) available from ${gitState.remoteName}` : 'Already up to date',
    };
  }
  return executeGitPullHotReload(upd, gitState, 'pull');
}
