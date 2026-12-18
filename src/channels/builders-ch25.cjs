// Ch25（Composer Draft Persistence 输入框草稿跨重启保存）按需独立通道编译器
// 关闭态严格 0 编译 / 0 注入 / 0 常驻内存（返回 ''），支持工厂装配与独立直调双模式
'use strict';

const path = require('path');
const { serializeJsonForEval } = require('../utils/fs-safe.cjs');
const { DEFAULT_CONFIG, reconcileConfigAliases } = require('../config/schema.cjs');
const { readCompiledChannelAssets, unwrapConfigAndOpts, buildBootConfigSlice } = require('./channel-assets.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');

const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..', '..');
const STANDALONE_MEM_CACHE = new Map();
const MAX_STANDALONE_CACHE_ENTRIES = 32;

const CH25_FILES = Object.freeze([
  'vendor/composer-drafts/composer-drafts-dom.js',
  'vendor/composer-drafts/composer-drafts-client.js',
]);

const CH25_CONFIG_KEYS = Object.freeze([
  'composerDrafts',
  'language',
  'lang',
]);

const COMPOSER_DRAFTS_CLEANUP_SNIPPET = `
      const host = typeof window !== 'undefined' ? window : globalThis;
      try { (host.__agPrismComposerDraftsPending || globalThis.__agPrismComposerDraftsPending)?.(); } catch {}
      try { (host.__agPrismComposerDrafts || globalThis.__agPrismComposerDrafts)?.destroy?.(); } catch {}
      try { (host.__agPrismComposerDraftsBridge || globalThis.__agPrismComposerDraftsBridge)?.dispose?.(); } catch {}
      for (const suffix of ['', 'Factory', 'Dom', 'Bridge', 'Resolve', 'Pending']) {
        const key = '__agPrismComposerDrafts' + suffix;
        try { delete host[key]; } catch {}
        try { delete globalThis[key]; } catch {}
      }`;

const COMPOSER_DRAFTS_REMOVE_EXPRESSION = `(() => {${COMPOSER_DRAFTS_CLEANUP_SNIPPET}
  return { ok: true, status: 'off' };
})()`;

function shouldEnableComposerDrafts(cfg) {
  if (!cfg || typeof cfg !== 'object') return false;
  return cfg.composerDrafts === 'on' || cfg.composerDrafts === true;
}

const WRAPPED_TEMPLATE_CACHE = new Map();

function getMinifiedCh25Wrapper({ channelName, globalKey, factoryKey, pendingKey, liveCheckExpr, cleanupBody }) {
  const cacheKey = `${channelName}\0${globalKey}\0${factoryKey}\0${pendingKey}\0${liveCheckExpr}\0${cleanupBody}`;
  const cached = WRAPPED_TEMPLATE_CACHE.get(cacheKey);
  if (cached) return cached;
  const wrapperTemplate = `(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const rootWin = typeof window !== 'undefined' ? window : globalThis;
    const isChannelOn = ${liveCheckExpr};
    const cleanupChannel = () => {${cleanupBody}};
    const getLiveCfg = () => {
      try {
        const api = rootWin.__agPrism || rootWin.__agClaudeStyle || globalThis.__agPrism || globalThis.__agClaudeStyle;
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
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const resolvedLang = effectiveCfg.language || effectiveCfg.lang || 'auto';
      const syncOpts = Object.assign({}, effectiveCfg, { enabled: true, lang: resolvedLang, language: resolvedLang });
      const existing = rootWin.${globalKey} || globalThis.${globalKey};
      if (existing && !existing.getDebugState?.()?.destroyed && existing.getStatus?.()?.status !== 'destroyed' && existing.__prismCodeHash === targetHash) {
        try { existing.sync?.(syncOpts); } catch { return { ok: false, status: 'reuse-sync-failed', codeHash: targetHash }; }
        try { existing.retryPendingLoad?.(); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }
      cleanupChannel();
      __RAW_BODY__;
      let mounted = rootWin.${globalKey} || globalThis.${globalKey};
      const factory = rootWin.${factoryKey} || globalThis.${factoryKey};
      if (!mounted && typeof factory === 'function') {
        try {
          mounted = factory({ window: rootWin, document, config: syncOpts });
        } catch {
          mounted = null;
        }
      }
      if (!mounted || typeof mounted !== 'object') {
        cleanupChannel();
        return { ok: false, status: 'mount-failed', codeHash: targetHash };
      }
      mounted.__prismCodeHash = targetHash;
      try { rootWin.${globalKey} = mounted; } catch {}
      try { globalThis.${globalKey} = mounted; } catch {}
      try { mounted.sync?.(syncOpts); } catch {
        cleanupChannel();
        return { ok: false, status: 'sync-failed', codeHash: targetHash };
      }
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };
    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      let cancelled = false;
      const cancelPending = () => {
        cancelled = true;
        try { document.removeEventListener?.('DOMContentLoaded', onReady); } catch {}
        try { if (rootWin.${pendingKey} === cancelPending) delete rootWin.${pendingKey}; } catch {}
        try { if (globalThis.${pendingKey} === cancelPending) delete globalThis.${pendingKey}; } catch {}
      };
      const onReady = () => {
        if (cancelled) return;
        cancelPending();
        try { mountOrReuse(); } catch {}
      };
      try { (rootWin.${pendingKey} || globalThis.${pendingKey})?.(); } catch {}
      try { rootWin.${pendingKey} = cancelPending; } catch {}
      try { globalThis.${pendingKey} = cancelPending; } catch {}
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return __ERR_BND__(err);
  }
})()`;
  const minWrap = minifySingleSource(wrapperTemplate, { allowMemberProps: false })
    .replace(/__ERR_BND__\(([^)]+)\)/, (_, errVar) => `{ ok: false, status: 'error', channel: '${channelName}', error: String(${errVar} && ${errVar}.message || ${errVar}).slice(0, 300), stack: String(${errVar} && ${errVar}.stack || '').slice(0, 600) }`);
  WRAPPED_TEMPLATE_CACHE.set(cacheKey, minWrap);
  return minWrap;
}

