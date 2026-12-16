// Channel 26 (hostPerf) 独立通道编译器：Antigravity 宿主加速引擎，关闭态严格 0 B
'use strict';

const fs = require('fs');
const path = require('path');
const { getFileSig, computeHash, sha256Text, serializeJsonForEval } = require('../utils/fs-safe.cjs');
const { reconcileConfigAliases } = require('../config/schema.cjs');
const { resolveBundleCachePathOption } = require('../compiler/cache-validate.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');

const HOST_PERF_CLEANUP_SNIPPET = `try{window.__agPrismHostPerfPending?.();}catch{}try{globalThis.__agPrismHostPerfPending?.();}catch{}try{window.__agPrismHostPerf?.destroy?.();}catch{}try{globalThis.__agPrismHostPerf?.destroy?.();}catch{}try{window.__agPrismHostMediaReclaim?.destroy?.();}catch{}try{globalThis.__agPrismHostMediaReclaim?.destroy?.();}catch{}try{document.getElementById?.('ag-prism-host-perf-css')?.remove?.();}catch{}try{const r=document.documentElement;r?.removeAttribute?.('data-ag-cs-host-perf');r?.removeAttribute?.('data-ag-host-perf');r?.removeAttribute?.('data-ag-hp-streaming');r?.removeAttribute?.('data-ag-hp-blur');r?.removeAttribute?.('data-ag-hp-hidden');document.querySelectorAll?.('[data-ag-hp-offscreen],[data-ag-hp-hist],[data-ag-hp-streaming],[data-ag-hp-media-offloaded]')?.forEach?.((n)=>{n?.removeAttribute?.('data-ag-hp-offscreen');n?.removeAttribute?.('data-ag-hp-hist');n?.removeAttribute?.('data-ag-hp-streaming');n?.removeAttribute?.('data-ag-hp-media-offloaded');});}catch{}for(const k of['__agPrismHostPerf','__agPrismHostPerfFactory','__agPrismHostPerfPending','__agPrismHostMediaReclaim','__agPrismHostMediaReclaimFactory']){try{delete window[k];}catch{}try{delete globalThis[k];}catch{}}`;

const HOST_PERF_REMOVE_EXPRESSION = `(() => {
  ${HOST_PERF_CLEANUP_SNIPPET}
  return { ok: true, status: 'off' };
})()`;

