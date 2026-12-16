// 通道缓存路径解析、源码指纹探针、安全客户端检测与盘缓存延迟刷写辅助（从 channel-orchestrator.mjs 解耦）
import fs from 'node:fs';
import path from 'node:path';
import { isAutomatedTestRuntime } from './pid-lock.mjs';
import {
  readCdpTreeSig,
  hasChannelAssetFile,
  isSpecEnabledForConfig,
} from './channel-coordinator.mjs';

export function readCdpFileSig(orch) {
  if (typeof orch._readCdpFileSigOverride === 'function') return orch._readCdpFileSigOverride();
  const ov = orch._deps.getMethodOverride?.('_readCdpFileSig');
  if (ov) return ov();
  return readCdpTreeSig(orch._rootDir);
}

export function isGitSourceDir(dirPath, gitRepoDir = null) {
  if (!dirPath) return false;
  try {
    const resolved = path.resolve(dirPath);
    if (gitRepoDir && resolved.toLowerCase() === gitRepoDir.toLowerCase()) return true;
    if (fs.existsSync(path.join(resolved, '.git'))) return true;
  } catch {}
  return false;
}

export function isWritableCacheDir(dirPath) {
  if (!dirPath) return false;
  try {
    const st = fs.lstatSync(dirPath);
    if (st.isSymbolicLink() || !st.isDirectory()) return false;
    fs.accessSync(dirPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function resolveBundleCachePath(orch) {
  if (orch._bundleCachePathOpt === false || orch._bundleCachePathOpt === null) return null;
  if (typeof orch._bundleCachePathOpt === 'string') {
    const trimmed = orch._bundleCachePathOpt.trim();
    return trimmed ? path.resolve(trimmed) : null;
  }
  const envRaw = process.env.AG_PRISM_BUNDLE_CACHE_PATH;
  if (typeof envRaw === 'string' && envRaw.trim()) {
    const trimmed = envRaw.trim();
    if (/^(?:0|off|false|none)$/i.test(trimmed)) return null;
    return path.resolve(trimmed);
  }
  const cdp = orch.getCdp();
  const cacheFileName =
    typeof cdp?.BUNDLE_CACHE_FILENAME === 'string' && cdp.BUNDLE_CACHE_FILENAME
      ? cdp.BUNDLE_CACHE_FILENAME
      : '.bundle-cache.json';

  if (!orch.isGitSourceDir(orch._rootDir) && orch.isWritableCacheDir(orch._rootDir)) {
    return path.join(orch._rootDir, cacheFileName);
  }
  if (isAutomatedTestRuntime()) return null;
  try {
    const stateDir = orch._deps.resolveTelemetryDataDir?.();
    if (stateDir && orch.isWritableCacheDir(stateDir)) {
      return path.join(stateDir, cacheFileName);
    }
  } catch {}
  return null;
}

export function clearFlushTimer(orch) {
  if (orch._bundleCacheFlushTimer) {
    clearTimeout(orch._bundleCacheFlushTimer);
    orch._bundleCacheFlushTimer = null;
  }
}

export function scheduleBundleCacheFlush(orch) {
  clearFlushTimer(orch);
  orch._bundleCacheFlushTimer = setTimeout(() => {
    orch._bundleCacheFlushTimer = null;
    if (!orch.isRunning()) return;
    try {
      orch.getCdp()?.flushPendingBundleCache?.();
    } catch {}
  }, 350);
  if (orch._bundleCacheFlushTimer && typeof orch._bundleCacheFlushTimer.unref === 'function') {
    orch._bundleCacheFlushTimer.unref();
  }
}

export function getChannelCacheOpts(orch, deferCacheWrite = true) {
  const cachePath = orch.resolveBundleCachePath();
  if (!cachePath) return null;
  return deferCacheWrite ? { cachePath, deferCacheWrite: true } : { cachePath };
}

export function hasSafeV2SidebarClientFile(orch) {
  if (orch._fileCheckOverrides.has('sidebar')) return Boolean(orch._fileCheckOverrides.get('sidebar')());
  try {
    const p = path.join(orch._rootDir, 'vendor', 'sidebar-studio', 'sidebar-client.js');
    let st;
    try {
      st = fs.statSync(p);
    } catch {
      orch._safeSidebarFileCache = { path: p, sig: '', ok: false };
      return false;
    }
    if (!st.isFile()) {
      orch._safeSidebarFileCache = { path: p, sig: '', ok: false };
      return false;
    }
    const sig = `${st.mtimeMs}:${st.size}:${st.ctimeMs}`;
    if (orch._safeSidebarFileCache && orch._safeSidebarFileCache.path === p && orch._safeSidebarFileCache.sig === sig) {
      return orch._safeSidebarFileCache.ok;
    }
    const src = fs.readFileSync(p, 'utf8');
    const cdp = orch.getCdp();
    const ok =
      typeof cdp?.isSafeV2SidebarClientSource === 'function'
        ? Boolean(cdp.isSafeV2SidebarClientSource(src))
        : src.includes('SIDEBAR_STUDIO_CLIENT_V2') && !/setPrefValues?/i.test(src);
    orch._safeSidebarFileCache = { path: p, sig, ok };
    return ok;
  } catch {
    orch._safeSidebarFileCache = null;
    return false;
  }
}

export function hasChannelAssetCached(orch, specOrId, { bypassCache = false } = {}) {
  const id = typeof specOrId === 'string' ? specOrId : specOrId?.id || '';
  if (orch._fileCheckOverrides.has(id)) return Boolean(orch._fileCheckOverrides.get(id)());
  const cap = id ? id[0].toUpperCase() + id.slice(1) : '';
  const ov =
    (id === 'sidebar' && orch._deps.getMethodOverride?.('_hasSafeV2SidebarClientFile')) ||
    orch._deps.getMethodOverride?.(`_has${cap}ClientFile`) ||
    orch._deps.getMethodOverride?.(`_has${cap}File`);
  if (ov) return Boolean(ov());
  if (id === 'sidebar') return orch.hasSafeV2SidebarClientFile();
  if (!bypassCache && orch._clientFileExistsCache instanceof Map && orch._clientFileExistsCache.has(id)) {
    return orch._clientFileExistsCache.get(id);
  }
  const exists = hasChannelAssetFile(orch._rootDir, orch.getCdp(), id);
  if (orch._clientFileExistsCache instanceof Map) {
    orch._clientFileExistsCache.set(id, exists);
  }
  return exists;
}

export function isChannelEnabledForOrch(orch, specOrId, cfgOverride = null) {
  const spec = typeof specOrId === 'string' ? orch.getRegisteredChannel(specOrId) : specOrId;
  if (!spec) return false;
  if (orch._enabledCheckOverrides.has(spec.id)) return Boolean(orch._enabledCheckOverrides.get(spec.id)(cfgOverride));
  const cap = spec.id ? spec.id[0].toUpperCase() + spec.id.slice(1) : '';
  const ov =
    (spec.id === 'sidebar' && orch._deps.getMethodOverride?.('_isSidebarStudioEnabled')) ||
    orch._deps.getMethodOverride?.(`_is${cap}Enabled`);
  if (ov) return Boolean(ov(cfgOverride));
  const cdp = orch.getCdp();
  const cfg = cfgOverride || (typeof cdp?.readConfig === 'function' ? cdp.readConfig() : null);
  return isSpecEnabledForConfig(cdp, spec, cfg);
}
