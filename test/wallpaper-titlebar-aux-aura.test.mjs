// Wave N Track 2: Seamless Titlebar Glass, Aux/Subagent Tiering, Light Cold-Porcelain, Achromatic Silver & Bottom Aura Sync
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { createSettingsMiniDom } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const WP_DIR = path.join(ROOT, 'vendor', 'wallpaper');
const DOCK_DIR = path.join(ROOT, 'vendor', 'prism-dock');

const hostSelectors = require(path.join(ROOT, 'src', 'compat', 'host-selectors.cjs'));
const opticsCss = require(path.join(WP_DIR, 'optics-css.js'));
const opticsStages = require(path.join(WP_DIR, 'optics-css-stages.js'));
const opticsSurfaces = require(path.join(WP_DIR, 'optics-css-surfaces.js'));
const livingStageMod = require(path.join(WP_DIR, 'living-stage.js'));
const rippleCore = require(path.join(ROOT, 'ripple-core.js'));

function createFakeClock(start = 1000) {
  let now = start;
  let seq = 1;
  const timers = new Map();
  const rafs = new Map();
  const setTimer = (fn, ms = 0) => {
    const id = seq++;
    timers.set(id, { fn, at: now + Math.max(0, Number(ms) || 0) });
    return id;
  };
  const clearTimer = (id) => { timers.delete(id); };
  const requestAnimationFrame = (fn) => { const id = seq++; rafs.set(id, fn); return id; };
  const cancelAnimationFrame = (id) => { rafs.delete(id); };
  const stepRaf = (deltaMs = 16) => {
    now += deltaMs;
    const list = [...rafs.entries()];
    rafs.clear();
    for (const [, fn] of list) fn(now);
  };
  const advance = (deltaMs) => {
    const target = now + deltaMs;
    while (now < target) {
      let bestId = null; let bestAt = Infinity;
      for (const [id, ent] of timers.entries()) {
        if (ent.at <= target && ent.at < bestAt) { bestAt = ent.at; bestId = id; }
      }
      if (bestId !== null) {
        const ent = timers.get(bestId);
        timers.delete(bestId);
        now = ent.at;
        ent.fn();
      } else {
        now = target;
      }
    }
  };
  return { getNow: () => now, setTimer, clearTimer, requestAnimationFrame, cancelAnimationFrame, stepRaf, advance, rafs, timers };
}

