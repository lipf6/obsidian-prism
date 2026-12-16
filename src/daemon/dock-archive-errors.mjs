// Obsidian Prism Dock 归档与存储错误码 11 语三段式文案字典（独立模块以保持单文件 <= 40 KB）
export const ARCHIVE_ACTION_IDS = Object.freeze({
  "host_busy": "retry",
  "archive_busy": "retry",
  "watcher_required_win32_sidecar": "retry",
  "archive_spawn_failed": "retry",
});

// Ordered to match Object.keys(ARCHIVE_ACTION_IDS).
export const ARCHIVE_COPY = Object.freeze({
  "en": [
    ["Cannot archive right now.","An active conversation, scheduled/background task, or Swarm session is still running.","Stop active tasks and retry, or expand \"Storage Details & Scripts\" below to generate an offline script and run it after quitting Antigravity."],
    ["Archive already in progress.","Another archive or restore task is currently running or scheduled.","Wait for the current task to finish and retry, or check the lock file in the archive directory if stuck."],
    ["Prism Watcher or manual quit required.","Windows sidecar runs inside Antigravity's non-breakaway Job Object and cannot spawn an independent archive worker while the host holds DB locks.","Start Obsidian Prism Watcher and retry, or expand \"Storage Details & Scripts\" below to generate an offline script and run it after quitting Antigravity."],
    ["Could not launch offline archive worker.","Scheduling or spawning the detached archive process failed.","Check Watcher status or folder permissions and retry, or expand \"Storage Details & Scripts\" below to run the offline script manually."],
  ],
  "zh-CN": [
    ["暂时无法立即归档。","检测到运行中的对话或后台/定时任务（如正在执行的会话、Swarm 或后台服务），直接退出重启可能中断任务或损坏对话库。","请先停止后再点立即归档；或展开下方「存储明细与离线归档工具」生成离线脚本在手动退出后双击运行。"],
    ["已有归档任务正在执行。","后台已有归档或还原任务处于运行或调度锁定状态。","请等待当前任务完成后重试；若长期卡住，请检查归档目录中的锁文件。"],
    ["需要 Prism Watcher 或手动退出后归档。","Windows Sidecar 运行在 Antigravity 不可脱离的 Job Object 中，无法在宿主持有数据库锁时独立拉起后台归档进程。","请安装并启动 Obsidian Prism Watcher 后重试，或展开下方「存储明细与离线归档工具」生成离线脚本在手动退出后双击运行。"],
    ["无法启动离线归档进程。","后台调度或分离归档进程拉起失败。","请检查 Watcher 状态与目录权限后重试，或展开下方「存储明细与离线归档工具」生成离线脚本手动运行。"],
  ],
  "zh-TW": [
    ["暫時無法立即封存。","偵測到執行中的對話或背景/排程任務（如進行中的對話、Swarm 或背景服務），直接結束重啟可能中斷任務或損毀對話庫。","請先停止後再點擊立即封存；或展開下方「儲存明細與離線封存工具」產生離線腳本於手動退出後雙擊執行。"],
    ["已有封存任務正在執行。","背景已有封存或還原任務處於執行或排程鎖定狀態。","請等待目前任務完成後重試；若長期卡住，請檢查封存目錄中的鎖定檔。"],
    ["需要 Prism Watcher 或手動退出後封存。","Windows Sidecar 執行於 Antigravity 不可脫離的 Job Object 中，無法在主程式持有資料庫鎖時獨立啟動背景封存程序。","請安裝並啟動 Obsidian Prism Watcher 後重試，或展開下方「儲存明細與離線封存工具」產生離線腳本於手動退出後雙擊執行。"],
    ["無法啟動離線封存程序。","背景排程或分離封存程序啟動失敗。","請檢查 Watcher 狀態與目錄權限後重試，或展開下方「儲存明細與離線封存工具」產生離線腳本手動執行。"],
  ],
  "ja": [
    ["現在は即時アーカイブを実行できません。","実行中の会話やバックグラウンド/定期タスク（処理中のセッションや Swarm など）が検出されました。","停止してから再試行するか、下の「詳細とオフラインアーカイブ」を展開してオフラインスクリプトを作成し、Antigravity を手動終了後に実行してください。"],
    ["アーカイブはすでに実行中です。","別のアーカイブまたは復元タスクが現在実行中または予約ロック状態です。","現在のタスク完了後に再試行するか、停滞時はアーカイブフォルダー内のロックファイルを確認してください。"],
    ["Prism Watcher または手動終了が必要です。","Windows Sidecar は Antigravity の分離不可 Job Object 内で動作するため、ホスト稼働中に独立したアーカイブプロセスを起動できません。","Obsidian Prism Watcher を起動して再試行するか、下の「詳細とオフラインアーカイブ」でオフラインスクリプトを作成し完全終了後に実行してください。"],
    ["オフラインアーカイブを起動できませんでした。","バックグラウンドへの引き渡しまたは独立プロセスの起動に失敗しました。","Watcher の状態とフォルダー権限を確認して再試行するか、下の「詳細とオフラインアーカイブ」からオフラインスクリプトを手動実行してください。"],
  ],
  "ko": [
    ["지금은 즉시 보관할 수 없습니다.","실행 중인 대화 또는 백그라운드/예약 작업(진행 중인 세션, Swarm 등)이 감지되었습니다.","작업을 중지한 뒤 다시 시도하거나, 아래 '저장소 상세 및 오프라인 도구'를 펼쳐 오프라인 스크립트를 생성하고 Antigravity 수동 종료 후 실행하세요."],
    ["보관 작업이 이미 진행 중입니다.","다른 보관 또는 복원 작업이 실행 중이거나 잠금 상태입니다.","현재 작업이 끝난 뒤 다시 시도하거나, 멈춰 있으면 보관 폴더의 잠금 파일을 확인하세요."],
    ["Prism Watcher 또는 수동 종료가 필요합니다.","Windows 사이드카는 Antigravity의 분리 불가 Job Object 내부에서 실행되어 호스트가 DB 잠금을 쥔 상태에서 독립 보관 프로세스를 띄울 수 없습니다.","Obsidian Prism Watcher를 실행한 뒤 다시 시도하거나, 아래 '저장소 상세 및 오프라인 도구'에서 스크립트를 생성해 완전 종료 후 실행하세요."],
    ["오프라인 보관 프로세스를 시작할 수 없습니다.","백그라운드 전달 또는 분리 프로세스 실행에 실패했습니다.","Watcher 상태와 폴더 권한을 확인한 뒤 다시 시도하거나, 아래 '저장소 상세 및 오프라인 도구'에서 오프라인 스크립트를 수동 실행하세요."],
  ],
  "es": [
    ["No se puede archivar ahora.","Hay una conversación activa, una tarea programada/en segundo plano o una sesión Swarm en ejecución.","Detén las tareas activas y reintenta, o despliega \"Detalles y scripts\" abajo para generar un script sin conexión y ejecutarlo tras cerrar Antigravity."],
    ["Ya hay un archivado en curso.","Otra tarea de archivado o restauración está ejecutándose o bloqueada.","Espera a que finalice y reintenta, o revisa el archivo de bloqueo en la carpeta de archivo."],
    ["Se requiere Prism Watcher o cierre manual.","En Windows, el proceso auxiliar corre dentro del Job Object inseparable de Antigravity y no puede iniciar el archivador independiente.","Inicia Obsidian Prism Watcher y reintenta, o despliega \"Detalles y scripts\" abajo para ejecutar el script sin conexión tras cerrar Antigravity."],
    ["No se pudo iniciar el proceso de archivado.","Falló la programación o el lanzamiento del proceso independiente.","Comprueba Watcher y los permisos y reintenta, o ejecuta manualmente el script desde \"Detalles y scripts\"."],
  ],
  "fr": [
    ["Impossible d’archiver pour le moment.","Une conversation, une tâche planifiée/en arrière-plan ou une session Swarm est active.","Arrêtez les tâches actives et réessayez, ou ouvrez « Détails et scripts » ci-dessous pour générer un script hors ligne à lancer après avoir quitté Antigravity."],
    ["Archivage déjà en cours.","Une autre tâche d’archivage ou de restauration est en cours ou verrouillée.","Attendez la fin de la tâche et réessayez, ou vérifiez le fichier verrou dans le dossier d’archives."],
    ["Prism Watcher ou fermeture manuelle requis.","Sous Windows, le sidecar tourne dans le Job Object non détachable d’Antigravity et ne peut pas lancer l’archivage isolé.","Démarrez Obsidian Prism Watcher et réessayez, ou ouvrez « Détails et scripts » pour exécuter le script hors ligne après fermeture."],
    ["Impossible de lancer le processus d’archivage.","La planification ou le démarrage du processus détaché a échoué.","Vérifiez Watcher et les droits puis réessayez, ou lancez manuellement le script depuis « Détails et scripts »."],
  ],
  "de": [
    ["Archivierung derzeit nicht möglich.","Eine aktive Unterhaltung, eine geplante/Hintergrundaufgabe oder eine Swarm-Sitzung läuft noch.","Beenden Sie aktive Aufgaben und versuchen Sie es erneut, oder öffnen Sie unten „Details & Skripte“, um nach dem Beenden von Antigravity ein Offline-Skript zu starten."],
    ["Archivierung läuft bereits.","Eine andere Archivierungs- oder Wiederherstellungsaufgabe ist aktiv oder gesperrt.","Warten Sie bis zum Abschluss und versuchen Sie es erneut, oder prüfen Sie die Sperrdatei im Archivordner."],
    ["Prism Watcher oder manuelles Beenden erforderlich.","Unter Windows läuft der Sidecar im nicht verlassbaren Job Object von Antigravity und kann keinen getrennten Prozess starten.","Starten Sie Obsidian Prism Watcher und versuchen Sie es erneut, oder führen Sie über „Details & Skripte“ das Offline-Skript nach dem Schließen aus."],
    ["Offline-Archivprozess konnte nicht gestartet werden.","Die Planung oder der Start des getrennten Archivierungsprozesses ist fehlgeschlagen.","Prüfen Sie Watcher-Status und Rechte und versuchen Sie es erneut, oder starten Sie das Skript unter „Details & Skripte“ manuell."],
  ],
  "tr": [
    ["Şu anda hemen arşivlenemiyor.","Etkin bir sohbet, zamanlanmış/arka plan görevi veya Swarm oturumu hâlâ çalışıyor.","Etkin görevleri durdurup tekrar deneyin veya aşağıdan \"Ayrıntılar ve Betikler\" bölümünü açıp Antigravity kapandıktan sonra çevrimdışı betiği çalıştırın."],
    ["Arşivleme zaten sürüyor.","Başka bir arşivleme veya geri yükleme görevi çalışıyor ya da kilitli.","Mevcut görev bitince tekrar deneyin veya takıldıysa arşiv klasöründeki kilit dosyasını kontrol edin."],
    ["Prism Watcher veya elle çıkış gerekiyor.","Windows'ta yardımcı işlem Antigravity'nin ayrılamaz Job Object'i içinde çalıştığından bağımsız arşivleme başlatamaz.","Obsidian Prism Watcher'ı başlatıp tekrar deneyin veya \"Ayrıntılar ve Betikler\" üzerinden Antigravity kapandıktan sonra betiği çalıştırın."],
    ["Çevrimdışı arşivleme başlatılamadı.","Ayrılmış arşivleme görevi zamanlanamadı veya başlatılamadı.","Watcher durumunu ve izinleri kontrol edip tekrar deneyin ya da \"Ayrıntılar ve Betikler\" üzerinden betiği elle çalıştırın."],
  ],
  "vi": [
    ["Hiện chưa thể lưu trữ ngay.","Đang có cuộc trò chuyện hoạt động, tác vụ nền/lên lịch hoặc phiên Swarm đang chạy.","Hãy dừng các tác vụ đang chạy rồi thử lại, hoặc mở mục \"Chi tiết lưu trữ & Script\" bên dưới để tạo script ngoại tuyến và chạy sau khi thoát Antigravity."],
    ["Đang có tác vụ lưu trữ chạy.","Một tác vụ lưu trữ hoặc khôi phục khác đang chạy hoặc đang bị khóa.","Chờ tác vụ hiện tại hoàn tất rồi thử lại, hoặc kiểm tra lock file trong thư mục lưu trữ nếu bị kẹt."],
    ["Cần Prism Watcher hoặc thoát thủ công.","Sidecar trên Windows chạy trong Job Object không thể tách khỏi Antigravity nên không thể khởi chạy tiến trình lưu trữ độc lập khi máy chủ đang giữ khóa DB.","Hãy khởi chạy Obsidian Prism Watcher rồi thử lại, hoặc mở \"Chi tiết lưu trữ & Script\" bên dưới để tạo script ngoại tuyến và chạy sau khi thoát Antigravity."],
    ["Không thể khởi chạy tiến trình lưu trữ ngoại tuyến.","Lên lịch hoặc khởi chạy tiến trình lưu trữ tách rời thất bại.","Kiểm tra trạng thái Watcher cùng quyền thư mục rồi thử lại, hoặc mở \"Chi tiết lưu trữ & Script\" bên dưới để chạy script ngoại tuyến thủ công."],
  ],
  "pt-BR": [
    ["Não é possível arquivar agora.","Há uma conversa ativa, tarefa agendada/em segundo plano ou sessão Swarm ainda em execução.","Pare as tarefas ativas e tente novamente, ou expanda \"Detalhes e Scripts\" abaixo para gerar um script offline e executá-lo após fechar o Antigravity."],
    ["Arquivamento já em andamento.","Outra tarefa de arquivamento ou restauração está em execução ou agendada.","Aguarde a tarefa atual terminar e tente novamente, ou verifique o arquivo de trava na pasta de arquivos."],
    ["Requer Prism Watcher ou saída manual.","O sidecar do Windows roda dentro do Job Object não destacável do Antigravity e não pode iniciar um arquivador independente enquanto o host segura travas de BD.","Inicie o Obsidian Prism Watcher e tente novamente, ou expanda \"Detalhes e Scripts\" abaixo para gerar o script offline e executá-lo após fechar o Antigravity."],
    ["Não foi possível iniciar o arquivamento offline.","Falha ao agendar ou iniciar o processo independente de arquivamento.","Verifique o status do Watcher ou as permissões da pasta e tente novamente, ou execute o script manualmente por \"Detalhes e Scripts\"."],
  ],
});