function wrapChannelRuntimeIife({
  channelName,
  globalKey,
  factoryKey,
  pendingKey,
  liveCheckExpr,
  cleanupBody,
  bootCfgJson,
  codeHash,
  hashJson,
  minRuntime,
}) {
  const minWrap = getMinifiedCh25Wrapper({
    channelName,
    globalKey,
    factoryKey,
    pendingKey,
    liveCheckExpr,
    cleanupBody,
  });
  const slots = { __BC__: bootCfgJson, __TH__: hashJson, __RAW_BODY__: minRuntime };
  return tagChannelExpressionHash(
    minWrap.replace(/__BC__|__TH__|__RAW_BODY__/g, (tok) => slots[tok]),
    codeHash
  );
}

function createComposerDraftsBuilders({ rootDir = DEFAULT_ROOT_DIR, readConfig = null, bundleCache = null } = {}) {
  const resolveCfg = (rawConfig) => {
    if (rawConfig && typeof rawConfig === 'object') {
      return reconcileConfigAliases(rawConfig);
    }
    if (typeof readConfig === 'function') {
      return reconcileConfigAliases(readConfig());
    }
    return reconcileConfigAliases(DEFAULT_CONFIG);
  };

  function shouldEnableComposerDraftsBound(config = null) {
    return shouldEnableComposerDrafts(resolveCfg(config));
  }

  function buildComposerDraftsChannelBound(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts, CH25_CONFIG_KEYS);
    const cfg = resolveCfg(resolvedCfg);
    if (!shouldEnableComposerDrafts(cfg)) return '';

    const { minRuntime, codeHash } = readCompiledChannelAssets({
      standalone: STANDALONE_MEM_CACHE, limit: MAX_STANDALONE_CACHE_ENTRIES,
      channelName: 'composerDrafts',
      relFiles: CH25_FILES,
      baseRootDir: rootDir,
      bundleCache,
      opts: resolvedOpts,
    });
    if (!minRuntime || !codeHash) return '';

    const lang = cfg.language || cfg.lang || 'auto';
    const bootCfg = buildBootConfigSlice(cfg, 'composerDrafts', {
      composerDrafts: cfg.composerDrafts,
      language: lang,
      lang,
    });

    return wrapChannelRuntimeIife({
      channelName: 'composerDrafts',
      globalKey: '__agPrismComposerDrafts',
      factoryKey: '__agPrismComposerDraftsFactory',
      pendingKey: '__agPrismComposerDraftsPending',
      liveCheckExpr: `(c) => Boolean(c && (c.composerDrafts === 'on' || c.composerDrafts === true))`,
      cleanupBody: COMPOSER_DRAFTS_CLEANUP_SNIPPET,
      bootCfgJson: serializeJsonForEval(bootCfg),
      codeHash,
      hashJson: serializeJsonForEval(codeHash),
      minRuntime,
    });
  }

  function clearComposerDraftsMemCacheBound() {
    STANDALONE_MEM_CACHE.clear();
    try { bundleCache?.setChannelMemCache?.('composerDrafts', null); } catch {}
  }

  return {
    shouldEnableComposerDrafts: shouldEnableComposerDraftsBound,
    buildComposerDraftsChannel: buildComposerDraftsChannelBound,
    clearComposerDraftsMemCache: clearComposerDraftsMemCacheBound,
    COMPOSER_DRAFTS_REMOVE_EXPRESSION,
  };
}

const defaultBuilders = createComposerDraftsBuilders();

function buildComposerDraftsChannel(config = null, opts = null) {
  return defaultBuilders.buildComposerDraftsChannel(config, opts);
}

function clearComposerDraftsMemCache() {
  return defaultBuilders.clearComposerDraftsMemCache();
}

module.exports = {
  COMPOSER_DRAFTS_REMOVE_EXPRESSION,
  buildComposerDraftsChannel,
  clearComposerDraftsMemCache,
  shouldEnableComposerDrafts,
  createComposerDraftsBuilders,
};
