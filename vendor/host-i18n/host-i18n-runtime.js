/**
 * Obsidian Prism — Channel 4 On-Demand Host UI Localization Runtime (UMD, WeakMap reversible, 0fps idle)
 *
 * Upstream Credit:
 *   Dictionary & DOM localization approach inspired by yiheng8023/antigravity-chinese (v3.3.63)
 *   (MIT License, Copyright (c) 2026 Antigravity Chinese Localization Contributors,
 *    https://github.com/yiheng8023/antigravity-chinese).
 *   Re-architected for Obsidian Prism (GPL-3.0-only) as a Zero-ASAR pure CDP on-demand channel.
 */
(function (root, factory) {
if (typeof module === 'object' && module.exports) {
module.exports = factory(root);
} else {
var api = factory(root);
if (root) root.__agPrismHostI18nFactory = api;
}
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (root) {
'use strict';
var hasOwn = Object.prototype.hasOwnProperty;
var ZH_CHAR_RE = /[\u4e00-\u9fa5]/;
var EN_ALPHA_RE = /[a-zA-Z]/;
var _engMod = (root && root.__agPrismHostI18nEngine) || (typeof globalThis !== 'undefined' && globalThis.__agPrismHostI18nEngine) || (typeof module === 'object' && typeof require === 'function' ? require('./host-i18n-engine.js') : null);
var _engRes = _engMod.createHostI18nEngineMod(root, EN_ALPHA_RE, ZH_CHAR_RE, hasOwn, isFn);
var resolveDefaultReverseModule = _engRes[0], splitOuterWhitespace = _engRes[1], createHostI18nEngine = _engRes[2];
function toLookupMap(input) {
var arr = typeof input === 'string' ? input.split('|') : input;
var map = Object.create(null);
for (var i = 0; i < arr.length; i++) map[arr[i]] = 1;
return map;
}
var _t2OwnIg = typeof WeakSet === 'function' ? new WeakSet() : null;
function hasExtIgAttr(el) { return hasAttr(el, 'data-agi18n-ignore') && getAttr(el, 'data-agi18n-ignore') !== 'false' && !(_t2OwnIg && _t2OwnIg.has(el)); }
function hasSkipI18nAttr(el) { return hasAttr(el, 'data-ag-owned') || hasAttr(el, 'data-ag-no-i18n') || hasExtIgAttr(el); }
function hasAnyAttr(el, attrs) { for (var i = 0; i < attrs.length; i++) if (attrs[i] === 'data-agi18n-ignore' ? hasExtIgAttr(el) : hasAttr(el, attrs[i])) return true; return false; }
function getTid(el) { return getAttr(el, 'data-testid'); }
function hasStepRowAttr(el) { return hasAttr(el, 'data-step-rows') || hasAttr(el, 'data-step-index'); }
function hasHoverCard(el) { return hasAttr(el, 'data-hover-card-popup'); }
var MODEL_SEL_ATTRS = 'data-effort|data-ag-cs-model-submenu|data-ag-cs-orch-l2|data-ag-cs-orch-l3|data-ces-orch-row'.split('|');
var STEP_CTL_ROLES = toLookupMap('button|menu|menuitem|tooltip|toolbar|tab|tablist');
var IGNORED_TAGS = toLookupMap('SCRIPT|STYLE|NOSCRIPT|CODE|PRE|SVG|PATH|CANVAS|INPUT|TEXTAREA|SELECT|OPTION|KBD|IFRAME|VIDEO|AUDIO|TITLE');
var IGNORED_CLASSES = 'monaco-editor|monaco-diff-editor|diffOverview|view-lines|view-line|cdr|line-insert|line-delete|monaco-mouse-cursor-text|xterm|terminal|token|hljs|shiki|cm-editor|code-block|editor-instance|ag-cs-inline-diff-box|ag-cs-inline-diff-card|diff-editor|diff-view|diff-line|diff-hunk|prism-code|prismjs|syntax-highlight|code-viewer|file-viewer|code-preview|file-preview|source-viewer|source-code|code-line|code-lines|code-content|file-content|ace_editor|cm-line|cm-content|diff-gutter|diff-table|diff-code|git-diff|blob-code|inline-diff|side-diff'.split('|');
var DIFF_CLASS_SUBSTRS = 'diff-editor|diff-view|diff-line|diff-hunk|cm-editor|shiki|hljs|prism-code|syntax-highlight|code-viewer|file-viewer|code-preview|file-preview|source-viewer|source-code|diff-gutter|diff-table|diff-code|git-diff|blob-code|inline-diff|side-diff'.split('|');
var IGNORED_CLASS_MAP = toLookupMap(IGNORED_CLASSES);
var MODEL_SELECTOR_TESTIDS = toLookupMap('model-selector-trigger|model-selector-effort-option|model-selector-effort-group|orchestrator-effort-bar|orchestrator-picker-effort');
function getModelPanelRules() { var m = resolveDefaultReverseModule(root); return (m && m.MODEL_PANEL_RULES) || null; }
function isSafeModelPanelChromeText(t) { var r = getModelPanelRules(); return Boolean(r && r.isSafeText(t)); }
var PRISM_OWNED_IDS = { 'ag-cs-settings-sec': 1, 'ag-prism-settings-sec': 1, 'ag-prism-pulse-bar': 1, 'ag-pulse-status-bar': 1, 'ag-prism-periodic-picker-root': 1, 'ag-prism-overlay-portal': 1 };
var PRISM_OWNED_ATTRS = 'data-ag-prism-pulse-bar|data-ag-prism-ui|data-ag-cs-ui|data-ag-no-i18n|data-ag-owned|data-ces-part|data-ag-prism-sidebar-owned|data-ag-prism-omni-owned|data-ag-prism-fallback|data-ag-prism-overlay|data-agi18n-ignore'.split('|');
var PRISM_CLASS_PREFIXES = ['ag-cs-', 'ag-prism-', 'ag-v2-', 'ag-omni-', 'ag-ss-', 'ag-pp-', 'ces-', 'ag-anim-'];
var EXTERNAL_OWNED_IDS = toLookupMap('agy-theme-switcher|agy-theme-menu|antigravity-quota-widget|antigravity-translation-audit|ag-usage-monitor-capsule|ag-usage-monitor-portal|agi18n-language-row|agi18n-language-popover|agi18n-ide-appearance-sec|rtl-topbar-wrapper|rtl-dropdown-panel|antigravity-rtl-statusbar-btn|antigravity-rtl-settings-panel|gemini-neko-stats-bar|gemini-neko-pet-root|easyag-context-monitor|ag-office-container-v6|ag-office-container-v5|agp-load-toast|ag-context-meter|ag-om-main-capsule-host|agy-capsule-host|acm-cdp-composer-host|acm-cdp-topbar-host');
var EXTERNAL_OWNED_ATTRS = 'data-agy-hans-ui|data-ag-pulse-bar|data-agy-zhcn-pack-panel|data-agy-zhcn-pack-toast|data-agy-zhcn-pack-tooltip|data-agy-zhcn-pack-menu|data-agy-powertools-root'.split('|');
var EXTERNAL_OWNED_TESTIDS = toLookupMap('agy-context-ring-trigger|agy-speed-stats-trigger|agy-context-popup|agy-subagent-popover|agy-stats-popup');
var CHAT_PROSE_CLASSES = 'prose|markdown-body|chat-markdown-message|rendered-markdown'.split('|');
var CHAT_PROSE_CLASS_MAP = toLookupMap(CHAT_PROSE_CLASSES);
var CHAT_PROSE_ATTRS = 'data-markdown-root|data-message-content|data-message-id'.split('|');
var CHAT_PROSE_TESTIDS = { 'user-message': 1, 'assistant-message': 1, 'user-message-bubble': 1, 'user-message-content': 1, 'user-input-step': 1, 'planner-response-text': 1, 'artifact-view': 1, 'side-question-panel': 1, 'side-question-conversation': 1, 'subagent-tab-conversation': 1, 'terminal-output': 1, 'background-task-command': 1, 'entity-pill': 1, 'attached-context-pill': 1, 'user-message-document-chip': 1, 'artifact-card': 1, 'bubble-artifact-card': 1 };
var INTERACTIVE_CHAT_TESTIDS = toLookupMap('permissions-selector-trigger|plan-command-fyi-alert|changed-files-card-header|worked-for-collapsible|tool-group-collapsible|step-plan-chip|thinking-collapsible-trigger|queued-messages-title|queued-messages-status');
var USER_CONTENT_BOUNDARY = {
testids: toLookupMap('conversation-list-sidebar|conversation-row-sidebar|project-header|workspace-switcher|home-greeting|conversation-navigator|editor-tabs|file-tabs|file-tab|editor-tab|commentable-content|menu-option-label'),
classes: 'tabs-container|tab-label|monaco-icon-label|editor-tabs|file-tabs'.split('|'),
attrs: 'data-resource-name|data-uri|data-file-path|data-file-href|data-omni-path'.split('|'),
};
var USER_CONTENT_CLASS_MAP = toLookupMap(USER_CONTENT_BOUNDARY.classes);
var _MSBD = 128;
var FAST_ATTRS = 'title|placeholder|aria-label|data-tooltip|aria-description'.split('|');
var TRANSLATABLE_ATTRS = 'title|placeholder|aria-label|data-tooltip|alt|aria-description'.split('|');
function getAttr(el, name) {
if (!el || typeof el.getAttribute !== 'function') return null;
return el.getAttribute(name);
}
function isFn(v) { return typeof v === 'function'; }
function hasAttr(el, name) {
if (!el) return false;
if (isFn(el.hasAttribute)) return el.hasAttribute(name);
return getAttr(el, name) !== null;
}
var EMPTY_CLASS_TOKENS = [];
var classTokenCache = isFn(WeakMap) ? new WeakMap() : null;
function getClassTokens(el) {
if (!el) return EMPTY_CLASS_TOKENS;
var raw = typeof el.className === 'string' ? el.className : '';
if (!raw) return EMPTY_CLASS_TOKENS;
if (classTokenCache) {
var cached = classTokenCache.get(el);
if (cached && cached.raw === raw) return cached.tokens;
}
var tokens = [], len = raw.length, start = -1;
for (var i = 0; i < len; i++) {
var c = raw.charCodeAt(i);
if (c === 32 || c === 9 || c === 10 || c === 13 || c === 12 || c === 11 || c === 160) {
if (start >= 0) { tokens.push(raw.slice(start, i)); start = -1; }
} else if (start < 0) start = i;
}
if (start >= 0) tokens.push(start === 0 ? raw : raw.slice(start));
if (classTokenCache) classTokenCache.set(el, { raw: raw, tokens: tokens });
return tokens;
}
function hasElementChild(el) {
if (!el) return false;
if (el.firstElementChild !== undefined) return Boolean(el.firstElementChild);
var ch = el.firstChild;
while (ch) {
if (ch.nodeType === 1) return true;
ch = ch.nextSibling;
}
return false;
}
function getChildElementCount(el) {
if (!el) return 0;
if (typeof el.childElementCount === 'number') return el.childElementCount;
if (el.children) return el.children.length;
var cnt = 0;
var ch = el.firstChild;
while (ch) {
if (ch.nodeType === 1) cnt++;
ch = ch.nextSibling;
}
return cnt;
}
function _ipos(el, preTokens) {
if (!el || el.nodeType !== 1) return false;
var id = el.id || getAttr(el, 'id') || '';
if (id && hasOwn.call(PRISM_OWNED_IDS, id)) return true;
if (hasAnyAttr(el, PRISM_OWNED_ATTRS)) return true;
var tokens = preTokens || getClassTokens(el);
for (var t = 0; t < tokens.length; t++) {
var cls = tokens[t];
if (cls === 'ces-ag-panel-enhanced') continue;
for (var p = 0; p < PRISM_CLASS_PREFIXES.length; p++) {
if (cls.indexOf(PRISM_CLASS_PREFIXES[p]) === 0) return true;
}
}
return false;
}
function hasMatchingAncestor(el, pred, maxDepth) {
var cur = el && el.nodeType === 3 ? el.parentElement || el.parentNode : el;
var limit = maxDepth || _MSBD;
for (var depth = 0; cur && depth < limit; depth++) {
if (cur.nodeType === 1 && pred(cur)) return true;
cur = cur.parentElement || cur.parentNode;
}
return false;
}
function isPrismOwnedElement(el) {
return hasMatchingAncestor(el, _ipos);
}
function _imsh(el, preTid) {
if (!el || el.nodeType !== 1) return false;
var tid = preTid !== undefined ? preTid : getTid(el);
return Boolean((tid && hasOwn.call(MODEL_SELECTOR_TESTIDS, tid)) || hasAnyAttr(el, MODEL_SEL_ATTRS));
}
function _imss(el, preTid) {
if (!el || el.nodeType !== 1) return false;
var tid = preTid !== undefined ? preTid : getTid(el);
if (!tid) return false;
var r = getModelPanelRules();
return Boolean(r && r.isScopedTid(tid));
}
function isModelSelectorSelf(el, preTid) { return _imsh(el, preTid) || _imss(el, preTid); }
function isModelPanelPopupSelf(el) { return Boolean(el && el.nodeType === 1 && (getAttr(el, 'role') === 'tooltip' || hasHoverCard(el))); }
function isModelSelectorElement(el) {
return hasMatchingAncestor(el, isModelSelectorSelf);
}
function isOnlyIgnoredElemChildren(el) {
var ch = firstElemChild(el);
if (!ch) return true;
var n = 0;
while (ch) {
if (++n > 6 || !_idi(ch)) return false;
ch = nextElemSib(ch);
}
return true;
}
function _hasConvInteractiveDesc(el, maxVisit) {
var first = firstElemChild(el);
if (!first) return 0;
var stack = [first];
var visited = 0;
while (stack.length > 0) {
var cur = stack.pop();
while (cur) {
if (++visited > maxVisit) return 2;
var tg = tagOf(cur);
if (
tg === 'BUTTON' ||
tg === 'INPUT' ||
tg === 'TEXTAREA' ||
getAttr(cur, 'role') === 'button' ||
hasAttr(cur, 'data-step-rows') ||
hasAttr(cur, 'data-step-index')
) {
return 1;
}
var child = firstElemChild(cur);
if (child) stack.push(child);
cur = nextElemSib(cur);
}
}
return 0;
}
var CONV_BULK_TESTIDS = toLookupMap('conversation-view|autoscroll-viewport|turn-cards-container');
var STREAM_PROSE_TAGS = toLookupMap('P|PRE|CODE|BLOCKQUOTE|STRONG|EM|B|I|S|DEL|UL|OL|LI|H1|H2|H3|H4|H5|H6|TABLE|THEAD|TBODY|TR|TD|TH');
function isChatProseSelf(el, preTokens, preTid) {
if (!el || el.nodeType !== 1) return false;
var tid = preTid !== undefined ? preTid : getTid(el);
if (tid && hasOwn.call(CHAT_PROSE_TESTIDS, tid)) return true;
if (hasAnyAttr(el, CHAT_PROSE_ATTRS)) return true;
var tokens = preTokens || getClassTokens(el);
for (var t = 0; t < tokens.length; t++) {
if (CHAT_PROSE_CLASS_MAP[tokens[t]]) return true;
}
return false;
}
var STEP_ARG_CLASS_MAP = toLookupMap('font-mono|monospace|file-path|file-name|cmd-arg|command-text');
var STEP_ARG_ATTRS = 'data-path|data-filename|data-command|data-symbol|data-arg'.split('|');
var STEP_VERB_SET = toLookupMap('Read|Edited|Analyzed|Searched|Ran|Running|Viewed|Explored|Created|Updated|Deleted|Listed|Checked|Posted|Killed|Spawned|Spawning|已读取|已编辑|已分析|已搜索|已运行|正在运行|已查看|已探索|已创建|创建于|已更新|更新于|已删除|已列出|已检查|已发布|已终止|已派生|正在派生|已讀取|已編輯|已搜尋|已執行|正在執行|已檢視|已建立|建立於|已刪除|已檢查|已發佈|已發布|已終止|已衍生|正在衍生|Okundu|Düzenlendi|Analiz edildi|Arandı|Çalıştırıldı|Çalışıyor|Görüntülendi|Keşfedildi|Oluşturuldu|Güncellendi|Silindi|Listelendi|Kontrol edildi|Gönderildi|Sonlandırıldı|İncelendi|Đọc|Đã đọc|Đã sửa|Đã phân tích|Đã tìm kiếm|Đã chạy|Đang chạy|Đã xem|Đã khám phá|Đã tạo|Đã cập nhật|Đã xóa|Đã liệt kê|Đã kiểm tra|Đã đăng|Đã dừng|Lido|Editado|Analisado|Pesquisado|Executou|Em execução|Visualizado|Explorado|Criado|Atualizado|Excluído|Listado|Verificado|Publicado|Encerrado');
function isStepPathSegChar(c) {
return (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c === 95 || c === 46 || c === 45;
}
function isStepWhitespaceChar(c) {
return c === 32 || c === 9 || c === 10 || c === 13 || c === 12 || c === 11 || c === 160;
}
var STEP_CMD_PREFIX_RE = /^(?:[a-zA-Z]:[\\/]|\/|\.\.?[\\/]|~[\\/]|(?:npm|pnpm|yarn|npx|node|git|python3?|pip|uv|cargo|go|make|bash|sh|pwsh|powershell|cmd|curl|rg|grep|find|ls|dir|cat|sed|awk|docker|kubectl|gh|tsc|eslint|vitest|jest)\s)/;
function looksLikeStepPathOrCmd(s) {
if (!s || typeof s !== 'string' || s.length > 260) return false;
if (STEP_CMD_PREFIX_RE.test(s)) return true;
var len = s.length;
for (var i = 1; i < len - 1; i++) {
var ch = s.charCodeAt(i);
if ((ch === 47 || ch === 92) && isStepPathSegChar(s.charCodeAt(i - 1)) && isStepPathSegChar(s.charCodeAt(i + 1))) {
return true;
}
if (
ch === 45 &&
i + 2 < len &&
s.charCodeAt(i + 1) === 45 &&
(isStepWhitespaceChar(s.charCodeAt(i - 1)) || /\s/.test(s.charAt(i - 1))) &&
isStepPathSegChar(s.charCodeAt(i + 2)) &&
s.charCodeAt(i + 2) !== 46
) {
return true;
}
}
return false;
}
var STEP_SAFE_SUFFIX_RE = /^(?:Task Log|任务日志|任務日誌|Görev günlüğü|Nhật ký tác vụ|Log da tarefa|finished|Finished)$|(?:^|\s)finished$|(?:^|\s|·\s*)Exited\s+with\s+code\s+-?\d+$|:\s*Notification\s+timeout\s+reached$|^Notification\s+timeout\s+reached$/;
var STEP_PLAIN_TEXT_PREFIX_RE = /^(?:(?:Thought|Worked)\s+for\b|Thinking(?:\.\.\.|…)?$|Thought\s+process$|Asking(?:\s|$)|Waiting(?:\s|$)|Explored(?:\s|,|$)|Ran(?:\s|$)|Running(?:\s|$)|Edited(?:\s|$)|Read(?:\s|$)|Analyzed(?:\s|$)|Searched(?:\s|$)|Viewed(?:\s|$)|Listed(?:\s|$)|Checked(?:\s|$)|Deleted(?:\s|$)|Posted(?:\s|$)|Killed(?:\s|$)|Spawned(?:\s|$)|Spawning(?:\s|$)|Worked$|Timed\s+\d+|Timer\s+has\s+expired$|\d+(?:\s*\/\s*\d+)?\s+steps?$|\d+\s+tasks?\s+running$|(?:Outside|Inside)\s+of\s+Project$|Task\s+Logs?$|Agent\s+finished|Process\s+exited|Exited\s+with\s+code\s+-?\d+$|Notification\s+timeout\s+reached$|finished$|Finished$)/;
var STEP_TAIL_EXITED_RE = /^\s*Exited\s+with\s+code\s+-?\d+$/;
var STEP_TAIL_TIMEOUT_RE = /^\s*Notification\s+timeout\s+reached$/;
function isStepPlainTextAllowed(trimmed) {
if (!trimmed || typeof trimmed !== 'string' || trimmed.length > 260) return false;
if (STEP_PLAIN_TEXT_PREFIX_RE.test(trimmed)) return true;
var len = trimmed.length;
if (len >= 9 && trimmed.slice(len - 8) === 'finished') {
var prevCh = trimmed.charAt(len - 9);
if (isStepWhitespaceChar(prevCh.charCodeAt(0)) || /\s/.test(prevCh)) return true;
}
var dotIdx = trimmed.lastIndexOf('·');
if (dotIdx !== -1 && STEP_TAIL_EXITED_RE.test(trimmed.slice(dotIdx + 1))) return true;
var colonIdx = trimmed.lastIndexOf(':');
if (colonIdx !== -1 && STEP_TAIL_TIMEOUT_RE.test(trimmed.slice(colonIdx + 1))) return true;
return false;
}
function firstElemChild(el) {
if (!el) return null;
if (el.firstElementChild !== undefined) return el.firstElementChild;
for (var c = el.firstChild; c; c = c.nextSibling) { if (c.nodeType === 1) return c; }
return null;
}
function nextElemSib(el) {
if (!el) return null;
if (el.nextElementSibling !== undefined) return el.nextElementSibling;
for (var s = el.nextSibling; s; s = s.nextSibling) { if (s.nodeType === 1) return s; }
return null;
}
function prevElemSib(el) {
if (!el) return null;
if (el.previousElementSibling !== undefined) return el.previousElementSibling;
for (var s = el.previousSibling; s; s = s.previousSibling) { if (s.nodeType === 1) return s; }
return null;
}
function isAllowedStaticUriLabel(el) {
if (!el || el.nodeType !== 1) return false;
var tag = tagOf(el);
var role = getAttr(el, 'role');
if (tag !== 'BUTTON' && tag !== 'SPAN' && role !== 'button') return false;
if (getChildElementCount(el) > 2) return false;
var txt = String(el.textContent || '').trim();
return txt === 'Task Log' || txt === '任务日志' || txt === '任務日誌' || txt === 'Görev günlüğü' || txt === 'Nhật ký tác vụ' || txt === 'Log da tarefa';
}
function _iucs(el, preTokens, preTid) {
if (!el || el.nodeType !== 1) return false;
var tid = preTid !== undefined ? preTid : getTid(el);
if (tid && hasOwn.call(USER_CONTENT_BOUNDARY.testids, tid)) return true;
for (var i = 0; i < USER_CONTENT_BOUNDARY.attrs.length; i++) {
var a = USER_CONTENT_BOUNDARY.attrs[i];
if (hasAttr(el, a)) {
if (a === 'data-uri' && isAllowedStaticUriLabel(el)) continue;
return true;
}
}
var tokens = preTokens || getClassTokens(el);
for (var t = 0; t < tokens.length; t++) {
if (USER_CONTENT_CLASS_MAP[tokens[t]]) return true;
}
return false;
}
function isUserContentBoundary(el) {
return hasMatchingAncestor(el, _iucs);
}
function _ics(el) {
if (!el || el.nodeType !== 1) return false;
var tid = getTid(el);
if (tid === 'conversation-view' || tid === 'agent-input-box' || tid === 'agent-response') return true;
return hasAttr(el, 'data-cascade-id');
}
function _istb(el) {
return Boolean(el && el.nodeType === 1 && hasStepRowAttr(el));
}
function _istc(el) {
if (!el || el.nodeType !== 1) return false;
var tag = tagOf(el);
if (tag === 'BUTTON') return true;
var role = getAttr(el, 'role');
if (role && STEP_CTL_ROLES[role]) return true;
var tid = getTid(el);
return Boolean(tid && hasOwn.call(INTERACTIVE_CHAT_TESTIDS, tid));
}
function _iicc(el, skipDirectCheck) {
if (!el || el.nodeType !== 1) return false;
if (!skipDirectCheck && _idi(el)) return false;
return _istc(el) || _istb(el);
}
function _ista(el) {
if (!el || el.nodeType !== 1) return false;
if (_istb(el) || isAllowedStaticUriLabel(el)) return false;
var tid = getTid(el);
if (tid && hasOwn.call(INTERACTIVE_CHAT_TESTIDS, tid)) return false;
if (hasAnyAttr(el, STEP_ARG_ATTRS)) return true;
var tokens = getClassTokens(el);
for (var ti = 0; ti < tokens.length; ti++) { if (STEP_ARG_CLASS_MAP[tokens[ti]]) return true; }
var ttl = getAttr(el, 'title');
if (ttl && ttl.length <= 260 && looksLikeStepPathOrCmd(ttl.trim())) return true;
var pSib = prevElemSib(el);
for (var hops = 0; pSib && hops < 3; hops++, pSib = prevElemSib(pSib)) {
if (_istb(pSib)) break;
var pt = tagOf(pSib);
if (pt === 'SVG' || pt === 'I') continue;
if (getChildElementCount(pSib) <= 2) {
var pv = String(pSib.textContent || '').trim();
if (pv && STEP_VERB_SET[pv]) {
var selfTxt = String(el.textContent || '').trim();
return !(selfTxt && STEP_SAFE_SUFFIX_RE.test(selfTxt));
}
}
break;
}
return false;
}
function isBlockTagName(tag) {
return tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE' || tag === 'P';
}
function hasNoFollowingBlockSib(node, stopAt) {
for (var cur = node, d = 0; cur && cur !== stopAt && d < 4; cur = cur.parentElement, d++) {
for (var nxt = nextElemSib(cur); nxt; nxt = nextElemSib(nxt)) {
if (isBlockTagName(tagOf(nxt))) return false;
}
}
return true;
}
function findShallowThinkingTrigger(node) {
if (!node || node.nodeType !== 1) return null;
if (getTid(node) === 'thinking-collapsible-trigger') return node;
if (hasStepRowAttr(node) || hasAttr(node, 'data-step-list') || _ics(node)) return null;
for (var ch = firstElemChild(node), n = 0; ch && n < 4; ch = nextElemSib(ch), n++) {
if (getTid(ch) === 'thinking-collapsible-trigger') return ch;
for (var gc = firstElemChild(ch), gn = 0; gc && gn < 3; gc = nextElemSib(gc), gn++) {
if (getTid(gc) === 'thinking-collapsible-trigger') return gc;
}
}
return null;
}
function isThinkingTriggerHeader(node) {
var tr = findShallowThinkingTrigger(node);
return Boolean(tr && (tr === node || hasNoFollowingBlockSib(tr, node)));
}
function _itps(el, tag, tid) {
if (hasAttr(el, 'data-op-thought') || hasAttr(el, 'data-op-zh-ready')) return true;
if (hasStepRowAttr(el)) return false;
if (tid) {
if (hasOwn.call(INTERACTIVE_CHAT_TESTIDS, tid) || tid === 'changed-files-card' || tid === 'turn-cards-container') return false;
var tl = String(tid).toLowerCase();
if (tl.indexOf('thinking') !== -1 && (tl.indexOf('panel') !== -1 || tl.indexOf('body') !== -1 || tl.indexOf('content') !== -1 || tl.indexOf('text') !== -1 || tl.indexOf('collapsible') !== -1)) return true;
}
if (tag !== 'DIV' && tag !== 'SECTION' && tag !== 'ARTICLE') return false;
if (findShallowThinkingTrigger(el)) return false;
var prev = prevElemSib(el);
for (var hops = 0; prev && hops < 2; hops++, prev = prevElemSib(prev)) {
if (isThinkingTriggerHeader(prev)) return true;
if (hasStepRowAttr(prev)) break;
if (isBlockTagName(tagOf(prev))) break;
}
var elId = el.id || getAttr(el, 'id');
if (elId && el.parentElement) {
for (var sib = firstElemChild(el.parentElement), sc = 0; sib && sc < 8; sib = nextElemSib(sib), sc++) {
if (sib === el) continue;
var st = findShallowThinkingTrigger(sib);
if (st && getAttr(st, 'aria-controls') === elId) return true;
}
}
return false;
}
function _iepo(el, preTid) {
if (!el || el.nodeType !== 1) return false;
var id = el.id || getAttr(el, 'id') || '';
if (id && hasOwn.call(EXTERNAL_OWNED_IDS, id)) return true;
var tid = preTid !== undefined ? preTid : (getTid(el) || '');
if (tid && hasOwn.call(EXTERNAL_OWNED_TESTIDS, tid)) return true;
if (hasAnyAttr(el, EXTERNAL_OWNED_ATTRS)) return true;
return false;
}
function isExternalOwnedElement(el) {
return hasMatchingAncestor(el, _iepo);
}
function _icdc(el, tokens, tid) {
if (hasAttr(el, 'data-ag-cs-inline-diff') || hasAttr(el, 'data-code')) return true;
if (tid) { var tl = String(tid).toLowerCase(); if (tl.indexOf('overview-panel-row-') !== 0 && (tl.indexOf('diff') !== -1 || tl.indexOf('code-viewer') !== -1 || tl.indexOf('file-viewer') !== -1 || tl.indexOf('code-preview') !== -1 || tl.indexOf('file-preview') !== -1 || tl.indexOf('source-viewer') !== -1 || tl.indexOf('code-block') !== -1 || tl.indexOf('file-content') !== -1 || tl.indexOf('syntax-') !== -1 || tl.indexOf('terminal') !== -1 || tl.indexOf('command-output') !== -1)) return true; }
for (var i = 0; i < tokens.length; i++) {
var tok = tokens[i];
if (IGNORED_CLASS_MAP[tok]) return true;
var cl = tok.toLowerCase();
if (cl.indexOf('language-') === 0 || cl.indexOf('ag-omni-') === 0 || cl.indexOf('ag-cs-diff-') === 0) return true;
for (var d = 0; d < DIFF_CLASS_SUBSTRS.length; d++) { if (cl.indexOf(DIFF_CLASS_SUBSTRS[d]) !== -1) return true; }
}
return false;
}
function isFocusGuardSelf(el) {
return Boolean(el && el.nodeType === 1 && (hasAttr(el, 'data-floating-ui-focus-guard') || hasAttr(el, 'data-base-ui-focus-guard')));
}
function tagOf(el) { return el && el.tagName ? String(el.tagName).toUpperCase() : ''; }
function isEdEl(el) { return Boolean(el && (el.isContentEditable === true || getAttr(el, 'contenteditable') === 'true')); }
function _idi(el, preTid) {
if (!el || el.nodeType !== 1) return false;
var tag = tagOf(el);
if (IGNORED_TAGS[tag]) return true;
if (isEdEl(el)) return true;
if (isFocusGuardSelf(el)) return true;
var tokens = getClassTokens(el);
var tid = preTid !== undefined ? preTid : getTid(el);
if (_itps(el, tag, tid)) return true;
if (_ipos(el, tokens)) return true;
if (_iepo(el, tid)) return true;
if (_imsh(el, tid)) return true;
if (isChatProseSelf(el, tokens, tid)) return true;
if (_iucs(el, tokens, tid)) return true;
return _icdc(el, tokens, tid);
}
var SLASH_CMD_TOKEN_RE = /^(?:\/[A-Za-z][A-Za-z0-9_.:-]*|@[A-Za-z0-9_.-]+)$/;
var SLASH_POPUP_SEL = '[role="listbox"], [role="menu"], [role="dialog"], [data-floating-ui-portal], [data-base-ui-portal], [data-radix-popper-content-wrapper], .popover, .context-view';
function isSlashPopupRole(el) {
if (!el || el.nodeType !== 1) return false;
var r = getAttr(el, 'role');
return r === 'listbox' || r === 'option';
}
function measureSafeBoundaryDepth(el) {
if (!el) return { blocked: false, canDescendConv: false, state: 0, remDepth: _MSBD, inStep: false, inStepControl: false };
var startEl = el.nodeType === 3 ? el.parentElement || el.parentNode : el;
if (!startEl || startEl.nodeType !== 1) return { blocked: false, canDescendConv: false, state: 0, remDepth: _MSBD, inStep: false, inStepControl: false };
var cur = startEl, sawInteractiveChrome = false, sawConvStream = false, blockedByConvStream = false, sawPanel = false, sawPopup = false, sawSlashPopupRole = false, sawAutoscrollViewport = false, sawAgentInputBox = false, inStep = false, inStepControl = false, stepChecked = false, depth = 0;
while (cur && depth < _MSBD) {
if (cur.nodeType === 1) {
var tid = getTid(cur);
if (tid === 'autoscroll-viewport') sawAutoscrollViewport = true;
if (tid === 'agent-input-box') sawAgentInputBox = true;
if (_idi(cur, tid)) return { blocked: true, canDescendConv: false, state: -1, remDepth: -1, inStep: inStep, inStepControl: inStepControl };
if (isModelPanelPopupSelf(cur) && !sawPanel) sawPopup = true;
if (_imss(cur, tid)) sawPanel = true;
if (isSlashPopupRole(cur)) sawSlashPopupRole = true;
var isCtl = _istc(cur), isStp = _istb(cur);
if (isCtl) { sawInteractiveChrome = true; if (!inStep) inStepControl = true; }
if (isStp) {
sawInteractiveChrome = true;
inStep = true;
if (!stepChecked) {
stepChecked = true;
for (var sn = startEl; sn && sn !== cur; sn = sn.parentElement || sn.parentNode) {
if (sn.nodeType === 1 && _ista(sn)) return { blocked: true, canDescendConv: false, state: -1, remDepth: -1, inStep: true, inStepControl: inStepControl };
}
}
}
if (_ics(cur)) {
sawConvStream = true;
if (!sawInteractiveChrome && !(sawSlashPopupRole && !sawAutoscrollViewport && sawAgentInputBox)) blockedByConvStream = true;
}
}
cur = cur.parentElement || cur.parentNode;
depth++;
}
if (cur) return { blocked: true, canDescendConv: false, state: -1, remDepth: -1, inStep: inStep, inStepControl: inStepControl };
var remDepth = _MSBD - depth;
if (blockedByConvStream) return { blocked: true, canDescendConv: true, state: 1, remDepth: remDepth, inStep: false, inStepControl: false };
return { blocked: false, canDescendConv: false, state: sawPanel ? (sawPopup ? 4 : 3) : (sawConvStream ? 2 : 0), remDepth: remDepth, inStep: inStep, inStepControl: inStepControl };
}
function advanceBoundaryForChild(parentCtx, childEl) {
var nextRem = parentCtx.remDepth - 1;
if (nextRem < 0 || parentCtx.state === -1) return null;
var tid = getAttr(childEl, 'data-testid');
if (_idi(childEl, tid)) return null;
if (parentCtx.inStep && _ista(childEl)) return null;
var pState = parentCtx.state, isCtl = _istc(childEl), isStp = _istb(childEl), isInter = isCtl || isStp, isConv = _ics(childEl), nextState = pState;
if (pState === 3 || pState === 4) nextState = pState === 4 || isModelPanelPopupSelf(childEl) ? 4 : 3;
else if (_imss(childEl, tid)) nextState = 3;
else if (pState === 0) { if (isConv) nextState = isInter ? 2 : 1; }
else if (pState === 1) nextState = isInter ? 2 : 1;
else if (pState === 2 && isConv && !isInter) nextState = 1;
var nextInStep = parentCtx.inStep || isStp;
return { blocked: nextState === 1, canDescendConv: nextState === 1, state: nextState, remDepth: nextRem, inStep: nextInStep, inStepControl: nextInStep ? (parentCtx.inStepControl || isCtl) : false };
}
function isIgnoredBoundary(el) {
return measureSafeBoundaryDepth(el).blocked;
}
function isInsideConversationStream(el) {
return hasMatchingAncestor(el, function (cur) {
return _ics(cur) || isChatProseSelf(cur);
});
}
var _detMod = (root && root.__agPrismHostI18nDetect) || (typeof globalThis !== 'undefined' && globalThis.__agPrismHostI18nDetect) || (typeof module === 'object' && typeof require === 'function' ? require('./host-i18n-detect.js') : null);
var _detRes = _detMod.createHostI18nDetect(EN_ALPHA_RE, ZH_CHAR_RE, hasOwn, isFn, toLookupMap, getAttr, hasAttr, getTid, getClassTokens, tagOf, _idi, _imss, _ics, _iucs);
var isInsideExplicitDelayedChrome = _detRes[0], safeReadLocalStorage = _detRes[1], detectLayer1External = _detRes[2], detectLayer2ChromeZh = _detRes[3], detectExternalLocalization = _detRes[4];
function isPortalAttr(el) {
return hasAttr(el, 'data-floating-ui-portal') || hasAttr(el, 'data-base-ui-portal');
}
function _idpw(el) {
if (!el || el.nodeType !== 1) return false;
var role = getAttr(el, 'role');
if (role === 'dialog') return true;
if (isPortalAttr(el) && isFn(el.querySelector)) {
if (el.querySelector('[role="dialog"]')) return true;
}
return false;
}
function isWorkbenchOrRoot(el, doc) {
if (!el || el.nodeType !== 1) return true;
if (doc && (el === doc.body || el === doc.documentElement)) return true;
if (el.id === 'workbench' || el.id === 'root' || el.id === 'app') return true;
var tid = getTid(el);
if (tid === 'sidebar-split' || tid === 'aux-pane-split') return true;
var cls = typeof el.className === 'string' ? el.className : '';
return Boolean(cls && cls.indexOf('monaco-workbench') !== -1);
}
function isFloatingElement(el, doc) {
if (isWorkbenchOrRoot(el, doc)) return false;
var role = getAttr(el, 'role') || '';
if (role === 'dialog') return false;
if (role === 'tooltip' || role === 'menu' || role === 'listbox') return true;
if (isPortalAttr(el)) return !_idpw(el);
if (hasAttr(el, 'data-radix-popper-content-wrapper')) return true;
var cls = typeof el.className === 'string' ? el.className : '';
return Boolean(cls && (cls.indexOf('popover') !== -1 || cls.indexOf('tooltip') !== -1 || cls.indexOf('context-view') !== -1 || cls.indexOf('monaco-hover') !== -1));
}
function _cwnt() {
var nP = 256, lP = 0;
if (typeof WeakRef !== 'function') {
var fb = new Set();
return {
add: function (n) { if (!n) return; fb.add(n); if (fb.size >= nP) this.prune(1); },
delete: function (n) { fb.delete(n); },
prune: function (lazy) { var t = Date.now(); if (lazy && t - lP < 3000) return; lP = t; fb.forEach(function (n) { if (!n || n.isConnected === false) fb.delete(n); }); nP = Math.max(256, Math.ceil(fb.size * 1.5)); },
forEachAll: function (cb) { fb.forEach(function (n) { if (n) cb(n); }); },
countActive: function () { var c = 0; fb.forEach(function (n) { if (!n || n.isConnected === false) fb.delete(n); else c++; }); return c; },
clear: function () { fb.clear(); nP = 256; lP = 0; },
};
}
var refs = new Set(), nodeToRef = new WeakMap();
function dropDead(ref, n) { refs.delete(ref); if (n) nodeToRef.delete(n); }
return {
add: function (n) { if (!n || nodeToRef.has(n)) return; var r = new WeakRef(n); nodeToRef.set(n, r); refs.add(r); if (refs.size >= nP) this.prune(1); },
delete: function (n) { var r = n && nodeToRef.get(n); if (r) { refs.delete(r); nodeToRef.delete(n); } },
prune: function (lazy) { var t = Date.now(); if (lazy && t - lP < 3000) return; lP = t; refs.forEach(function (r) { var n = r.deref(); if (!n || n.isConnected === false) dropDead(r, n); }); nP = Math.max(256, Math.ceil(refs.size * 1.5)); },
forEachAll: function (cb) { refs.forEach(function (r) { var n = r.deref(); if (!n) refs.delete(r); else cb(n); }); },
countActive: function () { var c = 0; refs.forEach(function (r) { var n = r.deref(); if (!n || n.isConnected === false) dropDead(r, n); else c++; }); return c; },
clear: function () { refs.clear(); nodeToRef = new WeakMap(); nP = 256; lP = 0; },
};
}
function isInsideDialog(el) {
return hasMatchingAncestor(el, function (cur) {
return getAttr(cur, 'role') === 'dialog';
}, 48);
}
var SMALL_HOVER_ROLES = toLookupMap('button|menuitem|menuitemcheckbox|menuitemradio|option|tab|switch|checkbox|combobox|tooltip');
function isSmallHoverControlSelf(el) {
if (!el || el.nodeType !== 1) return false;
var tag = tagOf(el);
if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return true;
var role = getAttr(el, 'role');
if (role && SMALL_HOVER_ROLES[role]) return true;
if (getChildElementCount(el) <= 4 && (hasAttr(el, 'title') || hasAttr(el, 'aria-label') || hasAttr(el, 'data-tooltip'))) return true;
return false;
}
function isSmallHoverControl(el) {
if (!el || el.nodeType !== 1) return false;
if (isSmallHoverControlSelf(el)) return true;
var p = el.parentElement;
if (p && p.nodeType === 1 && getAttr(p, 'role') !== 'dialog' && isSmallHoverControlSelf(p)) return true;
return false;
}
function mountHostI18n(options) {
var opts = options || {};
var win = opts.root || (typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);
var doc = opts.doc || (win && win.document) || (typeof document !== 'undefined' ? document : null);
try { if (win && win.__agPrismHostI18n && isFn(win.__agPrismHostI18n.destroy)) win.__agPrismHostI18n.destroy(); } catch (e) {}
var mode = opts.mode === 'on' || opts.mode === 'off' ? opts.mode : 'auto';
var locale = opts.locale === 'tr' || opts.locale === 'vi' || opts.locale === 'pt-BR' || opts.locale === 'zh-TW' ? opts.locale : 'zh-CN';
var initialHtmlLang = doc && doc.documentElement ? getAttr(doc.documentElement, 'lang') : null;
var nowFn = isFn(opts.nowFn) ? opts.nowFn : function () { return Date.now(); };
var perfNowFn = isFn(opts.perfNowFn) ? opts.perfNowFn : isFn(opts.nowFn) ? nowFn : (typeof performance !== 'undefined' && isFn(performance.now) ? function () { return performance.now(); } : nowFn);
var setTimeoutFn = isFn(opts.setTimeoutFn) ? opts.setTimeoutFn : function (fn, ms) { return setTimeout(fn, ms); };
var clearTimeoutFn = isFn(opts.clearTimeoutFn) ? opts.clearTimeoutFn : function (id) { clearTimeout(id); };
var hasCustomRaf = isFn(opts.rafFn);
var hasRafSupport = hasCustomRaf || Boolean(win && isFn(win.requestAnimationFrame));
var rafFn = hasCustomRaf ? opts.rafFn : (win && isFn(win.requestAnimationFrame) ? function (cb) { return win.requestAnimationFrame(cb); } : function (cb) { return setTimeoutFn(cb, 16); });
var cancelRafFn = isFn(opts.cancelRafFn) ? opts.cancelRafFn : (win && isFn(win.cancelAnimationFrame) ? function (id) { win.cancelAnimationFrame(id); } : function (id) { clearTimeoutFn(id); });
var customMutationObserver = opts.MutationObserver || null, inputDict = opts.dict || { exact: {}, patterns: [] };
var customReversePatterns = opts.reversePatterns || null, customReverseOverrides = opts.reverseExactOverrides || null, customReverseCrossRules = opts.reverseCrossNodeRules || null;
var seedExact = Object.create(null);
if (inputDict.exact && typeof inputDict.exact === 'object') for (var sk in inputDict.exact) if (hasOwn.call(inputDict.exact, sk)) seedExact[sk] = inputDict.exact[sk];
var internalDictSeed = { exact: seedExact, patterns: Array.isArray(inputDict.patterns) ? inputDict.patterns.slice() : [], rules: Array.isArray(inputDict.rules) ? inputDict.rules.slice() : [] };
inputDict = options = opts = null;
var forwardEngine = null, reverseEngine = null, activeEngine = null, translateSingleUnit = null, translatedValues = Object.create(null), _acnr = [];
function selectEngineForMode(targetMode) {
if (targetMode === 'off') {
if (!reverseEngine) reverseEngine = createHostI18nEngine(internalDictSeed, { direction: 'reverse', reversePatterns: customReversePatterns, reverseExactOverrides: customReverseOverrides, reverseCrossNodeRules: customReverseCrossRules, root: win });
activeEngine = reverseEngine; translateSingleUnit = reverseEngine.translateUnit; translatedValues = Object.create(null); _acnr = reverseEngine.crossNodeRules || [];
} else {
if (!forwardEngine) forwardEngine = createHostI18nEngine(internalDictSeed, { direction: 'forward', locale: locale, root: win });
activeEngine = forwardEngine; translateSingleUnit = forwardEngine.translateUnit || forwardEngine.translate; translatedValues = forwardEngine.translatedValues || Object.create(null); _acnr = [];
}
}
var state = { active: false, mode: mode, locale: locale, status: 'off', reason: null, detectedProvider: null, yielded: false, destroyed: false };
var TIER2_SKIP_ATTRS = [['data-ag-localization-skip', 'true'], ['data-antigravity-zh-skip', '1'], ['data-agi18n-ignore', 'true']];
var textSnapshots = new WeakMap(), textUntranslatedCache = new WeakMap(), attrSnapshots = new WeakMap(), _auc = new WeakMap();
var _ecs = new WeakMap(), attrConflictStates = new WeakMap(), _t2ss = new WeakMap(), _opre = new WeakMap();
if (win && _t2OwnIg) try { win.__agPrismT2OwnIg = _t2OwnIg; } catch (e) {}
var exemptElements=new WeakSet(),exemptNodes=new WeakSet(),processedAlerts=new WeakSet(),_xa=new WeakMap();
var _mTx = _cwnt(), _mAt = _cwnt(), _t2M = _cwnt(), _blkT = _cwnt(), _ancE = _cwnt();
var tier1State = null, offRetryTimers = new Set(), inOffRetryPass = false;
var observer = null, observing = false, dirtyObserver = null, _dpa = false, winBlurObserver = null;
var _pffs = false, _psrs = false, _pcvr = false;
var _pns = [], _pnSet = new Set(), _phcn = [];
var rafId = null, hoverScanTimer = null, hoverRafId = null, hoverCardTimer = null, focusWakeTimer = null, slashPopupScanTimer = null, slashPopupOpenHint = false, layer2bTimers = [];
var domReadyHandler = null, hoverHandler = null, visibilityHandler = null, blurHandler = null, focusHandler = null, cvRevealHandler = null, inputPopupHandler = null;
var observedCvEls = new WeakSet(), cvUnsubs = [];
var bootAt = nowFn(), _den = new Set(), _gcr = [], lastHoverTime = 0;
var domMutSeq = 0, lastFloatSeq = -1, lastFloatLen = -1, lastFloatTail = [null, null, null, null], lHE = null, lHEAt = 0, hPT = null, hPB = null;
var hoverClean = new WeakMap(), floatClean = new WeakMap(), sBC = new WeakMap(), sBCAt = 0;
var _pwb = false, hibernating = false, _mwp = false, _hd = false, _isd = false;
var lastFastPassAt = 0, lastFastPassCount = 0;
var MAX_NODES_PER_FRAME = 80, FRAME_BUDGET_MS = 5, INITIAL_SYNC_MAX_NODES = 160, INITIAL_SYNC_BUDGET_MS = 5;
var MAX_PENDING_NODES = 4096, _L2W = 1200, CONFLICT_WINDOW_MS = 3000, NODE_CONFLICT_THRESHOLD = 3, GLOBAL_CONFLICT_NODE_THRESHOLD = 5, OFF_RETRY_DELAY_MS = 16;
function isDocHidden() { return Boolean(doc && doc.hidden === true); }
function isWinBlurAttrSet() { return Boolean(doc && doc.documentElement && getAttr(doc.documentElement, 'data-ag-cs-win-blur') === '1'); }
function isPeriodicPickerOpen() { return Boolean(doc && doc.documentElement && getAttr(doc.documentElement, 'data-ag-pp-open') === '1'); }
function isPerformancePerfMode() {
if (!doc || !doc.documentElement) return false;
var ds = doc.documentElement.dataset;
var raw = String((ds && ds.agCsPerfMode) || getAttr(doc.documentElement, 'data-ag-cs-perf-mode') || '').trim().toLowerCase();
return raw === 'performance' || raw === 'eco';
}
function canDrainVisibleBlur() { return !isDocHidden() && !isPeriodicPickerOpen() && !isPerformancePerfMode(); }
function canContinuePendingFlush() { return _isd && canDrainVisibleBlur(); }
function isPaused() { return isDocHidden() || _pwb || isWinBlurAttrSet() || isPeriodicPickerOpen(); }
function setRootStatusAttr(val) { try { if (doc && doc.documentElement && isFn(doc.documentElement.setAttribute)) doc.documentElement.setAttribute('data-ag-prism-host-i18n', val); } catch (e) {} }
function removeRootStatusAttr() { try { if (doc && doc.documentElement && isFn(doc.documentElement.removeAttribute)) doc.documentElement.removeAttribute('data-ag-prism-host-i18n'); } catch (e) {} }
function _at1s() {
tier1State = { hansSwitched: false, hansPrevLang: null, patchObserverPaused: false, patchObserverRef: null, patchObserverTarget: null, patchObserverOpts: null, agyCachePaused: false, agyCacheRef: null, agyOrigHasDesc: null, agyOrigGetDesc: null, htmlLangModified: false, htmlLangOrig: null };
if (win && isFn(win.__antigravityZhSetLang)) {
var sH = safeReadLocalStorage(win, 'antigravityHansLang'), nS = sH !== null ? String(sH).trim().toLowerCase() : '';
if (sH === null || (nS !== 'en' && nS !== 'en-us' && nS !== 'off' && nS !== 'false' && nS !== '0')) {
tier1State.hansPrevLang = sH && String(sH).trim() ? String(sH).trim() : 'zh-CN';
try { win.__antigravityZhSetLang('en'); tier1State.hansSwitched = true; } catch (e) {}
}
} else if (win && win.__antigravityZhPatchObserver && isFn(win.__antigravityZhPatchObserver.disconnect) && isFn(win.__antigravityZhPatchObserver.observe) && doc && (doc.body || doc.documentElement)) {
try {
var extObs = win.__antigravityZhPatchObserver;
tier1State.patchObserverRef = extObs;
tier1State.patchObserverTarget = extObs._target || extObs.target || doc.documentElement;
tier1State.patchObserverOpts = extObs.options || { childList: true, subtree: true, characterData: true };
extObs.disconnect(); tier1State.patchObserverPaused = true;
} catch (e) {}
}
// 兼容 Main World 注入版 yiheng8023/antigravity-chinese：仅对单实例 __AGY_CACHE__ 做可逆自有属性静音，绝不碰 Map.prototype
if (win && win.__AGY_CACHE__ && isFn(win.__AGY_CACHE__.has) && isFn(win.__AGY_CACHE__.get) && (win.__AGY_I18N_INITIALIZED__ || win.__AGY_I18N_DATA__)) {
try {
var agyCache = win.__AGY_CACHE__;
tier1State.agyCacheRef = agyCache;
tier1State.agyOrigHasDesc = Object.getOwnPropertyDescriptor(agyCache, 'has') || null;
tier1State.agyOrigGetDesc = Object.getOwnPropertyDescriptor(agyCache, 'get') || null;
Object.defineProperty(agyCache, 'has', { value: function () { return true; }, configurable: true, writable: true });
Object.defineProperty(agyCache, 'get', { value: function () { return null; }, configurable: true, writable: true });
tier1State.agyCachePaused = true;
} catch (e) {}
}
if (doc && doc.documentElement && !hasAttr(doc.documentElement, 'data-ag-prism-lang-owned')) {
var curHtmlLang = getAttr(doc.documentElement, 'lang');
if (curHtmlLang && /^zh(?:$|[-_])/i.test(String(curHtmlLang).trim())) {
tier1State.htmlLangOrig = curHtmlLang;
try { doc.documentElement.setAttribute('lang', 'en'); tier1State.htmlLangModified = true; } catch (e) {}
}
}
}
function _rt1s() {
if (!tier1State) return;
var saved = tier1State; tier1State = null;
if (saved.htmlLangModified && doc && doc.documentElement && isFn(doc.documentElement.setAttribute)) {
try { if (getAttr(doc.documentElement, 'lang') === 'en') doc.documentElement.setAttribute('lang', saved.htmlLangOrig); } catch (e) {}
}
if (saved.agyCachePaused && saved.agyCacheRef) {
try {
if (saved.agyOrigHasDesc) Object.defineProperty(saved.agyCacheRef, 'has', saved.agyOrigHasDesc); else delete saved.agyCacheRef.has;
if (saved.agyOrigGetDesc) Object.defineProperty(saved.agyCacheRef, 'get', saved.agyOrigGetDesc); else delete saved.agyCacheRef.get;
if (win && isFn(win.__AGY_RUN_FULL_SCAN__)) win.__AGY_RUN_FULL_SCAN__();
} catch (e) {}
}
if (saved.patchObserverPaused && saved.patchObserverRef && saved.patchObserverTarget) { try { saved.patchObserverRef.observe(saved.patchObserverTarget, saved.patchObserverOpts); } catch (e) {} }
if (saved.hansSwitched && win && isFn(win.__antigravityZhSetLang)) { try { win.__antigravityZhSetLang(saved.hansPrevLang || 'zh-CN'); } catch (e) {} }
}
function markTier2SkipElement(el) {
if (state.mode !== 'off' || !el || el.nodeType !== 1 || typeof el.setAttribute !== 'function' || (doc && el === doc.documentElement)) return;
var tag = tagOf(el);
if (IGNORED_TAGS[tag] || tag === 'HEAD' || tag === 'META' || tag === 'LINK') return;
var snap = _t2ss.get(el);
if (!snap) {
snap = Object.create(null);
for (var i = 0; i < TIER2_SKIP_ATTRS.length; i++) { var a = TIER2_SKIP_ATTRS[i][0]; snap[a] = hasAttr(el, a) ? getAttr(el, a) : null; }
_t2ss.set(el, snap);
}
for (var j = 0; j < TIER2_SKIP_ATTRS.length; j++) {
var name = TIER2_SKIP_ATTRS[j][0], targetVal = TIER2_SKIP_ATTRS[j][1];
if (getAttr(el, name) !== targetVal) { try { el.setAttribute(name, targetVal); } catch (e) {} }
}
if (_t2OwnIg && snap['data-agi18n-ignore'] === null) _t2OwnIg.add(el);
_t2M.add(el);
}
function rollbackTier2Element(el) {
var snap = _t2ss.get(el);
if (!snap) return;
for (var i = 0; i < TIER2_SKIP_ATTRS.length; i++) {
var name = TIER2_SKIP_ATTRS[i][0], prevVal = snap[name];
try {
if (getAttr(el, name) === TIER2_SKIP_ATTRS[i][1]) {
if (prevVal === null) { if (isFn(el.removeAttribute)) el.removeAttribute(name); }
else if (isFn(el.setAttribute)) el.setAttribute(name, prevVal);
}
} catch (e) {}
}
if (_t2OwnIg) _t2OwnIg.delete(el);
_t2ss.delete(el);
}
function countTranslatedUnits() {
var textCount = _mTx.countActive();
var attrCount = 0;
_mAt.prune();
_mAt.forEachAll(function (el) {
if (el.isConnected === false) return;
var mapRec = attrSnapshots.get(el);
if (mapRec) attrCount += mapRec.count;
});
return textCount + attrCount;
}
var busDomUnsub = null, _onDomMut = null, _scObs = [], _scEls = new WeakSet(), _pendingScAttach = new WeakSet();
var _SC_SEL = '[data-testid="worked-for-collapsible"],[data-testid="step-plan-chip"],[data-testid="thinking-collapsible-trigger"],[data-testid="tool-group-collapsible"],[data-testid="pane-titlebar-toolbar"],[data-testid="title-menu-bar"],[data-testid="status-loading-spinner"]';
function _pruneScObs(){for(var i=_scObs.length-1;i>=0;i--)if(_scObs[i].el.isConnected===false){try{_scObs[i].obs.disconnect()}catch(e){}_scEls.delete(_scObs[i].el);_scObs.splice(i,1)}}
function _clrScChar(){while(_scObs.length){try{_scObs.pop().obs.disconnect()}catch(e){}}_scEls=new WeakSet();_pendingScAttach=new WeakSet()}
function _attachScChar(root) {
if (!_onDomMut || state.destroyed || !state.active || state.mode === 'off') return;
_pruneScObs();
if (!root || _scObs.length >= 48) return;
var MO = customMutationObserver || (win && win.MutationObserver) || (typeof MutationObserver !== 'undefined' ? MutationObserver : null);
if (!MO) return;
var addOne = function (el) {
if (!el || el.nodeType !== 1 || el.isConnected === false || _scEls.has(el) || _scObs.length >= 48) return;
_scEls.add(el);
try { var m = new MO(_onDomMut); m.observe(el, { childList: true, characterData: true, subtree: true }); _scObs.push({ el: el, obs: m }); } catch (e) {}
};
if (isFn(root.matches) && root.matches(_SC_SEL)) addOne(root);
if (hasElementChild(root) && !STREAM_PROSE_TAGS[tagOf(root)] && isFn(root.querySelectorAll)) { try { var ls = root.querySelectorAll(_SC_SEL); for (var i = 0; i < ls.length && _scObs.length < 48; i++) addOne(ls[i]); } catch (e) {} }
}
function getHostDomBus() { return (!customMutationObserver && win && (win.__agDomBus || win.__agPrismDomBus)) || null; }
function _dObs(hard) { if (observer && (observing || hard)) { try { observer.disconnect(hard); } catch (e) {} observing = false; } if (hard) { _clrScChar(); lastFastPassAt = 0; lastFastPassCount = 0; sBC = new WeakMap(); } }
function _rObs() { if (!state.destroyed && state.active && observer && !observing && doc && doc.documentElement) { try { observer.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: FAST_ATTRS }); observing = true; } catch (e) {} } }
function _dDrt() { if (dirtyObserver && _dpa) { try { dirtyObserver.disconnect(); } catch (e) {} } _dpa = false; }
function _aDrt() {
if (state.destroyed || !state.active || _dpa || !doc || !doc.documentElement) return;
var MOClass = customMutationObserver || (win && win.MutationObserver) || (typeof MutationObserver !== 'undefined' ? MutationObserver : null);
if (!MOClass) { _mwp = _hd = true; return; }
try {
if (!dirtyObserver) dirtyObserver = new MOClass(function () { _mwp = _hd = true; _dDrt(); });
dirtyObserver.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: FAST_ATTRS });
_dpa = true;
} catch (e) { _dpa = false; _mwp = _hd = true; }
}
function clearOffRetryTimers() {
var hadAny = offRetryTimers.size > 0;
if (hadAny) { offRetryTimers.forEach(function (tid) { try { clearTimeoutFn(tid); } catch (e) {} }); offRetryTimers.clear(); }
_opre = new WeakMap();
return hadAny;
}
function _cpwt() {
_pffs = _psrs = _pcvr = false;
if (rafId !== null) { try { cancelRafFn(rafId); } catch (e) {} rafId = null; }
if (hoverRafId !== null) { try { cancelRafFn(hoverRafId); } catch (e) {} hoverRafId = null; }
hPT = hPB = null;
if (hoverScanTimer !== null) { try { clearTimeoutFn(hoverScanTimer); } catch (e) {} hoverScanTimer = null; }
if (hoverCardTimer !== null) { try { clearTimeoutFn(hoverCardTimer); } catch (e) {} hoverCardTimer = null; }
if (slashPopupScanTimer !== null) { try { clearTimeoutFn(slashPopupScanTimer); } catch (e) {} slashPopupScanTimer = null; }
slashPopupOpenHint = false;
_phcn.length = 0;
if (focusWakeTimer !== null) { try { clearTimeoutFn(focusWakeTimer); } catch (e) {} focusWakeTimer = null; }
}
function _catl() {
_dDrt(); _clrScChar(); _onDomMut = null; dirtyObserver = null; clearOffRetryTimers(); _cpwt();
while (layer2bTimers.length > 0) { try { clearTimeoutFn(layer2bTimers.pop()); } catch (e) {} }
if (winBlurObserver) { try { winBlurObserver.disconnect(); } catch (e) {} winBlurObserver = null; }
if (doc && isFn(doc.removeEventListener)) {
if (domReadyHandler) doc.removeEventListener('DOMContentLoaded', domReadyHandler);
if (hoverHandler) {
doc.removeEventListener('pointerenter', hoverHandler, { capture: true });
doc.removeEventListener('contextmenu', hoverHandler, { capture: true });
doc.removeEventListener('click', hoverHandler, { capture: true });
}
if (visibilityHandler) doc.removeEventListener('visibilitychange', visibilityHandler);
if (cvRevealHandler) doc.removeEventListener('contentvisibilityautostatechange', cvRevealHandler, { capture: true });
if (inputPopupHandler) {
doc.removeEventListener('input', inputPopupHandler, { capture: true });
doc.removeEventListener('keydown', inputPopupHandler, { capture: true });
}
}
while (cvUnsubs.length > 0) { try { cvUnsubs.pop()(); } catch (e) {} }
observedCvEls = new WeakSet();
if (win && isFn(win.removeEventListener)) {
if (blurHandler) win.removeEventListener('blur', blurHandler);
if (focusHandler) win.removeEventListener('focus', focusHandler);
}
domReadyHandler = hoverHandler = visibilityHandler = blurHandler = focusHandler = cvRevealHandler = inputPopupHandler = null;
}
function _rbas() {
_dObs(true);
var rbT = function (n) { var s = textSnapshots.get(n); if (s) { try { if (n.nodeValue === s.expected) n.nodeValue = s.orig; } catch (e) {} textSnapshots.delete(n); } };
var rbA = function (el) {
var mr = attrSnapshots.get(el);
if (mr && mr.entries) {
for (var a in mr.entries) { var s = mr.entries[a]; try { if (s && el.getAttribute(a) === s.expected && isFn(el.setAttribute)) el.setAttribute(a, s.orig); } catch (e) {} }
attrSnapshots.delete(el);
}
};
var rbAnchor = function (el) {
try {
if (el && el.nodeType === 1 && getAttr(el, 'data-prism-anchor') === 'appearance' && isFn(el.removeAttribute)) {
el.removeAttribute('data-prism-anchor');
}
} catch (e) {}
};
_mTx.forEachAll(rbT); _mTx.clear();
_mAt.forEachAll(rbA); _mAt.clear();
_t2M.forEachAll(rollbackTier2Element); _t2M.clear();
_ancE.forEachAll(rbAnchor); _ancE.clear();
var rbOne = function (n) { if (n.nodeType === 3) rbT(n); else if (n.nodeType === 1) { rbA(n); rollbackTier2Element(n); rbAnchor(n); } };
var rootEl = doc && (doc.body || doc.documentElement);
if (rootEl) {
try {
if (isFn(doc.createTreeWalker)) {
var tw = doc.createTreeWalker(rootEl, 5);
for (var cur = tw.currentNode; cur; cur = tw.nextNode()) rbOne(cur);
} else {
var stack = [rootEl];
while (stack.length) {
var nd = stack.pop(); if (!nd) continue;
rbOne(nd);
var ch = nd.nodeType === 1 ? nd.childNodes : null;
if (ch && ch.length) for (var ci = ch.length - 1; ci >= 0; ci--) stack.push(ch[ci]);
}
}
} catch (e) {}
}
}
function _rtrc() {
textUntranslatedCache = new WeakMap(); _auc = new WeakMap(); _ecs = new WeakMap(); attrConflictStates = new WeakMap();
hoverBoundaryCache = new WeakMap(); hoverClean = new WeakMap(); floatClean = new WeakMap(); sBC = new WeakMap();
sBCAt = 0; domMutSeq++; lastFloatSeq = -1; lastFloatLen = -1; lastFloatTail = [null, null, null, null]; lHE = null; lHEAt = 0;
exemptElements=new WeakSet();exemptNodes=new WeakSet();processedAlerts=new WeakSet();_xa=new WeakMap();_blkT.clear();
}
function teardownRuntime(nextStatus, nextReason, yieldedFlag, providerName, removeRootAttrFlag) {
state.active = false; state.destroyed = true; state.status = nextStatus; state.reason = nextReason;
state.detectedProvider = yieldedFlag ? providerName || null : null; state.yielded = Boolean(yieldedFlag);
hibernating = _pwb = _hd = _mwp = _isd = inOffRetryPass = false;
lastFastPassAt = lastFastPassCount = 0;
_catl(); _rbas(); _rt1s(); _rtrc();
_pns.length = 0; _pnSet.clear(); _den.clear(); _gcr.length = 0;
if (removeRootAttrFlag) removeRootStatusAttr(); else setRootStatusAttr(nextStatus);
}
function yieldAndRollback(reason, providerName) {
if (state.yielded || state.status === 'yielded') return;
var rp = providerName || null;
if (!rp && (reason === 'external-ui-zh' || reason === 'conflict-breaker')) {
var l1 = detectLayer1External(win, doc);
rp = l1.hit ? l1.provider : reason === 'external-ui-zh' ? 'generic-zh-dom' : 'conflict-breaker';
}
teardownRuntime('yielded', reason, true, rp, false);
}
function _socr(el) {
if (!el || el.nodeType !== 1 || !state.active || state.destroyed || state.mode !== 'off' || exemptElements.has(el) || _opre.has(el)) return;
var tid = setTimeoutFn(function () {
offRetryTimers.delete(tid); _opre.delete(el);
if (!state.active || state.destroyed || state.mode !== 'off' || el.isConnected === false || exemptElements.has(el)) return;
if (isPaused()) { _mwp = true; return; }
var visited = new WeakSet(); _dObs(); inOffRetryPass = true;
try { _trEl(el, visited, null, null); } catch (e) {}
inOffRetryPass = false; _rObs();
}, OFF_RETRY_DELAY_MS);
offRetryTimers.add(tid); _opre.set(el, tid);
}
function _core(el) {
var tid = el && _opre.get(el);
if (tid !== undefined) { _opre.delete(el); offRetryTimers.delete(tid); try { clearTimeoutFn(tid); } catch (e) {} }
}
function recordGlobalConflict(el, now) {
var cutoff = now - CONFLICT_WINDOW_MS, nextList = [], found = false;
for (var i = 0; i < _gcr.length; i++) {
var rec = _gcr[i];
if (rec.at >= cutoff) { if (rec.node === el) { rec.at = now; found = true; } nextList.push(rec); }
}
if (!found) nextList.push({ node: el, at: now });
_gcr = nextList;
return nextList.length;
}
function exemptDirectTextChildren(el) {
for (var ch = el.firstChild; ch; ch = ch.nextSibling) if (ch.nodeType === 3) { exemptNodes.add(ch); _mTx.delete(ch); textSnapshots.delete(ch); }
}
function isExternalConflictText(currentText, expectedText, el) {
if ((locale !== 'zh-CN' && locale !== 'zh-TW') || !currentText || !ZH_CHAR_RE.test(currentText) || currentText === expectedText) return false;
if (state.mode !== 'off') return true;
if (!activeEngine) return false;
var tr = isFn(activeEngine.translateText) ? activeEngine.translateText(currentText) : translateSingleUnit(currentText);
if (tr !== null && tr !== currentText && tr === expectedText) return true;
var trimmed = String(currentText).trim();
var expTrim = String(expectedText || '').trim();
if (!trimmed) return false;
var trTrim = isFn(activeEngine.translateText) ? activeEngine.translateText(trimmed) : translateSingleUnit(trimmed);
if (trTrim !== null && trTrim !== trimmed && trTrim === expTrim) return true;
if (el && el.nodeType === 1) {
var bCtx = measureSafeBoundaryDepth(el);
if (bCtx && bCtx.state === 3) {
var mpr = getModelPanelRules();
if (mpr && mpr.resolveUnit) {
var mTr = mpr.resolveUnit(trimmed, true, true, activeEngine, function () {
return isFn(activeEngine.translateText) ? activeEngine.translateText(currentText) : translateSingleUnit(currentText);
});
if (mTr !== null && mTr !== trimmed && (mTr === expTrim || mTr === expectedText)) return true;
}
}
}
return false;
}
function clearTextSnapshotAndConflict(node, parent, snap) {
textSnapshots.delete(node); _mTx.delete(node);
if (parent && parent.nodeType === 1) {
var st = _ecs.get(parent);
if (st && (!snap || st.lastExpected === snap.expected)) _ecs.delete(parent);
}
}
function _iae(e,a){var s=e&&a?_xa.get(e):null;return Boolean(s&&s.has(a));}
function _exa(e,a){if(!e||!a)return;var s=_xa.get(e);if(!s){s=new Set();_xa.set(e,s);}s.add(a);}
function recordElementConflict(el,currentText,expectedText,origText,translatedAt,stateObj){
if(!el||el.nodeType!==1)return false;
if(exemptElements.has(el))return'blocked';
var isAttrConflict=Boolean(stateObj),conflictAttr=isAttrConflict&&stateObj.attrName?stateObj.attrName:'';
if(conflictAttr&&_iae(el,conflictAttr))return'blocked';
var st=stateObj||_ecs.get(el);
if(!st)return false;
var now=nowFn(),isBack=origText!==undefined?currentText===origText:hasOwn.call(st.entries,currentText)||currentText===st.lastOrig,isExtZh=isExternalConflictText(currentText,expectedText,el);
if(!isBack&&!isExtZh)return false;
var refAt=translatedAt||st.lastTranslatedAt;
if(now-refAt>CONFLICT_WINDOW_MS&&!(st.conflicts.length>0&&now-st.conflicts[st.conflicts.length-1]<=CONFLICT_WINDOW_MS))return false;
if(st.lastCountedVersion===st.writeVersion)return exemptElements.has(el)?'blocked':state.mode==='off'?'deferred':false;
st.lastCountedVersion=st.writeVersion;
var recent=[];
for(var i=0;i<st.conflicts.length;i++)if(now-st.conflicts[i]<=CONFLICT_WINDOW_MS)recent.push(st.conflicts[i]);
recent.push(now);st.conflicts=recent;
if(state.mode==='off'){
if(recent.length>=NODE_CONFLICT_THRESHOLD){
_core(el);exemptElements.add(el);_blkT.add(el);
if(!isAttrConflict)exemptDirectTextChildren(el);
if(state.status!=='off-blocked'){
state.status='off-blocked';state.reason='external-override-blocked';
if(!state.detectedProvider){var l1Blk=detectLayer1External(win,doc);if(l1Blk.hit)state.detectedProvider=l1Blk.provider;}
setRootStatusAttr('off-blocked');
try{var pApi=win&&(win.__agPrism||win.__agClaudeStyle);if(pApi&&isFn(pApi.sync))pApi.sync();}catch(e){}
}
return'blocked';
}
_socr(el);return'deferred';
}
if(recent.length>=2&&recordGlobalConflict(el,now)>=GLOBAL_CONFLICT_NODE_THRESHOLD){yieldAndRollback('conflict-breaker');return'blocked';}
if(recent.length>=NODE_CONFLICT_THRESHOLD){
if(isAttrConflict&&conflictAttr){_exa(el,conflictAttr);return'blocked';}
exemptElements.add(el);if(!isAttrConflict)exemptDirectTextChildren(el);return'blocked';
}
return false;
}
function dropAttrSnapshotEntry(el,attrName){var mapRec=attrSnapshots.get(el);if(!mapRec||!(attrName in mapRec.entries))return;delete mapRec.entries[attrName];mapRec.count--;if(mapRec.count<=0){attrSnapshots.delete(el);_mAt.delete(el);}}
function clearAttrConflictState(el,attrName){var byAttr=attrConflictStates.get(el);if(!byAttr||!(attrName in byAttr))return;delete byAttr[attrName];for(var k in byAttr)return;attrConflictStates.delete(el);}
function getAttrConflictState(el,attrName,create){
var byAttr=attrConflictStates.get(el);
if(!byAttr){if(!create)return null;byAttr=Object.create(null);attrConflictStates.set(el,byAttr);}
var st=attrName in byAttr?byAttr[attrName]:null;
if(!st&&create){st={attrName,writeVersion:0,lastCountedVersion:0,lastTranslatedAt:0,lastOrig:'',lastExpected:'',entries:Object.create(null),conflicts:[]};byAttr[attrName]=st;}
return st;
}
function recordAttrWriteState(el,attrName,baseOrig,newVal,now){var st=getAttrConflictState(el,attrName,true);st.writeVersion++;st.lastTranslatedAt=now;st.lastOrig=baseOrig;st.lastExpected=newVal;if(Object.keys(st.entries).length>16)st.entries=Object.create(null);st.entries[baseOrig]=true;}
function checkSingleAttrConflict(el,attrName){
if(!el||el.nodeType!==1||!attrName)return false;
if(exemptElements.has(el)||_iae(el,attrName))return true;
var mapRec=attrSnapshots.get(el),snap=mapRec&&attrName in mapRec.entries?mapRec.entries[attrName]:null;
if(!snap)return false;
var currentVal=getAttr(el,attrName);
if(currentVal===snap.expected)return false;
if(currentVal===null){dropAttrSnapshotEntry(el,attrName);clearAttrConflictState(el,attrName);return false;}
var attrSt=getAttrConflictState(el,attrName,false);
if(attrSt){var cr=recordElementConflict(el,currentVal,snap.expected,snap.orig,snap.translatedAt,attrSt);if(cr==='blocked'||cr===true){dropAttrSnapshotEntry(el,attrName);clearAttrConflictState(el,attrName);return true;}if(cr==='deferred')return true;}
var isBackToOrig=currentVal===snap.orig,isExternalZh=isExternalConflictText(currentVal,snap.expected,el);
if(!isBackToOrig&&!isExternalZh){dropAttrSnapshotEntry(el,attrName);clearAttrConflictState(el,attrName);}
return false;
}
function checkAttrConflict(el, attrName) {
if (!el || el.nodeType !== 1) return false;
if (exemptElements.has(el)) return true;
if (attrName) return checkSingleAttrConflict(el, attrName);
for (var i = 0; i < TRANSLATABLE_ATTRS.length; i++) {
if (checkSingleAttrConflict(el, TRANSLATABLE_ATTRS[i])) return true;
if (!state.active || state.destroyed) return true;
}
return false;
}
function writeTranslatedAttr(el, attrName, origVal, newVal) {
var mapRec = attrSnapshots.get(el);
var prevSnap = mapRec && attrName in mapRec.entries ? mapRec.entries[attrName] : null;
var baseOrig = prevSnap ? prevSnap.orig : origVal;
var now = nowFn();
el.setAttribute(attrName, newVal);
if (!mapRec) { mapRec = { count: 0, entries: Object.create(null) }; attrSnapshots.set(el, mapRec); }
if (!(attrName in mapRec.entries)) mapRec.count++;
mapRec.entries[attrName] = { orig: baseOrig, expected: newVal, translatedAt: now };
_mAt.add(el);
var untransMap = _auc.get(el);
if (untransMap && attrName in untransMap) delete untransMap[attrName];
recordAttrWriteState(el, attrName, baseOrig, newVal, now);
}
function checkNodeConflict(node) {
if (!node || node.nodeType !== 3) return false;
var parent = node.parentElement || node.parentNode;
if ((parent && exemptElements.has(parent)) || exemptNodes.has(node)) return true;
var snap = textSnapshots.get(node);
if (!snap) return false;
var currentVal = node.nodeValue;
if (currentVal === snap.expected) return false;
if (parent && parent.nodeType === 1) {
var cr = recordElementConflict(parent, currentVal, snap.expected, snap.orig, snap.translatedAt);
if (cr === 'blocked' || cr === true) { exemptNodes.add(node); _mTx.delete(node); textSnapshots.delete(node); return true; }
if (cr === 'deferred') return true;
}
var isBackToOrig = currentVal === snap.orig;
var isExternalZh = isExternalConflictText(currentVal, snap.expected, parent);
if (!isBackToOrig && !isExternalZh) clearTextSnapshotAndConflict(node, parent, snap);
return false;
}
function checkChildListConflict(el) {
if (!el || el.nodeType !== 1) return false;
if (exemptElements.has(el)) return true;
var st = _ecs.get(el);
if (!st) return false;
var curText = el.textContent || '';
if (curText === st.lastExpected) return false;
var isBackToOrig = hasOwn.call(st.entries, curText) || curText === st.lastOrig;
var isExternalZh =
(!st.lastExpected || curText.indexOf(st.lastExpected) === -1) &&
!hasElementChild(el) &&
isExternalConflictText(curText, st.lastExpected, el);
if (isBackToOrig || isExternalZh) {
var cRes = recordElementConflict(
el,
curText,
st.lastExpected,
isBackToOrig ? curText : undefined,
st.lastTranslatedAt
);
if (cRes) {
return true;
}
} else {
_ecs.delete(el);
}
return false;
}
function ensureAppearanceAnchor(node, origStr) {
if (state.mode === 'off' || !origStr || String(origStr).trim() !== 'Appearance') return;
var parent = node && (node.parentElement || node.parentNode);
if (!parent || parent.nodeType !== 1 || typeof parent.setAttribute !== 'function') return;
var tag = String(parent.tagName || '').toUpperCase();
if (tag !== 'H2' && tag !== 'H1' && tag !== 'H3' && getAttr(parent, 'role') !== 'heading') return;
if (getAttr(parent, 'data-prism-anchor') !== 'appearance') {
try { parent.setAttribute('data-prism-anchor', 'appearance'); } catch (e) {}
}
_ancE.add(parent);
}
function _wrTx(node, origVal, newVal) {
var prevSnap = textSnapshots.get(node);
var baseOrig = prevSnap ? prevSnap.orig : origVal;
var now = nowFn();
node.nodeValue = newVal;
textSnapshots.set(node, {
orig: baseOrig,
expected: newVal,
translatedAt: now,
});
textUntranslatedCache.delete(node);
_mTx.add(node);
ensureAppearanceAnchor(node, baseOrig);
var parent = node.parentElement || node.parentNode;
if (parent && parent.nodeType === 1) {
if (state.mode === 'off') {
markTier2SkipElement(parent);
}
var st = _ecs.get(parent);
if (!st) {
st = {
writeVersion: 0,
lastCountedVersion: 0,
lastTranslatedAt: now,
lastOrig: baseOrig,
lastExpected: newVal,
entries: Object.create(null),
conflicts: [],
};
_ecs.set(parent, st);
}
st.writeVersion++;
st.lastTranslatedAt = now;
st.lastOrig = baseOrig;
st.lastExpected = newVal;
if (Object.keys(st.entries).length > 16) {
st.entries = Object.create(null);
}
st.entries[baseOrig] = true;
}
}
var sliceEdgeWhitespace = splitOuterWhitespace;
function _enqn(node) {
if (!node || !state.active || state.destroyed || node.isConnected === false || _pnSet.has(node)) return;
if (_pns.length < MAX_PENDING_NODES) { _pns.push(node); _pnSet.add(node); }
}
function createScanBudget(maxNodes, budgetMs) {
var deadline = perfNowFn() + budgetMs;
return {
processed: 0, maxNodes: maxNodes, deadline: deadline, exhausted: false,
tick: function () {
this.processed++;
if (this.processed >= this.maxNodes || (((this.processed & 3) === 0 || this.processed === 1) && perfNowFn() >= this.deadline)) {
return (this.exhausted = true);
}
return false;
},
isExhausted: function () {
if (this.exhausted) return true;
if (this.processed >= this.maxNodes || (this.processed > 0 && perfNowFn() >= this.deadline)) return (this.exhausted = true);
return false;
},
};
}
function deferRemainingChildren(ownerEl, startChild) {
for (var probe = startChild.nextSibling; probe; probe = probe.nextSibling) {
if (probe.nodeType === 3 && (probe.nodeValue || '').trim()) { _enqn(ownerEl); return; }
}
for (var rem = startChild; rem; rem = rem.nextSibling) { if (rem.nodeType === 1) _enqn(rem); }
}
function _trTx(node, knownSafeParent, nodeCtx) {
if (!state.active || state.destroyed) return;
if (!node || node.nodeType !== 3) return;
if (node.isConnected === false) return;
if (exemptNodes.has(node)) return;
var parent = node.parentElement || node.parentNode;
if (parent && exemptElements.has(parent)) return;
if (!knownSafeParent && parent) {
var pCtx = measureSafeBoundaryDepth(parent);
if (pCtx.blocked) return;
nodeCtx = pCtx;
}
if (!inOffRetryPass && (checkNodeConflict(node) || !state.active)) return;
var original = node.nodeValue;
if (!original) return;
var snap = textSnapshots.get(node);
if (snap && snap.expected === original) { _mTx.add(node); ensureAppearanceAnchor(node, snap.orig); return; }
if (snap && snap.expected !== original && inOffRetryPass && state.mode === 'off' && original !== snap.orig && !isExternalConflictText(original, snap.expected, parent)) {
clearTextSnapshotAndConflict(node, parent, snap);
snap = null;
}
if (!snap && textUntranslatedCache.get(node) === original) return;
var trimmed = original.trim();
if (!trimmed || (state.mode !== 'off' && SLASH_CMD_TOKEN_RE.test(trimmed))) { textUntranslatedCache.set(node, original); return; }
var isScopedChrome = Boolean(nodeCtx && nodeCtx.state === 3);
if (isScopedChrome && !isSafeModelPanelChromeText(trimmed)) { textUntranslatedCache.set(node, original); return; }
var mpr = isScopedChrome ? getModelPanelRules() : null;
if (state.mode === 'off') {
if (trimmed === '。' && node.previousSibling) {
var prevSibText = (node.previousSibling.textContent || '').trim();
if (prevSibText && EN_ALPHA_RE.test(prevSibText) && !ZH_CHAR_RE.test(prevSibText)) { _wrTx(node, original, original.replace('。', '.')); return; }
}
var restored = mpr && mpr.resolveUnit ? mpr.resolveUnit(trimmed, true, true, activeEngine, translateSingleUnit) : translateSingleUnit(trimmed);
if (restored !== null && restored !== trimmed) {
var revEdges = sliceEdgeWhitespace(original);
_wrTx(node, original, revEdges.leading + restored + revEdges.trailing);
} else { textUntranslatedCache.set(node, original); }
return;
}
if (nodeCtx && nodeCtx.inStep && !nodeCtx.inStepControl && !isStepPlainTextAllowed(trimmed)) { textUntranslatedCache.set(node, original); return; }
if ((locale === 'zh-CN' || locale === 'zh-TW') && trimmed === '.' && node.previousSibling && ZH_CHAR_RE.test(node.previousSibling.textContent || '')) { _wrTx(node, original, original.replace('.', '。')); return; }
var translated = mpr && mpr.resolveUnit ? mpr.resolveUnit(trimmed, true, false, activeEngine, translateSingleUnit) : translateSingleUnit(trimmed);
if (translated !== null && translated !== trimmed) {
var edges = sliceEdgeWhitespace(original);
var leadingSpace = edges.leading, trailingSpace = edges.trailing;
if (!leadingSpace && node.previousSibling) {
var prevText = (node.previousSibling.textContent || '').trim();
if (/[a-zA-Z0-9]$/.test(prevText) && /^[\u4e00-\u9fa5]/.test(translated)) leadingSpace = ' ';
}
_wrTx(node, original, leadingSpace + translated + trailingSpace);
} else { textUntranslatedCache.set(node, original); }
}
function _trAt(el, elCtx, onlyAttr) {
if (!el || el.nodeType !== 1 || el.isConnected === false || exemptElements.has(el) || typeof el.getAttribute !== 'function') return;
var wroteAnyAttr = false, hasUri = hasAttr(el, 'data-uri'), isScopedChrome = Boolean(elCtx && elCtx.state === 3), mpr = isScopedChrome ? getModelPanelRules() : null;
for (var i = 0; i < TRANSLATABLE_ATTRS.length; i++) {
if (!state.active || state.destroyed || exemptElements.has(el)) break;
var attr = TRANSLATABLE_ATTRS[i];
if (onlyAttr && attr !== onlyAttr) continue;
if (!hasAttr(el, attr) || _iae(el, attr)) continue;
var val = getAttr(el, attr);
if (!val) continue;
if (attr === 'title' && (hasUri || (elCtx && elCtx.inStep && val.length <= 260 && looksLikeStepPathOrCmd(val.trim())))) continue;
if (isScopedChrome && !isSafeModelPanelChromeText(String(val).replace(/\s+/g, ' ').trim())) continue;
var mapRec = attrSnapshots.get(el);
var snap = mapRec && attr in mapRec.entries ? mapRec.entries[attr] : null;
if (snap && snap.expected === val) { _mAt.add(el); continue; }
if (snap && snap.expected !== val) {
if (inOffRetryPass) {
if (state.mode === 'off' && val !== snap.orig && !isExternalConflictText(val, snap.expected, el)) {
dropAttrSnapshotEntry(el, attr);
clearAttrConflictState(el, attr);
snap = null;
}
} else {
if (checkSingleAttrConflict(el, attr)) {
if (!state.active || state.destroyed || exemptElements.has(el)) break;
continue;
}
mapRec = attrSnapshots.get(el);
snap = mapRec && attr in mapRec.entries ? mapRec.entries[attr] : null;
}
}
var untransMap = _auc.get(el);
if (!snap && untransMap && attr in untransMap && untransMap[attr] === val) continue;
var trans;
if (isScopedChrome && mpr && mpr.resolveUnit) {
trans = mpr.resolveUnit(String(val).trim(), true, state.mode === 'off', activeEngine, function () {
return state.mode === 'off' && activeEngine && isFn(activeEngine.translateText) ? activeEngine.translateText(val) : translateSingleUnit(val);
});
} else {
trans = state.mode === 'off' && activeEngine && isFn(activeEngine.translateText) ? activeEngine.translateText(val) : translateSingleUnit(val);
}
if (trans !== null && trans !== val && isFn(el.setAttribute)) {
writeTranslatedAttr(el, attr, val, trans);
wroteAnyAttr = true;
} else {
if (!untransMap) { untransMap = Object.create(null); _auc.set(el, untransMap); }
untransMap[attr] = val;
}
}
if (wroteAnyAttr && state.mode === 'off') markTier2SkipElement(el);
}
function matchSandwich(first, isLead, isTail) {
if (!first || !first.nextSibling) return null;
var hasEl = false, p = first, lead = null, mid = false, tail = null;
for (; p; p = p.nextSibling) { if (p.nodeType === 1) { hasEl = true; break; } }
if (!hasEl) return null;
for (var c = first; c; c = c.nextSibling) {
if (c.nodeType === 3 && c.nodeValue) {
var t = c.nodeValue.trim();
if (!lead && isLead(t)) lead = c;
else if (lead && mid && isTail(t)) { tail = c; break; }
} else if (c.nodeType === 1 && lead) mid = true;
}
return lead && tail && !exemptNodes.has(lead) && !exemptNodes.has(tail) ? { lead: lead, tail: tail } : null;
}
function _arcnr(el) {
if (!_acnr || _acnr.length === 0) return;
for (var rIdx = 0; rIdx < _acnr.length; rIdx++) {
var rule = _acnr[rIdx];
if (!rule) continue;
if (rule.kind === 'testid-span-prefix') {
if (getTid(el) === rule.testid && isFn(el.querySelector)) {
var alertSpan = el.querySelector('span');
if (alertSpan && !processedAlerts.has(alertSpan)) {
for (var aCh = alertSpan.firstChild; aCh; aCh = aCh.nextSibling) {
if (aCh.nodeType === 3 && aCh.nodeValue && !exemptNodes.has(aCh)) {
var aTrim = aCh.nodeValue.trim();
if (rule.matchTrimmed && rule.matchTrimmed.indexOf(aTrim) !== -1) {
var repPrefix = aCh.nodeValue.replace(aTrim, rule.replacement);
if (aCh.nextSibling && aCh.nextSibling.nodeType === 1 && !/\s$/.test(repPrefix)) repPrefix += ' ';
_wrTx(aCh, aCh.nodeValue, repPrefix);
}
}
}
processedAlerts.add(alertSpan);
}
}
} else if (rule.kind === 'element-sandwich') {
var revSw = rule.leadTrimmed && rule.tailTrimmed && matchSandwich(el.firstChild, function (t) { return rule.leadTrimmed.indexOf(t) !== -1; }, function (t) { return rule.tailTrimmed.indexOf(t) !== -1; });
if (revSw) {
_wrTx(revSw.lead, revSw.lead.nodeValue, rule.leadReplacement);
_wrTx(revSw.tail, revSw.tail.nodeValue, rule.tailReplacement);
}
}
}
}
function isAgentInputBoxSelf(el) { return Boolean(el && el.nodeType === 1 && getTid(el) === 'agent-input-box'); }
// 仅穿透翻译安全输入框的 placeholder（严守 value 保护与祖先 Prism/外部插件/data-uri 边界豁免）
function _mtia(node, parentCtx) {
if (!node || node.nodeType !== 1 || node.isConnected === false) return false;
if (!parentCtx || parentCtx.state === 3 || parentCtx.state === -1) return false;
if (parentCtx.blocked && !(parentCtx.state === 1 && hasMatchingAncestor(node, isAgentInputBoxSelf, 16))) return false;
var tg = tagOf(node);
if (tg !== 'INPUT' && tg !== 'TEXTAREA') return false;
if (exemptElements.has(node) || hasAttr(node, 'data-uri') || isPrismOwnedElement(node) || isExternalOwnedElement(node) || isUserContentBoundary(node)) return false;
_trAt(node, parentCtx, 'placeholder');
return true;
}
function _trEl(el, visitedSet, boundaryCtx, budget) {
if (!state.active || state.destroyed) return;
if (!el || el.nodeType !== 1 || el.isConnected === false || exemptElements.has(el)) return;
var _bus = getHostDomBus();
if (_bus && isFn(_bus.isSkipped) && _bus.isSkipped(el)) {
if (!cvRevealHandler && isFn(_bus.observeVisibility) && cvUnsubs.length < 256) {
var cvRoot = el;
for (var cvUp = el.parentElement, cvH = 0; cvUp && cvH < 12; cvUp = cvUp.parentElement, cvH++) {
if (_bus.isSkipped(cvUp)) cvRoot = cvUp; else break;
}
if (!observedCvEls.has(cvRoot)) {
observedCvEls.add(cvRoot);
var unsubCv = null;
unsubCv = _bus.observeVisibility(cvRoot, function (info) {
if (!info || info.skipped) return;
if (unsubCv) { try { unsubCv(); } catch (e) {} var ui = cvUnsubs.indexOf(unsubCv); if (ui !== -1) cvUnsubs.splice(ui, 1); unsubCv = null; }
observedCvEls.delete(cvRoot);
if (!state.active || state.destroyed || cvRoot.isConnected === false || exemptElements.has(cvRoot)) return;
if (isPaused()) { _mwp = true; return; }
_enqn(cvRoot);
_sf();
}, { doc: doc, io: false });
if (isFn(unsubCv)) cvUnsubs.push(unsubCv);
}
}
return;
}
var ctx = boundaryCtx || measureSafeBoundaryDepth(el);
if (!ctx || ctx.state === -1 || ctx.remDepth < 0) {
if (!boundaryCtx && el.parentElement) _mtia(el, measureSafeBoundaryDepth(el.parentElement));
return;
}
if (visitedSet) { if (visitedSet.has(el)) return; visitedSet.add(el); }
if (ctx.state === 1) {
var sub = el.firstChild;
while (sub) {
if (!state.active || state.destroyed) return;
if (sub.nodeType === 1) {
if (budget && budget.isExhausted()) { deferRemainingChildren(el, sub); return; }
var subCtx = advanceBoundaryForChild(ctx, sub);
if (subCtx) _trEl(sub, visitedSet, subCtx, budget);
else _mtia(sub, ctx);
}
sub = sub.nextSibling;
}
return;
}
var isScopedChrome = ctx.state === 3;
if (state.mode === 'off') {
_trAt(el, ctx);
if (!isScopedChrome) _arcnr(el);
} else {
if (getTid(el) === 'plan-command-fyi-alert' && isFn(el.querySelector)) {
var alertSpan = el.querySelector('span');
if (alertSpan && !processedAlerts.has(alertSpan)) {
for (var alertChild = alertSpan.firstChild; alertChild; alertChild = alertChild.nextSibling) {
if (alertChild.nodeType === 3 && alertChild.nodeValue && alertChild.nodeValue.trim() === 'Type') {
var typeRep = state.locale === 'tr' ? 'Yazın' : state.locale === 'vi' ? 'Nhập' : state.locale === 'pt-BR' ? 'Digite' : state.locale === 'zh-TW' ? '輸入' : state.locale === 'zh-CN' ? '输入' : '';
if (typeRep) _wrTx(alertChild, alertChild.nodeValue, alertChild.nodeValue.replace('Type', typeRep));
}
}
processedAlerts.add(alertSpan);
}
}
_trAt(el, ctx);
var fwdSw = (state.locale === 'zh-CN' || state.locale === 'zh-TW') && !isScopedChrome ? matchSandwich(el.firstChild, function (t) { return t === 'Also includes'; }, function (t) { return t === 'when working in this project.'; }) : null;
if (fwdSw) {
_wrTx(fwdSw.lead, fwdSw.lead.nodeValue, state.locale === 'zh-TW' ? '在此專案中工作時，也包含' : '在此项目中工作时，也包含');
for (var bw = fwdSw.lead.nextSibling; bw && bw !== fwdSw.tail; bw = bw.nextSibling) {
if (bw.nodeType === 3 && !(bw.nodeValue || '').trim()) _wrTx(bw, bw.nodeValue, '');
}
_wrTx(fwdSw.tail, fwdSw.tail.nodeValue, '。');
}
}
if (budget) budget.tick();
for (var child = el.firstChild; child; child = child.nextSibling) {
if (!state.active || state.destroyed) return;
if (child.nodeType === 3) {
_trTx(child, true, ctx);
} else if (child.nodeType === 1) {
if (budget && budget.isExhausted()) { deferRemainingChildren(el, child); return; }
var childCtx = advanceBoundaryForChild(ctx, child);
if (childCtx) _trEl(child, visitedSet, childCtx, budget);
else _mtia(child, ctx);
}
}
}
// 侧栏固定 UI 骨架选择器（on/auto 正向汉化 + off 反向还原共享，严格豁免会话标题行、项目名与工作区切换器）
var SIDEBAR_LIST_SEL = '[data-testid="conversation-list-sidebar"]';
var SIDEBAR_CTRL_SEL = 'button, [role="button"], h1, h2, h3';
var SIDEBAR_HEADER_SEL = '[data-testid="pinned-section-header"], [data-testid="section-header"], [data-testid="coordinator-section-header"]';
var SIDEBAR_USER_SEL = '[data-testid="conversation-row-sidebar"], [data-testid="project-header"], [data-testid="workspace-switcher"]';
function isSidebarUserTestId(tid) {
return tid === 'conversation-row-sidebar' || tid === 'project-header' || tid === 'workspace-switcher';
}
function isSidebarHeaderTestId(tid) {
return tid === 'pinned-section-header' || tid === 'section-header' || tid === 'coordinator-section-header';
}
function isSidebarProtectedAttrSelf(el) {
return hasAnyAttr(el, USER_CONTENT_BOUNDARY.attrs);
}
function _ssc(scope) {
if (!state.active || state.destroyed || !doc || typeof doc.querySelectorAll !== 'function') return;
var rootScope = scope && scope.nodeType === 1 ? scope : doc;
if (rootScope !== doc) {
if (rootScope.isConnected === false || exemptElements.has(rootScope)) return;
if (isPrismOwnedElement(rootScope) || isExternalOwnedElement(rootScope)) return;
if (isFn(rootScope.closest) && rootScope.closest(SIDEBAR_USER_SEL)) return;
}
var walkSubtree = function (el, checkAncestors) {
if (!el || el.nodeType !== 1 || el.isConnected === false || exemptElements.has(el)) return;
if (isEdEl(el)) return;
if (IGNORED_TAGS[String(el.tagName || '').toUpperCase()]) return;
if (checkAncestors ? isPrismOwnedElement(el) || isExternalOwnedElement(el) : _ipos(el) || _iepo(el)) return;
var tid = getTid(el);
if (isSidebarUserTestId(tid) || isModelSelectorSelf(el, tid) || isSidebarProtectedAttrSelf(el)) return;
_trAt(el);
for (var ch = el.firstChild; ch; ch = ch.nextSibling) {
if (!state.active || state.destroyed) return;
if (ch.nodeType === 3) _trTx(ch, true);
else if (ch.nodeType === 1) walkSubtree(ch, false);
}
};
var scanListRoot = function (listRoot) {
if (!listRoot || typeof listRoot.querySelectorAll !== 'function') return;
var items = listRoot.querySelectorAll(SIDEBAR_CTRL_SEL);
for (var b = 0; b < items.length; b++) {
var item = items[b];
if (!item || item.isConnected === false) continue;
var insideUserRow = false;
for (var cur = item; cur && cur !== listRoot; cur = cur.parentElement) {
if (isSidebarUserTestId(getTid(cur))) { insideUserRow = true; break; }
}
if (!insideUserRow) walkSubtree(item, true);
}
};
var rootTid = rootScope !== doc ? getTid(rootScope) : '';
try {
if (isSidebarHeaderTestId(rootTid)) walkSubtree(rootScope, false);
var headers = rootScope.querySelectorAll(SIDEBAR_HEADER_SEL);
for (var i = 0; i < headers.length; i++) walkSubtree(headers[i], true);
} catch (e) {}
try {
if (rootScope !== doc) {
var inSidebarList = rootTid === 'conversation-list-sidebar' || Boolean(isFn(rootScope.closest) && rootScope.closest(SIDEBAR_LIST_SEL));
if (inSidebarList) {
var rootTag = String(rootScope.tagName || '').toUpperCase();
if (rootTag === 'BUTTON' || rootTag === 'H1' || rootTag === 'H2' || rootTag === 'H3' || getAttr(rootScope, 'role') === 'button') {
walkSubtree(rootScope, false);
}
scanListRoot(rootScope);
}
} else {
var listRoots = doc.querySelectorAll(SIDEBAR_LIST_SEL);
for (var l = 0; l < listRoots.length; l++) scanListRoot(listRoots[l]);
}
} catch (e) {}
}
function _sfs() {
if (!state.active || state.destroyed || !doc || !doc.documentElement) return;
var visitedSet = new WeakSet();
_dObs();
try {
_trEl(doc.documentElement, visitedSet, null, null);
_ssc();
} catch (e) {}
_rObs();
_attachScChar(doc.documentElement);
}
function _sbs() {
if (!state.active || state.destroyed || !doc || !doc.documentElement) return;
if (!hasRafSupport) {
_isd = false;
_sfs();
if (isPaused()) _dObs(true);
return;
}
var visitedSet = new WeakSet();
var budget = createScanBudget(INITIAL_SYNC_MAX_NODES, INITIAL_SYNC_BUDGET_MS);
_dObs();
try {
_trEl(doc.documentElement, visitedSet, null, budget);
_ssc();
} catch (e) {}
if (!isPaused() || (state.mode === 'auto' && nowFn() - bootAt <= _L2W)) {
_rObs();
_attachScChar(doc.documentElement);
}
if (state.active && !state.destroyed && _pns.length > 0) {
_isd = true;
_sf();
} else {
_isd = false;
}
}
function _fpn() {
rafId = null;
if (!state.active || state.destroyed) return;
if (isPaused() && !canContinuePendingFlush()) {
_isd = false;
if (!hibernating) _eHib(true);
else _mwp = true;
return;
}
_mTx.prune(1);
_mAt.prune(1);
_pruneScObs();
if (_pns.length === 0) {
_isd = false;
if (isPaused() && !hibernating) _eHib(false);
return;
}
var frameCap = MAX_NODES_PER_FRAME;
if (lastFastPassCount > 0 && perfNowFn() - lastFastPassAt < 16) { frameCap = Math.max(8, MAX_NODES_PER_FRAME - lastFastPassCount); lastFastPassCount = 0; }
var takeCount = Math.min(_pns.length, frameCap);
var batch = _pns.splice(0, takeCount);
for (var b = 0; b < batch.length; b++) {
_pnSet.delete(batch[b]);
}
var budget = createScanBudget(frameCap, FRAME_BUDGET_MS);
var visitedSet = new WeakSet();
var shouldObserve = !isPaused() || (state.mode === 'auto' && nowFn() - bootAt <= _L2W);
_dObs();
try {
for (var i = 0; i < batch.length; i++) {
if (!state.active || state.destroyed) break;
var node = batch[i];
if (!node || node.isConnected === false) continue;
if (i > 0 && budget.isExhausted()) {
for (var r = i; r < batch.length; r++) {
_enqn(batch[r]);
}
break;
}
if (node.nodeType === 1) {
if (_pendingScAttach.has(node)) {
_pendingScAttach.delete(node);
_attachScChar(node);
}
_trEl(node, visitedSet, null, budget);
} else if (node.nodeType === 3) {
_trTx(node, false);
budget.tick();
}
}
} catch (e) {}
if (shouldObserve) _rObs();
if (state.active && !state.destroyed && _pns.length > 0) {
_sf();
} else {
_isd = false;
if (state.active && !state.destroyed && isPaused() && !hibernating) _eHib(false);
}
}
function _sf() {
if (!state.active || state.destroyed) return;
if (isPaused() && !canContinuePendingFlush()) {
_isd = false;
if (!hibernating) _eHib(true);
else _mwp = true;
return;
}
if (rafId === null) {
rafId = rafFn(_fpn);
}
}
function _iedm(node) {
if (state.mode !== 'auto') return false;
if (nowFn() - bootAt > _L2W) return false;
if (!node) return false;
function isDelayedSkipEl(el) {
if (!el || isPrismOwnedElement(el) || isUserContentBoundary(el) || isInsideConversationStream(el)) return true;
var b = measureSafeBoundaryDepth(el);
return b.blocked || b.state === 3 || b.state === 4;
}
function checkSingleTextNode(tNode) {
if (!tNode || tNode.nodeType !== 3) return;
var parent = tNode.parentElement || tNode.parentNode;
if (isDelayedSkipEl(parent)) return;
var val = (tNode.nodeValue || '').trim();
if (!val || !ZH_CHAR_RE.test(val)) return;
var snap = textSnapshots.get(tNode);
if (snap && snap.expected === tNode.nodeValue) return;
if (hasOwn.call(translatedValues, val) || isInsideExplicitDelayedChrome(parent)) _den.add(parent);
}
if (node.nodeType === 3) {
checkSingleTextNode(node);
} else if (node.nodeType === 1) {
if (isDelayedSkipEl(node)) return false;
var stack = [node], steps = 0;
while (stack.length > 0 && steps < 120) {
steps++;
var cur = stack.pop();
if (cur.nodeType === 3) { checkSingleTextNode(cur); }
else if (cur.nodeType === 1 && !_idi(cur) && !_imss(cur) && !isModelPanelPopupSelf(cur) && !_ics(cur)) {
for (var ch = cur.firstChild; ch; ch = ch.nextSibling) stack.push(ch);
}
}
}
if (_den.size >= 2) {
yieldAndRollback('external-ui-zh');
return true;
}
return false;
}
var FLOATING_CONTAINER_SEL =
'[role="tooltip"], [role="menu"], [role="listbox"], [data-floating-ui-portal], [data-base-ui-portal], [data-radix-popper-content-wrapper], .popover, .tooltip, .context-view, .monaco-hover';
function hasFloatingShellHint(el) {
if (!el || el.nodeType !== 1) return false;
if (isFocusGuardSelf(el)) return true;
if (_idpw(el) || _idi(el)) return false;
if (isFloatingElement(el, doc)) return true;
if (hasAttr(el, 'data-radix-portal')) return true;
var idStr = typeof el.id === 'string' ? el.id.toLowerCase() : '';
return Boolean(idStr && (idStr.indexOf('portal') !== -1 || idStr.indexOf('tooltip') !== -1 || idStr.indexOf('popover') !== -1));
}
function collectTriggerFloatingHint(target, addCandidate) {
var hit = false;
var cur = target;
for (var depth = 0; depth < 2 && cur && cur.nodeType === 1; depth++) {
var desc = getAttr(cur, 'aria-describedby') || getAttr(cur, 'aria-controls') || '';
if (desc) {
hit = true;
if (isFn(doc.getElementById)) {
var parts = desc.trim().split(/\s+/);
for (var i = 0; i < parts.length; i++) {
if (!parts[i]) continue;
var refEl = doc.getElementById(parts[i]);
if (refEl) addCandidate(refEl);
}
}
}
if (getAttr(cur, 'data-state') === 'open' || getAttr(cur, 'aria-expanded') === 'true') {
hit = true;
}
cur = cur.parentElement;
}
return hit;
}
function isBodyTailDirty() {
var b = doc && doc.body;
if (!b) return false;
var bLen = b.childNodes ? b.childNodes.length : 0;
if (bLen !== lastFloatLen) return true;
for (var t = b.lastElementChild, k = 0; k < 4; k++, t = t ? t.previousElementSibling : null) if (t !== lastFloatTail[k]) return true;
return false;
}
function _sfc(fullScan, triggerTarget) {
if (!state.active || state.destroyed || !doc || !doc.body) return;
if (isPaused()) { if (!hibernating) _eHib(); return; }
var candidates = [], candidateSet = new Set();
function addCandidate(el) {
if (!el || el.nodeType !== 1 || el.isConnected === false || candidateSet.has(el) || exemptElements.has(el)) return;
if (_idpw(el) || _idi(el)) return;
if (hasHoverCard(el) || (isFn(el.querySelector) && isPortalAttr(el) && el.querySelector('[data-hover-card-popup]'))) return;
candidateSet.add(el); candidates.push(el);
}
var hasFloatHint = Boolean(fullScan), tailDirty = false, bLen = doc.body.childNodes ? doc.body.childNodes.length : 0;
if (bLen !== lastFloatLen) tailDirty = true;
var tSnap = [null, null, null, null];
for (var tail = doc.body.lastElementChild, step = 0; step < 4; step++, tail = tail ? tail.previousElementSibling : null) {
tSnap[step] = tail || null;
if (tSnap[step] !== lastFloatTail[step]) tailDirty = true;
if (!tail) continue;
if (isFloatingElement(tail, doc)) { addCandidate(tail); hasFloatHint = true; }
else if (!hasFloatHint && hasFloatingShellHint(tail)) hasFloatHint = true;
}
var trigHit = !fullScan && triggerTarget && collectTriggerFloatingHint(triggerTarget, addCandidate);
if (trigHit) hasFloatHint = true;
if (!fullScan && !tailDirty && domMutSeq === lastFloatSeq && !trigHit) return;
lastFloatSeq = domMutSeq; lastFloatLen = bLen; lastFloatTail = tSnap;
if ((fullScan || hasFloatHint) && isFn(doc.querySelectorAll)) {
var popups = doc.querySelectorAll(FLOATING_CONTAINER_SEL);
if (popups && popups.length > 0) for (var pIdx = 0; pIdx < popups.length; pIdx++) addCandidate(popups[pIdx]);
}
if (!fullScan && state.mode !== 'off' && candidates.length > 0) {
var dirty = [];
for (var dIdx = 0; dIdx < candidates.length; dIdx++) {
var ce = candidates[dIdx];
if (floatClean.get(ce) === domMutSeq && !hasHoverCandidateWork(ce, true)) continue;
dirty.push(ce);
}
candidates = dirty;
}
if (candidates.length === 0) return;
var visitedSet = new WeakSet();
var domBus = (win && (win.__agDomBus || win.__agPrismDomBus)) || (typeof window !== 'undefined' && (window.__agDomBus || window.__agPrismDomBus));
if (candidates.length > 24 && domBus && isFn(domBus.runChunked)) {
domBus.runChunked(candidates, function (el) {
if (!state.active || state.destroyed || isPaused()) return;
_dObs();
try { _trEl(el, visitedSet, null, null); floatClean.set(el, domMutSeq); } catch (e) {}
_rObs();
}, { budgetMs: 3.5 });
return;
}
_dObs();
try {
for (var cIdx = 0; cIdx < candidates.length; cIdx++) {
if (!state.active || state.destroyed) break;
_trEl(candidates[cIdx], visitedSet, null, null);
floatClean.set(candidates[cIdx], domMutSeq);
}
} catch (e) {}
_rObs();
}
var hoverBoundaryCache = new WeakMap();
function getHoverBoundary(el, now) {
if (!el || el.nodeType !== 1) return { blocked: true };
var cached = hoverBoundaryCache.get(el);
if (cached && now - cached.ts < 64) return cached.res;
var res = measureSafeBoundaryDepth(el);
hoverBoundaryCache.set(el, { ts: now, res: res });
return res;
}
function hasHoverCandidateWork(el, includeSubtree) {
if (!el || el.nodeType !== 1 || state.mode === 'off') return true;
if (exemptElements.has(el)) return false;
var stack = [[el, 0]], visited = 0;
while (stack.length) {
var pair = stack.pop(), cur = pair[0], depth = pair[1];
if (!cur || cur.nodeType !== 1 || cur.isConnected === false || exemptElements.has(cur)) continue;
if (depth > 0 && (IGNORED_TAGS[String(cur.tagName || '').toUpperCase()] || isIgnoredBoundary(cur))) continue;
if (++visited > 40) return true;
for (var ai = 0; ai < TRANSLATABLE_ATTRS.length; ai++) {
var attr = TRANSLATABLE_ATTRS[ai];
if (!hasAttr(cur, attr)) continue;
var val = getAttr(cur, attr);
if (!val) continue;
var mapRec = attrSnapshots.get(cur), aSnap = mapRec && attr in mapRec.entries ? mapRec.entries[attr] : null;
if (aSnap && aSnap.expected === val) continue;
var untransMap = _auc.get(cur);
if (!aSnap && untransMap && attr in untransMap && untransMap[attr] === val) continue;
return true;
}
for (var child = cur.firstChild; child; child = child.nextSibling) {
if (child.nodeType === 3) {
if (!exemptNodes.has(child)) {
var txt = child.nodeValue;
if (txt && txt.trim()) {
var tSnap = textSnapshots.get(child);
if (!(tSnap && tSnap.expected === txt) && !(!tSnap && textUntranslatedCache.get(child) === txt)) return true;
}
}
} else if (child.nodeType === 1 && includeSubtree) {
if (depth >= 4) return true;
stack.push([child, depth + 1]);
}
}
}
return false;
}
function _rhts(target, preBound) {
if (!state.active || state.destroyed || isPaused() || !target || target.nodeType !== 1 || target.isConnected === false || exemptElements.has(target)) return;
if (_idpw(target) || isWorkbenchOrRoot(target, doc)) return;
if (state.mode !== 'off' && hoverClean.get(target) === domMutSeq) return;
var now = nowFn(), targetCtx = preBound || getHoverBoundary(target, now);
if (targetCtx.blocked) return;
var scanTarget = getChildElementCount(target) <= 12, parent = target.parentElement, parentCtx = null;
if (parent && !isWorkbenchOrRoot(parent, doc) && !_idpw(parent) && getChildElementCount(parent) <= 8) {
var pCtx = getHoverBoundary(parent, now);
if (!pCtx.blocked) parentCtx = pCtx;
}
if (!scanTarget && !parentCtx) return;
var needTarget = scanTarget && hasHoverCandidateWork(target, true), needParent = !!parentCtx && hasHoverCandidateWork(parent, true);
var visitedSet = new WeakSet();
_dObs();
try {
if (needTarget) _trEl(target, visitedSet, targetCtx, null);
if (needParent && state.active && !state.destroyed) _trEl(parent, visitedSet, parentCtx, null);
} catch (err) {}
_rObs();
if (state.mode !== 'off') hoverClean.set(target, domMutSeq);
}
function takeMissedRecords(obs, activeFlag) {
if (obs && activeFlag) { try { if (isFn(obs.takeRecords)) { var r = obs.takeRecords(); if (r && r.length > 0) _mwp = true; } } catch (e) {} }
}
function _eHib(markMissed) {
if (!state.active || state.destroyed) return;
if (canContinuePendingFlush() && _pns.length > 0) {
if (markMissed) _mwp = _hd = true;
if (state.mode !== 'auto' || nowFn() - bootAt > _L2W) {
_dObs(true);
_mwp = _hd = true;
}
return;
}
_isd = false;
var wasCovered = observing || _dpa;
hibernating = true;
_cpwt();
var hadOffRetry = clearOffRetryTimers();
if (markMissed || hadOffRetry || _pns.length > 0 || !wasCovered) _mwp = _hd = true;
if (_pns.length > 256) {
var dropN = _pns.splice(256);
for (var di = 0; di < dropN.length; di++) _pnSet.delete(dropN[di]);
_hd = true;
}
var hiddenNow = Boolean(doc && doc.hidden === true);
if (hiddenNow) { _mwp = _hd = true; _dDrt(); }
if (state.mode !== 'auto' || nowFn() - bootAt > _L2W) {
takeMissedRecords(observer, observing);
_dObs(true);
if (!hiddenNow && !_mwp) _aDrt();
else _dDrt();
}
}
function _wHib() {
if (!state.active || state.destroyed || isPaused()) return;
hibernating = false;
var hadProbe = _dpa;
takeMissedRecords(dirtyObserver, _dpa);
_dDrt();
if (_hd || _mwp || _pns.length > 0 || (!observing && !hadProbe)) {
_mwp = _hd = false;
if (_pns.length > 0) {
var kept = [];
for (var pi = 0; pi < _pns.length; pi++) {
var pn = _pns[pi];
if (pn && pn.isConnected !== false) kept.push(pn); else if (pn) _pnSet.delete(pn);
}
_pns = kept;
}
_sbs();
if (_pns.length > 0) _sf();
}
_rObs();
}
function _alo() {
if (!doc || !doc.documentElement || state.destroyed || !state.active) return;
var MutationObserverClass =
customMutationObserver ||
(win && win.MutationObserver) ||
(typeof MutationObserver !== 'undefined' ? MutationObserver : null);
var isFocusGuard = isFocusGuardSelf;
var _ihcp = function (n) {
var h = 'data-hover-card-popup';
if (!n || n.nodeType !== 1 || n === doc.body || n === doc.documentElement) return false;
if (hasAttr(n, h) || (isFn(n.closest) && n.closest('[' + h + ']'))) return true;
if ((hasAttr(n, 'data-base-ui-portal') || hasAttr(n, 'data-floating-ui-portal') || getAttr(n, 'role') === 'presentation') && isFn(n.querySelector) && n.querySelector('[' + h + ']')) return true;
for (var c = n.firstElementChild, k = 0; c && k < 4; c = c.nextElementSibling, k++) if (hasAttr(c, h) || hasAttr(c.firstElementChild, h) || hasAttr(c.lastElementChild, h)) return true;
return false;
};
var _shcn = function (n) {
var m = getModelPanelRules();
if (m && m.queueNode) m.queueNode(_phcn, n);
else if (n && n.nodeType === 1 && _phcn.indexOf(n) === -1 && _phcn.length < 16) _phcn.push(n);
if (hoverCardTimer !== null) clearTimeoutFn(hoverCardTimer);
hoverCardTimer = setTimeoutFn(function () {
hoverCardTimer = null;
var list = _phcn.slice(), scheduled = false;
_phcn.length = 0;
if (!state.active || state.destroyed || isPaused()) return;
for (var i = 0; i < list.length; i++) if (list[i] && list[i].isConnected !== false) { _enqn(list[i]); scheduled = true; }
if (scheduled) _sf();
}, 120);
};
var FAST_ATTR_SET = toLookupMap(FAST_ATTRS);
function _ifcsp(el, memo, forChild) {
if (!el || el.nodeType !== 1) return false;
if (memo.has(el)) return memo.get(el);
var startTag = forChild && tagOf(el);
var cur = el, hop = 0, sawCtl = false, res = false;
while (cur && cur.nodeType === 1 && hop < 12) {
var tg = tagOf(cur);
if (IGNORED_TAGS[tg] || isEdEl(cur) || hasAttr(cur, 'data-prism-i18n') || hasSkipI18nAttr(cur) || hasAttr(cur, 'data-markdown-root')) { res = true; break; }
var toks = getClassTokens(cur);
for (var ti = 0; ti < toks.length; ti++) { var tk = toks[ti]; if (tk === 'monaco-editor' || CHAT_PROSE_CLASS_MAP[tk]) { res = true; break; } }
if (res) break;
var tid = getTid(cur) || '';
if (tid === 'planner-response-text') { res = true; break; }
if (tg === 'BUTTON' || getAttr(cur, 'role') === 'button' || (tid && hasOwn.call(INTERACTIVE_CHAT_TESTIDS, tid)) || hasStepRowAttr(cur)) sawCtl = true;
if (tid === 'agent-response') { res = !sawCtl && (!forChild || (cur !== el && Boolean(STREAM_PROSE_TAGS[startTag]))); break; }
cur = cur.parentElement || cur.parentNode;
hop++;
}
memo.set(el, res);
return res;
}
function _fel(raw, pat) {
if (!raw || raw.length > 160 || !activeEngine || !activeEngine.exactDict) return null;
var t = raw.trim(), tr;
if (!t || (state.mode !== 'off' && SLASH_CMD_TOKEN_RE.test(t))) return null;
if (t in activeEngine.exactDict) tr = activeEngine.exactDict[t];
else if (activeEngine.unitCache && activeEngine.unitCache.has(t)) tr = activeEngine.unitCache.get(t);
else if (pat && t.length <= 48 && /\d/.test(t)) tr = translateSingleUnit(t);
return tr && tr !== t ? tr : null;
}
function _fea(el, oa) {
if (!el || el.nodeType !== 1 || exemptElements.has(el) || !isFn(el.setAttribute) || hasAttr(el, 'data-uri')) return 0;
var w = 0;
for (var i = 0; i < FAST_ATTRS.length; i++) {
if (!state.active || state.destroyed || exemptElements.has(el)) break;
var a = FAST_ATTRS[i];
if (oa && a !== oa) continue;
if (!hasAttr(el, a) || _iae(el, a)) continue;
var v = getAttr(el, a), mr = attrSnapshots.get(el), sn = mr && a in mr.entries ? mr.entries[a] : null;
if (sn && sn.expected === v) continue;
if (sn) {
if (inOffRetryPass) {
if (state.mode === 'off' && v !== sn.orig && !isExternalConflictText(v, sn.expected, el)) { dropAttrSnapshotEntry(el, a); clearAttrConflictState(el, a); sn = null; }
} else if (checkSingleAttrConflict(el, a)) {
if (!state.active || state.destroyed || exemptElements.has(el)) break;
continue;
}
}
var tr = _fel(v);
if (tr && tr !== v) { writeTranslatedAttr(el, a, v, tr); w = 1; }
}
return w;
}
function _fep(roots) {
if (!roots.length || !activeEngine || !activeEngine.exactDict) return null;
var dl = perfNowFn() + 1.5, done = 0, hd = new Set();
var tt = function (tn, pat) {
if (!tn || tn.nodeType !== 3 || exemptNodes.has(tn)) return false;
var raw = tn.nodeValue, sn = textSnapshots.get(tn);
if (sn && sn.expected === raw) return false;
var tr = _fel(raw, pat);
if (!tr) return false;
var ed = sliceEdgeWhitespace(raw);
_wrTx(tn, raw, ed.leading + tr + ed.trailing);
return true;
};
var walk = function (el, ctx, d) {
if (!el || done >= 40 || d > 5 || perfNowFn() >= dl) return false;
if (el.nodeType === 3) {
if (ctx && !ctx.blocked && ctx.state !== 3 && (!ctx.inStep || ctx.inStepControl) && tt(el, ctx.inStepControl)) done++;
return true;
}
if (el.nodeType !== 1 || el.isConnected === false || exemptElements.has(el)) return true;
var tg = tagOf(el);
if (tg === 'INPUT' || tg === 'TEXTAREA') {
if (ctx && ctx.state !== -1 && ctx.state !== 3 && (!ctx.blocked || (ctx.state === 1 && hasMatchingAncestor(el, isAgentInputBoxSelf, 16))) && !isPrismOwnedElement(el) && !isExternalOwnedElement(el) && !isUserContentBoundary(el)) {
if (_fea(el, 'placeholder')) done++;
}
return true;
}
if (_idi(el) || isChatProseSelf(el)) return true;
if (ctx && ctx.state !== 3 && !ctx.blocked && _fea(el, null)) done++;
var al = true;
for (var ch = el.firstChild; ch; ch = ch.nextSibling) {
if (done >= 40 || perfNowFn() >= dl) return false;
if (ch.nodeType === 3) {
if (ctx && !ctx.blocked && ctx.state !== 3 && (!ctx.inStep || ctx.inStepControl)) {
if (tt(ch, ctx.inStepControl)) done++;
else if (ch.nodeValue && ch.nodeValue.trim()) al = false;
}
} else if (ch.nodeType === 1) {
al = false;
var nc = advanceBoundaryForChild(ctx, ch);
if (nc && (nc.state !== 1 || _iicc(ch, true) || String(getTid(ch) || '').indexOf('overview-panel') === 0)) {
if (!walk(ch, nc, d + 1)) return false;
} else if (!nc) {
var ctg = tagOf(ch);
if (ctg === 'INPUT' || ctg === 'TEXTAREA') walk(ch, ctx, d + 1);
}
}
}
return al;
};
_dObs();
try {
for (var ri = 0; ri < roots.length && done < 40 && perfNowFn() < dl; ri++) {
var r = roots[ri];
if (!r || r.isConnected === false) continue;
var rt = r.nodeType === 1 && tagOf(r);
var rc = (r.nodeType === 3 || rt === 'INPUT' || rt === 'TEXTAREA') ? measureSafeBoundaryDepth(r.parentElement || r.parentNode) : measureSafeBoundaryDepth(r);
if (!rc || rc.state === -1 || rc.state === 3) continue;
if (r.nodeType === 3) { if (!rc.blocked && (!rc.inStep || rc.inStepControl) && tt(r, rc.inStepControl)) { done++; hd.add(r); } }
else if (walk(r, rc, 0)) hd.add(r);
}
} catch (e) {}
_rObs();
if (done > 0) { lastFastPassAt = perfNowFn(); lastFastPassCount = done; }
return hd;
}
var domBusInst = getHostDomBus();
var onDomMutations = _onDomMut = function (mutations) {
if (!observing || !state.active || state.destroyed) return;
var mNow = nowFn(), inLayer2b = state.mode === 'auto' && mNow - bootAt <= _L2W, pausedNow = isPaused();
if (pausedNow) {
if (!hibernating) _eHib(true);
else _mwp = _hd = true;
if (!inLayer2b) return;
}
if (mNow - sBCAt > 500) { sBC = new WeakMap(); sBCAt = mNow; }
var _bbc = sBC, charMemo = new WeakMap(), childProseMemo = new WeakMap(), _ifn = [], sidebarNodes = [], _fc = [], bulkDeferred = [], convAddedCount = 0, realMut = false;
function _gcb(el) {
var hit = _bbc.get(el);
if (hit !== undefined) return hit;
var res = measureSafeBoundaryDepth(el);
_bbc.set(el, res);
return res;
}
function _iifm(el, parentEl) {
if (_idpw(el)) return false;
if (isFloatingElement(el, doc) || hasAttr(el, 'data-radix-portal')) return true;
if (
(parentEl === doc.body || hasFloatingShellHint(el)) &&
isFn(el.querySelector) &&
el.querySelector('[role="menu"], [role="listbox"]')
) {
return true;
}
return false;
}
function _cdscn(targetEl, added, isDirectSidebarList) {
if (pausedNow || !added || added.length === 0) return;
if (!isDirectSidebarList) {
if (_ipos(targetEl) || _iepo(targetEl)) return;
var tTid = getAttr(targetEl, 'data-testid');
if (isSidebarUserTestId(tTid)) return;
if (typeof targetEl.closest !== 'function' || !targetEl.closest(SIDEBAR_LIST_SEL)) return;
if (targetEl.closest(SIDEBAR_USER_SEL)) return;
}
for (var sj = 0; sj < added.length; sj++) {
var sn = added[sj];
if (!sn || sn.nodeType !== 1 || sn.isConnected === false) continue;
if (exemptElements.has(sn) || isSidebarUserTestId(getTid(sn))) continue;
if (_ipos(sn) || _iepo(sn)) continue;
sidebarNodes.push(sn);
}
}
for (var i = 0; i < mutations.length; i++) {
if (!state.active || state.destroyed) return;
var mutation = mutations[i];
if (mutation.type === 'childList') {
var targetEl = mutation.target;
var added = mutation.addedNodes;
if (targetEl && targetEl.nodeType === 1) {
if (targetEl.isConnected === false || exemptElements.has(targetEl)) continue;
var targetIsHoverCard = _ihcp(targetEl);
if (targetIsHoverCard) {
if (!pausedNow && added && added.length > 0) { realMut = true; _shcn(targetEl); }
continue;
}
if (isChatProseSelf(targetEl) || _ifcsp(targetEl, childProseMemo, true)) continue;
if (_idi(targetEl)) {
if (getTid(targetEl) === 'conversation-list-sidebar') {
realMut = true;
_cdscn(targetEl, added, true);
}
continue;
}
var targetBound = _gcb(targetEl);
if (targetBound.blocked && !targetBound.canDescendConv) {
_cdscn(targetEl, added, false);
continue;
}
if (!pausedNow && !targetBound.blocked && checkChildListConflict(targetEl)) {
continue;
}
if (!state.active || state.destroyed) return;
if (!added || added.length === 0) continue;
for (var j = 0; j < added.length; j++) {
var addedNode = added[j];
if (!addedNode || addedNode.isConnected === false) continue;
if (addedNode.nodeType === 3) {
if (targetBound.blocked || exemptNodes.has(addedNode)) continue;
} else if (addedNode.nodeType === 1) {
var addedTag = tagOf(addedNode);
if (addedTag === 'INPUT' || addedTag === 'TEXTAREA') {
if (!pausedNow && targetBound.state !== -1 && targetBound.state !== 3 && (!targetBound.blocked || (targetBound.state === 1 && hasMatchingAncestor(targetEl, isAgentInputBoxSelf, 16))) && !exemptElements.has(addedNode)) { realMut = true; _fc.push(addedNode); }
continue;
}
if (exemptElements.has(addedNode) || isChatProseSelf(addedNode) || _idi(addedNode) || isFocusGuard(addedNode)) continue;
var addedRole = getAttr(addedNode, 'role');
if (addedRole === 'dialog' || addedRole === 'listbox' || addedRole === 'menu' || isFloatingElement(addedNode, doc)) slashPopupOpenHint = true;
if (_ihcp(addedNode)) {
realMut = true;
if (!pausedNow) _shcn(addedNode);
continue;
}
if (targetBound.canDescendConv) {
convAddedCount++;
if (!_iicc(addedNode, true)) {
if (isOnlyIgnoredElemChildren(addedNode)) continue;
if (STREAM_PROSE_TAGS[addedTag]) {
var proseDesc = _hasConvInteractiveDesc(addedNode, 24);
if (proseDesc === 0) continue;
if (proseDesc === 2) {
realMut = true;
if (inLayer2b && _iedm(addedNode)) return;
if (!pausedNow) { _pendingScAttach.add(addedNode); bulkDeferred.push(addedNode); }
continue;
}
} else if (convAddedCount > 16 || CONV_BULK_TESTIDS[getTid(addedNode)] || getChildElementCount(addedNode) >= 16) {
realMut = true;
if (inLayer2b && _iedm(addedNode)) return;
if (!pausedNow) { _pendingScAttach.add(addedNode); bulkDeferred.push(addedNode); }
continue;
}
}
}
if (!pausedNow) _attachScChar(addedNode);
if (!pausedNow && !targetBound.blocked && _iifm(addedNode, targetEl)) {
realMut = true;
if (inLayer2b && _iedm(addedNode)) return;
_ifn.push(addedNode);
continue;
}
} else {
continue;
}
realMut = true;
if (inLayer2b && _iedm(addedNode)) return;
if (!pausedNow) _fc.push(addedNode);
}
} else if (added && added.length > 0) {
realMut = true;
for (var k = 0; k < added.length; k++) {
var rootAdded = added[k];
if (!rootAdded || rootAdded.isConnected === false) continue;
if (inLayer2b && _iedm(rootAdded)) return;
if (!pausedNow) _fc.push(rootAdded);
}
}
} else if (mutation.type === 'characterData' && mutation.target) {
var target = mutation.target;
if (target.isConnected === false || exemptNodes.has(target)) continue;
var parent = target.parentElement || target.parentNode;
if (!parent || parent.nodeType !== 1 || parent.isConnected === false || exemptElements.has(parent)) continue;
var snap = textSnapshots.get(target);
if (snap && snap.expected === target.nodeValue) continue;
if (!snap && (!target.nodeValue || !target.nodeValue.trim())) continue;
if (_ifcsp(parent, charMemo)) continue;
if (_ihcp(parent)) {
realMut = true;
if (!pausedNow) _shcn(parent);
continue;
}
if (isChatProseSelf(parent) || _idi(parent)) continue;
var parentBound = _gcb(parent);
if (parentBound.blocked) continue;
realMut = true;
if (inLayer2b && _iedm(target)) return;
if (pausedNow) continue;
if (checkNodeConflict(target)) continue;
if (!state.active || state.destroyed) return;
_fc.push(target);
} else if (mutation.type === 'attributes' && mutation.target) {
var at = mutation.target, an = mutation.attributeName;
if (!at || at.nodeType !== 1 || at.isConnected === false || exemptElements.has(at)) continue;
if (an && !FAST_ATTR_SET[an]) continue;
var aRec = attrSnapshots.get(at), aSnap = aRec && an && aRec.entries ? aRec.entries[an] : null;
if (aSnap && aSnap.expected === getAttr(at, an)) continue;
realMut = true;
if (pausedNow || isChatProseSelf(at)) continue;
if (checkAttrConflict(at, an)) continue;
if (!state.active || state.destroyed) return;
var atTag = tagOf(at);
if (atTag === 'INPUT' || atTag === 'TEXTAREA') {
var pCtx = at.parentElement ? _gcb(at.parentElement) : null;
if (pCtx && pCtx.state !== -1 && pCtx.state !== 3 && (!pCtx.blocked || (pCtx.state === 1 && hasMatchingAncestor(at, isAgentInputBoxSelf, 16)))) _fc.push(at);
continue;
}
if (_idi(at)) continue;
var aBound = _gcb(at);
if (!aBound.blocked) _fc.push(at);
}
}
if (realMut) domMutSeq++;
if (!pausedNow && _fc.length > 0) {
var fastDoneSet = !inLayer2b && state.mode !== 'off' ? _fep(_fc) : null;
for (var fci = 0; fci < _fc.length; fci++) {
var fcNode = _fc[fci];
if (!fastDoneSet || !fastDoneSet.has(fcNode)) _enqn(fcNode);
}
}
if (!pausedNow && bulkDeferred.length > 0) {
for (var bi = 0; bi < bulkDeferred.length; bi++) {
_enqn(bulkDeferred[bi]);
}
}
if (!pausedNow && (_ifn.length > 0 || sidebarNodes.length > 0)) {
var immediateVisited = new WeakSet();
_dObs();
try {
for (var fi = 0; fi < _ifn.length; fi++) {
if (!state.active || state.destroyed) break;
_trEl(_ifn[fi], immediateVisited, null, null);
}
for (var si = 0; si < sidebarNodes.length; si++) {
if (!state.active || state.destroyed) break;
_ssc(sidebarNodes[si]);
}
} catch (e) {}
_rObs();
}
if (!pausedNow && _pns.length > 0) _sf();
};
if (domBusInst && isFn(domBusInst.subscribe)) {
var _dbf = function (m) {
if (!m || m.type !== 'childList') return true;
var t = m.target;
if (!t || t.nodeType !== 1) return true;
if (exemptElements.has(t)) return false;
if (!isEdEl(t) && (!isFn(t.closest) || !t.closest('[contenteditable="true"],[data-lexical-editor="true"]'))) return true;
for (var a = m.addedNodes, k = 0; a && k < a.length; k++) {
var n = a[k];
if (n && n.nodeType === 1 && (tagOf(n) === 'BUTTON' || getAttr(n, 'role') === 'button' || (firstElemChild(n) && isFn(n.querySelector) && n.querySelector('button,[role="button"]')))) return true;
}
return false;
};
observer = {
observe: function () {
if (!busDomUnsub) busDomUnsub = domBusInst.subscribe('host-i18n-dom', onDomMutations, { doc: doc, win: win, priority: 'normal', filter: _dbf, observeOptions: { childList: true, subtree: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label', 'data-tooltip', 'aria-description'] } });
},
disconnect: function (hard) {
if (hard && busDomUnsub) { try { busDomUnsub(); } catch (e) {} busDomUnsub = null; }
},
};
} else if (MutationObserverClass) {
observer = new MutationObserverClass(onDomMutations);
}
if (isFn(doc.addEventListener) && !cvRevealHandler) {
cvRevealHandler = function (e) {
if (!state.active || state.destroyed || !e || e.skipped) return;
var t = e.target;
if (!t || t.nodeType !== 1 || t.isConnected === false || exemptElements.has(t)) return;
if (isChatProseSelf(t) || _idi(t)) return;
if (isPaused()) { _mwp = true; return; }
var b = measureSafeBoundaryDepth(t);
if (!b || b.state === -1) return;
if (b.canDescendConv && !_iicc(t, true) && isOnlyIgnoredElemChildren(t)) return;
_enqn(t);
_sf();
};
doc.addEventListener('contentvisibilityautostatechange', cvRevealHandler, { capture: true, passive: true });
}
if (!isPaused()) {
_sbs();
} else if (state.mode === 'off' && !isDocHidden()) {
// 窗口可见但暂时失焦（如热切换配置/外部改 config.json）时，off 模式先同步执行一次全量还原，随后保持 0fps 休眠
_sfs();
_dObs(true);
hibernating = true;
_mwp = true;
} else if (state.mode !== 'off' && canDrainVisibleBlur()) {
// 默认 balanced/quality 档下，可见但失焦的主窗热注入/冷启动需先完成一次性首扫与 _pns 排空，再进入 0fps 休眠
hibernating = false;
_sbs();
if (_pns.length === 0 && isPaused()) {
_eHib(false);
}
} else {
hibernating = true;
_mwp = true;
}
if (!state.active || state.destroyed) return;
if (observer && (!isPaused() || (state.mode === 'auto' && nowFn() - bootAt <= _L2W))) {
_rObs();
}
var onWinBlurMuts = function (muts) {
if (!state.active || state.destroyed) return;
var sawPauseAttr = false;
for (var wi = 0; wi < muts.length; wi++) {
var attrName = muts[wi].attributeName;
if (muts[wi].type === 'attributes' && (!attrName || attrName === 'data-ag-cs-win-blur' || attrName === 'data-ag-pp-open')) { sawPauseAttr = true; break; }
}
if (!sawPauseAttr) return;
if (isPaused()) _eHib();
else if (hibernating || !observing) _wHib();
};
if (doc.documentElement) {
if (domBusInst && isFn(domBusInst.subscribe)) {
winBlurObserver = { disconnect: domBusInst.subscribe('host-i18n-blur', onWinBlurMuts, { doc: doc, win: win, priority: 'high', observeOptions: { childList: false, subtree: false, attributes: true, attributeFilter: ['data-ag-cs-win-blur', 'data-ag-pp-open'] } }) };
} else if (MutationObserverClass) {
try {
winBlurObserver = new MutationObserverClass(onWinBlurMuts);
winBlurObserver.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-ag-cs-win-blur', 'data-ag-pp-open'] });
} catch (e) { winBlurObserver = null; }
}
}
// Layer 2b delayed-plugin check within 1200ms window (auto mode only)
if (state.mode === 'auto') {
var checkDelays = [450, 1150];
for (var d = 0; d < checkDelays.length; d++) {
(function (delayMs) {
var tid = setTimeoutFn(function () {
if (!state.active || state.destroyed || state.mode !== 'auto') return;
if (nowFn() - bootAt > _L2W + 100) return;
var l1 = detectLayer1External(win, doc);
if (l1.hit) {
yieldAndRollback('external-ui-zh', l1.provider);
return;
}
var l2 = detectLayer2ChromeZh(doc, { textSnapshots: textSnapshots });
if (l2.hit) {
yieldAndRollback('external-ui-zh', 'generic-zh-dom');
return;
}
if (delayMs >= 1150 && isPaused()) {
_dObs();
if (canContinuePendingFlush() && _pns.length > 0) {
_mwp = true;
} else if (isDocHidden()) {
_mwp = true;
} else if (!_mwp) {
_aDrt();
}
}
}, delayMs);
layer2bTimers.push(tid);
})(checkDelays[d]);
}
}
function classifySidebarClickTarget(target) {
var inRow = false, inSidebar = false, cur = target;
for (var d = 0; cur && cur.nodeType === 1 && d < 16; d++, cur = cur.parentElement) {
if (cur === doc.body || cur === doc.documentElement) break;
if (_ipos(cur) || _iepo(cur)) return { inRow: false, inSidebar: false };
var tid = getTid(cur);
if (tid === 'conversation-view' || tid === 'agent-input-box') return { inRow: false, inSidebar: false };
if (tid === 'conversation-row-sidebar') { inRow = inSidebar = true; }
else if (tid === 'conversation-list-sidebar') { inSidebar = true; break; }
}
return { inRow: inRow, inSidebar: inSidebar };
}
var H_TAGS = toLookupMap('BUTTON|A|SUMMARY|LABEL|SELECT|INPUT');
var H_ROLES = toLookupMap('button|menuitem|tab|option|switch|combobox|tooltip|menu|listbox|treeitem');
var SVG_CHILD_TAGS = toLookupMap('PATH|CIRCLE|RECT|LINE|POLYLINE|POLYGON|ELLIPSE|G|DEFS|USE|STOP');
var H_ATTRS = 'title|aria-label|aria-describedby|aria-controls|aria-haspopup|aria-expanded|data-tooltip-id|data-tooltip-content|data-state|data-radix-collection-item|data-base-ui-tooltip-trigger|data-floating-ui-portal|data-base-ui-portal|data-radix-popper-content-wrapper'.split('|');
function isHoverTriggerNode(el) {
if (!el || el.nodeType !== 1) return false;
if (H_TAGS[String(el.tagName || '').toUpperCase()] || H_ROLES[getAttr(el, 'role')]) return true;
if (hasAnyAttr(el, H_ATTRS)) return true;
return false;
}
var noopAdd = function () {};
hoverHandler = function (e) {
if (!state.active || state.destroyed) return;
var evType = e && e.type, isClick = evType === 'click';
if (isClick && state.mode === 'off') return;
if (isPaused()) { if (!hibernating) _eHib(); return; }
if (hibernating) _wHib();
var rawTarget = e && e.target, target = rawTarget && rawTarget.nodeType === 3 ? rawTarget.parentElement || rawTarget.parentNode : rawTarget;
if (!target || target.nodeType !== 1 || target.isConnected === false) return;
var now = nowFn(), isContextMenu = evType === 'contextmenu', hoverBound = null;
if (isContextMenu) {
if (e.defaultPrevented || exemptElements.has(target) || target.closest?.('.ag-cs-ctx-menu,.ag-cs-diff-ctx-menu,.ag-omni-menu,#ag-prism-overlay-portal,[data-ag-owned="1"],[data-ag-prism-overlay]')) return;
_pffs = true;
} else if (isClick) {
if (exemptElements.has(target) || hasSkipI18nAttr(target)) return;
var clickInfo = classifySidebarClickTarget(target);
if (!clickInfo.inSidebar) return;
_psrs = true; if (clickInfo.inRow) _pcvr = true; _pffs = true;
} else if (evType === 'pointerenter') {
if (target === lHE && now - lHEAt < 60) return;
lHE = target; lHEAt = now;
var tg = String(target.tagName || '').toUpperCase();
if (IGNORED_TAGS[tg] || SVG_CHILD_TAGS[tg]) return;
if (!isHoverTriggerNode(target) && !isHoverTriggerNode(target.parentElement)) return;
if (exemptElements.has(target) || hasSkipI18nAttr(target) || _idpw(target)) return;
if (target.closest?.(SIDEBAR_USER_SEL + ',' + SIDEBAR_LIST_SEL + ',[data-testid="sidebar-split"]>div:first-child,[data-hover-card-popup]')) return;
if (state.mode !== 'off' && hoverClean.get(target) === domMutSeq && !isBodyTailDirty() && domMutSeq === lastFloatSeq && !collectTriggerFloatingHint(target, noopAdd)) return;
hoverBound = getHoverBoundary(target, now);
if (hoverBound.blocked || (isInsideDialog(target) && !isSmallHoverControl(target))) return;
}
var elapsed = now - lastHoverTime, ranImmediate = false;
if (!isClick) {
if (elapsed >= 120) {
lastHoverTime = now; ranImmediate = true;
_rhts(target, hoverBound);
} else if (state.mode === 'off' || hoverClean.get(target) !== domMutSeq) {
hPT = target; hPB = hoverBound;
if (hoverRafId === null) {
hoverRafId = rafFn(function () {
hoverRafId = null; var t = hPT, b = hPB; hPT = hPB = null;
if (t) { lastHoverTime = nowFn(); _rhts(t, b); }
});
}
}
}
if (hoverScanTimer !== null) clearTimeoutFn(hoverScanTimer);
var delay = isClick ? 30 : ranImmediate ? 50 : Math.max(50, 120 - elapsed + 20);
hoverScanTimer = setTimeoutFn(function () {
hoverScanTimer = null; lastHoverTime = nowFn();
if (!isClick && !ranImmediate && hoverRafId === null) _rhts(target, hoverBound);
var doFull = _pffs, doSidebar = _psrs, doConvView = _pcvr;
_pffs = _psrs = _pcvr = false;
_sfc(doFull, target);
if (doSidebar && state.active && !state.destroyed && !isPaused()) { _dObs(); try { _ssc(); } catch (err) {} _rObs(); }
if (doConvView && state.active && !state.destroyed && !isPaused() && isFn(doc.querySelectorAll)) {
var convViews = doc.querySelectorAll('[data-testid="conversation-view"]');
for (var ci = 0; ci < convViews.length; ci++) _enqn(convViews[ci]);
if (convViews.length > 0) _sf();
}
}, delay);
};
function hasActiveBodyTailPopup() {
var b = doc && doc.body;
if (!b) return false;
for (var tail = b.lastElementChild, step = 0; tail && step < 4; tail = tail.previousElementSibling, step++) {
var tr = getAttr(tail, 'role');
if (tr === 'dialog' || tr === 'listbox' || tr === 'menu' || isFloatingElement(tail, doc)) return true;
}
return false;
}
function isSafePopupRoot(el) {
if (!el || el.nodeType !== 1 || el.isConnected === false || exemptElements.has(el)) return false;
if (_idi(el) || isPrismOwnedElement(el) || isExternalOwnedElement(el) || isUserContentBoundary(el)) return false;
return !hasMatchingAncestor(el, function (c) {
return getTid(c) === 'autoscroll-viewport' || isChatProseSelf(c) || _idi(c);
}, 48);
}
function _scanActivePopups() {
if (!state.active || state.destroyed || isPaused() || state.mode === 'off' || !doc || !isFn(doc.querySelectorAll)) return;
var popups = null;
try { popups = doc.querySelectorAll(SLASH_POPUP_SEL); } catch (e) { return; }
if (!popups || popups.length === 0) { slashPopupOpenHint = false; return; }
slashPopupOpenHint = true;
var visitedSet = new WeakSet();
_dObs();
try {
for (var pi = 0; pi < popups.length; pi++) {
if (!state.active || state.destroyed) break;
var pEl = popups[pi];
if (isSafePopupRoot(pEl)) _trEl(pEl, visitedSet, null, null);
}
} catch (e) {}
_rObs();
}
inputPopupHandler = function (e) {
if (!state.active || state.destroyed || isPaused() || state.mode === 'off') return;
var eType = e && e.type;
var eKey = e && typeof e.key === 'string' ? e.key : '';
var eData = e && typeof e.data === 'string' ? e.data : '';
var hasTrigger = eKey === '/' || eKey === '@' || eData.indexOf('/') !== -1 || eData.indexOf('@') !== -1;
if (!hasTrigger && eType === 'input' && e.target && e.target.nodeType === 1) {
var tEl = e.target, tTag = tagOf(tEl);
var rawVal = (tTag === 'INPUT' || tTag === 'TEXTAREA') ? (typeof tEl.value === 'string' ? tEl.value : '') : (isEdEl(tEl) ? (typeof tEl.textContent === 'string' ? tEl.textContent : '') : '');
if (rawVal) {
var tailVal = rawVal.length > 64 ? rawVal.slice(-64) : rawVal;
if (/(?:^|\s)[/@][^\s]*$/.test(tailVal)) hasTrigger = true;
}
}
if (!hasTrigger && !slashPopupOpenHint && !hasActiveBodyTailPopup()) return;
if (slashPopupScanTimer !== null) { try { clearTimeoutFn(slashPopupScanTimer); } catch (e) {} }
slashPopupScanTimer = setTimeoutFn(function () {
slashPopupScanTimer = null;
_scanActivePopups();
}, 50);
};
if (isFn(doc.addEventListener)) {
doc.addEventListener('pointerenter', hoverHandler, { capture: true, passive: true });
doc.addEventListener('contextmenu', hoverHandler, { capture: true, passive: true });
doc.addEventListener('click', hoverHandler, { capture: true, passive: true });
doc.addEventListener('input', inputPopupHandler, { capture: true, passive: true });
doc.addEventListener('keydown', inputPopupHandler, { capture: true, passive: true });
visibilityHandler = function () { if (!state.active || state.destroyed) return; if (isPaused()) _eHib(); else _wHib(); };
doc.addEventListener('visibilitychange', visibilityHandler);
}
if (win && isFn(win.addEventListener)) {
blurHandler = function () { _pwb = true; _eHib(); };
focusHandler = function () {
_pwb = false;
if (!isPaused()) _wHib();
else if (isWinBlurAttrSet() && focusWakeTimer === null) {
focusWakeTimer = setTimeoutFn(function () { focusWakeTimer = null; if (!isPaused()) _wHib(); }, 0);
}
};
win.addEventListener('blur', blurHandler);
win.addEventListener('focus', focusHandler);
}
}
function boot(targetMode) {
mode = targetMode === 'on' || targetMode === 'off' ? targetMode : 'auto';
state.mode = mode;
if ((locale === 'tr' || locale === 'vi' || locale === 'pt-BR') && doc && doc.documentElement) try { doc.documentElement.setAttribute('lang', locale); } catch (e) {}
selectEngineForMode(mode);
state.destroyed = state.yielded = false; state.reason = state.detectedProvider = null;
bootAt = nowFn();
_pwb = _isd = _mwp = _hd = _dpa = _pffs = _psrs = _pcvr = inOffRetryPass = false;
hibernating = Boolean(isDocHidden() || ((isWinBlurAttrSet() || isPeriodicPickerOpen()) && !canDrainVisibleBlur()));
_den.clear(); _gcr.length = 0;
if (mode === 'off') {
var l1Pre = detectLayer1External(win, doc);
if (l1Pre.hit) state.detectedProvider = l1Pre.provider || null;
_at1s(); state.active = true; state.status = 'off-enforced'; setRootStatusAttr('off-enforced');
if (doc) {
if (doc.readyState === 'loading' && isFn(doc.addEventListener)) {
domReadyHandler = function () { if (!state.active || state.destroyed || state.mode !== 'off') return; _alo(); };
doc.addEventListener('DOMContentLoaded', domReadyHandler, { once: true });
} else _alo();
}
return;
}
if (mode === 'auto') {
var extCheck = detectExternalLocalization(win, doc, { locale: locale });
if (extCheck.detected) {
state.active = false; state.status = 'yielded'; state.reason = extCheck.reason || 'external-ui-zh';
state.detectedProvider = extCheck.provider || 'generic-external'; state.yielded = true; setRootStatusAttr('yielded');
return;
}
}
state.active = true;
state.status = 'active';
setRootStatusAttr('active');
if (doc) {
if (doc.readyState === 'loading' && isFn(doc.addEventListener)) {
domReadyHandler = function () {
if (!state.active || state.destroyed) return;
if (state.mode === 'auto') {
var recheck = detectExternalLocalization(win, doc, { locale: locale });
if (recheck.detected) { yieldAndRollback(recheck.reason || 'external-ui-zh', recheck.provider); return; }
}
_alo();
};
doc.addEventListener('DOMContentLoaded', domReadyHandler, { once: true });
} else _alo();
}
}
boot(mode);
var instance = {
getStatus: function () {
var modUnits = countTranslatedUnits();
var isOffMode = state.mode === 'off';
return {
active: state.active, mode: state.mode, status: state.status, reason: state.reason,
detectedProvider: state.detectedProvider, translatedCount: isOffMode ? 0 : modUnits,
restoredCount: isOffMode ? modUnits : 0, blockedCount: isOffMode ? _blkT.countActive() : 0, yielded: state.yielded,
};
},
destroy: function () {
teardownRuntime('off', 'destroyed', false, null, true);
if (win && win.__agPrismT2OwnIg === _t2OwnIg) try { delete win.__agPrismT2OwnIg; } catch (e) { win.__agPrismT2OwnIg = null; }
if ((locale === 'tr' || locale === 'vi' || locale === 'pt-BR') && doc && doc.documentElement && getAttr(doc.documentElement, 'lang') === locale) try { if (initialHtmlLang === null) doc.documentElement.removeAttribute('lang'); else doc.documentElement.setAttribute('lang', initialHtmlLang); } catch (e) {}
},
setMode: function (nextMode, forceReboot) {
var norm = nextMode === 'on' || nextMode === 'off' ? nextMode : 'auto';
if (!forceReboot && !state.destroyed && norm === state.mode && ((norm === 'off' && state.active && (state.status === 'off-enforced' || state.status === 'off-blocked')) || (norm !== 'off' && state.active && state.status === 'active'))) return instance.getStatus();
teardownRuntime('off', 'mode-switch', false, null, false);
boot(norm);
return instance.getStatus();
},
scan: function () {
if (state.active && !state.destroyed) {
if (!isPaused() && hibernating) _wHib();
else if (!isPaused()) _sfs();
else if (!(doc && doc.hidden === true)) { _sfs(); _dObs(true); }
}
return instance.getStatus();
},
};
if (win) win.__agPrismHostI18n = instance;
return instance;
}
return {
createHostI18nEngine: createHostI18nEngine, mountHostI18n: mountHostI18n, detectExternalLocalization: detectExternalLocalization, detectLayer1External: detectLayer1External,
detectLayer2ChromeZh: detectLayer2ChromeZh, isPrismOwnedElement: isPrismOwnedElement, isExternalOwnedElement: isExternalOwnedElement, isModelSelectorElement: isModelSelectorElement,
isUserContentBoundary: isUserContentBoundary, isIgnoredBoundary: isIgnoredBoundary, measureSafeBoundaryDepth: measureSafeBoundaryDepth, isStepPlainTextAllowed: isStepPlainTextAllowed,
looksLikeStepPathOrCmd: looksLikeStepPathOrCmd,
};
});
