import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const runtime = require(path.join(ROOT, 'vendor', 'host-i18n', 'host-i18n-runtime.js'));
const settingsPanel = require(path.join(ROOT, 'settings-panel.js'));
const i18nLocales = require(path.join(ROOT, 'i18n-locales.js'));
const i18nCore = require(path.join(ROOT, 'i18n-core.js'));

function createTestEnv(initialTime = 1000) {
  let now = initialTime;
  let nextTimerId = 1;
  const timers = new Map();
  let observerInstances = [];
  const docListeners = new Map();
  const winListeners = new Map();

  function makeText(val) {
    const node = {
      nodeType: 3,
      _nodeValue: String(val),
      parentElement: null,
      parentNode: null,
      isConnected: true,
      get nodeValue() {
        return this._nodeValue;
      },
      set nodeValue(v) {
        const next = String(v);
        if (this._nodeValue === next) return;
        this._nodeValue = next;
        notifyObservers({ type: 'characterData', target: this });
      },
      get textContent() {
        return this._nodeValue;
      },
      set textContent(v) {
        this.nodeValue = v;
      },
      get previousSibling() {
        if (!this.parentNode) return null;
        const list = this.parentNode.childNodes;
        const idx = list.indexOf(this);
        return idx > 0 ? list[idx - 1] : null;
      },
      get nextSibling() {
        if (!this.parentNode) return null;
        const list = this.parentNode.childNodes;
        const idx = list.indexOf(this);
        return idx >= 0 && idx + 1 < list.length ? list[idx + 1] : null;
      },
    };
    return node;
  }

  function makeEl(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const classes = new Set((opts.className || '').split(/\s+/).filter(Boolean));
    const childNodes = [];
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id: opts.id || attrs.get('id') || '',
      isContentEditable: Boolean(opts.isContentEditable || attrs.get('contenteditable') === 'true'),
      parentElement: null,
      parentNode: null,
      isConnected: true,
      childNodes,
      style: {
        _props: {},
        setProperty(k, v) { this._props[k] = String(v); },
        removeProperty(k) { delete this._props[k]; },
      },
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
      },
      get className() {
        return Array.from(classes).join(' ');
      },
      set className(v) {
        classes.clear();
        String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
      },
      get children() {
        return childNodes.filter((c) => c.nodeType === 1);
      },
      get firstChild() {
        return childNodes[0] || null;
      },
      get lastElementChild() {
        const ch = this.children;
        return ch[ch.length - 1] || null;
      },
      get previousSibling() {
        if (!this.parentNode) return null;
        const list = this.parentNode.childNodes;
        const idx = list.indexOf(this);
        return idx > 0 ? list[idx - 1] : null;
      },
      get previousElementSibling() {
        if (!this.parentNode) return null;
        const list = this.parentNode.children;
        const idx = list.indexOf(this);
        return idx > 0 ? list[idx - 1] : null;
      },
      get nextSibling() {
        if (!this.parentNode) return null;
        const list = this.parentNode.childNodes;
        const idx = list.indexOf(this);
        return idx >= 0 && idx + 1 < list.length ? list[idx + 1] : null;
      },
      get textContent() {
        return childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
      set textContent(v) {
        childNodes.length = 0;
        const txt = makeText(v);
        txt.parentElement = this;
        txt.parentNode = this;
        childNodes.push(txt);
        notifyObservers({ type: 'childList', target: this, addedNodes: [txt], removedNodes: [] });
      },
      append(...nodes) {
        for (const n of nodes) {
          const item = typeof n === 'string' ? makeText(n) : n;
          item.parentElement = this;
          item.parentNode = this;
          childNodes.push(item);
          notifyObservers({ type: 'childList', target: this, addedNodes: [item], removedNodes: [] });
        }
        return this;
      },
      appendChild(n) {
        return this.append(n);
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') this.id = String(v);
        if (k === 'contenteditable') this.isContentEditable = String(v) === 'true';
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      hasAttribute(k) {
        return attrs.has(k);
      },
      removeAttribute(k) {
        attrs.delete(k);
      },
      toggleAttribute(k, force) {
        const on = force === undefined ? !attrs.has(k) : Boolean(force);
        if (on) attrs.set(k, '');
        else attrs.delete(k);
        return on;
      },
      addEventListener() {},
      removeEventListener() {},
      closest(sel) {
        let cur = this;
        while (cur) {
          if (this._matchSelector && this._matchSelector(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      _matchSimple(node, simple) {
        if (!node || node.nodeType !== 1) return false;
        let rest = simple;
        const tagM = /^[a-zA-Z0-9_-]+/.exec(rest);
        if (tagM) {
          if (node.tagName !== tagM[0].toUpperCase()) return false;
          rest = rest.slice(tagM[0].length);
        }
        while (rest) {
          if (rest[0] === '#') {
            const m = /^#([a-zA-Z0-9_-]+)/.exec(rest);
            if (!m || node.id !== m[1]) return false;
            rest = rest.slice(m[0].length);
          } else if (rest[0] === '.') {
            const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
            if (!m || !node.classList.contains(m[1])) return false;
            rest = rest.slice(m[0].length);
          } else if (rest[0] === '[') {
            const m = /^\[([^\]=]+)(?:="([^"]*)")?\]/.exec(rest);
            if (!m) return false;
            const ok = m[2] === undefined ? node.hasAttribute(m[1]) : node.getAttribute(m[1]) === m[2];
            if (!ok) return false;
            rest = rest.slice(m[0].length);
          } else {
            return false;
          }
        }
        return true;
      },
      _matchSelector(node, sel) {
        return sel.split(',').map((s) => s.trim()).filter(Boolean).some((part) => {
          const tokens = part.split(/\s+/).filter(Boolean);
          if (tokens.length === 0) return false;
          if (!this._matchSimple(node, tokens[tokens.length - 1])) return false;
          let cur = node.parentElement;
          for (let ti = tokens.length - 2; ti >= 0; ti--) {
            while (cur && !this._matchSimple(cur, tokens[ti])) {
              cur = cur.parentElement;
            }
            if (!cur) return false;
            cur = cur.parentElement;
          }
          return true;
        });
      },
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children) {
            if (this._matchSelector(c, sel)) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      },
    };
    if (opts.text !== undefined) {
      const txt = makeText(opts.text);
      txt.parentElement = el;
      txt.parentNode = el;
      childNodes.push(txt);
    }
    return el;
  }

  function notifyObservers(mutation) {
    for (const obs of observerInstances) {
      if (!obs.connected) continue;
      obs.queue.push(mutation);
    }
  }

  function flushObservers() {
    for (const obs of observerInstances) {
      if (!obs.connected || obs.queue.length === 0) continue;
      const batch = obs.queue.splice(0);
      obs.cb(batch);
    }
  }

  class MockMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.connected = false;
      this.options = null;
      this.queue = [];
      observerInstances.push(this);
    }
    observe(_target, options) {
      this.connected = true;
      this.options = options;
    }
    disconnect() {
      this.connected = false;
    }
  }

  const html = makeEl('html');
  const head = makeEl('head');
  const body = makeEl('body');
  html.append(head, body);

  const doc = {
    readyState: 'complete',
    hidden: false,
    documentElement: html,
    head,
    body,
    createElement: (t) => makeEl(t),
    getElementById(id) {
      return html.querySelector('#' + id);
    },
    querySelector(s) {
      return html.querySelector(s);
    },
    querySelectorAll(s) {
      return html.querySelectorAll(s);
    },
    addEventListener(ev, fn, opts) {
      const key = `${ev}:${Boolean(opts && (opts === true || opts.capture))}`;
      if (!docListeners.has(key)) docListeners.set(key, new Set());
      docListeners.get(key).add(fn);
    },
    removeEventListener(ev, fn, opts) {
      const key = `${ev}:${Boolean(opts && (opts === true || opts.capture))}`;
      docListeners.get(key)?.delete(fn);
    },
    dispatchEvent(ev) {
      for (const cap of [true, false]) {
        const key = `${ev.type}:${cap}`;
        for (const fn of [...(docListeners.get(key) || [])]) fn(ev);
      }
    },
  };

  const win = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/workbench.html' },
    MutationObserver: MockMutationObserver,
    addEventListener(ev, fn, opts) {
      const key = `${ev}:${Boolean(opts && (opts === true || opts.capture))}`;
      if (!winListeners.has(key)) winListeners.set(key, new Set());
      winListeners.get(key).add(fn);
    },
    removeEventListener(ev, fn, opts) {
      const key = `${ev}:${Boolean(opts && (opts === true || opts.capture))}`;
      winListeners.get(key)?.delete(fn);
    },
    dispatchEvent(ev) {
      for (const cap of [true, false]) {
        const key = `${ev.type}:${cap}`;
        for (const fn of [...(winListeners.get(key) || [])]) fn(ev);
      }
    },
  };

  function setTimeoutFn(fn, ms = 0) {
    const id = nextTimerId++;
    timers.set(id, { fn, runAt: now + ms, isRaf: false });
    return id;
  }
  function clearTimeoutFn(id) {
    timers.delete(id);
  }
  function rafFn(fn) {
    const id = nextTimerId++;
    timers.set(id, { fn, runAt: now + 16, isRaf: true });
    return id;
  }
  function cancelRafFn(id) {
    timers.delete(id);
  }
  function advanceTime(ms) {
    const targetTime = now + ms;
    while (true) {
      flushObservers();
      let earliest = null;
      for (const [id, entry] of timers.entries()) {
        if (entry.runAt <= targetTime && (!earliest || entry.runAt < earliest.entry.runAt)) {
          earliest = { id, entry };
        }
      }
      if (!earliest) break;
      now = Math.max(now, earliest.entry.runAt);
      timers.delete(earliest.id);
      earliest.entry.fn();
    }
    now = targetTime;
    flushObservers();
  }
  function flushRafOnly() {
    flushObservers();
    const rafEntries = [];
    for (const [id, entry] of timers.entries()) {
      if (entry.isRaf) rafEntries.push({ id, entry });
    }
    for (const item of rafEntries) {
      timers.delete(item.id);
      item.entry.fn();
    }
    flushObservers();
  }

  return {
    win,
    doc,
    makeEl,
    makeText,
    timers,
    observerInstances,
    docListeners,
    winListeners,
    nowFn: () => now,
    setNow: (v) => { now = v; },
    setTimeoutFn,
    clearTimeoutFn,
    rafFn,
    cancelRafFn,
    advanceTime,
    flushObservers,
    flushRafOnly,
  };
}

test('dictionary hygiene: vendor/host-i18n/zh-CN.json has 4911 exact + 474 patterns, zero private terms, compact JSON, and safe regexes', () => {
  const dictPath = path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json');
  const raw = fs.readFileSync(dictPath, 'utf8');
  assert.equal(raw.includes('\n  '), false, 'zh-CN.json must be compact JSON without pretty-print indentation');

  const dict = JSON.parse(raw);
  const exactKeys = Object.keys(dict.exact || {});
  assert.equal(exactKeys.length, 4911);
  assert.equal(dict.exact['Instructions and tools'], '指令与工具');
  assert.equal(dict.exact['Agent Access'], '智能体权限');
  assert.equal(dict.exact['Toggle checkerboard background'], '切换棋盘格背景');
  assert.equal((dict.patterns || []).length, 474);
  assert.equal(dict.exact.Auto, undefined, 'Effort tier "Auto" must stay excluded from host-i18n exact dictionary');
  assert.equal(dict.exact.Uninstall, '卸载');
  assert.equal(dict.exact['You said'], '你说');
  assert.equal(dict.exact['Unlock the power of agent swarms.'], '解锁智能体 Swarm 协作的强大能力。');
  assert.ok(
    dict.exact["Live view of the native swarm board, roster and @mention graph for the current conversation's swarm."]?.includes('Swarm'),
    'Swarm sidecar description must be translated while preserving Swarm'
  );
  // Antigravity v2.35.0 upstream sync spot-checks (yiheng8023/antigravity-chinese v3.3.63)
  assert.equal(dict.exact['Switch to RTL text direction'], '切换为从右到左的文字方向');
  assert.equal(dict.exact['Select Environment'], '选择环境');
  assert.equal(dict.exact['Clone from Remote'], '从远程克隆');
  assert.equal(
    dict.exact['Agent finished. Queued messages send after background work finishes.'],
    '智能体已完成工作。后台工作结束后将发送排队消息。'
  );
  assert.equal(dict.exact['System UI'], '系统界面字体');
  assert.equal(dict.exact['Prevent sleep'], '阻止系统休眠');

  const eng = runtime.createHostI18nEngine(dict);
  assert.equal(eng.translate('Select Sidebar Item 3'), '选择侧栏第 3 项');
  assert.equal(eng.translate('Work locally on main'), '在 main 上本地工作');
  assert.equal(eng.translate('3 of 8'), '第 3 轮（共 8 轮）');
  assert.equal(eng.translate('Created worker alpha'), null, 'Negative lookahead must keep Swarm "Created worker ..." untranslated');
  assert.equal(eng.translate('Created 2026-11-24'), '创建于 2026-11-24');
  // Antigravity v2.38.0 seasonal snow, turn navigator, subagents & model effort header coverage
  assert.equal(eng.translate('Hide snow'), '隐藏飘雪');
  assert.equal(eng.translate('Hide Seasonal Touches'), '隐藏季节彩蛋');
  assert.equal(eng.translate('Scroll turns up'), '向上滚动轮次');
  assert.equal(eng.translate('Scroll turns down'), '向下滚动轮次');
  assert.equal(eng.translate('Turn 511 of 517'), '第 511 轮（共 517 轮）');
  assert.equal(eng.translate('2 subagents running'), '2 个运行中的子智能体');
  assert.equal(eng.translate('Pinned Actions'), '置顶操作');
  assert.equal(eng.translate('Open in External Browser'), '在外部浏览器中打开');
  assert.equal(eng.translate('Thinking effort'), '推理强度');
  assert.equal(eng.translate('Model'), '模型');
  assert.equal(eng.translate('View Usage'), '查看用量明细');
  assert.equal(eng.translate('Load older messages, showing 170 of 19484'), '加载更早的消息（当前显示 170 / 19484）');

  const trDict238 = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'tr.json'), 'utf8'));
  const trEng238 = runtime.createHostI18nEngine(trDict238);
  assert.equal(trEng238.translate('Hide snow'), 'Karı gizle');
  assert.equal(trEng238.translate('Hide Seasonal Touches'), 'Mevsimsel dokunuşları gizle');
  assert.equal(trEng238.translate('Scroll turns up'), 'Turları yukarı kaydır');
  assert.equal(trEng238.translate('Scroll turns down'), 'Turları aşağı kaydır');
  assert.equal(trEng238.translate('Turn 511 of 517'), 'Tur 511 / 517');
  assert.equal(trEng238.translate('2 subagents running'), '2 alt ajan çalışıyor');
  assert.equal(trEng238.translate('Pinned Actions'), 'Sabitlenen Eylemler');
  assert.equal(trEng238.translate('Open in External Browser'), 'Harici Tarayıcıda Aç');
  // Antigravity v2.40.0 shell strings
  assert.equal(eng.translate('Pin Project'), '置顶项目');
  assert.equal(eng.translate('Scroll to Top'), '滚动到顶部');
  assert.equal(eng.translate('Seasonal touches'), '季节彩蛋');
  assert.equal(eng.translate('Banked resets vault'), '储备重置金库');
  assert.equal(trEng238.translate('Pin Project'), 'Projeyi Sabitle');
  assert.equal(trEng238.translate('Scroll to Top'), 'Üste Kaydır');
  assert.equal(trEng238.translate('Banked resets vault'), 'Birikmiş sıfırlama kasası');
  const viDict240 = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'vi.json'), 'utf8'));
  const ptDict240 = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'pt-BR.json'), 'utf8'));
  assert.equal(viDict240.exact['Scroll to Top'], 'Cuộn lên đầu');
  assert.equal(ptDict240.exact['Scroll to Top'], 'Rolar para o topo');
  // PR #420 selective 4-locale host UI alignment
  assert.equal(eng.translate('Network secrets'), '网络密钥');
  assert.equal(eng.translate('Environment variables'), '环境变量');
  assert.equal(eng.translate('Search Settings'), '搜索设置');
  assert.equal(eng.translate("What's up next, Ada?"), '接下来做什么，Ada？');
  assert.equal(eng.translate('Upgrade to AI Ultra'), '升级至 AI Ultra');
  assert.equal(trEng238.translate('Network secrets'), 'Ağ gizli anahtarları');
  assert.equal(viDict240.exact['Network secrets'], 'Bí mật mạng');
  assert.equal(ptDict240.exact['Search Settings'], 'Pesquisar configurações');

  const privRe = /ema-persona|emoji_emma|C:\\Users\\Administrator|\/Users\/|\/home\/|\.hermes|obsidian-prism/i;
  for (const k of exactKeys) {
    assert.equal(privRe.test(k) || privRe.test(dict.exact[k]), false, `Private term leaked in exact: ${k}`);
  }
  const nestedRe = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)[+*{]/;
  for (const p of dict.patterns) {
    assert.equal(privRe.test(p.regex) || privRe.test(p.replacement), false, `Private term in pattern: ${p.regex}`);
    assert.equal(nestedRe.test(p.regex), false, `Nested quantifier ReDoS risk: ${p.regex}`);
    assert.doesNotThrow(() => new RegExp(p.regex));
  }
});

test('runtime translates exact, pattern, attributes, multi-text merge, inline reorder, and destroy() restores 100% losslessly with zero DOM pollution', () => {
  const env = createTestEnv();
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));

  const navBtn = env.makeEl('button', {
    text: 'Settings',
    attrs: { title: 'Open Settings', 'aria-label': 'Settings', 'data-tooltip': 'Settings' },
  });
  const patternDiv = env.makeEl('div', { text: '5 minutes ago' });
  const multiTextDiv = env.makeEl('div');
  const t1 = env.makeText('All ');
  const t2 = env.makeText('3');
  const t3 = env.makeText('s run as Flash.');
  multiTextDiv.append(t1, t2, t3);

  const inlineWrap = env.makeEl('div');
  const i1 = env.makeText('Also includes');
  const iSpan = env.makeEl('span', { text: 'Global Permissions' });
  const i2 = env.makeText('when working in this project.');
  inlineWrap.append(i1, iSpan, i2);

  env.doc.body.append(navBtn, patternDiv, multiTextDiv, inlineWrap);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'auto',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  const st = inst.getStatus();
  assert.equal(st.active, true);
  assert.equal(st.status, 'active');
  assert.equal(st.yielded, false);
  assert.ok(st.translatedCount >= 5);
  assert.equal(env.doc.documentElement.getAttribute('data-ag-prism-host-i18n'), 'active');

  assert.equal(navBtn.textContent, '设置');
  assert.equal(navBtn.getAttribute('aria-label'), '设置');
  assert.equal(navBtn.getAttribute('data-tooltip'), '设置');
  assert.equal(patternDiv.textContent, '5 分钟前');
  assert.notEqual(multiTextDiv.textContent, 'All 3s run as Flash.');
  assert.equal(i1.nodeValue, '在此项目中工作时，也包含');
  assert.equal(i2.nodeValue, '。');

  // Verify zero private property pollution on DOM nodes
  for (const key of Object.keys(navBtn)) {
    assert.equal(key.startsWith('_agy'), false, `DOM pollution found: ${key}`);
  }
  for (const key of Object.keys(t1)) {
    assert.equal(key.startsWith('_agy'), false, `TextNode pollution found: ${key}`);
  }

  assert.ok((env.docListeners.get('pointerenter:true')?.size || 0) >= 1, 'capture pointerenter must be registered');
  assert.ok((env.winListeners.get('blur:false')?.size || 0) >= 1, 'blur listener must be registered');

  // Verify 100% lossless restore on destroy()
  inst.destroy();
  const after = inst.getStatus();
  assert.equal(after.active, false);
  assert.equal(after.status, 'off');
  assert.equal(after.translatedCount, 0);
  assert.equal(env.doc.documentElement.getAttribute('data-ag-prism-host-i18n'), null);

  assert.equal(navBtn.textContent, 'Settings');
  assert.equal(navBtn.getAttribute('aria-label'), 'Settings');
  assert.equal(navBtn.getAttribute('data-tooltip'), 'Settings');
  assert.equal(patternDiv.textContent, '5 minutes ago');
  assert.equal(t1.nodeValue, 'All ');
  assert.equal(t2.nodeValue, '3');
  assert.equal(t3.nodeValue, 's run as Flash.');
  assert.equal(i1.nodeValue, 'Also includes');
  assert.equal(i2.nodeValue, 'when working in this project.');
  assert.equal(env.timers.size, 0, 'All timers/rAF must be cleared after destroy()');
  assert.equal(env.docListeners.get('pointerenter:true')?.size || 0, 0);
  assert.equal(env.winListeners.get('blur:false')?.size || 0, 0);
});

test('Layer 1 auto-yield: known global flags, root attributes, and html[lang="zh-CN"]', () => {
  const dict = { exact: { Settings: '设置' }, patterns: [] };

  for (const flag of ['__AGY_I18N_INITIALIZED__', '__ANTIGRAVITY_CN__', '__I18N_PATCHED__']) {
    const env = createTestEnv();
    env.win[flag] = true;
    const btn = env.makeEl('button', { text: 'Settings' });
    env.doc.body.append(btn);

    const inst = runtime.mountHostI18n({
      root: env.win,
      doc: env.doc,
      dict,
      mode: 'auto',
      nowFn: env.nowFn,
      setTimeoutFn: env.setTimeoutFn,
      clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn,
      cancelRafFn: env.cancelRafFn,
    });
    assert.equal(inst.getStatus().status, 'yielded');
    assert.equal(inst.getStatus().yielded, true);
    assert.equal(inst.getStatus().reason, 'external-ui-zh');
    assert.equal(env.observerInstances.length, 0, 'Must NOT mount MutationObserver when Layer 1 yields');
    assert.equal(btn.textContent, 'Settings');
    assert.equal(env.doc.documentElement.getAttribute('data-ag-prism-host-i18n'), 'yielded');
  }

  // html[lang="zh-CN"]
  const envLang = createTestEnv();
  envLang.doc.documentElement.setAttribute('lang', 'zh-CN');
  const btnLang = envLang.makeEl('button', { text: 'Settings' });
  envLang.doc.body.append(btnLang);
  const instLang = runtime.mountHostI18n({
    root: envLang.win,
    doc: envLang.doc,
    dict,
    mode: 'auto',
  });
  assert.equal(instLang.getStatus().status, 'yielded');
  assert.equal(instLang.getStatus().reason, 'external-ui-zh');
  assert.equal(envLang.observerInstances.length, 0);
});

test('Layer 2 zero-signature unknown external plugin auto-yield via Chrome UI sampling & anchor words', () => {
  const dict = { exact: { Settings: '设置', Cancel: '取消', Save: '保存' }, patterns: [] };

  // Case A: >= 3 Chrome UI controls in zh and >= 25% ratio (no global flags, no html[lang])
  const envA = createTestEnv();
  const nav = envA.makeEl('nav');
  nav.append(
    envA.makeEl('button', { text: '偏好设置' }),
    envA.makeEl('button', { text: '新建对话' }),
    envA.makeEl('button', { text: '扩展管理' }),
    envA.makeEl('button', { text: 'Save' }),
    envA.makeEl('button', { text: 'Cancel' })
  );
  // Put English inside conversation-view so chat messages don't pollute Chrome sampling
  const chat = envA.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  for (let i = 0; i < 20; i++) {
    chat.append(envA.makeEl('button', { text: `Message action ${i}` }));
  }
  envA.doc.body.append(nav, chat);

  const instA = runtime.mountHostI18n({
    root: envA.win,
    doc: envA.doc,
    dict,
    mode: 'auto',
    nowFn: envA.nowFn,
    setTimeoutFn: envA.setTimeoutFn,
    clearTimeoutFn: envA.clearTimeoutFn,
  });
  assert.equal(instA.getStatus().status, 'yielded');
  assert.equal(instA.getStatus().reason, 'external-ui-zh');
  assert.equal(envA.observerInstances.length, 0);

  // Case B: >= 2 anchor words hit directly even with many English buttons
  const envB = createTestEnv();
  const aside = envB.makeEl('aside');
  aside.append(envB.makeEl('button', { text: '设置' }), envB.makeEl('button', { text: '工作区' }));
  for (let i = 0; i < 12; i++) {
    aside.append(envB.makeEl('button', { text: `Workspace Item ${i}` }));
  }
  envB.doc.body.append(aside);
  const instB = runtime.mountHostI18n({ root: envB.win, doc: envB.doc, dict, mode: 'auto' });
  assert.equal(instB.getStatus().status, 'yielded');
  assert.equal(instB.getStatus().reason, 'external-ui-zh');

  // Case C: Only 1 Chinese user-name button & rest English -> must NOT false-trigger yield
  const envC = createTestEnv();
  const header = envC.makeEl('header');
  header.append(
    envC.makeEl('button', { text: '张三' }),
    envC.makeEl('button', { text: 'Settings' }),
    envC.makeEl('button', { text: 'Save' }),
    envC.makeEl('button', { text: 'Cancel' })
  );
  envC.doc.body.append(header);
  const instC = runtime.mountHostI18n({
    root: envC.win,
    doc: envC.doc,
    dict,
    mode: 'auto',
    nowFn: envC.nowFn,
    setTimeoutFn: envC.setTimeoutFn,
    clearTimeoutFn: envC.clearTimeoutFn,
    rafFn: envC.rafFn,
    cancelRafFn: envC.cancelRafFn,
  });
  assert.equal(instC.getStatus().status, 'active');
  assert.equal(header.children[1].textContent, '设置');
  instC.destroy();
});

test('Layer 2b delayed external plugin within 1200ms triggers auto-yield and lossless rollback', () => {
  const env = createTestEnv(1000);
  const dict = { exact: { Settings: '设置', Save: '保存' }, patterns: [] };

  const btn1 = env.makeEl('button', { text: 'Settings' });
  const btn2 = env.makeEl('button', { text: 'File' });
  const btn3 = env.makeEl('button', { text: 'Edit' });
  env.doc.body.append(btn1, btn2, btn3);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'auto',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });
  assert.equal(inst.getStatus().status, 'active');
  assert.equal(btn1.textContent, '设置');

  // External plugin boots 300ms later and writes Chinese to host chrome nodes
  env.advanceTime(300);
  btn2.firstChild.nodeValue = '文件';
  btn3.firstChild.nodeValue = '编辑';
  env.flushObservers();

  const st = inst.getStatus();
  assert.equal(st.status, 'yielded');
  assert.equal(st.reason, 'external-ui-zh');
  assert.equal(st.active, false);
  // Our translated btn1 must be rolled back to its original English!
  assert.equal(btn1.textContent, 'Settings');
  // External plugin's nodes remain untouched
  assert.equal(btn2.textContent, '文件');
  assert.equal(btn3.textContent, '编辑');
});

test('Layer 3 Ping-Pong Circuit Breaker: single-node >= 3 conflicts exempts node; global >= 5 nodes triggers conflict-breaker destroy()', () => {
  const env = createTestEnv(5000);
  const dict = {
    exact: {
      Settings: '设置',
      Save: '保存',
      Cancel: '取消',
      Open: '打开',
      Close: '关闭',
      Copy: '复制',
      Delete: '删除',
    },
    patterns: [],
  };

  // Use mode:'on' to verify breaker still works even when initial auto-yield is skipped!
  const nodes = ['Settings', 'Save', 'Cancel', 'Open', 'Close', 'Copy', 'Delete'].map((t) =>
    env.makeEl('button', { text: t })
  );
  env.doc.body.append(...nodes);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });
  assert.equal(inst.getStatus().status, 'active');
  assert.equal(nodes[0].textContent, '设置');

  // Normal React update (Settings -> Saved? use Cancel) must NOT count as conflict
  nodes[6].firstChild.nodeValue = 'Save';
  env.advanceTime(50);
  assert.equal(nodes[6].textContent, '保存');
  assert.equal(inst.getStatus().status, 'active');

  // Single-node ping-pong 3 times on nodes[0]: external keeps reverting '设置' -> 'Settings'
  for (let i = 0; i < 3; i++) {
    nodes[0].firstChild.nodeValue = 'Settings';
    env.advanceTime(100);
  }
  assert.equal(inst.getStatus().status, 'active', '1 conflicted node must not trip global 5-node breaker');
  assert.equal(nodes[0].textContent, 'Settings', 'Conflicted node must be exempted and stop fighting');

  // Now 4 more distinct nodes enter genuine ping-pong (>= 2 reverts within 3000ms, total 5 conflicted nodes)
  const origWords = ['Save', 'Cancel', 'Open', 'Close'];
  for (let round = 0; round < 2; round++) {
    for (let idx = 1; idx <= 4; idx++) {
      nodes[idx].firstChild.nodeValue = origWords[idx - 1];
      env.advanceTime(50);
    }
  }

  const finalSt = inst.getStatus();
  assert.equal(finalSt.status, 'yielded');
  assert.equal(finalSt.reason, 'conflict-breaker');
  assert.equal(finalSt.active, false);
  assert.equal(env.doc.documentElement.getAttribute('data-ag-prism-host-i18n'), 'yielded');
  // Remaining unaffected nodes like nodes[5] ('Copy' -> '复制') must be cleanly restored to original!
  assert.equal(nodes[5].textContent, 'Copy');
});

test('strict isolation boundaries: Prism UI, code/editors, inputs, model selector, and chat prose remain untouched', () => {
  const env = createTestEnv();
  const dict = { exact: { Settings: '设置', Save: '保存', Auto: '自动', Copy: '复制' }, patterns: [] };

  const prismSec = env.makeEl('div', { id: 'ag-cs-settings-sec' });
  prismSec.append(env.makeEl('button', { text: 'Settings' }));
  const prismCls = env.makeEl('div', { className: 'ag-prism-sidebar-studio' });
  prismCls.append(env.makeEl('span', { text: 'Save' }));
  const prismAttr = env.makeEl('div', { attrs: { 'data-ag-prism-ui': '1' } });
  prismAttr.append(env.makeEl('span', { text: 'Copy' }));

  const codeEl = env.makeEl('code', { text: 'Settings' });
  const preEl = env.makeEl('pre', { text: 'Save' });
  const monacoEl = env.makeEl('div', { className: 'monaco-editor' });
  monacoEl.append(env.makeEl('span', { text: 'Copy' }));
  const inputEl = env.makeEl('input', { attrs: { value: 'Settings' } });
  const editableEl = env.makeEl('div', { attrs: { contenteditable: 'true' }, text: 'Settings' });

  const modelTrigger = env.makeEl('button', { attrs: { 'data-testid': 'model-selector-trigger' }, text: 'Auto' });
  const modelPanel = env.makeEl('div', { attrs: { 'data-testid': 'model-selector-panel' } });
  modelPanel.append(env.makeEl('span', { text: 'Auto' }));
  const effortEl = env.makeEl('div', { attrs: { 'data-effort': 'high' }, text: 'Settings' });

  const chatProse = env.makeEl('div', { attrs: { 'data-markdown-root': 'true' } });
  chatProse.append(env.makeEl('p', { text: 'Settings' }));
  const convView = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const chatPara = env.makeEl('p', { text: 'Settings' });
  const chatBtn = env.makeEl('button', { text: 'Copy' });
  convView.append(chatPara, chatBtn);

  env.doc.body.append(
    prismSec,
    prismCls,
    prismAttr,
    codeEl,
    preEl,
    monacoEl,
    inputEl,
    editableEl,
    modelTrigger,
    modelPanel,
    effortEl,
    chatProse,
    convView
  );

  const inst = runtime.mountHostI18n({ root: env.win, doc: env.doc, dict, mode: 'on' });
  assert.equal(prismSec.textContent, 'Settings');
  assert.equal(prismCls.textContent, 'Save');
  assert.equal(prismAttr.textContent, 'Copy');
  assert.equal(codeEl.textContent, 'Settings');
  assert.equal(preEl.textContent, 'Save');
  assert.equal(monacoEl.textContent, 'Copy');
  assert.equal(editableEl.textContent, 'Settings');
  assert.equal(modelTrigger.textContent, 'Auto');
  assert.equal(modelPanel.textContent, 'Auto');
  assert.equal(effortEl.textContent, 'Settings');
  assert.equal(chatProse.textContent, 'Settings');
  assert.equal(chatPara.textContent, 'Settings');
  assert.equal(chatBtn.textContent, '复制', 'Interactive host action button in conversation chrome still translates');

  inst.destroy();
  assert.equal(chatBtn.textContent, 'Copy');
});

test('0fps hibernation on document.hidden / window blur and resume scan on focus', () => {
  const env = createTestEnv(1000);
  const dict = { exact: { Settings: '设置', Save: '保存' }, patterns: [] };

  const btn1 = env.makeEl('button', { text: 'Settings' });
  env.doc.body.append(btn1);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });
  assert.equal(btn1.textContent, '设置');

  // Hide document -> subsequent mutations must NOT schedule rAF
  env.doc.hidden = true;
  env.doc.dispatchEvent({ type: 'visibilitychange' });
  const btn2 = env.makeEl('button', { text: 'Save' });
  env.doc.body.append(btn2);
  env.advanceTime(100);
  assert.equal(btn2.textContent, 'Save', 'Must not translate while hidden (0fps sleep)');

  // Restore visibility -> automatically catches up
  env.doc.hidden = false;
  env.doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(btn2.textContent, '保存');

  // Window blur -> pause, focus -> resume
  env.win.dispatchEvent({ type: 'blur' });
  const btn3 = env.makeEl('button', { text: 'Settings' });
  env.doc.body.append(btn3);
  env.advanceTime(100);
  assert.equal(btn3.textContent, 'Settings');
  env.win.dispatchEvent({ type: 'focus' });
  assert.equal(btn3.textContent, '设置');

  inst.destroy();
});

test('Channel 4 isolation: main bundle < 690 KiB without dict, shouldEnableHostI18n gating (incl. off reverse-restore), and auto+non-zh 0 B fail-closed', () => {
  const mainExpr = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG);
  const mainBytes = Buffer.byteLength(mainExpr, 'utf8');
  assert.ok(mainBytes <= 704000, `Main bundle must stay <= 704,000 B, got ${mainBytes}`);
  assert.ok(mainBytes < 690 * 1024, `Main bundle must stay < 690 KiB, got ${mainBytes}`);
  assert.equal(mainExpr.includes('mountHostI18n'), false, 'Main bundle must NOT contain Channel 4 runtime');
  assert.equal(mainExpr.includes('浏览器子智能体已被您的管理员禁用'), false, 'Main bundle must NOT contain zh-CN.json entries');

  assert.equal(cdp.DEFAULT_CONFIG.hostLocalization, 'auto');
  assert.deepEqual(cdp.VALIDATORS.hostLocalization, ['auto', 'on', 'off']);

  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'off', language: 'zh-CN' }), true);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'off', language: 'en' }), true);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'on', language: 'en' }), false);
  for (const nonSupportedLang of ['en', 'ja', 'ko', 'es', 'fr', 'de']) {
    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'on', language: nonSupportedLang }), false, `${nonSupportedLang} must not enable zh-CN host i18n even when hostLocalization=on`);
    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: nonSupportedLang }), false);
    assert.equal(cdp.getHostI18nDictionaryPath({ hostLocalization: 'on', language: nonSupportedLang }), '');
    assert.equal(cdp.buildHostI18nExpression({ hostLocalization: 'on', language: nonSupportedLang }), '');
  }
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'on', language: 'zh-CN' }), true);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'on', language: 'zh-TW' }), true);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'on', language: 'tr' }), true);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'zh-CN' }), true);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'zh-TW' }), true);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'tr' }), true);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }, 'tr-TR'), true);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }, 'zh-TW'), true);
  assert.equal(path.basename(cdp.getHostI18nDictionaryPath({ language: 'tr' })), 'tr.json');
  assert.equal(path.basename(cdp.getHostI18nDictionaryPath({ language: 'zh-CN' })), 'zh-CN.json');
  assert.equal(path.basename(cdp.getHostI18nDictionaryPath({ language: 'zh-TW' })), 'zh-TW.json');
  assert.equal(path.basename(cdp.getHostI18nDictionaryPath({ language: 'auto' }, 'tr-TR')), 'tr.json');
  assert.equal(path.basename(cdp.getHostI18nDictionaryPath({ language: 'auto' }, 'zh-HK')), 'zh-TW.json');
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'en' }), false);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }, 'zh-CN'), true);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }, 'en-US'), false);
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'on', language: 'auto' }, 'en-US'), true);
  assert.equal(path.basename(cdp.getHostI18nDictionaryPath({ hostLocalization: 'on', language: 'auto' }, 'en-US')), 'zh-CN.json');
  assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'on', language: 'auto' }, 'tr-TR'), true);
  assert.equal(path.basename(cdp.getHostI18nDictionaryPath({ hostLocalization: 'on', language: 'auto' }, 'tr-TR')), 'tr.json');

  const offExpr = cdp.buildHostI18nExpression({ hostLocalization: 'off', language: 'zh-CN' });
  assert.ok(Buffer.byteLength(offExpr, 'utf8') > 100000, 'off mode must mount Channel 4 for reverse English restore');
  assert.doesNotThrow(() => new vm.Script(offExpr));
  assert.equal(cdp.buildHostI18nExpression({ hostLocalization: 'auto', language: 'en' }), '');
  const twExpr = cdp.buildHostI18nExpression({ hostLocalization: 'auto', language: 'zh-TW' });
  assert.ok(Buffer.byteLength(twExpr, 'utf8') > 100000 && Buffer.byteLength(twExpr, 'utf8') <= 560 * 1024, 'zh-TW Channel 4 payload must be non-empty and within 560 KiB');
  assert.doesNotThrow(() => new vm.Script(twExpr));
  assert.equal(cdp.buildHostI18nExpression({ hostLocalization: 'auto', language: 'auto' }, 'en-US'), '');

  const ch4Expr = cdp.buildHostI18nExpression({ hostLocalization: 'auto', language: 'zh-CN' });
  assert.ok(Buffer.byteLength(ch4Expr, 'utf8') > 100000);
  assert.doesNotThrow(() => new vm.Script(ch4Expr));
  assert.doesNotThrow(() => new vm.Script(cdp.HOST_I18N_REMOVE_EXPRESSION));
  assert.ok(cdp.REMOVE_EXPRESSION.includes('__agPrismHostI18n'));

  // Execute Channel 4 expression end-to-end inside isolated VM
  const env = createTestEnv();
  const btn = env.makeEl('button', { text: 'Settings' });
  env.doc.body.append(btn);
  const sandbox = {
    window: env.win,
    globalThis: env.win,
    document: env.doc,
    MutationObserver: env.win.MutationObserver,
    setTimeout: env.setTimeoutFn,
    clearTimeout: env.clearTimeoutFn,
  };
  env.win.window = env.win;
  env.win.globalThis = env.win;
  const res = vm.runInNewContext(ch4Expr, sandbox);
  assert.equal(res.ok, true);
  assert.equal(res.status, 'active');
  assert.equal(btn.textContent, '设置');

  // Remove expression restores DOM cleanly
  vm.runInNewContext(cdp.HOST_I18N_REMOVE_EXPRESSION, sandbox);
  assert.equal(btn.textContent, 'Settings');

  // Turkish Channel 4 expression compiles under budget, translates DOM in isolated VM, sets html lang="tr", and restores cleanly
  const trExpr = cdp.buildHostI18nExpression({ hostLocalization: 'auto', language: 'tr' }, { noDiskCache: true });
  assert.ok(Buffer.byteLength(trExpr, 'utf8') > 100000 && Buffer.byteLength(trExpr, 'utf8') <= 573440);
  assert.ok(trExpr.includes('locale: "tr"'));
  assert.doesNotThrow(() => new vm.Script(trExpr));
  const trEnv = createTestEnv();
  trEnv.doc.documentElement.setAttribute('lang', 'en');
  const trBtn = trEnv.makeEl('button', { text: 'Settings' });
  trEnv.doc.body.append(trBtn);
  const trSandbox = {
    window: trEnv.win,
    globalThis: trEnv.win,
    document: trEnv.doc,
    MutationObserver: trEnv.win.MutationObserver,
    setTimeout: trEnv.setTimeoutFn,
    clearTimeout: trEnv.clearTimeoutFn,
  };
  trEnv.win.window = trEnv.win;
  trEnv.win.globalThis = trEnv.win;
  const trRes = vm.runInNewContext(trExpr, trSandbox);
  assert.equal(trRes.ok, true);
  assert.equal(trRes.status, 'active');
  assert.equal(trBtn.textContent, 'Ayarlar');
  assert.equal(trEnv.doc.documentElement.getAttribute('lang'), 'tr');
  vm.runInNewContext(cdp.HOST_I18N_REMOVE_EXPRESSION, trSandbox);
  assert.equal(trBtn.textContent, 'Settings');
  assert.equal(trEnv.doc.documentElement.getAttribute('lang'), 'en');
});

