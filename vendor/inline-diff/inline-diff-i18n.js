// Obsidian Prism -- Ch6 Inline Diff 11-Locale Dictionary (vendor/inline-diff/inline-diff-i18n.js)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const SUPPORTED_LOCALES = Object.freeze([
    'zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR',
  ]);

  const KEYS = [
    'openSidebar', 'collapse', 'wrap', 'copy', 'copied', 'loading', 'binary', 'noPreview', 'sensitive',
    'snapshotNotice', 'longLineTag', 'stepBadge', 'newFileBadge', 'largeExpandBtn', 'expandAll',
    'expandAllPlain', 'cumulativeNotice', 'annotateLine', 'annotatePlaceholder', 'annotateAdd', 'annotateCancel',
    'expandContext', 'expandMoreHunks', 'annotateEdit', 'annotateDelete',
  ];

  const RAW = {
    'zh-CN': '在侧栏打开完整对比|收起|软换行|复制代码|已复制|正在读取差异...|二进制文件暂不支持预览|当前暂无行内差异|该文件已跳过行内预览|当前文件内容|单行长改|本步|新建|查看完整对比|展开全部（剩余 {n} 行）|展开全部|累计 +{a} -{d}|添加批注|输入修改意见…|加入清单|取消|展开 {n} 行|展开其余 {n} 处改动|编辑|删除',
    'zh-TW': '在側欄開啟完整對比|收合|自動換行|複製程式碼|已複製|正在讀取差異...|二進位檔案暫不支援預覽|目前暫無行內差異|該檔案已略過行內預覽|目前檔案內容|單行長改|本步|新建|檢視完整對比|展開全部（剩餘 {n} 行）|展開全部|累計 +{a} -{d}|新增批註|輸入修改意見…|加入清單|取消|展開 {n} 行|展開其餘 {n} 處改動|編輯|刪除',
    en: 'Open full diff in Sidebar|Collapse|Soft wrap|Copy code|Copied|Loading diff...|Binary file preview unavailable|No inline diff for this step|Inline preview skipped|Current file|long line|This step|New file|View full diff|Expand all ({n} more lines)|Expand all|Total +{a} -{d}|Annotate|Describe change…|Add|Cancel|Expand {n} lines|Show {n} more changes|Edit|Delete',
    ja: 'サイドバーで完全な差分を開く|閉じる|折り返し|コードをコピー|コピー済み|差分を読み込み中...|バイ너リファイルはプレビュー不可|このステップに差分はありません|インライン表示をスキップしました|現在のファイル|長行|このステップ|新規|完全な差分を見る|すべて展開（残り {n} 行）|すべて展開|累計 +{a} -{d}|注釈を追加|修正内容を入力…|追加|キャンセル|{n} 行を展開|残り {n} 箇所の変更を表示|編集|削除',
    ko: '사이드바에서 전체 차이 열기|접기|자동 줄바꿈|코드 복사|복사됨|차이점 불러오는 중...|바이너리 파일은 미리 볼 수 없습니다|이 단계에는 차이가 없습니다|인라인 미리보기를 건너뛰었습니다|현재 파일|긴 줄|이 단계|새 파일|전체 차이 보기|전체 펼치기 ({n}줄 더 있음)|전체 펼치기|누적 +{a} -{d}|주석 추가|수정 요청 입력…|추가|취소|{n}줄 펼치기|나머지 {n}개 변경 보기|편집|삭제',
    es: 'Abrir diff completo en barra lateral|Contraer|Ajuste de linea|Copiar codigo|Copiado|Cargando diff...|Vista previa binaria no disponible|Sin diff en linea para este paso|Vista previa omitida|Archivo actual|linea larga|Este paso|Nuevo|Ver diff completo|Expandir todo ({n} lineas mas)|Expandir todo|Total +{a} -{d}|Anotar|Describe el cambio…|Agregar|Cancelar|Expandir {n} lineas|Mostrar {n} cambios mas|Editar|Eliminar',
    fr: 'Ouvrir le diff complet dans la barre laterale|Reduire|Retour a la ligne|Copier le code|Copie|Chargement du diff...|Apercu binaire indisponible|Aucun diff en ligne pour cette etape|Apercu ignore|Fichier actuel|ligne longue|Cette etape|Nouveau|Voir le diff complet|Tout deplier ({n} lignes de plus)|Tout deplier|Total +{a} -{d}|Annoter|Decrivez la modification…|Ajouter|Annuler|Deplier {n} lignes|Afficher {n} autres modifications|Modifier|Supprimer',
    de: 'Vollstaendigen Diff in Seitenleiste oeffnen|Einklappen|Zeilenumbruch|Code kopieren|Kopiert|Diff wird geladen...|Binaerdatei nicht anzeigbar|Kein Inline-Diff fuer diesen Schritt|Inline-Vorschau uebersprungen|Aktuelle Datei|lange Zeile|Dieser Schritt|Neu|Vollstaendigen Diff anzeigen|Alle ausklappen ({n} weitere Zeilen)|Alle ausklappen|Gesamt +{a} -{d}|Anmerken|Aenderungswunsch…|Hinzufuegen|Abbrechen|{n} Zeilen ausklappen|{n} weitere Aenderungen anzeigen|Bearbeiten|Loeschen',
    tr: 'Tam diffi kenar cubugunda ac|Daralt|Satir kaydir|Kodu kopyala|Kopyalandi|Diff yukleniyor...|Ikili dosya onizlenemez|Bu adim icin diff yok|Satir ici onizleme atlandi|Gecerli dosya|uzun satir|Bu adim|Yeni|Tam diffi gor|Tumunu genislet ({n} satir daha)|Tumunu genislet|Toplam +{a} -{d}|Not ekle|Degisikligi yazin…|Ekle|Iptal|{n} satir genislet|{n} degisiklik daha goster|Duzenle|Sil',
    vi: 'Mo diff day du o thanh ben|Thu gon|Ngat dong mem|Sao chep ma|Da chep|Dang tai khac biet...|Khong ho tro xem tep nhi phan|Khong co diff cho buoc nay|Da bo qua xem truc tiep|Tep hien tai|dong dai|Buoc nay|Moi|Xem diff day du|Mo rong tat ca (con {n} dong)|Mo rong tat ca|Tong +{a} -{d}|Ghi chu|Nhap yeu cau sua…|Them|Huy|Mo rong {n} dong|Hien thi them {n} thay doi|Sua|Xoa',
    'pt-BR': 'Abrir diff completo na barra lateral|Recolher|Quebra de linha|Copiar codigo|Copiado|Carregando diff...|Arquivo binario sem previa|Sem diff para esta etapa|Previa em linha ignorada|Arquivo atual|linha longa|Esta etapa|Novo|Ver diff completo|Expandir tudo (mais {n} linhas)|Expandir tudo|Total +{a} -{d}|Anotar|Descreva a alteracao…|Adicionar|Cancelar|Expandir {n} linhas|Mostrar mais {n} alteracoes|Editar|Excluir',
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
  G.__agPrismInlineDiffI18n = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismInlineDiffI18n = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