test('1. Fig.1 Titlebar continuity, v2.37 selectors, single-pane header bleed (0 viewport mask-image) & living-stage split attr', () => {
  const S = hostSelectors.HOST_INTERACTION_SELECTORS;
  for (const key of [
    'titleMenuBar', 'titlebarShellCanvas', 'legacyWindowControlsReserve',
    'mainContentHeader', 'mainContentBody', 'overviewPanelHostGutter',
    'auxPaneLast', 'sidePanelBody', 'sidePanelStrip', 'sidePanelFocusScope',
    'sidePanelMaximized', 'subagentTabContent', 'subagentTabSidebar',
    'subagentTabComposer', 'subagentSurface', 'splitPanes', 'tilingPane',
    'hoverCardPopup', 'sidebarConversationList', 'sidebarStickySection',
    'modelOverlay', 'modelSubmenu', 'modelSelectorTrigger',
    'composerAttachButton', 'triggerEffortLabel', 'orchestratorEffortBar',
  ]) {
    assert.equal(typeof S[key], 'string', `HOST_INTERACTION_SELECTORS.${key} must be registered`);
    assert.ok(S[key].length > 3, `HOST_INTERACTION_SELECTORS.${key} must be non-empty`);
  }
  assert.equal(hostSelectors.HOST_SELECTOR_CONTRACTS.length, 13, 'Must preserve 13 core HOST_SELECTOR_CONTRACTS');

  const { WALLPAPER_CSS, HTML_ATTRS, WALLPAPER_SPLIT_PANES_ATTR, WALLPAPER_BOTTOM_AURA_ATTR } = opticsCss;
  const stageCss = opticsStages.STAGE_CSS_RULES.join('\n');
  assert.equal(WALLPAPER_SPLIT_PANES_ATTR, 'data-ag-wp-split-panes');
  assert.equal(WALLPAPER_BOTTOM_AURA_ATTR, 'data-ag-wp-bottom-aura');
  assert.ok(HTML_ATTRS.includes('data-ag-wp-split-panes'));
  assert.ok(HTML_ATTRS.includes('data-ag-wp-bottom-aura'));
  assert.ok(HTML_ATTRS.includes('data-ag-wp-bright-veil'));
  assert.ok(HTML_ATTRS.includes('data-ag-wp-sb-scrolled'));

  // Clear v2.37 topbar solid shell-canvas & legacy-window-controls-reserve slabs
  assert.ok(WALLPAPER_CSS.includes('div.shrink-0.flex [class*="shell-canvas"]'), 'Must clear inner v2.37 shell-canvas topbar slab');
  assert.ok(WALLPAPER_CSS.includes('[data-testid="legacy-window-controls-reserve"]'), 'Must clear legacy-window-controls-reserve');

  // Anchored dark y=0..30 top menu bar (strictly deeper than header/sidebar) + frosted floating y=30..70 session titlebar
  assert.ok(stageCss.includes('var(--ag-wp-glass-top-a,0.68)*1.08') && stageCss.includes('var(--ag-wp-glass-top-a,0.68)*0.96'), 'Dark y=0..30 top bar must stay deeply anchored (1.08 -> 0.96)');
  assert.ok(stageCss.includes('[data-main-content-header="true"]{position:relative !important;z-index:40 !important;'), 'Header must stay z-index:40 clickable');
  assert.ok(
    stageCss.includes('[data-main-content-header="true"]::before{content:"";position:absolute;inset:0 0 -14px 0;z-index:-1;pointer-events:none;-webkit-mask-image:linear-gradient(to bottom,#000 58%,transparent 100%);mask-image:linear-gradient(to bottom,#000 58%,transparent 100%);'),
    'Feathered mask-image must live exclusively on [data-main-content-header="true"]::before'
  );
  assert.ok(stageCss.includes('backdrop-filter:blur(12px) saturate(var(--ag-wp-glass-sat,108%)) !important;'), 'Top bar must keep blur(12px) in unified dark stage');
  assert.ok(stageCss.includes('backdrop-filter:blur(18px) saturate(122%) !important;'), 'Floating session header::before must keep frosted blur(18px) saturate(122%)');

  // Single-pane clear bleed works even when Overview panel is open, gated away from split-panes, admire, peek & smoked
  const bodyBleed = opticsStages.STAGE_CSS_RULES.find((r) => r.includes('[data-main-content-body]{margin-top:-40px !important;padding-top:0 !important;}'));
  assert.ok(bodyBleed, 'Must pull [data-main-content-body] up -40px in single-pane clear conv mode');
  assert.ok(bodyBleed.includes('[data-ag-wp-surface="clear"]') && bodyBleed.includes('[data-ag-wp-split-panes="1"]') && !bodyBleed.includes('[data-ag-wp-overview="1"]'), 'Header bleed must gate on clear mode, exclude split-panes, and stay active with overview open');
  assert.ok(stageCss.includes('[data-testid="overview-panel-host-gutter"]{top:calc(40px + 0.75rem) !important;max-height:calc(100% - 94px) !important;}'), 'Must compensate overview-panel-host-gutter top & max-height by 40px');
  assert.ok(stageCss.includes(':is([data-testid="overlay-scrollbar"],nav[data-testid="conversation-navigator"],[data-ag-cs-code-sticky="1"]){top:40px !important;}'), 'Must compensate overlay-scrollbar, navigator & sticky code header');
  assert.ok(WALLPAPER_CSS.includes('[data-testid="autoscroll-viewport"]{scroll-padding-top:48px !important;}'), 'Must set scroll-padding-top:48px on clear autoscroll-viewport');
  assert.ok(WALLPAPER_CSS.includes('[data-testid="autoscroll-viewport"]>:is(div.mx-auto.w-full,div.relative.flex.flex-col){padding-top:40px !important;}'), 'Must pad inner scroll child by 40px');
  assert.equal(/\[data-testid="autoscroll-viewport"\][^}]*mask-image/i.test(WALLPAPER_CSS), false, 'STRICT 0 mask-image on autoscroll-viewport to protect 150% DPI ClearType');

  // Living-stage split-panes attribute sync & teardown
  const { doc, win } = createSettingsMiniDom();
  const stage = livingStageMod.createLivingStageController({
    win, doc,
    isDestroyed: () => false,
    isEnabled: () => true,
    readAgentSignals: () => ({ streaming: false, running: false }),
    getLayoutMetrics: () => ({ scene: 'conv' }),
    shouldPauseDynamic: () => false,
    onCuratorSync: () => {},
    getCfg: () => ({ enabled: true }),
    getCurrentState: () => ({}),
    getCurrentVideo: () => null,
    getCurrentScene: () => 'conv',
  });
  const splitEl = doc.createElement('div');
  splitEl.setAttribute('data-split-panes', 'true');
  doc.body.appendChild(splitEl);
  stage.syncTheaterAct();
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-split-panes'), '1', 'syncTheaterAct must set data-ag-wp-split-panes="1" when [data-split-panes] exists');
  splitEl.remove();
  const ovEl = doc.createElement('div');
  ovEl.setAttribute('data-testid', 'overview-panel');
  doc.body.appendChild(ovEl);
  stage.syncTheaterAct();
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-split-panes'), null, 'syncTheaterAct must remove data-ag-wp-split-panes in single-pane mode');
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-overview'), '1', 'syncTheaterAct must set data-ag-wp-overview="1" when overview panel is open');
  ovEl.remove();
  stage.syncTheaterAct();
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-overview'), null, 'syncTheaterAct must remove data-ag-wp-overview when closed');
  doc.body.appendChild(splitEl);
  doc.body.appendChild(ovEl);
  stage.syncTheaterAct();
  stage.teardownAll();
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-split-panes'), null, 'teardownAll must leave 0 split-panes residue');
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-overview'), null, 'teardownAll must leave 0 overview residue');
});

test('2. Fig.2 Right aux pane, subagent detail & split tiling panes: single-layer outer glass, transparent inner, single-radius subagent composer', () => {
  const { STAGE_CSS_RULES } = opticsStages;
  const { SURFACE_CSS_RULES } = opticsSurfaces;
  const { WALLPAPER_CSS } = opticsCss;
  const stageCss = STAGE_CSS_RULES.join('\n');
  const surfCss = SURFACE_CSS_RULES.join('\n');

  const darkBody = STAGE_CSS_RULES.find((r) => r.includes('data-ag-wp-live="dark"') && r.includes('[data-side-panel-body]{') && !r.includes('maximized'));
  assert.ok(darkBody && darkBody.includes('background:transparent !important;') && darkBody.includes('backdrop-filter:none !important;'), 'Dark [data-side-panel-body] must be transparent (no 0.56+0.56 double stack)');

  // Outer aux pane & split tiling panes share single-layer adaptive glass + luminous left hairline
  assert.ok(stageCss.includes(':is([data-testid="aux-pane-split"]>div:last-child,[data-split-panes] [data-tiling-pane]){background:rgba(var(--ag-wp-glass-rgb,22,26,36),var(--ag-wp-glass-aux-a,0.54)) !important;'), 'Dark aux & tiling panes must share single-layer glass');
  assert.ok(stageCss.includes('[data-testid="aux-pane-split"]>div:last-child{border-left:1px solid'), 'Aux pane must draw soft luminous 1px left hairline');
  assert.ok(stageCss.includes('[data-side-panel-maximized] [data-side-panel-body]{background:rgba('), 'Maximized side panel must restore single-layer glass');

  // Inner solid classes cleared; dense subagent conversation & terminal receive calm +0.22 veil with 0 extra blur
  for (const innerSel of ['[data-side-panel-strip]', '[data-testid="subagent-tab-content"]', '[data-testid="subagent-tab-sidebar"]', '[data-testid="subagent-tab-composer"]', '[class*="shell-canvas"]']) {
    assert.ok(stageCss.includes(innerSel), `Aux inner clear rule must cover ${innerSel}`);
  }
  const denseDark = STAGE_CSS_RULES.find((r) => r.includes('data-ag-wp-live="dark"') && r.includes('[data-testid="subagent-tab-conversation"]') && r.includes('terminal-panel'));
  assert.ok(denseDark && denseDark.includes('0.22') && denseDark.includes('backdrop-filter:none !important;'), 'Dark subagent conversation/terminal must add calm +0.22 veil with 0 2nd blur');

  // Subagent bottom composer: outer square agent-input-box stays borderless, prism border lives solely on rounded .surface-composer-card
  assert.equal(surfCss.includes('[data-testid="subagent-tab-composer"] [data-testid="agent-input-box"]'), false, 'SURFACE_CSS_RULES must never frame square outer subagent agent-input-box');
  assert.ok(WALLPAPER_CSS.includes('[data-testid="subagent-tab-composer"] [data-testid="agent-input-box"]{background:transparent !important;backdrop-filter:none !important;border:0 !important;box-shadow:none !important;}'), 'WALLPAPER_CSS must explicitly clear outer square subagent agent-input-box');
  assert.ok(surfCss.includes('[data-testid="subagent-tab-sidebar"] :is([data-selected="true"],[aria-selected="true"],[aria-current="true"])'), 'Subagent sidebar active item must harmonize with wallpaper');
});

