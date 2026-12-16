// prism-rim-canvas 模块域单测：主输入框全周棱镜光 vs 问答卡/排队卡底边环境棱镜反射
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
const { createPrismRimCanvasController } = require(path.join(ROOT, 'prism-rim-canvas.js'));

function createMockRimDom() {
  const attrsOf = new WeakMap();
  const makeStyle = () => {
    const map = new Map();
    return {
      setProperty(k, v) { map.set(k, String(v)); },
      getPropertyValue(k) { return map.get(k) || ''; },
      removeProperty(k) { map.delete(k); },
    };
  };
  const makeCtx = () => {
    const ops = [];
    return {
      ops,
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      lineWidth: 1,
      strokeStyle: '',
      fillStyle: '',
      clearRect(...a) { ops.push(['clearRect', ...a]); },
      beginPath() {},
      roundRect(...a) { ops.push(['roundRect', ...a]); },
      moveTo() {},
      lineTo() {},
      arcTo() {},
      closePath() {},
      save() { ops.push(['save']); },
      restore() { ops.push(['restore']); },
      clip() { ops.push(['clip']); },
      translate(...a) { ops.push(['translate', ...a]); },
      fill() { ops.push(['fill', this.globalAlpha]); },
      fillRect(...a) { ops.push(['fillRect', ...a]); },
      stroke() { ops.push(['stroke', this.lineWidth, this.globalAlpha, this.globalCompositeOperation]); },
      createRadialGradient(...a) {
        ops.push(['radial', ...a]);
        return { addColorStop() {} };
      },
      createLinearGradient(...a) {
        ops.push(['linear', ...a]);
        return { addColorStop() {} };
      },
    };
  };
  const boxes = [];
  const makeEl = (tag, attrs = {}, rect = { left: 100, top: 200, width: 400, height: 120, right: 500, bottom: 320 }) => {
    const am = new Map(Object.entries(attrs));
    const cls = new Set(String(attrs.class || '').split(/\s+/).filter(Boolean));
    const kids = [];
    const ctx = tag === 'canvas' ? makeCtx() : null;
    const el = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      isConnected: true,
      width: 0,
      height: 0,
      style: makeStyle(),
      children: kids,
      parentElement: null,
      classList: {
        contains: (c) => cls.has(c),
        add: (...a) => a.forEach((c) => cls.add(c)),
        remove: (...a) => a.forEach((c) => cls.delete(c)),
      },
      getAttribute: (k) => (am.has(k) ? am.get(k) : null),
      setAttribute: (k, v) => {
        am.set(k, String(v));
        if (k === 'class') { cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); }
      },
      removeAttribute: (k) => am.delete(k),
      hasAttribute: (k) => am.has(k),
      get firstElementChild() { return kids[0] || null; },
      get nextElementSibling() {
        const p = el.parentElement;
        if (!p) return null;
        const i = p.children.indexOf(el);
        return i >= 0 ? p.children[i + 1] || null : null;
      },
      appendChild(c) { c.parentElement = el; kids.push(c); return c; },
      remove() { el.isConnected = false; if (el.parentElement) { const i = el.parentElement.children.indexOf(el); if (i >= 0) el.parentElement.children.splice(i, 1); } },
      querySelector: (s) => (s === '.ag-cs-prism-rim-cv' ? kids.find((k) => k.className === 'ag-cs-prism-rim-cv') || null : null),
      getBoundingClientRect: () => rect,
      getContext: () => ctx,
      _ctx: ctx,
    };
    Object.defineProperty(el, 'className', {
      get: () => Array.from(cls).join(' '),
      set: (v) => { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); },
    });
    attrsOf.set(el, am);
    return el;
  };
  const html = makeEl('html', { 'data-ag-cs-ambient': '1', 'data-ag-cs-motion': 'ultra', 'data-ag-cs-theme': 'dark' });
  const doc = {
    hidden: false,
    documentElement: html,
    createElement: (tag) => makeEl(tag),
    getElementById: () => null,
    querySelectorAll: (sel) => {
      if (sel.includes('data-ag-cs-prism-box="1"')) return boxes.filter((b) => b.getAttribute('data-ag-cs-prism-box') === '1');
      if (sel.includes('.ag-cs-prism-rim-cv')) return boxes.map((b) => b.querySelector('.ag-cs-prism-rim-cv')).filter(Boolean);
      return [];
    },
    addEventListener() {},
    removeEventListener() {},
  };
  return { doc, html, boxes, makeEl };
}

test('rim ignores child compositor effects and refreshes moved ancestors without rescanning boxes', (t) => {
  const { doc, boxes, makeEl } = createMockRimDom();
  const listeners = new Map(), rafs = [], timers = new Map();
  let now = 100, scans = 0, reads = 0, nextTimer = 1, resize;
  doc.addEventListener = (name, fn) => listeners.set(name, fn);
  doc.removeEventListener = (name) => listeners.delete(name);
  const query = doc.querySelectorAll;
  doc.querySelectorAll = sel => { scans++; return query(sel); };
  const parent = makeEl('div'), box = makeEl('div', { 'data-ag-cs-prism-box': '1' });
  const child = makeEl('button'); parent.appendChild(box); box.appendChild(child); boxes.push(box);
  const rect = box.getBoundingClientRect;
  box.getBoundingClientRect = () => { reads++; return rect(); };
  const replacements = {
    document: doc, performance: { now: () => now },
    requestAnimationFrame: fn => { rafs.push(fn); return rafs.length; }, cancelAnimationFrame() {},
    setTimeout: fn => { const id = nextTimer++; timers.set(id, fn); return id; }, clearTimeout: id => timers.delete(id),
    ResizeObserver: class { constructor(fn) { resize = fn; } observe() {} unobserve() {} disconnect() {} },
    __agDomBus: undefined, __agPrismDomBus: undefined,
  };
  const saved = new Map(Object.keys(replacements).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, value] of Object.entries(replacements)) Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
  t.after(() => { for (const [k, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, k, descriptor); else delete globalThis[k]; } });
  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false, isDarkTheme: () => true, motionReduced: () => false,
    getMinFrameGapMs: () => 0, getAmbientIntensity: () => 1, canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: fn => fn(),
  });
  const flush = () => { while (rafs.length) rafs.shift()(now += 16); };
  try {
    ctl.onPointerMove({ clientX: 250, clientY: 210, target: box }); flush();
    const initialScans = scans, initialReads = reads;
    for (let i = 0; i < 20; i++) {
      listeners.get('animationend')({ type: 'animationend', target: child, animationName: 'agPp2dPress' });
      listeners.get('transitionend')({ type: 'transitionend', target: child, propertyName: 'transform' });
      flush();
    }
    assert.equal(scans, initialScans, 'Child effects must not scan the document');
    assert.equal(reads, initialReads, 'Child transforms must not invalidate ancestor geometry');
    assert.equal(rafs.length, 0);
    listeners.get('transitionend')({ type: 'transitionend', target: parent, propertyName: 'transform' }); flush();
    assert.ok(reads > initialReads, 'Ancestor movement must refresh geometry');
    assert.equal(scans, initialScans, 'Movement must reuse known boxes');
    const beforeLayout = reads;
    listeners.get('transitionend')({ type: 'transitionend', target: child, propertyName: 'margin-top' }); flush();
    assert.equal(reads, beforeLayout, 'Descendant transitions stay ignored while ResizeObserver handles real box size changes');
    const beforeResize = reads;
    resize([]); flush();
    assert.ok(reads > beforeResize, 'ResizeObserver still invalidates child-driven box size changes');
  } finally { ctl.teardown(); }
  assert.equal(listeners.size, 0);
  assert.equal(timers.size, 0);
});

test('surface-composer-card 使用全周 prism rim，interaction-takeover-card 与 queued-messages-card 统一底边环境反射', () => {
  const { doc, boxes, makeEl } = createMockRimDom();
  const prevDoc = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;
  const rafs = [];
  let now = 100;

  globalThis.document = doc;
  globalThis.requestAnimationFrame = (cb) => { rafs.push(cb); return rafs.length; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.performance = { now: () => now };

  const composerCard = makeEl(
    'div',
    { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' },
    { left: 100, top: 760, width: 420, height: 96, right: 520, bottom: 856 }
  );
  const tkCard = makeEl(
    'div',
    { 'data-testid': 'interaction-takeover-card', class: 'agy-takeover-frame', 'data-ag-cs-prism-box': '1', 'data-ag-cs-prism-reflect': 'bottom' },
    { left: 100, top: 100, width: 420, height: 140, right: 520, bottom: 240 }
  );
  const queuedCard = makeEl(
    'div',
    { 'data-testid': 'queued-messages-card', 'data-ag-cs-prism-box': '1', 'data-ag-cs-prism-reflect': 'bottom' },
    { left: 100, top: 300, width: 420, height: 60, right: 520, bottom: 360 }
  );
  boxes.push(composerCard, tkCard, queuedCard);

  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false,
    isDarkTheme: () => true,
    motionReduced: () => false,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'default',
    canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
  });

  try {
    ctl.mountNewBoxes();
    // 1) 鼠标停留在问答卡底边附近（y=210，不命中下方 queued/composer）-> 问答卡走底边环境棱镜反射（lineWidth 1.15 + 0.46x 衰减 + destination-in 线性渐变裁切）
    ctl.onPointerMove({ clientX: 260, clientY: 210, target: tkCard });
    while (rafs.length) rafs.shift()(now += 16);

    const compCv = composerCard.querySelector('.ag-cs-prism-rim-cv');
    const tkCv = tkCard.querySelector('.ag-cs-prism-rim-cv');
    const qCv = queuedCard.querySelector('.ag-cs-prism-rim-cv');
    assert.ok(compCv && tkCv && qCv, '主输入框、问答卡与排队卡均应挂载 prism rim canvas');

    const tkStroke = tkCv._ctx.ops.find((op) => op[0] === 'stroke');
    assert.ok(tkStroke, '问答卡应绘制底边环境棱镜反射 stroke');
    assert.equal(tkStroke[1], 1.15, '问答卡底边反射线宽应保持 1.15');
    assert.ok(tkStroke[2] < 0.5, '问答卡底边反射应经 0.46x 克制衰减');
    assert.equal(tkCv._ctx.ops.some((op) => op[0] === 'linear'), true, '问答卡应启用底边反射 destination-in 线性裁切');

    // 2) 鼠标移动到排队卡底边（y=358）-> 排队卡保持一致底边反射（lineWidth 1.15 + destination-in 线性渐变裁切）
    qCv._ctx.ops.length = 0;
    ctl.onPointerMove({ clientX: 260, clientY: 358, target: queuedCard });
    while (rafs.length) rafs.shift()(now += 16);
    const qStroke = qCv._ctx.ops.find((op) => op[0] === 'stroke');
    assert.ok(qStroke, '排队卡应正常绘制底边反射 stroke');
    assert.equal(qStroke[1], 1.15, '排队卡底边反射线宽应保持 1.15');
    assert.equal(qCv._ctx.ops.some((op) => op[0] === 'linear'), true, '排队卡应保留底边反射 destination-in 线性裁切');

    // 3) 鼠标停留在主输入框边缘（y=770）-> 主输入框全周光框应全强度绘制，且不触发 destination-in 裁切
    compCv._ctx.ops.length = 0;
    ctl.onPointerMove({ clientX: 260, clientY: 770, target: composerCard });
    while (rafs.length) rafs.shift()(now += 16);
    const compOps = compCv._ctx.ops;
    const compStroke = compOps.find((op) => op[0] === 'stroke');
    assert.ok(compStroke, '鼠标在主输入框边缘时必须绘制全周棱镜边框 stroke');
    assert.equal(compStroke[1], 1.45, '主输入框全周棱镜边框线宽应为 1.45');
    assert.equal(compStroke[2], 1, '主输入框全周棱镜边框不应被底边反射 0.46x 衰减');
    assert.equal(compOps.some((op) => op[0] === 'linear'), false, '主输入框全周光框不得套用 destination-in 底边渐变裁切');
  } finally {
    ctl.teardown();
    globalThis.document = prevDoc;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
  }

  // style.css 共享底边反射 canvas 样式与暗/浅双主题边缘质感契约
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.ok(
    css.includes('& .surface-composer-card>.ag-cs-prism-rim-cv,& [data-ag-cs-prism-reflect="bottom"]>.ag-cs-prism-rim-cv{'),
    'style.css 必须为 [data-ag-cs-prism-reflect="bottom"] 卡片（含问答卡与排队卡）挂载共享 .ag-cs-prism-rim-cv 定位样式'
  );
  assert.ok(
    css.includes('& :is([data-testid="interaction-takeover-card"],.agy-takeover-frame){border-color:var(--border,var(--ag-cs-border-2))!important;'),
    'style.css 必须赋予暗色问答卡与输入框呼应的边缘质感'
  );
  assert.ok(
    css.includes('border-color:rgba(15,23,42,.11)!important;box-shadow:var(--_sp),0 1px 3px rgba(15,23,42,.06)'),
    'style.css 必须赋予浅色问答卡清晰的边缘高光与质感'
  );
});

