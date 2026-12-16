// 第十三通道（Ch13 Telemetry 遥测状态栏与实体试管）按需独立构建器：纯静态合法压缩 + 数据池 Deflate/Base91 无损打包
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
const { minifyEmbeddedCssTemplate, serializeTokens, decodeSimpleJsString } = require('../compiler/js-serializer.cjs');
const {
  minifyEmbeddedGlslTemplates,
  desugarInterpolatedTemplateTokens,
  foldStaticCssConstTokens,
} = require('../compiler/part-preprocess.cjs');
const {
  minifyJs,
  minifySingleSource,
  scanModulePoolCandidates,
  applyModulePoolReplacements,
} = require('../compiler/js-string-pool.cjs');
const { packDeflateBase91Expr } = require('../compiler/pack-deflate-b91.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');
const {
  buildExternalPulseShadowCleanupSnippet,
  buildHiddenExternalRestoreSnippet,
} = require('./external-telemetry-restore.cjs');

const TELEMETRY_FILES = Object.freeze([
  'vial-core.js',
  'vendor/pulse-dashboard/capsule-skin.js',
  'vendor/pulse-dashboard/telemetry-popover-layout.js',
  'vendor/pulse-dashboard/telemetry-speed-card.js',
  'vendor/pulse-dashboard/side-question-cid.js',
  'pulse-vial-bridge.js',
  'vendor/pulse-dashboard/inline-fallback.js',
]);

const TELEMETRY_CFG_KEYS = Object.freeze([
  'telemetryModule',
  'telemetryQuotaMode',
  'telemetryMetrics',
  'telemetrySpeedCard',
  'telemetryCardOrder',
  'language',
  'lang',
]);

const TELEMETRY_WRAPPER_TPL =
  '((bC,tH)=>{try{return(__RT__)(bC,tH)}catch(e){return{ok:!1,status: \'error\', channel: \'telemetry\',error:String(e&&e.message||e).slice(0,300),stack:String(e&&e.stack||\'\').slice(0,600)}}})(__BC__,__TH__)';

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

// 纯数据静态压缩：复用共享 L1 packDeflateBase91Expr，优先调用 Ch1 __agB91 并对比 LZSS 择优
function packDataPoolExpr(text) {
  return packDeflateBase91Expr(text, { lzThreshold: 760, sharedGlobal: true, vmTimeoutMs: 6000 });
}