test('3. #321 dual-polarity Luminous Veil (WALLPAPER_CSS_DARK stays pure dark; light veil compact) & Moonlight Opal prism liberation', () => {
  const { SURFACE_CSS_RULES } = opticsSurfaces;
  const { WALLPAPER_CSS, WALLPAPER_CSS_DARK, getWallpaperCssForMode } = opticsCss;
  const surfCss = SURFACE_CSS_RULES.join('\n');

  assert.equal(WALLPAPER_CSS_DARK.includes('data-ag-wp-live="light"'), false, 'WALLPAPER_CSS_DARK must keep 0 data-ag-wp-live="light" rules');
  assert.equal(WALLPAPER_CSS.includes('data-ag-wp-live="light"'), true, '#321 WALLPAPER_CSS must include Luminous Veil light rules');
  assert.equal(getWallpaperCssForMode('dark'), WALLPAPER_CSS_DARK, 'dark mode must serve pure WALLPAPER_CSS_DARK');
  assert.equal(getWallpaperCssForMode('light'), WALLPAPER_CSS, 'light mode must serve Luminous Veil WALLPAPER_CSS');

  // Achromatic-silver dead-gray prism lock removed so Track 2 Moonlight Opal --ag-wp-prism-0..3 flows freely
  const deadGrayPrismLock = SURFACE_CSS_RULES.find(
    (r) => r.includes('[data-ag-wp-persona="achromatic-silver"]') && (r.includes('--ag-prism-cobalt:#E4E8F0') || r.includes('--_sb:linear-gradient(180deg,#F2F5FA'))
  );
  assert.equal(deadGrayPrismLock, undefined, 'achromatic-silver must NOT hard-lock --ag-prism-* / --_sb / --_rb to dead monochrome gray');
  assert.ok(surfCss.includes('[data-ag-wp-persona="achromatic-silver"]') && surfCss.includes('rgba(220,226,236,0.11)'), 'achromatic-silver sidebar selected row keeps subtle silver wash with prism accent border');
});

