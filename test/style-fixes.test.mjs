import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { assertCssHygiene, assertFileHygiene } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const STYLE_PATH = path.join(ROOT, 'style.css');
const { minifyCss, flattenNestedCss, computeSelectorSpecificity } = require(
  path.join(ROOT, 'src', 'compiler', 'css-flatten.cjs')
);
const { minifyCss: packMinifyCss } = require(path.join(ROOT, 'src', 'compiler', 'css-pack.cjs'));

const rawCss = fs.readFileSync(STYLE_PATH, 'utf8');
const lineCount = rawCss.split('\n').length;
const flatCss = packMinifyCss(flattenNestedCss(packMinifyCss(rawCss)));

function parseTopLevelRules(cssText) {
  const rules = [];
  let depth = 0;
  let start = 0;
  let quote = '';
  for (let i = 0; i < cssText.length; i += 1) {
    const ch = cssText[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        const raw = cssText.slice(start, i + 1).trim();
        const braceIdx = raw.indexOf('{');
        if (braceIdx > 0) {
          rules.push({
            selector: raw.slice(0, braceIdx).trim(),
            body: raw.slice(braceIdx + 1, -1).trim(),
            raw,
          });
        }
        start = i + 1;
      }
    }
  }
  return rules;
}

const flatRules = parseTopLevelRules(flatCss);

test('style.css hygiene: <= 856 lines, UTF-8 no-BOM + LF, pure ASCII, 0 :has(, balanced braces, clean flattening', () => {
  assertFileHygiene([STYLE_PATH]);
  assertCssHygiene(rawCss, 'style.css');
  assertCssHygiene(flatCss, 'flattened style.css');
  assert.ok(lineCount <= 856, `style.css must stay <= 856 lines (got ${lineCount})`);
  assert.equal(flatCss.includes('&'), false, 'flattened style.css must have 0 bare nesting & tokens');
});

test('Fix 1 (report-w136): lightPreset switches cleanly between crystal and alabaster under both obsidian and warm without affecting host', () => {
  const crystalRule = flatRules.find((r) => r.body.includes('--background:#F4F7FB'));
  assert.ok(crystalRule, 'flattened CSS must contain Daylight Crystal light rule');
  assert.equal(
    crystalRule.selector,
    'html[data-ag-cs-style]:is([data-ag-cs-palette="obsidian"],[data-ag-cs-palette="warm"]):not([data-ag-cs-light-preset="alabaster"])[data-ag-cs-theme="light"]',
    'Crystal light rule must apply to both obsidian and warm in light mode whenever light-preset is not alabaster'
  );
  assert.equal(
    crystalRule.selector.includes('palette="host"'),
    false,
    'Crystal light rule must never override palette="host"'
  );

  const alabasterRule = flatRules.find((r) => r.body.includes('--background:#F6F4EE'));
  assert.ok(alabasterRule, 'flattened CSS must contain Warm Alabaster light rule');
  assert.equal(
    alabasterRule.selector,
    'html[data-ag-cs-style]:is([data-ag-cs-palette="obsidian"],[data-ag-cs-palette="warm"])[data-ag-cs-light-preset="alabaster"][data-ag-cs-theme="light"]',
    'Alabaster light rule must apply to obsidian and warm only when light-preset="alabaster" in light mode'
  );
  assert.equal(
    alabasterRule.selector.includes('palette="host"'),
    false,
    'Alabaster light rule must never override palette="host"'
  );

  // Confirm no unconditional warm+light Alabaster lock remains anywhere in raw or flattened CSS
  assert.equal(
    rawCss.includes('&:is([data-ag-cs-palette="warm"],[data-ag-cs-palette="obsidian"][data-ag-cs-light-preset="alabaster"])'),
    false,
    'legacy warm light lock selector must be completely removed'
  );

  // palette="host" dark & light color-scheme rules remain intact
  const hostDarkRule = flatRules.find(
    (r) => r.selector === 'html[data-ag-cs-style][data-ag-cs-palette="host"]' && r.body.includes('color-scheme:dark')
  );
  const hostLightRule = flatRules.find(
    (r) =>
      r.selector === 'html[data-ag-cs-style][data-ag-cs-palette="host"][data-ag-cs-theme="light"]' &&
      r.body.includes('color-scheme:light')
  );
  assert.ok(hostDarkRule, 'palette="host" dark color-scheme rule must remain intact');
  assert.ok(hostLightRule, 'palette="host" light color-scheme rule must remain intact');
});

