// 运行时模块清单常量、GLSL/模板预处理、死函数裁剪与静态 CSS 常量折叠
'use strict';

const fs = require('fs');
const path = require('path');
const {
  DEFAULT_SYNC_SUBDIRS,
  isSafeManagedRelPath,
  shouldExcludeSyncRelPath,
  collectManagedSubdirFiles,
} = require('../utils/sync-manifest.cjs');
const { minifyCss, serializeJsValue } = require('./css-pack.cjs');
const { minifyGlsl } = require('./glsl-minifier.cjs');
const { JS_KEYWORDS, tokenizeJs } = require('./js-tokenizer.cjs');
const { buildGuardProvidersTable } = require('../compat/third-party-compat.cjs');
const {
  serializeTokens,
  decodeSimpleJsString,
  hasLoneUtf16Surrogate,
  decodeSimpleTemplateBody,
  compactStaticStringArrayMap,
  minifyEmbeddedCssTemplate,
} = require('./js-serializer.cjs');

// 按需独立通道模块（不打入 Channel 1 主包以严控体积 < 390 KB，仍纳入 SYNC_ROOT_FILES 随安装包/热更新同步）
const DEFERRED_ROOT_MODULES = [
  'i18n-locales.js',
  'crystal-prism-core.js',
  'dual-mascot-rig.js',
  'settings-panel.js',
  'usage-core.js',
  'home-studio-panel.js',
  'vial-core.js',
  'pulse-vial-bridge.js',
  'host-workbench-enhancer.js',
  'context-menu-btw.js',
];

const RUNTIME_PARTS = [
  'src/runtime/dom-bus.js',
  'src/runtime/reduced-motion-guard.js',
  'src/runtime/markdown-single-tilde-guard.js',
  'src/runtime/font-customizer.js',
  'src/runtime/titlebar-overlay.js',
  'src/runtime/holiday-snow-enhancer.js',
  'src/runtime/ripple-worker.js',
  'src/runtime/strict-input-focus.js',
  'src/runtime/battery-power-guard.js',
  'src/runtime/third-party-guard.js',
  'i18n-core.js',
  'animated-icons.js',
  'motion-engine.js',
  'ripple-core.js',
  'conv-aura.js',
  'smooth-caret.js',
  'home-ripple-host.js',
  'model-glyph-crystal.js',
  'stream-choreography.js',
  'prism-rim-canvas.js',
  'ui-runtime.js',
];

const REPO_ROOT_DIR = path.resolve(__dirname, '..', '..');

const SYNC_SUBDIRS = DEFAULT_SYNC_SUBDIRS;

const BASE_SYNC_ROOT_FILES = Object.freeze([
  'plugin.json',
  'package.json',
  'README.md',
  'README.en.md',
  'CHANGELOG.md',
  'LICENSE',
  'THIRD_PARTY_NOTICES.md',
  'config.example.json',
  'cdp.js',
  'inject.js',
  'remove.js',
  'style.css',
  'tools/install-plugin.cjs',
  'workbench/app.js',
  ...DEFERRED_ROOT_MODULES,
  ...RUNTIME_PARTS.filter((p) => !p.includes('/')),
]);

/**
 * 动态拼装同步文件总表（兼容旧版 <= v1.0.8-beta.3 在线同步仅消费 SYNC_ROOT_FILES 的路径）：
 * 基础根目录/工具受管文件 + 实时扫描 src/ 下全部合法运行期文件（去重、POSIX 相对路径、自动过滤非运行期垃圾文件与 symlink）。
 */
function buildSyncRootFiles(rootDir = REPO_ROOT_DIR) {
  const out = [];
  const seen = new Set();
  const pushUnique = (rel) => {
    const normalized = String(rel || '').replace(/\\/g, '/');
    if (!normalized || !isSafeManagedRelPath(normalized) || shouldExcludeSyncRelPath(normalized)) return;
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(normalized);
  };
  for (const rel of BASE_SYNC_ROOT_FILES) {
    pushUnique(rel);
  }
  for (const rel of collectManagedSubdirFiles(rootDir, 'src')) {
    pushUnique(rel);
  }
  return out;
}

