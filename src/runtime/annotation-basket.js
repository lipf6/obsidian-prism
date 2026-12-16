// Obsidian Prism -- Shared M2/M3 Annotation Basket Protocol & Floating Dock (src/runtime/annotation-basket.js)
// Decoupled v1 global handle + CustomEvent bus (0 circular deps, ref-counted lifecycle, 0 innerHTML).
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const VERSION = 1;
  const REV = 6;
  const STYLE_ID = 'ag-prism-annotation-basket-css';
  const PORTAL_ID = 'ag-prism-overlay-portal';
  const EVENT_NAME = 'ag-prism:annotations-change';
  const MAX_ITEMS_PER_SCOPE = 64;
  const MAX_NOTE_CHARS = 4000;
  const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
  const NO_TR_ATTRS = [
    ['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'],
    ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'], ['data-ag-no-i18n', ''],
    ['data-agi18n-ignore', 'true'], ['data-ag-owned', '1'],
  ];

  const BASKET_LOCALES = Object.freeze([
    'zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR',
  ]);

  const BASKET_I18N = Object.freeze({
    'zh-CN': {
      title: '{n} 条修改', fillBtn: '填入输入框', sendBtn: '发送修改', clearAll: '清空全部',
      remove: '移除', expand: '展开修改清单', collapse: '收起修改清单',
      promptHeader: '请按以下 {n} 处批注修改：', pinHeader: '按截图编号修改：', kindVisual: '画面选区', kindDiff: '代码行',
      writtenMainHidden: '已写入主会话输入框，可切回主会话查看',
    },
    'zh-TW': {
      title: '{n} 條修改', fillBtn: '填入輸入框', sendBtn: '送出修改', clearAll: '清空全部',
      remove: '移除', expand: '展開修改清單', collapse: '收合修改清單',
      promptHeader: '請依以下 {n} 處批註修改：', pinHeader: '依截圖編號修改：', kindVisual: '畫面選區', kindDiff: '程式碼行',
      writtenMainHidden: '已寫入主會話輸入框，可切回主會話檢視',
    },
    en: {
      title: '{n} changes', fillBtn: 'Fill composer', sendBtn: 'Send changes', clearAll: 'Clear all',
      remove: 'Remove', expand: 'Expand change list', collapse: 'Collapse change list',
      promptHeader: 'Please revise according to these {n} annotations:', pinHeader: 'Revise by screenshot numbers:', kindVisual: 'Visual region', kindDiff: 'Code line',
      writtenMainHidden: 'Inserted into main chat composer; switch back to view',
    },
    ja: {
      title: '修正 {n} 件', fillBtn: '入力欄に挿入', sendBtn: '修正を送信', clearAll: 'すべて削除',
      remove: '削除', expand: '変更リストを開く', collapse: '変更リストを閉じる',
      promptHeader: '以下の {n} 件の注釈に従って修正してください:', pinHeader: 'スクリーンショット番号に従って修正:', kindVisual: '画面領域', kindDiff: 'コード行',
      writtenMainHidden: 'メイン会話の入力欄に挿入しました。戻って確認できます',
    },
    ko: {
      title: '수정 {n}개', fillBtn: '입력창에 채우기', sendBtn: '수정 전송', clearAll: '모두 지우기',
      remove: '제거', expand: '수정 목록 펼치기', collapse: '수정 목록 접기',
      promptHeader: '아래 {n}개 주석에 따라 수정해 주세요:', pinHeader: '스크린샷 번호에 따라 수정:', kindVisual: '화면 영역', kindDiff: '코드 줄',
      writtenMainHidden: '메인 대화 입력창에 채웠습니다. 돌아가서 확인하세요',
    },
    es: {
      title: '{n} cambios', fillBtn: 'Rellenar editor', sendBtn: 'Enviar cambios', clearAll: 'Limpiar todo',
      remove: 'Quitar', expand: 'Abrir lista', collapse: 'Cerrar lista',
      promptHeader: 'Revisa segun estas {n} anotaciones:', pinHeader: 'Revisar segun los numeros de captura:', kindVisual: 'Region visual', kindDiff: 'Linea de codigo',
      writtenMainHidden: 'Insertado en el chat principal; vuelve para verlo',
    },
    fr: {
      title: '{n} retouches', fillBtn: 'Inserer dans le champ', sendBtn: 'Envoyer', clearAll: 'Tout effacer',
      remove: 'Retirer', expand: 'Ouvrir la liste', collapse: 'Replier la liste',
      promptHeader: 'Veuillez corriger selon ces {n} annotations :', pinHeader: 'Modifier selon les numeros de capture :', kindVisual: 'Zone visuelle', kindDiff: 'Ligne de code',
      writtenMainHidden: 'Insere dans la conversation principale ; revenez pour voir',
    },
    de: {
      title: '{n} Aenderungen', fillBtn: 'In Eingabe fuellen', sendBtn: 'Senden', clearAll: 'Alle loeschen',
      remove: 'Entfernen', expand: 'Liste ausklappen', collapse: 'Liste einklappen',
      promptHeader: 'Bitte gemaess diesen {n} Anmerkungen ueberarbeiten:', pinHeader: 'Nach Screenshot-Nummern ueberarbeiten:', kindVisual: 'Bildbereich', kindDiff: 'Codezeile',
      writtenMainHidden: 'In Hauptchat-Eingabe eingefuegt; zum Ansehen zurueckwechseln',
    },
    tr: {
      title: '{n} degisiklik', fillBtn: 'Giris kutusuna yaz', sendBtn: 'Gonder', clearAll: 'Tumunu temizle',
      remove: 'Kaldir', expand: 'Listeyi genislet', collapse: 'Listeyi daralt',
      promptHeader: 'Lutfen asagidaki {n} nota gore duzenleyin:', pinHeader: 'Ekran goruntusu numaralarina gore duzenle:', kindVisual: 'Gorsel alan', kindDiff: 'Kod satiri',
      writtenMainHidden: 'Ana sohbet kutusuna yazildi; gormek icin geri donun',
    },
    vi: {
      title: '{n} chinh sua', fillBtn: 'Dien vao o nhap', sendBtn: 'Gui sua', clearAll: 'Xoa tat ca',
      remove: 'Xoa', expand: 'Mo danh sach', collapse: 'Thu gon danh sach',
      promptHeader: 'Vui long sua theo {n} ghi chu sau:', pinHeader: 'Sua theo so thu tu anh chup:', kindVisual: 'Vung hinh anh', kindDiff: 'Dong ma',
      writtenMainHidden: 'Da dien vao khung chinh; hay quay lai cuoc tro chuyen chinh',
    },
    'pt-BR': {
      title: '{n} alteracoes', fillBtn: 'Preencher entrada', sendBtn: 'Enviar alteracoes', clearAll: 'Limpar tudo',
      remove: 'Remover', expand: 'Abrir lista', collapse: 'Recolher lista',
      promptHeader: 'Revise conforme estas {n} anotacoes:', pinHeader: 'Revisar pelos numeros da captura:', kindVisual: 'Regiao visual', kindDiff: 'Linha de codigo',
      writtenMainHidden: 'Inserido no chat principal; volte para visualizar',
    },
  });

  const ANNOTATION_BASKET_CSS = [
    '@keyframes ag-ab-in{from{opacity:0;transform:translate3d(0,8px,0) scale(.975);}to{opacity:1;transform:translate3d(0,0,0) scale(1);}}',
    'html[data-ag-cs-style]{',
    '& .ag-ab-dock{position:fixed;right:20px;bottom:84px;z-index:9998;width:min(360px,calc(100vw - 32px));box-sizing:border-box;border-radius:14px;background:var(--ag-prism-bg-popover);border:1px solid var(--ag-prism-border-default);box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover);backdrop-filter:blur(var(--ag-prism-glass-blur)) saturate(135%);pointer-events:auto;font-family:var(--font-sans,system-ui,sans-serif);color:var(--ag-prism-text-primary);display:flex;flex-direction:column;will-change:opacity,transform;animation:ag-ab-in .18s cubic-bezier(.16,1,.3,1) both;}',
    '& .ag-ab-dock[data-browser-hole="1"],&>body:is([data-has-browser-hole="true"],[data-has-drawer-browser-hole="true"]) .ag-ab-dock{right:auto;left:20px;bottom:16px;width:min(300px,calc(100vw - 32px));}',
    '& .ag-ab-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;max-width:min(420px,calc(100vw - 32px));padding:8px 14px;border-radius:12px;background:var(--ag-prism-bg-popover);border:1px solid var(--ag-prism-border-default);box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover);color:var(--ag-prism-text-primary);font:500 12.5px/1.35 var(--font-sans,system-ui,sans-serif);pointer-events:none;animation:ag-ab-in .16s cubic-bezier(.16,1,.3,1) both;}',
    '& .ag-ab-dock[hidden]{display:none!important;}',
    '& .ag-ab-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px 8px 12px;border-bottom:1px solid var(--ag-prism-border-subtle);}',
    '& .ag-ab-dock[data-collapsed="1"] .ag-ab-head{border-bottom:0;}',
    '& .ag-ab-title-btn{appearance:none;display:inline-flex;align-items:center;gap:7px;padding:2px 4px;border:0;border-radius:7px;background:transparent;color:var(--ag-prism-text-primary);font:500 12.5px/1.3 inherit;cursor:pointer;}',
    '& .ag-ab-title-btn:hover{background:var(--ag-prism-bg-hover);}',
    '& .ag-ab-count{display:inline-flex;align-items:center;padding:0;border:0;border-radius:0;background:transparent;color:var(--ag-prism-text-muted);font-size:11px;font-weight:500;font-variant-numeric:tabular-nums;}',
    '& .ag-ab-icon-btn{appearance:none;width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--ag-prism-text-muted);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background-color .12s ease,color .12s ease;}',
    '& .ag-ab-icon-btn:hover{background:var(--ag-prism-bg-hover);color:var(--ag-prism-text-primary);}',
    '& .ag-ab-list{display:flex;flex-direction:column;gap:2px;max-height:220px;overflow-y:auto;padding:6px 8px;border:0;background:transparent;}',
    '& .ag-ab-dock[data-collapsed="1"] .ag-ab-list{display:none!important;}',
    '& .ag-ab-row{display:flex;align-items:flex-start;gap:8px;padding:6px 8px;border:0;border-radius:7px;background:transparent;transition:background-color .12s ease;}',
    '& .ag-ab-row:hover{background:var(--ag-prism-bg-hover);}',
    '& .ag-ab-badge{flex:none;font-size:12px;line-height:1.3;font-weight:600;color:var(--ag-prism-text-primary);}',
    '& .ag-ab-row-body{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px;}',
    '& .ag-ab-src{font-family:var(--ag-cs-mono-stack,ui-monospace,monospace);font-size:11px;line-height:1.3;color:var(--ag-prism-text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '& .ag-ab-note{font-size:12px;line-height:1.45;color:var(--ag-prism-text-primary);word-break:break-word;white-space:pre-wrap;}',
    '& .ag-ab-acts{display:flex;align-items:center;justify-content:flex-end;gap:6px;padding:7px 10px 8px;border-top:1px solid var(--ag-prism-border-subtle);}',
    '& .ag-ab-dock[data-collapsed="1"] .ag-ab-acts{border-top:0;padding-top:0;}',
    '& .ag-ab-btn{appearance:none;height:28px;padding:0 11px;border-radius:8px;border:0;background:var(--ag-prism-bg-pill);color:var(--ag-prism-text-primary);font:500 12px/1 inherit;cursor:pointer;transition:background-color .12s ease,opacity .12s ease;}',
    '& .ag-ab-btn:hover{background:var(--ag-prism-bg-hover);}',
    '& .ag-ab-btn.is-send{background:#F4F4F6;color:#111216;}',
    '& .ag-ab-btn.is-send:hover{background:#F4F4F6;color:#111216;opacity:.9;}',
    '&[data-ag-cs-theme="light"] .ag-ab-btn.is-send,&>body:is(.theme-light,.light-theme,.light) .ag-ab-btn.is-send{background:#14151A;color:#FFFFFF;}',
    '&[data-ag-cs-motion="off"] :is(.ag-ab-dock,.ag-ab-toast){animation:none!important;}',
    '&:is([data-ag-cs-perf-mode="performance"],[data-ag-cs-perf-mode="eco"],[data-ag-cs-motion="off"]) .ag-ab-dock{backdrop-filter:none!important;}',
    '}',
    '@media (prefers-reduced-motion:reduce){:root:not([data-ag-cs-ignore-rm="1"]) .ag-ab-dock,:root:not([data-ag-cs-ignore-rm="1"]) .ag-ab-toast{animation:none!important;}}',
  ].join('\n');

  const isFn = (v) => typeof v === 'function';
  const isObj = (v) => Boolean(v && typeof v === 'object');

  function formatCircle(n) {
    return n >= 1 && n <= CIRCLED.length ? CIRCLED[n - 1] : '(' + n + ')';
  }

  function normLang(raw, win) {
    let v = String(raw || '').trim();
    if (!v || v.toLowerCase() === 'auto') {
      const nav = (win && 'navigator' in win ? win.navigator : typeof navigator !== 'undefined' ? navigator : null);
      v = String(nav?.language || '').trim();
    }
    const s = v.toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') return 'en';
    if (s === 'yue' || s.startsWith('yue-') || s === 'zh-yue' || s.includes('cantonese')) return 'zh-CN';
    if (/^zh-(tw|hant|hk|mo)|^(tw|hant)$/.test(s)) return 'zh-TW';
    if (/^zh/.test(s)) return 'zh-CN';
    if (/^(ja|jp)|^japanese$/.test(s)) return 'ja';
    if (/^(ko|kr)|^korean$/.test(s)) return 'ko';
    if (/^es|^spanish$/.test(s)) return 'es';
    if (/^fr|^french$/.test(s)) return 'fr';
    if (/^de|^german$/.test(s)) return 'de';
    if (/^tr|^(turkish|türkçe|turkce)$/.test(s)) return 'tr';
    if (/^vi|^vietnamese$/.test(s)) return 'vi';
    if (/^pt|^portuguese$/.test(s)) return 'pt-BR';
    return 'en';
  }

  function sanitizeNote(raw) {
    const clean = String(raw == null ? '' : raw).replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim();
    return clean.length > MAX_NOTE_CHARS ? clean.slice(0, MAX_NOTE_CHARS) : clean;
  }

  function markOwned(el) {
    if (isFn(el?.setAttribute)) {
      for (let i = 0; i < NO_TR_ATTRS.length; i++) el.setAttribute(NO_TR_ATTRS[i][0], NO_TR_ATTRS[i][1]);
    }
    return el;
  }

  function createAnnotationBasket(opts = {}) {
    const win = opts.win || opts.window || (typeof window !== 'undefined' ? window : G);
    const doc = opts.doc || opts.document || win?.document || (typeof document !== 'undefined' ? document : null);
    const owners = new Set();
    const listeners = new Set();
    const scopes = new Map();
    let idSeq = 1;
    let collapsed = false, holeUserExpanded = false, holeObs = null;
    const hasHole = () => Boolean(doc?.body?.getAttribute?.('data-has-browser-hole') === 'true' || doc?.body?.getAttribute?.('data-has-drawer-browser-hole') === 'true' || doc?.querySelector?.('[data-has-browser-hole="true"],[data-has-drawer-browser-hole="true"]'));
    let styleEl = null;
    let dockEl = null;
    let toastEl = null;
    let toastTid = null;
    let langOverride = '';
    let lastScopeKey = '';
    let lastRenderLang = '';
    const lastInjectedByScope = new Map();
    let scopeWatchUnsubs = [];

    const getLang = () => {
      if (langOverride) return langOverride;
      const attr = String(doc?.documentElement?.getAttribute?.('data-ag-cs-lang') || '').trim();
      return normLang((attr && attr !== 'auto' ? attr : '') || doc?.documentElement?.lang || '', win);
    };
    const tr = (key, vars) => {
      const tbl = BASKET_I18N[getLang()] || BASKET_I18N.en;
      let s = tbl[key] || BASKET_I18N.en[key] || key;
      if (vars) for (const k of Object.keys(vars)) s = s.split('{' + k + '}').join(String(vars[k]));
      return s;
    };

    function resolveScopeKey(explicitScope) {
      if (typeof explicitScope === 'string' && explicitScope.trim()) return explicitScope.trim();
      try {
        const cid = win?.__agPrismHostLsBridge?.readCascadeId?.();
        if (cid) return 'c:' + String(cid);
      } catch {}
      try {
        const dom = win?.__agPrismComposerDraftsDom;
        if (dom && doc) {
          const c = dom.findComposer(doc);
          const k = dom.resolveDraftScopeKey(doc, win, c?.rootEl || null, c?.editor || null, 1, null, null);
          if (k) return k;
        }
      } catch {}
      try {
        const href = String(win?.location?.pathname || '') + String(win?.location?.hash || '');
        const m = /\/c\/([a-zA-Z0-9_-]+)/.exec(href);
        if (m && m[1]) return 'c:' + m[1];
      } catch {}
      return 'global';
    }

    function getScopeList(scopeKey, createIfMissing) {
      let arr = scopes.get(scopeKey);
      if (!arr && createIfMissing) {
        arr = [];
        scopes.set(scopeKey, arr);
      }
      return arr || [];
    }

    function renumber(arr) {
      for (let i = 0; i < arr.length; i++) arr[i].index = i + 1;
    }

    function cloneItem(it) {
      return {
        id: it.id,
        index: it.index,
        badge: formatCircle(it.index),
        kind: it.kind,
        scopeKey: it.scopeKey,
        sourceLabel: it.sourceLabel,
        note: it.note,
        meta: isObj(it.meta) ? { ...it.meta } : {},
        createdAt: it.createdAt,
      };
    }

    function ensureStyle() {
      if (!doc || !isFn(doc.createElement)) return null;
      const existing = isFn(doc.getElementById) ? doc.getElementById(STYLE_ID) : null;
      if (existing) {
        if (existing.textContent !== ANNOTATION_BASKET_CSS) existing.textContent = ANNOTATION_BASKET_CSS;
        styleEl = existing;
        return existing;
      }
      const target = doc.head || doc.documentElement || doc.body;
      if (!target || !isFn(target.appendChild)) return null;
      const st = markOwned(doc.createElement('style'));
      st.id = STYLE_ID;
      st.textContent = ANNOTATION_BASKET_CSS;
      target.appendChild(st);
      styleEl = st;
      return st;
    }

    function ensurePortal() {
      if (!doc?.body || !isFn(doc.createElement)) return null;
      let p = (isFn(doc.getElementById) ? doc.getElementById(PORTAL_ID) : null) || doc.body.querySelector?.('#' + PORTAL_ID);
      if (!p) {
        p = markOwned(doc.createElement('div'));
        p.id = PORTAL_ID;
        p.setAttribute('id', PORTAL_ID);
        if (p.style) p.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9990;contain:layout style';
        doc.body.appendChild(p);
      }
      return p;
    }

    function emitChange(scopeKey) {
      const items = list(scopeKey);
      const detail = { version: VERSION, scopeKey, count: items.length, items };
      for (const fn of [...listeners]) {
        try { fn(detail); } catch {}
      }
      try {
        if (isFn(win?.dispatchEvent)) {
          const Ctor = win.CustomEvent || (typeof CustomEvent === 'function' ? CustomEvent : null);
          win.dispatchEvent(Ctor ? new Ctor(EVENT_NAME, { detail }) : { type: EVENT_NAME, detail });
        }
      } catch {}
      renderDock(scopeKey);
    }

    function mk(tag, cls, txt) {
      const el = doc.createElement(tag);
      if (cls) el.className = cls;
      if (txt != null) el.textContent = String(txt);
      return el;
    }

    function renderDock(scopeHint) {
      if (!doc || !owners.size || !isFn(doc.createElement)) return;
      const scopeKey = resolveScopeKey(scopeHint);
      lastScopeKey = scopeKey;
      lastRenderLang = getLang();
      const items = getScopeList(scopeKey, false);
      if (!items.length) {
        if (dockEl) {
          dockEl.hidden = true;
          dockEl.setAttribute('hidden', '');
        }
        return;
      }
      ensureStyle();
      const portal = ensurePortal();
      if (!portal) return;
      if (!dockEl || dockEl.isConnected === false) {
        dockEl = markOwned(mk('section', 'ag-ab-dock'));
        dockEl.setAttribute('data-ag-cs-prism-box', '1');
        dockEl.setAttribute('data-ag-cs-prism-reflect', 'bottom');
        dockEl.setAttribute('role', 'region');
        portal.appendChild(dockEl);
        try { win?.__agPrismRim?.mountNewBoxes?.(); } catch {}
      }
      const hole = hasHole();
      if (!hole) holeUserExpanded = false;
      if (hole) dockEl.setAttribute('data-browser-hole', '1');
      else dockEl.removeAttribute('data-browser-hole');
      const isCol = collapsed || (hole && !holeUserExpanded);
      dockEl.hidden = false;
      dockEl.removeAttribute('hidden');
      dockEl.setAttribute('data-collapsed', isCol ? '1' : '0');
      while (dockEl.firstChild) dockEl.removeChild(dockEl.firstChild);

      const head = mk('div', 'ag-ab-head');
      const titleBtn = mk('button', 'ag-ab-title-btn'); titleBtn.type = 'button';
      titleBtn.setAttribute('aria-label', tr(isCol ? 'expand' : 'collapse'));
      titleBtn.appendChild(mk('span', '', tr('title', { n: items.length })));
      titleBtn.addEventListener('click', (ev) => { ev?.preventDefault?.(); const nx = !isCol; collapsed = nx; holeUserExpanded = hole && !nx; renderDock(scopeKey); });
      const clrBtn = mk('button', 'ag-ab-icon-btn', '×'); clrBtn.type = 'button';
      clrBtn.setAttribute('title', tr('clearAll')); clrBtn.setAttribute('aria-label', tr('clearAll'));
      clrBtn.addEventListener('click', (ev) => { ev?.preventDefault?.(); clear(scopeKey); });
      head.appendChild(titleBtn); head.appendChild(clrBtn); dockEl.appendChild(head);

      const listEl = mk('div', 'ag-ab-list');
      for (let i = 0; i < items.length; i++) {
        const it = items[i], row = mk('div', 'ag-ab-row');
        row.setAttribute('data-ag-ab-id', it.id); row.setAttribute('data-ag-ab-kind', it.kind);
        const emitPinHover = (active) => {
          try { const C = win?.CustomEvent || (typeof CustomEvent === 'function' ? CustomEvent : null); if (C && isFn(win?.dispatchEvent)) win.dispatchEvent(new C('ag-prism:pin-hover', { detail: { id: it.id, active } })); } catch {}
        };
        row.addEventListener?.('mouseenter', () => emitPinHover(true));
        row.addEventListener?.('mouseleave', () => emitPinHover(false));
        row.appendChild(mk('span', 'ag-ab-badge', formatCircle(it.index)));
        const body = mk('div', 'ag-ab-row-body');
        body.appendChild(mk('div', 'ag-ab-src', it.sourceLabel || tr(it.kind === 'visual-box' ? 'kindVisual' : 'kindDiff')));
        body.appendChild(mk('div', 'ag-ab-note', it.note));
        row.appendChild(body);
        const rm = mk('button', 'ag-ab-icon-btn', '×'); rm.type = 'button';
        rm.setAttribute('title', tr('remove')); rm.setAttribute('aria-label', tr('remove'));
        rm.addEventListener('click', (ev) => { ev?.preventDefault?.(); remove(it.id); });
        row.appendChild(rm); listEl.appendChild(row);
      }
      dockEl.appendChild(listEl);

      const acts = mk('div', 'ag-ab-acts');
      const fillBtn = mk('button', 'ag-ab-btn', tr('fillBtn')); fillBtn.type = 'button';
      fillBtn.setAttribute('data-ag-ab-act', 'fill');
      fillBtn.addEventListener('click', (ev) => { ev?.preventDefault?.(); dispatchToComposer({ mode: 'fill', scopeKey }); });
      const sendBtn = mk('button', 'ag-ab-btn is-send', tr('sendBtn')); sendBtn.type = 'button';
      sendBtn.setAttribute('data-ag-ab-act', 'send');
      sendBtn.addEventListener('click', (ev) => { ev?.preventDefault?.(); dispatchToComposer({ mode: 'send', scopeKey }); });
      acts.appendChild(fillBtn);
      acts.appendChild(sendBtn);
      dockEl.appendChild(acts);
    }

    function add(input) {
      if (!isObj(input)) return null;
      const note = sanitizeNote(input.note);
      if (!note) return null;
      const scopeKey = resolveScopeKey(input.scopeKey);
      const arr = getScopeList(scopeKey, true);
      if (arr.length >= MAX_ITEMS_PER_SCOPE) arr.shift();
      const kind = input.kind === 'visual-box' ? 'visual-box' : 'diff-line';
      const item = {
        id: 'ann-' + (idSeq++),
        index: arr.length + 1,
        kind,
        scopeKey,
        sourceLabel: String(input.sourceLabel || '').trim().slice(0, 180),
        note,
        meta: isObj(input.meta) ? { ...input.meta } : {},
        createdAt: Date.now(),
      };
      arr.push(item);
      renumber(arr);
      emitChange(scopeKey);
      return cloneItem(item);
    }

    function update(id, patch) {
      if (!id || !isObj(patch)) return null;
      for (const [scopeKey, arr] of scopes.entries()) {
        const hit = arr.find((it) => it.id === id);
        if (!hit) continue;
        if (patch.note !== undefined) {
          const clean = sanitizeNote(patch.note);
          if (!clean) return null;
          hit.note = clean;
        }
        if (patch.sourceLabel !== undefined) hit.sourceLabel = String(patch.sourceLabel || '').trim().slice(0, 180);
        if (isObj(patch.meta)) hit.meta = { ...hit.meta, ...patch.meta };
        emitChange(scopeKey);
        return cloneItem(hit);
      }
      return null;
    }

    function remove(id) {
      if (!id) return false;
      for (const [scopeKey, arr] of scopes.entries()) {
        const idx = arr.findIndex((it) => it.id === id);
        if (idx < 0) continue;
        arr.splice(idx, 1);
        renumber(arr);
        if (!arr.length) scopes.delete(scopeKey);
        emitChange(scopeKey);
        return true;
      }
      return false;
    }

    function clear(scopeHint) { const sk = resolveScopeKey(scopeHint); if (!scopes.has(sk)) return; scopes.delete(sk); emitChange(sk); }
    function list(scopeHint) { return getScopeList(resolveScopeKey(scopeHint), false).map(cloneItem); }
    function formatPrompt(scopeHint) {
      const items = list(scopeHint);
      if (!items.length) return '';
      const allVisual = items.every((it) => it.kind === 'visual-box');
      const lines = [allVisual ? tr('pinHeader') : tr('promptHeader', { n: items.length })];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.kind === 'visual-box') { lines.push(it.badge + ' ' + it.note); continue; }
        let line = it.badge + ' [' + (it.sourceLabel || tr('kindDiff')) + '] ' + it.note;
        if (it.meta?.snippet) {
          const snip = String(it.meta.snippet).replace(/\r?\n/g, ' ').trim().slice(0, 140);
          if (snip) line += ' (`' + snip.replace(/`/g, '\'') + '`)';
        }
        lines.push(line);
      }
      return lines.join('\n');
    }

    function readComposerText(editor) {
      const dom = win?.__agPrismComposerDraftsDom;
      if (dom && isFn(dom.readEditorPlainText)) return String(dom.readEditorPlainText(editor) || '');
      return typeof editor?.value === 'string' ? editor.value : String(editor?.textContent || '');
    }
    function replaceComposerText(editor, nextText) {
      const dom = win?.__agPrismComposerDraftsDom;
      if (dom && isFn(dom.writeEditorPlainText)) return Boolean(dom.writeEditorPlainText(win, doc, editor, nextText));
      if (!editor) return false;
      try {
        if (typeof editor.value === 'string') editor.value = nextText; else editor.textContent = nextText;
        const Ev = win?.InputEvent || win?.Event || (typeof Event === 'function' ? Event : null);
        if (Ev && isFn(editor.dispatchEvent)) editor.dispatchEvent(new Ev('input', { bubbles: true }));
        return true;
      } catch { return false; }
    }

    function upsertComposerPrompt(editor, scopeKey, text) {
      const prevBlock = lastInjectedByScope.get(scopeKey);
      const cur = readComposerText(editor);
      if (cur.includes(text)) { lastInjectedByScope.set(scopeKey, text); return true; }
      const dom = win?.__agPrismComposerDraftsDom;
      const upsertFn = dom?.upsertEditorBlock || dom?.replaceBlockOrAppend;
      if (isFn(upsertFn)) {
        try { win?.__agPrismStrictInputFocus?.allowReturnFocus?.(doc, editor, 320); } catch {}
        const ok = Boolean(upsertFn(win, doc, editor, prevBlock || '', text));
        if (ok) lastInjectedByScope.set(scopeKey, text);
        return ok;
      }
      if (prevBlock && cur.includes(prevBlock) && !(editor?.getAttribute?.('data-lexical-editor') === 'true' && editor?.__lexicalEditor)) {
        const ok = replaceComposerText(editor, cur.replace(prevBlock, text));
        if (ok) lastInjectedByScope.set(scopeKey, text);
        return ok;
      }
      const ok = appendComposerSafe(editor, text);
      if (ok) lastInjectedByScope.set(scopeKey, text);
      return ok;
    }

    function findFallbackComposer() {
      if (!doc || !isFn(doc.querySelector)) return null;
      const rootEl = doc.querySelector('[data-testid="agent-input-box"],[id="antigravity.agentSidePanelInputBox"]');
      const editor = rootEl
        ? rootEl.querySelector?.('[data-lexical-editor="true"],[contenteditable="true"],textarea')
        : doc.querySelector('[data-lexical-editor="true"],[contenteditable="true"],textarea');
      return editor ? { rootEl: rootEl || editor.parentElement, editor } : null;
    }

    function appendComposerSafe(editor, text) {
      try { win?.__agPrismStrictInputFocus?.allowReturnFocus?.(doc, editor, 320); } catch {}
      if (editor && isFn(editor.focus)) {
        try { editor.focus({ preventScroll: true }); } catch { try { editor.focus(); } catch {} }
      }
      const dom = win?.__agPrismComposerDraftsDom;
      if (dom && isFn(dom.appendEditorPlainText)) return Boolean(dom.appendEditorPlainText(win, doc, editor, text));
      if (dom && isFn(dom.writeEditorPlainText)) {
        const cur = isFn(dom.readEditorPlainText) ? dom.readEditorPlainText(editor) : '';
        return Boolean(dom.writeEditorPlainText(win, doc, editor, cur?.trim() ? cur.replace(/\s+$/, '') + '\n\n' + text : text));
      }
      if (!editor) return false;
      try {
        if (typeof editor.value === 'string') {
          editor.value = editor.value.trim() ? editor.value.replace(/\s+$/, '') + '\n\n' + text : text;
          const Ev = win?.Event || (typeof Event === 'function' ? Event : null);
          if (Ev && isFn(editor.dispatchEvent)) editor.dispatchEvent(new Ev('input', { bubbles: true }));
          return true;
        }
        const cur = String(editor.textContent || '');
        editor.textContent = cur.trim() ? cur.replace(/\s+$/, '') + '\n\n' + text : text;
        const InEv = win?.InputEvent || win?.Event || (typeof Event === 'function' ? Event : null);
        if (InEv && isFn(editor.dispatchEvent)) editor.dispatchEvent(new InEv('input', { bubbles: true }));
        return true;
      } catch { return false; }
    }

    async function buildVisualCompositePng(items) {
      const vis = items.filter((it) => it?.kind === 'visual-box' && it.meta?.rect);
      if (!vis.length || !isFn(doc?.createElement)) return null;
      const b64 = vis.find((it) => it.meta?.shotBase64)?.meta?.shotBase64 || win?.__agPrismLastVisualShot?.base64 || '';
      if (!b64) return null;
      const atobFn = win?.atob || (typeof atob === 'function' ? atob : null), BlobCtor = win?.Blob || (typeof Blob !== 'undefined' ? Blob : null);
      if (!atobFn || !BlobCtor) return null;
      const bin = atobFn(b64), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const rawBlob = new BlobCtor([bytes], { type: 'image/png' });
      const bmpFn = win?.createImageBitmap || (typeof createImageBitmap === 'function' ? createImageBitmap : null);
      if (!bmpFn) return rawBlob;
      const bmp = await bmpFn(rawBlob);
      try {
        const vp = vis[0].meta.viewport || { w: bmp.width, h: bmp.height };
        const sx = bmp.width / Math.max(1, Number(vp.w) || bmp.width), sy = bmp.height / Math.max(1, Number(vp.h) || bmp.height);
        const singleTiny = vis.length === 1 && vis[0].meta.rect.w < 180 && vis[0].meta.rect.h < 120;
        const pad = 100, r0 = vis[0].meta.rect;
        const cropX = singleTiny ? Math.max(0, Math.round((r0.x - pad) * sx)) : 0;
        const cropY = singleTiny ? Math.max(0, Math.round((r0.y - pad) * sy)) : 0;
        const cropW = singleTiny ? Math.min(bmp.width - cropX, Math.max(1, Math.round((r0.w + pad * 2) * sx))) : bmp.width;
        const cropH = singleTiny ? Math.min(bmp.height - cropY, Math.max(1, Math.round((r0.h + pad * 2) * sy))) : bmp.height;
        const cv = doc.createElement('canvas'); cv.width = cropW; cv.height = cropH;
        const ctx = cv.getContext?.('2d');
        if (!ctx || !isFn(cv.toBlob)) return rawBlob;
        ctx.drawImage(bmp, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
        const colors = ['#F59E0B', '#A78BFA', '#38BDF8', '#34D399'];
        vis.forEach((it, idx) => {
          const r = it.meta.rect, col = colors[idx % colors.length];
          const isPt = it.meta?.isPoint || !(r.w > 0 && r.h > 0);
          const bx = r.x * sx - cropX, by = r.y * sy - cropY, bw = Math.max(4, r.w * sx), bh = Math.max(4, r.h * sy);
          ctx.lineWidth = Math.max(2, Math.round(2 * sx)); ctx.strokeStyle = col;
          if (!isPt) ctx.strokeRect(bx, by, bw, bh);
          else { ctx.beginPath(); ctx.arc(bx, by, Math.max(16, Math.round(16 * sx)), 0, Math.PI * 2); ctx.stroke(); }
          const rad = Math.max(11, Math.round(11 * sx)), cx = Math.max(rad, bx), cy = Math.max(rad, by);
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#0E0E11'; ctx.font = `bold ${Math.round(12 * sx)}px sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(it.index || idx + 1), cx, cy);
        });
        return await new Promise((res) => cv.toBlob((b) => res(b || rawBlob), 'image/png'));
      } finally { try { bmp.close?.(); } catch {} }
    }

    function showBasketToast(msg) {
      if (!msg || !doc?.createElement) return;
      const portal = ensurePortal();
      if (!portal) return;
      try { if (toastTid) clearTimeout(toastTid); } catch {}
      toastTid = null;
      try { toastEl?.remove?.(); } catch {}
      const el = markOwned(mk('div', 'ag-ab-toast', msg));
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      portal.appendChild(el);
      toastEl = el;
      const setT = win?.setTimeout || setTimeout;
      toastTid = setT(() => {
        toastTid = null;
        if (toastEl === el) { try { el.remove(); } catch {} toastEl = null; }
      }, 2800);
    }

    async function dispatchToComposer(options = {}) {
      const mode = options.mode === 'send' ? 'send' : 'fill';
      const scopeKey = resolveScopeKey(options.scopeKey);
      const items = list(scopeKey);
      if (!items.length) return { ok: false, reason: 'empty', mode };
      const text = formatPrompt(scopeKey);
      const dom = win?.__agPrismComposerDraftsDom;
      const found = (dom && isFn(dom.findActiveComposerEditor) ? await dom.findActiveComposerEditor(doc, win) : null) ||
        (dom && isFn(dom.findComposer) ? dom.findComposer(doc) : null) || findFallbackComposer();
      if (!found?.editor) return { ok: false, reason: 'no_composer', mode, text };
      let attachedImage = false;
      if (items.some((it) => it?.kind === 'visual-box') && dom && isFn(dom.attachImageFileToEditor)) {
        try {
          const pngBlob = await buildVisualCompositePng(items);
          if (pngBlob && dom.attachImageFileToEditor(win, doc, found.editor, pngBlob, 'visual-feedback.png')) {
            attachedImage = true;
            await new Promise((r) => (win?.setTimeout || setTimeout)(r, 60));
          }
        } catch {}
      }
      const wrote = upsertComposerPrompt(found.editor, scopeKey, text);
      if (!wrote) return { ok: false, reason: 'write_failed', mode, text };
      try { found.editor.focus?.({ preventScroll: true }); } catch { try { found.editor.focus?.(); } catch {} }
      const target = found.target || 'main';
      if (target === 'main-hidden') {
        const hint = tr('writtenMainHidden');
        if (isFn(options.onToast)) options.onToast(hint, 'info');
        else showBasketToast(hint);
      }
      if (mode === 'fill') {
        collapsed = true;
        holeUserExpanded = false;
        renderDock(scopeKey);
      } else if (mode === 'send') {
        const sendSel = '[data-testid="input-send-button"],[data-testid="send-button"],button[type="submit"],[data-testid="agent-input-box"] button[type="submit"]';
        const sendBtn = (found.rootEl?.querySelector?.(sendSel)) || doc?.querySelector?.(sendSel) || null;
        if (!sendBtn || sendBtn.disabled) return { ok: false, reason: 'send_unavailable', mode, target, text };
        await new Promise((resolve) => setTimeout(resolve, 20));
        try { sendBtn.click(); } catch { return { ok: false, reason: 'send_click_failed', mode, target, text }; }
        lastInjectedByScope.delete(scopeKey);
        clear(scopeKey);
      }
      return { ok: true, mode, target, count: items.length, attachedImage, text };
    }

    function subscribe(fn) {
      if (!isFn(fn)) return () => {};
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    }

    function bindScopeWatch() {
      if (scopeWatchUnsubs.length || !isFn(win?.addEventListener)) return;
      const onSwitch = () => {
        if (!owners.size) return;
        const curScope = resolveScopeKey();
        const curLang = getLang();
        if (curScope !== lastScopeKey || curLang !== lastRenderLang) renderDock(curScope);
      };
      for (const ev of ['popstate', 'hashchange', 'ag-prism:scope-change']) {
        try {
          win.addEventListener(ev, onSwitch);
          scopeWatchUnsubs.push(() => { try { win.removeEventListener?.(ev, onSwitch); } catch {} });
        } catch {}
      }
      const MO = win?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
      if (MO && doc?.body && !holeObs) {
        holeObs = new MO(() => { if (owners.size && dockEl && (dockEl.getAttribute('data-browser-hole') === '1') !== hasHole()) renderDock(lastScopeKey || undefined); });
        try { holeObs.observe(doc.body, { attributes: true, attributeFilter: ['data-has-browser-hole', 'data-has-drawer-browser-hole'] }); } catch {}
      }
    }

    function unbindScopeWatch() {
      while (scopeWatchUnsubs.length) try { scopeWatchUnsubs.pop()(); } catch {}
      if (holeObs) { try { holeObs.disconnect(); } catch {} holeObs = null; }
    }

    function cleanupDom() {
      unbindScopeWatch();
      lastScopeKey = '';
      lastRenderLang = '';
      langOverride = '';
      try { if (toastTid) clearTimeout(toastTid); } catch {}
      toastTid = null;
      try { toastEl?.remove?.(); } catch {}
      toastEl = null;
      try { dockEl?.remove?.(); } catch {}
      dockEl = null;
      try { (isFn(doc?.getElementById) ? doc.getElementById(STYLE_ID) : styleEl)?.remove?.(); } catch {}
      styleEl = null;
      try {
        const p = isFn(doc?.getElementById) ? doc.getElementById(PORTAL_ID) : null;
        if (p && p.getAttribute?.('data-ag-owned') === '1' && !(p.children && p.children.length)) p.remove();
      } catch {}
    }

    function refreshUI(scopeOrOpts) {
      let scopeHint;
      if (isObj(scopeOrOpts)) {
        if (typeof scopeOrOpts.lang === 'string') {
          const raw = scopeOrOpts.lang.trim();
          langOverride = raw && raw !== 'auto' ? normLang(raw, win) : '';
        }
        scopeHint = scopeOrOpts.scopeKey;
      } else {
        scopeHint = scopeOrOpts;
      }
      renderDock(scopeHint);
    }

    const api = {
      version: VERSION,
      __rev: REV,
      EVENT_NAME,
      acquire(ownerId) {
        const id = String(ownerId || '').trim() || 'anon';
        owners.add(id);
        ensureStyle();
        bindScopeWatch();
        renderDock();
        return api;
      },
      release(ownerId) {
        const id = String(ownerId || '').trim() || 'anon';
        owners.delete(id);
        if (owners.size === 0) {
          cleanupDom();
          listeners.clear();
          scopes.clear();
        }
        return owners.size;
      },
      getOwnerCount: () => owners.size,
      getOwners: () => [...owners],
      add,
      update,
      remove,
      clear,
      list,
      formatPrompt,
      dispatchToComposer,
      subscribe,
      refreshUI,
      resolveScopeKey,
    };

    return api;
  }

  const W = typeof window !== 'undefined' ? window : G;
  const prev = W?.__agPrismAnnotationBasket;
  if (W && (!prev || prev.__rev !== REV)) {
    const prevOwners = isFn(prev?.getOwners) ? prev.getOwners() : [];
    const prevScope = isFn(prev?.resolveScopeKey) ? prev.resolveScopeKey() : undefined;
    const prevItems = isFn(prev?.list) ? prev.list(prevScope) : [];
    for (const ownerId of prevOwners) { try { prev.release?.(ownerId); } catch {} }
    try { W.document?.querySelectorAll?.('.ag-ab-dock').forEach((n) => n.remove?.()); } catch {}
    const next = createAnnotationBasket({ win: W, doc: W.document || null });
    for (const ownerId of prevOwners) next.acquire(ownerId);
    for (const it of prevItems) next.add(it);
    W.__agPrismAnnotationBasket = next;
  }
  if (G && G !== W && (!G.__agPrismAnnotationBasket || G.__agPrismAnnotationBasket.__rev !== REV)) {
    G.__agPrismAnnotationBasket = W?.__agPrismAnnotationBasket || createAnnotationBasket({ win: G, doc: G.document || null });
  }
  if (G) G.__agPrismAnnotationBasketFactory = createAnnotationBasket;
  if (W && W !== G) W.__agPrismAnnotationBasketFactory = createAnnotationBasket;

  if (typeof module === 'object' && module.exports) {
    module.exports = { VERSION, STYLE_ID, EVENT_NAME, BASKET_LOCALES, BASKET_I18N, ANNOTATION_BASKET_CSS, formatCircle, createAnnotationBasket };
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
