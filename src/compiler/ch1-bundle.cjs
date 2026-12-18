// Channel 1 主包统一共享字符串池编译器、CSS 压缩缓存与基础注入模板生成器
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { getFileSig, sha256Text, computeHash, serializeJsonForEval } = require('../utils/fs-safe.cjs');
const { flattenNestedCss, minifyCss, packCssJsExpr } = require('./css-pack.cjs');
const { PACK_DEFLATE_B91_DEC, packDeflateBase91Expr } = require('./pack-deflate-b91.cjs');
const { tokenizeJs } = require('./js-tokenizer.cjs');
const { mangleSafeLocals } = require('./js-mangler.cjs');
const {
  serializeTokens,
  packTextJsExpr,
  compactStaticStringArrayMap,
  minifyEmbeddedCssTemplate,
} = require('./js-serializer.cjs');
const {
  scanModulePoolCandidates,
  applyModulePoolReplacements,
  minifySingleSource,
} = require('./js-string-pool.cjs');
const {
  RUNTIME_PARTS,
  stripUnusedUpstreamMenuObserver,
  preprocessPartToUnits,
  desugarInterpolatedTemplateTokens,
  foldStaticCssConstTokens,
} = require('./part-preprocess.cjs');

// Ch1 高频 DOM 热模块禁用成员属性（.prop / ?.prop）池化，恢复 V8 原生 Monomorphic IC
const CH1_NO_MEMBER_PROP_POOL_PARTS = new Set([
  'src/runtime/dom-bus.js',
  'stream-choreography.js',
  'ui-runtime.js',
]);