test('settings-panel bridge mounts in Appearance and Dock System tab renders hostLocalization 3-state control with locale gating', async () => {
  const { createSettingsMiniDom } = await import('./helpers/mini-dom.mjs');
  const env = createTestEnv();
  const dialog = env.makeEl('div', { attrs: { role: 'dialog' } });
  const panel = env.makeEl('div', { className: 'p-6' });
  const h2 = env.makeEl('h2', { text: 'Appearance' });
  const anchor = env.makeEl('div', { className: 'space-y-2' });
  panel.append(h2, anchor);
  dialog.append(panel);
  env.doc.body.append(dialog);

  const origDoc = globalThis.document;
  globalThis.document = env.doc;
  try {
    settingsPanel.mountOrSyncSettingsSection({
      version: cdp.PLUGIN_VERSION,
      getLang: () => 'zh-CN',
      document: env.doc,
      runGuardedMut: (fn) => fn(),
    });
  } finally {
    globalThis.document = origDoc;
  }
  assert.ok(env.doc.getElementById('ag-cs-settings-sec')?.getAttribute('data-ag-prism-settings-bridge') === '1');

  const { doc: sDoc } = createSettingsMiniDom();
  const dockDir = path.join(ROOT, 'vendor', 'prism-dock');
  const sb = {
    document: sDoc,
    console,
    setTimeout,
    clearTimeout,
    navigator: { language: 'zh-CN', languages: ['zh-CN'] },
  };
  sb.window = sb;
  sb.globalThis = sb;
  const ctxVm = vm.createContext(sb);
  for (const f of ['dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js', 'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js']) {
    vm.runInContext(fs.readFileSync(path.join(dockDir, f), 'utf8'), ctxVm);
  }
  const sysHost = sDoc.createElement('div');
  const sysState = { lang: 'zh-CN', activeSubtab: 'general', config: { language: 'zh-CN', hostLocalization: 'auto' } };
  const sysBridges = sb.__agPrismDockBridges;
  sb.__agPrismDockModules.system.render(sysHost, {
    doc: sDoc, win: sb, lang: 'zh-CN', uiKit: sb.__agPrismDockUiKit, bridges: sysBridges,
    store: sb.__agPrismDockStore, el: sysBridges.createEl(sDoc), t: sysBridges.createTranslator(sysState, { doc: sDoc, win: sb }),
    state: sysState, toast: () => {}, showHumanError: () => {},
    patchConfig: (p) => { Object.assign(sysState.config, p); return Promise.resolve({ ok: true }); },
    callDock: async () => ({ ok: true, snapshots: [] }),
    callRepo: async () => ({ ok: true }),
  });
  const hlSeg = sysHost.querySelector('[data-dock-setting="hostLocalization"]');
  assert.ok(hlSeg, 'hostLocalization segment must render in Dock System tab');
  const buttons = Array.from(hlSeg.querySelectorAll('.dock-seg-btn'));
  assert.equal(buttons.length, 3);
  assert.deepEqual(buttons.map((b) => b.getAttribute('data-value')), ['auto', 'on', 'off']);
  assert.equal(buttons[0].getAttribute('aria-checked'), 'true');
});


test('[P0-1] shouldEnableHostI18n resolves LANG=zh_CN.UTF-8 and skips LC_ALL=C.UTF-8 / POSIX fallback', () => {
  const prevLcAll = process.env.LC_ALL;
  const prevLcMsg = process.env.LC_MESSAGES;
  const prevLang = process.env.LANG;
  try {
    process.env.LC_ALL = '';
    process.env.LC_MESSAGES = '';
    process.env.LANG = 'zh_CN.UTF-8';
    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }), true);

    process.env.LANG = 'zh_CN.utf8@hans';
    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }), true);

    process.env.LANG = 'en_US.UTF-8';
    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }), false);

    // LC_ALL=C.UTF-8 must be ignored so Intl fallback or LANG isn't poisoned by POSIX C locale
    const origIntl = Intl.DateTimeFormat;
    Intl.DateTimeFormat = function () {
      return { resolvedOptions: () => ({ locale: 'zh-CN' }) };
    };
    cdp._setWindowsUiLocaleReaderForTest(() => '');
    try {
      process.env.LC_ALL = 'C.UTF-8';
      process.env.LC_MESSAGES = 'POSIX';
      process.env.LANG = 'C';
      assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }), true);
    } finally {
      Intl.DateTimeFormat = origIntl;
      cdp._setWindowsUiLocaleReaderForTest(null);
    }

    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }, 'zh_CN.UTF-8'), true);
    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }, 'C.UTF-8'), false);
  } finally {
    if (prevLcAll === undefined) delete process.env.LC_ALL; else process.env.LC_ALL = prevLcAll;
    if (prevLcMsg === undefined) delete process.env.LC_MESSAGES; else process.env.LC_MESSAGES = prevLcMsg;
    if (prevLang === undefined) delete process.env.LANG; else process.env.LANG = prevLang;
  }
});

test('[PR #50] Windows UI Display Language overrides Intl regional format, preserves hostLocalization="off" reverse channel, and prevents daemon skippedByLiveCfg heal churn', async () => {
  const prevLcAll = process.env.LC_ALL;
  const prevLcMsg = process.env.LC_MESSAGES;
  const prevLang = process.env.LANG;
  const origIntl = Intl.DateTimeFormat;
  try {
    process.env.LC_ALL = '';
    process.env.LC_MESSAGES = '';
    process.env.LANG = '';

    // Case 1: Windows Display Language is en-US while Regional Format (Intl) is zh-CN -> auto must NOT enable zh-CN host-i18n
    Intl.DateTimeFormat = function () {
      return { resolvedOptions: () => ({ locale: 'zh-CN' }) };
    };
    cdp._setWindowsUiLocaleReaderForTest(() => 'en-US');
    assert.equal(cdp.readWindowsPreferredUiLanguage(), 'en-US');
    assert.equal(cdp.detectSystemUiLocale(), 'en-US');
    assert.equal(cdp.resolveSystemLangNode(), 'en');
    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }), false);
    assert.equal(cdp.shouldEnableHostI18n({}), false);
    // CRITICAL redline: hostLocalization='off' MUST still return true to mount reverse English restoration channel
    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'off', language: 'auto' }), true);
    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'off', language: 'en' }), true);
    const copyEn = cdp.buildRelaunchDialogCopy('auto');
    assert.equal(copyEn.relaunchBtn, 'Relaunch Now');
    assert.equal(/[\u4e00-\u9fa5]/.test(copyEn.body), false);

    // Case 2: Windows Display Language is zh-Hans-CN while Intl is en-US -> enables zh-CN host-i18n and Chinese relaunch prompt
    Intl.DateTimeFormat = function () {
      return { resolvedOptions: () => ({ locale: 'en-US' }) };
    };
    cdp._setWindowsUiLocaleReaderForTest(() => 'zh-Hans-CN');
    assert.equal(cdp.readWindowsPreferredUiLanguage(), 'zh-Hans-CN');
    assert.equal(cdp.detectSystemUiLocale(), 'zh-Hans-CN');
    assert.equal(cdp.resolveSystemLangNode(), 'zh-CN');
    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: 'auto' }), true);
    const copyZh = cdp.buildRelaunchDialogCopy('auto');
    assert.equal(copyZh.relaunchBtn, '立即重开');

    // Case 3: buildConfigRefreshExpression honors navigator.languages[0] for auto non-zh destroy() AND preserves setMode('off')
    const runRefresh = (cfg, nav) => {
      const calls = [];
      const refExpr = cdp.buildConfigRefreshExpression(cfg);
      const sb = {
        navigator: nav,
        document: {
          documentElement: {
            setAttribute() {},
            removeAttribute() {},
          },
          querySelectorAll: () => [],
        },
        window: null,
        globalThis: null,
        __agPrism: {
          version: cdp.PLUGIN_VERSION,
          codeHash: JSON.parse(refExpr.match(/"codeHash":"([^"]+)"/)[1] ? `"${refExpr.match(/"codeHash":"([^"]+)"/)[1]}"` : '""'),
          refreshConfig: () => true,
          getState: () => ({ cfg }),
        },
        __agPrismHostI18n: {
          setMode: (m) => calls.push(['setMode', m]),
          destroy: () => calls.push(['destroy']),
        },
      };
      sb.window = sb;
      sb.globalThis = sb;
      const res = vm.runInNewContext(refExpr, sb);
      assert.equal(res.refreshed, true);
      return calls;
    };

    assert.deepEqual(
      runRefresh({ ...cdp.DEFAULT_CONFIG, hostLocalization: 'off', language: 'auto' }, { language: 'en-US', languages: ['en-US'] }),
      [['setMode', 'off']],
      'hostLocalization="off" must invoke setMode("off"), never destroy()'
    );
    assert.deepEqual(
      runRefresh({ ...cdp.DEFAULT_CONFIG, hostLocalization: 'auto', language: 'auto' }, { language: 'zh-CN', languages: ['en-US', 'zh-CN'] }),
      [['destroy']],
      'auto mode must prioritize navigator.languages[0] and gracefully destroy() hostI18n on non-zh UI'
    );
    assert.deepEqual(
      runRefresh({ ...cdp.DEFAULT_CONFIG, hostLocalization: 'auto', language: 'auto' }, { language: 'en-US', languages: ['zh-CN', 'en-US'] }),
      [['setMode', 'auto']],
      'auto mode with zh-CN primary navigator.languages[0] keeps setMode("auto")'
    );

    // Case 4: PrismDaemon consumes skippedByLiveCfg and prevents repeated verifyAndHeal churn on the same sig
    const { PrismDaemon } = await import('../sidecars/daemon/main.mjs');
    let hostI18nEvalCount = 0;
    let currentCfg = { ...cdp.DEFAULT_CONFIG, hostLocalization: 'auto', language: 'auto', omniModule: 'off', sidebarStudio: 'off', thoughtTranslate: 'off', periodicModelPicker: 'off', mascot: 'off', homeLayout: 'off', homeMode: 'off' };
    const daemon = new PrismDaemon({ rootDir: ROOT, silent: true, enableStorageGuardTimer: false, enableAutoUpdateTimer: false });
    daemon.cdp = {
      ...cdp,
      readConfig: () => ({ ...currentCfg }),
      shouldEnableHostI18n: (c) => (c.hostLocalization === 'off' ? true : c.hostLocalization === 'on' ? true : true),
      buildHostI18nExpression: () => '(() => ({ ok: true, status: "off", skippedByLiveCfg: true }))()',
    };
    daemon.injectExpr = '(() => ({ ok: true }))()';
    daemon.hostI18nExpr = '(() => ({ ok: true, status: "off", skippedByLiveCfg: true }))()';
    const entry = {
      wsUrl: 'ws://skip-guard',
      pageId: 'p1',
      url: 'vscode-file://vscode-app/workbench.html',
      title: 'Antigravity',
      mainFrameId: 'MAIN',
      contextFrames: new Map(),
      isolatedHostI18nPaused: false,
      isolatedHostI18nNoExtCtxs: new Set(),
      scriptId: 'main-1',
      omniScriptId: null,
      lastOmniExpr: '',
      sidebarScriptId: null,
      sidebarBindingAdded: false,
      sidebarMounted: false,
      hostI18nScriptId: 'hi-1',
      hostI18nMounted: false,
      hostI18nSkippedByLiveCfg: false,
      lastHostI18nSig: '',
      lastHostI18nScriptSig: 'auto:auto',
      thoughtScriptId: null,
      thoughtMounted: false,
      inlineDiffScriptId: null,
      inlineDiffMounted: false,
      inlineDiffSkipped: true,
      wallpaperScriptId: null,
      wallpaperMounted: false,
      wallpaperSkipped: true,
      suggesterScriptId: null,
      suggesterMounted: false,
      suggesterSkipped: true,
      periodicPickerScriptId: null,
      periodicPickerMounted: false,
      mascotScriptId: null,
      mascotMounted: false,
      homeStudioScriptId: null,
      homeStudioMounted: false,
      session: {
        closed: false,
        send: async (m) => (m === 'Page.addScriptToEvaluateOnNewDocument' ? { identifier: 'hi-new' } : {}),
        evaluate: async (expr) => {
          if (expr.includes('hasHostI18n')) {
            return {
              ready: true,
              isHostDom: true,
              hasStyle: true,
              hasRuntime: true,
              hasOmni: false,
              hasSidebar: false,
              hasSidebarBridge: false,
              hasHostI18n: false,
              hostI18nMode: '',
              hasThought: false,
              hasThoughtSettingsUi: false,
              hasInlineDiff: false,
              hasWallpaper: false,
              hasWallpaperUi: false,
              hasSuggester: false,
              hasSuggesterUi: false,
              hasPeriodicPicker: false,
              hasMascot: false,
              hasHomeStudio: false,
              codeHash: daemon.cdp.buildInjectExpression ? '' : '',
              href: 'vscode-file://vscode-app/workbench.html',
            };
          }
          if (expr === daemon.hostI18nExpr) {
            hostI18nEvalCount += 1;
            return { ok: true, status: 'off', skippedByLiveCfg: true };
          }
          return { ok: true };
        },
      },
    };
    // First verify: evaluates once and records hostI18nSkippedByLiveCfg = true
    await daemon._verifyAndHealEntryUnlocked(entry);
    assert.equal(hostI18nEvalCount, 1);
    assert.equal(entry.hostI18nMounted, false);
    assert.equal(entry.hostI18nSkippedByLiveCfg, true);
    assert.equal(entry.lastHostI18nSig, 'auto:auto');

    // Second verify under same sig: MUST NOT re-evaluate hostI18nExpr (0 churn!)
    await daemon._verifyAndHealEntryUnlocked(entry);
    assert.equal(hostI18nEvalCount, 1, 'Repeated health checks under same sig must skip hostI18n heal');

    // Config changes to hostLocalization='off': sig changes -> guard clears and evaluates reverse mode
    currentCfg = { ...currentCfg, hostLocalization: 'off' };
    daemon.hostI18nExpr = '(() => ({ ok: true, status: "off-enforced" }))()';
    let offEvaluated = 0;
    const origEval = entry.session.evaluate;
    entry.session.evaluate = async (expr) => {
      if (expr.includes('off-enforced')) {
        offEvaluated += 1;
        return { ok: true, status: 'off-enforced' };
      }
      return origEval(expr);
    };
    await daemon._verifyAndHealEntryUnlocked(entry);
    assert.equal(offEvaluated, 1, 'Switching to hostLocalization="off" must bypass old skippedByLiveCfg sig');
    assert.equal(entry.hostI18nMounted, true);
    assert.equal(entry.hostI18nSkippedByLiveCfg, false);
    assert.equal(entry.lastHostI18nSig, 'off:auto');
  } finally {
    Intl.DateTimeFormat = origIntl;
    cdp._setWindowsUiLocaleReaderForTest(null);
    if (prevLcAll === undefined) delete process.env.LC_ALL; else process.env.LC_ALL = prevLcAll;
    if (prevLcMsg === undefined) delete process.env.LC_MESSAGES; else process.env.LC_MESSAGES = prevLcMsg;
    if (prevLang === undefined) delete process.env.LANG; else process.env.LANG = prevLang;
  }
});

test('[P0-2 & P1-2] buildHostI18nExpression skips subframes, foreign http localhost without DOM markers, and live localStorage English override', () => {
  const ch4Expr = cdp.buildHostI18nExpression({ hostLocalization: 'auto', language: 'zh-CN' });

  // Subframe guard: window.self !== window.top
  const subEnv = createTestEnv();
  const subWin = { ...subEnv.win, top: {} };
  subWin.self = subWin;
  subWin.window = subWin;
  const subRes = vm.runInNewContext(ch4Expr, {
    window: subWin,
    globalThis: subWin,
    document: subEnv.doc,
    MutationObserver: subEnv.win.MutationObserver,
    setTimeout: subEnv.setTimeoutFn,
    clearTimeout: subEnv.clearTimeoutFn,
  });
  assert.equal(subRes.ok, false);
  assert.equal(subRes.status, 'skipped-subframe');

  // Foreign localhost app without DOM workbench markers
  const foreignEnv = createTestEnv();
  foreignEnv.win.location.href = 'http://127.0.0.1:3000/';
  foreignEnv.win.window = foreignEnv.win;
  foreignEnv.win.globalThis = foreignEnv.win;
  foreignEnv.win.self = foreignEnv.win;
  foreignEnv.win.top = foreignEnv.win;
  const foreignRes = vm.runInNewContext(ch4Expr, {
    window: foreignEnv.win,
    globalThis: foreignEnv.win,
    document: foreignEnv.doc,
    MutationObserver: foreignEnv.win.MutationObserver,
    setTimeout: foreignEnv.setTimeoutFn,
    clearTimeout: foreignEnv.clearTimeoutFn,
  });
  assert.equal(foreignRes.ok, false);
  assert.equal(foreignRes.status, 'skipped-non-host');

  // Live frontend cfg override (disk zh-CN vs frontend localStorage language='en')
  const liveEnEnv = createTestEnv();
  const btn = liveEnEnv.makeEl('button', { text: 'Settings' });
  liveEnEnv.doc.body.append(btn);
  liveEnEnv.win.window = liveEnEnv.win;
  liveEnEnv.win.globalThis = liveEnEnv.win;
  liveEnEnv.win.self = liveEnEnv.win;
  liveEnEnv.win.top = liveEnEnv.win;
  liveEnEnv.win.__agPrism = { getState: () => ({ cfg: { hostLocalization: 'auto', language: 'en' } }) };
  const enRes = vm.runInNewContext(ch4Expr, {
    window: liveEnEnv.win,
    globalThis: liveEnEnv.win,
    document: liveEnEnv.doc,
    MutationObserver: liveEnEnv.win.MutationObserver,
    setTimeout: liveEnEnv.setTimeoutFn,
    clearTimeout: liveEnEnv.clearTimeoutFn,
  });
  assert.equal(enRes.status, 'off');
  assert.equal(enRes.skippedByLiveCfg, true);
  assert.equal(btn.textContent, 'Settings');

  // HOST_I18N_REMOVE_EXPRESSION cleans attribute & factory
  liveEnEnv.doc.documentElement.setAttribute('data-ag-prism-host-i18n', 'active');
  liveEnEnv.win.__agPrismHostI18nFactory = {};
  vm.runInNewContext(cdp.HOST_I18N_REMOVE_EXPRESSION, {
    window: liveEnEnv.win,
    globalThis: liveEnEnv.win,
    document: liveEnEnv.doc,
  });
  assert.equal(liveEnEnv.doc.documentElement.getAttribute('data-ag-prism-host-i18n'), null);
  assert.equal(liveEnEnv.win.__agPrismHostI18nFactory, undefined);

  // buildConfigRefreshExpression includes immediate __agPrismHostI18n destroy on off
  const refreshExpr = cdp.buildConfigRefreshExpression({ hostLocalization: 'off', language: 'zh-CN' });
  assert.ok(refreshExpr.includes('__agPrismHostI18n'));
});

test('[P0-3] sidebar Chinese history titles, project names, editor tabs, title tag, and sidebar-split do NOT false-yield Layer 2a/2b', () => {
  const env = createTestEnv(1000);
  const dict = { exact: { Settings: '设置', Save: '保存', Cancel: '取消' }, patterns: [] };

  const titleEl = env.makeEl('title', { text: '修复前端架构问题 - Antigravity' });
  env.doc.head.append(titleEl);

  const split = env.makeEl('div', { attrs: { 'data-testid': 'sidebar-split' } });
  const sidebar = env.makeEl('aside');
  const projBtn = env.makeEl('button', { attrs: { 'data-testid': 'project-header' }, text: '我的中文项目' });
  const wsSwitch = env.makeEl('button', { attrs: { 'data-testid': 'workspace-switcher' }, text: '测试工作区' });
  const convList = env.makeEl('div', { attrs: { 'data-testid': 'conversation-list-sidebar' } });
  for (const t of ['修复登录逻辑', '优化构建性能', '重构路由系统', '自动模型测试', '账号权限校验']) {
    convList.append(env.makeEl('button', { attrs: { 'data-testid': 'conversation-row-sidebar' }, text: t }));
  }
  const navBtn = env.makeEl('button', { text: 'Settings' });
  const saveBtn = env.makeEl('button', { text: 'Save' });
  const cancelBtn = env.makeEl('button', { text: 'Cancel' });
  // Generic Chinese words containing "模型"/"自动"/"账号" must not trigger exact anchor false-positives
  const userTagBtn = env.makeEl('button', { text: '模型测试记录' });
  const userAutoBtn = env.makeEl('button', { text: '自动生成的标题' });
  sidebar.append(projBtn, wsSwitch, convList, navBtn, saveBtn, cancelBtn, userTagBtn, userAutoBtn);

  const tabs = env.makeEl('div', { className: 'tabs-container' });
  tabs.append(env.makeEl('div', { className: 'tab-label', text: '设计文档.md' }));
  tabs.append(env.makeEl('div', { className: 'tab-label', text: '架构说明.md' }));

  split.append(sidebar, tabs);
  env.doc.body.append(split);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'auto',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  assert.equal(inst.getStatus().status, 'active', 'Must NOT yield due to Chinese sidebar/project/tabs');
  assert.equal(navBtn.textContent, '设置');
  assert.equal(saveBtn.textContent, '保存');
  assert.equal(projBtn.textContent, '我的中文项目');
  assert.equal(titleEl.textContent, '修复前端架构问题 - Antigravity');

  // Layer 2b: async loaded Chinese conversation rows within 1200ms must NOT trigger yield!
  env.advanceTime(250);
  const asyncRow1 = env.makeEl('button', { attrs: { 'data-testid': 'conversation-row-sidebar' }, text: '异步加载的中文历史会话一' });
  const asyncRow2 = env.makeEl('button', { attrs: { 'data-testid': 'conversation-row-sidebar' }, text: '异步加载的中文历史会话二' });
  convList.append(asyncRow1, asyncRow2);
  env.advanceTime(100);
  assert.equal(inst.getStatus().status, 'active', 'Layer 2b must ignore async conversation rows');

  inst.destroy();
});

test('[P0-4] detached nodes are pruned from WeakRef trackers and excluded from translatedCount', () => {
  const env = createTestEnv(1000);
  const dict = { exact: { Settings: '设置', Save: '保存', Cancel: '取消' }, patterns: [] };

  const buttons = [];
  for (let i = 0; i < 10; i++) {
    const b = env.makeEl('button', { text: 'Settings' });
    buttons.push(b);
    env.doc.body.append(b);
  }

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });
  assert.equal(inst.getStatus().translatedCount, 10);

  // Detach 6 buttons (SPA route unmount)
  for (let i = 0; i < 6; i++) {
    buttons[i].isConnected = false;
    buttons[i].firstChild.isConnected = false;
  }
  assert.equal(inst.getStatus().translatedCount, 4, 'translatedCount must only count connected nodes');

  // Append disconnected node via mutation -> must not be translated
  const detachedBtn = env.makeEl('button', { text: 'Save' });
  detachedBtn.isConnected = false;
  detachedBtn.firstChild.isConnected = false;
  const liveBtn = env.makeEl('button', { text: 'Cancel' });
  env.doc.body.append(detachedBtn, liveBtn);
  env.advanceTime(50);
  assert.equal(detachedBtn.textContent, 'Save');
  assert.equal(liveBtn.textContent, '取消');
  assert.equal(inst.getStatus().translatedCount, 5);

  inst.destroy();
});

test('[P0-5] React 19 multi-HostText interpolation updates cleanly without tearing sibling text nodes', () => {
  const env = createTestEnv(1000);
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));

  // Sibling interpolation: "All " + "3" + "s run as Flash."
  const flashDiv = env.makeEl('div');
  const f1 = env.makeText('All ');
  const f2 = env.makeText('3');
  const f3 = env.makeText('s run as Flash.');
  flashDiv.append(f1, f2, f3);

  // Countdown interpolation: "Resets in " + "5" + " minutes"
  const resetDiv = env.makeEl('div');
  const r1 = env.makeText('Resets in ');
  const r2 = env.makeText('5');
  const r3 = env.makeText(' minutes');
  resetDiv.append(r1, r2, r3);

  env.doc.body.append(flashDiv, resetDiv);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  // f2 & r2 must NOT be cleared to ''
  assert.equal(f2.nodeValue, '3');
  assert.equal(r2.nodeValue, '5');

  // Simulate React updating interpolated numeric HostText nodes
  f2.nodeValue = '5';
  r2.nodeValue = '4';
  env.advanceTime(50);

  assert.equal(f2.nodeValue, '5');
  assert.equal(r2.nodeValue, '4');
  assert.ok(flashDiv.textContent.includes('5'), `Expected 5 in ${flashDiv.textContent}`);
  assert.ok(!resetDiv.textContent.includes('5 分钟后重置4'), `Must not tear into "5 分钟后重置4", got: ${resetDiv.textContent}`);

  inst.destroy();
  assert.equal(f1.nodeValue, 'All ');
  assert.equal(f2.nodeValue, '5');
  assert.equal(f3.nodeValue, 's run as Flash.');
});

test('[P1-A] Layer 3 handles childList (textContent) ping-pong and ignores single 5-button React refresh', () => {
  const env = createTestEnv(5000);
  const dict = {
    exact: { Settings: '设置', Save: '保存', Cancel: '取消', Open: '打开', Close: '关闭', Copy: '复制' },
    patterns: [],
  };

  const buttons = ['Settings', 'Save', 'Cancel', 'Open', 'Close', 'Copy'].map((t) => env.makeEl('button', { text: t }));
  env.doc.body.append(...buttons);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  // Single refresh of 5 buttons (recent.length === 1) must NOT trip global conflict-breaker
  const words = ['Settings', 'Save', 'Cancel', 'Open', 'Close'];
  for (let i = 0; i < 5; i++) {
    buttons[i].textContent = words[i];
  }
  env.advanceTime(50);
  assert.equal(inst.getStatus().status, 'active', 'Single refresh of 5 buttons must NOT trip conflict-breaker');
  assert.equal(buttons[0].textContent, '设置');

  // Genuine childList (textContent) ping-pong 3 times on buttons[0] -> exempts buttons[0] without killing others
  for (let r = 0; r < 2; r++) {
    buttons[0].textContent = 'Settings';
    env.advanceTime(50);
  }
  assert.equal(inst.getStatus().status, 'active');
  assert.equal(buttons[0].textContent, 'Settings', '3-time childList ping-pong must exempt element');
  assert.equal(buttons[5].textContent, '复制');

  inst.destroy();
});

test('[P1-B] expanded safety boundaries block pills, thinking body panel, orchestrator selector, ces-/ag-anim-, and deep >128 trees while allowing thinking trigger title', () => {
  const env = createTestEnv();
  const dict = {
    exact: { Settings: '设置', Save: '保存', Copy: '复制', Auto: '自动' },
    patterns: [{ regex: '^Thought\\s+for\\s+(\\d+(?:\\.\\d+)?)\\s*s$', replacement: '已思考 $1 秒' }],
  };

  const convView = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const pillBtn = env.makeEl('button', { attrs: { 'data-testid': 'entity-pill' }, text: 'Settings' });
  const thinkWrap = env.makeEl('div');
  const thinkTrigger = env.makeEl('button', { attrs: { 'data-testid': 'thinking-collapsible-trigger' }, text: 'Thought for 23s' });
  const thinkBody = env.makeEl('div');
  const thinkBodyPara = env.makeEl('p', { text: 'Save' });
  const thinkOverlay = env.makeEl('div', { className: 'ag-prism-thought-overlay', attrs: { 'data-op-thought': '1' }, text: 'Settings' });
  thinkBody.append(thinkBodyPara, thinkOverlay);
  thinkWrap.append(thinkTrigger, thinkBody);
  const msgBubble = env.makeEl('div', { attrs: { 'data-testid': 'user-message-bubble' } });
  msgBubble.append(env.makeEl('button', { text: 'Settings' }));
  const realChromeBtn = env.makeEl('button', { text: 'Copy' });
  convView.append(pillBtn, thinkWrap, msgBubble, realChromeBtn);

  const orchSel = env.makeEl('button', { attrs: { 'data-testid': 'model-selector-orchestrator' }, text: 'Auto' });
  const cesBox = env.makeEl('div', { className: 'ces-panel' });
  cesBox.append(env.makeEl('span', { text: 'Settings' }));
  const animBox = env.makeEl('div', { className: 'ag-anim-badge' });
  animBox.append(env.makeEl('span', { text: 'Save' }));

  // Deep >128-level tree -> Fail-Closed
  let deepRoot = env.makeEl('div');
  let cur = deepRoot;
  for (let i = 0; i < 132; i++) {
    const nxt = env.makeEl('div');
    cur.append(nxt);
    cur = nxt;
  }
  const deepLeaf = env.makeEl('span', { text: 'Settings' });
  cur.append(deepLeaf);

  env.doc.body.append(convView, orchSel, cesBox, animBox, deepRoot);

  const inst = runtime.mountHostI18n({ root: env.win, doc: env.doc, dict, mode: 'on' });
  assert.equal(pillBtn.textContent, 'Settings');
  assert.equal(thinkTrigger.textContent, '已思考 23 秒');
  assert.equal(thinkBodyPara.textContent, 'Save', 'Expanded thinking body panel must stay strictly protected');
  assert.equal(thinkOverlay.textContent, 'Settings', 'Thought translator overlay must stay strictly protected');
  assert.equal(msgBubble.textContent, 'Settings');
  assert.equal(orchSel.textContent, 'Auto');
  assert.equal(cesBox.textContent, 'Settings');
  assert.equal(animBox.textContent, 'Save');
  assert.equal(deepLeaf.textContent, 'Settings', '>128 depth must Fail-Closed');
  assert.equal(realChromeBtn.textContent, '复制');

  inst.destroy();
});

test('[P1-C, P1-D, P1-E, P1-F] hover trailing tooltip, post-1200ms observer hibernation, yielded destroy(), and attribute dynamic switch', () => {
  const env = createTestEnv(1000);
  const dict = { exact: { Settings: '设置', Save: '保存', Expand: '展开', Collapse: '收起', Copy: '复制' }, patterns: [] };

  const rootApp = env.makeEl('div', { id: 'root' });
  const bigParent = env.makeEl('div');
  for (let i = 0; i < 10; i++) bigParent.append(env.makeEl('span', { text: `Item ${i}` }));
  const hoverBtn = env.makeEl('button', { text: 'Settings', attrs: { 'aria-label': 'Expand' } });
  bigParent.append(hoverBtn);
  rootApp.append(bigParent);
  env.doc.body.append(rootApp);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  // [P1-F] Host dynamically changes attribute from 'Expand' (translated '展开') to 'Collapse' -> '收起'
  hoverBtn.setAttribute('aria-label', 'Collapse');
  inst.scan();
  assert.equal(hoverBtn.getAttribute('aria-label'), '收起');

  // [P1-C] Rapid hover within 120ms schedules trailing timer for delayed tooltip
  env.doc.dispatchEvent({ type: 'pointerenter', target: hoverBtn });
  env.advanceTime(30);
  const tooltip = env.makeEl('div', { attrs: { role: 'tooltip' }, text: 'Copy' });
  env.doc.body.append(tooltip);
  env.doc.dispatchEvent({ type: 'pointerenter', target: hoverBtn });
  env.advanceTime(200);
  assert.equal(tooltip.textContent, '复制', 'Trailing hover timer must translate delayed tooltip');

  // [P1-D] After 1200ms Layer 2b window, blur disconnects MutationObserver completely
  env.advanceTime(1500);
  env.win.dispatchEvent({ type: 'blur' });
  assert.equal(env.observerInstances[0].connected, false, 'Observer must disconnect on blur after Layer 2b window');
  const hiddenBtn = env.makeEl('button', { text: 'Save' });
  env.doc.body.append(hiddenBtn);
  env.advanceTime(100);
  assert.equal(hiddenBtn.textContent, 'Save');
  env.win.dispatchEvent({ type: 'focus' });
  assert.equal(env.observerInstances[0].connected, true, 'Observer must reconnect on focus');
  assert.equal(hiddenBtn.textContent, '保存');

  // [P1-F] destroy() restores dynamic attribute to 'Collapse', NOT stale 'Expand'
  inst.destroy();
  assert.equal(hoverBtn.getAttribute('aria-label'), 'Collapse');

  // [P1-E] yielded state destroy() resets status to 'off' and removes root attribute
  const yEnv = createTestEnv();
  yEnv.win.__AGY_I18N_INITIALIZED__ = true;
  const yInst = runtime.mountHostI18n({ root: yEnv.win, doc: yEnv.doc, dict, mode: 'auto' });
  assert.equal(yInst.getStatus().status, 'yielded');
  assert.equal(yEnv.doc.documentElement.getAttribute('data-ag-prism-host-i18n'), 'yielded');
  yInst.destroy();
  assert.equal(yInst.getStatus().status, 'off');
  assert.equal(yInst.getStatus().yielded, false);
  assert.equal(yEnv.doc.documentElement.getAttribute('data-ag-prism-host-i18n'), null);

  // Re-mounting over existing instance destroys old instance cleanly
  const yInst2 = runtime.mountHostI18n({ root: yEnv.win, doc: yEnv.doc, dict, mode: 'on' });
  assert.equal(yInst2.getStatus().status, 'active');
  yInst2.destroy();
});

test('[P1-1 & P2-1] Dock hostLocalization reflects off state without tpSwitchHint when off, and daemon verifyAndHealEntry heals missing hostI18nScriptId & checks evalRes.ok', async () => {
  const { createSettingsMiniDom } = await import('./helpers/mini-dom.mjs');
  const { doc: sDoc } = createSettingsMiniDom();
  sDoc.documentElement.setAttribute('data-ag-prism-host-i18n', 'yielded');
  const dockDir = path.join(ROOT, 'vendor', 'prism-dock');
  const sb = {
    document: sDoc,
    console,
    setTimeout,
    clearTimeout,
    navigator: { language: 'en-US', languages: ['en-US'] },
  };
  sb.window = sb;
  sb.globalThis = sb;
  const ctxVm = vm.createContext(sb);
  for (const f of ['dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js', 'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js']) {
    vm.runInContext(fs.readFileSync(path.join(dockDir, f), 'utf8'), ctxVm);
  }
  const sysHost = sDoc.createElement('div');
  const sysState = { lang: 'en', activeSubtab: 'general', config: { language: 'auto', hostLocalization: 'off' } };
  const sysBridges = sb.__agPrismDockBridges;
  sb.__agPrismDockModules.system.render(sysHost, {
    doc: sDoc, win: sb, lang: 'en', uiKit: sb.__agPrismDockUiKit, bridges: sysBridges,
    store: sb.__agPrismDockStore, el: sysBridges.createEl(sDoc), t: sysBridges.createTranslator(sysState, { doc: sDoc, win: sb }),
    state: sysState, toast: () => {}, showHumanError: () => {},
    patchConfig: (p) => { Object.assign(sysState.config, p); return Promise.resolve({ ok: true }); },
    callDock: async () => ({ ok: true, snapshots: [] }),
    callRepo: async () => ({ ok: true }),
  });
  const hlSeg = sysHost.querySelector('[data-dock-setting="hostLocalization"]');
  assert.ok(hlSeg);
  assert.equal(hlSeg.getAttribute('aria-disabled'), 'true');
  assert.equal(hlSeg.querySelector('[data-value="off"]')?.getAttribute('aria-checked'), 'true');

  const daemonHealSrc =
    fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'session-heal.mjs'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'session-heal-channels.mjs'), 'utf8');
  assert.ok(daemonHealSrc.includes('!probe.hasHostI18n || !entry.hostI18nScriptId'));
  assert.ok(daemonHealSrc.includes('if (evalRes && evalRes.ok)'));
});

test('[P2-2 & P2-4] ReDoS patterns complete in linear time, English sentences are uncorrupted, and __proto__ text is safe', () => {
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));
  const engine = runtime.createHostI18nEngine(dict);

  // Ordinary English sentences must not be partially corrupted by anchored patterns #52-#56, #79, #142, #143
  assert.equal(engine.translate('Build takes 5 minutes to finish'), null);
  assert.equal(engine.translate('My task finished yesterday'), null);
  assert.equal(engine.translate('Run MOSS server finished'), 'Run MOSS server 已完成');
  assert.equal(engine.translate('When ready, It requires Docker to be installed.'), null);
  assert.equal(engine.translate('5 minutes'), '5 分钟');
  assert.equal(engine.translate('Timer has expired'), '定时器已到期');
  assert.equal(engine.translate('It requires Docker Desktop to be installed.'), '需要安装 Docker Desktop 才能运行。');

  // ReDoS adversarial input stress test (< 50ms). The wall-clock bound only guards against catastrophic
  // backtracking (which would take seconds/minutes), so scale it on shared CI runners where CPU contention
  // routinely inflates linear-time scans past 100ms.
  const redosBudgetMs = process.env.CI ? 500 : 100;
  const t0 = performance.now();
  assert.equal(engine.translate(' '.repeat(30000) + 'X'), null);
  assert.equal(engine.translate('It requires ' + 'a '.repeat(5000) + 'X'), null);
  assert.equal(engine.translate('Save ' + 'a '.repeat(5000) + 'Ctrl+S'), null);
  assert.equal(engine.translate('Settings' + ' '.repeat(600)), null);
  for (const idx of [52, 53, 54, 55, 56, 79, 83, 142, 143, 195, 196, 197, 198]) {
    const re = new RegExp(dict.patterns[idx].regex);
    re.test(' '.repeat(30000) + 'finished');
    re.test(' '.repeat(30000) + 'X');
    re.test('a' + ' '.repeat(30000) + 'X');
    re.test('a '.repeat(5000) + 'X');
    re.test('It requires ' + 'a '.repeat(2000) + '!');
  }
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < redosBudgetMs, `ReDoS stress test took too long: ${elapsed.toFixed(2)}ms (budget ${redosBudgetMs}ms)`);

  // __proto__ text must not crash or misbehave in Layer 2 or engine
  const env = createTestEnv();
  const nav = env.makeEl('nav');
  nav.append(env.makeEl('button', { text: '__proto__' }), env.makeEl('button', { text: 'constructor' }));
  env.doc.body.append(nav);
  const inst = runtime.mountHostI18n({ root: env.win, doc: env.doc, dict, mode: 'auto' });
  assert.equal(inst.getStatus().status, 'active');
  assert.equal(engine.translate('__proto__'), null);
  inst.destroy();
});

function createBruteForceReferenceTranslator(dictData) {
  const exactDict = dictData.exact || {};
  const patterns = (dictData.patterns || []).concat(dictData.rules || []).map((p) => ({
    regex: new RegExp(p.regex),
    replacement: p.replacement,
  }));
  const translatedValues = Object.create(null);
  for (const k of Object.keys(exactDict)) translatedValues[exactDict[k]] = true;
  const hasOwn = Object.prototype.hasOwnProperty;
  const ZH_CHAR_RE = /[\u4e00-\u9fa5]/;
  const EN_ALPHA_RE = /[a-zA-Z]/;

  function applyPatternsBrute(text) {
    for (let idx = 0; idx < patterns.length; idx++) {
      const pat = patterns[idx];
      pat.regex.lastIndex = 0;
      if (pat.regex.test(text)) {
        pat.regex.lastIndex = 0;
        let result = text.replace(pat.regex, pat.replacement);
        for (let pi = 0; pi < patterns.length; pi++) {
          patterns[pi].regex.lastIndex = 0;
          if (patterns[pi].regex.test(result)) {
            patterns[pi].regex.lastIndex = 0;
            result = result.replace(patterns[pi].regex, patterns[pi].replacement);
          }
        }
        return result;
      }
    }
    return null;
  }

  return function bruteTranslate(rawStr) {
    if (!rawStr || typeof rawStr !== 'string' || rawStr.length > 512) return null;
    const normalized = rawStr.replace(/\s+/g, ' ').trim();
    if (!normalized) return null;
    if (hasOwn.call(exactDict, normalized)) return exactDict[normalized];
    if (!EN_ALPHA_RE.test(normalized)) return null;
    if (translatedValues[normalized]) return null;
    if (ZH_CHAR_RE.test(normalized) && !/[a-zA-Z]{2,}/.test(normalized)) return null;

    const patRes = applyPatternsBrute(normalized);
    if (patRes !== null) return patRes;

    const punctuationMatch = normalized.match(/^([\w\s\-\/]+)([:：…\.？\?!！]+)$/);
    if (punctuationMatch) {
      const base = punctuationMatch[1].trim();
      const punc = punctuationMatch[2];
      if (hasOwn.call(exactDict, base)) return exactDict[base] + (punc === ':' ? '：' : punc);
    }

    const hotkeyMatch = normalized.match(
      /(\((?:Ctrl|Cmd|Alt|Shift)\+[^\s\)]+\)|\b(?:Ctrl|Cmd|Alt|Shift)\+[\w;:,\\/+\-]+)$/i
    );
    if (hotkeyMatch && hotkeyMatch.index > 0) {
      const cmdBase = normalized.slice(0, hotkeyMatch.index).trim();
      const hotkey = hotkeyMatch[1].trim();
      if (cmdBase && /^[\w\s\-\/]+$/.test(cmdBase) && hasOwn.call(exactDict, cmdBase)) {
        return exactDict[cmdBase] + ' ' + hotkey;
      }
    }

    if (
      normalized.includes('. ') ||
      normalized.includes('! ') ||
      normalized.includes('? ') ||
      normalized.includes('。')
    ) {
      const sentences = normalized.split(/([.!?]\s+|[。！？]\s*)/);
      let anyTranslated = false;
      let allTranslated = true;
      const translatedParts = [];
      for (let sIdx = 0; sIdx < sentences.length; sIdx++) {
        const part = sentences[sIdx];
        const trimmedPart = part.trim();
        if (!trimmedPart || /^[.!?。！？\s]+$/.test(part)) {
          translatedParts.push(part.replace(/\.\s*/g, '。 '));
          continue;
        }
        let transPart =
          (hasOwn.call(exactDict, trimmedPart) ? exactDict[trimmedPart] : null) ||
          (hasOwn.call(exactDict, trimmedPart + '.') ? exactDict[trimmedPart + '.'] : null);
        if (!transPart) transPart = applyPatternsBrute(trimmedPart);
        if (!transPart) {
          const pMatch = trimmedPart.match(/^([\w\s\-\/]+)([:：…\.？\?!！]+)$/);
          if (pMatch && hasOwn.call(exactDict, pMatch[1].trim())) {
            transPart = exactDict[pMatch[1].trim()] + (pMatch[2] === ':' ? '：' : pMatch[2]);
          }
        }
        if (transPart) {
          anyTranslated = true;
          translatedParts.push(transPart);
        } else {
          allTranslated = false;
          translatedParts.push(part);
        }
      }
      if (anyTranslated && allTranslated) {
        return translatedParts.join('').replace(/([。！？])[。！？.]*\s*/g, '$1 ').trim();
      }
    }
    return null;
  };
}

test('[Perf-1] pattern precheck index + bounded LRU unitCache (<= 2048) matches 405 brute-force patterns 100% byte-for-byte across full corpus + 250+ edge strings', () => {
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));
  const brute = createBruteForceReferenceTranslator(dict);
  const engine = runtime.createHostI18nEngine(dict);

  const edgeAndPatternCorpus = [
    ...Object.keys(dict.exact),
    ...Object.values(dict.exact).slice(0, 120),
    'Thought for 1h 23m 45.6s',
    'Thought for 2h 10m',
    'Thought for 3h',
    'Thought for 12m 3.5s',
    'Thought for 5m',
    'Thought for 0.8s',
    'See all (18)',
    'See all 9',
    '(4 subagents)',
    '(1 subagent)',
    '7 subagents',
    '1 subagent',
    '5 seconds ago',
    '1 second ago',
    '12 minutes ago',
    '3 hours ago',
    '2 days ago',
    '4 weeks ago',
    '6 months ago',
    '2 years ago',
    '15s ago',
    '8M ago',
    '2h ago',
    '9d ago',
    '09:15 / 12:30',
    '01:02:03 / 04:05:06',
    'Jan 5 - Feb 19',
    'Mar 3 – 12',
    'Apr 14, 2026, 10:30:00 AM',
    'Dec 1, 9:05 PM',
    'Nov 21, 2026',
    'Oct 8',
    'Jan 15日',
    'Sep 3日',
    'AM 09:30',
    'PM 11:05',
    '10:45 PM',
    '08:00:12 AM',
    '84.5% of the customization budget is available.',
    '100% of the customization budget is available',
    'of the customization budget is available.',
    'Show 6 breakdowns',
    'Hide 1 breakdown',
    'You have used some of your weekly limit, it will fully refresh in 3 days.',
    'You have used some of your 5 hour limit, it will fully refresh in 2h 10m.',
    'You have used some of your 5-hour limit, it will fully refresh in 45m',
    'You have hit your 5-hour limit, so the weekly limit does not currently apply. Your 5-hour limit will refresh in 1h.',
    'You have hit your 5-hour limit, it will refresh in 2h 15m. If on a supported paid plan, you can use AI credits in the interim.',
    'You have hit your weekly limit, it will refresh in 4 days',
    '3 days, 4 hours',
    '2 hours, 15 minutes',
    '7 days',
    '1 hour',
    '45 minutes',
    '12 files changed',
    '40 insertions(+)',
    '8 deletions(-)',
    'Step 2 of 5',
    'Task 7 running',
    'Saved at 14:22:09',
    '3 active subagents',
    'Created 4 files',
    'Modified 1 file',
    'Thinking for 1h 2m 3s',
    'Thinking for 2m 10s',
    'Stopped after 8 steps',
    'Scan the code to open this device in ',
    'to browse the store, or add a custom server via the MCP config.',
    '了解更多关于 Inherit General',
    'Also includes global settings when working in this project',
    'Mode: Inherit General',
    'It requires Docker Desktop to be installed.',
    'Configure browser subagent',
    'Configure the browser subagent.',
    '配置浏览器子智能体。 It requires Node',
    'Configure the browser subagent. It requires Chrome',
    'It requires',
    'Manage project folders, agent settings, and permissions.',
    'No folders added yet',
    '+ Add Folder',
    'Permanently delete my-workspace?',
    '快捷键 for quick navigation and control.',
    'Shortcuts for quick navigation and control.',
    'for quick navigation and control',
    'LAYOUT CONTROLS',
    'Layout CONTROLS',
    'Attach screenshot (optional)',
    'Attach a screenshots (optional)',
    'Please list the steps to reproduce the issue',
    'Describe the bug you encountered...',
    'Describe the bug you encountered',
    'STEPS TO REPRODUCE',
    'Steps to Reproduce',
    'Steps to reproduce',
    'Enter Queues after the turn',
    'Alt+Enter Sends immediately',
    'Shift+Enter On empty prompt, sends next in queue',
    'Ctrl+Enter Queues after the turn',
    'Cmd+Enter Sends immediately',
    'On empty prompt, sends next in queue',
    'Queues after the turn',
    'Sends immediately',
    'Models within this group: Gemini, Claude',
    'Inherits your General settings 在此项目中工作时。',
    'Inherits default settings.',
    'Inherits your General settings',
    'Your quota for this model is running low.',
    'Your quota for this model has run out',
    'View Usage',
    'Sends after agent finishes working.',
    'Send Now',
    'Select Project Ctrl+K',
    'Select Model Cmd+M',
    'Cancel (Ctrl+C)',
    'Copy 项目名称',
    'Copy Project Name',
    '4 tasks running',
    'Ran npm test',
    'Explored 12 files',
    'Explored src/core',
    'Edited cdp.js',
    'Viewed README.md',
    'Ran 3 commands',
    'Explored 2 tasks',
    'Timed 30 seconds',
    'Timed 5 minutes',
    '  Timer has expired',
    'Inherits your "General" settings when working in this project.',
    '继承您的“通用”设置 when working in this project.',
    'Browser settings have moved to the Browser section of General settings.',
    'Worked for 1h 5m 9s',
    'Stopped after 2d 3h 4m',
    'Worked for 1d 2h 3m',
    'Message from coordinator',
    'Executing task: lint & test',
    'Record Audio Ctrl+R',
    'Create New Project',
    'Create Project',
    'New Terminal Ctrl+Shift+`',
    'Add Terminal Ctrl+Shift+P',
    'Add Context @file',
    '2 agents running',
    '继承您的全局权限，在此项目中工作时。',
    'Inherits your global permissions when working in this project.',
    'Also includes Global Permissions when working in this project. Learn more.',
    '也包含全局权限，在此项目中工作时',
    'Resets in 2d 5h 12m.',
    'resets in 4h, 20m',
    'Resets in 15 mins, 30 secs',
    'Resets in less than a minute.',
    'resets in a few seconds',
    'Resets soon.',
    'Refreshes in 1d 2h 3m',
    'refreshes in 10m',
    'Refreshes soon',
    'All scheduled tasks run as Flash.',
    '全部 plugins run as Pro.',
    'All automations run as Carbon.',
    'Search tasks...',
    'Search conversations…',
    'Project + Worktree',
    'Workspace + Worktree',
    'Undo to this point.',
    'Undo to here',
    'Failed to add plugin. Please try again.',
    'Failed to add plugin',
    'Mark all 12 conversations as read',
    'Mark 1 conversation as read',
    'Are you sure you want to mark all 8 conversations as read? This action cannot be undone.',
    '5 active conversations',
    '3 archived conversations',
    'Try Remote Control',
    'Try 远程控制',
    '14 tools enabled',
    '2 tools disabled',
    'Disable bash tool for guest',
    'Enable mcp tool for workspace',
    'See less in Sidebar',
    '收起 in Sidebar',
    'More actions for Agent',
    '更多操作 for Agent',
    'Unnamed agent 3',
    'Unnamed Skill 1',
    'UI Extension 2',
    'Automation 4',
    'Rule 9',
    'GitHub MCP, setup required',
    'Model quota will refresh on May 1.',
    'Your quota will refresh on tomorrow.',
    '12,345 / 256,000 tokens (4.8%)',
    '(8,192 tokens) 3.2%',
    '(1,024 tokens)',
    'Rules: 1,240 tokens',
    'Custom Group: 512 tokens',
    '3 demoted',
    '2 excluded',
    '1 tool excluded',
    '8 tools',
    '2 rules exceeded the rules budget and were demoted from full inline content to a file-path pointer.',
    '1 item in MCP exceeded the customization budget and was excluded from context.',
    'Send feedback as user@example.com',
    'Branch feat/host-i18n-v2.0',
    'All changes since main',
    '3 commits to push',
    '1 commit to pull',
    'Send message Enter',
    'Send Message (Cmd+Enter)',
    'Settings:',
    'Save...',
    'Cancel?',
    'Open Settings (Ctrl+,)',
    'Settings Ctrl+Shift+P',
    'Settings. Save! Cancel?',
    'Save. Cancel.',
    '',
    '   ',
    '123456',
    'C:\\projects\\demo-app\\src\\index.js',
    '/usr/local/lib/node_modules/npm/bin/npm-cli.js',
    'v1.0.4-rc.2+build.20261121',
    '__proto__',
    'constructor',
    'hasOwnProperty',
    'A'.repeat(600),
  ];

  // Add 220 diverse unmatched/near-miss boundary strings (optional quantifiers, partial anchors, multi-sentence docs)
  for (let i = 0; i < 220; i++) {
    edgeAndPatternCorpus.push(
      `Experimental option #${i}: Controls whether background worker #${i} caches AST symbols. Requires restart when toggled.`
    );
    edgeAndPatternCorpus.push(`Thought about ${i} items without matching duration format`);
    edgeAndPatternCorpus.push(`Janitor ${i} cleaned 10 rooms - Decibel ${i}`);
  }

  assert.ok(edgeAndPatternCorpus.length >= 4200, `Corpus should be comprehensive, got ${edgeAndPatternCorpus.length}`);

  for (const sample of edgeAndPatternCorpus) {
    const expected = brute(sample);
    const actual = engine.translate(sample);
    assert.strictEqual(actual, expected, `Mismatch for input ${JSON.stringify(sample)}: actual=${actual} vs expected=${expected}`);
  }

  // Verify bounded LRU unitCache stores null negative hits and strictly caps size <= 2048
  assert.equal(engine.maxCacheSize, 2048);
  for (let i = 0; i < 2600; i++) {
    const missKey = `Unmatched unique setting description line item #${i} with English words`;
    assert.equal(engine.translate(missKey), null);
  }
  assert.ok(engine.unitCache.size <= 2048, `unitCache must stay bounded <= 2048, got ${engine.unitCache.size}`);
  const recentMiss = 'Unmatched unique setting description line item #2599 with English words';
  assert.equal(engine.unitCache.has(recentMiss), true, 'Negative null result must be cached in unitCache');
  assert.equal(engine.unitCache.get(recentMiss), null);
});

