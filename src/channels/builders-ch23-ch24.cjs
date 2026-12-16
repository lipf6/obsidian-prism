// Ch23（Prompt Enhancer 提示词一键增强）与 Ch24（Context Guard 上下文临界守护）按需独立通道编译器
// 关闭态严格 0 编译 / 0 注入 / 0 常驻内存（返回 ''），支持工厂装配与独立直调双模式
'use strict';

const fs = require('fs');
const path = require('path');
const {
  getFileSig,
  sha256Text,
  computeHash,
  serializeJsonForEval,
} = require('../utils/fs-safe.cjs');
const { DEFAULT_CONFIG, reconcileConfigAliases } = require('../config/schema.cjs');
const { resolveBundleCachePathOption } = require('../compiler/cache-validate.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');

const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..', '..');
const STANDALONE_MEM_CACHE = new Map();
const MAX_STANDALONE_CACHE_ENTRIES = 32;

const CH23_FILES = Object.freeze([
  'vendor/prompt-enhancer/prompt-enhancer-i18n.js',
  'vendor/prompt-enhancer/prompt-enhancer-panel.js',
  'vendor/prompt-enhancer/prompt-enhancer-client.js',
]);

const CH24_FILES = Object.freeze([
  'vendor/context-guard/context-guard-i18n.js',
  'vendor/context-guard/context-guard-shield.js',
  'vendor/context-guard/context-guard-client.js',
]);

const CH23_CONFIG_KEYS = Object.freeze([
  'promptEnhancer',
  'features',
  'hiddenDockTabs',
  'language',
  'lang',
  'motionLevel',
  'performanceMode',
]);

const CH24_CONFIG_KEYS = Object.freeze([
  'contextGuard',
  'compactThreshold',
  'language',
  'lang',
  'motionLevel',
  'performanceMode',
]);

const PROMPT_ENHANCER_CLEANUP_SNIPPET = `
      try { ((typeof window !== 'undefined' && window.__agPrismPromptEnhancerPending) || globalThis.__agPrismPromptEnhancerPending)?.(); } catch {}
      try { ((typeof window !== 'undefined' && window.__agPrismPromptEnhancer) || globalThis.__agPrismPromptEnhancer)?.destroy?.({ preserveUndo: typeof clearUndo !== 'undefined' ? !clearUndo : false }); } catch {}
      try { ((typeof window !== 'undefined' && window.__agPrismPromptEnhancerBridge) || globalThis.__agPrismPromptEnhancerBridge)?.dispose?.(); } catch {}
      try { document.getElementById?.('ag-prism-prompt-enhancer-css')?.remove?.(); } catch {}
      try { document.documentElement?.removeAttribute?.('data-ag-prism-prompt-enhancer'); } catch {}
      try { document.querySelectorAll?.('[data-testid^="prism-prompt-enhancer-"],[data-ag-prism-pe-owned="1"]')?.forEach?.((n) => n.remove?.()); } catch {}
      if (clearUndo) {
        try {
          const ss = (typeof window !== 'undefined' && window.sessionStorage) || (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
          ss?.removeItem?.('agPrism.promptEnhancer.undo.v1');
        } catch {}
      }
      for (const k of [
        '__agPrismPromptEnhancer',
        '__agPrismPromptEnhancerBridge',
        '__agPrismPromptEnhancerResolve',
        '__agPrismPromptEnhancerFactory',
        '__agPrismPromptEnhancerPanelFactory',
        '__agPrismPromptEnhancerI18n',
        '__agPrismPromptEnhancerPending',
        '__agPrismPromptEnhancerChunk',
      ]) {
        try { if (typeof window !== 'undefined') delete window[k]; } catch {}
        try { delete globalThis[k]; } catch {}
      }`;

