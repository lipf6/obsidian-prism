import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const I18N_PATH = path.join(ROOT, 'vendor', 'context-menu', 'context-menu-i18n.js');
const SHARE_PATH = path.join(ROOT, 'vendor', 'context-menu', 'context-menu-share-card.js');
const ACTIONS_PATH = path.join(ROOT, 'vendor', 'context-menu', 'context-menu-actions.js');
const STYLES_PATH = path.join(ROOT, 'vendor', 'context-menu', 'context-menu-styles.js');
const ZONES_PATH = path.join(ROOT, 'vendor', 'context-menu', 'context-menu-zones.js');

function makeNode(tag, attrs = {}, text = '') {
  const children = [];
  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    attrs: { ...attrs },
    children,
    parentNode: null,
    textContent: text,
    ...(String(tag || '').toUpperCase() === 'TEXTAREA' || String(tag || '').toUpperCase() === 'INPUT' ? { value: attrs.value ?? '' } : {}),
    ownerDocument: null,
    get className() { return String(this.attrs.class || ''); },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    hasAttribute(k) { return k in this.attrs; },
    appendChild(ch) { ch.parentNode = this; if (!ch.ownerDocument) ch.ownerDocument = this.ownerDocument; children.push(ch); return ch; },
    matches(sel) { return matchAny(this, sel); },
    closest(sel) {
      for (let cur = this; cur; cur = cur.parentNode) {
        if (matchAny(cur, sel)) return cur;
      }
      return null;
    },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (matchAny(c, sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    },
    click() { this.clicked = (this.clicked || 0) + 1; },
  };
  return el;
}

function splitTopLevelCommas(sel) {
  return String(sel || '').split(',').map((s) => s.trim()).filter(Boolean);
}

