// Obsidian Prism — Ch7 壁纸设置卡片 9 语种字典与语言解析（含黄金三件套与 4 档导演气质，独立模块）
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const I18N_KEYS =
    'title|desc|enableLabel|on|off|pickBtn|applyBtn|clearBtn|pathPh|opacityLabel|blurLabel|dimLabel|convOverlayLabel|fitLabel|fitCover|fitContain|pauseBlurLabel|pauseBlurDesc|stIdle|stOffline|stActiveImg|stActiveVid|stActiveBuiltin|stBlobFallback|stVideoBlocked|stManualLinux|stCanceled|stPicking|stSaving|stCleared|errUnsupportedExt|errSensitivePath|errSymlink|errUncDevice|errNotFound|errInvalidMagic|errTooLarge|errBlobTooLarge|errGeneric|stageMelt|stageIsland|stageAperture|openHudBtn|studioHint|worldCaustics|worldBlinds|worldMica|worldFacets|worldMeridian|moodAuto|moodEditorial|moodFocus|moodImmersive|noSource|slotDark|slotLight|slotSync|moreFold'.split(
      '|'
    );

  const I18N_ROWS = {
    'zh-CN':
      '自定义静态 / 动态背景壁纸|默认关闭：支持自动策展、四档导演气质、黄金三件套内置母带与本机图片/视频。|启用背景壁纸|开启|关闭|换图 / 选视频|应用|清除|输入图片或 MP4/WebM 路径…|画面显露|柔化度|护眼遮蔽|对话区蒙版|画面填充|裁切填充|完整适配|失焦自动省电|失焦或最小化时暂停动态画面。|未启用壁纸（零占用）。|Prism 守护进程未连接，暂不可用。|已启用静态图片壁纸。|已启用动态视频壁纸。|已启用内置光学母带。|受策略限制，已切换安全小图回退 (<= 8 MB)。|视频受限，已自动安全降级。|Linux 请粘贴本地媒体路径后点击应用。|已取消选择。|正在打开文件选择器…|正在校验并保存…|已清除壁纸并释放端口。|仅支持 JPG/PNG/WebP/GIF/AVIF/MP4/WebM。|禁止读取系统或凭据目录。|禁止使用符号链接作为壁纸。|禁止使用 UNC 网络或设备路径。|文件不存在或无法读取。|文件内容与扩展名不匹配。|文件体积超出允许上限。|图片超过 8 MB 安全回退上限。|操作失败，请检查路径与权限。|融溶|纸岛|取景|打开悬浮光学栏|完整无框画廊、暗房微调与 Steam 壁纸，可点击右上角黑曜棱镜设置栏（Alt+Shift+P）打开「壁纸」面板。|黑曜焦散|晴昼百叶|液态云母|黑曜晶面|子午光晷|自动|画报|专注|沉浸|未选择素材|暗色槽|浅色槽|深浅共用|路径与微调',
    'zh-TW':
      '自訂靜態 / 動態背景桌布|預設關閉：支援自動策展、四檔導演氣質、黃金三件套內建母帶與本機圖片/影片。|啟用背景桌布|開啟|關閉|換圖 / 選影片|套用|清除|輸入圖片或 MP4/WebM 路徑…|畫面顯露|柔化度|護眼遮蔽|對話區蒙版|畫面填充|裁切填充|完整適配|失焦自動省電|視窗失焦時立即暫停動態畫面。|未啟用桌布（零佔用）。|Prism 守護行程未連線，暫不可用。|已啟用靜態圖片桌布。|已啟用動態影片桌布。|已啟用內建光學母帶。|受策略限制，已切換安全小圖回退 (<= 8 MB)。|影片受限，已自動安全降級。|Linux 請貼上本機媒體路徑後點擊套用。|已取消選擇。|正在開啟檔案選擇器…|正在驗證並儲存…|已清除桌布並釋放連接埠。|僅支援 JPG/PNG/WebP/GIF/AVIF/MP4/WebM。|禁止讀取系統或憑證目錄。|禁止使用符號連結作為桌布。|禁止使用 UNC 網路或裝置路徑。|檔案不存在或無法存取。|檔案內容與副檔名不符。|檔案體積超出上限。|圖片超過 8 MB 安全回退上限。|操作失敗，請檢查路徑與權限。|融溶|紙島|取景|開啟懸浮光學欄|完整無框畫廊、暗房微調與 Steam 桌布，可點擊右上角黑曜稜鏡設定欄（Alt+Shift+P）開啟「桌布」面板。|黑曜焦散|晴晝百叶|液態雲母|黑曜晶面|子午光晷|自動|畫報|專注|沉浸|未選擇素材|暗色槽|淺色槽|深淺共用|路徑與微調',
    en:
      'Custom Static / Live Wallpaper|Off by default: auto-curated director moods, built-in optical masters, and local image/video media.|Enable Wallpaper|On|Off|Choose Media|Apply|Clear|Local image or MP4/WebM path...|Reveal|Softness|Shield|Chat Scrim|Image Fit|Fill Crop|Fit Whole|Pause on Blur|Pauses live motion when window loses focus.|Wallpaper disabled.|Prism daemon offline; service unavailable.|Static image wallpaper active.|Live video wallpaper active.|Built-in optical master active.|Switched to safe <= 8 MB image fallback.|Video restricted; safely fell back.|On Linux, paste media path and click Apply.|File selection canceled.|Opening file picker...|Validating and saving...|Wallpaper cleared and port released.|Only JPG/PNG/WebP/GIF/AVIF/MP4/WebM allowed.|System and credential directories are blocked.|Symbolic links are not allowed.|UNC network and device paths are blocked.|File not found or unreadable.|File header does not match extension.|File exceeds maximum size limit.|Image exceeds 8 MB fallback limit.|Action failed. Check path and permissions.|Melt|Island|Aperture|Open Floating Optics Pill|Click the Obsidian Prism icon at the top-right (Alt+Shift+P) and open the Wallpaper tab for the full gallery, Darkroom & Steam.|Obsidian Caustics|Daylight Blinds|Liquid Mica|Obsidian Facets|Monolith Meridian|Auto|Editorial|Focus|Immersive|No media selected|Dark Slot|Light Slot|Shared Slots|Path & Quick Tune',
    ja:
      'カスタム静止画 / 動画壁紙|既定オフ：自動演出の 4 モード、内蔵光学マスター、ローカル画像・動画に対応。|背景壁紙を有効化|オン|オフ|画像 / 動画を選択|適用|クリア|画像または MP4/WebM パスを入力…|画面の露出|やわらかさ|保護遮蔽|チャット背景マスク|表示方法|画面に合わせる|全体を表示|非アクティブ時省電力|非アクティブ時に動きを自動停止します。|壁紙は無効です。|Prism デーモン未接続のため利用不可。|静止画壁紙が有効です。|動画壁紙が有効です。|内蔵光学マスターが有効です。|制限により <= 8 MB 安全画像へ切替しました。|動画が制限されたため安全に切替しました。|Linux ではパスを貼付して「適用」を押してください。|選択をキャンセルしました。|ファイル選択を開いています…|検証して保存中…|壁紙をクリアしポートを解放しました。|JPG/PNG/WebP/GIF/AVIF/MP4/WebM のみ許可。|システム・認証フォルダは読取不可です。|シンボリックリンクは使用できません。|UNC・デバイスパスの使用は不可です。|ファイルが見つからないか読取不可です。|ファイル内容が拡張子と一致しません。|ファイルサイズが上限を超えています。|画像が 8 MB 上限を超えています。|操作に失敗しました。パスを確認してください。|融溶|ペーパー島|額縁窓|光学フローティングバーを開く|右上の Obsidian Prism 設定欄（Alt+Shift+P）の「壁紙」タブで画廊・暗室調整・Steam が使えます。|黒曜コースティクス|晴昼ブラインド|リキッドマイカ|黒曜ファセット|子午プリズム|自動|画報|集中|没入|未選択|ダーク|ライト|明暗共有|パスと微調整',
    ko:
      '사용자 지정 정적 / 동적 배경화면|기본 꺼짐: 자동 큐레이션 4종 디렉터 무드, 내장 광학 마스터, 로컬 이미지·동영상 지원.|배경화면 사용|켜짐|꺼짐|미디어 선택|적용|지우기|이미지 또는 MP4/WebM 경로 입력…|화면 드러냄|부드러움|보호 가림|대화 영역 마스크|화면 채우기|채우기|전체 맞춤|포커스 해제 시 절전|창이 비활성화되면 동적 렌더링을 일시정지합니다.|배경화면 꺼짐.|Prism 데몬이 오프라인입니다.|정적 이미지 배경화면 활성.|동적 동영상 배경화면 활성.|내장 광학 마스터 활성.|정책으로 <= 8 MB 안전 폴백으로 전환됨.|동영상이 제한되어 안전 모드로 전환됨.|Linux에서는 경로를 붙여넣고 적용을 누르세요.|선택이 취소되었습니다.|파일 선택기를 여는 중…|검증 및 저장 중…|배경화면을 지우고 포트를 해제했습니다.|JPG/PNG/WebP/GIF/AVIF/MP4/WebM만 허용.|시스템/자격 증명 폴더는 차단됩니다.|심볼릭 링크는 허용되지 않습니다.|UNC 및 장치 경로는 차단됩니다.|파일을 찾거나 읽을 수 없습니다.|파일 내용이 확장자와 일치하지 않습니다.|파일 크기가 허용 한도를 초과했습니다.|이미지가 8 MB 폴백 한도를 초과했습니다.|작업에 실패했습니다. 경로를 확인하세요.|용융|종이섬|뷰파인더|플로팅 광학 바 열기|오른쪽 상단 Obsidian Prism 설정 패널(Alt+Shift+P)의 배경화면 탭에서 갤러리·암실 조정·Steam을 이용하세요.|옵시디언 커스틱|햇살 블라인드|리퀴드 마이카|흑요석 결정|자오선 프리즘|자동|화보|집중|몰입|선택 없음|다크 슬롯|라이트 슬롯|명암 공용|경로 및 미세 조정',
    es:
      'Fondo estático / animado personalizado|Desactivado por defecto: 4 estilos de director, maestros ópticos integrados y medios locales.|Activar fondo|Activado|Desactivado|Elegir archivo|Aplicar|Limpiar|Ruta local de imagen o MP4/WebM...|Presencia|Suavidad|Velo|Velo del chat|Ajuste|Rellenar|Ajustar todo|Pausar al desenfocar|Pausa el movimiento al perder el foco.|Fondo desactivado.|Demonio Prism desconectado.|Fondo de imagen activo.|Fondo de vídeo activo.|Maestro óptico integrado activo.|Activado respaldo seguro <= 8 MB.|Vídeo restringido; respaldo activado.|En Linux, pega la ruta y pulsa Aplicar.|Selección cancelada.|Abriendo selector...|Validando y guardando...|Fondo borrado y puerto liberado.|Solo JPG/PNG/WebP/GIF/AVIF/MP4/WebM.|Carpetas de sistema o credenciales bloqueadas.|No se permiten enlaces simbólicos.|Rutas UNC o de dispositivo bloqueadas.|Archivo no encontrado o ilegible.|El contenido no coincide con la extensión.|El archivo supera el tamaño máximo.|La imagen supera el límite de 8 MB.|Error en la operación. Revisa la ruta.|Fusión|Isla|Visor|Abrir barra óptica flotante|Abre el icono de Obsidian Prism arriba a la derecha (Alt+Shift+P) y entra en la pestaña Fondo para la galería, Cuarto oscuro y Steam.|Cáusticas Obsidiana|Persianas de Día|Mica Líquida|Facetas Obsidiana|Meridiano Monolito|Auto|Editorial|Enfoque|Inmersivo|Sin archivo|Oscuro|Claro|Común|Ruta y ajuste rápido',
    fr:
      'Fond d’écran statique / animé|Désactivé par défaut : 4 styles visuels, maîtres optiques intégrés et médias locaux.|Activer le fond|Activé|Désactivé|Choisir un média|Appliquer|Effacer|Chemin local image ou MP4/WebM...|Présence|Douceur|Voile|Voile du chat|Cadrage|Remplir|Adapter entier|Pause hors focus|Met en veille automatiquement hors focus.|Fond désactivé.|Démon Prism hors ligne.|Fond image actif.|Fond vidéo actif.|Maître optique intégré actif.|Repli image sécurisé <= 8 Mo activé.|Flux vidéo restreint ; secours activé.|Sous Linux, collez le chemin et cliquez sur Appliquer.|Sélection annulée.|Ouverture du sélecteur...|Validation et enregistrement...|Fond effacé et port libéré.|JPG/PNG/WebP/GIF/AVIF/MP4/WebM uniquement.|Dossiers système/identifiants bloqués.|Liens symboliques interdits.|Chemins UNC/périphériques bloqués.|Fichier introuvable ou illisible.|Contenu incompatible avec l’extension.|Taille supérieure au maximum autorisé.|Image supérieure à la limite de 8 Mo.|Échec de l’opération. Vérifiez le chemin.|Fondu|Îlot|Cadre|Ouvrir la barre optique flottante|Cliquez sur l’icône Obsidian Prism en haut à droite (Alt+Shift+P) et ouvrez l’onglet Fond pour la galerie, la Chambre noire et Steam.|Caustiques Obsidienne|Stores de Jour|Mica Liquide|Facettes Obsidienne|Méridien Monolithe|Auto|Éditorial|Focus|Immersif|Aucun média|Sombre|Clair|Partagé|Chemin et réglage rapide',
    de:
      'Eigenes statisches / Live-Hintergrundbild|Standardmäßig aus: 4 Regie-Stimmungen, integrierte Optik-Master und lokale Medien.|Hintergrund aktivieren|Ein|Aus|Medium wählen|Anwenden|Leeren|Lokaler Bild- oder MP4/WebM-Pfad...|Sichtbarkeit|Weichheit|Leseschutz|Chat-Abdeckung|Einpassung|Füllen|Ganz zeigen|Bei Fokusverlust pausieren|Pausiert Live-Effekte bei Fokusverlust.|Hintergrund deaktiviert.|Prism-Daemon offline.|Statisches Hintergrundbild aktiv.|Live-Videohintergrund aktiv.|Optik-Master aktiv.|Sicherer <= 8 MB Bild-Fallback aktiv.|Videostream eingeschränkt; Fallback aktiv.|Unter Linux Pfad einfügen und Anwenden klicken.|Auswahl abgebrochen.|Öffne Dateiauswahl...|Prüfe und speichere...|Hintergrund geleert und Port freigegeben.|Nur JPG/PNG/WebP/GIF/AVIF/MP4/WebM.|System- oder Anmeldeordner blockiert.|Symlinks sind nicht erlaubt.|UNC- und Gerätepfade blockiert.|Datei nicht gefunden oder unlesbar.|Dateiinhalt passt nicht zur Erweiterung.|Dateigröße überschreitet das Limit.|Bild überschreitet 8 MB Limit.|Aktion fehlgeschlagen. Pfad prüfen.|Schmelze|Insel|Fenster|Schwebende Optik-Leiste öffnen|Klicke oben rechts auf das Obsidian-Prism-Symbol (Alt+Shift+P) und öffne den Tab Hintergrund für Galerie, Dunkelkammer & Steam.|Obsidian-Kaustik|Tageslicht-Jalousie|Flüssiger Glimmer|Obsidian-Facetten|Monolith-Meridian|Auto|Editorial|Fokus|Immersiv|Kein Medium|Dunkel|Hell|Geteilt|Pfad & Feinjustierung',
    tr:
      'Özel Statik / Canlı Duvar Kağıdı|Varsayılan kapalı: 4 yönetmen havası, yerleşik optik sahneler ve yerel medya.|Duvar Kağıdını Etkinleştir|Açık|Kapalı|Medya Seç|Uygula|Temizle|Yerel görsel veya MP4/WebM yolu…|Görünürlük|Yumuşaklık|Koruma Perdesi|Sohbet Perdesi|Yerleşim|Doldur ve Kırp|Tamamını Sığdır|Odak Kaybında Duraklat|Pencere odağı kaybettiğinde canlı hareketi duraklatır.|Duvar kağıdı kapalı.|Prism arka plan servisi çevrimdışı; kullanılamıyor.|Statik görsel duvar kağıdı etkin.|Canlı video duvar kağıdı etkin.|Yerleşik optik sahne etkin.|İlke gereği <= 8 MB güvenli görsel yedeğine geçildi.|Video kısıtlandı; güvenli moda geçildi.|Linux’ta yerel dosya yolunu yapıştırıp Uygula’ya tıklayın.|Dosya seçimi iptal edildi.|Dosya seçici açılıyor…|Doğrulanıyor ve kaydediliyor…|Duvar kağıdı temizlendi ve port serbest bırakıldı.|Yalnızca JPG/PNG/WebP/GIF/AVIF/MP4/WebM desteklenir.|Sistem ve kimlik bilgisi dizinleri engellenir.|Sembolik bağlantılara izin verilmez.|UNC ağ ve aygıt yolları engellenir.|Dosya bulunamadı veya okunamıyor.|Dosya başlığı uzantısıyla eşleşmiyor.|Dosya boyutu izin verilen sınırı aşıyor.|Görsel 8 MB yedek sınırını aşıyor.|İşlem başarısız. Yolu ve izinleri kontrol edin.|Eriyik|Ada|Kadraj|Yüzen Optik Çubuğunu Aç|Tam galeri, Karanlık Oda ve Steam için sağ üstteki Obsidian Prism panelinden (Alt+Shift+P) Duvar Kağıdı sekmesini açın.|Obsidyen Kostik|Gün Işığı Jaluzi|Sıvı Mika|Obsidyen Fasetler|Monolit Meridyeni|Oto|Editoryal|Odak|Sürükleyici|Medya seçilmedi|Koyu Yuva|Açık Yuva|Ortak Yuva|Yol ve Hızlı Ayar',
    vi:
      'Hình nền tĩnh / động tùy chỉnh|Tắt mặc định: 4 phong cách quang học tự tinh chỉnh, nền tích hợp và ảnh/video cục bộ.|Bật hình nền|Bật|Tắt|Chọn tệp|Áp dụng|Xóa|Đường dẫn ảnh hoặc MP4/WebM cục bộ...|Độ rõ|Độ mềm|Lớp bảo vệ|Lớp phủ chat|Khớp ảnh|Lấp đầy|Vừa khung|Tạm dừng khi ẩn|Tạm dừng chuyển động khi cửa sổ mất tiêu điểm.|Hình nền đang tắt.|Daemon Prism ngoại tuyến; tạm không khả dụng.|Đang bật hình nền ảnh tĩnh.|Đang bật hình nền video động.|Đang bật hình nền quang học tích hợp.|Đã chuyển sang ảnh dự phòng an toàn <= 8 MB.|Video bị hạn chế; đã chuyển chế độ an toàn.|Trên Linux, dán đường dẫn tệp rồi nhấp Áp dụng.|Đã hủy chọn tệp.|Đang mở hộp chọn tệp...|Đang xác thực và lưu...|Đã xóa hình nền và giải phóng cổng.|Chỉ hỗ trợ JPG/PNG/WebP/GIF/AVIF/MP4/WebM.|Chặn thư mục hệ thống và thông tin đăng nhập.|Không cho phép symlink.|Chặn đường dẫn mạng UNC và thiết bị.|Không tìm thấy hoặc không đọc được tệp.|Phần đầu tệp không khớp đuôi mở rộng.|Dung lượng tệp vượt giới hạn cho phép.|Ảnh vượt giới hạn dự phòng 8 MB.|Thao tác thất bại. Kiểm tra đường dẫn và quyền.|Hòa tan|Đảo nổi|Khung ngắm|Mở thanh quang học nổi|Nhấp biểu tượng Obsidian Prism ở góc phải trên (Alt+Shift+P) và mở tab Hình nền để dùng thư viện, Phòng tối & Steam.|Obsidian Caustics|Rèm nắng|Mica lỏng|Giác cắt Obsidian|Kinh tuyến Monolith|Tự động|Tạp chí|Tập trung|Đắm chìm|Chưa chọn tệp|Khe Tối|Khe Sáng|Dùng chung|Đường dẫn & Chỉnh nhanh',
    'pt-BR':
      'Papel de Parede Estático / Animado|Desativado por padrão: 4 estilos visuais, cenas ópticas integradas e mídia local.|Ativar Papel de Parede|Ativado|Desativado|Escolher Mídia|Aplicar|Limpar|Caminho local de imagem ou MP4/WebM…|Presença|Suavidade|Véu de Leitura|Véu do Chat|Enquadramento|Preencher|Ajustar Inteiro|Pausar sem Foco|Pausa efeitos ao vivo quando a janela perde o foco.|Papel de parede desativado.|Serviço Prism offline; indisponível.|Papel de parede de imagem ativo.|Papel de parede de vídeo ativo.|Cena óptica integrada ativa.|Fallback seguro de imagem <= 8 MB ativado.|Fluxo de vídeo restrito; modo seguro ativo.|No Linux, cole o caminho local e clique em Aplicar.|Seleção cancelada.|Abrindo seletor de arquivos…|Validando e salvando…|Papel de parede limpo e porta liberada.|Apenas JPG/PNG/WebP/GIF/AVIF/MP4/WebM.|Pastas do sistema e credenciais bloqueadas.|Links simbólicos não são permitidos.|Caminhos de rede UNC e dispositivos bloqueados.|Arquivo não encontrado ou ilegível.|Conteúdo não corresponde à extensão.|Tamanho excede o limite permitido.|Imagem excede o limite de 8 MB.|Falha na operação. Verifique o caminho e permissões.|Fusão|Ilha|Moldura|Abrir Barra Óptica Flutuante|Clique no ícone do Obsidian Prism no canto superior direito (Alt+Shift+P) e abra a aba Papel de Parede para galeria, Sala Escura e Steam.|Cáusticas Obsidiana|Persianas Diurnas|Mica Líquida|Facetas Obsidiana|Meridiano Monólito|Auto|Editorial|Foco|Imersivo|Nenhuma mídia|Escuro|Claro|Compartilhado|Caminho e Ajuste Rápido',
  };

  const WALLPAPER_I18N = Object.fromEntries(
    Object.entries(I18N_ROWS).map(([lang, row]) => {
      const vals = row.split('|');
      const map = {};
      for (let i = 0; i < I18N_KEYS.length; i++) map[I18N_KEYS[i]] = vals[i] || '';
      return [lang, map];
    })
  );

  function normalizeLang(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') return '';
    if (s === 'yue' || s.startsWith('yue-') || s === 'zh-yue' || s.includes('cantonese')) return 'zh-CN';
    if (/^zh-(tw|hk|mo|hant)/.test(s) || s === 'tw' || s === 'hant') return 'zh-TW';
    if (/^zh\b/.test(s)) return 'zh-CN';
    if (/^(ja|jp)\b/.test(s) || s === 'japanese') return 'ja';
    if (/^(ko|kr)\b/.test(s) || s === 'korean') return 'ko';
    if (/^es\b/.test(s) || s === 'spanish') return 'es';
    if (/^fr\b/.test(s) || s === 'french') return 'fr';
    if (/^de\b/.test(s) || s === 'german') return 'de';
    if (/^tr\b/.test(s) || s === 'turkish' || s === 'türkçe') return 'tr';
    if (/^vi\b/.test(s) || s === 'vietnamese' || s === 'tiếng việt' || s === 'tieng viet') return 'vi';
    if (/^pt\b/.test(s) || s === 'portuguese' || s === 'português' || s === 'portugues') return 'pt-BR';
    if (/^en\b/.test(s) || s === 'english') return 'en';
    return '';
  }

  function resolveLang(doc, ctx) {
    if (ctx && ctx.lang) { const l = normalizeLang(ctx.lang); if (l) return l; }
    if (ctx && typeof ctx.getLang === 'function') { const l = normalizeLang(ctx.getLang()); if (l) return l; }
    try {
      const de = doc && doc.documentElement;
      if (de && typeof de.getAttribute === 'function') {
        const l1 = normalizeLang(de.getAttribute('data-ag-cs-lang')); if (l1) return l1;
        const l2 = normalizeLang(de.getAttribute('data-ag-prism-lang')); if (l2) return l2;
      }
      const win = (ctx && ctx.window) || (doc && doc.defaultView) || null;
      const navObj = (win && 'navigator' in win && win.navigator) || (G && 'navigator' in G && G.navigator) || (typeof navigator !== 'undefined' ? navigator : null);
      const navLang = normalizeLang(navObj?.language || '');
      if (navLang) return navLang;
    } catch {}
    return 'en';
  }

  const exported = { I18N_KEYS, WALLPAPER_I18N, normalizeLang, resolveLang };
  G.__agPrismWallpaperSettingsI18n = exported;
  if (typeof window !== 'undefined') window.__agPrismWallpaperSettingsI18n = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