const CONTEXT_GUARD_CLEANUP_SNIPPET = `
      try { ((typeof window !== 'undefined' && window.__agPrismContextGuardPending) || globalThis.__agPrismContextGuardPending)?.(); } catch {}
      try { ((typeof window !== 'undefined' && window.__agPrismContextGuard) || globalThis.__agPrismContextGuard)?.destroy?.(); } catch {}
      try { document.getElementById?.('ag-prism-context-guard-cd-css')?.remove?.(); } catch {}
      try { document.querySelectorAll?.('[data-ag-prism-cg-owned="1"],[data-testid="ag-prism-context-guard-countdown"]')?.forEach?.((n) => n.remove?.()); } catch {}
      try {
        const hosts = new Set();
        const pulseBar = document.getElementById?.('ag-prism-pulse-bar');
        if (pulseBar) hosts.add(pulseBar);
        for (const sel of ['#ag-prism-pulse-bar', '[data-ag-prism-pulse-bar]', '#ag-pulse-status-bar', '[data-ag-pulse-bar="true"]']) {
          try {
            document.querySelectorAll?.(sel)?.forEach?.((h) => { if (h) hosts.add(h); });
          } catch {}
        }
        hosts.forEach((host) => {
          try {
            host?.shadowRoot?.querySelectorAll?.('[data-ag-prism-cg-owned="1"]')?.forEach?.((n) => n.remove?.());
          } catch {}
        });
      } catch {}
      try {
        if (typeof window !== 'undefined' && window.__agSessionGuardOwner === 'obsidian-prism') {
          delete window.__agSessionGuardOwner;
        }
      } catch {}
      try {
        if (globalThis.__agSessionGuardOwner === 'obsidian-prism') {
          delete globalThis.__agSessionGuardOwner;
        }
      } catch {}
      for (const k of [
        '__agPrismContextGuard',
        '__agPrismContextGuardFactory',
        '__agPrismContextGuardShield',
        '__agPrismContextGuardUi',
        '__agPrismContextGuardI18n',
        '__agPrismContextGuardPending',
      ]) {
        try { if (typeof window !== 'undefined') delete window[k]; } catch {}
        try { delete globalThis[k]; } catch {}
      }`;

const PROMPT_ENHANCER_REMOVE_EXPRESSION = `(() => {
  const clearUndo = true;${PROMPT_ENHANCER_CLEANUP_SNIPPET}
  return { ok: true, status: 'off' };
})()`;

const CONTEXT_GUARD_REMOVE_EXPRESSION = `(() => {${CONTEXT_GUARD_CLEANUP_SNIPPET}
  return { ok: true, status: 'off' };
})()`;

function hasHiddenDockTab(hiddenDockTabs, tabName) {
  if (Array.isArray(hiddenDockTabs)) {
    return hiddenDockTabs.some((t) => String(t || '').trim() === tabName);
  }
  if (typeof hiddenDockTabs === 'string') {
    return hiddenDockTabs.split(',').some((t) => t.trim() === tabName);
  }
  return false;
}

function shouldEnablePromptEnhancer(cfg) {
  if (!cfg || typeof cfg !== 'object') return false;
  if (cfg.promptEnhancer !== 'on' && cfg.promptEnhancer !== true) return false;
  if (cfg.features && cfg.features.ai === false) return false;
  if (hasHiddenDockTab(cfg.hiddenDockTabs, 'ai')) return false;
  return true;
}

function shouldEnableContextGuard(cfg) {
  if (!cfg || typeof cfg !== 'object') return false;
  return cfg.contextGuard === 'on' || cfg.contextGuard === true;
}

function unwrapConfigAndOpts(config, opts, cfgKeys) {
  let resolvedCfg = config;
  let resolvedOpts = opts;
  if (
    !resolvedOpts &&
    config &&
    typeof config === 'object' &&
    ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config || 'rootDir' in config) &&
    !cfgKeys.some((k) => k in config)
  ) {
    resolvedOpts = config;
    resolvedCfg = null;
  }
  return { resolvedCfg, resolvedOpts };
}

function resolveEffectiveRootDir(baseRootDir, opts) {
  if (opts && typeof opts.rootDir === 'string' && opts.rootDir.trim()) {
    return path.resolve(opts.rootDir.trim());
  }
  return typeof baseRootDir === 'string' && baseRootDir.trim()
    ? path.resolve(baseRootDir.trim())
    : DEFAULT_ROOT_DIR;
}

function setStandaloneMemCache(key, value) {
  if (STANDALONE_MEM_CACHE.has(key)) STANDALONE_MEM_CACHE.delete(key);
  STANDALONE_MEM_CACHE.set(key, value);
  if (STANDALONE_MEM_CACHE.size > MAX_STANDALONE_CACHE_ENTRIES) {
    const oldestKey = STANDALONE_MEM_CACHE.keys().next().value;
    if (oldestKey !== undefined) STANDALONE_MEM_CACHE.delete(oldestKey);
  }
}

