// Antigravity 宿主弹性选择器注册表与只读兼容探针回归单测
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  parseHtmlToReadonlyDoc,
  runSnapshotProbe,
  formatCompatReport,
} from '../scripts/probe-host-compat.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.resolve(path.dirname(__filename), '..');
const selectorsMod = require(path.join(ROOT_DIR, 'src', 'compat', 'host-selectors.cjs'));

const REQUIRED_CONTRACT_IDS = [
  'sidebarSplit',
  'hoverCardPortal',
  'modelSelectorTrigger',
  'modelSelectorPanel',
  'composerFooter',
  'composerEditor',
  'conversationView',
  'autoscrollViewport',
  'overviewPanelHost',
  'chatBackdropChain',
  'stepPlan',
  'sideQuestionButton',
  'mainContentBody',
];

function buildFullPrimarySnapshotHtml() {
  return `<!doctype html>
<html>
<head><title>Antigravity Workspace</title></head>
<body class="theme-standalone">
  <div class="agy-shell">
    <div data-testid="sidebar-split"></div>
    <div data-testid="pane-titlebar-toolbar"></div>
    <main data-testid="main-content-body">
      <div data-testid="conversation-view">
        <div data-testid="autoscroll-viewport">
          <div data-testid="step-plan-chip"></div>
        </div>
        <div data-testid="agent-input-box">
          <div class="agy-composer-footer">
            <button data-testid="model-selector-trigger">Model</button>
            <button data-testid="side-question-toolbar-button">/btw</button>
          </div>
        </div>
      </div>
    </main>
    <aside data-testid="overview-panel-host"></aside>
  </div>
  <div data-radix-popper-content-wrapper>
    <div data-testid="model-selector-panel"></div>
  </div>
</body>
</html>`;
}

test('HOST_SELECTOR_CONTRACTS 注册表完整性：覆盖全部 13 条核心契约及三层元数据规范', () => {
  const contracts = selectorsMod.HOST_SELECTOR_CONTRACTS;
  assert.ok(Array.isArray(contracts) && contracts.length >= REQUIRED_CONTRACT_IDS.length);

  const byId = new Map();
  for (const c of contracts) {
    assert.equal(typeof c.id, 'string');
    assert.ok(c.id.length > 0 && !byId.has(c.id), `Duplicate or empty contract id: ${c.id}`);
    byId.set(c.id, c);

    assert.ok(['critical', 'major', 'optional'].includes(c.tier), `Invalid tier on ${c.id}: ${c.tier}`);
    assert.ok(['shell', 'conversation', 'overlay'].includes(c.scope), `Invalid scope on ${c.id}: ${c.scope}`);
    assert.ok(Array.isArray(c.affectedModules) && c.affectedModules.length > 0, `${c.id} missing affectedModules`);
    assert.equal(typeof c.primary?.selector, 'string');
    assert.ok(c.primary.selector.length > 0, `${c.id} missing primary selector`);
    assert.equal(typeof c.fallback?.selector, 'string');
    assert.ok(c.fallback.selector.length > 0, `${c.id} missing fallback selector`);
    assert.equal(typeof c.structural?.selector, 'string');
    assert.ok(c.structural.selector.length > 0, `${c.id} missing structural selector`);
    assert.equal(c.structural.fragile, true, `${c.id} structural fallback must be flagged fragile: true`);
    assert.match(c.sinceHostVersion, /^\d+\.\d+\.\d+$/, `${c.id} invalid sinceHostVersion`);
  }

  for (const id of REQUIRED_CONTRACT_IDS) {
    assert.ok(byId.has(id), `HOST_SELECTOR_CONTRACTS missing required contract: ${id}`);
  }
});