test('Fix 2 (PR #253): .agy-floating-composer-pill layout, radii, status variant, and escaped .pr-1\\.5 rule compile cleanly', () => {
  const prefix = 'html[data-ag-cs-style][data-ag-cs-composer="on"] .agy-floating-composer-pill';
  const pillBase = flatRules.find((r) => r.selector === prefix);
  assert.ok(pillBase, 'flattened CSS must style .agy-floating-composer-pill under composer="on"');
  assert.ok(pillBase.body.includes('border-radius:22px!important'));

  const pillStatus = flatRules.find((r) => r.selector === `${prefix}[data-has-status="true"]`);
  assert.ok(pillStatus, 'flattened CSS must style .agy-floating-composer-pill[data-has-status="true"]');
  assert.ok(pillStatus.body.includes('border-radius:18px!important'));

  const pillCard = flatRules.find((r) => r.selector === `${prefix}>.surface-composer-card`);
  assert.ok(pillCard, 'flattened CSS must style .agy-floating-composer-pill>.surface-composer-card');
  for (const decl of [
    'flex-direction:row!important',
    'align-items:center!important',
    'gap:8px!important',
    'padding:0 14px!important',
    'border-radius:21px!important',
    'box-shadow:var(--_sp)!important',
  ]) {
    assert.ok(pillCard.body.includes(decl), `floating pill card must declare ${decl}`);
  }

  const pillCardPr = flatRules.find((r) => r.selector === `${prefix}>.surface-composer-card.pr-1\\.5`);
  assert.ok(pillCardPr, 'flattened CSS must preserve escaped .pr-1\\.5 selector on floating pill card');
  assert.ok(pillCardPr.body.includes('padding-right:6px!important'));

  const pillStatusCard = flatRules.find((r) => r.selector === `${prefix}[data-has-status="true"]>.surface-composer-card`);
  assert.ok(pillStatusCard, 'flattened CSS must style status floating pill inner card');
  assert.ok(pillStatusCard.body.includes('border-radius:17px!important'));
});

test('Fix 3 (Issue #255): sidebar navigation buttons unify 13px/31px styling while excluding .ag-cs-sb-more-btn and yielding to collapsed sidebar', () => {
  const navRuleIdx = flatRules.findIndex(
    (r) =>
      r.selector.includes('html[data-ag-cs-style][data-ag-cs-sidebar="on"]') &&
      r.selector.includes('[data-testid="new-conversation-button"]') &&
      r.selector.includes('[data-testid="automations-button"]') &&
      r.selector.includes('[data-testid="sidebar-navigation-items"] :is(button,a):not(.ag-cs-sb-more-btn)') &&
      !r.selector.includes(':hover') &&
      !r.selector.includes(':active')
  );
  assert.ok(navRuleIdx >= 0, 'flattened CSS must unify sidebar-navigation-items buttons/links excluding .ag-cs-sb-more-btn');
  const navRule = flatRules[navRuleIdx];
  assert.ok(navRule.body.includes('height:31px!important'));
  assert.ok(navRule.body.includes('font-size:13px!important'));

  const moreBtnRule = flatRules.find(
    (r) => r.selector === 'html[data-ag-cs-style] .ag-cs-sb-more-btn'
  );
  assert.ok(moreBtnRule, '.ag-cs-sb-more-btn rule must remain intact');
  assert.ok(moreBtnRule.body.includes('height:30px') && moreBtnRule.body.includes('font-size:12.5px'));

  const collapsedRuleIdx = flatRules.findIndex(
    (r) =>
      r.selector.includes('[data-ag-cs-sidebar-collapsed="1"]') &&
      r.selector.includes('[data-testid="sidebar-navigation-items"] :is(button,a,.ag-cs-sb-more-btn)')
  );
  assert.ok(collapsedRuleIdx > navRuleIdx, 'narrow collapsed sidebar rule must appear after normal sidebar nav rule');
  const navSpec = computeSelectorSpecificity(
    'html[data-ag-cs-style][data-ag-cs-sidebar="on"] [data-testid="sidebar-navigation-items"] :is(button,a):not(.ag-cs-sb-more-btn)'
  );
  const collapsedSpec = computeSelectorSpecificity(
    'html[data-ag-cs-style][data-ag-cs-sidebar="on"][data-ag-cs-sidebar-collapsed="1"] [data-testid="sidebar-split"] :is([data-testid="new-conversation-button"],[data-testid="automations-button"],[data-testid="sidebar-navigation-items"] :is(button,a,.ag-cs-sb-more-btn))'
  );
  assert.ok(
    collapsedSpec > navSpec,
    `collapsed sidebar rule specificity (${collapsedSpec}) must strictly exceed normal nav rule (${navSpec})`
  );
});

