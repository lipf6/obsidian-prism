// Mascot Bond & Interaction Codex UI (reusable panel, modal shell & Casting Stage compat; 0 innerHTML, 0 idle rAF)
(function (root, factory) {
  const api = factory(root);
  if (root && typeof root === 'object') root.__agPrismMascotCodexUi = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__agPrismMascotCodexUi = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const STYLE_ID = 'ag-prism-mascot-codex-css';
  const STORAGE_KEY = 'ag-prism:mascot-bond-v1';
  const EVENT_NAME = 'ag-prism:mascot-bond-updated';

  const PET_META = Object.freeze([
    { kind: 'clawd', slot: 'c', hex: '#d97757', nameKey: 'mascotSpeciesCrab', fb: 'Claude Crab' },
    { kind: 'cat', slot: 'k', hex: '#947fd6', nameKey: 'mascotSpeciesCat', fb: 'Gemini Cat' },
    { kind: 'dragon', slot: 'd', hex: '#d7dfef', nameKey: 'mascotSpeciesDragon', fb: 'GPT Dragon' },
    { kind: 'whale', slot: 'w', hex: '#4e6fff', nameKey: 'mascotSpeciesWhale', fb: 'DeepSeek Whale' },
  ]);

  const FB_LEVELS = Object.freeze([
    { lv: 1, minXp: 0, titleKey: 'mascotBondLv1' },
    { lv: 2, minXp: 30, titleKey: 'mascotBondLv2' },
    { lv: 3, minXp: 90, titleKey: 'mascotBondLv3' },
    { lv: 4, minXp: 200, titleKey: 'mascotBondLv4' },
    { lv: 5, minXp: 360, titleKey: 'mascotBondLv5' },
  ]);

  const FB_CATALOG = Object.freeze([
    { id: 'poke', cat: 'direct', xp: 4 }, { id: 'pet', cat: 'direct', xp: 6 },
    { id: 'feed_donut', cat: 'direct', xp: 12 }, { id: 'feed_coffee', cat: 'direct', xp: 12 },
    { id: 'sleep_wake', cat: 'direct', xp: 5 }, { id: 'tower_stack', cat: 'direct', xp: 10 },
    { id: 'toss_angry', cat: 'direct', xp: 3 }, { id: 'chroma_cat', cat: 'direct', xp: 15, secret: true, species: ['cat'] },
    { id: 'typing_punct', cat: 'workflow', xp: 3 }, { id: 'send_salute', cat: 'workflow', xp: 4 },
    { id: 'slash_theater', cat: 'workflow', xp: 8 }, { id: 'camp_handoff', cat: 'workflow', xp: 4 },
    { id: 'code_copied', cat: 'workflow', xp: 5 }, { id: 'ripple_gaze', cat: 'workflow', xp: 3 },
    { id: 'task_complete', cat: 'ecosystem', xp: 8 }, { id: 'files_changed', cat: 'ecosystem', xp: 5 },
    { id: 'drag_social', cat: 'ecosystem', xp: 6 }, { id: 'mini_crabs', cat: 'ecosystem', xp: 10 },
  ]);

  const CAT_DEFS = Object.freeze([
    { cat: 'direct', titleKey: 'mascotCodexCatDirect', fb: 'Direct Touch' },
    { cat: 'workflow', titleKey: 'mascotCodexCatWorkflow', fb: 'Typing & Commands' },
    { cat: 'ecosystem', titleKey: 'mascotCodexCatEcosystem', fb: 'Tasks & Collabs' },
  ]);

  const CODEX_CSS = [
    '.ag-cs-codex-toggle{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid var(--ag-cs-border,rgba(148,163,184,.28));background:var(--ag-cs-surface-2,rgba(148,163,184,.1));color:inherit;cursor:pointer;font-variant-numeric:tabular-nums;transition:border-color 140ms ease,background 140ms ease;}',
    '.ag-cs-codex-toggle[data-active="1"]{border-color:rgba(148,127,214,.65);background:rgba(148,127,214,.18);}',
    '.ag-cs-bond-lv-pill{padding:0 6px;border-radius:999px;font-size:9.5px;font-weight:700;line-height:1.45;border:1px solid var(--ag-cs-border,rgba(148,163,184,.24));background:rgba(148,163,184,.08);font-variant-numeric:tabular-nums;opacity:.9;}',
    '.ag-cs-codex-view{display:none;flex-direction:column;gap:10px;}.ag-cs-codex-panel{display:flex;flex-direction:column;gap:10px;min-width:0;}',
    '.ag-cs-codex-hint{font-size:11px;line-height:1.4;opacity:.78;margin:0;}.ag-cs-codex-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}.ag-cs-codex-toolbar-right{display:inline-flex;align-items:center;gap:6px;}',
    '.ag-cs-codex-filter-btn{padding:2px 9px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid var(--ag-cs-border,rgba(148,163,184,.24));background:transparent;color:inherit;cursor:pointer;}',
    '.ag-cs-codex-filter-btn[aria-pressed="true"]{border-color:var(--ag-cs-accent,#60a5fa);background:rgba(96,165,250,.16);}',
    '.ag-cs-codex-pets{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;}@media (max-width:600px){.ag-cs-codex-pets{grid-template-columns:repeat(2,minmax(0,1fr));}}',
    '.ag-cs-codex-pet{display:flex;flex-direction:column;gap:4px;padding:7px 8px;border-radius:9px;border:1px solid var(--ag-cs-border,rgba(148,163,184,.24));background:var(--ag-cs-surface-2,rgba(148,163,184,.06));color:inherit;cursor:pointer;text-align:left;min-width:0;}',
    '.ag-cs-codex-pet[data-selected="1"]{border-color:var(--ag-cs-accent,#60a5fa);background:rgba(96,165,250,.14);}',
    '.ag-cs-codex-pet-top{display:flex;align-items:center;justify-content:space-between;gap:4px;width:100%;}.ag-cs-codex-pet-left{display:flex;align-items:center;gap:5px;min-width:0;}',
    '.ag-cs-codex-pet-dot{width:7px;height:7px;border-radius:2px;flex-shrink:0;}.ag-cs-codex-pet-name{font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.ag-cs-codex-pet-lv{font-size:10px;font-weight:700;white-space:nowrap;opacity:.9;}',
    '.ag-cs-codex-pet-tier{display:flex;align-items:center;justify-content:space-between;font-size:10px;opacity:.78;font-variant-numeric:tabular-nums;}',
    '.ag-cs-codex-bar{height:4px;width:100%;border-radius:999px;background:rgba(148,163,184,.2);overflow:hidden;}.ag-cs-codex-bar-fill{height:100%;border-radius:999px;transition:width 180ms ease;}',
    '.ag-cs-codex-cats{display:flex;flex-direction:column;gap:8px;}.ag-cs-codex-cat{display:flex;flex-direction:column;gap:6px;}.ag-cs-codex-cat-hdr{display:flex;align-items:center;justify-content:space-between;font-size:11.5px;font-weight:700;opacity:.88;font-variant-numeric:tabular-nums;}',
    '.ag-cs-codex-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;}@media (max-width:560px){.ag-cs-codex-grid{grid-template-columns:1fr;}}',
    '.ag-cs-codex-entry{display:flex;flex-direction:column;gap:4px;padding:7px 9px;border-radius:9px;border:1px solid var(--ag-cs-border,rgba(148,163,184,.2));background:var(--ag-cs-surface-2,rgba(148,163,184,.05));min-width:0;}',
    '.ag-cs-codex-entry[data-discovered="0"]{opacity:.7;}.ag-cs-codex-entry[data-discovered="1"]{border-color:rgba(16,185,129,.42);}',
    '.ag-cs-codex-entry-top{display:flex;align-items:center;justify-content:space-between;gap:6px;}.ag-cs-codex-entry-left{display:flex;align-items:center;gap:5px;min-width:0;}.ag-cs-codex-entry-mark{font-size:11px;font-weight:700;}',
    '.ag-cs-codex-entry-title{font-size:11.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.ag-cs-codex-entry-pill{font-size:10px;font-weight:600;padding:1px 6px;border-radius:999px;border:1px solid var(--ag-cs-border,rgba(148,163,184,.24));font-variant-numeric:tabular-nums;flex-shrink:0;}',
    '.ag-cs-codex-entry-desc{font-size:10.5px;line-height:1.35;opacity:.78;}.ag-cs-codex-entry-sps{display:flex;align-items:center;gap:4px;margin-top:1px;}.ag-cs-codex-sp-dot{width:6px;height:6px;border-radius:2px;}',
    '.ag-cs-codex-backdrop{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(9,11,18,.62);}',
    '.ag-cs-codex-dialog{width:min(680px,100%);max-height:min(82vh,740px);display:flex;flex-direction:column;border-radius:14px;border:1px solid var(--ag-prism-codex-border,rgba(148,163,184,.28));background:var(--ag-prism-codex-bg,#12151f);color:var(--ag-prism-codex-fg,#e5e7eb);box-shadow:0 20px 48px rgba(0,0,0,.45);overflow:hidden;}',
    '.ag-cs-codex-dialog-hdr{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;border-bottom:1px solid var(--ag-prism-codex-border,rgba(148,163,184,.2));}.ag-cs-codex-dialog-title{font-size:13.5px;font-weight:700;margin:0;}',
    '.ag-cs-codex-close-btn{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;padding:0 8px;border-radius:999px;border:1px solid var(--ag-cs-border,rgba(148,163,184,.26));background:transparent;color:inherit;font-size:12px;font-weight:600;cursor:pointer;}',
    '.ag-cs-codex-dialog-body{padding:14px 16px;overflow-y:auto;}.ag-cs-codex-modal-body{min-width:0;}',
  ].join('\n');

  const styleRefCounts = new WeakMap();
  const activeInstances = new Set();
  const sa = (el, k, v = '') => el?.setAttribute?.(k, String(v));
  const ra = (el, k) => el?.removeAttribute?.(k);

  const resolveBondMod = (win) =>
    G.__agPrismMascotBond || win?.__agPrismMascotBond || G.__agDualMascotRig?.bond || win?.__agDualMascotRig?.bond || null;
  const resolveI18nMod = (win) => G.__agPrismMascotBondI18n || win?.__agPrismMascotBondI18n || null;

  const normalizePetFilter = (pet) => {
    if (!pet || pet === 'all') return null;
    if (pet === 'crab') return 'clawd';
    return PET_META.some((m) => m.kind === pet) ? pet : null;
  };

  const fbResolveLevel = (xpRaw) => {
    const xp = Math.max(0, Math.floor(Number(xpRaw) || 0));
    let cur = FB_LEVELS[0], next = FB_LEVELS[1] || null;
    for (let i = 0; i < FB_LEVELS.length; i++) {
      if (xp >= FB_LEVELS[i].minXp) { cur = FB_LEVELS[i]; next = FB_LEVELS[i + 1] || null; }
    }
    const nextMinXp = next ? next.minXp : null;
    const progress = nextMinXp ? Math.max(0, Math.min(1, (xp - cur.minXp) / (nextMinXp - cur.minXp))) : 1;
    return { lv: cur.lv, titleKey: cur.titleKey, minXp: cur.minXp, nextMinXp, xp, progress };
  };

  const fbReadSnapshot = (win) => {
    const pets = { clawd: { xp: 0 }, cat: { xp: 0 }, dragon: { xp: 0 }, whale: { xp: 0 } };
    const codex = {};
    try {
      const ls = win?.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
      const raw = ls?.getItem?.(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        if (parsed.pets && typeof parsed.pets === 'object') {
          for (const m of PET_META) {
            const v = Number(parsed.pets[m.kind]?.xp);
            if (Number.isFinite(v) && v > 0) pets[m.kind].xp = Math.floor(v);
          }
        }
        if (parsed.codex && typeof parsed.codex === 'object') {
          for (const e of FB_CATALOG) {
            const rec = parsed.codex[e.id];
            if (rec && typeof rec === 'object') {
              const n = Number(rec.n);
              const p = Array.isArray(rec.p) ? rec.p.filter((x) => PET_META.some((m) => m.kind === x)) : [];
              codex[e.id] = { n: Number.isFinite(n) && n > 0 ? Math.floor(n) : 0, p };
            }
          }
        }
      }
    } catch {}
    return { v: 1, pets, codex };
  };

  const getCatalogAndData = (win, snapOverride) => {
    const bondMod = resolveBondMod(win);
    const catalog = Array.isArray(bondMod?.CODEX_CATALOG) && bondMod.CODEX_CATALOG.length ? bondMod.CODEX_CATALOG : FB_CATALOG;
    const rawSnap = (snapOverride && snapOverride.pets && snapOverride.codex)
      ? snapOverride
      : (typeof bondMod?.readSnapshot === 'function' ? bondMod.readSnapshot(win) : fbReadSnapshot(win));
    const resolveLv = typeof bondMod?.resolveBondLevel === 'function' ? bondMod.resolveBondLevel : fbResolveLevel;
    return { catalog, resolveLv, pets: rawSnap?.pets || {}, codex: rawSnap?.codex || {} };
  };

  const makeTranslator = (win, getLang, uiText) => (key, fb) => {
    const l = typeof getLang === 'function' ? getLang() : 'en';
    const mod = resolveI18nMod(win);
    if (mod && typeof mod.t === 'function') { const v = mod.t(l, key); if (v && v !== key) return v; }
    if (typeof uiText === 'function') { const u = uiText(l); if (u && typeof u[key] === 'string' && u[key]) return u[key]; }
    return fb || String(key);
  };

  const CODEX_BOREALIS_SHADOW_CSS = ':host-context(html[data-ag-theme-id="borealis"]) :is(.ag-cs-codex-dialog,.ag-cs-codex-panel){background:var(--ag-borealis-canvas,#1a1a1d)!important;background-image:none!important;border:0!important;border-radius:20px!important;color:var(--ag-borealis-ink-1,#eef0f4)!important}:host-context(html[data-ag-theme-id="borealis"]) :is(.ag-cs-codex-pet,.ag-cs-codex-entry){background:var(--ag-borealis-surface,#222328)!important;border:0!important;border-radius:14px!important;box-shadow:var(--ag-borealis-island-shadow,none)!important}:host-context(html[data-ag-theme-id="borealis"]) .ag-cs-codex-pet[data-selected="1"]{box-shadow:inset 0 0 0 1.5px var(--ag-borealis-ink-1,#eef0f4)!important;background:var(--ag-borealis-surface-high,#2c2e36)!important}:host-context(html[data-ag-theme-id="borealis"]) :is(.ag-cs-codex-filter-btn,.ag-cs-codex-close-btn,.ag-cs-bond-lv-pill,.ag-cs-codex-bar,.ag-cs-codex-toggle){background:var(--ag-borealis-well,#17181c)!important;border:0!important;border-radius:999px!important;color:var(--ag-borealis-ink-2,#a9b0bc)!important}:host-context(html[data-ag-theme-id="borealis"]) .ag-cs-codex-filter-btn[aria-pressed="true"]{background:var(--ag-borealis-surface-high,#2c2e36)!important;color:var(--ag-borealis-ink-1,#eef0f4)!important}:host-context(html[data-ag-theme-id="borealis"]) .ag-cs-codex-bar-fill{background:var(--ag-borealis-ink-1,#eef0f4)!important}';

  const ensureStyleInRoot = (doc, rootTarget) => {
    if (!doc || !rootTarget) return;
    const isShadow = rootTarget !== doc, host = isShadow ? rootTarget : doc.head;
    if (!host || typeof host.appendChild !== 'function') return;
    styleRefCounts.set(rootTarget, (styleRefCounts.get(rootTarget) || 0) + 1);
    const existing = isShadow
      ? (typeof rootTarget.querySelector === 'function' ? rootTarget.querySelector(`#${STYLE_ID}`) : null)
      : (typeof doc.getElementById === 'function' ? doc.getElementById(STYLE_ID) : null);
    const cssText = isShadow ? `${CODEX_CSS}\n${CODEX_BOREALIS_SHADOW_CSS}` : CODEX_CSS;
    if (existing) { if (existing.textContent !== cssText) existing.textContent = cssText; return; }
    const st = doc.createElement('style'); st.id = STYLE_ID; st.textContent = cssText; host.appendChild(st);
  };

  const releaseStyleInRoot = (doc, rootTarget, force = false) => {
    if (!rootTarget) return;
    const next = force ? 0 : Math.max(0, (styleRefCounts.get(rootTarget) || 0) - 1);
    if (next > 0) { styleRefCounts.set(rootTarget, next); return; }
    styleRefCounts.delete(rootTarget);
    try {
      const st = rootTarget !== doc
        ? (typeof rootTarget.querySelector === 'function' ? rootTarget.querySelector(`#${STYLE_ID}`) : null)
        : (doc && typeof doc.getElementById === 'function' ? doc.getElementById(STYLE_ID) : null);
      st?.remove?.();
    } catch {}
  };

  const resolveShadowRoot = (doc, node) => {
    try {
      const rn = typeof node?.getRootNode === 'function' ? node.getRootNode() : null;
      return rn && rn !== doc && rn.host && typeof rn.appendChild === 'function' ? rn : null;
    } catch { return null; }
  };

  const makeDomHelpers = (doc) => ({
    mk: (tag, cls, txt) => {
      const el = doc.createElement(tag);
      if (cls) el.className = cls;
      if (txt !== undefined) el.textContent = String(txt);
      return el;
    },
    ap: (p, ...cs) => { for (const c of cs) if (c) p.appendChild(c); return p; },
  });

  const bindFilterClicks = (ui, onAll, onPet) => {
    const fns = new Map();
    for (const meta of PET_META) {
      const card = ui.petCardRefs[meta.kind]?.card;
      if (!card) continue;
      const fn = (ev) => { ev?.stopPropagation?.(); onPet(meta.kind); };
      fns.set(card, fn);
      card.addEventListener('click', fn);
    }
    const allFn = (ev) => { ev?.stopPropagation?.(); onAll(); };
    ui.allFilterBtn.addEventListener('click', allFn);
    return () => {
      ui.allFilterBtn.removeEventListener?.('click', allFn);
      for (const [card, fn] of fns) card.removeEventListener?.('click', fn);
    };
  };

  const buildCodexContent = ({ doc, win, tr, showHint, showClose, onClose }) => {
    const { mk, ap } = makeDomHelpers(doc);
    const rootEl = mk('div', 'ag-cs-codex-panel');
    sa(rootEl, 'data-ag-mascot-codex-panel', '1');
    sa(rootEl, 'data-ag-mascot-codex-view', '1');

    const hintEl = showHint ? mk('p', 'ag-cs-codex-hint') : null;
    if (hintEl) sa(hintEl, 'data-ag-codex-hint', '1');

    const toolbar = mk('div', 'ag-cs-codex-toolbar');
    const allFilterBtn = mk('button', 'ag-cs-codex-filter-btn');
    allFilterBtn.type = 'button';
    sa(allFilterBtn, 'data-ag-codex-filter', 'all');

    const toolbarRight = mk('div', 'ag-cs-codex-toolbar-right');
    const sumCountPill = mk('span', 'ag-cs-codex-toggle');
    sa(sumCountPill, 'data-ag-codex-summary-count', '1');
    ap(toolbarRight, sumCountPill);

    let closeBtn = null;
    if (showClose && typeof onClose === 'function') {
      closeBtn = mk('button', 'ag-cs-codex-close-btn');
      closeBtn.type = 'button';
      sa(closeBtn, 'data-ag-codex-close', '1');
      ap(toolbarRight, closeBtn);
    }
    ap(toolbar, allFilterBtn, toolbarRight);

    const petsRow = mk('div', 'ag-cs-codex-pets');
    const petCardRefs = {};
    for (const meta of PET_META) {
      const card = mk('button', 'ag-cs-codex-pet');
      card.type = 'button';
      sa(card, 'data-ag-codex-pet', meta.kind);
      sa(card, 'aria-pressed', 'false');
      sa(card, 'data-selected', '0');

      const dot = mk('span', 'ag-cs-codex-pet-dot');
      sa(dot, 'aria-hidden', 'true');
      if (dot.style) dot.style.background = meta.hex;
      const nm = mk('span', 'ag-cs-codex-pet-name');
      const lvEl = mk('span', 'ag-cs-codex-pet-lv');
      sa(lvEl, 'data-ag-codex-pet-lv', meta.kind);
      const top = ap(mk('div', 'ag-cs-codex-pet-top'), ap(mk('div', 'ag-cs-codex-pet-left'), dot, nm), lvEl);

      const tierName = mk('span'), xpText = mk('span');
      const tierEl = ap(mk('div', 'ag-cs-codex-pet-tier'), tierName, xpText);
      const barFill = mk('div', 'ag-cs-codex-bar-fill');
      if (barFill.style) { barFill.style.background = meta.hex; barFill.style.width = '0%'; }
      ap(card, top, tierEl, ap(mk('div', 'ag-cs-codex-bar'), barFill));
      ap(petsRow, card);
      petCardRefs[meta.kind] = { card, nm, lvEl, tierName, xpText, barFill };
    }

    const catsWrap = mk('div', 'ag-cs-codex-cats');
    const catRefs = {};
    for (const cd of CAT_DEFS) {
      const secEl = mk('div', 'ag-cs-codex-cat');
      sa(secEl, 'data-ag-codex-cat', cd.cat);
      const secTitle = mk('span'), secProg = mk('span');
      const grid = mk('div', 'ag-cs-codex-grid');
      ap(secEl, ap(mk('div', 'ag-cs-codex-cat-hdr'), secTitle, secProg), grid);
      ap(catsWrap, secEl);
      catRefs[cd.cat] = { secEl, secTitle, secProg, grid };
    }

    if (hintEl) ap(rootEl, hintEl);
    ap(rootEl, toolbar, petsRow, catsWrap);

    const renderBody = (selectedPet, data) => {
      const { catalog, resolveLv, pets, codex } = data || getCatalogAndData(win);
      if (hintEl) hintEl.textContent = tr('mascotCodexHint', 'Interact with mascots on the composer to earn bond XP.');
      if (closeBtn) { closeBtn.textContent = tr('mascotCodexClose', 'Close'); sa(closeBtn, 'aria-label', closeBtn.textContent); }
      sa(rootEl, 'data-ag-codex-filter-pet', selectedPet || 'all');
      allFilterBtn.textContent = tr('mascotCodexAllPets', 'All Pets');
      sa(allFilterBtn, 'aria-pressed', selectedPet === null ? 'true' : 'false');

      for (const meta of PET_META) {
        const ref = petCardRefs[meta.kind];
        if (!ref) continue;
        const info = resolveLv(pets[meta.kind]?.xp || 0);
        const lv = info.lv ?? info.level ?? 1;
        const nextMin = info.nextMinXp ?? info.nextXp ?? null;
        const xp = info.xp ?? Number(pets[meta.kind]?.xp || 0);
        const sel = selectedPet === meta.kind;
        sa(ref.card, 'aria-pressed', sel ? 'true' : 'false');
        sa(ref.card, 'data-selected', sel ? '1' : '0');
        ref.nm.textContent = tr(meta.nameKey, meta.fb);
        ref.lvEl.textContent = `Lv.${lv}`;
        ref.tierName.textContent = tr(info.titleKey || info.key || `mascotBondLv${lv}`, `Lv.${lv}`);
        ref.xpText.textContent = nextMin ? `${xp}/${nextMin}` : `${xp} · ${tr('mascotCodexMax', 'MAX')}`;
        if (ref.barFill.style) ref.barFill.style.width = `${Math.round((info.progress || 0) * 100)}%`;
      }

      let visibleTotal = 0, visibleDiscovered = 0;
      for (const cd of CAT_DEFS) {
        const cRef = catRefs[cd.cat];
        if (!cRef) continue;
        cRef.secTitle.textContent = tr(cd.titleKey, cd.fb);
        while (cRef.grid.firstChild) cRef.grid.removeChild(cRef.grid.firstChild);

        const items = catalog.filter(
          (e) => e.cat === cd.cat && (!selectedPet || !Array.isArray(e.species) || e.species.includes(selectedPet))
        );
        let catDone = 0;
        for (const e of items) {
          const rec = codex[e.id] || { n: 0, p: [] };
          const pList = Array.isArray(rec.p) ? rec.p : [];
          const nCount = Number(rec.n) || 0;
          const discovered = selectedPet ? pList.includes(selectedPet) : pList.length > 0 || nCount > 0;
          if (discovered) { catDone += 1; visibleDiscovered += 1; }
          visibleTotal += 1;

          const card = mk('div', 'ag-cs-codex-entry');
          sa(card, 'data-ag-codex-entry', e.id);
          sa(card, 'data-discovered', discovered ? '1' : '0');
          if (e.secret) sa(card, 'data-secret', '1');

          const mark = mk('span', 'ag-cs-codex-entry-mark', discovered ? '✓' : e.secret ? '?' : '•');
          if (mark.style) { mark.style.color = discovered ? '#10b981' : 'inherit'; mark.style.opacity = discovered ? '1' : '.55'; }
          const isMaskedSecret = Boolean(e.secret && !discovered);
          const titleTxt = isMaskedSecret ? `??? · ${tr('mascotCodexSecret', 'Secret')}` : tr(e.titleKey || `mc_${e.id}_t`, e.id);
          const pillTxt = discovered ? (nCount > 0 ? `×${nCount}` : '✓') : `+${e.xp ?? e.firstXp ?? 0} XP`;
          const top = ap(
            mk('div', 'ag-cs-codex-entry-top'),
            ap(mk('div', 'ag-cs-codex-entry-left'), mark, mk('span', 'ag-cs-codex-entry-title', titleTxt)),
            mk('span', 'ag-cs-codex-entry-pill', pillTxt)
          );

          const descTxt = isMaskedSecret ? tr('mc_chroma_cat_clue', 'A certain purple cat hides a secret…') : tr(e.hintKey || `mc_${e.id}_h`, '');
          const spRow = mk('div', 'ag-cs-codex-entry-sps');
          const allowed = Array.isArray(e.species) && e.species.length ? e.species : PET_META.map((m) => m.kind);
          for (const sp of allowed) {
            const meta = PET_META.find((m) => m.kind === sp);
            if (!meta) continue;
            const hasSp = pList.includes(sp);
            const spDot = mk('span', 'ag-cs-codex-sp-dot');
            sa(spDot, 'data-ag-codex-entry-sp', sp);
            sa(spDot, 'data-unlocked', hasSp ? '1' : '0');
            if (spDot.style) { spDot.style.background = meta.hex; spDot.style.opacity = hasSp ? '1' : '0.22'; }
            ap(spRow, spDot);
          }

          ap(card, top, mk('div', 'ag-cs-codex-entry-desc', descTxt), spRow);
          ap(cRef.grid, card);
        }

        cRef.secEl.hidden = items.length === 0;
        if (cRef.secEl.style) cRef.secEl.style.display = items.length ? 'flex' : 'none';
        cRef.secProg.textContent = `${catDone}/${items.length}`;
      }
      sumCountPill.textContent = `${visibleDiscovered}/${visibleTotal}`;
      return { visibleDiscovered, visibleTotal };
    };

    return { rootEl, allFilterBtn, closeBtn, petCardRefs, renderBody };
  };

  function mountCodexPanel(opts = {}) {
    const container = opts.container || opts.inlineHost || null;
    const doc = opts.doc || container?.ownerDocument || opts.win?.document || (typeof document !== 'undefined' ? document : null);
    const win = opts.win || doc?.defaultView || (typeof window !== 'undefined' ? window : G);
    if (!doc || !container) return null;

    let mountedShadowRoot = resolveShadowRoot(doc, container);
    ensureStyleInRoot(doc, doc);
    if (mountedShadowRoot) ensureStyleInRoot(doc, mountedShadowRoot);

    const tr = makeTranslator(win, opts.getLang, opts.uiText);
    const showClose = opts.showClose !== false && typeof opts.onClose === 'function';
    const ui = buildCodexContent({ doc, win, tr, showHint: opts.showHint !== false, showClose, onClose: opts.onClose });
    container.appendChild(ui.rootEl);

    const syncShadowStyle = () => {
      if (disposed) return;
      const curShadow = resolveShadowRoot(doc, ui.rootEl) || resolveShadowRoot(doc, container);
      if (curShadow && curShadow !== mountedShadowRoot) { if (mountedShadowRoot) releaseStyleInRoot(doc, mountedShadowRoot); ensureStyleInRoot(doc, mountedShadowRoot = curShadow); }
    };

    let selectedPet = normalizePetFilter(opts.selectedPet), disposed = false;
    const sync = (snap) => { if (!disposed) { syncShadowStyle(); ui.renderBody(selectedPet, snap ? getCatalogAndData(win, snap) : undefined); } };
    const setSelectedPet = (pet) => { if (!disposed) { selectedPet = normalizePetFilter(pet); sync(); } return selectedPet; };
    const onBondUpdated = (ev) => sync(ev?.detail?.snapshot);
    const onCloseClick = (ev) => { ev?.stopPropagation?.(); try { opts.onClose?.(); } catch {} };
    const unbindFilters = bindFilterClicks(ui, () => { selectedPet = null; sync(); }, (k) => { selectedPet = selectedPet === k ? null : k; sync(); });

    if (ui.closeBtn) ui.closeBtn.addEventListener('click', onCloseClick);
    if (win && typeof win.addEventListener === 'function') win.addEventListener(EVENT_NAME, onBondUpdated);

    const disposePanel = () => {
      if (disposed) return;
      disposed = true;
      activeInstances.delete(record);
      if (win && typeof win.removeEventListener === 'function') try { win.removeEventListener(EVENT_NAME, onBondUpdated); } catch {}
      unbindFilters();
      if (ui.closeBtn) ui.closeBtn.removeEventListener?.('click', onCloseClick);
      while (ui.rootEl.firstChild) ui.rootEl.removeChild(ui.rootEl.firstChild);
      ui.rootEl.remove?.();
      releaseStyleInRoot(doc, doc);
      if (mountedShadowRoot) { releaseStyleInRoot(doc, mountedShadowRoot); mountedShadowRoot = null; }
    };

    const record = { doc, dispose: disposePanel };
    activeInstances.add(record);
    sync();
    return { el: ui.rootEl, sync, syncShadowStyle, getSelectedPet: () => selectedPet, setSelectedPet, dispose: disposePanel };
  }

  function openCodex(opts = {}) {
    const inlineTarget = opts.container || opts.inlineHost || null;
    const doc = opts.doc || inlineTarget?.ownerDocument || opts.win?.document || (typeof document !== 'undefined' ? document : null);
    const win = opts.win || doc?.defaultView || (typeof window !== 'undefined' ? window : G);
    if (!doc) return { ok: false, close() {}, dispose() {}, panel: null };

    const tr = makeTranslator(win, opts.getLang, opts.uiText);
    const titleText = opts.title || tr('mascotCodexTitle', 'Mascot Bond & Codex');
    const closeText = tr('mascotCodexClose', 'Close');

    // Mode 1: Host-provided modal callback (e.g. Prism Dock ctx.openModal)
    if (typeof opts.openModal === 'function') {
      const contentEl = doc.createElement('div');
      contentEl.className = 'ag-cs-codex-modal-body';
      sa(contentEl, 'data-ag-mascot-codex-modal', '1');
      const panel = mountCodexPanel({
        doc, win, container: contentEl, getLang: opts.getLang, uiText: opts.uiText, selectedPet: opts.selectedPet, showClose: false,
      });
      let modalHandle = null, closed = false;
      const cleanup = (triggerModalClose) => {
        if (closed) return;
        closed = true;
        activeInstances.delete(record);
        if (triggerModalClose && typeof modalHandle?.close === 'function') { const mh = modalHandle; modalHandle = null; try { mh.close(); } catch {} }
        panel?.dispose?.();
        contentEl.remove?.();
        try { opts.onClose?.(); } catch {}
      };
      const record = { doc, dispose: () => cleanup(true) };
      activeInstances.add(record);
      modalHandle = opts.openModal({
        title: titleText,
        content: contentEl,
        actions: [{ label: closeText, variant: 'primary', onClick: (c) => (typeof c === 'function' ? c(true) : cleanup(true)) }],
        onClose: () => cleanup(false),
        onCancel: () => cleanup(false),
      });
      panel?.syncShadowStyle?.(); Promise.resolve().then(() => { if (!closed) panel?.syncShadowStyle?.(); });
      return { ok: true, mode: 'modal-callback', close: () => cleanup(true), dispose: () => cleanup(true), panel, modalHandle };
    }

    // Mode 2: Inline container mount
    if (inlineTarget) {
      if (inlineTarget.hidden) { inlineTarget.hidden = false; ra(inlineTarget, 'hidden'); }
      let closed = false, panel = null;
      const cleanup = () => {
        if (closed) return;
        closed = true;
        activeInstances.delete(record);
        panel?.dispose?.();
        try { opts.onClose?.(); } catch {}
      };
      panel = mountCodexPanel({
        doc, win, container: inlineTarget, getLang: opts.getLang, uiText: opts.uiText, selectedPet: opts.selectedPet, onClose: cleanup, showClose: opts.showClose,
      });
      const record = { doc, dispose: cleanup };
      activeInstances.add(record);
      return { ok: true, mode: 'inline', close: cleanup, dispose: cleanup, panel };
    }

    // Mode 3: Standalone accessible dialog shell on doc.body
    const hostParent = doc.body || doc.documentElement;
    if (!hostParent) return { ok: false, close() {}, dispose() {}, panel: null };

    ensureStyleInRoot(doc, doc);
    const { mk, ap } = makeDomHelpers(doc);
    const overlay = mk('div', 'ag-cs-codex-backdrop');
    sa(overlay, 'data-ag-mascot-codex-modal', '1');
    const dialog = mk('div', 'ag-cs-codex-dialog');
    sa(dialog, 'role', 'dialog');
    sa(dialog, 'aria-modal', 'true');
    sa(dialog, 'aria-label', titleText);

    const closeBtn = mk('button', 'ag-cs-codex-close-btn', '×');
    closeBtn.type = 'button';
    sa(closeBtn, 'data-ag-codex-modal-close', '1');
    sa(closeBtn, 'aria-label', closeText);
    const bodyEl = mk('div', 'ag-cs-codex-dialog-body');
    ap(dialog, ap(mk('div', 'ag-cs-codex-dialog-hdr'), mk('h3', 'ag-cs-codex-dialog-title', titleText), closeBtn), bodyEl);
    ap(overlay, dialog);
    hostParent.appendChild(overlay);

    const panel = mountCodexPanel({
      doc, win, container: bodyEl, getLang: opts.getLang, uiText: opts.uiText, selectedPet: opts.selectedPet, showClose: false,
    });

    let closed = false;
    const onBackdropClick = (ev) => { if (!ev || ev.target === overlay) closeDialog(); };
    const onCloseBtnClick = (ev) => { ev?.stopPropagation?.(); closeDialog(); };
    const onKeyDown = (ev) => { if (ev && (ev.key === 'Escape' || ev.code === 'Escape')) { ev.preventDefault?.(); closeDialog(); } };

    overlay.addEventListener?.('click', onBackdropClick);
    closeBtn.addEventListener?.('click', onCloseBtnClick);
    const keyTarget = typeof doc.addEventListener === 'function' ? doc : win;
    keyTarget?.addEventListener?.('keydown', onKeyDown);

    function closeDialog() {
      if (closed) return;
      closed = true;
      activeInstances.delete(record);
      overlay.removeEventListener?.('click', onBackdropClick);
      closeBtn.removeEventListener?.('click', onCloseBtnClick);
      keyTarget?.removeEventListener?.('keydown', onKeyDown);
      panel?.dispose?.();
      overlay.remove?.();
      releaseStyleInRoot(doc, doc);
      try { opts.onClose?.(); } catch {}
    }

    const record = { doc, dispose: closeDialog };
    activeInstances.add(record);
    return { ok: true, mode: 'dialog', el: overlay, dialog, close: closeDialog, dispose: closeDialog, panel };
  }

  function attachToStage({ doc, win, view, hdrRight, api, getLang, uiText }) {
    if (!doc || !view || !hdrRight) return null;
    ensureStyleInRoot(doc, doc);

    const { mk, ap } = makeDomHelpers(doc);
    const q = (sel) => (typeof view.querySelector === 'function' ? view.querySelector(sel) : null);
    const qa = (sel) => (typeof view.querySelectorAll === 'function' ? view.querySelectorAll(sel) : []);

    const stageFrame = q('[data-ag-stage-frame="1"]');
    const dockGrid = q('[data-ag-stage-dock="1"]');
    const presetRow = q('[data-ag-stage-presets="1"]');
    const hintEl = q('[data-ag-stage-hint="1"]');
    const savedVis = new Map();
    for (const el of [stageFrame, dockGrid, presetRow]) {
      if (!el) continue;
      savedVis.set(el, {
        hidden: Boolean(el.hidden),
        hasHiddenAttr: Boolean(el.hasAttribute?.('hidden')),
        hiddenAttr: el.getAttribute?.('hidden') ?? '',
        displayVal: el.style?.getPropertyValue?.('display') || el.style?.display || '',
        displayPrio: el.style?.getPropertyPriority?.('display') || '',
      });
    }

    const tr = makeTranslator(win, getLang, uiText);
    const toggleBtn = mk('button', 'ag-cs-codex-toggle');
    toggleBtn.type = 'button';
    sa(toggleBtn, 'data-ag-stage-codex-toggle', '1');
    sa(toggleBtn, 'aria-pressed', 'false');
    sa(toggleBtn, 'data-active', '0');
    hdrRight.insertBefore ? hdrRight.insertBefore(toggleBtn, hdrRight.firstChild || null) : ap(hdrRight, toggleBtn);

    const lvBadges = {};
    for (const meta of PET_META) {
      const btn = q(`button[data-ag-stage-slot="${meta.slot}"]`) || [...qa('button[data-ag-stage-slot]')].find((b) => b.getAttribute?.('data-ag-stage-slot') === meta.slot);
      if (!btn) continue;
      const badge = mk('span', 'ag-cs-bond-lv-pill', 'Lv.1');
      sa(badge, 'data-ag-mascot-bond-lv', meta.kind);
      sa(badge, 'data-lv', '1');
      ap(btn, badge);
      lvBadges[meta.kind] = badge;
    }

    const ui = buildCodexContent({ doc, win, tr, showHint: false, showClose: false });
    const codexView = ui.rootEl;
    codexView.className = 'ag-cs-codex-view';
    sa(codexView, 'hidden', '');
    codexView.hidden = true;
    if (codexView.style) codexView.style.display = 'none';
    ap(view, codexView);

    let mode = 'stage', selectedPet = null, listening = false, pausedByCodex = false, disposed = false;

    const syncCodex = (snapOverride) => {
      if (disposed) return;
      const data = getCatalogAndData(win, snapOverride);
      const { catalog, resolveLv, pets, codex } = data;
      let globalDiscovered = 0;
      for (const e of catalog) {
        const rec = codex[e.id];
        if (rec && ((Array.isArray(rec.p) && rec.p.length > 0) || (Number(rec.n) || 0) > 0)) globalDiscovered += 1;
      }
      sa(toggleBtn, 'data-mode', mode);
      sa(toggleBtn, 'data-active', mode === 'codex' ? '1' : '0');
      sa(toggleBtn, 'aria-pressed', mode === 'codex' ? 'true' : 'false');
      toggleBtn.textContent = mode === 'codex'
        ? `← ${tr('mascotCodexBack', 'Back to Stage')}`
        : `${tr('mascotCodexBtn', 'Bond Codex')} ${globalDiscovered}/${catalog.length}`;

      for (const meta of PET_META) {
        const badge = lvBadges[meta.kind];
        if (!badge) continue;
        const lv = resolveLv(pets[meta.kind]?.xp || 0).lv ?? 1;
        badge.textContent = `Lv.${lv}`;
        sa(badge, 'data-lv', lv);
      }
      sa(view, 'data-ag-stage-mode', mode);
      if (mode !== 'codex') return;
      if (hintEl) hintEl.textContent = tr('mascotCodexHint', 'Interact with mascots on the composer to earn bond XP.');
      ui.renderBody(selectedPet, data);
    };

    const releasePause = () => {
      if (!pausedByCodex) return;
      pausedByCodex = false;
      api?.setPaused?.(false);
      api?.sync?.();
    };
    const applyStageVisibility = (isCodex) => {
      for (const el of [stageFrame, dockGrid, presetRow]) {
        if (!el) continue;
        const orig = savedVis.get(el);
        if (isCodex) {
          el.hidden = true; sa(el, 'hidden', '');
          if (el.style) el.style.display = 'none';
        } else if (orig) {
          el.hidden = orig.hidden;
          orig.hasHiddenAttr ? sa(el, 'hidden', orig.hiddenAttr) : ra(el, 'hidden');
          if (el.style) typeof el.style.setProperty === 'function' ? el.style.setProperty('display', orig.displayVal, orig.displayPrio) : (el.style.display = orig.displayVal);
        }
      }
      codexView.hidden = !isCodex;
      !isCodex ? sa(codexView, 'hidden', '') : ra(codexView, 'hidden');
      if (codexView.style) codexView.style.display = isCodex ? 'flex' : 'none';
    };
    const setMode = (nextMode, fromClose = false) => {
      if (disposed) return;
      const target = nextMode === 'codex' ? 'codex' : 'stage';
      if (mode === target && !fromClose) return;
      mode = target;
      const isCodex = mode === 'codex';
      applyStageVisibility(isCodex);
      if (isCodex) { if (!fromClose && !pausedByCodex) { api?.setPaused?.(true); pausedByCodex = true; } }
      else releasePause();
      syncCodex();
    };

    const onBondUpdated = (ev) => syncCodex(ev?.detail?.snapshot);
    const onToggleClick = (ev) => { ev?.stopPropagation?.(); setMode(mode === 'codex' ? 'stage' : 'codex'); };
    const unbindFilters = bindFilterClicks(ui, () => { selectedPet = null; syncCodex(); }, (k) => { selectedPet = selectedPet === k ? null : k; syncCodex(); });
    toggleBtn.addEventListener('click', onToggleClick);

    const onOpen = () => {
      if (disposed) return;
      if (!listening && win?.addEventListener) { win.addEventListener(EVENT_NAME, onBondUpdated); listening = true; }
      setMode('stage', true);
    };
    const onClose = () => {
      if (listening && win?.removeEventListener) { win.removeEventListener(EVENT_NAME, onBondUpdated); listening = false; }
      selectedPet = null;
      setMode('stage', true);
    };
    const disposeCtrl = () => {
      if (disposed) return;
      onClose();
      disposed = true;
      activeInstances.delete(record);
      toggleBtn.removeEventListener?.('click', onToggleClick);
      unbindFilters();
      toggleBtn.remove?.();
      codexView.remove?.();
      for (const b of Object.values(lvBadges)) b?.remove?.();
      releaseStyleInRoot(doc, doc);
    };

    const record = { doc, dispose: disposeCtrl };
    activeInstances.add(record);
    syncCodex();
    return { sync: syncCodex, onOpen, onClose, dispose: disposeCtrl, getMode: () => mode };
  }

  function dispose(doc) {
    const targetDoc = doc || (typeof document !== 'undefined' ? document : null);
    for (const inst of [...activeInstances]) {
      if (!doc || inst.doc === targetDoc) try { inst.dispose(); } catch {}
    }
    try { targetDoc?.querySelectorAll?.('[data-ag-mascot-codex-modal="1"]')?.forEach?.((n) => n.remove?.()); } catch {}
    if (targetDoc) releaseStyleInRoot(targetDoc, targetDoc, true);
  }

  return { STYLE_ID, STORAGE_KEY, EVENT_NAME, PET_META, attachToStage, mountCodexPanel, openCodex, dispose };
});