test('evaluateSelectorsInDoc 精准区分 OK / FALLBACK_ONLY / BROKEN_CRITICAL 三态', () => {
  // 1) 全量主锚点命中 -> OK
  const okDoc = parseHtmlToReadonlyDoc(buildFullPrimarySnapshotHtml());
  const okReport = selectorsMod.evaluateSelectorsInDoc(okDoc);
  assert.equal(okReport.overallStatus, 'OK');
  assert.equal(okReport.counts.primary, selectorsMod.HOST_SELECTOR_CONTRACTS.length);
  assert.equal(okReport.counts.brokenCritical, 0);

  // 2) 主锚点消失但命中 fallback 或 structural（critical/major）-> FALLBACK_ONLY
  const fallbackHtml = buildFullPrimarySnapshotHtml()
    .replace('data-testid="model-selector-trigger"', 'aria-haspopup="listbox" aria-label="Select Model"')
    .replace('data-testid="autoscroll-viewport"', 'class="overflow-y-auto"');
  const fbDoc = parseHtmlToReadonlyDoc(fallbackHtml);
  const fbReport = selectorsMod.evaluateSelectorsInDoc(fbDoc);
  assert.equal(fbReport.overallStatus, 'FALLBACK_ONLY');
  assert.equal(fbReport.counts.brokenCritical, 0);
  const triggerRow = fbReport.results.find((r) => r.id === 'modelSelectorTrigger');
  assert.equal(triggerRow.status, 'FALLBACK_ONLY');
  assert.equal(triggerRow.matchedLayer, 'fallback');
  assert.equal(triggerRow.fragile, false);
  const scrollRow = fbReport.results.find((r) => r.id === 'autoscrollViewport');
  assert.equal(scrollRow.status, 'FALLBACK_ONLY');
  assert.equal(scrollRow.matchedLayer, 'structural');
  assert.equal(scrollRow.fragile, true);

  // 3) 关键 critical 契约（conversationView）三层全失联 -> BROKEN_CRITICAL
  const brokenHtml = buildFullPrimarySnapshotHtml()
    .replace('data-testid="conversation-view"', 'data-unrelated="1"');
  const brDoc = parseHtmlToReadonlyDoc(brokenHtml);
  const brReport = selectorsMod.evaluateSelectorsInDoc(brDoc);
  assert.equal(brReport.overallStatus, 'BROKEN_CRITICAL');
  assert.ok(brReport.counts.brokenCritical >= 1);
  const convRow = brReport.results.find((r) => r.id === 'conversationView');
  assert.equal(convRow.status, 'BROKEN_CRITICAL');
  assert.equal(convRow.matchedLayer, 'none');
});

test('buildLiveProbeExpression 语法合法且严格保持零写入/零点击/零副作用', () => {
  const expr = selectorsMod.buildLiveProbeExpression();
  assert.equal(typeof expr, 'string');
  assert.ok(expr.length > 200);
  assert.doesNotThrow(() => new vm.Script(expr), 'buildLiveProbeExpression() must compile cleanly');

  // 静态断言：零写 DOM / 零交互 API 调用
  for (const forbidden of [
    '.click(',
    '.focus(',
    '.dispatchEvent(',
    '.setAttribute(',
    '.removeAttribute(',
    '.appendChild(',
    '.remove(',
    'innerHTML',
    'outerHTML',
    'insertAdjacentHTML',
  ]) {
    assert.equal(expr.includes(forbidden), false, `Live probe expression must not contain side-effect call: ${forbidden}`);
  }

  // 在隔离沙盒中实际运行，验证只读调用与 bounding-box 采集
  let writeAttempts = 0;
  const fakeEl = {
    getBoundingClientRect() {
      return { x: 12.4, y: 24.6, width: 320.2, height: 48.8 };
    },
    click() { writeAttempts += 1; },
    setAttribute() { writeAttempts += 1; },
  };
  const sandbox = {
    document: {
      title: 'Antigravity - Main',
      documentElement: { getAttribute: () => '1.0.8-beta.3', setAttribute: () => { writeAttempts += 1; } },
      querySelectorAll(sel) {
        return sel.includes('data-testid') || sel.includes('.agy-shell') || sel.includes('.agy-composer-footer') || sel.includes('data-radix-popper') ? [fakeEl] : [];
      },
    },
    location: { protocol: 'vscode-file:' },
    navigator: { userAgent: 'Mozilla/5.0 Antigravity/2.35.1 Electron/34.0' },
  };
  const liveRes = vm.runInNewContext(expr, sandbox);
  assert.equal(writeAttempts, 0, 'Live probe must cause 0 DOM mutations or clicks');
  assert.equal(liveRes.overallStatus, 'OK');
  assert.equal(liveRes.total, selectorsMod.HOST_SELECTOR_CONTRACTS.length);
  assert.equal(liveRes.host.userAgent, 'Mozilla/5.0 Antigravity/2.35.1 Electron/34.0');
  assert.deepEqual({ ...liveRes.results[0].sampleRect }, { x: 12, y: 25, width: 320, height: 49 });
  assert.equal(liveRes.results[0].visibleCount, 1);
});

