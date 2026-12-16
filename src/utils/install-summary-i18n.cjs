// tools/install-plugin.cjs 自检摘要 9 语格式化器（L0 纯 CJS，支持单语切换与向后兼容双语输出）
'use strict';

const {
  resolveServiceLocale,
  detectSystemServiceLocale,
  formatTemplate,
} = require('./service-locale.cjs');

const INSTALL_SUMMARY_I18N = Object.freeze({
  'zh-CN': {
    header: '================ Obsidian Prism 安装自检摘要 ================',
    prefix: '[中文] ',
    pluginDir: '插件目录: {dir}',
    statusLine: '后台守护: {daemon} | 已连接窗口: {attached} | 思考翻译模块: {thought} | 壁纸通道(Ch7): {wallpaper} | 独立Watcher: {watcher}',
    daemonRunning: '运行中 (PID {pid})',
    daemonStopped: '未启动',
    ready: '已就绪',
    missing: '缺失',
    watcherInstalled: '已安装',
    watcherNotInstalled: '未安装(原生Sidecar/源码模式)',
    shortcuts: '快捷方式 --remote-debugging-port=0: 本次新补齐 {patched} 个，已就绪 {already} 个{shadowPart}{skippedPart}。',
    shadowPart: '（含 {count} 个 XDG 影子覆写，零 root 权限，卸载自动撤回）',
    skippedPart: '，权限不足跳过 {count} 个（系统目录需管理员权限或安全拦截）',
    registryWarn: '提示: 未能自动写入 ~/.gemini/config/config.json（目标可能为符号链接或只读），请确认 plugins["obsidian-prism"].enabled 为 true。',
    shortcutsErr: '快捷方式维护提示（非致命）: {error}',
    launcherLinux: 'Linux 无损桌面启动器已就绪: {path}（可从应用菜单一键带参启动，零修改 Antigravity 本体与 app.asar）。',
    launcherMac: 'macOS 无损启动器已就绪: {path}（可拖进 Dock 一键带参启动，零修改 Antigravity.app 本体）。',
    launcherErr: '{os} 无损启动器提示（非致命）: {error}',
    thoughtOff: '提示: 思考过程翻译默认处于关闭态 (off, 0 B 注入)，请打开 Antigravity「设置 -> 外观 -> Obsidian Prism」手动开启「机器翻译」或「AI 流式转译」。',
    thoughtOn: '思考过程翻译当前模式: {mode}（如翻译异常，可在设置卡片点击「一键诊断」排查）。',
    bareWarn: '重要提醒: 检测到当前 Antigravity 为无调试端口裸启实例（常见于客户端在线更新后），请关闭并通过已修补的桌面/应用菜单快捷方式重新打开 Antigravity 一次即可自动激活！',
    healthy: '当前未检测到裸启冲突；随时可运行 `node tools/install-plugin.cjs --status` 复核插件状态。',
  },
  'zh-TW': {
    header: '================ Obsidian Prism 安裝自檢摘要 ================',
    prefix: '[繁中] ',
    pluginDir: '外掛目錄: {dir}',
    statusLine: '背景守護: {daemon} | 已連線視窗: {attached} | 思考翻譯模組: {thought} | 桌布通道(Ch7): {wallpaper} | 獨立Watcher: {watcher}',
    daemonRunning: '執行中 (PID {pid})',
    daemonStopped: '未啟動',
    ready: '已就緒',
    missing: '缺失',
    watcherInstalled: '已安裝',
    watcherNotInstalled: '未安裝(原生Sidecar/原始碼模式)',
    shortcuts: '捷徑 --remote-debugging-port=0: 本次新補齊 {patched} 個，已就緒 {already} 個{shadowPart}{skippedPart}。',
    shadowPart: '（含 {count} 個 XDG 影子覆寫，零 root 權限，解除安裝自動復原）',
    skippedPart: '，權限不足略過 {count} 個（系統目錄需管理員權限）',
    registryWarn: '提示: 未能自動寫入 ~/.gemini/config/config.json（目標可能為符號連結或唯讀），請確認 plugins["obsidian-prism"].enabled 為 true。',
    shortcutsErr: '捷徑維護提示（非致命）: {error}',
    launcherLinux: 'Linux 無損桌面啟動器已就緒: {path}（可從應用程式選單一鍵帶參啟動，零修改 Antigravity 本體與 app.asar）。',
    launcherMac: 'macOS 無損啟動器已就緒: {path}（可拖進 Dock 一鍵帶參啟動，零修改 Antigravity.app 本體）。',
    launcherErr: '{os} 無損啟動器提示（非致命）: {error}',
    thoughtOff: '提示: 思考過程翻譯預設為關閉狀態 (off, 0 B 注入)，請開啟 Antigravity「設定 -> 外觀 -> Obsidian Prism」手動啟用「機器翻譯」或「AI 串流轉譯」。',
    thoughtOn: '思考過程翻譯目前模式: {mode}（若翻譯異常，可在設定卡片點擊「一鍵診斷」排查）。',
    bareWarn: '重要提醒: 偵測到目前 Antigravity 為無除錯埠裸啟實例，請關閉並透過已修補的捷徑或啟動器重新開啟 Antigravity 一次即可自動啟用！',
    healthy: '目前未偵測到裸啟衝突；隨時可執行 `node tools/install-plugin.cjs --status` 複核外掛狀態。',
  },
  en: {
    header: '================ Obsidian Prism Self-Check Summary ================',
    prefix: '[EN] ',
    pluginDir: 'Plugin Dir: {dir}',
    statusLine: 'Daemon: {daemon} | Attached Windows: {attached} | ThoughtTranslator: {thought} | Wallpaper(Ch7): {wallpaper} | Watcher: {watcher}',
    daemonRunning: 'alive (PID {pid})',
    daemonStopped: 'stopped',
    ready: 'ready',
    missing: 'missing',
    watcherInstalled: 'installed',
    watcherNotInstalled: 'not-installed',
    shortcuts: 'Shortcuts --remote-debugging-port=0: patched {patched}, already ready {already}{shadowPart}{skippedPart}.',
    shadowPart: ' (including {count} user-level XDG shadow override(s), rootless, reverted on uninstall)',
    skippedPart: ', skipped {count} due to permissions (system directory or security policy)',
    registryWarn: 'Note: Could not update ~/.gemini/config/config.json automatically (symlink or read-only). Ensure plugins["obsidian-prism"].enabled is true.',
    shortcutsErr: 'Shortcut maintenance note (non-fatal): {error}',
    launcherLinux: 'Linux lossless launcher ready: {path} (1-click XDG launch without modifying Antigravity or app.asar).',
    launcherMac: 'macOS lossless launcher ready: {path} (pin to Dock for 1-click launch without modifying Antigravity.app).',
    launcherErr: '{os} launcher note (non-fatal): {error}',
    thoughtOff: 'Note: Thought Translator is OFF by default (0 B injected). Enable Machine or AI streaming mode in Settings -> Appearance -> Obsidian Prism.',
    thoughtOn: 'Thought Translator mode: {mode} (use the 1-click Diagnose bar in Settings if translation fails).',
    bareWarn: 'Action Required: Antigravity is currently running bare without --remote-debugging-port=0 (common after an in-app update). Close and relaunch Antigravity once via a patched shortcut or launcher to activate.',
    healthy: 'Status healthy. Run `node tools/install-plugin.cjs --status` anytime to verify.',
  },
  ja: {
    header: '================ Obsidian Prism インストール自己診断サマリー ================',
    prefix: '[JA] ',
    pluginDir: 'プラグインディレクトリ: {dir}',
    statusLine: 'デーモン: {daemon} | 接続ウィンドウ: {attached} | 思考翻訳: {thought} | 壁紙(Ch7): {wallpaper} | Watcher: {watcher}',
    daemonRunning: '稼働中 (PID {pid})',
    daemonStopped: '停止',
    ready: '準備完了',
    missing: '欠落',
    watcherInstalled: 'インストール済み',
    watcherNotInstalled: '未インストール',
    shortcuts: 'ショートカット --remote-debugging-port=0: 新規適用 {patched} 件、設定済み {already} 件{shadowPart}{skippedPart}。',
    shadowPart: '（XDG シャドウ上書き {count} 件を含む・root 不要・アンインストール時自動復元）',
    skippedPart: '、権限不足で {count} 件スキップ',
    registryWarn: '注意: ~/.gemini/config/config.json を自動更新できませんでした。plugins["obsidian-prism"].enabled が true か確認してください。',
    shortcutsErr: 'ショートカット保守メモ（非致命的）: {error}',
    launcherLinux: 'Linux 無損失デスクトップランチャー準備完了: {path}（app.asar 無改変）。',
    launcherMac: 'macOS 無損失ランチャー準備完了: {path}（Dock に固定してワンクリック起動可）。',
    launcherErr: '{os} ランチャーメモ（非致命的）: {error}',
    thoughtOff: '補足: 思考プロセス翻訳は既定でオフ (0 B) です。設定 -> 外観 -> Obsidian Prism から有効化できます。',
    thoughtOn: '思考プロセス翻訳モード: {mode}（問題時は設定のワンクリック診断をご利用ください）。',
    bareWarn: '要対応: Antigravity が --remote-debugging-port=0 なしで起動中です。一度終了し、修正済みショートカットまたはランチャーから再起動してください。',
    healthy: '正常です。`node tools/install-plugin.cjs --status` でいつでも状態を確認できます。',
  },
  ko: {
    header: '================ Obsidian Prism 설치 자가 점검 요약 ================',
    prefix: '[KO] ',
    pluginDir: '플러그인 디렉터리: {dir}',
    statusLine: '데몬: {daemon} | 연결된 창: {attached} | 사고 번역: {thought} | 배경화면(Ch7): {wallpaper} | Watcher: {watcher}',
    daemonRunning: '실행 중 (PID {pid})',
    daemonStopped: '중지됨',
    ready: '준비됨',
    missing: '누락됨',
    watcherInstalled: '설치됨',
    watcherNotInstalled: '미설치',
    shortcuts: '바로 가기 --remote-debugging-port=0: 새로 패치 {patched}개, 이미 준비됨 {already}개{shadowPart}{skippedPart}.',
    shadowPart: ' (XDG 사용자 섀도 오버라이드 {count}개 포함, 제거 시 자동 복원)',
    skippedPart: ', 권한 부족으로 {count}개 건너뜀',
    registryWarn: '참고: ~/.gemini/config/config.json을 자동으로 업데이트할 수 없습니다. plugins["obsidian-prism"].enabled가 true인지 확인하세요.',
    shortcutsErr: '바로 가기 유지 관리 참고(비치명적): {error}',
    launcherLinux: 'Linux 무손실 데스크톱 런처 준비 완료: {path} (app.asar 수정 없음).',
    launcherMac: 'macOS 무손실 런처 준비 완료: {path} (Dock에 고정해 원클릭 실행 가능).',
    launcherErr: '{os} 런처 참고(비치명적): {error}',
    thoughtOff: '참고: 사고 과정 번역은 기본값으로 꺼져 있습니다 (0 B). 설정 -> 모양 -> Obsidian Prism에서 활성화하세요.',
    thoughtOn: '사고 과정 번역 모드: {mode} (문제 발생 시 설정에서 원클릭 진단을 사용하세요).',
    bareWarn: '조치 필요: Antigravity가 --remote-debugging-port=0 없이 실행 중입니다. 종료 후 패치된 바로 가기나 런처로 한 번 다시 실행하세요.',
    healthy: '상태가 정상입니다. 언제든 `node tools/install-plugin.cjs --status`로 확인할 수 있습니다.',
  },
  es: {
    header: '================ Resumen de autocomprobación de Obsidian Prism ================',
    prefix: '[ES] ',
    pluginDir: 'Directorio del complemento: {dir}',
    statusLine: 'Demonio: {daemon} | Ventanas conectadas: {attached} | Traductor: {thought} | Fondo(Ch7): {wallpaper} | Watcher: {watcher}',
    daemonRunning: 'activo (PID {pid})',
    daemonStopped: 'detenido',
    ready: 'listo',
    missing: 'ausente',
    watcherInstalled: 'instalado',
    watcherNotInstalled: 'no instalado',
    shortcuts: 'Accesos directos --remote-debugging-port=0: parcheados {patched}, ya listos {already}{shadowPart}{skippedPart}.',
    shadowPart: ' (incluye {count} anulación(es) XDG de usuario, sin root, revertida al desinstalar)',
    skippedPart: ', {count} omitido(s) por permisos',
    registryWarn: 'Nota: No se pudo actualizar ~/.gemini/config/config.json automáticamente. Verifica que plugins["obsidian-prism"].enabled sea true.',
    shortcutsErr: 'Aviso de accesos directos (no crítico): {error}',
    launcherLinux: 'Lanzador sin pérdida para Linux listo: {path} (sin modificar Antigravity ni app.asar).',
    launcherMac: 'Lanzador sin pérdida para macOS listo: {path} (fíjalo en el Dock para iniciar en 1 clic).',
    launcherErr: 'Aviso del lanzador de {os} (no crítico): {error}',
    thoughtOff: 'Nota: El traductor de pensamientos está desactivado por defecto (0 B). Actívalo en Ajustes -> Apariencia -> Obsidian Prism.',
    thoughtOn: 'Modo del traductor de pensamientos: {mode} (usa Diagnóstico en 1 clic en Ajustes si falla).',
    bareWarn: 'Acción requerida: Antigravity se ejecuta sin --remote-debugging-port=0. Ciérralo y ábrelo una vez desde un acceso directo o lanzador parcheado.',
    healthy: 'Estado correcto. Ejecuta `node tools/install-plugin.cjs --status` cuando quieras verificar.',
  },
  fr: {
    header: '================ Résumé d’autodiagnostic Obsidian Prism ================',
    prefix: '[FR] ',
    pluginDir: 'Dossier du plugin : {dir}',
    statusLine: 'Démon : {daemon} | Fenêtres attachées : {attached} | Traducteur : {thought} | Fond(Ch7) : {wallpaper} | Watcher : {watcher}',
    daemonRunning: 'actif (PID {pid})',
    daemonStopped: 'arrêté',
    ready: 'prêt',
    missing: 'manquant',
    watcherInstalled: 'installé',
    watcherNotInstalled: 'non installé',
    shortcuts: 'Raccourcis --remote-debugging-port=0 : {patched} corrigé(s), {already} déjà prêt(s){shadowPart}{skippedPart}.',
    shadowPart: ' (dont {count} surcharge(s) XDG utilisateur, sans root, annulée(s) à la désinstallation)',
    skippedPart: ', {count} ignoré(s) faute de permissions',
    registryWarn: 'Note : Impossible de mettre à jour ~/.gemini/config/config.json automatiquement. Vérifiez que plugins["obsidian-prism"].enabled vaut true.',
    shortcutsErr: 'Note raccourcis (non bloquant) : {error}',
    launcherLinux: 'Lanceur Linux sans perte prêt : {path} (sans modifier Antigravity ni app.asar).',
    launcherMac: 'Lanceur macOS sans perte prêt : {path} (épinglez-le dans le Dock pour un lancement en 1 clic).',
    launcherErr: 'Note lanceur {os} (non bloquant) : {error}',
    thoughtOff: 'Note : La traduction des réflexions est désactivée par défaut (0 B). Activez-la dans Paramètres -> Apparence -> Obsidian Prism.',
    thoughtOn: 'Mode de traduction des réflexions : {mode} (utilisez le diagnostic en 1 clic dans les Paramètres si besoin).',
    bareWarn: 'Action requise : Antigravity tourne sans --remote-debugging-port=0. Fermez-le puis relancez-le une fois via un raccourci ou lanceur corrigé.',
    healthy: 'Statut sain. Exécutez `node tools/install-plugin.cjs --status` à tout moment pour vérifier.',
  },
  de: {
    header: '================ Obsidian Prism Selbsttest-Zusammenfassung ================',
    prefix: '[DE] ',
    pluginDir: 'Plugin-Verzeichnis: {dir}',
    statusLine: 'Daemon: {daemon} | Verbundene Fenster: {attached} | Übersetzer: {thought} | Hintergrund(Ch7): {wallpaper} | Watcher: {watcher}',
    daemonRunning: 'aktiv (PID {pid})',
    daemonStopped: 'gestoppt',
    ready: 'bereit',
    missing: 'fehlt',
    watcherInstalled: 'installiert',
    watcherNotInstalled: 'nicht installiert',
    shortcuts: 'Verknüpfungen --remote-debugging-port=0: {patched} ergänzt, {already} bereits bereit{shadowPart}{skippedPart}.',
    shadowPart: ' (inkl. {count} XDG-Benutzer-Override(s), ohne Root, bei Deinstallation rückgängig)',
    skippedPart: ', {count} wegen fehlender Rechte übersprungen',
    registryWarn: 'Hinweis: ~/.gemini/config/config.json konnte nicht automatisch aktualisiert werden. Prüfe, ob plugins["obsidian-prism"].enabled auf true steht.',
    shortcutsErr: 'Verknüpfungshinweis (nicht kritisch): {error}',
    launcherLinux: 'Verlustfreier Linux-Starter bereit: {path} (ohne Änderung an Antigravity oder app.asar).',
    launcherMac: 'Verlustfreier macOS-Starter bereit: {path} (für 1-Klick-Start ins Dock ziehen).',
    launcherErr: '{os}-Starter-Hinweis (nicht kritisch): {error}',
    thoughtOff: 'Hinweis: Die Gedankenübersetzung ist standardmäßig aus (0 B). Aktiviere sie unter Einstellungen -> Erscheinungsbild -> Obsidian Prism.',
    thoughtOn: 'Gedankenübersetzungsmodus: {mode} (bei Problemen 1-Klick-Diagnose in den Einstellungen nutzen).',
    bareWarn: 'Aktion erforderlich: Antigravity läuft ohne --remote-debugging-port=0. Schließe es und starte es einmal über eine aktualisierte Verknüpfung neu.',
    healthy: 'Status in Ordnung. Mit `node tools/install-plugin.cjs --status` jederzeit erneut prüfbar.',
  },
  tr: {
    header: '================ Obsidian Prism Kurulum Özeti ================',
    prefix: '[TR] ',
    pluginDir: 'Eklenti Dizini: {dir}',
    statusLine: 'Arka Plan Hizmeti: {daemon} | Bağlı Pencere: {attached} | Çevirmen: {thought} | Duvar Kağıdı(Ch7): {wallpaper} | Watcher: {watcher}',
    daemonRunning: 'çalışıyor (PID {pid})',
    daemonStopped: 'durdu',
    ready: 'hazır',
    missing: 'eksik',
    watcherInstalled: 'kurulu',
    watcherNotInstalled: 'kurulu değil',
    shortcuts: 'Kısayollar --remote-debugging-port=0: {patched} güncellendi, {already} zaten hazır{shadowPart}{skippedPart}.',
    shadowPart: ' ({count} kullanıcı düzeyi XDG gölge geçersiz kırma dahil, root gerekmez, kaldırmada geri alınır)',
    skippedPart: ', izin nedeniyle {count} atlandı',
    registryWarn: 'Not: ~/.gemini/config/config.json otomatik güncellenemedi. plugins["obsidian-prism"].enabled değerinin true olduğundan emin olun.',
    shortcutsErr: 'Kısayol bakım notu (kritik değil): {error}',
    launcherLinux: 'Linux kayıpsız masaüstü başlatıcı hazır: {path} (Antigravity ve app.asar değiştirilmez).',
    launcherMac: 'macOS kayıpsız başlatıcı hazır: {path} (tek tıkla başlatma için Dock’a sabitleyin).',
    launcherErr: '{os} başlatıcı notu (kritik değil): {error}',
    thoughtOff: 'Not: Düşünce Çevirmeni varsayılan olarak kapalıdır (0 B). Ayarlar -> Görünüm -> Obsidian Prism bölümünden etkinleştirin.',
    thoughtOn: 'Düşünce Çevirmeni modu: {mode} (sorun olursa Ayarlar’daki tek tıkla tanılama aracını kullanın).',
    bareWarn: 'Eylem Gerekli: Antigravity şu anda --remote-debugging-port=0 olmadan çalışıyor. Uygulamayı kapatıp yamalı kısayol veya başlatıcıdan bir kez yeniden açın.',
    healthy: 'Durum sağlıklı. İstediğiniz zaman `node tools/install-plugin.cjs --status` ile doğrulayabilirsiniz.',
  },
  vi: {
    header: '================ Tóm tắt tự kiểm tra Obsidian Prism ================',
    prefix: '[VI] ',
    pluginDir: 'Thư mục plugin: {dir}',
    statusLine: 'Daemon: {daemon} | Cửa sổ đã gắn: {attached} | Dịch tư duy: {thought} | Hình nền(Ch7): {wallpaper} | Watcher: {watcher}',
    daemonRunning: 'đang chạy (PID {pid})',
    daemonStopped: 'đã dừng',
    ready: 'sẵn sàng',
    missing: 'thiếu',
    watcherInstalled: 'đã cài',
    watcherNotInstalled: 'chưa cài',
    shortcuts: 'Lối tắt --remote-debugging-port=0: mới vá {patched}, đã sẵn sàng {already}{shadowPart}{skippedPart}.',
    shadowPart: ' (gồm {count} ghi đè XDG mức người dùng, không cần root, tự hoàn tác khi gỡ)',
    skippedPart: ', bỏ qua {count} do thiếu quyền (thư mục hệ thống hoặc chính sách bảo mật)',
    registryWarn: 'Lưu ý: Không thể tự cập nhật ~/.gemini/config/config.json (symlink hoặc chỉ đọc). Hãy đảm bảo plugins["obsidian-prism"].enabled là true.',
    shortcutsErr: 'Lưu ý bảo trì lối tắt (không nghiêm trọng): {error}',
    launcherLinux: 'Trình khởi chạy Linux không chỉnh sửa tệp gốc đã sẵn sàng: {path} (khởi chạy XDG 1 nhấp không sửa Antigravity hay app.asar).',
    launcherMac: 'Trình khởi chạy macOS không chỉnh sửa tệp gốc đã sẵn sàng: {path} (ghim vào Dock để mở 1 nhấp không sửa Antigravity.app).',
    launcherErr: 'Lưu ý trình khởi chạy {os} (không nghiêm trọng): {error}',
    thoughtOff: 'Lưu ý: Dịch quá trình tư duy mặc định đang TẮT (0 B). Bật chế độ Dịch máy hoặc AI streaming tại Cài đặt -> Giao diện -> Obsidian Prism.',
    thoughtOn: 'Chế độ Dịch quá trình tư duy: {mode} (dùng thanh Chẩn đoán 1 nhấp trong Cài đặt nếu dịch lỗi).',
    bareWarn: 'Cần thao tác: Antigravity hiện đang chạy không có --remote-debugging-port=0 (thường gặp sau khi cập nhật ứng dụng). Hãy đóng và mở lại Antigravity một lần qua lối tắt hoặc trình khởi chạy đã vá để kích hoạt.',
    healthy: 'Trạng thái bình thường. Chạy `node tools/install-plugin.cjs --status` bất cứ lúc nào để kiểm tra lại.',
  },
  'pt-BR': {
    header: '================ Resumo da Instalação do Obsidian Prism ================',
    prefix: '[PT-BR] ',
    pluginDir: 'Diretório do Plugin: {dir}',
    statusLine: 'Serviço em Segundo Plano: {daemon} | Janela Conectada: {attached} | Tradutor: {thought} | Papel de Parede(Ch7): {wallpaper} | Watcher: {watcher}',
    daemonRunning: 'em execução (PID {pid})',
    daemonStopped: 'parado',
    ready: 'pronto',
    missing: 'ausente',
    watcherInstalled: 'instalado',
    watcherNotInstalled: 'não instalado',
    shortcuts: 'Atalhos --remote-debugging-port=0: {patched} atualizados, {already} já prontos{shadowPart}{skippedPart}.',
    shadowPart: ' (inclui {count} substituições XDG em nível de usuário, sem root, removidas na desinstalação)',
    skippedPart: ', {count} ignorados por permissão',
    registryWarn: 'Nota: não foi possível atualizar ~/.gemini/config/config.json automaticamente. Verifique se plugins["obsidian-prism"].enabled está true.',
    shortcutsErr: 'Nota de manutenção de atalhos (não crítico): {error}',
    launcherLinux: 'Atalho Linux sem perdas pronto: {path} (não modifica Antigravity nem app.asar).',
    launcherMac: 'Atalho macOS sem perdas pronto: {path} (fixe no Dock para iniciar com 1 clique).',
    launcherErr: 'Nota do atalho {os} (não crítico): {error}',
    thoughtOff: 'Nota: o Tradutor de Pensamentos vem desativado por padrão (0 B). Ative em Configurações -> Aparência -> Obsidian Prism.',
    thoughtOn: 'Modo do Tradutor de Pensamentos: {mode} (em caso de problema, use o diagnóstico em 1 clique nas Configurações).',
    bareWarn: 'Ação necessária: o Antigravity está rodando sem --remote-debugging-port=0. Feche-o e abra novamente pelo atalho atualizado.',
    healthy: 'Status saudável. Você pode verificar novamente a qualquer momento com `node tools/install-plugin.cjs --status`.',
  },
});

