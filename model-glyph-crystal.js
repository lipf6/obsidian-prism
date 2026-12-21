// Obsidian Prism — Model Glyph & Orchestrator Crystal Bar (model-glyph-crystal.js)

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : window);
  if (!G) return;

  const ZH_EFFORT_PAREN_RE = /\s*[（(]\s*(超高|极高|超深|高思考|中思考|低思考|极低|最低|深度思考|思考中?|中等|高|中|低|自动)\s*[)）]/g;

  const stripTranslatedEffortSuffix = (s) => String(s || '').replace(ZH_EFFORT_PAREN_RE, '').trim();
  const normalizeModelEffortLabel = (s) =>
    String(s || '').replace(ZH_EFFORT_PAREN_RE, (_, t) =>
      /超高|极高|超深/.test(t) ? ' (xhigh)' : t[0] === '中' ? ' (medium)' : t.includes('低') ? ' (low)' : t === '自动' ? ' (auto)' : ' (high)'
    );

  const readButtonLabelWithoutGlyph = (e) => {
    if (!e) return '';
    const p = [], g = (n) => n?.classList?.contains?.('ag-cs-model-glyph') || n?.classList?.contains?.('ag-pp-mini-keycap') || n?.getAttribute?.('data-testid') === 'model-selector-icon';
    const c = (n) => {
      if (!n || g(n)) return;
      if (n.nodeType === 3) { p.push(n.nodeValue || ''); return; }
      if (n.childNodes?.length > 0) { for (const x of n.childNodes) c(x); return; }
      if (n.children?.length > 0) {
        let k = 0;
        for (const x of n.children) if (!g(x)) { k++; c(x); }
        if (!k && typeof n._text === 'string' && n._text) p.push(n._text);
        return;
      }
      p.push(n.textContent || '');
    };
    c(e);
    return p.join(' ').trim() || (e.getAttribute?.('data-model-label') || '').trim() || (e.getAttribute?.('aria-label') || '').replace(/,\s*(?:model )?cannot be changed.*$/i, '').trim();
  };

  const RE_CL = /\b(claude|anthropic|sonnet|opus|haiku)\b/;
  const RE_GPT = /\b(gpt|openai|o[134]|codex)\b/;
  const RE_DS = /\bdeepseek\b/;
  const RE_ZC = /\b(zcode|chatglm|zhipu|glm\d*)\b|z\.ai|智谱/;

  const parseModelLabelInfo = (rawText) => {
    const norm = normalizeModelEffortLabel(rawText).toLowerCase();
    const base = stripTranslatedEffortSuffix(rawText).toLowerCase();
    const isOrchestrator = /\borchestrator\b|编排|调度器/.test(base);
    let brand = 'gemini';
    if (RE_CL.test(base)) brand = 'claude';
    else if (RE_ZC.test(base)) brand = 'zcode';
    else if (RE_DS.test(base) || base.includes('深度求索')) brand = 'deepseek';
    else if (RE_GPT.test(base)) brand = 'openai';
    else if (isOrchestrator || (/\bantigravity\b/.test(base) && !/\b(gemini|neon|argon|carbon|hydrogen|helium|flash)\b/.test(base))) brand = 'antigravity';

    const tier = /\b(gpt-oss|fixed)\b|固定/.test(norm) ? 'fixed'
      : /\b(xhigh|extra)\b|超高|极高|超深/.test(norm) ? 'xhigh'
      : /\b(high|max|thinking)\b|深度思考|高思考|思考|高/.test(norm) ? 'high'
      : /\b(low|lite|minimal)\b|低思考|极低|最低|低/.test(norm) ? 'low'
      : /\b(medium|med)\b|中思考|中等|中/.test(norm) ? 'medium'
      : isOrchestrator ? 'auto' : 'medium';
    return { brand, tier, isOrchestrator, camp: brand === 'claude' ? 'claude' : 'gemini' };
  };

  const resolveMascotCamp = (rawText) => {
    const b = stripTranslatedEffortSuffix(rawText).toLowerCase();
    return RE_CL.test(b) ? 'claude' : RE_DS.test(b) || b.includes('深度求索') ? 'deepseek' : RE_GPT.test(b) ? 'gpt' : 'gemini';
  };

  const createModelGlyphCrystalController = (opts) => {
    const { animatedIcons, setAttrIfChanged } = opts || {};
    let mOv = null, panelCtl = null, panelModRef = null;
    const svgProto = new Map();
    const K_CL = 'classList', A_MO = 'data-ag-cs-model-overlay';
    const ga = (e, k) => e?.getAttribute?.(k);
    const sa = (e, k, v = '') => e?.setAttribute?.(k, String(v));
    const ra = (e, k) => e?.removeAttribute?.(k);
    const qs = (e, s) => e?.querySelector?.(s) || null;
    const qa = (e, s) => e?.querySelectorAll?.(s) || [];
    const cl = (e, s) => e?.closest?.(s) || null;
    const docOf = () => (typeof document !== 'undefined' ? document : null);
    const getRootHtml = () => docOf()?.documentElement || null;

    const syncModelMenuAttrs = (panel) => {
      const h = getRootHtml(), ov = cl(panel, '.agy-overlay');
      if (panel) {
        h && setAttrIfChanged(h, 'data-ag-cs-model-menu', '1');
        mOv && mOv !== ov && ra(mOv, A_MO);
        ov && setAttrIfChanged(ov, A_MO, '1');
        mOv = ov;
      } else {
        if (!mOv && !h?.hasAttribute?.('data-ag-cs-model-menu')) return;
        ra(h, 'data-ag-cs-model-menu'); ra(mOv, A_MO); mOv = null;
        qa(docOf(), `[${A_MO}]`).forEach((e) => ra(e, A_MO));
      }
    };

    const NS = 'http://www.w3.org/2000/svg';
    const mountNode = (h, n) => {
      if (!h) return;
      if (h.replaceChildren) return n ? h.replaceChildren(n) : h.replaceChildren();
      for (let c; (c = h.firstChild || h.children?.[0]); ) h.removeChild ? h.removeChild(c) : (h.children.length = 0);
      if (n) h.appendChild?.(n);
    };
    const parseSvgElement = (s, d = docOf()) => {
      const src = String(s || '').trim(); if (!src || !d) return null;
      if (typeof DOMParser === 'function') try {
        const r = new DOMParser().parseFromString(/\bxmlns=/.test(src) ? src : src.replace(/<svg\b/i, `<svg xmlns="${NS}"`), 'image/svg+xml')?.documentElement;
        if (r && !/parsererror/i.test(r.nodeName)) return d.importNode ? d.importNode(r, true) : r;
      } catch {}
      const st = []; let rt = null, m, a;
      for (const re = /<(\/?)([\w:-]+)([^>]*?)(\/?)>/g; (m = re.exec(src)); ) {
        if (m[1]) { st.pop(); continue; }
        const e = d.createElementNS ? d.createElementNS(NS, m[2]) : d.createElement(m[2]);
        for (const ar = /([\w:.-]+)(?:=(?:"([^"]*)"|'([^']*)'))?/g; (a = ar.exec(m[3])); ) { const k = a[1], v = a[2] ?? a[3] ?? ''; if (k === 'class') e.className = v; sa(e, k, v); }
        st.length ? st[st.length - 1].appendChild?.(e) : rt || (rt = e);
        if (!m[4]) st.push(e);
      }
      return rt;
    };
    G.__agPrismSvgUtil = { parse: parseSvgElement, mount: mountNode };
    const cloneCachedSvgElement = (k, s) => {
      if (!s) return null;
      let p = svgProto.get(k);
      if (!p) { p = parseSvgElement(s); if (!p) return null; if (!p.cloneNode) return p; if (svgProto.size > 64) svgProto.clear(); svgProto.set(k, p); }
      return p.cloneNode(true);
    };

    const parseModelTriggerInfo = (b) => {
      const r = readButtonLabelWithoutGlyph(b), i = parseModelLabelInfo(r);
      i.mascotCamp = resolveMascotCamp(r);
      if (i.isOrchestrator && ga(b, 'data-ces-orch-b') === 'claude') i.brand = i.camp = i.mascotCamp = 'claude';
      return i;
    };

    const renderSparkSvg = (z = 16, t = 'auto', m = false, c = '') =>
      animatedIcons?.renderGoogleSparkOrbitSvg?.({ size: z, tier: t, monochrome: m, className: c }) ||
      `<svg${c ? ` class="${c}"` : ''} width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 1.5Q13 11 22.5 12Q13 13 12 22.5Q11 13 1.5 12Q11 11 12 1.5Z" fill="${m ? 'currentColor' : '#669DF6'}"/></svg>`;

    const buildBrandMarkSvg = (b, z = 14, t = 'auto', m = false) =>
      renderSparkSvg(z, t, !!(m || b !== 'antigravity' || (ga(getRootHtml(), 'data-ag-cs-accent') || 'follow') === 'mono'), '');

    const syncModelGlyphOnButton = (b) => {
      if (!b) return null;
      qa(b, '.ag-cs-effort-badge,[data-ag-cs-effort]').forEach((e) => { ra(e, 'data-ag-cs-effort'); e[K_CL].remove('ag-cs-effort-badge'); });
      qa(b, '.ag-cs-model-glyph').forEach((n) => n.remove());
      return parseModelTriggerInfo(b);
    };

    const clearPanelRowGlyphs = (r = docOf()) => qa(r, '.ag-cs-panel-row-glyph').forEach((n) => n.remove());
    const syncPanelRowGlyphs = (p) => { if (p) clearPanelRowGlyphs(p); };

    const ensurePanelCtl = () => {
      const mod = G.__agOrchCrystalPanel || (typeof window !== 'undefined' && window.__agOrchCrystalPanel) || (typeof module === 'object' && module.exports && typeof require === 'function' ? (() => { try { return require('./src/runtime/orch-crystal-panel.js'); } catch { return null; } })() : null);
      if (!mod?.createOrchCrystalPanelController) {
        if (panelCtl) { try { panelCtl.teardownCrystalMount?.(); panelCtl.disposePool?.(); } catch {} panelCtl = panelModRef = null; }
        return null;
      }
      if (panelCtl && panelModRef === mod) return panelCtl;
      try { panelCtl?.teardownCrystalMount?.(); panelCtl?.disposePool?.(); } catch {}
      panelModRef = mod;
      return (panelCtl = mod.createOrchCrystalPanelController({ ...opts, readButtonLabelWithoutGlyph, stripTranslatedEffortSuffix, syncModelMenuAttrs, clearPanelRowGlyphs }));
    };

    const teardownCrystalMount = () => {
      try { panelCtl?.teardownCrystalMount?.(); panelCtl?.disposePool?.(); } catch {}
      panelCtl = panelModRef = mOv = null;
      clearPanelRowGlyphs();
      syncModelMenuAttrs(null);
    };
    const syncModelSelectorPanel = (prim) => {
      const pc = ensurePanelCtl();
      if (pc) return pc.syncModelSelectorPanel(prim);
      const d = docOf();
      const one = d?.querySelector?.('[data-testid="model-selector-panel"]') || null;
      let p = one || !d?.querySelector ? (G.__agPrismModelSync?.findOpenPanel?.(d, '[data-testid="model-selector-panel"]') || null) : null;
      if (!p && (one || (d && !d.querySelector))) {
        const ok = (el) => el && el.isConnected !== false && !el.hidden && !el.hasAttribute?.('hidden') && !el.hasAttribute?.('inert') && el.getAttribute?.('aria-hidden') !== 'true' && el.getAttribute?.('data-state') !== 'closed';
        if (ok(one)) p = one;
        else if (d.querySelectorAll) {
          for (const el of d.querySelectorAll('[data-testid="model-selector-panel"]')) {
            if (ok(el)) { p = el; break; }
          }
        }
      }
      syncModelMenuAttrs(p);
      if (p) clearPanelRowGlyphs(p);
      if (p && (ga(getRootHtml(), 'data-ag-cs-effort-slider') === 'off' || opts?.getCfg?.()?.effortSliderModule === 'off')) qa(p, '[data-testid="orchestrator-effort-bar"]').forEach((b) => b.remove?.());
    };

    return {
      readButtonLabelWithoutGlyph, stripTranslatedEffortSuffix, normalizeModelEffortLabel, parseModelLabelInfo, resolveMascotCamp,
      parseModelTriggerInfo, renderSparkSvg, buildBrandMarkSvg, parseSvgElement, mountNode, cloneCachedSvgElement,
      syncModelGlyphOnButton, syncPanelRowGlyphs, clearPanelRowGlyphs, teardownCrystalMount, syncModelSelectorPanel,
      disposePool: () => { panelCtl?.disposePool?.(); },
      parkCrystalMount: () => { panelCtl?.parkCrystalMount?.(); },
      getLifecycleState: () => panelCtl?.getLifecycleState?.() || 'disposed',
      getActiveCrystalTrack: () => panelCtl?.getActiveCrystalTrack?.() || null,
      setCrystalPointerClient: (x, y) => { panelCtl?.setCrystalPointerClient?.(x, y); },
    };
  };

  const api = { readButtonLabelWithoutGlyph, stripTranslatedEffortSuffix, normalizeModelEffortLabel, parseModelLabelInfo, resolveMascotCamp, createModelGlyphCrystalController };
  if (typeof module === 'object' && module.exports) module.exports = api;
  G.__agPrismModelGlyphCrystal = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
