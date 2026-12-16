// 第二十通道（Ch20 Prism Dock）语种规范化、词典沙箱切片与压缩编译辅助模块
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { serializeJsonForEval, getFileSig } = require('../utils/fs-safe.cjs');
const { packDeflateBase91Expr } = require('../compiler/pack-deflate-b91.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');

const CANONICAL_DOCK_LOCALES = Object.freeze(['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
const DOCK_I18N_REL_FILES = Object.freeze([
  'vendor/prism-dock/dock-i18n-cjk.js',
  'vendor/prism-dock/dock-i18n-latin.js',
  'vendor/prism-dock/dock-i18n-v2-cjk.js',
  'vendor/prism-dock/dock-i18n-v2-latin.js',
  'vendor/prism-dock/dock-i18n-v2-vi.js',
  'vendor/prism-dock/dock-i18n-v2-pt-br.js',
  'vendor/prism-dock/dock-i18n-v3-cjk.js',
  'vendor/prism-dock/dock-i18n-v3-latin.js',
]);
const PACK_CACHE = new Map();

function normalizeExplicitDockLocale(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.trim().toLowerCase().replace(/_/g, '-');
  if (!s || s.length > 32 || s === 'auto') return '';
  if (s === 'zh-tw' || s === 'zh-hk' || s === 'zh-mo' || s === 'zh-hant' || s.startsWith('zh-hant-') || s.startsWith('zh-tw-') || s.startsWith('zh-hk-') || s.startsWith('zh-mo-')) return 'zh-TW';
  if (s === 'yue' || s.startsWith('yue-') || s.startsWith('zh-yue') || s.includes('cantonese') || s === 'zh' || s === 'zh-cn' || s === 'zh-sg' || s === 'zh-hans' || s.startsWith('zh-hans-') || s.startsWith('zh-cn-')) return 'zh-CN';
  if (s === 'pt' || s === 'pt-br' || s.startsWith('pt-')) return 'pt-BR';
  if (s === 'vi' || s.startsWith('vi-')) return 'vi';
  if (s === 'tr' || s.startsWith('tr-') || s === 'turkish' || s === 'türkçe') return 'tr';
  for (const c of ['en', 'ja', 'ko', 'es', 'fr', 'de']) {
    if (s === c || s.startsWith(`${c}-`)) return c;
  }
  return '';
}

function normalizeDockLocale(raw) {
  if (typeof raw === 'string' && raw.trim().toLowerCase().startsWith('zh-')) {
    return normalizeExplicitDockLocale(raw) || 'zh-CN';
  }
  return normalizeExplicitDockLocale(raw) || 'en';
}

function resolveKeepLocales(targetSpec = 'en') {
  if (Array.isArray(targetSpec)) {
    const out = [];
    for (const item of targetSpec) {
      const norm = normalizeDockLocale(item);
      if (!out.includes(norm)) out.push(norm);
    }
    if (!out.includes('en')) out.push('en');
    return out;
  }
  const raw = String(targetSpec || 'en').trim();
  if (raw === 'auto' || raw.startsWith('auto:')) {
    const sys = raw.startsWith('auto:') ? normalizeDockLocale(raw.slice(5)) : 'en';
    const out = ['en', 'zh-CN'];
    if (!out.includes(sys)) out.push(sys);
    return out;
  }
  const loc = normalizeDockLocale(raw);
  return loc === 'en' ? ['en'] : [loc, 'en'];
}

function loadMergedDockI18nPacks(i18nEntries) {
  if (!Array.isArray(i18nEntries) || !i18nEntries.length) return null;
  const sig = i18nEntries.map((e) => `${e.fullPath}:${getFileSig(e.fullPath)}`).join('|');
  const cached = PACK_CACHE.get(sig);
  if (cached) return cached;
  const sandbox = { globalThis: null, window: null };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  for (const entry of i18nEntries) {
    vm.runInNewContext(fs.readFileSync(entry.fullPath, 'utf8'), sandbox, { filename: entry.rel, timeout: 2000 });
  }
  const packs = sandbox.__agPrismDockI18n && sandbox.__agPrismDockI18n.packs;
  if (packs && typeof packs === 'object') {
    if (PACK_CACHE.size > 8) PACK_CACHE.clear();
    PACK_CACHE.set(sig, packs);
    return packs;
  }
  return null;
}

function extractDockI18nDict(rootDir, rawLang) {
  const lang = normalizeExplicitDockLocale(rawLang);
  if (!lang || !CANONICAL_DOCK_LOCALES.includes(lang)) {
    return { ok: false, code: 'invalid_locale', error: 'Invalid or unsupported dock locale' };
  }
  const entries = DOCK_I18N_REL_FILES
    .map((rel) => ({ rel, fullPath: path.join(rootDir, ...rel.split('/')) }))
    .filter((e) => fs.existsSync(e.fullPath));
  if (!entries.length) {
    return { ok: false, code: 'i18n_packs_missing', error: 'Dock i18n dictionary files not found' };
  }
  const packs = loadMergedDockI18nPacks(entries);
  if (!packs) {
    return { ok: false, code: 'i18n_load_failed', error: 'Failed to load dock i18n packs' };
  }
  const enPack = packs.en && typeof packs.en === 'object' ? packs.en : {};
  const targetPack = packs[lang] && typeof packs[lang] === 'object' ? packs[lang] : {};
  const dict = { ...enPack };
  for (const [k, v] of Object.entries(targetPack)) {
    if (typeof v === 'string' && v.length > 0) dict[k] = v;
  }
  return { ok: true, lang, dict };
}

function packI18nTextExpr(text) {
  return packDeflateBase91Expr(text, { lzThreshold: 5600, minSavingsBytes: 64 });
}

// 在隔离沙箱中读取词典包并按目标语种切片提取可扁平化的纯文本或回退表达式
function extractCompactI18nData(i18nEntries, targetLocale = 'en') {
  if (!i18nEntries.length) return { flat: '', fallback: '' };
  const keepList = resolveKeepLocales(targetLocale);
  try {
    const packs = loadMergedDockI18nPacks(i18nEntries);
    const langs = packs && typeof packs === 'object' ? keepList.filter((l) => packs[l] && typeof packs[l] === 'object') : [];
    const fallbackLangs = langs.length > 0 ? langs : (packs && typeof packs === 'object' ? Object.keys(packs).slice(0, 1) : []);
    if (fallbackLangs.length > 0) {
      const keySet = new Set();
      for (const l of fallbackLangs) for (const k of Object.keys(packs[l] || {})) keySet.add(k);
      const keys = [...keySet].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      if (keys.length > 0) {
        const rows = {};
        for (const lang of fallbackLangs) {
          const p = packs[lang] || {};
          rows[lang] = keys.map((k) => (typeof p[k] === 'string' ? p[k] : ''));
        }
        const canFlat = !keys.some((k) => /[|\n]/.test(k)) && fallbackLangs.every((l) => rows[l].every((v) => !/[|\n]/.test(v)));
        if (canFlat) {
          const flat = [keys.join('|'), ...fallbackLangs.map((l) => [l, ...rows[l]].join('|'))].join('\n');
          return { flat, fallback: '' };
        }
        const json = serializeJsonForEval({ k: keys, r: rows });
        const packed = packI18nTextExpr(json);
        return {
          flat: '',
          fallback: '(()=>{const d=JSON.parse(__PACKED__),g=typeof globalThis!=="undefined"?globalThis:window,r=g.__agPrismDockI18n=g.__agPrismDockI18n||{packs:{}};if(!r.packs||typeof r.packs!=="object")r.packs={};for(const l of Object.keys(d.r)){const p={},v=d.r[l];for(let i=0;i<d.k.length;i++)p[d.k[i]]=v[i]||"";r.packs[l]=p}typeof window!=="undefined"&&window!==g&&(window.__agPrismDockI18n=r)})()'.replace('__PACKED__', () => packed),
        };
      }
    }
  } catch {}
  return { flat: '', fallback: '' };
}

function buildI18nUnpackCode(packedExprVar, packedExprInline, hasGW) {
  const srcExpr = packedExprVar || packedExprInline;
  const gwDecl = hasGW ? '' : ',g=typeof globalThis!="undefined"?globalThis:window,w=typeof window!="undefined"?window:g';
  return 'let l=__SRC__.split("\\n"),k=l[0].split("|")__GW__,r=g.__agPrismDockI18n||={packs:{}},P=r.packs;if(!P||typeof P!="object")P=r.packs={};for(let a=1,c,p,i;a<l.length;a++){for(c=l[a].split("|"),p={},i=0;i<k.length;i++)p[k[i]]=c[i+1]||"";P[c[0]]=p}w!=g&&(w.__agPrismDockI18n=r)'
    .replace('__SRC__', () => srcExpr).replace('__GW__', () => gwDecl);
}

function compileFallbackI18nPart(i18nEntries, i18nData, targetLocale = 'en') {
  if (i18nData.flat) {
    const packed = packI18nTextExpr(i18nData.flat);
    return '(()=>{__UNPACK__})()'.replace('__UNPACK__', () => buildI18nUnpackCode(null, packed));
  }
  if (i18nData.fallback) return i18nData.fallback;
  const keep = resolveKeepLocales(targetLocale);
  const rawMin = i18nEntries
    .map((e) => minifySingleSource(fs.readFileSync(e.fullPath, 'utf8'), { allowMemberProps: false }))
    .filter(Boolean)
    .join(';\n');
  if (!rawMin) return '';
  return `${rawMin};(()=>{const g=typeof globalThis!=="undefined"?globalThis:window,r=g.__agPrismDockI18n;if(r&&r.packs){const k=new Set(${serializeJsonForEval(keep)});for(const l of Object.keys(r.packs))if(!k.has(l))delete r.packs[l]}})()`;
}

module.exports = {
  CANONICAL_DOCK_LOCALES,
  DOCK_I18N_REL_FILES,
  normalizeExplicitDockLocale,
  normalizeDockLocale,
  resolveKeepLocales,
  packI18nTextExpr,
  extractCompactI18nData,
  buildI18nUnpackCode,
  compileFallbackI18nPart,
  extractDockI18nDict,
};
