// Channel 19 (custom.css, Global UI Font & PR #209 native xterm Terminal Font) comprehensive unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { openExternalFileSafe, handleCustomCssOpen, handleCustomCssCreateTemplate, handleCustomCssStatus, handleCustomCssSettingAction } from '../src/daemon/custom-css-loader.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const {
  buildCustomAssetsChannel, CUSTOM_ASSETS_REMOVE_EXPRESSION, shouldEnableCustomAssets,
  sanitizeCustomCssContent, readCustomCssSafe, createDefaultCustomCssTemplate,
  readCustomCssMetadata, MAX_CUSTOM_CSS_BYTES,
} = require(path.join(ROOT, 'src', 'channels', 'builders-ch18-ch19.cjs'));

const customAssetsClient = require(path.join(ROOT, 'vendor', 'custom-assets', 'custom-assets-client.js'));
const customAssetsI18n = require(path.join(ROOT, 'vendor', 'custom-assets', 'custom-assets-i18n.js'));
const terminalFontSync = require(path.join(ROOT, 'vendor', 'custom-assets', 'terminal-font-sync.js'));

const CANONICAL_9_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const NON_CJK_6_LOCALES = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const FORBIDDEN_TERM_RE = /八方旅人|octopath/i;

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-prism-ch19-'));
  try { return fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

async function withTempDirAsync(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-prism-ch19-'));
  try { return await fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function tryCreateSymlink(target, linkPath) {
  try {
    fs.symlinkSync(target, linkPath, 'file');
    return true;
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EACCES' || err.code === 'ENOTSUP')) return false;
    throw err;
  }
}

function createMockDom({ href = 'vscode-file://vscode-app/index.html', title = 'Antigravity' } = {}) {
  const rafQueue = [];

  function mkElement(tagName) {
    const attrs = new Map();
    const classes = new Set();
    const kids = [];
    const el = {
      nodeType: 1,
      tagName: String(tagName || 'DIV').toUpperCase(),
      id: '',
      textContent: '',
      parentNode: null,
      parentElement: null,
      children: kids,
      childNodes: kids,
      style: {
        width: '',
        setProperty(k, v) { this[k] = String(v); },
        removeProperty(k) { delete this[k]; },
      },
      get lastElementChild() { return kids.length ? kids[kids.length - 1] : null; },
      get className() { return [...classes].join(' '); },
      set className(v) {
        classes.clear();
        for (const t of String(v || '').split(/\s+/).filter(Boolean)) classes.add(t);
      },
      classList: {
        add(...ts) { for (const t of ts) if (t) classes.add(t); },
        remove(...ts) { for (const t of ts) classes.delete(t); },
        contains(t) { return classes.has(t); },
      },
      setAttribute(k, v) {
        const s = String(v);
        attrs.set(k, s);
        if (k === 'id') el.id = s;
        if (k === 'class') el.className = s;
      },
      getAttribute(k) { return k === 'id' ? el.id || null : (attrs.has(k) ? attrs.get(k) : null); },
      hasAttribute(k) { return k === 'id' ? Boolean(el.id) : attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); if (k === 'id') el.id = ''; },
      appendChild(child) {
        if (!child) return child;
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = el;
        child.parentElement = el;
        kids.push(child);
        return child;
      },
      removeChild(child) {
        const idx = kids.indexOf(child);
        if (idx >= 0) kids.splice(idx, 1);
        child.parentNode = null;
        child.parentElement = null;
        return child;
      },
      remove() { if (el.parentNode) el.parentNode.removeChild(el); },
      matches(sel) {
        return String(sel || '').split(',').map((s) => s.trim()).filter(Boolean).some((p) => {
          if (p.startsWith('#')) return el.id === p.slice(1);
          if (p.startsWith('.')) return classes.has(p.slice(1));
          const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(p);
          if (m) return m[2] !== undefined ? el.getAttribute(m[1]) === m[2] : el.hasAttribute(m[1]);
          return el.tagName === p.toUpperCase();
        });
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children) {
            if (c.matches(sel)) out.push(c);
            walk(c);
          }
        };
        walk(el);
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
    };
    return el;
  }

  const documentElement = mkElement('html');
  const head = mkElement('head');
  const body = mkElement('body');
  body.classList.add('theme-standalone');
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  const doc = {
    documentElement, head, body, title, readyState: 'complete',
    fonts: { status: 'loaded', ready: Promise.resolve() },
    createElement: mkElement,
    getElementById(id) { return documentElement.id === id ? documentElement : documentElement.querySelector(`#${id}`); },
    querySelector(sel) { return documentElement.querySelector(sel); },
    querySelectorAll(sel) { return documentElement.querySelectorAll(sel); },
    addEventListener() {}, removeEventListener() {},
  };

  const win = { document: doc, location: { href }, requestAnimationFrame(cb) { rafQueue.push(cb); return rafQueue.length; }, setTimeout, clearTimeout };
  win.self = win.top = win.window = win;
  doc.defaultView = win;

  const flushRafOnce = () => { const b = rafQueue.splice(0, rafQueue.length); for (const fn of b) fn(); return b.length; };

  function attachMockXterm(initialFont = 'Consolas, monospace', hostWidth = '100%') {
    const host = mkElement('div');
    host.style.width = hostWidth;
    const xtermEl = mkElement('div');
    xtermEl.classList.add('xterm');
    host.appendChild(xtermEl);
    body.appendChild(host);
    const term = {
      options: { fontFamily: initialFont }, element: xtermEl, resizeCalls: 0, refreshCalls: 0,
      resize() { this.resizeCalls += 1; }, refresh() { this.refreshCalls += 1; },
    };
    host.__reactFiber$test = { stateNode: null, memoizedState: { memoizedState: { current: term }, next: null }, return: null };
    return { host, xtermEl, term };
  }

  function createVmContext() {
    const sandbox = { window: win, document: doc, requestAnimationFrame: win.requestAnimationFrame, setTimeout, clearTimeout, console };
    sandbox.globalThis = sandbox;
    win.globalThis = sandbox;
    return vm.createContext(sandbox);
  }

  return { doc, win, rafQueue, flushRafOnce, mkElement, attachMockXterm, createVmContext };
}

// 1. Default Off & Triple-Zero Contract
test('Ch19 default off & triple-zero contract + zero :has() / zero innerHTML hygiene', () => {
  assert.equal(shouldEnableCustomAssets({ customCss: 'off', uiFont: 'default', terminalFont: 'default' }), false);
  assert.equal(shouldEnableCustomAssets({}), false);
  assert.equal(buildCustomAssetsChannel({ customCss: 'off', uiFont: 'default', terminalFont: 'default' }), '');
  assert.equal(buildCustomAssetsChannel({}), '');

  assert.equal(shouldEnableCustomAssets({ customCss: 'on' }), true);
  assert.equal(shouldEnableCustomAssets({ uiFont: 'inter' }), true);
  assert.equal(shouldEnableCustomAssets({ terminalFont: 'nerd-mono' }), true);

  const payload = buildCustomAssetsChannel(
    { customCss: 'on', uiFont: 'inter', terminalFont: 'nerd-mono', unrelated: 'omit-out-of-scope-field' },
    { noCache: true }
  );
  assert.ok(typeof payload === 'string' && payload.length > 500, 'active Ch19 payload must be non-empty');
  assert.equal(payload.includes('omit-out-of-scope-field'), false, 'Ch19 must not serialize unrelated settings');
  assert.equal(payload.includes(':has('), false, 'Ch19 payload must contain 0 :has(');
  assert.equal(
    /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(payload),
    false,
    'Ch19 payload must contain 0 innerHTML / outerHTML / insertAdjacentHTML'
  );
  assert.doesNotThrow(() => new vm.Script(payload), 'Ch19 payload must parse as valid JavaScript');
});

// 2. custom.css Security Redlines
test('custom.css readCustomCssSafe handles missing, comment-only, oversized, non-file & symlink safely', () => {
  withTempDir((tmpDir) => {
    const missing = readCustomCssSafe(tmpDir);
    assert.equal(missing.status, 'missing');
    assert.equal(missing.css, '');
    assert.equal(missing.bytes, 0);
    assert.equal(missing.rawBytes, 0);
    assert.equal(missing.maxBytes, MAX_CUSTOM_CSS_BYTES);

    const cssPath = path.join(tmpDir, 'custom.css');
    fs.writeFileSync(cssPath, '/* only comments */\n/* line 2 */\n', 'utf8');
    const commentOnly = readCustomCssSafe(tmpDir);
    assert.equal(commentOnly.status, 'empty');
    assert.equal(commentOnly.css, '');
    assert.equal(commentOnly.bytes, 0);
    assert.ok(commentOnly.rawBytes > 0);

    fs.writeFileSync(cssPath, 'a{color:red}' + ' '.repeat(MAX_CUSTOM_CSS_BYTES + 1 - 12), 'utf8');
    const tooLarge = readCustomCssSafe(tmpDir);
    assert.equal(tooLarge.status, 'rejected-too-large');
    assert.equal(tooLarge.css, '');
    assert.equal(tooLarge.bytes, 0);
    assert.equal(tooLarge.rawBytes, MAX_CUSTOM_CSS_BYTES + 1);

    // Non-regular file (directory named custom.css)
    fs.unlinkSync(cssPath);
    fs.mkdirSync(cssPath);
    const nonFile = readCustomCssSafe(tmpDir);
    assert.equal(nonFile.status, 'rejected-non-file');
    assert.equal(nonFile.css, '');
    fs.rmdirSync(cssPath);

    // Best-effort symlink check (OS permission dependent on Windows)
    const outsidePath = path.join(tmpDir, 'outside.css');
    fs.writeFileSync(outsidePath, ':root { --x: 1; }\n', 'utf8');
    if (tryCreateSymlink(outsidePath, cssPath)) {
      const sym = readCustomCssSafe(tmpDir);
      assert.equal(sym.status, 'rejected-symlink');
      assert.equal(sym.css, '');
      const tmplOnSym = createDefaultCustomCssTemplate(tmpDir);
      assert.equal(tmplOnSym.ok, false);
      assert.equal(tmplOnSym.status, 'rejected-symlink');
    }
  });
});

test('sanitizeCustomCssContent normalizes BOM/CRLF/NUL, preserves Unicode & comments/strings, blocks @import/remote url/expression/-moz-binding', () => {
  const raw = [
    '\uFEFF/* safe comment @import url("https://comment.test/x.css"); */',
    '@import url("https://evil.test/x.css");',
    '@IMPORT "upper.css";',
    '@\\69 mport url("http://evil.test/hex.css");',
    '@import "a.css";',
    ':root {\0\r\n',
    '  --title: "黑曜棱镜 ✨ @import not-a-rule";\r',
    '  --font: "思源黑体";\r\n',
    '  background: url("https://evil.test/track.png");',
    '  src: url(http://evil.test/f.woff2);',
    '  mask-image: url(//evil.test/x.svg);',
    '  list-style-image: u\\72 l("https://evil.test/obf.png");',
    '  cursor: url("javascript:alert(1)");',
    '  border-image: url("vbscript:msgbox(1)");',
    '  background-image: url("./local-bg.svg");',
    '  clip-path: url(#prism-clip);',
    '  width: expression(alert(1));',
    '  height: \\65 xpression(1 + 2);',
    '  -moz-binding: url("./xbl.xml#xss");',
    '}',
  ].join('\n');

  const res = sanitizeCustomCssContent(raw);
  assert.equal(res.css.includes('\uFEFF'), false, 'BOM must be stripped');
  assert.equal(res.css.includes('\0'), false, 'NUL bytes must be stripped');
  assert.equal(res.css.includes('\r'), false, 'CRLF/CR must normalize to LF');

  assert.equal(res.blockedImports, 4);
  assert.equal(res.blockedRemoteUrls, 6);
  assert.equal(res.blockedDangerousExprs, 3);

  assert.ok(res.css.includes('/* safe comment @import url("https://comment.test/x.css"); */'));
  assert.ok(res.css.includes('--title: "黑曜棱镜 ✨ @import not-a-rule";'));
  assert.ok(res.css.includes('--font: "思源黑体";'));
  assert.ok(res.css.includes('url("./local-bg.svg")'));
  assert.ok(res.css.includes('url(#prism-clip)'));

  assert.equal(res.css.includes('evil.test'), false);
  assert.equal(res.css.includes('javascript:alert'), false);
  assert.equal(res.css.includes('vbscript:msgbox'), false);
  assert.equal(res.css.includes('expression(alert'), false);
  assert.equal(res.css.includes('-moz-binding:'), false);
});

test('sanitizeCustomCssContent blocks image-set/-webkit-image-set/image/url remote & file: schemes while allowing local image-set', () => {
  const raw = [
    ':root {',
    '  --a: image-set("https://evil.test/a.png" 1x);',
    "  --b: -webkit-image-set('http://evil.test/b.png' 1x);",
    '  --c: image("file:///etc/passwd");',
    '  --d: url("file:///C:/Windows/win.ini");',
    '  --e: image-set(url("https://evil.test/nested.png") 1x, "./fallback.png" 2x);',
    '  --f: image-set("\\68 ttps://evil.test/escaped.png" 1x);',
    '  --safe-set: image-set("./local.png" 1x);',
    '  --safe-url: url("./local.png");',
    '}',
  ].join('\n');

  const res = sanitizeCustomCssContent(raw);
  assert.equal(res.blockedImports, 0);
  assert.equal(res.blockedDangerousExprs, 0);
  assert.equal(res.blockedRemoteUrls, 6);

  assert.equal(res.css.includes('evil.test'), false);
  assert.equal(res.css.includes('file:///'), false);
  assert.ok(res.css.includes('--safe-set: image-set("./local.png" 1x);'));
  assert.ok(res.css.includes('--safe-url: url("./local.png");'));
});

test('customAssetsClient.sync preserves legal CSS string literals containing @import without regex corruption', () => {
  const env = createMockDom();
  const cssWithLiteral = ':root { --note: "a; @import b"; --accent: #7aa2f7; }';
  try {
    const syncRes = customAssetsClient.sync(
      { customCss: 'on' },
      { status: 'active', css: `${cssWithLiteral}\0`, bytes: Buffer.byteLength(cssWithLiteral, 'utf8') },
      env.doc
    );
    assert.equal(syncRes.ok, true);
    assert.equal(syncRes.customCssActive, true);
    const styleEl = env.doc.getElementById('ag-prism-custom-css');
    assert.ok(styleEl);
    assert.equal(styleEl.textContent, cssWithLiteral);
    assert.ok(styleEl.textContent.includes('--note: "a; @import b"'));
  } finally {
    customAssetsClient.destroy(env.doc);
  }
});

test('createDefaultCustomCssTemplate uses wx non-overwrite semantics and readCustomCssMetadata reports stats', () => {
  withTempDir((tmpDir) => {
    const created = createDefaultCustomCssTemplate(tmpDir);
    assert.equal(created.ok, true);
    assert.equal(created.created, true);
    assert.equal(created.exists, true);
    assert.equal(created.status, 'created');
    assert.ok(fs.existsSync(created.filePath));
    assert.equal(readCustomCssSafe(tmpDir).status, 'empty');

    const userContent = '@import "blocked.css";\n:root { --prism-accent: #7aa2f7; }\n';
    fs.writeFileSync(created.filePath, userContent, 'utf8');

    const second = createDefaultCustomCssTemplate(tmpDir);
    assert.equal(second.ok, true);
    assert.equal(second.created, false);
    assert.equal(second.exists, true);
    assert.equal(second.status, 'exists');
    assert.equal(fs.readFileSync(created.filePath, 'utf8'), userContent);

    const meta = readCustomCssMetadata(tmpDir);
    assert.equal(meta.status, 'active');
    assert.equal(meta.fileName, 'custom.css');
    assert.equal(meta.blockedImports, 1);
    assert.ok(meta.bytes > 0 && meta.sha256.length === 64);
    assert.equal('css' in meta, false);
  });
});

// 3. Isolated <style id="ag-prism-custom-css"> & Cascade Priority + Hot-Reload
test('Ch19 mounts isolated #ag-prism-custom-css last in <head> and hot-reloads on disk edits', () => {
  withTempDir((tmpDir) => {
    const cssPath = path.join(tmpDir, 'custom.css');
    fs.writeFileSync(cssPath, ':root { --ag-user-v: 1; }\n', 'utf8');

    const env = createMockDom();
    const baseStyle = env.mkElement('style');
    baseStyle.id = 'ag-prism-css';
    baseStyle.textContent = '/* core prism css */';
    env.doc.head.appendChild(baseStyle);

    const ctx = env.createVmContext();
    const p1 = buildCustomAssetsChannel(
      { customCss: 'on', uiFont: 'inter' },
      { noCache: true, customCssRootDir: tmpDir }
    );
    const res1 = vm.runInContext(p1, ctx);
    assert.equal(res1.ok, true);
    assert.equal(res1.status, 'mounted');
    assert.ok(typeof res1.codeHash === 'string' && res1.codeHash.length > 0);

    const uiStyle = env.doc.getElementById('ag-prism-ui-font-style');
    const userStyle = env.doc.getElementById('ag-prism-custom-css');
    assert.ok(uiStyle && userStyle);
    assert.notEqual(userStyle, baseStyle);
    assert.notEqual(userStyle, uiStyle);
    assert.equal(env.doc.head.lastElementChild, userStyle);
    assert.ok(userStyle.textContent.includes('--ag-user-v: 1'));

    // Appending another <style> then calling ensureUserCssLast must re-pin #ag-prism-custom-css last
    const lateStyle = env.mkElement('style');
    lateStyle.id = 'late-host-style';
    env.doc.head.appendChild(lateStyle);
    assert.equal(env.doc.head.lastElementChild, lateStyle);
    ctx.window.__agPrismCustomAssets.ensureUserCssLast(env.doc);
    assert.equal(env.doc.head.lastElementChild, userStyle);

    // Disk update -> buildCustomAssetsChannel produces new hash and hot-reloads content
    fs.writeFileSync(cssPath, ':root { --ag-user-v: 2; color: cyan; }\n', 'utf8');
    const p2 = buildCustomAssetsChannel(
      { customCss: 'on', uiFont: 'inter' },
      { noCache: true, customCssRootDir: tmpDir }
    );
    const res2 = vm.runInContext(p2, ctx);
    assert.equal(res2.ok, true);
    assert.equal(res2.reused, true);
    assert.notEqual(res2.codeHash, res1.codeHash);
    assert.ok(env.doc.getElementById('ag-prism-custom-css').textContent.includes('--ag-user-v: 2'));
    assert.equal(env.doc.head.lastElementChild, env.doc.getElementById('ag-prism-custom-css'));
  });
});

// 4. uiFont & terminalFont Sanitization (Anti-CSS-Injection) & Icon Immunity
test('uiFont & terminalFont sanitization blocks CSS injection and accepts Unicode font lists', () => {
  const maliciousInputs = [
    'Inter; color: red', 'Inter { background: red }', 'Inter()', 'Inter\\22', '<script>alert(1)</script>',
    'Inter$foo', 'Inter\nbody{}', 'url(https://evil.test/f.woff2)', '@import "evil.css"', 'javascript:alert(1)',
    'data:text/css,body{}', 'inherit', 'initial', 'unset', 'revert', 'default', 'none', 'auto',
  ];

  for (const bad of maliciousInputs) {
    const uiRes = customAssetsClient.sanitizeFontFamilyList(bad);
    const termRes = terminalFontSync.sanitizeFontFamilyList(bad);
    assert.deepEqual(uiRes.families, [], `uiFont must reject: ${JSON.stringify(bad)}`);
    assert.equal(uiRes.hadRejected, true, `uiFont hadRejected must be true for: ${JSON.stringify(bad)}`);
    assert.deepEqual(termRes.families, [], `terminalFont must reject: ${JSON.stringify(bad)}`);
    assert.equal(customAssetsClient.resolveUiFontStack('custom', bad), '');
    assert.equal(terminalFontSync.resolveTerminalFontStack({ terminalFont: 'custom', terminalFontCustom: bad }), '');
  }

  const unicodeInput = `'思源黑体', "Maple Mono NF", Cascadia Code`;
  const parsed = customAssetsClient.sanitizeFontFamilyList(unicodeInput);
  assert.equal(parsed.hadRejected, false);
  assert.deepEqual(parsed.families, ['思源黑体', 'Maple Mono NF', 'Cascadia Code']);

  const uiStack = customAssetsClient.resolveUiFontStack('custom', unicodeInput);
  assert.ok(uiStack.startsWith('"思源黑体", "Maple Mono NF", "Cascadia Code", '));
  assert.ok(uiStack.includes('sans-serif'));

  const termStack = terminalFontSync.resolveTerminalFontStack({
    terminalFont: 'custom',
    terminalFontCustom: unicodeInput,
  });
  assert.ok(termStack.startsWith('"思源黑体", "Maple Mono NF", "Cascadia Code", '));
  assert.ok(termStack.includes('monospace'));

  const mixed = customAssetsClient.sanitizeFontFamilyList('Inter, url(https://x.test), ;bad, "Maple Mono NF"');
  assert.equal(mixed.hadRejected, true);
  assert.deepEqual(mixed.families, ['Inter', 'Maple Mono NF']);
});

test('buildGlobalFontBridgeCss preserves icon immunity (.codicon / .octicon / [data-icon-font])', () => {
  const css = customAssetsClient.buildGlobalFontBridgeCss({ uiFont: 'inter' }, false);
  assert.ok(css.includes(':not(.codicon):not([class*="codicon-"]):not(.octicon):not([data-icon-font])'));
  assert.ok(css.includes('html:root[data-ag-cs-style] :is(.codicon,[class*="codicon-"]){font-family:codicon !important;}'));
  assert.ok(css.includes('html:root[data-ag-cs-style] .octicon{font-family:octicons !important;}'));
});

// 5. PR #209 Native xterm.js Terminal Font Sync
test('Issue #200 guard: zero CSS font-family rules targeting .xterm / .xterm-rows + glyph stacking CSS', () => {
  const bridgeCss = customAssetsClient.buildGlobalFontBridgeCss(
    { uiFont: 'inter', chatFont: 'noto-sans', terminalFont: 'nerd-mono', customCss: 'on' },
    true
  );
  for (const rule of bridgeCss.split('\n').filter(Boolean)) {
    const idx = rule.indexOf('{');
    const selector = idx >= 0 ? rule.slice(0, idx) : rule;
    const body = idx >= 0 ? rule.slice(idx) : '';
    if (/\.xterm\b|\.xterm-rows\b/.test(selector)) {
      assert.equal(/font-family\s*:/i.test(body), false, `Rule targeting .xterm must NEVER set font-family: ${rule}`);
    }
  }

  assert.equal(terminalFontSync.buildTerminalGlyphStackCss(false), '');
  const glyphCss = terminalFontSync.buildTerminalGlyphStackCss(true);
  assert.ok(glyphCss.includes('letter-spacing:-'));
  assert.ok(glyphCss.includes('{position:relative;z-index:1}'));
  assert.equal(/font-family/i.test(glyphCss), false);
});

test('PR #209 native xterm Fiber sync: custom font, 2-frame width nudge, idempotency, preset & restore/dispose', () => {
  const env = createMockDom();
  const { host, term } = env.attachMockXterm('Consolas, monospace', '100%');
  try {
    const customRes = terminalFontSync.sync(
      { terminalFont: 'custom', terminalFontCustom: 'Symbols Nerd Font Mono, Iosevka Custom' },
      env.doc
    );
    assert.equal(customRes.ok, true);
    assert.equal(customRes.active, true);
    assert.equal(customRes.updated, 1);
    assert.ok(term.options.fontFamily.startsWith('"Symbols Nerd Font Mono", "Iosevka Custom", '));

    // 2-frame width nudge: calc(100% - 1px) -> restore '100%'
    assert.equal(host.style.width, '100%');
    assert.equal(env.rafQueue.length, 1);
    env.flushRafOnce();
    assert.equal(host.style.width, 'calc(100% - 1px)');
    assert.equal(env.rafQueue.length, 1);
    env.flushRafOnce();
    assert.equal(host.style.width, '100%');
    assert.equal(env.rafQueue.length, 0);

    // Repeat sync with identical config must be idempotent
    const repeatRes = terminalFontSync.sync(
      { terminalFont: 'custom', terminalFontCustom: 'Symbols Nerd Font Mono, Iosevka Custom' },
      env.doc
    );
    assert.equal(repeatRes.updated, 0);
    assert.equal(env.rafQueue.length, 0);

    // Preset 'nerd-mono'
    const presetRes = terminalFontSync.sync({ terminalFont: 'nerd-mono' }, env.doc);
    assert.equal(presetRes.updated, 1);
    assert.equal(term.options.fontFamily, terminalFontSync.TERMINAL_FONT_PRESETS['nerd-mono']);
    assert.ok(term.options.fontFamily.includes('Symbols Nerd Font Mono'));
    env.flushRafOnce();
    env.flushRafOnce();

    // Reset to 'default' restores original fontFamily and triggers 2-frame nudge
    const resetRes = terminalFontSync.sync({ terminalFont: 'default' }, env.doc);
    assert.equal(resetRes.active, false);
    assert.equal(resetRes.updated, 1);
    assert.equal(term.options.fontFamily, 'Consolas, monospace');
    assert.equal(env.rafQueue.length, 1);
    env.flushRafOnce();
    assert.equal(host.style.width, 'calc(100% - 1px)');
    env.flushRafOnce();
    assert.equal(host.style.width, '100%');

    // Re-apply then verify dispose(doc) restores original fontFamily cleanly
    terminalFontSync.sync({ terminalFont: 'jetbrains' }, env.doc);
    assert.equal(term.options.fontFamily, terminalFontSync.TERMINAL_FONT_PRESETS.jetbrains);
    env.flushRafOnce();
    env.flushRafOnce();

    terminalFontSync.dispose(env.doc);
    assert.equal(term.options.fontFamily, 'Consolas, monospace');
    env.flushRafOnce();
    env.flushRafOnce();
  } finally {
    terminalFontSync.dispose(env.doc);
  }
});

test('PR #209 __agPrismDomBus subscription (priority:low, throttleMs:80, 0 characterData) dynamically syncs new .xterm nodes', async () => {
  const env = createMockDom();
  let subCall = null;
  let unsubCount = 0;
  env.win.__agPrismDomBus = {
    subscribe(id, cb, opts) {
      subCall = { id, cb, opts };
      return () => { unsubCount += 1; };
    },
  };

  try {
    const first = env.attachMockXterm('Menlo, monospace');
    const r1 = terminalFontSync.sync({ terminalFont: 'jetbrains' }, env.doc);
    assert.equal(r1.updated, 1);
    assert.equal(first.term.options.fontFamily, terminalFontSync.TERMINAL_FONT_PRESETS.jetbrains);
    assert.ok(subCall);
    assert.equal(subCall.id, 'custom-assets-xterm');
    assert.equal(subCall.opts.priority, 'low');
    assert.equal(subCall.opts.throttleMs, 80);
    assert.equal(subCall.opts.doc, env.doc);
    assert.equal(Boolean(subCall.opts.characterData), false);

    // Dynamically add a second .xterm node and fire mutation callback
    const second = env.attachMockXterm('Courier New, monospace');
    subCall.cb([{ addedNodes: [second.xtermEl] }]);
    await new Promise((r) => setTimeout(r, 95));
    assert.equal(second.term.options.fontFamily, terminalFontSync.TERMINAL_FONT_PRESETS.jetbrains);

    terminalFontSync.dispose(env.doc);
    assert.equal(unsubCount, 1);
    assert.equal(first.term.options.fontFamily, 'Menlo, monospace');
    assert.equal(second.term.options.fontFamily, 'Courier New, monospace');
  } finally {
    terminalFontSync.dispose(env.doc);
  }
});

test('terminal-font-sync applyFontToTerminal try/finally cleans tracking maps when restore setter throws TypeError', () => {
  const env = createMockDom();
  const { term } = env.attachMockXterm('Consolas, monospace', '100%');
  try {
    const target = terminalFontSync.TERMINAL_FONT_PRESETS.jetbrains;
    const applied = terminalFontSync.applyFontToTerminal(term, target, env.win);
    assert.equal(applied, true);
    assert.equal(terminalFontSync.getTrackedCount(), 1);
    env.flushRafOnce();
    env.flushRafOnce();

    // Simulate unmounted xterm whose fontFamily setter throws TypeError during restore
    let currentFont = term.options.fontFamily;
    let shouldThrow = true;
    Object.defineProperty(term.options, 'fontFamily', {
      configurable: true,
      enumerable: true,
      get() { return currentFont; },
      set(v) {
        if (shouldThrow) throw new TypeError('xterm instance disposed');
        currentFont = v;
      },
    });

    const restoreRes = terminalFontSync.applyFontToTerminal(term, '', env.win);
    assert.equal(restoreRes, false, 'throwing restore must return false without uncaught exception');
    assert.equal(terminalFontSync.getTrackedCount(), 0, 'finally block must untrack term despite TypeError');

    // Confirm xtermOriginals & xtermApplied were both purged: second restore is a no-op even when setter recovers
    shouldThrow = false;
    assert.equal(terminalFontSync.applyFontToTerminal(term, '', env.win), false);
    assert.equal(currentFont, target);

    // Re-applying tracks fresh with current font as original
    assert.equal(terminalFontSync.applyFontToTerminal(term, terminalFontSync.TERMINAL_FONT_PRESETS.cascadia, env.win), true);
    assert.equal(terminalFontSync.getTrackedCount(), 1);
  } finally {
    terminalFontSync.dispose(env.doc);
  }
});

test('terminal-font-sync nudgeTerminalResize setTimeout fallback restores prevWidth on hung rAF & dispose() forces immediate restore', async () => {
  const env = createMockDom();
  const timers = new Map();
  let nextTimerId = 1;
  let unrefCalls = 0;
  let clearedTimers = 0;
  let cancelledRafs = 0;
  env.win.cancelAnimationFrame = () => { cancelledRafs += 1; };
  env.win.setTimeout = (fn, ms) => {
    const id = {
      _id: nextTimerId++,
      unref() { unrefCalls += 1; },
    };
    timers.set(id, { fn, ms });
    return id;
  };
  env.win.clearTimeout = (id) => {
    if (timers.delete(id)) clearedTimers += 1;
  };

  try {
    const { host, term } = env.attachMockXterm('Consolas, monospace', '88%');

    // 1) Normal 2-frame completion clears the 120ms fallback timer synchronously
    terminalFontSync.sync({ terminalFont: 'jetbrains' }, env.doc);
    assert.equal(timers.size, 1);
    assert.equal(unrefCalls, 1);
    assert.equal([...timers.values()][0].ms, 120);
    env.flushRafOnce();
    assert.equal(host.style.width, 'calc(100% - 1px)');
    env.flushRafOnce();
    assert.equal(host.style.width, '88%');
    assert.equal(timers.size, 0);
    assert.equal(clearedTimers, 1);

    // 2) Hung 2nd rAF: 120ms fallback timer restores prevWidth, cancels hung rAF, and releases xtermNudging
    terminalFontSync.sync({ terminalFont: 'cascadia' }, env.doc);
    assert.equal(timers.size, 1);
    env.flushRafOnce();
    assert.equal(host.style.width, 'calc(100% - 1px)');
    assert.equal(env.rafQueue.length, 1);
    // Simulate 120ms timeout firing while 2nd rAF never triggers
    const [fallbackEntry] = [...timers.entries()];
    timers.delete(fallbackEntry[0]);
    fallbackEntry[1].fn();
    assert.equal(host.style.width, '88%');
    assert.equal(cancelledRafs, 1);
    // Flushing the stale 2nd rAF later is a safe no-op
    env.flushRafOnce();
    assert.equal(host.style.width, '88%');

    // Confirm xtermNudging was released so a new nudge can run immediately
    terminalFontSync.nudgeTerminalResize(term, env.win);
    assert.equal(timers.size, 1);
    env.flushRafOnce();
    assert.equal(host.style.width, 'calc(100% - 1px)');

    // 3) dispose(doc) before 120ms timeout immediately restores prevWidth, cancels rAF & clears fallback timer
    const prevCancelled = cancelledRafs;
    const prevCleared = clearedTimers;
    terminalFontSync.dispose(env.doc);
    assert.equal(host.style.width, '88%');
    assert.equal(timers.size, 0);
    assert.ok(cancelledRafs > prevCancelled, 'dispose must cancel pending rAF');
    assert.ok(clearedTimers > prevCleared, 'dispose must clear pending fallback timeout');
    assert.equal(term.options.fontFamily, 'Consolas, monospace');
    assert.equal(terminalFontSync.getTrackedCount(), 0);
    // Flushing any stale queued rAF after dispose must NOT re-mutate width
    env.flushRafOnce();
    assert.equal(host.style.width, '88%');

    // 4) Real wall-clock 120ms fallback timer check (with real setTimeout)
    const realEnv = createMockDom();
    const realTerm = realEnv.attachMockXterm('Consolas, monospace', '76%');
    try {
      terminalFontSync.sync({ terminalFont: 'sfmono' }, realEnv.doc);
      realEnv.flushRafOnce();
      assert.equal(realTerm.host.style.width, 'calc(100% - 1px)');
      await new Promise((r) => setTimeout(r, 155));
      assert.equal(realTerm.host.style.width, '76%');
    } finally {
      terminalFontSync.dispose(realEnv.doc);
    }
  } finally {
    terminalFontSync.dispose(env.doc);
  }
});

test('terminal-font-sync WeakRef dead-entry cleanup (GC deref=undefined, isConnected=false, and no-WeakRef fallback)', () => {
  // 1) isConnected === false pruning during syncTerminalFonts without blocking live terminals
  const env = createMockDom();
  try {
    const t1 = env.attachMockXterm('Consolas, monospace');
    const t2 = env.attachMockXterm('Menlo, monospace');
    t1.xtermEl.isConnected = true;
    t2.xtermEl.isConnected = true;

    const r1 = terminalFontSync.sync({ terminalFont: 'jetbrains' }, env.doc);
    assert.equal(r1.updated, 2);
    assert.equal(terminalFontSync.getTrackedCount(), 2);
    // Duplicate trackXterm is deduplicated
    terminalFontSync.trackXterm(t1.term);
    assert.equal(terminalFontSync.getTrackedCount(), 2);

    // Mark t2 disconnected -> syncTerminalFonts skips t2, prunes it, and still updates t1
    t2.xtermEl.isConnected = false;
    const r2 = terminalFontSync.sync({ terminalFont: 'cascadia' }, env.doc);
    assert.equal(r2.updated, 1);
    assert.equal(t1.term.options.fontFamily, terminalFontSync.TERMINAL_FONT_PRESETS.cascadia);
    assert.equal(t2.term.options.fontFamily, terminalFontSync.TERMINAL_FONT_PRESETS.jetbrains);
    assert.equal(terminalFontSync.getTrackedCount(), 1);

    const visited = [];
    terminalFontSync.forEachTrackedXterm((t) => visited.push(t));
    assert.deepEqual(visited, [t1.term]);

    terminalFontSync.dispose(env.doc);
    assert.equal(terminalFontSync.getTrackedCount(), 0);
  } finally {
    terminalFontSync.dispose(env.doc);
  }

  // 2) Simulated GC via controllable FakeWeakRef + FinalizationRegistry in isolated VM context
  const termSyncSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'custom-assets', 'terminal-font-sync.js'), 'utf8');
  const refs = new Map();
  class FakeWeakRef {
    constructor(val) {
      this._val = val;
      refs.set(val, this);
    }
    deref() { return this._val; }
  }
  const vmEnv = createMockDom();
  const sandbox = {
    window: vmEnv.win,
    document: vmEnv.doc,
    requestAnimationFrame: vmEnv.win.requestAnimationFrame,
    setTimeout,
    clearTimeout,
    WeakRef: FakeWeakRef,
    FinalizationRegistry: undefined,
    console,
  };
  sandbox.globalThis = sandbox;
  const apiWeak = vm.runInNewContext(`${termSyncSrc}; globalThis.__agPrismTerminalFontSync;`, sandbox);
  const a = vmEnv.attachMockXterm('Consolas, monospace');
  const b = vmEnv.attachMockXterm('Menlo, monospace');
  apiWeak.sync({ terminalFont: 'jetbrains' }, vmEnv.doc);
  assert.equal(apiWeak.getTrackedCount(), 2);

  // Simulate GC collecting b.term (WeakRef.deref() -> undefined) and remove b from DOM
  b.host.remove();
  refs.get(b.term)._val = undefined;
  const walked = [];
  apiWeak.forEachTrackedXterm((t) => walked.push(t));
  assert.deepEqual(walked, [a.term]);
  assert.equal(apiWeak.getTrackedCount(), 1);
  // Restore remaining live terminal cleanly
  const resetWeak = apiWeak.sync({ terminalFont: 'default' }, vmEnv.doc);
  assert.equal(resetWeak.updated, 1);
  assert.equal(a.term.options.fontFamily, 'Consolas, monospace');
  assert.equal(apiWeak.getTrackedCount(), 0);
  apiWeak.dispose(vmEnv.doc);

  // 3) Environment without WeakRef falls back cleanly
  const fbEnv = createMockDom();
  const fbSandbox = {
    window: fbEnv.win,
    document: fbEnv.doc,
    requestAnimationFrame: fbEnv.win.requestAnimationFrame,
    setTimeout,
    clearTimeout,
    WeakRef: undefined,
    FinalizationRegistry: undefined,
    console,
  };
  fbSandbox.globalThis = fbSandbox;
  const apiFallback = vm.runInNewContext(`${termSyncSrc}; globalThis.__agPrismTerminalFontSync;`, fbSandbox);
  const f1 = fbEnv.attachMockXterm('Consolas, monospace');
  f1.xtermEl.isConnected = true;
  apiFallback.sync({ terminalFont: 'sfmono' }, fbEnv.doc);
  assert.equal(apiFallback.getTrackedCount(), 1);
  f1.xtermEl.isConnected = false;
  assert.equal(apiFallback.getTrackedCount(), 0);
  apiFallback.dispose(fbEnv.doc);
});

