// Ch22 Visual Accents + Module 2/3/4 统一契约测试：三零门禁、CSS 纯净性、9 语种/Fiber 识别、无损挂载与彻底卸载
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const visualAccents = require(path.join(ROOT, 'src', 'runtime', 'visual-accents.js'));
const i18nExtBeta4 = require(path.join(ROOT, 'src', 'runtime', 'i18n-ext-beta4.js'));
const domBus = require(path.join(ROOT, 'src', 'runtime', 'dom-bus.js'));

function createMiniDom() {
  function makeNode(tag, ns = null) {
    const attrs = new Map();
    const children = [];
    const node = {
      nodeType: 1,
      tagName: ns ? String(tag) : String(tag).toUpperCase(),
      namespaceURI: ns,
      id: '',
      className: '',
      textContent: '',
      parentNode: null,
      parentElement: null,
      children,
      childNodes: children,
      setAttribute(k, v) {
        const s = String(v);
        attrs.set(k, s);
        if (k === 'id') node.id = s;
        if (k === 'class') node.className = s;
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      hasAttribute(k) {
        return attrs.has(k);
      },
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'id') node.id = '';
        if (k === 'class') node.className = '';
      },
      appendChild(c) {
        if (c.parentNode) c.remove();
        c.parentNode = c.parentElement = node;
        children.push(c);
        return c;
      },
      insertBefore(c, ref) {
        if (c.parentNode) c.remove();
        c.parentNode = c.parentElement = node;
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, c);
        else children.push(c);
        return c;
      },
      remove() {
        if (node.parentNode) {
          const i = node.parentNode.children.indexOf(node);
          if (i >= 0) node.parentNode.children.splice(i, 1);
          node.parentNode = node.parentElement = null;
        }
      },
      querySelector(sel) {
        return queryAll(node, sel)[0] || null;
      },
      querySelectorAll(sel) {
        return queryAll(node, sel);
      },
    };
    return node;
  }

  function matchesSimple(el, part) {
    const p = part.trim();
    if (!p) return false;
    if (p.startsWith('#')) return el.id === p.slice(1);
    const mTagAttr = p.match(/^([a-zA-Z0-9_-]+)?(?:\[([^\]]+)\])?$/);
    if (!mTagAttr) return false;
    const [, tag, attrExpr] = mTagAttr;
    if (tag && el.tagName.toLowerCase() !== tag.toLowerCase()) return false;
    if (!attrExpr) return Boolean(tag);
    const mEq = attrExpr.match(/^([a-zA-Z0-9_-]+)(\^)?="([^"]*)"$/);
    if (mEq) {
      const [, k, prefix, val] = mEq;
      const actual = el.getAttribute(k);
      if (actual === null) return false;
      return prefix === '^' ? actual.startsWith(val) : actual === val;
    }
    return el.hasAttribute(attrExpr);
  }

  function queryAll(rootNode, selector) {
    const out = [];
    const groups = String(selector || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const walk = (cur) => {
      for (const ch of cur.children) {
        for (const g of groups) {
          if (matchesSimple(ch, g)) {
            if (!out.includes(ch)) out.push(ch);
            break;
          }
        }
        walk(ch);
      }
    };
    walk(rootNode);
    return out;
  }

  const html = makeNode('html');
  const head = makeNode('head');
  const body = makeNode('body');
  html.appendChild(head);
  html.appendChild(body);
  html.setAttribute('data-ag-cs-style', '1');

  const doc = {
    readyState: 'complete',
    title: 'Antigravity',
    documentElement: html,
    head,
    body,
    createElement: (tag) => makeNode(tag, null),
    createElementNS: (ns, tag) => makeNode(tag, ns),
    getElementById: (id) => queryAll(html, '#' + id)[0] || null,
    querySelector: (sel) => queryAll(html, sel)[0] || null,
    querySelectorAll: (sel) => queryAll(html, sel),
  };
  return { doc, html, head, body, makeNode };
}

test('Ch22 visualAccents: strict 0 B when classic + off, source & compiled payload within <= 800 lines / 40 KB budget', () => {
  assert.equal(typeof cdp.shouldEnableVisualAccents, 'function');
  assert.equal(typeof cdp.buildVisualAccentsExpression, 'function');
  assert.equal(typeof cdp.VISUAL_ACCENTS_REMOVE_EXPRESSION, 'string');
  assert.ok(cdp.VISUAL_ACCENTS_REMOVE_EXPRESSION.length > 0);

  const srcPath = path.join(ROOT, 'src', 'runtime', 'visual-accents.js');
  const srcText = fs.readFileSync(srcPath, 'utf8');
  const srcLines = srcText.split(/\r?\n/).length;
  const srcBytes = Buffer.byteLength(srcText, 'utf8');
  assert.ok(srcLines <= 800, `visual-accents.js line count ${srcLines} must be <= 800`);
  assert.ok(srcBytes <= 40960, `visual-accents.js size ${srcBytes} B must be <= 40,960 B`);
  assert.equal(srcText.includes('innerHTML'), false, 'visual-accents.js must contain 0 innerHTML');

  const defaultCfg = { ...cdp.DEFAULT_CONFIG };
  assert.equal(defaultCfg.userBubbleStyle, 'classic');
  assert.equal(defaultCfg.permissionIconTone, 'off');
  assert.equal(cdp.shouldEnableVisualAccents(defaultCfg), false);
  assert.equal(cdp.buildVisualAccentsExpression(defaultCfg, { noDiskCache: true }), '');

  for (const cfg of [
    { ...defaultCfg, userBubbleStyle: 'prism', permissionIconTone: 'off' },
    { ...defaultCfg, userBubbleStyle: 'aura', permissionIconTone: 'off' },
    { ...defaultCfg, userBubbleStyle: 'classic', permissionIconTone: 'duotone' },
    { ...defaultCfg, userBubbleStyle: 'prism', permissionIconTone: 'duotone' },
  ]) {
    assert.equal(cdp.shouldEnableVisualAccents(cfg), true);
    const expr = cdp.buildVisualAccentsExpression(cfg, { noDiskCache: true });
    const bytes = Buffer.byteLength(expr, 'utf8');
    assert.ok(bytes > 0 && bytes <= 40960, `Ch22 payload ${bytes} B must be within 40,960 B budget`);
    assert.doesNotThrow(() => new vm.Script(expr), 'Ch22 compiled expression must be valid JS');
    assert.equal(expr.includes('innerHTML'), false, 'Ch22 payload must contain 0 innerHTML');
  }
});

