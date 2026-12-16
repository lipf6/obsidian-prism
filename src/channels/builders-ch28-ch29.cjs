// Ch28 (sideStage 全屏舞台) & Ch29 (nativeSkin 原生区换肤) 独立通道编译器：关闭态严格 0 编译 / 0 注入 / 0 常驻内存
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

const SIDE_STAGE_CLEANUP_SNIPPET = `
      try { ((typeof window !== 'undefined' && window.__agPrismSideStagePending) || globalThis.__agPrismSideStagePending)?.(); } catch {}
      try { ((typeof window !== 'undefined' && window.__agPrismSideStage) || globalThis.__agPrismSideStage)?.destroy?.(); } catch {}
      try { document.getElementById?.('ag-prism-side-stage-css')?.remove?.(); } catch {}
      try { document.querySelectorAll?.('[data-ag-prism-side-stage-owned="1"],[data-ag-ss-dock-slot="1"],[data-ag-ss-hole-slot="1"],[data-ag-ss-pod="1"],[data-ag-ss-cap-overlay="1"],.ag-ss-main-tab,.ag-ss-native-tab,.ag-ss-icon-btn,.ag-ss-actions,.ag-ss-cap-layer')?.forEach?.((n) => n.remove?.()); } catch {}
      try {
        document.querySelectorAll?.('.agy-sheet,[data-ag-prism-main-tab],[data-ag-prism-browser-hole]')?.forEach?.((n) => {
          n.removeAttribute?.('data-ag-prism-main-tab');
          n.removeAttribute?.('data-ag-prism-browser-hole');
        });
      } catch {}
      try { document.documentElement?.removeAttribute?.('data-ag-prism-side-stage'); } catch {}
      for (const k of ['__agPrismSideStage', '__agPrismSideStageFactory', '__agPrismSideStagePending', '__agPrismSideStageI18n', '__agPrismSideStageStyles', '__agPrismSideStageCapture']) {
        try { if (typeof window !== 'undefined') delete window[k]; } catch {}
        try { delete globalThis[k]; } catch {}
      }`;

const NATIVE_SKIN_CLEANUP_SNIPPET = `
      try { ((typeof window !== 'undefined' && window.__agPrismNativeSkinPending) || globalThis.__agPrismNativeSkinPending)?.(); } catch {}
      try { ((typeof window !== 'undefined' && window.__agPrismNativeSkin) || globalThis.__agPrismNativeSkin)?.destroy?.(); } catch {}
      try { document.getElementById?.('ag-prism-native-skin-css')?.remove?.(); } catch {}
      try { document.getElementById?.('ag-prism-native-skin-style')?.remove?.(); } catch {}
      try { document.querySelectorAll?.('[data-ag-prism-native-skin-owned="1"]')?.forEach?.((n) => n.remove?.()); } catch {}
      try {
        const de = document.documentElement;
        if (de) for (const a of ['data-ag-prism-native-skin', 'data-ag-ns-palette', 'data-ag-ns-accent', 'data-ag-ns-corner']) de.removeAttribute?.(a);
      } catch {}
      for (const k of ['__agPrismNativeSkin', '__agPrismNativeSkinFactory', '__agPrismNativeSkinPending', '__agPrismNativeSkinStyles', '__agPrismNativeSkinCss']) {
        try { if (typeof window !== 'undefined') delete window[k]; } catch {}
        try { delete globalThis[k]; } catch {}
      }`;

const SIDE_STAGE_REMOVE_EXPRESSION = `(() => {${SIDE_STAGE_CLEANUP_SNIPPET}
  return { ok: true, status: 'off' };
})()`;

const NATIVE_SKIN_REMOVE_EXPRESSION = `(() => {${NATIVE_SKIN_CLEANUP_SNIPPET}
  return { ok: true, status: 'off' };
})()`;

