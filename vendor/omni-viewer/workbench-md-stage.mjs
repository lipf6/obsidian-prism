// Obsidian Prism — M5 Node-Side Zero-innerHTML Editorial Markdown Stage (<= 550 lines)
export function createWorkbenchMdStage({ el, tr, copyPlainText, showToast, formatBytes, onOpenExternal }) {
  const SAFE_HREF_RE = /^(?:https?:\/\/|mailto:|#|\/(?!\/)|\.\.?\/)/i;
  const SAFE_IMG_RE = /^(?:https?:\/\/|\/(?!\/)|\.\.?\/|data:image\/(?:png|jpeg|webp|gif);base64,)/i;
  const ALERT_TYPES = new Set(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']);
  const WIDTH_KEY = 'ag_prism_md_width_mode';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MD_ICONS = {
    toc: ['M4 6.5h16', 'M4 12h11.5', 'M4 17.5h8'],
    width: ['M7.5 7.5L3 12l4.5 4.5', 'M16.5 7.5L21 12l-4.5 4.5', 'M3 12h18'],
    widthIn: ['M2 12h7', 'M6.5 7.5L10.5 12l-4 4.5', 'M22 12h-7', 'M17.5 7.5L13.5 12l4 4.5'],
    copy: ['M9 9h11v11H9z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
    external: ['M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', 'M15 3h6v6', 'M10 14L21 3'],
  };

  function setBtnSvg(btn, iconName) {
    if (typeof document.createElementNS !== 'function') return;
    while (btn.firstChild) btn.removeChild(btn.firstChild);
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'wb-md-svg');
    for (const [k, v] of [['width', '18'], ['height', '18'], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) svg.setAttribute(k, v);
    for (const d of MD_ICONS[iconName] || []) { const p = document.createElementNS(SVG_NS, 'path'); p.setAttribute('d', d); svg.appendChild(p); }
    btn.appendChild(svg);
  }

  function mkIconBtn(iconName, label) {
    const btn = el('button', 'wb-btn wb-icon-btn');
    btn.type = 'button';
    if (label) { btn.title = label; btn.setAttribute('aria-label', label); }
    setBtnSvg(btn, iconName);
    return btn;
  }

  function splitFrontmatter(rawText) {
    const norm = String(rawText || '').replace(/\r\n?/g, '\n');
    if (!norm.startsWith('---\n')) return { fmEntries: [], body: norm };
    const closeIdx = norm.indexOf('\n---', 4);
    if (closeIdx < 0 || closeIdx > 4096) return { fmEntries: [], body: norm };
    const afterClose = norm.slice(closeIdx + 4);
    if (afterClose && afterClose[0] !== '\n') return { fmEntries: [], body: norm };
    const block = norm.slice(4, closeIdx);
    const entries = [];
    for (const line of block.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      if (/^(?:#{1,6}\s|>|[-*+]\s|\d+[.)]\s)/.test(trimmed)) return { fmEntries: [], body: norm };
      const kv = trimmed.match(/^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/);
      if (!kv) {
        if (!/^\s+[-A-Za-z0-9_."'\[\]{}]/.test(line)) return { fmEntries: [], body: norm };
        continue;
      }
      entries.push({ k: kv[1], v: kv[2].trim() });
    }
    if (!entries.length) return { fmEntries: [], body: norm };
    return { fmEntries: entries, body: afterClose.replace(/^\n/, '') };
  }

  function appendInlineRuns(parent, raw) {
    const text = String(raw || '');
    let i = 0;
    let buf = '';
    const flush = () => { if (buf) { parent.appendChild(document.createTextNode(buf)); buf = ''; } };
    while (i < text.length) {
      const ch = text[i];
      if (ch === '\\' && i + 1 < text.length) { buf += text[i + 1]; i += 2; continue; }
      if (ch === '`') {
        const end = text.indexOf('`', i + 1);
        if (end > i + 1) { flush(); parent.appendChild(el('code', 'wb-md-inline-code', text.slice(i + 1, end))); i = end + 1; continue; }
      }
      if ((text[i] === '*' && text[i + 1] === '*') || (text[i] === '_' && text[i + 1] === '_')) {
        const marker = text.slice(i, i + 2), end = text.indexOf(marker, i + 2);
        if (end > i + 2) { flush(); const strong = el('strong', 'wb-md-strong'); appendInlineRuns(strong, text.slice(i + 2, end)); parent.appendChild(strong); i = end + 2; continue; }
      }
      if (text[i] === '~' && text[i + 1] === '~') {
        const end = text.indexOf('~~', i + 2);
        if (end > i + 2) { flush(); const del = el('del', 'wb-md-del'); appendInlineRuns(del, text.slice(i + 2, end)); parent.appendChild(del); i = end + 2; continue; }
      }
      if ((ch === '*' || ch === '_') && text[i + 1] !== ' ') {
        const wordBound = ch === '*' || ((i === 0 || !/[A-Za-z0-9_]/.test(text[i - 1])) && text[i + 1] !== '_');
        if (wordBound) {
          const end = text.indexOf(ch, i + 1);
          const endBound = end > i + 1 && text[end - 1] !== ' ' && (ch === '*' || end + 1 >= text.length || !/[A-Za-z0-9_]/.test(text[end + 1]));
          if (endBound) {
            flush();
            const em = el('em', 'wb-md-em');
            appendInlineRuns(em, text.slice(i + 1, end));
            parent.appendChild(em);
            i = end + 1;
            continue;
          }
        }
      }
      if (ch === '!' && text[i + 1] === '[') {
        const mid = text.indexOf('](', i + 2);
        if (mid > i + 1) {
          const close = text.indexOf(')', mid + 2);
          if (close > mid + 2) {
            const alt = text.slice(i + 2, mid);
            const src = text.slice(mid + 2, close).trim();
            if (SAFE_IMG_RE.test(src)) {
              flush();
              const img = el('img', 'wb-md-img');
              img.src = src;
              img.alt = alt;
              img.loading = 'lazy';
              parent.appendChild(img);
              i = close + 1;
              continue;
            }
          }
        }
      }
      if (ch === '[') {
        const mid = text.indexOf('](', i + 1), close = mid > i ? text.indexOf(')', mid + 2) : -1;
        if (close > mid + 2) {
          const label = text.slice(i + 1, mid), href = text.slice(mid + 2, close).trim();
          if (SAFE_HREF_RE.test(href)) {
            flush();
            const a = el('a', 'wb-md-link');
            appendInlineRuns(a, label); a.href = href;
            if (/^https?:\/\//i.test(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
            parent.appendChild(a); i = close + 1; continue;
          }
        }
      }
      buf += ch; i += 1;
    }
    flush();
  }

  function parseTableCells(line) {
    let s = String(line || '').trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    const out = []; let cur = '';
    for (let i = 0; i < s.length; i += 1) {
      if (s[i] === '\\' && s[i + 1] === '|') { cur += '|'; i += 1; }
      else if (s[i] === '|') { out.push(cur.trim()); cur = ''; }
      else cur += s[i];
    }
    out.push(cur.trim());
    return out;
  }

  function parseTableAlignments(sepLine) {
    if (!sepLine || !sepLine.includes('-')) return null;
    const cells = parseTableCells(sepLine);
    if (!cells.length) return null;
    const aligns = [];
    for (const c of cells) {
      if (!/^:?-{2,}:?$/.test(c)) return null;
      aligns.push(c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : 'left');
    }
    return aligns;
  }

  function buildCodeBlock(lang, codeText) {
    const wrap = el('div', 'wb-md-code-wrap'), head = el('div', 'wb-md-code-head'), actions = el('div', 'wb-md-code-actions');
    head.appendChild(el('span', 'wb-md-code-lang', lang || 'code'));
    const pre = el('pre', 'wb-md-code-pre');
    pre.setAttribute('data-wrap', '0');
    pre.appendChild(el('code', 'wb-md-code', codeText));
    let wrapOn = false;
    const btnWrap = el('button', 'wb-btn wb-md-mini-btn', tr('wrapLines'));
    btnWrap.type = 'button'; btnWrap.setAttribute('data-active', '0');
    btnWrap.onclick = () => { wrapOn = !wrapOn; pre.setAttribute('data-wrap', wrapOn ? '1' : '0'); btnWrap.setAttribute('data-active', wrapOn ? '1' : '0'); };
    const btnCopy = el('button', 'wb-btn wb-md-mini-btn', tr('copyText'));
    btnCopy.type = 'button'; btnCopy.onclick = () => void copyPlainText(codeText);
    actions.append(btnWrap, btnCopy); head.appendChild(actions); wrap.append(head, pre);
    return wrap;
  }

  function renderSourceLines(sourcePane, srcText) {
    sourcePane.replaceChildren();
    const lines = srcText.split('\n');
    let inFence = false;
    for (let idx = 0; idx < lines.length; idx += 1) {
      const ln = lines[idx];
      const trm = ln.trim();
      let cls = '';
      if (/^(```|~~~)/.test(trm)) {
        cls = 'wb-md-src-fence';
        inFence = !inFence;
      } else if (inFence) {
        cls = 'wb-md-src-fence';
      } else if (/^#{1,6}\s/.test(trm)) {
        cls = 'wb-md-src-h';
      } else if (trm.startsWith('>')) {
        cls = 'wb-md-src-q';
      } else if (/^([-*+]|\d+[.)])\s/.test(trm)) {
        cls = 'wb-md-src-li';
      }
      const lineText = idx < lines.length - 1 ? `${ln}\n` : ln;
      if (cls) sourcePane.appendChild(el('span', cls, lineText));
      else sourcePane.appendChild(document.createTextNode(lineText));
    }
  }

  function renderMarkdownBlocks(container, body, tocEntries) {
    const lines = String(body || '').split('\n');
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) {
        i += 1;
        continue;
      }

      const fenceMatch = trimmed.match(/^(```+|~~~+)\s*([A-Za-z0-9_+-]*)/);
      if (fenceMatch) {
        const fence = fenceMatch[1];
        const lang = fenceMatch[2] || '';
        const codeLines = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith(fence)) {
          codeLines.push(lines[i]);
          i += 1;
        }
        if (i < lines.length) i += 1;
        container.appendChild(buildCodeBlock(lang, codeLines.join('\n')));
        continue;
      }

      const hMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
      if (hMatch) {
        const level = hMatch[1].length, rawHead = hMatch[2].replace(/\s+#+\s*$/, '').trim();
        const hEl = el(`h${level}`, `wb-md-h wb-md-h${level}`);
        hEl.id = `wb-md-h-${tocEntries.length + 1}`;
        appendInlineRuns(hEl, rawHead);
        container.appendChild(hEl);
        if (level <= 4) tocEntries.push({ level, id: hEl.id, text: hEl.textContent || rawHead, target: hEl });
        i += 1; continue;
      }
      if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) { container.appendChild(el('hr', 'wb-md-hr')); i += 1; continue; }
      if (trimmed.startsWith('>')) {
        const quoteLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) { quoteLines.push(lines[i].trim().replace(/^>\s?/, '')); i += 1; }
        const am = quoteLines[0] && quoteLines[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
        if (am && ALERT_TYPES.has(am[1].toUpperCase())) {
          const kind = am[1].toUpperCase(), box = el('aside', 'wb-md-alert');
          box.setAttribute('data-alert', kind.toLowerCase());
          box.appendChild(el('div', 'wb-md-alert-title', kind));
          const bodyLines = [...(am[2] ? [am[2]] : []), ...quoteLines.slice(1)], alertBody = el('div', 'wb-md-alert-body');
          renderMarkdownBlocks(alertBody, bodyLines.join('\n'), []);
          box.appendChild(alertBody); container.appendChild(box);
        } else {
          const bq = el('blockquote', 'wb-md-quote');
          renderMarkdownBlocks(bq, quoteLines.join('\n'), []);
          container.appendChild(bq);
        }
        continue;
      }
      if (trimmed.includes('|') && i + 1 < lines.length) {
        const aligns = parseTableAlignments(lines[i + 1].trim());
        if (aligns) {
          const headers = parseTableCells(trimmed), scroll = el('div', 'wb-md-table-scroll'), tbl = el('table', 'wb-md-table'), thead = el('thead'), thr = el('tr');
          headers.forEach((hTxt, ci) => { const th = el('th'); if (aligns[ci]) th.style.textAlign = aligns[ci]; appendInlineRuns(th, hTxt); thr.appendChild(th); });
          thead.appendChild(thr); tbl.appendChild(thead);
          const tbody = el('tbody');
          for (i += 2; i < lines.length && lines[i].trim().includes('|') && lines[i].trim(); i += 1) {
            const rowCells = parseTableCells(lines[i].trim()), trEl = el('tr');
            for (let ci = 0; ci < headers.length; ci += 1) { const td = el('td'); if (aligns[ci]) td.style.textAlign = aligns[ci]; appendInlineRuns(td, rowCells[ci] || ''); trEl.appendChild(td); }
            tbody.appendChild(trEl);
          }
          tbl.appendChild(tbody); scroll.appendChild(tbl); container.appendChild(scroll);
          continue;
        }
      }

      const ulMatch = line.match(/^(\s*)[-*+]\s+(.*)$/);
      const olMatch = line.match(/^(\s*)\d+[.)]\s+(.*)$/);
      if (ulMatch || olMatch) {
        const parseList = (baseIndent, ordered) => {
          const listEl = el(ordered ? 'ol' : 'ul', 'wb-md-list');
          let lastLi = null;
          while (i < lines.length) {
            const cur = lines[i];
            const mu = cur.match(/^(\s*)[-*+]\s+(.*)$/);
            const mo = cur.match(/^(\s*)\d+[.)]\s+(.*)$/);
            const m = mu || mo;
            if (!m) break;
            const indent = m[1].replace(/\t/g, '  ').length;
            if (indent < baseIndent) break;
            if (indent > baseIndent && lastLi) {
              lastLi.appendChild(parseList(indent, Boolean(mo && !mu)));
              continue;
            }
            if (Boolean(mo && !mu) !== ordered && indent === baseIndent) break;
            const li = el('li', 'wb-md-li');
            const taskM = !ordered && m[2].match(/^\[([ xX])\]\s+(.*)$/);
            if (taskM) {
              li.className = 'wb-md-li wb-md-task';
              const checked = taskM[1].toLowerCase() === 'x';
              const pill = el('span', 'wb-md-checkbox', checked ? '✓' : '');
              pill.setAttribute('data-checked', checked ? '1' : '0');
              li.appendChild(pill);
              const span = el('span');
              appendInlineRuns(span, taskM[2]);
              li.appendChild(span);
            } else {
              appendInlineRuns(li, m[2]);
            }
            listEl.appendChild(li);
            lastLi = li;
            i += 1;
          }
          return listEl;
        };
        const baseIndent = (ulMatch || olMatch)[1].replace(/\t/g, '  ').length;
        container.appendChild(parseList(baseIndent, Boolean(olMatch && !ulMatch)));
        continue;
      }

      const paraLines = [];
      while (i < lines.length) {
        const cur = lines[i];
        const ct = cur.trim();
        if (!ct) break;
        if (
          /^(```+|~~~+|#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+|(?:-{3,}|\*{3,}|_{3,})$)/.test(ct) ||
          (ct.includes('|') && i + 1 < lines.length && parseTableAlignments(lines[i + 1].trim()))
        ) {
          break;
        }
        paraLines.push(ct);
        i += 1;
      }
      if (paraLines.length) {
        const p = el('p', 'wb-md-p');
        appendInlineRuns(p, paraLines.join(' '));
        container.appendChild(p);
      } else {
        i += 1;
      }
    }
  }

  function mountMarkdownStage({ rawText, state, toolsEl, stageEl, setMetaPills, loadMoreFn }) {
    toolsEl.replaceChildren();
    stageEl.replaceChildren();

    let mode = 'read';
    let widthMode = 'centered';
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(WIDTH_KEY) : '';
      if (saved === 'full' || saved === 'centered') widthMode = saved;
    } catch {}
    const srcText = String(rawText || '');
    const { fmEntries, body } = splitFrontmatter(srcText);

    const seg = el('div', 'wb-seg');
    const btnRead = el('button', 'wb-seg-btn', tr('viewPreview'));
    const btnSource = el('button', 'wb-seg-btn', tr('viewSource'));
    btnRead.type = btnSource.type = 'button';
    btnRead.setAttribute('data-active', '1');
    btnSource.setAttribute('data-active', '0');

    const shell = el('div', 'wb-md-shell');
    const scroll = el('div', 'wb-md-scroll');
    const canvas = el('div', 'wb-md-canvas');
    canvas.setAttribute('data-width', widthMode);

    const sourceWrap = el('div', 'wb-md-src-wrap');
    sourceWrap.hidden = true;
    const gutter = el('div', 'wb-md-src-gutter');
    const totalLines = srcText ? srcText.split(/\r\n|\r|\n/).length : 1;
    gutter.textContent = Array.from({ length: totalLines }, (_, idx) => String(idx + 1)).join('\n');
    const sourcePane = el('pre', 'wb-source-pane');
    sourcePane.style.borderLeft = '0';
    sourcePane.setAttribute('data-wrap', '0');
    sourcePane.hidden = true;
    renderSourceLines(sourcePane, srcText);
    sourceWrap.append(gutter, sourcePane);

    if (fmEntries.length > 0) {
      const fmBox = el('div', 'wb-md-fm');
      fmBox.setAttribute('data-open', '0');
      const fmBtn = el('button', 'wb-md-fm-summary', `${tr('mdFrontmatter')} (${fmEntries.length})`);
      fmBtn.type = 'button'; fmBtn.setAttribute('aria-expanded', 'false');
      const fmWrap = el('div', 'wb-md-fm-wrap'), fmInner = el('div', 'wb-md-fm-inner'), grid = el('div', 'wb-md-fm-grid');
      for (const entry of fmEntries) {
        const row = el('div', 'wb-md-fm-row');
        row.append(el('span', 'wb-md-fm-k', entry.k), el('span', 'wb-md-fm-v', entry.v));
        grid.appendChild(row);
      }
      fmBtn.onclick = () => { const op = fmBox.getAttribute('data-open') !== '1'; fmBox.setAttribute('data-open', op ? '1' : '0'); fmBtn.setAttribute('aria-expanded', op ? 'true' : 'false'); };
      fmInner.appendChild(grid); fmWrap.appendChild(fmInner); fmBox.append(fmBtn, fmWrap);
      canvas.appendChild(fmBox);
    }

    const article = el('article', 'wb-md-article');
    const tocEntries = [];
    renderMarkdownBlocks(article, body, tocEntries);
    if (!article.children.length && !fmEntries.length) article.appendChild(el('div', 'wb-empty', tr('emptyData')));
    canvas.appendChild(article);
    scroll.appendChild(canvas);
    shell.appendChild(scroll);

    let tocPop = null, btnToc = null, minimapEl = null, tocOpen = false, activeIdx = 0;
    const popBtns = [], mmTicks = [], mmPopBtns = [];
    const setTocOpen = (open) => {
      tocOpen = Boolean(open && tocEntries.length >= 2 && mode === 'read');
      if (tocPop) { tocPop.hidden = !tocOpen; tocPop.setAttribute('data-open', tocOpen ? '1' : '0'); }
      if (btnToc) btnToc.setAttribute('data-active', tocOpen ? '1' : '0');
    };
    const setActiveChapter = (idx) => {
      activeIdx = Math.max(0, Math.min(idx, Math.max(0, tocEntries.length - 1)));
      [popBtns, mmTicks, mmPopBtns].forEach((arr) => arr.forEach((n, i) => n.setAttribute('data-active', i === activeIdx ? '1' : '0')));
      if (btnToc && tocEntries[activeIdx]) { btnToc.title = `${tr('mdToc')} · ${tocEntries[activeIdx].text}`; btnToc.setAttribute('aria-label', btnToc.title); }
    };
    const jumpToHeading = (item, idx) => {
      setActiveChapter(idx);
      item.target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      setTocOpen(false);
    };

    if (tocEntries.length >= 2) {
      btnToc = mkIconBtn('toc', tr('mdToc'));
      btnToc.className = 'wb-btn wb-icon-btn wb-md-toc-btn';
      btnToc.onclick = (e) => { e?.stopPropagation?.(); setTocOpen(!tocOpen); };
      tocPop = el('nav', 'wb-md-toc-pop');
      tocPop.hidden = true;
      tocPop.setAttribute('data-open', '0');
      minimapEl = el('aside', 'wb-md-minimap');
      minimapEl.hidden = true;
      const mmPop = el('nav', 'wb-md-minimap-pop');
      const mkTocBtn = (cls, text, title, onClick, arr) => {
        const b = el('button', cls, text); b.type = 'button'; b.title = title; b.onclick = onClick; arr.push(b); return b;
      };
      tocEntries.forEach((item, idx) => {
        const jump = () => jumpToHeading(item, idx);
        tocPop.appendChild(mkTocBtn(`wb-md-toc-item wb-md-toc-lv${item.level}`, item.text, item.text, jump, popBtns));
        minimapEl.appendChild(mkTocBtn(`wb-md-mm-tick lv${item.level}`, undefined, item.text, jump, mmTicks));
        mmPop.appendChild(mkTocBtn(`wb-md-mm-item wb-md-toc-lv${item.level}`, item.text, item.text, jump, mmPopBtns));
      });
      minimapEl.appendChild(mmPop);
      shell.append(tocPop, minimapEl);
      setActiveChapter(0);
    }

    const btnWidth = mkIconBtn('width', widthMode === 'full' ? tr('narrowWidth') : tr('fullWidth'));
    btnWidth.hidden = true;
    const syncResponsive = () => {
      const sw = Number(shell.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 0)) || 0;
      const cw = Number(canvas.clientWidth) || 680;
      btnWidth.hidden = !(sw > 960 && mode === 'read');
      const wLabel = widthMode === 'full' ? tr('narrowWidth') : tr('fullWidth');
      btnWidth.title = wLabel;
      btnWidth.setAttribute('aria-label', wLabel);
      btnWidth.setAttribute('data-active', widthMode === 'full' ? '1' : '0');
      setBtnSvg(btnWidth, widthMode === 'full' ? 'widthIn' : 'width');
      if (minimapEl) minimapEl.hidden = !(mode === 'read' && widthMode === 'centered' && sw >= 1280 && (sw - cw) >= 440);
    };
    const toggleWidth = () => {
      const nextFull = widthMode !== 'full';
      const fromPx = Math.round(Number(canvas.getBoundingClientRect?.().width) || 0);
      const pw = Math.round(Number(scroll.getBoundingClientRect?.().width) || 0);
      const toPx = nextFull ? pw : Math.min(pw, 888);
      if (canvas.style && fromPx > 0 && toPx > 0 && fromPx !== toPx) {
        canvas.style.maxWidth = `${fromPx}px`;
        const go = () => {
          canvas.style.maxWidth = `${toPx}px`;
          const fin = () => { try { canvas.style.maxWidth = ''; canvas.removeEventListener?.('transitionend', onEnd); } catch {} };
          const onEnd = (ev) => { if (!ev || ev.propertyName === 'max-width') fin(); };
          canvas.addEventListener?.('transitionend', onEnd);
          setTimeout(fin, 280);
        };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); else go();
      }
      widthMode = nextFull ? 'full' : 'centered';
      canvas.setAttribute('data-width', widthMode);
      try { if (typeof localStorage !== 'undefined') localStorage.setItem(WIDTH_KEY, widthMode); } catch {}
      syncResponsive();
      return widthMode;
    };
    btnWidth.onclick = toggleWidth;

    const setMode = (next) => {
      mode = next;
      const isRead = mode === 'read';
      shell.hidden = !isRead;
      sourceWrap.hidden = sourcePane.hidden = isRead;
      btnRead.setAttribute('data-active', isRead ? '1' : '0');
      btnSource.setAttribute('data-active', isRead ? '0' : '1');
      if (!isRead) setTocOpen(false);
      syncResponsive();
    };
    btnRead.onclick = () => setMode('read');
    btnSource.onclick = () => setMode('source');
    seg.append(btnRead, btnSource);

    const btnCopy = mkIconBtn('copy', tr('copyText'));
    btnCopy.onclick = () => void copyPlainText(srcText);
    if (btnToc) toolsEl.appendChild(btnToc);
    toolsEl.append(seg, btnWidth, btnCopy);
    if (state.embed === 'aux' && state.path && typeof onOpenExternal === 'function') {
      const btnEdit = mkIconBtn('external', tr('openEditor')); btnEdit.onclick = () => onOpenExternal(); toolsEl.appendChild(btnEdit);
    }
    if (state.truncated && state.nextOffset > 0 && typeof loadMoreFn === 'function') {
      const btnMore = el('button', 'wb-btn', tr('loadMore')); btnMore.type = 'button'; btnMore.onclick = () => void loadMoreFn(btnMore); toolsEl.appendChild(btnMore);
    }

    let spyRaf = 0;
    const onScroll = () => {
      if (spyRaf || !tocEntries.length) return;
      const runSpy = () => {
        spyRaf = 0;
        const sTop = scroll.getBoundingClientRect ? scroll.getBoundingClientRect().top : 0;
        let best = 0;
        for (let idx = 0; idx < tocEntries.length; idx += 1) { const r = tocEntries[idx].target.getBoundingClientRect?.(); if (r && r.top - sTop <= 72) best = idx; }
        if (best !== activeIdx) setActiveChapter(best);
      };
      spyRaf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(runSpy) : (runSpy(), 0);
    };
    scroll.addEventListener?.('scroll', onScroll, { passive: true });
    const onDocClick = (ev) => { if (tocOpen && tocPop && !tocPop.contains?.(ev?.target) && !btnToc?.contains?.(ev?.target)) setTocOpen(false); };
    const onKeyDown = (ev) => { if (tocOpen && ev?.key === 'Escape') setTocOpen(false); };
    document.addEventListener?.('click', onDocClick);
    document.addEventListener?.('keydown', onKeyDown);

    let ro = null;
    if (typeof ResizeObserver === 'function') try { ro = new ResizeObserver(syncResponsive); ro.observe(shell); } catch {}
    syncResponsive();
    setMetaPills([state.meta?.size ? formatBytes(state.meta.size) : '']);
    stageEl.append(shell, sourceWrap);
    const cleanup = () => {
      if (spyRaf && typeof cancelAnimationFrame === 'function') try { cancelAnimationFrame(spyRaf); } catch {}
      spyRaf = 0; try { ro?.disconnect?.(); } catch {}
      scroll.removeEventListener?.('scroll', onScroll); document.removeEventListener?.('click', onDocClick); document.removeEventListener?.('keydown', onKeyDown);
      toolsEl.replaceChildren();
    };
    cleanup.toggleToc = () => setTocOpen(!tocOpen);
    cleanup.toggleWidth = toggleWidth;
    cleanup.setMode = (next) => setMode(next || (mode === 'read' ? 'source' : 'read'));
    cleanup.getState = () => ({ mode, widthMode, canToggleWidth: (Number(shell.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 0)) || 0) > 960, rawText: srcText });
    return cleanup;
  }

  return { mountMarkdownStage, splitFrontmatter };
}
