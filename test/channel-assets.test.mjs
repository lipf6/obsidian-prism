import test from 'node:test';
import { ChannelOrchestrator } from '../src/daemon/channel-orchestrator.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { readCompiledChannelAssets, unwrapConfigAndOpts, buildBootConfigSlice } = require('../src/channels/channel-assets.cjs');
const { createBundleCache } = require('../src/compiler/bundle-cache.cjs');
const { version: PLUGIN_VERSION } = require('../package.json');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-channel-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const standalone = new Map();
  const args = {
    channelName: 'composerDrafts', baseRootDir: root, standalone, limit: 2,
    relFiles: ['optional.js', 'main.js'],
  };
  const read = (extra = {}) => readCompiledChannelAssets({ ...args, ...extra });
  return { root, standalone, read };
}

test('Required entry, optional dependencies and distinct roots invalidate independently', t => {
  const { root, standalone, read } = fixture(t);
  const optional = path.join(root, 'optional.js');
  fs.writeFileSync(optional, 'globalThis.optional = true;');
  assert.equal(read().minRuntime, '');
  assert.equal(read({ relFiles: [] }).codeHash, '');
  assert.equal(standalone.size, 0);
  fs.writeFileSync(path.join(root, 'main.js'), 'globalThis.main = true;');
  const initial = read();
  assert.equal(read(), initial);
  fs.unlinkSync(optional);
  assert.notEqual(read().codeHash, initial.codeHash);
  fs.writeFileSync(optional, 'globalThis.optional = true;');
  assert.equal(read().minRuntime, initial.minRuntime);
  const shouldNotRun = { resolveChannelAssetsWithDiskCache: () => assert.fail('alternate roots must stay isolated') };
  for (let i = 0; i < 3; i++) {
    const dir = path.join(root, String(i));
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'main.js'), 'globalThis.fixture = ' + i + ';');
    const item = read({ bundleCache: shouldNotRun, opts: {rootDir: dir} });
    assert.notEqual(item.codeHash, initial.codeHash);
    assert.ok(standalone.size <= 2);
  }
  assert.equal(standalone.size, 2);
  assert.equal(read().minRuntime, initial.minRuntime);
});

test('Explicit noCache bypasses both shared and standalone caches without changing a warm entry', t => {
  const { root, read } = fixture(t);
  fs.writeFileSync(path.join(root, 'main.js'), 'globalThis.counter = 0;');
  let calls = 0;
  const compile = () => 'compiled-' + ++calls;
  const warm = read({ compile });
  const opts = { noCache: true };
  const bundleCache = { resolveChannelAssetsWithDiskCache: () => assert.fail('cache was not bypassed') };
  assert.equal(read({ compile, opts, bundleCache }).minRuntime, 'compiled-2');
  assert.equal(read({ compile, opts }).minRuntime, 'compiled-3');
  assert.equal(read({ compile }), warm);
  assert.deepEqual(unwrapConfigAndOpts(opts, null, ['composerDrafts']), { resolvedCfg: null, resolvedOpts: opts });
  const config = { composerDrafts: 'off', noCache: true, unrelated: 'skip' };
  assert.equal(unwrapConfigAndOpts(config, null, ['composerDrafts']).resolvedCfg, config);
  assert.deepEqual(buildBootConfigSlice(config, 'composerDrafts', {lang: 'en'}), { composerDrafts: 'off', lang: 'en' });
});

test('Shared JS record survives a fresh cache instance in single and sharded disk modes', t => {
  const { root, read } = fixture(t);
  fs.writeFileSync(path.join(root, 'main.js'), 'globalThis.test = 1;');
  const makeCache = () => createBundleCache({ pluginVersion: PLUGIN_VERSION });
  for (const sharded of [true, false]) {
    const opts = { cachePath: path.join(root, sharded ? 'shards' : 'cache.json'), sharded };
    const first = read({ opts, bundleCache: makeCache() });
    const restored = read({
      opts, bundleCache: makeCache(), compile: () => assert.fail('expected a disk hit'),
    });
    assert.equal(restored.minRuntime, first.minRuntime);
    assert.equal(restored.codeHash, first.codeHash);
  }
});

test('A failed deferred shard is retried on the next build without recompiling or rewriting its sibling', t => {
  const { root, read } = fixture(t);
  fs.writeFileSync(path.join(root, 'main.js'), 'globalThis.example = 1;');
  const cachePath = path.join(root, 'shards');
  const opts = { cachePath, sharded: true, deferCacheWrite: true };
  const makeCache = () => createBundleCache({ pluginVersion: PLUGIN_VERSION });
  const cache = makeCache();
  const blocked = path.join(cachePath, 'ch-composerDrafts.json');
  fs.mkdirSync(blocked, { recursive: true });
  const names = ['composerDrafts', 'contextMenu'];
  const first = names.map(channelName => read({ channelName, opts, bundleCache: cache }).minRuntime);
  assert.equal(cache.flushPendingBundleCache(), true);
  assert.equal(cache.getBundleCacheStats().diskWriteFailures, 1);
  assert.equal(cache.getBundleCacheStats().diskWrites, 1);
  assert.ok(fs.statSync(path.join(cachePath, 'ch-contextMenu.json')).isFile());

  fs.rmdirSync(blocked);
  const compile = () => assert.fail('expected to reuse the compiled channel');
  const build = bundleCache => names.map(channelName => read({ channelName, opts, bundleCache, compile }).minRuntime);
  assert.deepEqual(build(cache), first);
  assert.equal(cache.flushPendingBundleCache(), true, 'the missing shard must be written after recovery');
  assert.equal(cache.getBundleCacheStats().diskWrites, 2);
  assert.equal(cache.getBundleCacheStats().diskWriteFailures, 1);
  const fresh = makeCache();
  assert.deepEqual(build(fresh), first);
  assert.equal(fresh.getBundleCacheStats().channelDiskHits, 2);
});

test('Daemon closes the file-stat snapshot after a failed build and before flushing', () => {
  const events = [];
  const cdp = {
    beginStatEpoch: () => events.push('start'),
    endStatEpoch: () => events.push('end'),
    flushPendingBundleCache: () => events.push('flush'),
    buildInjectExpression: () => { throw new Error('fixture failure'); },
  };
  const orch = {
    _rootDir: '.', _deps: {}, readCdpFileSig: () => '', getCdp: () => cdp,
    resolveBundleCachePath: () => 'fixture', setChannelExpr() {},
    swarmManager: { resetCompiledCache() {} },
  };
  const rebuild = () => ChannelOrchestrator.prototype.rebuildBundle.call(orch, { ch1Only: true });
  assert.throws(rebuild, /fixture failure/);
  cdp.buildInjectExpression = () => 'ok';
  assert.equal(rebuild(), 'ok');
  assert.deepEqual(events, ['start', 'end', 'start', 'end', 'flush']);
});
