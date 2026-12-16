// Obsidian Prism — Ch23 Prompt Enhancer Client（极简零面板一键折耳 / 原地流式替换 / 后台不断流 / 合法回焦）
// 单一来源：样式 / Shadow DOM / 双态定位 / 宿主发现归 panel.js，文案与错误码归 i18n.js
(function (root) {
 'use strict';
 const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
 if (!G) return;
 const MAX_REQUEST_CHARS = 10000, UNDO_STORAGE_KEY = 'agPrism.promptEnhancer.undo.v1';
 const PRESET_STORAGE_KEY = 'agPrism.promptEnhancer.preset.v1', VALID_PRESETS = new Set(['concise', 'architecture', 'debug', 'elaborate']);
 const MAX_UNDO_ENTRIES = 24, HTML_ATTR = 'data-ag-prism-prompt-enhancer';
 // @host-compat composerEditor / composerFooter / conversationView (src/compat/host-selectors.cjs)
 const T = (fn) => { try { return fn(); } catch {} }, isFn = (v) => typeof v === 'function', isStr = (v) => typeof v === 'string';
 const panelApi = () => G.__agPrismPromptEnhancerPanelFactory || (typeof require === 'function' ? T(() => require('./prompt-enhancer-panel.js')) : null) || {};
 const sanitizeEnhancedText = (raw) => T(() => panelApi().sanitizeEnhancedText(raw)) || '';
 const normCmp = (v) => (isStr(v) ? v.replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n') : ''), sameEditorText = (a, b) => normCmp(a) === normCmp(b);
 const allowFocusReturn = (doc, win, ed) => T(() => (win?.__agPrismStrictInputFocus || G.__agPrismStrictInputFocus)?.allowReturnFocus?.(doc, ed, 250));
 const armTimer = (fn, ms) => { const t = setTimeout(fn, ms); t?.unref?.(); return t; };
 const fail = (reason, extra) => (extra ? { ok: false, reason, ...extra } : { ok: false, reason });
 const VIEW_SEL = '[data-testid="conversation-view"],[data-cascade-id],.agy-conversation,[data-testid="chat-panel"]';
 const TURN_SEL = '[data-testid="user-message-content"],[data-testid="user-message-bubble"],[data-testid="planner-response-text"],[data-testid="agent-response"]';
 const CTX_SKIP_SEL = '[data-testid="worked-for-collapsible"],[data-testid="tool-group-collapsible"],[data-testid="changed-files-card"],[data-testid="user-message-actions"],[data-testid="step-plan"],.ag-prism-thought-overlay,.ag-prism-thought-raw-toggle,[data-testid="prism-followup-cards"],button,script,style,svg,[aria-hidden="true"],[data-message-type="reasoning"],[data-testid*="reasoning"],[data-testid*="tool"],[hidden],[inert],[data-testid="prism-prompt-enhancer-panel"],[data-testid="prism-prompt-enhancer-suite"],[data-ag-prism-pe-owned="1"],[data-ag-prism-suggester-owned="1"],[data-side-panel-focus-scope="true"],[data-testid="side-question-panel"],[data-testid="subagent-tab-conversation"]';
 const CTX_STREAM_SEL = '[aria-busy="true"],[data-is-streaming="true"],[data-streaming="true"],[data-message-status="in_progress"],[data-status="streaming"]';
 const BLOCK_TAG_RE = /^(?:P|DIV|LI|PRE|H[1-6]|BLOCKQUOTE|SECTION|ARTICLE)$/;
 const attrOf = (el, k) => String(el?.getAttribute?.(k) || '');
 const isCtxSkip = (n) => {
  if (!n || n.nodeType !== 1) return false;
  if (n.hidden === true) return true;
  if (isFn(n.matches) && T(() => n.matches(CTX_SKIP_SEL))) return true;
  const tid = attrOf(n, 'data-testid');
  return Boolean(tid && (tid.includes('reasoning') || tid.includes('tool')));
 };
 const hasCtxSkipAncestor = (n) => {
  for (let cur = n; cur && cur.nodeType === 1; cur = cur.parentElement || cur.parentNode) if (isCtxSkip(cur)) return true;
  return false;
 };
 const compactCtx = (s, max = 1200) => (s.length <= max ? s : `${s.slice(0, 480).trimEnd()}\n...\n${s.slice(-(max - 485)).trimStart()}`);
 function extractCleanNodeText(node) {
  if (!node) return '';
  const walk = (n) => {
   if (!n) return '';
   if (n.nodeType === 3) return String(n.nodeValue ?? n.textContent ?? '');
   if (n.nodeType !== 1 || isCtxSkip(n)) return '';
   const tag = String(n.tagName || '').toUpperCase();
   if (tag === 'BR') return '\n';
   const kids = n.childNodes && typeof n.childNodes.length === 'number' ? n.childNodes : n.children;
   let acc = '';
   if (kids && kids.length > 0) for (let i = 0; i < kids.length; i++) acc += walk(kids[i]);
   else acc = String(n.textContent || '');
   return BLOCK_TAG_RE.test(tag) ? `${acc}\n` : acc;
  };
  return walk(node)
   .replace(/^(?:Agent said|You said)\s*\n+/i, '')
   .replace(/^Worked for [^\n]+\n+/i, '')
   .replace(/^(?:Agent working|Running[^\n]*)\s*\n*/gim, '')
   .replace(/[ \t]+\n/g, '\n')
   .replace(/\n{3,}/g, '\n\n')
   .trim();
 }
 const CF_SKIP_SEL = 'button,script,style,svg,[hidden],[aria-hidden="true"]';
 const CF_TOKEN_RE = /(?:[A-Za-z0-9_.-]*[A-Za-z][A-Za-z0-9_.-]*[\\/])+[A-Za-z0-9_.-]*[A-Za-z][A-Za-z0-9_.-]*|\b[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:m?js|cjs|tsx?|jsx?|json|md|css|scss|html|py|go|rs|cs|swift|ya?ml|toml|sh|bat|ps1|sql|txt|svg|lock)\b/g;
 const CF_BRAND_RE = /^(?:node|next|nuxt|vue|react|electron|bun|deno)\.js$/i;
 const walkCardText = (n) => {
  if (!n) return '';
  if (n.nodeType === 3) return String(n.nodeValue ?? n.textContent ?? '');
  if (n.nodeType !== 1 || n.hidden === true || (isFn(n.matches) && T(() => n.matches(CF_SKIP_SEL)))) return '';
  const kids = n.childNodes && typeof n.childNodes.length === 'number' ? n.childNodes : n.children;
  if (!kids || !kids.length) return String(n.textContent || '');
  let acc = '';
  for (let i = 0; i < kids.length; i++) { const part = walkCardText(kids[i]); if (part) acc += (acc ? ' ' : '') + part; }
  return acc;
 };
 function extractChangedFilesSummary(view, maxChars = 240) {
  if (!isFn(view?.querySelectorAll) || maxChars <= 0) return '';
  const cards = view.querySelectorAll('[data-testid="changed-files-card"]');
  const seen = new Set();
  let out = '';
  for (let i = cards.length - 1; i >= 0; i--) {
   const card = cards[i];
   if (hasCtxSkipAncestor(card.parentElement || card.parentNode)) continue;
   const raw = walkCardText(card);
   for (const m of raw.matchAll(CF_TOKEN_RE)) {
    const file = m[0].replace(/\\/g, '/');
    if (seen.has(file) || CF_BRAND_RE.test(file)) continue;
    const next = out ? `${out}, ${file}` : file;
    if (next.length > maxChars) { if (!out) continue; return out; }
    seen.add(file);
    out = next;
   }
  }
  return out;
 }
 function extractCleanContext(doc, rootEl, limit) {
  if (!doc || !limit || limit <= 0) return [];
  const up = (el, sel) => el?.closest?.(sel) || null;
  const qAll = (el, sel) => (isFn(el?.querySelectorAll) ? [...el.querySelectorAll(sel)] : []);
  let view = null;
  if (rootEl) {
   view = up(rootEl, VIEW_SEL);
   if (view && hasCtxSkipAncestor(view)) view = null;
   if (!view) return [];
  } else {
   view = qAll(doc, VIEW_SEL).find((v) => !hasCtxSkipAncestor(v)) || doc.querySelector?.(VIEW_SEL) || null;
  }
  if (!isFn(view?.querySelectorAll)) return [];
  const rawNodes = qAll(view, TURN_SEL).filter((n) => !hasCtxSkipAncestor(n) && !up(n, CTX_STREAM_SEL) && !n.querySelector?.(CTX_STREAM_SEL));
  if (!rawNodes.length) return [];
  const rawSet = new Set(rawNodes), items = [];
  const deduped = rawNodes.filter((el) => {
   for (let cur = el.parentElement || el.parentNode; cur && cur !== view; cur = cur.parentElement || cur.parentNode) if (rawSet.has(cur)) return false;
   return true;
  });
  for (const el of deduped.slice(-Math.max(24, limit * 4))) {
   const txt = extractCleanNodeText(el);
   if (!txt) continue;
   const isUser = attrOf(el, 'data-testid').startsWith('user-') || Boolean(up(el, '[data-testid="user-message"],[data-message-role="user"],[data-role="user"]'));
   items.push({ role: isUser ? 'user' : 'assistant', text: compactCtx(txt, 1200) });
  }
  const rounds = []; let uBuf = [], aBuf = [];
  const flush = () => { if (uBuf.length && aBuf.length) rounds.push({ u: uBuf.join('\n'), a: aBuf.join('\n') }); uBuf = []; aBuf = []; };
  for (const it of items) { if (it.role === 'user') { if (aBuf.length) flush(); uBuf.push(it.text); } else if (uBuf.length) aBuf.push(it.text); }
  flush();
  return rounds.length ? rounds.slice(-limit).flatMap((r) => [{ role: 'user', text: compactCtx(r.u, 1200) }, { role: 'assistant', text: compactCtx(r.a, 1200) }]) : items.slice(-limit);
 }
 function createBridge(win) {
  let seq = 0, disposed = false;
  const pending = new Map();
  const resolve = (id, res) => { const k = Number(id), e = pending.get(k); if (!e) return false; pending.delete(k); clearTimeout(e.timer); e.resolve(res); return true; };
  const call = (action, payload, timeoutMs) => {
   if (disposed) return Promise.resolve(fail('bridge-disposed'));
   const fn = win && isFn(win.__agPrismPromptEnhancerCall) ? win.__agPrismPromptEnhancerCall : G.__agPrismPromptEnhancerCall;
   if (!isFn(fn)) return Promise.resolve(fail('bridge-offline'));
   const id = ++seq, ms = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : 65000;
   return new Promise((resFn) => {
    const timer = armTimer(() => { pending.delete(id); resFn(fail('rpc-timeout')); }, ms);
    pending.set(id, { resolve: resFn, timer });
    try { fn(JSON.stringify({ id, action, payload: payload || {} })); }
    catch (err) { clearTimeout(timer); pending.delete(id); resFn(fail('rpc-throw', { error: String(err?.message || err) })); }
   });
  };
  const clearPending = (reason = 'cancelled') => { for (const e of pending.values()) { clearTimeout(e.timer); T(() => e.resolve(fail(reason))); } pending.clear(); };
  return { call, resolve, clearPending, dispose: () => { disposed = true; clearPending('bridge-disposed'); } };
 }
 function dispatchInput(win, ed, data) {
  T(() => {
   const Ev = (data ? win?.InputEvent : null) || win?.Event || (data && typeof InputEvent !== 'undefined' ? InputEvent : typeof Event !== 'undefined' ? Event : null);
   if (isFn(Ev)) ed.dispatchEvent?.(new Ev('input', data ? { bubbles: true, data, inputType: 'insertReplacementText' } : { bubbles: true }));
  });
 }
 // 三级写回：Lexical -> execCommand -> textContent（成功绝不回落）
 function writeEditor(doc, win, ed, text) {
  if (!ed || !isStr(text)) return false;
  const allow = () => allowFocusReturn(doc, win, ed);
  allow(); T(() => ed.focus?.());
  if (isStr(ed.value)) { ed.value = text; T(() => { ed.selectionStart = ed.selectionEnd = text.length; }); dispatchInput(win, ed); return true; }
  const selAll = () => T(() => {
   const sel = doc?.getSelection?.() || win?.getSelection?.();
   if (!isFn(doc?.createRange) || !isFn(sel?.removeAllRanges) || !isFn(sel?.addRange)) return false;
   const r = doc.createRange(); r.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(r);
   return true;
  });
  if (T(() => {
   const lex = ed.__lexicalEditor;
   if (!lex?._commands || !isFn(lex.dispatchCommand)) return false;
   const cmds = {};
   for (const c of lex._commands.keys()) cmds[c?.type] = c;
   const sCmd = cmds.SELECT_ALL_COMMAND, rCmd = cmds.REMOVE_TEXT_COMMAND, iCmd = cmds.CONTROLLED_TEXT_INSERTION_COMMAND;
   if (!iCmd) return false;
   allow(); T(() => lex.focus?.()); selAll();
   let handled;
   const run = () => { if (sCmd) lex.dispatchCommand(sCmd, undefined); if (rCmd) lex.dispatchCommand(rCmd, undefined); handled = lex.dispatchCommand(iCmd, text); };
   if (isFn(lex.update)) lex.update(run, { discrete: true }); else run();
   return handled !== false && sameEditorText(panelApi().readEditor(ed), text);
  })) return true;
  if (T(() => isFn(doc?.execCommand) && selAll() && (T(() => doc.execCommand('selectAll', false)), doc.execCommand('insertText', false, text)))) return true;
  return Boolean(T(() => { ed.textContent = text; if ('__lexicalTextContent' in ed) T(() => { ed.__lexicalTextContent = text; }); dispatchInput(win, ed, text); return true; }));
 }
 function createRuntime(env = {}) {
  const win = env.window || env.win || G, doc = env.document || env.doc || win?.document || null, panel = panelApi();
  if (!doc || !isFn(panel.mkEl)) return null;
  T(() => panel.setContextExtractor?.(extractCleanContext));
  T(() => win?.__agPrismPromptEnhancerPanelFactory?.setContextExtractor?.(extractCleanContext));
  const globalOf = (k) => win?.[k] || G[k];
  const readEditor = (ed) => panel.readEditor(ed);
  const hasDraft = (e) => Boolean(e?.editor && readEditor(e.editor).trim().length > 0);
  const allowFocus = (ed) => allowFocusReturn(doc, win, ed);
  const defer = (fn) => { const q = globalOf('queueMicrotask'); if (isFn(q)) q(fn); else Promise.resolve().then(fn); };
  const nowMs = isFn(env.now) ? env.now : () => (isFn(win?.Date?.now) ? win.Date.now() : Date.now());
  const ownedBridge = !env.bridge && !isFn(env.call) ? createBridge(win) : null;
  if (ownedBridge) for (const tg of [win, G]) T(() => { tg.__agPrismPromptEnhancerBridge = ownedBridge; tg.__agPrismPromptEnhancerResolve = ownedBridge.resolve; });
  const callBridge = (a, p, ms) => (isFn(env.bridge?.call) ? Promise.resolve(env.bridge.call(a, p, ms)) : isFn(env.call) ? Promise.resolve(env.call(a, p, ms)) : ownedBridge.call(a, p, ms));
  const getI18n = () => env.i18n || globalOf('__agPrismPromptEnhancerI18n') || null;
  const getLabels = () => T(() => getI18n().getClientText(cfgLang, doc)) || {};
  const errorText = (code) => T(() => getI18n().errorText(cfgLang, code, doc)) || '';
  const storeOf = (k) => env[k] || T(() => win?.[k]) || null;
  const isFresh = (at, now) => Number.isFinite(at) && now - at <= 9e5 && at - now <= 60000;
  const readPreset = () => { const v = T(() => storeOf('localStorage')?.getItem?.(PRESET_STORAGE_KEY)); return VALID_PRESETS.has(v) ? v : 'concise'; };
  const savePreset = (p) => { uiPreset = VALID_PRESETS.has(p) ? p : 'concise'; T(() => storeOf('localStorage')?.setItem?.(PRESET_STORAGE_KEY, uiPreset)); void Promise.resolve(callBridge('save-config', { defaultPreset: uiPreset }, 6000)).catch(() => {}); };
  let destroyed = false, active = false, initialized = false, reqSeq = 0;
  let activeReq = null, domBusUnsub = null, activeListeners = 0, frostTimer = 0;
  let uiPreset = readPreset(), initialRefreshDone = false, resizeObs = null;
  let cfgEnabled = false, cfgLang = 'auto', cfgUseCtx = true, cfgCtxCount = 3, cfgProfile = '', cfgModel = '';
  const applyNormalizedCfg = (next) => {
   if (!next || typeof next !== 'object') return;
   if (typeof next.enabled === 'boolean') cfgEnabled = next.enabled;
   else if (next.promptEnhancer !== undefined) cfgEnabled = next.promptEnhancer === 'on' || next.promptEnhancer === true;
   if (isStr(next.lang)) cfgLang = next.lang; else if (isStr(next.language)) cfgLang = next.language;
   if (typeof next.includeRecentContext === 'boolean') cfgUseCtx = next.includeRecentContext;
   if (next.recentContextCount !== undefined && next.recentContextCount !== null && next.recentContextCount !== '') {
    const cnt = Number(next.recentContextCount);
    if (Number.isFinite(cnt)) cfgCtxCount = Math.max(0, Math.min(12, Math.round(cnt)));
   }
   const dp = isStr(next.defaultPreset) ? next.defaultPreset.trim().toLowerCase() : '';
   if (VALID_PRESETS.has(dp)) {
    uiPreset = dp;
    T(() => storeOf('localStorage')?.setItem?.(PRESET_STORAGE_KEY, uiPreset));
   }
   if (isStr(next.profileId)) cfgProfile = next.profileId;
   if (isStr(next.model)) cfgModel = next.model; else if (isStr(next.modelOverride)) cfgModel = next.modelOverride;
  };
  applyNormalizedCfg(env.config);
  const entries = new Map(), undoMap = new Map(), cleanups = [], obsEls = new Set();
  const cidOf = (e) => { const c = e?.editor ? panel.resolveCascadeId(doc, e.root, e.editor) : ''; if (e) e.cascadeId = c; return c; };
  const trackListener = (target, event, handler, options, bucket = cleanups) => {
   if (!isFn(target?.addEventListener) || !isFn(handler)) return () => {};
   target.addEventListener(event, handler, options); activeListeners += 1;
   let removed = false;
   const off = () => { if (removed) return; removed = true; activeListeners = Math.max(0, activeListeners - 1); T(() => target.removeEventListener?.(event, handler, options)); };
   bucket.push(off);
   return off;
  };
  const flushListeners = () => { while (cleanups.length) T(cleanups.pop()); };
  const readUndoStore = () => {
   const st = storeOf('sessionStorage');
   if (!isFn(st?.getItem)) return {};
   return T(() => {
    const parsed = JSON.parse(st.getItem(UNDO_STORAGE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const now = nowMs(), out = {};
    for (const cid of Object.keys(parsed)) { const r = parsed[cid]; if (isStr(r?.original) && isStr(r?.enhanced) && isFresh(Number(r?.at), now)) out[cid] = { original: r.original, enhanced: r.enhanced, at: Number(r.at) }; }
    return out;
   }) || {};
  };
  const writeUndo = (cid, original, enhanced) => {
   if (!cid) return;
   const st = storeOf('sessionStorage'), hasWrite = isFn(st?.setItem), store = hasWrite ? readUndoStore() : {};
   if (isStr(enhanced)) {
    const rec = { original, enhanced, at: nowMs(), sessionKey: cid };
    undoMap.set(cid, rec); while (undoMap.size > MAX_UNDO_ENTRIES) undoMap.delete(undoMap.keys().next().value);
    store[cid] = rec;
   } else {
    undoMap.delete(cid);
    if (!hasWrite || !(cid in store)) return;
    delete store[cid];
   }
   if (!hasWrite) return;
   const pairs = Object.entries(store).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, MAX_UNDO_ENTRIES);
   T(() => { pairs.length ? st.setItem(UNDO_STORAGE_KEY, JSON.stringify(Object.fromEntries(pairs))) : st.removeItem?.(UNDO_STORAGE_KEY); });
  };
  const getUndo = (cid) => {
   if (!cid) return null;
   const now = nowMs(), mem = undoMap.get(cid);
   if (mem) { if (isFresh(mem.at, now)) return mem; undoMap.delete(cid); }
   const p = readUndoStore()[cid];
   if (p) { undoMap.set(cid, p); return p; }
   return null;
  };
  const hydrateUndo = (e) => {
   const ed = e?.editor;
   if (!ed) return false;
   const cid = cidOf(e), hasMem = undoMap.has(cid), rec = getUndo(cid);
   if (!rec) return false;
   const cur = readEditor(ed);
   if (!hasMem && !sameEditorText(cur, rec.enhanced)) { undoMap.delete(cid); return false; }
   if (hasMem && !cur.trim()) { writeUndo(cid, null, null); return false; }
   return true;
  };
  const openDockAiTab = (fieldId) => {
   const shuttle = globalOf('__agPrismDockShuttle'), dock = globalOf('__agPrismDock');
   if (isFn(shuttle?.open) && T(() => shuttle.open(fieldId ? { tab: 'ai', fieldId } : { tab: 'ai' }) !== false)) return true;
   if (isFn(dock?.open) && T(() => dock.open({ tab: 'ai' }) !== false)) return true;
   const Ev = globalOf('CustomEvent'), btn = doc.querySelector?.('[data-testid="ag-prism-dock-trigger"]');
   if (isFn(Ev) && isFn(win?.dispatchEvent)) { win.dispatchEvent(new Ev('ag-prism-open-dock', { detail: { tab: 'ai' } })); return true; }
   return isFn(btn?.click) ? (btn.click(), true) : false;
  };
  const activeEntry = () => entries.values().next().value || null;
  const focusedEntry = () => {
   const ae = doc.activeElement;
   if (ae) for (const e of entries.values()) if (e.editor === ae || e.editor?.contains?.(ae) || e.root?.contains?.(ae)) return e;
   return activeEntry();
  };
  const renderEntry = (e) => {
   if (destroyed || !e?.suite) return;
   e.hasDraft = hasDraft(e);
   const canRest = hydrateUndo(e);
   e.suite.render({
    labels: getLabels(),
    running: Boolean(activeReq && activeReq.root === e.root),
    preset: uiPreset,
    ctxOn: cfgUseCtx,
    canRest,
    hasDraft: e.hasDraft,
    menuOpen: Boolean(e.menuOpen),
    toast: e.toast || '',
    card: e.card || null,
    copied: Boolean(e.copied),
   });
  };
  const renderAll = () => { for (const e of entries.values()) renderEntry(e); };
  const showToast = (e, msg, ms = 3000) => {
   if (!e) return;
   clearTimeout(e.toastTimer); e.toastTimer = 0;
   e.toast = String(msg || '');
   renderEntry(e);
   if (e.toast) e.toastTimer = armTimer(() => { e.toastTimer = 0; e.toast = ''; if (!destroyed) renderEntry(e); }, ms);
  };
  const scheduleAllLayouts = () => { for (const e of entries.values()) e.suite?.schedulePosition(e.root); };
  function syncResizeObserver() {
   const RO = globalOf('ResizeObserver');
   if (!isFn(RO)) return;
   const next = new Set();
   for (const e of entries.values()) {
    if (e.root) next.add(e.root);
    if (e.editor && e.editor !== e.root) next.add(e.editor);
    const fb = panel.findFrostBtn?.(e.root);
    if (fb) next.add(fb);
    for (const ca of panel.findClipAncestors?.(e.root, win) || []) next.add(ca);
   }
   const ov = doc.querySelector?.('.overview-panel-host-sibling,[data-testid="overview-panel-host-sibling"]');
   if (ov) next.add(ov);
   if (!resizeObs && next.size) resizeObs = T(() => new RO(scheduleAllLayouts)) || null;
   if (!resizeObs) return;
   for (const el of [...obsEls]) if (!next.has(el)) { T(() => resizeObs.unobserve?.(el)); obsEls.delete(el); }
   for (const el of next) if (!obsEls.has(el)) { T(() => resizeObs.observe?.(el)); obsEls.add(el); }
  }
  const applyReviewReplace = (e) => {
   const ed = e?.editor, rev = e?.pendingReview;
   if (!ed || !rev) return false;
   const cid = cidOf(e), prevText = readEditor(ed);
   allowFocus(ed);
   if (!writeEditor(doc, win, ed, rev.enhanced)) {
    e.card = { kind: 'error', errorCode: 'provider_error', errorText: errorText('provider_error') };
    renderEntry(e); return false;
   }
   writeUndo(cid, prevText, rev.enhanced);
   e.pendingReview = null; e.card = null; renderEntry(e);
   return true;
  };
  const copyPending = (e) => {
   const txt = e?.pendingReview?.enhanced;
   if (!txt) return;
   const nav = win?.navigator || (typeof navigator !== 'undefined' ? navigator : null);
   if (isFn(nav?.clipboard?.writeText)) void Promise.resolve(nav.clipboard.writeText(txt)).catch(() => {});
   e.copied = true; renderEntry(e);
   clearTimeout(e.copyTimer);
   e.copyTimer = armTimer(() => { e.copyTimer = 0; e.copied = false; if (!destroyed) renderEntry(e); }, 1600);
  };
  const closeOverlays = (e, refocus) => {
   if (!e) return false;
   const had = Boolean(e.menuOpen || e.card);
   e.menuOpen = false; e.card = null; e.pendingReview = null; e.copied = false;
   renderEntry(e);
   if (refocus && e.editor) { allowFocus(e.editor); T(() => e.editor.focus?.()); }
   return had;
  };
  const cancelActiveRequest = (reason) => {
   if (!activeReq) return false;
   const req = activeReq; activeReq = null;
   const e = entries.get(req.root);
   if (req.id) void callBridge('cancel', { requestId: req.id, reason: reason || 'cancelled' }, 2500).catch(() => {});
   if (e) { if (reason === 'user-cancel') showToast(e, getLabels().cancelled); else renderEntry(e); }
   return true;
  };
  const handleAction = (e, act, arg) => {
   if (destroyed || !e) return;
   if (act === 'enhance') { if (activeReq?.root === e.root) cancelActiveRequest('user-cancel'); else void triggerEnhancement({ entry: e, preview: false }); }
   else if (act === 'toggleMenu') { e.menuOpen = !e.menuOpen; renderEntry(e); if (e.menuOpen) e.suite?.positionTo?.(e.root); }
   else if (act === 'openMenu') { e.menuOpen = true; renderEntry(e); e.suite?.positionTo?.(e.root); }
   else if (act === 'preset') { savePreset(arg); e.menuOpen = false; renderAll(); }
   else if (act === 'toggleCtx') { cfgUseCtx = !cfgUseCtx; cfgCtxCount = 3; renderAll(); void callBridge('save-config', { includeRecentContext: cfgUseCtx, recentContextCount: 3 }, 6000).catch(() => {}); }
   else if (act === 'checkAi') { e.menuOpen = false; renderEntry(e); openDockAiTab('ai-profiles-section'); }
   else if (act === 'restore') restoreDraft({ entry: e });
   else if (act === 'replace') applyReviewReplace(e);
   else if (act === 'copy') copyPending(e);
   else if (act === 'retry') { e.card = null; e.pendingReview = null; void triggerEnhancement({ entry: e, preset: uiPreset, preview: false }); }
   else if (act === 'close') closeOverlays(e, true);
  };
  const removeMountedEntry = (rootEl) => {
   const e = entries.get(rootEl);
   if (!e) return false;
   if (activeReq?.root === rootEl) cancelActiveRequest('unmounted');
   clearTimeout(e.toastTimer); clearTimeout(e.copyTimer);
   e.toastTimer = e.copyTimer = 0;
   entries.delete(rootEl);
   T(() => e.suite?.unmount()); e.suite = null;
   for (const off of e.cleanups.splice(0)) T(off);
   return true;
  };
  const mountEntry = (rootEl, edEl) => {
   const prev = entries.get(rootEl);
   if (prev) {
    if (prev.editor === edEl && prev.suite?.els?.host?.isConnected !== false) {
     const oldCid = prev.cascadeId, nextCid = cidOf(prev);
     if (oldCid && nextCid && oldCid !== nextCid) {
      if (activeReq?.root === rootEl && activeReq.cascadeId !== nextCid) cancelActiveRequest('session-changed');
      prev.menuOpen = false; prev.card = null; prev.pendingReview = null; prev.toast = '';
     }
     renderEntry(prev); prev.suite.positionTo(rootEl);
     return prev;
    }
    removeMountedEntry(rootEl);
   }
   const e = { root: rootEl, editor: edEl, cascadeId: '', hasDraft: false, cleanups: [], suite: null, menuOpen: false, card: null, pendingReview: null, toast: '', toastTimer: 0, copied: false, copyTimer: 0 };
   cidOf(e);
   const trackEntry = (t, ev, fn, opts) => trackListener(t, ev, fn, opts, e.cleanups);
   e.suite = panel.createSuite({ doc, win, trackListener: trackEntry, onAction: (act, arg) => handleAction(e, act, arg) });
   if (!e.suite) return null;
   const syncDraftChange = (reposition) => {
    if (destroyed) return;
    if (reposition) e.suite?.schedulePosition(e.root);
    const cid = cidOf(e), rec = getUndo(cid), nextHasDraft = hasDraft(e);
    let dirty = nextHasDraft !== e.hasDraft;
    if (rec && !sameEditorText(readEditor(edEl), rec.enhanced)) { writeUndo(cid, null, null); dirty = true; }
    if (dirty) renderEntry(e);
   };
   trackEntry(edEl, 'input', () => syncDraftChange(true));
   trackEntry(edEl, 'keyup', () => syncDraftChange(false));
   entries.set(rootEl, e);
   e.suite.mount(rootEl);
   renderEntry(e);
   return e;
  };
  const reconcile = () => {
   if (destroyed || !cfgEnabled) return;
   const pairs = panel.discoverPairs(doc), live = new Set(pairs.map((p) => p.root));
   for (const r of [...entries.keys()]) if (!live.has(r) || r.isConnected === false) removeMountedEntry(r);
   for (const p of pairs) mountEntry(p.root, p.editor);
   syncResizeObserver();
  };
  const getDomBus = () => globalOf('__agPrismDomBus') || win?.__agDomBus || null;
  const isRelevantMutation = (m, bus) => !destroyed && cfgEnabled && panel.isForeignChildList(m, bus);
  const onDomMutations = (muts) => { if (!destroyed && cfgEnabled && (!Array.isArray(muts) || !muts.length || muts.some((m) => isRelevantMutation(m, getDomBus())))) reconcile(); };
  const subscribeDom = () => {
   if (domBusUnsub || destroyed) return;
   const domBus = getDomBus(), obsOpts = { childList: true, subtree: true };
   if (isFn(domBus?.subscribe)) { domBusUnsub = domBus.subscribe('prompt-enhancer-dom', onDomMutations, { doc, win, priority: 'low', throttleMs: 120, ignoreEditor: true, observeOptions: obsOpts, filter: (m) => isRelevantMutation(m, domBus) }); return; }
   const MO = globalOf('MutationObserver'), target = doc.documentElement || doc.body;
   if (isFn(MO) && target) { const fb = new MO(onDomMutations); fb.observe(target, obsOpts); domBusUnsub = () => T(() => fb.disconnect()); }
  };
  const unsubscribeDom = () => { if (domBusUnsub) { const u = domBusUnsub; domBusUnsub = null; T(u); } };
  const onGlobalKeyDown = (ev) => {
   if (destroyed || !cfgEnabled || !ev || ev.isComposing || ev.keyCode === 229) return;
   if (ev.key === 'Escape') {
    let closed = false;
    for (const e of entries.values()) if (e.menuOpen || e.card) closed = closeOverlays(e, true) || closed;
    if (closed) ev.preventDefault?.();
    else if (activeReq) cancelActiveRequest('user-cancel');
   } else if (ev.altKey && ev.shiftKey && String(ev.key || '').toLowerCase() === 'e') {
    ev.preventDefault?.();
    if (activeReq) cancelActiveRequest('user-cancel');
    else void triggerEnhancement({ entry: focusedEntry(), preview: false });
   }
  };
  const onGlobalPointerDown = (ev) => {
   if (destroyed || !cfgEnabled) return;
   const path = isFn(ev?.composedPath) ? ev.composedPath() : null;
   for (const e of entries.values()) {
    if (!e.menuOpen && !e.card) continue;
    const host = e.suite?.els?.host, mount = e.suite?.els?.mount;
    const inside = path?.length ? path.some((n) => n === host || n === mount) : Boolean(ev?.target && (host?.contains?.(ev.target) || mount?.contains?.(ev.target)));
    if (!inside) closeOverlays(e, false);
   }
  };
  const onFrostClick = (ev) => {
   let hit = false;
   for (const e of entries.values()) {
    const fBtn = panel.findFrostBtn?.(e.root);
    if (fBtn && ev?.target && (ev.target === fBtn || fBtn.contains?.(ev.target))) { hit = true; break; }
   }
   if (!hit) return;
   scheduleAllLayouts();
   clearTimeout(frostTimer);
   frostTimer = armTimer(() => { frostTimer = 0; if (!destroyed) { syncResizeObserver(); scheduleAllLayouts(); } }, 80);
  };
  function activate() {
   if (destroyed || active) return;
   active = true; doc.documentElement?.setAttribute?.(HTML_ATTR, 'on');
   trackListener(doc, 'keydown', onGlobalKeyDown, true); trackListener(doc, 'pointerdown', onGlobalPointerDown, true);
   trackListener(doc, 'click', onFrostClick, true);
   trackListener(win, 'resize', scheduleAllLayouts, true); trackListener(win, 'scroll', scheduleAllLayouts, { capture: true, passive: true });
   subscribeDom(); reconcile();
   if (!initialRefreshDone) defer(() => { if (!destroyed && active && !initialRefreshDone) { initialRefreshDone = true; void refresh(); } });
  }
  const deactivate = (opts = {}) => {
   active = false; cancelActiveRequest('deactivated'); ownedBridge?.clearPending?.('deactivated');
   clearTimeout(frostTimer); frostTimer = 0;
   if (resizeObs) { T(() => resizeObs.disconnect?.()); resizeObs = null; }
   obsEls.clear();
   for (const r of [...entries.keys()]) removeMountedEntry(r);
   flushListeners(); unsubscribeDom(); undoMap.clear(); initialRefreshDone = false;
   for (const tg of [win, G]) T(() => { if (tg.__agPrismPromptEnhancerChunk === onChunk) delete tg.__agPrismPromptEnhancerChunk; });
   if (opts.preserveUndo !== true) T(() => storeOf('sessionStorage')?.removeItem?.(UNDO_STORAGE_KEY));
   T(() => doc.getElementById?.('ag-prism-prompt-enhancer-css')?.remove());
   T(() => doc.querySelectorAll?.('[data-testid^="prism-prompt-enhancer-"],[data-ag-prism-pe-owned="1"]').forEach((n) => n.remove()));
   T(() => doc.documentElement?.removeAttribute(HTML_ATTR));
  };
  const resolveTarget = (t) => {
   if (t && entries.has(t)) return entries.get(t);
   if (t?.entry && entries.has(t.entry.root)) return t.entry;
   if (t?.root && entries.has(t.root)) return entries.get(t.root);
   for (const e of entries.values()) if (e.editor === t?.editor || (isStr(t?.cascadeId) && e.cascadeId === t.cascadeId)) return e;
   reconcile();
   return focusedEntry();
  };
  const onChunk = (reqId, chunk) => {
   if (destroyed || !activeReq || !chunk || String(chunk.requestId || reqId || '') !== activeReq.id) return false;
   if (isStr(chunk.text)) activeReq.streamText = chunk.text; else if (isStr(chunk.delta)) activeReq.streamText += chunk.delta;
   return true;
  };
  async function triggerEnhancement(opts = {}) {
   if (destroyed || !cfgEnabled) return fail('disabled');
   initialRefreshDone = true;
   const e = resolveTarget(opts), ed = e?.editor;
   if (!ed) return fail('no-editor');
   const l = getLabels(), rawText = readEditor(ed), has = Boolean(rawText.trim()), over = rawText.length > MAX_REQUEST_CHARS;
   if (!has || over) { showToast(e, has ? l.tooLong : l.emptyInput); return fail(has ? 'too-long' : 'empty-input'); }
   if (activeReq) cancelActiveRequest('superseded');
   const cascadeId = cidOf(e), reqId = `pe-${nowMs()}-${++reqSeq}`;
   const preset = VALID_PRESETS.has(opts.preset) ? opts.preset : uiPreset;
   const reqState = { id: reqId, root: e.root, cascadeId, streamText: '' };
   activeReq = reqState; e.menuOpen = false; e.card = null; e.pendingReview = null; e.toast = '';
   renderEntry(e);
   const recentContext = cfgUseCtx && cfgCtxCount > 0 ? extractCleanContext(doc, e.root, cfgCtxCount) : [];
   const view = e.root ? e.root.closest?.(VIEW_SEL) : null;
   const changedFiles = cfgUseCtx && cfgCtxCount > 0 && view && !hasCtxSkipAncestor(view) ? extractChangedFilesSummary(view, 240) : '';
   const res = await callBridge('enhance', {
    requestId: reqId, cascadeId, prompt: rawText, lang: cfgLang, profileId: cfgProfile,
    model: cfgModel, includeRecentContext: cfgUseCtx, recentContextCount: cfgCtxCount, recentContext,
    ...(changedFiles ? { changedFiles } : {}),
    stream: opts.stream !== false, preset, uiLanguage: cfgLang,
   });
   const liveEntry = entries.get(reqState.root);
   const sameIdentity = liveEntry === e && e.editor === ed && reqState.root?.isConnected !== false && ed?.isConnected !== false && cidOf(e) === cascadeId;
   if (destroyed || !cfgEnabled || activeReq !== reqState || !sameIdentity) {
    if (activeReq === reqState) activeReq = null;
    if (liveEntry) renderEntry(liveEntry);
    return fail(sameIdentity ? 'cancelled' : 'session-changed', { cancelled: true });
   }
   activeReq = null;
   if (!res?.ok) {
    const errs = getI18n()?.ERROR_CODES, pickErr = (c) => (isStr(c) && errs?.includes?.(c) ? c : '');
    const code = pickErr(res?.errorCode) || pickErr(res?.reason) || (res?.reason === 'rpc-timeout' ? 'timeout' : res?.reason === 'bridge-offline' ? 'network_error' : 'provider_error');
    const msg = res?.reason === 'bridge-offline' ? l.bridgeOffline : res?.error || errorText(code) || l.failed;
    e.card = { kind: 'error', errorCode: code, errorText: errorText(code) };
    renderEntry(e);
    return fail(res?.reason || 'enhance-failed', { error: msg, errorCode: code });
   }
   const enhanced = panel.sanitizeEnhancedText(res.enhanced || res.text || res.result || '');
   if (!enhanced) {
    e.card = { kind: 'error', errorCode: 'provider_error', errorText: errorText('provider_error') };
    renderEntry(e);
    return fail('empty-result');
   }
   const rawWarn = res.warning || (Array.isArray(res.warnings) ? res.warnings[0] : '');
   const warnCode = (res.truncated === true || rawWarn === 'truncated') ? 'truncated'
    : (rawWarn === 'has-placeholder' || rawWarn === 'over-expanded' || rawWarn === 'language-mismatch') ? rawWarn
    : (res.tokensPreserved === false || rawWarn === 'missing-tokens') ? 'missing-tokens' : '';
   const warnNotice = warnCode === 'truncated' ? (l.truncatedWarning || errorText('truncated'))
    : warnCode === 'has-placeholder' ? (l.placeholderWarning || l.tokenWarning)
    : warnCode === 'over-expanded' ? (l.overExpandedWarning || l.tokenWarning)
    : warnCode === 'language-mismatch' ? l.langWarning
    : warnCode === 'missing-tokens' ? l.tokenWarning : '';
   const draftChanged = !sameEditorText(readEditor(ed), rawText);
   if (draftChanged || warnCode || opts.preview === true) {
    const safeWarn = warnNotice || warnCode;
    const notice = draftChanged ? (safeWarn ? `${l.replaceConflict} · ${safeWarn}` : (l.replaceConflict || '')) : safeWarn;
    e.pendingReview = { original: rawText, enhanced, sessionKey: cascadeId };
    e.card = { kind: 'safety', notice, enhanced };
    renderEntry(e);
    const preview = { ok: !draftChanged, preview: true, original: rawText, enhanced };
    if (draftChanged) { preview.conflict = true; preview.reason = 'draft-conflict'; }
    if (warnCode) preview.warning = warnCode;
    return preview;
   }
   allowFocus(ed);
   if (!writeEditor(doc, win, ed, enhanced)) {
    e.card = { kind: 'error', errorCode: 'provider_error', errorText: errorText('provider_error') };
    renderEntry(e);
    return fail('write-failed');
   }
   writeUndo(cascadeId, rawText, enhanced);
   renderEntry(e);
   return { ok: true, cascadeId, original: rawText, enhanced };
  }
  const restoreDraft = (opts = {}) => {
   if (destroyed || !cfgEnabled) return fail('disabled');
   const e = resolveTarget(opts), ed = e?.editor;
   if (!ed) return fail('no-editor');
   const l = getLabels(), cid = cidOf(e), rec = getUndo(cid);
   if (!rec || (isStr(rec.sessionKey) && rec.sessionKey !== cid)) { renderEntry(e); return fail('no-undo-record'); }
   const cur = readEditor(ed);
   if (!sameEditorText(cur, rec.enhanced)) { showToast(e, l.restoreConflict); return fail('draft-modified', { currentText: cur, expectedEnhanced: rec.enhanced }); }
   writeUndo(cid, null, null);
   allowFocus(ed);
   if (!writeEditor(doc, win, ed, rec.original)) {
    e.card = { kind: 'error', errorCode: 'provider_error', errorText: errorText('provider_error') };
    renderEntry(e);
    return fail('write-failed');
   }
   showToast(e, l.restored);
   return { ok: true, cascadeId: cid, restored: rec.original };
  };
  const reconcileActive = () => { if (!active) return activate(); subscribeDom(); reconcile(); renderAll(); };
  const syncState = (nextCfg, forceInit) => {
   if (destroyed) return getDebugState();
   const wasOn = cfgEnabled;
   if (forceInit || (nextCfg && typeof nextCfg === 'object')) { applyNormalizedCfg(nextCfg); initialized = true; }
   if (cfgEnabled) reconcileActive(); else if (wasOn || active) deactivate();
   return getDebugState();
  };
  const applyConfig = (c) => syncState(c, true), sync = (c) => syncState(c, false);
  async function refresh() {
   if (destroyed) return fail('destroyed');
   initialRefreshDone = true;
   const res = await callBridge('get-config', {}, 6000);
   if (destroyed) return fail('destroyed');
   if (res?.ok) {
    const nextCfg = res.config && typeof res.config === 'object'
     ? {
      ...res.config,
      ...(typeof res.enabled === 'boolean' ? { enabled: res.enabled } : null),
      ...(res.defaultPreset !== undefined && res.config.defaultPreset === undefined ? { defaultPreset: res.defaultPreset } : null),
      ...(typeof res.includeRecentContext === 'boolean' && res.config.includeRecentContext === undefined ? { includeRecentContext: res.includeRecentContext } : null),
      ...(res.recentContextCount !== undefined && res.config.recentContextCount === undefined ? { recentContextCount: res.recentContextCount } : null),
     }
     : res;
    applyConfig(nextCfg);
   }
   else if (cfgEnabled) sync();
   return res;
  }
  const getDebugState = () => {
   const ae = activeEntry();
   return {
    destroyed, active, loading: Boolean(activeReq), enabled: Boolean(cfgEnabled),
    initialized, domBusSubscribed: Boolean(domBusUnsub), entryCount: entries.size, activeListeners,
    peState: activeReq ? 'running' : 'idle', pePreset: uiPreset, peDock: ae?.suite?.dockMode || 'right',
    peTheme: ae?.suite?.theme || 'dark', hasDraft: Boolean(ae?.hasDraft), menuOpen: Boolean(ae?.menuOpen), cardOpen: Boolean(ae?.card),
    includeRecentContext: Boolean(cfgUseCtx),
   };
  };
  const destroy = (opts) => { if (!destroyed) { destroyed = true; deactivate(opts); ownedBridge?.dispose(); } };
  for (const tg of [win, G]) T(() => { tg.__agPrismPromptEnhancerChunk = onChunk; });
  if (cfgEnabled) { initialized = true; activate(); }
  return { applyConfig, sync, refresh, triggerEnhancement, restoreDraft, getDebugState, destroy, onChunk };
 }
 createRuntime.extractCleanNodeText = extractCleanNodeText;
 createRuntime.extractCleanContext = extractCleanContext;
 createRuntime.extractChangedFilesSummary = extractChangedFilesSummary;
 T(() => panelApi().setContextExtractor?.(extractCleanContext));
 G.__agPrismPromptEnhancerFactory = createRuntime;
 if (typeof window !== 'undefined' && window && window !== G) window.__agPrismPromptEnhancerFactory = createRuntime;
 if (typeof module === 'object' && module.exports) module.exports = { createRuntime, sanitizeEnhancedText, extractCleanNodeText, extractCleanContext, extractChangedFilesSummary, MAX_REQUEST_CHARS };
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
