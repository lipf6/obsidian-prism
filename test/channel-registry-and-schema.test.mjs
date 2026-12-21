// Phase 2A 契约测试：CONFIG_SCHEMA 单一真相源、CHANNEL_REGISTRY 微内核、cdp.js Facade 兼容与三端打包完整性
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { PURGE_DATA_FILES as MANIFEST_PURGE_DATA_FILES } from '../src/platform/install-manifest.cjs';
import { collectNativePluginEntries, createInstallManifestPayload } from '../scripts/build-common.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));

const LEGACY_CDP_EXPORTS = [
  'STYLE_ID', 'LEGACY_STYLE_ID', 'PLUGIN_VERSION',
  'SETTING_BINDING', 'LEGACY_SETTING_BINDING', 'OMNI_BINDING', 'SIDEBAR_BINDING',
  'INLINE_DIFF_BINDING', 'WALLPAPER_BINDING', 'SUGGESTER_BINDING',
  'PORT_FILE', 'PID_FILE', 'CONFIG_FILE', 'DEFAULT_CONFIG', 'VALIDATORS',
  'validateConfigEntry', 'reconcileConfigAliases',
  'isEligibleTarget', 'isSwarmSidecarUrl', 'redactSensitiveUrl',
  'readPidFromLockFile', 'parseWindowsTasklistCsv', 'inspectProcessSync',
  'matchesExpectedDaemonSignature', 'isExpectedDaemonProcess',
  'CDP_OPT_IN_SWITCH', 'LNK_MAX_FILE_BYTES', 'APP_STORAGE_MAX_BYTES',
  'assertSafeRegularFileSync', 'parseWindowsLnkBuffer', 'updateWindowsLnkArguments',
  'readWindowsLnkFileSync', 'writeWindowsLnkArgumentsSync',
  'getDefaultWindowsShortcutDirs', 'collectWindowsLnkFilesSync',
  'runWindowsShortcutAdapter', 'runWindowsShortcutAdapterAsync',
  'resolveWindowsDetachedNodeRuntime', 'probeLoopbackCdpVersionAsync',
  'probeLoopbackCdpVersionSync', 'buildWindowsHostCandidatesFromTasklist',
  'getAntigravityAppStoragePath', 'suspendAntigravityRunInBackground',
  'restoreAntigravityRunInBackground', 'requestLoopbackCdpBrowserClose',
  'isWindowsAntigravityHostAliveSync', 'runWindowsDetachedRelaunchTask',
  'IS_LINUX', 'LINUX_DESKTOP_SHADOW_MARKER', 'LINUX_GOMEMLIMIT_LINE_RE',
  'hasRemoteDebuggingPortSwitch', 'appendCdpFlagToArguments', 'stripCdpFlagFromArguments',
  'isAntigravityShortcutTarget', 'isAntigravityLinuxTarget', 'isMainAntigravityProcessSignature',
  'tokenizeDesktopExec', 'extractDesktopExecTarget', 'patchDesktopExecLine',
  'stripDesktopExecLine', 'readDesktopShadowMarker', 'isManagedPrismDesktopContent',
  'patchDesktopEntryContent', 'stripDesktopEntryContent', 'getDefaultLinuxDesktopDirs',
  'ensureLinuxDesktopShortcutsCdpFlag', 'restoreLinuxDesktopShortcutsCdpFlag',
  'readLinuxGoMemLimitFromEnvD', 'ensureAntigravityShortcutsCdpFlag',
  'ensureAntigravityShortcutsCdpFlagAsync', 'restoreAntigravityShortcutsCdpFlag',
  'extractPosixCommandExecutable', 'parseAppImageFromProcEnviron', 'parsePosixPsHostCandidates',
  'detectRunningAntigravityHostSync', 'detectRunningAntigravityHost',
  'getRelaunchPromptStatePaths', 'hasRelaunchBeenPromptedForHost', 'recordRelaunchPromptState',
  'promptUserForHostRelaunch', 'executeHostRelaunchSequence',
  'normalizeMacAppBundlePath', 'MAC_DETACHED_RELAUNCH_SH', 'LINUX_DETACHED_RELAUNCH_SH',
  'spawnDetachedHostRelaunchHelper',
  'RUNTIME_PARTS', 'SYNC_ROOT_FILES', 'REMOVE_EXPRESSION',
  'readConfig', 'writeConfig', 'invalidateConfigCache', 'readCss', 'readPort',
  'listPages', 'listSwarmTargets', 'getBrowserWsUrl', 'CdpSession',
  'minifyCss', 'minifyGlsl', 'minifyJs', 'stripJsFunctionsByName', 'prepareRuntimePart',
  'computeHash', 'buildConfigRefreshExpression', 'buildInjectExpression',
  'BUNDLE_CACHE_SCHEMA_VERSION', 'BUNDLE_CACHE_FILENAME', 'BUNDLE_CACHE_MAX_ENTRIES',
  'computeBundleSourceHash', 'computeBundleConfigHash',
  'getBundleCacheStats', 'resetBundleCacheStats', 'flushPendingBundleCache',
  'buildOmniClientExpression', 'buildSidebarStudioExpression',
  'shouldEnableHostI18n', 'readWindowsPreferredUiLanguage', 'detectSystemUiLocale',
  'resolveSystemLangNode', '_setWindowsUiLocaleReaderForTest',
  'buildHostI18nExpression', 'buildRelaunchDialogCopy', 'HOST_I18N_REMOVE_EXPRESSION',
  'shouldEnableSwarmI18n', 'buildSwarmI18nExpression', 'SWARM_I18N_REMOVE_EXPRESSION',
  'ISOLATED_HOST_I18N_PAUSE_EXPRESSION', 'ISOLATED_HOST_I18N_RESUME_EXPRESSION',
  'shouldEnableThought', 'buildThoughtExpression', 'THOUGHT_REMOVE_EXPRESSION',
  'buildInlineDiffInjectExpression', 'INLINE_DIFF_REMOVE_EXPRESSION',
  'buildWallpaperExpression', 'WALLPAPER_REMOVE_EXPRESSION',
  'PERIODIC_PICKER_MODULE_FILES', 'shouldEnablePeriodicPicker',
  'buildPeriodicPickerExpression', 'PERIODIC_PICKER_REMOVE_EXPRESSION',
  'DEFERRED_ROOT_MODULES',
  'buildSettingsChannelExpression', 'SETTINGS_REMOVE_EXPRESSION',
  'shouldEnableMascot', 'buildMascotChannelExpression', 'MASCOT_REMOVE_EXPRESSION',
  'buildSuggesterExpression', 'SUGGESTER_REMOVE_EXPRESSION',
  'shouldEnableHomeStudio', 'buildHomeStudioChannelExpression', 'HOME_STUDIO_REMOVE_EXPRESSION',
  'isSafeV2SidebarClientSource',
];

function listAllSrcCjsFiles(rootDir) {
  const out = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(abs);
      else if (ent.isFile() && ent.name.endsWith('.cjs')) {
        out.push(path.relative(rootDir, abs).replace(/\\/g, '/'));
      }
    }
  };
  walk(path.join(rootDir, 'src'));
  return out.sort();
}

