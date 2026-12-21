// Obsidian Prism -- Ch16 Four-Zone Context Detector & Menu Spec Builder (vendor/context-menu/context-menu-zones.js)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const COMP_CE = '[data-testid="agent-input-box"] [contenteditable], [data-testid="agent-input-box"] textarea, #antigravity\\.agentSidePanelInputBox [contenteditable], .surface-composer-card [contenteditable], [data-testid="subagent-tab-composer"] [contenteditable], [data-testid="side-question-panel"] [contenteditable], [data-testid="subagent-tab-composer"] textarea';
  const COMP_BOX = '[data-testid="agent-input-box"], #antigravity\\.agentSidePanelInputBox, .surface-composer-card, [data-testid="subagent-tab-composer"]';
  const SIDEBAR_BOX = '[data-testid="conversation-list-sidebar"], [data-testid="sidebar"], .ag-prism-partitions-root';
  const AUX_STRIP = '[data-side-panel-strip]';
  const AUX_TAB = '[role="tab"], [data-tab-id], .agy-aux-tab, [data-ag-vtabs-tab="1"]';
  const AUX_BODY = '[data-side-panel-body], [data-side-panel-focus-scope="true"]';
  const CONV_BOX = '[data-testid="conversation-view"], [data-testid="autoscroll-viewport"], [data-testid="side-question-panel"], [data-testid="subagent-tab-conversation"], [data-testid="side-question-tab-conversation"], .ag-prism-codex-flow';
  const DIFF_SEL = '[data-ag-diff-chip="1"], [data-ag-diff-uri], [data-testid="diff-line-count"], .ag-prism-codex-diff-chip, [data-testid="view-file-step"][data-uri]';
  const FILE_SEL = '[data-testid="entity-pill"], .ag-prism-thought-file-pill, .inline-pill[data-uri], .inline-pill[data-path], .ag-omni-pill[data-omni-kind="path"], .ag-omni-autolink[data-omni-path], [data-omni-file], [data-omni-path], a[href^="file:"], a[href^="vscode-file:"], a[href^="antigravity-ide://file"], a[data-uri], [data-testid="attached-context-pill"], [data-testid="user-message-document-chip"], [data-testid="artifact-card"], [data-testid="bubble-artifact-card"], [data-testid="artifact-row"]';
  const LINK_SEL = 'a[href^="http://"], a[href^="https://"], .ag-omni-pill[data-omni-kind="url"], .ag-omni-autolink[data-omni-url]';
  const MSG_SEL = '[data-testid="user-message-bubble"], [data-testid="user-message"], [data-testid="assistant-message"], [data-testid="planner-response-text"], [data-message-id], [data-turn-index], .agy-user-bubble';
  const TURN_SEL = '[data-turn-index], [data-step-index], [data-message-id], [data-testid="user-message-bubble"], [data-testid="assistant-message"], [data-testid="planner-response-text"], .ag-prism-codex-turn';

  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const getDoc = (el, env) => env?.doc || el?.ownerDocument || G.document || null;
  const getWin = (doc, env) => env?.win || doc?.defaultView || (typeof window !== 'undefined' ? window : G);
  const getBridge = (win, env) => env?.bridge || win?.__agPrismHostLsBridge || G.__agPrismHostLsBridge || null;
  const getI18n = (win, env) => env?.i18n || win?.__agPrismContextMenuI18n || G.__agPrismContextMenuI18n || null;
  const getShare = (win, env) => env?.share || win?.__agPrismContextMenuShareCard || win?.__agPrismContextMenuShare || G.__agPrismContextMenuShareCard || G.__agPrismContextMenuShare || null;
  const getDraftDom = (win, env) => env?.draftDom || win?.__agPrismComposerDraftsDom || G.__agPrismComposerDraftsDom || null;
  const getStrictFocus = (win, env) => env?.strictFocus || win?.__agPrismStrictInputFocus || G.__agPrismStrictInputFocus || null;

  const txt = (lang, key, vars, env, win) => {
    const mod = getI18n(win, env);
    return mod?.t ? mod.t(lang, key, vars) : key;
  };

  function resolveLang(doc, win, env) {
    const mod = getI18n(win, env);
    return mod?.resolveLang ? mod.resolveLang(doc, win, env?.cfg) : 'en';
  }

  const YIELD_TARGET_SEL = '[data-ag-prism-ctx-menu="1"], .ag-prism-share-backdrop, .ag-pe-root, [data-ag-prism-pe-owned="1"], .ces-ag-effort-row, [data-ces-panel-shell="1"], [data-ag-ext-plugin="1"], iframe, webview, [data-ag-vtabs-hole="1"], [data-browser-hole]:not([data-browser-hole="false"])';

  function isBrowserHoleNode(node, doc) {
    if (!node || typeof node.closest !== 'function') return false;
    const tag = String(node.tagName || '').toLowerCase();
    if (tag === 'iframe' || tag === 'webview' || tag === 'object' || tag === 'embed') return true;
    if (node.matches?.(YIELD_TARGET_SEL) || node.closest(YIELD_TARGET_SEL)) return true;
    for (let cur = node; cur; cur = cur.parentElement || cur.parentNode) {
      if (typeof cur.getAttribute === 'function' && str(cur.getAttribute('data-testid')).startsWith('prism-prompt-enhancer-')) return true;
    }
    if (doc && node.ownerDocument && node.ownerDocument !== doc) {
      const fe = node.ownerDocument?.defaultView?.frameElement;
      const src = str(fe?.getAttribute?.('src'));
      if (!fe || /^plugin:\/\//i.test(src) || /^https?:\/\//i.test(src) || fe.hasAttribute?.('data-cross-origin')) return true;
    }
    const bodyHole = doc?.body?.getAttribute?.('data-has-browser-hole') === 'true';
    if (bodyHole && node.closest(AUX_BODY) && !node.closest(AUX_STRIP)) return true;
    return false;
  }

  function isBrowserHoleTarget(target, doc, env) {
    if (isBrowserHoleNode(target, doc)) return true;
    const path = env?.composedPath;
    if (Array.isArray(path)) {
      for (let i = 0; i < path.length; i++) {
        const n = path[i];
        if (n && n !== target && (n.nodeType === 1 || (n.nodeType === undefined && typeof n.tagName === 'string')) && isBrowserHoleNode(n, doc)) return true;
      }
    }
    return false;
  }

  function readSelectionText(selection, target, win, doc) {
    if (typeof selection === 'string') return selection.trim();
    if (selection && typeof selection.toString === 'function') {
      const s = String(selection.toString() || '').trim();
      if (s) return s;
    }
    try {
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') && typeof target.selectionStart === 'number') {
        const sub = String(target.value || '').slice(target.selectionStart, target.selectionEnd || 0).trim();
        if (sub) return sub;
      }
      const s = String(win?.getSelection?.()?.toString?.() || doc?.getSelection?.()?.toString?.() || '').trim();
      if (s) return s;
    } catch {}
    return '';
  }

  function readFileRef(el) {
    if (!el || typeof el.getAttribute !== 'function') return '';
    for (const a of ['data-omni-file', 'data-omni-path', 'data-ag-diff-uri', 'data-uri', 'data-file-path', 'data-path', 'data-href', 'href', 'title']) {
      const v = str(el.getAttribute(a));
      if (v && (a === 'data-omni-file' || a === 'data-omni-path' || /^(?:file|vscode-file|antigravity-ide):/i.test(v) || v.includes('/') || v.includes('\\'))) return v;
    }
    return '';
  }

  function collectTurnTurns(target, doc) {
    const turns = [];
    const scope = target?.closest?.(CONV_BOX) || doc;
    if (!scope?.querySelectorAll) return turns;
    const nodes = scope.querySelectorAll('[data-testid="user-message-bubble"], [data-testid="user-message"], [data-testid="assistant-message"], [data-testid="planner-response-text"]');
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const testId = str(n.getAttribute?.('data-testid'));
      const role = testId.includes('user') ? 'user' : 'assistant';
      const text = str(n.textContent);
      if (text) turns.push({ role, text, el: n });
    }
    return turns;
  }

  function extractBaseMeta(target, doc, win, env) {
    const bridge = getBridge(win, env);
    const stepMeta = bridge?.readStepMeta?.(target) || null;
    const turnEl = target?.closest?.(TURN_SEL) || null;
    const turnMeta = bridge?.readTurnMeta?.(turnEl || target) || null;
    let cascadeId = stepMeta?.cascadeId || turnMeta?.cascadeId || '';
    if (!cascadeId && bridge?.readCascadeId) cascadeId = str(bridge.readCascadeId(target));
    if (!cascadeId) {
      const ce = target?.closest?.('[data-cascade-id]');
      cascadeId = str(ce?.getAttribute?.('data-cascade-id'));
    }
    const rawStep = target?.closest?.('[data-step-index]')?.getAttribute?.('data-step-index');
    const stepIndex = Number.isFinite(stepMeta?.stepIndex) ? stepMeta.stepIndex
      : Number.isFinite(turnMeta?.stepIndex) ? turnMeta.stepIndex
        : (rawStep !== null && rawStep !== undefined && rawStep !== '' && Number.isFinite(Number(rawStep)) ? Number(rawStep) : null);
    return { cascadeId: cascadeId || null, stepIndex, turnEl, stepMeta, turnMeta };
  }

  function detectContextZone(target, selection, env = {}) {
    const doc = getDoc(target, env);
    const win = getWin(doc, env);
    if (!target || isBrowserHoleTarget(target, doc, env)) return null;
    const selectedText = readSelectionText(selection, target, win, doc);
    const meta = extractBaseMeta(target, doc, win, env);

    // Zone 3: Composer / Lexical input box
    const ce = target.closest?.(COMP_CE) || (target.matches?.(COMP_BOX) ? target.querySelector?.('[contenteditable], textarea') : null);
    if (ce) {
      const draftDom = getDraftDom(win, env);
      const rawVal = (ce.tagName === 'TEXTAREA' || ce.tagName === 'INPUT') ? ce.value : ce.textContent;
      const val = draftDom?.readEditorPlainText ? draftDom.readEditorPlainText(ce) : String(rawVal ?? '').trim();
      return {
        zone: 'composer', kind: 'composer', target, editor: ce,
        isLexical: ce.getAttribute?.('contenteditable') === 'true',
        selectedText, hasSelection: Boolean(selectedText), hasText: Boolean(val),
        savedRange: env.savedRange || null,
        ...meta,
      };
    }

    // Zone 2: Left conversation sidebar — yield completely to host native menus/kebab
    if (target.closest?.(SIDEBAR_BOX)) return null;

    // Zone 4 (Tabs): Right aux tab strip
    const strip = target.closest?.(AUX_STRIP);
    if (strip) {
      const tab = target.closest?.(AUX_TAB);
      const actMod = win?.__agPrismContextMenuActions || G.__agPrismContextMenuActions;
      const tabCtx = { zone: 'aux', kind: tab ? 'aux-tab' : 'aux-strip', target, stripEl: strip, tabEl: tab || null, tabId: str(tab?.getAttribute?.('data-tab-id') || tab?.getAttribute?.('id')), tabTitle: str(tab?.getAttribute?.('title') || tab?.getAttribute?.('aria-label') || tab?.textContent), filePath: readFileRef(tab) || '', selectedText, ...meta };
      if (tab && actMod?.resolveLocalPath) tabCtx.filePath = actMod.resolveLocalPath(tabCtx, win, doc) || tabCtx.filePath;
      return tabCtx;
    }

    const auxBody = target.closest?.(AUX_BODY);
    if (auxBody && !target.closest?.(CONV_BOX)) {
      const isArtifact = Boolean(auxBody.closest?.('[data-testid="artifact-view"]') || auxBody.querySelector?.('[data-testid="artifact-view"]'));
      const linkEl = target.closest?.('a[href]'), href = str(linkEl?.getAttribute?.('href'));
      const imgEl = !linkEl ? (target.tagName === 'IMG' ? target : target.closest?.('img')) : null;
      if (imgEl && !imgEl.closest?.(AUX_STRIP)) {
        return { zone: 'aux', kind: 'aux-image', target, node: imgEl, bodyEl: auxBody, isArtifact, src: str(imgEl.getAttribute?.('src') || imgEl.src || imgEl.currentSrc), alt: str(imgEl.getAttribute?.('alt') || imgEl.alt), selectedText, ...meta };
      }
      const codeEl = !linkEl ? target.closest?.('pre code, pre, [data-testid="code-block"]') : null;
      const langCls = codeEl ? String(codeEl.className || '').match(/\blanguage-([a-z0-9_+-]+)/i) : null;
      const codeText = codeEl ? String(codeEl.textContent || '') : '';
      const filePath = readFileRef(target) || readFileRef(auxBody);
      return {
        zone: 'aux', kind: href ? 'aux-link' : codeEl ? 'aux-code' : 'aux-preview',
        target, bodyEl: auxBody, isArtifact, isWorkspaceFile: Boolean(filePath && !isArtifact),
        filePath, href, codeText, codeLang: langCls ? langCls[1].toLowerCase() : '',
        previewText: str(selectedText || auxBody.textContent), selectedText, ...meta,
      };
    }

    // Zone 1: Conversation stream (deep-first: diff-chip > file-chip > image > code-block > message-bubble)
    const diffEl = target.closest?.(DIFF_SEL);
    if (diffEl) return { zone: 'conversation', kind: 'diff-chip', target, node: diffEl, selectedText, uri: readFileRef(diffEl) || meta.stepMeta?.uri || '', rawUri: str(diffEl.getAttribute?.('data-uri') || diffEl.getAttribute?.('data-ag-diff-uri')), isExpanded: diffEl.getAttribute?.('data-ag-inline-diff-open') === '1', ...meta };
    const fileEl = target.closest?.(FILE_SEL);
    if (fileEl) return { zone: 'conversation', kind: 'file-chip', target, node: fileEl, selectedText, uri: readFileRef(fileEl) || meta.stepMeta?.uri || '', rawUri: str(fileEl.getAttribute?.('data-uri') || fileEl.getAttribute?.('href')), label: str(fileEl.textContent), ...meta };
    const linkEl = target.closest?.(LINK_SEL);
    if (linkEl) {
      const actMod = win?.__agPrismContextMenuActions || G.__agPrismContextMenuActions;
      const rawUrl = str(linkEl.getAttribute?.('data-omni-url') || linkEl.getAttribute?.('href'));
      const okUrl = actMod?.safeHttpUrl ? actMod.safeHttpUrl(rawUrl) : (/^https?:\/\/\S/i.test(rawUrl) ? rawUrl : '');
      if (okUrl) return { zone: 'conversation', kind: 'link', target, node: linkEl, selectedText, href: okUrl, label: str(linkEl.textContent), ...meta };
    }
    if (Number.isFinite(env.clientX) && Number.isFinite(env.clientY)) {
      const omni = env.omni || win?.__agPrismOmni || G.__agPrismOmni;
      const hit = typeof omni?.hitTestAtPoint === 'function' ? omni.hitTestAtPoint(env.clientX, env.clientY) : null;
      if (hit?.kind === 'file' && hit.filePath) {
        return { zone: 'conversation', kind: 'file-chip', target, node: target, selectedText, uri: hit.filePath + (hit.lineStart ? ':' + hit.lineStart : ''), rawUri: '', label: hit.rawText || hit.filePath, ...meta };
      }
      if (hit?.kind === 'url' && hit.url) {
        const actMod = win?.__agPrismContextMenuActions || G.__agPrismContextMenuActions;
        const okUrl = actMod?.safeHttpUrl ? actMod.safeHttpUrl(hit.url) : (/^https?:\/\/\S/i.test(hit.url) ? hit.url : '');
        if (okUrl) return { zone: 'conversation', kind: 'link', target, node: target, selectedText, href: okUrl, label: hit.rawText || okUrl, ...meta };
      }
    }
    const thumbEl = target.closest?.('.ag-cf-thumb, .ag-cf-inline-single, .ag-cf-inline-cell, .ag-cf-step-thumb, .ag-prism-codex-gallery-item, .ag-prism-codex-gallery-card');
    const imgEl = target.tagName === 'IMG' ? target : thumbEl?.querySelector?.('img') || null;
    if (imgEl && !imgEl.closest?.('[data-side-panel-strip]')) {
      return {
        zone: 'conversation', kind: 'image', target, node: imgEl, thumbNode: thumbEl || null, selectedText,
        src: str(imgEl.getAttribute?.('src') || imgEl.src || imgEl.currentSrc),
        alt: str(imgEl.getAttribute?.('alt') || imgEl.alt || thumbEl?.getAttribute?.('aria-label') || thumbEl?.getAttribute?.('title')),
        mediaId: str(imgEl.getAttribute?.('data-ag-cf-media-id') || thumbEl?.getAttribute?.('data-ag-cf-media-id')),
        fullSrc: str(imgEl.getAttribute?.('data-ag-cf-full') || thumbEl?.getAttribute?.('data-ag-cf-full')),
        ...meta,
      };
    }
    const codeEl = target.closest?.('pre code, pre, [data-testid="code-block"]');
    if (codeEl) {
      const langCls = String(codeEl.className || '').match(/\blanguage-([a-z0-9_+-]+)/i);
      return { zone: 'conversation', kind: 'code-block', target, node: codeEl, selectedText, codeText: String(codeEl.textContent || ''), codeLang: langCls ? langCls[1].toLowerCase() : '', ...meta };
    }
    const msgEl = target.closest?.(MSG_SEL) || (target.closest?.(CONV_BOX) ? target : null);
    if (msgEl) return { zone: 'conversation', kind: 'message-bubble', target, node: msgEl, selectedText, messageText: str(msgEl.textContent), turns: collectTurnTurns(msgEl, doc), ...meta };
    return null;
  }

  async function openTurnAllDiffs(ctx, env = {}) {
    const doc = getDoc(ctx?.target, env);
    const win = getWin(doc, env);
    const lang = resolveLang(doc, win, env);
    const bridge = getBridge(win, env);
    const turnRoot = ctx?.turnEl || ctx?.node?.closest?.(TURN_SEL) || doc;
    let opened = 0;
    const chips = turnRoot?.querySelectorAll?.('[data-ag-diff-chip="1"]:not([data-ag-inline-diff-open="1"])') || [];
    for (let i = 0; i < chips.length; i++) {
      chips[i].click?.();
      opened++;
    }
    if (ctx?.cascadeId && ctx?.stepIndex !== null && ctx?.stepIndex !== undefined && typeof bridge?.callLs === 'function') {
      const res = await bridge.callLs('getTurnDiff', { cascadeId: ctx.cascadeId, stepIndex: ctx.stepIndex });
      if (res || opened > 0) return { ok: true, opened, lsDiff: res || null };
    }
    if (opened > 0) return { ok: true, opened, lsDiff: null };
    env.onToast?.(txt(lang, 'noTurnDiff', null, env, win), 'warn');
    return { ok: false, opened: 0 };
  }

  function findLexCmd(lex, name) {
    if (!lex || !lex._commands || typeof lex._commands.keys !== 'function') return null;
    for (const k of lex._commands.keys()) { if (k && k.type === name) return k; }
    return null;
  }

  function fireInputEv(ed, win, data) {
    const Ev = win?.InputEvent || win?.Event || (typeof Event === 'function' ? Event : null);
    if (Ev && typeof ed?.dispatchEvent === 'function') ed.dispatchEvent(new Ev('input', data !== undefined ? { bubbles: true, data } : { bubbles: true }));
  }

  function setFieldVal(win, ed, nv, pos) {
    const pr = ed.tagName === 'TEXTAREA' ? win?.HTMLTextAreaElement?.prototype : win?.HTMLInputElement?.prototype;
    const desc = pr ? Object.getOwnPropertyDescriptor(pr, 'value') : null;
    if (desc && typeof desc.set === 'function') desc.set.call(ed, nv); else ed.value = nv;
    try { if (typeof ed.setSelectionRange === 'function') ed.setSelectionRange(pos, pos); } catch {}
    fireInputEv(ed, win, nv);
  }

  function dispatchLexPaste(win, ed, fillFn) {
    const DT = win?.DataTransfer || (typeof DataTransfer === 'function' ? DataTransfer : null);
    const CE = win?.ClipboardEvent || (typeof ClipboardEvent === 'function' ? ClipboardEvent : null);
    if (!DT || !CE) return false;
    const dt = new DT();
    fillFn(dt);
    const ev = new CE('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    if (!ev.clipboardData) { try { Object.defineProperty(ev, 'clipboardData', { value: dt, configurable: true }); } catch {} }
    ed.dispatchEvent?.(ev);
    return Boolean(ev.defaultPrevented || ed.getAttribute?.('data-lexical-editor') === 'true');
  }

  // DOM Ranges are live. Snapshot their endpoints before awaiting clipboard permission or data.
  function capturePasteTarget(ed, doc, win) {
    const field = typeof ed?.value === 'string';
    const position = () => {
      if (field) return [ed.value, ed.selectionStart, ed.selectionEnd];
      const sel = doc?.getSelection?.() || win?.getSelection?.();
      const r = sel?.rangeCount ? sel.getRangeAt?.(0) : null;
      return r ? [ed.textContent, r.startContainer, r.startOffset, r.endContainer, r.endOffset]
        : [ed.textContent, sel?.anchorNode, sel?.anchorOffset, sel?.focusNode, sel?.focusOffset];
    };
    const before = position(), active = doc?.activeElement;
    return () => {
      if (ed.isConnected === false || (doc?.activeElement !== active && doc?.activeElement !== ed)) return false;
      const after = position();
      return before.every((value, i) => value === after[i]);
    };
  }

  function pastePlainIntoComposer(editor, text, env = {}, savedRange = null) {
    const doc = getDoc(editor, env);
    const win = getWin(doc, env);
    if (!editor) return false;
    const strict = getStrictFocus(win, env);
    const draftDom = getDraftDom(win, env);
    try { strict?.allowReturnFocus?.(doc, editor, 280); } catch {}
    if (typeof editor.focus === 'function') {
      try { editor.focus({ preventScroll: true }); } catch { try { editor.focus(); } catch {} }
    }
    if (typeof draftDom?.insertOrReplaceEditorPlainText === 'function') {
      return Boolean(draftDom.insertOrReplaceEditorPlainText(win, doc, editor, text, savedRange));
    }
    if (typeof draftDom?.writeEditorPlainText === 'function') {
      const cur = draftDom.readEditorPlainText ? draftDom.readEditorPlainText(editor) : '';
      const next = cur && text ? cur + text : String(text || '');
      return Boolean(draftDom.writeEditorPlainText(win, doc, editor, next));
    }
    const s = String(text || '');
    if ('value' in editor && (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT')) {
      const a = typeof editor.selectionStart === 'number' ? editor.selectionStart : String(editor.value || '').length;
      const b = typeof editor.selectionEnd === 'number' ? editor.selectionEnd : a;
      if (typeof editor.setRangeText === 'function') {
        editor.setRangeText(s, a, b, 'end');
        fireInputEv(editor, win);
      } else {
        const cur = String(editor.value || '');
        setFieldVal(win, editor, cur.slice(0, a) + s + cur.slice(b), a + s.length);
      }
      return true;
    }
    const sel = doc?.getSelection?.() || win?.getSelection?.();
    if (savedRange && sel && typeof sel.removeAllRanges === 'function' && typeof sel.addRange === 'function') {
      try { if (typeof editor.contains !== 'function' || editor.contains(savedRange.startContainer)) { sel.removeAllRanges(); sel.addRange(savedRange); } } catch {}
    } else if (sel && typeof doc?.createRange === 'function' && typeof sel.removeAllRanges === 'function' && (!sel.anchorNode || (typeof editor.contains === 'function' && !editor.contains(sel.anchorNode)))) {
      try { const r = doc.createRange(); r.selectNodeContents?.(editor); r.collapse?.(false); sel.removeAllRanges(); sel.addRange(r); } catch {}
    }
    const lex = editor.__lexicalEditor;
    const insCmd = findLexCmd(lex, 'CONTROLLED_TEXT_INSERTION_COMMAND');
    if (lex && typeof lex.dispatchCommand === 'function' && insCmd && lex.dispatchCommand(insCmd, s)) return true;
    if (dispatchLexPaste(win, editor, (dt) => dt.setData?.('text/plain', s))) return true;
    try { if (typeof doc?.execCommand === 'function' && doc.execCommand('insertText', false, s)) return true; } catch {}
    editor.textContent = String(editor.textContent || '') + s;
    fireInputEv(editor, win, s);
    return true;
  }

  function findEditorForQuote(doc) {
    return doc?.querySelector?.('[data-testid="agent-input-box"] [contenteditable], [data-testid="agent-input-box"] textarea, .surface-composer-card [contenteditable]') || null;
  }

  async function quoteToActiveComposer(text, env, doc, win, rawOverride, label) {
    const raw = String(text || '').trim();
    const dd = getDraftDom(win, env);
    let targetInfo = null;
    if (typeof dd?.findActiveComposerEditor === 'function') {
      targetInfo = await dd.findActiveComposerEditor(doc, win);
    }
    const ed = targetInfo?.editor || findEditorForQuote(doc);
    if (!ed) return false;
    let ok = false;
    if (rawOverride == null && raw && typeof dd?.insertNativeQuotePill === 'function') {
      ok = Boolean(dd.insertNativeQuotePill(win, doc, ed, raw, label || 'Quote'));
    } else {
      const payload = rawOverride != null ? String(rawOverride) : raw.split('\n').map((l) => '> ' + l).join('\n') + '\n\n';
      ok = typeof dd?.appendEditorPlainText === 'function' ? Boolean(dd.appendEditorPlainText(win, doc, ed, payload)) : pastePlainIntoComposer(ed, payload, env);
    }
    if (ok && targetInfo?.target === 'main-hidden') {
      const lang = resolveLang(doc, win, env);
      env?.onToast?.(txt(lang, 'writtenMainHidden', null, env, win), 'info');
    }
    return ok;
  }

  function quoteToComposer(text, env, doc, label) {
    const win = getWin(doc, env);
    const dd = getDraftDom(win, env);
    if (typeof dd?.findActiveComposerEditor === 'function') return quoteToActiveComposer(text, env, doc, win, null, label);
    const ed = findEditorForQuote(doc);
    if (!ed) return false;
    if (typeof dd?.insertNativeQuotePill === 'function') return Boolean(dd.insertNativeQuotePill(win, doc, ed, text, label || 'Quote'));
    const quote = String(text || '').trim().split('\n').map((l) => '> ' + l).join('\n') + '\n\n';
    return pastePlainIntoComposer(ed, quote, env);
  }

  async function writeClipboard(win, text) {
    try {
      const cb = win?.navigator?.clipboard;
      if (typeof cb?.writeText !== 'function') return false;
      await cb.writeText(String(text || ''));
      return true;
    } catch { return false; }
  }
  async function copyWithToast(win, text, env, okMsg, failMsg) {
    const val = String(text || '');
    if (!val) { env?.onToast?.(failMsg || 'Empty', 'warn'); return false; }
    const ok = await writeClipboard(win, val);
    env?.onToast?.(ok ? okMsg : (failMsg || 'Copy failed'), ok ? 'ok' : 'warn');
    return ok;
  }

  function buildMenuSpec(ctx, env = {}) {
    if (!ctx) return null;
    const doc = getDoc(ctx.target, env);
    const win = getWin(doc, env);
    const lang = resolveLang(doc, win, env);
    const t = (k, v) => txt(lang, k, v, env, win);
    const share = getShare(win, env);
    const portal = env.portal || doc?.getElementById?.('ag-prism-overlay-portal') || doc?.body;
    const btwTrigger = env.triggerBtw || win?.__agPrismContextMenuBtw?.triggerBtw || (() => {});
    const artApi = win?.__agPrismArtifactPolish || G.__agPrismArtifactPolish || null;
    const actMod = win?.__agPrismContextMenuActions || G.__agPrismContextMenuActions || null;
    const copyToast = (text, okKey = 'copied') => copyWithToast(win, text, env, t(okKey), t('copyFailedToast'));
    const actDeps = { doc, win, env, t, copyWithToast, writeClipboard, quoteToComposer, openTurnAllDiffs, draftDom: getDraftDom(win, env), strictFocus: getStrictFocus(win, env) };
    const copyPayload = ctx.selectedText || ctx.codeText || ctx.uri || ctx.filePath || ctx.href || ctx.messageText || ctx.tabTitle || ctx.title || ctx.previewText || '';
    const qa = [];
    const items = [];
    const isFlatKind = ctx.kind === 'diff-chip' || ctx.kind === 'file-chip' || ctx.kind === 'link' || ctx.kind === 'aux-link';

    if (ctx.zone === 'conversation') {
      if (ctx.kind !== 'image' && !isFlatKind) {
        qa.push({ id: 'copy', icon: 'copy', label: t('railCopy'), run: () => copyToast(copyPayload) });
      }
      if (ctx.kind === 'diff-chip') {
        items.push(...(actMod?.buildDiffChipFlatMenu ? actMod.buildDiffChipFlatMenu(ctx, actDeps) : [
          { id: 'openTurnDiff', label: t('openTurnDiff'), run: () => openTurnAllDiffs(ctx, env) },
          { id: 'toggleDiff', label: ctx.isExpanded ? t('collapseDiff') : t('expandDiff'), run: () => ctx.node?.click?.() },
          { id: 'copyFilePath', label: t('copyFilePath'), run: () => copyToast(ctx.uri) },
          { id: 'quote', icon: 'quote', label: t('quoteReply'), run: () => quoteToComposer(copyPayload, env, doc) },
        ]));
      } else if (ctx.kind === 'file-chip') {
        items.push(...(actMod?.buildFileChipFlatMenu ? actMod.buildFileChipFlatMenu(ctx, actDeps) : [
          { id: 'openInSidebar', label: t('openInSidebar'), run: () => ctx.node?.click?.() },
          { id: 'copyFilePath', label: t('copyFilePath'), run: () => copyToast(ctx.uri) },
          { id: 'quote', icon: 'quote', label: t('quoteReply'), run: () => quoteToComposer(copyPayload, env, doc) },
          { id: 'askBtw', icon: 'btw', label: t('railAskBtw'), run: () => btwTrigger(copyPayload, ctx.target) },
        ]));
      } else if (ctx.kind === 'link') {
        const safeL = actMod?.safeHttpUrl ? actMod.safeHttpUrl(ctx.href) : (/^https?:\/\//i.test(str(ctx.href)) ? str(ctx.href) : '');
        if (safeL) items.push(...(actMod?.buildWebLinkFlatMenu ? actMod.buildWebLinkFlatMenu(ctx, actDeps) : [{ id: 'openLink', icon: 'openExternal', label: t('openLink'), run: () => win?.open?.(safeL, '_blank', 'noopener,noreferrer') }, { id: 'copyLink', icon: 'copy', label: t('copyLink'), run: () => copyToast(safeL) }]));
      } else if (ctx.kind === 'image') {
        items.push(
          { id: 'copyImage', icon: 'copy', label: t('copyImage'), run: () => share?.copyImageToClipboard?.(ctx.node, ctx.src, { doc, win, lang, onToast: env.onToast }) },
          { id: 'saveImage', icon: 'save', label: t('saveImage'), run: () => share?.saveImageToFile?.(ctx.node, ctx.src, ctx.alt, { doc, win, lang, onToast: env.onToast }) },
          { id: 'openImageLightbox', icon: 'eye', label: t('openImageLightbox'), run: () => actMod?.openImageInLightbox?.(ctx, doc, win, share, portal, lang) }
        );
        actMod?.appendLocalFileActions?.(items, ctx, actDeps);
      } else if (ctx.kind === 'code-block') {
        items.push(
          { id: 'quote', icon: 'quote', label: t('quoteReply'), run: () => quoteToComposer(ctx.codeText, env, doc) },
          { id: 'askBtw', icon: 'btw', label: t('railAskBtw'), run: () => btwTrigger(ctx.selectedText || ctx.codeText, ctx.target) },
          { id: 'saveCodeBlock', label: t('saveCodeBlock'), run: () => share?.saveCodeBlockToFile?.(ctx.codeText, { lang: ctx.codeLang, doc, win }) },
          {
            id: 'diffWithClipboard', label: t('diffWithClipboard'),
            run: async () => {
              let clipText = '';
              try { clipText = String((await win?.navigator?.clipboard?.readText?.()) || ''); } catch {}
              return share?.openClipboardDiffModal?.({ doc, win, portal, codeText: ctx.codeText, clipText, lang, onToast: env.onToast });
            },
          }
        );
      } else {
        items.push(
          { id: 'quote', icon: 'quote', label: t('quoteReply'), run: () => quoteToComposer(copyPayload, env, doc) },
          { id: 'askBtw', icon: 'btw', label: t('railAskBtw'), run: () => btwTrigger(copyPayload, ctx.target) },
          { id: 'openTurnDiff', label: t('openTurnDiff'), run: () => openTurnAllDiffs(ctx, env) }
        );
        if (ctx.turns?.length) {
          items.push({
            id: 'shareCard', label: t('shareCard'),
            submenu: [
              { id: 'openShareCard', label: t('shareCard'), run: () => share?.openShareCardModal?.({ doc, win, portal, turns: ctx.turns, lang, onToast: env.onToast }) },
              { id: 'exportMarkdown', label: t('exportMarkdown'), run: () => copyToast(share?.exportTurnsToMarkdown?.(ctx.turns, { lang }) || copyPayload, 'exportedMdToast') },
            ],
          });
        }
      }
    } else if (ctx.zone === 'sidebar') {
      return null;
    } else if (ctx.zone === 'composer') {
      const ed = ctx.editor;
      const pasteFromClip = async () => {
        if (!ed || ed.isConnected === false) return false;
        const unchanged = capturePasteTarget(ed, doc, win);
        const cb = win?.navigator?.clipboard;
        const dd = getDraftDom(win, env);
        let handled = false;
        if (typeof cb?.read === 'function') {
          try {
            const cItems = await cb.read();
            for (const item of cItems || []) {
              const imgTp = (item?.types || []).find((tp) => String(tp).startsWith('image/'));
              if (imgTp && typeof item.getType === 'function') {
                const blob = await item.getType(imgTp);
                if (blob) {
                  if (!unchanged()) return false;
                  const ext = (imgTp.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '') || 'png';
                  const FileCtor = win?.File || (typeof File === 'function' ? File : null);
                  const file = FileCtor ? new FileCtor([blob], 'paste.' + ext, { type: imgTp }) : blob;
                  if (typeof dd?.attachImageFileToEditor === 'function') handled = Boolean(dd.attachImageFileToEditor(win, doc, ed, file));
                  if (!handled && ed) handled = dispatchLexPaste(win, ed, (dt) => { dt.items?.add?.(file); });
                  if (handled) return true;
                }
              }
            }
            for (const item of cItems || []) {
              if (item?.types?.includes?.('text/plain') && typeof item.getType === 'function') {
                const tb = await item.getType('text/plain');
                const s = typeof tb?.text === 'function' ? await tb.text() : '';
                if (s) return unchanged() && pastePlainIntoComposer(ed, s, env, ctx.savedRange);
              }
            }
          } catch {}
        }
        const s = await cb?.readText?.().catch(() => '');
        if (s) return unchanged() && pastePlainIntoComposer(ed, s, env, ctx.savedRange);
        env?.onToast?.(t('diffEmptyClipboard'), 'warn');
        return false;
      };
      qa.push({ id: 'pastePlain', icon: 'clipboard', label: t('railPaste'), run: pasteFromClip });
      if (ctx.hasSelection) {
        qa.push({ id: 'copySelection', icon: 'copy', label: t('railCopy'), run: () => writeClipboard(win, ctx.selectedText) });
        qa.push({ id: 'cutSelection', icon: 'scissors', label: t('cutSelection'), run: () => actMod?.cutComposerSelection?.(ctx, actDeps) });
      }
      if (ctx.hasText) items.push({ id: 'selectAll', icon: 'selectAll', label: t('selectAll'), run: () => actMod?.selectAllComposer?.(ctx, actDeps) });
      items.push(
        {
          id: 'clearComposer', label: t('clearComposer'), disabled: !ctx.hasText,
          run: () => {
            const dd = getDraftDom(win, env);
            if (typeof dd?.writeEditorPlainText === 'function') return Boolean(dd.writeEditorPlainText(win, doc, ed, ''));
            if (ed) {
              if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') { setFieldVal(win, ed, '', 0); return true; }
              const lex = ed.__lexicalEditor;
              const selCmd = findLexCmd(lex, 'SELECT_ALL_COMMAND'), insCmd = findLexCmd(lex, 'CONTROLLED_TEXT_INSERTION_COMMAND');
              if (lex && typeof lex.dispatchCommand === 'function' && selCmd && insCmd && lex.dispatchCommand(selCmd, null) && lex.dispatchCommand(insCmd, '')) return true;
              try {
                if (typeof doc?.execCommand === 'function') {
                  if (typeof doc?.createRange === 'function' && typeof win?.getSelection === 'function') {
                    const r = doc.createRange(); r.selectNodeContents?.(ed);
                    const sel = win.getSelection(); sel?.removeAllRanges?.(); sel?.addRange?.(r);
                  }
                  if (doc.execCommand('delete')) return true;
                }
              } catch {}
              ed.textContent = '';
              fireInputEv(ed, win, '');
            }
            return true;
          },
        }
      );
    } else if (ctx.zone === 'aux') {
      actMod?.buildAuxZoneMenu?.(ctx, qa, items, { ...actDeps, share, portal, btwTrigger, artApi, copyPayload, lang });
    }

    const quickActions = qa.slice(0, 4), qaSet = new Set(quickActions.map((q) => q.id)), maxItems = isFlatKind && !quickActions.length ? 8 : (ctx.kind === 'aux-image' ? 6 : 5);
    const boundedItems = items.reduce((acc, it) => {
      if (!it) return acc;
      const n = acc.filter((x) => !x.separator).length;
      if (it.separator) { if (acc.length && !acc[acc.length - 1].separator && n < maxItems) acc.push(it); }
      else if (!qaSet.has(it.id) && n < maxItems) acc.push(it);
      return acc;
    }, []);
    if (boundedItems[boundedItems.length - 1]?.separator) boundedItems.pop();
    const totalRows = (quickActions.length > 0 ? 1 : 0) + boundedItems.length;
    return { zone: ctx.zone, kind: ctx.kind, lang, quickActions, items: boundedItems, totalRows, hasShiftFooter: false };
  }
  const api = { isBrowserHoleTarget, detectContextZone, buildMenuSpec, openTurnAllDiffs, pastePlainIntoComposer };
  G.__agPrismContextMenuZones = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismContextMenuZones = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
