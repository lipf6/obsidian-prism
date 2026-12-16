// Obsidian Prism -- Ch28 Side Stage Fullscreen & Visual Annotation 11-Locale Dict (vendor/side-stage/side-stage-i18n.js)
// Canonical 11 locales, 0 standalone yue, 0 CJK in all 8 non-CJK locales.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const SUPPORTED_LOCALES = Object.freeze([
    'zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR',
  ]);

  const DICT = Object.freeze({
    'zh-CN': {
      mainChatFallback: '主会话',
      backToMain: '返回主会话',
      annotateBtn: '提出修改要求',
      miniPodToggle: '迷你会话舱',
      exitFullscreen: '退出全屏视图',
      podPlaceholder: '快速追问或下达修改指令…',
      podSend: '发送',
      podRunning: 'Agent 执行中',
      podStop: '停止',
      podCollapse: '折叠底座槽',
      podExpand: '展开迷你会话舱',
      capHint: '框选区域',
      capDone: '完成标注',
      capCancel: '取消',
      capNotePlaceholder: '输入这处区域的修改意见…',
      capSave: '加入清单',
      capRegionLabel: '画面选区 #{n}',
      capCount: '已标 {n} 处',
      noComposer: '未找到主对话输入框',
    },
    'zh-TW': {
      mainChatFallback: '主對話',
      backToMain: '返回主對話',
      annotateBtn: '提出修改要求',
      miniPodToggle: '迷你会話艙',
      exitFullscreen: '退出全螢幕視圖',
      podPlaceholder: '快速追問或下達修改指令…',
      podSend: '送出',
      podRunning: 'Agent 執行中',
      podStop: '停止',
      podCollapse: '收合底座槽',
      podExpand: '展開迷你對話艙',
      capHint: '框選區域',
      capDone: '完成標註',
      capCancel: '取消',
      capNotePlaceholder: '輸入此區域的修改意見…',
      capSave: '加入清單',
      capRegionLabel: '畫面選區 #{n}',
      capCount: '已標 {n} 處',
      noComposer: '找不到主對話輸入框',
    },
    en: {
      mainChatFallback: 'Main Chat',
      backToMain: 'Back to main chat',
      annotateBtn: 'Request Changes',
      miniPodToggle: 'Mini Chat Pod',
      exitFullscreen: 'Exit Fullscreen',
      podPlaceholder: 'Quick follow-up or revision instruction...',
      podSend: 'Send',
      podRunning: 'Agent running',
      podStop: 'Stop',
      podCollapse: 'Collapse dock',
      podExpand: 'Expand mini chat pod',
      capHint: 'Select region',
      capDone: 'Done',
      capCancel: 'Cancel',
      capNotePlaceholder: 'Describe requested change for this region...',
      capSave: 'Add to list',
      capRegionLabel: 'Visual region #{n}',
      capCount: '{n} marked',
      noComposer: 'Main composer not found',
    },
    ja: {
      mainChatFallback: 'メイン会話',
      backToMain: 'メイン会話へ戻る',
      annotateBtn: '修正を依頼',
      miniPodToggle: 'ミニチャットポッド',
      exitFullscreen: '全画面を終了',
      podPlaceholder: '追質問や修正指示を入力...',
      podSend: '送信',
      podRunning: 'Agent 実行中',
      podStop: '停止',
      podCollapse: 'ドックを折りたたむ',
      podExpand: 'ミニポッドを展開',
      capHint: '領域を選択',
      capDone: '完了',
      capCancel: 'キャンセル',
      capNotePlaceholder: 'この領域の修正内容を入力...',
      capSave: 'リストに追加',
      capRegionLabel: '画面領域 #{n}',
      capCount: '{n} 件マーク済',
      noComposer: 'メイン入力欄が見つかりません',
    },
    ko: {
      mainChatFallback: '메인 대화',
      backToMain: '메인 대화로 돌아가기',
      annotateBtn: '수정 요청',
      miniPodToggle: '미니 채팅 포드',
      exitFullscreen: '전체 화면 종료',
      podPlaceholder: '빠른 추가 질문 또는 수정 지시...',
      podSend: '보내기',
      podRunning: 'Agent 실행 중',
      podStop: '중지',
      podCollapse: '도크 접기',
      podExpand: '미니 포드 펼치기',
      capHint: '영역 선택',
      capDone: '완료',
      capCancel: '취소',
      capNotePlaceholder: '이 영역의 수정 요청을 입력하세요...',
      capSave: '목록에 추가',
      capRegionLabel: '화면 영역 #{n}',
      capCount: '{n}개 표시됨',
      noComposer: '메인 입력창을 찾을 수 없습니다',
    },
    es: {
      mainChatFallback: 'Chat principal',
      backToMain: 'Volver al chat principal',
      annotateBtn: 'Pedir cambios',
      miniPodToggle: 'Mini chat',
      exitFullscreen: 'Salir de pantalla completa',
      podPlaceholder: 'Seguimiento rapido o instruccion de cambio...',
      podSend: 'Enviar',
      podRunning: 'Agente en ejecucion',
      podStop: 'Detener',
      podCollapse: 'Contraer barra',
      podExpand: 'Expandir mini chat',
      capHint: 'Seleccionar area',
      capDone: 'Listo',
      capCancel: 'Cancelar',
      capNotePlaceholder: 'Describe el cambio para esta zona...',
      capSave: 'Agregar a lista',
      capRegionLabel: 'Zona visual #{n}',
      capCount: '{n} marcadas',
      noComposer: 'No se encontro el editor principal',
    },
    fr: {
      mainChatFallback: 'Discussion principale',
      backToMain: 'Retour a la discussion',
      annotateBtn: 'Demander des modifications',
      miniPodToggle: 'Mini capsule',
      exitFullscreen: 'Quitter le plein ecran',
      podPlaceholder: 'Question rapide ou consigne de retouche...',
      podSend: 'Envoyer',
      podRunning: 'Agent en cours',
      podStop: 'Arreter',
      podCollapse: 'Replier le dock',
      podExpand: 'Ouvrir la mini capsule',
      capHint: 'Selectionner zone',
      capDone: 'Termine',
      capCancel: 'Annuler',
      capNotePlaceholder: 'Decrivez la modification souhaitee...',
      capSave: 'Ajouter a la liste',
      capRegionLabel: 'Zone visuelle #{n}',
      capCount: '{n} marquees',
      noComposer: 'Zone de saisie principale introuvable',
    },
    de: {
      mainChatFallback: 'Hauptchat',
      backToMain: 'Zurueck zum Hauptchat',
      annotateBtn: 'Aenderungen anfordern',
      miniPodToggle: 'Mini-Chat-Pod',
      exitFullscreen: 'Vollbild beenden',
      podPlaceholder: 'Schnelle Rueckfrage oder Aenderungswunsch...',
      podSend: 'Senden',
      podRunning: 'Agent aktiv',
      podStop: 'Stopp',
      podCollapse: 'Dock einklappen',
      podExpand: 'Mini-Pod ausklappen',
      capHint: 'Bereich waehlen',
      capDone: 'Fertig',
      capCancel: 'Abbrechen',
      capNotePlaceholder: 'Gewuenschte Aenderung fuer diesen Bereich...',
      capSave: 'Zur Liste',
      capRegionLabel: 'Bildbereich #{n}',
      capCount: '{n} markiert',
      noComposer: 'Haupt-Eingabefeld nicht gefunden',
    },
    tr: {
      mainChatFallback: 'Ana Sohbet',
      backToMain: 'Ana sohbete don',
      annotateBtn: 'Degisiklik Iste',
      miniPodToggle: 'Mini Sohbet',
      exitFullscreen: 'Tam Ekrandan Cik',
      podPlaceholder: 'Hizli takip sorusu veya duzeltme talimati...',
      podSend: 'Gonder',
      podRunning: 'Ajan calisiyor',
      podStop: 'Durdur',
      podCollapse: 'Cubugu daralt',
      podExpand: 'Mini sohbeti genislet',
      capHint: 'Alan secin',
      capDone: 'Bitti',
      capCancel: 'Iptal',
      capNotePlaceholder: 'Bu bolge icin degisiklik notunu yazin...',
      capSave: 'Listeye ekle',
      capRegionLabel: 'Gorsel alan #{n}',
      capCount: '{n} isaretli',
      noComposer: 'Ana giris kutusu bulunamadi',
    },
    vi: {
      mainChatFallback: 'Hoi thoai chinh',
      backToMain: 'Quay lai hoi thoai chinh',
      annotateBtn: 'Yeu cau chinh sua',
      miniPodToggle: 'Hop chat mini',
      exitFullscreen: 'Thoat toan man hinh',
      podPlaceholder: 'Hoi tiep nhanh hoac chi dan sua doi...',
      podSend: 'Gui',
      podRunning: 'Agent dang chay',
      podStop: 'Dung',
      podCollapse: 'Thu gon thanh',
      podExpand: 'Mo rong hop chat mini',
      capHint: 'Chon vung',
      capDone: 'Xong',
      capCancel: 'Huy',
      capNotePlaceholder: 'Mo ta chinh sua cho vung nay...',
      capSave: 'Them vao danh sach',
      capRegionLabel: 'Vung hinh #{n}',
      capCount: 'Da danh dau {n}',
      noComposer: 'Khong tim thay o nhap chinh',
    },
    'pt-BR': {
      mainChatFallback: 'Chat principal',
      backToMain: 'Voltar ao chat principal',
      annotateBtn: 'Pedir alteracoes',
      miniPodToggle: 'Mini chat',
      exitFullscreen: 'Sair da tela cheia',
      podPlaceholder: 'Pergunta rapida ou instrucao de ajuste...',
      podSend: 'Enviar',
      podRunning: 'Agente em execucao',
      podStop: 'Parar',
      podCollapse: 'Recolher barra',
      podExpand: 'Expandir mini chat',
      capHint: 'Selecionar area',
      capDone: 'Concluir',
      capCancel: 'Cancelar',
      capNotePlaceholder: 'Descreva a alteracao para esta area...',
      capSave: 'Adicionar a lista',
      capRegionLabel: 'Area visual #{n}',
      capCount: '{n} marcadas',
      noComposer: 'Campo de entrada principal nao encontrado',
    },
  });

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

  function resolveLang(doc, win, cfg) {
    const cfgLang = String(cfg?.language || '').trim();
    if (cfgLang && cfgLang !== 'auto') return normalizeLang(cfgLang, win);
    const attr = String(doc?.documentElement?.getAttribute?.('data-ag-cs-lang') || '').trim();
    if (attr && attr !== 'auto') return normalizeLang(attr, win);
    return normalizeLang(doc?.documentElement?.lang || win?.navigator?.language || 'en', win);
  }

  function t(lang, key, vars) {
    const loc = DICT[lang] ? lang : normalizeLang(lang);
    const tbl = DICT[loc] || DICT.en;
    let out = tbl[key] || DICT.en[key] || key;
    if (vars && typeof vars === 'object') {
      for (const k of Object.keys(vars)) out = out.split('{' + k + '}').join(String(vars[k]));
    }
    return out;
  }

  const api = Object.freeze({ SUPPORTED_LOCALES, DICT, normalizeLang, resolveLang, t });
  G.__agPrismSideStageI18n = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismSideStageI18n = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
