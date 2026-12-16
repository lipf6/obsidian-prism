import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import {
  STORAGE_GUARD_ROOT_ID,
  STORAGE_GUARD_STYLE_ID,
  STORAGE_GUARD_LOCALES,
  normalizeGuardLocale,
  getStorageGuardLocaleStrings,
  buildStorageGuardBannerExpression,
  buildStorageGuardDismissExpression,
} from '../sidecars/daemon/storage-guard-ui.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const HANZI_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const NON_CJK_LOCALES = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];

function createMiniDom() {
  const mkEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const cls = new Set();
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id: '',
      _text: '',
      children: [],
      parentElement: null,
      parentNode: null,
      hidden: false,
      disabled: false,
      checked: false,
      value: '',
      lang: '',
      dataset: {},
      style: {},
      focused: false,
      dispatched: [],
      get className() { return [...cls].join(' '); },
      set className(v) { cls.clear(); for (const c of String(v || '').split(/\s+/).filter(Boolean)) cls.add(c); },
      get textContent() { return el.children.length ? el._text + el.children.map((c) => c.textContent).join('') : el._text; },
      set textContent(v) { el._text = String(v ?? ''); el.children.length = 0; },
      classList: {
        add: (...a) => a.forEach((c) => c && cls.add(c)),
        remove: (...a) => a.forEach((c) => cls.delete(c)),
        contains: (c) => cls.has(c),
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') el.id = String(v);
        if (k === 'lang') el.lang = String(v);
        if (k === 'hidden') el.hidden = true;
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      hasAttribute: (k) => attrs.has(k),
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'hidden') el.hidden = false;
      },
      appendChild(c) {
        if (c.parentElement) c.remove();
        c.parentElement = el;
        c.parentNode = el;
        el.children.push(c);
        return c;
      },
      removeChild(c) {
        const i = el.children.indexOf(c);
        if (i >= 0) el.children.splice(i, 1);
        c.parentElement = null;
        c.parentNode = null;
        return c;
      },
      remove() { if (el.parentElement) el.parentElement.removeChild(el); },
      closest(sel) {
        let cur = el;
        while (cur) {
          if (matches(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children) {
            if (matches(c, sel)) out.push(c);
            walk(c);
          }
        };
        walk(el);
        return out;
      },
      querySelector: (sel) => el.querySelectorAll(sel)[0] || null,
      addEventListener(t, fn) {
        if (!listeners.has(t)) listeners.set(t, []);
        listeners.get(t).push(fn);
      },
      click() {
        if (el.disabled) return;
        for (const fn of listeners.get('click') || []) fn({ stopPropagation() {}, preventDefault() {} });
      },
      focus() { el.focused = true; },
      dispatchEvent(ev) { el.dispatched.push(ev); return true; },
    };
    return el;
  };

  const matchSimple = (el, raw) => {
    let rest = raw.trim();
    if (!rest) return false;
    if (rest.startsWith('#')) return el.id === rest.slice(1);
    const tm = rest.match(/^[a-zA-Z0-9-]+/);
    if (tm) {
      if (el.tagName !== tm[0].toUpperCase()) return false;
      rest = rest.slice(tm[0].length);
    }
    for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      if (!el.classList.contains(m[1])) return false;
    }
    for (const m of rest.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
      if (!el.hasAttribute(m[1])) return false;
      if (m[2] !== undefined && el.getAttribute(m[1]) !== m[2]) return false;
    }
    return true;
  };

  const matches = (el, selList) =>
    String(selList || '').split(',').some((raw) => {
      const parts = raw.trim().split(/\s+/).filter(Boolean);
      if (!parts.length || !matchSimple(el, parts[parts.length - 1])) return false;
      let cur = el.parentElement;
      for (let i = parts.length - 2; i >= 0; i -= 1) {
        while (cur && !matchSimple(cur, parts[i])) cur = cur.parentElement;
        if (!cur) return false;
        cur = cur.parentElement;
      }
      return true;
    });

  const doc = {
    documentElement: mkEl('html'),
    head: mkEl('head'),
    body: mkEl('body'),
    createElement: (t) => mkEl(t),
    getElementById: (id) => doc.documentElement.querySelector('#' + id),
    querySelectorAll: (s) => doc.documentElement.querySelectorAll(s),
    querySelector: (s) => doc.documentElement.querySelector(s),
  };
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  return { doc, mkEl };
}

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

