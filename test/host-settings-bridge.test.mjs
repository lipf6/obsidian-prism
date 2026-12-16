// Antigravity 宿主设置桥接契约与前端安全探针回归测试
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runSnapshotProbe, formatCompatReport } from '../scripts/probe-host-compat.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.resolve(path.dirname(__filename), '..');
const BRIDGE_PATH = path.join(ROOT_DIR, 'src', 'compat', 'host-settings-bridge.cjs');
const bridge = require(BRIDGE_PATH);
const selectorsMod = require(path.join(ROOT_DIR, 'src', 'compat', 'host-selectors.cjs'));

function createMockDoc() {
  const all = [];
  const doc = {
    querySelectorAll(sel) {
      const parts = String(sel || '').split(',').map((s) => s.trim()).filter(Boolean);
      return all.filter((el) => parts.some((p) => matchSimple(el, p)));
    },
    querySelector(sel) {
      return doc.querySelectorAll(sel)[0] || null;
    },
    createElement(tag) {
      const attrs = new Map();
      const el = {
        tagName: String(tag).toUpperCase(),
        id: '',
        className: '',
        textContent: '',
        hidden: false,
        disabled: false,
        checked: undefined,
        style: {},
        parentElement: null,
        children: [],
        _onClick: null,
        setAttribute(k, v) {
          attrs.set(String(k).toLowerCase(), String(v));
          if (k === 'id') el.id = String(v);
        },
        getAttribute(k) {
          const key = String(k).toLowerCase();
          return attrs.has(key) ? attrs.get(key) : null;
        },
        hasAttribute(k) {
          return attrs.has(String(k).toLowerCase());
        },
        appendChild(child) {
          child.parentElement = el;
          el.children.push(child);
          return child;
        },
        click() {
          if (typeof el._onClick === 'function') el._onClick(el);
        },
      };
      all.push(el);
      return el;
    },
  };

  function matchSimple(el, sel) {
    if (sel.startsWith('#')) return el.id === sel.slice(1);
    let rest = sel;
    const tm = /^[a-zA-Z][a-zA-Z0-9-]*/.exec(rest);
    if (tm) {
      if (el.tagName !== tm[0].toUpperCase()) return false;
      rest = rest.slice(tm[0].length);
    }
    for (const cm of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      if (!String(el.className || '').split(/\s+/).includes(cm[1])) return false;
    }
    for (const am of rest.matchAll(/\[([^\]=*^$~]+)(?:([*^$~]?=)"([^"]*)"(?:\s+([iI]))?)?\]/g)) {
      const attrName = am[1].toLowerCase();
      if (!el.hasAttribute(attrName)) return false;
      if (am[2]) {
        let actual = String(el.getAttribute(attrName) || '');
        let expected = am[3] || '';
        if (am[4]) {
          actual = actual.toLowerCase();
          expected = expected.toLowerCase();
        }
        if (am[2] === '=' && actual !== expected) return false;
        if (am[2] === '*=' && !actual.includes(expected)) return false;
      }
    }
    return true;
  }

  return doc;
}

