// Obsidian Prism -- Ch27 Codex Flow 11-Locale Dictionary (vendor/codex-flow/codex-flow-i18n.js)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const SUPPORTED_LOCALES = Object.freeze([
    'zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR',
  ]);

  const KEYS = [
    'readFiles', 'ranCommands', 'editedFiles', 'searched', 'toolSteps', 'sepDot',
    'expandSteps', 'collapseSteps', 'galleryCount', 'galleryMore', 'galleryCollapse',
    'zoomIn', 'zoomOut', 'zoomFit', 'zoom100', 'compareOff', 'compareSplit', 'compareWipe',
    'quoteAsk', 'openSidebar', 'close', 'prevImage', 'nextImage', 'quotedToast', 'quoteTemplate', 'imageLoadErr',
    'copyImage', 'copiedImage', 'revealFolder', 'copyFailed',
    'processImages', 'inlineExpand', 'inlineCount', 'viewFull',
  ];

  const RAW = {
    'zh-CN': '已读取 {n} 个文件|运行了 {n} 条命令|修改了 {n} 个文件|执行了 {n} 次搜索|执行了 {n} 个步骤| · |展开步骤明细|收起步骤明细|{n} 张图片|展开剩余 {n} 张|收起图集|放大|缩小|适应|100%|单图|并排|拉帘|引用追问|侧栏打开|关闭|上一张|下一张|已填入输入框|请结合图片「{name}」继续说明：|图片不可用|复制图片|已复制图片|打开文件位置|复制失败|过程图片 · {n} 张|展开预览|{n} 张内联图|查看高清',
    'zh-TW': '已讀取 {n} 個檔案|執行了 {n} 條命令|修改了 {n} 個檔案|執行了 {n} 次搜尋|執行了 {n} 個步驟| · |展開步驟明細|收合步驟明細|{n} 張圖片|展開剩餘 {n} 張|收合圖集|放大|縮小|適應|100%|單圖|並排|拉簾|引用追問|側欄開啟|關閉|上一張|下一張|已填入輸入框|請結合圖片「{name}」繼續說明：|圖片無法載入|複製圖片|已複製圖片|開啟檔案位置|複製失敗|過程圖片 · {n} 張|展開預覽|{n} 張內嵌圖|檢視高畫質',
    en: 'Read {n} files|Ran {n} commands|Edited {n} files|Ran {n} searches|Completed {n} steps| · |Expand step details|Collapse step details|{n} images|Show {n} more|Collapse gallery|Zoom in|Zoom out|Fit|100%|Single|Side-by-side|Wipe|Quote & ask|Open in Sidebar|Close|Previous image|Next image|Inserted into composer|Regarding image "{name}": |Image unavailable|Copy image|Copied image|Reveal in folder|Copy failed|Process images · {n}|Show preview|{n} inline images|View full',
    ja: '{n} 件のファイルを読み込み|{n} 件のコマンドを実行|{n} 件のファイルを編集|{n} 回の検索を実行|{n} ステップを完了| · |ステップ詳細を展開|ステップ詳細を折りたたむ|画像 {n} 枚|残り {n} 枚を表示|ギャラリーを閉じる|拡大|縮小|全体表示|100%|単体|並列|ワイプ|引用して質問|サイドバーで開く|閉じる|前の画像|次の画像|入力欄に挿入しました|画像「{name}」について質問です: |画像を読み込めません|画像をコピー|画像をコピーしました|フォルダで表示|コピーに失敗しました|プロセス画像 · {n} 枚|プレビューを表示|インライン画像 {n} 枚|拡大表示',
    ko: '파일 {n}개 읽음|명령 {n}개 실행|파일 {n}개 수정|검색 {n}회 실행|단계 {n}개 완료| · |단계 세부 정보 펼치기|단계 세부 정보 접기|이미지 {n}장|{n}장 더 보기|갤러리 접기|확대|축소|맞춤|100%|단일|나란히|슬라이더|인용 후 질문|사이드바에서 열기|닫기|이전 이미지|다음 이미지|입력창에 삽입됨|이미지 "{name}" 관련 질문: |이미지를 불러올 수 없음|이미지 복사|이미지를 복사했습니다|폴더에서 열기|복사 실패|처리 이미지 · {n}장|미리보기 펼치기|인라인 이미지 {n}장|크게 보기',
    es: '{n} archivos leidos|{n} comandos ejecutados|{n} archivos editados|{n} busquedas ejecutadas|{n} pasos completados| · |Expandir detalles de pasos|Contraer detalles de pasos|{n} imagenes|Mostrar {n} mas|Contraer galeria|Acercar|Alejar|Ajustar|100%|Unica|Lado a lado|Cortina|Citar y preguntar|Abrir en barra lateral|Cerrar|Imagen anterior|Imagen siguiente|Insertado en el editor|Sobre la imagen "{name}": |Imagen no disponible|Copiar imagen|Imagen copiada|Mostrar en carpeta|Error al copiar|Imagenes de proceso · {n}|Mostrar vista previa|{n} imagenes integradas|Ver completo',
    fr: '{n} fichiers lus|{n} commandes executees|{n} fichiers modifies|{n} recherches effectuees|{n} etapes terminees| · |Afficher le detail des etapes|Replier le detail des etapes|{n} images|Afficher {n} de plus|Replier la galerie|Zoom avant|Zoom arriere|Ajuster|100%|Simple|Cote a cote|Rideau|Citer et demander|Ouvrir dans la barre laterale|Fermer|Image precedente|Image suivante|Insere dans la zone de saisie|A propos de image "{name}" : |Image indisponible|Copier image|Image copiee|Afficher dans le dossier|Echec de copie|Images de processus · {n}|Afficher apercu|{n} images integrees|Voir en grand',
    de: '{n} Dateien gelesen|{n} Befehle ausgefuehrt|{n} Dateien bearbeitet|{n} Suchen ausgefuehrt|{n} Schritte abgeschlossen| · |Schrittdetails ausklappen|Schrittdetails einklappen|{n} Bilder|{n} weitere anzeigen|Galerie einklappen|Vergroessern|Verkleinern|Einpassen|100%|Einzeln|Nebeneinander|Vorhang|Zitieren & fragen|In Seitenleiste oeffnen|Schliessen|Vorheriges Bild|Naechstes Bild|In Eingabefeld eingefuegt|Zu Bild "{name}": |Bild nicht verfuegbar|Bild kopieren|Bild kopiert|Im Ordner anzeigen|Kopieren fehlgeschlagen|Prozessbilder · {n}|Vorschau anzeigen|{n} Inline-Bilder|Vollbild',
    tr: '{n} dosya okundu|{n} komut calistirildi|{n} dosya duzenlendi|{n} arama yapildi|{n} adim tamamlandi| · |Adim detaylarini genislet|Adim detaylarini daralt|{n} gorsel|{n} tane daha goster|Galeriyi daralt|Yakinlastir|Uzaklastir|Sigdir|100%|Tek|Yan yana|Perde|Alintila ve sor|Kenar cubugunda ac|Kapat|Onceki gorsel|Sonraki gorsel|Giris kutusuna eklendi|"{name}" gorseli hakkinda: |Gorsel kullanilamiyor|Gorseli kopyala|Gorsel kopyalandi|Klasorde goster|Kopyalama basarisiz|Islem gorselleri · {n}|Onizlemeyi goster|{n} satir ici gorsel|Tam boyut',
    vi: 'Da doc {n} tep|Da chay {n} lenh|Da sua {n} tep|Da tim kiem {n} lan|Da hoan thanh {n} buoc| · |Mo rong chi tiet buoc|Thu gon chi tiet buoc|{n} hinh anh|Hien them {n} anh|Thu gon thu vien|Phong to|Thu nho|Vua khung|100%|Don|Song song|Keo man|Trich dan & hoi|Mo o thanh ben|Dong|Anh truoc|Anh tiep|Da chen vao o nhap|Ve hinh anh "{name}": |Khong the tai anh|Sao chep anh|Da sao chep anh|Hien thi trong thu muc|Loi sao chep|Anh qua trinh · {n}|Hien xem truoc|{n} anh noi tuyen|Xem lon',
    'pt-BR': '{n} arquivos lidos|{n} comandos executados|{n} arquivos editados|{n} buscas executadas|{n} etapas concluidas| · |Expandir detalhes das etapas|Recolher detalhes das etapas|{n} imagens|Mostrar mais {n}|Recolher galeria|Ampliar|Reduzir|Ajustar|100%|Unica|Lado a lado|Cortina|Citar e perguntar|Abrir na barra lateral|Fechar|Imagem anterior|Proxima imagem|Inserido na caixa de entrada|Sobre a imagem "{name}": |Imagem indisponivel|Copiar imagem|Imagem copiada|Mostrar na pasta|Falha ao copiar|Imagens de processo · {n}|Mostrar previa|{n} imagens integradas|Ver maior',
  };

  const DICT = {};
  for (const loc of SUPPORTED_LOCALES) {
    const parts = RAW[loc].split('|');
    const row = {};
    for (let i = 0; i < KEYS.length; i++) row[KEYS[i]] = parts[i];
    DICT[loc] = Object.freeze(row);
  }
  Object.freeze(DICT);

  function normalizeLang(raw, win) {
    let v = String(raw || '').trim();
    if (!v || v.toLowerCase() === 'auto') {
      const nav = win && 'navigator' in win ? win.navigator : (typeof navigator !== 'undefined' ? navigator : null);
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

  function resolveLang(doc, win, cfg) {
    const c = String(cfg?.language || cfg?.lang || '').trim();
    if (c && c.toLowerCase() !== 'auto') return normalizeLang(c, win);
    const attr = String(doc?.documentElement?.getAttribute?.('data-ag-cs-lang') || '').trim();
    if (attr && attr.toLowerCase() !== 'auto') return normalizeLang(attr, win);
    return normalizeLang(doc?.documentElement?.lang || '', win);
  }

  function t(lang, key, vars) {
    const loc = DICT[lang] ? lang : normalizeLang(lang);
    const tbl = DICT[loc] || DICT.en;
    let out = typeof tbl[key] === 'string' ? tbl[key] : (typeof DICT.en[key] === 'string' ? DICT.en[key] : String(key));
    if (vars && typeof vars === 'object') {
      for (const k of Object.keys(vars)) out = out.split('{' + k + '}').join(String(vars[k]));
    }
    return out;
  }

  const api = { SUPPORTED_LOCALES, DICT, normalizeLang, resolveLang, t };
  G.__agPrismCodexFlowI18n = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismCodexFlowI18n = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
