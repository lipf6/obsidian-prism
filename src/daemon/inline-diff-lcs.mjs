// Obsidian Prism Daemon 行级 LCS Diff 与结构化 UnifiedDiff 解析器（Tier 1）
import {
  INLINE_DIFF_MAX_DIFF_LINES,
  INLINE_DIFF_MAX_LINE_CHARS,
  truncateInlineDiffLine,
} from './inline-diff-filter.mjs';

const LCS_DP_CELL_LIMIT = 160000;

function splitNormalizedLines(text) {
  const s = String(text ?? '').replace(/\r\n/g, '\n');
  if (!s) return [];
  const arr = s.split('\n');
  if (arr.length > 1 && arr[arr.length - 1] === '') arr.pop();
  return arr;
}

function toLegacyLine(sl) {
  if (sl.type === 'hunk') return { kind: 'hunk', ln: '', sign: '@@', text: sl.text };
  if (sl.type === 'add') return { kind: 'add', ln: String(sl.newLine ?? ''), sign: '+', text: sl.text };
  if (sl.type === 'del') return { kind: 'del', ln: String(sl.oldLine ?? ''), sign: '-', text: sl.text };
  return { kind: 'ctx', ln: String(sl.newLine ?? sl.oldLine ?? ''), sign: ' ', text: sl.text };
}