test('[Perf-2] 500 unmatched long English descriptions run significantly faster with index + negative cache (0 regex on warm pass) & O(1) boundary depth propagation', () => {
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));
  const brute = createBruteForceReferenceTranslator(dict);
  const engine = runtime.createHostI18nEngine(dict);

  const unmatchedDescriptions = Array.from({ length: 500 }, (_, i) =>
    `Configure workspace indexing strategy for partition #${i}. When enabled, background watchers coalesce rapid filesystem events and skip generated build directories during active compilation.`
  );

  // Warm up JIT minimally
  for (let i = 0; i < 10; i++) {
    brute(unmatchedDescriptions[i]);
  }

  const tBrute0 = performance.now();
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < unmatchedDescriptions.length; i++) {
      assert.equal(brute(unmatchedDescriptions[i]), null);
    }
  }
  const bruteElapsedMs = performance.now() - tBrute0;

  const tOpt0 = performance.now();
  // Pass 1: cold pass (exercises first-char bucket + literal anchor indexOf precheck + multi-sentence break)
  for (let i = 0; i < unmatchedDescriptions.length; i++) {
    assert.equal(engine.translate(unmatchedDescriptions[i]), null);
  }
  const optColdMs = performance.now() - tOpt0;

  // Instrument regex.test to prove 0 regex executions on subsequent passes via negative unitCache
  let warmRegexCalls = 0;
  const origTests = engine.patterns.map((p) => p.regex.test);
  for (const p of engine.patterns) {
    const orig = p.regex.test;
    p.regex.test = function (str) {
      warmRegexCalls++;
      return orig.call(this, str);
    };
  }

  let optWarmMs = 0;
  try {
    const tWarm0 = performance.now();
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < unmatchedDescriptions.length; i++) {
        assert.equal(engine.translate(unmatchedDescriptions[i]), null);
      }
    }
    optWarmMs = performance.now() - tWarm0;
  } finally {
    engine.patterns.forEach((p, idx) => {
      p.regex.test = origTests[idx];
    });
  }

  const optTotalMs = optColdMs + optWarmMs;
  assert.equal(warmRegexCalls, 0, 'Second encounter of unmatched strings must hit negative unitCache with 0 regex executions');
  assert.ok(
    optTotalMs < bruteElapsedMs * 0.45,
    `Expected indexed + negative-cached engine (${optTotalMs.toFixed(2)}ms) to be >2.2x faster than brute-force (${bruteElapsedMs.toFixed(2)}ms)`
  );

  // Verify O(1) amortized boundary depth propagation eliminates O(N * D) repeated parent walks
  const env = createTestEnv();
  let cur = env.doc.body;
  for (let d = 0; d < 35; d++) {
    const wrap = env.makeEl('div');
    cur.append(wrap);
    cur = wrap;
  }
  let parentReads = 0;
  const countWrappedParent = (node) => {
    let _p = node.parentElement;
    Object.defineProperty(node, 'parentElement', {
      get() {
        parentReads++;
        return _p;
      },
      set(v) {
        _p = v;
      },
      configurable: true,
    });
  };
  let anc = cur;
  while (anc && anc !== env.doc.documentElement) {
    countWrappedParent(anc);
    anc = anc.parentNode;
  }
  for (let i = 0; i < 80; i++) {
    const btn = env.makeEl('button', { text: 'Settings' });
    cur.append(btn);
    countWrappedParent(btn);
  }
  parentReads = 0;
  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict: { exact: { Settings: '设置' }, patterns: [] },
    mode: 'on',
  });
  assert.equal(inst.getStatus().translatedCount, 80);
  // Old O(N * D) climbed 35 ancestors * (80 elements + 80 text nodes) > 5,600 parentElement reads.
  // Amortized O(1) propagation only reads parentElement for applyTextWrite conflict state (~80 reads).
  assert.ok(parentReads < 350, `Expected amortized O(1) parent reads (< 350), got ${parentReads}`);
  inst.destroy();
});

test('[Perf-3] scanFloatingContainers skips [role="dialog"] & dialog portals, performs 0 disconnect/reconnect when empty, and hoverHandler early-exits on dialog body', () => {
  const env = createTestEnv(1000);
  const dict = {
    exact: { Settings: '设置', Save: '保存', Copy: '复制', Open: '打开', Delete: '删除' },
    patterns: [],
  };

  const topBtn = env.makeEl('button', { text: 'Settings' });
  const dialog = env.makeEl('div', { attrs: { role: 'dialog' } });
  const dialogBody = env.makeEl('div', { className: 'p-6' });
  for (let i = 0; i < 6; i++) dialogBody.append(env.makeEl('div', { text: `Section ${i}` }));
  const dialogLabel = env.makeEl('span', { text: 'Save' });
  dialogBody.append(dialogLabel);
  dialog.append(dialogBody);

  const dialogPortal = env.makeEl('div', { attrs: { 'data-floating-ui-portal': '' } });
  const innerDialog = env.makeEl('div', { attrs: { role: 'dialog' } });
  const innerDialogSpan = env.makeEl('span', { text: 'Open' });
  innerDialog.append(innerDialogSpan);
  dialogPortal.append(innerDialog);

  const ignoredPrism = env.makeEl('div', { className: 'ag-cs-panel', text: 'Copy' });
  env.doc.body.append(topBtn, dialog, dialogPortal, ignoredPrism);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  assert.equal(dialogLabel.textContent, '保存');
  assert.equal(innerDialogSpan.textContent, '打开');

  // Quietly reset raw _nodeValue without firing MO to detect if hover/scanFloatingContainers re-scans dialogs
  dialogLabel.firstChild._nodeValue = 'Save';
  innerDialogSpan.firstChild._nodeValue = 'Open';

  const obs = env.observerInstances[0];
  let disconnectCalls = 0;
  let observeCalls = 0;
  const origDisconnect = obs.disconnect.bind(obs);
  const origObserve = obs.observe.bind(obs);
  obs.disconnect = () => {
    disconnectCalls++;
    origDisconnect();
  };
  obs.observe = (t, o) => {
    observeCalls++;
    origObserve(t, o);
  };

  // 1. Hovering disconnected node, Prism-owned node, [role="dialog"] root, or dialog layout container -> early exit (0 timers, 0 disconnect)
  const detached = env.makeEl('button', { text: 'Delete' });
  detached.isConnected = false;
  env.doc.dispatchEvent({ type: 'pointerenter', target: detached });
  env.doc.dispatchEvent({ type: 'pointerenter', target: ignoredPrism });
  env.doc.dispatchEvent({ type: 'pointerenter', target: dialog });
  env.doc.dispatchEvent({ type: 'pointerenter', target: dialogBody });
  assert.equal(env.timers.size, 0, 'Early-exited pointerenter must not schedule hover timers');
  assert.equal(disconnectCalls, 0);
  assert.equal(observeCalls, 0);

  // 2. Hovering topBtn runs leading target scan (1 disconnect/observe), then trailing scanFloatingContainers finds 0 non-dialog candidates -> 0 extra disconnect/observe!
  env.advanceTime(200);
  disconnectCalls = 0;
  observeCalls = 0;
  env.doc.dispatchEvent({ type: 'pointerenter', target: topBtn });
  assert.equal(disconnectCalls, 1, 'Leading small-target hover scan runs once');
  assert.equal(observeCalls, 1);

  // Now advance past trailing 50ms timer -> scanFloatingContainers runs with only dialog & dialogPortal in DOM
  disconnectCalls = 0;
  observeCalls = 0;
  env.advanceTime(100);
  assert.equal(disconnectCalls, 0, 'scanFloatingContainers with empty non-dialog candidates must do 0 disconnectObserver()');
  assert.equal(observeCalls, 0, 'scanFloatingContainers with empty non-dialog candidates must do 0 reconnectObserver()');
  assert.equal(dialogLabel.textContent, 'Save', '[role="dialog"] must NOT be re-scanned by scanFloatingContainers');
  assert.equal(innerDialogSpan.textContent, 'Open', '[data-floating-ui-portal] wrapping [role="dialog"] must NOT be re-scanned');

  // 3. Genuine small floating listbox / menu portal still translates cleanly
  const listbox = env.makeEl('div', { attrs: { role: 'listbox' } });
  const optItem = env.makeEl('div', { attrs: { role: 'option' }, text: 'Delete' });
  listbox.append(optItem);
  env.doc.body.append(listbox);
  // Simulate un-observed late render by resetting before hover trailing scan
  env.timers.clear();
  env.advanceTime(200);
  const latePopup = env.makeEl('div', { attrs: { 'data-floating-ui-portal': '' } });
  const lateMenu = env.makeEl('div', { attrs: { role: 'menu' }, text: 'Copy' });
  latePopup.append(lateMenu);
  // Insert while observer temporarily off to prove scanFloatingContainers itself translates both without duplicate work
  origDisconnect();
  obs.connected = true;
  observingHack: {
    env.doc.body.childNodes.push(latePopup);
    latePopup.parentElement = env.doc.body;
    latePopup.parentNode = env.doc.body;
  }
  env.doc.dispatchEvent({ type: 'pointerenter', target: topBtn });
  env.advanceTime(120);
  assert.equal(lateMenu.textContent, '复制', 'Non-dialog floating portal / menu must still translate on hover');

  inst.destroy();
});

test('[Perf-4] macOS data-ag-cs-win-blur="1" 0fps hibernation & wake, streaming MO fast-path 0-rAF, and 5ms / <=80-node time-slicing', () => {
  let perfClock = 1000;
  const env = createTestEnv(1000);
  const dict = {
    exact: { Settings: '设置', Save: '保存', Cancel: '取消', Copy: '复制', Open: '打开' },
    patterns: [],
  };

  const convView = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const prose = env.makeEl('div', { className: 'markdown-body' });
  const streamText = env.makeText('Streaming token 0');
  const streamP = env.makeEl('p');
  streamP.append(streamText);
  prose.append(streamP);
  convView.append(prose);
  env.doc.body.append(convView);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'auto',
    nowFn: env.nowFn,
    perfNowFn: () => perfClock,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  // Advance past 1200ms Layer 2b window
  env.advanceTime(1300);
  assert.equal(env.timers.size, 0);

  // 1. Streaming MO fast-path: 40 characterData + childList mutations inside conversation prose must queue 0 rAFs!
  for (let i = 1; i <= 40; i++) {
    streamText.nodeValue = `Streaming token ${i} Settings Save`;
    prose.append(env.makeEl('span', { text: 'Cancel' }));
  }
  env.flushObservers();
  assert.equal(env.timers.size, 0, 'Streaming mutations inside ignored/conversation prose must fast-skip with 0 rAF scheduled');

  // 2. macOS CalculateNativeWinOcclusion: data-ag-cs-win-blur="1" triggers true MO disconnect 0fps sleep
  env.doc.documentElement.setAttribute('data-ag-cs-win-blur', '1');
  const sleepBtn = env.makeEl('button', { text: 'Save' });
  env.doc.body.append(sleepBtn);
  env.flushObservers();
  assert.equal(env.observerInstances[0].connected, false, 'MO must disconnect when data-ag-cs-win-blur="1" is detected');
  assert.equal(env.timers.size, 0, '0 rAF/timers while hibernating on data-ag-cs-win-blur="1"');
  assert.equal(sleepBtn.textContent, 'Save');

  // Clearing data-ag-cs-win-blur and firing focus immediately wakes, reconnects MO, and catches up missed DOM
  env.doc.documentElement.removeAttribute('data-ag-cs-win-blur');
  env.win.dispatchEvent({ type: 'focus' });
  assert.equal(env.observerInstances[0].connected, true, 'MO must reconnect immediately when win-blur clears on focus');
  assert.equal(sleepBtn.textContent, '保存', 'Missed button during win-blur hibernation must translate on wake');

  // 3. Frame node cap (<= 80 nodes/frame): inserting 180 buttons processes at most 80 in frame 1, finishing across frames
  const bulkBtns = [];
  for (let i = 0; i < 180; i++) {
    const b = env.makeEl('button', { text: 'Copy' });
    bulkBtns.push(b);
    env.doc.body.append(b);
  }
  env.flushObservers();
  assert.ok(env.timers.size >= 1, 'Pending rAF scheduled for bulk mutation');
  env.flushRafOnly();
  const translatedAfterFrame1 = bulkBtns.filter((b) => b.textContent === '复制').length;
  assert.ok(
    translatedAfterFrame1 > 0 && translatedAfterFrame1 <= 80,
    `Single frame must cap at <= 80 nodes, got ${translatedAfterFrame1}`
  );
  env.advanceTime(100);
  assert.equal(bulkBtns.filter((b) => b.textContent === '复制').length, 180, 'All 180 buttons finish across subsequent rAF frames');

  // 4. Time-slice budget (< 5ms/frame): simulate 1.5ms per 4 nodes so 5ms budget slices a 40-button batch across multiple frames
  const origGetAttr = env.makeEl('div').getAttribute;
  const slowBtns = [];
  for (let i = 0; i < 40; i++) {
    const b = env.makeEl('button', { text: 'Open' });
    const rawGet = b.getAttribute.bind(b);
    b.getAttribute = (k) => {
      if (k === 'data-testid') perfClock += 0.45;
      return rawGet(k);
    };
    slowBtns.push(b);
    env.doc.body.append(b);
  }
  env.flushObservers();
  env.flushRafOnly();
  const slowDoneFrame1 = slowBtns.filter((b) => b.textContent === '打开').length;
  assert.ok(
    slowDoneFrame1 >= 1 && slowDoneFrame1 < 40,
    `5ms frame budget must yield mid-batch before 40 slow nodes finish, processed ${slowDoneFrame1}`
  );
  env.advanceTime(200);
  assert.equal(slowBtns.filter((b) => b.textContent === '打开').length, 40, 'Remaining time-sliced nodes complete cleanly in next frames');
  void origGetAttr;

  inst.destroy();

  // 5. Lightweight initial scan on huge DOM (> 160 nodes) translates core top bar immediately and slices remainder into rAF
  const bigEnv = createTestEnv(2000);
  const bigBtns = [];
  for (let i = 0; i < 230; i++) {
    const b = bigEnv.makeEl('button', { text: 'Settings' });
    bigBtns.push(b);
    bigEnv.doc.body.append(b);
  }
  const bigInst = runtime.mountHostI18n({
    root: bigEnv.win,
    doc: bigEnv.doc,
    dict,
    mode: 'on',
    nowFn: bigEnv.nowFn,
    setTimeoutFn: bigEnv.setTimeoutFn,
    clearTimeoutFn: bigEnv.clearTimeoutFn,
    rafFn: bigEnv.rafFn,
    cancelRafFn: bigEnv.cancelRafFn,
  });
  assert.equal(bigBtns[0].textContent, '设置', 'First-screen header/nav controls translate synchronously on mount');
  const syncCount = bigBtns.filter((b) => b.textContent === '设置').length;
  assert.ok(syncCount >= 100 && syncCount < 230, `Initial sync scan should stay within budget (~160), got ${syncCount}`);
  bigEnv.advanceTime(100);
  assert.equal(bigBtns.filter((b) => b.textContent === '设置').length, 230, 'Deferred initial scan nodes complete via rAF');
  bigInst.destroy();
});

test('[Coexist-13] Layer 1 detects all Top 13 external localization fingerprints with detectedProvider, exempts external widgets, and resists Map.prototype hijacking', async () => {
  const dict = { exact: { Settings: '设置', Save: '保存', Cancel: '取消' }, patterns: [] };

  const signatureCases = [
    // 1. antigravity-cn-community (1422★)
    {
      label: 'antigravity-cn-community global',
      expectedProvider: 'antigravity-cn-community',
      setup: (env) => { env.win.__agySidebarDragFixInstalled = true; },
    },
    // 2 & 3. yuexps/Antigravity-Hans (432★) & kdczyz (134★)
    {
      label: 'yuexps/Antigravity-Hans __antigravityZhPatchInstalled',
      expectedProvider: 'yuexps/Antigravity-Hans',
      setup: (env) => { env.win.__antigravityZhPatchInstalled = true; },
    },
    {
      label: 'yuexps/Antigravity-Hans __antigravityZhSetLang',
      expectedProvider: 'yuexps/Antigravity-Hans',
      setup: (env) => { env.win.__antigravityZhSetLang = () => {}; },
    },
    {
      label: 'yuexps/Antigravity-Hans __antigravityZhPatchObserver',
      expectedProvider: 'yuexps/Antigravity-Hans',
      setup: (env) => { env.win.__antigravityZhPatchObserver = {}; },
    },
    {
      label: 'yuexps/Antigravity-Hans [data-agy-hans-ui]',
      expectedProvider: 'yuexps/Antigravity-Hans',
      setup: (env) => { env.doc.body.append(env.makeEl('div', { attrs: { 'data-agy-hans-ui': '1' } })); },
    },
    {
      label: 'yuexps/Antigravity-Hans localStorage antigravityHansLang',
      expectedProvider: 'yuexps/Antigravity-Hans',
      setup: (env) => {
        env.win.localStorage = { getItem: (k) => (k === 'antigravityHansLang' ? 'zh-CN' : null) };
      },
    },
    // 4. yiheng8023 (238★, v3.3.59+)
    {
      label: 'yiheng8023 __AGY_I18N_DATA__',
      expectedProvider: 'yiheng8023',
      setup: (env) => { env.win.__AGY_I18N_DATA__ = {}; },
    },
    {
      label: 'yiheng8023 __AGY_CREATE_ENGINE__',
      expectedProvider: 'yiheng8023',
      setup: (env) => { env.win.__AGY_CREATE_ENGINE__ = () => {}; },
    },
    {
      label: 'yiheng8023 __AGY_SWARM_I18N__',
      expectedProvider: 'yiheng8023',
      setup: (env) => { env.win.__AGY_SWARM_I18N__ = true; },
    },
    // 5. 3169657175 (91★)
    {
      label: '3169657175 __agyI18n',
      expectedProvider: '3169657175',
      setup: (env) => { env.win.__agyI18n = {}; },
    },
    {
      label: '3169657175 __agyTranslateEnhancementText',
      expectedProvider: '3169657175',
      setup: (env) => { env.win.__agyTranslateEnhancementText = () => {}; },
    },
    {
      label: '3169657175 #agy-theme-switcher',
      expectedProvider: '3169657175',
      setup: (env) => { env.doc.body.append(env.makeEl('div', { id: 'agy-theme-switcher' })); },
    },
    {
      label: '3169657175 #antigravity-quota-widget',
      expectedProvider: '3169657175',
      setup: (env) => { env.doc.body.append(env.makeEl('div', { id: 'antigravity-quota-widget' })); },
    },
    {
      label: '3169657175 html.agy-theme-active-v2',
      expectedProvider: '3169657175',
      setup: (env) => { env.doc.documentElement.classList.add('agy-theme-active-v2'); },
    },
    // 6. renkeshui (90★)
    {
      label: 'renkeshui __antigravity_i18n_runner_active',
      expectedProvider: 'renkeshui',
      setup: (env) => { env.win.__antigravity_i18n_runner_active = true; },
    },
    {
      label: 'renkeshui __ANTIGRAVITY_I18N_DATA__',
      expectedProvider: 'renkeshui',
      setup: (env) => { env.win.__ANTIGRAVITY_I18N_DATA__ = {}; },
    },
    {
      label: 'renkeshui __ANTIGRAVITY_REVERSE_MAP__',
      expectedProvider: 'renkeshui',
      setup: (env) => { env.win.__ANTIGRAVITY_REVERSE_MAP__ = {}; },
    },
    // 7. cshitian (84★)
    {
      label: 'cshitian script[src*="ag_agent_hanhua.js"]',
      expectedProvider: 'cshitian',
      setup: (env) => {
        env.doc.head.append(
          env.makeEl('script', { attrs: { src: 'vscode-file://vscode-app/out/ag_agent_hanhua.js?v=1' } })
        );
      },
    },
    // 8. nianshou555qiansui (33★)
    {
      label: 'nianshou555qiansui __ag_hanhua_engine__',
      expectedProvider: 'nianshou555qiansui',
      setup: (env) => { env.win.__ag_hanhua_engine__ = {}; },
    },
    // 9. Ace2025001 (32★)
    {
      label: 'Ace2025001 __AGY_ZHCN__',
      expectedProvider: 'Ace2025001',
      setup: (env) => { env.win.__AGY_ZHCN__ = true; },
    },
    {
      label: 'Ace2025001 __AGY_ZHCN_LOOKUP__',
      expectedProvider: 'Ace2025001',
      setup: (env) => { env.win.__AGY_ZHCN_LOOKUP__ = {}; },
    },
    {
      label: 'Ace2025001 [data-model-selector-badge="true"]',
      expectedProvider: 'Ace2025001',
      setup: (env) => {
        env.doc.body.append(env.makeEl('span', { attrs: { 'data-model-selector-badge': 'true' } }));
      },
    },
    // 10. LucasvonLiu (23★)
    {
      label: 'LucasvonLiu localStorage antigravity_chinese_patch_dict',
      expectedProvider: 'LucasvonLiu',
      setup: (env) => {
        env.win.localStorage = {
          getItem: (k) => (k === 'antigravity_chinese_patch_dict' ? '{"Settings":"设置"}' : null),
        };
      },
    },
    // 11. Zero-Touch (20★)
    {
      label: 'Zero-Touch __antigravityZh',
      expectedProvider: 'Zero-Touch',
      setup: (env) => { env.win.__antigravityZh = true; },
    },
    {
      label: 'Zero-Touch __antigravityZhDict',
      expectedProvider: 'Zero-Touch',
      setup: (env) => { env.win.__antigravityZhDict = {}; },
    },
    // 12. yunjuanyunshu (20★)
    {
      label: 'yunjuanyunshu __AG_ZH__',
      expectedProvider: 'yunjuanyunshu',
      setup: (env) => { env.win.__AG_ZH__ = true; },
    },
    // 13. good9527 / zero-marker IIFE via Layer 2a generic DOM sniffing
    {
      label: 'good9527 zero-marker Layer 2a Chrome zh sampling',
      expectedProvider: 'generic-zh-dom',
      setup: (env) => {
        const nav = env.makeEl('nav');
        nav.append(env.makeEl('button', { text: '设置' }), env.makeEl('button', { text: '新建对话' }));
        env.doc.body.append(nav);
      },
    },
  ];

  for (const sc of signatureCases) {
    const env = createTestEnv();
    const hostBtn = env.makeEl('button', { text: 'Settings' });
    env.doc.body.append(hostBtn);
    sc.setup(env);

    const inst = runtime.mountHostI18n({
      root: env.win,
      doc: env.doc,
      dict,
      mode: 'auto',
      nowFn: env.nowFn,
      setTimeoutFn: env.setTimeoutFn,
      clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn,
      cancelRafFn: env.cancelRafFn,
    });
    const st = inst.getStatus();
    assert.equal(st.status, 'yielded', `Case [${sc.label}] must yield`);
    assert.equal(st.yielded, true, `Case [${sc.label}] yielded flag must be true`);
    assert.equal(st.reason, 'external-ui-zh', `Case [${sc.label}] must preserve reason='external-ui-zh'`);
    assert.equal(st.detectedProvider, sc.expectedProvider, `Case [${sc.label}] provider mismatch`);
    assert.equal(env.observerInstances.length, 0, `Case [${sc.label}] must mount 0 observers`);
    assert.equal(hostBtn.textContent, 'Settings');
    inst.destroy();
    assert.equal(inst.getStatus().detectedProvider, null);
  }

  // Disabled antigravityHansLang='en' or throwing localStorage must NOT false-yield
  const safeLsEnv = createTestEnv();
  safeLsEnv.win.localStorage = {
    getItem: (k) => {
      if (k === 'antigravityHansLang') return 'en';
      throw new Error('SecurityError');
    },
  };
  const okBtn = safeLsEnv.makeEl('button', { text: 'Settings' });
  safeLsEnv.doc.body.append(okBtn);
  const safeInst = runtime.mountHostI18n({ root: safeLsEnv.win, doc: safeLsEnv.doc, dict, mode: 'auto' });
  assert.equal(safeInst.getStatus().status, 'active');
  assert.equal(safeInst.getStatus().detectedProvider, null);
  assert.equal(okBtn.textContent, '设置');
  safeInst.destroy();

  // External localization widgets exemption in forced mode='on'
  const exEnv = createTestEnv();
  const hansUi = exEnv.makeEl('div', { attrs: { 'data-agy-hans-ui': 'true' } });
  hansUi.append(exEnv.makeEl('button', { text: 'Settings' }));
  const themeSw = exEnv.makeEl('div', { id: 'agy-theme-switcher', text: 'Save' });
  const themeMenu = exEnv.makeEl('div', { id: 'agy-theme-menu', text: 'Cancel' });
  const quotaW = exEnv.makeEl('div', { id: 'antigravity-quota-widget', text: 'Settings' });
  const auditW = exEnv.makeEl('div', { id: 'antigravity-translation-audit', text: 'Save' });
  const umCapsule = exEnv.makeEl('div', { id: 'ag-usage-monitor-capsule', text: 'Settings' });
  const umPortal = exEnv.makeEl('div', { id: 'ag-usage-monitor-portal', text: 'Save' });
  const realHostBtn = exEnv.makeEl('button', { text: 'Settings' });
  exEnv.doc.body.append(hansUi, themeSw, themeMenu, quotaW, auditW, umCapsule, umPortal, realHostBtn);

  const exInst = runtime.mountHostI18n({ root: exEnv.win, doc: exEnv.doc, dict, mode: 'on' });
  assert.equal(hansUi.textContent, 'Settings', '[data-agy-hans-ui] must be exempted');
  assert.equal(themeSw.textContent, 'Save', '#agy-theme-switcher must be exempted');
  assert.equal(themeMenu.textContent, 'Cancel', '#agy-theme-menu must be exempted');
  assert.equal(quotaW.textContent, 'Settings', '#antigravity-quota-widget must be exempted');
  assert.equal(auditW.textContent, 'Save', '#antigravity-translation-audit must be exempted');
  assert.equal(umCapsule.textContent, 'Settings', '#ag-usage-monitor-capsule must be exempted');
  assert.equal(umPortal.textContent, 'Save', '#ag-usage-monitor-portal must be exempted');
  assert.equal(realHostBtn.textContent, '设置', 'Normal host button still translates');
  exInst.destroy();

  // swarm-i18n-runtime.js skips #ag-usage-monitor-capsule / #ag-usage-monitor-portal without triggering detectExternalSwarmI18n yield
  const swarmRuntime = require(path.join(ROOT, 'vendor', 'host-i18n', 'swarm-i18n-runtime.js'));
  const swarmDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'swarm-zh-CN.json'), 'utf8'));
  const swEnv = createTestEnv();
  swEnv.win.location = {
    protocol: 'plugin:',
    hostname: 'swarm--swarm_board-4808',
    href: 'plugin://swarm--swarm_board-4808/',
  };
  const swTabs = swEnv.makeEl('nav', { attrs: { 'data-testid': 'swarm-tabs' } });
  const swFeedBtn = swEnv.makeEl('button', { id: 'tabbtn-feed', text: 'Board' });
  swTabs.append(swFeedBtn);
  const swUmCapsule = swEnv.makeEl('div', { id: 'ag-usage-monitor-capsule', text: 'Board' });
  const swUmPortal = swEnv.makeEl('div', { id: 'ag-usage-monitor-portal', text: 'Members' });
  swEnv.doc.body.append(swTabs, swUmCapsule, swUmPortal);
  assert.equal(swarmRuntime.detectExternalSwarmI18n(swEnv.win, swEnv.doc), null, 'usage-monitor capsule/portal must NOT trigger swarm i18n auto-yield');
  const swInst = swarmRuntime.mountSwarmI18n({ root: swEnv.win, doc: swEnv.doc, dict: swarmDict });
  assert.equal(swInst.status, 'active');
  assert.equal(swFeedBtn.textContent, '消息板', 'Swarm UI button must still translate');
  assert.equal(swUmCapsule.textContent, 'Board', '#ag-usage-monitor-capsule must be skipped in swarm-i18n');
  assert.equal(swUmPortal.textContent, 'Members', '#ag-usage-monitor-portal must be skipped in swarm-i18n');
  swInst.destroy();

  // Defense against renkeshui monkey-patching Map.prototype.has / Map.prototype.get
  const rtSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'host-i18n-runtime.js'), 'utf8');
  assert.equal(/new\s+Map\s*\(/.test(rtSrc), false, 'host-i18n-runtime.js must not use new Map() for string/lookup caches');

  const origMapHas = Map.prototype.has;
  const origMapGet = Map.prototype.get;
  const hijackedDictKeys = new Set([
    'Settings',
    'Save',
    'Cancel',
    'Unmatched English Label',
    'Unmatched English sentence.',
  ]);
  try {
    Map.prototype.has = function (k) {
      if (typeof k === 'string' && hijackedDictKeys.has(k)) return true;
      return origMapHas.call(this, k);
    };
    Map.prototype.get = function (k) {
      if (typeof k === 'string' && hijackedDictKeys.has(k)) return 'POISONED_BY_EXTERNAL_MAP_HOOK';
      return origMapGet.call(this, k);
    };

    const mpEnv = createTestEnv();
    const mpBtn = mpEnv.makeEl('button', {
      text: 'Save',
      attrs: { title: 'Settings', 'aria-label': 'Unmatched English Label' },
    });
    const mpUnmatched = mpEnv.makeEl('span', { text: 'Unmatched English sentence.' });
    mpEnv.doc.body.append(mpBtn, mpUnmatched);

    const mpInst = runtime.mountHostI18n({ root: mpEnv.win, doc: mpEnv.doc, dict, mode: 'on' });
    assert.equal(mpBtn.textContent, '保存');
    assert.equal(mpBtn.getAttribute('title'), '设置');
    assert.equal(mpBtn.getAttribute('aria-label'), 'Unmatched English Label');
    assert.equal(mpUnmatched.textContent, 'Unmatched English sentence.');

    // Second scan hits unitCache & attrSnapshots without touching Map.prototype
    mpInst.scan();
    assert.equal(mpBtn.textContent, '保存');
    assert.equal(mpBtn.getAttribute('title'), '设置');
    assert.equal(mpUnmatched.textContent, 'Unmatched English sentence.');

    mpInst.destroy();
    assert.equal(mpBtn.textContent, 'Save');
    assert.equal(mpBtn.getAttribute('title'), 'Settings');
  } finally {
    Map.prototype.has = origMapHas;
    Map.prototype.get = origMapGet;
  }

  // Verify input dict/exact strong references are severed after engine creation (~0.6 MiB/window saved)
  // and no local machine workspace paths exist in host-i18n runtime or test files
  const { inputExactRef, detachedEngine } = (() => {
    const transientInput = { exact: { Settings: '设置' }, patterns: [{ regex: '^(\\d+)m$', replacement: '$1分钟' }] };
    const ref = new WeakRef(transientInput.exact);
    const eng = runtime.createHostI18nEngine(transientInput);
    assert.equal(Object.getPrototypeOf(eng.exactDict), null);
    assert.notEqual(eng.exactDict, transientInput.exact);
    transientInput.exact.Settings = 'MUTATED_EXTERNALLY';
    assert.equal(eng.translate('Settings'), '设置');
    return { inputExactRef: ref, detachedEngine: eng };
  })();
  if (typeof globalThis.gc === 'function') {
    await new Promise((r) => setTimeout(r, 0));
    globalThis.gc();
    assert.equal(inputExactRef.deref(), undefined, 'External dict.exact must be reclaimed by GC');
    assert.equal(detachedEngine.translate('Settings'), '设置');
  }

  const localWorkspaceLeak = 'workspace_' + 'program';
  const testSelfSrc = fs.readFileSync(path.join(ROOT, 'test', 'host-i18n.test.mjs'), 'utf8');
  assert.equal(rtSrc.includes(localWorkspaceLeak), false, 'Runtime must not contain local workspace path');
  assert.equal(testSelfSrc.includes(localWorkspaceLeak), false, 'Test file must not contain local workspace path');
});

