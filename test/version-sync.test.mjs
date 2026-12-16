import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bumpVersion, checkChangelogHygiene, checkVersionSync } from '../scripts/bump-version.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

test('checkChangelogHygiene enforces English-before-Chinese bilingual summaries and bullet presence for expectedVersion only', () => {
  const validMd = [
    '# Changelog',
    '',
    '## [1.0.9-beta.9] - 2026-12-07',
    '',
    '### English Summary',
    '- Fixed layout drift.',
    '',
    '---',
    '',
    '### 中文更新摘要',
    '- 修复布局错位。',
    '',
    '## [0.9.0] - 2025-01-01',
    '- Legacy entry without bilingual subheadings.',
    '',
  ].join('\n');
  assert.deepEqual(checkChangelogHygiene(validMd, '1.0.9-beta.9'), []);

  const validAltZhHeading = validMd.replace('### 中文更新摘要', '### 中文更新日志');
  assert.deepEqual(checkChangelogHygiene(validAltZhHeading, '1.0.9-beta.9'), []);

  const missingChinese = [
    '## [1.0.9-beta.9] - 2026-12-07',
    '### English Summary',
    '- Fixed layout drift.',
    '',
  ].join('\n');
  const missingIssues = checkChangelogHygiene(missingChinese, '1.0.9-beta.9');
  assert.ok(missingIssues.some((msg) => msg.includes('中文更新摘要')), `Expected missing Chinese summary error, got: ${missingIssues}`);

  const chineseFirst = [
    '## [1.0.9-beta.9] - 2026-12-07',
    '### 中文更新日志',
    '- 修复布局错位。',
    '',
    '### English Summary',
    '- Fixed layout drift.',
    '',
  ].join('\n');
  const orderIssues = checkChangelogHygiene(chineseFirst, '1.0.9-beta.9');
  assert.ok(orderIssues.some((msg) => msg.includes('must precede')), `Expected enIdx < zhIdx error, got: ${orderIssues}`);

  const emptyBullets = [
    '## [1.0.9-beta.9] - 2026-12-07',
    '### English Summary',
    'No bullet here.',
    '',
    '### 中文更新摘要',
    '- 修复布局错位。',
    '',
  ].join('\n');
  const bulletIssues = checkChangelogHygiene(emptyBullets, '1.0.9-beta.9');
  assert.ok(bulletIssues.some((msg) => msg.includes('at least 1 "- " item')), `Expected missing bullet error, got: ${bulletIssues}`);
});

test('repo CHANGELOG.md and version SSOT pass checkVersionSync and run-tests.mjs recognizes --all', () => {
  const res = checkVersionSync(ROOT);
  assert.equal(res.ok, true, `checkVersionSync failed: ${res.errors.join('; ')}`);
  assert.equal(res.checked.length, 37);

  const runnerSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'run-tests.mjs'), 'utf8');
  assert.ok(runnerSrc.includes("'--all'"), 'scripts/run-tests.mjs must explicitly recognize --all');
});

test('bumpVersion decouples tools/wgc-scene-bridge/* frozen 1.1.0 engine version from plugin version bumps', () => {
  const dry = bumpVersion('1.1.0-beta.2', { rootDir: ROOT, dryRun: true });
  assert.equal(dry.updated.includes('tools/wgc-scene-bridge/app.manifest'), false);
  assert.equal(dry.updated.includes('tools/wgc-scene-bridge/ObsidianPrismWgcBridge.csproj'), false);

  const appManifest = fs.readFileSync(path.join(ROOT, 'tools', 'wgc-scene-bridge', 'app.manifest'), 'utf8');
  const csproj = fs.readFileSync(path.join(ROOT, 'tools', 'wgc-scene-bridge', 'ObsidianPrismWgcBridge.csproj'), 'utf8');
  assert.match(appManifest, /version="1\.1\.0\.0"/);
  assert.match(csproj, /<Version>1\.1\.0<\/Version>/);
  assert.match(csproj, /<FileVersion>1\.1\.0\.0<\/FileVersion>/);
  assert.match(csproj, /<AssemblyVersion>1\.1\.0\.0<\/AssemblyVersion>/);
});

test('Issue #444: run-tests.mjs separates heavy & timing-sensitive tests into serial Stage 2 and caps macos x64 at concurrency 2', async () => {
  const { buildTestPlan, resolveStage1Concurrency, SLOW_INTEGRATION_TESTS, TIMING_SENSITIVE_TESTS } = await import('../scripts/run-tests.mjs');

  assert.equal(resolveStage1Concurrency({ platform: 'darwin', arch: 'x64', cpus: 8 }), 2);
  assert.equal(resolveStage1Concurrency({ platform: 'linux', arch: 'x64', cpus: 8 }), 4);
  assert.equal(resolveStage1Concurrency({ platform: 'win32', arch: 'x64', cpus: 4 }), 4);

  const ciPlan = buildTestPlan(['--no-gates'], { platform: 'linux', arch: 'x64', cpus: 4 });
  assert.equal(ciPlan.stage1Files.some((f) => f.includes('gates')), false);
  for (const name of [...SLOW_INTEGRATION_TESTS, ...TIMING_SENSITIVE_TESTS]) {
    assert.equal(
      ciPlan.stage1Files.some((f) => path.basename(f) === name),
      false,
      `${name} must not run in parallel Stage 1`
    );
    assert.equal(
      ciPlan.stage2Files.some((f) => path.basename(f) === name),
      true,
      `${name} must run in serial Stage 2`
    );
  }

  const fastPlan = buildTestPlan(['--fast'], { platform: 'win32', arch: 'x64', cpus: 4 });
  for (const name of SLOW_INTEGRATION_TESTS) {
    assert.equal(fastPlan.stage2Files.some((f) => path.basename(f) === name), false, `--fast must skip ${name}`);
  }
  for (const name of TIMING_SENSITIVE_TESTS) {
    assert.equal(fastPlan.stage2Files.some((f) => path.basename(f) === name), true, `--fast must isolate ${name} in Stage 2`);
  }

  const gatesPlan = buildTestPlan(['--gates']);
  assert.equal(gatesPlan.stage2Files.length, 0);
  assert.ok(gatesPlan.stage1Files.length >= 3);
});
