// Obsidian Prism Home Studio Expandable Two-Column Mode & 300Hz GPU Motion
(function (G) {
  'use strict';
  if (!G) return;

  const EXPAND_STORAGE_KEY = 'ag_prism_home_studio_expanded';
  const COMPACT_WIDTH_PX = 520;
  const EXPAND_DURATION_MS = 240;
  const COLLAPSE_FADE_MS = 110;
  const COLLAPSE_SETTLE_MS = 190;
  const isFn = (value) => typeof value === 'function';

  const EXPAND_I18N = Object.freeze(
    Object.fromEntries(
      [
        'zh-CN|展开双栏视图|收起紧凑视图|实时配额|同步|详情|等待实时额度快照…|暂无活跃配额池|5h|周|{n} 个池',
        'zh-TW|展開雙欄檢視|收起精簡檢視|即時配額|同步|詳情|等待即時額度快照…|暫無作用中配額池|5h|週|{n} 個池',
        'en|Expand two-column view|Collapse to compact view|Live Quotas|Sync|Inspect|Waiting for live quota snapshot…|No active quota pools|5h|Wk|{n} pools',
        'ja|2カラム表示に展開|コンパクト表示に戻す|リアルタイム枠|同期|詳細|ライブ残量を取得中…|有効な枠なし|5h|週|{n} 枠',
        'ko|2열 대시보드 펼치기|간편 보기로 접기|실시간 할당량|동기화|자세히|실시간 할당량 대기 중…|활성 할당량 풀 없음|5h|주|{n}개 풀',
        'es|Expandir vista en dos columnas|Contraer a vista compacta|Cuotas en vivo|Sincronizar|Detalle|Esperando cuota en vivo…|Sin cuotas activas|5h|Sem|{n} grupos',
        'fr|Étendre en deux colonnes|Réduire en vue compacte|Quotas en direct|Sync|Détails|En attente du quota en direct…|Aucun quota actif|5h|Sem.|{n} pools',
        'de|Zweispaltig erweitern|Kompaktansicht wiederherstellen|Live-Kontingent|Sync|Details|Warte auf Live-Kontingent…|Keine aktiven Pools|5h|Wo.|{n} Pools',
        'tr|İki sütunlu görünümü genişlet|Kompakt görünüme daralt|Canlı Kotalar|Yenile|İncele|Canlı kota bekleniyor…|Etkin kota havuzu yok|5s|Hf.|{n} havuz',
        'vi|Mở rộng hai cột|Thu gọn một cột|Hạn mức trực tiếp|Đồng bộ|Chi tiết|Đang chờ hạn mức trực tiếp…|Không có nhóm hạn mức hoạt động|5g|Tuần|{n} nhóm',
        'pt-BR|Expandir duas colunas|Recolher vista compacta|Cotas ao vivo|Sincronizar|Detalhes|Aguardando cota ao vivo…|Sem cotas ativas|5h|Sem.|{n} grupos',
      ].map((row) => {
        const [locale, expand, collapse, pools, sync, inspect, loading, empty, fiveHour, weekly, poolCount] = row.split('|');
        return [locale, Object.freeze({ expand, collapse, pools, sync, inspect, loading, empty, fiveHour, weekly, poolCount })];
      })
    )
  );

  const normalizeExpandLang = (lang) => {
    const coreNorm = G.__agCsI18nCore?.normalizeLanguage;
    if (isFn(coreNorm)) {
      const normalized = coreNorm(lang, 'en');
      if (EXPAND_I18N[normalized]) return normalized;
    }
    const raw = String(lang || '').trim();
    if (EXPAND_I18N[raw]) return raw;
    const low = raw.toLowerCase();
    if (/^(?:zh|yue)/.test(low)) return /[-_](?:tw|hant|hk|mo)/.test(low) ? 'zh-TW' : 'zh-CN';
    if (/^pt(?:$|-)|^portugu/.test(low)) return 'pt-BR';
    const match = low.match(/^(ja|ko|es|fr|de|tr|vi)(?:$|-)/);
    return match ? match[1] : 'en';
  };

  const getExpandStrings = (lang) => EXPAND_I18N[normalizeExpandLang(lang)] || EXPAND_I18N.en;

  const EXPAND_CSS =
    '.ag-cs-quota-wrap{gap:10px;margin-top:4px;position:relative;z-index:1}.ag-cs-quota-toolbar,.ag-cs-quota-card-head,.ag-cs-quota-win-row{display:flex;align-items:center;justify-content:space-between;gap:6px}.ag-cs-quota-toolbar{font-size:11px;color:var(--muted-foreground)}.ag-cs-quota-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}.ag-cs-quota-name,.ag-cs-quota-pace,.ag-cs-quota-win-val{font-weight:600}.ag-cs-quota-name{font-size:12px;letter-spacing:-.01em;color:var(--foreground)}.ag-cs-quota-pace{padding:1.5px 7px;font-size:10px;border:1px solid var(--_kb);color:var(--muted-foreground);background:color-mix(in srgb,currentColor 7%,#0000);box-shadow:var(--_sp);&[data-pace="ok"]{color:var(--ag-cs-accent);border-color:color-mix(in srgb,currentColor 24%,var(--_kb))}&[data-pace="tight"]{color:#FBBF24;border-color:#F59E0B47}&[data-pace="low"]{color:#F87171;border-color:#EF44444D}}.ag-cs-quota-win{gap:4px}.ag-cs-quota-win-row{align-items:baseline;font-size:11px}.ag-cs-quota-win-lbl{color:var(--muted-foreground);font-size:10.5px}.ag-cs-quota-win-val{color:var(--foreground);font-family:var(--ag-cs-mono-stack);font-size:11px;text-align:right;font-variant-numeric:tabular-nums}.ag-cs-quota-bar{position:relative;height:5px;background:var(--_k1);box-shadow:var(--_kw);overflow:hidden}.ag-cs-qbar-solid{position:absolute;inset:0 auto 0 0;color:var(--ag-cs-accent);background:linear-gradient(90deg,currentColor,color-mix(in srgb,currentColor 72%,#FFF))}.ag-cs-quota-win[data-warn="1"] .ag-cs-qbar-solid{background:linear-gradient(90deg,#D97706,#FBBF24)}.ag-cs-quota-win[data-warn="2"] .ag-cs-qbar-solid{background:linear-gradient(90deg,#DC2626,#F87171)}' +
    '.ag-cs-home-panel-seat[data-expanded="1"]{align-items:stretch}' +
    '.ag-cs-home-panel[data-expanded="1"]{width:100%;container-type:inline-size}' +
    '.ag-cs-home-panel[data-expanded="1"] .ag-cs-home-panel-body{padding:16px 16px 15px;gap:14px}' +
    '.ag-cs-hs-exp-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;margin:0;border:1px solid var(--_kb);border-radius:6px;background:var(--_tb);color:var(--muted-foreground);cursor:pointer;flex:none;transition:background-color .14s ease,border-color .14s ease,color .14s ease,transform .12s cubic-bezier(.22,1,.36,1)}' +
    '.ag-cs-hs-exp-btn:hover{background:var(--ag-cs-hover-wash);border-color:var(--ag-cs-border-2);color:var(--foreground)}' +
    '.ag-cs-hs-exp-btn:active{transform:scale(.94)}' +
    '.ag-cs-hs-exp-btn[aria-expanded="true"]{color:var(--_a);border-color:color-mix(in srgb,currentColor 32%,#0000);background:color-mix(in srgb,currentColor 10%,#0000)}' +
    '.ag-cs-hs-exp-btn:focus-visible,.ag-cs-hs-sync:focus-visible,.ag-cs-hs-inspect:focus-visible{outline:2px solid var(--_a);outline-offset:1px}' +
    '.ag-cs-hs-exp-btn svg,.ag-cs-hs-inspect svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}' +
    '.ag-cs-hs-split{display:grid;grid-template-columns:minmax(0,1.58fr) minmax(0,1fr);gap:18px;align-items:stretch;min-width:0}' +
    '.ag-cs-hs-main{display:flex;flex-direction:column;gap:12px;min-width:0}' +
    '.ag-cs-hs-main .ag-cs-home-stats{gap:7px}' +
    '.ag-cs-hs-main .ag-cs-home-stat{padding:8px 10px}' +
    '.ag-cs-hs-main .ag-cs-home-local-note{margin-top:auto}' +
    '.ag-cs-hs-side{display:flex;flex-direction:column;justify-content:space-between;gap:12px;min-width:0;padding-left:18px;border-left:1px solid var(--_kd)}' +
    '.ag-cs-hs-side-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}' +
    '.ag-cs-hs-side-title{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;letter-spacing:.02em;color:var(--muted-foreground);white-space:nowrap}' +
    '.ag-cs-hs-dot{width:6px;height:6px;border-radius:999px;background:var(--ag-cs-accent);opacity:.86;flex:none}' +
    '.ag-cs-hs-dot[data-pace="tight"]{background:#F59E0B}' +
    '.ag-cs-hs-dot[data-pace="low"]{background:#EF4444}' +
    '.ag-cs-hs-sync{appearance:none;height:22px;padding:0 8px;border:1px solid var(--_kb);border-radius:6px;background:var(--_tb);box-shadow:var(--_sp);color:var(--muted-foreground);font-family:inherit;font-size:10.5px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background-color .14s ease,border-color .14s ease,color .14s ease}' +
    '.ag-cs-hs-sync:hover:not(:disabled){color:var(--foreground);border-color:var(--ag-cs-border-2);background:var(--ag-cs-hover-wash)}' +
    '.ag-cs-hs-sync:disabled{opacity:.55;cursor:default}' +
    '.ag-cs-hs-pools{display:flex;flex-direction:column;gap:10px;flex:1 1 auto;justify-content:flex-start;min-width:0}' +
    '.ag-cs-hs-pool{display:flex;flex-direction:column;gap:8px;padding:10px 11px;border-radius:var(--ag-cs-r-md);border:1px solid var(--_kb);background:var(--_tb);box-shadow:var(--_sp);min-width:0;transition:var(--_t3),box-shadow .14s ease}' +
    '.ag-cs-hs-pool:hover{border-color:var(--ag-cs-border-2);background:color-mix(in srgb,var(--foreground) 4.8%,var(--card));box-shadow:var(--_sp),0 2px 8px -4px #0000003D}' +
    ':where(html[data-ag-cs-theme="light"],html>body:is(.theme-light,.light-theme,.light)) .ag-cs-hs-pool:hover{box-shadow:inset 0 1px 0 #FFFFFFF5,0 2px 6px -2px #0F172A14}' +
    '.ag-cs-hs-pool-head{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}' +
    '.ag-cs-hs-pool-name{font-size:12px;font-weight:600;line-height:16px;letter-spacing:-.01em;color:var(--foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}' +
    '.ag-cs-hs-pace{flex:none;padding:1px 6px;border-radius:999px;font-size:9.5px;font-weight:600;line-height:14px;border:1px solid var(--_kb);color:var(--muted-foreground);background:color-mix(in srgb,currentColor 7%,#0000)}' +
    '.ag-cs-hs-pace[data-pace="ok"]{color:var(--ag-cs-accent);border-color:color-mix(in srgb,currentColor 26%,var(--_kb))}' +
    '.ag-cs-hs-pace[data-pace="tight"]{color:#FBBF24;border-color:#F59E0B4D}' +
    ':where(html[data-ag-cs-theme="light"],html>body:is(.theme-light,.light-theme,.light)) .ag-cs-hs-pace[data-pace="tight"]{color:#B45309;border-color:#D977064D}' +
    '.ag-cs-hs-pace[data-pace="low"]{color:#F87171;border-color:#EF444452}' +
    ':where(html[data-ag-cs-theme="light"],html>body:is(.theme-light,.light-theme,.light)) .ag-cs-hs-pace[data-pace="low"]{color:#DC2626;border-color:#DC26264D}' +
    '.ag-cs-hs-tracks{display:flex;flex-direction:column;gap:7px;min-width:0}' +
    '.ag-cs-hs-track{display:flex;flex-direction:column;gap:4px;min-width:0}' +
    '.ag-cs-hs-track-row{display:flex;align-items:baseline;justify-content:space-between;gap:6px;min-width:0}' +
    '.ag-cs-hs-track-lbl{flex:none;font-size:10.5px;font-weight:500;line-height:14px;color:var(--muted-foreground);white-space:nowrap}' +
    '.ag-cs-hs-track-val{flex:none;display:inline-flex;align-items:baseline;gap:5px;font-family:var(--ag-cs-mono-stack);font-size:11px;font-weight:600;line-height:14px;color:var(--foreground);font-variant-numeric:tabular-nums}' +
    '.ag-cs-hs-track-eta{font-size:10px;font-weight:400;color:var(--muted-foreground);opacity:.88}' +
    '.ag-cs-hs-bar{position:relative;height:4.5px;border-radius:999px;background:var(--_k1);box-shadow:var(--_kw);overflow:hidden}' +
    '.ag-cs-hs-fill{position:absolute;inset:0 auto 0 0;border-radius:999px;transform-origin:0 50%;background:linear-gradient(90deg,var(--ag-cs-accent),color-mix(in srgb,var(--ag-cs-accent) 72%,#FFF))}' +
    '.ag-cs-hs-pool[data-quota-kind="gemini"] .ag-cs-hs-fill{background:linear-gradient(90deg,#3B82F6,#60A5FA)}' +
    '.ag-cs-hs-pool[data-quota-kind="claude"] .ag-cs-hs-fill{background:linear-gradient(90deg,#D97757,#F29674)}' +
    '.ag-cs-hs-pool[data-quota-kind="other"] .ag-cs-hs-fill{background:linear-gradient(90deg,#14B8A6,#2DD4BF)}' +
    ':where(html[data-ag-cs-theme="light"],html>body:is(.theme-light,.light-theme,.light)){' +
    '& .ag-cs-hs-pool:hover{box-shadow:inset 0 1px 0 #FFFFFFF5,0 2px 6px -2px #0F172A14}' +
    '& .ag-cs-hs-pace[data-pace="tight"]{color:#B45309;border-color:#D977064D}' +
    '& .ag-cs-hs-pace[data-pace="low"]{color:#DC2626;border-color:#DC26264D}' +
    '& .ag-cs-hs-pool[data-quota-kind="gemini"] .ag-cs-hs-fill{background:linear-gradient(90deg,#2563EB,#38BDF8)}' +
    '& .ag-cs-hs-pool[data-quota-kind="claude"] .ag-cs-hs-fill{background:linear-gradient(90deg,#C95D3A,#E57A54)}' +
    '& .ag-cs-hs-pool[data-quota-kind="other"] .ag-cs-hs-fill{background:linear-gradient(90deg,#0D9488,#14B8A6)}' +
    '& .ag-cs-hs-pool .ag-cs-hs-track[data-warn="1"] .ag-cs-hs-track-pct{color:#B45309}' +
    '& .ag-cs-hs-pool .ag-cs-hs-track[data-warn="2"] .ag-cs-hs-track-pct{color:#DC2626}}' +
    '.ag-cs-hs-pool .ag-cs-hs-track[data-warn="1"] .ag-cs-hs-fill{background:linear-gradient(90deg,#D97706,#FBBF24)}' +
    '.ag-cs-hs-pool .ag-cs-hs-track[data-warn="1"] .ag-cs-hs-track-pct{color:#FBBF24}' +
    '.ag-cs-hs-pool .ag-cs-hs-track[data-warn="2"] .ag-cs-hs-fill{background:linear-gradient(90deg,#DC2626,#F87171)}' +
    '.ag-cs-hs-pool .ag-cs-hs-track[data-warn="2"] .ag-cs-hs-track-pct{color:#F87171}' +
    '.ag-cs-hs-empty{padding:20px 6px;font-size:11.5px;line-height:1.45;color:var(--muted-foreground);text-align:center;opacity:.86}' +
    '.ag-cs-hs-side-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--_kd)}' +
    '.ag-cs-hs-summary{display:inline-flex;align-items:center;gap:6px;min-width:0;font-size:11px;font-weight:500;line-height:16px;color:var(--muted-foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.ag-cs-hs-inspect{appearance:none;display:inline-flex;align-items:center;gap:3px;height:22px;padding:0 7px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--ag-cs-accent);font-family:inherit;font-size:11px;font-weight:500;cursor:pointer;white-space:nowrap;flex:none;transition:background-color .14s ease,border-color .14s ease,color .14s ease}' +
    '.ag-cs-hs-inspect:hover{background:color-mix(in srgb,var(--ag-cs-accent) 11%,#0000);border-color:color-mix(in srgb,var(--ag-cs-accent) 28%,#0000)}' +
    '.ag-cs-home-panel[data-ag-hs-anim="expand"] .ag-cs-hs-side{animation:ag-hs-side-in .22s cubic-bezier(.22,1,.36,1) .055s both}' +
    '.ag-cs-home-panel[data-ag-hs-anim="expand"] .ag-cs-hs-fill{animation:ag-hs-bar-in .28s cubic-bezier(.22,1,.36,1) .09s both}' +
    '.ag-cs-home-panel[data-ag-hs-anim="collapse-out"] .ag-cs-hs-side{transition:opacity .11s cubic-bezier(.32,0,.67,0),transform .11s cubic-bezier(.32,0,.67,0);opacity:0;transform:translate3d(10px,0,0)}' +
    '.ag-cs-home-panel[data-ag-hs-anim="collapse-in"] .ag-cs-home-stats{animation:ag-hs-compact-in .18s cubic-bezier(.22,1,.36,1) both}' +
    '@keyframes ag-hs-side-in{0%{opacity:0;transform:translate3d(12px,0,0)}to{opacity:1;transform:translate3d(0,0,0)}}' +
    '@keyframes ag-hs-bar-in{0%{transform:scaleX(0)}to{transform:scaleX(1)}}' +
    '@keyframes ag-hs-compact-in{0%{opacity:.86;transform:translate3d(0,3px,0)}to{opacity:1;transform:translate3d(0,0,0)}}' +
    'html:is([data-ag-cs-motion="off"],[data-ag-cs-perf-mode="performance"],[data-ag-cs-battery-saving="1"]) :is(.ag-cs-hs-side,.ag-cs-hs-fill,.ag-cs-home-stats){animation:none!important;transition:none!important}' +
    '@container (max-width:680px){.ag-cs-hs-split{grid-template-columns:1fr;gap:14px}.ag-cs-hs-side{padding-left:0;border-left:0;padding-top:12px;border-top:1px solid var(--_kd)}}' +
    '@media (max-width:680px){.ag-cs-hs-split{grid-template-columns:1fr;gap:14px}.ag-cs-hs-side{padding-left:0;border-left:0;padding-top:12px;border-top:1px solid var(--_kd)}}';

  const readExpandedPref = (storage) => {
    try {
      return storage?.getItem?.(EXPAND_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  };

  const writeExpandedPref = (storage, expanded) => {
    try {
      storage?.setItem?.(EXPAND_STORAGE_KEY, expanded ? '1' : '0');
    } catch {}
  };

  const isMotionDisabled = (doc, win) => {
    const root = doc?.documentElement;
    if (root?.getAttribute) {
      if (root.getAttribute('data-ag-cs-motion') === 'off') return true;
      if (root.getAttribute('data-ag-cs-perf-mode') === 'performance') return true;
      if (root.getAttribute('data-ag-cs-battery-saving') === '1') return true;
    }
    try {
      const targetWin = win || G;
      if (isFn(targetWin?.matchMedia) && targetWin.matchMedia('(prefers-reduced-motion: reduce)')?.matches) {
        return root?.getAttribute?.('data-ag-cs-ignore-rm') !== '1';
      }
    } catch {}
    return false;
  };

  const syncExpandedAttrs = (panelSeat, panelEl, expanded) => {
    for (const node of [panelSeat, panelEl]) {
      if (!node) continue;
      if (expanded) node.setAttribute?.('data-expanded', '1');
      else node.removeAttribute?.('data-expanded');
    }
  };

  const animStates = typeof WeakMap === 'function' ? new WeakMap() : null;
  const fallbackAnimState = { seq: 0, timerId: 0, cleanTimerId: 0, rafId: 0 };
  const getAnimState = (panelEl) => {
    if (!panelEl || !animStates) return fallbackAnimState;
    let state = animStates.get(panelEl);
    if (!state) {
      state = { seq: 0, timerId: 0, cleanTimerId: 0, rafId: 0 };
      animStates.set(panelEl, state);
    }
    return state;
  };

  const resetPanelInlineAnim = (panelEl) => {
    if (!panelEl) return;
    panelEl.removeAttribute?.('data-ag-hs-anim');
    const st = panelEl.style;
    if (!st) return;
    st.transition = '';
    st.transform = '';
    st.transformOrigin = '';
    st.clipPath = '';
    st.willChange = '';
  };

  const cancelPanelAnim = (panelEl, win) => {
    const state = getAnimState(panelEl);
    state.seq += 1;
    const host = win || G;
    if (state.timerId) {
      try { (host.clearTimeout || G.clearTimeout)(state.timerId); } catch {}
      state.timerId = 0;
    }
    if (state.cleanTimerId) {
      try { (host.clearTimeout || G.clearTimeout)(state.cleanTimerId); } catch {}
      state.cleanTimerId = 0;
    }
    if (state.rafId) {
      try { (host.cancelAnimationFrame || G.cancelAnimationFrame)?.(state.rafId); } catch {}
      state.rafId = 0;
    }
    resetPanelInlineAnim(panelEl);
    return state.seq;
  };

  const syncPrismRim = (win) => {
    const syncFn = win?.__agPrismRimSync || G.__agPrismRimSync;
    if (isFn(syncFn)) {
      try { syncFn(); } catch {}
    }
  };

  const animatePanelToggle = (panelEl, nextExpanded, commitDomFn, doc, win) => {
    const host = win || G;
    const seq = cancelPanelAnim(panelEl, host);
    const state = getAnimState(panelEl);
    const canMeasure = !!(panelEl && isFn(panelEl.getBoundingClientRect));
    const firstRect = canMeasure ? panelEl.getBoundingClientRect() : null;
    const hasGeometry = !!(firstRect && firstRect.width > 0 && firstRect.height > 0);
    const raf = isFn(host.requestAnimationFrame) ? host.requestAnimationFrame.bind(host) : null;
    const setT = isFn(host.setTimeout) ? host.setTimeout.bind(host) : G.setTimeout;

    if (!panelEl || !hasGeometry || !raf || isMotionDisabled(doc, host)) {
      commitDomFn();
      syncPrismRim(host);
      return { animated: false, durationMs: 0, seq };
    }

    if (nextExpanded) {
      commitDomFn();
      syncPrismRim(host);
      const lastRect = panelEl.getBoundingClientRect();
      const dx = Math.round(firstRect.left - lastRect.left);
      const dy = Math.round(firstRect.top - lastRect.top);
      const clipRight = Math.max(0, Math.round(lastRect.width - firstRect.width));
      const clipBottom = Math.max(0, Math.round(lastRect.height - firstRect.height));
      if (clipRight <= 2 && Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
        return { animated: false, durationMs: 0, seq };
      }
      panelEl.setAttribute('data-ag-hs-anim', 'expand');
      const st = panelEl.style;
      st.willChange = 'transform, clip-path';
      st.transition = 'none';
      st.transformOrigin = '0 0';
      st.transform = `translate3d(${dx}px,${dy}px,0)`;
      st.clipPath = `inset(0 ${clipRight}px ${clipBottom}px 0 round 13px)`;
      void panelEl.offsetWidth;
      state.rafId = raf(() => {
        state.rafId = 0;
        if (state.seq !== seq) return;
        st.transition = `transform ${EXPAND_DURATION_MS}ms cubic-bezier(.22,1,.36,1),clip-path ${EXPAND_DURATION_MS}ms cubic-bezier(.22,1,.36,1)`;
        st.transform = 'translate3d(0,0,0)';
        st.clipPath = 'inset(0 0 0 0 round 13px)';
      });
      state.cleanTimerId = setT(() => {
        state.cleanTimerId = 0;
        if (state.seq !== seq) return;
        cancelPanelAnim(panelEl, host);
        syncPrismRim(host);
      }, EXPAND_DURATION_MS + 145);
      return { animated: true, durationMs: EXPAND_DURATION_MS, seq };
    }

    const toggleBtn = panelEl.querySelector?.('[data-ag-hs-expand]');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
    const hasSidePane = !!panelEl.querySelector?.('.ag-cs-hs-side');
    const finishCollapse = () => {
      if (state.seq !== seq) return;
      if (state.rafId) {
        try { (host.cancelAnimationFrame || G.cancelAnimationFrame)?.(state.rafId); } catch {}
        state.rafId = 0;
      }
      resetPanelInlineAnim(panelEl);
      commitDomFn();
      syncPrismRim(host);
      panelEl.setAttribute('data-ag-hs-anim', 'collapse-in');
      const st = panelEl.style;
      st.willChange = 'transform';
      st.transition = 'none';
      st.transformOrigin = '0 0';
      st.transform = 'translate3d(0,0,0) scale(1.015,.994)';
      void panelEl.offsetWidth;
      state.rafId = raf(() => {
        state.rafId = 0;
        if (state.seq !== seq) return;
        st.transition = `transform ${COLLAPSE_SETTLE_MS}ms cubic-bezier(.22,1,.36,1)`;
        st.transform = 'translate3d(0,0,0) scale(1,1)';
      });
      state.cleanTimerId = setT(() => {
        state.cleanTimerId = 0;
        if (state.seq !== seq) return;
        cancelPanelAnim(panelEl, host);
        syncPrismRim(host);
      }, COLLAPSE_SETTLE_MS + 35);
    };

    if (hasSidePane && firstRect.width > COMPACT_WIDTH_PX + 2) {
      const targetClip = Math.max(0, Math.round(firstRect.width - COMPACT_WIDTH_PX));
      panelEl.setAttribute('data-ag-hs-anim', 'collapse-out');
      const st = panelEl.style;
      st.willChange = 'clip-path';
      st.transition = 'none';
      st.clipPath = 'inset(0 0 0 0 round 13px)';
      void panelEl.offsetWidth;
      state.rafId = raf(() => {
        state.rafId = 0;
        if (state.seq !== seq) return;
        st.transition = `clip-path ${COLLAPSE_FADE_MS}ms cubic-bezier(.32,0,.67,0)`;
        st.clipPath = `inset(0 ${targetClip}px 0 0 round 13px)`;
      });
      state.timerId = setT(() => {
        state.timerId = 0;
        finishCollapse();
      }, COLLAPSE_FADE_MS + 8);
      return { animated: true, durationMs: COLLAPSE_FADE_MS + COLLAPSE_SETTLE_MS, seq };
    }

    finishCollapse();
    return { animated: true, durationMs: COLLAPSE_SETTLE_MS, seq };
  };

  const makeEl = (doc, tag, cls, text, attrs) => {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    if (attrs) {
      for (const key in attrs) {
        if (attrs[key] != null) el.setAttribute(key, String(attrs[key]));
      }
    }
    return el;
  };

  const makeSvgIcon = (doc, pathData, viewBox = '0 0 24 24') => {
    if (!isFn(doc?.createElementNS)) return null;
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const pathEl = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    pathEl.setAttribute('d', pathData);
    svg.appendChild(pathEl);
    return svg;
  };

  const createExpandToggleButton = (doc, expanded, lang, onToggle) => {
    const strings = getExpandStrings(lang);
    const tip = expanded ? strings.collapse : strings.expand;
    const btn = makeEl(doc, 'button', 'ag-cs-hs-exp-btn', null, {
      'data-ag-hs-expand': '1',
      'aria-expanded': expanded ? 'true' : 'false',
      'aria-label': tip,
    });
    btn.type = 'button';
    btn.title = tip;
    const iconPath = expanded
      ? 'M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7'
      : 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7';
    const svg = makeSvgIcon(doc, iconPath);
    if (svg) btn.appendChild(svg);
    btn.addEventListener('click', onToggle);
    return btn;
  };

  const resolvePoolTracks = (usageCore, grp, nowMs) => {
    if (!grp || !isFn(usageCore?.quotaWindows)) return [];
    const tracks = [];
    for (const [windowKey, bucket] of usageCore.quotaWindows(grp)) {
      const liveRem = isFn(usageCore.quotaRemaining) ? usageCore.quotaRemaining(bucket, nowMs) : null;
      if (liveRem === null) continue;
      const forecast = isFn(usageCore.quotaForecast) ? usageCore.quotaForecast(bucket, windowKey, nowMs) : null;
      const rawRem = forecast && typeof forecast.remaining === 'number' && Number.isFinite(forecast.remaining) ? forecast.remaining : liveRem;
      const remaining = Math.max(0, Math.min(1, rawRem));
      const resetInMs = forecast && typeof forecast.resetInMs === 'number' && Number.isFinite(forecast.resetInMs) ? forecast.resetInMs : 0;
      tracks.push({ windowKey, remaining, resetInMs });
    }
    return tracks;
  };

  const resolvePaceBadge = (minRem, ui, fb) => {
    if (minRem > 1) return ['idle', '—'];
    if (minRem <= 0.15) return ['low', ui.quotaLow || fb?.[5] || 'Low Quota'];
    if (minRem <= 0.35) return ['tight', ui.quotaTight || fb?.[6] || 'Running Low'];
    return ['ok', ui.quotaHealthy || fb?.[7] || 'Healthy'];
  };

  const renderExpandedOverview = (ctx) => {
    const {
      panel, doc, mainNodes, lang, ui, fb,
      liveQuotaSnap, quotaPending, usageCore,
      quotaCooldownSec = 0,
      onSyncQuota, onInspectQuotas,
    } = ctx;
    const strings = getExpandStrings(lang);
    const nowMs = Date.now();
    const split = makeEl(doc, 'div', 'ag-cs-hs-split', null, { 'data-ag-hs-layout': '2col' });

    const mainCol = makeEl(doc, 'div', 'ag-cs-hs-main');
    for (const node of mainNodes || []) {
      if (node) mainCol.appendChild(node);
    }

    // Use <div role="region"> instead of <aside> so prism-rim-canvas SB_SEL ('aside,...')
    // never misclassifies the right Live Quotas pane as the app sidebar and cuts off the rim.
    const sideCol = makeEl(doc, 'div', 'ag-cs-hs-side', null, { 'data-ag-hs-quotas': '1', role: 'region', 'aria-label': strings.pools });
    const sideHead = makeEl(doc, 'div', 'ag-cs-hs-side-head');
    const sideTitle = makeEl(doc, 'span', 'ag-cs-hs-side-title');
    sideTitle.appendChild(makeEl(doc, 'i', 'ag-cs-hs-dot', null, { 'aria-hidden': 'true' }));
    sideTitle.appendChild(makeEl(doc, 'span', '', strings.pools));
    sideHead.appendChild(sideTitle);

    const cdSec = Number(quotaCooldownSec) > 0 ? Math.ceil(Number(quotaCooldownSec)) : 0;
    const syncLabel = cdSec > 0 ? `${strings.sync} (${cdSec}s)` : strings.sync;
    const syncBtn = makeEl(doc, 'button', 'ag-cs-hs-sync', quotaPending ? (ui.thinkingEllipsis || '…') : syncLabel, { 'data-ag-hs-sync': '1', ...(cdSec > 0 ? { 'data-quota-cooldown': String(cdSec), title: syncLabel } : {}) });
    syncBtn.type = 'button';
    syncBtn.disabled = !!quotaPending;
    syncBtn.addEventListener('click', onSyncQuota);
    sideHead.appendChild(syncBtn);
    sideCol.appendChild(sideHead);

    const poolsWrap = makeEl(doc, 'div', 'ag-cs-hs-pools');
    const resolvedPools = [];
    let overallMinRem = 2;
    for (const grp of liveQuotaSnap?.groups || []) {
      const tracks = resolvePoolTracks(usageCore, grp, nowMs);
      if (!tracks.length) continue;
      let poolMin = 2;
      for (const tr of tracks) {
        if (tr.remaining < poolMin) poolMin = tr.remaining;
        if (tr.remaining < overallMinRem) overallMinRem = tr.remaining;
      }
      resolvedPools.push({ grp, tracks, poolMin });
    }

    if (!resolvedPools.length) {
      poolsWrap.appendChild(makeEl(doc, 'div', 'ag-cs-hs-empty', quotaPending ? strings.loading : strings.empty));
    } else {
      for (const { grp, tracks, poolMin } of resolvedPools) {
        const kind = isFn(usageCore?.quotaGroupKind) ? usageCore.quotaGroupKind(grp) : 'other';
        const [paceKey, paceText] = resolvePaceBadge(poolMin, ui, fb);
        const poolEl = makeEl(doc, 'div', 'ag-cs-hs-pool', null, { 'data-quota-kind': kind });

        const poolHead = makeEl(doc, 'div', 'ag-cs-hs-pool-head');
        const label = isFn(usageCore?.quotaGroupLabel) ? usageCore.quotaGroupLabel(grp, lang) : (grp.name || grp.id || '');
        const nameEl = makeEl(doc, 'span', 'ag-cs-hs-pool-name', label);
        nameEl.title = label;
        poolHead.appendChild(nameEl);
        poolHead.appendChild(makeEl(doc, 'span', 'ag-cs-hs-pace', paceText, { 'data-pace': paceKey }));
        poolEl.appendChild(poolHead);

        const tracksEl = makeEl(doc, 'div', 'ag-cs-hs-tracks');
        for (const tr of tracks) {
          const isWeekly = tr.windowKey === 'weekly';
          const warnAttr = tr.remaining <= 0.15 ? '2' : tr.remaining <= 0.35 ? '1' : null;
          const trackAttrs = { 'data-win': isWeekly ? 'weekly' : '5h' };
          if (warnAttr) trackAttrs['data-warn'] = warnAttr;
          const trackEl = makeEl(doc, 'div', 'ag-cs-hs-track', null, trackAttrs);

          const trackRow = makeEl(doc, 'div', 'ag-cs-hs-track-row');
          trackRow.appendChild(makeEl(doc, 'span', 'ag-cs-hs-track-lbl', isWeekly ? strings.weekly : strings.fiveHour));

          const valWrap = makeEl(doc, 'span', 'ag-cs-hs-track-val');
          valWrap.appendChild(makeEl(doc, 'span', 'ag-cs-hs-track-pct', `${Math.round(tr.remaining * 100)}%`));
          if (tr.resetInMs > 0 && isFn(usageCore?.shortEta)) {
            valWrap.appendChild(makeEl(doc, 'span', 'ag-cs-hs-track-eta', usageCore.shortEta(tr.resetInMs, lang)));
          }
          trackRow.appendChild(valWrap);
          trackEl.appendChild(trackRow);

          const barTrack = makeEl(doc, 'div', 'ag-cs-hs-bar');
          const barFill = makeEl(doc, 'i', 'ag-cs-hs-fill');
          barFill.style.width = `${(tr.remaining * 100).toFixed(1)}%`;
          barTrack.appendChild(barFill);
          trackEl.appendChild(barTrack);
          tracksEl.appendChild(trackEl);
        }
        poolEl.appendChild(tracksEl);
        poolsWrap.appendChild(poolEl);
      }
    }
    sideCol.appendChild(poolsWrap);

    const sideFoot = makeEl(doc, 'div', 'ag-cs-hs-side-foot');
    const summaryEl = makeEl(doc, 'span', 'ag-cs-hs-summary');
    const [overallPaceKey, overallPaceText] = resolvePaceBadge(overallMinRem, ui, fb);
    if (resolvedPools.length) {
      summaryEl.appendChild(makeEl(doc, 'i', 'ag-cs-hs-dot', null, { 'data-pace': overallPaceKey, 'aria-hidden': 'true' }));
      const countText = strings.poolCount.replace('{n}', String(resolvedPools.length));
      summaryEl.appendChild(makeEl(doc, 'span', '', `${countText} · ${overallPaceText}`));
    } else {
      summaryEl.appendChild(makeEl(doc, 'span', '', strings.pools));
    }
    sideFoot.appendChild(summaryEl);

    const inspectBtn = makeEl(doc, 'button', 'ag-cs-hs-inspect', null, { 'data-ag-hs-inspect': '1' });
    inspectBtn.type = 'button';
    inspectBtn.appendChild(makeEl(doc, 'span', '', strings.inspect));
    const chevronSvg = makeSvgIcon(doc, 'M9 6l6 6-6 6');
    if (chevronSvg) inspectBtn.appendChild(chevronSvg);
    inspectBtn.addEventListener('click', onInspectQuotas);
    sideFoot.appendChild(inspectBtn);
    sideCol.appendChild(sideFoot);

    split.appendChild(mainCol);
    split.appendChild(sideCol);
    panel.appendChild(split);
  };

  const api = {
    EXPAND_STORAGE_KEY,
    EXPAND_I18N,
    EXPAND_CSS,
    normalizeExpandLang,
    getExpandStrings,
    readExpandedPref,
    writeExpandedPref,
    isMotionDisabled,
    syncExpandedAttrs,
    cancelPanelAnim,
    animatePanelToggle,
    createExpandToggleButton,
    resolvePoolTracks,
    renderExpandedOverview,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  G.__agPrismHomeExpand = api;
})(typeof globalThis < 'u' ? globalThis : window);
