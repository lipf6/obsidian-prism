// Wave O Track 3: Unified Dark Cinema CSS Slim-down, Sidebar 3 Black-Block Cure, Model Selector Chrome Fusion,
// Subagent Single-Radius Composer, Zero :is(...::before/after) & Zero HITL Rim Trigger Regression Suite
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { assertCssHygiene, assertFileHygiene, createSettingsMiniDom } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const WP_DIR = path.join(ROOT, 'vendor', 'wallpaper');

const opticsCss = require(path.join(WP_DIR, 'optics-css.js'));
const opticsStages = require(path.join(WP_DIR, 'optics-css-stages.js'));
const opticsSurfaces = require(path.join(WP_DIR, 'optics-css-surfaces.js'));
const opticsSecondary = require(path.join(WP_DIR, 'optics-css-secondary.js'));
const livingStageMod = require(path.join(WP_DIR, 'living-stage.js'));
const hostSelectors = require(path.join(ROOT, 'src', 'compat', 'host-selectors.cjs'));

function findPseudoElementsInsideIs(cssText) {
  const violations = [];
  for (const rawLine of String(cssText || '').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('@')) continue;
    const sel = line.split('{')[0];
    let idx = 0;
    while ((idx = sel.indexOf(':is(', idx)) >= 0) {
      let depth = 1;
      let j = idx + 4;
      while (j < sel.length && depth > 0) {
        if (sel[j] === '(') depth += 1;
        else if (sel[j] === ')') depth -= 1;
        j += 1;
      }
      const inner = sel.slice(idx + 4, j - 1);
      if (/::(?:before|after)\b/.test(inner)) {
        violations.push(sel);
        break;
      }
      idx = j;
    }
  }
  return violations;
}