test('host-settings-bridge.cjs 满足 <= 320 行、0 :has(、0 innerHTML、0 禁区路径及 UMD/Browser 加载契约', () => {
  const raw = fs.readFileSync(BRIDGE_PATH, 'utf8');
  const lines = raw.split(/\r?\n/).length;
  assert.ok(lines <= 320, `host-settings-bridge.cjs must be <= 320 lines, got ${lines}`);
  assert.ok(Buffer.byteLength(raw, 'utf8') <= 40960, 'must stay <= 40 KB');

  for (const forbidden of [':has(', 'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'state.' + 'vscdb', 'app.' + 'asar']) {
    assert.equal(raw.includes(forbidden), false, `Forbidden pattern found: ${forbidden}`);
  }

  const sandbox = { window: {}, globalThis: null };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(raw, sandbox);
  assert.ok(sandbox.__agPrismHostSettingsBridge, 'UMD wrapper must expose __agPrismHostSettingsBridge in browser global');
  assert.equal(typeof sandbox.__agPrismHostSettingsBridge.detectShowThinking, 'function');
  assert.equal(typeof sandbox.__agPrismHostSettingsBridge.toggleShowThinking, 'function');
  assert.equal(typeof sandbox.__agPrismHostSettingsBridge.openNativeSettings, 'function');

  const spec = bridge.HOST_SETTINGS_BRIDGE_SPEC;
  const expectedLocales = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  assert.deepEqual([...spec.locales], expectedLocales);
  const nonCjk = new Set(['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
  const cjkRe = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  for (const group of [spec.showThinking.labelKeywords, spec.openNativeSettings.labelKeywords]) {
    for (const loc of expectedLocales) {
      assert.ok(Array.isArray(group[loc]) && group[loc].length > 0, `Missing keywords for ${loc}`);
      if (nonCjk.has(loc)) {
        for (const kw of group[loc]) assert.equal(cjkRe.test(kw), false, `Non-CJK locale ${loc} has CJK keyword: ${kw}`);
      }
    }
  }
});

test('detectShowThinking 支持主选择器、Radix data-state、9 语语义兜底及缺失降级', () => {
  const emptyDoc = createMockDoc();
  assert.deepEqual(bridge.detectShowThinking(emptyDoc), { found: false, checked: null, fallbackToNative: true });

  const doc = createMockDoc();
  const prismOwn = doc.createElement('div');
  prismOwn.setAttribute('id', 'ag-cs-settings-sec');
  const ignoredBtn = doc.createElement('button');
  ignoredBtn.setAttribute('data-testid', 'show-thinking-toggle');
  ignoredBtn.setAttribute('aria-checked', 'true');
  prismOwn.appendChild(ignoredBtn);

  const hostBtn = doc.createElement('button');
  hostBtn.setAttribute('role', 'switch');
  hostBtn.setAttribute('data-state', 'unchecked');
  hostBtn.setAttribute('aria-label', '开启深度思考');

  const resSemantic = bridge.detectShowThinking(doc);
  assert.equal(resSemantic.found, true);
  assert.equal(resSemantic.checked, false);
  assert.equal(resSemantic.selector, 'semantic:showThinking');
  assert.equal(resSemantic.fallbackToNative, false);

  const primaryToggle = doc.createElement('button');
  primaryToggle.setAttribute('data-testid', 'show-thinking-toggle');
  primaryToggle.setAttribute('aria-checked', 'true');
  const resPrimary = bridge.detectShowThinking(doc);
  assert.equal(resPrimary.found, true);
  assert.equal(resPrimary.checked, true);
  assert.equal(resPrimary.selector, '[data-testid="show-thinking-toggle"]');
  assert.equal(resPrimary.fallbackToNative, false);
});

test('toggleShowThinking 诚实降级（缺失/禁用/点击无效）与成功切换行为验证', () => {
  // 1) 锚点缺失 -> 诚实返回 fallbackToNative: true, reason: 'anchor_missing'
  const missingRes = bridge.toggleShowThinking(createMockDoc(), true);
  assert.deepEqual(missingRes, { ok: false, fallbackToNative: true, reason: 'anchor_missing' });

  // 2) 禁用态 -> fallbackToNative: true
  const disabledDoc = createMockDoc();
  const disabledBtn = disabledDoc.createElement('button');
  disabledBtn.setAttribute('data-testid', 'show-thinking-toggle');
  disabledBtn.setAttribute('aria-checked', 'false');
  disabledBtn.disabled = true;
  const disRes = bridge.toggleShowThinking(disabledDoc, true);
  assert.equal(disRes.ok, false);
  assert.equal(disRes.fallbackToNative, true);
  assert.equal(disRes.reason, 'anchor_disabled');

  // 3) 死控件（点击后状态不变）-> 绝不假成功
  const inertDoc = createMockDoc();
  const inertBtn = inertDoc.createElement('button');
  inertBtn.setAttribute('data-testid', 'show-thinking-toggle');
  inertBtn.setAttribute('aria-checked', 'false');
  const inertRes = bridge.toggleShowThinking(inertDoc, true);
  assert.equal(inertRes.ok, false);
  assert.equal(inertRes.fallbackToNative, true);
  assert.equal(inertRes.reason, 'state_unchanged');

  // 4) 真实可切换控件 -> 成功切换且同态幂等不重复点击
  const liveDoc = createMockDoc();
  let clickCount = 0;
  const sw = liveDoc.createElement('button');
  sw.setAttribute('data-testid', 'show-thinking-toggle');
  sw.setAttribute('aria-checked', 'false');
  sw._onClick = () => {
    clickCount += 1;
    sw.setAttribute('aria-checked', sw.getAttribute('aria-checked') === 'true' ? 'false' : 'true');
  };

  const r1 = bridge.toggleShowThinking(liveDoc, true);
  assert.deepEqual(r1, { ok: true, checked: true, fallbackToNative: false, selector: '[data-testid="show-thinking-toggle"]' });
  assert.equal(clickCount, 1);

  const rIdem = bridge.toggleShowThinking(liveDoc, true);
  assert.deepEqual(rIdem, { ok: true, checked: true, fallbackToNative: false, selector: '[data-testid="show-thinking-toggle"]' });
  assert.equal(clickCount, 1);

  const r2 = bridge.toggleShowThinking(liveDoc);
  assert.deepEqual(r2, { ok: true, checked: false, fallbackToNative: false, selector: '[data-testid="show-thinking-toggle"]' });
  assert.equal(clickCount, 2);
});

test('openNativeSettings 匹配选择器/图标/9 语关键词触发器及缺失降级', () => {
  assert.deepEqual(bridge.openNativeSettings(createMockDoc()), { ok: false, fallbackToNative: true, reason: 'trigger_missing' });

  // 1) 图标兜底（无 :has(）
  const iconDoc = createMockDoc();
  let opened = 0;
  const iconBtn = iconDoc.createElement('button');
  const svg = iconDoc.createElement('svg');
  svg.className = 'lucide lucide-settings';
  iconBtn.appendChild(svg);
  iconBtn._onClick = () => { opened += 1; };
  const iconRes = bridge.openNativeSettings(iconDoc);
  assert.equal(iconRes.ok, true);
  assert.equal(iconRes.method, 'icon');
  assert.equal(iconRes.fallbackToNative, false);
  assert.equal(opened, 1);

  // 2) 土耳其语语义标签触发器（跳过非精确匹配如 Privacy Settings）
  const trDoc = createMockDoc();
  let trOpened = 0;
  const unrelated = trDoc.createElement('button');
  unrelated.textContent = 'Privacy Settings';
  const trBtn = trDoc.createElement('button');
  trBtn.textContent = 'Ayarları Aç';
  trBtn._onClick = () => { trOpened += 1; };
  const trRes = bridge.openNativeSettings(trDoc);
  assert.equal(trRes.ok, true);
  assert.equal(trRes.method, 'semantic-label');
  assert.equal(trOpened, 1);
});

test('probe-host-compat.mjs 集成 settingsBridge 建议项且不破坏 brokenCritical=0 与 CLI 契约', () => {
  const liveExpr = bridge.buildLiveBridgeProbeExpression();
  assert.doesNotThrow(() => new vm.Script(liveExpr));
  for (const bad of ['.click(', 'innerHTML', ':has(']) {
    assert.equal(liveExpr.includes(bad), false, `Live bridge probe must stay read-only without ${bad}`);
  }

  const replicaPath = path.join(ROOT_DIR, 'workbench', 'replica.html');
  const rep = runSnapshotProbe(replicaPath);
  assert.equal(rep.overallStatus, 'OK');
  assert.equal(rep.counts.brokenCritical, 0);
  assert.equal(rep.results.length, selectorsMod.HOST_SELECTOR_CONTRACTS.length);
  assert.ok(rep.settingsBridge && rep.settingsBridge.advisory === true && rep.settingsBridge.nonGating === true);
  assert.equal(rep.settingsBridge.status, 'PARTIAL');

  const openEntry = rep.settingsBridge.entries.find((e) => e.id === 'openNativeSettings');
  const thinkEntry = rep.settingsBridge.entries.find((e) => e.id === 'showThinking');
  assert.equal(openEntry.found, true);
  assert.equal(openEntry.status, 'READY');
  assert.equal(thinkEntry.found, false);
  assert.equal(thinkEntry.fallbackToNative, true);

  const formatted = formatCompatReport(rep);
  assert.ok(formatted.includes('Settings Bridge (Advisory / Non-gating)'));
  assert.ok(formatted.includes('openNativeSettings'));
  assert.ok(formatted.includes('showThinking'));

  const helpOut = execFileSync(process.execPath, [path.join(ROOT_DIR, 'scripts', 'probe-host-compat.mjs'), '--help'], {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.ok(helpOut.includes('--snapshot'));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-bridge-probe-'));
  try {
    const brokenPath = path.join(tmpDir, 'broken.html');
    fs.writeFileSync(brokenPath, '<!doctype html><html><body><div>empty</div></body></html>\n', 'utf8');
    let code = 0;
    let out = '';
    try {
      execFileSync(process.execPath, [path.join(ROOT_DIR, 'scripts', 'probe-host-compat.mjs'), '--snapshot', brokenPath, '--json'], {
        cwd: ROOT_DIR,
        encoding: 'utf8',
        windowsHide: true,
      });
    } catch (err) {
      code = err.status;
      out = String(err.stdout || '');
    }
    assert.equal(code, 2);
    const parsed = JSON.parse(out);
    assert.equal(parsed.overallStatus, 'BROKEN_CRITICAL');
    assert.equal(parsed.settingsBridge.status, 'UNAVAILABLE');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('host-bridge-open-appearance navigates to Appearance tab and probe/toggle report migrated_to_appearance on 2.37+', async () => {
  const { executePrismDockAction } = await import('../src/daemon/prism-dock-rpc.mjs');
  assert.equal(selectorsMod.HOST_SELECTOR_CONTRACTS.length, 13, 'HOST_SELECTOR_CONTRACTS length must stay 13');
  assert.equal(typeof bridge.buildOpenAppearanceSettingsExpression, 'function');
  assert.ok(bridge.HOST_SETTINGS_BRIDGE_SPEC.appearanceNav.selectors.includes('[data-testid="settings-nav-item-Appearance"]'));

  // 1) Execute buildOpenAppearanceSettingsExpression in VM: clicking native settings creates dialog + Appearance nav
  const doc = createMockDoc();
  let appearanceClicked = 0;
  const openBtn = doc.createElement('button');
  openBtn.setAttribute('data-testid', 'settings-button');
  openBtn._onClick = () => {
    setTimeout(() => {
      const dlg = doc.createElement('div');
      dlg.setAttribute('role', 'dialog');
      const appTab = doc.createElement('button');
      appTab.setAttribute('data-testid', 'settings-nav-item-Appearance');
      appTab._onClick = () => { appearanceClicked += 1; };
      dlg.appendChild(appTab);
    }, 20);
  };
  const expr = bridge.buildOpenAppearanceSettingsExpression();
  const sandbox = { window: {}, globalThis: null, document: doc, setTimeout, Promise, Date };
  sandbox.globalThis = sandbox;
  const navRes = await vm.runInNewContext(expr, sandbox);
  assert.equal(navRes.ok, true);
  assert.equal(navRes.navigated, true);
  assert.equal(navRes.tab, 'Appearance');
  assert.equal(navRes.selector, '[data-testid="settings-nav-item-Appearance"]');
  assert.equal(appearanceClicked, 1);

  // 2) RPC routing: host-bridge-open-appearance passes awaitPromise=true, and probe/toggle mark migrated_to_appearance
  let sawAwaitPromise = false;
  const rpcRes = await executePrismDockAction('host-bridge-open-appearance', {}, {
    evaluateInHost: async (_e, _t, awaitPromise) => {
      sawAwaitPromise = Boolean(awaitPromise);
      return { ok: true, navigated: true, tab: 'Appearance', selector: '[data-testid="settings-nav-item-Appearance"]' };
    },
  });
  assert.equal(sawAwaitPromise, true);
  assert.equal(rpcRes.ok, true);
  assert.equal(rpcRes.navigated, true);
  assert.equal(rpcRes.tab, 'Appearance');

  const probeMigrated = await executePrismDockAction('host-bridge-probe', {}, {
    evaluateInHost: async () => ({
      advisory: true, nonGating: true, status: 'PARTIAL',
      entries: [{ id: 'showThinking', found: false, checked: null, fallbackToNative: true }],
    }),
  });
  assert.equal(probeMigrated.ok, true);
  assert.equal(probeMigrated.status, 'migrated_to_appearance');
  assert.equal(probeMigrated.targetTab, 'Appearance');

  const toggleMigrated = await executePrismDockAction('host-bridge-toggle-thinking', { nextVal: true }, {
    evaluateInHost: async () => ({ ok: false, fallbackToNative: true, reason: 'anchor_missing' }),
  });
  assert.equal(toggleMigrated.ok, false);
  assert.equal(toggleMigrated.status, 'migrated_to_appearance');
  assert.equal(toggleMigrated.targetTab, 'Appearance');

  // 3) Settings opens but Appearance nav item never appears -> ok: false, navigated: false, openedSettings: true, status/reason: 'appearance_nav_missing'
  const missingNavDoc = createMockDoc();
  let settingsClicked = 0;
  const settingsBtn = missingNavDoc.createElement('button');
  settingsBtn.setAttribute('data-testid', 'settings-button');
  settingsBtn._onClick = () => {
    settingsClicked += 1;
    const dlg = missingNavDoc.createElement('div');
    dlg.setAttribute('role', 'dialog');
  };
  let fakeNow = 1000;
  const FakeDate = { now: () => fakeNow };
  const fastTimeout = (fn) => { fakeNow += 400; fn(); };
  const missingNavSandbox = { window: {}, globalThis: null, document: missingNavDoc, setTimeout: fastTimeout, Promise, Date: FakeDate };
  missingNavSandbox.globalThis = missingNavSandbox;
  const missingNavRes = await vm.runInNewContext(bridge.buildOpenAppearanceSettingsExpression(), missingNavSandbox);
  assert.equal(settingsClicked, 1);
  assert.equal(missingNavRes.ok, false);
  assert.equal(missingNavRes.navigated, false);
  assert.equal(missingNavRes.openedSettings, true);
  assert.equal(missingNavRes.status, 'appearance_nav_missing');
  assert.equal(missingNavRes.reason, 'appearance_nav_missing');
  assert.equal(missingNavRes.fallbackToNative, true);

  const missingTriggerSandbox = { window: {}, globalThis: null, document: createMockDoc(), setTimeout: fastTimeout, Promise, Date: FakeDate };
  missingTriggerSandbox.globalThis = missingTriggerSandbox;
  const missingTriggerRes = await vm.runInNewContext(bridge.buildOpenAppearanceSettingsExpression(), missingTriggerSandbox);
  assert.equal(missingTriggerRes.ok, false);
  assert.equal(missingTriggerRes.navigated, false);
  assert.equal(missingTriggerRes.openedSettings, false);
  assert.equal(missingTriggerRes.status, 'trigger_missing');
  assert.equal(missingTriggerRes.reason, 'trigger_missing');
  assert.equal(missingTriggerRes.fallbackToNative, true);

  const rpcMissingNav = await executePrismDockAction('host-bridge-open-appearance', {}, {
    evaluateInHost: async () => missingNavRes,
  });
  assert.equal(rpcMissingNav.ok, false);
  assert.equal(rpcMissingNav.navigated, false);
  assert.equal(rpcMissingNav.openedSettings, true);
  assert.equal(rpcMissingNav.status, 'appearance_nav_missing');
  assert.equal(rpcMissingNav.reason, 'appearance_nav_missing');
  assert.equal(rpcMissingNav.fallbackToNative, true);

  // Even if an older/external host eval returned { ok: true, navigated: false }, RPC enforces ok: false
  const rpcHalfOpen = await executePrismDockAction('host-bridge-open-appearance', {}, {
    evaluateInHost: async () => ({ ok: true, navigated: false, openedSettings: true, reason: 'appearance_nav_missing' }),
  });
  assert.equal(rpcHalfOpen.ok, false);
  assert.equal(rpcHalfOpen.navigated, false);
  assert.equal(rpcHalfOpen.openedSettings, true);
  assert.equal(rpcHalfOpen.status, 'appearance_nav_missing');
  assert.equal(rpcHalfOpen.reason, 'appearance_nav_missing');
});