function readCompiledChannelAssets({
  channelName,
  relFiles,
  baseRootDir,
  bundleCache,
  opts,
}) {
  const effectiveRootDir = resolveEffectiveRootDir(baseRootDir, opts);
  const list = Array.isArray(relFiles) ? relFiles : [];
  if (!list.length) return { sig: '', minRuntime: '', codeHash: '' };
  const resolved = list.map((rel) => ({ rel, fullPath: path.join(effectiveRootDir, ...rel.split('/')) }));
  const mainEntry = resolved[resolved.length - 1];
  if (!fs.existsSync(mainEntry.fullPath)) {
    return { sig: '', minRuntime: '', codeHash: '' };
  }
  const existing = resolved.filter((e) => fs.existsSync(e.fullPath));
  const sig = resolved.map((e) => (fs.existsSync(e.fullPath) ? getFileSig(e.fullPath) : '0')).join('|');
  const fileEntries = existing;

  const compileFn = () => {
    const parts = existing.map((e) =>
      minifySingleSource(fs.readFileSync(e.fullPath, 'utf8'), { allowMemberProps: false })
    );
    const minRuntime = parts.filter(Boolean).join(';\n');
    const codeHash = minRuntime ? computeHash(minRuntime) : '';
    return { minRuntime, codeHash };
  };

  const normalizedBaseRoot = path.resolve(baseRootDir || DEFAULT_ROOT_DIR);
  const useBundleCache =
    bundleCache &&
    typeof bundleCache.getChannelMemCache === 'function' &&
    typeof bundleCache.resolveChannelAssetsWithDiskCache === 'function' &&
    effectiveRootDir === normalizedBaseRoot;

  if (useBundleCache) {
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache(channelName);
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName,
      sig,
      fileEntries,
      opts,
      compileFn,
      toCacheEntry: (assets, sourceHash) => ({
        sourceHash,
        codeHash: assets.codeHash,
        minRuntime: assets.minRuntime,
        payloadSha256: sha256Text(`${assets.codeHash}\0${assets.minRuntime}`),
        updatedAt: Date.now(),
      }),
      fromCacheEntry: (entry) => ({
        minRuntime: entry.minRuntime,
        codeHash: entry.codeHash,
      }),
    });
  }

  const cacheKey = `${channelName}:${effectiveRootDir}`;
  const bypassMem = Boolean(opts && opts.noCache === true);
  const cached = !bypassMem ? STANDALONE_MEM_CACHE.get(cacheKey) : null;
  if (cached && cached.sig === sig && cached.codeHash) {
    return cached;
  }
  const compiled = compileFn();
  const record = { ...compiled, sig };
  if (!bypassMem && record.codeHash) {
    setStandaloneMemCache(cacheKey, record);
  }
  return record;
}