test('Ch22 visualAccents v7 CSS purity: 100% ASCII, 0 :has(, 0 backdrop-filter, 0 blur(), melt-in bubbles & mature consumer permissions', () => {
  const css = visualAccents.buildVisualAccentsCss();
  assert.equal(/[^\x00-\x7F]/.test(css), false, 'Ch22 CSS must be 100% pure ASCII');
  assert.equal(css.includes(':has('), false, 'Ch22 CSS must contain 0 :has(');
  assert.equal(/backdrop-filter/i.test(css), false, 'Ch22 bubble/icon CSS must contain 0 backdrop-filter');
  assert.equal(/\bblur\s*\(/i.test(css), false, 'Ch22 bubble/icon CSS must contain 0 blur()');
  assert.equal(/feGaussianBlur/i.test(css), false, 'Ch22 CSS must contain 0 feGaussianBlur');
  assert.equal(/overflow\s*:\s*hidden/i.test(css), false, 'Ch22 must not force overflow:hidden on bubbles/triggers');

  // v7 subtraction guardrails: 0 left neon bar, 0 footer colored backlight, 0 white core filament
  assert.equal(css.includes('-seam:'), false, 'v7 must remove left vertical neon bar seam');
  assert.equal(css.includes('-bglow:'), false, 'v7 must remove left vertical neon bar bglow');
  assert.equal(css.includes('-tpool:'), false, 'v7 must remove colored footer trigger backlight pool');
  assert.equal(css.includes('.ag-prism-va-core'), false, 'v7 must remove .ag-prism-va-core white filament');
  assert.equal(css.includes('permissions-selector-trigger"][data-ag-prism-perm-preset]::before'), false, 'v7 must not render colored ::before on footer trigger');

  // All declared custom properties must use --ag-prism-va-* namespace
  const declaredVars = [...css.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)].map((m) => m[1]);
  assert.ok(declaredVars.length >= 200, 'Expected full v7 4-theme + Mono bubble & permission token table');
  for (const v of declaredVars) {
    assert.ok(v.startsWith('--ag-prism-va-'), `Unexpected CSS var namespace in Ch22: ${v}`);
  }

  for (const required of [
    '[data-ag-cs-palette="warm"]:not([data-ag-cs-theme="light"])',
    '[data-ag-cs-theme="light"]',
    '[data-ag-cs-light-preset="alabaster"]',
    '[data-ag-cs-accent="mono"][data-ag-cs-accent="mono"]:not([data-ag-cs-theme="light"])',
    '[data-ag-cs-accent="mono"][data-ag-cs-accent="mono"][data-ag-cs-theme="light"]',
    '[data-ag-prism-bubble-style="prism"]',
    '[data-ag-prism-bubble-style="aura"]',
    '[data-ag-prism-perm-tone="duotone"]',
    '-webkit-mask-composite:xor',
    'content-box exclude',
    '240ms cubic-bezier(.22,1,.36,1)',
    'border-color:transparent!important;box-shadow:none!important',
    'radial-gradient(48px 38px at 22px 50%',
    '::before{display:none!important}',
    'z-index:-1;background:var(--ag-prism-va-rhov)',
    'background:var(--ag-prism-va-spot,none),var(--ag-prism-va-rsel);box-shadow:inset 0 1px 0 var(--ag-prism-va-rtop);opacity:1',
    'svg:is(.lucide-check,[data-testid*="check"]){color:var(--ag-prism-va-chk)!important}',
    '[data-ag-cs-perf-mode="performance"]',
    'transition-duration:0ms!important',
    'prefers-reduced-motion:reduce',
  ]) {
    assert.ok(css.includes(required), `Ch22 v7 CSS missing required rule/token: ${required}`);
  }

  // Dormant footer trigger must NOT force pill border or background at rest
  const trigRestMatch = css.match(/\[data-testid="permissions-selector-trigger"\]\[data-ag-prism-perm-preset\]\{([^}]+)\}/);
  assert.ok(trigRestMatch, 'Expected dormant footer trigger positioning rule');
  assert.equal(/border|background/i.test(trigRestMatch[1]), false, 'Dormant footer trigger must stay native borderless/transparent');

  // Single-point focus: checkmark color must be neutral theme-level only (never per-preset tinted)
  assert.equal(css.includes('-df-review-chk:'), false, 'Checkmark must stay neutral, never per-preset colored');
  assert.equal(css.includes('-df-turbo-chk:'), false, 'Checkmark must stay neutral, never per-preset colored');

  // v7 optical restraint: 0 pure-white (#FFFFFF) blowout in dark permission tokens & restrained single micro-glow
  const darkBlocks = [
    css.match(/html\[data-ag-cs-style\]\{([^}]+)\}/)?.[1] || '',
    css.match(/html\[data-ag-cs-style\]\[data-ag-cs-palette="warm"\]:not\(\[data-ag-cs-theme="light"\]\)\{([^}]+)\}/)?.[1] || '',
    css.match(/html\[data-ag-cs-style\]\[data-ag-cs-accent="mono"\]\[data-ag-cs-accent="mono"\]:not\(\[data-ag-cs-theme="light"\]\)\{([^}]+)\}/)?.[1] || '',
  ];
  for (const blk of darkBlocks) {
    assert.ok(blk.length > 0, 'Expected dark theme token block in Ch22 CSS');
    const permDecls = blk.split(';').filter((d) => d.startsWith('--ag-prism-va-df-'));
    assert.ok(permDecls.length >= 34, 'Expected full v7 permission token declarations in dark theme block');
    for (const decl of permDecls) {
      assert.equal(/#FFFFFF/i.test(decl), false, `Dark permission token must not contain pure-white #FFFFFF blowout: ${decl}`);
      if (decl.includes('-wglow:')) {
        const dsCount = (decl.match(/drop-shadow\(/g) || []).length;
        assert.equal(dsCount, 1, `v7 awakened icon micro-glow must be single-layer drop-shadow: ${decl}`);
      }
    }
  }
});

test('Ch22 preset detection cascade: data-testid -> React Fiber -> 9-locale text fallback', () => {
  // 1) data-testid detection
  assert.equal(visualAccents.detectPresetFromTestId('permissions-preset-option-request_review'), 'request_review');
  assert.equal(visualAccents.detectPresetFromTestId('permissions-preset-option-default'), 'default');
  assert.equal(visualAccents.detectPresetFromTestId('permissions-preset-option-auto'), 'auto');
  assert.equal(visualAccents.detectPresetFromTestId('permissions-preset-option-turbo'), 'turbo');
  assert.equal(visualAccents.detectPresetFromTestId('permissions-global-settings-option'), 'globe');

  // 2) React Fiber memoizedProps detection
  const fiberEl = {
    getAttribute: () => '',
    textContent: 'Unknown Label',
    __reactFiber$abc123: { return: { memoizedProps: { preset: 'turbo' } } },
  };
  assert.equal(visualAccents.detectPresetFromElement(fiberEl, true), 'turbo');

  // 3) 9-locale text fallback (zh-CN, zh-TW, en, ja, ko, es, fr, de, tr)
  const samples = [
    ['请求审查', 'request_review'],
    ['請求審查', 'request_review'],
    ['Request Review', 'request_review'],
    ['Review', 'request_review'],
    ['レビューを要求', 'request_review'],
    ['검토 요청', 'request_review'],
    ['Solicitar revisión', 'request_review'],
    ['Demander une révision', 'request_review'],
    ['Überprüfung anfordern', 'request_review'],
    ['İnceleme iste', 'request_review'],
    ['默认', 'default'],
    ['預設', 'default'],
    ['Default', 'default'],
    ['デフォルト', 'default'],
    ['기본', 'default'],
    ['Predeterminado', 'default'],
    ['Par défaut', 'default'],
    ['Standard', 'default'],
    ['Varsayılan', 'default'],
    ['自动', 'auto'],
    ['自動', 'auto'],
    ['Auto', 'auto'],
    ['オート', 'auto'],
    ['자동', 'auto'],
    ['Automático', 'auto'],
    ['Automatique', 'auto'],
    ['Automatisch', 'auto'],
    ['Otomatik', 'auto'],
    ['极速', 'turbo'],
    ['極速', 'turbo'],
    ['Turbo', 'turbo'],
    ['ターボ', 'turbo'],
    ['터보', 'turbo'],
    ['全局设置', 'globe'],
    ['Global Settings', 'globe'],
  ];
  for (const [label, expected] of samples) {
    assert.equal(visualAccents.detectPresetFromText(label), expected, `Failed 9-locale detection for "${label}"`);
  }
});