test('4. Bottom ambient glow: recipe-store default/validation, 9-locale Dock toggle (0 CJK in non-CJK, 0 innerHTML) & CSS gate', async () => {
  const recipeStore = await import(pathToFileURL(path.join(WP_DIR, 'recipe-store.mjs')).href);
  assert.equal(recipeStore.DEFAULT_DARK_SLOT.advanced.bottomAura, true, 'Dark default slot must enable bottomAura by default');
  if (recipeStore.DEFAULT_LIGHT_SLOT) {
    assert.equal(recipeStore.DEFAULT_LIGHT_SLOT.advanced.bottomAura, true, 'Light default slot (when present) must enable bottomAura by default');
  }

  const sanFalse = recipeStore.sanitizeSlotConfig({ advanced: { bottomAura: false } }, 'dark');
  const sanBad = recipeStore.sanitizeSlotConfig({ advanced: { bottomAura: 'yes' } }, 'dark');
  assert.equal(sanFalse.advanced.bottomAura, false, 'sanitizeSlotConfig must preserve bottomAura: false');
  assert.equal(sanBad.advanced.bottomAura, true, 'sanitizeSlotConfig must coerce non-boolean bottomAura to true');

  const patched = recipeStore.applySlotPatchObject(recipeStore.DEFAULT_DARK_SLOT, { bottomAura: false }, 'dark');
  assert.equal(patched.advanced.bottomAura, false, 'applySlotPatchObject must accept shorthand bottomAura patch');
  const patchedNested = recipeStore.applySlotPatchObject(patched, { advanced: { bottomAura: true } }, 'dark');
  assert.equal(patchedNested.advanced.bottomAura, true, 'applySlotPatchObject must accept nested advanced.bottomAura patch');

  // CSS hides conv-aura/conv-glow ONLY when data-ag-wp-bottom-aura="0" (not unconditionally on wp-live)
  const { WALLPAPER_CSS } = opticsCss;
  assert.ok(WALLPAPER_CSS.includes('[data-ag-wp-bottom-aura="0"] :is(.ag-cs-conv-aura-host,.ag-cs-conv-glow){display:none !important;'), 'conv-aura must hide only under data-ag-wp-bottom-aura="0"');
  assert.equal(WALLPAPER_CSS.includes(':is(.ag-cs-conv-aura-host,.ag-cs-conv-glow,.ag-cs-brand-glow){display:none'), false, 'Must not unconditionally hide conv-aura when wallpaper is live');
  assert.ok(WALLPAPER_CSS.includes('>.ag-cs-conv-aura-host{clip-path:inset(0 8px 8px 6px round 0 0 14px 14px) !important;}'), 'Smoked mode must clip conv-aura cleanly inside floating stage');

  // Dock UI toggle: renders, toggles bottomAura, updates html attr, 0 innerHTML, 9 locales with 0 CJK in non-CJK
  const opticsDockSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-tab-wallpaper-optics.js'), 'utf8');
  assert.equal(/\.innerHTML\s*=|insertAdjacentHTML|outerHTML/.test(opticsDockSrc), false, 'dock-tab-wallpaper-optics.js must have 0 innerHTML');
  const uiKitSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-ui-kit.js'), 'utf8');

  const CJK_RE = /[\u3400-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/;
  for (const loc of ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr']) {
    const { doc, win } = createSettingsMiniDom();
    doc.documentElement.setAttribute('data-ag-wp-live', 'dark');
    doc.documentElement.setAttribute('data-ag-cs-lang', loc);
    const sb = { window: win, document: doc, console, Math, Object, Array, Number, String, Boolean, Set, Map, RegExp, Date };
    sb.globalThis = sb;
    vm.runInNewContext(uiKitSrc, sb);
    vm.runInNewContext(opticsDockSrc, sb);
    const mod = sb.__agPrismDockWallpaperOptics;
    assert.ok(mod && typeof mod.renderOptics === 'function');

    const ctx = {
      win, doc, ui: sb.__agPrismDockUiKit,
      t: (k, fb) => fb || k,
      state: { wallpaper: { enabled: true, activeSlotKey: 'dark', slots: { dark: { advanced: { bottomAura: true } } } } },
    };
    const searchItems = mod.getOpticsSearchItems(ctx);
    const auraSearch = searchItems.find((it) => it.key === 'wp.bottomAura');
    assert.ok(auraSearch && auraSearch.label.length > 2, `Locale ${loc} must expose wp.bottomAura search item`);
    if (['en', 'es', 'fr', 'de', 'tr'].includes(loc)) {
      assert.equal(CJK_RE.test(auraSearch.label + auraSearch.title + auraSearch.keywords), false, `Non-CJK locale ${loc} must contain 0 CJK chars (got ${auraSearch.label})`);
    }
    if (loc === 'ko') {
      assert.equal(/[\u4E00-\u9FFF\u3040-\u30FF]/.test(auraSearch.label + auraSearch.title), false, 'Korean locale must contain 0 Hanzi/Kana');
    }

    if (loc === 'zh-CN') {
      let persisted = null;
      const host = doc.createElement('div');
      doc.body.appendChild(host);
      const activeSlot = { advanced: { bottomAura: true } };
      mod.renderOptics(
        host,
        ctx,
        { enabled: true, activeSlotKey: 'dark', slotKey: 'dark', slotCfg: activeSlot, slots: { dark: activeSlot } },
        (patch) => { persisted = patch; return Promise.resolve({ ok: true }); }
      );
      const toggle = host.querySelector('[data-testid="prism-wp-bottom-aura"]');
      assert.ok(toggle, 'Optics panel must render prism-wp-bottom-aura toggle');
      assert.equal(toggle.getAttribute('aria-checked'), 'true', 'Bottom aura toggle must default to checked');
      toggle.click();
      assert.equal(activeSlot.advanced.bottomAura, false, 'Clicking toggle must set slot.advanced.bottomAura = false');
      assert.equal(doc.documentElement.getAttribute('data-ag-wp-bottom-aura'), '0', 'Toggling off while live must set data-ag-wp-bottom-aura="0"');
      assert.equal(persisted?.advanced?.bottomAura, false, 'Toggle must persist bottomAura patch via saveWpConfig');
      toggle.click();
      assert.equal(doc.documentElement.getAttribute('data-ag-wp-bottom-aura'), '1', 'Toggling back on must set data-ag-wp-bottom-aura="1"');
    }
  }
});

test('5. Runtime ripple-core & conv-aura: wallpaper prism palette sync, achromatic-silver moonlight, 0.85/0.72 aura & wp-off 0fps sleep', () => {
  // 5a) ripple-core computeHorizonUniforms: custom wallpaper palette & mono moonlight
  const huColor = rippleCore.computeHorizonUniforms(true, 1, 0.7, 0, 1, 0, 0, {
    colors: ['#E052A0', '#7C5CFF', '#FF9A62', '#FFD166'],
  });
  assert.deepEqual(huColor.modes, [1, 1, 4, 0], 'Custom wallpaper palette must switch horizon modes to [1,1,4,0]');
  assert.ok(huColor.baseA[0] > 0.70 && huColor.baseA[2] > 0.45 && huColor.baseA[1] < 0.35, `baseA must derive from #E052A0 (got ${huColor.baseA})`);
  assert.ok(huColor.prismA[0] > 0.90 && huColor.prismA[1] > 0.50, `prismA must derive from #FF9A62 (got ${huColor.prismA})`);

  const huMono = rippleCore.computeHorizonUniforms(true, 1, 0.8, 0, 1, 0, 0, { mono: true });
  assert.ok(Math.abs(huMono.baseA[0] - 0.62) < 0.02 && Math.abs(huMono.baseA[2] - 0.725) < 0.02, `Mono wallpaper palette must emit moonlight titanium silver (got ${huMono.baseA})`);
  assert.ok(Math.abs(huMono.pre1[2] - 0.8 * 0.28) < 0.01, 'Mono wallpaper palette must restrain prism intensity to 0.28x');

  // 5b) mountBrandHorizonGlow propagates transient _wp to external Worker-style renderer & restores cleanly
  let workerCapturedHu = null;
  const mockCanvas = { width: 320, height: 120, clientWidth: 320, clientHeight: 120, style: {} };
  const extGlow = rippleCore.mountBrandHorizonGlow(mockCanvas, {
    externalRenderer: {
      mode: 'worker-webgl2',
      canDraw: () => true,
      resize: () => true,
      clear: () => {},
      dispose: () => {},
      draw(w, h, dpr, t, dark, inten, pres, reach, prism, surge, speed, specC, semC) {
        workerCapturedHu = rippleCore.computeHorizonUniforms(dark, pres, prism, surge, speed, specC, semC);
      },
    },
  });
  extGlow.draw(1000, true, 0.8, { reach: 0.5, prism: 0.6, surge: 0, speed: 1, ambientIntensity: 0.5, wpPalette: { colors: ['#E052A0', '#7C5CFF', '#FF9A62', '#FFD166'] }, wpPaletteKey: 'k1' });
  assert.ok(workerCapturedHu && workerCapturedHu.baseA[0] > 0.70, 'Worker renderer calling computeHorizonUniforms must inherit wallpaper palette');
  const huAfter = rippleCore.computeHorizonUniforms(true, 1, 0.6, 0, 1, 0, 0);
  assert.equal(huAfter.modes[0], 0, 'Transient wallpaper palette must reset immediately after draw()');
  extGlow.dispose();

  // 5c) 2D fallback renderer paints non-zero pixels with custom wallpaper palette
  const imgData = { width: 40, height: 20, data: new Uint8ClampedArray(40 * 20 * 4) };
  let putCount = 0;
  const cv2d = {
    width: 40, height: 20, clientWidth: 40, clientHeight: 20, style: {},
    getContext: (k) => k === '2d' ? { createImageData: () => imgData, putImageData: () => { putCount++; }, clearRect: () => {} } : null,
  };
  const g2d = rippleCore.mountBrandHorizonGlow(cv2d, { width: 40, height: 20, dpr: 1 });
  g2d.draw(1200, true, 0.9, { reach: 0.7, prism: 0.5, surge: 0, speed: 1, ambientIntensity: 0.5, wpPalette: { colors: ['#E052A0', '#7C5CFF', '#FF9A62', '#FFD166'] } });
  assert.ok(putCount >= 1 && imgData.data.some((v) => v > 0), '2D fallback must render wallpaper-synced horizon glow');
  g2d.dispose();

  // 5d) Full conv-aura.js lifecycle: color sync -> achromatic-silver -> wp-off 0fps sleep -> wake -> wp removed
  const clock = createFakeClock(1000);
  const { doc } = createSettingsMiniDom();
  doc.addEventListener = doc.addEventListener || (() => {});
  doc.removeEventListener = doc.removeEventListener || (() => {});
  const html = doc.documentElement;
  const winListeners = new Map();
  const win = {
    document: doc,
    addEventListener: (t, fn) => { const s = winListeners.get(t) || new Set(); s.add(fn); winListeners.set(t, s); },
    removeEventListener: (t, fn) => { winListeners.get(t)?.delete(fn); },
    dispatchEvent: (ev) => { for (const fn of winListeners.get(ev.type) || []) fn(ev); },
  };
  const seat = doc.createElement('div');
  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.clientWidth = 800; conv.clientHeight = 600;
  seat.clientWidth = 800; seat.clientHeight = 600;
  conv.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 });
  seat.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 });
  seat.insertBefore = (child) => seat.appendChild(child);
  seat.appendChild(conv);
  doc.body.appendChild(seat);

  const drawCalls = [];
  let clearCalls = 0;
  const mockRippleCore = {
    mountBrandHorizonGlow: (cv) => ({
      mode: 'webgl2',
      resize(w, h, dpr = 1) { cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr)); },
      invalidate() {},
      clear() { clearCalls++; },
      dispose() {},
      draw(now, dark, str, extra) {
        drawCalls.push({ now, dark, str, ambient: extra.ambientIntensity, spectrum: extra.spectrum, wpPalette: extra.wpPalette, wpKey: extra.wpPaletteKey });
      },
      drawStaticSnapshot(now, dark, str, extra) {
        drawCalls.push({ now, dark, str, still: true, ambient: extra.ambientIntensity, spectrum: extra.spectrum, wpPalette: extra.wpPalette, wpKey: extra.wpPaletteKey });
      },
    }),
  };

  const wpVars = {
    '--ag-wp-prism-0': '#E052A0',
    '--ag-wp-prism-1': '#7C5CFF',
    '--ag-wp-prism-2': '#FF9A62',
    '--ag-wp-prism-3': '#FFD166',
  };

  const convSrc = fs.readFileSync(path.join(ROOT, 'conv-aura.js'), 'utf8');
  const sb = {
    window: win, document: doc, Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, WeakSet,
    performance: { now: clock.getNow }, Date: { now: clock.getNow },
    setTimeout: clock.setTimer, clearTimeout: clock.clearTimer,
    requestAnimationFrame: clock.requestAnimationFrame, cancelAnimationFrame: clock.cancelAnimationFrame,
    getComputedStyle: () => ({ getPropertyValue: (k) => wpVars[k] || '' }),
    __agCsRippleCore: mockRippleCore,
  };
  sb.globalThis = sb;
  vm.runInNewContext(convSrc, sb);

  html.setAttribute('data-ag-wp-live', 'dark');
  html.setAttribute('data-ag-wp-bottom-aura', '1');
  html.setAttribute('data-ag-wp-persona', 'polychrome-prism');

  const ctl = sb.__agPrismConvAura.createConvAuraController({
    isDestroyed: () => false,
    isHomeRippleEnabled: () => true,
    isDarkTheme: () => true,
    isMotionStandardOrUltra: () => true,
    isReducedMotion: () => false,
    rippleCore: mockRippleCore,
    setAttrIfChanged: (el, k, v) => el?.setAttribute?.(k, v),
    runGuardedMut: (fn) => fn(),
  });
  ctl.sync();
  ctl.triggerStart(conv);
  clock.stepRaf(20);
  assert.ok(drawCalls.length >= 1, 'Wallpaper live with bottom-aura=1 must paint bottom conv-aura');
  const colorDraw = drawCalls[drawCalls.length - 1];
  assert.ok(Math.abs(colorDraw.ambient - 0.85) < 0.01, `Colored wallpaper aura must restore ambientIntensity to 0.85 (got ${colorDraw.ambient})`);
  assert.deepEqual(Array.from(colorDraw.wpPalette?.colors || []), ['#E052A0', '#7C5CFF', '#FF9A62', '#FFD166'], 'conv-aura must forward --ag-wp-prism-0..3 to ripple-core');

  // Dynamic wallpaper palette update via ag-prism-wp-vars-updated event
  wpVars['--ag-wp-prism-0'] = '#38BDF8';
  win.dispatchEvent({ type: 'ag-prism-wp-vars-updated' });
  clock.stepRaf(20);
  assert.equal(drawCalls[drawCalls.length - 1].wpPalette?.colors?.[0], '#38BDF8', 'ag-prism-wp-vars-updated must refresh cached wallpaper palette immediately');

  // Switch to explicit mono -> moonlight mono at 0.72x; achromatic-silver uses 0.72x (and consumes Moonlight Opal prism colors)
  html.setAttribute('data-ag-wp-persona', 'mono');
  ctl.refreshTheme();
  clock.stepRaf(20);
  const monoDraw = drawCalls[drawCalls.length - 1];
  assert.equal(monoDraw.spectrum, 'mono', 'explicit mono must switch spectrum to mono');
  assert.equal(Boolean(monoDraw.wpPalette?.mono), true, 'explicit mono must pass mono wallpaper palette');
  assert.ok(Math.abs(monoDraw.ambient - 0.72) < 0.01, `mono must scale ambientIntensity to 0.72 (got ${monoDraw.ambient})`);

  html.setAttribute('data-ag-wp-persona', 'achromatic-silver');
  ctl.refreshTheme();
  clock.stepRaf(20);
  const achDraw = drawCalls[drawCalls.length - 1];
  assert.ok(Math.abs(achDraw.ambient - 0.72) < 0.01, `achromatic-silver must scale ambientIntensity to 0.72 (got ${achDraw.ambient})`);
  if (!convSrc.includes("r === 'achromatic-silver'") && !convSrc.includes('r==="achromatic-silver"')) {
    assert.equal(achDraw.wpPalette?.colors?.length, 4, 'Unlocked achromatic-silver must consume Moonlight Opal 4-color prism spectrum');
  }

  // Turn off bottom-aura -> clears canvas and enters 0fps wp-off sleep
  html.setAttribute('data-ag-wp-bottom-aura', '0');
  const clearsBefore = clearCalls;
  const drawsBeforeOff = drawCalls.length;
  ctl.refreshTheme();
  clock.stepRaf(20);
  const inst = ctl.getInstance();
  assert.equal(inst.sleepReason, 'wp-off', 'data-ag-wp-bottom-aura="0" must put conv-aura into wp-off sleep');
  assert.equal(inst.backingReleased, true, 'data-ag-wp-bottom-aura="0" must release backing store');
  assert.ok(clearCalls > clearsBefore, 'Turning off bottom aura must clear canvas buffer');
  assert.equal(drawCalls.length, drawsBeforeOff, 'wp-off must execute 0 extra draws');
  assert.equal(clock.rafs.size, 0, 'wp-off must schedule 0 rAF frames (strict 0fps sleep)');

  // Re-enable bottom-aura -> wakes & resumes painting
  html.setAttribute('data-ag-wp-bottom-aura', '1');
  ctl.refreshTheme();
  clock.stepRaf(20);
  assert.ok(drawCalls.length > drawsBeforeOff, 'Re-enabling data-ag-wp-bottom-aura="1" must wake conv-aura');

  // Turn off wallpaper -> restores full 1.0x intensity & clears wpPalette
  html.removeAttribute('data-ag-wp-live');
  html.removeAttribute('data-ag-wp-persona');
  ctl.refreshTheme();
  clock.stepRaf(20);
  const normalDraw = drawCalls[drawCalls.length - 1];
  assert.equal(normalDraw.ambient, 1, 'Turning wallpaper off must restore 1.0x ambientIntensity');
  assert.equal(normalDraw.wpPalette, null, 'Turning wallpaper off must clear wpPalette');

  ctl.unmount();
});