test('scripts/probe-host-compat.mjs CLI 对 workbench/replica.html 与破损快照的实跑与退出码契约', () => {
  // 1) 直接实跑仓库内真实静态外壳快照 workbench/replica.html
  const replicaPath = path.join(ROOT_DIR, 'workbench', 'replica.html');
  const rep = runSnapshotProbe(replicaPath);
  assert.equal(rep.overallStatus, 'OK', `workbench/replica.html expected OK, got:\n${formatCompatReport(rep)}`);
  assert.ok(rep.counts.primary >= 4, 'workbench/replica.html must hit primary anchors for shell contracts');
  assert.equal(rep.counts.brokenCritical, 0);

  // 2) CLI --json 模式实跑 workbench/replica.html（exit 0）
  const stdout = execFileSync(
    process.execPath,
    [path.join(ROOT_DIR, 'scripts', 'probe-host-compat.mjs'), '--snapshot', replicaPath, '--json'],
    { cwd: ROOT_DIR, encoding: 'utf8', windowsHide: true }
  );
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.overallStatus, 'OK');
  assert.equal(parsed.source, 'snapshot');
  assert.equal(parsed.results.length, selectorsMod.HOST_SELECTOR_CONTRACTS.length);

  // 3) 破损快照（外壳关键锚点全部丢失）CLI 必须返回退出码 2 + BROKEN_CRITICAL
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-compat-probe-'));
  try {
    const brokenPath = path.join(tmpDir, 'broken.html');
    fs.writeFileSync(brokenPath, '<!doctype html><html><body><div>empty</div></body></html>\n', 'utf8');
    let exitCode = 0;
    let capturedOut = '';
    try {
      execFileSync(
        process.execPath,
        [path.join(ROOT_DIR, 'scripts', 'probe-host-compat.mjs'), '--snapshot', brokenPath, '--json'],
        { cwd: ROOT_DIR, encoding: 'utf8', windowsHide: true }
      );
    } catch (err) {
      exitCode = err.status;
      capturedOut = String(err.stdout || '');
    }
    assert.equal(exitCode, 2, 'BROKEN_CRITICAL snapshot must exit with code 2');
    const brokenJson = JSON.parse(capturedOut);
    assert.equal(brokenJson.overallStatus, 'BROKEN_CRITICAL');
    assert.ok(brokenJson.counts.brokenCritical >= 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 4) package.json 已注册 compat:probe 且 docs/host-compat/matrix.md 存在且记录 v2.33/v2.34/v2.35
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['compat:probe'], 'node scripts/probe-host-compat.mjs');
  const matrixDoc = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'host-compat', 'matrix.md'), 'utf8');
  assert.ok(matrixDoc.includes('v2.33') && matrixDoc.includes('v2.34') && matrixDoc.includes('v2.35'));
  assert.ok(matrixDoc.includes('2 个次版本'));
});

