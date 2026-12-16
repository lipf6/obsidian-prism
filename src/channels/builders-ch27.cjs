// Ch27 (codexFlow 会话聚合流 + 原地内联画廊) 独立通道编译器：关闭态严格 0 编译 / 0 注入 / 0 常驻内存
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
const MAX_STANDALONE_CACHE_ENTRIES = 16;

const CH27_FILES = Object.freeze([
  'src/runtime/host-ls-bridge.js',
  'vendor/codex-flow/codex-flow-i18n.js',
  'vendor/codex-flow/codex-flow-styles.js',
  'vendor/codex-flow/codex-flow-gallery.js',
  'vendor/codex-flow/codex-flow-inline.js',
  'vendor/codex-flow/codex-flow-antifrustration.js',
  'vendor/codex-flow/codex-flow-customizations-nav.js',
  'vendor/codex-flow/codex-flow-client.js',
]);

const CH27_CONFIG_KEYS = Object.freeze([
  'codexFlow',
  'language',
  'lang',
  'motionLevel',
  'performanceMode',
]);

const CODEX_FLOW_CLEANUP_SNIPPET = `
      try { ((typeof window !== 'undefined' && window.__agPrismCodexFlowPending) || globalThis.__agPrismCodexFlowPending)?.(); } catch {}
      try { ((typeof window !== 'undefined' && window.__agPrismCodexFlow) || globalThis.__agPrismCodexFlow)?.destroy?.(); } catch {}
      for (const id of ['ag-prism-codex-flow-css', 'ag-prism-antifrustration-css', 'ag-prism-cust-nav-css']) {
        try { document.getElementById?.(id)?.remove?.(); } catch {}
      }
      try {
        document.querySelectorAll?.('[data-ag-af-fold-bound],[data-ag-af-expanded]')?.forEach?.((n) => {
          n.classList?.remove('ag-af-perm-folded', 'ag-af-perm-item-hidden');
          n.removeAttribute?.('data-ag-af-fold-bound');
          n.removeAttribute?.('data-ag-af-expanded');
        });
      } catch {}
      try { document.querySelectorAll?.('.ag-af-perm-item-hidden')?.forEach?.((n) => n.classList?.remove('ag-af-perm-item-hidden')); } catch {}
      try {
        document.querySelectorAll?.('[data-ag-cf-mini]')?.forEach?.((n) => {
          n.removeAttribute?.('data-ag-cf-mini');
          try { n.style?.removeProperty?.('--ag-cf-mini-thumb'); } catch {}
        });
      } catch {}
      try {
        document.querySelectorAll?.('[data-ag-prism-codex-flow-owned="1"],[data-ag-cf-inline="1"],.ag-cf-hover-pop,.ag-cf-group-bar,.ag-af-new-out-pill,.ag-af-new-out-dot,.ag-af-recall-btn,.ag-af-perm-toggle,.ag-af-side-bar,.ag-af-outline-pop,.ag-af-subagent-badge,.ag-cf-cust-back')?.forEach?.((n) => n.remove?.());
      } catch {}
      try {
        document.documentElement?.removeAttribute?.('data-ag-prism-codex-flow');
        document.documentElement?.removeAttribute?.('data-ag-cs-codex-flow');
      } catch {}
      for (const k of [
        '__agPrismCodexFlow',
        '__agPrismCodexFlowFactory',
        '__agPrismCodexFlowPending',
        '__agPrismCodexFlowI18n',
        '__agPrismCodexFlowStyles',
        '__agPrismCodexFlowGallery',
        '__agPrismCodexFlowInline',
        '__agPrismCodexFlowAntiFrustration',
        '__agPrismCodexFlowCustNav',
        '__agPrismCodexMediaResolve',
      ]) {
        try { if (typeof window !== 'undefined') delete window[k]; } catch {}
        try { delete globalThis[k]; } catch {}
      }`;

const CODEX_FLOW_REMOVE_EXPRESSION = `(() => {${CODEX_FLOW_CLEANUP_SNIPPET}
  try { ((typeof window !== 'undefined' && window.__agPrismContextMenu) || globalThis.__agPrismContextMenu)?.sync?.({ turnBarEnabled: false }); } catch {}
  return { ok: true, status: 'off' };
})()`;

function shouldEnableCodexFlow(cfg) {
  if (!cfg || typeof cfg !== 'object') return true;
  return cfg.codexFlow !== 'off' && cfg.codexFlow !== false;
}

