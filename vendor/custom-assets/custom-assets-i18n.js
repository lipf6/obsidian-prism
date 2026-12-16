// Channel 19 standalone 9-locale dictionary (Global UI Font, xterm Terminal Font & local custom.css)
// Canonical 9 locales: zh-CN / zh-TW / en / ja / ko / es / fr / de / tr (0 CJK in non-CJK locales, 0 yue)
(function (root, factory) {
  const api = factory();
  if (root) root.__agPrismCustomAssetsI18n = api;
  if (typeof window !== 'undefined' && window && window !== root) {
    window.__agPrismCustomAssetsI18n = api;
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const LOCALES = Object.freeze(['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
  const LOCALE_INDEX = Object.freeze(Object.fromEntries(LOCALES.map((loc, idx) => [loc, idx])));

  const TABLE = Object.freeze({
    // Global UI Font
    setUiFontTitle: [
      '全局界面字体',
      '全域介面字型',
      'Global UI Font',
      '全体 UI フォント',
      '전체 UI 글꼴',
      'Fuente global de interfaz',
      'Police globale de l’interface',
      'Globale UI-Schriftart',
      'Genel Arayüz Yazı Tipi',
      'Font giao diện toàn cục',
      'Fonte Global da Interface',
    ],
    setUiFontDesc: [
      '统一修改宿主全局界面字体（侧栏、弹窗、菜单与按钮），自动保护图标字体与代码块；正文为「宿主默认」时自动继承此字体。',
      '統一修改宿主全域介面字型（側欄、彈窗、選單與按鈕），自動保護圖示字型與程式碼區塊；正文為「宿主預設」時自動繼承此字型。',
      'Applies across host UI chrome (sidebars, dialogs, menus, buttons) while protecting icon fonts and monospace code. Chat body inherits this when set to Host Default.',
      'サイドバー・ダイアログ・メニュー等の全体 UI フォントを変更します（アイコンとコードは保護）。チャット本文が既定の時は自動継承します。',
      '사이드바, 대화상자, 메뉴 등 전체 UI 글꼴을 변경합니다(아이콘 및 코드 보호). 채팅 본문이 기본값이면 이 글꼴을 자동 상속합니다.',
      'Cambia la fuente de toda la interfaz (barras, diálogos, menús) protegiendo iconos y código. El texto del chat la hereda si está en Predeterminada.',
      'Applique la police à toute l’interface (barres, dialogues, menus) tout en protégeant icônes et code. Le texte du chat en hérite par défaut.',
      'Passt die Schriftart der gesamten Oberfläche an und schützt Symbole sowie Codeblöcke. Der Chat-Text erbt sie bei Standardeinstellung automatisch.',
      'Simge yazı tiplerini ve kod bloklarını koruyarak tüm arayüz yazı tipini değiştirir. Sohbet metni varsayılan ayardayken bunu devralır.',
      'Áp dụng cho toàn giao diện (thanh bên, hộp thoại, menu, nút), bảo vệ icon và khối mã. Nội dung chat kế thừa khi để Mặc định.',
      'Aplica à interface inteira (barras, diálogos, menus), protegendo ícones e código monoespaçado. O chat herda no padrão do host.',
    ],
    uiFontCustomPlaceholder: [
      '输入全局 UI 字体名，逗号分隔（如 Inter, MiSans, PingFang SC）',
      '輸入全域 UI 字型名，逗號分隔（如 Inter, PingFang TC）',
      'UI font families, comma-separated (e.g. Inter, Segoe UI)',
      'UI フォント名を入力（カンマ区切り、例: Inter, BIZ UDPGothic）',
      'UI 글꼴 이름 입력, 쉼표 구분 (예: Pretendard, Inter)',
      'Fuentes de interfaz separadas por comas (ej. Inter, Segoe UI)',
      'Polices d’interface séparées par des virgules (ex. Inter, Segoe UI)',
      'UI-Schriftarten, kommagetrennt (z. B. Inter, Segoe UI)',
      'Virgülle ayrılmış arayüz yazı tipleri (örn. Inter, Segoe UI)',
      'Tên font UI cách nhau dấu phẩy (vd. Inter, Segoe UI)',
      'Fontes da interface separadas por vírgula (ex.: Inter, Segoe UI)',
    ],
    uiFontPresetDefault: [
      '宿主默认',
      '宿主預設',
      'Host Default',
      'ホスト既定',
      '호스트 기본값',
      'Predeterminada del host',
      'Par défaut de l’hôte',
      'Host-Standard',
      'Ana Uygulama Varsayılanı',
      'Mặc định gốc',
      'Padrão do Host',
    ],
    uiFontPresetSystemSans: [
      '系统无衬线',
      '系統無襯線',
      'System Sans',
      'システムサンセリフ',
      '시스템 산세리프',
      'Sans del sistema',
      'Sans-serif système',
      'System-Sans',
      'Sistem Sans',
      'Sans hệ thống',
      'Sans do Sistema',
    ],
    uiFontPresetNotoSans: [
      '思源黑体 (Noto Sans)',
      '思源黑體 (Noto Sans)',
      'Noto Sans',
      'Noto Sans',
      'Noto Sans',
      'Noto Sans',
      'Noto Sans',
      'Noto Sans',
      'Noto Sans',
      'Noto Sans',
      'Noto Sans',
    ],
    uiFontPresetInter: [
      'Inter',
      'Inter',
      'Inter',
      'Inter',
      'Inter',
      'Inter',
      'Inter',
      'Inter',
      'Inter',
      'Inter',
      'Inter',
    ],
    uiFontPresetHarmony: [
      '鸿蒙黑体 (HarmonyOS Sans)',
      '鴻蒙黑體 (HarmonyOS Sans)',
      'HarmonyOS Sans',
      'HarmonyOS Sans',
      'HarmonyOS Sans',
      'HarmonyOS Sans',
      'HarmonyOS Sans',
      'HarmonyOS Sans',
      'HarmonyOS Sans',
      'HarmonyOS Sans',
      'HarmonyOS Sans',
    ],
    uiFontPresetCustom: [
      '自定义字体',
      '自訂字型',
      'Custom Font',
      'カスタムフォント',
      '사용자 지정 글꼴',
      'Fuente personalizada',
      'Police personnalisée',
      'Benutzerdefinierte Schriftart',
      'Özel Yazı Tipi',
      'Font tùy chỉnh',
      'Fonte Personalizada',
    ],

    // xterm Terminal Font
    setTerminalFontTitle: [
      '终端字体 (xterm)',
      '終端機字型 (xterm)',
      'Terminal Font (xterm)',
      'ターミナルフォント (xterm)',
      '터미널 글꼴 (xterm)',
      'Fuente de terminal (xterm)',
      'Police du terminal (xterm)',
      'Terminal-Schriftart (xterm)',
      'Terminal Yazı Tipi (xterm)',
      'Font Terminal (xterm)',
      'Fonte do Terminal (xterm)',
    ],
    setTerminalFontDesc: [
      '原生同步到内置 xterm.js 终端引擎，精准保持光标与字符列宽对齐（支持 Nerd Font 图标与自定义等宽字体栈）。',
      '原生同步至內建 xterm.js 終端機引擎，精準保持游標與字元欄寬對齊（支援 Nerd Font 圖示與自訂等寬字型堆疊）。',
      'Natively syncs with the built-in xterm.js engine to preserve cursor and character cell alignment (supports Nerd Fonts and custom monospace stacks).',
      '内蔵 xterm.js エンジンにネイティブ同期し、カーソルと文字幅の整列を正確に保ちます（Nerd Font やカスタム等幅スタック対応）。',
      '내장 xterm.js 엔진에 네이티브로 동기화하여 커서와 문자 폭 정렬을 정확히 유지합니다(Nerd Font 및 사용자 지정 고정폭 글꼴 지원).',
      'Se sincroniza de forma nativa con xterm.js para conservar la alineación del cursor y celdas (compatible con Nerd Fonts y pilas monoespaciadas).',
      'Se synchronise nativement avec le moteur xterm.js afin de préserver l’alignement du curseur et des cellules (Nerd Fonts et polices à chasse fixe).',
      'Synchronisiert nativ mit der xterm.js-Engine für exakte Cursor- und Zeichenausrichtung (unterstützt Nerd Fonts und eigene Monospace-Stacks).',
      'İmleç ve karakter hücresi hizalamasını korumak için yerleşik xterm.js motoruyla yerel olarak eşzamanlanır (Nerd Fonts ve özel sabit genişlikli yığınlar desteklenir).',
      'Đồng bộ gốc với xterm.js để giữ thẳng hàng con trỏ & ô ký tự (hỗ trợ Nerd Fonts và font monospace riêng).',
      'Sincroniza nativamente com o xterm.js mantendo alinhamento do cursor e células (compatível com Nerd Fonts).',
    ],
    terminalFontCustomPlaceholder: [
      '输入终端等宽字体名，逗号分隔（如 JetBrainsMono Nerd Font Mono, Cascadia Code）',
      '輸入終端機等寬字型名，逗號分隔（如 JetBrainsMono Nerd Font Mono, Cascadia Code）',
      'Terminal monospace families, comma-separated (e.g. JetBrainsMono Nerd Font Mono, Cascadia Code)',
      'ターミナル等幅フォント名を入力（例: JetBrainsMono Nerd Font Mono, Cascadia Code）',
      '터미널 고정폭 글꼴 이름 입력, 쉼표 구분 (예: JetBrainsMono Nerd Font Mono, Cascadia Code)',
      'Fuentes monoespaciadas para terminal separadas por comas (ej. JetBrainsMono Nerd Font Mono)',
      'Polices monospace du terminal séparées par des virgules (ex. JetBrainsMono Nerd Font Mono)',
      'Terminal-Monospace-Schriften, kommagetrennt (z. B. JetBrainsMono Nerd Font Mono)',
      'Virgülle ayrılmış terminal sabit genişlikli yazı tipleri (örn. JetBrainsMono Nerd Font Mono)',
      'Font monospace terminal cách nhau dấu phẩy (vd. JetBrainsMono Nerd Font Mono)',
      'Fontes monoespaçadas do terminal separadas por vírgula (ex.: JetBrainsMono Nerd Font Mono)',
    ],
    terminalFontPresetDefault: [
      '宿主默认',
      '宿主預設',
      'Host Default',
      'ホスト既定',
      '호스트 기본값',
      'Predeterminada del host',
      'Par défaut de l’hôte',
      'Host-Standard',
      'Ana Uygulama Varsayılanı',
      'Mặc định gốc',
      'Padrão do Host',
    ],
    terminalFontPresetNerdMono: [
      'Nerd Font 等宽',
      'Nerd Font 等寬',
      'Nerd Font Mono',
      'Nerd Font Mono',
      'Nerd Font Mono',
      'Nerd Font Mono',
      'Nerd Font Mono',
      'Nerd Font Mono',
      'Nerd Font Mono',
      'Nerd Font Mono',
      'Nerd Font Mono',
    ],
    terminalFontPresetJetBrains: [
      'JetBrains Mono',
      'JetBrains Mono',
      'JetBrains Mono',
      'JetBrains Mono',
      'JetBrains Mono',
      'JetBrains Mono',
      'JetBrains Mono',
      'JetBrains Mono',
      'JetBrains Mono',
      'JetBrains Mono',
      'JetBrains Mono',
    ],
    terminalFontPresetCascadia: [
      'Cascadia Code',
      'Cascadia Code',
      'Cascadia Code',
      'Cascadia Code',
      'Cascadia Code',
      'Cascadia Code',
      'Cascadia Code',
      'Cascadia Code',
      'Cascadia Code',
      'Cascadia Code',
      'Cascadia Code',
    ],
    terminalFontPresetSfMono: [
      'SF Mono',
      'SF Mono',
      'SF Mono',
      'SF Mono',
      'SF Mono',
      'SF Mono',
      'SF Mono',
      'SF Mono',
      'SF Mono',
      'SF Mono',
      'SF Mono',
    ],
    terminalFontPresetCustom: [
      '自定义终端字体',
      '自訂終端機字型',
      'Custom Terminal Font',
      'カスタムターミナルフォント',
      '사용자 지정 터미널 글꼴',
      'Fuente de terminal personalizada',
      'Police de terminal personnalisée',
      'Benutzerdefinierte Terminal-Schriftart',
      'Özel Terminal Yazı Tipi',
      'Font Terminal riêng',
      'Fonte de Terminal Personalizada',
    ],

    // Local custom.css
    setCustomCssTitle: [
      '自定义 CSS (custom.css)',
      '自訂 CSS (custom.css)',
      'Custom CSS (custom.css)',
      'カスタム CSS (custom.css)',
      '사용자 지정 CSS (custom.css)',
      'CSS personalizado (custom.css)',
      'CSS personnalisé (custom.css)',
      'Benutzerdefiniertes CSS (custom.css)',
      'Özel CSS (custom.css)',
      'CSS tùy chỉnh (custom.css)',
      'CSS Personalizado (custom.css)',
    ],
    setCustomCssDesc: [
      '加载插件目录中的本地 custom.css（最高优先级，保存文件后自动热重载，升级保留；上限 256 KB，自动拦截外部 @import）。',
      '載入外掛目錄中的本機 custom.css（最高優先級，儲存檔案後自動熱重載，升級保留；上限 256 KB，自動攔截外部 @import）。',
      'Loads local custom.css from the plugin folder with highest cascade priority. Saving the file automatically hot-reloads changes (upgrade-safe, <= 256 KB, @import blocked).',
      'プラグイン内のローカル custom.css を最優先で読み込みます。ファイルを保存すると自動でホットリロードされます（更新保護・上限 256 KB・@import 遮断）。',
      '플러그인 폴더의 로컬 custom.css를 최우선으로 적용합니다. 파일을 저장하면 자동으로 즉시 반영됩니다(업데이트 보존, 최대 256 KB, @import 차단).',
      'Carga el archivo local custom.css con máxima prioridad. Al guardar el archivo se recarga automáticamente en caliente (conservado al actualizar, <= 256 KB, sin @import).',
      'Charge le fichier local custom.css avec priorité maximale. L’enregistrement recharge automatiquement les changements à chaud (préservé aux mises à jour, <= 256 Ko, @import bloqué).',
      'Lädt die lokale custom.css mit höchster Priorität. Beim Speichern werden Änderungen automatisch per Hot-Reload übernommen (update-sicher, <= 256 KB, @import blockiert).',
      'Eklenti klasöründeki yerel custom.css dosyasını en yüksek öncelikle yükler. Dosyayı kaydettiğinizde değişiklikler otomatik olarak anında yenilenir (güncellemede korunur, <= 256 KB, @import engelli).',
      'Nạp custom.css cục bộ với độ ưu tiên cao nhất; lưu tệp tự nạp nóng (giữ khi cập nhật, <= 256 KB, chặn @import).',
      'Carrega o custom.css local com prioridade máxima; ao salvar recarrega automaticamente (preservado em atualizações, <= 256 KB, bloqueia @import).',
    ],
    customCssOpenBtn: [
      '打开',
      '開啟',
      'Open',
      '開く',
      '열기',
      'Abrir',
      'Ouvrir',
      'Öffnen',
      'Aç',
      'Mở',
      'Abrir',
    ],
    customCssCreateTemplateBtn: [
      '创建模板',
      '建立範本',
      'Create Template',
      'テンプレート作成',
      '템플릿 생성',
      'Crear plantilla',
      'Créer un modèle',
      'Vorlage erstellen',
      'Şablon Oluştur',
      'Tạo mẫu',
      'Criar Modelo',
    ],
    customCssReloadBtn: [
      '重新加载',
      '重新載入',
      'Reload',
      '再読み込み',
      '다시 불러오기',
      'Recargar',
      'Recharger',
      'Neu laden',
      'Yeniden Yükle',
      'Tải lại',
      'Recarregar',
    ],
    customCssStatusActive: [
      '已生效 ({kb} KB)',
      '已生效 ({kb} KB)',
      'Active ({kb} KB)',
      '適用中 ({kb} KB)',
      '적용됨 ({kb} KB)',
      'Activo ({kb} KB)',
      'Actif ({kb} Ko)',
      'Aktiv ({kb} KB)',
      'Etkin ({kb} KB)',
      'Đang bật ({kb} KB)',
      'Ativo ({kb} KB)',
    ],
    customCssStatusMissing: [
      '未检测到 custom.css（零开销待命）',
      '未偵測到 custom.css（零開銷待命）',
      'No custom.css found (0 overhead)',
      'custom.css 未検出（ゼロ負荷待機）',
      'custom.css 없음 (오버헤드 0)',
      'No se encontró custom.css (sin carga)',
      'Aucun custom.css détecté (0 surcharge)',
      'Keine custom.css gefunden (0 Aufwand)',
      'custom.css bulunamadı (0 yük)',
      'Chưa có custom.css (0 tải)',
      'Nenhum custom.css encontrado (0 sobrecarga)',
    ],
    customCssStatusEmpty: [
      'custom.css 当前为空或仅含注释（保存后自动热重载）',
      'custom.css 目前為空或僅含註解（儲存後自動熱重載）',
      'custom.css is currently empty (saves auto hot-reload)',
      'custom.css は空です（保存時に自動反映）',
      'custom.css 파일이 비어 있습니다 (저장 시 자동 반영)',
      'custom.css está vacío (se recarga automáticamente al guardar)',
      'custom.css est vide (rechargement automatique à l’enregistrement)',
      'custom.css ist leer (Hot-Reload beim Speichern)',
      'custom.css şu anda boş (kaydetmede otomatik yenilenir)',
      'custom.css đang trống (lưu tệp tự nạp nóng)',
      'custom.css está vazio (recarrega automaticamente ao salvar)',
    ],
    customCssStatusDisabled: [
      '已关闭（本地文件保留不受影响）',
      '已關閉（本機檔案保留不受影響）',
      'Disabled (local file preserved)',
      '無効（ローカルファイルは保持）',
      '비활성화됨 (로컬 파일 보존)',
      'Desactivado (archivo local conservado)',
      'Désactivé (fichier local conservé)',
      'Deaktiviert (lokale Datei bleibt erhalten)',
      'Devre dışı (yerel dosya korunur)',
      'Đã tắt (tệp cục bộ được giữ)',
      'Desativado (arquivo local preservado)',
    ],
    customCssStatusTooLarge: [
      '已拒绝：超过 256 KB 安全上限（已禁止打开，请在插件目录处理）',
      '已拒絕：超過 256 KB 安全上限（已禁止開啟，請在外掛目錄處理）',
      'Rejected: exceeds 256 KB safety limit (opening blocked; inspect in plugin folder)',
      '拒否：256 KB の安全上限を超過（安全のため開けません）',
      '거부됨: 256 KB 안전 제한 초과 (보안상 열기 차단됨)',
      'Rechazado: supera 256 KB (apertura bloqueada por seguridad)',
      'Refusé : dépasse 256 Ko (ouverture bloquée par sécurité)',
      'Abgelehnt: > 256 KB Limit (Öffnen aus Sicherheitsgründen blockiert)',
      'Reddedildi: 256 KB sınırını aşıyor (güvenlik için açma engellendi)',
      'Bị từ chối: vượt giới hạn 256 KB (chặn mở vì an toàn)',
      'Rejeitado: excede limite de 256 KB (abertura bloqueada por segurança)',
    ],
    customCssStatusBlockedImports: [
      '已安全拦截 {n} 条 @import 规则',
      '已安全攔截 {n} 條 @import 規則',
      'Blocked {n} @import rule(s) for safety',
      '安全のため @import を {n} 件ブロックしました',
      '안전을 위해 @import 규칙 {n}건을 차단했습니다',
      'Se bloquearon {n} reglas @import por seguridad',
      '{n} règle(s) @import bloquée(s) par sécurité',
      '{n} @import-Regel(n) aus Sicherheitsgründen blockiert',
      'Güvenlik için {n} @import kuralı engellendi',
      'Đã chặn {n} quy tắc @import vì an toàn',
      '{n} regra(s) @import bloqueada(s) por segurança',
    ],
    customCssStatusError: [
      '读取 custom.css 失败（请检查文件权限）',
      '讀取 custom.css 失敗（請檢查檔案權限）',
      'Failed to read custom.css (check permissions)',
      'custom.css の読み込みに失敗しました',
      'custom.css를 읽지 못했습니다 (권한 확인)',
      'Error al leer custom.css (revisa los permisos)',
      'Impossible de lire custom.css (vérifiez les droits)',
      'Fehler beim Lesen von custom.css (Rechte prüfen)',
      'custom.css okunamadı (izinleri kontrol edin)',
      'Không đọc được custom.css (kiểm tra quyền)',
      'Falha ao ler custom.css (verifique as permissões)',
    ],
    customCssStatusSymlink: [
      '已拒绝：不允许符号链接或非普通文件（已禁止打开，请在插件目录检查）',
      '已拒絕：不允許符號連結或非一般檔案（已禁止開啟，請在外掛目錄檢查）',
      'Rejected: symlinks and non-regular files are not allowed (opening blocked)',
      '拒否：シンボリックリンク等は不可（安全のため開けません）',
      '거부됨: 심볼릭 링크 또는 비일반 파일 불가 (보안상 열기 차단됨)',
      'Rechazado: enlaces simbólicos no permitidos (apertura bloqueada)',
      'Refusé : liens symboliques interdits (ouverture bloquée)',
      'Abgelehnt: Symlinks nicht zulässig (Öffnen blockiert)',
      'Reddedildi: sembolik bağlantılara izin verilmez (açma engellendi)',
      'Bị từ chối: không cho phép symlink (đã chặn mở)',
      'Rejeitado: links simbólicos não permitidos (abertura bloqueada)',
    ],
    customCssOpenTooltip: [
      '用系统默认编辑器打开 custom.css（保存后自动热重载）',
      '用系統預設編輯器開啟 custom.css（儲存後自動熱重載）',
      'Open custom.css in your default editor (saves auto hot-reload)',
      '既定のエディタで custom.css を開く（保存時に自動反映）',
      '기본 편집기에서 custom.css 열기 (저장 시 자동 반영)',
      'Abrir custom.css en el editor predeterminado (recarga automática al guardar)',
      'Ouvrir custom.css dans l’éditeur par défaut (rechargement automatique)',
      'custom.css im Standardeditor öffnen (Hot-Reload beim Speichern)',
      'custom.css dosyasını varsayılan düzenleyicide aç (kaydetmede otomatik yenilenir)',
      'Mở custom.css bằng trình sửa mặc định (lưu tệp tự nạp nóng)',
      'Abrir custom.css no editor padrão (recarrega automaticamente ao salvar)',
    ],
    customCssTemplateRequested: [
      '已创建并正在打开 custom.css，保存后自动热重载',
      '已建立並正在開啟 custom.css，儲存後自動熱重載',
      'Created and opening custom.css; saves auto hot-reload',
      'custom.css を作成して開いています（保存時に自動反映）',
      'custom.css를 생성하고 여는 중입니다 (저장 시 자동 반영)',
      'Plantilla creada y abriendo custom.css; se recargará al guardar',
      'Modèle créé et ouverture de custom.css ; rechargement auto à l’enregistrement',
      'Vorlage erstellt und custom.css wird geöffnet; Hot-Reload beim Speichern',
      'custom.css oluşturuldu ve açılıyor; kaydetmede otomatik yenilenir',
      'Đã tạo và đang mở custom.css; lưu tệp tự nạp nóng',
      'Modelo criado e abrindo custom.css; recarrega automaticamente ao salvar',
    ],
    customCssFontOverrideTooltip: [
      '当前由 custom.css 覆写，删除对应变量即可恢复面板控制',
      '目前由 custom.css 覆寫，刪除對應變數即可恢復面板控制',
      'Overridden by custom.css — remove the matching variable to restore panel control',
      'custom.css で上書きされています。該当する変数を削除するとパネル設定に戻ります',
      'custom.css에서 재정의됨 — 해당 변수를 삭제하면 패널 제어로 복원됩니다',
      'Anulado por custom.css — elimina la variable correspondiente para restaurar el control del panel',
      'Remplacé par custom.css — supprimez la variable correspondante pour rétablir le contrôle du panneau',
      'Von custom.css überschrieben — entferne die entsprechende Variable, um die Steuerung wiederherzustellen',
      'custom.css tarafından geçersiz kılındı — panel kontrolünü geri yüklemek için ilgili değişkeni kaldırın',
      'Đang bị custom.css ghi đè — xóa biến tương ứng để bảng điều khiển quản lý lại',
      'Substituído por custom.css — remova a variável correspondente para restaurar o controle do painel',
    ],
  });

  function normalizeLocale(lang) {
    const raw = typeof lang === 'string' ? lang.trim().toLowerCase().replace(/_/g, '-') : '';
    if (!raw || raw === 'auto') return 'en';
    if (
      raw === 'zh-tw' ||
      raw.startsWith('zh-tw-') ||
      raw === 'zh-hk' ||
      raw.startsWith('zh-hk-') ||
      raw === 'zh-mo' ||
      raw.startsWith('zh-mo-') ||
      raw === 'zh-hant' ||
      raw.startsWith('zh-hant-')
    ) {
      return 'zh-TW';
    }
    if (
      raw === 'zh' ||
      raw === 'zh-cn' ||
      raw === 'zh-hans' ||
      raw.startsWith('zh-') ||
      raw === 'yue' ||
      raw.startsWith('yue-') ||
      raw === 'zh-yue' ||
      raw.includes('cantonese')
    ) {
      return 'zh-CN';
    }
    if (raw === 'ja' || raw.startsWith('ja-')) return 'ja';
    if (raw === 'ko' || raw.startsWith('ko-')) return 'ko';
    if (raw === 'es' || raw.startsWith('es-')) return 'es';
    if (raw === 'fr' || raw.startsWith('fr-')) return 'fr';
    if (raw === 'de' || raw.startsWith('de-')) return 'de';
    if (raw === 'tr' || raw.startsWith('tr-') || raw === 'turkish' || raw === 'türkçe' || raw === 'turkce') {
      return 'tr';
    }
    if (raw === 'vi' || raw.startsWith('vi-') || raw === 'vietnamese' || raw === 'tiếng việt' || raw === 'tieng viet') {
      return 'vi';
    }
    if (raw === 'pt' || raw.startsWith('pt-') || raw === 'portuguese' || raw === 'português' || raw === 'portugues') {
      return 'pt-BR';
    }
    return 'en';
  }

  function getStrings(lang) {
    const idx = LOCALE_INDEX[normalizeLocale(lang)] ?? 2;
    const out = {};
    const keys = Object.keys(TABLE);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      out[key] = TABLE[key][idx];
    }
    return out;
  }

  function t(lang, key, vars) {
    if (typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(TABLE, key)) {
      return typeof key === 'string' ? key : '';
    }
    const idx = LOCALE_INDEX[normalizeLocale(lang)] ?? 2;
    const row = TABLE[key];
    let text = typeof row[idx] === 'string' ? row[idx] : row[2] || '';
    if (vars && typeof vars === 'object') {
      text = text.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) =>
        Object.prototype.hasOwnProperty.call(vars, name) && vars[name] !== undefined && vars[name] !== null
          ? String(vars[name])
          : match
      );
    }
    return text;
  }

  return {
    LOCALES,
    TABLE,
    normalizeLocale,
    getStrings,
    t,
  };
});