test('Ch22 v7 SF Symbols SVG geometry: 1 userSpaceOnUse satin gradient, <mask> shield cutouts, Hierarchical sparkles, 0 feGaussianBlur', () => {
  const { doc } = createMiniDom();
  const seenGradIds = new Set();
  const seenMaskIds = new Set();

  for (const kind of ['request_review', 'default', 'auto', 'turbo', 'globe']) {
    const svg = visualAccents.createDuotonePermSvg(doc, kind, 19);
    assert.equal(svg.tagName, 'svg');
    assert.equal(svg.getAttribute('viewBox'), '0 0 24 24');
    assert.equal(svg.getAttribute('data-kind'), kind);
    assert.equal(svg.getAttribute('data-ag-prism-va-icon'), '1');

    const grads = svg.querySelectorAll('linearGradient');
    assert.equal(grads.length, 1, `${kind} must define 1 satin linearGradient`);
    assert.equal(grads[0].getAttribute('gradientUnits'), 'userSpaceOnUse', `${kind} gradient must enforce userSpaceOnUse`);
    const gid = grads[0].getAttribute('id');
    assert.ok(gid && !seenGradIds.has(gid), `Gradient id must be globally unique: ${gid}`);
    seenGradIds.add(gid);

    const masks = svg.querySelectorAll('mask');
    if (kind === 'request_review' || kind === 'default') {
      assert.equal(masks.length, 1, `${kind} sculpted solid shield must use 1 <mask> cutout`);
      assert.equal(masks[0].getAttribute('maskUnits'), 'userSpaceOnUse', `${kind} mask must use userSpaceOnUse`);
      const mid = masks[0].getAttribute('id');
      assert.ok(mid && !seenMaskIds.has(mid), `Mask id must be globally unique: ${mid}`);
      seenMaskIds.add(mid);
      const shieldPaths = svg.querySelectorAll('path').filter((p) => p.getAttribute('mask') === `url(#${mid})`);
      assert.equal(shieldPaths.length, 1, `${kind} must apply mask to solid shield path`);
    } else {
      assert.equal(masks.length, 0, `${kind} does not require <mask>`);
    }

    if (kind === 'auto') {
      const paths = svg.querySelectorAll('path');
      assert.equal(paths.length, 2, 'auto sparkles must render main star + Hierarchical companion star');
      assert.equal(paths[1].getAttribute('opacity'), '0.72', 'auto companion star must use 0.72 Hierarchical opacity');
    }
    if (kind === 'turbo') {
      const paths = svg.querySelectorAll('path');
      assert.equal(paths.length, 1, 'turbo bolt.fill must render 1 sculpted solid bolt path');
      assert.equal(paths[0].getAttribute('fill'), `url(#${gid})`);
    }
    assert.equal(svg.querySelectorAll('feGaussianBlur').length, 0, 'Must contain 0 feGaussianBlur');
    assert.equal(svg.querySelectorAll('filter').length, 0, 'Must contain 0 SVG <filter>');
  }
});

test('Ch22 non-invasive mount, DOM bus sync, hot-switch, and zero-residue teardown', () => {
  const { doc, html, body, makeNode } = createMiniDom();
  const bus = domBus.createInstance(doc, {});
  const win = { document: doc, __agPrismDomBus: bus };

  // Build mock host footer trigger (icon SVG + label + chevron SVG) and permissions menu
  const trigger = makeNode('button');
  trigger.setAttribute('data-testid', 'permissions-selector-trigger');
  const trigOrigSvg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const trigLabel = makeNode('span');
  trigLabel.textContent = 'Turbo';
  const trigChevron = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  trigChevron.setAttribute('class', 'lucide-chevron-down');
  trigger.appendChild(trigOrigSvg);
  trigger.appendChild(trigLabel);
  trigger.appendChild(trigChevron);
  body.appendChild(trigger);

  const menu = makeNode('div');
  menu.setAttribute('data-testid', 'permissions-menu');
  const optAuto = makeNode('button');
  optAuto.setAttribute('data-testid', 'permissions-preset-option-auto');
  optAuto.setAttribute('aria-checked', 'true');
  const optIconSlot = makeNode('span');
  optIconSlot.setAttribute('data-icon', '1');
  const optOrigSvg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  optIconSlot.appendChild(optOrigSvg);
  optAuto.appendChild(optIconSlot);
  const optGlobal = makeNode('button');
  optGlobal.setAttribute('data-testid', 'permissions-global-settings-option');
  const globOrigSvg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  optGlobal.appendChild(globOrigSvg);
  menu.appendChild(optAuto);
  menu.appendChild(optGlobal);
  body.appendChild(menu);

  const handle = visualAccents.mountVisualAccents({
    root: win,
    doc,
    config: { userBubbleStyle: 'prism', permissionIconTone: 'duotone' },
  });

  // Verify non-invasive mount
  assert.equal(html.getAttribute('data-ag-prism-bubble-style'), 'prism');
  assert.equal(html.getAttribute('data-ag-prism-perm-tone'), 'duotone');
  assert.ok(doc.getElementById(visualAccents.STYLE_ID), 'Ch22 style tag must be mounted');
  assert.equal(trigOrigSvg.parentNode, trigger, 'Host trigger SVG must NEVER be removed');
  assert.equal(trigOrigSvg.getAttribute('data-ag-prism-va-orig-svg'), '1');
  assert.equal(trigChevron.getAttribute('data-ag-prism-va-orig-svg'), null, 'Chevron SVG must remain untouched');
  assert.equal(trigger.querySelector('svg[data-ag-prism-va-icon="1"]')?.getAttribute('data-kind'), 'turbo');
  assert.equal(optOrigSvg.parentNode, optIconSlot, 'Host menu option SVG must NEVER be removed');
  assert.equal(optOrigSvg.getAttribute('data-ag-prism-va-orig-svg'), '1');
  assert.equal(optAuto.getAttribute('data-ag-prism-perm-preset'), 'auto');
  assert.equal(optAuto.getAttribute('data-ag-prism-va-selected'), '1');
  assert.equal(optIconSlot.querySelector('svg[data-ag-prism-va-icon="1"]')?.getAttribute('data-kind'), 'auto');
  assert.equal(optGlobal.querySelector('svg[data-ag-prism-va-icon="1"]')?.getAttribute('data-kind'), 'globe');
  assert.equal(bus.getDebugState().subscriberCount, 1, 'Must subscribe via __agPrismDomBus (0 wild body MO)');

  // Idempotent rescan reuses existing SVG node without recreating
  const firstIconRef = optIconSlot.querySelector('svg[data-ag-prism-va-icon="1"]');
  handle.scanNow();
  assert.equal(optIconSlot.querySelector('svg[data-ag-prism-va-icon="1"]'), firstIconRef, 'Rescan must be idempotent');

  // Hot-switch: prism -> aura, duotone -> off (icons cleaned, bubble stays active)
  handle.sync({ userBubbleStyle: 'aura', permissionIconTone: 'off' });
  assert.equal(html.getAttribute('data-ag-prism-bubble-style'), 'aura');
  assert.equal(html.getAttribute('data-ag-prism-perm-tone'), null);
  assert.equal(doc.querySelectorAll('[data-ag-prism-va-icon]').length, 0);
  assert.equal(trigOrigSvg.getAttribute('data-ag-prism-va-orig-svg'), null, 'Host SVG restored immediately when permTone=off');
  assert.equal(bus.getDebugState().subscriberCount, 0, 'DomBus subscription detached when permTone=off');

  // Hot-switch back to classic + off triggers full auto-destroy
  handle.sync({ userBubbleStyle: 'classic', permissionIconTone: 'off' });
  assert.equal(handle.getStatus().status, 'destroyed');
  assert.equal(doc.getElementById(visualAccents.STYLE_ID), null);
  assert.equal(html.getAttribute('data-ag-prism-bubble-style'), null);
  assert.equal(html.getAttribute('data-ag-prism-perm-tone'), null);

  // Re-mount and verify VISUAL_ACCENTS_REMOVE_EXPRESSION cleans 100% of DOM & globals
  const handle2 = visualAccents.mountVisualAccents({
    root: win,
    doc,
    config: { userBubbleStyle: 'prism', permissionIconTone: 'duotone' },
  });
  win.__agPrismVisualAccents = handle2;
  win.__agPrismVisualAccentsFactory = visualAccents;
  const sb = { window: win, document: doc };
  sb.globalThis = sb;
  sb.__agPrismVisualAccents = handle2;
  sb.__agPrismVisualAccentsFactory = visualAccents;
  vm.runInNewContext(cdp.VISUAL_ACCENTS_REMOVE_EXPRESSION, sb);

  assert.equal(doc.getElementById(visualAccents.STYLE_ID), null);
  assert.equal(doc.querySelectorAll('[data-ag-prism-va-icon]').length, 0);
  assert.equal(doc.querySelectorAll('[data-ag-prism-va-orig-svg]').length, 0);
  assert.equal(doc.querySelectorAll('[data-ag-prism-perm-preset]').length, 0);
  assert.equal(html.getAttribute('data-ag-prism-bubble-style'), null);
  assert.equal(html.getAttribute('data-ag-prism-perm-tone'), null);
  assert.equal(win.__agPrismVisualAccents, undefined);
  assert.equal(sb.__agPrismVisualAccents, undefined);
  assert.equal(trigOrigSvg.parentNode, trigger, 'Host trigger SVG remains intact after teardown');
  bus.dispose();
});