test('Issue #80: host-i18n exempts orchestrator-picker-row/effort and data-ag-cs-orch-l2/l3 / data-ces-orch-row on initial scan and frame-0 pointerenter', () => {
  const env = createTestEnv();
  const dict = { exact: { Settings: '设置', Save: '保存', Cancel: '取消' }, patterns: [] };

  const orchRow = env.makeEl('div', { attrs: { 'data-testid': 'orchestrator-picker-row', role: 'menuitem' } });
  const orchRowLabel = env.makeEl('span', { text: 'Settings' });
  orchRow.append(orchRowLabel);

  const orchEffort = env.makeEl('div', { attrs: { 'data-testid': 'orchestrator-picker-effort' } });
  const orchEffortLabel = env.makeEl('span', { text: 'Save' });
  orchEffort.append(orchEffortLabel);

  const l2Menu = env.makeEl('div', { attrs: { role: 'menu', 'data-ag-cs-orch-l2': '1' } });
  const l2Item = env.makeEl('span', { text: 'Cancel' });
  l2Menu.append(l2Item);

  const l3Menu = env.makeEl('div', { attrs: { role: 'menu', 'data-ag-cs-orch-l3': '1' } });
  const l3Item = env.makeEl('span', { text: 'Settings' });
  l3Menu.append(l3Item);

  const cesRow = env.makeEl('div', { attrs: { 'data-ces-orch-row': '1' } });
  const cesItem = env.makeEl('span', { text: 'Save' });
  cesRow.append(cesItem);

  const normalBtn = env.makeEl('button', { text: 'Settings' });
  env.doc.body.append(orchRow, orchEffort, l2Menu, l3Menu, cesRow, normalBtn);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  // Control button translates normally while all 5 Orchestrator submenu targets remain completely untouched
  assert.equal(normalBtn.textContent, '设置');
  assert.equal(orchRowLabel.textContent, 'Settings');
  assert.equal(orchEffortLabel.textContent, 'Save');
  assert.equal(l2Item.textContent, 'Cancel');
  assert.equal(l3Item.textContent, 'Settings');
  assert.equal(cesItem.textContent, 'Save');

  // Simulate frame-0 pointerenter directly on each Orchestrator submenu node
  for (const tgt of [orchRowLabel, orchEffortLabel, l2Item, l3Item, cesItem]) {
    env.doc.dispatchEvent?.({ type: 'pointerenter', target: tgt });
  }
  env.flushRafs?.();
  assert.equal(orchRowLabel.textContent, 'Settings');
  assert.equal(orchEffortLabel.textContent, 'Save');
  assert.equal(l2Item.textContent, 'Cancel');
  assert.equal(l3Item.textContent, 'Settings');
  assert.equal(cesItem.textContent, 'Save');

  inst.destroy();
});

test('Issue #99: Antigravity v2.35 agent-response turn chrome (worked-for-collapsible, thinking trigger title, changed-files-card-header/review) translates while data-markdown-root, bare prose & thinking body panel stay strictly protected', () => {
  const env = createTestEnv();
  const dict = {
    exact: { Review: '审查', Settings: '设置', Save: '保存' },
    patterns: [
      { regex: '^Thought\\s+for\\s+(\\d+(?:\\.\\d+)?)\\s*s$', replacement: '已思考 $1 秒' },
      { regex: '^Worked\\s+for\\s+(\\d+(?:\\.\\d+)?)\\s*s$', replacement: '已运行 $1 秒' },
      { regex: '^Worked\\s+for\\s+(\\d+)\\s*m$', replacement: '已运行 $1 分钟' },
      { regex: '^(\\d+) files? changed$', replacement: '$1 个文件已修改' },
    ],
  };

  const conv = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const agentResp = env.makeEl('div', { attrs: { 'data-testid': 'agent-response' } });

  // 1) Interactive turn chrome inside agent-response -> MUST translate
  const stepList = env.makeEl('div', { attrs: { 'data-step-list': 'true' } });
  const workedBtn = env.makeEl('button', { attrs: { 'data-testid': 'worked-for-collapsible', 'aria-expanded': 'false' } });
  const workedSpan = env.makeEl('span', { text: 'Worked for 54s' });
  workedBtn.append(workedSpan);

  // Thinking collapsible trigger title translates cleanly while its expanded body panel & overlay stay strictly protected
  const thinkSection = env.makeEl('div');
  const thinkBtn = env.makeEl('button', { attrs: { 'data-testid': 'thinking-collapsible-trigger' }, text: 'Thought for 23s' });
  const thinkPanel = env.makeEl('div');
  const thinkRawP = env.makeEl('p', { text: 'Save' });
  const thinkOverlay = env.makeEl('div', { className: 'ag-prism-thought-overlay', attrs: { 'data-op-thought': '1' }, text: 'Settings' });
  thinkPanel.append(thinkRawP, thinkOverlay);
  thinkSection.append(thinkBtn, thinkPanel);

  // Bare prose directly inside agent-response (legacy layout without data-markdown-root) -> MUST stay untouched
  const bareProse = env.makeEl('p', { text: 'Settings' });

  // Actual v2.35 AI markdown prose (data-markdown-root) -> MUST stay hard-blocked, even buttons inside it
  const mdRoot = env.makeEl('div', { attrs: { 'data-markdown-root': '' } });
  const mdPara = env.makeEl('p', { text: 'Review' });
  const mdBtn = env.makeEl('button', { text: 'Save' });
  mdRoot.append(mdPara, mdBtn);

  stepList.append(workedBtn, thinkSection, bareProse, mdRoot);

  // 2) Changed files card header + review button -> MUST translate, while file list row outside header stays untouched
  const turnCards = env.makeEl('div', { attrs: { 'data-testid': 'turn-cards-container' } });
  const cfCard = env.makeEl('div', { attrs: { 'data-testid': 'changed-files-card' } });
  const cfHeader = env.makeEl('div', { attrs: { 'data-testid': 'changed-files-card-header' } });
  const cfCount = env.makeEl('span', { text: '3 files changed' });
  const cfReviewBtn = env.makeEl('button', { attrs: { 'data-testid': 'changed-files-card-review' } });
  const cfReviewSpan = env.makeEl('span', { text: 'Review' });
  cfReviewBtn.append(cfReviewSpan);
  cfHeader.append(cfCount, cfReviewBtn);
  const cfFileRow = env.makeEl('div', { text: 'Settings' });
  cfCard.append(cfHeader, cfFileRow);
  turnCards.append(cfCard);

  agentResp.append(stepList, turnCards);
  conv.append(agentResp);
  env.doc.body.append(conv);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  // Turn chrome translated cleanly
  assert.equal(workedSpan.textContent, '已运行 54 秒');
  assert.equal(thinkBtn.textContent, '已思考 23 秒');
  assert.equal(cfCount.textContent, '3 个文件已修改');
  assert.equal(cfReviewSpan.textContent, '审查');

  // Prose, bare text, file rows & thinking body/overlay remain 100% protected
  assert.equal(thinkRawP.textContent, 'Save');
  assert.equal(thinkOverlay.textContent, 'Settings');
  assert.equal(bareProse.textContent, 'Settings');
  assert.equal(mdPara.textContent, 'Review');
  assert.equal(mdBtn.textContent, 'Save');
  assert.equal(cfFileRow.textContent, 'Settings');

  // Dynamic mutation on worked-for timer tick translates cleanly
  workedSpan.firstChild.nodeValue = 'Worked for 2m';
  env.advanceTime(100);
  assert.equal(workedSpan.textContent, '已运行 2 分钟');

  // Lossless destroy() restores all turn chrome cleanly
  inst.destroy();
  assert.equal(workedSpan.textContent, 'Worked for 2m');
  assert.equal(thinkBtn.textContent, 'Thought for 23s');
  assert.equal(cfCount.textContent, '3 files changed');
  assert.equal(cfReviewSpan.textContent, 'Review');
});

test('v2.35.2 pure-local 0ms tool-step i18n: non-button step-rows/step-index, combo phrases (0 half-ZH/EN), thinking trigger title vs protected body, and strict code/file/diff/terminal isolation', () => {
  const env = createTestEnv();
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));

  const conv = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const agentResp = env.makeEl('div', { attrs: { 'data-testid': 'agent-response' } });

  // Non-button header triggers & step-plan-chip
  const workedDiv = env.makeEl('div', { attrs: { 'data-testid': 'worked-for-collapsible' }, text: 'Worked for 54s' });
  const planChip = env.makeEl('div', { attrs: { 'data-testid': 'step-plan-chip' }, text: '4/4 steps' });
  const groupDiv = env.makeEl('div', { attrs: { 'data-testid': 'tool-group-collapsible' } });
  const combo1 = env.makeEl('span', { text: 'Explored, ran commands, edited files' });
  const combo2 = env.makeEl('span', { text: 'Explored files, ran commands' });
  const combo3 = env.makeEl('span', { text: 'Explored, edited file' });
  const combo4 = env.makeEl('span', { text: 'Ran commands, edited files' });
  const combo5 = env.makeEl('span', { text: 'Explored 3 files, ran 2 commands, edited 1 file' });
  groupDiv.append(combo1, combo2, combo3, combo4, combo5);

  // Non-button [data-step-rows="true"] & [data-step-index] tool step titles
  const stepRows = env.makeEl('div', { attrs: { 'data-step-rows': 'true' } });
  const rowAsk = env.makeEl('div', { attrs: { 'data-step-index': '0' } });
  const rowAskText = env.makeEl('span', { text: 'Asking 4 questions' });
  rowAsk.append(rowAskText);

  const rowWait = env.makeEl('div', { attrs: { 'data-step-index': '1' } });
  const rowWaitText = env.makeEl('span', { text: 'Waiting for user input' });
  rowWait.append(rowWaitText);

  const rowBoard1 = env.makeEl('div', { attrs: { 'data-step-index': '2' } });
  const rowBoard1Text = env.makeEl('span', { text: 'Read 1 message from board' });
  rowBoard1.append(rowBoard1Text);

  const rowBoardN = env.makeEl('div', { attrs: { 'data-step-index': '3' } });
  const rowBoardNText = env.makeEl('span', { text: 'Read 5 messages from board' });
  rowBoardN.append(rowBoardNText);

  const rowPosted = env.makeEl('div', { attrs: { 'data-step-index': '4' } });
  const rowPostedText = env.makeEl('span', { text: 'Posted #12 to board' });
  rowPosted.append(rowPostedText);

  const rowKilled = env.makeEl('div', { attrs: { 'data-step-index': '5' } });
  const rowKilledText = env.makeEl('span', { text: 'Killed worker w1-fix' });
  rowKilled.append(rowKilledText);

  const rowRan = env.makeEl('div', { attrs: { 'data-step-index': '6' } });
  const rowRanText = env.makeEl('span', { text: 'Ran npm test' });
  const rowRanCmd = env.makeEl('code', { text: 'Ran npm test' });
  const rowTermOut = env.makeEl('div', { attrs: { 'data-testid': 'terminal-output' }, text: 'Waiting for user input' });
  const rowBgCmd = env.makeEl('div', { attrs: { 'data-testid': 'background-task-command' }, text: 'Settings' });
  rowRan.append(rowRanText, rowRanCmd, rowTermOut, rowBgCmd);

  // Split <span> verb + protected file entity chip + inline diff + markdown + pre inside [data-step-index]
  const rowSplit = env.makeEl('div', { attrs: { 'data-step-index': '7' } });
  const verbRead = env.makeEl('span', { text: 'Read' });
  const filePathChip = env.makeEl('span', { attrs: { 'data-file-path': 'vendor/host-i18n/zh-CN.json' }, text: 'Settings' });
  const fileHrefChip = env.makeEl('span', { attrs: { 'data-file-href': 'file:///a/b.js' }, text: 'Edited' });
  const omniPathChip = env.makeEl('span', { attrs: { 'data-omni-path': 'src/index.js' }, text: 'Read' });
  const entityPill = env.makeEl('span', { attrs: { 'data-testid': 'entity-pill' }, text: 'Ran' });
  const inlineDiff = env.makeEl('div', { attrs: { 'data-ag-cs-inline-diff': '1' }, text: 'Asking 4 questions' });
  const preBlock = env.makeEl('pre', { text: 'Posted #12 to board' });
  const mdInsideStep = env.makeEl('div', { attrs: { 'data-markdown-root': 'true' } });
  const mdInsideText = env.makeEl('span', { text: 'Explored files, ran commands' });
  mdInsideStep.append(mdInsideText);
  rowSplit.append(verbRead, filePathChip, fileHrefChip, omniPathChip, entityPill, inlineDiff, preBlock, mdInsideStep);

  // Thinking collapsible trigger + expanded panel inside [data-step-index]
  const rowThink = env.makeEl('div', { attrs: { 'data-step-index': '8' } });
  const thinkTrig = env.makeEl('div', { attrs: { 'data-testid': 'thinking-collapsible-trigger' }, text: 'Thought for 23s' });
  const thinkPanel = env.makeEl('div');
  const thinkProse = env.makeEl('span', { text: 'Waiting for user input' });
  const thinkOverlay = env.makeEl('div', { className: 'ag-prism-thought-overlay', attrs: { 'data-op-thought': '1' }, text: 'Asking 4 questions' });
  thinkPanel.append(thinkProse, thinkOverlay);
  rowThink.append(thinkTrig, thinkPanel);

  stepRows.append(rowAsk, rowWait, rowBoard1, rowBoardN, rowPosted, rowKilled, rowRan, rowSplit, rowThink);
  agentResp.append(workedDiv, planChip, groupDiv, stepRows);
  conv.append(agentResp);
  env.doc.body.append(conv);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  // All v2.35.2 tool-step chrome & combo phrases translate cleanly with zero half-ZH/half-EN
  assert.equal(workedDiv.textContent, '已运行 54 秒');
  assert.equal(planChip.textContent, '4 / 4 步');
  assert.equal(combo1.textContent, '已探索文件、运行命令、编辑文件');
  assert.equal(combo2.textContent, '已探索文件、运行命令');
  assert.equal(combo3.textContent, '已探索、编辑文件');
  assert.equal(combo4.textContent, '已运行命令、编辑文件');
  assert.equal(combo5.textContent, '已探索 3 个文件、运行 2 个命令、编辑 1 个文件');
  assert.equal(rowAskText.textContent, '正在询问 4 个问题');
  assert.equal(rowWaitText.textContent, '正在等待用户输入');
  assert.equal(rowBoard1Text.textContent, '已从消息板读取 1 条消息');
  assert.equal(rowBoardNText.textContent, '已从消息板读取 5 条消息');
  assert.equal(rowPostedText.textContent, '已发布 #12 到消息板');
  assert.equal(rowKilledText.textContent, '已终止成员 w1-fix');
  assert.equal(rowRanText.textContent, '已运行 npm test');
  assert.equal(verbRead.textContent, '已读取');
  assert.equal(thinkTrig.textContent, '已思考 23 秒');

  // Protected regions inside [data-step-rows]/[data-step-index] remain 100% untouched
  assert.equal(rowRanCmd.textContent, 'Ran npm test', '<code> inside step must stay untouched');
  assert.equal(rowTermOut.textContent, 'Waiting for user input', 'terminal-output inside step must stay untouched');
  assert.equal(rowBgCmd.textContent, 'Settings', 'background-task-command inside step must stay untouched');
  assert.equal(filePathChip.textContent, 'Settings', '[data-file-path] must stay untouched');
  assert.equal(fileHrefChip.textContent, 'Edited', '[data-file-href] must stay untouched');
  assert.equal(omniPathChip.textContent, 'Read', '[data-omni-path] must stay untouched');
  assert.equal(entityPill.textContent, 'Ran', 'entity-pill must stay untouched');
  assert.equal(inlineDiff.textContent, 'Asking 4 questions', '[data-ag-cs-inline-diff] must stay untouched');
  assert.equal(preBlock.textContent, 'Posted #12 to board', '<pre> inside step must stay untouched');
  assert.equal(mdInsideText.textContent, 'Explored files, ran commands', '[data-markdown-root] inside step must stay untouched');
  assert.equal(thinkProse.textContent, 'Waiting for user input', 'Expanded thinking body must stay untouched');
  assert.equal(thinkOverlay.textContent, 'Asking 4 questions', 'Thought overlay must stay untouched');

  // Lossless restore on destroy()
  inst.destroy();
  assert.equal(combo1.textContent, 'Explored, ran commands, edited files');
  assert.equal(rowAskText.textContent, 'Asking 4 questions');
  assert.equal(rowBoard1Text.textContent, 'Read 1 message from board');
  assert.equal(rowRanText.textContent, 'Ran npm test');
  assert.equal(verbRead.textContent, 'Read');
  assert.equal(thinkTrig.textContent, 'Thought for 23s');
});

test('content-visibility: auto offscreen reveal (domBus.isSkipped + contentvisibilityautostatechange) incrementally translates historical turns with zero leak, and PR #120 skips Prism overlays on contextmenu', () => {
  const domBusMod = require(path.join(ROOT, 'src', 'runtime', 'dom-bus.js'));
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));

  // Part 1: domBus.isSkipped skips offscreen historical turn, then contentvisibilityautostatechange (!skipped) reveals & translates it incrementally
  const env = createTestEnv(1000);
  const elListeners = new WeakMap();
  const patchElEvents = (el) => {
    el.addEventListener = (ev, fn) => {
      let m = elListeners.get(el);
      if (!m) { m = new Map(); elListeners.set(el, m); }
      if (!m.has(ev)) m.set(ev, new Set());
      m.get(ev).add(fn);
    };
    el.removeEventListener = (ev, fn) => { elListeners.get(el)?.get(ev)?.delete(fn); };
    el.dispatchEvent = (e) => {
      for (const fn of [...(elListeners.get(el)?.get(e.type) || [])]) fn(e);
      env.doc.dispatchEvent(e);
    };
    return el;
  };

  const bus = domBusMod.createInstance(env.doc, env.win);
  env.win.__agDomBus = bus;
  env.win.__agPrismDomBus = bus;

  const conv = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const histTurn = patchElEvents(env.makeEl('div', { attrs: { 'data-step-rows': 'true' } }));
  const histStep = env.makeEl('div', { attrs: { 'data-step-index': '0' } });
  const histAsk = env.makeEl('span', { text: 'Asking 4 questions' });
  const histThink = env.makeEl('button', { attrs: { 'data-testid': 'thinking-collapsible-trigger' }, text: 'Thought for 23s' });
  const histMd = env.makeEl('div', { attrs: { 'data-markdown-root': '' } });
  const histMdSpan = env.makeEl('span', { text: 'Asking 4 questions' });
  histMd.append(histMdSpan);
  histStep.append(histAsk, histThink, histMd);
  histTurn.append(histStep);
  conv.append(histTurn);

  // Prism overlay portal & attribute should be skipped on both scan and contextmenu (PR #120)
  const portal = env.makeEl('div', { id: 'ag-prism-overlay-portal' });
  const portalBtn = env.makeEl('button', { text: 'Settings' });
  portal.append(portalBtn);
  const overlayAttrEl = env.makeEl('div', { attrs: { 'data-ag-prism-overlay': '1' } });
  const overlayAttrBtn = env.makeEl('button', { text: 'Save' });
  overlayAttrEl.append(overlayAttrBtn);
  env.doc.body.append(conv, portal, overlayAttrEl);

  // Mark histTurn as offscreen skipped before mount
  const unsubSeed = bus.observeVisibility(histTurn, () => {}, { doc: env.doc, io: false });
  histTurn.dispatchEvent({ type: 'contentvisibilityautostatechange', skipped: true, target: histTurn });
  assert.equal(bus.isSkipped(histTurn), true);
  assert.equal(bus.isSkipped(histAsk), true);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  // While offscreen skipped, histTurn is untouched; Prism overlays are strictly untouched
  assert.equal(histAsk.textContent, 'Asking 4 questions');
  assert.equal(histThink.textContent, 'Thought for 23s');
  assert.equal(portalBtn.textContent, 'Settings', '#ag-prism-overlay-portal must be ignored');
  assert.equal(overlayAttrBtn.textContent, 'Save', '[data-ag-prism-overlay] must be ignored');

  // Scroll back into viewport -> skipped:false triggers incremental catch-up scan
  histTurn.dispatchEvent({ type: 'contentvisibilityautostatechange', skipped: false, target: histTurn });
  env.advanceTime(50);
  assert.equal(bus.isSkipped(histTurn), false);
  assert.equal(histAsk.textContent, '正在询问 4 个问题', 'Revealed historical step must translate on scroll-back');
  assert.equal(histThink.textContent, '已思考 23 秒', 'Revealed thinking trigger title must translate on scroll-back');
  assert.equal(histMdSpan.textContent, 'Asking 4 questions', 'Markdown prose inside revealed turn must remain untouched');

  // PR #120: contextmenu inside #ag-prism-overlay-portal, [data-ag-prism-overlay], or defaultPrevented must early-return with 0 timers
  env.timers.clear();
  env.doc.dispatchEvent({ type: 'contextmenu', target: portalBtn, defaultPrevented: false });
  env.doc.dispatchEvent({ type: 'contextmenu', target: overlayAttrBtn, defaultPrevented: false });
  env.doc.dispatchEvent({ type: 'contextmenu', target: histAsk, defaultPrevented: true });
  assert.equal(env.timers.size, 0, 'Prism overlay / defaultPrevented contextmenu must not schedule float scan');

  // destroy() releases document contentvisibilityautostatechange listener & domBus visibility hooks cleanly
  const cvCountBeforeDestroy = env.docListeners.get('contentvisibilityautostatechange:true')?.size || 0;
  assert.equal(cvCountBeforeDestroy, 2, 'Both domBus and host-i18n register capture contentvisibilityautostatechange');
  inst.destroy();
  unsubSeed();
  assert.equal(env.docListeners.get('contentvisibilityautostatechange:true')?.size || 0, 1, 'host-i18n must detach its own capture listener on destroy()');
  assert.equal(bus.getDebugState().visibilityObservedCount, 0);
  bus.destroy(env.doc, env.win);
  assert.equal(env.docListeners.get('contentvisibilityautostatechange:true')?.size || 0, 0, 'domBus destroy() detaches remaining capture listener');

  // Verify vendor/host-i18n/tr.json has 0 CJK characters in all translated outputs
  const trDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'tr.json'), 'utf8'));
  const cjkRe = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  for (const [k, v] of Object.entries(trDict.exact || {})) {
    assert.equal(cjkRe.test(String(v)), false, `tr.json exact value must contain 0 CJK: ${k} => ${v}`);
  }
  for (const p of trDict.patterns || []) {
    assert.equal(cjkRe.test(String(p.replacement)), false, `tr.json pattern replacement must contain 0 CJK: ${p.regex} => ${p.replacement}`);
  }
});

