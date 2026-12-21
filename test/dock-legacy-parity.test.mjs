// 永久防漏对齐门禁：schema 76 键 + 旧设置 Ch9 全部侧车/运维/预设能力 vs 新版 Prism Dock 1:1 双向验真
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createSettingsMiniDom } from './helpers/mini-dom.mjs';
import { executePrismDockAction } from '../src/daemon/prism-dock-rpc.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const DOCK_DIR = path.join(ROOT, 'vendor', 'prism-dock');
const schema = require(path.join(ROOT, 'src', 'config', 'schema.cjs'));

function loadDockVm(files, extra = {}) {
  const { doc } = createSettingsMiniDom();
  const origCreate = doc.createElement.bind(doc);
  const patchEl = (node) => {
    if (!node || node.__agParityDom) return node;
    node.__agParityDom = true;
    const listeners = new Map();
    Object.defineProperty(node, 'childNodes', { get: () => node.children, configurable: true });
    node.focus = () => {};
    node.blur = () => {};
    node.scrollIntoView = () => {};
    node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 420, height: 600, right: 420, bottom: 600 });
    const origAppend = node.appendChild.bind(node);
    node.appendChild = (ch) => {
      if (ch?.parentElement && ch.parentElement !== node) ch.parentElement.removeChild(ch);
      return origAppend(ch);
    };
    node.insertBefore = (ch, ref) => {
      if (ch?.parentElement) ch.parentElement.removeChild(ch);
      const idx = ref ? node.children.indexOf(ref) : -1;
      ch.parentElement = node;
      ch.parentNode = node;
      if (idx >= 0) node.children.splice(idx, 0, ch);
      else node.children.push(ch);
      return ch;
    };
    node.addEventListener = (ev, fn) => {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    };
    node.removeEventListener = (ev, fn) => {
      const list = listeners.get(ev);
      const i = list ? list.indexOf(fn) : -1;
      if (i >= 0) list.splice(i, 1);
    };
    node.dispatchEvent = (ev) => {
      const e = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
      if (!e.target) e.target = node;
      if (!e.preventDefault) e.preventDefault = () => {};
      if (!e.stopPropagation) e.stopPropagation = () => {};
      for (const fn of [...(listeners.get(e.type) || [])]) fn(e);
      return true;
    };
    node.click = () => {
      if (node.disabled) return;
      if (String(node.tagName || '').toUpperCase() === 'INPUT' && node.type === 'checkbox') {
        node.checked = !node.checked;
      }
      node.dispatchEvent({ type: 'click', target: node });
    };
    const origCl = node.classList;
    node.classList = {
      add(...cs) { for (const c of cs) if (c) origCl.add(String(c)); },
      remove(...cs) { for (const c of cs) if (c) origCl.remove(String(c)); },
      contains(c) { return origCl.contains(String(c)); },
      toggle(c, force) {
        const on = force === undefined ? !this.contains(c) : Boolean(force);
        if (on) this.add(c); else this.remove(c);
        return on;
      },
    };
    const styleProps = new Map();
    node.style = {
      cssText: '',
      setProperty(k, v) { styleProps.set(String(k), String(v ?? '')); node.style[k] = String(v ?? ''); },
      removeProperty(k) { const prev = styleProps.get(String(k)) || ''; styleProps.delete(String(k)); delete node.style[k]; return prev; },
      getPropertyValue(k) { return styleProps.get(String(k)) || ''; },
    };
    node.attachShadow = ({ mode = 'open' } = {}) => {
      const sr = patchEl(origCreate('shadow-root'));
      sr.nodeType = 11;
      sr.mode = mode;
      sr.host = node;
      sr.activeElement = null;
      node.shadowRoot = sr;
      return sr;
    };
    return node;
  };

  doc.createElement = (tag) => patchEl(origCreate(tag));
  doc.createElementNS = (_ns, tag) => doc.createElement(tag);
  doc.createTextNode = (text) => ({
    nodeType: 3, tagName: '#TEXT', id: '', textContent: String(text ?? ''),
    children: [], parentElement: null, parentNode: null,
    classList: { contains: () => false }, hasAttribute: () => false, getAttribute: () => null,
    remove() { if (this.parentElement) this.parentElement.removeChild(this); },
  });
  patchEl(doc.documentElement);
  patchEl(doc.head);
  patchEl(doc.body);
  doc.title = 'Antigravity';
  doc.readyState = 'complete';
  doc.activeElement = null;
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};

  const toolbar = doc.createElement('div');
  toolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  doc.body.appendChild(toolbar);

  const lsMap = new Map();
  const timers = new Set();
  const sandbox = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/index.html', protocol: 'vscode-file:', hostname: '', pathname: '/index.html' },
    navigator: { language: 'zh-CN', languages: ['zh-CN', 'en'], clipboard: { writeText: () => Promise.resolve() } },
    innerWidth: 1440,
    innerHeight: 900,
    console,
    setTimeout: (fn, ms) => {
      const t = setTimeout(fn, Math.min(Number(ms) || 0, 40));
      timers.add(t);
      if (typeof t.unref === 'function') t.unref();
      return t;
    },
    clearTimeout: (t) => { timers.delete(t); clearTimeout(t); },
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ backgroundColor: 'rgb(11, 11, 14)', getPropertyValue: () => '' }),
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    CustomEvent: class { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail ?? null; } },
    localStorage: {
      getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => { lsMap.set(k, String(v)); },
      removeItem: (k) => { lsMap.delete(k); },
    },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
    ...extra,
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.top = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const f of files) {
    const fp = path.join(DOCK_DIR, f);
    vm.runInContext(fs.readFileSync(fp, 'utf8'), ctx, { filename: fp });
  }
  const cleanup = () => { for (const t of timers) clearTimeout(t); timers.clear(); };
  return { doc, sandbox, lsMap, cleanup };
}

