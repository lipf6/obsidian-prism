// Obsidian Prism -- Ch25 Composer Drafts Stateless DOM & Text Helpers
// 无状态编辑器读写、纯文本规范化、作用域推导与多分屏识别（供 composer-drafts-client.js 消费）
(function (root) {
  'use strict';
  var G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  var MAX_CLIENT_TEXT = 32768;
  var SCOPE_RE = /^[A-Za-z0-9._:@+%\/-]{1,256}$/;

  // @host-compat composerEditor
  var ROOT_SEL = '[id="antigravity.agentSidePanelInputBox"],[data-testid="agent-input-box"]';
  var ED_SEL = '[data-lexical-editor="true"],[contenteditable="true"],textarea';
  var PANE_SEL = '[data-testid="conversation-view"],.conversation-view,.agy-conversation,[data-testid="chat-panel"],[data-tiling-pane]';
  var NON_MAIN_EXCL = '[data-testid="side-question-panel"],[data-testid="subagent-tab-conversation"],[role="dialog"],[aria-modal="true"],[data-testid="ag-prism-dock-host"],[data-ag-owned="1"]';
  var EXCL_SEL = '[data-side-panel-focus-scope="true"],' + NON_MAIN_EXCL;
  var CASCADE_SEL = '[data-cascade-id]';
  var PROJECT_ATTRS = ['data-project-id', 'data-workspace-id'];
  var BLOCK_TAGS = { P: 1, DIV: 1, LI: 1, BLOCKQUOTE: 1, PRE: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1 };

  var isFn = (val) => typeof val === 'function';
  var isStr = (val) => typeof val === 'string';
  var closestSafe = (el, sel) => (el && el.closest ? el.closest(sel) : null);
  var isExcluded = (el) => Boolean(closestSafe(el, EXCL_SEL));
  var getAttr = (el, key) => String((el && el.getAttribute && el.getAttribute(key)) || '').trim();
  var isLexAttr = (el) => getAttr(el, 'data-lexical-editor') === 'true';
  var normNewlines = (text) => String(text).replace(/\r\n?/g, '\n');
  var pickCtor = (win, name) => (win && win[name]) || G[name] || null;
  var getLexNode = (lex, name) => {
    var entry = lex && lex._nodes && isFn(lex._nodes.get) ? lex._nodes.get(name) : null;
    return typeof entry === 'function' ? entry : entry && entry.klass;
  };
  var getLexRoot = (lex) => {
    var st = lex._pendingEditorState || (isFn(lex.getEditorState) ? lex.getEditorState() : null);
    var root = st && st._nodeMap && isFn(st._nodeMap.get) ? st._nodeMap.get('root') : null;
    return root && isFn(root.getWritable) ? root.getWritable() : root;
  };
  var countQuotePills = (sc) => (isFn(sc?.querySelectorAll) ? sc.querySelectorAll('[data-testid="quote-scope-pill"]').length : 0);
  var selectEdRange = (doc, ed, collapse) => {
    if (!doc || !isFn(doc.createRange) || !isFn(doc.getSelection)) return;
    var sel = doc.getSelection(), rng = sel && isFn(sel.removeAllRanges) && isFn(sel.addRange) ? doc.createRange() : null;
    if (rng) { rng.selectNodeContents(ed); if (collapse && isFn(rng.collapse)) rng.collapse(false); sel.removeAllRanges(); sel.addRange(rng); }
  };
  function focusSafe(el) {
    try { el.focus({ preventScroll: true }); } catch { try { el.focus(); } catch {} }
  }

  function isVisible(el) {
    if (!el || el.hidden === true || el.isConnected === false) return false;
    var st = el.style;
    if (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0')) return false;
    if (closestSafe(el, '[hidden],.hidden')) return false;
    if (isFn(el.getBoundingClientRect)) {
      var rect = el.getBoundingClientRect();
      if (rect && (rect.width <= 0 || rect.height <= 0)) return false;
    }
    return true;
  }

  function extractBlockPlainText(rootNode) {
    var out = '';
    var walk = (node) => {
      if (!node) return;
      if (node.nodeType === 3) { out += String(node.textContent || node.nodeValue || ''); return; }
      var tag = String(node.tagName || '').toUpperCase();
      if (tag === 'BR') { out += '\n'; return; }
      var kids = node.childNodes;
      if (!kids || !kids.length) return;
      for (var idx = 0; idx < kids.length; idx++) {
        var child = kids[idx], childTag = String((child && child.tagName) || '').toUpperCase();
        var isBlk = Boolean(child && child.nodeType !== 3 && BLOCK_TAGS[childTag]);
        if (isBlk && out.length > 0 && out.charAt(out.length - 1) !== '\n') out += '\n';
        walk(child);
        if (isBlk && idx + 1 < kids.length && out.charAt(out.length - 1) !== '\n') out += '\n';
      }
    };
    walk(rootNode);
    return out;
  }

  function readEditorPlainText(ed) {
    if (!ed) return '';
    if (isStr(ed.value)) return normNewlines(ed.value);
    if (isStr(ed.__lexicalTextContent)) return normNewlines(ed.__lexicalTextContent);
    if (ed.childNodes && ed.childNodes.length) {
      return normNewlines(extractBlockPlainText(ed));
    }
    return normNewlines(ed.textContent || '');
  }

  function stripForSave(text) {
    var norm = normNewlines(text == null ? '' : text).replace(/\u0000/g, '');
    return norm.length > MAX_CLIENT_TEXT ? norm.slice(0, MAX_CLIENT_TEXT) : norm;
  }

  function isEmptyText(text) {
    return String(text || '').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim() === '';
  }

  function sanitizeScopeId(raw) {
    var trimmed = String(raw == null ? '' : raw).trim();
    return (!trimmed || trimmed.length > 256 || /[\u0000\r\n]/.test(trimmed) || !SCOPE_RE.test(trimmed)) ? '' : trimmed;
  }

  function safeLocation(win, doc) {
    var loc = (win && win.location) || (doc && doc.location) || null;
    return loc ? { pathname: String(loc.pathname || ''), hash: String(loc.hash || ''), search: String(loc.search || '') } : null;
  }

  function parseQuery(raw) {
    try {
      var queryText = String(raw || '');
      if (!queryText) return null;
      if (queryText.charAt(0) === '#') queryText = queryText.slice(1);
      var qIdx = queryText.indexOf('?');
      if (qIdx >= 0) queryText = queryText.slice(qIdx + 1);
      return (!queryText || typeof URLSearchParams !== 'function') ? null : new URLSearchParams(queryText);
    } catch { return null; }
  }

  function findUniqueAttr(list, attr) {
    var unique = '', node = null, dup = false;
    for (var idx = 0; idx < list.length; idx++) {
      if (isExcluded(list[idx])) continue;
      var val = getAttr(list[idx], attr);
      if (!val) continue;
      if (!unique) { unique = val; node = list[idx]; }
      else if (unique === val) dup = true;
      else return { val: '', node: null };
    }
    return { val: unique, node: dup ? null : node };
  }

  function pickLocalAttr(el, rootEl, attr) {
    var sel = '[' + attr + ']';
    var direct = getAttr(el, attr) || getAttr(closestSafe(el, sel), attr) ||
      getAttr(rootEl, attr) || getAttr(closestSafe(rootEl, sel), attr);
    if (direct) return direct;
    var pane = closestSafe(el, PANE_SEL) || closestSafe(rootEl, PANE_SEL) || null;
    if (!pane || isExcluded(pane)) return '';
    return getAttr(pane, attr) || (isFn(pane.querySelectorAll) ? findUniqueAttr(pane.querySelectorAll(sel), attr).val : '');
  }

  function resolveDraftScopeKey(doc, win, rootEl, edEl, totalCount, cachedDocCid, docOut) {
    var count = typeof totalCount === 'number' ? totalCount : 1;
    var localCid = sanitizeScopeId(pickLocalAttr(edEl, rootEl, 'data-cascade-id'));
    if (localCid) return 'c:' + localCid;
    for (var pIdx = 0; pIdx < PROJECT_ATTRS.length; pIdx++) {
      var localPid = sanitizeScopeId(pickLocalAttr(edEl, rootEl, PROJECT_ATTRS[pIdx]));
      if (localPid) return 'home:' + localPid;
    }
    if (count !== 1) return '';

    var loc = safeLocation(win, doc);
    if (loc) {
      var match = /\/c\/([a-zA-Z0-9_-]+)/.exec(loc.pathname + loc.hash);
      var urlCid = match ? sanitizeScopeId(match[1]) : '';
      if (urlCid) return 'c:' + urlCid;
    }
    var cleanDocCid = '';
    if (cachedDocCid) {
      cleanDocCid = sanitizeScopeId(cachedDocCid);
    } else if (cachedDocCid !== false && doc && isFn(doc.querySelectorAll)) {
      var hit = findUniqueAttr(doc.querySelectorAll(CASCADE_SEL), 'data-cascade-id');
      cleanDocCid = sanitizeScopeId(hit.val);
      if (cleanDocCid && docOut) { docOut.cid = cleanDocCid; docOut.node = hit.node; }
    }
    if (cleanDocCid) return 'c:' + cleanDocCid;
    var project = '';
    if (loc) {
      for (var qi = 0; qi < 2; qi++) {
        var params = parseQuery(qi === 0 ? loc.search : loc.hash);
        if (params) {
          project = params.get('project') || params.get('workspace') || params.get('folder') || '';
          if (project) break;
        }
      }
    }
    if (!project && doc && isFn(doc.querySelector)) {
      for (var attrIdx = 0; attrIdx < PROJECT_ATTRS.length; attrIdx++) {
        var host = doc.querySelector('[' + PROJECT_ATTRS[attrIdx] + ']');
        if (host && !isExcluded(host)) {
          project = getAttr(host, PROJECT_ATTRS[attrIdx]);
          if (project) break;
        }
      }
    }
    var pid = sanitizeScopeId(project);
    return pid ? 'home:' + pid : '';
  }

  function findComposers(doc) {
    var out = [], seen = new Set();
    if (!doc || !isFn(doc.querySelectorAll)) return out;
    var roots = doc.querySelectorAll(ROOT_SEL);
    for (var idx = 0; idx < roots.length; idx++) {
      var rootEl = roots[idx];
      if (!rootEl || isExcluded(rootEl)) continue;
      var editors = rootEl.querySelectorAll(ED_SEL);
      for (var edIdx = 0; edIdx < editors.length; edIdx++) {
        var ed = editors[edIdx];
        if (ed && !seen.has(ed) && !isExcluded(ed) && (isVisible(ed) || ed === doc.activeElement)) {
          seen.add(ed);
          out.push({ rootEl: rootEl, editor: ed });
        }
      }
    }
    return out;
  }

  function findComposer(doc) { return findComposers(doc)[0] || null; }

  var FLOATING_SEL = '[data-testid="aux-pane-floating-composer"]';
  var FLOATING_TRIG = '[data-testid="aux-pane-floating-composer-trigger"]';
  var isEdReady = (doc, ed) => Boolean(ed && (isVisible(ed) || ed === doc.activeElement));

  function pickEditorIn(rootEl) {
    return rootEl && isFn(rootEl.querySelector) ? rootEl.querySelector(ED_SEL) : null;
  }

  function findRawMainComposer(doc) {
    if (!doc || !isFn(doc.querySelectorAll)) return null;
    var roots = doc.querySelectorAll(ROOT_SEL);
    for (var i = 0; i < roots.length; i++) {
      var r = roots[i];
      if (!r || closestSafe(r, NON_MAIN_EXCL)) continue;
      var ed = pickEditorIn(r);
      if (ed && !closestSafe(ed, NON_MAIN_EXCL)) return { rootEl: r, editor: ed };
    }
    return null;
  }

  async function findActiveComposerEditor(doc, win) {
    if (!doc || !isFn(doc.querySelector)) return null;
    if (doc.querySelector('.agy-sheet[data-side-panel-maximized="true"]')) {
      var fc = doc.querySelector(FLOATING_SEL), ed = fc ? pickEditorIn(fc) : null;
      if (!ed || getAttr(fc, 'data-mode') === 'collapsed' || !isVisible(ed)) {
        var trig = (fc && isFn(fc.querySelector) && fc.querySelector(FLOATING_TRIG)) || doc.querySelector(FLOATING_TRIG);
        if (trig && isFn(trig.click)) {
          try { trig.click(); } catch {}
          var setT = (win && win.setTimeout) || setTimeout;
          for (var tick = 0; tick < 15; tick++) {
            await new Promise((res) => { setT(res, 40); });
            fc = doc.querySelector(FLOATING_SEL);
            ed = fc ? pickEditorIn(fc) : null;
            if (ed && getAttr(fc, 'data-mode') !== 'collapsed' && isEdReady(doc, ed)) break;
          }
        }
      }
      fc = doc.querySelector(FLOATING_SEL);
      ed = fc ? pickEditorIn(fc) : null;
      if (isEdReady(doc, ed)) return { rootEl: fc, editor: ed, target: 'floating' };
      var visMain = findComposer(doc);
      if (visMain) return { rootEl: visMain.rootEl, editor: visMain.editor, target: 'main' };
      var rawMain = findRawMainComposer(doc);
      return rawMain ? { rootEl: rawMain.rootEl, editor: rawMain.editor, target: 'main-hidden' } : null;
    }
    var main = findComposer(doc);
    if (main) return { rootEl: main.rootEl, editor: main.editor, target: 'main' };
    var fbRoot = doc.querySelector('[data-testid="chat-input"],.surface-composer-card');
    var fbEd = fbRoot && !isExcluded(fbRoot) ? pickEditorIn(fbRoot) : null;
    return fbEd && !isExcluded(fbEd) ? { rootEl: fbRoot, editor: fbEd, target: 'main' } : null;
  }

  function wrMl(doc, ed, text, keep) {
    if (!keep) while (ed.firstChild) ed.removeChild(ed.firstChild);
    for (var ln of text.split('\n')) {
      var p = doc.createElement('p');
      p.appendChild(ln === '' ? doc.createElement('br') : doc.createTextNode(ln));
      ed.appendChild(p);
    }
  }

  function writeEditorPlainText(win, doc, ed, text) {
    if (!ed || !isStr(text)) return false;
    try {
      if (isStr(ed.value)) { setInp(win, ed, text, text.length); return true; }
      var prevActive = doc.activeElement || null;
      var isOtherEl = (el) => Boolean(el && el !== ed && el !== doc.body && el !== doc.documentElement);
      var otherFocused = isOtherEl(prevActive);
      var isLexical = Boolean(isLexAttr(ed) || (ed.dataset && ed.dataset.lexicalEditor === 'true') || ('__lexicalTextContent' in ed));
      var ok = false;
      if (!otherFocused) {
        var didFocusEd = false;
        var setFocusSel = () => {
          if (prevActive !== ed && isFn(ed.focus)) { didFocusEd = true; focusSafe(ed); }
          selectEdRange(doc, ed, false);
        };
        var restoreFocus = () => {
          if (isOtherEl(prevActive) && isFn(prevActive.focus)) {
            if (doc.activeElement === ed) focusSafe(prevActive);
          } else if ((didFocusEd || (prevActive !== ed && doc.activeElement === ed)) && isFn(ed.blur)) {
            try { ed.blur(); } catch {}
          }
        };
        if (isLexical) {
          var norm = normNewlines(text);
          var hasText = (cur) => (isEmptyText(norm) ? isEmptyText(cur) : (cur === norm || cur.indexOf(norm) >= 0));
          var runLexicalExec = () => {
            if (!isFn(doc.execCommand)) return false;
            try { setFocusSel(); return exLn(doc, norm); } catch { return false; }
          };
          var pasteAccepted = false;
          try {
            var pasteEv = makePaste(win, ed, (dt) => { if (isFn(dt.setData)) dt.setData('text/plain', text); setFocusSel(); return 1; });
            if (pasteEv) {
              if (hasText(readEditorPlainText(ed))) ok = true;
              else if (pasteEv.defaultPrevented === true) { ok = true; pasteAccepted = true; }
            }
          } catch {}
          if (!ok && runLexicalExec()) ok = true;
          restoreFocus();
          if (pasteAccepted && !isEmptyText(norm) && isFn(doc.execCommand)) {
            Promise.resolve().then(() => {
              if (ed.isConnected === false || hasText(readEditorPlainText(ed))) return;
              var curActive = doc.activeElement || null;
              if (isOtherEl(curActive)) return;
              prevActive = curActive;
              didFocusEd = false;
              runLexicalExec();
              restoreFocus();
            });
          }
        } else {
          try {
            if (isFn(doc.execCommand) && isFn(doc.createRange) && isFn(doc.getSelection)) {
              setFocusSel();
              if (doc.execCommand('insertText', false, text)) ok = true;
              restoreFocus();
            }
          } catch {}
        }
      }
      if (!ok) {
        if (text.indexOf('\n') >= 0 && isFn(doc.createElement) && isFn(doc.createTextNode) && isFn(ed.appendChild) && isFn(ed.removeChild)) {
          wrMl(doc, ed, text);
        } else {
          ed.textContent = text;
        }
        if ('__lexicalTextContent' in ed) { try { ed.__lexicalTextContent = text; } catch {} }
        evOut(win, ed, 'input', 'InputEvent', { bubbles: true, data: text, inputType: 'insertReplacementText' });
      }
      return true;
    } catch { return false; }
  }

  function allowAndFocus(win, doc, ed) {
    try { ((win && win.__agPrismStrictInputFocus) || G.__agPrismStrictInputFocus)?.allowReturnFocus?.(doc, ed, 320); } catch {}
    focusSafe(ed);
  }

  function collapseEnd(win, doc, ed) {
    selectEdRange(doc, ed, true);
    try { evOut(win, doc, 'selectionchange'); } catch {}
  }

  function makePaste(win, ed, fillFn) {
    var DT = pickCtor(win, 'DataTransfer'), CEv = pickCtor(win, 'ClipboardEvent');
    if (!DT || !CEv || !isFn(ed.dispatchEvent)) return null;
    var dt = new DT();
    if (fillFn(dt) === false) return null;
    var ev = new CEv('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    if (ev.clipboardData !== dt) { try { Object.defineProperty(ev, 'clipboardData', { value: dt, configurable: true }); } catch {} }
    ed.dispatchEvent(ev);
    return ev;
  }

  function evOut(w, el, tp, ct, init) { var C = pickCtor(w, ct || 'Event') || pickCtor(w, 'Event'); if (C && isFn(el?.dispatchEvent)) el.dispatchEvent(new C(tp, init || { bubbles: true })); }
  function exLn(d, s) {
    if (!isFn(d?.execCommand)) return false;
    try {
      var ls = s.split('\n'), i = 0;
      for (; i < ls.length; i++) {
        if (i > 0 && !d.execCommand('insertLineBreak', false, '')) break;
        if (ls[i] !== '' && !d.execCommand('insertText', false, ls[i])) break;
      }
      return i === ls.length;
    } catch { return false; }
  }
  function setInp(w, ed, nv, c) {
    var ok = 0;
    try { var d = Object.getOwnPropertyDescriptor(w?.['HTML' + (/^I/i.test(ed.tagName) ? 'Input' : 'TextArea') + 'Element']?.prototype, 'value'); if (d?.set) { d.set.call(ed, nv); ok = 1; } } catch {}
    if (!ok) ed.value = nv;
    try { ed.selectionStart = ed.selectionEnd = c; } catch {}
    evOut(w, ed, 'input');
  }

  function pasteDom(w, d, ed, p) {
    var lx = isLexAttr(ed) && (ed.isContentEditable === true || getAttr(ed, 'contenteditable') === 'true');
    var ev = makePaste(w, ed, (dt) => isFn(dt.setData) && dt.setData('text/plain', p));
    return Boolean((ev && (ev.defaultPrevented || lx)) || exLn(d, p));
  }

  function writePlainAt(w, d, ed, t, ap, sr) {
    if (!ed || !isStr(t) || !t) return false;
    try {
      allowAndFocus(w, d, ed);
      var n = normNewlines(t), p = n;
      if (ap) { var cur = readEditorPlainText(ed); p = (isEmptyText(cur) ? '' : /\n\n$/.test(cur) || /^\n/.test(n) ? '' : /\n$/.test(cur) ? '\n' : '\n\n') + n; }
      if (isStr(ed.value)) {
        var v = String(ed.value || ''), a = ap ? v.length : (ed.selectionStart ?? v.length), b = ap ? v.length : (ed.selectionEnd ?? a);
        if (!ap && isFn(ed.setRangeText)) { ed.setRangeText(p, a, b, 'end'); evOut(w, ed, 'input'); }
        else setInp(w, ed, v.slice(0, a) + p + v.slice(b), a + p.length);
        return true;
      }
      var sel = d?.getSelection?.() || w?.getSelection?.() || null;
      if (ap) collapseEnd(w, d, ed);
      else if (sr && sel?.removeAllRanges && (!ed.contains || ed.contains(sr.startContainer))) { try { sel.removeAllRanges(); sel.addRange(sr); evOut(w, d, 'selectionchange'); } catch {} }
      else if (sel && (!sel.rangeCount || (ed.contains && !ed.contains(sel.getRangeAt(0).startContainer)))) collapseEnd(w, d, ed);
      var lx = !ap && ed.__lexicalEditor;
      for (var k of (lx?.dispatchCommand && lx._commands?.keys?.() || [])) { if (k?.type === 'CONTROLLED_TEXT_INSERTION_COMMAND') { if (lx.dispatchCommand(k, p)) return true; break; } }
      if (pasteDom(w, d, ed, p)) return true;
      if (!ap && sel?.rangeCount > 0 && d?.createTextNode) {
        var rng = sel.getRangeAt(0), tn = rng.deleteContents && rng.insertNode && d.createTextNode(p);
        if (tn) { rng.deleteContents(); rng.insertNode(tn); if (rng.setStartAfter) { rng.setStartAfter(tn); rng.collapse(true); sel.removeAllRanges(); sel.addRange(rng); } evOut(w, ed, 'input', 'InputEvent', { bubbles: true, data: p, inputType: 'insertFromPaste' }); return true; }
      }
      if (d?.createElement && p.indexOf('\n') >= 0 && ed.appendChild) wrMl(d, ed, p, true);
      else if (d?.createTextNode && ed.appendChild) ed.appendChild(d.createTextNode(p));
      else ed.textContent = String(ed.textContent || '') + p;
      evOut(w, ed, 'input', 'InputEvent', { bubbles: true, data: p, inputType: 'insertText' });
      return true;
    } catch { return false; }
  }
  function insertOrReplaceEditorPlainText(w, d, e, t, r) { return writePlainAt(w, d, e, t, false, r); }
  function appendEditorPlainText(w, d, e, t) { return writePlainAt(w, d, e, t, true, null); }

  function insertNativeQuotePill(win, doc, ed, text, label) {
    var raw = String(text || '').trim();
    if (!ed || !raw) return false;
    var quoteMd = raw.split(/\r?\n/).map((l) => '> ' + l).join('\n') + '\n\n';
    try {
      allowAndFocus(win, doc, ed);
      var lex = ed.__lexicalEditor;
      var MentionCls = getLexNode(lex, 'contextScopeItemMention'), TextCls = getLexNode(lex, 'text'), ParaCls = getLexNode(lex, 'paragraph');
      if (lex && isFn(lex.update) && MentionCls && isFn(MentionCls.importJSON) && TextCls) {
        var lbl = isStr(label) && label.trim() && label.trim() !== 'Quote' ? label.trim() : '';
        var payload = { textBlock: { content: lbl ? '[' + lbl + ']\n' + raw : raw, label: 'Quote' } };
        var scope = closestSafe(ed, '[data-testid="agent-input-box"], .surface-composer-card') || ed;
        var beforePills = countQuotePills(scope), mentionKey = '';
        lex.update(() => {
          var root = getLexRoot(lex);
          if (!root) return;
          var kids = isFn(root.getChildren) ? root.getChildren() : [];
          var para = kids.length ? kids[kids.length - 1] : null;
          if (!para || !isFn(para.append)) {
            if (!ParaCls) return;
            para = new ParaCls();
            if (isFn(root.append)) root.append(para);
          } else if (isFn(para.getWritable)) {
            para = para.getWritable();
          }
          var mNode = MentionCls.importJSON({
            trigger: '@', value: 'contextScopeItemMention',
            data: { data: JSON.stringify(payload) }, type: 'contextScopeItemMention', version: 1,
          });
          var spNode = new TextCls(' ');
          para.append(mNode, spNode);
          if (isFn(spNode.selectEnd)) spNode.selectEnd();
          mentionKey = isFn(mNode.getKey) ? mNode.getKey() : (mNode.__key || '');
        }, { discrete: true });
        var curMap = (isFn(lex.getEditorState) && lex.getEditorState()?._nodeMap) || lex._editorState?._nodeMap;
        var hasKey = Boolean(mentionKey && curMap && isFn(curMap.has) && curMap.has(mentionKey));
        if (hasKey || countQuotePills(scope) > beforePills) { collapseEnd(win, doc, ed); return true; }
      }
    } catch {}
    return appendEditorPlainText(win, doc, ed, quoteMd);
  }

  function attachImageFileToEditor(win, doc, ed, pngBlob, filename) {
    if (!ed || !pngBlob) return false;
    try {
      allowAndFocus(win, doc, ed);
      collapseEnd(win, doc, ed);
      var FC = pickCtor(win, 'File'), f = FC ? new FC([pngBlob], filename || 'visual-feedback.png', { type: pngBlob.type || 'image/png' }) : pngBlob;
      return Boolean(makePaste(win, ed, (dt) => Boolean(dt.items && isFn(dt.items.add) && (dt.items.add(f), 1))));
    } catch { return false; }
  }

  function replaceBlockOrAppend(win, doc, ed, prevBlock, nextBlock) {
    var prev = String(prevBlock || '').trim(), next = String(nextBlock || '');
    if (!ed || !next) return false;
    if (!prev) return appendEditorPlainText(win, doc, ed, next);
    try {
      if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') {
        var cur = String(ed.value || '');
        return cur.includes(prev) ? writeEditorPlainText(win, doc, ed, cur.replace(prev, next)) : appendEditorPlainText(win, doc, ed, next);
      }
      var lex = ed.__lexicalEditor, TextCls = getLexNode(lex, 'text');
      var hasChip = (p) => isFn(p.getChildren) && p.getChildren().some((c) => { var tp = c && (c.type || (isFn(c.getType) && c.getType())); return tp && tp !== 'text' && tp !== 'linebreak'; });
      if (lex && isFn(lex.update) && TextCls) {
        var norm = (s) => String(s || '').replace(/\r/g, '').trim(), pNorm = norm(prev), removed = false, replacedInPara = false;
        lex.update(() => {
          var root = getLexRoot(lex);
          if (!root) return;
          var paras = isFn(root.getChildren) ? root.getChildren() : [];
          for (var i = 0; i < paras.length; i++) {
            var buf = [];
            for (var j = i; j < paras.length; j++) {
              if (hasChip(paras[j])) break;
              buf.push(isFn(paras[j].getTextContent) ? paras[j].getTextContent() : String(paras[j].text || ''));
              var joined = norm(buf.join('\n'));
              if (joined === pNorm) {
                for (var k = j; k >= i; k--) { if (isFn(paras[k].remove)) paras[k].remove(); }
                removed = true;
                return;
              }
              if (joined.length > pNorm.length + 24) break;
            }
          }
          for (var x = paras.length - 1; x >= 0; x--) {
            if (hasChip(paras[x])) continue;
            var pt = isFn(paras[x].getTextContent) ? paras[x].getTextContent() : '';
            if (pt.includes(prev) && isFn(paras[x].clear) && isFn(paras[x].append)) {
              var pw = isFn(paras[x].getWritable) ? paras[x].getWritable() : paras[x];
              pw.clear(); pw.append(new TextCls(pt.replace(prev, next)));
              replacedInPara = true;
              return;
            }
          }
        }, { discrete: true });
        if (replacedInPara) { collapseEnd(win, doc, ed); return true; }
        if (removed) return appendEditorPlainText(win, doc, ed, next);
      }
      if (!(isLexAttr(ed) && lex)) {
        var raw = readEditorPlainText(ed);
        if (raw.includes(prev)) return writeEditorPlainText(win, doc, ed, raw.replace(prev, next));
      }
      return appendEditorPlainText(win, doc, ed, next);
    } catch { return appendEditorPlainText(win, doc, ed, next); }
  }

  var domApi = {
    readEditorPlainText, writeEditorPlainText, appendEditorPlainText, insertOrReplaceEditorPlainText,
    upsertEditorBlock: replaceBlockOrAppend, replaceBlockOrAppend, attachImageFileToEditor, insertNativeQuotePill,
    stripForSave, isEmptyText, sanitizeScopeId, safeLocation, resolveDraftScopeKey,
    findComposers, findComposer, findActiveComposerEditor, isVisible, isExcluded,
  };
  G.__agPrismComposerDraftsDom = domApi;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismComposerDraftsDom = domApi;
  if (typeof module === 'object' && module.exports) module.exports = domApi;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