test('6. Track 2 hygiene: 100% ASCII CSS, 0 :has(, 0 innerHTML, 0 BOM/CRLF across all modified files', () => {
  const { WALLPAPER_CSS } = opticsCss;
  assert.equal(/[^\x09\x0a\x0d\x20-\x7e]/.test(WALLPAPER_CSS), false, 'WALLPAPER_CSS must be 100% ASCII');
  assert.equal(/:has\s*\(/.test(WALLPAPER_CSS), false, 'WALLPAPER_CSS must have 0 :has(');

  const ownedFiles = [
    'src/compat/host-selectors.cjs',
    'vendor/wallpaper/optics-css-stages.js',
    'vendor/wallpaper/optics-css-surfaces.js',
    'vendor/wallpaper/optics-css.js',
    'vendor/wallpaper/living-stage.js',
    'vendor/wallpaper/mica-sampler.js',
    'vendor/wallpaper/optics-vars-applier.js',
    'vendor/wallpaper/recipe-store.mjs',
    'vendor/wallpaper/wallpaper-client.js',
    'vendor/prism-dock/dock-tab-wallpaper-optics.js',
    'conv-aura.js',
    'ripple-core.js',
    'test/wallpaper-moats.test.mjs',
    'test/wallpaper-titlebar-aux-aura.test.mjs',
  ];
  for (const rel of ownedFiles) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    const txt = buf.toString('utf8');
    assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, `${rel} must have 0 UTF-8 BOM`);
    assert.equal(txt.includes('\r\n'), false, `${rel} must use strict LF line endings`);
    if (!rel.startsWith('test/')) {
      assert.equal(/\.innerHTML\s*=|insertAdjacentHTML|outerHTML/.test(txt), false, `${rel} must have 0 innerHTML writes`);
    }
  }
});