test('CONFIG_SCHEMA is the single source of truth for DEFAULT_CONFIG, VALIDATORS, and aliases', () => {
  const schema = cdp.CONFIG_SCHEMA;
  assert.ok(schema && typeof schema === 'object' && !Array.isArray(schema));
  const exampleCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.example.json'), 'utf8'));

  // config.example.json keys must match DEFAULT_CONFIG & CONFIG_SCHEMA non-optional keys (46 keys) 1:1
  const requiredSchemaKeys = Object.entries(schema)
    .filter(([, def]) => !def.optional)
    .map(([k]) => k)
    .sort();
  const validatorSchemaKeys = Object.entries(schema)
    .filter(([, def]) => !def.optional && def.inValidators !== false)
    .map(([k]) => k)
    .sort();
  assert.deepEqual(
    Object.keys(cdp.DEFAULT_CONFIG).sort(),
    Object.keys(exampleCfg).sort(),
    'DEFAULT_CONFIG derived from CONFIG_SCHEMA must match config.example.json keys 1:1'
  );
  assert.deepEqual(
    requiredSchemaKeys,
    Object.keys(exampleCfg).sort(),
    'CONFIG_SCHEMA non-optional keys must match config.example.json keys 1:1'
  );
  assert.deepEqual(
    Object.keys(cdp.VALIDATORS).sort(),
    validatorSchemaKeys,
    'VALIDATORS derived from CONFIG_SCHEMA must match all inValidators !== false keys'
  );
  for (const key of requiredSchemaKeys) {
    assert.equal(exampleCfg[key], schema[key].default, `config.example.json.${key} must match CONFIG_SCHEMA.${key}.default`);
  }

  // Every required entry in CONFIG_SCHEMA appears in DEFAULT_CONFIG with matching default
  for (const [key, def] of Object.entries(schema)) {
    if (!def.optional) {
      assert.equal(cdp.DEFAULT_CONFIG[key], def.default, `DEFAULT_CONFIG.${key} must match CONFIG_SCHEMA.${key}.default`);
    } else {
      assert.equal(Object.prototype.hasOwnProperty.call(cdp.DEFAULT_CONFIG, key), false);
    }
    if (def.type === 'enum' && def.inValidators !== false) {
      assert.deepEqual(cdp.VALIDATORS[key], def.values);
    }
  }

  // validateConfigEntry checks enum, number range, boolean, and unknown keys
  assert.equal(cdp.validateConfigEntry('palette', 'warm'), true);
  assert.equal(cdp.validateConfigEntry('palette', 'invalid-palette'), false);
  assert.equal(cdp.validateConfigEntry('pollIntervalMs', 2500), true);
  assert.equal(cdp.validateConfigEntry('pollIntervalMs', 50), false);
  assert.equal(cdp.validateConfigEntry('pollIntervalMs', 99999), false);
  assert.equal(cdp.validateConfigEntry('autoPromptCdpRelaunch', true), true);
  assert.equal(cdp.validateConfigEntry('autoPromptCdpRelaunch', 'yes'), false);
  assert.equal(cdp.validateConfigEntry('unknownConfigKey', 'x'), false);
  assert.equal(cdp.validateConfigEntry('themeId', 'classic'), true);
  assert.equal(cdp.validateConfigEntry('themeId', 'dlc-cyber-01'), true);
  assert.equal(cdp.validateConfigEntry('themeId', '-bad'), false);
  assert.equal(cdp.validateConfigEntry('themeId', 'BadUpper'), false);
  assert.equal(cdp.validateConfigEntry('themeId', 'a'.repeat(65)), false);
  assert.equal(cdp.validateConfigEntry('borealisHomePreset', 'terracotta'), true);
  assert.equal(cdp.validateConfigEntry('borealisHomePreset', 'unknown'), false);
  assert.equal(cdp.validateConfigEntry('showDownloadableContent', true), true);
  assert.equal(cdp.validateConfigEntry('hiddenDockTabs', ''), true);
  assert.equal(cdp.validateConfigEntry('hiddenDockTabs', 'ai,wallpaper'), true);
  assert.equal(cdp.validateConfigEntry('hiddenDockTabs', 'wallpaper,appearance'), false);
  assert.equal(cdp.validateConfigEntry('hiddenDockTabs', 'wallpaper,'), false);
  assert.equal(cdp.validateConfigEntry('prismDockPinned', false), true);
  assert.equal(cdp.validateConfigEntry('inlineDiff', 'on'), true);
  assert.equal(cdp.validateConfigEntry('inlineDiff', 'off'), true);
  assert.equal(cdp.validateConfigEntry('inlineDiff', 'context-only'), false);
  assert.equal(cdp.validateConfigEntry('strictInputFocus', 'on'), true);
  assert.equal(cdp.validateConfigEntry('strictInputFocus', 'off'), true);
  assert.equal(cdp.validateConfigEntry('strictInputFocus', 'auto'), false);
  assert.equal(cdp.validateConfigEntry('batterySaver', 'off'), true);
  assert.equal(cdp.validateConfigEntry('batterySaver', 'on'), true);
  assert.equal(cdp.validateConfigEntry('batterySaver', 'auto'), false);

  // reconcileConfigAliases handles legacy aliases cleanly
  const reconciled = cdp.reconcileConfigAliases({
    palette: 'claude',
    lang: 'yue',
    mascot: 'dual',
    homeMode: 'classic',
    convRipple: true,
    sidebar: 'off',
    showDownloadableContent: 'off',
    prismDockPinned: 'on',
    hiddenDockTabs: 'ai,wallpaper,ai',
  });
  assert.equal(reconciled.palette, 'warm');
  assert.equal(reconciled.language, 'zh-CN');
  assert.equal(reconciled.lang, 'zh-CN');
  assert.equal(reconciled.mascot, 'crab');
  assert.equal(reconciled.homeLayout, 'classic');
  assert.equal(reconciled.homeMode, 'classic');
  assert.equal(reconciled.convRipple, 'medium');
  assert.equal(reconciled.sidebarRestyle, false);
  assert.equal(reconciled.sidebar, 'off');
  assert.equal(reconciled.showDownloadableContent, false);
  assert.equal(reconciled.prismDockPinned, true);
  assert.equal(reconciled.hiddenDockTabs, 'wallpaper,ai');

  const strFalse = cdp.reconcileConfigAliases({ homeRipple: 'false', sidebarRestyle: 'FALSE', sidebar: 'FALSE', inlineDiff: false, strictInputFocus: false });
  assert.equal(strFalse.homeRipple, false);
  assert.equal(strFalse.sidebarRestyle, false);
  assert.equal(strFalse.sidebar, 'off');
  assert.equal(strFalse.inlineDiff, 'off');
  assert.equal(strFalse.strictInputFocus, 'off');

  const wbSpec = cdp.CHANNEL_REGISTRY.find((c) => c.id === 'workbenchEnhancer');
  assert.ok(wbSpec);
  assert.equal(wbSpec.defaultShouldEnable({ sidebarRestyle: false, sidebarNavFold: false, scrollBottomMotion: 'off', motionLevel: 'minimal' }), false);
  assert.equal(wbSpec.cfgSig({ sidebarRestyle: false, sidebarNavFold: false, scrollBottomMotion: 'off', motionLevel: 'minimal' }), 'off');
});

