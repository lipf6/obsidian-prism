// Obsidian Prism — Channel 4 External Localization Conflict Detector (L1 globals/attrs + L2 chrome anchors)
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.__agPrismHostI18nDetect = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  function createHostI18nDetect(EN_ALPHA_RE, ZH_CHAR_RE, hasOwn, isFn, toLookupMap, getAttr, hasAttr, getTid, getClassTokens, tagOf, _idi, _imss, _ics, _iucs) {
var EXTERNAL_GLOBAL_SIGNATURE_GROUPS = [
['antigravity-cn-community', '__agySidebarDragFixInstalled'],
['yuexps/Antigravity-Hans', '__antigravityZhPatchInstalled|__antigravityZhSetLang|__antigravityZhPatchObserver'],
['yiheng8023', '__AGY_I18N_INITIALIZED__|__AGY_I18N_DATA__|__AGY_CREATE_ENGINE__|__AGY_SWARM_I18N__|__AGY_I18N__'],
['3169657175', '__agyI18n|__agyTranslateEnhancementText'],
['renkeshui', '__antigravity_i18n_runner_active|__ANTIGRAVITY_I18N_DATA__|__ANTIGRAVITY_REVERSE_MAP__'],
['nianshou555qiansui', '__ag_hanhua_engine__'],
['Ace2025001', '__AGY_ZHCN__|__AGY_ZHCN_LOOKUP__'],
['Zero-Touch', '__antigravityZh|__antigravityZhDict'],
['yunjuanyunshu', '__AG_ZH__'],
['agy-powertools', '__agyLocalization'],
['antigravity-langpack', '__AGI18N_RUNTIME__|__AGI18N_BOOT__'],
['antigravity-yijianhanhua', '__AGY_ZH_ACTIVE__|__AGY_ZH_DEBUG__'],
['antigravity2-cn', '__agCnRuntimeStart'],
['easyag-i18n', '__easyagI18n'],
['gravitybox-i18n', '__GRAVITYBOX_ENGINE_V1__'],
['antigravity-proxy-i18n', '__AGP_I18N_ENGINE__'],
['antigravity-rtl', '__antigravityRtlCore'],
['generic-external', '__ANTIGRAVITY_CN__|__ANTIGRAVITY_I18N__|__AG_I18N__|__AG_CN_PATCH__|__AGY_CN__|__I18N_PATCHED__'],
];
var KNOWN_EXTERNAL_ATTRS = 'data-agy-i18n|data-ag-cn|data-i18n-patched|data-translated'.split('|');
var CHROME_ZH_ANCHORS = toLookupMap('设置|偏好设置|新建对话|扩展|终端|源代码管理|工作区|视图|窗口|自动化|项目列表');
function matchesChromeControl(el, tags, roles, tids) {
if (!el || el.nodeType !== 1) return false;
var tid = getTid(el);
if (tid === 'sidebar-split' || tid === 'aux-pane-split' || _iucs(el, null, tid)) return false;
var tag = tagOf(el);
if (tags[tag]) return true;
var role = getAttr(el, 'role');
if (role && roles[role]) return true;
return Boolean(tid && tids[tid]);
}
var CHROME_TAGS = toLookupMap('NAV|ASIDE|HEADER|BUTTON');
var CHROME_ROLES = toLookupMap('tablist|toolbar|menubar|menu|tab|menuitem|menuitemcheckbox|menuitemradio');
var LEAF_ROLES = toLookupMap('tab|menuitem|menuitemcheckbox|menuitemradio');
var DELAYED_TAGS = toLookupMap('BUTTON|NAV|HEADER');
var DELAYED_ROLES = toLookupMap('button|menu|menubar|menuitem|menuitemcheckbox|menuitemradio|tab|tablist|toolbar');
var CHROME_TIDS = toLookupMap('permissions-selector-trigger');
var LEAF_TIDS = toLookupMap('permissions-selector-trigger|new-conversation-button|settings-button');
function isChromeControlElement(el) { return matchesChromeControl(el, CHROME_TAGS, CHROME_ROLES, CHROME_TIDS); }
function isLeafChromeControl(el) { return matchesChromeControl(el, { BUTTON: 1 }, LEAF_ROLES, LEAF_TIDS); }
function isExplicitDelayedChromeControl(el) { return matchesChromeControl(el, DELAYED_TAGS, DELAYED_ROLES, LEAF_TIDS); }
function isInsideExplicitDelayedChrome(el) {
var cur = el && el.nodeType === 3 ? el.parentElement || el.parentNode : el;
var depth = 0;
while (cur && depth < 128) {
if (cur.nodeType === 1) {
if (_idi(cur) || _ics(cur)) return false;
if (isExplicitDelayedChromeControl(cur)) return true;
}
cur = cur.parentElement || cur.parentNode;
depth++;
}
return false;
}
function safeReadLocalStorage(rootObj, key) {
try {
var ls = (rootObj && rootObj.localStorage) || (typeof localStorage !== 'undefined' ? localStorage : null);
if (ls && isFn(ls.getItem)) {
return ls.getItem(key);
}
} catch (e) {}
return null;
}
function hasElementClassToken(el, token) {
if (!el) return false;
if (el.classList && isFn(el.classList.contains)) {
try {
if (el.classList.contains(token)) return true;
} catch (e) {}
}
var tokens = getClassTokens(el);
for (var i = 0; i < tokens.length; i++) {
if (tokens[i] === token) return true;
}
return false;
}
function isAcePanelOnly(rootObj) {
var objs = typeof globalThis !== 'undefined' && globalThis !== rootObj ? [rootObj, globalThis] : [rootObj];
for (var i = 0; i < objs.length; i++) {
var o = objs[i];
if (!o) continue;
try {
if (o.__AGY_ZHCN_PANEL_ONLY__ === true || (o.__AGY_ZHCN__ && typeof o.__AGY_ZHCN__ === 'object' && o.__AGY_ZHCN__.strategy === 'panel-only')) return true;
} catch (e) {}
}
return false;
}
function detectLayer1External(rootObj, doc) {
var acePanelOnly = isAcePanelOnly(rootObj);
if (rootObj) {
for (var g = 0; g < EXTERNAL_GLOBAL_SIGNATURE_GROUPS.length; g++) {
var grp = EXTERNAL_GLOBAL_SIGNATURE_GROUPS[g];
var provider = grp[0];
if (provider === 'Ace2025001' && acePanelOnly) continue;
var keys = grp[1].split('|');
for (var i = 0; i < keys.length; i++) {
var key = keys[i];
try {
if (rootObj[key]) {
return { hit: true, provider: provider, detail: 'global:' + key };
}
} catch (e) {}
}
}
}
var hansLang = safeReadLocalStorage(rootObj, 'antigravityHansLang');
if (hansLang !== null) {
var normHans = String(hansLang).trim().toLowerCase();
if (normHans && normHans !== 'en' && normHans !== 'en-us' && normHans !== 'off' && normHans !== 'false' && normHans !== '0') {
return { hit: true, provider: 'yuexps/Antigravity-Hans', detail: 'storage:antigravityHansLang' };
}
}
var lucasDict = safeReadLocalStorage(rootObj, 'antigravity_chinese_patch_dict');
if (lucasDict !== null && String(lucasDict).trim() !== '') {
return { hit: true, provider: 'LucasvonLiu', detail: 'storage:antigravity_chinese_patch_dict' };
}
if (doc) {
var docEl = doc.documentElement;
var body = doc.body;
if (docEl && (hasElementClassToken(docEl, 'agy-theme-active') || hasElementClassToken(docEl, 'agy-theme-active-v2'))) {
return { hit: true, provider: '3169657175', detail: 'class:agy-theme-active' };
}
if (isFn(doc.querySelector)) {
var l1DomRules = [
['[data-agy-hans-ui]', 'yuexps/Antigravity-Hans', 'dom:[data-agy-hans-ui]'],
['#agy-theme-switcher, #antigravity-quota-widget', '3169657175', 'dom:#agy-theme-switcher|#antigravity-quota-widget'],
['[data-model-selector-badge="true"]', 'Ace2025001', 'dom:[data-model-selector-badge="true"]'],
['script[src*="ag_agent_hanhua.js"]', 'cshitian', 'script:ag_agent_hanhua.js'],
];
for (var lr = 0; lr < l1DomRules.length; lr++) {
if (l1DomRules[lr][1] === 'Ace2025001' && acePanelOnly) continue;
try { if (doc.querySelector(l1DomRules[lr][0])) return { hit: true, provider: l1DomRules[lr][1], detail: l1DomRules[lr][2] }; } catch (e) {}
}
}
if (isFn(doc.querySelectorAll)) {
try {
var scripts = doc.querySelectorAll('script');
if (scripts && scripts.length > 0) {
for (var sIdx = 0; sIdx < scripts.length; sIdx++) {
var sSrc = String(getAttr(scripts[sIdx], 'src') || scripts[sIdx].src || '');
if (sSrc.indexOf('ag_agent_hanhua.js') !== -1) {
return { hit: true, provider: 'cshitian', detail: 'script:ag_agent_hanhua.js' };
}
}
}
} catch (e) {}
}
for (var j = 0; j < KNOWN_EXTERNAL_ATTRS.length; j++) {
var attr = KNOWN_EXTERNAL_ATTRS[j];
if ((docEl && hasAttr(docEl, attr)) || (body && hasAttr(body, attr))) {
return { hit: true, provider: 'generic-external', detail: 'attr:' + attr };
}
}
if (docEl && !hasAttr(docEl, 'data-ag-prism-lang-owned')) {
var htmlLang = String(getAttr(docEl, 'lang') || docEl.lang || '').trim();
if (/^zh(?:$|[-_])/i.test(htmlLang)) {
return { hit: true, provider: 'html-lang-zh', detail: 'html-lang:' + htmlLang };
}
}
}
return { hit: false, provider: null, detail: null };
}
function collectTextSkippingIgnored(el, outChunks, textSnapshots) {
if (!el) return;
if (el.nodeType === 3) {
if (textSnapshots && textSnapshots.has(el)) {
var snap = textSnapshots.get(el);
if (snap && snap.expected === el.nodeValue) return;
}
var val = el.nodeValue || '';
if (val) outChunks.push(val);
return;
}
if (el.nodeType !== 1) return;
if (_idi(el) || _imss(el) || _ics(el)) return;
var child = el.firstChild;
while (child) {
collectTextSkippingIgnored(child, outChunks, textSnapshots);
child = child.nextSibling;
}
}
function detectLayer2ChromeZh(doc, options) {
if (!doc) return { hit: false, sampled: 0, zhCount: 0, anchorHits: 0 };
var rootEl = doc.body || doc.documentElement;
if (!rootEl) return { hit: false, sampled: 0, zhCount: 0, anchorHits: 0 };
var opts = options || {};
var textSnapshots = opts.textSnapshots || null;
var samples = [];
var seenTexts = Object.create(null);
var zhCount = 0;
var anchorHits = 0;
var visited = 0;
var MAX_VISIT = 2200;
var MAX_SAMPLES = 48;
function recordSample(text) {
var trimmed = String(text || '').replace(/\s+/g, ' ').trim();
if (!trimmed || trimmed.length > 60) return;
if (!ZH_CHAR_RE.test(trimmed) && !EN_ALPHA_RE.test(trimmed)) return;
if (hasOwn.call(seenTexts, trimmed)) return;
seenTexts[trimmed] = 1;
samples.push(trimmed);
if (ZH_CHAR_RE.test(trimmed)) {
zhCount++;
if (hasOwn.call(CHROME_ZH_ANCHORS, trimmed)) {
anchorHits++;
}
}
}
function walk(node, insideChrome) {
if (!node || samples.length >= MAX_SAMPLES || visited >= MAX_VISIT) return;
visited++;
if (node.nodeType === 3) {
if (insideChrome) {
if (textSnapshots && textSnapshots.has(node)) {
var snap = textSnapshots.get(node);
if (snap && snap.expected === node.nodeValue) return;
}
recordSample(node.nodeValue);
}
return;
}
if (node.nodeType !== 1) return;
if (_idi(node) || _imss(node) || _ics(node)) return;
if (isLeafChromeControl(node)) {
var chunks = [];
collectTextSkippingIgnored(node, chunks, textSnapshots);
if (chunks.length > 0) {
recordSample(chunks.join(' '));
}
return;
}
var nowInChrome = insideChrome || isChromeControlElement(node);
var child = node.firstChild;
while (child && samples.length < MAX_SAMPLES && visited < MAX_VISIT) {
walk(child, nowInChrome);
child = child.nextSibling;
}
}
walk(rootEl, false);
var ratio = samples.length > 0 ? zhCount / samples.length : 0;
var hit = (zhCount >= 3 && ratio >= 0.25) || anchorHits >= 2;
return {
hit: hit,
sampled: samples.length,
zhCount: zhCount,
anchorHits: anchorHits,
ratio: ratio,
};
}
function detectExternalLocalization(rootObj, doc, options) {
if (options && (options.locale === 'tr' || options.locale === 'vi' || options.locale === 'pt-BR')) return { detected: false, layer: 0, reason: null, provider: null, detail: null };
var l1 = detectLayer1External(rootObj, doc);
if (l1.hit) return { detected: true, layer: 1, reason: 'external-ui-zh', provider: l1.provider || 'generic-external', detail: l1.detail };
var l2 = detectLayer2ChromeZh(doc, options);
if (l2.hit) return { detected: true, layer: 2, reason: 'external-ui-zh', provider: 'generic-zh-dom', detail: l2 };
return { detected: false, layer: 0, reason: null, provider: null, detail: l2 };
}
    return [isInsideExplicitDelayedChrome, safeReadLocalStorage, detectLayer1External, detectLayer2ChromeZh, detectExternalLocalization];
  }
  return { createHostI18nDetect: createHostI18nDetect };
});
