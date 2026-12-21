// Ch22 Visual Accents (v7)
(function (root, factory) {
const api = factory();
if (root) root.__agPrismVisualAccentsFactory = api;
if (typeof window !== 'undefined' && window && window !== root) window.__agPrismVisualAccentsFactory = api;
if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
'use strict';
const SVG_NS = 'http://www.w3.org/2000/svg', STYLE_ID = 'ag-prism-visual-accents-css', AP = 'data-ag-prism-';
const TI = 'data-testid', DU = 'duotone', CL = 'classic', R = 'html[data-ag-cs-style]', TL = '[data-ag-cs-theme="light"]';
const ATTR_BUBBLE = AP + 'bubble-style', ATTR_PERM_TONE = AP + 'perm-tone', ATTR_PRESET = AP + 'perm-preset';
const ATTR_VA_SELECTED = AP + 'va-selected', ATTR_ORIG_SVG = AP + 'va-orig-svg', ATTR_OWNED_ICON = AP + 'va-icon';
const VALID_BUBBLE_STYLES = Object.freeze([CL, 'prism', 'aura']);
const VALID_PERM_TONES = Object.freeze(['off', DU]);
const PERM_PRESETS = Object.freeze(['request_review', 'default', 'auto', 'turbo', 'globe']);
const DT = (s) => `[${TI}="${s}"]`;
// host permission selectors
const SEL_TRIGGER = DT('permissions-selector-trigger'), SEL_MENU = DT('permissions-menu');
const SEL_PRESET_OPT = `[${TI}^="permissions-preset-option-"]`, SEL_GLOBAL_OPT = `${DT('permissions-use-global-settings')},${DT('permissions-global-settings-option')}`;
const SF_SHIELD_PATH = 'M12 2.25 C12.35 2.25 12.68 2.34 13.02 2.48 L18.88 4.82 C19.48 5.06 19.85 5.62 19.85 6.26 V11.2 C19.85 16.05 16.72 19.85 12.56 21.56 C12.2 21.71 11.8 21.71 11.44 21.56 C7.28 19.85 4.15 16.05 4.15 11.2 V6.26 C4.15 5.62 4.52 5.06 5.12 4.82 L10.98 2.48 C11.32 2.34 11.65 2.25 12 2.25 Z';
const SF_REVIEW_CUT = 'M8.65 12.05 L10.95 14.35 L15.65 9.35';
const SF_DEFAULT_CUT = 'M12 8.25 V14.85 M8.7 11.55 H15.3';
const SF_AUTO_MAIN = 'M9.8 3.9 C10.12 3.9 10.35 4.12 10.45 4.52 C10.75 8.85 12.83 10.93 17.16 11.23 C17.56 11.33 17.78 11.56 17.78 11.88 C17.78 12.2 17.56 12.43 17.16 12.53 C12.83 12.83 10.75 14.91 10.45 19.24 C10.35 19.64 10.12 19.86 9.8 19.86 C9.48 19.86 9.25 19.64 9.15 19.24 C8.85 14.91 6.77 12.83 2.44 12.53 C2.04 12.43 1.82 12.2 1.82 11.88 C1.82 11.56 2.04 11.33 2.44 11.23 C6.77 10.93 8.85 8.85 9.15 4.52 C9.25 4.12 9.48 3.9 9.8 3.9 Z';
const SF_AUTO_MINI = 'M18.6 1.95 C18.88 1.95 19.04 2.18 19.14 2.58 C19.42 3.82 20.18 4.58 21.42 4.86 C21.82 4.96 22.05 5.12 22.05 5.4 C22.05 5.68 21.82 5.84 21.42 5.94 C20.18 6.22 19.42 6.98 19.14 8.22 C19.04 8.62 18.88 8.85 18.6 8.85 C18.32 8.85 18.16 8.62 18.06 8.22 C17.78 6.98 17.02 6.22 15.78 5.94 C15.38 5.84 15.15 5.68 15.15 5.4 C15.15 5.12 15.38 4.96 15.78 4.86 C17.02 4.58 17.78 3.82 18.06 2.58 C18.16 2.18 18.32 1.95 18.6 1.95 Z';
const SF_TURBO_BOLT = 'M13.38 2.68 L5.22 11.92 Q4.56 12.7 5.66 12.8 L11.18 13.25 L10.08 21.12 Q9.94 22.1 10.62 21.32 L18.78 12.08 Q19.44 11.3 18.34 11.2 L12.82 10.75 L13.92 2.88 Q14.06 1.9 13.38 2.68 Z';
// 9-locale preset labels
const TEXT_PRESET_RULES = [
['request_review', /(?:request\s*review|ask\s*before|review\s*required|(?:^|[\s\-_/·:])review(?:$|[\s\-_/·:])|请求审查|請求審查|审查|審查|レビュー|검토\s*요청|검토|solicitar\s*revisi[oó]n|revisi[oó]n|demander\s*(?:une\s*)?r[eé]vision|r[eé]vision|überprüfung|ueberpruefung|prüfen|pruefen|inceleme\s*iste|inceleme|onay\s*iste)/i],
['turbo', /(?:^|[\s\-_/·:])(?:turbo|极速|極速|ターボ|터보|h[ıi]zl[ıi])(?:$|[\s\-_/·:])|(?:turbo|极速|極速|ターボ|터보)/i],
['auto', /(?:^|[\s\-_/·:])(?:auto|autonomous|自动|自動|オート|자동|autom[aá]tico|automatique|automatisch|otomatik)(?:$|[\s\-_/·:])|(?:自动|自動|オート|자동)/i],
['default', /(?:^|[\s\-_/·:])(?:default|standard|默认|預設|デフォルト|기본|predeterminado|par\s*d[eé]faut|varsay[ıi]lan)(?:$|[\s\-_/·:])|(?:默认|預設|デフォルト|기본)/i],
['globe', /(?:global\s*settings?|全局|全域|グローバル|전역|configuraci[oó]n\s*global|param[eè]tres\s*globaux|globale\s*einstellungen|genel\s*ayarlar)/i],
];
const DF_KEYS = ['review', 'default', 'auto', 'turbo'];
const IN0 = 'inset 0 1px 0 #';
const THEME_TOKENS = [
['', 0, 'FFFFFF08 FFFFFF0E FFFFFF08 FFFFFF11 E8ECF4E0 FFFFFF0E FFFFFF13',
['121318 0F1015 56% 0E0F13', 'DCE8FA1D D2E0F80B 22% D2E0F805 58% D2E0F803', `${IN0}FFFFFF0B,0 6px 18px -12px #000000B8`, '#C4DEFF6B 0%,#8EBCF62E 12%,#DCE6F813 36%,#DCE6F808 70%,#E8B88624 90%,#F4CA9842 100%', '#D6E6FF0C 0%,#9AC2F805 26%,transparent 56%,#EEBA8405 100%', `${IN0}E0EEFF1F,inset 0 -1px 0 #F0C08A0B`, '72A6F611 E0A06C0D 12141BE6 0E0F14C7', '7CB2FF13 EAAA720F FFFFFF06'],
['909CA8 687482 90AEC8 5E7FA4 8FC4F0 4B8FD2 4A9AE62B 4A9AE60A 4E9EE638', '959BA6 6B727F A8B0BE 737E90 C2CCD9 7B8BA3 B0C2DC26 B0C2DC09 9FB2CE33', '9F9A8E 766F61 B9A886 917449 DFBC78 B87B28 D692362B D692360A D6923638', 'A19391 7A6664 BA9086 945B57 DE8B78 BC4B45 CE4E482C CE4E480A CE4E483B'], '9BA3AF 6D7482'],
['[data-ag-cs-palette="warm"]:not(' + TL + ')', 0, 'F5EFE609 F5EFE60F F5EFE608 F5EFE612 EDE6DAE0 F5EFE60E F5EFE614',
['1A1816 171614 58% 161513', 'F8ECDA1D F2E4D00B 22% F2E4D005 58% F2E4D003', `${IN0}FFF6E80C,0 6px 18px -12px #000000B8`, '#F8E8D261 0%,#E4AE8430 12%,#F5E8D612 36%,#F5E8D608 70%,#E2926629 90%,#F0A87847 100%', '#FFF0DC0B 0%,#E0986C05 26%,transparent 56%,#D9775706 100%', `${IN0}FFF4E21F,inset 0 -1px 0 #E898680D`, 'D4C6B210 DB805611 1B1916E6 161513C7', 'E2D4BE11 E68C5E12 FFF6E806'],
['9AA2A0 707978 9AB0B4 66868F 9AC2CC 5896AA 5CA4B829 5CA4B80A 5CA4B836', 'A09A90 777066 B4ACA0 82786B CFC6B8 8F8373 C4B6A024 C4B6A009 B4A69030', 'A59C8B 7D715E BCA882 947347 DCBA74 B47626 D28E3429 D28E340A D28E3436', 'A5948E 7D6761 BB9082 945B51 DA8972 B44B3C CA52402B CA52400A CA524038'], 'A8A096 787066'],
[TL, 1, '0F172A08 0F172A0C 0F172A09 FFFFFF99 1E293BD9 0F172A0D 0F172A14',
['FFFFFF FAFBFD 60% F7F9FD', '1E3A8A1F 0F172A0E 28% 0F172A08 72% 0F172A06', `${IN0}FFFFFF,0 4px 14px -10px #1E3A8A14`, '#2563EB5C 0%,#6366F126 14%,#0F172A0F 42%,#0F172A09 72%,#D9770626 90%,#E0823442 100%', '#3B82F608 0%,transparent 52%,#D9770605 100%', `${IN0}FFFFFF,0 8px 20px -12px #2563EB1F`, '3B82F616 D98C4811 FFFFFFE0 F6FAFFAD', '3B82F611 D98C480E FFFFFF38'],
['5C6D82 445468 4B78A6 355682 3088E0 1D58B0 2580EB1E 2580EB08', '626F80 485465 5F7186 3C4C60 5C7390 2C415C 3A52721A 3A527207', '6F6A5D 544E40 977642 70502A D88A18 9E520A D686141E D6861408', '726262 584648 985A54 74383B D64E3E A22228 D64C3C1C D64C3C08'], '5C6B80 39485B'],
[TL + ':is([data-ag-cs-palette="warm"],[data-ag-cs-palette="obsidian"][data-ag-cs-light-preset="alabaster"])', 1, '2A201409 2A20140D 2A201409 FFFDF8A6 2D251ED9 2A20140D 2A201415',
['FFFDF9 FBF8F1 60% F8F5EC', '44342021 2A20140F 28% 2A201408 72% 2A201406', `${IN0}FFFFFF,0 4px 14px -10px #44342014`, '#40668A52 0%,#907A6224 14%,#2A20140F 42%,#2A201409 72%,#C2593429 90%,#C2593447 100%', '#40668A07 0%,transparent 52%,#C2593406 100%', `${IN0}FFFFFF,0 8px 20px -12px #84442A1F`, '54769812 C4623A15 FFFDF8E0 F9F5ECAD', '5476980F C4623A11 FFFDF838'],
['606B74 48545D 4F738B 385268 3480AE 1F5078 2E79A81C 2E79A808', '6D655B 504940 6B6257 484037 6A5F52 3D352B 6054461A 60544607', '746A59 594E3E 967241 6E4E2B CC7E1C 924D0C C87A181C C87A1808', '76635D 5B4641 965A4F 723A33 CA4E38 96261E C84B361C C84B3608'], '6B6257 453D36'],
['[data-ag-cs-accent="mono"][data-ag-cs-accent="mono"]:not(' + TL + ')', 0, 'FFFFFF08 FFFFFF0D FFFFFF07 FFFFFF11 E6EAF2E0 FFFFFF0E FFFFFF13',
['121316 0F1013 58% 0E0F12', 'EBEEF51C DCE0E80A 22% DCE0E805 58% DCE0E803', '', '#F4F6FA61 0%,#D2D8E226 14%,#FFFFFF11 40%,#FFFFFF06 74%,#E2E6EE2E 100%', '#F5F7FC0B 0%,transparent 56%,#DCE0E805 100%', `${IN0}FFFFFF1C`, 'E8ECF40E BEC4D00B 141519E6 0F1013C7', 'F0F4FA10 D0D6E00C FFFFFF05'],
['9096A0 676D78 ABB1BC 747C8A C4CAD4 7E8795 C8CED824 C8CED809 B8C0CE30', '8C929C 636974 A6ACB6 6F7785 BEC4CE 78808E C0C6D022 C0C6D008 B0B8C62E', '949AA4 6B717C B0B6C0 79818F CAD0DA 848D9B CED4DE25 CED4DE09 BEC6D433', '989EA8 6F7580 B5BBC6 7E8694 D0D6E0 8A93A1 D2D8E226 D2D8E209 C4CCD836'], 'A2A8B2 707682'],
['[data-ag-cs-accent="mono"][data-ag-cs-accent="mono"]' + TL, 1, '0F172A08 0F172A0B 0F172A08 FFFFFF99 1E293BD9 0F172A0D 0F172A14',
['FFFFFF FAFBFD 60% F6F7FA', '0F172A1F 0F172A0D 28% 0F172A08 72% 0F172A05', '', '#0F172A47 0%,#4755691F 16%,#0F172A0E 44%,#0F172A08 76%,#0F172A38 100%', '#0F172A07 0%,transparent 56%,#0F172A05 100%', `${IN0}FFFFFF,0 8px 18px -12px #0F172A1F`, '1E293B0E 4755690C FFFFFFE0 F6F8FBAD', '1E293B0D 4755690B FFFFFF38'],
['646C78 49515C 5A626E 343C46 525A66 222832 1E293B1A 1E293B07', '6A727E 4E5662 646C78 3E4650 5E6672 2D343E 1E293B17 1E293B06', '5E6672 444C58 515965 2B323C 464E5A 181E27 1E293B1C 1E293B07', '565E6A 3C4450 464E5A 222832 38404C 10151D 0F172A1E 0F172A08'], '606874 363C46'],
];
const ACCENT_TONES = [
['cobalt', 0, '93C5FD24 60A5FA0E 60A5FA06 3B82F604', '93C5FD70 669DF638 60A5FA16 3B82F60A 5CC6FC2E 93C5FD4A', '93C5FD0E 669DF606 5CC6FC06', '669DF616 5CC6FC10 12141BE6 0E0F14C7', '7CB2FF18 5CC6FC12 E0EEFF06'],
['cobalt', 1, '2563EB26 1D4ED810 1D4ED809 1D4ED806', '2563EB66 3B82F630 2563EB14 0F172A09 0284C72B 2563EB4A', '2563EB0A 0284C706', '2563EB18 3B82F612 FFFFFFE0 F5F9FFAD', '2563EB14 0284C70F FFFFFF38'],
['iris', 0, 'DDD6FE24 A78BFA0E A78BFA06 8B5CF604', 'DDD6FE70 A58AF838 A78BFA16 8B5CF60A C084FC2E DDD6FE4A', 'DDD6FE0E A58AF806 C084FC06', 'A58AF816 C084FC10 14121BE6 0F0E14C7', 'BBA6FF18 C4B5FD12 F0EAFF06'],
['iris', 1, '7C3AED26 6D28D910 6D28D909 6D28D906', '7C3AED66 8B5CF630 7C3AED14 0F172A09 9333EA2B 7C3AED4A', '7C3AED0A 9333EA06', '7C3AED18 8B5CF612 FFFFFFE0 F8F5FFAD', '7C3AED14 9333EA0F FFFFFF38'],
['amber', 0, 'FDE68A24 FBBF240E F59E0B06 EA580C04', 'FDE68A6E F2B84B38 FBBF2416 F59E0B0A EA580C2E F6CB754A', 'FDE68A0E F2B84B06 F59E0B06', 'F2B84B16 EA580C10 1A1611E6 14120EC7', 'F6CB7518 F59E0B12 FFF6E006'],
['amber', 1, 'D9770626 B4530910 B4530909 B4530906', 'D9770666 F59E0B30 D9770614 2A201409 EA580C2B D977064A', 'D977060A EA580C06', 'D9770618 F59E0B12 FFFFFFE0 FFFBF2AD', 'D9770614 EA580C0F FFFFFF38'],
];
const ROOT_ATTR_FILTER = ['theme', 'accent', 'palette', 'light-preset'].map((k) => 'data-ag-cs-' + k);
const PRESET_MAP = { request_review: 'request_review', requestreview: 'request_review', review: 'request_review', ask: 'request_review', manual: 'request_review', default: 'default', balanced: 'default', standard: 'default', auto: 'auto', autonomous: 'auto', agent_decides: 'auto', turbo: 'turbo', fast: 'turbo', full_auto: 'turbo', globe: 'globe', global: 'globe', global_settings: 'globe' };
const FK_O=['preset','permissionPreset','value','mode','id'],FK_T=['selectedPreset','currentPreset',...FK_O];
let svgUidSeq = 0, cachedFiberKey = '';
const isFn = (x) => typeof x === 'function', isStr = (x) => typeof x === 'string';
const ga = (n, k) => (n && isFn(n.getAttribute) ? n.getAttribute(k) : null);
const sa = (n, k, v) => { if (n && isFn(n.setAttribute)) try { n.setAttribute(k, v); } catch {} };
const ra = (n, k) => { if (n && isFn(n.removeAttribute)) try { n.removeAttribute(k); } catch {} };
const qs = (n, s) => { try { return n?.querySelector?.(s) || null; } catch { return null; } };
const qsa = (n, s) => { try { return Array.from(n?.querySelectorAll?.(s) || []); } catch { return []; } };
const normalizeBubbleStyle = (raw) => { const v = isStr(raw) ? raw.trim().toLowerCase() : ''; return v === 'prism' || v === 'aura' ? v : CL; };
const normalizePermTone = (raw) => (isStr(raw) && raw.trim().toLowerCase() === DU ? DU : 'off');
const normalizePresetId = (raw) => (isStr(raw) ? PRESET_MAP[raw.trim().replace(/\u0130/g, 'i').toLowerCase().replace(/[\s-]+/g, '_')] || '' : '');
function detectPresetFromTestId(tid) {
if (!isStr(tid) || !tid) return '';
const low = tid.trim().toLowerCase();
if (low === 'permissions-use-global-settings' || low === 'permissions-global-settings-option' || low.includes('global-settings')) return 'globe';
const pre = 'permissions-preset-option-';
if (!low.startsWith(pre)) return '';
const t = low.slice(pre.length);
return normalizePresetId(t) || (t.includes('review') ? 'request_review' : t.includes('turbo') ? 'turbo' : t.includes('auto') ? 'auto' : t.includes('default') ? 'default' : '');
}
function detectPresetFromText(text) {
if (!isStr(text)) return '';
const c = text.trim().replace(/\u0130/g, 'i').toLowerCase();
if (!c) return '';
for (const [preset, re] of TEXT_PRESET_RULES) if (re.test(c)) return preset;
return '';
}
// cached Fiber reader
function readReactFiber(el) {
if (!el || typeof el !== 'object') return null;
if (cachedFiberKey && el[cachedFiberKey]) return el[cachedFiberKey];
let ks = null;
try { ks = Object.keys(el); } catch { return null; }
for (const k of ks) if (k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')) return el[cachedFiberKey = k];
return null;
}
function detectPresetFromFiber(el, isTrig) {
try {
const ks=isTrig?FK_T:FK_O,maxD=isTrig?8:6;
for(let d=0,f=readReactFiber(el);d<maxD&&f;d++,f=f.return){
const p=f.memoizedProps;
if(!isTrig&&d>0&&((p&&p[TI]==='permissions-menu')||ga(f.stateNode,TI)==='permissions-menu'))break;
if(!p||typeof p!=='object')continue;
for(const k of ks){const h=isStr(p[k])?normalizePresetId(p[k]):'';if(h)return h;}
}
}catch{}
return '';
}
function isPermOptSel(el){
if(!el)return!1;
if(ga(el,'data-ag-perm-selected')==='1'||['aria-checked','aria-selected','data-selected'].some(k=>ga(el,k)==='true'))return!0;
try{for(let d=0,f=readReactFiber(el);d<8&&f;d++,f=f.return)if(f.memoizedProps&&typeof f.memoizedProps.selected==='boolean')return f.memoizedProps.selected;}catch{}
return!1;
}
const trimText=n=>isStr(n?.textContent)?n.textContent.trim():'';
function extractPrimaryLabelText(el,isTrig){
if(!el)return'';
try{
if(isTrig){const t=trimText(qs(el,'span'));if(t)return t;}
else{const t=trimText(qs(el,`[${TI}$="-title"],[${TI}$="-label"],strong,span`));if(t&&detectPresetFromText(t))return t;}
const aria=ga(el,'aria-label')||ga(el,'title')||'';
if(aria&&detectPresetFromText(aria))return aria;
const raw=trimText(el);
return raw?raw.split(/[\r\n]+/)[0].trim()||raw:'';
}catch{return'';}
}
function detectPresetFromElement(el, isTrig) {
if (!el) return '';
const t = Boolean(isTrig);
return detectPresetFromTestId(ga(el, TI) || '') || detectPresetFromFiber(el, t) || detectPresetFromText(extractPrimaryLabelText(el, t)) || '';
}
function makeSvgNode(doc, tag, attrs, kids) {
const el = doc.createElementNS(SVG_NS, tag);
if (attrs) for (const k of Object.keys(attrs)) el.setAttribute(k, String(attrs[k]));
if (Array.isArray(kids)) for (let i = 0; i < kids.length; i++) if (kids[i]) el.appendChild(kids[i]);
return el;
}
function createDuotonePermSvg(doc, kind, size) {
const uid = `agp-sf-${++svgUidSeq}`, key = kind === 'request_review' || kind === 'default' || kind === 'auto' || kind === 'turbo' ? kind : 'globe';
const gRef = `url(#${uid}-g)`, mk = (t, a, c) => makeSvgNode(doc, t, a, c);
const defs = [mk('linearGradient', { id: `${uid}-g`, gradientUnits: 'userSpaceOnUse', x1: 4, y1: 2, x2: 20, y2: 22 }, [mk('stop', { offset: '0%', class: 'ag-prism-va-stop-a' }), mk('stop', { offset: '100%', class: 'ag-prism-va-stop-b' })])];
let sh;
if (key === 'request_review' || key === 'default') {
defs.push(mk('mask', { id: `${uid}-m`, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 24, height: 24 }, [
mk('rect', { x: 0, y: 0, width: 24, height: 24, fill: 'white' }),
mk('path', { d: key === 'request_review' ? SF_REVIEW_CUT : SF_DEFAULT_CUT, fill: 'none', stroke: 'black', 'stroke-width': 2.25, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
]));
sh = [mk('path', { d: SF_SHIELD_PATH, fill: gRef, mask: `url(#${uid}-m)` })];
} else if (key === 'auto') {
sh = [mk('path', { d: SF_AUTO_MAIN, fill: gRef }), mk('path', { d: SF_AUTO_MINI, fill: gRef, opacity: 0.72 })];
} else if (key === 'turbo') {
sh = [mk('path', { d: SF_TURBO_BOLT, fill: gRef })];
} else {
const st = { fill: 'none', stroke: gRef, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
sh = [mk('circle', { ...st, cx: 12, cy: 12, r: 8.7, 'stroke-width': 1.65 }), mk('ellipse', { ...st, cx: 12, cy: 12, rx: 3.8, ry: 8.5, 'stroke-width': 1.45 }), mk('path', { ...st, d: 'M3.7 9.2 H20.3 M3.7 14.8 H20.3', 'stroke-width': 1.4 })];
}
return mk('svg', { class: 'ag-prism-va-svg', [ATTR_OWNED_ICON]: 1, 'data-kind': key, width: size || 16, height: size || 16, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' }, [mk('defs', null, defs), ...sh]);
}

const lowStr = (x) => (isStr(x) ? x.trim().toLowerCase() : '');
function buildVisualAccentsCss(opts = null) {
let active = null;
if (opts && typeof opts === 'object') {
const isLight = lowStr(opts.theme) === 'light', pal = lowStr(opts.palette) || 'obsidian';
const isWarm = pal === 'warm' || pal === 'claude' || (isLight && pal !== 'host' && lowStr(opts.lightPreset) === 'alabaster');
const acRaw = lowStr(opts.accent), accent = /^(?:cobalt|iris|amber|mono)$/.test(acRaw) ? acRaw : 'follow';
const baseIdx=isLight?(isWarm?3:2):(isWarm?1:0);
active={isLight,isWarmL:isLight&&isWarm,accent,baseIdx,themeIdx:accent==='mono'?(isLight?5:4):baseIdx,bubbleStyle:opts.bubbleStyle==null?CL:normalizeBubbleStyle(opts.bubbleStyle),permTone:opts.permTone==null?'off':normalizePermTone(opts.permTone)};
}
const P = '--ag-prism-va-', I = '!important', T = 'transparent', CB = 'cubic-bezier(.22,1,.36,1)', EASE = `240ms ${CB}`, PEASE = `220ms ${CB}`, CSA = 'var(--ag-cs-accent)';
const BS = 'box-shadow:', BG = 'background:', BI = 'background-image:', BC = 'border-color:', TR = 'transition:', IS = 'inset 0 1px 0 ', LG = 'linear-gradient(', RG = 'radial-gradient(';
const v = (k, fb) => `var(${P}${k}${fb ? ',' + fb : ''})`, hx = (s) => (s && s !== '-' ? '#' + s : ''), gVar = (a, b) => `${P}ga:${a};${P}gb:${b}`;
const cm = (p, b) => `color-mix(in srgb,${CSA} ${p},${b || T})`, cmP = (p) => `color-mix(in srgb,var(--ag-cs-accent,var(--primary,#669DF6)) ${p},${T})`;
const spotGr = (c6, c7) => `${RG}48px 38px at 22px 50%,${c6} 0%,${c7} 55%,${T} 100%)`;
const rules = [], push = (sel, body) => rules.push(`${sel}{${body}}`), pushRoot = (sel, body) => push(`${R} ${sel}`, body);
const emitPrism = !active || active.bubbleStyle === 'prism', emitAura = !active || active.bubbleStyle === 'aura', emitBub = emitPrism || emitAura;
const emitDuo = !active || active.permTone === DU, emitAccRun = !active || (active.accent !== 'follow' && active.accent !== 'mono');
const auraGr = (p1, c1, p2, c2, s2, c3, c4) => `${RG}${p1},${hx(c1)} 0%,${T} ${s2}%),${RG}${p2},${hx(c2)} 0%,${T} 66%),${LG}180deg,${hx(c3)} 0%,${c4})`;
const bubAccentVars = (peS, hr, hs, afS, ahS) => {
const pe = peS.split(' '), af = afS.split(' '), ah = ahS.split(' '), out = [];
if (emitPrism) out.push(`${P}prism-edge:${LG}180deg,${hx(pe[0])} 0%,${hx(pe[1])} ${pe[2]},${hx(pe[3])} ${pe[4]},${hx(pe[5])} 100%)`, `${P}prism-hrim:${LG}142deg,${hr})`, `${P}prism-hsheen:${LG}150deg,${hs})`);
if (emitAura) out.push(`${P}aura-fill:${auraGr('88% 140% at 10% 6%', af[0], '86% 136% at 92% 96%', af[1], 64, af[2], `${hx(af[3])} 100%`)}`, `${P}aura-hfill:${auraGr('92% 144% at 12% 4%', ah[0], '88% 140% at 90% 96%', ah[1], 66, ah[2], `${T} 65%`)}`);
return out;
};
const tRow = active ? THEME_TOKENS[active.themeIdx] : null;
for (const [selS, light, surf, b, df, globe] of (tRow ? [tRow] : THEME_TOKENS)) {
const pf = b[0].split(' '), d = [];
const prismSh=b[2]||(active?THEME_TOKENS[active.baseIdx][3][2]:'');
if (emitPrism) { d.push(`${P}prism-fill:${LG}180deg,${hx(pf[0])} 0%,${hx(pf[1])} ${pf[2]},${hx(pf[3])} 100%)`, `${P}prism-hsh:${b[5]}`); if(prismSh)d.push(`${P}prism-sh:${prismSh}`); }
if (emitBub && !(active && emitAccRun)) d.push(...bubAccentVars(b[1], b[3], b[4], b[6], b[7]));
const sf = surf.split(' ').map(hx);
d.push(`${P}rhov:${sf[0]}`, `${P}rtop:${sf[3]}`, `${P}twbd:${sf[6]}`);
if (!active || emitDuo) d.push(`${P}rsel:${LG}180deg,${sf[1]} 0%,${sf[2]} 100%)`, `${P}chk:${sf[4]}`, `${P}twbg:${sf[5]}`);
if (emitDuo && !active) {
for (let i = 0; i < DF_KEYS.length; i++) {
const k = DF_KEYS[i], r = df[i].split(' ').map(hx), dp = `${P}df-${k}-`;
d.push(`${dp}da:${r[0]}`, `${dp}db:${r[1]}`, `${dp}ha:${r[2]}`, `${dp}hb:${r[3]}`, `${dp}wa:${r[4]}`, `${dp}wb:${r[5]}`, `${dp}spot:${spotGr(r[6],r[7])}`, `${dp}wglow:${!light && r[8] ? `drop-shadow(0 0 2.2px ${r[8]})` : 'none'}`);
}
const g = globe.split(' ').map(hx);
d.push(`${P}df-globe-a:${g[0]}`, `${P}df-globe-b:${g[1]}`);
}
push(R + selS, d.join(';'));
}
if (!active || (emitAccRun && emitBub)) {
for (const [tone, light, peS, hrS, hsS, af, ah] of ACCENT_TONES) {
if (active && (tone !== active.accent || light !== (active.isLight ? 1 : 0))) continue;
const pe = peS.split(' '), hr = hrS.split(' '), hs = hsS.split(' ');
push(`${R}[data-ag-cs-accent="${tone}"]${light ? TL : `:not(${TL})`}`, bubAccentVars(
`${pe[0]} ${pe[1]}${light ? ' 28% ' : ' 22% '}${pe[2]}${light ? ' 72% ' : ' 58% '}${pe[3]}`,
`#${hr[0]} 0%,#${hr[1]} 14%,#${hr[2]}${light ? ' 42%,#' : ' 38%,#'}${hr[3]} 72%,#${hr[4]} 90%,#${hr[5]} 100%`,
light ? `#${hs[0]} 0%,${T} 52%,#${hs[1]} 100%` : `#${hs[0]} 0%,#${hs[1]} 28%,${T} 58%,#${hs[2]} 100%`, af, ah
).join(';'));
}
}
const bub = `:is(${DT('user-message-bubble')},.agy-user-bubble)`, pBub = `${R}[${ATTR_BUBBLE}="prism"]:not(#_) ${bub}`, aBub = `${R}[${ATTR_BUBBLE}="aura"]:not(#_) ${bub}`;
const duo = `${R}[${ATTR_PERM_TONE}="${DU}"]`, dHi = `${duo}:not(#_)`, trig = `${SEL_TRIGGER}[${ATTR_PRESET}]`, opt = `${SEL_MENU} ${SEL_PRESET_OPT}[${ATTR_PRESET}]`;
const selList = `[data-ag-perm-selected="1"],[${ATTR_VA_SELECTED}="1"],[aria-checked="true"],[aria-selected="true"],[data-selected="true"]`;
const selM = `:is(${selList})`, uHov = `:is(:hover,[data-highlighted]):not(${selList.replace(/,/g, '):not(')})`;
const tAwake = ':not(:disabled,[aria-disabled="true"],[data-disabled=""],[data-disabled="true"]):is(:hover,[aria-expanded="true"])';
const relIso = `position:relative${I};isolation:isolate${I}`, absBase = 'content:"";position:absolute;border-radius:inherit;pointer-events:none;', absCov = `${absBase}inset:0;`;
if (emitPrism) {
const m0 = `${LG}#000 0 0)`;
push(pBub, `${relIso};background-color:${T}${I};${BC}${T}${I};${BI}${v('prism-fill')},${v('prism-edge')}${I};background-origin:padding-box,border-box${I};background-clip:padding-box,border-box${I};${BS}${v('prism-sh')}${I}`);
push(`${pBub}::before`, `${absBase}inset:-1px;padding:1px;z-index:2;${BG}${v('prism-hrim')};-webkit-mask:${m0} content-box,${m0};-webkit-mask-composite:xor;mask:${m0} content-box exclude,${m0};opacity:0;${TR}opacity ${EASE}`);
push(`${pBub}::after`, `${absCov}z-index:1;${BG}${v('prism-hsheen')};${BS}${v('prism-hsh')};opacity:0;${TR}opacity ${EASE}`);
push(`${pBub}:hover::before,${pBub}:hover::after`, 'opacity:1');
}
if (emitAura) {
push(aBub, `${relIso};background-color:${T}${I};${BI}${v('aura-fill')}${I};${BC}${T}${I};${BS}none${I}`);
push(`${aBub}::after`, `${absCov}z-index:1;${BG}${v('aura-hfill')};opacity:0;${TR}opacity ${EASE}`);
push(`${aBub}:hover::after`, 'opacity:1');
}
if (emitDuo) {
const gHx = tRow ? tRow[5].split(' ').map(hx) : [], dOpt = `${dHi} ${opt}`;
push(`${duo} [${ATTR_ORIG_SVG}="1"]`, `display:none${I}`);
push(`${dHi} .ag-prism-va-svg`, `display:inline-block${I};flex-shrink:0${I};overflow:visible${I};opacity:1${I};vertical-align:middle${I};pointer-events:none${I};filter:none;${TR}filter ${PEASE}`);
push(`${duo} .ag-prism-va-stop-a`, `stop-color:${v('ga')}`);
push(`${duo} .ag-prism-va-stop-b`, `stop-color:${v('gb')}`);
push(`${duo} .ag-prism-va-svg[data-kind="globe"]`, `${gVar(active ? gHx[0] : v('df-globe-a'), active ? gHx[1] : v('df-globe-b'))};filter:none`);
push(`${dHi} ${trig}`, relIso);
push(`${dHi} ${trig}${tAwake}`, `${BG}${v('twbg')}${I};${BC}${v('twbd')}${I};${BS}none${I}`);
push(dOpt, `${relIso};${BG}${T}${I};border:0${I};${BS}none${I}`);
push(`${dOpt}::before`, `display:none${I}`);
push(`${dOpt}::after`, `${absCov}z-index:-1;${BG}${v('rhov')};${BS}none;opacity:0;${TR}opacity ${PEASE}`);
push(`${dOpt}${uHov}::after`, 'opacity:1');
push(`${dOpt}${selM}::after`, `${BG}${v('spot', 'none')},${v('rsel')};${BS}${IS}${v('rtop')};opacity:1`);
push(`${dOpt}${selM} svg:is(.lucide-check,[${TI}*="check"])`, `color:${v('chk')}${I}`);
const dfPairs = DF_KEYS.map((k, i) => [k, k === 'review' ? 'request_review' : k, tRow ? tRow[4][i].split(' ').map(hx) : []]);
if (!active) {
for (const [k, pr] of dfPairs) {
const kp = `df-${k}-`, svgSel = ` .ag-prism-va-svg[data-kind="${pr}"]`;
const optP = `${SEL_MENU} ${SEL_PRESET_OPT}[${ATTR_PRESET}="${pr}"]`, trigP = `${SEL_TRIGGER}[${ATTR_PRESET}="${pr}"]`;
push(`${duo}${svgSel}`, `${gVar(v(kp + 'da'), v(kp + 'db'))};filter:none`);
push(`${duo} ${optP}`, `${P}spot:${v(kp + 'spot')}`);
push(`${dHi} ${optP}${uHov}${svgSel}`, `${gVar(v(kp + 'ha'), v(kp + 'hb'))};filter:none`);
push(`${dHi} ${optP}${selM}${svgSel},${dHi} ${trigP}${tAwake}${svgSel}`, `${gVar(v(kp + 'wa'), v(kp + 'wb'))};filter:${v(kp + 'wglow')}`);
}
} else {
const gSvg = `& .ag-prism-va-svg{filter:${v('wg', 'none')}}`;
push(dHi, dfPairs.map(([, pr, r]) => `& [${ATTR_PRESET}="${pr}"]{${gVar(r[0], r[1])};${P}ha:${r[2]};${P}hb:${r[3]};${P}wa:${r[4]};${P}wb:${r[5]};${P}spot:${spotGr(r[6],r[7])};${P}wg:${!tRow[1] && r[8] ? `drop-shadow(0 0 2.2px ${r[8]})` : 'none'}}`).join('')
+ `& ${opt}{&${uHov}{${gVar(v('ha'), v('hb'))}}&${selM}{${gVar(v('wa'), v('wb'))};${gSvg}}}& ${trig}${tAwake}{${gVar(v('wa'), v('wb'))};${gSvg}}`);
}
}
const AC_F=':not([data-ag-cs-accent="follow"])',acc='[data-ag-cs-accent]'+AC_F,accRun=`${R}[data-ag-cs-accent${active?`="${active.accent}"`:''}]${AC_F}:not([data-ag-cs-accent="mono"])`;
const warmLightAcc = active ? accRun : `${R}${TL}:is([data-ag-cs-palette="warm"],[data-ag-cs-light-preset="alabaster"])${acc}`;
const runRow = `:is(${DT('conversation-row-sidebar')},.agy-sidebar-row)[data-ag-cs-row-running="1"]`, spRun = DT('status-loading-spinner');
const gRun = '.ag-cs-sidebar-glide-pill[data-ag-cs-glide-running="1"]', gFrom = '.ag-cs-sidebar-glide-pill[data-ag-cs-glide-from-running="1"]';
const wash = (a, b, s) => `${LG}90deg,${cm(a)},${cm(b)} ${s},${T})`, ring = (a, hi, deg) => `conic-gradient(${cm(a)},${CSA} 160deg,${hi} ${deg},${cm(a)})`, RK = `${P}run-`;
if (emitAccRun) {
const pushTone = (sel, ro, bA, bM, bB, wA, wB, wS, rA, rHi, rDeg, stC, sg, withRing) => {
const items = [`${RK}ro:${ro}`, `${RK}bar:${LG}180deg,${bA},${bM ? `${CSA} ${bM},` : ''}${bB})`, `${RK}wash:${wash(wA, wB, wS)}`];
if (withRing) items.push(`${RK}ring:${ring(rA, rHi, rDeg)}`, `${RK}star:${stC}`, `${RK}sglow:0 0 ${sg}`);
push(sel, items.join(';'));
};
if (!active || !active.isLight) pushTone(accRun, `0 0 7px ${cm('44%')}`, cm('62%', '#FFF'), '', CSA, '13%', '5%', '55%', '38%', cm('68%', '#FFF'), '270deg', cm('34%', '#FFF'), `5px ${cm('78%')}`, 1);
if (!active || active.isLight) {
const rHiL = cm('80%', '#0F172A'), pushLightTone = (sel, ink, bg, gloP, wA, wB, wS, withRing) => pushTone(sel, `0 1px 3px #${ink}1A,0 0 8px ${cm(gloP)}`, cm('82%', bg), '58%', cm('80%', '#' + ink), wA, wB, wS, '26%', rHiL, '275deg', CSA, `6px ${cm('62%')}`, withRing);
if (!active || !active.isWarmL) pushLightTone(active ? accRun : accRun + TL, '0F172A', '#FFF', '36%', '11%', '4%', '55%', 1);
if (!active || active.isWarmL) pushLightTone(warmLightAcc, '2A2014', '#FFFDF9', '34%', '10%', '3.5%', '58%', active);
}
const aSp = `${accRun} ${spRun}`;
push(aSp, `${BS}${v('run-ro', 'var(--_ro)')}${I}`);
push(`${aSp}::before`, `${BG}${v('run-ring')}${I}`);
push(`${aSp} [data-agent-state-dot]:first-child`, `${BG}${v('run-star')}${I};${BS}${v('run-sglow')}${I}`);
push(`${accRun} [data-ag-cs-row-running="1"],${accRun} ${gRun}${active ? '' : `,${warmLightAcc} [data-ag-cs-row-running="1"]`}`, `${BI}${v('run-wash')}${I}`);
if (!active || !active.isWarmL) push(`${accRun} ${runRow}[data-selected="true"]`, `${BI}${RG}58% 130% at 0% 50%,${cm('13%')},${T} 68%),${v('run-wash')}${I}`);
push(`${accRun} ${runRow}[data-selected="true"]::before,${accRun} ${gRun}::after,${accRun} ${gFrom}::before`, `${BG}${v('run-bar', 'var(--_rb)')}${I};${BS}${v('run-ro', 'var(--_ro)')}${I}`);
if (!active || active.isWarmL) {
push(`${warmLightAcc} ${runRow}[data-selected="true"]`, `${BI}${RG}54% 130% at 0% 50%,${cm('10%')},${T} 66%),${v('run-wash')}${I};${BS}${IS}#FFFDF9,inset 0 0 0 1px ${cm('22%', '#2A20141F')},0 3px 10px -4px #2A201422${I}`);
push(`${warmLightAcc} ${gRun}`, `${BI}${v('run-wash')}${I};${BS}${IS}#FFFDF9,inset 0 0 0 1px ${cm('20%', '#2A20141C')},0 2px 8px -4px #2A201420${I}`);
}
}
const chipSel = DT('step-plan-chip'), askRoSel = DT('ask-question-entry-readonly'), ovRevSel = DT('overview-panel-row-review-detail'), ovDecSel = DT('overview-decorator-row');
pushRoot(chipSel, `border:1px solid ${T};${TR}background-color ${PEASE},border-color ${PEASE},box-shadow ${PEASE},color ${PEASE}`);
pushRoot(`${chipSel}>svg circle:last-child`, `stroke:var(--primary)${I}`);
pushRoot(`${chipSel}:is(:hover,[aria-expanded="true"],[data-state="open"])`, `${BC}${v('twbd')}${I};${BS}${IS}${v('rtop')},inset 0 0 0 1px ${cmP('20%')}${I}`);
pushRoot(`${chipSel}:is([aria-expanded="true"],[data-state="open"])`, `background-color:${v('rhov')}${I}`);
pushRoot(askRoSel, `${BC}${v('twbd')}${I};${BS}${IS}${v('rtop')},0 1px 2px ${cmP('8%')}${I};${TR}border-color ${PEASE},box-shadow ${PEASE}`);
push(`${R} ${ovRevSel},${R} ${ovDecSel}`, `border-radius:8px;${TR}background-color ${PEASE},box-shadow ${PEASE}`);
push(`${R} ${ovRevSel}:hover,${R} ${ovDecSel}:hover`, `background-color:${v('rhov')}${I};${BI}${LG}90deg,${cmP('9%')} 0%,${T} 72%)${I};${BS}${IS}${v('rtop')},inset 0 0 0 1px ${v('twbd')}${I}`);
pushRoot('.agy-sheet .rounded-xl.bg-card:not([data-ag-cs-overview-shell="1"]):not(.animate-overview-panel)', `border-radius:12px${I};${BG}var(--_k0)${I};border:1px solid var(--_kb)${I}`);
const pRoot = `${R}:is([data-ag-cs-perf-mode="performance"],[data-ag-cs-motion="off"])`, rRoot = `${R}:not([data-ag-cs-ignore-rm="1"])`;
const trSels = [...(emitBub ? [`${bub}::before`, `${bub}::after`] : []), ...(emitDuo ? [`${opt}::after`] : []), chipSel, askRoSel, ovRevSel, ovDecSel];
const trSel = (rt) => trSels.map((s) => `${rt} ${s}`).join(',');
const mCss = (rt, prop, extra) => {
const svg = emitDuo ? `${active ? '&' : rt} .ag-prism-va-svg{filter:none${I};${prop}${I}}` : '';
const tr = `${active ? trSel('&') : trSel(rt)}{${prop}${I}}`;
return active ? `${rt}{${svg}${tr}${extra}}` : `${svg}${tr}${extra}`;
};
const pEx = emitAccRun ? `${active ? '&' : pRoot} ${gRun}::after,${active ? '&' : pRoot} ${gFrom}::before{${BS}none${I}}` : '';
const rEx = emitAccRun ? `${active ? '&' : rRoot} ${spRun}::before,${active ? '&' : rRoot} ${spRun} [data-agent-state-dot]:first-child{animation:none${I}}` : '';
rules.push(mCss(pRoot, 'transition-duration:0ms', pEx), `@media (prefers-reduced-motion:reduce){${mCss(rRoot, 'transition:none', rEx)}}`);
return rules.join('\n');
}

function isExcludedHostSvg(svg, isTrig) {
if (!svg || !isFn(svg.getAttribute) || ga(svg, ATTR_OWNED_ICON) === '1') return !0;
const cls = isStr(svg.className) ? svg.className : String(ga(svg, 'class') || '');
return isTrig ? /chevron|caret|arrow-down/i.test(cls) : (/lucide-check\b/i.test(cls) || /check|selected/i.test(ga(svg, TI) || ''));
}
function findHostIconSvg(ct, isTrig) {
if (!ct) return null;
if (!isTrig) for (const s of qsa(qs(ct, '[data-icon]'), 'svg')) if (!isExcludedHostSvg(s, !1)) return s;
for (const s of qsa(ct, 'svg')) if (!isExcludedHostSvg(s, isTrig)) return s;
return null;
}
const SEL_ANY = SEL_TRIGGER + ',' + SEL_MENU + ',' + SEL_PRESET_OPT + ',' + SEL_GLOBAL_OPT;
const SKIP_TAG = /^(?:CODE|PRE|TEXTAREA|INPUT|SCRIPT|STYLE|P|LI|BLOCKQUOTE|H[1-6]|TABLE|THEAD|TBODY|TR|TD|TH)$/;
const LEAF_TAG = /^(?:SPAN|P|CODE|PRE|STRONG|EM|B|I|U|A|BR|HR|LI|PATH|CIRCLE|RECT|LINE|G|DEFS|STYLE|SCRIPT|LINK)$/;
const SKIP_CLS = /(?:^|\s)(?:monaco-editor|prose|markdown-body|rendered-markdown)(?:\s|$)/;
const SKIP_TID = /^(?:planner-response-text|agent-response|user-message-bubble|thought-content|thinking-collapsible-content|tool-call-card)$/;
const isPermTid = (t) => isStr(t) && t.startsWith('permissions-');
const rmNode = (n) => { try { n?.remove?.(); } catch {} };

function mountVisualAccents(opts) {
const o = opts && typeof opts === 'object' ? opts : {}, doc = o.doc || (typeof document !== 'undefined' ? document : null), win = o.root || (typeof window !== 'undefined' ? window : globalThis);
const st = { status: 'active', bubbleStyle: CL, permTone: 'off', mountedIcons: 0 }, A_IC = ATTR_OWNED_ICON, A_OG = ATTR_ORIG_SVG, A_PR = ATTR_PRESET, A_VS = ATTR_VA_SELECTED;
let unsub = null, rootObs = null, scanT = 0, selfMut = !1, popBound = !1, lastCssSig = '', lastCfg = o.config && typeof o.config === 'object' ? o.config : {};
function rOpt(){
const h=doc?.documentElement||null,g=(a,k,f)=>lowStr(ga(h,`data-ag-cs-${a}`)||lastCfg?.[k]||f),tA=lowStr(ga(h,ROOT_ATTR_FILTER[0]));
const theme=tA==='light'||tA==='dark'?tA:(/(?:^|\s)(?:theme-light|light-theme|light)(?:\s|$)/.test(isStr(doc?.body?.className)?doc.body.className:'')||lowStr(lastCfg?.themeOverride)==='light'?'light':'dark');
return{theme,palette:g('palette','palette','obsidian'),lightPreset:g('light-preset','lightPreset','crystal'),accent:g('accent','accentTone','follow'),bubbleStyle:st.bubbleStyle,permTone:st.permTone};
}
function eSty(){
if(!doc||!isFn(doc.getElementById))return null;
const opt=rOpt(),sig=Object.values(opt).join('|');
let el=doc.getElementById(STYLE_ID);
if(!el&&isFn(doc.createElement)){el=doc.createElement('style');el.id=STYLE_ID;sa(el,'data-ag-prism-owned','1');(doc.head||doc.documentElement)?.appendChild?.(el);}
if(el&&(sig!==lastCssSig||!el.textContent)){el.textContent=buildVisualAccentsCss(opt);lastCssSig=sig;}
return el;
}
const isGone=()=>st.status==='destroyed',isBor=()=>ga(doc?.documentElement,'data-ag-theme-id')==='borealis',duoOn=()=>st.permTone===DU&&!isBor();
function aRO(){
if(rootObs||st.status!=='active'||!doc?.documentElement)return;
const MO=win?.MutationObserver||(typeof MutationObserver!=='undefined'?MutationObserver:null);
if(!isFn(MO))return;
try{rootObs=new MO(()=>{if(st.status==='active'){if(isBor())return clearIcons();eSty();if(duoOn())sScan();}});rootObs.observe(doc.documentElement,{attributes:!0,attributeFilter:ROOT_ATTR_FILTER});}catch{rootObs=null;}
}
const dRO=()=>{if(rootObs){try{rootObs.disconnect?.();}catch{}rootObs=null;}};
const saDiff=(n,k,val)=>{if(ga(n,k)!==val)sa(n,k,val);};
const stripIcons=rt=>{for(const ic of qsa(rt,`[${A_IC}]`))rmNode(ic);for(const og of qsa(rt,`[${A_OG}]`))ra(og,A_OG);};
function clearIcons(){
if(!doc)return;selfMut=!0;
try{stripIcons(doc);for(const mk of qsa(doc,`[${A_PR}],[${A_VS}]`)){ra(mk,A_PR);ra(mk,A_VS);}st.mountedIcons=0;}finally{selfMut=!1;}
}
function clearOne(ct){if(ct){stripIcons(ct);ra(ct,A_PR);}}
function apIc(ct,kind,size,isTrig){
if(!ct||!kind||!doc||!isFn(doc.createElementNS))return!1;
const hostSvg=findHostIconSvg(ct,isTrig),tp=(hostSvg&&hostSvg.parentNode)||(!isTrig&&qs(ct,'[data-icon]'))||null;
if(!tp)return!1;
for(const og of qsa(ct,`[${A_OG}]`))if(og!==hostSvg)ra(og,A_OG);
saDiff(ct,A_PR,kind);if(hostSvg)saDiff(hostSvg,A_OG,'1');
const own=qsa(ct,`svg[${A_IC}="1"]`);
if(own.length===1&&ga(own[0],'data-kind')===kind&&own[0].parentNode===tp)return!0;
for(const sl of own)rmNode(sl);
const next=createDuotonePermSvg(doc,kind,size);
if(hostSvg&&hostSvg.parentNode===tp&&isFn(tp.insertBefore))tp.insertBefore(next,hostSvg);else if(isFn(tp.appendChild))tp.appendChild(next);else return!1;
return!0;
}
function scanNow(){
if(isGone()||!duoOn()||!doc)return 0;
selfMut=!0;let count=0;
try{
for(const tr of qsa(doc,SEL_TRIGGER)){const kind=detectPresetFromElement(tr,!0);if(kind&&apIc(tr,kind,15,!0))count+=1;else clearOne(tr);}
for(const menu of qsa(doc,SEL_MENU)){
for(const opt of qsa(menu,SEL_PRESET_OPT)){const kind=detectPresetFromElement(opt,!1);if(kind&&apIc(opt,kind,19,!1))count+=1;else clearOne(opt);if(isPermOptSel(opt))saDiff(opt,A_VS,'1');else if(opt.hasAttribute?.(A_VS))ra(opt,A_VS);}
for(const gOpt of qsa(menu,SEL_GLOBAL_OPT)){if(apIc(gOpt,'globe',18,!1))count+=1;else clearOne(gOpt);}
}
st.mountedIcons=count;
}finally{selfMut=!1;}
return count;
}
function sScan(){if(isGone()||!duoOn()||scanT)return;scanT=setTimeout(()=>{scanT=0;scanNow();},24);if(scanT&&isFn(scanT.unref))scanT.unref();}
function dBus(){if(unsub){try{unsub();}catch{}unsub=null;}if(popBound){try{win?.removeEventListener?.('popstate',sScan);}catch{}popBound=!1;}if(scanT){clearTimeout(scanT);scanT=0;}}
const permAnc=nd=>{for(let c=nd,n=0;c&&n<6;c=c.parentElement||c.parentNode,n++)if(c.nodeType===1&&isPermTid(ga(c,TI)))return c;return null;};
const expK=anc=>{const t=ga(anc,TI);return t==='permissions-use-global-settings'||t==='permissions-global-settings-option'?'globe':detectPresetFromElement(anc,t==='permissions-selector-trigger');};
function isTextZone(nd){
for(let c=nd,n=0;c&&n<10;c=c.parentElement||c.parentNode,n++){
if(c.nodeType!==1)continue;
const tid=ga(c,TI)||'';
if(isPermTid(tid))return!1;
const tag=String(c.tagName||'').toUpperCase();
if(SKIP_TAG.test(tag)||c.isContentEditable===!0||ga(c,'contenteditable')==='true'||SKIP_TID.test(tid)||['data-markdown-root','data-ag-owned','data-prism-i18n'].some(a=>ga(c,a)!=null))return!0;
if(isStr(c.className)&&c.className&&SKIP_CLS.test(c.className))return!0;
}
return!1;
}
function aBus(){
if(unsub||isGone()||!duoOn())return;
const bus=win?.__agPrismDomBus||globalThis?.__agPrismDomBus||null;
if(!bus||!isFn(bus.subscribe))return;
const selfA=new Set([A_IC,A_OG,A_PR,A_VS]),hasIc=(ls,eq)=>{if(!ls||!ls.length)return!1;for(let i=0;i<ls.length;i++)if(ls[i]&&(ga(ls[i],A_IC)==='1')===eq)return!0;return!1;};
const isRel=r=>{
if(!r||selfMut)return!1;
if(r.type==='attributes'){
const a=r.attributeName;
if(a===A_OG){const anc=permAnc(r.target);return Boolean(anc&&ga(r.target,A_OG)!=='1'&&expK(anc));}
return!selfA.has(a)&&(Boolean(permAnc(r.target))||(a===TI&&isPermTid(ga(r.target,TI))));
}
if(r.type!=='childList')return!1;
const add=r.addedNodes,rem=r.removedNodes,anc=permAnc(r.target);
if(anc)return((!add||!add.length)&&(!rem||!rem.length))||hasIc(add,!1)||hasIc(rem,!1)||(hasIc(rem,!0)&&!qs(anc,`svg[${A_IC}="1"]`)&&Boolean(expK(anc)));
if(isTextZone(r.target)||!add||!add.length)return!1;
for(let i=0;i<add.length;i++){
const n=add[i];
if(!n||n.nodeType!==1||ga(n,A_IC)==='1')continue;
if(isPermTid(ga(n,TI)))return!0;
const tag=String(n.tagName||'').toUpperCase();
if(tag==='SVG'||(LEAF_TAG.test(tag)&&!(n.children&&n.children.length)))continue;
if(qs(n,SEL_ANY))return!0;
}
return!1;
};
unsub=bus.subscribe('visual-accents',recs=>{if(selfMut||isGone()||!duoOn())return;if(Array.isArray(recs)&&recs.length&&!recs.some(isRel))return;sScan();},{doc,win,priority:'low',throttleMs:80,filter:isRel,observeOptions:{childList:!0,subtree:!0,attributes:!0,attributeFilter:['data-ag-perm-selected','aria-checked','aria-selected','data-selected','aria-expanded','aria-label',A_OG,TI]}});
if(!popBound&&isFn(win?.addEventListener)){try{win.addEventListener('popstate',sScan);popBound=!0;}catch{}}
}
function destroy(){
if(isGone())return;
st.status='destroyed';st.bubbleStyle=CL;st.permTone='off';lastCssSig='';
dRO();dBus();clearIcons();rmNode(doc?.getElementById?.(STYLE_ID));
for(const a of[ATTR_BUBBLE,ATTR_PERM_TONE])ra(doc?.documentElement,a);
}
function sync(nextCfg){
const cfg=nextCfg&&typeof nextCfg==='object'?nextCfg:{};
lastCfg=cfg;
const nb=normalizeBubbleStyle(cfg.userBubbleStyle),np=normalizePermTone(cfg.permissionIconTone);
if((nb===CL&&np==='off')||isBor()){destroy();return getStatus();}
st.status='active';st.bubbleStyle=nb;st.permTone=np;eSty();aRO();
const html=doc?.documentElement;
if(nb===CL)ra(html,ATTR_BUBBLE);else saDiff(html,ATTR_BUBBLE,nb);
if(np==='off')ra(html,ATTR_PERM_TONE);else saDiff(html,ATTR_PERM_TONE,np);
if(np===DU){aBus();scanNow();}else{dBus();clearIcons();}
return getStatus();
}
const getStatus = () => ({ status: st.status, bubbleStyle: st.bubbleStyle, permTone: st.permTone, mountedIcons: st.mountedIcons });
sync(o.config || {});
return { sync, destroy, getStatus, scanNow };
}
return {
STYLE_ID, VALID_BUBBLE_STYLES, VALID_PERM_TONES, PERM_PRESETS,
normalizeBubbleStyle, normalizePermTone, normalizePresetId,
detectPresetFromTestId, detectPresetFromText, detectPresetFromElement,
createDuotonePermSvg, buildVisualAccentsCss, mountVisualAccents,
};
});