test('同一 surface-composer-card 节点圆角从 28px 切换为 10px/14px/6px 时，markDirty 与 invalidateMetrics 均立即同步 roundRect 半径绝不锁死旧值', () => {
  const { doc, boxes, makeEl } = createMockRimDom();
  const prevDoc = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;
  const prevGcs = globalThis.getComputedStyle;
  const prevDpr = globalThis.devicePixelRatio;
  const rafs = [];
  let now = 100;
  let currentCornerPx = '28px';

  globalThis.document = doc;
  globalThis.requestAnimationFrame = (cb) => { rafs.push(cb); return rafs.length; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.performance = { now: () => now };
  globalThis.devicePixelRatio = 1;
  globalThis.getComputedStyle = (el) => ({
    borderTopLeftRadius: el === composerCard ? currentCornerPx : '10px',
  });

  const composerCard = makeEl(
    'div',
    { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' },
    { left: 100, top: 760, width: 420, height: 96, right: 520, bottom: 856 }
  );
  boxes.push(composerCard);

  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false,
    isDarkTheme: () => true,
    motionReduced: () => false,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'default',
    canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
  });

  try {
    ctl.mountNewBoxes();
    ctl.onPointerMove({ clientX: 260, clientY: 770, target: composerCard });
    while (rafs.length) rafs.shift()(now += 16);

    const readDrawnRoundRect = () => {
      const tr = compCv._ctx.ops.find((op) => op[0] === 'translate');
      const rr = compCv._ctx.ops.find((op) => op[0] === 'roundRect');
      assert.ok(tr && rr, '应包含 translate 与 roundRect 绘制指令');
      return [tr[1] + rr[1], tr[2] + rr[2], rr[3], rr[4], rr[5]];
    };

    const compCv = composerCard.querySelector('.ag-cs-prism-rim-cv');
    assert.ok(compCv, '主输入框应挂载 prism rim canvas');
    assert.equal(compCv.width, 422, 'w 应为 rect.width + ip(2)');
    assert.equal(compCv.height, 98, 'h 应为 rect.height + ip(2)');
    assert.deepEqual(readDrawnRoundRect(), [1, 1, 420, 96, 28], '初始 Chat 复用节点应按 28px 绘制');

    // 切回 Agent 模式：同一 DOM 节点圆角变为 10px，仅触发 markDirty() -> rfBox() 必须重读 readRad(box, 10)
    currentCornerPx = '10px';
    compCv._ctx.ops.length = 0;
    ctl.markDirty();
    ctl.onPointerMove({ clientX: 264, clientY: 770, target: composerCard });
    while (rafs.length) rafs.shift()(now += 16);
    assert.deepEqual(readDrawnRoundRect(), [1, 1, 420, 96, 10], 'markDirty() 重扫描后圆角必须立即同步为 10px，绝不滞留 28px');

    // 切换 cornerStyle=soft (14px) 并调用 invalidateMetrics()，无需移动鼠标也要直接刷新重绘
    currentCornerPx = '14px';
    compCv._ctx.ops.length = 0;
    ctl.invalidateMetrics();
    while (rafs.length) rafs.shift()(now += 16);
    assert.deepEqual(readDrawnRoundRect(), [1, 1, 420, 96, 14], 'invalidateMetrics() 应立即以 14px 同心重绘');

    // 切换 cornerStyle=sharp (6px) 并调用 invalidateMetrics()
    currentCornerPx = '6px';
    compCv._ctx.ops.length = 0;
    ctl.invalidateMetrics();
    while (rafs.length) rafs.shift()(now += 16);
    assert.deepEqual(readDrawnRoundRect(), [1, 1, 420, 96, 6], 'invalidateMetrics() 应立即以 6px 同心重绘');
  } finally {
    ctl.teardown();
    globalThis.document = prevDoc;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
    globalThis.getComputedStyle = prevGcs;
    globalThis.devicePixelRatio = prevDpr;
  }

  // 验证 ui-runtime.js 监听 data-ag-prism-mode 与 data-ag-cs-corners 变更时均调用 invRim()
  const uiRt = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  assert.ok(uiRt.includes('data-ag-cs-corners'), 'ui-runtime.js ROOT_ATTR_FILTER 必须包含 data-ag-cs-corners');
  assert.match(
    uiRt,
    /if\s*\(an\s*===\s*'data-ag-prism-mode'\s*\|\|\s*an\s*===\s*'data-ag-cs-corners'\)\s*\{\s*invRim\(\);/,
    'ui-runtime.js 必须在 data-ag-prism-mode 或 data-ag-cs-corners 变更时立即调用 invRim()'
  );
});

test('prism-rim-canvas 事件驱动矩形与圆角缓存、原生 rAF 节拍对齐、15s 热纹理复用与隐身/失焦立即显存回收', () => {
  const { doc, boxes, makeEl } = createMockRimDom();
  const prevDoc = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;
  const prevGcs = globalThis.getComputedStyle;
  const prevDpr = globalThis.devicePixelRatio;
  const prevRo = globalThis.ResizeObserver;
  const prevSetT = globalThis.setTimeout;
  const prevClrT = globalThis.clearTimeout;

  const rafs = [];
  const timers = new Map();
  let timerSeq = 1;
  let now = 100;
  let gcsCalls = 0;
  let rectCalls = 0;
  let curRadius = '16px';
  let roCb = null;

  globalThis.document = doc;
  globalThis.requestAnimationFrame = (cb) => { rafs.push(cb); return rafs.length; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.performance = { now: () => now };
  globalThis.devicePixelRatio = 1;
  globalThis.getComputedStyle = () => { gcsCalls++; return { borderTopLeftRadius: curRadius }; };
  globalThis.ResizeObserver = class {
    constructor(cb) { roCb = cb; }
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  globalThis.setTimeout = (fn, ms) => { const id = timerSeq++; timers.set(id, { fn, ms }); return id; };
  globalThis.clearTimeout = (id) => { timers.delete(id); };

  const baseRect = { left: 100, top: 760, width: 420, height: 96, right: 520, bottom: 856 };
  const composerCard = makeEl('div', { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' }, baseRect);
  composerCard.getBoundingClientRect = () => { rectCalls++; return baseRect; };
  boxes.push(composerCard);

  let minGap = 0;
  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false,
    isDarkTheme: () => true,
    motionReduced: () => false,
    getMinFrameGapMs: () => minGap,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'default',
    canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
  });

  try {
    // 1) 初始挂载 canvas 默认 display:none（0x0，绝不留幽灵合成层）
    ctl.mountNewBoxes();
    const cv = composerCard.querySelector('.ag-cs-prism-rim-cv');
    assert.ok(cv);
    assert.equal(cv.width, 0);
    assert.equal(cv.style.display, 'none', 'Initial 0x0 rim canvas must start with display:none');

    // 首次激活绘制恢复 display=''，仅读取 1 次 rect 与 1 次 borderRadius
    ctl.onPointerMove({ clientX: 260, clientY: 770, target: composerCard });
    while (rafs.length) rafs.shift()(now += 16);
    assert.equal(cv.style.display, '', 'Active paint must restore display=""');
    assert.ok(cv.width > 0 && cv.height > 0);
    const rectAfterInit = rectCalls;
    const gcsAfterInit = gcsCalls;

    // 2) 有 ResizeObserver 时，盒内连续移动跨过 >64ms 不再触发定时 getBoundingClientRect 或重复 getComputedStyle
    for (let i = 1; i <= 5; i++) {
      now += 80;
      ctl.onPointerMove({ clientX: 260 + i * 8, clientY: 770, target: composerCard });
      while (rafs.length) rafs.shift()(now);
    }
    assert.equal(rectCalls, rectAfterInit, 'Timed 64ms getBoundingClientRect must stay disabled when ResizeObserver is active');
    assert.equal(gcsCalls, gcsAfterInit, 'borderRadius must stay cached across frames without redundant getComputedStyle');

    // 3) 显式低帧率限帧（minGap=20）走原生 rAF vsync 对齐，严禁 setTimeout 双跳抖动
    minGap = 20;
    now += 4;
    ctl.onPointerMove({ clientX: 330, clientY: 770, target: composerCard });
    assert.equal(rafs.length, 1);
    rafs.shift()(now); // < minGap - 1.2 -> native schedRaf() alignment, 0 setTimeout
    assert.equal(rafs.length, 1, 'Throttled frame must align cleanly via native rAF without setTimeout double-hop');
    const gapEntry = [...timers.entries()].find(([, t]) => t.ms < 100);
    assert.equal(gapEntry, undefined, 'Throttled wait must NOT arm short setTimeout double-hop timer');
    now += 22;
    rafs.shift()(now);
    assert.equal(rafs.length, 0, 'Painted frame must settle to 0 pending rAF');
    minGap = 0;

    // 4) 移出远区立即设 display:none 卸载空 GPU 合成层，同时保持热纹理 (cv.width>0) 至 15000ms 空闲后收缩为 0x0
    ctl.onPointerMove({ clientX: 10, clientY: 10, target: doc.documentElement });
    while (rafs.length) rafs.shift()(now += 16);
    assert.ok(cv.width > 0 && cv.height > 0, 'Short pause must keep backing texture warm for instant reuse');
    assert.equal(cv.style.display, 'none', 'Short pause must immediately set display:none to drop empty compositor layer');
    const idleEntry = [...timers.entries()].find(([, t]) => t.ms === 15000);
    assert.ok(idleEntry, 'Cleared rim must arm 15000ms VRAM reclamation timer');
    timers.delete(idleEntry[0]);
    idleEntry[1].fn();
    assert.equal(cv.width, 0);
    assert.equal(cv.height, 0);
    assert.equal(cv.style.display, 'none', 'Idle 0x0 shrink after 15s must set display:none to eliminate ghost compositor layer');

    now += 2500;
    for (let i = 0; i < 6; i++) {
      now += 400;
      ctl.onPointerMove({ clientX: 10 + i * 5, clientY: 10, target: doc.documentElement });
    }
    assert.equal(rafs.length, 0, 'farIdle past 1500ms must schedule 0 rAF');
    assert.equal(rectCalls, rectAfterInit, 'farIdle past 1500ms must trigger 0 getBoundingClientRect');

    // 5) ResizeObserver 通知后失效圆角与矩形缓存，再次移入立刻恢复 display=""/visibility=""/opacity="" 并读取新圆角
    curRadius = '12px';
    roCb([]);
    ctl.onPointerMove({ clientX: 280, clientY: 770, target: composerCard });
    while (rafs.length) rafs.shift()(now += 16);
    assert.equal(cv.style.display, '', 'Re-entering box after idle shrink must restore display=""');
    assert.equal(cv.style.visibility, '', 'Re-entering box must restore visibility=""');
    assert.equal(cv.style.opacity, '', 'Re-entering box must restore opacity=""');
    assert.ok(gcsCalls > gcsAfterInit, 'ResizeObserver must refresh cached borderRadius');
    assert.ok(rectCalls > rectAfterInit, 'ResizeObserver must refresh cached rect');
  } finally {
    ctl.teardown();
    globalThis.document = prevDoc;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
    globalThis.getComputedStyle = prevGcs;
    globalThis.devicePixelRatio = prevDpr;
    globalThis.ResizeObserver = prevRo;
    globalThis.setTimeout = prevSetT;
    globalThis.clearTimeout = prevClrT;
  }
});

test('prism-rim-canvas 切页回流剪枝：侧边栏清 ptr、!ptrIn 零 getComputedStyle、mountNewBoxes 零空 rAF 与 markDirty(true) 延帧', () => {
  const { doc, boxes, makeEl } = createMockRimDom();
  const prevDoc = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;
  const prevGcs = globalThis.getComputedStyle;
  const prevDpr = globalThis.devicePixelRatio;

  const rafs = new Map();
  let rafSeq = 1;
  let cancelledIds = [];
  let now = 200;
  let gcsCalls = 0;

  globalThis.document = doc;
  globalThis.requestAnimationFrame = (cb) => { const id = rafSeq++; rafs.set(id, cb); return id; };
  globalThis.cancelAnimationFrame = (id) => { cancelledIds.push(id); rafs.delete(id); };
  globalThis.performance = { now: () => now };
  globalThis.devicePixelRatio = 1;
  globalThis.getComputedStyle = () => { gcsCalls++; return { borderTopLeftRadius: '18px' }; };

  const sidebarRow = makeEl('div', { 'data-testid': 'conversation-row-sidebar' }, { left: 0, top: 40, width: 220, height: 34, right: 220, bottom: 74 });
  sidebarRow.closest = (sel) => (String(sel).includes('conversation-row-sidebar') ? sidebarRow : null);
  const boxA = makeEl('div', { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' }, { left: 100, top: 760, width: 420, height: 96, right: 520, bottom: 856 });
  boxes.push(boxA);

  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false,
    isDarkTheme: () => true,
    motionReduced: () => false,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'default',
    canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
  });

  const drainRafs = () => {
    for (const [id, cb] of [...rafs.entries()]) { rafs.delete(id); cb(now += 16); }
  };

  try {
    // 1) 初始指针未进入：mountNewBoxes() 与 rescanNow() 均应触发 0 次 getComputedStyle 且不调度空 rAF
    ctl.mountNewBoxes();
    assert.equal(gcsCalls, 0, '!ptrIn 时 mountNewBoxes() 严禁触发 getComputedStyle');
    assert.equal(rafs.size, 0, '!ptrIn 且无高亮残余时 mountNewBoxes() 严禁调度空 rAF');

    ctl.rescanNow();
    assert.equal(gcsCalls, 0, '!ptrIn 时 rescanNow() 严禁触发 getComputedStyle');

    // 2) 指针移入侧边栏行：无条件将 ptr 重置为 (-9999, -9999)
    ctl.onPointerMove({ clientX: 260, clientY: 770, target: boxA });
    drainRafs();
    assert.equal(gcsCalls, 1, '指针进入后懒读取 1 次 borderTopLeftRadius');
    ctl.onPointerMove({ clientX: 60, clientY: 50, target: sidebarRow });
    assert.deepEqual(ctl.getLastPointerPos(), { x: -9999, y: -9999 }, '进入侧边栏后必须重置 ptr 为 (-9999, -9999)');
    drainRafs(); // 清空最后一帧高亮

    // 3) 切页挂载新输入框：!ptrIn 时 0 getComputedStyle 且 0 空 rAF
    boxes.length = 0;
    const boxB = makeEl('div', { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' }, { left: 100, top: 760, width: 420, height: 96, right: 520, bottom: 856 });
    boxes.push(boxB);
    const gcsBeforeSwap = gcsCalls;
    ctl.mountNewBoxes();
    assert.equal(gcsCalls, gcsBeforeSwap, '切页挂新盒体时 !ptrIn 必须触发 0 次 getComputedStyle');
    assert.equal(rafs.size, 0, '切页且无残余高亮时 mountNewBoxes() 必须调度 0 次 rAF');

    // 4) markDirty(true) 取消已有同帧 prismRaf 并顺延至下一帧
    ctl.onPointerMove({ clientX: 260, clientY: 770, target: boxB });
    assert.equal(rafs.size, 1, '指针移入应排队 1 个 prismRaf');
    const firstId = [...rafs.keys()][0];
    cancelledIds = [];
    ctl.markDirty(true);
    assert.ok(cancelledIds.includes(firstId), 'markDirty(true) 必须取消同帧挂起 prismRaf');
    assert.equal(rafs.size, 1, 'markDirty(true) 必须重排到下一帧 rAF');

    // 执行延后帧：懒补读 1 次 borderTopLeftRadius 并正常绘制
    drainRafs();
    assert.equal(gcsCalls, gcsBeforeSwap + 1, '延后帧绘制时应懒补读一次新盒体圆角并缓存');
  } finally {
    ctl.teardown();
    globalThis.document = prevDoc;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
    globalThis.getComputedStyle = prevGcs;
    globalThis.devicePixelRatio = prevDpr;
  }
});

test('data-ag-cs-prism-reflect="top" 对称顶部同源棱镜反射：物理光学、6套accent/mono降权、动态挂载0ms拾取与移除零泄漏、CSS降级', () => {
  const { doc, html, boxes, makeEl } = createMockRimDom();
  const prevDoc = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;
  const prevDpr = globalThis.devicePixelRatio;
  const prevBus = globalThis.__agDomBus;
  const prevSync = globalThis.__agPrismRimSync;

  const rafs = [];
  let now = 100;
  let dark = true;
  let accent = 'follow';
  const observedSz = new Set();
  const unsubSzCalls = [];

  globalThis.document = doc;
  globalThis.requestAnimationFrame = (cb) => { rafs.push(cb); return rafs.length; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.performance = { now: () => now };
  globalThis.devicePixelRatio = 1;
  globalThis.__agDomBus = {
    getAdaptiveDprCap: () => 1.5,
    observeSize: (el) => {
      observedSz.add(el);
      return () => { observedSz.delete(el); unsubSzCalls.push(el); };
    },
  };

  // 先挂载主输入框（在周期表上方：y=260..356）
  const composerCard = makeEl(
    'div',
    { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' },
    { left: 100, top: 260, width: 640, height: 96, right: 740, bottom: 356 }
  );
  boxes.push(composerCard);

  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false,
    isDarkTheme: () => dark,
    motionReduced: () => false,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getAccentTone: () => accent,
    canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
  });

  const drainRafs = () => { while (rafs.length) rafs.shift()(now += 16); };

  try {
    assert.equal(typeof globalThis.__agPrismRimSync, 'function', '初始化后必须导出轻量只读 hook __agPrismRimSync');

    // 先建立活跃指针（停留在上方输入框中部 y=320）
    ctl.mountNewBoxes();
    ctl.onPointerMove({ clientX: 420, clientY: 320, target: composerCard });
    drainRafs();

    // 1) 动态挂载周期表节点（位于输入框下方 y=366..596），通过 __agPrismRimSync() 0ms 立即拾取并渲染（无需再动鼠标）
    const scaleOps = [];
    const gradStops = [];
    const origCreateEl = doc.createElement;
    doc.createElement = (tag) => {
      const el = origCreateEl(tag);
      if (tag === 'canvas' && el._ctx) {
        const origRadial = el._ctx.createRadialGradient;
        const origLinear = el._ctx.createLinearGradient;
        el._ctx.scale = (...a) => scaleOps.push(a);
        el._ctx.createRadialGradient = (...a) => {
          origRadial(...a);
          const stops = [];
          gradStops.push({ kind: 'radial', args: a, stops });
          return { addColorStop: (o, c) => stops.push([o, c]) };
        };
        el._ctx.createLinearGradient = (...a) => {
          origLinear(...a);
          const stops = [];
          gradStops.push({ kind: 'linear', args: a, stops });
          return { addColorStop: (o, c) => stops.push([o, c]) };
        };
      }
      return el;
    };

    const topCard = makeEl(
      'div',
      { class: 'ag-pp2d-shell', 'data-ag-cs-prism-box': '1', 'data-ag-cs-prism-reflect': 'top' },
      { left: 100, top: 366, width: 640, height: 230, right: 740, bottom: 596 }
    );
    boxes.push(topCard);
    globalThis.__agPrismRimSync();
    drainRafs();

    const topCv = topCard.querySelector('.ag-cs-prism-rim-cv');
    assert.ok(topCv, '动态挂载 reflect="top" 节点后 __agPrismRimSync() 必须 0ms 立即挂载 canvas');
    assert.equal(topCard.getAttribute('data-ag-cs-prism-cv'), '1');
    assert.equal(observedSz.has(topCard), true, '新节点必须立即纳入尺寸监听');

    const strokeInit = topCv._ctx.ops.find((op) => op[0] === 'stroke');
    assert.ok(strokeInit, '无需再次移动鼠标，挂载后首帧即应绘制顶缘棱镜彩线');
    assert.equal(strokeInit[1], 1.15, '顶缘反射线宽应为 1.15*dpr');
    assert.ok(Math.abs(strokeInit[2] - 0.46) < 0.001, `距顶<=150px 时 aR 应为 0.46，实得 ${strokeInit[2]}`);
    const trStroke = topCv._ctx.ops.find((op) => op[0] === 'translate');
    assert.equal(trStroke[2], -16, '顶缘棱镜渐变圆心 y 必须位于顶外 -16*dpr');
    assert.ok(scaleOps.length >= 1 && Math.abs(scaleOps[0][1] - 16 / (240 * 1.15 * 0.72)) < 0.01, '顶部环境光晕必须以 16*dpr 高度椭圆柔和漫射');
    assert.ok(gradStops.some((g) => g.kind === 'radial' && g.stops.some(([, c]) => String(c).includes('255,255,255'))), '暗室顶部环境光晕应为柔白');

    // 确认 destination-in 线性渐变自顶向下 (0, 0) -> (0, h)
    const linOp = topCv._ctx.ops.find((op) => op[0] === 'linear');
    assert.deepEqual(linOp, ['linear', 0, 0, 0, topCv.height], '顶缘反射必须用自顶向下 0->h 线性渐变裁切');

    // 2) 同主题连续水平移动鼠标 3 次 -> 渐变 100% 复用（0 新增渐变分配）
    const gradsAfterInit = gradStops.length;
    for (let i = 1; i <= 3; i++) {
      ctl.onPointerMove({ clientX: 280 + i * 80, clientY: 306, target: composerCard });
      drainRafs();
    }
    assert.equal(gradStops.length, gradsAfterInit, '顶缘反射连续移动鼠标必须 100% 复用缓存渐变');

    // 3) 距顶 150->340px 线性衰减校验（ly = -245 -> ot = 245 -> 衰减 0.5 -> aR = 0.23）
    topCv._ctx.ops.length = 0;
    ctl.onPointerMove({ clientX: 420, clientY: 366 - 245, target: composerCard });
    drainRafs();
    const strokeMid = topCv._ctx.ops.find((op) => op[0] === 'stroke');
    assert.ok(strokeMid && Math.abs(strokeMid[2] - 0.23) < 0.005, `距顶 245px 时 aR 应衰减至 ~0.23，实得 ${strokeMid?.[2]}`);

    // 4) 超出顶外 -340px（y = 366 - 350 = 16）-> 不命中、清空画布
    topCv._ctx.ops.length = 0;
    ctl.onPointerMove({ clientX: 420, clientY: 16, target: doc.documentElement });
    drainRafs();
    assert.equal(topCv._ctx.ops.some((op) => op[0] === 'stroke'), false, '超出顶外 -340px 时不得绘制');

    // 5) 浅色日间光学水晶棱镜 (Daytime Crystal Prism) + mono 石墨银降权 + 恢复宽光锋半径 (>=200px) + 0-35% 严禁白底画纯白 + 清晰反射透明度 (~0.76*0.58)
    accent = 'mono';
    dark = false;
    topCv._ctx.ops.length = 0;
    gradStops.length = 0;
    ctl.onPointerMove({ clientX: 420, clientY: 310, target: composerCard });
    drainRafs();
    const strokeMono = topCv._ctx.ops.find((op) => op[0] === 'stroke');
    assert.ok(strokeMono && Math.abs(strokeMono[2] - 0.76 * 0.58) < 0.005, `浅色 mono 反射 aR 应为 0.76*0.58 (~0.441)，实得 ${strokeMono?.[2]}`);
    assert.ok(Math.abs(strokeMono[1] - 1.4) < 0.005, `浅色反射线宽应为 1.4*dpr，实得 ${strokeMono?.[1]}`);
    const lightRad = gradStops.find((g) => g.kind === 'radial' && g.stops[0]?.[1] === '#334155');
    assert.ok(lightRad, '浅色 mono 反射光锋起点必须为清晰金属石墨色 #334155，严禁白底画纯白');
    assert.ok(lightRad.args[5] >= 200, `浅色反射光锋半径必须恢复至 >=200px，实得 ${lightRad.args[5]}`);
    assert.equal(lightRad.stops.slice(0, 2).some(([, c]) => String(c).includes('255,255,255')), false, '浅色棱镜 0-35% 严禁使用纯白 255,255,255');
    assert.ok(lightRad.stops.some(([, c]) => c === '#475569') && lightRad.stops.some(([, c]) => c === '#64748B'), '浅色 mono 必须包含 #475569/#64748B 石墨银色阶');
    assert.ok(gradStops.some((g) => g.kind === 'radial' && g.stops.some(([, c]) => String(c).includes('59,130,246'))), '昼光顶部环境光晕应使用通透冷晶蓝折射微光 (59,130,246)');
    assert.equal(
      gradStops.some((g) => g.stops.some(([, c]) => String(c).includes('15,23,42') || String(c).includes('rgba(30,64,175,.52)'))),
      false,
      '昼光顶部反射不得残留暗炭色 15,23,42 或 rgba(30,64,175,.52)'
    );

    // 6) rimOff() 门控（motion=off）下 invalidateMetrics 立即回收画布，且后续移动指针 0 rAF 0 绘制
    html.setAttribute('data-ag-cs-motion', 'off');
    ctl.invalidateMetrics();
    assert.equal(topCv.width, 0, 'rimOff() 时 invalidateMetrics 必须将顶部反射画布收缩为 0x0');
    ctl.onPointerMove({ clientX: 430, clientY: 310, target: composerCard });
    assert.equal(rafs.length, 0, 'rimOff() 时指针移动不得调度 rAF');
    drainRafs();
    assert.equal(topCv.width, 0, 'rimOff() 时顶部反射画布必须保持 0x0');
    html.setAttribute('data-ag-cs-motion', 'ultra');

    // 7) 关闭开始移除 data-ag-cs-prism-box（节点仍在做抽屉收拢动画）-> __agPrismRimSync() 0ms 摘除 canvas 并释放尺寸监听，零残影零泄漏
    topCard.removeAttribute('data-ag-cs-prism-box');
    globalThis.__agPrismRimSync();
    assert.equal(topCard.querySelector('.ag-cs-prism-rim-cv'), null, '移除 data-ag-cs-prism-box 后必须 0ms 摘除 canvas 防收拢残影');
    assert.equal(topCard.hasAttribute('data-ag-cs-prism-cv'), false, '移除后必须清理 data-ag-cs-prism-cv');
    assert.equal(observedSz.has(topCard), false, '移除后必须同步解绑 bus.observeSize 零泄漏');
    assert.ok(unsubSzCalls.includes(topCard), '必须实际调用 observeSize 返回的清理函数');

    // 8) 再次动态挂回并通过 markDirty()（模拟 ui-runtime 监听 data-ag-pp-open="1"）也能 0ms 自动拾取
    topCard.setAttribute('data-ag-cs-prism-box', '1');
    ctl.markDirty();
    drainRafs();
    assert.ok(topCard.querySelector('.ag-cs-prism-rim-cv'), 'markDirty() 触发时必须立即拾取新挂入的 reflect="top" 节点');
  } finally {
    ctl.teardown();
    assert.equal(globalThis.__agPrismRimSync, undefined, 'teardown() 必须清除 __agPrismRimSync 零泄漏');
    globalThis.document = prevDoc;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
    globalThis.devicePixelRatio = prevDpr;
    if (prevBus === undefined) delete globalThis.__agDomBus; else globalThis.__agDomBus = prevBus;
    if (prevSync !== undefined) globalThis.__agPrismRimSync = prevSync;
  }

  // style.css 对称降级与样式契约校验（100% ASCII，0 :has(）
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.ok(
    css.includes('& [data-ag-cs-prism-reflect="top"]:not([data-ag-cs-prism-cv="1"])::before{') &&
      css.includes('clip-path:inset(0 0 52% 0);background:radial-gradient(240px circle at var(--ag-px,-9999px) -16px,var(--_ps));mask-image:linear-gradient(180deg,#000,#000000AD 22%,#0000 48%)'),
    'style.css 必须对称补齐 [data-ag-cs-prism-reflect="top"] 无 Canvas CSS 降级'
  );
  assert.ok(
    css.includes('& [data-ag-cs-prism-reflect="top"]>.ag-cs-prism-rim-cv,& .surface-composer-card>.ag-cs-prism-rim-cv,& [data-ag-cs-prism-reflect="bottom"]>.ag-cs-prism-rim-cv{'),
    'style.css 必须为 reflect="top" 挂载共享 .ag-cs-prism-rim-cv 定位样式且不破坏既有 bottom 选择器契约'
  );
  assert.ok(
    css.includes('html[data-ag-cs-style][data-ag-cs-composer="off"] [data-ag-cs-prism-reflect="top"]>.ag-cs-prism-rim-cv'),
    'style.css 必须在 composer="off" 时同步隐藏 top 反射 canvas'
  );
  assert.equal(css.includes(':has('), false, 'style.css 必须 0 :has(');
  assert.equal(/[^\x09\x0a\x0d\x20-\x7e]/.test(css), false, 'style.css 必须 100% ASCII');
});

test('Wave F: prism-rim-canvas 消费 --ag-wp-prism-0..3 壁纸四色光谱（热路径 0 getComputedStyle + 事件刷新 + 孔态/关闭复原）及 side-question 挂载契约', () => {
  const { doc, html, makeEl, boxes } = createMockRimDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;
  const prevDpr = globalThis.devicePixelRatio;
  const prevGcs = globalThis.getComputedStyle;
  const prevSync = globalThis.__agPrismRimSync;

  const rafs = [];
  let now = 2000;
  const drainRafs = () => { while (rafs.length) rafs.shift()(now += 16); };

  const gradStops = [];
  const origCreateEl = doc.createElement;
  doc.createElement = (tag) => {
    const el = origCreateEl(tag);
    if (tag === 'canvas' && el._ctx) {
      const origRad = el._ctx.createRadialGradient;
      el._ctx.createRadialGradient = (...args) => {
        const g = origRad.apply(el._ctx, args);
        const entry = { kind: 'radial', stops: [] };
        gradStops.push(entry);
        const origAdd = g.addColorStop.bind(g);
        g.addColorStop = (o, c) => { entry.stops.push([o, c]); return origAdd(o, c); };
        return g;
      };
      const origLin = el._ctx.createLinearGradient;
      el._ctx.createLinearGradient = (...args) => {
        const g = origLin.apply(el._ctx, args);
        const entry = { kind: 'linear', stops: [] };
        gradStops.push(entry);
        const origAdd = g.addColorStop.bind(g);
        g.addColorStop = (o, c) => { entry.stops.push([o, c]); return origAdd(o, c); };
        return g;
      };
    }
    return el;
  };

  let curVars = {
    '--ag-wp-prism-0': '#11AAFF',
    '--ag-wp-prism-1': '#6633EE',
    '--ag-wp-prism-2': '#FF5588',
    '--ag-wp-prism-3': '#FFCC22',
  };
  let gcsCalls = 0;
  const mockGcs = (el) => {
    gcsCalls += 1;
    if (el === html) return { getPropertyValue: (k) => curVars[k] || '' };
    return { borderTopLeftRadius: '12px', getPropertyValue: () => '' };
  };

  const winListeners = new Map();
  const mockWin = {
    document: doc,
    devicePixelRatio: 1,
    getComputedStyle: mockGcs,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
  };
  doc.defaultView = mockWin;

  const composer = makeEl('div', { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' }, { left: 100, top: 200, right: 500, bottom: 280, width: 400, height: 80 });
  boxes.push(composer);

  const orchTrack = makeEl('div', { class: 'ag-cs-orch-track' }, { left: 120, top: 290, right: 320, bottom: 306, width: 200, height: 16 });

  html.setAttribute('data-ag-cs-motion', 'ultra');
  html.setAttribute('data-ag-cs-perf-mode', 'balanced');
  html.setAttribute('data-ag-prism-wallpaper', 'on');
  html.setAttribute('data-ag-wp-tint', '1');

  globalThis.document = doc;
  globalThis.window = mockWin;
  globalThis.getComputedStyle = mockGcs;
  globalThis.devicePixelRatio = 1;
  globalThis.performance = { now: () => now };
  globalThis.requestAnimationFrame = (cb) => { rafs.push(cb); return rafs.length; };
  globalThis.cancelAnimationFrame = () => {};

  let dark = true;
  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false,
    isDarkTheme: () => dark,
    motionReduced: () => false,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'follow',
    canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
    getActiveCrystalTrack: () => orchTrack,
    setCrystalPointerClient: () => {},
  });

  try {
    assert.ok((winListeners.get('ag-prism-wp-vars-updated')?.size || 0) >= 1, 'prism-rim-canvas 必须监听 ag-prism-wp-vars-updated');

    // 1) 首次绘制命中壁纸四色光谱（包含主框与 Orchestrator 轨道）
    ctl.onPointerMove({ clientX: 220, clientY: 240, target: composer });
    drainRafs();
    assert.ok(gradStops.some((g) => g.stops.some(([, c]) => c === '#11AAFF') && g.stops.some(([, c]) => c === '#FFCC22')), '暗色壁纸态必须消费 --ag-wp-prism-0..3 四色光谱');

    // 2) 热路径 0 getComputedStyle 校验：连续移动鼠标并绘制 5 帧，getComputedStyle 计数必须严格保持不变
    const gcsBeforeHot = gcsCalls;
    for (let i = 1; i <= 5; i++) {
      ctl.onPointerMove({ clientX: 220 + i * 20, clientY: 245, target: composer });
      drainRafs();
    }
    assert.equal(gcsCalls, gcsBeforeHot, 'onPointerMove + rAF paintRim 热路径禁止调用 getComputedStyle');

    // 3) 壁纸切图派发 ag-prism-wp-vars-updated 后自动失效缓存并重绘新四色
    curVars = {
      '--ag-wp-prism-0': '#22DD99',
      '--ag-wp-prism-1': '#0099CC',
      '--ag-wp-prism-2': '#EE7733',
      '--ag-wp-prism-3': '#AA44FF',
    };
    gradStops.length = 0;
    for (const fn of winListeners.get('ag-prism-wp-vars-updated') || []) fn({ type: 'ag-prism-wp-vars-updated' });
    drainRafs();
    assert.ok(gradStops.some((g) => g.stops.some(([, c]) => c === '#22DD99') && g.stops.some(([, c]) => c === '#AA44FF')), 'ag-prism-wp-vars-updated 必须触发新壁纸光谱重绘');

    // 3b) Wave P 统一深色宝石流光 + 非壁纸态浅色主题原生 RIM_PALETTES 珍珠母贝兼容校验
    // 深色壁纸态四色宝石光锋：.98 纯白高光核 + .10/.34/.60/.85 四段宝石光谱
    const wpDarkRad = gradStops.find(
      (g) => g.kind === 'radial' && g.stops[0]?.[1] === 'rgba(255,255,255,.98)' && g.stops.some(([, c]) => c === '#22DD99') && g.stops.some(([, c]) => c === '#AA44FF')
    );
    assert.ok(wpDarkRad, '深色壁纸态必须消费 0% rgba(255,255,255,.98) 高光核与完整 4 色宝石光谱');

    // 关闭壁纸后切浅色主题：原生非壁纸浅色主题采用日间光学水晶宝石棱镜（0-35% 禁纯白 + 钴蓝/鸢尾紫/珊瑚红/琥珀金 + 健康透明度与 220px 宽光锋）
    html.removeAttribute('data-ag-prism-wallpaper');
    dark = false;
    const mirrorBox = makeEl(
      'div',
      { class: 'step-plan-card', 'data-ag-cs-prism-box': '1', 'data-ag-cs-prism-mirror': '1' },
      { left: 100, top: 100, right: 500, bottom: 180, width: 400, height: 80 }
    );
    boxes.push(mirrorBox);
    gradStops.length = 0;
    const compCvLight = composer.querySelector('.ag-cs-prism-rim-cv');
    if (compCvLight?._ctx) compCvLight._ctx.ops.length = 0;
    ctl.markDirty();
    ctl.onPointerMove({ clientX: 260, clientY: 160, target: mirrorBox });
    drainRafs();
    const nativeLightRad = gradStops.find(
      (g) => g.kind === 'radial' && g.stops.some(([, c]) => c === '#2563EB') && g.stops.some(([, c]) => c === '#E11D48')
    );
    assert.ok(nativeLightRad, '非壁纸浅色主题必须使用清晰日间四色宝石棱镜 (#2563EB -> #7C3AED -> #E11D48 -> #D97706)');
    assert.equal(
      nativeLightRad.stops.some(([, c]) => String(c).includes('255,255,255')),
      false,
      '非壁纸浅色主题 0-35% 严禁使用白底隐形纯白 255,255,255'
    );
    assert.equal(
      nativeLightRad.stops.some(([, c]) => c === '#22DD99' || c === '#AA44FF'),
      false,
      '非壁纸浅色主题不得泄漏壁纸四色光谱'
    );
    const compLightStroke = compCvLight?._ctx?.ops.find((op) => op[0] === 'stroke');
    assert.ok(compLightStroke && compLightStroke[2] >= 0.78 && compLightStroke[2] <= 0.92, `非壁纸浅色输入框光锋不透明度必须清晰可见 (0.78..0.92)，实得 ${compLightStroke?.[2]}`);
    const compLightRadial = compCvLight?._ctx?.ops.find((op) => op[0] === 'radial');
    assert.ok(compLightRadial && compLightRadial[6] >= 200 && compLightRadial[6] <= 240, `非壁纸浅色输入框光锋半径必须恢复至 200..240px，实得 ${compLightRadial?.[6]}`);
    const mirrorCv = mirrorBox.querySelector('.ag-cs-prism-rim-cv');
    const mirrorStroke = mirrorCv?._ctx?.ops.find((op) => op[0] === 'stroke');
    assert.ok(mirrorStroke && mirrorStroke[2] >= 0.76 && mirrorStroke[2] <= 0.88, `非壁纸浅色镜面 mirror 有效透明度必须清晰可见 (0.76..0.88)，实得 ${mirrorStroke?.[2]}`);
    assert.ok(Math.abs(mirrorStroke[1] - 1.45) < 0.01, `非壁纸浅色镜面线宽应为 1.45*dpr，实得 ${mirrorStroke?.[1]}`);
    const mirrorRad = gradStops.find((g) => g.kind === 'radial' && g.stops.some(([, c]) => c === '#2563EB') && g.stops.some(([, c]) => c === '#7C3AED') && !g.stops.some(([, c]) => c === '#E11D48'));
    assert.ok(mirrorRad && !mirrorRad.stops.some(([, c]) => String(c).includes('255,255,255')), '非壁纸浅色镜面光锋必须使用冷色散日间棱镜，严禁纯白');
    assert.equal(
      gradStops.some((g) => g.stops.some(([, c]) => String(c).includes('15,23,42') || String(c).includes('rgba(30,64,175,.52)'))),
      false,
      '非壁纸浅色与镜面模式必须彻底消除暗炭色 15,23,42 与 rgba(30,64,175,.52)'
    );
    boxes.pop();
    html.setAttribute('data-ag-prism-wallpaper', 'on');
    dark = true;
    ctl.markDirty();

    // 4) 穿透孔态或关闭壁纸后立即回落原生 RIM_PALETTES (#4285F4)
    html.setAttribute('data-ag-prism-wallpaper-hole', '1');
    gradStops.length = 0;
    for (const fn of winListeners.get('ag-prism-wp-vars-updated') || []) fn({ type: 'ag-prism-wp-vars-updated' });
    drainRafs();
    assert.ok(gradStops.some((g) => g.stops.some(([, c]) => c === '#4285F4')), '穿透孔态必须回落原生 RIM_PALETTES');
    assert.equal(gradStops.some((g) => g.stops.some(([, c]) => c === '#22DD99')), false, '穿透孔态不得残留壁纸光谱');
  } finally {
    ctl.teardown();
    assert.equal(winListeners.get('ag-prism-wp-vars-updated')?.size || 0, 0, 'teardown() 必须解绑 ag-prism-wp-vars-updated 零泄漏');
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
    globalThis.devicePixelRatio = prevDpr;
    globalThis.getComputedStyle = prevGcs;
    if (prevSync !== undefined) globalThis.__agPrismRimSync = prevSync;
  }

  // Wave J 源码级回归：prism-rim-canvas.js 彻底清除旧浅色暗炭色与深蓝
  const rimSrc = fs.readFileSync(path.join(ROOT, 'prism-rim-canvas.js'), 'utf8');
  assert.equal(rimSrc.includes('15,23,42'), false, 'prism-rim-canvas.js 必须彻底消除暗炭色 15,23,42');
  assert.equal(rimSrc.includes('rgba(30,64,175,.52)'), false, 'prism-rim-canvas.js 必须彻底消除 rgba(30,64,175,.52)');

  // ui-runtime.js side-question-panel & side-question-card 棱镜边挂载与清理契约校验
  const uiSrc = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  assert.ok(uiSrc.includes("T_SQ = 'side-question-panel'") && uiSrc.includes("T_SQC = 'side-question-card'"), 'ui-runtime.js 必须声明 side-question-panel 与 side-question-card 常量');
  assert.ok(uiSrc.includes('Q_RIM_SEL') && uiSrc.includes('_ts(T_SQ)},${_ts(T_SQC)}'), 'Q_RIM_SEL 必须纳入 side-question-panel 与 side-question-card');
  assert.ok(uiSrc.includes('ATTR_OBSERVED_TIDS') && uiSrc.includes('T_SQ, T_SQC'), 'ATTR_OBSERVED_TIDS 必须包含 T_SQ 与 T_SQC');
  assert.ok(uiSrc.includes("['ag-prism-wp-vars-updated', onWpVars"), 'WIN_LISTENERS 必须注册 ag-prism-wp-vars-updated 并在 teardownCore 对称解绑');
});

test('Wave Q Track 1: prism-rim-canvas 优先消费 --ag-wp-glow-0..3（缺失时回退 --ag-wp-prism-0..3）且保持零热路径 getComputedStyle', () => {
  const { doc, html, boxes, makeEl } = createMockRimDom();
  const gradStops = [];
  const origCreateEl = doc.createElement;
  doc.createElement = (tag) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      const origGetCtx = el.getContext.bind(el);
      el.getContext = (k) => {
        const ctx = origGetCtx(k);
        if (ctx && !ctx._wqHooked) {
          ctx._wqHooked = true;
          const wrapG = (orig, kind) => (...args) => {
            const g = orig.apply(ctx, args);
            const rec = { kind, stops: [] };
            gradStops.push(rec);
            const origAdd = g.addColorStop.bind(g);
            g.addColorStop = (o, c) => { rec.stops.push([o, c]); return origAdd(o, c); };
            return g;
          };
          ctx.createRadialGradient = wrapG(ctx.createRadialGradient, 'radial');
          ctx.createLinearGradient = wrapG(ctx.createLinearGradient, 'linear');
        }
        return ctx;
      };
    }
    return el;
  };
  const prevDoc = globalThis.document, prevWin = globalThis.window, prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame, prevPerf = globalThis.performance, prevDpr = globalThis.devicePixelRatio, prevGcs = globalThis.getComputedStyle;
  const winListeners = new Map();
  const mockWin = {
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(fn); },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
  };
  let curVars = {
    '--ag-wp-prism-0': '#73A4FF', '--ag-wp-prism-1': '#00BBFF', '--ag-wp-prism-2': '#B38CFF', '--ag-wp-prism-3': '#FF903B',
    '--ag-wp-glow-0': '#FF5820', '--ag-wp-glow-1': '#FE6AA2', '--ag-wp-glow-2': '#CA83FF', '--ag-wp-glow-3': '#23A5FF',
  };
  let gcsCalls = 0, now = 100;
  const rafs = [];
  globalThis.document = doc;
  globalThis.window = mockWin;
  globalThis.requestAnimationFrame = (cb) => { rafs.push(cb); return rafs.length; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.performance = { now: () => now };
  globalThis.devicePixelRatio = 1;
  globalThis.getComputedStyle = mockWin.getComputedStyle = () => {
    gcsCalls++;
    return { borderTopLeftRadius: '16px', getPropertyValue: (k) => curVars[k] || '' };
  };
  html.setAttribute('data-ag-prism-wallpaper', 'on');
  html.setAttribute('data-ag-wp-tint', '1');
  const composer = makeEl('div', { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' }, { left: 100, top: 200, right: 500, bottom: 290, width: 400, height: 90 });
  boxes.push(composer);

  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false, isDarkTheme: () => true, motionReduced: () => false,
    getMinFrameGapMs: () => 0, getAmbientIntensity: () => 1, getAccentTone: () => 'default',
    canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
  });
  const drain = () => { while (rafs.length) rafs.shift()(now += 16); };

  try {
    ctl.mountNewBoxes();
    ctl.onPointerMove({ clientX: 250, clientY: 245, target: composer });
    drain();
    assert.ok(gradStops.some((g) => g.stops.some(([, c]) => c === '#FF5820') && g.stops.some(([, c]) => c === '#23A5FF')), '当 --ag-wp-glow-0..3 存在时必须优先消费破壁发光谱');
    assert.equal(gradStops.some((g) => g.stops.some(([, c]) => c === '#73A4FF')), false, '有 --ag-wp-glow-* 时不得被原 --ag-wp-prism-* 覆盖');

    const gcsBefore = gcsCalls;
    for (let i = 0; i < 4; i++) { ctl.onPointerMove({ clientX: 260 + i * 15, clientY: 245, target: composer }); drain(); }
    assert.equal(gcsCalls, gcsBefore, '热路径必须保持 0 getComputedStyle');

    // 移除 --ag-wp-glow-* 后回退到 --ag-wp-prism-0..3
    curVars = { '--ag-wp-prism-0': '#73A4FF', '--ag-wp-prism-1': '#00BBFF', '--ag-wp-prism-2': '#B38CFF', '--ag-wp-prism-3': '#FF903B' };
    gradStops.length = 0;
    for (const fn of winListeners.get('ag-prism-wp-vars-updated') || []) fn({ type: 'ag-prism-wp-vars-updated' });
    drain();
    assert.ok(gradStops.some((g) => g.stops.some(([, c]) => c === '#73A4FF') && g.stops.some(([, c]) => c === '#FF903B')), '缺失 --ag-wp-glow-* 时必须无缝回退 --ag-wp-prism-0..3');
  } finally {
    ctl.teardown();
    globalThis.document = prevDoc; globalThis.window = prevWin; globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel; globalThis.performance = prevPerf; globalThis.devicePixelRatio = prevDpr; globalThis.getComputedStyle = prevGcs;
  }
});


test('Wave S: 暗色壁纸主输入框 3 层水晶棱镜 (4.2*dpr 色散光晕 + 1.85*dpr 主棱镜 + nmc 1.15*dpr) 与切面微光 / 反射卡克制 0.52 & 1.2*dpr / 非壁纸浅色珍珠母贝零回归', () => {
  const { doc, html, boxes, makeEl } = createMockRimDom();
  const gradLog = [];
  const origCreateEl = doc.createElement;
  doc.createElement = (tag) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      const origGetCtx = el.getContext.bind(el);
      el.getContext = (k) => {
        const ctx = origGetCtx(k);
        if (ctx && !ctx._wsHooked) {
          ctx._wsHooked = true;
          const origRad = ctx.createRadialGradient.bind(ctx);
          ctx.createRadialGradient = (...args) => {
            const g = origRad(...args);
            const rec = { el, args, stops: [] };
            gradLog.push(rec);
            const origAdd = g.addColorStop.bind(g);
            g.addColorStop = (o, c) => { rec.stops.push([o, c]); return origAdd(o, c); };
            return g;
          };
        }
        return ctx;
      };
    }
    return el;
  };

  const prevDoc = globalThis.document, prevWin = globalThis.window, prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame, prevPerf = globalThis.performance, prevDpr = globalThis.devicePixelRatio, prevGcs = globalThis.getComputedStyle;
  const winListeners = new Map();
  const dpr = 1.5;
  const mockWin = {
    devicePixelRatio: dpr,
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(fn); },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
  };
  const wpVars = {
    '--ag-wp-glow-0': '#60A5FA', '--ag-wp-glow-1': '#A78BFA',
    '--ag-wp-glow-2': '#F472B6', '--ag-wp-glow-3': '#FBBF24',
  };
  let gcsCalls = 0, now = 100, dark = true;
  const rafs = [];
  globalThis.document = doc;
  globalThis.window = mockWin;
  globalThis.requestAnimationFrame = (cb) => { rafs.push(cb); return rafs.length; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.performance = { now: () => now };
  globalThis.devicePixelRatio = dpr;
  globalThis.getComputedStyle = mockWin.getComputedStyle = (el) => {
    gcsCalls++;
    return { borderTopLeftRadius: '14px', getPropertyValue: (k) => (el === html ? wpVars[k] || '' : '') };
  };

  html.setAttribute('data-ag-prism-wallpaper', 'on');
  html.setAttribute('data-ag-wp-tint', '1');
  const composer = makeEl('div', { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' }, { left: 100, top: 200, right: 520, bottom: 300, width: 420, height: 100 });
  const reflCard = makeEl('div', { 'data-ag-cs-prism-box': '1', 'data-ag-cs-prism-reflect': 'bottom' }, { left: 100, top: 820, right: 520, bottom: 920, width: 420, height: 100 });
  boxes.push(composer, reflCard);

  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false, isDarkTheme: () => dark, motionReduced: () => false,
    getMinFrameGapMs: () => 0, getAmbientIntensity: () => 1, getAccentTone: () => 'follow',
    canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
  });
  const drain = () => { while (rafs.length) rafs.shift()(now += 20); };

  try {
    ctl.mountNewBoxes();

    // 1) Dark wallpaper: composer hover produces 3 strokes (4.2*dpr aura + 1.85*dpr prism + 1.15*dpr crystal edge) + inner bevel shimmer
    ctl.onPointerMove({ clientX: 280, clientY: 250, target: composer });
    drain();
    const compCv = composer.querySelector('.ag-cs-prism-rim-cv');
    const compStrokes = compCv._ctx.ops.filter((o) => o[0] === 'stroke');
    assert.equal(compStrokes.length, 3, '暗色壁纸主输入框悬停必须绘制 3 层水晶棱镜描边（宽色散光晕 + 主 4 色棱镜 + 晶核高光刃）');
    assert.ok(Math.abs(compStrokes[0][1] - 4.2 * dpr) < 0.002, `水晶色散光晕线宽必须为 4.2*dpr (got ${compStrokes[0][1]})`);
    assert.ok(Math.abs(compStrokes[0][2] - 0.42) < 0.002, `水晶色散光晕不透明度必须为 min(1, nmA*0.42)=0.42 (got ${compStrokes[0][2]})`);
    assert.ok(Math.abs(compStrokes[1][1] - 1.85 * dpr) < 0.002, `主棱镜描边线宽必须为 1.85*dpr (got ${compStrokes[1][1]})`);
    assert.ok(Math.abs(compStrokes[1][2] - 1) < 0.002, `主棱镜不透明度必须为 min(1, nmA*1.05)=1 (got ${compStrokes[1][2]})`);
    assert.ok(Math.abs(compStrokes[2][1] - 1.15 * dpr) < 0.002, `晶核高光刃线宽必须为 1.15*dpr (got ${compStrokes[2][1]})`);
    assert.ok(Math.abs(compStrokes[2][2] - 1) < 0.002, `晶核高光刃不透明度必须为 min(1, nmA)=1 (got ${compStrokes[2][2]})`);

    const compGrads = gradLog.filter((g) => g.el === compCv);
    const expectedGr = 240 * dpr, expectedGrW = expectedGr * 1.16;
    const nmGrad = compGrads.find((g) => Math.abs(g.args[5] - expectedGrW) < 0.5);
    const nmcGrad = compGrads.find((g) => Math.abs(g.args[5] - expectedGr * 0.54) < 0.5);
    const bevelGrad = compGrads.find((g) => Math.abs(g.args[5] - expectedGr * 0.34) < 0.5);
    assert.ok(nmGrad, '必须构建半径为 gr*1.16 的主棱镜 4 色径向渐变');
    assert.deepEqual(
      nmGrad.stops.slice(0, 5),
      [[0, 'rgba(255,255,255,.98)'], [0.1, '#60A5FA'], [0.34, '#A78BFA'], [0.6, '#F472B6'], [0.85, '#FBBF24']],
      '主棱镜 4 色光谱色标顺序不可破坏'
    );
    assert.ok(nmcGrad, '暗色壁纸主输入框必须构建半径为 gr*0.54 的晶核高光刃渐变');
    assert.deepEqual(
      nmcGrad.stops,
      [[0, 'rgba(255,255,255,.98)'], [0.26, 'rgba(250,253,255,.88)'], [0.58, 'rgba(255,255,255,.30)'], [1, 'rgba(255,255,255,0)']],
      '晶核高光刃渐变必须采用铂白晶核色标'
    );
    assert.ok(bevelGrad, '暗色壁纸主输入框必须在剪裁内绘制 gr*0.34 玻璃切面近点折射微光');

    // Hot path: subsequent pointer moves reuse cached nm/nmc gradients with 0 getComputedStyle
    const gcsBefore = gcsCalls, gradsBefore = gradLog.length;
    ctl.onPointerMove({ clientX: 310, clientY: 250, target: composer });
    drain();
    assert.equal(gcsCalls, gcsBefore, '热路径移动不得触发 getComputedStyle');
    assert.equal(gradLog.length, gradsBefore, 'cGrad 必须命中缓存避免重复创建 nm/nmc 渐变');

    // 2) Dark wallpaper: reflect="bottom" card uses restrained 0.52 alpha & 1.2*dpr width
    const reflCv = reflCard.querySelector('.ag-cs-prism-rim-cv');
    reflCv._ctx.ops.length = 0;
    ctl.onPointerMove({ clientX: 280, clientY: 910, target: reflCard });
    drain();
    const reflStrokes = reflCv._ctx.ops.filter((o) => o[0] === 'stroke');
    assert.equal(reflStrokes.length, 1, '底部环境反射卡应绘制单层环境反射描边');
    assert.ok(Math.abs(reflStrokes[0][1] - 1.2 * dpr) < 0.002, `暗色壁纸反射线宽必须为 1.2*dpr (got ${reflStrokes[0][1]})`);
    assert.ok(Math.abs(reflStrokes[0][2] - 0.52) < 0.002, `暗色壁纸反射不透明度必须降为 0.52 (got ${reflStrokes[0][2]})`);

    // 3) Non-wallpaper light mode: crisp Daytime Crystal Prism (no dark nmc layer, 0.86 alpha, 1.55*dpr width, 220px radius, 0 pure white)
    html.removeAttribute('data-ag-prism-wallpaper');
    dark = false;
    compCv._ctx.ops.length = 0;
    gradLog.length = 0;
    ctl.invalidateMetrics();
    ctl.onPointerMove({ clientX: 280, clientY: 250, target: composer });
    drain();
    const lightStrokes = compCv._ctx.ops.filter((o) => o[0] === 'stroke');
    assert.equal(lightStrokes.length, 1, '非壁纸浅色模式不得叠加暗色壁纸晶核高光层');
    assert.ok(Math.abs(lightStrokes[0][1] - 1.55 * dpr) < 0.005, `非壁纸浅色输入框线宽应为 1.55*dpr (got ${lightStrokes[0][1]})`);
    assert.ok(lightStrokes[0][2] >= 0.78 && lightStrokes[0][2] <= 0.92, `非壁纸浅色模式不透明度必须清晰可见 0.78..0.92 (got ${lightStrokes[0][2]})`);
    const lightGrad = gradLog.find((g) => g.el === compCv);
    assert.ok(lightGrad && lightGrad.args[5] / dpr >= 200 && lightGrad.args[5] / dpr <= 240, `非壁纸浅色半径必须恢复至 200..240px (got ${lightGrad?.args?.[5] / dpr})`);
    assert.equal(lightGrad.stops[0][1], '#0EA5E9');
    assert.deepEqual(lightGrad.stops[1], [0.24, '#2563EB']);
    assert.equal(lightGrad.stops.some(([, c]) => String(c).includes('255,255,255')), false, '非壁纸浅色模式严禁在色带中画纯白');
  } finally {
    ctl.teardown();
    globalThis.document = prevDoc; globalThis.window = prevWin; globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel; globalThis.performance = prevPerf; globalThis.devicePixelRatio = prevDpr; globalThis.getComputedStyle = prevGcs;
  }
});

test('onWpVars clears cached canvas when !canDraw() and dark wallpaper without wpSpec uses neutral palette', () => {
  const prevDoc = globalThis.document, prevWin = globalThis.window, prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame, prevPerf = globalThis.performance, prevDpr = globalThis.devicePixelRatio, prevGcs = globalThis.getComputedStyle;
  const { doc, html, boxes, makeEl } = createMockRimDom();
  const gradStops = [];
  const win = { document: doc, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
  const rafQ = [];
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.requestAnimationFrame = (fn) => { rafQ.push(fn); return rafQ.length; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.performance = { now: () => 200 };
  globalThis.devicePixelRatio = 1;
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });

  const composer = makeEl('div', { 'data-ag-cs-prism-box': '1' }, { left: 100, top: 200, width: 400, height: 80, right: 500, bottom: 280 });
  boxes.push(composer);

  const origCe = doc.createElement.bind(doc);
  doc.createElement = (t) => {
    const el = origCe(t);
    if (String(t).toLowerCase() === 'canvas') {
      const ctx = el.getContext('2d');
      ctx.createRadialGradient = (...a) => {
        const stops = [];
        ctx.ops.push(['radial', ...a]);
        gradStops.push({ el, stops });
        return { addColorStop(o, c) { stops.push([o, c]); } };
      };
    }
    return el;
  };

  html.setAttribute('data-ag-prism-wallpaper', 'on');
  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false,
    isDarkTheme: () => true,
    motionReduced: () => false,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'follow',
    canMountRealCanvas: () => true,
    setAttrIfChanged: (e, k, v) => e.setAttribute(k, v),
    runGuardedMut: (fn) => fn(),
  });
  try {
    ctl.mountNewBoxes();
    ctl.onPointerMove({ clientX: 250, clientY: 240, target: composer });
    while (rafQ.length) rafQ.shift()(210);
    const cv = composer.querySelector('.ag-cs-prism-rim-cv');
    assert.ok(cv.width > 0 && cv.height > 0);
    const firstStops = gradStops.at(-1)?.stops || [];
    assert.equal(firstStops.some(([, c]) => c === '#4285F4' || c === '#EA4335'), false, 'Dark wallpaper without wpSpec must use neutral lattice instead of rainbow #4285F4/#EA4335');
    assert.ok(firstStops.some(([, c]) => String(c).includes('218,226,240')), 'Dark wallpaper fallback must use neutral platinum stops');

    // Move cursor to sidebar -> ptr becomes -9999 (!canDraw()), then trigger onWpVars -> must clear & shrink cached canvas immediately
    const sidebarTarget = makeEl('div', {});
    sidebarTarget.closest = (s) => (String(s).includes('aside') ? sidebarTarget : null);
    ctl.onPointerMove({ clientX: 20, clientY: 20, target: sidebarTarget });
    html.setAttribute('data-ag-wp-tint', '1');
    globalThis.getComputedStyle = () => ({
      getPropertyValue: (k) => ({ '--ag-wp-glow-0': '#112233', '--ag-wp-glow-1': '#223344', '--ag-wp-glow-2': '#334455', '--ag-wp-glow-3': '#445566' }[k] || ''),
    });
    ctl.refreshWpSpec();
    assert.equal(cv.width, 0, 'onWpVars while !canDraw() must clear & shrink stale rim canvas immediately');
    assert.equal(cv.height, 0);
  } finally {
    ctl.teardown();
    globalThis.document = prevDoc; globalThis.window = prevWin; globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel; globalThis.performance = prevPerf; globalThis.devicePixelRatio = prevDpr; globalThis.getComputedStyle = prevGcs;
  }
});

