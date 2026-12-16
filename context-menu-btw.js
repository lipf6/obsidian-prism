// Ch16 Context Menu, /btw & Turn Bar
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;
  const NS = 'http://www.w3.org/2000/svg', PO_ID = 'ag-prism-overlay-portal';
  const NO_TR = 'translate:no,data-no-translate:true,data-ag-localization-skip:true,data-agy-no-translate:true,data-antigravity-zh-skip:1,data-ag-no-i18n:1,data-agi18n-ignore:true,data-ag-owned:1'.split(',').map((s) => s.split(':'));
  const CMDS = new Set(['/compact', '/learn', '/grill-me', '/plan']);
  const CONV = '[data-testid="conversation-view"]', BOX = '[data-testid="agent-input-box"]', CE = '[contenteditable="true"]';
  const SIDE = '[data-side-panel-focus-scope="true"],[data-testid="side-question-panel"]';
  const SIDE_IN = '[data-side-panel-focus-scope="true"] ' + CE + ',[data-testid="side-question-panel"] ' + CE;
  const SLASH = '[id^="typeahead-item-"][role="option"],[role="listbox"] [role="option"],[data-testid="slash-command-menu"] [role="option"]';
  const SEND = '[data-testid="input-send-button"],[data-testid="send-button"],' + BOX + ' button[type="submit"]';
  const FB_ICONS = { copy: ['M9 9h11v11H9z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'], btw: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'], sparkle: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z'], chev: ['M9 18l6-6-6-6'] };
  const safe = (f) => { try { return f(); } catch {} }, stop = (e) => { e?.preventDefault?.(); e?.stopPropagation?.(); }, isFld = (e) => /^(INPUT|TEXTAREA)$/i.test(e?.tagName || '');
  const sa = (el, o) => { if (el?.setAttribute) for (const k in o) el.setAttribute(k, o[k]); return el; }, ga = (el, k) => el?.getAttribute?.(k);
  const noTr = (el) => { if (el?.setAttribute) for (let i = 0; i < NO_TR.length; i++) el.setAttribute(NO_TR[i][0], NO_TR[i][1]); return el; };
  const clip = (r, m = 8000, q) => { let t = String(r ?? '').replace(/\r\n?/g, '\n').trim(); if (q) t = t.replace(/\n{3,}/g, '\n\n'); return t.length > m ? t.slice(0, q ? m - 3 : m) + (q ? '...' : '') : t; };
  const toEl = (n) => (n?.nodeType === 1 || typeof n?.tagName === 'string' ? n : n?.parentElement || null);
  const isEditable = (n) => { const e = toEl(n); return !!(e && (isFld(e) || e.isContentEditable === true || e.closest?.(CE + ',input,textarea'))); };

