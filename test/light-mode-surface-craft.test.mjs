// 浅色主题（Crystal 冰白 / Alabaster 暖岩）质感层级、控件对比度与深色零回归契约单测
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const cssFlatten = require(path.join(ROOT, 'src', 'compiler', 'css-flatten.cjs'));
const cssPack = require(path.join(ROOT, 'src', 'compiler', 'css-pack.cjs'));

const STYLE_CSS_PATH = path.join(ROOT, 'style.css');
const DOCK_DIR = path.join(ROOT, 'vendor', 'prism-dock');

test('1) style.css light-mode surface craft upgrades crystal & alabaster readability with 0 dark-mode leak', () => {
  const raw = fs.readFileSync(STYLE_CSS_PATH, 'utf8');
  assert.equal(raw.charCodeAt(0) === 0xfeff, false, 'style.css must have 0 UTF-8 BOM');
  assert.equal(raw.includes('\r\n'), false, 'style.css must be LF-only');
  assert.equal(raw.includes(':has('), false, 'style.css must contain 0 :has(');
  assert.equal(/[^\x00-\x7F]/.test(raw), false, 'style.css must remain 100% ASCII');

  const lightIdx = raw.indexOf('html[data-ag-cs-style][data-ag-cs-theme="light"]');
  assert.ok(lightIdx > 0, 'style.css must have light-theme override block');
  const lightBlock = raw.slice(lightIdx);

  // Alabaster defines dedicated warm parchment active sidebar card & scrollbar tones
  const alabasterStart = raw.indexOf('[data-ag-cs-light-preset="alabaster"][data-ag-cs-theme="light"]');
  assert.ok(alabasterStart > 0, 'alabaster light block must exist');
  const alabasterBlock = raw.slice(alabasterStart, raw.indexOf('\n}', alabasterStart) + 2);
  assert.ok(alabasterBlock.includes('--_ss:#FFFDF9;'), 'alabaster must use warm vellum --_ss surface');
  assert.ok(alabasterBlock.includes('--_sy:inset 0 1px 0 #FFFDF9'), 'alabaster must use warm hairline/shadow for selected sidebar row');
  assert.ok(alabasterBlock.includes('--_s8:#2A201430;--_s9:#2A201452'), 'alabaster must use warm visible scrollbar thumb tokens');

  // Light-only contrast & surface upgrades
  assert.ok(
    lightBlock.includes('[data-testid="model-selector-panel"] :is([role="menuitem"],[data-ces-orch-row="1"])[data-ces-model-selected="true"]'),
    'light block must style active model-selector row with crisp tinted highlight'
  );
  const inlineCodeRule = lightBlock.match(
    /:is\(\[data-testid="planner-response-text"\],\[data-testid="agent-response"\],\[data-testid="artifact-view"\]\) :not\(pre\)>code\{[^}]+\}/
  );
  assert.ok(inlineCodeRule, 'light block must elevate inline code pill contrast');
  assert.ok(
    inlineCodeRule[0].includes('box-shadow:inset 0 0 0 1px '),
    'light inline code rule must use inset box-shadow instead of layout-shifting border/padding'
  );
  assert.equal(
    /\b(?:border|padding)\s*:/.test(inlineCodeRule[0]),
    false,
    'light inline code rule must not declare border or padding'
  );
  assert.ok(
    lightBlock.includes('& [data-testid="side-question-panel"] .agy-card{'),
    'light block must override dark side-question-panel .agy-card surface'
  );
  assert.ok(
    lightBlock.includes('& .ag-prism-thought-raw-toggle{'),
    'light block must crisp up thought raw toggle pill'
  );

  // Zero dark-mode leakage: dark-mode compiled CSS must omit all light-mode blocks
  const darkExpr = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, themeOverride: 'dark', palette: 'obsidian' });
  assert.equal(darkExpr.includes('[data-ag-cs-theme="light"]'), false, 'Dark obsidian compiled payload must not leak light-mode overrides');

  // Flattened CSS remains valid & balanced
  const flat = cssPack.minifyCss(cssFlatten.flattenNestedCss(cssPack.minifyCss(raw)));
  assert.equal(flat.includes(':has('), false, 'flattened style.css must keep 0 :has(');
});

test('2) Prism Dock light-mode tokens, layout & controls lift crystal/alabaster porcelain craft with 0 dark regression', () => {
  const tokensCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-tokens.css'), 'utf8');
  const layoutCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-layout.css'), 'utf8');
  const compCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-components.css'), 'utf8');

  for (const [name, css] of [['dock-tokens.css', tokensCss], ['dock-layout.css', layoutCss], ['dock-components.css', compCss]]) {
    assert.equal(css.charCodeAt(0) === 0xfeff, false, `${name} must have 0 BOM`);
    assert.equal(css.includes('\r\n'), false, `${name} must be LF-only`);
    assert.equal(css.includes(':has('), false, `${name} must have 0 :has(`);
    assert.equal(/[^\x00-\x7F]/.test(css), false, `${name} must remain 100% ASCII`);
  }

  // Crystal light porcelain ladder bridged to --ag-prism-* tokens with Four Zeros monochrome baseline
  const lightHost = tokensCss.match(/:host\(\[data-theme="light"\]\)\s*\{([^}]*)\}/);
  assert.ok(lightHost, 'dock-tokens.css must define :host([data-theme="light"])');
  assert.ok(lightHost[1].includes('--dock-bg: var(--ag-prism-bg-elevated, #ffffffeb);'), 'light --dock-bg must bridge to --ag-prism-bg-elevated');
  assert.ok(lightHost[1].includes('--group-bg: var(--ag-prism-bg-card, #ffffffe8);'), 'light --group-bg must bridge to --ag-prism-bg-card');
  assert.ok(lightHost[1].includes('--accent: var(--ag-prism-accent, #2563eb);'), 'light --accent must bridge to readable #2563eb');
  assert.ok(lightHost[1].includes('--sheen-opacity: 0.55;'), 'light top prism spine opacity must stay crisp at 0.55');

  // Alabaster warm paper accent parity
  assert.ok(
    tokensCss.includes(':host([data-theme="light"][data-light-paper="alabaster"][data-accent="follow"])'),
    'dock-tokens.css must align alabaster follow accent to warm terracotta'
  );

  // Neutral hairline borders, monochrome active rail, search focus ring, and crisp light switch thumb
  assert.ok(layoutCss.includes('border-left: 1px solid var(--hairline);'));
  assert.ok(layoutCss.includes(':host([data-theme="light"]) .rail-btn.is-active { background: var(--seg-active-bg);'));
  assert.ok(layoutCss.includes(':host([data-theme="light"]) .dock-search-wrap:focus-within {'));
  assert.ok(layoutCss.includes(':host([data-theme="light"]) .dock-group,'));
  assert.ok(compCss.includes(':host([data-theme="light"]) .prism-switch::after, :host([data-theme="light"]) .dock-switch::after {'));
});