test('1. Permanent schema parity gate: 100% of non-meta/non-alias schema.cjs keys bind in Prism Dock and Ch9 stays lightweight bridge', () => {
  const ALIAS_KEYS = new Set(['lang', 'homeMode', 'ripple', 'composer', 'promptStyle', 'sidebar']);
  const SHELL_META_KEYS = new Set(['configVersion', 'prismDockPinned', 'hiddenDockTabs', 'showDownloadableContent', 'codexFlow', 'sideStage', 'sideStageMiniPod', 'nativeSkin']);

  const dockTabFiles = fs.readdirSync(DOCK_DIR).filter((f) => /^(?:dock-tab-|dock-theme-).*\.js$/.test(f));
  const renderBodies = dockTabFiles.map((f) => {
    const src = fs.readFileSync(path.join(DOCK_DIR, f), 'utf8');
    const cut = [src.indexOf('function getSearchItems'), src.indexOf('function getWorkspaceSearchItems'), src.indexOf('const SIDS='), src.indexOf('const ASRCH=')]
      .filter((i) => i > 0);
    return cut.length ? src.slice(0, Math.min(...cut)) : src;
  });
  const combinedRender = renderBodies.join('\n');

  const missingSchemaKeys = [];
  for (const key of Object.keys(schema.DEFAULT_CONFIG)) {
    if (ALIAS_KEYS.has(key) || SHELL_META_KEYS.has(key)) continue;
    if (!new RegExp(`['"\`]${key}['"\`]|\\.${key}\\b`).test(combinedRender)) {
      missingSchemaKeys.push(key);
    }
  }
  assert.deepEqual(missingSchemaKeys, [], `Schema keys missing from Prism Dock tab renderers: ${missingSchemaKeys.join(', ')}`);

  // Verify retired Ch9 settings-panel.js is now strictly a lightweight Dock bridge (< 8 KB) with no legacy rowDefs
  const bridgeSrc = fs.readFileSync(path.join(ROOT, 'settings-panel.js'), 'utf8');
  assert.ok(Buffer.byteLength(bridgeSrc, 'utf8') < 8 * 1024, 'Wave 0b settings-panel.js must remain < 8 KB bridge');
  assert.equal(/\b(?:RS|R)\(\s*'[^']+'/.test(bridgeSrc), false, 'Wave 0b settings-panel.js must not reintroduce legacy rowDefs');
  const bridgeMod = require(path.join(ROOT, 'settings-panel.js'));
  for (const fn of ['mountOrSyncSettingsSection', 'openSettings', 'toggleSettings', 'clearPrismLocalStorage', 'buildSanitizedConfigExport', 'destroy']) {
    assert.equal(typeof bridgeMod[fn], 'function', `settings-panel.js bridge must export ${fn}`);
  }
});

test('2. Permanent sidecar & maintenance parity gate: all 13 legacy Ch9 sidecar/LS/cache/preset/uninstall capabilities exist in both Dock UI and daemon actions', () => {
  const aiSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-tab-ai.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-tab-system.js'), 'utf8');
  const aboutSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-tab-system-about.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-tab-appearance.js'), 'utf8');
  const actionsSrc = fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'prism-dock-actions.mjs'), 'utf8');

  const aiRequiredUi = [
    'translateToolSummaries', 'translateTitles', 'stylePreset', 'customPrompt',
    'thought-prefs-get', 'thought-prefs-save', 'thought-cache-stats', 'thought-clear-cache', 'thought-diagnose',
    'ag_prism_thought_zh_cache_v1', 'ag_prism_short_tr_cache_v1',
    'ttlMinutes', 'suggester-prefs-get', 'suggester-prefs-save', 'suggester-clear-cache',
  ];
  for (const tok of aiRequiredUi) {
    assert.ok(aiSrc.includes(tok), `dock-tab-ai.js must wire legacy AI capability "${tok}"`);
  }

  const backendActions = [
    'thought-prefs-get', 'thought-prefs-save', 'thought-cache-stats', 'thought-clear-cache', 'thought-diagnose',
    'suggester-prefs-get', 'suggester-prefs-save', 'suggester-cache-stats', 'suggester-clear-cache',
    'archive-and-restart', 'open-archive-dir',
  ];
  for (const act of backendActions) {
    assert.ok(actionsSrc.includes(`'${act}'`), `prism-dock-actions.mjs must handle "${act}"`);
  }

  const sysRequiredUi = [
    'storage-health', 'storage-detail', 'gomemlimit-status', 'gomemlimit-set', 'gomemlimit-clear',
    'archive-and-restart', 'prepare-archive', 'subagents+old-main', 'restore-archive', 'prepare-restore', 'open-archive-dir',
  ];
  for (const tok of sysRequiredUi) {
    assert.ok(sysSrc.includes(tok), `dock-tab-system.js must wire Language Server / storage capability "${tok}"`);
  }

  assert.ok(aboutSrc.includes('purgeData'), 'dock-tab-system-about.js must support uninstall purgeData checkbox');
  for (const preset of ['SCENE_PRESETS', 'ultra', 'focus', 'eco']) {
    assert.ok(appSrc.includes(preset), `dock-tab-appearance.js must expose scene preset "${preset}"`);
  }
});