test('CHANNEL_REGISTRY contract covers all 16 delayed/on-demand channels with valid metadata and gating', () => {
  const expectedIds = [
    'omni',
    'sidebar',
    'hostI18n',
    'swarmI18n',
    'thought',
    'inlineDiff',
    'wallpaper',
    'periodicPicker',
    'settings',
    'mascot',
    'mascotBond',
    'suggester',
    'homeStudio',
    'telemetry',
    'effortSlider',
    'workbenchEnhancer',
    'contextMenu',
    'projectPartitions',
    'sidePanelVtabs',
    'customAssets',
    'prismDock',
    'visualAccents',
    'promptEnhancer',
    'contextGuard',
    'composerDrafts',
    'hostPerf',
    'codexFlow',
    'sideStage',
    'nativeSkin',
    'themePack',
    'projectGit',
  ];

  const descriptors = cdp.getChannelDescriptors();
  assert.deepEqual(descriptors.map((d) => d.id), expectedIds);

  // Verify unified Phase 4B SSOT derivations: CHANNEL_CACHE_NAMES, order monotonic, probe expression synthesis
  assert.deepEqual(
    [...cdp.CHANNEL_CACHE_NAMES],
    cdp.CHANNEL_REGISTRY.map((c) => c.cacheKey),
    'CHANNEL_CACHE_NAMES must be strictly derived from CHANNEL_REGISTRY'
  );
  const probeExpr = cdp.buildPageHealthProbeExpression();
  assert.doesNotThrow(() => new vm.Script(probeExpr), 'buildPageHealthProbeExpression() must compile cleanly');

  let prevOrder = 0;
  for (const id of expectedIds) {
    const ch = cdp.findChannel(id);
    assert.ok(ch, `findChannel('${id}') must resolve`);
    assert.equal(ch.id, id);
    assert.equal(ch.cacheKey, id);
    assert.ok(Number.isFinite(ch.channelNumber) && ch.channelNumber >= 2);
    assert.ok(Number.isInteger(ch.order) && ch.order > prevOrder, `Channel ${id} order must be strictly ascending`);
    prevOrder = ch.order;
    assert.ok(['core', 'i18n', 'addon', 'studio', 'runtime'].includes(ch.tier), `Channel ${id} has valid tier`);
    assert.ok(['main-page-persistent', 'on-demand-rpc', 'oopif-swarm'].includes(ch.injectMode), `Channel ${id} has valid injectMode`);
    assert.ok(typeof ch.mountGlobal === 'string' && ch.mountGlobal.startsWith('__ag'), `Channel ${id} has valid mountGlobal`);
    assert.ok(ch.fields && typeof ch.fields === 'object', `Channel ${id} exposes structured fields metadata`);
    assert.ok(Number.isInteger(ch.budgetBytes) && ch.budgetBytes > 0);
    if (ch.probeKey) {
      assert.ok(probeExpr.includes(`${ch.probeKey}:`), `Probe expression must include ${ch.probeKey}`);
    }
    if (ch.probeHashKey) {
      assert.ok(probeExpr.includes(`${ch.probeHashKey}:`), `Probe expression must include ${ch.probeHashKey}`);
    }
    for (const key of ch.configKeys) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(cdp.CONFIG_SCHEMA, key),
        `Channel ${id} configKey '${key}' must exist in CONFIG_SCHEMA`
      );
    }
    for (const rel of ch.files) {
      assert.equal(
        fs.existsSync(path.join(ROOT, rel)),
        true,
        `Channel ${id} declared file missing on disk: ${rel}`
      );
    }
    assert.doesNotThrow(
      () => new vm.Script(ch.teardown),
      `Channel ${id} teardown expression must be syntactically valid JS`
    );
  }
  assert.equal(cdp.findChannel('non-existent'), null);

  // Gated channels must disable cleanly and build to empty string
  const gatedOffCfg = {
    ...cdp.DEFAULT_CONFIG,
    omniModule: 'off',
    sidebarStudio: 'off',
    hostLocalization: 'off',
    thoughtTranslate: 'off',
    inlineDiff: 'off',
    periodicModelPicker: 'off',
    mascot: 'off',
    homeLayout: 'native',
    telemetryModule: 'off',
    effortSliderModule: 'off',
    sidebarNavFold: 'off',
    scrollBottomMotion: 'instant',
    sidebarRestyle: false,
    motionLevel: 'off',
    contextMenu: false,
    sidePanelVerticalTabs: 'off',
    customCss: 'off',
    promptEnhancer: 'off',
    contextGuard: 'off',
    composerDrafts: 'off',
    hostPerf: 'off',
    codexFlow: 'off',
    sideStage: 'off',
    nativeSkin: 'off',
  };
  assert.equal(cdp.findChannel('omni').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('sidebar').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('swarmI18n').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('swarmI18n').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('projectPartitions').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('projectPartitions').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('visualAccents').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('visualAccents').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('thought').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('thought').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('inlineDiff').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('inlineDiff').build(gatedOffCfg), '');
  assert.ok(cdp.findChannel('inlineDiff').configKeys.includes('inlineDiff'), 'inlineDiff channel must declare inlineDiff configKey');
  assert.equal(cdp.findChannel('periodicPicker').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('periodicPicker').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('mascot').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('mascot').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('mascotBond').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('mascotBond').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('homeStudio').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('homeStudio').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('telemetry').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('telemetry').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('effortSlider').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('effortSlider').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('workbenchEnhancer').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('workbenchEnhancer').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('contextMenu').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('contextMenu').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('sidePanelVtabs').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('sidePanelVtabs').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('customAssets').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('customAssets').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('promptEnhancer').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('promptEnhancer').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('contextGuard').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('contextGuard').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('composerDrafts').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('composerDrafts').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('hostPerf').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('hostPerf').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('codexFlow').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('codexFlow').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('sideStage').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('sideStage').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('nativeSkin').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('nativeSkin').build(gatedOffCfg), '');
  assert.equal(cdp.findChannel('themePack').shouldEnable(gatedOffCfg), false);
  assert.equal(cdp.findChannel('themePack').build(gatedOffCfg), '');

  const offReport = cdp.getChannelBudgetReport(gatedOffCfg, { noDiskCache: true });
  assert.equal(offReport.ok, true);
  for (const id of ['omni', 'sidebar', 'swarmI18n', 'thought', 'inlineDiff', 'periodicPicker', 'mascot', 'mascotBond', 'homeStudio', 'telemetry', 'effortSlider', 'workbenchEnhancer', 'contextMenu', 'projectPartitions', 'sidePanelVtabs', 'customAssets', 'visualAccents', 'promptEnhancer', 'contextGuard', 'composerDrafts', 'hostPerf', 'codexFlow', 'sideStage', 'nativeSkin', 'themePack']) {
    const row = offReport.channels.find((c) => c.id === id);
    assert.equal(row.enabled, false);
    assert.equal(row.bytes, 0);
  }

  const newOnCfg = {
    ...cdp.DEFAULT_CONFIG,
    mascot: 'crab',
    sidePanelVerticalTabs: 'on',
    customCss: 'on',
    promptEnhancer: 'on',
    contextGuard: 'on',
    composerDrafts: 'on',
    hostPerf: 'on',
    codexFlow: 'on',
    sideStage: 'on',
    nativeSkin: 'on',
    themeId: 'borealis',
  };
  const newOnReport = cdp.getChannelBudgetReport(newOnCfg, { noDiskCache: true });
  for (const id of ['sidePanelVtabs', 'customAssets', 'promptEnhancer', 'contextGuard', 'composerDrafts', 'hostPerf', 'codexFlow', 'sideStage', 'nativeSkin', 'themePack']) {
    const row = newOnReport.channels.find((c) => c.id === id);
    assert.equal(row.enabled, true, `${id} should be enabled`);
    let bytes = row.bytes;
    if (id === 'themePack' && bytes === 0) {
      const cssText = ':root{--ag-sample-theme:1;}';
      const cssDigest = require('node:crypto').createHash('sha256').update(cssText, 'utf8').digest('hex');
      bytes = Buffer.byteLength(cdp.buildThemePackChannel(
        { ...newOnCfg, themeId: 'sample-ext' },
        { noDiskCache: true, externalTheme: { id: 'sample-ext', cssText, manifest: { id: 'sample-ext', kind: 'theme', entry: 'theme.css', integrity: { algorithm: 'sha256', files: { 'theme.css': cssDigest } } } } }
      ), 'utf8');
    }
    assert.ok(bytes > 0 && bytes <= row.budgetBytes, `${id} bytes ${bytes} must fit budget ${row.budgetBytes}`);
  }
  for (const id of ['mascot', 'mascotBond']) {
    const borRow = newOnReport.channels.find((c) => c.id === id);
    assert.equal(borRow.enabled, false, `${id} must be disabled under borealis (supportsMascot: false)`);
    assert.equal(borRow.bytes, 0, `${id} must compile to 0 B under borealis`);
  }
  const classicMascotReport = cdp.getChannelBudgetReport({ ...newOnCfg, themeId: 'classic' }, { noDiskCache: true });
  for (const id of ['mascot', 'mascotBond']) {
    const row = classicMascotReport.channels.find((c) => c.id === id);
    assert.equal(row.enabled, true, `${id} should be enabled under classic theme`);
    assert.ok(row.bytes > 0 && row.bytes <= row.budgetBytes, `${id} bytes ${row.bytes} must fit budget ${row.budgetBytes}`);
  }
});

