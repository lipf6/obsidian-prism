import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createSettingsMiniDom, assertCssHygiene, assertFileHygiene } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const SS_I18N_PATH = path.join(ROOT, 'vendor', 'side-stage', 'side-stage-i18n.js');
const SS_STYLES_PATH = path.join(ROOT, 'vendor', 'side-stage', 'side-stage-styles.js');
const SS_CAPTURE_PATH = path.join(ROOT, 'vendor', 'side-stage', 'side-stage-capture.js');
const SS_CLIENT_PATH = path.join(ROOT, 'vendor', 'side-stage', 'side-stage-client.js');
const NS_STYLES_PATH = path.join(ROOT, 'vendor', 'native-skin', 'native-skin-styles.js');
const NS_CLIENT_PATH = path.join(ROOT, 'vendor', 'native-skin', 'native-skin-client.js');
const ART_POLISH_PATH = path.join(ROOT, 'vendor', 'omni-viewer', 'omni-artifact-polish.js');
const AUX_OVERLAY_PATH = path.join(ROOT, 'vendor', 'omni-viewer', 'omni-aux-overlay.js');
const OMNI_CLIENT_PATH = path.join(ROOT, 'vendor', 'omni-viewer', 'omni-client.js');
const BASKET_PATH = path.join(ROOT, 'src', 'runtime', 'annotation-basket.js');

const ssI18n = require(SS_I18N_PATH);
const ssStyles = require(SS_STYLES_PATH);
const ssCapture = require(SS_CAPTURE_PATH);
const ssClient = require(SS_CLIENT_PATH);
const nsStyles = require(NS_STYLES_PATH);
const nsClient = require(NS_CLIENT_PATH);
const artPolish = require(ART_POLISH_PATH);
const basketMod = require(BASKET_PATH);

const CANONICAL_11_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const NON_CJK_8_LOCALES = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;

function createWave2Env(lang = 'zh-CN') {
  const { doc } = createSettingsMiniDom();
  doc.documentElement.lang = lang;
  doc.documentElement.setAttribute('lang', lang);
  doc.documentElement.setAttribute('data-ag-cs-style', 'dark');

  const winListeners = new Map();
  const origCreate = doc.createElement.bind(doc);

  const enhance = (el) => {
    const origSetAttr = el.setAttribute.bind(el);
    el.setAttribute = (k, v) => {
      origSetAttr(k, v);
      if (k === 'class' && !el._isSvg) el.className = String(v);
    };
    if (!el.insertBefore) {
      el.insertBefore = (node, ref) => {
        if (!ref) return el.appendChild(node);
        const idx = el.children.indexOf(ref);
        if (idx < 0) return el.appendChild(node);
        node.parentElement = el;
        node.parentNode = el;
        el.children.splice(idx, 0, node);
        return node;
      };
    }
    if (!el.matches) el.matches = (sel) => el.closest(sel) === el;
    if (!el.contains) {
      el.contains = (other) => {
        for (let cur = other; cur; cur = cur.parentElement || cur.parentNode) {
          if (cur === el) return true;
        }
        return false;
      };
    }
    if (!el.getBoundingClientRect) {
      el.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 });
    }
    el.ownerDocument = doc;
    return el;
  };

  doc.createElement = (tag) => enhance(origCreate(tag));
  doc.createElementNS = (ns, tag) => {
    const el = enhance(origCreate(tag));
    if (ns === 'http://www.w3.org/2000/svg') {
      el._isSvg = true;
      // Real Chromium trap: SVGElement.prototype.className is a read-only getter
      Object.defineProperty(el, 'className', { get() { return el.getAttribute('class') || ''; }, configurable: true });
    }
    return el;
  };
  enhance(doc.documentElement);
  enhance(doc.head);
  enhance(doc.body);

  const win = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    navigator: { language: lang },
    CustomEvent: class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
    Event: class Event { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } },
    addEventListener(type, fn) { if (!winListeners.has(type)) winListeners.set(type, []); winListeners.get(type).push(fn); },
    removeEventListener(type, fn) { const arr = winListeners.get(type); if (arr) winListeners.set(type, arr.filter((f) => f !== fn)); },
    dispatchEvent(ev) { for (const fn of [...(winListeners.get(ev.type) || [])]) fn(ev); },
  };
  doc.defaultView = win;
  return { doc, win, mk: (t) => doc.createElement(t) };
}