function unwrapConfigAndOpts(config, opts) {
  let resolvedCfg = config;
  let resolvedOpts = opts;
  if (
    !resolvedOpts &&
    config &&
    typeof config === 'object' &&
    ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config || 'rootDir' in config || 'noCache' in config) &&
    !CH27_CONFIG_KEYS.some((k) => k in config)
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
    const oldest = STANDALONE_MEM_CACHE.keys().next().value;
    if (oldest !== undefined) STANDALONE_MEM_CACHE.delete(oldest);
  }
}

let cachedMinWrap = '';
function getMinifiedCh27Wrapper() {
  if (cachedMinWrap) return cachedMinWrap;
  const wrapperTemplate = `(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const isChannelOn = (c) => !c || (c.codexFlow !== 'off' && c.codexFlow !== false);
    const cleanupChannel = () => {${CODEX_FLOW_CLEANUP_SNIPPET}};
    const getLiveCfg = () => {
      try {
        const api = (typeof window !== 'undefined' && (window.__agPrism || window.__agClaudeStyle)) || globalThis.__agPrism || globalThis.__agClaudeStyle;
        const st = api?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch {
        return null;
      }
    };
    const bootCfg = __BC__;
    const targetHash = __TH__;
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const liveCfg = getLiveCfg();
      const effectiveCfg = liveCfg ? Object.assign({}, bootCfg, liveCfg) : bootCfg;
      if (liveCfg && !isChannelOn(effectiveCfg)) {
        cleanupChannel();
        try { ((typeof window !== 'undefined' && window.__agPrismContextMenu) || globalThis.__agPrismContextMenu)?.sync?.({ turnBarEnabled: false }); } catch {}
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const resolvedLang = effectiveCfg.language || effectiveCfg.lang || 'auto';
      const syncOpts = Object.assign({}, effectiveCfg, { enabled: true, lang: resolvedLang, language: resolvedLang });
      const existing = (typeof window !== 'undefined' && window.__agPrismCodexFlow) || globalThis.__agPrismCodexFlow;
      if (existing && !existing.getDebugState?.()?.destroyed && existing.getStatus?.()?.status !== 'destroyed' && existing.__prismCodeHash === targetHash) {
        try { existing.sync?.(syncOpts); } catch { return { ok: false, status: 'reuse-sync-failed', codeHash: targetHash }; }
        try { ((typeof window !== 'undefined' && window.__agPrismContextMenu) || globalThis.__agPrismContextMenu)?.sync?.({ turnBarEnabled: true }); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }
      cleanupChannel();
      __RAW_BODY__;
      let mounted = (typeof window !== 'undefined' && window.__agPrismCodexFlow) || globalThis.__agPrismCodexFlow;
      const factory = (typeof window !== 'undefined' && window.__agPrismCodexFlowFactory) || globalThis.__agPrismCodexFlowFactory;
      if (!mounted && typeof factory === 'function') {
        const rootWin = typeof window !== 'undefined' ? window : globalThis;
        mounted = factory(Object.assign({}, syncOpts, { window: rootWin, document, root: rootWin, doc: document, win: rootWin, config: syncOpts, syncOpts }));
      }
      if (!mounted || typeof mounted !== 'object') {
        cleanupChannel();
        return { ok: false, status: 'mount-failed', codeHash: targetHash };
      }
      mounted.__prismCodeHash = targetHash;
      try { if (typeof window !== 'undefined') window.__agPrismCodexFlow = mounted; } catch {}
      try { globalThis.__agPrismCodexFlow = mounted; } catch {}
      mounted.sync?.(syncOpts);
      try { ((typeof window !== 'undefined' && window.__agPrismContextMenu) || globalThis.__agPrismContextMenu)?.sync?.({ turnBarEnabled: true }); } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };
    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      let cancelled = false;
      const cancelPending = () => {
        cancelled = true;
        try { document.removeEventListener?.('DOMContentLoaded', onReady); } catch {}
        try { if (typeof window !== 'undefined' && window.__agPrismCodexFlowPending === cancelPending) delete window.__agPrismCodexFlowPending; } catch {}
        try { if (globalThis.__agPrismCodexFlowPending === cancelPending) delete globalThis.__agPrismCodexFlowPending; } catch {}
      };
      const onReady = () => {
        if (cancelled) return;
        cancelPending();
        try { mountOrReuse(); } catch {}
      };
      try { ((typeof window !== 'undefined' && window.__agPrismCodexFlowPending) || globalThis.__agPrismCodexFlowPending)?.(); } catch {}
      try { if (typeof window !== 'undefined') window.__agPrismCodexFlowPending = cancelPending; } catch {}
      try { globalThis.__agPrismCodexFlowPending = cancelPending; } catch {}
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return __ERR_BND__(err);
  }
})()`;
  cachedMinWrap = minifySingleSource(wrapperTemplate, { allowMemberProps: false })
    .replace(/__ERR_BND__\(([^)]+)\)/, (_, errVar) => `{ ok: false, status: 'error', channel: 'codexFlow', error: String(${errVar} && ${errVar}.message || ${errVar}).slice(0, 300), stack: String(${errVar} && ${errVar}.stack || '').slice(0, 600) }`);
  return cachedMinWrap;
}

