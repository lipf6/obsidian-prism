// Obsidian Prism — Effort Slider Settings 9-Locale Dictionary (UMD, 0 CJK in non-CJK locales)
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && typeof module.exports === 'object') module.exports = api;
  if (root && typeof root === 'object') root.__agEffortSliderI18n = api;
  if (typeof globalThis === 'object' && globalThis) globalThis.__agEffortSliderI18n = api;
  if (typeof window === 'object' && window) window.__agEffortSliderI18n = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var KEYS = [
    'motionLbl', 'fastLbl', 'fastHint', 'quickLbl', 'quickHint', 'fullLbl', 'fullHint',
    'ticksLbl', 'hiLbl', 'hiHint', 'dimLbl', 'dimHint', 'hidLbl', 'hidHint',
    'copyBtn', 'copiedBtn', 'resetBtn', 'closeBtn',
  ];

  function pack(vals) {
    var out = {};
    for (var i = 0; i < KEYS.length; i += 1) out[KEYS[i]] = vals[i];
    return Object.freeze(out);
  }

  var EFFORT_SETTINGS_I18N = Object.freeze({
    'zh-CN': pack([
      '动画效果',
      '快速动画', '拨过 1/3 即切档 · ~70ms 快速吸附',
      '简洁动画', '无过渡 · 直接跳档',
      '完整动画', '匀变速追赶 + 星尘渐亮',
      '已到达档位的刻度点',
      '亮白显示', '默认 · 已滑过档位高亮',
      '与未到达同色', '所有刻度点保持柔和半透明',
      '隐藏', '不显示任何刻度点',
      '复制诊断', '已复制', '恢复默认', '关闭',
    ]),
    'zh-TW': pack([
      '動畫效果',
      '快速動畫', '撥過 1/3 即切檔 · ~70ms 快速吸附',
      '簡潔動畫', '無過渡 · 直接跳檔',
      '完整動畫', '勻變速追趕 + 星塵漸亮',
      '已到達檔位的刻度點',
      '亮白顯示', '預設 · 已滑過檔位高亮',
      '與未到達同色', '所有刻度點保持柔和半透明',
      '隱藏', '不顯示任何刻度點',
      '複製診斷', '已複製', '恢復預設', '關閉',
    ]),
    en: pack([
      'Animation',
      'Fast', 'Snaps after 1/3 travel (~70ms)',
      'Instant', 'No transition, immediate jump',
      'Full', 'Smooth physics catch-up + starfield',
      'Reached Tick Marks',
      'Bright', 'Default: highlight reached ticks',
      'Muted', 'Keep all ticks softly muted',
      'Hidden', 'Hide all tick marks',
      'Copy Debug', 'Copied', 'Reset', 'Close',
    ]),
    ja: pack([
      'アニメーション',
      '高速', '1/3 で素早く吸着 (~70ms)',
      '即時', 'トランジションなしで即切替',
      'フル', '滑らかな物理追従 + スターダスト',
      '到達済み目盛り',
      'ハイライト', '既定 · 到達済み目盛りを強調表示',
      '控えめ', 'すべての目盛りを半透明で統一',
      '非表示', '目盛りを表示しない',
      '診断コピー', 'コピー済', 'リセット', '閉じる',
    ]),
    ko: pack([
      '애니메이션',
      '빠름', '1/3 이동 시 즉시 스냅 (~70ms)',
      '즉시', '전환 없이 바로 단계 이동',
      '전체', '부드러운 물리 추격 + 별빛 효과',
      '도달한 눈금 표시',
      '밝게', '기본 · 지나온 단계 눈금 강조',
      '은은하게', '모든 눈금을 부드럽게 유지',
      '숨김', '모든 눈금 숨기기',
      '진단 복사', '복사됨', '초기화', '닫기',
    ]),
    es: pack([
      'Animación',
      'Rápida', 'Ajusta tras 1/3 del recorrido (~70 ms)',
      'Instantánea', 'Sin transición, salto inmediato',
      'Completa', 'Física suave y brillo estelar',
      'Marcas alcanzadas',
      'Brillantes', 'Predet.: resaltar marcas alcanzadas',
      'Suaves', 'Mantener todas las marcas atenuadas',
      'Ocultas', 'Ocultar todas las marcas',
      'Copiar dep.', 'Copiado', 'Restablecer', 'Cerrar',
    ]),
    fr: pack([
      'Animation',
      'Rapide', 'Aimantation après 1/3 (~70 ms)',
      'Instantanée', 'Sans transition, saut direct',
      'Complète', 'Physique fluide et poussière d’étoiles',
      'Repères atteints',
      'Lumineux', 'Défaut : éclairer les repères atteints',
      'Discrets', 'Garder tous les repères discrets',
      'Masqués', 'Masquer tous les repères',
      'Copier diag.', 'Copié', 'Réinitialiser', 'Fermer',
    ]),
    de: pack([
      'Animation',
      'Schnell', 'Rastet nach 1/3 Weg ein (~70 ms)',
      'Sofort', 'Ohne Übergang, direkter Sprung',
      'Voll', 'Sanfte Physik + Sternenstaub',
      'Erreichte Skalenpunkte',
      'Hell', 'Standard: erreichte Punkte hervorheben',
      'Dezent', 'Alle Punkte einheitlich dezent',
      'Ausblenden', 'Alle Skalenpunkte ausblenden',
      'Diagnose', 'Kopiert', 'Zurücksetzen', 'Schließen',
    ]),
    tr: pack([
      'Animasyon',
      'Hızlı', '1/3 kaydırmada hızla kilitlenir (~70 ms)',
      'Anında', 'Geçişsiz, doğrudan kademe atlama',
      'Tam', 'Akıcı fizik takibi ve yıldız parıltısı',
      'Ulaşılan Kademe Noktaları',
      'Parlak', 'Varsayılan: ulaşılan noktaları vurgula',
      'Soluk', 'Tüm noktaları yumuşak tonda tut',
      'Gizli', 'Tüm kademe noktalarını gizle',
      'Tanı Kopyala', 'Kopyalandı', 'Sıfırla', 'Kapat',
    ]),
    vi: pack([
      'Hiệu ứng',
      'Nhanh', 'Tự khớp sau 1/3 hành trình (~70ms)',
      'Tức thì', 'Không chuyển cảnh, nhảy mức ngay',
      'Đầy đủ', 'Vật lý mượt mà + bụi sao lấp lánh',
      'Điểm đánh dấu đã đạt',
      'Sáng rõ', 'Mặc định: làm nổi các mốc đã qua',
      'Dịu nhẹ', 'Giữ mọi mốc mờ dịu đồng đều',
      'Ẩn', 'Ẩn toàn bộ điểm đánh dấu',
      'Chép chẩn đoán', 'Đã chép', 'Đặt lại', 'Đóng',
    ]),
    'pt-BR': pack([
      'Animação',
      'Rápida', 'Encaixa após 1/3 do trajeto (~70 ms)',
      'Instantânea', 'Sem transição, salto imediato',
      'Completa', 'Física suave + brilho estelar',
      'Marcas Alcançadas',
      'Brilhantes', 'Padrão: destacar marcas alcançadas',
      'Suaves', 'Manter todas as marcas discretas',
      'Ocultas', 'Ocultar todas as marcas',
      'Copiar Diag.', 'Copiado', 'Redefinir', 'Fechar',
    ]),
  });

  function getPack(lang) {
    return EFFORT_SETTINGS_I18N[lang] || EFFORT_SETTINGS_I18N.en;
  }

  return Object.freeze({
    EFFORT_SETTINGS_I18N: EFFORT_SETTINGS_I18N,
    getPack: getPack,
  });
});