test('storage-guard-ui: mounts 3-tier pressure levels, glanceable metrics, and preserves legacy compatibility', () => {
  for (const [inputLevel, expectedLevel, expectedBadge] of [
    [undefined, '1', '注意'],
    [0, '1', '注意'],
    [1, '1', '注意'],
    [2, '2', '警戒'],
    [3, '3', '危急'],
    [9, '3', '危急'],
  ]) {
    const { doc } = createMiniDom();
    const expr = buildStorageGuardBannerExpression({
      lang: 'zh-CN',
      memoryPressureLevel: inputLevel,
      metrics: {
        conversationsMb: 5120,
        brainMb: 20172,
        osFreeMb: 2150,
        lsMemoryMb: 1843,
        agyFamilyMb: 6200,
      },
      actions: {
        showGomemlimitPreset: true,
        gomemlimitRecommended: '2GiB',
        showCompactAction: true,
        showFlushCacheAction: true,
        includeBrainDefault: true,
      },
      copy: { title: '内存与对话库守卫' },
    });
    const res = vm.runInNewContext(expr, { document: doc, window: {} });
    assert.equal(res.mounted, true);
    assert.equal(res.level, Number(expectedLevel));
    const root = doc.getElementById(STORAGE_GUARD_ROOT_ID);
    assert.ok(root);
    assert.equal(root.getAttribute('data-level'), expectedLevel);
    assert.equal(root.getAttribute('data-ag-owned'), '1');
    assert.equal(root.getAttribute('translate'), 'no');
    assert.equal(root.getAttribute('data-no-translate'), 'true');
    assert.equal(root.getAttribute('data-ag-localization-skip'), 'true');
    assert.equal(root.getAttribute('data-agy-no-translate'), 'true');
    assert.equal(root.getAttribute('data-antigravity-zh-skip'), '1');
    assert.equal(root.hasAttribute('data-ag-no-i18n'), true);

    const badge = root.querySelector('.ag-sg-badge');
    assert.ok(badge && badge.textContent.includes(expectedBadge));

    // Metrics capped cleanly at 4 chips with exact formatting and warn highlights
    const chips = root.querySelectorAll('.ag-sg-chip');
    assert.equal(chips.length, 4);
    assert.equal(root.querySelector('[data-ag-sg-metric="db"] .ag-sg-chip-v').textContent, '5.0 GB');
    assert.equal(root.querySelector('[data-ag-sg-metric="db"]').getAttribute('data-warn'), '1');
    assert.equal(root.querySelector('[data-ag-sg-metric="brain"] .ag-sg-chip-v').textContent, '19.7 GB');
    assert.equal(root.querySelector('[data-ag-sg-metric="brain"]').getAttribute('data-warn'), '1');
    assert.equal(root.querySelector('[data-ag-sg-metric="free-ram"] .ag-sg-chip-v').textContent, '2.1 GB');
    assert.equal(root.querySelector('[data-ag-sg-metric="free-ram"]').getAttribute('data-warn'), '1');
    assert.equal(root.querySelector('[data-ag-sg-metric="ls"] .ag-sg-chip-v').textContent, '1.8 GB');
    assert.equal(root.querySelector('[data-ag-sg-metric="ls"]').getAttribute('data-warn'), null);

    // Dismiss helper cleans up both root and style
    const dismiss = vm.runInNewContext(buildStorageGuardDismissExpression(), { document: doc, window: {} });
    assert.equal(dismiss.dismissed, true);
    assert.equal(doc.getElementById(STORAGE_GUARD_ROOT_ID), null);
    assert.equal(doc.getElementById(STORAGE_GUARD_STYLE_ID), null);
  }

  // Legacy caller with minimal payload (no lang, no metrics, no actions) still works identically
  const { doc: legacyDoc } = createMiniDom();
  const legacyExpr = buildStorageGuardBannerExpression({
    autoArchiveOnExit: false,
    copy: { title: 'Legacy Guard', summary: 'DB 2.8 GB' },
  });
  const legacyRes = vm.runInNewContext(legacyExpr, { document: legacyDoc, window: {} });
  assert.equal(legacyRes.mounted, true);
  assert.equal(legacyRes.level, 1);
  assert.equal(legacyDoc.getElementById(STORAGE_GUARD_ROOT_ID).querySelector('[data-ag-sg-metrics="1"]'), null);
  assert.equal(legacyDoc.getElementById(STORAGE_GUARD_ROOT_ID).querySelector('[data-ag-sg-quick="1"]'), null);
});