const SYNC_ROOT_FILES = buildSyncRootFiles(REPO_ROOT_DIR);

function minifyEmbeddedGlslTemplates(src) {
  if (!src.includes('#version 300 es')) return src;
  return src.replace(/`(\s*#version\s+300\s+es\b(?:\\[\s\S]|(?!\$\{)[^`\\])*)`/g, (full, body) => {
    const decoded = decodeSimpleTemplateBody(body);
    if (decoded === null) return full;
    const min = minifyGlsl(decoded);
    return JSON.stringify(min);
  });
}

function stripJsFunctionsByName(src, replacementsByName) {
  const tokens = tokenizeJs(src);
  const out = [];
  const nextSig = (idx) => {
    for (let j = idx; j < tokens.length; j++) {
      if (tokens[j].type !== 'ws' && tokens[j].type !== 'nl') return j;
    }
    return -1;
  };
  const prevSigVal = (list) => {
    for (let k = list.length - 1; k >= 0; k--) {
      if (list[k].type !== 'ws' && list[k].type !== 'nl') return list[k].val;
    }
    return '';
  };
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    const prevV = prevSigVal(out);
    if (tk.type === 'id' && tk.val === 'function' && (!prevV || prevV === ';' || prevV === '}' || prevV === '{')) {
      const nameIdx = nextSig(i + 1);
      const nameTk = nameIdx >= 0 ? tokens[nameIdx] : null;
      if (nameTk && nameTk.type === 'id' && Object.prototype.hasOwnProperty.call(replacementsByName, nameTk.val)) {
        const parenStart = nextSig(nameIdx + 1);
        if (parenStart >= 0 && tokens[parenStart].type === 'punc' && tokens[parenStart].val === '(') {
          let pDepth = 0;
          let pEnd = -1;
          for (let j = parenStart; j < tokens.length; j++) {
            const t = tokens[j];
            if (t.type === 'punc' && t.val === '(') pDepth++;
            else if (t.type === 'punc' && t.val === ')') {
              pDepth--;
              if (pDepth === 0) { pEnd = j; break; }
            }
          }
          const braceStart = pEnd >= 0 ? nextSig(pEnd + 1) : -1;
          if (braceStart >= 0 && tokens[braceStart].type === 'punc' && tokens[braceStart].val === '{') {
            let bDepth = 0;
            let bEnd = -1;
            for (let j = braceStart; j < tokens.length; j++) {
              const t = tokens[j];
              if (t.type === 'lit' && t.val.endsWith('${')) bDepth++;
              else if (t.type === 'punc' && t.val === '{') bDepth++;
              else if (t.type === 'punc' && t.val === '}') {
                bDepth--;
                if (bDepth === 0) { bEnd = j; break; }
              }
            }
            if (bEnd >= 0) {
              const repl = replacementsByName[nameTk.val];
              if (repl) out.push(...tokenizeJs(repl));
              else out.push({ type: 'punc', val: ';' });
              i = bEnd;
              continue;
            }
          }
        }
      }
    }
    out.push(tk);
  }
  return serializeTokens(out);
}

const UPSTREAM_DEAD_VARS = new Set([
  'SET_TITLE_I18N',
  'SET_HEAD_I18N',
  'SETTINGS_SCHEMA',
  'SETTINGS_VERSION',
  '_S_K',
  '_tr',
  '_SAN_HOME_RE',
  'FILL_RADIUS_CSS',
  'TRACK_HEIGHT',
  'BASE_SPEEDUP',
  'MIN_HEIGHT_SLOTS',
  'CLAUDE_ROWS',
  'CLAUDE_KNOB_W',
  'CLAUDE_KNOB_H',
  'CLAUDE_KNOB_R',
  'TRACE_CAPACITY',
  'traceRingBuffer',
]);

const UPSTREAM_DEAD_CALLS = new Set(['tracePush']);

function stripUpstreamDeadVarsAndCalls(src) {
  const tokens = tokenizeJs(src);
  const out = [];
  const nextSig = (idx) => {
    for (let j = idx; j < tokens.length; j++) {
      if (tokens[j].type !== 'ws' && tokens[j].type !== 'nl') return j;
    }
    return -1;
  };
  const prevSig = (list) => {
    for (let k = list.length - 1; k >= 0; k--) {
      if (list[k].type !== 'ws' && list[k].type !== 'nl') return list[k];
    }
    return null;
  };
  const findMatchingParen = (openIdx) => {
    let depth = 0;
    for (let j = openIdx; j < tokens.length; j++) {
      const t = tokens[j];
      if (t.type === 'punc' && t.val === '(') depth++;
      else if (t.type === 'punc' && t.val === ')') {
        depth--;
        if (depth === 0) return j;
      }
    }
    return -1;
  };

  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    const prev = prevSig(out);

    // 1) Strip non-declaration calls like tracePush(...) with balanced parens across multiline/nested args
    if (tk.type === 'id' && UPSTREAM_DEAD_CALLS.has(tk.val)) {
      const isDeclOrMember = prev && (prev.val === 'function' || prev.val === '.' || prev.val === '?.');
      const parenStart = !isDeclOrMember ? nextSig(i + 1) : -1;
      if (parenStart >= 0 && tokens[parenStart].type === 'punc' && tokens[parenStart].val === '(') {
        const parenEnd = findMatchingParen(parenStart);
        if (parenEnd >= 0) {
          const after = nextSig(parenEnd + 1);
          const hasSemi = after >= 0 && tokens[after].type === 'punc' && tokens[after].val === ';';
          const isStmtStart = !prev || prev.val === ';' || prev.val === '{' || prev.val === '}';
          const isControlBody = prev && (prev.val === ')' || prev.val === 'else' || prev.val === 'do');
          if (isStmtStart) {
            i = hasSemi ? after : parenEnd;
            continue;
          }
          if (isControlBody) {
            out.push({ type: 'punc', val: ';' });
            i = hasSemi ? after : parenEnd;
            continue;
          }
          out.push({ type: 'id', val: 'void' }, { type: 'ws', val: ' ' }, { type: 'lit', val: '0' });
          i = parenEnd;
          continue;
        }
      }
    }

    // 2) Strip dead var declarations (including nested objects and comma-separated declarators, preserving LEGACY_SETTINGS_KEY)
    if (tk.type === 'id' && tk.val === 'var' && (!prev || prev.val === ';' || prev.val === '}' || prev.val === '{')) {
      const decls = [];
      let bd = 0, pd = 0, brd = 0, semiIdx = -1, curStart = i + 1;
      for (let j = i + 1; j < tokens.length; j++) {
        const t = tokens[j];
        if (t.type === 'lit' && t.val.endsWith('${')) bd++;
        else if (t.type === 'punc') {
          if (t.val === '{') bd++;
          else if (t.val === '}') bd--;
          else if (t.val === '(') pd++;
          else if (t.val === ')') pd--;
          else if (t.val === '[') brd++;
          else if (t.val === ']') brd--;
          else if (bd === 0 && pd === 0 && brd === 0) {
            if (t.val === ',') {
              decls.push([curStart, j - 1]);
              curStart = j + 1;
            } else if (t.val === ';') {
              decls.push([curStart, j - 1]);
              semiIdx = j;
              break;
            }
          }
        }
      }
      if (semiIdx >= 0 && decls.length > 0) {
        const parsed = decls.map(([sIdx, eIdx]) => {
          const nIdx = nextSig(sIdx);
          const name = nIdx >= 0 && nIdx <= eIdx && tokens[nIdx].type === 'id' ? tokens[nIdx].val : '';
          return { sIdx, eIdx, dead: Boolean(name && UPSTREAM_DEAD_VARS.has(name)) };
        });
        if (parsed.some((d) => d.dead)) {
          const kept = parsed.filter((d) => !d.dead);
          if (kept.length > 0) {
            out.push({ type: 'id', val: 'var' }, { type: 'ws', val: ' ' });
            kept.forEach((d, kIdx) => {
              if (kIdx > 0) out.push({ type: 'punc', val: ',' });
              for (let k = d.sIdx; k <= d.eIdx; k++) out.push(tokens[k]);
            });
            out.push({ type: 'punc', val: ';' });
          } else if (prev && prev.val !== ';' && prev.val !== '{' && prev.val !== '}') {
            out.push({ type: 'punc', val: ';' });
          }
          i = semiIdx;
          continue;
        }
      }
    }

    out.push(tk);
  }
  return serializeTokens(out);
}

function stripUnusedUpstreamMenuObserver(src) {
  const preCleaned = stripUpstreamDeadVarsAndCalls(src)
    .replace(/if\s*\(\s*typeof\s+window\s*!==\s*"undefined"\s*&&[\s\S]*?(?=\nreturn\s*\{)/, '')
    .replace(/(var\s+SLIDER_CSS\s*=\s*)("(?:\\.|[^"\\])*")/, (full, p1, lit) => {
      try {
        const rawCss = JSON.parse(lit);
        const cleaned = rawCss
          .replace(/(?<=^|\})[^{}]*\.ces-set[^{}]*\{[^{}]*\}/g, '')
          .replace(/\.ces-panel-shaking,\s*/g, '');
        return p1 + serializeJsValue(minifyCss(cleaned));
      } catch {
        return full;
      }
    });
  return stripJsFunctionsByName(preCleaned, {
    schemaDefaults: 'function schemaDefaults(){return{v:1,motion:"fast",ticks:"highlight"};}',
    normalizeSettings: 'function normalizeSettings(r){var b={v:1,motion:"fast",ticks:"highlight"};if(!r||typeof r!=="object")return b;if(r.motion==="fast"||r.motion==="quick"||r.motion==="full")b.motion=r.motion;else if(!r.motion&&r.reducedMotion===true)b.motion="quick";if(r.ticks==="highlight"||r.ticks==="dim"||r.ticks==="hidden")b.ticks=r.ticks;return b;}',
    installMenuObserver: 'function installMenuObserver(){return{stop:function(){},rescan:function(){},getCurrent:function(){return null;}};}',
    openSettingsPanel: 'function openSettingsPanel(){return function(){};}',
    installSettingsUi: 'function installSettingsUi(){return{stop:function(){}};}',
    findInferenceRow: '',
    traceClear: '',
    tracePush: '',
    _getSlI18n: '',
    _isZhLang: '',
    _sanTr: '',
    findSeatEffort: 'function findSeatEffort(){return null;}',
    starCountFor: '',
    resetSettings: '',
    writeSettings: '',
    dumpTrace: '',
    particleCountFor: '',
    starBrightnessFor: '',
  });
}

function stripBrowserRuntimeCjsWrappers(rawSource) {
  if (typeof rawSource !== 'string' || !rawSource) return rawSource;
  const lines = rawSource.split(/\r?\n/);
  const n = lines.length;
  const cleanOuter = (seg) => seg
    .replace(/\bif\s*\(\s*typeof\s+module\s*===\s*['"]object['"]\s*(?:&&\s*module\s*)?&&\s*(?:typeof\s+)?module\.exports(?:\s*===\s*['"]object['"])?\s*\)\s*(?:\{[^}]*\}|[^\n;]+;)\s*\r?\n?\s*else\b\s*/g, '')
    .replace(/\belse\s+if\s*\(\s*typeof\s+module\s*===\s*['"]object['"]\s*&&\s*module\.exports\s*\)\s*(?:\{\s*module\.exports\s*=\s*[^;{}]+;\s*\}|module\.exports\s*=\s*[^;]+;?)/g, '')
    .replace(/\bif\s*\(\s*typeof\s+module\s*===\s*['"]object['"]\s*(?:&&\s*module\s*)?&&\s*(?:typeof\s+)?module\.exports(?:\s*===\s*['"]object['"])?\s*\)\s*(?:\{\s*module\.exports\s*=\s*[^;{}]+;\s*\}|module\.exports\s*=\s*[^;]+;?)/g, '')
    .replace(/\btypeof\s+module\s*<\s*['"]u['"]\s*&&\s*\(\s*module\.exports\s*=\s*[^)]+\)\s*;?/g, '')
    .replace(/\bif\s*\(\s*typeof\s+window\s*(?:!==\s*['"]undefined['"]|<\s*['"]u['"])\s*&&\s*window\s*(?:&&\s*window\s*)?!==\s*(?:root|r)\s*\)\s*(?:\{[^}]*\}|[^;\n]+;)/g, '')
    .replace(/typeof\s+globalThis\s*(?:!==\s*['"]undefined['"]|<\s*['"]u['"])\s*\?\s*globalThis\s*:\s*(?:typeof\s+window\s*(?:!==\s*['"]undefined['"]|<\s*['"]u['"])\s*\?\s*window\s*:\s*(?:this|null)|window|this|null)/g, 'globalThis');
  if (n <= 60) return cleanOuter(rawSource);
  return `${cleanOuter(lines.slice(0, 30).join('\n'))}\n${lines.slice(30, n - 20).join('\n')}\n${cleanOuter(lines.slice(n - 20).join('\n'))}`;
}

function preprocessPartToUnits(partName, rawSource, rootDir = path.resolve(__dirname, '..', '..'), opts = {}) {
  const baseSource = opts?.stripBrowserCjs ? stripBrowserRuntimeCjsWrappers(rawSource) : rawSource;
  const glslCleaned = minifyEmbeddedGlslTemplates(baseSource);
  if (
    partName === 'pulse-vial-bridge.js' ||
    partName === 'settings-panel.js' ||
    partName === 'home-studio-panel.js' ||
    partName === 'vendor/pulse-dashboard/inline-fallback.js'
  ) {
    return [{ key: partName, src: minifyEmbeddedCssTemplate(glslCleaned), prefix: '' }];
  }
  if (partName === 'i18n-locales.js') {
    return [{ key: partName, src: compactStaticStringArrayMap(glslCleaned, 'UI_TABLE'), prefix: '' }];
  }
  if (partName === 'vendor/effort-slider/slider-coexist.js') {
    const upstreamPath = path.join(rootDir, 'vendor', 'effort-slider', 'upstream-client.js');
    if (fs.existsSync(upstreamPath) && !glslCleaned.includes('AntigravityCodexEffortSlider = exportsObj')) {
      let upstreamRaw = stripUnusedUpstreamMenuObserver(fs.readFileSync(upstreamPath, 'utf8'));
      if (opts?.stripBrowserCjs) upstreamRaw = stripBrowserRuntimeCjsWrappers(upstreamRaw);
      return [
        {
          key: 'vendor/effort-slider/upstream-client.js',
          src: upstreamRaw,
          prefix:
            'globalThis.__agCodexEffortSliderDisableAutoBoot=!0;if(typeof window!=="undefined")window.__agCodexEffortSliderDisableAutoBoot=!0;\n',
        },
        { key: partName, src: glslCleaned, prefix: '' },
      ];
    }
  }
  if (partName === 'src/runtime/third-party-guard.js') {
    const toJs = (v) =>
      Array.isArray(v)
        ? `[${v.map(toJs).join(',')}]`
        : v && typeof v === 'object'
          ? `{${Object.entries(v).map(([k, val]) => `${k}:${toJs(val)}`).join(',')}}`
          : JSON.stringify(v);
    const ssotReplaced = glslCleaned.replace(
      /\/\*\s*@ssot:providers-start\s*\*\/[\s\S]*?\/\*\s*@ssot:providers-end\s*\*\//,
      () => toJs(buildGuardProvidersTable())
    );
    return [{ key: partName, src: ssotReplaced, prefix: '' }];
  }
  return [{ key: partName, src: glslCleaned, prefix: '' }];
}

function desugarInterpolatedTemplateTokens(tokens) {
  const out = [];
  let prevSig = null;

  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    if (
      tk.type === 'lit' &&
      tk.val === '`' &&
      i + 1 < tokens.length &&
      tokens[i + 1].type === 'lit' &&
      tokens[i + 1].val.endsWith('${')
    ) {
      const canBeTagged =
        prevSig &&
        (prevSig.type === 'id' ||
          prevSig.val === ')' ||
          prevSig.val === ']' ||
          prevSig.val === '}' ||
          prevSig.val.endsWith("'") ||
          prevSig.val.endsWith('"') ||
          prevSig.val.endsWith('`'));
      const untagged =
        !canBeTagged || (prevSig && JS_KEYWORDS.has(prevSig.val) && prevSig.val !== 'this' && prevSig.val !== 'super');

      if (untagged) {
        const chunks = [];
        const exprs = [];
        let cursor = i + 1;
        let ok = true;
        while (cursor < tokens.length) {
          const segTok = tokens[cursor];
          if (!segTok || segTok.type !== 'lit') {
            ok = false;
            break;
          }
          if (segTok.val.endsWith('`') && !segTok.val.endsWith('${')) {
            const dec = decodeSimpleTemplateBody(segTok.val.slice(0, -1));
            if (dec === null || hasLoneUtf16Surrogate(dec)) ok = false;
            else chunks.push(dec);
            cursor++;
            break;
          }
          if (!segTok.val.endsWith('${')) {
            ok = false;
            break;
          }
          const dec = decodeSimpleTemplateBody(segTok.val.slice(0, -2));
          if (dec === null || hasLoneUtf16Surrogate(dec)) {
            ok = false;
            break;
          }
          chunks.push(dec);
          cursor++;
          let braceDepth = 1;
          const exprStart = cursor;
          while (cursor < tokens.length && braceDepth > 0) {
            const et = tokens[cursor];
            if (et.type === 'lit' && et.val.endsWith('${')) braceDepth++;
            else if (et.type === 'punc' && et.val === '{') braceDepth++;
            else if (et.type === 'punc' && et.val === '}') braceDepth--;
            cursor++;
          }
          if (braceDepth !== 0) {
            ok = false;
            break;
          }
          exprs.push(tokens.slice(exprStart, cursor - 1));
        }

        const maxStaticLen = ok ? chunks.reduce((m, c) => Math.max(m, Buffer.byteLength(c, 'utf8')), 0) : 0;
        if (ok && chunks.length === exprs.length + 1 && maxStaticLen >= 12) {
          out.push({ type: 'punc', val: '(' });
          out.push({ type: 'lit', val: serializeJsValue(chunks[0]) });
          for (let k = 0; k < exprs.length; k++) {
            out.push({ type: 'punc', val: '+' });
            out.push({ type: 'punc', val: '(' });
            const inner = desugarInterpolatedTemplateTokens(exprs[k]);
            for (let m = 0; m < inner.length; m++) out.push(inner[m]);
            out.push({ type: 'punc', val: ')' });
            if (chunks[k + 1].length > 0) {
              out.push({ type: 'punc', val: '+' });
              out.push({ type: 'lit', val: serializeJsValue(chunks[k + 1]) });
            }
          }
          const closeParen = { type: 'punc', val: ')' };
          out.push(closeParen);
          prevSig = closeParen;
          i = cursor - 1;
          continue;
        }
      }
    }

    out.push(tk);
    if (tk.type !== 'ws' && tk.type !== 'nl') prevSig = tk;
  }

  return out;
}

