// Obsidian Prism -- Home Studio Models Chart & Click-to-Focus Highlight Module (<= 450 lines)
(function (G) {
  'use strict';
  if (!G) return;

  const isFn = (v) => typeof v === 'function';
  const isFin = (v) => typeof v === 'number' && Number.isFinite(v);

  const MODELS_CHART_CSS =
    '.ag-cs-home-panel' + '-body{display:flex;flex-direction:column;gap:12px;box-sizing:border-box;flex:auto;min-height:0;padding:14px;overflow:hidden auto}.' +
    'ag-cs-home-panel' + '-head{flex-wrap:wrap;row-gap:8px}.ag-cs-home-tab,.ag-cs-home-range{white-space:nowrap}' +
    '.ag-cs-home-ws-select{color-scheme:inherit}.ag-cs-home-ws-select option{background:var(--card,#141418);color:var(--foreground,#F2F2F5);}' +
    '.agy-home{--_a:var(--ag-cs-accent);--_b:1px solid var(--_kb)}.ag-cs-hs-tg,.ag-cs-home-local-note{font-size:11px}' +
    '.ag-cs-hs-tg{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border:var(--_b);border-radius:6px;background:var(--_tb);color:var(--foreground);font-family:inherit;font-weight:500;white-space:nowrap;cursor:pointer;&:hover{background:var(--ag-cs-hover-wash)}&[aria-pressed="true"]{color:var(--_a);border-color:color-mix(in srgb,currentColor 32%,#0000);background:color-mix(in srgb,currentColor 11%,#0000)}& svg{width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}}' +
    ':is(.ag-cs-home-ws-select,.ag-cs-hs-tg,.ag-cs-quota-refresh):focus-visible{outline:2px solid var(--_a);outline-offset:1px}' +
    '.ag-cs-home-local-note{line-height:1.4;color:var(--muted-foreground);opacity:.86;padding-top:8px;border-top:var(--_b)}' +
    'html :is(.ag-cs-home-chart-seg,.ag-cs-home-model-swatch,.ag-cs-home-focus-swatch)[data-ag-mc]{background-color:var(--_mc-d);}' +
    ':is(html[data-ag-cs-theme="light"],html>body:is(.theme-light,.light-theme,.light)) :is(.ag-cs-home-chart-seg,.ag-cs-home-model-swatch,.ag-cs-home-focus-swatch)[data-ag-mc]{background-color:var(--_mc-l);}' +
    '.ag-cs-home-head-left{min-width:0}.ag-cs-home-tabs,.ag-cs-home-ranges{display:flex;align-items:center;gap:2px;padding:2px;border-radius:999px;background:var(--_k1);border:1px solid var(--_kb);box-shadow:var(--_kw)}' +
    '.ag-cs-home-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}@media (max-width:540px){.ag-cs-home-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
    '.ag-cs-home-stat-label{color:var(--muted-foreground);font-size:10.5px;font-weight:500;line-height:15px;letter-spacing:.02em;opacity:.88;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ag-cs-home-fun{color:var(--secondary-foreground);font-size:12px;line-height:16px}' +
    '.ag-cs-home-chart-plot{position:relative;height:152px;margin-left:var(--_ax);border-bottom:1px solid var(--_kd)}.ag-cs-home-chart-tick{position:absolute;left:calc(-1 * var(--_ax));width:calc(var(--_ax) - 6px);transform:translateY(50%);color:var(--muted-foreground);font-family:var(--ag-cs-mono-stack);font-size:10.5px;line-height:14px;text-align:right;font-variant-numeric:tabular-nums}' +
    '.ag-cs-home-chart-bars{position:absolute;inset:0;z-index:2;display:flex;align-items:flex-end;gap:2px}.ag-cs-home-chart-col{display:flex;flex:1;flex-direction:column;justify-content:flex-end;min-width:0;border-radius:2px 2px 0 0;overflow:hidden;opacity:.78;transition:opacity .14s ease;transform-origin:50% 100%;animation:ag-b-gr .26s cubic-bezier(.22,1,.36,1) both;&:hover{opacity:1}}@keyframes ag-b-gr{0%{transform:scaleY(0)}to{transform:scaleY(1)}}' +
    '.ag-cs-home-chart-axis{position:relative;height:14px;margin-left:var(--_ax)}.ag-cs-home-chart-label{position:absolute;top:0;color:var(--muted-foreground);font-family:var(--ag-cs-mono-stack);font-size:10.5px;line-height:14px;white-space:nowrap;font-variant-numeric:tabular-nums}' +
    '.ag-cs-home-model-name{flex:0 1 auto;min-width:0;overflow:hidden;color:var(--foreground);font-size:12.5px;font-weight:500;line-height:18px;white-space:nowrap;text-overflow:ellipsis}.ag-cs-home-model-split{margin-left:auto;color:var(--muted-foreground);font-family:var(--ag-cs-mono-stack);font-size:11px;line-height:18px;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.ag-cs-home-model-share{flex:none;width:46px;color:var(--foreground);font-family:var(--ag-cs-mono-stack);font-size:11.5px;font-weight:600;line-height:18px;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.ag-cs-home-models-more{align-self:flex-start;padding:4px 4px 0}.ag-cs-home-models-more:hover{color:var(--foreground)}' +
    '.ag-cs-home-chart-seg{cursor:pointer;transition:opacity 150ms ease,filter 150ms ease,box-shadow 150ms ease}.ag-cs-home-model[data-model-id]{cursor:pointer;transition:opacity 150ms ease,background-color 150ms ease,box-shadow 150ms ease}.ag-cs-home-chart-dot{cursor:pointer;pointer-events:auto;transition:opacity 150ms ease,r 150ms ease}' +
    '.ag-cs-home-models-wrap[data-has-focus="1"] .ag-cs-home-chart-col{opacity:1}.ag-cs-home-models-wrap[data-has-focus="1"] [data-focus="dim"]{opacity:0.24}' +
    '.ag-cs-home-models-wrap[data-has-focus="1"] .ag-cs-home-chart-seg[data-focus="active"]{opacity:1;filter:brightness(1.16);box-shadow:inset 0 0 0 1px rgba(255,255,255,0.52),0 0 8px color-mix(in srgb,var(--ag-cs-accent) 42%,transparent)}' +
    '.ag-cs-home-models-wrap[data-has-focus="1"] .ag-cs-home-model[data-focus="active"]{opacity:1;background:color-mix(in srgb,var(--ag-cs-accent) 12%,transparent);box-shadow:inset 2px 0 0 var(--ag-cs-accent)}.ag-cs-home-models-wrap[data-has-focus="1"] .ag-cs-home-chart-dot[data-focus="active"]{opacity:1}' +
    '.ag-cs-home-focus-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 9px;border-radius:6px;background:var(--_k1);border:1px solid var(--_kb);font-size:11px;color:var(--foreground)}.ag-cs-home-focus-info{display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.ag-cs-home-focus-hint{font-size:11px;color:var(--muted-foreground);opacity:.86}' +
    '.ag-cs-home-focus-swatch{flex:none;width:8px;height:8px;border-radius:2px}' +
    '.ag-cs-home-focus-reset{appearance:none;flex:none;height:22px;padding:0 8px;border-radius:5px;border:1px solid var(--_kb);background:var(--_tb);color:var(--_a);font-family:inherit;font-size:11px;font-weight:500;cursor:pointer}.ag-cs-home-focus-reset:hover{background:var(--ag-cs-hover-wash)}' +
    '.ag-cs-home-metrics{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:999px;background:var(--_k1);border:1px solid var(--_kb);box-shadow:var(--_kw)}.ag-cs-home-metric{appearance:none;margin:0;padding:2px 8px;border:1px solid transparent;border-radius:999px;background:0 0;color:var(--muted-foreground);font-family:inherit;font-size:11.5px;line-height:18px;white-space:nowrap;cursor:pointer;transition:var(--_t2),box-shadow .12s}.ag-cs-home-metric:hover:not([data-active]){background:var(--ag-cs-hover-wash);color:var(--foreground)}.ag-cs-home-metric[data-active]{background:var(--_k2);border-color:var(--_td);box-shadow:var(--_ks2);color:var(--foreground);font-weight:600}.ag-cs-home-metric:focus-visible{outline:2px solid var(--_a);outline-offset:1px}';

  const MODELS_CHART_I18N = Object.freeze({
    'zh-CN': { focusLabel: '聚焦模型', resetAll: '恢复全览' },
    'zh-TW': { focusLabel: '聚焦模型', resetAll: '恢復全覽' },
    en: { focusLabel: 'Focused', resetAll: 'Reset View' },
    ja: { focusLabel: 'フォーカス中', resetAll: '全体に戻す' },
    ko: { focusLabel: '포커스', resetAll: '전체 보기' },
    es: { focusLabel: 'Enfocado', resetAll: 'Ver todo' },
    fr: { focusLabel: 'Ciblé', resetAll: 'Tout afficher' },
    de: { focusLabel: 'Fokussiert', resetAll: 'Alle zeigen' },
    tr: { focusLabel: 'Odak', resetAll: 'Tümünü göster' },
    vi: { focusLabel: 'Tập trung', resetAll: 'Xem tất cả' },
    'pt-BR': { focusLabel: 'Em foco', resetAll: 'Ver tudo' },
  });

  const normalizeChartLang = (lang) => {
    const raw = String(lang || '').trim();
    if (MODELS_CHART_I18N[raw]) return raw;
    const low = raw.toLowerCase();
    if (/^(?:zh|yue)/.test(low)) return /[-_](?:tw|hant|hk|mo)/.test(low) ? 'zh-TW' : 'zh-CN';
    if (low.startsWith('pt')) return 'pt-BR';
    if (low.startsWith('vi')) return 'vi';
    const match = low.match(/^(en|ja|ko|es|fr|de|tr)/);
    return match ? match[1] : 'en';
  };

  const getChartStrings = (lang) => MODELS_CHART_I18N[normalizeChartLang(lang)] || MODELS_CHART_I18N.en;

  const parsePaletteGroups = (s) => s.split(' ').map((p) => p.split('/').map((x) => '#' + x));
  const [P_GM, P_CL, P_GP, P_DS, P_OV] =
    '4F8BFF/2563EB 22D3EE/0891B2 818CF8/4F46E5 2DD4BF/0D9488 93C5FD/1E40AF|F59E0B/D97706 FB7185/E11D48 F97316/C2410C FBBF24/B45309 F43F5E/BE123C|34D399/059669 A3E635/65A30D 4ADE80/16A34A 5EEAD4/0F766E|A78BFA/7C3AED E879F9/C026D3 C084FC/9333EA F472B6/DB2777|38BDF8/0284C7 EC4899/BE185D 84CC16/4D7C0F FB923C/EA580C C4B5FD/6D28D9 FACC15/CA8A04 14B8A6/115E59 94A3B8/475569'
      .split('|')
      .map(parsePaletteGroups);
  const MODEL_CAMP_PALETTES = { gemini: P_GM, claude: P_CL, gpt: P_GP, deepseek: P_DS };
  const MODEL_ALL_FALLBACKS = [...P_OV, ...P_GM, ...P_CL, ...P_GP, ...P_DS];

  const detectModelCamp = (id) => {
    const s = String(id || '').toLowerCase();
    if (/gemini|neon|carbon|hydrogen|argon|helium|orchestrator|palm|bard/.test(s)) return 'gemini';
    if (/claude|anthropic|opus|sonnet|haiku/.test(s)) return 'claude';
    if (/gpt|openai|codex|chatgpt|\bo[134](?:-|\b)/.test(s)) return 'gpt';
    if (/deepseek/.test(s)) return 'deepseek';
    return 'other';
  };

  const hslToHex = (hDeg, sPct, lPct) => {
    const h = (((hDeg % 360) + 360) % 360) / 360;
    const s = sPct / 100;
    const l = lPct / 100;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const ch = (t) => {
      const k = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
      const v = k < 1 / 6 ? p + (q - p) * 6 * k : k < 0.5 ? q : k < 2 / 3 ? p + (q - p) * (2 / 3 - k) * 6 : p;
      return Math.round(v * 255).toString(16).padStart(2, '0').toUpperCase();
    };
    return '#' + ch(h + 1 / 3) + ch(h) + ch(h - 1 / 3);
  };

  const resolveHomeModelColours = (ids, fbIdx) => {
    const usedD = new Set();
    const usedL = new Set();
    const out = {};
    let seq = 0;
    const uniq = [...new Set((Array.isArray(ids) ? ids : []).filter(Boolean))].sort();
    const ordered = [...uniq.filter((id) => /\bhelium\b/i.test(id)), ...uniq.filter((id) => !/\bhelium\b/i.test(id))];
    for (const id of ordered) {
      const camp = detectModelCamp(id);
      let picked =
        (/\bhelium\b/i.test(id) && !usedD.has('#2DD4BF') && !usedL.has('#0D9488') ? ['#2DD4BF', '#0D9488'] : null) ||
        [...(MODEL_CAMP_PALETTES[camp] || []), ...MODEL_ALL_FALLBACKS].find((p) => !usedD.has(p[0]) && !usedL.has(p[1])) ||
        null;
      if (!picked) {
        let h = 2166136261;
        for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
        for (let st = 0, bH = (h >>> 0) % 360; st < 360; st += 1) {
          const hue = (bH + st * 137.508) % 360;
          const dH = hslToHex(hue, 76, st % 2 ? 54 : 64);
          const lH = hslToHex(hue, 72, st % 2 ? 34 : 42);
          if (!usedD.has(dH) && !usedL.has(lH)) {
            picked = [dH, lH];
            break;
          }
        }
      }
      usedD.add(picked[0]);
      usedL.add(picked[1]);
      out[id] = { idx: fbIdx && Number.isInteger(fbIdx[id]) ? fbIdx[id] : seq % 10, dark: picked[0], light: picked[1], camp };
      seq += 1;
    }
    return out;
  };

  const isLightHomeTheme = (d) =>
    d?.documentElement?.getAttribute?.('data-ag-cs-theme') === 'light' ||
    /(?:^|\s)(?:theme-light|light-theme|light)(?:\s|$)/.test(String(d?.body?.className || ''));

  const applyModelSwatchColor = (el, spec, lightNow) => {
    if (!el || !spec) return el;
    const c = lightNow ? spec.light : spec.dark;
    const st = el.style;
    el.setAttribute('data-color', String(spec.idx ?? 0));
    el.setAttribute('data-ag-mc', c);
    if (st) {
      if (isFn(st.setProperty)) {
        st.setProperty('--_mc-d', spec.dark);
        st.setProperty('--_mc-l', spec.light);
      } else {
        st.background = c;
      }
    }
    return el;
  };

  const buildSplinePaths = (series, top, nP) => {
    const f = (v) => v.toFixed(1);
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    const pts = series.map((v, i) => [nP < 2 ? 500 : ((i + 0.5) / nP) * 1000, Math.max(2, 160 - (top > 0 ? (v / top) * 160 : 0))]);
    let dl = nP < 2 ? `M0 ${f(pts[0][1])} L1000 ${f(pts[0][1])}` : `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 0; i < nP - 1; i += 1) {
      const a = pts[i ? i - 1 : 0];
      const b = pts[i];
      const c = pts[i + 1];
      const e = pts[i + 2 < nP ? i + 2 : nP - 1];
      const lo = Math.min(b[1], c[1]);
      const hi = Math.max(b[1], c[1]);
      dl += ` C${f(b[0] + (c[0] - a[0]) / 6)} ${f(cl(b[1] + (c[1] - a[1]) / 6, lo, hi))} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(cl(c[1] - (e[1] - b[1]) / 6, lo, hi))} ${f(c[0])} ${f(c[1])}`;
    }
    const areaD = `${dl} L${nP < 2 ? 1000 : f(pts[nP - 1][0])} 160 L${nP < 2 ? 0 : f(pts[0][0])} 160 Z`;
    return { pts, lineD: dl, areaD };
  };

  const renderModelsView = ({
    panel, doc, data, ui, fb, lang, modelsExpanded, focusedModelId, emptyModelsText,
    onToggleExpanded, onFocusChange, makeLocalNote, fmtTok, fmtD, fmt, usageCore, runGuardedMut, isDestroyed,
  }) => {
    const HC = 'ag-cs-home-';
    const mk = (tag, cls, txt, attrs) => {
      if (txt && typeof txt === 'object') { attrs = txt; txt = null; }
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (txt != null) e.textContent = txt;
      if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
      return e;
    };
    const sp = (c, t, a) => mk('span', c, t, a);
    const dv = (c, t, a) => mk('div', c, t, a);
    const bt = (c, t, fn, a) => { const e = mk('button', c, t, a); e.type = 'button'; e.addEventListener('click', fn); return e; };
    const ap = (p, ...cs) => { for (const c of cs) if (c) p.appendChild(c); return p; };
    const mkSv = (tag, attrs) => {
      const n = doc.createElementNS('http://www.w3.org/2000/svg', tag);
      for (let i = 0; i < attrs.length; i += 2) n.setAttribute(attrs[i], String(attrs[i + 1]));
      return n;
    };

    const models = data.models || [];
    const emptyMsg = emptyModelsText || ui.noModelUsage || 'No model usage data yet';
    if (!models.length) {
      return ap(panel, dv(HC + 'models-empty', emptyMsg), makeLocalNote());
    }

    const columns = data.modelDays || [];
    const ids = models.map((m) => m.id);
    for (const col of columns) for (const id in col.models || {}) ids.push(id);
    const uniqueIds = new Set(ids);
    let activeFocus = focusedModelId && uniqueIds.has(focusedModelId) ? focusedModelId : '';
    if (activeFocus !== (focusedModelId || '') && isFn(onFocusChange)) onFocusChange(activeFocus, { silent: true });

    const colourSpecs = resolveHomeModelColours(ids);
    const mcOf = (id) => colourSpecs[id] || { idx: 0, dark: '#4F8BFF', light: '#2563EB' };
    const lightNow = isLightHomeTheme(doc);
    const strings = getChartStrings(lang);
    const totalAll = models.reduce((s, m) => s + m.tokens, 0);

    const wrap = dv(HC + 'models-wrap', {
      'data-has-focus': activeFocus ? '1' : '0',
      'data-focused-model': activeFocus,
      'data-metric-mode': data.metricMode === 'billable' ? 'billable' : 'all',
    });
    const interactiveTargets = [];
    let trendAreaEl = null;
    let trendLineEl = null;
    let peakDotEl = null;
    let dayTotals = [];
    let chartTop = 0;

    // Focus status bar + reset action
    const focusBar = dv(HC + 'focus-bar', { 'data-ag-hs-focus-bar': '1' });
    const focusInfo = sp(HC + 'focus-info');
    const focusSwatch = sp(HC + 'focus-swatch');
    const focusText = sp(HC + 'focus-text');
    ap(focusInfo, focusSwatch, focusText);
    const resetBtn = bt(HC + 'focus-reset', strings.resetAll, (ev) => {
      ev?.stopPropagation?.();
      setFocus('');
    }, { 'data-ag-hs-focus-reset': '1' });
    ap(focusBar, focusInfo, resetBtn);
    focusBar.hidden = !activeFocus;

    const updateFocusUi = (nextId) => {
      activeFocus = nextId && uniqueIds.has(nextId) ? nextId : '';
      wrap.setAttribute('data-has-focus', activeFocus ? '1' : '0');
      wrap.setAttribute('data-focused-model', activeFocus);
      for (const item of interactiveTargets) {
        const mId = item.getAttribute('data-model-id') || '';
        item.setAttribute('data-focus', !activeFocus ? 'none' : mId === activeFocus ? 'active' : 'dim');
      }
      if (activeFocus) {
        const rec = models.find((m) => m.id === activeFocus);
        const pct = rec && totalAll > 0 ? ((Math.round((rec.tokens / totalAll) * 1000) / 10).toFixed(1) + '%') : '';
        applyModelSwatchColor(focusSwatch, mcOf(activeFocus), lightNow);
        focusText.textContent = `${strings.focusLabel}: ${activeFocus}${rec ? ` (${fmtTok(rec.tokens)}${pct ? ' · ' + pct : ''})` : ''}`;
      }
      focusBar.hidden = !activeFocus;

      if (trendLineEl && trendAreaEl && columns.length && chartTop > 0) {
        const series = activeFocus
          ? columns.map((col) => (col.models && col.models[activeFocus]) || 0)
          : dayTotals;
        const { lineD, areaD } = buildSplinePaths(series, chartTop, columns.length);
        trendAreaEl.setAttribute('d', areaD);
        trendLineEl.setAttribute('d', lineD);
        if (peakDotEl) {
          let pVal = 0;
          let pIdx = 0;
          for (let i = 0; i < series.length; i += 1) {
            if (series[i] > pVal) { pVal = series[i]; pIdx = i; }
          }
          peakDotEl.style.left = `${columns.length < 2 ? 50 : ((pIdx + 0.5) / columns.length) * 100}%`;
          peakDotEl.style.bottom = `${Math.min(99, (pVal / chartTop) * 100).toFixed(2)}%`;
        }
      }
    };

    const setFocus = (nextId) => {
      const target = nextId === activeFocus ? '' : (nextId || '');
      updateFocusUi(target);
      if (isFn(onFocusChange)) onFocusChange(activeFocus);
    };

    if (columns.length) {
      let peak = 0;
      let peakIdx = -1;
      dayTotals = columns.map((col, ci) => {
        let sum = 0;
        for (const k in col.models) sum += col.models[k];
        if (sum > peak) { peak = sum; peakIdx = ci; }
        return sum;
      });
      chartTop = usageCore.axisMax(peak);
      const cC = HC + 'chart-';
      const plot = dv(cC + 'plot');
      const bars = dv(cC + 'bars');
      for (const at of [1, 0.75, 0.5, 0.25, 0]) {
        const tick = sp(cC + 'tick', chartTop > 0 ? fmtTok(chartTop * at) : '');
        tick.style.bottom = `${at * 100}%`;
        ap(plot, tick);
      }

      const dayTopModels = [];
      for (let ci = 0; ci < columns.length; ci += 1) {
        const col = columns[ci];
        const dayTotal = dayTotals[ci];
        const colEl = sp(cC + 'col');
        colEl.title = `${fmtD(fmt, col.date)} · ${fmtTok(dayTotal)}`;
        colEl.style.height = `${chartTop > 0 ? (dayTotal / chartTop) * 100 : 0}%`;
        const sortedSegs = Object.entries(col.models || {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
        if (sortedSegs[0]) dayTopModels[ci] = sortedSegs[0][0];
        for (const [mId, tok] of sortedSegs) {
          const seg = applyModelSwatchColor(sp(cC + 'seg', '', { 'data-model-id': mId }), mcOf(mId), lightNow);
          seg.style.height = `${dayTotal > 0 ? (tok / dayTotal) * 100 : 0}%`;
          seg.addEventListener('click', (ev) => {
            ev?.stopPropagation?.();
            setFocus(mId);
          });
          interactiveTargets.push(seg);
          ap(colEl, seg);
        }
        ap(bars, colEl);
      }
      ap(plot, bars);

      if (chartTop > 0 && isFn(doc?.createElementNS)) {
        const nP = dayTotals.length;
        const svg = mkSv('svg', ['class', cC + 'svg', 'viewBox', '0 0 1000 160', 'preserveAspectRatio', 'none', 'aria-hidden', 'true']);
        const lg = mkSv('linearGradient', ['id', 'ag-cs-ag', 'x1', 0, 'y1', 0, 'x2', 0, 'y2', 1]);
        for (const [o, p] of [[0, 0.22], [62, 0.05], [100, 0]]) {
          ap(lg, mkSv('stop', ['offset', o + '%', 'stop-color', 'currentColor', 'stop-opacity', p]));
        }
        ap(svg, ap(mkSv('defs', []), lg));
        for (const y of [0, 40, 80, 120]) {
          ap(svg, mkSv('line', ['class', cC + 'grid', 'x1', 0, 'y1', y, 'x2', 1000, 'y2', y, 'vector-effect', 'non-scaling-stroke']));
        }
        const { pts, lineD, areaD } = buildSplinePaths(dayTotals, chartTop, nP);
        trendAreaEl = mkSv('path', ['class', cC + 'area', 'd', areaD, 'fill', 'url(#ag-cs-ag)']);
        trendLineEl = mkSv('path', ['class', cC + 'line', 'd', lineD, 'fill', 'none', 'vector-effect', 'non-scaling-stroke']);
        ap(svg, trendAreaEl, trendLineEl);

        for (let ci = 0; ci < pts.length; ci += 1) {
          const domModel = dayTopModels[ci];
          if (!domModel) continue;
          const dotNode = mkSv('circle', [
            'class', cC + 'dot',
            'cx', pts[ci][0].toFixed(1),
            'cy', pts[ci][1].toFixed(1),
            'r', '3',
            'fill', lightNow ? mcOf(domModel).light : mcOf(domModel).dark,
            'data-model-id', domModel,
          ]);
          dotNode.addEventListener('click', (ev) => {
            ev?.stopPropagation?.();
            setFocus(domModel);
          });
          interactiveTargets.push(dotNode);
          ap(svg, dotNode);
        }
        ap(plot, svg);

        if (peak > 0 && peakIdx >= 0) {
          peakDotEl = sp(cC + 'peak', { 'aria-hidden': 'true' });
          peakDotEl.style.left = `${nP < 2 ? 50 : ((peakIdx + 0.5) / nP) * 100}%`;
          peakDotEl.style.bottom = `${Math.min(99, (peak / chartTop) * 100).toFixed(2)}%`;
          ap(plot, peakDotEl);
        }
      }

      const axis = dv(cC + 'axis');
      ap(wrap, ap(dv(HC + 'chart'), plot, axis));
      G.requestAnimationFrame?.(() => {
        if (isDestroyed?.() || !axis.isConnected) return;
        const labels = columns.map((c) => fmtD(fmt, c.date));
        const ticks = usageCore.homeChartTicks(labels.map((l) => Math.max(32, l.length * 6.5)), plot.clientWidth || 420);
        const applyTicks = () => {
          if (axis.replaceChildren) axis.replaceChildren();
          else if (axis.children) axis.children.length = 0;
          for (const tk of ticks) {
            const lb = sp(cC + 'label', labels[tk.index]);
            lb.style.left = `${tk.left}px`;
            ap(axis, lb);
          }
        };
        if (isFn(runGuardedMut)) runGuardedMut(applyTicks);
        else applyTicks();
      });
    }

    ap(wrap, focusBar);

    const rowCap = usageCore.HOME_MODEL_ROWS;
    const shown = modelsExpanded ? models : models.slice(0, rowCap);
    const mC = HC + 'model';
    const listEl = dv(mC + 's');
    for (const m of shown) {
      const row = dv(mC, { 'data-model-id': m.id });
      const inp = data.metricMode === 'billable' ? (m.input || 0) + (m.cacheWrite || 0) : (m.input || 0) + (m.cacheRead || 0) + (m.cacheWrite || 0);
      row.title = `${m.id} · ${m.sessions} ${ui.sessionsUnit || 'sessions'}${m.tokens > 0 && m.subagentTokens > 0 ? ` · ${ui.swarmBadge || fb[2]} ${Math.round((m.subagentTokens / m.tokens) * 100)}%` : ''}`;
      ap(
        listEl,
        ap(
          row,
          applyModelSwatchColor(sp(mC + '-swatch'), mcOf(m.id), lightNow),
          sp(mC + '-name', m.id),
          sp(mC + '-split', `${fmtTok(inp)} ${ui.tokensInShort || fb[3]} · ${fmtTok(m.output || 0)} ${ui.tokensOutShort || fb[4]}${isFin(m.cacheHitRate) ? ` · ${Math.round(m.cacheHitRate * 100)}% ${ui.cacheShort || 'Cache'}` : ''}`),
          sp(mC + '-share', totalAll > 0 ? (Math.round((m.tokens / totalAll) * 1000) / 10).toFixed(1) + '%' : '—')
        )
      );
      row.addEventListener('click', (ev) => {
        ev?.stopPropagation?.();
        setFocus(m.id);
      });
      interactiveTargets.push(row);
    }

    if (models.length > rowCap) {
      const hc = models.length - rowCap;
      ap(
        listEl,
        bt(
          mC + 's-more',
          modelsExpanded
            ? ui.showLess || 'Show less'
            : isFn(ui.showMoreN)
            ? ui.showMoreN(hc)
            : (ui.showMoreFmt || 'Show {0} more').replace('{0}', hc),
          (ev) => {
            ev?.stopPropagation?.();
            onToggleExpanded?.();
          }
        )
      );
    }

    wrap.addEventListener('click', () => {
      if (activeFocus) setFocus('');
    });

    updateFocusUi(activeFocus);
    ap(wrap, listEl, makeLocalNote());
    ap(panel, wrap);
    return { setFocus, getFocus: () => activeFocus };
  };

  const api = {
    MODELS_CHART_CSS,
    MODELS_CHART_I18N,
    normalizeChartLang,
    getChartStrings,
    resolveHomeModelColours,
    applyModelSwatchColor,
    renderModelsView,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  G.__agPrismHomeModelsChart = api;
})(typeof globalThis < 'u' ? globalThis : window);