export function computeLineLcsDiff(
  oldText,
  newText,
  {
    startLine = 1,
    maxLines = INLINE_DIFF_MAX_DIFF_LINES * 10,
    maxLineChars = INLINE_DIFF_MAX_LINE_CHARS,
    contextLines = 3,
  } = {}
) {
  const sOld = String(oldText ?? '');
  const sNew = String(newText ?? '');
  const base = Math.max(1, Math.trunc(Number(startLine) || 1));
  if (sOld === sNew) {
    return { structuredLines: [], lines: [], stats: { added: 0, removed: 0 }, isNewFile: false, totalLines: 0, truncated: false };
  }
  const a = splitNormalizedLines(sOld);
  const b = splitNormalizedLines(sNew);
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p += 1;
  let saI = a.length - 1;
  let sbI = b.length - 1;
  while (saI >= p && sbI >= p && a[saI] === b[sbI]) {
    saI -= 1;
    sbI -= 1;
  }
  const m = saI >= p ? saI - p + 1 : 0;
  const n = sbI >= p ? sbI - p + 1 : 0;
  if (!m && !n) {
    return { structuredLines: [], lines: [], stats: { added: 0, removed: 0 }, isNewFile: false, totalLines: 0, truncated: false };
  }

  const rawOps = [];
  const ctxPreStart = Math.max(0, p - contextLines);
  for (let i = ctxPreStart; i < p; i += 1) {
    rawOps.push({ type: 'ctx', oldLine: base + i, newLine: base + i, text: truncateInlineDiffLine(a[i], maxLineChars) });
  }

  let added = 0;
  let removed = 0;
  if (m > 0 && n > 0 && m * n <= LCS_DP_CELL_LIMIT) {
    const cols = n + 1;
    const dp = new Int32Array((m + 1) * cols);
    for (let i = m - 1; i >= 0; i -= 1) {
      const ai = a[p + i];
      const r = i * cols;
      const nr = (i + 1) * cols;
      for (let j = n - 1; j >= 0; j -= 1) {
        dp[r + j] = ai === b[p + j] ? dp[nr + j + 1] + 1 : Math.max(dp[nr + j], dp[r + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (a[p + i] === b[p + j]) {
        rawOps.push({ type: 'ctx', oldLine: base + p + i, newLine: base + p + j, text: truncateInlineDiffLine(b[p + j], maxLineChars) });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
        rawOps.push({ type: 'del', oldLine: base + p + i, newLine: null, text: truncateInlineDiffLine(a[p + i], maxLineChars) });
        removed += 1;
        i += 1;
      } else {
        rawOps.push({ type: 'add', oldLine: null, newLine: base + p + j, text: truncateInlineDiffLine(b[p + j], maxLineChars) });
        added += 1;
        j += 1;
      }
    }
    while (i < m) {
      rawOps.push({ type: 'del', oldLine: base + p + i, newLine: null, text: truncateInlineDiffLine(a[p + i], maxLineChars) });
      removed += 1;
      i += 1;
    }
    while (j < n) {
      rawOps.push({ type: 'add', oldLine: null, newLine: base + p + j, text: truncateInlineDiffLine(b[p + j], maxLineChars) });
      added += 1;
      j += 1;
    }
  } else {
    for (let i = p; i <= saI; i += 1) {
      rawOps.push({ type: 'del', oldLine: base + i, newLine: null, text: truncateInlineDiffLine(a[i], maxLineChars) });
      removed += 1;
    }
    for (let j = p; j <= sbI; j += 1) {
      rawOps.push({ type: 'add', oldLine: null, newLine: base + j, text: truncateInlineDiffLine(b[j], maxLineChars) });
      added += 1;
    }
  }

  const postEnd = Math.min(b.length, sbI + 1 + contextLines);
  for (let k = sbI + 1; k < postEnd; k += 1) {
    const oldLn = base + a.length - (b.length - k);
    rawOps.push({ type: 'ctx', oldLine: oldLn, newLine: base + k, text: truncateInlineDiffLine(b[k], maxLineChars) });
  }

  const collapsed = [];
  const firstOp = rawOps[0];
  if (firstOp) {
    const o0 = firstOp.oldLine ?? base + p;
    const n0 = firstOp.newLine ?? base + p;
    collapsed.push({ type: 'hunk', oldLine: null, newLine: null, text: `@@ -${o0} +${n0} @@` });
  }
  const minCollapseSpan = contextLines * 2 + 1;
  for (let x = 0; x < rawOps.length;) {
    if (rawOps[x].type !== 'ctx') {
      collapsed.push(rawOps[x]);
      x += 1;
      continue;
    }
    let e = x;
    while (e < rawOps.length && rawOps[e].type === 'ctx') e += 1;
    if (x > 0 && e < rawOps.length && e - x > minCollapseSpan) {
      for (let k = x; k < x + contextLines; k += 1) collapsed.push(rawOps[k]);
      const nxt = rawOps[e - contextLines];
      collapsed.push({ type: 'hunk', oldLine: null, newLine: null, text: `@@ -${nxt.oldLine} +${nxt.newLine} @@` });
      for (let k = e - contextLines; k < e; k += 1) collapsed.push(rawOps[k]);
    } else {
      for (let k = x; k < e; k += 1) collapsed.push(rawOps[k]);
    }
    x = e;
  }

  const cap = Math.max(1, Math.trunc(Number(maxLines) || INLINE_DIFF_MAX_DIFF_LINES));
  const structuredLines = collapsed.slice(0, cap);
  const lines = structuredLines.map(toLegacyLine);
  return {
    structuredLines,
    lines,
    stats: { added, removed },
    isNewFile: added > 0 && removed === 0,
    totalLines: collapsed.length,
    truncated: collapsed.length > cap,
  };
}

export function parseUnifiedDiffStructured(
  rawDiff,
  { maxLines = INLINE_DIFF_MAX_DIFF_LINES * 10, maxLineChars = INLINE_DIFF_MAX_LINE_CHARS } = {}
) {
  const rawLines = String(rawDiff || '').replace(/\r\n/g, '\n').split('\n');
  if (rawLines.length > 0 && rawLines[rawLines.length - 1] === '') rawLines.pop();
  const structuredLines = [];
  let oldLn = 1;
  let newLn = 1;
  let added = 0;
  let removed = 0;
  let inHunk = false;
  let sawNewFileHeader = false;
  const cap = Math.max(1, Math.trunc(Number(maxLines) || INLINE_DIFF_MAX_DIFF_LINES));

  for (let i = 0; i < rawLines.length; i += 1) {
    const l = rawLines[i];
    if (!inHunk) {
      if (l.startsWith('--- /dev/null') || l.startsWith('new file mode')) {
        sawNewFileHeader = true;
        continue;
      }
      if (/^(?:diff --git|index |--- |\+\+\+ )/.test(l)) continue;
    }
    const hm = /^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@/.exec(l);
    if (hm) {
      inHunk = true;
      oldLn = Number(hm[1]) || 1;
      newLn = Number(hm[2]) || 1;
      if (structuredLines.length < cap) {
        structuredLines.push({ type: 'hunk', oldLine: null, newLine: null, text: truncateInlineDiffLine(l, maxLineChars) });
      }
      continue;
    }
    if (!inHunk || l.startsWith('\\')) continue;
    if (l.startsWith('+')) {
      added += 1;
      if (structuredLines.length < cap) {
        structuredLines.push({ type: 'add', oldLine: null, newLine: newLn, text: truncateInlineDiffLine(l.slice(1), maxLineChars) });
      }
      newLn += 1;
    } else if (l.startsWith('-')) {
      removed += 1;
      if (structuredLines.length < cap) {
        structuredLines.push({ type: 'del', oldLine: oldLn, newLine: null, text: truncateInlineDiffLine(l.slice(1), maxLineChars) });
      }
      oldLn += 1;
    } else if (l.startsWith(' ') || l === '') {
      if (structuredLines.length < cap) {
        structuredLines.push({
          type: 'ctx',
          oldLine: oldLn,
          newLine: newLn,
          text: truncateInlineDiffLine(l.startsWith(' ') ? l.slice(1) : '', maxLineChars),
        });
      }
      oldLn += 1;
      newLn += 1;
    }
  }

  return {
    structuredLines,
    lines: structuredLines.map(toLegacyLine),
    stats: { added, removed },
    isNewFile: (sawNewFileHeader && removed === 0) || (added > 0 && removed === 0),
    totalLines: structuredLines.length,
    truncated: false,
  };
}

export function buildStructuredLinesFromProjected(lines = [], { mode = 'git-diff', additions = null, deletions = null } = {}) {
  const arr = Array.isArray(lines) ? lines : [];
  const structuredLines = [];
  let curOld = 1;
  let curNew = 1;
  let addedCount = 0;
  let removedCount = 0;

  for (let i = 0; i < arr.length; i += 1) {
    const r = arr[i];
    if (!r || typeof r !== 'object') continue;
    const k = r.kind || 'ctx';
    const text = String(r.text ?? '');
    if (k === 'hunk') {
      const hm = /^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@/.exec(text);
      if (hm) {
        curOld = Number(hm[1]) || 1;
        curNew = Number(hm[2]) || 1;
      }
      structuredLines.push({ type: 'hunk', oldLine: null, newLine: null, text });
    } else if (k === 'add') {
      const nl = Number.isFinite(Number(r.ln)) && Number(r.ln) > 0 ? Math.trunc(Number(r.ln)) : curNew;
      structuredLines.push({ type: 'add', oldLine: null, newLine: nl, text });
      curNew = nl + 1;
      addedCount += 1;
    } else if (k === 'del') {
      const ol = Number.isFinite(Number(r.ln)) && Number(r.ln) > 0 ? Math.trunc(Number(r.ln)) : curOld;
      structuredLines.push({ type: 'del', oldLine: ol, newLine: null, text });
      curOld = ol + 1;
      removedCount += 1;
    } else {
      const nl = Number.isFinite(Number(r.ln)) && Number(r.ln) > 0 ? Math.trunc(Number(r.ln)) : curNew;
      const ol = curOld;
      structuredLines.push({ type: 'ctx', oldLine: ol, newLine: nl, text });
      curOld = ol + 1;
      curNew = nl + 1;
    }
  }

  const added = Number.isFinite(Number(additions)) ? Math.max(0, Math.trunc(Number(additions))) : addedCount;
  const removed = Number.isFinite(Number(deletions)) ? Math.max(0, Math.trunc(Number(deletions))) : removedCount;
  const isNewFile = mode === 'new-file' || (added > 0 && removed === 0);
  return {
    structuredLines,
    stats: { added, removed },
    isNewFile,
  };
}