test('1. Unified dark cinema CSS purge: 0 light rules, WALLPAPER_CSS < 94 KB, 0 bright-veil dark slab & Moonlight Opal unlock', () => {
  const { WALLPAPER_CSS, WALLPAPER_CSS_DARK, WALLPAPER_CSS_LIGHT, splitRulesByPolarity, getWallpaperCssForMode, HTML_ATTRS } = opticsCss;
  const { STAGE_CSS_RULES } = opticsStages;
  const { SURFACE_CSS_RULES } = opticsSurfaces;
  const { SECONDARY_CSS_RULES } = opticsSecondary;

  const bytes = Buffer.byteLength(WALLPAPER_CSS, 'utf8');
  const darkBytes = Buffer.byteLength(WALLPAPER_CSS_DARK, 'utf8');
  assert.ok(bytes < 94 * 1024, `WALLPAPER_CSS (${bytes} B) must stay below 94 KiB even with #321 Luminous Veil`);
  assert.ok(bytes >= 85000 && bytes <= 94000, `WALLPAPER_CSS (${bytes} B) must sit in [85000, 94000] B target band`);
  assert.ok(bytes - darkBytes > 0 && bytes - darkBytes <= 2560, `Light Luminous Veil CSS delta (${bytes - darkBytes} B) must stay <= 2.5 KB`);
  assert.equal(WALLPAPER_CSS_LIGHT, undefined, 'WALLPAPER_CSS_LIGHT dead alias must stay removed');
  assert.equal(splitRulesByPolarity, undefined, 'splitRulesByPolarity dead helper must stay removed');
  assert.equal(getWallpaperCssForMode('dark'), WALLPAPER_CSS_DARK);
  assert.equal(getWallpaperCssForMode('light'), WALLPAPER_CSS);

  // Dark CSS bundle keeps strictly zero light-polarity wallpaper rules (zero dark regression)
  assert.equal(WALLPAPER_CSS_DARK.includes('data-ag-wp-live="light"'), false, 'WALLPAPER_CSS_DARK must contain 0 data-ag-wp-live="light" rules');
  assert.equal(WALLPAPER_CSS_DARK.includes('data-ag-cs-theme="light"'), false, 'WALLPAPER_CSS_DARK must contain 0 data-ag-cs-theme="light" rules');
  assert.equal(WALLPAPER_CSS.includes('data-ag-cs-theme="light"'), false, 'WALLPAPER_CSS must gate light veil purely on data-ag-wp-live="light"');

  // Wave P: bright-veil solid dark slab & 12px blur fully removed; HTML_ATTRS retains attr only for legacy-window cleanup
  assert.ok(HTML_ATTRS.includes('data-ag-wp-bright-veil'), 'HTML_ATTRS keeps data-ag-wp-bright-veil for legacy-window teardown cleanup');
  const brightRules = STAGE_CSS_RULES.filter((r) => r.includes('data-ag-wp-bright-veil'));
  assert.equal(brightRules.length, 0, 'STAGE_CSS_RULES must contain 0 bright-veil solid dark veil rules (100% clear feather cloud)');
  assert.equal(
    STAGE_CSS_RULES.some((r) => r.includes('[data-ag-cs-conv-seat="1"]::before') && r.includes('blur(12px)')),
    false,
    'Clear conversation stage ::before must never apply blur(12px) dark slab'
  );

  // Moonlight Opal unlock: achromatic-silver / WP_MONO must never hard-lock --ag-prism-* / --_sb / --_rb to monochrome gray
  const monoPrismLock = SURFACE_CSS_RULES.find(
    (r) => r.includes('achromatic-silver') && (/--ag-prism-cobalt:\s*#/.test(r) || /--_sb:/.test(r) || /--_rb:/.test(r))
  );
  assert.equal(monoPrismLock, undefined, 'achromatic-silver must NOT hard-lock --ag-prism-*/--_sb/--_rb to dead gray');
});

test('2. Zero CSS Selectors L4 :is(...::before/after) traps & sidebar hover action frosted micro-capsule', () => {
  const { WALLPAPER_CSS } = opticsCss;
  const violations = findPseudoElementsInsideIs(WALLPAPER_CSS);
  assert.deepEqual(violations, [], `WALLPAPER_CSS must contain 0 :is(...::before/after) Blink-dropped rules, found: ${violations.join('\n')}`);

  // Top-level .agy-row-actions::before & .agy-row-shortcut-badge::before purge rules (outside :is)
  const purgeRule = WALLPAPER_CSS.split('\n').find(
    (r) => r.includes('.agy-row-actions::before') && r.includes('.agy-row-shortcut-badge::before')
  );
  assert.ok(purgeRule, 'Must declare top-level .agy-row-actions::before and .agy-row-shortcut-badge::before purge rule');
  assert.ok(
    purgeRule.includes('content:none !important;') &&
    purgeRule.includes('display:none !important;') &&
    purgeRule.includes('-webkit-mask-image:none !important;') &&
    purgeRule.includes('mask-image:none !important;'),
    'Hover action ::before purge must clear content, display, and both mask-image properties'
  );

  // Frosted smoked micro-capsule for .agy-row-actions + hover button polish + eco fallback
  const actionsRule = WALLPAPER_CSS.split('\n').find(
    (r) => r.includes('.agy-row-actions{') && r.includes('backdrop-filter:blur(10px)')
  );
  assert.ok(actionsRule, '.agy-row-actions must render as a lightweight blur(10px) frosted smoked micro-capsule');
  assert.ok(WALLPAPER_CSS.includes('.agy-row-actions button:hover{'), '.agy-row-actions button:hover must highlight cleanly');
  assert.ok(
    WALLPAPER_CSS.split('\n').some((r) => r.includes('data-ag-cs-perf-mode="performance"') && r.includes('.agy-row-actions') && r.includes('backdrop-filter:none !important;')),
    '.agy-row-actions must disable backdrop-filter in eco mode'
  );
});

test('3. Sidebar 6 black bands eradicated: 0 broad div.bg-sidebar & runtime scroll-gated sticky veil (living-stage.js)', () => {
  const { WALLPAPER_CSS, HTML_ATTRS } = opticsCss;
  const { STAGE_CSS_RULES } = opticsStages;
  assert.ok(HTML_ATTRS.includes('data-ag-wp-sb-scrolled'), 'HTML_ATTRS must register data-ag-wp-sb-scrolled');
  assert.equal(
    WALLPAPER_CSS.includes('[data-testid="conversation-list-sidebar"] div.bg-sidebar'),
    false,
    'WALLPAPER_CSS must contain 0 broad [data-testid="conversation-list-sidebar"] div.bg-sidebar black-band rules'
  );
  const stickyRule = STAGE_CSS_RULES.find(
    (r) => r.includes('[data-ag-wp-sb-scrolled="1"]') && r.includes('[data-sidebar-section-drop-id][style*="sticky"]') && r.includes('backdrop-filter:blur(14px)')
  );
  assert.ok(stickyRule, 'STAGE_CSS_RULES must softly veil ONLY the active sticky section header when data-ag-wp-sb-scrolled="1"');

  // Runtime scroll lifecycle test via living-stage.js
  const { doc, win } = createSettingsMiniDom();
  const docListeners = new Map();
  doc.addEventListener = (t, fn) => {
    if (!docListeners.has(t)) docListeners.set(t, new Set());
    docListeners.get(t).add(fn);
  };
  doc.removeEventListener = (t, fn) => { docListeners.get(t)?.delete(fn); };
  doc.dispatchEvent = (ev) => {
    for (const fn of [...(docListeners.get(ev.type) || [])]) fn(ev);
  };
  let enabled = true;
  const sbList = doc.createElement('div');
  sbList.setAttribute('data-testid', 'conversation-list-sidebar');
  sbList.scrollTop = 0;
  const nestedScroller = doc.createElement('div');
  nestedScroller.scrollTop = 0;
  sbList.appendChild(nestedScroller);
  doc.body.appendChild(sbList);

  const stage = livingStageMod.createLivingStageController({
    win, doc,
    markNoTrOwned: (el) => el,
    isDestroyed: () => false,
    isEnabled: () => enabled,
    isBrowserHoleActive: () => false,
    shouldPauseDynamic: () => false,
    getActiveSlot: () => ({ vibe: 'ambient' }),
    getThemeProfile: () => ({ isLight: false }),
    getLayoutMetrics: () => ({ scene: 'conv' }),
    getMediaEl: () => null,
    getMediaTag: () => '',
    getRenderMode: () => 'image',
    readAgentSignals: () => ({ phase: 'idle' }),
    onCuratorSync: () => {},
  });

  // Static at scrollTop = 0 and scrollTop = 2 -> 0 black bars (attr absent)
  stage.syncTheaterAct();
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-sb-scrolled'), null, 'scrollTop=0 must not set data-ag-wp-sb-scrolled');
  sbList.scrollTop = 2;
  sbList.dispatchEvent({ type: 'scroll', target: sbList });
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-sb-scrolled'), null, 'scrollTop=2 must not set data-ag-wp-sb-scrolled');

  // Scrolled past threshold (> 2) -> sets data-ag-wp-sb-scrolled="1"
  sbList.scrollTop = 36;
  sbList.dispatchEvent({ type: 'scroll', target: sbList });
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-sb-scrolled'), '1', 'scrollTop>2 must set data-ag-wp-sb-scrolled="1"');
  assert.equal(stage.getStatus().sbScrolled, true);

  // Scrolled back to 0 -> immediately clears attr
  sbList.scrollTop = 0;
  sbList.dispatchEvent({ type: 'scroll', target: sbList });
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-sb-scrolled'), null, 'Returning to scrollTop=0 must clear data-ag-wp-sb-scrolled');

  // Nested scrollable container inside conversation-list-sidebar via doc capture listener
  nestedScroller.scrollTop = 24;
  doc.dispatchEvent({ type: 'scroll', target: nestedScroller });
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-sb-scrolled'), '1', 'Nested sidebar viewport scroll must set data-ag-wp-sb-scrolled="1"');

  // Disabling wallpaper or teardown clears attr with 0 residue
  enabled = false;
  stage.syncTheaterAct();
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-sb-scrolled'), null, 'Disabling wallpaper must clear data-ag-wp-sb-scrolled');
  enabled = true;
  sbList.scrollTop = 18;
  stage.syncTheaterAct();
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-sb-scrolled'), '1');
  stage.teardownAll();
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-sb-scrolled'), null, 'teardownAll must leave 0 data-ag-wp-sb-scrolled residue');
});

test('4. Hover preview card, + button, model selector, 10Ne keycap, Extra High & expanded model overlays full fusion', () => {
  const { SURFACE_CSS_RULES } = opticsSurfaces;
  const surfCss = SURFACE_CSS_RULES.join('\n');

  // host-selectors.cjs contract alignment
  assert.equal(hostSelectors.HOST_SELECTOR_CONTRACTS.length, 13, 'Must preserve 13 core HOST_SELECTOR_CONTRACTS');
  const hoverContract = hostSelectors.HOST_SELECTOR_CONTRACTS.find((c) => c.id === 'hoverCardPortal');
  assert.ok(hoverContract && hoverContract.primary.selector.includes('[data-hover-card-popup]'), 'hoverCardPortal primary must include Base UI [data-hover-card-popup]');
  assert.equal(hostSelectors.HOST_INTERACTION_SELECTORS.hoverCardPopup, '[data-hover-card-popup]');

  // Hover card popup & expanded model overlay frosted obsidian glass
  const overlayGlassRule = SURFACE_CSS_RULES.find(
    (r) => r.includes('[data-hover-card-popup]') && r.includes('.agy-overlay[data-ag-cs-model-overlay="1"]') && r.includes('backdrop-filter:blur(18px)')
  );
  assert.ok(overlayGlassRule, 'Hover card popup & model overlay must share blur(18px) smoked obsidian glass + prism hairline');
  const hoverAlphaRule = SURFACE_CSS_RULES.find((r) => r.includes('[data-hover-card-popup]{background-color:rgba(') && r.includes(',0.72)'));
  assert.ok(hoverAlphaRule, 'Hover card popup must use airy 0.72 smoked glass background');

  // + button & model-selector-trigger glassification (strictly beats style.css:464,467)
  const triggerBase = SURFACE_CSS_RULES.find(
    (r) => r.includes('.agy-composer-footer>div:nth-child(1)>button[aria-haspopup="menu"]') && r.includes('[data-testid="model-selector-trigger"]') && !r.includes(':hover')
  );
  const triggerHover = SURFACE_CSS_RULES.find(
    (r) => r.includes('.agy-composer-footer>div:nth-child(1)>button[aria-haspopup="menu"]') && r.includes(':hover') && r.includes('[aria-expanded="true"]')
  );
  assert.ok(triggerBase && (triggerBase.match(/\[data-ag-wp-live\]/g) || []).length >= 6, '+ and model-selector-trigger glass rule must beat style.css specificity');
  assert.ok(triggerHover && (triggerHover.match(/\[data-ag-wp-live\]/g) || []).length >= 7, '+ and model-selector-trigger hover/expanded rule must beat style.css specificity');

  // Extra High effort label taming (overrides inline #8b5cf6 purple via !important + --ag-wp-prism-0)
  const effortRule = SURFACE_CSS_RULES.find((r) => r.includes('[data-ces-part="trigger-effort"]') && r.includes('--ag-wp-prism-0') && r.includes('!important'));
  assert.ok(effortRule, '[data-ces-part="trigger-effort"] must harmonize with --ag-wp-prism-0 and override inline #8b5cf6');

  // 10Ne periodic mini-keycap normal & hover prism resonance
  const keycapBase = SURFACE_CSS_RULES.find((r) => r.includes('.ag-pp-mini-keycap{') && r.includes('--ag-wp-prism-0-rgb'));
  assert.ok(keycapBase, '.ag-pp-mini-keycap must resonate with --ag-wp-prism-0-rgb in resting state');

  // Expanded orchestrator-effort-bar, selected row, internal effort badges, bottom effort slider & floating 2D periodic picker glass
  assert.ok(surfCss.includes('[data-testid="model-selector-panel"] [data-testid="orchestrator-effort-bar"]'), 'orchestrator-effort-bar must harmonize with wallpaper');
  assert.ok(surfCss.includes('[data-testid="model-selector-panel"] [data-ces-model-selected="true"]'), 'Selected model row must harmonize with --ag-wp-prism-0-rgb');
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('[data-testid="model-selector-effort-group"]+span') && r.includes('color-mix(in srgb,var(--ag-wp-prism-0') && r.includes('!important')),
    'Model dropdown internal effort badges must harmonize with --ag-wp-prism-0'
  );
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('--ag-g0:var(--ag-wp-glow-0,var(--ag-wp-prism-0') && r.includes('--ag-g3r:var(--ag-wp-glow-3-rgb,var(--ag-wp-prism-3-rgb')),
    'Dark wallpaper root must bind --ag-g0..3 / --ag-g0r..3r breakout glow aliases with --ag-wp-prism-* fallback'
  );
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes(':is(.ces-fill,.ces-energy)') && r.includes('linear-gradient(90deg,var(--ag-g3),var(--ag-g0),var(--ag-g2))')),
    'Bottom Reasoning Effort slider fill/energy must adopt 3-stop breakout glow gradient'
  );
  assert.equal(
    SURFACE_CSS_RULES.some((r) => r.includes('.ces-claude-canvas') && r.includes('opacity:0')),
    false,
    'Wave P: optics-css-surfaces must NOT hide .ces-claude-canvas with opacity:0'
  );
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('.ces-root[data-theme="claude"][data-energy="1"] .ces-fill') && r.includes('background:transparent!important')),
    'Wave P: active Claude slider .ces-fill must stay transparent so native prism dither canvas shines through'
  );
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('.ces-root[data-theme="claude"] .ces-knob-notch')),
    'Wave P: Claude mechanical square knob notch must fuse with wallpaper prism'
  );
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('.ces-ag-effort-value,[data-ces-part="value"]') && r.includes('var(--ag-g0)') && r.includes('!important')),
    'Bottom Reasoning Effort level label (e.g. Extra) must adopt breakout glow --ag-g0'
  );
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('.ces-knob') && r.includes('var(--ag-g0r)')),
    'Bottom Reasoning Effort slider knob halo must resonate with breakout glow --ag-g0r'
  );
  assert.equal(
    SURFACE_CSS_RULES.some((r) =>
      /(?:\.surface-composer-card|queued-messages-card|side-question-panel|side-question-card|interaction-takeover-card)/.test(r) &&
      r.includes('::after')
    ),
    false,
    'Wave S: SURFACE_CSS_RULES must have NO static 4-color ::after rim on composer/queued/ask/takeover cards'
  );
  const surfaceD4Rule = SURFACE_CSS_RULES.find((r) =>
    r.includes('.surface-composer-card,[data-testid="subagent-tab-composer"]>div.rounded-xl') &&
    r.includes('[data-testid="queued-messages-card"]')
  );
  assert.ok(surfaceD4Rule, 'Wave S: WP_TINT_D4 rule must cover main/subagent composers and queued/ask/takeover cards');
  assert.ok(
    surfaceD4Rule.includes('border-color:rgba(var(--ag-p0r),.44)!important;box-shadow:inset 0 1px 0 #ffffff36,inset 0 0 0 1px rgba(var(--ag-p0r),.14),0 0 12px -2px rgba(var(--ag-p0r),.22),0 10px 28px -12px #0000005c!important;'),
    'Wave S: idle main & subagent composers must use crystal --ag-p0r (.44) border with subtle outer halo and top refraction'
  );
  assert.ok(
    surfaceD4Rule.includes('&:focus-within{border-color:rgba(var(--ag-p0r),.58)!important;box-shadow:inset 0 1px 0 #ffffff47,inset 0 0 0 1px rgba(var(--ag-p0r),.16),0 10px 32px -12px rgba(var(--ag-g0r),.34),0 4px 20px -8px rgba(var(--ag-g2r),.24)!important}'),
    'Wave S: focused composers must lift --ag-p0r border to .58 with restrained breakout glow shadow'
  );
  assert.ok(
    surfaceD4Rule.includes('border-color:rgba(var(--ag-p0r),.28)!important;box-shadow:inset 0 1px 0 #ffffff24,0 10px 26px -12px #0000006b!important'),
    'Wave S: queued/ask/takeover cards must use lighter --ag-p0r (.28) border and soft top edge'
  );
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('#ag-prism-periodic-picker-root[data-in-flow="0"] .ag-pp2d-shell') && r.includes('backdrop-filter:blur(18px)')),
    'Floating 2D periodic picker shell must adopt frosted obsidian glass'
  );
});