test('1. M2/M6/M5 hygiene: 11-locale completeness, CSS pure ASCII/0 :has/0 cold-blue, CleanShot X spotlight & A1 retired pod, <=800 lines / 40KB, 0 innerHTML/browser-occluder/role-dialog', () => {
  assert.deepEqual([...ssI18n.SUPPORTED_LOCALES], CANONICAL_11_LOCALES);
  assert.equal(ssI18n.DICT.yue, undefined);
  assert.equal(ssI18n.normalizeLang('yue'), 'zh-CN');
  const keys = Object.keys(ssI18n.DICT['zh-CN']);
  for (const loc of CANONICAL_11_LOCALES) {
    assert.ok(ssI18n.DICT[loc], `side-stage-i18n missing ${loc}`);
    for (const k of keys) {
      const val = ssI18n.DICT[loc][k];
      assert.ok(typeof val === 'string' && val.length > 0, `side-stage-i18n[${loc}].${k} empty`);
      if (NON_CJK_8_LOCALES.includes(loc)) {
        assert.equal(CJK_RE.test(val), false, `side-stage-i18n[${loc}].${k} leaked CJK: "${val}"`);
      }
    }
  }

  assertCssHygiene(ssStyles.SIDE_STAGE_CSS, 'SIDE_STAGE_CSS');
  assertCssHygiene(nsStyles.NATIVE_SKIN_CSS, 'NATIVE_SKIN_CSS');
  assertCssHygiene(artPolish.ARTIFACT_POLISH_CSS, 'ARTIFACT_POLISH_CSS');

  // Hard invariant: NEVER paint [data-side-panel-body] background (preserves Browser Hole)
  assert.equal(/\[data-side-panel-body\][^}]*background/i.test(ssStyles.SIDE_STAGE_CSS), false);
  assert.equal(/\[data-side-panel-body\][^}]*background/i.test(nsStyles.NATIVE_SKIN_CSS), false);
  // Hard invariant: zero cold-blue hardcoded rgba or hex
  for (const css of [ssStyles.SIDE_STAGE_CSS, nsStyles.NATIVE_SKIN_CSS, artPolish.ARTIFACT_POLISH_CSS]) {
    assert.equal(/rgba\(\s*164\s*,\s*196\s*,\s*255/i.test(css), false);
    assert.equal(/#b6ceff|#dce6ff/i.test(css), false);
  }

  // Round 2 A1/A2/CleanShot X CSS invariants
  assert.equal(ssStyles.SIDE_STAGE_CSS.includes('.ag-ss-pod'), false, 'A1 retired .ag-ss-pod must be removed from CSS');
  assert.equal(ssStyles.SIDE_STAGE_CSS.includes('.ag-ss-hole-slot'), false, 'A1 retired .ag-ss-hole-slot must be removed from CSS');
  assert.equal(ssStyles.SIDE_STAGE_CSS.includes('.ag-ss-main-tab'), false, 'A1 retired .ag-ss-main-tab must be removed from CSS');
  assert.ok(ssStyles.SIDE_STAGE_CSS.includes('width:26px;height:26px') && ssStyles.SIDE_STAGE_CSS.includes('background:transparent'), 'A2 strip capture button must be 26x26 frameless icon');
  assert.ok(ssStyles.SIDE_STAGE_CSS.includes('box-shadow:0 0 0 9999px rgba(0,0,0,.36)'), 'Capture must use CleanShot X cutout spotlight shadow');
  assert.ok(ssStyles.SIDE_STAGE_CSS.includes('prefers-reduced-motion:reduce'), 'Side stage CSS must honor prefers-reduced-motion');

  // Hard invariant: side-stage-capture.js must NEVER set role="dialog" (triggers 2.39.0 Browser Hole blackout)
  const capSrc = fs.readFileSync(SS_CAPTURE_PATH, 'utf8');
  assert.equal(/setAttribute\(\s*['"]role['"]\s*,\s*['"]dialog['"]\s*\)/.test(capSrc), false, 'Capture layer MUST NOT set role="dialog"');

  const newFiles = [SS_I18N_PATH, SS_STYLES_PATH, SS_CAPTURE_PATH, SS_CLIENT_PATH, NS_STYLES_PATH, NS_CLIENT_PATH, ART_POLISH_PATH];
  assertFileHygiene(newFiles);
  for (const abs of newFiles) {
    const buf = fs.readFileSync(abs);
    const src = buf.toString('utf8');
    const lines = src.split('\n').length - 1;
    assert.ok(lines <= 800, `${path.basename(abs)} exceeds 800 lines (${lines})`);
    assert.ok(buf.length <= 40960, `${path.basename(abs)} exceeds 40,960 B (${buf.length})`);
    assert.equal(/\.\s*(?:innerHTML|outerHTML)\s*[+]?=(?!=)|\.\s*insertAdjacentHTML\s*\(|\bDOMParser\b|foreignObject/.test(src), false, `${path.basename(abs)} has forbidden HTML sink`);
    assert.equal(src.includes('data-browser-occluder'), false, `${path.basename(abs)} must NEVER touch data-browser-occluder`);
  }
});

test('2. M2 Side Stage Round 2: A1 retired pod/pills, A2 media routing (hidden on plain MD, 1 frameless 26px icon on visual surfaces), CleanShot X spotlight (0 role=dialog) -> shared basket', async () => {
  const { doc, win, mk } = createWave2Env('zh-CN');
  const basket = basketMod.createAnnotationBasket({ win, doc });
  win.__agPrismAnnotationBasket = basket;
  win.__agPrismSideStageI18n = ssI18n;
  win.__agPrismSideStageCss = ssStyles.SIDE_STAGE_CSS;
  win.__agPrismSideStageIcons = ssStyles.ICONS;
  win.__agPrismSideStageCapture = ssCapture;

  const sheet = mk('div');
  sheet.className = 'agy-sheet';
  const sidebarRow = mk('div');
  sidebarRow.setAttribute('data-testid', 'conversation-row-sidebar');
  sidebarRow.setAttribute('data-selected', 'true');
  sidebarRow.textContent = '视觉预览评审Ctrl+4';
  doc.body.appendChild(sidebarRow);

  const focusScope = mk('div');
  focusScope.setAttribute('data-side-panel-focus-scope', 'true');
  const strip = mk('div');
  strip.setAttribute('data-side-panel-strip', '1');
  const hostTab = mk('button');
  hostTab.textContent = 'Preview Tab';
  const nativeRightGroup = mk('div');
  const maxToggle = mk('button');
  maxToggle.setAttribute('data-testid', 'toggle-maximize-pane');
  nativeRightGroup.appendChild(maxToggle);
  strip.appendChild(hostTab);
  strip.appendChild(nativeRightGroup);

  const panelBody = mk('div');
  panelBody.setAttribute('data-side-panel-body', '1');
  focusScope.appendChild(strip);
  focusScope.appendChild(panelBody);
  sheet.appendChild(focusScope);
  doc.body.appendChild(sheet);

  const ctl = ssClient.createSideStageController({ win, doc, basket });
  try {
    // Dual-pane mode -> strictly 0 injected strip controls
    assert.equal(ctl.isMaximized(), false);
    assert.equal(strip.querySelector('[data-ag-ss-act="annotate"]'), null);

    // Enter fullscreen on plain-text Markdown Artifact -> A1 retired (0 pod/exit/main-tab) & A2 yields strip to native blue + comments!
    const artView = mk('div');
    artView.setAttribute('data-testid', 'artifact-view');
    const mdRoot = mk('div');
    mdRoot.setAttribute('data-markdown-root', '1');
    const p = mk('p'); p.textContent = 'Plain markdown body';
    mdRoot.appendChild(p);
    // Live regression: Prism Rim mounts <canvas class="ag-cs-prism-rim-cv"> inside TOC/flyout; MUST NOT trigger visual surface!
    const rimCv = mk('canvas');
    rimCv.className = 'ag-cs-prism-rim-cv';
    artView.appendChild(rimCv);
    artView.appendChild(mdRoot);
    panelBody.appendChild(artView);

    sheet.setAttribute('data-side-panel-maximized', 'true');
    ctl.syncStageNow();
    assert.equal(ctl.isMaximized(), true);
    assert.equal(basket.getOwnerCount(), 1);
    assert.equal(ctl.isVisualCaptureSurface(), false, 'Plain-text MD Artifact must not claim strip capture icon');
    assert.equal(strip.querySelector('[data-ag-ss-act="annotate"]'), null, 'Plain-text MD strip must stay 100% pure native');
    assert.equal(strip.querySelector('[data-ag-ss-act="main-tab"]'), null, 'A1 retired main-tab must never mount');
    assert.ok(strip.querySelector('[data-ag-ss-main-tab-btn="1"]'), 'Round 6 Module 4 equal-rank [Main Chat] tab mounts in fullscreen strip');
    assert.equal(strip.querySelector('[data-ag-ss-act="exit-fullscreen"]'), null, 'A1 retired duplicate exit pill must never mount');
    assert.equal(strip.querySelector('[data-ag-ss-act="toggle-pod"]'), null, 'A1 retired mini pod toggle must never mount');
    assert.equal(doc.querySelector('[data-ag-ss-pod="1"]'), null, 'A1 retired mini pod must never mount');
    assert.equal(doc.querySelector('[data-ag-ss-hole-slot="1"]'), null, 'A1 retired hole slot must never mount');

    // Even on plain-text MD, context menu can invoke startCapture() on demand!
    assert.equal(ctl.startCapture(), true, 'startCapture() must remain callable on demand');
    assert.ok(doc.querySelector('[data-ag-ss-capture="1"]'));
    ctl.closeCapture();
    assert.equal(doc.querySelector('[data-ag-ss-capture="1"]'), null);

    // Switch to visual surface (Browser Hole) -> mounts single 26x26 frameless micro-icon directly BEFORE toggle-maximize-pane
    doc.body.setAttribute('data-has-browser-hole', 'true');
    ctl.syncStageNow();
    assert.equal(ctl.isVisualCaptureSurface(), true);
    const capBtn = strip.querySelector('[data-ag-ss-act="annotate"]');
    assert.ok(capBtn, 'Browser Hole visual surface must mount 1 frameless capture icon');
    assert.equal(capBtn.className, 'ag-ss-icon-btn');
    assert.equal(capBtn.textContent, '', 'Capture button must be pure linear micro-icon with 0 text');
    assert.ok(capBtn.querySelector('svg'), 'Capture icon must render SVG');
    assert.equal(nativeRightGroup.children.indexOf(capBtn), nativeRightGroup.children.indexOf(maxToggle) - 1, 'Capture icon must sit immediately left of toggle-maximize-pane');
    assert.equal(doc.querySelector('[data-browser-occluder]'), null, 'MUST NEVER stamp data-browser-occluder');

    // Open CleanShot X visual capture -> 0 role="dialog", cutout spotlight activates during drag & clears on commit
    capBtn.click();
    const capLayer = doc.querySelector('[data-ag-ss-capture="1"]');
    assert.ok(capLayer, 'Capture overlay must open');
    assert.equal(capLayer.getAttribute('role'), null, 'Capture layer MUST NOT set role="dialog" (prevents 2.39.0 pitch-black blackout)');
    assert.equal(capLayer.classList.contains('has-spotlight'), false, 'Pre-drag layer stays light ambient without spotlight');

    capLayer.dispatchEvent(new win.Event('pointerdown', { button: 0, clientX: 120, clientY: 140 }));
    assert.equal(capLayer.classList.contains('has-spotlight'), true, 'Dragging activates CleanShot X spotlight mode');
    const draftBox = capLayer.querySelector('.ag-ss-cap-box');
    assert.equal(draftBox.classList.contains('is-spotlight'), true, 'Active box casts cutout spotlight');
    win.dispatchEvent(new win.Event('pointermove', { clientX: 320, clientY: 260 }));
    win.dispatchEvent(new win.Event('pointerup', { clientX: 320, clientY: 260 }));

    const ta = capLayer.querySelector('.ag-ss-cap-ta');
    assert.ok(ta, 'Dragging a box must open inline note editor');
    ta.value = '按钮对比度偏低';
    capLayer.querySelector('[data-ag-ss-cap-save="1"]').click();

    assert.equal(capLayer.classList.contains('has-spotlight'), false, 'Committed box clears layer spotlight for box #2');
    assert.equal(draftBox.classList.contains('is-spotlight'), false, 'Committed box removes 9999px spotlight shadow');

    const items = basket.list();
    assert.equal(items.length, 1);
    assert.equal(items[0].kind, 'visual-box');
    assert.equal(items[0].badge, '①');
    assert.equal(items[0].note, '按钮对比度偏低');
    assert.ok(doc.querySelector('.ag-ab-dock'), 'Shared M2/M3 basket dock must render above capture layer');

    // Non-browser-hole visual surfaces: iframe / standalone img / diff-view also route true
    doc.body.removeAttribute('data-has-browser-hole');
    artView.remove();
    const imgPreview = mk('img');
    panelBody.appendChild(imgPreview);
    ctl.syncStageNow();
    assert.equal(ctl.isVisualCaptureSurface(), true, 'Standalone image preview must show capture icon');

    // Hot-disabling sideStage unmounts <style> & releases basket; re-enabling with legacy sideStageMiniPod:true stays A1-clean (0 pod)
    ctl.sync({ sideStage: 'off' });
    assert.equal(doc.getElementById(ssStyles.STYLE_ID), null, 'sync({ sideStage: "off" }) must remove #ag-prism-side-stage-css');
    assert.equal(basket.getOwnerCount(), 0, 'sync({ sideStage: "off" }) must release side-stage basket ref');
    ctl.sync({ sideStage: 'on', sideStageMiniPod: true });
    assert.ok(doc.getElementById(ssStyles.STYLE_ID), 'Re-enabling sideStage must remount style');
    assert.equal(basket.getOwnerCount(), 1, 'Re-enabling sideStage must re-acquire basket ref');
    assert.equal(doc.querySelector('[data-ag-ss-pod="1"]'), null, 'Legacy sideStageMiniPod:true must remain harmless no-op after A1 retirement');
  } finally {
    ctl.destroy();
  }
  assert.equal(basket.getOwnerCount(), 0, 'destroy() must release side-stage basket ref');
  assert.equal(strip.querySelector('[data-ag-ss-act="annotate"]'), null);
});

test('3. M6 Native Skin Plan A aligns with style.css tokens, enforces anti-slop/anti-double-frame, wires bootCfg attrs & cleans 0 residue', () => {
  const { doc, win } = createWave2Env('zh-CN');
  const css = nsStyles.NATIVE_SKIN_CSS;

  // Hygiene & anti-slop contracts
  assert.equal(/[^\x09\x0a\x0d\x20-\x7e]/.test(css), false, 'NATIVE_SKIN_CSS must stay pure ASCII');
  assert.equal(/:has\(/i.test(css), false, 'NATIVE_SKIN_CSS must contain zero :has(');
  assert.equal(/border-left:\s*2\.5px/i.test(css), false, 'Must remove decorative 2.5px warning left stripe');
  assert.equal(/#60a5fa|#f1f5f9|--ag-prism-glass-sheen/i.test(css), false, 'Must remove cold-blue hardcodes & plastic glass-sheen');
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/i.test(fs.readFileSync(NS_CLIENT_PATH, 'utf8')), false);

  for (const sel of [
    'settings-sidebar', 'settings-nav-item-', 'settings-search-input', 'settings-search-results',
    'settings-search-empty', 'settings-main-scroller', 'settings-app-version-card', 'api-keys-section', 'voice-settings-',
    '.rounded-xl', '.bg-card',
    'diff-view-mode-trigger', 'diff-view-mode-option', 'diff-gutter-strip', 'file-diff-accordion-toggle',
    'vcs-commit-message', 'vcs-commit-submit', 'vcs-primary-action', 'file-tree-vcs-dot',
    'inline-permission-card', 'computer-confirmation-card', 'computer-permissions-card',
    '.agy-takeover-frame', 'interaction-takeover-card',
    'input-box-notification-card', 'workspace-trust-modal', 'workspace-trust-banner',
    'fork-banner-deleted-parent', 'archived-chat-banner',
  ]) {
    assert.ok(css.includes(sel), `NATIVE_SKIN_CSS missing required selector: ${sel}`);
  }

  // Coherent style.css tokens + config contract rules
  for (const tok of ['var(--_k0', 'var(--_kb', 'var(--primary)', 'var(--ag-ns-cta-bg)', 'var(--ag-ns-rc)']) {
    assert.ok(css.includes(tok), `NATIVE_SKIN_CSS missing coherent token: ${tok}`);
  }
  assert.ok(css.includes('[data-ag-ns-corner="sharp"]') && css.includes('[data-ag-ns-corner="soft"]'));
  assert.ok(css.includes('[data-ag-ns-accent="mono"]') && css.includes(':not([data-ag-ns-palette="host"])'));
  assert.match(css, /\.agy-takeover-frame[^}]*background:transparent !important;border:0 !important;box-shadow:none !important/);

  const ctl = nsClient.createNativeSkinController({
    win, doc, css,
    palette: 'warm', accentTone: 'mono', cornerStyle: 'sharp',
  });
  assert.equal(ctl.isMounted(), true);
  assert.ok(doc.getElementById(nsStyles.STYLE_ID));
  assert.equal(doc.documentElement.getAttribute('data-ag-prism-native-skin'), '1');
  assert.equal(doc.documentElement.getAttribute('data-ag-ns-palette'), 'warm');
  assert.equal(doc.documentElement.getAttribute('data-ag-ns-accent'), 'mono');
  assert.equal(doc.documentElement.getAttribute('data-ag-ns-corner'), 'sharp');

  ctl.sync({ palette: 'host', accentTone: 'follow', cornerStyle: 'soft' });
  assert.equal(doc.documentElement.getAttribute('data-ag-ns-palette'), 'host');
  assert.equal(doc.documentElement.getAttribute('data-ag-ns-accent'), 'follow');
  assert.equal(doc.documentElement.getAttribute('data-ag-ns-corner'), 'soft');
  assert.equal(ctl.getDebugState().palette, 'host');

  ctl.sync({ nativeSkin: 'off' });
  assert.equal(ctl.isMounted(), false);
  assert.equal(doc.getElementById(nsStyles.STYLE_ID), null);
  for (const attr of ['data-ag-prism-native-skin', 'data-ag-ns-palette', 'data-ag-ns-accent', 'data-ag-ns-corner']) {
    assert.equal(doc.documentElement.getAttribute(attr), null, `Must remove ${attr} when disabled`);
  }

  ctl.sync({ nativeSkin: 'on', palette: 'obsidian', accentTone: 'follow', cornerStyle: 'balanced' });
  assert.equal(ctl.isMounted(), true);
  assert.equal(doc.documentElement.getAttribute('data-ag-ns-corner'), 'default');

  ctl.destroy();
  assert.equal(doc.getElementById(nsStyles.STYLE_ID), null);
  for (const attr of ['data-ag-prism-native-skin', 'data-ag-ns-palette', 'data-ag-ns-accent', 'data-ag-ns-corner']) {
    assert.equal(doc.documentElement.getAttribute(attr), null, `Must remove ${attr} on destroy`);
  }

  // Also verify channel teardown cleans all 4 attributes and style elements
  const { NATIVE_SKIN_REMOVE_EXPRESSION } = require(path.join(ROOT, 'src', 'channels', 'builders-ch28-ch29.cjs'));
  for (const attr of ['data-ag-prism-native-skin', 'data-ag-ns-palette', 'data-ag-ns-accent', 'data-ag-ns-corner']) {
    assert.ok(NATIVE_SKIN_REMOVE_EXPRESSION.includes(attr), `Teardown must clear ${attr}`);
  }
});

test('4. M5 Native Artifact non-invasive polish (74ch + YAML Frontmatter pill + collapsible TOC, preserving Proceed) & Aux ?embed=aux contract', () => {
  const { doc, win, mk } = createWave2Env('zh-CN');
  const art = mk('div');
  art.setAttribute('data-testid', 'artifact-view');
  const body = mk('div');
  body.className = 'prose';
  const fmPre = mk('pre');
  fmPre.textContent = '---\ntitle: Wave 2 Plan\nowner: fe-lead\nstatus: active\n---';
  const h1 = mk('h1'); h1.textContent = 'Architecture';
  const h2 = mk('h2'); h2.textContent = 'Optics Contract';
  const h3 = mk('h3'); h3.textContent = 'Browser Hole Safety';
  let scrolled = 0;
  h2.scrollIntoView = () => { scrolled++; };
  const proceedBtn = mk('button');
  proceedBtn.setAttribute('data-testid', 'artifact-proceed-button');
  let proceedClicked = 0;
  proceedBtn.click = () => { proceedClicked++; };

  body.appendChild(fmPre);
  body.appendChild(h1);
  body.appendChild(h2);
  body.appendChild(h3);
  art.appendChild(body);
  art.appendChild(proceedBtn);
  doc.body.appendChild(art);

  const ctl = artPolish.createArtifactPolishController({ win, doc });
  try {
    assert.equal(ctl.sync(doc), 1);
    assert.equal(art.getAttribute('data-ag-artifact-polished'), '1');

    // YAML frontmatter collapsed into pill without deleting raw block
    const fmPill = art.querySelector('[data-ag-artifact-fm="1"]');
    assert.ok(fmPill, 'Frontmatter pill must mount');
    assert.equal(fmPre.hidden, true, 'Frontmatter block must be hidden initially');
    assert.equal(fmPre.parentNode, body, 'Original frontmatter node must remain intact in DOM');
    fmPill.click();
    assert.equal(fmPre.hidden, false, 'Clicking pill must expand frontmatter');

    // Collapsible right TOC jumps smoothly and carries prism-reflect="bottom"
    const toc = art.querySelector('[data-ag-artifact-toc="1"]');
    assert.ok(toc, 'TOC must mount when >= 2 headings exist');
    assert.equal(toc.getAttribute('data-ag-cs-prism-box'), '1');
    assert.equal(toc.getAttribute('data-ag-cs-prism-reflect'), 'bottom');
    const items = toc.querySelectorAll('.ag-art-toc-item');
    assert.equal(items.length, 3);
    items[1].click();
    assert.equal(scrolled, 1);

    // Proceed approval button remains 100% intact & clickable
    proceedBtn.click();
    assert.equal(proceedClicked, 1);
  } finally {
    ctl.destroy();
  }
  assert.equal(fmPre.hidden, false, 'destroy() must restore hidden frontmatter block');
  assert.equal(art.querySelector('[data-ag-artifact-toc="1"]'), null);
  assert.equal(doc.getElementById(artPolish.STYLE_ID), null);

  // Verify omni-client & omni-aux-overlay M5 contract
  const omniClientSrc = fs.readFileSync(OMNI_CLIENT_PATH, 'utf8');
  const auxOverlaySrc = fs.readFileSync(AUX_OVERLAY_PATH, 'utf8');
  assert.ok(/md:\s*'markdown'/.test(omniClientSrc) && /yaml:\s*'data'/.test(omniClientSrc), 'omni-client must register md/json/yaml preview kinds');
  assert.ok(omniClientSrc.includes('data-split-transition'), 'omni-client must watch data-split-transition');
  assert.ok(auxOverlaySrc.includes("embed: 'aux'"), 'omni-aux-overlay must pass embed=aux to viewer URL');
  assert.ok(auxOverlaySrc.includes('[data-side-panel-body]') && auxOverlaySrc.includes('[data-side-panel-maximized]'), 'omni-aux-overlay must expand anchor to side-panel-body / maximized');
});

test('5. Round 3: visual-capture-rpc Page.captureScreenshot gate + clip validation & spotlight 160ms transition', async () => {
  const { handleVisualCaptureRpcBinding } = await import('../src/daemon/visual-capture-rpc.mjs');
  const ssCss = fs.readFileSync(path.join(ROOT, 'vendor', 'side-stage', 'side-stage-styles.js'), 'utf8');
  assert.ok(ssCss.includes('transition:border-color .16s cubic-bezier(.16,1,.3,1),box-shadow .16s'), 'spotlight box must have 160ms GPU transition');

  const sent = [];
  const evals = [];
  const fakeEntry = {
    sidebarDocument: 1,
    contextFrames: new Map([[42, 'main-frame']]),
    session: {
      closed: false,
      async send(method, params) { sent.push({ method, params }); return { data: 'QUJD' }; },
    },
  };
  const fakeRpc = { getCdp: () => ({ readConfig: () => ({ sideStage: 'on' }), shouldEnableSideStage: () => true }) };

  // Untrusted context must silently drop
  let res = await handleVisualCaptureRpcBinding(fakeRpc, fakeEntry, JSON.stringify({ reqId: 1, action: 'capture' }), 42, {
    isTrustedHostContext: () => false,
    sendFireAndForgetEval: async (_s, expr) => evals.push(expr),
  });
  assert.equal(res, undefined);
  assert.equal(sent.length, 0);

  // Invalid clip rejected cleanly
  res = await handleVisualCaptureRpcBinding(fakeRpc, fakeEntry, JSON.stringify({ reqId: 2, action: 'capture', clip: { width: 9999, height: 100 } }), 42, {
    isTrustedHostContext: () => true,
    sendFireAndForgetEval: async (_s, expr) => evals.push(expr),
  });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'invalid_clip');

  // Valid capture calls Page.captureScreenshot & resolves via window.__agPrismVisualCaptureResolve
  res = await handleVisualCaptureRpcBinding(fakeRpc, fakeEntry, JSON.stringify({ reqId: 3, action: 'capture', clip: { x: 10, y: 20, width: 120, height: 80, scale: 3 } }), 42, {
    isTrustedHostContext: () => true,
    sendFireAndForgetEval: async (_s, expr) => evals.push(expr),
  });
  assert.equal(res.ok, true);
  assert.equal(res.base64, 'QUJD');
  assert.equal(sent[0].method, 'Page.captureScreenshot');
  assert.deepEqual(sent[0].params.clip, { x: 10, y: 20, width: 120, height: 80, scale: 2 });
  assert.ok(evals.some((e) => e.includes('window.__agPrismVisualCaptureResolve?.(3,')));
});

test('6. Round 6: click-to-pin 24px badge, stage rect clamp, hover echo, and [Main Chat] fullscreen tab without closing fullscreen', () => {
  const { doc, win, mk } = createWave2Env('zh-CN');
  const basket = basketMod.createAnnotationBasket({ win, doc, lang: 'zh-CN' });
  win.__agPrismAnnotationBasket = basket;
  win.__agPrismSideStageCss = ssStyles.SIDE_STAGE_CSS;
  win.__agPrismSideStageIcons = ssStyles.ICONS;
  win.__agPrismSideStageCapture = ssCapture;

  const sheet = mk('div');
  sheet.className = 'agy-sheet';
  sheet.setAttribute('data-side-panel-maximized', 'true');
  const focusScope = mk('div');
  focusScope.setAttribute('data-side-panel-focus-scope', 'true');
  const strip = mk('div');
  strip.setAttribute('data-side-panel-strip', '1');
  const tabRow = mk('div');
  const hostTab = mk('button');
  hostTab.setAttribute('role', 'tab');
  hostTab.setAttribute('data-tab-id', 'tab-preview');
  hostTab.textContent = 'Preview';
  tabRow.appendChild(hostTab);
  strip.appendChild(tabRow);

  const panelBody = mk('div');
  panelBody.setAttribute('data-side-panel-body', '1');
  panelBody.getBoundingClientRect = () => ({ left: 100, top: 80, right: 900, bottom: 720, width: 800, height: 640 });
  const img = mk('img');
  panelBody.appendChild(img);
  focusScope.appendChild(strip);
  focusScope.appendChild(panelBody);
  sheet.appendChild(focusScope);
  doc.body.appendChild(sheet);

  const ctl = ssClient.createSideStageController({ win, doc, basket });
  try {
    // 1) Module 4: equal-rank [Main Chat] tab toggles sheet[data-ag-prism-main-tab="1"] while keeping maximized='true'
    const mainBtn = strip.querySelector('[data-ag-ss-main-tab-btn="1"]');
    assert.ok(mainBtn, 'Equal-rank [Main Chat] tab must mount inside tab bar');
    assert.equal(tabRow.children[0], mainBtn, '[Main Chat] tab must sit at left edge alongside native tabs');
    mainBtn.click();
    assert.equal(sheet.getAttribute('data-ag-prism-main-tab'), '1');
    assert.equal(sheet.getAttribute('data-side-panel-maximized'), 'true', 'Switching to [Main Chat] must NEVER exit fullscreen');
    // P1-1: clicking close button inside background tab must NOT switch out of [Main Chat]
    const closeBtn = mk('button');
    closeBtn.setAttribute('aria-label', 'Close tab');
    hostTab.appendChild(closeBtn);
    strip.dispatchEvent(new win.Event('click', { target: closeBtn }));
    assert.equal(sheet.getAttribute('data-ag-prism-main-tab'), '1', 'Close button on background tab must keep [Main Chat] active');
    hostTab.click();
    strip.dispatchEvent(new win.Event('click', { target: hostTab }));
    assert.equal(sheet.getAttribute('data-ag-prism-main-tab'), null, 'Clicking native side tab restores preview cleanly');
    // P1-1: clicking new-tab '+' clears [Main Chat] mode
    mainBtn.click();
    assert.equal(sheet.getAttribute('data-ag-prism-main-tab'), '1');
    const newTabBtn = mk('button');
    newTabBtn.setAttribute('data-testid', 'side-panel-new-tab-button');
    strip.appendChild(newTabBtn);
    strip.dispatchEvent(new win.Event('click', { target: newTabBtn }));
    assert.equal(sheet.getAttribute('data-ag-prism-main-tab'), null, 'New tab + button must clear [Main Chat] mode');

    // 2) Module 2: mousedown outside stageRect is rejected; <6px click inside stageRect drops 24px pin
    assert.equal(ctl.startCapture(), true);
    const layer = doc.querySelector('[data-ag-ss-capture="1"]');
    layer.dispatchEvent(new win.Event('pointerdown', { button: 0, clientX: 20, clientY: 20 }));
    assert.equal(layer.querySelector('.ag-ss-cap-box'), null, 'Out-of-stage pointerdown must be rejected');

    layer.dispatchEvent(new win.Event('pointerdown', { button: 0, clientX: 300, clientY: 250 }));
    win.dispatchEvent(new win.Event('pointerup', { clientX: 302, clientY: 251 }));
    const ta = layer.querySelector('.ag-ss-cap-ta');
    assert.ok(ta, '<6px click-to-pin must open inline editor');
    ta.value = '这里图标太小';
    layer.querySelector('[data-ag-ss-cap-save="1"]').click();

    const pins = layer.querySelectorAll('.ag-ss-cap-pin');
    assert.equal(pins.length, 1, 'Confirmed annotation collapses into single 24px pin');
    assert.equal(pins[0].textContent, '①');
    assert.equal(layer.querySelector('.ag-ss-cap-box'), null, 'Confirmed box must collapse cleanly (only hover echo + pin remain)');
    assert.equal(basket.list().length, 1);
    assert.equal(basket.list()[0].meta?.isPoint, true);

    // Clicking existing pin edits it cleanly instead of nesting box-inside-box
    pins[0].click();
    assert.equal(layer.querySelectorAll('.ag-ss-cap-pin').length, 1);
    const editTa = layer.querySelector('.ag-ss-cap-ta');
    assert.equal(editTa.value, '这里图标太小');
    editTa.value = '这里图标偏小';
    layer.querySelector('[data-ag-ss-cap-save="1"]').click();
    assert.equal(basket.list().length, 1);
    assert.equal(basket.list()[0].note, '这里图标偏小');
  } finally {
    ctl.destroy();
  }
});

test('7. Wave 4 Slice 4-A: side-stage two-tier DOM Bus observation, maximized-only local MO & doc.hidden visibility coalescing', async () => {
  const { doc, win, mk } = createWave2Env('zh-CN');
  const docListeners = new Map();
  doc.hidden = false;
  doc.addEventListener = (t, fn) => { if (!docListeners.has(t)) docListeners.set(t, []); docListeners.get(t).push(fn); };
  doc.removeEventListener = (t, fn) => { const a = docListeners.get(t); if (a) docListeners.set(t, a.filter((f) => f !== fn)); };
  doc.dispatchEvent = (ev) => { for (const fn of [...(docListeners.get(ev.type) || [])]) fn(ev); };

  const moList = [];
  class MockMO {
    constructor(cb) { this.cb = cb; this.observed = []; this.disconnected = false; moList.push(this); }
    observe(target, opts) { this.observed.push({ target, opts }); }
    disconnect() { this.disconnected = true; }
    trigger(recs) { this.cb(recs); }
  }
  win.MutationObserver = MockMO;

  const busSubs = [];
  const busUnsubbedIds = [];
  win.__agDomBus = {
    subscribe(id, cb, opts) {
      busSubs.push({ id, cb, opts });
      return () => { busUnsubbedIds.push(id); };
    },
  };

  const sheet = mk('div');
  sheet.className = 'agy-sheet';
  const strip = mk('div'); strip.setAttribute('data-side-panel-strip', '1');
  const panelBody = mk('div'); panelBody.setAttribute('data-side-panel-body', '1');
  sheet.appendChild(strip);
  sheet.appendChild(panelBody);
  doc.body.appendChild(sheet);

  const ctl = ssClient.createSideStageController({ win, doc });
  try {
    assert.equal(busSubs.length, 2);
    const rootSub = busSubs.find((s) => s.id === 'side-stage-root');
    const guardSub = busSubs.find((s) => s.id === 'side-stage-sheet-guard');
    assert.ok(rootSub, 'Must subscribe side-stage-root');
    assert.equal(rootSub.opts.priority, 'high');
    assert.deepEqual(rootSub.opts.observeOptions, {
      childList: false, subtree: false, attributes: true,
      attributeFilter: ['data-side-panel-maximized', 'data-has-browser-hole', 'data-has-drawer-browser-hole', 'data-ag-cs-lang'],
    });
    assert.ok(guardSub, 'Must subscribe side-stage-sheet-guard');
    assert.equal(guardSub.opts.priority, 'low');
    assert.equal(guardSub.opts.throttleMs, 250);
    assert.deepEqual(guardSub.opts.observeOptions, { childList: true, subtree: true });
    assert.equal(ctl.getDebugState().usingDomBus, true);
    assert.equal(ctl.getDebugState().hasMaxObserver, false, 'Scoped local MO must NOT attach when not maximized');

    // Entering maximized attaches scoped local MO ({ childList: true }) ONLY on strip & body
    sheet.setAttribute('data-side-panel-maximized', 'true');
    ctl.syncStageNow();
    assert.equal(ctl.getDebugState().hasMaxObserver, true);
    const localMo = moList.find((m) => m.observed.some((o) => o.target === strip));
    assert.ok(localMo);
    assert.deepEqual(localMo.observed.map((o) => [o.target, o.opts]), [
      [strip, { childList: true }],
      [panelBody, { childList: true }],
    ]);

    // Exiting maximized disconnects scoped local MO immediately
    sheet.removeAttribute('data-side-panel-maximized');
    ctl.syncStageNow();
    assert.equal(localMo.disconnected, true, 'Exiting maximized must immediately disconnect scoped local MO');
    assert.equal(ctl.getDebugState().hasMaxObserver, false);

    // doc.hidden === true defers scheduleSync() and coalesces 1 sync on visibilitychange
    doc.hidden = true;
    sheet.setAttribute('data-side-panel-maximized', 'true');
    rootSub.cb([{ type: 'attributes', target: doc.body, attributeName: 'data-has-browser-hole' }]);
    rootSub.cb([{ type: 'attributes', target: doc.documentElement, attributeName: 'data-ag-cs-lang' }]);
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(ctl.getDebugState().hasMaxObserver, false, 'Hidden document must defer scheduled sync');

    doc.hidden = false;
    doc.dispatchEvent({ type: 'visibilitychange' });
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(ctl.getDebugState().hasMaxObserver, true, 'Returning visible must flush coalesced sync once');
  } finally {
    ctl.destroy();
  }
  assert.deepEqual(busUnsubbedIds.sort(), ['side-stage-root', 'side-stage-sheet-guard'], 'destroy() must unsubscribe both __agDomBus channels');
  assert.equal(docListeners.get('visibilitychange')?.length || 0, 0, 'destroy() must remove visibilitychange listener');

  // Fallback MO when __agDomBus is unavailable observes doc.documentElement with childList:false, subtree:false
  delete win.__agDomBus;
  moList.length = 0;
  sheet.removeAttribute('data-side-panel-maximized');
  const ctlFb = ssClient.createSideStageController({ win, doc });
  try {
    const rootFbMo = moList.find((m) => m.observed.some((o) => o.target === doc.documentElement));
    assert.ok(rootFbMo, 'Fallback MO must observe doc.documentElement when __agDomBus is absent');
    assert.deepEqual(rootFbMo.observed[0].opts, {
      childList: false, subtree: false, attributes: true,
      attributeFilter: ['data-side-panel-maximized', 'data-has-browser-hole', 'data-has-drawer-browser-hole', 'data-ag-cs-lang'],
    });
  } finally {
    ctlFb.destroy();
  }
});

test('8. Wave 5 Slice 5-A: cold start on .agy-home (no .agy-sheet) -> late-mounted .agy-sheet binds observer, short-circuits O(1) while connected, and mounts [Main Chat] & [Visual Capture]', async () => {
  const { doc, win, mk } = createWave2Env('zh-CN');
  const basket = basketMod.createAnnotationBasket({ win, doc, lang: 'zh-CN' });
  win.__agPrismAnnotationBasket = basket;
  win.__agPrismSideStageI18n = ssI18n;
  win.__agPrismSideStageCss = ssStyles.SIDE_STAGE_CSS;
  win.__agPrismSideStageIcons = ssStyles.ICONS;
  win.__agPrismSideStageCapture = ssCapture;

  const moList = [];
  class MockMO {
    constructor(cb) { this.cb = cb; this.observed = []; this.disconnected = false; moList.push(this); }
    observe(target, opts) { this.observed.push({ target, opts }); }
    disconnect() { this.disconnected = true; }
    trigger(recs) { this.cb(recs); }
  }
  win.MutationObserver = MockMO;

  const busSubs = new Map();
  let guardUnsubCount = 0;
  win.__agDomBus = {
    subscribe(id, cb, opts) {
      busSubs.set(id, { id, cb, opts });
      return () => { if (id === 'side-stage-sheet-guard') guardUnsubCount++; };
    },
  };

  // Cold start on .agy-home: NO .agy-sheet exists yet
  const home = mk('div');
  home.className = 'agy-home';
  doc.body.appendChild(home);

  const ctl = ssClient.createSideStageController({ win, doc, basket });
  try {
    assert.equal(doc.querySelector('.agy-sheet'), null);
    assert.equal(moList.length, 0, 'No sheet MO should be attached while on .agy-home');
    assert.ok(busSubs.has('side-stage-sheet-guard'), 'Sheet guard subscription must be active on cold start');

    // User enters a conversation -> .agy-sheet mounts (initially non-maximized)
    home.remove();
    const sheet = mk('div');
    sheet.className = 'agy-sheet';
    const strip = mk('div');
    strip.setAttribute('data-side-panel-strip', '1');
    const hostTab = mk('button');
    hostTab.setAttribute('role', 'tab');
    hostTab.setAttribute('data-tab-id', 'tab-1');
    strip.appendChild(hostTab);
    const maxToggle = mk('button');
    maxToggle.setAttribute('data-testid', 'toggle-maximize-pane');
    strip.appendChild(maxToggle);
    const panelBody = mk('div');
    panelBody.setAttribute('data-side-panel-body', '1');
    const img = mk('img');
    panelBody.appendChild(img);
    sheet.appendChild(strip);
    sheet.appendChild(panelBody);
    doc.body.appendChild(sheet);

    // Guard mutation fires when .agy-sheet appears -> binds sheetMo even before maximizing
    busSubs.get('side-stage-sheet-guard').cb([{ type: 'childList', target: doc.body }]);
    const sheetMo = moList.find((m) => m.observed.some((o) => o.target === sheet));
    assert.ok(sheetMo, 'Late-mounted .agy-sheet must get sheetMo bound immediately via sheet guard');

    // O(1) dual-pointer short-circuit: subsequent guard mutations while connected perform 0 querySelector calls
    const origQs = doc.querySelector.bind(doc);
    let qsCalls = 0;
    doc.querySelector = (...args) => { qsCalls++; return origQs(...args); };
    busSubs.get('side-stage-sheet-guard').cb([{ type: 'childList', target: doc.body }]);
    busSubs.get('side-stage-sheet-guard').cb([{ type: 'childList', target: doc.body }]);
    doc.querySelector = origQs;
    assert.equal(qsCalls, 0, 'Guard callback must O(1) short-circuit with 0 querySelector calls while observedSheet is connected');

    // Now maximize the side panel -> sheetMo fires -> mounts [Main Chat] & [Visual Capture]
    sheet.setAttribute('data-side-panel-maximized', 'true');
    sheetMo.trigger([{ type: 'attributes', target: sheet, attributeName: 'data-side-panel-maximized' }]);
    await new Promise((r) => setTimeout(r, 70));

    assert.ok(strip.querySelector('[data-ag-ss-main-tab-btn="1"]'), '[Main Chat] tab must mount after cold-start -> .agy-sheet -> maximize');
    assert.ok(strip.querySelector('[data-ag-ss-act="annotate"]'), '[Visual Capture] button must mount on visual surface after cold-start -> .agy-sheet -> maximize');
  } finally {
    ctl.destroy();
  }
  assert.equal(guardUnsubCount, 1, 'destroy() must unsubscribe side-stage-sheet-guard');
});

test('9. Bug A: side-panel strip, tabs & hover-actions declare no-drag + z-index 45, preserve drag-spacer, and fix maximized last-child 46px height', () => {
  const ssCss = ssStyles.SIDE_STAGE_CSS;
  const artCss = artPolish.ARTIFACT_POLISH_CSS;
  const vtabsLayout = fs.readFileSync(path.join(ROOT, 'vendor', 'side-panel-vtabs', 'vtabs-layout.css'), 'utf8');

  assertCssHygiene(ssCss, 'SIDE_STAGE_CSS');
  assertCssHygiene(artCss, 'ARTIFACT_POLISH_CSS');
  assertCssHygiene(vtabsLayout, 'vtabs-layout.css');

  for (const [label, css] of [['SIDE_STAGE_CSS', ssCss], ['ARTIFACT_POLISH_CSS', artCss]]) {
    for (const sel of [
      '[data-side-panel-strip="true"]',
      '[data-testid="side-panel-tab-strip-scroller"]',
      '.agy-aux-tab',
      '.agy-aux-tab .agy-hover-actions',
      '.agy-aux-tab .agy-hover-actions button',
      '.ag-ss-native-tab',
      '[data-ag-vtabs-tab="1"]',
    ]) {
      assert.ok(css.includes(sel), `${label} must target ${sel}`);
    }
    assert.ok(css.includes('position:relative;z-index:45;-webkit-app-region:no-drag;app-region:no-drag;'), `${label} must elevate strip/tabs to z-index 45 with no-drag`);
    assert.ok(css.includes('[data-testid="side-panel-drag-spacer"]{-webkit-app-region:drag;app-region:drag;}'), `${label} must preserve drag-spacer app-region: drag`);
  }

  assert.ok(
    ssCss.includes('[data-testid="aux-pane-split"]>div:last-child{position:absolute !important;top:0 !important;left:0 !important;right:0 !important;bottom:auto !important;width:100% !important;max-width:none !important;height:46px !important;min-height:46px !important;z-index:45 !important;'),
    'Maximized main-tab aux-pane-split > div:last-child must enforce explicit 46px height and z-index 45'
  );
  assert.ok(vtabsLayout.includes('z-index: 45 !important;'), 'vtabs-layout.css [data-ag-vtabs-strip="1"] must elevate z-index to 45');
  assert.equal(/app-region/i.test(vtabsLayout), false, 'vtabs-layout.css must remain app-region free');
});