test('storage-guard-ui: confirm card forwards includeBrain toggle and surfaces WATCHER_HANDOFF_UNCLAIMED honestly', async () => {
  const { doc } = createMiniDom();
  const calls = [];
  let nextReply = { ok: false, code: 'WATCHER_HANDOFF_UNCLAIMED' };
  const sandbox = {
    document: doc,
    window: {
      __agPrismRepoBridge: async (payload) => {
        calls.push({ ...payload });
        return nextReply;
      },
    },
  };
  const expr = buildStorageGuardBannerExpression({
    lang: 'zh-CN',
    memoryPressureLevel: 2,
    actions: { includeBrainDefault: true },
    copy: {},
  });
  vm.runInNewContext(expr, sandbox);
  const root = doc.getElementById(STORAGE_GUARD_ROOT_ID);
  const confirmBox = root.querySelector('[data-ag-sg-confirm-box="1"]');
  const openBtn = root.querySelector('[data-ag-sg-action="open-confirm"]');
  const confirmBtn = root.querySelector('[data-ag-sg-action="confirm-archive-restart"]');
  const chkBrain = root.querySelector('[data-ag-sg-option="include-brain"]');
  const statusEl = root.querySelector('.ag-sg-status');

  assert.equal(confirmBox.hidden, true);
  assert.equal(chkBrain.checked, true);
  openBtn.click();
  assert.equal(confirmBox.hidden, false);

  // 1) WATCHER_HANDOFF_UNCLAIMED must NEVER pretend success; must re-enable controls and show err tone
  confirmBtn.click();
  await flushMicrotasks();
  assert.deepEqual(calls[0], { action: 'archive-and-restart', confirm: true, includeBrain: true });
  assert.equal(statusEl.getAttribute('data-tone'), 'err');
  assert.ok(statusEl.textContent.includes('Watcher'), 'Expected clear Watcher guidance in error status');
  assert.equal(confirmBtn.disabled, false);
  assert.equal(openBtn.disabled, false);
  assert.equal(chkBrain.disabled, false);

  // 2) Uncheck includeBrain -> forwards includeBrain: false, and on ok: true shows ok tone
  chkBrain.checked = false;
  nextReply = { ok: true, scheduled: true };
  confirmBtn.click();
  await flushMicrotasks();
  assert.deepEqual(calls[1], { action: 'archive-and-restart', confirm: true, includeBrain: false });
  assert.equal(statusEl.getAttribute('data-tone'), 'ok');
  assert.equal(confirmBtn.disabled, true);
});