test('L6 2.37.0: v237UiSurfaces 非阻断探测与零写沙盒表达式回归', async () => {
  const probeMod = await import('../scripts/probe-host-compat.mjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-compat-v237-'));
  try {
    const htmlPath = path.join(tmpDir, 'v237.html');
    fs.writeFileSync(
      htmlPath,
      [
        '<!doctype html><html data-ag-custom-win-controls="1"><body>',
        '<div data-testid="conversation-view"></div>',
        '<div data-testid="step-plan-chip"></div>',
        '<div data-testid="ask-question-entry-readonly"></div>',
        '<div data-testid="sidecar-iframe-slot"><iframe data-testid="sidecar-iframe"></iframe></div>',
        '<div class="xterm"></div>',
        '<div data-testid="window-controls"></div>',
        '<div data-testid="overview-panel-row-review-detail"></div>',
        '<div data-testid="overview-decorator-row"></div>',
        '</body></html>',
      ].join(''),
      'utf8'
    );
    const rep = runSnapshotProbe(htmlPath);
    assert.equal(rep.v237UiSurfaces.advisory, true);
    assert.equal(rep.v237UiSurfaces.nonGating, true);
    assert.equal(rep.v237UiSurfaces.status, 'DETECTED');
    assert.equal(rep.v237UiSurfaces.entries.length, probeMod.V237_UI_SURFACE_SPECS.length);
    for (const e of rep.v237UiSurfaces.entries) {
      assert.equal(e.found, true, `Expected v237 surface ${e.id} to be detected`);
    }
    const cwcEval = probeMod.evaluateV237UiSurfacesInDoc({
      documentElement: { getAttribute: (k) => (k === 'data-ag-custom-win-controls' ? '1' : null) },
      querySelectorAll: () => [],
    });
    assert.equal(cwcEval.customWindowControls, true);
    const text = formatCompatReport(rep);
    assert.ok(text.includes('v2.37 UI Surfaces (Advisory / Non-gating)'));
    assert.ok(text.includes('stepPlanChip'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const expr = probeMod.buildLiveV237SurfacesExpression();
  assert.doesNotThrow(() => new vm.Script(expr));
  for (const forbidden of ['.click(', '.focus(', '.setAttribute(', '.removeAttribute(', 'innerHTML']) {
    assert.equal(expr.includes(forbidden), false, `Must not include ${forbidden}`);
  }
  const live = vm.runInNewContext(expr, {
    electronNative: { customWindowControls: true },
    document: {
      documentElement: { getAttribute: (k) => (k === 'data-ag-custom-win-controls' ? '1' : null) },
      querySelectorAll: (sel) => (sel.includes('step-plan-chip') ? [{}] : []),
    },
  });
  assert.equal(live.customWindowControls, true);
  assert.equal(live.status, 'DETECTED');
  assert.equal(live.entries.find((e) => e.id === 'stepPlanChip')?.count, 1);
});

test('L6 2.37.0: titlebar-overlay.js customWindowControls DOM 同步与卸载清理回归', () => {
  const attrs = new Map();
  const props = new Map();
  const html = {
    setAttribute(k, v) { attrs.set(String(k), String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(String(k)); },
    style: {
      setProperty(k, v) { props.set(String(k), String(v)); },
      getPropertyValue(k) { return props.get(String(k)) || ''; },
      removeProperty(k) { props.delete(String(k)); },
    },
  };
  let overlayCalls = 0;
  const doc = {
    documentElement: html,
    body: { classList: { contains: (c) => c === 'theme-light' } },
  };
  const sb = {
    document: doc,
    electronNative: {
      customWindowControls: true,
      setTitleBarOverlay() { overlayCalls += 1; },
    },
    addEventListener() {},
    removeEventListener() {},
    setTimeout() { return 1; },
    clearTimeout() {},
    getComputedStyle() { return { getPropertyValue: () => '' }; },
    Set, Map, Array, Object, Number, Math, String, Boolean,
  };
  sb.window = sb;
  sb.globalThis = sb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT_DIR, 'src', 'runtime', 'titlebar-overlay.js'), 'utf8'), sb);
  const helper = sb.__agPrismTitleBarOverlay;
  const res = helper.syncTitleBarOverlay({ doc, win: sb, palette: 'obsidian', lightPreset: 'crystal' });
  assert.equal(res, null);
  assert.equal(overlayCalls, 0);
  assert.equal(html.getAttribute('data-ag-custom-win-controls'), '1');
  assert.equal(html.style.getPropertyValue('--ag-prism-winbar-bg'), '#e8eef6');
  assert.equal(html.style.getPropertyValue('--ag-prism-winbar-fg'), '#334155');

  helper.dispose(doc, sb);
  assert.equal(html.getAttribute('data-ag-custom-win-controls'), null);
  assert.equal(html.style.getPropertyValue('--ag-prism-winbar-bg'), '');
  assert.equal(html.style.getPropertyValue('--ag-prism-winbar-fg'), '');
});

