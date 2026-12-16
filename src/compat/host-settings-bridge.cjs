// Antigravity 宿主设置桥接契约与前端安全探测/操作助手（L1 兼容叶子模块，0 外部依赖、0 危险写入）
(function (root, factory) {
  const api = factory();
  if (root && typeof root === 'object') root.__agPrismHostSettingsBridge = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__agPrismHostSettingsBridge = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  const serializeJsonForEval = (val) =>
    String(JSON.stringify(val === undefined ? null : val)).replace(
      /[<>/\u2028\u2029]/g,
      (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`
    );

  const CANONICAL_LOCALES = Object.freeze(['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
  const IGNORED_ANCESTOR_SELECTORS = Object.freeze([
    '#ag-cs-settings-sec', '#ag-prism-periodic-picker-root', '.ag-cs-home-panel',
    '.ag-prism-thought-overlay', '[data-ag-prism-ui]', '[data-testid="step-plan"]',
  ]);

  const SHOW_THINKING_KEYWORDS = Object.freeze({
    'zh-CN': Object.freeze(['显示思考', '开启深度思考', '深度思考模式', '思考过程', '思考流程']),
    'zh-TW': Object.freeze(['顯示思考', '開啟深度思考', '深度思考模式', '思考過程', '思考流程']),
    en: Object.freeze(['show thinking', 'enable thinking mode', 'enable thinking', 'thinking mode', 'thinking process', 'show thought']),
    ja: Object.freeze(['思考を表示', '思考モード', '思考プロセス']),
    ko: Object.freeze(['생각 표시', '사고 모드', '사고 과정']),
    es: Object.freeze(['mostrar pensamiento', 'modo de pensamiento', 'proceso de pensamiento']),
    fr: Object.freeze(['afficher la réflexion', 'mode réflexion', 'processus de réflexion']),
    de: Object.freeze(['denken anzeigen', 'denkmodus', 'denkprozess']),
    tr: Object.freeze(['düşünmeyi göster', 'düşünme modunu etkinleştir', 'düşünme modu', 'düşünme süreci']),
    vi: Object.freeze(['hiện suy luận', 'hiển thị suy luận', 'bật chế độ suy luận', 'chế độ suy luận', 'quá trình suy luận']),
    'pt-BR': Object.freeze(['mostrar pensamento', 'ativar modo de pensamento', 'modo de pensamento', 'processo de pensamento']),
  });

  const OPEN_SETTINGS_KEYWORDS = Object.freeze({
    'zh-CN': Object.freeze(['打开设置', '打开设置菜单', '设置']),
    'zh-TW': Object.freeze(['打開設定', '開啟設定', '開啟設定選單', '設定']),
    en: Object.freeze(['open settings', 'open settings menu', 'settings']),
    ja: Object.freeze(['設定を開く', '設定メニューを開く', '設定']),
    ko: Object.freeze(['설정 열기', '설정 메뉴 열기', '설정']),
    es: Object.freeze(['abrir configuración', 'configuración', 'ajustes']),
    fr: Object.freeze(['ouvrir les paramètres', 'paramètres']),
    de: Object.freeze(['einstellungen öffnen', 'einstellungen']),
    tr: Object.freeze(['ayarları aç', 'ayarlar menüsünü aç', 'ayarlar']),
    vi: Object.freeze(['mở cài đặt', 'mở menu cài đặt', 'cài đặt']),
    'pt-BR': Object.freeze(['abrir configurações', 'abrir menu de configurações', 'configurações']),
  });

  const HOST_SETTINGS_BRIDGE_SPEC = Object.freeze({
    version: 1,
    locales: CANONICAL_LOCALES,
    ignoredAncestors: IGNORED_ANCESTOR_SELECTORS,
    showThinking: Object.freeze({
      id: 'showThinking', tier: 'advisory', scope: 'settings-bridge',
      selectors: Object.freeze([
        '[data-testid="show-thinking-toggle"]', '[data-testid="enable-thinking-toggle"]', '[data-testid="thinking-toggle"]',
        '[data-testid*="show-thinking" i]', '[data-testid*="thinking-mode" i]',
        'button[role="switch"][aria-label*="thinking" i]', '[role="switch"][aria-label*="thinking" i]',
        'input[type="checkbox"][aria-label*="thinking" i]', '[role="checkbox"][aria-label*="thinking" i]',
        'button[aria-pressed][aria-label*="thinking" i]',
      ]),
      controlSelector: 'button[role="switch"], [role="switch"], input[type="checkbox"], [role="checkbox"], button[aria-pressed]',
      labelKeywords: SHOW_THINKING_KEYWORDS,
    }),
    openNativeSettings: Object.freeze({
      id: 'openNativeSettings', tier: 'advisory', scope: 'shell',
      selectors: Object.freeze([
        '[data-testid="settings-button"]', '[data-testid="open-settings-button"]', '[data-testid="open-settings"]',
        'button[data-sim-action="open-settings"]', 'button[aria-label*="settings" i]', '[role="button"][aria-label*="settings" i]',
        '[role="menuitem"][aria-label*="settings" i]', 'button[title*="settings" i]', '[data-tooltip-id*="settings" i]',
      ]),
      iconSelectors: Object.freeze(['svg.lucide-settings', '.lucide-settings', '[data-host-icon="settings"]']),
      triggerSelector: 'button, [role="button"], [role="menuitem"], a[role="button"]',
      labelKeywords: OPEN_SETTINGS_KEYWORDS,
    }),
    appearanceNav: Object.freeze({
      id: 'appearanceNav', tier: 'advisory', scope: 'settings-dialog',
      selectors: Object.freeze([
        '[data-testid="settings-nav-item-Appearance"]',
        '[role="dialog"] [data-testid*="appearance" i]',
        '[role="dialog"] button[aria-label*="appearance" i]',
      ]),
      dialogSelector: '[role="dialog"]',
    }),
  });

  const ALL_THINKING_TERMS = Object.freeze(Object.values(SHOW_THINKING_KEYWORDS).flat().map((s) => s.toLowerCase()));
  const ALL_SETTINGS_TERMS = new Set(Object.values(OPEN_SETTINGS_KEYWORDS).flat().map((s) => s.toLowerCase()));

  function safeAttr(el, name) {
    if (!el) return null;
    try {
      if (typeof el.getAttribute === 'function') { const v = el.getAttribute(name); return v === undefined ? null : v; }
      if (el.attrs && Object.prototype.hasOwnProperty.call(el.attrs, name)) return el.attrs[name];
    } catch {}
    return null;
  }
  function hasAttr(el, name) {
    if (!el) return false;
    try { return typeof el.hasAttribute === 'function' ? el.hasAttribute(name) : Boolean(el.attrs && Object.prototype.hasOwnProperty.call(el.attrs, name)); } catch { return false; }
  }
  function safeQueryAll(root, selector) {
    if (!root || typeof root.querySelectorAll !== 'function' || !selector) return [];
    try { const list = root.querySelectorAll(selector); return list ? Array.from(list) : []; } catch { return []; }
  }
  function hasClass(el, cls) {
    if (!el || !cls) return false;
    if (el.classList && typeof el.classList.contains === 'function') return el.classList.contains(cls);
    if (el.classes && typeof el.classes.has === 'function') return el.classes.has(cls);
    return String(el.className || safeAttr(el, 'class') || '').split(/\s+/).includes(cls);
  }
  function matchesToken(el, token) {
    if (!el || !token) return false;
    if (token.startsWith('#')) return (el.id || safeAttr(el, 'id')) === token.slice(1);
    if (token.startsWith('.')) return hasClass(el, token.slice(1));
    if (token.startsWith('[')) {
      const m = /^\[([^\]=]+)(?:="([^"]*)")?\]$/.exec(token);
      return Boolean(m && hasAttr(el, m[1]) && (m[2] === undefined || safeAttr(el, m[1]) === m[2]));
    }
    const dot = token.indexOf('.');
    return dot > 0 ? String(el.tagName || '').toUpperCase() === token.slice(0, dot).toUpperCase() && hasClass(el, token.slice(dot + 1)) : String(el.tagName || '').toUpperCase() === token.toUpperCase();
  }
  function isInsideIgnoredAncestor(el) {
    for (let cur = el; cur && cur.tag !== '#document'; cur = cur.parentElement || cur.parent) {
      for (let i = 0; i < IGNORED_ANCESTOR_SELECTORS.length; i++) if (matchesToken(cur, IGNORED_ANCESTOR_SELECTORS[i])) return true;
    }
    return false;
  }
  function findFirstDescendant(root, token) {
    if (!root || !token) return null;
    if (typeof root.querySelector === 'function') { try { const hit = root.querySelector(token); if (hit) return hit; } catch {} }
    const queue = Array.isArray(root.children) ? [...root.children] : [];
    while (queue.length > 0) {
      const node = queue.shift();
      if (matchesToken(node, token)) return node;
      if (Array.isArray(node?.children) && node.children.length > 0) queue.push(...node.children);
    }
    return null;
  }
  function isElementVisible(el) {
    if (!el || el.hidden === true || hasAttr(el, 'hidden')) return false;
    if (String(safeAttr(el, 'aria-hidden') || '').toLowerCase() === 'true') return false;
    if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;
    if (/display\s*:\s*none|visibility\s*:\s*hidden/.test(String(safeAttr(el, 'style') || '').toLowerCase())) return false;
    if (typeof el.getBoundingClientRect === 'function') { try { const r = el.getBoundingClientRect(); if (r && r.width === 0 && r.height === 0) return false; } catch {} }
    return true;
  }
  function isElementDisabled(el) {
    return !el || Boolean(el.disabled === true || hasAttr(el, 'disabled') || String(safeAttr(el, 'aria-disabled') || '').toLowerCase() === 'true');
  }
  function isInteractiveSwitch(el) {
    if (!el) return false;
    const tag = String(el.tagName || '').toUpperCase(), role = String(safeAttr(el, 'role') || '').toLowerCase(), type = String(safeAttr(el, 'type') || el.type || '').toLowerCase();
    return role === 'switch' || role === 'checkbox' || (tag === 'INPUT' && type === 'checkbox') || (tag === 'BUTTON' && hasAttr(el, 'aria-pressed'));
  }
  function readSwitchChecked(el) {
    if (!el) return null;
    for (const attr of ['aria-checked', 'aria-pressed', 'data-checked']) { const v = safeAttr(el, attr); if (v === 'true') return true; if (v === 'false') return false; }
    const ds = String(safeAttr(el, 'data-state') || '').toLowerCase();
    if (ds === 'checked') return true;
    if (ds === 'unchecked') return false;
    if (typeof el.checked === 'boolean') return el.checked;
    return String(el.tagName || '').toUpperCase() === 'INPUT' && hasAttr(el, 'checked') ? true : null;
  }

  function collectLabelText(doc, el) {
    const parts = [];
    for (const k of ['aria-label', 'title', 'data-tooltip-id']) {
      const v = safeAttr(el, k);
      if (v) parts.push(v);
    }
    const lblBy = safeAttr(el, 'aria-labelledby');
    if (lblBy && doc && typeof doc.querySelector === 'function') {
      for (const id of String(lblBy).split(/\s+/).filter(Boolean)) {
        try { const ref = doc.querySelector(`#${id}`); if (ref && ref.textContent) parts.push(ref.textContent); } catch {}
      }
    }
    if (typeof el.textContent === 'string' && el.textContent.trim()) parts.push(el.textContent.trim());
    const parent = el.parentElement || el.parent;
    if (parts.length === 0 && parent && typeof parent.textContent === 'string') {
      const pTxt = parent.textContent.trim();
      if (pTxt && pTxt.length <= 160) parts.push(pTxt);
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function findShowThinkingControl(doc) {
    if (!doc) return { found: false, el: null, checked: null, selector: '' };
    const spec = HOST_SETTINGS_BRIDGE_SPEC.showThinking;
    for (let i = 0; i < spec.selectors.length; i++) {
      const sel = spec.selectors[i];
      const hits = safeQueryAll(doc, sel);
      for (let j = 0; j < hits.length; j++) {
        let node = hits[j];
        if (isInsideIgnoredAncestor(node)) continue;
        if (!isInteractiveSwitch(node)) {
          const nested = findFirstDescendant(node, '[role="switch"]') || findFirstDescendant(node, '[role="checkbox"]') || findFirstDescendant(node, '[type="checkbox"]');
          if (nested) node = nested;
        }
        if (!isElementVisible(node)) continue;
        return { found: true, el: node, checked: readSwitchChecked(node), selector: sel };
      }
    }
    const controls = safeQueryAll(doc, spec.controlSelector);
    for (let i = 0; i < controls.length; i++) {
      const ctrl = controls[i];
      if (isInsideIgnoredAncestor(ctrl) || !isElementVisible(ctrl)) continue;
      const lbl = collectLabelText(doc, ctrl);
      if (lbl && ALL_THINKING_TERMS.some((kw) => lbl.includes(kw))) {
        return { found: true, el: ctrl, checked: readSwitchChecked(ctrl), selector: 'semantic:showThinking' };
      }
    }
    return { found: false, el: null, checked: null, selector: '' };
  }

  function detectShowThinking(doc) {
    const hit = findShowThinkingControl(doc);
    if (!hit.found) return { found: false, checked: null, fallbackToNative: true };
    return { found: true, checked: hit.checked, selector: hit.selector, fallbackToNative: hit.checked === null };
  }

  function toggleShowThinking(doc, nextVal) {
    const hit = findShowThinkingControl(doc);
    if (!hit.found || !hit.el) return { ok: false, fallbackToNative: true, reason: 'anchor_missing' };
    if (isElementDisabled(hit.el)) return { ok: false, fallbackToNative: true, reason: 'anchor_disabled', selector: hit.selector };
    if (hit.checked === null) return { ok: false, fallbackToNative: true, reason: 'state_unreadable', selector: hit.selector };
    if (typeof nextVal === 'boolean' && hit.checked === nextVal) return { ok: true, checked: hit.checked, fallbackToNative: false, selector: hit.selector };
    if (typeof hit.el.click !== 'function') return { ok: false, fallbackToNative: true, reason: 'not_clickable', selector: hit.selector };
    hit.el.click();
    const after = readSwitchChecked(hit.el);
    const desired = typeof nextVal === 'boolean' ? nextVal : !hit.checked;
    if (after === desired) return { ok: true, checked: after, fallbackToNative: false, selector: hit.selector };
    return { ok: false, fallbackToNative: true, reason: 'state_unchanged', checked: after, selector: hit.selector };
  }

  function findNativeSettingsTrigger(doc) {
    if (!doc) return { found: false, el: null, method: '', selector: '' };
    const spec = HOST_SETTINGS_BRIDGE_SPEC.openNativeSettings;
    for (let i = 0; i < spec.selectors.length; i++) {
      const sel = spec.selectors[i];
      const hits = safeQueryAll(doc, sel);
      for (let j = 0; j < hits.length; j++) {
        const node = hits[j];
        if (isInsideIgnoredAncestor(node) || !isElementVisible(node) || isElementDisabled(node)) continue;
        const role = String(safeAttr(node, 'role') || '').toLowerCase();
        const tid = String(safeAttr(node, 'data-testid') || '');
        if (role === 'tab' && tid !== 'settings-button' && tid !== 'open-settings-button') continue;
        return { found: true, el: node, method: 'selector', selector: sel };
      }
    }
    const triggers = safeQueryAll(doc, spec.triggerSelector);
    for (let i = 0; i < triggers.length; i++) {
      const el = triggers[i];
      if (isInsideIgnoredAncestor(el) || !isElementVisible(el) || isElementDisabled(el)) continue;
      for (let k = 0; k < spec.iconSelectors.length; k++) {
        if (findFirstDescendant(el, spec.iconSelectors[k])) return { found: true, el, method: 'icon', selector: spec.iconSelectors[k] };
      }
      const cands = [safeAttr(el, 'aria-label'), safeAttr(el, 'title'), safeAttr(el, 'data-tooltip-id'), typeof el.textContent === 'string' ? el.textContent : ''];
      for (let c = 0; c < cands.length; c++) {
        const txt = String(cands[c] || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (txt && txt.length <= 40 && !/[:：\r\n]/.test(txt) && ALL_SETTINGS_TERMS.has(txt)) {
          return { found: true, el, method: 'semantic-label', selector: 'semantic:openNativeSettings' };
        }
      }
    }
    return { found: false, el: null, method: '', selector: '' };
  }

  function openNativeSettings(doc) {
    const hit = findNativeSettingsTrigger(doc);
    if (!hit.found || !hit.el || typeof hit.el.click !== 'function') return { ok: false, fallbackToNative: true, reason: 'trigger_missing' };
    hit.el.click();
    return { ok: true, method: hit.method, selector: hit.selector, fallbackToNative: false };
  }

  function evaluateSettingsBridgeInDoc(doc) {
    const thinking = detectShowThinking(doc);
    const settings = findNativeSettingsTrigger(doc);
    return {
      advisory: true,
      nonGating: true,
      status: thinking.found && settings.found ? 'OK' : thinking.found || settings.found ? 'PARTIAL' : 'UNAVAILABLE',
      entries: [
        { id: 'showThinking', tier: 'advisory', scope: 'settings-bridge', found: thinking.found, checked: thinking.checked, selector: thinking.selector || '', fallbackToNative: thinking.fallbackToNative, status: thinking.found ? (thinking.checked === null ? 'UNREADABLE' : 'READY') : 'FALLBACK_NATIVE' },
        { id: 'openNativeSettings', tier: 'advisory', scope: 'shell', found: settings.found, method: settings.method || '', selector: settings.selector || '', fallbackToNative: !settings.found, status: settings.found ? 'READY' : 'ABSENT' },
      ],
    };
  }

  function buildLiveBridgeProbeExpression() {
    const specJson = serializeJsonForEval({
      ignored: IGNORED_ANCESTOR_SELECTORS, thinkingSelectors: HOST_SETTINGS_BRIDGE_SPEC.showThinking.selectors,
      controlSelector: HOST_SETTINGS_BRIDGE_SPEC.showThinking.controlSelector, thinkingTerms: ALL_THINKING_TERMS,
      settingsSelectors: HOST_SETTINGS_BRIDGE_SPEC.openNativeSettings.selectors, iconSelectors: HOST_SETTINGS_BRIDGE_SPEC.openNativeSettings.iconSelectors,
      triggerSelector: HOST_SETTINGS_BRIDGE_SPEC.openNativeSettings.triggerSelector, settingsTerms: [...ALL_SETTINGS_TERMS],
    });
    return `(() => { const c = ${specJson}, qsa = (s) => { try { return Array.from(document.querySelectorAll(s)); } catch { return []; } }, ign = (e) => c.ignored.some((s) => { try { return Boolean(e.closest(s)); } catch { return false; } }), vis = (e) => { if (!e || e.hidden || e.getAttribute('aria-hidden') === 'true') return false; try { const r = e.getBoundingClientRect(); if (r && r.width === 0 && r.height === 0) return false; } catch {} return true; }, chk = (e) => { for (const a of ['aria-checked', 'aria-pressed', 'data-checked']) { const v = e.getAttribute(a); if (v === 'true') return true; if (v === 'false') return false; } const d = (e.getAttribute('data-state') || '').toLowerCase(); return d === 'checked' ? true : d === 'unchecked' ? false : (typeof e.checked === 'boolean' ? e.checked : null); }; let th = { found: false, checked: null, selector: '', fallbackToNative: true }; for (const s of c.thinkingSelectors) { const h = qsa(s).find((n) => !ign(n) && vis(n)); if (h) { const v = chk(h); th = { found: true, checked: v, selector: s, fallbackToNative: v === null }; break; } } if (!th.found) { const n = qsa(c.controlSelector).find((e) => !ign(e) && vis(e) && c.thinkingTerms.some((k) => ((e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || '') + ' ' + (e.textContent || '')).toLowerCase().includes(k))); if (n) { const v = chk(n); th = { found: true, checked: v, selector: 'semantic:showThinking', fallbackToNative: v === null }; } } let st = { found: false, method: '', selector: '' }; for (const s of c.settingsSelectors) { if (qsa(s).find((n) => !ign(n) && vis(n) && !n.disabled && n.getAttribute('aria-disabled') !== 'true')) { st = { found: true, method: 'selector', selector: s }; break; } } if (!st.found) { const ts = new Set(c.settingsTerms); for (const e of qsa(c.triggerSelector)) { if (ign(e) || !vis(e) || e.disabled) continue; const ic = c.iconSelectors.find((s) => { try { return Boolean(e.querySelector(s)); } catch { return false; } }); if (ic) { st = { found: true, method: 'icon', selector: ic }; break; } if ([e.getAttribute('aria-label'), e.getAttribute('title'), e.getAttribute('data-tooltip-id'), e.textContent].some((x) => { const t = String(x || '').replace(/\\s+/g, ' ').trim().toLowerCase(); return t && t.length <= 40 && ts.has(t); })) { st = { found: true, method: 'semantic-label', selector: 'semantic:openNativeSettings' }; break; } } } return { advisory: true, nonGating: true, status: th.found && st.found ? 'OK' : (th.found || st.found ? 'PARTIAL' : 'UNAVAILABLE'), entries: [{ id: 'showThinking', tier: 'advisory', scope: 'settings-bridge', ...th, status: th.found ? (th.checked === null ? 'UNREADABLE' : 'READY') : 'FALLBACK_NATIVE' }, { id: 'openNativeSettings', tier: 'advisory', scope: 'shell', found: st.found, method: st.method, selector: st.selector, fallbackToNative: !st.found, status: st.found ? 'READY' : 'ABSENT' }] }; })()`;
  }

  function buildOpenAppearanceSettingsExpression() {
    const specJson = serializeJsonForEval({
      ignored: IGNORED_ANCESTOR_SELECTORS,
      settingsSelectors: HOST_SETTINGS_BRIDGE_SPEC.openNativeSettings.selectors,
      iconSelectors: HOST_SETTINGS_BRIDGE_SPEC.openNativeSettings.iconSelectors,
      triggerSelector: HOST_SETTINGS_BRIDGE_SPEC.openNativeSettings.triggerSelector,
      settingsTerms: [...ALL_SETTINGS_TERMS],
      dialogSelector: HOST_SETTINGS_BRIDGE_SPEC.appearanceNav.dialogSelector,
      appearanceSelectors: HOST_SETTINGS_BRIDGE_SPEC.appearanceNav.selectors,
    });
    return `(async () => { const c = ${specJson}, qsa = (s, r = document) => { try { return Array.from(r.querySelectorAll(s)); } catch { return []; } }, ign = (e) => c.ignored.some((s) => { try { return Boolean(e.closest?.(s)); } catch { return false; } }), vis = (e) => !(!e || e.hidden || e.disabled || e.getAttribute?.('aria-hidden') === 'true' || e.getAttribute?.('aria-disabled') === 'true'); const findApp = () => { if (!qsa(c.dialogSelector).some((d) => !ign(d) && vis(d))) return null; for (const s of c.appearanceSelectors) { const h = qsa(s).find((n) => !ign(n) && vis(n) && typeof n.click === 'function'); if (h) return { el: h, selector: s }; } return null; }; const openNative = () => { const b = window.__agPrismHostSettingsBridge || globalThis.__agPrismHostSettingsBridge; if (b && typeof b.openNativeSettings === 'function') return b.openNativeSettings(document); for (const s of c.settingsSelectors) { const h = qsa(s).find((n) => !ign(n) && vis(n) && typeof n.click === 'function'); if (h) { h.click(); return { ok: true, method: 'selector', selector: s }; } } const ts = new Set(c.settingsTerms); for (const e of qsa(c.triggerSelector)) { if (ign(e) || !vis(e) || typeof e.click !== 'function') continue; const ic = c.iconSelectors.find((s) => { try { return Boolean(e.querySelector?.(s)); } catch { return false; } }); if (ic) { e.click(); return { ok: true, method: 'icon', selector: ic }; } if ([e.getAttribute?.('aria-label'), e.getAttribute?.('title'), e.textContent].some((x) => ts.has(String(x || '').replace(/\\s+/g, ' ').trim().toLowerCase()))) { e.click(); return { ok: true, method: 'semantic-label', selector: 'semantic:openNativeSettings' }; } } return { ok: false, reason: 'trigger_missing' }; }; const existing = findApp(); if (existing) { existing.el.click(); return { ok: true, navigated: true, tab: 'Appearance', selector: existing.selector }; } const opened = openNative(); if (!opened || !opened.ok) { const r = opened?.reason || 'trigger_missing'; return { ok: false, navigated: false, openedSettings: false, status: r, reason: r, fallbackToNative: true }; } const deadline = Date.now() + 1200; while (Date.now() <= deadline) { const hit = findApp(); if (hit) { hit.el.click(); return { ok: true, navigated: true, tab: 'Appearance', selector: hit.selector }; } await new Promise((r) => setTimeout(r, 40)); } return { ok: false, navigated: false, openedSettings: true, status: 'appearance_nav_missing', reason: 'appearance_nav_missing', fallbackToNative: true }; })()`;
  }

  return Object.freeze({ HOST_SETTINGS_BRIDGE_SPEC, detectShowThinking, toggleShowThinking, openNativeSettings, evaluateSettingsBridgeInDoc, buildLiveBridgeProbeExpression, buildOpenAppearanceSettingsExpression });
});
