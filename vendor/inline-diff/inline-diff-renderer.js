// Obsidian Prism -- Ch6 Inline Diff Unified Adapter, Precision Topbar & PR '+' Line Renderer (vendor/inline-diff/inline-diff-renderer.js)
// Client LCS matrix offloaded to Daemon; adapts Protobuf UnifiedDiff (type: 1/2/3), Daemon structuredLines, & text fallback.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const P = 'ag-cs-inline-diff-', _C = '.' + P, NEW_FILE_PREVIEW_LIMIT = 40, RAW_MAX_LINES = 20000;
  const SVG_P = {
    file: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6'],
    wrap: ['M3 6h18', 'M3 12h15a3 3 0 1 1 0 6h-4', 'M16 16l-2 2 2 2', 'M3 18h7'],
    copy: ['M9 9h11v11H9z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
    check: ['M20 6L9 17l-5-5'],
    external: ['M15 3h6v6', 'M10 14L21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'],
    close: ['M18 6L6 18', 'M6 6l12 12'],
    fold: ['M12 4v16', 'M8 8l4-4 4 4', 'M8 16l4 4 4-4'],
  };

  function createInlineDiffParser(isStr, isFn, isObj, ga, trunc, MAX_BYTES, MAX_CLIENT_LINES) {
    const sa = (e, k, v) => e?.setAttribute?.(k, String(v)), ra = (e, k) => e?.removeAttribute?.(k);
    const qs = (e, s) => e?.querySelector?.(s) || null, qa = (e, s) => e?.querySelectorAll?.(s) || [];
    const stopEv = (e) => { e?.preventDefault?.(); e?.stopPropagation?.(); };

    function baseUri(u) {
      const p = String(u || '').replace(/\\/g, '/').replace(/^file:\/\/\/?/i, '').split(/[?#]/, 1)[0].split('/').filter(Boolean);
      return p.length ? p[p.length - 1] : '';
    }
    function splitLines(s) {
      if (!s) return [];
      const a = String(s).replace(/\r\n/g, '\n').split('\n');
      if (a.length > 1 && a[a.length - 1] === '') a.pop();
      return a;
    }
    function mapProtoOrStrKind(rawKind) {
      if (rawKind === 1 || rawKind === '1') return 'add';
      if (rawKind === 2 || rawKind === '2') return 'del';
      if (rawKind === 3 || rawKind === '3' || rawKind === 0 || rawKind === '0') return 'ctx';
      const s = String(rawKind || '').toLowerCase();
      if (/^(?:add|added|insert|insertion)$/.test(s) || s.includes('insert') || s.includes('add')) return 'add';
      if (/^(?:del|deleted|remove|removed|deletion)$/.test(s) || s.includes('delete') || s.includes('remove')) return 'del';
      if (/^(?:hunk|header)$/.test(s) || s.includes('hunk')) return 'hunk';
      return 'ctx';
    }
    function isUniDiff(raw) {
      if (!isStr(raw)) return false;
      const s = raw.trim();
      if (s.length < 4 || s.length > MAX_BYTES) return false;
      if (/^@@\s+-\d+/m.test(s) || /^diff --git /m.test(s) || /^---\s+\S+\r?\n\+\+\+\s+\S+/m.test(s)) return true;
      const ls = s.split(/\r?\n/);
      return ls.length >= 2 && ls.some((l) => l[0] === '+' || l[0] === '-') && ls.every((l) => !l || l[0] === '+' || l[0] === '-' || l[0] === ' ' || l.startsWith('@@') || l[0] === '\\');
    }
    function parseUnifiedDiffLines(rawText, maxLines = MAX_CLIENT_LINES) {
      const raw = String(rawText || '');
      if (raw.length > MAX_BYTES) return [];
      const ls = raw.replace(/\r\n/g, '\n').split('\n'), out = [];
      let o = 1, n = 1;
      for (let i = 0; i < ls.length && out.length < maxLines; i++) {
        const l = ls[i];
        if (/^(?:diff --git|index |--- |\+\+\+ |\\ No newline)/.test(l)) continue;
        const hm = l.match(/^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@(.*)$/);
        if (hm) { o = Number(hm[1]) || 1; n = Number(hm[2]) || 1; out.push({ kind: 'hunk', oldLine: null, newLine: null, ln: '', sign: '@@', text: trunc(l) }); continue; }
        if (l[0] === '+') { const nl = n++, rt = l.slice(1); out.push({ kind: 'add', oldLine: null, newLine: nl, ln: String(nl), sign: '+', text: trunc(rt), rawText: rt }); }
        else if (l[0] === '-') { const ol = o++, rt = l.slice(1); out.push({ kind: 'del', oldLine: ol, newLine: null, ln: String(ol), sign: '-', text: trunc(rt), rawText: rt }); }
        else if (l.length || out.length) { const ol = o++, nl = n++, rt = l[0] === ' ' ? l.slice(1) : l; out.push({ kind: 'ctx', oldLine: ol, newLine: nl, ln: String(nl), sign: ' ', text: trunc(rt), rawText: rt }); }
      }
      return out;
    }
    function buildPairDiffLines(oldText, newText, startLine = 1, maxLines = RAW_MAX_LINES) {
      const sO = String(oldText || ''), sN = String(newText || '');
      if (sO === sN || sO.length + sN.length > MAX_BYTES) return [];
      const base = Math.max(1, Number(startLine) || 1), a = splitLines(sO), b = splitLines(sN), out = [];
      let p = 0;
      while (p < a.length && p < b.length && a[p] === b[p]) p++;
      let saI = a.length - 1, sbI = b.length - 1;
      while (saI >= p && sbI >= p && a[saI] === b[sbI]) { saI--; sbI--; }
      const push = (kind, ol, nl, sign, text) => { if (out.length < maxLines) out.push({ kind, oldLine: ol, newLine: nl, ln: String(nl ?? ol ?? ''), sign, text: trunc(text), rawText: String(text ?? '') }); };
      for (let i = Math.max(0, p - 2); i < p; i++) push('ctx', base + i, base + i, ' ', a[i]);
      for (let i = p; i <= saI; i++) push('del', base + i, null, '-', a[i]);
      for (let i = p; i <= sbI; i++) push('add', null, base + i, '+', b[i]);
      for (let i = sbI + 1, te = Math.min(b.length, sbI + 3); i < te; i++) push('ctx', base + i, base + i, ' ', b[i]);
      return out;
    }
    function buildNewLines(rawText, maxLines = RAW_MAX_LINES) {
      const raw = String(rawText || '');
      if (!raw || raw.length > MAX_BYTES) return { lines: [], total: 0 };
      const ls = splitLines(raw), out = [];
      for (let i = 0; i < ls.length && out.length < maxLines; i++) out.push({ kind: 'add', oldLine: null, newLine: i + 1, ln: String(i + 1), sign: '+', text: trunc(ls[i]), rawText: ls[i] });
      return { lines: out, total: ls.length };
    }
    function normLines(arr, maxLines = RAW_MAX_LINES) {
      const out = [];
      let o = 1, n = 1;
      for (let i = 0; i < arr.length && out.length < maxLines; i++) {
        const it = arr[i];
        if (isStr(it)) {
          if (it[0] === '+') { const nl = n++, rt = it.slice(1); out.push({ kind: 'add', oldLine: null, newLine: nl, ln: String(nl), sign: '+', text: trunc(rt), rawText: rt }); }
          else if (it[0] === '-') { const ol = o++, rt = it.slice(1); out.push({ kind: 'del', oldLine: ol, newLine: null, ln: String(ol), sign: '-', text: trunc(rt), rawText: rt }); }
          else if (it.startsWith('@@')) out.push({ kind: 'hunk', oldLine: null, newLine: null, ln: '', sign: '@@', text: trunc(it) });
          else { const ol = o++, nl = n++, rt = it[0] === ' ' ? it.slice(1) : it; out.push({ kind: 'ctx', oldLine: ol, newLine: nl, ln: String(nl), sign: ' ', text: trunc(rt), rawText: rt }); }
          continue;
        }
        if (!isObj(it)) continue;
        const kind = mapProtoOrStrKind(it.kind !== undefined ? it.kind : it.type);
        if (kind === 'hunk') {
          const hm = String(it.text || '').match(/^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)/);
          if (hm) { o = Number(hm[1]) || o; n = Number(hm[2]) || n; }
          out.push({ kind: 'hunk', oldLine: null, newLine: null, ln: '', sign: '@@', text: trunc(it.text ?? it.header ?? '') });
          continue;
        }
        const rOld = it.oldLine ?? it.oldLineNumber ?? it.old_line, rNew = it.newLine ?? it.newLineNumber ?? it.new_line, rLn = it.ln ?? it.lineNumber;
        let oldLine = Number.isFinite(Number(rOld)) && rOld !== null && rOld !== '' ? Number(rOld) : null;
        let newLine = Number.isFinite(Number(rNew)) && rNew !== null && rNew !== '' ? Number(rNew) : null;
        if (kind === 'add') { if (newLine === null) newLine = Number.isFinite(Number(rLn)) && rLn !== '' ? Number(rLn) : n; n = newLine + 1; }
        else if (kind === 'del') { if (oldLine === null) oldLine = Number.isFinite(Number(rLn)) && rLn !== '' ? Number(rLn) : o; o = oldLine + 1; }
        else { if (newLine === null) newLine = Number.isFinite(Number(rLn)) && rLn !== '' ? Number(rLn) : n; if (oldLine === null) oldLine = o; n = newLine + 1; o = oldLine + 1; }
        const rawLine = String(it.rawText ?? it.text ?? it.content ?? it.value ?? it.line ?? '');
        out.push({ kind, oldLine, newLine, ln: String(rLn ?? (kind === 'del' ? oldLine : newLine) ?? ''), sign: String(it.sign ?? (kind === 'add' ? '+' : kind === 'del' ? '-' : ' ')), text: trunc(rawLine), rawText: rawLine });
      }
      return out;
    }
    function parseHunks(hunks, maxLines = RAW_MAX_LINES) {
      const out = [];
      for (let i = 0; i < hunks.length && out.length < maxLines; i++) {
        const h = hunks[i];
        if (!isObj(h) || !Array.isArray(h.lines)) continue;
        const o = Number(h.oldStart ?? h.oldLineStart ?? 1) || 1, n = Number(h.newStart ?? h.newLineStart ?? o) || 1;
        if (out.length > 0 || h.header) out.push({ kind: 'hunk', oldLine: null, newLine: null, ln: '', sign: '@@', text: trunc(h.header || `@@ -${o} +${n} @@`) });
        for (const row of normLines(h.lines, maxLines - out.length)) out.push(row);
      }
      return out;
    }
    function computeStatsAndNewFile(lines, explicitNew) {
      let added = 0, removed = 0, ctx = 0;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].kind === 'add') added++; else if (lines[i].kind === 'del') removed++; else if (lines[i].kind === 'ctx') ctx++;
      }
      return { added, removed, ctx, isNewFile: Boolean(explicitNew || (added > 0 && removed === 0 && ctx === 0)) };
    }
    function adaptDiffResponse(raw, maxLines = 0) {
      if (!raw) return null;
      const lim = maxLines > 0 ? maxLines : RAW_MAX_LINES;
      if (isStr(raw)) {
        const lines = parseUnifiedDiffLines(raw, lim);
        if (!lines.length) return null;
        const st = computeStatsAndNewFile(lines, false);
        return { lines, additions: st.added, deletions: st.removed, isNewFile: st.isNewFile, totalLines: lines.length };
      }
      if (!isObj(raw)) return null;
      const ud = raw.unifiedDiff ?? raw.unified_diff ?? raw.diff?.unifiedDiff ?? raw.result?.unifiedDiff ?? null;
      let lines = [];
      if (Array.isArray(raw.structuredLines) && raw.structuredLines.length) lines = normLines(raw.structuredLines, lim);
      else if (isObj(ud) && Array.isArray(ud.lines) && ud.lines.length) lines = normLines(ud.lines, lim);
      else if (isObj(ud) && Array.isArray(ud.chunks) && ud.chunks.length) lines = parseHunks(ud.chunks, lim);
      else if (isObj(ud) && Array.isArray(ud.hunks) && ud.hunks.length) lines = parseHunks(ud.hunks, lim);
      else if (isStr(ud) && ud.trim()) lines = parseUnifiedDiffLines(ud, lim);
      else if (Array.isArray(raw.lines) && raw.lines.length) lines = normLines(raw.lines, lim);
      else if (Array.isArray(raw.chunks) && raw.chunks.length) lines = parseHunks(raw.chunks, lim);
      else if (Array.isArray(raw.hunks) && raw.hunks.length) lines = parseHunks(raw.hunks, lim);
      else if (isStr(raw.diff) && isUniDiff(raw.diff)) lines = parseUnifiedDiffLines(raw.diff, lim);
      else if (isStr(raw.patch) && isUniDiff(raw.patch)) lines = parseUnifiedDiffLines(raw.patch, lim);
      if (!lines.length) return null;
      const st = computeStatsAndNewFile(lines, Boolean(raw.isNewFile === true || raw.isCreated === true || raw.mode === 'new-file'));
      const additions = Number.isFinite(Number(raw.stats?.added ?? raw.additions)) ? Number(raw.stats?.added ?? raw.additions) : st.added;
      const deletions = Number.isFinite(Number(raw.stats?.removed ?? raw.deletions)) ? Number(raw.stats?.removed ?? raw.deletions) : st.removed;
      return { lines, additions, deletions, isNewFile: raw.isNewFile !== undefined ? Boolean(raw.isNewFile) : st.isNewFile, totalLines: Number(raw.totalLines) || lines.length, truncated: Boolean(raw.truncated), cumulativeDiff: Boolean(raw.cumulativeDiff), focusHunk: raw.focusHunk, mode: raw.mode || (st.isNewFile ? 'new-file' : 'ls-step-diff'), fileName: raw.fileName || '' };
    }

    const PAIR_KEYS = 'TargetContent,ReplacementContent|targetContent,replacementContent|target_content,replacement_content|Target,Replacement|oldText,newText|old_text,new_text|oldString,newString|old_string,new_string|before,after|original,modified'.split('|').map((s) => s.split(','));
    const DIFF_STR_KEYS = 'unifiedDiff|unified_diff|unified|diff|patch|diffText|rawDiff|gitDiff|codeDiff'.split('|');
    const CHUNK_KEYS = 'ReplacementChunks|replacementChunks|replacement_chunks|edits|chunks|changes'.split('|');
    const URI_KEYS = 'uri|fileUri|filePath|TargetFile|targetFile|target_file|AbsolutePath|absolutePath|path|Path'.split('|');
    const PRIO_KEYS = 'step|value|args|result|data|contentBlocks|fileDiff|diff|toolCall|edit|payload'.split('|');
    const SKIP_KEYS = new Set('return|child|sibling|alternate|stateNode|_owner|ownerDocument|parentNode|parentElement|children|props|metadata|lexicalEditor|userStatus|cascadeModelConfigData|tokenizationService|customLinks|chatPills'.split('|'));
    const CREATED_TOOL_RE = /^(?:write_file|write_to_file|create_file|create_new_file)$/i;
    const CREATED_ROW_RE = /(?:^|[\s\u3000:])(?:Created|Wrote)(?=[\s\u3000:]|$)|已创建|创建了|新建/i;
    const isPathStr = (v) => isStr(v) && Boolean(v.trim()) && v.length <= 1024 && (v.trim().startsWith('file:') || v.includes('/') || v.includes('\\') || /^[A-Za-z0-9._-]+\.[A-Za-z0-9]{1,8}$/.test(v.trim()));

    function extractPair(obj, maxLines = MAX_CLIENT_LINES) {
      if (!isObj(obj)) return [];
      const sl = Number(obj.StartLine ?? obj.startLine ?? obj.start_line ?? obj.lineNumber ?? obj.oldStart) || 1;
      for (let i = 0; i < PAIR_KEYS.length; i++) {
        const ov = obj[PAIR_KEYS[i][0]], nv = obj[PAIR_KEYS[i][1]];
        if ((isStr(ov) || isStr(nv)) && (ov || nv) && ov !== nv) { const b = buildPairDiffLines(isStr(ov) ? ov : '', isStr(nv) ? nv : '', sl, maxLines); if (b.length) return b; }
      }
      return [];
    }
    function extractChunks(chunks, maxLines = MAX_CLIENT_LINES) {
      if (!Array.isArray(chunks) || !chunks.length) return [];
      const out = [];
      for (let i = 0; i < chunks.length && out.length < maxLines; i++) {
        const ch = chunks[i]; if (!isObj(ch)) continue;
        const seg = isStr(ch.unifiedDiff) && isUniDiff(ch.unifiedDiff) ? parseUnifiedDiffLines(ch.unifiedDiff, maxLines - out.length)
          : isStr(ch.diff) && isUniDiff(ch.diff) ? parseUnifiedDiffLines(ch.diff, maxLines - out.length)
          : isObj(ch.unifiedDiff) && Array.isArray(ch.unifiedDiff.lines) ? normLines(ch.unifiedDiff.lines, maxLines - out.length)
          : extractPair(ch, maxLines - out.length);
        if (seg.length) {
          if (out.length > 0 && out.length < maxLines) out.push({ kind: 'hunk', oldLine: null, newLine: null, ln: '', sign: '@@', text: `@@ -${Number(ch.StartLine ?? ch.startLine ?? 1) || 1} @@` });
          for (let j = 0; j < seg.length && out.length < maxLines; j++) out.push(seg[j]);
        }
      }
      return out.length ? out : (chunks.some((c) => isObj(c) && (c.kind || c.type !== undefined) && (c.text !== undefined || c.content !== undefined || c.value !== undefined || c.line !== undefined)) ? normLines(chunks, maxLines) : []);
    }
    function scanObj(rootObj, st) {
      if (!isObj(rootObj)) return;
      const q = [{ obj: rootObj, d: 0 }];
      for (let qi = 0; qi < q.length && st.nodes < 200; qi++) {
        const { obj, d } = q[qi];
        if (!isObj(obj) || st.visited.has(obj) || obj.nodeType === 1 || obj.nodeType === 9 || isFn(obj.addEventListener)) continue;
        st.visited.add(obj); st.nodes++; let hp = false;
        for (let i = 0; i < URI_KEYS.length; i++) { const v = obj[URI_KEYS[i]]; if (isPathStr(v)) { hp = true; if (!st.uri) { st.uri = v.trim(); if (!st.fileName) st.fileName = baseUri(st.uri); } break; } }
        if (!st.fileName && isPathStr(obj.file)) st.fileName = baseUri(obj.file);
        if (!st.stepCtx && isObj(obj.diffContext)) st.stepCtx = obj.diffContext;
        if (CREATED_TOOL_RE.test(String(obj.toolName || obj.tool || obj.name || '')) || obj.isCreated === true || obj.isNewFile === true || obj.newFile === true) st.isCreated = true;
        const ds = obj.diffStats || obj.stats || obj;
        if (isObj(ds)) { const a = Number(ds.additions ?? ds.linesAdded), dl = Number(ds.deletions ?? ds.linesRemoved); if (!st.additions && Number.isFinite(a) && a > 0) st.additions = Math.trunc(a); if (!st.deletions && Number.isFinite(dl) && dl > 0) st.deletions = Math.trunc(dl); }
        if (!st.lines.length) for (let i = 0; i < DIFF_STR_KEYS.length; i++) { const dv = obj[DIFF_STR_KEYS[i]]; if (isStr(dv) && isUniDiff(dv)) { const ps = parseUnifiedDiffLines(dv, MAX_CLIENT_LINES); if (ps.length) { st.lines = ps; break; } } else if (isObj(dv) && Array.isArray(dv.lines)) { const ps = normLines(dv.lines, MAX_CLIENT_LINES); if (ps.length) { st.lines = ps; break; } } }
        if (!st.lines.length && Array.isArray(obj.hunks) && obj.hunks.length) st.lines = parseHunks(obj.hunks, MAX_CLIENT_LINES);
        if (!st.lines.length) for (let i = 0; i < CHUNK_KEYS.length; i++) if (Array.isArray(obj[CHUNK_KEYS[i]]) && obj[CHUNK_KEYS[i]].length) { const ex = extractChunks(obj[CHUNK_KEYS[i]], MAX_CLIENT_LINES); if (ex.length) { st.lines = ex; break; } }
        if (!st.lines.length) { const pl = extractPair(obj, MAX_CLIENT_LINES); if (pl.length) st.lines = pl; }
        if (!st.lines.length && !st.writeLines.length && !obj.Append && (hp || st.isCreated) && !PAIR_KEYS.some((p) => isStr(obj[p[0]]) && obj[p[0]].length > 0)) {
          const expC = isStr(obj.Content) ? obj.Content : isStr(obj.CodeContent) ? obj.CodeContent : '';
          const cv = expC || (st.isCreated && isStr(obj.content) ? obj.content : '');
          if (cv && cv.length <= MAX_BYTES) { const b = buildNewLines(cv, MAX_CLIENT_LINES); if (b.lines.length) { st.writeLines = b.lines; st.writeTotal = b.total; if (expC) st.isCreated = true; } }
        }
        if (st.lines.length && st.uri) return;
        if (d >= 8) continue;
        if (Array.isArray(obj)) { for (let i = 0; i < Math.min(obj.length, 12); i++) if (isObj(obj[i])) q.push({ obj: obj[i], d: d + 1 }); }
        else {
          const seen = new Set();
          for (let i = 0; i < PRIO_KEYS.length; i++) { const k = PRIO_KEYS[i]; if (isObj(obj[k])) { seen.add(k); q.push({ obj: obj[k], d: d + 1 }); } }
          const ks = Object.keys(obj);
          for (let i = 0; i < Math.min(ks.length, 40); i++) { const k = ks[i]; if (!seen.has(k) && !SKIP_KEYS.has(k) && !k.startsWith('__react') && isObj(obj[k])) q.push({ obj: obj[k], d: d + 1 }); }
        }
      }
    }
    function extractInlineDiffPayload(badgeEl, rowEl, winRef) {
      let uri = '', fileName = '', additions = 0, deletions = 0, lines = [], totalLines = 0, source = '', isCreated = false, writeLines = [], writeTotal = 0;
      let cascadeId = null, stepIndex = null, workspaceRoot = null;
      const W = winRef || (typeof window !== 'undefined' ? window : G), bridge = W?.__agPrismHostLsBridge;
      if (bridge && isFn(bridge.readStepMeta)) {
        const m1 = bridge.readStepMeta(badgeEl) || bridge.readStepMeta(rowEl);
        if (m1) { if (m1.uri) { uri = m1.uri; fileName = baseUri(uri); } if (m1.cascadeId) cascadeId = m1.cascadeId; if (Number.isFinite(Number(m1.stepIndex)) && m1.stepIndex !== null) stepIndex = Number(m1.stepIndex); if (m1.workspaceRoot) workspaceRoot = m1.workspaceRoot; }
      }
      const uAttr = ga(badgeEl, 'data-ag-diff-uri') || ga(rowEl, 'data-ag-diff-uri');
      if (!uri && isStr(uAttr) && uAttr.trim()) { uri = uAttr.trim(); fileName = baseUri(uri); }
      const rawJson = ga(badgeEl, 'data-ag-diff-json') || ga(rowEl, 'data-ag-diff-json');
      if (rawJson && rawJson.length <= MAX_BYTES) {
        try {
          const p = JSON.parse(rawJson);
          if (isObj(p)) {
            if (!uri && isStr(p.uri || p.filePath || p.path)) uri = String(p.uri || p.filePath || p.path).trim();
            if (isStr(p.file)) fileName = baseUri(p.file);
            if (!fileName && uri) fileName = baseUri(uri);
            if (typeof p.additions === 'number') additions = p.additions;
            if (typeof p.deletions === 'number') deletions = p.deletions;
            if (p.isCreated === true || p.isNewFile === true) isCreated = true;
            if (p.cascadeId && !cascadeId) cascadeId = String(p.cascadeId);
            if (Number.isFinite(Number(p.stepIndex)) && stepIndex === null) stepIndex = Number(p.stepIndex);
            const adapted = adaptDiffResponse(p, MAX_CLIENT_LINES);
            lines = adapted ? adapted.lines : extractPair(p, MAX_CLIENT_LINES);
            if (lines.length) source = 'step-patch';
          }
        } catch {}
      }
      if ((!lines.length || !uri) && (badgeEl || rowEl)) {
        try {
          const st = { uri, fileName, additions, deletions, lines, writeLines: [], writeTotal: 0, isCreated, stepCtx: null, visited: new WeakSet(), nodes: 0 };
          const scanNode = (el, maxUp) => {
            if (!el) return;
            const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
            for (let d = 0, f = fk ? el[fk] : null; d < maxUp && f; d++, f = f.return) {
              if (isObj(f.memoizedProps)) scanObj(f.memoizedProps, st);
              if (!st.lines.length && isObj(f.memoizedState)) for (let hs = 0, h = f.memoizedState; hs < 10 && isObj(h); hs++, h = h.next) { if (isObj(h.memoizedState)) scanObj(h.memoizedState, st); if (st.lines.length && st.uri) break; }
              if (st.lines.length && st.uri) break;
            }
          };
          scanNode(badgeEl, 28); if (!st.lines.length || !st.uri) scanNode(rowEl, 16);
          uri = st.uri || uri; fileName = st.fileName || fileName; additions = st.additions || additions; deletions = st.deletions || deletions;
          isCreated = Boolean(isCreated || st.isCreated); writeLines = st.writeLines; writeTotal = st.writeTotal;
          if (st.lines.length) { lines = st.lines; source = 'step-patch'; }
          if (!lines.length && isFn(W?.__agPrismResolveInlineDiff)) {
            const ad = adaptDiffResponse(W.__agPrismResolveInlineDiff({ uri, fileName, additions, deletions, diffContext: st.stepCtx, badgeEl, rowEl }), MAX_CLIENT_LINES);
            if (ad?.lines?.length) { lines = ad.lines; source = 'step-patch'; }
          }
        } catch {}
      }
      if (!additions && !deletions) { const txt = String(badgeEl?.textContent || ''), am = txt.match(/\+(\d+)/), dm = txt.match(/-(\d+)/); if (am) additions = Number(am[1]) || 0; if (dm) deletions = Number(dm[1]) || 0; }
      if (!isCreated && (ga(badgeEl, 'data-ag-diff-created') === '1' || ga(rowEl, 'data-ag-diff-created') === '1' || (deletions === 0 && CREATED_ROW_RE.test(String(rowEl?.textContent || ''))))) isCreated = true;
      if (!lines.length && writeLines.length && (isCreated || deletions === 0)) { lines = writeLines; totalLines = writeTotal || writeLines.length; source = 'new-file'; isCreated = true; }
      const calc = computeStatsAndNewFile(lines, isCreated);
      if (lines.length && !additions && !deletions) { additions = calc.added; deletions = calc.removed; }
      if (!fileName && uri) fileName = baseUri(uri);
      if (!fileName && rowEl) { const fm = String(rowEl.textContent || '').trim().match(/([A-Za-z0-9._-]+\.[A-Za-z0-9]{1,8})/); if (fm) fileName = fm[1]; }
      return { uri, fileName: fileName || 'Diff Preview', additions, deletions, lines, totalLines: totalLines || lines.length, source, isCreated, isNewFile: calc.isNewFile, cascadeId, stepIndex, workspaceRoot };
    }

    // --- DOM Rendering Helpers (32px precision topbar + line '+' annotations + zero jagged dashes) ---
    function mkSvg(doc, kind, sz = 13, cls = '') {
      const NS = 'http://www.w3.org/2000/svg';
      if (!isFn(doc?.createElementNS)) { const sp = doc.createElement('span'); if (cls) sa(sp, 'class', cls); sa(sp, 'aria-hidden', 'true'); return sp; }
      const svg = doc.createElementNS(NS, 'svg');
      if (cls) sa(svg, 'class', cls);
      for (const [k, v] of [['width', sz], ['height', sz], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.65'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) sa(svg, k, v);
      if (SVG_P[kind]) for (const d of SVG_P[kind]) { const n = doc.createElementNS(NS, 'path'); sa(n, 'd', d); svg.appendChild(n); }
      return svg;
    }
    function buildPrecisionTopBar(doc, tr, meta, handlers) {
      const mk = (t, c, x, ...ks) => { const e = doc.createElement(t); if (c) e.className = c; if (x != null) e.textContent = String(x); for (const k of ks) if (k) e.appendChild(k); return e; };
      const mkB = (act, ic, lbl, fn) => { const b = mk('button', P + 'act-btn', null, mkSvg(doc, ic, 13)); b.type = 'button'; sa(b, 'data-ag-diff-act', act); sa(b, 'title', lbl); sa(b, 'aria-label', lbl); b.addEventListener('click', (ev) => { stopEv(ev); fn(b); }); return b; };
      const statsEl = mk('span', P + 'stats'), pillEl = mk('span', P + 'pill'); pillEl.hidden = true;
      const metaEl = mk('div', P + 'meta', null, mk('span', P + 'glyph', null, mkSvg(doc, 'file', 13)), mk('span', P + 'file', meta.fileName || 'Diff Preview'), statsEl, pillEl);
      const floatActs = mk('div', P + 'float-acts', null, mkB('wrap', 'wrap', tr('wrap'), handlers.onToggleWrap), mkB('copy', 'copy', tr('copy'), handlers.onCopy), mkB('sidebar', 'external', tr('openSidebar'), handlers.onOpenSb), mkB('collapse', 'close', tr('collapse'), handlers.onCollapse));
      const topBar = mk('div', P + 'top', null, metaEl, floatActs);
      const syncMeta = (fileName, addN, delN, badgeText) => {
        const fNode = qs(metaEl, _C + 'file'); if (fNode && fileName) fNode.textContent = fileName;
        while (statsEl.firstChild) statsEl.removeChild(statsEl.firstChild);
        if (addN > 0) statsEl.appendChild(mk('span', P + 'stat-add', '+' + addN));
        if (delN > 0) statsEl.appendChild(mk('span', P + 'stat-del', '-' + delN));
        if (badgeText) { pillEl.textContent = badgeText; pillEl.hidden = false; ra(pillEl, 'hidden'); }
        else { pillEl.textContent = ''; pillEl.hidden = true; sa(pillEl, 'hidden', ''); }
      };
      return { topBar, floatActs, syncMeta, mkSvg: (k, sz) => mkSvg(doc, k, sz) };
    }
    function pickFocusHunk(rows, mode, stObj, stepSt) {
      if (mode !== 'git-diff') return -1;
      const hm = new Map();
      for (let i = 0; i < rows.length; i++) { const r = rows[i]; if (r.kind === 'hunk') continue; let s = hm.get(r.hi); if (!s) { s = { idx: r.hi, a: 0, d: 0 }; hm.set(r.hi, s); } if (r.kind === 'add') s.a++; else if (r.kind === 'del') s.d++; }
      const sf = stObj?.focusHunk; if (Number.isInteger(sf) && sf >= 0 && hm.has(sf)) return sf;
      if (!stObj?.cumulativeDiff || hm.size < 2 || !stepSt) return -1;
      const hA = Math.max(0, Number(stepSt.additions) || 0), hD = Math.max(0, Number(stepSt.deletions) || 0);
      if (!hA && !hD) return -1;
      let bI = -1, bS = -Infinity;
      for (const h of hm.values()) { const sc = (hD > 0 ? (h.d > 0 ? 10000 : 0) + (hA > 0 && h.a > 0 && h.d > 0 ? 5000 : 0) : (hA > 0 && h.a > 0 && h.d === 0 ? 4000 : 0)) + (h.a === hA && h.d === hD ? 2000 : 0) - Math.abs(h.a - hA) * 4 - Math.abs(h.d - hD) * 6 - h.idx * 0.5; if (sc > bS) { bS = sc; bI = h.idx; } }
      return bI;
    }
    function renderDiffBody(ctx) {
      const { doc, tr, getBasket, bodyEl, bodyWrap, cardEl, lines, stateKind, metaMode, totalStats, opts } = ctx;
      if (!doc || !bodyEl) return { focusAnchor: null };
      const mk = (t, c, x, ...ks) => { const e = doc.createElement(t); if (c) e.className = c; if (x != null) e.textContent = String(x); for (const k of ks) if (k) e.appendChild(k); return e; };
      while (bodyEl.firstChild) bodyEl.removeChild(bodyEl.firstChild);
      const oldNote = qs(cardEl, _C + 'note'); if (oldNote) oldNote.remove();
      const isNewFile = Boolean(totalStats?.isNewFile || metaMode === 'new-file');
      if (cardEl) {
        if (isNewFile) { cardEl.classList.add('is-new-file'); sa(cardEl, 'data-ag-diff-new-file', '1'); }
        else { cardEl.classList.remove('is-new-file'); ra(cardEl, 'data-ag-diff-new-file'); }
      }
      if (!Array.isArray(lines) || !lines.length) {
        if (stateKind === 'loading') { bodyEl.appendChild(mk('div', P + 'loading', tr('loading'))); return { focusAnchor: null }; }
        bodyEl.appendChild(mk('div', P + 'empty', tr(stateKind === 'binary' ? 'binary' : stateKind === 'sensitive' ? 'sensitive' : 'noPreview')));
        return { focusAnchor: null };
      }
      let notice = '';
      if (metaMode === 'snapshot' && !isNewFile) notice = tr('snapshotNotice');
      else if (metaMode === 'git-diff' && totalStats?.cumulativeDiff === true) notice = tr('cumulativeNotice', { a: Number(totalStats.additions) || 0, d: Number(totalStats.deletions) || 0 });
      if (notice && cardEl) {
        const nt = mk('div', P + 'note', notice);
        if (bodyWrap && bodyWrap.parentNode === cardEl && isFn(cardEl.insertBefore)) cardEl.insertBefore(nt, bodyWrap); else cardEl.appendChild(nt);
      }
      const allRows = [];
      let seen = false, gap = false, gapTitle = '', hi = 0;
      for (let i = 0; i < Math.min(lines.length, RAW_MAX_LINES); i++) {
        const r = lines[i]; if (!isObj(r)) continue;
        const kind = r.kind === 'add' || r.kind === 'del' || r.kind === 'hunk' ? r.kind : 'ctx';
        if (kind === 'hunk') { if (seen) { gap = true; gapTitle = String(r.text || ''); } continue; }
        if (gap) { gap = false; hi++; allRows.push({ kind: 'hunk', ln: '', sign: '', text: gapTitle, nextHi: hi }); gapTitle = ''; }
        seen = true;
        const numLn = kind === 'del' ? (r.oldLine ?? r.ln) : (r.newLine ?? r.ln);
        const oldLn = r.oldLine != null && r.oldLine !== '' ? String(r.oldLine) : (kind === 'del' ? String(r.ln ?? '') : '');
        const newLn = r.newLine != null && r.newLine !== '' ? String(r.newLine) : (kind === 'add' || kind === 'ctx' ? String(r.ln ?? '') : '');
        const rawTxt = r.rawText !== undefined ? String(r.rawText) : String(r.text ?? '');
        allRows.push({ kind, ln: String(numLn ?? ''), oldLn, newLn, lineNum: Number(numLn) || 0, sign: String(r.sign ?? (kind === 'add' ? '+' : kind === 'del' ? '-' : ' ')), text: trunc(rawTxt), rawText: rawTxt, hi });
      }
      const expanded = Boolean(opts?.expanded), expandedGaps = opts?.expandedGaps || {};
      const Syntax = G.__agPrismInlineDiffSyntax || (typeof require === 'function' ? (() => { try { return require('./inline-diff-syntax.js'); } catch { return null; } })() : null);
      const view = Syntax && isFn(Syntax.buildHunkView)
        ? Syntax.buildHunkView(allRows, { isNewFile, expanded, expandedGaps, defaultHunks: 3, newFileLimit: NEW_FILE_PREVIEW_LIMIT, context: 3 })
        : (() => {
          const lim = expanded ? RAW_MAX_LINES : NEW_FILE_PREVIEW_LIMIT;
          const sliced = allRows.slice(0, lim);
          return { items: sliced.map((row, idx) => ({ type: row.kind === 'hunk' ? 'hunk' : 'line', row, idx })), remainingLines: Math.max(0, allRows.length - sliced.length), remainingHunks: 0, totalLines: allRows.length };
        })();
      const visRows = view.items.filter((x) => x.type === 'line' || x.type === 'hunk').map((x) => x.row);
      const llbl = tr('longLineTag', null, 'long line'), fh = pickFocusHunk(visRows, metaMode, totalStats, opts?.stepStats), stLbl = fh >= 0 ? tr('stepBadge', null, 'This step') : '';
      const mkTag = () => { const t = mk('span', P + 'step-tag', stLbl); sa(t, 'data-ag-diff-focus-badge', '1'); return t; };
      let f0 = -1, f1 = -1, focusAnchor = null;
      if (fh >= 0) {
        for (let i = 0; i < view.items.length; i++) {
          const it = view.items[i];
          if (it.type === 'line' && it.row.hi === fh) { if (f0 < 0) f0 = i; f1 = i; }
        }
        if (fh === 0 && f0 >= 0) { const sep = mk('div', P + 'focus-sep', null, mk('span', P + 'ln', ''), mkTag()); sa(sep, 'data-ag-diff-focus', '1'); bodyEl.appendChild(sep); focusAnchor = sep; }
      }
      const uri = opts?.uri || '', fileName = opts?.fileName || 'file', scopeKey = opts?.scopeKey;
      const lang = Syntax && isFn(Syntax.inferLang) ? Syntax.inferLang(fileName || uri) : 'txt';
      const wordMap = Syntax && isFn(Syntax.buildWordDiffMap) ? Syntax.buildWordDiffMap(view.items) : null;
      const annCtrl = Syntax && isFn(Syntax.createAnnotationController)
        ? Syntax.createAnnotationController({ doc, bodyEl, tr, getBasket, uri, fileName, scopeKey, P, _C, mk, sa, ga, qa, stopEv, isFn })
        : { bindRow: () => {}, attachPointerUp: () => {}, syncLineAnnotations: () => {} };
      for (let i = 0; i < view.items.length; i++) {
        const it = view.items[i];
        if (it.type === 'gap') {
          const gb = mk('button', P + 'fold-row', null, mk('span', P + 'fold-gutter'), mk('span', P + 'fold-ico-slot', null, mkSvg(doc, 'fold', 13, P + 'fold-ico')), mk('span', P + 'fold-lbl', tr('expandContext', { n: it.count })));
          gb.type = 'button'; sa(gb, 'data-ag-diff-gap', it.gapId);
          gb.addEventListener('click', (ev) => { stopEv(ev); expandedGaps[it.gapId] = true; opts?.onExpandGap?.(it.gapId); });
          bodyEl.appendChild(gb); continue;
        }
        const r = it.row;
        if (it.type === 'hunk' || r.kind === 'hunk') {
          const fs = fh > 0 && r.nextHi === fh, hm = r.text && /^@@\s+-\d+(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@\s*(.*)$/.exec(r.text), hlbl = hm ? ('L' + hm[1] + (hm[2] ? '  ' + hm[2].slice(0, 48) : '')) : '';
          const hl = mk('div', P + (fs ? 'line is-hunk is-focus-sep' : 'line is-hunk'), null, mk('span', P + 'ln', ''), fs ? mkTag() : null, hlbl ? mk('span', P + 'hdr-txt', hlbl) : null);
          if (r.text) sa(hl, 'title', r.text); if (fs) { sa(hl, 'data-ag-diff-focus', '1'); focusAnchor = hl; }
          bodyEl.appendChild(hl); continue;
        }
        const isF = fh >= 0 && r.hi === fh, fc = isF ? ` is-focus${i === f0 ? ' is-focus-start' : ''}${i === f1 ? ' is-focus-end' : ''}` : '';
        const plusBtn = mk('button', P + 'plus', '+'); plusBtn.type = 'button'; sa(plusBtn, 'data-ag-diff-ann-plus', '1'); sa(plusBtn, 'title', tr('annotateLine')); sa(plusBtn, 'aria-label', tr('annotateLine'));
        const lnNodes = isNewFile ? [mk('span', P + 'ln is-new-only', r.newLn || r.ln)] : [mk('span', P + 'ln is-old', r.oldLn), mk('span', P + 'ln is-new', r.newLn)];
        const annSlot = mk('span', P + 'ann-slot', null, plusBtn), gutter = mk('span', P + 'gutter', null, annSlot, ...lnNodes);
        const codeEl = mk('span', P + 'code'), wm = wordMap?.get?.(it.idx);
        if (Syntax && isFn(Syntax.renderSyntaxCode) && r.text) Syntax.renderSyntaxCode(doc, codeEl, r.text, lang, wm?.spans, wm?.cls);
        else codeEl.textContent = r.text;
        const signEl = isNewFile ? null : mk('span', P + 'sign', r.sign);
        const rn = mk('div', `${P}line is-${r.kind}${fc}`, null, gutter, signEl, codeEl, r.text.endsWith('…') ? mk('span', P + 'wrap-tag', llbl) : null);
        if (uri) sa(rn, 'data-ag-diff-uri', uri); if (r.ln) sa(rn, 'data-ag-diff-line', r.ln); sa(rn, 'data-ag-diff-side', r.kind);
        const curLn = r.lineNum || (it.idx + 1);
        annCtrl.bindRow(rn, annSlot, plusBtn, lnNodes, curLn, r.kind, r.rawText || r.text);
        if (isF) { sa(rn, 'data-ag-diff-focus', '1'); if (!focusAnchor && i === f0) focusAnchor = rn; }
        bodyEl.appendChild(rn);
      }
      annCtrl.attachPointerUp();
      if (opts?.boxEl) opts.boxEl._agRefreshAnn = annCtrl.syncLineAnnotations;
      annCtrl.syncLineAnnotations();
      const mkMore = (act, lbl, fn) => { const b = mk('button', P + 'more-bar', lbl); b.type = 'button'; sa(b, 'data-ag-diff-act', act); b.addEventListener('click', (ev) => { stopEv(ev); fn(b); }); bodyEl.appendChild(b); };
      if (!expanded && isFn(opts?.onExpandAll)) {
        if (isNewFile && (view.remainingLines > 0 || Boolean(totalStats?.truncated))) {
          const shown = Math.max(0, allRows.length - view.remainingLines);
          const rem = Math.max(view.remainingLines, Math.max(allRows.length, Number(totalStats?.totalLines) || 0) - shown);
          mkMore('expand-all', rem > 0 ? tr('expandAll', { n: rem }) : tr('expandAllPlain'), opts.onExpandAll);
        } else if (!isNewFile && view.remainingHunks > 0) mkMore('expand-all', tr('expandMoreHunks', { n: view.remainingHunks }), opts.onExpandAll);
        else if (Boolean(totalStats?.truncated)) mkMore('expand-all', tr('expandAllPlain'), opts.onExpandAll);
      } else if (expanded && (Boolean(totalStats?.truncated) || Number(totalStats?.totalLines) > allRows.length || lines.length >= RAW_MAX_LINES) && isFn(opts?.onOpenSb)) {
        mkMore('open-sidebar', tr('largeExpandBtn'), opts.onOpenSb);
      }
      const syncOverflow = () => {
        if (!bodyWrap || !bodyEl || bodyEl.isConnected === false) return;
        const wrapped = opts?.boxEl?.getAttribute?.('data-ag-diff-wrap') === '1';
        if (!wrapped && bodyEl.scrollWidth > bodyEl.clientWidth + 2) sa(bodyWrap, 'data-ag-diff-overflow', '1');
        else ra(bodyWrap, 'data-ag-diff-overflow');
      };
      if (bodyWrap) bodyWrap._agSyncOverflow = syncOverflow;
      if (isFn(G?.requestAnimationFrame)) G.requestAnimationFrame(syncOverflow);
      else syncOverflow();
      return { focusAnchor, syncOverflow };
    }

    return [parseUnifiedDiffLines, buildPairDiffLines, extractInlineDiffPayload, adaptDiffResponse, computeStatsAndNewFile, buildPrecisionTopBar, renderDiffBody];
  }

  G.__agPrismInlineDiffRenderer = createInlineDiffParser;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismInlineDiffRenderer = createInlineDiffParser;
  if (typeof module === 'object' && module.exports) module.exports = createInlineDiffParser;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