test('5. Subagent single-radius composer (0 double-border square wrapper) & 0 HITL orange-yellow rim trigger', () => {
  const { WALLPAPER_CSS } = opticsCss;
  const { SURFACE_CSS_RULES } = opticsSurfaces;

  // No rule in WALLPAPER_CSS may paint border:1px or non-none box-shadow onto subagent outer agent-input-box
  for (const r of WALLPAPER_CSS.split('\n')) {
    if (!r.includes('[data-testid="subagent-tab-composer"] [data-testid="agent-input-box"]')) continue;
    assert.ok(
      r.includes('background:transparent !important;') && r.includes('border:0 !important;') && r.includes('box-shadow:none !important;'),
      `Subagent agent-input-box rule must strictly reset to transparent/border:0/box-shadow:none, got: ${r}`
    );
  }
  assert.equal(
    SURFACE_CSS_RULES.some((r) => r.includes('[data-testid="subagent-tab-composer"] [data-testid="agent-input-box"]')),
    false,
    'SURFACE_CSS_RULES must never frame square outer [data-testid="agent-input-box"]'
  );

  // Zero HITL rim mount or agentic-hitl state in living-stage.js (static + runtime)
  const lsSrc = fs.readFileSync(path.join(WP_DIR, 'living-stage.js'), 'utf8');
  assert.equal(lsSrc.includes('ag-prism-wp-hitl-rim'), false, 'living-stage.js must contain 0 ag-prism-wp-hitl-rim references');
  assert.equal(lsSrc.includes('agentic-hitl'), false, 'living-stage.js must contain 0 agentic-hitl act triggers');

  const { doc, win } = createSettingsMiniDom();
  for (const [k, v] of [
    ['data-testid', 'side-question-card'],
    ['data-testid', 'interaction-takeover-card'],
    ['data-ag-cs-prism-reflect', 'bottom'],
  ]) {
    const el = doc.createElement('div');
    el.setAttribute(k, v);
    doc.body.appendChild(el);
  }
  const takeoverFrame = doc.createElement('div');
  takeoverFrame.className = 'agy-takeover-frame';
  doc.body.appendChild(takeoverFrame);

  const stage = livingStageMod.createLivingStageController({
    win, doc,
    markNoTrOwned: (el) => el,
    isDestroyed: () => false,
    isEnabled: () => true,
    isBrowserHoleActive: () => false,
    shouldPauseDynamic: () => false,
    getActiveSlot: () => ({ vibe: 'ambient' }),
    getThemeProfile: () => ({ isLight: false }),
    getLayoutMetrics: () => ({ scene: 'conv' }),
    getMediaEl: () => null,
    getMediaTag: () => '',
    getRenderMode: () => 'image',
    readAgentSignals: () => ({ phase: 'approval' }),
    onCuratorSync: () => {},
  });

  for (const phase of ['approval', 'hitl', 'waiting-user', 'needs-approval']) {
    const act = stage.syncTheaterAct({ phase });
    assert.notEqual(act, 'agentic-hitl', `phase="${phase}" must NEVER enter agentic-hitl`);
    assert.equal(doc.documentElement.getAttribute('data-ag-wp-act'), 'focus-coding');
    assert.equal(doc.getElementById('ag-prism-wp-hitl-rim'), null, 'Must NEVER mount #ag-prism-wp-hitl-rim');
    assert.equal(stage.getStatus().hitlActive, false, 'hitlActive must always remain false');
  }
  stage.teardownAll();
});

