// 视觉与工作台独立通道构建器：通道 7（背景壁纸）、通道 8（元素周期表 3D 模型选择器）、通道 12（Studio 首页仪表盘）
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const {
  assertSafeRegularFileSync,
  getFileSig,
  sha256Text,
  computeHash,
  serializeJsonForEval,
} = require('../utils/fs-safe.cjs');
const { reconcileConfigAliases } = require('../config/schema.cjs');
const { resolveBundleCachePathOption } = require('../compiler/cache-validate.cjs');
const { minifyCss } = require('../compiler/css-pack.cjs');
const { tokenizeJs } = require('../compiler/js-tokenizer.cjs');
const { mangleSafeLocals } = require('../compiler/js-mangler.cjs');
const { minifyEmbeddedCssTemplate, decodeSimpleJsString } = require('../compiler/js-serializer.cjs');
const { desugarInterpolatedTemplateTokens } = require('../compiler/part-preprocess.cjs');
const {
  minifyJs,
  minifySingleSource,
  scanModulePoolCandidates,
  applyModulePoolReplacements,
} = require('../compiler/js-string-pool.cjs');
const { packDeflateBase91Expr } = require('../compiler/pack-deflate-b91.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash, normalizeChannelLocale } = require('./channel-spec.cjs');
const {
  PERIODIC_PICKER_MODULE_FILES,
  PERIODIC_PICKER_2D_MODULE_FILES,
  resolvePeriodicPickerMode,
} = require('./registry.cjs');
const {
  PERIODIC_3D_MIN_VERSION,
  PERIODIC_3D_TRUSTED_FILES,
  isTrustedFileDigest,
} = require('../config/dlc-trust-roots.cjs');
const { createWallpaperChannelBuilders } = require('./builders-wallpaper.cjs');

const PERIODIC_PICKER_ALL_GLOBALS_STR =
  '__agPrismPeriodicPicker,__agPrismPeriodicPickerFactory,__prismPickerMode,' +
  '__agPeriodic2dStyle,__agPeriodic2dView,__agPeriodic2dPicker,__agPeriodicI18n9Loc,' +
  '__agPrismKeyboard3D,__agPrismPeriodicKeyboard3D,__agPrismOledScreen,__agPrismGrainAssets,' +
  '__agPeriodicAudioFx,__agPeriodicModelCatalog,__agPeriodicHostBridge,__agPeriodicOrchLiveBadge,__agPeriodicBentoUi,' +
  '__agPeriodicPbrGrainAssets,__agPeriodicOledScreen,__agPeriodicKeyboard3D';

const PERIODIC_3D_ONLY_FILES = Object.freeze(
  PERIODIC_PICKER_MODULE_FILES.filter((name) => !PERIODIC_PICKER_2D_MODULE_FILES.includes(name))
);
const PERIODIC_3D_DLC_ID = 'periodic-keyboard-3d';
const MAX_PERIODIC_DLC_BYTES = 64 * 1024 * 1024;
const MAX_PERIODIC_METADATA_BYTES = 64 * 1024;
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
const parseSemverCore = (raw) => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(String(raw || '').trim());
  if (!m) return null;
  const nums = [Number(m[1]), Number(m[2]), Number(m[3])];
  return nums.every(Number.isSafeInteger) ? nums : null;
};
const compareSemver = (a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]);