test('Antigravity 2.38.0 compat: custom-window-controls DOM fallback, 2.38.0 interaction selectors & matrix ledger', async () => {
  const probeMod = await import('../scripts/probe-host-compat.mjs');
  const hSel = selectorsMod.HOST_INTERACTION_SELECTORS;
  for (const key of [
    'modelSelectorIcon',
    'modelSelectorEffortGroupRow',
    'modelSelectorEffortHeader',
    'customWindowControls',
    'holidaySnowOverlay',
    'holidaySnowRidgeHit',
    'holidayFrostOverlay',
    'holidayFrostDismissButton',
  ]) {
    assert.equal(typeof hSel[key], 'string', `HOST_INTERACTION_SELECTORS.${key} must exist for 2.38.0`);
  }
  const twcSpec = probeMod.V237_UI_SURFACE_SPECS.find((s) => s.id === 'titlebarWindowControls');
  assert.ok(twcSpec?.selector.includes('[data-testid="custom-window-controls"]'), 'titlebarWindowControls probe must include 2.38.0 custom-window-controls');

  // Verify titlebar-overlay.js falls back to DOM [data-testid="custom-window-controls"] even when customWindowControls boolean is absent
  const attrs = new Map();
  const props = new Map();
  const html = {
    setAttribute(k, v) { attrs.set(String(k), String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(String(k)); },
    style: {
      setProperty(k, v) { props.set(String(k), String(v)); },
      getPropertyValue(k) { return props.get(String(k)) || ''; },
      removeProperty(k) { props.delete(String(k)); },
    },
  };
  let overlayCalls = 0;
  const doc = {
    documentElement: html,
    body: { classList: { contains: () => false } },
    querySelector: (sel) => (sel === '[data-testid="custom-window-controls"]' ? { tagName: 'DIV' } : null),
  };
  const sb = {
    document: doc,
    electronNative: {
      setTitleBarOverlay() { overlayCalls += 1; },
    },
    addEventListener() {},
    removeEventListener() {},
    setTimeout() { return 1; },
    clearTimeout() {},
    getComputedStyle() { return { getPropertyValue: () => '' }; },
    Set, Map, Array, Object, Number, Math, String, Boolean,
  };
  sb.window = sb;
  sb.globalThis = sb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT_DIR, 'src', 'runtime', 'titlebar-overlay.js'), 'utf8'), sb);
  sb.__agPrismTitleBarOverlay.syncTitleBarOverlay({ doc, win: sb, palette: 'obsidian' });
  assert.equal(overlayCalls, 0, 'Must not call setTitleBarOverlay when [data-testid="custom-window-controls"] DOM exists');
  assert.equal(html.getAttribute('data-ag-custom-win-controls'), '1');

  const matrixDoc = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'host-compat', 'matrix.md'), 'utf8');
  for (const needle of ['v2.38.0', 'model-selector-icon', 'holiday-snow-overlay', 'custom-window-controls']) {
    assert.ok(matrixDoc.includes(needle), `docs/host-compat/matrix.md missing 2.38.0 entry: ${needle}`);
  }

  // Verify scripts/probe-host-compat.mjs --help exits 0 and no-arg invocation defaults to --live
  const helpOut = execFileSync(
    process.execPath,
    [path.join(ROOT_DIR, 'scripts', 'probe-host-compat.mjs'), '--help'],
    { cwd: ROOT_DIR, encoding: 'utf8', windowsHide: true }
  );
  assert.ok(helpOut.includes('[--live]'), 'compat:probe --help must document default [--live] mode');
  const probeSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'probe-host-compat.mjs'), 'utf8');
  assert.ok(probeSrc.includes('if (!args.snapshot && !args.live) {\n    args.live = true;\n  }'), 'compat:probe with no args must default to --live instead of exiting 1');
});

