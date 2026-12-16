// Obsidian Prism -- Ch2 M5 Native Artifact Editorial Polish
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const STYLE_ID = 'ag-prism-artifact-polish-css';
  const WIDTH_STORE_KEY = 'ag_prism_md_width_mode';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ART_SEL = '[data-testid="artifact-view"]';
  const HDR_SEL = '[data-testid="artifact-editor-header"]';
  const SCR_SEL = '.jetski-scrollable-element';
  const CNT_SEL = '[data-testid="commentable-content"]';
  const MD_SEL = '[data-markdown-root]';
  const LEG_SEL = '.prose,.markdown-body,[data-testid="artifact-content"]';
  const ANCHORS = 'more-actions-overflow,artifact-refresh,sidebar-toggle'.split(',').map((t) => `[data-testid="${t}"]`);
  const OWNED = 'data-ag-artifact-owned';
  const MIN_WIDE = 960;
  const MIN_MM = 1280;
  const MIN_GUT = 260;
  const MM_HOVER_INTENT_MS = 150;
  const MM_LEAVE_GRACE_MS = 140;
  const MAX_HOPS = 12;
  const SUPPORTED_LOCALES = Object.freeze(['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
  const NO_TR = 'translate:no,data-no-translate:true,data-ag-localization-skip:true,data-agy-no-translate:true,data-antigravity-zh-skip:1,data-ag-no-i18n:1,data-agi18n-ignore:true,data-ag-owned:1,data-ag-artifact-owned:1'.split(',').map((s) => s.split(':'));
  const SVG_ATTRS = 'viewBox:0 0 24 24,fill:none,stroke:currentColor,stroke-width:1.8,stroke-linecap:round,stroke-linejoin:round,aria-hidden:true'.split(',').map((s) => s.split(':'));

  const LABELS = Object.freeze({
    'zh-CN': { fm: '文档元信息', toc: '目录', fields: '{n} 项', wide: '铺满宽屏', center: '舒适居中' },
    'zh-TW': { fm: '文件元資訊', toc: '目錄', fields: '{n} 項', wide: '鋪滿寬螢幕', center: '舒適置中' },
    en: { fm: 'Frontmatter', toc: 'Contents', fields: '{n} fields', wide: 'Full width', center: 'Readable' },
    ja: { fm: 'フロントマター', toc: '目次', fields: '{n} 項目', wide: 'ワイド表示', center: '中央寄せ' },
    ko: { fm: '프론트매터', toc: '목차', fields: '{n}개 항목', wide: '전체 너비', center: '읽기 너비' },
    es: { fm: 'Metadatos', toc: 'Indice', fields: '{n} campos', wide: 'Ancho total', center: 'Centrado' },
    fr: { fm: 'Metadonnees', toc: 'Sommaire', fields: '{n} champs', wide: 'Pleine largeur', center: 'Centre' },
    de: { fm: 'Frontmatter', toc: 'Inhalt', fields: '{n} Felder', wide: 'Volle Breite', center: 'Zentriert' },
    tr: { fm: 'Ustveri', toc: 'Icindekiler', fields: '{n} alan', wide: 'Tam genislik', center: 'Okuma genisligi' },
    vi: { fm: 'Thong tin dau trang', toc: 'Muc luc', fields: '{n} truong', wide: 'Toan chieu rong', center: 'Can giua' },
    'pt-BR': { fm: 'Metadados', toc: 'Sumario', fields: '{n} campos', wide: 'Largura total', center: 'Centralizado' },
  });

  const ARTIFACT_POLISH_CSS = [
    'html[data-ag-cs-style]{--ag-art-eo:cubic-bezier(.16,1,.3,1);--ag-art-ei:cubic-bezier(.4,0,1,1);',
    '@keyframes ag-art-cb-pop{0%{transform:scale(.8);}60%{transform:scale(1.06);}100%{transform:scale(1);}}',
    '@keyframes ag-art-fm-in{from{opacity:0;transform:translate3d(0,-4px,0);}to{opacity:1;transform:translate3d(0,0,0);}}',
    '& [data-testid="artifact-view"][data-ag-artifact-polished="1"]{position:relative;--max-artifact-width:56rem;',
    '& [data-testid="commentable-content"]{transition:max-width .24s var(--ag-art-eo);contain:layout style;}',
    '&[data-ag-art-width="full"]{--max-artifact-width:100%;& [data-testid="commentable-content"]{max-width:100% !important;}}',
    '& :is([data-markdown-root],.prose,.markdown-body,[data-testid="artifact-content"]){line-height:1.72;}',
    '& :is(h1,h2,h3,h4){scroll-margin-top:56px;}& [data-markdown-root] :is(pre,table){max-width:100%;overflow-x:auto;}',
    '& [data-ag-artifact-fm-target="1"]:not([hidden]){animation:ag-art-fm-in .2s var(--ag-art-eo) both;}',
    '& :is(.task-list-item,[data-markdown-root]) input[type="checkbox"]{appearance:none;width:15px;height:15px;margin:0 7px 0 0;vertical-align:-2px;border-radius:4px;border:1.5px solid var(--ag-prism-border-strong) !important;background:var(--ag-prism-bg-pill) !important;box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen);cursor:default;display:inline-grid;place-content:center;transition:background-color .16s var(--ag-art-eo),border-color .16s var(--ag-art-eo);&:checked{border-color:var(--ag-prism-status-success) !important;background:var(--ag-prism-status-success) !important;animation:ag-art-cb-pop .16s var(--ag-art-eo);&::after{content:"";width:7px;height:4px;border-left:1.8px solid var(--ag-prism-bg-canvas);border-bottom:1.8px solid var(--ag-prism-bg-canvas);transform:rotate(-45deg) translate(.5px,-.5px);}}}',
    '& [data-markdown-root] :is(li [role="checkbox"],li .rounded-full.border,.contains-task-list li>div:first-child){border-width:1.5px !important;border-color:var(--ag-prism-border-strong) !important;background-color:var(--ag-prism-bg-pill);transition:background-color .16s var(--ag-art-eo),border-color .16s var(--ag-art-eo);}',
    '& [data-markdown-root] li :is([role="checkbox"][aria-checked="true"],[data-state="checked"],.rounded-full.bg-primary,.border-primary.bg-primary,[data-ag-task-checked="1"]){border-color:var(--ag-prism-status-success) !important;background-color:var(--ag-prism-status-success) !important;color:var(--ag-prism-bg-canvas) !important;animation:ag-art-cb-pop .16s var(--ag-art-eo);}}',
    '& .ag-art-fm-pill{appearance:none;display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 10px;margin:0 0 10px;border-radius:999px;border:1px solid var(--ag-prism-border-subtle);background:var(--ag-prism-bg-pill);color:var(--ag-prism-text-secondary);font:500 11.5px/1 var(--font-sans,system-ui,sans-serif);cursor:pointer;white-space:nowrap;transition:.12s var(--ag-art-eo);transition-property:background-color,color,border-color;&:hover{background:var(--ag-prism-bg-hover);color:var(--ag-prism-text-primary);border-color:var(--ag-prism-border-default);}}',
    '& .ag-art-fm-meta{font:400 11px/1 var(--ag-cs-mono-stack,ui-monospace,monospace);color:var(--ag-prism-text-muted);}',
    '& .ag-art-controls{position:relative;display:inline-flex;align-items:center;gap:2px;margin-left:auto;margin-right:4px;flex:0 0 auto;z-index:45;&.is-inline{margin:0;}&.is-floating{position:absolute;top:8px;right:112px;margin:0;}}',
    '& .ag-art-ctl-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--secondary-foreground,#c4c4ce);opacity:1;cursor:pointer;flex:none;transition:.11s var(--ag-art-eo);transition-property:background-color,color,transform;&:hover{background:var(--secondary,rgba(255,255,255,.08));color:var(--foreground,#fff);}&[data-active="1"]{background:transparent;color:var(--ag-prism-accent);}&[aria-expanded="true"]{background:transparent;color:var(--foreground,#fff);}&:active{transform:scale(.95);}&:focus{outline:none;background:transparent;}&:focus-visible{outline:1.5px solid var(--ag-prism-accent-border);outline-offset:1px;}&[data-hidden="1"]{display:none !important;}}',
    '& .ag-art-toc-pop,& .ag-art-mm-flyout{position:absolute;z-index:90;max-height:min(62vh,460px);padding:6px;border-radius:12px;background:var(--ag-prism-bg-popover);backdrop-filter:blur(var(--ag-prism-glass-blur));border:1px solid var(--ag-prism-border-default);box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover);color:var(--ag-prism-text-secondary);font:450 11.5px/1.35 var(--font-sans,system-ui,sans-serif);display:flex;flex-direction:column;gap:2px;overflow-y:auto;opacity:0;visibility:hidden;pointer-events:none;will-change:opacity,transform;transition:opacity .11s var(--ag-art-ei),transform .11s var(--ag-art-ei),visibility 0s linear .11s;&[data-open="1"]{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .17s var(--ag-art-eo),transform .17s var(--ag-art-eo),visibility 0s linear 0s;}}',
    '& .ag-art-toc-pop{top:calc(100% + 6px);right:0;width:256px;transform:translate3d(0,-4px,0) scale(.97);transform-origin:top right;&[data-open="1"]{transform:translate3d(0,0,0) scale(1);}}',
    '& .ag-art-mm-flyout{right:calc(100% + 8px);top:50%;width:214px;z-index:40;transform:translate3d(8px,-50%,0);transform-origin:right center;transition-duration:.12s,.12s,0s;transition-delay:0s,0s,.12s;&[data-open="1"]{transform:translate3d(0,-50%,0);transition-duration:.18s,.18s,0s;}}',
    '& .ag-art-toc-head{padding:4px 8px 6px;margin-bottom:2px;border-bottom:1px solid var(--ag-prism-border-subtle);font:600 11px/1.2 inherit;color:var(--ag-prism-text-muted);}',
    '& .ag-art-toc-item{appearance:none;width:100%;text-align:left;padding:5px 8px;border:0;border-left:2px solid transparent;border-radius:7px;background:transparent;color:var(--ag-prism-text-secondary);font:450 11.5px/1.35 inherit;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;transition:.11s var(--ag-art-eo);transition-property:background-color,color,border-color;&:hover{background:var(--ag-prism-bg-hover);color:var(--ag-prism-text-primary);}&[data-active="1"]{background:var(--ag-prism-accent-soft);color:var(--ag-prism-text-primary);border-left-color:var(--ag-prism-accent);font-weight:560;}&[data-level="2"]{padding-left:14px;}&[data-level="3"]{padding-left:22px;color:var(--ag-prism-text-muted);font-size:11px;}&[data-level="4"]{padding-left:30px;color:var(--ag-prism-text-muted);font-size:10.5px;}}',
    '& .ag-art-minimap{position:absolute;right:14px;top:50%;transform:translate3d(0,-50%,0);z-index:26;display:flex;flex-direction:column;align-items:flex-end;gap:7px;padding:10px 6px;border-radius:10px;cursor:pointer;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .16s var(--ag-art-eo),visibility 0s linear .16s;&[data-visible="1"]{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .16s var(--ag-art-eo),visibility 0s linear 0s;}}',
    '& .ag-art-mm-tick{height:2px;border-radius:999px;background:var(--ag-prism-border-strong);opacity:.55;transition:.16s var(--ag-art-eo);transition-property:width,opacity,background-color,box-shadow;&[data-level="1"]{width:18px;}&[data-level="2"]{width:13px;}&[data-level="3"]{width:9px;}&[data-level="4"]{width:7px;}&[data-active="1"]{background:var(--ag-prism-accent);opacity:1;box-shadow:0 0 8px var(--ag-prism-accent-border);}}',
    '& [data-side-panel-strip="true"],& .agy-aux-tab{position:relative;z-index:45;-webkit-app-region:no-drag;app-region:no-drag;}',
    '& [data-testid="side-panel-tab-strip-scroller"],& .agy-aux-tab .agy-hover-actions,& .agy-aux-tab .agy-hover-actions button,& .ag-ss-native-tab,& [data-ag-vtabs-tab="1"]{-webkit-app-region:no-drag;app-region:no-drag;}',
    '& [data-testid="side-panel-drag-spacer"]{-webkit-app-region:drag;app-region:drag;}',
    '&[data-ag-cs-motion="off"] :is([data-ag-artifact-owned="1"],[data-ag-artifact-owned="1"] *){transition:none !important;animation:none !important;}',
    '&:is([data-ag-cs-perf-mode="performance"],[data-ag-cs-perf-mode="eco"],[data-ag-cs-motion="off"]) :is(.ag-art-toc-pop,.ag-art-mm-flyout){backdrop-filter:none !important;}',
    '}',
    '@media (prefers-reduced-motion:reduce){html[data-ag-cs-style] :is([data-ag-artifact-owned="1"],[data-ag-artifact-owned="1"] *){transition:none !important;animation:none !important;}}',
  ].join('\n');

  const arr = (x) => Array.from(x || []);
  const isFn = (v) => typeof v === 'function';
  const ga = (n, k) => (isFn(n?.getAttribute) ? n.getAttribute(k) : null);
  const sa = (n, k, v) => { if (isFn(n?.setAttribute)) n.setAttribute(k, String(v)); };
  const ra = (n, k) => { if (isFn(n?.removeAttribute)) n.removeAttribute(k); };
  const qs = (n, s) => (isFn(n?.querySelector) ? n.querySelector(s) : null);
  const qsa = (n, s) => (isFn(n?.querySelectorAll) ? [...n.querySelectorAll(s)] : []);
  const tagOf = (n) => String(n?.tagName || '').toUpperCase();
  const txtOf = (n) => String(n?.textContent || '').trim();
  const stopEv = (e) => { e?.preventDefault?.(); e?.stopPropagation?.(); };
  const isOwned = (n) => ga(n, OWNED) === '1' || ga(n, 'data-ag-owned') === '1';
  const markOwned = (el) => { for (const [k, v] of NO_TR) sa(el, k, v); return el; };
  const setPrism = (el, open) => { sa(el, 'data-ag-cs-prism-box', 1); sa(el, 'data-ag-cs-prism-reflect', 'bottom'); sa(el, 'data-open', open ? 1 : 0); };
  const isTaskChecked = (b) => ga(b, 'aria-checked') === 'true' || ga(b, 'data-state') === 'checked' || ga(b, 'data-ag-task-checked') === '1' || b.classList?.contains?.('bg-primary') || Boolean(qs(b, 'svg'));

  function normLang(raw, win) {
    let s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') s = String(win?.navigator?.language || 'en').toLowerCase().replace(/_/g, '-');
    if (s === 'yue' || s.startsWith('yue-')) return 'zh-CN';
    if (s.startsWith('zh')) return /tw|hk|mo|hant/.test(s) ? 'zh-TW' : 'zh-CN';
    for (const loc of ['ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi']) if (s.startsWith(loc)) return loc;
    return s.startsWith('pt') ? 'pt-BR' : 'en';
  }

  function mkSvg(doc, paths, cls, sz = 18) {
    if (!isFn(doc?.createElementNS)) return doc.createElement('span');
    const svg = doc.createElementNS(SVG_NS, 'svg');
    if (cls) sa(svg, 'class', cls);
    sa(svg, 'width', sz); sa(svg, 'height', sz);
    for (const [k, v] of SVG_ATTRS) sa(svg, k, v);
    for (const d of paths) { const p = doc.createElementNS(SVG_NS, 'path'); sa(p, 'd', d); svg.appendChild(p); }
    return svg;
  }

  function parseFrontmatterFieldCount(text, allowUnfenced = false) {
    const raw = String(text || '').trim();
    if (!raw) return 0;
    let body = '';
    if (/^---\r?\n[\s\S]+\r?\n---$/.test(raw)) body = raw.replace(/^---\r?\n/, '').replace(/\r?\n---$/, '');
    else if (allowUnfenced) body = raw;
    else return 0;
    const lines = body.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    if (lines.length < 2 || lines.length > 40) return 0;
    const kv = lines.filter((l) => /^[a-zA-Z_][a-zA-Z0-9_.-]{0,31}:(?:\s+.*)?$/.test(l));
    return kv.length >= 2 && kv.length / lines.length >= 0.75 ? kv.length : 0;
  }

  function isSkippedMdNode(n) {
    if (!n || n.nodeType !== 1) return false;
    const tag = tagOf(n);
    if (tag === 'STYLE' || tag === 'SCRIPT' || tag === 'NOSCRIPT' || tag === 'SVG' || isOwned(n)) return true;
    const tid = String(ga(n, 'data-testid') || '');
    return tid === 'gutter-comment-button' || tid === 'artifact-proceed-button' || (tag === 'BUTTON' && !ga(n, 'data-ag-artifact-fm-target'));
  }

  function serInline(node) {
    if (!node) return '';
    if (node.nodeType === 3) return String(node.nodeValue || '');
    if (node.nodeType !== 1 || isSkippedMdNode(node)) return '';
    const tag = tagOf(node);
    if (tag === 'BR') return '\n';
    if (tag === 'IMG') { const src = String(ga(node, 'src') || '').trim(); return src ? `![${String(ga(node, 'alt') || '').trim()}](${src})` : ''; }
    if (tag === 'CODE') { const txt = String(node.textContent || ''); return txt.includes('`') ? `\`\` ${txt} \`\`` : `\`${txt}\``; }
    const kids = node.childNodes?.length ? node.childNodes : node.children?.length ? node.children : null;
    const inner = kids ? arr(kids).map(serInline).join('') : String(node.textContent || '');
    if (tag === 'STRONG' || tag === 'B') return inner.trim() ? `**${inner}**` : inner;
    if (tag === 'EM' || tag === 'I') return inner.trim() ? `*${inner}*` : inner;
    if (tag === 'DEL' || tag === 'S' || tag === 'STRIKE') return inner.trim() ? `~~${inner}~~` : inner;
    if (tag === 'A') { const href = String(ga(node, 'href') || '').trim(); return href ? `[${inner.trim() || href}](${href})` : inner; }
    return inner;
  }

  function serTable(tbl) {
    const valid = qsa(tbl, 'tr')
      .map((tr) => arr(tr.children).filter((c) => /^(TH|TD)$/.test(tagOf(c))).map((c) => serInline(c).replace(/\r?\n/g, ' ').replace(/[\\|]/g, '\\$&').trim()))
      .filter((r) => r.length > 0);
    if (!valid.length) return '';
    const cols = Math.max(...valid.map((r) => r.length));
    const pad = (r) => '| ' + Array.from({ length: cols }, (_, i) => r[i] || '').join(' | ') + ' |';
    return [pad(valid[0]), '| ' + Array.from({ length: cols }, () => '---').join(' | ') + ' |', ...valid.slice(1).map(pad)].join('\n');
  }

  function serList(listEl, depth = 0) {
    const ord = tagOf(listEl) === 'OL', ind = '  '.repeat(depth), lines = [];
    const items = arr(listEl.children).filter((c) => tagOf(c) === 'LI');
    for (let i = 0; i < items.length; i++) {
      const li = items[i], cbIn = qs(li, 'input[type="checkbox"]');
      const cbR = !cbIn ? qs(li, '[role="checkbox"],[data-state="checked"],[data-state="unchecked"],.rounded-full.border') : null;
      let pre = ord ? `${i + 1}. ` : '- ';
      if (cbIn) pre = cbIn.checked || cbIn.hasAttribute?.('checked') ? '- [x] ' : '- [ ] ';
      else if (cbR) pre = isTaskChecked(cbR) ? '- [x] ' : '- [ ] ';
      const tp = [], nest = [], kids = li.childNodes?.length ? arr(li.childNodes) : arr(li.children);
      if (!kids.length) tp.push(txtOf(li));
      else for (const ch of kids) {
        if (ch === cbIn || ch === cbR) continue;
        const tg = tagOf(ch);
        if (tg === 'UL' || tg === 'OL') nest.push(serList(ch, depth + 1));
        else if (ch.nodeType === 1 && ch.contains?.(cbIn || cbR) && tg === 'DIV' && !txtOf(ch)) continue;
        else tp.push(serInline(ch));
      }
      lines.push(ind + pre + tp.join('').replace(/\s+/g, ' ').trim());
      for (const n of nest) if (n) lines.push(n);
    }
    return lines.join('\n');
  }

  function serBlocks(box, out) {
    const kids = arr(box?.children);
    if (!kids.length) { const raw = txtOf(box); if (raw) out.push(raw); return; }
    for (const el of kids) {
      if (!el || isSkippedMdNode(el)) continue;
      if (ga(el, 'data-ag-artifact-fm-target') === '1' || ga(el, 'data-testid') === 'frontmatter-block') {
        const fm = txtOf(el); if (fm) out.push(fm); continue;
      }
      const tag = tagOf(el);
      if (/^H[1-6]$/.test(tag)) { const t = serInline(el).replace(/\s+/g, ' ').trim(); if (t) out.push('#'.repeat(Number(tag[1])) + ' ' + t); }
      else if (tag === 'P') { const t = serInline(el).trim(); if (t) out.push(t); }
      else if (tag === 'PRE') {
        const ce = qs(el, 'code') || el, lm = String(ce.className || '').match(/(?:language|lang)-([a-zA-Z0-9_+-]+)/i);
        const body = String(ce.textContent || '').replace(/\r?\n$/, ''), f = body.includes('```') ? '~~~~' : '```';
        out.push(`${f}${lm ? lm[1] : ''}\n${body}\n${f}`);
      } else if (tag === 'BLOCKQUOTE') {
        const sub = []; serBlocks(el, sub);
        if (sub.length) out.push(sub.join('\n\n').split('\n').map((l) => '> ' + l).join('\n'));
      } else if (tag === 'UL' || tag === 'OL') { const l = serList(el, 0); if (l) out.push(l); }
      else if (tag === 'TABLE') { const tb = serTable(el); if (tb) out.push(tb); }
      else if (tag === 'HR') out.push('---');
      else serBlocks(el, out);
    }
  }

  function extractMarkdownFromDom(rootEl, doc) {
    const view = rootEl || qs(doc, ART_SEL);
    if (!view) return '';
    const scope = view.matches?.(MD_SEL) ? view : (qs(view, MD_SEL) || qs(view, CNT_SEL) || qs(view, LEG_SEL) || view);
    const out = [];
    serBlocks(scope, out);
    return out.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  const cleanTitle = (r) => String(r || '').trim().replace(/[<>:"/\\|?*\x00-\x1F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'artifact';
  const hasAnc = (n, sel) => { for (let c = n; c; c = c.parentElement || c.parentNode) if (c.matches?.(sel)) return true; return false; };

  function createArtifactPolishController(opts = {}) {
    const win = opts.win || opts.window || (typeof window !== 'undefined' ? window : G);
    const doc = opts.doc || opts.document || win?.document || (typeof document !== 'undefined' ? document : null);
    const ls = opts.storage || (() => { try { return win?.localStorage || G.localStorage || null; } catch { return null; } })();
    let dead = false, styleEl = null;
    let widthMode = (() => { try { return ls?.getItem?.(WIDTH_STORE_KEY) === 'full' ? 'full' : 'centered'; } catch { return 'centered'; } })();
    const collapsed = new Set(), states = new Map(), unsubs = [];

    const getLang = () => {
      const a = String(ga(doc?.documentElement, 'data-ag-cs-lang') || '').trim();
      return normLang((a && a !== 'auto' ? a : '') || doc?.documentElement?.lang || '', win);
    };
    const tr = (k, vars) => {
      let s = (LABELS[getLang()] || LABELS.en)[k] || LABELS.en[k] || k;
      if (vars) for (const vk of Object.keys(vars)) s = s.split('{' + vk + '}').join(String(vars[vk]));
      return s;
    };
    const rim = () => { try { win?.__agPrismRim?.mountNewBoxes?.(); } catch {} };
    const mk = (tag, cls, txt) => {
      const el = doc.createElement(tag);
      if (cls) el.className = cls;
      if (txt != null) el.textContent = String(txt);
      return el;
    };

    function ensureStyle() {
      if (dead || !doc?.createElement) return null;
      let st = isFn(doc.getElementById) ? doc.getElementById(STYLE_ID) : null;
      if (!st) { st = markOwned(doc.createElement('style')); st.id = STYLE_ID; st.textContent = ARTIFACT_POLISH_CSS; (doc.head || doc.documentElement || doc.body)?.appendChild?.(st); }
      else if (st.textContent !== ARTIFACT_POLISH_CSS) st.textContent = ARTIFACT_POLISH_CSS;
      return (styleEl = st);
    }

    const activeView = () => { for (const v of states.keys()) if (v.isConnected !== false) return v; return qs(doc, ART_SEL); };
    const mdScope = (v) => qs(v, MD_SEL) || qs(v, CNT_SEL) || qs(v, LEG_SEL) || v;
    const scrollerOf = (v) => qs(v, SCR_SEL) || qs(v, '[data-testid="autoscroll-viewport"]') || v;
    const viewWidth = (v) => { const rw = Number(v?.getBoundingClientRect?.().width) || 0; return rw > 0 ? rw : (Number(v?.clientWidth) || 0); };
    function rightGutter(v) {
      const vw = viewWidth(v); if (!vw) return 0;
      const vr = v.getBoundingClientRect?.(), cr = (qs(v, CNT_SEL) || qs(v, MD_SEL))?.getBoundingClientRect?.();
      return vr && cr && cr.width > 0 && vr.right >= cr.right ? Math.round(vr.right - cr.right) : Math.round(Math.max(0, (vw - Math.min(vw, 896)) / 2));
    }

    function polishFrontmatter(v) {
      if (!v || qs(v, '.ag-art-fm-pill')) return;
      let first = null;
      for (const ch of arr(mdScope(v)?.children)) {
        if (!ch || isOwned(ch) || (!txtOf(ch) && !ch.children?.length)) continue;
        first = ch; break;
      }
      if (!first?.parentNode) return;
      const isExp = ga(first, 'data-testid') === 'frontmatter-block', tag = tagOf(first);
      if (!isExp && tag !== 'PRE' && tag !== 'CODE' && tag !== 'P') return;
      const n = parseFrontmatterFieldCount(first.textContent, isExp);
      if (!n) return;
      const pill = markOwned(mk('button', 'ag-art-fm-pill'));
      pill.type = 'button'; sa(pill, 'data-ag-artifact-fm', '1'); sa(pill, 'aria-expanded', 'false');
      const chev = mk('span', 'ag-art-fm-meta', 'v');
      pill.appendChild(mk('span', '', tr('fm'))); pill.appendChild(mk('span', 'ag-art-fm-meta', tr('fields', { n }))); pill.appendChild(chev);
      first.hidden = true; sa(first, 'data-ag-artifact-fm-target', '1'); collapsed.add(first);
      pill.addEventListener('click', (ev) => { stopEv(ev); const h = !first.hidden; first.hidden = h; sa(pill, 'aria-expanded', h ? 'false' : 'true'); chev.textContent = h ? 'v' : '^'; });
      if (isFn(first.parentNode.insertBefore)) first.parentNode.insertBefore(pill, first);
    }

    function setActiveIdx(st, idx) {
      if (!st?.headings.length) return;
      const c = Math.max(0, Math.min(st.headings.length - 1, idx));
      if (st.activeIdx === c) return;
      st.activeIdx = c;
      for (let i = 0; i < st.tocItems.length; i++) { const a = i === c ? '1' : '0'; sa(st.tocItems[i], 'data-active', a); sa(st.mmTicks[i], 'data-active', a); sa(st.mmItems[i], 'data-active', a); }
      const txt = txtOf(st.headings[c]).slice(0, 48);
      if (st.tocBtn) { const tip = txt ? `${tr('toc')} · ${txt}` : tr('toc'); sa(st.tocBtn, 'title', tip); sa(st.tocBtn, 'aria-label', tip); }
    }

    function scrollSpyIdx(st) {
      const top0 = st?.scroller?.getBoundingClientRect?.()?.top || 0;
      let a = 0;
      for (let i = 0; i < (st?.headings.length || 0); i++) { const hr = st.headings[i].getBoundingClientRect?.(); if (hr && hr.top - top0 <= 88) a = i; }
      return a;
    }

    const clearMm = (st) => { if (!st) return; if (st.mmIn) { clearTimeout(st.mmIn); st.mmIn = 0; } if (st.mmOut) { clearTimeout(st.mmOut); st.mmOut = 0; } };

    function setTocOpen(st, open) {
      if (!st?.tocPop) return false;
      st.tocOpen = Boolean(open);
      sa(st.tocPop, 'data-open', st.tocOpen ? '1' : '0');
      sa(st.tocBtn, 'aria-expanded', st.tocOpen ? 'true' : 'false');
      if (st.tocOpen) rim();
      return st.tocOpen;
    }

    function syncResponsive(v, st) {
      if (!v || !st) return;
      sa(v, 'data-ag-art-width', widthMode);
      const vw = viewWidth(v), canWide = vw > MIN_WIDE;
      if (st.widthBtn) {
        sa(st.widthBtn, 'data-hidden', canWide ? '0' : '1');
        const full = widthMode === 'full', lbl = tr(full ? 'center' : 'wide');
        sa(st.widthBtn, 'data-active', full ? '1' : '0');
        sa(st.widthBtn, 'title', lbl); sa(st.widthBtn, 'aria-label', lbl);
        while (st.widthBtn.firstChild) st.widthBtn.removeChild(st.widthBtn.firstChild);
        st.widthBtn.appendChild(mkSvg(doc, full ? ['M2 12h7', 'M6.5 7.5L10.5 12l-4 4.5', 'M22 12h-7', 'M17.5 7.5L13.5 12l4 4.5'] : ['M7.5 7.5L3 12l4.5 4.5', 'M16.5 7.5L21 12l-4.5 4.5', 'M3 12h18'], 'ag-art-ico', 18));
      }
      if (st.minimapEl) {
        const show = st.headings.length >= 2 && widthMode === 'centered' && vw >= MIN_MM && rightGutter(v) >= MIN_GUT;
        sa(st.minimapEl, 'data-visible', show ? '1' : '0');
        if (!show && st.mmFlyout) { clearMm(st); sa(st.mmFlyout, 'data-open', '0'); }
      }
    }

    function jumpTo(st, idx) {
      const h = st?.headings[idx]; if (!h) return;
      setActiveIdx(st, idx);
      try { h.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); } catch {}
      setTocOpen(st, false); clearMm(st);
      if (st.mmFlyout) sa(st.mmFlyout, 'data-open', '0');
    }

    function cleanupView(v) {
      const st = states.get(v); if (!st) return;
      if (st.scrollRaf) { try { win?.cancelAnimationFrame?.(st.scrollRaf); } catch {} st.scrollRaf = 0; }
      clearMm(st);
      if (st.ro) { try { st.ro.disconnect(); } catch {} st.ro = null; }
      if (st.scrollUnsub) { try { st.scrollUnsub(); } catch {} st.scrollUnsub = null; }
      try { st.controlsEl?.remove?.(); } catch {}
      try { st.minimapEl?.remove?.(); } catch {}
      states.delete(v);
    }

    function resolveHeaderSlot(v) {
      let hdr = qs(v, HDR_SEL);
      if (!hdr) {
        const scr = scrollerOf(v);
        for (const ch of arr(v.children)) {
          if (!ch || ch === scr || isOwned(ch) || ch.contains?.(scr) || qs(ch, MD_SEL) || qs(ch, CNT_SEL)) continue;
          const h = Number(ch.getBoundingClientRect?.().height) || 0;
          if (qs(ch, 'button') && (h === 0 || h <= 72)) { hdr = ch; break; }
        }
      }
      if (hdr) {
        for (const sel of ANCHORS) {
          const ab = qs(hdr, sel);
          if (ab?.parentNode && ga(ab, OWNED) !== '1') return { parent: ab.parentNode, before: ab, headerRow: hdr, inline: ab.parentNode !== hdr };
        }
        const kids = arr(hdr.children).filter((c) => !isOwned(c));
        for (let i = kids.length - 1; i >= 0; i--) if (tagOf(kids[i]) === 'BUTTON' || qs(kids[i], 'button')) return { parent: hdr, before: kids[i], headerRow: hdr, inline: false };
        return { parent: hdr, before: null, headerRow: hdr, inline: false };
      }
      let cur = v.parentElement || v.parentNode;
      for (let hop = 0; cur && hop < MAX_HOPS && cur !== doc?.body && cur !== doc?.documentElement; hop++) {
        for (const sel of ANCHORS) {
          for (const ab of qsa(cur, sel)) {
            if (!ab?.parentNode || ga(ab, OWNED) === '1' || v.contains?.(ab)) continue;
            if (hasAnc(ab, '[data-side-panel-strip],[data-testid="pane-titlebar-toolbar"],nav')) continue;
            return { parent: ab.parentNode, before: ab, headerRow: ab.parentNode.parentNode || cur, inline: true };
          }
        }
        if (cur.matches?.('[data-side-panel-body]')) break;
        cur = cur.parentElement || cur.parentNode;
      }
      return { parent: null, before: null, headerRow: null, inline: false };
    }

    function polishCheckboxes(v) {
      for (const b of qsa(mdScope(v), 'li .rounded-full.border,li [role="checkbox"]')) {
        if (isTaskChecked(b)) sa(b, 'data-ag-task-checked', '1'); else ra(b, 'data-ag-task-checked');
      }
    }

    function buildControls(v) {
      const headings = qsa(mdScope(v), 'h1,h2,h3,h4').filter((h) => !isOwned(h) && txtOf(h).length > 0).slice(0, 160);
      const sig = getLang() + '::' + headings.map((h) => `${h.tagName}:${txtOf(h).slice(0, 32)}`).join('|');
      let st = states.get(v);
      if (st && st.sig === sig && st.controlsEl?.isConnected !== false) { syncResponsive(v, st); return; }
      const prevOpen = st ? Boolean(st.tocOpen) : false, prevAct = st ? st.activeIdx : 0;
      if (st) cleanupView(v);

      const slot = resolveHeaderSlot(v);
      if (slot.parent) {
        const live = new Set([...states.values()].map((s) => s.controlsEl));
        for (const old of qsa(slot.parent, '[data-ag-artifact-controls="1"]')) if (!live.has(old)) try { old.remove(); } catch {}
      }
      const controlsEl = markOwned(mk('div', slot.parent ? (slot.inline ? 'ag-art-controls is-inline' : 'ag-art-controls') : 'ag-art-controls is-floating'));
      sa(controlsEl, 'data-ag-artifact-controls', '1');
      const widthBtn = markOwned(mk('button', 'ag-art-ctl-btn ag-art-width-btn'));
      widthBtn.type = 'button'; widthBtn.addEventListener('click', (ev) => { stopEv(ev); toggleWidth(); });
      controlsEl.appendChild(widthBtn);

      let tocBtn = null, tocPop = null, minimapEl = null, mmFlyout = null;
      const tocItems = [], mmTicks = [], mmItems = [];
      if (headings.length >= 2) {
        const lbl = tr('toc');
        tocBtn = markOwned(mk('button', 'ag-art-ctl-btn ag-art-toc-btn'));
        tocBtn.type = 'button'; sa(tocBtn, 'aria-expanded', prevOpen ? 'true' : 'false'); sa(tocBtn, 'title', lbl); sa(tocBtn, 'aria-label', lbl);
        tocBtn.appendChild(mkSvg(doc, ['M4 6.5h16', 'M4 12h11.5', 'M4 17.5h8'], 'ag-art-ico', 18));
        controlsEl.appendChild(tocBtn);

        tocPop = markOwned(mk('nav', 'ag-art-toc-pop'));
        sa(tocPop, 'data-ag-artifact-toc', 1); sa(tocPop, 'aria-label', lbl); setPrism(tocPop, prevOpen);
        tocPop.appendChild(mk('div', 'ag-art-toc-head', lbl));

        minimapEl = markOwned(mk('div', 'ag-art-minimap'));
        sa(minimapEl, 'data-ag-artifact-minimap', 1); sa(minimapEl, 'data-visible', 0);
        mmFlyout = markOwned(mk('div', 'ag-art-mm-flyout'));
        setPrism(mmFlyout, false);
        minimapEl.appendChild(mmFlyout);

        const mkItem = (txt, lvl, act, idx) => {
          const b = mk('button', 'ag-art-toc-item', txt);
          b.type = 'button'; sa(b, 'data-level', lvl); sa(b, 'data-active', act); sa(b, 'title', txt);
          b.addEventListener('click', (ev) => { stopEv(ev); const cur = states.get(v); if (cur) jumpTo(cur, idx); });
          return b;
        };
        for (let i = 0; i < headings.length; i++) {
          const lvl = String(headings[i].tagName || 'H2').replace(/^H/i, '') || '2', txt = txtOf(headings[i]);
          const act = i === Math.min(prevAct, headings.length - 1) ? '1' : '0';
          const it = mkItem(txt, lvl, act, i); tocPop.appendChild(it); tocItems.push(it);
          const tk = mk('span', 'ag-art-mm-tick'); sa(tk, 'data-level', lvl); sa(tk, 'data-active', act); minimapEl.appendChild(tk); mmTicks.push(tk);
          const mi = mkItem(txt, lvl, act, i); mmFlyout.appendChild(mi); mmItems.push(mi);
        }
        controlsEl.appendChild(tocPop);
        v.appendChild(minimapEl);
      }

      if (slot.parent) {
        if (slot.before && slot.before.parentNode === slot.parent && isFn(slot.parent.insertBefore)) slot.parent.insertBefore(controlsEl, slot.before);
        else slot.parent.appendChild(controlsEl);
      } else v.appendChild(controlsEl);

      const scroller = scrollerOf(v);
      st = { sig, headings, scroller, headerRow: slot.headerRow, controlsEl, widthBtn, tocBtn, tocPop, minimapEl, mmFlyout, tocItems, mmTicks, mmItems, tocOpen: prevOpen, activeIdx: -1, scrollRaf: 0, mmIn: 0, mmOut: 0, ro: null, scrollUnsub: null };
      states.set(v, st);
      if (headings.length >= 2) setActiveIdx(st, Math.min(prevAct, headings.length - 1));

      if (tocBtn) tocBtn.addEventListener('click', (ev) => { stopEv(ev); setTocOpen(st, !st.tocOpen); });
      if (minimapEl && mmFlyout) {
        const openNow = () => { if (dead || ga(minimapEl, 'data-visible') !== '1') return; sa(mmFlyout, 'data-open', '1'); rim(); };
        minimapEl.addEventListener('pointerenter', () => {
          if (st.mmOut) { clearTimeout(st.mmOut); st.mmOut = 0; }
          if (ga(mmFlyout, 'data-open') === '1' || st.mmIn) return;
          st.mmIn = setTimeout(() => { st.mmIn = 0; openNow(); }, MM_HOVER_INTENT_MS);
        });
        minimapEl.addEventListener('pointerleave', () => {
          if (st.mmIn) { clearTimeout(st.mmIn); st.mmIn = 0; }
          if (st.mmOut) clearTimeout(st.mmOut);
          st.mmOut = setTimeout(() => { st.mmOut = 0; if (!dead) sa(mmFlyout, 'data-open', '0'); }, MM_LEAVE_GRACE_MS);
        });
        minimapEl.addEventListener('click', (ev) => { if (mmFlyout.contains?.(ev?.target)) return; clearMm(st); openNow(); });
      }
      if (scroller && isFn(scroller.addEventListener) && headings.length >= 2) {
        const onScr = () => {
          if (dead || st.scrollRaf) return;
          const run = () => { st.scrollRaf = 0; if (!dead) setActiveIdx(st, scrollSpyIdx(st)); };
          if (isFn(win?.requestAnimationFrame)) st.scrollRaf = win.requestAnimationFrame(run); else run();
        };
        scroller.addEventListener('scroll', onScr, { passive: true });
        st.scrollUnsub = () => scroller.removeEventListener('scroll', onScr);
      }
      const RO = win?.ResizeObserver || G.ResizeObserver;
      if (isFn(RO)) { st.ro = new RO(() => { if (!dead && v.isConnected !== false) syncResponsive(v, st); }); try { st.ro.observe(v); } catch {} }
      syncResponsive(v, st);
      if (prevOpen) rim();
    }

function polishArtifactView(v){if(dead||!v||v.isConnected===false)return false;ensureStyle();sa(v,'data-ag-artifact-polished','1');sa(v,'data-ag-art-width',widthMode);polishFrontmatter(v);polishCheckboxes(v);buildControls(v);return true;}
function sync(scopeEl){
if(dead||!doc)return 0;
for(const v of[...states.keys()])if(v.isConnected===false)cleanupView(v);
const rootNode=scopeEl&&isFn(scopeEl.querySelectorAll)?scopeEl:doc,views=[];
if(rootNode!==doc&&rootNode.matches?.(ART_SEL))views.push(rootNode);
for(const f of qsa(rootNode,ART_SEL))if(!views.includes(f))views.push(f);
for(const v of views)polishArtifactView(v);
return views.length;
}
const getWidthMode=()=>widthMode,canToggleWidth=()=>{const v=activeView();return Boolean(v&&viewWidth(v)>MIN_WIDE);};
function animW(v,full){
const c=qs(v,CNT_SEL)||qs(v,MD_SEL),st=c?.style;
if(!st?.setProperty||ga(doc?.documentElement,'data-ag-cs-motion')==='off')return;
const f=Math.round(Number(c.getBoundingClientRect?.().width)||0),p=Math.round(Number(c.parentElement?.getBoundingClientRect?.().width)||viewWidth(v)||0),t=full?p:Math.min(p,896);
if(!(f>0&&t>0&&f!==t))return;
st.setProperty('max-width',`${f}px`,'important');
const go=()=>{if(dead||c.isConnected===false)return;st.setProperty('max-width',`${t}px`,'important');const fin=()=>{try{st.removeProperty('max-width');c.removeEventListener?.('transitionend',onE);}catch{}};const onE=(e)=>{if(!e||e.propertyName==='max-width')fin();};c.addEventListener?.('transitionend',onE);(win?.setTimeout||setTimeout)(fin,280);};
if(isFn(win?.requestAnimationFrame))win.requestAnimationFrame(go);else go();
}
function toggleWidth(){const nextFull=widthMode!=='full';for(const v of states.keys())if(v.isConnected!==false)animW(v,nextFull);widthMode=nextFull?'full':'centered';try{ls?.setItem?.(WIDTH_STORE_KEY,widthMode);}catch{}for(const[v,st]of states.entries())if(v.isConnected!==false)syncResponsive(v,st);return widthMode;}
function toggleToc(){const v=activeView(),st=v?states.get(v):null;return st?setTocOpen(st,!st.tocOpen):false;}
function getTitle(){
const v=activeView();if(!v)return 'artifact';
const hdr=qs(v,HDR_SEL)||states.get(v)?.headerRow||null;
if(hdr){const txt=arr(hdr.children).filter((c)=>ga(c,OWNED)!=='1'&&tagOf(c)!=='BUTTON'&&!qs(c,ANCHORS[0])).map(txtOf).find(Boolean);if(txt)return cleanTitle(txt);}
return cleanTitle(qs(mdScope(v),'h1,h2')?.textContent||'artifact');
}
const extractMarkdown=(rootEl)=>extractMarkdownFromDom(rootEl||activeView(),doc);
if(doc&&isFn(doc.addEventListener)){
const onOut=(ev)=>{for(const st of states.values())if(st.tocOpen&&st.controlsEl&&!st.controlsEl.contains?.(ev?.target))setTocOpen(st,false);};
const onEsc=(ev)=>{if(ev?.key==='Escape')for(const st of states.values()){if(st.tocOpen)setTocOpen(st,false);clearMm(st);if(st.mmFlyout)sa(st.mmFlyout,'data-open','0');}};
doc.addEventListener('pointerdown',onOut,true);doc.addEventListener('keydown',onEsc,true);
unsubs.push(()=>doc.removeEventListener('pointerdown',onOut,true),()=>doc.removeEventListener('keydown',onEsc,true));
}
function destroy(){
if(dead)return;dead=true;
while(unsubs.length)try{unsubs.pop()();}catch{}
for(const v of[...states.keys()])cleanupView(v);
for(const blk of collapsed){try{blk.hidden=false;ra(blk,'data-ag-artifact-fm-target');}catch{}}
collapsed.clear();
qsa(doc,'[data-ag-task-checked]').forEach((n)=>ra(n,'data-ag-task-checked'));
qsa(doc,`[${OWNED}="1"]`).forEach((n)=>{try{n.remove();}catch{}});
qsa(doc,'[data-ag-artifact-polished="1"]').forEach((n)=>{ra(n,'data-ag-artifact-polished');ra(n,'data-ag-art-width');});
try{(isFn(doc?.getElementById)?doc.getElementById(STYLE_ID):styleEl)?.remove?.();}catch{}
styleEl=null;
for(const h of[win,G])if(h?.__agPrismArtifactPolish===liveApi)try{delete h.__agPrismArtifactPolish;}catch{}
}
const liveApi={sync,polishArtifactView,destroy,getWidthMode,canToggleWidth,toggleWidth,toggleToc,getTitle,extractMarkdown};
for(const h of[win,G])if(h)try{h.__agPrismArtifactPolish=liveApi;}catch{}
return liveApi;
}
const api={STYLE_ID,WIDTH_STORE_KEY,ARTIFACT_POLISH_CSS,SUPPORTED_LOCALES,LABELS,MM_HOVER_INTENT_MS,MM_LEAVE_GRACE_MS,parseFrontmatterFieldCount,extractMarkdown:extractMarkdownFromDom,createArtifactPolishController};
G.__agPrismOmniArtifactPolish=api;
if(typeof window!=='undefined'&&window&&window!==G)window.__agPrismOmniArtifactPolish=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:this);
