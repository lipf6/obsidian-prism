// Obsidian Prism — Unified Thought Translator & Polisher Client Runtime

(function (root) {
  'use strict';
  const W = root || (typeof window !== 'undefined' ? window : globalThis);
  if (!W) return;

  const OWNER_ID = 'obsidian-prism-thought', LOCAL_CACHE_KEY = 'ag_prism_thought_zh_cache_v1', VIEW_MODE_STORAGE_KEY = 'ag_prism_thought_view_mode_v1';
  const SHORT_CACHE_KEY = 'ag_prism_short_tr_cache_v1', TITLE_CACHE_KEY = 'ag_prism_title_tr_cache_v1', TOOL_CACHE_KEY = 'ag_prism_tool_tr_cache_v1';
  const SHORT_CACHE_LIMIT = 300, SHORT_CACHE_MAX_BYTES = 16384, SPLIT_SHORT_LIMIT = 600, SPLIT_SHORT_MAX_BYTES = 65536;
  const STYLE_TAG_KEY = 'ag_prism_thought_style_tag_v1', MODEL_TAG_KEY = 'ag_prism_thought_model_tag_v1';
  const MEM_CACHE_LIMIT = 1500, MEM_CACHE_MAX_CHARS = 4 * 1024 * 1024, STORAGE_CACHE_LIMIT = 140, MAX_STORAGE_TOTAL_CHARS = 200000, MAX_STORAGE_ENTRY_CHARS = 32000;
  const STREAM_FLUSH_MS = 60, CHUNK_FADE_TTL_MS = 350, MAX_LIVE_CHUNKS = 10, FINISH_GATE_MS = 450, QUIET_GATE_MS = 900;

  const BLOCK_TAGS = new Set('P,DIV,LI,UL,OL,PRE,BLOCKQUOTE,H1,H2,H3,H4,H5,H6,TR,HR,SECTION,ARTICLE'.split(','));
  const SKIP_TAGS = new Set('SCRIPT,STYLE,BUTTON,SVG,NOSCRIPT'.split(','));

  let currentMode = 'off', triggerTiming = 'preload', currentViewMode = 'immersive', currentLang = '', currentProxyMode = '';
  let translateToolSummaries = false, translateTitles = false, hasExplicitToolSummaries = false, hasExplicitTitles = false;
  let activeStyleTag = '', activeModelTag = '', storedCount = 0, cacheDirty = false, cacheWarmed = false, localCacheLoaded = false;
  let viewModeLoaded = false, hasExplicitHostView = false, scrollBound = false, visBound = false, scrollTimer = null, scanTimer = null;
  let scanBusSeq = 0, scanBusArmedAt = 0, scanBusDelay = 0, scanReschedOnAbort = false, scanReschedDelay = 55;
  let scanSliceGen = 0, scanSliceRaf = 0, scanSliceTimer = null, scanSliceState = null, streamingWatchTimer = null, cachedConvRoot = null, reqSeq = 0;

  const SEL_TRIGGER = 'button[data-testid="thinking-collapsible-trigger"]', SEL_OVERLAY = '.ag-prism-thought-overlay[data-op-thought="1"]';
  const SEL_TOOL_TRIGGERS = '[data-testid="tool-group-collapsible"], [data-testid="worked-for-collapsible"]', SEL_TOOL_ROWS = '[data-testid="tool-call-row"], [data-ag-tool-row="1"]';
  const SEL_TITLE_CONTAINERS = '[data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"], [data-testid="breadcrumb-segment"], [data-ag-vtabs-label], .ag-prism-part-conv-title';
  const A_EXP = 'aria-expanded', A_RDY = 'data-op-zh-ready', A_PND = 'data-op-zh-pending', A_FLD = 'data-op-zh-failed', A_FBK = 'data-op-zh-fallback';
  const A_SIG = 'data-op-zh-sig', A_SRW = 'data-op-show-raw', A_MRW = 'data-op-manual-raw', A_BIL = 'data-op-bilingual', A_PNL = 'data-op-thought-panel';
  const C_OV = 'ag-prism-thought-overlay', C_BD = 'ag-prism-thought-body', C_FB = 'ag-prism-thought-fallback-badge', C_RB = 'ag-prism-thought-retranslate-btn';
  const C_TB = 'ag-prism-thought-raw-toggle', C_EB = 'ag-prism-thought-error-bar', C_ET = 'ag-prism-thought-error-text', C_RT = 'ag-prism-thought-retry-btn';
  const C_PH = 'ag-prism-thought-pending-hint', C_CK = 'ag-prism-thought-chunk', C_TRG = 'ag-prism-thought-trigger-badge', C_TRC = 'ag-prism-thought-trunc-badge';
  const THOUGHT_STYLE_ID = 'ag-prism-thought-css';
  const THOUGHT_CH5_CSS = `html[data-ag-cs-style] .${C_PH}:not([hidden]){display:inline-flex;align-items:center;gap:6px;padding:1px 8px;margin-bottom:5px;border-radius:999px;font-size:11.5px!important;line-height:18px!important;color:var(--secondary-foreground)!important;background:var(--ag-cs-pill-bg);border:1px solid var(--ag-cs-border-1)}`;

  const MAX_SAFE_THOUGHT_CHARS = 48000, SAFE_TRUNCATE_BUDGET = 46000, INFLIGHT_TTL_MS = 185000;

  const ZH_TW_PACK = '原文|收起原文|機翻降級|AI 未就緒，已降級機翻|重新轉譯|轉譯未完成|↻ 重試|機翻中…|AI 轉譯中…|思考輸出中…|收束中…|代理或網路不可達|請求限流冷卻中|金鑰或權限異常|轉譯逾時|後台服務未連線|代理失敗 · 重試|限流冷卻 · 重試|驗證失敗 · 重試|逾時 · 重試|服務離線 · 重試|轉譯失敗 · 重試|已安全分段譯前 {0}k 字（共 {1}k）|免費機翻出口限流（可換節點或切直連）|機翻限流 · 重試|明文 HTTP 未開啟允許開關|明文 HTTP 被攔 · 重試'.split('|');
  const CLIENT_I18N = {
    'zh-CN': '原文|收起原文|机翻降级|AI 未就绪，已降级机翻|重新转译|转译未完成|↻ 重试|机翻中…|AI 转译中…|思考输出中…|收束中…|代理或网络不可达|请求限流冷却中|密钥或权限异常|转译超时|后台服务未连接|代理失败 · 重试|限流冷却 · 重试|鉴权失败 · 重试|超时 · 重试|服务离线 · 重试|转译失败 · 重试|已安全分段译前 {0}k 字（共 {1}k）|免费机翻出口限流（可换节点或切直连）|机翻限流 · 重试|明文 HTTP 未开启允许开关|明文 HTTP 被拦 · 重试'.split('|'),
    'zh-TW': ZH_TW_PACK,
    en: 'Raw|Hide Raw|Fallback|AI unavailable; machine fallback|Retranslate|Translation incomplete|↻ Retry|Translating…|AI polishing…|Streaming…|Settling…|Proxy or network unreachable|Rate-limited (cooling down)|API key or auth error|Translation timed out|Daemon service offline|Proxy error · Retry|Rate limit · Retry|Auth error · Retry|Timed out · Retry|Offline · Retry|Failed · Retry|Translated first {0}k / {1}k chars|Free MT exit rate-limited (switch proxy or use direct)|MT limit · Retry|Plain HTTP blocked (enable allowInsecureHttp)|Plain HTTP · Retry'.split('|'),
    ja: '原文|原文を隠す|機械翻訳代替|AI未設定・機械翻訳代替|再翻訳|翻訳未完了|↻ 再試行|翻訳中…|AI翻訳中…|出力中…|整理中…|プロキシまたは接続不可|レート制限クールダウン中|APIキーまたは認証エラー|翻訳タイムアウト|バックグラウンド未接続|プロキシ失敗 · 再試行|制限中 · 再試行|認証エラー · 再試行|タイムアウト · 再試行|オフライン · 再試行|失敗 · 再試行|先頭 {0}k 字を翻訳済（全 {1}k 字）|無料機械翻訳が制限中（ノード変更か直結へ切替）|機翻制限 · 再試行|平文HTTPがブロックされました|平文HTTP · 再試行'.split('|'),
    ko: '원문|원문 숨기기|기계 번역 대체|AI 미준비로 기계 번역 사용|재번역|번역 미완료|↻ 재시도|번역 중…|AI 다듬는 중…|출력 중…|정리 중…|프록시 또는 네트워크 연결 불가|요청 제한 대기 중|API 키 또는 인증 오류|번역 시간 초과|백그라운드 서비스 오프라인|프록시 오류 · 재시도|요청 제한 · 재시도|인증 실패 · 재시도|시간 초과 · 재시도|오프라인 · 재시도|번역 실패 · 재시도|앞부분 {0}k / 전체 {1}k자 번역 완료|무료 기계 번역 속도 제한(노드 변경 또는 직접 연결)|기계 번역 제한 · 재시도|평문 HTTP가 차단됨(허용 필요)|평문 HTTP · 재시도'.split('|'),
    es: 'Original|Ocultar original|Respaldo MT|IA no disponible; traducción automática|Retraducir|Traducción incompleta|↻ Reintentar|Traduciendo…|Puliendo con IA…|Transmitiendo…|Finalizando…|Proxy o red inaccesible|Límite de tasa (en espera)|Error de clave API o autenticación|Tiempo de espera agotado|Servicio en segundo plano desconectado|Error de proxy · Reintentar|Límite · Reintentar|Error auth · Reintentar|Tiempo agotado · Reintentar|Sin conexión · Reintentar|Error · Reintentar|Primeros {0}k / {1}k caracteres traducidos|Límite en MT gratuita (cambia de nodo o usa conexión directa)|Límite MT · Reintentar|HTTP sin cifrar bloqueado|HTTP bloqueado · Reintentar'.split('|'),
    fr: 'Original|Masquer l’original|Secours MT|IA indisponible ; traduction auto|Retraduire|Traduction incomplète|↻ Réessayer|Traduction…|Affinage IA…|Diffusion…|Finalisation…|Proxy ou réseau inaccessible|Limite atteinte (refroidissement)|Erreur de clé API ou d’authentification|Délai dépassé|Service d’arrière-plan hors ligne|Erreur proxy · Réessayer|Limite · Réessayer|Erreur auth · Réessayer|Délai · Réessayer|Hors ligne · Réessayer|Échec · Réessayer|Premiers {0}k / {1}k caractères traduits|Limite sur la MT gratuite (changez de nœud ou passez en direct)|Limite MT · Réessayer|HTTP en clair bloqué|HTTP bloqué · Réessayer'.split('|'),
    de: 'Original|Original ausblenden|MT-Fallback|KI nicht verfügbar; maschineller Fallback|Neu übersetzen|Übersetzung unvollständig|↻ Erneut|Übersetze…|KI-Feinschliff…|Streaming…|Abschluss…|Proxy oder Netzwerk nicht erreichbar|Rate-Limit (Abkühlung)|API-Schlüssel- oder Auth-Fehler|Zeitüberschreitung|Hintergrunddienst offline|Proxy-Fehler · Erneut|Rate-Limit · Erneut|Auth-Fehler · Erneut|Zeitlimit · Erneut|Offline · Erneut|Fehlgeschlagen · Erneut|Erste {0}k / {1}k Zeichen übersetzt|Gratis-MT-Limit erreicht (Proxy wechseln oder Direktverbindung)|MT-Limit · Erneut|Klartext-HTTP blockiert|HTTP blockiert · Erneut'.split('|'),
    tr: 'Ham|Ham Gizle|Yedek|YZ kullanılamıyor; makine yedeği|Yeniden çevir|Çeviri tamamlanmadı|↻ Tekrar|Çevriliyor…|YZ iyileştiriyor…|Akışta…|Sonlanıyor…|Proxy veya ağ erişilemiyor|Hız sınırı (beklemede)|API anahtarı veya kimlik hatası|Çeviri zaman aşımına uğradı|Arka plan servisi çevrimdışı|Proxy hatası · Tekrar|Hız sınırı · Tekrar|Kimlik hatası · Tekrar|Zaman aşımı · Tekrar|Çevrimdışı · Tekrar|Başarısız · Tekrar|İlk {0}k / {1}k karakter çevrildi|Ücretsiz MT hız sınırı (düğümü değiştirin veya doğrudan bağlanın)|MT sınırı · Tekrar|Düz HTTP engellendi|HTTP engelli · Tekrar'.split('|'),
    vi: 'Gốc|Ẩn gốc|Dự phòng|AI không khả dụng; dùng dịch máy|Dịch lại|Bản dịch chưa xong|↻ Thử lại|Đang dịch…|AI đang trau chuốt…|Đang truyền…|Đang hoàn tất…|Không thể kết nối proxy/mạng|Bị giới hạn tốc độ (đang chờ)|Lỗi API key hoặc xác thực|Quá thời gian dịch|Dịch vụ nền ngoại tuyến|Lỗi proxy · Thử lại|Giới hạn · Thử lại|Lỗi xác thực · Thử lại|Hết giờ · Thử lại|Ngoại tuyến · Thử lại|Thất bại · Thử lại|Đã dịch {0}k / {1}k ký tự đầu|Dịch máy miễn phí bị giới hạn (đổi proxy hoặc dùng trực tiếp)|Giới hạn MT · Thử lại|HTTP thường bị chặn (bật allowInsecureHttp)|HTTP thường · Thử lại'.split('|'),
    'pt-BR': 'Original|Ocultar original|Reserva MT|IA indisponível; tradução automática|Retraduzir|Tradução incompleta|↻ Tentar de novo|Traduzindo…|IA refinando…|Transmitindo…|Concluindo…|Proxy ou rede inacessível|Limite de taxa (aguardando)|Erro de chave API ou autenticação|Tempo de tradução esgotado|Serviço em segundo plano offline|Erro de proxy · Tentar|Limite de taxa · Tentar|Erro de auth · Tentar|Tempo esgotado · Tentar|Offline · Tentar|Falhou · Tentar|Primeiros {0}k / {1}k caracteres traduzidos|Limite na MT gratuita (troque o nó ou use conexão direta)|Limite MT · Tentar|HTTP simples bloqueado (ative allowInsecureHttp)|HTTP simples · Tentar'.split('|'),
  };

  const memCache = new Map();
  let memCacheChars = 0;
  const entryCost = (k, v) => String(k || '').length + String(v || '').length;
  function deleteMemCacheKey(k) {
    if (!memCache.has(k)) return false;
    memCacheChars = Math.max(0, memCacheChars - entryCost(k, memCache.get(k)));
    return memCache.delete(k);
  }
  function clearMemCacheStore() {
    memCache.clear();
    memCacheChars = 0;
  }
  function getMemCache(k) {
    if (!memCache.has(k)) return undefined;
    const v = memCache.get(k);
    memCache.delete(k);
    memCache.set(k, v);
    return v;
  }
  function setMemCache(k, v) {
    if (!k || typeof v !== 'string') return;
    const cost = entryCost(k, v);
    if (memCache.has(k)) {
      memCacheChars = Math.max(0, memCacheChars - entryCost(k, memCache.get(k)));
      memCache.delete(k);
    }
    while (memCache.size >= MEM_CACHE_LIMIT || (memCache.size > 0 && memCacheChars + cost > MEM_CACHE_MAX_CHARS)) {
      const oldest = memCache.keys().next().value;
      if (oldest === undefined) break;
      memCacheChars = Math.max(0, memCacheChars - entryCost(oldest, memCache.get(oldest)));
      memCache.delete(oldest);
    }
    memCache.set(k, v);
    memCacheChars += cost;
  }
  if (W.__agPrismThought && W.__agPrismThought.__memCache instanceof Map) {
    for (const [k, v] of W.__agPrismThought.__memCache.entries()) setMemCache(k, v);
  }
  try { W.__agPrismThought?.destroy?.(); } catch {}

  const failedSigs = new Map();
  const inflightBySig = new Map();
  const trackedWaitPanels = new Map();
  const trackedStreamingTriggers = new Map();
  const streamingObservers = new WeakMap();
  const waitPanelObservers = new WeakMap();
  const toolSummaryRecords = new Set();
  const toolSummaryNodeMap = new WeakMap();
  const toolSummaryCache = new Map();
  const toolTemplateCache = new Map();
  const paraCache = new Map();
  const toolBatchInflight = new Map();
  const toolSummaryFailedUntil = new Map();
  const titleRecords = new Set();
  const titleNodeMap = new WeakMap();
  const titleCache = new Map();
  const titleBatchInflight = new Map();
  const titleFailedUntil = new Map();
  const observedTitleRoots = new Set();
  const TITLE_CONTAINER_TIDS = new Set(['conversation-row-sidebar', 'conversation-row-history', 'breadcrumb-segment']);
  let titleObserver = null, titleScanTimer = null, titleInternalMutDepth = 0, fastBusUnsub = null, fastMutDepth = 0;
  const panelMeta = new WeakMap(), rawCacheMap = new WeakMap(), lockedHeights = new WeakMap(), panelFileMaps = new WeakMap();
  const panelActiveEntry = new WeakMap(), panelStreamStates = new WeakMap(), panelSettleTimers = new WeakMap();

  const K_TC = 'textContent', K_NV = 'nodeValue', K_CN = 'childNodes', K_FC = 'firstChild', K_PE = 'parentElement';
  const K_NS = 'nextElementSibling', K_OD = 'ownerDocument', K_IC = 'isConnected', K_ST = 'style', K_CV = 'checkVisibility';
  const low = (s) => String(s || '').toLowerCase();
  const trm = (s) => String(s || '').trim();
  const docRoot = () => (typeof document !== 'undefined' ? document.documentElement : null);
  const tc = (e) => (e ? e[K_TC] : '');
  const stc = (e, v) => { if (e) e[K_TC] = v; };
  const isConn = (e) => Boolean(e && e[K_IC] !== false);
  const docOf = (e) => (e && e[K_OD]) || document;
  const nextSib = (e) => e && e[K_NS];
  const parEl = (e) => e && e[K_PE];
  const ga = (e, k) => (e && e.getAttribute ? e.getAttribute(k) : null);
  const hasAttr = (e, k) => (e ? (typeof e.hasAttribute === 'function' ? e.hasAttribute(k) : ga(e, k) !== null) : false);
  const sa = (e, k, v) => {
    if (e && e.setAttribute) {
      const s = String(v);
      if (ga(e, k) !== s) e.setAttribute(k, s);
    }
  };
  const ra = (e, k) => { if (e && e.removeAttribute && hasAttr(e, k)) e.removeAttribute(k); };
  const raList = (e, ks) => { for (let i = 0; i < ks.length; i++) ra(e, ks[i]); };
  const markNoTr = (e) => {
    const fn=W.__agPrismThirdPartyGuard?.markNoTranslate;if(fn)return fn(e);
    for(const s of'translate=no,data-no-translate=true,data-ag-localization-skip=true,data-agy-no-translate=true,data-antigravity-zh-skip=1,data-agi18n-ignore=true'.split(',')){const p=s.split('=');sa(e,p[0],p[1]);}
    return e;
  };
  const ce = (d, t, cls) => { const e = d.createElement(t); if (cls) e.className = cls; return e; };
  const ctn = (d, s) => d.createTextNode(s);
  const ap = (p, c) => p.appendChild(c);
  const clearEl = (e) => { while (e && e[K_FC]) e.removeChild(e[K_FC]); };
  const getTnStr = (tn) => (tn ? tn[K_NV] ?? tn[K_TC] ?? '' : '');
  const setTn = (tn, v) => { if (!tn) return; if (K_NV in tn) tn[K_NV] = v; if (K_TC in tn && tn[K_TC] !== v) tn[K_TC] = v; };
  const appendTn = (tn, d) => { if (!tn || !d) return; if (typeof tn.appendData === 'function') tn.appendData(d); else setTn(tn, getTnStr(tn) + d); };
  const qsa = (s) => (typeof document !== 'undefined' ? document.querySelectorAll(s) : []);
  const onClk = (e, fn) => e.addEventListener('click', fn);
  const stopEv = (ev) => { ev?.preventDefault?.(); ev?.stopPropagation?.(); };
  const unlockHeight = (p) => { if (!p) return; lockedHeights.delete(p); if (p[K_ST]?.minHeight) p[K_ST].removeProperty('min-height'); };
  function queryTriggers() {
    if (typeof document === 'undefined') return [];
    if (!isConn(cachedConvRoot)) cachedConvRoot = document.querySelector?.('[data-testid="conversation-view"]') || null;
    const scope = cachedConvRoot?.querySelectorAll ? cachedConvRoot : document, list = scope.querySelectorAll(SEL_TRIGGER);
    return list?.length ? list : scope !== document ? qsa(SEL_TRIGGER) : [];
  }
  const hlItems = []; let hlTimer = null, hlBks = null;
  function getCssHlBuckets() {
    if (hlBks) return hlBks;
    const c = W.CSS || (typeof CSS !== 'undefined' ? CSS : null), H = W.Highlight || (typeof Highlight === 'function' ? Highlight : null);
    if (!c?.highlights?.set || typeof H !== 'function' || typeof document === 'undefined' || !document.createRange) return null;
    hlBks = [];
    for (let i = 0; i < 5; i++) { const nm = `ag-stream-f${i}`; let h = c.highlights.get?.(nm); if (!h) c.highlights.set(nm, (h = new H())); hlBks.push(h); }
    return hlBks;
  }
  function dropHlItem(it, bs) { if (bs && it.b >= 0) { try { bs[it.b].delete(it.r); } catch (_) {} } it.b = -1; }
  function clearPanelHlItems(panel) {
    if (!hlItems.length) return;
    const bs = getCssHlBuckets();
    for (let i = hlItems.length - 1; i >= 0; i--) if (!panel || hlItems[i].p === panel) { dropHlItem(hlItems[i], bs); hlItems.splice(i, 1); }
    if (!hlItems.length && hlTimer) { clearTimeout(hlTimer); hlTimer = null; }
  }
  function stepHlFade() {
    hlTimer = null;
    const bs = !isMotionOff() && currentMode !== 'off' ? getCssHlBuckets() : null;
    if (!hlItems.length || !bs) return clearPanelHlItems(null);
    const now = nowMs();
    for (let i = hlItems.length - 1; i >= 0; i--) {
      const it = hlItems[i], val = getTnStr(it.tn), age = now - it.at;
      if (!isConn(it.p) || val.length < it.e || age >= 300) { dropHlItem(it, bs); hlItems.splice(i, 1); }
      else { const nb = Math.min(4, 1 + Math.max(0, (age / 75) | 0)); if (it.b !== nb) { dropHlItem(it, bs); try { bs[nb].add(it.r); it.b = nb; } catch (_) {} } }
    }
    if (hlItems.length) (hlTimer = setTimeout(stepHlFade, 64))?.unref?.();
  }
  function pushHlSlice(panel, doc, tn, s, e, now, bs) {
    if (!bs || e <= s || !doc?.createRange) return;
    const last = hlItems[hlItems.length - 1];
    if (last && last.p === panel && last.tn === tn && last.e === s && now - last.at <= 42) {
      try { if (last.r.startOffset !== last.s) last.r.setStart(tn, last.s); last.r.setEnd(tn, (last.e = e)); return; } catch (_) {}
    }
    while (hlItems.length >= 24) dropHlItem(hlItems.shift(), bs);
    try {
      const r = doc.createRange(); r.setStart(tn, s); r.setEnd(tn, e); bs[1].add(r);
      hlItems.push({ p: panel, tn, r, s, e, b: 1, at: now });
      if (!hlTimer) (hlTimer = setTimeout(stepHlFade, 64))?.unref?.();
    } catch (_) {}
  }
  let syncHydrateBudget = 99, hydrateHandle = null; const hydrateQueue = [];
  function clearHydrateQueue() { if (hydrateHandle) { clearTimeout(hydrateHandle); hydrateHandle = null; } hydrateQueue.length = 0; }
  const SCAN_SLICE_BUDGET_MS = 4;
  const nowMs = () => (W.Date?.now ? W.Date.now() : Date.now());
  const perfNow = () => (W.performance?.now ? W.performance.now() : typeof performance !== 'undefined' && performance.now ? performance.now() : nowMs());
  const isMotionOff = () => { try { return ga(docRoot(), 'data-ag-cs-motion') === 'off' || W.__agPrism?.getState?.()?.cfg?.motionLevel === 'off'; } catch (_) { return false; } };
  const getRafFn = () => (W.requestAnimationFrame ? W.requestAnimationFrame.bind(W) : typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
  const getCafFn = () => (W.cancelAnimationFrame ? W.cancelAnimationFrame.bind(W) : typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null);
  const canUseSmoothStream = () => Boolean(getRafFn()) && !isMotionOff();
  function clearPanelStreamState(panel) {
    if (!panel) return;
    const t = panelSettleTimers.get(panel);
    if (t) { clearTimeout(t); panelSettleTimers.delete(panel); }
    panelStreamStates.delete(panel); clearPanelHlItems(panel);
  }

  function normalizeLangCode(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') return '';
    if (s === 'yue' || s.startsWith('yue-') || s === 'zh-yue' || s.includes('cantonese')) return 'zh-CN';
    if (/^zh-(tw|hk|mo|hant)/.test(s) || s === 'tw' || s === 'hant') return 'zh-TW';
    if (/^zh(?:\b|-)/.test(s)) return 'zh-CN';
    if (/^(ja|jp)(?:\b|-)/.test(s) || s === 'japanese') return 'ja';
    if (/^(ko|kr)(?:\b|-)/.test(s) || s === 'korean') return 'ko';
    if (/^es(?:\b|-)/.test(s) || s === 'spanish') return 'es';
    if (/^fr(?:\b|-)/.test(s) || s === 'french') return 'fr';
    if (/^de(?:\b|-)/.test(s) || s === 'german') return 'de';
    if (/^tr(?:\b|-)/.test(s) || s === 'turkish' || s === 'türkçe') return 'tr';
    if (/^vi(?:\b|-)/.test(s) || s === 'vietnamese' || s === 'tiếng việt' || s === 'tieng viet') return 'vi';
    if (/^pt(?:-br)?(?:\b|-)/.test(s) || s === 'portuguese' || s === 'português' || s === 'portugues') return 'pt-BR';
    return /^en(?:\b|-)/.test(s) || s === 'english' ? 'en' : '';
  }
  function resolveActiveLang(explicitLang) {
    const fromArg = normalizeLangCode(explicitLang);
    if (fromArg) return fromArg;
    const argIsAuto = typeof explicitLang === 'string' && explicitLang.trim().toLowerCase() === 'auto';
    const navLang = () => normalizeLangCode((W && 'navigator' in W ? W.navigator : null)?.language || '');
    try {
      const rootEl = docRoot();
      const csLang = rootEl && (normalizeLangCode(ga(rootEl, 'data-ag-cs-lang')) || normalizeLangCode(ga(rootEl, 'data-ag-prism-lang')));
      if (csLang) return csLang;
      const rawStateLang = W.__agPrism?.getState?.()?.cfg?.language, stateLang = normalizeLangCode(rawStateLang);
      if (stateLang) return stateLang;
      if (argIsAuto || (typeof rawStateLang === 'string' && rawStateLang.trim().toLowerCase() === 'auto')) return navLang() || 'en';
    } catch (_) {}
    if (currentLang) return currentLang;
    try { const nl = navLang(); if (nl) return nl; } catch (_) {}
    return 'zh-CN';
  }
  const getClientPack = (explicitLang) => CLIENT_I18N[resolveActiveLang(explicitLang)] || CLIENT_I18N.en;
  function isDocHiddenOrSleep() {
    try {
      return Boolean((typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')) || ga(docRoot(), 'data-ag-prism-mode') === 'chat');
    } catch (_) { return false; }
  }

function disconnectWaitPanelObserver(panel) {
if (!panel) return;
const obs = waitPanelObservers.get(panel);
if (obs) { try { obs.disconnect(); } catch (_) {} waitPanelObservers.delete(panel); }
}
function untrackStreamingTrigger(btn) {
if (!btn) return;
trackedStreamingTriggers.delete(btn);
const obs = streamingObservers.get(btn);
if (obs) { try { obs.disconnect(); } catch (_) {} streamingObservers.delete(btn); }
if (!trackedStreamingTriggers.size && streamingWatchTimer) { clearTimeout(streamingWatchTimer); streamingWatchTimer = null; }
}
function clearAllStreamingWatchers() {
if (streamingWatchTimer) { clearTimeout(streamingWatchTimer); streamingWatchTimer = null; }
for (const btn of Array.from(trackedStreamingTriggers.keys())) untrackStreamingTrigger(btn);
trackedStreamingTriggers.clear();
}
function checkTrackedStreamingTriggers() {
streamingWatchTimer = null;
if (currentMode === 'off' || isDocHiddenOrSleep()) return;
const now = nowMs();
let wokeAny = false;
for (const [btn, rec] of Array.from(trackedStreamingTriggers.entries())) {
if (!isConn(btn) || now - rec.at > 300000) { untrackStreamingTrigger(btn); continue; }
if (!isTriggerStreaming(btn)) { untrackStreamingTrigger(btn); wokeAny = true; }
else { const panel = nextSib(btn); if (panel) { const stp = quickPanelStamp(panel); if (stp !== rec.stp) { rec.stp = stp; rec.lastMut = now; } } }
}
if (wokeAny) scheduleScan(25);
if (trackedStreamingTriggers.size > 0 && currentMode !== 'off' && !isDocHiddenOrSleep()) { streamingWatchTimer = setTimeout(checkTrackedStreamingTriggers, 480); streamingWatchTimer?.unref?.(); }
}
function trackStreamingTrigger(btn, panel) {
if (!btn || currentMode === 'off') return;
const now = nowMs(), stp = panel ? quickPanelStamp(panel) : '', existing = trackedStreamingTriggers.get(btn);
if (existing) existing.stp = stp; else trackedStreamingTriggers.set(btn, { at: now, lastMut: now, stp });
const MO = W.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
if (MO && !streamingObservers.has(btn)) {
try {
let last = 0, tm = 0;
const run = () => { tm = 0; last = nowMs(); if (currentMode === 'off') { untrackStreamingTrigger(btn); return; } if (!isConn(btn) || !isTriggerStreaming(btn)) { untrackStreamingTrigger(btn); scheduleScan(25); } };
const obs = new MO(() => { if (currentMode === 'off') { untrackStreamingTrigger(btn); return; } if (!tm && nowMs() - last >= 48) run(); else if (!tm) { tm = setTimeout(run, 48); tm?.unref?.(); } });
obs.observe(btn, { attributes: true, attributeFilter: ['class', 'aria-expanded', 'data-op-thought-state', 'data-ag-cs-spark-streaming'], characterData: true, childList: true, subtree: true });
streamingObservers.set(btn, { disconnect() { if (tm) { clearTimeout(tm); tm = 0; } obs.disconnect(); } });
} catch (_) {}
}
if (!streamingWatchTimer && !isDocHiddenOrSleep()) { streamingWatchTimer = setTimeout(checkTrackedStreamingTriggers, 480); streamingWatchTimer?.unref?.(); }
}
function setPanelWaitTimer(panel, btn, fn, delayMs) {
if (!panel) return;
clearPanelWaitTimer(panel);
const MO = W.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
if (MO && !waitPanelObservers.has(panel)) {
try {
let last = 0, tm = 0;
const pending = [];
const flush = () => {
tm = 0; last = nowMs();
const batch = pending.splice(0, pending.length);
if (currentMode === 'off') { disconnectWaitPanelObserver(panel); return; }
for (let i = 0; i < batch.length; i++) {
const tgt = batch[i], el = tgt && tgt.nodeType === 1 ? tgt : parEl(tgt);
if (el && (isOverlayOrIgnoredElement(el) || el.closest?.('[data-prism-ignore], [data-op-thought]'))) continue;
const m = panelMeta.get(panel);
if (m) m.c = last;
break;
}
};
const obs = new MO((records) => {
if (currentMode === 'off') { disconnectWaitPanelObserver(panel); return; }
for (let i = 0; i < records.length && pending.length < 64; i++) if (records[i]?.target) pending.push(records[i].target);
if (!pending.length) return;
if (!tm && nowMs() - last >= 48) flush(); else if (!tm) { tm = setTimeout(flush, 48); tm?.unref?.(); }
});
obs.observe(panel, { characterData: true, childList: true, subtree: true });
waitPanelObservers.set(panel, { disconnect() { if (tm) { clearTimeout(tm); tm = 0; } pending.length = 0; obs.disconnect(); } });
} catch (_) {}
}
const t = setTimeout(() => { trackedWaitPanels.delete(panel); disconnectWaitPanelObserver(panel); fn(); }, delayMs);
trackedWaitPanels.set(panel, { t, b: btn });
}
function clearPanelWaitTimer(panel) {
disconnectWaitPanelObserver(panel);
const rec = trackedWaitPanels.get(panel);
if (!rec) return;
clearTimeout(rec.t);
trackedWaitPanels.delete(panel);
}

  function findTriggerForPanel(panel) {
    if (!panel) return null;
    const prev = panel.previousElementSibling;
    if (prev && ga(prev, 'data-testid') === 'thinking-collapsible-trigger') return prev;
    const triggers = queryTriggers();
    for (let i = 0; i < triggers.length; i++) {
      if (nextSib(triggers[i]) === panel) return triggers[i];
    }
    return null;
  }

  function isPanelCurrentlyExpanded(panel) {
    if (!panel) return false;
    if (ga(panel.previousElementSibling, A_EXP) === 'true') return true;
    const triggers = queryTriggers();
    for (let i = 0; i < triggers.length; i++) {
      if (nextSib(triggers[i]) === panel) return ga(triggers[i], A_EXP) === 'true';
    }
    return false;
  }

  function clearAllWaitTimers(onlyCollapsed = false) {
    for (const [panel, rec] of trackedWaitPanels.entries()) {
      const expanded = ga(rec.b, A_EXP) === 'true' || isPanelCurrentlyExpanded(panel);
      if (onlyCollapsed && expanded) continue;
      clearTimeout(rec.t);
      trackedWaitPanels.delete(panel);
      disconnectWaitPanelObserver(panel);
      if (!expanded) clearPendingKeepRaw(panel);
    }
  }

  function cancelCollapsedInflightRequests() {
    clearAllWaitTimers(true);
    for (const [sig, entry] of inflightBySig.entries()) {
      const kept = [];
      for (let i = 0; i < entry.ps.length; i++) {
        const p = entry.ps[i];
        if (isConn(p) && isPanelCurrentlyExpanded(p)) kept.push(p);
        else if (p) clearPendingKeepRaw(p);
      }
      entry.ps = kept;
      if (!kept.length) {
        cancelTranslateRequest(entry);
        inflightBySig.delete(sig);
      }
    }
  }

  function findChildByClass(parent, cls) {
    const chs = parent && parent.children;
    if (!chs) return null;
    for (let i = 0; i < chs.length; i++) {
      if (chs[i] && chs[i].classList && chs[i].classList.contains(cls)) return chs[i];
    }
    return null;
  }

  function normalizeTextKey(str) {
    return String(str || '')
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n+/g, '\n')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .join('\n')
      .trim();
  }

  function canonicalizeSkeleton(str) {
    return String(str || '')
      .replace(/\r\n/g, '\n')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[^a-zA-Z0-9\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af]+/g, '')
      .toLowerCase();
  }

  function computeSkelBody(norm) {
    if (!norm) return '';
    const skel = canonicalizeSkeleton(norm) || norm;
    let h = 2166136261;
    for (let i = 0; i < skel.length; i++) {
      h ^= skel.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `_v3_${(h >>> 0).toString(36)}_${skel.length}`;
  }

  function countScripts(str) {
    let lw = 0, lc = 0, cjk = 0, kana = 0, han = 0, run = 0;
    for (let i = 0, n = str.length; i < n; i++) {
      const c = str.charCodeAt(i);
      if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) { lc++; if (++run === 3) lw++; }
      else { run = 0; if (c >= 0x4e00 && c <= 0x9fa5) cjk++; else if (c >= 0x3040 && c <= 0x30ff) kana++; else if (c >= 0xac00 && c <= 0xd7af) han++; }
    }
    return { lw, lc, cjk, kana, han };
  }

  function hasForeignProseParagraph(prose, tl) {
    const paras = prose.split(/\n+/);
    for (let i = 0; i < paras.length; i++) {
      const para = paras[i].trim();
      if (!para) continue;
      const c = countScripts(para);
      if (tl === 'ja') {
        if ((c.lw >= 6 && c.kana < c.lw * 1.5) || (c.cjk >= 12 && c.kana === 0)) return true;
      } else if (tl === 'ko') {
        if ((c.lw >= 6 && c.han < c.lw * 1.5) || (c.cjk >= 12 && c.han === 0) || c.kana >= 6) return true;
      } else if (tl === 'en') {
        if (c.cjk + c.kana + c.han >= 4) return true;
      } else if ((c.lw >= 6 && c.cjk < c.lw * 1.5) || c.kana >= 6 || c.han >= 6) {
        return true;
      }
    }
    return false;
  }

  function isAlreadyTargetLang(norm, targetLang = currentLang) {
    if (!norm || norm.length < 4) return true;
    const sample = norm.length > MAX_SAFE_THOUGHT_CHARS ? norm.slice(0, MAX_SAFE_THOUGHT_CHARS) : norm;
    const tl = normalizeLangCode(targetLang) || resolveActiveLang();
    const prose = sample
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`[^`\n]+`/g, ' ')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[A-Za-z]:[\\/][^\s"'<>|]+/g, ' ')
      .replace(/(?:\/[A-Za-z0-9._-]+){2,}/g, ' ');
    if (!prose.trim()) return true;

    const c = countScripts(prose);
    const totalAlpha = c.lc + c.cjk + c.kana + c.han;

    if (tl === 'en') {
      if (c.cjk + c.kana + c.han >= 4) return false;
      if (totalAlpha < 4) return true;
      return c.cjk + c.kana + c.han < 4;
    }

    if (totalAlpha < 10) return true;

    if (tl === 'ja') {
      if (c.lw >= 8 || hasForeignProseParagraph(prose, 'ja')) return false;
      return c.kana >= 8;
    }

    if (tl === 'ko') {
      if (c.lw >= 8 || hasForeignProseParagraph(prose, 'ko')) return false;
      return c.han >= 8;
    }

    if (tl === 'es' || tl === 'fr' || tl === 'de' || tl === 'tr' || tl === 'vi' || tl === 'pt-BR') return false;

    if (c.lw >= 8 || c.kana >= 6 || c.han >= 6 || hasForeignProseParagraph(prose, tl)) {
      return false;
    }

    if (tl === 'zh-TW') return false;

    return c.lw < 6 && c.kana < 4 && c.han < 4 && c.cjk >= 6;
  }

  function sliceThoughtForSafeSend(rawText) {
    const text = String(rawText || '').trim();
    if (text.length <= MAX_SAFE_THOUGHT_CHARS) {
      return { text, truncated: false, totalChars: text.length, sentChars: text.length };
    }
    const hardEnd = Math.min(text.length, SAFE_TRUNCATE_BUDGET);
    const minCut = Math.floor(SAFE_TRUNCATE_BUDGET * 0.7);
    let cut = text.lastIndexOf('\n\n', hardEnd);
    if (cut < minCut) cut = text.lastIndexOf('\n', hardEnd);
    if (cut < minCut) cut = text.lastIndexOf(' ', hardEnd);
    if (cut < minCut) cut = hardEnd;
    const head = text.slice(0, cut).trim() || text.slice(0, hardEnd);
    return { text: head, truncated: true, totalChars: text.length, sentChars: head.length };
  }

  const ciPat = (s) => s.replace(/(?<!\\)[a-z]/g, (c) => `[${c.toUpperCase()}${c}]`);
  const R = String.raw;
  const TOOL_PROTECT_RE = new RegExp([
    R`\x60[^\x60\n]+\x60`,
    ciPat(R`\bexited\s+with\s+(?:exit\s+)?code\s+-?\d+\b`),
    ciPat(R`\bexit\s+code\s+-?\d+\b`),
    R`\bHTTP\s+\d{3}\b`,
    ciPat('(?:https?|file|socks5h?)') + R`://[^\s\x22\x27<>()]+`,
    R`[A-Za-z]:[\\/][^\s\x22\x27<>|]+`,
    R`(?<![A-Za-z0-9_])(?:\.{1,2}/|/)(?:[A-Za-z0-9_.@-]+/)*[A-Za-z0-9_.@-]+(?:#L\d+(?:-L?\d+)?|:\d+(?:-\d+)?(?::\d+)?)?`,
    R`(?<![A-Za-z0-9_./\\-])(?:[A-Za-z0-9_.@-]+/)+[A-Za-z0-9_.@-]+(?:#L\d+(?:-L?\d+)?|:\d+(?:-\d+)?(?::\d+)?)?`,
    R`#[Ll]\d+(?:-[Ll]?\d+)?\b`,
    R`\bL\d+-L?\d+\b`,
    R`(?<!\w):\d+(?:-\d+)(?::\d+)?\b`,
    R`(?<![A-Za-z0-9_./\\-])[A-Za-z0-9_][A-Za-z0-9_.-]*\.[A-Za-z][A-Za-z0-9]{0,7}(?:#L\d+(?:-L?\d+)?|:\d+(?:-\d+)?)?(?![A-Za-z0-9_])`,
    R`(?<=^|[\s([{\x22\x27])--?[A-Za-z][A-Za-z0-9_-]*(?:=[^\s)\]}\x22\x27]+)?`,
    R`\b[A-Za-z0-9]+(?:_[A-Za-z0-9]+)+\b`,
    R`\b(?:[a-z]+[A-Z][A-Za-z0-9]*|[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*)\b`,
    R`\b[A-Za-z_][A-Za-z0-9_]*\(\)`,
    R`\b(?:` + ciPat('xlsx|xls|docx|pptx|csv|tsv|json|jsonl|yaml|yml|toml|xml|html|htm|css|scss|less|mjs|cjs|jsx|tsx|pyc|cpp|hpp|ps1|bat|cmd|sql|mdx|txt|pdf|png|jpg|jpeg|webp|svg|gif|ico|zip|tar|tgz|rar|env|ini|cfg|conf|diff|patch|exe|dll|dylib|wasm|ipynb|parquet|sqlite') + R`)\b`,
  ].join('|'), 'g');
  const TOOL_VERB_RE =
    /\b(?:read|reading|write|writing|wrote|edit|editing|edited|inspect|inspecting|inspected|check|checking|checked|list|listing|listed|search|searching|searched|find|finding|found|run|running|ran|open|opening|opened|view|viewing|viewed|create|creating|created|delete|deleting|deleted|update|updating|updated|analyze|analyzing|analyzed|explore|exploring|explored|finished|failed|completed|scanning|scanned|loading|loaded|fix|fixing|fixed|refactor|refactoring|refactored|optimize|optimizing|optimized|debug|debugging|debugged|add|adding|added|remove|removing|removed|build|building|built|deploy|deploying|deployed|test|testing|tested|implement|implementing|implemented|migrate|migrating|migrated|upgrade|upgrading|upgraded|setup|configure|configuring|configured|design|designing|plan|planning|review|reviewing|investigate|investigating|resolve|resolving|improve|improving|clean|cleaning|support|enable|disable|translate|translating|handle|handling|parse|parsing|render|rendering|sync|syncing|patch|patching|harden|hardening)\b/i;

  const TITLE_TIME_RE =
    /^(?:just\s+now|now|today|yesterday|tomorrow|last\s+(?:week|month|year)|this\s+(?:week|month|year)|\d+\s*(?:s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|wk|wks|week|weeks|mo|mos|month|months|y|yr|yrs|year|years)(?:\s+ago)?|\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?|\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,?\s+\d{4})?)$/i;
  const TITLE_NUM_SYM_RE = /^[\d\s.,:%$€£¥#+\-\x2f\x2a=()[\]{}<>_|\\~\x60!?\x27\x22@^&vV]+$/;
  const TITLE_PATH_OR_URL_RE = /^(?:(?:https?|file):\/\/\S+|[A-Za-z]:[\\/]\S+|(?:~\/|\.\.?\/|\/)\S+|[A-Za-z0-9_.-]+\.[A-Za-z][A-Za-z0-9]{0,7}(?:#L\d+(?:-L?\d+)?|:\d+(?:-\d+)?)?)$/i;
  const TITLE_SLUG_RE = /^[A-Za-z0-9]+(?:[-_/][A-Za-z0-9.]+)+$/;

  function isShortProseTranslatable(norm, targetLang, skipZhCn) {
    const tl = normalizeLangCode(targetLang) || resolveActiveLang();
    const { masked, tokens } = protectToolSummaryTokens(norm);
    const prose = masked.replace(/__OPID_\d+__/g, ' ').replace(/\s+/g, ' ').trim();
    if (!prose) return false;
    const latinWords = (prose.match(/[A-Za-z]{2,}/g) || []).length;
    const cjk = (prose.match(/[\u4e00-\u9fa5]/g) || []).length;
    const kana = (prose.match(/[\u3040-\u30ff]/g) || []).length;
    const han = (prose.match(/[\uac00-\ud7af]/g) || []).length;
    if (tl === 'en') return cjk + kana + han >= 2;
    const hasPascalTok = skipZhCn && tokens.some((t) => /^[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*$/.test(t));
    const hasLatin = latinWords >= 2 || (latinWords === 1 && tokens.length > 0 && (TOOL_VERB_RE.test(prose) || hasPascalTok));
    if (tl === 'ja') return hasLatin || (cjk >= 4 && kana === 0);
    if (tl === 'ko') return hasLatin || cjk >= 4 || kana >= 3;
    if (skipZhCn && tl === 'zh-CN' && cjk >= 2 && latinWords < 2 && kana === 0 && han === 0) return false;
    return hasLatin || kana >= 3 || han >= 3 || ((tl === 'es' || tl === 'fr' || tl === 'de' || tl === 'tr' || tl === 'vi' || tl === 'pt-BR') && cjk >= 2);
  }

  function isTitleCandidate(raw, targetLang = currentLang) {
    const norm = trm(raw);
    if (!norm || norm.length < 4 || norm.length > 200 || /__\s*OPID/i.test(norm)) return false;
    if (TITLE_TIME_RE.test(norm) || TITLE_NUM_SYM_RE.test(norm) || TITLE_PATH_OR_URL_RE.test(norm)) return false;
    if (!/\s/.test(norm) && TITLE_SLUG_RE.test(norm)) return false;
    return isShortProseTranslatable(norm, targetLang, true);
  }

  function protectToolSummaryTokens(text) {
    const src = String(text || '');
    if (!src) return { masked: '', tokens: [] };
    const tokens = [];
    TOOL_PROTECT_RE.lastIndex = 0;
    const masked = src.replace(TOOL_PROTECT_RE, (m) => {
      if (!m || m.includes('__OPID_')) return m;
      return `__OPID_${tokens.push(m) - 1}__`;
    });
    return { masked, tokens };
  }

  function isToolSummaryCandidate(raw, targetLang = currentLang) {
    const norm = trm(raw);
    if (!norm || norm.length < 4 || norm.length > 280 || /__\s*OPID/i.test(norm)) return false;
    return isShortProseTranslatable(norm, targetLang, false);
  }

  const getStore = () => W.localStorage || null;

  function setActiveStyleTag(t) { if (!t || t === activeStyleTag) return false; activeStyleTag = t; try { getStore()?.setItem(STYLE_TAG_KEY, t); } catch (_) {} return true; }
  function setActiveModelTag(t) { if (!t || t === activeModelTag) return false; const prev = activeModelTag; activeModelTag = t; try { getStore()?.setItem(MODEL_TAG_KEY, t); } catch (_) {} if (prev) clearLocalCache(); return Boolean(prev); }

  function loadViewModePreference() {
    if (viewModeLoaded || hasExplicitHostView) {
      viewModeLoaded = true;
      return;
    }
    viewModeLoaded = true;
    try {
      const saved = getStore()?.getItem(VIEW_MODE_STORAGE_KEY);
      if (saved === 'bilingual' || saved === 'immersive') currentViewMode = saved;
    } catch (_) {}
  }

  function persistViewModePreference(mode) {
    try { getStore()?.setItem(VIEW_MODE_STORAGE_KEY, mode); } catch (_) {}
  }

  function utf8Len(s) {
    let n = 0;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); n += c < 128 ? 1 : c < 2048 ? 2 : 3; }
    return n;
  }
  const tvApi = () => W.__agPrismToolStepVerbs;
  const lookupToolCached = (p, t) => tvApi()?.lookupToolCached ? tvApi().lookupToolCached(toolSummaryCache, toolTemplateCache, p, t, protectToolSummaryTokens) : toolSummaryCache.get(`${p}${t}`) || '';
  const putShortEntry = (m, k, v, cap = 600) => {
    const tv = tvApi();
    if (tv?.putShort) return tv.putShort(m, k, v, cap, m === toolSummaryCache ? toolTemplateCache : null, protectToolSummaryTokens);
    const t = typeof v === 'string' ? v.trim() : '';
    if (!k || !t) return false;
    const ex = m.get(k) === t;
    if (m.has(k)) m.delete(k); else if (m.size >= cap) m.delete(m.keys().next().value);
    m.set(k, t); return !ex;
  };
  function loadLocalStorageCache() {
    if (localCacheLoaded) return;
    localCacheLoaded = true;
    const store = getStore();
    if (!store) return;
    const fillMap = (src, dst) => {
      let c = 0;
      if (src && typeof src === 'object') for (const [k, v] of Object.entries(src)) if (k && typeof v === 'string' && v.trim()) { if (!dst.has(k)) { if (dst === memCache) setMemCache(k, v); else putShortEntry(dst, k, v); } c++; }
      return c;
    };
    try { fillMap(JSON.parse(store.getItem(TITLE_CACHE_KEY) || 'null'), titleCache); } catch (_) {}
    try { fillMap(JSON.parse(store.getItem(TOOL_CACHE_KEY) || 'null'), toolSummaryCache); } catch (_) {}
    try {
      const sp = JSON.parse(store.getItem(SHORT_CACHE_KEY) || 'null');
      if (sp) { fillMap(sp.t, titleCache); fillMap(sp.s, toolSummaryCache); }
    } catch (_) {}
    try {
      if (!activeStyleTag) { const st = store.getItem(STYLE_TAG_KEY); if (st) activeStyleTag = st; }
      if (!activeModelTag) { const mt = store.getItem(MODEL_TAG_KEY); if (mt) activeModelTag = mt; }
      const raw = store.getItem(LOCAL_CACHE_KEY);
      if (raw) storedCount = fillMap(JSON.parse(raw), memCache);
    } catch (_) {}
  }

  let persistTimer = null, persistIdle = null, shortDirty = false, shortTimer = null, shortIdle = null;
  function cancelPersistHandles(shortOnly) {
    if (!shortOnly) {
      if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
      if (persistIdle) { try { W.cancelIdleCallback?.(persistIdle); } catch (_) {} persistIdle = null; }
    }
    if (shortOnly !== false) {
      if (shortTimer) { clearTimeout(shortTimer); shortTimer = null; }
      if (shortIdle) { try { W.cancelIdleCallback?.(shortIdle); } catch (_) {} shortIdle = null; }
    }
  }
  function flushShortCacheNow() {
    cancelPersistHandles(true);
    shortDirty = false;
    try {
      const store = getStore();
      if (!store) return;
      const tv = tvApi();
      if (tv?.flushShortMaps) tv.flushShortMaps(store, titleCache, toolSummaryCache, [TITLE_CACHE_KEY, TOOL_CACHE_KEY, SHORT_CACHE_KEY], [SPLIT_SHORT_LIMIT, SPLIT_SHORT_MAX_BYTES, SHORT_CACHE_LIMIT, SHORT_CACHE_MAX_BYTES], utf8Len);
      else store.setItem(SHORT_CACHE_KEY, JSON.stringify({ t: Object.fromEntries(titleCache), s: Object.fromEntries(toolSummaryCache) }));
    } catch (_) {}
  }
  function persistShortCache() {
    shortDirty = true;
    if (shortTimer || shortIdle) return;
    shortTimer = setTimeout(() => {
      shortTimer = null;
      if (W.requestIdleCallback) { shortIdle = W.requestIdleCallback(() => { shortIdle = null; flushShortCacheNow(); }, { timeout: 1200 }); }
      else flushShortCacheNow();
    }, 1200);
    shortTimer?.unref?.();
  }
  function flushLocalStorageCacheNow() {
    cancelPersistHandles(false);
    cacheDirty = false;
    try {
      const store = getStore();
      if (!store) return;
      const entries = Array.from(memCache.entries()), picked = [];
      let totalChars = 0;
      for (let i = entries.length - 1; i >= 0 && picked.length < STORAGE_CACHE_LIMIT; i--) {
        const [k, v] = entries[i];
        if (!k || typeof v !== 'string' || v.length > MAX_STORAGE_ENTRY_CHARS) continue;
        const cost = k.length + v.length + 8;
        if (totalChars + cost > MAX_STORAGE_TOTAL_CHARS) break;
        totalChars += cost; picked.push([k, v]);
      }
      const writePicked = (list) => {
        const obj = {};
        for (let i = list.length - 1; i >= 0; i--) obj[list[i][0]] = list[i][1];
        store.setItem(LOCAL_CACHE_KEY, JSON.stringify(obj));
        storedCount = list.length;
      };
      try { writePicked(picked); } catch (_) { if (picked.length > 4) try { writePicked(picked.slice(0, picked.length >> 1)); } catch (_) {} }
    } catch (_) {}
  }
  function persistLocalStorageCache() {
    cacheDirty = true;
    if (persistTimer || persistIdle) return;
    const sched = (ms) => {
      persistTimer = setTimeout(() => {
        persistTimer = null;
        if (inflightBySig.size > 0) return sched(2000);
        if (W.requestIdleCallback) { persistIdle = W.requestIdleCallback(() => { persistIdle = null; flushLocalStorageCacheNow(); }, { timeout: 1500 }); }
        else flushLocalStorageCacheNow();
      }, ms);
      persistTimer?.unref?.();
    };
    sched(3500);
  }

  function putMemCache(key, val, persist = true) {
    const trimmed = typeof val === 'string' ? val.trim() : '';
    if (!key || !trimmed) return false;
    const existed = memCache.get(key) === trimmed;
    setMemCache(key, trimmed);
    if (!existed && persist) persistLocalStorageCache();
    return !existed;
  }

  function getLocalCacheStats() {
    loadLocalStorageCache();
    return { ok: true, memEntries: memCache.size, storageEntries: storedCount };
  }

  const clearAllFailCooldowns = () => { failedSigs.clear(); toolSummaryFailedUntil.clear(); titleFailedUntil.clear(); };
  function clearLocalCache() {
    cancelPersistHandles();
    cacheDirty = shortDirty = false; storedCount = 0;
    const cleared = memCache.size;
    clearMemCacheStore(); paraCache.clear(); toolSummaryCache.clear(); toolTemplateCache.clear(); titleCache.clear(); clearAllFailCooldowns();
    try { const st = getStore(); for (const k of [LOCAL_CACHE_KEY, SHORT_CACHE_KEY, TITLE_CACHE_KEY, TOOL_CACHE_KEY]) st?.removeItem?.(k); } catch (_) {}
    return { ok: true, cleared, memEntries: 0, storageEntries: 0 };
  }

  function sanitizeClientErrorText(rawErr) {
    return String(rawErr || '')
      .replace(/([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)[^@\s\x2f\x22\x27<>]+@/gi, '$1***REDACTED***@')
      .replace(/(sk-[A-Za-z0-9_\-]{6,}|Bearer\s+[A-Za-z0-9._\-:+/=]{6,}|(?:Proxy-)?Authorization\s*:\s*Basic\s+[A-Za-z0-9+/=]{4,})/gi, '***REDACTED***')
      .slice(0, 180);
  }

  function classifyFailureReason(resOrErr) {
    if (resOrErr && typeof resOrErr === 'object') {
      if (resOrErr.offline) return 'offline';
      if (resOrErr.timeout) return 'timeout';
      if (resOrErr.code === 'MT_RATE_LIMITED' || resOrErr.reason === 'mt_ratelimit') return 'mt_ratelimit';
      if (resOrErr.code === 'INSECURE_HTTP' || resOrErr.reason === 'insecure_http') return 'insecure_http';
    }
    const msg = String((resOrErr && (resOrErr.error || resOrErr.message)) || resOrErr || '');
    const isRate = /429|rate.?limit|too many requests/i.test(msg);
    if (isRate && (/machine\s*translate|free\s*mt|translate\.googleapis\.com|microsofttranslator|mt_ratelimit|\bgtx\b/i.test(msg) || (currentMode === 'machine' && !/\bAI\s+HTTP\b/i.test(msg)))) return 'mt_ratelimit';
    if (isRate || /quota/i.test(msg)) return 'ratelimit';
    if (/allowInsecureHttp|plain(?:text)?\s*http|insecure[-_ ]?http/i.test(msg)) return 'insecure_http';
    if (/401|403|api.?key|unauthorized|forbidden|invalid.?key/i.test(msg)) return 'auth';
    if (/timed?\s*out|timeout|operation was aborted/i.test(msg)) return 'timeout';
    if (/offline|disconnected/i.test(msg)) return 'offline';
    if (/proxy|socks|connect|econnrefused|enotfound|econnreset|etimedout|tunnel|network|fetch failed|socket/i.test(msg)) return 'proxy';
    return 'generic';
  }

  const ERR_REASON_IDX = { proxy: 11, ratelimit: 12, mt_ratelimit: 23, auth: 13, timeout: 14, offline: 15, insecure_http: 25, generic: 5 };
  const BADGE_REASON_IDX = { proxy: 16, ratelimit: 17, mt_ratelimit: 24, auth: 18, timeout: 19, offline: 20, insecure_http: 26, generic: 21 };
  const getFailureErrorText = (reason, pack = getClientPack()) => pack[ERR_REASON_IDX[reason] || 5] || pack[5];
  const getTriggerBadgeText = (reason, pack = getClientPack()) => pack[BADGE_REASON_IDX[reason] || 21] || pack[21];

  function getSigFailureMeta(sig) {
    const rec = failedSigs.get(sig);
    if (!rec) return null;
    if (nowMs() >= rec.u) { failedSigs.delete(sig); return null; }
    return rec;
  }
  const isSigInCooldown = (sig) => Boolean(getSigFailureMeta(sig));

  function recordSigFailure(sig, errInfo = null) {
    if (!sig) return null;
    const prev = failedSigs.get(sig), c = prev ? prev.c + 1 : 1;
    const reason = (errInfo && errInfo.reason) || classifyFailureReason(errInfo);
    const detail = sanitizeClientErrorText((errInfo && (errInfo.detail || errInfo.error || errInfo.message)) || '');
    const rec = { c, u: nowMs() + (c === 1 ? 15000 : c === 2 ? 45000 : 120000), r: reason, d: detail };
    failedSigs.delete(sig); failedSigs.set(sig, rec);
    if (failedSigs.size > 512) { const oldest = failedSigs.keys().next().value; if (oldest !== undefined) failedSigs.delete(oldest); }
    return rec;
  }
  const clearSigCooldown = (sig) => { if (sig) failedSigs.delete(sig); else failedSigs.clear(); };

  function clearTriggerStatusBadge(btnOrPanel) {
    const btn = btnOrPanel && ga(btnOrPanel, 'data-testid') === 'thinking-collapsible-trigger' ? btnOrPanel : findTriggerForPanel(btnOrPanel);
    const old = btn && findChildByClass(btn, C_TRG);
    if (old) old.remove();
  }

  function syncTriggerStatusBadge(panel, reason, detail, sig, rawText, mode) {
    if (!panel) return;
    const btn = findTriggerForPanel(panel);
    if (!btn || !isConn(btn)) return;
    const doc = docOf(btn), t = getClientPack(), r = reason || 'generic';
    let badge = findChildByClass(btn, C_TRG);
    if (!badge) {
      badge = markNoTr(ce(doc, 'span', C_TRG));
      for (const [k, v] of [['role', 'button'], ['tabindex', '0'], ['data-testid', 'thought-trigger-status-badge'], ['data-op-thought', '1'], ['data-prism-ignore', '1'], ['data-ag-no-i18n', ''], ['data-no-press-spring', '1']]) sa(badge, k, v);
      if (badge[K_ST]) Object.assign(badge[K_ST], {
        display: 'inline-flex', alignItems: 'center', padding: '0 6px', marginLeft: '4px', borderRadius: '999px', fontSize: '10.5px', lineHeight: '16px', fontWeight: '500', cursor: 'pointer',
        border: '1px solid color-mix(in srgb,var(--warning,#E5A93B) 36%,var(--ag-cs-border-1,rgba(128,128,128,.28)))',
        background: 'color-mix(in srgb,var(--warning,#E5A93B) 12%,var(--ag-cs-pill-bg,rgba(128,128,128,.1)))', color: 'var(--warning,#D97706)',
      });
      const doRetry = (ev) => { stopEv(ev); retryPanelNow(panel, rawText, mode, sig); };
      onClk(badge, doRetry);
      badge.addEventListener?.('keydown', (ev) => { if (ev && (ev.key === 'Enter' || ev.key === ' ')) doRetry(ev); });
      ap(btn, badge);
    }
    sa(badge, 'data-fail-reason', r);
    stc(badge, getTriggerBadgeText(r, t));
    badge.title = detail ? `${getFailureErrorText(r, t)}: ${detail}` : getFailureErrorText(r, t);
  }

  const getBridge = () => W.__agPrismThoughtBridge || null;
  const offRes = () => Promise.resolve({ ok: false, offline: true });

  function callDaemonRpc(p) {
    try {
      const br = getBridge();
      const a = p && p.action;
      const fn = br && (a === 'cache-stats' ? br.cacheStats : a === 'clear-cache' ? br.clearCache : a === 'cancel-translate' ? br.cancelTranslate : br.call);
      if (typeof fn === 'function') return Promise.resolve().then(() => fn.call(br, p));
      const ret = W.__agPrismThoughtCall?.(p);
      if (ret && typeof ret.then === 'function') return ret;
    } catch (_) {}
    return offRes();
  }

  function syncDocViewAttribute() {
    sa(docRoot(), 'data-ag-prism-thought-view', currentViewMode);
  }

  let hasOffscreenLazyPanels = false, hasOffscreenTitles = false, hasOffscreenTools = false;
  const onScrollCapture = () => {
    if (currentMode === 'off' || scrollTimer || (!hasOffscreenLazyPanels && !hasOffscreenTitles && !hasOffscreenTools) || hasVisIo()) return;
    scrollTimer = setTimeout(() => {
      scrollTimer = null;
      if (currentMode !== 'off' && (hasOffscreenLazyPanels || hasOffscreenTitles || hasOffscreenTools)) scheduleScan(20);
    }, 100);
    scrollTimer?.unref?.();
  };

  const onVisibilityChange = () => {
    if (isDocHiddenOrSleep()) {
      if (streamingWatchTimer) {
        clearTimeout(streamingWatchTimer);
        streamingWatchTimer = null;
      }
      clearTitleScanTimer();
      return;
    }
    if (currentMode !== 'off' && trackedStreamingTriggers.size > 0) {
      checkTrackedStreamingTriggers();
    }
    if (currentMode !== 'off' && translateTitles) {
      syncTitleObserverTargets();
      scheduleTitleScan(80);
    }
  };

  function restoreAllToolSummaries() {
    for (const reqId of toolBatchInflight.values()) {
      if (reqId) void callDaemonRpc({ action: 'cancel-translate', requestId: reqId }).catch(() => {});
    }
    toolBatchInflight.clear();
    for (const rec of Array.from(toolSummaryRecords)) {
      try {
        if (rec.tn && isConn(rec.tn) && getTnStr(rec.tn) === rec.trans) {
          setTn(rec.tn, rec.orig);
        }
        if (rec.el) ra(rec.el, 'data-op-tool-tr');
      } catch (_) {}
      if (rec.tn) toolSummaryNodeMap.delete(rec.tn);
      toolSummaryRecords.delete(rec);
    }
  }

  function setTranslateToolSummariesFlag(enabled, triggerRescan = true) {
    const next = Boolean(enabled);
    const changed = translateToolSummaries !== next;
    translateToolSummaries = next;
    if (!next) {
      restoreAllToolSummaries();
    } else if (changed && triggerRescan && currentMode !== 'off') {
      scheduleScan(30);
    }
    return changed;
  }

  function restoreAllTitles() {
    clearTitleScanTimer();
    for (const reqId of titleBatchInflight.values()) {
      if (reqId) void callDaemonRpc({ action: 'cancel-translate', requestId: reqId }).catch(() => {});
    }
    titleBatchInflight.clear();
    hasOffscreenTitles = false;
    titleInternalMutDepth += 1;
    try {
      for (const rec of Array.from(titleRecords)) {
        try {
          if (rec.tn && isConn(rec.tn) && getTnStr(rec.tn) === rec.trans) {
            setTn(rec.tn, rec.orig);
          }
          if (rec.el) ra(rec.el, 'data-op-title-tr');
        } catch (_) {}
        if (rec.tn) titleNodeMap.delete(rec.tn);
        titleRecords.delete(rec);
      }
    } finally {
      titleInternalMutDepth = Math.max(0, titleInternalMutDepth - 1);
    }
  }

  function setTranslateTitlesFlag(enabled, triggerRescan = true) {
    const next = Boolean(enabled);
    const changed = translateTitles !== next;
    translateTitles = next;
    if (!next) {
      stopTitleObserver();
      restoreAllTitles();
    } else if (currentMode !== 'off') {
      syncTitleObserverTargets();
      if (changed && triggerRescan) scheduleScan(30);
    }
    return changed;
  }

  function syncRemoteCfgMeta(res) {
    loadLocalStorageCache();
    const tagChanged = Boolean(setActiveStyleTag(res?.styleTag || (res?.stylePreset ? `ai_${res.stylePreset}` : '')) | setActiveModelTag(res?.modelTag));
    if (!hasExplicitToolSummaries && res && typeof res.translateToolSummaries === 'boolean') {
      setTranslateToolSummariesFlag(res.translateToolSummaries, false);
    }
    if (!hasExplicitTitles && res && typeof res.translateTitles === 'boolean') {
      setTranslateTitlesFlag(res.translateTitles, false);
    }
    if (!hasExplicitHostView && (res?.viewMode === 'bilingual' || res?.viewMode === 'immersive')) {
      let hasLocalPref = false;
      try { hasLocalPref = Boolean(getStore()?.getItem(VIEW_MODE_STORAGE_KEY)); } catch (_) {}
      if (!hasLocalPref && res.viewMode !== currentViewMode) {
        currentViewMode = res.viewMode;
        syncDocViewAttribute();
        refreshAllPanelViewModes(false);
      }
    }
    return tagChanged;
  }

  function ensureThoughtStyle() {
    try {
      const d = typeof document !== 'undefined' ? document : null;
      if (!d?.head) return;
      let el = d.getElementById?.(THOUGHT_STYLE_ID);
      if (!el && d.createElement) {
        el = d.createElement('style');
        el.id = THOUGHT_STYLE_ID;
        el.textContent = THOUGHT_CH5_CSS;
        d.head.appendChild(el);
      } else if (el && el.textContent !== THOUGHT_CH5_CSS) {
        el.textContent = THOUGHT_CH5_CSS;
      }
    } catch {}
  }

  function ensureInitialized() {
    ensureThoughtStyle();
    loadLocalStorageCache();
    loadViewModePreference();
    const rootEl = docRoot();
    if (rootEl && ga(rootEl, 'data-ag-prism-thought-owner') !== OWNER_ID) {
      sa(rootEl, 'data-ag-prism-thought-owner', OWNER_ID);
    }
    syncDocViewAttribute();
    if (!scrollBound && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('scroll', onScrollCapture, { capture: true, passive: true });
      scrollBound = true;
    }
    if (!visBound && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisibilityChange);
      visBound = true;
    }
    ensureFastBusSub();

    if (cacheWarmed) return;
    cacheWarmed = true;
    const br = getBridge();
    if (br && typeof br.call === 'function') {
      br.call({ action: 'get-cache', limit: 120, maxChars: 160000 })
        .then((res) => {
          const tagChanged = syncRemoteCfgMeta(res);
          if (tagChanged) {
            qsa(SEL_TRIGGER).forEach((b) => {
              const p = nextSib(b);
              if (p) panelMeta.delete(p);
            });
          }
          if (res && res.entries && typeof res.entries === 'object') {
            let added = 0;
            for (const [k, v] of Object.entries(res.entries)) {
              if (putMemCache(k, v, false)) added++;
            }
            if (added > 0) persistLocalStorageCache();
          }
          let sAdd = 0;
          for (const [obj, dst] of [[res?.toolEntries, toolSummaryCache], [res?.titleEntries, titleCache]]) if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) if (putShortEntry(dst, k, v)) sAdd++;
          if (sAdd > 0) persistShortCache();
          scheduleScan(20);
        })
        .catch(() => {});
    }
  }

  function cancelFlushHandle(entry) {
    if (!entry) return;
    if (entry.pRaf) {
      getCafFn()?.(entry.pRaf);
      entry.pRaf = null;
    }
    if (entry.pTm) {
      clearTimeout(entry.pTm);
      entry.pTm = null;
    }
    if (entry.fTm) {
      clearTimeout(entry.fTm);
      entry.fTm = null;
    }
  }

  function cancelTranslateRequest(entry) {
    if (!entry || entry.x) return;
    entry.x = true;
    cancelFlushHandle(entry);
    if (entry.id) {
      void callDaemonRpc({ action: 'cancel-translate', requestId: entry.id }).catch(() => {});
    }
  }

  function applyPanelViewMode(panel) {
    if (!panel) return;
    const ov = findDirectOverlay(panel);
    const isFailed = ga(panel, A_FLD) === '1';
    const manualRaw = ga(panel, A_MRW);
    const shouldShowRaw = isFailed || (manualRaw === '1' ? true : manualRaw === '0' ? false : currentViewMode === 'bilingual');

    if (shouldShowRaw) sa(panel, A_SRW, '1');
    else ra(panel, A_SRW);

    if (currentViewMode === 'bilingual' && shouldShowRaw && !isFailed) sa(panel, A_BIL, '1');
    else ra(panel, A_BIL);

    if (ov) {
      const toggleBtn = findChildByClass(ov, C_TB);
      if (toggleBtn) {
        sa(toggleBtn, 'aria-pressed', String(shouldShowRaw));
        const t = getClientPack();
        stc(toggleBtn, shouldShowRaw ? t[1] : t[0]);
      }
    }
  }

  const KIND_IDX = { machine: 7, ai: 8, streaming: 9, settling: 10 };
  function refreshAllOverlayLocaleStrings() {
    const t = getClientPack();
    qsa(SEL_OVERLAY).forEach((ov) => {
      const p = parEl(ov), fb = findChildByClass(ov, C_FB), trc = findChildByClass(ov, C_TRC), rb = findChildByClass(ov, C_RB), tb = findChildByClass(ov, C_TB), bd = findChildByClass(ov, C_BD);
      if (fb) { stc(fb, t[2]); fb.title = t[3]; }
      if (trc && !trc.hidden) stc(trc, (t[22] || '').replace('{0}', ga(trc, 'data-sent-k') || '46').replace('{1}', ga(trc, 'data-total-k') || '48'));
      if (rb) { rb.title = t[4]; sa(rb, 'aria-label', t[4]); }
      if (tb) stc(tb, ga(p, A_SRW) === '1' ? t[1] : t[0]);
      if (bd) {
        const eb = findChildByClass(bd, C_EB), ph = findChildByClass(bd, C_PH), ki = ph && KIND_IDX[ga(ph, 'data-pending-kind')];
        if (eb) { stc(findChildByClass(eb, C_ET), getFailureErrorText(ga(eb, 'data-fail-reason') || 'generic', t)); stc(findChildByClass(eb, C_RT), t[6]); }
        if (ki) stc(ph, t[ki]);
      }
    });
    qsa(`.${C_TRG}`).forEach((b) => stc(b, getTriggerBadgeText(ga(b, 'data-fail-reason') || 'generic', t)));
  }
  const refreshAllPanelViewModes = (rst = false) => qsa(SEL_OVERLAY).forEach((ov) => { const p = parEl(ov); if (p) { if (rst) ra(p, A_MRW); applyPanelViewMode(p); } });
  const PANEL_CLEAN_ATTRS = [A_RDY, A_PND, A_FLD, A_FBK, A_SIG, A_SRW, A_MRW, A_BIL, A_PNL];
  function cleanOverlayKeepRaw(p) {
    if (!p) return;
    claimPanelEntry(p, null); clearPanelStreamState(p); unlockHeight(p); clearPanelWaitTimer(p); clearTriggerStatusBadge(p);
    findDirectOverlay(p)?.remove(); raList(p, PANEL_CLEAN_ATTRS);
  }
  const cleanSinglePanelAttributes = (p) => { if (!p) return; cleanOverlayKeepRaw(p); panelMeta.delete(p); rawCacheMap.delete(p); };

  function releasePrismOverlays() {
    cancelScanSlice();
    if (scrollTimer) { clearTimeout(scrollTimer); scrollTimer = null; }
    if (scrollBound && typeof document !== 'undefined' && document.removeEventListener) { document.removeEventListener('scroll', onScrollCapture, { capture: true }); scrollBound = false; }
    if (visBound && typeof document !== 'undefined' && document.removeEventListener) { document.removeEventListener('visibilitychange', onVisibilityChange); visBound = false; }
    clrVis(); stopFastBusSub(); clearAllStreamingWatchers(); stopTitleObserver(); restoreAllToolSummaries(); restoreAllTitles(); clearHydrateQueue(); clearPanelHlItems(null); clearAllWaitTimers(false);
    for (const entry of inflightBySig.values()) cancelTranslateRequest(entry);
    inflightBySig.clear();
    qsa(SEL_OVERLAY).forEach((ov) => { const p = parEl(ov); ov.remove(); if (p) cleanSinglePanelAttributes(p); });
    qsa(SEL_TRIGGER).forEach((btn) => { clearTriggerStatusBadge(btn); cleanSinglePanelAttributes(nextSib(btn)); });
    qsa(`.${C_TRG}, [data-testid="prism-thought-general-config"]`).forEach((n) => n.remove());
    const rootEl = docRoot();
    ra(rootEl, 'data-ag-prism-thought-owner'); ra(rootEl, 'data-ag-prism-thought-view');
    try { document.getElementById?.(THOUGHT_STYLE_ID)?.remove?.(); } catch {}
  }

  function isTriggerStreaming(btn) {
    if (!btn) return false;
    if (ga(btn, 'data-op-thought-state') === 'streaming' || ga(btn, 'data-ag-cs-spark-streaming') === '1') return true;
    try {
      if (
        btn.querySelector &&
        btn.querySelector(
          '.animate-shimmer-text, .animate-spin, .animate-pulse, [class*="animate-shimmer"], .ag-cs-thinking-spark[data-state="streaming"]'
        )
      ) return true;
    } catch (_) {}
    const txt = (tc(btn) || '').trim();
    if (!txt || /已思考|Thought\s+for|Thought\s+process/i.test(txt)) return false;
    return /thinking|正在思考|思考中|推演中|諗緊/i.test(txt) && !/\d+\s*(s|sec|秒|m|min|分)/i.test(txt);
  }

  function isOverlayOrIgnoredElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (hasAttr(el, 'data-op-thought') || hasAttr(el, 'data-prism-ignore')) return true;
    const cls = String(ga(el, 'class') || el.className || '');
    return cls.includes('ag-prism-thought-overlay') || cls.includes('-zh-overlay');
  }

  const _thRefs = [null, null], _reqTh = (k, p) => W[k] || globalThis?.[k] || (typeof module === 'object' && typeof require === 'function' ? require(p) : null);
  const _thPills = _reqTh('__agThPills', './thought-markdown-pills.js')(W, K_NV, K_CN, rawCacheMap, panelFileMaps, BLOCK_TAGS, SKIP_TAGS, trm, low, ga, tc, stc, ce, ctn, ap, sa, isConn, hasAttr, onClk, stopEv, isOverlayOrIgnoredElement, resolveActiveLang, normalizeTextKey, isAlreadyTargetLang, computeSkelBody, _thRefs);
  const extractPanelInfo = _thPills[0], ensurePanelFileMap = _thPills[1], appendInlineFormatted = _thPills[2];
  const _thStream = _reqTh('__agThStream', './thought-stream-dom.js')(K_CN, K_NV, CHUNK_FADE_TTL_MS, MAX_LIVE_CHUNKS, C_EB, C_CK, panelStreamStates, ce, ctn, ap, stc, tc, ga, sa, ra, hasAttr, clearEl, getTnStr, setTn, appendTn, findChildByClass, docOf, isOverlayOrIgnoredElement, getCssHlBuckets, pushHlSlice, clearPanelHlItems, ensurePanelFileMap, _thRefs);
  const quickStructureSig = _thStream[0], quickPanelStamp = _thStream[1], splitMarkdownBlocks = _thStream[2], advanceSafeChunkEnd = _thStream[3], renderIncrementalStreamDom = _thStream[4], renderSafeMarkdownDom = _thStream[5];
 const findDirectOverlay = (panel) => findChildByClass(panel, C_OV);

 function resetPanelRetryState(panel, sig) {
 failedSigs.delete(sig);
 const pm = panelMeta.get(panel);
 if (pm && pm.skippedSig) { delete pm.skippedSig; panelMeta.set(panel, pm); }
 const existing = inflightBySig.get(sig);
 if (existing) { cancelTranslateRequest(existing); inflightBySig.delete(sig); }
 }

 function retryPanelNow(panel, fallbackRawText = '', fallbackMode = '', oldSig = '') {
 if (!panel) return false;
 const activeMode = currentMode === 'off' ? fallbackMode : currentMode;
 if (!activeMode || activeMode === 'off') return false;
 if (oldSig) failedSigs.delete(oldSig);
 clearTriggerStatusBadge(panel);
 const ov = findDirectOverlay(panel);
 if (ov) ra(ov, 'data-failed');
 ra(panel, A_FLD); applyPanelViewMode(panel);
 const inf = extractPanelInfo(panel), curRaw = inf.t || fallbackRawText;
 if (!curRaw) return false;
 const activeLang = resolveActiveLang(), kb = inf.t ? inf.k : computeSkelBody(normalizeTextKey(curRaw));
 const nextSig = sigFromBody(kb, activeMode, activeLang);
 resetPanelRetryState(panel, nextSig);
 startOrJoinTranslation(panel, curRaw, activeMode, nextSig, `sig${kb}`, isPanelCurrentlyExpanded(panel), { force: true, bypassCache: true, priority: 30000 });
 return true;
 }

 function triggerSingleBlockRetranslate(panel) {
 if (!panel || currentMode === 'off') return;
 const inf = extractPanelInfo(panel);
 if (!inf.t) return;
 const activeLang = resolveActiveLang(), sig = sigFromBody(inf.k, currentMode, activeLang);
 clearTriggerStatusBadge(panel);
 deleteMemCacheKey(`${withLangSuffix('mt', activeLang)}${inf.k}`);
 const aiK = `${withLangSuffix(activeStyleTag || 'ai_technical', activeLang)}${inf.k}`;
 deleteMemCacheKey(aiK); if (activeModelTag) deleteMemCacheKey(`${aiK}_${activeModelTag}`);
 resetPanelRetryState(panel, sig); persistLocalStorageCache();
 startOrJoinTranslation(panel, inf.t, currentMode, sig, `sig${inf.k}`, true, { force: true, bypassCache: true, priority: 30000 });
 }

 function ensureOverlayShell(panel) {
 const doc = docOf(panel);
 let ov = findDirectOverlay(panel);
 if (ov) return ov;
 const t = getClientPack(), setAttrs = (el, pairs) => { for (const [k, v] of pairs) sa(el, k, v); };
 ov = markNoTr(ce(doc, 'div', C_OV));
 setAttrs(ov, [['data-op-thought', '1'], ['data-prism-ignore', '1'], ['data-ag-no-i18n', '']]);
 const body = markNoTr(ce(doc, 'span', C_BD));
 sa(body, 'data-ag-no-i18n', ''); ap(ov, body);
 const fb = markNoTr(ce(doc, 'span', C_FB));
 sa(fb, 'data-testid', 'thought-fallback-badge'); fb.hidden = true; stc(fb, t[2]); fb.title = t[3];
 if (fb[K_ST]) fb[K_ST].display = 'none'; ap(ov, fb);
 const trc = markNoTr(ce(doc, 'span', C_TRC));
 setAttrs(trc, [['data-testid', 'thought-truncated-badge'], ['data-op-thought', '1'], ['data-prism-ignore', '1'], ['data-ag-no-i18n', '']]);
 trc.hidden = true;
 if (trc[K_ST]) Object.assign(trc[K_ST], {
 display: 'none', marginLeft: '6px', padding: '1px 7px', borderRadius: '999px', fontSize: '10.5px', lineHeight: '16px',
 border: '1px solid var(--ag-cs-border-1,rgba(128,128,128,.28))', background: 'var(--ag-cs-pill-bg,rgba(128,128,128,.1))', color: 'var(--muted-foreground)',
 });
 ap(ov, trc);
 const rb = markNoTr(ce(doc, 'button', C_RB));
 rb.type = 'button'; rb.hidden = true; stc(rb, '↻'); rb.title = t[4];
 setAttrs(rb, [['data-no-press-spring', '1'], ['data-testid', 'thought-retranslate-btn'], ['aria-label', t[4]]]);
 if (rb[K_ST]) rb[K_ST].display = 'none';
 onClk(rb, (ev) => { stopEv(ev); triggerSingleBlockRetranslate(panel); }); ap(ov, rb);
 const tb = markNoTr(ce(doc, 'button', C_TB)), showingRaw = ga(panel, A_SRW) === '1';
 tb.type = 'button'; setAttrs(tb, [['data-no-press-spring', '1'], ['aria-pressed', String(showingRaw)]]);
 stc(tb, showingRaw ? t[1] : t[0]);
 onClk(tb, (ev) => { stopEv(ev); sa(panel, A_MRW, ga(panel, A_SRW) === '1' ? '0' : '1'); applyPanelViewMode(panel); });
 ap(ov, tb); sa(panel, A_PNL, '1'); panel.insertBefore(ov, panel[K_FC]);
 return ov;
 }

 function syncOverlayBadges(ov, panel, isFallback, isReady, truncInfo = null) {
 if (!ov) return;
 const t = getClientPack(), fb = findChildByClass(ov, C_FB), trc = findChildByClass(ov, C_TRC), rb = findChildByClass(ov, C_RB);
 if (fb) { fb.hidden = !isFallback; if (fb[K_ST]) fb[K_ST].display = isFallback ? '' : 'none'; stc(fb, t[2]); fb.title = t[3]; }
 if (trc) {
 const showTrc = Boolean(isReady && truncInfo && truncInfo.truncated);
 trc.hidden = !showTrc; if (trc[K_ST]) trc[K_ST].display = showTrc ? 'inline-flex' : 'none';
 if (showTrc) {
 const sK = Math.max(1, Math.round((truncInfo.sentChars || SAFE_TRUNCATE_BUDGET) / 1000));
 const tK = Math.max(sK, Math.round((truncInfo.totalChars || sK * 1000) / 1000));
 sa(trc, 'data-sent-k', String(sK)); sa(trc, 'data-total-k', String(tK));
 const msg = (t[22] || '').replace('{0}', String(sK)).replace('{1}', String(tK));
 stc(trc, msg); trc.title = msg;
 }
 }
 if (panel) { if (isFallback) sa(panel, A_FBK, '1'); else ra(panel, A_FBK); }
 if (rb) { rb.hidden = !isReady; if (rb[K_ST]) rb[K_ST].display = isReady ? '' : 'none'; rb.disabled = false; rb.title = t[4]; sa(rb, 'aria-label', t[4]); }
 }

 function renderPendingState(panel, message, pendingKind = '') {
 if (!panel) return;
 clearTriggerStatusBadge(panel);
 const existingOv = findDirectOverlay(panel);
 if (ga(panel, A_RDY) === '1' && existingOv && ga(existingOv, 'data-pending') !== '1') {
 const rb = findChildByClass(existingOv, C_RB);
 if (rb) rb.disabled = true;
 return;
 }
 clearPanelStreamState(panel);
 const ov = ensureOverlayShell(panel);
 sa(ov, 'data-pending', '1');
 ra(ov, 'data-failed');
 ra(panel, A_FLD);
 syncOverlayBadges(ov, panel, false, false);

 const body = findChildByClass(ov, C_BD);
 if (body) {
 ra(body, 'data-raw-zh');
 let hint = findChildByClass(body, C_PH);
 if (!hint) {
 clearEl(body);
 hint = ap(body, markNoTr(ce(docOf(panel), 'span', C_PH)));
 }
 if (pendingKind) sa(hint, 'data-pending-kind', pendingKind);
 if (tc(hint) !== message) stc(hint, message);
 }
 sa(panel, A_PND, '1');
 ra(panel, A_RDY);
 }

 function clearPendingKeepRaw(panel) {
 if (!panel || ga(panel, A_RDY) === '1') return;
 unlockHeight(panel);
 ra(panel, A_PND);
 const ov = findDirectOverlay(panel);
 if (ov && ga(ov, 'data-pending') === '1') {
 ov.remove();
 if (ga(panel, A_FLD) !== '1') ra(panel, A_PNL);
 }
 }

 function renderFailedState(panel, rawText, mode, sig, errInfo = null) {
 if (!panel) return;
 clearPanelStreamState(panel);
 unlockHeight(panel);
 ra(panel, A_PND);

 const failRec = getSigFailureMeta(sig);
 const reason = (errInfo && errInfo.reason) || (failRec && failRec.r) || 'generic';
 const detail = sanitizeClientErrorText((errInfo && (errInfo.detail || errInfo.error)) || (failRec && failRec.d) || '');
 syncTriggerStatusBadge(panel, reason, detail, sig, rawText, mode);

 const existingOv = findDirectOverlay(panel);
 if (ga(panel, A_RDY) === '1' && existingOv) {
 const rb = findChildByClass(existingOv, C_RB);
 if (rb) rb.disabled = false;
 return;
 }

 const doc = docOf(panel);
 const t = getClientPack();
 const ov = ensureOverlayShell(panel);
 ra(ov, 'data-pending');
 sa(ov, 'data-failed', '1');
 ra(panel, A_RDY);
 sa(panel, A_FLD, '1');
 syncOverlayBadges(ov, panel, false, false);

 const body = findChildByClass(ov, C_BD);
 if (body) {
 ra(body, 'data-raw-zh');
 clearEl(body);
 const errBar = markNoTr(ce(doc, 'span', C_EB));
 sa(errBar, 'data-fail-reason', reason);
 const reasonText = getFailureErrorText(reason, t);
 if (detail) errBar.title = `${reasonText}: ${detail}`;
 const errTxt = ce(doc, 'span', C_ET);
 stc(errTxt, reasonText);
 ap(errBar, errTxt);

 const retryBtn = markNoTr(ce(doc, 'button', C_RT));
 retryBtn.type = 'button';
 sa(retryBtn, 'data-testid', 'thought-retry-btn');
 sa(retryBtn, 'data-no-press-spring', '1');
 stc(retryBtn, t[6]);
 onClk(retryBtn, (ev) => {
 stopEv(ev);
 retryPanelNow(panel, rawText, mode, sig);
 });
 ap(errBar, retryBtn);
 ap(body, errBar);
 }
 applyPanelViewMode(panel);
 }

 function renderTranslatedText(panel, text, isPartial, sig, engine = '', streamOpts = null) {
 if (!panel || typeof text !== 'string' || !text) return;
 fastMutDepth++;
 try {
 clearTriggerStatusBadge(panel);
 const ov = ensureOverlayShell(panel);
 ra(ov, 'data-pending');
 ra(ov, 'data-failed');
 ra(panel, A_FLD);
 const body = findChildByClass(ov, C_BD);
 if (!body) return;

 const isFallback = engine === 'machine-fallback';
 const steadyPartial =
 isPartial &&
 ga(panel, A_RDY) === '1' &&
 !hasAttr(panel, A_PND) &&
 (ga(panel, A_FBK) === '1') === isFallback;

 if (isPartial) {
 if (!lockedHeights.has(panel)) {
 const curH = panel.offsetHeight || 0;
 lockedHeights.set(panel, curH);
 if (curH > 0 && panel[K_ST]) panel[K_ST].minHeight = `${curH}px`;
 }
 renderIncrementalStreamDom(panel, body, text, streamOpts?.now || nowMs(), Boolean(streamOpts?.anim && !isMotionOff()));
 if (steadyPartial) return;
 syncOverlayBadges(ov, panel, isFallback, false);
 } else {
 const commitFinalDom = () => {
 panelSettleTimers.delete(panel);
 const prevSt = panelStreamStates.get(panel) || null;
 panelStreamStates.delete(panel);
 clearPanelHlItems(panel);
 if (!isConn(panel) || currentMode === 'off') return;
 const prevScrollTop = typeof panel.scrollTop === 'number' ? panel.scrollTop : 0;
 renderSafeMarkdownDom(body, text, ensurePanelFileMap(panel), panel, prevSt);
 unlockHeight(panel);
 if (prevScrollTop > 0 && typeof panel.scrollTop === 'number') panel.scrollTop = prevScrollTop;
 };

 const st = panelStreamStates.get(panel);
 const now = nowMs();
 let youngestAt = 0;
 if (!isMotionOff()) {
 if (st && st.cks && st.cks.length) youngestAt = st.cks[st.cks.length - 1].at;
 for (let i = hlItems.length - 1; i >= 0; i--) {
 if (hlItems[i].p === panel) {
 if (hlItems[i].at > youngestAt) youngestAt = hlItems[i].at;
 break;
 }
 }
 }
 const remFadeMs = youngestAt > 0 ? Math.max(0, CHUNK_FADE_TTL_MS - Math.max(0, now - youngestAt)) : 0;

 if (remFadeMs > 16) {
 const prevT = panelSettleTimers.get(panel);
 if (prevT) clearTimeout(prevT);
 const timer = setTimeout(commitFinalDom, remFadeMs + 12);
 if (timer && typeof timer.unref === 'function') timer.unref();
 panelSettleTimers.set(panel, timer);
 } else {
 const prevT = panelSettleTimers.get(panel);
 if (prevT) {
 clearTimeout(prevT);
 panelSettleTimers.delete(panel);
 }
 commitFinalDom();
 }

 syncOverlayBadges(ov, panel, isFallback, true, streamOpts?.truncInfo || null);
 if (sig) {
 const effectiveSig = isFallback ? `${sig}:fallback` : sig;
 sa(panel, A_SIG, effectiveSig);
 const meta = panelMeta.get(panel) || {};
 meta.ds = effectiveSig;
 meta.rs = quickPanelStamp(panel);
 panelMeta.set(panel, meta);
 }
 }

 ra(panel, A_PND);
 sa(panel, A_RDY, '1');
 applyPanelViewMode(panel);
 } finally { fastMutDepth = Math.max(0, fastMutDepth - 1); }
 }

 function withLangSuffix(baseTag, lang = currentLang) {
 const tl = normalizeLangCode(lang) || resolveActiveLang();
 return tl === 'zh-CN' ? baseTag : `${baseTag}_${tl}`;
 }

 const sigFromBody = (kb, mode, lang = currentLang) => {
 const base = mode === 'machine' ? 'mt' : activeStyleTag || 'ai_pending';
 return `${withLangSuffix(base, lang)}:sig${kb}${mode !== 'machine' && activeModelTag ? `_${activeModelTag}` : ''}`;
 };

 const thoughtTag = (m, l = currentLang) => withLangSuffix(m === 'machine' ? 'mt' : activeStyleTag || 'ai_technical', l);
 const thoughtSfx = (m) => (m !== 'machine' && activeModelTag ? `_${activeModelTag}` : '');
 const findCachedByBody = (kb, m, l = currentLang) => (kb ? getMemCache(`${thoughtTag(m, l)}${kb}${thoughtSfx(m)}`) || '' : '');
 const pfxPara = (m, l = currentLang) => `${thoughtTag(m, l)}${thoughtSfx(m)}:p:`;
 const indexParagraphs = (r, z, m, l = currentLang) => tvApi()?.indexParagraphs?.(paraCache, pfxPara(m, l), r, z, computeSkelBody);
 const lookupParagraphCache = (r, m, l = currentLang) => tvApi()?.lookupParagraphCache?.(paraCache, pfxPara(m, l), r, l, computeSkelBody, isAlreadyTargetLang) || null;

 function claimPanelEntry(panel, entry) {
 if (!panel) return;
 const prev = panelActiveEntry.get(panel);
 if (prev && prev !== entry) {
 const idx = prev.ps.indexOf(panel);
 if (idx >= 0) prev.ps.splice(idx, 1);
 if (!prev.ps.length && !prev.dn) cancelTranslateRequest(prev);
 }
 if (entry) {
 panelActiveEntry.set(panel, entry);
 if (!entry.ps.includes(panel)) entry.ps.push(panel);
 } else {
 panelActiveEntry.delete(panel);
 }
 }

 function bindPanelToInflight(entry, panel, expanded) {
 if (panel) claimPanelEntry(panel, entry);
 if (panel && expanded) {
 const shown = entry.sh || entry.lp;
 if (shown) {
 renderTranslatedText(panel, shown, true, null, '', { inc: Boolean(entry.sh), anim: false, now: nowMs() });
 } else {
 const t = getClientPack();
 renderPendingState(panel, entry.m === 'machine' ? t[7] : t[8], entry.m === 'machine' ? 'machine' : 'ai');
 }
 }
 }

 function startOrJoinTranslation(panel, rawText, mode, sig, srcSkelHash, expanded, opts = {}) {
 const force = Boolean(opts.force);
 const bypassCache = Boolean(opts.bypassCache || opts.force);
 const priority = Number(opts.priority) || 0;
 const sendPlan = sliceThoughtForSafeSend(rawText);
 const truncInfo = sendPlan.truncated ? sendPlan : null;
 const skelBody = srcSkelHash && srcSkelHash.startsWith('sig') ? srcSkelHash.slice(3) : computeSkelBody(normalizeTextKey(rawText));

 if (!force) {
 const cached = findCachedByBody(skelBody, mode);
 if (cached) {
 claimPanelEntry(panel, null);
 if (panel && expanded) {
 renderTranslatedText(panel, cached, false, sig, mode === 'machine' ? 'machine' : 'ai', { truncInfo });
 }
 return;
 }
 if (isSigInCooldown(sig)) {
 claimPanelEntry(panel, null);
 const failMeta = getSigFailureMeta(sig);
 if (panel && expanded && ga(panel, A_FLD) !== '1') {
 renderFailedState(panel, rawText, mode, sig, failMeta ? { reason: failMeta.r, detail: failMeta.d } : null);
 } else if (panel && failMeta) {
 syncTriggerStatusBadge(panel, failMeta.r, failMeta.d, sig, rawText, mode);
 }
 return;
 }
 const existing = inflightBySig.get(sig);
 if (existing && !existing.x && nowMs() - existing.at <= INFLIGHT_TTL_MS) {
 bindPanelToInflight(existing, panel, expanded);
 return;
 }
 if (existing) {
 cancelFlushHandle(existing);
 inflightBySig.delete(sig);
 }
 } else {
 failedSigs.delete(sig);
 }

 const br = getBridge();
 if (!br || typeof br.translateStream !== 'function') return;

 const requestId = `op_tr_${nowMs().toString(36)}_${++reqSeq}`;
 const entry = {
 id: requestId,
 sk: srcSkelHash,
 sc: panel ? quickStructureSig(panel) : null,
 m: mode,
 at: nowMs(),
 x: false,
 lp: '',
 tg: '',
 sh: '',
 cy: 0,
 pa: 0,
 pSk: 0,
 pRaf: null,
 dn: false,
 fn: null,
 fa: 0,
 pp: '',
 fTm: null,
 tr: truncInfo,
 ps: [],
 };
 if (panel) claimPanelEntry(panel, entry);
 inflightBySig.set(sig, entry);

 if (panel && expanded) {
 const t = getClientPack();
 renderPendingState(panel, mode === 'machine' ? t[7] : t[8], mode === 'machine' ? 'machine' : 'ai');
 }

 const verifyPanel = (p) => {
 if (!isConn(p) || panelActiveEntry.get(p) !== entry) return false;
 const cs = quickStructureSig(p);
 if (entry.sc && cs && (cs.c !== entry.sc.c || cs.f !== entry.sc.f || cs.l !== entry.sc.l)) {
 const inf = extractPanelInfo(p);
 if (inf.t && `sig${inf.k}` !== entry.sk) return false;
 entry.sc = cs;
 }
 return true;
 };

 const flushPartialToPanels = (partialStr, streamOpts = null) => {
 const trimmed = String(partialStr || '').trimStart();
 if (!trimmed || trimmed === entry.lp || entry.x) return;
 const isFirstChunk = !entry.lp;
 entry.lp = trimmed;
 entry.fa = nowMs();
 entry.pp = '';
 for (const p of entry.ps) {
 if (verifyPanel(p)) {
 if (isFirstChunk) clearPanelStreamState(p);
 renderTranslatedText(p, trimmed, true, null, '', streamOpts);
 }
 }
 };

 const commitFinalPayloadToPanels = (pl) => {
 if (inflightBySig.get(sig) === entry) inflightBySig.delete(sig);
 if (!pl || currentMode === 'off' || entry.x) return;
 for (const p of entry.ps) {
 if (panelActiveEntry.get(p) === entry) panelActiveEntry.delete(p);
 if (!isConn(p)) continue;
 const inf = extractPanelInfo(p);
 if (inf.t && `sig${inf.k}` !== entry.sk) continue;
 if (isPanelCurrentlyExpanded(p) && !isHiddenByAncestor(null, p)) {
 renderTranslatedText(p, pl.z, false, pl.s, pl.e, { truncInfo: pl.tr || entry.tr || null });
 } else {
 clearTriggerStatusBadge(p);
 const m = panelMeta.get(p) || {};
 m.ps = pl.s;
 m.rs = inf.s;
 panelMeta.set(p, m);
 }
 }
 scheduleScan(30);
 };

 const ensurePacerLoop = () => {
 if (entry.pRaf || entry.pTm || entry.x || currentMode === 'off') return;
 const raf = getRafFn();
 if (!raf) return;
 const stepPacer = () => {
 entry.pRaf = null;
 if (currentMode === 'off' || entry.x) return;
 const now = nowMs();
 if (isMotionOff()) {
 if (entry.dn && entry.fn) {
 entry.sh = entry.fn.z;
 commitFinalPayloadToPanels(entry.fn);
 } else if (entry.tg) {
 entry.sh = entry.tg;
 flushPartialToPanels(entry.sh, { inc: true, anim: false, now });
 }
 return;
 }

 const target = entry.tg;
 if (!target) return;
 if (!target.startsWith(entry.sh)) {
 let common = 0;
 const lim = Math.min(target.length, entry.sh.length);
 while (common < lim && target.charCodeAt(common) === entry.sh.charCodeAt(common)) common++;
 entry.sh = target.slice(0, common);
 }

 const backlog = target.length - entry.sh.length;
 if (backlog <= 0) {
 if (entry.dn && entry.fn) commitFinalPayloadToPanels(entry.fn);
 return;
 }

 const highThroughput = backlog > 128;
 const rem = (highThroughput ? STREAM_FLUSH_MS : 30) - (now - entry.pa);
 if (entry.pa > 0 && !entry.dn && rem > 0) {
 entry.pSk = (entry.pSk || 0) + 1;
 if ((highThroughput || entry.pSk >= 2) && typeof setTimeout === 'function' && rem > 6) {
 entry.pSk = 0;
 entry.pTm = setTimeout(() => {
 entry.pTm = null;
 if (!entry.x && currentMode !== 'off') ensurePacerLoop();
 }, Math.ceil(highThroughput ? rem : rem - 2));
 entry.pTm?.unref?.();
 } else {
 entry.pRaf = raf(stepPacer);
 }
 return;
 }
 entry.pSk = 0;

 if (highThroughput) {
 entry.cy = 0;
 entry.pa = now;
 entry.sh = target;
 } else {
 const dt = entry.pa > 0 ? Math.min(80, Math.max(8, now - entry.pa)) : 16.67;
 const basePerFrame = entry.dn
 ? Math.max(3.2, backlog / 6.2)
 : backlog > 48
 ? Math.max(3.0, backlog / 9.5)
 : Math.max(1.25, backlog / 11.5);

 entry.cy += basePerFrame * (dt / 16.67);
 const minChunk = backlog === 1 || entry.dn || now - entry.pa >= 26 ? 1 : 2;
 if (entry.cy < minChunk) {
 entry.pRaf = raf(stepPacer);
 return;
 }

 const nextIdx = advanceSafeChunkEnd(target, entry.sh.length, Math.min(backlog, Math.floor(entry.cy)));
 entry.cy = Math.max(0, entry.cy - (nextIdx - entry.sh.length));
 entry.pa = now;
 entry.sh = target.slice(0, nextIdx);
 }

 flushPartialToPanels(entry.sh, { inc: true, anim: true, now });

 if (entry.sh.length < entry.tg.length) entry.pRaf = raf(stepPacer);
 else if (entry.dn && entry.fn) commitFinalPayloadToPanels(entry.fn);
 };
 entry.pRaf = raf(stepPacer);
 };

 const scheduleAlignedStreamFlush = () => {
 if (entry.fTm || entry.x) return;
 entry.fTm = setTimeout(() => {
 entry.fTm = null;
 if (currentMode === 'off' || entry.x || !entry.pp) return;
 if (entry.fa > 0 && nowMs() - entry.fa < STREAM_FLUSH_MS) return scheduleAlignedStreamFlush();
 flushPartialToPanels(entry.pp);
 }, STREAM_FLUSH_MS);
 };

 const failEntry = (errOrRes) => {
 cancelFlushHandle(entry);
 if (inflightBySig.get(sig) === entry) inflightBySig.delete(sig);
 if (entry.x || currentMode === 'off') return;
 const reason = classifyFailureReason(errOrRes);
 const detail = sanitizeClientErrorText(
 (errOrRes && (errOrRes.error || errOrRes.message)) || (typeof errOrRes === 'string' ? errOrRes : '')
 );
 recordSigFailure(sig, { reason, detail });
 for (const p of entry.ps) {
 if (panelActiveEntry.get(p) === entry) {
 panelActiveEntry.delete(p);
 if (isConn(p)) {
 if (isPanelCurrentlyExpanded(p)) {
 renderFailedState(p, rawText, mode, sig, { reason, detail });
 } else {
 clearPendingKeepRaw(p);
 syncTriggerStatusBadge(p, reason, detail, sig, rawText, mode);
 }
 }
 }
 }
 };

 const reqLang = currentLang || resolveActiveLang();
 br.translateStream(
 { text: sendPlan.text, mode, priority, requestId, force, bypassCache, targetLang: reqLang },
 (partial) => {
 if (currentMode === 'off' || entry.x || (currentLang || resolveActiveLang()) !== reqLang || typeof partial !== 'string' || !partial.trim()) return;
 const trimmed = partial.trimStart();
 if (!trimmed) return;
 if (canUseSmoothStream()) {
 entry.tg = trimmed;
 ensurePacerLoop();
 return;
 }
 entry.pp = trimmed;
 const now = nowMs();
 if (entry.fa === 0) flushPartialToPanels(trimmed);
 else if (now - entry.fa >= STREAM_FLUSH_MS) {
 cancelFlushHandle(entry);
 flushPartialToPanels(trimmed);
 } else scheduleAlignedStreamFlush();
 }
 )
 .then((res) => {
 if (currentMode === 'off' || entry.x || res?.cancelled) {
 cancelFlushHandle(entry);
 if (inflightBySig.get(sig) === entry) inflightBySig.delete(sig);
 for (const p of entry.ps) {
 if (isConn(p) && ga(p, A_RDY) !== '1') clearPendingKeepRaw(p);
 }
 return;
 }
 if (res && res.ok && res.skipped) {
 cancelFlushHandle(entry);
 if (inflightBySig.get(sig) === entry) inflightBySig.delete(sig);
 for (const p of entry.ps) {
 if (panelActiveEntry.get(p) === entry) panelActiveEntry.delete(p);
 if (isConn(p)) {
 cleanOverlayKeepRaw(p);
 const inf = extractPanelInfo(p);
 const m = panelMeta.get(p) || {};
 m.skippedSig = sig;
 m.rs = inf.s || quickPanelStamp(p);
 panelMeta.set(p, m);
 }
 }
 return;
 }
 if (res && res.ok && typeof res.text === 'string' && res.text.trim()) {
 const finalZh = res.text.trim();
 const isFb = res.engine === 'machine-fallback' || Boolean(res.fallback);
 const eng = isFb ? 'machine-fallback' : res.engine || (mode === 'machine' ? 'machine' : 'ai');
 failedSigs.delete(sig);
 const isMt = isFb || mode === 'machine', fallbackBase = isMt ? 'mt' : activeStyleTag || 'ai_technical';
 putMemCache(res.key || `${withLangSuffix(fallbackBase, reqLang)}${skelBody}${!isMt && activeModelTag ? `_${activeModelTag}` : ''}`, finalZh, true);
 indexParagraphs(sendPlan.text, finalZh, isMt ? 'machine' : 'ai', reqLang);

 const finalTrunc =
 entry.tr ||
 (res.truncated
 ? { truncated: true, totalChars: res.originalLength || rawText.length, sentChars: res.translatedLength || sendPlan.sentChars }
 : null);

 if ((currentLang || resolveActiveLang()) !== reqLang) {
            cancelFlushHandle(entry);
            if (inflightBySig.get(sig) === entry) inflightBySig.delete(sig);
            for (const p of entry.ps) {
              if (panelActiveEntry.get(p) === entry) panelActiveEntry.delete(p);
            }
            scheduleScan(20);
            return;
          }

          if (
            !res.cached &&
            canUseSmoothStream() &&
            entry.ps.some((p) => isConn(p) && isPanelCurrentlyExpanded(p) && !isHiddenByAncestor(null, p)) &&
            entry.sh.length < finalZh.length &&
            finalZh.startsWith(entry.sh) &&
            (entry.sh.length > 0 || finalZh.length <= 900)
          ) {
            entry.tg = finalZh;
            entry.dn = true;
            entry.fn = { z: finalZh, s: sig, e: eng, tr: finalTrunc };
 ensurePacerLoop();
 return;
 }
 cancelFlushHandle(entry);
 commitFinalPayloadToPanels({ z: finalZh, s: sig, e: eng, tr: finalTrunc });
 } else {
 failEntry(res);
 }
 })
 .catch(failEntry);
 }
 function isHiddenByAncestor(btn, panel) {
 return Boolean((btn && typeof btn[K_CV] === 'function' && !btn[K_CV]()) || (panel && typeof panel[K_CV] === 'function' && !panel[K_CV]()));
 }
 const getDomBus = () => W.__agDomBus || W.__agPrismDomBus || null;
 const hasVisIo = () => Boolean(getDomBus()?.observeVisibility || typeof W.IntersectionObserver === 'function');
 let offVis = new WeakMap(), ioVis = new WeakMap(), offIo = null, ioFlushT = null, lastOffPruneAt = 0;
 const offUnsubs = new Map(), ioPP = new Set(), ioPT = new Set(), ioPC = new Set();
 const pruneOffUnsubs = (force = false) => {
 const now = nowMs();
 if (!force && offUnsubs.size < 32 && now - lastOffPruneAt < 1000) return 0;
 lastOffPruneAt = now;
 let removed = 0;
 if (offUnsubs.size) {
 for (const [el, u] of [...offUnsubs.entries()]) {
 if (!isConn(el)) {
 try { u(); } catch {}
 offUnsubs.delete(el);
 offVis.delete(el);
 ioVis.delete(el);
 removed++;
 }
 }
 }
 for (const el of ioPP) if (!isConn(el)) ioPP.delete(el);
 for (const el of ioPT) if (!isConn(el)) ioPT.delete(el);
 for (const el of ioPC) if (!isConn(el)) ioPC.delete(el);
 return removed;
 };
 const clrVis = () => {
 if (ioFlushT) { clearTimeout(ioFlushT); ioFlushT = null; }
 for (const u of offUnsubs.values()) try { u(); } catch {}
 offUnsubs.clear();
 if (offIo) { try { offIo.disconnect(); } catch {} offIo = null; }
 offVis = new WeakMap(); ioVis = new WeakMap(); ioPP.clear(); ioPT.clear(); ioPC.clear(); hasOffscreenTools = false;
 };
 const flushIoRev = () => {
 ioFlushT = null;
 if (currentMode === 'off') { ioPP.clear(); ioPT.clear(); ioPC.clear(); return; }
 if (ioPP.size) {
 const ps = Array.from(ioPP); ioPP.clear(); syncHydrateBudget = 8;
 try { for (let i = 0; i < ps.length; i++) if (isConn(ps[i])) processSingleTrigger(ps[i], false, 20000 + i); } finally { syncHydrateBudget = 99; }
 }
 if (ioPT.size) {
 const ts = Array.from(ioPT).filter((c) => isConn(c) && !isHiddenByAncestor(null, c)); ioPT.clear();
 if (ts.length && translateToolSummaries) {
 const tps = new Set(), cs = [];
 for (let i = 0; i < ts.length; i++) {
 const c = ts[i], bs = c.querySelectorAll?.(SEL_TRIGGER);
 if (bs) for (let j = 0; j < bs.length; j++) { const tp = nextSib(bs[j]); if (tp) tps.add(tp); }
 cs.push(ga(c, 'data-testid') === 'tool-call-row' || ga(c, 'data-ag-tool-row') === '1' ? { __rows: [c] } : c);
 }
 scanToolSummaryContainers({ containers: cs, thoughtPanelSet: tps });
 }
 }
 if (ioPC.size) { const hasLiveC = Array.from(ioPC).some(isConn); ioPC.clear(); if (hasLiveC && translateTitles) scanConversationTitles(); }
 };
 const onIoVis = (el) => {
 const u = offUnsubs.get(el); if (u) { try { u(); } catch {} offUnsubs.delete(el); }
 const rec = offVis.get(el); offVis.delete(el);
 if (!isConn(el)) { ioVis.delete(el); return; }
 ioVis.set(el, true);
 if (!rec || currentMode === 'off') return;
 if (rec.k === 'p') ioPP.add(rec.b || el); else if (rec.k === 't') ioPT.add(el); else ioPC.add(el);
 if (!ioFlushT) { ioFlushT = setTimeout(flushIoRev, 20); ioFlushT?.unref?.(); }
 };
 const watchOff = (el, k = 'p', btn = null) => {
 if (!el || !isConn(el)) return;
 pruneOffUnsubs(offUnsubs.size >= 32);
 if (hasVisIo()) ioVis.set(el, false);
 if (offVis.has(el)) return;
 const b = getDomBus();
 if (b?.observeVisibility) {
 offVis.set(el, { k, b: btn });
 offUnsubs.set(el, b.observeVisibility(el, (st) => { if (st?.visible) onIoVis(el); else ioVis.set(el, false); }, { rootMargin: '800px 0px' }));
 } else if (typeof W.IntersectionObserver === 'function') {
 if (!offIo) offIo = new W.IntersectionObserver((es) => { for (let i = 0; es && i < es.length; i++) { const en = es[i], t = en?.target; if (t) { if (en.isIntersecting) onIoVis(t); else ioVis.set(t, false); } } }, { rootMargin: '800px 0px' });
 offVis.set(el, { k, b: btn }); offUnsubs.set(el, () => { try { offIo?.unobserve?.(el); } catch {} });
 try { offIo.observe(el); } catch {}
 }
 };
 function readViewportDims() { const r = docRoot(); return { vh: W.innerHeight || (r && r.clientHeight) || 0, vw: W.innerWidth || (r && r.clientWidth) || 1440, rem: 32 }; }
 function probeViewportBand(el, vp, deferIo = false) {
 if (getDomBus()?.isSkipped?.(el)) return 0;
 const iv = el ? ioVis.get(el) : undefined;
 if (iv !== undefined) return iv ? 2 : 0;
 if (deferIo && hasVisIo()) return 0;
 if (!el || typeof el.getBoundingClientRect !== 'function') return 2;
 if (vp && typeof vp.rem === 'number') { if (vp.rem <= 0) return 0; vp.rem -= 1; }
 try {
 const rect = el.getBoundingClientRect();
 if (rect.width === 0 && rect.height === 0) return typeof el[K_CV] === 'function' ? 0 : 2;
 const d = vp || readViewportDims(), vh = d.vh, vw = d.vw;
 if (vh <= 0 || rect.height <= 0) return 2;
 if (rect.right < 0 || rect.left > vw) return 0;
 if (rect.bottom >= -120 && rect.top <= vh + 120) return 2;
 if (rect.bottom >= -800 && rect.top <= vh + 800) return 1;
 return 0;
 } catch (_) { return 2; }
 }
 function enqueueHydrate(panel, cached, sig, engine) {
 if (!panel || hydrateQueue.some((x) => x.p === panel)) return;
 hydrateQueue.push({ p: panel, z: cached, s: sig, e: engine });
 if (hydrateHandle) return;
 const step = () => {
 hydrateHandle = null;
 if (currentMode === 'off') return clearHydrateQueue();
 // 两阶段读写分离：先批量读取可见性/视口位置，再统一写入 DOM，消除多帧 Layout Thrashing
 const ready = [];
 while (hydrateQueue.length && ready.length < 3) {
 const it = hydrateQueue.shift();
 if (isConn(it.p) && isPanelCurrentlyExpanded(it.p) && !isHiddenByAncestor(null, it.p) && probeViewportBand(it.p) > 0) {
 ready.push(it);
 }
 }
 for (let i = 0; i < ready.length; i++) {
 const it = ready[i];
 renderTranslatedText(it.p, it.z, false, it.s, it.e);
 }
 if (hydrateQueue.length) (hydrateHandle = setTimeout(step, 16))?.unref?.();
 };
 (hydrateHandle = setTimeout(step, 16))?.unref?.();
 }
 function processSingleTrigger(btn, allowPreloadCollapsed, priority = 0) {
 if (!btn) return;
 const expanded = ga(btn, A_EXP) === 'true';
 if (!expanded && !allowPreloadCollapsed) return;
 const panel = nextSib(btn);
 if (!panel || String(panel.tagName || '').toUpperCase() !== 'DIV') return;
 const streaming = isTriggerStreaming(btn);
 if (streaming) {
 const now = nowMs();
 const prevMeta = panelMeta.get(panel);
 const alreadyStreamingPending = Boolean(prevMeta && prevMeta.s && ga(panel, A_PND) === '1');
 const meta = prevMeta || { h: '', c: now, s: true, m: true, f: 0, ds: '', ps: '', rs: '' };
 meta.s = true;
 meta.m = true;
 meta.f = 0;
 meta.c = now;
 panelMeta.set(panel, meta);
 clearPanelWaitTimer(panel);
 trackStreamingTrigger(btn, panel);
 if (alreadyStreamingPending) return;
 if (expanded && !isHiddenByAncestor(btn, panel)) renderPendingState(panel, getClientPack()[9], 'streaming');
 return;
 }
 untrackStreamingTrigger(btn);
 if (expanded && ga(panel, A_RDY) === '1') {
 const em = panelMeta.get(panel);
 if (em && em.rs === quickPanelStamp(panel) && em.ds && em.ds === ga(panel, A_SIG)) return;
 }
 const hiddenAnc = isHiddenByAncestor(btn, panel);
 if (hiddenAnc && !allowPreloadCollapsed) return;
 const visExpanded = expanded && !hiddenAnc;
 const inf = extractPanelInfo(panel);
 if (!inf.t || inf.z) {
 const prevMeta = panelMeta.get(panel);
 // 防止 React 重绘期间短暂空文本把正在收束的思考块静默清掉并污染缓存签名
 if (!inf.t && ((prevMeta && prevMeta.h && prevMeta.m && nowMs() - prevMeta.c < 2500) || (ga(panel, A_RDY) === '1' && findDirectOverlay(panel)))) {
 scheduleScan(180);
 return;
 }
 if (ga(panel, A_PND) === '1') clearPendingKeepRaw(panel);
 if (ga(panel, A_RDY) === '1' || findDirectOverlay(panel)) {
 cleanOverlayKeepRaw(panel);
 }
 const m0 = prevMeta || {};
 m0.ps = sigFromBody(inf.k, currentMode);
 m0.rs = inf.s;
 delete m0.skippedSig;
 panelMeta.set(panel, m0);
 return;
 }
 const srcSkelHash = `sig${inf.k}`;
 const sig = sigFromBody(inf.k, currentMode);
 if (visExpanded && ga(panel, A_RDY) === '1' && ga(panel, A_SIG) === sig) {
 const meta = panelMeta.get(panel) || {};
 meta.ds = sig;
 meta.rs = inf.s;
 delete meta.skippedSig;
 panelMeta.set(panel, meta);
 return;
 }
 const curMeta = panelMeta.get(panel);
 if (curMeta && curMeta.skippedSig === sig && curMeta.rs === inf.s) {
 return;
 }
 const now = nowMs();
 let meta = panelMeta.get(panel);
 if (!meta) {
 meta = { h: srcSkelHash, c: now, s: false, m: false, f: now - FINISH_GATE_MS, ds: '', ps: '', rs: '' };
 } else if (meta.h !== srcSkelHash) {
 meta.h = srcSkelHash;
 meta.c = now;
 meta.m = true;
 }
 if (meta.s && !meta.f) {
 meta.s = false;
 meta.f = now;
 } else if (!meta.f) {
 meta.f = now - FINISH_GATE_MS;
 }
 panelMeta.set(panel, meta);
 const baseHit = findCachedByBody(inf.k, currentMode), pHit = baseHit ? null : lookupParagraphCache(inf.t, currentMode), cached = baseHit || pHit?.full || '';
 if (cached) {
 if (pHit?.full) putMemCache(`${thoughtTag(currentMode, resolveActiveLang())}${inf.k}${thoughtSfx(currentMode)}`, cached, false);
 clearPanelWaitTimer(panel);
 const eng = currentMode === 'machine' ? 'machine' : 'ai';
 const sendPlan = sliceThoughtForSafeSend(inf.t);
 const truncInfo = sendPlan.truncated ? sendPlan : null;
 if (visExpanded) {
 if (syncHydrateBudget > 0) {
 syncHydrateBudget--;
 renderTranslatedText(panel, cached, false, sig, eng, { truncInfo });
 } else {
 enqueueHydrate(panel, cached, sig, eng);
 }
 } else {
 clearTriggerStatusBadge(panel);
 meta.ps = sig;
 meta.rs = inf.s;
 panelMeta.set(panel, meta);
 }
 return;
 }
 if (visExpanded && pHit?.prefix && ga(panel, A_RDY) !== '1') {
 renderTranslatedText(panel, pHit.prefix, true, null, '', { inc: false, anim: false, now });
 }
 const activeFlight = inflightBySig.get(sig);
 if (activeFlight && !activeFlight.x && now - activeFlight.at <= INFLIGHT_TTL_MS) {
 bindPanelToInflight(activeFlight, panel, visExpanded);
 return;
 }
 if (isSigInCooldown(sig)) {
 const failMeta = getSigFailureMeta(sig);
 if (visExpanded && ga(panel, A_FLD) !== '1') {
 renderFailedState(panel, inf.t, currentMode, sig, failMeta ? { reason: failMeta.r, detail: failMeta.d } : null);
 } else if (failMeta) {
 syncTriggerStatusBadge(panel, failMeta.r, failMeta.d, sig, inf.t, currentMode);
 }
 return;
 }
 const waitMs = meta.m ? Math.max(0, FINISH_GATE_MS - (now - meta.f), QUIET_GATE_MS - (now - meta.c)) : 0;
 if (waitMs > 0) {
 if (visExpanded) renderPendingState(panel, getClientPack()[10], 'settling');
 const startedExpanded = expanded;
 const runWaitCallback = (graceAttempt) => {
 if (currentMode === 'off') return;
 if (!isConn(btn)) {
 // React 可能在静默等待窗口内重建了触发按钮节点，主动补扫而非静默放弃
 scheduleScan(75);
 return;
 }
 const liveExpanded = ga(btn, A_EXP) === 'true' || isPanelCurrentlyExpanded(panel);
 let liveAllowPreload = false;
 if (!liveExpanded && triggerTiming === 'preload') {
 const allBtns = queryTriggers();
 liveAllowPreload = Boolean(allBtns.length > 0 && allBtns[allBtns.length - 1] === btn);
 }
 if (!liveExpanded && !liveAllowPreload) {
 // 展开态若在 QUIET_GATE 期间短暂抖动为未展开，给 1 次短宽限复核，避免误清 pending 静默丢翻
 if (startedExpanded && graceAttempt === 0 && isConn(panel)) {
 setPanelWaitTimer(panel, btn, () => runWaitCallback(1), 160);
 return;
 }
 return clearPendingKeepRaw(panel);
 }
 processSingleTrigger(btn, liveAllowPreload, priority);
 };
 setPanelWaitTimer(panel, btn, () => runWaitCallback(0), waitMs + 25);
 return;
 }
 startOrJoinTranslation(panel, inf.t, currentMode, sig, srcSkelHash, visExpanded, { priority });
 }
 function pruneUnneededPendingRequests(activePanelSet) {
 for (const [sig, entry] of inflightBySig.entries()) {
 if (entry.lp || entry.x) continue;
 if (!entry.ps.some((p) => isConn(p) && activePanelSet.has(p))) {
 cancelTranslateRequest(entry);
 inflightBySig.delete(sig);
 }
 }
 }
 const TOOL_SKIP_TAGS = new Set('SCRIPT,STYLE,SVG,NOSCRIPT,PRE,CODE,A,INPUT,TEXTAREA,SELECT'.split(','));
 function isExcludedToolAncestor(el, thoughtPanelSet) {
 if (!el || el.nodeType !== 1) return true;
 if (thoughtPanelSet && thoughtPanelSet.has(el)) return true;
 if (isOverlayOrIgnoredElement(el) || W.__agPrismToolStepVerbs?.isProseBoundaryEl?.(el)) return true;
 const tag = el.tagName ? String(el.tagName).toUpperCase() : '';
 if (TOOL_SKIP_TAGS.has(tag)) return true;
 const tid = ga(el, 'data-testid') || '';
 if (tid === 'thinking-collapsible-trigger' || tid === 'prism-thought-ai-config' || tid === 'prism-thought-general-config') return true;
 if (hasAttr(el, 'data-file-href') || hasAttr(el, 'data-file-path') || hasAttr(el, 'data-omni-path')) return true;
 return false;
 }
 function wrapWithRawWhitespace(rawStr, translatedStr) {
 const raw = String(rawStr || '');
 const trimmedStart = raw.trimStart();
 if (!trimmedStart) return raw;
 const lead = raw.slice(0, raw.length - trimmedStart.length);
 const trail = raw.slice(raw.trimEnd().length);
 return `${lead}${translatedStr}${trail}`;
 }
 function collectToolSummaryTextNodes(rootNode, outList, visitedNodes, thoughtPanelSet, counts) {
 const c = counts || { ai: 0, st: 0 };
 if (!rootNode || (c.ai >= 24 && c.st >= 200)) return;
 const nt = rootNode.nodeType;
 if (nt === 3) {
 if (visitedNodes.has(rootNode)) return;
 visitedNodes.add(rootNode);
 const val = getTnStr(rootNode);
 const activeLang = resolveActiveLang();
 const prevRec = toolSummaryNodeMap.get(rootNode);
 if (prevRec && prevRec.trans === val && prevRec.lang === activeLang && prevRec.mode === currentMode) return;
 if (val.length > 1024) return;
 const trimmed = trm(val);
 if (!trimmed) return;
 const staticTr = W.__agPrismToolStepVerbs?.lookupStaticToolVerb?.(trimmed, activeLang) || null;
 if (staticTr) {
 if (c.st < 200) { c.st += 1; outList.push({ tn: rootNode, el: parEl(rootNode), raw: val, trimmed, staticTr }); }
 return;
 }
 if (c.ai >= 24 || trimmed.length < 4 || trimmed.length > 280 || !isToolSummaryCandidate(trimmed, activeLang)) return;
 c.ai += 1;
 outList.push({ tn: rootNode, el: parEl(rootNode), raw: val, trimmed });
 return;
 }
 if (nt !== 1 || isExcludedToolAncestor(rootNode, thoughtPanelSet)) return;
 const chs = rootNode[K_CN];
 if (!chs || !chs.length) return;
 for (let i = 0; i < chs.length && (c.ai < 24 || c.st < 200); i++) collectToolSummaryTextNodes(chs[i], outList, visitedNodes, thoughtPanelSet, c);
 }
 function applyToolSummaryText(item, translatedStr, activeLang, mode) {
 if (!item || !item.tn || !isConn(item.tn) || !translatedStr) return;
 const curVal = getTnStr(item.tn);
 if (curVal !== item.raw) return;
 const nextVal = wrapWithRawWhitespace(item.raw, translatedStr);
 if (nextVal === item.raw) return;
 const oldRec = toolSummaryNodeMap.get(item.tn);
 const orig = oldRec && item.raw === oldRec.trans ? oldRec.orig : item.raw;
 if (oldRec) toolSummaryRecords.delete(oldRec);
 fastMutDepth++;
 try {
 setTn(item.tn, nextVal);
 if (item.el) sa(item.el, 'data-op-tool-tr', '1');
 } finally { fastMutDepth = Math.max(0, fastMutDepth - 1); }
 const rec = { tn: item.tn, el: item.el, orig, trans: nextVal, lang: activeLang, mode };
 toolSummaryNodeMap.set(item.tn, rec);
 toolSummaryRecords.add(rec);
 }
 function markLruFail(m, k, u) {
 if (m.has(k)) m.delete(k);
 m.set(k, u);
 while (m.size > 512) { const o = m.keys().next().value; if (o === undefined) break; m.delete(o); }
 }
 function pruneDetachedRecs(s, nm) {
 if (!s.size) return;
 for (const r of Array.from(s)) if (!r || !r.tn || !isConn(r.tn)) { if (r && r.tn) nm.delete(r.tn); s.delete(r); }
 }
 function dispatchBatchTranslate(br, o) {
 const { strings, cands, idxMap, cache, inflight, markFail, applyFn, guardFn, prefix, lang, mode, reqPrefix, pri } = o;
 const batchKey = `${prefix}${strings.join('\x1f')}`;
 if (inflight.has(batchKey)) return;
 const requestId = `${reqPrefix}${nowMs().toString(36)}_${++reqSeq}`;
 inflight.set(batchKey, requestId);
 const onFail = () => {
 const until = nowMs() + 20000;
 for (let k = 0; k < strings.length; k++) markFail(`${prefix}${strings[k]}`, until);
 };
 br.translateStream({ text: JSON.stringify({ v: 1, ...(o.kind ? { kind: o.kind } : {}), items: strings }), mode: mode === 'machine' ? 'tool-batch:machine' : 'tool-batch:ai', priority: pri, requestId, targetLang: lang }, null)
 .then((res) => {
 inflight.delete(batchKey);
 if (!guardFn()) return;
 let outItems = null;
 if (res && res.ok) {
 if (Array.isArray(res.items)) outItems = res.items;
 else if (typeof res.text === 'string' && res.text.trim()) {
 try { const parsed = JSON.parse(res.text); if (Array.isArray(parsed?.items)) outItems = parsed.items; } catch (_) {}
 }
 }
 if (!outItems || outItems.length !== strings.length) return onFail();
 let wroteShort = 0;
 for (let k = 0; k < strings.length; k++) {
 const trText = typeof outItems[k] === 'string' ? outItems[k].trim() : '';
 if (trText && trText !== strings[k]) {
 if (putShortEntry(cache, `${prefix}${strings[k]}`, trText, 600)) wroteShort = 1;
 }
 }
 if (wroteShort && (cache === titleCache || cache === toolSummaryCache)) persistShortCache();
 for (let i = 0; i < cands.length; i++) {
 const cand = cands[i], idx = idxMap.get(cand.trimmed);
 const trText = idx !== undefined && typeof outItems[idx] === 'string' ? outItems[idx].trim() : '';
 if (trText && trText !== cand.trimmed) applyFn(cand, trText, lang, mode);
 }
 })
 .catch(() => { inflight.delete(batchKey); onFail(); });
 }
 const markToolSummaryFailed = (k, u) => markLruFail(toolSummaryFailedUntil, k, u);
 const pruneDetachedToolSummaryRecords = () => pruneDetachedRecs(toolSummaryRecords, toolSummaryNodeMap);
 function collectToolSummaryTargets(vp) {
 const scope = isConn(cachedConvRoot) && cachedConvRoot.querySelectorAll ? cachedConvRoot : document;
 const thoughtPanelSet = new Set(), tBtns = queryTriggers();
 for (let i = 0; i < tBtns.length; i++) { const tp = nextSib(tBtns[i]); if (tp) thoughtPanelSet.add(tp); }
 const containers = [], cachedHits = [], seenContainer = new Set(), rawCands = [];
 const activeLang = resolveActiveLang(), modePrefix = `${currentMode}:${activeLang}:`, visitedNodes = new Set();
 const stage = (c) => { if (c && !seenContainer.has(c) && isConn(c)) { seenContainer.add(c); rawCands.push(c); } };
 const groupTrigs = scope.querySelectorAll ? scope.querySelectorAll(SEL_TOOL_TRIGGERS) : [];
 const findBody = W.__agPrismToolStepVerbs?.findToolCollapsibleBody;
 for (let i = 0; i < groupTrigs.length; i++) {
 const trig = groupTrigs[i]; if (!trig) continue;
 if (ga(trig, 'data-testid') === 'tool-group-collapsible') stage(trig);
 if (ga(trig, A_EXP) !== 'true') continue;
 const bodyDiv = findBody ? findBody(trig) : nextSib(trig);
 if (bodyDiv && (findBody || String(bodyDiv.tagName || '').toUpperCase() === 'DIV')) stage(bodyDiv);
 }
 const visSet = new Set(); let sawOffTool = false;
 const splitCands = (list, el, isRows) => {
 const cands = [];
 if (isRows) { for (let ri = 0; ri < list.length; ri++) collectToolSummaryTextNodes(list[ri], cands, visitedNodes, thoughtPanelSet); }
 else collectToolSummaryTextNodes(el, cands, visitedNodes, thoughtPanelSet);
 const cold = [];
 for (let i = 0; i < cands.length; i++) {
 const cd = cands[i], hit = cd.staticTr || lookupToolCached(modePrefix, cd.trimmed);
 if (hit) cachedHits.push({ c: cd, t: hit }); else cold.push(cd);
 }
 return cold;
 };
 for (let i = 0; i < rawCands.length; i++) {
 const c = rawCands[i];
 const cold = splitCands(null, c, false);
 if (!cold.length) { visSet.add(c); continue; }
 if (probeViewportBand(c, vp, true) === 0) { sawOffTool = true; watchOff(c, 't'); continue; }
 if (isHiddenByAncestor(null, c)) continue;
 visSet.add(c); containers.push({ c, cands: cold });
 }
 const rowEls = scope.querySelectorAll ? scope.querySelectorAll(SEL_TOOL_ROWS) : [];
 if (rowEls && rowEls.length) {
 const orphanRaw = [];
 for (let i = 0; i < rowEls.length; i++) {
 const r = rowEls[i]; let insideKnown = false;
 for (let cur = parEl(r); cur; cur = parEl(cur)) if (seenContainer.has(cur)) { insideKnown = true; break; }
 if (!insideKnown) orphanRaw.push(r);
 }
 const byParent = new Map();
 for (let i = 0; i < orphanRaw.length; i++) {
 const r = orphanRaw[i];
 const p = parEl(r) || r;
 if (!byParent.has(p)) byParent.set(p, []);
 byParent.get(p).push(r);
 }
 for (const [p, rows] of byParent.entries()) {
 if (visSet.has(p)) continue;
 const cold = splitCands(rows, null, true);
 if (!cold.length) { visSet.add(p); continue; }
 const visRows = [];
 for (let ri = 0; ri < rows.length; ri++) {
 const r = rows[ri];
 if (probeViewportBand(r, vp, true) === 0) { sawOffTool = true; watchOff(r, 't'); }
 else if (!isHiddenByAncestor(null, r)) visRows.push(r);
 }
 if (visRows.length) {
 const visSetRow = new Set(visRows);
 const visCold = cold.filter((cd) => { for (let x = cd.el; x; x = parEl(x)) if (visSetRow.has(x)) return true; return false; });
 if (visCold.length) { visSet.add(p); containers.push({ __rows: visRows, cands: visCold }); }
 }
 }
 }
 hasOffscreenTools = sawOffTool;
 return { containers, thoughtPanelSet, cachedHits };
 }
 function queueColdBatch(br, candidates, o) {
 const now = nowMs(), uncached = [], uniq = [], idxMap = new Map();
 for (let i = 0; i < candidates.length; i++) {
 const cand = candidates[i], ck = `${o.prefix}${cand.trimmed}`, hit = cand.staticTr || (o.cache === toolSummaryCache ? lookupToolCached(o.prefix, cand.trimmed) : o.cache.get(ck));
 if (hit) { o.applyFn(cand, hit, o.lang, o.mode); continue; }
 const fu = o.failMap.get(ck);
 if (fu) { if (now < fu) continue; o.failMap.delete(ck); }
 uncached.push(cand);
 if (!idxMap.has(cand.trimmed)) { idxMap.set(cand.trimmed, uniq.length); uniq.push(cand.trimmed); }
 }
 if (!uniq.length) return;
 for (let st = 0; st < uniq.length; st += 24) {
 const bs = uniq.slice(st, st + 24), bSet = new Set(bs), bCands = uncached.filter((c) => bSet.has(c.trimmed)), bIdx = new Map();
 for (let k = 0; k < bs.length; k++) bIdx.set(bs[k], k);
 dispatchBatchTranslate(br, { ...o, strings: bs, cands: bCands, idxMap: bIdx });
 }
 }
 function scanToolSummaryContainers(preRead, cacheOnly = false) {
 pruneDetachedToolSummaryRecords();
 if (!translateToolSummaries || currentMode === 'off' || typeof document === 'undefined') return;
 const plan = preRead || collectToolSummaryTargets(readViewportDims());
 const lang = resolveActiveLang(), mode = currentMode, prefix = `${mode}:${lang}:`;
 if (plan.cachedHits?.length) {
 for (let i = 0; i < plan.cachedHits.length; i++) applyToolSummaryText(plan.cachedHits[i].c, plan.cachedHits[i].t, lang, mode);
 }
 if (cacheOnly || !plan.containers?.length) return;
 const br = getBridge();
 if (!br || typeof br.translateStream !== 'function') return;
 const visitedNodes = new Set();
 for (let ci = 0; ci < plan.containers.length; ci++) {
 const c = plan.containers[ci];
 let cands = c?.cands;
 if (!cands) {
 cands = [];
 if (c && c.__rows) for (let ri = 0; ri < c.__rows.length; ri++) collectToolSummaryTextNodes(c.__rows[ri], cands, visitedNodes, plan.thoughtPanelSet);
 else collectToolSummaryTextNodes(c, cands, visitedNodes, plan.thoughtPanelSet);
 }
 if (cands.length) queueColdBatch(br, cands, {
 failMap: toolSummaryFailedUntil, cache: toolSummaryCache, inflight: toolBatchInflight,
 markFail: markToolSummaryFailed, applyFn: applyToolSummaryText,
 guardFn: () => translateToolSummaries && currentMode === mode && resolveActiveLang() === lang,
 prefix, lang, mode, reqPrefix: 'op_ts_', pri: 8000,
 });
 }
 }
 const TITLE_SKIP_TAGS = new Set('SCRIPT,STYLE,SVG,NOSCRIPT,PRE,CODE,INPUT,TEXTAREA,SELECT,TIME,KBD,SAMP'.split(','));
 const TITLE_HEADING_TAGS = new Set('H1,H2,H3,H4,H5,H6'.split(','));
 const TITLE_CHILD_BADGE_CLS_RE =
 /\b(?:badge|pill|chip|timestamp|time|meta|metadata|count|counter|hotkey|shortcut|avatar|icon|spinner|status|actions?|subtitle|sub-title|subtext|preview|excerpt|snippet|description|desc|caption|footnote|workspace|folder|repo|branch|ag-prism-sb-)\b/i;
 const TITLE_CHILD_BADGE_TID_RE =
 /badge|time|date|action|menu|delete|pin|archive|count|status|icon|subtitle|sub-title|preview|excerpt|summary|desc|meta|workspace|folder|repo|branch|pill|chip|avatar|spinner/i;
 const TITLE_PRIMARY_TID_RE = /(?:^|[-_])title(?:$|[-_])/i;
 const TITLE_STATUS_WORD_RE =
 /^(?:new|active|running|working|thinking|generating|pending|queued|idle|done|completed|finished|failed|error|paused|stopped|draft|pinned|unread|archived|updated|edited|in\s+progress|waiting)$/i;
 function isSidebarStudioActive() {
 try {
 const rootEl = docRoot();
 if (rootEl && ga(rootEl, 'data-ag-prism-sidebar-studio') === 'on') {
 return true;
 }
 return W.__agPrism?.getState?.()?.cfg?.sidebarStudio === 'on';
 } catch (_) {
 return false;
 }
 }
 function isTitleContainerExcluded(container, sidebarOn) {
 let cur = container;
 while (cur && cur.nodeType === 1) {
 if (isOverlayOrIgnoredElement(cur)) return true;
 if (hasAttr(cur, 'data-ag-prism-sidebar-owned')) return true;
 const cls = String(ga(cur, 'class') || cur.className || '');
 if (cls.includes('ag-prism-sb-native-hidden') || cls.includes('ag-prism-chat-row-hidden')) return true;
 if (sidebarOn && (cls.includes('ag-prism-sb-') || cls.includes('ag-sb-'))) return true;
 const tid = ga(cur, 'data-testid') || '';
 if (tid === 'prism-thought-ai-config' || tid === 'prism-thought-general-config') return true;
 cur = parEl(cur);
 }
 return false;
 }
 function isExcludedTitleChild(el, containerRoot, sidebarOn) {
 if (!el || el.nodeType !== 1) return true;
 if (isOverlayOrIgnoredElement(el)) return true;
 if(['data-ag-prism-sidebar-owned','data-ag-no-i18n','data-agi18n-ignore','data-file-href','data-file-path','data-omni-path','data-badge'].some((a)=>hasAttr(el,a)))return true;
 const tag = el.tagName ? String(el.tagName).toUpperCase() : '';
 if (TITLE_SKIP_TAGS.has(tag)) return true;
 const cls = String(ga(el, 'class') || el.className || '');
 if (sidebarOn && (cls.includes('ag-prism-sb-') || cls.includes('ag-sb-'))) return true;
 if (el !== containerRoot) {
 if (tag === 'BUTTON') return true;
 if (ga(el, 'aria-hidden') === 'true') return true;
 const role = low(ga(el, 'role'));
 if (role === 'button' || role === 'status' || role === 'badge') return true;
 if (TITLE_CHILD_BADGE_CLS_RE.test(cls)) return true;
 const tid = ga(el, 'data-testid') || '';
 if (tid && TITLE_CHILD_BADGE_TID_RE.test(tid)) return true;
 }
 return false;
 }
 function findExplicitPrimaryTitleEl(rootEl, containerRoot, sidebarOn) {
 if (!rootEl || rootEl.nodeType !== 1) return null;
 const chs = rootEl[K_CN];
 if (!chs || !chs.length) return null;
 for (let i = 0; i < chs.length; i++) {
 const ch = chs[i];
 if (!ch || ch.nodeType !== 1) continue;
 if (isExcludedTitleChild(ch, containerRoot, sidebarOn)) continue;
 const tid = ga(ch, 'data-testid') || '';
 if (tid && TITLE_PRIMARY_TID_RE.test(tid) && !/subtitle|sub-title/i.test(tid)) return ch;
 const tag = ch.tagName ? String(ch.tagName).toUpperCase() : '';
 if (TITLE_HEADING_TAGS.has(tag)) return ch;
 const nested = findExplicitPrimaryTitleEl(ch, containerRoot, sidebarOn);
 if (nested) return nested;
 }
 return null;
 }
 function findBreadcrumbGroupRoot(el) {
 let cur = parEl(el);
 while (cur && cur.nodeType === 1) {
 const tag = cur.tagName ? String(cur.tagName).toUpperCase() : '';
 if (tag === 'NAV' || tag === 'HEADER' || tag === 'OL' || tag === 'UL') return cur;
 const role = low(ga(cur, 'role'));
 if (role === 'navigation' || role === 'banner' || role === 'list') return cur;
 const aria = low(ga(cur, 'aria-label'));
 if (aria.includes('breadcrumb')) return cur;
 const tid = low(ga(cur, 'data-testid'));
 if (tid.includes('breadcrumb') && tid !== 'breadcrumb-segment') return cur;
 const cls = low(ga(cur, 'class') || cur.className || '');
 if (cls.includes('breadcrumb')) return cur;
 cur = parEl(cur);
 }
 return document.body || docRoot() || '__default_bc__';
 }
 function unbindStaleTitleRec(tn, prevRec, curVal) {
 if (prevRec && prevRec.trans !== curVal) {
 titleNodeMap.delete(tn);
 titleRecords.delete(prevRec);
 if (prevRec.el) ra(prevRec.el, 'data-op-title-tr');
 }
 }
 function isIgnorableTitlePrefixText(trimmed) {
 if (!trimmed || trimmed.length < 2) return true;
 return TITLE_TIME_RE.test(trimmed) || TITLE_NUM_SYM_RE.test(trimmed) || TITLE_STATUS_WORD_RE.test(trimmed);
 }
 function collectTitleTextNodes(rootNode, containerRoot, outList, visitedNodes, sidebarOn, activeLang, primaryOnly = false) {
 if (!rootNode || outList.length >= 40) return false;
 const nt = rootNode.nodeType;
 if (nt === 3) {
 if (visitedNodes.has(rootNode)) return false;
 visitedNodes.add(rootNode);
 const val = getTnStr(rootNode);
 const prevRec = titleNodeMap.get(rootNode);
 if (prevRec && prevRec.trans === val && prevRec.lang === activeLang && prevRec.mode === currentMode) {
 return primaryOnly;
 }
 if (val.length > 1024) {
 unbindStaleTitleRec(rootNode, prevRec, val);
 return primaryOnly;
 }
 const trimmed = trm(val);
 if (!trimmed) {
 unbindStaleTitleRec(rootNode, prevRec, val);
 return false;
 }
 if (primaryOnly && isIgnorableTitlePrefixText(trimmed)) {
 unbindStaleTitleRec(rootNode, prevRec, val);
 return false;
 }
 if (!isTitleCandidate(trimmed, activeLang)) {
 unbindStaleTitleRec(rootNode, prevRec, val);
 return primaryOnly;
 }
 outList.push({ tn: rootNode, el: parEl(rootNode), raw: val, trimmed });
 return primaryOnly;
 }
 if (nt !== 1 || isExcludedTitleChild(rootNode, containerRoot, sidebarOn)) return false;
 const chs = rootNode[K_CN];
 if (!chs || !chs.length) return false;
 for (let i = 0; i < chs.length && outList.length < 40; i++) {
 if (collectTitleTextNodes(chs[i], containerRoot, outList, visitedNodes, sidebarOn, activeLang, primaryOnly)) {
 return true;
 }
 }
 return false;
 }
 function applyTitleText(item, translatedStr, activeLang, mode) {
 if (!item || !item.tn || !isConn(item.tn) || !translatedStr) return;
 const curVal = getTnStr(item.tn);
 if (curVal !== item.raw) return;
 const nextVal = wrapWithRawWhitespace(item.raw, translatedStr);
 if (nextVal === item.raw) return;
 const oldRec = titleNodeMap.get(item.tn);
 const orig = oldRec && item.raw === oldRec.trans ? oldRec.orig : item.raw;
 if (oldRec) titleRecords.delete(oldRec);
 titleInternalMutDepth += 1; fastMutDepth += 1;
 try {
 setTn(item.tn, nextVal);
 if (item.el) sa(item.el, 'data-op-title-tr', '1');
 } finally {
 titleInternalMutDepth = Math.max(0, titleInternalMutDepth - 1);
 fastMutDepth = Math.max(0, fastMutDepth - 1);
 }
 const rec = { tn: item.tn, el: item.el, orig, trans: nextVal, lang: activeLang, mode };
 titleNodeMap.set(item.tn, rec);
 titleRecords.add(rec);
 }
 const clearTitleScanTimer = () => { if (titleScanTimer) { clearTimeout(titleScanTimer); titleScanTimer = null; } };
 const stopTitleObserver = () => { clearTitleScanTimer(); if (titleObserver) { try { titleObserver.disconnect(); } catch (_) {} titleObserver = null; } observedTitleRoots.clear(); };
 function scheduleTitleScan(delayMs = 140) {
 if (!translateTitles || currentMode === 'off' || isDocHiddenOrSleep() || titleScanTimer) return;
 titleScanTimer = setTimeout(() => {
 titleScanTimer = null;
 if (!translateTitles || currentMode === 'off' || isDocHiddenOrSleep()) return;
 const rEl = docRoot();
 if (rEl && ga(rEl, 'data-ag-pp-open') === '1') { scheduleTitleScan(600); return; }
 scanConversationTitles();
 }, delayMs);
 titleScanTimer?.unref?.();
 }
 const isTitleContainerEl = (el) => Boolean(el && el.nodeType === 1 && (TITLE_CONTAINER_TIDS.has(ga(el, 'data-testid') || '') || hasAttr(el, 'data-ag-vtabs-label') || el.classList?.contains?.('ag-prism-part-conv-title')));
 function findTitleContainerAncestor(n) {
 let c = n && n.nodeType === 1 ? n : parEl(n);
 while (c && c.nodeType === 1) { if (isTitleContainerEl(c)) return c; c = parEl(c); }
 return null;
 }
 function bfTitle(el, sbOn, lang, pfx, vis) {
 if (!el || !isConn(el) || isTitleContainerExcluded(el, sbOn)) return false;
 const list = []; collectTitleTextNodes(findExplicitPrimaryTitleEl(el, el, sbOn) || el, el, list, vis, sbOn, lang, true);
 let cold = false;
 for (const cd of list) { const h = titleCache.get(pfx + cd.trimmed) || toolSummaryCache.get(pfx + cd.trimmed); if (h) applyTitleText(cd, h, lang, currentMode); else cold = true; }
 return cold;
 }
 function bfTool(el, lang, pfx) {
 const cs = []; collectToolSummaryTextNodes(el, cs, new Set(), null);
 for (const cd of cs) { const h = cd.staticTr || lookupToolCached(pfx, cd.trimmed); if (h) applyToolSummaryText(cd, h, lang, currentMode); }
 }
 function bfThought(btn) {
 if (!btn || !isConn(btn) || ga(btn, A_EXP) !== 'true' || isTriggerStreaming(btn)) return;
 const p = nextSib(btn);
 if (!p || String(p.tagName || '').toUpperCase() !== 'DIV' || ga(p, A_RDY) === '1') return;
 const inf = extractPanelInfo(p);
 if (!inf.t || inf.z) return;
 const bh = findCachedByBody(inf.k, currentMode), pHit = bh ? null : lookupParagraphCache(inf.t, currentMode), hit = bh || pHit?.full || '';
 if (hit) renderTranslatedText(p, hit, false, sigFromBody(inf.k, currentMode), currentMode === 'machine' ? 'machine' : 'ai', { truncInfo: sliceThoughtForSafeSend(inf.t).truncated ? sliceThoughtForSafeSend(inf.t) : null });
 else if (pHit?.prefix) renderTranslatedText(p, pHit.prefix, true, null, '', { inc: false, anim: false });
 }
 const mkFastCtx = (sbOn, lang, pfx, vis) => ({
 now: perfNow, conn: isConn, ign: isOverlayOrIgnoredElement, isTi: isTitleContainerEl, ancTi: findTitleContainerAncestor, isRel: isTitleMutationRelevant,
 doTi: translateTitles, doTl: translateToolSummaries, hasRoots: observedTitleRoots.size > 0,
 selTh: SEL_TRIGGER, selTl: `${SEL_TOOL_TRIGGERS},${SEL_TOOL_ROWS}`, selTi: SEL_TITLE_CONTAINERS,
 onTh: bfThought, onTl: (e) => bfTool(e, lang, pfx), onTi: (e) => bfTitle(e, sbOn, lang, pfx, vis),
 });
 const stopFastBusSub = () => { if (fastBusUnsub) { try { fastBusUnsub(); } catch (_) {} fastBusUnsub = null; } };
 function ensureFastBusSub() {
 if (fastBusUnsub || currentMode === 'off') return;
 const bus = getDomBus();
 if (!bus || typeof bus.subscribe !== 'function') return;
 fastBusUnsub = bus.subscribe('thought-fast-cache', (recs) => {
 if (currentMode === 'off' || fastMutDepth > 0 || titleInternalMutDepth > 0 || isDocHiddenOrSleep() || !recs?.length) return;
 const tv = tvApi(); if (!tv?.runFastBackfill) return;
 const lang = resolveActiveLang(), r = tv.runFastBackfill(recs, mkFastCtx(translateTitles && isSidebarStudioActive(), lang, `${currentMode}:${lang}:`, new Set()));
 if (r.syncTi && translateTitles) syncTitleObserverTargets();
 if (r.coldTi && translateTitles) scheduleTitleScan(140);
 }, { priority: 'normal', observeOptions: { childList: true, subtree: true } });
 }
 function isSafeTitleObserverRoot(el) {
 if (!el || el.nodeType !== 1 || !isConn(el)) return false;
 if (typeof document !== 'undefined' && (el === document.body || el === document.documentElement)) return false;
 const tid = ga(el, 'data-testid') || '';
 if (tid === 'conversation-view' || tid === 'autoscroll-viewport') return false;
 try { if (el.querySelector?.('[data-testid="conversation-view"], [data-testid="autoscroll-viewport"]')) return false; } catch (_) {}
 return true;
 }
 function isTitleMutationRelevant(rec) {
 if (!rec) return false;
 if (rec.type === 'characterData') {
 const tn = rec.target; if (!tn || tn.nodeType !== 3) return false;
 const pv = titleNodeMap.get(tn); if (pv && pv.trans === getTnStr(tn)) return false;
 const p = parEl(tn); return Boolean(p && !isOverlayOrIgnoredElement(p) && findTitleContainerAncestor(p));
 }
 if (rec.type !== 'childList') return false;
 const tgt = rec.target, ad = rec.addedNodes;
 if (tgt && tgt.nodeType === 1 && !isOverlayOrIgnoredElement(tgt) && findTitleContainerAncestor(tgt)) {
 if (!ad || !ad.length) return true;
 for (const n of ad) {
 if (!n) continue;
 if (n.nodeType === 3) { const pv = titleNodeMap.get(n); if (!pv || pv.trans !== getTnStr(n)) return true; }
 else if (n.nodeType === 1 && !isOverlayOrIgnoredElement(n)) return true;
 }
 return false;
 }
 if (ad?.length) for (const n of ad) {
 if (!n || n.nodeType !== 1 || isOverlayOrIgnoredElement(n)) continue;
 if (isTitleContainerEl(n)) return true;
 try { if (n.querySelector?.(SEL_TITLE_CONTAINERS)) return true; } catch (_) {}
 }
 return false;
 }
 function syncTitleObserverTargets() {
 if (!translateTitles || currentMode === 'off' || typeof document === 'undefined') { stopTitleObserver(); return; }
 const MO = W.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
 if (typeof MO !== 'function') return;
 const desired = new Set();
 for (const l of qsa('[data-testid="conversation-list-sidebar"]')) if (isSafeTitleObserverRoot(l)) desired.add(l);
 for (const el of qsa(SEL_TITLE_CONTAINERS)) {
 if (!el || !isConn(el)) continue;
 if ((ga(el, 'data-testid') || '') === 'breadcrumb-segment') {
 const grp = findBreadcrumbGroupRoot(el), p = parEl(el);
 if (isSafeTitleObserverRoot(grp)) desired.add(grp); else if (isSafeTitleObserverRoot(p)) desired.add(p); else if (isSafeTitleObserverRoot(el)) desired.add(el);
 } else {
 let cov = false;
 for (const r of desired) { try { if (r === el || r.contains?.(el)) { cov = true; break; } } catch (_) {} }
 if (!cov) { const p = parEl(el); if (isSafeTitleObserverRoot(p)) desired.add(p); else if (isSafeTitleObserverRoot(el)) desired.add(el); }
 }
 }
 if (!desired.size) { stopTitleObserver(); return; }
 let reb = !titleObserver;
 if (!reb) for (const cur of observedTitleRoots) if (!isConn(cur) || !desired.has(cur)) { reb = true; break; }
 if (reb) {
 try { titleObserver?.disconnect(); } catch (_) {}
 observedTitleRoots.clear();
 titleObserver = new MO((records) => {
 if (!translateTitles || currentMode === 'off' || titleInternalMutDepth > 0 || fastMutDepth > 0 || isDocHiddenOrSleep() || !Array.isArray(records) || !records.length) return;
 const tv = tvApi();
 if (!tv?.runTitleMutBackfill) { for (const r of records) if (isTitleMutationRelevant(r)) { if (scanConversationTitles(null, true)) scheduleTitleScan(140); return; } return; }
 const lang = resolveActiveLang(), r = tv.runTitleMutBackfill(records, mkFastCtx(isSidebarStudioActive(), lang, `${currentMode}:${lang}:`, new Set()));
 if (r.rel && (r.cold || !r.matched)) { if (!r.matched && scanConversationTitles(null, true)) scheduleTitleScan(140); else if (r.cold) scheduleTitleScan(140); }
 });
 }
 for (const root of desired) {
 if (observedTitleRoots.has(root)) continue;
 try { titleObserver.observe(root, { childList: true, subtree: true, characterData: true }); observedTitleRoots.add(root); } catch (_) {}
 }
 }
 const markTitleFailed = (k, u) => markLruFail(titleFailedUntil, k, u);
 const pruneDetachedTitleRecords = () => pruneDetachedRecs(titleRecords, titleNodeMap);
 function collectTitleTargets(vp, cacheOnly = false) {
 const nodes = qsa(SEL_TITLE_CONTAINERS);
 if (!nodes || !nodes.length) { hasOffscreenTitles = false; return null; }
 const sbOn = isSidebarStudioActive(), activeLang = resolveActiveLang(), modePrefix = `${currentMode}:${activeLang}:`;
 const vis = new Set(), cachedHits = [], coldCands = [], bcGroups = new Map(), vtabs = [];
 let sawOff = false;
 const proc = (el, rChild, q) => {
 const list = []; collectTitleTextNodes(rChild, el, list, vis, sbOn, activeLang, true);
 if (!list.length) return;
 const cCold = [];
 for (let k = 0; k < list.length && q.n < q.max; k++) {
 q.n++;
 const cd = list[k], hit = titleCache.get(modePrefix + cd.trimmed) || toolSummaryCache.get(modePrefix + cd.trimmed);
 if (hit) cachedHits.push({ c: cd, t: hit }); else cCold.push(cd);
 }
 if (cCold.length && !cacheOnly) {
 if (probeViewportBand(el, vp, true) === 0) { sawOff = true; watchOff(el, 'c'); }
 else if (!isHiddenByAncestor(null, el)) coldCands.push(...cCold);
 } else if (cCold.length) coldCands.push(...cCold);
 };
 const sbQ = { n: 0, max: 80 }, bcQ = { n: 0, max: 12 }, vtQ = { n: 0, max: 24 };
 for (const c of nodes) {
 if (!c || !isConn(c) || isTitleContainerExcluded(c, sbOn)) continue;
 if ((ga(c, 'data-testid') || '') === 'breadcrumb-segment') {
 const g = findBreadcrumbGroupRoot(c); let s = bcGroups.get(g); if (!s) { s = []; bcGroups.set(g, s); } s.push(c); continue;
 }
 if (hasAttr(c, 'data-ag-vtabs-label')) { vtabs.push(c); continue; }
 if (sbQ.n < sbQ.max) proc(c, findExplicitPrimaryTitleEl(c, c, sbOn) || c, sbQ);
 }
 for (const s of bcGroups.values()) { if (bcQ.n >= bcQ.max) break; if (s?.length >= 2) proc(s[s.length - 1], s[s.length - 1], bcQ); }
 for (const v of vtabs) { if (vtQ.n >= vtQ.max) break; proc(v, v, vtQ); }
 if (!cacheOnly) hasOffscreenTitles = sawOff;
 return { cachedHits, coldCands, activeLang, activeMode: currentMode, modePrefix, sbCount: sbQ.n };
 }
 function scanConversationTitles(preRead, cacheOnly = false) {
 pruneDetachedTitleRecords();
 if (!translateTitles || currentMode === 'off' || typeof document === 'undefined') { stopTitleObserver(); return false; }
 if (!cacheOnly) syncTitleObserverTargets();
 const plan = preRead || collectTitleTargets(readViewportDims(), cacheOnly);
 if (!plan) return false;
 const { cachedHits, coldCands, activeLang: lang, activeMode: mode, modePrefix: prefix } = plan;
 for (let i = 0; i < cachedHits.length; i++) applyTitleText(cachedHits[i].c, cachedHits[i].t, lang, mode);
 if (cacheOnly) return coldCands.length > 0;
 const br = getBridge();
 if (!br || typeof br.translateStream !== 'function' || !coldCands.length) return false;
 queueColdBatch(br, coldCands, {
 failMap: titleFailedUntil, cache: titleCache, inflight: titleBatchInflight,
 markFail: markTitleFailed, applyFn: applyTitleText,
 guardFn: () => translateTitles && currentMode === mode && resolveActiveLang() === lang,
 prefix, lang, mode, reqPrefix: 'op_tt_', pri: 7000, kind: 'title',
 });
 return false;
 }
 function cancelScanSlice() {
 scanSliceGen++;
 if (scanSliceRaf) { getCafFn()?.(scanSliceRaf); scanSliceRaf = 0; }
 if (scanSliceTimer) { clearTimeout(scanSliceTimer); scanSliceTimer = null; }
 scanSliceState = null;
 }
 function isScanSliceStale(st) {
 if (!st || st.gen !== scanSliceGen || currentMode === 'off') return true;
 if (!st.convRoot) return false;
 if (!isConn(st.convRoot)) return true;
 if (st.convCid && (ga(st.convRoot, 'data-cascade-id') || '') !== st.convCid) return true;
 const live = typeof document !== 'undefined' && document.querySelector ? document.querySelector('[data-testid="conversation-view"]') : null;
 return Boolean(live && live !== st.convRoot);
 }
 function scheduleScanSlice(gen) {
 if (gen !== scanSliceGen || currentMode === 'off' || scanSliceRaf || scanSliceTimer) return;
 const raf = !isDocHiddenOrSleep() ? getRafFn() : null;
 const run = () => { scanSliceRaf = 0; scanSliceTimer = null; runScanSlice(gen); };
 if (raf) scanSliceRaf = raf(run);
 else { scanSliceTimer = setTimeout(run, 0); scanSliceTimer?.unref?.(); }
 }
 function runScanSlice(gen) {
 const st = scanSliceState;
 if (!st || isScanSliceStale(st)) { if (st && st.gen === scanSliceGen) cancelScanSlice(); return; }
 const t0 = perfNow();
 if (st.phase === 'collect') {
 const { triggers, lastIdx, candidates, activePanelSet, vp } = st;
 while (st.idx <= lastIdx) {
 const i = st.idx++, btn = triggers[i];
 if (!btn || !isConn(btn)) continue;
 const isLatest = i === lastIdx, allowPreload = triggerTiming === 'preload' && isLatest, expanded = ga(btn, A_EXP) === 'true';
 if (!allowPreload && !expanded) continue;
 const panel = nextSib(btn);
 let band = 0;
 if (panel) {
 const em = panelMeta.get(panel), streamingNow = isTriggerStreaming(btn);
 if (streamingNow && expanded && isLatest && em && em.s && ga(panel, A_PND) === '1') { trackStreamingTrigger(btn, panel); activePanelSet.add(panel); continue; }
 if (em && !streamingNow && em.rs === quickPanelStamp(panel)) {
 if (expanded && ga(panel, A_RDY) === '1' && em.ds && em.ds === ga(panel, A_SIG)) continue;
 if (!expanded) { const inf = rawCacheMap.get(panel); if (inf && inf.s === em.rs && em.ps && em.ps === sigFromBody(inf.k, currentMode)) continue; }
 }
 if (!isLatest) {
 band = expanded ? probeViewportBand(panel || btn, vp, true) : 0;
 if (band === 0) { st.sawOffscreenLazy = true; watchOff(panel || btn, 'p', btn); continue; }
 if (isHiddenByAncestor(btn, panel)) continue;
 }
 if (em && !streamingNow && em.rs === quickPanelStamp(panel) && isHiddenByAncestor(btn, panel)) {
 const inf = rawCacheMap.get(panel);
 if (inf && inf.s === em.rs && em.ps && em.ps === sigFromBody(inf.k, currentMode)) { activePanelSet.add(panel); continue; }
 }
 } else if (!isLatest) {
 band = expanded ? probeViewportBand(btn, vp, true) : 0;
 if (band === 0) { st.sawOffscreenLazy = true; watchOff(btn, 'p', btn); continue; }
 }
 if (panel) activePanelSet.add(panel);
 const tier = isLatest && expanded ? 25 : band === 2 ? 20 : isLatest ? 12 : 10;
 candidates.push({ b: btn, a: allowPreload, p: tier * 1000 + i });
 if (st.idx <= lastIdx && perfNow() - t0 >= SCAN_SLICE_BUDGET_MS) return scheduleScanSlice(gen);
 }
 st.preTitleTargets = translateTitles && typeof document !== 'undefined' ? collectTitleTargets(vp) : null;
 st.preToolTargets = translateToolSummaries && typeof document !== 'undefined' ? collectToolSummaryTargets(vp) : null;
 hasOffscreenLazyPanels = st.sawOffscreenLazy;
 if (inflightBySig.size > 0) pruneUnneededPendingRequests(activePanelSet);
 if (candidates.length > 1) candidates.sort((x, y) => y.p - x.p);
 st.phase = 'process'; st.idx = 0;
 if (candidates.length && perfNow() - t0 >= SCAN_SLICE_BUDGET_MS) return scheduleScanSlice(gen);
 }
 if (st.phase === 'process') {
 if (st.preTitleTargets) { const tt = st.preTitleTargets; st.preTitleTargets = null; if (translateTitles) scanConversationTitles(tt); }
 if (st.preToolTargets) { const pt = st.preToolTargets; st.preToolTargets = null; if (translateToolSummaries) scanToolSummaryContainers(pt); }
 const { candidates } = st;
 if (st.idx < candidates.length) {
 syncHydrateBudget = 8;
 try {
 while (st.idx < candidates.length) {
 if (isScanSliceStale(st)) return cancelScanSlice();
 const c = candidates[st.idx++];
 if (c && isConn(c.b)) processSingleTrigger(c.b, c.a, c.p);
 if (st.idx < candidates.length && perfNow() - t0 >= SCAN_SLICE_BUDGET_MS) return scheduleScanSlice(gen);
 }
 } finally { syncHydrateBudget = 99; }
 }
 st.phase = 'finish';
 }
 if (st.gen !== scanSliceGen) return;
 scanSliceState = null;
 }
 function scanNow() {
 scanTimer = null; scanReschedOnAbort = false;
 cancelScanSlice();
 if (currentMode === 'off') return;
 pruneOffUnsubs(true);
 const triggers = queryTriggers();
 if (!triggers.length) { if (translateToolSummaries) scanToolSummaryContainers(); if (translateTitles) scanConversationTitles(); return; }
 const convRoot = isConn(cachedConvRoot) ? cachedConvRoot : (typeof document !== 'undefined' && document.querySelector ? document.querySelector('[data-testid="conversation-view"]') : null);
 const gen = ++scanSliceGen;
 scanSliceState = {
 gen, convRoot, convCid: convRoot ? (ga(convRoot, 'data-cascade-id') || '') : '',
 triggers: Array.from(triggers), lastIdx: triggers.length - 1, idx: 0, phase: 'collect',
 candidates: [], activePanelSet: new Set(), vp: readViewportDims(), sawOffscreenLazy: false, preToolTargets: null,
 };
 runScanSlice(gen);
 }
 function scheduleScan(delayMs = 55) {
 if (currentMode === 'off') return;
 const bus = getDomBus();
 if (bus?.scheduleTask) {
 if (scanTimer === 'bus') {
 const dead = bus.getDebugState?.()?.pendingTasks === 0 || (scanBusArmedAt > 0 && nowMs() - scanBusArmedAt > Math.max(1200, scanBusDelay + 800));
 if (dead) scanTimer = null;
 else if (delayMs <= 25 && typeof bus.reprioritizeTask === 'function') {
 if (bus.reprioritizeTask('conv:thought-scan', 'user-visible') === true) return;
 scanTimer = null;
 } else {
 scanReschedOnAbort = true;
 scanReschedDelay = Math.min(scanReschedDelay, delayMs);
 return;
 }
 }
 if (scanTimer) return;
 const seq = ++scanBusSeq;
 let ran = false;
 scanTimer = 'bus'; scanBusArmedAt = nowMs(); scanBusDelay = delayMs;
 scanReschedOnAbort = false; scanReschedDelay = delayMs;
 const ret = bus.scheduleTask('conv:thought-scan', () => {
 if (seq !== scanBusSeq) return;
 ran = true; scanTimer = null; scanReschedOnAbort = false;
 scanNow();
 }, { priority: delayMs <= 25 ? 'user-visible' : 'background', delay: delayMs });
 if (ret && typeof ret.then === 'function') {
 const done = () => {
 if (seq !== scanBusSeq) return;
 const retry = !ran && scanReschedOnAbort && currentMode !== 'off', nextMs = scanReschedDelay;
 if (scanTimer === 'bus') scanTimer = null;
 scanReschedOnAbort = false;
 if (retry) scheduleScan(nextMs);
 };
 ret.then(done, done);
 }
 return;
 }
 if (!scanTimer) scanTimer = setTimeout(scanNow, delayMs);
 }
 const clrScan = () => {
 scanBusSeq++; scanReschedOnAbort = false; cancelScanSlice();
 if (scanTimer === 'bus') getDomBus()?.cancelTask?.('conv:thought-scan');
 else if (scanTimer) clearTimeout(scanTimer);
 scanTimer = null;
 };
 const brCall = (action, inp) => {
 const br = getBridge();
 return br ? br.call({ action, ...inp }) : offRes();
 };
 const RESET_SIG_ATTRS = [A_SIG, A_FBK, A_FLD];
 let syncedOnce = false;
 const api = {
 sync(cfg = {}) {
 const nextMode = cfg.thoughtTranslate === 'machine' || cfg.thoughtTranslate === 'ai' ? cfg.thoughtTranslate : 'off';
 const prevTrigger = triggerTiming;
 triggerTiming = cfg.thoughtTrigger === 'expand' ? 'expand' : 'preload';
 const triggerChanged = prevTrigger !== triggerTiming, prevLang = currentLang;
 currentLang = resolveActiveLang(cfg.language);
 const langChanged = prevLang !== currentLang;
 if (langChanged) refreshAllOverlayLocaleStrings();
 let toolSummaryChanged = false, titleChanged = false, viewChanged = false;
 if (typeof cfg.translateToolSummaries === 'boolean') { hasExplicitToolSummaries = true; toolSummaryChanged = setTranslateToolSummariesFlag(cfg.translateToolSummaries, false); }
 if (typeof cfg.translateTitles === 'boolean') { hasExplicitTitles = true; titleChanged = setTranslateTitlesFlag(cfg.translateTitles, false); }
 const incomingView = cfg.thoughtView || cfg.thoughtViewMode;
 if (incomingView === 'bilingual' || incomingView === 'immersive') {
 hasExplicitHostView = viewModeLoaded = true; viewChanged = currentViewMode !== incomingView; currentViewMode = incomingView;
 if (viewChanged || !syncedOnce) { persistViewModePreference(currentViewMode); syncDocViewAttribute(); refreshAllPanelViewModes(viewChanged); }
 }
 const nextProxyMode = typeof cfg.proxyMode === 'string' ? cfg.proxyMode.trim().toLowerCase() : '';
 const proxyModeChanged = Boolean(nextProxyMode && nextProxyMode !== currentProxyMode && syncedOnce);
 if (nextProxyMode) currentProxyMode = nextProxyMode;
 if (nextMode === 'off') { clrScan(); clearAllFailCooldowns(); currentMode = 'off'; syncedOnce = false; releasePrismOverlays(); return; }
 if (triggerTiming === 'expand' && prevTrigger !== 'expand') cancelCollapsedInflightRequests();
 else if (triggerTiming === 'expand') clearAllWaitTimers(true);
 const changed = currentMode !== nextMode, hadPrevEngine = currentMode !== 'off';
 currentMode = nextMode; ensureInitialized();
 if (changed || langChanged || proxyModeChanged) {
 cancelScanSlice();
 clearAllFailCooldowns(); clearHydrateQueue(); restoreAllToolSummaries(); restoreAllTitles();
 if (hadPrevEngine) { clearAllWaitTimers(false); for (const entry of inflightBySig.values()) cancelTranslateRequest(entry); inflightBySig.clear(); }
 const resetPanelSig = (p) => {
 if (!p) return;
 clearTriggerStatusBadge(p); raList(p, RESET_SIG_ATTRS);
 const m = panelMeta.get(p);
 if (m && (m.s || m.m)) { m.ds = m.ps = ''; delete m.skippedSig; } else panelMeta.delete(p);
 };
 qsa(SEL_TRIGGER).forEach((b) => resetPanelSig(nextSib(b)));
 qsa(SEL_OVERLAY).forEach((ov) => resetPanelSig(parEl(ov)));
 }
 const needScan = !syncedOnce || changed || langChanged || proxyModeChanged || viewChanged || triggerChanged || toolSummaryChanged || titleChanged;
 syncedOnce = true;
 if (needScan) scheduleScan(25);
 },
 scan() { scheduleScan(45); },
 scanImmediate() { clrScan(); scanNow(); },
 getViewMode() { loadViewModePreference(); return currentViewMode; },
 setViewMode(nextViewMode, opts = {}) {
 const normalized = nextViewMode === 'bilingual' ? 'bilingual' : 'immersive';
 hasExplicitHostView = viewModeLoaded = true;
 const changed = currentViewMode !== normalized;
 currentViewMode = normalized; persistViewModePreference(normalized); syncDocViewAttribute(); refreshAllPanelViewModes(true);
 if (changed && opts.persistDaemon !== false) void callDaemonRpc({ action: 'save-config', viewMode: normalized }).catch(() => {});
 return currentViewMode;
 },
 getTranslateToolSummaries: () => Boolean(translateToolSummaries),
 setTranslateToolSummaries(enabled, opts = {}) {
 const next = Boolean(enabled); hasExplicitToolSummaries = true;
 const changed = setTranslateToolSummariesFlag(next, true);
 if (changed && opts.persistDaemon === true) void callDaemonRpc({ action: 'save-config', translateToolSummaries: next }).catch(() => {});
 return translateToolSummaries;
 },
 getTranslateTitles: () => Boolean(translateTitles),
 setTranslateTitles(enabled, opts = {}) {
 const next = Boolean(enabled); hasExplicitTitles = true;
 const changed = setTranslateTitlesFlag(next, true);
 if (changed && opts.persistDaemon === true) void callDaemonRpc({ action: 'save-config', translateTitles: next }).catch(() => {});
 return translateTitles;
 },
 retryBlock: (panel) => retryPanelNow(panel),
 clearCooldown: (sig) => clearSigCooldown(sig),
 getLocalCacheStats, clearLocalCache,
 getCacheStats() {
 const l = getLocalCacheStats(), mk = (lo, d, b) => ({ ok: true, localOnly: lo, localEntries: l.memEntries, storageEntries: l.storageEntries, daemonEntries: d, diskBytes: b, totalEntries: Math.max(l.memEntries, d) });
 return callDaemonRpc({ action: 'cache-stats' }).then((r) => (r?.ok && typeof r.entries === 'number' ? mk(false, r.entries, r.diskBytes || 0) : mk(true, 0, 0)), () => mk(true, 0, 0));
 },
 clearCache() {
 const l = clearLocalCache(), mk = (lo, dc) => ({ ok: true, localOnly: lo, localCleared: l.cleared, daemonCleared: dc });
 return callDaemonRpc({ action: 'clear-cache' }).then((r) => (r?.ok ? mk(false, typeof r.cleared === 'number' ? r.cleared : 0) : mk(true, 0)), () => mk(true, 0));
 },
 getConfig: () => brCall('get-config').then((res) => (syncRemoteCfgMeta(res), res)),
 reloadConfig: () => brCall('get-config').then((res) => { if (syncRemoteCfgMeta(res)) { qsa(SEL_TRIGGER).forEach((b) => { const p = nextSib(b); if (p) { clearTriggerStatusBadge(b); raList(p, RESET_SIG_ATTRS); panelMeta.delete(p); } }); clearAllFailCooldowns(); scheduleScan(25); } return res; }),
 saveConfig(input) {
 const bool = (v) => typeof v === 'boolean', ts = input?.translateToolSummaries, tt = input?.translateTitles;
 if (bool(ts)) hasExplicitToolSummaries = true;
 if (bool(tt)) hasExplicitTitles = true;
 return brCall('save-config', input).then((res) => {
 const tagChanged = setActiveStyleTag(res?.styleTag || (res?.stylePreset ? `ai_${res.stylePreset}` : '')) | setActiveModelTag(res?.modelTag);
 if (bool(res?.translateToolSummaries) || bool(ts)) setTranslateToolSummariesFlag(bool(res?.translateToolSummaries) ? res.translateToolSummaries : ts, false);
 if (bool(res?.translateTitles) || bool(tt)) setTranslateTitlesFlag(bool(res?.translateTitles) ? res.translateTitles : tt, false);
 qsa(SEL_TRIGGER).forEach((b) => { const p = nextSib(b); if (p && (tagChanged || ga(p, A_FBK) === '1' || ga(p, A_FLD) === '1' || findChildByClass(b, C_TRG))) { clearTriggerStatusBadge(b); raList(p, RESET_SIG_ATTRS); panelMeta.delete(p); } });
 clearAllFailCooldowns(); scheduleScan(25); return res;
 });
 },
 fetchModels: (input) => brCall('fetch-models', input),
 testConnection: (input) => brCall('test-connection', input),
 diagnose: (input) => brCall('diagnose', input),
 __memCache: memCache, __toolSummaryRecords: toolSummaryRecords, __toolSummaryFailedUntil: toolSummaryFailedUntil,
 __titleRecords: titleRecords, __titleFailedUntil: titleFailedUntil, __observedTitleRoots: observedTitleRoots,
 destroy() {
 currentMode = 'off'; syncedOnce = hasOffscreenLazyPanels = hasOffscreenTitles = false;
 clrScan(); getDomBus()?.cancelGroup?.('conv:thought'); clrVis(); stopTitleObserver();
 if (cacheDirty || persistTimer || persistIdle || memCache.size > storedCount) flushLocalStorageCacheNow();
 if (shortDirty || shortTimer || shortIdle) flushShortCacheNow();
 if (W.CSS && W.CSS.highlights && typeof W.CSS.highlights.delete === 'function') {
  for (let i = 0; i < 5; i++) W.CSS.highlights.delete('ag-stream-f' + i);
 }
 releasePrismOverlays(); hlBks = null;
 },
 };
 W.__agPrismThought = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);