function readCompiledCh27Assets({ baseRootDir, bundleCache, opts }) {
  const effectiveRootDir = resolveEffectiveRootDir(baseRootDir, opts);
  const resolved = CH27_FILES.map((rel) => ({ rel, fullPath: path.join(effectiveRootDir, ...rel.split('/')) }));
  const mainEntry = resolved[resolved.length - 1];
  if (!fs.existsSync(mainEntry.fullPath)) {
    return { sig: '', minRuntime: '', codeHash: '' };
  }
  const existing = resolved.filter((e) => fs.existsSync(e.fullPath));
  const sig = resolved.map((e) => (fs.existsSync(e.fullPath) ? getFileSig(e.fullPath) : '0')).join('|');

  const compileFn = () => {
    const rawBody = existing
      .map((e) => fs.readFileSync(e.fullPath, 'utf8'))
      .filter(Boolean)
      .join(';\n');
    const body = rawBody ? minifySingleSource(rawBody, { allowMemberProps: false }) : '';
    const minWrap = getMinifiedCh27Wrapper();
    const preliminary = minWrap.replace('__RAW_BODY__', () => body);
    return { minRuntime: preliminary, codeHash: computeHash(preliminary) };
  };

  const normalizedBaseRoot = path.resolve(baseRootDir || DEFAULT_ROOT_DIR);
  const useBundleCache =
    bundleCache &&
    typeof bundleCache.getChannelMemCache === 'function' &&
    typeof bundleCache.resolveChannelAssetsWithDiskCache === 'function' &&
    effectiveRootDir === normalizedBaseRoot;

  if (useBundleCache) {
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('codexFlow');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'codexFlow',
      sig,
      fileEntries: existing,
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

  const cacheKey = `codexFlow:${effectiveRootDir}`;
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

function createCh27Builders({ rootDir = DEFAULT_ROOT_DIR, readConfig = null, bundleCache = null } = {}) {
  const resolveCfg = (rawConfig) => {
    if (rawConfig && typeof rawConfig === 'object') return reconcileConfigAliases(rawConfig);
    if (typeof readConfig === 'function') return reconcileConfigAliases(readConfig());
    return reconcileConfigAliases(DEFAULT_CONFIG);
  };

  function shouldEnableCodexFlowBound(config = null) {
    return shouldEnableCodexFlow(resolveCfg(config));
  }

  function buildCodexFlowChannelBound(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts);
    const cfg = resolveCfg(resolvedCfg);
    if (!shouldEnableCodexFlow(cfg)) return '';

    const { minRuntime, codeHash } = readCompiledCh27Assets({
      baseRootDir: rootDir,
      bundleCache,
      opts: resolvedOpts,
    });
    if (!minRuntime || !codeHash) return '';

    const lang = cfg.language || cfg.lang || 'auto';
    const bootCfgJson = serializeJsonForEval({
      codexFlow: cfg.codexFlow === 'off' || cfg.codexFlow === false ? 'off' : 'on',
      language: lang,
      lang,
      motionLevel: String(cfg.motionLevel || 'ultra'),
      performanceMode: String(cfg.performanceMode || 'balanced'),
    });
    const hashJson = serializeJsonForEval(codeHash);

    return tagChannelExpressionHash(
      minRuntime
        .replace('__BC__', () => bootCfgJson)
        .replace('__TH__', () => hashJson),
      codeHash
    );
  }

  function clearCodexFlowMemCacheBound() {
    STANDALONE_MEM_CACHE.clear();
    try { bundleCache?.setChannelMemCache?.('codexFlow', null); } catch {}
  }

  return {
    shouldEnableCodexFlow: shouldEnableCodexFlowBound,
    buildCodexFlowChannel: buildCodexFlowChannelBound,
    clearCodexFlowMemCache: clearCodexFlowMemCacheBound,
    CODEX_FLOW_REMOVE_EXPRESSION,
  };
}

const standalone = createCh27Builders();

module.exports = {
  createCh27Builders,
  shouldEnableCodexFlow: standalone.shouldEnableCodexFlow,
  buildCodexFlowChannel: standalone.buildCodexFlowChannel,
  clearCodexFlowMemCache: standalone.clearCodexFlowMemCache,
  CODEX_FLOW_REMOVE_EXPRESSION,
};