test('Ch22 dockOnly i18n keys migrated out of i18n-ext-beta4 into Dock 9-locale packs with accurate copy & 0 CJK leaks', () => {
  const REMOVED_LEGACY_KEYS = [
    'setUserBubbleStyleTitle',
    'setUserBubbleStyleDesc',
    'optUserBubbleClassic',
    'optUserBubblePrism',
    'optUserBubbleAura',
    'setPermissionIconToneTitle',
    'setPermissionIconToneDesc',
    'optPermissionIconOff',
    'optPermissionIconDuotone',
  ];
  const NON_CJK = new Set(['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
  const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  const BAD_PERIODIC_RE = /微铭牌|微銘牌|click the badge|バッジをクリック|배지를 클릭|insignia|cliquez sur le badge|badge klicken|rozete tıklayın/i;
  const BAD_STROKE_RE = /135°|135deg|双色描边|雙色描邊|二色描線|듀오톤 선|trazos duotono|tracés bicolores|duoton-linien|çift ton çizgi/i;

  for (const loc of i18nExtBeta4.LOCALES) {
    const dict = i18nExtBeta4.getStrings(loc);
    for (const k of REMOVED_LEGACY_KEYS) {
      assert.equal(dict[k], undefined, `Legacy i18n-ext-beta4[${loc}].${k} must be migrated out to Dock`);
    }
    assert.equal(BAD_PERIODIC_RE.test(dict.setPeriodicPickerDesc), false, `i18n-ext-beta4[${loc}].setPeriodicPickerDesc must remove obsolete badge click wording: "${dict.setPeriodicPickerDesc}"`);
    if (NON_CJK.has(loc)) {
      assert.equal(CJK_RE.test(dict.setPeriodicPickerDesc), false, `i18n-ext-beta4[${loc}].setPeriodicPickerDesc leaked CJK`);
    }
  }

  // Load Dock 11-locale packs and verify all migrated visualAccents keys
  const dockSb = {};
  dockSb.globalThis = dockSb;
  dockSb.window = dockSb;
  for (const rel of ['dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js', 'dock-i18n-v2-vi.js', 'dock-i18n-v2-pt-br.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', rel), 'utf8'), dockSb, { filename: rel });
  }
  const DOCK_KEYS = [
    'appUserBubbleStyle', 'appUserBubbleStyleDesc', 'ao.classic', 'ao.prism', 'ao.aura',
    'appPermissionIconTone', 'appPermissionIconToneDesc', 'ao.off', 'ao.duotone',
  ];
  for (const loc of i18nExtBeta4.LOCALES) {
    const pack = dockSb.__agPrismDockI18n.packs[loc];
    assert.ok(pack, `Missing Dock i18n pack for ${loc}`);
    for (const k of DOCK_KEYS) {
      assert.ok(typeof pack[k] === 'string' && pack[k].trim().length > 0, `Dock[${loc}].${k} must be non-empty`);
      if (NON_CJK.has(loc)) {
        assert.equal(CJK_RE.test(pack[k]), false, `Dock[${loc}].${k} leaked CJK: "${pack[k]}"`);
      }
    }
    assert.equal(BAD_STROKE_RE.test(pack.appPermissionIconToneDesc), false, `Dock[${loc}].appPermissionIconToneDesc must not use stale 135deg stroke copy: "${pack.appPermissionIconToneDesc}"`);
  }
});

test('Phase 2 Ch22 perf & correctness: 300Hz streaming filter skips scans, DOM reuse cleans stale icons, menu Fiber ignores ancestor selectedPreset, and deferred DCL cancels on teardown', async () => {
  const { doc, body, makeNode } = createMiniDom();
  const bus = domBus.createInstance(doc, {});
  const win = { document: doc, __agPrismDomBus: bus };

  // Build streaming chat area + permission trigger + permissions menu
  const agentResp = makeNode('div');
  agentResp.setAttribute('data-testid', 'agent-response');
  const mdRoot = makeNode('div');
  mdRoot.className = 'markdown-body prose';
  const pre = makeNode('pre');
  const code = makeNode('code');
  pre.appendChild(code);
  mdRoot.appendChild(pre);
  agentResp.appendChild(mdRoot);
  body.appendChild(agentResp);

  const trigger = makeNode('button');
  trigger.setAttribute('data-testid', 'permissions-selector-trigger');
  const trigOrig = makeNode('svg');
  const trigLbl = makeNode('span');
  trigLbl.textContent = 'Auto';
  trigger.appendChild(trigOrig);
  trigger.appendChild(trigLbl);
  body.appendChild(trigger);

  const handle = visualAccents.mountVisualAccents({
    root: win, doc, config: { userBubbleStyle: 'classic', permissionIconTone: 'duotone' },
  });
  assert.equal(trigger.getAttribute('data-ag-prism-perm-preset'), 'auto');

  // 1) 300Hz streaming chat/code childList bursts must trigger ZERO querySelectorAll scans
  let qsaCalls = 0;
  const origQsa = doc.querySelectorAll.bind(doc);
  doc.querySelectorAll = (sel) => { qsaCalls += 1; return origQsa(sel); };

  const burst = [];
  for (let i = 0; i < 300; i += 1) {
    const tok = makeNode('span');
    tok.textContent = 't' + i;
    burst.push({ type: 'childList', target: i % 2 === 0 ? code : mdRoot, addedNodes: [tok], removedNodes: [] });
  }
  bus.replayRecords(burst);
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(qsaCalls, 0, '300Hz streaming chat/code mutations must trigger 0 document querySelectorAll scans');

  // 2) Mounting a permissions-menu portal MUST pass the filter and trigger a scan
  const menu = makeNode('div');
  menu.setAttribute('data-testid', 'permissions-menu');
  const menuFiber = { memoizedProps: { 'data-testid': 'permissions-menu', selectedPreset: 'turbo', currentPreset: 'turbo' }, stateNode: menu, return: null };
  menu.__reactFiber$test = menuFiber;

  const optUnknown = makeNode('div');
  optUnknown.setAttribute('data-testid', 'permissions-preset-option-future');
  optUnknown.__reactFiber$test = { memoizedProps: {}, return: menuFiber };
  const unkSlot = makeNode('div');
  unkSlot.setAttribute('data-icon', '1');
  const unkSvg = makeNode('svg');
  unkSlot.appendChild(unkSvg);
  const unkTxt = makeNode('span');
  unkTxt.textContent = 'Custom Policy';
  optUnknown.appendChild(unkSlot);
  optUnknown.appendChild(unkTxt);
  menu.appendChild(optUnknown);

  const optReview = makeNode('div');
  optReview.setAttribute('data-testid', 'permissions-preset-option-review');
  const revSlot = makeNode('div');
  revSlot.setAttribute('data-icon', '1');
  revSlot.appendChild(makeNode('svg'));
  optReview.appendChild(revSlot);
  menu.appendChild(optReview);
  body.appendChild(menu);

  bus.replayRecords([{ type: 'childList', target: body, addedNodes: [menu], removedNodes: [] }]);
  await new Promise((r) => setTimeout(r, 140));
  assert.ok(qsaCalls > 0, 'Mounting permissions-menu must pass DomBus filter and trigger scan');
  assert.equal(optReview.getAttribute('data-ag-prism-perm-preset'), 'request_review');
  assert.equal(optUnknown.getAttribute('data-ag-prism-perm-preset'), null, 'Unknown menu option must NOT inherit ancestor permissions-menu selectedPreset="turbo"');
  assert.equal(optUnknown.querySelector('[data-ag-prism-va-icon]'), null);

  // 3) DOM reuse / switching trigger to unknown preset must clean stale owned SVG & attributes
  trigLbl.textContent = 'Unrecognized Future Mode';
  handle.scanNow();
  assert.equal(trigger.getAttribute('data-ag-prism-perm-preset'), null, 'DOM reuse to unknown preset must remove data-ag-prism-perm-preset');
  assert.equal(trigger.querySelector('[data-ag-prism-va-icon]'), null, 'DOM reuse to unknown preset must remove stale owned SVG');
  assert.equal(trigOrig.getAttribute('data-ag-prism-va-orig-svg'), null, 'DOM reuse to unknown preset must restore host SVG visibility attribute');

  handle.destroy();
  bus.dispose();

  // 4) Deferred DOMContentLoaded listener in builder-visual-accents.cjs must cancel cleanly on teardown
  const dclListeners = new Set();
  let removedDcl = 0;
  const mockDclDoc = createMiniDom().doc;
  mockDclDoc.readyState = 'loading';
  mockDclDoc.title = 'Antigravity';
  mockDclDoc.addEventListener = (ev, fn) => { if (ev === 'DOMContentLoaded') dclListeners.add(fn); };
  mockDclDoc.removeEventListener = (ev, fn) => { if (ev === 'DOMContentLoaded' && dclListeners.delete(fn)) removedDcl += 1; };
  const dclSb = {
    document: mockDclDoc,
    location: { protocol: 'http:', href: 'http://127.0.0.1:3000/index.html', hostname: '127.0.0.1' },
    setTimeout, clearTimeout,
  };
  dclSb.window = dclSb;
  dclSb.globalThis = dclSb;
  dclSb.top = dclSb;
  dclSb.self = dclSb;
  const expr = cdp.buildVisualAccentsExpression({ userBubbleStyle: 'prism', permissionIconTone: 'duotone' });
  const bootRes = vm.runInNewContext(expr, dclSb);
  assert.equal(bootRes.status, 'deferred');
  assert.equal(dclListeners.size, 1);
  assert.equal(typeof dclSb.__agPrismVisualAccentsPending, 'function');

  vm.runInNewContext(cdp.VISUAL_ACCENTS_REMOVE_EXPRESSION, dclSb);
  assert.equal(removedDcl, 1, 'Teardown must removeEventListener pending DOMContentLoaded handler');
  assert.equal(dclListeners.size, 0);
  assert.equal(dclSb.__agPrismVisualAccentsPending, undefined);
  assert.equal(dclSb.__agPrismVisualAccents, undefined);
});