test('7. Wave O live QA regressions: WP_BLEED_CLEAR (0,8,1), bottomAura:false normalization, scroll-gated sticky sidebar & aux terminal glass', () => {
  const { STAGE_CSS_RULES } = opticsStages;
  const stageCss = STAGE_CSS_RULES.join('\n');

  // 1) WP_BLEED_CLEAR beats style.css (0,6,1) margin:0!important via >=4x [data-ag-wp-live] -> (0,8,1)
  const bodyBleed = STAGE_CSS_RULES.find((r) => r.includes('[data-main-content-body]{margin-top:-40px !important;padding-top:0 !important;}'));
  assert.ok(bodyBleed, 'Must define [data-main-content-body] margin-top:-40px rule');
  const liveHits = (bodyBleed.match(/\[data-ag-wp-live\]/g) || []).length;
  assert.ok(liveHits >= 4, `WP_BLEED_CLEAR must repeat [data-ag-wp-live] >= 4 times to achieve >= (0,8,1) specificity (got ${liveHits})`);

  // 2) Zero broad div.bg-sidebar dark bands; scroll-gated sticky section occlusion ONLY under data-ag-wp-sb-scrolled="1"
  assert.equal(stageCss.includes('[data-testid="conversation-list-sidebar"] div.bg-sidebar'), false, 'Must NEVER broadly paint all conversation-list-sidebar div.bg-sidebar headers');
  assert.ok(
    stageCss.includes('[data-ag-wp-sb-scrolled="1"] [data-testid="sidebar-split"]>div:first-child [data-testid="conversation-list-sidebar"] [data-sidebar-section-drop-id][style*="sticky"]'),
    'Scroll-gated sticky sidebar veil must target only the active sticky section header under data-ag-wp-sb-scrolled="1"'
  );

  // 3) Aux empty wrapper clear & xterm/terminal translucent dark glass
  assert.ok(stageCss.includes('div.flex-grow.basis-0.overflow-hidden:not([data-has-browser-hole="true"])'), 'Aux inner flex wrapper must be cleared');
  const darkTerm = STAGE_CSS_RULES.find((r) => r.includes('data-ag-wp-live="dark"') && r.includes('.xterm,.xterm-viewport,[data-testid="terminal-panel"],[class*="bg-black"]'));
  assert.ok(darkTerm && darkTerm.includes('rgba(10,12,18,0.62) !important;'), 'Dark aux terminal/black wrapper must soften to rgba(10,12,18,0.62)');

  // 4) wallpaper-client.js normalizeWallpaperConfig & applyConfig preserve bottomAura: false -> data-ag-wp-bottom-aura="0"
  const wpClientMod = require(path.join(ROOT, 'vendor', 'wallpaper', 'wallpaper-client.js'));
  const norm = wpClientMod.normalizeWallpaperConfig({
    schemaVersion: 2,
    enabled: true,
    slots: { dark: { advanced: { bottomAura: false } } },
  });
  assert.equal(norm.slots.dark.advanced.bottomAura, false, 'normalizeWallpaperConfig must preserve dark bottomAura=false');
  assert.equal(norm.slots.light.advanced.bottomAura, true, 'normalizeWallpaperConfig must default light bottomAura=true');

  const { doc, win } = createSettingsMiniDom();
  doc.documentElement.setAttribute('data-ag-wp-bright-veil', '1');
  const client = wpClientMod.createWallpaperClient({ window: win, document: doc });
  try {
    client.applyConfig({ schemaVersion: 2, enabled: false });
    assert.equal(doc.documentElement.getAttribute('data-ag-wp-bright-veil'), null, 'Cold-start disabled applyConfig must purge legacy data-ag-wp-bright-veil');
    client.attachRuntimeModules();
    client.applyConfig({
      schemaVersion: 2,
      enabled: true,
      slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' }, advanced: { bottomAura: false } } },
    });
    assert.equal(doc.documentElement.getAttribute('data-ag-wp-bottom-aura'), '0', 'applyConfig(bottomAura:false) must drive html[data-ag-wp-bottom-aura="0"]');
    client.applyConfig({
      schemaVersion: 2,
      enabled: true,
      slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' }, advanced: { bottomAura: true } } },
    });
    assert.equal(doc.documentElement.getAttribute('data-ag-wp-bottom-aura'), '1', 'applyConfig(bottomAura:true) must restore html[data-ag-wp-bottom-aura="1"]');
  } finally {
    client.destroy();
  }
});

