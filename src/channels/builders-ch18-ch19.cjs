// Channel 18 (sidePanelVtabs) & Channel 19 (customAssets) on-demand builders (L1 CJS)
'use strict';

const fs = require('fs');
const path = require('path');
const { getFileSig, computeHash, serializeJsonForEval } = require('../utils/fs-safe.cjs');
const {
  CUSTOM_CSS_FILENAME, MAX_CUSTOM_CSS_BYTES, MEM_CACHE_MAX_ENTRIES, DEFAULT_CUSTOM_CSS_TEMPLATE,
  resolveCustomCssPath, sanitizeCustomCssContent, readCustomCssSafe, createDefaultCustomCssTemplate, readCustomCssMetadata,
} = require('../utils/custom-css-io.cjs');
const { reconcileConfigAliases, DEFAULT_CONFIG } = require('../config/schema.cjs');
const { resolveBundleCachePathOption, CHANNEL_CACHE_NAMES } = require('../compiler/cache-validate.cjs');
const { minifyCss, serializeJsValue } = require('../compiler/css-pack.cjs');
const { minifyJs, minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');
const { HOST_INTERACTION_SELECTORS: DEFAULT_HOST_INTERACTION_SELECTORS } = require('../compat/host-selectors.cjs');

const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..', '..');
const SIDE_PANEL_VTABS_JS_FILES = Object.freeze([
  'vtabs-constants.js',
  'vtabs-dom.js',
  'vtabs-dom-actions.js',
  'vtabs-fiber.js',
  'vtabs-sash.js',
  'vtabs-collapsed-ux.js',
  'vtabs-motion.js',
  'vtabs-controller.js',
]);
const SIDE_PANEL_VTABS_CSS_FILES = Object.freeze([
  'vtabs-layout.css',
  'vtabs-layout-cluster.css',
  'vtabs-theme.css',
  'vtabs-theme-light.css',
]);
const CH18_HOST_SELECTOR_KEYS = Object.freeze([
  'agyShell', 'agyInsetShell', 'agySheet', 'sidePanelBody', 'sidePanelStrip', 'auxPaneSplit',
  'conversationView', 'sidebarSplit', 'splitSized', 'browserHoleContainer', 'sidePanelTopClusterButtons',
  'sidePanelMobileLayout', 'auxDrawerPopup', 'auxDrawerBackdrop',
  'sidePanelNativeTabs', 'sidePanelTabTrigger', 'auxTabHoverActions', 'pinnedDockHost',
  'sideQuestionPanel', 'sideQuestionConversation', 'statusLoadingSpinner', 'inputCancelButton',
  'tilingFocusedCascade',
]);
const CUSTOM_ASSETS_FILES = Object.freeze([
  'vendor/custom-assets/custom-assets-i18n.js', 'vendor/custom-assets/terminal-font-sync.js', 'vendor/custom-assets/custom-assets-client.js',
]);

const SIDE_PANEL_VTABS_ATTRS = Object.freeze([
  'data-ag-vtabs-host', 'data-ag-vtabs-body', 'data-ag-vtabs-body-slot', 'data-ag-vtabs-strip',
  'data-ag-vtabs-strip-slot', 'data-ag-vtabs-strip-wrap', 'data-ag-vtabs-list', 'data-ag-vtabs-wrap',
  'data-ag-vtabs-actions', 'data-ag-vtabs-tab', 'data-ag-vtabs-close', 'data-ag-vtabs-close-wrap',
  'data-ag-vtabs-close-ready', 'data-ag-vtabs-action', 'data-ag-vtabs-pinned', 'data-ag-vtabs-label',
  'data-ag-vtabs-meta', 'data-ag-vtabs-icon', 'data-ag-vtabs-no-icon', 'data-ag-vtabs-title',
  'data-ag-vtabs-flat', 'data-ag-vtabs-collapsed', 'data-ag-vtabs-auto-collapsed', 'data-ag-vtabs-hover-expanded',
  'data-ag-vtabs-dock-yield', 'data-ag-vtabs-hole', 'data-ag-vtabs-dragging', 'data-ag-vtabs-cat',
  'data-ag-vtabs-tone', 'data-ag-vtabs-ord', 'data-ag-vtabs-active', 'data-ag-vtabs-gliding',
  'data-ag-vtabs-caustic', 'data-ag-vtabs-ready', 'data-ag-vtabs-top-inset', 'data-ag-vtabs-top-cluster',
  'data-ag-vtabs-top-cluster-row', 'data-ag-vtabs-owned', 'data-ag-vtabs-role', 'data-ag-vtabs-dup-ord',
  'data-ag-vtabs-native-icon-hidden', 'data-ag-vtabs-running', 'data-ag-vtabs-ctx-open',
]);
const SIDE_PANEL_VTABS_OWNED_SEL = '.ag-cs-vtabs-head, .ag-cs-vtabs-toggle, .ag-cs-vtabs-sash, .ag-cs-vtabs-glide-bar, .ag-cs-vtabs-ord, .ag-cs-vtabs-sem-icon, .ag-cs-vtabs-dup-badge, .ag-cs-vtabs-ctx-menu';


const SIDE_PANEL_VTABS_CLEANUP_BODY = `
  try { (window.__agPrismSidePanelVtabsPending || globalThis.__agPrismSidePanelVtabsPending)?.(); } catch {}
  try { (window.__agPrismSidePanelVtabs || globalThis.__agPrismSidePanelVtabs)?.destroy?.(); } catch {}
  try { document.getElementById?.('ag-prism-side-panel-vtabs-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.(${serializeJsonForEval(`${SIDE_PANEL_VTABS_OWNED_SEL}, [data-ag-vtabs-owned="1"]`)})?.forEach?.((n) => n.remove?.()); } catch {}
  try { document.querySelectorAll?.('[data-ag-vtabs-title="1"]')?.forEach?.((el) => { el.removeAttribute?.('title'); el.removeAttribute?.('data-ag-vtabs-title'); }); } catch {}
  try {
    const attrs = ${serializeJsonForEval(SIDE_PANEL_VTABS_ATTRS)};
    document.querySelectorAll?.(attrs.map((a) => '[' + a + ']').join(', '))?.forEach?.((el) => { const ns = el.getAttributeNames?.(); if (Array.isArray(ns)) { for (let i = 0; i < ns.length; i++) if (ns[i].startsWith('data-ag-vtabs-')) el.removeAttribute?.(ns[i]); } else { attrs.forEach((a) => el.removeAttribute?.(a)); } el.style?.removeProperty?.('--ag-vtabs-w'); el.style?.removeProperty?.('--ag-vtabs-hover-w'); el.style?.removeProperty?.('--ag-vtabs-top-inset'); }); } catch {}
  try { const de = document.documentElement; de?.style?.removeProperty?.('--ag-vtabs-w'); de?.style?.removeProperty?.('--ag-vtabs-hover-w'); de?.style?.removeProperty?.('--ag-vtabs-top-inset'); de?.removeAttribute?.('data-ag-cs-side-panel-vertical-tabs'); } catch {}
  for (const k of ['__agPrismSidePanelVtabs', '__agPrismSidePanelVtabsCss', '__agPrismSidePanelVtabsPending']) { try { delete window[k]; } catch {} try { delete globalThis[k]; } catch {} }
`.trim();

const SIDE_PANEL_VTABS_REMOVE_EXPRESSION = `(() => {\n  ${SIDE_PANEL_VTABS_CLEANUP_BODY}\n  return { ok: true, status: 'off' };\n})()`;

const CUSTOM_ASSETS_CLEANUP_BODY = `
  try { (window.__agPrismCustomAssetsPending || globalThis.__agPrismCustomAssetsPending)?.(); } catch {}
  try { (window.__agPrismCustomAssets || globalThis.__agPrismCustomAssets)?.destroy?.(document); } catch {}
  try { (window.__agPrismTerminalFontSync || globalThis.__agPrismTerminalFontSync)?.dispose?.(document); } catch {}
  try { document.getElementById?.('ag-prism-ui-font-style')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-custom-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-user-custom-css')?.remove?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-cs-ui-font'); document.documentElement?.removeAttribute?.('data-ag-cs-terminal-font'); document.documentElement?.removeAttribute?.('data-ag-prism-custom-css'); } catch {}
  for (const k of ['__agPrismCustomAssets', '__agPrismCustomAssetsI18n', '__agPrismTerminalFontSync', '__agPrismCustomAssetsPending']) { try { delete window[k]; } catch {} try { delete globalThis[k]; } catch {} }
`.trim();

const CUSTOM_ASSETS_REMOVE_EXPRESSION = `(() => {\n  ${CUSTOM_ASSETS_CLEANUP_BODY}\n  return { ok: true, status: 'off' };\n})()`;

function setBoundedMap(map, key, value) {
  if (map.size >= MEM_CACHE_MAX_ENTRIES && !map.has(key)) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

// 编译期精简单文件模块包裹：运行期只走 __vtabsInit 分支，node 单测用的 module.exports / require 引导可省。
// vendor 源文件保持原样（node 单测 require 契约不受影响）；任何一处不匹配即原样返回，绝不破坏语法。
// 保留每份文件自己的 IIFE 作用域（局部标识符继续由 minifyJs 安全混淆），只把尾部引导收口为 __vtabsInit(<入口名>)，
// 并把 8 份重复的尾部实参统一成 G（runtime 传入的 globalThis 别名），消除 8 份相同的三元表达式字面量。
// 入口名用捕获组原样保留：controller 的入口是 initController，其余 7 份是 init。
const VTABS_MODULE_BOOT_RES = [
  /if \(typeof __vtabsInit === 'function'\) \{\s*\n\s*__vtabsInit\((\w+)\);\s*\n\s*\} else if \(typeof module === 'object' && module && module\.exports\) \{[\s\S]*?\n\s*\}\s*\n/,
  /if \(typeof __vtabsInit === 'function'\) __vtabsInit\((\w+)\);\s*\n\s*else if \(typeof module === 'object' && module && module\.exports\) module\.exports = \w+;\s*\n/,
];
const VTABS_MODULE_TAIL_RE = /\}\)\(typeof globalThis !== 'undefined' \? globalThis : typeof window !== 'undefined' \? window : this\);\s*$/;
function stripVtabsModuleWrapper(src) {
  if (typeof src !== 'string') return src;
  const bootRe = VTABS_MODULE_BOOT_RES.find((re) => re.test(src));
  if (!bootRe || !VTABS_MODULE_TAIL_RE.test(src)) return src;
  return src.replace(bootRe, '\n  __vtabsInit($1);\n').replace(VTABS_MODULE_TAIL_RE, '})(G);');
}