test('terminal-font-sync prioritizes non-Fiber public paths, bounds Fiber probe, and trips circuit breaker safely', () => {
  const env = createMockDom();
  try {
    // 1) Pure non-Fiber public paths (__agTerminal, terminal, win.__agXtermInstances) skip Fiber completely
    const mkPlainXterm = (font) => {
      const host = env.mkElement('div');
      const xtermEl = env.mkElement('div');
      xtermEl.classList.add('xterm');
      host.appendChild(xtermEl);
      env.doc.body.appendChild(host);
      const term = {
        options: { fontFamily: font },
        element: xtermEl,
        resize() {},
        refresh() {},
      };
      return { host, xtermEl, term };
    };

    const pub1 = mkPlainXterm('Consolas, monospace');
    pub1.xtermEl.__agTerminal = pub1.term;
    let trapReadCount = 0;
    Object.defineProperty(pub1.host, '__reactFiber$trap', {
      enumerable: true,
      get() { trapReadCount += 1; throw new Error('Fiber must not be touched when public handle matches'); },
    });

    const pub2 = mkPlainXterm('Menlo, monospace');
    pub2.host.terminal = pub2.term;

    const pub3 = mkPlainXterm('Courier New, monospace');
    env.win.__agXtermInstances = [pub3.term];

    const foundPub = terminalFontSync.findXtermInstances(env.doc);
    assert.equal(foundPub.length, 3);
    assert.equal(trapReadCount, 0, 'public path must bypass React Fiber entirely');
    assert.equal(terminalFontSync.getFiberProbeState().tripped, false);

    // 2) Pure DOM .xterm with no Fiber returns [] cleanly without tripping circuit
    const domOnlyEnv = createMockDom();
    const domEl = domOnlyEnv.mkElement('div');
    domEl.classList.add('xterm');
    domOnlyEnv.doc.body.appendChild(domEl);
    assert.deepEqual(terminalFontSync.findXtermInstances(domOnlyEnv.doc), []);
    assert.equal(terminalFontSync.getFiberProbeState().tripped, false);

    // 3) Bounded Fiber probe: hook beyond step >= 8 is NOT matched; 3 consecutive misses trip circuit breaker
    const driftEnv = createMockDom();
    const driftHost = driftEnv.mkElement('div');
    const driftEl = driftEnv.mkElement('div');
    driftEl.classList.add('xterm');
    driftHost.appendChild(driftEl);
    driftEnv.doc.body.appendChild(driftHost);
    const hiddenTerm = { options: { fontFamily: 'monospace' }, element: driftEl, resize() {}, refresh() {} };
    // Build a 10-step hook chain placing hiddenTerm at index 9 (>= FIBER_MAX_HOOK_STEPS = 8)
    let deepHook = { memoizedState: { current: hiddenTerm }, next: null };
    for (let i = 0; i < 9; i++) deepHook = { memoizedState: null, next: deepHook };
    let fiberReads = 0;
    Object.defineProperty(driftHost, '__reactFiber$drift', {
      enumerable: true,
      get() {
        fiberReads += 1;
        return { stateNode: null, memoizedState: deepHook, return: null };
      },
    });

    assert.deepEqual(terminalFontSync.findXtermInstances(driftEnv.doc), []);
    assert.equal(terminalFontSync.getFiberProbeState().tripped, false);
    assert.deepEqual(terminalFontSync.findXtermInstances(driftEnv.doc), []);
    assert.equal(terminalFontSync.getFiberProbeState().tripped, false);
    assert.deepEqual(terminalFontSync.findXtermInstances(driftEnv.doc), []);
    assert.equal(terminalFontSync.getFiberProbeState().tripped, true, '3 consecutive full-scan Fiber misses must trip circuit');

    // Subsequent scan must silently skip Fiber (0 new fiberReads), while public path & glyph CSS still work
    const readsAtTrip = fiberReads;
    assert.deepEqual(terminalFontSync.findXtermInstances(driftEnv.doc), []);
    assert.equal(fiberReads, readsAtTrip, 'tripped circuit must not touch Fiber again');
    driftEl.__agTerminal = hiddenTerm;
    assert.deepEqual(terminalFontSync.findXtermInstances(driftEnv.doc), [hiddenTerm]);
    assert.ok(terminalFontSync.buildTerminalGlyphStackCss(true).includes('.xterm-rows'));

    // 4) Throwing Fiber getters never throw uncaught errors and trip circuit at error threshold
    terminalFontSync.dispose(driftEnv.doc);
    assert.equal(terminalFontSync.getFiberProbeState().tripped, false);
    const errEnv = createMockDom();
    const errHost = errEnv.mkElement('div');
    const errEl = errEnv.mkElement('div');
    errEl.classList.add('xterm');
    errHost.appendChild(errEl);
    errEnv.doc.body.appendChild(errHost);
    const throwingFiber = {};
    for (const k of ['stateNode', 'ref', 'memoizedState', 'return']) {
      Object.defineProperty(throwingFiber, k, {
        enumerable: true,
        get() { throw new TypeError(`blocked ${k}`); },
      });
    }
    errHost.__reactFiber$broken = throwingFiber;
    assert.doesNotThrow(() => {
      assert.deepEqual(terminalFontSync.findXtermInstances(errEnv.doc), []);
    });
    assert.equal(terminalFontSync.getFiberProbeState().tripped, true);
  } finally {
    terminalFontSync.dispose(env.doc);
  }
});