function buildBootConfigSlice(cfg, prefix, extraFields) {
  const out = { ...extraFields };
  for (const [k, v] of Object.entries(cfg)) {
    if (k.startsWith(prefix) && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function wrapChannelRuntimeIife({
  channelName,
  globalKey,
  factoryKey,
  pendingKey,
  mountMethodName,
  liveCheckExpr,
  cleanupBody,
  cleanupOffArg,
  cleanupRemountArg,
  bootCfgJson,
  codeHash,
  hashJson,
  minRuntime,
}) {
  return tagChannelExpressionHash(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const isChannelOn = ${liveCheckExpr};
    const cleanupChannel = (clearUndo) => {${cleanupBody}
    };
    const getLiveCfg = () => {
      try {
        const api = (typeof window !== 'undefined' && (window.__agPrism || window.__agClaudeStyle)) || globalThis.__agPrism || globalThis.__agClaudeStyle;
        const st = api?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch {
        return null;
      }
    };

    const bootCfg = ${bootCfgJson};
    const targetHash = ${hashJson};
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const liveCfg = getLiveCfg();
      const effectiveCfg = liveCfg ? Object.assign({}, bootCfg, liveCfg) : bootCfg;
      if (liveCfg && !isChannelOn(effectiveCfg)) {
        cleanupChannel(${cleanupOffArg});
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const resolvedLang = effectiveCfg.language || effectiveCfg.lang || 'auto';
      const syncOpts = Object.assign({}, effectiveCfg, {
        enabled: true,
        lang: resolvedLang,
        language: resolvedLang,
        motionLevel: effectiveCfg.motionLevel || 'ultra',
        performanceMode: effectiveCfg.performanceMode || 'balanced',
      });
      const existing = (typeof window !== 'undefined' && window.${globalKey}) || globalThis.${globalKey};
      if (
        existing &&
        !existing.getDebugState?.()?.destroyed &&
        existing.getStatus?.()?.status !== 'destroyed' &&
        existing.__prismCodeHash === targetHash
      ) {
        try { existing.sync?.(syncOpts); } catch { return { ok: false, status: 'reuse-sync-failed', codeHash: targetHash }; }
        return { ok: true, reused: true, codeHash: targetHash };
      }

      cleanupChannel(${cleanupRemountArg});
      ;${minRuntime};

      let mounted = (typeof window !== 'undefined' && window.${globalKey}) || globalThis.${globalKey};
      const factory = (typeof window !== 'undefined' && window.${factoryKey}) || globalThis.${factoryKey};
      if (!mounted && factory) {
        try {
          const rootWin = typeof window !== 'undefined' ? window : globalThis;
          const mountArg = Object.assign({}, syncOpts, { window: rootWin, document, root: rootWin, doc: document, win: rootWin, config: syncOpts, syncOpts });
          if (typeof factory === 'function') mounted = factory(mountArg);
          else if (typeof factory.${mountMethodName} === 'function') mounted = factory.${mountMethodName}(mountArg);
          else if (typeof factory.mount === 'function') mounted = factory.mount(mountArg);
          else if (typeof factory.create === 'function') mounted = factory.create(mountArg);
        } catch {
          mounted = null;
        }
      }
      if (!mounted || typeof mounted !== 'object') {
        cleanupChannel(${cleanupRemountArg});
        return { ok: false, status: 'mount-failed', codeHash: targetHash };
      }
      mounted.__prismCodeHash = targetHash;
      try { if (typeof window !== 'undefined') window.${globalKey} = mounted; } catch {}
      try { globalThis.${globalKey} = mounted; } catch {}
      try { mounted.sync?.(syncOpts); } catch {
        cleanupChannel(${cleanupRemountArg});
        return { ok: false, status: 'sync-failed', codeHash: targetHash };
      }
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };

    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      let cancelled = false;
      const cancelPending = () => {
        cancelled = true;
        try { document.removeEventListener?.('DOMContentLoaded', onReady); } catch {}
        try { if (typeof window !== 'undefined' && window.${pendingKey} === cancelPending) delete window.${pendingKey}; } catch {}
        try { if (globalThis.${pendingKey} === cancelPending) delete globalThis.${pendingKey}; } catch {}
      };
      const onReady = () => {
        if (cancelled) return;
        cancelPending();
        try { mountOrReuse(); } catch {}
      };
      try { ((typeof window !== 'undefined' && window.${pendingKey}) || globalThis.${pendingKey})?.(); } catch {}
      try { if (typeof window !== 'undefined') window.${pendingKey} = cancelPending; } catch {}
      try { globalThis.${pendingKey} = cancelPending; } catch {}
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: '${channelName}', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
})()`, codeHash);
}

function createCh23Ch24Builders({ rootDir = DEFAULT_ROOT_DIR, readConfig = null, bundleCache = null } = {}) {
  const resolveCfg = (rawConfig) => {
    if (rawConfig && typeof rawConfig === 'object') {
      return reconcileConfigAliases(rawConfig);
    }
    if (typeof readConfig === 'function') {
      return reconcileConfigAliases(readConfig());
    }
    return reconcileConfigAliases(DEFAULT_CONFIG);
  };

  function shouldEnablePromptEnhancerBound(config = null) {
    return shouldEnablePromptEnhancer(resolveCfg(config));
  }

  function shouldEnableContextGuardBound(config = null) {
    return shouldEnableContextGuard(resolveCfg(config));
  }

  function buildPromptEnhancerChannelBound(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts, CH23_CONFIG_KEYS);
    const cfg = resolveCfg(resolvedCfg);
    if (!shouldEnablePromptEnhancer(cfg)) return '';

    const { minRuntime, codeHash } = readCompiledChannelAssets({
      channelName: 'promptEnhancer',
      relFiles: CH23_FILES,
      baseRootDir: rootDir,
      bundleCache,
      opts: resolvedOpts,
    });
    if (!minRuntime || !codeHash) return '';

    const lang = cfg.language || cfg.lang || 'auto';
    const bootCfg = buildBootConfigSlice(cfg, 'promptEnhancer', {
      promptEnhancer: cfg.promptEnhancer,
      language: lang,
      lang,
      motionLevel: cfg.motionLevel || 'ultra',
      performanceMode: cfg.performanceMode || 'balanced',
      hiddenDockTabs: cfg.hiddenDockTabs || '',
      ...(cfg.features && typeof cfg.features === 'object' ? { features: cfg.features } : {}),
    });

    return wrapChannelRuntimeIife({
      channelName: 'promptEnhancer',
      globalKey: '__agPrismPromptEnhancer',
      factoryKey: '__agPrismPromptEnhancerFactory',
      pendingKey: '__agPrismPromptEnhancerPending',
      mountMethodName: 'mountPromptEnhancer',
      liveCheckExpr: `(c) => {
      if (!c || typeof c !== 'object') return false;
      if (c.promptEnhancer !== 'on' && c.promptEnhancer !== true) return false;
      if (c.features && c.features.ai === false) return false;
      const hidden = Array.isArray(c.hiddenDockTabs)
        ? c.hiddenDockTabs.map((t) => String(t || '').trim())
        : String(c.hiddenDockTabs || '').split(',').map((t) => t.trim());
      if (hidden.includes('ai')) return false;
      return true;
    }`,
      cleanupBody: PROMPT_ENHANCER_CLEANUP_SNIPPET,
      cleanupOffArg: 'true',
      cleanupRemountArg: 'false',
      bootCfgJson: serializeJsonForEval(bootCfg),
      codeHash,
      hashJson: serializeJsonForEval(codeHash),
      minRuntime,
    });
  }

  function buildContextGuardChannelBound(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts, CH24_CONFIG_KEYS);
    const cfg = resolveCfg(resolvedCfg);
    if (!shouldEnableContextGuard(cfg)) return '';

    const { minRuntime, codeHash } = readCompiledChannelAssets({
      channelName: 'contextGuard',
      relFiles: CH24_FILES,
      baseRootDir: rootDir,
      bundleCache,
      opts: resolvedOpts,
    });
    if (!minRuntime || !codeHash) return '';

    const lang = cfg.language || cfg.lang || 'auto';
    const bootCfg = buildBootConfigSlice(cfg, 'contextGuard', {
      contextGuard: cfg.contextGuard,
      compactThreshold: cfg.compactThreshold || '80',
      language: lang,
      lang,
      motionLevel: cfg.motionLevel || 'ultra',
      performanceMode: cfg.performanceMode || 'balanced',
    });

    return wrapChannelRuntimeIife({
      channelName: 'contextGuard',
      globalKey: '__agPrismContextGuard',
      factoryKey: '__agPrismContextGuardFactory',
      pendingKey: '__agPrismContextGuardPending',
      mountMethodName: 'createContextGuardController',
      liveCheckExpr: `(c) => Boolean(c && (c.contextGuard === 'on' || c.contextGuard === true))`,
      cleanupBody: CONTEXT_GUARD_CLEANUP_SNIPPET,
      cleanupOffArg: '',
      cleanupRemountArg: '',
      bootCfgJson: serializeJsonForEval(bootCfg),
      codeHash,
      hashJson: serializeJsonForEval(codeHash),
      minRuntime,
    });
  }

  return {
    shouldEnablePromptEnhancer: shouldEnablePromptEnhancerBound,
    buildPromptEnhancerChannel: buildPromptEnhancerChannelBound,
    shouldEnableContextGuard: shouldEnableContextGuardBound,
    buildContextGuardChannel: buildContextGuardChannelBound,
    PROMPT_ENHANCER_REMOVE_EXPRESSION,
    CONTEXT_GUARD_REMOVE_EXPRESSION,
  };
}

const defaultBuilders = createCh23Ch24Builders();

function buildPromptEnhancerChannel(config = null, opts = null) {
  return defaultBuilders.buildPromptEnhancerChannel(config, opts);
}

function buildContextGuardChannel(config = null, opts = null) {
  return defaultBuilders.buildContextGuardChannel(config, opts);
}

module.exports = {
  PROMPT_ENHANCER_REMOVE_EXPRESSION,
  buildPromptEnhancerChannel,
  CONTEXT_GUARD_REMOVE_EXPRESSION,
  buildContextGuardChannel,
  shouldEnablePromptEnhancer,
  shouldEnableContextGuard,
  createCh23Ch24Builders,
};
