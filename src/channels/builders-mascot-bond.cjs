// 桌宠羁绊核心与 18 项互动图鉴 UI 独立懒加载编译器（绝不合入 Ch10，支持核心/全量独立按需构建）
'use strict';

const fs = require('fs');
const path = require('path');
const {
  getFileSig,
  computeHash,
  serializeJsonForEval,
} = require('../utils/fs-safe.cjs');
const { reconcileConfigAliases } = require('../config/schema.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { resolveBundleCachePathOption } = require('../compiler/cache-validate.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');

const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..', '..');

const CORE_FILES = Object.freeze(['src/runtime/mascot-bond-core.js']);
const FULL_FILES = Object.freeze([
  'src/runtime/mascot-bond-core.js',
  'src/runtime/mascot-bond-i18n.js',
  'src/runtime/mascot-codex-ui.js',
]);

const MASCOT_BOND_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismMascotCodexUi || globalThis.__agPrismMascotCodexUi)?.dispose?.(); } catch {}
  try { (window.__agPrismMascotBond || globalThis.__agPrismMascotBond)?.dispose?.(); } catch {}
  for (const k of ['__agPrismMascotBondPending', '__agPrismMascotBond', '__agPrismMascotBondI18n', '__agPrismMascotCodexUi']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  try { document.getElementById?.('ag-prism-mascot-codex-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('[data-ag-mascot-codex-modal="1"], [data-ag-mascot-codex-panel="1"]')?.forEach?.((n) => n.remove?.()); } catch {}
  return { ok: true, status: 'off' };
})()`;

const FULL_WRAPPER_TPL = (() => {
  const raw = `(() => {try{${CHANNEL_MAIN_FRAME_HOST_GUARD}
const D=document,W=window,G=globalThis,T=(f)=>{try{return f();}catch{}},th=__TH__,pk='__agPrismMascotBondPending';
const tok=th+':'+Math.random();W[pk]=G[pk]=tok;
const mnt=()=>{if((W[pk]||G[pk])!==tok)return{ok:false,status:'cancelled'};if(needDomMarkerOnReady&&!hasDomMarker()&&(isPlainHttpLocalhost||!/\\bantigravity\\b/i.test(String(D.title||''))))return{ok:false,status:'skipped-non-host'};const eb=W.__agPrismMascotBond||G.__agPrismMascotBond,eu=W.__agPrismMascotCodexUi||G.__agPrismMascotCodexUi;const lc=(W.__agPrism||W.__agClaudeStyle)?.getState?.()?.cfg;if(D.documentElement?.getAttribute?.('data-ag-theme-id')==='borealis'||(lc&&(lc.themeId==='borealis'||lc.mascot==='off'||lc.mascot===false||lc.features?.mascot===false))||D.documentElement?.getAttribute?.('data-ag-prism')==='off'){T(()=>eu?.dispose?.());return{ok:true,status:'off',skippedByLiveCfg:true};}if(eb&&eb.__prismCodeHash===th&&eu&&eu.__prismCodeHash===th)return{ok:true,reused:true,codeHash:th};T(()=>eu?.dispose?.());
__RAW_BODY__;
for(const k of['__agPrismMascotBond','__agPrismMascotBondI18n','__agPrismMascotCodexUi']){const m=W[k]||G[k];if(m&&typeof m==='object'){m.__prismCodeHash=th;T(()=>{W[k]=m;});T(()=>{G[k]=m;});}}
return{ok:true,status:'mounted',codeHash:th};};
if((needDomMarkerOnReady||!D.documentElement)&&typeof D.addEventListener==='function'){D.addEventListener('DOMContentLoaded',()=>T(mnt),{once:true});return{ok:true,status:'deferred',codeHash:th};}return mnt();}catch(err){return __ERR_BND__(err);}})()`;
  return minifySingleSource(raw, { allowMemberProps: false }).replace(
    /__ERR_BND__\(([^)]+)\)/,
    (_, v) => `{ ok: false, status: 'error', channel: 'mascotBond', error: String(${v} && ${v}.message || ${v}).slice(0, 300), stack: String(${v} && ${v}.stack || '').slice(0, 600) }`
  );
})();

const CORE_WRAPPER_TPL = (() => {
  const raw = `(() => {try{${CHANNEL_MAIN_FRAME_HOST_GUARD}
const D=document,W=window,G=globalThis,T=(f)=>{try{return f();}catch{}},th=__TH__,pk='__agPrismMascotBondPending';
const tok=th+':'+Math.random();W[pk]=G[pk]=tok;
const mnt=()=>{if((W[pk]||G[pk])!==tok)return{ok:false,status:'cancelled'};if(needDomMarkerOnReady&&!hasDomMarker()&&(isPlainHttpLocalhost||!/\\bantigravity\\b/i.test(String(D.title||''))))return{ok:false,status:'skipped-non-host'};const lc=(W.__agPrism||W.__agClaudeStyle)?.getState?.()?.cfg;if(D.documentElement?.getAttribute?.('data-ag-theme-id')==='borealis'||(lc&&(lc.themeId==='borealis'||lc.mascot==='off'||lc.mascot===false||lc.features?.mascot===false))||D.documentElement?.getAttribute?.('data-ag-prism')==='off')return{ok:true,status:'off',skippedByLiveCfg:true};const eb=W.__agPrismMascotBond||G.__agPrismMascotBond;if(eb&&eb.__prismCodeHash===th)return{ok:true,reused:true,codeHash:th};
__RAW_BODY__;
const m=W.__agPrismMascotBond||G.__agPrismMascotBond;if(m&&typeof m==='object'){m.__prismCodeHash=th;T(()=>{W.__agPrismMascotBond=m;});T(()=>{G.__agPrismMascotBond=m;});}
return{ok:true,status:'mounted',codeHash:th};};
if((needDomMarkerOnReady||!D.documentElement)&&typeof D.addEventListener==='function'){D.addEventListener('DOMContentLoaded',()=>T(mnt),{once:true});return{ok:true,status:'deferred',codeHash:th};}return mnt();}catch(err){return __ERR_BND__(err);}})()`;
  return minifySingleSource(raw, { allowMemberProps: false }).replace(
    /__ERR_BND__\(([^)]+)\)/,
    (_, v) => `{ ok: false, status: 'error', channel: 'mascotBondCore', error: String(${v} && ${v}.message || ${v}).slice(0, 300), stack: String(${v} && ${v}.stack || '').slice(0, 600) }`
  );
})();

function normalizeCallArgs(config, opts) {
  if (
    !opts &&
    config &&
    typeof config === 'object' &&
    ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config || 'includeCoreOnly' in config || 'rootDir' in config)
  ) {
    return { cfg: null, options: config };
  }
  return { cfg: config, options: opts && typeof opts === 'object' ? opts : null };
}

function createMascotBondBuilder({ rootDir = DEFAULT_ROOT_DIR, readConfig = null, bundleCache = null } = {}) {
  const fallbackMemCache = new Map();

  function shouldEnableMascotBond(config = null) {
    let rawCfg = config && typeof config === 'object' ? config : null;
    if (!rawCfg && typeof readConfig === 'function') {
      try { rawCfg = readConfig(); } catch { rawCfg = null; }
    }
    if (!rawCfg || typeof rawCfg !== 'object') return true;
    const cfg = reconcileConfigAliases(rawCfg);
    if (cfg.themeId === 'borealis') return false;
    return !(cfg.mascot === 'off' || cfg.mascot === false || (cfg.features && cfg.features.mascot === false));
  }

  function readCompiledMascotBondAssets(opts = null) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const baseDir = typeof o.rootDir === 'string' && o.rootDir.trim() ? path.resolve(o.rootDir.trim()) : rootDir;
    const includeCoreOnly = Boolean(o.includeCoreOnly);
    const rels = includeCoreOnly ? CORE_FILES : FULL_FILES;
    const absPaths = rels.map((rel) => path.join(baseDir, ...rel.split('/')));
    if (absPaths.some((p) => !fs.existsSync(p))) {
      return { sig: '', minRuntime: '', codeHash: '', includeCoreOnly };
    }

    const channelName = includeCoreOnly ? 'mascotBondCore' : 'mascotBond';
    const sig = `${baseDir}|${channelName}|${absPaths.map((p) => getFileSig(p)).join('|')}`;
    const cachePath = resolveBundleCachePathOption(o);
    const hasBundleCache = Boolean(
      bundleCache &&
      typeof bundleCache.getChannelMemCache === 'function' &&
      typeof bundleCache.resolveChannelAssetsWithDiskCache === 'function'
    );

    if (hasBundleCache) {
      const curMem = bundleCache.getChannelMemCache(channelName);
      if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
        return curMem;
      }
    } else {
      const curMem = fallbackMemCache.get(channelName);
      if (curMem && curMem.sig === sig && curMem.codeHash) {
        return curMem;
      }
    }

    const fileEntries = rels.map((rel, i) => ({ rel, fullPath: absPaths[i] }));
    const compileFn = () => {
      const parts = absPaths.map((p) => minifySingleSource(fs.readFileSync(p, 'utf8'), { allowMemberProps: false }));
      const minRuntime = parts.filter(Boolean).join(';\n');
      const codeHash = minRuntime ? computeHash(minRuntime) : '';
      return { minRuntime, codeHash, includeCoreOnly };
    };

    if (!hasBundleCache) {
      const compiled = { sig, ...compileFn() };
      fallbackMemCache.set(channelName, compiled);
      return compiled;
    }

    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName,
      sig,
      fileEntries,
      opts: o,
      compileFn,
      fromCacheEntry: (entry) => ({
        minRuntime: entry.minRuntime,
        codeHash: entry.codeHash,
        includeCoreOnly,
      }),
    });
  }

  function buildMascotBondCoreExpression(config = null, opts = null) {
    const { cfg, options } = normalizeCallArgs(config, opts);
    if (cfg && typeof cfg === 'object') {
      if (!shouldEnableMascotBond(cfg)) return '';
    } else if (typeof readConfig === 'function') {
      if (!shouldEnableMascotBond(null)) return '';
    }
    const mergedOpts = { ...(options || {}), includeCoreOnly: true };
    const { minRuntime, codeHash } = readCompiledMascotBondAssets(mergedOpts);
    if (!minRuntime || !codeHash) return '';
    const hashJson = serializeJsonForEval(codeHash);
    return tagChannelExpressionHash(
      CORE_WRAPPER_TPL
        .replace('__TH__', () => hashJson)
        .replace('__RAW_BODY__', () => minRuntime),
      codeHash
    );
  }

  function buildMascotBondChannelExpression(config = null, opts = null) {
    const { cfg, options } = normalizeCallArgs(config, opts);
    if (cfg && typeof cfg === 'object') {
      if (!shouldEnableMascotBond(cfg)) return '';
    } else if (typeof readConfig === 'function') {
      if (!shouldEnableMascotBond(null)) return '';
    }
    if (options && options.includeCoreOnly) {
      return buildMascotBondCoreExpression(cfg, options);
    }
    const { minRuntime, codeHash } = readCompiledMascotBondAssets(options);
    if (!minRuntime || !codeHash) return '';
    const hashJson = serializeJsonForEval(codeHash);
    return tagChannelExpressionHash(
      FULL_WRAPPER_TPL
        .replace('__TH__', () => hashJson)
        .replace('__RAW_BODY__', () => minRuntime),
      codeHash
    );
  }

  return {
    shouldEnableMascotBond,
    readCompiledMascotBondAssets,
    buildMascotBondChannelExpression,
    buildMascotBondCoreExpression,
    MASCOT_BOND_REMOVE_EXPRESSION,
  };
}

const defaultBuilder = createMascotBondBuilder({ rootDir: DEFAULT_ROOT_DIR });

module.exports = {
  createMascotBondBuilder,
  shouldEnableMascotBond: defaultBuilder.shouldEnableMascotBond,
  readCompiledMascotBondAssets: defaultBuilder.readCompiledMascotBondAssets,
  buildMascotBondChannelExpression: defaultBuilder.buildMascotBondChannelExpression,
  buildMascotBondCoreExpression: defaultBuilder.buildMascotBondCoreExpression,
  MASCOT_BOND_REMOVE_EXPRESSION,
};
