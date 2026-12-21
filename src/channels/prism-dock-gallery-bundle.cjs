// On-demand Prism Dock theme gallery & theme settings slot bundle builders (extracted from builders-prism-dock.cjs)
'use strict';

const path = require('node:path');
const { computeHash, serializeJsonForEval } = require('../utils/fs-safe.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { readVerifiedThemePackFiles } = require('./theme-pack-reader.cjs');

const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..', '..');
const THEME_GALLERY_BUNDLE_CACHE = new Map();

function buildThemeGalleryBundleExpression(opts, buildAuxDockBundle) {
  return buildAuxDockBundle({
    sentinelRel: 'vendor/prism-dock/dock-theme-gallery.js',
    cache: THEME_GALLERY_BUNDLE_CACHE,
    globalKey: '__agPrismThemeGallery',
    hashKey: '__agPrismThemeGalleryHash',
    readyMethod: 'renderThemeGallery',
    readyProp: 'hasThemeGallery',
    errReason: 'theme_gallery_bundle_error',
    files: [
      { rel: 'vendor/prism-dock/dock-theme-readme.js', optional: true },
      { rel: 'vendor/prism-dock/dock-theme-covers.js', optional: true },
      { rel: 'vendor/prism-dock/dock-theme-gallery.js' },
    ],
  }, opts);
}

// Verified official theme pure Dock settings slot bundle (zero Ch30 host CSS activation during Classic preview)
function buildThemeSlotBundleExpression(themeId, opts = null) {
  const tid = typeof themeId === 'string' ? themeId.trim().toLowerCase() : '';
  if (!tid || tid === 'classic' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(tid)) return '';
  const o = opts && typeof opts === 'object' ? opts : {};
  const effectiveRoot = typeof o.rootDir === 'string' && o.rootDir.trim() ? path.resolve(o.rootDir.trim()) : DEFAULT_ROOT_DIR;
  const verified = readVerifiedThemePackFiles(tid, {
    dlcDir: o.dlcDir,
    userDataDir: o.baseDir || o.userDataDir,
    baseDir: o.baseDir,
    repoRoot: o.repoRoot || effectiveRoot,
    gitRepoDir: o.gitRepoDir || '',
    trustedEd25519Pubkeys: o.trustedEd25519Pubkeys,
    standaloneDirs: o.standaloneDirs,
    forceDevLocal: o.forceDevLocal === true,
  });
  const declaredSlot = typeof verified?.manifest?.entry?.dockSlot === 'string'
    ? verified.manifest.entry.dockSlot.trim()
    : '';
  const candidates = [declaredSlot, `${tid}-dock-themes-slot.js`, 'dock-themes-slot.js'].filter(Boolean);
  let buf = null;
  for (const rel of candidates) {
    if (rel.includes('..') || rel.includes('\\') || rel.startsWith('/')) continue;
    buf = verified?.files?.get?.(rel) || null;
    if (buf) break;
  }
  if (!buf) return '';
  const payload = minifySingleSource(buf.toString('utf8'), { allowMemberProps: false });
  if (!payload) return '';
  const tidJson = serializeJsonForEval(tid);
  const hashJson = serializeJsonForEval(computeHash(payload));
  return `(() => {try{const tid=${tidJson},h=${hashJson},w=typeof window!=='undefined'?window:globalThis,g=globalThis,reg=w.__agPrismThemeDockSlots||g.__agPrismThemeDockSlots,hm=w.__agPrismThemeSlotHashes||g.__agPrismThemeSlotHashes||{};if(reg&&reg[tid]&&typeof reg[tid].mount==='function'&&hm[tid]===h)return{ok:true,injected:false,reused:true,hasThemeSlot:true,themeId:tid,codeHash:h};;${payload};hm[tid]=h;w.__agPrismThemeSlotHashes=hm;g.__agPrismThemeSlotHashes=hm;const r2=w.__agPrismThemeDockSlots||g.__agPrismThemeDockSlots,ready=Boolean(r2&&r2[tid]&&typeof r2[tid].mount==='function');return{ok:ready,injected:true,reused:false,hasThemeSlot:ready,themeId:tid,codeHash:h};}catch(e){return{ok:false,injected:false,hasThemeSlot:false,reason:'theme_slot_bundle_error',error:String(e&&e.message||e).slice(0,240)};}})()`;
}

module.exports = {
  buildThemeGalleryBundleExpression,
  buildThemeSlotBundleExpression,
};
