// 下沉运行期独立通道构建器：通道 13（Telemetry 遥测状态栏与实体试管）、通道 14（Effort Slider 推理档位滑条）、
// 通道 15（Workbench Enhancer 工作台深度增强）、通道 16（Context Menu /btw 右键菜单）
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {
  getFileSig,
  sha256Text,
  computeHash,
  serializeJsonForEval,
} = require('../utils/fs-safe.cjs');
const { reconcileConfigAliases } = require('../config/schema.cjs');
const { resolveBundleCachePathOption } = require('../compiler/cache-validate.cjs');
const { tokenizeJs } = require('../compiler/js-tokenizer.cjs');
const { mangleSafeLocals } = require('../compiler/js-mangler.cjs');
const { serializeTokens } = require('../compiler/js-serializer.cjs');
const {
  minifyJs,
  minifySingleSource,
  scanModulePoolCandidates,
  applyModulePoolReplacements,
} = require('../compiler/js-string-pool.cjs');
const {
  minifyEmbeddedGlslTemplates,
  stripUnusedUpstreamMenuObserver,
  desugarInterpolatedTemplateTokens,
  foldStaticCssConstTokens,
} = require('../compiler/part-preprocess.cjs');
const { packDeflateBase91Expr } = require('../compiler/pack-deflate-b91.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');
const { shouldEnableSuggester: isSuggesterEnabled, shouldEnableWorkbenchEnhancer: isEnhancerEnabled } = require('./registry.cjs');
const { createTelemetryChannelBuilders } = require('./builders-telemetry.cjs');

