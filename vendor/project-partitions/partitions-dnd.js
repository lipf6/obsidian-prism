// Obsidian Prism -- Ch17 S1 Project Partitions Hierarchy Anchor & Direct Pointer DnD (vendor/project-partitions/partitions-dnd.js)
// Direct pointer drag (>5px), 2px accent drop line, 40px edge auto-scroll, #322 auto-assign, 1-click expand/collapse all.
// Pure DOM APIs only, SVG setAttribute('class', ...), pure ASCII CSS, 0 :has(), 100% --ag-prism-*, 11-locale dict (0 CJK in non-CJK).
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const STYLE_ID = 'ag-prism-partitions-dnd-css';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const DRAG_THRESHOLD_PX = 5;
  const EDGE_ZONE_PX = 40;
  const AUTO_ASSIGN_TTL_MS = 60000;
  const NO_TR = 'translate:no,data-no-translate:true,data-ag-localization-skip:true,data-agy-no-translate:true,data-antigravity-zh-skip:1,data-ag-no-i18n:1,data-agi18n-ignore:true,data-ag-owned:1'.split(',').map((s) => s.split(':'));
  const SUPPORTED_LOCALES = Object.freeze(['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);

  const I18N = Object.freeze({
    'zh-CN': { expandAll: '展开分区内全部项目', collapseAll: '收起分区内全部项目', addProj: '在此分区新建项目', dropOut: '拖出分区（归入未分组）', autoAssigned: '新项目已自动归入「{name}」', draggingPart: '调整分区排序', draggingProj: '拖动项目' },
    'zh-TW': { expandAll: '展開分區內全部專案', collapseAll: '收合分區內全部專案', addProj: '在此分區新增專案', dropOut: '拖出分區（歸入未分組）', autoAssigned: '新專案已自動歸入「{name}」', draggingPart: '調整分區排序', draggingProj: '拖曳專案' },
    en: { expandAll: 'Expand all projects in partition', collapseAll: 'Collapse all projects in partition', addProj: 'New project in this partition', dropOut: 'Remove from partition', autoAssigned: 'New project auto-assigned to "{name}"', draggingPart: 'Reorder partition', draggingProj: 'Move project' },
    ja: { expandAll: 'パーティション内をすべて展開', collapseAll: 'パーティション内をすべて折りたたむ', addProj: 'このパーティションに新規プロジェクト', dropOut: 'パーティションから外す', autoAssigned: '新規プロジェクトを「{name}」へ自動分類しました', draggingPart: 'パーティション並べ替え', draggingProj: 'プロジェクトを移動' },
    ko: { expandAll: '파티션 내 모든 프로젝트 펼치기', collapseAll: '파티션 내 모든 프로젝트 접기', addProj: '이 파티션에 새 프로젝트 추가', dropOut: '파티션에서 빼기', autoAssigned: '새 프로젝트가 "{name}"에 자동 분류되었습니다', draggingPart: '파티션 순서 변경', draggingProj: '프로젝트 이동' },
    es: { expandAll: 'Expandir todos los proyectos', collapseAll: 'Contraer todos los proyectos', addProj: 'Nuevo proyecto en esta particion', dropOut: 'Sacar de la particion', autoAssigned: 'Proyecto nuevo asignado a "{name}"', draggingPart: 'Reordenar particion', draggingProj: 'Mover proyecto' },
    fr: { expandAll: 'Tout deplier dans la partition', collapseAll: 'Tout replier dans la partition', addProj: 'Nouveau projet dans cette partition', dropOut: 'Retirer de la partition', autoAssigned: 'Nouveau projet classe dans "{name}"', draggingPart: 'Reordonner la partition', draggingProj: 'Deplacer le projet' },
    de: { expandAll: 'Alle Projekte aufklappen', collapseAll: 'Alle Projekte einklappen', addProj: 'Neues Projekt in dieser Partition', dropOut: 'Aus Partition entfernen', autoAssigned: 'Neues Projekt zu "{name}" zugeordnet', draggingPart: 'Partition sortieren', draggingProj: 'Projekt verschieben' },
    tr: { expandAll: 'Bolumdeki tum projeleri ac', collapseAll: 'Bolumdeki tum projeleri kapat', addProj: 'Bu bolumde yeni proje', dropOut: 'Bolumden cikar', autoAssigned: 'Yeni proje "{name}" bolumune atandi', draggingPart: 'Bolum sirasini degistir', draggingProj: 'Projeyi tasi' },
    vi: { expandAll: 'Mo rong tat ca du an', collapseAll: 'Thu gon tat ca du an', addProj: 'Du an moi trong phan vung nay', dropOut: 'Bo khoi phan vung', autoAssigned: 'Du an moi da tu gan vao "{name}"', draggingPart: 'Sap xep phan vung', draggingProj: 'Di chuyen du an' },
    'pt-BR': { expandAll: 'Expandir todos os projetos', collapseAll: 'Recolher todos os projetos', addProj: 'Novo projeto nesta particao', dropOut: 'Remover da particao', autoAssigned: 'Novo projeto atribuido a "{name}"', draggingPart: 'Reordenar particao', draggingProj: 'Mover projeto' },
  });

  const DND_CSS = [
    'html[data-ag-cs-style]{',
    '& .ag-prism-part-sec-head,& .ag-prism-part-proj-row{touch-action:none;}',
    '& .ag-pp-drag-src{opacity:.42 !important;transition:opacity .12s ease;}',
    '& .ag-pp-drop-target{background:var(--ag-prism-accent-soft) !important;outline:1px solid var(--ag-prism-accent-border);border-radius:8px;}',
    '& .ag-pp-drop-line{position:fixed;z-index:9996;height:2px;border-radius:2px;background:var(--ag-prism-accent);box-shadow:0 0 8px var(--ag-prism-accent-border);pointer-events:none;}',
    '& .ag-pp-drag-ghost{position:fixed;z-index:9997;max-width:220px;padding:5px 10px;border-radius:10px;background:var(--ag-prism-bg-popover);border:1px solid var(--ag-prism-border-default);box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover);color:var(--ag-prism-text-primary);font:500 12px/1.3 var(--font-sans,system-ui,sans-serif);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:none;transform:translate3d(12px,-50%,0);}',
    '& .ag-pp-sec-expall,& .ag-pp-sec-addproj{appearance:none;width:20px;height:20px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground,var(--ag-prism-text-muted));display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background-color .12s ease,color .12s ease;&:hover{background:var(--sidebar-secondary,var(--ag-prism-bg-hover,rgba(255,255,255,.08)));color:var(--foreground,var(--ag-prism-text-primary));}}',
    '& [data-ag-pp-virtual-host="1"]{padding-bottom:var(--ag-pp-shift-y,0px);box-sizing:content-box;}',
    '& [data-ag-pp-shift-item="1"]{margin-top:var(--ag-pp-shift-y,0px) !important;}',
    '& .ag-prism-partitions-root[data-ag-part-anchor="virtual-after-projects"]{position:absolute;left:0;right:0;top:var(--ag-pp-anchor-y,60px);z-index:15;}',
    '}',
  ].join('\n');

  const isFn = (v) => typeof v === 'function';
  const markOwned = (el) => { if (isFn(el?.setAttribute)) for (let i = 0; i < NO_TR.length; i++) el.setAttribute(NO_TR[i][0], NO_TR[i][1]); return el; };

  function normalizeLang(raw, win) {
    let s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') s = String(win?.navigator?.language || 'en').toLowerCase().replace(/_/g, '-');
    if (s === 'yue' || s.startsWith('yue-')) return 'zh-CN';
    if (s.startsWith('zh')) return /tw|hk|mo|hant/.test(s) ? 'zh-TW' : 'zh-CN';
    if (s.startsWith('ja')) return 'ja';
    if (s.startsWith('ko')) return 'ko';
    if (s.startsWith('es')) return 'es';
    if (s.startsWith('fr')) return 'fr';
    if (s.startsWith('de')) return 'de';
    if (s.startsWith('tr')) return 'tr';
    if (s.startsWith('vi')) return 'vi';
    if (s.startsWith('pt')) return 'pt-BR';
    return 'en';
  }

  function t(lang, key, vars) {
    const loc = I18N[lang] ? lang : normalizeLang(lang);
    const tbl = I18N[loc] || I18N.en;
    let out = tbl[key] || I18N.en[key] || key;
    if (vars) for (const k of Object.keys(vars)) out = out.split('{' + k + '}').join(String(vars[k]));
    return out;
  }

  function mkSvg(doc, paths, sz = 13) {
    if (!isFn(doc?.createElementNS)) return doc.createElement('span');
    const svg = doc.createElementNS(SVG_NS, 'svg');
    for (const [k, v] of [['width', sz], ['height', sz], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.7'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) {
      svg.setAttribute(k, String(v));
    }
    for (const d of paths) { const p = doc.createElementNS(SVG_NS, 'path'); p.setAttribute('d', d); svg.appendChild(p); }
    return svg;
  }

  function parseTranslateY(el) {
    const raw = String(el?.style?.transform || el?.getAttribute?.('style') || '');
    const m = raw.match(/translateY\(\s*(-?\d+(?:\.\d+)?)px\s*\)/i);
    return m ? Number(m[1]) : null;
  }

  function findVirtualCanvas(listEl) {
    const kids = [...(listEl?.children || [])];
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      if (!ch || ch.getAttribute?.('data-ag-owned') === '1' || ch.classList?.contains?.('ag-prism-partitions-root')) continue;
      if (ch.querySelector?.('[data-sidebar-section-drop-id="main-section-header"],[data-sidebar-section-drop-id="pinned"],[data-testid="pinned-section-header"]')) return ch;
    }
    return null;
  }

  function measureVirtualAnchorY(canvas) {
    if (!canvas?.children) return 60;
    const items = [...canvas.children];
    let projBottom = null, pinnedBottom = null;
    for (let i = 0; i < items.length; i++) {
      const ch = items[i];
      if (!ch || ch.getAttribute?.('data-ag-owned') === '1' || ch.classList?.contains?.('ag-prism-partitions-root')) continue;
      const drop = ch.getAttribute?.('data-sidebar-section-drop-id') || ch.querySelector?.('[data-sidebar-section-drop-id]')?.getAttribute?.('data-sidebar-section-drop-id') || '';
      const ty = parseTranslateY(ch);
      const h = Number(ch.offsetHeight) || Number(ch.getBoundingClientRect?.().height) || 23;
      if (drop === 'main-section-header') {
        projBottom = Math.round((ty !== null ? ty : (pinnedBottom !== null ? pinnedBottom : 37)) + h);
        break;
      }
      if (drop === 'pinned' || ch.querySelector?.('[data-testid="pinned-section-header"]')) {
        pinnedBottom = Math.round((ty !== null ? ty : 0) + h);
      }
    }
    const y = projBottom !== null ? projBottom : (pinnedBottom !== null ? pinnedBottom : (canvas._agPpAnchorY || 60));
    canvas._agPpAnchorY = y;
    return y;
  }

  const findProjectsHeader = (listEl, doc) => listEl?.querySelector?.('[data-testid="section-header"][data-section-id="main-section-header"]') || doc?.querySelector?.('[data-testid="section-header"][data-section-id="main-section-header"]') || null;
  function isNativeProjectsCollapsed(listEl, doc) {
    const hdr = findProjectsHeader(listEl, doc);
    if (!hdr) return false;
    if (hdr.getAttribute?.('data-collapsed') === 'true') return true;
    const btn = hdr.querySelector?.('button[aria-expanded]');
    return Boolean(btn && btn.getAttribute?.('aria-expanded') === 'false');
  }
  const rootHeightCache = new WeakMap();
  function applyProjectsCollapseState(rootEl, collapsed) {
    if (!rootEl) return false;
    const c = Boolean(collapsed), nd = c ? 'none' : (rootEl.style?.display === 'none' ? '' : rootEl.style?.display);
    if (rootEl.hidden !== c) rootEl.hidden = c;
    if (rootEl.style && rootEl.style.display !== nd) rootEl.style.display = nd;
    if (c) { if (rootEl.getAttribute?.('data-ag-projects-collapsed') !== '1') rootEl.setAttribute?.('data-ag-projects-collapsed', '1'); } else if (rootEl.hasAttribute?.('data-ag-projects-collapsed')) rootEl.removeAttribute?.('data-ag-projects-collapsed');
    return c;
  }
  function syncVirtualCanvasShift(canvas, rootEl, anchorY) {
    if (!canvas || !rootEl) return;
    const collapsed = rootEl.getAttribute?.('data-ag-projects-collapsed') === '1' || isNativeProjectsCollapsed(canvas.parentElement, rootEl.ownerDocument);
    const cachedH = collapsed ? 0 : (rootHeightCache.get(rootEl) || 0), wasHid = rootEl.hidden || rootEl.style?.display === 'none';
    const y = Number.isFinite(anchorY) ? anchorY : measureVirtualAnchorY(canvas);
    if (wasHid && !collapsed) applyProjectsCollapseState(rootEl, false);
    const boxH = collapsed ? 0 : (cachedH > 0 ? cachedH : Math.ceil(Number(rootEl.offsetHeight) || Number(rootEl.getBoundingClientRect?.().height) || 0));
    if (!wasHid || collapsed) applyProjectsCollapseState(rootEl, collapsed);
    rootEl.style?.setProperty?.('--ag-pp-anchor-y', y + 'px'); if (rootEl.style) rootEl.style.top = y + 'px';
    const shiftH = !collapsed && boxH > 0 ? boxH + 4 : 0;
    canvas.setAttribute?.('data-ag-pp-virtual-host', '1'); canvas.style?.setProperty?.('--ag-pp-shift-y', shiftH + 'px');
    const items = [...(canvas.children || [])];
    for (let i = 0; i < items.length; i++) {
      const ch = items[i];
      if (!ch || ch === rootEl || ch.getAttribute?.('data-ag-owned') === '1') continue;
      const drop = ch.getAttribute?.('data-sidebar-section-drop-id') || ch.querySelector?.('[data-sidebar-section-drop-id]')?.getAttribute?.('data-sidebar-section-drop-id') || '';
      const ty = parseTranslateY(ch);
      if (!collapsed && drop !== 'pinned' && drop !== 'main-section-header' && ty !== null && ty >= y - 1) ch.setAttribute?.('data-ag-pp-shift-item', '1');
      else ch.removeAttribute?.('data-ag-pp-shift-item');
    }
  }

  function clearVirtualCanvasShift(canvas) {
    if (!canvas) return;
    canvas.removeAttribute?.('data-ag-pp-virtual-host');
    canvas.style?.removeProperty?.('--ag-pp-shift-y');
    const items = [...(canvas.children || [])];
    for (let i = 0; i < items.length; i++) items[i]?.removeAttribute?.('data-ag-pp-shift-item');
  }

  // Anchor below Pinned / Projects when explicitly positioned, or peer before-canvas when Projects is sticky (2.40.0).
  function resolvePartitionsMountAnchor(listEl) {
    if (!listEl?.children) return { parent: listEl, before: listEl?.firstChild || null, anchorKind: 'top-fallback' };
    const kids = [...listEl.children];
    let afterNode = null, anchorKind = 'top-fallback';
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      if (!ch || ch.getAttribute?.('data-ag-owned') === '1' || ch.classList?.contains?.('ag-prism-partitions-root')) continue;
      const tid = String(ch.getAttribute?.('data-testid') || ''), dropId = String(ch.getAttribute?.('data-sidebar-section-drop-id') || '');
      if (dropId === 'main-section-header' || tid === 'projects-section-header') { afterNode = ch; anchorKind = 'after-projects-header'; break; }
      const isPinnedBlock = tid === 'pinned-section-header' || tid === 'pinned-section' || ch.getAttribute?.('data-pinned-section') === 'true' ||
        Boolean(ch.querySelector?.('[data-testid="pinned-section-header"]') && !ch.querySelector?.('[data-sidebar-section-drop-id="main-section-header"]'));
      if (isPinnedBlock) { afterNode = ch; anchorKind = 'below-pinned'; continue; }
      if (anchorKind === 'below-pinned') {
        if (ch.getAttribute?.('data-pinned') === 'true' || Boolean(ch.querySelector?.('[data-pinned="true"]')) || tid === 'pinned-conversation-row') { afterNode = ch; continue; }
        break;
      }
    }
    if (afterNode) { const idx = kids.indexOf(afterNode); return { parent: listEl, before: idx >= 0 && idx + 1 < kids.length ? kids[idx + 1] : null, anchorKind }; }
    const vCanvas = findVirtualCanvas(listEl);
    if (vCanvas) {
      const mHdr = [...(vCanvas.children || [])].find((c) => c && (c.getAttribute?.('data-sidebar-section-drop-id') === 'main-section-header' || c.querySelector?.('[data-sidebar-section-drop-id="main-section-header"]')));
      if (mHdr && parseTranslateY(mHdr) !== null) return { parent: vCanvas, before: null, anchorKind: 'virtual-after-projects', canvas: vCanvas, anchorY: measureVirtualAnchorY(vCanvas) };
    }
    const firstNative = kids.find((ch) => ch && ch.getAttribute?.('data-ag-owned') !== '1' && !ch.classList?.contains?.('ag-prism-partitions-root')) || null;
    return { parent: listEl, before: firstNative, anchorKind: 'before-canvas' };
  }

  function mountPartitionsRoot(listEl, rootEl) {
    if (!listEl || !rootEl) return 'none';
    const info = resolvePartitionsMountAnchor(listEl), { parent, before, anchorKind } = info;
    applyProjectsCollapseState(rootEl, anchorKind === 'virtual-after-projects' ? isNativeProjectsCollapsed(listEl, rootEl.ownerDocument) : false);
    rootEl.setAttribute?.('data-ag-part-anchor', anchorKind);
    if (!(rootEl.parentNode === parent && rootEl.nextSibling === before)) {
      if (before && before !== rootEl && before.parentNode === parent && isFn(parent.insertBefore)) parent.insertBefore(rootEl, before);
      else if (!before || before !== rootEl) parent.appendChild(rootEl);
    }
    if (anchorKind === 'virtual-after-projects' && info.canvas) syncVirtualCanvasShift(info.canvas, rootEl, info.anchorY);
    else { clearVirtualCanvasShift(findVirtualCanvas(listEl)); rootEl.style?.removeProperty?.('--ag-pp-anchor-y'); if (rootEl.style) rootEl.style.top = ''; }
    return anchorKind;
  }

  function applyReorderPartition(state, srcId, dstId, before) {
    const parts = state?.partitions;
    if (!Array.isArray(parts)) return false;
    const from = parts.findIndex((p) => p.id === srcId), to0 = parts.findIndex((p) => p.id === dstId);
    if (from < 0 || to0 < 0 || from === to0) return false;
    const [item] = parts.splice(from, 1);
    const to = parts.findIndex((p) => p.id === dstId);
    parts.splice(before ? to : to + 1, 0, item);
    return true;
  }

  function applyReorderProject(state, projectOrder, allProjects, normKey, projectId, targetPartId, targetProjectId, before) {
    const pid = normKey(projectId), tpid = normKey(targetProjectId);
    if (!pid || !targetPartId || !state?.partitions?.some?.((p) => p.id === targetPartId)) return false;
    state.projectToPartition[pid] = targetPartId;
    const ord = Array.isArray(projectOrder[targetPartId]) ? projectOrder[targetPartId].filter((x) => x !== pid) : [];
    for (const p of allProjects || []) {
      const id = normKey(p.id);
      if (id && id !== pid && state.projectToPartition[id] === targetPartId && !ord.includes(id)) ord.push(id);
    }
    const ti = tpid ? ord.indexOf(tpid) : -1;
    if (ti >= 0) ord.splice(before ? ti : ti + 1, 0, pid); else ord.push(pid);
    projectOrder[targetPartId] = ord;
    return true;
  }

  function applyTogglePartitionProjectsAll(state, allProjects, normKey, partId) {
    const ids = (allProjects || []).map((p) => normKey(p.id)).filter((id) => id && state?.projectToPartition?.[id] === partId);
    if (!ids.length) return false;
    const allOpen = ids.every((id) => Boolean(state.expandedProjects[id]));
    for (const id of ids) { if (allOpen) delete state.expandedProjects[id]; else state.expandedProjects[id] = true; }
    return true;
  }

  function sortProjectsByOrder(projectsByPart, projectOrder) {
    for (const [partId, list] of projectsByPart.entries()) {
      const ord = projectOrder[partId];
      if (Array.isArray(ord) && ord.length > 1) list.sort((a, b) => (ord.indexOf(a.id) + 1 || 9999) - (ord.indexOf(b.id) + 1 || 9999));
    }
  }

  function createPartitionsDndController(opts = {}) {
    const win = opts.win || (typeof window !== 'undefined' ? window : G);
    const doc = opts.doc || win?.document || (typeof document !== 'undefined' ? document : null);
    const getLang = isFn(opts.getLang) ? opts.getLang : () => 'en';
    const getState = isFn(opts.getState) ? opts.getState : () => ({ partitions: [], projectToPartition: {}, expandedProjects: {} });
    const onAssign = isFn(opts.onAssign) ? opts.onAssign : () => {};
    const onReorderPart = isFn(opts.onReorderPart) ? opts.onReorderPart : () => {};
    const onReorderProj = isFn(opts.onReorderProj) ? opts.onReorderProj : () => {};
    const onTogglePartAll = isFn(opts.onTogglePartAll) ? opts.onTogglePartAll : () => {};
    const onToast = isFn(opts.onToast) ? opts.onToast : () => {};

    let dead = false, styleEl = null, drag = null, ghostEl = null, lineEl = null, dropHighlightEl = null;
    let scrollRaf = 0, scrollListEl = null, scrollSpeed = 0, moveRaf = 0, pendingMove = null, pendingAutoAssign = null;
    let vCanvasEl = null, vRootEl = null, vListEl = null, vCanvasMo = null, vRootRo = null, vProjEl = null, vProjMo = null;
    const unsubs = [];
    const onCollapseSync = isFn(opts.onCollapseSync) ? opts.onCollapseSync : null;
    const tr = (k, v) => t(getLang(), k, v);

    function ensureStyle() {
      if (dead || !doc?.createElement) return null;
      let st = isFn(doc.getElementById) ? doc.getElementById(STYLE_ID) : null;
      if (!st) { st = markOwned(doc.createElement('style')); st.id = STYLE_ID; st.textContent = DND_CSS; (doc.head || doc.documentElement || doc.body)?.appendChild?.(st); }
      else if (st.textContent !== DND_CSS) st.textContent = DND_CSS;
      return (styleEl = st);
    }

    function stopAutoScroll() { scrollSpeed = 0; scrollListEl = null; if (scrollRaf) { try { win?.cancelAnimationFrame?.(scrollRaf); } catch {} scrollRaf = 0; } }
    function stepAutoScroll() {
      scrollRaf = 0;
      if (dead || !drag?.active || !scrollListEl || !scrollSpeed) return;
      try { scrollListEl.scrollTop = (scrollListEl.scrollTop || 0) + scrollSpeed; } catch {}
      if (isFn(win?.requestAnimationFrame)) scrollRaf = win.requestAnimationFrame(stepAutoScroll);
    }
    function readEdgeAutoScroll(clientY) {
      const listEl = doc?.querySelector?.('[data-testid="conversation-list-sidebar"]');
      if (!listEl?.getBoundingClientRect) return null;
      const r = listEl.getBoundingClientRect();
      if (clientY >= r.top && clientY < r.top + EDGE_ZONE_PX) return { listEl, speed: -Math.max(3, Math.round(((r.top + EDGE_ZONE_PX - clientY) / EDGE_ZONE_PX) * 10)) };
      if (clientY <= r.bottom && clientY > r.bottom - EDGE_ZONE_PX) return { listEl, speed: Math.max(3, Math.round(((clientY - (r.bottom - EDGE_ZONE_PX)) / EDGE_ZONE_PX) * 10)) };
      return null;
    }
    function applyEdgeAutoScroll(es) {
      if (!es) { stopAutoScroll(); return; }
      scrollListEl = es.listEl; scrollSpeed = es.speed;
      if (!scrollRaf && isFn(win?.requestAnimationFrame)) scrollRaf = win.requestAnimationFrame(stepAutoScroll);
    }
    function cancelMoveRaf() { if (moveRaf) { try { win?.cancelAnimationFrame?.(moveRaf); } catch {} moveRaf = 0; } pendingMove = null; }
    function clearVisuals() {
      cancelMoveRaf(); stopAutoScroll();
      if (drag?.srcEl) drag.srcEl.classList?.remove?.('ag-pp-drag-src');
      if (dropHighlightEl) { dropHighlightEl.classList?.remove?.('ag-pp-drop-target'); dropHighlightEl = null; }
      try { ghostEl?.remove?.(); } catch {} try { lineEl?.remove?.(); } catch {}
      ghostEl = null; lineEl = null;
    }
    function cancelDrag() { clearVisuals(); drag = null; }
    function hideDropLine() { try { lineEl?.remove?.(); } catch {} lineEl = null; }
    function showDropLine(left, top, width) {
      if (!doc?.body) return;
      if (!lineEl) { lineEl = markOwned(doc.createElement('div')); lineEl.className = 'ag-pp-drop-line'; doc.body.appendChild(lineEl); }
      if (lineEl.style) Object.assign(lineEl.style, { left: Math.round(left) + 'px', top: Math.round(top) + 'px', width: Math.max(40, Math.round(width)) + 'px' });
    }
    function setDropHighlight(el) {
      if (dropHighlightEl === el) return;
      if (dropHighlightEl) dropHighlightEl.classList?.remove?.('ag-pp-drop-target');
      dropHighlightEl = el || null; if (dropHighlightEl) dropHighlightEl.classList?.add?.('ag-pp-drop-target');
    }
    function hitTestTarget(clientX, clientY, targetNode) {
      const elAt = (isFn(doc?.elementFromPoint) ? doc.elementFromPoint(clientX, clientY) : null) || targetNode;
      if (!elAt || !drag) return null;
      if (drag.kind === 'partition') {
        const sec = elAt.closest?.('.ag-prism-part-section'), pid = sec?.getAttribute?.('data-part-id');
        if (!sec || !pid || pid === drag.id) return null;
        const r = sec.getBoundingClientRect?.() || { left: 10, top: 0, width: 220, height: 32 };
        return { kind: 'partition-order', targetPartId: pid, before: clientY < r.top + r.height / 2, rect: r, el: sec };
      }
      const projBox = elAt.closest?.('.ag-prism-part-project[data-project-id], .ag-prism-part-proj-row[data-project-id]');
      if (projBox) {
        const targetPid = projBox.getAttribute?.('data-project-id'), targetPartId = projBox.closest?.('.ag-prism-part-section')?.getAttribute?.('data-part-id');
        if (targetPid && targetPartId && targetPid !== drag.id) {
          const r = projBox.getBoundingClientRect?.() || { left: 12, top: 0, width: 210, height: 28 };
          return { kind: 'project-order', targetPartId, targetProjectId: targetPid, before: clientY < r.top + r.height / 2, rect: r, el: projBox };
        }
      }
      const sec = elAt.closest?.('.ag-prism-part-section');
      if (sec?.getAttribute?.('data-part-id')) return { kind: 'project-into-part', targetPartId: sec.getAttribute('data-part-id'), el: sec };
      const inSidebar = elAt.closest?.('[data-testid="conversation-list-sidebar"]');
      if (inSidebar && !elAt.closest?.('.ag-prism-partitions-root') && drag.fromPartId) return { kind: 'project-remove', targetPartId: null, el: inSidebar };
      return null;
    }
    function resolveDragCandidate(target) {
      if (!target || target.closest?.('button[data-ag-owned="1"], .ag-prism-part-sec-actions, .ag-prism-part-proj-actions, .ag-pp-sec-expall, .ag-pp-sec-addproj, input, textarea, [data-testid="conversation-row-sidebar"], .ag-pp-cw')) return null;
      const secHead = target.closest?.('.ag-prism-part-sec-head');
      if (secHead) {
        const sec = secHead.closest?.('.ag-prism-part-section'), partId = sec?.getAttribute?.('data-part-id');
        if (partId) return { kind: 'partition', id: partId, fromPartId: partId, label: secHead.querySelector?.('.ag-prism-part-sec-title')?.textContent?.trim() || tr('draggingPart'), srcEl: sec };
      }
      const partProjRow = target.closest?.('.ag-prism-part-proj-row');
      const partProjBox = partProjRow?.closest?.('.ag-prism-part-project[data-project-id]') || (partProjRow?.getAttribute?.('data-project-id') ? partProjRow : null);
      if (partProjBox?.getAttribute?.('data-project-id')) {
        const sec = partProjBox.closest?.('.ag-prism-part-section');
        const label = partProjBox.querySelector?.('.ag-prism-part-proj-name')?.textContent?.trim() || partProjRow.textContent?.trim()?.slice(0, 36) || tr('draggingProj');
        return { kind: 'project', id: partProjBox.getAttribute('data-project-id'), fromPartId: sec?.getAttribute?.('data-part-id') || null, label, srcEl: partProjBox };
      }
      const dropRow = target.closest?.('[data-sidebar-section-drop-id]');
      if (dropRow && !dropRow.closest?.('.ag-prism-partitions-root')) {
        const pid = dropRow.getAttribute?.('data-sidebar-section-drop-id') || '', ph = dropRow.querySelector?.('[data-testid="project-header"]');
        if (pid && pid !== 'main-section-header' && pid !== 'standalone' && ph) {
          return { kind: 'project', id: pid, fromPartId: null, label: ph.getAttribute?.('data-project-label') || ph.textContent?.trim()?.slice(0, 36) || tr('draggingProj'), srcEl: dropRow };
        }
      }
      return null;
    }
    function onPointerDown(ev) {
      if (dead || !ev || (ev.button !== undefined && ev.button !== 0)) return;
      const cand = resolveDragCandidate(ev.target);
      if (cand) drag = { ...cand, startX: Number(ev.clientX) || 0, startY: Number(ev.clientY) || 0, active: false, drop: null };
    }
    function flushPendingMove() {
      moveRaf = 0; const mv = pendingMove; pendingMove = null;
      if (dead || !drag || !drag.active || !mv) return;
      const { cx, cy, target } = mv, edge = readEdgeAutoScroll(cy), hit = hitTestTarget(cx, cy, target);
      if (!ghostEl) {
        ensureStyle(); drag.srcEl?.classList?.add?.('ag-pp-drag-src');
        if (doc?.body) { ghostEl = markOwned(doc.createElement('div')); ghostEl.className = 'ag-pp-drag-ghost'; ghostEl.setAttribute('data-ag-cs-prism-box', '1'); ghostEl.setAttribute('data-ag-cs-prism-reflect', 'bottom'); ghostEl.textContent = drag.label; doc.body.appendChild(ghostEl); }
      }
      if (ghostEl?.style) { ghostEl.style.left = Math.round(cx) + 'px'; ghostEl.style.top = Math.round(cy) + 'px'; }
      applyEdgeAutoScroll(edge); drag.drop = hit;
      if (!hit) { hideDropLine(); setDropHighlight(null); if (ghostEl) ghostEl.textContent = drag.label; }
      else if (hit.kind === 'partition-order' || hit.kind === 'project-order') { setDropHighlight(null); if (ghostEl) ghostEl.textContent = drag.label; showDropLine(hit.rect.left + 6, hit.before ? hit.rect.top : hit.rect.bottom, Math.max(80, hit.rect.width - 12)); }
      else if (hit.kind === 'project-into-part') { hideDropLine(); setDropHighlight(hit.el); if (ghostEl) ghostEl.textContent = drag.label; }
      else if (hit.kind === 'project-remove') { hideDropLine(); setDropHighlight(null); if (ghostEl) ghostEl.textContent = `${drag.label} · ${tr('dropOut')}`; }
    }
    function onPointerMove(ev) {
      if (dead || !drag || !ev) return;
      const cx = Number(ev.clientX) || 0, cy = Number(ev.clientY) || 0;
      if (!drag.active) { if (Math.hypot(cx - drag.startX, cy - drag.startY) <= DRAG_THRESHOLD_PX) return; drag.active = true; }
      ev.preventDefault?.();
      pendingMove = { cx, cy, target: ev.target };
      if (!isFn(win?.requestAnimationFrame)) { flushPendingMove(); return; }
      if (!moveRaf) moveRaf = win.requestAnimationFrame(flushPendingMove);
    }

    function onPointerUp() {
      if (!drag) return;
      if (pendingMove) { if (moveRaf) { try { win?.cancelAnimationFrame?.(moveRaf); } catch {} moveRaf = 0; } flushPendingMove(); }
      const d = drag, drop = d.drop;
      clearVisuals(); drag = null;
      if (!d.active || !drop) return;
      if (drop.kind === 'partition-order') onReorderPart(d.id, drop.targetPartId, drop.before);
      else if (drop.kind === 'project-order') onReorderProj(d.id, drop.targetPartId, drop.targetProjectId, drop.before);
      else if (drop.kind === 'project-into-part') { if (d.fromPartId !== drop.targetPartId) onAssign(d.id, drop.targetPartId); }
      else if (drop.kind === 'project-remove') onAssign(d.id, null);
    }

    function onKeyDown(ev) { if (drag && ev?.key === 'Escape') { ev.preventDefault?.(); cancelDrag(); } }

    function armNewProjectForPartition(partId) { pendingAutoAssign = partId ? { partId: String(partId), ts: Date.now() } : null; }
    function consumeAutoAssign(newProjectIds) {
      if (!pendingAutoAssign || !Array.isArray(newProjectIds) || !newProjectIds.length) return false;
      if (Date.now() - pendingAutoAssign.ts > AUTO_ASSIGN_TTL_MS) { pendingAutoAssign = null; return false; }
      const targetPartId = pendingAutoAssign.partId, part = getState()?.partitions?.find?.((p) => p.id === targetPartId);
      pendingAutoAssign = null;
      if (!part) return false;
      onAssign(newProjectIds[0], targetPartId);
      onToast(tr('autoAssigned', { name: part.name }));
      return true;
    }

    function detachVirtualObservers() {
      if (vCanvasMo) { try { vCanvasMo.disconnect(); } catch {} vCanvasMo = null; }
      if (vRootRo) { try { vRootRo.disconnect(); } catch {} vRootRo = null; }
      if (vCanvasEl) { clearVirtualCanvasShift(vCanvasEl); vCanvasEl = null; }
      if (vRootEl) { rootHeightCache.delete(vRootEl); vRootEl = null; }
    }
    function detachProjectsHeaderObserver() {
      if (vProjMo) { try { vProjMo.disconnect(); } catch {} vProjMo = null; }
      vProjEl = null; vListEl = null;
    }
    function bindProjectsHeaderObserver(listEl, rootEl) {
      const hdr = findProjectsHeader(listEl, doc), collapsed = applyProjectsCollapseState(rootEl, isNativeProjectsCollapsed(listEl, doc));
      if (!hdr) { detachProjectsHeaderObserver(); return collapsed; }
      vListEl = listEl;
      if (vProjEl === hdr && vProjMo) return collapsed;
      detachProjectsHeaderObserver();
      vProjEl = hdr; vListEl = listEl;
      const MO = win?.MutationObserver || G.MutationObserver;
      if (isFn(MO)) {
        vProjMo = new MO(() => {
          if (dead) return;
          const curRoot = vRootEl || vListEl?.querySelector?.('.ag-prism-partitions-root') || doc?.querySelector?.('.ag-prism-partitions-root');
          if (!curRoot) return;
          applyProjectsCollapseState(curRoot, isNativeProjectsCollapsed(vListEl, doc));
          if (vCanvasEl && curRoot.isConnected !== false) syncVirtualCanvasShift(vCanvasEl, curRoot);
          if (onCollapseSync) try { onCollapseSync(vListEl, curRoot); } catch {}
        });
        try { vProjMo.observe(hdr, { attributes: true, subtree: true, attributeFilter: ['data-collapsed', 'aria-expanded'] }); } catch {}
      }
      return collapsed;
    }
    function bindVirtualObservers(canvas, rootEl) {
      if (!canvas || !rootEl) { detachVirtualObservers(); return; }
      if (vCanvasEl === canvas && vRootEl === rootEl) { syncVirtualCanvasShift(canvas, rootEl); return; }
      detachVirtualObservers();
      vCanvasEl = canvas; vRootEl = rootEl;
      syncVirtualCanvasShift(canvas, rootEl);
      const MO = win?.MutationObserver || G.MutationObserver, RO = win?.ResizeObserver || G.ResizeObserver;
      if (isFn(MO)) {
        vCanvasMo = new MO(() => { if (!dead) { if (vCanvasEl && vRootEl?.isConnected !== false) syncVirtualCanvasShift(vCanvasEl, vRootEl); else detachVirtualObservers(); } });
        try { vCanvasMo.observe(canvas, { childList: true, attributes: true, subtree: false, attributeFilter: ['style'] }); } catch {}
      }
      if (isFn(RO)) {
        vRootRo = new RO((entries) => { if (dead || !vCanvasEl || vRootEl?.isConnected === false) return; const e = Array.isArray(entries) ? entries[entries.length - 1] : null, bs = e?.borderBoxSize ? (Array.isArray(e.borderBoxSize) ? e.borderBoxSize[0] : e.borderBoxSize) : null, h = Number(bs?.blockSize) || Number(e?.contentRect?.height) || 0; if (h > 0) rootHeightCache.set(vRootEl, Math.ceil(h)); syncVirtualCanvasShift(vCanvasEl, vRootEl); });
        try { vRootRo.observe(rootEl); } catch {}
      }
    }

    function syncAfterRender(listEl, rootEl) {
      if (dead || !rootEl?.querySelectorAll) return;
      ensureStyle();
      vRootEl = rootEl;
      const isVirtual = rootEl.getAttribute?.('data-ag-part-anchor') === 'virtual-after-projects';
      const vCanvas = isVirtual ? findVirtualCanvas(listEl) : null;
      if (isVirtual) bindProjectsHeaderObserver(listEl, rootEl);
      else detachProjectsHeaderObserver();
      if (vCanvas) bindVirtualObservers(vCanvas, rootEl);
      else detachVirtualObservers();
      const expMap = getState()?.expandedProjects || {}, secs = rootEl.querySelectorAll('.ag-prism-part-section');
      for (let i = 0; i < secs.length; i++) {
        const sec = secs[i], partId = sec.getAttribute?.('data-part-id'), actions = sec.querySelector?.('.ag-prism-part-sec-actions');
        if (!partId || !actions) continue;
        let addBtn = actions.querySelector?.('.ag-pp-sec-addproj');
        const addTip = tr('addProj');
        if (!addBtn) {
          addBtn = markOwned(doc.createElement('button'));
          addBtn.type = 'button'; addBtn.className = 'ag-pp-sec-addproj'; addBtn.setAttribute('data-ag-pp-addproj', partId);
          addBtn.addEventListener('click', (e) => {
            e.preventDefault?.(); e.stopPropagation?.();
            armNewProjectForPartition(partId);
            doc.querySelector?.('[data-testid="sidebar-add-project-button"]')?.click?.();
          });
          addBtn.appendChild(mkSvg(doc, ['M12 5v14', 'M5 12h14'], 12));
          if (actions.firstChild && isFn(actions.insertBefore)) actions.insertBefore(addBtn, actions.firstChild);
          else actions.appendChild(addBtn);
        }
        addBtn.setAttribute('title', addTip); addBtn.setAttribute('aria-label', addTip);
        const projRows = sec.querySelectorAll?.('.ag-prism-part-project[data-project-id], .ag-prism-part-proj-row[data-project-id]') || [];
        let btn = actions.querySelector?.('.ag-pp-sec-expall');
        if (!projRows.length) { if (btn) try { btn.remove(); } catch {} continue; }
        let allExpanded = true;
        for (let j = 0; j < projRows.length; j++) { const pid = projRows[j].getAttribute?.('data-project-id'); if (pid && !expMap[pid]) { allExpanded = false; break; } }
        const tip = tr(allExpanded ? 'collapseAll' : 'expandAll');
        if (!btn) {
          btn = markOwned(doc.createElement('button'));
          btn.type = 'button'; btn.className = 'ag-pp-sec-expall'; btn.setAttribute('data-ag-pp-expall', partId);
          btn.addEventListener('click', (e) => { e.preventDefault?.(); e.stopPropagation?.(); onTogglePartAll(partId); });
          if (actions.firstChild && isFn(actions.insertBefore)) actions.insertBefore(btn, actions.firstChild);
          else actions.appendChild(btn);
        }
        btn.setAttribute('title', tip); btn.setAttribute('aria-label', tip); btn.setAttribute('data-expanded-all', allExpanded ? '1' : '0');
        while (btn.firstChild) btn.removeChild(btn.firstChild);
        btn.appendChild(mkSvg(doc, allExpanded ? ['M7 10l5-5 5 5', 'M7 19l5-5 5 5'] : ['M7 5l5 5 5-5', 'M7 14l5 5 5-5'], 12));
      }
    }

  const bind = (tObj, ev, fn, cap) => { if (!isFn(tObj?.addEventListener)) return; tObj.addEventListener(ev, fn, cap); unsubs.push(() => { try { tObj.removeEventListener?.(ev, fn, cap); } catch {} }); };
  bind(doc, 'pointerdown', onPointerDown, true); bind(win, 'pointermove', onPointerMove, false); bind(win, 'pointerup', onPointerUp, false);
  bind(win, 'pointercancel', cancelDrag, false); bind(win, 'blur', cancelDrag, false); bind(doc, 'keydown', onKeyDown, true);
  function destroy() {
    if (dead) return;
    dead = true; cancelDrag(); pendingAutoAssign = null; detachVirtualObservers(); detachProjectsHeaderObserver();
    while (unsubs.length) try { unsubs.pop()(); } catch {}
    try { doc?.querySelectorAll?.('.ag-pp-sec-expall,.ag-pp-sec-addproj')?.forEach?.((n) => n.remove()); } catch {}
    try { (isFn(doc?.getElementById) ? doc.getElementById(STYLE_ID) : styleEl)?.remove?.(); } catch {}
    styleEl = null;
  }
  return { syncAfterRender, armNewProjectForPartition, consumeAutoAssign, cancelDrag, destroy, getPendingAutoAssign: () => (pendingAutoAssign ? { ...pendingAutoAssign } : null) };
}
function attach(w, d, gl, s, gp, nk, cm, as, ts, oc) {
  const ord = Object.create(null); let ready = false;
  const reorderPartition = (a, b, bef) => { if (applyReorderPartition(s(), a, b, bef)) cm(true); };
  const reorderProject = (p, dp, tp, bef) => { if (applyReorderProject(s(), ord, gp(), nk, p, dp, tp, bef)) cm(true); };
  const togglePartitionProjectsAll = (pid) => { if (applyTogglePartitionProjectsAll(s(), gp(), nk, pid)) cm(true); };
  const ctl = createPartitionsDndController({ win: w, doc: d, getLang: gl, getState: s, onAssign: as, onReorderPart: reorderPartition, onReorderProj: reorderProject, onTogglePartAll: togglePartitionProjectsAll, onToast: ts, onCollapseSync: oc });
  return {
    a: (added) => { const r = ready && added.length > 0 && ctl.consumeAutoAssign(added); ready = true; return Boolean(r); },
    s: (m) => sortProjectsByOrder(m, ord),
    c: (listEl, rootEl) => applyProjectsCollapseState(rootEl, isNativeProjectsCollapsed(listEl, d)),
    m: (listEl, rootEl) => { mountPartitionsRoot(listEl, rootEl); ctl.syncAfterRender(listEl, rootEl); },
    e: ctl.destroy,
    api: { reorderPartition, reorderProject, togglePartitionProjectsAll, armNewProjectForPartition: ctl.armNewProjectForPartition },
  };
}
const api = { STYLE_ID, DND_CSS, SUPPORTED_LOCALES, I18N, normalizeLang, t, isNativeProjectsCollapsed, applyProjectsCollapseState, resolvePartitionsMountAnchor, mountPartitionsRoot, applyReorderPartition, applyReorderProject, applyTogglePartitionProjectsAll, sortProjectsByOrder, createPartitionsDndController, attach };
  G.__agPrismPartitionsDnd = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismPartitionsDnd = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