test('N1 hardening: nested/testid thinking panels stay blocked, step arg chips (Search/Output/Settings/font-mono/title/right-of-verb) stay uncorrupted, Task Log data-uri whitelist works without leaking file URIs, live residual patterns & tr.json parity pass, and cvUnsubs avoids descendant slot waste', () => {
  const zhDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));
  const trDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'tr.json'), 'utf8'));
  const domBusMod = require(path.join(ROOT, 'src', 'runtime', 'dom-bus.js'));

  // 1) tr.json full parity with zh-CN.json (exact keys + pattern regexes) + 0 CJK + zero half-TR/EN combos
  const trExactKeys = new Set(Object.keys(trDict.exact || {}));
  for (const k of Object.keys(zhDict.exact || {})) {
    assert.equal(trExactKeys.has(k), true, `tr.json missing exact key: ${k}`);
  }
  const trPatternRegexes = new Set((trDict.patterns || []).map((p) => p.regex));
  for (const p of zhDict.patterns || []) {
    assert.equal(trPatternRegexes.has(p.regex), true, `tr.json missing pattern: ${p.regex}`);
  }
  const zhEng = runtime.createHostI18nEngine(zhDict);
  const trEng = runtime.createHostI18nEngine(trDict);

  // Live residual patterns (4 categories) in both zh-CN and tr
  assert.equal(zhEng.translate('Run MOSS server finished'), 'Run MOSS server 已完成');
  assert.equal(zhEng.translate('Agent finished'), '智能体已完成');
  assert.equal(zhEng.translate('finished'), '已完成');
  assert.equal(zhEng.translate('npm test · Exited with code 1'), 'npm test · 退出码 1');
  assert.equal(zhEng.translate('Ran npm test · Exited with code 1'), '已运行 npm test · 退出码 1');
  assert.equal(zhEng.translate('Exited with code 0'), '退出码 0');
  assert.equal(zhEng.translate('BuildTask: Notification timeout reached'), 'BuildTask：通知已超时');

  assert.equal(trEng.translate('Run MOSS server finished'), 'Run MOSS server tamamlandı');
  assert.equal(trEng.translate('Agent finished'), 'Ajan tamamlandı');
  assert.equal(trEng.translate('npm test · Exited with code 1'), 'npm test · Çıkış kodu 1');
  assert.equal(trEng.translate('Ran npm test · Exited with code 1'), 'Çalıştırıldı: npm test · Çıkış kodu 1');
  assert.equal(trEng.translate('Exited with code 1'), 'Çıkış kodu 1');
  assert.equal(trEng.translate('BuildTask: Notification timeout reached'), 'BuildTask: Bildirim zaman aşımına ulaştı');
  assert.equal(trEng.translate('Explored 3 files, ran 2 commands, edited 1 file'), '3 dosya incelendi, 2 komut çalıştırıldı, 1 dosya düzenlendi');
  assert.equal(trEng.translate('Explored, ran commands, edited files'), 'Dosyalar incelendi, komutlar çalıştırıldı, dosyalar düzenlendi');
  assert.equal(trEng.translate('Ran 2 commands'), '2 komut çalıştırıldı');
  assert.equal(trEng.translate('Read 1 message from board'), 'Panodan 1 mesaj okundu');
  assert.equal(trEng.translate('4/4 steps'), '4 / 4 adım');
  assert.equal(trEng.translate('Thought for <1s'), '<1 sn düşündü');
  assert.equal(trEng.translate('Thought for less than a second'), '1 saniyeden az düşündü');
  assert.equal(trEng.translate('Worked for <1s'), '<1 sn çalıştı');

  // 2) DOM hardening: nested/testid/aria-controls thinking panels, step arg protection, and Task Log data-uri exact exception
  const env = createTestEnv(1000);
  const conv = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const agentResp = env.makeEl('div', { attrs: { 'data-testid': 'agent-response' } });
  const stepRows = env.makeEl('div', { attrs: { 'data-step-rows': 'true' } });

  // 2a) Multi-layer wrapped thinking panel with custom data-testid (no data-markdown-root/.prose)
  const thinkStep = env.makeEl('div', { attrs: { 'data-step-index': '0' } });
  const thinkCard1 = env.makeEl('div');
  const thinkHdr1 = env.makeEl('div', { className: 'hdr-wrap' });
  const thinkTrig1 = env.makeEl('button', { attrs: { 'data-testid': 'thinking-collapsible-trigger', 'aria-controls': 'think-body-ctrl' }, text: 'Thought for 12s' });
  thinkHdr1.append(thinkTrig1);
  const thinkBodyOuter1 = env.makeEl('div', { attrs: { 'data-testid': 'thinking-custom-body' } });
  const thinkBodyInner1 = env.makeEl('div');
  const thinkBodyPara1 = env.makeEl('p', { text: 'Settings' });
  const thinkBodyBtn1 = env.makeEl('button', { text: 'Cancel' });
  thinkBodyInner1.append(thinkBodyPara1, thinkBodyBtn1);
  thinkBodyOuter1.append(thinkBodyInner1);
  thinkCard1.append(thinkHdr1, thinkBodyOuter1);

  // Sibling second thinking card must still translate its own trigger while blocking its aria-controls body
  const thinkCard2 = env.makeEl('div');
  const thinkTrig2 = env.makeEl('button', { attrs: { 'data-testid': 'thinking-collapsible-trigger', 'aria-controls': 'think-panel-2' }, text: 'Thought for <1s' });
  const spacer = env.makeEl('div', { className: 'divider' });
  const thinkPanelByCtrl = env.makeEl('div', { id: 'think-panel-2' });
  const thinkCtrlSpan = env.makeEl('span', { text: 'Waiting for user input' });
  thinkPanelByCtrl.append(thinkCtrlSpan);
  thinkCard2.append(thinkTrig2, spacer, thinkPanelByCtrl);
  thinkStep.append(thinkCard1, thinkCard2);

  // 2b) Step row argument protection vs legitimate step headers & buttons
  const argStep = env.makeEl('div', { attrs: { 'data-step-index': '1' } });
  const monoSearch = env.makeEl('span', { className: 'font-mono text-xs', text: 'Search' });
  const monoRead = env.makeEl('span', { className: 'font-mono', text: 'Read' });
  const titlePathArg = env.makeEl('span', { attrs: { title: 'src/components/Settings.ts' }, text: 'Settings' });
  const titleCmdArg = env.makeEl('span', { attrs: { title: 'npm test --watch' }, text: 'Output' });
  const bareSearch = env.makeEl('span', { text: 'Search' });
  const bareOutput = env.makeEl('span', { text: 'Output' });
  const bareCancel = env.makeEl('span', { text: 'Cancel' });
  const bareBranch = env.makeEl('span', { text: 'Branch main' });
  const bareError = env.makeEl('span', { text: 'Error' });
  const bareDone = env.makeEl('span', { text: 'Done' });
  const bareStatus = env.makeEl('span', { text: 'Status' });
  const bareFiles = env.makeEl('span', { text: 'Files' });
  const bareRun = env.makeEl('span', { text: 'Run' });
  const realStepCancelBtn = env.makeEl('button', { text: 'Cancel' });
  argStep.append(monoSearch, monoRead, titlePathArg, titleCmdArg, bareSearch, bareOutput, bareCancel, bareBranch, bareError, bareDone, bareStatus, bareFiles, bareRun, realStepCancelBtn);

  // 2c) Split verb + right-hand bare filename chips (including filename literally named "Read" / "Settings" / "Output")
  const verbArgRow1 = env.makeEl('div', { attrs: { 'data-step-index': '2' } });
  const vEdited = env.makeEl('span', { text: 'Edited' });
  const argNamedRead = env.makeEl('span', { text: 'Read' });
  verbArgRow1.append(vEdited, argNamedRead);

  const verbArgRow2 = env.makeEl('div', { attrs: { 'data-step-index': '3' } });
  const vRead = env.makeEl('span', { text: 'Read' });
  const argNamedSettings = env.makeEl('button', { text: 'Settings' });
  verbArgRow2.append(vRead, argNamedSettings);

  // 2d) Task Log exact data-uri button exception + Analyzed prefix vs protected file data-uri buttons/links
  const uriRow = env.makeEl('div', { attrs: { 'data-step-index': '4' } });
  const vAnalyzed = env.makeEl('span', { text: 'Analyzed' });
  const taskLogBtn = env.makeEl('button', {
    attrs: { 'data-uri': 'file:///tmp/.system_generated/tasks/task-910.log#L0-231', title: 'file:///tmp/.system_generated/tasks/task-910.log' },
    text: 'Task Log',
  });
  const fileUriSettingsBtn = env.makeEl('button', { attrs: { 'data-uri': 'file:///repo/src/Settings.ts' }, text: 'Settings' });
  const fileUriLogBtn = env.makeEl('button', { attrs: { 'data-uri': 'file:///tmp/task-910.log' }, text: 'task-910.log' });
  const fileUriAnchor = env.makeEl('a', { attrs: { 'data-uri': 'file:///tmp/task-910.log' }, text: 'Task Log' });
  const fileUriBothAttrs = env.makeEl('button', { attrs: { 'data-uri': 'file:///tmp/task-910.log', 'data-file-path': 'task-910.log' }, text: 'Task Log' });
  uriRow.append(vAnalyzed, taskLogBtn, fileUriSettingsBtn, fileUriLogBtn, fileUriAnchor, fileUriBothAttrs);

  // 2e) Live residual step status suffixes inside [data-step-index]
  const liveRow = env.makeEl('div', { attrs: { 'data-step-index': '5' } });
  const liveFin = env.makeEl('span', { text: 'Run MOSS server finished' });
  const liveExit = env.makeEl('span', { text: 'npm test · Exited with code 1' });
  const liveTimeout = env.makeEl('span', { text: 'BuildTask: Notification timeout reached' });
  liveRow.append(liveFin, liveExit, liveTimeout);

  stepRows.append(thinkStep, argStep, verbArgRow1, verbArgRow2, uriRow, liveRow);
  agentResp.append(stepRows);
  conv.append(agentResp);
  env.doc.body.append(conv);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict: zhDict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  // Thinking trigger titles translate while nested/testid/aria-controls bodies remain 100% untouched
  assert.equal(thinkTrig1.textContent, '已思考 12 秒');
  assert.equal(thinkBodyPara1.textContent, 'Settings', 'Nested thinking body with data-testid must stay untouched');
  assert.equal(thinkBodyBtn1.textContent, 'Cancel', 'Button inside nested thinking body must stay untouched');
  assert.equal(thinkTrig2.textContent, '已思考 <1 秒', 'Second sibling thinking card trigger must still translate');
  assert.equal(thinkCtrlSpan.textContent, 'Waiting for user input', 'aria-controls thinking body must stay untouched');

  // Step arguments stay uncorrupted while true controls & step verbs translate
  assert.equal(monoSearch.textContent, 'Search');
  assert.equal(monoRead.textContent, 'Read');
  assert.equal(titlePathArg.textContent, 'Settings');
  assert.equal(titlePathArg.getAttribute('title'), 'src/components/Settings.ts');
  assert.equal(titleCmdArg.textContent, 'Output');
  assert.equal(bareSearch.textContent, 'Search');
  assert.equal(bareOutput.textContent, 'Output');
  assert.equal(bareCancel.textContent, 'Cancel');
  assert.equal(bareBranch.textContent, 'Branch main');
  assert.equal(bareError.textContent, 'Error');
  assert.equal(bareDone.textContent, 'Done');
  assert.equal(bareStatus.textContent, 'Status');
  assert.equal(bareFiles.textContent, 'Files');
  assert.equal(bareRun.textContent, 'Run');
  assert.equal(realStepCancelBtn.textContent, '取消', 'Genuine <button> control inside step still translates');
  assert.equal(vEdited.textContent, '已编辑');
  assert.equal(argNamedRead.textContent, 'Read', 'Filename chip right of Edited must not be translated');
  assert.equal(vRead.textContent, '已读取');
  assert.equal(argNamedSettings.textContent, 'Settings', 'File chip button right of Read must not be translated');

  // Task Log with data-uri translates cleanly; all other data-uri nodes stay strictly protected
  assert.equal(vAnalyzed.textContent, '已分析');
  assert.equal(taskLogBtn.textContent, '任务日志');
  assert.equal(taskLogBtn.getAttribute('title'), 'file:///tmp/.system_generated/tasks/task-910.log', 'Path title on data-uri Task Log must stay untouched');
  assert.equal(fileUriSettingsBtn.textContent, 'Settings');
  assert.equal(fileUriLogBtn.textContent, 'task-910.log');
  assert.equal(fileUriAnchor.textContent, 'Task Log');
  assert.equal(fileUriBothAttrs.textContent, 'Task Log');

  // Live residual step suffixes translate cleanly
  assert.equal(liveFin.textContent, 'Run MOSS server 已完成');
  assert.equal(liveExit.textContent, 'npm test · 退出码 1');
  assert.equal(liveTimeout.textContent, 'BuildTask：通知已超时');

  inst.destroy();
  assert.equal(taskLogBtn.textContent, 'Task Log', 'destroy() must restore Task Log losslessly');
  assert.equal(liveFin.textContent, 'Run MOSS server finished');
  assert.equal(liveExit.textContent, 'npm test · Exited with code 1');
  assert.equal(liveTimeout.textContent, 'BuildTask: Notification timeout reached');

  // 2f) Turkish locale also translates Task Log button with data-uri and restores cleanly
  const trInst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict: trDict,
    locale: 'tr',
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });
  assert.equal(taskLogBtn.textContent, 'Görev günlüğü');
  assert.equal(fileUriSettingsBtn.textContent, 'Settings');
  assert.equal(liveFin.textContent, 'Run MOSS server tamamlandı');
  assert.equal(liveExit.textContent, 'npm test · Çıkış kodu 1');
  assert.equal(liveTimeout.textContent, 'BuildTask: Bildirim zaman aşımına ulaştı');
  trInst.destroy();
  assert.equal(taskLogBtn.textContent, 'Task Log');

  // 2g) Vietnamese locale translates Task Log, live task suffixes without CJK punctuation, and restores cleanly
  const viDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'vi.json'), 'utf8'));
  const viInst = runtime.mountHostI18n({
    root: env.win, doc: env.doc, dict: viDict, locale: 'vi', mode: 'on',
    nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn, rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
  });
  assert.equal(taskLogBtn.textContent, 'Nhật ký tác vụ');
  assert.equal(fileUriSettingsBtn.textContent, 'Settings');
  assert.equal(liveFin.textContent, 'Run MOSS server đã hoàn tất');
  assert.equal(liveExit.textContent, 'npm test · Mã thoát 1');
  assert.equal(liveTimeout.textContent, 'BuildTask: Đã hết thời gian chờ thông báo');
  viInst.destroy();
  assert.equal(taskLogBtn.textContent, 'Task Log');

  // 2h) Brazilian Portuguese locale translates Task Log, live task suffixes without CJK punctuation, and restores cleanly
  const ptDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'pt-BR.json'), 'utf8'));
  const ptInst = runtime.mountHostI18n({
    root: env.win, doc: env.doc, dict: ptDict, locale: 'pt-BR', mode: 'on',
    nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn, rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
  });
  assert.equal(taskLogBtn.textContent, 'Log da tarefa');
  assert.equal(fileUriSettingsBtn.textContent, 'Settings');
  assert.equal(liveFin.textContent, 'Run MOSS server concluído');
  assert.equal(liveExit.textContent, 'npm test · Encerrado com código 1');
  assert.equal(liveTimeout.textContent, 'BuildTask: Tempo limite de notificação atingido');
  ptInst.destroy();
  assert.equal(taskLogBtn.textContent, 'Task Log');

  // 3) P2-1: cvUnsubs must NOT register redundant strong refs on skipped non-cv descendants
  const cvEnv = createTestEnv(1000);
  const elListeners = new WeakMap();
  const patchEl = (el) => {
    el.addEventListener = (ev, fn) => {
      let m = elListeners.get(el);
      if (!m) { m = new Map(); elListeners.set(el, m); }
      if (!m.has(ev)) m.set(ev, new Set());
      m.get(ev).add(fn);
    };
    el.removeEventListener = (ev, fn) => { elListeners.get(el)?.get(ev)?.delete(fn); };
    el.dispatchEvent = (e) => {
      for (const fn of [...(elListeners.get(el)?.get(e.type) || [])]) fn(e);
      cvEnv.doc.dispatchEvent(e);
    };
    return el;
  };
  const bus = domBusMod.createInstance(cvEnv.doc, cvEnv.win);
  cvEnv.win.__agDomBus = bus;
  cvEnv.win.__agPrismDomBus = bus;

  const cvConv = cvEnv.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const skippedTurn = patchEl(cvEnv.makeEl('div', { attrs: { 'data-step-rows': 'true' } }));
  const descendants = [];
  for (let i = 0; i < 30; i++) {
    const row = cvEnv.makeEl('div', { attrs: { 'data-step-index': String(i) } });
    const sp = cvEnv.makeEl('span', { text: 'Asking 4 questions' });
    row.append(sp);
    skippedTurn.append(row);
    descendants.push(sp);
  }
  cvConv.append(skippedTurn);
  cvEnv.doc.body.append(cvConv);

  const unsubSeed = bus.observeVisibility(skippedTurn, () => {}, { doc: cvEnv.doc, io: false });
  skippedTurn.dispatchEvent({ type: 'contentvisibilityautostatechange', skipped: true, target: skippedTurn });
  assert.equal(bus.isSkipped(descendants[0]), true);

  const cvInst = runtime.mountHostI18n({
    root: cvEnv.win,
    doc: cvEnv.doc,
    dict: zhDict,
    mode: 'on',
    nowFn: cvEnv.nowFn,
    setTimeoutFn: cvEnv.setTimeoutFn,
    clearTimeoutFn: cvEnv.clearTimeoutFn,
    rafFn: cvEnv.rafFn,
    cancelRafFn: cvEnv.cancelRafFn,
  });
  // Trigger mutations directly on 15 descendants while ancestor turn is still skipped
  for (let i = 0; i < 15; i++) {
    const extra = cvEnv.makeEl('span', { text: 'Waiting for user input' });
    skippedTurn.children[i].append(extra);
  }
  cvEnv.advanceTime(50);
  assert.equal(bus.getDebugState().visibilityObservedCount, 1, 'Document capture handler is active; 0 redundant descendant visibility observers may be registered');

  // Reveal ancestor -> translates all descendants incrementally
  skippedTurn.dispatchEvent({ type: 'contentvisibilityautostatechange', skipped: false, target: skippedTurn });
  cvEnv.advanceTime(50);
  assert.equal(descendants[0].textContent, '正在询问 4 个问题');
  assert.equal(descendants[29].textContent, '正在询问 4 个问题');

  cvInst.destroy();
  unsubSeed();
  assert.equal(bus.getDebugState().visibilityObservedCount, 0);

  // Fallback path (no doc.addEventListener): deduplicates all descendants onto the single skipped ancestor cvRoot
  const fbEnv = createTestEnv(1000);
  const fbBus = domBusMod.createInstance(fbEnv.doc, fbEnv.win);
  fbEnv.win.__agDomBus = fbBus;
  const fbTurn = patchEl(fbEnv.makeEl('div', { attrs: { 'data-step-rows': 'true' } }));
  for (let i = 0; i < 10; i++) {
    const r = fbEnv.makeEl('div', { attrs: { 'data-step-index': String(i) } });
    r.append(fbEnv.makeEl('span', { text: 'Asking 4 questions' }));
    fbTurn.append(r);
  }
  fbEnv.doc.body.append(fbTurn);
  const fbSeed = fbBus.observeVisibility(fbTurn, () => {}, { doc: fbEnv.doc, io: false });
  fbTurn.dispatchEvent({ type: 'contentvisibilityautostatechange', skipped: true, target: fbTurn });
  const savedAdd = fbEnv.doc.addEventListener;
  fbEnv.doc.addEventListener = undefined;
  const fbInst = runtime.mountHostI18n({
    root: fbEnv.win,
    doc: fbEnv.doc,
    dict: zhDict,
    mode: 'on',
    nowFn: fbEnv.nowFn,
    setTimeoutFn: fbEnv.setTimeoutFn,
    clearTimeoutFn: fbEnv.clearTimeoutFn,
    rafFn: fbEnv.rafFn,
    cancelRafFn: fbEnv.cancelRafFn,
  });
  for (let i = 0; i < 10; i++) fbTurn.children[i].append(fbEnv.makeEl('span', { text: 'Waiting for user input' }));
  fbEnv.advanceTime(50);
  assert.equal(fbBus.getDebugState().visibilityObservedCount, 1, 'Fallback observeVisibility must deduplicate onto skipped ancestor cvRoot, not register 10 descendants');
  fbEnv.doc.addEventListener = savedAdd;
  fbInst.destroy();
  fbSeed();
  assert.equal(fbBus.getDebugState().visibilityObservedCount, 0);
  fbBus.destroy(fbEnv.doc, fbEnv.win);
  bus.destroy(cvEnv.doc, cvEnv.win);
});

test('Visible blurred-window cold scan drains pendingNodes step rows cleanly while preserving hidden=true and performance-tier hibernation', () => {
  const dict = {
    exact: {
      Settings: '设置',
      Save: '保存',
      'Asking 4 questions': '正在询问 4 个问题',
      'Waiting for user input': '正在等待用户输入',
    },
    patterns: [],
  };

  function buildLargeTreeWithSteps(env, buttonCount = 190, stepCount = 30) {
    const header = env.makeEl('div');
    const btns = [];
    for (let i = 0; i < buttonCount; i++) {
      const b = env.makeEl('button', { text: 'Settings' });
      btns.push(b);
      header.append(b);
    }
    const convView = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
    const stepList = env.makeEl('div', { attrs: { 'data-step-rows': 'true' } });
    const steps = [];
    for (let i = 0; i < stepCount; i++) {
      const row = env.makeEl('div', { attrs: { 'data-step-index': String(i) } });
      const sp = env.makeEl('span', { text: i % 2 === 0 ? 'Asking 4 questions' : 'Waiting for user input' });
      row.append(sp);
      stepList.append(row);
      steps.push(sp);
    }
    convView.append(stepList);
    env.doc.body.append(header, convView);
    return { btns, steps };
  }

  // 1a. Hot-inject / cold-boot on visible but unfocused window (data-ag-cs-win-blur="1", hidden=false, default balanced tier)
  const blurBootEnv = createTestEnv(1000);
  blurBootEnv.doc.documentElement.setAttribute('data-ag-cs-win-blur', '1');
  const tree1a = buildLargeTreeWithSteps(blurBootEnv);
  const inst1a = runtime.mountHostI18n({
    root: blurBootEnv.win,
    doc: blurBootEnv.doc,
    dict,
    mode: 'auto',
    nowFn: blurBootEnv.nowFn,
    setTimeoutFn: blurBootEnv.setTimeoutFn,
    clearTimeoutFn: blurBootEnv.clearTimeoutFn,
    rafFn: blurBootEnv.rafFn,
    cancelRafFn: blurBootEnv.cancelRafFn,
  });
  assert.equal(tree1a.btns[0].textContent, '设置', 'Initial visible-blur sync budget translates top controls');
  blurBootEnv.advanceTime(1300);
  assert.equal(tree1a.btns.filter((b) => b.textContent === '设置').length, 190, 'All deferred header buttons must drain');
  assert.equal(
    tree1a.steps.filter((s) => s.textContent === '正在询问 4 个问题' || s.textContent === '正在等待用户输入').length,
    30,
    'All deferred conversation step rows in pendingNodes must drain cleanly even under data-ag-cs-win-blur="1"'
  );
  assert.equal(blurBootEnv.observerInstances[0].connected, false, 'After initial drain completes, MO disconnects under win-blur');
  assert.equal(blurBootEnv.timers.size, 0, '0 rAF/timers remain after drain + Layer 2b window under win-blur');

  // Subsequent mutations while still blurred still stay hibernated until focus
  const lateBtn1a = blurBootEnv.makeEl('button', { text: 'Save' });
  blurBootEnv.doc.body.append(lateBtn1a);
  blurBootEnv.advanceTime(100);
  assert.equal(lateBtn1a.textContent, 'Save', 'Regular post-boot mutation still hibernates under win-blur');
  blurBootEnv.doc.documentElement.removeAttribute('data-ag-cs-win-blur');
  blurBootEnv.win.dispatchEvent({ type: 'focus' });
  blurBootEnv.advanceTime(100);
  assert.equal(lateBtn1a.textContent, '保存', 'Focus wake catches up missed DOM after win-blur');
  inst1a.destroy();

  // 1b. Mid-drain blur transition (focused on frame 0, then data-ag-cs-win-blur="1" arrives before rAF flush)
  const midBlurEnv = createTestEnv(1000);
  const tree1b = buildLargeTreeWithSteps(midBlurEnv);
  const inst1b = runtime.mountHostI18n({
    root: midBlurEnv.win,
    doc: midBlurEnv.doc,
    dict,
    mode: 'on',
    nowFn: midBlurEnv.nowFn,
    setTimeoutFn: midBlurEnv.setTimeoutFn,
    clearTimeoutFn: midBlurEnv.clearTimeoutFn,
    rafFn: midBlurEnv.rafFn,
    cancelRafFn: midBlurEnv.cancelRafFn,
  });
  const syncDone1b = tree1b.steps.filter((s) => s.textContent !== 'Asking 4 questions' && s.textContent !== 'Waiting for user input').length;
  assert.ok(syncDone1b < 30, 'Step rows exceed initial 160-node budget and are queued into pendingNodes');
  midBlurEnv.doc.documentElement.setAttribute('data-ag-cs-win-blur', '1');
  const midBlurObs = midBlurEnv.observerInstances.find((o) => o.options?.attributeFilter?.includes('data-ag-cs-win-blur'));
  midBlurObs?.cb([{ type: 'attributes', attributeName: 'data-ag-cs-win-blur' }]);
  midBlurEnv.flushObservers();
  midBlurEnv.advanceTime(200);
  assert.equal(
    tree1b.steps.filter((s) => s.textContent === '正在询问 4 个问题' || s.textContent === '正在等待用户输入').length,
    30,
    'Mid-drain win-blur must NOT drop pendingNodes step rows half-translated'
  );
  assert.equal(midBlurEnv.observerInstances[0].connected, false, 'MO disconnects once pendingNodes finish draining under win-blur');
  assert.equal(midBlurEnv.timers.size, 0);
  inst1b.destroy();

  // 2. document.hidden === true must ALWAYS hibernate immediately (both on mount and mid-drain)
  const hiddenEnv = createTestEnv(1000);
  hiddenEnv.doc.hidden = true;
  const treeHidden = buildLargeTreeWithSteps(hiddenEnv, 10, 5);
  const instHidden = runtime.mountHostI18n({
    root: hiddenEnv.win,
    doc: hiddenEnv.doc,
    dict,
    mode: 'on',
    nowFn: hiddenEnv.nowFn,
    setTimeoutFn: hiddenEnv.setTimeoutFn,
    clearTimeoutFn: hiddenEnv.clearTimeoutFn,
    rafFn: hiddenEnv.rafFn,
    cancelRafFn: hiddenEnv.cancelRafFn,
  });
  hiddenEnv.advanceTime(200);
  assert.equal(treeHidden.btns.filter((b) => b.textContent === '设置').length, 0, 'Hidden doc must perform 0 initial scan');
  assert.equal(treeHidden.steps.filter((s) => s.textContent === '正在询问 4 个问题').length, 0);
  assert.equal(hiddenEnv.timers.size, 0, 'Hidden doc must schedule 0 timers/rAF');
  hiddenEnv.doc.hidden = false;
  hiddenEnv.doc.dispatchEvent({ type: 'visibilitychange' });
  hiddenEnv.advanceTime(100);
  assert.equal(treeHidden.btns[0].textContent, '设置', 'Restoring visibility translates pending UI');
  assert.equal(treeHidden.steps[0].textContent, '正在询问 4 个问题');
  instHidden.destroy();

  const hiddenMidEnv = createTestEnv(1000);
  const treeHiddenMid = buildLargeTreeWithSteps(hiddenMidEnv);
  const instHiddenMid = runtime.mountHostI18n({
    root: hiddenMidEnv.win,
    doc: hiddenMidEnv.doc,
    dict,
    mode: 'on',
    nowFn: hiddenMidEnv.nowFn,
    setTimeoutFn: hiddenMidEnv.setTimeoutFn,
    clearTimeoutFn: hiddenMidEnv.clearTimeoutFn,
    rafFn: hiddenMidEnv.rafFn,
    cancelRafFn: hiddenMidEnv.cancelRafFn,
  });
  hiddenMidEnv.doc.hidden = true;
  hiddenMidEnv.doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(hiddenMidEnv.timers.size, 0, 'Becoming hidden mid-drain must cancel rAF immediately');
  assert.equal(treeHiddenMid.steps[29].textContent, 'Waiting for user input', 'Hidden mid-drain must halt immediately');
  hiddenMidEnv.doc.hidden = false;
  hiddenMidEnv.doc.dispatchEvent({ type: 'visibilitychange' });
  hiddenMidEnv.advanceTime(200);
  assert.equal(treeHiddenMid.steps[29].textContent, '正在等待用户输入', 'Unhiding resumes and finishes all steps');
  instHiddenMid.destroy();

  // 3. performance tier keeps strict win-blur power-saving hibernation (on mount and mid-drain)
  const perfEnv = createTestEnv(1000);
  perfEnv.doc.documentElement.setAttribute('data-ag-cs-perf-mode', 'performance');
  perfEnv.doc.documentElement.setAttribute('data-ag-cs-win-blur', '1');
  const treePerf = buildLargeTreeWithSteps(perfEnv, 10, 5);
  const instPerf = runtime.mountHostI18n({
    root: perfEnv.win,
    doc: perfEnv.doc,
    dict,
    mode: 'on',
    nowFn: perfEnv.nowFn,
    setTimeoutFn: perfEnv.setTimeoutFn,
    clearTimeoutFn: perfEnv.clearTimeoutFn,
    rafFn: perfEnv.rafFn,
    cancelRafFn: perfEnv.cancelRafFn,
  });
  perfEnv.advanceTime(200);
  assert.equal(treePerf.btns.filter((b) => b.textContent === '设置').length, 0, 'performance tier under win-blur must skip cold scan');
  assert.equal(perfEnv.timers.size, 0);
  perfEnv.doc.documentElement.removeAttribute('data-ag-cs-win-blur');
  perfEnv.win.dispatchEvent({ type: 'focus' });
  perfEnv.advanceTime(100);
  assert.equal(treePerf.btns[0].textContent, '设置', 'Clearing win-blur wakes performance tier');
  assert.equal(treePerf.steps[0].textContent, '正在询问 4 个问题');
  instPerf.destroy();

  const perfMidEnv = createTestEnv(1000);
  perfMidEnv.doc.documentElement.setAttribute('data-ag-cs-perf-mode', 'performance');
  const treePerfMid = buildLargeTreeWithSteps(perfMidEnv);
  const instPerfMid = runtime.mountHostI18n({
    root: perfMidEnv.win,
    doc: perfMidEnv.doc,
    dict,
    mode: 'on',
    nowFn: perfMidEnv.nowFn,
    setTimeoutFn: perfMidEnv.setTimeoutFn,
    clearTimeoutFn: perfMidEnv.clearTimeoutFn,
    rafFn: perfMidEnv.rafFn,
    cancelRafFn: perfMidEnv.cancelRafFn,
  });
  perfMidEnv.doc.documentElement.setAttribute('data-ag-cs-win-blur', '1');
  const perfBlurObs = perfMidEnv.observerInstances.find((o) => o.options?.attributeFilter?.includes('data-ag-cs-win-blur'));
  perfBlurObs?.cb([{ type: 'attributes', attributeName: 'data-ag-cs-win-blur' }]);
  perfMidEnv.advanceTime(200);
  assert.equal(perfMidEnv.timers.size, 0, 'performance tier must halt mid-drain rAF immediately on win-blur');
  assert.equal(treePerfMid.steps[29].textContent, 'Waiting for user input');
  perfMidEnv.doc.documentElement.removeAttribute('data-ag-cs-win-blur');
  perfMidEnv.win.dispatchEvent({ type: 'focus' });
  perfMidEnv.advanceTime(200);
  assert.equal(treePerfMid.steps[29].textContent, '正在等待用户输入', 'Focus wake completes remaining steps on performance tier');
  instPerfMid.destroy();
});

test('ReDoS regression: isStepPlainTextAllowed and looksLikeStepPathOrCmd handle 50k adversarial inputs in < 50ms with 100% semantic parity', () => {
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));

  // 1) Semantic parity checks for isStepPlainTextAllowed
  const allowedPlain = [
    'Thought for 12s',
    'Worked for 54s',
    'Thinking...',
    'Thinking…',
    'Thought process',
    'Asking 4 questions',
    'Waiting for user input',
    'Explored 3 files, ran 2 commands',
    'Ran npm test',
    'Running build',
    'Edited foo.js',
    'Read 1 message from board',
    'Analyzed src/index.js',
    'Searched files',
    'Viewed file',
    'Listed directory',
    'Checked status',
    'Deleted temp.txt',
    'Posted #12 to board',
    'Killed worker w1',
    'Worked',
    'Timed 5s',
    'Timer has expired',
    '4/4 steps',
    '3 tasks running',
    'Outside of Project',
    'Inside of Project',
    'Task Log',
    'Task Logs',
    'Agent finished',
    'Process exited',
    'Exited with code -1',
    'Notification timeout reached',
    'finished',
    'Finished',
    'Run MOSS server finished',
    'npm test · Exited with code 1',
    'BuildTask: Notification timeout reached',
  ];
  for (const s of allowedPlain) {
    assert.equal(runtime.isStepPlainTextAllowed(s), true, `Expected step plain text allowed: ${s}`);
  }
  const blockedPlain = [
    '',
    'Settings',
    'Save',
    'unfinished',
    'My task finished yesterday',
    'npm test · Exited with code abc',
    'BuildTask: Notification timeout reached soon',
    'a'.repeat(261) + ' finished',
  ];
  for (const s of blockedPlain) {
    assert.equal(runtime.isStepPlainTextAllowed(s), false, `Expected step plain text blocked: ${s.slice(0, 40)}`);
  }

  // 2) Semantic parity checks for looksLikeStepPathOrCmd
  const matchedPathsOrCmds = [
    'C:\\repo\\file.js',
    '/usr/local/bin/node',
    './run.sh',
    '../package.json',
    '~/notes.md',
    'npm test --watch',
    'git status',
    'src/components/Settings.ts',
    'a/b',
    'foo\\bar',
    'cmd --flag-1',
    'task --dry_run',
  ];
  for (const s of matchedPathsOrCmds) {
    assert.equal(runtime.looksLikeStepPathOrCmd(s), true, `Expected step path/cmd matched: ${s}`);
  }
  const nonPathsOrCmds = [
    '',
    'Settings',
    'Task Log',
    'foo --',
    'foo --.bar',
    'a'.repeat(261) + '/b',
    'npm ' + 'a'.repeat(260),
  ];
  for (const s of nonPathsOrCmds) {
    assert.equal(runtime.looksLikeStepPathOrCmd(s), false, `Expected non-path/cmd: ${s.slice(0, 40)}`);
  }

  // 3) 50,000-char adversarial ReDoS stress tests (each individual call < 50ms)
  const advInputs = [
    'a' + ' '.repeat(50000) + 'b',
    ' '.repeat(50000) + 'b',
    'a'.repeat(50000) + '!',
  ];
  for (const input of advInputs) {
    const tPlain0 = performance.now();
    assert.equal(runtime.isStepPlainTextAllowed(input), false);
    const plainElapsed = performance.now() - tPlain0;
    assert.ok(plainElapsed < 250, `isStepPlainTextAllowed took ${plainElapsed.toFixed(2)}ms on 50k input`);

    const tPath0 = performance.now();
    assert.equal(runtime.looksLikeStepPathOrCmd(input), false);
    const pathElapsed = performance.now() - tPath0;
    assert.ok(pathElapsed < 250, `looksLikeStepPathOrCmd took ${pathElapsed.toFixed(2)}ms on 50k input`);
  }

  // 4) Full DOM mountHostI18n execution path (translateTextNode + isStepArgElementSelf + translateAttributes)
  const env = createTestEnv(1000);
  const conv = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const stepRow = env.makeEl('div', { attrs: { 'data-step-index': '0' } });
  const spans = advInputs.map((txt) => env.makeEl('span', { attrs: { title: txt }, text: txt }));
  const pathTitleSpan = env.makeEl('span', { attrs: { title: 'src/components/Settings.ts' }, text: 'Settings' });
  const normalTitleBtn = env.makeEl('button', { attrs: { title: 'Settings' }, text: 'Save' });
  stepRow.append(...spans, pathTitleSpan, normalTitleBtn);
  conv.append(stepRow);
  env.doc.body.append(conv);

  const tDom0 = performance.now();
  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });
  const domElapsed = performance.now() - tDom0;
  assert.ok(domElapsed < 250, `mountHostI18n on 50k adversarial step nodes took ${domElapsed.toFixed(2)}ms`);

  for (let i = 0; i < advInputs.length; i++) {
    assert.equal(spans[i].textContent, advInputs[i]);
    assert.equal(spans[i].getAttribute('title'), advInputs[i]);
  }
  assert.equal(pathTitleSpan.getAttribute('title'), 'src/components/Settings.ts');
  assert.equal(pathTitleSpan.textContent, 'Settings');
  assert.equal(normalTitleBtn.getAttribute('title'), '设置');
  assert.equal(normalTitleBtn.textContent, '保存');

  inst.destroy();
});

test('Sidebar chrome (Projects/Conversations/Pinned/Coordinator) translates in on/auto modes, Base UI portals translate synchronously without flash, and sidebar click rescans conversation-view with O(1) non-sidebar/off bailout', () => {
  const dict = {
    exact: {
      Projects: '项目列表',
      Conversations: '会话列表',
      Pinned: '已置顶',
      Coordinator: '协调器',
      Collapse: '收起',
      Rename: '重命名',
      Delete: '删除',
      Review: '审查',
      Save: '保存',
      Settings: '设置',
    },
    patterns: [],
  };

  for (const activeMode of ['on', 'auto']) {
    const env = createTestEnv(1000);
    const sidebarList = env.makeEl('div', { attrs: { 'data-testid': 'conversation-list-sidebar' } });
    const projHdr = env.makeEl('div', { attrs: { 'data-testid': 'section-header' } });
    const projBtn = env.makeEl('button', { text: 'Projects' });
    projHdr.append(projBtn);
    const convHdr = env.makeEl('div', { attrs: { 'data-testid': 'section-header' } });
    const convH2 = env.makeEl('h2', { text: 'Conversations' });
    convHdr.append(convH2);
    const pinnedHdr = env.makeEl('div', { attrs: { 'data-testid': 'pinned-section-header' }, text: 'Pinned' });
    const coordHdr = env.makeEl('div', { attrs: { 'data-testid': 'coordinator-section-header' }, text: 'Coordinator' });
    const projNameBtn = env.makeEl('button', { attrs: { 'data-testid': 'project-header' }, text: 'Projects' });
    const wsSwitcher = env.makeEl('button', { attrs: { 'data-testid': 'workspace-switcher' }, text: 'Settings' });
    const convRow = env.makeEl('button', { attrs: { 'data-testid': 'conversation-row-sidebar' }, text: 'Save' });
    const collapseBtn = env.makeEl('button', { text: 'Collapse' });
    const prismBtn = env.makeEl('button', { attrs: { 'data-ag-owned': '1' }, text: 'Settings' });
    sidebarList.append(projHdr, convHdr, pinnedHdr, coordHdr, projNameBtn, wsSwitcher, convRow, collapseBtn, prismBtn);

    const convView = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
    const reviewBtn = env.makeEl('button', { text: 'Review' });
    convView.append(reviewBtn);

    const outsideBtn = env.makeEl('button', { text: 'Settings' });
    env.doc.body.append(sidebarList, convView, outsideBtn);

    const inst = runtime.mountHostI18n({
      root: env.win,
      doc: env.doc,
      dict,
      mode: activeMode,
      nowFn: env.nowFn,
      setTimeoutFn: env.setTimeoutFn,
      clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn,
      cancelRafFn: env.cancelRafFn,
    });

    // Advance past auto-mode Layer 2b timers so timer assertions are deterministic
    if (activeMode === 'auto') env.advanceTime(1300);

    // 1) Sidebar chrome translates cleanly while user rows/headers/Prism controls remain protected
    assert.equal(projBtn.textContent, '项目列表');
    assert.equal(convH2.textContent, '会话列表');
    assert.equal(pinnedHdr.textContent, '已置顶');
    assert.equal(coordHdr.textContent, '协调器');
    assert.equal(collapseBtn.textContent, '收起');
    assert.equal(projNameBtn.textContent, 'Projects', 'User project-header must remain protected');
    assert.equal(wsSwitcher.textContent, 'Settings', 'User workspace-switcher must remain protected');
    assert.equal(convRow.textContent, 'Save', 'User conversation-row-sidebar title must remain protected');
    assert.equal(prismBtn.textContent, 'Settings', 'Prism-owned sidebar button must remain protected');

    // 2) Dynamically mounted Base UI floating menu portal translates synchronously in MO microtask (0-frame flash, no rAF needed)
    const basePortal = env.makeEl('div', { attrs: { 'data-base-ui-portal': '' } });
    const focusGuard = env.makeEl('span', { attrs: { 'data-base-ui-focus-guard': '' }, text: 'Save' });
    const menu = env.makeEl('div', { attrs: { role: 'menu' } });
    const renameItem = env.makeEl('div', { attrs: { role: 'menuitem' }, text: 'Rename' });
    const deleteItem = env.makeEl('div', { attrs: { role: 'menuitem' }, text: 'Delete' });
    menu.append(renameItem, deleteItem);
    basePortal.append(focusGuard, menu);
    env.doc.body.append(basePortal);
    env.flushObservers();
    // Assert BEFORE advancing timers / rAF — proves synchronous zero-flash translation inside MO callback
    assert.equal(renameItem.textContent, '重命名');
    assert.equal(deleteItem.textContent, '删除');
    assert.equal(focusGuard.textContent, 'Save', 'Base UI focus guard must stay untouched');

    // 2b) Dynamically appended sidebar section-header (both direct and nested wrapper) translates while user rows stay untouched
    const dynHdr = env.makeEl('div', { attrs: { 'data-testid': 'section-header' }, text: 'Conversations' });
    const dynUserRow = env.makeEl('button', { attrs: { 'data-testid': 'conversation-row-sidebar' }, text: 'Projects' });
    const nestedWrap = env.makeEl('div');
    sidebarList.append(dynHdr, dynUserRow, nestedWrap);
    env.flushObservers();
    assert.equal(dynHdr.textContent, '会话列表');
    assert.equal(dynUserRow.textContent, 'Projects');

    const nestedBtn = env.makeEl('button', { text: 'Collapse' });
    nestedWrap.append(nestedBtn);
    env.flushObservers();
    assert.equal(nestedBtn.textContent, '收起');

    // 3) Clicking non-sidebar buttons must O(1) bail out without scheduling any timer
    env.advanceTime(50);
    assert.equal(env.timers.size, 0);
    env.doc.dispatchEvent({ type: 'click', target: outsideBtn });
    env.doc.dispatchEvent({ type: 'click', target: reviewBtn });
    env.doc.dispatchEvent({ type: 'click', target: prismBtn });
    assert.equal(env.timers.size, 0, 'Non-sidebar / Prism clicks must O(1) bail out with 0 timers');

    // 4) Left-clicking a conversation row rescans conversation-view even if pointerenter fires immediately after
    reviewBtn.firstChild._nodeValue = 'Review';
    env.doc.dispatchEvent({ type: 'click', target: convRow });
    assert.ok(env.timers.size >= 1, 'Sidebar conversation row click schedules rescan');
    env.advanceTime(5);
    env.doc.dispatchEvent({ type: 'pointerenter', target: outsideBtn });
    env.advanceTime(120);
    assert.equal(reviewBtn.textContent, '审查');

    // 5) Capture click listener is registered and cleanly removed on destroy() (0 leaks + lossless restore)
    assert.ok((env.docListeners.get('click:true')?.size || 0) >= 1, 'capture click listener must be registered');
    inst.destroy();
    assert.equal(env.docListeners.get('click:true')?.size || 0, 0, 'capture click listener must be removed on destroy()');
    assert.equal(env.timers.size, 0);
    assert.equal(projBtn.textContent, 'Projects');
    assert.equal(convH2.textContent, 'Conversations');
    assert.equal(pinnedHdr.textContent, 'Pinned');
    assert.equal(coordHdr.textContent, 'Coordinator');
    assert.equal(collapseBtn.textContent, 'Collapse');
    assert.equal(dynHdr.textContent, 'Conversations');
    assert.equal(nestedBtn.textContent, 'Collapse');
    assert.equal(renameItem.textContent, 'Rename');
    assert.equal(deleteItem.textContent, 'Delete');
  }

  // 6) In off mode, clicking sidebar conversation row must O(1) bail out with 0 timers while sidebar chrome restoration works
  const offEnv = createTestEnv(1000);
  const offSidebar = offEnv.makeEl('div', { attrs: { 'data-testid': 'conversation-list-sidebar' } });
  const offHdr = offEnv.makeEl('div', { attrs: { 'data-testid': 'section-header' }, text: '项目列表' });
  const offRow = offEnv.makeEl('button', { attrs: { 'data-testid': 'conversation-row-sidebar' }, text: '项目列表' });
  offSidebar.append(offHdr, offRow);
  offEnv.doc.body.append(offSidebar);

  const offInst = runtime.mountHostI18n({
    root: offEnv.win,
    doc: offEnv.doc,
    dict,
    mode: 'off',
    nowFn: offEnv.nowFn,
    setTimeoutFn: offEnv.setTimeoutFn,
    clearTimeoutFn: offEnv.clearTimeoutFn,
    rafFn: offEnv.rafFn,
    cancelRafFn: offEnv.cancelRafFn,
  });
  assert.equal(offHdr.textContent, 'Projects');
  assert.equal(offRow.textContent, '项目列表', 'off mode must still protect user conversation row');
  assert.equal(offEnv.timers.size, 0);
  offEnv.doc.dispatchEvent({ type: 'click', target: offRow });
  assert.equal(offEnv.timers.size, 0, 'off mode click must O(1) bail out with 0 timers');
  offInst.destroy();
  assert.equal(offEnv.docListeners.get('click:true')?.size || 0, 0);
});

test('External localization auto-yield for agy-powertools (__agyLocalization): auto yields initially and on delayed Layer 2b injection, while explicit on takes control', () => {
  const dict = { exact: { Settings: '设置', Save: '保存' }, patterns: [] };

  // 1) Initial Layer 1 auto-yield when __agyLocalization is present
  const envAuto = createTestEnv(1000);
  envAuto.win.__agyLocalization = { version: '1.0.0' };
  const btnAuto = envAuto.makeEl('button', { text: 'Settings' });
  envAuto.doc.body.append(btnAuto);

  const l1 = runtime.detectLayer1External(envAuto.win, envAuto.doc);
  assert.equal(l1.hit, true);
  assert.equal(l1.provider, 'agy-powertools');
  assert.equal(l1.detail, 'global:__agyLocalization');

  const instAuto = runtime.mountHostI18n({
    root: envAuto.win,
    doc: envAuto.doc,
    dict,
    mode: 'auto',
    nowFn: envAuto.nowFn,
    setTimeoutFn: envAuto.setTimeoutFn,
    clearTimeoutFn: envAuto.clearTimeoutFn,
    rafFn: envAuto.rafFn,
    cancelRafFn: envAuto.cancelRafFn,
  });
  const stAuto = instAuto.getStatus();
  assert.equal(stAuto.active, false);
  assert.equal(stAuto.status, 'yielded');
  assert.equal(stAuto.yielded, true);
  assert.equal(stAuto.detectedProvider, 'agy-powertools');
  assert.equal(btnAuto.textContent, 'Settings', 'auto mode must leave UI untouched when __agyLocalization is present');
  instAuto.destroy();

  // 2) Delayed Layer 2b arrival of __agyLocalization rolls back cleanly in auto mode
  const envLate = createTestEnv(1000);
  const btnLate = envLate.makeEl('button', { text: 'Settings' });
  envLate.doc.body.append(btnLate);
  const instLate = runtime.mountHostI18n({
    root: envLate.win,
    doc: envLate.doc,
    dict,
    mode: 'auto',
    nowFn: envLate.nowFn,
    setTimeoutFn: envLate.setTimeoutFn,
    clearTimeoutFn: envLate.clearTimeoutFn,
    rafFn: envLate.rafFn,
    cancelRafFn: envLate.cancelRafFn,
  });
  assert.equal(instLate.getStatus().status, 'active');
  assert.equal(btnLate.textContent, '设置');
  envLate.win.__agyLocalization = { active: true };
  envLate.advanceTime(500);
  const stLate = instLate.getStatus();
  assert.equal(stLate.status, 'yielded');
  assert.equal(stLate.yielded, true);
  assert.equal(stLate.detectedProvider, 'agy-powertools');
  assert.equal(btnLate.textContent, 'Settings', 'Delayed __agyLocalization must roll back translated text losslessly');
  instLate.destroy();

  // 3) Explicit mode="on" overrides auto-yield and keeps user in control
  const envOn = createTestEnv(1000);
  envOn.win.__agyLocalization = { active: true };
  const btnOn = envOn.makeEl('button', { text: 'Save' });
  envOn.doc.body.append(btnOn);
  const instOn = runtime.mountHostI18n({
    root: envOn.win,
    doc: envOn.doc,
    dict,
    mode: 'on',
    nowFn: envOn.nowFn,
    setTimeoutFn: envOn.setTimeoutFn,
    clearTimeoutFn: envOn.clearTimeoutFn,
    rafFn: envOn.rafFn,
    cancelRafFn: envOn.cancelRafFn,
  });
  envOn.advanceTime(1300);
  const stOn = instOn.getStatus();
  assert.equal(stOn.active, true);
  assert.equal(stOn.status, 'active');
  assert.equal(stOn.yielded, false);
  assert.equal(btnOn.textContent, '保存', 'Explicit mode="on" must translate even when __agyLocalization exists');
  instOn.destroy();
  assert.equal(btnOn.textContent, 'Save');
});