// 编译期将各模块静态 CSS/i18n 表展开为纯字面量（便于跨模块统一字符串池与 Deflate 高倍率压缩）
function preprocessTelemetryEntry(rel, rawSrc) {
  let src = minifyEmbeddedCssTemplate(minifyEmbeddedGlslTemplates(rawSrc));

  if (rel === 'vendor/pulse-dashboard/telemetry-popover-layout.js') {
    src = src.replace(/const CSS=\(\(\)=>\{[\s\S]*?\}\)\(\);/, (m) => {
      try {
        const val = vm.runInNewContext(m.replace(/^const CSS=/, ''), { Z: (s) => s.split('|') }, { timeout: 2500 });
        return typeof val === 'string' ? `const CSS=${serializeJsonForEval(val)};` : m;
      } catch { return m; }
    });
    src = src.replace(/const CSS\s*=\s*\[([\s\S]*?)\]\.join\(''\);/, (m, body) => {
      try {
        const joined = vm.runInNewContext(`[${body}].join('')`, {}, { timeout: 2500 });
        return typeof joined === 'string' ? `const CSS=${serializeJsonForEval(joined)};` : m;
      } catch { return m; }
    });
    src = src.replace(/const RAW_LOCALES\s*=\s*\[([\s\S]*?)\];/, (m, body) => {
      try {
        const arr = vm.runInNewContext(`[${body}]`, {}, { timeout: 2500 });
        if (Array.isArray(arr) && arr.every((x) => typeof x === 'string' && !x.includes('\n'))) {
          return `const RAW_LOCALES=${serializeJsonForEval(arr.join('\n'))}.split("\\n");`;
        }
      } catch {}
      return m;
    });
  } else if (rel === 'vendor/pulse-dashboard/telemetry-speed-card.js') {
    src = src.replace(/const RAW_LOCALES\s*=\s*\{([\s\S]*?)\};/, (m, body) => {
      try {
        const obj = vm.runInNewContext(`({${body}})`, {}, { timeout: 2500 });
        const rows = Object.entries(obj).map(([k, v]) => `${k}=${v}`);
        if (rows.length && rows.every((r) => !r.includes('\n'))) {
          return `const RAW_LOCALES=Object.fromEntries(${serializeJsonForEval(rows.join('\n'))}.split("\\n").map(r=>{const i=r.indexOf("=");return[r.slice(0,i),r.slice(i+1)]}));`;
        }
      } catch {}
      return m;
    });
  } else if (rel === 'vendor/pulse-dashboard/capsule-skin.js') {
    src = src.replace(/const (WD|DIAG)\s*=[\s\S]*?const WCAP\s*=[^;]+;\s*\n/, (m) => {
      try {
        const ctx = {};
        vm.runInNewContext(`${m};globalThis.__W=wpCss;globalThis.__C=CAP;globalThis.__WC=WCAP;`, ctx, { timeout: 2500 });
        if (typeof ctx.__W === 'string' && typeof ctx.__C === 'string' && typeof ctx.__WC === 'string') {
          return `const wpCss=${serializeJsonForEval(ctx.__W)},CAP=${serializeJsonForEval(ctx.__C)},WCAP=${serializeJsonForEval(ctx.__WC)};\n`;
        }
      } catch {}
      return m;
    });
    src = src.replace(/const (TIER_CSS|SHADOW_BASE_CSS)\s*=\s*\[([\s\S]*?)\]\.join\(''\);/g, (m, name, body) => {
      try {
        const joined = vm.runInNewContext(`[${body}].join('')`, {}, { timeout: 2500 });
        return typeof joined === 'string' ? `const ${name}=${serializeJsonForEval(joined)};` : m;
      } catch { return m; }
    });
    src = src.replace(/const FB_ROWS\s*=\s*\{([\s\S]*?)\};/, (m, body) => {
      try {
        const obj = vm.runInNewContext(`({${body}})`, {}, { timeout: 2500 });
        const rows = Object.entries(obj).map(([k, v]) => `${k}=${v}`);
        if (rows.length && rows.every((r) => !r.includes('\n'))) {
          return `const FB_ROWS=Object.fromEntries(${serializeJsonForEval(rows.join('\n'))}.split("\\n").map(r=>{const i=r.indexOf("=");return[r.slice(0,i),r.slice(i+1)]}));`;
        }
      } catch {}
      return m;
    });
  } else if (rel === 'vendor/pulse-dashboard/inline-fallback.js') {
    src = src.replace(/try\s*\{\s*root\.__agPrismTelemetry\?\.destroy\?\.\(\);\s*\}\s*catch\s*\{\}\s*if\s*\([^)]+\)\s*\{\s*try\s*\{\s*window\.__agPrismTelemetry\?\.destroy\?\.\(\);\s*\}\s*catch\s*\{\}\s*\}/, '');
  } else if (rel === 'pulse-vial-bridge.js') {
    const iN = src.indexOf('let N=null');
    const iCut = src.indexOf(',PV=');
    const iL0 = src.indexOf(',L0=Z(');
    if (iN >= 0 && iCut > iN && iL0 > iCut) {
      try {
        const ctx = { G: {} };
        vm.runInNewContext(`${src.slice(iN, iL0)};globalThis.__C=CSS;globalThis.__U=U0;`, ctx, { timeout: 2500 });
        if (typeof ctx.__C === 'string' && typeof ctx.__U === 'string') {
          src = `${src.slice(0, iCut)},CSS=${serializeJsonForEval(ctx.__C)},U0=${serializeJsonForEval(ctx.__U)}${src.slice(iL0)}`;
        }
      } catch {}
    }
    src = src.replace(
      /\(function\(r,f\)\{typeof exports==='object'\?module\.exports=f\(r,require\([^)]+\)(?:,require\([^)]+\))?\):r\.__agCsPulseVialBridge=f\(r,r\.__agPrismCapsuleSkin(?:,r\.__agCsSideQuestionCid)?\)\}\)/,
      '(function(r,f){r.__agCsPulseVialBridge=f(r,r.__agPrismCapsuleSkin,r.__agCsSideQuestionCid)})'
    );
  }

  src = src
    .replace(/(?:^|[;\n])\s*(['"])use strict\1\s*;?/g, '')
    .replace(/'use strict';|"use strict";/g, '')
    .replace(/\bif\s*\(\s*typeof\s+module\s*===\s*['"]object['"]\s*(?:&&\s*module\s*)?&&\s*module\.exports\s*\)\s*\{\s*module\.exports\s*=\s*[^}]+\}\s*else\s*\{/g, '{')
    .replace(/\bif\s*\(\s*typeof\s+module\s*===\s*['"]object['"]\s*(?:&&\s*module\s*)?&&\s*module\.exports\s*\)\s*module\.exports\s*=\s*[^;]+;\s*else\b/g, '')
    .replace(/\bif\s*\(\s*typeof\s+module\s*===\s*['"]object['"]\s*(?:&&\s*module\s*)?&&\s*module\.exports\s*\)\s*module\.exports\s*=\s*[^;}\n]+;?(?!\s*else\b)/g, '')
    .replace(/if\s*\(\s*typeof\s+module\s*===\s*['"]object['"]\s*&&\s*module\.exports\s*\)\s*module\.exports\s*=\s*A\s*;?/g, '')
    .replace(/typeof\s+globalThis\s*!==\s*['"]undefined['"]\s*\?\s*globalThis\s*:\s*\(\s*typeof\s+window\s*!==\s*['"]undefined['"]\s*\?\s*window\s*:\s*(?:this|null|\{\})\s*\)/g, 'globalThis')
    .replace(/typeof\s+globalThis\s*!==\s*['"]undefined['"]\s*\?\s*globalThis\s*:\s*typeof\s+window\s*!==\s*['"]undefined['"]\s*\?\s*window\s*:\s*(?:this|null|\{\})/g, 'globalThis')
    .replace(/typeof\s+globalThis\s*!==\s*['"]undefined['"]\s*\?\s*globalThis\s*:\s*window\b/g, 'globalThis');

  return minifyJs(src);
}

// 单层合并 + 宿卫/挂载器统一入池 + 静态纯数据/成员属性池 Deflate/Base91 打包（0 eval, 0 new Function）
function compileMergedTelemetryPayload(entries) {
  const bodies = entries.map((e) => preprocessTelemetryEntry(e.rel, fs.readFileSync(e.fullPath, 'utf8'))).filter(Boolean);
  if (!bodies.length) return '';
  // 仅对惰性挂载体执行全局别名提升，防止 SAFE_ALIAS_GLOBALS（如 clearTimeout/setTimeout）越过轻量守卫提前求值
  const mangledBodies = serializeTokens(mangleSafeLocals(foldStaticCssConstTokens(tokenizeJs(`(()=>{${bodies.join(';')}})()`))));
  const cleanupDomSnippet =
    buildExternalPulseShadowCleanupSnippet({ docRef: 'doc', queryAllFn: 'queryAll', includePrismHostAttrs: false, fallbackSelector: '[data-ag-prism-fallback="1"]', wrapTry: false }) +
    buildHiddenExternalRestoreSnippet({ docRef: 'doc', queryAllFn: 'queryAll', hiddenPropsVar: 'hiddenProps', camelFallback: false, wrapTry: false });
  const rawShell = `'use strict';const winRef=typeof window!=='undefined'?window:null,docRef=typeof document!=='undefined'?document:null;${CHANNEL_MAIN_FRAME_HOST_GUARD}
const globalRoot=globalThis,win=winRef||globalRoot,doc=docRef||document,globalKeys='__agPrismTelemetry __agVialCore __agPrismCapsuleSkin __agCsPulseCardLayout __agCsTelemetrySpeedCard __agCsPulseVialBridge __agCsPulseBridgeInst __agCsSideQuestionCid __agPrismSqStoreRef'.split(' '),hiddenProps='display position left top width height opacity pointer-events visibility overflow'.split(' '),getPrismApi=()=>win.__agPrism||win.__agClaudeStyle,queryAll=(node,sel)=>node?.querySelectorAll?.(sel)||[],getGlobal=idx=>win[globalKeys[idx]]||globalRoot[globalKeys[idx]];
const saveGlobal=(key,val)=>{if(val)try{win[key]=globalRoot[key]=val}catch{}};
const cleanupTelemetry=()=>{try{getPrismApi()?.detachTelemetry?.()}catch{}for(const idx of[6,0])try{getGlobal(idx)?.destroy?.()}catch{}try{${cleanupDomSnippet}}catch{}for(const key of globalKeys)try{delete win[key];delete globalRoot[key]}catch{}};
const mountTelemetry=()=>{if(needDomMarkerOnReady&&!hasDomMarker()&&(isPlainHttpLocalhost||!/\\bantigravity\\b/i.test(''+(doc.title||''))))return{ok:!1,status:'skipped-non-host'};let liveCfg=null;try{const state=getPrismApi()?.getState?.();if(state?.cfg&&typeof state.cfg==='object')liveCfg=state.cfg}catch{}const telemetryMode=liveCfg?.telemetryModule;if(telemetryMode==='off'||telemetryMode===!1){cleanupTelemetry();return{ok:!0,status:'off',skippedByLiveCfg:!0}}const effectiveCfg=liveCfg||bC,existingTel=getGlobal(0);if(existingTel&&existingTel.__prismCodeHash===tH&&[1,2,5,7].every(getGlobal)){try{existingTel.sync?.(effectiveCfg)}catch{}try{getPrismApi()?.syncTelemetry?.()}catch{}return{ok:!0,reused:!0,codeHash:tH}}cleanupTelemetry();globalThis.__PRISM_TEL_BODY__;const mountedTel=getGlobal(0);if(mountedTel&&typeof mountedTel==='object'){mountedTel.__prismCodeHash=tH;saveGlobal(globalKeys[0],mountedTel)}for(const idx of[1,2,3,4,5,7])saveGlobal(globalKeys[idx],getGlobal(idx));try{mountedTel?.sync?.(effectiveCfg)}catch{}try{getPrismApi()?.syncTelemetry?.()}catch{}try{getPrismApi()?.syncAbsorbed?.()}catch{}return{ok:!0,status:'mounted',codeHash:tH}};
if((needDomMarkerOnReady||!doc.documentElement)&&doc.addEventListener){doc.addEventListener('DOMContentLoaded',()=>{try{mountTelemetry()}catch{}},{once:!0});return{ok:!0,status:'deferred',codeHash:tH}}return mountTelemetry()`;
  const mangledShell = serializeTokens(mangleSafeLocals(tokenizeJs(`((bC,tH)=>{${rawShell}})`))).replace(/^\(\(bC,tH\)=>\{/, '').replace(/\}\)$/, '');
  const buildCombined = (bodyExpr) => mangledShell.replace('globalThis.__PRISM_TEL_BODY__', () => bodyExpr);
  const combined = buildCombined(mangledBodies);
  const baseBodies = minifySingleSource(`(()=>{${bodies.join(';')}})()`, { allowMemberProps: false });
  const baseline = '(bC,tH)=>{__BODY__}'.replace('__BODY__', () => minifyJs(buildCombined(baseBodies)));

  try {
    const tokens = desugarInterpolatedTemplateTokens(foldStaticCssConstTokens(tokenizeJs(combined)));
    const prevSig = new Array(tokens.length).fill(null);
    const nextSig = new Array(tokens.length).fill(null);
    let last = null;
    for (let i = 0; i < tokens.length; i++) { prevSig[i] = last; if (tokens[i].type !== 'ws' && tokens[i].type !== 'nl') last = tokens[i]; }
    last = null;
    for (let i = tokens.length - 1; i >= 0; i--) { nextSig[i] = last; if (tokens[i].type !== 'ws' && tokens[i].type !== 'nl') last = tokens[i]; }
    let wVar = null, dVar = null, gVar = null, guardEndIdx = 0;
    for (let i = 2; i < tokens.length; i++) {
      if (tokens[i].type === 'id' && tokens[i].val === 'typeof' && prevSig[i]?.val === '=') {
        let eq = i - 1; while (eq > 0 && tokens[eq] !== prevSig[i]) eq--;
        const vName = prevSig[eq]?.val;
        if (!wVar && vName && nextSig[i]?.val === 'window') wVar = vName;
        if (!dVar && vName && nextSig[i]?.val === 'document') dVar = vName;
      }
      if (dVar && tokens[i].type === 'id' && tokens[i].val === 'globalThis' && prevSig[i]?.val === '=') {
        let eq = i - 1; while (eq > 0 && tokens[eq] !== prevSig[i]) eq--;
        gVar = prevSig[eq]?.val || null;
        guardEndIdx = i;
        break;
      }
    }
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i], p = prevSig[i], nx = nextSig[i];
      if (gVar && i > guardEndIdx && t.type === 'id' && t.val === 'globalThis' && (!p || (p.val !== '.' && p.val !== '?.' && p.val !== 'typeof' && p.val !== 'let' && p.val !== 'const' && p.val !== 'var' && p.val !== 'function' && p.val !== 'class')) && (!nx || (nx.val !== ':' && nx.val !== '=' && nx.val !== '=>'))) {
        t.val = gVar;
      }
      if (i > guardEndIdx && t.type === 'id' && t.val === 'typeof' && (nx?.val === 'window' || nx?.val === 'document')) {
        const rep = nx.val === 'window' ? wVar : dVar;
        let k = i + 1; while (k < tokens.length && tokens[k] !== nx) k++;
        const op = nextSig[k];
        if (rep && op && (op.val === '!==' || op.val === '!=' || op.val === '===' || op.val === '==' || op.val === '<')) {
          let m = k + 1; while (m < tokens.length && tokens[m] !== op) m++;
          const rhs = nextSig[m];
          if (rhs && ((op.val !== '<' && rhs.type === 'lit' && /^['"]undefined['"]$/.test(rhs.val)) || (op.val === '<' && rhs.type === 'lit' && /^['"]u['"]$/.test(rhs.val)))) {
            let endR = m + 1; while (endR < tokens.length && tokens[endR] !== rhs) endR++;
            if (endR >= i + 4) {
              const isNeg = op.val === '===' || op.val === '==';
              for (let z = i; z <= endR; z++) tokens[z] = { type: 'ws', val: '' };
              tokens[i] = { type: 'punc', val: '(' };
              tokens[i + 1] = { type: 'punc', val: '!' };
              if (!isNeg) tokens[i + 2] = { type: 'punc', val: '!' };
              tokens[endR - 1] = { type: 'id', val: rep };
              tokens[endR] = { type: 'punc', val: ')' };
            }
          }
        }
      }
    }
    const reTokens = tokenizeJs(serializeTokens(tokens));
    const prev2 = new Array(reTokens.length).fill(null);
    const next2 = new Array(reTokens.length).fill(null);
    last = null;
    for (let i = 0; i < reTokens.length; i++) { prev2[i] = last; if (reTokens[i].type !== 'ws' && reTokens[i].type !== 'nl') last = reTokens[i]; }
    last = null;
    for (let i = reTokens.length - 1; i >= 0; i--) { next2[i] = last; if (reTokens[i].type !== 'ws' && reTokens[i].type !== 'nl') last = reTokens[i]; }
    const occurrences = scanModulePoolCandidates(reTokens, true);
    for (let i = 0; i < reTokens.length; i++) {
      const t = reTokens[i], p = prev2[i], nx = next2[i];
      if (t.type === 'id' && (t.val === 'window' || t.val === 'document') && (!p || (p.val !== '.' && p.val !== '?.' && p.val !== 'typeof' && p.val !== 'let' && p.val !== 'const' && p.val !== 'var' && p.val !== 'function' && p.val !== 'class' && p.val !== '{' && p.val !== ',')) && (!nx || (nx.val !== ':' && nx.val !== '=' && nx.val !== '=>'))) {
        const rep = t.val === 'window' ? wVar : dVar;
        if (rep && nx && (nx.val === '.' || nx.val === '?.')) t.val = rep;
      }
      if (t.type !== 'lit' || (t.val[0] !== "'" && t.val[0] !== '"')) continue;
      if (p?.val === '?' && nx?.val === ':') {
        const s = decodeSimpleJsString(t.val);
        if (s && !s.includes('\x7f') && Buffer.byteLength(s, 'utf8') >= 10) {
          if (!occurrences.has(s)) occurrences.set(s, []);
          occurrences.get(s).push({ kind: 'str', startIdx: i, endIdx: i, origBytes: Buffer.byteLength(t.val, 'utf8') });
        }
      } else if (nx?.val !== ':' && (!p || !['case', 'import', 'export', 'from'].includes(p.val))) {
        const s = decodeSimpleJsString(t.val);
        if (s && !s.includes('\x7f') && Buffer.byteLength(s, 'utf8') >= 12) {
          const list = occurrences.get(s) || [];
          if (!list.some((x) => x.startIdx === i)) {
            list.push({ kind: 'str', startIdx: i, endIdx: i, origBytes: Buffer.byteLength(t.val, 'utf8') });
            occurrences.set(s, list);
          }
        }
      }
    }
    const selected = [];
    for (const [strVal, list] of occurrences.entries()) {
      const valBytes = Buffer.byteLength(strVal, 'utf8');
      const count = list.length;
      const totalOrig = list.reduce((s, x) => s + x.origBytes, 0);
      const hasStrLit = list.some((x) => x.kind === 'str');
      const replEst = list.reduce((s, x) => s + (x.kind === 'str' ? 2 : 4), 0);
      const netGain = totalOrig - replEst;
      if ((count >= 2 && netGain > valBytes * 0.72 + 3) || (hasStrLit && valBytes >= 8)) {
        selected.push({ strVal, list, totalOrig, netGain });
      }
    }
    if (selected.length > 0) {
      selected.sort((a, b) => (a.strVal < b.strVal ? -1 : a.strVal > b.strVal ? 1 : 0));
      const packedRaw = applyModulePoolReplacements(reTokens, selected, (activeItems, bodyCode) => {
        const varNames = activeItems.map((x) => x.varName);
        const joined = activeItems.map((x) => x.strVal).join('\x7f');
        const poolExpr = packDataPoolExpr(joined);
        const iStrict = bodyCode.indexOf("'use strict';");
        const safeBody = iStrict > 0
          ? bodyCode.slice(0, iStrict).replace(/=(setTimeout|clearTimeout|setInterval|clearInterval|performance)(?=[,;])/g, (_, gn) => `=(typeof ${gn}<'u'?${gn}:void 0)`) + bodyCode.slice(iStrict)
          : bodyCode;
        return '(bC,tH)=>{\'use strict\';const[__VARS__]=__POOL__.split("\\x7f");__BODY__}'
          .replace('__VARS__', () => varNames.join(','))
          .replace('__POOL__', () => poolExpr)
          .replace('__BODY__', () => safeBody);
      });
      const packed = packedRaw ? minifyJs(packedRaw) : '';
      if (packed && Buffer.byteLength(packed, 'utf8') + 20 < Buffer.byteLength(baseline, 'utf8')) {
        new vm.Script(packed, { filename: 'telemetry-channel-bundle.js' });
        return packed;
      }
    }
  } catch {}

  return baseline;
}

function createTelemetryChannelBuilders({ rootDir, readConfig, bundleCache }) {
  function resolveCfg(config) {
    if (config && typeof config === 'object') return reconcileConfigAliases(config);
    return typeof readConfig === 'function' ? readConfig() : {};
  }

  function shouldEnableTelemetry(config = null) {
    const cfg = resolveCfg(config);
    return cfg.telemetryModule !== 'off' && cfg.telemetryModule !== false;
  }

  function readCompiledTelemetryAssets(opts = null) {
    const sigParts = [];
    const fileEntries = [];
    for (const rel of TELEMETRY_FILES) {
      const fullPath = path.join(rootDir, ...rel.split('/'));
      if (fs.existsSync(fullPath)) {
        fileEntries.push({ rel, fullPath });
        sigParts.push(`${rel}:${getFileSig(fullPath)}`);
      } else {
        sigParts.push(`${rel}:none`);
      }
    }
    if (
      !fileEntries.some((e) => e.rel === 'vial-core.js') ||
      !fileEntries.some((e) => e.rel === 'vendor/pulse-dashboard/capsule-skin.js') ||
      !fileEntries.some((e) => e.rel === 'pulse-vial-bridge.js') ||
      !fileEntries.some((e) => e.rel === 'vendor/pulse-dashboard/inline-fallback.js')
    ) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }

    const sig = `v2|${sigParts.join('|')}`;
    const cachePath = resolveBundleCachePathOption(opts);
    const hasCache = Boolean(
      bundleCache &&
      typeof bundleCache.getChannelMemCache === 'function' &&
      typeof bundleCache.resolveChannelAssetsWithDiskCache === 'function'
    );
    const curMem = hasCache ? bundleCache.getChannelMemCache('telemetry') : null;
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) return curMem;

    const compileFn = () => {
      const minRuntime = compileMergedTelemetryPayload(fileEntries);
      const codeHash = minRuntime ? computeHash(minRuntime) : '';
      return { minRuntime, codeHash };
    };
    if (!hasCache) return { sig, ...compileFn() };

    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'telemetry',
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

  function buildTelemetryChannelExpression(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts, TELEMETRY_CFG_KEYS);
    const cfg = resolveCfg(resolvedCfg);
    if (!shouldEnableTelemetry(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledTelemetryAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';

    const bootCfgJson = serializeJsonForEval({
      telemetryModule: cfg.telemetryModule,
      telemetryQuotaMode: cfg.telemetryQuotaMode,
      ...(typeof cfg.telemetryMetrics === 'string' && cfg.telemetryMetrics ? { telemetryMetrics: cfg.telemetryMetrics } : {}),
      ...(cfg.telemetrySpeedCard === true ? { telemetrySpeedCard: true } : {}),
      ...(cfg.telemetryCardOrder !== undefined ? { telemetryCardOrder: cfg.telemetryCardOrder } : {}),
      language: cfg.language,
      ...(cfg.__fallbackDelayMs !== undefined ? { __fallbackDelayMs: cfg.__fallbackDelayMs } : {}),
    });
    const hashJson = serializeJsonForEval(codeHash);
    const tplMap = { __BC__: bootCfgJson, __TH__: hashJson, __RT__: minRuntime };

    return tagChannelExpressionHash(
      TELEMETRY_WRAPPER_TPL.replace(/__BC__|__TH__|__RT__/g, (m) => tplMap[m]),
      codeHash
    );
  }

  return {
    shouldEnableTelemetry,
    readCompiledTelemetryAssets,
    buildTelemetryChannelExpression,
  };
}

module.exports = {
  TELEMETRY_FILES,
  createTelemetryChannelBuilders,
};
