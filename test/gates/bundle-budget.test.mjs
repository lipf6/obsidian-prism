import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..', '..');
const cdp = require(path.join(ROOT, 'cdp.js'));

const CH1_HARD_LIMIT = 450000;
const BRIDGE_HARD_LIMIT = 36864;
const CONFIG_REFRESH_HARD_LIMIT = 6144;
const TARGET_LOCALES = ['auto', 'zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];

function listTrackedFiles() {
  try {
    const tracked = execFileSync('git', ['ls-files'], {
      cwd: ROOT,
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard'], {
      cwd: ROOT,
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return [...new Set([...tracked.split(/\r?\n/), ...untracked.split(/\r?\n/)])]
      .map((s) => s.trim())
      .filter((s) => s && fs.existsSync(path.join(ROOT, s)));
  } catch {
    const out = [];
    const walk = (dir) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === 'dist') continue;
        const abs = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(abs);
        else if (ent.isFile()) out.push(path.relative(ROOT, abs).replace(/\\/g, '/'));
      }
    };
    walk(ROOT);
    return out;
  }
}

test('Law 4: Channel 1 (auto + 11 locales) < 450,000 B, pulse-vial-bridge.js < 36,864 B, incremental configRefresh < 6,144 B', () => {
  const summary = [];
  for (const locale of TARGET_LOCALES) {
    const expr = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: locale });
    const bytes = Buffer.byteLength(expr, 'utf8');
    summary.push(`${locale}=${bytes}B`);
    assert.ok(
      bytes < CH1_HARD_LIMIT,
      `Channel 1 [${locale}] payload ${bytes} B exceeds hard limit ${CH1_HARD_LIMIT} B`
    );
  }

  const bridgeBytes = fs.statSync(path.join(ROOT, 'pulse-vial-bridge.js')).size;
  assert.ok(
    bridgeBytes < BRIDGE_HARD_LIMIT,
    `pulse-vial-bridge.js ${bridgeBytes} B exceeds hard limit ${BRIDGE_HARD_LIMIT} B`
  );

  // Incremental configRefresh without language-slice rebuild must stay lightweight (< 6 KiB)
  const refreshExpr = cdp.buildConfigRefreshExpression({ palette: 'warm' });
  const refreshBytes = Buffer.byteLength(refreshExpr, 'utf8');
  assert.ok(
    refreshBytes < CONFIG_REFRESH_HARD_LIMIT,
    `Incremental configRefresh payload ${refreshBytes} B exceeds hard limit ${CONFIG_REFRESH_HARD_LIMIT} B`
  );

  console.log(
    `[bundle-budget] Ch1: ${summary.join(', ')} | pulse-vial-bridge.js=${bridgeBytes}B | configRefresh=${refreshBytes}B`
  );
});