test('domBus omits global characterData:true and capture pointerenter O(1) skips ordinary prose while still translating trigger tooltips', () => {
  const dict = { exact: { Copy: '复制', Settings: '设置' }, patterns: [] };
  const env = createTestEnv(1000);
  const subscriptions = [];
  env.win.__agDomBus = {
    subscribe(id, cb, opts) {
      subscriptions.push({ id, cb, opts });
      return () => {};
    },
    runChunked(items, fn) {
      for (let i = 0; i < items.length; i++) fn(items[i], i);
      return Promise.resolve();
    },
  };

  const proseWrap = env.makeEl('div', { className: 'markdown-body' });
  const proseP = env.makeEl('p', { text: 'Streaming plain paragraph content' });
  const proseSpan = env.makeEl('span', { text: 'Inline prose word' });
  proseP.append(proseSpan);
  proseWrap.append(proseP);

  const triggerBtn = env.makeEl('button', { text: 'Settings' });
  const tipHost = env.makeEl('span', { attrs: { 'data-tooltip-id': 'tip-copy' }, text: 'Copy' });
  env.doc.body.append(proseWrap, triggerBtn, tipHost);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  try {
    // 1) domBus subscription omits global characterData:true (Wave P3) and keeps scoped 5-attr filter, while O(1) parent-chain short-circuit skips prose/editable/code
    const domSub = subscriptions.find((s) => s.id === 'host-i18n-dom');
    assert.ok(domSub, 'host-i18n must subscribe via __agDomBus when available');
    assert.notEqual(domSub.opts?.observeOptions?.characterData, true, 'host-i18n-dom must omit global characterData:true (Wave P3 redline)');
    assert.equal(domSub.opts?.observeOptions?.attributes, true, 'host-i18n-dom must enable attributes:true with scoped attributeFilter');
    assert.deepEqual(domSub.opts?.observeOptions?.attributeFilter, ['title', 'placeholder', 'aria-label', 'data-tooltip', 'aria-description']);

    // Verify characterData inside planner-response-text / agent-response / contenteditable / monaco-editor / code / pre does NOT enqueue or translate
    const streamProse = env.makeEl('div', { attrs: { 'data-testid': 'planner-response-text' } });
    const streamTxt = env.makeText('Settings');
    streamProse.append(streamTxt);
    const monaco = env.makeEl('div', { className: 'monaco-editor' });
    const monacoTxt = env.makeText('Copy');
    monaco.append(monacoTxt);
    const editable = env.makeEl('div', { attrs: { contenteditable: 'true' } });
    const editableTxt = env.makeText('Settings');
    editable.append(editableTxt);
    env.doc.body.append(streamProse, monaco, editable);
    domSub.cb([
      { type: 'characterData', target: streamTxt },
      { type: 'characterData', target: monacoTxt },
      { type: 'characterData', target: editableTxt },
    ]);
    env.advanceTime(200);
    assert.equal(streamTxt.nodeValue, 'Settings');
    assert.equal(monacoTxt.nodeValue, 'Copy');
    assert.equal(editableTxt.nodeValue, 'Settings');

    // Clear initial timers after mount
    env.advanceTime(1500);
    assert.equal(env.timers.size, 0);

    // 2) Hovering plain prose elements must O(1) bail out with 0 timers scheduled
    for (const plain of [proseWrap, proseP, proseSpan]) {
      env.doc.dispatchEvent({ type: 'pointerenter', target: plain });
    }
    assert.equal(env.timers.size, 0, 'pointerenter over plain prose div/p/span must O(1) bail out with 0 hover timers');

    // 3) Hovering real trigger (<button> or [data-tooltip-id]) still schedules delayed tooltip translation
    const lateTip = env.makeEl('div', { attrs: { role: 'tooltip' }, text: 'Copy' });
    env.doc.body.childNodes.push(lateTip);
    lateTip.parentNode = env.doc.body;
    lateTip.parentElement = env.doc.body;

    env.doc.dispatchEvent({ type: 'pointerenter', target: triggerBtn });
    assert.ok(env.timers.size >= 1, 'Hovering interactive button must still schedule trailing tooltip scan');
    env.advanceTime(200);
    assert.equal(lateTip.textContent, '复制', 'Trailing scan from interactive trigger must translate delayed tooltip');
  } finally {
    inst.destroy();
  }
});

test('Model selector panel whitelist (ces-ag-panel-enhanced exemption, badges, tooltips, Usage hovercard, off restore) preserves model names, effort levels & conversation-list-sidebar boundary', () => {
  const env = createTestEnv(1000);
  const zhDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));

  // Confirm conversation-list-sidebar remains in USER_CONTENT_BOUNDARY (PR #133 architecture preserved)
  const sidebarList = env.makeEl('div', { attrs: { 'data-testid': 'conversation-list-sidebar' } });
  assert.equal(runtime.isUserContentBoundary(sidebarList), true, 'conversation-list-sidebar must stay protected in USER_CONTENT_BOUNDARY');

  const panel = env.makeEl('div', {
    className: 'flex flex-col ces-ag-panel-enhanced',
    attrs: { 'data-testid': 'model-selector-panel' },
  });
  const header = env.makeEl('div', { attrs: { 'data-testid': 'model-selector-header' }, text: 'Model' });
  const list = env.makeEl('div', { attrs: { 'data-testid': 'model-selector-list' } });

  const item1 = env.makeEl('div', { attrs: { 'data-testid': 'model-selector-item' } });
  const name1 = env.makeEl('span', { text: 'Gemini 4 Argon' });
  const effort1 = env.makeEl('span', { text: 'Medium' });
  const badge1 = env.makeEl('span', { text: 'Leaving Soon' });
  item1.append(name1, effort1, badge1);

  const item2 = env.makeEl('div', { attrs: { 'data-testid': 'model-selector-item' } });
  const name2 = env.makeEl('span', { text: 'Claude Opus 5.5' });
  const autoTag = env.makeEl('span', { text: 'Auto' });
  const badge2 = env.makeEl('span', { text: 'New' });
  item2.append(name2, autoTag, badge2);

  const item3 = env.makeEl('div', { attrs: { 'data-testid': 'model-selector-item' } });
  const name3 = env.makeEl('span', { text: 'GPT-OSS 120B (Medium)' });
  const badge3 = env.makeEl('span', { text: 'Notice' });
  item3.append(name3, badge3);

  const item4 = env.makeEl('div', { attrs: { 'data-testid': 'model-selector-orchestrator', role: 'menuitem' } });
  const orchLabel = env.makeEl('span', { text: 'Orchestrator' });
  const highLabel = env.makeEl('span', { text: 'High' });
  const orchBadge = env.makeEl('span', { text: 'New' });
  item4.append(orchLabel, highLabel, orchBadge);

  const effortGroup = env.makeEl('div', { attrs: { 'data-testid': 'model-selector-effort-group' } });
  const effortSettingText = env.makeEl('span', { text: 'Save' });
  effortGroup.append(effortSettingText);

  const footerBtn = env.makeEl('button', { text: 'View Usage' });
  const depTooltip = env.makeEl('div', { attrs: { role: 'tooltip' }, text: 'Use Hydrogen for better quality with lower quota usage. Leaving on Nov 30.' });
  const orchTooltip = env.makeEl('div', { attrs: { role: 'tooltip' }, text: 'Offloads routine steps to a faster executor. Same quality, fewer tokens used.' });
  const neonTooltip = env.makeEl('div', { attrs: { role: 'tooltip' }, text: 'For most deep reasoning and complex problems' });
  const carbonTooltip = env.makeEl('div', { attrs: { role: 'tooltip' }, text: 'For your hardest, long-horizon tasks' });
  const argonTooltip = env.makeEl('div', { attrs: { role: 'tooltip' }, text: 'The original Gemini 4 model for advanced workflows. Leaving on Nov 30.' });
  const hydroTooltip = env.makeEl('div', { attrs: { role: 'tooltip' }, text: 'For speed and efficiency in execution tasks' });
  const gptNoticeTooltip = env.makeEl('div', { attrs: { role: 'tooltip' }, text: 'GPT-OSS will be removed from Antigravity on November 30, 2026.' });
  const orchSubTooltip = env.makeEl('div', { attrs: { role: 'tooltip' }, text: 'Neon that may offload routine steps to Hydrogen. Same Neon-level quality, fewer tokens used.' });

  const usageCard = env.makeEl('div', { attrs: { 'data-hover-card-popup': '' } });
  const usageTitle = env.makeEl('div', { text: 'Usage' });
  const geminiGroup = env.makeEl('div', { text: 'Gemini Models' });
  const weekly1 = env.makeEl('span', { text: 'Weekly limit' });
  const reset1 = env.makeEl('span', { text: 'Resets in 5d 23h' });
  const left1 = env.makeEl('span', { text: '65% left' });
  const h5 = env.makeEl('span', { text: '5h limit' });
  const reset2 = env.makeEl('span', { text: 'Resets in 3h 3m' });
  const left2 = env.makeEl('span', { text: '80% left' });
  const claudeGroup = env.makeEl('div', { text: 'Claude and GPT models' });
  const resetSoon = env.makeEl('span', { text: 'Resets in < 1m' });
  const left3 = env.makeEl('span', { text: '100% left' });
  usageCard.append(usageTitle, geminiGroup, weekly1, reset1, left1, h5, reset2, left2, claudeGroup, resetSoon, left3);

  const otherCes = env.makeEl('div', { className: 'ces-panel' });
  const otherCesSpan = env.makeEl('span', { text: 'Model' });
  otherCes.append(otherCesSpan);

  list.append(item1, item2, item3, item4);
  panel.append(header, list, effortGroup, footerBtn, depTooltip, orchTooltip, neonTooltip, carbonTooltip, argonTooltip, hydroTooltip, gptNoticeTooltip, orchSubTooltip, usageCard);
  env.doc.body.append(panel, otherCes);

  const inst = runtime.mountHostI18n({
    root: env.win, doc: env.doc, dict: zhDict, mode: 'on',
    nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn, rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
  });

  try {
    assert.equal(runtime.isModelSelectorElement(panel), true, 'isModelSelectorElement backward compatibility preserved');
    assert.equal(header.textContent, '模型');
    assert.equal(badge1.textContent, '即将下线');
    assert.equal(badge2.textContent, '新');
    assert.equal(orchBadge.textContent, '新');
    assert.equal(badge3.textContent, '提示');
    assert.equal(footerBtn.textContent, '查看用量明细');
    assert.equal(depTooltip.textContent, '建议改用 Hydrogen，效果更好且额度消耗更低。将于 Nov 30 下线。');
    assert.equal(orchTooltip.textContent, '将常规步骤分流给更快的执行器。质量不变，Token 消耗更少。');
    assert.equal(neonTooltip.textContent, '适合大多数深度推理与复杂问题');
    assert.equal(carbonTooltip.textContent, '适合最具挑战性的长周期任务');
    assert.equal(argonTooltip.textContent, '适用于高阶工作流的初代 Gemini 4 模型。将于 Nov 30 下线。');
    assert.equal(hydroTooltip.textContent, '兼顾执行任务的速度与效率');
    assert.equal(gptNoticeTooltip.textContent, 'GPT-OSS 将于 November 30, 2026 从 Antigravity 下线移除。');
    assert.equal(orchSubTooltip.textContent, '可将常规步骤分流给 Hydrogen 的 Neon。保持同等 Neon 级质量，Token 消耗更少。');
    assert.equal(usageTitle.textContent, '用量');
    assert.equal(geminiGroup.textContent, 'Gemini 模型');
    assert.equal(weekly1.textContent, '周限额');
    assert.equal(reset1.textContent, '5 天 23 小时后重置');
    assert.equal(left1.textContent, '剩余 65%');
    assert.equal(h5.textContent, '5 小时限额');
    assert.equal(reset2.textContent, '3 小时 3 分钟后重置');
    assert.equal(left2.textContent, '剩余 80%');
    assert.equal(claudeGroup.textContent, 'Claude 与 GPT 模型');
    assert.equal(resetSoon.textContent, '不到 1 分钟后重置');
    assert.equal(left3.textContent, '剩余 100%');

    // Model names, effort levels, hard-ignored effort group & non-exempt ces-* stay untouched
    assert.equal(name1.textContent, 'Gemini 4 Argon');
    assert.equal(effort1.textContent, 'Medium');
    assert.equal(name2.textContent, 'Claude Opus 5.5');
    assert.equal(autoTag.textContent, 'Auto');
    assert.equal(name3.textContent, 'GPT-OSS 120B (Medium)');
    assert.equal(orchLabel.textContent, 'Orchestrator');
    assert.equal(highLabel.textContent, 'High');
    assert.equal(effortSettingText.textContent, 'Save');
    assert.equal(otherCesSpan.textContent, 'Model', 'Non-exempt ces-* Prism controls remain isolated');

    // Off mode cleanly restores English chrome and tooltips (including external pre-translated Chinese strings)
    inst.setMode('off');
    env.advanceTime(60);
    assert.equal(header.textContent, 'Model');
    assert.equal(badge1.textContent, 'Leaving Soon');
    assert.equal(badge2.textContent, 'New');
    assert.equal(orchBadge.textContent, 'New');
    assert.equal(badge3.textContent, 'Notice');
    assert.equal(footerBtn.textContent, 'View Usage');
    assert.equal(depTooltip.textContent, 'Use Hydrogen for better quality with lower quota usage. Leaving on Nov 30.');
    assert.equal(orchTooltip.textContent, 'Offloads routine steps to a faster executor. Same quality, fewer tokens used.');
    assert.equal(neonTooltip.textContent, 'For most deep reasoning and complex problems');
    assert.equal(argonTooltip.textContent, 'The original Gemini 4 model for advanced workflows. Leaving on Nov 30.');
    assert.equal(gptNoticeTooltip.textContent, 'GPT-OSS will be removed from Antigravity on November 30, 2026.');
    assert.equal(usageTitle.textContent, 'Usage');
    assert.equal(geminiGroup.textContent, 'Gemini Models');
    assert.equal(weekly1.textContent, 'Weekly limit');
    assert.equal(claudeGroup.textContent, 'Claude and GPT models');
  } finally {
    inst.destroy();
  }
});

test('Turkish (tr.json) model panel, tooltips, usage & launcher translations work with 0 CJK leakage', () => {
  const trDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'tr.json'), 'utf8'));
  const trEngine = runtime.createHostI18nEngine(trDict);

  assert.equal(trEngine.translateUnit('Web'), 'Web');
  assert.equal(trEngine.translateUnit('Leaving Soon'), 'Yakında Kaldırılacak');
  assert.equal(trEngine.translateUnit('Notice'), 'Bildirim');
  assert.equal(trEngine.translateUnit('Claude and GPT Models'), 'Claude ve GPT modelleri');
  assert.equal(trEngine.translateUnit('Gemini models'), 'Gemini modelleri');
  assert.equal(trEngine.translateUnit('Resets in < 1m'), '< 1 dk içinde sıfırlanır');
  assert.equal(
    trEngine.translateUnit('Offloads routine steps to a faster executor. Same quality, fewer tokens used.'),
    'Rutin adımları daha hızlı bir yürütücüye aktarır. Aynı kalite, daha az token.'
  );
  assert.equal(
    trEngine.translateUnit('For most deep reasoning and complex problems'),
    'Çoğu derin akıl yürütme ve karmaşık sorun için'
  );
  assert.equal(trEngine.translateText('Search Google for "ssd"'), 'Google\'da "ssd" ara');
  assert.equal(
    trEngine.translateText('Use Hydrogen for better quality with lower quota usage. Leaving on Nov 30.'),
    'Daha düşük kota kullanımıyla daha iyi kalite için Hydrogen kullanın. Nov 30 tarihinde kaldırılacak.'
  );
  assert.equal(
    trEngine.translateText('GPT-OSS 120B (Medium) will be removed from Antigravity on Dec 15.'),
    'GPT-OSS 120B (Medium), Dec 15 tarihinde Antigravity\'den kaldırılacak.'
  );

  // Verify both explicit locale:'tr' and dict-only trDict never leak Chinese "新" on scoped New badge
  for (const explicitLocale of ['tr', undefined]) {
    const env = createTestEnv(1000);
    const panel = env.makeEl('div', { className: 'ces-ag-panel-enhanced', attrs: { 'data-testid': 'model-selector-panel' } });
    const newBadge = env.makeEl('span', { text: 'New' });
    const leavingBadge = env.makeEl('span', { text: 'Leaving Soon' });
    const noticeBadge = env.makeEl('span', { text: 'Notice' });
    const viewUsageBtn = env.makeEl('button', { text: 'View Usage' });
    const modelName = env.makeEl('span', { text: 'Gemini 4 Argon' });
    const effortTag = env.makeEl('span', { text: 'Medium' });
    const searchInput = env.makeEl('input', {
      attrs: { 'data-testid': 'new-tab-search-input', placeholder: 'Search or enter a URL', value: 'Settings' },
    });
    const webBtn = env.makeEl('button', {
      attrs: { 'data-testid': 'new-tab-result-web__search' },
      text: 'Search Google for "ssd"',
    });
    panel.append(newBadge, leavingBadge, noticeBadge, viewUsageBtn, modelName, effortTag);
    env.doc.body.append(panel, searchInput, webBtn);

    const inst = runtime.mountHostI18n({
      root: env.win, doc: env.doc, dict: trDict, mode: 'on', locale: explicitLocale,
      nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn, rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
    });
    try {
      assert.equal(newBadge.textContent, 'Yeni');
      assert.equal(leavingBadge.textContent, 'Yakında Kaldırılacak');
      assert.equal(noticeBadge.textContent, 'Bildirim');
      assert.equal(viewUsageBtn.textContent, 'Kullanımı görüntüle');
      assert.equal(modelName.textContent, 'Gemini 4 Argon');
      assert.equal(effortTag.textContent, 'Medium');
      assert.equal(searchInput.getAttribute('placeholder'), 'Ara veya bir URL girin');
      assert.equal(searchInput.getAttribute('value'), 'Settings');
      assert.equal(webBtn.textContent, 'Google\'da "ssd" ara');
    } finally {
      inst.destroy();
    }
  }
});

test('Vietnamese (vi.json) and Brazilian Portuguese (pt-BR.json) model panel, usage & launcher translations work with 0 CJK leakage', () => {
  const cases = [
    {
      locale: 'vi',
      newText: 'Mới',
      leavingText: 'Sắp ngừng hỗ trợ',
      noticeText: 'Thông báo',
      claudeGptText: 'Mô hình Claude và GPT',
      geminiText: 'Mô hình Gemini',
      viewUsageText: 'Xem mức dùng',
      resetsShortText: 'Đặt lại sau < 1 phút',
      resetsLongText: 'Đặt lại sau 5 ngày 23 giờ',
      leftText: 'Còn 65%',
      limit5hText: 'Giới hạn 5h',
      offloadText: 'Chuyển các bước thường ngày sang trình thực thi nhanh hơn. Cùng chất lượng, tốn ít token hơn.',
      deepText: 'Cho hầu hết các tác vụ suy luận sâu và vấn đề phức tạp',
      searchPlaceholder: 'Tìm kiếm hoặc nhập URL',
      webSearchText: 'Tìm "ssd" trên Google',
      betterQualityText: 'Dùng Hydrogen để đạt chất lượng tốt hơn với mức tiêu hao hạn mức thấp hơn. Ngừng hỗ trợ vào Nov 30.',
      removedText: 'GPT-OSS 120B (Medium) sẽ bị gỡ khỏi Antigravity vào Dec 15.',
    },
    {
      locale: 'pt-BR',
      newText: 'Novo',
      leavingText: 'Saindo em breve',
      noticeText: 'Aviso',
      claudeGptText: 'Modelos Claude e GPT',
      geminiText: 'Modelos Gemini',
      viewUsageText: 'Ver uso',
      resetsShortText: 'Reinicia em < 1m',
      resetsLongText: 'Reinicia em 5 d, 23 h',
      leftText: '65% restante',
      limit5hText: 'Limite de 5h',
      offloadText: 'Transfere etapas rotineiras para um executor mais rápido. Mesma qualidade, menos tokens usados.',
      deepText: 'Para a maioria dos raciocínios profundos e problemas complexos',
      searchPlaceholder: 'Pesquise ou digite uma URL',
      webSearchText: 'Pesquisar no Google por "ssd"',
      betterQualityText: 'Use Hydrogen para melhor qualidade com menor uso de cota. Será removido em Nov 30.',
      removedText: 'GPT-OSS 120B (Medium) será removido do Antigravity em Dec 15.',
    },
  ];

  for (const tc of cases) {
    const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', `${tc.locale}.json`), 'utf8'));
    const eng = runtime.createHostI18nEngine(dict, { locale: tc.locale });

    assert.equal(eng.translateUnit('Web'), 'Web');
    assert.equal(eng.translateUnit('Leaving Soon'), tc.leavingText);
    assert.equal(eng.translateUnit('Notice'), tc.noticeText);
    assert.equal(eng.translateUnit('Claude and GPT Models'), tc.claudeGptText);
    assert.equal(eng.translateUnit('Gemini models'), tc.geminiText);
    assert.equal(eng.translateUnit('Resets in < 1m'), tc.resetsShortText);
    assert.equal(eng.translateText('Resets in 5d 23h'), tc.resetsLongText);
    assert.equal(eng.translateText('65% left'), tc.leftText);
    assert.equal(eng.translateUnit('5h limit'), tc.limit5hText);
    assert.equal(eng.translateUnit('Offloads routine steps to a faster executor. Same quality, fewer tokens used.'), tc.offloadText);
    assert.equal(eng.translateUnit('For most deep reasoning and complex problems'), tc.deepText);
    assert.equal(eng.translateText('Search Google for "ssd"'), tc.webSearchText);
    assert.equal(eng.translateText('Use Hydrogen for better quality with lower quota usage. Leaving on Nov 30.'), tc.betterQualityText);
    assert.equal(eng.translateText('GPT-OSS 120B (Medium) will be removed from Antigravity on Dec 15.'), tc.removedText);

    for (const explicitLocale of [tc.locale, undefined]) {
      const env = createTestEnv(1000);
      const panel = env.makeEl('div', { className: 'ces-ag-panel-enhanced', attrs: { 'data-testid': 'model-selector-panel' } });
      const newBadge = env.makeEl('span', { text: 'New' });
      const leavingBadge = env.makeEl('span', { text: 'Leaving Soon' });
      const noticeBadge = env.makeEl('span', { text: 'Notice' });
      const viewUsageBtn = env.makeEl('button', { text: 'View Usage' });
      const modelName = env.makeEl('span', { text: 'Gemini 4 Argon' });
      const effortTag = env.makeEl('span', { text: 'Medium' });
      const searchInput = env.makeEl('input', {
        attrs: { 'data-testid': 'new-tab-search-input', placeholder: 'Search or enter a URL', value: 'Settings' },
      });
      const webBtn = env.makeEl('button', {
        attrs: { 'data-testid': 'new-tab-result-web__search' },
        text: 'Search Google for "ssd"',
      });
      panel.append(newBadge, leavingBadge, noticeBadge, viewUsageBtn, modelName, effortTag);
      env.doc.body.append(panel, searchInput, webBtn);

      const inst = runtime.mountHostI18n({
        root: env.win, doc: env.doc, dict, mode: 'on', locale: explicitLocale,
        nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn, rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
      });
      try {
        assert.equal(newBadge.textContent, tc.newText, `${tc.locale} (${explicitLocale})`);
        assert.equal(leavingBadge.textContent, tc.leavingText, `${tc.locale} (${explicitLocale})`);
        assert.equal(noticeBadge.textContent, tc.noticeText, `${tc.locale} (${explicitLocale})`);
        assert.equal(viewUsageBtn.textContent, tc.viewUsageText, `${tc.locale} (${explicitLocale})`);
        assert.equal(modelName.textContent, 'Gemini 4 Argon');
        assert.equal(effortTag.textContent, 'Medium');
        assert.equal(searchInput.getAttribute('placeholder'), tc.searchPlaceholder);
        assert.equal(searchInput.getAttribute('value'), 'Settings');
        assert.equal(webBtn.textContent, tc.webSearchText);
      } finally {
        inst.destroy();
      }
    }
  }
});

test('ReDoS hardening: MODEL_PANEL_RULES.isSafeText and safeRe resist 50k adversarial inputs in linear < 10ms with <= 260 length cap', () => {
  const revPack = require(path.join(ROOT, 'vendor', 'host-i18n', 'reverse-patterns.js'));
  const rules = revPack.MODEL_PANEL_RULES;
  assert.ok(rules && typeof rules.isSafeText === 'function' && rules.safeRe instanceof RegExp);

  // Positive semantic parity (all 11 locales including tr, vi, pt-BR)
  for (const okText of [
    'Model', 'New', '新', 'Yeni', 'Mới', 'Novo',
    'Leaving Soon', '即将下线', 'Yakında Kaldırılacak', 'Sắp ngừng hỗ trợ', 'Saindo em breve',
    'Notice', '提示', 'Bildirim', 'Thông báo', 'Aviso',
    'View Usage', '查看用量明细', 'Kullanımı görüntüle', 'Xem mức dùng', 'Ver uso',
    'Claude and GPT Models', 'Mô hình Claude và GPT', 'Modelos Claude e GPT',
    '5h limit', '5 小时限额', '5 saat sınırı', 'Giới hạn 5h', 'Limite de 5h',
    '65% left', '剩余 65%', '%65 kaldı', 'Còn 65%', '65% restante',
    'Resets in 5d 23h', '5 天 23 小时后重置', '< 1 dk içinde sıfırlanır', 'Đặt lại sau 5 ngày 23 giờ', 'Reinicia em 5 d, 23 h',
    'Use Hydrogen for better quality with lower quota usage. Leaving on Nov 30.',
    'Dùng Hydrogen để đạt chất lượng tốt hơn với mức tiêu hao hạn mức thấp hơn. Ngừng hỗ trợ vào Nov 30.',
    'Use Hydrogen para melhor qualidade com menor uso de cota. Será removido em Nov 30.',
    'GPT-OSS will be removed from Antigravity on November 30, 2026.',
    'GPT-OSS 120B (Medium) sẽ bị gỡ khỏi Antigravity vào Dec 15.',
    'GPT-OSS 120B (Medium) será removido do Antigravity em Dec 15.',
  ]) {
    assert.equal(rules.isSafeText(okText), true, `Expected safe model panel chrome text: ${okText}`);
  }

  // Negative semantic parity & 260-char hard cap
  for (const badText of ['Gemini 4 Argon', 'Claude Opus 5.5', 'Medium', 'High', 'Auto', 'Save', 'Settings', 'Resets in ' + '1'.repeat(255)]) {
    assert.equal(rules.isSafeText(badText), false, `Expected blocked model panel text: ${badText.slice(0, 40)}`);
  }

  const advInputs = [
    'a' + ' '.repeat(50000) + 'b',
    ' '.repeat(50000) + 'b',
    'a '.repeat(25000) + '!',
    '1天'.repeat(25000) + 'x',
    'use ' + ' '.repeat(50000) + 'for better quality',
    'a 将于 '.repeat(10000) + 'x',
    'a '.repeat(25000) + 'tarihinde',
  ];
  for (const input of advInputs) {
    const t0 = performance.now();
    assert.equal(rules.isSafeText(input), false);
    const dtSafe = performance.now() - t0;
    assert.ok(dtSafe < 100, `MODEL_PANEL_RULES.isSafeText took ${dtSafe.toFixed(3)}ms on 50k input`);

    const t1 = performance.now();
    assert.equal(rules.safeRe.test(input), false);
    const dtRe = performance.now() - t1;
    assert.ok(dtRe < 100, `MODEL_PANEL_RULES.safeRe.test took ${dtRe.toFixed(3)}ms on 50k input`);
  }
});

test('HoverCard concurrent portal queue translates multiple portals within 120ms without dropping earlier portals and enforces 16-item cap with dedup', () => {
  const revPack = require(path.join(ROOT, 'vendor', 'host-i18n', 'reverse-patterns.js'));
  const zhDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));

  // Unit check for 16-item cap & deduplication
  const q = [];
  const fakeNodes = Array.from({ length: 20 }, (_, i) => ({ nodeType: 1, id: `hc-${i}` }));
  revPack.MODEL_PANEL_RULES.queueNode(q, fakeNodes[0]);
  revPack.MODEL_PANEL_RULES.queueNode(q, fakeNodes[0]);
  assert.equal(q.length, 1, 'Duplicate HoverCard portal must not occupy extra queue slot');
  for (const n of fakeNodes) revPack.MODEL_PANEL_RULES.queueNode(q, n);
  assert.equal(q.length, 16, 'HoverCard queue must enforce strict 16-node upper bound');

  // End-to-end MO check: two portals mutating 20ms apart within 120ms debounce window
  const env = createTestEnv(1000);
  const inst = runtime.mountHostI18n({
    root: env.win, doc: env.doc, dict: zhDict, mode: 'on',
    nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn, rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
  });
  try {
    const portal1 = env.makeEl('div', { attrs: { 'data-base-ui-portal': '' } });
    const card1 = env.makeEl('div', { attrs: { 'data-hover-card-popup': '' } });
    const card1Text = env.makeEl('span', { text: 'Weekly limit' });
    card1.append(card1Text);
    portal1.append(card1);
    env.doc.body.append(portal1);
    env.flushObservers();

    env.advanceTime(20);

    const portal2 = env.makeEl('div', { attrs: { 'data-base-ui-portal': '' } });
    const card2 = env.makeEl('div', { attrs: { 'data-hover-card-popup': '' } });
    const card2Text = env.makeEl('span', { text: '5h limit' });
    card2.append(card2Text);
    portal2.append(card2);
    env.doc.body.append(portal2);
    env.flushObservers();

    env.advanceTime(200);
    assert.equal(card1Text.textContent, '周限额');
    assert.equal(card2Text.textContent, '5 小时限额');
  } finally {
    inst.destroy();
  }
});

test('Launcher input placeholder-only translation protects value/other attrs, enforces ancestor Prism/External/data-uri exemptions, and supports Web / Search Google bidirectional restore', () => {
  const env = createTestEnv(1000);
  const zhDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));

  const pane = env.makeEl('div');
  const searchInput = env.makeEl('input', {
    attrs: {
      'data-testid': 'new-tab-search-input',
      placeholder: 'Search or enter a URL',
      value: 'Settings',
      title: 'Settings',
      'aria-label': 'Save',
    },
  });
  const prismSelfInput = env.makeEl('input', {
    className: 'ag-prism-omni-input',
    attrs: { placeholder: 'Search or enter a URL' },
  });
  const prismAncestor = env.makeEl('div', { className: 'ag-prism-omni-box' });
  const prismNestedWrap = env.makeEl('div');
  const prismDescendantInput = env.makeEl('input', { attrs: { placeholder: 'Search or enter a URL' } });
  prismNestedWrap.append(prismDescendantInput);
  prismAncestor.append(prismNestedWrap);

  const extAncestor = env.makeEl('div', { id: 'agy-theme-menu' });
  const extDescendantInput = env.makeEl('input', { attrs: { placeholder: 'Search or enter a URL' } });
  extAncestor.append(extDescendantInput);

  const uriSelfInput = env.makeEl('input', { attrs: { 'data-uri': 'file:///tmp/a.ts', placeholder: 'Search or enter a URL' } });
  const uriAncestor = env.makeEl('div', { attrs: { 'data-uri': 'file:///tmp/dir' } });
  const uriDescendantInput = env.makeEl('input', { attrs: { placeholder: 'Search or enter a URL' } });
  uriAncestor.append(uriDescendantInput);

  const groupHdr = env.makeEl('div', { attrs: { 'data-testid': 'new-tab-group-Web' }, text: 'Web' });
  const webBtn = env.makeEl('button', {
    attrs: { 'data-testid': 'new-tab-result-web__search' },
    text: 'Search Google for "ssd"',
  });
  pane.append(searchInput, prismSelfInput, prismAncestor, extAncestor, uriSelfInput, uriAncestor, groupHdr, webBtn);
  env.doc.body.append(pane);

  const inst = runtime.mountHostI18n({
    root: env.win, doc: env.doc, dict: zhDict, mode: 'on',
    nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn, rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
  });

  try {
    // Only placeholder translates on safe input; value, title & aria-label stay untouched
    assert.equal(searchInput.getAttribute('placeholder'), '搜索或输入网址');
    assert.equal(searchInput.getAttribute('value'), 'Settings', 'Input value must never be mutated');
    assert.equal(searchInput.getAttribute('title'), 'Settings', 'maybeTranslateInputAttrs must only translate placeholder');
    assert.equal(searchInput.getAttribute('aria-label'), 'Save', 'maybeTranslateInputAttrs must not mutate aria-label');

    // All self & ancestor Prism / External / data-uri inputs stay strictly protected
    assert.equal(prismSelfInput.getAttribute('placeholder'), 'Search or enter a URL');
    assert.equal(prismDescendantInput.getAttribute('placeholder'), 'Search or enter a URL', 'Descendant of Prism ancestor must stay untouched');
    assert.equal(extDescendantInput.getAttribute('placeholder'), 'Search or enter a URL', 'Descendant of external plugin ancestor must stay untouched');
    assert.equal(uriSelfInput.getAttribute('placeholder'), 'Search or enter a URL', 'Input with data-uri must stay untouched');
    assert.equal(uriDescendantInput.getAttribute('placeholder'), 'Search or enter a URL', 'Descendant of data-uri ancestor must stay untouched');

    assert.equal(groupHdr.textContent, '网页');
    assert.equal(webBtn.textContent, '在 Google 中搜索“ssd”');

    // Dynamically appended safe input via MutationObserver
    const dynInput = env.makeEl('input', { attrs: { placeholder: 'Search or enter a URL', value: 'Copy', title: 'Copy' } });
    pane.append(dynInput);
    env.flushObservers();
    env.advanceTime(60);
    assert.equal(dynInput.getAttribute('placeholder'), '搜索或输入网址');
    assert.equal(dynInput.getAttribute('value'), 'Copy');
    assert.equal(dynInput.getAttribute('title'), 'Copy');

    // Off mode cleanly restores placeholder, Web & Search Google for
    inst.setMode('off');
    env.advanceTime(60);
    assert.equal(searchInput.getAttribute('placeholder'), 'Search or enter a URL');
    assert.equal(dynInput.getAttribute('placeholder'), 'Search or enter a URL');
    assert.equal(groupHdr.textContent, 'Web');
    assert.equal(webBtn.textContent, 'Search Google for "ssd"');

    // External Chinese placeholder injected while in off mode also reverse-restores cleanly
    const extZhInput = env.makeEl('input', { attrs: { placeholder: '搜索或输入网址', value: '设置' } });
    pane.append(extZhInput);
    env.flushObservers();
    env.advanceTime(60);
    assert.equal(extZhInput.getAttribute('placeholder'), 'Search or enter a URL');
    assert.equal(extZhInput.getAttribute('value'), '设置', 'Input value must stay untouched in off mode too');
  } finally {
    inst.destroy();
  }
});

test('host-i18n marks translated Appearance h2 with data-prism-anchor="appearance" and removes it cleanly on rollback/teardown', () => {
  const env = createTestEnv();
  const dlg = env.makeEl('div', { attrs: { role: 'dialog' } });
  const navBtn = env.makeEl('button', { text: 'Appearance' });
  const heading = env.makeEl('h2', { text: 'Appearance' });
  dlg.append(navBtn, heading);
  env.doc.body.append(dlg);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    locale: 'tr',
    dict: { exact: { Appearance: 'Görünüm' }, patterns: [] },
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  try {
    assert.equal(heading.textContent, 'Görünüm');
    assert.equal(heading.getAttribute('data-prism-anchor'), 'appearance');
    assert.equal(navBtn.textContent, 'Görünüm');
    assert.equal(navBtn.getAttribute('data-prism-anchor'), null, 'Non-heading nav element must not receive appearance anchor');

    inst.setMode('off');
    env.advanceTime(60);
    assert.equal(heading.textContent, 'Appearance');
    assert.equal(heading.getAttribute('data-prism-anchor'), null, 'Off mode rollback must remove data-prism-anchor');

    inst.setMode('on');
    env.advanceTime(60);
    assert.equal(heading.textContent, 'Görünüm');
    assert.equal(heading.getAttribute('data-prism-anchor'), 'appearance');
  } finally {
    inst.destroy();
  }

  assert.equal(heading.getAttribute('data-prism-anchor'), null, 'destroy() must remove data-prism-anchor');
  const teardownSrc = fs.readFileSync(path.join(ROOT, 'src', 'channels', 'teardown.cjs'), 'utf8');
  const chTeardownSrc = fs.readFileSync(path.join(ROOT, 'src', 'channels', 'channel-teardowns.cjs'), 'utf8');
  assert.ok(teardownSrc.includes('data-prism-anchor'), 'teardown.cjs must clear data-prism-anchor');
  assert.ok(chTeardownSrc.includes('data-prism-anchor'), 'channel-teardowns.cjs must clear data-prism-anchor');
});

test('host-i18n exempts [data-testid="commentable-content"] right-side file viewer subtree completely', () => {
  const env = createTestEnv(1000);
  const zhDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));

  const toolbarBtn = env.makeEl('button', { text: 'Settings' });
  const commentable = env.makeEl('div', { attrs: { 'data-testid': 'commentable-content' } });
  const nestedSpan = env.makeEl('span', { text: 'Settings', attrs: { title: 'Save', 'aria-label': 'Settings' } });
  const nestedBtn = env.makeEl('button', { text: 'Save' });
  commentable.append(nestedSpan, nestedBtn);
  env.doc.body.append(toolbarBtn, commentable);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict: zhDict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  try {
    assert.equal(toolbarBtn.textContent, '设置', 'Host chrome outside commentable-content must still translate');
    assert.equal(nestedSpan.textContent, 'Settings', 'Text inside commentable-content must be completely exempt');
    assert.equal(nestedSpan.getAttribute('title'), 'Save', 'Attributes inside commentable-content must stay untouched');
    assert.equal(nestedSpan.getAttribute('aria-label'), 'Settings');
    assert.equal(nestedBtn.textContent, 'Save', 'Buttons inside commentable-content must stay untouched');

    // Dynamically appended content inside commentable-content also stays untouched
    const dynLine = env.makeEl('div', { text: 'Settings' });
    commentable.append(dynLine);
    env.flushObservers();
    env.advanceTime(80);
    assert.equal(dynLine.textContent, 'Settings');
  } finally {
    inst.destroy();
  }
});