function readVerifiedPeriodic3d({ homeDir = os.homedir(), dlcDir, rootDir = path.resolve(__dirname, '..', '..') } = {}) {
  const dlcRoot = dlcDir || path.join(homeDir, '.gemini', 'antigravity', 'sidecar_data', 'obsidian-prism', 'dlc');
  const dir = path.resolve(dlcRoot, PERIODIC_3D_DLC_ID);
  function readFile(file, maxBytes) {
    const { stat } = assertSafeRegularFileSync(file, maxBytes);
    if (stat.nlink > 1 || stat.size <= 0) throw new Error('invalid_dlc_file');
    return fs.readFileSync(file);
  }
  try {
    const rootStat = fs.lstatSync(dlcRoot);
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) return null;
    const dirStat = fs.lstatSync(dir);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) return null;
    const realRoot = fs.realpathSync(dlcRoot);
    const realDir = fs.realpathSync(dir);
    const expectedRealDir = path.join(realRoot, PERIODIC_3D_DLC_ID);
    if (path.relative(expectedRealDir, realDir)) return null;
    if (rootDir) {
      const lifecyclePath = path.join(rootDir, 'backups', 'snapshots', 'module-memory.json');
      try {
        const lifecycle = JSON.parse(readFile(lifecyclePath, MAX_PERIODIC_METADATA_BYTES));
        if (lifecycle?.sleepingDlcs?.[PERIODIC_3D_DLC_ID] || lifecycle?.disabledDlcs?.[PERIODIC_3D_DLC_ID]) return null;
      } catch (error) {
        if (error.code !== 'ENOENT') return null;
      }
    }
    let manifestData = null;
    for (const manifestName of ['dlc.manifest.json', 'manifest.json']) {
      try {
        manifestData = readFile(path.join(dir, manifestName), MAX_PERIODIC_METADATA_BYTES);
        break;
      } catch (error) {
        if (error?.code !== 'ENOENT') return null;
      }
    }
    if (!manifestData) return null;
    const manifestHash = sha256(manifestData);
    const manifest = JSON.parse(manifestData.toString('utf8').replace(/^\uFEFF/, ''));
    let meta = null;
    try {
      meta = JSON.parse(readFile(path.join(dir, '.dlc-meta.json'), MAX_PERIODIC_METADATA_BYTES));
    } catch (error) {
      if (error?.code !== 'ENOENT') return null;
    }
    if (meta !== null) {
      if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
      if (meta.id !== PERIODIC_3D_DLC_ID || meta.sleeping === true) return null;
      if (meta.version && meta.version !== manifest?.version) return null;
      if (meta.manifestSha256 && meta.manifestSha256 !== manifestHash) return null;
    }
    const manifestCore = parseSemverCore(manifest?.version);
    const minCore = parseSemverCore(PERIODIC_3D_MIN_VERSION);
    if (!manifestCore || !minCore || compareSemver(manifestCore, minCore) < 0) return null;
    const files = manifest?.integrity?.files;
    if (manifest?.id !== PERIODIC_3D_DLC_ID || manifest.kind !== 'ui-addon' || manifest.parentModule !== 'periodicModelPicker'
      || manifest.sleeping === true || manifest.integrity?.algorithm !== 'sha256'
      || !files || Object.keys(files).length !== PERIODIC_3D_ONLY_FILES.length) return null;
    let remaining = MAX_PERIODIC_DLC_BYTES;
    const contents = new Map();
    for (const name of PERIODIC_3D_ONLY_FILES) {
      if (remaining <= 0) return null;
      const file = readFile(path.join(dir, name), remaining);
      remaining -= file.length;
      const digest = sha256(file);
      if (remaining < 0 || digest !== files[name] || !isTrustedFileDigest(PERIODIC_3D_TRUSTED_FILES, name, digest)) {
        return null;
      }
      contents.set(name, file);
    }
    return { dir, manifestHash, contents };
  } catch {
    return null;
  }
}

function resolveVerifiedPeriodic3dDir(opts) {
  return readVerifiedPeriodic3d(opts)?.dir ?? null;
}