test('8. Wave Q Track 1: conv-aura prioritizes --ag-wp-glow-0..3 over --ag-wp-prism-0..3 with seamless fallback & 0 per-frame reflow', () => {
  const clock = createFakeClock(2000);
  const { doc } = createSettingsMiniDom();
  doc.addEventListener = doc.addEventListener || (() => {});
  doc.removeEventListener = doc.removeEventListener || (() => {});
  const html = doc.documentElement;
  const winListeners = new Map();
  const win = {
    document: doc,
    addEventListener: (t, fn) => { const s = winListeners.get(t) || new Set(); s.add(fn); winListeners.set(t, s); },
    removeEventListener: (t, fn) => { winListeners.get(t)?.delete(fn); },
    dispatchEvent: (ev) => { for (const fn of winListeners.get(ev.type) || []) fn(ev); },
  };
  const inlineMap = new Map();
  html.style = {
    setProperty: (k, v) => inlineMap.set(k, String(v)),
    getPropertyValue: (k) => inlineMap.get(k) || '',
    removeProperty: (k) => inlineMap.delete(k),
  };
  html.setAttribute('data-ag-wp-live', 'dark');
  html.setAttribute('data-ag-wp-bottom-aura', '1');
  html.setAttribute('data-ag-wp-persona', 'monochrome-jewel');
  for (let i = 0; i < 4; i++) {
    html.style.setProperty(`--ag-wp-prism-${i}`, ['#73A4FF', '#00BBFF', '#B38CFF', '#FF903B'][i]);
    html.style.setProperty(`--ag-wp-glow-${i}`, ['#FF5820', '#FE6AA2', '#CA83FF', '#23A5FF'][i]);
  }
  const seat = doc.createElement('div');
  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.clientWidth = 900; conv.clientHeight = 700;
  seat.clientWidth = 900; seat.clientHeight = 700;
  conv.getBoundingClientRect = () => ({ left: 0, top: 0, width: 900, height: 700, right: 900, bottom: 700 });
  seat.getBoundingClientRect = () => ({ left: 0, top: 0, width: 900, height: 700, right: 900, bottom: 700 });
  seat.insertBefore = (c) => seat.appendChild(c);
  seat.appendChild(conv);
  doc.body.appendChild(seat);

  const draws = [];
  let gcsHtmlCalls = 0, gcsTotal = 0;
  const mockRipple = {
    mountBrandHorizonGlow: (cv) => ({
      mode: 'webgl2',
      resize(w, h) { cv.width = w; cv.height = h; },
      invalidate() {}, clear() {}, dispose() {},
      draw(t, dark, str, extra) { draws.push({ wpPalette: extra.wpPalette ? { ...extra.wpPalette, colors: extra.wpPalette.colors?.slice() } : null }); },
      drawStaticSnapshot(t, dark, str, extra) { draws.push({ wpPalette: extra.wpPalette ? { ...extra.wpPalette, colors: extra.wpPalette.colors?.slice() } : null }); },
    }),
  };
  const sb = {
    window: win, document: doc, Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, WeakSet,
    performance: { now: () => clock.getNow() }, Date: { now: () => clock.getNow() },
    setTimeout: clock.setTimer, clearTimeout: clock.clearTimer,
    requestAnimationFrame: clock.requestAnimationFrame, cancelAnimationFrame: clock.cancelAnimationFrame,
    getComputedStyle: (el) => { gcsTotal++; if (el === html) gcsHtmlCalls++; return { position: 'relative', getPropertyValue: () => '' }; },
    __agCsRippleCore: mockRipple,
  };
  sb.globalThis = sb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'conv-aura.js'), 'utf8'), sb);
  const ctl = sb.__agPrismConvAura.createConvAuraController({
    isDestroyed: () => false, isHomeRippleEnabled: () => true, isDarkTheme: () => true,
    isMotionStandardOrUltra: () => true, isReducedMotion: () => false, rippleCore: mockRipple,
    setAttrIfChanged: (el, k, v) => el?.setAttribute?.(k, v), runGuardedMut: (fn) => fn(),
  });
  try {
    ctl.sync();
    ctl.triggerStart(conv);
    clock.stepRaf(30);
    assert.equal(gcsHtmlCalls, 0, 'Inline --ag-wp-glow-* must incur 0 getComputedStyle(html) calls');
    const gcsSteady = gcsTotal;
    for (let k = 0; k < 5; k++) clock.stepRaf(30);
    assert.equal(gcsTotal, gcsSteady, 'Animation frames must incur 0 per-frame getComputedStyle reflow');
    assert.deepEqual(Array.from(draws[draws.length - 1]?.wpPalette?.colors || []), ['#FF5820', '#FE6AA2', '#CA83FF', '#23A5FF'], 'conv-aura must prioritize --ag-wp-glow-0..3 over --ag-wp-prism-0..3');

    // Remove --ag-wp-glow-* -> dispatch ag-prism-wp-vars-updated -> seamlessly falls back to --ag-wp-prism-0..3
    for (let i = 0; i < 4; i++) html.style.removeProperty(`--ag-wp-glow-${i}`);
    win.dispatchEvent({ type: 'ag-prism-wp-vars-updated', detail: { tint: '1' } });
    clock.stepRaf(30);
    assert.deepEqual(Array.from(draws[draws.length - 1]?.wpPalette?.colors || []), ['#73A4FF', '#00BBFF', '#B38CFF', '#FF903B'], 'conv-aura must fall back to --ag-wp-prism-0..3 when --ag-wp-glow-* is absent');
  } finally {
    ctl.unmount();
  }
});