test('Antigravity v2.41.1: sideQuestionButton fallback excludes model-selector-trigger mentioning /btw in aria-label', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-compat-v241-'));
  try {
    const modelOnlyPath = path.join(tmpDir, 'v241-model-only.html');
    fs.writeFileSync(
      modelOnlyPath,
      [
        '<!doctype html><html><body>',
        '<div data-testid="agent-input-box">',
        '<button data-testid="model-selector-trigger" aria-label="Select model, current: Example Model Medium. Applies to /btw and messages sent after this turn">Example</button>',
        '</div>',
        '</body></html>',
      ].join(''),
      'utf8'
    );
    const modelOnlyRep = runSnapshotProbe(modelOnlyPath);
    const sqMissing = modelOnlyRep.results.find((r) => r.id === 'sideQuestionButton');
    assert.ok(sqMissing, 'sideQuestionButton contract result must exist');
    assert.equal(sqMissing.matchedLayer, 'none', 'model-selector-trigger must not falsely match sideQuestionButton fallback');
    assert.equal(sqMissing.status, 'MISSING');

    const withBtwPath = path.join(tmpDir, 'v241-with-btw.html');
    fs.writeFileSync(
      withBtwPath,
      [
        '<!doctype html><html><body>',
        '<div data-testid="agent-input-box">',
        '<button data-testid="model-selector-trigger" aria-label="Select model, current: Example Model Medium. Applies to /btw and messages sent after this turn">Example</button>',
        '<button aria-label="Ask a /btw side question">BTW</button>',
        '</div>',
        '</body></html>',
      ].join(''),
      'utf8'
    );
    const withBtwRep = runSnapshotProbe(withBtwPath);
    const sqMatched = withBtwRep.results.find((r) => r.id === 'sideQuestionButton');
    assert.equal(sqMatched.matchedLayer, 'fallback', 'real /btw button must still match sideQuestionButton fallback');
    assert.equal(sqMatched.count, 1, 'only the real /btw button should match');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Issue #500: Antigravity 2.42.0 custom schemes are rejected across all 5 host guards and N-2 aliases resolve via fallback', async () => {
  const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
  const { CHANNEL_OMNI_SIDEBAR_HOST_GUARD, CHANNEL_MAIN_FRAME_HOST_GUARD } = require(path.join(ROOT_DIR, 'src', 'channels', 'host-guard.cjs'));
  const { getRendererRpcCandidates } = await import('../src/daemon/telemetry-scope.mjs');
  const blockedUrls = [
    'agy-mcp-app://server/tool.html',
    'agy-browser-stream://tab/1',
    'agy-favicon://icon/host',
    'AGY-MCP-APP://UPPER/VIEW',
  ];

  // 1) CDP target filter (src/cdp/transport.cjs)
  for (const url of blockedUrls) {
    assert.equal(
      cdp.isEligibleTarget({ type: 'page', title: 'Antigravity', url, webSocketDebuggerUrl: 'ws://127.0.0.1:9222/x' }),
      false,
      `CDP isEligibleTarget must reject ${url}`
    );
  }

  // 2) Ch1 injected host guard (src/compiler/ch1-templates.cjs)
  const injectExpr = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG);
  for (const url of blockedUrls) {
    const sb = {
      location: { href: url },
      document: { title: 'Antigravity', readyState: 'complete', documentElement: { removeAttribute() {}, style: { removeProperty() {} } }, body: { classList: { contains: () => false } }, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {} },
      addEventListener() {},
      removeEventListener() {},
      setTimeout: () => 1,
      clearTimeout() {},
    };
    sb.window = sb;
    sb.globalThis = sb;
    const res = vm.runInNewContext(injectExpr, sb);
    assert.equal(res?.status, 'skipped-non-host', `Ch1 must skip ${url}`);
  }

  // 3) Shared Ch2..Ch30 host guards (src/channels/host-guard.cjs)
  for (const [label, guard] of [['omni-sidebar', CHANNEL_OMNI_SIDEBAR_HOST_GUARD], ['main-frame', CHANNEL_MAIN_FRAME_HOST_GUARD]]) {
    for (const url of blockedUrls) {
      const sb = {
        location: { href: url },
        document: { title: 'Antigravity', readyState: 'complete', body: { classList: { contains: () => false } }, querySelector: () => null },
      };
      sb.window = sb;
      sb.self = sb;
      sb.top = sb;
      const res = vm.runInNewContext(`(() => { ${guard}\n return { ok: true, status: 'ok' }; })()`, sb);
      assert.equal(res?.status, 'skipped-non-host', `${label} guard must skip ${url}`);
    }
  }

  // 4) archive-host-control.mjs target guard parity
  const ahcSrc = fs.readFileSync(path.join(ROOT_DIR, 'sidecars', 'daemon', 'archive-host-control.mjs'), 'utf8');
  assert.ok(ahcSrc.includes('agy-(?:mcp-app|browser-stream|favicon)'), 'archive-host-control must block 2.42.0 custom schemes');

  // 5) telemetry-scope.mjs RPC candidate exclusion
  const fakeTel = { _getSessions: () => new Map(blockedUrls.map((url, idx) => [`k${idx}`, { url, session: { closed: false } }])) };
  assert.equal(getRendererRpcCandidates(fakeTel).length, 0, 'telemetry-scope must exclude 2.42.0 custom schemes');
  assert.equal(
    getRendererRpcCandidates(fakeTel, { preferredEntry: { url: blockedUrls[0], session: { closed: false } }, strictEntry: true }).length,
    0,
    'telemetry-scope strictEntry must exclude 2.42.0 custom schemes'
  );

  // 6) N-2 retired v2.35/v2.36 aliases resolve strictly via fallback (not primary)
  const legacyHtml = buildFullPrimarySnapshotHtml()
    .replace('data-testid="step-plan-chip"', 'data-testid="step-plan"')
    .replace('class="agy-composer-footer"', 'data-testid="composer-footer"')
    .replace('data-testid="side-question-toolbar-button"', 'data-testid="side-question-button"');
  const legRep = selectorsMod.evaluateSelectorsInDoc(parseHtmlToReadonlyDoc(legacyHtml));
  assert.equal(legRep.overallStatus, 'FALLBACK_ONLY');
  assert.equal(legRep.counts.brokenCritical, 0);
  for (const id of ['composerFooter', 'stepPlan', 'sideQuestionButton']) {
    const row = legRep.results.find((r) => r.id === id);
    assert.equal(row?.matchedLayer, 'fallback', `${id} legacy v2.35/v2.36 alias must match fallback after N-2 retirement`);
  }
});

