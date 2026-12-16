// ══ Obsidian Prism · Inline Diff Lexical Syntax & Hunk Clustering ══
(function initPrismInlineDiffSyntax(root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;
  if (G.__agPrismInlineDiffSyntax && G.__agPrismInlineDiffSyntax.__rev === 2) return;

  const KW_SET = new Set([
    'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
    'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends',
    'false', 'finally', 'for', 'from', 'function', 'if', 'implements', 'import',
    'in', 'instanceof', 'interface', 'let', 'new', 'null', 'of', 'package',
    'private', 'protected', 'public', 'readonly', 'return', 'static', 'super',
    'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof', 'undefined',
    'var', 'void', 'while', 'with', 'yield',
    'def', 'elif', 'except', 'lambda', 'None', 'True', 'False', 'pass', 'raise',
    'fn', 'impl', 'match', 'mod', 'mut', 'pub', 'struct', 'trait', 'use', 'where',
    'func', 'go', 'chan', 'defer', 'range', 'select', 'var',
  ]);

  const EXT_TO_LANG = {
    js: 'js', mjs: 'js', cjs: 'js', jsx: 'js',
    ts: 'ts', tsx: 'ts', mts: 'ts', cts: 'ts',
    py: 'py', rs: 'rs', go: 'go', css: 'css', scss: 'css',
    html: 'html', htm: 'html', xml: 'html', svg: 'html',
    json: 'json', jsonc: 'json', md: 'md', sh: 'sh', bash: 'sh', ps1: 'sh',
    sql: 'sql', yml: 'yaml', yaml: 'yaml',
  };

  function inferLang(filePath) {
    const s = String(filePath || '').trim().toLowerCase();
    const dot = s.lastIndexOf('.');
    if (dot < 0) return 'txt';
    const ext = s.slice(dot + 1);
    return EXT_TO_LANG[ext] || ext || 'txt';
  }

  function clusterHunks(lines, ctxSize) {
    const list = Array.isArray(lines) ? lines : [];
    const ctx = typeof ctxSize === 'number' && ctxSize >= 0 ? ctxSize : 3;
    const hasExplicitHunk = list.some((r) => r && r.kind === 'hunk');
    if (!hasExplicitHunk) {
      const ranges = [];
      for (let i = 0; i < list.length; i++) {
        const k = list[i] && list[i].kind;
        if (k === 'add' || k === 'del') {
          const s = Math.max(0, i - ctx);
          const e = Math.min(list.length - 1, i + ctx);
          if (ranges.length && s <= ranges[ranges.length - 1].endIdx + 1) {
            ranges[ranges.length - 1].endIdx = Math.max(ranges[ranges.length - 1].endIdx, e);
          } else {
            ranges.push({ startIdx: s, endIdx: e });
          }
        }
      }
      return ranges;
    }
    const ranges = [];
    let secStart = 0;
    const scanSection = (from, to) => {
      let localStart = ranges.length;
      for (let i = from; i < to; i++) {
        const k = list[i] && list[i].kind;
        if (k === 'add' || k === 'del') {
          const s = Math.max(from, i - ctx);
          const e = Math.min(to - 1, i + ctx);
          if (ranges.length > localStart && s <= ranges[ranges.length - 1].endIdx + 1) {
            ranges[ranges.length - 1].endIdx = Math.max(ranges[ranges.length - 1].endIdx, e);
          } else {
            ranges.push({ startIdx: s, endIdx: e, hunkRowIdx: from > 0 && list[from - 1]?.kind === 'hunk' ? from - 1 : -1 });
          }
        }
      }
    };
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].kind === 'hunk') {
        if (i > secStart) scanSection(secStart, i);
        secStart = i + 1;
      }
    }
    if (secStart < list.length) scanSection(secStart, list.length);
    return ranges;
  }

  function buildHunkView(lines, opts) {
    const list = Array.isArray(lines) ? lines : [];
    const o = opts || {};
    const isNew = Boolean(o.isNewFile);
    const expanded = Boolean(o.expanded);
    const expandedGaps = o.expandedGaps || {};
    const defaultHunks = typeof o.defaultHunks === 'number' && o.defaultHunks > 0 ? o.defaultHunks : 3;
    const newFileLimit = typeof o.newFileLimit === 'number' && o.newFileLimit > 0 ? o.newFileLimit : 40;
    const ctx = typeof o.context === 'number' && o.context >= 0 ? o.context : 3;

    if (!list.length) {
      return { items: [], remainingLines: 0, remainingHunks: 0, totalHunks: 0, totalLines: 0 };
    }

    if (isNew) {
      const lim = expanded ? list.length : Math.min(list.length, newFileLimit);
      const items = [];
      for (let i = 0; i < lim; i++) items.push({ type: 'line', row: list[i], idx: i });
      return {
        items,
        remainingLines: Math.max(0, list.length - lim),
        remainingHunks: 0,
        totalHunks: 0,
        totalLines: list.length,
      };
    }

    const hunks = clusterHunks(list, ctx);
    if (!hunks.length) {
      const lim = expanded ? list.length : Math.min(list.length, newFileLimit);
      const items = [];
      for (let i = 0; i < lim; i++) {
        const r = list[i];
        items.push({ type: r && r.kind === 'hunk' ? 'hunk' : 'line', row: r, idx: i });
      }
      return {
        items,
        remainingLines: Math.max(0, list.length - lim),
        remainingHunks: 0,
        totalHunks: 0,
        totalLines: list.length,
      };
    }

    const visibleCount = expanded ? hunks.length : Math.min(hunks.length, defaultHunks);
    const visibleHunks = hunks.slice(0, visibleCount);
    const remainingHunks = Math.max(0, hunks.length - visibleCount);
    const items = [];
    let cursor = 0;

    function pushGapOrLines(startIdx, endIdx) {
      if (endIdx <= startIdx) return;
      let segStart = startIdx;
      for (let p = startIdx; p <= endIdx; p++) {
        const isHdr = p < endIdx && list[p] && list[p].kind === 'hunk';
        if (p === endIdx || isHdr) {
          const count = p - segStart;
          if (count > 0) {
            const gapId = 'gap-' + segStart + '-' + p;
            if (expandedGaps[gapId] || count <= 2) {
              for (let i = segStart; i < p; i++) items.push({ type: 'line', row: list[i], idx: i });
            } else {
              items.push({ type: 'gap', gapId, startIdx: segStart, endIdx: p, count });
            }
          }
          if (isHdr) items.push({ type: 'hunk', row: list[p], idx: p });
          segStart = p + 1;
        }
      }
    }

    for (let h = 0; h < visibleHunks.length; h++) {
      const hk = visibleHunks[h];
      if (hk.startIdx > cursor) pushGapOrLines(cursor, hk.startIdx);
      const from = Math.max(cursor, hk.startIdx);
      for (let i = from; i <= hk.endIdx; i++) {
        const r = list[i];
        if (!r) continue;
        items.push({ type: r.kind === 'hunk' ? 'hunk' : 'line', row: r, idx: i, hunkIdx: h });
      }
      cursor = hk.endIdx + 1;
    }

    if (remainingHunks === 0 && cursor < list.length) {
      pushGapOrLines(cursor, list.length);
    }

    return {
      items,
      remainingLines: 0,
      remainingHunks,
      totalHunks: hunks.length,
      totalLines: list.length,
    };
  }

  function extractPostEditCode(lines) {
    const list = Array.isArray(lines) ? lines : [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r || (r.kind !== 'add' && r.kind !== 'ctx')) continue;
      out.push(r.rawText !== undefined ? String(r.rawText) : String(r.text || ''));
    }
    return out.join('\n');
  }

  function isWordStart(ch) {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_' || ch === '$';
  }
  function isWordChar(ch) {
    return isWordStart(ch) || (ch >= '0' && ch <= '9');
  }
  function isDigit(ch) {
    return ch >= '0' && ch <= '9';
  }

  function tokenizeCodeLine(line, lang) {
    const s = String(line || '');
    const n = s.length;
    if (!n) return [];
    const out = [];
    let plain = '';
    const flushPlain = () => {
      if (plain) {
        out.push({ t: '', v: plain });
        plain = '';
      }
    };
    const isPyOrSh = lang === 'py' || lang === 'sh' || lang === 'yaml';
    const isSql = lang === 'sql';
    const isCss = lang === 'css';
    let i = 0;

    while (i < n) {
      const ch = s[i];
      const next = i + 1 < n ? s[i + 1] : '';

      if ((ch === '/' && next === '/') || (isPyOrSh && ch === '#') || (isSql && ch === '-' && next === '-')) {
        flushPlain();
        out.push({ t: 'cmt', v: s.slice(i) });
        break;
      }

      if (ch === '/' && next === '*') {
        flushPlain();
        const close = s.indexOf('*/', i + 2);
        const end = close >= 0 ? close + 2 : n;
        out.push({ t: 'cmt', v: s.slice(i, end) });
        i = end;
        continue;
      }

      if (ch === '"' || ch === "'" || ch === '`') {
        flushPlain();
        let j = i + 1;
        while (j < n) {
          if (s[j] === '\\' && j + 1 < n) { j += 2; continue; }
          if (s[j] === ch) { j++; break; }
          j++;
        }
        out.push({ t: 'str', v: s.slice(i, j) });
        i = j;
        continue;
      }

      if (isCss && ch === '@' && i + 1 < n && isWordStart(s[i + 1])) {
        flushPlain();
        let j = i + 2;
        while (j < n && (isWordChar(s[j]) || s[j] === '-')) j++;
        out.push({ t: 'kw', v: s.slice(i, j) });
        i = j;
        continue;
      }

      if (isDigit(ch)) {
        const prev = i > 0 ? s[i - 1] : '';
        if (!prev || !isWordChar(prev)) {
          flushPlain();
          let j = i + 1;
          while (j < n && (isWordChar(s[j]) || s[j] === '.')) j++;
          out.push({ t: 'num', v: s.slice(i, j) });
          i = j;
          continue;
        }
      }

      if (isWordStart(ch)) {
        let j = i + 1;
        while (j < n && isWordChar(s[j])) j++;
        const word = s.slice(i, j);
        let k = j;
        while (k < n && s[k] === ' ') k++;
        if (KW_SET.has(word)) {
          flushPlain();
          out.push({ t: 'kw', v: word });
          i = j;
          continue;
        }
        if (k < n && s[k] === '(') {
          flushPlain();
          out.push({ t: 'fn', v: word });
          i = j;
          continue;
        }
        plain += word;
        i = j;
        continue;
      }

      plain += ch;
      i++;
    }
    flushPlain();
    return out;
  }

  function tokenizeWordPieces(line) {
    const s = String(line || ''), n = s.length, out = [];
    let i = 0;
    while (i < n) {
      const ch = s[i], st = i;
      if (isWordChar(ch)) {
        i++;
        while (i < n && isWordChar(s[i])) i++;
      } else if (ch === ' ' || ch === '\t') {
        i++;
        while (i < n && (s[i] === ' ' || s[i] === '\t')) i++;
      } else {
        i++;
      }
      out.push({ start: st, end: i, text: s.slice(st, i) });
    }
    return out;
  }

  function collectWordSpans(pieces, matchedIdxSet, rawLine) {
    const spans = [];
    let curStart = -1, curEnd = -1;
    const flush = () => {
      if (curStart >= 0 && curEnd > curStart && /\S/.test(rawLine.slice(curStart, curEnd))) {
        spans.push({ start: curStart, end: curEnd });
      }
      curStart = -1; curEnd = -1;
    };
    for (let i = 0; i < pieces.length; i++) {
      if (matchedIdxSet.has(i)) { flush(); continue; }
      const p = pieces[i];
      if (curStart < 0) {
        if (!/\S/.test(p.text)) continue;
        curStart = p.start; curEnd = p.end;
      } else {
        curEnd = p.end;
      }
    }
    flush();
    for (let i = 0; i < spans.length; i++) {
      const sub = rawLine.slice(spans[i].start, spans[i].end);
      const leadWs = sub.length - sub.replace(/^[ \t]+/, '').length;
      const trailWs = sub.length - sub.replace(/[ \t]+$/, '').length;
      spans[i].start += leadWs;
      spans[i].end -= trailWs;
    }
    return spans.filter((sp) => sp.end > sp.start);
  }

  function computeInlineWordDiff(delLine, addLine) {
    const empty = { ok: false, delSpans: [], addSpans: [] };
    const sA = String(delLine ?? ''), sB = String(addLine ?? '');
    if (!sA || !sB || sA === sB || sA.length > 320 || sB.length > 320) return empty;
    const a = tokenizeWordPieces(sA), b = tokenizeWordPieces(sB);
    if (!a.length || !b.length || a.length > 160 || b.length > 160) return empty;

    let p = 0;
    while (p < a.length && p < b.length && a[p].text === b[p].text) p++;
    let s = 0;
    while (p + s < a.length && p + s < b.length && a[a.length - 1 - s].text === b[b.length - 1 - s].text) s++;

    const mA = new Set(), mB = new Set();
    for (let i = 0; i < p; i++) { mA.add(i); mB.add(i); }
    for (let i = 0; i < s; i++) { mA.add(a.length - 1 - i); mB.add(b.length - 1 - i); }

    const lenA = a.length - p - s, lenB = b.length - p - s;
    if (lenA > 0 && lenB > 0) {
      const cols = lenB + 1;
      const dp = new Uint16Array((lenA + 1) * cols);
      for (let i = lenA - 1; i >= 0; i--) {
        const rowOff = i * cols, nextOff = (i + 1) * cols, txtA = a[p + i].text;
        for (let j = lenB - 1; j >= 0; j--) {
          dp[rowOff + j] = txtA === b[p + j].text ? dp[nextOff + j + 1] + 1 : Math.max(dp[nextOff + j], dp[rowOff + j + 1]);
        }
      }
      let i = 0, j = 0;
      while (i < lenA && j < lenB) {
        if (a[p + i].text === b[p + j].text) { mA.add(p + i); mB.add(p + j); i++; j++; }
        else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) i++;
        else j++;
      }
    }

    const delSpans = collectWordSpans(a, mA, sA);
    const addSpans = collectWordSpans(b, mB, sB);
    if (!delSpans.length && !addSpans.length) return empty;

    const delTrim = sA.trim().length, addTrim = sB.trim().length;
    const delChanged = delSpans.reduce((acc, sp) => acc + (sp.end - sp.start), 0);
    const addChanged = addSpans.reduce((acc, sp) => acc + (sp.end - sp.start), 0);
    if ((delTrim > 0 && delChanged / delTrim > 0.75) || (addTrim > 0 && addChanged / addTrim > 0.75)) return empty;
    return { ok: true, delSpans, addSpans };
  }

  function buildWordDiffMap(items) {
    const map = new Map();
    if (!Array.isArray(items) || !items.length) return map;
    let i = 0;
    while (i < items.length) {
      if (items[i]?.type !== 'line' || items[i].row?.kind !== 'del') { i++; continue; }
      const delRun = [];
      while (i < items.length && items[i]?.type === 'line' && items[i].row?.kind === 'del') { delRun.push(items[i]); i++; }
      const addRun = [];
      while (i < items.length && items[i]?.type === 'line' && items[i].row?.kind === 'add') { addRun.push(items[i]); i++; }
      if (!addRun.length) continue;
      if (delRun.length === addRun.length || (delRun.length === 1 && addRun.length <= 3)) {
        const pairs = Math.min(delRun.length, addRun.length);
        for (let k = 0; k < pairs; k++) {
          const dRow = delRun[k].row, aRow = addRun[k].row;
          const res = computeInlineWordDiff(dRow.text, aRow.text);
          if (!res.ok) continue;
          if (res.delSpans.length) map.set(delRun[k].idx, { spans: res.delSpans, cls: 'ag-dt-word-del' });
          if (res.addSpans.length) map.set(addRun[k].idx, { spans: res.addSpans, cls: 'ag-dt-word-add' });
        }
      }
    }
    return map;
  }

  function renderSyntaxCode(doc, el, text, lang, wordSpans, wordCls) {
    el.textContent = '';
    const tokens = tokenizeCodeLine(text, lang);
    if (!tokens.length) return;
    if (!doc || typeof doc.createTextNode !== 'function' || typeof doc.createElement !== 'function') {
      el.textContent = String(text || '');
      return;
    }
    const useFrag = typeof doc.createDocumentFragment === 'function';
    const target = useFrag ? doc.createDocumentFragment() : el;
    const hasWord = Array.isArray(wordSpans) && wordSpans.length > 0 && wordCls;
    if (!hasWord) {
      for (let i = 0; i < tokens.length; i++) {
        const tk = tokens[i];
        if (!tk.t) target.appendChild(doc.createTextNode(tk.v));
        else { const sp = doc.createElement('span'); sp.className = 'ag-dt-' + tk.t; sp.textContent = tk.v; target.appendChild(sp); }
      }
      if (useFrag) el.appendChild(target);
      return;
    }
    let pos = 0, wIdx = 0, wWrap = null;
    const appendPiece = (parent, tokType, sliceStr) => {
      if (!sliceStr) return;
      if (!tokType) parent.appendChild(doc.createTextNode(sliceStr));
      else { const sp = doc.createElement('span'); sp.className = 'ag-dt-' + tokType; sp.textContent = sliceStr; parent.appendChild(sp); }
    };
    const flushWrap = () => { if (wWrap) { target.appendChild(wWrap); wWrap = null; } };
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i], val = tk.v, endPos = pos + val.length;
      let cursor = pos;
      while (cursor < endPos) {
        while (wIdx < wordSpans.length && wordSpans[wIdx].end <= cursor) { flushWrap(); wIdx++; }
        const sp = wIdx < wordSpans.length ? wordSpans[wIdx] : null;
        if (sp && cursor >= sp.start && cursor < sp.end) {
          if (!wWrap) { wWrap = doc.createElement('span'); wWrap.className = wordCls; }
          const next = Math.min(endPos, sp.end);
          appendPiece(wWrap, tk.t, val.slice(cursor - pos, next - pos));
          cursor = next;
          if (cursor >= sp.end) { flushWrap(); wIdx++; }
        } else {
          flushWrap();
          const next = sp && sp.start > cursor && sp.start < endPos ? sp.start : endPos;
          appendPiece(target, tk.t, val.slice(cursor - pos, next - pos));
          cursor = next;
        }
      }
      pos = endPos;
    }
    flushWrap();
    if (useFrag) el.appendChild(target);
  }

  function createAnnotationController(ctx) {
    const { doc, bodyEl, tr, getBasket, uri, fileName, scopeKey, P, _C, mk, sa, ga, qa, stopEv, isFn } = ctx;
    let lastClickedLine = null, activeEditor = null, dragStartLn = null, dragEndLn = null, dragging = false;
    const lineNodes = [];

    function paintRange(lo, hi) {
      for (let i = 0; i < lineNodes.length; i++) {
        const ln = lineNodes[i].lineNum;
        if (lo > 0 && ln >= lo && ln <= hi) lineNodes[i].rn.classList.add('is-ann-range');
        else lineNodes[i].rn.classList.remove('is-ann-range');
      }
    }

    function openAnnEditor(rowNode, startLn, endLn, side, snippet, editItem) {
      if (activeEditor) { try { activeEditor.remove(); } catch {} activeEditor = null; }
      const lo = Math.min(startLn, endLn), hiL = Math.max(startLn, endLn);
      const rangeLabel = editItem?.sourceLabel || (lo === hiL ? `${fileName}:${lo}` : `${fileName}:${lo}-${hiL}`);
      paintRange(lo, hiL);
      const edBox = mk('div', P + 'ann-ed', null, mk('div', P + 'ann-hdr', rangeLabel));
      const ta = doc.createElement('textarea');
      ta.className = P + 'ann-input';
      sa(ta, 'placeholder', tr('annotatePlaceholder'));
      if (editItem) ta.value = String(editItem.note || '');
      edBox.appendChild(ta);
      const closeEd = () => { if (activeEditor === edBox) activeEditor = null; paintRange(0, -1); try { edBox.remove(); } catch {} };
      const submit = () => {
        const note = String(ta.value || '').trim();
        if (!note) return;
        const b = getBasket();
        if (editItem && b && isFn(b.update)) b.update(editItem.id, { note });
        else if (b && isFn(b.add)) b.add({ kind: 'diff-line', scopeKey, sourceLabel: rangeLabel, note, meta: { uri, lineStart: lo, lineEnd: hiL, side, snippet } });
        closeEd(); syncLineAnnotations();
      };
      ta.addEventListener('keydown', (ev) => {
        if (ev?.key === 'Escape') { stopEv(ev); closeEd(); }
        else if (ev?.key === 'Enter' && !ev.shiftKey) { stopEv(ev); submit(); }
      });
      const btns = [];
      if (editItem) {
        const dBtn = mk('button', P + 'ann-btn is-del', tr('annotateDelete'));
        dBtn.type = 'button';
        dBtn.addEventListener('click', (ev) => { stopEv(ev); getBasket()?.remove?.(editItem.id); closeEd(); syncLineAnnotations(); });
        btns.push(dBtn);
      }
      const cBtn = mk('button', P + 'ann-btn', tr('annotateCancel'));
      cBtn.type = 'button';
      cBtn.addEventListener('click', (ev) => { stopEv(ev); closeEd(); });
      const sBtn = mk('button', P + 'ann-btn is-save', editItem ? tr('annotateEdit') : tr('annotateAdd'));
      sBtn.type = 'button';
      sBtn.addEventListener('click', (ev) => { stopEv(ev); submit(); });
      btns.push(cBtn, sBtn);
      edBox.appendChild(mk('div', P + 'ann-btns', null, ...btns));
      if (rowNode.parentNode === bodyEl && isFn(bodyEl.insertBefore)) bodyEl.insertBefore(edBox, rowNode.nextElementSibling || null);
      else bodyEl.appendChild(edBox);
      activeEditor = edBox;
      try { ta.focus?.(); } catch {}
    }

    function bindRow(rn, annSlot, plusBtn, lnEls, curLn, kind, rawText) {
      plusBtn.addEventListener('click', (ev) => {
        stopEv(ev);
        const startLn = ev?.shiftKey && lastClickedLine !== null ? lastClickedLine : curLn;
        lastClickedLine = curLn;
        openAnnEditor(rn, startLn, curLn, kind, rawText);
      });
      const onLnDown = (ev) => {
        if (ev?.button !== undefined && ev.button !== 0) return;
        stopEv(ev);
        dragStartLn = curLn; dragEndLn = curLn; dragging = true;
        paintRange(curLn, curLn);
      };
      const lnList = Array.isArray(lnEls) ? lnEls : [lnEls];
      for (let i = 0; i < lnList.length; i++) lnList[i]?.addEventListener?.('pointerdown', onLnDown);
      rn.addEventListener('pointerenter', () => {
        if (!dragging || dragStartLn === null) return;
        dragEndLn = curLn;
        paintRange(Math.min(dragStartLn, curLn), Math.max(dragStartLn, curLn));
      });
      lineNodes.push({ rn, annSlot, plusBtn, lineNum: curLn, rawText });
    }

    function attachPointerUp() {
      const finishDrag = () => {
        if (!dragging) return;
        dragging = false;
        const s = dragStartLn, e = dragEndLn;
        dragStartLn = null; dragEndLn = null;
        if (s !== null && e !== null && s !== e) {
          const hiLn = Math.max(s, e);
          const anchor = lineNodes.find((x) => x.lineNum === hiLn) || lineNodes[lineNodes.length - 1];
          if (anchor) openAnnEditor(anchor.rn, s, e, ga(anchor.rn, 'data-ag-diff-side') || 'ctx', anchor.rawText);
        } else {
          paintRange(0, -1);
        }
      };
      if (isFn(bodyEl._agDragCleanup)) try { bodyEl._agDragCleanup(); } catch {}
      bodyEl._agDragCleanup = () => {
        if (bodyEl._agDragUp && isFn(doc?.removeEventListener)) {
          try { doc.removeEventListener('pointerup', bodyEl._agDragUp); } catch {}
        }
        bodyEl._agDragUp = null;
        dragging = false;
        dragStartLn = null;
        dragEndLn = null;
        lineNodes.length = 0;
      };
      if (isFn(doc?.addEventListener)) {
        bodyEl._agDragUp = finishDrag;
        doc.addEventListener('pointerup', finishDrag);
      }
    }

    function syncLineAnnotations() {
      const b = getBasket();
      const allAnns = b && isFn(b.list) ? b.list(scopeKey).filter((it) => it.kind === 'diff-line' && (!uri || it.meta?.uri === uri || it.sourceLabel.startsWith(fileName + ':'))) : [];
      for (const chip of [...qa(bodyEl, _C + 'ann-chip')]) chip.remove();
      for (let i = 0; i < lineNodes.length; i++) {
        const { rn, annSlot, plusBtn, lineNum } = lineNodes[i];
        for (const oldB of [...qa(annSlot, _C + 'ann-badge')]) oldB.remove();
        const matched = allAnns.filter((it) => { const s = Number(it.meta?.lineStart) || 0, e = Number(it.meta?.lineEnd) || s; return lineNum >= s && lineNum <= e; });
        if (matched.length) {
          plusBtn.hidden = true;
          sa(plusBtn, 'hidden', '');
          const first = matched[0];
          const badge = mk('button', P + 'ann-badge', first.badge);
          badge.type = 'button';
          sa(badge, 'title', first.note);
          badge.addEventListener('click', (ev) => { stopEv(ev); openAnnEditor(rn, Number(first.meta?.lineStart) || lineNum, Number(first.meta?.lineEnd) || lineNum, ga(rn, 'data-ag-diff-side') || 'ctx', '', first); });
          annSlot.appendChild(badge);
          for (const it of matched.filter((x) => (Number(x.meta?.lineEnd) || Number(x.meta?.lineStart)) === lineNum)) {
            const edB = mk('button', P + 'ann-chip-edit', tr('annotateEdit')); edB.type = 'button';
            edB.addEventListener('click', (ev) => { stopEv(ev); openAnnEditor(rn, Number(it.meta?.lineStart) || lineNum, Number(it.meta?.lineEnd) || lineNum, ga(rn, 'data-ag-diff-side') || 'ctx', '', it); });
            const rm = mk('button', P + 'ann-chip-rm', tr('annotateDelete')); rm.type = 'button';
            rm.addEventListener('click', (ev) => { stopEv(ev); b?.remove?.(it.id); });
            const chip = mk('div', P + 'ann-chip', null, mk('span', P + 'ann-badge', it.badge), mk('span', P + 'ann-chip-txt', it.note), edB, rm);
            if (rn.parentNode === bodyEl && isFn(bodyEl.insertBefore)) bodyEl.insertBefore(chip, rn.nextElementSibling || null);
          }
        } else {
          plusBtn.hidden = false;
          plusBtn.removeAttribute?.('hidden');
        }
      }
    }

    return { bindRow, attachPointerUp, syncLineAnnotations };
  }

  G.__agPrismInlineDiffSyntax = {
    __rev: 2,
    inferLang,
    clusterHunks,
    buildHunkView,
    extractPostEditCode,
    tokenizeCodeLine,
    computeInlineWordDiff,
    buildWordDiffMap,
    renderSyntaxCode,
    createAnnotationController,
  };
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismInlineDiffSyntax = G.__agPrismInlineDiffSyntax;
  if (typeof module === 'object' && module.exports) module.exports = G.__agPrismInlineDiffSyntax;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
