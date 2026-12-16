// Obsidian Prism — On-demand Idle 3-Tier Storage & Memory Guard Capsule (0 B in Channel 1)
// Injected on demand by the Daemon only when pressure triggers and the host page is idle.
// Zero resident bytes, zero timers, zero unsafe HTML writes, 100% ASCII CSS, dark/light/alabaster + 11 locales.

import {
  STORAGE_GUARD_LOCALES,
  normalizeGuardLocale,
  GUARD_I18N,
  getStorageGuardLocaleStrings,
} from './storage-guard-i18n.mjs';

export { STORAGE_GUARD_LOCALES, normalizeGuardLocale, getStorageGuardLocaleStrings };
export const STORAGE_GUARD_ROOT_ID = 'ag-prism-storage-guard';
export const STORAGE_GUARD_STYLE_ID = 'ag-prism-storage-guard-css';

const GOMEMLIMIT_PRESET_RE = /^[1-9]\d{0,2}(?:MiB|GiB)$/;

const ROW_BUSY_SUFFIXES = [
  '[data-status="running"]',
  '[data-state="running"]',
  '[aria-busy="true"]',
  ' [data-testid="status-loading-spinner"]',
  ' [data-testid="status-task-running"]',
  ' .animate-spin',
];

const BUSY_SELECTOR = [
  '[data-ag-sub-running="1"]',
  '.ag-cs-conv-aura-host[data-state="thinking"]',
  '.ag-cs-conv-aura-host[data-state="streaming"]',
  '.ag-cs-conv-aura-host[data-state="swarm"]',
  ...['running-row', 'background-task-row'].flatMap((rowId) =>
    ROW_BUSY_SUFFIXES.map((suffix) => `[data-testid="${rowId}"]${suffix}`)
  ),
  '[data-testid="input-cancel-button"]',
  '[data-testid="stop-button"]',
  '[data-testid="agent-loading"]',
  '[data-testid="thinking-collapsible-trigger"][data-op-thought-state="streaming"]',
  '[data-testid="agent-input-box"] [data-testid="cancel-button"]',
  '[data-testid="stop-generation-button"]',
].join(',');

function serializeSafeJson(val) {
  return JSON.stringify(val === undefined ? null : val).replace(/[<>/\u2028\u2029]/g, (ch) =>
    `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`
  );
}

const LIGHT_SCOPE = (sel) =>
  `html[data-ag-cs-theme="light"] ${sel},html>body:is(.theme-light,.light-theme,.light) ${sel},html>body:is(.vscode-light,.vscode-high-contrast-light) ${sel}`;

const ROOT_SEL = `#${STORAGE_GUARD_ROOT_ID}`;
const sRule = (sub, body) => `${ROOT_SEL}${sub}{${body}}`;

const tierVars = (bd, dot, tbg, tfg, title, pbg, phv, pbd, pfg) =>
  `--sg-bd:${bd};--sg-dot:${dot};--sg-tbg:${tbg};--sg-tfg:${tfg};--sg-title:${title};--sg-pbg:${pbg};--sg-phv:${phv};--sg-pbd:${pbd};--sg-pfg:${pfg}`;