test('PURGE_DATA_FILES aligns 100% with src/platform/install-manifest.cjs and cdp.js Facade preserves all 151 legacy exports', () => {
  assert.deepEqual([...cdp.PURGE_DATA_FILES], [...MANIFEST_PURGE_DATA_FILES]);

  const missing = LEGACY_CDP_EXPORTS.filter((k) => !Object.prototype.hasOwnProperty.call(cdp, k));
  const undefs = LEGACY_CDP_EXPORTS.filter((k) => cdp[k] === undefined);
  assert.deepEqual(missing, [], `Missing legacy cdp.js exports: ${missing.join(', ')}`);
  assert.deepEqual(undefs, [], `Undefined legacy cdp.js exports: ${undefs.join(', ')}`);
  assert.equal(LEGACY_CDP_EXPORTS.length, 151);

  // Re-requiring cdp.js yields an isolated stateful instance
  const cdpPath = require.resolve(path.join(ROOT, 'cdp.js'));
  delete require.cache[cdpPath];
  const freshCdp = require(cdpPath);
  assert.notEqual(freshCdp, cdp);
  assert.equal(freshCdp.PLUGIN_VERSION, cdp.PLUGIN_VERSION);
  assert.equal(freshCdp.CHANNEL_REGISTRY.length, cdp.CHANNEL_REGISTRY.length);
});

test('Packaging collectNativePluginEntries & install-manifest.json include 100% of src/**/*.cjs modules', () => {
  const srcCjsFiles = listAllSrcCjsFiles(ROOT);
  assert.ok(srcCjsFiles.length >= 30, `Expected >= 30 src/**/*.cjs modules, got ${srcCjsFiles.length}`);

  const nativeEntries = collectNativePluginEntries();
  const entryNames = new Set(nativeEntries.map((e) => e.name));
  assert.ok(entryNames.has('native-plugin/cdp.js'), 'native-plugin/cdp.js must be packaged');
  for (const rel of srcCjsFiles) {
    assert.ok(
      entryNames.has(`native-plugin/${rel}`),
      `Packaged native-plugin missing src module: native-plugin/${rel}`
    );
  }

  const { manifest } = createInstallManifestPayload({ pluginEntries: nativeEntries });
  const manifestPaths = new Set(manifest.files.map((e) => e.path));
  assert.ok(manifestPaths.has('cdp.js'));
  for (const rel of srcCjsFiles) {
    assert.ok(manifestPaths.has(rel), `install-manifest.json missing src module: ${rel}`);
  }
});

