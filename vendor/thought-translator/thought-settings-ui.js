// Obsidian Prism — OpenAI-Compatible Thought Translator Settings Workbench UI (8-Locale & Sync Hardened)
// Extracted modular UI component mounted on globalThis.__agPrismThoughtSettingsUi

(function (root) {
 'use strict';
 const G = root || (typeof globalThis !== 'undefined' ? globalThis : window);
 if (!G) return;

 const WB_STR_KEYS =
  'defaultProfName|customProfPrefix|viewLabel|optImmersive|optBilingual|styleLabel|optTech|optConcise|optCustom|customPromptPh|profilesLabel|addProfile|delProfile|fieldName|fieldNamePh|fetchModels|saveBtn|testBtn|clearCacheBtn|privacyHint|keylessPh|keylessBadge|clearKeyBtn|keyClearedBadge|fetchingModels|fetchErr|savingCfg|saveErr|testingConn|testErr|clearDualOk|clearLocalOk|usageHint|bridgeOfflineHint|proxyLabel|proxyModeAuto|proxyModeCustom|proxyModeDirect|proxyHintAuto|proxyHintDirect|proxyHintValid|proxyHintSavedAuth|proxyHintInvalid|proxyClearBtn|toolSumLabel|toolSumDesc|toolSumOn|toolSumOff'.split(
   '|'
  );
 const wbFmt = (t, args) => t.replace(/\{(\d)\}/g, (_, i) => String(args[i] ?? ''));
 const WB_FMT_SPECS = [
  ['savedKeyPh', (t) => (m) => wbFmt(t, [m])],
  ['cacheBadge', (t) => (n) => wbFmt(t, [n])],
  ['cacheDetail', (t) => (l, d, k) => wbFmt(t, [l, d]) + (k ? ` (${k})` : '')],
  ['quickSelect', (t) => (n) => wbFmt(t, [n])],
  ['fetchOk', (t) => (n, ms) => wbFmt(t, [n, ms])],
  ['saveOk', (t, f0, f1) => (nm, md) => wbFmt(t, [nm || f0, md || f1])],
  ['testOk', (t) => (ms, md, r) => wbFmt(t, [ms, md, r])],
 ];
 const WB_DATA = {
  'zh-CN': [
   'OpenAI 兼容主力渠道|自定义渠道|译文阅读视图|纯译文沉浸|译文+原文对照|润色文风预设|专业工程手稿|精炼核心要点|自定义提示词|在此输入仅保存在本机私密配置 (~/.gemini/config/) 的自定义系统提示词，绝不写入 Git 仓库…|OpenAI 兼容渠道预设|+ 新增渠道|删除当前|渠道名称|例如：主力网关 / 本地 Ollama|拉取模型列表|保存渠道配置|发送测试消息|清空缓存|密钥与自定义提示词以 0600 权限独立保存在本机 ~/.gemini/config/，脱敏回显，不进入公开 Git 仓库。|本地渠道可留空免密|本地免密|清除密钥|待保存清除|正在拉取上游模型列表…|拉取模型失败|正在保存配置…|保存失败（守护进程离线）|正在保存并发送测试消息…|测试连接失败|✓ 已清空双端转译缓存|✓ 已清空前端缓存|开启后点击展开英文思考块可见译文；本身已是目标语言的思考块自动保留原文；免费机翻在代理环境下会自动跟随系统代理。|Prism 后台服务未连接，请确认插件守护进程已启动。|自定义代理地址|自动检测|自定义|直连|留空自动检测环境变量与系统代理；支持 http://、https://、socks5://、socks5h://|已启用直连模式，将忽略环境变量与系统代理。|✓ 代理地址格式有效（保存后优先使用此代理，凭证自动脱敏）|✓ 已保存带认证代理（凭证已脱敏，清空或覆盖可修改）|✕ 代理地址无效：仅支持 http://、https://、socks5://、socks5h://（端口 1-65535，禁止换行或控制字符）|清除|「正在探索」工具摘要翻译|仅批量翻译探索/工具列表中的自然语言短句（默认关闭），自动保护文件名、路径、行号与退出码，关闭后立即无损还原原文。|已开启|已关闭',
   ['已保存 {0}（留空保持不变）', '缓存 {0} 条', '前端缓存 {0} 条 / 磁盘缓存 {1} 条', '▾ 从已拉取的 {0} 个上游模型中快速选择…', '✓ 成功拉取 {0} 个模型 · {1}ms', '✓ 已保存（{0} · {1}）', '✓ 连通正常 · {0}ms · {1} 回复: 「{2}」'],
   '渠道',
   '未设模型',
  ],
  'zh-TW': [
   'OpenAI 相容主力管道|自訂管道|譯文閱讀視圖|純譯文沉浸|譯文+原文對照|潤飾文風預設|專業工程手稿|精煉核心要點|自訂提示詞|在此輸入僅儲存在本機私密設定 (~/.gemini/config/) 的自訂系統提示詞，絕不寫入 Git 儲存庫…|OpenAI 相容管道預設|+ 新增管道|刪除目前|管道名稱|例如：主力閘道 / 本機 Ollama|擷取模型清單|儲存管道設定|傳送測試訊息|清除快取|金鑰與自訂提示詞以 0600 權限獨立儲存在本機 ~/.gemini/config/，遮罩回顯，不進入公開 Git 儲存庫。|本機管道可留空免密|本機免密|清除金鑰|待儲存清除|正在擷取上游模型清單…|擷取模型失敗|正在儲存設定…|儲存失敗（守護行程離線）|正在儲存並傳送測試訊息…|測試連線失敗|✓ 已清除雙端轉譯快取|✓ 已清除前端快取|開啟後點擊展開英文思考區塊即可見譯文；本身已是目標語言的思考區塊自動保留原文；免費機翻在代理環境下會自動跟隨系統代理。|Prism 背景服務未連線，請確認外掛守護行程已啟動。|自訂代理位址|自動偵測|自訂|直連|留空自動偵測環境變數與系統代理；支援 http://、https://、socks5://、socks5h://|已啟用直連模式，將略過環境變數與系統代理。|✓ 代理位址格式有效（儲存後優先使用此代理，憑證自動遮罩）|✓ 已儲存含驗證代理（憑證已遮罩，清空或覆寫可修改）|✕ 代理位址無效：僅支援 http://、https://、socks5://、socks5h://（連接埠 1-65535，禁止換行或控制字元）|清除|「正在探索」工具摘要翻譯|僅批次翻譯探索/工具清單中的自然語言短句（預設關閉），自動保護檔名、路徑、行號與結束碼，關閉後立即無損還原原文。|已開啟|已關閉',
   ['已儲存 {0}（留空維持不變）', '快取 {0} 筆', '前端快取 {0} 筆 / 磁碟快取 {1} 筆', '▾ 從已擷取的 {0} 個上游模型中快速選擇…', '✓ 成功擷取 {0} 個模型 · {1}ms', '✓ 已儲存（{0} · {1}）', '✓ 連線正常 · {0}ms · {1} 回覆: 「{2}」'],
   '管道',
   '未設模型',
  ],
  en: [
   'Primary OpenAI Profile|Profile|Reading View|Translated Only|Bilingual Stacked|Polishing Style|Technical Manuscript|Concise Key Points|Custom Prompt|Enter local-only custom system prompt (saved in ~/.gemini/config/, never in Git)…|OpenAI Endpoint Profiles|+ New|Delete|Profile Name|e.g. Primary Gateway / Local Ollama|Fetch Models|Save Config|Send Test Message|Clear Cache|API keys & custom prompts are stored locally in ~/.gemini/config/ (0600) and never touch Git.|Optional for local endpoint|Keyless OK|Clear|Pending clear|Fetching upstream /models…|Failed to fetch models|Saving configuration…|Save failed (daemon offline)|Testing endpoint latency…|Connection test failed|✓ Cleared translation cache|✓ Cleared local cache|Expand an English thinking block to view translations; blocks already in your target language keep the original text; free machine translation automatically follows your system proxy.|Prism background service is disconnected. Please make sure the plugin daemon is running.|Custom Proxy URL|Auto|Custom|Direct|Leave blank to auto-detect env & OS system proxy; supports http://, https://, socks5://, socks5h://|Direct mode enabled: env & OS system proxies are bypassed.|✓ Proxy URL valid (prioritized after save; credentials redacted)|✓ Saved proxy with redacted credentials (clear or overwrite to change)|✕ Invalid proxy URL: only http://, https://, socks5://, socks5h:// (port 1–65535, no control chars)|Clear|Translate "Exploring" Tool Summaries|Batch-translate short English prose in Exploring/tool lists (off by default); auto-protects filenames, paths, line refs & exit codes, and restores raw text when off.|On|Off',
   ['Saved {0} (leave blank to keep)', 'Cache: {0}', 'Frontend: {0} / Daemon: {1}', '▾ Quick-select from {0} models…', '✓ Loaded {0} models · {1}ms', '✓ Saved ({0} · {1})', '✓ Connected · {0}ms · Reply: "{2}"'],
   'Profile',
   'No model',
  ],
  ja: [
   'OpenAI 互換メインプロファイル|カスタム接続先|翻訳表示モード|翻訳のみ|翻訳＋原文対照|文体プリセット|技術ノート調|要点簡潔|カスタムプロンプト|ローカル専用システムプロンプトを入力（~/.gemini/config/ に保存され、Gitには含まれません）…|OpenAI 互換接続先プリセット|+ 追加|削除|接続先名|例: メインGW / ローカル Ollama|モデル一覧取得|設定を保存|接続テスト送信|キャッシュ消去|APIキーとカスタムプロンプトは ~/.gemini/config/ (0600) にローカル保存され、Gitには一切書き込まれません。|ローカル接続先は空欄可|キー不要|キー消去|保存時に消去|上流のモデル一覧を取得中…|モデル一覧の取得に失敗しました|設定を保存中…|保存失敗（デーモンオフライン）|保存して接続テストを送信中…|接続テストに失敗しました|✓ 翻訳キャッシュを消去しました|✓ ローカルキャッシュを消去しました|有効化後に英語の思考ブロックを展開すると訳文が表示されます。既に対象言語の思考ブロックは原文を保持し、無料機械翻訳はシステムプロキシに自動追従します。|Prism バックグラウンドサービスに接続されていません。プラグインのデーモンが起動しているか確認してください。|カスタムプロキシ URL|自動検出|カスタム|直接接続|空欄で環境変数とシステムプロキシを自動検出します（http://、https://、socks5://、socks5h:// 対応）|直接接続モード：環境変数およびシステムプロキシを無視します。|✓ プロキシ形式は有効です（保存後に優先適用・認証情報は自動マスク）|✓ 認証付きプロキシ保存済み（認証情報はマスク済・消去または上書きで変更可）|✕ 無効なプロキシ URL：http://、https://、socks5://、socks5h://（ポート 1–65535・制御文字不可）のみ対応|消去|「探索中」ツール要約の翻訳|探索・ツール一覧の自然言語短文を一括翻訳します（初期設定オフ）。ファイル名・パス・行番号・終了コードを自動保護し、オフ時に原文へ即時復元します。|オン|オフ',
   ['保存済み {0}（空欄で維持）', 'キャッシュ {0} 件', 'フロント {0} 件 / デーモン {1} 件', '▾ 取得した {0} 個のモデルから選択…', '✓ {0} 個のモデルを取得 · {1}ms', '✓ 保存完了（{0} · {1}）', '✓ 接続正常 · {0}ms · {1} 応答: 「{2}」'],
   'プロファイル',
   'モデル未設定',
  ],
  ko: [
   'OpenAI 호환 기본 프로필|사용자 지정 프로필|번역 보기|번역만 보기|번역+원문 대조|문체 프리셋|기술 원고체|핵심 요약|사용자 프롬프트|로컬 전용 시스템 프롬프트 입력 (~/.gemini/config/에 저장, Git 미포함)…|OpenAI 호환 프로필 프리셋|+ 추가|삭제|프로필 이름|예: 메인 게이트웨이 / 로컬 Ollama|모델 목록 가져오기|설정 저장|테스트 전송|캐시 비우기|API 키와 프롬프트는 ~/.gemini/config/ (0600)에 로컬 저장되며 Git에 기록되지 않습니다.|로컬 엔드포인트는 비워 둘 수 있음|키 불필요|키 지우기|저장 시 삭제|모델 목록을 불러오는 중…|모델 목록 가져오기 실패|설정을 저장하는 중…|저장 실패(데몬 오프라인)|저장 후 연결 테스트 중…|연결 테스트 실패|✓ 양쪽 번역 캐시를 비웠습니다|✓ 로컬 캐시를 비웠습니다|활성화 후 영어 사고 블록을 펼치면 번역이 표시됩니다. 이미 대상 언어인 블록은 원문을 유지하며 무료 기계 번역은 시스템 프록시를 따릅니다.|Prism 백그라운드 서비스가 연결되지 않았습니다. 데몬이 실행 중인지 확인하세요.|사용자 프록시 URL|자동 감지|사용자 지정|직접 연결|비워 두면 환경 변수 및 시스템 프록시를 자동 감지합니다 (http://, https://, socks5://, socks5h:// 지원)|직접 연결 모드: 환경 변수 및 시스템 프록시를 무시합니다.|✓ 유효한 프록시 URL입니다 (저장 후 우선 적용, 인증 정보 자동 마스킹)|✓ 인증 포함 프록시 저장됨 (인증 정보 마스킹됨, 지우거나 덮어써서 변경)|✕ 잘못된 프록시 URL: http://, https://, socks5://, socks5h://만 지원 (포트 1–65535, 제어 문자 불가)|지우기|"탐색 중" 도구 요약 번역|탐색/도구 목록의 짧은 영어 문장을 일괄 번역합니다(기본 꺼짐). 파일명·경로·줄 번호·종료 코드를 자동 보호하며, 끄면 즉시 원문으로 복원됩니다.|켜짐|꺼짐',
   ['{0} 저장됨(비우면 유지)', '캐시 {0}개', '프론트 {0} / 데몬 {1}', '▾ 가져온 {0}개 모델 중 빠른 선택…', '✓ {0}개 모델 로드 · {1}ms', '✓ 저장됨 ({0} · {1})', '✓ 연결 정상 · {0}ms · {1} 응답: "{2}"'],
   '프로필',
   '모델 없음',
  ],
  es: [
   'Perfil OpenAI principal|Perfil personalizado|Vista de lectura|Solo traducción|Bilingüe apilado|Estilo de pulido|Manuscrito técnico|Puntos clave concisos|Prompt personalizado|Introduce un prompt de sistema local (~/.gemini/config/, nunca en Git)…|Perfiles OpenAI compatibles|+ Nuevo|Eliminar|Nombre del perfil|ej. Pasarela principal / Ollama local|Obtener modelos|Guardar config.|Enviar prueba|Limpiar caché|Las claves API y prompts se guardan localmente en ~/.gemini/config/ (0600) y nunca entran en Git.|Opcional para servidor local|Sin clave|Borrar clave|Pendiente borrar|Obteniendo /models…|Error al obtener modelos|Guardando configuración…|Error al guardar (demonio offline)|Probando latencia del endpoint…|Error de conexión|✓ Caché de traducción limpiada|✓ Caché local limpiada|Expande un bloque de pensamiento en inglés para ver la traducción; los bloques ya en tu idioma conservan el original y la traducción gratuita sigue al proxy del sistema.|El servicio en segundo plano de Prism está desconectado. Verifica que el demonio esté en ejecución.|URL de proxy personalizada|Auto|Personalizado|Directo|Deja vacío para detectar el proxy del entorno y sistema; admite http://, https://, socks5://, socks5h://|Modo directo activado: se omiten los proxies de entorno y sistema.|✓ URL de proxy válida (priorizada al guardar; credenciales ocultas)|✓ Proxy guardado con credenciales ocultas (borra o sobrescribe para cambiar)|✕ URL de proxy inválida: solo http://, https://, socks5://, socks5h:// (puerto 1–65535, sin caracteres de control)|Borrar|Traducir resúmenes "Explorando"|Traduce en lote frases cortas de herramientas (desactivado por defecto); protege rutas, líneas y códigos de salida, y restaura el original al apagar.|Activado|Desactivado',
   ['Guardado {0} (vacío para mantener)', 'Caché: {0}', 'Frontend: {0} / Demonio: {1}', '▾ Selección rápida de {0} modelos…', '✓ {0} modelos cargados · {1}ms', '✓ Guardado ({0} · {1})', '✓ Conectado · {0}ms · Respuesta: "{2}"'],
   'Perfil',
   'Sin modelo',
  ],
  fr: [
   'Profil OpenAI principal|Profil personnalisé|Mode d’affichage|Traduction seule|Bilingue empilé|Style d’affinage|Manuscrit technique|Points clés concis|Prompt personnalisé|Saisissez un prompt système local (~/.gemini/config/, jamais dans Git)…|Profils OpenAI compatibles|+ Nouveau|Supprimer|Nom du profil|ex. Passerelle principale / Ollama local|Charger les modèles|Enregistrer|Tester l’envoi|Vider le cache|Clés API et prompts sont stockés localement dans ~/.gemini/config/ (0600), jamais dans Git.|Facultatif en local|Sans clé|Effacer clé|Suppression en attente|Récupération de /models…|Échec de récupération des modèles|Enregistrement…|Échec (démon hors ligne)|Test de connexion en cours…|Échec du test de connexion|✓ Cache de traduction vidé|✓ Cache local vidé|Dépliez un bloc de réflexion en anglais pour voir sa traduction ; les blocs déjà dans votre langue restent intacts et la traduction gratuite suit le proxy système.|Le service d’arrière-plan Prism est déconnecté. Vérifiez que le démon est démarré.|URL de proxy personnalisée|Auto|Personnalisé|Direct|Laisser vide pour détecter le proxy système/env ; supporte http://, https://, socks5://, socks5h://|Mode direct activé : les proxies système et env sont ignorés.|✓ URL de proxy valide (prioritaire après sauvegarde ; identifiants masqués)|✓ Proxy enregistré avec identifiants masqués (effacer ou écraser pour modifier)|✕ URL invalide : uniquement http://, https://, socks5://, socks5h:// (port 1–65535, sans caractères de contrôle)|Effacer|Traduire les résumés « Exploring »|Traduit par lots les courtes phrases des listes d’outils (désactivé par défaut) ; protège chemins, lignes et codes de sortie.|Activé|Désactivé',
   ['Enregistré {0} (laisser vide pour garder)', 'Cache : {0}', 'Client : {0} / Démon : {1}', '▾ Choisir parmi {0} modèles…', '✓ {0} modèles chargés · {1}ms', '✓ Enregistré ({0} · {1})', '✓ Connecté · {0}ms · Réponse : « {2} »'],
   'Profil',
   'Aucun modèle',
  ],
  de: [
   'Primäres OpenAI-Profil|Benutzerdefiniertes Profil|Leseansicht|Nur Übersetzung|Zweisprachig gestapelt|Stilvorgabe|Technisches Manuskript|Prägnante Kernpunkte|Eigener Prompt|Lokalen System-Prompt eingeben (~/.gemini/config/, niemals in Git)…|OpenAI-kompatible Profile|+ Neu|Löschen|Profilname|z. B. Haupt-Gateway / Lokales Ollama|Modelle abrufen|Speichern|Test senden|Cache leeren|API-Schlüssel & Prompts werden lokal in ~/.gemini/config/ (0600) gespeichert und landen nie in Git.|Für lokal optional|Ohne Schlüssel|Löschen|Löschen vorgemerkt|Rufe /models ab…|Modellabruf fehlgeschlagen|Speichere Konfiguration…|Speichern fehlgeschlagen (Daemon offline)|Teste Endpunktlatenz…|Verbindungstest fehlgeschlagen|✓ Übersetzungscache geleert|✓ Lokalen Cache geleert|Englische Denkblöcke beim Aufklappen übersetzen; Blöcke in der Zielsprache bleiben unverändert und kostenlose MT folgt dem Systemproxy.|Der Prism-Hintergrunddienst ist getrennt. Bitte prüfen, ob der Daemon läuft.|Eigene Proxy-URL|Auto|Benutzerdef.|Direkt|Leer lassen für Auto-Erkennung von Env- & Systemproxy; unterstützt http://, https://, socks5://, socks5h://|Direktmodus aktiv: Env- und Systemproxies werden umgangen.|✓ Gültige Proxy-URL (nach Speichern bevorzugt; Zugangsdaten maskiert)|✓ Proxy mit maskierten Zugangsdaten gespeichert (zum Ändern leeren/überschreiben)|✕ Ungültige Proxy-URL: nur http://, https://, socks5://, socks5h:// (Port 1–65535, keine Steuerzeichen)|Leeren|„Exploring“-Tool-Kurztexte übersetzen|Übersetzt kurze englische Tool-Hinweise im Batch (standardmäßig aus); schützt Dateinamen, Pfade, Zeilen & Exitcodes.|Ein|Aus',
   ['{0} gespeichert (leer lassen zum Behalten)', 'Cache: {0}', 'Frontend: {0} / Daemon: {1}', '▾ Schnellauswahl aus {0} Modellen…', '✓ {0} Modelle geladen · {1}ms', '✓ Gespeichert ({0} · {1})', '✓ Verbunden · {0}ms · Antwort: „{2}“'],
   'Profil',
   'Kein Modell',
  ],
  tr: [
   'Birincil OpenAI Profili|Profil|Okuma Görünümü|Yalnızca Çeviri|İki Dilli Alt Alta|Üslup Ön Ayarı|Teknik Mühendislik|Özlü Ana Noktalar|Özel İstem|Yalnızca yerel özel sistem istemi girin (~/.gemini/config/ içinde saklanır, Git’e yazılmaz)…|OpenAI Uç Nokta Profilleri|+ Yeni|Sil|Profil Adı|örn. Ana Ağ Geçidi / Yerel Ollama|Modelleri Getir|Kaydet|Test Gönder|Önbelleği Temizle|API anahtarları ve özel istemler yerel olarak ~/.gemini/config/ (0600) dizininde saklanır, Git’e asla yazılmaz.|Yerel uç nokta için isteğe bağlı|Anahtarsız OK|Temizle|Temizlenmeyi bekliyor|Üst akış /models alınıyor…|Modeller alınamadı|Yapılandırma kaydediliyor…|Kaydetme başarısız (arka plan servisi çevrimdışı)|Uç nokta gecikmesi test ediliyor…|Bağlantı testi başarısız|✓ Çeviri önbelleği temizlendi|✓ Yerel önbellek temizlendi|Çeviriyi görmek için İngilizce bir düşünce bloğunu genişletin; hedef dilde olan bloklar özgün kalır; ücretsiz makine çevirisi sistem proxy’sini otomatik izler.|Prism arka plan servisi bağlı değil. Lütfen eklenti arka plan servisinin çalıştığından emin olun.|Özel Proxy URL|Oto|Özel|Doğrudan|Ortam ve sistem proxy’sini otomatik algılamak için boş bırakın; http://, https://, socks5://, socks5h:// desteklenir|Doğrudan mod etkin: ortam ve sistem proxy’leri atlanır.|✓ Proxy URL geçerli (kaydedildikten sonra önceliklendirilir; kimlik bilgileri maskelenir)|✓ Kimlik bilgileri maskelenmiş proxy kaydedildi (değiştirmek için temizleyin veya üzerine yazın)|✕ Geçersiz proxy URL: yalnızca http://, https://, socks5://, socks5h:// (port 1–65535, kontrol karakteri yok)|Temizle|"Exploring" Araç Özetlerini Çevir|Exploring/araç listelerindeki kısa İngilizce özetleri toplu çevirir (varsayılan kapalı); dosya adları, yollar, satır numaraları ve çıkış kodlarını korur, kapatıldığında aslına döndürür.|Açık|Kapalı',
   ['Kaydedildi {0} (korumak için boş bırakın)', 'Önbellek: {0}', 'Ön yüz: {0} / Arka plan: {1}', '▾ {0} model arasından hızlı seç…', '✓ {0} model yüklendi · {1}ms', '✓ Kaydedildi ({0} · {1})', '✓ Bağlandı · {0}ms · Yanıt: "{2}"'],
   'Profil',
   'Model yok',
  ],
  vi: [
   'Hồ sơ OpenAI chính|Hồ sơ|Chế độ đọc|Thuần bản dịch|Song ngữ xếp chồng|Phong cách trau chuốt|Văn bản kỹ thuật|Ý chính ngắn gọn|Prompt tùy chỉnh|Nhập system prompt cục bộ (lưu tại ~/.gemini/config/, không vào Git)…|Hồ sơ endpoint OpenAI|+ Mới|Xóa|Tên hồ sơ|vd. Cổng chính / Ollama cục bộ|Lấy mô hình|Lưu cấu hình|Gửi thử nghiệm|Xóa cache|API key & prompt tùy chỉnh lưu cục bộ tại ~/.gemini/config/ (0600), không bao giờ vào Git.|Tùy chọn cho máy cục bộ|Không cần key|Xóa|Chờ lưu để xóa|Đang lấy /models…|Lấy mô hình thất bại|Đang lưu cấu hình…|Lưu thất bại (daemon ngoại tuyến)|Đang kiểm tra độ trễ endpoint…|Kiểm tra kết nối thất bại|✓ Đã xóa cache dịch|✓ Đã xóa cache cục bộ|Mở rộng khối suy luận tiếng Anh để xem bản dịch; khối đã ở ngôn ngữ đích giữ nguyên; dịch máy miễn phí tự theo proxy hệ thống.|Dịch vụ nền Prism bị ngắt kết nối. Hãy đảm bảo daemon đang chạy.|URL Proxy tùy chỉnh|Tự động|Tùy chỉnh|Trực tiếp|Để trống để tự dò biến môi trường & proxy hệ thống; hỗ trợ http://, https://, socks5://, socks5h://|Đã bật chế độ trực tiếp: bỏ qua proxy môi trường & hệ thống.|✓ URL proxy hợp lệ (ưu tiên sau khi lưu; thông tin đăng nhập được ẩn)|✓ Đã lưu proxy có xác thực ẩn (xóa hoặc ghi đè để đổi)|✕ URL proxy không hợp lệ: chỉ hỗ trợ http://, https://, socks5://, socks5h:// (cổng 1–65535, không ký tự điều khiển)|Xóa|Dịch tóm tắt công cụ "Exploring"|Dịch hàng loạt câu ngắn tiếng Anh trong danh sách Exploring/công cụ (tắt mặc định); tự bảo vệ tên tệp, đường dẫn, số dòng & mã thoát, khôi phục gốc khi tắt.|Bật|Tắt',
   ['Đã lưu {0} (để trống để giữ)', 'Cache: {0}', 'Giao diện: {0} / Nền: {1}', '▾ Chọn nhanh từ {0} mô hình…', '✓ Đã tải {0} mô hình · {1}ms', '✓ Đã lưu ({0} · {1})', '✓ Đã kết nối · {0}ms · Phản hồi: "{2}"'],
   'Hồ sơ',
   'Chưa chọn mô hình',
  ],
  'pt-BR': [
   'Perfil OpenAI principal|Perfil|Modo de leitura|Somente tradução|Bilíngue empilhado|Estilo de refinamento|Manuscrito técnico|Pontos-chave concisos|Prompt personalizado|Digite um prompt do sistema local (salvo em ~/.gemini/config/, nunca no Git)…|Perfis de endpoint OpenAI|+ Novo|Excluir|Nome do perfil|ex.: Gateway principal / Ollama local|Buscar modelos|Salvar config.|Enviar teste|Limpar cache|Chaves de API e prompts personalizados são salvos localmente em ~/.gemini/config/ (0600) e nunca vão para o Git.|Opcional para endpoint local|Sem chave OK|Limpar|Limpeza pendente|Buscando /models upstream…|Falha ao buscar modelos|Salvando configuração…|Falha ao salvar (daemon offline)|Testando latência do endpoint…|Falha no teste de conexão|✓ Cache de tradução limpo|✓ Cache local limpo|Expanda um bloco de pensamento em inglês para ver a tradução; blocos já no seu idioma mantêm o original e a MT gratuita segue o proxy do sistema.|O serviço em segundo plano do Prism está desconectado. Verifique se o daemon está em execução.|URL de proxy personalizada|Auto|Personalizado|Direto|Deixe vazio para detectar o proxy de ambiente e sistema; suporta http://, https://, socks5://, socks5h://|Modo direto ativado: proxies de ambiente e sistema são ignorados.|✓ URL de proxy válida (priorizada ao salvar; credenciais ocultadas)|✓ Proxy salvo com credenciais ocultadas (limpe ou sobrescreva para alterar)|✕ URL de proxy inválida: somente http://, https://, socks5://, socks5h:// (porta 1–65535, sem caracteres de controle)|Limpar|Traduzir resumos "Exploring"|Traduz em lote frases curtas em listas Exploring/ferramentas (desativado por padrão); protege caminhos, linhas e códigos de saída, restaurando o original ao desligar.|Ativo|Inativo',
   ['Salvo {0} (vazio para manter)', 'Cache: {0}', 'Front: {0} / Daemon: {1}', '▾ Selecionar entre {0} modelos…', '✓ {0} modelos carregados · {1}ms', '✓ Salvo ({0} · {1})', '✓ Conectado · {0}ms · Resposta: "{2}"'],
   'Perfil',
   'Sem modelo',
  ],
 };
 const WORKBENCH_I18N = Object.fromEntries(
  Object.entries(WB_DATA).map(([lk, [strRow, fmts, f0, f1]]) => {
   const vals = strRow.split('|');
   const obj = {};
   for (let i = 0; i < WB_STR_KEYS.length; i++) obj[WB_STR_KEYS[i]] = vals[i];
   for (let i = 0; i < WB_FMT_SPECS.length; i++) {
    obj[WB_FMT_SPECS[i][0]] = WB_FMT_SPECS[i][1](fmts[i], f0, f1);
   }
   return [lk, obj];
  })
 );

 const EXTRA_KEYS = 'titlesLabel|titlesDesc|diagBtn|diagRunning|diagBridgeLbl|diagBridgeOnline|diagBridgeOffline|diagProfileLbl|diagModeAi|diagModeMachine|diagModeOff|diagProfileOk|diagProfileMissing|diagIssueUrl|diagIssueModel|diagIssueKey|diagConnLbl|diagConnOk|diagConnSkipped|diagConnOffline|diagConnFail|diagProxyNone|diagProxyOs|diagRemedyLbl|diagHealthy|diagRemedyOffline|diagRemedyAuth|diagRemedyProxy|diagRemedyProfile|diagRemedyGeneral|diagCopyBtn|diagCopied|noThoughtBodyHint'.split('|');
 const EXTRA_ROWS = {
  'zh-CN': '会话标题自动翻译|仅在渲染层翻译英文会话标题（默认关闭），不修改底层会话数据，自动跳过时间戳/文件名/路径，关闭后立即无损还原原文。|一键诊断|正在诊断…|① 守护桥接|在线|离线（后台守护进程未连接）|② 模式与配置|AI 润色|免费机翻|已关闭|渠道配置完整|配置待补全|Base URL 无效|缺少模型 ID|缺少 API Key|③ 代理与连通|连通正常|未探测（思考翻译当前关闭）|未探测（守护桥接离线）|连通异常|直连/无代理|系统代理|④ 排查指引|各项链路正常，展开英文思考块即可看到译文。|请先在终端运行下方自检命令确认守护进程在线，必要时通过已修补的快捷方式重启一次 Antigravity。|上游鉴权失败，请检查 API Key 是否正确、额度是否充足或是否具备目标模型权限。|上游或代理连接超时/不可达，请切换「自动检测 / 自定义 / 直连」并确认本地代理端口已放行。|请先完善 AI 渠道的 Base URL、模型 ID 与 API Key（本地 Ollama 可免密），或切至免费机翻。|若问题持续，请运行下方状态检查命令核验安装与守护状态，或重开 Antigravity 生效。|复制命令|已复制 ✓|当前会话或所选模型未向界面输出可展开的思考正文（仅显示状态耗时），因此无思考正文可译；工具步骤摘要与会话标题翻译仍正常工作。',
  'zh-TW': '工作階段標題自動翻譯|僅在渲染層翻譯英文工作階段標題（預設關閉），不修改底層工作階段資料，自動略過時間戳/檔名/路徑，關閉後立即無損還原原文。|一鍵診斷|正在診斷…|① 守護橋接|線上|離線（背景守護行程未連線）|② 模式與設定|AI 潤飾|免費機翻|已關閉|管道設定完整|設定待補全|Base URL 無效|缺少模型 ID|缺少 API Key|③ 代理與連通|連線正常|未偵測（思考翻譯目前關閉）|未偵測（守護橋接離線）|連線異常|直連/無代理|系統代理|④ 排查指引|各項鏈路正常，展開英文思考區塊即可查看譯文。|請先在終端執行下方自檢指令確認守護行程在線，必要時透過已修補捷徑重開 Antigravity。|上游驗證失敗，請檢查 API Key 是否正確、額度充足或具備目標模型權限。|上游或代理連線逾時/不可達，請切換「自動偵測 / 自訂 / 直連」並確認本機代理埠已開啟。|請先補齊 AI 管道的 Base URL、模型 ID 與 API Key（本機 Ollama 可免密），或改用免費機翻。|若問題持續，請執行下方狀態檢查指令確認安裝與守護狀態，或重新啟動 Antigravity。|複製指令|已複製 ✓|目前工作階段或所選模型未向介面輸出可展開的思考正文（僅顯示狀態耗時），因此無思考正文可譯；工具步驟摘要與工作階段標題翻譯仍正常運作。',
  en: 'Auto-Translate Conversation Titles|Translates English conversation titles in the render layer only (off by default); never modifies underlying session data, skips timestamps/paths/filenames, and restores raw titles when off.|Diagnose|Diagnosing…|1. Daemon Bridge|Online|Offline (daemon disconnected)|2. Mode & Profile|AI Polish|Machine|Off|Profile ready|Incomplete config|Invalid Base URL|Missing Model ID|Missing API Key|3. Proxy & Connectivity|Connected|Skipped (translator off)|Unavailable (bridge offline)|Unreachable|Direct / No proxy|OS Proxy|4. Troubleshooting|All checks passed. Expand an English thought block to see translation.|Run the status command below in a terminal to verify the daemon, then relaunch Antigravity via its patched shortcut.|Upstream authentication failed. Check your API key, quota, and model permissions.|Upstream or proxy timed out / unreachable. Switch Auto / Custom / Direct proxy mode and verify your local proxy port.|Fill in a valid Base URL, Model ID, and API Key (local Ollama can omit key), or switch to free Machine Translation.|Run the status command below to inspect installation & daemon health, or restart Antigravity.|Copy|Copied ✓|This conversation or selected model does not output expandable thought body text to the UI (only status/duration is shown), so there is no thought body to translate; tool step summary and conversation title translation still work normally.',
  ja: '会話タイトルの自動翻訳|描画層のみで英語の会話タイトルを翻訳します（初期設定オフ）。会話データ本体は変更せず、時刻・ファイル名・パスを除外し、オフ時に原文へ即時復元します。|ワンクリック診断|診断中…|① デーモン接続|オンライン|オフライン（デーモン未接続）|② モードと設定|AI 翻訳|無料機械翻訳|オフ|設定完了|設定不足|Base URL 無効|モデル ID 未入力|API キー未入力|③ プロキシと接続性|接続正常|未検証（翻訳オフ）|検証不可（デーモン未接続）|接続異常|直接接続/プロキシなし|OS プロキシ|④ 対処ガイド|すべての診断が正常です。英語の思考ブロックを展開すると訳文が表示されます。|下の状態確認コマンドを端末で実行してデーモンを確認し、パッチ済みショートカットから Antigravity を再起動してください。|認証に失敗しました。API キー・残高・モデル権限を確認してください。|プロキシまたは上流接続がタイムアウト/到達不能です。「自動検出 / カスタム / 直接接続」を切り替えて確認してください。|有効な Base URL・モデル ID・API キー（ローカル Ollama は空欄可）を入力するか、無料機械翻訳へ切り替えてください。|問題が続く場合は下の状態確認コマンドを実行するか、Antigravity を再起動してください。|コピー|コピー済 ✓|現在の会話または選択中のモデルは展開可能な思考本文を画面に出力していないため（状態と所要時間のみ表示）、翻訳対象の思考本文がありません。ツール手順の要約と会話タイトルの翻訳は引き続き正常に動作します。',
  ko: '대화 제목 자동 번역|렌더링 계층에서만 영어 대화 제목을 번역합니다(기본 꺼짐). 원본 세션 데이터를 변경하지 않으며, 타임스탬프·파일명·경로를 건너뛰고 끄면 즉시 복원합니다.|진단|진단 중…|1. 데몬 브리지|온라인|오프라인(데몬 연결 끊김)|2. 모드 및 설정|AI 다듬기|기계 번역|꺼짐|프로필 준비됨|설정 미완료|잘못된 Base URL|모델 ID 누락|API 키 누락|3. 프록시 및 연결|연결됨|건너뜀(번역 꺼짐)|확인 불가(브리지 오프라인)|연결 불가|직접 연결 / 프록시 없음|OS 프록시|4. 문제 해결|모든 검사를 통과했습니다. 영어 사고 블록을 펼치면 번역이 표시됩니다.|터미널에서 아래 상태 확인 명령을 실행해 데몬을 확인한 뒤 패치된 바로가기로 Antigravity를 재시작하세요.|상위 인증에 실패했습니다. API 키, 할당량 및 모델 권한을 확인하세요.|상위/프록시 연결 시간이 초과되었거나 도달할 수 없습니다. 자동/사용자/직접 프록시 모드를 전환하고 포트를 확인하세요.|유효한 Base URL, 모델 ID, API 키를 입력하거나 무료 기계 번역 모드로 전환하세요.|아래 상태 명령으로 설치 및 데몬 상태를 확인하거나 Antigravity를 재시작하세요.|복사|복사됨 ✓|현재 대화 또는 선택한 모델이 UI에 펼칠 수 있는 사고 본문을 출력하지 않아(상태 및 소요 시간만 표시) 번역할 사고 본문이 없습니다. 도구 단계 요약과 대화 제목 번역은 계속 정상 작동합니다.',
  es: 'Traducir títulos automáticamente|Traduce títulos en inglés solo en la capa de vista (desactivado por defecto); nunca altera los datos de sesión y restaura el texto original al apagar.|Diagnosticar|Diagnosticando…|1. Puente del demonio|En línea|Desconectado|2. Modo y config.|Pulido IA|Automática|Desactivado|Perfil listo|Config. incompleta|Base URL inválida|Falta ID de modelo|Falta clave API|3. Proxy y conexión|Conectado|Omitido (traductor apagado)|No disponible (puente offline)|Inaccesible|Directo / Sin proxy|Proxy del SO|4. Solución|Todas las comprobaciones correctas. Expande un bloque de pensamiento en inglés para ver la traducción.|Ejecuta el comando de estado en una terminal para verificar el demonio y reinicia Antigravity.|Error de autenticación. Revisa tu clave API, cuota y permisos del modelo.|Tiempo de espera o proxy inaccesible. Cambia entre Auto / Personalizado / Directo y verifica el puerto.|Completa una Base URL, ID de modelo y clave API válidos o cambia al modo automático gratuito.|Ejecuta el comando de estado para verificar la instalación o reinicia Antigravity.|Copiar|Copiado ✓|Esta conversación o el modelo seleccionado no muestra texto desplegable de pensamiento en la interfaz (solo estado y duración), por lo que no hay texto de pensamiento para traducir; la traducción de resúmenes de herramientas y títulos sigue funcionando normalmente.',
  fr: 'Traduction auto des titres|Traduit les titres anglais uniquement à l’affichage (désactivé par défaut) ; ne modifie jamais les données de session et restaure l’original à l’arrêt.|Diagnostiquer|Diagnostic…|1. Pont démon|En ligne|Hors ligne (démon déconnecté)|2. Mode et config.|Affinage IA|Automatique|Désactivé|Profil prêt|Config. incomplète|Base URL invalide|ID de modèle manquant|Clé API manquante|3. Proxy et réseau|Connecté|Ignoré (traducteur coupé)|Indisponible (pont hors ligne)|Inaccessible|Direct / Sans proxy|Proxy OS|4. Dépannage|Tous les tests ont réussi. Dépliez un bloc de réflexion en anglais pour voir la traduction.|Exécutez la commande d’état ci-dessous dans un terminal pour vérifier le démon, puis relancez Antigravity.|Échec d’authentification. Vérifiez votre clé API, votre quota et les droits du modèle.|Délai dépassé ou proxy inaccessible. Basculez Auto / Personnalisé / Direct et vérifiez votre port.|Renseignez Base URL, ID de modèle et clé API valides, ou passez en mode automatique gratuit.|Exécutez la commande d’état pour vérifier l’installation ou redémarrez Antigravity.|Copier|Copié ✓|Cette conversation ou le modèle sélectionné n’affiche pas de texte de réflexion dépliable dans l’interface (seuls l’état et la durée apparaissent) ; il n’y a donc aucun texte de réflexion à traduire. La traduction des résumés d’outils et des titres continue de fonctionner normalement.',
  de: 'Gesprächstitel automatisch übersetzen|Übersetzt englische Titel nur in der Darstellung (standardmäßig aus); verändert keine Sitzungsdaten und stellt Originale beim Ausschalten wieder her.|Diagnose|Diagnose läuft…|1. Daemon-Bridge|Online|Offline (Daemon getrennt)|2. Modus & Config|KI-Feinschliff|Maschinell|Aus|Profil bereit|Unvollständig|Ungültige Base URL|Modell-ID fehlt|API-Schlüssel fehlt|3. Proxy & Verbindung|Verbunden|Übersprungen (Übersetzer aus)|Nicht verfügbar (Bridge offline)|Nicht erreichbar|Direkt / Kein Proxy|OS-Proxy|4. Fehlerbehebung|Alle Prüfungen bestanden. Englischen Denkblock aufklappen, um Übersetzungen zu sehen.|Führe den Statusbefehl unten im Terminal aus und starte Antigravity über die gepatchte Verknüpfung neu.|Upstream-Auth fehlgeschlagen. API-Schlüssel, Kontingent und Modellrechte prüfen.|Timeout oder Proxy nicht erreichbar. Auto / Benutzerdef. / Direkt wechseln und Port prüfen.|Gültige Base URL, Modell-ID und API-Schlüssel ergänzen oder auf kostenlose MT wechseln.|Statusbefehl zur Prüfung der Installation ausführen oder Antigravity neu starten.|Kopieren|Kopiert ✓|Diese Unterhaltung oder das gewählte Modell gibt keinen aufklappbaren Denktext in der Oberfläche aus (nur Status/Dauer sichtbar), sodass kein Denktext zum Übersetzen vorliegt; die Übersetzung von Tool-Schritt-Zusammenfassungen und Gesprächstiteln funktioniert weiterhin normal.',
  tr: 'Sohbet Başlıklarını Otomatik Çevir|İngilizce sohbet başlıklarını yalnızca görünüm katmanında çevirir (varsayılan kapalı); oturum verilerini değiştirmez, zaman damgası/yol/dosya adlarını atlar ve kapatıldığında aslına döndürür.|Tanıla|Tanılanıyor…|1. Arka Plan Köprüsü|Çevrimiçi|Çevrimdışı (servis bağlı değil)|2. Mod ve Profil|YZ İyileştirme|Makine|Kapalı|Profil hazır|Eksik yapılandırma|Geçersiz Base URL|Model ID eksik|API Anahtarı eksik|3. Proxy ve Bağlantı|Bağlı|Atlandı (çevirmen kapalı)|Kullanılamıyor (köprü çevrimdışı)|Erişilemiyor|Doğrudan / Proxy yok|Sistem Proxy|4. Sorun Giderme|Tüm kontroller geçti. Çeviriyi görmek için İngilizce bir düşünce bloğunu genişletin.|Arka plan servisini doğrulamak için aşağıdaki durum komutunu terminalde çalıştırın, ardından yamalı kısayoldan Antigravity’yi yeniden başlatın.|Üst akış kimlik doğrulaması başarısız. API anahtarını, kotanızı ve model izinlerini kontrol edin.|Üst akış veya proxy zaman aşımına uğradı / erişilemiyor. Oto / Özel / Doğrudan proxy modunu değiştirip yerel proxy portunu doğrulayın.|Geçerli bir Base URL, Model ID ve API Anahtarı girin (yerel Ollama anahtar gerektirmeyebilir) veya ücretsiz Makine Çevirisi’ne geçin.|Kurulum ve servis durumunu incelemek için aşağıdaki durum komutunu çalıştırın veya Antigravity’yi yeniden başlatın.|Kopyala|Kopyalandı ✓|Bu sohbet veya seçili model arayüze genişletilebilir düşünce metni çıktısı vermediğinden (yalnızca durum/süre görünür) çevrilecek düşünce metni yoktur; araç adımı özetleri ve sohbet başlığı çevirisi normal şekilde çalışmaya devam eder.',
  vi: 'Tự dịch tiêu đề hội thoại|Chỉ dịch tiêu đề tiếng Anh ở tầng hiển thị (tắt mặc định); không sửa dữ liệu phiên, bỏ qua timestamp/đường dẫn/tên tệp và khôi phục gốc khi tắt.|Chẩn đoán|Đang chẩn đoán…|1. Daemon Bridge|Trực tuyến|Ngoại tuyến (ngắt kết nối daemon)|2. Chế độ & Hồ sơ|Trau chuốt AI|Dịch máy|Tắt|Hồ sơ sẵn sàng|Cấu hình thiếu|Base URL không hợp lệ|Thiếu Model ID|Thiếu API Key|3. Proxy & Kết nối|Đã kết nối|Bỏ qua (dịch đang tắt)|Không khả dụng (bridge ngoại tuyến)|Không thể kết nối|Trực tiếp / Không proxy|Proxy hệ điều hành|4. Khắc phục|Mọi kiểm tra đều đạt. Mở rộng khối suy luận tiếng Anh để xem bản dịch.|Chạy lệnh kiểm tra bên dưới trong terminal để xác minh daemon, rồi mở lại Antigravity qua lối tắt đã vá.|Xác thực upstream thất bại. Kiểm tra API key, quota và quyền mô hình.|Upstream hoặc proxy hết giờ / không kết nối được. Đổi chế độ Tự động / Tùy chỉnh / Trực tiếp và kiểm tra cổng proxy cục bộ.|Điền Base URL, Model ID và API Key hợp lệ (Ollama cục bộ có thể bỏ trống key), hoặc chuyển sang Dịch máy miễn phí.|Chạy lệnh trạng thái bên dưới để kiểm tra cài đặt & daemon, hoặc khởi động lại Antigravity.|Sao chép|Đã chép ✓|Hội thoại này hoặc mô hình đang chọn không xuất nội dung suy luận mở rộng lên giao diện (chỉ hiện trạng thái/thời lượng), nên không có nội dung suy luận để dịch; dịch tóm tắt bước công cụ và tiêu đề vẫn hoạt động bình thường.',
  'pt-BR': 'Traduzir títulos automaticamente|Traduz títulos em inglês apenas na exibição (desativado por padrão); nunca altera dados da sessão, ignora timestamps/caminhos e restaura ao desligar.|Diagnosticar|Diagnosticando…|1. Ponte do Daemon|Online|Offline (daemon desconectado)|2. Modo e Perfil|Refinamento IA|Automática|Desativado|Perfil pronto|Config. incompleta|Base URL inválida|Model ID ausente|Chave de API ausente|3. Proxy e Conexão|Conectado|Ignorado (tradutor desligado)|Indisponível (ponte offline)|Inacessível|Direto / Sem proxy|Proxy do SO|4. Solução de problemas|Todas as verificações passaram. Expanda um bloco de pensamento em inglês para ver a tradução.|Execute o comando de status abaixo no terminal para verificar o daemon e reinicie o Antigravity pelo atalho corrigido.|Falha na autenticação upstream. Verifique sua chave de API, cota e permissões do modelo.|Tempo esgotado ou proxy inacessível. Alterne entre Auto / Personalizado / Direto e verifique a porta local.|Preencha Base URL, Model ID e Chave de API válidos (Ollama local pode dispensar chave) ou mude para Tradução Automática gratuita.|Execute o comando de status abaixo para verificar a instalação e o daemon, ou reinicie o Antigravity.|Copiar|Copiado ✓|Esta conversa ou modelo não exibe texto de pensamento expansível na interface (apenas status/duração), portanto não há pensamento para traduzir; a tradução de resumos de ferramentas e títulos continua funcionando normalmente.',
 };
 for (const [lk, row] of Object.entries(EXTRA_ROWS)) {
  if (!WORKBENCH_I18N[lk]) continue;
  const vals = row.split('|');
  for (let i = 0; i < EXTRA_KEYS.length; i++) WORKBENCH_I18N[lk][EXTRA_KEYS[i]] = vals[i];
 }

 function normalizeLangCode(raw) {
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
  if (/^pt(?:-br)?\b/.test(s) || s === 'portuguese' || s === 'português' || s === 'portugues') return 'pt-BR';
  if (/^en\b/.test(s) || s === 'english') return 'en';
  return '';
 }

 function isLocalKeylessUrl(rawUrl) {
  const raw = String(rawUrl || '').trim();
  if (!raw) return false;
  const withProto = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) ? raw : 'http://' + raw;
  try {
   const u = new URL(withProto);
   const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
   if (
    !host ||
    host === '0.0.0.0' ||
    host === '100.100.100.200' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host === 'instance-data' ||
    /^fd00:ec2::254$/i.test(host) ||
    /^169\.254(?:\.\d{1,3}){2}$/.test(host)
   ) {
    return false;
   }
   if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '::1' ||
    host === 'host.docker.internal' ||
    host === 'gateway.docker.internal'
   ) {
    return true;
   }
   if (/^127(?:\.\d{1,3}){3}$/.test(host)) return true;
   if (/^10(?:\.\d{1,3}){3}$/.test(host)) return true;
   if (/^192\.168(?:\.\d{1,3}){2}$/.test(host)) return true;
   if (/^172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2}$/.test(host)) return true;
   if (/^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])(?:\.\d{1,3}){2}$/.test(host)) return true;
   if (/^(?:fc|fd|fe80:)/i.test(host)) return true;
   if (/\.(?:local|lan|internal|home|arpa)$/i.test(host)) return true;
   if (!host.includes('.') && !host.includes(':')) return true;
   return false;
  } catch {
   return false;
  }
 }

 function validateCustomProxyInput(rawProxy, savedMaskedProxy = '') {
  const rawStr = String(rawProxy || '');
  if (/[\r\n\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(rawStr)) {
   return { ok: false, empty: false, reason: 'control-chars' };
  }
  const s = rawStr.trim();
  if (!s) return { ok: true, empty: true, savedAuth: false };
  if (s.includes('••••')) {
   if (savedMaskedProxy && s === savedMaskedProxy) {
    return { ok: true, empty: false, savedAuth: true };
   }
   return { ok: false, empty: false, reason: 'invalid-mask' };
  }
  if (/[\u0000-\u001f\u007f]/.test(s)) {
   return { ok: false, empty: false, reason: 'control-chars' };
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) {
   if (!/^(?:https?|socks5h?):\/\//i.test(s)) {
    return { ok: false, empty: false, reason: 'unsupported-protocol' };
   }
  } else if (s.includes('=') || /^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d+$)/.test(s)) {
   return { ok: false, empty: false, reason: 'invalid-format' };
  }
  const withScheme = /^(?:https?|socks5h?):\/\//i.test(s) ? s : `http://${s}`;
  try {
   const u = new URL(withScheme);
   if (!['http:', 'https:', 'socks5:', 'socks5h:'].includes(u.protocol)) {
    return { ok: false, empty: false, reason: 'unsupported-protocol' };
   }
   const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
   if (
    !host ||
    /[\u0000-\u001f\u007f\s=@/?#]/.test(host) ||
    host === '0.0.0.0' ||
    host === '100.100.100.200' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host === 'instance-data' ||
    /^fd00:ec2::254$/i.test(host) ||
    /^169\.254(?:\.\d{1,3}){2}$/.test(host)
   ) {
    return { ok: false, empty: false, reason: 'invalid-host' };
   }
   if (u.port) {
    if (!/^\d{1,5}$/.test(u.port)) return { ok: false, empty: false, reason: 'invalid-port' };
    const p = Number(u.port);
    if (!Number.isInteger(p) || p < 1 || p > 65535) return { ok: false, empty: false, reason: 'invalid-port' };
   }
   let user = '';
   let pass = '';
   try { user = decodeURIComponent(u.username || ''); } catch { user = u.username || ''; }
   try { pass = decodeURIComponent(u.password || ''); } catch { pass = u.password || ''; }
   if (/[\u0000-\u001f\u007f]/.test(user) || /[\u0000-\u001f\u007f]/.test(pass)) {
    return { ok: false, empty: false, reason: 'control-chars' };
   }
   return { ok: true, empty: false, savedAuth: false, protocol: u.protocol };
  } catch {
   return { ok: false, empty: false, reason: 'invalid-url' };
  }
 }

 function applyNoTranslateAttrs(el) {
  if (!el || !el.setAttribute) return el;
  el.setAttribute('data-ag-no-i18n', '');
  for (const s of 'translate=no,data-no-translate=true,data-ag-localization-skip=true,data-agy-no-translate=true,data-antigravity-zh-skip=1,data-agi18n-ignore=true'.split(',')) {
   const p = s.split('=');
   el.setAttribute(p[0], p[1]);
  }
  return el;
 }

 function setToggleAttr(el, name, on) {
  if (!el) return;
  if (typeof el.toggleAttribute === 'function') {
   el.toggleAttribute(name, Boolean(on));
  } else if (on) {
   el.setAttribute(name, '');
  } else {
   el.removeAttribute(name);
  }
 }

 // @host-compat: 只读检测当前对话是否存在回复/工具节点但无 thinking-collapsible-trigger（Issue #184）
 function probeConvThoughtBodyState(doc) {
  const empty = { hasConv: false, hasActivity: false, triggerCount: 0, noThoughtBody: false };
  if (!doc || typeof doc.querySelector !== 'function') return empty;
  try {
   const conv = doc.querySelector('[data-testid="conversation-view"]');
   if (!conv || typeof conv.querySelector !== 'function') return empty;
   const hasActivity = Boolean(
    conv.querySelector('[data-testid="agent-response"], [data-testid="worked-for-collapsible"], [data-testid="tool-group-collapsible"]')
   );
   if (!hasActivity) return { hasConv: true, hasActivity: false, triggerCount: 0, noThoughtBody: false };
   const triggers =
    typeof conv.querySelectorAll === 'function'
     ? conv.querySelectorAll('button[data-testid="thinking-collapsible-trigger"]')
     : null;
   const triggerCount = triggers
    ? triggers.length
    : conv.querySelector('button[data-testid="thinking-collapsible-trigger"]')
    ? 1
    : 0;
   return { hasConv: true, hasActivity: true, triggerCount, noThoughtBody: triggerCount === 0 };
  } catch (_) {
   return empty;
  }
 }

 function resolveThoughtApi() {
  if (typeof window !== 'undefined' && window.__agPrismThought) return window.__agPrismThought;
  return G.__agPrismThought || null;
 }

 function resolveHostPrism() {
  if (typeof window !== 'undefined' && window.__agPrism) return window.__agPrism;
  return G.__agPrism || null;
 }

 function hasThoughtBridge() {
  const br =
   (typeof window !== 'undefined' && window.__agPrismThoughtBridge) || G.__agPrismThoughtBridge || null;
  return Boolean(br && typeof br === 'object');
 }

 // Strictly prioritize `__agPrismThoughtBridge` over raw V8 CDP binding `__agPrismThoughtCall(jsonStr) -> void`!
 function resolveThoughtRpcCall() {
  const br =
   (typeof window !== 'undefined' && window.__agPrismThoughtBridge) || G.__agPrismThoughtBridge || null;
  if (br) {
   return (payload) => {
    const act = payload && payload.action;
    if (act === 'cache-stats' && typeof br.cacheStats === 'function') return br.cacheStats();
    if (act === 'clear-cache' && typeof br.clearCache === 'function') return br.clearCache();
    if (act === 'cancel-translate' && typeof br.cancelTranslate === 'function') return br.cancelTranslate(payload);
    if (typeof br.call === 'function') return br.call(payload);
    return Promise.resolve({ ok: false, offline: true });
   };
  }
  const rawFn =
   (typeof window !== 'undefined' && typeof window.__agPrismThoughtCall === 'function' && window.__agPrismThoughtCall) ||
   (typeof G.__agPrismThoughtCall === 'function' && G.__agPrismThoughtCall) ||
   null;
  if (rawFn) {
   return (payload) => {
    const ret = rawFn(payload);
    return ret && typeof ret.then === 'function' ? ret : Promise.resolve({ ok: false, offline: true });
   };
  }
  return null;
 }

 function resolveWorkbenchLang(doc, explicitLang, getLangFn, isZhFn) {
  if (typeof getLangFn === 'function') {
   const fromFn = normalizeLangCode(getLangFn());
   if (fromFn) return fromFn;
  }
  const fromProp = normalizeLangCode(explicitLang);
  if (fromProp) return fromProp;
  try {
   const docEl = doc && doc.documentElement;
   if (docEl && docEl.getAttribute) {
    const csLang = normalizeLangCode(docEl.getAttribute('data-ag-cs-lang'));
    if (csLang) return csLang;
    const prismLang = normalizeLangCode(docEl.getAttribute('data-ag-prism-lang'));
    if (prismLang) return prismLang;
   }
   const hostLang = normalizeLangCode(resolveHostPrism()?.getState?.()?.cfg?.language);
   if (hostLang) return hostLang;
   const navObj = G && 'navigator' in G ? G.navigator : (typeof navigator !== 'undefined' ? navigator : null);
   const navLang = normalizeLangCode(navObj?.language || '');
   if (navLang) return navLang;
  } catch (_) {}
  if (typeof isZhFn === 'function') {
   return isZhFn() ? 'zh-CN' : 'en';
  }
  return 'en';
 }

 function createThoughtAiConfigBox({
  mkEl,
  btnClass,
  ui = {},
  lang,
  getLang,
  isZh,
  getMode,
  hideViewBar,
  runGuardedMut,
 }) {
  const doc = typeof document !== 'undefined' ? document : G.document || null;
  if (!doc) {
   return {
    box: null,
    onModeSwitched() {},
    onViewSwitched() {},
    onLanguageChanged() {},
    ensureLoaded() {},
    reloadConfig() {
     return Promise.resolve({ ok: false });
    },
   };
  }

  const guard = typeof runGuardedMut === 'function' ? runGuardedMut : (fn) => fn();
  const modeFn = typeof getMode === 'function' ? getMode : () => 'ai';
  let currentExplicitLang = lang || '';

  const getPack = () => {
   const code = resolveWorkbenchLang(doc, currentExplicitLang, getLang, isZh);
   return WORKBENCH_I18N[code] || WORKBENCH_I18N.en;
  };

  const css = (el, s) => {
   if (el?.style) Object.assign(el.style, s);
   return el;
  };
  const setVis = (el, show, disp = '') => {
   el.hidden = !show;
   if (el.style) el.style.display = show ? disp : 'none';
  };
  const mkBtn = (cls, tid, text) => {
   const b = doc.createElement('button');
   b.type = 'button';
   b.className = cls;
   if (tid) b.setAttribute('data-testid', tid);
   if (text !== undefined) b.textContent = text;
   return b;
  };

  const box = mkEl('div', 'ag-cs-thought-cfg-box');
  box.setAttribute('data-testid', 'prism-thought-ai-config');
  applyNoTranslateAttrs(box);
  box.hidden = modeFn() !== 'ai';

  const sharedMountSlot = css(mkEl('div', ''), { display: 'flex', flexDirection: 'column', gap: '10px' });
  box.appendChild(sharedMountSlot);

  const hostCfgView = resolveHostPrism()?.getState?.()?.cfg?.thoughtView;
  const initialApi = resolveThoughtApi();
  const initialViewMode =
   hostCfgView === 'bilingual' || hostCfgView === 'immersive'
    ? hostCfgView
    : initialApi && typeof initialApi.getViewMode === 'function'
    ? initialApi.getViewMode()
    : 'immersive';

  const initialPack = getPack();
  const state = {
   loaded: false,
   busy: false,
   viewMode: initialViewMode === 'bilingual' ? 'bilingual' : 'immersive',
   stylePreset: 'technical',
   customPrompt: '',
   proxyMode: 'auto',
   customProxyUrl: '',
   savedMaskedProxy: '',
   hasProxyCredentials: false,
   translateToolSummaries: false,
   translateTitles: false,
   dirtyToolSum: false,
   dirtyTitles: false,
   dirtyStyle: false,
   diagnosing: false,
   lastDiag: null,
   cacheCount: 0,
   cacheDetailText: '',
   activeProfileId: 'default',
   profiles: [
    {
     id: 'default',
     name: initialPack.defaultProfName,
     baseUrl: 'https://api.openai.com/v1',
     model: 'gpt-4o-mini',
     hasApiKey: false,
     maskedKey: '',
     draftKey: '',
    },
   ],
   fetchedModels: [],
  };
  let loadConfigPromise = null;
  let styleSaving = false, pendingStyle = null, styleSynced = false, styleEpoch = 0;
  const normStyle = (r) => { const m = r === 'tech' ? 'technical' : r; return ['technical', 'concise', 'custom'].includes(m) ? m : null; };

  // -1) Usage Hint, Background Bridge Status Banner & One-Click Diagnostics Strip
  const usageBanner = css(mkEl('div', 'ag-cs-thought-hint'), {
   display: 'flex', flexDirection: 'column', gap: '6px', padding: '7px 10px',
   borderRadius: 'var(--ag-cs-r-md, 8px)',
   border: '1px solid var(--ag-cs-border-1, rgba(128, 128, 128, 0.22))',
   background: 'var(--ag-cs-pill-bg, rgba(128, 128, 128, 0.06))',
  });
  usageBanner.setAttribute('data-testid', 'thought-usage-banner');
  applyNoTranslateAttrs(usageBanner);
  const usageTopRow = css(mkEl('div', 'ag-cs-thought-bar'), { alignItems: 'flex-start', gap: '8px' });
  const usageHintEl = mkEl('p', 'ag-cs-thought-hint');
  usageHintEl.setAttribute('data-testid', 'thought-usage-hint');
  usageHintEl.textContent = ui.thoughtUsageHint || initialPack.usageHint;

  const diagBtn = css(mkBtn('ag-cs-thought-btn', 'thought-diagnose-btn', ui.thoughtDiagBtn || initialPack.diagBtn), { flexShrink: '0' });
  usageTopRow.appendChild(usageHintEl);
  usageTopRow.appendChild(diagBtn);

  const bridgeWarnEl = css(mkEl('p', 'ag-cs-thought-hint'), { color: 'var(--warning, #D97706)', fontWeight: '500', opacity: '1' });
  bridgeWarnEl.setAttribute('data-testid', 'thought-bridge-warning');
  bridgeWarnEl.setAttribute('role', 'status');

  const noThoughtNoticeEl = css(mkEl('p', 'ag-cs-thought-hint'), { color: 'var(--warning, #D97706)', fontWeight: '500', opacity: '0.95' });
  noThoughtNoticeEl.setAttribute('data-testid', 'thought-no-body-notice');
  noThoughtNoticeEl.setAttribute('role', 'status');
  setVis(noThoughtNoticeEl, false);

  const diagPanel = css(mkEl('div', 'ag-cs-thought-diag-panel'), {
   display: 'none', flexDirection: 'column', gap: '4px', paddingTop: '6px',
   borderTop: '1px solid var(--ag-cs-border-1, rgba(128, 128, 128, 0.18))', fontSize: '11.5px',
  });
  diagPanel.setAttribute('data-testid', 'thought-diagnose-panel');
  diagPanel.setAttribute('role', 'status');
  applyNoTranslateAttrs(diagPanel);
  diagPanel.hidden = true;

  const mkDiagRow = (tid) => {
   const row = css(mkEl('div', 'ag-cs-thought-diag-item'), {
    display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', lineHeight: '1.45',
   });
   row.setAttribute('data-testid', tid);
   row.setAttribute('data-state', 'idle');
   const lbl = css(doc.createElement('span'), { fontWeight: '600', opacity: '0.88' });
   const val = doc.createElement('span');
   row.appendChild(lbl);
   row.appendChild(val);
   diagPanel.appendChild(row);
   return { row, lbl, val };
  };

  const diagBridgeRow = mkDiagRow('thought-diag-bridge');
  const diagProfileRow = mkDiagRow('thought-diag-profile');
  const diagConnRow = mkDiagRow('thought-diag-connectivity');
  const diagRemedyRow = mkDiagRow('thought-diag-remedy');

  const diagCmdWrap = css(mkEl('div', 'ag-cs-thought-diag-cmd-row'), {
   display: 'none', alignItems: 'center', gap: '6px', marginTop: '2px',
  });
  diagCmdWrap.setAttribute('data-testid', 'thought-diag-cmd-wrap');
  diagCmdWrap.hidden = true;
  const diagCmdCode = css(doc.createElement('code'), {
   fontFamily: 'monospace', fontSize: '11px', padding: '2px 6px', borderRadius: '4px',
   background: 'var(--ag-cs-pill-bg, rgba(128, 128, 128, 0.14))', userSelect: 'all',
  });
  diagCmdCode.setAttribute('data-testid', 'thought-diag-cmd');
  diagCmdCode.textContent = 'node tools/install-plugin.cjs --status';
  const diagCopyBtn = css(mkBtn('ag-cs-thought-btn', 'thought-diag-copy-cmd', initialPack.diagCopyBtn), {
   fontSize: '10.5px', padding: '1px 6px', minHeight: '20px',
  });
  diagCopyBtn.addEventListener('click', (ev) => {
   ev?.stopPropagation?.();
   const cmd = diagCmdCode.textContent || 'node tools/install-plugin.cjs --status';
   const clip = typeof navigator !== 'undefined' && navigator.clipboard ? navigator.clipboard : G.navigator?.clipboard;
   if (clip && typeof clip.writeText === 'function') void Promise.resolve().then(() => clip.writeText(cmd)).catch(() => {});
   guard(() => { diagCopyBtn.textContent = getPack().diagCopied; });
   setTimeout(() => {
    if (diagCopyBtn.isConnected === false) return;
    guard(() => { diagCopyBtn.textContent = getPack().diagCopyBtn; });
   }, 1600);
  });
  diagCmdWrap.appendChild(diagCmdCode);
  diagCmdWrap.appendChild(diagCopyBtn);
  diagPanel.appendChild(diagCmdWrap);

  usageBanner.appendChild(usageTopRow);
  usageBanner.appendChild(bridgeWarnEl);
  usageBanner.appendChild(noThoughtNoticeEl);
  usageBanner.appendChild(diagPanel);
  sharedMountSlot.appendChild(usageBanner);

  const setDiagItemState = (item, kind, labelText, valueText) => {
   item.row.setAttribute('data-state', kind);
   item.lbl.textContent = labelText;
   item.val.textContent = valueText;
   if (item.val.style) {
    item.val.style.color =
     kind === 'ok' ? 'var(--success, #50A37B)' : kind === 'err' ? 'var(--error, #E5534B)' : kind === 'warn' ? 'var(--warning, #D97706)' : '';
   }
  };

  const redactUiDiagText = (raw) =>
   String(raw || '')
    .replace(/([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)[^@\s\x2f\x22\x27<>]+@/gi, '$1***REDACTED***@')
    .replace(
     /(sk-[A-Za-z0-9_\-]{6,}|Bearer\s+[A-Za-z0-9._\-:+/=]{6,}|(?:Proxy-)?Authorization\s*:\s*Basic\s+[A-Za-z0-9+/=]{4,})/gi,
     '***REDACTED***'
    )
    .slice(0, 160);

  const mkDiagFail = (mode, online, reason, err, extra) => ({
   ok: false,
   bridgeOnline: online,
   mode,
   proxyMode: state.proxyMode,
   effectiveProxy: '',
   osProxyDetected: '',
   profileReady: false,
   profileIssues: [],
   connectivity: { ok: false, latencyMs: 0, reason, ...(err ? { error: err } : {}) },
   translateToolSummaries: Boolean(state.translateToolSummaries),
   translateTitles: Boolean(state.translateTitles),
   suggestedCommands: ['node tools/install-plugin.cjs --status'],
   ...extra,
  });

  const renderDiagnostics = () => {
   const pack = getPack();
   guard(() => {
    diagBtn.textContent = state.diagnosing ? pack.diagRunning : ui.thoughtDiagBtn || pack.diagBtn;
    diagBtn.disabled = Boolean(state.diagnosing);
    diagCopyBtn.textContent = pack.diagCopyBtn;
    const d = state.lastDiag;
    if (!d) {
     setVis(diagPanel, false, 'flex');
     return;
    }
    setVis(diagPanel, true, 'flex');

    const bridgeOnline = d.bridgeOnline === true;
    setDiagItemState(diagBridgeRow, bridgeOnline ? 'ok' : 'err', pack.diagBridgeLbl, bridgeOnline ? `✓ ${pack.diagBridgeOnline}` : `✕ ${pack.diagBridgeOffline}`);

    const modeName = d.mode === 'ai' ? pack.diagModeAi : d.mode === 'machine' ? pack.diagModeMachine : pack.diagModeOff;
    const issueLabels = Array.isArray(d.profileIssues)
     ? d.profileIssues.map((code) => (code === 'invalid_base_url' ? pack.diagIssueUrl : code === 'missing_model' ? pack.diagIssueModel : code === 'missing_api_key' ? pack.diagIssueKey : code))
     : [];
    const profileOk = d.mode === 'ai' ? Boolean(d.profileReady) : d.mode !== 'off';
    const profileText = d.mode === 'ai' ? `${modeName} · ${d.profileReady ? `✓ ${pack.diagProfileOk}` : `✕ ${pack.diagProfileMissing} (${issueLabels.join(', ')})`}` : modeName;
    setDiagItemState(diagProfileRow, d.mode === 'off' ? 'warn' : profileOk ? 'ok' : 'err', pack.diagProfileLbl, profileText);

    const conn = d.connectivity || {};
    const proxyParts = [];
    if (d.proxyMode) proxyParts.push(d.proxyMode);
    proxyParts.push(d.effectiveProxy ? redactUiDiagText(d.effectiveProxy) : pack.diagProxyNone);
    if (d.osProxyDetected && d.osProxyDetected !== d.effectiveProxy) proxyParts.push(`${pack.diagProxyOs}: ${redactUiDiagText(d.osProxyDetected)}`);
    const proxyPrefix = proxyParts.length ? `[${proxyParts.join(' · ')}] ` : '';
    let connKind = 'idle';
    let connVal = '';
    if (!bridgeOnline) {
     connKind = 'err';
     connVal = `✕ ${pack.diagConnOffline}`;
    } else if (conn.skipped) {
     connKind = 'warn';
     connVal = `${proxyPrefix}${pack.diagConnSkipped}`;
    } else if (conn.ok) {
     connKind = 'ok';
     const ms = Number.isFinite(conn.latencyMs) ? ` · ${conn.latencyMs}ms` : '';
     connVal = `${proxyPrefix}✓ ${pack.diagConnOk}${ms}`;
    } else {
     connKind = 'err';
     const detail = conn.error ? ` (${redactUiDiagText(conn.error)})` : conn.reason ? ` (${conn.reason})` : '';
     connVal = `${proxyPrefix}✕ ${pack.diagConnFail}${detail}`;
    }
    setDiagItemState(diagConnRow, connKind, pack.diagConnLbl, connVal);

    const noThoughtBody = d.thoughtBodyProbe ? Boolean(d.thoughtBodyProbe.noThoughtBody) : probeConvThoughtBodyState(doc).noThoughtBody;
    diagPanel.setAttribute('data-thought-body-missing', noThoughtBody ? '1' : '0');
    const hasIssue = !bridgeOnline || d.mode === 'off' || (d.mode === 'ai' && !d.profileReady) || (conn && !conn.ok);
    let remedyMsg = noThoughtBody ? pack.noThoughtBodyHint : pack.diagHealthy;
    if (!bridgeOnline) remedyMsg = pack.diagRemedyOffline;
    else if (d.mode === 'ai' && !d.profileReady) remedyMsg = pack.diagRemedyProfile;
    else if (conn && !conn.ok && conn.reason === 'auth_error') remedyMsg = pack.diagRemedyAuth;
    else if (conn && !conn.ok && ['timeout', 'proxy_error', 'network_error', 'invalid_proxy'].includes(conn.reason)) remedyMsg = pack.diagRemedyProxy;
    else if (hasIssue) remedyMsg = pack.diagRemedyGeneral;
    setDiagItemState(diagRemedyRow, hasIssue || noThoughtBody ? 'warn' : 'ok', pack.diagRemedyLbl, remedyMsg);

    const cmdText = Array.isArray(d.suggestedCommands) && d.suggestedCommands[0] ? String(d.suggestedCommands[0]) : 'node tools/install-plugin.cjs --status';
    diagCmdCode.textContent = cmdText;
    setVis(diagCmdWrap, hasIssue, 'flex');
   });
  };

  const syncUsageBanner = () => {
   const pack = getPack();
   const offline = !hasThoughtBridge();
   const bodyProbe = probeConvThoughtBodyState(doc);
   guard(() => {
    usageHintEl.textContent = ui.thoughtUsageHint || pack.usageHint;
    usageBanner.setAttribute('data-bridge-state', offline ? 'offline' : 'online');
    usageBanner.setAttribute('data-thought-body-state', bodyProbe.noThoughtBody ? 'missing' : 'available');
    bridgeWarnEl.textContent = offline ? ui.thoughtBridgeOfflineHint || pack.bridgeOfflineHint : '';
    setVis(bridgeWarnEl, offline);
    noThoughtNoticeEl.textContent = bodyProbe.noThoughtBody ? pack.noThoughtBodyHint : '';
    setVis(noThoughtNoticeEl, bodyProbe.noThoughtBody);
   });
   renderDiagnostics();
  };

  const runDiagnostics = () => {
   if (state.diagnosing) return Promise.resolve(state.lastDiag);
   const curMode = modeFn() || 'off';
   const bodyProbe = probeConvThoughtBodyState(doc);
   const bodyMeta = { thoughtBodyMissing: bodyProbe.noThoughtBody, thoughtBodyProbe: bodyProbe };
   if (!hasThoughtBridge()) {
    syncFormIntoProfile();
    const cur = getActiveProfile();
    const issues = [];
    if (!cur?.baseUrl) issues.push('invalid_base_url');
    if (!cur?.model) issues.push('missing_model');
    if (!cur?.hasApiKey && !cur?.draftKey && !isLocalKeylessUrl(cur?.baseUrl)) issues.push('missing_api_key');
    state.lastDiag = mkDiagFail(curMode, false, 'bridge_offline', '', { profileReady: issues.length === 0, profileIssues: issues, ...bodyMeta });
    syncUsageBanner();
    return Promise.resolve(state.lastDiag);
   }
   state.diagnosing = true;
   renderDiagnostics();
   const waitLoad = () => {
    if (state.loaded) return Promise.resolve();
    let tm = null;
    return Promise.race([
     ensureConfigLoaded().catch(() => {}),
     new Promise((resolve) => { tm = setTimeout(resolve, 1500); }),
    ]).finally(() => { if (tm) clearTimeout(tm); });
   };
   return waitLoad()
    .then(() => {
     const reqPayload = { mode: curMode };
     if (state.loaded) {
      syncFormIntoProfile();
      const cur = getActiveProfile();
      Object.assign(reqPayload, {
       profileId: cur?.id, baseUrl: cur?.baseUrl, model: cur?.model, apiKey: cur?.draftKey || '',
       proxyMode: state.proxyMode, customProxyUrl: state.proxyMode === 'custom' ? String(state.customProxyUrl || '').trim() : '',
      });
     }
     const api = resolveThoughtApi();
     const rpcCall = resolveThoughtRpcCall();
     if (api && typeof api.diagnose === 'function') return api.diagnose(reqPayload);
     if (rpcCall) return rpcCall({ action: 'diagnose', ...reqPayload });
     return { ok: false, offline: true };
    })
    .then((res) => {
     const latestProbe = probeConvThoughtBodyState(doc);
     const latestMeta = { thoughtBodyMissing: latestProbe.noThoughtBody, thoughtBodyProbe: latestProbe };
     state.lastDiag = res && res.ok
      ? { ...res, bridgeOnline: true, ...latestMeta }
      : mkDiagFail(curMode, !res?.offline, res?.offline ? 'bridge_offline' : 'diagnose_failed', redactUiDiagText(res?.error || ''), latestMeta);
     return state.lastDiag;
    })
    .catch((err) => {
     const latestProbe = probeConvThoughtBodyState(doc);
     state.lastDiag = mkDiagFail(curMode, hasThoughtBridge(), 'diagnose_failed', redactUiDiagText(err?.message || String(err)), { thoughtBodyMissing: latestProbe.noThoughtBody, thoughtBodyProbe: latestProbe });
     return state.lastDiag;
    })
    .finally(() => {
     state.diagnosing = false;
     syncUsageBanner();
    });
  };

  diagBtn.addEventListener('click', (ev) => {
   ev?.stopPropagation?.();
   void runDiagnostics();
  });

  const mkBtnGrp = (testId) => {
   const g = mkEl('div', 'inline-flex items-center rounded-lg border border-border bg-secondary/20 p-0.5 gap-0.5 select-none min-h-8');
   g.setAttribute('role', 'group');
   if (testId) g.setAttribute('data-testid', testId);
   return g;
  };
  const syncBtnMap = (map, activeId, getLabel, pack) => {
   for (const [id, b] of map.entries()) {
    const on = activeId === id;
    b.setAttribute('aria-pressed', String(on));
    setToggleAttr(b, 'data-pressed', on);
    b.textContent = getLabel(id, pack);
   }
  };
  const mkInput = (testId, ph, mono, type = 'text') => {
   const el = doc.createElement('input');
   el.type = type;
   el.className = 'ag-cs-thought-input';
   if (mono) el.setAttribute('data-mono', '1');
   el.setAttribute('data-testid', testId);
   if (ph) el.placeholder = ph;
   return el;
  };

  // 0) Reading View Bar: kept in DOM for standalone/test usage; auto-hidden when parent settings-panel already renders thoughtView row
  const viewBar = mkEl('div', 'ag-cs-thought-bar');
  const hasParentViewRow =
   hideViewBar === true || Boolean(ui && (ui.optThoughtImmersive || ui.optThoughtBilingual || ui.thoughtViewTitle));
  viewBar.hidden = hasParentViewRow;

  const viewLbl = mkEl('span', 'ag-cs-thought-label');
  viewLbl.textContent = ui.thoughtViewLabel || ui.thoughtViewTitle || initialPack.viewLabel;
  const viewGrp = mkBtnGrp('thought-view-mode-group');

  const getViewLabel = (vid, pack) => {
   if (vid === 'bilingual') {
    return ui.optThoughtBilingual || ui.optViewBilingual || pack.optBilingual;
   }
   return ui.optThoughtImmersive || ui.optViewImmersive || pack.optImmersive;
  };

  const viewBtns = new Map();
  const syncViewModeUi = () => guard(() => syncBtnMap(viewBtns, state.viewMode, getViewLabel, getPack()));

  for (const vid of ['immersive', 'bilingual']) {
   const vb = mkBtn(btnClass, null, getViewLabel(vid, initialPack));
   vb.setAttribute('data-thought-view', vid);
   vb.addEventListener('click', (ev) => {
    if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
    state.viewMode = vid;
    syncViewModeUi();
    const api = resolveThoughtApi();
    if (api && typeof api.setViewMode === 'function') {
     api.setViewMode(vid);
    }
    const prism = resolveHostPrism();
    if (prism && typeof prism.saveSettingsBatch === 'function') {
     prism.saveSettingsBatch({ thoughtView: vid });
    }
   });
   viewBtns.set(vid, vb);
   viewGrp.appendChild(vb);
  }
  viewBar.appendChild(viewLbl);
  viewBar.appendChild(viewGrp);
  sharedMountSlot.appendChild(viewBar);

  const makeSwitchRow = (wrapId, toggleId, descId, noTr, lblKey, packLblKey, descKey, packDescKey, stateKey, dirtyKey, apiMethod, saveKey) => {
   const wrap = mkEl('div', 'ag-cs-thought-field');
   wrap.setAttribute('data-testid', wrapId);
   if (noTr) applyNoTranslateAttrs(wrap);
   const bar = mkEl('div', 'ag-cs-thought-bar');
   const lbl = mkEl('span', 'ag-cs-thought-label');
   lbl.textContent = ui[lblKey] || initialPack[packLblKey];
   const btn = mkBtn('ag-cs-thought-btn', toggleId, initialPack.toolSumOff);
   btn.setAttribute('role', 'switch');
   btn.setAttribute('aria-checked', 'false');
   const desc = mkEl('p', 'ag-cs-thought-hint');
   desc.setAttribute('data-testid', descId);
   desc.textContent = ui[descKey] || initialPack[packDescKey];
   const sync = () => {
    const pack = getPack(), on = Boolean(state[stateKey]);
    guard(() => {
     lbl.textContent = ui[lblKey] || pack[packLblKey];
     desc.textContent = ui[descKey] || pack[packDescKey];
     btn.setAttribute('aria-checked', String(on));
     setToggleAttr(btn, 'data-pressed', on);
     if (on) btn.setAttribute('data-primary', '1');
     else btn.removeAttribute('data-primary');
     btn.textContent = on ? pack.toolSumOn : pack.toolSumOff;
    });
   };
   btn.addEventListener('click', (ev) => {
    ev?.stopPropagation?.();
    const next = !state[stateKey];
    state[stateKey] = next;
    state[dirtyKey] = true;
    sync();
    const api = resolveThoughtApi();
    api?.[apiMethod]?.(next, { persistDaemon: false });
    if (api && typeof api.saveConfig === 'function' && !state.busy) void api.saveConfig({ [saveKey]: next }).catch(() => {});
   });
   bar.appendChild(lbl);
   bar.appendChild(btn);
   wrap.appendChild(bar);
   wrap.appendChild(desc);
   sharedMountSlot.appendChild(wrap);
   return sync;
  };

  // 0b & 0b2) Tool Execution Summaries + Conversation Titles Batch Translation Toggles (default false)
  const syncToolSumUi = makeSwitchRow('thought-tool-summaries-row', 'thought-tool-summaries-toggle', 'thought-tool-summaries-desc', false, 'thoughtToolSumLabel', 'toolSumLabel', 'thoughtToolSumDesc', 'toolSumDesc', 'translateToolSummaries', 'dirtyToolSum', 'setTranslateToolSummaries', 'translateToolSummaries');
  const syncTitlesUi = makeSwitchRow('thought-titles-row', 'thought-titles-toggle', 'thought-titles-desc', true, 'thoughtTitlesLabel', 'titlesLabel', 'thoughtTitlesDesc', 'titlesDesc', 'translateTitles', 'dirtyTitles', 'setTranslateTitles', 'translateTitles');

  // 0c) Custom Proxy URL Setting (HTTP / HTTPS / SOCKS5 / SOCKS5H + Auto / Custom / Direct mode + live validation)
  const proxyWrap = mkEl('div', 'ag-cs-thought-field');
  proxyWrap.setAttribute('data-testid', 'thought-custom-proxy-section');
  const proxyHeaderBar = mkEl('div', 'ag-cs-thought-bar');
  const proxyLbl = mkEl('span', 'ag-cs-thought-label');
  proxyLbl.textContent = ui.thoughtProxyLabel || initialPack.proxyLabel;
  const proxyModeGrp = mkBtnGrp('thought-proxy-mode-group');

  const proxyModeBtns = new Map();
  const getProxyModeLabel = (mid, pack) => (mid === 'custom' ? pack.proxyModeCustom : mid === 'direct' ? pack.proxyModeDirect : pack.proxyModeAuto);

  const proxyInputRow = mkEl('div', 'ag-cs-thought-input-row');
  const proxyInput = mkInput('thought-custom-proxy-url', 'http://127.0.0.1:7890 | socks5://127.0.0.1:1080', true);

  const clearProxyBtn = mkBtn('ag-cs-thought-btn', 'thought-clear-proxy-btn', initialPack.proxyClearBtn);
  setVis(clearProxyBtn, false);

  const proxyHintEl = mkEl('p', 'ag-cs-thought-hint');
  proxyHintEl.setAttribute('data-testid', 'thought-custom-proxy-hint');
  proxyHintEl.textContent = initialPack.proxyHintAuto;

  const syncProxyUi = () => {
   const pack = getPack();
   const rawVal = String(state.customProxyUrl || '').trim();
   const check = validateCustomProxyInput(rawVal, state.savedMaskedProxy);
   guard(() => {
    proxyLbl.textContent = ui.thoughtProxyLabel || pack.proxyLabel;
    clearProxyBtn.textContent = pack.proxyClearBtn;
    syncBtnMap(proxyModeBtns, state.proxyMode, getProxyModeLabel, pack);
    if (proxyInput.value !== state.customProxyUrl) proxyInput.value = state.customProxyUrl;
    const isDirect = state.proxyMode === 'direct';
    proxyInput.disabled = isDirect;
    setVis(clearProxyBtn, Boolean(rawVal && !isDirect));

    if (isDirect) {
     proxyHintEl.setAttribute('data-state', 'idle');
     proxyHintEl.textContent = pack.proxyHintDirect;
     css(proxyHintEl, { color: '' });
    } else if (state.proxyMode === 'auto' || !rawVal) {
     proxyHintEl.setAttribute('data-state', 'idle');
     proxyHintEl.textContent = pack.proxyHintAuto;
     css(proxyHintEl, { color: '' });
    } else if (check.ok) {
     proxyHintEl.setAttribute('data-state', 'ok');
     proxyHintEl.textContent = check.savedAuth || state.hasProxyCredentials ? pack.proxyHintSavedAuth : pack.proxyHintValid;
     css(proxyHintEl, { color: 'var(--success, #50A37B)' });
    } else {
     proxyHintEl.setAttribute('data-state', 'err');
     proxyHintEl.textContent = pack.proxyHintInvalid;
     css(proxyHintEl, { color: 'var(--error, #E5534B)' });
    }
   });
  };

  for (const mid of ['auto', 'custom', 'direct']) {
   const pb = mkBtn(btnClass, null, getProxyModeLabel(mid, initialPack));
   pb.setAttribute('data-proxy-mode', mid);
   pb.addEventListener('click', (ev) => {
    ev?.stopPropagation?.();
    state.proxyMode = mid;
    syncProxyUi();
   });
   proxyModeBtns.set(mid, pb);
   proxyModeGrp.appendChild(pb);
  }

  proxyInput.addEventListener('input', () => {
   state.customProxyUrl = proxyInput.value;
   if (state.customProxyUrl.trim() && state.proxyMode !== 'custom') state.proxyMode = 'custom';
   if (state.customProxyUrl.trim() !== state.savedMaskedProxy) state.hasProxyCredentials = false;
   syncProxyUi();
  });

  clearProxyBtn.addEventListener('click', (ev) => {
   ev?.stopPropagation?.();
   state.customProxyUrl = '';
   state.savedMaskedProxy = '';
   state.hasProxyCredentials = false;
   if (state.proxyMode === 'custom') state.proxyMode = 'auto';
   syncProxyUi();
  });

  proxyHeaderBar.appendChild(proxyLbl);
  proxyHeaderBar.appendChild(proxyModeGrp);
  proxyInputRow.appendChild(proxyInput);
  proxyInputRow.appendChild(clearProxyBtn);
  proxyWrap.appendChild(proxyHeaderBar);
  proxyWrap.appendChild(proxyInputRow);
  proxyWrap.appendChild(proxyHintEl);
  sharedMountSlot.appendChild(proxyWrap);

  // 1) Style Preset Bar + Conditional Local Custom Prompt Textarea
  const styleBar = mkEl('div', 'ag-cs-thought-bar');
  const styleLbl = mkEl('span', 'ag-cs-thought-label');
  styleLbl.textContent = ui.thoughtStyleLabel || initialPack.styleLabel;
  const styleGrp = mkBtnGrp();

  const getStyleLabel = (sid, pack) => {
   if (sid === 'concise') return ui.optStyleConcise || pack.optConcise;
   if (sid === 'custom') return ui.optStyleCustom || pack.optCustom;
   return ui.optStyleTech || pack.optTech;
  };

  const styleBtns = new Map();

  const customField = mkEl('div', 'ag-cs-thought-field');
  const customTa = doc.createElement('textarea');
  customTa.className = 'ag-cs-thought-textarea';
  customTa.setAttribute('data-testid', 'thought-custom-prompt');
  customTa.placeholder = ui.thoughtCustomPromptPh || initialPack.customPromptPh;
  customTa.addEventListener('input', () => {
   state.customPrompt = customTa.value;
  });
  customField.appendChild(customTa);

  const syncStyleUi = () => {
   guard(() => {
    syncBtnMap(styleBtns, state.stylePreset, getStyleLabel, getPack());
    customField.hidden = state.stylePreset !== 'custom';
    if (customTa.value !== state.customPrompt) customTa.value = state.customPrompt;
   });
  };
  const flushStyle = (sid) => {
   const api = resolveThoughtApi();
   if (state.busy || typeof api?.saveConfig !== 'function') return;
   if (styleSaving) { pendingStyle = sid; return; }
   styleSaving = true;
   const ep = styleEpoch;
   const drain = () => {
    const next = pendingStyle; pendingStyle = null; styleSaving = false;
    if (next !== null && !state.busy) flushStyle(next);
   };
   let resOrProm;
   try { resOrProm = api.saveConfig({ stylePreset: sid }); } catch { drain(); return; }
   Promise.resolve(resOrProm).then((res) => {
    if (ep === styleEpoch && pendingStyle === null && res && res.ok) {
     const sv = normStyle(res.stylePreset);
     if (sv && state.stylePreset !== sv) { state.stylePreset = sv; syncStyleUi(); }
     styleSynced = true;
     if (!loadConfigPromise) state.dirtyStyle = false;
    }
   }, () => {}).finally(drain);
  };
  for (const sid of ['technical', 'concise', 'custom']) {
   const sb = doc.createElement('button');
   sb.type = 'button'; sb.className = btnClass; sb.textContent = getStyleLabel(sid, initialPack); sb.setAttribute('data-thought-style', sid);
   sb.addEventListener('click', (ev) => {
    ev?.stopPropagation?.();
    state.stylePreset = sid; state.dirtyStyle = true; styleSynced = false; syncStyleUi();
    flushStyle(sid);
   });
   styleBtns.set(sid, sb); styleGrp.appendChild(sb);
  }
  styleBar.appendChild(styleLbl);
  styleBar.appendChild(styleGrp);
  box.appendChild(styleBar);
  box.appendChild(customField);

  // 2) Multi-Profile Selector Pills + Add/Delete
  const profBar = mkEl('div', 'ag-cs-thought-bar');
  const profLbl = mkEl('span', 'ag-cs-thought-label');
  profLbl.textContent = ui.thoughtProfilesLabel || initialPack.profilesLabel;
  const profPills = mkEl('div', 'ag-cs-thought-profiles');
  profBar.appendChild(profLbl);
  profBar.appendChild(profPills);
  box.appendChild(profBar);

  // 3) 2x2 Form Grid: Name, Base URL, API Key, Model + Fetch Models
  const grid = mkEl('div', 'ag-cs-thought-grid');

  const mkField = (labelText, inputEl, extraRightEl) => {
   const wrap = mkEl('div', 'ag-cs-thought-field');
   const lbl = doc.createElement('label');
   const lblSpan = doc.createElement('span');
   lblSpan.textContent = labelText;
   lbl.appendChild(lblSpan);
   if (extraRightEl) lbl.appendChild(extraRightEl);
   wrap.appendChild(lbl);
   wrap.appendChild(inputEl);
   return { wrap, lblSpan };
  };

  const nameInput = mkInput('thought-prof-name', initialPack.fieldNamePh, false);
  const urlInput = mkInput('thought-base-url', 'https://api.openai.com/v1', true);

  const keyRightWrap = mkEl('span', 'inline-flex items-center gap-1.5');
  const keyMetaBadge = mkEl('span', 'text-[11px] opacity-80');
  const clearKeyBtn = css(mkBtn('ag-cs-thought-btn', 'thought-clear-key-btn', initialPack.clearKeyBtn), {
   display: 'none', fontSize: '10.5px', padding: '0 5px', minHeight: '18px', lineHeight: '16px',
  });
  clearKeyBtn.hidden = true;
  keyRightWrap.appendChild(keyMetaBadge);
  keyRightWrap.appendChild(clearKeyBtn);

  const keyInput = mkInput('thought-api-key', 'sk-...', true, 'password');
  keyInput.autocomplete = 'off';

  const modelRow = mkEl('div', 'ag-cs-thought-input-row');
  const modelInput = mkInput('thought-model-input', 'gpt-4o-mini', true);

  const fetchModelsBtn = mkBtn('ag-cs-thought-btn', 'thought-fetch-models-btn', ui.thoughtFetchModelsBtn || initialPack.fetchModels);
  modelRow.appendChild(modelInput);
  modelRow.appendChild(fetchModelsBtn);

  const modelSelectWrap = mkEl('div', 'ag-cs-thought-field');
  modelSelectWrap.setAttribute('data-span', '2');
  modelSelectWrap.hidden = true;
  const modelSelect = doc.createElement('select');
  modelSelect.className = 'ag-cs-thought-select';
  modelSelect.setAttribute('data-testid', 'thought-model-select');
  modelSelectWrap.appendChild(modelSelect);

  const nameField = mkField(ui.thoughtFieldName || initialPack.fieldName, nameInput);
  const urlField = mkField(ui.thoughtFieldBaseUrl || 'Base URL', urlInput);
  const keyField = mkField(ui.thoughtFieldApiKey || 'API Key', keyInput, keyRightWrap);
  const modelField = mkField(ui.thoughtFieldModel || 'Model ID', modelRow);

  grid.appendChild(nameField.wrap);
  grid.appendChild(urlField.wrap);
  grid.appendChild(keyField.wrap);
  grid.appendChild(modelField.wrap);
  grid.appendChild(modelSelectWrap);
  box.appendChild(grid);

  // 4) Action Buttons + Dual-End Cache Stats / Clear + Live Status Badge
  const actRow = mkEl('div', 'ag-cs-thought-actions');
  const btnGrp = mkEl('div', 'ag-cs-thought-btn-group');

  const saveBtn = mkBtn('ag-cs-thought-btn', 'thought-save-btn', ui.thoughtSaveBtn || initialPack.saveBtn);
  saveBtn.setAttribute('data-primary', '1');
  const testBtn = mkBtn('ag-cs-thought-btn', 'thought-test-btn', ui.thoughtTestBtn || initialPack.testBtn);
  const clearCacheBtn = mkBtn('ag-cs-thought-btn', 'thought-clear-cache-btn', ui.thoughtClearCacheBtn || initialPack.clearCacheBtn);

  const cacheStatsBadge = css(mkEl('span', 'ag-cs-thought-cache-badge'), {
   fontSize: '11px', opacity: '0.75', alignSelf: 'center', padding: '0 4px',
  });
  cacheStatsBadge.setAttribute('data-testid', 'thought-cache-stats');
  cacheStatsBadge.textContent = initialPack.cacheBadge(0);

  btnGrp.appendChild(saveBtn);
  btnGrp.appendChild(testBtn);
  btnGrp.appendChild(clearCacheBtn);
  btnGrp.appendChild(cacheStatsBadge);

  const statusBadge = mkEl('span', 'ag-cs-thought-status');
  statusBadge.setAttribute('data-testid', 'thought-status-badge');
  statusBadge.hidden = true;

  actRow.appendChild(btnGrp);
  actRow.appendChild(statusBadge);
  box.appendChild(actRow);

  const privHint = mkEl('p', 'ag-cs-thought-hint');
  privHint.textContent = ui.thoughtPrivacyHint || initialPack.privacyHint;
  box.appendChild(privHint);

  const setStatus = (kind, msg) => {
   guard(() => {
    if (!msg) {
     statusBadge.hidden = true;
     statusBadge.textContent = '';
     return;
    }
    statusBadge.hidden = false;
    statusBadge.setAttribute('data-state', kind);
    statusBadge.textContent = msg;
    statusBadge.title = msg;
   });
  };

  const renderCacheBadge = (count, detailTitle = '') => {
   const n = Math.max(0, Number(count) || 0);
   state.cacheCount = n;
   state.cacheDetailText = detailTitle || '';
   const pack = getPack();
   guard(() => {
    cacheStatsBadge.textContent =
     typeof ui.thoughtCacheBadgeFmt === 'function' ? ui.thoughtCacheBadgeFmt(n) : pack.cacheBadge(n);
    cacheStatsBadge.title = state.cacheDetailText;
   });
  };

  const refreshCacheStats = () => {
   const api = resolveThoughtApi();
   const localStats =
    api && typeof api.getLocalCacheStats === 'function' ? api.getLocalCacheStats() : { memEntries: 0 };
   const localCount = Number(localStats?.memEntries) || 0;
   const rpcCall = resolveThoughtRpcCall();
   if (!rpcCall) {
    renderCacheBadge(localCount);
    return Promise.resolve({ ok: true, localOnly: true, count: localCount });
   }
   return Promise.resolve()
    .then(() => rpcCall({ action: 'cache-stats' }))
    .then((res) => {
     const daemonCount =
      res && res.ok && typeof (res.entries ?? res.count) === 'number'
       ? Number(res.entries ?? res.count)
       : null;
     if (daemonCount !== null) {
      const total = Math.max(localCount, daemonCount);
      const kb = res.diskBytes ? `${(res.diskBytes / 1024).toFixed(1)} KB` : '';
      const pack = getPack();
      const detail = pack.cacheDetail(localCount, daemonCount, kb);
      renderCacheBadge(total, detail);
      return { ok: true, localOnly: false, count: total };
     }
     renderCacheBadge(localCount);
     return { ok: true, localOnly: true, count: localCount };
    })
    .catch(() => {
     renderCacheBadge(localCount);
     return { ok: true, localOnly: true, count: localCount };
    });
  };

  const getActiveProfile = () => state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];

  const syncKeyHintForUrl = (cur) => {
   if (!cur) return;
   const pack = getPack();
   guard(() => {
    const showClearBtn = Boolean(cur.hasApiKey && !cur.draftKey && !cur.clearSavedKey);
    clearKeyBtn.hidden = !showClearBtn;
    if (clearKeyBtn.style) clearKeyBtn.style.display = showClearBtn ? '' : 'none';
    clearKeyBtn.textContent = ui.thoughtClearKeyBtn || pack.clearKeyBtn;

    if (cur.clearSavedKey && !cur.draftKey) {
     keyInput.placeholder = isLocalKeylessUrl(cur.baseUrl)
      ? ui.thoughtKeylessPh || pack.keylessPh
      : 'sk-...';
     keyMetaBadge.textContent = pack.keyClearedBadge;
    } else if (cur.hasApiKey && cur.maskedKey && !cur.draftKey) {
     keyInput.placeholder = pack.savedKeyPh(cur.maskedKey);
     keyMetaBadge.textContent = `✓ ${cur.maskedKey}`;
    } else if (!cur.draftKey && isLocalKeylessUrl(cur.baseUrl)) {
     keyInput.placeholder = ui.thoughtKeylessPh || pack.keylessPh;
     keyMetaBadge.textContent = ui.thoughtKeylessBadge || pack.keylessBadge;
    } else {
     keyInput.placeholder = 'sk-...';
     keyMetaBadge.textContent = '';
    }
   });
  };

  clearKeyBtn.addEventListener('click', (ev) => {
   ev?.stopPropagation?.();
   const cur = getActiveProfile();
   if (!cur) return;
   cur.clearSavedKey = true;
   cur.draftKey = '';
   keyInput.value = '';
   syncKeyHintForUrl(cur);
  });

  const syncFormIntoProfile = () => {
   const cur = getActiveProfile();
   if (!cur) return;
   cur.name = nameInput.value.trim() || cur.name || 'Profile';
   cur.baseUrl = urlInput.value.trim() || (cur.baseUrlError ? '' : 'https://api.openai.com/v1');
   cur.model = modelInput.value.trim();
   if (keyInput.value.trim()) {
    cur.draftKey = keyInput.value.trim();
   }
  };

  const renderProfilePillsAndForm = () => {
   const pack = getPack();
   guard(() => {
    while (profPills.firstChild) profPills.removeChild(profPills.firstChild);
    for (const p of state.profiles) {
     const chip = mkBtn('ag-cs-thought-prof-chip', null, p.name || p.id);
     chip.setAttribute('data-profile-id', p.id);
     chip.setAttribute('data-active', p.id === state.activeProfileId ? '1' : '0');
     chip.addEventListener('click', (ev) => {
      ev?.stopPropagation?.();
      syncFormIntoProfile();
      state.activeProfileId = p.id;
      state.fetchedModels = [];
      modelSelectWrap.hidden = true;
      renderProfilePillsAndForm();
     });
     profPills.appendChild(chip);
    }

    const addBtn = mkBtn('ag-cs-thought-btn', 'thought-add-profile-btn', ui.thoughtAddProfileBtn || pack.addProfile);
    addBtn.addEventListener('click', (ev) => {
     ev?.stopPropagation?.();
     syncFormIntoProfile();
     const curPack = getPack();
     const nextNum = state.profiles.length + 1;
     const newId = `prof_${Date.now().toString(36)}_${nextNum}`;
     state.profiles.push({
      id: newId, name: `${curPack.customProfPrefix} ${nextNum}`, baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini', hasApiKey: false, maskedKey: '', draftKey: '',
     });
     state.activeProfileId = newId;
     state.fetchedModels = [];
     modelSelectWrap.hidden = true;
     renderProfilePillsAndForm();
    });
    profPills.appendChild(addBtn);

    if (state.profiles.length > 1) {
     const delBtn = mkBtn('ag-cs-thought-btn', 'thought-del-profile-btn', ui.thoughtDelProfileBtn || pack.delProfile);
     delBtn.setAttribute('data-danger', '1');
     delBtn.addEventListener('click', (ev) => {
      ev?.stopPropagation?.();
      if (state.profiles.length <= 1) return;
      state.profiles = state.profiles.filter((item) => item.id !== state.activeProfileId);
      state.activeProfileId = state.profiles[0].id;
      renderProfilePillsAndForm();
     });
     profPills.appendChild(delBtn);
    }

    const cur = getActiveProfile();
    if (cur) {
     nameInput.value = cur.name || '';
     urlInput.value = cur.baseUrl || (cur.baseUrlError ? '' : 'https://api.openai.com/v1');
     modelInput.value = cur.model || '';
     keyInput.value = cur.draftKey || '';
     syncKeyHintForUrl(cur);
    }
   });
   const curErr = getActiveProfile()?.baseUrlError;
   if (curErr) setStatus('err', `✕ ${curErr}`);
  };

  const refreshStaticLabels = () => {
   const pack = getPack();
   guard(() => {
    viewLbl.textContent = ui.thoughtViewLabel || ui.thoughtViewTitle || pack.viewLabel;
    styleLbl.textContent = ui.thoughtStyleLabel || pack.styleLabel;
    customTa.placeholder = ui.thoughtCustomPromptPh || pack.customPromptPh;
    profLbl.textContent = ui.thoughtProfilesLabel || pack.profilesLabel;
    nameField.lblSpan.textContent = ui.thoughtFieldName || pack.fieldName;
    nameInput.placeholder = pack.fieldNamePh;
    fetchModelsBtn.textContent = ui.thoughtFetchModelsBtn || pack.fetchModels;
    saveBtn.textContent = ui.thoughtSaveBtn || pack.saveBtn;
    testBtn.textContent = ui.thoughtTestBtn || pack.testBtn;
    clearCacheBtn.textContent = ui.thoughtClearCacheBtn || pack.clearCacheBtn;
    privHint.textContent = ui.thoughtPrivacyHint || pack.privacyHint;
   });
   syncUsageBanner();
   syncViewModeUi();
   syncToolSumUi();
   syncTitlesUi();
   syncProxyUi();
   syncStyleUi();
   renderProfilePillsAndForm();
   renderCacheBadge(state.cacheCount, state.cacheDetailText);
  };

  nameInput.addEventListener('input', () => {
   const cur = getActiveProfile();
   if (cur) {
    cur.name = nameInput.value;
    const activeChip = profPills.querySelector?.(`[data-profile-id="${cur.id}"]`);
    if (activeChip) activeChip.textContent = cur.name.trim() || cur.id;
   }
  });
  urlInput.addEventListener('input', () => {
   const cur = getActiveProfile();
   if (cur) {
    cur.baseUrl = urlInput.value; cur.baseUrlError = '';
    syncKeyHintForUrl(cur);
   }
  });
  modelInput.addEventListener('input', () => {
   const cur = getActiveProfile();
   if (cur) cur.model = modelInput.value;
  });
  keyInput.addEventListener('input', () => {
   const cur = getActiveProfile();
   if (cur) {
    cur.draftKey = keyInput.value;
    if (cur.draftKey.trim()) cur.clearSavedKey = false;
    syncKeyHintForUrl(cur);
   }
  });
  modelSelect.addEventListener('change', () => {
   if (modelSelect.value) {
    modelInput.value = modelSelect.value;
    const cur = getActiveProfile();
    if (cur) cur.model = modelSelect.value;
   }
  });

  const syncActionButtons = () => {
   const waitingLoad = hasThoughtBridge() && !state.loaded;
   guard(() => {
    saveBtn.disabled = state.busy || waitingLoad;
    testBtn.disabled = state.busy || waitingLoad;
   });
  };

  const applySanitizedConfig = (res, opts = {}) => {
   if (!res || !res.ok) return;
   const fromSave = Boolean(opts && opts.fromSave);
   state.loaded = true;
   if (fromSave || !state.dirtyStyle) {
    state.stylePreset = normStyle(res.stylePreset) || 'technical';
    if (fromSave) state.dirtyStyle = false;
   } else if (styleSynced && !styleSaving && !pendingStyle) {
    state.dirtyStyle = false;
   }
   const hostView = resolveHostPrism()?.getState?.()?.cfg?.thoughtView;
   const api = resolveThoughtApi();
   const clientView = api && typeof api.getViewMode === 'function' ? api.getViewMode() : null;
   if (hostView === 'bilingual' || hostView === 'immersive') {
    state.viewMode = hostView;
   } else if (res.viewMode === 'bilingual' || res.viewMode === 'immersive') {
    state.viewMode = clientView || res.viewMode;
   }
   state.customPrompt = typeof res.customPrompt === 'string' ? res.customPrompt : '';
   if (['auto', 'custom', 'direct'].includes(res.proxyMode)) {
    state.proxyMode = res.proxyMode;
   }
   if (typeof res.customProxyUrl === 'string') {
    state.customProxyUrl = res.customProxyUrl;
    state.savedMaskedProxy = res.hasProxyCredentials ? res.customProxyUrl : '';
   }
   state.hasProxyCredentials = Boolean(res.hasProxyCredentials);
   if (typeof res.translateToolSummaries === 'boolean' && (fromSave || !state.dirtyToolSum)) {
    state.translateToolSummaries = res.translateToolSummaries;
    if (fromSave) state.dirtyToolSum = false;
   }
   if (typeof res.translateTitles === 'boolean' && (fromSave || !state.dirtyTitles)) {
    state.translateTitles = res.translateTitles;
    if (fromSave) state.dirtyTitles = false;
   }
   if (Array.isArray(res.profiles) && res.profiles.length > 0) {
    state.profiles = res.profiles.map((p) => ({
     id: p.id,
     name: p.name,
     baseUrl: p.baseUrl,
     baseUrlError: p.baseUrlError || '',
     model: p.model,
     hasApiKey: Boolean(p.hasApiKey),
     maskedKey: p.maskedKey || '',
     draftKey: '',
     clearSavedKey: false,
    }));
   }
   state.activeProfileId = state.profiles.some((p) => p.id === res.activeProfileId)
    ? res.activeProfileId
    : state.profiles[0].id;
   syncViewModeUi();
   syncToolSumUi();
   syncTitlesUi();
   syncProxyUi();
   syncStyleUi();
   renderProfilePillsAndForm();
   syncActionButtons();
  };

  const buildSavePayload = () => {
   syncFormIntoProfile();
   const trimmedProxy = String(state.customProxyUrl || '').trim();
   const includeProxyUrl =
    state.proxyMode === 'custom' ||
    !trimmedProxy ||
    validateCustomProxyInput(trimmedProxy, state.savedMaskedProxy).ok;
   const payload = {
    stylePreset: state.stylePreset,
    viewMode: state.viewMode,
    customPrompt: state.customPrompt,
    proxyMode: state.proxyMode,
    translateToolSummaries: Boolean(state.translateToolSummaries),
    translateTitles: Boolean(state.translateTitles),
    activeProfileId: state.activeProfileId,
    profiles: state.profiles.map((p) => ({
     id: p.id,
     name: p.name,
     baseUrl: p.baseUrl,
     model: p.model,
     apiKey: p.draftKey || '',
     keepExistingKey: Boolean(!p.draftKey && !p.clearSavedKey),
    })),
   };
   if (includeProxyUrl) {
    payload.customProxyUrl = trimmedProxy;
   }
   return payload;
  };

  const ensureConfigLoaded = () => {
   if (state.loaded) return Promise.resolve({ ok: true });
   if (loadConfigPromise) return loadConfigPromise;
   const api = resolveThoughtApi();
   if (!api || typeof api.getConfig !== 'function') {
    return Promise.resolve({ ok: false });
   }
   loadConfigPromise = Promise.resolve()
    .then(() => api.getConfig())
    .then((res) => {
     if (res && res.ok) applySanitizedConfig(res);
     else syncActionButtons();
     return res || { ok: false };
    })
    .catch(() => {
     syncActionButtons();
     return { ok: false };
    })
    .finally(() => {
     loadConfigPromise = null;
    });
   return loadConfigPromise;
  };

  const reloadConfig = () => {
   state.loaded = false;
   loadConfigPromise = null;
   state.dirtyToolSum = false;
   state.dirtyTitles = false;
   state.dirtyStyle = false; pendingStyle = null; styleSynced = false; styleEpoch += 1;
   syncUsageBanner();
   syncActionButtons();
   const hostView = resolveHostPrism()?.getState?.()?.cfg?.thoughtView;
   if (hostView === 'bilingual' || hostView === 'immersive') {
    state.viewMode = hostView;
    syncViewModeUi();
   }
   void refreshCacheStats();
   return ensureConfigLoaded();
  };

  const ensureLoaded = () => {
   syncUsageBanner();
   syncActionButtons();
   const hostView = resolveHostPrism()?.getState?.()?.cfg?.thoughtView;
   if (hostView === 'bilingual' || hostView === 'immersive') {
    state.viewMode = hostView;
    syncViewModeUi();
   }
   void refreshCacheStats();
   if (state.loaded) return;
   void ensureConfigLoaded();
  };

  fetchModelsBtn.addEventListener('click', (ev) => {
   ev?.stopPropagation?.();
   const api = resolveThoughtApi();
   if (!api || typeof api.fetchModels !== 'function' || state.busy) return;
   syncFormIntoProfile();
   const cur = getActiveProfile();
   const pack = getPack();
   if (state.proxyMode === 'custom' && !validateCustomProxyInput(state.customProxyUrl, state.savedMaskedProxy).ok) {
    setStatus('err', pack.proxyHintInvalid);
    return;
   }
   state.busy = true;
   fetchModelsBtn.disabled = true;
   syncActionButtons();
   setStatus('idle', pack.fetchingModels);
   void api
    .fetchModels({
     profileId: cur?.id,
     baseUrl: cur?.baseUrl,
     apiKey: cur?.draftKey || '',
     proxyMode: state.proxyMode,
     customProxyUrl: state.proxyMode === 'custom' ? String(state.customProxyUrl || '').trim() : '',
    })
    .then((res) => {
     const curPack = getPack();
     if (res && res.ok && Array.isArray(res.models)) {
      state.fetchedModels = res.models;
      guard(() => {
       while (modelSelect.firstChild) modelSelect.removeChild(modelSelect.firstChild);
       const placeholderOpt = doc.createElement('option');
       placeholderOpt.value = '';
       placeholderOpt.textContent = curPack.quickSelect(res.models.length);
       modelSelect.appendChild(placeholderOpt);
       for (const mid of res.models) {
        const opt = doc.createElement('option');
        opt.value = mid;
        opt.textContent = mid;
        if (cur && cur.model === mid) opt.selected = true;
        modelSelect.appendChild(opt);
       }
       modelSelectWrap.hidden = res.models.length === 0;
       if (
        res.models.length > 0 &&
        (!cur.model || cur.model === 'gpt-4o-mini') &&
        !res.models.includes(cur.model)
       ) {
        cur.model = res.models[0];
        modelInput.value = res.models[0];
       }
      });
      setStatus('ok', curPack.fetchOk(res.models.length, res.latencyMs || 0));
     } else {
      setStatus('err', `✕ ${res?.error || curPack.fetchErr}`);
     }
    })
    .finally(() => {
     state.busy = false;
     if (fetchModelsBtn.isConnected !== false) fetchModelsBtn.disabled = false;
     syncActionButtons();
    });
  });

  // 通知同窗口已挂载的提示词建议设置卡片同步最新共享渠道列表，防止陈旧凭据覆写
  const notifyPeerSuggesterUi = () => {
   try {
    const sgUi =
     (typeof window !== 'undefined' && window.__agPrismSuggesterSettingsUi) ||
     G.__agPrismSuggesterSettingsUi ||
     null;
    sgUi?.reloadProfiles?.();
   } catch {}
  };

  saveBtn.addEventListener('click', (ev) => {
   ev?.stopPropagation?.();
   const api = resolveThoughtApi();
   if (!api || typeof api.saveConfig !== 'function' || state.busy) return;
   if (hasThoughtBridge() && !state.loaded) return;
   const pack = getPack();
   if (state.proxyMode === 'custom' && !validateCustomProxyInput(state.customProxyUrl, state.savedMaskedProxy).ok) {
    setStatus('err', pack.proxyHintInvalid);
    return;
   }
   state.busy = true; pendingStyle = null; styleEpoch += 1;
   syncActionButtons();
   setStatus('idle', pack.savingCfg);
   void api
    .saveConfig(buildSavePayload())
    .then((res) => {
     const curPack = getPack();
     if (res && res.ok) {
      applySanitizedConfig(res, { fromSave: true });
      const cur = getActiveProfile();
      setStatus('ok', curPack.saveOk(cur?.name, cur?.model));
      try {
       api.scan?.();
      } catch {}
      notifyPeerSuggesterUi();
     } else {
      setStatus('err', `✕ ${res?.error || curPack.saveErr}`);
     }
    })
    .finally(() => {
     state.busy = false;
     syncActionButtons();
    });
  });

  testBtn.addEventListener('click', (ev) => {
   ev?.stopPropagation?.();
   const api = resolveThoughtApi();
   if (!api || typeof api.testConnection !== 'function' || state.busy) return;
   if (hasThoughtBridge() && !state.loaded) return;
   const pack = getPack();
   if (state.proxyMode === 'custom' && !validateCustomProxyInput(state.customProxyUrl, state.savedMaskedProxy).ok) {
    setStatus('err', pack.proxyHintInvalid);
    return;
   }
   state.busy = true; pendingStyle = null; styleEpoch += 1;
   syncActionButtons();
   setStatus('idle', pack.testingConn);
   const payload = buildSavePayload();
   void api
    .saveConfig(payload)
    .then((savedRes) => {
     if (savedRes && savedRes.ok) {
      applySanitizedConfig(savedRes, { fromSave: true });
      notifyPeerSuggesterUi();
     }
     const cur = getActiveProfile();
     return api.testConnection({
      profileId: cur?.id,
      baseUrl: cur?.baseUrl,
      model: cur?.model,
      proxyMode: state.proxyMode,
      customProxyUrl: state.proxyMode === 'custom' ? String(state.customProxyUrl || '').trim() : '',
     });
    })
    .then((res) => {
     const curPack = getPack();
     if (res && res.ok) {
      setStatus('ok', curPack.testOk(res.latencyMs, res.model, res.reply));
     } else {
      setStatus('err', `✕ ${res?.error || curPack.testErr}`);
     }
    })
    .finally(() => {
     state.busy = false;
     syncActionButtons();
    });
  });

  clearCacheBtn.addEventListener('click', (ev) => {
   ev?.stopPropagation?.();
   if (state.busy) return;
   state.busy = true;
   clearCacheBtn.disabled = true;
   const api = resolveThoughtApi();
   api?.clearLocalCache?.();

   const rpcCall = resolveThoughtRpcCall();
   const daemonClear = rpcCall
    ? Promise.resolve()
      .then(() => rpcCall({ action: 'clear-cache' }))
      .catch(() => ({ ok: false, offline: true }))
    : Promise.resolve({ ok: false, offline: true });

   void daemonClear
    .then((res) => {
     const curPack = getPack();
     renderCacheBadge(0);
     if (res && res.ok) {
      setStatus('ok', curPack.clearDualOk);
     } else {
      setStatus('ok', curPack.clearLocalOk);
     }
    })
    .finally(() => {
     state.busy = false;
     if (clearCacheBtn.isConnected !== false) clearCacheBtn.disabled = false;
    });
  });

  let machineBox = null;
  const syncModeLayout = (nextMode) => {
   guard(() => {
    box.hidden = nextMode !== 'ai';
    const hostParent = box.parentElement || null;
    if (nextMode === 'machine' && hostParent && typeof hostParent.appendChild === 'function') {
     if (!machineBox) {
      machineBox = mkEl('div', 'ag-cs-thought-cfg-box');
      machineBox.setAttribute('data-testid', 'prism-thought-general-config');
      applyNoTranslateAttrs(machineBox);
     }
     if (machineBox.parentElement !== hostParent) {
      hostParent.appendChild(machineBox);
     }
     machineBox.hidden = false;
     if (sharedMountSlot.parentElement !== machineBox) machineBox.appendChild(sharedMountSlot);
     if (actRow.parentElement !== machineBox) machineBox.appendChild(actRow);
     testBtn.hidden = true;
     if (testBtn.style) testBtn.style.display = 'none';
    } else {
     if (sharedMountSlot.parentElement !== box) {
      if (typeof box.insertBefore === 'function' && styleBar.parentElement === box) {
       box.insertBefore(sharedMountSlot, styleBar);
      } else {
       box.appendChild(sharedMountSlot);
      }
     }
     if (actRow.parentElement !== box) {
      if (typeof box.insertBefore === 'function' && privHint.parentElement === box) {
       box.insertBefore(actRow, privHint);
      } else {
       box.appendChild(actRow);
      }
     }
     testBtn.hidden = false;
     if (testBtn.style) testBtn.style.display = '';
     if (machineBox && machineBox.parentElement) {
      machineBox.remove();
     }
    }
   });
  };

  syncUsageBanner();
  syncViewModeUi();
  syncToolSumUi();
  syncTitlesUi();
  syncProxyUi();
  syncStyleUi();
  renderProfilePillsAndForm();
  syncActionButtons();
  if (!box.hidden) ensureLoaded();

  return {
   box,
   ensureLoaded,
   reloadConfig,
   refreshCacheStats,
   runDiagnostics,
   onViewSwitched(nextView) {
    if (nextView !== 'bilingual' && nextView !== 'immersive') return;
    state.viewMode = nextView;
    syncViewModeUi();
   },
   onLanguageChanged(nextLang) {
    if (nextLang) currentExplicitLang = nextLang;
    refreshStaticLabels();
   },
   onModeSwitched(nextMode) {
    syncModeLayout(nextMode);
    syncUsageBanner();
    syncActionButtons();
    if (nextMode === 'ai' || nextMode === 'machine') ensureLoaded();
   },
  };
 }

 G.__agPrismThoughtSettingsUi = { createThoughtAiConfigBox, isLocalKeylessUrl, validateCustomProxyInput, probeConvThoughtBodyState };
})(typeof globalThis !== 'undefined' ? globalThis : window);