test('Fix 4 (Issue #251): unframed tables drop contain:layout style and use overflow:visible while preserving pre/md-table-frame and autoscroll rules', () => {
  const containRules = flatRules.filter((r) => r.body === 'contain:layout style' && r.selector.includes('.agy-md-table.md-table-frame'));
  assert.ok(containRules.length > 0, 'contain:layout style rule must remain for pre and .agy-md-table.md-table-frame');
  for (const r of containRules) {
    assert.equal(
      r.selector.includes('table:not(.md-table-el)'),
      false,
      'table:not(.md-table-el) must not receive contain:layout style'
    );
  }
  assert.ok(
    rawCss.includes(
      '& :is(pre:not([data-ag-cs-rich-pre="1"]),pre>div:is(.border,.bg-muted)>div:nth-child(2),.agy-md-table.md-table-frame){contain:layout style}'
    ),
    'style.css contain:layout style list must preserve pre and .agy-md-table.md-table-frame without table:not(.md-table-el)'
  );

  const tableRule = flatRules.find(
    (r) =>
      r.selector.includes('table:not(.md-table-el)') &&
      r.body.includes('border-collapse:separate!important')
  );
  assert.ok(tableRule, 'table:not(.md-table-el) styling rule must exist');
  assert.ok(tableRule.body.includes('overflow:visible'), 'table:not(.md-table-el) must use overflow:visible');
  assert.equal(tableRule.body.includes('overflow:hidden'), false, 'table:not(.md-table-el) must not clip with overflow:hidden');

  // Issue #264: autoscroll-viewport streaming blocks must not use content-visibility:auto,
  // while conversation-row-history and changed-files-card listitem rules stay intact
  assert.equal(
    rawCss.includes(
      '& [data-testid="conversation-view"] [data-testid="autoscroll-viewport"] .relative.flex.flex-col>div.flex.items-start:not(:nth-last-child(-n+16)):not([data-ag-cs-bleed="1"]){'
    ),
    false,
    'autoscroll-viewport content-visibility block must be removed (Issue #264)'
  );
  assert.equal(
    flatRules.some((r) => r.selector.includes('autoscroll-viewport') && r.body.includes('content-visibility:auto')),
    false,
    'flattened CSS must contain no content-visibility:auto rules inside autoscroll-viewport'
  );
  assert.ok(
    rawCss.includes('[data-testid="conversation-row-history"]:not([data-ag-cs-bleed="1"]){content-visibility:auto;contain-intrinsic-size:auto 44px;}'),
    'conversation-row-history content-visibility:auto rule must remain intact'
  );
  assert.ok(
    rawCss.includes('[data-testid="changed-files-card"] [role="listitem"]:not([data-ag-cs-bleed="1"]){content-visibility:auto;contain-intrinsic-size:auto 32px}'),
    'changed-files-card listitem content-visibility:auto rule must remain intact'
  );
});