test('style.css unified Module 2 classic warm/light polish & Module 4 ::before frosted glass extraction', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  // Module 2 classic: warm dark and alabaster light define --_k0 and --_kb; light bubble uses porcelain sheen
  assert.ok(css.includes('--_k0:#1F1D1A;--_kb:#F5EBDA1B;'), 'Warm dark palette must override --_k0 and --_kb for classic bubbles');
  assert.ok(css.includes('--_k0:#FFFDF9;--_kb:#3E302021;'), 'Alabaster light palette must override --_k0 and --_kb for classic bubbles');
  assert.ok(
    css.includes(':is([data-testid="user-message-bubble"],.agy-user-bubble){background-image:linear-gradient(180deg,#FFFFFF52,#0F172A07)!important;'),
    'Light mode classic bubble must render subtle porcelain sheen instead of flat none'
  );
  // Module 4: .agy-overlay glass extracted onto independent ::before composited layer with perf/motion-off guard
  assert.ok(
    css.includes(':is(.agy-overlay:not([data-hover-card-popup]):not([data-testid="model-selector-panel"]),[data-testid="permissions-menu"],[data-testid="context-menu-popup"],[data-testid="context-menu-submenu-popup"]){background:0 0!important;backdrop-filter:none!important;isolation:isolate;&::before{'),
    'Native dropdown overlays must extract backdrop-filter onto independent ::before composited layer'
  );
  assert.ok(
    css.includes('& :is(.agy-overlay,[data-testid="permissions-menu"],[data-testid="context-menu-popup"],[data-testid="context-menu-submenu-popup"])::before,& :is([data-ag-cs-overview-shell="1"],.animate-overview-panel)::before{backdrop-filter:none!important}'),
    'performance / motion="off" guard must disable backdrop-filter on extracted ::before glass layers'
  );
});

test('Ch22 accentTone cobalt/iris/amber dark+light CSS overrides & root attribute MutationObserver lifecycle', async () => {
  const css = visualAccents.buildVisualAccentsCss();
  for (const tone of ['cobalt', 'iris', 'amber']) {
    const darkSel = `html[data-ag-cs-style][data-ag-cs-accent="${tone}"]:not([data-ag-cs-theme="light"])`;
    const lightSel = `html[data-ag-cs-style][data-ag-cs-accent="${tone}"][data-ag-cs-theme="light"]`;
    const darkIdx = css.indexOf(darkSel + '{');
    const lightIdx = css.indexOf(lightSel + '{');
    assert.ok(darkIdx >= 0, `Missing dark accentTone CSS block for ${tone}`);
    assert.ok(lightIdx >= 0, `Missing light accentTone CSS block for ${tone}`);
    for (const [label, idx] of [['dark', darkIdx], ['light', lightIdx]]) {
      const end = css.indexOf('}', idx);
      const body = css.slice(idx, end);
      for (const vName of ['--ag-prism-va-prism-edge:', '--ag-prism-va-prism-hrim:', '--ag-prism-va-prism-hsheen:', '--ag-prism-va-aura-fill:', '--ag-prism-va-aura-hfill:']) {
        assert.ok(body.includes(vName), `${tone} (${label}) missing ${vName}`);
      }
    }
  }

  // Root MutationObserver contract: single-node attributes only, zero extra domBus subscribers, clean disconnect on destroy
  const { doc, html, body, makeNode } = createMiniDom();
  const bus = domBus.createInstance(doc, {});
  const observers = [];
  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.observed = [];
      this.disconnected = false;
      observers.push(this);
    }
    observe(target, opts) { this.observed.push({ target, opts }); }
    disconnect() { this.disconnected = true; }
  }
  const win = { document: doc, __agPrismDomBus: bus, MutationObserver: FakeMutationObserver };

  const trigger = makeNode('button');
  trigger.setAttribute('data-testid', 'permissions-selector-trigger');
  const trigOrigSvg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const trigLabel = makeNode('span');
  trigLabel.textContent = 'Auto';
  trigger.appendChild(trigOrigSvg);
  trigger.appendChild(trigLabel);
  body.appendChild(trigger);

  const handle = visualAccents.mountVisualAccents({
    root: win,
    doc,
    config: { userBubbleStyle: 'prism', permissionIconTone: 'duotone' },
  });
  assert.equal(bus.getDebugState().subscriberCount, 1, 'Root MO must not consume extra domBus subscription');
  const rootObsList = observers.filter((o) => o.observed.some((x) => x.target === html && !x.opts.subtree && !x.opts.childList));
  assert.equal(rootObsList.length, 1, 'Expected exactly 1 lightweight root MutationObserver');
  const obs = rootObsList[0];
  assert.equal(obs.observed.length, 1);
  assert.equal(obs.observed[0].target, html);
  assert.deepEqual(obs.observed[0].opts, {
    attributes: true,
    attributeFilter: ['data-ag-cs-theme', 'data-ag-cs-accent', 'data-ag-cs-palette', 'data-ag-cs-light-preset'],
  });
  assert.equal(obs.observed[0].opts.subtree, undefined);
  assert.equal(obs.observed[0].opts.childList, undefined);

  // Simulate style tag eviction + trigger label switch, then root theme attribute mutation
  doc.getElementById(visualAccents.STYLE_ID)?.remove();
  assert.equal(doc.getElementById(visualAccents.STYLE_ID), null);
  trigLabel.textContent = 'Turbo';
  obs.cb([{ type: 'attributes', attributeName: 'data-ag-cs-accent', target: html }]);
  assert.ok(doc.getElementById(visualAccents.STYLE_ID), 'Root MO must re-ensure Ch22 style tag on root attr mutation');
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(trigger.querySelector('svg[data-ag-prism-va-icon="1"]')?.getAttribute('data-kind'), 'turbo', 'Root MO must schedule permission rescan when duotone is active');

  // Turning both off destroys handle and disconnects root MO cleanly
  handle.sync({ userBubbleStyle: 'classic', permissionIconTone: 'off' });
  assert.equal(handle.getStatus().status, 'destroyed');
  assert.equal(obs.disconnected, true, 'destroy() must disconnect root MutationObserver with zero leak');
  bus.dispose();
});