function createCh26Builders({ rootDir, readConfig, bundleCache } = {}) {
  const resolveRootDir = rootDir || path.resolve(__dirname, '..', '..');
  const readCfg = typeof readConfig === 'function' ? readConfig : () => ({});

  function shouldEnableHostPerf(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readCfg();
    return cfg?.hostPerf !== 'off' && cfg?.hostPerf !== false;
  }

  function readCompiledHostPerfAssets(opts = null) {
    const rel = 'src/runtime/host-perf-accelerator.js';
    const mediaRel = 'src/runtime/host-media-reclaim.js';
    const absPath = path.join(resolveRootDir, ...rel.split('/'));
    const mediaPath = path.join(resolveRootDir, ...mediaRel.split('/'));
    if (!fs.existsSync(absPath)) return { sig: '', minRuntime: '', codeHash: '' };
    const hasMedia = fs.existsSync(mediaPath);
    const sig = hasMedia ? `${getFileSig(absPath)}|${getFileSig(mediaPath)}` : getFileSig(absPath);
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache?.getChannelMemCache?.('hostPerf');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) return curMem;

    const compileFn = () => {
      const rawBody = fs.readFileSync(absPath, 'utf8');
      const minBody = minifySingleSource(rawBody, { allowMemberProps: false });
      const minMediaBody = hasMedia ? minifySingleSource(fs.readFileSync(mediaPath, 'utf8'), { allowMemberProps: false }) : '';
      const combinedBody = minMediaBody ? `${minBody};\n${minMediaBody}` : minBody;
      const wrapperTemplate = `(() => {try{${CHANNEL_MAIN_FRAME_HOST_GUARD}
const docRef=document,winRef=window,trySafe=(fn)=>{try{return fn();}catch{}},getGlobalProp=(propName)=>winRef[propName]||globalThis[propName],GLOBAL_KEY='__agPrismHostPerf',MEDIA_KEY='__agPrismHostMediaReclaim',PENDING_KEY=GLOBAL_KEY+'Pending';
const isHostPerfEnabled=(cfgObj)=>!cfgObj||(cfgObj.hostPerf!=='off'&&cfgObj.hostPerf!==false);
const cleanupHostPerf=()=>{${HOST_PERF_CLEANUP_SNIPPET}};
const bootConfig=__BC__,targetHash=__TH__;
const mountRuntime=()=>{if(needDomMarkerOnReady&&!hasDomMarker()&&(isPlainHttpLocalhost||!/\\bantigravity\\b/i.test(String(docRef.title||''))))return{ok:false,status:'skipped-non-host'};const liveStateBox={liveCfg:null};trySafe(()=>{const prismState=getGlobalProp('__agPrism')?.getState?.()||getGlobalProp('__agClaudeStyle')?.getState?.();if(prismState&&prismState.cfg&&typeof prismState.cfg==='object')liveStateBox.liveCfg=prismState.cfg;});const effectiveConfig=liveStateBox.liveCfg?Object.assign({},bootConfig,liveStateBox.liveCfg):bootConfig;if(liveStateBox.liveCfg&&!isHostPerfEnabled(effectiveConfig)){cleanupHostPerf();return{ok:true,status:'off',skippedByLiveCfg:true};}const existingInstance=getGlobalProp(GLOBAL_KEY);if(existingInstance&&existingInstance.__prismCodeHash===targetHash&&!existingInstance.getDebugState?.()?.destroyed&&existingInstance.getStatus?.()?.status!=='destroyed'){trySafe(()=>existingInstance.sync?.(effectiveConfig));return{ok:true,reused:true,codeHash:targetHash};}cleanupHostPerf();
__RAW_BODY__;
const mediaApi=getGlobalProp(MEDIA_KEY+'Factory');if(mediaApi&&typeof mediaApi.mountHostMediaReclaim==='function'){const mediaInst=mediaApi.mountHostMediaReclaim({doc:docRef,root:winRef,config:effectiveConfig});if(mediaInst&&typeof mediaInst==='object'){trySafe(()=>{winRef[MEDIA_KEY]=mediaInst;});trySafe(()=>{globalThis[MEDIA_KEY]=mediaInst;});}}const factoryApi=getGlobalProp(GLOBAL_KEY+'Factory');let mountedInstance=null;if(factoryApi&&typeof factoryApi.mountHostPerfAccelerator==='function')mountedInstance=factoryApi.mountHostPerfAccelerator({doc:docRef,root:winRef,config:effectiveConfig});if(mountedInstance&&typeof mountedInstance==='object'){mountedInstance.__prismCodeHash=targetHash;trySafe(()=>{winRef[GLOBAL_KEY]=mountedInstance;});trySafe(()=>{globalThis[GLOBAL_KEY]=mountedInstance;});}return{ok:true,status:'mounted',codeHash:targetHash};};
if((needDomMarkerOnReady||!docRef.documentElement)&&typeof docRef.addEventListener==='function'){let isCancelled=0;const cancelDeferredMount=()=>{isCancelled=1;trySafe(()=>docRef.removeEventListener?.('DOMContentLoaded',onDomReady));trySafe(()=>{if(winRef[PENDING_KEY]===cancelDeferredMount)delete winRef[PENDING_KEY];});trySafe(()=>{if(globalThis[PENDING_KEY]===cancelDeferredMount)delete globalThis[PENDING_KEY];});};const onDomReady=()=>{if(isCancelled)return;cancelDeferredMount();trySafe(mountRuntime);};trySafe(()=>{getGlobalProp(PENDING_KEY)?.();winRef[PENDING_KEY]=cancelDeferredMount;globalThis[PENDING_KEY]=cancelDeferredMount;});docRef.addEventListener('DOMContentLoaded',onDomReady,{once:true});return{ok:true,status:'deferred',codeHash:targetHash};}return mountRuntime();}catch(err){return __ERR_BND__(err);}})()`;
      const minWrap = minifySingleSource(wrapperTemplate, { allowMemberProps: false })
        .replace(/__ERR_BND__\(([^)]+)\)/, (_, errVar) => `{ ok: false, status: 'error', channel: 'hostPerf', error: String(${errVar} && ${errVar}.message || ${errVar}).slice(0, 300), stack: String(${errVar} && ${errVar}.stack || '').slice(0, 600) }`);
      const minRuntime = minWrap.replace('__RAW_BODY__', () => combinedBody);
      return { minRuntime, codeHash: computeHash(minRuntime) };
    };

    if (!bundleCache?.resolveChannelAssetsWithDiskCache) {
      return { sig, ...compileFn() };
    }
    const fileEntries = hasMedia
      ? [{ rel, fullPath: absPath }, { rel: mediaRel, fullPath: mediaPath }]
      : [{ rel, fullPath: absPath }];
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'hostPerf',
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
      fromCacheEntry: (entry) => ({ minRuntime: entry.minRuntime, codeHash: entry.codeHash }),
    });
  }

  function buildHostPerfChannel(config = null, opts = null) {
    let resolvedCfg = config;
    let resolvedOpts = opts;
    if (
      !resolvedOpts &&
      config &&
      typeof config === 'object' &&
      ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config || 'noCache' in config) &&
      !('hostPerf' in config) &&
      !('motionLevel' in config) &&
      !('performanceMode' in config)
    ) {
      resolvedOpts = config;
      resolvedCfg = null;
    }
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readCfg();
    if (!shouldEnableHostPerf(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledHostPerfAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';

    const bootCfgJson = serializeJsonForEval({
      hostPerf: cfg?.hostPerf === false || cfg?.hostPerf === 'off' ? 'off' : 'on',
      motionLevel: String(cfg?.motionLevel || 'ultra'),
      performanceMode: String(cfg?.performanceMode || 'balanced'),
    });
    const hashJson = serializeJsonForEval(codeHash);

    return tagChannelExpressionHash(
      minRuntime
        .replace('__BC__', () => bootCfgJson)
        .replace('__TH__', () => hashJson),
      codeHash
    );
  }

  return {
    shouldEnableHostPerf,
    buildHostPerfChannel,
    HOST_PERF_REMOVE_EXPRESSION,
  };
}

const standalone = createCh26Builders();

module.exports = {
  createCh26Builders,
  shouldEnableHostPerf: standalone.shouldEnableHostPerf,
  buildHostPerfChannel: standalone.buildHostPerfChannel,
  HOST_PERF_REMOVE_EXPRESSION,
};