const CHANNEL_DEFS = Object.freeze({
  sideStage: Object.freeze({
    id: 'sideStage',
    enableKey: 'sideStage',
    globalKey: '__agPrismSideStage',
    factoryKey: '__agPrismSideStageFactory',
    pendingKey: '__agPrismSideStagePending',
    files: Object.freeze([
      'src/runtime/host-ls-bridge.js',
      'src/runtime/annotation-basket.js',
      'vendor/side-stage/side-stage-i18n.js',
      'vendor/side-stage/side-stage-styles.js',
      'vendor/side-stage/side-stage-capture.js',
      'vendor/side-stage/side-stage-client.js',
    ]),
    configKeys: Object.freeze(['sideStage', 'sideStageMiniPod', 'language', 'lang', 'motionLevel', 'performanceMode']),
    cleanupSnippet: SIDE_STAGE_CLEANUP_SNIPPET,
    pickCfg: (cfg) => ({
      sideStage: cfg.sideStage === 'off' || cfg.sideStage === false ? 'off' : 'on',
      sideStageMiniPod: cfg.sideStageMiniPod === 'on' || cfg.sideStageMiniPod === true ? 'on' : 'off',
      language: cfg.language || cfg.lang || 'auto',
      lang: cfg.language || cfg.lang || 'auto',
      motionLevel: String(cfg.motionLevel || 'ultra'),
      performanceMode: String(cfg.performanceMode || 'balanced'),
    }),
  }),
  nativeSkin: Object.freeze({
    id: 'nativeSkin',
    enableKey: 'nativeSkin',
    globalKey: '__agPrismNativeSkin',
    factoryKey: '__agPrismNativeSkinFactory',
    pendingKey: '__agPrismNativeSkinPending',
    files: Object.freeze([
      'vendor/native-skin/native-skin-styles.js',
      'vendor/native-skin/native-skin-client.js',
    ]),
    configKeys: Object.freeze(['nativeSkin', 'palette', 'themeOverride', 'lightPreset', 'accentTone', 'cornerStyle']),
    cleanupSnippet: NATIVE_SKIN_CLEANUP_SNIPPET,
    pickCfg: (cfg) => ({
      nativeSkin: cfg.nativeSkin === 'off' || cfg.nativeSkin === false ? 'off' : 'on',
      palette: String(cfg.palette || 'obsidian'),
      themeOverride: String(cfg.themeOverride || 'auto'),
      lightPreset: String(cfg.lightPreset || 'crystal'),
      accentTone: String(cfg.accentTone || 'follow'),
      cornerStyle: String(cfg.cornerStyle || 'balanced'),
    }),
  }),
});

const wrapCache = new Map();

function shouldEnableKey(cfg, key) {
  if (!cfg || typeof cfg !== 'object') return true;
  return cfg[key] !== 'off' && cfg[key] !== false;
}

function unwrapConfigAndOpts(config, opts, keys) {
  let resolvedCfg = config;
  let resolvedOpts = opts;
  if (
    !resolvedOpts &&
    config &&
    typeof config === 'object' &&
    ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config || 'rootDir' in config || 'noCache' in config) &&
    !keys.some((k) => k in config)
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

function getMinifiedWrapper(def) {
  const hit = wrapCache.get(def.id);
  if (hit) return hit;
  const tpl = `(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const isChannelOn = (c) => !c || (c[${JSON.stringify(def.enableKey)}] !== 'off' && c[${JSON.stringify(def.enableKey)}] !== false);
    const cleanupChannel = () => {${def.cleanupSnippet}};
    const getLiveCfg = () => {
      try {
        const api = (typeof window !== 'undefined' && (window.__agPrism || window.__agClaudeStyle)) || globalThis.__agPrism || globalThis.__agClaudeStyle;
        const st = api?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch { return null; }
    };
    const bootCfg = __BC__;
    const targetHash = __TH__;
    const GKEY = ${JSON.stringify(def.globalKey)};
    const FKEY = ${JSON.stringify(def.factoryKey)};
    const PKEY = ${JSON.stringify(def.pendingKey)};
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
      const existing = (typeof window !== 'undefined' && window[GKEY]) || globalThis[GKEY];
      if (existing && !existing.getDebugState?.()?.destroyed && existing.getStatus?.()?.status !== 'destroyed' && existing.__prismCodeHash === targetHash) {
        try { existing.sync?.(syncOpts); } catch { return { ok: false, status: 'reuse-sync-failed', codeHash: targetHash }; }
        return { ok: true, reused: true, codeHash: targetHash };
      }
      cleanupChannel();
      __RAW_BODY__;
      let mounted = (typeof window !== 'undefined' && window[GKEY]) || globalThis[GKEY];
      const factory = (typeof window !== 'undefined' && window[FKEY]) || globalThis[FKEY];
      if (!mounted && typeof factory === 'function') {
        const rootWin = typeof window !== 'undefined' ? window : globalThis;
        mounted = factory(Object.assign({}, syncOpts, { window: rootWin, document, root: rootWin, doc: document, win: rootWin, config: syncOpts, syncOpts }));
      }
      if (!mounted || typeof mounted !== 'object') {
        cleanupChannel();
        return { ok: false, status: 'mount-failed', codeHash: targetHash };
      }
      mounted.__prismCodeHash = targetHash;
      try { if (typeof window !== 'undefined') window[GKEY] = mounted; } catch {}
      try { globalThis[GKEY] = mounted; } catch {}
      mounted.sync?.(syncOpts);
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };
    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      let cancelled = false;
      const cancelPending = () => {
        cancelled = true;
        try { document.removeEventListener?.('DOMContentLoaded', onReady); } catch {}
        try { if (typeof window !== 'undefined' && window[PKEY] === cancelPending) delete window[PKEY]; } catch {}
        try { if (globalThis[PKEY] === cancelPending) delete globalThis[PKEY]; } catch {}
      };
      const onReady = () => { if (cancelled) return; cancelPending(); try { mountOrReuse(); } catch {} };
      try { ((typeof window !== 'undefined' && window[PKEY]) || globalThis[PKEY])?.(); } catch {}
      try { if (typeof window !== 'undefined') window[PKEY] = cancelPending; } catch {}
      try { globalThis[PKEY] = cancelPending; } catch {}
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return __ERR_BND__(err);
  }
})()`;
  const min = minifySingleSource(tpl, { allowMemberProps: false })
    .replace(/__ERR_BND__\(([^)]+)\)/, (_, v) => `{ ok: false, status: 'error', channel: '${def.id}', error: String(${v} && ${v}.message || ${v}).slice(0, 300), stack: String(${v} && ${v}.stack || '').slice(0, 600) }`);
  wrapCache.set(def.id, min);
  return min;
}

