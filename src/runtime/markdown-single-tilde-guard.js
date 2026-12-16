// Antigravity Markdown single-tilde strikethrough guard (fiber-free live DOM fallback)
(function (root, factory) {
  const api = factory(root);
  if (root) root.__agPrismStGuard = api;
  if (typeof window !== 'undefined' && window && window !== root) {
    window.__agPrismStGuard = api;
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  const STYLE_ID = 'ag-prism-st-css';
  const ATTR = 'data-ag-st';
  const STYLE_CSS =
    'del[data-ag-st]{text-decoration:none!important}del[data-ag-st]::before,del[data-ag-st]::after{content:"~"}';

  const SKIP_TAGS = new Set(['CODE', 'PRE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'SCRIPT', 'STYLE']);
  const INLINE_TAGS = new Set(['STRONG', 'EM', 'B', 'I', 'SPAN', 'A', 'SMALL']);
  const UNIT_SRC = '(?:ms|s|m|min|h|hr|hrs|k|b|kb|mb|gb|tb|%|px|rem|em|x|倍|秒|毫秒|分钟|小时)';
  const NUM_UNIT_ONLY_RE = new RegExp('^\\s*\\d[\\d.,]*(?:\\s*-\\s*\\d[\\d.,]*)?\\s*' + UNIT_SRC + '\\s*$', 'i');
  const NUM_UNIT_LEAD_RE = new RegExp('^\\s*\\d[\\d.,]*\\s*' + UNIT_SRC + '(?=$|[^A-Za-z0-9_])', 'i');
  const NEXT_RANGE_CUE_RE = /^\s*(?:[-–~≈至到]|\d|and(?=$|[^A-Za-z0-9_])|or(?=$|[^A-Za-z0-9_])|to(?=$|[^A-Za-z0-9_]))/i;
  const PRISM_CLS_RE = /(?:^|\s)ag-(?:prism|cs|omni|pp)-/;

  let unsubscribe = null;
  let activeDoc = null;

  const hasAttr = (el, name) => Boolean(
    el && ((typeof el.hasAttribute === 'function' && el.hasAttribute(name)) ||
      (typeof el.getAttribute === 'function' && el.getAttribute(name) !== null))
  );

  function isExcludedNode(el) {
    let cur = el;
    for (let depth = 0; cur && cur.nodeType === 1 && depth < 24; depth += 1) {
      const tag = String(cur.tagName || '').toUpperCase();
      if (SKIP_TAGS.has(tag)) return true;
      if (hasAttr(cur, 'contenteditable') && String(cur.getAttribute?.('contenteditable') || '').toLowerCase() !== 'false') {
        return true;
      }
      if (hasAttr(cur, 'data-prism-ignore') || hasAttr(cur, 'data-ag-no-i18n') || hasAttr(cur, 'data-agi18n-ignore')) {
        return true;
      }
      if (typeof cur.id === 'string' && cur.id.startsWith('ag-prism-')) return true;
      const cls = String((typeof cur.className === 'string' ? cur.className : cur.getAttribute?.('class')) || '');
      if (cls && PRISM_CLS_RE.test(cls)) return true;
      cur = cur.parentElement || null;
    }
    return false;
  }

  function directSibling(node, dir) {
    const direct = dir < 0 ? node.previousSibling : node.nextSibling;
    if (direct !== undefined && direct !== null) return direct;
    const parent = node.parentElement;
    if (!parent) return null;
    const list = parent.childNodes?.length ? parent.childNodes : parent.children;
    if (!list || !list.length) return null;
    let idx = -1;
    for (let i = 0; i < list.length; i += 1) {
      if (list[i] === node) { idx = i; break; }
    }
    if (idx < 0) return null;
    return list[idx + dir] || null;
  }

  function getAdjText(el, dir) {
    let cur = el;
    for (let hops = 0; cur && hops < 4; hops += 1) {
      const sib = directSibling(cur, dir);
      if (sib) return String(sib.textContent ?? sib.nodeValue ?? '');
      const parent = cur.parentElement;
      if (!parent || !INLINE_TAGS.has(String(parent.tagName || '').toUpperCase())) break;
      cur = parent;
    }
    return '';
  }

  function isLikelySingleTildeDel(el) {
    if (!el || el.nodeType !== 1 || String(el.tagName || '').toUpperCase() !== 'DEL') return false;
    if (isExcludedNode(el)) return false;
    const raw = String(el.textContent || '');
    const text = raw.trim();
    if (!text || text.length > 240 || /[\r\n]/.test(raw)) return false;

    const prevText = getAdjText(el, -1);
    const nextText = getAdjText(el, 1);

    // Home-directory or paired slash paths split by single tilde, e.g. ~/a ... ~/b
    if (text.startsWith('/') && (/^\s*\//.test(nextText) || (/\s+\/[^\s]/.test(text) && !/^\/\s*$/.test(text)))) {
      return true;
    }

    // Approximate numeric+unit token (~30s~, ~100ms ~ 200ms)
    if (NUM_UNIT_ONLY_RE.test(text)) return true;

    // Leading numeric+unit split across approximate pair or range (~100ms to ~200ms, 2%~10%)
    if (NUM_UNIT_LEAD_RE.test(text) && (NEXT_RANGE_CUE_RE.test(nextText) || /[\d%]\s*$/.test(prevText))) {
      return true;
    }

    // Numeric range bridged across prose (e.g. 20~50 ... 1~2) or bare number followed by numeric+unit (~100 ~ 200ms)
    if (/^\s*\d[\d.,]*/.test(text) && /\d\s*$/.test(text) && (/\d\s*$/.test(prevText) || /^\s*\d/.test(nextText))) {
      return true;
    }
    if (/^\s*\d[\d.,]*\s*$/.test(text) && NUM_UNIT_LEAD_RE.test(nextText)) {
      return true;
    }

    return false;
  }

  function scanRoot(root) {
    if (!root) return 0;
    const targets =
      root.tagName === 'DEL'
        ? [root]
        : typeof root.querySelectorAll === 'function'
          ? root.querySelectorAll('del')
          : [];
    let fixed = 0;
    for (const el of targets) {
      try {
        const hit = isLikelySingleTildeDel(el);
        const marked = typeof el.hasAttribute === 'function' ? el.hasAttribute(ATTR) : el.getAttribute?.(ATTR) !== null;
        if (hit !== marked) {
          if (hit) el.setAttribute(ATTR, '1');
          else el.removeAttribute(ATTR);
        }
        if (hit) fixed += 1;
      } catch {}
    }
    return fixed;
  }

  function start(docOverride, opts) {
    const doc = docOverride || (typeof document !== 'undefined' ? document : null);
    const pre = G.__agStGfm === 2;
    if (!doc || (pre && !opts?.force)) return { active: false, pre };

    if (!doc.getElementById?.(STYLE_ID)) {
      const host = doc.head || doc.documentElement;
      if (host) {
        const styleEl = doc.createElement('style');
        styleEl.id = STYLE_ID;
        styleEl.textContent = STYLE_CSS;
        host.appendChild(styleEl);
      }
    }

    const fixed = scanRoot(doc);
    if (unsubscribe && activeDoc && activeDoc !== doc) {
      try { unsubscribe(); } catch {}
      unsubscribe = null;
    }
    activeDoc = doc;
    if (!unsubscribe) {
      unsubscribe =
        G.__agDomBus?.subscribe?.(
          'ag-st',
          (mutations) => {
            for (const rec of mutations || []) {
              if (rec?.type !== 'childList') continue;
              if (rec.target?.tagName === 'DEL') scanRoot(rec.target);
              for (const node of rec.addedNodes || []) {
                if (node?.nodeType === 1) scanRoot(node);
              }
            }
          },
          { childList: true, subtree: true, priority: 'high', ignoreEditor: true, doc }
        ) || null;
    }
    return { active: true, fixed };
  }

  function destroy(docOverride) {
    try {
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
      const doc = docOverride || activeDoc || (typeof document !== 'undefined' ? document : null);
      activeDoc = null;
      doc?.getElementById?.(STYLE_ID)?.remove?.();
      for (const el of doc?.querySelectorAll?.('del[' + ATTR + ']') || []) {
        el.removeAttribute(ATTR);
      }
    } catch {}
  }

  return {
    STYLE_ID,
    ATTR,
    STYLE_CSS,
    isLikelySingleTildeDel,
    isSingleTildeDel: isLikelySingleTildeDel,
    scanRoot,
    start,
    destroy,
    dispose: destroy,
  };
});