test('Bundle source hash and channel cache automatically invalidate on 1-byte edits in src/compiler/ or src/channels/', () => {
  const tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-prism-src-hash-')));
  const isoCdpPath = path.join(tmpDir, 'cdp.js');
  const cachePath = path.join(tmpDir, '.bundle-cache.json');

  try {
    fs.copyFileSync(path.join(ROOT, 'cdp.js'), isoCdpPath);
    fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(tmpDir, 'package.json'));
    fs.copyFileSync(path.join(ROOT, 'config.example.json'), path.join(tmpDir, 'config.example.json'));
    fs.copyFileSync(path.join(ROOT, 'style.css'), path.join(tmpDir, 'style.css'));
    fs.cpSync(path.join(ROOT, 'src'), path.join(tmpDir, 'src'), { recursive: true });
    for (const part of cdp.RUNTIME_PARTS) {
      const dst = path.join(tmpDir, part);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(ROOT, part), dst);
    }
    for (const omniRel of [
      path.join('vendor', 'omni-viewer', 'omni-url-path.js'),
      path.join('vendor', 'omni-viewer', 'omni-aux-overlay.js'),
      path.join('vendor', 'omni-viewer', 'omni-client.js'),
    ]) {
      const dst = path.join(tmpDir, omniRel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(ROOT, omniRel), dst);
    }

    const loadIso = () => {
      for (const k of Object.keys(require.cache)) {
        if (k.startsWith(tmpDir)) delete require.cache[k];
      }
      return require(isoCdpPath);
    };

    const iso1 = loadIso();
    const h1 = iso1.computeBundleSourceHash();
    iso1.buildOmniClientExpression(null, null, { cachePath });
    const cacheBefore = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    const omniHashBefore = cacheBefore.channels.omni.sourceHash;

    // 1-byte comment edit in src/compiler/ch1-bundle.cjs invalidates Ch1 source hash
    const compilerFile = path.join(tmpDir, 'src', 'compiler', 'ch1-bundle.cjs');
    fs.appendFileSync(compilerFile, '\n// 1-byte-bust\n', 'utf8');
    const iso2 = loadIso();
    const h2 = iso2.computeBundleSourceHash();
    assert.notEqual(h2, h1, 'Editing src/compiler/ch1-bundle.cjs must invalidate computeBundleSourceHash()');

    // 1-byte comment edit in src/channels/builders-core.cjs invalidates channel disk cache sourceHash
    const channelFile = path.join(tmpDir, 'src', 'channels', 'builders-core.cjs');
    fs.appendFileSync(channelFile, '\n// 1-byte-channel-bust\n', 'utf8');
    const iso3 = loadIso();
    iso3.buildOmniClientExpression(null, null, { cachePath });
    const stats3 = iso3.getBundleCacheStats();
    assert.equal(stats3.channelDiskHits, 0, 'Channel cache must miss after src/channels edit');
    assert.equal(stats3.channelCompileRuns, 1, 'Channel must recompile after src/channels edit');
    const cacheAfter = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    assert.notEqual(cacheAfter.channels.omni.sourceHash, omniHashBefore);
  } finally {
    for (const k of Object.keys(require.cache)) {
      if (k.startsWith(tmpDir)) delete require.cache[k];
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 4D: schema.cjs, settings-panel bridge, cdp.js zombie pruning, install-plugin decouples patch-asar, and teardown cleans all audited globals safely', () => {
  const settingsPanel = require(path.join(ROOT, 'settings-panel.js'));
  const processProbe = require(path.join(ROOT, 'src', 'platform', 'process-probe.cjs'));

  // 1) schema.cjs language & mascot enums/defaults + settings-panel.js bridge anchors
  assert.ok(cdp.CONFIG_SCHEMA.language.values.includes('tr'));
  assert.equal(cdp.CONFIG_SCHEMA.language.default, 'auto');
  assert.equal(cdp.DEFAULT_CONFIG.language, 'auto');
  assert.ok(cdp.CONFIG_SCHEMA.mascot.values.includes('minis'), 'mascot enum must include minis');
  assert.equal(cdp.CONFIG_SCHEMA.mascot.default, 'crab');
  assert.equal(settingsPanel.SETTINGS_SEC_ID, 'ag-cs-settings-sec');
  const exp = settingsPanel.buildSanitizedConfigExport({ language: 'zh-CN', apiKey: 'secret-123' }, null, cdp.PLUGIN_VERSION);
  assert.equal(exp.schema, 'obsidian-prism-config-v1');
  assert.equal(exp.version, cdp.PLUGIN_VERSION);
  assert.equal(exp.settings.language, 'zh-CN');
  assert.equal(Object.prototype.hasOwnProperty.call(exp.settings, 'apiKey'), false);

  // 2) PRISM_STORAGE_KEYS + dynamic prefix sweep
  for (const k of [
    'ag-prism:homeSessionScope.v1',
    'ag_prism_pp_muted',
    'ag.prism.effortMemory.v1',
    'ag.codexEffortSlider.settings.v1',
  ]) {
    assert.ok(settingsPanel.PRISM_STORAGE_KEYS.includes(k), `PRISM_STORAGE_KEYS missing ${k}`);
  }
  const map = new Map([
    ['ag-prism:homeSessionScope.v1', 'local'],
    ['ag_prism_pp_muted', '1'],
    ['ag.prism.effortMemory.v1', '{}'],
    ['ag.codexEffortSlider.settings.v1', '{}'],
    ['ag-prism:trajRollup.v1:ws1', '{}'],
    ['ag-prism:trajRollup.v1:ws2', '{}'],
    ['ag-pulse-enabled', '1'],
  ]);
  const mockStore = {
    get length() { return map.size; },
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => map.delete(k),
  };
  settingsPanel.clearPrismLocalStorage(mockStore);
  assert.equal(map.has('ag-prism:homeSessionScope.v1'), false);
  assert.equal(map.has('ag_prism_pp_muted'), false);
  assert.equal(map.has('ag.prism.effortMemory.v1'), false);
  assert.equal(map.has('ag.codexEffortSlider.settings.v1'), false);
  assert.equal(map.has('ag-prism:trajRollup.v1:ws1'), false);
  assert.equal(map.has('ag-prism:trajRollup.v1:ws2'), false);
  assert.equal(map.has('ag-pulse-enabled'), true, 'External Pulse key must remain untouched');

  // 3) cdp.js removes 8 zero-caller zombie exports while preserving CHANNEL_REGISTRY teardowns
  for (const zombie of [
    'setChannelMemCache',
    'TELEMETRY_REMOVE_EXPRESSION',
    'EFFORT_SLIDER_REMOVE_EXPRESSION',
    'WORKBENCH_ENHANCER_REMOVE_EXPRESSION',
    'CONTEXT_MENU_REMOVE_EXPRESSION',
    'getChannelTeardownExpression',
    'getChannelsByTier',
    'getChannelsByInjectMode',
  ]) {
    assert.equal(Object.prototype.hasOwnProperty.call(cdp, zombie), false, `cdp.js must no longer export zombie symbol ${zombie}`);
  }
  for (const chId of ['telemetry', 'effortSlider', 'workbenchEnhancer', 'contextMenu']) {
    assert.ok(cdp.findChannel(chId)?.teardown?.length > 0, `CHANNEL_REGISTRY.${chId}.teardown must remain intact`);
  }

  // 4) tools/install-plugin.cjs decouples from tools/patch-asar.cjs via src/platform/process-probe.cjs
  assert.equal(typeof processProbe.spawnBreakawayNodeProcess, 'function');
  assert.equal(typeof processProbe.isPidAlive, 'function');
  assert.equal(processProbe.isPidAlive(process.pid), true);
  assert.equal(processProbe.isPidAlive(-1), false);
  const installPluginSrc = fs.readFileSync(path.join(ROOT, 'tools', 'install-plugin.cjs'), 'utf8');
  assert.equal(installPluginSrc.includes('patch-asar.cjs'), false, 'tools/install-plugin.cjs must not require patch-asar.cjs');
  assert.ok(installPluginSrc.includes('src/platform/process-probe.cjs'));

  // 5) REMOVE_EXPRESSION cleans all 16 audited globals + data-ag-prism-lang, preserves host data-theme, and drops 5 zombie deletes
  for (const zombieDel of ['__agCsCrabAssets', '__agCsEffortCore', '__agCsMascotCore', '__agCsPerfAssets', '__opChromaGatesSession']) {
    assert.equal(cdp.REMOVE_EXPRESSION.includes(zombieDel), false, `REMOVE_EXPRESSION must drop obsolete zombie delete ${zombieDel}`);
  }
  const rootAttrs = new Map([
    ['data-ag-prism-lang', 'zh-CN'],
    ['data-theme', 'dark'],
  ]);
  const remDoc = {
    documentElement: {
      getAttribute: (k) => rootAttrs.get(k) ?? null,
      removeAttribute: (k) => rootAttrs.delete(k),
      style: { removeProperty() {} },
    },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  let bridgeDisposed = false;
  const auditedGlobals = [
    '__agPrismSidebarHostOps',
    '__agPrismSidebarLastSendError',
    '__agPrismSidebarLastStartStage',
    '__agPrismSidebarLastStartFallback',
    '__agPrismSidebarLastSendFallback',
    '__agPulseExternalBridge',
    '__agPrismMetricsBridge',
    '__agPrismSvgUtil',
    '__agPrismRipple',
    '__agRippleForce2D',
    '__agPeriodicMockHost',
    '__agPrismOmniBootCfg',
    '__agPrismOmniDisableAutoBoot',
    '__agPrismResolveInlineDiff',
  ];
  const remWin = {
    document: remDoc,
    __agPulseRuntimeBridge: { dispose() { bridgeDisposed = true; } },
    __agPulseRuntimeOwner: 'antigravity-pulse',
  };
  for (const k of auditedGlobals) {
    remWin[k] = 'active';
  }
  remWin.window = remWin;
  remWin.globalThis = remWin;
  vm.runInNewContext(cdp.REMOVE_EXPRESSION, remWin);
  assert.equal(bridgeDisposed, false, 'REMOVE_EXPRESSION must NEVER dispose external __agPulseRuntimeBridge');
  assert.ok(remWin.__agPulseRuntimeBridge, 'REMOVE_EXPRESSION must preserve external __agPulseRuntimeBridge');
  assert.equal(remWin.__agPulseRuntimeOwner, 'antigravity-pulse', 'REMOVE_EXPRESSION must preserve external __agPulseRuntimeOwner');
  for (const k of auditedGlobals) {
    assert.equal(remWin[k], undefined, `REMOVE_EXPRESSION must clean ${k}`);
  }
  assert.equal(rootAttrs.has('data-ag-prism-lang'), false, 'REMOVE_EXPRESSION must remove data-ag-prism-lang');
  assert.equal(rootAttrs.get('data-theme'), 'dark', 'REMOVE_EXPRESSION must NEVER delete host documentElement[data-theme]');
});

test('Native CdpClient.cs & CdpClient.swift align 100% bidirectionally with all 93 keys in src/config/schema.cjs', () => {
  const schema = cdp.CONFIG_SCHEMA;
  const allSchemaKeys = Object.keys(schema).sort();
  assert.equal(allSchemaKeys.length, 93, 'CONFIG_SCHEMA expected 93 keys');

  const canonicalLangs = [...schema.language.values];
  const autoOnOff = ['auto', 'on', 'off'];
  const onOff = ['on', 'off'];
  const expandSpec = (spec) => (spec === 'L' ? canonicalLangs : spec === 'A' ? autoOnOff : spec === 'O' ? onOff : spec.split(','));

  const parseStringArray = (src, re, label) => {
    const m = src.match(re);
    assert.ok(m, `Missing ${label}`);
    return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  };

  const verifyNativeSchema = (label, src, patterns) => {
    // 1) All 61 schema keys must be explicitly present in native source
    for (const k of allSchemaKeys) {
      assert.ok(src.includes(`"${k}"`), `${label} missing explicit schema key "${k}"`);
    }

    // 2) Extract declarative enum/bool/string/integer definitions and derive defaults + validators
    const enumBlock = src.match(patterns.enumBlock);
    assert.ok(enumBlock, `${label} missing declarative enum schema table`);
    const enumRows = [...enumBlock[1].matchAll(patterns.enumRow)];
    assert.ok(enumRows.length >= 40, `${label} expected >= 40 enum schema entries, got ${enumRows.length}`);

    const defaults = {};
    const validators = {};
    for (const row of enumRows) {
      const [, k, defVal, spec] = row;
      assert.equal(Object.prototype.hasOwnProperty.call(defaults, k), false, `${label} duplicate enum key ${k}`);
      defaults[k] = defVal;
      validators[k] = expandSpec(spec);
    }
    for (const k of parseStringArray(src, patterns.boolTrue, `${label} boolTrue`)) {
      defaults[k] = true;
      validators[k] = 'boolean';
    }
    for (const k of parseStringArray(src, patterns.boolFalse, `${label} boolFalse`)) {
      defaults[k] = false;
      validators[k] = 'boolean';
    }
    for (const k of parseStringArray(src, patterns.strKeys, `${label} strKeys`)) {
      defaults[k] = k === 'themeId' ? 'classic' : '';
      validators[k] = 'string';
    }
    assert.match(src, patterns.themeIdDefault, `${label} must set default themeId = "classic"`);
    assert.match(src, patterns.pollDefault, `${label} must set default pollIntervalMs = 2500`);
    assert.match(src, patterns.configVersionDefault, `${label} must set default configVersion = 1`);
    defaults.pollIntervalMs = 2500;
    defaults.configVersion = 1;

    // Bidirectional 1:1 parity for all non-optional keys & defaults and validators
    assert.deepEqual(Object.keys(defaults).sort(), Object.keys(cdp.DEFAULT_CONFIG).sort(), `${label} default keys must match DEFAULT_CONFIG 1:1`);
    assert.deepEqual(defaults, cdp.DEFAULT_CONFIG, `${label} default values must match DEFAULT_CONFIG 100%`);
    assert.deepEqual(Object.keys(validators).sort(), Object.keys(cdp.VALIDATORS).sort(), `${label} validator keys must match VALIDATORS 1:1`);
    assert.deepEqual(validators, cdp.VALIDATORS, `${label} validator rules must match VALIDATORS 100%`);

    // Controlled non-validator keys (pollIntervalMs 500..60000 + 2 optional strictBoolean keys + themeId/hiddenDockTabs custom validators)
    for (const token of patterns.controlledTokens) {
      assert.ok(src.includes(token), `${label} missing controlled schema contract token: ${token}`);
    }

    // Coercion / legacyMap / mascot / yue migration rules parity
    const strictOn = parseStringArray(src, patterns.strictOn, `${label} strictOn`).sort();
    const notOff = parseStringArray(src, patterns.notOff, `${label} notOff`).sort();
    const boolToOnOff = parseStringArray(src, patterns.boolToOnOff, `${label} boolToOnOff`).sort();
    const expectedStrictOn = Object.entries(schema).filter(([, s]) => s.stringBoolMode === 'strictOn').map(([k]) => k).sort();
    const expectedNotOff = Object.entries(schema).filter(([, s]) => s.stringBoolMode === 'notOff').map(([k]) => k).sort();
    const expectedBoolToOnOff = Object.entries(schema).filter(([, s]) => s.coerceBoolToOnOff).map(([k]) => k).sort();
    assert.deepEqual(strictOn, expectedStrictOn, `${label} strictOn boolean keys must match schema.cjs 100%`);
    assert.deepEqual(notOff, expectedNotOff, `${label} notOff boolean keys must match schema.cjs 100%`);
    assert.deepEqual(boolToOnOff, expectedBoolToOnOff, `${label} coerceBoolToOnOff keys must match schema.cjs 100%`);
  };

  const cdpCs = fs.readFileSync(path.join(ROOT, 'installer', 'common', 'CdpClient.cs'), 'utf8');
  verifyNativeSchema('CdpClient.cs', cdpCs, {
    enumBlock: /EnumSchemaSpecs\s*=\s*new\s+string\[,\]\s*\{([\s\S]*?)\n\s*\};/,
    enumRow: /\{\s*"([^"]+)",\s*"([^"]*)",\s*"([^"]+)"\s*\}/g,
    boolTrue: /BoolSchemaDefaultTrueKeys\s*=\s*new\s+string\[\]\s*\{([^}]+)\}/,
    boolFalse: /BoolSchemaDefaultFalseKeys\s*=\s*new\s+string\[\]\s*\{([^}]+)\}/,
    strKeys: /StringSchemaKeys\s*=\s*new\s+string\[\]\s*\{([^}]+)\}/,
    themeIdDefault: /d\["themeId"\]\s*=\s*"classic";/,
    pollDefault: /d\["pollIntervalMs"\]\s*=\s*2500L;/,
    configVersionDefault: /d\["configVersion"\]\s*=\s*1L;/,
    strictOn: /StrictOnBoolKeys\s*=\s*new\s+string\[\]\s*\{([^}]+)\}/,
    notOff: /NotOffBoolKeys\s*=\s*new\s+string\[\]\s*\{([^}]+)\}/,
    boolToOnOff: /BoolToOnOffKeys\s*=\s*new\s+string\[\]\s*\{([^}]+)\}/,
    controlledTokens: [
      'iv >= 500L && iv <= 60000L',
      'key == "autoPromptCdpRelaunch" || key == "autoRelaunchOnBareLaunch"',
      'NormalizeMascotConfigValue',
      'SanitizeCustomFont',
      'IsValidThemeId',
      'NormalizeHiddenDockTabs',
      'TryNormalizeFeaturesValue',
      '"features"',
      '"dockWidthPx"',
      '380',
      '560',
      'd["themeId"] = "classic";',
      '"cantonese"',
      '"eco"',
    ],
  });

  const cdpSwift = fs.readFileSync(path.join(ROOT, 'installer', 'macos', 'Common', 'CdpClient.swift'), 'utf8');
  verifyNativeSchema('CdpClient.swift', cdpSwift, {
    enumBlock: /enumSchemaSpecs:\s*\[\(String,\s*String,\s*String\)\]\s*=\s*\[([\s\S]*?)\n\s*\]/,
    enumRow: /\(\s*"([^"]+)",\s*"([^"]*)",\s*"([^"]+)"\s*\)/g,
    boolTrue: /boolSchemaDefaultTrueKeys\s*=\s*\[([^\]]+)\]/,
    boolFalse: /boolSchemaDefaultFalseKeys\s*=\s*\[([^\]]+)\]/,
    strKeys: /stringSchemaKeys\s*=\s*\[([^\]]+)\]/,
    themeIdDefault: /d\["themeId"\]\s*=\s*\.string\("classic"\)/,
    pollDefault: /d\["pollIntervalMs"\]\s*=\s*\.int\(2500\)/,
    configVersionDefault: /d\["configVersion"\]\s*=\s*\.int\(1\)/,
    strictOn: /strictOnBoolKeys\s*=\s*\[([^\]]+)\]/,
    notOff: /notOffBoolKeys\s*=\s*\[([^\]]+)\]/,
    boolToOnOff: /for k in \[([^\]]+)\] \{\s*\n\s*if let v = out\[k\], case \.bool/,
    controlledTokens: [
      'iv >= 500 && iv <= 60000',
      'key == "autoPromptCdpRelaunch" || key == "autoRelaunchOnBareLaunch"',
      'normalizeMascotConfigValue',
      'sanitizeCustomFont',
      'isValidThemeId',
      'normalizeHiddenDockTabs',
      'validateFeaturesConfig',
      '"features"',
      '"dockWidthPx"',
      '380',
      '560',
      'd["themeId"] = .string("classic")',
      '"cantonese"',
      '"eco"',
    ],
  });

  // Strict boolean enforcement in ReadConfig / readConfig (reject string values for optional strictBoolean keys)
  assert.match(
    cdpCs,
    /if\s*\(\s*kv\.Key\s*==\s*"autoPromptCdpRelaunch"\s*\|\|\s*kv\.Key\s*==\s*"autoRelaunchOnBareLaunch"\s*\)\s*\{\s*if\s*\(\s*kv\.Value\s+is\s+bool\s*\)\s*cfg\[kv\.Key\]\s*=\s*kv\.Value;/,
    'CdpClient.cs ReadConfig must enforce strict boolean (reject string) for autoPromptCdpRelaunch/autoRelaunchOnBareLaunch'
  );
  assert.match(
    cdpSwift,
    /if\s+k\s*==\s*"autoPromptCdpRelaunch"\s*\|\|\s*k\s*==\s*"autoRelaunchOnBareLaunch"\s*\{\s*if\s+v\.boolValue\s*!=\s*nil\s*\{\s*cfg\[k\]\s*=\s*v\s*\}/,
    'CdpClient.swift readConfig must enforce strict boolean (reject string) for autoPromptCdpRelaunch/autoRelaunchOnBareLaunch'
  );

  // CdpClient.swift updateConfigBatch must reuse atomicWriteJsonObject (symlink + O_NOFOLLOW + 0o600 protection)
  const swiftBatchMatch = cdpSwift.match(/static\s+func\s+updateConfigBatch\([\s\S]*?\n    \}/);
  assert.ok(swiftBatchMatch, 'CdpClient.swift must define updateConfigBatch');
  assert.ok(
    swiftBatchMatch[0].includes('try atomicWriteJsonObject(next, toFile: cfgPath)'),
    'CdpClient.swift updateConfigBatch must delegate writes to atomicWriteJsonObject'
  );
  assert.equal(
    swiftBatchMatch[0].includes('.tmp'),
    false,
    'CdpClient.swift updateConfigBatch must not construct predictable .tmp paths'
  );
});

