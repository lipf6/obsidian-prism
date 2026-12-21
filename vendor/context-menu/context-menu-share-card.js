// Obsidian Prism -- Ch16 Share Card Canvas Renderer, Markdown Export, Code Save & Clipboard Diff (vendor/context-menu/context-menu-share-card.js)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const LOGICAL_WIDTH = 780;
  const DPR = 2;
  const MAX_LOGICAL_HEIGHT = 8000;
  const PORTAL_ID = 'ag-prism-overlay-portal';
  const STYLE_ID = 'ag-prism-share-card-css';
  const NO_TR_ATTRS = [
    ['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'],
    ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'],
    ['data-ag-no-i18n', ''], ['data-agi18n-ignore', 'true'], ['data-ag-owned', '1'],
  ];

  const SHARE_THEMES = Object.freeze({
    obsidian: Object.freeze({
      outerBg: '#0E0E11', cardBg: '#141418', cardBorder: 'rgba(255,255,255,0.09)',
      headerText: '#F4F4F6', bodyText: '#D6D7DE', mutedText: '#8B8E9B',
      userPillBg: 'rgba(255,255,255,0.06)', codeBg: '#0A0A0D', codeBorder: 'rgba(255,255,255,0.07)',
      divider: 'rgba(255,255,255,0.07)', kw: '#C4B5FD', str: '#86EFAC', num: '#FCD34D', cmt: '#6B7280',
    }),
    porcelain: Object.freeze({
      outerBg: '#F6F8FC', cardBg: '#FFFFFF', cardBorder: 'rgba(15,23,42,0.08)',
      headerText: '#0F172A', bodyText: '#334155', mutedText: '#64748B',
      userPillBg: '#EEF2F7', codeBg: '#F1F5F9', codeBorder: 'rgba(15,23,42,0.08)',
      divider: 'rgba(15,23,42,0.07)', kw: '#6D28D9', str: '#15803D', num: '#B45309', cmt: '#94A3B8',
    }),
  });

  const KEYWORDS = new Set([
    'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'import', 'from', 'export',
    'default', 'class', 'extends', 'async', 'await', 'try', 'catch', 'finally', 'throw', 'new', 'true', 'false',
    'null', 'undefined', 'def', 'fn', 'pub', 'struct', 'impl', 'match', 'type', 'interface',
  ]);

  const SHARE_CSS = [
    '.ag-prism-share-backdrop{position:fixed;inset:0;z-index:9994;display:flex;align-items:center;justify-content:center;padding:24px;background:color-mix(in srgb,var(--ag-prism-bg-canvas,#0e0e11) 62%,transparent);backdrop-filter:blur(10px);pointer-events:auto;}',
    '.ag-prism-share-dialog{position:relative;width:min(880px,94vw);max-height:88vh;display:flex;flex-direction:column;border-radius:16px;background:var(--ag-prism-bg-elevated,#16161b);border:1px solid var(--ag-prism-border-default,rgba(255,255,255,0.12));box-shadow:var(--ag-prism-shadow-popover,0 18px 48px rgba(0,0,0,0.45)),inset 0 1px 0 var(--ag-prism-glass-sheen,rgba(255,255,255,0.08));color:var(--ag-prism-text-primary,#f4f4f6);font-family:var(--ag-prism-font-sans,system-ui,sans-serif);}',
    '.ag-prism-share-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--ag-prism-border-subtle,rgba(255,255,255,0.07));}',
    '.ag-prism-share-title{font-size:14px;font-weight:600;line-height:1.3;}',
    '.ag-prism-share-sub{font-size:12px;color:var(--ag-prism-text-muted,#8b8e9b);margin-top:2px;}',
    '.ag-prism-share-body{display:grid;grid-template-columns:240px 1fr;gap:14px;padding:14px 18px;min-height:0;flex:1;overflow:hidden;}',
    '.ag-prism-share-side{display:flex;flex-direction:column;gap:10px;overflow-y:auto;padding-right:4px;}',
    '.ag-prism-share-preview{overflow:auto;border-radius:12px;background:var(--ag-prism-bg-surface,#111115);padding:12px;display:flex;justify-content:center;align-items:flex-start;}',
    '.ag-prism-share-preview canvas{max-width:100%;height:auto;border-radius:10px;display:block;}',
    '.ag-prism-share-seg{display:inline-flex;gap:4px;padding:3px;border-radius:10px;background:var(--ag-prism-bg-pill,rgba(255,255,255,0.06));}',
    '.ag-prism-share-btn{appearance:none;border:0;border-radius:8px;padding:6px 10px;font-size:12px;line-height:1.2;cursor:pointer;background:transparent;color:var(--ag-prism-text-secondary,#b8bbc6);transition:background 140ms ease,color 140ms ease;}',
    '.ag-prism-share-btn:hover{background:var(--ag-prism-bg-hover,rgba(255,255,255,0.08));color:var(--ag-prism-text-primary,#fff);}',
    '.ag-prism-share-btn[data-active="1"]{background:var(--ag-prism-bg-active,rgba(255,255,255,0.14));color:var(--ag-prism-text-primary,#fff);font-weight:600;}',
    '.ag-prism-share-btn-primary{background:var(--ag-prism-accent-soft,rgba(255,255,255,0.14));color:var(--ag-prism-text-primary,#fff);font-weight:600;padding:7px 14px;}',
    '.ag-prism-share-turn-row{display:flex;align-items:flex-start;gap:8px;padding:7px 9px;border-radius:9px;cursor:pointer;font-size:12px;color:var(--ag-prism-text-secondary,#c7cad4);}',
    '.ag-prism-share-turn-row:hover{background:var(--ag-prism-bg-hover,rgba(255,255,255,0.06));}',
    '.ag-prism-share-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 18px;border-top:1px solid var(--ag-prism-border-subtle,rgba(255,255,255,0.07));}',
    '.ag-prism-share-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}',
    '.ag-prism-diff-modal-list{overflow:auto;padding:12px 18px;font-family:var(--ag-prism-font-mono,ui-monospace,monospace);font-size:12px;line-height:1.55;}',
    '.ag-prism-diff-modal-row{display:grid;grid-template-columns:40px 18px 1fr;gap:8px;padding:1px 8px;border-radius:4px;white-space:pre-wrap;word-break:break-word;}',
    '.ag-prism-diff-modal-row[data-type="add"]{background:color-mix(in srgb,var(--ag-prism-status-success,#34d399) 10%,transparent);}',
    '.ag-prism-diff-modal-row[data-type="del"]{background:color-mix(in srgb,var(--ag-prism-status-error,#f87171) 10%,transparent);}',
    '@media (max-width:720px){.ag-prism-share-body{grid-template-columns:1fr;}}',
  ].join('');

  const t = (lang, key, vars) => G.__agPrismContextMenuI18n?.t?.(lang, key, vars) || key;

  function markOwned(el) {
    if (el?.setAttribute) for (const [k, v] of NO_TR_ATTRS) el.setAttribute(k, v);
    return el;
  }

  function mk(doc, tag, cls, text, ...kids) {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    for (const k of kids) if (k) el.appendChild(k);
    return el;
  }

  function ensureShareStyles(doc) {
    if (!doc?.createElement) return;
    let st = doc.getElementById?.(STYLE_ID);
    if (!st) {
      st = markOwned(doc.createElement('style'));
      st.id = STYLE_ID;
      st.textContent = SHARE_CSS;
      (doc.head || doc.documentElement || doc.body)?.appendChild?.(st);
    } else if (st.textContent !== SHARE_CSS) st.textContent = SHARE_CSS;
  }

  function ensurePortal(doc) {
    if (!doc?.body) return null;
    let p = doc.getElementById?.(PORTAL_ID);
    if (!p && doc.createElement) {
      p = markOwned(doc.createElement('div'));
      p.id = PORTAL_ID;
      if (p.style) p.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9990;contain:layout style';
      doc.body.appendChild(p);
    }
    return p || doc.body;
  }

  function cleanExportText(raw) {
    return String(raw ?? '').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function exportTurnsToMarkdown(turns, opts = {}) {
    const list = Array.isArray(turns) ? turns : [];
    const lang = opts.lang || 'en';
    const parts = [];
    for (const turn of list) {
      if (!turn || typeof turn !== 'object') continue;
      const role = turn.role === 'user' ? t(lang, 'userRole') : t(lang, 'assistantRole');
      const chunks = [turn.title ? `## ${role} - ${cleanExportText(turn.title)}` : `## ${role}`];
      const body = cleanExportText(turn.markdown || turn.text || '');
      if (body) chunks.push(body);
      for (const blk of Array.isArray(turn.codeBlocks) ? turn.codeBlocks : []) {
        const code = cleanExportText(blk?.code || '');
        if (!code || (body && body.includes(code))) continue;
        chunks.push('```' + String(blk?.lang || '').replace(/[^a-zA-Z0-9_+-]/g, '') + '\n' + code + '\n```');
      }
      for (const img of Array.isArray(turn.images) ? turn.images : []) {
        const nm = String(img?.name || img?.alt || 'image').replace(/[[\]()\r\n]/g, '').slice(0, 80);
        chunks.push(`![${nm}](image:${nm})`);
      }
      parts.push(chunks.join('\n\n'));
    }
    return parts.join('\n\n---\n\n');
  }

  function tokenizeCodeLine(line) {
    const s = String(line ?? ''), tokens = [];
    const push = (kind, text) => {
      if (!text) return;
      const last = tokens[tokens.length - 1];
      if (last && last.kind === kind) last.text += text; else tokens.push({ kind, text });
    };
    for (let i = 0; i < s.length;) {
      const ch = s[i];
      if ((ch === '/' && s[i + 1] === '/') || (ch === '#' && (i === 0 || s[i - 1] === ' '))) { push('cmt', s.slice(i)); break; }
      if (ch === '"' || ch === "'" || ch === '`') {
        let end = i + 1;
        while (end < s.length) {
          if (s[end] === '\\' && end + 1 < s.length) { end += 2; continue; }
          if (s[end++] === ch) break;
        }
        push('str', s.slice(i, end));
        i = end;
      } else if (ch >= '0' && ch <= '9' && (i === 0 || !/[A-Za-z0-9_$]/.test(s[i - 1]))) {
        let end = i + 1;
        while (end < s.length && /[0-9a-fA-Fx._]/.test(s[end])) end += 1;
        push('num', s.slice(i, end));
        i = end;
      } else if (/[A-Za-z_$]/.test(ch)) {
        let end = i + 1;
        while (end < s.length && /[A-Za-z0-9_$]/.test(s[end])) end += 1;
        const word = s.slice(i, end);
        push(KEYWORDS.has(word) ? 'kw' : 'plain', word);
        i = end;
      } else { push('plain', ch); i += 1; }
    }
    return tokens;
  }

  function parseTurnBlocks(turn) {
    const raw = cleanExportText(turn?.markdown || turn?.text || '');
    const blocks = [];
    if (!raw) return blocks;
    let textBuf = [], inCode = false, codeLang = '', codeBuf = [];
    const flushText = () => {
      const j = textBuf.join('\n').trim();
      if (j) blocks.push({ kind: 'text', lines: j.split('\n') });
      textBuf = [];
    };
    for (const ln of raw.split('\n')) {
      if (!inCode && ln.startsWith('```')) { flushText(); inCode = true; codeLang = ln.slice(3).trim(); codeBuf = []; }
      else if (inCode && ln.startsWith('```')) { blocks.push({ kind: 'code', lang: codeLang, lines: codeBuf }); inCode = false; codeLang = ''; codeBuf = []; }
      else if (inCode) codeBuf.push(ln);
      else textBuf.push(ln);
    }
    if (inCode && codeBuf.length > 0) blocks.push({ kind: 'code', lang: codeLang, lines: codeBuf });
    else flushText();
    return blocks;
  }

  function wrapLine(ctx, text, maxWidth) {
    const s = String(text ?? '');
    if (!s) return [''];
    if (!ctx || typeof ctx.measureText !== 'function') {
      const approx = Math.max(20, Math.floor(maxWidth / 8)), out = [];
      for (let i = 0; i < s.length; i += approx) out.push(s.slice(i, i + approx));
      return out;
    }
    const out = [];
    let cur = '';
    for (const ch of s) {
      if (cur && ctx.measureText(cur + ch).width > maxWidth) { out.push(cur); cur = ch; }
      else cur += ch;
    }
    if (cur) out.push(cur);
    return out;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function renderShareCardCanvas(turns, opts = {}) {
    const doc = opts.doc || G.document;
    const themeName = opts.theme === 'porcelain' ? 'porcelain' : 'obsidian';
    const pal = SHARE_THEMES[themeName];
    const lang = opts.lang || 'en';
    const list = Array.isArray(turns) ? turns : [];
    const padOuter = 28, padCard = 28, contentW = LOGICAL_WIDTH - (padOuter + padCard) * 2;
    const probeCtx = doc?.createElement?.('canvas')?.getContext?.('2d') || null;
    const layout = [];
    let y = padOuter + padCard, truncated = false;

    for (let ti = 0; ti < list.length && !truncated; ti += 1) {
      const turn = list[ti];
      if (!turn) continue;
      if (ti > 0) { layout.push({ kind: 'divider', y: y + 6 }); y += 22; }
      const role = turn.role === 'user' ? t(lang, 'userRole') : t(lang, 'assistantRole');
      layout.push({ kind: 'role', y, role, title: turn.title || '' });
      y += 30;
      for (const blk of parseTurnBlocks(turn)) {
        if (y > MAX_LOGICAL_HEIGHT - 120) { truncated = true; break; }
        if (blk.kind === 'text') {
          if (probeCtx) probeCtx.font = '14px system-ui, -apple-system, sans-serif';
          for (const rawLine of blk.lines) {
            for (const wl of wrapLine(probeCtx, rawLine, contentW)) {
              if (y > MAX_LOGICAL_HEIGHT - 100) { truncated = true; break; }
              layout.push({ kind: 'textLine', y, text: wl });
              y += 22;
            }
            if (truncated) break;
          }
          y += 6;
        } else {
          const codeLines = [];
          if (probeCtx) probeCtx.font = '12.5px ui-monospace, Consolas, monospace';
          for (const cl of blk.lines.slice(0, 80)) for (const wl of wrapLine(probeCtx, cl, contentW - 24)) codeLines.push(wl);
          const boxH = 20 + codeLines.length * 19;
          if (y + boxH > MAX_LOGICAL_HEIGHT - 80) { truncated = true; break; }
          layout.push({ kind: 'codeBox', y, h: boxH, lines: codeLines });
          y += boxH + 12;
        }
      }
      const imgs = Array.isArray(turn.images) ? turn.images.filter((im) => im && (im.bitmap || im.canvas || im.img)) : [];
      if (!truncated && imgs.length > 0 && y + 116 <= MAX_LOGICAL_HEIGHT - 80) {
        layout.push({ kind: 'thumbs', y, imgs: imgs.slice(0, 6) });
        y += 108;
      }
    }

    const logicalH = Math.min(MAX_LOGICAL_HEIGHT, Math.max(180, y + 22 + padOuter));
    const canvas = doc.createElement('canvas');
    canvas.width = LOGICAL_WIDTH * DPR;
    canvas.height = logicalH * DPR;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { canvas, logicalWidth: LOGICAL_WIDTH, logicalHeight: logicalH, truncated };

    ctx.scale(DPR, DPR);
    ctx.fillStyle = pal.outerBg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, logicalH);
    drawRoundedRect(ctx, padOuter, padOuter, LOGICAL_WIDTH - padOuter * 2, logicalH - padOuter * 2, 16);
    ctx.fillStyle = pal.cardBg; ctx.fill();
    ctx.strokeStyle = pal.cardBorder; ctx.lineWidth = 1; ctx.stroke();

    const baseX = padOuter + padCard;
    for (const item of layout) {
      if (item.kind === 'divider') {
        ctx.fillStyle = pal.divider;
        ctx.fillRect(baseX, item.y, contentW, 1);
      } else if (item.kind === 'role') {
        ctx.font = '600 12px system-ui, -apple-system, sans-serif';
        const label = item.title ? `${item.role} - ${item.title}` : item.role;
        const w = Math.min(contentW, (ctx.measureText ? ctx.measureText(label).width : label.length * 8) + 18);
        drawRoundedRect(ctx, baseX, item.y, w, 22, 6);
        ctx.fillStyle = pal.userPillBg; ctx.fill();
        ctx.fillStyle = pal.headerText; ctx.fillText(label, baseX + 9, item.y + 15);
      } else if (item.kind === 'textLine') {
        ctx.font = '14px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = pal.bodyText; ctx.fillText(item.text, baseX, item.y + 15);
      } else if (item.kind === 'codeBox') {
        drawRoundedRect(ctx, baseX, item.y, contentW, item.h, 10);
        ctx.fillStyle = pal.codeBg; ctx.fill();
        ctx.strokeStyle = pal.codeBorder; ctx.stroke();
        ctx.font = '12.5px ui-monospace, Consolas, monospace';
        for (let li = 0; li < item.lines.length; li += 1) {
          let tx = baseX + 12;
          const ty = item.y + 22 + li * 19;
          for (const tk of tokenizeCodeLine(item.lines[li])) {
            ctx.fillStyle = pal[tk.kind] || pal.bodyText;
            ctx.fillText(tk.text, tx, ty);
            tx += ctx.measureText ? ctx.measureText(tk.text).width : tk.text.length * 7.2;
          }
        }
      } else if (item.kind === 'thumbs') {
        for (let ii = 0; ii < item.imgs.length; ii += 1) {
          const src = item.imgs[ii].bitmap || item.imgs[ii].canvas || item.imgs[ii].img;
          const tx = baseX + ii * 100;
          ctx.save();
          drawRoundedRect(ctx, tx, item.y, 92, 92, 10);
          ctx.clip();
          try { ctx.drawImage(src, tx, item.y, 92, 92); } catch {}
          ctx.restore();
        }
      }
    }

    if (truncated) { ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = pal.mutedText; ctx.fillText('...', baseX, logicalH - padOuter - 28); }
    return { canvas, logicalWidth: LOGICAL_WIDTH, logicalHeight: logicalH, truncated, theme: themeName };
  }

  function computeClipboardLineDiff(blockText, clipText) {
    const split = (s) => { const a = String(s ?? '').replace(/\r\n?/g, '\n').split('\n'); if (a.length === 1 && a[0] === '') a.pop(); return a; };
    const a = split(blockText), b = split(clipText), rows = [];
    let added = 0, removed = 0, i = 0, j = 0;
    const push = (type, line, text) => rows.push({ type, line, text });
    const match = () => { push('ctx', j + 1, a[i]); i++; j++; };
    const remove = () => { push('del', i + 1, a[i]); i++; removed++; };
    const insert = () => { push('add', j + 1, b[j]); j++; added++; };

    // Only the unmatched middle needs an LCS matrix. Keep original indices for both sides.
    while (i < a.length && j < b.length && a[i] === b[j]) match();
    const start = i;
    let endA = a.length, endB = b.length;
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
    const m = endA - start, n = endB - start;
    if (m * n <= 120000 && m > 0 && n > 0) {
      const cols = n + 1, dp = new Int32Array((m + 1) * cols);
      for (let x = m - 1; x >= 0; x--) {
        const r = x * cols, nr = r + cols;
        for (let y = n - 1; y >= 0; y--) {
          dp[r + y] = a[start + x] === b[start + y] ? dp[nr + y + 1] + 1 : Math.max(dp[nr + y], dp[r + y + 1]);
        }
      }
      while (i < endA && j < endB) {
        const cell = (i - start) * cols + (j - start);
        if (a[i] === b[j]) match();
        else if (dp[cell + cols] >= dp[cell + 1]) remove();
        else insert();
      }
    } else {
      // Linear fallback: preserve aligned matches even for widely separated edits.
      while (i < endA && j < endB) {
        if (a[i] === b[j]) match();
        else { remove(); insert(); }
      }
    }
    while (i < endA) remove();
    while (j < endB) insert();
    while (i < a.length) match();
    return { rows, stats: { added, removed }, identical: added === 0 && removed === 0 };
  }

  function clipboardPreviewRows({ rows, identical }) {
    const limit = 600;
    if (rows.length <= limit || identical) return rows.slice(0, limit);
    const preview = [], gap = { type: 'ctx', line: '…', text: '…' };
    let next = 0;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].type === 'ctx') continue;
      // Collapse long unchanged runs, keeping three lines around each change.
      if (next < i - 3) { preview.push(gap); next = i - 3; }
      while (next < rows.length && next <= i + 3) {
        if (preview.length >= limit - 1) return [...preview.slice(0, limit - 1), gap];
        preview.push(rows[next++]);
      }
    }
    if (next < rows.length) preview.push(gap);
    return preview;
  }

  function triggerDownload(doc, href, filename, revokeApi, revokeMs = 1500, parent = doc.body, hidden = false) {
    const a = markOwned(doc.createElement('a'));
    a.href = href;
    a.download = filename;
    if (hidden && a.style) a.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    parent?.appendChild?.(a);
    try { a.click?.(); } finally {
      try { a.remove?.(); } catch {}
      if (revokeApi) setTimeout(() => { try { revokeApi.revokeObjectURL(href); } catch {} }, revokeMs);
    }
  }

  async function saveCodeBlockToFile(codeText, opts = {}) {
    const text = String(codeText ?? '');
    const extMap = { javascript: 'js', typescript: 'ts', python: 'py', rust: 'rs', bash: 'sh', shell: 'sh', json: 'json', yaml: 'yml', css: 'css', html: 'html', markdown: 'md' };
    const ext = extMap[String(opts.lang || '').toLowerCase()] || String(opts.ext || 'txt').replace(/[^a-z0-9]/gi, '') || 'txt';
    const filename = String(opts.filename || `snippet.${ext}`).replace(/[\\/:*?"<>|]/g, '_');
    const win = opts.win || G.window, doc = opts.doc || G.document;
    if (typeof win?.showSaveFilePicker === 'function') {
      try {
        const handle = await win.showSaveFilePicker({ suggestedName: filename });
        const writable = await handle.createWritable();
        await writable.write(text); await writable.close();
        return { ok: true, method: 'picker', filename };
      } catch (err) { if (err?.name === 'AbortError') return { ok: false, cancelled: true }; }
    }
    if (!doc?.createElement || typeof Blob === 'undefined' || typeof URL?.createObjectURL !== 'function') return { ok: false, error: 'download_unavailable' };
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    triggerDownload(doc, url, filename, URL);
    return { ok: true, method: 'download', filename };
  }

  async function copyShareCardToClipboard(canvas, opts = {}) {
    const win = opts.win || G.window, nav = opts.nav || win?.navigator || G.navigator;
    if (!canvas || typeof nav?.clipboard?.write !== 'function' || typeof win?.ClipboardItem !== 'function') return { ok: false, error: 'clipboard_unavailable' };
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return { ok: false, error: 'encode_failed' };
    await nav.clipboard.write([new win.ClipboardItem({ 'image/png': blob })]);
    return { ok: true };
  }

  function saveShareCardPng(canvas, doc, filename = 'obsidian-prism-share.png') {
    if (!canvas || !doc?.createElement) return { ok: false, error: 'download_unavailable' };
    if (typeof canvas.toBlob === 'function' && typeof URL?.createObjectURL === 'function') {
      canvas.toBlob((blob) => {
        if (!blob) return;
        triggerDownload(doc, URL.createObjectURL(blob), filename, URL);
      }, 'image/png');
      return { ok: true };
    }
    triggerDownload(doc, canvas.toDataURL('image/png'), filename);
    return { ok: true };
  }

  async function surfaceToPng(doc, srcObj, w, h) {
    const cv = doc.createElement('canvas');
    cv.width = Math.max(1, w || 1); cv.height = Math.max(1, h || 1);
    const ctx = cv.getContext?.('2d');
    if (!ctx || typeof cv.toBlob !== 'function') return null;
    ctx.drawImage(srcObj, 0, 0);
    return new Promise((res) => cv.toBlob((b) => res(b || null), 'image/png'));
  }

  async function resolvePngBlob(imgEl, src, doc, win) {
    if (imgEl && doc?.createElement && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
      try { const png = await surfaceToPng(doc, imgEl, imgEl.naturalWidth, imgEl.naturalHeight); if (png) return png; } catch {}
    }
    const fetchFn = win?.fetch || (typeof fetch === 'function' ? fetch : null);
    if (!fetchFn || !src) return null;
    try {
      const resp = await fetchFn(src, { credentials: 'same-origin' });
      const rawBlob = resp?.ok ? await resp.blob() : null;
      if (!rawBlob) return null;
      if (rawBlob.type === 'image/png') return rawBlob;
      const createBmp = win?.createImageBitmap || (typeof createImageBitmap === 'function' ? createImageBitmap : null);
      if (createBmp && doc?.createElement) {
        const bmp = await createBmp(rawBlob);
        try { const png = await surfaceToPng(doc, bmp, bmp.width, bmp.height); if (png) return png; } finally { try { bmp.close?.(); } catch {} }
      }
      return rawBlob;
    } catch { return null; }
  }

  async function copyImageToClipboard(imgEl, src, { doc = G.document, win = G.window, lang = 'en', onToast = null } = {}) {
    const clip = win?.navigator?.clipboard, ItemCtor = win?.ClipboardItem || (typeof ClipboardItem !== 'undefined' ? ClipboardItem : null);
    const failRes = (reason) => { onToast?.(t(lang, 'copyFailedToast'), 'warn'); return { ok: false, reason }; };
    if (!clip || typeof clip.write !== 'function' || !ItemCtor) return failRes('clipboard_unavailable');
    const blob = await resolvePngBlob(imgEl, src, doc, win);
    if (!blob) return failRes('decode_failed');
    try {
      const mime = blob.type || 'image/png';
      await clip.write([new ItemCtor({ [mime]: blob })]);
      onToast?.(t(lang, 'copiedImageBitmapToast'), 'ok');
      return { ok: true, size: blob.size || 0, type: mime };
    } catch { return failRes('write_failed'); }
  }

  async function saveImageToFile(imgEl, src, alt, { doc = G.document, win = G.window, lang = 'en', onToast = null } = {}) {
    if (!doc?.createElement) return { ok: false };
    const cleanBase = String(alt || src?.split(/[?#]/)[0]?.split(/[\\/]/).pop() || 'image.png').replace(/[\\/:*?"<>|]+/g, '_').replace(/\.+$/, '') || 'image';
    const filename = /\.(?:png|jpe?g|webp|gif|svg)$/i.test(cleanBase) ? cleanBase : `${cleanBase}.png`;
    const blob = await resolvePngBlob(imgEl, src, doc, win);
    const U = win?.URL || (typeof URL !== 'undefined' ? URL : null);
    const href = blob && U?.createObjectURL ? U.createObjectURL(blob) : src;
    if (!href) { onToast?.(t(lang, 'copyFailedToast'), 'warn'); return { ok: false }; }
    triggerDownload(doc, href, filename, blob && U?.revokeObjectURL && href !== src ? U : null, 4000, doc.body || doc.documentElement, true);
    onToast?.(t(lang, 'savedFileToast'), 'ok');
    return { ok: true, filename };
  }

  function openImageLightboxFallback({ src, alt, doc = G.document, lang = 'en', portal = null } = {}) {
    const host = portal || ensurePortal(doc);
    if (!host || !src) return null;
    ensureShareStyles(doc);
    const { bd, dlg, destroy: rm } = makeModalShell(doc, alt || 'Image', '', t(lang, 'close'));
    dlg.style.width = 'auto';
    bd.setAttribute('role', 'dialog'); bd.setAttribute('aria-modal', 'true');
    const img = mk(doc, 'img', '');
    img.src = src; img.alt = alt || 'image';
    img.style.cssText = 'max-width:88vw;max-height:78vh;object-fit:contain;border-radius:12px;display:block;';
    dlg.appendChild(mk(doc, 'div', 'ag-prism-share-preview', null, img));
    const onKey = (ev) => { if (ev?.key === 'Escape') { ev.preventDefault?.(); destroy(); } };
    const destroy = () => { rm(); try { doc.removeEventListener?.('keydown', onKey, true); } catch {} };
    doc.addEventListener?.('keydown', onKey, true);
    host.appendChild(bd);
    return { destroy };
  }

  function mkBtn(doc, cls, label, onClick) {
    const b = mk(doc, 'button', cls, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function makeModalShell(doc, titleText, subText, closeText) {
    const bd = markOwned(mk(doc, 'div', 'ag-prism-share-backdrop'));
    const dlg = markOwned(mk(doc, 'div', 'ag-prism-share-dialog'));
    dlg.setAttribute('data-ag-cs-prism-box', '1');
    dlg.setAttribute('data-ag-cs-prism-reflect', 'bottom');
    const destroy = () => bd.remove?.();
    const closeBtn = mkBtn(doc, 'ag-prism-share-btn', closeText, destroy);
    bd.addEventListener('click', (e) => { if (e.target === bd) destroy(); });
    const head = mk(doc, 'div', 'ag-prism-share-head', null,
      mk(doc, 'div', '', null, mk(doc, 'div', 'ag-prism-share-title', titleText), subText ? mk(doc, 'div', 'ag-prism-share-sub', subText) : null),
      closeBtn
    );
    dlg.appendChild(head);
    bd.appendChild(dlg);
    return { bd, dlg, destroy };
  }

  function openClipboardDiffModal({ doc = G.document, lang = 'en', codeText = '', clipText = '' } = {}) {
    const portal = ensurePortal(doc);
    if (!portal) return null;
    ensureShareStyles(doc);
    const res = computeClipboardLineDiff(codeText, clipText);
    const sub = res.identical ? t(lang, 'diffNoChanges') : t(lang, 'diffStatsLabel', { a: res.stats.added, r: res.stats.removed });
    const { bd, dlg, destroy } = makeModalShell(doc, t(lang, 'diffModalTitle'), sub, t(lang, 'close'));
    const list = mk(doc, 'div', 'ag-prism-diff-modal-list');
    for (const r of clipboardPreviewRows(res)) {
      const row = mk(doc, 'div', 'ag-prism-diff-modal-row', null,
        mk(doc, 'span', '', String(r.line)),
        mk(doc, 'span', '', r.type === 'add' ? '+' : r.type === 'del' ? '-' : ' '),
        mk(doc, 'span', '', r.text)
      );
      row.setAttribute('data-type', r.type);
      list.appendChild(row);
    }
    dlg.appendChild(list);
    portal.appendChild(bd);
    return { destroy };
  }

  function openShareCardModal({ doc = G.document, win = G.window, lang = 'en', theme = 'obsidian', turns = [], initialSelectedIndices = null, onToast = null } = {}) {
    const portal = ensurePortal(doc);
    if (!portal) return null;
    ensureShareStyles(doc);
    const list = Array.isArray(turns) ? turns : [];
    const selected = new Set(Array.isArray(initialSelectedIndices) && initialSelectedIndices.length > 0 ? initialSelectedIndices : list.map((_, i) => i));
    let curTheme = theme === 'porcelain' ? 'porcelain' : 'obsidian';
    let lastCanvas = null;

    const { bd, dlg, destroy } = makeModalShell(doc, t(lang, 'shareTitle'), '', t(lang, 'close'));
    const btnCls = 'ag-prism-share-btn';
    const button = (cls, label, onClick) => mkBtn(doc, cls, label, onClick);
    const btnObs = button(btnCls, t(lang, 'themeObsidian'), () => { curTheme = 'obsidian'; rerender(); });
    const btnPor = button(btnCls, t(lang, 'themePorcelain'), () => { curTheme = 'porcelain'; rerender(); });
    const side = mk(doc, 'div', 'ag-prism-share-side', null,
      mk(doc, 'div', 'ag-prism-share-seg', null, btnObs, btnPor)
    );

    const turnCbs = list.map((turn, i) => {
      const cb = doc.createElement('input'); cb.type = 'checkbox'; cb.checked = selected.has(i);
      const roleTxt = turn?.role === 'user' ? t(lang, 'userRole') : t(lang, 'assistantRole');
      const snp = cleanExportText(turn?.text || turn?.markdown || '').slice(0, 32);
      const row = mk(doc, 'label', 'ag-prism-share-turn-row', null, cb, mk(doc, 'span', '', `${t(lang, 'turnLabel', { n: i + 1 })} (${roleTxt})${snp ? ': ' + snp : ''}`));
      side.appendChild(row);
      return { i, cb };
    });

    const preview = mk(doc, 'div', 'ag-prism-share-preview');
    const rerender = () => {
      btnObs.setAttribute('data-active', curTheme === 'obsidian' ? '1' : '0');
      btnPor.setAttribute('data-active', curTheme === 'porcelain' ? '1' : '0');
      const picked = list.filter((_, i) => selected.has(i));
      while (preview.firstChild) preview.firstChild.remove();
      if (!picked.length) { lastCanvas = null; return; }
      const rendered = renderShareCardCanvas(picked, { doc, lang, theme: curTheme });
      lastCanvas = rendered.canvas;
      preview.appendChild(rendered.canvas);
    };

    for (const item of turnCbs) item.cb.addEventListener('change', () => { if (item.cb.checked) selected.add(item.i); else selected.delete(item.i); rerender(); });

    dlg.appendChild(mk(doc, 'div', 'ag-prism-share-body', null, side, preview));

    const btnAll = button(btnCls, t(lang, 'selectAllTurns'), () => { for (const it of turnCbs) { selected.add(it.i); it.cb.checked = true; } rerender(); });
    const btnNone = button(btnCls, t(lang, 'deselectAllTurns'), () => { selected.clear(); for (const it of turnCbs) it.cb.checked = false; rerender(); });
    const btnMd = button(btnCls, t(lang, 'exportMdBtn'), async () => {
      const picked = list.filter((_, i) => selected.has(i));
      if (!picked.length) { onToast?.(t(lang, 'noTurnsToast'), 'warn'); return; }
      try { await win?.navigator?.clipboard?.writeText?.(exportTurnsToMarkdown(picked, { lang })); onToast?.(t(lang, 'exportedMdToast'), 'info'); }
      catch { onToast?.(t(lang, 'copyFailedToast'), 'warn'); }
    });
    const btnSave = button(btnCls, t(lang, 'savePngBtn'), () => {
      if (!lastCanvas) { onToast?.(t(lang, 'noTurnsToast'), 'warn'); return; }
      saveShareCardPng(lastCanvas, doc);
      onToast?.(t(lang, 'savedPngToast'), 'info');
    });
    const btnCopy = button(btnCls + ' ag-prism-share-btn-primary', t(lang, 'copyImageBtn'), async () => {
      if (!lastCanvas) { onToast?.(t(lang, 'noTurnsToast'), 'warn'); return; }
      const r = await copyShareCardToClipboard(lastCanvas, { win });
      onToast?.(r.ok ? t(lang, 'copiedImageToast') : t(lang, 'copyFailedToast'), r.ok ? 'info' : 'warn');
    });

    dlg.appendChild(mk(doc, 'div', 'ag-prism-share-foot', null,
      mk(doc, 'div', 'ag-prism-share-actions', null, btnAll, btnNone),
      mk(doc, 'div', 'ag-prism-share-actions', null, btnMd, btnSave, btnCopy)
    ));
    portal.appendChild(bd);
    rerender();
    return { destroy, rerender };
  }

  const api = {
    SHARE_THEMES, LOGICAL_WIDTH, DPR, MAX_LOGICAL_HEIGHT,
    cleanExportText, exportTurnsToMarkdown, tokenizeCodeLine, renderShareCardCanvas,
    computeClipboardLineDiff, saveCodeBlockToFile, copyShareCardToClipboard, saveShareCardPng,
    copyImageToClipboard, saveImageToFile, openImageLightboxFallback,
    openClipboardDiffModal, openShareCardModal,
  };
  G.__agPrismContextMenuShareCard = api;
  G.__agPrismContextMenuShare = api;
  if (typeof window !== 'undefined' && window && window !== G) {
    window.__agPrismContextMenuShareCard = api;
    window.__agPrismContextMenuShare = api;
  }
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