// 6. 9-Locale i18n & Zero-Residue Teardown (CUSTOM_ASSETS_REMOVE_EXPRESSION)
test('custom-assets-i18n covers all 9 canonical locales with 0 CJK in non-CJK, 0 yue, 0 forbidden terms', () => {
  assert.deepEqual([...customAssetsI18n.LOCALES], CANONICAL_9_LOCALES);
  assert.equal(customAssetsI18n.LOCALES.includes('yue'), false);
  assert.equal(customAssetsI18n.normalizeLocale('yue'), 'zh-CN');
  assert.equal(customAssetsI18n.normalizeLocale('zh-HK'), 'zh-TW');

  const keys = Object.keys(customAssetsI18n.TABLE);
  assert.ok(keys.length >= 25);

  for (const loc of CANONICAL_9_LOCALES) {
    const dict = customAssetsI18n.getStrings(loc);
    for (const key of keys) {
      const val = dict[key];
      assert.equal(typeof val, 'string', `${loc}.${key} must be string`);
      assert.ok(val.trim().length > 0, `${loc}.${key} must be non-empty`);
      assert.equal(customAssetsI18n.t(loc, key), val);
      assert.equal(FORBIDDEN_TERM_RE.test(val), false, `Forbidden term in ${loc}.${key}: ${val}`);
      if (NON_CJK_6_LOCALES.includes(loc)) {
        assert.equal(CJK_RE.test(val), false, `CJK leak in non-CJK locale ${loc}.${key}: ${val}`);
      }
    }
  }

  assert.equal(customAssetsI18n.t('en', 'customCssStatusActive', { kb: '4.2' }), 'Active (4.2 KB)');
  assert.equal(customAssetsI18n.t('zh-CN', 'customCssStatusBlockedImports', { n: 3 }), '已安全拦截 3 条 @import 规则');
});

