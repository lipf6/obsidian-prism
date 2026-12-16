// Obsidian Prism — Channel 7 v4 Home Minimalist Gallery Plaque Module
// Pure DOM API (0 HTML string sinks), 6 anti-translation attributes, 9-locale plain-language copy (0 jargon, 0 CJK in non-CJK),
// dynamic --ag-prism-wp-plaque-left sidebar avoidance, auto-hide in conversation scene, full destroy when disabled.

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const colorMod =
    G.__agPrismWpOpticsColor ||
    (typeof window !== 'undefined' && window.__agPrismWpOpticsColor) ||
    (typeof require === 'function' ? require('./optics-color.js') : null);
  const dnaMod =
    G.__agPrismWpOpticsDna ||
    (typeof window !== 'undefined' && window.__agPrismWpOpticsDna) ||
    (typeof require === 'function' ? require('./optics-dna.js') : null);

  const { clampNum } = colorMod;
  const { buildFallbackPalette, buildFallbackDna } = dnaMod;

  const WALLPAPER_PLAQUE_ID = 'ag-prism-wp-plaque';

  // 9-locale plain-language labels for the Home Minimalist Gallery Plaque (0 engineering jargon, 0 CJK in non-CJK)
  const PLAQUE_I18N = Object.freeze({
    'zh-CN': {
      'anime-vibrant': '绚彩动漫',
      'dark-neon': '静谧暗夜',
      'bright-scenic': '明亮风景',
      'minimal-editorial': '极简画册',
      tone_crimson: '绯红',
      tone_cobalt: '钴蓝',
      tone_emerald: '翠绿',
      tone_amber: '琥珀',
      tone_violet: '暮紫',
      tone_cyan: '青岚',
      tone_rose: '樱粉',
      tone_silver: '银霜',
      peek: '按住透视',
      hide: '隐藏铭牌',
      builtin_obsidian: '黑曜焦散',
      builtin_caustics: '黑曜焦散',
      builtin_daylight: '晴昼百叶',
      builtin_mica: '液态云母',
      builtin_monolith: '晨曦经纬',
      untitled: '当前壁纸',
    },
    'zh-TW': {
      'anime-vibrant': '絢彩動漫',
      'dark-neon': '靜謐暗夜',
      'bright-scenic': '明亮風景',
      'minimal-editorial': '極簡畫冊',
      tone_crimson: '緋紅',
      tone_cobalt: '鈷藍',
      tone_emerald: '翠綠',
      tone_amber: '琥珀',
      tone_violet: '暮紫',
      tone_cyan: '青嵐',
      tone_rose: '櫻粉',
      tone_silver: '銀霜',
      peek: '按住透視',
      hide: '隱藏銘牌',
      builtin_obsidian: '黑曜焦散',
      builtin_caustics: '黑曜焦散',
      builtin_daylight: '晴晝百葉',
      builtin_mica: '液態雲母',
      builtin_monolith: '晨曦經緯',
      untitled: '目前桌布',
    },
    en: {
      'anime-vibrant': 'Vibrant Anime',
      'dark-neon': 'Midnight Neon',
      'bright-scenic': 'Bright Scenic',
      'minimal-editorial': 'Minimal Gallery',
      tone_crimson: 'Crimson',
      tone_cobalt: 'Cobalt',
      tone_emerald: 'Emerald',
      tone_amber: 'Amber',
      tone_violet: 'Violet',
      tone_cyan: 'Cyan',
      tone_rose: 'Rose',
      tone_silver: 'Silver',
      peek: 'Hold to Peek',
      hide: 'Hide Plaque',
      builtin_obsidian: 'Obsidian Caustics',
      builtin_caustics: 'Obsidian Caustics',
      builtin_daylight: 'Daylight Blinds',
      builtin_mica: 'Liquid Mica',
      builtin_monolith: 'Monolith Meridian',
      untitled: 'Active Artwork',
    },
    ja: {
      'anime-vibrant': '彩りアニメ',
      'dark-neon': '静寂ナイト',
      'bright-scenic': '明るい風景',
      'minimal-editorial': 'ミニマル画集',
      tone_crimson: '緋色',
      tone_cobalt: 'コバルト',
      tone_emerald: '翡翠',
      tone_amber: '琥珀',
      tone_violet: '菫色',
      tone_cyan: '水色',
      tone_rose: '桜色',
      tone_silver: '銀白',
      peek: '長押しで透視',
      hide: 'プレート非表示',
      builtin_obsidian: '黒曜コースティクス',
      builtin_caustics: '黒曜コースティクス',
      builtin_daylight: '陽光ブラインド',
      builtin_mica: 'リキッドマイカ',
      builtin_monolith: '暁メリディアン',
      untitled: '現在の壁紙',
    },
    ko: {
      'anime-vibrant': '선명한 애니',
      'dark-neon': '고요한 밤빛',
      'bright-scenic': '밝은 풍경',
      'minimal-editorial': '미니멀 화보',
      tone_crimson: '진홍',
      tone_cobalt: '코발트',
      tone_emerald: '비취',
      tone_amber: '호박',
      tone_violet: '보라',
      tone_cyan: '청록',
      tone_rose: '장미',
      tone_silver: '은빛',
      peek: '눌러서 보기',
      hide: '명패 숨기기',
      builtin_obsidian: '흑요석 커스틱스',
      builtin_caustics: '흑요석 커스틱스',
      builtin_daylight: '햇살 블라인드',
      builtin_mica: '리퀴드 마이카',
      builtin_monolith: '새벽 자오선',
      untitled: '현재 배경화면',
    },
    es: {
      'anime-vibrant': 'Anime Vivo',
      'dark-neon': 'Noche Neon',
      'bright-scenic': 'Paisaje Claro',
      'minimal-editorial': 'Galeria Minimal',
      tone_crimson: 'Carmesi',
      tone_cobalt: 'Cobalto',
      tone_emerald: 'Esmeralda',
      tone_amber: 'Ambar',
      tone_violet: 'Violeta',
      tone_cyan: 'Cian',
      tone_rose: 'Rosa',
      tone_silver: 'Plata',
      peek: 'Mantener vista',
      hide: 'Ocultar placa',
      builtin_obsidian: 'Causticas Obsidiana',
      builtin_caustics: 'Causticas Obsidiana',
      builtin_daylight: 'Persianas de Dia',
      builtin_mica: 'Mica Liquida',
      builtin_monolith: 'Meridiano Alba',
      untitled: 'Fondo actual',
    },
    fr: {
      'anime-vibrant': 'Anime Vif',
      'dark-neon': 'Nuit Neon',
      'bright-scenic': 'Paysage Clair',
      'minimal-editorial': 'Galerie Epuree',
      tone_crimson: 'Carmin',
      tone_cobalt: 'Cobalt',
      tone_emerald: 'Emeraude',
      tone_amber: 'Ambre',
      tone_violet: 'Violet',
      tone_cyan: 'Cyan',
      tone_rose: 'Rose',
      tone_silver: 'Argent',
      peek: 'Maintenir apercu',
      hide: 'Masquer plaque',
      builtin_obsidian: 'Caustiques Obsidienne',
      builtin_caustics: 'Caustiques Obsidienne',
      builtin_daylight: 'Stores Lumiere',
      builtin_mica: 'Mica Liquide',
      builtin_monolith: 'Meridien Aube',
      untitled: 'Fond actuel',
    },
    de: {
      'anime-vibrant': 'Farbiger Anime',
      'dark-neon': 'Nacht-Neon',
      'bright-scenic': 'Helle Landschaft',
      'minimal-editorial': 'Minimal-Galerie',
      tone_crimson: 'Karmin',
      tone_cobalt: 'Kobalt',
      tone_emerald: 'Smaragd',
      tone_amber: 'Bernstein',
      tone_violet: 'Violett',
      tone_cyan: 'Zyan',
      tone_rose: 'Rose',
      tone_silver: 'Silber',
      peek: 'Halten fur Vorschau',
      hide: 'Plakette ausblenden',
      builtin_obsidian: 'Obsidian-Kaustik',
      builtin_caustics: 'Obsidian-Kaustik',
      builtin_daylight: 'Tageslicht-Jalousien',
      builtin_mica: 'Flussiger Glimmer',
      builtin_monolith: 'Morgen-Meridian',
      untitled: 'Aktuelles Bild',
    },
    tr: {
      'anime-vibrant': 'Canlı Anime',
      'dark-neon': 'Gece Neonu',
      'bright-scenic': 'Aydınlık Manzara',
      'minimal-editorial': 'Minimal Galeri',
      tone_crimson: 'Kızıl',
      tone_cobalt: 'Kobalt',
      tone_emerald: 'Zümrüt',
      tone_amber: 'Kehribar',
      tone_violet: 'Menekşe',
      tone_cyan: 'Camgöbeği',
      tone_rose: 'Gül',
      tone_silver: 'Gümüş',
      peek: 'Aslını Gör',
      hide: 'Plakayı Gizle',
      builtin_obsidian: 'Obsidyen Kostik',
      builtin_caustics: 'Obsidyen Kostik',
      builtin_daylight: 'Gündüz Panjuru',
      builtin_mica: 'Sıvı Mika',
      builtin_monolith: 'Monolit Meridyeni',
      untitled: 'Etkin Eser',
    },
    vi: {
      'anime-vibrant': 'Anime rực rỡ',
      'dark-neon': 'Neon đêm',
      'bright-scenic': 'Phong cảnh sáng',
      'minimal-editorial': 'Phòng tranh tối giản',
      tone_crimson: 'Đỏ thẫm',
      tone_cobalt: 'Xanh coban',
      tone_emerald: 'Ngọc lục bảo',
      tone_amber: 'Hổ phách',
      tone_violet: 'Tím',
      tone_cyan: 'Xanh lơ',
      tone_rose: 'Hồng',
      tone_silver: 'Bạc',
      peek: 'Xem ảnh gốc',
      hide: 'Ẩn thẻ',
      builtin_obsidian: 'Obsidian Caustics',
      builtin_caustics: 'Obsidian Caustics',
      builtin_daylight: 'Rèm nắng',
      builtin_mica: 'Mica lỏng',
      builtin_monolith: 'Kinh tuyến Monolith',
      untitled: 'Tác phẩm hiện tại',
    },
    'pt-BR': {
      'anime-vibrant': 'Anime Vibrante',
      'dark-neon': 'Neon Noturno',
      'bright-scenic': 'Paisagem Clara',
      'minimal-editorial': 'Galeria Mínima',
      tone_crimson: 'Carmesim',
      tone_cobalt: 'Cobalto',
      tone_emerald: 'Esmeralda',
      tone_amber: 'Âmbar',
      tone_violet: 'Violeta',
      tone_cyan: 'Ciano',
      tone_rose: 'Rosa',
      tone_silver: 'Prata',
      peek: 'Segurar p/ Espiar',
      hide: 'Ocultar Placa',
      builtin_obsidian: 'Cáusticas Obsidiana',
      builtin_caustics: 'Cáusticas Obsidiana',
      builtin_daylight: 'Persianas Diurnas',
      builtin_mica: 'Mica Líquida',
      builtin_monolith: 'Meridiano Monólito',
      untitled: 'Obra Atual',
    },
  });

  function resolvePlaqueLocale(doc, win) {
    const raw = String(
      (doc && doc.documentElement && (
        doc.documentElement.getAttribute?.('data-ag-cs-lang') ||
        doc.documentElement.getAttribute?.('data-ag-prism-lang') ||
        doc.documentElement.lang
      )) ||
        (win && win.navigator && win.navigator.language) ||
        'en'
    )
      .trim()
      .toLowerCase()
      .replace(/_/g, '-');
    if (raw === 'yue' || raw.startsWith('yue-') || raw === 'zh-yue' || raw.includes('cantonese')) return 'zh-CN';
    if (raw.startsWith('zh-tw') || raw.startsWith('zh-hk') || raw.startsWith('zh-mo') || raw.includes('hant')) return 'zh-TW';
    if (raw.startsWith('zh')) return 'zh-CN';
    if (raw.startsWith('ja')) return 'ja';
    if (raw.startsWith('ko')) return 'ko';
    if (raw.startsWith('es')) return 'es';
    if (raw.startsWith('fr')) return 'fr';
    if (raw.startsWith('de')) return 'de';
    if (raw.startsWith('tr')) return 'tr';
    if (raw.startsWith('vi') || raw === 'vietnamese') return 'vi';
    if (raw.startsWith('pt') || raw.startsWith('portugu')) return 'pt-BR';
    return 'en';
  }

  function resolveArtworkTitle(slot, library, dict) {
    const src = (slot && slot.source) || {};
    if (src.kind === 'builtin') {
      const bid = String(src.builtinId || '').trim().toLowerCase();
      if (bid === 'daylight-blinds') return dict.builtin_daylight || dict.builtin_monolith;
      if (bid === 'liquid-mica') return dict.builtin_mica || dict.builtin_monolith;
      if (bid === 'monolith-meridian') return dict.builtin_monolith;
      return dict.builtin_caustics || dict.builtin_obsidian;
    }
    if (src.kind === 'steam' && src.steamId) {
      const recents = (library && Array.isArray(library.recent) && library.recent) || [];
      const found = recents.find((r) => r && String(r.steamId || '') === String(src.steamId));
      if (found && found.title) return String(found.title).slice(0, 26);
      return `Workshop #${String(src.steamId).slice(0, 14)}`;
    }
    if (src.kind === 'local' && src.path) {
      const base = String(src.path).replace(/\\/g, '/').split('/').pop() || '';
      const noExt = base.replace(/\.[a-z0-9]{2,5}$/i, '').trim();
      if (noExt) return noExt.slice(0, 26);
    }
    return dict.untitled;
  }

  function createHomePlaqueController(ctx) {
    const {
      win,
      doc,
      markNoTrOwned,
      isDestroyed,
      isEnabled,
      isBrowserHoleActive,
      getStateRef,
      getActiveSlotKey,
      getActiveSlot,
      getThemeProfile,
      getDnaData,
      getLayoutMetrics,
      onSelectSwatch,
      onSetPeek,
      onDismissPersist,
    } = ctx;

    let plaqueEl = null;
    let plaqueDismissed = false;
    let plaqueKeyRendered = '';

    function unmount() {
      if (plaqueEl) {
        try { plaqueEl.remove?.(); } catch {}
        plaqueEl = null;
      }
      plaqueKeyRendered = '';
      try { doc.getElementById?.(WALLPAPER_PLAQUE_ID)?.remove?.(); } catch {}
    }

    function resetDismissed() {
      plaqueDismissed = false;
    }

    function syncVisibilityOnly(hole) {
      if (!plaqueEl) return;
      const metrics = getLayoutMetrics();
      const slot = getActiveSlot();
      plaqueEl.hidden = Boolean(
        hole ||
        metrics.scene !== 'home' ||
        !isEnabled() ||
        plaqueDismissed ||
        slot?.advanced?.homePlaque === false
      );
    }

    function sync() {
      if (isDestroyed() || !isEnabled() || plaqueDismissed) {
        unmount();
        return;
      }
      const state = getStateRef();
      const slot = getActiveSlot();
      const adv = (slot && slot.advanced) || {};
      if (adv.homePlaque === false) {
        unmount();
        return;
      }
      const metrics = getLayoutMetrics();
      if (metrics.scene !== 'home' || isBrowserHoleActive()) {
        if (plaqueEl) plaqueEl.hidden = true;
        return;
      }
      if (!doc.body) return;

      const loc = resolvePlaqueLocale(doc, win);
      const dict = PLAQUE_I18N[loc] || PLAQUE_I18N.en;
      const prof = getThemeProfile();
      const dna = getDnaData() || buildFallbackDna(prof.accentRgb, prof.isLight);
      const sw = (dna.swatches && dna.swatches.length ? dna.swatches : buildFallbackPalette(prof.accentRgb, prof.isLight).swatches).slice(0, 4);
      const swIdx = Math.floor(clampNum(adv.selectedSwatchIndex, 0, Math.max(0, sw.length - 1), 0));
      const srcSlot = state.syncLightDarkSlot ? state.slots.dark : slot;
      const title = resolveArtworkTitle(srcSlot, state.library, dict);
      const toneLabel = dict[`tone_${dna.toneKey}`] || '';
      const archLabel = dict[dna.archetype] || dict['dark-neon'];
      const badgeText = toneLabel ? `${toneLabel} \u00B7 ${archLabel}` : archLabel;
      const fp = `${loc}|${title}|${badgeText}|${swIdx}|${sw.map((s) => s.hex).join(',')}`;

      if (!plaqueEl || plaqueEl.parentElement !== doc.body) {
        unmount();
        const wrap = doc.createElement('div');
        wrap.id = WALLPAPER_PLAQUE_ID;
        wrap.className = 'ag-prism-wp-plaque';
        markNoTrOwned(wrap);
        wrap.setAttribute('data-prism-ignore', '1');
        wrap.setAttribute('data-testid', 'prism-wp-home-plaque');
        wrap.setAttribute('role', 'region');
        wrap.setAttribute('aria-label', title);
        if (wrap.style) wrap.style.zIndex = '2';
        doc.body.appendChild(wrap);
        plaqueEl = wrap;
        plaqueKeyRendered = '';
      }
      plaqueEl.hidden = false;
      if (plaqueKeyRendered === fp) return;
      plaqueKeyRendered = fp;

      while (plaqueEl.firstChild) plaqueEl.removeChild(plaqueEl.firstChild);

      const head = doc.createElement('div');
      head.className = 'ag-wp-plq-head';
      markNoTrOwned(head);
      const titleEl = doc.createElement('span');
      titleEl.className = 'ag-wp-plq-title';
      titleEl.textContent = title;
      markNoTrOwned(titleEl);
      const badgeEl = doc.createElement('span');
      badgeEl.className = 'ag-wp-plq-badge';
      badgeEl.textContent = badgeText;
      markNoTrOwned(badgeEl);
      head.appendChild(titleEl);
      head.appendChild(badgeEl);

      const row = doc.createElement('div');
      row.className = 'ag-wp-plq-row';
      markNoTrOwned(row);
      const swWrap = doc.createElement('div');
      swWrap.className = 'ag-wp-plq-swatches';
      markNoTrOwned(swWrap);
      for (let i = 0; i < sw.length; i++) {
        const dot = doc.createElement('button');
        dot.type = 'button';
        dot.className = 'ag-wp-plq-dot';
        markNoTrOwned(dot);
        dot.setAttribute('data-prism-ignore', '1');
        dot.setAttribute('data-swatch-index', String(i));
        dot.setAttribute('aria-pressed', i === swIdx ? 'true' : 'false');
        dot.setAttribute('aria-label', sw[i].hex);
        dot.style.backgroundColor = sw[i].hex;
        const idxCopy = i;
        dot.addEventListener('click', (ev) => {
          ev.stopPropagation?.();
          onSelectSwatch(idxCopy, true);
        });
        swWrap.appendChild(dot);
      }
      row.appendChild(swWrap);

      const actions = doc.createElement('div');
      actions.className = 'ag-wp-plq-actions';
      markNoTrOwned(actions);

      const peekBtn = doc.createElement('button');
      peekBtn.type = 'button';
      peekBtn.className = 'ag-wp-plq-btn';
      peekBtn.textContent = dict.peek;
      markNoTrOwned(peekBtn);
      peekBtn.setAttribute('data-prism-ignore', '1');
      peekBtn.setAttribute('data-testid', 'prism-wp-plaque-peek');
      peekBtn.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation?.();
        onSetPeek(true);
      });
      const endPeek = () => onSetPeek(false);
      peekBtn.addEventListener('pointerup', endPeek);
      peekBtn.addEventListener('pointerleave', endPeek);
      peekBtn.addEventListener('pointercancel', endPeek);

      const hideBtn = doc.createElement('button');
      hideBtn.type = 'button';
      hideBtn.className = 'ag-wp-plq-btn';
      hideBtn.textContent = dict.hide;
      markNoTrOwned(hideBtn);
      hideBtn.setAttribute('data-prism-ignore', '1');
      hideBtn.setAttribute('data-testid', 'prism-wp-plaque-hide');
      hideBtn.addEventListener('click', (ev) => {
        ev.stopPropagation?.();
        plaqueDismissed = true;
        if (slot && slot.advanced) slot.advanced.homePlaque = false;
        unmount();
        onDismissPersist(getActiveSlotKey());
      });

      actions.appendChild(peekBtn);
      actions.appendChild(hideBtn);

      plaqueEl.appendChild(head);
      plaqueEl.appendChild(row);
      plaqueEl.appendChild(actions);
    }

    function getPlaqueRectRatio() {
      if (!plaqueEl || !plaqueEl.parentElement || plaqueEl.hidden || plaqueDismissed) return null;
      const vw = Math.max(320, Number(win && win.innerWidth) || 1440);
      const vh = Math.max(320, Number(win && win.innerHeight) || 900);
      if (typeof plaqueEl.getBoundingClientRect === 'function') {
        try {
          const r = plaqueEl.getBoundingClientRect();
          if (r && Number.isFinite(r.width) && Number.isFinite(r.height) && r.width > 4 && r.height > 4) {
            return {
              x: clampNum(r.left / vw, 0, 1, 0.18),
              y: clampNum(r.top / vh, 0, 1, 0.82),
              w: clampNum(r.width / vw, 0.02, 1, 0.18),
              h: clampNum(r.height / vh, 0.02, 1, 0.11),
            };
          }
        } catch {}
      }
      const metrics = getLayoutMetrics ? getLayoutMetrics() : null;
      const leftPx = clampNum(metrics && metrics.plaqueLeft, 16, vw - 220, 272);
      const estW = Math.min(260, Math.max(196, vw * 0.18));
      const estH = 88;
      return {
        x: clampNum(leftPx / vw, 0, 1, 0.19),
        y: clampNum((vh - 18 - estH) / vh, 0, 1, 0.88),
        w: clampNum(estW / vw, 0.02, 1, 0.18),
        h: clampNum(estH / vh, 0.02, 1, 0.10),
      };
    }

    return {
      sync,
      syncVisibilityOnly,
      resetDismissed,
      unmount,
      getPlaqueRectRatio,
      hasPlaque: () => Boolean(plaqueEl && plaqueEl.parentElement && !plaqueEl.hidden && !plaqueDismissed),
    };
  }

  const exported = {
    WALLPAPER_PLAQUE_ID,
    PLAQUE_I18N,
    resolvePlaqueLocale,
    resolveArtworkTitle,
    createHomePlaqueController,
  };

  G.__agPrismWpHomePlaque = exported;
  if (typeof window !== 'undefined') {
    window.__agPrismWpHomePlaque = exported;
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
