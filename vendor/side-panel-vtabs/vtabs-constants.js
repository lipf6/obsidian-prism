// Obsidian Prism - Right Side Panel Vertical Tabs Constants, Primitives & Observer Bus (vtabs-constants.js)
(function (G) {
  'use strict';

  function resolveHostSelectors(ns) {
    if (ns && ns.__hostSelectors && typeof ns.__hostSelectors === 'object') return ns.__hostSelectors;
    try {
      if (typeof require === 'function') {
        const mod = require('../../src/compat/host-selectors.cjs');
        if (mod && mod.HOST_INTERACTION_SELECTORS) return mod.HOST_INTERACTION_SELECTORS;
      }
    } catch {}
    return (G && G.__agPrismHostSelectors) || {};
  }

  function init(ns) {
    const HOST_SEL = resolveHostSelectors(ns);
    ns.resolveHostSelectors = resolveHostSelectors;
    const STORAGE_COLLAPSED_KEY = 'ag-prism:side-panel-vtabs-collapsed';
    const STORAGE_WIDTH_KEY = 'ag-prism:side-panel-vtabs-width';
    const STORAGE_HOVER_EXPAND_KEY = 'ag-prism:side-panel-vtabs-hover-expand';
    const STYLE_ID = 'ag-prism-side-panel-vtabs-css';
    const NARROW_WIDTH_PX = 420;
    const EXPANDED_WIDTH_PX = 180;
    const COLLAPSED_WIDTH_PX = 42;
    const MIN_EXPANDED_WIDTH_PX = 120;
    const MAX_EXPANDED_WIDTH_PX = 320;
    const SNAP_COLLAPSE_WIDTH_PX = 88;
    const MAX_ANCESTOR_STEPS = 3;
    const CAUSTIC_DURATION_MS = 920;
    const GLIDE_SAFETY_MS = 420;
    const REDUX_MISS_COOLDOWN_MS = 2500;
    const HOVER_EXPAND_DELAY_MS = 180;
    const HOVER_COLLAPSE_DELAY_MS = 260;
    const CLOSE_REVEAL_COOLDOWN_MS = 350;
    const SVG_NS = 'http://www.w3.org/2000/svg';
    // @host-compat: 选择器统一收口至 src/compat/host-selectors.cjs (HOST_INTERACTION_SELECTORS)
    const TOP_INSET_CLUSTER_SEL = HOST_SEL.sidePanelTopClusterButtons;
    const TOP_INSET_CSS_VALUE = 'var(--titlebar-row-height, var(--strip-row-height, 40px))';
    const TOP_INSET_STACKED_CSS_VALUE = '72px';
    const TOP_INSET_STACKED_MIN_PX = 72;
    const TOP_INSET_STACKED_MAX_PX = 160;
    const ATTR_ACTION = 'data-ag-vtabs-action';
    const ATTR_PINNED = 'data-ag-vtabs-pinned';
    const ATTR_HOVER_EXPANDED = 'data-ag-vtabs-hover-expanded';
    const ATTR_CLOSE_WRAP = 'data-ag-vtabs-close-wrap';
    const ATTR_CLOSE_READY = 'data-ag-vtabs-close-ready';
    const ATTR_TOP_CLUSTER = 'data-ag-vtabs-top-cluster';
    const ATTR_TOP_CLUSTER_ROW = 'data-ag-vtabs-top-cluster-row';
    const ATTR_ROLE = 'data-ag-vtabs-role';
    const ATTR_DUP_ORD = 'data-ag-vtabs-dup-ord';
    const ATTR_NATIVE_ICON_HIDDEN = 'data-ag-vtabs-native-icon-hidden';
    const ATTR_RUNNING = 'data-ag-vtabs-running';
    const ATTR_CTX_OPEN = 'data-ag-vtabs-ctx-open';
    // 色条档位：plugin（子代理/插件类）6 档冷暖棱镜，其余 6 类维持 4 档
    const TONE_SLOTS = 6;
    const BASE_TONE_SLOTS = 4;

    const NO_TR_ATTRS = [
      ['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'],
      ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'], ['data-ag-no-i18n', '1'],
      ['data-agi18n-ignore', 'true'],
    ];

    // 42 个打标属性统一由短后缀生成（避免 42 份 'data-ag-vtabs-' 长前缀重复字面量）
    const ALL_MARK_ATTRS = [
      'host', 'body', 'body-slot', 'strip', 'strip-slot', 'strip-wrap', 'list', 'wrap', 'actions',
      'tab', 'close', 'action', 'pinned', 'close-wrap', 'close-ready', 'label', 'meta', 'icon', 'no-icon',
      'title', 'flat', 'collapsed', 'auto-collapsed', 'dock-yield', 'hover-expanded', 'hole', 'dragging',
      'cat', 'tone', 'ord', 'active', 'gliding', 'caustic', 'ready', 'top-inset', 'top-cluster',
      'top-cluster-row', 'role', 'dup-ord', 'native-icon-hidden', 'running', 'ctx-open',
    ].map((suffix) => `data-ag-vtabs-${suffix}`);

    const VTABS_SWEEP_SEL = ALL_MARK_ATTRS.map((a) => `[${a}]`).join(', ');
    const OWNED_NODE_SEL = '.ag-cs-vtabs-head, .ag-cs-vtabs-toggle, .ag-cs-vtabs-sash, .ag-cs-vtabs-glide-bar, .ag-cs-vtabs-ord, .ag-cs-vtabs-sem-icon, .ag-cs-vtabs-dup-badge, .ag-cs-vtabs-ctx-menu';
    const OWNED_CLOSEST_SEL = `[data-ag-owned="1"], ${OWNED_NODE_SEL}`;

    const MAIN_MO_ATTRS = [
      'class', 'hidden', 'style', 'title', 'id', 'aria-label', 'aria-pressed', 'data-testid', 'data-tab-id',
      'data-active-tab-id', 'data-pinned', 'data-has-browser-hole', 'data-has-drawer-browser-hole',
      'data-split-overlaid', 'data-split-transition', 'aria-selected', 'data-active', 'data-state',
      'data-ag-cs-side-panel-vertical-tabs', 'data-ag-dock-sheet-yield', 'data-ag-cs-resizing',
      'data-ag-cs-motion', 'data-ag-cs-ignore-rm', 'data-ag-cs-perf-mode', 'data-ag-cs-win-blur',
      'data-ag-cs-lang', 'lang',
      // 子代理运行态属性：宿主直接改 data-status / data-running / data-busy / aria-busy 时自动触发同步（data-state 已在白名单）
      'data-status', 'data-running', 'data-busy', 'aria-busy',
    ];

    const ROOT_MO_ATTRS = [
      'data-ag-cs-side-panel-vertical-tabs', 'data-ag-dock-sheet-yield', 'data-ag-cs-resizing',
      'data-ag-cs-motion', 'data-ag-cs-ignore-rm', 'data-ag-cs-perf-mode', 'data-ag-cs-win-blur',
      'data-ag-cs-lang', 'lang',
    ];

    const CLOSE_HINT_RE = /\b(?:close|dismiss|remove|kapat)\b|关闭|關閉|閉じる|닫기|cerrar|fermer|schlie/i;
    const UNPIN_HINT_RE = /\b(?:unpin|pin[-_]?off|desfija\w*|unstick)\b|取消固定|取消置顶|取消置頂|固定解除|ピン留め解除|ピン解除|고정\s*해제|d[eé]s[eé]pingl\w*|(?:los)?l[oö]s(?:en|t)\b|\bsabitlemeyi\s*kald[iı]r/i;
    const PIN_HINT_RE = /\b(?:pin|pinned|unpin|pin[-_]?off|(?:des)?fija\w*|(?:an|ab)heft\w*|angeheft\w*)\b|\bsabitle|codicon-pinned|lucide-pin|固定|置顶|置頂|ピン|고정|(?:d[eé]s)?[eé]pingl\w*|(?:los)?l[oö]s(?:en|t)\b/i;
    const NON_CLOSE_BTN_RE = /\b(?:pin|unpin|pinned|pin[-_]?off|lock|unlock|refresh|reload|split|max|maximize|min|minimize|more|menu|drag|move|stop|detach|open|edit|copy|(?:des)?fija\w*|(?:an|ab)heft\w*|angeheft\w*)\b|\bsabitle|codicon-pinned|lucide-pin|固定|置顶|置頂|刷新|更多|最大化|最小化|停止|ピン|更新|고정|새로고침|(?:d[eé]s)?[eé]pingl\w*|(?:los)?l[oö]s(?:en|t)\b/i;
    const CLOSE_GLYPH_RE = /^[\u00d7xX\u2715\u2716\u2a2f]$/;
    const ACTION_TID_RE = /toolbar|action|maximize|close|toggle/i;
    const LABEL_HINT_RE = /title|label|name|text/i;
    const META_HINT_RE = /badge|count|tag|pill|chip|meta|shortcut|kbd/i;

    const CAT_BTW_RE = /(?:^|\s)\/btw\b|side[-_]?question|旁路|追问/i;
    const CAT_BTW_ICON_RE = /side[-_]?question|\bbtw\b/i;
    const CAT_BROWSER_RE = /browser|localhost:|https?:\/\/|webcontents|浏览器/i;
    const CAT_BROWSER_ICON_RE = /globe|browser|compass|world/i;
    const CAT_DIFF_RE = /\bdiff\b|\breview\b|changes|审查|变更|\(\+\d+\/-\d+\)/i;
    const CAT_DIFF_ICON_RE = /git[-_]?diff|\bdiff\b|file[-_]?diff|git[-_]?compare/i;
    const CAT_TERM_RE = /terminal|pwsh|powershell|bash|zsh|\bcmd\b|\bshell\b|终端|npm\s+/i;
    const CAT_TERM_ICON_RE = /terminal|console|shell|command/i;
    const CAT_DOC_RE = /artifact|\.(?:[cm]?[jt]sx?|md|json|css|html|py|rs|go|pdf|txt|yml|yaml)\b|文档|计划|\bspec\b/i;
    const CAT_DOC_ICON_RE = /file|doc|book|markdown|artifact|scroll/i;
    const CAT_PLUGIN_RE = /subagent|verifier|worker|swarm|plugin|extension|\bmcp\b|子代理|插件/i;
    const CAT_PLUGIN_ICON_RE = /puzzle|plug|\bbot\b|\bcpu\b|blocks|spark/i;

    // 折叠态同类子代理标签语义角色（按标题/文本关键词分流 4 类极简线性图标）
    // tabId 仅认「子代理 ID 前缀形态」（subagent_convo__* / subagent-* / swarm-* 开头），
    // 绝不因普通文件名 file-worker-ts、agent-runner.js、my-worker.ts 含 worker/agent 就误判为子代理。
    // 刻意不含宽泛的 worker[-_] 前缀：worker-utils.ts / worker-service 类非子代理 ID 绝不能被误杀。
    const SUBAGENT_TAB_ID_RE = /^(?:subagent_convo__|subagent[-_]|swarm[-_])/i;
    // 普通代码/文档扩展名 SSOT：vtabs-dom-actions.js 与 vtabs-fiber.js 复用同一正则，禁止各自复制
    const PLAIN_FILE_EXT_RE = /\.(?:[cm]?[jt]sx?|css|scss|less|json|md|html?|py|cs|rs|go|java|swift|sh|ya?ml|toml|txt|xml|svg)(?:\b|$)/i;
    const ROLE_DIRECTOR_RE = /director|fe[-_]|design|\bui\b|visual|前端|视觉/i;
    const ROLE_AUDIT_RE = /review|audit|critic|verify|check|审|检|核/i;
    const ROLE_ENG_RE = /\beng\b|eng[-_]|code|dev|fix|build|worker|impl|工程|开发/i;
    const SEM_ICON_ROLES = ['director', 'audit', 'eng', 'agent'];

    const VTABS_I18N = {
      'zh-CN': { collapse: '折叠纵向标签栏', expand: '展开纵向标签栏', hoverAutoExpand: '悬停窄栏时自动展开' },
      'zh-TW': { collapse: '折疊縱向分頁欄', expand: '展開縱向分頁欄', hoverAutoExpand: '懸停窄欄時自動展開' },
      en: { collapse: 'Collapse vertical tabs', expand: 'Expand vertical tabs', hoverAutoExpand: 'Auto-expand on hover' },
      ja: { collapse: '縦タブバーを折りたたむ', expand: '縦タブバーを展開', hoverAutoExpand: 'ホバー時に自動展開' },
      ko: { collapse: '세로 탭 접기', expand: '세로 탭 펼치기', hoverAutoExpand: '호버 시 자동 확장' },
      es: { collapse: 'Contraer pestañas verticales', expand: 'Expandir pestañas verticales', hoverAutoExpand: 'Expandir automáticamente al pasar el cursor' },
      fr: { collapse: 'Replier les onglets verticaux', expand: 'Déplier les onglets verticaux', hoverAutoExpand: 'Déplier automatiquement au survol' },
      de: { collapse: 'Vertikale Tabs einklappen', expand: 'Vertikale Tabs ausklappen', hoverAutoExpand: 'Bei Mauszeiger automatisch ausklappen' },
      tr: { collapse: 'Dikey sekmeleri daralt', expand: 'Dikey sekmeleri genişlet', hoverAutoExpand: 'Üzerine gelince otomatik genişlet' },
      vi: { collapse: 'Thu gọn tab dọc', expand: 'Mở rộng tab dọc', hoverAutoExpand: 'Tự mở rộng khi di chuột' },
      'pt-BR': { collapse: 'Recolher abas verticais', expand: 'Expandir abas verticais', hoverAutoExpand: 'Expandir automaticamente ao passar o cursor' },
    };

    const safe = (fn) => { try { return fn(); } catch { return undefined; } };
    const isFn = (v) => typeof v === 'function';
    const clampNum = (v, min, max) => Math.min(max, Math.max(min, v));
    const ga = (el, k) => (el?.getAttribute ? el.getAttribute(k) : null);
    const ha = (el, k) => Boolean(el?.hasAttribute ? el.hasAttribute(k) : ga(el, k) !== null);
    const sa = (el, k, v) => { if (el?.setAttribute) el.setAttribute(k, String(v)); };
    const ra = (el, k) => { if (el?.removeAttribute) el.removeAttribute(k); };
    const setAttrIfChanged = (el, k, v) => { const s = String(v); if (el && ga(el, k) !== s) sa(el, k, s); };
    const qs = (r, sel) => (r?.querySelector ? r.querySelector(sel) || null : null);
    const qa = (r, sel) => (r?.querySelectorAll ? Array.from(r.querySelectorAll(sel)) : []);
    const tagU = (el) => String(el?.tagName || '').toUpperCase();
    const isEl = (n) => Boolean(n && (n.nodeType === 1 || typeof n.tagName === 'string'));
    const isOnFlag = (v) => v === 'on' || v === true;
    const clsOf = (el) => ga(el, 'class') || (typeof el?.className === 'string' ? el.className : '');

    function getCssVar(el, name) {
      if (!el?.style) return '';
      if (isFn(el.style.getPropertyValue)) return String(safe(() => el.style.getPropertyValue(name)) || '').trim();
      return String(safe(() => el.style[name]) ?? '').trim();
    }

    function setCssVar(el, name, value) {
      if (!el?.style) return false;
      const str = String(value);
      if (getCssVar(el, name) === str) return false;
      if (isFn(el.style.setProperty)) safe(() => el.style.setProperty(name, str));
      else safe(() => { el.style[name] = str; });
      return true;
    }

    function removeCssVar(el, name) {
      if (!el?.style || !getCssVar(el, name)) return false;
      if (isFn(el.style.removeProperty)) safe(() => el.style.removeProperty(name));
      else safe(() => { delete el.style[name]; });
      return true;
    }

    function parseStoredWidth(raw) {
      if (raw === null || raw === undefined || raw === '') return EXPANDED_WIDTH_PX;
      const n = Number(raw);
      if (!Number.isFinite(n)) return EXPANDED_WIDTH_PX;
      const rounded = Math.round(n);
      return rounded < MIN_EXPANDED_WIDTH_PX || rounded > MAX_EXPANDED_WIDTH_PX ? EXPANDED_WIDTH_PX : rounded;
    }

    function computeMaxExpandedWidth(hostWidth) {
      if (typeof hostWidth === 'number' && Number.isFinite(hostWidth) && hostWidth > 0) {
        return Math.max(MIN_EXPANDED_WIDTH_PX, Math.min(MAX_EXPANDED_WIDTH_PX, Math.floor(hostWidth * 0.5)));
      }
      return MAX_EXPANDED_WIDTH_PX;
    }

    function markOwned(el, isButton) {
      if (!el?.setAttribute) return el;
      sa(el, 'data-ag-owned', '1');
      if (isButton) sa(el, 'data-no-press-spring', '1');
      for (let i = 0; i < NO_TR_ATTRS.length; i++) sa(el, NO_TR_ATTRS[i][0], NO_TR_ATTRS[i][1]);
      return el;
    }

    // 归属节点构造收口：markOwned(doc.createElement(tag), isButton) 样板全仓 12 处复用
    function ownedEl(doc, tag, isButton = false) {
      return markOwned(doc.createElement(tag), isButton);
    }

    function removeEl(el) {
      if (!el) return;
      if (isFn(el.remove)) safe(() => el.remove());
      else if (el.parentNode && isFn(el.parentNode.removeChild)) safe(() => el.parentNode.removeChild(el));
    }

    function normalizeLang(raw) {
      const s = String(raw || '').trim();
      if (!s) return '';
      const low = s.toLowerCase().replace(/_/g, '-').split(/[.@]/)[0];
      if (!low || low === 'auto') return '';
      const core = G.__agCsI18nCore?.normalizeLanguage;
      if (isFn(core)) {
        const res = safe(() => core(s, 'en'));
        if (res && Object.prototype.hasOwnProperty.call(VTABS_I18N, res)) return res;
      }
      if (/^zh-(?:tw|hant|hk|mo)/.test(low) || low === 'tw' || low === 'hant') return 'zh-TW';
      if (low === 'yue' || low.startsWith('yue-') || low === 'zh-yue' || low.includes('cantonese')) return 'zh-CN';
      if (low === 'zh' || low.startsWith('zh-')) return 'zh-CN';
      if (low === 'ja' || low.startsWith('ja-') || low === 'jp' || low === 'japanese') return 'ja';
      if (low === 'ko' || low.startsWith('ko-') || low === 'kr' || low === 'korean') return 'ko';
      if (low === 'es' || low.startsWith('es-') || low === 'spanish') return 'es';
      if (low === 'fr' || low.startsWith('fr-') || low === 'french') return 'fr';
      if (low === 'de' || low.startsWith('de-') || low === 'german') return 'de';
      if (low === 'tr' || low.startsWith('tr-') || low === 'turkish' || low === 'turkce' || low === 'türkçe') return 'tr';
      if (low === 'vi' || low.startsWith('vi-') || low === 'vietnamese' || low === 'tiếng việt' || low === 'tieng viet') return 'vi';
      if (low === 'pt' || low.startsWith('pt-') || low === 'portuguese' || low === 'português' || low === 'portugues') return 'pt-BR';
      return 'en';
    }

    function isPerfBlurFreezeMode(doc) {
      const root = doc?.documentElement;
      if (ga(root, 'data-ag-cs-win-blur') !== '1') return false;
      const perf = String(ga(root, 'data-ag-cs-perf-mode') || '').trim().toLowerCase();
      return perf === 'performance' || perf === 'eco';
    }

    function isReducedMotionActive(doc, win) {
      const guardFn = win?.__agPrismReducedMotion || G.__agPrismReducedMotion;
      if (isFn(guardFn)) return Boolean(safe(() => guardFn(doc, win)));
      const root = doc?.documentElement;
      if (ga(root, 'data-ag-cs-motion') === 'off') return true;
      if (ga(root, 'data-ag-cs-ignore-rm') === '1') return false;
      return Boolean(safe(() => (win?.matchMedia || G.matchMedia)?.('(prefers-reduced-motion: reduce)')?.matches));
    }

    function resolveToggleLabels(lang) {
      const pack = VTABS_I18N[lang] || VTABS_I18N.en;
      return { collapse: pack.collapse, expand: pack.expand, hoverAutoExpand: pack.hoverAutoExpand };
    }

    // 统一轻量 SVG 构造辅助（100% createElementNS，0 innerHTML）
    function svgEl(doc, tag, attrs) {
      const n = doc.createElementNS(SVG_NS, tag);
      if (attrs) for (const k of Object.keys(attrs)) sa(n, k, attrs[k]);
      return n;
    }

    function svgRoot(doc, size) {
      const s = String(size || 15);
      const svg = svgEl(doc, 'svg', {
        width: s, height: s, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
        'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
      });
      return svg;
    }

    function getOwnDomBus(win) {
      if (!win || typeof win !== 'object') return null;
      if (Object.prototype.hasOwnProperty.call(win, '__agPrismDomBus')) return win.__agPrismDomBus || null;
      return win === G ? G.__agPrismDomBus || null : null;
    }

    function createObserverAndEventManager(ctx) {
      let mo = null;
      let moTarget = null;
      let rootMo = null;
      let busMoUnsub = null;
      let busMoActive = false;
      let stripTextMo = null;
      let stripTextTarget = null;
      let storageBound = false;
      let visibilityBound = false;
      let pendingHiddenSync = false;
      let pendingResizeSync = false;
      let drainingBusRecords = null;
      const syncSched = { id: null, isRaf: false };

      function scheduleSync() {
        if (!ctx.isActive()) return;
        if (ctx.doc?.hidden === true) { pendingHiddenSync = true; return; }
        if (syncSched.id !== null) return;
        const run = () => {
          syncSched.id = null;
          syncSched.isRaf = false;
          if (!ctx.isActive()) return;
          if (ctx.doc?.hidden === true) { pendingHiddenSync = true; return; }
          ctx.scanAndSync();
        };
        const req = ctx.getReqRaf();
        if (req) { syncSched.isRaf = true; syncSched.id = req(run); }
        else { syncSched.isRaf = false; syncSched.id = ctx.setT(run, 0); }
      }

      function onMutations(records) {
        if (drainingBusRecords && Array.isArray(records)) {
          for (let i = 0; i < records.length; i++) drainingBusRecords.push(records[i]);
          return;
        }
        if (!ctx.isActive() || ctx.isInternalMutating()) return;
        const hasDockYieldChange =
          Array.isArray(records) &&
          records.some((m) => m && m.type === 'attributes' && m.attributeName === 'data-ag-dock-sheet-yield');
        if (hasDockYieldChange) ctx.onDockYieldChange?.();
        const isResizing = ga(ctx.doc?.documentElement, 'data-ag-cs-resizing') === '1';
        if (ctx.doc?.hidden === true) {
          if (ctx.isRelevantMutation(records, null, null) || (!isResizing && pendingResizeSync)) pendingHiddenSync = true;
          return;
        }
        const hasResizeChange = Array.isArray(records) && records.some((m) => m && m.type === 'attributes' && m.attributeName === 'data-ag-cs-resizing');
        if (!isResizing && pendingResizeSync && hasResizeChange) {
          pendingResizeSync = false;
          scheduleSync();
          return;
        }
        if (!ctx.isRelevantMutation(records, null, null)) {
          if (!isResizing && pendingResizeSync) { pendingResizeSync = false; scheduleSync(); }
          return;
        }
        const bh = ctx.getBoundHost();
        if (isResizing && bh && bh.isConnected !== false) { pendingResizeSync = true; return; }
        pendingResizeSync = false;
        scheduleSync();
      }

      function onStripTextMutation(records) {
        if (!ctx.isActive() || ctx.isInternalMutating()) return;
        if (Array.isArray(records) && records.length > 0) {
          let relevant = false;
          for (let i = 0; i < records.length; i++) {
            if (records[i] && !ns.isOwnNode(records[i].target)) { relevant = true; break; }
          }
          if (!relevant) return;
        }
        if (ctx.doc?.hidden === true) { pendingHiddenSync = true; return; }
        const bh = ctx.getBoundHost();
        if (bh && bh.isConnected !== false && ga(ctx.doc?.documentElement, 'data-ag-cs-resizing') === '1') {
          pendingResizeSync = true;
          return;
        }
        scheduleSync();
      }

      function disconnectStripTextObserver() {
        if (stripTextMo) { safe(() => stripTextMo.disconnect?.()); stripTextMo = null; }
        stripTextTarget = null;
      }

      function attachStripTextObserver(strip) {
        if (!strip || !ctx.isActive()) return;
        if (stripTextMo && stripTextTarget === strip && strip.isConnected !== false) return;
        disconnectStripTextObserver();
        const MOCtor = ctx.win?.MutationObserver || G.MutationObserver;
        if (!isFn(MOCtor)) return;
        stripTextTarget = strip;
        stripTextMo = new MOCtor(onStripTextMutation);
        safe(() => stripTextMo.observe(strip, { characterData: true, subtree: true }));
      }

      function disconnectObservers() {
        if (busMoUnsub) { safe(busMoUnsub); busMoUnsub = null; }
        busMoActive = false;
        if (mo) { safe(() => mo.disconnect?.()); mo = null; }
        moTarget = null;
        if (rootMo) { safe(() => rootMo.disconnect?.()); rootMo = null; }
        disconnectStripTextObserver();
      }

      function ensureObservers() {
        const doc = ctx.doc;
        if (!doc || !ctx.isActive()) return;
        const desiredTarget = doc.body || doc.documentElement;
        if (!desiredTarget) return;

        const bus = getOwnDomBus(ctx.win);
        if (bus && isFn(bus.subscribe)) {
          if (busMoActive && busMoUnsub) return;
          disconnectObservers();
          const unsub = safe(() => bus.subscribe('side-panel-vtabs', onMutations, {
            doc, win: ctx.win, priority: 'normal',
            observeOptions: { childList: true, subtree: true, attributes: true, attributeFilter: MAIN_MO_ATTRS },
          }));
          if (isFn(unsub)) { busMoUnsub = unsub; busMoActive = true; return; }
        }

        const MOCtor = ctx.win?.MutationObserver || G.MutationObserver;
        if (!isFn(MOCtor)) return;
        if (mo && moTarget === desiredTarget && desiredTarget.isConnected !== false) return;
        disconnectObservers();
        moTarget = desiredTarget;
        mo = new MOCtor(onMutations);
        safe(() => mo.observe(desiredTarget, { childList: true, subtree: true, attributes: true, attributeFilter: MAIN_MO_ATTRS }));
        if (doc.documentElement && doc.documentElement !== desiredTarget) {
          rootMo = new MOCtor(onMutations);
          safe(() => rootMo.observe(doc.documentElement, { attributes: true, attributeFilter: ROOT_MO_ATTRS }));
        }
      }

      function drainAllPending() {
        const drained = [];
        if (busMoActive) {
          const bus = getOwnDomBus(ctx.win);
          drainingBusRecords = drained;
          try { safe(() => bus?.drainMutations?.()); } finally { drainingBusRecords = null; }
        }
        const obs = [mo, rootMo, stripTextMo];
        for (let i = 0; i < obs.length; i++) {
          const recs = safe(() => obs[i]?.takeRecords?.());
          if (Array.isArray(recs)) for (let j = 0; j < recs.length; j++) drained.push(recs[j]);
        }
        return drained;
      }

      function onStorage(ev) {
        if (!ctx.isActive()) return;
        if (ev && ev.storageArea && ctx.storage && ev.storageArea !== ctx.storage) return;
        const key = ev ? ev.key : null;
        const isClear = key === null || key === undefined;
        if (!isClear && key !== STORAGE_COLLAPSED_KEY && key !== STORAGE_WIDTH_KEY && key !== STORAGE_HOVER_EXPAND_KEY) return;
        ctx.handleStorageChange(ev, key, isClear);
      }

      function bindStorageListener(on) {
        if (!ctx.win || storageBound === on) return;
        if (on) {
          if (isFn(ctx.win.addEventListener)) { safe(() => ctx.win.addEventListener('storage', onStorage)); storageBound = true; }
        } else {
          if (isFn(ctx.win.removeEventListener)) safe(() => ctx.win.removeEventListener('storage', onStorage));
          storageBound = false;
        }
      }

      function onVisibilityChange() {
        if (!ctx.isActive() || ctx.doc?.hidden === true) return;
        const isResizing = ga(ctx.doc?.documentElement, 'data-ag-cs-resizing') === '1';
        if (pendingHiddenSync || (pendingResizeSync && !isResizing)) {
          pendingHiddenSync = false;
          if (!isResizing) pendingResizeSync = false;
          scheduleSync();
        }
      }

      function bindVisibilityListener(on) {
        if (!ctx.doc || visibilityBound === on) return;
        if (on) {
          if (isFn(ctx.doc.addEventListener)) { safe(() => ctx.doc.addEventListener('visibilitychange', onVisibilityChange)); visibilityBound = true; }
        } else {
          if (isFn(ctx.doc.removeEventListener)) safe(() => ctx.doc.removeEventListener('visibilitychange', onVisibilityChange));
          visibilityBound = false;
        }
      }

      return {
        scheduleSync,
        ensureObservers,
        disconnectObservers,
        attachStripTextObserver,
        disconnectStripTextObserver,
        hasStripTextMo: () => Boolean(stripTextMo),
        drainAllPending,
        bindStorageListener,
        bindVisibilityListener,
        markPendingHidden: () => { pendingHiddenSync = true; },
        clearPending: () => { pendingHiddenSync = false; pendingResizeSync = false; },
        cancelSync: () => ctx.cancelScheduled(syncSched),
      };
    }

    function createVtabsEnvRuntime(ctx) {
      const { doc, win, explicitCssText, getLangOpt, getConfigOpt } = ctx;
      let lastCfg = null;
      let dispatchingHoleResize = false;
      const resizeSched = { id: null, isRaf: false };
      const getReqRaf = () => (isFn(win?.requestAnimationFrame) ? (fn) => win.requestAnimationFrame(fn) : isFn(G.requestAnimationFrame) ? (fn) => G.requestAnimationFrame(fn) : null);
      const getCxlRaf = () => (isFn(win?.cancelAnimationFrame) ? (id) => win.cancelAnimationFrame(id) : isFn(G.cancelAnimationFrame) ? (id) => G.cancelAnimationFrame(id) : null);
      const setT = (fn, ms) => (isFn(win?.setTimeout) ? win.setTimeout(fn, ms) : setTimeout(fn, ms));
      const clrT = (id) => (isFn(win?.clearTimeout) ? win.clearTimeout(id) : clearTimeout(id));
      function cancelScheduled(slot) {
        if (slot.id === null) return;
        const id = slot.id, wasRaf = slot.isRaf;
        slot.id = null; slot.isRaf = false;
        if (wasRaf) { const cxl = getCxlRaf(); if (cxl) safe(() => cxl(id)); } else safe(() => clrT(id));
      }
      const resolveLang = () => (getLangOpt ? normalizeLang(safe(getLangOpt)) : '') || (lastCfg?.language ? normalizeLang(lastCfg.language) : '') || normalizeLang(ga(doc?.documentElement, 'data-ag-cs-lang')) || normalizeLang(doc?.documentElement?.lang) || normalizeLang(win?.navigator?.language || G.navigator?.language) || 'en';
      function resolveMotionTier() {
        if (isReducedMotionActive(doc, win)) return 'off';
        const rawAttr = ga(doc?.documentElement, 'data-ag-cs-motion');
        if (rawAttr === 'off' || rawAttr === 'subtle' || rawAttr === 'standard' || rawAttr === 'ultra') return rawAttr;
        const eng = win?.__agMotionEngine || G.__agMotionEngine;
        const engTier = isFn(eng?.getMotionTier) ? safe(() => eng.getMotionTier()) : '';
        return (engTier === 'off' || engTier === 'subtle' || engTier === 'standard' || engTier === 'ultra') ? engTier : 'ultra';
      }
      function resolveCssText() {
        if (explicitCssText !== null) return explicitCssText;
        if (typeof win?.__agPrismSidePanelVtabsCss === 'string' && win.__agPrismSidePanelVtabsCss) return win.__agPrismSidePanelVtabsCss;
        return typeof G.__agPrismSidePanelVtabsCss === 'string' && G.__agPrismSidePanelVtabsCss ? G.__agPrismSidePanelVtabsCss : '';
      }
      function resolveEnabled(cfgArg) {
        if (cfgArg && typeof cfgArg === 'object') lastCfg = cfgArg;
        const htmlAttr = ga(doc?.documentElement, 'data-ag-cs-side-panel-vertical-tabs');
        if (htmlAttr === 'off') return false;
        const cfg = lastCfg || (getConfigOpt ? safe(getConfigOpt) : null) || null;
        if (cfg && typeof cfg === 'object' && cfg.sidePanelVerticalTabs !== undefined) return isOnFlag(cfg.sidePanelVerticalTabs);
        return htmlAttr === 'on';
      }
      function dispatchHoleResizeNow() {
        if (!win || !isFn(win.dispatchEvent)) return;
        dispatchingHoleResize = true;
        try { safe(() => { const Ev = win.Event || G.Event; win.dispatchEvent(isFn(Ev) ? new Ev('resize') : { type: 'resize' }); }); }
        finally { dispatchingHoleResize = false; }
      }
      function scheduleHoleResize() {
        if (ctx.isDestroyed() || !win || !isFn(win.dispatchEvent) || resizeSched.id !== null) return;
        const fire = () => { resizeSched.id = null; resizeSched.isRaf = false; if (!ctx.isDestroyed()) dispatchHoleResizeNow(); };
        const req = getReqRaf();
        if (req) { resizeSched.isRaf = true; resizeSched.id = req(fire); } else { resizeSched.isRaf = false; resizeSched.id = setT(fire, 0); }
      }
      return {
        getReqRaf, setT, clrT, cancelScheduled, resolveLang, resolveMotionTier, resolveCssText, resolveEnabled,
        dispatchHoleResizeNow, scheduleHoleResize, cancelHoleResize: () => cancelScheduled(resizeSched),
        isDispatchingHoleResize: () => dispatchingHoleResize, resetCfg: () => { lastCfg = null; },
      };
    }

    function createVtabsSingletonFacade(nsObj, createCtlFn) {
      let singletonCtl = null;
      const getWinDoc = () => {
        const win = typeof window !== 'undefined' ? window : G;
        return { win, doc: win?.document || (typeof document !== 'undefined' ? document : null) };
      };
      function resolveSingletonLang() {
        const { win, doc } = getWinDoc();
        return normalizeLang(ga(doc?.documentElement, 'data-ag-cs-lang')) || normalizeLang(doc?.documentElement?.lang) || normalizeLang(win?.navigator?.language || G.navigator?.language) || 'en';
      }
      function destroy() {
        if (singletonCtl) { safe(() => singletonCtl.destroy()); singletonCtl = null; }
        else nsObj.cleanupOrphanDom?.(getWinDoc().doc || G.document || null);
      }
      function getState() {
        if (singletonCtl) return singletonCtl.getState();
        return {
          active: false, mounted: false, collapsed: false, userCollapsed: false, autoCollapsed: false,
          dockYieldAutoCollapsed: false, hoverAutoExpand: false, hoverExpanded: false,
          narrowWidth: 0, expandedWidth: EXPANDED_WIDTH_PX, effectiveWidth: 0,
          dragging: false, tabCount: 0, hasBrowserHole: false, lang: resolveSingletonLang(),
        };
      }
      function sync(cfg) {
        const { win, doc } = getWinDoc();
        const htmlAttr = ga(doc?.documentElement, 'data-ag-cs-side-panel-vertical-tabs');
        const effCfg = cfg !== undefined ? cfg : safe(() => (win || G).__agPrism?.getState?.()?.cfg) || null;
        const hasCfgKey = Boolean(effCfg && typeof effCfg === 'object' && effCfg.sidePanelVerticalTabs !== undefined);
        const shouldRun = htmlAttr !== 'off' && (hasCfgKey ? isOnFlag(effCfg.sidePanelVerticalTabs) : htmlAttr === 'on');
        if (!shouldRun) { destroy(); return getState(); }
        if (!singletonCtl) singletonCtl = createCtlFn({ win, doc });
        return singletonCtl.sync(effCfg || { sidePanelVerticalTabs: 'on' });
      }
      safe(() => G.__agPrismSidePanelVtabs?.destroy?.());
      if (G.window && G.window !== G) safe(() => G.window.__agPrismSidePanelVtabs?.destroy?.());
      const api = {
        STORAGE_COLLAPSED_KEY, STORAGE_WIDTH_KEY, STORAGE_HOVER_EXPAND_KEY, STYLE_ID, NARROW_WIDTH_PX, EXPANDED_WIDTH_PX,
        COLLAPSED_WIDTH_PX, MIN_EXPANDED_WIDTH_PX, MAX_EXPANDED_WIDTH_PX, SNAP_COLLAPSE_WIDTH_PX,
        ALL_MARK_ATTRS, VTABS_I18N, normalizeLang, createSidePanelVerticalTabsController: createCtlFn,
        SEM_ICON_ROLES, TONE_SLOTS, BASE_TONE_SLOTS, ATTR_ROLE, ATTR_DUP_ORD, ATTR_NATIVE_ICON_HIDDEN, ATTR_RUNNING, ATTR_CTX_OPEN,
        sync, destroy, getState,
        setCollapsed: (v) => (singletonCtl ? singletonCtl.setCollapsed(v) : getState()),
        toggleCollapsed: () => (singletonCtl ? singletonCtl.toggleCollapsed() : getState()),
        setHoverAutoExpand: (v) => (singletonCtl ? singletonCtl.setHoverAutoExpand(v) : getState()),
        toggleHoverAutoExpand: () => (singletonCtl ? singletonCtl.toggleHoverAutoExpand() : getState()),
        setExpandedWidth: (px) => (singletonCtl ? singletonCtl.setExpandedWidth(px) : getState()),
      };
      G.__agPrismSidePanelVtabs = api;
      if (G.window && G.window !== G) G.window.__agPrismSidePanelVtabs = api;
      return api;
    }

    Object.assign(ns, {
      G, HOST_SEL, STORAGE_COLLAPSED_KEY, STORAGE_WIDTH_KEY, STORAGE_HOVER_EXPAND_KEY, STYLE_ID, NARROW_WIDTH_PX, EXPANDED_WIDTH_PX,
      COLLAPSED_WIDTH_PX, MIN_EXPANDED_WIDTH_PX, MAX_EXPANDED_WIDTH_PX, SNAP_COLLAPSE_WIDTH_PX,
      MAX_ANCESTOR_STEPS, CAUSTIC_DURATION_MS, GLIDE_SAFETY_MS, REDUX_MISS_COOLDOWN_MS, HOVER_EXPAND_DELAY_MS,
      HOVER_COLLAPSE_DELAY_MS, CLOSE_REVEAL_COOLDOWN_MS, SVG_NS,
      TOP_INSET_CLUSTER_SEL,
      TOP_INSET_CSS_VALUE, TOP_INSET_STACKED_CSS_VALUE, TOP_INSET_STACKED_MIN_PX, TOP_INSET_STACKED_MAX_PX,
      ATTR_ACTION, ATTR_PINNED, ATTR_HOVER_EXPANDED, ATTR_CLOSE_WRAP, ATTR_CLOSE_READY, ATTR_TOP_CLUSTER, ATTR_TOP_CLUSTER_ROW,
      ATTR_ROLE, ATTR_DUP_ORD, ATTR_NATIVE_ICON_HIDDEN, ATTR_RUNNING, ATTR_CTX_OPEN, TONE_SLOTS, BASE_TONE_SLOTS, SEM_ICON_ROLES,
      SUBAGENT_TAB_ID_RE, PLAIN_FILE_EXT_RE, ROLE_DIRECTOR_RE, ROLE_AUDIT_RE, ROLE_ENG_RE,
      NO_TR_ATTRS, ALL_MARK_ATTRS, VTABS_SWEEP_SEL,
      OWNED_NODE_SEL, OWNED_CLOSEST_SEL, MAIN_MO_ATTRS, ROOT_MO_ATTRS, CLOSE_HINT_RE,
      UNPIN_HINT_RE, PIN_HINT_RE, NON_CLOSE_BTN_RE, CLOSE_GLYPH_RE, ACTION_TID_RE, LABEL_HINT_RE, META_HINT_RE,
      CAT_BTW_RE, CAT_BTW_ICON_RE, CAT_BROWSER_RE, CAT_BROWSER_ICON_RE, CAT_DIFF_RE,
      CAT_DIFF_ICON_RE, CAT_TERM_RE, CAT_TERM_ICON_RE, CAT_DOC_RE, CAT_DOC_ICON_RE,
      CAT_PLUGIN_RE, CAT_PLUGIN_ICON_RE, VTABS_I18N,
      safe, isFn, clampNum, ga, ha, sa, ra, setAttrIfChanged, qs, qa, tagU, isEl, isOnFlag, clsOf,
      getCssVar, setCssVar, removeCssVar, parseStoredWidth, computeMaxExpandedWidth, markOwned,
      removeEl, normalizeLang, isPerfBlurFreezeMode, isReducedMotionActive, resolveToggleLabels,
      getOwnDomBus, createObserverAndEventManager, createVtabsEnvRuntime, createVtabsSingletonFacade,
      svgEl, svgRoot, ownedEl,
    });
  }

  if (typeof __vtabsInit === 'function') __vtabsInit(init);
  else if (typeof module === 'object' && module && module.exports) module.exports = init;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