test('CUSTOM_ASSETS_REMOVE_EXPRESSION performs zero-residue teardown of styles, attrs, xterm & globals', () => {
  withTempDir((tmpDir) => {
    fs.writeFileSync(path.join(tmpDir, 'custom.css'), ':root { --ag-teardown: 1; }\n', 'utf8');
    const env = createMockDom();
    const { term } = env.attachMockXterm('Consolas, monospace');
    const ctx = env.createVmContext();

    const payload = buildCustomAssetsChannel(
      { customCss: 'on', uiFont: 'inter', terminalFont: 'nerd-mono' },
      { noCache: true, customCssRootDir: tmpDir }
    );
    const mounted = vm.runInContext(payload, ctx);
    assert.equal(mounted.ok, true);

    assert.ok(env.doc.getElementById('ag-prism-ui-font-style'));
    assert.ok(env.doc.getElementById('ag-prism-custom-css'));
    assert.equal(env.doc.documentElement.getAttribute('data-ag-cs-ui-font'), 'inter');
    assert.equal(env.doc.documentElement.getAttribute('data-ag-cs-terminal-font'), 'nerd-mono');
    assert.equal(env.doc.documentElement.getAttribute('data-ag-prism-custom-css'), 'active');
    assert.notEqual(term.options.fontFamily, 'Consolas, monospace');
    assert.ok(ctx.window.__agPrismCustomAssets);
    assert.ok(ctx.window.__agPrismCustomAssetsI18n);
    assert.ok(ctx.window.__agPrismTerminalFontSync);

    const removed = vm.runInContext(CUSTOM_ASSETS_REMOVE_EXPRESSION, ctx);
    assert.equal(removed.ok, true);
    assert.equal(removed.status, 'off');

    assert.equal(env.doc.getElementById('ag-prism-ui-font-style'), null);
    assert.equal(env.doc.getElementById('ag-prism-custom-css'), null);
    assert.equal(env.doc.documentElement.hasAttribute('data-ag-cs-ui-font'), false);
    assert.equal(env.doc.documentElement.hasAttribute('data-ag-cs-terminal-font'), false);
    assert.equal(env.doc.documentElement.hasAttribute('data-ag-prism-custom-css'), false);
    assert.equal(term.options.fontFamily, 'Consolas, monospace');
    for (const k of ['__agPrismCustomAssets', '__agPrismCustomAssetsI18n', '__agPrismTerminalFontSync']) {
      assert.equal(ctx.window[k], undefined);
      assert.equal(ctx.globalThis[k], undefined);
    }
  });
});

