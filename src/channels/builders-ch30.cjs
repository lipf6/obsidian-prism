'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const { iterateDirectorySync, readBoundedRegularFileSync } = require('../utils/fs-safe.cjs');
const os = require('node:os');
const path = require('node:path');
const { DEFAULT_CONFIG, reconcileConfigAliases } = require('../config/schema.cjs');
const { minifyCss, packLzssJsExpr } = require('../compiler/css-pack.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { computeHash, getFileSig, serializeJsonForEval, sha256Text } = require('../utils/fs-safe.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');
const { MAX_THEME_PACK_FILE_COUNT, MAX_THEME_PACK_TOTAL_BYTES, readVerifiedThemePackFiles } = require('./theme-pack-reader.cjs');

const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..', '..');
const GENERIC_ASSET_BRIDGE_REL = 'src/runtime/theme-asset-bridge.js';
const BOREALIS_LEGACY_ORDER = Object.freeze([
  'borealis-styles-tokens.css',
  'borealis-styles-host-native.css',
  'borealis-styles-workspace.css',
  'borealis-styles-composer.css',
  'borealis-styles-sidebar.css',
  'borealis-styles-home.css',
  'borealis-styles-islands.css',
  'borealis-styles-prism-addons.css',
  'borealis-styles-motion.css',
  'borealis-styles-living.css',
  'engines/borealis-orb-v7.bundle.js',
  'engines/borealis-props-3d.bundle.js',
  'engines/borealis-kit-status.bundle.js',
  'engines/borealis-fluid-stage.bundle.js',
  'borealis-prism-compat.js',
  'borealis-bus-router.js',
  'borealis-ceramic-audio.js',
  'borealis-user-profile.js',
  'borealis-icon-kit.js',
  'borealis-icons-status.js',
  'borealis-action-orb.js',
  'borealis-model-fiber.js',
  'borealis-model-picker.js',
  'borealis-workspace-fx.js',
  'borealis-composer-attachments.js',
  'borealis-conversation-fx.js',
  'borealis-home-popovers.js',
  'borealis-home-theater.js',
  'borealis-home-living.js',
  'borealis-home-stage.js',
  'borealis-quick-settings.js',
  'borealis-swarm-glyphs.js',
  'borealis-session-masthead.js',
  'borealis-account-hero.js',
  'borealis-dock-themes-slot.js',
  'borealis-ambient-stage.js',
  'borealis-celebrate-fx.js',
  'borealis-client.js',
]);
const BOREALIS_FILES = Object.freeze([GENERIC_ASSET_BRIDGE_REL, ...BOREALIS_LEGACY_ORDER]);
const isPrebuiltEngineFile = (rel, engineSet = null) =>
  typeof rel === 'string' && ((engineSet && engineSet.has(rel)) || (rel.startsWith('engines/') && rel.endsWith('.bundle.js')));
const THEME_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const ALLOWED_ASSET_EXTENSIONS = new Set(['.webp', '.png', '.woff2', '.glsl']);
const THEME_FILE_EXTENSIONS = new Set(['.css', '.json', '.png', '.webp', '.woff2', '.glsl', '.md', '.txt']);
const FORBIDDEN_PACK_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.exe', '.dll', '.node']);
const MAX_THEME_FILE_BYTES = 8 * 1024 * 1024;
const MAX_THEME_PACK_DIR_DEPTH = 8;
const FORBIDDEN_THEME_DIRS = new Set(['.git', 'node_modules']);
const MEM_CACHE = new Map();
const MAX_MEM_CACHE_ENTRIES = 8;

const THEME_PACK_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismBorealis?.destroy?.(); } catch {}
  try { window.__agPrismThemePack?.destroy?.(); } catch {}
  try { window.__agPrismThemeAssetBridge?.revokeAll?.(); } catch {}
  try { window.__agPrismBorealisAssetBridge?.revokeAll?.(); } catch {}
  try { window.__agPrismThemePackPending?.(); } catch {}
  try { document.getElementById?.('ag-prism-theme-pack-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-borealis-home-style')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-borealis-ws-style')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-borealis-set-style')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-borealis-aux-style')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-borealis-pop-style')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-theme-pack-runtime')?.remove?.(); } catch {}
  try {
    document.querySelectorAll?.('[data-ag-prism-theme-pack-owned="1"]')?.forEach?.((node) => node.remove?.());
    ['.ag-br-ambient-host', '.ag-br-celebrate-burst', '.ag-br-masthead-particle'].forEach((sel) => {
      document.querySelectorAll?.(sel)?.forEach?.((node) => node.remove?.());
    });
    document.querySelectorAll?.('[id]')?.forEach?.((node) => {
      if (String(node?.id || '').startsWith('ag-br-')) node.remove?.();
    });
    document.querySelectorAll?.('[class]')?.forEach?.((node) => {
      const cls = String(node?.getAttribute?.('class') ?? node?.className ?? '');
      if (/(?:^|\s)ag-br-/.test(cls)) node.remove?.();
      else if (/(?:^|\s)bh-/.test(cls) && node?.classList?.remove) {
        for (const c of cls.split(/\s+/)) if (c.startsWith('bh-')) node.classList.remove(c);
      }
    });
  } catch {}
  try {
    ['#ag-prism-pulse-bar', '#ag-prism-pe-root', '#ag-prism-dock-root', '[data-ag-prism-owned="1"]'].forEach((sel) => {
      document.querySelectorAll?.(sel)?.forEach?.((host) => {
        try {
          const sr = host.shadowRoot;
          if (sr) {
            ['ag-br-pulse-ceramic-css', 'ag-br-pe-ceramic-css', 'ag-br-dock-ceramic-css', 'ag-br-dock-slot-css'].forEach((sid) => {
              sr.getElementById?.(sid)?.remove?.();
            });
          }
          if (host.attributes) {
            for (const a of Array.from(host.attributes)) {
              if (a && typeof a.name === 'string' && (a.name.startsWith('data-br-') || a.name.startsWith('data-ag-br-'))) {
                host.removeAttribute(a.name);
              }
            }
          }
        } catch {}
      });
    });
  } catch {}
  try {
    [
      'data-ag-br-orig-icon-hidden',
      'data-ag-br-status-replaced',
      'data-ag-br-swarm-hidden-native',
      'data-ag-br-native-send-hidden',
      'data-ag-br-sp-orig',
      'data-ag-br-pe-orig',
      'data-ag-br-home-hide',
    ].forEach((attr) => {
      document.querySelectorAll?.('[' + attr + ']')?.forEach?.((el) => {
        try {
          el.hidden = false;
          el.removeAttribute?.('hidden');
          el.style?.removeProperty?.('display');
          el.removeAttribute?.(attr);
        } catch {}
      });
    });
  } catch {}
  try {
    [
      'data-ag-br-orig-trig-icon', 'data-ag-br-icon-swapped', 'data-ag-br-icon-lead', 'data-ag-br-brand-swapped',
      'data-ag-br-nav-btn', 'data-ag-br-status', 'data-ag-br-swarm-glyph', 'data-ag-br-member-kind',
      'data-ag-br-subagent-role', 'data-ag-br-voice-phase', 'data-ag-br-settings-avatar', 'data-ag-br-settings-profile',
      'data-ag-br-account-card', 'data-ag-br-signout', 'data-ag-br-home-rail-top', 'data-ag-br-home-greeting-wrap',
      'data-ag-br-home-ws-bar', 'data-ag-br-home-composer-shell', 'data-ag-br-thinking-live', 'data-ag-br-msg-footer',
      'data-ag-br-proj-open', 'data-ag-br-drag-over', 'data-ag-br-settings-open', 'data-ag-br-view',
      'data-ag-br-tool-capsule', 'data-ag-br-subagent-bar', 'data-ag-br-step-pos', 'data-ag-br-step-state',
      'data-ag-br-mercury-ready', 'data-ag-br-orb-slot', 'data-ag-br-chip-kind', 'data-ag-br-chip-enter',
      'data-ag-br-chip-armed', 'data-ag-br-ai-beat', 'data-flex', 'data-push', 'data-br-managed', 'data-br-top-last', 'data-br-has-bot',
      'data-br-primary-chip', 'data-br-ctx-level', 'data-br-pe-paused',
      'data-ag-br-tree-lvl', 'data-ag-br-tree-live',
      'data-bh-sb', 'data-bh-cl', 'data-bh-row', 'data-bh-proj', 'data-bh-hdr', 'data-bh-body', 'data-bh-cv', 'data-bh-vp',
      'data-bh-turn', 'data-bh-bub', 'data-bh-tool', 'data-bh-cp', 'data-bh-tb', 'data-bh-ft', 'data-bh-ov', 'data-bh-ovh',
      'data-bh-aux', 'data-bh-spb', 'data-bh-term', 'data-bh-dlg',
    ].forEach((attr) => {
      document.querySelectorAll?.('[' + attr + ']')?.forEach?.((el) => el.removeAttribute?.(attr));
    });
  } catch {}
  const root = document.documentElement;
  if (root) {
    root.removeAttribute?.('data-ag-theme-id');
    try {
      root.classList?.remove?.('ag-th-sw');
      root.style?.removeProperty?.('--vt-x');
      root.style?.removeProperty?.('--vt-y');
      root.style?.removeProperty?.('--vt-r');
    } catch {}
    if (root.attributes) {
      for (const attr of Array.from(root.attributes)) {
        if (attr && typeof attr.name === 'string' && (attr.name.startsWith('data-ag-borealis-') || attr.name.startsWith('data-ag-br-'))) {
          root.removeAttribute(attr.name);
        }
      }
    }
  }
  for (const key of [
    '__agPrismThemePack',
    '__agPrismThemePackFactory',
    '__agPrismThemePackPending',
    '__agPrismBorealis',
    '__agPrismBorealisModules',
    '__agPrismBorealisAssetBridge',
    '__agPrismThemeAssetBridge',
    '__agPrismBorealisOrbEngine',
    '__agPrismBorealisProps3DEngine',
    '__agPrismBorealisKitEngine',
    '__agPrismBorealisFluidEngine',
    '__agPrismBorealisCss',
    '__agPrismThemeAssetResolve',
    '__agBrAnchorReveal',
    '__agBrAudio',
    '__agBrLiving',
  ]) {
    try { delete window[key]; } catch {}
    try { delete globalThis[key]; } catch {}
  }
  try { window.__agPrismThemeDockSlots?.borealis?.unmount?.(); } catch {}
  try {
    if (window.__agPrismThemeDockSlots && Object.prototype.hasOwnProperty.call(window.__agPrismThemeDockSlots, 'borealis')) {
      delete window.__agPrismThemeDockSlots.borealis;
    }
  } catch {}
  return { ok: true, status: 'off' };
})()`;

function shouldEnableThemePack(cfg) {
  return Boolean(
    cfg?.themeId &&
    typeof cfg.themeId === 'string' &&
    cfg.themeId.trim() !== '' &&
    cfg.themeId.trim() !== 'classic'
  );
}

function isSafeRelativePath(rel) {
  return typeof rel === 'string' &&
    rel.length > 0 &&
    !rel.includes('\0') &&
    !/[\x01-\x1f\x7f]/.test(rel) &&
    !rel.includes('\\') &&
    !/^[a-z]:/i.test(rel) &&
    !rel.startsWith('/') &&
    !rel.split('/').some((part) => !part || part === '.' || part === '..');
}

function isInside(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function walkRegularFiles(root, dir = root, out = [], state = { count: 0, entries: 0, totalBytes: 0 }, depth = 0) {
  if (depth > MAX_THEME_PACK_DIR_DEPTH) throw new Error('theme_depth_exceeded');
  for (const entry of iterateDirectorySync(dir)) {
    if (++state.entries > MAX_THEME_PACK_FILE_COUNT * 4) throw new Error('theme_too_many_entries');
    if (FORBIDDEN_THEME_DIRS.has(entry.name.toLowerCase())) throw new Error('theme_forbidden_dir');
    const fullPath = path.join(dir, entry.name);
    const stat = fs.lstatSync(fullPath);
    if (stat.isSymbolicLink()) throw new Error('theme_symlink');
    if (stat.isDirectory()) walkRegularFiles(root, fullPath, out, state, depth + 1);
    else if (stat.isFile()) {
      state.count += 1;
      if (state.count > MAX_THEME_PACK_FILE_COUNT) throw new Error('theme_too_many_files');
      state.totalBytes += stat.size;
      if (state.totalBytes > MAX_THEME_PACK_TOTAL_BYTES) throw new Error('theme_total_too_large');
      const rel = path.relative(root, fullPath).split(path.sep).join('/');
      if (FORBIDDEN_PACK_EXTENSIONS.has(path.extname(rel).toLowerCase())) throw new Error('theme_executable_file');
      out.push({ rel, fullPath, stat });
    } else {
      throw new Error('theme_invalid_file');
    }
  }
  return out;
}

function readBoundedFile(fullPath, maxBytes = MAX_THEME_FILE_BYTES) {
  const stat = fs.lstatSync(fullPath);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > maxBytes || stat.nlink > 1) {
    throw new Error('theme_invalid_file');
  }
  return readBoundedRegularFileSync(fullPath, maxBytes);
}

function inspectThemeCss(cssText, cssPath, declaredFiles) {
  if (typeof cssText !== 'string' || /[^\x00-\x7f\\]/.test(cssText)) throw new Error('theme_non_ascii_css');
  const plainCss = cssText.replace(/\/\*[\s\S]*?\*\//g, ' ');
  if (/:has\s*\(|javascript\s*:|expression\s*\(|@import\b|image-set\s*\(/i.test(plainCss)) {
    throw new Error('theme_active_css');
  }
  const assets = [];
  let invalidUrl = false;
  const rewrittenCss = cssText.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi, (whole, quoted, singleQuoted, bare) => {
    const rawTarget = String(quoted ?? singleQuoted ?? bare ?? '').trim();
    if (/^#[A-Za-z0-9_-]+$/.test(rawTarget)) return whole;
    if (!rawTarget || /[\\%?\0-\x1f\x7f:]/.test(rawTarget) || rawTarget.startsWith('/')) {
      invalidUrl = true;
      return whole;
    }
    const fragmentAt = rawTarget.indexOf('#');
    const target = fragmentAt < 0 ? rawTarget : rawTarget.slice(0, fragmentAt);
    const fragment = fragmentAt < 0 ? '' : rawTarget.slice(fragmentAt);
    if (!target || fragment && !/^#[A-Za-z0-9_-]+$/.test(fragment)) {
      invalidUrl = true;
      return whole;
    }
    const assetPath = path.posix.normalize(path.posix.join(path.posix.dirname(cssPath), target));
    if (!isSafeRelativePath(assetPath) || !Object.hasOwn(declaredFiles, assetPath) ||
        !ALLOWED_ASSET_EXTENSIONS.has(path.posix.extname(assetPath).toLowerCase())) {
      invalidUrl = true;
      return whole;
    }
    const index = assets.length;
    assets.push({ path: assetPath, marker: `__AG_THEME_ASSET_${index}__`, fragment });
    return `url("__AG_THEME_ASSET_${index}__")`;
  });
  if (invalidUrl || /url\s*\(/i.test(plainCss) && !/url\s*\(/i.test(cssText)) throw new Error('theme_css_url_rejected');
  if (/https?:\/\//i.test(plainCss) || /(?:^|[\s(])\/\//.test(plainCss)) throw new Error('theme_external_css_url');
  return { cssText: rewrittenCss, assets };
}

function resolveCssEntry(manifest, declaredFiles) {
  const explicit = manifest.cssEntry || manifest.entry || manifest.stylesheet;
  if (explicit) return typeof explicit === 'string' && explicit.toLowerCase().endsWith('.css') ? explicit : '';
  const entries = Object.keys(declaredFiles || {}).filter((name) => name.toLowerCase().endsWith('.css'));
  return entries.length === 1 ? entries[0] : '';
}

function verifyExternalThemeFromDisk(themeId, dlcDir) {
  if (!THEME_ID_RE.test(themeId) || themeId === 'classic') throw new Error('invalid_theme_id');
  const packDir = path.resolve(dlcDir, themeId);
  const packStat = fs.lstatSync(packDir);
  if (!packStat.isDirectory() || packStat.isSymbolicLink()) throw new Error('invalid_theme_dir');
  const realDir = fs.realpathSync(packDir);
  if (!isInside(fs.realpathSync(dlcDir), realDir)) throw new Error('theme_path_escape');

  const manifestPaths = ['dlc.manifest.json', 'manifest.json']
    .map((name) => path.join(realDir, name))
    .filter((fullPath) => fs.existsSync(fullPath));
  if (manifestPaths.length !== 1) throw new Error('missing_theme_manifest');
  const manifestBytes = readBoundedFile(manifestPaths[0], 64 * 1024);
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  if (manifest.id !== themeId || manifest.kind !== 'theme' || manifest.integrity?.algorithm !== 'sha256') {
    throw new Error('invalid_theme_manifest');
  }
  const declared = manifest.integrity.files;
  if (!declared || typeof declared !== 'object' || Array.isArray(declared) || Object.keys(declared).length === 0) {
    throw new Error('invalid_theme_integrity');
  }
  const actual = walkRegularFiles(realDir).filter(({ rel }) =>
    !['dlc.manifest.json', 'manifest.json', '.dlc-meta.json'].includes(rel)
  );
  if (actual.length !== Object.keys(declared).length) throw new Error('theme_file_set_mismatch');
  const actualByPath = new Map(actual.map((file) => [file.rel, file]));
  for (const [rel, digest] of Object.entries(declared)) {
    if (!isSafeRelativePath(rel) || typeof digest !== 'string' || !/^[a-f0-9]{64}$/i.test(digest)) {
      throw new Error('invalid_theme_integrity_file');
    }
    const file = actualByPath.get(rel);
    if (!file || !THEME_FILE_EXTENSIONS.has(path.extname(rel).toLowerCase())) throw new Error('theme_file_set_mismatch');
    const bytes = readBoundedFile(file.fullPath, MAX_THEME_FILE_BYTES);
    const actualDigest = crypto.createHash('sha256').update(bytes).digest('hex');
    if (actualDigest.toLowerCase() !== digest.toLowerCase()) throw new Error('theme_integrity_mismatch');
  }
  const cssPath = resolveCssEntry(manifest, declared);
  if (!cssPath || !isSafeRelativePath(cssPath) || !Object.hasOwn(declared, cssPath)) throw new Error('missing_theme_css');
  const cssFile = actualByPath.get(cssPath);
  if (!cssFile || !isInside(realDir, fs.realpathSync(cssFile.fullPath))) throw new Error('theme_path_escape');
  const cssText = readBoundedFile(cssFile.fullPath).toString('utf8');
  const checkedCss = inspectThemeCss(cssText, cssPath, declared);
  return { id: themeId, ...checkedCss, sourceCssText: cssText, manifest, installDir: realDir, cssPath };
}

function validateExternalTheme(themeId, externalTheme, opts) {
  if (!externalTheme || externalTheme.id !== themeId || externalTheme.manifest?.id !== themeId) {
    throw new Error('invalid_external_theme');
  }
  if (typeof externalTheme.installDir === 'string' && externalTheme.installDir) {
    const dlcDir = opts?.dlcDir || path.dirname(externalTheme.installDir);
    const diskTheme = verifyExternalThemeFromDisk(themeId, dlcDir);
    if (diskTheme.installDir !== path.resolve(externalTheme.installDir) ||
        (externalTheme.cssPath && externalTheme.cssPath !== diskTheme.cssPath) ||
        (typeof externalTheme.cssText === 'string' && externalTheme.cssText !== diskTheme.sourceCssText)) {
      throw new Error('external_theme_changed');
    }
    return diskTheme;
  }
  const manifest = externalTheme.manifest;
  if (manifest.kind !== 'theme' || manifest.integrity?.algorithm !== 'sha256') throw new Error('invalid_external_theme');
  const cssPath = resolveCssEntry(manifest, manifest.integrity.files);
  const files = manifest.integrity.files;
  if (!cssPath || Object.keys(files).length !== 1 || !Object.hasOwn(files, cssPath)) {
    throw new Error('unverified_external_theme');
  }
  const checkedCss = inspectThemeCss(externalTheme.cssText, cssPath, files);
  const originalDigest = crypto.createHash('sha256').update(externalTheme.cssText, 'utf8').digest('hex');
  if (originalDigest.toLowerCase() !== String(files[cssPath]).toLowerCase()) throw new Error('theme_integrity_mismatch');
  return { id: themeId, ...checkedCss, manifest, cssPath, installDir: '' };
}

function resolveDefaultDlcDir(opts) {
  if (typeof opts?.dlcDir === 'string' && opts.dlcDir.trim()) return path.resolve(opts.dlcDir.trim());
  if (typeof opts?.baseDir === 'string' && opts.baseDir.trim()) return path.join(path.resolve(opts.baseDir.trim()), 'dlc');
  return path.join(os.homedir(), '.gemini', 'antigravity', 'sidecar_data', 'obsidian-prism', 'dlc');
}

function compileRuntime({ themeId, cssText, assets = [], sourceBodies, hasSignedScripts = false }) {
  const isScripted = themeId === 'borealis' || hasSignedScripts;
  const runtimeBody = isScripted
    ? `${sourceBodies.bridge}\n__AG_BOREALIS_ENGINES__();\n${sourceBodies.rest || ''}\nconst api=window.__agPrismThemePack;if(!api||typeof api.sync!=='function')return{ok:false,status:'mount-failed'};const style=document.createElement('style');style.id='ag-prism-theme-pack-css';style.setAttribute('data-ag-prism-theme-pack-owned','1');style.textContent=css;(document.head||document.documentElement).appendChild(style);api.init?.(bootCfg);api.sync(Object.assign({},bootCfg,{cssText:css}));`
    : `${sourceBodies.bridge}\nconst prior=window.__agPrismThemePack;if(prior&&typeof prior.destroy==='function')prior.destroy();const style=document.createElement('style');style.id='ag-prism-theme-pack-css';style.setAttribute('data-ag-prism-theme-pack-owned','1');style.textContent=css;(document.head||document.documentElement).appendChild(style);const root=document.documentElement;root.setAttribute('data-ag-theme-id',themeId);let dead=false;const api={status:'loading',destroy:function(){if(dead)return;dead=true;this.status='destroyed';style.remove();root.removeAttribute('data-ag-theme-id');(window.__agPrismThemeAssetBridge||window.__agPrismBorealisAssetBridge)?.revokeAll?.();window.__agPrismThemePack=null;},sync:function(){if(!dead)root.setAttribute('data-ag-theme-id',themeId);},getStatus:function(){return{status:this.status};},getDebugState:function(){return{destroyed:dead,themeId:themeId};}};window.__agPrismThemePack=api;Promise.all(assets.map((asset)=>(window.__agPrismThemeAssetBridge||window.__agPrismBorealisAssetBridge).loadAssetObjectUrl(asset.path,themeId))).then((urls)=>{if(dead)return;let rendered=css;for(let i=0;i<urls.length;i+=1)rendered=rendered.split(assets[i].marker).join(urls[i]+assets[i].fragment);style.textContent=rendered;api.status='active';}).catch(()=>api.destroy());`;
  const raw = `(() => {try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}
const bootCfg=__BC__,targetHash=__TH__,themeId=${JSON.stringify(themeId)},css=__CSS__,assets=__ASSETS__;
const rootWin=typeof window!=='undefined'?window:globalThis;
if(!document.documentElement)return{ok:false,status:'no-document'};
document.documentElement.setAttribute('data-ag-prism-master','1');
const previous=rootWin.__agPrismThemePack;
if(${isScripted ? 'true' : 'false'}&&previous&&previous.__prismCodeHash===targetHash&&typeof previous.syncConfig==='function'&&previous.getStatus?.()?.status!=='destroyed'){
  previous.syncConfig(Object.assign({},bootCfg,{cssText:css}));
  return{ok:true,status:'mounted',syncedInPlace:true,themeId:themeId,codeHash:targetHash};
}
if(previous&&typeof previous.destroy==='function')previous.destroy();
document.getElementById?.('ag-prism-theme-pack-css')?.remove();
document.getElementById?.('ag-prism-borealis-home-style')?.remove();
document.getElementById?.('ag-prism-borealis-ws-style')?.remove();
document.getElementById?.('ag-prism-borealis-set-style')?.remove();
document.getElementById?.('ag-prism-borealis-aux-style')?.remove();
document.getElementById?.('ag-prism-borealis-pop-style')?.remove();
${isScripted ? 'rootWin.__agPrismBorealisCss=css;' : ''}
${runtimeBody}
const mounted=rootWin.__agPrismThemePack;if(mounted&&typeof mounted==='object')mounted.__prismCodeHash=targetHash;
return{ok:true,status:'mounted',themeId:themeId,codeHash:targetHash};
}catch(error){return __ERR_BND__(error);}})()`;
  const compiledShell = minifySingleSource(raw, { allowMemberProps: false })
    .replace(/__ERR_BND__\(([^)]+)\)/, (_, v) => `{ ok: false, status: 'error', channel: 'themePack', error: String(${v} && ${v}.message || ${v}).slice(0, 300), stack: String(${v} && ${v}.stack || '').slice(0, 600) }`);
  if (!isScripted) return compiledShell;
  const enginesBlock = sourceBodies.engines ? `\n;${sourceBodies.engines}\n` : '';
  return compiledShell.replace(/__AG_BOREALIS_ENGINES__\(\);?/, () => enginesBlock);
}

function setMemCache(key, value) {
  if (MEM_CACHE.has(key)) MEM_CACHE.delete(key);
  MEM_CACHE.set(key, value);
  if (MEM_CACHE.size > MAX_MEM_CACHE_ENTRIES) MEM_CACHE.delete(MEM_CACHE.keys().next().value);
}

function resolveGenericBridgePath(effectiveRoot) {
  const generic = path.join(effectiveRoot, ...GENERIC_ASSET_BRIDGE_REL.split('/'));
  if (fs.existsSync(generic) && !fs.lstatSync(generic).isSymbolicLink()) return generic;
  const legacy = path.join(DEFAULT_ROOT_DIR, ...GENERIC_ASSET_BRIDGE_REL.split('/'));
  if (fs.existsSync(legacy) && !fs.lstatSync(legacy).isSymbolicLink()) return legacy;
  return '';
}

function resolveSignedThemeEntries(themeId, options, fallbackRootDir) {
  const effectiveRoot = options.rootDir || fallbackRootDir;
  const bridgePath = resolveGenericBridgePath(effectiveRoot);
  if (!bridgePath) return null;
  const dlcDir = resolveDefaultDlcDir(options);
  const verified = options.verifiedThemePack || readVerifiedThemePackFiles(themeId, {
    dlcDir,
    userDataDir: options.baseDir,
    baseDir: options.baseDir,
    repoRoot: options.repoRoot || effectiveRoot,
    gitRepoDir: options.gitRepoDir || '',
    trustedEd25519Pubkeys: options.trustedEd25519Pubkeys,
    standaloneDirs: options.standaloneDirs,
    forceDevLocal: options.forceDevLocal === true,
  });
  if (!verified || !verified.files || !verified.files.size) return null;

  const entry = verified.manifest?.entry && typeof verified.manifest.entry === 'object' ? verified.manifest.entry : null;
  const homeStyleSet = new Set();
  const wsStyleSet = new Set();
  const engineSet = new Set();
  const ordered = [];
  const seen = new Set();
  const pushIfValid = (rel) => {
    if (typeof rel !== 'string' || !isSafeRelativePath(rel) || seen.has(rel)) return false;
    const buf = verified.files.get(rel);
    if (!buf) return false;
    seen.add(rel);
    ordered.push({ rel, fullPath: path.join(verified.installDir, ...rel.split('/')), buf });
    return true;
  };

  if (entry) {
    if (Array.isArray(entry.styles)) {
      for (const rel of entry.styles) pushIfValid(rel);
    } else if (entry.styles && typeof entry.styles === 'object') {
      for (const rel of entry.styles.core || []) pushIfValid(rel);
      for (const rel of entry.styles.home || []) if (pushIfValid(rel)) homeStyleSet.add(rel);
      for (const rel of entry.styles.workspace || []) if (pushIfValid(rel)) wsStyleSet.add(rel);
    }
    for (const rel of entry.engines || []) if (pushIfValid(rel)) engineSet.add(rel);
    for (const rel of entry.scripts || []) pushIfValid(rel);
    if (typeof entry.dockSlot === 'string') pushIfValid(entry.dockSlot);
  } else if (themeId === 'borealis') {
    for (const rel of BOREALIS_LEGACY_ORDER) {
      if (!pushIfValid(rel)) return null;
      if (rel === 'borealis-styles-home.css') homeStyleSet.add(rel);
      if (rel === 'borealis-styles-workspace.css' || rel === 'borealis-styles-living.css') wsStyleSet.add(rel);
      if (isPrebuiltEngineFile(rel)) engineSet.add(rel);
    }
  } else {
    const allKeys = [...verified.files.keys()].sort();
    for (const rel of allKeys) if (rel.endsWith('.css')) pushIfValid(rel);
    for (const rel of allKeys) if (rel.endsWith('.js')) pushIfValid(rel);
  }

  if (!ordered.length) return null;
  const entries = [{ rel: GENERIC_ASSET_BRIDGE_REL, fullPath: bridgePath, buf: null }, ...ordered];
  return { entries, homeStyleSet, wsStyleSet, engineSet, verified };
}

function createThemePackBuilder({ rootDir = DEFAULT_ROOT_DIR, readConfig = null, bundleCache = null } = {}) {
  const resolveInputConfig = (config) =>
    config && typeof config === 'object' ? config : typeof readConfig === 'function' ? readConfig() : DEFAULT_CONFIG;
  const resolveConfig = (config) => reconcileConfigAliases(resolveInputConfig(config));
  function buildThemePackChannel(config = null, opts = null) {
    const rawConfig = resolveInputConfig(config);
    let cfg = resolveConfig(rawConfig);
    if (!shouldEnableThemePack(rawConfig)) return '';
    cfg = { ...cfg, themeId: rawConfig.themeId.trim() };
    const themeId = cfg.themeId.trim();
    if (!THEME_ID_RE.test(themeId)) return '';
    const options = opts && typeof opts === 'object' ? opts : {};
    try {
      let fileEntries = [];
      let extraTag = '';
      let external = null;
      let signedMeta = null;
      if (!options.externalTheme) {
        signedMeta = resolveSignedThemeEntries(themeId, options, rootDir);
      }
      if (signedMeta) {
        fileEntries = signedMeta.entries;
        const { source, version, manifest } = signedMeta.verified;
        extraTag = [themeId, source, version, manifest?.integrity?.signature || JSON.stringify(manifest?.entry || null)].join('\0');
      } else {
        external = options.externalTheme
          ? validateExternalTheme(themeId, options.externalTheme, options)
          : verifyExternalThemeFromDisk(themeId, resolveDefaultDlcDir(options));
        const bridgePath = resolveGenericBridgePath(options.rootDir || rootDir);
        if (!bridgePath) return '';
        fileEntries = [{ rel: GENERIC_ASSET_BRIDGE_REL, fullPath: bridgePath }];
        extraTag = `${themeId}\0${JSON.stringify(external.manifest)}\0${external.cssText}`;
      }
      const compileThemeAssets = () => {
        let theme;
        if (signedMeta) {
          const cssParts = [];
          const bridgeParts = [];
          const engineParts = [];
          const restParts = [];
          const homeParts = [];
          const wsParts = [];
          const setParts = [];
          const auxParts = [];
          const popParts = [];
          const splitTaggedCss = (raw) => {
            const coreChunks = [];
            const re = /\/\*!@BR_(HOME|WS|SET|AUX|POP)_S\*\/([\s\S]*?)\/\*!@BR_\1_E\*\//g;
            let last = 0;
            let m;
            while ((m = re.exec(raw)) !== null) {
              if (m.index > last) coreChunks.push(raw.slice(last, m.index));
              const body = minifyCss(m[2]);
              if (body) {
                if (m[1] === 'HOME') homeParts.push(body);
                else if (m[1] === 'WS') wsParts.push(body);
                else if (m[1] === 'SET') setParts.push(body);
                else if (m[1] === 'AUX') auxParts.push(body);
                else popParts.push(body);
              }
              last = re.lastIndex;
            }
            if (last < raw.length) coreChunks.push(raw.slice(last));
            return minifyCss(coreChunks.join('\n'));
          };
          for (const file of fileEntries) {
            const src = Buffer.isBuffer(file.buf) ? file.buf.toString('utf8') : fs.readFileSync(file.fullPath, 'utf8');
            if (file.rel.endsWith('.css')) {
              if (signedMeta.homeStyleSet.has(file.rel) || file.rel === 'borealis-styles-home.css') {
                const minCss = minifyCss(src);
                if (minCss) homeParts.unshift(minCss);
              } else if (signedMeta.wsStyleSet.has(file.rel) || file.rel === 'borealis-styles-workspace.css' || file.rel === 'borealis-styles-living.css') {
                const minCss = minifyCss(src);
                if (minCss) wsParts.push(minCss);
              } else {
                const coreCss = splitTaggedCss(src);
                if (coreCss) cssParts.push(coreCss);
              }
            }
            else if (isPrebuiltEngineFile(file.rel, signedMeta.engineSet)) engineParts.push(src.trim().replace(/;?\s*$/, ';'));
            else if (file.rel === GENERIC_ASSET_BRIDGE_REL || file.rel === 'borealis-asset-bridge.js') bridgeParts.push(src);
            else restParts.push(src);
          }
          if (homeParts.length) cssParts.push(`/*@BR_HOME_S*/${homeParts.join('\n')}/*@BR_HOME_E*/`);
          if (wsParts.length) cssParts.push(`/*@BR_WS_S*/${wsParts.join('\n')}/*@BR_WS_E*/`);
          if (setParts.length) cssParts.push(`/*@BR_SET_S*/${setParts.join('\n')}/*@BR_SET_E*/`);
          if (auxParts.length) cssParts.push(`/*@BR_AUX_S*/${auxParts.join('\n')}/*@BR_AUX_E*/`);
          if (popParts.length) cssParts.push(`/*@BR_POP_S*/${popParts.join('\n')}/*@BR_POP_E*/`);
          theme = {
            cssText: cssParts.join('\n'),
            sourceBodies: { bridge: bridgeParts.join(';\n'), engines: engineParts.join('\n'), rest: restParts.join(';\n'), client: '' },
          };
        } else {
          theme = {
            cssText: minifyCss(external.cssText),
            assets: external.assets || [],
            sourceBodies: {
              bridge: minifySingleSource(fs.readFileSync(fileEntries[0].fullPath, 'utf8'), { allowMemberProps: false }),
              engines: '', rest: '', client: '',
            },
          };
        }
        const template = compileRuntime({
          themeId,
          cssText: theme.cssText,
          assets: theme.assets || [],
          sourceBodies: theme.sourceBodies,
          hasSignedScripts: Boolean(signedMeta),
        });
        const minRuntime = template
          .replace('__CSS__', () => packLzssJsExpr(theme.cssText) || serializeJsonForEval(theme.cssText))
          .replace('__ASSETS__', () => serializeJsonForEval(theme.assets || []));
        const codeHash = computeHash(minRuntime);
        return { minRuntime, codeHash };
      };
      const sig = `${themeId}\0${fileEntries.map((file) => `${file.rel}:${getFileSig(file.fullPath)}`).join('|')}\0${sha256Text(extraTag || '')}`;
      let compiled;
      const canUseBundleCache = bundleCache &&
        typeof bundleCache.getChannelMemCache === 'function' &&
        typeof bundleCache.resolveChannelAssetsWithDiskCache === 'function';
      if (canUseBundleCache) {
        compiled = bundleCache.resolveChannelAssetsWithDiskCache({
          channelName: 'themePack',
          sig,
          fileEntries,
          extraTag,
          opts: options,
          compileFn: compileThemeAssets,
          toCacheEntry: (assets, sourceHash) => ({
            sourceHash, codeHash: assets.codeHash, minRuntime: assets.minRuntime,
            payloadSha256: sha256Text(`${assets.codeHash}\0${assets.minRuntime}`), updatedAt: Date.now(),
          }),
          fromCacheEntry: (entry) => ({ minRuntime: entry.minRuntime, codeHash: entry.codeHash }),
        });
      } else {
        const cacheKey = `${themeId}:${path.resolve(options.rootDir || rootDir)}`;
        compiled = MEM_CACHE.get(cacheKey);
        if (!compiled || compiled.sig !== sig) {
          const built = compileThemeAssets();
          compiled = { ...built, sig };
          setMemCache(cacheKey, compiled);
        }
      }
      const bootJson = serializeJsonForEval({ ...cfg, themeId });
      const hashJson = serializeJsonForEval(compiled.codeHash);
      const expression = compiled.minRuntime
        .replace('__BC__', () => bootJson)
        .replace('__TH__', () => hashJson);
      return tagChannelExpressionHash(expression, compiled.codeHash);
    } catch {
      return '';
    }
  }
  return {
    shouldEnableThemePack,
    buildThemePackChannel,
    clearThemePackMemCache() {
      MEM_CACHE.clear();
      try { bundleCache?.setChannelMemCache?.('themePack', null); } catch {}
    },
  };
}

const standalone = createThemePackBuilder();
const createCh30Builders = createThemePackBuilder;

module.exports = {
  BOREALIS_FILES,
  THEME_PACK_REMOVE_EXPRESSION,
  shouldEnableThemePack,
  buildThemePackChannel: standalone.buildThemePackChannel,
  clearThemePackMemCache: standalone.clearThemePackMemCache,
  createCh30Builders,
  createThemePackBuilder,
};
