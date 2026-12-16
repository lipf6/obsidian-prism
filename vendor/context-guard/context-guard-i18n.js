// Obsidian Prism - Ch24 Context Guard (1/3): 11-locale copy, monochrome card CSS & selectors
(function (root, factory) {
  const api = factory();
  if (root) root.__agPrismContextGuardI18n = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__agPrismContextGuardI18n = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  const LOCALE_MAP = Object.freeze({
    'zh-cn': 0, 'zh-sg': 0, zh: 0,
    'zh-tw': 1, 'zh-hk': 1, 'zh-mo': 1, 'zh-hant': 1,
    en: 2, ja: 3, ko: 4, es: 5, fr: 6, de: 7, tr: 8,
    vi: 9, pt: 10, 'pt-br': 10,
  });

  // @@COPY = key + 11 locales (0:zh-CN..10:pt-BR); @@SEL = selectors (~ -> [data-testid=")
  const ASSET_TABLE = [
    '@@COPY',
    'title\t自动压缩\t自動壓縮\tAuto-Compact\t自動圧縮\t자동 압축\tAutocompactar\tAuto-compaction\tAuto-Kompakt\tOto Sikistir\tTự động nén\tCompactação',
    'titleTip\t后台静默压缩，不打断输入\t背景靜默壓縮，不打斷輸入\tSilent background compact\t入力を妨げず裏側で圧縮\t입력 방해 없이 백그라운드 압축\tCompacta en segundo plano\tCompacte en arrière-plan\tStill im Hintergrund\tArka planda sessizce\tTự nén ngầm, không gián đoạn\tCompacta em segundo plano',
    'off\t关闭\t關閉\tOff\tオフ\t끄기\tApagado\tDésactivé\tAus\tKapali\tTắt\tDesligado',
    'thLabel\t阈值\t閾值\tThreshold\t閾値\t임계값\tUmbral\tSeuil\tSchwelle\tEsik\tNgưỡng\tLimite',
    'compactNowBtn\t立即压缩\t立即壓縮\tCompact now\t今すぐ圧縮\t지금 압축\tCompactar ya\tCompacter\tJetzt kompakt\tSimdi sikistir\tNén ngay\tCompactar',
    'stIdle\t守护中\t守護中\tReady\t待機中\t대기 중\tActivo\tPrêt\tBereit\tHazir\tSẵn sàng\tAtivo',
    'stWaiting\t等本轮结束\t等本輪結束\tWaiting\t応答待ち\t응답 대기\tEsperando\tEn attente\tWarten\tBekliyor\tChờ lượt\tAguardando',
    'stCompacting\t正在压缩…\t正在壓縮…\tCompacting…\t圧縮中…\t압축 중…\tCompactando…\tCompaction…\tKomprimiert…\tSikistiriyor…\tĐang nén…\tCompactando…',
    'stQueuedLs\t已后台排队\t已背景排隊\tQueued\t裏で待機\t대기열 등록\tEn cola\tEn file\tWarteschlange\tSirada\tĐã xếp hàng\tNa fila',
    'stFreed\t已释放\t已釋放\tFreed\t解放\t해제\tLiberado\tLibéré\tFrei\tAcildi\tGiải phóng\tLiberado',
    'stFailed\t未自动触发\t未自動觸發\tNot sent\t未実行\t미실행\tSin activar\tNon lancé\tNicht aktiv\tBaslamadi\tChưa chạy\tNão enviado',
    'stFailedTip\t后台未响应，可重试或输入 /compact\t背景未回應，可重試或輸入 /compact\tNo response; retry or /compact\t応答なし。再試行か /compact\t응답 없음. 재시도 또는 /compact\tSin respuesta; reintenta /compact\tSans réponse ; /compact\tKeine Antwort; /compact\tYanit yok; /compact yaz\tKhông phản hồi; thử /compact\tSem resposta; tente /compact',
    'stWaitTip\t等待当前回复或审批结束后继续\t等待目前回覆或核准結束後繼續\tWaiting for current reply or approval to finish\t現在の応答または承認の完了を待機中\t현재 응답 또는 승인 완료 대기 중\tEsperando a que termine la respuesta o aprobación\tEn attente de la fin de la réponse ou validation\tWarte auf Abschluss von Antwort oder Freigabe\tMevcut yanit veya onay bitince devam eder\tĐang chờ phản hồi hoặc phê duyệt hoàn tất\tAguardando a resposta ou aprovação terminar',
    '@@SEL',
    'CONV\t~conversation-view"]',
    'VIEWPORT\t~autoscroll-viewport"]',
    'SIDE_PANEL\t[data-side-panel-focus-scope="true"],[data-side-panel-body],~side-question-panel"],~side-question-conversation"],~side-question-tab-conversation"],~side-question-tab-content"],~side-question-tab-composer"],~subagent-tab-conversation"],~subagent-tab-content"],~subagent-tab-composer"]',
    'DIFF_SKIP\t~changed-files-card"],.monaco-diff-editor',
    'APPROVAL_BOX\t~ask-question-entry"],~ask-question-option"],~run-command-confirmation"],~command-approval-card"],~tool-approval-card"],~takeover-banner"],~takeover-dialog"],~user-takeover-prompt"],~permission-prompt"],~confirm-action-card"]',
    'APPROVAL_BTN\t~run-command-button"],~run-command-confirm-button"],~accept-command-button"],~approve-command-button"],~approve-tool-button"],~takeover-continue-button"]',
    'DIALOG_SKIP\t[role="dialog"],.agy-overlay,~overview-panel"]',
    'STREAM\t~input-cancel-button"],~stop-button"],~cancel-button"],[data-is-streaming="true"],[data-streaming="true"],[aria-busy="true"]',
    'PULSE_BAR\t#ag-prism-pulse-bar,[data-ag-prism-pulse-bar="true"],#ag-pulse-status-bar,[data-ag-pulse-bar="true"]',
    'COMPACTING\t[data-testid*="compact"],[data-compacting="true"]',
    'NOTICE\t~cleared-step-notice"]',
    'COLLAPSED\t.grid-rows-\\[0fr\\]',
  ].join('\n');

  const copyRows = {};
  const selectorRows = {};
  let section = '';
  for (const line of ASSET_TABLE.split('\n')) {
    if (line.startsWith('@@')) { section = line.slice(2); continue; }
    const tab = line.indexOf('\t');
    if (tab <= 0) continue;
    if (section === 'COPY') copyRows[line.slice(0, tab)] = line.slice(tab + 1).split('\t');
    else if (section === 'SEL') selectorRows[line.slice(0, tab)] = line.slice(tab + 1);
  }

  const COPY = Object.freeze(Object.fromEntries(Object.entries(copyRows).map(([key, vals]) => [key, Object.freeze(vals)])));
  const SEL = Object.freeze(Object.fromEntries(Object.entries(selectorRows).map(([key, raw]) => [key, raw.replace(/~/g, '[data-testid="')])));

  // Pure ASCII monochrome charcoal (dark) & crisp paper (light) CSS, 0 cool blue, <= 1.6 KB
  const CARD_CSS =
    '.ag-pcg-sec{--w:255,255,255;--fd:rgba(var(--w),.08);--tr:rgba(var(--w),.04);--tb:rgba(var(--w),.08);--ac:rgba(var(--w),.12);--ab:rgba(var(--w),.16);--at:var(--f,#ececef);--sh:none;--bc:var(--mu,#98989f);--bh:rgba(var(--w),.07);--hc:#f4f4f5;--pb:rgba(var(--w),.09);--ob:rgba(var(--w),.10);--oc:var(--at);--wb:rgba(var(--w),.07);--wc:var(--at);grid-column:1/-1;display:flex;flex-direction:column;gap:6px;margin:4px 0 0;padding:9px 0 1px;border-top:1px solid var(--d,var(--fd));font:500 11px/1.3 var(--ui,system-ui,sans-serif);color:var(--bc);min-width:0;box-sizing:border-box}' +
    ':host([data-pv-light="1"]) .ag-pcg-sec{--w:24,24,24;--ac:#fff;--ab:rgba(24,24,24,.1);--at:#181818;--sh:0 1px 2px rgba(0,0,0,.07);--bc:#525252;--hc:#141414;--ob:rgba(24,24,24,.08);--oc:#181818;--wb:rgba(24,24,24,.06);--wc:#303030}' +
    '.ag-pcg-hd,.ag-pcg-row{display:flex;align-items:center;gap:6px;min-width:0}.ag-pcg-hd{justify-content:space-between}' +
    '.ag-pcg-lbl{font-weight:600;color:var(--at);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.ag-pcg-st{flex:none;padding:2px 7px;border-radius:99px;background:var(--tr);color:var(--bc);font-size:10px;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}' +
    '.ag-pcg-st[data-tone="ok"]{background:var(--ob);color:var(--oc)}.ag-pcg-st[data-tone="warn"]{background:var(--wb);color:var(--wc)}.ag-pcg-st[data-tone="wait"]{background:var(--ac);color:var(--at)}' +
    '.ag-pcg-cap{flex:none;min-width:26px;font-size:10.5px}.ag-pcg-seg{flex:1 1 auto;min-width:0;display:flex;gap:2px;padding:2px;border-radius:7px;background:var(--tr);border:1px solid var(--tb)}' +
    '.ag-pcg-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;border:1px solid transparent;border-radius:5px;background:transparent;color:var(--bc);font:500 10.5px/1 var(--ui,system-ui,sans-serif);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background-color .14s,border-color .14s,color .14s}' +
    '.ag-pcg-seg .ag-pcg-btn{flex:1 1 0;min-width:0;height:20px;padding:0 3px}.ag-pcg-btn:hover{background:var(--bh);color:var(--hc)}' +
    '.ag-pcg-seg [aria-pressed="true"]{background:var(--ac);border-color:var(--ab);color:var(--at);box-shadow:var(--sh)}' +
    '.ag-pcg-act-btn{width:100%;height:26px;padding:0 8px;border-radius:6px;background:var(--pb);border-color:var(--ab);color:var(--at);font-size:11px}' +
    '.ag-pcg-act-btn:hover:not(:disabled){background:var(--ac)}.ag-pcg-act-btn:disabled{opacity:.55;cursor:default}' +
    '.ag-pcg-btn:focus-visible{outline:1.5px solid var(--ab);outline-offset:1px}:host([data-pv-motion="off"]) .ag-pcg-btn{transition:none}';

  const THRESHOLDS = Object.freeze(['off', '75', '80', '85', '90']);
  const THRESHOLD_ORDER = Object.freeze(['75', '80', '85', '90', 'off']);
  const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const SCROLL_NAV_KEYS = new Set(['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' ']);

  function resolveLocaleIdx(rawLang, doc, win) {
    const raw = String((rawLang && rawLang !== 'auto' ? rawLang : '') || doc?.documentElement?.getAttribute?.('data-ag-cs-lang') || doc?.documentElement?.getAttribute?.('data-ag-prism-lang') || win?.navigator?.language || 'en').trim().toLowerCase().replace(/_/g, '-');
    if (Object.prototype.hasOwnProperty.call(LOCALE_MAP, raw)) return LOCALE_MAP[raw];
    if (/^zh-(tw|hk|mo|hant)/.test(raw)) return 1;
    if (/^zh|^yue/.test(raw)) return 0;
    const base = raw.split('-')[0];
    return Object.prototype.hasOwnProperty.call(LOCALE_MAP, base) ? LOCALE_MAP[base] : 2;
  }

  const getCopyText = (key, idx) => (COPY[key] ? (COPY[key][idx] !== undefined ? COPY[key][idx] : COPY[key][2] || '') : '');

  const ASSETS = Object.freeze({
    CARD_CSS, SELECTORS: SEL, SEL, THRESHOLDS, THRESHOLD_ORDER, GUID_RE, SCROLL_NAV_KEYS,
    VERIFY_POLL_MS: 900, VERIFY_MAX_MS: 30000, VERIFY_QUEUED_MAX_MS: 120000,
    COOLDOWN_MS: 120000, SETTLE_MS: 500, RESULT_HOLD_MS: 5000, RESULT_DROP_PCT: 8, NOTICE_JITTER_MS: 8000,
  });

  return Object.freeze({ LOCALE_MAP, COPY, ASSETS, resolveLocaleIdx, getCopyText });
});
