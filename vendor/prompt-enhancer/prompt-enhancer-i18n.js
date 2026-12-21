// Obsidian Prism — Ch23 Prompt Enhancer 11 语种前端文案表（0 外部依赖，去 yue，非 CJK 0 汉字）
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const LOCALE_ORDER = 'zh-CN,zh-TW,en,ja,ko,es,fr,de,tr,vi,pt-BR'.split(',');
  const KEY_ORDER = 'button,buttonTitle,loading,loadingTitle,cancel,close,copy,copied,retry,replace,restore,restoreTitle,restored,restoreConflict,replaced,emptyInput,tooLong,replaceConflict,bridgeOffline,failed,cancelled,tokenWarning,langWarning,pArchitecture,pDebug,pConcise,pElaborate,ctxRecent,eCheckAi,e0,e1,e2,e4,e5,e6,eHttp,eTruncated,placeholderWarning,overExpandedWarning,truncatedWarning'.split(',');
  const ERROR_CODES = Object.freeze('no_profile,auth_failed,rate_limited,network_error,timeout,empty_prompt,prompt_too_long,provider_error,insecure_http_blocked,truncated'.split(','));
  const ERROR_KEYS = 'e0,e1,e2,bridgeOffline,e4,e5,e6,failed,eHttp,eTruncated'.split(',');

  const RAW = [
    '优化~优化提示词（右键选风格 · Alt+Shift+E）~优化中…~优化中… 点击停止~取消~关闭~复制~已复制~重试~替换~撤回~撤回并恢复原草稿~已撤回原草稿~草稿已改，未撤回~已优化替换~请先输入草稿再优化~草稿超 1 万字，请先精简~草稿已改，仍替换？~服务不可达。|检查网络。~服务出错。|检查模型。~已取消优化~关键标识可能已改写，确认替换？~输出语言不一致，确认替换？~规划拆解~精准排障~基础润色~专业严谨~附带近 3 轮对话上下文~AI 模型设置 →~无 AI 配置。|去设置绑定。~认证失败。|检查密钥。~请求过频。|稍后重试。~响应超时。|重试或换模型。~草稿为空。|请先输入。~超 1 万字。|请精简。~HTTP 无法发送 API 密钥。|请改用 HTTPS。~输出被截断。|请缩短草稿或换模型。~包含待补充占位符，确认替换？~润色输出篇幅显著超出原草稿，确认替换？~输出已截断，仅展示部分结果，确认替换？',
    '優化~優化提示詞（右鍵選風格 · Alt+Shift+E）~優化中…~優化中… 點擊停止~取消~關閉~複製~已複製~重試~替換~撤回~撤回並還原原草稿~已還原原草稿~草稿已改，未撤回~已優化替換~請先輸入草稿再優化~草稿超 1 萬字，請先精簡~草稿已改，仍替換？~服務不可達。|檢查網路。~服務出錯。|檢查模型。~已取消優化~關鍵識別字可能已改寫，確認替換？~輸出語言不一致，確認替換？~規劃拆解~精準排障~基礎潤色~專業嚴謹~附帶近 3 輪對話上下文~AI 模型設定 →~無 AI 設定。|去設定綁定。~認證失敗。|檢查金鑰。~請求過頻。|稍後重試。~回應逾時。|重試或換模型。~草稿為空。|請先輸入。~超 1 萬字。|請精簡。~HTTP 無法傳送 API 金鑰。|請改用 HTTPS。~輸出被截斷。|請縮短草稿或換模型。~包含待補充佔位符，確認替換？~潤飾輸出篇幅顯著超出原草稿，確認替換？~輸出已截斷，僅顯示部分結果，確認替換？',
    'Enhance~Optimize prompt (Right-click for presets · Alt+Shift+E)~Enhancing...~Enhancing... click to stop~Cancel~Close~Copy~Copied~Retry~Replace~Undo~Restore original draft~Original draft restored~Draft edited; undo skipped~Prompt enhanced~Write a draft first~Over 10,000 chars; trim draft~Draft changed. Replace?~Cannot reach service.|Check network or proxy.~Provider error.|Check model.~Enhancement cancelled~Protected identifiers may have changed.~Output language differs from draft.~Planning & Split~Precise Debug~Basic Polish~Pro & Rigorous~Include recent 3 turns~AI settings ->~No AI profile.|Bind in AI settings.~Auth failed.|Check API key.~Rate limited.|Wait and retry.~Timed out.|Retry or switch model.~Empty draft.|Write first.~Over 10,000 chars.|Trim it.~API keys require HTTPS for remote connections.|Switch the endpoint to HTTPS.~Output truncated.|Trim draft or switch model.~Output contains unfilled placeholders.~Concise output expanded significantly beyond draft.~Output was truncated; showing partial result.',
    '最適化~プロンプトを最適化（右クリックでスタイル · Alt+Shift+E）~最適化中...~最適化中… クリックで停止~キャンセル~閉じる~コピー~コピー済~再試行~置換~元に戻す~元の下書きに戻す~元に戻しました~変更済のため未復元~置換しました~下書きを入力してください~1万字超過。短くしてください~変更済。置換？~接続不可。|ネット確認。~エラー。|モデル確認。~中止しました~識別子変更の恐れ。~出力言語が異なります。~計画・分解~精密デバッグ~基本推敲~専門・厳密~直近3往復を含める~AI 設定 →~AI 設定なし。|設定へ。~認証失敗。|キー確認。~過多。|再試行。~タイムアウト。|再試行か変更。~下書き空。|入力必須。~上限超過。|1万字以内。~リモート接続で API キーを使うには HTTPS が必要です。|接続先を HTTPS に変更してください。~出力が途切れました。|下書き短縮かモデル変更。~未記入のプレースホルダが含まれています。~推敲結果が元の下書きより大幅に長くなっています。~出力が途中で切れました。一部のみ表示します。',
    '개선~프롬프트 최적화 (우클릭 스타일 · Alt+Shift+E)~개선 중...~개선 중... 클릭하여 중지~취소~닫기~복사~복사됨~다시 시도~교체~되돌리기~원본 초안 복원~복원됨~수정됨; 건너뜀~교체됨~초안을 먼저 입력하세요~1만 자 초과. 줄여 주세요~변경됨. 교체?~연결 불가.|네트워크 확인.~오류.|모델 확인.~취소됨~식별자 변경 주의.~출력 언어가 다릅니다.~계획 및 분해~정밀 디버깅~기본 다듬기~전문·엄격~최근 3턴 포함~AI 설정 ->~AI 설정 없음.|설정 추가.~인증 실패.|키 확인.~요청 과다.|재시도.~시간 초과.|재시도/변경.~초안 비었음.|먼저 입력.~1만 자 초과.|줄이세요.~원격 연결에서 API 키를 사용하려면 HTTPS가 필요합니다.|엔드포인트를 HTTPS로 바꾸세요.~출력이 잘렸습니다.|초안을 줄이거나 모델 변경.~채워지지 않은 자리표시자가 포함되어 있습니다.~다듬은 결과가 원본 초안보다 크게 늘어났습니다.~출력이 잘려 일부 결과만 표시됩니다.',
    'Mejorar~Optimizar prompt (Clic derecho: estilos · Alt+Shift+E)~Mejorando...~Mejorando... clic para detener~Cancelar~Cerrar~Copiar~Copiado~Reintentar~Reemplazar~Deshacer~Restaurar borrador~Borrador restaurado~Editado; omitido~Reemplazado~Escribe un borrador primero~Mas de 10,000 chars; recorta~Cambio. Reemplazar?~Sin conexion.|Revisa red.~Error.|Revisa modelo.~Cancelada~Ids modificados.~Idioma distinto.~Planificar y dividir~Depuracion precisa~Pulido basico~Pro y riguroso~Incluir 3 turnos~Ajustes IA ->~Sin perfil IA.|Crea uno.~Fallo auth.|Revisa clave.~Limite tasa.|Reintenta luego.~Tiempo agotado.|Reintenta.~Vacio.|Escribe algo.~Mas de 10,000.|Recorta.~Las claves de API requieren HTTPS para conexiones remotas.|Cambia el servidor a HTTPS.~Salida truncada.|Recorta borrador o cambia modelo.~La salida incluye marcadores pendientes.~La salida supero demasiado el borrador.~Salida truncada; se muestra resultado parcial.',
    'Ameliorer~Optimiser le prompt (Clic droit : styles · Alt+Shift+E)~Amelioration...~Amelioration... cliquer pour arreter~Annuler~Fermer~Copier~Copie~Reessayer~Remplacer~Annuler~Restaurer le brouillon~Brouillon restaure~Modifie; ignore~Remplace~Ecrivez un brouillon d\'abord~Plus de 10 000 car.; raccourcissez~Modifie. Remplacer?~Injoignable.|Verifiez reseau.~Erreur.|Verifiez modele.~Annulee~Ids modifies.~Langue differente.~Planifier & decouper~Debogage precis~Polissage simple~Pro & rigoureux~Inclure 3 tours~Reglages IA ->~Aucun profil IA.|Creez-en un.~Echec auth.|Cle requise.~Limite.|Reessayez.~Delai depasse.|Reessayez.~Vide.|Ecrivez.~Trop long.|Raccourcissez.~Les clés API exigent HTTPS pour les connexions distantes.|Passez le serveur en HTTPS.~Sortie tronquee.|Raccourcissez ou changez de modele.~La sortie contient des champs a completer.~La sortie depasse nettement le brouillon.~Sortie tronquee; resultat partiel affiche.',
    'Optimieren~Prompt optimieren (Rechtsklick: Stile · Alt+Shift+E)~Optimiere...~Optimiere... zum Stoppen klicken~Abbrechen~Schliessen~Kopieren~Kopiert~Nochmal~Ersetzen~Rueckgaengig~Original laden~Hergestellt~Geaendert.~Ersetzt~Bitte zuerst Entwurf eingeben~Ueber 10.000 Zeichen; kuerzen~Geaendert. Ersetzen?~Nicht erreichbar.|Netz pruefen.~Fehler.|Modell pruefen.~Abgebrochen~Bezeichner anders.~Sprache weicht ab.~Planen & Aufteilen~Praezises Debug~Basis-Feinschliff~Pro & Praezise~Letzte 3 Runden~KI-Einstellungen ->~Kein KI-Profil.|Profil anlegen.~Auth-Fehler.|Key pruefen.~Zu viele Anfragen.|Warten.~Zeitlimit.|Erneut.~Leer.|Text eingeben.~Ueber 10,000.|Kuerzen.~API-Schlüssel benötigen für externe Verbindungen HTTPS.|Stellen Sie den Endpunkt auf HTTPS um.~Ausgabe gekuerzt.|Entwurf kuerzen oder Modell wechseln.~Ausgabe enthaelt offene Platzhalter.~Ausgabe deutlich laenger als der Entwurf.~Ausgabe gekuerzt; Teilresultat angezeigt.',
    'Iyilestir~Istemi optimize et (Sag tik: stiller · Alt+Shift+E)~Iyilestiriliyor...~Iyilestiriliyor... durdurmak icin tiklayin~Iptal~Kapat~Kopyala~Kopyalandi~Tekrar Dene~Degistir~Geri Al~Orijinali yukle~Yuklendi~Degisti; atlandi~Degistirildi~Once taslak yazin~10.000 karakter ustu; kisaltin~Degisti. Degissin mi?~Ulasilamiyor.|Agi kontrol et.~Hata.|Modeli kontrol et.~Iptal edildi~Ids degisti.~Farkli dil.~Planla ve Bol~Hassas Hata Ayiklama~Temel Duzeltme~Profesyonel & Titiz~Son 3 turu ekle~YZ ayarlari ->~YZ profili yok.|Ayarlardan ekle.~Auth hatasi.|API anahtarini kontrol et.~Cok istek.|Bekleyin.~Zaman asimi.|Tekrar dene veya degistir.~Bos.|Bir sey yazin.~10.000 ustu.|Kisaltin.~Uzak bağlantılarda API anahtarı için HTTPS gerekir.|Uç noktayı HTTPS olarak değiştirin.~Cikti kesildi.|Taslagi kisaltin veya model degistirin.~Cikti doldurulmamis yer tutucular iceriyor.~Cikti taslaktan belirgin bicimde uzun.~Cikti kesildi; kismi sonuc gosteriliyor.',
    'Cải thiện~Cải thiện prompt (Chuột phải: kiểu · Alt+Shift+E)~Đang cải thiện…~Đang cải thiện… nhấp để dừng~Hủy~Đóng~Sao chép~Đã chép~Thử lại~Thay thế~Khôi phục~Khôi phục bản nháp gốc~Đã khôi phục bản nháp gốc~Bản nháp đã sửa; bỏ qua khôi phục~Đã thay bằng prompt đã cải thiện~Vui lòng nhập prompt trước.~Vượt giới hạn 10.000 ký tự; hãy rút gọn.~Bản nháp đã thay đổi. Thay thế?~Không kết nối được dịch vụ.|Kiểm tra mạng hoặc proxy.~Lỗi nhà cung cấp.|Kiểm tra mô hình.~Đã hủy cải thiện.~Định danh được bảo vệ có thể đã đổi.~Ngôn ngữ đầu ra khác với bản nháp.~Lập kế hoạch & Chia nhỏ~Gỡ lỗi chính xác~Trau chuốt cơ bản~Chuyên nghiệp & Chặt chẽ~Kèm 3 lượt gần nhất~Cài đặt AI ->~Chưa có cấu hình AI.|Liên kết trong cài đặt AI.~Xác thực thất bại.|Kiểm tra API key.~Quá giới hạn tốc độ.|Đợi và thử lại.~Hết thời gian chờ.|Thử lại hoặc đổi mô hình.~Bản nháp trống.|Hãy nhập trước.~Vượt 10.000 ký tự.|Hãy rút gọn.~Khóa API cần HTTPS khi kết nối từ xa.|Chuyển điểm cuối sang HTTPS.~Đầu ra bị cắt cụt.|Rút gọn nháp hoặc đổi mô hình.~Đầu ra chứa phần giữ chỗ chưa điền.~Bản trau chuốt dài hơn bản nháp quá nhiều.~Đầu ra bị cắt cụt; chỉ hiện một phần.',
    'Aprimorar~Aprimorar prompt (Botão direito: estilos · Alt+Shift+E)~Aprimorando...~Aprimorando... clique para parar~Cancelar~Fechar~Copiar~Copiado~Tentar~Substituir~Restaurar~Restaurar rascunho original~Rascunho original restaurado~Rascunho alterado; restauração ignorada~Substituído pelo prompt aprimorado~Digite um prompt primeiro.~Acima de 10.000 caracteres; encurte.~Rascunho alterado. Substituir?~Serviço inacessível.|Verifique rede ou proxy.~Erro do provedor.|Verifique o modelo.~Aprimoramento cancelado.~Identificadores protegidos podem ter mudado.~Idioma da saída difere do rascunho.~Planejar & Dividir~Depuração precisa~Polimento básico~Pro & Rigoroso~Incluir 3 turnos recentes~Ajustes de IA ->~Sem perfil de IA.|Vincule nos ajustes de IA.~Falha de auth.|Verifique a chave API.~Limite de taxa.|Aguarde e tente novamente.~Tempo esgotado.|Tente novamente ou troque o modelo.~Rascunho vazio.|Escreva algo antes.~Acima de 10.000 chars.|Encurte o texto.~Chaves de API exigem HTTPS para conexões remotas.|Altere o endpoint para HTTPS.~Saída truncada.|Encurte o rascunho ou troque o modelo.~A saída contém espaços reservados sem preenchimento.~A saída concisa expandiu bem além do rascunho.~A saída foi truncada; exibindo resultado parcial.',
  ].join('{}');
  const CLIENT_TEXT = {};
  RAW.split('{}').forEach((col, locIdx) => {
    const vals = col.split('~'), row = {};
    KEY_ORDER.forEach((key, keyIdx) => { row[key] = vals[keyIdx]; });
    CLIENT_TEXT[LOCALE_ORDER[locIdx]] = Object.freeze(row);
  });
  Object.freeze(CLIENT_TEXT);

  const LOCALE_RULES = [
    [/^(?:zh-)?yue(?=-|$)|cantonese/, 'zh-CN'],
    [/^(?:zh-(?:tw|hk|mo|hant)(?:\b|-)|tw$|hant$)/, 'zh-TW'],
    [/^(?:zh(?:\b|-)|chinese$)/, 'zh-CN'],
    [/^(?:ja|jp)(?:\b|-)|^japanese$/, 'ja'],
    [/^(?:ko|kr)(?:\b|-)|^korean$/, 'ko'],
    [/^es(?:\b|-)|^spanish$/, 'es'],
    [/^fr(?:\b|-)|^french$/, 'fr'],
    [/^de(?:\b|-)|^german$/, 'de'],
    [/^tr(?:\b|-)|^turk(?:ish|ce)$|^türkçe$/, 'tr'],
    [/^vi(?:\b|-)|^vietnamese$|^tiếng việt$|^tieng viet$/, 'vi'],
    [/^pt(?:-br)?(?:\b|-)|^portugu(?:e|ê)s|^portuguese$/, 'pt-BR'],
    [/^en(?:\b|-)|^english$/, 'en'],
  ];

  function normalizeLocaleTag(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') return '';
    for (const rule of LOCALE_RULES) if (rule[0].test(s)) return rule[1];
    return '';
  }

  function resolveLocale(raw, fallbackDoc) {
    const direct = normalizeLocaleTag(raw);
    if (direct) return direct;
    try {
      const doc = fallbackDoc || (typeof document !== 'undefined' ? document : null);
      const de = doc && doc.documentElement;
      if (de && typeof de.getAttribute === 'function') {
        for (const attr of ['data-ag-cs-lang', 'data-ag-prism-lang', 'lang']) {
          const hit = normalizeLocaleTag(de.getAttribute(attr));
          if (hit) return hit;
        }
      }
      const nav = G && 'navigator' in G ? G.navigator : typeof navigator !== 'undefined' ? navigator : null;
      const navLang = normalizeLocaleTag(nav && nav.language);
      if (navLang) return navLang;
    } catch {}
    return 'en';
  }

  function getClientText(locale, fallbackDoc) {
    const resolved = resolveLocale(locale, fallbackDoc);
    return CLIENT_TEXT[resolved] || CLIENT_TEXT.en;
  }

  function errorText(locale, code, fallbackDoc) {
    const idx = ERROR_CODES.indexOf(String(code || ''));
    const table = getClientText(locale, fallbackDoc);
    const hit = idx >= 0 ? table[ERROR_KEYS[idx]] : '';
    return typeof hit === 'string' && hit ? hit : table.failed;
  }

  const api = Object.freeze({ resolveLocale, getClientText, errorText, ERROR_CODES, CLIENT_TEXT });
  G.__agPrismPromptEnhancerI18n = api;
  if (typeof window !== 'undefined' && window && window !== G) {
    window.__agPrismPromptEnhancerI18n = api;
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