function createStudioChannelBuilders({ rootDir, readConfig, detectSystemUiLocale, bundleCache }) {
  const wallpaperBuilders = createWallpaperChannelBuilders({ rootDir, readConfig, bundleCache });

  function shouldEnablePeriodicPicker(config) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    return resolvePeriodicPickerMode(cfg) !== 'off';
  }

  // 纯数据表模块（非热渲染循环）保留属性键池化，给 Ch8 820 KB 预算留足充裕安全余量，其余热交互/渲染模块恢复原生 V8 .prop IC
  const PERIODIC_PICKER_DATA_ONLY_MODULES = new Set(['pbr-grain-assets.js', 'model-catalog.js']);
  function hasPeriodicPicker3dAssets(opts = {}) {
    return Boolean(resolveVerifiedPeriodic3dDir({ ...opts, rootDir }));
  }

  function resolveEffectivePeriodicPickerMode(cfg, opts = {}) {
    const requested = resolvePeriodicPickerMode(cfg);
    return requested === 'keyboard3d' && !hasPeriodicPicker3dAssets(opts) ? 'standard' : requested;
  }

  function readCompiledPeriodicPickerStubAssets(opts = null) {
    const stubPath = path.join(rootDir, 'vendor', 'periodic-picker', 'periodic-picker-stub.js');
    if (!fs.existsSync(stubPath)) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const sig = getFileSig(stubPath);
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('periodicPickerStub');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    const fileEntries = [{ rel: 'vendor/periodic-picker/periodic-picker-stub.js', fullPath: stubPath }];
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'periodicPickerStub',
      sig,
      fileEntries,
      opts,
      compileFn: () => {
        const raw = fs.readFileSync(stubPath, 'utf8');
        const minRuntime = minifySingleSource(raw, { allowMemberProps: false });
        const codeHash = minRuntime ? computeHash(minRuntime) : '';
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

  // 第八通道首帧轻触发桩（<2 KB）：三态识别（standard/keyboard3d 启轻桩，off 零注入）；3D 资源缺失时自动平滑降级为 standard；若页面已挂载模式与目标模式不一致则先对称拆旧再挂桩
  function buildPeriodicPickerStubExpression(config = null, opts = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    const targetMode = resolveEffectivePeriodicPickerMode(cfg, opts || {});
    if (targetMode === 'off') {
      return '';
    }
    const { minRuntime, codeHash } = readCompiledPeriodicPickerStubAssets(opts);
    if (!minRuntime || !codeHash) {
      return '';
    }
    const hashJson = serializeJsonForEval(codeHash);
    const modeJson = serializeJsonForEval(targetMode);

    return tagChannelExpressionHash(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const targetMode=${modeJson};
    const targetHash = ${hashJson};
    const delK=(s)=>{for(const k of s.split(',')){try{delete window[k];delete globalThis[k]}catch{}}};
    const clrFull=()=>{try{window.__agPrismPeriodicPicker?.destroy?.()}catch{}try{const d=document.documentElement;d?.removeAttribute?.('data-ag-prism-periodic-picker');d?.removeAttribute?.('data-ag-pp-open');d?.removeAttribute?.('data-ag-pp-holding')}catch{}try{document.querySelectorAll?.('#ag-prism-periodic-picker-css,#ag-prism-periodic-picker-root,.ag-pp-hold-ring,.ag-pp-mini-keycap').forEach(n=>n.remove())}catch{}delK('${PERIODIC_PICKER_ALL_GLOBALS_STR},__agPeriodicFullLoaded')};
    try{const lc=window.__agPrism?.getState?.()?.cfg;if(lc&&typeof lc==='object'&&(lc.periodicModelPicker==='off'||lc.periodicModelPicker===false)){try{window.__agPrismPeriodicStub?.destroy?.()}catch{}clrFull();try{document.getElementById?.('ag-prism-periodic-stub-css')?.remove?.()}catch{}delK('__agPrismPeriodicStub,__agPrismPeriodicStubFactory,__agPeriodicPendingOpen,__agPeriodicStubHash');return{ok:true,status:'off',skippedByLiveCfg:true}}}catch{}
    const mountOrReuse=()=>{
      if(needDomMarkerOnReady&&!hasDomMarker()&&(isPlainHttpLocalhost||!/\\bantigravity\\b/i.test(String(document.title||''))))return{ok:false,status:'skipped-non-host'};
      const fi=window.__agPrismPeriodicPicker;
      if(window.__agPeriodicFullLoaded===true&&fi){const cm=fi.__prismPickerMode||window.__prismPickerMode||'',st=typeof fi.getStatus==='function'?fi.getStatus():null;if((!cm||cm===targetMode)&&(!st||(st.status!=='off'&&st.status!=='destroyed'))){try{window.__agPeriodicStubHash=targetHash}catch{}return{ok:true,reused:true,fullLoaded:true,mode:targetMode,codeHash:targetHash}}clrFull()}
      const es=window.__agPrismPeriodicStub;
      if(es&&es.__prismCodeHash===targetHash){const st=typeof es.getStatus==='function'?es.getStatus():null;if(!st||(st.status!=='off'&&st.status!=='destroyed')){try{window.__agPeriodicStubHash=targetHash}catch{}return{ok:true,reused:true,stub:true,mode:targetMode,codeHash:targetHash}}}
      try{es?.destroy?.()}catch{}
      ${minRuntime};
      const f=window.__agPrismPeriodicStubFactory||globalThis.__agPrismPeriodicStubFactory;
      if(!f||typeof f.mountPeriodicPickerStub!=='function')return{ok:false,status:'stub-factory-missing'};
      const sb=f.mountPeriodicPickerStub({root:window,doc:document});
      if(sb&&typeof sb==='object'){sb.__prismCodeHash=targetHash;sb.__prismPickerMode=targetMode;if(!window.__agPrismPeriodicStub)window.__agPrismPeriodicStub=sb}
      try{if(!document.getElementById?.('ag-prism-periodic-stub-css')&&!document.getElementById?.('ag-prism-periodic-picker-css')&&document.createElement){const p=document.head||document.documentElement;if(p&&typeof p.appendChild==='function'){const st=document.createElement('style');st.id='ag-prism-periodic-stub-css';st.textContent='.ag-pp-mini-keycap{display:inline-flex;align-items:center;justify-content:center;gap:.5px;height:16px;padding:0 5px;margin:0 3px 0 0;border-radius:4px;box-sizing:border-box;flex:0 0 auto;background:var(--mk-bg,rgba(255,255,255,.045));color:var(--mk-fg,var(--secondary-foreground,#C8D0DF));border:1px solid var(--mk-border,rgba(218,228,255,.19));font:600 9.5px/1 var(--ag-cs-mono-stack,ui-monospace,monospace);pointer-events:none;user-select:none}.ag-pp-mk-z{font-size:8.5px;opacity:.78}html[data-ag-cs-theme="light"] .ag-pp-mini-keycap,html[data-theme="light"] .ag-pp-mini-keycap,html.light .ag-pp-mini-keycap{background:var(--mk-bg,rgba(15,23,42,.07));color:var(--mk-fg,var(--secondary-foreground,var(--foreground,#1A2434)));border-color:var(--mk-border,rgba(15,23,42,.2))}body.theme-light .ag-pp-mini-keycap,body.light-theme .ag-pp-mini-keycap,body.light .ag-pp-mini-keycap{background:var(--mk-bg,rgba(15,23,42,.07));color:var(--mk-fg,var(--secondary-foreground,var(--foreground,#1A2434)));border-color:var(--mk-border,rgba(15,23,42,.2))}';p.appendChild(st)}}}catch{}
      try{window.__agPeriodicStubHash=targetHash}catch{}
      return{ok:true,status:'stub',mode:targetMode,codeHash:targetHash};
    };
    if(needDomMarkerOnReady&&typeof document.addEventListener==='function'){document.addEventListener('DOMContentLoaded',()=>{try{mountOrReuse()}catch{}},{once:true});return{ok:true,status:'deferred',mode:targetMode,codeHash:targetHash}}
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'periodicPicker', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`, codeHash);
  }

  function readCompiledPeriodicPickerAssets(opts, periodic3d, targetLang) {
    const is3d = Boolean(periodic3d);
    const resolvedMode = is3d ? 'keyboard3d' : 'standard';
    const resolvedLang = is3d ? normalizeChannelLocale(targetLang, detectSystemUiLocale) : '';
    const moduleList = is3d ? PERIODIC_PICKER_MODULE_FILES : PERIODIC_PICKER_2D_MODULE_FILES;
    const entryFile = is3d ? 'periodic-picker.js' : 'periodic-2d-picker.js';
    const cacheChannelName = is3d ? 'periodicPicker' : 'periodicPicker2d';

    const baseDir = path.join(rootDir, 'vendor', 'periodic-picker');
    const sourceDir = is3d ? periodic3d.dir : baseDir;
    const rtPath = path.join(sourceDir, entryFile);
    if (!fs.existsSync(rtPath)) {
      return { sig: '', minRuntime: '', codeHash: '', mode: resolvedMode };
    }
    const i18n9LocPath = is3d ? path.join(baseDir, 'periodic-i18n-9loc.js') : '';
    const hasI18n9Loc = Boolean(i18n9LocPath && fs.existsSync(i18n9LocPath));
    const presentModules = [];
    const sigParts = [`mode:${resolvedMode}`];
    if (is3d) {
      sigParts.push(`dlc:${periodic3d.manifestHash}`, `lang:${resolvedLang}`);
      sigParts.push(`i18n9:${hasI18n9Loc ? getFileSig(i18n9LocPath) : 'none'}`);
    }
    for (const name of moduleList) {
      if (is3d && PERIODIC_3D_ONLY_FILES.includes(name)) {
        presentModules.push({
          name, content: periodic3d.contents.get(name),
          fullPath: path.join(periodic3d.dir, name), rel: `dlc/${PERIODIC_3D_DLC_ID}/${name}`,
        });
        continue;
      }
      const filePath = path.join(baseDir, name);
      if (fs.existsSync(filePath)) {
        presentModules.push({ name, fullPath: filePath, rel: `vendor/periodic-picker/${name}` });
        sigParts.push(`${name}:${getFileSig(filePath)}`);
      } else {
        sigParts.push(`${name}:none`);
      }
    }
    const sig = sigParts.join('|');
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache(cacheChannelName);
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    const fileEntries = [...presentModules];
    if (hasI18n9Loc) {
      fileEntries.push({
        rel: 'vendor/periodic-picker/periodic-i18n-9loc.js',
        fullPath: i18n9LocPath,
        name: 'periodic-i18n-9loc.js',
      });
    }
    const extraTag = `${resolvedMode}:${resolvedLang}:${presentModules.map((mod) => mod.name).join(',')}${is3d ? `:${periodic3d.manifestHash}` : ''}`;
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: cacheChannelName,
      sig,
      fileEntries,
      extraTag,
      opts,
      compileFn: () => {
        const parts = [];
        if (hasI18n9Loc) {
          try {
            delete require.cache[require.resolve(i18n9LocPath)];
            const i18nMod = require(i18n9LocPath);
            if (i18nMod && typeof i18nMod.sliceRuntimeScript === 'function') {
              parts.push(i18nMod.sliceRuntimeScript(resolvedLang));
            }
          } catch {}
        }
        for (const item of fileEntries) {
          if (item.name === 'periodic-i18n-9loc.js') continue;
          const buf = Buffer.isBuffer(item.content) ? item.content : fs.readFileSync(item.fullPath);
          const allowMemberProps = PERIODIC_PICKER_DATA_ONLY_MODULES.has(item.name);
          const minPart = minifySingleSource(buf.toString('utf8'), { allowMemberProps });
          if (minPart) parts.push(minPart);
        }
        const minRuntime = parts.join(';\n');
        const codeHash = minRuntime ? computeHash(minRuntime) : '';
        return { minRuntime, codeHash, mode: resolvedMode };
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
        mode: resolvedMode,
      }),
    });
  }

  // 第八通道按模式条件编译按需注入：standard 仅打 2D 模块，keyboard3d 打完整 3D 包（3D 核心资源缺失/不可读时自动平滑降级回 standard 2D），off 返回 ''；支持跨模式无缝对称热切
  function buildPeriodicPickerExpression(config = null, opts = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    const requested = resolvePeriodicPickerMode(cfg);
    if (requested === 'off') return '';
    const periodic3d = requested === 'keyboard3d' ? readVerifiedPeriodic3d({ ...opts, rootDir }) : null;
    const language = cfg.language || cfg.lang || 'auto';
    let assets = readCompiledPeriodicPickerAssets(opts, periodic3d, language);
    if (periodic3d && (!assets.minRuntime || !assets.codeHash)) {
      assets = readCompiledPeriodicPickerAssets(opts, null, language);
    }
    const targetMode = assets.mode;
    const { minRuntime, codeHash } = assets;
    if (!minRuntime || !codeHash) {
      return '';
    }
    const hashJson = serializeJsonForEval(codeHash);
    const modeJson = serializeJsonForEval(targetMode);

    return tagChannelExpressionHash(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const targetMode = ${modeJson};
    const cleanupPeriodicPicker = (includeStub) => {
      try {
        if (includeStub) window.__agPrismPeriodicStub?.destroy?.();
        window.__agPrismPeriodicPicker?.destroy?.();
        document.documentElement?.removeAttribute?.('data-ag-prism-periodic-picker');
        document.documentElement?.removeAttribute?.('data-ag-pp-open');
        document.documentElement?.removeAttribute?.('data-ag-pp-holding');
        document.querySelectorAll?.(includeStub ? '#ag-prism-periodic-stub-css, #ag-prism-periodic-picker-css, #ag-prism-periodic-picker-root, .ag-pp-hold-ring, .ag-pp-mini-keycap' : '#ag-prism-periodic-picker-css, #ag-prism-periodic-picker-root, .ag-pp-hold-ring').forEach((n) => n.remove());
        for (const k of '${PERIODIC_PICKER_ALL_GLOBALS_STR}'.split(',')) {
          try { delete window[k]; } catch {}
          try { delete globalThis[k]; } catch {}
        }
        if (includeStub) {
          for (const k of ['__agPrismPeriodicStub', '__agPrismPeriodicStubFactory', '__agPeriodicPendingOpen', '__agPeriodicFullLoaded', '__agPeriodicStubHash']) {
            try { delete window[k]; } catch {}
            try { delete globalThis[k]; } catch {}
          }
        }
      } catch {}
    };

    try {
      const liveCfg = window.__agPrism?.getState?.()?.cfg;
      if (liveCfg && typeof liveCfg === 'object' && (liveCfg.periodicModelPicker === 'off' || liveCfg.periodicModelPicker === false)) {
        cleanupPeriodicPicker(true);
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
    } catch {}

    const targetHash = ${hashJson};
    const consumePendingOpen = (inst) => {
      try {
        const pending = window.__agPeriodicPendingOpen;
        if (!pending || typeof pending !== 'object') return;
        try { delete window.__agPeriodicPendingOpen; } catch {}
        if (!pending.autoOpen || pending.releasedEarly || typeof inst?.open !== 'function') return;
        const downAt = Number(pending.pointerDownAt) || 0;
        const now = Date.now();
        const ageMs = now - downAt;
        if (ageMs < 0 || ageMs >= 2500) return;
        if (pending.releasedAt) {
          if (Number(pending.releasedAt) - downAt >= 260) inst.open(pending.trigger || undefined);
          return;
        }
        if (ageMs >= 260) {
          inst.open(pending.trigger || undefined);
          return;
        }
        // 拉包快于 260ms 且用户仍按住不放：补齐剩余长按时长，中途松手则静默取消防短按误弹
        if (typeof setTimeout === 'function' && typeof document.addEventListener === 'function') {
          let done = false;
          const cleanup = () => {
            if (done) return;
            done = true;
            try { clearTimeout(tm); } catch {}
            try { document.removeEventListener('pointerup', onUp, true); } catch {}
            try { document.removeEventListener('pointercancel', onUp, true); } catch {}
          };
          const onUp = () => { cleanup(); };
          document.addEventListener('pointerup', onUp, true);
          document.addEventListener('pointercancel', onUp, true);
          const tm = setTimeout(() => {
            if (done) return;
            cleanup();
            try {
              const st = typeof inst.getStatus === 'function' ? inst.getStatus() : null;
              if (!st || (st.status !== 'off' && st.status !== 'destroyed')) inst.open(pending.trigger || undefined);
            } catch {}
          }, Math.max(16, 260 - ageMs));
        }
      } catch {}
    };
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const existing = window.__agPrismPeriodicPicker;
      if (existing && existing.__prismCodeHash === targetHash && (!existing.__prismPickerMode || existing.__prismPickerMode === targetMode)) {
        const st = typeof existing.getStatus === 'function' ? existing.getStatus() : null;
        const domActive = !document.documentElement || document.documentElement.getAttribute('data-ag-prism-periodic-picker') === '1';
        if ((!st || (st.status !== 'off' && st.status !== 'destroyed' && st.mode !== 'off')) && domActive) {
          try { document.getElementById?.('ag-prism-periodic-stub-css')?.remove?.(); } catch {}
          try { window.__agPrismPeriodicStub?.destroy?.(true); } catch {}
          try { window.__agPeriodicFullLoaded = true; globalThis.__agPeriodicFullLoaded = true; } catch {}
          consumePendingOpen(existing);
          return { ok: true, reused: true, pickerMode: targetMode, codeHash: targetHash, ...(st && typeof st === 'object' ? st : {}) };
        }
      }
      try { document.getElementById?.('ag-prism-periodic-stub-css')?.remove?.(); } catch {}
      try { window.__agPrismPeriodicStub?.destroy?.(true); } catch {}
      try { delete window.__agPrismPeriodicStub; delete window.__agPrismPeriodicStubFactory; } catch {}
      cleanupPeriodicPicker(false);

      ${minRuntime};
      const factory = window.__agPrismPeriodicPickerFactory || globalThis.__agPrismPeriodicPickerFactory;
      if (!factory || typeof factory.mountPeriodicPicker !== 'function') {
        return { ok: false, status: 'factory-missing' };
      }
      const inst = factory.mountPeriodicPicker({
        root: window,
        doc: document,
        mode: targetMode,
      });
      if (inst && typeof inst === 'object') {
        inst.__prismCodeHash = targetHash;
        inst.__prismPickerMode = targetMode;
        if (!window.__agPrismPeriodicPicker) window.__agPrismPeriodicPicker = inst;
      }
      try { window.__prismPickerMode = targetMode; globalThis.__prismPickerMode = targetMode; } catch {}
      try { window.__agPeriodicFullLoaded = true; globalThis.__agPeriodicFullLoaded = true; } catch {}
      consumePendingOpen(inst);
      const cur = inst && typeof inst.getStatus === 'function' ? inst.getStatus() : { status: 'active' };
      return { ok: true, pickerMode: targetMode, codeHash: targetHash, ...(cur && typeof cur === 'object' ? cur : {}) };
    };

    if (needDomMarkerOnReady && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', pickerMode: targetMode, codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'periodicPicker', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`, codeHash);
  }

  let _hsLocalesCache = { sig: '', mod: null };
  const CH12_UI_KEYS = [
    'cacheRead', 'cacheShort', 'fiveHourLabel', 'kpiCacheHit', 'kpiCalls', 'kpiDays', 'kpiFavModel', 'kpiSessions', 'kpiTokens',
    'noModelUsage', 'quotaEmptyHint', 'quotaLoading', 'quotaPoolsTitle', 'refreshBtnTitle', 'sessionsUnit',
    'tabModels', 'tabOverview', 'tabQuotas', 'weeklyLabel', 'workspaceAll', 'workspaceFilterAria',
    'homeLocalOnlyTag', 'homeLocalScopeNote', 'homeScopeActive', 'homeScopeActiveCount', 'homeScopeAll', 'homeScopeArchivedCount',
  ];
  const CH12_ALL_UI_KEYS = [...CH12_UI_KEYS, 'swarmSplitFmt', 'showMoreFmt'];

  // Ch12 Home Studio does not call telemetry conversation helpers (durSec/tsSec/chooseQuotaGroup/groupQuotaPace/fmtSec/fmtResetTime);
  // strip them only inside Ch12 and Object.assign onto any pre-existing __agCsUsageCore so telemetry shares cleanly.
  function stripTelemetryOnlyUsageCoreForCh12(ucSrc) {
    return ucSrc
      .replace(/\r?\n\s*const L8_T = `[\s\S]*?`\.split\('\\n'\)\.map\(\(s\) => s\.split\('\|'\)\);/, (m) => {
        const inner = m.slice(m.indexOf('`') + 1, m.lastIndexOf('`')).split('\n');
        const kept = inner.map((line, i) => (i === 0 || i === 3 || i === 4 || i === 9 ? line : ''));
        return `\n  const L8_T = \`${kept.join('\n')}\`.split('\\n').map((s) => s.split('|'));`;
      })
      .replace(/\r?\n\s*const durSec = [^\n]+\r?\n\s*const tsSec = [^\n]+\r?\n\s*const Q_IDX = [^\n]+;/, '')
      .replace(/, durSec, tsSec,/g, ',')
      .replace(/\r?\n\s*chooseQuotaGroup:\s*\([\s\S]*?\r?\n\s*groupQuotaPace:\s*\([\s\S]*?return \{ status, label:[^\n]+\r?\n\s*\},/, '')
      .replace(/\r?\n\s*fmtSec:[^\n]+\r?\n\s*fmtResetTime:[^\n]+,/, '');
  }

  function shouldEnableHomeStudio(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    return (cfg.homeLayout || cfg.homeMode || 'studio') === 'studio';
  }

  function readCompiledHomeStudioAssets(opts = null) {
    const studioPath = path.join(rootDir, 'home-studio-panel.js');
    const storagePath = path.join(rootDir, 'src', 'runtime', 'home-studio-storage.js');
    const expandPath = path.join(rootDir, 'src', 'runtime', 'home-studio-expand.js');
    const modelsChartPath = path.join(rootDir, 'src', 'runtime', 'home-studio-models-chart.js');
    const usagePath = path.join(rootDir, 'usage-core.js');
    if (!fs.existsSync(studioPath)) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const hasUsage = fs.existsSync(usagePath);
    const hasStorage = fs.existsSync(storagePath);
    const hasExpand = fs.existsSync(expandPath);
    const hasModelsChart = fs.existsSync(modelsChartPath);
    const sigParts = [];
    const fileEntries = [];
    if (hasUsage) {
      sigParts.push(getFileSig(usagePath));
      fileEntries.push({ rel: 'usage-core.js', fullPath: usagePath });
    }
    if (hasStorage) {
      sigParts.push(getFileSig(storagePath));
      fileEntries.push({ rel: 'src/runtime/home-studio-storage.js', fullPath: storagePath });
    }
    if (hasExpand) {
      sigParts.push(getFileSig(expandPath));
      fileEntries.push({ rel: 'src/runtime/home-studio-expand.js', fullPath: expandPath });
    }
    if (hasModelsChart) {
      sigParts.push(getFileSig(modelsChartPath));
      fileEntries.push({ rel: 'src/runtime/home-studio-models-chart.js', fullPath: modelsChartPath });
    }
    sigParts.push(getFileSig(studioPath));
    fileEntries.push({ rel: 'home-studio-panel.js', fullPath: studioPath });
    const sig = sigParts.join('|');
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('homeStudio');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'homeStudio',
      sig,
      fileEntries,
      extraTag: 'hs-v5',
      opts,
      compileFn: () => {
        const stripNodeCjs = (src) =>
          src
            .replace(/\r?\n[ \t]*if \(typeof module === 'object' && module\.exports\) module\.exports = [^\n]+;\r?\n/g, '\n')
            .replace(/\(function \((G)\) \{\r?\n  'use strict';\r?\n  if \(!G\) return;/, '(function ($1) {')
            .replace(/\}\)\(typeof globalThis < 'u' \? globalThis : window\);\s*$/, '})(G);');
        const parts = [];
        if (hasUsage) {
          parts.push(
            stripTelemetryOnlyUsageCoreForCh12(
              fs
                .readFileSync(usagePath, 'utf8')
                .replace(
                  /\(function \(root, factory\) \{\r?\n  if \(typeof module === 'object' && module\.exports\) module\.exports = factory\(\);\r?\n  else root\.__agCsUsageCore = factory\(\);\r?\n\}\)\(typeof globalThis < 'u' \? globalThis : window,/,
                  'G.__agCsUsageCore = Object.assign(G.__agCsUsageCore || {}, ('
                )
                .replace(/\);\s*$/, ')());')
            )
          );
        }
        if (hasStorage) parts.push(stripNodeCjs(fs.readFileSync(storagePath, 'utf8')));
        if (hasExpand) parts.push(stripNodeCjs(minifyEmbeddedCssTemplate(fs.readFileSync(expandPath, 'utf8'))));
        if (hasModelsChart) parts.push(stripNodeCjs(minifyEmbeddedCssTemplate(fs.readFileSync(modelsChartPath, 'utf8'))));
        let studioSrc = stripNodeCjs(minifyEmbeddedCssTemplate(fs.readFileSync(studioPath, 'utf8')))
          .replace(
            "const loadRuntimeMod = (key, relPath) => G[key] || (typeof require === 'function' ? (() => { try { return require(relPath); } catch { return null; } })() : null);",
            'const loadRuntimeMod = (key) => G[key] || null;'
          );
        parts.push(studioSrc);
        const combinedParts = parts.join('\n;\n').replace(/(?:^|[;\n])\s*(['"])use strict\1\s*;?/g, '\n');
        const wrapRaw = (body) => `'use strict';return (() => {
          const R = (ok, status, x) => ({ ok, status, ...x });
          const W = window, G = globalThis, D = document, T = (f) => { try { f(); } catch {} }, K = '__agPrismHomeStudioPanel', L = '__agHomeStudioPanel';
          let sf = 1;
          try { sf = W.self !== W.top; } catch {}
          if (sf) return R(!1, 'skipped-subframe');
          if (/^(?:devtools:\\/\\/|(?:data|chrome(?:-extension)?|edge|blob|plugin):)/i.test(String(W.location?.href || ''))) return R(!1, 'skipped-non-host');
          const a = W.__agPrism || W.__agClaudeStyle, M = () => G[K] || W[K] || G[L] || W[L], S = (f) => T(() => (a?.syncHomeStudio || (f && a?.sync))?.call(a)), lc = a?.getState?.()?.cfg;
          if (lc && typeof lc === 'object' && (lc.homeLayout || lc.homeMode || 'studio') !== 'studio') {
            T(() => { const p = '.ag-cs-home-'; a?.detachHomeStudio?.(); D.getElementById?.('ag-prism-studio-v101-css')?.remove?.(); D.querySelectorAll?.(p + 'panel-seat,' + p + 'panel')?.forEach?.((n) => n.remove()); D.documentElement?.removeAttribute?.('data-ag-prism-scope'); for (const o of [W, G]) { delete o[K]; delete o[L]; delete o.__agPrismHomeStorage; delete o.__agPrismHomeExpand; delete o.__agPrismHomeModelsChart; delete o.__agPrismHomeI18n; } });
            return R(!0, 'off', { skippedByLiveCfg: !0 });
          }
          if (typeof targetI18n < 'u' && targetI18n) W.__agPrismHomeI18n = G.__agPrismHomeI18n = targetI18n;
          if (M()?.__prismCodeHash === targetHash) { S(); return { ok: !0, reused: !0, codeHash: targetHash }; }
          T(() => a?.detachHomeStudio?.());
          ${body};
          T(() => { const m = M(); if (m && typeof m === 'object') { m.__prismCodeHash = targetHash; W[K] = G[K] = W[L] = G[L] = m; } });
          S(1);
          return R(!0, 'mounted', { codeHash: targetHash });
        })()`;
        const rawWrapped = wrapRaw(combinedParts);
        const baseline = minifySingleSource(rawWrapped);
        let pooledMin = '';
        try {
          const tokens = mangleSafeLocals(desugarInterpolatedTemplateTokens(tokenizeJs(rawWrapped)));
          const occurrences = scanModulePoolCandidates(tokens, true);
          const selected = [];
          for (const [strVal, list] of occurrences.entries()) {
            const valBytes = Buffer.byteLength(strVal, 'utf8');
            const totalOrig = list.reduce((s, x) => s + x.origBytes, 0);
            const hasStrLit = list.some((x) => x.kind === 'str');
            if ((list.length >= 2 && totalOrig > valBytes * 0.6 + 6 + list.length * 2) || (hasStrLit && valBytes >= 17)) {
              selected.push({ strVal, list, totalOrig });
            }
          }
          if (selected.length > 0) {
            selected.sort((a, b) => b.list.length - a.list.length || b.totalOrig - a.totalOrig);
            const candidate = applyModulePoolReplacements(tokens, selected, (activeItems, bodyCode) => {
              const varNames = activeItems.map((x) => x.varName);
              const joined = activeItems.map((x) => x.strVal).join('\x7f');
              const poolExpr = packDeflateBase91Expr(joined, { lzThreshold: 760, sharedGlobal: true });
              return `{const[${varNames.join(',')}]=${poolExpr}.split("\\x7f");${bodyCode}}`;
            });
            if (candidate) {
              new vm.Script(`(()=>{'use strict';${candidate}})()`, { filename: 'home-studio-bundle.js' });
              pooledMin = candidate;
            }
          }
        } catch {}
        const minRuntime = pooledMin && Buffer.byteLength(pooledMin, 'utf8') + 20 < Buffer.byteLength(baseline, 'utf8') ? pooledMin : baseline;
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

  function buildHomeStudioUiSliceJson(cfg) {
    const locPath = path.join(rootDir, 'i18n-locales.js');
    if (!fs.existsSync(locPath)) return 'null';
    let loc = null;
    try {
      const sig = getFileSig(locPath);
      if (_hsLocalesCache.sig === sig && _hsLocalesCache.mod) loc = _hsLocalesCache.mod;
      else {
        try { delete require.cache[require.resolve(locPath)]; } catch {}
        loc = require(locPath);
        _hsLocalesCache = { sig, mod: loc };
      }
    } catch { return 'null'; }
    if (!loc || typeof loc.getUiStrings !== 'function') return 'null';
    const pickSlice = (l) => {
      const u = loc.getUiStrings(l) || {};
      const slice = {};
      for (const k of CH12_UI_KEYS) if (typeof u[k] === 'string' && u[k]) slice[k] = u[k];
      if (typeof u.swarmSplitSub === 'function') slice.swarmSplitFmt = u.swarmSplitSub('{0}', '{1}');
      if (typeof u.showMoreN === 'function') slice.showMoreFmt = u.showMoreN('{0}');
      return slice;
    };
    const rawLang = String(cfg?.language || cfg?.lang || 'auto').trim().toLowerCase();
    const lang = normalizeChannelLocale(rawLang, detectSystemUiLocale);
    const prim = pickSlice(lang);
    if ((!rawLang || rawLang === 'auto') && lang !== 'en') {
      return serializeJsonForEval({ [lang]: prim, en: pickSlice('en') });
    }
    return serializeJsonForEval({ [lang]: prim });
  }

  // 第十二通道独立注入（Studio 首页用量仪表盘与分层缓存控制器）：完全独立于 Channel 1，接入磁盘缓存，支持幂等复用、热替换旧实例与零泄漏卸载
  function buildHomeStudioChannelExpression(config = null, opts = null) {
    let resolvedCfg = config;
    let resolvedOpts = opts;
    if (
      !resolvedOpts &&
      config &&
      typeof config === 'object' &&
      ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config) &&
      !('homeLayout' in config) &&
      !('homeMode' in config)
    ) {
      resolvedOpts = config;
      resolvedCfg = null;
    }
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableHomeStudio(cfg)) {
      return '';
    }
    const { minRuntime, codeHash } = readCompiledHomeStudioAssets(resolvedOpts);
    if (!minRuntime || !codeHash) {
      return '';
    }
    const i18nJson = buildHomeStudioUiSliceJson(cfg);
    const exprHash = computeHash(`${codeHash}\0${i18nJson}`);
    const hashJson = serializeJsonForEval(exprHash);
    return tagChannelExpressionHash(`(()=>{try{const targetHash = ${hashJson}, targetI18n = ${i18nJson};${minRuntime}}catch(e){return{ok:!1,status: 'error', channel: 'homeStudio',error:String(e?.message||e).slice(0,300),stack:String(e?.stack||'').slice(0,600)}}})()`, exprHash);
  }

  return {
    PERIODIC_PICKER_MODULE_FILES,
    PERIODIC_PICKER_2D_MODULE_FILES,
    ...wallpaperBuilders,
    shouldEnablePeriodicPicker,
    hasPeriodicPicker3dAssets,
    resolveEffectivePeriodicPickerMode,
    buildPeriodicPickerStubExpression,
    buildPeriodicPickerExpression,
    shouldEnableHomeStudio,
    buildHomeStudioChannelExpression,
  };
}

module.exports = {
  PERIODIC_PICKER_MODULE_FILES,
  PERIODIC_PICKER_2D_MODULE_FILES,
  createStudioChannelBuilders,
  PERIODIC_3D_ONLY_FILES,
  resolveVerifiedPeriodic3dDir,
};