const BANNER_CSS = [
  sRule('', [
    'position:fixed;right:18px;bottom:76px;z-index:2147483000;max-width:406px;width:calc(100vw - 36px);',
    'padding:13px 15px 12px;border-radius:12px;font-family:inherit;font-size:12px;line-height:1.45;',
    '--sg-bg:rgba(20,22,29,.93);--sg-fg:var(--foreground,#f3f4f6);--sg-muted:var(--muted-foreground,#cbd5e1);',
    '--sg-shadow:0 14px 36px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.08);',
    tierVars('rgba(245,179,66,.38)', '#f5b942', 'rgba(245,158,11,.14)', '#fcd34d', '#fde68a', 'rgba(245,158,11,.18)', 'rgba(245,158,11,.28)', 'rgba(245,179,66,.52)', '#fde68a') + ';',
    '--sg-cbg:rgba(148,163,184,.10);--sg-cbd:rgba(148,163,184,.20);--sg-ck:rgba(203,213,225,.76);--sg-cv:#f8fafc;',
    '--sg-bbg:rgba(148,163,184,.10);--sg-bhv:rgba(148,163,184,.19);--sg-bbd:rgba(148,163,184,.26);',
    '--sg-sep:rgba(148,163,184,.16);--sg-ok:#34d399;--sg-err:#fca5a5;',
    'background:var(--sg-bg);color:var(--sg-fg);border:1px solid var(--sg-bd);box-shadow:var(--sg-shadow);',
    'backdrop-filter:blur(12px) saturate(135%);display:flex;flex-direction:column;gap:8px;box-sizing:border-box',
  ].join('')),
  sRule('[data-level="2"]', tierVars('rgba(249,138,58,.46)', '#fb923c', 'rgba(249,115,22,.15)', '#fdba74', '#fed7aa', 'rgba(249,115,22,.20)', 'rgba(249,115,22,.30)', 'rgba(251,146,60,.56)', '#ffedd5')),
  sRule('[data-level="3"]', tierVars('rgba(225,86,108,.50)', '#f46d80', 'rgba(225,29,72,.16)', '#fda4af', '#fecdd3', 'rgba(225,29,72,.24)', 'rgba(225,29,72,.34)', 'rgba(244,109,128,.58)', '#ffe4e6')),
  `html[data-ag-cs-palette="warm"] ${ROOT_SEL}{--sg-bg:rgba(26,25,23,.94)}`,
  `${LIGHT_SCOPE(ROOT_SEL)}{--sg-bg:rgba(255,255,255,.94);--sg-fg:#172033;--sg-muted:#475569;--sg-shadow:0 12px 32px rgba(15,23,42,.12),inset 0 1px 0 rgba(255,255,255,.92);${tierVars('rgba(180,108,18,.30)', '#d97706', 'rgba(217,119,6,.10)', '#92400e', '#92400e', 'rgba(217,119,6,.12)', 'rgba(217,119,6,.20)', 'rgba(180,83,9,.36)', '#78350f')};--sg-cbg:rgba(15,23,42,.045);--sg-cbd:rgba(15,23,42,.10);--sg-ck:#64748b;--sg-cv:#0f172a;--sg-bbg:rgba(15,23,42,.04);--sg-bhv:rgba(15,23,42,.09);--sg-bbd:rgba(15,23,42,.14);--sg-sep:rgba(15,23,42,.10);--sg-ok:#047857;--sg-err:#be123c}`,
  `${LIGHT_SCOPE(`${ROOT_SEL}[data-level="2"]`)}{${tierVars('rgba(194,78,18,.34)', '#ea580c', 'rgba(234,88,12,.10)', '#9a3412', '#9a3412', 'rgba(234,88,12,.12)', 'rgba(234,88,12,.21)', 'rgba(194,65,12,.38)', '#7c2d12')}}`,
  `${LIGHT_SCOPE(`${ROOT_SEL}[data-level="3"]`)}{${tierVars('rgba(190,36,68,.36)', '#be123c', 'rgba(190,18,60,.09)', '#9f1239', '#9f1239', 'rgba(190,18,60,.12)', 'rgba(190,18,60,.20)', 'rgba(159,18,57,.38)', '#881337')}}`,
  `html[data-ag-cs-light-preset="alabaster"][data-ag-cs-theme="light"] ${ROOT_SEL}{--sg-bg:rgba(255,253,248,.96);--sg-fg:#261e14;--sg-muted:#5c4f3d;--sg-shadow:0 12px 30px rgba(42,32,20,.11),inset 0 1px 0 rgba(255,255,255,.90);--sg-cbg:rgba(42,32,20,.05);--sg-cbd:rgba(42,32,20,.12);--sg-ck:#6e5e49;--sg-cv:#261e14}`,
  `html[data-ag-cs-motion="off"] ${ROOT_SEL},html[data-ag-cs-perf="performance"] ${ROOT_SEL}{backdrop-filter:none}`,
  sRule(' .ag-sg-head', 'display:flex;align-items:center;justify-content:space-between;gap:8px'),
  sRule(' .ag-sg-title-wrap', 'display:flex;align-items:center;gap:7px;min-width:0'),
  sRule(' .ag-sg-badge', 'display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:600;background:var(--sg-tbg);color:var(--sg-tfg);border:1px solid var(--sg-bd);flex-shrink:0'),
  sRule(' .ag-sg-dot', 'width:6px;height:6px;border-radius:50%;background:var(--sg-dot);flex-shrink:0'),
  sRule(' .ag-sg-title', 'font-weight:600;font-size:12.5px;color:var(--sg-title);white-space:nowrap;overflow:hidden;text-overflow:ellipsis'),
  sRule(' .ag-sg-close', 'background:transparent;border:none;color:var(--sg-muted);cursor:pointer;font-size:14px;line-height:1;padding:2px 6px;border-radius:6px;flex-shrink:0'),
  sRule(' .ag-sg-close:hover', 'background:var(--sg-bhv);color:var(--sg-fg)'),
  sRule(' .ag-sg-metrics', 'display:flex;flex-wrap:wrap;gap:5px;align-items:center'),
  sRule(' .ag-sg-chip', 'display:inline-flex;align-items:baseline;gap:4px;padding:2.5px 7.5px;border-radius:999px;font-size:11px;background:var(--sg-cbg);border:1px solid var(--sg-cbd);color:var(--sg-cv)'),
  sRule(' .ag-sg-chip[data-warn="1"]', 'background:var(--sg-tbg);border-color:var(--sg-bd);color:var(--sg-tfg)'),
  sRule(' .ag-sg-chip-k', 'color:var(--sg-ck);font-size:10.5px'),
  sRule(' .ag-sg-chip[data-warn="1"] .ag-sg-chip-k', 'color:inherit;opacity:.85'),
  sRule(' .ag-sg-chip-v', 'font-weight:600;font-variant-numeric:tabular-nums'),
  sRule(' .ag-sg-desc', 'margin:0;color:var(--sg-muted);font-size:11.5px'),
  sRule(' .ag-sg-actions', 'display:flex;flex-wrap:wrap;gap:6px;align-items:center'),
  sRule(' .ag-sg-quick', 'display:flex;flex-wrap:wrap;gap:5px;align-items:center;padding-top:7px;border-top:1px solid var(--sg-sep)'),
  sRule(' .ag-sg-btn', 'border-radius:7px;padding:5px 10px;font-size:11.5px;font-weight:500;cursor:pointer;border:1px solid var(--sg-bbd);background:var(--sg-bbg);color:var(--sg-fg);transition:background .14s ease,border-color .14s ease'),
  sRule(' .ag-sg-btn:hover', 'background:var(--sg-bhv)'),
  sRule(' .ag-sg-btn:disabled', 'opacity:.55;cursor:default'),
  sRule(' .ag-sg-btn-primary', 'background:var(--sg-pbg);border-color:var(--sg-pbd);color:var(--sg-pfg);font-weight:600'),
  sRule(' .ag-sg-btn-primary:hover', 'background:var(--sg-phv)'),
  sRule(' .ag-sg-btn-ghost', 'padding:4px 8px;font-size:11px;border-radius:6px'),
  sRule(' .ag-sg-confirm', 'padding:9px 10px;border-radius:8px;background:var(--sg-tbg);border:1px solid var(--sg-bd);display:flex;flex-direction:column;gap:7px'),
  sRule(' .ag-sg-confirm[hidden]', 'display:none!important'),
  sRule(' .ag-sg-check', 'display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--sg-fg);cursor:pointer;user-select:none'),
  sRule(' .ag-sg-check input', 'margin:0;accent-color:var(--sg-dot);cursor:pointer'),
  sRule(' .ag-sg-status', 'font-size:11px;color:var(--sg-muted);line-height:1.4'),
  sRule(' .ag-sg-status:empty', 'display:none'),
  sRule(' .ag-sg-status[data-tone="ok"]', 'color:var(--sg-ok)'),
  sRule(' .ag-sg-status[data-tone="err"]', 'color:var(--sg-err)'),
].join('');