// 7. Daemon Helper src/daemon/custom-css-loader.mjs Tests
test('openExternalFileSafe enforces path/type/size/symlink security & test-runtime suppression', () => {
  withTempDir((tmpDir) => {
    const validCss = path.join(tmpDir, 'custom.css');
    const txtFile = path.join(tmpDir, 'notes.txt');
    const bigCss = path.join(tmpDir, 'big.css');
    const dirCss = path.join(tmpDir, 'dir.css');
    fs.writeFileSync(validCss, ':root { --ok: 1; }\n', 'utf8');
    fs.writeFileSync(txtFile, 'hello', 'utf8');
    fs.writeFileSync(bigCss, 'a'.repeat(MAX_CUSTOM_CSS_BYTES + 1), 'utf8');
    fs.mkdirSync(dirCss);

    const spawnCalls = [];
    const mockSpawn = (cmd, args, opts) => {
      let unrefCalled = false;
      spawnCalls.push({ cmd, args, opts, get unrefCalled() { return unrefCalled; } });
      return { on() {}, unref() { unrefCalled = true; } };
    };

    const badPaths = [
      txtFile, 'custom.css', './custom.css', '\\\\evil\\share\\custom.css', '//evil/share/custom.css',
      path.join(tmpDir, 'bad\x07.css'), path.join(tmpDir, 'bad\n.css'), path.join(tmpDir, 'bad\0.css'), bigCss, dirCss,
    ];
    for (const p of badPaths) {
      assert.equal(openExternalFileSafe(p, { allowInTest: true, spawnFn: mockSpawn }), false, `must reject: ${JSON.stringify(p)}`);
    }
    assert.equal(spawnCalls.length, 0);

    // Symlink rejection (best-effort on Windows)
    const symCss = path.join(tmpDir, 'sym.css');
    if (tryCreateSymlink(validCss, symCss)) {
      assert.equal(openExternalFileSafe(symCss, { allowInTest: true, spawnFn: mockSpawn }), false);
      assert.equal(spawnCalls.length, 0);
    }

    // Automated test-runtime suppression when using real default spawnFn and allowInTest: false
    assert.equal(openExternalFileSafe(validCss, { allowInTest: false }), false);
    assert.equal(openExternalFileSafe(validCss), false);

    // Allowed dispatch across win32 / darwin / linux with mock spawnFn
    const realValidCss = fs.realpathSync(validCss);
    if (process.platform === 'win32') {
      assert.equal(openExternalFileSafe(validCss, { platform: 'win32', allowInTest: true, spawnFn: mockSpawn }), true);
      assert.equal(openExternalFileSafe(validCss, { platform: 'darwin', allowInTest: true, spawnFn: mockSpawn }), true);
      assert.equal(openExternalFileSafe(validCss, { platform: 'linux', allowInTest: true, spawnFn: mockSpawn }), true);
      assert.equal(spawnCalls.length, 3);
      assert.equal(spawnCalls[0].cmd, 'explorer.exe');
      assert.equal(spawnCalls[0].args[0], realValidCss.replace(/\//g, '\\'));
      assert.deepEqual(spawnCalls[0].opts, { detached: true, stdio: 'ignore', windowsHide: true });
      assert.equal(spawnCalls[0].unrefCalled, true);
      assert.equal(spawnCalls[1].cmd, 'open');
      assert.deepEqual(spawnCalls[1].args, ['--', realValidCss]);
      assert.equal(spawnCalls[2].cmd, 'xdg-open');
      assert.deepEqual(spawnCalls[2].args, [realValidCss]);
    } else {
      // On POSIX hosts, validCss is a POSIX path so platform:'win32' must reject it as non-Windows absolute path
      assert.equal(openExternalFileSafe(validCss, { platform: 'win32', allowInTest: true, spawnFn: mockSpawn }), false);
      assert.equal(openExternalFileSafe(validCss, { platform: 'darwin', allowInTest: true, spawnFn: mockSpawn }), true);
      assert.equal(openExternalFileSafe(validCss, { platform: 'linux', allowInTest: true, spawnFn: mockSpawn }), true);
      assert.equal(spawnCalls.length, 2);
      assert.equal(spawnCalls[0].cmd, 'open');
      assert.deepEqual(spawnCalls[0].args, ['--', realValidCss]);
      assert.deepEqual(spawnCalls[0].opts, { detached: true, stdio: 'ignore', windowsHide: true });
      assert.equal(spawnCalls[0].unrefCalled, true);
      assert.equal(spawnCalls[1].cmd, 'xdg-open');
      assert.deepEqual(spawnCalls[1].args, [realValidCss]);
    }
  });
});

test('handleCustomCssStatus, handleCustomCssOpen, handleCustomCssCreateTemplate & handleCustomCssSettingAction', async () => {
  await withTempDirAsync(async (tmpDir) => {
    const openedPaths = [];
    const refreshCalls = [];
    const rpc = {
      getRootDir: () => tmpDir,
      channelOrchestrator: {
        async refreshCustomAssetsChannel(opts) {
          refreshCalls.push(opts);
          return { ok: true, refreshed: true };
        },
      },
    };
    const deps = { openExternalFile: (p) => { openedPaths.push(p); return true; } };

    // 1) Missing state
    const stMissing = await handleCustomCssStatus(rpc);
    assert.equal(stMissing.ok, true);
    assert.equal(stMissing.status, 'missing');
    assert.equal(stMissing.exists, false);
    assert.equal(stMissing.blocked, false);

    const openMissing = await handleCustomCssOpen(rpc, deps);
    assert.equal(openMissing.ok, false);
    assert.equal(openMissing.status, 'missing');
    assert.equal(openMissing.opened, false);
    assert.equal(openedPaths.length, 0);

    // 2) Create template via setting action
    const created = await handleCustomCssSettingAction(rpc, 'custom-css-create-template', deps);
    assert.equal(created.ok, true);
    assert.equal(created.created, true);
    assert.equal(created.exists, true);
    assert.equal(created.status, 'empty');
    assert.equal(created.opened, true);
    assert.deepEqual(refreshCalls, [{ forceEval: true }]);
    assert.equal(openedPaths.length, 1);

    // 3) Active CSS with blocked @import -> status + open + non-overwrite create-template
    const cssPath = path.join(tmpDir, 'custom.css');
    fs.writeFileSync(cssPath, '@import "x.css";\n:root { --accent: #fff; }\n', 'utf8');

    const stActive = await handleCustomCssSettingAction(rpc, 'custom-css-status');
    assert.equal(stActive.ok, true);
    assert.equal(stActive.status, 'active');
    assert.equal(stActive.exists, true);
    assert.equal(stActive.blocked, false);
    assert.equal(stActive.blockedImports, 1);

    const openActive = await handleCustomCssSettingAction(rpc, 'custom-css-open', deps);
    assert.equal(openActive.ok, true);
    assert.equal(openActive.opened, true);
    assert.equal(openActive.status, 'active');
    assert.equal(openedPaths.length, 2);

    const createdAgain = await handleCustomCssCreateTemplate(rpc, deps);
    assert.equal(createdAgain.ok, true);
    assert.equal(createdAgain.created, false);
    assert.equal(createdAgain.exists, true);
    assert.equal(createdAgain.status, 'active');

    const openFail = await handleCustomCssOpen(rpc, { openExternalFile: () => false });
    assert.equal(openFail.ok, false);
    assert.equal(openFail.opened, false);

    // 4) Reload action & unknown action
    assert.deepEqual(await handleCustomCssSettingAction(rpc, 'custom-css-reload'), { ok: true, refreshed: true });
    assert.deepEqual(
      await handleCustomCssSettingAction({}, 'custom-css-reload'),
      { ok: false, reason: 'channel-orchestrator-unavailable' }
    );
    assert.equal(await handleCustomCssSettingAction(rpc, 'not-a-custom-css-action'), null);

    // 5) Oversized file blocked on status & open
    fs.writeFileSync(cssPath, 'a'.repeat(MAX_CUSTOM_CSS_BYTES + 1), 'utf8');
    const stLarge = await handleCustomCssStatus(rpc);
    assert.equal(stLarge.status, 'rejected-too-large');
    assert.equal(stLarge.blocked, true);

    const openLarge = await handleCustomCssOpen(rpc, deps);
    assert.equal(openLarge.ok, false);
    assert.equal(openLarge.blocked, true);
    assert.equal(openLarge.status, 'rejected-too-large');
    assert.equal(openLarge.opened, false);
  });
});

test('Ch19 font payload excludes unrelated preferences and preserves font choices', () => {
  const base = { uiFont: 'custom', uiFontCustom: 'PrismFixtureFont', language: 'en' };
  const first = buildCustomAssetsChannel(base);
  assert.ok(first.includes('PrismFixtureFont'));
  const unrelated = buildCustomAssetsChannel({ ...base, mascot: 'off', extraPreference: 'unusedFixture' });
  assert.equal(first, unrelated);
  assert.ok(!first.includes('unusedFixture'));
  assert.ok(first !== buildCustomAssetsChannel({ ...base, uiFontCustom: 'AnotherFixtureFont' }));
});