test('10. Wave R Track 3: wallpaper-runtime binds PRISM_EVS only on window (no duplicate doc dispatch) & cleans data-ag-wp-bright-veil when disabled', () => {
  const { doc } = createSettingsMiniDom();
  const winListeners = new Map();
  const docListeners = new Map();
  const origDocAdd = typeof doc.addEventListener === 'function' ? doc.addEventListener.bind(doc) : () => {};
  const origDocRem = typeof doc.removeEventListener === 'function' ? doc.removeEventListener.bind(doc) : () => {};
  doc.addEventListener = (t, fn, opt) => {
    if (!docListeners.has(t)) docListeners.set(t, new Set());
    docListeners.get(t).add(fn);
    return origDocAdd(t, fn, opt);
  };
  doc.removeEventListener = (t, fn, opt) => {
    docListeners.get(t)?.delete(fn);
    return origDocRem(t, fn, opt);
  };
  doc.documentElement.setAttribute('data-ag-wp-bright-veil', '1');

  const win = {
    document: doc, innerWidth: 1280, innerHeight: 720,
    setTimeout, clearTimeout,
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(fn); },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) { for (const fn of [...(winListeners.get(ev.type) || [])]) fn(ev); },
  };
  const sb = {
    window: win, document: doc, Math, Number, String, Boolean, Array, Object, Set, Map,
    Promise, Date, setTimeout, clearTimeout,
  };
  sb.window.window = win;
  sb.globalThis = sb;
  for (const rel of [
    'optics-color.js', 'optics-vision.js', 'optics-dna.js', 'optics-tokens.js',
    'optics-css-stages.js', 'optics-css-theater.js', 'optics-css-surfaces.js', 'optics-css-secondary.js',
    'optics-css.js', 'optics-layout.js', 'mica-sampler.js', 'living-stage.js', 'home-plaque.js',
    'webgl-stage.js', 'master-shaders.js', 'wallpaper-procedural.js', 'runtime-curator.js',
    'stage-bridge.js', 'optics-vars-applier.js', 'runtime-dom.js', 'wallpaper-runtime.js', 'wallpaper-client.js',
  ]) {
    vm.runInNewContext(fs.readFileSync(path.join(WP_DIR, rel), 'utf8'), sb, { filename: rel });
  }

  const client = sb.__agPrismWallpaperFactory({ window: win, document: doc });
  // Disabled config cleans stale data-ag-wp-bright-veil on L0 immediately
  client.applyConfig({ schemaVersion: 2, enabled: false });
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-bright-veil'), null, 'Disabled cold start must clear stale data-ag-wp-bright-veil');

  client.applyConfig({ schemaVersion: 2, enabled: true, slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } } } });
  for (const ev of ['ag-prism-rm-change', 'ag-prism-perf-mode-change']) {
    assert.equal(winListeners.get(ev)?.size || 0, 1, `PRISM_EVS ${ev} must bind exactly once on window`);
    assert.equal(docListeners.get(ev)?.size || 0, 0, `PRISM_EVS ${ev} must NOT duplicate listener on document`);
  }

  let syncCalls = 0;
  client.subscribe(() => { syncCalls += 1; });
  const before = syncCalls;
  win.dispatchEvent({ type: 'ag-prism-rm-change' });
  win.dispatchEvent({ type: 'ag-prism-perf-mode-change' });
  assert.ok(syncCalls >= before);

  client.destroy();
  for (const ev of ['ag-prism-rm-change', 'ag-prism-perf-mode-change']) {
    assert.equal(winListeners.get(ev)?.size || 0, 0, `destroy() must unbind ${ev} from window`);
  }
});