function buildLocaleSummaryLines(lang, ctx, includePrefix) {
  const d = INSTALL_SUMMARY_I18N[lang] || INSTALL_SUMMARY_I18N.en;
  const p = includePrefix ? d.prefix : '';
  const daemonText = ctx.daemonAlive ? formatTemplate(d.daemonRunning, { pid: ctx.daemonPid }) : d.daemonStopped;
  const shadowPart = ctx.shadowCount > 0 ? formatTemplate(d.shadowPart, { count: ctx.shadowCount }) : '';
  const skippedPart = ctx.skippedCount > 0 ? formatTemplate(d.skippedPart, { count: ctx.skippedCount }) : '';
  const lines = [
    p + formatTemplate(d.pluginDir, { dir: ctx.targetDir }),
    p + formatTemplate(d.statusLine, {
      daemon: daemonText,
      attached: ctx.attachedCount,
      thought: ctx.hasThoughtTranslator ? d.ready : d.missing,
      wallpaper: ctx.hasWallpaperChannel ? d.ready : d.missing,
      watcher: ctx.watcherInstalled ? d.watcherInstalled : d.watcherNotInstalled,
    }),
    p + formatTemplate(d.shortcuts, {
      patched: ctx.patchedCount,
      already: ctx.alreadySetCount,
      shadowPart,
      skippedPart,
    }),
  ];
  if (ctx.registrySynced === false) {
    lines.push(p + d.registryWarn);
  }
  if (ctx.shortcutsError) {
    lines.push(p + formatTemplate(d.shortcutsErr, { error: ctx.shortcutsError }));
  }
  if (ctx.launcherCreated && ctx.launcherPath) {
    lines.push(p + formatTemplate(ctx.isLinuxLauncher ? d.launcherLinux : d.launcherMac, { path: ctx.launcherPath }));
  }
  if (ctx.launcherError) {
    lines.push(p + formatTemplate(d.launcherErr, { os: ctx.isLinuxLauncher ? 'Linux' : 'macOS', error: ctx.launcherError }));
  }
  lines.push(
    p + (ctx.thoughtMode === 'off' ? d.thoughtOff : formatTemplate(d.thoughtOn, { mode: ctx.thoughtMode }))
  );
  lines.push(p + (ctx.needsRelaunch ? d.bareWarn : d.healthy));
  return lines;
}