test('Fix 5 (PR #246 + L6 2.37.0): running indicator accent sync, custom win-controls, sidecar-iframe, permissions separator fix, xterm wallpaper contrast, and budgets', () => {
  assert.ok(
    rawCss.includes('&[data-ag-cs-accent]:not([data-ag-cs-accent="follow"]):not([data-ag-cs-accent="mono"]){--ag-cs-run-star:var(--ag-cs-accent);'),
    'PR #246: dark non-mono accent must sync --ag-cs-run-star, --_rs, --ag-cs-run-wash, --_rb, and --_ro'
  );
  assert.ok(
    rawCss.includes('&[data-ag-cs-accent]:not([data-ag-cs-accent="follow"]){--ag-cs-run-star:var(--ag-cs-accent);--_ro:0 1px 3px #0F172A1A,0 0 8px var(--_s2)}'),
    'PR #246: light accent (including mono) must sync --ag-cs-run-star and --_ro'
  );
  assert.ok(
    rawCss.includes('&[data-ag-custom-win-controls="1"]{') &&
      rawCss.includes('[data-testid="window-control-close"]'),
    'L6 #1: style.css must style [data-ag-custom-win-controls="1"] titlebar controls and close hover'
  );
  assert.ok(
    rawCss.includes('iframe[data-testid="sidecar-iframe"]'),
    'L6 #2: style.css must include iframe[data-testid="sidecar-iframe"] background/color-scheme parity'
  );
  assert.equal(
    rawCss.includes('[data-testid="permissions-project-options"]+[role="separator"]'),
    false,
    'L6 #4: permissions-project-options + [role="separator"] must not be globally hidden'
  );
  assert.ok(
    rawCss.includes('& [data-testid="permissions-sandbox-hint"],& [data-ag-perm-sandbox-sep="1"]{display:none!important}'),
    'L6 #4: permissions-sandbox-hint and tagged sandbox separator must stay hidden'
  );
  assert.ok(
    rawCss.includes('& .xterm{background:var(--ag-cs-tonal-0)!important}&:not([data-ag-cs-theme="light"])[data-ag-prism-wallpaper="on"] .xterm{background:#0B0B0ED9!important;color:#F2F2F5!important}&[data-ag-cs-theme="light"][data-ag-prism-wallpaper="on"] .xterm{background:#FAFBFDE0!important;color:#0F172A!important}'),
    'L6 #5 + #321: .xterm must preserve tonal-0 base and readable dark/light contrast plates when wallpaper is on'
  );
  assert.ok(
    rawCss.includes('& [data-testid="step-plan-chip"]{border-radius:var(--ag-cs-r-sm)!important}'),
    'L6 #3: style.css must retain base step-plan-chip radius while Ch22 provides full surface polish'
  );
  assert.ok(rawCss.split('\n').length <= 856, 'style.css must stay <= 856 lines');
});