test('storage-guard-ui: GOMEMLIMIT preset, flush-cache RSS reporting, and safe /compact prefill without force-send', async () => {
  const { doc, mkEl } = createMiniDom();
  const rpcCalls = [];
  const sentClicks = [];

  // Mount a main composer box + send button (send button must NEVER be clicked by /compact)
  const composerBox = mkEl('div');
  composerBox.setAttribute('data-testid', 'agent-input-box');
  const editor = mkEl('div');
  editor.setAttribute('contenteditable', 'true');
  const sendBtn = mkEl('button');
  sendBtn.setAttribute('data-testid', 'input-send-button');
  sendBtn.addEventListener('click', () => sentClicks.push(true));
  composerBox.appendChild(editor);
  composerBox.appendChild(sendBtn);
  doc.body.appendChild(composerBox);

  // Also mount a side-panel editor that must be ignored
  const sidePanel = mkEl('div');
  sidePanel.setAttribute('data-testid', 'side-question-panel');
  const sideEditor = mkEl('textarea');
  sidePanel.appendChild(sideEditor);
  doc.body.appendChild(sidePanel);

  const sandbox = {
    document: doc,
    Event: class MockEvent { constructor(type, init) { this.type = type; this.bubbles = Boolean(init?.bubbles); } },
    window: {
      __agPrismRepoBridge: async (payload) => {
        rpcCalls.push({ ...payload });
        if (payload.action === 'gomemlimit-apply') return { ok: true, value: payload.value };
        if (payload.action === 'memory-flush-cache') return { ok: true, beforeRssMb: 184, afterRssMb: 122 };
        return { ok: true };
      },
    },
  };

  // Unsafe gomemlimitRecommended must be sanitized back to 2GiB
  const expr = buildStorageGuardBannerExpression({
    lang: 'zh-CN',
    memoryPressureLevel: 3,
    actions: {
      showGomemlimitPreset: true,
      gomemlimitRecommended: '2GiB; calc',
      showFlushCacheAction: true,
      showCompactAction: true,
    },
    copy: {},
  });
  vm.runInNewContext(expr, sandbox);
  const root = doc.getElementById(STORAGE_GUARD_ROOT_ID);
  const statusEl = root.querySelector('.ag-sg-status');

  // 1) GOMEMLIMIT preset
  const btnGomem = root.querySelector('[data-ag-sg-action="apply-gomemlimit"]');
  assert.ok(btnGomem.textContent.includes('2GiB'));
  btnGomem.click();
  await flushMicrotasks();
  assert.deepEqual(rpcCalls[0], { action: 'gomemlimit-apply', value: '2GiB' });
  assert.equal(btnGomem.disabled, true);
  assert.ok(btnGomem.textContent.includes('2GiB'));
  assert.equal(statusEl.getAttribute('data-tone'), 'ok');
  assert.ok(statusEl.textContent.includes('下次重启生效'));

  // 2) Flush plugin cache reports before -> after MB
  const btnFlush = root.querySelector('[data-ag-sg-action="flush-cache"]');
  btnFlush.click();
  await flushMicrotasks();
  assert.deepEqual(rpcCalls[1], { action: 'memory-flush-cache' });
  assert.equal(statusEl.getAttribute('data-tone'), 'ok');
  assert.ok(statusEl.textContent.includes('184 MB') && statusEl.textContent.includes('122 MB') && statusEl.textContent.includes('-62 MB'));

  // 3) /compact gently fills empty main composer, NEVER clicks send
  const btnCompact = root.querySelector('[data-ag-sg-action="guide-compact"]');
  btnCompact.click();
  assert.equal(editor.textContent, '/compact');
  assert.equal(editor.focused, true);
  assert.equal(editor.dispatched.length, 1);
  assert.equal(sentClicks.length, 0, '/compact quick action must NEVER auto-send');
  assert.equal(sideEditor.value, '', 'Side-panel editor must never be touched');
  assert.equal(statusEl.getAttribute('data-tone'), 'ok');

  // 4) Existing user draft MUST be preserved untouched
  editor.textContent = 'user work in progress';
  btnCompact.click();
  assert.equal(editor.textContent, 'user work in progress');
  assert.equal(sentClicks.length, 0);
  assert.ok(statusEl.textContent.includes('草稿'));

  // 5) Busy DOM blocks /compact
  const stopBtn = mkEl('button');
  stopBtn.setAttribute('data-testid', 'stop-generation-button');
  doc.body.appendChild(stopBtn);
  editor.textContent = '';
  btnCompact.click();
  assert.equal(editor.textContent, '');
  assert.equal(statusEl.getAttribute('data-tone'), 'err');
});

test('storage-guard-ui: 11-locale completeness, 0 Hanzi in non-CJK locales, and DOM/copy locale inference', () => {
  assert.equal(STORAGE_GUARD_LOCALES.length, 11);
  assert.equal(normalizeGuardLocale('yue-HK'), 'zh-CN');
  assert.equal(normalizeGuardLocale('zh-Hant-TW'), 'zh-TW');
  assert.equal(normalizeGuardLocale('tr-TR'), 'tr');
  assert.equal(normalizeGuardLocale('vi-VN'), 'vi');
  assert.equal(normalizeGuardLocale('pt-BR'), 'pt-BR');

  const refKeys = Object.keys(getStorageGuardLocaleStrings('en'));
  for (const loc of STORAGE_GUARD_LOCALES) {
    const dict = getStorageGuardLocaleStrings(loc);
    assert.deepEqual(Object.keys(dict), refKeys, `Locale ${loc} key parity mismatch`);
    for (const [key, val] of Object.entries(dict)) {
      assert.ok(typeof val === 'string' && val.trim().length > 0, `${loc}.${key} must be non-empty`);
      assert.equal(/八方旅人|octopath/i.test(val), false, `${loc}.${key} contains forbidden term`);
      if (NON_CJK_LOCALES.includes(loc)) {
        assert.equal(HANZI_RE.test(val), false, `Non-CJK locale ${loc}.${key} must contain 0 Hanzi (got: ${val})`);
      }
    }
  }

  // Infer from dataset.agCsLang (without data-ag-cs-lang literal in expression!)
  const { doc: jaDoc } = createMiniDom();
  jaDoc.documentElement.dataset.agCsLang = 'ja-JP';
  const autoExpr = buildStorageGuardBannerExpression({ memoryPressureLevel: 2, actions: { showCompactAction: true } });
  assert.equal(autoExpr.includes('data-ag-cs-lang'), false, 'Generated banner expression must not contain raw data-ag-cs-lang literal');
  const jaRes = vm.runInNewContext(autoExpr, { document: jaDoc, window: {} });
  assert.equal(jaRes.lang, 'ja');
  assert.equal(jaDoc.getElementById(STORAGE_GUARD_ROOT_ID).querySelector('.ag-sg-badge').textContent, '警戒');

  // Infer from copy text when DOM lang is absent
  const { doc: twDoc } = createMiniDom();
  const twExpr = buildStorageGuardBannerExpression({ copy: { title: '記憶體與對話庫守衛' } });
  const twRes = vm.runInNewContext(twExpr, { document: twDoc, window: {} });
  assert.equal(twRes.lang, 'zh-TW');
});