test('3. Daemon prism-dock-actions executes all 9 thought/suggester maintenance actions safely with 0 secret leakage even when thoughtTranslate=off', async () => {
  const thoughtStore = {
    translateToolSummaries: false,
    translateTitles: false,
    stylePreset: 'technical',
    customPrompt: '',
    viewMode: 'immersive',
    apiKey: 'sk-SUPER-SECRET-NEVER-LEAK-999',
  };
  let thoughtEntries = 14;
  let suggesterTtl = 15;
  let suggesterCache = 6;

  const mockThoughtSvc = {
    getSanitizedConfig: () => ({ ...thoughtStore, apiKey: undefined }),
    saveConfig: (patch) => {
      Object.assign(thoughtStore, patch);
      return { ok: true, ...thoughtStore, apiKey: undefined };
    },
    async _ensureCacheLoadedAsync() {},
    getCacheStats: () => ({ ok: true, entries: thoughtEntries, count: thoughtEntries, maxEntries: 500, diskBytes: thoughtEntries * 128 }),
    clearCache: () => { const c = thoughtEntries; thoughtEntries = 0; return { ok: true, cleared: c, entries: 0, diskBytes: 0 }; },
    diagnose: async ({ mode }) => ({ ok: true, mode, profileReady: true, connectivity: { ok: true, latencyMs: 142 }, effectiveProxy: 'direct', suggestions: ['all_healthy'] }),
  };
  const mockSuggesterSvc = {
    getPublicState: async () => ({ ok: true, config: { ttlMinutes: suggesterTtl }, cacheCount: suggesterCache }),
    saveConfig: (p) => { if (p.ttlMinutes) suggesterTtl = p.ttlMinutes; },
    clearCache: () => { const c = suggesterCache; suggesterCache = 0; return { ok: true, cleared: c, count: 0 }; },
  };
  const ctx = {
    baseDir: ROOT,
    readConfig: () => ({ ...schema.DEFAULT_CONFIG, thoughtTranslate: 'off' }),
    thoughtService: mockThoughtSvc,
    suggesterService: mockSuggesterSvc,
  };

  const prefs0 = await executePrismDockAction('thought-prefs-get', {}, ctx);
  assert.equal(prefs0.ok, true);
  assert.equal(JSON.stringify(prefs0).includes('sk-SUPER-SECRET'), false, 'thought-prefs-get must never leak apiKey');

  const saved = await executePrismDockAction('thought-prefs-save', {
    translateToolSummaries: true,
    translateTitles: true,
    stylePreset: 'custom',
    customPrompt: 'Use crisp technical Chinese.',
  }, ctx);
  assert.equal(saved.ok, true);
  assert.equal(saved.translateToolSummaries, true);
  assert.equal(saved.translateTitles, true);
  assert.equal(saved.stylePreset, 'custom');
  assert.equal(saved.customPrompt, 'Use crisp technical Chinese.');

  const stats = await executePrismDockAction('thought-cache-stats', {}, ctx);
  assert.equal(stats.ok, true);
  assert.equal(stats.entries, 14);
  assert.equal(stats.diskBytes, 14 * 128);

  const cleared = await executePrismDockAction('thought-clear-cache', {}, ctx);
  assert.equal(cleared.ok, true);
  assert.equal(cleared.cleared, 14);
  assert.equal(cleared.entries, 0);

  const diag = await executePrismDockAction('thought-diagnose', { mode: 'ai' }, ctx);
  assert.equal(diag.ok, true);
  assert.equal(diag.connectivity.latencyMs, 142);

  const sg0 = await executePrismDockAction('suggester-prefs-get', {}, ctx);
  assert.equal(sg0.ttlMinutes, 15);
  assert.equal(sg0.cacheCount, 6);

  const sgSaved = await executePrismDockAction('suggester-prefs-save', { ttlMinutes: 30 }, ctx);
  assert.equal(sgSaved.ok, true);
  assert.equal(sgSaved.ttlMinutes, 30);

  const sgStats = await executePrismDockAction('suggester-cache-stats', {}, ctx);
  assert.equal(sgStats.count, 6);

  const sgCleared = await executePrismDockAction('suggester-clear-cache', {}, ctx);
  assert.equal(sgCleared.ok, true);
  assert.equal(sgCleared.cleared, 6);
  assert.equal(sgCleared.count, 0);
});