function readCompiledDefAssets(def, { baseRootDir, bundleCache, opts }) {
  const effectiveRootDir = resolveEffectiveRootDir(baseRootDir, opts);
  const resolved = def.files.map((rel) => ({ rel, fullPath: path.join(effectiveRootDir, ...rel.split('/')) }));
  const mainEntry = resolved[resolved.length - 1];
  if (!fs.existsSync(mainEntry.fullPath)) {
    return { sig: '', minRuntime: '', codeHash: '' };
  }
  const existing = resolved.filter((e) => fs.existsSync(e.fullPath));
  const sig = resolved.map((e) => (fs.existsSync(e.fullPath) ? getFileSig(e.fullPath) : '0')).join('|');

  const compileFn = () => {
    const body = existing
      .map((e) => minifySingleSource(fs.readFileSync(e.fullPath, 'utf8'), { allowMemberProps: false }))
      .filter(Boolean)
      .join(';\n');
    const preliminary = getMinifiedWrapper(def).replace('__RAW_BODY__', () => body);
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
    const curMem = bundleCache.getChannelMemCache(def.id);
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: def.id,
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

  const cacheKey = `${def.id}:${effectiveRootDir}`;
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

function createCh28Ch29Builders({ rootDir = DEFAULT_ROOT_DIR, readConfig = null, bundleCache = null } = {}) {
  const resolveCfg = (rawConfig) => {
    if (rawConfig && typeof rawConfig === 'object') return reconcileConfigAliases(rawConfig);
    if (typeof readConfig === 'function') return reconcileConfigAliases(readConfig());
    return reconcileConfigAliases(DEFAULT_CONFIG);
  };

  const makeForDef = (def) => ({
    shouldEnable(config = null) {
      return shouldEnableKey(resolveCfg(config), def.enableKey);
    },
    build(config = null, opts = null) {
      const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts, def.configKeys);
      const cfg = resolveCfg(resolvedCfg);
      if (!shouldEnableKey(cfg, def.enableKey)) return '';
      const { minRuntime, codeHash } = readCompiledDefAssets(def, { baseRootDir: rootDir, bundleCache, opts: resolvedOpts });
      if (!minRuntime || !codeHash) return '';
      const bootCfgJson = serializeJsonForEval(def.pickCfg(cfg));
      const hashJson = serializeJsonForEval(codeHash);
      return tagChannelExpressionHash(
        minRuntime.replace('__BC__', () => bootCfgJson).replace('__TH__', () => hashJson),
        codeHash
      );
    },
    clearMemCache() {
      for (const k of STANDALONE_MEM_CACHE.keys()) {
        if (k.startsWith(`${def.id}:`)) STANDALONE_MEM_CACHE.delete(k);
      }
      try { bundleCache?.setChannelMemCache?.(def.id, null); } catch {}
    },
  });

  const ss = makeForDef(CHANNEL_DEFS.sideStage);
  const ns = makeForDef(CHANNEL_DEFS.nativeSkin);

  return {
    shouldEnableSideStage: ss.shouldEnable,
    buildSideStageChannel: ss.build,
    clearSideStageMemCache: ss.clearMemCache,
    SIDE_STAGE_REMOVE_EXPRESSION,
    shouldEnableNativeSkin: ns.shouldEnable,
    buildNativeSkinChannel: ns.build,
    clearNativeSkinMemCache: ns.clearMemCache,
    NATIVE_SKIN_REMOVE_EXPRESSION,
  };
}

const standalone = createCh28Ch29Builders();

module.exports = {
  createCh28Ch29Builders,
  shouldEnableSideStage: standalone.shouldEnableSideStage,
  buildSideStageChannel: standalone.buildSideStageChannel,
  clearSideStageMemCache: standalone.clearSideStageMemCache,
  SIDE_STAGE_REMOVE_EXPRESSION,
  shouldEnableNativeSkin: standalone.shouldEnableNativeSkin,
  buildNativeSkinChannel: standalone.buildNativeSkinChannel,
  clearNativeSkinMemCache: standalone.clearNativeSkinMemCache,
  NATIVE_SKIN_REMOVE_EXPRESSION,
};