test('6. Track 3 engineering hygiene: <= 40,960 B / 800 L per file, 0 innerHTML, 0 :has(, 100% ASCII CSS, LF/0-BOM', () => {
  const { WALLPAPER_CSS } = opticsCss;
  assertCssHygiene(WALLPAPER_CSS, 'WALLPAPER_CSS');
  assert.equal(/[^\x09\x0a\x0d\x20-\x7e]/.test(WALLPAPER_CSS), false, 'WALLPAPER_CSS must be 100% pure ASCII');
  assert.equal(/:has\s*\(/.test(WALLPAPER_CSS), false, 'WALLPAPER_CSS must contain 0 :has(');
  assert.equal(/\bsteps\s*\(/i.test(WALLPAPER_CSS), false, 'WALLPAPER_CSS must contain 0 steps()');

  const ownedSourceFiles = [
    'vendor/wallpaper/optics-css.js',
    'vendor/wallpaper/optics-css-stages.js',
    'vendor/wallpaper/optics-css-surfaces.js',
    'vendor/wallpaper/optics-css-secondary.js',
    'vendor/wallpaper/living-stage.js',
    'src/compat/host-selectors.cjs',
  ];
  assertFileHygiene(ownedSourceFiles.map((f) => path.join(ROOT, f)));
  for (const rel of ownedSourceFiles) {
    const full = path.join(ROOT, rel);
    const buf = fs.readFileSync(full);
    const lines = buf.toString('utf8').split('\n').length;
    assert.ok(buf.length <= 40960, `${rel} (${buf.length} B) must stay <= 40,960 B`);
    assert.ok(lines <= 800, `${rel} (${lines} L) must stay <= 800 lines`);
    assert.equal(/\.innerHTML\s*=|insertAdjacentHTML|outerHTML/.test(buf.toString('utf8')), false, `${rel} must contain 0 innerHTML`);
  }
});

test('7. Wave Q Track 1: 4 right-overview blue/purple leak overrides, running & completion glow badges, and ordinary chrome prism isolation', () => {
  const { WALLPAPER_CSS } = opticsCss;
  const { SURFACE_CSS_RULES } = opticsSurfaces;
  const surfCss = SURFACE_CSS_RULES.join('\n');

  // 1) All 4 hardcoded blue/purple leaks in floating Overview panel overridden with breakout glow (--ag-g0r..g2r)
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('[data-ag-sub-running="1"]{') && r.includes('&::before{background:linear-gradient(') && r.includes('var(--ag-g0r)') && r.includes('var(--ag-g1r)')),
    'Overview leak #1 & #2: [data-ag-sub-running="1"] row ambient wash, ::before vertical beam & spinner shadow must consume breakout glow'
  );
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('[data-ag-sub-running="1"]') && r.includes('[data-testid="status-loading-spinner"]') && r.includes('var(--ag-g0r)')),
    'Overview leak #2b: subagent nested spinner shadow must consume breakout glow'
  );
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('[data-testid="overview-panel"] .p-1>button[data-ag-sub-sec-running="1"]') && r.includes('var(--ag-g0r)')),
    'Overview leak #3: [data-ag-sub-sec-running="1"] section button glow must consume breakout glow'
  );
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('[data-ag-cs-overview-shell="1"][data-ag-overview-running="1"]{') && r.includes('&::before{') && r.includes('&::after{') && r.includes('var(--ag-g0r)')),
    'Overview leak #4: running overview shell inner ::before top radial & ::after breathing sweep must consume breakout glow'
  );
  // Wave R Track 4: Running overview outer border & shadow MUST stay on wallpaper primary (--ag-wp-prism-0-rgb / --ag-p0r), NOT breakout glow
  const runOverview = SURFACE_CSS_RULES.find((r) => r.includes('[data-ag-cs-overview-shell="1"][data-ag-overview-running="1"]{'));
  assert.ok(runOverview, 'Must declare running overview shell rule');
  const outerDecl = runOverview.slice(runOverview.indexOf('{') + 1, runOverview.indexOf('&::before'));
  assert.ok(outerDecl.includes('border-color:rgba(var(--ag-wp-prism-0-rgb'), `Running overview outer border must stay on --ag-wp-prism-0-rgb, got: ${outerDecl}`);
  assert.equal(outerDecl.includes('--ag-g0r') || outerDecl.includes('--ag-wp-glow-0-rgb'), false, `Running overview outer border/shadow must NOT use breakout glow, got: ${outerDecl}`);
  assert.equal(
    SURFACE_CSS_RULES.some((r) => r.includes('[data-ag-overview-running="1"]){box-shadow:')),
    false,
    'Outer running glow box-shadow list must exclude [data-ag-overview-running="1"]'
  );
  // Wave R Track 4: INLINE_PILL removes redundant backdrop-filter for A-class perf
  const inlinePillRule = SURFACE_CSS_RULES.find((r) => r.includes('[data-testid="entity-pill"]') && !r.includes('[data-ag-diff-chip-file="1"]'));
  assert.ok(inlinePillRule, 'Must declare INLINE_PILL rule');
  assert.equal(inlinePillRule.includes('backdrop-filter'), false, 'INLINE_PILL must carry 0 backdrop-filter');
  assert.ok(
    SURFACE_CSS_RULES.some((r) => r.includes('[data-testid="step-plan"][data-ag-sp-running="1"]{') && r.includes('&::after{') && r.includes('var(--ag-g0r)')),
    'Running step-plan shell & ::after breathing sweep must consume breakout glow'
  );

  // 2) Running & completion/unread indicators across sidebar, overview, Sidebar Studio, step-plan & streaming spark
  for (const needle of [
    '.ag-cs-sidebar-glide-pill[data-ag-cs-glide-running="1"]::after',
    '.ag-prism-sb-spin',
    '[data-agent-state-dot]',
    '[data-testid="unread-dot"]',
    '[data-testid="status-done"]',
    '[data-testid="status-task-running"]',
    '[data-testid="step-plan-item"][data-status="done"]{--_sc:var(--ag-g0)!important}',
    '[data-testid="step-plan-chip"]>svg circle:last-child{stroke:var(--ag-g0)!important}',
  ]) {
    assert.ok(surfCss.includes(needle), `SURFACE_CSS_RULES must wire running/completion indicator: ${needle}`);
  }
  assert.ok(
    WALLPAPER_CSS.includes('.ag-cs-thinking-spark[data-state="streaming"]') && WALLPAPER_CSS.includes('--ag-wp-glow-0'),
    'optics-css-secondary.js must wire streaming thinking spark to --ag-wp-glow-0'
  );

  // 3) Ordinary non-glowing chrome strictly stays on --ag-wp-prism-* / --ag-wp-glass-rgb / --ag-wp-vibrant-rgb
  const sideTab = SURFACE_CSS_RULES.find((r) => r.includes('[data-side-panel-strip]'));
  assert.ok(sideTab && sideTab.includes('var(--ag-wp-prism-0') && !sideTab.includes('--ag-g0'), 'Ordinary panel tab border must stay on --ag-wp-prism-0');
  const idleOverview = SURFACE_CSS_RULES.find((r) => r.includes('[data-ag-cs-overview-shell="1"]{'));
  assert.ok(idleOverview && idleOverview.includes('var(--ag-wp-prism-0-rgb') && !idleOverview.includes('--ag-g0'), 'Idle overview shell border must stay on --ag-wp-prism-0-rgb');
  assert.equal(/:is\([^)]*::(?:before|after)/.test(WALLPAPER_CSS), false, 'WALLPAPER_CSS must contain 0 :is(...::before/after)');
});