test('Ch22 PR #246 running accent polish & 2.37 non-above-the-fold rules: ASCII, 0 :has(, balanced braces & perf/rm guards', () => {
  const css = visualAccents.buildVisualAccentsCss();
  assert.equal(/[^\x00-\x7F]/.test(css), false, 'Ch22 CSS must remain 100% pure ASCII');
  assert.equal(css.includes(':has('), false, 'Ch22 CSS must remain 0 :has(');

  let braceDepth = 0;
  let parenDepth = 0;
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === '{') braceDepth += 1;
    else if (ch === '}') braceDepth -= 1;
    else if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth -= 1;
    assert.ok(braceDepth >= 0, `Unmatched closing brace at offset ${i}`);
    assert.ok(parenDepth >= 0, `Unmatched closing paren at offset ${i}`);
  }
  assert.equal(braceDepth, 0, 'Ch22 CSS curly braces must be strictly balanced');
  assert.equal(parenDepth, 0, 'Ch22 CSS parentheses must be strictly balanced');

  const accRun = 'html[data-ag-cs-style][data-ag-cs-accent]:not([data-ag-cs-accent="follow"]):not([data-ag-cs-accent="mono"])';
  const warmLight = 'html[data-ag-cs-style][data-ag-cs-theme="light"]:is([data-ag-cs-palette="warm"],[data-ag-cs-light-preset="alabaster"])';
  for (const snippet of [
    accRun,
    `${accRun} [data-testid="status-loading-spinner"]`,
    `${accRun} [data-testid="status-loading-spinner"]::before`,
    `${accRun} [data-testid="status-loading-spinner"] [data-agent-state-dot]:first-child`,
    `${accRun} [data-ag-cs-row-running="1"]`,
    `${accRun} .ag-cs-sidebar-glide-pill[data-ag-cs-glide-running="1"]`,
    'var(--ag-cs-accent)',
    'var(--_rb)',
    'var(--_ro)',
    `${warmLight}[data-ag-cs-accent]:not([data-ag-cs-accent="follow"])`,
    '[data-testid="step-plan-chip"]',
    '[data-testid="step-plan-chip"]:is(:hover,[aria-expanded="true"],[data-state="open"])',
    '[data-testid="ask-question-entry-readonly"]',
    'inset 0 1px 0 var(--ag-prism-va-rtop)',
    '[data-testid="overview-panel-row-review-detail"]',
    '[data-testid="overview-decorator-row"]',
  ]) {
    assert.ok(css.includes(snippet), `Ch22 CSS missing PR #246 / 2.37 rule or token: ${snippet}`);
  }

  // Verify 2.37 polish selectors are guarded under performance/motion="off" and prefers-reduced-motion:reduce
  const rmIdx = css.indexOf('@media (prefers-reduced-motion:reduce){');
  assert.ok(rmIdx >= 0, 'Missing prefers-reduced-motion guard block');
  const rmBlock = css.slice(rmIdx);
  for (const sel of [
    '[data-testid="step-plan-chip"]',
    '[data-testid="ask-question-entry-readonly"]',
    '[data-testid="overview-panel-row-review-detail"]',
    '[data-testid="overview-decorator-row"]',
  ]) {
    assert.ok(
      css.slice(0, rmIdx).includes('[data-ag-cs-perf-mode="performance"]') &&
      css.slice(css.indexOf('[data-ag-cs-perf-mode="performance"]'), rmIdx).includes(sel),
      `Performance/motion-off guard missing 2.37 selector: ${sel}`
    );
    assert.ok(rmBlock.includes(sel), `prefers-reduced-motion guard missing 2.37 selector: ${sel}`);
  }
});

test('Ch22 registry visualAccents channel: <= 40,960 B when enabled, 0 B when off, full destroy() cleanup', () => {
  const ch = cdp.findChannel('visualAccents');
  assert.ok(ch, 'Expected visualAccents channel in registry');

  const offCfg = { ...cdp.DEFAULT_CONFIG, userBubbleStyle: 'classic', permissionIconTone: 'off' };
  const offExpr = ch.build(offCfg, { noDiskCache: true });
  assert.equal(Buffer.byteLength(offExpr, 'utf8'), 0, 'visualAccents channel must emit 0 B when disabled');

  const onCfg = { ...cdp.DEFAULT_CONFIG, userBubbleStyle: 'prism', permissionIconTone: 'duotone', accentTone: 'cobalt' };
  const onExpr = ch.build(onCfg, { noDiskCache: true });
  const onBytes = Buffer.byteLength(onExpr, 'utf8');
  assert.ok(onBytes > 0 && onBytes <= 40960, `visualAccents enabled payload ${onBytes} B must be <= 40,960 B`);
  assert.equal(onExpr.includes('innerHTML'), false, 'Compiled Ch22 channel must contain 0 innerHTML');

  const { doc, html, body, makeNode } = createMiniDom();
  const bus = domBus.createInstance(doc, {});
  const win = { document: doc, __agPrismDomBus: bus };
  const trigger = makeNode('button');
  trigger.setAttribute('data-testid', 'permissions-selector-trigger');
  const origSvg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const lbl = makeNode('span');
  lbl.textContent = 'Default';
  trigger.appendChild(origSvg);
  trigger.appendChild(lbl);
  body.appendChild(trigger);

  const handle = visualAccents.mountVisualAccents({ root: win, doc, config: onCfg });
  assert.ok(doc.getElementById(visualAccents.STYLE_ID), 'Style tag must exist when mounted');
  assert.equal(html.getAttribute('data-ag-prism-bubble-style'), 'prism');
  assert.equal(html.getAttribute('data-ag-prism-perm-tone'), 'duotone');

  handle.destroy();
  assert.equal(handle.getStatus().status, 'destroyed');
  assert.equal(doc.getElementById(visualAccents.STYLE_ID), null, 'destroy() must remove #ag-prism-visual-accents-css');
  assert.equal(html.getAttribute('data-ag-prism-bubble-style'), null);
  assert.equal(html.getAttribute('data-ag-prism-perm-tone'), null);
  assert.equal(doc.querySelectorAll('[data-ag-prism-va-icon]').length, 0);
  assert.equal(doc.querySelectorAll('[data-ag-prism-va-orig-svg]').length, 0);
  assert.equal(doc.querySelectorAll('[data-ag-prism-perm-preset],[data-ag-prism-va-selected]').length, 0);
  bus.dispose();
});