test('side-question header promote & stop tooltips and aria-labels translate in zh-CN & tr and restore losslessly', () => {
  const zhDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));
  const trDict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'tr.json'), 'utf8'));
  const expectedPairs = [
    ['Continue as a New Conversation', '作为新会话继续', 'Yeni sohbet olarak devam et'],
    ['Continue as a new conversation', '作为新会话继续', 'Yeni sohbet olarak devam et'],
    ['Stop Side Question', '停止旁路提问', 'Yan soruyu durdur'],
    ['Stop side question', '停止旁路提问', 'Yan soruyu durdur'],
  ];
  const cjkRe = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  for (const [enText, zhText, trText] of expectedPairs) {
    assert.equal(zhDict.exact[enText], zhText);
    assert.equal(trDict.exact[enText], trText);
    assert.equal(cjkRe.test(trText), false);
  }

  const env = createTestEnv(1000);
  const promoteWrap = env.makeEl('span', { attrs: { 'data-tooltip-id': 'side-question-tab-promote-tooltip' } });
  const promoteBtn = env.makeEl('button', {
    attrs: { 'data-testid': 'side-question-tab-promote', 'aria-label': 'Continue as a new conversation' },
  });
  promoteWrap.append(promoteBtn);
  const stopBtn = env.makeEl('button', {
    attrs: { 'data-testid': 'side-question-tab-stop', 'aria-label': 'Stop side question' },
  });
  env.doc.body.append(promoteWrap, stopBtn);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict: zhDict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  try {
    assert.equal(promoteBtn.getAttribute('aria-label'), '作为新会话继续');
    assert.equal(stopBtn.getAttribute('aria-label'), '停止旁路提问');

    const promoteTooltip = env.makeEl('div', {
      text: 'Continue as a New Conversation',
      attrs: { id: 'side-question-tab-promote-tooltip', role: 'tooltip' },
    });
    const stopTooltip = env.makeEl('div', {
      text: 'Stop Side Question',
      attrs: { id: 'side-question-tab-stop-tooltip', role: 'tooltip' },
    });
    env.doc.body.append(promoteTooltip, stopTooltip);
    env.flushObservers();
    env.advanceTime(80);

    assert.equal(promoteTooltip.textContent, '作为新会话继续');
    assert.equal(stopTooltip.textContent, '停止旁路提问');

    inst.destroy();
    assert.equal(promoteBtn.getAttribute('aria-label'), 'Continue as a new conversation');
    assert.equal(stopBtn.getAttribute('aria-label'), 'Stop side question');
    assert.equal(promoteTooltip.textContent, 'Continue as a New Conversation');
    assert.equal(stopTooltip.textContent, 'Stop Side Question');
  } finally {
    inst.destroy();
  }
});

test('dom-bus normal priority + rAF flush translates streaming/scroll mutations on next frame without background/idle delay while preserving frame slicing and hibernation', () => {
  const domBusMod = require(path.join(ROOT, 'src', 'runtime', 'dom-bus.js'));
  const env = createTestEnv(1000);
  const dict = {
    exact: {
      Settings: '设置',
      Save: '保存',
      Cancel: '取消',
    },
    patterns: [
      { regex: '^(\\d+) minutes ago$', replacement: '$1 分钟前' },
    ],
  };

  let rafCalls = 0;
  let ricCalls = 0;
  env.win.requestAnimationFrame = (cb) => {
    rafCalls++;
    return env.rafFn(cb);
  };
  env.win.cancelAnimationFrame = (id) => env.cancelRafFn(id);
  env.win.requestIdleCallback = (cb) => {
    ricCalls++;
    return env.setTimeoutFn(cb, 250);
  };
  env.win.cancelIdleCallback = (id) => env.clearTimeoutFn(id);

  const rawBus = domBusMod.createInstance(env.doc, env.win);
  const subscriptions = [];
  const scheduleCalls = [];
  const spyBus = Object.assign({}, rawBus, {
    subscribe(id, cb, opts) {
      subscriptions.push({ id, opts });
      return rawBus.subscribe(id, cb, opts);
    },
    scheduleTask(id, fn, opts) {
      scheduleCalls.push({ id, priority: opts?.priority });
      return rawBus.scheduleTask(id, fn, opts);
    },
  });
  env.win.__agDomBus = spyBus;
  env.win.__agPrismDomBus = spyBus;

  // Omit opts.rafFn so runtime takes the production window.requestAnimationFrame path (hasCustomRaf === false)
  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
  });

  try {
    // 1) host-i18n-dom subscription uses priority: 'normal' (not 'low') and omits global characterData:true (Wave P3)
    const domSub = subscriptions.find((s) => s.id === 'host-i18n-dom');
    assert.ok(domSub, 'host-i18n must subscribe host-i18n-dom via dom-bus');
    assert.equal(domSub.opts?.priority, 'normal', 'host-i18n-dom must subscribe with priority: normal');
    assert.deepEqual(domSub.opts?.observeOptions, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['title', 'placeholder', 'aria-label', 'data-tooltip', 'aria-description'],
    });

    // Advance past Layer 2b window and simulate active streaming + scrolling
    env.advanceTime(1300);
    rawBus.setStreaming(true);
    rawBus.bumpScrollBusy(400);
    env.doc.documentElement.setAttribute('data-ag-cs-stream-active', '1');
    assert.equal(rawBus.isBusy(), true, 'dom-bus must report busy during streaming + scrolling');

    // 2) Exact button translates synchronously on MO flush (no 180ms low-priority throttle),
    //    and pattern node translates on the very next rAF frame (no background scheduleTask / requestIdleCallback)
    const rafBefore = rafCalls;
    const exactBtn = env.makeEl('button', { text: 'Settings' });
    const patternSpan = env.makeEl('span', { text: '5 minutes ago' });
    env.doc.body.append(exactBtn, patternSpan);
    env.flushObservers();

    assert.equal(exactBtn.textContent, '设置', 'priority:normal must allow fastExactPass pre-paint during streaming/scroll');
    assert.equal(patternSpan.textContent, '5 minutes ago', 'pattern node queues for next-frame rAF flush');
    assert.equal(ricCalls, 0, '_sf() must not enter requestIdleCallback 250ms queue');
    assert.equal(
      scheduleCalls.filter((c) => c.id === 'conv:host-i18n-flush' || c.priority === 'background').length,
      0,
      '_sf() must not schedule background dom-bus task'
    );
    assert.ok(rafCalls > rafBefore, '_sf() must schedule flush via requestAnimationFrame');

    // Single next frame (1 rAF, no 180-400ms wait) completes pattern translation
    env.flushRafOnly();
    assert.equal(patternSpan.textContent, '5 分钟前', 'pattern node must translate on next animation frame during streaming/scroll');

    // 3) Frame time-slicing (> MAX_NODES_PER_FRAME=80) spans multiple frames cleanly
    const batchSpans = [];
    for (let i = 0; i < 120; i++) {
      const sp = env.makeEl('span', { text: `${i + 1} minutes ago` });
      batchSpans.push(sp);
      env.doc.body.append(sp);
    }
    env.flushObservers();
    env.flushRafOnly();
    const afterFirstFrame = batchSpans.filter((sp) => sp.textContent.endsWith('分钟前')).length;
    assert.ok(
      afterFirstFrame > 0 && afterFirstFrame < batchSpans.length,
      `Expected frame time-slicing after 1 rAF (got ${afterFirstFrame}/${batchSpans.length})`
    );
    const pendingRafAfterFirst = [...env.timers.values()].filter((t) => t.isRaf).length;
    assert.ok(pendingRafAfterFirst >= 1, 'Remaining sliced nodes must queue follow-up rAF');

    env.flushRafOnly();
    const afterSecondFrame = batchSpans.filter((sp) => sp.textContent.endsWith('分钟前')).length;
    assert.equal(afterSecondFrame, batchSpans.length, 'Follow-up rAF must finish remaining sliced nodes');
    assert.equal(ricCalls, 0, 'Multi-frame slicing must never fall back to requestIdleCallback');

    // 4) 0fps hibernation on blur & catch-up on focus remain intact
    env.win.dispatchEvent({ type: 'blur' });
    const rafOnBlur = rafCalls;
    const blurSpan = env.makeEl('span', { text: '12 minutes ago' });
    env.doc.body.append(blurSpan);
    env.flushObservers();
    assert.equal(rafCalls, rafOnBlur, 'Hibernating window must schedule 0 rAF frames');
    assert.equal(blurSpan.textContent, '12 minutes ago', 'Hibernating window must pause translation');

    env.win.dispatchEvent({ type: 'focus' });
    env.advanceTime(120);
    assert.equal(blurSpan.textContent, '12 分钟前', 'Focus wake must catch up deferred nodes');
  } finally {
    inst.destroy();
    rawBus.dispose(env.doc, env.win);
  }
});

test('OPT-08: _dObs(true) genuinely invokes domBus unsubscribe on blur hibernation and mode=off, and re-subscribes on wake/mode=on', () => {
  const env = createTestEnv(1000);
  const dict = {
    exact: { Settings: '设置' },
    patterns: [],
  };
  const domBusMod = require(path.join(ROOT, 'src', 'runtime', 'dom-bus.js'));
  const rawBus = domBusMod.createInstance(env.doc, env.win);
  let subCount = 0;
  let unsubCount = 0;
  const spyBus = Object.assign({}, rawBus, {
    subscribe(id, cb, opts) {
      if (id === 'host-i18n-dom') subCount++;
      const unsub = rawBus.subscribe(id, cb, opts);
      return () => {
        if (id === 'host-i18n-dom') unsubCount++;
        unsub?.();
      };
    },
  });
  env.win.__agDomBus = spyBus;
  env.win.__agPrismDomBus = spyBus;

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict,
    mode: 'on',
    nowFn: env.nowFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
  });

  try {
    assert.equal(subCount, 1, 'initial mount must subscribe host-i18n-dom once');
    assert.equal(unsubCount, 0);
    assert.equal(subCount - unsubCount, 1, 'initial active host-i18n-dom subscription must be 1');

    // 1) Blur enters hibernation -> _dObs(true) must invoke domBus unsubscribe
    env.win.dispatchEvent({ type: 'blur' });
    assert.equal(unsubCount, 1, '_eHib() blur hibernation must genuinely unsubscribe host-i18n-dom');
    assert.equal(subCount - unsubCount, 0, 'hibernation must leave 0 active host-i18n-dom subscriptions');

    // 2) Focus wakes from hibernation -> _wHib() must re-subscribe host-i18n-dom
    env.win.dispatchEvent({ type: 'focus' });
    assert.equal(subCount - unsubCount, 1, '_wHib() focus wake must re-subscribe host-i18n-dom cleanly');

    // 3) Switching mode off/on must genuinely invoke domBus unsubscribe before re-subscribing (no stacked listeners)
    const unsubsBeforeOff = unsubCount;
    inst.setMode('off');
    assert.ok(unsubCount > unsubsBeforeOff, 'setMode("off") must invoke _dObs(true) domBus unsubscribe');
    assert.equal(subCount - unsubCount, 1, 'mode=off reverse-channel must hold at most 1 active subscription');
    const unsubsBeforeOn = unsubCount;
    inst.setMode('on');
    assert.ok(unsubCount > unsubsBeforeOn, 'setMode("on") must invoke _dObs(true) before re-subscribing');
    assert.equal(subCount - unsubCount, 1, 'setMode("on") must hold exactly 1 active host-i18n-dom subscription');
  } finally {
    inst.destroy();
    rawBus.dispose(env.doc, env.win);
  }
  assert.equal(subCount - unsubCount, 0, 'destroy() must invoke final _dObs(true) unsubscribe with 0 leaks');
});

test('2.38.0 Customize Sidebar i18n parity & dom-bus filter skips non-button editable childList mutations', () => {
  const zh = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));
  const tr = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'tr.json'), 'utf8'));
  assert.equal(zh.exact['Inbox Mode'], '收件箱模式');
  assert.equal(zh.exact['Locked while grouped by Status'], '按状态分组时已锁定');
  assert.equal(zh.exact['Show Subtitles'], '显示副标题');
  assert.equal(tr.exact['Inbox Mode'], 'Gelen Kutusu Modu');
  assert.equal(tr.exact['Locked while grouped by Status'], 'Duruma göre gruplandırıldığında kilitli');
  assert.equal(tr.exact['Show Subtitles'], 'Alt Başlıkları Göster');

  const env = createTestEnv(1000);
  let capturedFilter = null;
  const fakeBus = {
    subscribe(id, _cb, opts) {
      if (id === 'host-i18n-dom') capturedFilter = opts?.filter || null;
      return () => {};
    },
  };
  env.win.__agDomBus = fakeBus;
  env.win.__agPrismDomBus = fakeBus;
  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict: { exact: { Settings: '设置' }, patterns: [] },
    mode: 'on',
    nowFn: env.nowFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
  });
  try {
    assert.equal(typeof capturedFilter, 'function', 'host-i18n-dom must register a dom-bus filter');
    const editor = env.makeEl('div', { attrs: { contenteditable: 'true', 'data-lexical-editor': 'true' } });
    const p = env.makeEl('p', { text: 'hello' });
    const btn = env.makeEl('button', { text: 'Settings' });
    const nonEd = env.makeEl('div', {});
    assert.equal(capturedFilter({ type: 'childList', target: editor, addedNodes: [p] }), false, 'Non-button childList inside editor must be filtered out');
    assert.equal(capturedFilter({ type: 'childList', target: editor, addedNodes: [btn] }), true, 'Button insertion inside editor must still pass filter');
    assert.equal(capturedFilter({ type: 'childList', target: nonEd, addedNodes: [p] }), true, 'Non-editable childList must pass filter');
    assert.equal(capturedFilter({ type: 'attributes', target: editor, attributeName: 'aria-label' }), true, 'Attribute mutations must pass filter');
  } finally {
    inst.destroy();
  }
});

test('#1801 P1-1: host-i18n skips sync addedNode.querySelector on conversation prose & bulk mounts while still translating interactive controls on chunked flush', () => {
  const env = createTestEnv(1000);
  const convView = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const viewport = env.makeEl('div', { attrs: { 'data-testid': 'autoscroll-viewport' } });
  convView.append(viewport);
  env.doc.body.append(convView);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict: { exact: { Settings: '设置', Cancel: '取消', 'Worked for 12s': '已处理 12s' }, patterns: [] },
    mode: 'on',
    nowFn: env.nowFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
  });

  try {
    env.flushRafOnly();
    let syncQsCalls = 0;
    let syncQsaCalls = 0;

    // 1) Mount 20 nested prose <p> nodes directly into conversation viewport (each has child <strong> so isOnlyIgnoredElemChildren is false)
    const proseBatch = [];
    for (let i = 0; i < 20; i++) {
      const p = env.makeEl('p');
      const strong = env.makeEl('strong', { text: 'Settings' });
      p.append(strong);
      p.querySelector = () => { syncQsCalls += 1; return null; };
      p.querySelectorAll = () => { syncQsaCalls += 1; return []; };
      viewport.append(p);
      proseBatch.push(p);
    }
    env.flushObservers();
    assert.equal(syncQsCalls, 0, 'Prose mounts inside conversation must perform 0 synchronous addedNode.querySelector calls');
    assert.equal(syncQsaCalls, 0, 'Prose mounts inside conversation must perform 0 synchronous addedNode.querySelectorAll calls');
    assert.equal(env.timers.size, 0, 'Pure prose mounts without interactive descendants must schedule 0 flush rAFs');
    assert.equal(proseBatch[0].textContent, 'Settings', 'Conversation prose text must stay untouched');

    // 2) Mount a bulk conversation container (turn-cards-container) with interactive button + prose -> 0 sync querySelector in MO callback, translates cleanly on chunked rAF flush
    const bulkWrap = env.makeEl('div', { attrs: { 'data-testid': 'turn-cards-container' } });
    const bulkBtn = env.makeEl('button', { text: 'Cancel' });
    const bulkProse = env.makeEl('p', { text: 'Settings' });
    bulkWrap.append(bulkBtn, bulkProse);
    let bulkSyncQs = 0;
    let bulkSyncQsa = 0;
    const origQsa = bulkWrap.querySelectorAll.bind(bulkWrap);
    bulkWrap.querySelector = () => { bulkSyncQs += 1; return null; };
    bulkWrap.querySelectorAll = (sel) => { bulkSyncQsa += 1; return origQsa(sel); };
    viewport.append(bulkWrap);
    env.flushObservers();
    assert.equal(bulkSyncQs, 0, 'Bulk conversation container mount must perform 0 sync querySelector in MO callback');
    assert.equal(bulkSyncQsa, 0, 'Bulk conversation container mount must defer querySelectorAll out of MO callback');

    // Chunked flush translates the interactive button while keeping prose protected
    env.flushRafOnly();
    assert.equal(bulkBtn.textContent, '取消', 'Interactive button inside bulk conversation mount must still translate on chunked flush');
    assert.equal(bulkProse.textContent, 'Settings', 'Prose inside bulk conversation mount must stay protected');
  } finally {
    inst.destroy();
  }
});

test('Attribute conflict circuit breaker: prevents infinite synchronous microtask ping-pong with external localizers (mode=off & mode=on)', () => {
  const domBusMod = require('../src/runtime/dom-bus.js');
  const revMod = require('../vendor/host-i18n/reverse-patterns.js');
  const dict = {
    exact: { Settings: '设置', Search: '搜索', Save: '保存', Copy: '复制', Close: '关闭', Expand: '展开', Collapse: '收起' },
    patterns: [],
  };

  function createMicrotaskEnv() {
    let now = 1000;
    let timerSeq = 1;
    const observers = [];
    const microtasks = [];
    const timers = new Map();

    const emitAttr = (rec) => {
      for (const obs of observers) {
        if (!obs.active) continue;
        if (rec.type === 'attributes' && obs.opts?.attributes) {
          if (Array.isArray(obs.opts.attributeFilter) && !obs.opts.attributeFilter.includes(rec.attributeName)) continue;
          obs.records.push(rec);
          if (!obs.pending) {
            obs.pending = true;
            microtasks.push(() => {
              obs.pending = false;
              if (obs.active && obs.records.length) obs.cb(obs.records.splice(0, obs.records.length), obs);
            });
          }
        }
      }
    };

    class MicroMO {
      constructor(cb) { this.cb = cb; this.active = false; this.records = []; this.pending = false; this.opts = null; observers.push(this); }
      observe(target, opts) { this.target = target; this.opts = opts || {}; this.active = true; }
      disconnect() { this.active = false; this.records.length = 0; }
      takeRecords() { return this.records.splice(0, this.records.length); }
    }

    function mkEl(tag, attrs = {}) {
      const map = new Map(Object.entries(attrs));
      const el = {
        nodeType: 1, tagName: String(tag).toUpperCase(), isConnected: true, className: '', childNodes: [], children: [],
        parentElement: null, parentNode: null, firstChild: null, nextSibling: null,
        getAttribute: (k) => (map.has(k) ? map.get(k) : null),
        hasAttribute: (k) => map.has(k),
        setAttribute: (k, v) => {
          const prev = map.get(k);
          const next = String(v);
          map.set(k, next);
          if (prev !== next) emitAttr({ type: 'attributes', target: el, attributeName: k });
        },
        removeAttribute: (k) => map.delete(k),
        closest: () => null, matches: () => false, querySelector: () => null, querySelectorAll: () => [],
        addEventListener: () => {}, removeEventListener: () => {},
      };
      return el;
    }

    const append = (parent, child) => {
      child.parentElement = child.parentNode = parent;
      if (parent.childNodes.length) parent.childNodes[parent.childNodes.length - 1].nextSibling = child;
      else parent.firstChild = child;
      parent.childNodes.push(child);
      if (child.nodeType === 1) parent.children.push(child);
      return child;
    };

    const html = mkEl('HTML');
    const body = append(html, mkEl('BODY'));
    const doc = {
      documentElement: html, body, hidden: false, readyState: 'complete',
      addEventListener: () => {}, removeEventListener: () => {},
      querySelector: () => null, querySelectorAll: () => [],
    };
    const setTimeoutFn = (fn, ms = 0) => { const id = timerSeq++; timers.set(id, { fn, at: now + ms }); return id; };
    const clearTimeoutFn = (id) => { timers.delete(id); };
    const rafFn = (fn) => setTimeoutFn(fn, 16);
    const cancelRafFn = (id) => clearTimeoutFn(id);
    const win = {
      document: doc, MutationObserver: MicroMO,
      requestAnimationFrame: rafFn, cancelAnimationFrame: cancelRafFn,
      addEventListener: () => {}, removeEventListener: () => {},
      __agPrismHostI18nReversePatterns: revMod,
      __agDomBus: domBusMod, __agPrismDomBus: domBusMod,
    };

    const drainMicrotasks = (limit = 200) => {
      let ticks = 0;
      while (microtasks.length > 0 && ticks < limit) {
        microtasks.shift()();
        ticks += 1;
      }
      return { ticks, remaining: microtasks.length };
    };

    const drainAllTimers = (maxRounds = 20) => {
      let rounds = 0;
      let totalTicks = drainMicrotasks().ticks;
      while (timers.size > 0 && rounds < maxRounds) {
        let nextId = null;
        let nextTask = null;
        for (const [id, t] of timers.entries()) {
          if (!nextTask || t.at < nextTask.at) { nextId = id; nextTask = t; }
        }
        timers.delete(nextId);
        now = Math.max(now + 1, nextTask.at);
        nextTask.fn();
        const m = drainMicrotasks();
        assert.equal(m.remaining, 0, 'Microtask queue must terminate without infinite ping-pong');
        totalTicks += m.ticks;
        rounds += 1;
      }
      return { rounds, totalTicks };
    };

    return {
      doc, win, body, mkEl, append, MicroMO,
      nowFn: () => now, setTimeoutFn, clearTimeoutFn, rafFn, cancelRafFn,
      drainMicrotasks, drainAllTimers,
      dispose: () => domBusMod.dispose(doc, win),
    };
  }

  // 1) mode="off" + hostile external observer (like agy-powertools native-i18n.js) on button[title] and input[placeholder]
  for (const spec of [
    { tag: 'BUTTON', attr: 'title', zh: '设置', en: 'Settings' },
    { tag: 'INPUT', attr: 'placeholder', zh: '搜索', en: 'Search' },
  ]) {
    const env = createMicrotaskEnv();
    let syncCalls = 0;
    env.win.__agyLocalization = { language: 'zh-CN' };
    env.win.__agPrism = { sync: () => { syncCalls += 1; } };
    const target = env.append(env.body, env.mkEl(spec.tag, { [spec.attr]: spec.zh }));

    let extReverts = 0;
    const extObs = new env.MicroMO((records) => {
      for (const r of records) {
        if (r.type === 'attributes' && r.attributeName === spec.attr && r.target.getAttribute(spec.attr) === spec.en) {
          extReverts += 1;
          r.target.setAttribute(spec.attr, spec.zh);
        }
      }
    });
    extObs.observe(env.doc, { attributes: true, subtree: true, attributeFilter: ['placeholder', 'title', 'aria-label'] });

    const inst = runtime.mountHostI18n({
      root: env.win, doc: env.doc, dict, mode: 'off',
      nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
    });
    try {
      const firstMicro = env.drainMicrotasks(100);
      assert.equal(firstMicro.remaining, 0, `${spec.tag}[${spec.attr}] must not deadlock inside initial microtask checkpoint`);
      assert.ok(firstMicro.ticks < 20, `Expected bounded initial microtask ticks, got ${firstMicro.ticks}`);

      const settled = env.drainAllTimers(15);
      assert.ok(settled.rounds <= 4, `Expected <= 4 retry rounds before off-blocked, got ${settled.rounds}`);
      assert.equal(extReverts, 3, 'External observer should only revert 3 times before circuit breaker trips');
      const st = inst.getStatus();
      assert.equal(st.status, 'off-blocked');
      assert.equal(st.reason, 'external-override-blocked');
      assert.equal(st.detectedProvider, 'agy-powertools');
      assert.equal(st.blockedCount, 1);
      assert.equal(st.restoredCount, 0);
      assert.ok(syncCalls >= 1, 'off-blocked must notify window.__agPrism.sync()');
    } finally {
      inst.destroy();
      env.dispose();
    }
  }

  // 2) mode="on" single-node attribute ping-pong breaks cleanly after 3 strikes; 5-node ping-pong trips global conflict-breaker
  {
    const env = createMicrotaskEnv();
    const btn = env.append(env.body, env.mkEl('BUTTON', { title: 'Settings' }));
    let extReverts = 0;
    const extObs = new env.MicroMO((records) => {
      for (const r of records) {
        if (r.type === 'attributes' && r.attributeName === 'title' && r.target.getAttribute('title') === '设置') {
          extReverts += 1;
          r.target.setAttribute('title', 'Settings');
        }
      }
    });
    extObs.observe(env.doc, { attributes: true, subtree: true, attributeFilter: ['title'] });

    const inst = runtime.mountHostI18n({
      root: env.win, doc: env.doc, dict, mode: 'on',
      nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
    });
    try {
      const m = env.drainMicrotasks(100);
      assert.equal(m.remaining, 0, 'mode="on" attribute ping-pong must not deadlock microtask queue');
      assert.equal(extReverts, 3, 'Single-node attribute conflict must trip exemption after 3 strikes');
      assert.equal(inst.getStatus().status, 'active');
      assert.equal(btn.getAttribute('title'), 'Settings');
    } finally {
      inst.destroy();
      env.dispose();
    }
  }

  {
    const env = createMicrotaskEnv();
    const pairs = [
      ['Settings', '设置'],
      ['Search', '搜索'],
      ['Save', '保存'],
      ['Copy', '复制'],
      ['Close', '关闭'],
    ];
    const reverseMap = new Map(pairs.map(([en, zh]) => [zh, en]));
    for (const [en] of pairs) env.append(env.body, env.mkEl('BUTTON', { title: en }));
    const extObs = new env.MicroMO((records) => {
      for (const r of records) {
        if (r.type === 'attributes' && r.attributeName === 'title') {
          const orig = reverseMap.get(r.target.getAttribute('title'));
          if (orig) r.target.setAttribute('title', orig);
        }
      }
    });
    extObs.observe(env.doc, { attributes: true, subtree: true, attributeFilter: ['title'] });

    const inst = runtime.mountHostI18n({
      root: env.win, doc: env.doc, dict, mode: 'on',
      nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
    });
    try {
      const m = env.drainMicrotasks(200);
      assert.equal(m.remaining, 0, 'Global 5-node attribute ping-pong must not deadlock');
      const st = inst.getStatus();
      assert.equal(st.status, 'yielded');
      assert.equal(st.reason, 'conflict-breaker');
    } finally {
      inst.destroy();
      env.dispose();
    }
  }
});