test('P0-3 & P1-2: onAnimEnd blocks smooth-caret/editor/crab/spinner/descendant bubbling (0 reflow/getComputedStyle), win-blur reclaims 0x0 immediately', () => {
  const { doc, boxes, makeEl } = createMockRimDom();
  const prevDoc = globalThis.document, prevWin = globalThis.window, prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame, prevPerf = globalThis.performance, prevGcs = globalThis.getComputedStyle, prevDpr = globalThis.devicePixelRatio;
  const docLs = new Map(), winLs = new Map(), rafs = [];
  let now = 200, gcsCalls = 0, rectCalls = 0;
  doc.addEventListener = (t, fn) => { if (!docLs.has(t)) docLs.set(t, new Set()); docLs.get(t).add(fn); };
  doc.removeEventListener = (t, fn) => docLs.get(t)?.delete(fn);
  const win = {
    document: doc, devicePixelRatio: 1,
    addEventListener: (t, fn) => { if (!winLs.has(t)) winLs.set(t, new Set()); winLs.get(t).add(fn); },
    removeEventListener: (t, fn) => winLs.get(t)?.delete(fn),
    getComputedStyle: () => { gcsCalls++; return { borderTopLeftRadius: '14px', getPropertyValue: () => '' }; },
  };
  doc.defaultView = win;
  globalThis.document = doc; globalThis.window = win;
  globalThis.getComputedStyle = win.getComputedStyle;
  globalThis.requestAnimationFrame = (cb) => { rafs.push(cb); return rafs.length; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.performance = { now: () => now };
  globalThis.devicePixelRatio = 1;

  const parentWrap = makeEl('div', { class: 'composer-shell' });
  const card = makeEl('div', { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' }, { left: 100, top: 600, width: 600, height: 100, right: 700, bottom: 700 });
  card.getBoundingClientRect = () => { rectCalls++; return { left: 100, top: 600, width: 600, height: 100, right: 700, bottom: 700 }; };
  const caret = makeEl('div', { class: 'ag-cs-smooth-caret' });
  const editor = makeEl('div', { 'data-lexical-editor': 'true', contenteditable: 'true' });
  const innerBtn = makeEl('button', { class: 'action-btn' });
  const spinner = makeEl('span', { 'data-testid': 'status-loading-spinner' });
  const crab = makeEl('div', { class: 'ag-cs-crab' });
  parentWrap.appendChild(card);
  card.appendChild(caret); card.appendChild(editor); card.appendChild(innerBtn); card.appendChild(spinner); card.appendChild(crab);
  parentWrap.contains = (o) => o === parentWrap || o === card || card.children.includes(o);
  card.contains = (o) => o === card || card.children.includes(o);
  const attachClosest = (el, matchMap) => { el.closest = (sel) => (matchMap.some((tok) => sel.includes(tok)) ? el : null); };
  attachClosest(caret, ['.ag-cs-smooth-caret']);
  attachClosest(editor, ['data-lexical-editor', 'contenteditable']);
  attachClosest(spinner, ['status-loading-spinner']);
  attachClosest(crab, ['.ag-cs-crab']);
  innerBtn.closest = () => null;
  card.closest = () => null;
  parentWrap.closest = () => null;
  boxes.push(card);

  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false, isDarkTheme: () => true, motionReduced: () => false,
    getMinFrameGapMs: () => 0, getAmbientIntensity: () => 1, getAccentTone: () => 'default',
    canMountRealCanvas: () => true, setAttrIfChanged: (e, k, v) => e.setAttribute(k, v), runGuardedMut: (fn) => fn(),
  });
  const emitDoc = (type, ev) => { for (const fn of [...(docLs.get(type) || [])]) fn({ type, ...ev }); };
  const emitWin = (type, ev = {}) => { for (const fn of [...(winLs.get(type) || [])]) fn({ type, ...ev }); };
  try {
    ctl.onPointerMove({ clientX: 250, clientY: 640, target: card });
    while (rafs.length) rafs.shift()(now += 16);
    const cv = card.querySelector('.ag-cs-prism-rim-cv');
    assert.ok(cv && cv.width > 0);
    const baseGcs = gcsCalls, baseRect = rectCalls;
    rafs.length = 0;

    // Descendant transitionend/animationend (smooth-caret 55ms transform, editor, spinner, crab, inner button) -> 0 wake, 0 rect, 0 getComputedStyle
    for (const target of [caret, editor, spinner, crab, innerBtn]) {
      emitDoc('transitionend', { target, propertyName: 'transform' });
      emitDoc('transitionend', { target, propertyName: 'width' });
      emitDoc('animationend', { target });
    }
    // Non-geometric transitionend on card itself -> 0 wake
    for (const prop of ['color', 'opacity', 'box-shadow', 'border-color', 'filter']) {
      emitDoc('transitionend', { target: card, propertyName: prop });
    }
    assert.equal(rafs.length, 0, 'Child/caret/spinner/paint-only transitionend must trigger 0 rim wakeups');
    assert.equal(gcsCalls, baseGcs, 'Child/caret transitionend must trigger 0 getComputedStyle');
    assert.equal(rectCalls, baseRect, 'Child/caret transitionend must trigger 0 getBoundingClientRect');

    // Geometric transitionend on card itself or ancestor DOES wake and preserves cached e.br (0 extra getComputedStyle!)
    emitDoc('transitionend', { target: parentWrap, propertyName: 'width' });
    assert.equal(rafs.length, 1, 'Ancestor geometric transitionend must wake rim canvas');
    while (rafs.length) rafs.shift()(now += 16);
    assert.ok(rectCalls > baseRect, 'Ancestor geometric transitionend must refresh rect');
    assert.equal(gcsCalls, baseGcs, 'Non-border-radius geometric transitionend must reuse cached e.br with 0 getComputedStyle');

    // window blur immediately reclaims VRAM to 0x0 + display:none
    emitWin('blur');
    assert.equal(cv.width, 0, 'window blur must immediately shrink rim canvas to 0x0');
    assert.equal(cv.height, 0);
    assert.equal(cv.style.display, 'none', 'window blur shrink must set display:none');
  } finally {
    ctl.teardown();
    globalThis.document = prevDoc; globalThis.window = prevWin; globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel; globalThis.performance = prevPerf; globalThis.devicePixelRatio = prevDpr; globalThis.getComputedStyle = prevGcs;
  }
});

test('#1753 P0: onWpVars avoids synchronous getComputedStyle reflow (inline/detail/bus.measure + idempotent), 0.5px pointer deadzone & stationary clrRaf at 300Hz', () => {
  const { doc, html, boxes, makeEl } = createMockRimDom();
  const prevDoc = globalThis.document, prevWin = globalThis.window, prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame, prevPerf = globalThis.performance, prevGcs = globalThis.getComputedStyle, prevDpr = globalThis.devicePixelRatio;
  const prevBus = globalThis.__agDomBus;
  const winLs = new Map(), rafs = [], measureQ = [];
  let now = 500, gcsHtmlCalls = 0, cancels = 0;

  const inlineVars = new Map([
    ['--ag-wp-glow-0', '#11AAFF'],
    ['--ag-wp-glow-1', '#6633EE'],
    ['--ag-wp-glow-2', '#FF5588'],
    ['--ag-wp-glow-3', '#FFCC22'],
  ]);
  html.style.getPropertyValue = (k) => inlineVars.get(k) || '';
  html.setAttribute('data-ag-prism-wallpaper', 'on');
  html.setAttribute('data-ag-wp-tint', '1');

  let sheetVars = {};
  const mockGcs = (el) => {
    if (el === html) { gcsHtmlCalls += 1; return { getPropertyValue: (k) => sheetVars[k] || '' }; }
    return { borderTopLeftRadius: '12px', getPropertyValue: () => '' };
  };
  const win = {
    document: doc, devicePixelRatio: 1, getComputedStyle: mockGcs,
    addEventListener(t, fn) { if (!winLs.has(t)) winLs.set(t, new Set()); winLs.get(t).add(fn); },
    removeEventListener(t, fn) { winLs.get(t)?.delete(fn); },
  };
  doc.defaultView = win;
  globalThis.__agDomBus = {
    measure(_k, fn) { measureQ.push(fn); },
    isSkipped: () => false,
  };
  globalThis.document = doc; globalThis.window = win; globalThis.getComputedStyle = mockGcs;
  globalThis.devicePixelRatio = 1; globalThis.performance = { now: () => now };
  globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
  globalThis.cancelAnimationFrame = () => { cancels += 1; };

  const card = makeEl('div', { 'data-ag-cs-prism-box': '1' }, { left: 100, top: 200, right: 500, bottom: 280, width: 400, height: 80 });
  boxes.push(card);
  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false, isDarkTheme: () => true, motionReduced: () => false,
    getMinFrameGapMs: () => 0, getAmbientIntensity: () => 1, getAccentTone: () => 'follow',
    canMountRealCanvas: () => true, setAttrIfChanged: (e, k, v) => e.setAttribute(k, v), runGuardedMut: (fn) => fn(),
  });
  const emitWp = (detail) => { for (const fn of winLs.get('ag-prism-wp-vars-updated') || []) fn({ type: 'ag-prism-wp-vars-updated', detail }); };
  const drain = () => { while (rafs.length) rafs.shift()(now += 3.3); };

  try {
    // 1) Initial inline html.style read incurs 0 getComputedStyle(html)
    assert.equal(gcsHtmlCalls, 0, 'Inline html.style --ag-wp-glow-* must incur 0 getComputedStyle(html) on init');
    ctl.onPointerMove({ clientX: 250, clientY: 240, target: card });
    drain();
    assert.equal(gcsHtmlCalls, 0);

    // 2) Duplicate identical ag-prism-wp-vars-updated event is 100% idempotent (0 getComputedStyle, 0 rAF)
    emitWp({ tint: '1' });
    assert.equal(gcsHtmlCalls, 0, 'Duplicate inline wp event must incur 0 getComputedStyle(html)');
    assert.equal(rafs.length, 0, 'Duplicate wp event with unchanged signature must schedule 0 rAF');

    // 3) Stylesheet-only fallback (inline cleared) defers getComputedStyle(html) into dom-bus.measure (0 sync reflow!)
    inlineVars.clear();
    sheetVars = { '--ag-wp-prism-0': '#22DD99', '--ag-wp-prism-1': '#0099CC', '--ag-wp-prism-2': '#EE7733', '--ag-wp-prism-3': '#AA44FF' };
    emitWp({ tint: '1', l0: true });
    assert.equal(gcsHtmlCalls, 0, 'onWpVars must NEVER call getComputedStyle(html) synchronously when dom-bus.measure is available');
    assert.equal(measureQ.length, 1, 'Fallback stylesheet read must defer into dom-bus.measure');
    measureQ.shift()();
    assert.equal(gcsHtmlCalls, 1, 'Deferred dom-bus.measure performs single clean getComputedStyle(html) read');
    assert.equal(rafs.length, 1, 'Changed stylesheet spectrum schedules redraw after deferred measure');
    drain();

    // 4) 0.5px pointer deadzone skips rAF on sub-0.5px jitter, draws immediately at 300Hz (3.3ms) on >=0.5px move
    ctl.onPointerMove({ clientX: 250.3, clientY: 240.2, target: card });
    assert.equal(rafs.length, 0, 'Sub-0.5px jitter must skip scheduling rAF completely');
    ctl.onPointerMove({ clientX: 250.8, clientY: 240.0, target: card });
    assert.equal(rafs.length, 1, '>=0.5px pointer move must schedule native 300Hz rAF immediately');
    drain();
    assert.equal(rafs.length, 0, 'Stationary pointer after native 300Hz draw must hold 0 pending rAF');

    // 5) Moving into sidebar with no lit rim cancels pending rAF immediately via clrRaf()
    ctl.onPointerMove({ clientX: 260, clientY: 240, target: card });
    assert.equal(rafs.length, 1);
    const sbEl = makeEl('div', {});
    sbEl.closest = (s) => (String(s).includes('aside') ? sbEl : null);
    // Clear existing lit rim first to test !hasLitRim() cancel path
    drain();
    ctl.onPointerMove({ clientX: 20, clientY: 20, target: sbEl });
    drain();
    ctl.onPointerMove({ clientX: 20, clientY: 20, target: sbEl });
    assert.equal(rafs.length, 0, 'Sidebar hover with no lit rim must schedule 0 rAF');
  } finally {
    ctl.teardown();
    globalThis.document = prevDoc; globalThis.window = prevWin; globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel; globalThis.performance = prevPerf; globalThis.devicePixelRatio = prevDpr; globalThis.getComputedStyle = prevGcs;
    if (prevBus === undefined) delete globalThis.__agDomBus; else globalThis.__agDomBus = prevBus;
  }
});