test('Ch1 holiday-snow-enhancer (#1754/#1753): instance-scoped gBR cache (0 Element.prototype), targeted snow rAF throttle (300Hz passthrough), 0fps suspend/resume, 0.9s shed FX & clean destroy()', () => {
  const snowEnh = require(path.join(ROOT, 'src', 'runtime', 'holiday-snow-enhancer.js'));
  const { doc, html, body, makeNode } = createMiniDom();

  const shell = makeNode('div');
  shell.id = 'antigravity.agentSidePanelInputBox';
  const inputBox = makeNode('div');
  inputBox.setAttribute('data-testid', 'agent-input-box');
  const snowEl = makeNode('div');
  snowEl.setAttribute('data-testid', 'holiday-snow-overlay');
  const snowCv = makeNode('canvas');
  snowCv.width = 520;
  snowCv.height = 124;
  snowCv.getContext = () => ({
    getImageData(_x, _y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 248; data[i + 1] = 252; data[i + 2] = 255; data[i + 3] = 210;
      }
      return { data };
    },
  });
  snowEl.appendChild(snowCv);
  const otherEl = makeNode('div');
  const card = makeNode('div');
  card.className = 'surface-composer-card';
  const ed = makeNode('div');
  ed.setAttribute('contenteditable', 'true');
  ed.textContent = 'Hello snow';
  card.appendChild(ed);
  shell.appendChild(snowEl);
  shell.appendChild(card);
  inputBox.appendChild(shell);
  body.appendChild(inputBox);
  body.appendChild(otherEl);

  let snowGbrCalls = 0, otherGbrCalls = 0;
  const protoGbr = function protoGetBoundingClientRect() {
    if (this === snowEl) { snowGbrCalls += 1; return { left: 10, top: 20, width: 520, height: 180 }; }
    otherGbrCalls += 1;
    return { left: 0, top: 0, width: 100, height: 40 };
  };
  const ElemProto = { getBoundingClientRect: protoGbr };
  Object.setPrototypeOf(snowEl, ElemProto);
  Object.setPrototypeOf(otherEl, ElemProto);

  let nowMs = 5000, rafSeq = 1, timerSeq = 1;
  const rafs = new Map(), timers = new Map(), roCbs = [];
  const winLs = new Map(), docLs = new Map();
  const origRaf = (fn) => { const id = rafSeq++; rafs.set(id, fn); return id; };
  const origCaf = (id) => { rafs.delete(id); };
  const origCreateEl = doc.createElement.bind(doc);
  let shedDrawCalls = 0;
  doc.createElement = (tag) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      el.getContext = () => ({
        globalAlpha: 1,
        scale() {}, clearRect() {}, beginPath() {}, arc() {},
        fill() {}, fillRect() {},
        createRadialGradient: () => ({ addColorStop() {} }),
        drawImage() { shedDrawCalls += 1; },
      });
    }
    return el;
  };
  doc.addEventListener = (t, fn) => { if (!docLs.has(t)) docLs.set(t, new Set()); docLs.get(t).add(fn); };
  doc.removeEventListener = (t, fn) => docLs.get(t)?.delete(fn);
  const win = {
    document: doc,
    devicePixelRatio: 1,
    performance: { now: () => nowMs },
    requestAnimationFrame: origRaf,
    cancelAnimationFrame: origCaf,
    setTimeout: (fn, ms) => { const id = timerSeq++; timers.set(id, { fn, due: nowMs + (ms || 0) }); return id; },
    clearTimeout: (id) => timers.delete(id),
    ResizeObserver: class FakeRO {
      constructor(cb) { this.cb = cb; this.disconnected = false; roCbs.push(this); }
      observe() {}
      disconnect() { this.disconnected = true; }
    },
    addEventListener: (t, fn) => { if (!winLs.has(t)) winLs.set(t, new Set()); winLs.get(t).add(fn); },
    removeEventListener: (t, fn) => winLs.get(t)?.delete(fn),
  };

  const ctl = snowEnh.mountHolidaySnowEnhancer({ root: win, doc });
  assert.equal(ElemProto.getBoundingClientRect, protoGbr, 'Must NEVER mutate Element.prototype');
  assert.equal(Object.prototype.hasOwnProperty.call(otherEl, 'getBoundingClientRect'), false, 'Must NEVER wrap unrelated DOM elements');
  assert.equal(Object.prototype.hasOwnProperty.call(snowEl, 'getBoundingClientRect'), true, 'Must install instance-scoped cache on holiday-snow-overlay');

  // 1) Instance-scoped getBoundingClientRect cache + invalidation
  const r1 = snowEl.getBoundingClientRect();
  const r2 = snowEl.getBoundingClientRect();
  const r3 = snowEl.getBoundingClientRect();
  assert.equal(snowGbrCalls, 1, 'Repeated pointermove reads must hit instance cache (1 real reflow instead of 3)');
  assert.equal(r1, r3);
  otherEl.getBoundingClientRect();
  otherEl.getBoundingClientRect();
  assert.equal(otherGbrCalls, 2, 'Other elements remain completely uncached');
  ctl.invalidateRects();
  snowEl.getBoundingClientRect();
  assert.equal(snowGbrCalls, 2, 'invalidateRects() must bust snowEl cache');
  roCbs[0].cb();
  snowEl.getBoundingClientRect();
  assert.equal(snowGbrCalls, 3, 'ResizeObserver callback must bust snowEl cache');

  // 2) Targeted snow rAF throttle vs 300Hz passthrough
  let normalRuns = 0, snowRuns = 0;
  const normal300HzCb = () => { normalRuns += 1; };
  const hostSnowLoopCb = (T) => {
    const x = { hasActivePuffs: () => false, stepAndDraw: () => { snowRuns += 1; } };
    if (!(!x.hasActivePuffs() && T < 0)) x.stepAndDraw();
  };
  assert.equal(snowEnh.isSnowRafCallback(normal300HzCb), false);
  assert.equal(snowEnh.isSnowRafCallback(hostSnowLoopCb), true);

  win.requestAnimationFrame(normal300HzCb);
  assert.equal(rafs.size, 1, 'Normal 300Hz rAF must pass directly to native rAF with 0 delay');
  assert.equal(timers.size, 0, 'Normal 300Hz rAF must NOT create setTimeout');
  for (const [, fn] of [...rafs]) { rafs.clear(); fn(nowMs); }
  assert.equal(normalRuns, 1);

  const sId = win.requestAnimationFrame(hostSnowLoopCb);
  assert.equal(rafs.size, 0, 'Host snow loop must coalesce into ~30ms timer instead of burning 300Hz rAF');
  assert.equal(timers.size, 1);
  // Cancel works cleanly
  win.cancelAnimationFrame(sId);
  assert.equal(timers.size, 0, 'cancelAnimationFrame must clear pending snow throttle timer');

  // Re-arm and verify VSync-aligned pre-wake cadence (52ms idle gap -> 44ms pre-wake timer -> 1 native rAF)
  win.requestAnimationFrame(hostSnowLoopCb);
  nowMs += 40;
  for (const [id, t] of [...timers]) { if (t.due <= nowMs) { timers.delete(id); t.fn(); } }
  assert.equal(rafs.size, 0, 'Must NOT fire before 44ms pre-wake timer (40ms must still be pending)');
  nowMs += 4;
  for (const [id, t] of [...timers]) { if (t.due <= nowMs) { timers.delete(id); t.fn(); } }
  assert.equal(rafs.size, 1, 'After 44ms pre-wake timer, snow loop schedules 1 native rAF aligned with VSync');
  for (const [, fn] of [...rafs]) { rafs.clear(); fn(nowMs); }
  assert.equal(snowRuns, 1);

  // 3) 0fps suspend under motion="off" / performance + auto-resume on restore
  html.setAttribute('data-ag-cs-motion', 'off');
  win.requestAnimationFrame(hostSnowLoopCb);
  assert.equal(timers.size, 0, 'motion="off" must suspend snow loop at 0 timers / 0fps');
  assert.equal(rafs.size, 0, 'motion="off" must suspend snow loop at 0 rAF / 0fps');
  assert.equal(ctl.getStatus().heldSlots, 1);
  html.setAttribute('data-ag-cs-motion', 'ultra');
  nowMs += 52;
  ctl.syncState();
  assert.equal(rafs.size, 1, 'Restoring motion must automatically resume held snow loop');
  for (const [, fn] of [...rafs]) { rafs.clear(); fn(nowMs); }
  assert.equal(snowRuns, 2);

  // 4) Transient 0.9s snow shed FX -> auto-removes back to 0 DOM / 0 rAF
  const countShed = () => shell.children.filter((c) => String(c.className || '').includes('ag-cs-snow-shed-cv')).length;
  const triggered = ctl.triggerShed(ed);
  assert.equal(triggered, true, 'triggerShed must create transient .ag-cs-snow-shed-cv');
  assert.equal(countShed(), 1);
  assert.equal(rafs.size, 1);
  for (let i = 0; i < 65 && rafs.size; i++) {
    nowMs += 16;
    const batch = [...rafs.entries()]; rafs.clear();
    for (const [, fn] of batch) fn(nowMs);
  }
  assert.ok(shedDrawCalls > 0, 'Snow shed canvas must draw falling snow particles');
  assert.equal(countShed(), 0, 'Snow shed canvas must auto-remove after ~0.9s back to 0 DOM');
  assert.equal(rafs.size, 0, 'Snow shed must leave 0 active rAF when finished');

  // 5) destroy() cleanly restores snowEl.getBoundingClientRect and win.requestAnimationFrame/cancelAnimationFrame
  ctl.destroy();
  assert.equal(ctl.getStatus().status, 'destroyed');
  assert.equal(Object.prototype.hasOwnProperty.call(snowEl, 'getBoundingClientRect'), false, 'destroy() must delete instance override on snowEl');
  assert.equal(snowEl.getBoundingClientRect, protoGbr, 'snowEl must fall back to original prototype getBoundingClientRect');
  assert.equal(win.requestAnimationFrame, origRaf, 'destroy() must restore exact original window.requestAnimationFrame');
  assert.equal(win.cancelAnimationFrame, origCaf, 'destroy() must restore exact original window.cancelAnimationFrame');
  assert.equal(roCbs[0].disconnected, true, 'destroy() must disconnect ResizeObserver');
});

