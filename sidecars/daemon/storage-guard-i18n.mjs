// Obsidian Prism — 11-Locale Dictionary for Idle 3-Tier Storage & Memory Guard Capsule
export const STORAGE_GUARD_LOCALES = Object.freeze([
  'zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR',
]);

export function normalizeGuardLocale(raw, fallback = '') {
  const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-').split(/[.@]/)[0];
  if (!s || s === 'auto') return fallback;
  for (const code of ['en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi']) {
    if (s === code || s.startsWith(code + '-')) return code;
  }
  if (s === 'turkish' || s === 'turkce' || s === 'türkçe') return 'tr';
  if (s === 'vietnamese' || s === 'tiếng việt' || s === 'tieng viet') return 'vi';
  if (/^pt(?:-|$)|^portugu/.test(s)) return 'pt-BR';
  if (s === 'yue' || s.startsWith('yue-') || s === 'zh-yue') return 'zh-CN';
  if (/^zh-(?:tw|hk|mo|hant)(?:-|$)/.test(s)) return 'zh-TW';
  return (s === 'zh' || s.startsWith('zh-')) ? 'zh-CN' : fallback;
}

// 11-locale built-in dictionary aligned strictly with STORAGE_GUARD_LOCALES:
// zh-CN | zh-TW | en | ja | ko | es | fr | de | tr | vi | pt-BR
const I18N_ROWS = {
  title: '内存与对话库守卫|記憶體與對話庫守衛|Memory & DB Guard|メモリ・DB ガード|메모리 및 DB 가드|Guarda de Memoria y BD|Garde Mémoire & BD|Speicher- & DB-Wächter|Bellek ve VT Koruması|Bảo vệ bộ nhớ & CSDL|Guarda de Memória e BD',
  close: '关闭|關閉|Close|閉じる|닫기|Cerrar|Fermer|Schließen|Kapat|Đóng|Fechar',
  lvl1: '注意|注意|Notice|注意|주의|Aviso|Info|Hinweis|Bilgi|Lưu ý|Aviso',
  lvl2: '警戒|警戒|Elevated|警戒|경계|Alerta|Vigilance|Warnung|Uyarı|Cảnh báo|Elevado',
  lvl3: '危急|危急|Critical|危険|위험|Crítico|Critique|Kritisch|Kritik|Nghiêm trọng|Crítico',
  mDb: '活跃库|活躍庫|DB|DB|DB|BD|BD|DB|VT|CSDL|BD',
  mFree: '可用内存|可用記憶體|Free RAM|空きRAM|여유 RAM|RAM libre|RAM libre|Freier RAM|Boş RAM|RAM trống|RAM livre',
  hint1: '会话与缓存偏高，空闲时可按需归档。|工作階段與快取偏高，閒置時可按需封存。|Storage or cache growing; archive when idle.|会話DBやキャッシュが増加中です。|대화 DB 또는 캐시가 늘었습니다.|La BD o caché crece; archiva en reposo.|Base ou cache en hausse ; archivez au repos.|DB oder Cache wächst; im Leerlauf archivieren.|VT veya önbellek artıyor; boştayken arşivleyin.|Bộ nhớ đệm hoặc CSDL hội thoại đang tăng; hãy lưu trữ khi rảnh.|Armazenamento ou cache crescendo; arquive quando ocioso.',
  hint2: '内存或历史库压力升高，建议归档或压缩。|記憶體或歷史庫壓力升高，建議封存或壓縮。|Memory/DB pressure elevated; archive or compact.|メモリ・DB負荷上昇中。整理や圧縮を推奨。|메모리·DB 부하 상승. 아카이브나 압축 권장.|Presión alta de RAM/BD; archiva o compacta.|Pression RAM/BD élevée ; archivez ou compactez.|RAM-/DB-Last erhöht; archivieren oder komprimieren.|RAM/VT yükü yüksek; arşivleyin veya sıkıştırın.|Áp lực RAM/CSDL tăng cao; nên lưu trữ hoặc nén hội thoại.|Pressão de RAM/BD elevada; arquive ou compacte.',
  hint3: '可用内存紧缺，建议立即归档或设 GOMEMLIMIT。|可用記憶體緊缺，建議立即封存或設 GOMEMLIMIT。|Free RAM critical; archive now or cap GOMEMLIMIT.|空きRAM不足。今すぐ整理か GOMEMLIMIT 設定を。|여유 RAM 부족. 즉시 아카이브 또는 GOMEMLIMIT 설정.|RAM libre baja; archiva o fija GOMEMLIMIT.|RAM libre critique ; archivez ou plafonnez GOMEMLIMIT.|Wenig freier RAM; archivieren oder GOMEMLIMIT setzen.|Boş RAM kritik; arşivleyin veya GOMEMLIMIT ayarlayın.|RAM trống cạn kiệt; hãy lưu trữ ngay hoặc đặt GOMEMLIMIT.|RAM livre crítica; arquive agora ou defina GOMEMLIMIT.',
  includeBrainLabel: '同时冷归档关联 brain/（支持一键还原）|同時冷封存關聯 brain/（支援一鍵還原）|Also cold-archive linked brain/ (1-click restore)|関連 brain/ も冷アーカイブ（ワンクリック復元可）|연결된 brain/ 함께 콜드 아카이브 (원클릭 복원)|Archivar también brain/ vinculado (restaurar en 1 clic)|Archiver aussi brain/ lié (restauration en 1 clic)|Verknüpftes brain/ mitarchivieren (1-Klick-Restore)|Bağlı brain/ klasörünü de arşivle (tek tıkla geri al)|Lưu trữ lạnh cả brain/ liên kết (khôi phục 1 nhấp)|Arquivar também brain/ vinculado (restaurar em 1 clique)',
  watcherUnclaimed: 'Watcher 未认领归档任务，请确认其运行或退出后跑离线脚本。|Watcher 未認領封存任務，請確認其執行或退出後跑離線腳本。|Watcher did not claim task; verify Watcher or run offline script.|Watcher が未受理。稼働を確認するか終了後にオフライン実行してください。|Watcher가 작업을 미수락. 실행 확인 후 오프라인 스크립트를 쓰세요.|Watcher no tomó la tarea; verifica Watcher o usa el script.|Watcher n’a pas pris la tâche ; vérifiez Watcher ou le script.|Watcher hat Aufgabe nicht übernommen; Watcher prüfen.|Watcher görevi almadı; Watcher’ı kontrol edin.|Watcher chưa nhận tác vụ; kiểm tra Watcher hoặc chạy script ngoại tuyến.|Watcher não assumiu a tarefa; verifique o Watcher ou use o script offline.',
  timeoutMsg: '请求超时，请检查守护进程后重试。|請求逾時，請檢查守護程式後重試。|Request timed out; check daemon and retry.|タイムアウトしました。再試行してください。|요청 시간 초과. 다시 시도하세요.|Tiempo agotado; reintenta.|Délai dépassé ; réessayez.|Zeitüberschreitung; erneut versuchen.|Zaman aşımı; tekrar deneyin.|Hết thời gian chờ; kiểm tra daemon rồi thử lại.|Tempo limite esgotado; verifique o daemon e tente novamente.',
  offlineMsg: '守护进程桥接离线，请确认 Prism 守护进程运行中。|守護程式橋接離線，請確認 Prism 守護程式執行中。|Daemon bridge offline; verify Prism daemon.|デーモンブリッジがオフラインです。|데몬 브리지가 오프라인입니다.|Puente del daemon sin conexión.|Pont daemon hors ligne.|Daemon-Brücke offline.|Daemon köprüsü çevrimdışı.|Cầu nối daemon ngoại tuyến; kiểm tra Prism daemon.|Ponte do daemon offline; verifique se o daemon está ativo.',
  gomemBtn: '设为 GOMEMLIMIT {v}|設為 GOMEMLIMIT {v}|Set GOMEMLIMIT {v}|GOMEMLIMIT {v} に設定|GOMEMLIMIT {v} 설정|Fijar GOMEMLIMIT {v}|Définir GOMEMLIMIT {v}|GOMEMLIMIT {v} setzen|GOMEMLIMIT {v} Ayarla|Đặt GOMEMLIMIT {v}|Definir GOMEMLIMIT {v}',
  gomemDoneBtn: '已设为 {v}|已設為 {v}|Set to {v}|{v} 設定済み|{v} 설정됨|Fijado: {v}|Défini : {v}|Gesetzt: {v}|{v} Ayarlandı|Đã đặt {v}|Definido: {v}',
  gomemDoneMsg: '已设为 GOMEMLIMIT {v}（下次重启生效）|已設為 GOMEMLIMIT {v}（下次重啟生效）|GOMEMLIMIT set to {v} (effective on next restart)|GOMEMLIMIT を {v} に設定しました（次回再起動で有効）|GOMEMLIMIT {v} 설정 완료 (다음 재시작 시 적용)|GOMEMLIMIT fijado en {v} (activo al reiniciar)|GOMEMLIMIT défini sur {v} (au prochain redémarrage)|GOMEMLIMIT auf {v} gesetzt (ab nächstem Neustart)|GOMEMLIMIT {v} ayarlandı (sonraki başlatmada etkin)|Đã đặt GOMEMLIMIT {v} (hiệu lực khi khởi động lại)|GOMEMLIMIT definido para {v} (ativo no próximo reinício)',
  flushBtn: '释放插件缓存|釋放外掛快取|Flush Plugin Cache|キャッシュ解放|플러그인 캐시 비우기|Liberar caché|Vider le cache|Plugin-Cache leeren|Önbelleği Temizle|Xả bộ nhớ đệm plugin|Limpar cache do plugin',
  flushDoneRss: '缓存已释放：{before} → {after}|快取已釋放：{before} → {after}|Cache flushed: {before} → {after}|キャッシュ解放: {before} → {after}|캐시 해제: {before} → {after}|Caché liberada: {before} → {after}|Cache libéré : {before} → {after}|Cache geleert: {before} → {after}|Önbellek temizlendi: {before} → {after}|Đã xả bộ nhớ đệm: {before} → {after}|Cache liberado: {before} → {after}',
  flushDone: '插件可回收缓存已释放|外掛可回收快取已釋放|Reclaimable plugin cache flushed|プラグインキャッシュを解放しました|플러그인 캐시를 해제했습니다|Caché recuperable liberada|Cache plugin libéré|Plugin-Cache geleert|Eklenti önbelleği temizlendi|Đã giải phóng bộ nhớ đệm plugin|Cache recuperável do plugin liberado',
  flushBusy: '遥测采集中，稍后再试|遙測採集中，稍後再試|Telemetry busy, try again shortly|テレメトリ収集中です。少し後で再試行してください|원격 측정 수집 중입니다. 잠시 후 다시 시도하세요|Telemetría ocupada, inténtalo en un momento|Télémétrie occupée, réessayez sous peu|Telemetrie aktiv, bitte kurz warten|Telemetri meşgul, biraz sonra tekrar deneyin|Đo từ xa đang bận, thử lại sau|Telemetria ocupada, tente novamente em breve',
  compactBtn: '/compact 压缩当前会话|/compact 壓縮目前對話|/compact Current Chat|/compact 会話を圧縮|/compact 현재 대화 압축|/compact Compactar chat|/compact Compacter|/compact Komprimieren|/compact Sıkıştır|/compact Nén chat này|/compact Compactar chat',
  compactFilled: '已在输入框填入 /compact，按回车即可压缩当前会话。|已在輸入框填入 /compact，按 Enter 即可壓縮目前對話。|Inserted /compact in composer; press Enter to compact.|入力欄に /compact を入力しました。Enter で圧縮できます。|입력창에 /compact를 채웠습니다. Enter로 압축하세요.|/compact insertado en el editor; pulsa Enter para compactar.|/compact inséré ; appuyez sur Entrée pour compacter.|/compact eingefügt; mit Enter ausführen.|Girişe /compact yazıldı; sıkıştırmak için Enter’a basın.|Đã điền /compact vào khung nhập; nhấn Enter để nén.|/compact inserido no editor; pressione Enter para compactar.',
  compactHasDraft: '输入框已有草稿（已保留），发送或清空后输入 /compact。|輸入框已有草稿（已保留），送出或清空後輸入 /compact。|Draft preserved; send or clear it, then enter /compact.|下書きを保持しました。送信後に /compact を入力してください。|기존 초안을 보존했습니다. 비운 뒤 /compact를 입력하세요.|Borrador conservado; envíalo o bórralo y escribe /compact.|Brouillon conservé ; videz-le puis saisissez /compact.|Entwurf behalten; danach /compact eingeben.|Taslak korundu; temizledikten sonra /compact yazın.|Đã giữ bản nháp; hãy gửi hoặc xóa rồi nhập /compact.|Rascunho preservado; envie ou limpe antes de digitar /compact.',
  compactNoEditor: '请切入对话页并在输入框输入 /compact 发送。|請切入對話頁並於輸入框輸入 /compact 送出。|Open a chat view and enter /compact in the composer.|会話画面を開き、入力欄で /compact を送信してください。|대화 화면을 열고 입력창에 /compact를 전송하세요.|Abre un chat y envía /compact en el editor.|Ouvrez un chat et envoyez /compact.|Chat öffnen und /compact im Eingabefeld senden.|Bir sohbet açıp giriş alanına /compact yazın.|Mở giao diện trò chuyện và gửi /compact trong khung nhập.|Abra um chat e envie /compact no editor.',
};

export const GUARD_I18N = Object.freeze(
  Object.fromEntries(
    STORAGE_GUARD_LOCALES.map((loc, idx) => [
      loc,
      Object.freeze(Object.fromEntries(Object.entries(I18N_ROWS).map(([key, row]) => [key, row.split('|')[idx]]))),
    ])
  )
);

export function getStorageGuardLocaleStrings(lang = 'en') {
  const norm = normalizeGuardLocale(lang, 'en');
  return GUARD_I18N[norm] || GUARD_I18N.en;
}
