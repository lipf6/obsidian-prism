#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');

// Heavy integration / installer-build / long-timer suites skipped in --fast local dev loop
// and isolated into serial Stage 2 in full `npm test` and CI runs.
export const SLOW_INTEGRATION_TESTS = new Set([
  'auto-update.test.mjs',
  'borealis-transitions.test.mjs',
  'bundle.test.mjs',
  'inline-diff-rpc.test.mjs',
  'install-manifest-atomic.test.mjs',
  'installer.test.mjs',
  'macos-installer.test.mjs',
  'omni-server.test.mjs',
  'prompt-suggester.test.mjs',
  'security-daemon.test.mjs',
  'theme-decoupling-and-interop.test.mjs',
  'theme-pack.test.mjs',
  'uninstall-and-storage.test.mjs',
  'v107-beta2-thought-proxy.test.mjs',
  'v107-beta3-installer-hardening.test.mjs',
  'v107-beta3-update-resilience.test.mjs',
  'v107-wave3-daemon-perf.test.mjs',
  'v108-ls-memory-guard.test.mjs',
  'vendor-coexist.test.mjs',
]);

// Timing- / event-loop- / CPU-jitter-sensitive suites isolated into serial Stage 2
// so parallel compiler or bundler workloads never starve millisecond-level assertions.
export const TIMING_SENSITIVE_TESTS = new Set([
  'host-i18n.test.mjs',
  'model-selector-resilience.test.mjs',
  'motion-icons.test.mjs',
  'r2-coldstart-and-v8-pool.test.mjs',
  'telemetry-compact-refresh.test.mjs',
  'thought-and-settings.test.mjs',
  'v107-bundle-cache.test.mjs',
]);

function collectTests(dir, filterFn = () => true) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.test.mjs') && filterFn(d.name))
    .map((d) => path.relative(ROOT, path.join(dir, d.name)))
    .sort();
}

export function resolveStage1Concurrency({ platform = process.platform, arch = process.arch, cpus } = {}) {
  const count = Number.isFinite(cpus)
    ? cpus
    : (typeof os.availableParallelism === 'function' ? os.availableParallelism() : 4);
  const cap = platform === 'darwin' && arch === 'x64' ? 2 : 4;
  return Math.min(cap, Math.max(2, count));
}

export function buildTestPlan(argv = process.argv.slice(2), envOpts = {}) {
  const args = new Set(argv);
  const allMode = args.has('--all');
  const fastMode = !allMode && args.has('--fast');
  const gatesOnly = !allMode && args.has('--gates');
  const skipGates = !allMode && args.has('--no-gates');

  const gateFiles = skipGates ? [] : collectTests(path.join(ROOT, 'test', 'gates'));
  const rootTestFiles = gatesOnly
    ? []
    : collectTests(path.join(ROOT, 'test'), (name) => !fastMode || !SLOW_INTEGRATION_TESTS.has(name));

  const stage1Root = [];
  const stage2Files = [];
  for (const rel of rootTestFiles) {
    const base = path.basename(rel);
    if (SLOW_INTEGRATION_TESTS.has(base) || TIMING_SENSITIVE_TESTS.has(base)) stage2Files.push(rel);
    else stage1Root.push(rel);
  }

  return {
    allMode,
    fastMode,
    gatesOnly,
    skipGates,
    stage1Concurrency: resolveStage1Concurrency(envOpts),
    stage1Files: [...gateFiles, ...stage1Root],
    stage2Files,
  };
}

function runStage(files, concurrency) {
  if (files.length === 0) return 0;
  const res = spawnSync(process.execPath, ['--max-old-space-size=1536', '--test', `--test-concurrency=${concurrency}`, ...files], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  return res.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const argv = process.argv.slice(2);
  const plan = buildTestPlan(argv);
  if (plan.stage1Files.length === 0 && plan.stage2Files.length === 0) {
    console.error('No test files matched.');
    process.exit(1);
  }
  if (argv.includes('--plan')) {
    console.log(JSON.stringify(plan, null, 2));
    process.exit(0);
  }

  const s1 = runStage(plan.stage1Files, plan.stage1Concurrency);
  if (s1 !== 0) process.exit(s1);

  const s2 = runStage(plan.stage2Files, 1);
  process.exit(s2);
}