function createCh1Compiler({
  rootDir = path.resolve(__dirname, '..', '..'),
  stats,
  getInjectWrapperTemplate,
}) {
  const _mangledUnitCache = new Map();
  let _unifiedBundleCache = { sig: '', bundleCode: '', bundleBodyTemplate: '', sharedPoolRaw: '', partCodeByName: new Map() };
  let _cssCache = { sig: '', minCss: '', flatMinCss: '', packedExpr: '' };

  function clearMemCaches() {
    _cssCache = { sig: '', minCss: '', flatMinCss: '', packedExpr: '' };
    _unifiedBundleCache = { sig: '', bundleCode: '', bundleBodyTemplate: '', sharedPoolRaw: '', partCodeByName: new Map() };
    _mangledUnitCache.clear();
  }

  function hasCompiledUnifiedBundle() {
    return Boolean(_unifiedBundleCache.bundleCode);
  }

  function getCssSig() {
    const tPath = path.join(rootDir, 'src', 'theme', 'prism-theme-tokens.css');
    const styleSig = getFileSig(path.join(rootDir, 'style.css'));
    const tokSig = fs.existsSync(tPath) ? getFileSig(tPath) : '';
    return tokSig ? `${tokSig}|${styleSig}` : styleSig;
  }

  function readCss() {
    const p = path.join(rootDir, 'style.css');
    const tPath = path.join(rootDir, 'src', 'theme', 'prism-theme-tokens.css');
    const sig = getCssSig();
    if (_cssCache.sig !== sig) {
      if (stats) stats.cssMinifyRuns += 1;
      const rawTokens = fs.existsSync(tPath) ? `${fs.readFileSync(tPath, 'utf8')}\n` : '';
      const minCss = minifyCss(`${rawTokens}${fs.readFileSync(p, 'utf8')}`);
      _cssCache = { sig, minCss, flatMinCss: '', packedExpr: '' };
    }
    return _cssCache.minCss;
  }

  function readFlatMinCss() {
    readCss();
    if (!_cssCache.flatMinCss) {
      _cssCache.flatMinCss = minifyCss(flattenNestedCss(_cssCache.minCss));
    }
    return _cssCache.flatMinCss;
  }

  function readPackedCssExpr() {
    readCss();
    if (!_cssCache.packedExpr) {
      _cssCache.packedExpr = packCssJsExpr(_cssCache.minCss);
    }
    return _cssCache.packedExpr;
  }

  function getEffectiveBundlePartNames() {
    return [...RUNTIME_PARTS];
  }

  function getMangledUnit(unitKey, sig, src, allowMemberProps = true) {
    const hit = _mangledUnitCache.get(unitKey);
    if (hit && hit.sig === sig) return hit;
    if (stats) stats.mangledUnitRuns += 1;
    const tokens = desugarInterpolatedTemplateTokens(mangleSafeLocals(foldStaticCssConstTokens(tokenizeJs(src))));
    const occs = scanModulePoolCandidates(tokens, allowMemberProps);
    const entry = { sig, tokens, occs };
    _mangledUnitCache.set(unitKey, entry);
    return entry;
  }

  // Unified Bundle-Level Shared String & Member-Property Pool Compiler
  function compileUnifiedBundle() {
    const partNames = getEffectiveBundlePartNames();
    const partMeta = [];
    const sigParts = [];

    for (const partName of partNames) {
      const fullPath = path.join(rootDir, partName);
      let sig = getFileSig(fullPath);
      if (partName === 'vendor/effort-slider/slider-coexist.js') {
        const upPath = path.join(rootDir, 'vendor', 'effort-slider', 'upstream-client.js');
        if (fs.existsSync(upPath)) sig += '|' + getFileSig(upPath);
      } else if (partName === 'src/runtime/third-party-guard.js') {
        const compatPath = path.join(rootDir, 'src', 'compat', 'third-party-compat.cjs');
        if (fs.existsSync(compatPath)) sig += '|' + getFileSig(compatPath);
      }
      sigParts.push(`${partName}:${sig}`);
      partMeta.push({ partName, fullPath, sig });
    }

    const totalSig = sigParts.join(';');
    if (_unifiedBundleCache.sig === totalSig) {
      return _unifiedBundleCache;
    }
    if (stats) stats.compileUnifiedRuns += 1;

    const SEP = '\x7f';
    // Lay out bindings in module order. DEFLATE shares repeated text across
    // modules without a second character-index decoder in every renderer.
    const pool = [];
    const partCodeByName = new Map();
    for (const pm of partMeta) {
      let raw = fs.readFileSync(pm.fullPath, 'utf8').replace(/(?:^|[;\n])\s*(['"])use strict\1\s*;?/g, '\n');
      if (pm.partName === 'src/runtime/ripple-worker.js') {
        raw = raw.replace(/const RENDER_WORKER_SRC\s*=\s*(\[[\s\S]*?\]\.join\(''\));/, (m, expr) => {
          try {
            const val = vm.runInNewContext(expr, {}, { timeout: 500 });
            if (typeof val === 'string' && !val.includes(SEP)) return `const RENDER_WORKER_SRC = ${JSON.stringify(val)};`;
          } catch {}
          return m;
        });
      }
      const allowMemberProps = !CH1_NO_MEMBER_PROP_POOL_PARTS.has(pm.partName);
      const unitCodes = preprocessPartToUnits(pm.partName, raw, rootDir, { stripBrowserCjs: true }).map((u) => {
        const uSig = `${pm.sig}:${u.key}:${allowMemberProps ? 1 : 0}`;
        const { tokens, occs } = getMangledUnit(u.key, uSig, u.src, allowMemberProps);
        const selected = [];
        for (const [strVal, list] of occs) {
          const totalOrig = list.reduce((s, x) => s + x.origBytes, 0);
          const length = Buffer.byteLength(strVal);
          const cost = list.reduce((s, x) => s + (x.kind === 'str' ? 2 : 4), 4);
          if ((list.length > 1 && totalOrig > cost + Math.ceil(length * 0.36) + 2) ||
              (length >= 10 && list.some(x => x.kind === 'str') && !strVal.startsWith('^]t'))) {
            selected.push({ strVal, list, totalOrig });
          }
        }
        selected.sort((a, b) => b.list.length - a.list.length || b.totalOrig - a.totalOrig);
        let bindings;
        const plainMin = serializeTokens(tokens);
        const pooledCode = applyModulePoolReplacements(tokens, selected, (activeItems, bodyCode) => {
          // Group common prefixes for compression without changing variable assignments.
          activeItems.sort((a, b) => a.strVal < b.strVal ? -1 : a.strVal > b.strVal ? 1 : 0);
          const varNames = activeItems.map((x) => x.varName);
          bindings = activeItems;
          const bodySep = bodyCode.endsWith(';') || bodyCode.endsWith('}') ? bodyCode : bodyCode + ';';
          return `{let[${varNames.join(',')}]=__agSP.slice(${pool.length},${pool.length + activeItems.length});${bodySep}}`;
        });
        const usePool = bindings && Buffer.byteLength(pooledCode) < Buffer.byteLength(plainMin);
        if (usePool) for (const item of bindings) pool.push(item.strVal);
        const bestBody = usePool ? pooledCode : plainMin;
        const withSemi = bestBody.endsWith(';') || bestBody.endsWith('}') ? bestBody : bestBody + ';';
        return u.prefix + withSemi;
      });

      partCodeByName.set(pm.partName, unitCodes.join('\n'));
    }

    const sharedPoolRaw = pool.join(SEP);
    const split = `.split(${serializeJsonForEval(SEP)});`;
    const header = `globalThis.__agSP=${packTextJsExpr(sharedPoolRaw, 5600)}${split}`;
    const deferred = `globalThis.__agSP=(()=>{const p=_U(),s=p[1];p[1]='';return s})()${split}`;
    const first = partNames[0], last = partNames[partNames.length - 1];
    partCodeByName.set(last, partCodeByName.get(last) + '\ndelete globalThis.__agSP;');
    const body = [...partCodeByName.values()].join('\n');
    const bundleBodyTemplate = deferred + body;
    const bundleCode = header + body;
    partCodeByName.set(first, header + partCodeByName.get(first));
    if (process.env.AG_PRISM_DEV_WATCH !== '1') _mangledUnitCache.clear();
    _unifiedBundleCache = { sig: totalSig, codeHash: computeHash(bundleCode), bundleCode, bundleBodyTemplate, sharedPoolRaw, partCodeByName };
    return _unifiedBundleCache;
  }

  function prepareRuntimePart(partName, rawSource) {
    const normName = String(partName || '').replace(/\\/g, '/');
    const fullPath = path.join(rootDir, normName);
    if (fs.existsSync(fullPath)) {
      try {
        const diskRaw = fs.readFileSync(fullPath, 'utf8');
        if (diskRaw === rawSource) {
          const unified = compileUnifiedBundle();
          if (unified.partCodeByName.has(normName)) {
            return unified.partCodeByName.get(normName);
          }
        }
      } catch {}
    }

    let prepped = rawSource;
    if (normName === 'pulse-vial-bridge.js') {
      prepped = minifyEmbeddedCssTemplate(prepped);
    } else if (normName === 'i18n-locales.js') {
      prepped = compactStaticStringArrayMap(prepped, 'UI_TABLE');
    } else if (normName === 'vendor/effort-slider/slider-coexist.js') {
      const upstreamPath = path.join(rootDir, 'vendor', 'effort-slider', 'upstream-client.js');
      if (fs.existsSync(upstreamPath) && !rawSource.includes('AntigravityCodexEffortSlider = exportsObj')) {
        const upstreamRaw = stripUnusedUpstreamMenuObserver(fs.readFileSync(upstreamPath, 'utf8'));
        const upstreamMin = minifySingleSource(upstreamRaw);
        const wrapperMin = minifySingleSource(rawSource);
        return `globalThis.__agCodexEffortSliderDisableAutoBoot=!0;if(typeof window!=="undefined")window.__agCodexEffortSliderDisableAutoBoot=!0;\n${upstreamMin}\n${wrapperMin}`;
      }
    } else if (normName === 'src/runtime/third-party-guard.js') {
      prepped = preprocessPartToUnits(normName, prepped, rootDir)[0].src;
    }
    const singleOpts = CH1_NO_MEMBER_PROP_POOL_PARTS.has(normName) ? { allowMemberProps: false } : null;
    return minifySingleSource(prepped, singleOpts);
  }

  function readRuntimeBundle() {
    return compileUnifiedBundle().bundleCode;
  }

  function compileBaseInjectTemplate() {
    const unified = compileUnifiedBundle();
    const flatMinCss = readFlatMinCss();
    const combinedRaw = `${flatMinCss.length}|${flatMinCss}${unified.sharedPoolRaw || ''}`;
    const b91Call = packDeflateBase91Expr(combinedRaw, { forceB91: true, callee: 'G.__agB91' });
    const useCombinedB91 = b91Call.startsWith('G.__agB91(');
    const packedCss = useCombinedB91
      ? `((W.__agB91=G.__agB91=${PACK_DEFLATE_B91_DEC}),${b91Call})`
      : readPackedCssExpr();
    const bundle = useCombinedB91 ? unified.bundleBodyTemplate : unified.bundleCode;
    const codeHash = unified.codeHash;
    const cssHashJson = JSON.stringify(computeHash(useCombinedB91 ? flatMinCss : packedCss));
    const codeHashJson = JSON.stringify(codeHash);
    const tpl = getInjectWrapperTemplate();
    const marker = '__AG_INJ_BOOTCFG__';
    const idx = tpl.indexOf(marker);
    const hasUniqueMarker = idx >= 0 && tpl.indexOf(marker, idx + marker.length) === -1;
    if (hasUniqueMarker) {
      const tokenMap = {
        __AG_INJ_CSS__: packedCss,
        __AG_INJ_CSSHASH__: cssHashJson,
        __AG_INJ_CODEHASH__: codeHashJson,
        '__AG_INJ_BUNDLE__();': bundle,
      };
      const applyTokens = (s) =>
        s.replace(/__AG_INJ_CSSHASH__|__AG_INJ_CSS__|__AG_INJ_CODEHASH__|__AG_INJ_BUNDLE__\(\);/g, (m) => tokenMap[m]);
      const basePrefix = applyTokens(tpl.slice(0, idx));
      const baseSuffix = applyTokens(tpl.slice(idx + marker.length));
      const baseSha256 = sha256Text(`${basePrefix}\0${baseSuffix}`);
      return { codeHash, basePrefix, baseSuffix, baseSha256 };
    }
    return { codeHash, basePrefix: null, baseSuffix: null, baseSha256: null, packedCss, bundle, cssHashJson, codeHashJson };
  }

  return {
    clearMemCaches,
    hasCompiledUnifiedBundle,
    getCssSig,
    readCss,
    readPackedCssExpr,
    getEffectiveBundlePartNames,
    compileUnifiedBundle,
    prepareRuntimePart,
    readRuntimeBundle,
    compileBaseInjectTemplate,
  };
}

module.exports = {
  createCh1Compiler,
};
