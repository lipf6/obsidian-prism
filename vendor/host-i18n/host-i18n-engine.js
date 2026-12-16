// Obsidian Prism — Channel 4 Reversible Translation Engine, Bounded Null-Proto LRU & Pattern Compiler
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.__agPrismHostI18nEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  function createHostI18nEngineMod(root, EN_ALPHA_RE, ZH_CHAR_RE, hasOwn, isFn) {
function _cnbc(maxSize) {
var cap = maxSize > 4 ? maxSize : 2048, genCap = cap >> 1;
var hot = Object.create(null), cold = Object.create(null), hotSize = 0, coldSize = 0;
function rotate() { cold = hot; coldSize = hotSize; hot = Object.create(null); hotSize = 0; }
return {
has: function (key) { return key in hot || key in cold; },
get: function (key) {
if (key in hot) return hot[key];
if (key in cold) {
var val = cold[key]; delete cold[key]; coldSize--;
if (hotSize >= genCap) rotate();
hot[key] = val; hotSize++;
return val;
}
return undefined;
},
set: function (key, val) {
if (key in hot) { hot[key] = val; return; }
if (key in cold) { delete cold[key]; coldSize--; }
if ((hotSize >= genCap && hotSize + coldSize >= cap) || hotSize >= cap) rotate();
hot[key] = val; hotSize++;
},
delete: function (key) {
var removed = false;
if (key in hot) { delete hot[key]; hotSize--; removed = true; }
if (key in cold) { delete cold[key]; coldSize--; removed = true; }
return removed;
},
clear: function () { hot = Object.create(null); cold = Object.create(null); hotSize = coldSize = 0; },
get size() { return hotSize + coldSize; },
};
}
function _rrq(src, pos) {
if (pos >= src.length) return { kind: 'one', end: pos };
var q = src.charAt(pos);
if (q === '?' || q === '*') {
return { kind: 'zero', end: pos + (src.charAt(pos + 1) === '?' ? 2 : 1) };
}
if (q === '+') {
return { kind: 'plus', end: pos + (src.charAt(pos + 1) === '?' ? 2 : 1) };
}
if (q === '{') {
var closeIdx = pos + 1;
while (closeIdx < src.length && src.charAt(closeIdx) !== '}') closeIdx++;
if (closeIdx < src.length) {
var afterBrace = closeIdx + 1;
if (src.charAt(afterBrace) === '?') afterBrace++;
return { kind: 'brace', end: afterBrace };
}
return { kind: 'brace', end: pos + 1 };
}
return { kind: 'one', end: pos };
}
function _epim(src, flags) {
if (flags && (flags.indexOf('i') !== -1 || flags.indexOf('m') !== -1)) {
return { anchor1: '', anchor2: '', bucketType: 'general', startChars: null };
}
var depth = 0;
var inClass = false;
var hasTopAlt = false;
for (var k = 0; k < src.length; k++) {
var ch = src.charAt(k);
if (ch === '\\') {
k++;
continue;
}
if (inClass) {
if (ch === ']') inClass = false;
continue;
}
if (ch === '[') {
inClass = true;
continue;
}
if (ch === '(') depth++;
else if (ch === ')') {
if (depth > 0) depth--;
} else if (ch === '|' && depth === 0) {
hasTopAlt = true;
break;
}
}
if (hasTopAlt) {
return { anchor1: '', anchor2: '', bucketType: 'general', startChars: null };
}
var runs = [];
var cur = '';
function flushRun() {
if (cur.length > 0) {
if (cur.length >= 2 || !/^\s+$/.test(cur)) {
runs.push(cur);
}
cur = '';
}
}
function skipClosedDelim(src, start, closeCh) {
var p = start;
while (p < src.length && src.charAt(p) !== closeCh) p++;
return _rrq(src, p < src.length ? p + 1 : p).end;
}
var i = 0;
while (i < src.length) {
var c = src.charAt(i);
if (c === '\\') {
if (i + 1 >= src.length) { flushRun(); break; }
var nx = src.charAt(i + 1);
if (nx === 'u') {
flushRun();
i = src.charAt(i + 2) === '{' ? skipClosedDelim(src, i + 3, '}') : _rrq(src, Math.min(src.length, i + 6)).end;
continue;
}
if (nx === 'x' || nx === 'c') {
flushRun();
i = _rrq(src, Math.min(src.length, i + (nx === 'x' ? 4 : 3))).end;
continue;
}
if ((nx === 'p' || nx === 'P') && src.charAt(i + 2) === '{') { flushRun(); i = skipClosedDelim(src, i + 3, '}'); continue; }
if (nx === 'k' && src.charAt(i + 2) === '<') { flushRun(); i = skipClosedDelim(src, i + 3, '>'); continue; }
if (/[a-zA-Z0-9]/.test(nx)) {
flushRun();
var escEnd = i + 2;
if (/[0-9]/.test(nx)) { while (escEnd < src.length && /[0-9]/.test(src.charAt(escEnd))) escEnd++; }
i = _rrq(src, escEnd).end;
continue;
}
var qEsc = _rrq(src, i + 2);
if (qEsc.kind === 'one') cur += nx;
else if (qEsc.kind === 'plus') { cur += nx; flushRun(); }
else flushRun();
i = qEsc.end;
continue;
}
if (c === '[') {
flushRun();
i++;
while (i < src.length) {
if (src.charAt(i) === '\\') {
i += 2;
continue;
}
if (src.charAt(i) === ']') {
i++;
break;
}
i++;
}
i = _rrq(src, i).end;
continue;
}
if (c === '(') {
flushRun();
i++;
var gDepth = 1;
var gClass = false;
while (i < src.length && gDepth > 0) {
var gc = src.charAt(i);
if (gc === '\\') {
i += 2;
continue;
}
if (gClass) {
if (gc === ']') gClass = false;
i++;
continue;
}
if (gc === '[') {
gClass = true;
i++;
continue;
}
if (gc === '(') gDepth++;
else if (gc === ')') gDepth--;
i++;
}
i = _rrq(src, i).end;
continue;
}
if (c === '^' || c === '$' || c === '.' || c === '?' || c === '*' || c === '+' || c === ')' || c === ']') {
flushRun();
i++;
continue;
}
if (c === '{') {
flushRun();
i = _rrq(src, i).end;
continue;
}
var qLit = _rrq(src, i + 1);
if (qLit.kind === 'one') {
cur += c;
} else if (qLit.kind === 'plus') {
cur += c;
flushRun();
} else {
flushRun();
}
i = qLit.end;
}
flushRun();
var multiCharRuns = [];
var singleCharRuns = [];
for (var rIdx = 0; rIdx < runs.length; rIdx++) {
var r = runs[rIdx];
if (r.length >= 2 && !/^\s+$/.test(r)) multiCharRuns.push(r);
else if (r.length === 1 && !/\s/.test(r)) singleCharRuns.push(r);
}
multiCharRuns.sort(function (a, b) {
return b.length - a.length;
});
var anchor1 = '';
var anchor2 = '';
if (multiCharRuns.length > 0) {
anchor1 = multiCharRuns[0];
for (var mIdx = 1; mIdx < multiCharRuns.length; mIdx++) {
if (anchor1.indexOf(multiCharRuns[mIdx]) === -1) {
anchor2 = multiCharRuns[mIdx];
break;
}
}
} else if (singleCharRuns.length > 0) {
anchor1 = singleCharRuns[0];
}
var bucketType = 'general';
var startChars = null;
if (src.charAt(0) === '^') {
var mLit = /^\^([^\\^$.*+?()[\]{}|])(?![?*{])/.exec(src);
var mEsc = !mLit ? /^\^\\([^a-zA-Z0-9])(?![?*{])/.exec(src) : null;
if (mLit) {
bucketType = 'chars';
startChars = [mLit[1]];
} else if (mEsc) {
bucketType = 'chars';
startChars = [mEsc[1]];
} else if (/^\^(?:\\d(?![?*]|\\{0)|\(\\d(?:\+|\{[1-9]\d*(?:,\d*)?\})[^()\\|]*\)(?![?*{]))/.test(src)) {
bucketType = 'digit';
} else {
var mPair = /^\^\[([A-Za-z])([A-Za-z])\](?![?*{])/.exec(src);
if (mPair) {
bucketType = 'chars';
startChars = mPair[1] === mPair[2] ? [mPair[1]] : [mPair[1], mPair[2]];
} else {
var mAltGroup = /^\^\((?:\?:)?([^()[\]{}^$.*+?]+)\)(?![?*{])/.exec(src);
if (mAltGroup && mAltGroup[1].indexOf('\\|') === -1) {
var alts = mAltGroup[1].split('|');
var charMap = Object.create(null);
var charList = [];
var allValid = alts.length > 0;
for (var aIdx = 0; aIdx < alts.length; aIdx++) {
var alt = alts[aIdx];
if (!alt || !/^[A-Za-z0-9\u4e00-\u9fa5]/.test(alt)) {
allValid = false;
break;
}
var fc = alt.charAt(0);
if (!charMap[fc]) {
charMap[fc] = 1;
charList.push(fc);
}
}
if (allValid && charList.length > 0) {
bucketType = 'chars';
startChars = charList;
}
}
}
}
}
return {
anchor1: anchor1,
anchor2: anchor2,
bucketType: bucketType,
startChars: startChars,
};
}
function _mspl(listA, listB, listC) {
var combined = [];
if (listA && listA.length) combined = combined.concat(listA);
if (listB && listB.length) combined = combined.concat(listB);
if (listC && listC.length) combined = combined.concat(listC);
if (combined.length <= 1) return combined;
combined.sort(function (a, b) {
return a.order - b.order;
});
var dedup = [combined[0]];
for (var i = 1; i < combined.length; i++) {
if (combined[i].order !== combined[i - 1].order) {
dedup.push(combined[i]);
}
}
return dedup;
}
var _cdrm = null;
function resolveDefaultReverseModule(winObj) {
if (winObj && winObj.__agPrismHostI18nReversePatterns) {
return winObj.__agPrismHostI18nReversePatterns;
}
if (root && root.__agPrismHostI18nReversePatterns) {
return root.__agPrismHostI18nReversePatterns;
}
if (_cdrm) return _cdrm;
if (typeof require === 'function') {
try {
_cdrm = require('./reverse-patterns.js');
return _cdrm;
} catch (e) {}
}
return null;
}
function rankReverseCaseStyle(s) {
if (/^[A-Z][a-z]/.test(s) && s !== s.toUpperCase()) return 0;
if (s !== s.toLowerCase() && s !== s.toUpperCase()) return 1;
if (s === s.toLowerCase()) return 2;
return 3;
}
function scoreReverseEnCandidate(s) {
var score = s.length * 10 + rankReverseCaseStyle(s);
if (/\s+[.,!?;:]$/.test(s)) score += 500;
return score;
}
function mapZhTrailingPuncToEn(punc) {
var out = '';
for (var i = 0; i < punc.length; i++) {
var ch = punc.charAt(i);
if (ch === '：') out += ':';
else if (ch === '。') out += '.';
else if (ch === '？') out += '?';
else if (ch === '！') out += '!';
else if (ch === '…') out += '...';
else out += ch;
}
return out;
}
function splitOuterWhitespace(str) {
var len = str.length;
var start = 0;
while (start < len && /\s/.test(str.charAt(start))) start++;
var end = len;
while (end > start && /\s/.test(str.charAt(end - 1))) end--;
return {
leading: str.slice(0, start),
core: str.slice(start, end),
trailing: str.slice(end),
};
}
function createHostI18nEngine(dictData, engineOptions) {
var engOpts = engineOptions || {};
var direction = engOpts.direction === 'reverse' ? 'reverse' : 'forward';
var useCjkPunc = engOpts.locale ? (engOpts.locale === 'zh-CN' || engOpts.locale === 'zh-TW') : true;
var data = dictData || {};
var exactDict = data.exact || {};
var revModule = null;
var revExactOverrides = null;
var rawPatterns = null;
var crossNodeRules = [];
if (direction === 'reverse') {
var customRev = engOpts.reversePatterns;
var fallbackRev = resolveDefaultReverseModule(engOpts.root || null);
if (Array.isArray(customRev)) {
rawPatterns = customRev.slice();
revExactOverrides =
engOpts.reverseExactOverrides || (fallbackRev && fallbackRev.REVERSE_EXACT_OVERRIDES) || null;
crossNodeRules =
engOpts.reverseCrossNodeRules || (fallbackRev && fallbackRev.REVERSE_CROSS_NODE_RULES) || [];
} else {
revModule = customRev && typeof customRev === 'object' ? customRev : fallbackRev;
rawPatterns =
(revModule && (revModule.REVERSE_PATTERNS || revModule.patterns))
? (revModule.REVERSE_PATTERNS || revModule.patterns).slice()
: [];
revExactOverrides =
engOpts.reverseExactOverrides ||
(revModule && (revModule.REVERSE_EXACT_OVERRIDES || revModule.exactOverrides)) ||
null;
crossNodeRules =
engOpts.reverseCrossNodeRules ||
(revModule && (revModule.REVERSE_CROSS_NODE_RULES || revModule.crossNodeRules)) ||
[];
}
} else {
rawPatterns = (data.patterns || []).concat(data.rules || []);
}
var patterns = [];
var charBuckets = Object.create(null);
var digitBucket = [];
var generalBucket = [];
var mergedByFirstChar = Object.create(null);
for (var i = 0; i < rawPatterns.length; i++) {
var p = rawPatterns[i];
if (!p || typeof p.regex !== 'string' || typeof p.replacement !== 'string') continue;
try {
var compiledRe = new RegExp(p.regex);
var meta = _epim(p.regex, compiledRe.flags || '');
var entry = {
regex: compiledRe,
replacement: p.replacement,
order: patterns.length,
anchor1: meta.anchor1,
anchor2: meta.anchor2,
};
patterns.push(entry);
if (meta.bucketType === 'chars' && meta.startChars) {
for (var sc = 0; sc < meta.startChars.length; sc++) {
var chKey = meta.startChars[sc];
if (!charBuckets[chKey]) charBuckets[chKey] = [];
charBuckets[chKey].push(entry);
}
} else if (meta.bucketType === 'digit') {
digitBucket.push(entry);
} else {
generalBucket.push(entry);
}
} catch (e) {}
}
function getCandidatesForText(text) {
if (!text) return generalBucket;
var ch0 = text.charAt(0);
var cachedList = mergedByFirstChar[ch0];
if (cachedList !== undefined) return cachedList;
var cBucket = charBuckets[ch0] || null;
var dBucket = ch0 >= '0' && ch0 <= '9' ? digitBucket : null;
var merged = !cBucket && !dBucket ? generalBucket : _mspl(cBucket, dBucket, generalBucket);
mergedByFirstChar[ch0] = merged;
return merged;
}
function matchesPatternAnchors(text, pat) {
if (pat.anchor1 && text.indexOf(pat.anchor1) === -1) return false;
if (pat.anchor2 && text.indexOf(pat.anchor2) === -1) return false;
return true;
}
function normalizeWhitespace(str) {
return str.replace(/\s+/g, ' ').trim();
}
var exactLookup = Object.create(null);
var translatedValues = Object.create(null);
var reverseScores = direction === 'reverse' ? Object.create(null) : null;
if (direction === 'reverse') {
for (var enKey in exactDict) {
if (!hasOwn.call(exactDict, enKey)) continue;
var zhVal = exactDict[enKey];
if (typeof enKey !== 'string' || typeof zhVal !== 'string') continue;
var normZh = normalizeWhitespace(zhVal), normEn = normalizeWhitespace(enKey);
if (!normZh || !normEn || !ZH_CHAR_RE.test(normZh)) continue;
var candScore = scoreReverseEnCandidate(normEn);
if (!(normZh in exactLookup) || candScore < reverseScores[normZh]) { exactLookup[normZh] = normEn; reverseScores[normZh] = candScore; }
}
reverseScores = null;
if (revExactOverrides && typeof revExactOverrides === 'object') {
for (var ovZh in revExactOverrides) {
if (typeof ovZh === 'string' && typeof revExactOverrides[ovZh] === 'string') {
var cleanZh = normalizeWhitespace(ovZh);
if (cleanZh) exactLookup[cleanZh] = revExactOverrides[ovZh];
}
}
}
} else {
for (var k in exactDict) if (hasOwn.call(exactDict, k)) { exactLookup[k] = exactDict[k]; translatedValues[exactDict[k]] = true; }
}
dictData = engineOptions = engOpts = data = exactDict = rawPatterns = revModule = revExactOverrides = null;
var MAX_UNIT_CACHE_SIZE = 2048, unitCache = _cnbc(MAX_UNIT_CACHE_SIZE);
function cacheAndReturn(key, value) { unitCache.set(key, value); return value; }
function applyPatterns(text) {
if (!text || patterns.length === 0) return null;
var cands = getCandidatesForText(text);
for (var ci = 0; ci < cands.length; ci++) {
var pat = cands[ci];
if (!matchesPatternAnchors(text, pat)) continue;
pat.regex.lastIndex = 0;
if (pat.regex.test(text)) {
pat.regex.lastIndex = 0;
var result = text.replace(pat.regex, pat.replacement);
if (!result) return result;
var cands2 = getCandidatesForText(result), c2Idx = 0;
while (c2Idx < cands2.length) {
var pat2 = cands2[c2Idx];
if (!matchesPatternAnchors(result, pat2)) { c2Idx++; continue; }
pat2.regex.lastIndex = 0;
if (pat2.regex.test(result)) {
pat2.regex.lastIndex = 0;
var prevCh0 = result.charAt(0), matchedOrder = pat2.order;
result = result.replace(pat2.regex, pat2.replacement);
if (!result) break;
if (result.charAt(0) !== prevCh0) {
cands2 = getCandidatesForText(result); c2Idx = 0;
while (c2Idx < cands2.length && cands2[c2Idx].order <= matchedOrder) c2Idx++;
continue;
}
}
c2Idx++;
}
return result;
}
}
return null;
}
function createEngineApi(dirName, translate, translateText, translateUnit) {
return { direction: dirName, translate: translate, translateText: translateText, translateUnit: translateUnit, exactDict: exactLookup, patterns: patterns, crossNodeRules: crossNodeRules, patternIndex: { charBuckets: charBuckets, digitBucket: digitBucket, generalBucket: generalBucket, getCandidatesForText: getCandidatesForText }, translatedValues: translatedValues, cache: unitCache, unitCache: unitCache, maxCacheSize: MAX_UNIT_CACHE_SIZE, normalizeWhitespace: normalizeWhitespace };
}
if (direction === 'reverse') {
function lookupReverseExactOrVariant(norm) {
if (norm in exactLookup) return exactLookup[norm];
if (':：….。？?!！'.indexOf(norm.charAt(norm.length - 1)) !== -1) {
var pm = norm.match(/^(.+?)([:：…\.。？\?!！]+)$/);
if (pm) {
var base = pm[1].trim(), punc = pm[2];
if (base in exactLookup) {
var baseEn = exactLookup[base], mp = mapZhTrailingPuncToEn(punc), be = baseEn.charAt(baseEn.length - 1);
return mp === '.' && (be === '.' || be === '!' || be === '?') ? baseEn : baseEn + mp;
}
if (punc === '…' && base + '...' in exactLookup) return exactLookup[base + '...'];
if (punc === '...' && base + '…' in exactLookup) return exactLookup[base + '…'];
}
}
if (norm.indexOf('+') !== -1) {
var hm = norm.match(/(\((?:Ctrl|Cmd|Alt|Shift)\+[^\s\)]+\)|\b(?:Ctrl|Cmd|Alt|Shift)\+[\w;:,\\/+\-]+)$/i);
if (hm && hm.index > 0) { var cb = norm.slice(0, hm.index).trim(); if (cb && cb in exactLookup) return exactLookup[cb] + ' ' + hm[1].trim(); }
}
return null;
}
function translateReverseUnit(rawUnit) {
if (!rawUnit || typeof rawUnit !== 'string' || rawUnit.length > 512 || !ZH_CHAR_RE.test(rawUnit)) return null;
var norm = normalizeWhitespace(rawUnit);
if (!norm || !ZH_CHAR_RE.test(norm)) return null;
if (unitCache.has(norm)) return unitCache.get(norm);
var ex = lookupReverseExactOrVariant(norm);
if (ex !== null && ex !== norm) return cacheAndReturn(norm, ex);
var ph = applyPatterns(norm);
if (ph !== null && ph !== norm) return cacheAndReturn(norm, ph);
if (norm.indexOf('。') !== -1 || norm.indexOf('！') !== -1 || norm.indexOf('？') !== -1) {
var zp = norm.split(/([。！？]\s*)/);
if (zp.length >= 3) {
var anyR = false, allR = true, out = [];
for (var z = 0; z < zp.length; z++) {
var seg = zp[z], ts = seg.trim();
if (!ts) continue;
if (/^[。！？\s]+$/.test(seg)) { out.push(mapZhTrailingPuncToEn(ts) + ' '); continue; }
var sr = lookupReverseExactOrVariant(ts) || applyPatterns(ts);
if (sr && sr !== ts) { anyR = true; out.push(sr.replace(/[.!?]+$/, '')); } else { allR = false; break; }
}
if (anyR && allR) return cacheAndReturn(norm, out.join('').trim());
}
}
return cacheAndReturn(norm, null);
}
function translateReverseText(rawStr) {
if (!rawStr || typeof rawStr !== 'string' || rawStr.length > 512 || !ZH_CHAR_RE.test(rawStr)) return null;
var parts = splitOuterWhitespace(rawStr);
if (!parts.core) return null;
var cr = translateReverseUnit(parts.core);
return cr === null || cr === parts.core ? null : parts.leading + cr + parts.trailing;
}
var revApi = createEngineApi('reverse', translateReverseText, translateReverseText, translateReverseUnit);
revApi.reverseExact = exactLookup;
return revApi;
}
function translateSingleUnit(rawStr) {
if (!rawStr || typeof rawStr !== 'string' || rawStr.length > 512) return null;
var normalized = normalizeWhitespace(rawStr);
if (!normalized) return null;
if (unitCache.has(normalized)) return unitCache.get(normalized);
if (normalized in exactLookup) return cacheAndReturn(normalized, exactLookup[normalized]);
if (!EN_ALPHA_RE.test(normalized) || translatedValues[normalized] || (ZH_CHAR_RE.test(normalized) && !/[a-zA-Z]{2,}/.test(normalized))) return cacheAndReturn(normalized, null);
var patRes = applyPatterns(normalized);
if (patRes !== null) return cacheAndReturn(normalized, patRes);
if (':：….？?!！'.indexOf(normalized.charAt(normalized.length - 1)) !== -1) {
var pm = normalized.match(/^([\w\s\-\/]+)([:：…\.？\?!！]+)$/);
if (pm && pm[1].trim() in exactLookup) return cacheAndReturn(normalized, exactLookup[pm[1].trim()] + (pm[2] === ':' ? (useCjkPunc ? '：' : ':') : pm[2]));
}
if (normalized.indexOf('+') !== -1) {
var hm = normalized.match(/(\((?:Ctrl|Cmd|Alt|Shift)\+[^\s\)]+\)|\b(?:Ctrl|Cmd|Alt|Shift)\+[\w;:,\\/+\-]+)$/i);
if (hm && hm.index > 0) {
var cb = normalized.slice(0, hm.index).trim();
if (cb && /^[\w\s\-\/]+$/.test(cb) && cb in exactLookup) return cacheAndReturn(normalized, exactLookup[cb] + ' ' + hm[1].trim());
}
}
if (normalized.indexOf('. ') !== -1 || normalized.indexOf('! ') !== -1 || normalized.indexOf('? ') !== -1 || normalized.indexOf('。') !== -1) {
var ss = normalized.split(/([.!?]\s+|[。！？]\s*)/), anyT = false, allT = true, tps = [];
for (var sIdx = 0; sIdx < ss.length; sIdx++) {
var part = ss[sIdx], tp = part.trim();
if (!tp || /^[.!?。！？\s]+$/.test(part)) { tps.push(useCjkPunc ? part.replace(/\.\s*/g, '。 ') : part); continue; }
var tr = (tp in exactLookup ? exactLookup[tp] : null) || (tp + '.' in exactLookup ? exactLookup[tp + '.'] : null) || applyPatterns(tp);
if (!tr && ':：….？?!！'.indexOf(tp.charAt(tp.length - 1)) !== -1) {
var pMatch = tp.match(/^([\w\s\-\/]+)([:：…\.？\?!！]+)$/);
if (pMatch && pMatch[1].trim() in exactLookup) tr = exactLookup[pMatch[1].trim()] + (pMatch[2] === ':' ? (useCjkPunc ? '：' : ':') : pMatch[2]);
}
if (tr) { anyT = true; tps.push(tr); } else { allT = false; break; }
}
if (anyT && allT) return cacheAndReturn(normalized, useCjkPunc ? tps.join('').replace(/([。！？])[。！？.]*\s*/g, '$1 ').trim() : tps.join('').replace(/\s+/g, ' ').trim());
}
return cacheAndReturn(normalized, null);
}
function translateForwardText(rawStr) {
if (!rawStr || typeof rawStr !== 'string' || rawStr.length > 512) return null;
var parts = splitOuterWhitespace(rawStr);
if (!parts.core) return null;
var cr = translateSingleUnit(parts.core);
return cr === null || cr === parts.core ? null : parts.leading + cr + parts.trailing;
}
return createEngineApi('forward', translateSingleUnit, translateForwardText, translateSingleUnit);
}
    return [resolveDefaultReverseModule, splitOuterWhitespace, createHostI18nEngine];
  }
  return { createHostI18nEngineMod: createHostI18nEngineMod };
});