const EFFORT_SLIDER_WRAPPER_TPL = minifyJs(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const cleanupEffortSlider = () => {
      try { (window.__agPrismEffortSlider || globalThis.__agPrismEffortSlider)?.destroy?.(); } catch {}
      try {
        if (window.__agCodexEffortSliderInstance && window.__agCodexEffortSliderInstance.__prismOwned) {
          try { window.__agCodexEffortSliderInstance.stop?.(); } catch {}
          delete window.__agCodexEffortSliderInstance;
        }
      } catch {}
      try { document.querySelector?.('#ag-codex-effort-slider-styles[data-ag-prism-slider="1"]')?.remove?.(); } catch {}
      try { document.getElementById?.('ag-prism-effort-slider-hide')?.remove?.(); } catch {}
      try { document.documentElement?.removeAttribute?.('data-ces-slider-ready'); } catch {}
      for (const k of ['__agCrystalPrismCore','__agOrchCrystalPanel','__agEffortSliderI18n','__agPrismEffortSlider','AntigravityCodexEffortSlider','__agCodexEffortSliderDisableAutoBoot']) {
        try { delete window[k]; } catch {}
        try { delete globalThis[k]; } catch {}
      }
    };
    const getLiveCfg = () => {
      try {
        const st = (window.__agPrism || window.__agClaudeStyle)?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch { return null; }
    };

    const bootCfg = __BC__;
    const targetHash = __TH__;
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const liveCfg = getLiveCfg();
      const liveMode = liveCfg ? (liveCfg.effortSliderModule !== undefined ? liveCfg.effortSliderModule : liveCfg.effortSlider) : undefined;
      if (liveMode === 'off' || liveMode === false) {
        cleanupEffortSlider();
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const effectiveCfg = liveCfg || bootCfg;
      const existing = window.__agPrismEffortSlider || globalThis.__agPrismEffortSlider;
      const hasCrystal = Boolean((window.__agCrystalPrismCore || globalThis.__agCrystalPrismCore) && (window.__agOrchCrystalPanel || globalThis.__agOrchCrystalPanel));
      if (existing && existing.__prismCodeHash === targetHash && hasCrystal && typeof existing.sync === 'function') {
        try { existing.sync(effectiveCfg); } catch {}
        try { (window.__agPrism || window.__agClaudeStyle)?.syncAbsorbed?.(); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }

      cleanupEffortSlider();
      {;__RT__;}

      const cp = globalThis.__agCrystalPrismCore || window.__agCrystalPrismCore;
      if (cp) { try { window.__agCrystalPrismCore = cp; globalThis.__agCrystalPrismCore = cp; } catch {} }
      const ocp = globalThis.__agOrchCrystalPanel || window.__agOrchCrystalPanel;
      if (ocp) { try { window.__agOrchCrystalPanel = ocp; globalThis.__agOrchCrystalPanel = ocp; } catch {} }
      const mounted = window.__agPrismEffortSlider || globalThis.__agPrismEffortSlider;
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        try { window.__agPrismEffortSlider = mounted; } catch {}
        try { globalThis.__agPrismEffortSlider = mounted; } catch {}
      }
      try { mounted?.sync?.(effectiveCfg); } catch {}
      try { (window.__agPrism || window.__agClaudeStyle)?.syncAbsorbed?.(); } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };

    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: '__CH__', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`).replace("status:'error',channel:'__CH__'", "status: 'error', channel: 'effortSlider'");

function unwrapConfigAndOpts(config, opts, cfgKeys) {
  let resolvedCfg = config;
  let resolvedOpts = opts;
  if (
    !resolvedOpts &&
    config &&
    typeof config === 'object' &&
    ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config) &&
    !cfgKeys.some((k) => k in config)
  ) {
    resolvedOpts = config;
    resolvedCfg = null;
  }
  return { resolvedCfg, resolvedOpts };
}

function createRuntimeChannelBuilders({ rootDir, readConfig, bundleCache }) {
  function shouldEnableSuggester(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    return isSuggesterEnabled(cfg);
  }

  // ── Channel 13: Telemetry (delegated to builders-telemetry.cjs) ────────────
  const { shouldEnableTelemetry, buildTelemetryChannelExpression } = createTelemetryChannelBuilders({
    rootDir,
    readConfig,
    bundleCache,
  });

  // ── Channel 14: Effort Slider (crystal-prism-core + upstream-client + slider-coexist) ──
  function shouldEnableEffortSlider(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    const raw = cfg.effortSliderModule !== undefined ? cfg.effortSliderModule : cfg.effortSlider;
    return raw !== 'off' && raw !== false;
  }

  function readCompiledEffortSliderAssets(opts = null) {
    const cpRel = 'crystal-prism-core.js';
    const ocpRel = 'src/runtime/orch-crystal-panel.js';
    const msRel = 'vendor/effort-slider/model-sync-helper.js';
    const upRel = 'vendor/effort-slider/upstream-client.js';
    const coRel = 'vendor/effort-slider/slider-coexist.js';
    const cpPath = path.join(rootDir, cpRel);
    const ocpPath = path.join(rootDir, 'src', 'runtime', 'orch-crystal-panel.js');
    const msPath = path.join(rootDir, 'vendor', 'effort-slider', 'model-sync-helper.js');
    const upPath = path.join(rootDir, 'vendor', 'effort-slider', 'upstream-client.js');
    const coPath = path.join(rootDir, 'vendor', 'effort-slider', 'slider-coexist.js');
    if (!fs.existsSync(cpPath) || !fs.existsSync(ocpPath) || !fs.existsSync(upPath) || !fs.existsSync(coPath)) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const hasMs = fs.existsSync(msPath);
    const sig = `${getFileSig(cpPath)}|${getFileSig(ocpPath)}|${hasMs ? getFileSig(msPath) : 'noms'}|${getFileSig(upPath)}|${getFileSig(coPath)}`;
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('effortSlider');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    const fileEntries = [{ rel: cpRel, fullPath: cpPath }, { rel: ocpRel, fullPath: ocpPath }];
    if (hasMs) fileEntries.push({ rel: msRel, fullPath: msPath });
    fileEntries.push({ rel: upRel, fullPath: upPath }, { rel: coRel, fullPath: coPath });
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'effortSlider',
      sig,
      fileEntries,
      opts,
      compileFn: () => {
        const cpPre = minifyEmbeddedGlslTemplates(fs.readFileSync(cpPath, 'utf8'));
        const cpMin = minifySingleSource(cpPre, { allowMemberProps: false });
        const ocpMin = minifySingleSource(fs.readFileSync(ocpPath, 'utf8'));
        const msMin = hasMs ? minifySingleSource(fs.readFileSync(msPath, 'utf8'), { allowMemberProps: false }) : '';
        const upPre = stripUnusedUpstreamMenuObserver(fs.readFileSync(upPath, 'utf8'));
        const upMin = minifySingleSource(upPre, { allowMemberProps: false });
        const coMin = minifySingleSource(fs.readFileSync(coPath, 'utf8'), { allowMemberProps: false });
        const minRuntime =
          `${cpMin};\n${ocpMin};\n` +
          (msMin ? `${msMin};\n` : '') +
          'globalThis.__agCodexEffortSliderDisableAutoBoot=!0;if(typeof window!=="undefined")window.__agCodexEffortSliderDisableAutoBoot=!0;\n' +
          `${upMin};\n${coMin}`;
        const codeHash = computeHash(minRuntime);
        return { minRuntime, codeHash };
      },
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

  function buildEffortSliderChannelExpression(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts, ['effortSliderModule', 'effortSlider', 'effortMemory']);
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableEffortSlider(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledEffortSliderAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';

    const ch14Cfg = {
      effortSliderModule: cfg.effortSliderModule !== undefined ? cfg.effortSliderModule : cfg.effortSlider,
      effortMemory: cfg.effortMemory,
    };
    const bootCfgJson = serializeJsonForEval(ch14Cfg);
    const hashJson = serializeJsonForEval(codeHash);
    const tplMap = { __BC__: bootCfgJson, __TH__: hashJson, __RT__: minRuntime };

    return tagChannelExpressionHash(
      EFFORT_SLIDER_WRAPPER_TPL.replace(/__BC__|__TH__|__RT__/g, (m) => tplMap[m]),
      codeHash
    );
  }

  // ── Channel 15: Workbench Enhancer (overlay-scrollbar-clip.js + host-workbench-enhancer.js) ──
  function shouldEnableWorkbenchEnhancer(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    return isEnhancerEnabled(cfg);
  }

  function readCompiledWorkbenchEnhancerAssets(opts = null) {
    const rels = ['src/runtime/host-style-index.js', 'src/runtime/sidebar-motion.js', 'src/runtime/middle-autoscroll.js', 'host-workbench-enhancer.js'];
    const paths = rels.map((rel) => path.join(rootDir, rel));
    if (paths.some((p) => !fs.existsSync(p))) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const clipRel = 'vendor/workbench/overlay-scrollbar-clip.js';
    const clipPath = path.join(rootDir, 'vendor', 'workbench', 'overlay-scrollbar-clip.js');
    const hasClip = fs.existsSync(clipPath);
    const sig = `v2|${hasClip ? `${getFileSig(clipPath)}|` : ''}${paths.map(getFileSig).join('|')}`;
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('workbenchEnhancer');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    const baseEntries = rels.map((rel, i) => ({ rel, fullPath: paths[i] }));
    const fileEntries = hasClip ? [{ rel: clipRel, fullPath: clipPath }, ...baseEntries] : baseEntries;
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'workbenchEnhancer',
      sig,
      fileEntries,
      opts,
      compileFn: () => {
        const clipMin = hasClip ? minifySingleSource(fs.readFileSync(clipPath, 'utf8'), { allowMemberProps: true }) : '';
        const enhRaw = paths.map((p) => fs.readFileSync(p, 'utf8').replace(/(?:^|[;\n])\s*(['"])use strict\1\s*;?/g, '')).join(';\n');
        const mangledEnh = serializeTokens(mangleSafeLocals(foldStaticCssConstTokens(tokenizeJs(`(()=>{${enhRaw}})()`))));
        const buildCombined = (bodyExpr) => `'use strict';${CHANNEL_MAIN_FRAME_HOST_GUARD}
const _w=window,_g=globalThis,_a=()=>_w.__agPrism||_w.__agClaudeStyle,sc=()=>_w.__agPrismScrollbarClip||_g.__agPrismScrollbarClip,_s=()=>{try{const a=_a();typeof a?.syncHostEnhancer==='function'?a.syncHostEnhancer():a?.sync?.()}catch{}};
const _c=()=>{try{_a()?.detachHostEnhancer?.()}catch{}try{const c=sc();c?.__activeGuard?.destroy?.();c?.c?.(document)}catch{}try{document.querySelectorAll?.('.ag-cs-code-fold-btn,.ag-cs-nav-outline-popover,.ag-cs-nav-outline-trigger,.ag-cs-sb-more-wrap,.ag-cs-mid-scroll-reticle')?.forEach?.(n=>n.remove())}catch{}for(const g of[_w,_g])try{delete g.__agPrismHostEnhancer;delete g.__agPrismScrollbarClip;delete g.__agPrismHostStyleIndex;delete g.__agPrismSidebarMotion;delete g.__agPrismMiddleAutoscroll;delete g.__agPrismMiddleScrollActive}catch{}};
const _d=()=>{try{const c=_a()?.getState?.()?.cfg;return !!(c&&typeof c==='object'&&!(${isEnhancerEnabled})(c))}catch{return !1}};
const _m=()=>{if(needDomMarkerOnReady&&!hasDomMarker()&&(isPlainHttpLocalhost||!/\\bantigravity\\b/i.test(String(document.title||''))))return{ok:!1,status:'skipped-non-host'};if(_d()){_c();return{ok:!0,status:'off',skippedByLiveCfg:!0}}const ex=_w.__agPrismHostEnhancer||_g.__agPrismHostEnhancer;if(ex&&ex.__prismCodeHash===_h){try{_a()?.syncHostEnhancer?.()}catch{}return{ok:!0,reused:!0,codeHash:_h}}_c();_cl&&_cl();${bodyExpr};const mod=_g.__agPrismHostEnhancer||_w.__agPrismHostEnhancer;if(mod&&typeof mod==='object'){sc()?.w?.(mod);mod.__prismCodeHash=_h;for(const g of[_w,_g])try{g.__agPrismHostEnhancer=mod}catch{}}_s();return{ok:!0,status:'mounted',codeHash:_h}};
if((needDomMarkerOnReady||!document.documentElement)&&typeof document.addEventListener==='function'){document.addEventListener('DOMContentLoaded',()=>{try{_m()}catch{}},{once:!0});return{ok:!0,status:'deferred',codeHash:_h}}return _m();`;
        const combined = buildCombined(mangledEnh);
        const baseEnh = minifySingleSource(`(()=>{${enhRaw}})()`, { allowMemberProps: false });
        let minRuntime = '(_h,_cl)=>{__BODY__}'.replace('__BODY__', () => minifyJs(buildCombined(baseEnh)));
        try {
          const tokens = desugarInterpolatedTemplateTokens(foldStaticCssConstTokens(tokenizeJs(combined)));
          const occurrences = scanModulePoolCandidates(tokens, false);
          const selected = [];
          for (const [strVal, list] of occurrences.entries()) {
            const valBytes = Buffer.byteLength(strVal, 'utf8');
            const totalOrig = list.reduce((s, x) => s + x.origBytes, 0);
            const hasStrLit = list.some((x) => x.kind === 'str');
            if ((list.length >= 2 && totalOrig > valBytes * 0.35 + 4 + list.length * 2) || (hasStrLit && valBytes >= 8)) {
              selected.push({ strVal, list, totalOrig });
            }
          }
          if (selected.length > 0) {
            selected.sort((a, b) => b.list.length - a.list.length || b.totalOrig - a.totalOrig);
            const packed = applyModulePoolReplacements(tokens, selected, (activeItems, bodyCode) => {
              const varNames = activeItems.map((x) => x.varName);
              const joined = activeItems.map((x) => x.strVal).join('\x7f');
              const poolExpr = packDeflateBase91Expr(joined, { lzThreshold: 760, sharedGlobal: true });
              return '(_h,_cl)=>{\'use strict\';const[__VARS__]=__POOL__.split("\\x7f");__BODY__}'
                .replace('__VARS__', () => varNames.join(','))
                .replace('__POOL__', () => poolExpr)
                .replace('__BODY__', () => bodyCode);
            });
            if (packed && Buffer.byteLength(packed, 'utf8') + 20 < Buffer.byteLength(minRuntime, 'utf8')) {
              new vm.Script(packed, { filename: 'workbench-enhancer-bundle.js' });
              minRuntime = packed;
            }
          }
        } catch {}
        const wrapExpr = (clipMin ? '((_h)=>(__RT__)(_h,()=>{__CLIP__}))' : '((_h)=>(__RT__)(_h,0))')
          .replace('__RT__', () => minRuntime)
          .replace('__CLIP__', () => clipMin);
        const codeHash = computeHash(wrapExpr);
        return { minRuntime: wrapExpr, codeHash };
      },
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

  function buildWorkbenchEnhancerChannelExpression(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts, [
      'workbenchEnhancer', 'sidebarRestyle', 'sidebar', 'sidebarNavFold', 'scrollBottomMotion', 'motionLevel',
    ]);
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableWorkbenchEnhancer(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledWorkbenchEnhancerAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';

    const hashJson = serializeJsonForEval(codeHash);

    return tagChannelExpressionHash(
      `((_h)=>{try{return(${minRuntime})(_h)}catch(err){return{ok:!1,status: 'error', channel: 'workbenchEnhancer',error:String(err&&err.message||err).slice(0,300),stack:String(err&&err.stack||'').slice(0,600)}}})(${hashJson})`,
      codeHash
    );
  }

  // ── Channel 16: Context Menu, Four-Zone Pack & /btw ────────────────────────
  const CONTEXT_MENU_FILES = Object.freeze([
    'src/runtime/host-ls-bridge.js',
    'vendor/context-menu/context-menu-i18n.js',
    'vendor/context-menu/context-menu-styles.js',
    'vendor/context-menu/context-menu-share-card.js',
    'vendor/context-menu/context-menu-actions.js',
    'vendor/context-menu/context-menu-zones.js',
    'vendor/context-menu/context-menu-turn-bar.js',
    'context-menu-btw.js',
  ]);

  function shouldEnableContextMenu(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    return cfg.contextMenu !== false && cfg.contextMenu !== 'off';
  }

  function readCompiledContextMenuAssets(opts = null) {
    const rootCtrlPath = path.join(rootDir, 'context-menu-btw.js');
    if (!fs.existsSync(rootCtrlPath)) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const fileEntries = CONTEXT_MENU_FILES
      .map((rel) => ({ rel, fullPath: path.join(rootDir, ...rel.split('/')) }))
      .filter((e) => fs.existsSync(e.fullPath));
    const sig = fileEntries.map((f) => `${f.rel}:${getFileSig(f.fullPath)}`).join('|');
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('contextMenu');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'contextMenu',
      sig,
      fileEntries,
      opts,
      compileFn: () => {
        const rawCombined = fileEntries.map((f) => fs.readFileSync(f.fullPath, 'utf8')).join(';\n');
        const minRuntime = minifySingleSource(rawCombined, { allowMemberProps: false });
        const codeHash = computeHash(minRuntime);
        return { minRuntime, codeHash };
      },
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

  function buildContextMenuChannelExpression(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts, ['contextMenu', 'codexFlow', 'language', 'lang', 'motionLevel']);
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableContextMenu(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledContextMenuAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';

    const bootCfgJson = serializeJsonForEval(cfg);
    const hashJson = serializeJsonForEval(codeHash);

    return tagChannelExpressionHash(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const cleanupCtx = () => {
      try { (window.__agPrismContextMenu || globalThis.__agPrismContextMenu)?.destroy?.(); } catch {}
      try { (window.__agPrismContextMenuTurnBar || globalThis.__agPrismContextMenuTurnBar)?.destroy?.(); } catch {}
      try { document.getElementById?.('ag-prism-ctx-menu-css')?.remove?.(); } catch {}
      try { document.getElementById?.('ag-prism-share-card-css')?.remove?.(); } catch {}
      try { document.querySelectorAll?.('.ag-cs-ctx-menu,.ag-cs-ctx-toast,.ag-prism-share-backdrop,[data-ag-prism-ctx-menu="1"],[data-ag-prism-turn-btn],[data-ag-prism-turn-bar="1"],.ag-prism-turn-bar-menu')?.forEach?.((n) => n.remove()); } catch {}
      for (const k of ['__agPrismContextMenu', '__agPrismContextMenuTurnBar', '__agPrismContextMenuZones', '__agPrismContextMenuShareCard', '__agPrismContextMenuShare', '__agPrismContextMenuStyles', '__agPrismContextMenuCss', '__agPrismContextMenuI18n']) {
        try { delete window[k]; } catch {}
        try { delete globalThis[k]; } catch {}
      }
    };
    const getLiveCfg = () => {
      try {
        const st = (window.__agPrism || window.__agClaudeStyle)?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch { return null; }
    };

    const bootCfg = ${bootCfgJson};
    const targetHash = ${hashJson};
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const liveCfg = getLiveCfg();
      if (liveCfg && (liveCfg.contextMenu === false || liveCfg.contextMenu === 'off')) {
        cleanupCtx();
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const effectiveCfg = liveCfg || bootCfg;
      const syncOpts = {
        enabled: effectiveCfg.contextMenu !== false && effectiveCfg.contextMenu !== 'off',
        turnBarEnabled: effectiveCfg.codexFlow !== 'off' && effectiveCfg.codexFlow !== false,
        lang: effectiveCfg.language || effectiveCfg.lang || 'auto',
        motionLevel: effectiveCfg.motionLevel || 'ultra',
      };
      const existing = window.__agPrismContextMenu || globalThis.__agPrismContextMenu;
      if (existing && !existing.getState?.()?.destroyed && existing.__prismCodeHash === targetHash) {
        try { existing.sync?.(syncOpts); } catch {}
        try { (window.__agPrism || window.__agClaudeStyle)?.syncAbsorbed?.(); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }

      cleanupCtx();
      ;${minRuntime};

      const mounted = window.__agPrismContextMenu || globalThis.__agPrismContextMenu;
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        try { window.__agPrismContextMenu = mounted; } catch {}
        try { globalThis.__agPrismContextMenu = mounted; } catch {}
      }
      try { mounted?.sync?.(syncOpts); } catch {}
      try { (window.__agPrism || window.__agClaudeStyle)?.syncAbsorbed?.(); } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };

    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'contextMenu', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`, codeHash);
  }

  // ── Channel 30: Project Git Status Badge (vendor/project-git/project-git-client.js) ──
  function readCompiledProjectGitAssets(opts = null) {
    const filePath = path.join(rootDir, 'vendor', 'project-git', 'project-git-client.js');
    if (!fs.existsSync(filePath)) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const sig = getFileSig(filePath);
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('projectGit');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'projectGit',
      sig,
      fileEntries: [{ rel: 'vendor/project-git/project-git-client.js', fullPath: filePath }],
      opts,
      compileFn: () => {
        const minRuntime = minifySingleSource(fs.readFileSync(filePath, 'utf8'), { allowMemberProps: false });
        const codeHash = computeHash(minRuntime);
        return { minRuntime, codeHash };
      },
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

  // 侧栏项目 Git 角标：常开、无独立绑定（复用 Ch6 Inline Diff 绑定拉数据），代码哈希不变时只 sync 不重挂
  function buildProjectGitChannelExpression(config = null, opts = null) {
    const { resolvedOpts } = unwrapConfigAndOpts(config, opts, ['language', 'lang']);
    const { minRuntime, codeHash } = readCompiledProjectGitAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';
    const hashJson = serializeJsonForEval(codeHash);

    return tagChannelExpressionHash(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const targetHash = ${hashJson};
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const existing = window.__agPrismProjectGit || globalThis.__agPrismProjectGit;
      if (existing && !existing.getState?.()?.destroyed && existing.__prismCodeHash === targetHash) {
        try { existing.sync?.(); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }
      try { existing?.destroy?.(); } catch {}
      ;${minRuntime};
      const mounted = window.__agPrismProjectGit || globalThis.__agPrismProjectGit;
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        try { window.__agPrismProjectGit = mounted; } catch {}
        try { globalThis.__agPrismProjectGit = mounted; } catch {}
      }
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };

    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'projectGit', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`, codeHash);
  }

  return {
    shouldEnableSuggester,
    shouldEnableTelemetry,
    buildTelemetryChannelExpression,
    shouldEnableEffortSlider,
    buildEffortSliderChannelExpression,
    shouldEnableWorkbenchEnhancer,
    buildWorkbenchEnhancerChannelExpression,
    shouldEnableContextMenu,
    buildContextMenuChannelExpression,
    buildProjectGitChannelExpression,
  };
}

module.exports = {
  createRuntimeChannelBuilders,
};
