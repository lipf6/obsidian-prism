// 存储明细工作台 11 语种国际化字典、标题凭据脱敏与明细报告格式化模块
import _sl from '../../src/utils/service-locale.cjs';

const { SUPPORTED_SERVICE_LOCALES, normalizeServiceLocale } = _sl;

const DEFAULT_SUBAGENT_MAX_AGE_HOURS = 2;
const REPORT_URL_CREDENTIALS_RE = /https?:\/\/[^/\s:@]+:[^/\s@]+@/gi;
const REPORT_URL_SECRET_QUERY_RE = /([?&](?:token|auth|signature|key|secret)=)[^&\s#"']+/gi;
const REPORT_BEARER_RE = /\bBearer\s+[A-Za-z0-9._\-]{8,}\b/gi;
const REPORT_SECRET_TOKEN_RE = /(?:(?:sk|rk|pk|ak)[_-][A-Za-z0-9_\-]{6,}|AIza[A-Za-z0-9_\-]{12,}|AKIA[0-9A-Z]{12,}|xai-[A-Za-z0-9_\-]{8,}|ghp_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{12,})/gi;

export function sanitizeTitleForReport(raw) {
  return String(raw || '')
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(REPORT_URL_CREDENTIALS_RE, 'https://***@')
    .replace(REPORT_URL_SECRET_QUERY_RE, '$1[REDACTED]')
    .replace(REPORT_BEARER_RE, 'Bearer [REDACTED]')
    .replace(REPORT_SECRET_TOKEN_RE, '[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
}

const STORAGE_WB_I18N = {
  'zh-CN': { summary: '存储明细与无损归档工作台', archiveOldMain: '含 >14 天旧主对话', restoreBtn: '生成离线还原脚本', refreshBtn: '刷新', restoreReadyTpl: '还原脚本就绪（{0}）：{1}（退出 Antigravity 后运行）', oldMainReadyTpl: '旧主对话归档脚本就绪（可归档 {0} 项 / {1}）：{2}（退出 Antigravity 后运行）', breakdown: '空间构成', main: '主对话', subagent: '隐藏子代理', wal: 'WAL 日志', unknown: '未索引', lsMem: '后台服务内存', archivable: '可安全归档', archSub: '已结束子代理', archOld: '>14 天旧主对话（保留最近 20 条）', topTitle: '体积 Top 5 会话（只读）', batchTitle: '历史无损归档批次', none: '暂无', hint: '安全原则：只移动不删除，支持按批次无损还原；离线脚本请在退出 Antigravity 后运行。' },
  'zh-TW': { summary: '儲存明細與無損封存工作台', archiveOldMain: '含 >14 天舊主對話', restoreBtn: '產生離線還原腳本', refreshBtn: '重新整理', restoreReadyTpl: '還原腳本就緒（{0}）：{1}（退出 Antigravity 後執行）', oldMainReadyTpl: '舊主對話封存腳本就緒（可封存 {0} 項 / {1}）：{2}（退出 Antigravity 後執行）', breakdown: '空間構成', main: '主對話', subagent: '隱藏子代理', wal: 'WAL 日誌', unknown: '未索引', lsMem: '背景服務記憶體', archivable: '可安全封存', archSub: '已結束子代理', archOld: '>14 天舊主對話（保留最近 20 筆）', topTitle: '體積 Top 5 會話（唯讀）', batchTitle: '歷史無損封存批次', none: '暫無', hint: '安全原則：只移動不刪除，支援按批次無損還原；離線腳本請在退出 Antigravity 後執行。' },
  en: { summary: 'Storage Details & Lossless Archive Workbench', archiveOldMain: 'Include >14d Main', restoreBtn: 'Offline Restore Script', refreshBtn: 'Refresh', restoreReadyTpl: 'Restore script ready ({0}): {1} (quit Antigravity first)', oldMainReadyTpl: 'Old-main archive script ready ({0} items / {1}): {2} (quit Antigravity first)', breakdown: 'Breakdown', main: 'Main', subagent: 'Subagents', wal: 'WAL', unknown: 'Unindexed', lsMem: 'Background RAM', archivable: 'Archivable', archSub: 'Finished subagents', archOld: 'Old main >14d (keeps latest 20)', topTitle: 'Top 5 Largest Conversations (Read-only)', batchTitle: 'Lossless Archive Batches', none: 'None', hint: 'Zero-loss policy: move-only with manifest.json for per-batch restore; quit Antigravity before running helper scripts.' },
  ja: { summary: 'ストレージ詳細・無損失アーカイブ管理', archiveOldMain: '>14日前の主会話も含む', restoreBtn: 'オフライン復元スクリプト', refreshBtn: '更新', restoreReadyTpl: '復元スクリプト準備完了（{0}）：{1}（Antigravity 終了後に実行）', oldMainReadyTpl: '旧主会話スクリプト準備完了（{0} 件 / {1}）：{2}（Antigravity 終了後に実行）', breakdown: '容量内訳', main: '主会話', subagent: 'サブエージェント', wal: 'WAL', unknown: '未分類', lsMem: 'バックグラウンドメモリ', archivable: '安全にアーカイブ可能', archSub: '完了済みサブエージェント', archOld: '>14日前の主会話（最新20件保持）', topTitle: '容量 Top 5 会話（参照のみ）', batchTitle: '過去の無損失アーカイブバッチ', none: 'なし', hint: '安全方針：削除せず移動のみ（manifest.json 付でバッチ別復元可）。スクリプト実行前に Antigravity を終了してください。' },
  ko: { summary: '저장소 상세 및 무손실 아카이브 작업대', archiveOldMain: '14일 초과 기본 대화 포함', restoreBtn: '오프라인 복원 스크립트', refreshBtn: '새로고침', restoreReadyTpl: '복원 스크립트 준비됨 ({0}): {1} (Antigravity 종료 후 실행)', oldMainReadyTpl: '이전 기본 대화 스크립트 준비됨 ({0}건 / {1}): {2} (Antigravity 종료 후 실행)', breakdown: '용량 구성', main: '기본 대화', subagent: '서브에이전트', wal: 'WAL 로그', unknown: '미색인', lsMem: '백그라운드 메모리', archivable: '안전 아카이브 가능', archSub: '종료된 서브에이전트', archOld: '14일 초과 기본 대화 (최근 20개 유지)', topTitle: '용량 Top 5 대화 (읽기 전용)', batchTitle: '무손실 아카이브 배치 기록', none: '없음', hint: '무손실 원칙: 삭제 없이 이동만 수행하며 배치별 복원을 지원합니다. 스크립트 실행 전 Antigravity를 종료하세요.' },
  es: { summary: 'Detalles de almacenamiento y archivo sin pérdida', archiveOldMain: 'Incluir chats >14 d', restoreBtn: 'Script de restauración', refreshBtn: 'Actualizar', restoreReadyTpl: 'Script de restauración listo ({0}): {1} (cierra Antigravity primero)', oldMainReadyTpl: 'Script de chats >14 d listo ({0} elem. / {1}): {2} (cierra Antigravity primero)', breakdown: 'Desglose', main: 'Principales', subagent: 'Subagentes', wal: 'WAL', unknown: 'Sin indexar', lsMem: 'RAM en segundo plano', archivable: 'Archivable', archSub: 'Subagentes finalizados', archOld: 'Chats principales >14 d (conserva 20 recientes)', topTitle: 'Top 5 conversaciones por tamaño (solo lectura)', batchTitle: 'Lotes de archivo sin pérdida', none: 'Ninguno', hint: 'Política sin pérdida: solo mover con manifest.json y restauración por lote; cierra Antigravity antes de ejecutar scripts.' },
  fr: { summary: 'Détails de stockage et archivage sans perte', archiveOldMain: 'Inclure chats >14 j', restoreBtn: 'Script de restauration', refreshBtn: 'Actualiser', restoreReadyTpl: 'Script de restauration prêt ({0}) : {1} (fermez Antigravity d’abord)', oldMainReadyTpl: 'Script chats >14 j prêt ({0} élém. / {1}) : {2} (fermez Antigravity d’abord)', breakdown: 'Répartition', main: 'Principales', subagent: 'Sous-agents', wal: 'WAL', unknown: 'Non indexés', lsMem: 'RAM arrière-plan', archivable: 'Archivable', archSub: 'Sous-agents terminés', archOld: 'Chats principaux >14 j (garde les 20 derniers)', topTitle: 'Top 5 des conversations les plus volumineuses (lecture seule)', batchTitle: 'Lots d’archivage sans perte', none: 'Aucun', hint: 'Politique sans perte : déplacement seul avec manifest.json et restauration par lot ; fermez Antigravity avant d’exécuter les scripts.' },
  de: { summary: 'Speicherdetails & verlustfreie Archiv-Werkbank', archiveOldMain: 'Hauptchats >14 T. einschließen', restoreBtn: 'Offline-Wiederherstellungsskript', refreshBtn: 'Aktualisieren', restoreReadyTpl: 'Wiederherstellungsskript bereit ({0}): {1} (Antigravity vorher beenden)', oldMainReadyTpl: 'Archivskript >14 T. bereit ({0} Einträge / {1}): {2} (Antigravity vorher beenden)', breakdown: 'Aufschlüsselung', main: 'Hauptchats', subagent: 'Subagenten', wal: 'WAL', unknown: 'Nicht indiziert', lsMem: 'Hintergrund-RAM', archivable: 'Archivierbar', archSub: 'Beendete Subagenten', archOld: 'Alte Hauptchats >14 T. (behält letzte 20)', topTitle: 'Top 5 größte Unterhaltungen (nur Lesen)', batchTitle: 'Verlustfreie Archivstapel', none: 'Keine', hint: 'Verlustfrei-Richtlinie: nur Verschieben mit manifest.json und stapelweiser Wiederherstellung; Antigravity vor Skriptstart schließen.' },
  tr: { summary: 'Depolama ayrıntıları ve kayıpsız arşiv çalışma alanı', archiveOldMain: '14 günden eski ana sohbetleri dahil et', restoreBtn: 'Çevrimdışı geri yükleme betiği', refreshBtn: 'Yenile', restoreReadyTpl: 'Geri yükleme betiği hazır ({0}): {1} (önce Antigravity’yi kapatın)', oldMainReadyTpl: 'Arşiv betiği hazır ({0} öğe / {1}): {2} (önce Antigravity’yi kapatın)', breakdown: 'Dağılım', main: 'Ana sohbetler', subagent: 'Alt ajanlar', wal: 'WAL', unknown: 'Dizine eklenmemiş', lsMem: 'Arka plan belleği', archivable: 'Arşivlenebilir', archSub: 'Tamamlanan alt ajanlar', archOld: '14 günden eski ana sohbetler (son 20 sohbet korunur)', topTitle: 'En büyük 5 sohbet (salt okunur)', batchTitle: 'Kayıpsız arşiv grupları', none: 'Yok', hint: 'Kayıpsız ilke: yalnızca manifest.json ile taşıma ve toplu geri yükleme; betikleri çalıştırmadan önce Antigravity’yi kapatın.' },
  vi: { summary: 'Chi tiết lưu trữ & Storage Workbench không mất dữ liệu', archiveOldMain: 'Gồm hội thoại chính >14 ngày', restoreBtn: 'Script khôi phục ngoại tuyến', refreshBtn: 'Làm mới', restoreReadyTpl: 'Script khôi phục sẵn sàng ({0}): {1} (thoát Antigravity trước)', oldMainReadyTpl: 'Script lưu trữ hội thoại cũ sẵn sàng ({0} mục / {1}): {2} (thoát Antigravity trước)', breakdown: 'Phân bổ', main: 'Hội thoại chính', subagent: 'Subagent', wal: 'WAL', unknown: 'Chưa lập chỉ mục', lsMem: 'RAM nền', archivable: 'Có thể lưu trữ', archSub: 'Subagent đã xong', archOld: 'Hội thoại chính >14 ngày (giữ 20 gần nhất)', topTitle: 'Top 5 hội thoại lớn nhất (chỉ đọc)', batchTitle: 'Các batch lưu trữ không mất dữ liệu', none: 'Không có', hint: 'Nguyên tắc không mất dữ liệu: chỉ di chuyển kèm manifest.json để khôi phục từng lô; hãy thoát Antigravity trước khi chạy script.' },
  'pt-BR': { summary: 'Detalhes de Armazenamento e Arquivamento Sem Perdas', archiveOldMain: 'Incluir conversas >14 d', restoreBtn: 'Script de restauração offline', refreshBtn: 'Atualizar', restoreReadyTpl: 'Script de restauração pronto ({0}): {1} (feche o Antigravity antes)', oldMainReadyTpl: 'Script de conversas >14 d pronto ({0} itens / {1}): {2} (feche o Antigravity antes)', breakdown: 'Detalhamento', main: 'Principais', subagent: 'Subagentes', wal: 'WAL', unknown: 'Não indexado', lsMem: 'RAM em segundo plano', archivable: 'Arquivável', archSub: 'Subagentes concluídos', archOld: 'Conversas principais >14 d (mantém últimas 20)', topTitle: 'Top 5 maiores conversas (somente leitura)', batchTitle: 'Lotes de arquivamento sem perdas', none: 'Nenhum', hint: 'Política sem perdas: apenas mover com manifest.json para restauração por lote; feche o Antigravity antes de executar.' },
};

export const WORKBENCH_SUPPORTED_LANGS = SUPPORTED_SERVICE_LOCALES;

export function normalizeWorkbenchLang(lang = 'en') {
  return normalizeServiceLocale(lang, 'en');
}

export function getStorageWorkbenchLabels(lang = 'en') {
  return STORAGE_WB_I18N[normalizeWorkbenchLang(lang)] || STORAGE_WB_I18N.en;
}

function fmtSizeMb(mb) {
  const n = Number(mb) || 0;
  return n >= 1024 ? `${(n / 1024).toFixed(2)} GB` : `${n.toFixed(1)} MB`;
}

export function formatStorageDetailReport(detail = {}, lang = 'en', opts = {}) {
  const L = getStorageWorkbenchLabels(lang);
  const sanitizeTitle = typeof opts?.sanitizeTitle === 'function' ? opts.sanitizeTitle : sanitizeTitleForReport;
  const defaultSubHours = Number.isFinite(Number(opts?.defaultSubagentMaxAgeHours))
    ? Number(opts.defaultSubagentMaxAgeHours)
    : DEFAULT_SUBAGENT_MAX_AGE_HOURS;
  const lines = [];
  const unkPart = Number(detail.unknownCount) > 0 ? ` · ${L.unknown} ${detail.unknownCount} (${fmtSizeMb(detail.unknownMb)})` : '';
  const lsMemPart = Number(detail.lsMemoryMb) > 0 ? ` · ${L.lsMem} ${fmtSizeMb(detail.lsMemoryMb)}` : '';
  const subHours = Number.isFinite(Number(detail.subagentMaxAgeHours))
    ? Number(detail.subagentMaxAgeHours)
    : defaultSubHours;
  lines.push(
    `${L.breakdown}: ${fmtSizeMb(detail.totalMb)} (${detail.conversationCount || 0}) | ${L.main} ${detail.mainCount || 0} (${fmtSizeMb(detail.mainMb)}) · ${L.subagent} ${detail.subagentCount || 0} (${fmtSizeMb(detail.subagentMb)}) · ${L.wal} ${fmtSizeMb(detail.walMb)}${unkPart}${lsMemPart}`
  );
  lines.push(
    `${L.archivable}: ${L.archSub} (>${subHours}h) ${detail.archivableSubagentCount || 0} (${fmtSizeMb(detail.archivableSubagentMb)}) | ${L.archOld} ${detail.archivableOldMainCount || 0} (${fmtSizeMb(detail.archivableOldMainMb)})`
  );
  lines.push('');
  lines.push(`${L.topTitle}:`);
  const top = Array.isArray(detail.topConsumers) ? detail.topConsumers : [];
  if (top.length === 0) {
    lines.push(`  - ${L.none}`);
  } else {
    top.forEach((it, idx) => {
      const tag = it.kind === 'subagent' ? L.subagent : it.kind === 'main' ? L.main : L.unknown;
      const safeTitle = sanitizeTitle(it.title);
      const titlePart = safeTitle ? ` · ${safeTitle}` : ` · ${String(it.id || '').slice(0, 8)}`;
      const agePart = Number.isFinite(it.ageDays) ? ` · ${Math.round(it.ageDays)}d` : '';
      lines.push(`  ${idx + 1}. [${tag}] ${fmtSizeMb(it.mb)}${agePart}${titlePart}`);
    });
  }
  lines.push('');
  lines.push(`${L.batchTitle}:`);
  const batches = Array.isArray(detail.batches) ? detail.batches : [];
  if (batches.length === 0) {
    lines.push(`  - ${L.none}`);
  } else {
    batches.forEach((b) => {
      const ts = b.createdAt ? ` · ${String(b.createdAt).slice(0, 16).replace('T', ' ')}` : '';
      lines.push(`  - ${b.batchName} (${b.movedCount || 0} / ${fmtSizeMb(b.movedMb)} · ${b.status || 'completed'}${ts})`);
    });
  }
  lines.push('');
  lines.push(L.hint);
  return lines.join('\n');
}