test('CONFIG_SCHEMA exclusion metadata stays 100% consistent and Ch9 + Prism Dock replace legacy settings-panel schema', () => {
  const cfgSchema = cdp.CONFIG_SCHEMA;

  const INTERNAL_ALIASES = new Set(['lang', 'homeMode', 'ripple', 'composer', 'promptStyle', 'sidebar']);
  const DAEMON_ONLY_KEYS = new Set(['pollIntervalMs', 'configVersion', 'autoPromptCdpRelaunch', 'autoRelaunchOnBareLaunch', 'compatSeeded']);
  const RUNTIME_TOGGLE_KEYS = new Set(['themeOverride', 'themeId', 'showDownloadableContent', 'hiddenDockTabs', 'prismDockPinned']);
  const DOCK_ONLY_KEYS = new Set([
    'userBubbleStyle', 'permissionIconTone', 'uiFontSize',
    'sidePanelVerticalTabs', 'customCss', 'uiFont', 'uiFontCustom',
    'terminalFont', 'terminalFontCustom', 'promptEnhancer', 'contextGuard',
    'compactThreshold', 'telemetryMetrics', 'telemetryPassiveQuotaOnly', 'telemetrySpeedCard', 'telemetryCardOrder', 'telemetryVialMode', 'storageGuard', 'hostPerf', 'composerDrafts', 'inlineDiff', 'strictInputFocus', 'batterySaver', 'codexFlow', 'sideStage', 'sideStageMiniPod', 'nativeSkin', 'borealisHomePreset', 'themeAutoUpdate',
  ]);

  // Verify visualAccents channel tracks themeOverride for hot theme switching
  const vaSpec = cdp.findChannel('visualAccents');
  assert.ok(vaSpec && vaSpec.configKeys.includes('themeOverride'), 'visualAccents.configKeys must include themeOverride');

  // Verify settings (Ch9) is tightened to settings-panel.js lightweight bridge
  const ch9Spec = cdp.findChannel('settings');
  assert.deepEqual(ch9Spec.files, ['settings-panel.js']);
  assert.ok(ch9Spec.budgetBytes <= 8 * 1024, `Ch9 budgetBytes must be tightened <= 8192, got ${ch9Spec.budgetBytes}`);

  // Verify exclusion sets match schema.cjs metadata exactly
  const actualAliases = Object.entries(cfgSchema).filter(([, s]) => Boolean(s.aliasOf)).map(([k]) => k).sort();
  const actualDaemonOnly = Object.entries(cfgSchema).filter(([, s]) => s.inValidators === false).map(([k]) => k).sort();
  const actualDockOnly = Object.entries(cfgSchema).filter(([, s]) => Boolean(s.dockOnly)).map(([k]) => k).sort();
  assert.deepEqual(actualAliases, [...INTERNAL_ALIASES].sort(), 'Internal alias exclusion list must match schema.cjs aliasOf keys');
  assert.deepEqual(actualDaemonOnly, [...DAEMON_ONLY_KEYS].sort(), 'Daemon-only exclusion list must match schema.cjs inValidators:false keys');
  assert.deepEqual(actualDockOnly, [...DOCK_ONLY_KEYS].sort(), 'Dock-only exclusion list must match schema.cjs dockOnly:true keys');

  const expectedUserFacingKeys = Object.keys(cfgSchema)
    .filter((k) => !INTERNAL_ALIASES.has(k) && !DAEMON_ONLY_KEYS.has(k) && !RUNTIME_TOGGLE_KEYS.has(k) && !DOCK_ONLY_KEYS.has(k))
    .sort();
  for (const key of expectedUserFacingKeys) {
    const cfgSpec = cfgSchema[key];
    assert.equal(cdp.validateConfigEntry(key, cfgSpec.default), true, `CONFIG_SCHEMA must accept default for ${key}`);
    if (cfgSpec.type === 'enum') {
      assert.ok(Array.isArray(cfgSpec.values) && cfgSpec.values.length > 0);
      for (const val of cfgSpec.values) {
        assert.equal(cdp.validateConfigEntry(key, val), true, `CONFIG_SCHEMA must accept ${key}=${JSON.stringify(val)}`);
      }
    }
  }
});