function matchSimple(el, part) {
  if (!el || !part) return false;
  let rest = part.trim();
  if (rest.startsWith('pre code')) return el.tagName === 'CODE' && el.parentNode?.tagName === 'PRE';
  const tagM = rest.match(/^([a-z0-9]+)/i);
  if (tagM) {
    if (el.tagName !== tagM[1].toUpperCase()) return false;
    rest = rest.slice(tagM[1].length);
  }
  while (rest.length > 0) {
    if (rest.startsWith('#')) {
      const m = rest.match(/^#((?:\\.|[a-zA-Z0-9_-])+)/);
      if (!m) return false;
      const id = m[1].replace(/\\(.)/g, '$1');
      if (el.getAttribute('id') !== id) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('.')) {
      const m = rest.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m) return false;
      const cls = el.className.split(/\s+/);
      if (!cls.includes(m[1])) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith(':not(')) {
      const end = rest.indexOf(')');
      if (end < 0) return false;
      const inner = rest.slice(5, end);
      if (matchSimple(el, inner)) return false;
      rest = rest.slice(end + 1);
    } else if (rest.startsWith('[')) {
      const end = rest.indexOf(']');
      if (end < 0) return false;
      const expr = rest.slice(1, end);
      const eq = expr.indexOf('=');
      const startsEq = expr.indexOf('^=');
      if (startsEq >= 0) {
        const k = expr.slice(0, startsEq);
        const v = expr.slice(startsEq + 2).replace(/^["']|["']$/g, '');
        const av = el.getAttribute(k);
        if (!av || !av.startsWith(v)) return false;
      } else if (eq >= 0) {
        const k = expr.slice(0, eq);
        const v = expr.slice(eq + 1).replace(/^["']|["']$/g, '');
        if (el.getAttribute(k) !== v) return false;
      } else {
        if (!el.hasAttribute(expr)) return false;
      }
      rest = rest.slice(end + 1);
    } else {
      return false;
    }
  }
  return true;
}

function matchAny(el, sel) {
  for (const branch of splitTopLevelCommas(sel)) {
    const tokens = branch.split(/\s+/).filter(Boolean);
    if (tokens.length === 1 && matchSimple(el, tokens[0])) return true;
    if (tokens.length === 2 && matchSimple(el, tokens[1])) {
      for (let p = el.parentNode; p; p = p.parentNode) {
        if (matchSimple(p, tokens[0])) return true;
      }
    }
  }
  return false;
}

function makeDoc() {
  const body = makeNode('body', {});
  const root = makeNode('div', { id: 'root' });
  const doc = {
    body,
    documentElement: { lang: 'zh-CN', getAttribute: () => 'zh-CN' },
    querySelector: (sel) => body.querySelector(sel),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    getElementById: (id) => (id === 'root' ? root : body.querySelector('#' + id)),
    getSelection: () => ({ toString: () => '' }),
  };
  body.ownerDocument = doc;
  root.ownerDocument = doc;
  body.appendChild(root);
  return { doc, body, root };
}

function loadZones(extra = {}) {
  const sandbox = { console, setTimeout, clearTimeout, URL, ...extra };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(fs.readFileSync(I18N_PATH, 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(SHARE_PATH, 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(ACTIONS_PATH, 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(ZONES_PATH, 'utf8'), sandbox);
  return sandbox.__agPrismContextMenuZones;
}

test('1. Zones & i18n hygiene + line cap (<=650 lines, 0 innerHTML/DOMParser, 0 CRLF/BOM)', () => {
  const src = fs.readFileSync(ZONES_PATH, 'utf8');
  assert.equal(src.charCodeAt(0) === 0xFEFF, false);
  assert.equal(src.includes('\r\n'), false);
  assert.ok(src.split('\n').length - 1 <= 650, `lines=${src.split('\n').length - 1}`);
  assert.equal(/\b(?:innerHTML|outerHTML|insertAdjacentHTML|DOMParser)\b/.test(src), false);
  assert.equal(/\bspeechSynthesis\b|\bspeakText\b/.test(src), false);
});

test('2. Zone 1 deep-first priority (diff-chip > file-chip > image > code-block > message-bubble)', () => {
  const zones = loadZones();
  const { doc, root } = makeDoc();
  const conv = makeNode('div', { 'data-testid': 'conversation-view', 'data-cascade-id': 'cid-123' });
  const msg = makeNode('div', { 'data-testid': 'assistant-message', 'data-step-index': '4' });
  const code = makeNode('pre', {});
  const codeInner = makeNode('code', { class: 'language-ts' }, 'const x = 1;');
  const img = makeNode('img', { src: 'file:///tmp/shot.png', alt: 'shot' });
  const fileChip = makeNode('span', { 'data-testid': 'entity-pill', 'data-uri': 'file:///repo/a.js' }, 'a.js');
  const diffChip = makeNode('div', { 'data-ag-diff-chip': '1', 'data-ag-diff-uri': 'file:///repo/a.js' });
  const diffInner = makeNode('span', {}, '+3 -1');

  diffChip.appendChild(diffInner);
  code.appendChild(codeInner);
  msg.appendChild(diffChip);
  msg.appendChild(fileChip);
  msg.appendChild(img);
  msg.appendChild(code);
  conv.appendChild(msg);
  root.appendChild(conv);

  // diff-chip inside message-bubble beats message-bubble & file-chip
  fileChip.appendChild(diffChip);
  const cDiff = zones.detectContextZone(diffInner, '', { doc });
  assert.equal(cDiff.zone, 'conversation');
  assert.equal(cDiff.kind, 'diff-chip');
  assert.equal(cDiff.uri, 'file:///repo/a.js');

  const cFile = zones.detectContextZone(fileChip, '', { doc });
  assert.equal(cFile.kind, 'file-chip');

  const cImg = zones.detectContextZone(img, '', { doc });
  assert.equal(cImg.kind, 'image');
  assert.equal(cImg.src, 'file:///tmp/shot.png');

  const cCode = zones.detectContextZone(codeInner, '', { doc });
  assert.equal(cCode.kind, 'code-block');
  assert.equal(cCode.codeLang, 'ts');

  const cMsg = zones.detectContextZone(msg, 'selected phrase', { doc });
  assert.equal(cMsg.kind, 'message-bubble');
  assert.equal(cMsg.selectedText, 'selected phrase');
  assert.equal(cMsg.cascadeId, 'cid-123');
  assert.equal(cMsg.stepIndex, 4);
});

test('3. Zone 2 (sidebar), Zone 3 (composer) & Zone 4 (aux) detection + browser-hole/iframe bypass', () => {
  const zones = loadZones();
  const { doc, body, root } = makeDoc();

  const sb = makeNode('div', { 'data-testid': 'conversation-list-sidebar' });
  const row = makeNode('div', { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'c-sb', 'data-pinned': 'true' }, 'Session A');
  const part = makeNode('div', { class: 'ag-prism-part-section', 'data-ag-partition-id': 'p-1' }, 'Work');
  const proj = makeNode('div', { 'data-sidebar-section-drop-id': 'proj-1', 'data-path': 'C:/repo' }, 'Repo');
  sb.appendChild(row);
  sb.appendChild(part);
  sb.appendChild(proj);

  const compBox = makeNode('div', { 'data-testid': 'agent-input-box' });
  const compEd = makeNode('div', { contenteditable: 'true' }, 'hello draft');
  compBox.appendChild(compEd);

  const auxStrip = makeNode('div', { 'data-side-panel-strip': '1' });
  const auxTab = makeNode('button', { role: 'tab', 'data-tab-id': 'tab-1', title: 'Preview.md' }, 'Preview.md');
  auxStrip.appendChild(auxTab);
  const auxBody = makeNode('div', { 'data-side-panel-body': '1' }, 'Markdown preview body');
  const holeEl = makeNode('div', { 'data-browser-hole': 'true' });
  const iframeEl = makeNode('iframe', { src: 'plugin://ext/view' });

  root.appendChild(sb);
  root.appendChild(compBox);
  root.appendChild(auxStrip);
  root.appendChild(auxBody);
  auxBody.appendChild(holeEl);
  root.appendChild(iframeEl);

  // Zone 2 (sidebar) yields completely to native host context menus / conversation-kebab
  assert.equal(zones.detectContextZone(row, '', { doc }), null);
  assert.equal(zones.detectContextZone(part, '', { doc }), null);
  assert.equal(zones.detectContextZone(proj, '', { doc }), null);

  const cComp = zones.detectContextZone(compEd, 'hello', { doc });
  assert.equal(cComp.zone, 'composer');
  assert.equal(cComp.isLexical, true);
  assert.equal(cComp.hasText, true);

  const cTab = zones.detectContextZone(auxTab, '', { doc });
  assert.equal(cTab.zone, 'aux');
  assert.equal(cTab.kind, 'aux-tab');

  const cPreview = zones.detectContextZone(auxBody, '', { doc });
  assert.equal(cPreview.zone, 'aux');
  assert.equal(cPreview.kind, 'aux-preview');

  // Native browser-hole / iframe pass-through -> null
  assert.equal(zones.detectContextZone(holeEl, '', { doc }), null);
  assert.equal(zones.detectContextZone(iframeEl, '', { doc }), null);

  body.setAttribute('data-has-browser-hole', 'true');
  assert.equal(zones.detectContextZone(auxBody, '', { doc }), null);
  // Aux tabs stay interactive even when body has browser hole
  assert.equal(zones.detectContextZone(auxTab, '', { doc }).kind, 'aux-tab');
});

test('4. buildMenuSpec enforces <=4 quickActions, compact limits & 0 Shift footer across all zones', () => {
  const zones = loadZones();
  const { doc } = makeDoc();
  const sampleCtxs = [
    { zone: 'conversation', kind: 'diff-chip', uri: 'file:///a.js', cascadeId: 'c1', stepIndex: 2, target: doc.body },
    { zone: 'conversation', kind: 'file-chip', uri: 'file:///b.js', cascadeId: 'c1', target: doc.body },
    { zone: 'conversation', kind: 'link', href: 'https://example.com', label: 'Example', target: doc.body },
    { zone: 'conversation', kind: 'image', src: 'file:///img.png', target: doc.body },
    { zone: 'conversation', kind: 'code-block', codeText: 'x=1', codeLang: 'py', target: doc.body },
    { zone: 'conversation', kind: 'message-bubble', messageText: 'hi', turns: [{ role: 'user', text: 'hi' }], cascadeId: 'c1', stepIndex: 1, target: doc.body },
    { zone: 'composer', kind: 'composer', editor: makeNode('textarea', { value: 'abc' }), hasSelection: true, hasText: true, target: doc.body },
    { zone: 'aux', kind: 'aux-tab', tabId: 't1', tabTitle: 'Doc', target: doc.body },
    { zone: 'aux', kind: 'aux-preview', previewText: 'body', target: doc.body },
  ];
  assert.equal(zones.buildMenuSpec({ zone: 'sidebar', kind: 'session-item', cascadeId: 'c1', title: 'S1', target: doc.body }, { doc }), null);
  for (const ctx of sampleCtxs) {
    const spec = zones.buildMenuSpec(ctx, { doc });
    assert.equal(spec.items.some((x) => x.id === 'forkSubmenu'), false, `${ctx.zone}/${ctx.kind} must not expose forkSubmenu`);
    const isFlat = ctx.kind === 'diff-chip' || ctx.kind === 'file-chip' || ctx.kind === 'link' || ctx.kind === 'aux-link';
    const actCount = spec.items.filter((x) => !x.separator).length;
    if (isFlat) {
      assert.equal(spec.quickActions.length, 0, `${ctx.zone}/${ctx.kind} flat menu must omit icon rail`);
      assert.ok(actCount <= 8, `${ctx.zone}/${ctx.kind} actions=${actCount}`);
      assert.ok(spec.totalRows <= 9, `${ctx.zone}/${ctx.kind} totalRows=${spec.totalRows}`);
    } else {
      assert.ok(spec.quickActions.length <= 4, `${ctx.zone}/${ctx.kind} quickActions=${spec.quickActions.length}`);
      assert.ok(spec.items.length <= 5, `${ctx.zone}/${ctx.kind} items=${spec.items.length}`);
      assert.ok(spec.totalRows <= 7, `${ctx.zone}/${ctx.kind} totalRows=${spec.totalRows}`);
    }
    assert.equal(spec.hasShiftFooter, false);
  }
});

test('5. forkSubmenu retired, turnDiff & composer safe paste', async () => {
  const calls = [];
  const bridge = {
    async callLs(method, payload) {
      calls.push({ method, payload });
      return { ok: true };
    },
    readCascadeId: () => 'cid-fallback',
  };
  const zones = loadZones();
  const { doc } = makeDoc();

  assert.equal(zones.executeFork, undefined, 'executeFork must be retired');
  assert.equal(zones.buildForkPayload, undefined, 'buildForkPayload must be retired');
  for (const kind of ['diff-chip', 'file-chip', 'code-block', 'message-bubble']) {
    const sp = zones.buildMenuSpec({ zone: 'conversation', kind, uri: 'file:///a.js', codeText: 'x', messageText: 'm', target: doc.body }, { doc });
    assert.equal(sp.items.some((i) => i.id === 'forkSubmenu'), false, `${kind} must omit forkSubmenu`);
  }

  // openTurnAllDiffs clicks unopened chips and calls getTurnDiff
  const chip1 = makeNode('div', { 'data-ag-diff-chip': '1' });
  const chip2 = makeNode('div', { 'data-ag-diff-chip': '1', 'data-ag-inline-diff-open': '1' });
  const turn = makeNode('div', { 'data-turn-index': '1' });
  turn.appendChild(chip1);
  turn.appendChild(chip2);
  const diffRes = await zones.openTurnAllDiffs(
    { turnEl: turn, cascadeId: 'cid-99', stepIndex: 7, target: chip1 },
    { doc, bridge }
  );
  assert.equal(diffRes.ok, true);
  assert.equal(diffRes.opened, 1);
  assert.equal(chip1.clicked, 1);
  assert.equal(chip2.clicked, undefined);
  assert.equal(calls[calls.length - 1].method, 'getTurnDiff');

  // Safe paste delegates to strictFocus + composerDraftsDom with (win, doc, ed, text) arg order
  const pasteTrace = [];
  const fakeWin = { name: 'fakeWin' };
  const ed = makeNode('div', { contenteditable: 'true' }, 'base ');
  const okPaste = zones.pastePlainIntoComposer(ed, '/compact ', {
    doc,
    win: fakeWin,
    strictFocus: { allowReturnFocus: (_d, _e, ms) => pasteTrace.push(['focus', ms]) },
    draftDom: {
      readEditorPlainText: (e) => e.textContent,
      writeEditorPlainText: (w, d, e, v) => {
        assert.equal(w, fakeWin);
        assert.equal(d, doc);
        assert.equal(e, ed);
        pasteTrace.push(['write', v]);
        return true;
      },
    },
  });
  assert.equal(okPaste, true);
  assert.deepEqual(pasteTrace, [['focus', 280], ['write', 'base /compact ']]);
});

test('6. P1 regressions: clearComposer (win, doc, ed, ""), diffWithClipboard reads clipText, and M1 .ag-cf-thumb hits image zone', async () => {
  const zones = loadZones();
  const { doc, root } = makeDoc();
  const fakeWin = {
    navigator: {
      clipboard: {
        async readText() { return 'const x = 2;\n'; },
      },
    },
  };

  // 1) clearComposer passes (win, doc, ed, '') to writeEditorPlainText
  const ed = makeNode('div', { contenteditable: 'true' }, 'hello');
  let clearArgs = null;
  const compSpec = zones.buildMenuSpec(
    { zone: 'composer', kind: 'composer', editor: ed, hasSelection: false, hasText: true, target: ed },
    {
      doc,
      win: fakeWin,
      draftDom: {
        writeEditorPlainText: (w, d, e, v) => { clearArgs = [w, d, e, v]; return true; },
      },
    }
  );
  const clearItem = compSpec.items.find((it) => it.id === 'clearComposer');
  assert.equal(clearItem.run(), true);
  assert.equal(clearArgs[0], fakeWin);
  assert.equal(clearArgs[1], doc);
  assert.equal(clearArgs[2], ed);
  assert.equal(clearArgs[3], '');

  // 2) code-block diffWithClipboard reads clipboard text and passes clipText to openClipboardDiffModal
  let modalOpts = null;
  const codeSpec = zones.buildMenuSpec(
    { zone: 'conversation', kind: 'code-block', codeText: 'const x = 1;\n', codeLang: 'js', target: doc.body },
    {
      doc,
      win: fakeWin,
      share: {
        openClipboardDiffModal: (o) => { modalOpts = o; return { close() {} }; },
      },
    }
  );
  await codeSpec.items.find((it) => it.id === 'diffWithClipboard').run();
  assert.ok(modalOpts);
  assert.equal(modalOpts.codeText, 'const x = 1;\n');
  assert.equal(modalOpts.clipText, 'const x = 2;\n');

  // 3) M1 .ag-cf-thumb wrapper (img pointer-events:none) resolves to image zone & triggers lightbox on thumb button
  const thumbBtn = makeNode('button', { class: 'ag-cf-thumb', 'data-ag-cf-media-id': 'm-1', 'aria-label': 'chart.png' });
  const thumbImg = makeNode('img', { src: 'http://127.0.0.1:9999/media/m-1', alt: 'chart.png' });
  thumbBtn.appendChild(thumbImg);
  root.appendChild(thumbBtn);

  const imgCtx = zones.detectContextZone(thumbBtn, '', { doc, win: fakeWin });
  assert.equal(imgCtx.zone, 'conversation');
  assert.equal(imgCtx.kind, 'image');
  assert.equal(imgCtx.src, 'http://127.0.0.1:9999/media/m-1');
  assert.equal(imgCtx.mediaId, 'm-1');
  const imgSpec = zones.buildMenuSpec(imgCtx, { doc, win: fakeWin });
  imgSpec.items.find((it) => it.id === 'openImageLightbox').run();
  assert.equal(thumbBtn.clicked, 1);
});

test('7. Global 0-duplicate quickActions vs items across all 4 zones & MD aux 4-state honest actions', async () => {
  const zones = loadZones();
  const { doc, root } = makeDoc();
  const writes = [];
  const toasts = [];
  const saved = [];
  const auxActions = [];
  const fakeWin = {
    navigator: { clipboard: { async writeText(v) { writes.push(v); } } },
    __agPrismArtifactPolish: {
      canToggleWidth: () => true,
      getWidthMode: () => 'centered',
      toggleWidth: () => 'full',
      toggleToc: () => auxActions.push('art-toc'),
      getTitle: () => 'Spec Plan',
      extractMarkdown: () => '# Spec Plan\n\nBody text.',
    },
  };
  const fakeShare = {
    async saveCodeBlockToFile(text, opts) { saved.push({ text, opts }); return { ok: true }; },
  };
  const env = {
    doc, win: fakeWin, share: fakeShare, cfg: { language: 'zh-CN' },
    onToast: (m, t) => toasts.push({ m, t }),
    onAuxAction: (a, c) => { auxActions.push([a, c.kind]); return true; },
  };

  // Strict 0 duplicate action IDs between quickActions & items on all 4 zones
  const allCtxs = [
    { zone: 'conversation', kind: 'message-bubble', messageText: 'hi', turns: [{ role: 'user', text: 'hi' }], target: doc.body },
    { zone: 'conversation', kind: 'code-block', codeText: 'const a = 1;', codeLang: 'js', target: doc.body },
    { zone: 'composer', kind: 'composer', editor: makeNode('textarea', { value: 'abc' }), hasSelection: true, hasText: true, target: doc.body },
    { zone: 'aux', kind: 'aux-tab', tabId: 't1', tabTitle: 'Doc.md', target: doc.body },
    { zone: 'aux', kind: 'aux-preview', isArtifact: true, previewText: 'Body', target: doc.body },
  ];
  for (const ctx of allCtxs) {
    const spec = zones.buildMenuSpec(ctx, env);
    const qIds = new Set(spec.quickActions.map((q) => q.id));
    for (const it of spec.items) assert.equal(qIds.has(it.id), false, `${ctx.zone}/${ctx.kind} duplicated ${it.id}`);
  }

  // Native Artifact blank menu: hides dead workspace actions, shows width + fullscreen flip + real .md export & toast
  const fsBtn = makeNode('button', { 'data-testid': 'toggle-maximize-pane', 'aria-label': 'Restore Pane' });
  root.appendChild(fsBtn);
  const artView = makeNode('div', { 'data-testid': 'artifact-view' });
  const auxBody = makeNode('div', { 'data-side-panel-body': '1' }, 'Rendered text');
  artView.appendChild(auxBody);
  root.appendChild(artView);

  const artCtx = zones.detectContextZone(auxBody, '', { doc, win: fakeWin });
  assert.equal(artCtx.isArtifact, true);
  assert.equal(artCtx.isWorkspaceFile, false);
  const artSpec = zones.buildMenuSpec(artCtx, env);
  assert.equal(artSpec.items.some((i) => i.id === 'togglePreviewSource' || i.id === 'openExternal'), false, 'Artifact must hide source/external actions');
  assert.equal(artSpec.quickActions.find((q) => q.id === 'toggleFullscreen')?.label, '退出全屏');
  assert.ok(artSpec.quickActions.some((q) => q.id === 'widthToggle'));
  await artSpec.items.find((i) => i.id === 'exportMarkdown').run();
  assert.equal(saved[0].opts.filename, 'Spec Plan.md');
  assert.equal(saved[0].text, '# Spec Plan\n\nBody text.');
  assert.equal(toasts[toasts.length - 1].t, 'ok');

  // Workspace MD file menu keeps togglePreviewSource & openExternal
  const wsSpec = zones.buildMenuSpec({ zone: 'aux', kind: 'aux-preview', isWorkbenchMd: true, isWorkspaceFile: true, filePath: 'D:/repo/README.md', markdownText: '# Hello', target: doc.body }, env);
  assert.equal(wsSpec.items.some((i) => i.id === 'togglePreviewSource'), true);
  assert.equal(wsSpec.items.some((i) => i.id === 'openExternal'), true);
});

test('Round 2: aux-image priority, real PNG copy/save/lightbox, zero shareCard on images, and Zero-Guess Icon Rail', async () => {
  const { doc, root } = makeDoc();
  doc.createElement = (t) => makeNode(t);
  let lightboxArgs = null;
  let clipItems = null;
  let fetched = 0;
  let savedImg = 0;
  const fakeWin = {
    navigator: {
      clipboard: {
        async write(items) { clipItems = items; },
      },
    },
    ClipboardItem: class ClipboardItem { constructor(map) { this.map = map; } },
    fetch: async () => { fetched++; return { ok: true, blob: async () => ({ type: 'image/png', size: 12 }) }; },
    __agPrismGalleryLightbox: { openSingle: (args) => { lightboxArgs = args; return true; } },
    __agPrismComposerDraftsDom: {
      async findActiveComposerEditor() { return { target: 'floating', editor: makeNode('textarea', { value: '' }), rootEl: root }; },
      readEditorPlainText: (ed) => ed.value || '',
      writeEditorPlainText: (_w, _d, ed, txt) => { ed.value = txt; return true; },
    },
  };
  const zones = loadZones();

  // Zone 4 aux-image MUST win over Zone 1 image when inside [data-side-panel-body="1"]
  const auxBody = makeNode('div', { 'data-side-panel-body': '1' });
  const auxImg = makeNode('img', { src: 'data:image/png;base64,AAAA', alt: 'Chart' });
  auxBody.appendChild(auxImg);
  root.appendChild(auxBody);
  const auxCtx = zones.detectContextZone(auxImg, '', { doc, win: fakeWin });
  assert.equal(auxCtx.zone, 'aux');
  assert.equal(auxCtx.kind, 'aux-image');

  const toasts = [];
  const fakeShare = {
    async copyImageToClipboard(_el, src, opts) {
      await fakeWin.navigator.clipboard.write([new fakeWin.ClipboardItem({ 'image/png': src })]);
      opts?.onToast?.('Copied PNG', 'ok');
      return { ok: true };
    },
    async saveImageToFile() { savedImg++; return { ok: true, filename: 'chart.png' }; },
  };
  const env = { doc, win: fakeWin, share: fakeShare, cfg: { language: 'zh-CN' }, onToast: (m, t) => toasts.push({ m, t }) };

  const auxImgSpec = zones.buildMenuSpec(auxCtx, env);
  assert.equal(auxImgSpec.items.some((i) => i.id === 'shareCard'), false, 'aux-image must NOT show shareCard');
  assert.equal(auxImgSpec.items.some((i) => i.id === 'copyImage'), true);
  assert.equal(auxImgSpec.items.some((i) => i.id === 'saveImage'), true);
  assert.equal(auxImgSpec.items.some((i) => i.id === 'openImageLightbox'), true);

  // Conversation Zone 1 image also hides shareCard & opens lightbox
  const conv = makeNode('div', { 'data-testid': 'conversation-view' });
  const convImg = makeNode('img', { src: 'https://example.com/a.png', alt: 'Diagram' });
  conv.appendChild(convImg);
  root.appendChild(conv);
  const convImgCtx = zones.detectContextZone(convImg, '', { doc, win: fakeWin });
  assert.equal(convImgCtx.zone, 'conversation');
  assert.equal(convImgCtx.kind, 'image');
  const convImgSpec = zones.buildMenuSpec(convImgCtx, env);
  assert.equal(convImgSpec.items.some((i) => i.id === 'shareCard'), false, 'conversation image must NOT show shareCard');

  await auxImgSpec.items.find((i) => i.id === 'copyImage').run();
  assert.equal(clipItems.length, 1);
  await auxImgSpec.items.find((i) => i.id === 'saveImage').run();
  assert.equal(savedImg, 1);
  auxImgSpec.items.find((i) => i.id === 'openImageLightbox').run();
  assert.equal(lightboxArgs?.src, 'data:image/png;base64,AAAA');

  // Zero-Guess Icon Rail + Round 3 planSel removal + appendEditorPlainText non-duplication
  const msgSpec = zones.buildMenuSpec({ zone: 'conversation', kind: 'message-bubble', selectedText: 'hello world', target: conv }, env);
  assert.equal(msgSpec.quickActions.some((q) => q.id === 'btw' || q.id === 'askBtw' || q.id === 'quote' || q.id === 'plan'), false);
  const btwRow = msgSpec.items.find((i) => i.id === 'askBtw');
  assert.equal(btwRow?.icon, 'btw');
  assert.equal(msgSpec.items.some((i) => i.id === 'quote'), true);

  let appendedArg = '';
  fakeWin.__agPrismComposerDraftsDom.appendEditorPlainText = (_w, _d, _ed, txt) => { appendedArg = txt; return true; };
  const auxSelSpec = zones.buildMenuSpec({ zone: 'aux', kind: 'aux-preview', isWorkbenchMd: true, selectedText: 'Selected spec', target: auxBody }, env);
  assert.equal(auxSelSpec.items.some((i) => i.id === 'planSel'), false, 'Round 3 A3: planSel must be removed from selection context menu');
  assert.deepEqual([...auxSelSpec.items.map((i) => i.id)], ['quoteReply', 'askBtw', 'copyMarkdown']);
  await auxSelSpec.items.find((i) => i.id === 'quoteReply').run();
  assert.equal(appendedArg, '> Selected spec\n\n', 'quoteReply must pass only new quote to appendEditorPlainText');

  const mdSpec = zones.buildMenuSpec({ zone: 'aux', kind: 'aux-preview', isWorkbenchMd: true, markdownText: '# Doc', target: auxBody }, env);
  assert.equal(mdSpec.items.some((i) => i.id === 'startCapture'), true);
  assert.equal(fetched, 0);
});

test('8. Round 6 Module 3: restored flat file/link/diff menus, 11-locale keys, compact CSS (12px/28px/5px 9px/14px) & omni delegation', async () => {
  const stylesSrc = fs.readFileSync(STYLES_PATH, 'utf8');
  assert.ok(stylesSrc.includes('border-radius:12px !important'));
  assert.ok(stylesSrc.includes('height:28px !important') && stylesSrc.includes('padding:5px 9px !important'));
  assert.ok(stylesSrc.includes('width:14px;height:14px'));

  const i18nSb = { console };
  i18nSb.globalThis = i18nSb; i18nSb.window = i18nSb;
  vm.runInNewContext(fs.readFileSync(I18N_PATH, 'utf8'), i18nSb);
  const i18n = i18nSb.__agPrismContextMenuI18n;
  for (const loc of i18n.SUPPORTED_LOCALES) {
    for (const k of ['revealFolder', 'openExternalRun', 'openInBuiltinBrowser', 'openInSystemBrowser', 'copyRelPath', 'mentionInChat', 'copyMarkdownLink']) {
      assert.ok(i18n.DICT[loc][k] && i18n.DICT[loc][k] !== k, `missing ${loc}.${k}`);
    }
  }

  const calls = [];
  const copied = [];
  const fakeWin = { navigator: { clipboard: { writeText: async (s) => { copied.push(s); } } } };
  const fakeOmni = {
    openFile: (p) => { calls.push(['openFile', p]); return true; },
    openExternal: (p) => { calls.push(['openExternal', p]); return true; },
    revealInFolder: (p) => { calls.push(['reveal', p]); return true; },
    insertFileMention: (p) => { calls.push(['mention', p]); return true; },
    openInBuiltinBrowser: (u) => { calls.push(['builtin', u]); return true; },
    toRelativePath: () => 'src/app.js',
    resolvePath: async (p) => ({ resolvedPath: p }),
  };

  const zones = loadZones({ __agPrismOmni: fakeOmni });
  const { doc, root } = makeDoc();
  const conv = makeNode('div', { 'data-testid': 'conversation-view' });
  const pill = makeNode('span', { class: 'ag-omni-pill', 'data-omni-kind': 'path', 'data-omni-path': 'C:/repo/src/app.js' }, 'src/app.js');
  const webLink = makeNode('a', { href: 'https://openai.com' }, 'OpenAI');
  conv.appendChild(pill);
  conv.appendChild(webLink);
  root.appendChild(conv);

  const fileCtx = zones.detectContextZone(pill, '', { doc, win: fakeWin });
  assert.equal(fileCtx.kind, 'file-chip');
  const fileSpec = zones.buildMenuSpec(fileCtx, { doc, win: fakeWin, omni: fakeOmni });
  assert.equal(fileSpec.quickActions.length, 0);
  const fileIds = fileSpec.items.map((x) => (x.separator ? '---' : x.id));
  assert.deepEqual([...fileIds], ['openInSidebar', 'openExternalRun', 'revealFolder', '---', 'copyFilePath', 'copyRelPath', 'mentionInChat']);

  await fileSpec.items.find((x) => x.id === 'openInSidebar').run();
  await fileSpec.items.find((x) => x.id === 'openExternalRun').run();
  await fileSpec.items.find((x) => x.id === 'revealFolder').run();
  await fileSpec.items.find((x) => x.id === 'copyRelPath').run();
  await fileSpec.items.find((x) => x.id === 'mentionInChat').run();
  assert.ok(calls.some((c) => c[0] === 'openFile' && c[1].includes('app.js')));
  assert.ok(calls.some((c) => c[0] === 'openExternal' && c[1].includes('app.js')));
  assert.ok(calls.some((c) => c[0] === 'reveal' && c[1].includes('app.js')));
  assert.ok(calls.some((c) => c[0] === 'mention' && c[1].includes('app.js')));
  assert.ok(copied.includes('src/app.js'));

  const linkCtx = zones.detectContextZone(webLink, '', { doc, win: fakeWin });
  assert.equal(linkCtx.kind, 'link');
  const linkSpec = zones.buildMenuSpec(linkCtx, { doc, win: fakeWin, omni: fakeOmni });
  assert.deepEqual([...linkSpec.items.map((x) => (x.separator ? '---' : x.id))], ['openInBuiltinBrowser', 'openInSystemBrowser', '---', 'copyLink', 'copyMarkdownLink']);
  await linkSpec.items.find((x) => x.id === 'openInBuiltinBrowser').run();
  await linkSpec.items.find((x) => x.id === 'copyMarkdownLink').run();
  assert.ok(calls.some((c) => c[0] === 'builtin' && (c[1] === 'https://openai.com/' || c[1] === 'https://openai.com')));
  assert.ok(copied.some((s) => s === '[OpenAI](https://openai.com/)' || s === '[OpenAI](https://openai.com)'));

  // Zero sparkle fallback on all file-chip, diff-chip & web link action icons
  const stylesSb = { console };
  stylesSb.globalThis = stylesSb; stylesSb.window = stylesSb;
  vm.runInNewContext(stylesSrc, stylesSb);
  const { ICONS, inferIcon } = { ICONS: stylesSb.__agPrismContextMenuIcons, inferIcon: stylesSb.__agPrismContextMenuInferIcon };
  const diffSpec = zones.buildMenuSpec({ zone: 'conversation', kind: 'diff-chip', uri: 'file:///a.js', target: conv }, { doc, win: fakeWin, omni: fakeOmni });
  for (const spec of [fileSpec, diffSpec, linkSpec]) {
    for (const item of spec.items.filter((x) => !x.separator)) {
      const resolved = inferIcon(item.id, item.icon, ICONS);
      assert.notEqual(resolved, 'sparkle', `menu action ${item.id} must NOT fall back to sparkle`);
      assert.ok(Array.isArray(ICONS[resolved]) && ICONS[resolved].length > 0, `icon ${resolved} missing from ICONS`);
    }
  }

  // P0-1 security: reject non-http(s) URIs (javascript:, file:, ms-settings:) from web link menus
  for (const badHref of ['javascript:alert(1)', 'file:///C:/Windows/System32/cmd.exe', 'ms-settings:windowsupdate']) {
    const badAuxSpec = zones.buildMenuSpec({ zone: 'aux', kind: 'aux-link', href: badHref, target: root }, { doc, win: fakeWin, omni: fakeOmni });
    assert.equal(badAuxSpec.items.some((x) => x.id === 'openInBuiltinBrowser' || x.id === 'openInSystemBrowser' || x.id === 'openLink'), false, `must reject unsafe protocol: ${badHref}`);
  }
});

test('9. Round 7: bare hitTestAtPoint routing, expanded FILE_SEL, composer Cut/SelectAll, conditional tab/image local paths & 0 sparkle', async () => {
  const copied = [];
  const hitCalls = [];
  const fakeOmni = {
    hitTestAtPoint: (x, y) => {
      hitCalls.push([x, y]);
      if (x === 55) return { kind: 'file', filePath: 'src/index.ts', lineStart: 12, rawText: 'src/index.ts:12' };
      if (x === 88) return { kind: 'url', url: 'https://antigravity.dev', rawText: 'https://antigravity.dev' };
      if (x === 99) return { kind: 'url', url: 'javascript:alert(1)', rawText: 'javascript:alert(1)' };
      return null;
    },
    revealInFolder: () => true,
  };
  const zones = loadZones({ __agPrismOmni: fakeOmni });
  const { doc, root } = makeDoc();
  const conv = makeNode('div', { 'data-testid': 'conversation-view' });
  const msg = makeNode('div', { 'data-testid': 'assistant-message' }, 'see src/index.ts:12 and https://antigravity.dev');
  conv.appendChild(msg);
  root.appendChild(conv);

  // 1) Coordinate hit-testing on highlighted bare text
  const filePtCtx = zones.detectContextZone(msg, '', { doc, clientX: 55, clientY: 120, omni: fakeOmni });
  assert.equal(filePtCtx.kind, 'file-chip');
  assert.equal(filePtCtx.uri, 'src/index.ts:12');
  const urlPtCtx = zones.detectContextZone(msg, '', { doc, clientX: 88, clientY: 120, omni: fakeOmni });
  assert.equal(urlPtCtx.kind, 'link');
  assert.equal(urlPtCtx.href, 'https://antigravity.dev/');
  const unsafePtCtx = zones.detectContextZone(msg, '', { doc, clientX: 99, clientY: 120, omni: fakeOmni });
  assert.equal(unsafePtCtx.kind, 'message-bubble', 'Unsafe highlight URL must fall back safely');

  // 2) Expanded FILE_SEL selectors
  for (const attrs of [
    { 'data-testid': 'user-message-document-chip', 'data-uri': 'file:///C:/doc/spec.md' },
    { 'data-testid': 'artifact-card', 'data-path': 'C:/brain/plan.md' },
    { href: 'vscode-file:///C:/repo/main.ts' },
  ]) {
    const node = makeNode(attrs.href ? 'a' : 'div', attrs, 'chip');
    conv.appendChild(node);
    assert.equal(zones.detectContextZone(node, '', { doc }).kind, 'file-chip');
  }

  // 3) Composer Cut (selection) + Select All (non-empty) & 11-locale selectAll
  const i18nSb = { console };
  i18nSb.globalThis = i18nSb; i18nSb.window = i18nSb;
  vm.runInNewContext(fs.readFileSync(I18N_PATH, 'utf8'), i18nSb);
  const i18n = i18nSb.__agPrismContextMenuI18n;
  for (const loc of i18n.SUPPORTED_LOCALES) {
    assert.ok(i18n.DICT[loc].selectAll && i18n.DICT[loc].selectAll !== 'selectAll', `missing ${loc}.selectAll`);
    if (!['zh-CN', 'zh-TW', 'ja'].includes(loc)) {
      assert.equal(/[\u3400-\u9FFF\uF900-\uFAFF]/.test(i18n.DICT[loc].selectAll), false, `CJK leak in ${loc}.selectAll`);
    }
  }
  const fakeWin = { navigator: { clipboard: { writeText: async (s) => { copied.push(s); } } } };
  const ta = makeNode('textarea', { value: 'hello world' });
  ta.selectionStart = 6; ta.selectionEnd = 11;
  ta.setSelectionRange = (a, b) => { ta.selectionStart = a; ta.selectionEnd = b; };
  ta.focus = () => {};
  const compSpec = zones.buildMenuSpec(
    { zone: 'composer', kind: 'composer', editor: ta, hasSelection: true, hasText: true, selectedText: 'world', target: ta },
    { doc, win: fakeWin }
  );
  assert.ok(compSpec.quickActions.some((q) => q.id === 'cutSelection'));
  assert.equal(compSpec.items.some((x) => x.id === 'slashCommands'), false, 'composer menu must omit slashCommands');
  assert.equal(compSpec.items[0].id, 'selectAll');
  compSpec.items.find((x) => x.id === 'selectAll').run();
  assert.equal(ta.selectionStart, 0);
  assert.equal(ta.selectionEnd, 11);
  ta.selectionStart = 6; ta.selectionEnd = 11;
  await compSpec.quickActions.find((q) => q.id === 'cutSelection').run();
  assert.equal(ta.value, 'hello ');
  assert.ok(copied.includes('world'));

  // 4) Conditional aux-tab & image local-path actions
  const tabWithPath = zones.buildMenuSpec({ zone: 'aux', kind: 'aux-tab', tabId: 't1', tabTitle: 'a.html', filePath: 'C:/repo/a.html', target: root }, { doc, win: fakeWin, omni: fakeOmni });
  assert.equal(tabWithPath.items.some((x) => x.id === 'revealFolder'), true);
  assert.equal(tabWithPath.items.some((x) => x.id === 'copyFilePath'), true);
  const tabNoPath = zones.buildMenuSpec({ zone: 'aux', kind: 'aux-tab', tabId: 't2', tabTitle: 'Scratch', target: root }, { doc, win: fakeWin, omni: fakeOmni });
  assert.equal(tabNoPath.items.some((x) => x.id === 'revealFolder'), false);
  assert.equal(tabNoPath.items.some((x) => x.id === 'copyFilePath'), false);

  const localImg = zones.buildMenuSpec({ zone: 'aux', kind: 'aux-image', src: 'file:///C:/img/shot.png', target: root }, { doc, win: fakeWin, omni: fakeOmni });
  assert.equal(localImg.items.some((x) => x.id === 'revealFolder'), true);
  assert.equal(localImg.items.some((x) => x.id === 'copyFilePath'), true);
  const remoteImg = zones.buildMenuSpec({ zone: 'conversation', kind: 'image', src: 'https://cdn.example.com/a.png', target: root }, { doc, win: fakeWin, omni: fakeOmni });
  assert.equal(remoteImg.items.some((x) => x.id === 'revealFolder'), false);
  const csrfImg = zones.buildMenuSpec({ zone: 'aux', kind: 'aux-image', src: '/static/artifacts/foo.png?csrf=secret', target: root }, { doc, win: fakeWin, omni: fakeOmni });
  assert.equal(csrfImg.items.some((x) => x.id === 'revealFolder' || x.id === 'copyFilePath'), false, 'must reject /static/artifacts/...?csrf= HTTP paths');

  // Verify active aux-tab reads data-wb-path from .ag-omni-aux-layer[data-active-mode="workbench"] & data-tab-id="file__..."
  const wbLayer = makeNode('div', { class: 'ag-omni-aux-layer', 'data-active-mode': 'workbench', 'data-wb-path': 'C:/repo/wb-tab.html' });
  const activeTab = makeNode('button', { role: 'tab', 'data-tab-id': 't3', 'aria-selected': 'true' }, 'wb-tab.html');
  const hostFileTab = makeNode('button', { type: 'button', 'data-tab-id': 'file__file:///C:/repo/host-file.html' }, 'host-file.html');
  const stripEl = makeNode('div', { 'data-side-panel-strip': '1' });
  stripEl.appendChild(activeTab);
  stripEl.appendChild(hostFileTab);
  root.appendChild(stripEl);
  root.appendChild(wbLayer);
  const wbTabCtx = zones.detectContextZone(activeTab, '', { doc, win: fakeWin });
  assert.equal(wbTabCtx.filePath, 'C:/repo/wb-tab.html');
  const wbTabSpec = zones.buildMenuSpec(wbTabCtx, { doc, win: fakeWin, omni: fakeOmni });
  assert.equal(wbTabSpec.items.some((x) => x.id === 'revealFolder'), true);
  assert.equal(wbTabSpec.items.some((x) => x.id === 'copyFilePath'), true);
  const hostFileTabSpec = zones.buildMenuSpec(zones.detectContextZone(hostFileTab, '', { doc, win: fakeWin }), { doc, win: fakeWin, omni: fakeOmni });
  assert.equal(hostFileTabSpec.items.some((x) => x.id === 'revealFolder'), true);
  assert.equal(hostFileTabSpec.items.some((x) => x.id === 'copyFilePath'), true);

  const stylesSb = { console };
  stylesSb.globalThis = stylesSb; stylesSb.window = stylesSb;
  vm.runInNewContext(fs.readFileSync(STYLES_PATH, 'utf8'), stylesSb);
  const { ICONS, inferIcon } = { ICONS: stylesSb.__agPrismContextMenuIcons, inferIcon: stylesSb.__agPrismContextMenuInferIcon };
  for (const spec of [compSpec, tabWithPath, localImg]) {
    for (const item of [...spec.quickActions, ...spec.items].filter((x) => x && !x.separator)) {
      if (['closeTab', 'closeOtherTabs', 'closeRightTabs', 'clearComposer', 'slashCommands'].includes(item.id)) continue;
      assert.notEqual(inferIcon(item.id, item.icon, ICONS), 'sparkle', `unexpected sparkle fallback on ${item.id}`);
    }
  }
});

test('safe cut keeps text on clipboard failure or a changed selection', async () => {
  const zones = loadZones();
  const { doc } = makeDoc();
  for (const scenario of ['reject', 'missing', 'moved', 'edited', 'success']) {
    const value = '  code\n  code\n';
    const editor = makeNode('textarea', { value });
    editor.selectionStart = 0;
    editor.selectionEnd = 7;
    let copied;
    const clipboard = scenario === 'missing' ? {} : {
      async writeText(text) {
        if (scenario === 'reject') throw new Error('blocked');
        copied = text;
        if (scenario === 'moved') { editor.selectionStart = 7; editor.selectionEnd = 14; }
        if (scenario === 'edited') editor.value += 'new';
      },
    };
    const spec = zones.buildMenuSpec(
      { zone: 'composer', editor, target: editor, hasSelection: true, hasText: true, selectedText: 'code' },
      { doc, win: { navigator: { clipboard } } }
    );
    const result = await spec.quickActions.find((q) => q.id === 'cutSelection').run();
    assert.equal(editor.value, scenario === 'success' ? value.slice(7) : value + (scenario === 'edited' ? 'new' : ''), scenario);
    assert.equal(result, scenario === 'success');
    if (result) assert.equal(copied, '  code\n');
  }
});

test('safe cut uses raw text for Chromium collapsed indentation and restores inline styles', async () => {
  const zones = loadZones(), { doc } = makeDoc();
  const editor = makeNode('div', { contenteditable: 'true' }, '  abc  abc');
  editor.style = { whiteSpace: 'normal' };
  const node = { nodeType: 3 };
  editor.contains = n => n === node;
  const range = { startContainer: node, endContainer: node, toString: () => '  abc' };
  const sel = { anchorNode: node, focusNode: node, anchorOffset: 0, focusOffset: 5,
    rangeCount: 1, getRangeAt: () => range, toString: () => 'abc' };
  doc.getSelection = () => sel;
  let copied, duringDelete;
  doc.execCommand = () => { duringDelete = editor.style.whiteSpace; return true; };
  const win = { navigator: { clipboard: { writeText: async text => { copied = text; } } } };
  const spec = zones.buildMenuSpec({ zone: 'composer', editor, target: editor, hasSelection: true, hasText: true }, { doc, win });
  assert.equal(await spec.quickActions.find(q => q.id === 'cutSelection').run(), true);
  assert.equal(copied, '  abc');
  assert.equal(duringDelete, 'pre-wrap');
  assert.equal(editor.style.whiteSpace, 'normal');
});

test('10. Round 8: safe cut Lexical SELECT_ALL + cutDone toast, in-place replace/insert paste, and conditional aux-tab close items', async () => {
  const zones = loadZones();
  const { doc, root } = makeDoc();
  const DRAFT_DOM_PATH = path.join(ROOT, 'vendor', 'composer-drafts', 'composer-drafts-dom.js');
  const draftSb = { console, Event: class { constructor(t, i) { this.type = t; Object.assign(this, i); } }, InputEvent: class { constructor(t, i) { this.type = t; Object.assign(this, i); } } };
  draftSb.globalThis = draftSb; draftSb.window = draftSb;
  vm.runInNewContext(fs.readFileSync(DRAFT_DOM_PATH, 'utf8'), draftSb);
  const draftDom = draftSb.__agPrismComposerDraftsDom;

  // 1) cutDone in all 11 locales with 0 CJK leaks
  const i18nSb = { console };
  i18nSb.globalThis = i18nSb; i18nSb.window = i18nSb;
  vm.runInNewContext(fs.readFileSync(I18N_PATH, 'utf8'), i18nSb);
  const i18n = i18nSb.__agPrismContextMenuI18n;
  for (const loc of i18n.SUPPORTED_LOCALES) {
    assert.ok(i18n.DICT[loc].cutDone && i18n.DICT[loc].cutDone !== 'cutDone', `missing ${loc}.cutDone`);
    if (!['zh-CN', 'zh-TW', 'ja'].includes(loc)) {
      assert.equal(/[\u3400-\u9FFF\uF900-\uFAFF]/.test(i18n.DICT[loc].cutDone), false, `CJK leak in ${loc}.cutDone`);
    }
  }

  // 2) Lexical must keep the selection until the clipboard write succeeds.
  const cmdSelectAll = { type: 'SELECT_ALL_COMMAND' };
  const cmdInsert = { type: 'CONTROLLED_TEXT_INSERTION_COMMAND' };
  const cmdLog = [];
  let lexText = '  alpha beta\n';
  let selRange = [0, 0];
  const fakeSel = {
    get rangeCount() { return 1; },
    get isCollapsed() { return selRange[0] === selRange[1]; },
    toString() { return lexText.slice(selRange[0], selRange[1]); },
    removeAllRanges() {},
    addRange() {},
  };
  doc.getSelection = () => fakeSel;
  doc.dispatchEvent = () => true;
  const lexEd = makeNode('div', { contenteditable: 'true', 'data-lexical-editor': 'true' }, lexText);
  lexEd.focus = () => {};
  lexEd.contains = () => true;
  lexEd.__lexicalEditor = {
    _commands: new Map([[cmdSelectAll, []], [cmdInsert, []]]),
    dispatchCommand(cmd, payload) {
      cmdLog.push([cmd.type, payload]);
      if (cmd === cmdSelectAll) { selRange = [0, lexText.length]; return true; }
      if (cmd === cmdInsert) {
        lexText = lexText.slice(0, selRange[0]) + String(payload) + lexText.slice(selRange[1]);
        selRange = [selRange[0] + String(payload).length, selRange[0] + String(payload).length];
        lexEd.textContent = lexText;
        return true;
      }
      return false;
    },
  };
  const clipLog = [];
  const toastLog = [];
  const fakeWin = {
    Event: draftSb.Event,
    getSelection: () => fakeSel,
    navigator: {
      clipboard: {
        writeText: async (s) => {
          assert.equal(lexText, '  alpha beta\n');
          clipLog.push(s);
        },
        readText: async () => 'REPLACED',
      },
    },
  };

  // Select All -> Cut
  const compAll = zones.buildMenuSpec(
    { zone: 'composer', kind: 'composer', editor: lexEd, hasSelection: true, hasText: true, selectedText: 'alpha beta', target: lexEd },
    { doc, win: fakeWin, cfg: { language: 'zh-CN' }, onToast: (m) => toastLog.push(m), draftDom }
  );
  compAll.items.find((x) => x.id === 'selectAll').run();
  assert.deepEqual(selRange, [0, 13]);
  const write = fakeWin.navigator.clipboard.writeText;
  fakeWin.navigator.clipboard.writeText = async () => { throw new Error('blocked'); };
  assert.equal(await compAll.quickActions.find((q) => q.id === 'cutSelection').run(), false);
  assert.equal(lexText, '  alpha beta\n');
  fakeWin.navigator.clipboard.writeText = write;
  toastLog.length = 0;
  await compAll.quickActions.find((q) => q.id === 'cutSelection').run();
  assert.equal(lexText, '');
  assert.deepEqual(clipLog, ['  alpha beta\n']);
  assert.equal(toastLog[0], '已剪切', 'Cut must toast cutDone rather than Copied');

  // 3) insertOrReplaceEditorPlainText: replace selection & mid-caret insert without \n\n
  lexText = 'hello world';
  lexEd.textContent = lexText;
  selRange = [6, 11]; // 'world'
  const savedSelRange = { startContainer: lexEd, toString: () => 'world' };
  const pasteSpec = zones.buildMenuSpec(
    { zone: 'composer', kind: 'composer', editor: lexEd, hasSelection: true, hasText: true, selectedText: 'world', savedRange: savedSelRange, target: lexEd },
    { doc, win: fakeWin, draftDom }
  );
  await pasteSpec.quickActions.find((q) => q.id === 'pastePlain').run();
  assert.equal(lexText, 'hello REPLACED', 'Paste with selection must replace selected text in place without jumping to end');

  // Caret mid-insert
  selRange = [6, 6];
  assert.equal(draftDom.insertOrReplaceEditorPlainText(fakeWin, doc, lexEd, 'NEW ', { startContainer: lexEd }), true);
  assert.equal(lexText, 'hello NEW REPLACED', 'Paste with caret must insert in place without trailing \\n\\n');

  // Textarea replace via setRangeText
  const ta2 = makeNode('textarea', { value: 'one two three' });
  ta2.selectionStart = 4; ta2.selectionEnd = 7;
  ta2.setRangeText = (rep, a, b) => { ta2.value = ta2.value.slice(0, a) + rep + ta2.value.slice(b); };
  assert.equal(draftDom.insertOrReplaceEditorPlainText(fakeWin, doc, ta2, 'TWO'), true);
  assert.equal(ta2.value, 'one TWO three');

  // 4) aux-tab conditional closeTab / closeOtherTabs / closeRightTabs skipping main tab btn
  const strip3 = makeNode('div', { 'data-side-panel-strip': '1' });
  const tA = makeNode('button', { 'data-tab-id': 'file__a' }, 'a.ts');
  const tB = makeNode('button', { 'data-tab-id': 'file__b' }, 'b.ts');
  const tC = makeNode('button', { 'data-tab-id': 'file__c' }, 'c.ts');
  const mainBtn = makeNode('button', { role: 'tab', 'data-ag-ss-main-tab-btn': '1' }, '主会话');
  strip3.appendChild(tA); strip3.appendChild(tB); strip3.appendChild(tC); strip3.appendChild(mainBtn);
  root.appendChild(strip3);

  const specA = zones.buildMenuSpec(zones.detectContextZone(tA, '', { doc, win: fakeWin }), { doc, win: fakeWin });
  assert.deepEqual([...specA.items.filter((i) => i.id.startsWith('close')).map((i) => i.id)], ['closeTab', 'closeOtherTabs', 'closeRightTabs']);
  const specC = zones.buildMenuSpec(zones.detectContextZone(tC, '', { doc, win: fakeWin }), { doc, win: fakeWin });
  assert.deepEqual([...specC.items.filter((i) => i.id.startsWith('close')).map((i) => i.id)], ['closeTab', 'closeOtherTabs'], 'Rightmost native tab must hide closeRightTabs even if main tab sits after it');

  const strip1 = makeNode('div', { 'data-side-panel-strip': '1' });
  const tOnly = makeNode('button', { 'data-tab-id': 'file__only' }, 'only.ts');
  strip1.appendChild(tOnly);
  root.appendChild(strip1);
  const specOnly = zones.buildMenuSpec(zones.detectContextZone(tOnly, '', { doc, win: fakeWin }), { doc, win: fakeWin });
  assert.deepEqual([...specOnly.items.filter((i) => i.id.startsWith('close')).map((i) => i.id)], ['closeTab'], 'Single native tab must only show closeTab');
});

test('11. Fix 4: Ch16 yields to Ch23 Prompt Enhancer, Ch14 Effort Slider & 3P [data-ag-ext-plugin="1"] even inside composer/conversation & Shadow DOM', () => {
  const zones = loadZones();
  const { doc, root } = makeDoc();

  const compBox = makeNode('div', { 'data-testid': 'agent-input-box' });
  const compEd = makeNode('div', { contenteditable: 'true' }, 'hello');
  compBox.appendChild(compEd);

  const peFull = makeNode('div', { class: 'ag-pe-root', 'data-ag-prism-pe-owned': '1', 'data-testid': 'prism-prompt-enhancer-suite' });
  const peFullInner = makeNode('span', {}, 'Enhance');
  peFull.appendChild(peFullInner);
  const peClassOnly = makeNode('div', { class: 'ag-pe-root' });
  const peOwnedOnly = makeNode('div', { 'data-ag-prism-pe-owned': '1' });
  const peTidPrefix = makeNode('button', { 'data-testid': 'prism-prompt-enhancer-btn' });
  const peTidChild = makeNode('span', {}, 'Sparkle');
  peTidPrefix.appendChild(peTidChild);
  const effortRow = makeNode('div', { class: 'ces-ag-effort-row' });
  const effortChild = makeNode('span', {}, 'High');
  effortRow.appendChild(effortChild);
  const panelShell = makeNode('div', { 'data-ces-panel-shell': '1' });

  compBox.appendChild(peFull);
  compBox.appendChild(peClassOnly);
  compBox.appendChild(peOwnedOnly);
  compBox.appendChild(peTidPrefix);
  compBox.appendChild(effortRow);
  compBox.appendChild(panelShell);

  const convBox = makeNode('div', { 'data-testid': 'conversation-view' });
  const msgNode = makeNode('div', { 'data-testid': 'assistant-message' }, 'hello world');
  const extPlugin = makeNode('div', { 'data-ag-ext-plugin': '1' });
  const extChild = makeNode('button', {}, '3P');
  extPlugin.appendChild(extChild);
  convBox.appendChild(msgNode);
  convBox.appendChild(extPlugin);

  root.appendChild(compBox);
  root.appendChild(convBox);

  // All exempted controls return null even inside agent-input-box / conversation-view
  for (const el of [peFull, peFullInner, peClassOnly, peOwnedOnly, peTidPrefix, peTidChild, effortRow, effortChild, panelShell, extPlugin, extChild]) {
    assert.equal(zones.detectContextZone(el, '', { doc }), null, `Must yield for ${el.tagName} ${el.className || el.getAttribute('data-testid') || ''}`);
  }
  // ComposedPath descendant check also yields cleanly
  const shadowInner = makeNode('span', {}, 'Ear');
  assert.equal(zones.detectContextZone(shadowInner, '', { doc, composedPath: [shadowInner, peFull, compBox] }), null);
  // Normal composer & conversation targets remain active
  assert.equal(zones.detectContextZone(compEd, '', { doc })?.zone, 'composer');
  assert.equal(zones.detectContextZone(msgNode, '', { doc })?.zone, 'conversation');

  // End-to-end capture-phase Ch16 check on Ch23 fold-ear host: must NOT call preventDefault() or stopImmediatePropagation()
  const winCapListeners = new Map();
  const fakeWin = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener(type, fn, opts) {
      const cap = Boolean(typeof opts === 'boolean' ? opts : opts?.capture);
      if (cap) {
        if (!winCapListeners.has(type)) winCapListeners.set(type, new Set());
        winCapListeners.get(type).add(fn);
      }
    },
    removeEventListener(type, fn, opts) {
      const cap = Boolean(typeof opts === 'boolean' ? opts : opts?.capture);
      if (cap) winCapListeners.get(type)?.delete(fn);
    },
    getSelection: () => ({ isCollapsed: true, toString: () => '' }),
  };
  const btwSb = { console, setTimeout, clearTimeout, URL, window: fakeWin };
  btwSb.globalThis = btwSb;
  const mkBtwEl = (tag) => {
    const n = makeNode(tag);
    Object.defineProperty(n, 'className', {
      get() { return String(this.attrs.class || ''); },
      set(v) { this.attrs.class = String(v); },
      configurable: true,
    });
    n.style = {};
    n.isConnected = true;
    n.addEventListener = () => {};
    n.removeEventListener = () => {};
    n.getBoundingClientRect = () => ({ left: 100, top: 100, width: 200, height: 150 });
    return n;
  };
  doc.body.style = {};
  doc.body.isConnected = true;
  doc.createElement = (t) => { const n = mkBtwEl(t); n.ownerDocument = doc; return n; };
  doc.createElementNS = (_ns, t) => { const n = mkBtwEl(t); n.ownerDocument = doc; return n; };
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};
  vm.runInNewContext(fs.readFileSync(I18N_PATH, 'utf8'), btwSb);
  vm.runInNewContext(fs.readFileSync(SHARE_PATH, 'utf8'), btwSb);
  vm.runInNewContext(fs.readFileSync(ACTIONS_PATH, 'utf8'), btwSb);
  vm.runInNewContext(fs.readFileSync(ZONES_PATH, 'utf8'), btwSb);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'context-menu-btw.js'), 'utf8'), btwSb);
  btwSb.__agPrismContextMenu.destroy();

  const ctl = btwSb.__agPrismContextMenu.createContextMenuController({
    doc,
    win: fakeWin,
    zones: btwSb.__agPrismContextMenuZones,
    i18n: btwSb.__agPrismContextMenuI18n,
    stepDelayMs: 0,
  });
  try {
    let ch23ShadowCtxCalls = 0;
    const earBtn = makeNode('button', { class: 'ag-pe-ear', 'data-testid': 'prism-prompt-enhancer-btn' });
    let stopImmCount = 0;
    let stopPropCount = 0;
    const peEv = {
      type: 'contextmenu',
      target: peFull, // Shadow DOM retargeted host as seen by window capture listener
      clientX: 120,
      clientY: 200,
      shiftKey: false,
      defaultPrevented: false,
      composedPath: () => [earBtn, peFull, compBox, root, doc.body, fakeWin],
      preventDefault() { this.defaultPrevented = true; },
      stopImmediatePropagation() { stopImmCount += 1; },
      stopPropagation() { stopPropCount += 1; },
    };
    for (const fn of winCapListeners.get('contextmenu') || []) fn(peEv);
    if (!stopImmCount && !stopPropCount) ch23ShadowCtxCalls += 1;

    assert.equal(peEv.defaultPrevented, false, 'Ch16 capture handler must not preventDefault() on Ch23 host');
    assert.equal(stopImmCount, 0, 'Ch16 capture handler must not stopImmediatePropagation() on Ch23 host');
    assert.equal(stopPropCount, 0, 'Ch16 capture handler must not stopPropagation() on Ch23 host');
    assert.equal(ch23ShadowCtxCalls, 1, 'Ch23 shadowRoot bubble contextmenu handler must remain reachable');
    assert.equal(ctl.isOpen(), false);

    // Sanity: right-clicking normal message in conversation-view still triggers Ch16
    const msgEv = {
      type: 'contextmenu',
      target: msgNode,
      clientX: 140,
      clientY: 220,
      shiftKey: false,
      defaultPrevented: false,
      composedPath: () => [msgNode, convBox, root, doc.body, fakeWin],
      preventDefault() { this.defaultPrevented = true; },
      stopImmediatePropagation() { stopImmCount += 1; },
      stopPropagation() { stopPropCount += 1; },
    };
    for (const fn of winCapListeners.get('contextmenu') || []) fn(msgEv);
    assert.equal(msgEv.defaultPrevented, true);
    assert.equal(ctl.isOpen(), true);
  } finally {
    ctl.destroy();
  }
});

test('12. Bug B: right-clicking .ag-cf-inline-single / .ag-cf-step-thumb / full-res <img> forwards mediaId & fullSrc to openSingle', () => {
  const doc = { querySelector: () => null, querySelectorAll: () => [] };
  const fakeWin = {};
  const zoneSb = { window: fakeWin, document: doc };
  zoneSb.globalThis = zoneSb;
  vm.runInNewContext(fs.readFileSync(ZONES_PATH, 'utf8'), zoneSb);
  const actSb = { window: fakeWin, document: doc };
  actSb.globalThis = actSb;
  vm.runInNewContext(fs.readFileSync(ACTIONS_PATH, 'utf8'), actSb);

  const zones = zoneSb.__agPrismContextMenuZones;
  const actions = actSb.__agPrismContextMenuActions;

  const conv = makeNode('div', { 'data-testid': 'conversation-view' });
  const inlineCard = makeNode('button', { class: 'ag-cf-inline-single', 'data-ag-cf-media-id': 'fedcba9876543210fedcba9876543210' });
  const inlineImg = makeNode('img', { src: 'blob:http://127.0.0.1/thumb-1', alt: 'shot.png', 'data-ag-cf-media-id': 'fedcba9876543210fedcba9876543210' });
  inlineCard.appendChild(inlineImg);
  conv.appendChild(inlineCard);

  const hitInline = zones.detectContextZone(inlineImg, { doc, win: fakeWin });
  assert.equal(hitInline?.kind, 'image');
  assert.equal(hitInline?.thumbNode, inlineCard, 'detectContextZone must capture .ag-cf-inline-single as thumbNode');
  assert.equal(hitInline?.mediaId, 'fedcba9876543210fedcba9876543210');

  // When thumbNode is absent, openImageInLightbox forwards mediaId + fullSrc + node to openSingle
  const openedSpecs = [];
  fakeWin.__agPrismGalleryLightbox = { openSingle: (spec) => { openedSpecs.push(spec); return true; } };
  const directImg = makeNode('img', { src: 'blob:http://127.0.0.1/thumb-2', alt: 'chart.png', 'data-ag-cf-media-id': '00112233445566778899aabbccddeeff', 'data-ag-cf-full': '/static/artifacts/c/chart.png' });
  conv.appendChild(directImg);
  const hitDirect = zones.detectContextZone(directImg, { doc, win: fakeWin });
  assert.equal(hitDirect?.thumbNode, null);
  assert.equal(actions.openImageInLightbox(hitDirect, doc, fakeWin, null, null, 'zh-CN'), true);
  assert.equal(openedSpecs.length, 1);
  assert.equal(openedSpecs[0].mediaId, '00112233445566778899aabbccddeeff');
  assert.equal(openedSpecs[0].fullSrc, '/static/artifacts/c/chart.png');
  assert.equal(openedSpecs[0].src, '/static/artifacts/c/chart.png');
});

test('Delayed paste cancels after edits, selection changes or detachment, including image reads', async () => {
  const zones = loadZones();
  for (const mode of ['moved', 'edited', 'detached', 'image', 'textarea', 'unchanged']) {
    const { doc } = makeDoc(), ed = makeNode(mode === 'textarea' ? 'textarea' : 'div', {}, 'FIRST SECOND');
    const range = { startContainer: ed, endContainer: ed, startOffset: 0, endOffset: 5 };
    doc.getSelection = () => ({ rangeCount: 1, getRangeAt: () => range });
    if (mode === 'textarea') { ed.value = ed.textContent; ed.selectionStart = 0; ed.selectionEnd = 5; }
    const pending = Promise.withResolvers();
    const clipboard = mode === 'image' ? {
      read: async () => [{ types: ['image/png'], getType: () => pending.promise }],
    } : { readText: () => pending.promise };
    let writes = 0;
    const write = () => { writes++; return true; };
    const spec = zones.buildMenuSpec({ zone: 'composer', editor: ed, target: ed, savedRange: { ...range } }, {
      doc, win: { navigator: { clipboard } },
      draftDom: { insertOrReplaceEditorPlainText: write, attachImageFileToEditor: write },
    });
    const paste = spec.quickActions.find(q => q.id === 'pastePlain').run();
    await Promise.resolve();
    if (mode === 'edited') ed.textContent = 'FIRST EDITED';
    if (mode === 'detached') ed.isConnected = false;
    if (mode === 'moved' || mode === 'image') range.startOffset = 2;
    if (mode === 'textarea') ed.selectionEnd = 7;
    pending.resolve(mode === 'image' ? new Blob(['image']) : 'PASTE');
    assert.equal(await paste, mode === 'unchanged', mode);
    assert.equal(writes, mode === 'unchanged' ? 1 : 0, mode);
  }
});

test('13. #463 regression: composer paste/clear work independently without Ch25 draftDom (Lexical text, image clipboard, empty toast)', async () => {
  const zones = loadZones();
  const { doc } = makeDoc();

  // 1) Lexical command insertion & clear without draftDom
  const cmdKeyIns = { type: 'CONTROLLED_TEXT_INSERTION_COMMAND' };
  const cmdKeySelAll = { type: 'SELECT_ALL_COMMAND' };
  const dispatched = [];
  const lexEd = makeNode('div', { contenteditable: 'true', 'data-lexical-editor': 'true' }, '');
  lexEd.__lexicalEditor = {
    _commands: new Map([[cmdKeyIns, []], [cmdKeySelAll, []]]),
    dispatchCommand(cmd, payload) {
      dispatched.push([cmd.type, payload]);
      if (cmd === cmdKeyIns) lexEd.textContent = payload === '' ? '' : (lexEd.textContent || '') + payload;
      return true;
    },
  };

  let clipText = 'hello-no-ch25';
  const toasts = [];
  const win1 = {
    navigator: { clipboard: { readText: async () => clipText } },
  };
  const spec1 = zones.buildMenuSpec(
    { zone: 'composer', kind: 'composer', editor: lexEd, hasSelection: false, hasText: true, target: lexEd },
    { doc, win: win1, onToast: (msg, tone) => toasts.push([msg, tone]) }
  );
  const pasteBtn1 = spec1.quickActions.find((q) => q.id === 'pastePlain');
  assert.equal(await pasteBtn1.run(), true);
  assert.equal(lexEd.textContent, 'hello-no-ch25');
  assert.deepEqual(dispatched, [['CONTROLLED_TEXT_INSERTION_COMMAND', 'hello-no-ch25']]);

  const clearBtn1 = spec1.items.find((it) => it.id === 'clearComposer');
  assert.equal(clearBtn1.run(), true);
  assert.equal(lexEd.textContent, '');
  assert.deepEqual(dispatched.slice(1), [['SELECT_ALL_COMMAND', null], ['CONTROLLED_TEXT_INSERTION_COMMAND', '']]);

  // 2) ClipboardEvent paste fallback when __lexicalEditor is absent + DataTransfer/ClipboardEvent present
  const pasteEvents = [];
  class FakeDT { constructor() { this.data = {}; this.items = { files: [], add(f) { this.files.push(f); } }; } setData(t, v) { this.data[t] = v; } }
  class FakeCE { constructor(type, init = {}) { this.type = type; this.bubbles = Boolean(init.bubbles); this.cancelable = Boolean(init.cancelable); this.clipboardData = init.clipboardData || null; this.defaultPrevented = false; } preventDefault() { this.defaultPrevented = true; } }
  class FakeFile { constructor(parts, name, opts = {}) { this.parts = parts; this.name = name; this.type = opts.type || ''; } }
  const fallbackEd = makeNode('div', { contenteditable: 'true', 'data-lexical-editor': 'true' }, '');
  fallbackEd.dispatchEvent = (ev) => {
    pasteEvents.push(ev);
    if (ev.clipboardData?.data?.['text/plain']) ev.preventDefault();
  };
  assert.equal(zones.pastePlainIntoComposer(fallbackEd, 'via-ce', { doc, win: { DataTransfer: FakeDT, ClipboardEvent: FakeCE } }), true);
  assert.equal(pasteEvents.length, 1);
  assert.equal(pasteEvents[0].clipboardData.data['text/plain'], 'via-ce');

  // 3) navigator.clipboard.read() image paste without draftDom dispatches File via ClipboardEvent('paste')
  const imgEvents = [];
  fallbackEd.dispatchEvent = (ev) => { imgEvents.push(ev); ev.preventDefault(); };
  const winImg = {
    DataTransfer: FakeDT,
    ClipboardEvent: FakeCE,
    File: FakeFile,
    navigator: {
      clipboard: {
        async read() {
          return [{ types: ['image/png'], async getType() { return { size: 4 }; } }];
        },
        async readText() { return ''; },
      },
    },
  };
  const specImg = zones.buildMenuSpec(
    { zone: 'composer', kind: 'composer', editor: fallbackEd, hasSelection: false, hasText: false, target: fallbackEd },
    { doc, win: winImg, onToast: (msg, tone) => toasts.push([msg, tone]) }
  );
  assert.equal(await specImg.quickActions.find((q) => q.id === 'pastePlain').run(), true);
  assert.equal(imgEvents.length, 1);
  assert.equal(imgEvents[0].clipboardData.items.files[0]?.name, 'paste.png');
  assert.equal(imgEvents[0].clipboardData.items.files[0]?.type, 'image/png');

  // 4) Empty clipboard emits warn toast instead of failing silently
  clipText = '';
  const specEmpty = zones.buildMenuSpec(
    { zone: 'composer', kind: 'composer', editor: lexEd, hasSelection: false, hasText: false, target: lexEd },
    { doc, win: win1, onToast: (msg, tone) => toasts.push([msg, tone]) }
  );
  assert.equal(await specEmpty.quickActions.find((q) => q.id === 'pastePlain').run(), false);
  assert.equal(toasts.length, 1);
  assert.equal(toasts[0][1], 'warn');
});