function formatInstallSelfCheckSummaryLocalized(res, opts = {}) {
  const sc = (res && res.selfCheck) || {};
  const ctx = {
    targetDir: res?.targetDir || opts?.defaultTargetDir || '',
    daemonAlive: Boolean(res?.daemon?.pidVerified || res?.daemon?.started),
    daemonPid: res?.daemon?.pid || '?',
    patchedCount: Array.isArray(res?.shortcuts?.patched) ? res.shortcuts.patched.length : 0,
    alreadySetCount: Array.isArray(res?.shortcuts?.alreadySet) ? res.shortcuts.alreadySet.length : 0,
    skippedCount: Array.isArray(res?.shortcuts?.skipped) ? res.shortcuts.skipped.length : 0,
    shadowCount: Array.isArray(res?.shortcuts?.shadowCreated) ? res.shortcuts.shadowCreated.length : 0,
    attachedCount: Array.isArray(res?.live?.attachedPages) ? res.live.attachedPages.length : 0,
    hasThoughtTranslator: Boolean(sc.hasThoughtTranslator),
    hasWallpaperChannel: Boolean(sc.hasWallpaperChannel),
    watcherInstalled: Boolean(sc.watcherInstalled),
    thoughtMode: sc.thoughtTranslateMode || 'off',
    isLinuxLauncher: Boolean(res?.launcher?.desktopPath),
    launcherCreated: Boolean(res?.launcher?.created),
    launcherPath: res?.launcher?.desktopPath || res?.launcher?.appPath || null,
    launcherError: res?.launcher?.error || '',
    shortcutsError: res?.shortcuts?.error || '',
    registrySynced: res?.registrySynced,
    needsRelaunch: Boolean(sc.bareAntigravityRunning || sc.needsHostRelaunch),
  };

  const envObj = opts && opts.env && typeof opts.env === 'object' ? opts.env : process.env;
  const explicitLang =
    (typeof opts?.lang === 'string' && opts.lang.trim()) ||
    (typeof opts?.locale === 'string' && opts.locale.trim()) ||
    (typeof res?.lang === 'string' && res.lang.trim()) ||
    (typeof envObj?.AG_PRISM_LANG === 'string' && envObj.AG_PRISM_LANG.trim()) ||
    '';
  const hasExplicitEnv = Boolean(opts && opts.env && typeof opts.env === 'object');
  const shouldSingleLocale = Boolean(explicitLang || opts?.autoLocale || hasExplicitEnv);

  if (shouldSingleLocale) {
    const lang = explicitLang
      ? resolveServiceLocale({ lang: explicitLang, env: envObj, systemLocale: opts?.systemLocale }, 'en')
      : detectSystemServiceLocale({ env: envObj, systemLocale: opts?.systemLocale, fallback: 'en' });
    const d = INSTALL_SUMMARY_I18N[lang] || INSTALL_SUMMARY_I18N.en;
    return [
      '',
      d.header,
      ...buildLocaleSummaryLines(lang, ctx, false),
      '==================================================================================',
    ].join('\n');
  }

  // 无参数兼容模式：同时输出完整的中文与英文自检摘要（补齐所有 EN 缺失条目，兼容既有测试）
  return [
    '',
    '================ Obsidian Prism 安装自检摘要 / Self-Check Summary ================',
    ...buildLocaleSummaryLines('zh-CN', ctx, true),
    ...buildLocaleSummaryLines('en', ctx, true),
    '==================================================================================',
  ].join('\n');
}

module.exports = {
  INSTALL_SUMMARY_I18N,
  formatInstallSelfCheckSummaryLocalized,
};