test('4. End-to-end Dock UI roundtrip: AI translation/cache/diagnose/suggester, System LS/GOMEMLIMIT/restore/workbench, About purgeData, Appearance presets & search direct routing', async () => {
  const dockCalls = [];
  const repoCalls = [];
  const liveThoughtOps = [];
  let thoughtDiskEntries = 11;
  let suggesterCache = 4;

  const files = [
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-appearance.js', 'dock-tab-themes.js', 'dock-tab-workspace.js', 'dock-tab-mascot.js',
    'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
    'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
    'dock-host-trigger.js', 'dock-shell.js',
  ];

  const { doc, sandbox, lsMap, cleanup } = loadDockVm(files, {
    __agPrismThought: {
      getLocalCacheStats: () => ({ memEntries: lsMap.has('ag_prism_thought_zh_cache_v1') ? 5 : 0 }),
      clearLocalCache: () => { liveThoughtOps.push('clearLocalCache'); },
      setTranslateToolSummaries: (v) => { liveThoughtOps.push(`toolSum:${v}`); },
      setTranslateTitles: (v) => { liveThoughtOps.push(`titles:${v}`); },
      reloadConfig: () => { liveThoughtOps.push('reloadConfig'); },
    },
    __agPrismDockCall(raw) {
      const req = JSON.parse(raw);
      dockCalls.push(req);
      const reply = (res) => sandbox.__agPrismDockResolve?.(req.id, res);
      if (req.action === 'llm-state') {
        reply({ ok: true, profiles: [{ id: 'p1', name: 'Main AI', protocol: 'openai', enabled: true, defaultModel: 'gpt-4o' }], bindings: { thought: { mode: 'llm', profileId: 'p1' } } });
      } else if (req.action === 'thought-prefs-get') {
        reply({ ok: true, translateToolSummaries: false, translateTitles: false, stylePreset: 'technical', customPrompt: '' });
      } else if (req.action === 'thought-prefs-save') {
        reply({ ok: true, ...(req.payload || {}) });
      } else if (req.action === 'thought-cache-stats') {
        reply({ ok: true, entries: thoughtDiskEntries, count: thoughtDiskEntries, diskBytes: thoughtDiskEntries * 1024 });
      } else if (req.action === 'thought-clear-cache') {
        const c = thoughtDiskEntries; thoughtDiskEntries = 0;
        reply({ ok: true, cleared: c, entries: 0, diskBytes: 0 });
      } else if (req.action === 'thought-diagnose') {
        reply({ ok: true, mode: 'ai', profileReady: true, connectivity: { ok: true, latencyMs: 188 }, effectiveProxy: 'direct', suggestions: ['all_healthy'] });
      } else if (req.action === 'suggester-prefs-get') {
        reply({ ok: true, ttlMinutes: 15, cacheCount: suggesterCache });
      } else if (req.action === 'suggester-prefs-save') {
        reply({ ok: true, ttlMinutes: req.payload?.ttlMinutes || 15, cacheCount: suggesterCache });
      } else if (req.action === 'suggester-clear-cache') {
        const c = suggesterCache; suggesterCache = 0;
        reply({ ok: true, cleared: c, count: 0 });
      } else if (req.action === 'snapshot-list') {
        reply({ ok: true, snapshots: [] });
      } else if (req.action === 'proxy-get') {
        reply({ ok: true, proxyMode: 'auto', customProxyUrl: '' });
      } else {
        reply({ ok: true });
      }
    },
    __agPrismRepoCall(raw) {
      const req = JSON.parse(raw);
      repoCalls.push(req);
      const reply = (res) => sandbox.__agPrismRepoResolve?.(req.id, res);
      if (req.action === 'storage-health') {
        reply({ ok: true, totalMb: 4833, mainCount: 40, subagentCount: 419, subagentMb: 3200, lsMemoryMb: 3158, warn: true });
      } else if (req.action === 'gomemlimit-status') {
        reply({ ok: true, configured: false, currentValue: '' });
      } else if (req.action === 'gomemlimit-set') {
        reply({ ok: true, configured: true, appliedValue: req.payload?.value || '2GiB', currentValue: req.payload?.value || '2GiB' });
      } else if (req.action === 'gomemlimit-clear') {
        reply({ ok: true, configured: false, cleared: true, currentValue: '' });
      } else if (req.action === 'restore-archive' && req.payload?.listOnly) {
        reply({ ok: true, batches: [{ batchName: 'batch-20261204', movedCount: 120, movedMb: 980 }] });
      } else if (req.action === 'restore-archive') {
        reply({ ok: true, scheduled: true });
      } else if (req.action === 'prepare-restore') {
        reply({ ok: true, restoreScriptPath: 'C:/tmp/restore.ps1' });
      } else if (req.action === 'storage-detail') {
        reply({ ok: true, detailText: 'Top DB: b0b3552c.db (340 MB)', totalMb: 4833, mainCount: 40, subagentCount: 419, subagentMb: 3200, lsMemoryMb: 3158, warn: true });
      } else if (req.action === 'prepare-archive') {
        reply({ ok: true, archiveScriptPath: 'C:/tmp/archive.ps1' });
      } else {
        reply({ ok: true });
      }
    },
  });

  try {
    lsMap.set('ag_prism_thought_zh_cache_v1', JSON.stringify([{ k: 'a', v: 'b' }]));
    lsMap.set('ag_prism_short_tr_cache_v1', JSON.stringify({ entries: { x: 'y' } }));

    const dock = sandbox.__agPrismDock;
    const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
    const shadow = hostEl.shadowRoot;
    const mainEl = shadow.querySelector('.dock-main');

    // A) AI Tab: tool summary + title toggles + custom prompt + dual cache clear + diagnose + suggester TTL/clear
    dock.sync({ ...schema.DEFAULT_CONFIG, language: 'zh-CN', thoughtTranslate: 'ai' });
    dock.open({ tab: 'ai', skipHydrate: true });
    await new Promise((r) => setTimeout(r, 25));

    const toolSw = mainEl.querySelector('[data-dock-setting="translateToolSummaries"]');
    const titleSw = mainEl.querySelector('[data-dock-setting="translateTitles"]');
    assert.ok(toolSw && titleSw, 'AI tab must render tool summary & title translation toggles');
    toolSw.click();
    titleSw.click();
    assert.ok(liveThoughtOps.includes('toolSum:true') && liveThoughtOps.includes('titles:true'));

    const customStyleBtn = mainEl.querySelector('[data-testid="prism-ai-style-preset"]')?.querySelector('[data-value="custom"]');
    assert.ok(customStyleBtn, 'AI style preset custom button must render');
    customStyleBtn.click();
    const promptTa = mainEl.querySelector('[data-testid="prism-ai-custom-prompt"]');
    assert.ok(promptTa, 'Selecting custom style must reveal customPrompt textarea');
    promptTa.value = 'Keep identifiers verbatim.';
    promptTa.dispatchEvent({ type: 'input', target: promptTa });
    mainEl.querySelector('[data-testid="prism-ai-save-prompt"]').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(dockCalls.some((c) => c.action === 'thought-prefs-save' && c.payload?.customPrompt === 'Keep identifiers verbatim.'));

    const cacheBadge = mainEl.querySelector('[data-testid="prism-ai-thought-cache-badge"]');
    assert.ok(cacheBadge.textContent.includes('11'), `Thought cache badge must show disk entries (got "${cacheBadge.textContent}")`);
    mainEl.querySelector('[data-testid="prism-ai-clear-thought-cache"]').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(lsMap.has('ag_prism_thought_zh_cache_v1'), false, 'Clearing cache must wipe ag_prism_thought_zh_cache_v1');
    assert.equal(lsMap.has('ag_prism_short_tr_cache_v1'), false, 'Clearing cache must wipe ag_prism_short_tr_cache_v1');
    assert.ok(liveThoughtOps.includes('clearLocalCache'));
    assert.ok(dockCalls.some((c) => c.action === 'thought-clear-cache'));

    mainEl.querySelector('[data-testid="prism-ai-diagnose-btn"]').click();
    await new Promise((r) => setTimeout(r, 20));
    const diagRes = mainEl.querySelector('[data-testid="prism-ai-diagnose-result"]');
    assert.ok(diagRes && diagRes.textContent.includes('188ms'), 'Diagnose button must render compact diagnostic result');

    const sgTtl = mainEl.querySelector('[data-testid="prism-ai-suggester-ttl"]');
    sgTtl.value = '30';
    sgTtl.dispatchEvent({ type: 'change', target: sgTtl });
    mainEl.querySelector('[data-testid="prism-ai-clear-suggester-cache"]').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(dockCalls.some((c) => c.action === 'suggester-prefs-save' && c.payload?.ttlMinutes === 30));
    assert.ok(dockCalls.some((c) => c.action === 'suggester-clear-cache'));

    // Also verify thought cache clear bar stays accessible even when thoughtTranslate === 'off'
    dock.sync({ ...dock.getState().config, thoughtTranslate: 'off' });
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(mainEl.querySelector('[data-testid="prism-ai-clear-thought-cache"]'), 'Thought cache clear button must stay accessible even when thoughtTranslate=off');

    // B) System -> General: storage-health + LS memory + GOMEMLIMIT + restore modal + detail workbench + About purgeData
    dock.switchTab('system', 'general');
    await new Promise((r) => setTimeout(r, 25));
    const healthBadge = mainEl.querySelector('[data-testid="prism-sys-storage-health-badge"]');
    assert.ok(healthBadge.textContent.includes('4.72 GB') && healthBadge.textContent.includes('3.08 GB'), `Storage health badge must show DB & LS RAM (got "${healthBadge.textContent}")`);
    assert.equal(healthBadge.classList.contains('is-warn'), true, 'Warn health state must highlight amber');

    const gmSel = mainEl.querySelector('[data-testid="prism-sys-gomemlimit-select"]');
    gmSel.value = '3GiB';
    mainEl.querySelector('[data-testid="prism-sys-gomemlimit-apply"]').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(repoCalls.some((c) => c.action === 'gomemlimit-set' && c.payload?.value === '3GiB'));
    assert.ok(mainEl.querySelector('[data-testid="prism-sys-gomemlimit-badge"]').textContent.includes('3GiB'));
    mainEl.querySelector('[data-testid="prism-sys-gomemlimit-clear"]').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(repoCalls.some((c) => c.action === 'gomemlimit-clear'));

    const wbFold = mainEl.querySelector('[data-dock-section="storage-workbench"]');
    wbFold.open = true;
    wbFold.dispatchEvent({ type: 'toggle', target: wbFold });
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(mainEl.querySelector('[data-testid="prism-sys-storage-detail"]').textContent.includes('340 MB'));
    mainEl.querySelector('[data-testid="prism-sys-prepare-archive"]').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(repoCalls.some((c) => c.action === 'prepare-archive'));

    // Restore modal opens and lists batch + triggers prepare-restore
    mainEl.querySelector('[data-testid="prism-sys-restore-archive"]').click();
    await new Promise((r) => setTimeout(r, 25));
    const batchSel = shadow.querySelector('[data-testid="prism-sys-restore-batch-select"]');
    assert.ok(batchSel && batchSel.value === 'batch-20261204', 'Restore modal must list available archive batches');
    shadow.querySelector('[data-testid="prism-sys-prepare-restore"]').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(repoCalls.some((c) => c.action === 'prepare-restore' && c.payload?.batchName === 'batch-20261204'));
    // Close restore modal cleanly before testing uninstall modal
    const restoreModalBtns = shadow.querySelector('.dock-modal-card')?.querySelectorAll('button') || [];
    restoreModalBtns.find((b) => !b.classList.contains('is-primary') && !b.classList.contains('is-danger') && b.getAttribute('data-testid') !== 'prism-sys-prepare-restore')?.click();

    // About uninstall modal with purgeData checkbox
    mainEl.querySelector('[data-dock-action="uninstall-plugin"]').click();
    await new Promise((r) => setTimeout(r, 15));
    const purgeCb = shadow.querySelector('[data-testid="prism-uninstall-purge-checkbox"]');
    assert.ok(purgeCb, 'Uninstall modal must render purgeData checkbox');
    purgeCb.checked = true;
    const confirmDangerBtn = shadow.querySelector('.dock-modal-card')?.querySelector('.is-danger');
    assert.ok(confirmDangerBtn, 'Uninstall modal must render danger confirm button');
    confirmDangerBtn.click();
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(repoCalls.some((c) => c.action === 'uninstall' && c.payload?.confirm === true && c.payload?.purgeData === true));

    // C) Appearance: 3 Scene Presets (ultra / focus / eco)
    dock.switchTab('appearance');
    mainEl.querySelector('[data-testid="prism-dock-preset-eco"]').click();
    assert.equal(dock.getState().config.motionLevel, 'off');
    assert.equal(dock.getState().config.targetFps, '60');
    assert.equal(dock.getState().config.ambientIntensity, '0');
    assert.equal(dock.getState().config.smoothCaret, false);

    // C1b) Appearance: batterySaver binary switch defaults to 'off' and toggles 'off' <-> 'on'
    const batteryRow = mainEl.querySelector('[data-prism-control="batterySaver"]');
    assert.ok(batteryRow, 'Appearance tab must render batterySaver switch row');
    const batterySw = batteryRow.querySelector('[role="switch"]');
    assert.ok(batterySw, 'batterySaver row must contain a switch control');
    assert.equal(batterySw.getAttribute('aria-checked'), 'false', 'batterySaver must default to off');
    batterySw.click();
    assert.equal(dock.getState().config.batterySaver, 'on', 'Clicking batterySaver switch must patch batterySaver=on');
    batterySw.click();
    assert.equal(dock.getState().config.batterySaver, 'off', 'Clicking batterySaver switch again must patch batterySaver=off');

    // C2) Workspace -> Models & Input -> Interaction & Reading: inlineDiff & strictInputFocus binary switches toggle 'on' <-> 'off'
    dock.switchTab('workspace', 'models');
    await new Promise((r) => setTimeout(r, 20));
    const inlineDiffRow = mainEl.querySelector('[data-prism-key="inlineDiff"]');
    assert.ok(inlineDiffRow, 'Workspace models subtab must render inlineDiff switch row');
    const inlineDiffSw = inlineDiffRow.querySelector('[role="switch"]');
    assert.ok(inlineDiffSw, 'inlineDiff row must contain a switch control');
    assert.equal(inlineDiffSw.getAttribute('aria-checked'), 'true', 'inlineDiff must default to on');
    inlineDiffSw.click();
    assert.equal(dock.getState().config.inlineDiff, 'off', 'Clicking inlineDiff switch must patch inlineDiff=off');
    inlineDiffSw.click();
    assert.equal(dock.getState().config.inlineDiff, 'on', 'Clicking inlineDiff switch again must patch inlineDiff=on');

    const strictFocusRow = mainEl.querySelector('[data-prism-key="strictInputFocus"]');
    assert.ok(strictFocusRow, 'Workspace models subtab must render strictInputFocus switch row');
    const strictFocusSw = strictFocusRow.querySelector('[role="switch"]');
    assert.ok(strictFocusSw, 'strictInputFocus row must contain a switch control');
    assert.equal(strictFocusSw.getAttribute('aria-checked'), 'true', 'strictInputFocus must default to on');
    strictFocusSw.click();
    assert.equal(dock.getState().config.strictInputFocus, 'off', 'Clicking strictInputFocus switch must patch strictInputFocus=off');
    strictFocusSw.click();
    assert.equal(dock.getState().config.strictInputFocus, 'on', 'Clicking strictInputFocus switch again must patch strictInputFocus=on');

    // D) Topbar search direct routing for all 7 new search keywords + inlineDiff + strictInputFocus
    const searchInp = shadow.querySelector('.dock-search-input');
    const searchTargets = [
      ['工具调用翻译', 'ai', ''],
      ['会话标题翻译', 'ai', ''],
      ['翻译缓存', 'ai', ''],
      ['GOMEMLIMIT', 'system', 'general'],
      ['language server', 'system', 'general'],
      ['还原归档', 'system', 'general'],
      ['场景预设', 'appearance', ''],
      ['离电自动省电', 'appearance', ''],
      ['主题套件', 'themes', ''],
      ['行内差异预览', 'workspace', 'models'],
      ['输入框防自动抢焦点', 'workspace', 'models'],
    ];
    for (const [qStr, expTab, expSub] of searchTargets) {
      searchInp.value = qStr;
      searchInp.dispatchEvent({ type: 'input', target: searchInp });
      await new Promise((r) => setTimeout(r, 80));
      const card = mainEl.querySelectorAll('.dock-search-card').find((n) => n.getAttribute('data-search-tab') === expTab);
      assert.ok(card, `Search "${qStr}" must find result under tab "${expTab}"`);
      card.__agRunSearch();
      assert.equal(dock.getState().activeTab, expTab, `Search "${qStr}" must navigate to "${expTab}"`);
      if (expSub) assert.equal(dock.getState().activeSubtab, expSub, `Search "${qStr}" must navigate to subtab "${expSub}"`);
    }

    dock.destroy();
  } finally {
    cleanup();
  }
});
