// Obsidian Prism — Channel 7 v4 Spatial Layout Geometry & Dynamic Sidebar Plaque Avoidance Module
// Accurate Home vs Conversation detection, seatW < 920 narrow threshold, Overview avoidance,
// and dynamic [data-testid="sidebar-split"]>div:first-child right edge (--ag-prism-wp-plaque-left) calculation.

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function createDefaultLayoutMetrics() {
    return {
      scene: 'conv',
      narrow: false,
      seatLeft: 257,
      seatTop: 70,
      seatWidth: 1331,
      seatHeight: 920,
      colLeft: 114,
      colRight: 882,
      colWidth: 768,
      apRight: true,
      apL: 906,
      apT: 18,
      apR: 1313,
      apB: 902,
      apW: 407,
      apH: 884,
      apSide: true,
      sbApT: 798,
      sbApB: 906,
      sbApH: 108,
      plaqueLeft: 272,
      convInputTop: 0,
      convInputHeight: 0,
    };
  }

  function getSplitChildDivs(doc, splitTestId) {
    const split = doc && doc.querySelector ? doc.querySelector(`[data-testid="${splitTestId}"]`) : null;
    if (!split || !split.children) return { split: null, first: null, last: null };
    const divs = [];
    for (let i = 0; i < split.children.length; i++) {
      const ch = split.children[i];
      if (ch && String(ch.tagName || '').toUpperCase() === 'DIV') divs.push(ch);
    }
    return {
      split,
      first: divs.length > 0 ? divs[0] : null,
      last: divs.length > 1 ? divs[divs.length - 1] : null,
    };
  }

  const METRIC_DIFF_KEYS = [
    'scene',
    'narrow',
    'seatWidth',
    'colLeft',
    'colRight',
    'colWidth',
    'apRight',
    'apSide',
    'apL',
    'apT',
    'apR',
    'apB',
    'apW',
    'apH',
    'sbApT',
    'sbApB',
    'sbApH',
    'plaqueLeft',
    'convInputTop',
    'convInputHeight',
  ];

  function haveLayoutMetricsChanged(prev, next) {
    if (!prev || !next) return true;
    for (let i = 0; i < METRIC_DIFF_KEYS.length; i++) {
      const k = METRIC_DIFF_KEYS[i];
      const a = prev[k];
      const b = next[k];
      if (a !== b && !(Number.isNaN(a) && Number.isNaN(b))) return true;
    }
    return false;
  }

  function measureLayoutMetrics(doc, win, observerCtx) {
    if (!doc) return createDefaultLayoutMetrics();
    const vw = Math.max(320, Number(win && win.innerWidth) || 1440);
    const vh = Math.max(320, Number(win && win.innerHeight) || 900);
    const q = (sel) => (doc.querySelector ? doc.querySelector(sel) : null);

    // Phase 1 (DOM Read Batch): query target nodes & batch getBoundingClientRect() once per element before any updates
    const auxSplit = getSplitChildDivs(doc, 'aux-pane-split');
    const sbSplit = getSplitChildDivs(doc, 'sidebar-split');
    const convSeat = q('[data-ag-cs-conv-seat="1"]');
    const convView = q('[data-testid="conversation-view"]');
    const convScroll = q('[data-testid="autoscroll-viewport"]');
    const convInput = q('[data-testid="agent-input-box"]');
    const homeMarkerEl = q('.agy-home') || q('[data-ag-cs-home-studio]') || q('[data-testid="home-greeting"]');
    const sidePanelEl = q('[data-side-panel-body]');
    const auxTargetEl = auxSplit.last || sidePanelEl;
    const sbFirstEl = sbSplit.first;
    const sbFallbackEl = sbFirstEl ? null : (q('.agy-shell aside.bg-sidebar') || q('aside'));
    const sbEl = sbFirstEl || sbFallbackEl;
    const colEl = q('[data-testid="autoscroll-viewport"] > div.mx-auto.w-full') || convInput;
    const ovEl = q('[data-testid="overview-panel-host-sibling"]') || q('[data-ag-cs-overview-shell="1"]');
    const homeModeAttr = doc.documentElement?.getAttribute?.('data-ag-prism-mode') === 'home';
    const sidebarCollapsed = doc.documentElement?.getAttribute?.('data-ag-cs-sidebar-collapsed') === '1';

    const rectCache = new Map();
    const readRect = (el) => {
      if (!el || typeof el.getBoundingClientRect !== 'function') return null;
      if (rectCache.has(el)) return rectCache.get(el);
      let res = null;
      try {
        const r = el.getBoundingClientRect();
        if (r && Number.isFinite(r.width) && Number.isFinite(r.height)) res = r;
      } catch {}
      rectCache.set(el, res);
      return res;
    };

    const convRect = readRect(convSeat);
    const auxFirstRect = readRect(auxSplit.first);
    const convViewRect = convView && !convView.hidden && convView.style?.display !== 'none' ? readRect(convView) : null;
    const convScrollRect = convScroll && !convScroll.hidden && convScroll.style?.display !== 'none' ? readRect(convScroll) : null;
    const convInputRect = convInput && !convInput.hidden && convInput.style?.display !== 'none' ? readRect(convInput) : null;
    const homeMarkerRect = homeMarkerEl && !homeMarkerEl.hidden && homeMarkerEl.style?.display !== 'none' ? readRect(homeMarkerEl) : null;
    const auxTargetRect = readRect(auxTargetEl);
    const sbFirstRect = readRect(sbFirstEl);
    const sbRect = sbFirstRect || readRect(sbFallbackEl);
    const colRect = readRect(colEl);
    const ovRect = readRect(ovEl);

    const isVisibleWithRect = (el, r) => {
      if (!el || el.hidden || el.style?.display === 'none') return false;
      return !r || (r.width > 40 && r.height > 40);
    };

    // Phase 2 (Pure Geometry Computation)
    const pathname = String((win && win.location && win.location.pathname) || '');
    const isConvRoute = /^\/c\//.test(pathname);
    const hasConvView = Boolean(
      isConvRoute ||
        isVisibleWithRect(convSeat, convRect) ||
        isVisibleWithRect(convView, convViewRect) ||
        isVisibleWithRect(convScroll, convScrollRect) ||
        isVisibleWithRect(convInput, convInputRect)
    );
    let scene = 'conv';
    if (!hasConvView && (isVisibleWithRect(homeMarkerEl, homeMarkerRect) || homeModeAttr)) {
      scene = 'home';
    }

    const auxRightOpen = Boolean(
      auxTargetRect &&
        auxTargetRect.width > 40 &&
        Number.isFinite(auxTargetRect.left) &&
        auxTargetRect.left < vw - 20
    );

    let plaqueLeft = sidebarCollapsed ? 68 : 272;
    if (sbRect && Number.isFinite(sbRect.right) && sbRect.width > 0 && sbRect.right > 0 && sbRect.right < vw * 0.65) {
      plaqueLeft = Math.round(clampNum(sbRect.right + 16, 20, Math.max(68, vw - 316), sidebarCollapsed ? 68 : 272));
    } else if (sbRect && sbRect.width === 0) {
      plaqueLeft = sidebarCollapsed ? 68 : 20;
    }

    const fallbackSeatLeft = sbRect && sbRect.right > 0 && sbRect.right < vw * 0.65 ? sbRect.right : (sidebarCollapsed ? 52 : 257);
    const seatBox = convRect && convRect.width > 200 ? convRect : (auxFirstRect && auxFirstRect.width > 200 ? auxFirstRect : null);
    const seatL = seatBox ? seatBox.left : fallbackSeatLeft;
    const seatT = convRect && convRect.height > 200 ? convRect.top : 70;
    const seatW = seatBox
      ? seatBox.width
      : Math.max(320, vw - fallbackSeatLeft - (auxRightOpen && auxTargetRect ? auxTargetRect.width : 0));
    const seatH = convRect && convRect.height > 200 ? convRect.height : Math.max(320, vh - 70);
    const narrow = seatW < 920;

    let colLeft = Math.max(24, Math.min(140, (seatW - 768) * 0.22));
    let colWidth = Math.min(768, Math.max(320, seatW - 48));
    if (colRect && colRect.width >= 300 && colRect.width <= seatW) {
      colLeft = clampNum(colRect.left - seatL, 0, Math.max(0, seatW - colRect.width), colLeft);
      colWidth = colRect.width;
    }
    const colRight = Math.min(seatW, colLeft + colWidth);

    const apL = Math.round(colRight + 24);
    const apR = Math.round(seatW - 18);
    let apT = 18;
    if (ovRect && ovRect.width > 40 && ovRect.height > 40 && ovRect.right > seatL + colRight - 40) {
      apT = Math.max(18, Math.round(ovRect.bottom - seatT + 16));
    }
    const apB = Math.round(seatH - 18);
    const apW = Math.max(0, apR - apL);
    const apH = Math.max(0, apB - apT);
    const apRight = !narrow && apW >= 140 && apH >= 160;

    const sbW = sbRect && sbRect.width > 40 ? sbRect.width : (sidebarCollapsed ? 52 : 256);
    const sbH = sbRect && sbRect.height > 200 ? sbRect.height : Math.max(320, vh - 30);
    const sbApH = Math.round(clampNum(sbH * 0.13, 88, 132, 108));
    const sbApB = Math.round(sbH - 14);
    const sbApT = Math.max(120, sbApB - sbApH);
    const apSide = !sidebarCollapsed && sbW >= 160 && sbH >= 380;

    // Phase 3 (Observer Sync after all DOM reads complete)
    if (observerCtx && observerCtx.resizeObserver && observerCtx.observedResizeNodes && observerCtx.enabled) {
      const ro = observerCtx.resizeObserver;
      const set = observerCtx.observedResizeNodes;
      const wantNodes = [doc.body, auxSplit.first, auxSplit.last, convSeat, sidePanelEl, ovEl, sbEl].filter(Boolean);
      for (const oldNode of [...set]) {
        if (!oldNode.isConnected) {
          try { ro.unobserve?.(oldNode); } catch {}
          set.delete(oldNode);
        }
      }
      for (const n of wantNodes) {
        if (!set.has(n)) {
          try {
            ro.observe(n);
            set.add(n);
          } catch {}
        }
      }
    }

    const convInputTop = convInputRect && Number.isFinite(convInputRect.top) ? Math.round(convInputRect.top) : 0;
    const convInputHeight = convInputRect && Number.isFinite(convInputRect.height) ? Math.round(convInputRect.height) : 0;
    const metrics = {
      scene,
      narrow,
      seatLeft: seatL,
      seatTop: seatT,
      seatWidth: seatW,
      seatHeight: seatH,
      colLeft,
      colRight,
      colWidth,
      apRight,
      apL,
      apT,
      apR,
      apB,
      apW,
      apH,
      apSide,
      sbApT,
      sbApB,
      sbApH,
      plaqueLeft,
      convInputTop,
      convInputHeight,
    };
    if (observerCtx && observerCtx.prevMetrics) {
      Object.defineProperty(metrics, '_changed', {
        value: haveLayoutMetricsChanged(observerCtx.prevMetrics, metrics),
        enumerable: false,
        configurable: true,
      });
    }
    return metrics;
  }

  const HOLE_SEL = '[data-browser-hole]:not([data-browser-hole="false"])';
  const HOLE_LAYOUT_SELS = [
    '[data-testid="aux-pane-split"]',
    '[data-testid="sidebar-split"]',
    '[data-testid="aux-pane-split"]>div:first-child',
    '[data-testid="aux-pane-split"]>div:last-child',
    '[data-testid="sidebar-split"]>div:first-child',
    '[data-side-panel-strip]',
    '[data-side-panel-body]',
  ];
  const HOLE_RETRY_MS = [32, 90, 200];

  function measureBrowserHoleCutout(doc, win) {
    const b = doc && doc.body;
    if (!b || typeof b.getAttribute !== 'function') return { mode: 'none', nodes: [], clipPath: '', sig: '' };
    if (b.getAttribute('data-has-drawer-browser-hole') === 'true') return { mode: 'full', nodes: [], clipPath: '', sig: 'full:drawer' };
    if (b.getAttribute('data-has-browser-hole') !== 'true') return { mode: 'none', nodes: [], clipPath: '', sig: '' };
    const vw = Math.max(0, Number(win && win.innerWidth) || 0);
    const vh = Math.max(0, Number(win && win.innerHeight) || 0);
    const raw = doc.querySelectorAll ? doc.querySelectorAll(HOLE_SEL) : null;
    if (!raw || !raw.length || vw < 64 || vh < 64) return { mode: 'full', nodes: [], clipPath: '', sig: 'full:empty' };
    const nodes = [];
    const rects = [];
    let covered = 0;
    for (let i = 0; i < raw.length; i++) {
      const el = raw[i];
      if (!el || typeof el.getBoundingClientRect !== 'function') continue;
      const r = el.getBoundingClientRect();
      if (!r || !Number.isFinite(r.width) || !Number.isFinite(r.height)) continue;
      const l = Math.max(0, Math.min(vw, Math.floor(r.left)));
      const t = Math.max(0, Math.min(vh, Math.floor(r.top)));
      const ri = Math.max(0, Math.min(vw, Math.ceil(r.right)));
      const bt = Math.max(0, Math.min(vh, Math.ceil(r.bottom)));
      if (ri - l < 8 || bt - t < 8) continue;
      nodes.push(el);
      rects.push([l, t, ri, bt]);
      covered += (ri - l) * (bt - t);
    }
    if (!rects.length) return { mode: 'full', nodes: [], clipPath: '', sig: 'full:zero' };
    if (covered >= vw * vh * 0.96) return { mode: 'full', nodes, clipPath: '', sig: 'full:cover' };
    rects.sort((a, b2) => a[0] - b2[0] || a[1] - b2[1]);
    const pts = ['0px 0px'];
    for (let i = 0; i < rects.length; i++) {
      const [l, t, ri, bt] = rects[i];
      pts.push(`${l}px 0px`, `${l}px ${t}px`, `${l}px ${bt}px`, `${ri}px ${bt}px`, `${ri}px ${t}px`, `${l}px ${t}px`, `${l}px 0px`);
    }
    pts.push('100% 0px', '100% 100%', '0px 100%');
    return {
      mode: 'cutout',
      nodes,
      clipPath: `polygon(evenodd, ${pts.join(', ')})`,
      sig: `cutout:${vw}x${vh}:${rects.map((x) => x.join(',')).join('|')}`,
    };
  }

  const HOLE_STYLE_ID = 'ag-prism-wp-hole-css';
  const HOLE_CLEAR_ATTR = 'data-ag-wp-cutout-clear';
  const HOLE_BAR_ATTR = 'data-ag-wp-cutout-bar';
  const HOLE_CLEAR_SEEDS = [
    '[data-testid="aux-pane-split"]>div:first-child',
    '[data-main-content-header="true"]',
    '[data-main-content-body]',
    '[data-testid="overview-panel-host"]',
    '[data-testid="overview-panel-host-sibling"]',
    '[data-ag-cs-conv-seat="1"]',
    '[data-testid="conversation-view"]',
    '[data-ag-cs-vp-wrap="1"]',
    '[data-testid="autoscroll-viewport"]',
    '[data-testid="agent-input-box"]',
    '.agy-home',
    '[data-ag-cs-home-sheet="1"]',
  ];
  const HOLE_SKIP_STOP_SEL = '[data-testid="autoscroll-viewport"],[data-testid="agent-input-box"],[data-ag-cs-overview-shell="1"],.ag-cs-home-panel,[role="dialog"],[role="menu"],[role="listbox"],.agy-overlay,.surface-composer-card,.surface-glass,[data-testid="user-message-bubble"],.agy-user-bubble,[data-testid="artifact-card"],[data-testid="bubble-artifact-card"],.artifact-card,[data-testid="step-plan-card"],[data-testid="step-plan"],[data-testid="running-items-panel"],pre,button,[role="button"]';
  const HOLE_CUTOUT_CSS =
    'html[data-ag-wp-live][data-ag-wp-live][data-ag-wp-live][data-ag-wp-live][data-ag-wp-live][data-ag-wp-live][data-ag-wp-live][data-ag-prism-wallpaper-hole="cutout"]>body{' +
    '& #ag-prism-wallpaper-root{background:var(--background,#0B0B0E)!important}' +
    '& :is([data-has-browser-hole="true"],.browser-hole-ancestor,[data-browser-hole]:not([data-browser-hole="false"])){background:#0000!important;background-color:#0000!important;background-image:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' +
    '& [data-ag-wp-cutout-clear="1"]{background:#0000!important;background-color:#0000!important;background-image:none!important}' +
    '& :is([data-testid="aux-pane-split"]>div:last-child[data-has-browser-hole="true"] [data-side-panel-strip]:not([data-has-browser-hole="true"]),[data-ag-wp-cutout-bar="1"]){background:rgba(var(--ag-wp-glass-rgb,22,26,36),var(--ag-wp-glass-aux-a,.54))!important;background-image:none!important}' +
    '}';

  function isOpaqueBgColor(bg) {
    const s = String(bg || '').trim().toLowerCase();
    if (!s || s === 'transparent' || s === 'none') return false;
    if ((!s.startsWith('rgb(') && !s.startsWith('rgba(')) || !s.endsWith(')')) return false;
    const inner = s.slice(s.indexOf('(') + 1, -1).trim();
    if (!inner) return false;
    const parts = inner.split(/[\s,/]+/);
    if (parts.length < 3 || parts.length > 4) return false;
    for (let i = 0; i < 3; i++) {
      const ch = parts[i].endsWith('%') ? Number(parts[i].slice(0, -1)) : Number(parts[i]);
      if (!Number.isFinite(ch)) return false;
    }
    if (parts.length === 3) return true;
    const raw = parts[3];
    const a = raw.endsWith('%') ? Number(raw.slice(0, -1)) / 100 : Number(raw);
    return Number.isFinite(a) && a >= 0.85;
  }

  function createHoleCutoutTracker(ctx) {
    const { win, doc, rt, onResync, isRawHole } = ctx;
    const isFn = (v) => typeof v === 'function';
    const matchSel = (el, sel) => { try { return Boolean(el && isFn(el.matches) && el.matches(sel)); } catch { return false; } };
    const syncAttrSet = (setKey, attr, want) => {
      let cur = rt[setKey];
      if (!cur) { cur = new Set(); rt[setKey] = cur; }
      for (const el of cur) {
        if (!want || !want.has(el)) { try { el.removeAttribute?.(attr); } catch {} cur.delete(el); }
      }
      if (!want) return;
      for (const el of want) {
        if (!cur.has(el)) { try { el.setAttribute?.(attr, '1'); cur.add(el); } catch {} }
        else if (isFn(el.getAttribute) && el.getAttribute(attr) !== '1') { try { el.setAttribute?.(attr, '1'); } catch {} }
      }
    };
    const clearAllMarks = () => {
      syncAttrSet('holeClearNodes', HOLE_CLEAR_ATTR, null);
      syncAttrSet('holeBarNodes', HOLE_BAR_ATTR, null);
      if (doc && isFn(doc.querySelectorAll)) {
        try {
          for (const el of doc.querySelectorAll(`[${HOLE_CLEAR_ATTR}]`)) el.removeAttribute?.(HOLE_CLEAR_ATTR);
          for (const el of doc.querySelectorAll(`[${HOLE_BAR_ATTR}]`)) el.removeAttribute?.(HOLE_BAR_ATTR);
        } catch {}
      }
    };
    const syncClearMarks = (active, holeNodes) => {
      if (!active || !doc) { clearAllMarks(); return; }
      const wantClear = new Set();
      const wantBar = new Set();
      const sbSplit = getSplitChildDivs(doc, 'sidebar-split');
      const auxSplit = getSplitChildDivs(doc, 'aux-pane-split');
      const sbFirst = sbSplit.first;
      const auxFirst = auxSplit.first;
      const auxLast = auxSplit.last;
      const isForbidden = (el) => !el || el === doc.body || el === doc.documentElement || el === sbFirst || el === auxLast ||
        (el.getAttribute && (el.getAttribute('data-testid') === 'title-menu-bar' || el.getAttribute('data-has-browser-hole') === 'true' || el.getAttribute('data-ag-owned') === '1'));

      // 1) Ancestor walk from conversation/home/header seeds up to body (never touches sidebar or titlebar)
      if (isFn(doc.querySelectorAll)) {
        for (let i = 0; i < HOLE_CLEAR_SEEDS.length; i++) {
          let list = null;
          try { list = doc.querySelectorAll(HOLE_CLEAR_SEEDS[i]); } catch {}
          if (!list || !list.length) continue;
          for (let j = 0; j < list.length; j++) {
            let cur = list[j];
            let hops = 0;
            while (cur && cur !== doc.body && cur !== doc.documentElement && hops < 24) {
              hops += 1;
              if (cur === sbFirst || cur === auxLast) break;
              if (auxLast && isFn(auxLast.contains) && auxLast.contains(cur)) break;
              if (sbFirst && isFn(sbFirst.contains) && sbFirst.contains(cur)) break;
              if (!isForbidden(cur)) wantClear.add(cur);
              cur = cur.parentElement;
            }
          }
        }
      }

      // 2) Shallow structural sweep inside middle pane for any opaque wrapper (depth <= 9, never enters scroll/composer/cards)
      const gcs = win && isFn(win.getComputedStyle) ? win.getComputedStyle.bind(win) : null;
      const sweepRoot = auxFirst || (doc.querySelector ? doc.querySelector('[data-main-content-body]') : null);
      if (sweepRoot && gcs) {
        const prevCleared = rt.holeClearNodes;
        const queue = [[sweepRoot, 0]];
        let visited = 0;
        while (queue.length && visited < 80) {
          const [el, depth] = queue.shift();
          visited += 1;
          if (!el || isForbidden(el)) continue;
          const tag = String(el.tagName || '').toUpperCase();
          if (tag && tag !== 'DIV' && tag !== 'SECTION' && tag !== 'MAIN' && tag !== 'HEADER') continue;
          const stopHere = matchSel(el, HOLE_SKIP_STOP_SEL);
          if (!stopHere && !wantClear.has(el)) {
            if (prevCleared && prevCleared.has(el)) {
              wantClear.add(el);
            } else if (isFn(el.getBoundingClientRect)) {
              const r = el.getBoundingClientRect();
              if (r && ((r.width >= 160 && r.height >= 120) || (r.width >= 240 && r.height >= 28))) {
                try {
                  if (isOpaqueBgColor(gcs(el)?.backgroundColor)) wantClear.add(el);
                } catch {}
              }
            }
          }
          if (!stopHere && depth < 9 && el.children && el.children.length) {
            for (let i = 0; i < el.children.length; i++) queue.push([el.children[i], depth + 1]);
          }
        }
      }

      // 3) Browser address/nav toolbar directly above [data-browser-hole] inside aux pane
      if (Array.isArray(holeNodes)) {
        const sideBody = doc.querySelector ? doc.querySelector('[data-side-panel-body]') : null;
        for (let i = 0; i < holeNodes.length; i++) {
          let cur = holeNodes[i];
          let hops = 0;
          while (cur && cur !== auxLast && cur !== doc.body && hops < 8) {
            hops += 1;
            const prev = cur.previousElementSibling;
            if (prev && prev.getAttribute?.('data-has-browser-hole') !== 'true' && !prev.hasAttribute?.('data-browser-hole') && isFn(prev.getBoundingClientRect)) {
              const pr = prev.getBoundingClientRect();
              if (pr && pr.width >= 120 && pr.height >= 20 && pr.height <= 68) wantBar.add(prev);
            }
            if (cur === sideBody) break;
            cur = cur.parentElement;
          }
        }
      }

      syncAttrSet('holeClearNodes', HOLE_CLEAR_ATTR, wantClear);
      syncAttrSet('holeBarNodes', HOLE_BAR_ATTR, wantBar);
    };
    const syncStyle = (active) => {
      if (!doc) return;
      const ex = doc.getElementById ? doc.getElementById(HOLE_STYLE_ID) : null;
      if (!active) { if (ex) { try { ex.remove(); } catch {} } return; }
      if (ex) { if (ex.textContent !== HOLE_CUTOUT_CSS) ex.textContent = HOLE_CUTOUT_CSS; return; }
      if (!doc.head || !isFn(doc.createElement)) return;
      const st = doc.createElement('style');
      st.id = HOLE_STYLE_ID;
      if (isFn(st.setAttribute)) { st.setAttribute('data-ag-owned', '1'); st.setAttribute('translate', 'no'); }
      st.textContent = HOLE_CUTOUT_CSS;
      doc.head.appendChild(st);
    };
    const cancelRaf = (k) => {
      if (!rt[k]) return;
      try { (win.cancelAnimationFrame || (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null))?.(rt[k]); } catch {}
      rt[k] = 0;
    };
    const clearFollowup = () => {
      if (rt.holeFollowupTimer) { try { clearTimeout(rt.holeFollowupTimer); } catch {} rt.holeFollowupTimer = null; }
      cancelRaf('holeFollowupRafId');
      rt.holeFollowupStep = 0;
    };
    const stop = () => {
      cancelRaf('holeSyncRafId');
      clearFollowup();
      clearAllMarks();
      rt.holeClearActive = false;
      rt.lastHoleSweepAt = 0;
      rt.lastHoleConvEl = null;
      syncStyle(false);
      if (rt.holeResizeObserver) { try { rt.holeResizeObserver.disconnect(); } catch {} rt.holeResizeObserver = null; }
      if (rt.holeObservedNodes) rt.holeObservedNodes.clear();
    };
    const applyClip = (clipPath, sig, holeNodes) => {
      const on = Boolean(clipPath);
      syncStyle(on);
      const now = win?.Date?.now ? win.Date.now() : Date.now();
      const curConv = on && doc?.querySelector ? (doc.querySelector('[data-testid="conversation-view"]') || doc.querySelector('.agy-home') || null) : null;
      if (!on || !rt.holeClearActive || curConv !== rt.lastHoleConvEl || (now - (rt.lastHoleSweepAt || 0)) >= 240) {
        syncClearMarks(on, holeNodes);
        rt.holeClearActive = on;
        rt.lastHoleConvEl = curConv;
        rt.lastHoleSweepAt = on ? now : 0;
      }
      const nextSig = clipPath ? String(sig || clipPath) : '';
      if (rt.lastHoleClipSig === nextSig && (!rt.rootEl || !rt.rootEl.style || (clipPath ? rt.rootEl.style.clipPath === clipPath : !rt.rootEl.style.clipPath))) return;
      rt.lastHoleClipSig = nextSig;
      const st = rt.rootEl && rt.rootEl.style;
      if (!st) return;
      st.clipPath = clipPath || '';
      st.webkitClipPath = clipPath || '';
    };
    const scheduleSync = () => {
      if (rt.destroyed || !rt.state.enabled || rt.holeSyncRafId) return;
      const raf = win.requestAnimationFrame || (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
      const run = () => { rt.holeSyncRafId = 0; if (!rt.destroyed && rt.state.enabled) onResync(); };
      if (isFn(raf)) rt.holeSyncRafId = raf(run);
      else run();
    };
    const scheduleFollowup = () => {
      if (rt.destroyed || !rt.state.enabled || rt.holeFollowupTimer || rt.holeFollowupRafId) return;
      const step = rt.holeFollowupStep || 0;
      if (step > HOLE_RETRY_MS.length) return;
      rt.holeFollowupStep = step + 1;
      const retry = () => {
        rt.holeFollowupTimer = null;
        rt.holeFollowupRafId = 0;
        if (!rt.destroyed && rt.state.enabled && isRawHole()) onResync();
      };
      if (step === 0) {
        const raf = win.requestAnimationFrame || (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
        if (isFn(raf)) { rt.holeFollowupRafId = raf(retry); return; }
      }
      rt.holeFollowupTimer = setTimeout(retry, HOLE_RETRY_MS[Math.min(step, HOLE_RETRY_MS.length - 1)]);
    };
    const observe = (holeNodes) => {
      const RO = win.ResizeObserver || (typeof ResizeObserver === 'function' ? ResizeObserver : null);
      if (!isFn(RO)) return;
      if (!rt.holeObservedNodes) rt.holeObservedNodes = new Set();
      if (!rt.holeResizeObserver) {
        try { rt.holeResizeObserver = new RO(() => scheduleSync()); } catch { rt.holeResizeObserver = null; return; }
      }
      const want = new Set();
      if (doc.body) want.add(doc.body);
      for (let i = 0; i < holeNodes.length; i++) if (holeNodes[i]) want.add(holeNodes[i]);
      if (doc.querySelector) {
        for (let i = 0; i < HOLE_LAYOUT_SELS.length; i++) {
          const el = doc.querySelector(HOLE_LAYOUT_SELS[i]);
          if (el) want.add(el);
        }
      }
      for (const n of rt.holeObservedNodes) {
        if (!want.has(n)) { try { rt.holeResizeObserver.unobserve(n); } catch {} rt.holeObservedNodes.delete(n); }
      }
      for (const n of want) {
        if (!rt.holeObservedNodes.has(n)) { try { rt.holeResizeObserver.observe(n); rt.holeObservedNodes.add(n); } catch {} }
      }
    };
    return { measure: () => measureBrowserHoleCutout(doc, win), applyClip, observe, scheduleFollowup, clearFollowup, stop };
  }

  const exported = {
    createDefaultLayoutMetrics,
    getSplitChildDivs,
    haveLayoutMetricsChanged,
    measureLayoutMetrics,
    measureBrowserHoleCutout,
    createHoleCutoutTracker,
  };

  G.__agPrismWpOpticsLayout = exported;
  if (typeof window !== 'undefined') {
    window.__agPrismWpOpticsLayout = exported;
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