test('Ch22 dynamic mono+prism preserves base prism-sh & dynamic cobalt/iris/amber keeps spinner specificity >= (0,6,1)', () => {
  const fullCss = visualAccents.buildVisualAccentsCss();
  const monoCombos = [
    { label: 'dark-obsidian', theme: 'dark', palette: 'obsidian', lightPreset: 'default', accent: 'mono', bubbleStyle: 'prism', permTone: 'off', re: /--ag-prism-va-prism-sh:([^;}]+)/ },
    { label: 'dark-warm', theme: 'dark', palette: 'warm', lightPreset: 'default', accent: 'mono', bubbleStyle: 'prism', permTone: 'off', base: { theme: 'dark', palette: 'warm', lightPreset: 'default', accent: 'follow', bubbleStyle: 'prism', permTone: 'off' } },
    { label: 'light-obsidian', theme: 'light', palette: 'obsidian', lightPreset: 'default', accent: 'mono', bubbleStyle: 'prism', permTone: 'off', base: { theme: 'light', palette: 'obsidian', lightPreset: 'default', accent: 'follow', bubbleStyle: 'prism', permTone: 'off' } },
    { label: 'light-warm', theme: 'light', palette: 'obsidian', lightPreset: 'alabaster', accent: 'mono', bubbleStyle: 'prism', permTone: 'off', base: { theme: 'light', palette: 'warm', lightPreset: 'alabaster', accent: 'follow', bubbleStyle: 'prism', permTone: 'off' } },
  ];
  assert.ok(fullCss.includes('--ag-prism-va-prism-sh:'));
  for (const c of monoCombos) {
    const css = visualAccents.buildVisualAccentsCss(c);
    const shMatch = css.match(/--ag-prism-va-prism-sh:([^;}]+)/);
    assert.ok(shMatch && shMatch[1].trim().length > 0, `Dynamic mono+prism (${c.label}) must emit --ag-prism-va-prism-sh`);
    if (c.base) {
      const baseCss = visualAccents.buildVisualAccentsCss(c.base);
      const baseMatch = baseCss.match(/--ag-prism-va-prism-sh:([^;}]+)/);
      assert.equal(shMatch[1], baseMatch?.[1], `Dynamic mono+prism (${c.label}) prism-sh must match base theme shadow`);
    }
  }

  for (const accent of ['cobalt', 'iris', 'amber']) {
    const dynCss = visualAccents.buildVisualAccentsCss({ theme: 'dark', palette: 'obsidian', lightPreset: 'default', accent, bubbleStyle: 'classic', permTone: 'off' });
    const expectedSel = `html[data-ag-cs-style][data-ag-cs-accent="${accent}"]:not([data-ag-cs-accent="follow"]):not([data-ag-cs-accent="mono"]) [data-testid="status-loading-spinner"]`;
    assert.ok(dynCss.includes(expectedSel), `Dynamic ${accent} spinner selector must keep full (0,6,1) specificity: ${expectedSel}`);
  }
});

test('#465 regression: duotone permissions icon auto-heals after React icon unmount, orig-svg attr strip, aria-label update & popstate with 0 characterData', async () => {
  const vaSrc = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'visual-accents.js'), 'utf8');
  assert.equal(/characterData\s*:/.test(vaSrc), false, 'Ch22 must NEVER subscribe to global characterData mutations');

  const { doc, body, makeNode } = createMiniDom();
  const bus = domBus.createInstance(doc, {});
  const listeners = new Map();
  const win = {
    document: doc,
    __agPrismDomBus: bus,
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    dispatchPopstate() { for (const fn of [...(listeners.get('popstate') || [])]) fn(); },
  };

  const trigger = makeNode('button');
  trigger.setAttribute('data-testid', 'permissions-selector-trigger');
  trigger.setAttribute('aria-label', 'Permissions, current: Auto');
  const origSvg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const lbl = makeNode('span');
  lbl.textContent = 'Auto';
  trigger.appendChild(origSvg);
  trigger.appendChild(lbl);
  body.appendChild(trigger);

  const handle = visualAccents.mountVisualAccents({
    root: win,
    doc,
    config: { userBubbleStyle: 'classic', permissionIconTone: 'duotone' },
  });
  assert.equal(trigger.querySelector('svg[data-ag-prism-va-icon="1"]')?.getAttribute('data-kind'), 'auto');
  assert.equal(origSvg.getAttribute('data-ag-prism-va-orig-svg'), '1');

  // 1) React removes injected duotone icon during history session switch -> auto-restores
  const injected = trigger.querySelector('svg[data-ag-prism-va-icon="1"]');
  injected.remove();
  assert.equal(trigger.querySelector('svg[data-ag-prism-va-icon="1"]'), null);
  bus.replayRecords([{ type: 'childList', target: trigger, addedNodes: [], removedNodes: [injected] }]);
  await new Promise((r) => setTimeout(r, 140));
  assert.equal(trigger.querySelector('svg[data-ag-prism-va-icon="1"]')?.getAttribute('data-kind'), 'auto', 'Must auto-restore injected icon after React removes it');

  // 2) React resets host <svg> attributes (stripping data-ag-prism-va-orig-svg) -> auto-reapplies
  origSvg.removeAttribute('data-ag-prism-va-orig-svg');
  bus.replayRecords([{ type: 'attributes', target: origSvg, attributeName: 'data-ag-prism-va-orig-svg' }]);
  await new Promise((r) => setTimeout(r, 140));
  assert.equal(origSvg.getAttribute('data-ag-prism-va-orig-svg'), '1', 'Must restore orig-svg marker when host SVG is reset');

  // 3) Host updates aria-label only -> updates duotone icon preset cleanly
  lbl.textContent = '';
  trigger.setAttribute('aria-label', 'Permissions, current: Turbo');
  bus.replayRecords([{ type: 'attributes', target: trigger, attributeName: 'aria-label' }]);
  await new Promise((r) => setTimeout(r, 140));
  assert.equal(trigger.querySelector('svg[data-ag-prism-va-icon="1"]')?.getAttribute('data-kind'), 'turbo', 'Must update preset icon on aria-label mutation');

  // 4) No self-triggering loop when A_OG === '1'
  let qsaCalls = 0;
  const origQsa = doc.querySelectorAll.bind(doc);
  doc.querySelectorAll = (sel) => { qsaCalls += 1; return origQsa(sel); };
  bus.replayRecords([{ type: 'attributes', target: origSvg, attributeName: 'data-ag-prism-va-orig-svg' }]);
  await new Promise((r) => setTimeout(r, 140));
  assert.equal(qsaCalls, 0, 'Intact A_OG="1" must not self-trigger rescan');

  // 5) popstate triggers fallback scan & destroy() unbinds popstate
  trigger.querySelector('svg[data-ag-prism-va-icon="1"]')?.remove();
  win.dispatchPopstate();
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(trigger.querySelector('svg[data-ag-prism-va-icon="1"]')?.getAttribute('data-kind'), 'turbo', 'popstate must trigger fallback rescan');

  handle.destroy();
  assert.equal((listeners.get('popstate')?.size || 0), 0, 'destroy() must unbind popstate listener');
  bus.dispose();
});