test('subagent full sheet sidebar toggle: container ResizeObserver/observeSize, transitionend & >=500ms fallback keep centered composer lx aligned with 0 leak', () => {
  const { doc, boxes, makeEl } = createMockRimDom();
  const prevDoc = globalThis.document, prevWin = globalThis.window, prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame, prevPerf = globalThis.performance, prevGcs = globalThis.getComputedStyle, prevDpr = globalThis.devicePixelRatio, prevRo = globalThis.ResizeObserver;
  const prevBus = globalThis.__agDomBus;

  const docLs = new Map(), sizeCbs = new Map(), rafs = [];
  let now = 1000, gcsCalls = 0, rectCalls = 0, roDisconnected = 0;
  const roObserved = new Set();

  const cardRect = { left: 260, top: 760, width: 420, height: 96, right: 680, bottom: 856 };
  const sidebarSplit = makeEl('div', { 'data-testid': 'sidebar-split' });
  const sidebarPane = makeEl('div', {});
  sidebarSplit.appendChild(sidebarPane);
  const auxPane = makeEl('div', { 'data-testid': 'aux-pane-split' });
  const sheet = makeEl('div', { class: 'agy-sheet' });
  const tilingPane = makeEl('div', { 'data-tiling-pane': '1' });
  const convView = makeEl('div', { 'data-testid': 'conversation-view' });
  const composerWrap = makeEl('div', { class: 'composer-wrap' });
  const card = makeEl('div', { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' }, cardRect);
  card.getBoundingClientRect = () => { rectCalls++; return { ...cardRect }; };
  composerWrap.appendChild(card);
  convView.appendChild(composerWrap);
  tilingPane.appendChild(convView);
  sheet.appendChild(tilingPane);
  boxes.push(card);

  const wireContains = (parent) => {
    parent.contains = (t) => {
      for (let c = t; c; c = c.parentElement) if (c === parent) return true;
      return false;
    };
  };
  for (const n of [sidebarSplit, sidebarPane, auxPane, sheet, tilingPane, convView, composerWrap, card]) wireContains(n);
  card.closest = (sel) => {
    if (sel.includes('data-tiling-pane')) return tilingPane;
    if (sel.includes('conversation-view')) return convView;
    return null;
  };
  sidebarPane.closest = () => null;
  auxPane.closest = () => null;
  sheet.closest = () => null;

  const origQsa = doc.querySelectorAll;
  doc.querySelectorAll = (sel) => {
    if (sel.includes('sidebar-split') || sel.includes('aux-pane-split') || sel.includes('.agy-sheet')) {
      return [sidebarPane, auxPane, sheet];
    }
    return origQsa(sel);
  };
  doc.addEventListener = (t, fn) => { if (!docLs.has(t)) docLs.set(t, new Set()); docLs.get(t).add(fn); };
  doc.removeEventListener = (t, fn) => docLs.get(t)?.delete(fn);
  const win = { document: doc, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
  doc.defaultView = win;

  globalThis.document = doc;
  globalThis.window = win;
  globalThis.performance = { now: () => now };
  globalThis.devicePixelRatio = 1;
  globalThis.getComputedStyle = () => { gcsCalls++; return { borderTopLeftRadius: '14px', getPropertyValue: () => '' }; };
  globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.__agDomBus = {
    observeSize(el, cb) { sizeCbs.set(el, cb); return () => sizeCbs.delete(el); },
    isSkipped: () => false,
  };

  let rimInfo = null;
  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false, isDarkTheme: () => true, motionReduced: () => false,
    getMinFrameGapMs: () => 0, getAmbientIntensity: () => 1, getAccentTone: () => 'default',
    canMountRealCanvas: () => true, setAttrIfChanged: (e, k, v) => e.setAttribute(k, v), runGuardedMut: (fn) => fn(),
    onComposerRimUpdate: (v) => { rimInfo = v; },
  });
  const drain = () => { while (rafs.length) rafs.shift()(now += 16); };
  const lastTx = () => {
    const cv = card.querySelector('.ag-cs-prism-rim-cv');
    const ops = cv?._ctx?.ops || [];
    for (let i = ops.length - 1; i >= 0; i--) if (ops[i][0] === 'translate') return ops[i][1];
    return NaN;
  };

  try {
    // 1) Initial hover: pointer at x=360, card left=260 (420x96) -> lx=100 (gx = lx + ip*0.5 = 101)
    ctl.onPointerMove({ clientX: 360, clientY: 800, target: card });
    drain();
    assert.equal(lastTx(), 101);
    assert.equal(rimInfo?.localX, 100);
    for (const c of [card, sidebarPane, auxPane, sheet, tilingPane, convView, composerWrap]) {
      assert.equal(sizeCbs.has(c), true, 'dom-bus.observeSize must observe box and all layout containers');
    }
    const gcsAfterInit = gcsCalls;

    // 2) Sidebar closes (-140px: left 260->120, size unchanged 420x96): container observeSize updates lx -> 240 with 0 extra getComputedStyle
    cardRect.left = 120; cardRect.right = 540;
    sizeCbs.get(sidebarPane)({ entry: { target: sidebarPane } });
    drain();
    assert.equal(lastTx(), 241, 'Closing sidebar must shift lx immediately from 100 to 240 (gx=241)');
    assert.equal(rimInfo?.localX, 240);
    assert.equal(gcsCalls, gcsAfterInit, 'Container resize must preserve cached borderRadius without extra getComputedStyle');

    // 3) Sidebar re-opens via CSS transition (+140px: left 120->260): transitionend on sidebarPane refreshes lx -> 100
    cardRect.left = 260; cardRect.right = 680;
    for (const fn of docLs.get('transitionend') || []) fn({ type: 'transitionend', target: sidebarPane, propertyName: 'width' });
    drain();
    assert.equal(lastTx(), 101, 'Re-opening sidebar transitionend must restore lx back to 100 (gx=101)');
    assert.equal(rimInfo?.localX, 100);

    // 4) Unobserved layout shift (left 260->180, size 420x96): 400ms continuous moves keep 0 extra rect reads; >=500ms fallback self-heals lx -> 180
    cardRect.left = 180; cardRect.right = 600;
    const rectBeforeMove = rectCalls;
    for (let i = 1; i <= 5; i++) {
      now += 75;
      ctl.onPointerMove({ clientX: 360 + i * 0.6, clientY: 800, target: card });
      while (rafs.length) rafs.shift()(now);
    }
    assert.equal(rectCalls, rectBeforeMove, 'Active moves within <500ms must trigger 0 extra getBoundingClientRect calls');
    now += 140; // > 500ms since last rect read
    ctl.onPointerMove({ clientX: 360, clientY: 800, target: card });
    while (rafs.length) rafs.shift()(now);
    assert.ok(rectCalls > rectBeforeMove, '>=500ms active fallback must recalibrate rect');
    assert.equal(lastTx(), 181, '>=500ms fallback must align lx to shifted left=180 (gx=181)');
  } finally {
    ctl.teardown();
    assert.equal(sizeCbs.size, 0, 'teardown() must unsubscribe all box and layout container observeSize handles');
    delete globalThis.__agDomBus;
  }

  // 5) Fallback native ResizeObserver path (without dom-bus.observeSize) also observes layout containers & disconnects cleanly
  let roCb = null;
  globalThis.ResizeObserver = class {
    constructor(cb) { roCb = cb; }
    observe(el) { roObserved.add(el); }
    unobserve(el) { roObserved.delete(el); }
    disconnect() { roDisconnected++; roObserved.clear(); }
  };
  const ctlRo = createPrismRimCanvasController({
    isDestroyed: () => false, isDarkTheme: () => true, motionReduced: () => false,
    getMinFrameGapMs: () => 0, getAmbientIntensity: () => 1, getAccentTone: () => 'default',
    canMountRealCanvas: () => true, setAttrIfChanged: (e, k, v) => e.setAttribute(k, v), runGuardedMut: (fn) => fn(),
  });
  try {
    cardRect.left = 260; cardRect.right = 680;
    ctlRo.onPointerMove({ clientX: 360, clientY: 800, target: card });
    drain();
    assert.equal(lastTx(), 101);
    assert.equal(roObserved.has(sidebarPane) && roObserved.has(sheet) && roObserved.has(tilingPane), true, 'Native ResizeObserver must observe layout containers');
    cardRect.left = 120; cardRect.right = 540;
    roCb([{ target: sidebarPane }]);
    drain();
    assert.equal(lastTx(), 241, 'Native ResizeObserver container notification must update lx to 240 (gx=241)');
  } finally {
    ctlRo.teardown();
    assert.equal(roDisconnected, 1, 'teardown() must disconnect native ResizeObserver');
    assert.equal(roObserved.size, 0, 'teardown() must clear all observed elements');
    globalThis.document = prevDoc; globalThis.window = prevWin; globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel; globalThis.performance = prevPerf; globalThis.devicePixelRatio = prevDpr; globalThis.getComputedStyle = prevGcs; globalThis.ResizeObserver = prevRo;
    if (prevBus !== undefined) globalThis.__agDomBus = prevBus;
  }
});
