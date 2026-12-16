// Obsidian Prism — L2 单条 Fresnel 光学 HUD 9 语种词典（含 4 档导演气质、开关、工坊入口与暗房微控）
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const HUD_I18N_KEYS = [
    'title', 'pillLabel', 'powerTip', 'on', 'off',
    'moodAuto', 'moodEditorial', 'moodFocus', 'moodImmersive',
    'peekTip', 'studioLabel', 'studioTip', 'studioHintToast',
    'curatorResetTip', 'curatorResetDone',
    'advToggle', 'foldTip', 'expandTip', 'closeTip',
    'stageMelt', 'stageIsland', 'stageAperture',
    'advDepth', 'advDepthTip',
    'advBrand', 'advBrandTip', 'advAmbilight', 'advAmbilightTip',
    'advCurtain', 'advCurtainTip', 'advFocusSink', 'advFocusSinkTip',
    'advHomePlaque', 'advHomePlaqueTip', 'swatchLabel',
  ];

  const HUD_I18N_ROWS = {
    'zh-CN': [
      '壁纸光学栏', '调光', '切换壁纸开关', '开', '关',
      '自动', '画报', '专注', '沉浸',
      '按住透视原图', '壁纸栏', '打开黑曜棱镜壁纸面板', '请点击右上角黑曜棱镜图标（或按 Alt+Shift+P）打开壁纸设置栏',
      '还原自动策展', '已还原自动策展最佳成片',
      '暗房微控', '折叠为迷你胶囊', '展开光学胶囊', '关闭悬浮栏',
      '融溶', '纸岛', '取景',
      '景深夹层', '在首页立体穿插前景与铭牌',
      '主色共振', '按钮与开关随原画自动配主题色', '视频环境光', '动态壁纸变色时柔和照亮边沿',
      '悬停掀幕', '鼠标停在右侧空白画廊区轻柔露画', '专注微沉', '打字与高速输出时柔和加深遮蔽',
      '首页铭牌', '在首页左下角展示壁纸名片与色卡', '原画主色',
    ],
    'zh-TW': [
      '桌布光學欄', '調光', '切換桌布開關', '開', '關',
      '自動', '畫報', '專注', '沉浸',
      '按住透視原圖', '桌布欄', '開啟黑曜稜鏡桌布面板', '請點擊右上角黑曜稜鏡圖示（或按 Alt+Shift+P）開啟桌布設定欄',
      '還原自動策展', '已還原自動策展最佳成片',
      '暗房微控', '摺疊為迷你膠囊', '展開光學膠囊', '關閉懸浮欄',
      '融溶', '紙島', '取景',
      '景深夾層', '在首頁立體穿插前景與銘牌',
      '主色共振', '按鈕與開關隨原畫自動配主題色', '影片環境光', '動態桌布變色時柔和照亮邊緣',
      '懸停掀幕', '游標停在右側空白畫廊區輕柔露畫', '專注微沉', '打字與高速輸出時柔和加深遮蔽',
      '首頁銘牌', '在首頁左下角展示桌布名片與色卡', '原畫主色',
    ],
    en: [
      'Wallpaper Optics', 'Optics', 'Toggle Wallpaper', 'On', 'Off',
      'Auto', 'Editorial', 'Focus', 'Immersive',
      'Hold to Peek', 'Dock', 'Open Prism Dock Wallpaper', 'Click the Obsidian Prism icon at the top-right (or press Alt+Shift+P) to open Wallpaper settings',
      'Reset to Auto Curated', 'Restored auto-curated look',
      'Darkroom', 'Collapse Pill', 'Expand Optics Pill', 'Close HUD',
      'Melt', 'Island', 'Aperture',
      'Depth Layer', 'Weave foreground subject over Home plaque',
      'Accent Sync', 'Match buttons & switches to artwork', 'Live Glow', 'Softly tint edges as video shifts',
      'Hover Curtain', 'Rest cursor in right gallery margin to unveil', 'Focus Dim', 'Deepen veil while typing or streaming',
      'Home Plaque', 'Show artwork card & swatches on Home', 'Artwork Accent',
    ],
    ja: [
      '壁紙光学バー', '調光', '壁紙オン/オフ切替', 'オン', 'オフ',
      '自動', '画報', '集中', '没入',
      '長押しで原画表示', '壁紙欄', 'Prism Dock の壁紙パネルを開く', '右上の Obsidian Prism アイコン（または Alt+Shift+P）から壁紙設定を開いてください',
      '自動演出に戻す', '自動演出の最適設定に戻しました',
      '暗室微調整', 'ミニカプセルに畳む', '光学バーを展開', 'バーを閉じる',
      '融溶', 'ペーパー島', '額縁窓',
      '前景デプス', 'ホーム銘牌に前景を立体的に重ねます',
      'アクセント連動', 'ボタンや枠線を原画色に調和', '動画環境光', '動画の色変化に合わせて枠辺を演出',
      '余白幕開け', '右側余白にカーソルを置くと原画を表示', '集中沈み', '入力や出力中に遮蔽をわずかに強める',
      'ホーム銘牌', 'ホーム左下に壁紙名札と色見本を表示', '原画アクセント',
    ],
    ko: [
      '배경 광학 바', '조광', '배경화면 켜기/끄기', '켬', '끔',
      '자동', '화보', '집중', '몰입',
      '길게 눌러 원본 보기', '배경 패널', 'Prism Dock 배경화면 패널 열기', '오른쪽 상단 Obsidian Prism 아이콘(또는 Alt+Shift+P)으로 배경화면 설정을 여세요',
      '자동 큐레이션 복원', '자동 큐레이션 최적 화면으로 복원했습니다',
      '암실 미세 조정', '미니 캡슐로 접기', '광학 캡슐 펼치기', '플로팅 바 닫기',
      '용융', '종이섬', '뷰파인더',
      '전경 심도', '홈 명패 위로 전경을 입체 배치합니다',
      '포인트 공명', '버튼과 스위치를 원화 색에 맞춤', '영상 환경광', '영상 색 변화에 맞춰 테두리를 비춤',
      '여백 커튼', '오른쪽 빈 여백에 마우스를 두면 원화 표시', '집중 가림', '입력 및 고속 출력 중 가림을 부드럽게 높임',
      '홈 명패', '홈 좌하단에 배경화면 명패와 색점 표시', '원화 포인트 색',
    ],
    es: [
      'Barra óptica', 'Óptica', 'Activar o pausar fondo', 'Sí', 'No',
      'Auto', 'Editorial', 'Enfoque', 'Inmersivo',
      'Mantener para ver', 'Panel', 'Abrir panel de fondo Prism Dock', 'Haz clic en el icono de Obsidian Prism arriba a la derecha (o pulsa Alt+Shift+P) para abrir los ajustes de fondo',
      'Restaurar curado auto', 'Aspecto automático restaurado',
      'Cuarto oscuro', 'Plegar cápsula', 'Expandir barra óptica', 'Cerrar barra',
      'Fusión', 'Isla', 'Visor',
      'Profundidad', 'Entrelaza el sujeto sobre la placa de Inicio',
      'Acento', 'Adapta botones al fondo', 'Luz de video', 'Ilumina bordes al ritmo del video',
      'Cortina', 'Posa el cursor a la derecha para ver la obra', 'Enfoque', 'Profundiza suavemente el velo al escribir',
      'Placa Inicio', 'Muestra ficha y paleta en Inicio', 'Color de acento',
    ],
    fr: [
      'Barre optique', 'Optique', 'Activer ou couper le fond', 'Oui', 'Non',
      'Auto', 'Éditorial', 'Focus', 'Immersif',
      'Maintenir pour voir', 'Panneau', 'Ouvrir le panneau Fond Prism Dock', 'Cliquez sur l’icône Obsidian Prism en haut à droite (ou Alt+Shift+P) pour ouvrir les réglages du fond',
      'Rétablir l’auto-curation', 'Rendu auto-curaté rétabli',
      'Chambre noire', 'Réduire en pilule', 'Déplier la barre', 'Fermer la barre',
      'Fondu', 'Îlot', 'Cadre',
      'Profondeur', 'Superpose le sujet devant le cartel d’Accueil',
      'Teinte globale', 'Harmonise boutons au fond', 'Halo vidéo', 'Teinte les bords au rythme de la vidéo',
      'Voile survol', 'Laissez le curseur à droite pour dévoiler', 'Voile focus', 'Renforce légèrement le voile en saisie',
      'Cartel Accueil', 'Affiche fiche et palette sur l’Accueil', 'Teinte de l’œuvre',
    ],
    de: [
      'Optik-Leiste', 'Optik', 'Hintergrund umschalten', 'Ein', 'Aus',
      'Auto', 'Editorial', 'Fokus', 'Immersiv',
      'Halten für Vorschau', 'Panel', 'Prism-Dock-Hintergrund öffnen', 'Klicke oben rechts auf das Obsidian-Prism-Symbol (oder Alt+Shift+P), um die Hintergrundeinstellungen zu öffnen',
      'Auf Auto zurücksetzen', 'Auto-Abstimmung wiederhergestellt',
      'Dunkelkammer', 'Als Kapsel falten', 'Optik-Leiste öffnen', 'Leiste schließen',
      'Fließend', 'Insel', 'Fenster',
      'Tiefe', 'Verwebt das Motiv mit der Start-Plakette',
      'Akzent', 'Passt Buttons ans Bild an', 'Video-Licht', 'Färbt Ränder live zum Video',
      'Vorhang', 'Zeiger rechts ruhen lassen für Vorschau', 'Fokus-Schleier', 'Vertieft beim Tippen sanft den Schleier',
      'Start-Plakette', 'Zeigt Bildkarte & Palette auf Start', 'Bildakzent',
    ],
    tr: [
      'Optik Çubuğu', 'Optik', 'Duvar kağıdını aç/kapat', 'Açık', 'Kapalı',
      'Oto', 'Editoryal', 'Odak', 'Sürükleyici',
      'Aslını görmek için basılı tutun', 'Panel', 'Prism Dock duvar kağıdı panelini aç', 'Duvar kağıdı ayarlarını açmak için sağ üstteki Obsidian Prism simgesine tıklayın (veya Alt+Shift+P)',
      'Oto kürasyona sıfırla', 'Oto kürasyon görünümü geri yüklendi',
      'Karanlık Oda', 'Kapsüle küçült', 'Optik çubuğunu aç', 'Çubuğu kapat',
      'Eriyik', 'Ada', 'Kadraj',
      'Derinlik', 'Ana sayfa plakası üzerinde derinlik katmanı',
      'Vurgu Uyumu', 'Düğmeleri esere uyarlar', 'Video Işığı', 'Video değiştikçe kenarları aydınlatır',
      'Perde Arala', 'Eseri görmek için imleci sağda bekletin', 'Odak Perdesi', 'Yazarken perdeyi hafifçe koyulaştırır',
      'Ana Plaka', 'Ana sayfada eser kartı ve palet gösterir', 'Eser rengi',
    ],
    vi: [
      'Quang học hình nền', 'Quang học', 'Bật / tắt hình nền', 'Bật', 'Tắt',
      'Tự động', 'Tạp chí', 'Tập trung', 'Đắm chìm',
      'Giữ để xem ảnh gốc', 'Bảng', 'Mở bảng Hình nền Prism Dock', 'Nhấp biểu tượng Obsidian Prism ở góc phải trên (hoặc Alt+Shift+P) để mở cài đặt Hình nền',
      'Đặt lại tự tinh chỉnh', 'Đã khôi phục giao diện tự tinh chỉnh',
      'Phòng tối', 'Thu gọn viên thuốc', 'Mở thanh quang học', 'Đóng HUD',
      'Hòa tan', 'Đảo nổi', 'Khung ngắm',
      'Lớp chiều sâu', 'Đan tiền cảnh lên thẻ trang chủ',
      'Đồng bộ màu nhấn', 'Phối nút bấm theo tông ảnh nền', 'Ánh sáng video', 'Nhuộm dịu viền theo màu video',
      'Rèm di chuột', 'Đặt chuột lề phải để hé lộ hình nền', 'Lớp phủ tập trung', 'Làm dịu nền khi đang gõ hoặc truyền',
      'Thẻ trang chủ', 'Hiện thẻ tác phẩm & bảng màu ở trang chủ', 'Màu tác phẩm',
    ],
    'pt-BR': [
      'Barra Óptica', 'Óptica', 'Alternar papel de parede', 'Ativado', 'Desativado',
      'Auto', 'Editorial', 'Foco', 'Imersivo',
      'Segure para ver o original', 'Painel', 'Abrir painel de papel de parede do Prism Dock', 'Clique no ícone do Obsidian Prism no canto superior direito (ou Alt+Shift+P) para ajustes de papel de parede',
      'Restaurar curadoria automática', 'Visual de curadoria automática restaurado',
      'Sala Escura', 'Recolher para cápsula', 'Expandir barra óptica', 'Ocultar barra',
      'Fusão', 'Ilha', 'Moldura',
      'Profundidade', 'Camada de profundidade sobre o cartão inicial',
      'Tom da Arte', 'Adapta os botões à arte', 'Luz de Vídeo', 'Ilumina as bordas conforme o vídeo muda',
      'Espiar Arte', 'Passe o mouse à direita para revelar a arte', 'Véu de Foco', 'Escurece suavemente o véu ao digitar',
      'Cartão Inicial', 'Mostra cartão da arte e paleta na tela inicial', 'Cor da arte',
    ],
  };

  const HUD_I18N = Object.fromEntries(
    Object.entries(HUD_I18N_ROWS).map(([lang, vals]) => {
      const map = {};
      for (let i = 0; i < HUD_I18N_KEYS.length; i++) map[HUD_I18N_KEYS[i]] = vals[i] || '';
      return [lang, map];
    })
  );

  function normalizeLang(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') return '';
    if (s === 'yue' || s.startsWith('yue-') || s === 'zh-yue' || s.includes('cantonese')) return 'zh-CN';
    if (/^zh-(tw|hk|mo|hant)/.test(s) || s === 'tw' || s === 'hant') return 'zh-TW';
    if (/^zh\b/.test(s)) return 'zh-CN';
    if (/^(ja|jp)\b/.test(s)) return 'ja';
    if (/^(ko|kr)\b/.test(s)) return 'ko';
    if (/^es\b/.test(s)) return 'es';
    if (/^fr\b/.test(s)) return 'fr';
    if (/^de\b/.test(s)) return 'de';
    if (/^tr\b/.test(s) || s === 'turkish' || s === 'türkçe') return 'tr';
    if (/^vi\b/.test(s) || s === 'vietnamese' || s === 'tiếng việt' || s === 'tieng viet') return 'vi';
    if (/^pt\b/.test(s) || s === 'portuguese' || s === 'português' || s === 'portugues') return 'pt-BR';
    if (/^en\b/.test(s)) return 'en';
    return '';
  }

  function resolveLang(doc, win) {
    try {
      const de = doc && doc.documentElement;
      const a1 = normalizeLang(de?.getAttribute?.('data-ag-cs-lang'));
      if (a1) return a1;
      const a2 = normalizeLang(de?.getAttribute?.('data-ag-prism-lang'));
      if (a2) return a2;
      const nav = (win && win.navigator) || (G && 'navigator' in G && G.navigator) || (typeof navigator !== 'undefined' ? navigator : null);
      const nl = normalizeLang(nav?.language || '');
      if (nl) return nl;
    } catch {}
    return 'en';
  }

  const exported = { HUD_I18N_KEYS, HUD_I18N, normalizeLang, resolveLang };
  G.__agPrismWallpaperHudI18n = exported;
  if (typeof window !== 'undefined') window.__agPrismWallpaperHudI18n = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
