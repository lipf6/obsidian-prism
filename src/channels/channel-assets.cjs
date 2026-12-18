'use strict';

const fs = require('fs');
const path = require('path');
const { computeHash } = require('../utils/fs-safe.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');

const DEFAULT_ROOT = path.resolve(__dirname, '..', '..');
const OPTION_KEYS = ['cachePath', 'noDiskCache', 'deferCacheWrite', 'rootDir', 'noCache'];

function unwrapConfigAndOpts(config, opts, keys) {
  if (!opts && config && typeof config === 'object' &&
      OPTION_KEYS.some(k => k in config) && !keys.some(k => k in config)) {
    return { resolvedCfg: null, resolvedOpts: config };
  }
  return { resolvedCfg: config, resolvedOpts: opts };
}

function buildBootConfigSlice(cfg, prefix, extraFields) {
  const out = { ...extraFields };
  for (const [k, v] of Object.entries(cfg)) {
    if (k.startsWith(prefix) && v !== undefined) out[k] = v;
  }
  return out;
}

function minifyFiles(sources) {
  return sources.map(src => minifySingleSource(src, { allowMemberProps: false })).filter(Boolean).join(';\n');
}

// The final file is the required entry point. Preserve missing optional slots
// in the signature so adding or removing a dependency invalidates the cache.
function readCompiledChannelAssets({
  channelName, relFiles, baseRootDir, bundleCache, opts, standalone, limit, compile = minifyFiles,
}) {
  const base = path.resolve(baseRootDir || DEFAULT_ROOT);
  const root = typeof opts?.rootDir === 'string' && opts.rootDir.trim() ? path.resolve(opts.rootDir.trim()) : base;
  const fileEntries = [];
  const stamps = [];
  for (const rel of relFiles) {
    const fullPath = path.join(root, rel);
    const stat = fs.statSync(fullPath, { throwIfNoEntry: false });
    stamps.push(stat ? [stat.mtimeMs, stat.ctimeMs, stat.size].join(':') : '0');
    if (stat) fileEntries.push({ rel, fullPath });
  }
  if (!stamps.length || stamps.at(-1) === '0') return { sig: '', minRuntime: '', codeHash: '' };

  const sig = stamps.join('|');
  const compileFn = () => {
    const minRuntime = compile(fileEntries.map(e => fs.readFileSync(e.fullPath, 'utf8')));
    return { minRuntime, codeHash: minRuntime ? computeHash(minRuntime) : '' };
  };
  if (opts?.noCache === true) return { ...compileFn(), sig };
  if (root === base && typeof bundleCache?.resolveChannelAssetsWithDiskCache === 'function') {
    return bundleCache.resolveChannelAssetsWithDiskCache({ channelName, sig, fileEntries, opts, compileFn });
  }

  const key = channelName + ':' + root;
  const cached = standalone.get(key);
  if (cached?.sig === sig) return cached;
  const record = { ...compileFn(), sig };
  standalone.delete(key);
  if (record.codeHash) standalone.set(key, record);
  if (standalone.size > limit) standalone.delete(standalone.keys().next().value);
  return record;
}

module.exports = { readCompiledChannelAssets, unwrapConfigAndOpts, buildBootConfigSlice, minifyFiles };