test('storage-guard-ui: static hygiene (<= 40 KB, <= 800 lines, 0 BOM/CRLF, 0 innerHTML, 100% ASCII CSS, dark/light/alabaster)', () => {
  const filePath = path.join(ROOT, 'sidecars', 'daemon', 'storage-guard-ui.mjs');
  const buf = fs.readFileSync(filePath);
  const src = buf.toString('utf8');
  const lineCount = src.split('\n').length;

  assert.ok(buf.length <= 40960, `storage-guard-ui.mjs must stay <= 40960 B (got ${buf.length})`);
  assert.ok(lineCount <= 800, `storage-guard-ui.mjs must stay <= 800 lines (got ${lineCount})`);
  assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, 'Must have 0 UTF-8 BOM');
  assert.equal(buf.includes(0x0d), false, 'Must use LF line endings only');
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/i.test(src), false, 'Must never use innerHTML');
  assert.equal(/:has\s*\(/.test(src), false, 'Must never use :has()');
  assert.equal(src.includes('html:not(.dark)'), false, 'Must never use html:not(.dark)');
  assert.equal(/steps\s*\(/.test(src), false, 'Must never use steps()');

  // Verify injected stylesheet CSS is 100% ASCII and supports dark, light, alabaster, and L1/L2/L3
  const { doc } = createMiniDom();
  vm.runInNewContext(buildStorageGuardBannerExpression({ lang: 'en', memoryPressureLevel: 3 }), { document: doc, window: {} });
  const css = doc.getElementById(STORAGE_GUARD_STYLE_ID)?.textContent || '';
  assert.ok(css.length > 0);
  assert.equal(/^[\x20-\x7e]+$/.test(css), true, 'Injected CSS must be 100% ASCII');
  assert.ok(css.includes('[data-level="2"]') && css.includes('[data-level="3"]'));
  assert.ok(css.includes('html[data-ag-cs-theme="light"]'));
  assert.ok(css.includes('html[data-ag-cs-light-preset="alabaster"][data-ag-cs-theme="light"]'));
  assert.ok(css.includes('html[data-ag-cs-palette="warm"]'));
});

