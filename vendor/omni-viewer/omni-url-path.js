// Obsidian Prism — Omni URL, Path, Tokenization & Target Meta Helpers (Ch2)
(function (root, factory) {
  'use strict';
  const api = factory();
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : {});
  G.__agPrismOmniUrlPath = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  function createOmniUrlPathHelpers(deps) {
    const { SHALLOW_SKIP_TAGS, PREVIEW_KIND_BY_EXT, KNOWN_FILE_EXTS, FILE_PILL_SELECTOR, HOST_AUX_ERROR_RE, BARE_TOKEN_RE, mayContainBareToken, TRAILING_PUNCT_RE } = deps;
  function shortStableHash(input) {
    const str = String(input || '');
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36).padStart(7, '0');
  }

  const LANG_RULES = [
    [/^(?:zh-(?:tw|hk|mo|hant)|tw|hant)$/, 'zh-TW'],
    [/^zh\b/, 'zh-CN'],
    [/^(?:ja|jp)\b|^japanese$/, 'ja'],
    [/^(?:ko|kr)\b|^korean$/, 'ko'],
    [/^es\b|^spanish$/, 'es'],
    [/^fr\b|^french$/, 'fr'],
    [/^de\b|^german$/, 'de'],
    [/^tr\b|^turkish$|^türkçe$|^turkce$/, 'tr'],
    [/^vi\b|^vietnamese$|^tiếng việt$|^tieng viet$/, 'vi'],
    [/^pt(?:-br)?\b|^portuguese$|^portugu(?:e|ê)s$/, 'pt-BR'],
    [/^en\b|^english$/, 'en'],
  ];

  function normalizeLangCode(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') return '';
    if (s === 'yue' || s.startsWith('yue-') || s === 'zh-yue' || s.includes('cantonese')) return 'zh-CN';
    for (let i = 0; i < LANG_RULES.length; i++) {
      if (LANG_RULES[i][0].test(s)) return LANG_RULES[i][1];
    }
    return '';
  }

  function splitPathAndLineRange(rawInput) {
    let str = String(rawInput || '').trim();
    if (!str) return { pathPart: '', lineStart: null, lineEnd: null };
    let lineStart = null;
    let lineEnd = null;
    const hashMatch = /#L(\d+)(?:-L?(\d+))?$/i.exec(str);
    if (hashMatch) {
      lineStart = parseInt(hashMatch[1], 10);
      lineEnd = hashMatch[2] ? parseInt(hashMatch[2], 10) : null;
      str = str.slice(0, hashMatch.index);
    } else {
      const colonMatch = /:(\d+)(?:(?:-(\d+))|(?::\d+))?$/.exec(str);
      if (colonMatch && colonMatch.index > 2) {
        lineStart = parseInt(colonMatch[1], 10);
        lineEnd = colonMatch[2] ? parseInt(colonMatch[2], 10) : null;
        str = str.slice(0, colonMatch.index);
      }
    }
    return { pathPart: str, lineStart, lineEnd };
  }

  function parseFileUriToPath(rawUriOrPath) {
    const input = String(rawUriOrPath || '').trim();
    if (!input) return { filePath: '', lineStart: null, lineEnd: null };
    let cleaned = input;
    if (/^antigravity-ide:\/\/file/i.test(cleaned)) {
      cleaned = 'file://' + cleaned.replace(/^antigravity-ide:\/\/file/i, '');
    } else if (/^vscode-file:\/\/vscode-app/i.test(cleaned)) {
      cleaned = 'file://' + cleaned.replace(/^vscode-file:\/\/vscode-app/i, '');
    }
    const { pathPart: preSplit, lineStart: preStart, lineEnd: preEnd } = splitPathAndLineRange(cleaned);
    let pathStr = preSplit;
    if (/^file:\/\//i.test(pathStr)) {
      let rest = pathStr.replace(/^file:\/\//i, '');
      if (/^localhost\//i.test(rest)) rest = rest.slice('localhost'.length);
      try { rest = decodeURIComponent(rest); } catch (_) {}
      if (/^\/[A-Za-z]:[\\/]/.test(rest)) {
        rest = rest.slice(1).replace(/\//g, '\\');
      } else if (/^[A-Za-z]:[\\/]/.test(rest)) {
        rest = rest.replace(/\//g, '\\');
      }
      pathStr = rest;
    } else {
      try {
        if (/%[0-9A-Fa-f]{2}/.test(pathStr)) pathStr = decodeURIComponent(pathStr);
      } catch (_) {}
    }
    const post = splitPathAndLineRange(pathStr);
    return {
      filePath: post.pathPart || pathStr,
      lineStart: preStart || post.lineStart || null,
      lineEnd: preEnd || post.lineEnd || null,
    };
  }

  function getFileExt(filePath) {
    const { pathPart } = splitPathAndLineRange(filePath);
    const clean = String(pathPart || '').split(/[?#]/)[0];
    const base = clean.split(/[\\/]/).pop() || '';
    const dot = base.lastIndexOf('.');
    if (dot <= 0 || dot === base.length - 1) {
      return base.toLowerCase() === 'dockerfile' ? 'dockerfile' : '';
    }
    return base.slice(dot + 1).toLowerCase();
  }

  function getBaseName(filePath) {
    const { pathPart } = splitPathAndLineRange(filePath);
    const clean = String(pathPart || '').replace(/[\\/]+$/, '');
    const parts = clean.split(/[\\/]/);
    return parts[parts.length - 1] || clean;
  }

  function detectPreviewKind(filePath, explicitKind) {
    if (explicitKind && explicitKind !== 'auto') return explicitKind;
    return PREVIEW_KIND_BY_EXT[getFileExt(filePath)] || 'auto';
  }

  function normalizeSlashes(p) {
    return String(p || '').replace(/\\/g, '/').replace(/\/+/g, '/');
  }

  function computeRelativePath(absOrRawPath, workspaceRoot) {
    const raw = String(absOrRawPath || '').trim();
    if (!raw) return '';
    const { pathPart, lineStart, lineEnd } = splitPathAndLineRange(raw);
    const suffix = lineStart ? (lineEnd ? `#L${lineStart}-L${lineEnd}` : `#L${lineStart}`) : '';
    const normFile = normalizeSlashes(pathPart);
    if (!workspaceRoot) return normFile + suffix;
    const normRoot = normalizeSlashes(parseFileUriToPath(workspaceRoot).filePath).replace(/\/$/, '');
    if (!normRoot) return normFile + suffix;
    const isWinPath = /^[A-Za-z]:\//.test(normFile) || /^[A-Za-z]:\//.test(normRoot);
    const cmpFile = isWinPath ? normFile.toLowerCase() : normFile;
    const cmpRoot = isWinPath ? normRoot.toLowerCase() : normRoot;
    if (cmpFile === cmpRoot) return '.' + suffix;
    if (cmpFile.startsWith(cmpRoot + '/')) return normFile.slice(normRoot.length + 1) + suffix;
    return normFile + suffix;
  }

  function isHttpUrl(str) {
    return /^https?:\/\/[^\s]+$/i.test(String(str || '').trim());
  }

  function toFileUri(filePath) {
    const p = String(filePath || '').trim();
    if (!p) return '';
    if (/^file:\/\//i.test(p)) return p;
    const norm = normalizeSlashes(p);
    if (/^[A-Za-z]:\//.test(norm)) return 'file:///' + encodeURI(norm);
    if (norm.startsWith('/')) return 'file://' + encodeURI(norm);
    return '';
  }
  function tokenizeBareText(text) {
    const raw = String(text || '');
    if (!mayContainBareToken(raw)) return null;

    BARE_TOKEN_RE.lastIndex = 0;
    const tokens = [];
    let lastIdx = 0;
    let match;

    while ((match = BARE_TOKEN_RE.exec(raw)) !== null) {
      const fullMatch = match[0];
      const matchStart = match.index;
      let candidate = fullMatch;
      let trailing = '';

      while (candidate.length > 0) {
        const punct = TRAILING_PUNCT_RE.exec(candidate);
        if (punct) {
          trailing = punct[0] + trailing;
          candidate = candidate.slice(0, -punct[0].length);
          continue;
        }
        if (candidate.endsWith(')')) {
          const opens = (candidate.match(/\(/g) || []).length;
          const closes = (candidate.match(/\)/g) || []).length;
          if (closes > opens) {
            trailing = ')' + trailing;
            candidate = candidate.slice(0, -1);
            continue;
          }
        }
        break;
      }

      let kind = '';
      let url = '';
      let filePath = '';
      let lineStart = null;
      let lineEnd = null;

      if (match[1]) {
        if (isHttpUrl(candidate)) {
          kind = 'url';
          url = candidate;
        }
      } else if (match[2]) {
        kind = 'url';
        url = 'http://' + candidate;
      } else if (match[3] || match[4]) {
        const parsed = splitPathAndLineRange(candidate);
        const ext = getFileExt(parsed.pathPart);
        if (ext && KNOWN_FILE_EXTS.has(ext) && !/^https?:/i.test(candidate)) {
          kind = 'file';
          filePath = parsed.pathPart;
          lineStart = parsed.lineStart;
          lineEnd = parsed.lineEnd;
        }
      }

      if (!kind) continue;

      if (matchStart > lastIdx) {
        tokens.push({ type: 'text', value: raw.slice(lastIdx, matchStart), start: lastIdx, end: matchStart });
      }
      tokens.push({
        type: kind,
        display: candidate,
        url,
        filePath,
        lineStart,
        lineEnd,
        start: matchStart,
        end: matchStart + candidate.length,
      });
      lastIdx = matchStart + candidate.length;
      if (trailing) {
        tokens.push({ type: 'text', value: trailing, start: lastIdx, end: lastIdx + trailing.length });
        lastIdx += trailing.length;
      }
    }

    if (tokens.length === 0) return null;
    if (lastIdx < raw.length) {
      tokens.push({ type: 'text', value: raw.slice(lastIdx), start: lastIdx, end: raw.length });
    }
    return tokens;
  }

  function isPathLike(s) {
    return typeof s === 'string' && (s.startsWith('file://') || /^[A-Za-z]:[\\/]/.test(s) || s.startsWith('/'));
  }

  function firstAttr(el, names) {
    if (!el || typeof el.getAttribute !== 'function') return '';
    for (let i = 0; i < names.length; i++) {
      const v = el.getAttribute(names[i]);
      if (v) return v;
    }
    return '';
  }

  function parseByteSize(val) {
    if (val === null || val === undefined || val === '') return null;
    const n = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function readFiberFileHint(el, maxDepth = 20) {
    if (!el || typeof el !== 'object') return '';
    try {
      const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber') || k.startsWith('__reactProps'));
      let cur = fk ? el[fk] : null;
      for (let depth = 0; depth < maxDepth && cur; depth++, cur = cur.return) {
        if (isPathLike(cur.key)) return cur.key;
        const p = cur.memoizedProps || (depth === 0 ? cur : null);
        if (!p || typeof p !== 'object') continue;
        const direct =
          p.fileUri || p.uri || p.filePath || p.absoluteUri || p.href ||
          p['data-uri'] || p['data-active-file-uri'] || p['data-file-uri'];
        if (typeof direct === 'string' && (direct.startsWith('file://') || /[\\/]/.test(direct))) return direct;
        const parsedObj = p.parsedUri || p.resource;
        const objPath = parsedObj && typeof parsedObj === 'object' ? (parsedObj.fsPath || parsedObj.path || '') : '';
        if (typeof objPath === 'string' && (objPath.startsWith('file://') || /[\\/]/.test(objPath))) return objPath;
        if (Array.isArray(p.artifactUris) && p.artifactUris.length === 1 && typeof p.artifactUris[0] === 'string') return p.artifactUris[0];
        if (isPathLike(p.title)) return p.title;
      }
    } catch (_) {}
    return '';
  }

  function readFiberSizeHint(el, maxDepth = 20) {
    if (!el || typeof el !== 'object') return null;
    try {
      const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber') || k.startsWith('__reactProps'));
      let cur = fk ? el[fk] : null;
      for (let depth = 0; depth < maxDepth && cur; depth++, cur = cur.return) {
        const p = cur.memoizedProps || (depth === 0 ? cur : null);
        if (!p || typeof p !== 'object') continue;
        const raw = p.size ?? p.fileSize ?? p.byteLength ?? p.file?.size ?? p.stat?.size ?? p.meta?.size;
        const parsed = parseByteSize(raw);
        if (parsed !== null) return parsed;
      }
    } catch (_) {}
    return null;
  }

  function isShallowErrorSkipEl(el) {
    if (!el || el.nodeType !== 1) return true;
    if (SHALLOW_SKIP_TAGS.has(el.tagName)) return true;
    if (el.getAttribute?.('data-testid') === 'commentable-content') return true;
    if (el.classList?.contains?.('monaco-editor')) return true;
    if (el.hasAttribute?.('data-ag-prism-omni-owned')) return true;
    return false;
  }

  function matchesShallowHostError(root) {
    if (!root || root.nodeType !== 1 || isShallowErrorSkipEl(root)) return false;
    if ((root.childElementCount ?? root.children?.length ?? 0) > 12) return false;
    const queue = [root];
    let elCount = 0;
    let totalChars = 0;
    const parts = [];
    for (let head = 0; head < queue.length; head++) {
      const el = queue[head];
      if (el !== root) {
        if (isShallowErrorSkipEl(el)) continue;
        if ((el.childElementCount ?? el.children?.length ?? 0) > 12) return false;
      }
      if (++elCount > 12) return false;
      const kids = el.childNodes;
      if (!kids) continue;
      for (let i = 0; i < kids.length; i++) {
        const ch = kids[i];
        if (!ch) continue;
        if (ch.nodeType === 3) {
          const v = ch.nodeValue;
          if (!v) continue;
          if (v.length > 4096) return false;
          totalChars += v.length;
          if (totalChars > 4096) return false;
          parts.push(v);
        } else if (ch.nodeType === 1 && !isShallowErrorSkipEl(ch)) {
          if (queue.length >= 12) return false;
          queue.push(ch);
        }
      }
    }
    return totalChars > 0 && HOST_AUX_ERROR_RE.test(parts.join(' '));
  }

  function findClosest(el, selector) {
    let cur = el && el.nodeType === 1 ? el : el && el.parentElement ? el.parentElement : null;
    while (cur && cur.nodeType === 1) {
      if (typeof cur.matches === 'function' && cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  const MERMAID_ROLE_RE = /flowchart|sequence|diagram|state|gantt|class|er/;
  function isMermaidContainer(el) {
    if (!el || el.nodeType !== 1) return false;
    const tid = String(el.getAttribute?.('data-testid') || '').toLowerCase();
    const cls = String(el.className || '').toLowerCase();
    if (tid.includes('mermaid') || /\bmermaid\b/.test(cls)) return Boolean(el.querySelector?.('svg') || el.tagName === 'SVG');
    if (el.tagName !== 'SVG') return false;
    const id = String(el.getAttribute?.('id') || '').toLowerCase();
    const roleDesc = String(el.getAttribute?.('aria-roledescription') || '').toLowerCase();
    return id.startsWith('mermaid') || MERMAID_ROLE_RE.test(roleDesc);
  }

  function findMermaidTarget(startEl) {
    let cur = startEl && startEl.nodeType === 1 ? startEl : startEl?.parentElement;
    for (let i = 0; i < 8 && cur && cur.nodeType === 1; i++, cur = cur.parentElement) {
      if (cur.hasAttribute?.('data-omni-mermaid-box')) return cur;
      if (isMermaidContainer(cur)) return cur.tagName === 'SVG' && cur.parentElement ? cur.parentElement : cur;
    }
    return null;
  }

  function extractTargetMeta(startNode, defaultMermaidLabel = 'Mermaid Diagram') {
    const el = startNode && startNode.nodeType === 1 ? startNode : startNode?.parentElement;
    if (!el || findClosest(el, '.ag-omni-menu')) return null;

    const autoSpan = findClosest(el, '.ag-omni-autolink');
    if (autoSpan) {
      const autoUrl = autoSpan.getAttribute('data-omni-url');
      if (autoUrl) return { kind: 'url', url: autoUrl, text: (autoSpan.textContent || '').trim(), element: autoSpan };
      const autoPath = autoSpan.getAttribute('data-omni-path');
      if (autoPath) {
        const ls = parseInt(autoSpan.getAttribute('data-omni-line-start') || '', 10);
        const le = parseInt(autoSpan.getAttribute('data-omni-line-end') || '', 10);
        return {
          kind: 'file', filePath: autoPath,
          lineStart: Number.isFinite(ls) ? ls : null, lineEnd: Number.isFinite(le) ? le : null,
          text: (autoSpan.textContent || '').trim(), element: autoSpan,
        };
      }
    }

    const pillEl = findClosest(el, FILE_PILL_SELECTOR);
    if (pillEl) {
      let rawRef = firstAttr(pillEl, ['data-uri', 'data-file-uri', 'data-file-path', 'href']);
      if (!rawRef || rawRef === '#') {
        const t = pillEl.getAttribute?.('title') || '';
        if (isPathLike(t) || /[\\/]/.test(t)) rawRef = t;
      }
      if (!rawRef) {
        const nested = pillEl.querySelector?.('[data-uri], a[href^="file:"], [title]');
        rawRef = firstAttr(nested, ['data-uri', 'href', 'title']);
      }
      if (!rawRef) rawRef = readFiberFileHint(pillEl);
      if (rawRef && !/^https?:\/\//i.test(rawRef)) {
        const parsed = parseFileUriToPath(rawRef);
        let { lineStart, lineEnd } = parsed;
        const labelText = (pillEl.textContent || '').trim();
        if (!lineStart && labelText) {
          const lr = splitPathAndLineRange(labelText);
          if (lr.lineStart) { lineStart = lr.lineStart; lineEnd = lr.lineEnd; }
        }
        if (parsed.filePath) {
          return {
            kind: 'file', filePath: parsed.filePath,
            rawUri: rawRef.startsWith('file://') ? rawRef : toFileUri(parsed.filePath),
            lineStart, lineEnd, text: labelText || getBaseName(parsed.filePath), element: pillEl,
          };
        }
      }
    }

    const anchor = findClosest(el, 'a[href]');
    if (anchor) {
      const href = String(anchor.getAttribute('href') || '').trim();
      if (isHttpUrl(href)) {
        return findClosest(anchor, '.ag-prism-thought-overlay')
          ? { kind: 'url', url: href, text: (anchor.textContent || '').trim(), element: anchor }
          : null;
      }
      if (/^(?:file|vscode-file|antigravity-ide):/i.test(href)) {
        const p = parseFileUriToPath(href);
        if (p.filePath) {
          return {
            kind: 'file', filePath: p.filePath, rawUri: href,
            lineStart: p.lineStart, lineEnd: p.lineEnd,
            text: (anchor.textContent || '').trim() || getBaseName(p.filePath), element: anchor,
          };
        }
      }
    }

    const thoughtCode = findClosest(el, 'code.ag-prism-thought-code');
    if (thoughtCode) {
      const rawCode = (thoughtCode.textContent || '').trim().replace(/^@/, '');
      if (isHttpUrl(rawCode)) return { kind: 'url', url: rawCode, text: rawCode, element: thoughtCode };
      if (/^localhost:\d{2,5}(?:\/[^\s]*)?$/i.test(rawCode)) return { kind: 'url', url: 'http://' + rawCode, text: rawCode, element: thoughtCode };
      if (!/\s/.test(rawCode)) {
        const p = parseFileUriToPath(rawCode);
        const ext = getFileExt(p.filePath);
        if (ext && KNOWN_FILE_EXTS.has(ext)) {
          return { kind: 'file', filePath: p.filePath, lineStart: p.lineStart, lineEnd: p.lineEnd, text: rawCode, element: thoughtCode };
        }
      }
    }

    const codeHeader = findClosest(el, '[data-testid*="code-block-header"], [data-testid*="code-header"], .code-block-header, [data-code-file]');
    if (codeHeader && el.tagName !== 'BUTTON') {
      const rawCodeFile = firstAttr(codeHeader, ['data-code-file', 'data-file-path']) || (el.textContent || codeHeader.textContent || '').trim();
      const p = splitPathAndLineRange(rawCodeFile);
      const ext = getFileExt(p.pathPart);
      if (ext && KNOWN_FILE_EXTS.has(ext) && !/\s/.test(p.pathPart)) {
        return { kind: 'file', filePath: p.pathPart, lineStart: p.lineStart, lineEnd: p.lineEnd, text: rawCodeFile, element: codeHeader };
      }
    }

    const mermaidBox = findMermaidTarget(el);
    if (mermaidBox) {
      const svgEl = mermaidBox.tagName === 'SVG' ? mermaidBox : mermaidBox.querySelector?.('svg');
      if (svgEl?.outerHTML) {
        return {
          kind: 'mermaid', rawContent: svgEl.outerHTML,
          text: (mermaidBox.getAttribute?.('aria-label') || defaultMermaidLabel).trim(), element: mermaidBox,
        };
      }
    }
    return null;
  }
    return {
      shortStableHash, normalizeLangCode, splitPathAndLineRange, parseFileUriToPath,
      getFileExt, getBaseName, detectPreviewKind, normalizeSlashes, computeRelativePath,
      isHttpUrl, toFileUri, tokenizeBareText, isPathLike, firstAttr, parseByteSize,
      readFiberFileHint, readFiberSizeHint, matchesShallowHostError, findClosest,
      isMermaidContainer, findMermaidTarget, extractTargetMeta,
    };
  }
  return { createOmniUrlPathHelpers };
});