test('8. Wave U3: Sidebar Pinned Conversations zero black-bar cure (specificity > style.css, Mica scroll-gate & sticky host selectors)', () => {
  const { STAGE_CSS_RULES } = opticsStages;
  const { WALLPAPER_CSS } = opticsCss;

  // 1) Unscrolled transparent rule beats style.css:180 (0,4,2) & clears bg-background/bg-sidebar/bg-ide-sidebar-background/pinned/drop-id/sticky
  const unscrolledClear = STAGE_CSS_RULES.find(
    (r) =>
      r.includes('[data-ag-prism-wallpaper="on"]:not([data-ag-wp-sb-scrolled="1"])') &&
      r.includes('[data-testid="pinned-section-header"]') &&
      r.includes('.bg-background') &&
      r.includes('.bg-sidebar') &&
      r.includes('.bg-ide-sidebar-background') &&
      r.includes('[data-sidebar-section-drop-id]') &&
      r.includes('[class*="sticky"]') &&
      r.includes('[style*="sticky"]')
  );
  assert.ok(unscrolledClear, 'STAGE_CSS_RULES must clear sidebar headers/sticky wrappers when unscrolled');
  assert.ok(
    (unscrolledClear.match(/\[data-ag-wp-live\]/g) || []).length >= 4,
    'Unscrolled sidebar transparent rule must repeat [data-ag-wp-live] >= 4 times to decisively beat style.css (0,4,2)'
  );
  assert.ok(
    unscrolledClear.includes('background:transparent !important;background-color:transparent !important;backdrop-filter:none !important;'),
    'Unscrolled sidebar transparent rule must clear background, background-color, and backdrop-filter'
  );

  // 2) Mica sticky rule MUST be strictly scroll-gated (zero static rgba(...,0.86) black bar at scrollTop===0)
  const micaStickyRules = STAGE_CSS_RULES.filter((r) => r.includes('[data-ag-wp-mica="1"]') && r.includes('[data-sidebar-section-drop-id][style*="sticky"]'));
  assert.ok(micaStickyRules.length >= 1, 'STAGE_CSS_RULES must declare Mica scroll-gated sticky rule');
  for (const r of micaStickyRules) {
    assert.ok(r.includes('[data-ag-wp-sb-scrolled="1"]'), `Mica sticky rule must be gated by [data-ag-wp-sb-scrolled="1"], got: ${r}`);
    assert.equal(r.includes('0.86)'), false, `Mica sticky rule must use restrained translucent gradient instead of solid 0.86 black bar: ${r}`);
    assert.ok(r.includes('linear-gradient(180deg,'), 'Mica scrolled sticky header must use soft top-down translucent gradient');
  }

  // 3) Scrolled sticky rules cover pinned-section-header & [class*="sticky"] in addition to [data-sidebar-section-drop-id][style*="sticky"]
  const scrolledSticky = STAGE_CSS_RULES.find(
    (r) => r.includes('[data-ag-wp-sb-scrolled="1"]') && r.includes('backdrop-filter:blur(14px)')
  );
  assert.ok(
    scrolledSticky &&
    scrolledSticky.includes('[data-testid="pinned-section-header"]') &&
    scrolledSticky.includes('[class*="sticky"]'),
    'Scrolled sticky veil must also cover [data-testid="pinned-section-header"] and [class*="sticky"]'
  );
  assert.equal(Buffer.byteLength(WALLPAPER_CSS, 'utf8') <= 94000, true, 'WALLPAPER_CSS must stay <= 94,000 B');
});