export function buildStorageGuardDismissExpression() {
  return `(() => {
    try {
      document.getElementById(${JSON.stringify(STORAGE_GUARD_ROOT_ID)})?.remove?.();
      document.getElementById(${JSON.stringify(STORAGE_GUARD_STYLE_ID)})?.remove?.();
      return { dismissed: true };
    } catch { return { dismissed: false }; }
  })()`;
}

function clampPressureLevel(raw) {
  const n = Number(raw);
  return !Number.isFinite(n) || n <= 1 ? 1 : (n >= 3 ? 3 : 2);
}

function sanitizeMetrics(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pickNum = (v) => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null);
  const out = {
    osFreeMb: pickNum(raw.osFreeMb),
    osTotalMb: pickNum(raw.osTotalMb),
    lsMemoryMb: pickNum(raw.lsMemoryMb),
    agyFamilyMb: pickNum(raw.agyFamilyMb),
    conversationsMb: pickNum(raw.conversationsMb),
    brainMb: pickNum(raw.brainMb),
    gomemlimitCurrent: typeof raw.gomemlimitCurrent === 'string' ? raw.gomemlimitCurrent.trim().slice(0, 32) : '',
  };
  return (out.osFreeMb !== null || (out.conversationsMb > 0) || (out.brainMb > 0) || (out.lsMemoryMb > 0) || (out.agyFamilyMb > 0)) ? out : null;
}

