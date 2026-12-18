// Obsidian Prism -- Ch27 S3 Anti-Frustration UX (vendor/codex-flow/codex-flow-antifrustration.js)
// #267 scroll-up lock & LRU reading pos | #269 queued recall-edit & safe permission folding |
// #266 side-question/subagent outline, cross-pane quote & approval badge | #270 2500ms chime/notification cooldown.
// Pure DOM APIs only, SVG setAttribute('class', ...), pure ASCII CSS, 0 :has(), 100% --ag-prism-*, 11 locales (0 CJK in non-CJK).
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const STYLE_ID = 'ag-prism-antifrustration-css';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SCROLL_LOCK_DIST_PX = 96;
  const SCROLL_UNLOCK_DIST_PX = 48;
  const SWITCH_GUARD_MS = 450;
  const LRU_MAX = 48;
  const DEFAULT_COOLDOWN_MS = 2500;
  const PERM_LONG_TEXT = 72;
  const PERM_LIST_MAX = 3;
  const PERM_CARD_SEL = '[data-testid="inline-permission-card"],[data-testid="computer-confirmation-card"],[data-testid="computer-permissions-card"]';
  const SIDE_PANE_SEL = '[data-testid="side-question-panel"],[data-testid="subagent-tab-conversation"]';
  const OVERLAY_BAR_SEL = '[data-testid="overlay-scrollbar"]', OVERLAY_THUMB_SEL = '[data-testid="overlay-scrollbar-thumb"]';
  const NO_TR = 'translate:no,data-no-translate:true,data-ag-localization-skip:true,data-agy-no-translate:true,data-antigravity-zh-skip:1,data-ag-no-i18n:1,data-agi18n-ignore:true,data-ag-owned:1'.split(',').map((s) => s.split(':'));
  const SUPPORTED_LOCALES = Object.freeze(['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);

  const I18N = Object.freeze({
    'zh-CN': { newOutput: '有新输出', recallEdit: '撤回并编辑', expandDetails: '展开详情 ({n})', collapseDetails: '收起详情', outline: '大纲', quoteToMain: '引用到主对话', pendingApproval: '待审批', emptyOutline: '暂无节点', turnItem: '节点 {n}' },
    'zh-TW': { newOutput: '有新輸出', recallEdit: '撤回並編輯', expandDetails: '展開詳情 ({n})', collapseDetails: '收合詳情', outline: '大綱', quoteToMain: '引用至主對話', pendingApproval: '待審批', emptyOutline: '暫無節點', turnItem: '節點 {n}' },
    en: { newOutput: 'New output', recallEdit: 'Recall & edit', expandDetails: 'Expand details ({n})', collapseDetails: 'Collapse details', outline: 'Outline', quoteToMain: 'Quote to main chat', pendingApproval: 'Pending approval', emptyOutline: 'No sections yet', turnItem: 'Section {n}' },
    ja: { newOutput: '新しい出力', recallEdit: '取り消して編集', expandDetails: '詳細を展開 ({n})', collapseDetails: '詳細を折りたたむ', outline: 'アウトライン', quoteToMain: 'メイン会話へ引用', pendingApproval: '承認待ち', emptyOutline: '項目がありません', turnItem: '項目 {n}' },
    ko: { newOutput: '새 출력', recallEdit: '회수하여 편집', expandDetails: '세부 정보 펼치기 ({n})', collapseDetails: '세부 정보 접기', outline: '개요', quoteToMain: '메인 대화로 인용', pendingApproval: '승인 대기', emptyOutline: '항목 없음', turnItem: '항목 {n}' },
    es: { newOutput: 'Nueva salida', recallEdit: 'Recuperar y editar', expandDetails: 'Ver detalles ({n})', collapseDetails: 'Ocultar detalles', outline: 'Indice', quoteToMain: 'Citar en chat principal', pendingApproval: 'Aprobacion pendiente', emptyOutline: 'Sin secciones', turnItem: 'Seccion {n}' },
    fr: { newOutput: 'Nouvelle sortie', recallEdit: 'Rappeler et editer', expandDetails: 'Afficher details ({n})', collapseDetails: 'Masquer details', outline: 'Plan', quoteToMain: 'Citer dans le chat principal', pendingApproval: 'Approbation en attente', emptyOutline: 'Aucune section', turnItem: 'Section {n}' },
    de: { newOutput: 'Neue Ausgabe', recallEdit: 'Zurueckholen & bearbeiten', expandDetails: 'Details anzeigen ({n})', collapseDetails: 'Details ausblenden', outline: 'Gliederung', quoteToMain: 'In Hauptchat zitieren', pendingApproval: 'Freigabe ausstehend', emptyOutline: 'Keine Abschnitte', turnItem: 'Abschnitt {n}' },
    tr: { newOutput: 'Yeni cikti', recallEdit: 'Geri al ve duzenle', expandDetails: 'Detaylari ac ({n})', collapseDetails: 'Detaylari gizle', outline: 'Anahat', quoteToMain: 'Ana sohbete alintila', pendingApproval: 'Onay bekliyor', emptyOutline: 'Bolum yok', turnItem: 'Bolum {n}' },
    vi: { newOutput: 'Co ket qua moi', recallEdit: 'Thu hoi va sua', expandDetails: 'Mo rong chi tiet ({n})', collapseDetails: 'Thu gon chi tiet', outline: 'Muc luc', quoteToMain: 'Trich dan sang khung chinh', pendingApproval: 'Cho phe duyet', emptyOutline: 'Chua co muc nao', turnItem: 'Muc {n}' },
    'pt-BR': { newOutput: 'Nova saida', recallEdit: 'Recolher e editar', expandDetails: 'Expandir detalhes ({n})', collapseDetails: 'Recolher detalhes', outline: 'Sumario', quoteToMain: 'Citar no chat principal', pendingApproval: 'Aprovacao pendente', emptyOutline: 'Sem secoes', turnItem: 'Secao {n}' },
  });

  const ANTIFRUSTRATION_CSS = [
    '@keyframes ag-af-dot-pulse{0%,100%{opacity:.78;transform:scale(1);}50%{opacity:1;transform:scale(1.18);}}',
    'html[data-ag-cs-style]{',
    '& .ag-af-new-out-dot{position:absolute;top:-2px;right:-2px;width:6px;height:6px;border-radius:999px;background:var(--ag-prism-accent);box-shadow:0 0 0 1.5px var(--ag-prism-bg-popover);pointer-events:none;will-change:opacity,transform;animation:ag-af-dot-pulse 1.8s ease-in-out infinite;}',
    '&[data-ag-cs-motion="off"] .ag-af-new-out-dot{animation:none !important;}',
    '& .ag-af-recall-btn{appearance:none;width:22px;height:22px;padding:0;margin-right:4px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--ag-prism-text-muted);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:0 0 auto;transition:background-color .12s ease,color .12s ease,border-color .12s ease;&:hover{background:var(--ag-prism-bg-hover);color:var(--ag-prism-text-primary);border-color:var(--ag-prism-border-subtle);}}',
    '& .ag-af-perm-folded{max-height:54px !important;overflow:hidden !important;position:relative;}',
    '& .ag-af-perm-item-hidden{display:none !important;}',
    '& .ag-af-perm-toggle{appearance:none;margin-top:4px;padding:2px 8px;border:1px solid var(--ag-prism-border-subtle);border-radius:6px;background:var(--ag-prism-bg-elevated);color:var(--ag-prism-text-secondary);font:500 11px/1.4 var(--font-sans,system-ui,sans-serif);cursor:pointer;display:inline-flex;align-items:center;gap:4px;transition:background-color .12s ease,color .12s ease;&:hover{background:var(--ag-prism-bg-hover);color:var(--ag-prism-text-primary);}}',
    '& .ag-af-subagent-badge{display:inline-flex;align-items:center;justify-content:center;width:8px;height:8px;border-radius:999px;background:var(--ag-prism-status-warning);box-shadow:0 0 0 2px var(--ag-prism-bg-card);margin-left:5px;flex:0 0 auto;pointer-events:none;}',
    '}',
  ].join('\n');

  const isFn = (v) => typeof v === 'function';
  const markOwned = (el) => { if (isFn(el?.setAttribute)) for (let i = 0; i < NO_TR.length; i++) el.setAttribute(NO_TR[i][0], NO_TR[i][1]); return el; };

  function normalizeLang(raw, win) {
    let s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') s = String(win?.navigator?.language || 'en').toLowerCase().replace(/_/g, '-');
    if (s === 'yue' || s.startsWith('yue-')) return 'zh-CN';
    if (s.startsWith('zh')) return /tw|hk|mo|hant/.test(s) ? 'zh-TW' : 'zh-CN';
    for (const loc of ['ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi']) if (s.startsWith(loc)) return loc;
    return s.startsWith('pt') ? 'pt-BR' : 'en';
  }

  function t(lang, key, vars) {
    const loc = I18N[lang] ? lang : normalizeLang(lang);
    let out = (I18N[loc] || I18N.en)[key] || I18N.en[key] || key;
    if (vars) for (const k of Object.keys(vars)) out = out.split('{' + k + '}').join(String(vars[k]));
    return out;
  }

  function mkSvg(doc, paths, cls = '', sz = 13) {
    if (!isFn(doc?.createElementNS)) return doc.createElement('span');
    const svg = doc.createElementNS(SVG_NS, 'svg');
    if (cls) svg.setAttribute('class', cls);
    for (const [k, v] of [['width', sz], ['height', sz], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) {
      svg.setAttribute(k, String(v));
    }
    for (const d of paths) { const p = doc.createElementNS(SVG_NS, 'path'); p.setAttribute('d', d); svg.appendChild(p); }
    return svg;
  }

  function resolveCascadeId(win, doc) {
    const conv = doc?.querySelector?.('[data-testid="conversation-view"]');
    const attrId = conv?.getAttribute?.('data-cascade-id') || conv?.getAttribute?.('data-conversation-id');
    if (attrId) return String(attrId);
    const p = String(win?.location?.pathname || '');
    const m = p.match(/\/(?:conversations?|chat|c)\/([^/?#]+)/i);
    if (m && m[1]) return m[1];
    const q = String(win?.location?.search || '');
    const qm = q.match(/[?&](?:cascadeId|conversationId)=([^&]+)/i);
    if (qm && qm[1]) return qm[1];
    return '__default__';
  }

  function findMainComposer(win, doc) {
    const dom = win?.__agPrismComposerDraftsDom || G.__agPrismComposerDraftsDom;
    if (isFn(dom?.findComposer)) {
      const found = dom.findComposer(doc);
      const ed = found?.editor || found;
      if (ed && !ed.closest?.(SIDE_PANE_SEL)) return ed;
    }
    const cands = doc?.querySelectorAll?.('[data-testid="chat-input"] [contenteditable="true"], .surface-composer-card [contenteditable="true"], [data-lexical-editor="true"], textarea') || [];
    for (let i = 0; i < cands.length; i++) {
      if (!cands[i].closest?.(SIDE_PANE_SEL)) return cands[i];
    }
    return null;
  }

  function writeToMainComposer(win, doc, text, mode = 'append') {
    const clean = String(text || '').trim();
    if (!clean) return false;
    const ed = findMainComposer(win, doc);
    if (!ed) return false;
    const dom = win?.__agPrismComposerDraftsDom || G.__agPrismComposerDraftsDom;
    const sf = win?.__agPrismStrictInputFocus || G.__agPrismStrictInputFocus;
    try { sf?.allowReturnFocus?.(doc, ed, 320); } catch {}
    if (mode !== 'replace' && isFn(dom?.appendEditorPlainText)) {
      const ok = Boolean(dom.appendEditorPlainText(win, doc, ed, clean));
      try { ed.focus?.(); } catch {}
      return ok;
    }
    let prev = '';
    if (isFn(dom?.readEditorPlainText)) prev = String(dom.readEditorPlainText(ed) || '');
    else prev = String(typeof ed.value === 'string' ? ed.value : ed.textContent || '');
    const next = mode === 'replace' || !prev.trim() ? clean : prev.replace(/\s+$/, '') + '\n' + clean;
    if (isFn(dom?.writeEditorPlainText)) {
      const ok = Boolean(dom.writeEditorPlainText(win, doc, ed, next));
      try { ed.focus?.(); } catch {}
      return ok;
    }
    if (typeof ed.value === 'string') ed.value = next;
    else ed.textContent = next;
    try {
      const Ev = win?.Event || G.Event;
      if (isFn(Ev)) ed.dispatchEvent?.(new Ev('input', { bubbles: true }));
      ed.focus?.();
    } catch {}
    return true;
  }

  function isApprovalControl(node) {
    if (!node) return false;
    const tag = String(node.tagName || '').toUpperCase();
    if (tag === 'BUTTON' || node.getAttribute?.('role') === 'button') return true;
    const tid = String(node.getAttribute?.('data-testid') || '').toLowerCase();
    if (/(?:approve|allow|confirm|reject|deny|accept|proceed|cancel|always)/.test(tid)) return true;
    return Boolean(node.querySelector?.('button,[role="button"],[data-testid*="approve" i],[data-testid*="allow" i],[data-testid*="reject" i],[data-testid*="confirm" i]'));
  }

  function extractRowCleanText(row) {
    const out = [];
    const walk = (n) => {
      if (!n) return;
      if (n.nodeType === 3) { const s = String(n.nodeValue || '').trim(); if (s) out.push(s); return; }
      const tag = String(n.tagName || '').toUpperCase();
      if (tag === 'BUTTON' || tag === 'SVG' || n.getAttribute?.('data-ag-owned') === '1' || n.getAttribute?.('role') === 'button') return;
      if (n.children && n.children.length) {
        if (n._text && typeof n._text === 'string' && n._text.trim()) out.push(n._text.trim());
        for (let i = 0; i < n.children.length; i++) walk(n.children[i]);
      } else {
        const s = String(n.textContent || '').trim();
        if (s) out.push(s);
      }
    };
    walk(row);
    return out.join(' ').replace(/\s+/g, ' ').trim();
  }

  function isShortAmbientChime(mediaEl) {
    if (!mediaEl) return false;
    const tag = String(mediaEl.tagName || '').toUpperCase();
    if (tag === 'VIDEO') return false;
    if (mediaEl.controls || mediaEl.hasAttribute?.('controls')) return false;
    if (mediaEl.loop || mediaEl.hasAttribute?.('loop')) return false;
    const dur = Number(mediaEl.duration);
    if (Number.isFinite(dur) && dur > 4) return false;
    return true;
  }

  const TOP_BTN_RE = /(?:scroll\s*to\s*top|back\s*to\s*top|顶部|頂部|先頭|맨\s*위|arriba|haut|oben|yukari|len\s*dau|topo)/i;
  function isScrollTopBtn(el) {
    if (!el) return false;
    const cls = typeof el.className === 'string' ? el.className : String(el.getAttribute?.('class') || '');
    if (el.classList?.contains?.('bottom-4') || /\bbottom-\d+\b/.test(cls)) return false;
    if (el.classList?.contains?.('top-4') || /\btop-\d+\b/.test(cls)) return true;
    const meta = `${el.getAttribute?.('aria-label') || ''} ${el.getAttribute?.('title') || ''} ${el.getAttribute?.('data-testid') || ''}`;
    if (TOP_BTN_RE.test(meta) || (el.style?.top && !el.style?.bottom)) return true;
    const pd = el.querySelector?.('path')?.getAttribute?.('d') || '';
    return Boolean(pd && pd.includes('L480-780') && !pd.includes('L480-180'));
  }

  function createAntiFrustrationController(opts = {}) {
    const win = opts.win || (typeof window !== 'undefined' ? window : G);
    const doc = opts.doc || win?.document || (typeof document !== 'undefined' ? document : null);
    const getLang = isFn(opts.getLang) ? opts.getLang : () => 'en';
    const cooldownMs = Math.max(200, Number(opts.cooldownMs) || DEFAULT_COOLDOWN_MS);
    const nowFn = isFn(opts.now) ? opts.now : () => Date.now();
    const tr = (k, v) => t(getLang(), k, v);

    const foldedNodes = new Set();
    let dead = false, styleEl = null, dotEl = null;
    // #267 state
    const lru = new Map();
    let curVp = null, curCid = '', locked = false, lockedTop = 0, lastTop = 0, lastScrollH = 0, lastDist = 0;
    let pendingTopShiftH = 0, pendingTopShiftTs = 0;
    let userScrollDownTs = 0, userScrollUpTs = -1e12, userPtrDownTs = 0, lastSwitchAt = -1e12, hasScrollSample = false;
    let restoringScroll = false, hasNewOutput = false, restoreRaf = 0, ptrHeld = false;
    const vpUnsubs = [];
    // #270 state
    let lastChimeAt = -1e12, lastNotifyAt = -1e12, suppressedChimes = 0, suppressedNotifies = 0;
    let origMediaPlay = null, wrappedMediaPlay = null, mediaProto = null;
    let origNotification = null, wrappedNotification = null;
    const activePopCloses = [];

    function ensureStyle() {
      if (dead || !doc?.createElement) return null;
      let st = isFn(doc.getElementById) ? doc.getElementById(STYLE_ID) : null;
      if (!st) {
        st = markOwned(doc.createElement('style'));
        st.id = STYLE_ID;
        st.textContent = ANTIFRUSTRATION_CSS;
        (doc.head || doc.documentElement || doc.body)?.appendChild?.(st);
      } else if (st.textContent !== ANTIFRUSTRATION_CSS) st.textContent = ANTIFRUSTRATION_CSS;
      return (styleEl = st);
    }

    function lruSet(cid, val) {
      if (!cid) return;
      if (lru.has(cid)) lru.delete(cid);
      lru.set(cid, { ...val, ts: nowFn() });
      while (lru.size > LRU_MAX) lru.delete(lru.keys().next().value);
    }

    const distFromBottom = (vp) => Math.max(0, (Number(vp?.scrollHeight) || 0) - (Number(vp?.scrollTop) || 0) - (Number(vp?.clientHeight) || 0));
    const isActiveStreaming = () => Boolean(doc?.querySelector?.('[data-testid="status-loading-spinner"], [data-ag-turn-running="1"]'));

    function consumeTopPrependShift(sh, top, dist) {
      const rawDH = sh - lastScrollH;
      const pendingDH = (nowFn() - pendingTopShiftTs < 800) ? pendingTopShiftH : 0;
      const dH = rawDH > 8 ? rawDH : pendingDH;
      const dTop = top - lockedTop;
      if (dH > 8 && dTop > 0 && Math.abs(dTop - dH) <= Math.max(120, dH * 0.2) && dist > SCROLL_UNLOCK_DIST_PX && lastDist > SCROLL_UNLOCK_DIST_PX) {
        lockedTop = top;
        lastTop = top;
        lastScrollH = sh;
        lastDist = dist;
        pendingTopShiftH = 0;
        hasNewOutput = false;
        lruSet(curCid, { scrollTop: top, locked: true });
        updateNewOutputDot();
        return true;
      }
      return false;
    }

    function findBottomBtn() {
      const list = doc?.querySelectorAll?.('.agy-scroll-bottom,[data-testid="scroll-to-bottom-button"]') || [];
      let fallback = null;
      for (let i = 0; i < list.length; i++) {
        const el = list[i];
        if (!el || isScrollTopBtn(el)) continue;
        const cls = typeof el.className === 'string' ? el.className : String(el.getAttribute?.('class') || '');
        if (el.classList?.contains?.('bottom-4') || /\bbottom-\d+\b/.test(cls) || el.getAttribute?.('data-testid') === 'scroll-to-bottom-button') return el;
        fallback = el;
      }
      return fallback;
    }

    function updateNewOutputDot() {
      if (dead || !doc) return;
      const show = Boolean(locked && hasNewOutput && curVp);
      const scrollBtn = show ? findBottomBtn() : null;
      if (!show || !scrollBtn) {
        try { dotEl?.remove?.(); } catch {}
        try { doc.querySelectorAll?.('.ag-af-new-out-dot')?.forEach?.((n) => n.remove()); } catch {}
        dotEl = null;
        return;
      }
      try { doc.querySelectorAll?.('.ag-af-new-out-dot')?.forEach?.((n) => { if (n !== dotEl || n.parentNode !== scrollBtn) n.remove(); }); } catch {}
      if (!dotEl || dotEl.isConnected === false || dotEl.parentNode !== scrollBtn) {
        try { dotEl?.remove?.(); } catch {}
        dotEl = markOwned(doc.createElement('span'));
        dotEl.className = 'ag-af-new-out-dot';
        dotEl.setAttribute('aria-hidden', 'true');
        if (scrollBtn.style && (!scrollBtn.style.position || scrollBtn.style.position === 'static')) {
          try { if (win?.getComputedStyle?.(scrollBtn)?.position === 'static') scrollBtn.style.position = 'relative'; } catch {}
        }
        scrollBtn.appendChild(dotEl);
      }
      dotEl.setAttribute('title', tr('newOutput'));
    }

    function unbindViewport() {
      while (vpUnsubs.length) try { vpUnsubs.pop()(); } catch {}
      ptrHeld = false;
      curVp = null;
    }

    function onViewportWheel(ev) {
      if (dead || !curVp) return;
      const dy = Number(ev?.deltaY) || 0;
      const tNow = nowFn();
      if (dy > 0) userScrollDownTs = tNow;
      else if (dy < 0) {
        userScrollUpTs = tNow;
        const top = Number(curVp.scrollTop) || 0;
        const dist = distFromBottom(curVp);
        if (dist > SCROLL_LOCK_DIST_PX && !(top === 0 && (!hasScrollSample || (tNow - lastSwitchAt) < SWITCH_GUARD_MS))) {
          locked = true; lockedTop = top;
          lastTop = top; lastScrollH = Number(curVp.scrollHeight) || 0; lastDist = dist; hasScrollSample = true;
          if (top > 0) lruSet(curCid, { scrollTop: top, locked: true });
          else lru.delete(curCid);
        }
      }
    }

    function onViewportPointerDown() {
      if (dead) return;
      userPtrDownTs = nowFn();
      if (curVp && !locked) { lastTop = Number(curVp.scrollTop) || 0; hasScrollSample = true; }
    }

    function onViewportScroll() {
      if (dead || !curVp || restoringScroll) return;
      const tNow = nowFn();
      const top = Number(curVp.scrollTop) || 0;
      const sh = Number(curVp.scrollHeight) || 0;
      const dist = distFromBottom(curVp);
      if (curCid && resolveCascadeId(win, doc) !== curCid) {
        lastSwitchAt = tNow; hasScrollSample = false;
        lastTop = top; lastScrollH = sh; lastDist = dist;
        return;
      }
      const userDriving = ptrHeld || (tNow - userScrollDownTs < 400) || (tNow - userPtrDownTs < 1500);
      if (locked) {
        if (!userDriving && top > lockedTop + 24) {
          if (consumeTopPrependShift(sh, top, dist)) return;
          restoringScroll = true;
          try { curVp.scrollTop = lockedTop; } finally { restoringScroll = false; }
          hasNewOutput = true;
          updateNewOutputDot();
          return;
        }
        if (dist <= SCROLL_UNLOCK_DIST_PX) {
          locked = false; hasNewOutput = false; lastTop = top; lastScrollH = sh; lastDist = dist; pendingTopShiftH = 0; hasScrollSample = true;
          lru.delete(curCid);
          updateNewOutputDot();
          return;
        }
        lockedTop = top; lastTop = top; lastScrollH = sh; lastDist = dist; hasScrollSample = true;
        if (top > 0) lruSet(curCid, { scrollTop: top, locked: true });
        else lru.delete(curCid);
        return;
      }
      const inSwitchGuard = (tNow - lastSwitchAt) < SWITCH_GUARD_MS;
      const recentWheelUp = (tNow - userScrollUpTs) < SWITCH_GUARD_MS;
      const isSwitchZero = top === 0 && (!hasScrollSample || inSwitchGuard);
      const allowLock = recentWheelUp || (hasScrollSample && !inSwitchGuard);
      if (!isSwitchZero && allowLock && top < lastTop - 4 && dist > SCROLL_LOCK_DIST_PX) {
        locked = true; lockedTop = top;
        if (top > 0) lruSet(curCid, { scrollTop: top, locked: true });
      }
      lastTop = top; lastScrollH = sh; lastDist = dist; hasScrollSample = true;
    }

    function pruneFoldedNodes() {
      for (const nd of foldedNodes) if (!nd || nd.isConnected === false) foldedNodes.delete(nd);
    }

    function readScrollSnapshot() {
      if (dead || !doc) return null;
      const vp = doc.querySelector?.('[data-testid="autoscroll-viewport"]') || null;
      if (!vp) return { vp: null, cid: '', sh: 0, top: 0, dist: 0 };
      return { vp, cid: resolveCascadeId(win, doc), sh: Number(vp.scrollHeight) || 0, top: Number(vp.scrollTop) || 0, dist: distFromBottom(vp) };
    }

    function syncScrollGuard(snap) {
      if (dead || !doc) return;
      const hasSnap = Boolean(snap && typeof snap === 'object');
      const vp = hasSnap ? snap.vp : doc.querySelector?.('[data-testid="autoscroll-viewport"]');
      if (!vp) { unbindViewport(); hasNewOutput = false; updateNewOutputDot(); return; }
      const cid = (hasSnap && snap.vp === vp && snap.cid) ? snap.cid : resolveCascadeId(win, doc);
      const switchedCid = cid !== curCid;
      const top = hasSnap && snap.vp === vp ? snap.top : (Number(vp.scrollTop) || 0);
      const sh = hasSnap && snap.vp === vp ? snap.sh : (Number(vp.scrollHeight) || 0);
      const dist = hasSnap && snap.vp === vp ? snap.dist : distFromBottom(vp);
      if (curVp !== vp) {
        unbindViewport();
        curVp = vp;
        lastTop = top;
        lastScrollH = sh;
        lastDist = dist;
        pendingTopShiftH = 0;
        hasScrollSample = false;
        if (isFn(vp.addEventListener)) {
          vp.addEventListener('scroll', onViewportScroll, { passive: true });
          vp.addEventListener('wheel', onViewportWheel, { passive: true });
          vpUnsubs.push(
            () => vp.removeEventListener('scroll', onViewportScroll),
            () => vp.removeEventListener('wheel', onViewportWheel)
          );
        }
      }
      if (switchedCid) {
        ptrHeld = false;
        userPtrDownTs = userScrollDownTs = -1e12;
        curCid = cid;
        lastSwitchAt = nowFn();
        userScrollUpTs = -1e12;
        hasScrollSample = false;
        pruneFoldedNodes();
        if (restoreRaf) { try { win?.cancelAnimationFrame?.(restoreRaf); } catch {} restoreRaf = 0; }
        const saved = lru.get(cid);
        if (saved && saved.locked === true && Number(saved.scrollTop) > 0) {
          const targetTop = Number(saved.scrollTop);
          const applySaved = () => {
            restoreRaf = 0;
            if (dead || !curVp || curCid !== cid) return;
            restoringScroll = true;
            try { curVp.scrollTop = targetTop; } finally { restoringScroll = false; }
            lastTop = Number(curVp.scrollTop) || 0;
            locked = Boolean(saved.locked && distFromBottom(curVp) > SCROLL_LOCK_DIST_PX);
            lockedTop = lastTop;
            lastScrollH = Number(curVp.scrollHeight) || 0;
            lastDist = distFromBottom(curVp);
            pendingTopShiftH = 0;
            hasNewOutput = false;
            hasScrollSample = true;
            if (!locked) lru.delete(cid);
            updateNewOutputDot();
          };
          if (isFn(win?.requestAnimationFrame)) restoreRaf = win.requestAnimationFrame(applySaved);
          else applySaved();
        } else {
          if (saved) lru.delete(cid);
          locked = false; hasNewOutput = false; lockedTop = top; lastTop = lockedTop;
          lastScrollH = sh; lastDist = dist; pendingTopShiftH = 0;
          updateNewOutputDot();
        }
      } else {
        if (locked && sh > lastScrollH + 8) {
          if (top > lockedTop + 24 && consumeTopPrependShift(sh, top, dist)) return;
          const streaming = hasSnap && typeof snap.streaming === 'boolean' ? snap.streaming : isActiveStreaming();
          if (!streaming && dist > SCROLL_UNLOCK_DIST_PX) {
            pendingTopShiftH = (nowFn() - pendingTopShiftTs < 800 ? pendingTopShiftH : 0) + (sh - lastScrollH);
            pendingTopShiftTs = nowFn();
          } else {
            hasNewOutput = true; updateNewOutputDot();
          }
        }
        if (!locked && !hasScrollSample && (nowFn() - lastSwitchAt) >= SWITCH_GUARD_MS && top > 0) {
          lastTop = top; hasScrollSample = true;
        }
        lastScrollH = sh; lastDist = dist;
      }
    }

    // #269: Queued message recall-edit & safe permission card folding
    function syncQueuedRecall() {
      if (dead || !doc?.querySelectorAll) return;
      const cards = doc.querySelectorAll('[data-testid="queued-messages-card"]');
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        let rows = card.querySelectorAll?.('[data-testid="queued-message-item"],[data-queued-message],li');
        if (!rows || !rows.length) rows = Array.from(card.children || []).filter((ch) => ch.querySelector?.('button'));
        for (let j = 0; j < rows.length; j++) {
          const row = rows[j];
          if (!row || row.querySelector?.('.ag-af-recall-btn')) continue;
          const nativeBtns = Array.from(row.querySelectorAll?.('button') || []).filter((b) => b.getAttribute?.('data-ag-owned') !== '1');
          const delBtn = nativeBtns.find((b) => /delete|remove|cancel|trash|close|删除|移除|取消/i.test(String(b.getAttribute?.('data-testid') || '') + ' ' + String(b.getAttribute?.('aria-label') || '') + ' ' + String(b.getAttribute?.('title') || '') + ' ' + String(b.textContent || ''))) || nativeBtns[nativeBtns.length - 1];
          if (!delBtn) continue;
          const btn = markOwned(doc.createElement('button'));
          btn.type = 'button';
          btn.className = 'ag-af-recall-btn';
          const lbl = tr('recallEdit');
          btn.setAttribute('title', lbl);
          btn.setAttribute('aria-label', lbl);
          btn.appendChild(mkSvg(doc, ['M9 14l-4-4 4-4', 'M5 10h11a4 4 0 0 1 0 8h-1'], 'ag-af-recall-ico', 13));
          btn.addEventListener('click', (e) => {
            e?.preventDefault?.(); e?.stopPropagation?.();
            const txt = extractRowCleanText(row);
            try { delBtn.click?.(); } catch {}
            if (txt) writeToMainComposer(win, doc, txt, 'append');
          });
          if (delBtn.parentNode && isFn(delBtn.parentNode.insertBefore)) delBtn.parentNode.insertBefore(btn, delBtn);
          else row.appendChild(btn);
        }
      }
    }

    function attachPermFoldToggle(targetEl, extraCount, isList) {
      if (targetEl.getAttribute?.('data-ag-af-fold-bound') === '1') return;
      targetEl.setAttribute('data-ag-af-fold-bound', '1');
      foldedNodes.add(targetEl);
      const applyFold = (expanded) => {
        targetEl.setAttribute('data-ag-af-expanded', expanded ? '1' : '0');
        if (isList) {
          const items = Array.from(targetEl.children || []);
          for (let k = PERM_LIST_MAX; k < items.length; k++) {
            if (!isApprovalControl(items[k])) items[k].classList?.toggle?.('ag-af-perm-item-hidden', !expanded);
          }
        } else {
          targetEl.classList?.toggle?.('ag-af-perm-folded', !expanded);
        }
      };
      applyFold(false);
      const tog = markOwned(doc.createElement('button'));
      tog.type = 'button';
      tog.className = 'ag-af-perm-toggle';
      const refreshLabel = () => {
        const exp = targetEl.getAttribute?.('data-ag-af-expanded') === '1';
        tog.textContent = exp ? tr('collapseDetails') : tr('expandDetails', { n: extraCount });
        tog.setAttribute('aria-expanded', exp ? 'true' : 'false');
      };
      refreshLabel();
      tog.addEventListener('click', (e) => {
        e?.preventDefault?.(); e?.stopPropagation?.();
        applyFold(targetEl.getAttribute?.('data-ag-af-expanded') !== '1');
        refreshLabel();
      });
      if (targetEl.parentNode && isFn(targetEl.parentNode.insertBefore)) targetEl.parentNode.insertBefore(tog, targetEl.nextSibling || null);
      else targetEl.parentNode?.appendChild?.(tog);
    }

    function syncPermissionCards() {
      if (dead || !doc?.querySelectorAll) return;
      pruneFoldedNodes();
      const cards = doc.querySelectorAll(PERM_CARD_SEL);
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const lists = card.querySelectorAll?.('ul,ol,[data-testid*="dir" i],[data-testid*="list" i]') || [];
        for (let j = 0; j < lists.length; j++) {
          const list = lists[j];
          if (isApprovalControl(list) || (list.children?.length || 0) <= PERM_LIST_MAX) continue;
          attachPermFoldToggle(list, list.children.length, true);
        }
        const texts = card.querySelectorAll?.('pre,code,[data-testid*="path" i],[data-testid*="command" i],[data-testid*="detail" i]') || [];
        for (let j = 0; j < texts.length; j++) {
          const nd = texts[j];
          if (isApprovalControl(nd) || nd.closest?.('[data-ag-af-fold-bound="1"]')) continue;
          const len = String(nd.textContent || '').trim().length;
          if (len > PERM_LONG_TEXT) attachPermFoldToggle(nd, len, false);
        }
      }
    }

    // #266: Pending-approval amber badge on matching subagent tab across all [data-side-panel-strip] instances (side-bar retired)
    function syncSidePanels() {
      if (dead || !doc?.querySelectorAll) return;

      // Pending-approval amber badge on matching subagent tab across all [data-side-panel-strip] instances
      const strips = doc.querySelectorAll?.('[data-side-panel-strip]') || [];
      if (!strips.length) return;
      const subConvs = doc.querySelectorAll?.('[data-testid="subagent-tab-conversation"]') || [];
      const pendingIds = new Set();
      let anyActivePending = false;
      for (let i = 0; i < subConvs.length; i++) {
        const sc = subConvs[i];
        if (!sc.querySelector?.(PERM_CARD_SEL + ',[data-status="pending-approval"]')) continue;
        anyActivePending = true;
        const sid = sc.getAttribute?.('data-subagent-id') || sc.getAttribute?.('data-tab-id') || sc.getAttribute?.('data-cascade-id');
        if (sid) pendingIds.add(String(sid));
      }
      for (let s = 0; s < strips.length; s++) {
        const tabs = strips[s].querySelectorAll?.('button,[role="tab"],[data-subagent-id],[data-tab-id]') || [];
        for (let i = 0; i < tabs.length; i++) {
          const tab = tabs[i];
          const tid = tab.getAttribute?.('data-subagent-id') || tab.getAttribute?.('data-tab-id') || tab.getAttribute?.('data-cascade-id') || '';
          const isPending = tab.getAttribute?.('data-pending-approval') === 'true' || tab.getAttribute?.('data-status') === 'pending-approval' ||
            (tid && pendingIds.has(String(tid))) ||
            (anyActivePending && !pendingIds.size && (tab.getAttribute?.('aria-selected') === 'true' || tab.getAttribute?.('data-active') === 'true'));
          const existing = tab.querySelector?.('.ag-af-subagent-badge');
          if (isPending && !existing) {
            const dot = markOwned(doc.createElement('span'));
            dot.className = 'ag-af-subagent-badge';
            dot.setAttribute('title', tr('pendingApproval'));
            dot.setAttribute('aria-label', tr('pendingApproval'));
            tab.appendChild(dot);
          } else if (!isPending && existing) { try { existing.remove(); } catch {} }
        }
      }
    }

    // #270: 2500ms cooldown on short ambient chimes + window.Notification (NEVER blocks <video> or controls media)
    function installAlertCooldown() {
      const HME = win?.HTMLMediaElement || G.HTMLMediaElement;
      if (HME?.prototype && isFn(HME.prototype.play) && !wrappedMediaPlay) {
        mediaProto = HME.prototype;
        let basePlay = mediaProto.play;
        while (basePlay && isFn(basePlay.__agPrismAfOrig)) basePlay = basePlay.__agPrismAfOrig;
        origMediaPlay = basePlay;
        const prevPlay = basePlay;
        wrappedMediaPlay = function agPrismCooldownPlay() {
          if (!dead && isShortAmbientChime(this)) {
            const tNow = nowFn();
            if (tNow - lastChimeAt < cooldownMs) { suppressedChimes += 1; return Promise.resolve(); }
            lastChimeAt = tNow;
          }
          return prevPlay.apply(this, arguments);
        };
        wrappedMediaPlay.__agPrismAfOrig = prevPlay;
        try { mediaProto.play = wrappedMediaPlay; } catch { mediaProto = null; origMediaPlay = null; wrappedMediaPlay = null; }
      }
      if (win && isFn(win.Notification) && !wrappedNotification) {
        let baseNotif = win.Notification;
        while (baseNotif && isFn(baseNotif.__agPrismAfOrig)) baseNotif = baseNotif.__agPrismAfOrig;
        origNotification = baseNotif;
        const prevNotif = baseNotif;
        wrappedNotification = new Proxy(prevNotif, {
          get(target, prop, receiver) { return prop === '__agPrismAfOrig' ? prevNotif : Reflect.get(target, prop, receiver); },
          construct(target, args, newTarget) {
            if (!dead) {
              const tNow = nowFn();
              if (tNow - lastNotifyAt < cooldownMs) {
                suppressedNotifies += 1;
                return { title: String(args[0] || ''), suppressed: true, close() {}, addEventListener() {}, removeEventListener() {} };
              }
              lastNotifyAt = tNow;
            }
            return Reflect.construct(target, args, newTarget === wrappedNotification ? target : newTarget);
          },
        });
        try { win.Notification = wrappedNotification; } catch { origNotification = null; wrappedNotification = null; }
      }
    }

    function restoreAlertCooldown() {
      if (mediaProto && wrappedMediaPlay && mediaProto.play === wrappedMediaPlay) try { mediaProto.play = origMediaPlay; } catch {}
      mediaProto = null; origMediaPlay = null; wrappedMediaPlay = null;
      if (win && wrappedNotification && win.Notification === wrappedNotification) try { win.Notification = origNotification; } catch {}
      origNotification = null; wrappedNotification = null;
    }

    function onDocClickCapture(ev) {
      if (dead) return;
      const rawT = ev?.target;
      const t = rawT?.nodeType === 3 ? rawT.parentElement : rawT;
      const btn = t?.closest?.('.agy-scroll-bottom,[data-testid="scroll-to-bottom-button"]');
      if (!btn) return;
      const sideSel = '[data-side-panel-body],[data-testid="subagent-tab-conversation"],[data-testid="side-question-tab-conversation"],[data-testid="side-question-panel"]';
      if (btn.closest?.(sideSel) && !curVp?.closest?.(sideSel)) return;
      if (isScrollTopBtn(btn)) { userScrollUpTs = nowFn(); return; }
      locked = false;
      hasNewOutput = false;
      if (curCid) lru.delete(curCid);
      updateNewOutputDot();
    }
    // Host overlay scrollbar lives outside curVp (sibling under conversation-view or <body>): pressing it or curVp and
    // holding the primary button is user-driven scroll for the whole hold, not just 1500ms.
    function onPtrCapture(ev) {
      if (dead || ev?.isPrimary === false) return;
      if (ev?.type !== 'pointerdown') { if (ptrHeld) userScrollDownTs = nowFn(); ptrHeld = false; return; }
      if (!curVp || (ev.button !== undefined && ev.button !== 0)) return;
      const tg = ev.target?.nodeType === 3 ? ev.target.parentElement : ev.target;
      const bar = tg?.closest?.(OVERLAY_BAR_SEL) || tg?.closest?.(OVERLAY_THUMB_SEL); // measure the track: the thumb can sit below curVp
      if (bar) {
        const b = bar.getBoundingClientRect?.(), v = curVp.getBoundingClientRect?.();
        if (b && v && (b.left > v.right + 24 || b.right < v.left - 24 || b.top > v.bottom || b.bottom < v.top)) return;
      } else if (!curVp.contains?.(tg)) return;
      ptrHeld = true;
      onViewportPointerDown();
    }
    const PTR_EVS = ['pointerdown', 'pointerup', 'pointercancel'];
    const clickTarget = isFn(win?.addEventListener) ? win : isFn(doc?.addEventListener) ? doc : null;
    if (clickTarget) {
      clickTarget.addEventListener('click', onDocClickCapture, true);
      for (const e of PTR_EVS) clickTarget.addEventListener(e, onPtrCapture, true);
      clickTarget.addEventListener('blur', onPtrCapture);
    }

    function sync(snap) {
      if (dead) return;
      ensureStyle(); syncScrollGuard(snap); syncQueuedRecall(); syncPermissionCards(); syncSidePanels();
    }

    function destroy() {
      if (dead) return;
      dead = true;
      if (clickTarget && isFn(clickTarget.removeEventListener)) try {
        clickTarget.removeEventListener('click', onDocClickCapture, true);
        for (const e of PTR_EVS) clickTarget.removeEventListener(e, onPtrCapture, true);
        clickTarget.removeEventListener('blur', onPtrCapture);
      } catch {}
      if (restoreRaf) { try { win?.cancelAnimationFrame?.(restoreRaf); } catch {} restoreRaf = 0; }
      unbindViewport(); restoreAlertCooldown();
      while (activePopCloses.length) try { activePopCloses.pop()(); } catch {}
      for (const nd of foldedNodes) {
        nd.classList?.remove?.('ag-af-perm-folded'); nd.removeAttribute?.('data-ag-af-fold-bound'); nd.removeAttribute?.('data-ag-af-expanded');
        const kids = Array.from(nd.children || []);
        for (let i = 0; i < kids.length; i++) kids[i].classList?.remove?.('ag-af-perm-item-hidden');
      }
      foldedNodes.clear();
      try { dotEl?.remove?.(); } catch {}
      dotEl = null;
      try { doc?.querySelectorAll?.('.ag-af-new-out-dot,.ag-af-recall-btn,.ag-af-perm-toggle,.ag-af-side-bar,.ag-af-subagent-badge')?.forEach?.((n) => n.remove()); } catch {}
      try { (isFn(doc?.getElementById) ? doc.getElementById(STYLE_ID) : styleEl)?.remove?.(); } catch {}
      styleEl = null;
    }

    try { doc?.querySelectorAll?.('.ag-af-side-bar')?.forEach?.((n) => { try { n.remove(); } catch {} }); } catch {}
    installAlertCooldown(); sync();
    return {
      sync, readScrollSnapshot, destroy,
      getDebugState: () => ({ destroyed: dead, locked, hasNewOutput, ptrHeld, userScrollUpTs, curCid, lruSize: lru.size, foldedCount: foldedNodes.size, suppressedChimes, suppressedNotifies, styleMounted: Boolean(doc?.getElementById?.(STYLE_ID)) }),
    };
  }

  const api = {
    STYLE_ID, ANTIFRUSTRATION_CSS, SUPPORTED_LOCALES, I18N, normalizeLang, t,
    isShortAmbientChime, isApprovalControl, isScrollTopBtn, createAntiFrustrationController,
  };
  G.__agPrismCodexFlowAntiFrustration = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismCodexFlowAntiFrustration = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