test('storage-guard-ui: snooze-24h uses storage-guard-snooze without false dismissal and flush-cache reports busy/beforeMb/freedMb honestly', async () => {
  const { doc } = createMiniDom();
  const calls = [];
  let snoozeReply = { ok: false, error: 'persist_failed' };
  let flushReply = { ok: true, released: false, busy: true, beforeMb: 180, afterMb: 180, freedMb: 0 };
  const sandbox = {
    document: doc,
    window: {
      __agPrismRepoBridge: async (payload) => {
        calls.push({ ...payload });
        if (payload.action === 'storage-guard-snooze') return snoozeReply;
        if (payload.action === 'memory-flush-cache') return flushReply;
        return { ok: true };
      },
    },
  };
  const expr = buildStorageGuardBannerExpression({
    lang: 'zh-CN',
    memoryPressureLevel: 2,
    actions: { showFlushCacheAction: true },
    copy: {},
  });
  vm.runInNewContext(expr, sandbox);
  const root = doc.getElementById(STORAGE_GUARD_ROOT_ID);
  const statusEl = root.querySelector('.ag-sg-status');
  const btnFlush = root.querySelector('[data-ag-sg-action="flush-cache"]');
  const btnSnooze = root.querySelector('[data-ag-sg-action="snooze-24h"]');

  // 1) flush-cache busy / released:false must NOT fake ok tone or "已释放"
  btnFlush.click();
  await flushMicrotasks();
  assert.deepEqual(calls[0], { action: 'memory-flush-cache' });
  assert.equal(statusEl.getAttribute('data-tone'), null);
  assert.ok(statusEl.textContent.includes('遥测采集中'));
  assert.equal(statusEl.textContent.includes('已释放'), false);

  // 2) flush-cache with beforeMb/afterMb/freedMb reports accurately with ok tone
  flushReply = { ok: true, released: true, busy: false, beforeMb: 210, afterMb: 162, freedMb: 48 };
  btnFlush.click();
  await flushMicrotasks();
  assert.equal(statusEl.getAttribute('data-tone'), 'ok');
  assert.ok(statusEl.textContent.includes('210 MB') && statusEl.textContent.includes('162 MB') && statusEl.textContent.includes('-48 MB'));

  // 3) snooze failure keeps banner open, re-enables button, shows err status
  btnSnooze.click();
  await flushMicrotasks();
  assert.deepEqual(calls[2], { action: 'storage-guard-snooze', hours: 24 });
  assert.ok(doc.getElementById(STORAGE_GUARD_ROOT_ID), 'Banner must remain mounted when snooze RPC fails');
  assert.equal(btnSnooze.disabled, false);
  assert.equal(statusEl.getAttribute('data-tone'), 'err');
  assert.ok(statusEl.textContent.includes('persist_failed'));

  // 4) snooze timeout keeps banner open with localized timeout message
  snoozeReply = { timeout: true };
  btnSnooze.click();
  await flushMicrotasks();
  assert.ok(doc.getElementById(STORAGE_GUARD_ROOT_ID), 'Banner must remain mounted on snooze timeout');
  assert.equal(btnSnooze.disabled, false);
  assert.equal(statusEl.getAttribute('data-tone'), 'err');
  assert.ok(statusEl.textContent.includes('超时'));

  // 5) snooze ok:true cleanly removes banner
  snoozeReply = { ok: true };
  btnSnooze.click();
  await flushMicrotasks();
  assert.equal(doc.getElementById(STORAGE_GUARD_ROOT_ID), null, 'Banner should dismiss once snooze RPC confirms ok:true');
});

test('B7-11 Opt 1B: listArchiveBatchesAsync, saveCatalogIndexAsync & handleStorageAction async parity', async (t) => {
  const os = await import('node:os');
  const arch = await import('../sidecars/daemon/conversation-archive.mjs');
  const { handleStorageAction } = await import('../src/daemon/storage-guard-actions.mjs');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-arch-async-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const convDir = path.join(tmp, 'conversations');
  const chapDir = path.join(tmp, 'chapter_titles');
  const archiveDir = path.join(tmp, 'conversations_archive');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(chapDir, { recursive: true });
  fs.mkdirSync(archiveDir, { recursive: true });

  const idMain = '11111111-1111-4111-8111-111111111111';
  const idSub = '22222222-2222-4222-8222-222222222222';
  fs.writeFileSync(path.join(chapDir, `${idMain}.json`), '{}', 'utf8');
  fs.writeFileSync(path.join(convDir, `${idMain}.db`), 'x'.repeat(1024), 'utf8');

  const batch1 = path.join(archiveDir, 'batch-2026-01-01T00-00-00-abcd1234');
  const batch2 = path.join(archiveDir, 'batch-2026-01-02T00-00-00-ef015678');
  fs.mkdirSync(batch1, { recursive: true });
  fs.mkdirSync(batch2, { recursive: true });
  fs.writeFileSync(path.join(batch1, 'manifest.json'), JSON.stringify({
    schema: 1, status: 'completed', createdAt: '2026-01-01T00:00:00Z', mode: 'subagents', movedCount: 3, movedMb: 12.5,
  }), 'utf8');
  fs.writeFileSync(path.join(batch2, `${idSub}.db`), 'y'.repeat(2048), 'utf8');

  const syncBatches = arch.listArchiveBatches(archiveDir);
  const asyncBatches = await arch.listArchiveBatchesAsync(archiveDir);
  assert.deepEqual(asyncBatches, syncBatches, 'listArchiveBatchesAsync must match sync listArchiveBatches');

  await arch.saveCatalogIndexAsync(archiveDir, { [idSub]: { parentConversationId: idMain, title: 'child' } });
  const loadedSync = arch.loadCatalogIndex(archiveDir);
  const loadedAsync = await arch.loadCatalogIndexAsync(archiveDir);
  assert.deepEqual(loadedAsync, loadedSync, 'saveCatalogIndexAsync/loadCatalogIndexAsync must match sync');
  assert.equal(loadedAsync.entries[idSub].subagent, true);

  const upd = {
    rootDir: ROOT,
    getCdp: () => ({ readConfig: () => ({ language: 'en' }) }),
    getSessions: () => new Map(),
    invalidateStorageHealthCache() {},
    telemetry: {
      getDiscoveredSubagents: () => new Map([[idMain, {}], [idSub, { parentId: idMain }]]),
      getStoreSessions: () => new Map(),
      getWarmReaderSummaries: () => null,
      rememberDiscoveredSubagentList() {},
    },
  };
  const health = await handleStorageAction(upd, 'storage-health', { convDir, archiveDir, lsMemoryMb: 128 });
  assert.equal(health.ok, true);
  assert.equal(health.batchesCount, 2);
  const prepRestore = await handleStorageAction(upd, 'prepare-restore', { convDir, archiveDir });
  assert.equal(prepRestore.ok, true);
  assert.equal(prepRestore.batches.length, 2);
});