function sanitizeActions(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const recRaw = typeof src.gomemlimitRecommended === 'string' ? src.gomemlimitRecommended.trim() : '';
  return {
    showGomemlimitPreset: Boolean(src.showGomemlimitPreset),
    gomemlimitRecommended: GOMEMLIMIT_PRESET_RE.test(recRaw) ? recRaw : '2GiB',
    showCompactAction: Boolean(src.showCompactAction),
    showFlushCacheAction: Boolean(src.showFlushCacheAction),
    includeBrainDefault: src.includeBrainDefault !== undefined ? Boolean(src.includeBrainDefault) : true,
  };
}

// Self-contained page mount routine serialized into CDP Runtime.evaluate (zero external closures).
function mountStorageGuardBanner(cfg) {
  try {
    if (typeof document === 'undefined' || !document.body) return { mounted: false, reason: 'no-body' };
    const hasVisibleBusy = () => {
      const list = typeof document.querySelectorAll === 'function'
        ? document.querySelectorAll(cfg.busySel)
        : (document.querySelector(cfg.busySel) ? [document.querySelector(cfg.busySel)] : []);
      for (let i = 0; i < list.length; i += 1) {
        const el = list[i];
        if (!el || el.hidden === true) continue;
        try {
          if (typeof el.closest === 'function') {
            if (el.closest('[hidden]') || el.closest('[aria-hidden="true"]') || el.closest('[data-state="closed"]')) continue;
            const runPanel = el.closest('[data-testid="running-items-panel"]');
            if (runPanel && (runPanel.classList?.contains?.('grid-rows-[0fr]') || String(runPanel.className || '').includes('grid-rows-[0fr]'))) continue;
          }
          if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) continue;
        } catch {}
        return true;
      }
      return false;
    };
    if (hasVisibleBusy()) return { mounted: false, reason: 'busy' };

    const normLang = (raw) => {
      const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-').split(/[.@]/)[0];
      if (!s || s === 'auto') return '';
      if (/^pt(?:-|$)/.test(s)) return 'pt-BR';
      const hit = ['en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi'].find((c) => s === c || s.startsWith(c + '-'));
      if (hit) return hit;
      if (/^zh-(?:tw|hk|mo|hant)(?:-|$)/.test(s)) return 'zh-TW';
      return /^(?:zh|yue)(?:-|$)/.test(s) ? 'zh-CN' : '';
    };

    const resolveLang = () => {
      if (cfg.lang && cfg.i18n[cfg.lang]) return cfg.lang;
      const docEl = document.documentElement;
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      const candidates = [docEl?.dataset?.agCsLang, docEl?.getAttribute?.('data-ag-cs-' + 'lang'), docEl?.lang, docEl?.getAttribute?.('lang'), nav?.language, nav?.languages?.[0]];
      for (const cand of candidates) { const h = normLang(cand); if (h && cfg.i18n[h]) return h; }
      const cp = cfg.copy || {};
      const sample = [cp.title, cp.summary, cp.archiveRestartBtn, cp.snooze24hBtn].filter(Boolean).join(' ');
      const fromCopy = /[\uac00-\ud7af]/.test(sample) ? 'ko' : /[\u3040-\u30ff]/.test(sample) ? 'ja' : /[\u4e00-\u9fff]/.test(sample) ? (/[\u5c01\u95dc\u9ad4\u9592\u5075\u91cd\u555f\u8a18\u61b6]/.test(sample) ? 'zh-TW' : 'zh-CN') : '';
      return (fromCopy && cfg.i18n[fromCopy]) ? fromCopy : (cfg.i18n.en ? 'en' : Object.keys(cfg.i18n)[0]);
    };

    const activeLang = resolveLang();
    const dict = cfg.i18n[activeLang] || cfg.i18n.en || {};
    const c = cfg.copy || {};
    const pick = (copyKey, fallbackVal) => (c[copyKey] !== undefined && c[copyKey] !== '' ? String(c[copyKey]) : String(fallbackVal || ''));
    const fmtSize = (mb) => {
      const v = Number(mb);
      return Number.isFinite(v) && v >= 0 ? (v >= 1024 ? (v / 1024).toFixed(1) + ' GB' : Math.round(v) + ' MB') : '';
    };

    const createEl = (tag, className, text, attrs) => {
      const el = document.createElement(tag);
      if (tag === 'button') el.type = 'button';
      if (className) el.className = className;
      if (text !== undefined && text !== null) el.textContent = String(text);
      if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
          if (v !== undefined && v !== null && v !== false) el.setAttribute(k, String(v));
        }
      }
      return el;
    };

    const makeBtn = (label, actionId, extraClass, onClick) => {
      const btn = createEl('button', extraClass ? 'ag-sg-btn ' + extraClass : 'ag-sg-btn', label, { 'data-ag-sg-action': actionId });
      if (typeof onClick === 'function') btn.addEventListener('click', () => onClick(btn));
      return btn;
    };

    const markNoTr = (el) => {
      if (!el?.setAttribute) return el;
      const attrs = [
        ['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'],
        ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'], ['data-ag-no-i18n', ''], ['data-ag-owned', '1'],
      ];
      for (const [k, v] of attrs) el.setAttribute(k, v);
      return el;
    };

    let st = document.getElementById(cfg.styleId);
    if (!st) {
      st = createEl('style', '', '', { id: cfg.styleId, 'data-ag-owned': '1' });
      (document.head || document.documentElement).appendChild(st);
    }
    if (st.textContent !== cfg.css) st.textContent = cfg.css;
    document.getElementById(cfg.rootId)?.remove?.();

    const level = cfg.level === 3 ? 3 : cfg.level === 2 ? 2 : 1;
    const root = markNoTr(createEl('aside', '', null, {
      id: cfg.rootId, role: 'status', 'aria-live': 'polite', 'data-level': level, 'data-ag-sg-lang': activeLang,
    }));

    const head = createEl('div', 'ag-sg-head');
    const titleWrap = createEl('div', 'ag-sg-title-wrap');
    const badge = createEl('span', 'ag-sg-badge', null, { 'data-ag-sg-level': level });
    badge.appendChild(createEl('span', 'ag-sg-dot', null, { 'aria-hidden': 'true' }));
    badge.appendChild(createEl('span', '', pick('levelBadge', dict['lvl' + level])));
    titleWrap.appendChild(badge);
    titleWrap.appendChild(createEl('span', 'ag-sg-title', pick('title', dict.title || 'Memory & DB Guard')));
    const closeBtn = createEl('button', 'ag-sg-close', '\u00d7', { 'aria-label': pick('close', dict.close || 'Close') });
    closeBtn.addEventListener('click', () => { root.remove(); });
    head.appendChild(titleWrap);
    head.appendChild(closeBtn);
    root.appendChild(head);

    const m = cfg.metrics;
    if (m) {
      const specs = [];
      if (m.conversationsMb > 0) specs.push({ id: 'db', k: dict.mDb || 'DB', v: fmtSize(m.conversationsMb), warn: m.conversationsMb >= 2500 });
      if (m.brainMb > 0) specs.push({ id: 'brain', k: 'brain', v: fmtSize(m.brainMb), warn: m.brainMb >= 5000 });
      if (m.osFreeMb !== null) specs.push({ id: 'free-ram', k: dict.mFree || 'Free RAM', v: fmtSize(m.osFreeMb), warn: m.osFreeMb < 4096 });
      if (m.lsMemoryMb > 0) specs.push({ id: 'ls', k: 'LS', v: fmtSize(m.lsMemoryMb), warn: m.lsMemoryMb >= 2500 });
      if (specs.length < 3 && m.agyFamilyMb > 0) specs.push({ id: 'agy', k: 'AGY', v: fmtSize(m.agyFamilyMb), warn: m.agyFamilyMb >= 5000 });
      if (specs.length > 0) {
        const metricsRow = createEl('div', 'ag-sg-metrics', null, { 'data-ag-sg-metrics': '1' });
        for (let i = 0; i < Math.min(specs.length, 4); i += 1) {
          const spec = specs[i];
          const chip = createEl('span', 'ag-sg-chip', null, { 'data-ag-sg-metric': spec.id, 'data-warn': spec.warn ? '1' : null });
          chip.appendChild(createEl('span', 'ag-sg-chip-k', spec.k));
          chip.appendChild(createEl('span', 'ag-sg-chip-v', spec.v));
          metricsRow.appendChild(chip);
        }
        root.appendChild(metricsRow);
      }
    }

    root.appendChild(createEl('p', 'ag-sg-desc', c.summary ? String(c.summary) : (m ? String(dict['hint' + level] || '') : '')));

    const status = createEl('div', 'ag-sg-status');
    const setStatus = (msg, tone) => {
      status.textContent = String(msg || '');
      if (tone) status.setAttribute('data-tone', tone);
      else status.removeAttribute('data-tone');
    };

    const busyDefault = 'AI or Swarm is running; retry when idle.';
    const callRepo = (payloadObj) => {
      try {
        const b = typeof window !== 'undefined' ? window.__agPrismRepoBridge : null;
        const pr = typeof b === 'function' ? Promise.resolve(b(payloadObj)) : (b?.call ? Promise.resolve(b.call(payloadObj)) : null);
        if (pr) return pr.then((val) => (val && typeof val === 'object' ? val : { ok: false, error: pick('failedMsg', 'Action failed') }), (err) => ({ ok: false, error: String(err?.message || err) }));
      } catch (err) { return Promise.resolve({ ok: false, error: String(err?.message || err) }); }
      return Promise.resolve({ ok: false, offline: true, error: dict.offlineMsg || 'Offline' });
    };

    const formatActionError = (r) => {
      if (!r || typeof r !== 'object') return pick('failedMsg', 'Action failed');
      const rawErr = typeof r.error === 'string' ? r.error.trim() : '';
      if (r.code === 'HOST_BUSY') return pick('busyBlockedMsg', rawErr || busyDefault);
      if (r.code === 'WATCHER_HANDOFF_UNCLAIMED') return rawErr && !/^[A-Z0-9_:-]+$/i.test(rawErr) ? rawErr : (dict.watcherUnclaimed || rawErr || 'Watcher unclaimed');
      if (r.timeout) return dict.timeoutMsg || rawErr || 'Timed out';
      if (r.offline) return dict.offlineMsg || rawErr || 'Offline';
      return rawErr || pick('failedMsg', 'Action failed');
    };

    const confirmBox = createEl('div', 'ag-sg-confirm', null, { 'data-ag-sg-confirm-box': '1' });
    confirmBox.hidden = true;

    const actions = createEl('div', 'ag-sg-actions');
    const btnArchiveRestart = makeBtn(pick('archiveRestartBtn', 'Archive & Restart'), 'open-confirm', 'ag-sg-btn-primary', () => {
      confirmBox.hidden = !confirmBox.hidden;
    });
    actions.appendChild(btnArchiveRestart);

    if (!cfg.autoArchiveOnExit) {
      actions.appendChild(makeBtn(pick('enableAutoExitBtn', 'Enable Auto-Archive on Exit'), 'enable-auto-exit', '', (btn) => {
        btn.disabled = true;
        try {
          if (typeof window !== 'undefined' && typeof window.__agPrismSetting === 'function') {
            window.__agPrismSetting(JSON.stringify({ key: 'autoArchiveOnExit', value: true }));
            setStatus(pick('autoExitEnabledMsg', 'Auto-archive on exit enabled'), 'ok');
            return;
          }
        } catch {}
        void callRepo({ action: 'storage-auto-exit', autoArchiveOnExit: true }).then((r) => {
          if (r && r.ok !== false && !r.timeout && !r.offline) setStatus(pick('autoExitEnabledMsg', 'Auto-archive on exit enabled'), 'ok');
          else { btn.disabled = false; setStatus(formatActionError(r), 'err'); }
        });
      }));
    }

    const btnSnooze = makeBtn(pick('snooze24hBtn', 'Snooze 24h'), 'snooze-24h', '', (btn) => {
      btn.disabled = true;
      void callRepo({ action: 'storage-guard-snooze', hours: 24 }).then((r) => {
        if (r?.ok === true && !r.timeout && !r.offline) root.remove();
        else { btn.disabled = false; setStatus(formatActionError(r), 'err'); }
      });
    });
    actions.appendChild(btnSnooze);
    root.appendChild(actions);

    const actCfg = cfg.actions || {};
    if (actCfg.showGomemlimitPreset || actCfg.showFlushCacheAction || actCfg.showCompactAction) {
      const quickRow = createEl('div', 'ag-sg-quick', null, { 'data-ag-sg-quick': '1' });

      if (actCfg.showGomemlimitPreset) {
        const presetVal = actCfg.gomemlimitRecommended || '2GiB';
        quickRow.appendChild(makeBtn(String(dict.gomemBtn || 'Set GOMEMLIMIT {v}').replace(/\{v\}/g, presetVal), 'apply-gomemlimit', 'ag-sg-btn-ghost', (btn) => {
          btn.disabled = true;
          void callRepo({ action: 'gomemlimit-apply', value: presetVal }).then((r) => {
            if (r && r.ok === true && !r.timeout && !r.offline) {
              const appliedVal = (typeof r.value === 'string' && r.value.trim()) ? r.value.trim() : presetVal;
              btn.textContent = String(dict.gomemDoneBtn || 'Set to {v}').replace(/\{v\}/g, appliedVal);
              setStatus(String(dict.gomemDoneMsg || 'GOMEMLIMIT set to {v}').replace(/\{v\}/g, appliedVal), 'ok');
            } else {
              btn.disabled = false;
              setStatus(formatActionError(r), 'err');
            }
          });
        }));
      }

      if (actCfg.showFlushCacheAction) {
        const normMb = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? (n > 1048576 ? n / 1048576 : n) : null; };
        quickRow.appendChild(makeBtn(dict.flushBtn || 'Flush Plugin Cache', 'flush-cache', 'ag-sg-btn-ghost', (btn) => {
          btn.disabled = true;
          void callRepo({ action: 'memory-flush-cache' }).then((r) => {
            btn.disabled = false;
            if (r?.ok === true && !r.timeout && !r.offline) {
              if (r.busy === true || r.released === false) {
                setStatus(dict.flushBusy || 'Telemetry busy, try again shortly.', '');
                return;
              }
              const beforeMb = normMb(r.beforeMb ?? r.beforeRssMb ?? r.rssBeforeMb ?? r.rssBefore);
              const afterMb = normMb(r.afterMb ?? r.afterRssMb ?? r.rssAfterMb ?? r.rssAfter);
              const freedMb = normMb(r.freedMb) ?? (beforeMb !== null && afterMb !== null ? Math.max(0, beforeMb - afterMb) : null);
              if (beforeMb !== null && afterMb !== null) {
                let msg = String(dict.flushDoneRss || 'Cache flushed: {before} -> {after}')
                  .replace(/\{before\}/g, fmtSize(beforeMb)).replace(/\{after\}/g, fmtSize(afterMb));
                if (freedMb !== null && freedMb >= 1) msg += ' (-' + fmtSize(freedMb) + ')';
                setStatus(msg, 'ok');
              } else {
                const baseMsg = dict.flushDone || 'Plugin cache flushed';
                setStatus(freedMb !== null && freedMb >= 1 ? baseMsg + ' (-' + fmtSize(freedMb) + ')' : baseMsg, 'ok');
              }
            } else setStatus(formatActionError(r), 'err');
          });
        }));
      }

      if (actCfg.showCompactAction) {
        const findSafeComposer = () => {
          const sideSel = '[data-side-panel-focus-scope="true"],[data-testid="side-question-panel"],[data-testid="subagent-tab-conversation"]';
          const boxes = document.querySelectorAll?.('[data-testid="agent-input-box"],.surface-composer-card') || [];
          for (const box of boxes) {
            if (!box || box.hidden === true || box.closest?.(sideSel)) continue;
            for (const ed of box.querySelectorAll?.('[data-lexical-editor="true"],[contenteditable="true"],textarea') || []) {
              if (!ed || ed.hidden === true || ed.disabled === true) continue;
              if (ed.closest?.(sideSel) || ed.closest?.('[hidden]') || ed.closest?.('[aria-hidden="true"]')) continue;
              if (ed.style && (ed.style.display === 'none' || ed.style.visibility === 'hidden')) continue;
              return ed;
            }
          }
          return null;
        };
        quickRow.appendChild(makeBtn(dict.compactBtn || '/compact Current Chat', 'guide-compact', 'ag-sg-btn-ghost', () => {
          if (hasVisibleBusy()) { setStatus(pick('busyBlockedMsg', 'AI or Swarm is running; retry when idle.'), 'err'); return; }
          try {
            const res = window?.__agPrismContextGuard?.prefillCompact?.();
            if (res?.ok) { setStatus(dict.compactFilled || 'Inserted /compact in composer.', 'ok'); return; }
            if (res?.reason === 'draft-present') { setStatus(dict.compactHasDraft || 'Draft preserved.', ''); return; }
          } catch {}
          const ed = findSafeComposer();
          if (!ed) { setStatus(dict.compactNoEditor || 'Open a chat view and enter /compact.', ''); return; }
          const isField = /^(?:TEXTAREA|INPUT)$/i.test(String(ed.tagName || ''));
          const curText = String((isField ? ed.value : ed.textContent) || '').replace(/\u200B/g, '').trim();
          if (curText && curText !== '/compact') { setStatus(dict.compactHasDraft || 'Draft preserved.', ''); return; }
          try {
            try { ed.focus?.({ preventScroll: true }); } catch { ed.focus?.(); }
            if (curText !== '/compact') {
              const notify = () => { if (typeof Event === 'function') ed.dispatchEvent?.(new Event('input', { bubbles: true })); };
              if (isField) { ed.value = '/compact'; notify(); }
              else {
                let inserted = false;
                try {
                  const sel = (typeof window !== 'undefined' && window.getSelection?.()) || document.getSelection?.();
                  if (sel?.removeAllRanges && typeof document.createRange === 'function') {
                    const rg = document.createRange();
                    rg.selectNodeContents(ed); rg.collapse(false);
                    sel.removeAllRanges(); sel.addRange(rg);
                  }
                  if (typeof document.execCommand === 'function') inserted = Boolean(document.execCommand('insertText', false, '/compact'));
                } catch {}
                if (!inserted) { ed.textContent = '/compact'; notify(); }
              }
            }
            setStatus(dict.compactFilled || 'Inserted /compact in composer.', 'ok');
          } catch { setStatus(dict.compactNoEditor || 'Open a chat view and enter /compact.', ''); }
        }));
      }
      root.appendChild(quickRow);
    }

    confirmBox.appendChild(createEl('p', 'ag-sg-desc', pick('confirmDesc', 'Will preserve token stats, close Antigravity gracefully, move finished subagents (>2h) without deleting any files, keep all main chats, and relaunch.')));
    const brainLabel = createEl('label', 'ag-sg-check');
    const chkBrain = createEl('input', '', null, { type: 'checkbox', 'data-ag-sg-option': 'include-brain' });
    chkBrain.checked = Boolean(actCfg.includeBrainDefault !== false);
    brainLabel.appendChild(chkBrain);
    brainLabel.appendChild(createEl('span', '', pick('includeBrainLabel', dict.includeBrainLabel || 'Also cold-archive linked brain/ (1-click restore)')));
    confirmBox.appendChild(brainLabel);

    const confirmBtns = createEl('div', 'ag-sg-actions');
    const btnCancel = makeBtn(pick('cancelBtn', 'Cancel'), 'cancel-confirm', '', () => { confirmBox.hidden = true; });
    const btnConfirm = makeBtn(pick('confirmBtn', 'Confirm Archive & Restart'), 'confirm-archive-restart', 'ag-sg-btn-primary', (btn) => {
      if (hasVisibleBusy()) { setStatus(pick('busyBlockedMsg', busyDefault), 'err'); return; }
      const setBusy = (v) => { btn.disabled = v; btnArchiveRestart.disabled = v; chkBrain.disabled = v; };
      setBusy(true);
      setStatus(pick('runningMsg', 'Saving token ledger & launching safe offline archiver...'), '');
      void callRepo({ action: 'archive-and-restart', confirm: true, includeBrain: Boolean(chkBrain.checked) }).then((r) => {
        if (r?.ok === true && !r.timeout && !r.offline) {
          btnCancel.disabled = true; btnSnooze.disabled = true;
          setStatus(pick('scheduledMsg', 'Scheduled safe offline archive & restart.'), 'ok');
        } else {
          setBusy(false);
          setStatus(formatActionError(r), 'err');
        }
      });
    });
    confirmBtns.appendChild(btnCancel);
    confirmBtns.appendChild(btnConfirm);
    confirmBox.appendChild(confirmBtns);

    root.appendChild(confirmBox);
    root.appendChild(status);
    document.body.appendChild(root);
    return { mounted: true, level, lang: activeLang };
  } catch (err) {
    return { mounted: false, error: String(err?.message || err) };
  }
}

/**
 * Build an on-demand, idle-guarded 3-tier memory/storage capsule expression.
 * Uses pure DOM APIs, 5+1 anti-translate attributes, 11-locale fallbacks, and full legacy compatibility.
 */
export function buildStorageGuardBannerExpression(payload = {}) {
  const explicitLang = normalizeGuardLocale(payload.lang, '');
  const i18nPack = explicitLang ? { [explicitLang]: GUARD_I18N[explicitLang] } : GUARD_I18N;
  const safeData = serializeSafeJson({
    rootId: STORAGE_GUARD_ROOT_ID,
    styleId: STORAGE_GUARD_STYLE_ID,
    css: BANNER_CSS,
    busySel: BUSY_SELECTOR,
    autoArchiveOnExit: Boolean(payload.autoArchiveOnExit),
    lang: explicitLang,
    level: clampPressureLevel(payload.memoryPressureLevel),
    metrics: sanitizeMetrics(payload.metrics),
    actions: sanitizeActions(payload.actions),
    copy: payload.copy && typeof payload.copy === 'object' ? payload.copy : {},
    i18n: i18nPack,
  });
  return `(${mountStorageGuardBanner.toString()})(${safeData})`;
}