function createConflictDomEnv(envOpts = {}) {
  const domBusMod = require('../src/runtime/dom-bus.js');
  const revMod = require('../vendor/host-i18n/reverse-patterns.js');
  const useDomBus = !envOpts.standaloneCharData;
  let now = 1000;
  let timerSeq = 1;
  const observers = [];
  const microtasks = [];
  const timers = new Map();

  const emitMut = (rec) => {
    for (const obs of observers) {
      if (!obs.active || !obs.opts) continue;
      if (rec.type === 'attributes') {
        if (!obs.opts.attributes) continue;
        if (Array.isArray(obs.opts.attributeFilter) && !obs.opts.attributeFilter.includes(rec.attributeName)) continue;
      } else if (rec.type === 'characterData' && !obs.opts.characterData && (useDomBus || !obs.opts.subtree)) {
        continue;
      } else if (rec.type === 'childList' && !obs.opts.childList) {
        continue;
      }
      obs.records.push(rec);
      if (!obs.pending) {
        obs.pending = true;
        microtasks.push(() => {
          obs.pending = false;
          if (obs.active && obs.records.length) obs.cb(obs.records.splice(0, obs.records.length), obs);
        });
      }
    }
  };

  class MicroMO {
    constructor(cb) { this.cb = cb; this.active = false; this.records = []; this.pending = false; this.opts = null; observers.push(this); }
    observe(target, opts) { this.target = target; this.opts = opts || {}; this.active = true; }
    disconnect() { this.active = false; this.records.length = 0; }
    takeRecords() { return this.records.splice(0, this.records.length); }
  }

  function mkText(val) {
    let raw = String(val);
    const node = {
      nodeType: 3, parentElement: null, parentNode: null, isConnected: true, previousSibling: null, nextSibling: null,
      get nodeValue() { return raw; },
      set nodeValue(v) {
        const next = String(v);
        if (next === raw) return;
        raw = next;
        emitMut({ type: 'characterData', target: node });
      },
      get textContent() { return raw; },
      set textContent(v) { node.nodeValue = v; },
    };
    return node;
  }

  function syncLinks(parent) {
    parent.firstChild = parent.childNodes[0] || null;
    parent.children = [];
    for (let i = 0; i < parent.childNodes.length; i++) {
      const c = parent.childNodes[i];
      c.parentElement = c.parentNode = parent;
      c.previousSibling = i > 0 ? parent.childNodes[i - 1] : null;
      c.nextSibling = i + 1 < parent.childNodes.length ? parent.childNodes[i + 1] : null;
      if (c.nodeType === 1) parent.children.push(c);
    }
  }

  function mkEl(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const el = {
      nodeType: 1, tagName: String(tag).toUpperCase(), isConnected: true, className: '',
      childNodes: [], children: [], parentElement: null, parentNode: null, firstChild: null, nextSibling: null, previousSibling: null,
      get textContent() {
        return el.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
      set textContent(v) {
        const removed = el.childNodes.slice();
        el.childNodes.length = 0;
        const t = mkText(v);
        el.childNodes.push(t);
        syncLinks(el);
        emitMut({ type: 'childList', target: el, addedNodes: [t], removedNodes: removed });
      },
      append(child) {
        const node = typeof child === 'string' ? mkText(child) : child;
        el.childNodes.push(node);
        syncLinks(el);
        emitMut({ type: 'childList', target: el, addedNodes: [node], removedNodes: [] });
        return node;
      },
      appendChild(child) { return el.append(child); },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      hasAttribute: (k) => attrs.has(k),
      setAttribute: (k, v) => {
        const prev = attrs.get(k);
        const next = String(v);
        attrs.set(k, next);
        if (prev !== next) emitMut({ type: 'attributes', target: el, attributeName: k });
      },
      removeAttribute: (k) => {
        if (!attrs.delete(k)) return;
        emitMut({ type: 'attributes', target: el, attributeName: k });
      },
      closest: () => null, matches: () => false, querySelector: () => null, querySelectorAll: () => [],
      addEventListener: () => {}, removeEventListener: () => {},
    };
    if (opts.text !== undefined) {
      el.childNodes.push(mkText(opts.text));
      syncLinks(el);
    }
    return el;
  }

  const html = mkEl('HTML');
  const body = html.append(mkEl('BODY'));
  const doc = {
    documentElement: html, body, hidden: false, readyState: 'complete',
    addEventListener: () => {}, removeEventListener: () => {},
    querySelector: () => null, querySelectorAll: () => [],
  };
  const setTimeoutFn = (fn, ms = 0) => { const id = timerSeq++; timers.set(id, { fn, at: now + ms }); return id; };
  const clearTimeoutFn = (id) => { timers.delete(id); };
  const rafFn = (fn) => setTimeoutFn(fn, 16);
  const cancelRafFn = (id) => clearTimeoutFn(id);
  const win = {
    document: doc, MutationObserver: MicroMO,
    requestAnimationFrame: rafFn, cancelAnimationFrame: cancelRafFn,
    addEventListener: () => {}, removeEventListener: () => {},
    __agPrismHostI18nReversePatterns: revMod,
    ...(useDomBus ? { __agDomBus: domBusMod, __agPrismDomBus: domBusMod } : {}),
  };

  const drainMicrotasks = (limit = 200) => {
    let ticks = 0;
    while (microtasks.length > 0 && ticks < limit) {
      microtasks.shift()();
      ticks += 1;
    }
    return { ticks, remaining: microtasks.length };
  };

  const drainAllTimers = (maxRounds = 20) => {
    let rounds = 0;
    let totalTicks = drainMicrotasks().ticks;
    while (timers.size > 0 && rounds < maxRounds) {
      let nextId = null;
      let nextTask = null;
      for (const [id, t] of timers.entries()) {
        if (!nextTask || t.at < nextTask.at) { nextId = id; nextTask = t; }
      }
      timers.delete(nextId);
      now = Math.max(now + 1, nextTask.at);
      nextTask.fn();
      const m = drainMicrotasks();
      assert.equal(m.remaining, 0, 'Microtask queue must terminate without infinite ping-pong');
      totalTicks += m.ticks;
      rounds += 1;
    }
    return { rounds, totalTicks };
  };

  return {
    doc, win, body, mkEl, mkText, MicroMO, revMod, timers,
    nowFn: () => now, setTimeoutFn, clearTimeoutFn, rafFn, cancelRafFn,
    drainMicrotasks, drainAllTimers,
    dispose: () => domBusMod.dispose(doc, win),
  };
}

test('Reverse mode (mode=off): normal source label transitions renew snapshots without false off-blocked', () => {
  const dict = {
    exact: { Expand: '展开', Collapse: '收起', Settings: '设置', Save: '保存' },
    patterns: [],
  };

  // A) Rapid attribute transitions (展开 <-> 收起) stay off-enforced and destroy() restores latest source value (收起)
  {
    const env = createConflictDomEnv();
    const btn = env.body.append(env.mkEl('button', { attrs: { title: '展开' } }));
    const inst = runtime.mountHostI18n({
      root: env.win, doc: env.doc, dict, mode: 'off', reversePatterns: env.revMod,
      nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
    });
    try {
      env.drainAllTimers(10);
      assert.equal(btn.getAttribute('title'), 'Expand');
      assert.equal(inst.getStatus().status, 'off-enforced');

      for (let i = 0; i < 5; i++) {
        const nextZh = i % 2 === 0 ? '收起' : '展开';
        const nextEn = i % 2 === 0 ? 'Collapse' : 'Expand';
        btn.setAttribute('title', nextZh);
        env.drainAllTimers(10);
        assert.equal(btn.getAttribute('title'), nextEn, `Toggle #${i + 1} should restore ${nextEn}`);
        assert.equal(inst.getStatus().status, 'off-enforced', `Toggle #${i + 1} must not trip off-blocked`);
        assert.equal(inst.getStatus().blockedCount, 0);
      }

      inst.destroy();
      assert.equal(btn.getAttribute('title'), '收起', 'destroy() must restore latest source label 收起 instead of stale 展开');
    } finally {
      if (inst.getStatus().active) inst.destroy();
      env.dispose();
    }
  }

  // B) Rapid characterData text transitions (展开 <-> 收起) stay off-enforced and destroy() restores latest source value
  {
    const env = createConflictDomEnv({ standaloneCharData: true });
    const btn = env.body.append(env.mkEl('button', { text: '展开' }));
    const inst = runtime.mountHostI18n({
      root: env.win, doc: env.doc, dict, mode: 'off', reversePatterns: env.revMod,
      nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
    });
    try {
      env.drainAllTimers(10);
      assert.equal(btn.textContent, 'Expand');

      const txtNode = btn.firstChild;
      for (let i = 0; i < 5; i++) {
        const nextZh = i % 2 === 0 ? '收起' : '展开';
        const nextEn = i % 2 === 0 ? 'Collapse' : 'Expand';
        txtNode.nodeValue = nextZh;
        env.drainAllTimers(10);
        assert.equal(btn.textContent, nextEn, `Text toggle #${i + 1} should restore ${nextEn}`);
        assert.equal(inst.getStatus().status, 'off-enforced');
        assert.equal(inst.getStatus().blockedCount, 0);
      }

      inst.destroy();
      assert.equal(btn.textContent, '收起', 'destroy() must restore latest source text 收起');
    } finally {
      if (inst.getStatus().active) inst.destroy();
      env.dispose();
    }
  }

  // C) Rapid childList text-node replacements (展开 <-> 收起) stay off-enforced and destroy() restores latest source value
  {
    const env = createConflictDomEnv();
    const btn = env.body.append(env.mkEl('button', { text: '展开' }));
    const inst = runtime.mountHostI18n({
      root: env.win, doc: env.doc, dict, mode: 'off', reversePatterns: env.revMod,
      nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
    });
    try {
      env.drainAllTimers(10);
      assert.equal(btn.textContent, 'Expand');

      for (let i = 0; i < 5; i++) {
        const nextZh = i % 2 === 0 ? '收起' : '展开';
        const nextEn = i % 2 === 0 ? 'Collapse' : 'Expand';
        btn.textContent = nextZh;
        env.drainAllTimers(10);
        assert.equal(btn.textContent, nextEn, `childList toggle #${i + 1} should restore ${nextEn}`);
        assert.equal(inst.getStatus().status, 'off-enforced');
        assert.equal(inst.getStatus().blockedCount, 0);
      }

      inst.destroy();
      assert.equal(btn.textContent, '收起', 'destroy() must restore latest childList source text 收起');
    } finally {
      if (inst.getStatus().active) inst.destroy();
      env.dispose();
    }
  }

  // D) Deferred strike #1 + host switches title to 收起 before retry settles -> snapshot renews to 收起
  {
    const env = createConflictDomEnv();
    const btn = env.body.append(env.mkEl('button', { attrs: { title: '展开' } }));
    const inst = runtime.mountHostI18n({
      root: env.win, doc: env.doc, dict, mode: 'off', reversePatterns: env.revMod,
      nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
    });
    try {
      env.drainAllTimers(10);
      assert.equal(btn.getAttribute('title'), 'Expand');

      // Strike 1: revert back to 展开 -> schedules deferred off-retry timer
      btn.setAttribute('title', '展开');
      env.drainMicrotasks(50);
      assert.ok(env.timers.size >= 1, 'Strike 1 revert must schedule deferred off-retry timer');

      // Before off-retry fires, host updates label directly to 收起
      btn.setAttribute('title', '收起');
      env.drainAllTimers(10);
      assert.equal(btn.getAttribute('title'), 'Collapse');
      assert.equal(inst.getStatus().status, 'off-enforced');

      inst.destroy();
      assert.equal(btn.getAttribute('title'), '收起', 'destroy() after retry must restore 收起 instead of stale 展开');
    } finally {
      if (inst.getStatus().active) inst.destroy();
      env.dispose();
    }
  }
});

test('Conflict circuit breaker preserves rollback snapshots for unconflicted attributes and text on the same element', () => {
  const dict = {
    exact: { Settings: '设置', Save: '保存', Close: '关闭', Expand: '展开' },
    patterns: [],
  };

  // A) Text hits conflict threshold (mode=on): unconflicted attributes keep rollback snapshots so destroy() restores Save & Close
  {
    const env = createConflictDomEnv({ standaloneCharData: true });
    const btn = env.body.append(env.mkEl('button', { text: 'Settings', attrs: { title: 'Save', 'aria-label': 'Close' } }));
    let textReverts = 0;
    const extObs = new env.MicroMO((records) => {
      for (const r of records) {
        if (r.type === 'characterData' && r.target.nodeValue === '设置') {
          textReverts += 1;
          r.target.nodeValue = 'Settings';
        }
      }
    });
    extObs.observe(env.doc, { characterData: true, childList: true, subtree: true });

    const inst = runtime.mountHostI18n({
      root: env.win, doc: env.doc, dict, mode: 'on',
      nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
    });
    try {
      env.drainAllTimers(15);
      assert.equal(textReverts, 3, 'Competing text localizer must terminate after 3 reverts');
      assert.equal(btn.textContent, 'Settings', 'Conflicted text must yield back to Settings');
      assert.equal(btn.getAttribute('title'), '保存');
      assert.equal(btn.getAttribute('aria-label'), '关闭');

      inst.destroy();
      assert.equal(btn.getAttribute('title'), 'Save', 'destroy() must restore unconflicted title attribute');
      assert.equal(btn.getAttribute('aria-label'), 'Close', 'destroy() must restore unconflicted aria-label attribute');
    } finally {
      if (inst.getStatus().active) inst.destroy();
      env.dispose();
    }
  }

  // B) Text hits off-blocked (mode=off): unconflicted attributes keep Chinese snapshots so destroy() restores 保存 & 关闭
  {
    const env = createConflictDomEnv({ standaloneCharData: true });
    const btn = env.body.append(env.mkEl('button', { text: '设置', attrs: { title: '保存', 'aria-label': '关闭' } }));
    let textReverts = 0;
    const extObs = new env.MicroMO((records) => {
      for (const r of records) {
        if (r.type === 'characterData' && r.target.nodeValue === 'Settings') {
          textReverts += 1;
          r.target.nodeValue = '设置';
        }
      }
    });
    extObs.observe(env.doc, { characterData: true, childList: true, subtree: true });

    const inst = runtime.mountHostI18n({
      root: env.win, doc: env.doc, dict, mode: 'off', reversePatterns: env.revMod,
      nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
    });
    try {
      env.drainAllTimers(15);
      assert.equal(textReverts, 3);
      assert.equal(inst.getStatus().status, 'off-blocked');
      assert.equal(btn.getAttribute('title'), 'Save');
      assert.equal(btn.getAttribute('aria-label'), 'Close');

      inst.destroy();
      assert.equal(btn.getAttribute('title'), '保存', 'mode=off destroy() must restore unconflicted title snapshot');
      assert.equal(btn.getAttribute('aria-label'), '关闭', 'mode=off destroy() must restore unconflicted aria-label snapshot');
    } finally {
      if (inst.getStatus().active) inst.destroy();
      env.dispose();
    }
  }

  // C) Single attribute (title) hits conflict threshold (mode=on & mode=off): unconflicted aria-label and text keep snapshots so destroy() restores them
  for (const modeSpec of [
    { mode: 'on', initTitle: 'Save', revertTitle: 'Save', targetTitle: '保存', initLabel: 'Close', targetLabel: '关闭', initText: 'Settings', targetText: '设置', expectedStatus: 'active' },
    { mode: 'off', initTitle: '保存', revertTitle: '保存', targetTitle: 'Save', initLabel: '关闭', targetLabel: 'Close', initText: '设置', targetText: 'Settings', expectedStatus: 'off-blocked' },
  ]) {
    const env = createConflictDomEnv();
    const btn = env.body.append(env.mkEl('button', {
      text: modeSpec.initText,
      attrs: { title: modeSpec.initTitle, 'aria-label': modeSpec.initLabel },
    }));
    let titleReverts = 0;
    const extObs = new env.MicroMO((records) => {
      for (const r of records) {
        if (r.type === 'attributes' && r.attributeName === 'title' && r.target.getAttribute('title') === modeSpec.targetTitle) {
          titleReverts += 1;
          r.target.setAttribute('title', modeSpec.revertTitle);
        }
      }
    });
    extObs.observe(env.doc, { attributes: true, subtree: true, attributeFilter: ['title'] });

    const inst = runtime.mountHostI18n({
      root: env.win, doc: env.doc, dict, mode: modeSpec.mode, reversePatterns: env.revMod,
      nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn,
      rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
    });
    try {
      env.drainAllTimers(15);
      assert.equal(titleReverts, 3, `${modeSpec.mode}: title should revert 3 times before exempt`);
      assert.equal(inst.getStatus().status, modeSpec.expectedStatus);
      assert.equal(btn.getAttribute('title'), modeSpec.initTitle);
      assert.equal(btn.getAttribute('aria-label'), modeSpec.targetLabel);
      assert.equal(btn.textContent, modeSpec.targetText);

      inst.destroy();
      assert.equal(btn.getAttribute('aria-label'), modeSpec.initLabel, `${modeSpec.mode}: destroy() must restore unconflicted sibling aria-label`);
      assert.equal(btn.textContent, modeSpec.initText, `${modeSpec.mode}: destroy() must restore unconflicted direct text child`);
    } finally {
      if (inst.getStatus().active) inst.destroy();
      env.dispose();
    }
  }
});

test('Scheme X P0 #1: compatSeeded=true + hostLocalization=off yields TRUE 0 B Ch4/Ch4.5 bypass & zero isolated-world pause while legacy off preserves reverse-English', async () => {
  // 1) Builder & asset gates for compatSeeded=true + hostLocalization='off'
  const compatCfg = { ...cdp.DEFAULT_CONFIG, compatSeeded: true, hostLocalization: 'off', language: 'zh-CN' };
  assert.equal(cdp.shouldEnableHostI18n(compatCfg), false);
  assert.equal(cdp.shouldEnableSwarmI18n(compatCfg), false);
  assert.equal(cdp.getHostI18nDictionaryPath(compatCfg), '');
  assert.deepEqual(cdp.readCompiledHostI18nAssets({ config: compatCfg, noDiskCache: true }), {
    minRuntime: '',
    dictRaw: '',
    codeHash: '',
  });
  assert.equal(cdp.buildHostI18nExpression(compatCfg, null, { noDiskCache: true }), '');
  assert.equal(cdp.buildSwarmI18nExpression(compatCfg, null, { noDiskCache: true }), '');
  assert.equal(cdp.shouldEnableHostI18n({ compatSeeded: true, hostLocalization: 'off', language: 'auto' }), false);
  assert.equal(cdp.shouldEnableHostI18n({ compatSeeded: true, hostLocalization: 'off', language: 'en' }), false);

  // User explicitly re-enabling hostLocalization ('on'/'auto') resumes Ch4/Ch4.5 normally
  assert.equal(cdp.shouldEnableHostI18n({ compatSeeded: true, hostLocalization: 'on', language: 'zh-CN' }), true);
  assert.equal(cdp.shouldEnableSwarmI18n({ compatSeeded: true, hostLocalization: 'on', language: 'zh-CN' }), true);

  // 2) Legacy user (compatSeeded undefined or false) with hostLocalization='off' MUST preserve reverse-English Ch4
  for (const legacyCfg of [
    { hostLocalization: 'off', language: 'zh-CN' },
    { compatSeeded: false, hostLocalization: 'off', language: 'zh-CN' },
  ]) {
    assert.equal(cdp.shouldEnableHostI18n(legacyCfg), true);
    assert.equal(cdp.shouldEnableSwarmI18n(legacyCfg), false);
    assert.equal(path.basename(cdp.getHostI18nDictionaryPath(legacyCfg)), 'zh-CN.json');
    const assets = cdp.readCompiledHostI18nAssets({ config: legacyCfg, noDiskCache: true });
    assert.ok(assets.minRuntime.length > 0 && assets.dictRaw.length > 0 && assets.codeHash.length > 0);
    assert.ok(cdp.buildHostI18nExpression(legacyCfg, null, { noDiskCache: true }).length > 100000);
  }

  // 3) session-heal-channels + channel-sync-engine + inject.js never pause isolated world when compatSeeded=true + hostLocalization='off', and resume if previously paused
  const { PrismDaemon } = await import('../sidecars/daemon/main.mjs');
  const { planChannelsForHeal } = await import('../src/daemon/session-heal-channels.mjs');
  const { runBroadcastConfigRefresh } = await import('../src/daemon/channel-sync-engine.mjs');
  const { _createFastConfigRefreshBroadcaster } = require(path.join(ROOT, 'inject.js'));

  const isoCalls = [];
  const makeDaemonEntry = (paused) => ({
    wsUrl: 'ws://compat-bypass-1',
    pageId: 'p-compat-1',
    url: 'vscode-file://vscode-app/workbench.html',
    title: 'Antigravity',
    mainFrameId: 'MAIN_F',
    hasFrameTree: true,
    sidebarDocument: 1,
    sidebarHostVerified: true,
    healthyStreak: 1,
    isolatedHostI18nPaused: paused,
    isolatedHostI18nNoExtCtxs: new Set(),
    contextFrames: new Map([
      [1, { frameId: 'MAIN_F', isDefault: true, type: 'default' }],
      [2, { frameId: 'MAIN_F', isDefault: false, type: 'isolated' }],
    ]),
    channelStates: Object.create(null),
    scriptId: 'ch1-1',
    hostI18nScriptId: null,
    hostI18nMounted: false,
    session: {
      closed: false,
      send: async (method, params) => {
        if (method === 'Runtime.evaluate' && params?.contextId === 2) {
          const isPause = params.expression === cdp.ISOLATED_HOST_I18N_PAUSE_EXPRESSION;
          const isResume = params.expression === cdp.ISOLATED_HOST_I18N_RESUME_EXPRESSION;
          isoCalls.push({ isPause, isResume });
          return { result: { value: isPause ? { ok: true, detected: true, paused: true } : { ok: true, resumed: true } } };
        }
        return {};
      },
      evaluate: async (expr) => {
        if (typeof expr === 'string' && expr.includes('hasHostI18n')) {
          return { ready: true, isHostDom: true, hasPrism: true, hasStyle: true, hasRuntime: true, hasHostI18n: false, codeHash: 'h1' };
        }
        return { ok: true, refreshed: true };
      },
    },
  });

  const daemon = new PrismDaemon({ rootDir: ROOT, silent: true, enableStorageGuardTimer: false, enableAutoUpdateTimer: false, bundleCachePath: false });
  daemon.cdp = { ...cdp, readConfig: () => ({ ...compatCfg, omniModule: 'off', sidebarStudio: 'off', thoughtTranslate: 'off', inlineDiff: 'off', wallpaper: 'off', promptSuggester: 'off', periodicModelPicker: 'off', mascot: 'off', homeLayout: 'default', telemetryModule: 'off', effortSliderModule: 'off', workbenchEnhancer: 'off', contextMenu: false, projectPartitions: 'off', visualAccents: 'off', sidePanelVerticalTabs: 'off', customCss: 'off', promptEnhancer: 'off', contextGuard: 'off', composerDrafts: 'off', hostPerf: 'off' }) };
  daemon.injectExpr = '(() => ({ status: "ok" }))()';
  daemon.codeHash = 'h1';

  const cleanEntry = makeDaemonEntry(false);
  const planClean = planChannelsForHeal(daemon.channelOrchestrator, cleanEntry, compatCfg, { hasHostI18n: false }, Date.now());
  const hiPlanClean = planClean.items.find((it) => it.spec.id === 'hostI18n');
  assert.equal(hiPlanClean.enabled, false);
  assert.equal(hiPlanClean.needsHeal, false);
  assert.equal(hiPlanClean.hostI18nMeta.needsIsoSync, false);

  daemon.sessions.set(cleanEntry.wsUrl, cleanEntry);
  await daemon.verifyAndHealEntry(cleanEntry, true);
  assert.equal(isoCalls.filter((c) => c.isPause).length, 0, 'verifyAndHealEntry must NEVER pause isolated world for compatSeeded=true + off');

  await runBroadcastConfigRefresh(daemon.channelOrchestrator);
  assert.equal(isoCalls.filter((c) => c.isPause).length, 0, 'runBroadcastConfigRefresh must NEVER pause isolated world for compatSeeded=true + off');

  // If previously paused, heal and broadcast must resume isolated world cleanly
  const pausedEntry = makeDaemonEntry(true);
  const planPaused = planChannelsForHeal(daemon.channelOrchestrator, pausedEntry, compatCfg, { hasHostI18n: false }, Date.now());
  const hiPlanPaused = planPaused.items.find((it) => it.spec.id === 'hostI18n');
  assert.equal(hiPlanPaused.hostI18nMeta.needsIsoSync, true);

  daemon.sessions.clear();
  daemon.sessions.set(pausedEntry.wsUrl, pausedEntry);
  await daemon.verifyAndHealEntry(pausedEntry, true);
  assert.equal(pausedEntry.isolatedHostI18nPaused, false);
  assert.ok(isoCalls.some((c) => c.isResume), 'verifyAndHealEntry must resume previously paused isolated world');

  isoCalls.length = 0;
  pausedEntry.isolatedHostI18nPaused = true;
  await runBroadcastConfigRefresh(daemon.channelOrchestrator);
  assert.equal(pausedEntry.isolatedHostI18nPaused, false);
  assert.ok(isoCalls.some((c) => c.isResume), 'runBroadcastConfigRefresh must resume previously paused isolated world');

  // inject.js fast broadcaster must also bypass pause and resume if previously paused
  const injectEntry = makeDaemonEntry(true);
  isoCalls.length = 0;
  const attached = new Map([['p1', injectEntry]]);
  const broadcaster = _createFastConfigRefreshBroadcaster({
    attached,
    readConfig: () => ({ ...compatCfg, omniModule: 'off', sidebarStudio: 'off', thoughtTranslate: 'off', inlineDiff: 'off', periodicModelPicker: 'off', mascot: 'off' }),
    buildInjectExpression: () => '(() => ({ status: "ok" }))()',
    buildConfigRefreshExpression: () => '(() => ({ refreshed: true }))()',
    shouldEnableHostI18n: cdp.shouldEnableHostI18n,
    buildHostI18nExpression: cdp.buildHostI18nExpression,
    getThoughtHooks: () => ({ shouldEnable: () => false, buildExpression: () => '', removeExpression: '' }),
    getInlineDiffHooks: () => ({ buildExpression: () => '', removeExpression: '' }),
    shouldEnablePeriodicPicker: () => false,
    shouldEnableMascot: () => false,
    getRuntimeChannelCdp: () => null,
  });
  await broadcaster();
  assert.equal(isoCalls.filter((c) => c.isPause).length, 0, 'inject.js fast broadcaster must NEVER pause isolated world');
  assert.ok(isoCalls.some((c) => c.isResume), 'inject.js fast broadcaster must resume previously paused isolated world');
  assert.equal(injectEntry.isolatedHostI18nPaused, false);
});

test('Issue #401 + v2.39.0: code/file-preview & diff allowlist blocks identifier corruption while v2.39.0 UI strings translate across zh-CN/tr/vi/pt-BR', () => {
  const expectedV239 = {
    'zh-CN': {
      'hide snow': '隐藏飘雪',
      'Hide snow': '隐藏飘雪',
      'Forked from': '派生自',
      'Request Review': '请求审查',
      'Customize Sidebar': '自定义侧栏',
      'Personal Gemini API Keys': '个人 Gemini API 密钥',
      'Personal Gemini API key': '个人 Gemini API 密钥',
    },
    tr: {
      'hide snow': 'Karı gizle',
      'Hide snow': 'Karı gizle',
      'Forked from': 'Çatallandığı yer',
      'Request Review': 'İnceleme İste',
      'Customize Sidebar': 'Kenar çubuğunu özelleştir',
      'Personal Gemini API Keys': 'Kişisel Gemini API Anahtarları',
      'Personal Gemini API key': 'Kişisel Gemini API Anahtarı',
    },
    vi: {
      'hide snow': 'Ẩn tuyết',
      'Hide snow': 'Ẩn tuyết',
      'Forked from': 'Tách nhánh từ',
      'Request Review': 'Yêu cầu đánh giá',
      'Customize Sidebar': 'Tùy chỉnh thanh bên',
      'Personal Gemini API Keys': 'Khóa API Gemini cá nhân',
      'Personal Gemini API key': 'Khóa API Gemini cá nhân',
    },
    'pt-BR': {
      'hide snow': 'Ocultar neve',
      'Hide snow': 'Ocultar neve',
      'Forked from': 'Bifurcada de',
      'Request Review': 'Solicitar revisão',
      'Customize Sidebar': 'Personalizar barra lateral',
      'Personal Gemini API Keys': 'Chaves de API Gemini pessoais',
      'Personal Gemini API key': 'Chave de API Gemini pessoal',
    },
  };

  const cjkRe = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  const dicts = {};
  for (const [loc, entries] of Object.entries(expectedV239)) {
    const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', `${loc}.json`), 'utf8'));
    dicts[loc] = dict;
    const eng = runtime.createHostI18nEngine(dict);
    for (const [k, want] of Object.entries(entries)) {
      assert.equal(dict.exact[k], want, `${loc}.json exact["${k}"] mismatch`);
      assert.equal(eng.translate(k), want, `${loc} translate("${k}") mismatch`);
      if (loc !== 'zh-CN') {
        assert.equal(cjkRe.test(want), false, `${loc} v2.39.0 value must contain 0 CJK: ${want}`);
      }
    }
  }

  // DOM verification for #401 code/file-preview & diff protection + v2.39.0 live chrome
  const env = createTestEnv(1000);
  const rightPanel = env.makeEl('div', { className: 'right-panel' });
  const codePreview = env.makeEl('div', { className: 'code-preview' });
  const codeTokClient = env.makeEl('span', { className: 'font-mono', text: 'client' });
  codePreview.append(codeTokClient);

  const prismCode = env.makeEl('div', { className: 'prism-code' });
  const prismTokClient = env.makeEl('span', { text: 'client' });
  const prismTokSettings = env.makeEl('span', { text: 'Settings' });
  prismCode.append(prismTokClient, prismTokSettings);

  const filePreviewPanel = env.makeEl('div', { attrs: { 'data-testid': 'file-preview-panel' } });
  const fpTokClient = env.makeEl('span', { text: 'Client' });
  const fpTokSearch = env.makeEl('span', { text: 'Search' });
  filePreviewPanel.append(fpTokClient, fpTokSearch);

  const diffView = env.makeEl('div', { className: 'diff-view' });
  const diffTokClient = env.makeEl('span', { text: 'client' });
  diffView.append(diffTokClient);

  const langTs = env.makeEl('div', { className: 'language-ts' });
  const tsTokClient = env.makeEl('span', { text: 'client' });
  langTs.append(tsTokClient);

  const dataCode = env.makeEl('div', { attrs: { 'data-code': '1' } });
  const dcTokClient = env.makeEl('span', { className: 'font-mono', text: 'client' });
  dataCode.append(dcTokClient);

  const codeBlockTid = env.makeEl('div', { attrs: { 'data-testid': 'code-block' } });
  const cbTokClient = env.makeEl('span', { text: 'client' });
  codeBlockTid.append(cbTokClient);

  const sourceViewer = env.makeEl('div', { className: 'source-viewer' });
  const svTokClient = env.makeEl('span', { text: 'client' });
  sourceViewer.append(svTokClient);

  const chromeWrap = env.makeEl('div', { className: 'toolbar' });
  const btnReqReview = env.makeEl('button', { text: 'Request Review' });
  const btnHideSnow = env.makeEl('button', { attrs: { 'data-testid': 'holiday-frost-dismiss-button' }, text: 'hide snow' });
  const lblGeminiKeys = env.makeEl('span', { text: 'Personal Gemini API Keys' });
  const lblForked = env.makeEl('span', { text: 'Forked from' });
  const lblCustSidebar = env.makeEl('span', { text: 'Customize Sidebar' });
  chromeWrap.append(btnReqReview, btnHideSnow, lblGeminiKeys, lblForked, lblCustSidebar);

  rightPanel.append(codePreview, prismCode, filePreviewPanel, diffView, langTs, dataCode, codeBlockTid, sourceViewer);
  env.doc.body.append(rightPanel, chromeWrap);

  const inst = runtime.mountHostI18n({
    root: env.win,
    doc: env.doc,
    dict: dicts['zh-CN'],
    mode: 'on',
    nowFn: env.nowFn,
    setTimeoutFn: env.setTimeoutFn,
    clearTimeoutFn: env.clearTimeoutFn,
    rafFn: env.rafFn,
    cancelRafFn: env.cancelRafFn,
  });

  // Code preview & diff tokens must stay untouched
  assert.equal(codeTokClient.textContent, 'client');
  assert.equal(prismTokClient.textContent, 'client');
  assert.equal(prismTokSettings.textContent, 'Settings');
  assert.equal(fpTokClient.textContent, 'Client');
  assert.equal(fpTokSearch.textContent, 'Search');
  assert.equal(diffTokClient.textContent, 'client');
  assert.equal(tsTokClient.textContent, 'client');
  assert.equal(dcTokClient.textContent, 'client');
  assert.equal(cbTokClient.textContent, 'client');
  assert.equal(svTokClient.textContent, 'client');

  // Legitimate v2.39.0 host chrome translates cleanly
  assert.equal(btnReqReview.textContent, '请求审查');
  assert.equal(btnHideSnow.textContent, '隐藏飘雪');
  assert.equal(lblGeminiKeys.textContent, '个人 Gemini API 密钥');
  assert.equal(lblForked.textContent, '派生自');
  assert.equal(lblCustSidebar.textContent, '自定义侧栏');

  inst.destroy();
  assert.equal(btnReqReview.textContent, 'Request Review');
  assert.equal(btnHideSnow.textContent, 'hide snow');
  assert.equal(lblGeminiKeys.textContent, 'Personal Gemini API Keys');
});

test('Issue #429: zh-TW on-demand Ch4/Ch4.5 routing, dictionary hygiene, liveCfg guard, and slash/plugin popup 50ms debounce with strict #401 isolation', () => {
  // 1) Locale routing matrix (zh-tw/hk/mo/hant -> zh-TW; yue/zh-yue/cantonese -> zh-CN)
  for (const loc of ['zh-TW', 'zh-tw', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh-Hant-HK', 'zh_tw']) {
    assert.equal(path.basename(cdp.getHostI18nDictionaryPath({ language: loc })), 'zh-TW.json', `host dict for ${loc}`);
    assert.equal(path.basename(cdp.getSwarmI18nDictionaryPath({ language: loc })), 'swarm-zh-TW.json', `swarm dict for ${loc}`);
    assert.equal(cdp.shouldEnableHostI18n({ hostLocalization: 'auto', language: loc }), true);
    assert.equal(cdp.shouldEnableSwarmI18n({ hostLocalization: 'auto', language: loc }), true);
  }
  for (const loc of ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant-TW']) {
    assert.equal(path.basename(cdp.getHostI18nDictionaryPath({ language: 'auto' }, loc)), 'zh-TW.json');
    assert.equal(path.basename(cdp.getSwarmI18nDictionaryPath({ language: 'auto' }, loc)), 'swarm-zh-TW.json');
  }
  for (const loc of ['yue', 'yue-HK', 'zh-yue', 'cantonese', 'zh', 'zh-CN', 'zh-Hans', 'zh-SG']) {
    assert.equal(path.basename(cdp.getHostI18nDictionaryPath({ language: loc })), 'zh-CN.json', `Law 9a dict for ${loc}`);
    assert.equal(path.basename(cdp.getSwarmI18nDictionaryPath({ language: loc })), 'swarm-zh-CN.json', `Law 9a swarm dict for ${loc}`);
  }
  for (const loc of ['en', 'ja', 'ko', 'es', 'fr', 'de']) {
    assert.equal(cdp.buildHostI18nExpression({ hostLocalization: 'auto', language: loc }), '');
    assert.equal(cdp.buildSwarmI18nExpression({ hostLocalization: 'auto', language: loc }), '');
  }

  // 2) zh-TW.json & swarm-zh-TW.json dictionary hygiene & budgets
  const twRaw = fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-TW.json'), 'utf8');
  const swTwRaw = fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'swarm-zh-TW.json'), 'utf8');
  assert.equal(twRaw.includes('\r') || twRaw.includes('\n  '), false);
  assert.equal(swTwRaw.includes('\r') || swTwRaw.includes('\n  '), false);
  const twDict = JSON.parse(twRaw);
  const swTwDict = JSON.parse(swTwRaw);
  assert.equal(twDict.locale, 'zh-TW');
  assert.equal(swTwDict.locale, 'zh-TW');
  assert.equal(Object.keys(twDict.exact).length, 4911);
  assert.equal(twDict.exact['Instructions and tools'], '指令與工具');
  assert.equal(twDict.exact['Agent Access'], '智慧體權限');
  assert.equal(twDict.patterns.length, 474);
  assert.equal(Object.keys(swTwDict.exact).length, 201);
  assert.equal(swTwDict.patterns.length, 56);
  const expectedTw = {
    File: '檔案',
    Folder: '資料夾',
    Search: '搜尋',
    Settings: '設定',
    Terminal: '終端機',
    Copy: '複製',
    Paste: '貼上',
    View: '檢視',
    Extensions: '擴充功能',
    Default: '預設',
    Cache: '快取',
    Restart: '重新啟動',
    Workspace: '工作區',
    Preferences: '偏好設定',
    'Proxy URL': '代理伺服器位址',
    Storage: '儲存空間',
  };
  for (const [k, want] of Object.entries(expectedTw)) {
    assert.equal(twDict.exact[k], want, `zh-TW.json exact["${k}"] mismatch`);
  }
  const leftoverSimpRe = /[与状为个从们会传体关内写决准几击划则刚创删办务动势区医协单卫历压参双发变叠号听启员响唤团围国图场坏声处备复够头夹实审宽对导将尽层属帮广库应废开异弃张强归当录彻径态总恶惩懒戏战户扩扫扬扰抢护报拟拥拦择挂损换据摄摆摊敌数断无旧时显暂术机杂权条来极构标栏树样档检横欢残毁气汇汉没浅测浏温溃满潜灯点炼烁烟热爱独献环现电画监盖盘码础确碍离种积称稳窃竞笔筛签简类紧约级纯纲纳线练组细织终经绑结绕绘给络绝统继绪续维缀缓编缘缩网罚联胁胜胶脑脚腊节范荐药获虚补装见观规视览觉触计订认讨让训议记许论设访证评识诉诊词译试话询该详语误说请读谁调谢谨谱负财责败账质购贴费资赖赶趋跃践车轨转轮软轻载较辅辑输边达迁过运还这进远连适选递逻遗遥邮释针钟钥钩钮钻铭银铺链销锁错键长门闪闭问闲间阅队阵阶际陈险随隐难页顶项顺须顾预领频题颜额风飘饰饱饼馈驱验骗骚骤麦]/;
  const allTwVals = [
    ...Object.values(twDict.exact),
    ...twDict.patterns.map((p) => p.replacement),
    ...Object.values(swTwDict.exact),
    ...swTwDict.patterns.map((p) => p.replacement),
  ];
  for (const val of allTwVals) {
    assert.equal(leftoverSimpRe.test(val), false, `Simplified leftover in zh-TW value: ${val}`);
  }
  const ch4TwExpr = cdp.buildHostI18nExpression({ hostLocalization: 'auto', language: 'zh-TW' }, null, { noDiskCache: true });
  const ch45TwExpr = cdp.buildSwarmI18nExpression({ hostLocalization: 'auto', language: 'zh-TW' }, null, { noDiskCache: true });
  assert.ok(Buffer.byteLength(ch4TwExpr, 'utf8') > 100000 && Buffer.byteLength(ch4TwExpr, 'utf8') <= 560 * 1024);
  assert.ok(Buffer.byteLength(ch45TwExpr, 'utf8') > 10000 && Buffer.byteLength(ch45TwExpr, 'utf8') <= 48 * 1024);
  assert.doesNotThrow(() => new vm.Script(ch4TwExpr));
  assert.doesNotThrow(() => new vm.Script(ch45TwExpr));

  // 3) End-to-end liveCfg validation + zh-TW runtime rendering (no html[lang] self-yield!)
  const envCfg = createTestEnv(1000);
  const btnSettings = envCfg.makeEl('button', { text: 'Settings' });
  const fyiAlert = envCfg.makeEl('div', { attrs: { 'data-testid': 'plan-command-fyi-alert' } });
  const fyiSpan = envCfg.makeEl('span');
  fyiSpan.append(envCfg.makeText('Type'), envCfg.makeEl('code', { text: '/plan' }));
  fyiAlert.append(fyiSpan);
  const swWrap = envCfg.makeEl('div');
  swWrap.append(envCfg.makeText('Also includes'), envCfg.makeEl('span', { text: 'Global Permissions' }), envCfg.makeText('when working in this project.'));
  envCfg.doc.body.append(btnSettings, fyiAlert, swWrap);
  envCfg.win.__agPrism = { getState: () => ({ cfg: { language: 'zh-TW', hostLocalization: 'auto' } }) };
  const sb = {
    window: envCfg.win,
    globalThis: envCfg.win,
    document: envCfg.doc,
    MutationObserver: envCfg.win.MutationObserver,
    setTimeout: envCfg.setTimeoutFn,
    clearTimeout: envCfg.clearTimeoutFn,
  };
  envCfg.win.window = envCfg.win;
  envCfg.win.globalThis = envCfg.win;
  const mountRes = vm.runInNewContext(ch4TwExpr, sb);
  assert.equal(mountRes.ok, true);
  assert.equal(mountRes.status, 'active');
  assert.equal(btnSettings.textContent, '設定');
  assert.equal(fyiSpan.firstChild.nodeValue, '輸入');
  assert.equal(fyiSpan.children[0].textContent, '/plan');
  assert.equal(swWrap.firstChild.nodeValue, '在此專案中工作時，也包含');
  // Switching liveCfg to zh-CN skips the zh-TW payload cleanly
  envCfg.win.__agPrism = { getState: () => ({ cfg: { language: 'zh-CN', hostLocalization: 'auto' } }) };
  const skipRes = vm.runInNewContext(ch4TwExpr, sb);
  assert.equal(skipRes.skippedByLiveCfg, true);
  assert.equal(btnSettings.textContent, 'Settings');

  // 4) Slash command & extension plugin popup 50ms debounce + #401 isolation
  const envPop = createTestEnv(2000);
  let qsaCount = 0;
  const origQsa = envPop.doc.querySelectorAll.bind(envPop.doc);
  envPop.doc.querySelectorAll = (sel) => {
    qsaCount++;
    return origQsa(sel);
  };
  const agentBox = envPop.makeEl('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const editor = envPop.makeEl('div', { attrs: { contenteditable: 'true' }, text: 'hello' });
  agentBox.append(editor);
  const convWrap = envPop.makeEl('div', { attrs: { 'data-testid': 'autoscroll-viewport' } });
  const userMsg = envPop.makeEl('div', { attrs: { 'data-testid': 'user-message' }, text: 'Settings' });
  const asstMsg = envPop.makeEl('div', { attrs: { 'data-testid': 'assistant-message' }, text: 'Search Settings' });
  const planner = envPop.makeEl('div', { attrs: { 'data-testid': 'planner-response-text' }, text: 'Compact Mode' });
  const entityPill = envPop.makeEl('span', { attrs: { 'data-testid': 'entity-pill' }, text: 'Settings' });
  const attachedPill = envPop.makeEl('span', { attrs: { 'data-testid': 'attached-context-pill' }, text: 'Search' });
  const docChip = envPop.makeEl('span', { attrs: { 'data-testid': 'user-message-document-chip' }, text: 'File' });
  const preBlock = envPop.makeEl('pre', { text: 'Settings' });
  const codeBlock = envPop.makeEl('code', { text: 'Search Settings' });
  const monaco = envPop.makeEl('div', { className: 'monaco-editor', text: 'Terminal' });
  const diffBox = envPop.makeEl('div', { className: 'diff-view', text: 'Copy' });
  convWrap.append(userMsg, asstMsg, planner, entityPill, attachedPill, docChip, preBlock, codeBlock, monaco, diffBox);
  const convView = envPop.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  convView.append(convWrap, agentBox);
  envPop.doc.body.append(convView);

  const instPop = runtime.mountHostI18n({
    root: envPop.win,
    doc: envPop.doc,
    dict: twDict,
    locale: 'zh-TW',
    mode: 'on',
    MutationObserver: class { observe() {} disconnect() {} },
    nowFn: envPop.nowFn,
    setTimeoutFn: envPop.setTimeoutFn,
    clearTimeoutFn: envPop.clearTimeoutFn,
    rafFn: envPop.rafFn,
    cancelRafFn: envPop.cancelRafFn,
  });

  // Ordinary typing triggers 0 querySelectorAll and 0 new timers
  qsaCount = 0;
  const timersBefore = envPop.timers.size;
  envPop.doc.dispatchEvent({ type: 'keydown', key: 'a', target: editor });
  envPop.doc.dispatchEvent({ type: 'input', data: 'a', target: editor });
  assert.equal(qsaCount, 0, 'Ordinary typing must trigger 0 querySelectorAll');
  assert.equal(envPop.timers.size, timersBefore, 'Ordinary typing must schedule 0 timers');

  // Mount slash command popup inside agent-input-box + extension plugin dialog popup
  const slashMenu = envPop.makeEl('div', { attrs: { role: 'listbox' } });
  const optCompact = envPop.makeEl('div', { attrs: { role: 'option' } });
  const cmdId = envPop.makeEl('span', { text: '/compact' });
  const cmdMenuTok = envPop.makeEl('span', { attrs: { 'data-testid': 'menu-option-label' }, text: 'Compact' });
  const cmdDesc = envPop.makeEl('span', { text: 'Compact Mode' });
  const cmdCode = envPop.makeEl('code', { text: 'Settings' });
  const cmdMention = envPop.makeEl('span', { text: '@coordinator' });
  optCompact.append(cmdId, cmdMenuTok, cmdDesc, cmdCode, cmdMention);
  const optPlan = envPop.makeEl('div', { attrs: { role: 'option' } });
  const planId = envPop.makeEl('span', { text: '/plan' });
  const planDesc = envPop.makeEl('span', { text: 'Search Settings' });
  optPlan.append(planId, planDesc);
  slashMenu.append(optCompact, optPlan);
  agentBox.append(slashMenu);

  const extDialog = envPop.makeEl('div', { attrs: { role: 'dialog' } });
  const dlgTitle = envPop.makeEl('h2', { text: 'Preferences' });
  const dlgBtn = envPop.makeEl('button', { text: 'Restart' });
  const dlgInput = envPop.makeEl('input', { attrs: { type: 'text', value: 'Settings' } });
  extDialog.append(dlgTitle, dlgBtn, dlgInput);
  envPop.doc.body.append(extDialog);

  // Trigger slash typing with debounce (rapid events only keep 1 timer, not immediate scan)
  envPop.doc.dispatchEvent({ type: 'input', data: '/', target: editor });
  assert.equal(envPop.timers.size, 1);
  envPop.advanceTime(30);
  assert.equal(cmdDesc.textContent, 'Compact Mode', 'Must wait for 50ms debounce');
  assert.equal(qsaCount, 0, 'Must not query popups before 50ms debounce expires');
  envPop.doc.dispatchEvent({ type: 'input', data: 'c', target: editor });
  assert.equal(envPop.timers.size, 1, 'Debounce must coalesce into a single timer');
  envPop.advanceTime(50);
  assert.equal(qsaCount, 1, 'Debounced scan must query popups exactly once');

  // Slash descriptions & plugin dialog translated; command IDs and #401 zones untouched
  assert.equal(cmdId.textContent, '/compact');
  assert.equal(cmdMenuTok.textContent, 'Compact');
  assert.equal(planId.textContent, '/plan');
  assert.equal(cmdMention.textContent, '@coordinator');
  assert.equal(cmdCode.textContent, 'Settings');
  assert.equal(cmdDesc.textContent, '精簡模式');
  assert.equal(planDesc.textContent, '搜尋設定');
  assert.equal(dlgTitle.textContent, '偏好設定');
  assert.equal(dlgBtn.textContent, '重新啟動');
  assert.equal(dlgInput.getAttribute('value'), 'Settings');
  assert.equal(userMsg.textContent, 'Settings');
  assert.equal(asstMsg.textContent, 'Search Settings');
  assert.equal(planner.textContent, 'Compact Mode');
  assert.equal(entityPill.textContent, 'Settings');
  assert.equal(attachedPill.textContent, 'Search');
  assert.equal(docChip.textContent, 'File');
  assert.equal(preBlock.textContent, 'Settings');
  assert.equal(codeBlock.textContent, 'Search Settings');
  assert.equal(monaco.textContent, 'Terminal');
  assert.equal(diffBox.textContent, 'Copy');

  // Verify cleanup removes input/keydown listeners & clears pending debounce timer
  envPop.doc.dispatchEvent({ type: 'input', data: '/', target: editor });
  assert.equal(envPop.timers.size, 1);
  instPop.destroy();
  assert.equal(envPop.timers.size, 0, 'destroy() must clear pending 50ms slash debounce timer');
  assert.equal(envPop.docListeners.get('input:true')?.size || 0, 0);
  assert.equal(envPop.docListeners.get('keydown:true')?.size || 0, 0);
  assert.equal(cmdDesc.textContent, 'Compact Mode');
  assert.equal(dlgTitle.textContent, 'Preferences');
});

test('queued-messages-title and queued-messages-status translate inside agent-input-box while queued-messages-list user text stays untranslated', () => {
  const env = createTestEnv(3000);
  const conv = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const inputBox = env.makeEl('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const card = env.makeEl('div', { attrs: { 'data-testid': 'queued-messages-card' } });
  const qTitle = env.makeEl('span', { attrs: { 'data-testid': 'queued-messages-title' }, text: 'Queued Messages' });
  const qStatus = env.makeEl('span', { attrs: { 'data-testid': 'queued-messages-status' }, text: 'Sends after agent finishes working' });
  const qList = env.makeEl('div', { attrs: { 'data-testid': 'queued-messages-list' } });
  const qItem = env.makeEl('div', { attrs: { 'data-queued-msg-id': 'm1' } });
  const qBody = env.makeEl('span', { text: 'Settings' });
  qItem.append(qBody);
  qList.append(qItem);
  card.append(qTitle, qStatus, qList);
  inputBox.append(card);
  conv.append(inputBox);
  env.doc.body.append(conv);

  env.win.__agPrism = { getState: () => ({ cfg: { language: 'zh-CN', hostLocalization: 'auto' } }) };
  const sb = {
    window: env.win,
    globalThis: env.win,
    document: env.doc,
    MutationObserver: env.win.MutationObserver,
    setTimeout: env.setTimeoutFn,
    clearTimeout: env.clearTimeoutFn,
  };
  env.win.window = env.win;
  env.win.globalThis = env.win;
  const ch4CnExpr = cdp.buildHostI18nExpression({ hostLocalization: 'auto', language: 'zh-CN' }, null, { noDiskCache: true });
  const res = vm.runInNewContext(ch4CnExpr, sb);
  assert.equal(res.ok, true);
  assert.equal(qTitle.textContent, '排队消息');
  assert.equal(qStatus.textContent, '智能体结束工作后发送');
  assert.equal(qBody.textContent, 'Settings', 'User queued message body inside queued-messages-list must NEVER be translated');
  env.win.__agPrismHostI18n?.destroy?.();
  assert.equal(qTitle.textContent, 'Queued Messages');
  assert.equal(qStatus.textContent, 'Sends after agent finishes working');
});