test('Antigravity v2.42.0: native C#/Swift host guards reject custom schemes and titlebar-overlay syncs wcvBrowser.setThemeColor', () => {
  const v242Schemes = ['agy-mcp-app', 'agy-browser-stream', 'agy-favicon'];
  const csharpSrc = fs.readFileSync(path.join(ROOT_DIR, 'installer', 'common', 'CdpClient.cs'), 'utf8');
  const swiftSrc = fs.readFileSync(path.join(ROOT_DIR, 'installer', 'macos', 'Common', 'CdpClient.swift'), 'utf8');

  for (const scheme of v242Schemes) {
    assert.equal(
      csharpSrc.split(scheme).length - 1,
      4,
      `installer/common/CdpClient.cs must guard ${scheme}: across all 4 filter/guard locations`
    );
    assert.equal(
      swiftSrc.split(scheme).length - 1,
      4,
      `installer/macos/Common/CdpClient.swift must guard ${scheme}: across all 4 filter/guard locations`
    );
  }

  // Verify titlebar-overlay.js pushes --background to wcvBrowser.setThemeColor (deduped + teardown restore)
  const wcvColors = [];
  const attrs = new Map();
  const props = new Map();
  const html = {
    setAttribute(k, v) { attrs.set(String(k), String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(String(k)); },
    style: {
      setProperty(k, v) { props.set(String(k), String(v)); },
      getPropertyValue(k) { return props.get(String(k)) || ''; },
      removeProperty(k) { props.delete(String(k)); },
    },
  };
  let curBg = '#121318';
  const doc = {
    documentElement: html,
    body: { classList: { contains: () => false } },
    getElementById: (id) => (id === 'ag-prism-css' ? { sheet: {} } : null),
  };
  const sb = {
    document: doc,
    electronNative: {
      customWindowControls: true,
      wcvBrowser: { setThemeColor: (hex) => { wcvColors.push(hex); return Promise.resolve(); } },
    },
    addEventListener() {},
    removeEventListener() {},
    setTimeout() { return 1; },
    clearTimeout() {},
    getComputedStyle: () => ({ getPropertyValue: (k) => (k === '--background' ? curBg : '') }),
    Set, Map, Array, Object, Number, Math, String, Boolean, Promise,
  };
  sb.window = sb;
  sb.globalThis = sb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT_DIR, 'src', 'runtime', 'titlebar-overlay.js'), 'utf8'), sb);
  const helper = sb.__agPrismTitleBarOverlay;

  // 1) Initial sync pushes uppercase --background hex and dedupes repeats
  helper.syncTitleBarOverlay({ doc, win: sb, palette: 'obsidian', isDark: true });
  helper.syncTitleBarOverlay({ doc, win: sb, palette: 'obsidian', isDark: true });
  assert.deepEqual(wcvColors, ['#121318']);
  assert.equal(html.getAttribute('data-ag-custom-win-controls'), '1');

  // 2) Switching theme updates wcvBrowser backing color immediately
  curBg = '#fafbfd';
  helper.syncTitleBarOverlay({ doc, win: sb, palette: 'obsidian', lightPreset: 'crystal', isDark: false });
  assert.deepEqual(wcvColors, ['#121318', '#FAFBFD']);

  // 3) Teardown clears custom-win-controls attr and restores host --background
  curBg = '#131313';
  helper.dispose(doc, sb);
  assert.equal(html.getAttribute('data-ag-custom-win-controls'), null);
  assert.deepEqual(wcvColors, ['#121318', '#FAFBFD', '#131313']);
});