test('#392: style.css logoInk & sidebar spark target app-logo-menu-trigger>svg:first-of-type only, and animated-icons.js excludes app-logo-menu-trigger', () => {
  const accentRule = flatCss.match(/html\[data-ag-cs-style\]\[data-ag-cs-logo-ink="accent"\][^{]*\{[^}]+\}/)?.[0] || '';
  assert.ok(
    accentRule.includes('[data-testid="app-logo-menu-trigger"]>svg:first-of-type'),
    'logoInk="accent" must include [data-testid="app-logo-menu-trigger"]>svg:first-of-type'
  );
  const fgRule = flatCss.match(/html\[data-ag-cs-style\]\[data-ag-cs-logo-ink="foreground"\][^{]*\{[^}]+\}/)?.[0] || '';
  assert.ok(
    fgRule.includes('[data-testid="app-logo-menu-trigger"]>svg:first-of-type'),
    'logoInk="foreground" must include [data-testid="app-logo-menu-trigger"]>svg:first-of-type'
  );
  const sparkRule = flatCss.match(/html\[data-ag-cs-style\]\[data-ag-cs-sidebar="on"\][^{]*\[data-testid="app-logo-menu-trigger"\]>svg:first-of-type[^{]*\{[^}]+\}/)?.[0] || '';
  assert.ok(sparkRule.includes('-webkit-mask:'), 'sidebar="on" must apply spark mask strictly to >svg:first-of-type');
  assert.equal(
    /\[data-testid="app-logo-menu-trigger"\](?!>svg:first-of-type)/.test(rawCss),
    false,
    'style.css must never apply logoInk/spark rules to app-logo-menu-trigger button or chevron SVG'
  );

  const animSrc = fs.readFileSync(path.join(ROOT, 'animated-icons.js'), 'utf8');
  assert.ok(animSrc.includes('|app-logo-menu-trigger|'), 'animated-icons.js tid regex must exclude app-logo-menu-trigger');
  assert.ok(animSrc.includes("if (cl(btn, '[data-testid=\"app-logo-menu-trigger\"]')) return '';"), 'animated-icons.js must guard ancestor app-logo-menu-trigger');
});

test('Hotfix Bug 1: ::before-decoupled overlays never get body background/backdrop-filter, honor [data-ag-ext-plugin="1"], and crop ag-ov-br::after to 76px', () => {
  const decoupledTokens = [
    '[data-ag-cs-overview-shell="1"]',
    '.animate-overview-panel',
    '[data-testid="permissions-menu"]',
    '[data-testid="context-menu-popup"]',
    '[data-testid="context-menu-submenu-popup"]',
  ];
  for (const r of flatRules) {
    const isBeforeOrAfter = r.selector.includes('::before') || r.selector.includes('::after');
    if (isBeforeOrAfter) continue;
    const targetsDecoupled =
      decoupledTokens.some((tok) => r.selector.includes(tok) && !r.selector.includes(`:not(${tok})`)) ||
      (r.selector.includes('.agy-overlay:not([data-hover-card-popup]):not([data-testid="model-selector-panel"])') &&
        !r.selector.includes(':not(.agy-overlay)') &&
        !r.selector.includes(' [role="menu"]'));
    if (!targetsDecoupled) continue;
    // Ignore sub-rules targeting child elements inside those containers
    const tail = r.selector.split(',').find((part) =>
      decoupledTokens.some((tok) => part.includes(tok) && !part.includes(`:not(${tok})`)) ||
      (part.includes('.agy-overlay:not([data-hover-card-popup]):not([data-testid="model-selector-panel"])') && !part.includes(' [role="menu"]'))
    ) || '';
    if (/\s/.test(tail.replace(/^.*?:is\([^)]*\)\s*/, '').trim())) continue;
    // Only check container-level rules (not descendant selectors)
    if (r.selector.includes('[data-testid="overview-panel"]') || r.selector.includes(' [role="menuitem"]') || r.selector.includes(' .divide-y')) continue;
    assert.equal(
      /backdrop-filter\s*:\s*blur\(/i.test(r.body),
      false,
      `Decoupled overlay container rule must not apply backdrop-filter:blur on container itself: ${r.selector}`
    );
    assert.equal(
      /background(?:-color|-image)?\s*:\s*(?!0\s+0|none|transparent)/i.test(r.body) &&
        !r.selector.includes('[data-ag-overview-running="1"]'),
      false,
      `Decoupled overlay container rule must not paint opaque/translucent background on container itself: ${r.selector}`
    );
  }

  const ovDecoupleDark = flatRules.find(
    (r) =>
      r.selector.includes(':not([data-ag-ext-plugin="1"])') &&
      r.selector.includes(':is([data-ag-cs-overview-shell="1"],.animate-overview-panel)') &&
      !r.selector.includes('::before') &&
      r.body.includes('backdrop-filter:none!important')
  );
  assert.ok(ovDecoupleDark, 'Dark overview decoupling rule must guard [data-ag-ext-plugin="1"]');

  const ovDecoupleLight = flatRules.find(
    (r) =>
      r.selector.includes('[data-ag-cs-theme="light"]') &&
      r.selector.includes(':not([data-ag-ext-plugin="1"])') &&
      r.selector.includes(':is([data-ag-cs-overview-shell="1"],.animate-overview-panel)') &&
      !r.selector.includes('::before') &&
      r.body.includes('background:0 0!important')
  );
  assert.ok(ovDecoupleLight, 'Light overview decoupling rule must guard [data-ag-ext-plugin="1"]');
  assert.equal(ovDecoupleLight.body.includes('border:0'), false, 'Light .animate-overview-panel rule must preserve border');

  const ovBrAfter = flatRules.find(
    (r) =>
      r.selector.includes('[data-ag-cs-overview-shell="1"][data-ag-overview-running="1"]::after') &&
      r.body.includes('ag-ov-br')
  );
  assert.ok(ovBrAfter, 'ag-ov-br::after rule must exist');
  assert.ok(ovBrAfter.body.includes('inset:0 0 auto 0') && ovBrAfter.body.includes('height:76px'), 'ag-ov-br::after must crop to top 76px');

  const sidecarOv = flatRules.find(
    (r) =>
      r.selector.includes('.group\\/headerbtn:hover [data-testid="sidecar-workspace-overlay"]') &&
      r.body.includes('linear-gradient(var(--sidebar-muted),var(--sidebar-muted)) var(--sidebar)!important')
  );
  assert.ok(sidecarOv, 'Issue #446: hovered sidecar-workspace-overlay must composite --sidebar-muted over opaque --sidebar');

  const hideHostSvg = flatRules.find(
    (r) =>
      r.selector.includes(':is(svg[data-ag-cs-orig-svg],[data-ag-cs-icon-injected] svg:not(.ag-anim-icon))') &&
      r.body.includes('display:none!important')
  );
  assert.ok(hideHostSvg, 'CSS must hide non-.ag-anim-icon host SVGs inside [data-ag-cs-icon-injected] buttons even if React resets data-ag-cs-orig-svg');
});