test('Law 4+: Declarative CHANNEL_REGISTRY multi-channel payloads stay within per-channel budgets', () => {
  assert.ok(Array.isArray(cdp.CHANNEL_REGISTRY) && cdp.CHANNEL_REGISTRY.length >= 17, 'CHANNEL_REGISTRY must cover all 17 delayed/on-demand channels');
  const seenIds = new Set();
  for (const ch of cdp.CHANNEL_REGISTRY) {
    assert.equal(typeof ch.id, 'string');
    assert.ok(ch.id.length > 0 && !seenIds.has(ch.id), `Duplicate or empty channel id: ${ch.id}`);
    seenIds.add(ch.id);
    assert.ok(Array.isArray(ch.configKeys), `Channel ${ch.id} must declare configKeys array`);
    assert.ok(Array.isArray(ch.files) && ch.files.length > 0, `Channel ${ch.id} must declare non-empty files array`);
    assert.ok(Number.isInteger(ch.budgetBytes) && ch.budgetBytes > 0, `Channel ${ch.id} must declare positive integer budgetBytes`);
    assert.equal(typeof ch.shouldEnable, 'function', `Channel ${ch.id} must declare shouldEnable()`);
    assert.equal(typeof ch.build, 'function', `Channel ${ch.id} must declare build()`);
    assert.equal(typeof ch.teardown, 'string');
    assert.ok(ch.teardown.length > 0, `Channel ${ch.id} must declare non-empty teardown expression`);
  }

  const allEnabledCfg = {
    ...cdp.DEFAULT_CONFIG,
    themeId: 'borealis',
    omniModule: 'on',
    sidebarStudio: 'on',
    hostLocalization: 'on',
    thoughtTranslate: 'ai',
    periodicModelPicker: 'on',
    mascot: 'crab',
    homeLayout: 'studio',
    telemetryModule: 'auto',
    effortSliderModule: 'on',
    contextMenu: true,
    sidebarNavFold: true,
    projectPartitions: 'on',
    userBubbleStyle: 'prism',
    permissionIconTone: 'duotone',
    scrollBottomMotion: 'on',
    sidebarRestyle: true,
    sidePanelVerticalTabs: 'on',
    customCss: 'on',
    promptEnhancer: 'on',
    contextGuard: 'on',
    composerDrafts: 'on',
    hostPerf: 'on',
  };
  const report = cdp.getChannelBudgetReport(allEnabledCfg, { noDiskCache: true });
  assert.equal(report.ok, true, `Over-budget channels: ${report.overBudgetChannels.join(', ')}`);
  const classicReport = cdp.getChannelBudgetReport({ ...allEnabledCfg, themeId: 'classic' }, { noDiskCache: true });
  assert.equal(classicReport.ok, true, `Classic over-budget channels: ${classicReport.overBudgetChannels.join(', ')}`);
  const classicById = new Map(classicReport.channels.map((c) => [c.id, c]));
  const borealisUnsupportedMascot = new Set(['mascot', 'mascotBond']);
  const lines = [];
  for (const ch of report.channels) {
    if (borealisUnsupportedMascot.has(ch.id)) {
      assert.equal(ch.enabled, false, `Channel ${ch.id} must be disabled (0 B) under Borealis (supportsMascot: false)`);
      assert.equal(ch.bytes, 0, `Channel ${ch.id} must compile to 0 B under Borealis`);
      const classicCh = classicById.get(ch.id);
      assert.ok(classicCh && classicCh.enabled && classicCh.bytes > 0, `Channel ${ch.id} expected enabled under classic theme`);
      assert.ok(
        classicCh.bytes <= classicCh.budgetBytes,
        `Channel ${ch.id} payload ${classicCh.bytes} B exceeds budgetBytes ${classicCh.budgetBytes} B`
      );
      lines.push(`${ch.id}[classic]=${classicCh.bytes}B/${classicCh.budgetBytes}B`);
      continue;
    }
    if (ch.id === 'themePack' && ch.bytes === 0) {
      const cssText = ':root{--ag-sample-theme:1;}';
      const cssDigest = require('node:crypto').createHash('sha256').update(cssText, 'utf8').digest('hex');
      const sampleExpr = cdp.buildThemePackChannel(
        { ...allEnabledCfg, themeId: 'sample-ext' },
        { externalTheme: { id: 'sample-ext', cssText, manifest: { id: 'sample-ext', kind: 'theme', entry: 'theme.css', integrity: { algorithm: 'sha256', files: { 'theme.css': cssDigest } } } } }
      );
      const sampleBytes = Buffer.byteLength(sampleExpr, 'utf8');
      assert.ok(sampleBytes > 0 && sampleBytes <= ch.budgetBytes, `themePack fallback payload ${sampleBytes} B out of bounds`);
      lines.push(`${ch.id}[ext]=${sampleBytes}B/${ch.budgetBytes}B`);
      continue;
    }
    assert.equal(ch.enabled, true, `Channel ${ch.id} expected enabled under allEnabledCfg`);
    assert.ok(ch.bytes > 0, `Channel ${ch.id} compiled to 0 B unexpectedly`);
    assert.ok(
      ch.bytes <= ch.budgetBytes,
      `Channel ${ch.id} payload ${ch.bytes} B exceeds budgetBytes ${ch.budgetBytes} B`
    );
    lines.push(`${ch.id}=${ch.bytes}B/${ch.budgetBytes}B`);
  }

  // 4 条 Phase 3B 下沉通道与按需附加通道在关闭态必须 0 编译 / 0 注入（0 B）
  const offloadedDisabledCfg = {
    ...cdp.DEFAULT_CONFIG,
    telemetryModule: 'off',
    effortSliderModule: 'off',
    sidebarNavFold: 'off',
    scrollBottomMotion: 'instant',
    sidebarRestyle: false,
    motionLevel: 'off',
    contextMenu: false,
    projectPartitions: 'off',
    userBubbleStyle: 'classic',
    permissionIconTone: 'off',
    sidePanelVerticalTabs: 'off',
    customCss: 'off',
    promptEnhancer: 'off',
    contextGuard: 'off',
    composerDrafts: 'off',
    hostPerf: 'off',
  };
  const offReport = cdp.getChannelBudgetReport(offloadedDisabledCfg, { noDiskCache: true });
  for (const id of ['telemetry', 'effortSlider', 'workbenchEnhancer', 'contextMenu', 'projectPartitions', 'visualAccents', 'sidePanelVtabs', 'customAssets', 'promptEnhancer', 'contextGuard', 'composerDrafts', 'hostPerf']) {
    const ch = cdp.findChannel(id);
    assert.ok(ch, `Offloaded channel ${id} must be registered`);
    assert.equal(ch.shouldEnable(offloadedDisabledCfg), false, `${id} shouldEnable must be false when gated off`);
    assert.equal(ch.build(offloadedDisabledCfg, { noDiskCache: true }), '', `${id} build must return empty string when gated off`);
    const row = offReport.channels.find((c) => c.id === id);
    assert.equal(row.enabled, false);
    assert.equal(row.bytes, 0);
  }
  for (const hostLoc of ['tr', 'vi', 'pt-BR']) {
    const locI18nCfg = { ...allEnabledCfg, language: hostLoc, hostLocalization: 'on' };
    for (const id of ['hostI18n', 'swarmI18n']) {
      const ch = cdp.findChannel(id);
      assert.ok(ch, `Channel ${id} must be registered`);
      assert.equal(ch.shouldEnable(locI18nCfg), true, `${id} shouldEnable must be true for ${hostLoc}`);
      const expr = ch.build(locI18nCfg, { noDiskCache: true });
      const bytes = Buffer.byteLength(expr, 'utf8');
      assert.ok(bytes > 0 && bytes <= ch.budgetBytes, `Channel ${id}[${hostLoc}] payload ${bytes} B exceeds budgetBytes ${ch.budgetBytes} B`);
      lines.push(`${id}[${hostLoc}]=${bytes}B/${ch.budgetBytes}B`);
    }
  }

  console.log(`[bundle-budget] Channels (${report.channels.length}): ${lines.join(', ')}`);
});

test('Law 10: Tracked core text files enforce strict 0 UTF-8 BOM and 0 CRLF line endings', () => {
  const tracked = listTrackedFiles();
  const coreTextRe = /\.(?:mjs|cjs|js|css|json|md|yml|yaml|cff|manifest|cs|swift|html|svg|txt)$/i;
  const bomViolations = [];
  const crlfViolations = [];

  for (const rel of tracked) {
    if (!coreTextRe.test(rel)) continue;
    const buf = fs.readFileSync(path.join(ROOT, rel));
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      bomViolations.push(rel);
    }
    if (buf.includes(0x0d)) {
      crlfViolations.push(rel);
    }
  }

  assert.deepEqual(bomViolations, [], `UTF-8 BOM detected in tracked text file(s): ${bomViolations.join(', ')}`);
  assert.deepEqual(crlfViolations, [], `CRLF line endings detected in tracked text file(s): ${crlfViolations.join(', ')}`);
});