function foldStaticCssConstTokens(tokens) {
  const sigIdx = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type !== 'ws' && tokens[i].type !== 'nl') sigIdx.push(i);
  }
  const edits = [];
  for (let s = 0; s + 3 < sigIdx.length; s++) {
    const t0 = tokens[sigIdx[s]];
    const t1 = tokens[sigIdx[s + 1]];
    const t2 = tokens[sigIdx[s + 2]];
    if ((t0.val !== 'const' && t0.val !== 'let' && t0.val !== 'var') || t1.type !== 'id' || t2.val !== '=') {
      continue;
    }
    const isCssVar = /CSS/i.test(t1.val);
    const startSig = s + 3;
    const first = tokens[sigIdx[startSig]];
    if (first.val === '[') {
      let depth = 1;
      let cur = startSig + 1;
      const elemRanges = [];
      let elemStart = cur;
      while (cur < sigIdx.length && depth > 0) {
        const v = tokens[sigIdx[cur]].val;
        if (v === '[' || v === '(' || v === '{') depth++;
        else if (v === ']' || v === ')' || v === '}') {
          depth--;
          if (depth === 0) {
            if (cur > elemStart) elemRanges.push([elemStart, cur - 1]);
            break;
          }
        } else if (depth === 1 && v === ',') {
          if (cur > elemStart) elemRanges.push([elemStart, cur - 1]);
          elemStart = cur + 1;
        }
        cur++;
      }
      if (
        depth === 0 &&
        elemRanges.length >= 2 &&
        cur + 4 < sigIdx.length &&
        tokens[sigIdx[cur]].val === ']' &&
        tokens[sigIdx[cur + 1]].val === '.' &&
        tokens[sigIdx[cur + 2]].val === 'join' &&
        tokens[sigIdx[cur + 3]].val === '('
      ) {
        let sep = ',';
        let closePos = cur + 4;
        let ok = true;
        if (tokens[sigIdx[closePos]].val === ')') {
          sep = ',';
        } else if (
          closePos + 1 < sigIdx.length &&
          tokens[sigIdx[closePos]].type === 'lit' &&
          (tokens[sigIdx[closePos]].val[0] === "'" || tokens[sigIdx[closePos]].val[0] === '"') &&
          tokens[sigIdx[closePos + 1]].val === ')'
        ) {
          const decSep = decodeSimpleJsString(tokens[sigIdx[closePos]].val);
          if (decSep === null) ok = false;
          else {
            sep = decSep;
            closePos += 1;
          }
        } else {
          ok = false;
        }
        const afterJoin = closePos + 1 < sigIdx.length ? tokens[sigIdx[closePos + 1]] : null;
        if (ok && (!afterJoin || afterJoin.val === ';' || afterJoin.val === ',')) {
          const segments = [];
          let strRun = [];
          const flushStrRun = (trailingSep) => {
            if (strRun.length === 0) return;
            const joined = strRun.join(sep) + (trailingSep ? sep : '');
            const minChunk = isCssVar
              ? joined.replace(/^\s+/, '').replace(/\s{2,}/g, ' ').replace(/\s*([{};:,])\s*/g, '$1')
              : joined;
            segments.push([{ type: 'lit', val: serializeJsValue(minChunk) }]);
            strRun = [];
          };
          for (let rIdx = 0; rIdx < elemRanges.length; rIdx++) {
            const [es, ee] = elemRanges[rIdx];
            if (
              es === ee &&
              tokens[sigIdx[es]].type === 'lit' &&
              (tokens[sigIdx[es]].val[0] === "'" || tokens[sigIdx[es]].val[0] === '"')
            ) {
              const dec = decodeSimpleJsString(tokens[sigIdx[es]].val);
              if (dec !== null) {
                strRun.push(dec);
                continue;
              }
            }
            if (!isCssVar) {
              segments.length = 0;
              strRun.length = 0;
              break;
            }
            flushStrRun(true);
            const exprSlice = tokens.slice(sigIdx[es], sigIdx[ee] + 1);
            const hasMore = rIdx + 1 < elemRanges.length;
            const wrapped = [{ type: 'punc', val: '(' }, ...exprSlice, { type: 'punc', val: ')' }];
            if (hasMore && sep.length > 0) {
              wrapped.push({ type: 'punc', val: '+' });
              wrapped.push({ type: 'lit', val: serializeJsValue(sep) });
            }
            segments.push(wrapped);
          }
          flushStrRun(false);
          if (segments.length === 1 && segments[0].length === 1 && segments[0][0].type === 'lit') {
            const fullRaw = decodeSimpleJsString(segments[0][0].val);
            const foldedText = fullRaw !== null ? (isCssVar ? minifyCss(fullRaw) : fullRaw) : null;
            edits.push({
              from: sigIdx[startSig],
              to: sigIdx[closePos],
              repTokens: [{ type: 'lit', val: foldedText !== null ? serializeJsValue(foldedText) : segments[0][0].val }],
            });
          } else if (isCssVar && segments.length > 0) {
            const repTokens = [];
            for (let k = 0; k < segments.length; k++) {
              if (k > 0) repTokens.push({ type: 'punc', val: '+' });
              for (const tk of segments[k]) repTokens.push(tk);
            }
            edits.push({ from: sigIdx[startSig], to: sigIdx[closePos], repTokens });
          }
          s = closePos;
          continue;
        }
      }
    }
    if (first.type === 'lit' && (first.val[0] === "'" || first.val[0] === '"')) {
      const firstDec = decodeSimpleJsString(first.val);
      if (firstDec !== null) {
        const parts = [firstDec];
        let cur = startSig + 1;
        let lastTokPos = startSig;
        let ok = true;
        while (cur + 1 < sigIdx.length && tokens[sigIdx[cur]].val === '+') {
          const rhs = tokens[sigIdx[cur + 1]];
          if (rhs.type !== 'lit' || (rhs.val[0] !== "'" && rhs.val[0] !== '"')) {
            ok = false;
            break;
          }
          const dec = decodeSimpleJsString(rhs.val);
          if (dec === null) {
            ok = false;
            break;
          }
          parts.push(dec);
          lastTokPos = cur + 1;
          cur += 2;
        }
        const afterConcat = cur < sigIdx.length ? tokens[sigIdx[cur]] : null;
        if (ok && parts.length >= 2 && (!afterConcat || afterConcat.val === ';' || afterConcat.val === ',')) {
          const joinedText = parts.join('');
          const foldedText = isCssVar ? minifyCss(joinedText) : joinedText;
          edits.push({
            from: sigIdx[startSig],
            to: sigIdx[lastTokPos],
            repTokens: [{ type: 'lit', val: serializeJsValue(foldedText) }],
          });
          s = lastTokPos;
        }
      }
    }
  }
  if (edits.length === 0) return tokens;
  const out = [];
  let eIdx = 0;
  for (let i = 0; i < tokens.length; i++) {
    if (eIdx < edits.length && i === edits[eIdx].from) {
      for (const rt of edits[eIdx].repTokens) out.push(rt);
      i = edits[eIdx].to;
      eIdx++;
    } else {
      out.push(tokens[i]);
    }
  }
  return out;
}

module.exports = {
  DEFERRED_ROOT_MODULES,
  RUNTIME_PARTS,
  SYNC_SUBDIRS,
  SYNC_ROOT_FILES,
  buildSyncRootFiles,
  minifyEmbeddedGlslTemplates,
  stripJsFunctionsByName,
  stripUnusedUpstreamMenuObserver,
  stripBrowserRuntimeCjsWrappers,
  preprocessPartToUnits,
  desugarInterpolatedTemplateTokens,
  foldStaticCssConstTokens,
};
