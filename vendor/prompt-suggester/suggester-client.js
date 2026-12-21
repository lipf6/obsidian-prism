// Ch11 Follow-up Cards Suggester Client
(function (root) {
'use strict';
const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
if (!G) return;
const STYLE_ID = 'ag-prism-suggester-css';
const MODEL_DD_STYLE_ID = 'ag-prism-model-dd-css';
const HTML_ATTR = 'data-ag-prism-suggester';
const LEGACY_SEL = '[data-testid="prism-suggest-trigger"], .ag-prism-suggest-btn, [data-testid="prism-ghost-overlay"]';
const CARDS_TESTID = 'prism-followup-cards';
const CARD_TESTID = 'prism-followup-card';
const CARDS_SEL = `[data-testid="${CARDS_TESTID}"]`;
const BINDING_NAME = '__agPrismSuggestCall';
const RPC_TMO = 18000;
const AUTO_SETTLE_MS = 750;
const MAX_SESS = 24;
const SVG_NS = 'http://www.w3.org/2000/svg';
const EXCLUDED_PANE_SEL =
 '[data-side-panel-focus-scope="true"], [data-testid="side-question-panel"], [data-testid="subagent-tab-conversation"], [data-testid="running-items-panel"], [data-testid="background-task-row"], [data-testid="subagent-node"], [data-testid="overview-panel"]';
const RUNNING_TESTIDS = 'input-cancel-button,stop-button,cancel-button,agent-loading'.split(',');
const HARD_RUNNING_SEL = RUNNING_TESTIDS.map((tid) => `[data-testid="${tid}"]`).join(', ');
const STREAM_THOUGHT_SEL = '[data-testid="thinking-collapsible-trigger"][data-op-thought-state="streaming"]';
const RUNNING_SEL = [HARD_RUNNING_SEL, STREAM_THOUGHT_SEL].join(', ');
const BLOCKING_UI_SEL = '[data-testid="interaction-takeover-card"], [data-testid="ask-question-card"], [data-testid="ask-question-writein"]';
const NO_TR_ATTRS = 'translate:no,data-no-translate:true,data-ag-localization-skip:true,data-agy-no-translate:true,data-antigravity-zh-skip:1,data-ag-no-i18n:,data-agi18n-ignore:1,data-ag-owned:1,data-ag-prism-suggester-owned:1'.split(',').map((s) => s.split(':'));
const FOLLOWUP_LABELS = {
 'zh-CN': '你可以接着问：|后续追问建议',
 'zh-TW': '你可以接著問：|後續追問建議',
 en: 'Suggested follow-ups:|Suggested follow-ups',
 ja: '続けて質問できます：|フォローアップ候補',
 ko: '이어서 물어보기:|후속 질문 제안',
 es: 'Puedes seguir preguntando:|Sugerencias de seguimiento',
 fr: 'Vous pouvez demander ensuite :|Suggestions de suivi',
 de: 'Mögliche Rückfragen:|Vorgeschlagene Rückfragen',
 tr: 'Şunlarla devam edebilirsiniz:|Takip önerileri',
 vi: 'Gợi ý tiếp theo:|Gợi ý hỏi tiếp',
 'pt-BR': 'Sugestões seguintes:|Sugestões de continuação',
};
const FOLLOWUP_CSS = [
 '.ag-prism-sg-wrap{--ag-prism-sg-bg:color-mix(in srgb,var(--card,#141418) 88%,var(--background,#0b0b0e));--ag-prism-sg-bg-h:color-mix(in srgb,var(--foreground,#f2f2f5) 4%,var(--card,#141418));--ag-prism-sg-fg:var(--secondary-foreground,#c4c4ce);--ag-prism-sg-fg-h:var(--foreground,#f2f2f5);--ag-prism-sg-muted:var(--muted-foreground,#8a8a98);--ag-prism-sg-focus:color-mix(in srgb,var(--foreground,#f2f2f5) 55%,transparent);display:flex;flex-direction:column;gap:9px;width:100%;margin:14px 0 8px;padding:0;animation:agPrismSgFadeIn .18s cubic-bezier(.22,1,.36,1) both}',
 ':is(html[data-ag-cs-theme="light"],html>body:is(.theme-light,.light-theme,.light)) .ag-prism-sg-wrap{--ag-prism-sg-bg:var(--secondary,#eef1f5);--ag-prism-sg-bg-h:color-mix(in srgb,var(--foreground,#0f172a) 6%,var(--secondary,#eef1f5));--ag-prism-sg-fg:color-mix(in srgb,var(--foreground,#0f172a) 88%,var(--secondary-foreground,#334155));--ag-prism-sg-fg-h:var(--foreground,#0f172a);--ag-prism-sg-muted:var(--muted-foreground,#4b5b73);--ag-prism-sg-focus:color-mix(in srgb,var(--foreground,#0f172a) 48%,transparent)}',
 '.ag-prism-sg-label{font-size:12.5px;font-weight:500;letter-spacing:.01em;line-height:1.4;color:var(--ag-prism-sg-muted);user-select:none;padding:0 2px}',
 '.ag-prism-sg-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;width:100%;align-items:stretch}',
 '.ag-prism-sg-wrap .ag-prism-sg-card{appearance:none;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;gap:8px;min-width:0;min-height:0;padding:11px 14px 10px;margin:0;border-radius:14px;border:0;background:var(--ag-prism-sg-bg);color:var(--ag-prism-sg-fg);box-shadow:none;font-family:inherit;text-align:left;cursor:pointer;transition:background-color .14s ease,color .14s ease,transform .14s cubic-bezier(.22,1,.36,1)}',
 '.ag-prism-sg-wrap .ag-prism-sg-card:hover{background:var(--ag-prism-sg-bg-h);color:var(--ag-prism-sg-fg-h)}',
 '.ag-prism-sg-wrap .ag-prism-sg-card:active{transform:scale(.992)}',
 '.ag-prism-sg-wrap .ag-prism-sg-card:focus-visible{outline:1.5px solid var(--ag-prism-sg-focus);outline-offset:2px}',
 '.ag-prism-sg-text{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-overflow:ellipsis;font-size:13px;font-weight:450;line-height:1.44;color:var(--ag-prism-sg-fg);word-break:break-word;transition:color .14s ease}',
 '.ag-prism-sg-card:hover .ag-prism-sg-text{color:var(--ag-prism-sg-fg-h)}',
 '.ag-prism-sg-icon{display:block;width:14px;height:14px;color:var(--ag-prism-sg-muted);opacity:.72;flex-shrink:0;transition:opacity .14s ease,transform .14s cubic-bezier(.22,1,.36,1),color .14s ease}',
 '.ag-prism-sg-card:hover .ag-prism-sg-icon{color:var(--ag-prism-sg-fg-h);opacity:.96;transform:translateX(1.5px)}',
 'html[data-ag-cs-motion="off"] :is(.ag-prism-sg-wrap,.ag-prism-sg-card,.ag-prism-sg-text,.ag-prism-sg-icon){animation:none;transition:none}@media (prefers-reduced-motion:reduce){.ag-prism-sg-wrap,.ag-prism-sg-wrap *{animation:none;transition:none}}@keyframes agPrismSgFadeIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}',
].join('\n');
const safeRun = (fn) => { try { return fn(); } catch {} return undefined; };
const isFn = (v) => typeof v === 'function';
const isStr = (v) => typeof v === 'string';
const clearTimer = (id) => { if (id) clearTimeout(id); };
const attrText = (el, name) => String(el?.getAttribute?.(name) || '');
const setA = (el, k, v) => el?.setAttribute?.(k, v);
const qAll = (el, sel) => (isFn(el?.querySelectorAll) ? [...el.querySelectorAll(sel)] : []);
const nodeText = (node) => { const raw = node ? node.nodeValue : ''; return isStr(raw) ? raw : ''; };
const isExcl = (el) => Boolean(el && isFn(el.closest) && el.closest(EXCLUDED_PANE_SEL));
function markNoTrOwned(el) {
 if (isFn(el?.setAttribute)) for (let i = 0; i < NO_TR_ATTRS.length; i++) el.setAttribute(NO_TR_ATTRS[i][0], NO_TR_ATTRS[i][1]);
 return el;
}
const LANG_MAP = [
 [/^(?:zh-)?yue(?=-|$)|cantonese/, 'zh-CN'], [/^zh-(?:tw|hk|mo|hant)|^(?:tw|hant)$/, 'zh-TW'],
 [/^zh(?:\b|-)/, 'zh-CN'], [/^(?:ja|jp)(?:\b|-)|^japanese$/, 'ja'], [/^(?:ko|kr)(?:\b|-)|^korean$/, 'ko'],
 [/^es(?:\b|-)|^spanish$/, 'es'], [/^fr(?:\b|-)|^french$/, 'fr'], [/^de(?:\b|-)|^german$/, 'de'],
 [/^tr(?:\b|-)|^turk(?:ish|ce)$|^türkçe$/, 'tr'], [/^vi(?:\b|-)|^vietnamese$|^tiếng việt$|^tieng viet$/, 'vi'],
 [/^pt(?:\b|-)|^portugu(?:e|ê)s|^portuguese$/, 'pt-BR'], [/^en(?:\b|-)|^english$/, 'en'],
];
function normalizeLang(raw) {
 const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
 if (!s || s === 'auto') return '';
 for (let i = 0; i < LANG_MAP.length; i++) if (LANG_MAP[i][0].test(s)) return LANG_MAP[i][1];
 return '';
}
function resolveDocLang(doc) {
 return safeRun(() => {
  const de = doc?.documentElement;
  if (de?.getAttribute) {
   const l1 = normalizeLang(de.getAttribute('data-ag-cs-lang')) || normalizeLang(de.getAttribute('data-ag-prism-lang'));
   if (l1) return l1;
  }
  const navObj = G && 'navigator' in G ? G.navigator : typeof navigator !== 'undefined' ? navigator : null;
  return normalizeLang(navObj?.language || '') || 'en';
 }) || 'en';
}
function createSuggesterBridge(win) {
 let seq = 0, disposed = false;
 const pending = new Map();
 const resolve = (id, res) => {
  const entry = pending.get(Number(id));
  if (!entry) return false;
  pending.delete(Number(id));
  clearTimeout(entry.timer);
  entry.resolve(res);
  return true;
 };
 const call = (action, payload = {}, timeoutMs = RPC_TMO) => {
  if (disposed) return Promise.resolve({ ok: false, reason: 'bridge-disposed' });
  const binding = win && isFn(win[BINDING_NAME]) ? win[BINDING_NAME] : G[BINDING_NAME];
  if (!isFn(binding)) return Promise.resolve({ ok: false, reason: 'bridge-offline' });
  const id = ++seq;
  return new Promise((resFn) => {
   const timer = setTimeout(() => { pending.delete(id); resFn({ ok: false, reason: 'rpc-timeout' }); }, timeoutMs);
   pending.set(id, { resolve: resFn, timer });
   try { binding(JSON.stringify({ id, action, payload: payload || {} })); }
   catch (err) { clearTimeout(timer); pending.delete(id); resFn({ ok: false, reason: 'rpc-throw', error: String(err?.message || err) }); }
  });
 };
 const dispose = () => {
  disposed = true;
  for (const [, entry] of pending.entries()) { clearTimeout(entry.timer); safeRun(() => entry.resolve({ ok: false, reason: 'bridge-disposed' })); }
  pending.clear();
 };
 return { call, resolve, dispose, isDisposed: () => disposed };
}
function isVis(el) {
 if (!el || el.hidden === true || el.isConnected === false) return false;
 const st = el.style;
 if (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0')) return false;
 if (isFn(el.closest) && el.closest('[hidden], .hidden')) return false;
 if (isFn(el.checkVisibility) && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
 return true;
}
function getMain(doc) {
 const empty = { view: null, composerRoot: null, cascadeId: '', editor: null };
 if (!isFn(doc?.querySelectorAll)) return empty;
 const activeView = qAll(doc, '[data-testid="conversation-view"]').find((v) => !isExcl(v) && isVis(v)) || null;
 const findEditorIn = (rootEl) => qAll(rootEl, '.surface-composer [data-lexical-editor="true"], .surface-composer [contenteditable="true"], [data-testid="agent-input-box"] [contenteditable="true"], .surface-composer textarea').find((c) => !isExcl(c) && isVis(c)) || null;
 const editor = findEditorIn(activeView) || findEditorIn(doc.body || doc.documentElement);
 const composerRoot = editor?.closest?.('.surface-composer, [data-testid="agent-input-box"]') || null;
 const cascadeHost = (activeView && (attrText(activeView, 'data-cascade-id') ? activeView : activeView.closest?.('[data-cascade-id]'))) || editor?.closest?.('[data-cascade-id]') || null;
 const cascadeId = (attrText(cascadeHost, 'data-cascade-id') || (activeView ? 'default-main' : '')).trim();
 return { view: activeView, composerRoot, cascadeId, editor };
}
function extractCleanNodeText(node) {
 if (!node) return '';
 const SKIP_SEL = '[data-testid="worked-for-collapsible"], [data-testid="tool-group-collapsible"], [data-testid="changed-files-card"], [data-testid="user-message-actions"], [data-testid="step-plan"], .ag-prism-thought-overlay, .ag-prism-thought-raw-toggle, [data-ag-owned], [data-ag-cf-owned], [data-ag-ss-owned], [data-ag-prism-suggester-owned], [data-ag-prism-ctx-menu], [data-ag-no-i18n], [data-agi18n-ignore], [data-ag-cs-inline-diff], button, script, style, svg, [aria-hidden="true"]';
 const BLOCK_TAGS = /^(?:P|DIV|LI|PRE|H[1-6]|BLOCKQUOTE|SECTION|ARTICLE)$/;
 const walk = (n) => {
  if (!n) return '';
  if (n.nodeType === 3) return nodeText(n);
  if (n.nodeType !== 1 || (isFn(n.matches) && safeRun(() => n.matches(SKIP_SEL)))) return '';
  const tag = String(n.tagName || '').toUpperCase();
  if (tag === 'BR') return '\n';
  let acc = '';
  for (let c = n.firstChild; c; c = c.nextSibling) acc += walk(c);
  return BLOCK_TAGS.test(tag) ? acc + '\n' : acc;
 };
 return walk(node).replace(/^(?:Agent said|You said)\s*\n+/i, '').replace(/^Worked for [^\n]+\n+/i, '').replace(/^(?:Agent working|Running[^\n]*)\s*\n*/gim, '').replace(/\n{3,}/g, '\n\n').trim();
}
const CF_SKIP_SEL = 'button,script,style,svg,[hidden],[aria-hidden="true"]';
const CF_TOKEN_RE = /(?:[A-Za-z0-9_.-]*[A-Za-z][A-Za-z0-9_.-]*[\\/])+[A-Za-z0-9_.-]*[A-Za-z][A-Za-z0-9_.-]*|\b[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:m?js|cjs|tsx?|jsx?|json|md|css|scss|html|py|go|rs|cs|swift|ya?ml|toml|sh|bat|ps1|sql|txt|svg|lock)\b/g;
const CF_BRAND_RE = /^(?:node|next|nuxt|vue|react|electron|bun|deno)\.js$/i;
const walkCard = (n) => {
 if (!n) return '';
 if (n.nodeType === 3) return nodeText(n);
 if (n.nodeType !== 1 || n.hidden === true || (isFn(n.matches) && safeRun(() => n.matches(CF_SKIP_SEL)))) return '';
 const kids = n.childNodes?.length ? n.childNodes : n.children;
 if (!kids?.length) return String(n.textContent || '');
 let acc = '';
 for (const k of kids) { const part = walkCard(k); if (part) acc += (acc ? ' ' : '') + part; }
 return acc;
};
function getCfSum(viewEl, maxChars = 240) {
 if (!isFn(viewEl?.querySelectorAll) || maxChars <= 0) return '';
 const cards = qAll(viewEl, '[data-testid="changed-files-card"]'), seen = new Set();
 let out = '';
 for (let i = cards.length - 1; i >= 0; i--) {
  const card = cards[i];
  if (isExcl(card)) continue;
  for (const m of walkCard(card).matchAll(CF_TOKEN_RE)) {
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
const SG_PLEASANTRY_HEAD_RE = /^(?:收到|好[的呀啊]*|明白|没问题|不客气|不用谢|祝好|很高兴能帮到你|ok(?:ay)?|done|sure|got it|np|no problem|you(?:'re| are) welcome|(?:happy|glad) to help|let me know if you need anything else)[!！。.,，\s]*/i;
const SG_PLEASANTRY_TAIL_RE = /^(?:有需要|如果有|如果还有|有任何|随时|再叫|再找|再告诉我|不客气|祝|欢迎随时|请随时|需要其他帮助|为你)[^。\n]{0,48}(?:。[！!。\s]*)?$/i;
function isPleasantrySilence(clean) {
 let rest = clean, hits = 0;
 while (rest) {
  const m = SG_PLEASANTRY_HEAD_RE.exec(rest);
  if (!m || !m[0]) break;
  hits += 1;
  rest = rest.slice(m[0].length);
 }
 return hits > 0 && (!rest || SG_PLEASANTRY_TAIL_RE.test(rest));
}
const SG_LOG_REQ_RE = /(?:(?:请|麻烦|先)?把[^\n。！？!?]{0,40}(?:报错|错误|日志|截图|堆栈|控制台|复现步骤|上下文|output|log|error|screenshot|stack\s*trace)[^\n。！？!?]{0,24}(?:发我|发给我|贴出来|贴一下|发一下|提供|附上|给我|paste|share|send|provide)|(?:贴一下|发一下|发我|提供一下|附上)[^\n。！？!?]{0,24}(?:报错|错误|日志|截图|堆栈|控制台|复现步骤)|(?:paste|share|send|provide|attach)\s+(?:(?:the|your|a)\s+)?(?:(?:full|complete|raw|exact|entire)\s+)?(?:error|logs?|stack|console|screenshot|repro))/i;
const SG_CHOICE_TAIL_RE = /(?:确认后我(?:再|就)?(?:继续|开工|修改|开始)|等待你的?确认|please\s+confirm|let\s+me\s+know\s+which)/i;
const SG_CHOICE_Q_RE = /(?:方案\s*[AB]|选哪|倾向哪|还是方案|确认|是否要我|是否需要我|which\s+(?:option|approach|one)|option\s*[ab]\b|should\s+i\s+(?:proceed|go\s+ahead|apply)|want\s+me\s+to|shall\s+i)/i;
const SG_COLLOQUIAL_RE = /(?:(?:要|需要|要不要|需不需要)(?:我|帮你|顺手)[^\n。！？!?]{0,36}[?？吗]|(?:可以|好|行)吗[?？]?|would\s+you\s+like\s+me\s+to\b[^\n?!.]{0,40}[?]?)\s*$/i;
function isTailSilent(text) {
 const clean = String(text || '').replace(/\s+/g, ' ').trim();
 if (clean.length < 6 || isPleasantrySilence(clean)) return true;
 const tail = clean.split(/(?<=[。！？!?])|\.\s+/).map((s) => s.trim()).filter(Boolean).slice(-2).join(' ');
 return SG_LOG_REQ_RE.test(tail) || SG_CHOICE_TAIL_RE.test(tail) || SG_COLLOQUIAL_RE.test(tail) || (/[?？]\s*$/.test(tail) && SG_CHOICE_Q_RE.test(tail));
}
function getTurns(viewEl) {
 const rawNodes = qAll(viewEl, '[data-testid="user-message-content"], [data-testid="user-message-bubble"], [data-testid="planner-response-text"], [data-testid="agent-response"]').filter((el) => !isExcl(el));
 if (!rawNodes.length) return [];
 const rawSet = new Set(rawNodes), hasNestedRaw = new Set(), revTurns = [];
 for (let i = rawNodes.length - 1; i >= 0; i--) {
  const el = rawNodes[i];
  let nested = hasNestedRaw.has(el);
  if (!nested) {
   for (let cur = el.parentElement || el.parentNode; cur && cur !== viewEl; cur = cur.parentElement || cur.parentNode) {
    if (rawSet.has(cur)) { hasNestedRaw.add(el); nested = true; break; }
   }
  }
  if (nested) continue;
  const role = attrText(el, 'data-testid').startsWith('user-') ? 'user' : 'assistant';
  const prev = revTurns[revTurns.length - 1];
  if (revTurns.length >= 6 && (!prev || prev.role !== role)) break;
  const text = extractCleanNodeText(el);
  if (!text) continue;
  if (prev && prev.role === role) prev.text = `${text}\n\n${prev.text}`.slice(-2400);
  else revTurns.push({ role, text });
 }
 return revTurns.reverse();
}
function hasInd(scopeEl, selector) {
 return qAll(scopeEl, selector).some((n) => !isExcl(n) && isVis(n));
}
function isBlocked(doc) {
 if (!doc) return false;
 return hasInd(doc, BLOCKING_UI_SEL);
}
function getComposerText(edEl) {
 return !edEl ? '' : isStr(edEl.value) ? edEl.value : isStr(edEl.__lexicalTextContent) ? edEl.__lexicalTextContent : String(edEl.textContent || '');
}
function insertTextIntoComposer(doc, edEl, text) {
 if (!edEl || !text) return false;
 safeRun(() => edEl.focus?.());
 const win = doc?.defaultView || G;
 const fireInput = (extra) => safeRun(() => {
  const Ev = win?.InputEvent || win?.Event || (isFn(Event) ? Event : null);
  if (isFn(Ev)) edEl.dispatchEvent(new Ev('input', { bubbles: true, ...extra }));
 });
 if (isStr(edEl.value)) {
  edEl.value = text;
  safeRun(() => { edEl.selectionStart = edEl.selectionEnd = text.length; });
  fireInput();
  return true;
 }
 const viaLexical = safeRun(() => {
  const lex = edEl.__lexicalEditor;
  if (!lex?._commands || !isFn(lex._commands.keys) || !isFn(lex.dispatchCommand)) return false;
  safeRun(() => lex.focus?.());
  for (const cmd of lex._commands.keys()) if (cmd?.type === 'CONTROLLED_TEXT_INSERTION_COMMAND') { lex.dispatchCommand(cmd, text); return true; }
  return false;
 });
 if (viaLexical) return true;
 if (safeRun(() => isFn(doc?.execCommand) && doc.execCommand('insertText', false, text))) return true;
 return Boolean(safeRun(() => { edEl.textContent = text; fireInput({ data: text, inputType: 'insertText' }); return true; }));
}
function createReturnArrowSvg(doc) {
 const mk = (tag, pairs) => {
  const el = isFn(doc.createElementNS) ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag);
  for (let i = 0; i < pairs.length; i += 2) setA(el, pairs[i], pairs[i + 1]);
  return el;
 };
 const svg = mk('svg', ['class', 'ag-prism-sg-icon', 'viewBox', '0 0 16 16', 'width', '14', 'height', '14', 'fill', 'none', 'aria-hidden', 'true']);
 const stroke = ['stroke', 'currentColor', 'stroke-width', '1.5', 'stroke-linecap', 'round', 'stroke-linejoin', 'round'];
 for (const d of ['M3.5 3.5V7.5C3.5 9.15685 4.84315 10.5 6.5 10.5H12.5', 'M9.75 7.75L12.5 10.5L9.75 13.25']) svg.appendChild(mk('path', ['d', d, ...stroke]));
 return svg;
}
function findMount(snap) {
 const view = snap?.view;
 if (!view) return null;
 const vp = qAll(view, '[data-testid="autoscroll-viewport"]').find((n) => !isExcl(n)) || null;
 if (vp) {
  let fb = null;
  for (const ch of vp.children || vp.childNodes || []) {
   if (!ch || ch.nodeType !== 1 || String(ch.tagName || '').toUpperCase() !== 'DIV') continue;
   const t = String(ch.className || '').split(/\s+/);
   if (t.includes('mx-auto') && t.includes('w-full')) {
    if (!fb) fb = ch;
    if (ch.querySelector?.('[data-testid="planner-response-text"], [data-testid="agent-response"], [data-testid="user-message-content"], [data-testid="user-message-bubble"]')) return { parent: ch, before: null };
   }
  }
  if (fb) return { parent: fb, before: null };
 }
 let before = null;
 for (const ch of view.children || view.childNodes || []) {
  if (ch?.nodeType === 1 && (attrText(ch, 'data-testid') === 'agent-input-box' || String(ch.className || '').split(/\s+/).includes('surface-composer'))) { before = ch; break; }
 }
 if (!before && snap.composerRoot?.parentNode === view) before = snap.composerRoot;
 return { parent: view, before };
}
function normList(res) {
 if (Array.isArray(res?.suggestions)) {
  const out = res.suggestions.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 3);
  if (out.length) return out;
 }
 return isStr(res?.suggestion) && res.suggestion.trim() ? [res.suggestion.trim()] : [];
}
function createPromptSuggesterRuntime(env = {}) {
 const win = env.window || G;
 const doc = env.document || (win && win.document) || null;
 if (!doc) return null;
 const bridge = createSuggesterBridge(win);
 for (const tg of [win, G]) safeRun(() => { tg.__agPrismSuggesterBridge = bridge; tg.__agPrismSuggesterResolve = bridge.resolve; });
 const nowMs = isFn(env.now) ? env.now : () => (isFn(win?.Date?.now) ? win.Date.now() : Date.now());
 const computeTurnSig = (turns) => turns.map((t) => `${t.role}:${t.text.length}:${t.text.slice(-48)}`).join('|');
 const computeAnchorSig = (turns) => turns.map((t, i) => (t.role === 'user' ? `u:${i}:${t.text.slice(0, 64)}:${t.text.slice(-32)}` : `a:${i}`)).join('|');
 const computeViewSig = (turns, viewEl, cf) => `${computeTurnSig(turns)}#${cf === undefined ? getCfSum(viewEl) : cf}`;
 let destroyed = false, runtimeActive = false, reqCounter = 0, acceptingNow = false;
 let config = { enabled: false, ttlMinutes: 15 }, backendMeta = { aiReady: false, engine: 'unconfigured', profileName: '', model: '' };
 let mutObserver = null, mountRaf = 0, mountRafUsesTimeout = false, curCid = '', settleTimer = null, settleCid = '', settleCompletedAt = 0;
 let ttlExpiryTimer = null, mutDebounceTimer = 0, lastHost = null, lastSig = '', pendingHiddenCheck = false;
 const getSessKey = () => (getMain(doc)?.cascadeId || curCid || 'default-main').trim();
 const isolateForSession = (key) => {
  const k = String(key || '');
  if (!k || k === snapshot.sessionKey) return;
  snapshot.sessionKey = k; snapshot.status = 'idle'; snapshot.suggestions = []; snapshot.errorCode = ''; snapshot.error = ''; snapshot.inputSig = '';
  if (curCid && curCid !== k) cancelReq(curCid, 2000);
  emitSnapshot();
 };
 const sessionStore = new Map(), runMap = new Map(), sbRunMap = new Map(), bgDoneAt = new Map(), inflight = new Map(), listeners = [], subscribers = new Set();
 const snapshot = { enabled: false, status: 'idle', suggestions: [], errorCode: '', error: '', updatedAt: 0, sessionKey: '', inputSig: '' };
 const readSnapshot = () => ({ ...snapshot, suggestions: [...snapshot.suggestions] });
 const emitSnapshot = () => { if (!destroyed) { const copy = readSnapshot(); for (const listener of [...subscribers]) safeRun(() => listener(copy)); } };
 const patchSnapshot = (patch) => {
  Object.assign(snapshot, patch, { enabled: Boolean(config.enabled), updatedAt: Date.now(), sessionKey: getSessKey() });
  emitSnapshot();
 };
 const setSnap = (status, suggestions = [], errorCode = '', error = '', inputSig = '') => patchSnapshot({ status, suggestions, errorCode, error, inputSig });
 const resetSnapshot = (status = 'idle', errorCode = '', error = '') => setSnap(status, [], errorCode, error);
 const inferErrorCode = (res, err) => {
  if (res?.errorCode) return String(res.errorCode);
  const reason = String(res?.reason || err?.reason || ''), msg = String(res?.error || err?.message || '').toLowerCase();
  if (reason === 'ai-not-configured' || /profile|not configured/.test(msg)) return 'no_profile';
  if (/auth|unauthorized|forbidden|\b401\b|\b403\b|api key/.test(msg)) return 'auth_failed';
  if (/rate limit|\b429\b|quota/.test(msg)) return 'rate_limited';
  if (reason === 'rpc-timeout' || /timeout|timed out/.test(msg)) return 'timeout';
  return reason === 'upstream-error' ? 'provider_error' : 'network_error';
 };
 const settleSnapshot = (res, err, fallbackMsg, hasList) => {
  const code = inferErrorCode(res, err), msg = String(res?.error || err?.message || res?.reason || fallbackMsg || 'request_failed');
  if (code === 'disabled' || code === 'cancelled') return resetSnapshot('idle', code, '');
  if (/^(empty[-_]conversation|no[-_]clear[-_]step|no[-_]suggestions)$/.test(code) || (!res && !err) || (res?.ok && !hasList)) return resetSnapshot('ready', '', '');
  return resetSnapshot('error', code, msg);
 };
 const getTtlMs = () => { const m = Number(config.ttlMinutes); return Math.max(60000, (Number.isFinite(m) && m > 0 ? m : 15) * 60 * 1000); };
 const on = (target, type, fn, opts) => {
  if (!isFn(target?.addEventListener)) return;
  target.addEventListener(type, fn, opts);
  listeners.push(() => safeRun(() => target.removeEventListener(type, fn, opts)));
 };
 const getLabels = () => { const [header, group] = (FOLLOWUP_LABELS[resolveDocLang(doc)] || FOLLOWUP_LABELS.en).split('|'); return { header, group: group || header }; };
 const rmLegacy = () => {
  safeRun(() => qAll(doc, LEGACY_SEL).forEach((n) => n.remove()));
  safeRun(() => qAll(doc, '[data-ag-prism-ghost-active]').forEach((el) => { el.removeAttribute('data-ag-prism-ghost-active'); el.style?.removeProperty?.('--ag-prism-ghost-min-h'); }));
 };
 const ensureStyle = () => {
  if (destroyed || !config.enabled || doc.getElementById(STYLE_ID)) return;
  const st = doc.createElement('style'); st.id = STYLE_ID; markNoTrOwned(st); st.textContent = FOLLOWUP_CSS;
  (doc.head || doc.documentElement)?.appendChild(st);
 };
 const clrRaf = () => {
  if (!mountRaf) return;
  const id = mountRaf, isTimeout = mountRafUsesTimeout; mountRaf = 0; mountRafUsesTimeout = false;
  if (!isTimeout && isFn(win?.cancelAnimationFrame)) safeRun(() => win.cancelAnimationFrame(id));
  clearTimer(id);
 };
 const clrTtl = () => { clearTimer(ttlExpiryTimer); ttlExpiryTimer = null; };
 const clrMut = () => { clearTimer(mutDebounceTimer); mutDebounceTimer = 0; };
 const clrSettle = () => { clearTimer(settleTimer); settleTimer = null; settleCid = ''; settleCompletedAt = 0; };
 const drainMo = () => { if (isFn(mutObserver?.takeRecords)) safeRun(() => mutObserver.takeRecords()); };
 const rmCardsDom = () => {
  lastHost = null; lastSig = '';
  const nodes = qAll(doc, CARDS_SEL);
  if (!nodes.length) return;
  nodes.forEach((n) => n.remove());
  drainMo();
 };
 const cancelReq = (cid, timeoutMs) => {
  const rid = inflight.get(cid);
  if (rid) { inflight.delete(cid); void bridge.call('cancel', { requestId: rid }, timeoutMs).catch(() => {}); }
 };
 const SPINNER_SEL = '[data-testid="status-loading-spinner"], .lucide-square, .lucide-circle-stop';
 const COMPOSER_NOISE_RE = /取消置顶|取消固定|unpin|\b(?:pin|menu|more|options|delete|archive|rename|close|dismiss|voice|context)\b/i;
 const scanStopButtons = (rootEl, strict) => {
  if (!isFn(rootEl?.querySelectorAll)) return false;
  if (rootEl.querySelector?.(strict ? '.lucide-square, .lucide-circle-stop' : SPINNER_SEL)) return true;
  for (const b of qAll(rootEl, 'button, [role="button"]')) {
   if (strict && !isVis(b)) continue;
   const tid = attrText(b, 'data-testid').trim(), lbl = (attrText(b, 'aria-label') || attrText(b, 'title')).trim();
   if (strict && COMPOSER_NOISE_RE.test(`${tid} ${lbl}`)) continue;
   if (strict ? /(?:^|[^a-z])(?:stop|cancel|abort)(?:[^a-z]|$)/i.test(tid) || /(?:^|\b)(?:stop|cancel|abort)(?:\b|$)|停止|取消|中止/i.test(lbl) : /(?:stop|cancel)/i.test(tid) || /(?:stop|cancel|停止|取消)/i.test(lbl)) return true;
  }
  return false;
 };
 const isSbRun = (row) => Boolean(row) && !isExcl(row) && (attrText(row, 'data-ag-cs-row-running') === '1' || scanStopButtons(row, false));
 const scanBgDone = (activeCid) => {
  const now = nowMs(), ttlMs = getTtlMs();
  for (const row of qAll(doc, '[data-testid="conversation-row-sidebar"]')) {
   const rawCid = attrText(row, 'data-cascade-id').trim();
   if (!rawCid) continue;
   const rowRunning = isSbRun(row), wasRowRunning = Boolean(sbRunMap.get(rawCid));
   sbRunMap.set(rawCid, rowRunning);
   if (rowRunning) bgDoneAt.delete(rawCid);
   else if (wasRowRunning && rawCid !== activeCid) bgDoneAt.set(rawCid, now);
  }
  for (const [k, ts] of bgDoneAt.entries()) if (now - ts > ttlMs) bgDoneAt.delete(k);
 };
 const findSbRow = (cid) => (cid ? qAll(doc, '[data-testid="conversation-row-sidebar"]').find((r) => attrText(r, 'data-cascade-id').trim() === cid) || null : null);
 const isDisCtrl = (el) => Boolean(el?.disabled === true || el?.hasAttribute?.('disabled') || attrText(el, 'aria-disabled') === 'true');
 const hasIdleSend = (composerRoot) =>
  Boolean(composerRoot) &&
  qAll(composerRoot, '[data-testid="send-button"], [data-testid="input-send-button"]').some(
   (b) => !isExcl(b) && isVis(b) && !isDisCtrl(b)
  );
 const isSnapRun = (snap) => {
  if (!snap) return false;
  if (hasInd(snap.view, HARD_RUNNING_SEL) || hasInd(snap.composerRoot, HARD_RUNNING_SEL)) return true;
  if (scanStopButtons(snap.composerRoot, true)) return true;
  if (!hasIdleSend(snap.composerRoot) && (hasInd(snap.view, STREAM_THOUGHT_SEL) || hasInd(snap.composerRoot, STREAM_THOUGHT_SEL))) return true;
  if (!snap.cascadeId) return false;
  const sbRow = findSbRow(snap.cascadeId);
  return Boolean(sbRow && isSbRun(sbRow));
 };
 const touchEntry = (cascadeId, patch) => {
  if (!cascadeId) return null;
  const prev = sessionStore.get(cascadeId) || { turnSig: '', anchorSig: '', suggestions: [], dismissed: false, sampledSig: '', createdAt: 0 };
  const next = { ...prev, ...patch };
  sessionStore.delete(cascadeId);
  sessionStore.set(cascadeId, next);
  while (sessionStore.size > MAX_SESS) sessionStore.delete(sessionStore.keys().next().value);
  return next;
 };
 const getOffered = () => {
  if (destroyed || !config.enabled) return null;
  const snap = getMain(doc);
  if (!snap.cascadeId || !snap.editor || !snap.view) return null;
  if (isSnapRun(snap) || isBlocked(doc)) return null;
  const entry = sessionStore.get(snap.cascadeId);
  if (!entry || entry.dismissed || !Array.isArray(entry.suggestions) || entry.suggestions.length === 0 || (!entry.anchorSig && !entry.turnSig)) return null;
  const ttlMs = getTtlMs(), now = nowMs();
  if (entry.createdAt > 0 && now - entry.createdAt > ttlMs) {
   touchEntry(snap.cascadeId, { suggestions: [], turnSig: '', anchorSig: '', createdAt: 0 });
   return null;
  }
  const curTurns = getTurns(snap.view);
  if (curTurns.length === 0 || curTurns[curTurns.length - 1].role !== 'assistant') return null;
  const curAnchor = computeAnchorSig(curTurns);
  if (entry.anchorSig ? curAnchor !== entry.anchorSig : computeViewSig(curTurns, snap.view) !== entry.turnSig) return null;
  const remainMs = entry.createdAt > 0 ? Math.max(0, ttlMs - (now - entry.createdAt)) : ttlMs;
  return { ...snap, suggestions: [...entry.suggestions], turnSig: entry.turnSig || curAnchor, anchorSig: entry.anchorSig || curAnchor, remainMs };
 };
 const dismissFollowupCards = (opts = {}) => {
  const snap = getMain(doc);
  const cid = opts.cascadeId || snap.cascadeId || curCid;
  if (cid) {
   if (!opts.fromCancel) cancelReq(cid, 2500);
   const existing = sessionStore.get(cid);
   if (existing) {
    if (opts.markDismissed) touchEntry(cid, { dismissed: true });
    else if (!opts.keepSuggestion) touchEntry(cid, { suggestions: [], turnSig: '', anchorSig: '', dismissed: false });
   }
  }
  rmCardsDom();
 };
 const applyFollowupCard = (text, ownerCid = '') => {
  if (destroyed || !config.enabled || acceptingNow || !text) return false;
  if (isBlocked(doc)) return false;
  const snap = getMain(doc);
  if (!snap.editor || !snap.cascadeId || (ownerCid && snap.cascadeId !== ownerCid)) return false;
  acceptingNow = true;
  try {
   const strictFocus = (win && win.__agPrismStrictInputFocus) || G.__agPrismStrictInputFocus || null;
   safeRun(() => strictFocus?.allowReturnFocus?.(doc, snap.editor, 250));
   const ok = insertTextIntoComposer(doc, snap.editor, text);
   if (!ok) return false;
   safeRun(() => snap.editor.focus?.());
   touchEntry(snap.cascadeId, { dismissed: true });
   rmCardsDom();
   return true;
  } finally {
   acceptingNow = false;
  }
 };
 const selectFollowupCard = (idx = 0) => {
  const offered = getOffered();
  if (!offered || !offered.suggestions.length) {
   rmCardsDom();
   return false;
  }
  const text = offered.suggestions[idx] || offered.suggestions[0];
  return applyFollowupCard(text, offered.cascadeId);
 };
 const syncCards = () => {
  clrTtl();
  const offered = getOffered();
  const mount = offered ? findMount(offered) : null;
  const host = mount?.parent || null;
  if (!offered || !host) {
   rmCardsDom();
   return false;
  }
  ttlExpiryTimer = setTimeout(() => {
   ttlExpiryTimer = null;
   if (!destroyed && config.enabled) syncCards();
  }, Math.min(2147483600, offered.remainMs + 60));
  ttlExpiryTimer?.unref?.();
  const labels = getLabels();
  const nextSig = `${offered.cascadeId}\x1f${offered.anchorSig || offered.turnSig}\x1f${labels.header}\x1f${offered.suggestions.join('\x1e')}`;
  const existingNodes = doc.querySelectorAll ? doc.querySelectorAll(CARDS_SEL) : [];
  let reused = null;
  let removedAny = false;
  for (let i = 0; i < existingNodes.length; i++) {
   const n = existingNodes[i];
   if (
    !reused &&
    n.parentNode === host &&
    n.isConnected !== false &&
    lastHost === host &&
    lastSig === nextSig &&
    (!mount.before || n.nextSibling === mount.before)
   ) {
    reused = n;
   } else {
    n.remove();
    removedAny = true;
   }
  }
  if (reused) {
   if (removedAny) drainMo();
   return true;
  }
  ensureStyle();
  const mkEl = (tag, cls, txt) => { const el = doc.createElement(tag); if (cls) el.className = cls; if (txt !== undefined) el.textContent = txt; return el; };
  const cardsEl = markNoTrOwned(mkEl('div', 'ag-prism-sg-wrap'));
  setA(cardsEl, 'data-testid', CARDS_TESTID); setA(cardsEl, 'data-cascade-owner', offered.cascadeId);
  setA(cardsEl, 'role', 'region'); setA(cardsEl, 'aria-label', labels.group);
  cardsEl.appendChild(mkEl('div', 'ag-prism-sg-label', labels.header));
  const rowEl = mkEl('div', 'ag-prism-sg-row');
  for (let i = 0; i < offered.suggestions.length; i++) {
   const itemText = offered.suggestions[i], btn = mkEl('button', 'ag-prism-sg-card');
   btn.type = 'button'; setA(btn, 'data-testid', CARD_TESTID); setA(btn, 'data-sg-idx', String(i));
   btn.addEventListener('click', (ev) => { ev.preventDefault?.(); ev.stopPropagation?.(); applyFollowupCard(itemText, offered.cascadeId); });
   btn.appendChild(mkEl('span', 'ag-prism-sg-text', itemText));
   btn.appendChild(createReturnArrowSvg(doc));
   rowEl.appendChild(btn);
  }
  cardsEl.appendChild(rowEl);
  if (mount.before && isFn(host.insertBefore)) host.insertBefore(cardsEl, mount.before);
  else host.appendChild(cardsEl);
  lastHost = host; lastSig = nextSig;
  drainMo();
  return true;
 };
 const runSuggestRpc = async (cascadeId, payload, checkEnabled) => {
  const requestId = `sg_${++reqCounter}_${Date.now().toString(36)}`;
  inflight.set(cascadeId, requestId);
  setSnap('loading');
  let res = null, callErr = null;
  try { res = await bridge.call('suggest', { ...payload, lang: resolveDocLang(doc), requestId }, RPC_TMO); }
  catch (err) { callErr = err; }
  if (destroyed || (checkEnabled && !config.enabled) || inflight.get(cascadeId) !== requestId) return { aborted: true };
  inflight.delete(cascadeId);
  return { aborted: false, res, callErr };
 };
 const triggerSuggest = async (opts = {}) => {
  if (destroyed || !config.enabled) return { ok: false, reason: 'disabled' };
  const snap = getMain(doc), tCid = snap.cascadeId;
  if (!tCid || !snap.view || !snap.editor) return { ok: false, reason: 'no-active-cascade' };
  if (isSnapRun(snap) || isBlocked(doc)) return { ok: false, reason: 'agent-running' };
  if (inflight.has(tCid)) return { ok: false, reason: 'already-loading' };
  const turns = getTurns(snap.view);
  if (!turns.length || turns[turns.length - 1].role !== 'assistant') return { ok: false, reason: 'no-completed-assistant-turn' };
  if (opts.fromAuto) {
   if (isTailSilent(turns[turns.length - 1].text)) return { ok: false, reason: 'tail-silence-gate' };
   if (getComposerText(snap.editor).trim().length > 0) return { ok: false, reason: 'composer-non-empty' };
  }
  const changedFiles = getCfSum(snap.view);
  const anchorNow = computeAnchorSig(turns);
  const sigNow = computeViewSig(turns, snap.view, changedFiles), forceRefresh = Boolean(opts.forceRefresh), existing = sessionStore.get(tCid);
  if (!forceRefresh && existing && existing.turnSig === sigNow && existing.suggestions?.length && !existing.dismissed) {
   setSnap('ready', [...existing.suggestions]);
   syncCards();
   return { ok: true, cached: true, suggestions: [...existing.suggestions], suggestion: existing.suggestions[0] };
  }
  touchEntry(tCid, { sampledSig: sigNow });
  const rpc = await runSuggestRpc(tCid, { cascadeId: tCid, turns, ...(changedFiles ? { changedFiles } : {}), forceRefresh }, true);
  if (rpc.aborted) { setSnap('idle'); return { ok: false, cancelled: true }; }
  if (getSessKey() !== tCid) return { ok: false, cancelled: true, reason: 'session-changed' };
  const list = normList(rpc.res);
  const liveExisting = sessionStore.get(tCid);
  if (!rpc.res?.ok || !list.length) {
   if (!forceRefresh && liveExisting && liveExisting.anchorSig === anchorNow && liveExisting.suggestions?.length && !liveExisting.dismissed) {
    setSnap('ready', [...liveExisting.suggestions]);
    syncCards();
    return { ok: false, preserved: true, errorCode: inferErrorCode(rpc.res, rpc.callErr), error: String(rpc.res?.error || rpc.callErr?.message || rpc.res?.reason || 'suggest-failed'), suggestions: [...liveExisting.suggestions] };
   }
   touchEntry(tCid, { suggestions: [], turnSig: '', anchorSig: '', dismissed: false });
   settleSnapshot(rpc.res, rpc.callErr, 'suggest-failed', list.length > 0);
   syncCards();
   return { ok: false, errorCode: snapshot.errorCode, error: snapshot.error };
  }
  const originTs = Number(opts.completedAt) > 0 ? Number(opts.completedAt) : nowMs();
  touchEntry(tCid, { turnSig: sigNow, anchorSig: anchorNow, suggestions: list, dismissed: false, sampledSig: sigNow, createdAt: originTs });
  setSnap('ready', list);
  syncCards();
  return { ok: true, cascadeId: tCid, suggestions: [...list], suggestion: list[0], engine: rpc.res.engine, cached: Boolean(rpc.res.cached) };
 };
 const BRIDGE_OFFLINE_MSG = 'Suggester bridge unavailable';
 const requestSuggestions = async (opts = {}) => {
  const force = Boolean(opts?.force);
  if (destroyed || !config.enabled) { setSnap('idle', [], 'disabled'); return { ok: false, suggestions: [], errorCode: 'disabled', error: '' }; }
  const reqSessionKey = getSessKey();
  const snap = getMain(doc), cascadeId = snap.cascadeId || curCid || 'default-main';
  const turns = snap.view ? getTurns(snap.view) : [];
  const draft = isStr(opts.draft) ? opts.draft : getComposerText(snap.editor);
  const contextText = isStr(opts.contextText) ? opts.contextText : '';
  const changedFiles = isStr(opts.changedFiles) ? opts.changedFiles : getCfSum(snap.view);
  const inputSig = `${cascadeId}\x1f${computeTurnSig(turns)}\x1f${draft}\x1f${contextText}\x1f${changedFiles}`;
  if (!force && snapshot.sessionKey === reqSessionKey && snapshot.inputSig === inputSig && snapshot.status === 'ready' && snapshot.suggestions.length > 0 && Date.now() - snapshot.updatedAt <= getTtlMs()) {
   return { ok: true, suggestions: [...snapshot.suggestions], source: 'cache' };
  }
  const rpc = await runSuggestRpc(cascadeId, { cascadeId, turns, draft, contextText, ...(changedFiles ? { changedFiles } : {}), forceRefresh: force }, false);
  if (rpc.aborted) return { ok: false, suggestions: [], errorCode: snapshot.errorCode, error: snapshot.error };
  if (getSessKey() !== reqSessionKey) return { ok: false, suggestions: [], errorCode: 'cancelled', error: '', reason: 'session-changed' };
  const list = normList(rpc.res), bridgeOffline = rpc.res?.reason === 'bridge-offline' || rpc.res?.reason === 'bridge-disposed';
  if (bridgeOffline || !rpc.res?.ok || !list.length) {
   settleSnapshot(bridgeOffline ? { reason: rpc.res.reason, error: BRIDGE_OFFLINE_MSG } : rpc.res, rpc.callErr, 'suggest-failed', list.length > 0);
   return { ok: false, suggestions: [], errorCode: snapshot.errorCode, error: snapshot.error };
  }
  setSnap('ready', list, '', '', inputSig);
  return { ok: true, suggestions: [...list], source: 'live' };
 };
 const subscribe = (listener) => (isFn(listener) ? (subscribers.add(listener), () => { subscribers.delete(listener); }) : () => {});
 const schedSettle = (cid, delayMs, completedAtTs = 0, retriesLeft = 4) => {
  clrSettle();
  settleCid = cid;
  settleCompletedAt = completedAtTs > 0 ? completedAtTs : nowMs();
  settleTimer = setTimeout(() => {
   settleTimer = null;
   const targetCid = settleCid, targetCompletedAt = settleCompletedAt;
   settleCid = '';
   settleCompletedAt = 0;
   if (destroyed || !config.enabled || !targetCid) return;
   if (nowMs() - targetCompletedAt > getTtlMs()) {
    bgDoneAt.delete(targetCid);
    return;
   }
   const latestSnap = getMain(doc);
   if (latestSnap.cascadeId !== targetCid || !latestSnap.view || !latestSnap.editor) return;
   if (isSnapRun(latestSnap) || isBlocked(doc)) return;
   const turns = getTurns(latestSnap.view);
   const hasAssistantTail = turns.length > 0 && turns[turns.length - 1].role === 'assistant';
   const sig = hasAssistantTail ? computeViewSig(turns, latestSnap.view) : '';
   const prevEntry = sessionStore.get(targetCid);
   if (!hasAssistantTail || !sig || (prevEntry && prevEntry.sampledSig === sig)) {
    if (retriesLeft > 0) schedSettle(targetCid, 360, targetCompletedAt, retriesLeft - 1);
    else bgDoneAt.delete(targetCid);
    return;
   }
   bgDoneAt.delete(targetCid);
   void triggerSuggest({ fromAuto: true, completedAt: targetCompletedAt });
  }, delayMs);
 };
 const regIdleSig = (cid, view) => {
  if (!view || sessionStore.has(cid)) return;
  const turns = getTurns(view);
  const existingSig = turns.length ? computeViewSig(turns, view) : '';
  if (existingSig) touchEntry(cid, { turnSig: '', suggestions: [], dismissed: false, sampledSig: existingSig, createdAt: 0 });
 };
 const checkState = () => {
  if (destroyed || !config.enabled) return;
  const snap = getMain(doc);
  const cid = snap.cascadeId;
  scanBgDone(cid);
  if (!cid || !snap.view) {
   curCid = '';
   clrSettle();
   clrTtl();
   rmCardsDom();
   return;
  }
  const runningNow = isSnapRun(snap);
  if (cid !== curCid) {
   isolateForSession(cid);
   curCid = cid;
   clrSettle();
   runMap.set(cid, runningNow);
   syncCards();
   const bgTs = bgDoneAt.get(cid) || 0;
   if (bgTs > 0) {
    const ageMs = nowMs() - bgTs;
    if (ageMs < 0 || ageMs > getTtlMs()) bgDoneAt.delete(cid);
    else if (!runningNow && config.enabled) schedSettle(cid, 320, bgTs, 5);
    return;
   }
   regIdleSig(cid, runningNow ? null : snap.view);
   return;
  }
  const wasRunning = Boolean(runMap.get(cid));
  runMap.set(cid, runningNow);
  if (runningNow) {
   bgDoneAt.delete(cid);
   if (sessionStore.has(cid)) touchEntry(cid, { suggestions: [], turnSig: '', anchorSig: '', dismissed: false });
   if (settleCid === cid) clrSettle();
   cancelReq(cid, 2500);
   rmCardsDom();
   return;
  }
  if (wasRunning && !runningNow && config.enabled) {
   bgDoneAt.delete(cid);
   schedSettle(cid, AUTO_SETTLE_MS, nowMs(), 4);
   return;
  }
  const pendingBgDoneAt = bgDoneAt.get(cid) || 0;
  if (pendingBgDoneAt > 0 && config.enabled && !settleTimer && !inflight.has(cid)) {
   const ageMs = nowMs() - pendingBgDoneAt;
   if (ageMs >= 0 && ageMs <= getTtlMs()) {
    schedSettle(cid, 280, pendingBgDoneAt, 4);
    return;
   }
   bgDoneAt.delete(cid);
  }
  if (!settleTimer && !inflight.has(cid)) regIdleSig(cid, snap.view);
  syncCards();
 };
 const isVtB = () => {
  const h = doc?.documentElement;
  return Boolean(h?.classList?.contains?.('ag-th-sw') || h?.getAttribute?.('data-ag-br-vt-freeze') === '1');
 };
 const isTrG = () => Boolean(isVtB() || (win?.__agDomBus || win?.__agPrismDomBus)?.isTransitionGuarded?.());
 let vtOff = null;
 const clrVt = () => { if (vtOff) { safeRun(vtOff); vtOff = null; } };
 const schedMount = () => {
  if (destroyed || !config.enabled || mountRaf) return;
  const onMountTick = () => {
   mountRaf = 0;
   mountRafUsesTimeout = false;
   if (isTrG()) { schedMut(); return; }
   checkState();
  };
  mountRafUsesTimeout = typeof win?.requestAnimationFrame !== 'function';
  mountRaf = mountRafUsesTimeout ? setTimeout(onMountTick, 32) : win.requestAnimationFrame(onMountTick);
 };
 const schedMut = () => {
  if (destroyed || !config.enabled) return;
  clrMut(); clrVt();
  const vt = isVtB(), g = vt || isTrG();
  const fire = () => { clrVt(); mutDebounceTimer = 0; if (isTrG()) return schedMut(); schedMount(); };
  if (vt && isFn(doc?.addEventListener)) {
   const onR = () => { clrMut(); fire(); };
   doc.addEventListener('ag-br:vt-resume', onR, { once: true });
   vtOff = () => doc.removeEventListener?.('ag-br:vt-resume', onR);
  }
  mutDebounceTimer = setTimeout(fire, vt ? 1100 : (g ? 320 : 120));
 };
 const activateRuntime = () => {
  if (destroyed || runtimeActive) return;
  runtimeActive = true;
  ensureStyle();
  const initSnap = getMain(doc);
  curCid = initSnap.cascadeId;
  snapshot.sessionKey = getSessKey();
  if (curCid) {
   const initRunning = isSnapRun(initSnap);
   runMap.set(curCid, initRunning);
   if (!initRunning) regIdleSig(curCid, initSnap.view);
  }
  scanBgDone(curCid);
  on(doc, 'visibilitychange', () => { if (!destroyed && config.enabled && !doc.hidden && pendingHiddenCheck) { pendingHiddenCheck = false; schedMut(); } }, true);
  const domBus = (win && (win.__agDomBus || win.__agPrismDomBus)) || null;
  if (!(domBus?.subscribe || isFn(win?.MutationObserver)) || !doc.documentElement) return;
  const isHcPortal = (n) => {
   if (!n || n.nodeType !== 1 || n === doc.body || n === doc.documentElement) return false;
   const f = n.firstElementChild;
   return Boolean(n.hasAttribute?.('data-hover-card-popup') || f?.hasAttribute?.('data-hover-card-popup') || f?.firstElementChild?.hasAttribute?.('data-hover-card-popup') || (n.hasAttribute?.('data-base-ui-portal') && n.querySelector?.('[data-hover-card-popup]')));
  };
  const isOwn = (n) => Boolean(n?.nodeType === 1 && (n.id === 'ag-prism-prompt-suggester-root' || n.id === STYLE_ID || n.hasAttribute?.('data-ag-prism-suggester-owned') || attrText(n, 'data-testid') === CARDS_TESTID));
  const someMutNode = (m, fn) => {
   for (const list of [m.addedNodes, m.removedNodes]) {
    if (!list) continue;
    for (let i = 0; i < list.length; i++) if (fn(list[i])) return true;
   }
   return false;
  };
  const hasMutNode = (m) => Boolean((m.addedNodes && m.addedNodes.length) || (m.removedNodes && m.removedNodes.length));
  const Q_TAGS = new Set('DIV|SECTION|ARTICLE|MAIN|ASIDE|FOOTER|HEADER|NAV'.split('|'));
  const matchTidOrQ = (n, tids, sel, budget) => {
   if (!n || n.nodeType !== 1) return false;
   if (tids.has(attrText(n, 'data-testid')) || (n.hasAttribute?.('data-ag-cs-row-running') && sel.includes('row-running'))) return true;
   if (!budget || budget.n <= 0 || !(n.firstElementChild || n.children?.length) || !Q_TAGS.has(String(n.tagName || '').toUpperCase())) return false;
   budget.n--;
   return Boolean(n.querySelector?.(sel));
  };
  const SB_TIDS = new Set(['conversation-row-sidebar', 'status-loading-spinner']);
  const VP_TIDS = new Set([...RUNNING_TESTIDS, 'thinking-collapsible-trigger', 'user-message-content', 'user-message-bubble', 'planner-response-text', 'agent-response']);
  const OWNED_SEL = `[data-ag-prism-suggester-owned],${CARDS_SEL},#ag-prism-overlay-portal,.ag-cs-ctx-menu,[data-ag-prism-ctx-menu],[data-hover-card-popup],.toast-viewport`;
  const SB_SCOPE_SEL = 'aside,[data-testid="sidebar-split"]>div:first-child,[data-testid="conversation-list-sidebar"],[data-testid="project-header"]';
  const SB_QUERY_SEL = '[data-testid="conversation-row-sidebar"],[data-testid="status-loading-spinner"],[data-ag-cs-row-running]';
  const VP_QUERY_SEL = [...VP_TIDS].map((tid) => `[data-testid="${tid}"]`).join(',');
  const isSuggesterNoise = (m, budget) => {
   const t = m?.target, el = t && (t.nodeType === 1 ? t : t.parentElement);
   if (!el || isOwn(el) || isHcPortal(el)) return true;
   if (m.type === 'childList' && hasMutNode(m)) {
    if (!someMutNode(m, (n) => !isOwn(n))) return true;
    if (el === doc.body && !someMutNode(m, (n) => !isHcPortal(n))) return true;
   }
   if (typeof el.closest !== 'function') return false;
   if (el.closest(OWNED_SEL)) return true;
   if (m.type === 'attributes' && m.attributeName === 'class') {
    const tid = attrText(el, 'data-testid');
    if (tid !== 'conversation-view' && tid !== 'agent-input-box' && tid !== 'conversation-row-sidebar' && !el.hasAttribute?.('data-cascade-id') && !el.classList?.contains?.('agy-home')) return true;
   }
   if (m.type !== 'childList') return false;
   const inSidebar = Boolean(el.closest(SB_SCOPE_SEL));
   const scopeSel = inSidebar ? SB_QUERY_SEL : el.closest('[data-testid="autoscroll-viewport"]') ? VP_QUERY_SEL : '';
   if (!scopeSel) return false;
   return !someMutNode(m, (n) => matchTidOrQ(n, inSidebar ? SB_TIDS : VP_TIDS, scopeSel, budget));
  };
  const onMut = (muts) => {
   if (destroyed || !config.enabled) return;
   if (doc.hidden) { pendingHiddenCheck = true; return; }
   const budget = { n: 8 };
   let sawRootNonClass = false, sawRootClass = false;
   for (let i = 0; i < muts.length; i++) {
    const m = muts[i];
    if (m.type === 'attributes' && m.target === doc.documentElement) {
     if (m.attributeName === 'class') sawRootClass = true;
     else sawRootNonClass = true;
     continue;
    }
    if ((m.type === 'childList' || m.type === 'attributes') && !isSuggesterNoise(m, budget)) { schedMut(); return; }
   }
   if (sawRootNonClass || sawRootClass) {
    if (isTrG()) schedMut();
    else if (sawRootNonClass || doc.querySelector?.(CARDS_SEL)) syncCards();
   }
  };
  const obsOpts = { childList: true, subtree: true, attributes: true, attributeFilter: 'data-cascade-id|data-ag-cs-row-running|data-ag-cs-lang|data-ag-prism-lang|data-ag-pp-open|data-ag-cs-model-menu|hidden|class|data-op-thought-state'.split('|') };
  if (domBus?.subscribe) mutObserver = { disconnect: domBus.subscribe('suggester-dom', onMut, { doc, win, priority: 'low', observeOptions: obsOpts }) };
  else { mutObserver = new win.MutationObserver(onMut); mutObserver.observe(doc.documentElement, obsOpts); }
 };
 const deactivateRuntime = () => {
  runtimeActive = false; clrSettle(); clrTtl(); clrMut(); clrVt(); clrRaf();
  lastHost = null; lastSig = ''; pendingHiddenCheck = false;
  if (mutObserver) { safeRun(() => mutObserver.disconnect()); mutObserver = null; }
  while (listeners.length) safeRun(listeners.pop());
  for (const [, rid] of inflight.entries()) void bridge.call('cancel', { requestId: rid }, 2000).catch(() => {});
  inflight.clear();
  for (const store of [sessionStore, runMap, sbRunMap, bgDoneAt]) store.clear();
  curCid = ''; snapshot.sessionKey = '';
  rmCardsDom();
  doc.getElementById?.(STYLE_ID)?.remove?.();
  doc.documentElement?.removeAttribute?.(HTML_ATTR);
 };
 const applyConfig = (nextCfg = {}, nextBackend = null) => {
  if (destroyed) return;
  if (nextCfg && typeof nextCfg === 'object') {
   const nextTtl = Number(nextCfg.ttlMinutes);
   config = { enabled: nextCfg.enabled === undefined ? config.enabled : Boolean(nextCfg.enabled), ttlMinutes: Number.isFinite(nextTtl) && nextTtl > 0 ? Math.max(1, Math.min(120, Math.round(nextTtl))) : config.ttlMinutes };
  }
  if (nextBackend && typeof nextBackend === 'object') backendMeta = { ...backendMeta, ...nextBackend };
  rmLegacy();
  if (config.enabled) {
   activateRuntime(); ensureStyle(); setA(doc.documentElement, HTML_ATTR, 'on'); syncCards(); patchSnapshot({});
  } else {
   deactivateRuntime(); resetSnapshot('idle', '', '');
  }
 };
 const refresh = async () => {
  const res = await bridge.call('get-config', {}, 6000);
  if (!destroyed && res && res.ok) applyConfig(res.config, res.backend);
  return res;
 };
 const sync = () => {
  rmLegacy();
  if (config.enabled) checkState();
  void refresh();
 };
 const destroy = () => {
  if (destroyed) return;
  destroyed = true;
  deactivateRuntime();
  subscribers.clear();
  rmLegacy();
  doc.getElementById?.(MODEL_DD_STYLE_ID)?.remove?.();
  bridge.dispose();
 };
 const getDebugState = () => {
  const offered = getOffered();
  return {
   destroyed, active: runtimeActive, observerActive: Boolean(mutObserver), listenerCount: listeners.length,
   config: { ...config }, backend: { ...backendMeta }, currentCascadeId: curCid, cardsActive: Boolean(offered),
   loading: Boolean(curCid && inflight.has(curCid)),
   suggestions: offered ? [...offered.suggestions] : [], suggestion: offered ? offered.suggestions[0] || '' : '', trackedSessions: sessionStore.size,
  };
 };
 rmLegacy();
 void refresh();
 return {
  sync, refresh, applyConfig, triggerSuggest, requestSuggestions, getSnapshot: readSnapshot, subscribe,
  checkAgentStateTransition: checkState, selectFollowupCard, dismissFollowupCards,
  extractConversationTurns: () => { const snap = getMain(doc); return snap.view ? getTurns(snap.view) : []; },
  getDebugState, shouldSilenceByAssistantTail: isTailSilent, extractChangedFilesSummary: getCfSum, destroy,
 };
}
createPromptSuggesterRuntime.shouldSilenceByAssistantTail = isTailSilent;
createPromptSuggesterRuntime.extractChangedFilesSummary = getCfSum;
G.__agPrismSuggesterFactory = createPromptSuggesterRuntime;
if (typeof window !== 'undefined' && window) window.__agPrismSuggesterFactory = createPromptSuggesterRuntime;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
