import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const cacheValidate = require(path.join(ROOT, 'src', 'compiler', 'cache-validate.cjs'));
const { createBundleCache } = require(path.join(ROOT, 'src', 'compiler', 'bundle-cache.cjs'));
const { createCh1Compiler } = require(path.join(ROOT, 'src', 'compiler', 'ch1-bundle.cjs'));
const { createCh1Templates } = require(path.join(ROOT, 'src', 'compiler', 'ch1-templates.cjs'));
const { createBundleCacheIo } = require(path.join(ROOT, 'src', 'compiler', 'bundle-cache-io.cjs'));
const { DEFAULT_CONFIG } = require(path.join(ROOT, 'src', 'config', 'schema.cjs'));
const cdp = require(path.join(ROOT, 'cdp.js'));
const { PLUGIN_VERSION } = cdp;

test('OPT-04: isShardedCachePath detects custom sharded directories and mascotBondCore shard slot resolves cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-shard-custom-'));
  const customSub = path.join(tmpDir, 'my-custom-cache-dir');
  fs.mkdirSync(customSub, { recursive: true });
  try {
    assert.equal(cacheValidate.isShardedCachePath(customSub), false);
    assert.equal(cacheValidate.isShardedCachePath(customSub, { sharded: true }), true);
    fs.writeFileSync(path.join(customSub, 'ch1.json'), '{}', 'utf8');
    assert.equal(cacheValidate.isShardedCachePath(customSub), true);
    assert.equal(cacheValidate.isShardedCachePath(customSub, { sharded: false }), false);
    assert.equal(cacheValidate.isShardedCachePath(path.join(tmpDir, 'nonexistent.json')), false);
    assert.equal(cacheValidate.resolveChannelShardFilename('mascotBondCore'), 'ch-mascotBond-core.json');
    assert.equal(cacheValidate.resolveChannelCacheFormat('mascotBondCore'), 'minRuntime');
    assert.equal(cacheValidate.resolveChannelStatsKey('mascotBondCore'), 'mascotBond');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('OPT-04: noDiskCache compile followed by cachePath reuses curMem without recompiling, and warm curMem skips disk statSync', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-mem-reuse-'));
  const cacheDir = path.join(tmpDir, 'custom-shards');
  fs.mkdirSync(cacheDir, { recursive: true });
  try {
    const stats = {
      cssMinifyRuns: 0,
      mangledUnitRuns: 0,
      compileUnifiedRuns: 0,
      diskHits: 0,
      diskBaseHits: 0,
      diskMisses: 0,
      diskWrites: 0,
      diskWriteFailures: 0,
      channelDiskHits: 0,
      channelFastStatHits: 0,
      channelDiskMisses: 0,
      channelCompileRuns: 0,
      channelHitsByName: {},
    };
    const templates = createCh1Templates({
      rootDir: ROOT,
      pluginVersion: PLUGIN_VERSION,
      readConfig: () => ({ ...DEFAULT_CONFIG }),
      resolveCurrentBundleCodeHash: () => 'test',
      detectSystemUiLocale: () => 'en',
    });
    const compiler = createCh1Compiler({
      rootDir: ROOT,
      stats,
      getInjectWrapperTemplate: templates.getInjectWrapperTemplate,
    });
    const cache = createBundleCache({
      rootDir: ROOT,
      pluginVersion: PLUGIN_VERSION,
      compiler,
      templates,
      stats,
      readConfig: () => ({ ...DEFAULT_CONFIG }),
    });

    const { computeHash, sha256Text } = require(path.join(ROOT, 'src', 'utils', 'fs-safe.cjs'));
    let compileCalls = 0;
    const fileEntries = [{ rel: 'context-menu-btw.js', fullPath: path.join(ROOT, 'context-menu-btw.js') }];
    const expectedCode = '(()=>{})()';
    const expectedHash = computeHash(expectedCode);
    const compileFn = () => {
      compileCalls += 1;
      return { minRuntime: expectedCode, codeHash: expectedHash };
    };
    const toCacheEntry = (a, sourceHash) => ({
      sourceHash,
      codeHash: a.codeHash,
      minRuntime: a.minRuntime,
      payloadSha256: sha256Text(`${a.codeHash}\0${a.minRuntime}`),
      updatedAt: Date.now(),
    });
    const fromCacheEntry = (e) => ({ minRuntime: e.minRuntime, codeHash: e.codeHash });

    // 1) noDiskCache compile
    const r1 = cache.resolveChannelAssetsWithDiskCache({
      channelName: 'contextMenu',
      sig: 'sig-1',
      fileEntries,
      opts: { noDiskCache: true },
      compileFn,
      toCacheEntry,
      fromCacheEntry,
    });
    assert.equal(compileCalls, 1);
    assert.equal(r1.codeHash, expectedHash);

    // 2) Follow-up with cachePath must persist curMem without running compileFn a second time
    const r2 = cache.resolveChannelAssetsWithDiskCache({
      channelName: 'contextMenu',
      sig: 'sig-1',
      fileEntries,
      opts: { cachePath: cacheDir, sharded: true },
      compileFn,
      toCacheEntry,
      fromCacheEntry,
    });
    assert.equal(compileCalls, 1, 'Must NOT recompile when curMem already matches sig');
    assert.equal(stats.diskWriteFailures, 0);
    assert.equal(fs.existsSync(path.join(cacheDir, 'ch-contextMenu.json')), true);
    assert.equal(r2.codeHash, expectedHash);

    // 3) Warm re-entry with same cachePath must return curMem with 0 disk I/O
    const origStatSync = fs.statSync;
    let statCount = 0;
    fs.statSync = (...args) => {
      statCount += 1;
      return origStatSync(...args);
    };
    try {
      const r3 = cache.resolveChannelAssetsWithDiskCache({
        channelName: 'contextMenu',
        sig: 'sig-1',
        fileEntries,
        opts: { cachePath: cacheDir },
        compileFn,
        toCacheEntry,
        fromCacheEntry,
      });
      assert.equal(r3.codeHash, expectedHash);
      assert.equal(statCount, 0, 'Warm curMem + cachedPaths hit must perform 0 statSync calls');
    } finally {
      fs.statSync = origStatSync;
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('OPT-05: bundle-cache-io memoizes shared compiler and channel file stats across multi-channel fast-stat checks', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-stat-memo-'));
  const cacheDir = path.join(tmpDir, '.bundle-cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  try {
    const enabledCfg = {
      ...cdp.DEFAULT_CONFIG,
      omniModule: 'on',
      sidebarStudio: 'on',
      thoughtTranslate: 'ai',
      periodicModelPicker: 'standard',
      mascot: 'crab',
      homeLayout: 'studio',
      telemetryModule: 'auto',
      effortSliderModule: 'on',
      contextMenu: true,
      projectPartitions: 'on',
      sidePanelVerticalTabs: 'on',
      customCss: 'on',
      promptEnhancer: 'on',
      contextGuard: 'on',
    };
    // Warm up sharded cache on disk first
    cdp.resetBundleCacheStats();
    cdp.getChannelBudgetReport(enabledCfg, { cachePath: cacheDir });
    cdp.flushPendingBundleCache(cacheDir);

    // Cold io instance simulating daemon restart reading all 16+ shards
    const templates = createCh1Templates({
      rootDir: ROOT,
      pluginVersion: PLUGIN_VERSION,
      readConfig: () => enabledCfg,
      resolveCurrentBundleCodeHash: () => 'test',
      detectSystemUiLocale: () => 'en',
    });
    const io = createBundleCacheIo({ rootDir: ROOT, pluginVersion: PLUGIN_VERSION, templates });
    const channels = cdp.CHANNEL_REGISTRY.filter((ch) => ch.shouldEnable(enabledCfg));

    const origStatSync = fs.statSync;
    let statCalls = 0, hits = 0, sharedReads = 0;
    fs.statSync = (...args) => {
      statCalls += 1;
      if (args[0] === path.join(ROOT, 'cdp.js')) sharedReads++;
      return origStatSync(...args);
    };
    try {
      io.beginStatEpoch();
      try {
        for (const ch of channels) {
          const fileEntries = ch.files.map((rel) => ({ rel, fullPath: path.join(ROOT, ...rel.split('/')) }));
          const lookup = io.tryReadChannelCacheHitSync(cacheDir, ch.id, () => '', { fileEntries, opts: { sharded: true } });
          if (lookup.hit && lookup.usedFastStat) hits++;
        }
      } finally {
        io.endStatEpoch();
      }
    } finally {
      fs.statSync = origStatSync;
    }

    assert.ok(hits > 1, 'must verify real disk hits, not just count failed lookups');
    assert.equal(sharedReads, 1, 'a shard miss must not evict the shared source snapshot');
    assert.ok(statCalls < 150, `Expected < 150 statSync calls across ${channels.length} channels, got ${statCalls}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