const OPT_KEYS = ['cachePath', 'noDiskCache', 'noCache', 'deferCacheWrite', 'rootDir', 'customCssRootDir'];
const CH19_CFG_KEYS = ['customCss', 'uiFont', 'uiFontCustom', 'terminalFont', 'terminalFontCustom', 'chatFont', 'chatFontCustom', 'codeFont', 'codeFontCustom', 'language', 'lang'];

function unwrapArgs(config, opts, cfgKeys) {
  if (!opts && config && typeof config === 'object' && OPT_KEYS.some((k) => k in config) && !cfgKeys.some((k) => k in config)) {
    return { resolvedCfg: null, resolvedOpts: config };
  }
  return { resolvedCfg: config, resolvedOpts: opts };
}

function createCh18Ch19ChannelBuilders({ rootDir = DEFAULT_ROOT_DIR, readConfig = () => ({ ...DEFAULT_CONFIG }), bundleCache = null } = {}) {
  const resolvedRootDir = path.resolve(String(rootDir || DEFAULT_ROOT_DIR));
  const vtabsMemCache = new Map();
  // The final wrapper is config-independent. Retain only the last compiled expression.
  let lastVtabsExpression;
  const customAssetsMemCache = new Map();

  function resolveCfg(config) {
    if (config && typeof config === 'object') return reconcileConfigAliases(config);
    return typeof readConfig === 'function' ? reconcileConfigAliases(readConfig()) : { ...DEFAULT_CONFIG };
  }

  function resolveEffectiveRoot(opts) {
    return opts && typeof opts.rootDir === 'string' && opts.rootDir.trim() ? path.resolve(opts.rootDir) : resolvedRootDir;
  }

  function resolveCompiledWithCache({ channelName, effectiveRoot, sig, fileEntries, extraTag, opts, memMap, compileFn }) {
    const noCache = Boolean(opts && opts.noCache);
    const canUseBundleCache = !noCache && Boolean(channelName) && CHANNEL_CACHE_NAMES.includes(channelName)
      && Boolean(bundleCache && typeof bundleCache.resolveChannelAssetsWithDiskCache === 'function')
      && effectiveRoot === resolvedRootDir;

    if (canUseBundleCache) {
      const cachePath = resolveBundleCachePathOption(opts);
      const curMem = typeof bundleCache.getChannelMemCache === 'function' ? bundleCache.getChannelMemCache(channelName) : null;
      if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) return curMem;
      return bundleCache.resolveChannelAssetsWithDiskCache({
        channelName, sig, fileEntries, extraTag, opts, compileFn,
      });
    }

    const memKey = `${effectiveRoot}\0${sig}`;
    if (!noCache && memMap.has(memKey)) return memMap.get(memKey);
    const compiled = compileFn();
    const result = { sig, minRuntime: compiled.minRuntime, codeHash: compiled.codeHash };
    if (!noCache && result.codeHash) setBoundedMap(memMap, memKey, result);
    return result;
  }

  function shouldEnableSidePanelVtabs(config = null) {
    const cfg = resolveCfg(config);
    return cfg?.sidePanelVerticalTabs === 'on' || cfg?.sidePanelVerticalTabs === true;
  }

  function shouldEnableCustomAssets(config = null) {
    const cfg = resolveCfg(config);
    if (cfg?.customCss === 'on' || cfg?.customCss === true) return true;
    if (typeof cfg?.uiFont === 'string' && cfg.uiFont.trim() !== '' && cfg.uiFont.trim() !== 'default') return true;
    if (typeof cfg?.terminalFont === 'string' && cfg.terminalFont.trim() !== '' && cfg.terminalFont.trim() !== 'default') return true;
    return false;
  }

  function resolveCh18HostSelectors(effectiveRoot) {
    const hostSelFile = path.join(effectiveRoot, 'src', 'compat', 'host-selectors.cjs');
    let srcSelectors = DEFAULT_HOST_INTERACTION_SELECTORS;
    let hostSelSig = '';
    if (fs.existsSync(hostSelFile)) {
      hostSelSig = getFileSig(hostSelFile);
      try {
        const resolved = path.resolve(hostSelFile);
        delete require.cache[resolved];
        const loaded = require(resolved);
        if (loaded && loaded.HOST_INTERACTION_SELECTORS) srcSelectors = loaded.HOST_INTERACTION_SELECTORS;
      } catch {}
    }
    const subset = {};
    for (const k of CH18_HOST_SELECTOR_KEYS) {
      if (typeof srcSelectors[k] === 'string' && srcSelectors[k]) subset[k] = srcSelectors[k];
    }
    const subsetJson = serializeJsonForEval(subset);
    return { subsetJson, hostSelSig: hostSelSig || computeHash(subsetJson), hostSelFile };
  }

  function readCompiledSidePanelVtabsAssets(opts = null) {
    const effectiveRoot = resolveEffectiveRoot(opts);
    const baseDir = path.join(effectiveRoot, 'vendor', 'side-panel-vtabs');
    const jsEntries = SIDE_PANEL_VTABS_JS_FILES.map((name) => ({ name, rel: `vendor/side-panel-vtabs/${name}`, fullPath: path.join(baseDir, name) }));
    const cssEntries = SIDE_PANEL_VTABS_CSS_FILES.map((name) => ({ name, rel: `vendor/side-panel-vtabs/${name}`, fullPath: path.join(baseDir, name) }));
    const allEntries = [...jsEntries, ...cssEntries];
    if (allEntries.some((item) => !fs.existsSync(item.fullPath))) return { sig: '', minRuntime: '', codeHash: '' };
    const { subsetJson, hostSelSig } = resolveCh18HostSelectors(effectiveRoot);

    return resolveCompiledWithCache({
      channelName: 'sidePanelVtabs', effectiveRoot,
      sig: `${allEntries.map((item) => `${item.name}:${getFileSig(item.fullPath)}`).join('|')}|hostSel:${hostSelSig}`,
      fileEntries: allEntries.map(({ rel, fullPath }) => ({ rel, fullPath })),
      extraTag: `${allEntries.map((item) => item.name).join(',')}|hs:${computeHash(subsetJson)}`,
      opts, memMap: vtabsMemCache,
      compileFn: () => {
        // 内层只做逐文件 minifyJs（每个文件均为 __vtabsInit((ns)=>{...}) 局部作用域，跨文件顶层零重名碰撞）。
        // 字符串池化全部交给外层单次 minifySingleSource(allowMemberProps:false) 统一处理：
        // 外层清理列表 / CSS 明文 / 内层 8 份 JS 共享同一张字符串池，且 100% 保留原生 .prop 访问（V8 IC 零退化）。
        // 编译期剥离 8 份文件各自的 IIFE 头尾与 module.exports 引导（运行期只走 __vtabsInit 分支），
        // 由 runtime 统一提供 __vtabsInit；vendor 源文件保持原样，node 单测 require 契约不受影响。
        const plainJsBody = jsEntries
          .map((item) => minifyJs(stripVtabsModuleWrapper(fs.readFileSync(item.fullPath, 'utf8'))))
          .join('\n');
        const minCss = minifyCss(cssEntries.map((item) => fs.readFileSync(item.fullPath, 'utf8')).join('\n'));
        if (!plainJsBody || !minCss) return { minRuntime: '', codeHash: '' };
        // CSS 以明文字面量内联：与 JS 同池后由外层统一压缩，比单独 packCssJsExpr 再进池更省字节
        const cssAssign = `globalThis.__agPrismSidePanelVtabsCss=window.__agPrismSidePanelVtabsCss=${serializeJsValue(minCss)};`;
        const bootTail = 'if(!(globalThis.__agPrismSidePanelVtabs||window.__agPrismSidePanelVtabs)&&typeof __vtabsNs.createSidePanelVerticalTabsController==="function"){const _c=__vtabsNs.createSidePanelVerticalTabsController({win:window,doc:document});window.__agPrismSidePanelVtabs=_c;globalThis.__agPrismSidePanelVtabs=_c;}';
        // 剥离后每份文件仍保留自己的 IIFE 作用域，尾部引导统一为 __vtabsInit(<入口名>) 且实参统一为 G。
        const minRuntime = `(()=>{const G=globalThis;const __vtabsNs={__hostSelectors:${subsetJson}};const __vtabsInit=(fn)=>{if(typeof fn==="function")fn(__vtabsNs);};${cssAssign}${plainJsBody};${bootTail}})()`;
        return { minRuntime, codeHash: computeHash(minRuntime) };
      },
    });
  }

  function buildSidePanelVtabsChannel(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapArgs(config, opts, ['sidePanelVerticalTabs']);
    const cfg = resolveCfg(resolvedCfg);
    if (!shouldEnableSidePanelVtabs(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledSidePanelVtabsAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';
    if (!resolvedOpts?.noCache && lastVtabsExpression?.codeHash === codeHash) return lastVtabsExpression.expr;
    const hashJson = serializeJsonForEval(codeHash);
    // 外层包装用占位符隔离 minRuntime 后走 minifyJs（保持字面量不池化），最后再替换回 minRuntime
    const VTABS_MIN_RUNTIME_SLOT = '__VTABS_MIN_RUNTIME__';
    const VTABS_ERR_SLOT = '__VTABS_ERR_BOUNDARY__';
    const outerTemplate = `(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}
    let liveCfg = null;
    try {
      const cur = (window.__agPrism || window.__agClaudeStyle)?.getState?.()?.cfg;
      if (cur && typeof cur === 'object') liveCfg = cur;
      const htmlOff = document.documentElement?.getAttribute?.('data-ag-cs-side-panel-vertical-tabs') === 'off';
      const hasLiveKey = Boolean(liveCfg && liveCfg.sidePanelVerticalTabs !== undefined);
      const liveOff = hasLiveKey ? (liveCfg.sidePanelVerticalTabs !== 'on' && liveCfg.sidePanelVerticalTabs !== true) : htmlOff;
      if (liveOff) {
        ${SIDE_PANEL_VTABS_CLEANUP_BODY}
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
    } catch {}
    const syncCfg = liveCfg && liveCfg.sidePanelVerticalTabs !== undefined ? liveCfg : Object.assign({}, liveCfg, { sidePanelVerticalTabs: 'on' });
    const targetHash = ${hashJson};
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const existing = globalThis.__agPrismSidePanelVtabs || window.__agPrismSidePanelVtabs;
      if (existing && existing.__prismCodeHash === targetHash && !existing.getState?.()?.destroyed && existing.getStatus?.()?.status !== 'destroyed') {
        const reuseRes = existing.sync?.(syncCfg);
        if (reuseRes && reuseRes.ok === false) {
          return { ok: false, status: 'error', channel: 'sidePanelVtabs', reused: true, error: String(reuseRes.error || 'sync-failed') };
        }
        return { ok: true, reused: true, codeHash: targetHash };
      }
      try { existing?.destroy?.(); } catch {}
      ${VTABS_MIN_RUNTIME_SLOT};
      const mod = globalThis.__agPrismSidePanelVtabs || window.__agPrismSidePanelVtabs;
      if (!mod || typeof mod !== 'object') {
        return { ok: false, status: 'error', channel: 'sidePanelVtabs', error: 'vtabs-runtime-init-failed' };
      }
      mod.__prismCodeHash = targetHash;
      window.__agPrismSidePanelVtabs = mod;
      globalThis.__agPrismSidePanelVtabs = mod;
      const syncRes = mod.sync?.(syncCfg);
      if (syncRes && syncRes.ok === false) {
        return { ok: false, status: 'error', channel: 'sidePanelVtabs', error: String(syncRes.error || 'sync-failed') };
      }
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };
    if (needDomMarkerOnReady && typeof document.addEventListener === 'function') {
      let dead = 0;
      const cancelPending = () => {
        dead = 1;
        try { document.removeEventListener('DOMContentLoaded', onReady); } catch {}
        try { if (window.__agPrismSidePanelVtabsPending === cancelPending) delete window.__agPrismSidePanelVtabsPending; } catch {}
        try { if (globalThis.__agPrismSidePanelVtabsPending === cancelPending) delete globalThis.__agPrismSidePanelVtabsPending; } catch {}
      };
      const onReady = () => { if (dead) return; cancelPending(); try { mountOrReuse(); } catch {} };
      try { (window.__agPrismSidePanelVtabsPending || globalThis.__agPrismSidePanelVtabsPending)?.(); } catch {}
      try { window.__agPrismSidePanelVtabsPending = cancelPending; globalThis.__agPrismSidePanelVtabsPending = cancelPending; } catch {}
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    const msg = String((err && err.message) || err).slice(0, 300);
    return { ok: false, ${VTABS_ERR_SLOT}, message: msg, error: msg, stack: String((err && err.stack) || '').slice(0, 600) };
  }
})()`;
    // 外层包装内联 minRuntime 后整体走单次 minifySingleSource：
    // 全程锁定 allowMemberProps:false（0 处 true），保留原生 .prop 访问保 V8 Inline Cache 零退化。
    // 该方式让外层清理列表 / CSS 明文 / 内层 8 份 JS 共享同一张字符串池，字节数优于占位符独立池化方案。
    const inlinedOuter = outerTemplate.replace(VTABS_MIN_RUNTIME_SLOT, () => minRuntime);
    const pooledOuter = minifySingleSource(inlinedOuter, { allowMemberProps: false });
    const plainOuter = minifyJs(inlinedOuter);
    const candidates = [pooledOuter, plainOuter].filter((x) => typeof x === 'string' && x.length > 0);
    const pickedOuter = candidates.length
      ? candidates.reduce((a, b) => (Buffer.byteLength(a, 'utf8') <= Buffer.byteLength(b, 'utf8') ? a : b))
      : inlinedOuter;
    const bestOuter = pickedOuter.replace(VTABS_ERR_SLOT, () => "status: 'error', channel: 'sidePanelVtabs'");
    const expr = tagChannelExpressionHash(bestOuter, codeHash);
    if (!resolvedOpts?.noCache) lastVtabsExpression = { codeHash, expr };
    return expr;
  }

  function readCompiledCustomAssets(opts = null) {
    const effectiveRoot = resolveEffectiveRoot(opts);
    const fileEntries = CUSTOM_ASSETS_FILES.map((rel) => ({ rel, fullPath: path.join(effectiveRoot, ...rel.split('/')) }));
    if (fileEntries.some((item) => !fs.existsSync(item.fullPath))) return { sig: '', minRuntime: '', codeHash: '' };

    const channelName = CHANNEL_CACHE_NAMES.includes('customAssets')
      ? 'customAssets'
      : CHANNEL_CACHE_NAMES.includes('customCssAndFonts') ? 'customCssAndFonts' : '';

    return resolveCompiledWithCache({
      channelName, effectiveRoot,
      sig: fileEntries.map((item) => `${item.rel}:${getFileSig(item.fullPath)}`).join('|'),
      fileEntries, extraTag: '', opts, memMap: customAssetsMemCache,
      compileFn: () => {
        const parts = [];
        for (const item of fileEntries) {
          const minPart = minifySingleSource(fs.readFileSync(item.fullPath, 'utf8'), { allowMemberProps: false });
          if (minPart) parts.push(minPart);
        }
        if (parts.length !== fileEntries.length) return { minRuntime: '', codeHash: '' };
        const minRuntime = parts.join(';\n');
        return { minRuntime, codeHash: computeHash(minRuntime) };
      },
    });
  }

  function buildCustomAssetsChannel(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapArgs(config, opts, CH19_CFG_KEYS);
    const cfg = resolveCfg(resolvedCfg);
    if (!shouldEnableCustomAssets(cfg)) return '';
    const { minRuntime, codeHash: runtimeCodeHash } = readCompiledCustomAssets(resolvedOpts);
    if (!minRuntime || !runtimeCodeHash) return '';

    const cssEnabled = cfg.customCss === 'on' || cfg.customCss === true;
    const effectiveRoot = resolveEffectiveRoot(resolvedOpts);
    const cssRoot = resolvedOpts && typeof resolvedOpts.customCssRootDir === 'string' && resolvedOpts.customCssRootDir.trim()
      ? path.resolve(resolvedOpts.customCssRootDir) : effectiveRoot;

    const cssSnap = cssEnabled ? readCustomCssSafe(cssRoot) : null;
    const customCssPayload = cssSnap
      ? {
          status: cssSnap.status || 'missing', css: cssSnap.status === 'active' ? cssSnap.css : '',
          bytes: cssSnap.bytes || 0, rawBytes: cssSnap.rawBytes || 0, maxBytes: cssSnap.maxBytes || MAX_CUSTOM_CSS_BYTES,
          sha256: cssSnap.sha256 || '', blockedImports: cssSnap.blockedImports || 0,
          blockedRemoteUrls: cssSnap.blockedRemoteUrls || 0, blockedDangerousExprs: cssSnap.blockedDangerousExprs || 0,
          fileName: CUSTOM_CSS_FILENAME,
        }
      : {
          status: 'off', css: '', bytes: 0, rawBytes: 0, maxBytes: MAX_CUSTOM_CSS_BYTES,
          sha256: '', blockedImports: 0, blockedRemoteUrls: 0, blockedDangerousExprs: 0, fileName: CUSTOM_CSS_FILENAME,
        };

    const targetHash = computeHash([
      runtimeCodeHash, cssEnabled ? '1' : '0', customCssPayload.status, customCssPayload.sha256,
      customCssPayload.blockedImports, customCssPayload.blockedRemoteUrls, customCssPayload.blockedDangerousExprs,
      cfg.uiFont || 'default', cfg.uiFontCustom || '', cfg.terminalFont || 'default', cfg.terminalFontCustom || '',
      cfg.chatFont || 'default', cfg.chatFontCustom || '', cfg.codeFont || 'default', cfg.codeFontCustom || '',
      cfg.language || cfg.lang || 'auto',
    ].join('\0'));

    // Do not send unrelated plugin settings to the font and CSS controller.
    const bootCfg = {};
    for (const key of CH19_CFG_KEYS) if (cfg[key] !== undefined) bootCfg[key] = cfg[key];
    const bootCfgJson = serializeJsonForEval(bootCfg);
    const payloadJson = serializeJsonForEval(customCssPayload);
    const hashJson = serializeJsonForEval(targetHash);
    const runtimeHashJson = serializeJsonForEval(runtimeCodeHash);

    return tagChannelExpressionHash(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const cleanupCustomAssets = () => {\n      ${CUSTOM_ASSETS_CLEANUP_BODY}\n    };
    const isCustomAssetsOn = (c) => Boolean(c && typeof c === 'object' && (
      c.customCss === 'on' || c.customCss === true ||
      (typeof c.uiFont === 'string' && c.uiFont.trim() !== '' && c.uiFont.trim() !== 'default') ||
      (typeof c.terminalFont === 'string' && c.terminalFont.trim() !== '' && c.terminalFont.trim() !== 'default')
    ));
    const getLiveCfg = () => {
      try { const st = (window.__agPrism || window.__agClaudeStyle)?.getState?.(); return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null; } catch { return null; }
    };
    const bootCfg = ${bootCfgJson}, customCssPayload = ${payloadJson};
    const targetHash = ${hashJson};
    const runtimeHash = ${runtimeHashJson};
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const liveCfg = getLiveCfg();
      const effectiveCfg = Object.assign({}, bootCfg);
      if (liveCfg) { for (const k of ${serializeJsonForEval(CH19_CFG_KEYS)}) if (liveCfg[k] !== undefined) effectiveCfg[k] = liveCfg[k]; }
      if (liveCfg && !isCustomAssetsOn(effectiveCfg)) {
        cleanupCustomAssets();
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const existing = window.__agPrismCustomAssets || globalThis.__agPrismCustomAssets;
      if (existing && (existing.__prismCodeHash === targetHash || existing.__prismRuntimeHash === runtimeHash) && !existing.getState?.()?.destroyed && existing.getStatus?.()?.status !== 'destroyed') {
        const syncRes = existing.sync?.(effectiveCfg, customCssPayload, document);
        if (syncRes && syncRes.ok === false) return { ok: false, status: 'sync-failed', channel: 'customAssets' };
        existing.__prismCodeHash = targetHash;
        return { ok: true, reused: true, codeHash: targetHash };
      }
      cleanupCustomAssets();
      ;${minRuntime};
      const mounted = window.__agPrismCustomAssets || globalThis.__agPrismCustomAssets;
      if (!mounted || typeof mounted !== 'object') return { ok: false, status: 'mount-failed', channel: 'customAssets' };
      const syncRes = mounted.sync?.(effectiveCfg, customCssPayload, document);
      if (syncRes && syncRes.ok === false) return { ok: false, status: 'sync-failed', channel: 'customAssets' };
      mounted.__prismCodeHash = targetHash;
      mounted.__prismRuntimeHash = runtimeHash;
      try { window.__agPrismCustomAssets = mounted; } catch {}
      try { globalThis.__agPrismCustomAssets = mounted; } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };
    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      let dead = 0;
      const cancelPending = () => {
        dead = 1;
        try { document.removeEventListener('DOMContentLoaded', onReady); } catch {}
        try { if (window.__agPrismCustomAssetsPending === cancelPending) delete window.__agPrismCustomAssetsPending; } catch {}
        try { if (globalThis.__agPrismCustomAssetsPending === cancelPending) delete globalThis.__agPrismCustomAssetsPending; } catch {}
      };
      const onReady = () => { if (dead) return; cancelPending(); try { mountOrReuse(); } catch {} };
      try { (window.__agPrismCustomAssetsPending || globalThis.__agPrismCustomAssetsPending)?.(); } catch {}
      try { window.__agPrismCustomAssetsPending = cancelPending; globalThis.__agPrismCustomAssetsPending = cancelPending; } catch {}
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    const msg = String((err && err.message) || err).slice(0, 300);
    return { ok: false, status: 'error', channel: 'customAssets', message: msg, error: msg, stack: String((err && err.stack) || '').slice(0, 600) };
  }
})()`, targetHash);
  }

  return {
    SIDE_PANEL_VTABS_JS_FILES, SIDE_PANEL_VTABS_CSS_FILES, CUSTOM_ASSETS_FILES,
    SIDE_PANEL_VTABS_REMOVE_EXPRESSION, CUSTOM_ASSETS_REMOVE_EXPRESSION,
    shouldEnableSidePanelVtabs, buildSidePanelVtabsChannel,
    shouldEnableCustomAssets, buildCustomAssetsChannel,
    readCustomCssMetadata: (dir = resolvedRootDir) => readCustomCssMetadata(dir),
  };
}

const defaultBuilders = createCh18Ch19ChannelBuilders();

module.exports = {
  buildSidePanelVtabsChannel: defaultBuilders.buildSidePanelVtabsChannel,
  SIDE_PANEL_VTABS_REMOVE_EXPRESSION,
  buildCustomAssetsChannel: defaultBuilders.buildCustomAssetsChannel,
  CUSTOM_ASSETS_REMOVE_EXPRESSION,
  createCh18Ch19ChannelBuilders,
  SIDE_PANEL_VTABS_JS_FILES, SIDE_PANEL_VTABS_CSS_FILES, CUSTOM_ASSETS_FILES,
  shouldEnableSidePanelVtabs: defaultBuilders.shouldEnableSidePanelVtabs,
  shouldEnableCustomAssets: defaultBuilders.shouldEnableCustomAssets,
  CUSTOM_CSS_FILENAME, MAX_CUSTOM_CSS_BYTES, DEFAULT_CUSTOM_CSS_TEMPLATE,
  resolveCustomCssPath, sanitizeCustomCssContent, readCustomCssSafe,
  createDefaultCustomCssTemplate, readCustomCssMetadata,
};