test('Fresh install configVersion=2 restrained defaults vs legacy minimal config preservation & schema helpers', () => {
  const schemaMod = require(path.join(ROOT, 'src', 'config', 'schema.cjs'));
  const { createConfigStore } = require(path.join(ROOT, 'src', 'config', 'store.cjs'));

  // 1) validateFeaturesConfig retains arbitrary boolean flags & normalizeHiddenDockTabs accepts arrays
  assert.deepEqual(schemaMod.validateFeaturesConfig({ wallpaper: false, mascot: false, ai: true, dockWidthPx: 440 }), {
    wallpaper: false, mascot: false, ai: true, dockWidthPx: 440,
  });
  assert.equal(schemaMod.normalizeHiddenDockTabs(['ai', 'wallpaper', 'mascot']), 'wallpaper,mascot,ai');
  assert.equal(schemaMod.reconcileConfigAliases({ hiddenDockTabs: ['mascot', 'ai'] }).hiddenDockTabs, 'mascot,ai');
  assert.equal(schemaMod.FRESH_INSTALL_CONFIG_VERSION, 2);
  assert.deepEqual(schemaMod.DEFAULT_FEATURES, { wallpaper: true, mascot: true, ai: true });

  const fresh = schemaMod.createFreshInstallConfig();
  assert.equal(fresh.configVersion, 2);
  assert.equal(fresh.compatSeeded, false);
  assert.equal(fresh.mascot, 'off');
  assert.equal(fresh.homeGlow, false);
  assert.equal(fresh.homeRipple, false);
  assert.equal(fresh.convRipple, 'off');
  assert.equal(fresh.sidePanelVerticalTabs, 'off');
  assert.equal(fresh.hiddenDockTabs, 'wallpaper,mascot,ai');
  assert.deepEqual(fresh.features, { wallpaper: false, mascot: false, ai: false });

  // Ch18 (sidePanelVtabs) factory default must stay 'off' with strictly 0 B compiled output
  assert.equal(cdp.DEFAULT_CONFIG.sidePanelVerticalTabs, 'off');
  const ch18 = cdp.findChannel('sidePanelVtabs');
  assert.ok(ch18, 'Ch18 sidePanelVtabs must be registered');
  assert.equal(ch18.shouldEnable(cdp.DEFAULT_CONFIG), false);
  assert.equal(ch18.build(cdp.DEFAULT_CONFIG, { noDiskCache: true }), '');
  assert.equal(ch18.shouldEnable(fresh), false);
  assert.equal(ch18.build(fresh, { noDiskCache: true }), '');
  for (const cfg of [cdp.DEFAULT_CONFIG, fresh]) {
    const ch18Row = cdp.getChannelBudgetReport(cfg, { noDiskCache: true }).channels.find((c) => c.id === 'sidePanelVtabs');
    assert.equal(ch18Row?.enabled, false);
    assert.equal(ch18Row?.bytes, 0);
  }

  // 2) ensureConfigExists writes configVersion=2 on fresh dir, while existing minimal legacy config preserves legacy defaults
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-fresh-cfg-'));
  try {
    const freshStore = createConfigStore({ rootDir: path.join(tmpDir, 'fresh') });
    const missingRead = freshStore.readConfig();
    assert.equal(missingRead.configVersion, 1);

    const created = freshStore.ensureConfigExists();
    assert.equal(created.created, true);
    assert.equal(created.config.configVersion, 2);
    assert.equal(created.config.compatSeeded, false);
    assert.equal(created.config.mascot, 'off');
    assert.equal(created.config.hiddenDockTabs, 'wallpaper,mascot,ai');
    assert.deepEqual(created.config.features, { wallpaper: false, mascot: false, ai: false });
    const secondCall = freshStore.ensureConfigExists();
    assert.equal(secondCall.created, false);
    assert.equal(secondCall.config.configVersion, 2);
    assert.equal(secondCall.config.compatSeeded, false);

    // Existing minimal legacy config.json without configVersion keeps mascot/homeGlow/wallpaper/AI intact
    const legacyDir = path.join(tmpDir, 'legacy');
    fs.mkdirSync(legacyDir, { recursive: true });
    fs.writeFileSync(path.join(legacyDir, 'config.json'), JSON.stringify({ palette: 'warm' }) + '\n', 'utf8');
    const legacyStore = createConfigStore({ rootDir: legacyDir });
    const legacyRes = legacyStore.ensureConfigExists();
    assert.equal(legacyRes.created, false);
    assert.equal(legacyRes.config.palette, 'warm');
    assert.equal(legacyRes.config.configVersion, 1);
    assert.equal(Object.prototype.hasOwnProperty.call(legacyRes.config, 'compatSeeded'), false);
    assert.equal(legacyRes.config.mascot, 'crab');
    assert.equal(legacyRes.config.homeGlow, true);
    assert.equal(legacyRes.config.hiddenDockTabs, '');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Registry aligns Ch3/Ch20 tiers and allows Ch8 periodicPicker to consume effortMemory when effortSliderModule is off', () => {
  assert.equal(cdp.findChannel('sidebar').tier, 'addon');
  assert.equal(cdp.findChannel('prismDock').tier, 'core');
  const ch8 = cdp.findChannel('periodicPicker');
  assert.ok(ch8.configKeys.includes('effortMemory'));
  assert.equal(ch8.cfgSig({ periodicModelPicker: 'standard', effortSliderModule: 'off', effortMemory: 'on' }), 'standard');
  assert.equal(ch8.cfgSig({ periodicModelPicker: 'standard', effortSliderModule: 'off', effortMemory: 'off' }), 'standard:memOff');
});

test('Teardown expressions clean all Track 6C DOM nodes/globals and Ch2/Ch3 build(offCfg) short-circuits to empty string', () => {
  const byIdMap = new Map();
  const makeNode = (tag, id = '') => {
    const node = {
      tagName: tag.toUpperCase(),
      id,
      children: [],
      parentNode: null,
      parentElement: null,
      style: { removeProperty() {} },
      remove() {
        if (this.id) byIdMap.delete(this.id);
        if (this.parentNode) {
          const idx = this.parentNode.children.indexOf(this);
          if (idx >= 0) this.parentNode.children.splice(idx, 1);
          this.parentNode = null;
          this.parentElement = null;
        }
      },
      appendChild(ch) {
        ch.parentNode = this;
        ch.parentElement = this;
        this.children.push(ch);
        if (ch.id) byIdMap.set(ch.id, ch);
        return ch;
      },
      removeAttribute() {},
      querySelectorAll: () => [],
      querySelector: () => null,
    };
    return node;
  };
  const head = makeNode('head');
  const body = makeNode('body');
  const html = makeNode('html');
  html.appendChild(head);
  html.appendChild(body);
  const v101Style = makeNode('style', 'ag-prism-settings-v101-css');
  const bridgeStyle = makeNode('style', 'ag-prism-settings-bridge-css');
  head.appendChild(v101Style);
  head.appendChild(bridgeStyle);

  const doc = {
    documentElement: html,
    head,
    body,
    getElementById: (id) => byIdMap.get(id) || null,
    querySelectorAll: () => [],
    querySelector: () => null,
  };

  const trackedGlobals = [
    '__agSettingsReady',
    '__agOpenSettings',
    '__agToggleSettings',
    '__agPrismSettingsPanel',
    '__agPrismHomeStorage',
    '__agPrismHomeExpand',
    '__agPrismHomeModelsChart',
    '__agCsUsageCore',
    '__agCsPulseCardLayout',
    '__agCsTelemetrySpeedCard',
    '__agPrismDockSystemModules',
    '__agPrismDockHostTrigger',
    '__agPrismDockShuttle',
    '__agStarTavernStage',
  ];

  const sb = { document: doc };
  sb.window = sb;
  sb.globalThis = sb;
  for (const k of trackedGlobals) sb[k] = { sentinel: k };

  const channelTeardowns = require(path.join(ROOT, 'src', 'channels', 'channel-teardowns.cjs'));
  const teardownExprs = [
    channelTeardowns.SETTINGS_REMOVE_EXPRESSION,
    channelTeardowns.HOME_STUDIO_REMOVE_EXPRESSION,
    channelTeardowns.TELEMETRY_REMOVE_EXPRESSION,
    channelTeardowns.PRISM_DOCK_REMOVE_EXPRESSION,
  ];
  assert.ok(doc.getElementById('ag-prism-settings-v101-css'), 'precondition: #ag-prism-settings-v101-css must exist');
  assert.ok(doc.getElementById('ag-prism-settings-bridge-css'), 'precondition: #ag-prism-settings-bridge-css must exist');
  for (const expr of teardownExprs) {
    assert.ok(typeof expr === 'string' && expr.length > 0, 'teardown expression must be a non-empty string');
    vm.runInNewContext(expr, sb);
  }

  assert.equal(doc.getElementById('ag-prism-settings-v101-css'), null, 'SETTINGS_REMOVE_EXPRESSION must remove #ag-prism-settings-v101-css');
  assert.equal(doc.getElementById('ag-prism-settings-bridge-css'), null, 'SETTINGS_REMOVE_EXPRESSION must remove #ag-prism-settings-bridge-css');
  for (const k of trackedGlobals) {
    assert.equal(sb[k], undefined, `Teardown expressions must delete global ${k}`);
  }

  // Ch2 omni & Ch3 sidebar build(offCfg) short-circuit to ''
  assert.equal(
    cdp.findChannel('omni').build({ ...cdp.DEFAULT_CONFIG, omniModule: 'off' }),
    '',
    'Ch2 omni build(offCfg) must short-circuit to empty string'
  );
  assert.equal(
    cdp.findChannel('sidebar').build({ ...cdp.DEFAULT_CONFIG, sidebarStudio: 'off' }),
    '',
    'Ch3 sidebar build(offCfg) must short-circuit to empty string'
  );

  // preAstraPalette schema, legacyMap, and dock-store parity
  assert.equal(cdp.DEFAULT_CONFIG.preAstraPalette, '');
  assert.equal(cdp.validateConfigEntry('preAstraPalette', ''), true);
  assert.equal(cdp.validateConfigEntry('preAstraPalette', 'obsidian'), true);
  assert.equal(cdp.validateConfigEntry('preAstraPalette', 'warm'), true);
  assert.equal(cdp.validateConfigEntry('preAstraPalette', 'host'), false);
  assert.equal(cdp.reconcileConfigAliases({ preAstraPalette: 'claude' }).preAstraPalette, 'warm');

  const storeSb = {};
  storeSb.window = storeSb;
  storeSb.globalThis = storeSb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-store.js'), 'utf8'), vm.createContext(storeSb));
  assert.equal(storeSb.__agPrismDockStore.DEFAULT_CONFIG.preAstraPalette, '');
  assert.equal(storeSb.__agPrismDockStore.normCfgVal('preAstraPalette', 'claude'), 'warm');
});

test('#449: telemetry display preference survives a fresh config store and rejects invalid setting values', (t) => {
  const { createConfigStore } = require('../src/config/store.cjs');
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-vial-mode-'));
  t.after(() => fs.rmSync(rootDir, { recursive: true, force: true }));
  const store = createConfigStore({ rootDir });
  assert.equal(store.readConfig().telemetryVialMode, 'vial');
  assert.equal(cdp.validateConfigEntry('telemetryVialMode', 'unknown'), false);
  for (const telemetryVialMode of ['bar', 'vial']) {
    store.writeConfig({ telemetryVialMode, telemetryCardOrder: 'rate,ctx' });
    const cfg = createConfigStore({ rootDir }).readConfig();
    assert.equal(cfg.telemetryVialMode, telemetryVialMode);
    assert.equal(cfg.telemetryCardOrder, 'rate,ctx');
  }
});
