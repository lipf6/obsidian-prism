'use strict';

const fs = require('fs');
const path = require('path');
const { isValidSourceStatsArray } = require('./cache-validate.cjs');

// 收集所有会影响打包/通道输出的自源模块（cdp.js + 工具/配置真相源 + src/compiler + src/channels）
function listSelfFingerprintFiles(rootDir) {
  const files = [{ rel: 'cdp.js', fullPath: path.join(rootDir, 'cdp.js'), optional: false }];
  const fixedSrc = [
    'src/utils/fs-safe.cjs', 'src/config/schema.cjs', 'src/compat/third-party-compat.cjs',
  ];
  for (const rel of fixedSrc) {
    files.push({ rel, fullPath: path.join(rootDir, ...rel.split('/')), optional: true });
  }
  for (const subDir of ['src/compiler', 'src/channels']) {
    const absDir = path.join(rootDir, ...subDir.split('/'));
    try {
      const names = fs.readdirSync(absDir).filter((n) => n.endsWith('.cjs') || n.endsWith('.mjs')).sort();
      for (const name of names) {
        files.push({ rel: `${subDir}/${name}`, fullPath: path.join(absDir, name), optional: true });
      }
    } catch {}
  }
  return files;
}

function collectFilesStatTuples(fileSpecs, statFn = fs.statSync) {
  const out = [];
  for (const item of fileSpecs) {
    if (!item || !item.fullPath) return null;
    try {
      const st = statFn(item.fullPath);
      out.push([item.rel, st.mtimeMs, st.size, st.ctimeMs]);
    } catch {
      if (item.optional) out.push([item.rel, -1, -1, -1]);
      else return null;
    }
  }
  return out;
}

function matchesCachedStatTuples(cachedStats, fileSpecs, statFn = fs.statSync) {
  if (!isValidSourceStatsArray(cachedStats) || cachedStats.length !== fileSpecs.length) {
    return { ok: false, statSig: '' };
  }
  const sigParts = [];
  for (let i = 0; i < fileSpecs.length; i++) {
    const item = fileSpecs[i];
    const exp = cachedStats[i];
    if (!item || !item.fullPath || exp[0] !== item.rel) return { ok: false, statSig: '' };
    try {
      const st = statFn(item.fullPath);
      if (st.mtimeMs !== exp[1] || st.size !== exp[2] || st.ctimeMs !== exp[3]) return { ok: false, statSig: '' };
      sigParts.push(`${item.rel}:${st.mtimeMs}:${st.size}`);
    } catch {
      if (!item.optional || exp[1] !== -1 || exp[2] !== -1 || exp[3] !== -1) return { ok: false, statSig: '' };
      sigParts.push(`${item.rel}:MISSING`);
    }
  }
  return { ok: true, statSig: sigParts.join(';') };
}

module.exports = { listSelfFingerprintFiles, collectFilesStatTuples, matchesCachedStatTuples };