function createContextMenuController(env = {}) {
const doc = env.doc || G.document || null, win = env.win || G.window || null, nav = env.nav || win?.navigator || G.navigator || null, W = win || G, de = doc?.documentElement;
const qs = (s, r = doc) => r?.querySelector?.(s) || null, qa = (s, r = doc) => r?.querySelectorAll?.(s) || [], getSel = () => win?.getSelection?.() || doc?.getSelection?.();
const stepMs = env.stepDelayMs >= 0 ? +env.stepDelayMs : 40, toastMs = env.toastDurationMs >= 100 ? +env.toastDurationMs : 2600;
const setT = env.setTimeout || ((f, m) => W.setTimeout(f, m)), clrT = env.clearTimeout || ((i) => W.clearTimeout(i));
const reqRaf = env.requestAnimationFrame || (win?.requestAnimationFrame && ((f) => win.requestAnimationFrame(f))), cxlRaf = env.cancelAnimationFrame || (win?.cancelAnimationFrame && ((i) => win.cancelAnimationFrame(i)));
const mod = (k, ek) => env[ek] || win?.[k] || G[k] || null, i18nMod = () => mod('__agPrismContextMenuI18n', 'i18n'), zMod = () => mod('__agPrismContextMenuZones', 'zones');
const rLg = (raw) => { const m = i18nMod(); return raw && raw !== 'auto' ? (m?.normalizeLang ? m.normalizeLang(raw, win) : String(raw)) : (m?.resolveLang ? m.resolveLang(doc, win, { language: raw }) : 'en'); };
const tr = (k, v, fb) => i18nMod()?.t?.(lang, k, v) ?? fb ?? k;
let enabled = env.enabled !== false, turnBarOn = env.turnBarEnabled !== false && env.turnBarEnabled !== 'off', dead = false, bound = false, oBnd = false, sBusy = false;
let lang = rLg(env.lang || 'auto'), mLvl = String(env.motionLevel || ga(de, 'data-ag-cs-motion') || 'ultra');
let menuEl = null, subEl = null, subTid = null, toastEl = null, toastTid = null, styleEl = null, tbCtl = null;
let curSel = '', items = [], actI = -1, lPos = null, rawPos = null, aZone = null;
const clean = new Set(), fail = (reason, ex) => ({ ok: false, reason, ...ex }), inSide = (el) => !!el?.closest?.(SIDE);
const vp = () => [+(win?.innerWidth || de?.clientWidth || 1280), +(win?.innerHeight || de?.clientHeight || 800)];
const defer = (fn, ms) => { let c; const r = ms < 0 && reqRaf, run = () => { clean.delete(c); if (!dead) fn(); }, id = r ? reqRaf(run) : setT(run, ms < 0 ? Math.min(16, stepMs) : ms); clean.add(c = () => (r ? cxlRaf?.(id) : clrT(id))); return c; };
const waitStep = () => new Promise((r) => { let c; const id = setT(() => { clean.delete(c); r(); }, stepMs); clean.add(c = () => { clrT(id); r(); }); });
const mk = (t, txt) => { const n = doc.createElement(t); if (txt != null) n.textContent = String(txt); return n; }, iMap = () => mod('__agPrismContextMenuIcons', 'icons') || FB_ICONS;
const infI = (id, ex, map) => { const fn = mod('__agPrismContextMenuInferIcon', 'inferIcon'); return fn ? fn(id, ex, map) : (ex && map?.[ex] ? ex : /copy/i.test(id) ? 'copy' : /btw/i.test(id) ? 'btw' : 'sparkle'); };
const mkSvg = (name, sz = 15) => {
  if (!doc?.createElementNS) return mk('span');
  const map = iMap(), svg = sa(doc.createElementNS(NS, 'svg'), { width: String(sz), height: String(sz), viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  for (const d of map[name] || FB_ICONS[name] || FB_ICONS.sparkle) svg.appendChild(sa(doc.createElementNS(NS, 'path'), { d }));
  return svg;
};
const mkSty = () => {
  const css = mod('__agPrismContextMenuCss', 'css') || '', sid = mod('__agPrismContextMenuStyleId', 'styleId') || 'ag-prism-ctx-menu-css';
  if (!css || !doc?.createElement) return null;
  let st = doc.getElementById?.(sid);
  if (!st) { st = noTr(mk('style')); st.id = sid; st.textContent = css; (doc.head || de || doc.body)?.appendChild?.(st); } else if (st.textContent !== css) st.textContent = css;
  return (styleEl = st);
};
const getPo = () => {
  const b = doc?.body; if (!b) return null;
  let p = doc.getElementById?.(PO_ID) || qs('#' + PO_ID, b);
  if (!p && doc.createElement) { p = sa(noTr(mk('div')), { id: PO_ID }); if (p.style) p.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9990;contain:layout style'; b.appendChild(p); }
  return p || b;
};
const clrToast = () => { if (toastTid) { safe(toastTid); clean.delete(toastTid); toastTid = null; } safe(() => toastEl?.remove()); toastEl = null; };
const toast = (msg, tone = 'info') => {
  const host = getPo(); if (dead || !host || !msg) return;
  clrToast();
  const el = sa(noTr(mk('div', msg)), { class: 'ag-cs-ctx-toast', role: 'status', 'aria-live': 'polite', 'data-tone': tone });
  host.appendChild(el); toastEl = el;
  toastTid = defer(() => { toastTid = null; if (toastEl === el) { safe(() => el.remove()); toastEl = null; } }, toastMs);
};
const fSt = () => safe(() => {
  if (!doc) return null;
  const pick = (f) => [f?.memoizedProps?.value?.store, f?.pendingProps?.value?.store, f?.memoizedProps?.store].find((s) => s?.dispatch && s?.getState);
  const seen = new WeakSet(), q = [], add = (x) => { if (x && typeof x === 'object' && !seen.has(x)) { seen.add(x); q.push(x); } };
  for (const r of [qs(CONV), doc.getElementById?.('root'), doc.body?.firstElementChild, doc.body]) {
    if (!r) continue;
    for (const k of Object.keys(r)) {
      if (!/^__react(?:Fiber|Container)\$/.test(k)) continue;
      const v = r[k];
      for (const s0 of [v?.current, v?.stateNode?.current, v]) {
        if (!s0 || typeof s0 !== 'object') continue;
        for (let c = s0, d = 0; c && d < 512 && !seen.has(c); c = c.return, d++) { seen.add(c); const st = pick(c); if (st) return st; if (c === s0) { add(c.child); add(c.sibling); } }
      }
    }
  }
  for (let i = 0; i < q.length && i < 6000; i++) { const f = q[i], st = pick(f); if (st) return st; add(f.child); add(f.sibling); }
  return null;
}) || null;
const gCid = (el) => {
  const b = safe(() => mod('__agPrismHostLsBridge', 'bridge')?.readCascadeId?.(el)); if (b) return b;
  const a = el?.closest?.('[data-cascade-id]') || qs(CONV + ' [data-cascade-id],' + CONV + '[data-cascade-id]');
  const ac = String(ga(a, 'data-cascade-id') || a?.dataset?.cascadeId || '').trim(); if (ac) return ac;
  const m = String((env.loc || win?.location || G.location)?.pathname || '').match(/\/c\/([^/?#]+)/);
  if (m?.[1]) return safe(() => decodeURIComponent(m[1])) || m[1];
  const row = qs('[data-testid="conversation-row-sidebar"][data-selected="true"]') || qs('[data-cascade-id]');
  return String(ga(row, 'data-cascade-id') || row?.dataset?.cascadeId || '').trim();
};
const ddMod = () => mod('__agPrismComposerDraftsDom', 'draftDom'), edTxt = (ed) => String(isFld(ed) ? (ed.value ?? '') : (ed.textContent ?? '')).replace(/\u200B/g, '').trim();
const chkEd = (ed, rootEl, ex) => !ed ? (toast(tr('noComposer', null, 'Composer not found'), 'warn'), { err: fail('no-composer', ex) }) : edTxt(ed) ? (toast(tr('draftBusy', null, 'Draft in composer; send or clear first'), 'warn'), { err: fail('draft-not-empty', ex) }) : { ed, rootEl };
const findEmp = (ex) => chkEd([qs(BOX + ' ' + CE + ',' + BOX + ' textarea'), qs(CE, doc?.getElementById?.('antigravity.agentSidePanelInputBox')), safe(() => qs('#antigravity\\.agentSidePanelInputBox ' + CE))].find((el) => el && !inSide(el)), null, ex);
const findActEmp = async (ex) => {
  const dd = ddMod(), hit = await dd?.findActiveComposerEditor?.(doc, win);
  if (!hit?.editor || inSide(hit.editor)) return findEmp(ex);
  return (dd.readEditorPlainText?.(hit.editor) ?? edTxt(hit.editor)).trim() ? (toast(tr('draftBusy', null, 'Draft in composer; send or clear first'), 'warn'), { err: fail('draft-not-empty', ex) }) : { ed: hit.editor, rootEl: hit.rootEl };
};
const fireEvt = (ed, ctor, type, init) => {
  if (!ed?.dispatchEvent) return;
  const C = win?.[ctor] || G[ctor], E = win?.Event || G.Event;
  let ev = (C && safe(() => new C(type, init))) || (E && safe(() => new E(type, init))) || { type };
  for (const k in init) if (!(k in ev)) safe(() => (ev[k] = init[k]));
  safe(() => ed.dispatchEvent(ev));
};
const insT = (ed, text) => {
  if (!ed || !text) return;
  const dd = ddMod(); safe(() => mod('__agPrismStrictInputFocus', 'strictFocus')?.allowReturnFocus?.(doc, ed, 280));
  if (typeof dd?.appendEditorPlainText === 'function' && dd.appendEditorPlainText(win, doc, ed, text)) return;
  safe(() => ed.focus?.()); let emit = 0;
  if (isFld(ed)) {
    const v = String(ed.value || '') + text, d = safe(() => Object.getOwnPropertyDescriptor(W['HTML' + (/^I/i.test(ed.tagName) ? 'Input' : 'TextArea') + 'Element']?.prototype, 'value'));
    if (d?.set) safe(() => d.set.call(ed, v)); else ed.value = v;
    fireEvt(ed, 'InputEvent', 'input', { bubbles: true, inputType: 'insertText', data: text });
  } else {
    safe(() => { const s = getSel(), r = s?.removeAllRanges && doc?.createRange?.(); if (r) { r.selectNodeContents(ed); r.collapse(false); s.removeAllRanges(); s.addRange(r); } });
    if (safe(() => doc?.execCommand?.('insertText', false, text)) !== true) { ed.textContent = String(ed.textContent || '') + text; fireEvt(ed, 'InputEvent', 'input', { bubbles: true, inputType: 'insertText', data: text }); }
  }
};
const runBtw = (selTxt = '', targetEl = null) => {
  if (dead) return fail('destroyed');
  const rawT = clip(selTxt), inAux = targetEl?.closest?.('[data-side-panel-body],[data-testid="artifact-view"],[data-markdown-root]');
  const mdT = inAux ? clip(qs('[data-testid="artifact-editor-header"] h1,[data-side-panel-strip] [aria-selected="true"],[data-markdown-root] h1')?.textContent || '', 60) : '';
  const text = rawT && mdT && !rawT.startsWith('[') ? `[${mdT}]\n${rawT}` : rawT, store = fSt();
  const tryBtn = () => { const b = text && qs('[data-testid="selection-btw-button"]'); return b?.click && safe(() => (b.click(), 1)) ? { ok: true, mode: 'native-button', quoted: true } : null; };
  if (store) {
    const cid = gCid(targetEl);
    if (!cid) return tryBtn() || (toast(tr('noConv', null, 'Open a conversation first'), 'warn'), fail('no-cascade-id', { mode: 'no-conversation' }));
    const ps = { kind: 'cascadeId', cascadeId: cid }, pl = { panelScope: ps, content: { type: 'sideQuestionView', sideQuestionView: {} }, tabId: 'side_question__draft' };
    const hasGet = typeof store.getState === 'function', s0 = hasGet ? safe(() => store.getState()) : null;
    let n = 0, qOk = false;
    for (const [type, payload] of [['sidePanelV2/setContent', pl], ['sidePanel/setContent', pl], ['sidePanel/setSidePanelOpen', { panelScope: ps, isOpen: true }], ...(text ? [['sideQuestion/enqueueDraftSideQuestionQuote', { parentCascadeId: cid, text }]] : [])]) {
      if (safe(() => (store.dispatch({ type, payload }), 1))) { n++; if (type === 'sideQuestion/enqueueDraftSideQuestionQuote') qOk = true; }
    }
    if (n > 0 && (!hasGet || safe(() => store.getState()) !== s0 || qs(SIDE))) {
      const loc = env.loc || win?.location || G.location;
      if (win?.history?.pushState && loc?.href) safe(() => { const u = new URL(loc.href); if (u.searchParams.get('tab') !== 'side_question__draft') { u.searchParams.set('tab', 'side_question__draft'); win.history.pushState({ agPrismBtw: 1 }, '', u.pathname + u.search + u.hash); const PE = win.PopStateEvent || G.PopStateEvent || win.Event || G.Event; win.dispatchEvent?.(new PE('popstate')); } });
      const SQ = '[data-testid="side-question-tab-composer"]', SP = '[data-testid="side-question-panel"]';
      const fSe = () => qs(SQ + ' [data-lexical-editor="true"],' + SQ + ' ' + CE + ',' + SP + ' [data-lexical-editor="true"],' + SP + ' ' + CE + ',' + SP + ' textarea') || qs(SIDE_IN);
      const hasPill = () => qs('[data-testid="quote-scope-pill"],[data-testid="side-question-quote-pill"]', doc);
      let tries = 0;
      const poll = () => {
        if (dead) return;
        const el = fSe();
        if (el) { safe(() => el.focus?.()); if (!text || qOk || hasPill() || edTxt(el)) return; ddMod()?.insertNativeQuotePill?.(win, doc, el, text); safe(() => el.focus?.()); return; }
        if (++tries < 15) defer(poll, 40);
      };
      defer(poll, -1);
      return { ok: true, mode: 'redux', cascadeId: cid, quoted: !!text };
    }
  }
  const nb = tryBtn(); if (nb) return nb;
  const { ed, err } = findEmp({ mode: 'fallback-composer' }); if (err) return err;
  if (text && ed.__lexicalEditor && ddMod()?.insertNativeQuotePill) { insT(ed, '/btw '); if (!ddMod().insertNativeQuotePill(win, doc, ed, text)) insT(ed, clip(text, 1200, 1)); }
  else insT(ed, text ? '/btw ' + clip(text, 1200, 1) : '/btw ');
  return { ok: true, mode: 'fallback-composer', quoted: !!text };
};
const runCmd = async (cmd, selTxt = '') => {
  if (dead) return fail('destroyed');
  const raw = String(cmd || '').trim().toLowerCase(), norm = raw[0] === '/' ? raw : '/' + raw, cx = { command: norm };
  if (norm === '/btw') return runBtw(selTxt);
  if (!CMDS.has(norm)) return fail('unsupported-command', cx);
  if (sBusy) return fail('busy', cx);
  sBusy = true;
  try {
    const { ed, rootEl, err } = await findActEmp(cx); if (err) return err;
    const scid = gCid(ed), guard = () => (dead ? fail('destroyed', cx) : ed.isConnected === false || (scid && gCid() !== scid) ? fail('session-changed', cx) : null), quote = norm === '/compact' ? '' : clip(selTxt, 1200, 1);
    insT(ed, norm);
    const bare = norm.slice(1), re = new RegExp('(?:^|\\s)/?' + bare.replace('-', '\\-') + '(?:\\s|$)', 'i');
    let opt = null, pickEl = null;
    for (let t = 0; t < 10 && !opt; t++) {
      await waitStep(); const ab = guard(); if (ab) return ab;
      for (const o of qa(SLASH)) {
        if (ga(o, 'aria-disabled') === 'true' || qs('[data-testid="menu-category-row"],[aria-disabled="true"]', o)) continue;
        const le = qs('[data-testid="menu-option-label"]', o);
        if (le) { const lv = String(le.textContent || '').trim().toLowerCase(); if (lv === bare || lv === norm) { opt = o; pickEl = le; break; } continue; }
        const lbl = String(o.textContent || ga(o, 'data-value') || '').trim();
        if (re.test(lbl)) { opt = o; break; }
        if (!opt && lbl.toLowerCase().includes(norm)) opt = o;
      }
    }
    pickEl = pickEl || opt; const picked = !!pickEl?.click;
    if (picked) safe(() => pickEl.click());
    else { const cur = edTxt(ed).toLowerCase(); if (cur.startsWith(norm) && cur.slice(norm.length).trimStart().startsWith(norm)) return fail('duplicate-command', cx); }
    if (quote) { if (picked) { await waitStep(); const ab = guard(); if (ab) return ab; } insT(ed, '\n' + quote); }
    await waitStep(); const ab = guard(); if (ab) return ab;
    let sb = null;
    for (const sc of [rootEl, ed.closest?.(BOX), doc]) { if (!sc) continue; for (const b of qa(SEND, sc)) if (!inSide(b) && !b.disabled && ga(b, 'aria-disabled') !== 'true' && !b.hasAttribute?.('disabled')) { sb = b; break; } if (sb) break; }
    let sm = 'enter-key';
    if (sb?.click) { safe(() => sb.click()); sm = 'click-send-button'; } else fireEvt(ed, 'KeyboardEvent', 'keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true });
    return { ok: true, command: norm, pickedFromMenu: picked, hasQuote: !!quote, submitMethod: sm };
  } finally { sBusy = false; }
};
const cpSel = async (text) => {
  if (!text) return false;
  const fin = (ok) => (ok && toast(tr('copied', null, 'Copied'), 'ok'), ok);
  if (env.copyText) return fin((await env.copyText(text)) !== false);
  if (nav?.clipboard?.writeText) { try { await nav.clipboard.writeText(text); return fin(true); } catch {} }
  const host = getPo(); if (!host || !doc.execCommand) return false;
  const ta = sa(mk('textarea'), { readonly: 'true' }); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none'; host.appendChild(ta);
  try { ta.select?.(); return fin(!!doc.execCommand('copy')); } catch { return false; } finally { safe(() => ta.remove()); }
};
const clrSubT = () => { if (subTid) { safe(subTid); clean.delete(subTid); subTid = null; } };
const closeSub = (imm = false) => {
  clrSubT(); const prev = subEl; subEl = null; if (!prev) return;
  if (imm || mLvl === 'off' || typeof W.getComputedStyle !== 'function') { safe(() => prev.remove()); return; }
  safe(() => prev.setAttribute('data-closing', '1')); defer(() => safe(() => prev.remove()), 100);
};
const setActive = (idx) => { if (!items.length) { actI = -1; return; } actI = ((idx % items.length) + items.length) % items.length; items.forEach((it, i) => { if (i === actI) { it.el.setAttribute('data-active', '1'); safe(() => it.el.focus?.()); } else it.el.removeAttribute('data-active'); }); };
const onOtherOpen = (ev) => safe(() => { if (ev?.detail?.source !== 'btw') close(); });
const emitOpen = () => safe(() => { W.__agPrismInlineDiff?.closeMenuIfOpen?.(); const CE = W.CustomEvent || (typeof CustomEvent === 'function' ? CustomEvent : null); win?.dispatchEvent?.(CE ? new CE('ag-prism:ctx-open', { detail: { source: 'btw' } }) : { type: 'ag-prism:ctx-open', detail: { source: 'btw' } }); });
const tOpen = (on) => { if (oBnd === on) return; oBnd = on; const m = on ? 'addEventListener' : 'removeEventListener'; for (const [t, e, f, o] of [[doc, 'mousedown', onOut, true], [doc, 'keydown', onKey, true], [doc, 'scroll', onScr, { capture: true, passive: true }], [win, 'blur', close], [win, 'resize', close], [win, 'ag-prism:ctx-open', onOtherOpen]]) t?.[m]?.(e, f, o); };
const close = (imm = false) => {
  tOpen(false); closeSub(true); const prev = menuEl; menuEl = null; items = []; actI = -1; curSel = ''; lPos = null; rawPos = null; aZone = null;
  qa('.ag-cs-ctx-menu[data-closing="1"],.ag-cs-ctx-submenu[data-closing="1"]').forEach((n) => safe(() => n.remove()));
  if (!prev) return;
  if (imm || mLvl === 'off' || typeof W.getComputedStyle !== 'function') { safe(() => prev.remove()); return; }
  safe(() => prev.setAttribute('data-closing', '1')); defer(() => safe(() => prev.remove()), 115);
};
const runAct = (fn) => (e) => { stop(e); close(); const r = safe(() => fn?.()); if (typeof r?.catch === 'function') r.catch(() => {}); };
const mkBox = (cls, extra) => { const b = sa(noTr(mk('div')), { class: cls, role: 'menu', 'data-ag-prism-ctx-menu': '1', 'data-ag-cs-prism-box': '1', 'data-ag-cs-prism-reflect': 'bottom', ...extra }); b.addEventListener('mousedown', (e) => e.preventDefault?.()); return b; };
const mkRowBtn = (row, sz = 14) => { const b = sa(mk('button'), { class: 'ag-cs-ctx-item', role: 'menuitem', 'data-ctx-action': row.id, type: 'button' }); if (row.disabled) b.disabled = true; b.appendChild(mkSvg(infI(row.id, row.icon, iMap()), sz)); const l = mk('span', row.label || row.id); l.className = 'ag-cs-ctx-lbl'; b.appendChild(l); return b; };
const openSub = (ab, list) => {
  closeSub(true); if (!menuEl || !list?.length) return;
  const sub = mkBox('ag-cs-ctx-submenu');
  for (const s of list) { const sb = mkRowBtn(s, 14); sb.addEventListener('click', runAct(s.run)); sub.appendChild(sb); }
  (getPo() || doc.body).appendChild(sub);
  const [vw, vh] = vp(), mr = menuEl.getBoundingClientRect?.() || { left: 80, right: 320, top: 80 }, ar = ab.getBoundingClientRect?.() || { top: mr.top }, sr = sub.getBoundingClientRect?.(), sw = Math.round(sr?.width > 0 ? sr.width : 210), sh = Math.round(sr?.height > 0 ? sr.height : list.length * 36 + 12), mL = lPos ? lPos.left : mr.left, mR = lPos ? lPos.left + lPos.width : mr.right, left = mR + 6 + sw <= vw - 8 ? mR + 6 : Math.max(8, mL - sw - 6), top = Math.max(8, Math.min(ar.top - 4, vh - sh - 8));
  if (sub.style) Object.assign(sub.style, { left: left + 'px', top: top + 'px' });
  subEl = sub; safe(() => win?.__agPrismRim?.mountNewBoxes?.());
};
const fbSpec = (sel) => {
  const hs = !!sel, qa = hs ? [{ id: 'copy', icon: 'copy', label: tr('copy', null, 'Copy'), run: () => cpSel(sel) }] : [];
  const list = [{ id: 'btw', icon: 'btw', label: tr(hs ? 'btwSel' : 'btwPlain', null, hs ? 'Ask /btw on selection' : 'Open side chat'), run: () => runBtw(sel) }];
  return { zone: 'conversation', kind: hs ? 'selection' : 'plain', lang, quickActions: qa, items: list, totalRows: (qa.length ? 1 : 0) + list.length, hasShiftFooter: false };
};
const capRng = (s, t) => safe(() => { const r = s?.rangeCount > 0 ? s.getRangeAt(0) : null; return r && (!t || t.contains?.(r.startContainer) || isEditable(r.startContainer)) ? (r.cloneRange?.() || r) : null; }) || null;
const openAt = (x, y, opts = {}) => {
if (dead || !doc?.body) return null;
close(true); mkSty(); emitOpen(); if (opts.lang) lang = rLg(opts.lang);
const s = getSel(), sr = opts.savedRange !== undefined ? opts.savedRange : capRng(s, opts.target);
const autoSel = !s || s.isCollapsed || (s.anchorNode && isEditable(s.anchorNode)) ? '' : clip(s.toString?.()), sel = opts.selectedText !== undefined ? clip(opts.selectedText) : autoSel;
curSel = sel; rawPos = [x, y]; let spec = opts.spec || null;
if (!spec) {
  const zm = zMod(), ctx = opts.ctx || (opts.target && zm?.detectContextZone?.(opts.target, sel, { doc, win, savedRange: sr }));
  if (ctx && sr && !ctx.savedRange) ctx.savedRange = sr;
  spec = ctx && zm?.buildMenuSpec ? zm.buildMenuSpec(ctx, { doc, win, cfg: { language: lang }, triggerBtw: runBtw, triggerSlash: runCmd, onToast: toast, portal: getPo(), onAuxAction: env.onAuxAction || win?.__agPrismOmni?.handleAuxAction }) : fbSpec(sel);
}
if (!spec) return null;
aZone = spec.zone || 'conversation';
const el = mkBox('ag-cs-ctx-menu', { tabindex: '-1', 'data-ag-cs-ctx-mode': sel ? 'selection' : 'plain', 'data-ag-cs-ctx-zone': aZone, 'data-ag-cs-ctx-lang': lang });
const qaList = Array.isArray(spec.quickActions) ? spec.quickActions.slice(0, 4) : [], qaIds = new Set(qaList.map((q) => q.id)), rows = (Array.isArray(spec.items) ? spec.items : []).filter((r) => r && (r.separator || !qaIds.has(r.id))).slice(0, 9);
items = [];
if (qaList.length) {
  const rail = sa(mk('div'), { class: 'ag-cs-ctx-rail', role: 'group' });
  for (const q of qaList) { const qb = sa(mk('button'), { class: 'ag-cs-ctx-rail-btn', role: 'menuitem', 'data-ctx-action': q.id, type: 'button', title: q.label || q.id, 'aria-label': q.label || q.id }); qb.appendChild(mkSvg(infI(q.id, q.icon, iMap()), 14)); qb.addEventListener('click', runAct(q.run)); rail.appendChild(qb); }
  el.appendChild(rail); if (rows.length) el.appendChild(sa(mk('div'), { role: 'separator' }));
}
for (const row of rows) {
  if (row.separator) { el.appendChild(sa(mk('div'), { role: 'separator' })); continue; }
  const btn = mkRowBtn(row, 14), idx = items.length;
  if (row.submenu?.length) { btn.appendChild(sa(mkSvg('chev', 13), { class: 'ag-cs-ctx-chev' })); btn.setAttribute('aria-haspopup', 'menu'); btn.onmouseenter = () => { setActive(idx); clrSubT(); subTid = defer(() => { subTid = null; openSub(btn, row.submenu); }, 140); }; btn.addEventListener('click', (e) => { stop(e); clrSubT(); openSub(btn, row.submenu); }); }
  else { btn.onmouseenter = () => { setActive(idx); closeSub(); }; btn.addEventListener('click', runAct(row.run)); }
  items.push({ id: row.id, el: btn, row }); el.appendChild(btn);
}
(getPo() || doc.body).appendChild(el); menuEl = el;
const [vw, vh] = vp(), rc = el.getBoundingClientRect?.(), w = Math.round((el.offsetWidth > 0 ? el.offsetWidth : rc?.width) || 216), h = Math.round((el.offsetHeight > 0 ? el.offsetHeight : rc?.height) || (rows.length * 30 + (qaList.length ? 40 : 14)));
const fit = (v, sz, lim) => { const n = +v || 0, f = n + sz + 8 > lim; return [Math.round(Math.max(8, Math.min(f ? n - sz : n, Math.max(8, lim - sz - 8)))), f]; };
const [left, flipX] = fit(x, w, vw), [top, flipY] = fit(y, h, vh);
if (flipY) el.setAttribute('data-ag-ctx-dir', 'up');
Object.assign(el.style, { left: left + 'px', top: top + 'px', transformOrigin: (flipX ? '100%' : '0%') + ' ' + (flipY ? '100%' : '0%') });
lPos = { left, top, width: w, height: h, flipX, flipY }; tOpen(true); safe(() => win?.__agPrismRim?.mountNewBoxes?.()); return el;
};
const onCtx = (ev) => safe(() => {
if (dead || !enabled || !ev || ev.shiftKey || ev.defaultPrevented) return;
const el = toEl(ev.target); if (!el) return;
const s = getSel(), sr = capRng(s, el), zm = zMod(), ctx = zm?.detectContextZone?.(el, s, { doc, win, clientX: ev.clientX, clientY: ev.clientY, savedRange: sr, composedPath: safe(() => ev.composedPath?.()) || null }) || null;
if (zm?.detectContextZone ? !ctx : (!el.closest?.(CONV) || el.isContentEditable)) return;
ev.preventDefault?.(); ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
openAt(ev.clientX, ev.clientY, { target: el, savedRange: sr, ...(ctx ? { ctx, selectedText: ctx.selectedText } : null) });
});
const onOut = (ev) => safe(() => { const t = ev?.target; if (menuEl && !(t && (menuEl.contains?.(t) || subEl?.contains?.(t)))) close(); });
const onScr = (ev) => safe(() => { if (menuEl && ev?.target !== menuEl && ev?.target !== subEl) close(); });
const onKey = (ev) => safe(() => {
  if (!isOpen() || !ev) return;
  const k = ev.key, nm = { Home: 0, End: items.length - 1, ArrowDown: actI < 0 ? 0 : actI + 1, ArrowUp: actI < 0 ? items.length - 1 : actI - 1 };
  if (k === 'Escape') { stop(ev); close(); } else if (k === 'ArrowLeft' && subEl) { stop(ev); closeSub(); }
  else if (k === 'ArrowRight' && items[actI]?.row?.submenu) { stop(ev); clrSubT(); openSub(items[actI].el, items[actI].row.submenu); }
  else if (k in nm) { ev.preventDefault?.(); setActive(nm[k]); } else if ((k === 'Enter' || k === ' ') && items[actI]) { stop(ev); items[actI].el.click(); }
});
const ctxTarget = () => (win && typeof win.addEventListener === 'function' ? win : doc);
const toggleCtx = (on) => { if (bound === on || (on && (dead || !ctxTarget()))) return; bound = on; ctxTarget()?.[on ? 'addEventListener' : 'removeEventListener']?.('contextmenu', onCtx, { capture: true }); };
const syncTurnBar = () => {
  const cf = safe(() => (win?.__agPrism || G.__agPrism)?.getState?.()?.cfg?.codexFlow);
  if (dead || !enabled || !turnBarOn || cf === 'off' || cf === false) { safe(() => tbCtl?.destroy?.()); tbCtl = null; return; }
  const tbm = mod('__agPrismContextMenuTurnBar', 'turnBar'); if (!tbm?.createTurnBarController || !doc?.body) return;
  if (!tbCtl) tbCtl = tbm.createTurnBarController({ win, doc, getLang: () => lang, onToast: toast, triggerBtw: runBtw, triggerSlash: runCmd }); else tbCtl.sync();
};
const isOpen = () => !!(menuEl && menuEl.isConnected !== false), isActive = () => !dead && enabled;
const getState = () => ({ enabled, destroyed: dead, open: isOpen(), active: isActive(), zone: aZone, lang, motionLevel: mLvl, selectedText: curSel, position: lPos ? { ...lPos } : null, actions: items.map((it) => it.id), activeIndex: actI, listenerBound: bound });
const sync = (opts = {}) => {
  if (dead) return getState();
  const prev = lang;
  if (opts) {
    if ('enabled' in opts) enabled = opts.enabled !== false && opts.enabled !== 'off';
    if ('turnBarEnabled' in opts) turnBarOn = opts.turnBarEnabled !== false && opts.turnBarEnabled !== 'off';
    if (opts.lang) lang = rLg(opts.lang);
    if (opts.motionLevel) mLvl = String(opts.motionLevel);
  }
  if (enabled) { mkSty(); toggleCtx(true); syncTurnBar(); if (menuEl && rawPos && lang !== prev) openAt(rawPos[0], rawPos[1], { selectedText: curSel }); } else { close(); toggleCtx(false); syncTurnBar(); }
  return getState();
};
const destroy = () => {
  if (dead) return;
  dead = true; enabled = false; sBusy = false; close(true); clrToast(); toggleCtx(false); safe(() => tbCtl?.destroy?.()); tbCtl = null;
  clean.forEach((f) => safe(f)); clean.clear(); qa('.ag-cs-ctx-menu,.ag-cs-ctx-submenu,.ag-cs-ctx-toast').forEach((n) => safe(() => n.remove())); safe(() => styleEl?.remove?.()); styleEl = null;
  const pr = doc?.getElementById?.(PO_ID) || qs('#' + PO_ID); if (pr && !pr.children?.length) safe(() => pr.remove());
};
if (doc && enabled) { mkSty(); toggleCtx(true); syncTurnBar(); }
return { sync, destroy, isOpen, isActive, getState, openAt, close, triggerBtw: runBtw, triggerSlashCommand: runCmd };
}
safe(() => G.__agPrismContextMenu?.destroy?.());
const api = Object.assign(createContextMenuController(), { createContextMenuController });
G.__agPrismContextMenu = G.__agPrismContextMenuBtw = api;
if (G.window && G.window !== G) G.window.__agPrismContextMenu = G.window.__agPrismContextMenuBtw = api;
if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