test('P1-5 regression: concurrent saveCatalogIndexAsync + scanConversationStorageAsync serialize writes and preserve protectedMain & RUNNING union', async (t) => {
  const os = await import('node:os');
  const arch = await import('../sidecars/daemon/conversation-archive.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-arch-p1-5-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const convDir = path.join(tmp, 'conversations');
  const archiveDir = path.join(tmp, 'conversations_archive');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(archiveDir, { recursive: true });

  const idMainProt = 'aaaa1111-1111-4111-8111-111111111111';
  const idRunning = 'bbbb2222-2222-4222-8222-222222222222';
  const idSubOld = 'cccc3333-3333-4333-8333-333333333333';
  const oldTs = Date.now() - 30 * 86400000;
  for (const id of [idMainProt, idRunning, idSubOld]) {
    const p = path.join(convDir, `${id}.db`);
    fs.writeFileSync(p, 'z'.repeat(2048), 'utf8');
    fs.utimesSync(p, new Date(oldTs), new Date(oldTs));
  }

  const sumsA = {
    [idMainProt]: { lastModifiedTime: oldTs, status: 'IDLE', title: 'Pinned main' },
    [idRunning]: { lastModifiedTime: 2000, status: 'CASCADE_RUN_STATUS_RUNNING', title: 'Live running' },
  };
  const sumsB = {
    [idMainProt]: { lastModifiedTime: oldTs, status: 'IDLE', title: 'Pinned main' },
    [idRunning]: { lastModifiedTime: 1000, status: 'CASCADE_RUN_STATUS_COMPLETED', title: 'Stale non-running snapshot' },
    [idSubOld]: { parentConversationId: idMainProt, lastModifiedTime: oldTs, title: 'Old subagent' },
  };

  // Race two overlapping catalog refreshes (different protectedMain & newer RUNNING vs older stale COMPLETED) + scanConversationStorageAsync
  const [resA, resB, scan] = await Promise.all([
    arch.saveCatalogIndexAsync(archiveDir, sumsA, { mergeExisting: true, extraSignals: { protectedMainIds: [idMainProt] } }),
    arch.saveCatalogIndexAsync(archiveDir, sumsB, { mergeExisting: true }),
    arch.scanConversationStorageAsync({ convDir, archiveDir, mainMaxAgeDays: 1, keepRecentMain: 0 }),
  ]);

  assert.equal(resA.entries[idMainProt].protectedMain, true);
  assert.equal(resB.entries[idMainProt].protectedMain, true, 'Second serialized write must keep protectedMain union');
  assert.equal(resB.entries[idRunning].status, 'CASCADE_RUN_STATUS_RUNNING', 'Older stale COMPLETED snapshot must NOT overwrite newer RUNNING entry');
  assert.equal(scan.archivableOldMain.some((x) => x.id === idMainProt || x.id === idRunning), false, 'scan must wait for queued catalog writes and protect both protectedMain and RUNNING conversations');
  assert.equal(scan.archivableSubagents.some((x) => x.id === idSubOld), true);
});
