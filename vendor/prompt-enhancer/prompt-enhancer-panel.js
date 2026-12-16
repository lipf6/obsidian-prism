// Obsidian Prism — Ch23 Prompt Enhancer 极简零面板折耳底座（Shadow DOM / 双态定位 / 纯 DOM API / ASCII CSS）
(function (root) {
 'use strict';
 const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
 if (!G) return;
 const SVG_NS = 'http://www.w3.org/2000/svg', STYLE_ID = 'ag-prism-prompt-enhancer-css';
 const TID = 'prism-prompt-enhancer-', TID_ATTR = 'data-testid', ACT = 'data-pe-act', ARG = 'data-pe-arg';
 const NO_TR_KEYS = 'translate:no,data-no-translate:true,data-ag-localization-skip:true,data-agy-no-translate:true,data-antigravity-zh-skip:1,data-ag-no-i18n:,data-agi18n-ignore:true,data-ag-owned:1,data-ag-prism-pe-owned:1'.split(',');
 const ICONS = {
  sparkle: 'M8 2l1.4 3.6L13 7l-3.6 1.4L8 12l-1.4-3.6L3 7l3.6-1.4L8 2z',
  close: 'M4 4l8 8M12 4l-8 8',
  restore: 'M3.5 6.5H10a3.5 3.5 0 1 1 0 7H6.5M3.5 6.5L6 4M3.5 6.5L6 9',
  check: 'M3.5 8.5l3 3 6-6.5',
 };
 const PRESETS = ['concise', 'architecture', 'debug', 'elaborate'];
 const EAR_CSS = ':host,.ag-pe-root{position:absolute;inset:0;z-index:1;overflow:visible;pointer-events:none;font-size:12px;line-height:1.45;color:var(--ag-prism-pe-txt);--ag-prism-pe-bg:var(--card,#141418);--ag-prism-pe-bg2:var(--secondary,#1c1c22);--ag-prism-pe-sfc:var(--ag-cs-popover-bg,#17181eed);--ag-prism-pe-sheen:linear-gradient(180deg,rgba(255,255,255,.032),transparent 52%);--ag-prism-pe-hov:var(--ag-cs-hover-wash,#ffffff0e);--ag-prism-pe-sel:rgba(255,255,255,.06);--ag-prism-pe-bdr:var(--ag-cs-border-1,var(--border,#ffffff10));--ag-prism-pe-bds:var(--ag-cs-border-2,var(--card-border,#ffffff18));--ag-prism-pe-bdh:color-mix(in srgb,var(--foreground,#f2f2f5) 24%,transparent);--ag-prism-pe-crs:#0000004d;--ag-prism-pe-shd:0 1px 2px #00000070,0 8px 24px -6px #0000007a,0 18px 40px -14px #00000099;--ag-prism-pe-csh:0 2px 8px -2px #00000048;--ag-prism-pe-txt:var(--foreground,#f2f2f5);--ag-prism-pe-sec:var(--secondary-foreground,#c4c4ce);--ag-prism-pe-mut:var(--muted-foreground,#8a8a98);--ag-prism-pe-foc:color-mix(in srgb,var(--foreground,#f2f2f5) 52%,transparent);--ag-prism-pe-sw-off:rgba(255,255,255,.08);--ag-prism-pe-sw-bdo:rgba(255,255,255,.09);--ag-prism-pe-sw-koff:rgba(242,242,245,.45);--ag-prism-pe-sw-on:rgba(255,255,255,.26);--ag-prism-pe-sw-bdon:rgba(255,255,255,.18);--ag-prism-pe-sw-kon:#e4e6ec;--ag-prism-pe-err:var(--error,#e5534b);--ag-prism-pe-ebg:color-mix(in srgb,var(--ag-prism-pe-err) 12%,transparent);--ag-prism-pe-ebd:color-mix(in srgb,var(--ag-prism-pe-err) 34%,transparent);--ag-prism-pe-wrn:var(--warning,#f2b84b);--ag-prism-pe-wbg:color-mix(in srgb,var(--ag-prism-pe-wrn) 12%,transparent);--ag-prism-pe-wbd:color-mix(in srgb,var(--ag-prism-pe-wrn) 34%,transparent);--ag-prism-pe-ear-w:26px;--ag-prism-pe-pill-h:24px}:host([data-pe-theme="light"]),.ag-pe-root[data-pe-theme="light"]{--ag-prism-pe-bg:var(--card,#ffffff);--ag-prism-pe-bg2:var(--secondary,#eef1f5);--ag-prism-pe-sfc:var(--ag-cs-popover-bg,#fffffff5);--ag-prism-pe-sheen:linear-gradient(180deg,rgba(255,255,255,.72),transparent 52%);--ag-prism-pe-hov:var(--ag-cs-hover-wash,#0f172a0f);--ag-prism-pe-sel:rgba(15,23,42,.06);--ag-prism-pe-bdr:var(--ag-cs-border-1,var(--border,#0f172a18));--ag-prism-pe-bds:var(--ag-cs-border-2,var(--card-border,#0f172a24));--ag-prism-pe-bdh:color-mix(in srgb,var(--foreground,#0f172a) 30%,transparent);--ag-prism-pe-crs:#0f172a12;--ag-prism-pe-shd:0 1px 3px #0f172a0f,0 10px 28px -6px #0f172a1c,0 0 0 1px #0f172a0a;--ag-prism-pe-csh:0 2px 8px -2px #0f172a14;--ag-prism-pe-txt:var(--foreground,#0f172a);--ag-prism-pe-sec:var(--secondary-foreground,#334155);--ag-prism-pe-mut:var(--muted-foreground,#4b5b73);--ag-prism-pe-foc:color-mix(in srgb,var(--foreground,#0f172a) 48%,transparent);--ag-prism-pe-sw-off:rgba(15,23,42,.12);--ag-prism-pe-sw-bdo:rgba(15,23,42,.10);--ag-prism-pe-sw-koff:rgba(15,23,42,.42);--ag-prism-pe-sw-on:rgba(15,23,42,.38);--ag-prism-pe-sw-bdon:transparent;--ag-prism-pe-sw-kon:#ffffff;--ag-prism-pe-err:var(--error,#dc2626);--ag-prism-pe-wrn:var(--warning,#d97706)}*{box-sizing:border-box}[hidden]{display:none!important}button{font:inherit;color:inherit;margin:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap;border:1px solid var(--ag-prism-pe-bdr);background:var(--ag-prism-pe-bg);transition:background-color .14s ease,border-color .14s ease,color .14s ease,transform .15s cubic-bezier(.22,1,.36,1),opacity .14s ease}:focus-visible{outline:1.5px solid var(--ag-prism-pe-foc);outline-offset:1px}svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round;flex:none;transition:transform .15s cubic-bezier(.22,1,.36,1),opacity .14s ease,color .14s ease}.ag-pe-ear-wrap{position:absolute;pointer-events:auto;display:inline-flex;align-items:center;gap:4px}.ag-pe-ear{color:var(--ag-prism-pe-mut)}:host([data-pe-dock="right"]) .ag-pe-ear-wrap,.ag-pe-root[data-pe-dock="right"] .ag-pe-ear-wrap{left:100%;right:auto;top:auto;bottom:16px;padding-left:0;gap:2px;flex-direction:column;align-items:flex-start}:host([data-pe-dock="right"]) .ag-pe-ear,.ag-pe-root[data-pe-dock="right"] .ag-pe-ear{width:var(--ag-prism-pe-ear-w);min-height:38px;padding:7px 0;background:var(--ag-prism-pe-bg);border:1px solid var(--ag-prism-pe-bdr);border-left:0;border-radius:0 9px 9px 0;box-shadow:inset 2px 0 5px -3px var(--ag-prism-pe-crs),var(--ag-prism-pe-csh)}:host([data-pe-dock="right"]) .ag-pe-ear:hover,.ag-pe-root[data-pe-dock="right"] .ag-pe-ear:hover{transform:translateX(1.5px)}:host([data-pe-dock="right"]) .ag-pe-ear:active,.ag-pe-root[data-pe-dock="right"] .ag-pe-ear:active{transform:translateX(.5px) scale(.97)}:host([data-pe-dock="right"]) .ag-pe-ear-lbl,.ag-pe-root[data-pe-dock="right"] .ag-pe-ear-lbl{display:none}:host([data-pe-dock="right"]) .ag-pe-undo,.ag-pe-root[data-pe-dock="right"] .ag-pe-undo{position:absolute;left:calc(100% + 6px);top:7px;margin-top:0}:host([data-pe-dock="right"][data-pe-undo-pos="above"]) .ag-pe-undo,.ag-pe-root[data-pe-dock="right"][data-pe-undo-pos="above"] .ag-pe-undo{left:auto;right:0;top:auto;bottom:calc(100% + 6px)}:host([data-pe-dock="top"]) .ag-pe-ear-wrap,.ag-pe-root[data-pe-dock="top"] .ag-pe-ear-wrap{top:-12px;bottom:auto;right:auto;gap:4px;flex-direction:row;align-items:center;flex-wrap:nowrap;white-space:nowrap}:host([data-pe-dock="top"]) .ag-pe-ear,.ag-pe-root[data-pe-dock="top"] .ag-pe-ear{height:var(--ag-prism-pe-pill-h);padding:0 9px;border-radius:999px;font-size:11.5px;font-weight:500;color:var(--ag-prism-pe-txt);background:var(--ag-prism-pe-bg);border:1px solid var(--ag-prism-pe-bds);box-shadow:var(--ag-prism-pe-csh);flex:none}:host([data-pe-dock="top"]) .ag-pe-ear:hover,.ag-pe-root[data-pe-dock="top"] .ag-pe-ear:hover{transform:translateY(-1px)}:host([data-pe-dock="top"]) .ag-pe-ear:active,.ag-pe-root[data-pe-dock="top"] .ag-pe-ear:active{transform:translateY(0) scale(.98)}:host([data-pe-dock="top"]) .ag-pe-undo,.ag-pe-root[data-pe-dock="top"] .ag-pe-undo{position:static;margin-top:0;flex:none}.ag-pe-ear svg{color:currentColor;opacity:.9}.ag-pe-ear[data-pe-has-draft="0"][data-pe-state="idle"],:host([data-pe-has-draft="0"][data-pe-state="idle"]) .ag-pe-ear,.ag-pe-root[data-pe-has-draft="0"][data-pe-state="idle"] .ag-pe-ear{opacity:.38;background:var(--ag-prism-pe-bg);border-color:var(--ag-prism-pe-bdr);color:var(--ag-prism-pe-mut)}.ag-pe-ear[data-pe-has-draft="0"][data-pe-state="idle"] svg{color:var(--ag-prism-pe-mut);opacity:.82}.ag-pe-ear[data-pe-has-draft="0"][data-pe-state="idle"]:hover,:host([data-pe-has-draft="0"][data-pe-state="idle"]) .ag-pe-ear:hover,.ag-pe-root[data-pe-has-draft="0"][data-pe-state="idle"] .ag-pe-ear:hover{opacity:.92;background:var(--ag-prism-pe-bg2);border-color:var(--ag-prism-pe-bds);color:var(--ag-prism-pe-txt)}.ag-pe-ear[data-pe-has-draft="0"][data-pe-state="idle"]:hover svg,.ag-pe-ear:hover svg{color:var(--ag-prism-pe-txt);opacity:1}.ag-pe-ear[data-pe-has-draft="1"][data-pe-state="idle"],:host([data-pe-has-draft="1"][data-pe-state="idle"]) .ag-pe-ear,.ag-pe-root[data-pe-has-draft="1"][data-pe-state="idle"] .ag-pe-ear{opacity:.94;background:var(--ag-prism-pe-bg2);border-color:var(--ag-prism-pe-bds);color:var(--ag-prism-pe-txt)}.ag-pe-ear[data-pe-has-draft="1"][data-pe-state="idle"] svg{color:var(--ag-prism-pe-txt);opacity:.96}.ag-pe-ear[data-pe-has-draft="1"][data-pe-state="idle"]:hover,:host([data-pe-has-draft="1"][data-pe-state="idle"]) .ag-pe-ear:hover,.ag-pe-root[data-pe-has-draft="1"][data-pe-state="idle"] .ag-pe-ear:hover{opacity:1;border-color:var(--ag-prism-pe-bdh)}.ag-pe-ear[data-pe-state="running"],:host([data-pe-state="running"]) .ag-pe-ear,.ag-pe-root[data-pe-state="running"] .ag-pe-ear{opacity:1;background:var(--ag-prism-pe-bg2);border-color:var(--ag-prism-pe-bds);color:var(--ag-prism-pe-txt)}.ag-pe-ear[data-pe-state="running"] svg{color:var(--ag-prism-pe-txt);opacity:1;animation:agPeStar 1.4s ease-in-out infinite}@keyframes agPeStar{0%,100%{opacity:.45;transform:scale(.92)}50%{opacity:1;transform:scale(1.06)}}@keyframes agPePop{from{opacity:0;transform:translateY(4px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}.ag-pe-undo{height:24px;padding:0 9px;border-radius:999px;font-size:11px;font-weight:500;color:var(--ag-prism-pe-sec);background:var(--ag-prism-pe-bg);border:1px solid var(--ag-prism-pe-bds);box-shadow:var(--ag-prism-pe-csh)}.ag-pe-undo svg{width:12px;height:12px;color:currentColor}.ag-pe-undo:hover{background:var(--ag-prism-pe-bg2);color:var(--ag-prism-pe-txt);border-color:var(--ag-prism-pe-bdh)}.ag-pe-undo:active{transform:scale(.97)}.ag-pe-menu{position:absolute;pointer-events:auto;min-width:162px;padding:5px;border-radius:var(--ag-cs-r-lg,10px);border:1px solid var(--ag-prism-pe-bds);background-color:var(--ag-prism-pe-sfc);background-image:var(--ag-prism-pe-sheen);backdrop-filter:blur(16px) saturate(135%);box-shadow:var(--ag-prism-pe-shd);display:flex;flex-direction:column;gap:1px;z-index:3;transform-origin:left bottom;animation:agPePop .13s cubic-bezier(.22,1,.36,1) both}:host([data-pe-dock="right"]) .ag-pe-menu,.ag-pe-root[data-pe-dock="right"] .ag-pe-menu{left:calc(100% + 6px);bottom:16px}:host([data-pe-dock="top"]) .ag-pe-menu,.ag-pe-root[data-pe-dock="top"] .ag-pe-menu{left:10px;bottom:calc(100% + 16px)}.ag-pe-mi{justify-content:space-between;width:100%;height:28px;padding:0 8px;gap:12px;border:0;border-radius:6px;background:transparent;color:var(--ag-prism-pe-sec);font-size:12.5px;font-weight:450;text-align:left}.ag-pe-mi[role="menuitemradio"][data-on="1"]{background:var(--ag-prism-pe-sel);color:var(--ag-prism-pe-txt);font-weight:500}.ag-pe-mi[role="menuitemradio"][data-on="1"] svg{width:12px;height:12px;color:currentColor;opacity:.82;stroke-width:1.85}.ag-pe-mi[role="menuitemcheckbox"][data-on="1"]{background:transparent;color:var(--ag-prism-pe-txt)}.ag-pe-mi:hover,.ag-pe-mi[role][data-on="1"]:hover{background:var(--ag-prism-pe-hov);color:var(--ag-prism-pe-txt)}.ag-pe-sw{position:relative;display:inline-block;width:24px;height:14px;flex:none;border-radius:999px;background:var(--ag-prism-pe-sw-off);border:1px solid var(--ag-prism-pe-sw-bdo);transition:background-color .15s ease,border-color .15s ease}.ag-pe-sw::after{content:"";position:absolute;top:1px;left:1px;width:10px;height:10px;border-radius:999px;background:var(--ag-prism-pe-sw-koff);transition:transform .16s cubic-bezier(.22,1,.36,1),background-color .15s ease}.ag-pe-mi[data-on="1"] .ag-pe-sw{background:var(--ag-prism-pe-sw-on);border-color:var(--ag-prism-pe-sw-bdon)}.ag-pe-mi[data-on="1"] .ag-pe-sw::after{transform:translateX(10px);background:var(--ag-prism-pe-sw-kon)}.ag-pe-sep{height:1px;margin:4px 4px;background:linear-gradient(90deg,transparent,var(--ag-prism-pe-bds) 12%,var(--ag-prism-pe-bds) 88%,transparent)}.ag-pe-float{position:absolute;left:0;right:0;bottom:calc(100% + 10px);display:flex;flex-direction:column;align-items:flex-start;gap:6px;pointer-events:none;z-index:2}.ag-pe-toast{pointer-events:auto;padding:5px 10px;border-radius:8px;border:1px solid var(--ag-prism-pe-bds);background-color:var(--ag-prism-pe-sfc);background-image:var(--ag-prism-pe-sheen);backdrop-filter:blur(16px) saturate(135%);color:var(--ag-prism-pe-txt);box-shadow:var(--ag-prism-pe-csh);font-size:12px;animation:agPePop .13s cubic-bezier(.22,1,.36,1) both}.ag-pe-panel{pointer-events:auto;width:min(460px,100%);padding:9px 11px;border-radius:var(--ag-cs-r-lg,10px);border:1px solid var(--ag-prism-pe-bds);background-color:var(--ag-prism-pe-sfc);background-image:var(--ag-prism-pe-sheen);backdrop-filter:blur(16px) saturate(135%);box-shadow:var(--ag-prism-pe-shd);display:flex;flex-direction:column;gap:7px;animation:agPePop .13s cubic-bezier(.22,1,.36,1) both}.ag-pe-panel[data-tone="error"]{padding:0;border-color:var(--ag-prism-pe-ebd)}.ag-pe-panel[data-tone="error"] .ag-pe-err{border:0;padding:7px 10px;border-radius:10px}.ag-pe-notice{font-size:12px;font-weight:600;color:var(--ag-prism-pe-wrn);background:var(--ag-prism-pe-wbg);border:1px solid var(--ag-prism-pe-wbd);border-radius:8px;padding:5px 9px}.ag-pe-preview{margin:0;max-height:140px;overflow:auto;white-space:pre-wrap;word-break:break-word;font:inherit;font-size:12px;line-height:1.5;padding:7px 9px;border-radius:8px;border:1px solid var(--ag-prism-pe-bdr);background:var(--ag-prism-pe-bg);color:var(--ag-prism-pe-txt)}.ag-pe-err{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:6px 8px;border-radius:8px;border:1px solid var(--ag-prism-pe-ebd);background:var(--ag-prism-pe-ebg);color:var(--ag-prism-pe-err);font-size:12px}.ag-pe-err b{font-weight:600;white-space:nowrap}.ag-pe-err span{color:var(--ag-prism-pe-txt);opacity:.88;flex:1;min-width:100px}.ag-pe-bar{display:flex;align-items:center;justify-content:flex-end;gap:6px;margin-left:auto}.ag-pe-btn,.ag-pe-pri{height:24px;padding:0 10px;border-radius:7px;font-size:11.5px;font-weight:500}.ag-pe-btn{background:var(--ag-prism-pe-bg2);border-color:var(--ag-prism-pe-bdr);color:var(--ag-prism-pe-txt)}.ag-pe-btn:hover{border-color:var(--ag-prism-pe-bds);background:var(--ag-prism-pe-hov)}.ag-pe-pri{border:0;background:var(--ag-prism-pe-txt);color:var(--ag-prism-pe-bg);font-weight:600}.ag-pe-pri:hover{opacity:.88}.ag-pe-pri:active{transform:scale(.98)}.ag-pe-ic{width:22px;height:22px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--ag-prism-pe-mut)}.ag-pe-ic:hover{background:var(--ag-prism-pe-hov);color:var(--ag-prism-pe-txt)}:host-context(html[data-ag-cs-perf-mode="performance"]) :is(.ag-pe-toast,.ag-pe-menu,.ag-pe-panel),html[data-ag-cs-perf-mode="performance"] .ag-pe-root :is(.ag-pe-toast,.ag-pe-menu,.ag-pe-panel){backdrop-filter:none}:host-context(html[data-ag-cs-motion="off"]) *,:host-context(html[data-ag-cs-motion="off"]) *::before,:host-context(html[data-ag-cs-motion="off"]) *::after{transition:none!important;animation:none!important}html[data-ag-cs-motion="off"] .ag-pe-root *,html[data-ag-cs-motion="off"] .ag-pe-root *::before,html[data-ag-cs-motion="off"] .ag-pe-root *::after{transition:none!important;animation:none!important}@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important}}';

 const isFn = (v) => typeof v === 'function', isStr = (v) => typeof v === 'string', safe = (fn) => { try { return fn(); } catch {} };
 const setA = (el, k, v) => el?.setAttribute?.(k, v), remA = (el, k) => el?.removeAttribute?.(k), getA = (el, k) => el?.getAttribute?.(k) || '';
 const qOne = (el, sel) => el?.querySelector?.(sel) || null, qAll = (el, sel) => el?.querySelectorAll?.(sel) || [], up = (el, sel) => el?.closest?.(sel);
 const setText = (el, txt) => { el.textContent = txt; }, setTip = (el, tip) => { setA(el, 'aria-label', tip); setA(el, 'title', tip); };
 const add = (p, c) => p.appendChild(c);
 const remChild = (p, c) => { if (isFn(p?.removeChild)) p.removeChild(c); else safe(() => c?.remove?.()); };
 const clearEl = (el) => {
  if (!el) return;
  if (isFn(el.replaceChildren)) { el.replaceChildren(); return; }
  while (el.firstChild || el.children?.[0]) remChild(el, el.firstChild || el.children[0]);
 };
 function sanitizeEnhancedText(raw) {
  if (!isStr(raw)) return '';
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!text) return '';
  const m = /^```[a-zA-Z0-9_-]*[ \t]*\n([\s\S]*?)\n```$/.exec(text);
  return m && !m[1].includes('\n```') ? m[1].trim() : text;
 }
 function setHidden(el, hide) { if (!el) return; el.hidden = Boolean(hide); if (hide) setA(el, 'hidden', ''); else remA(el, 'hidden'); }
 function markOwned(el) { if (isFn(el?.setAttribute)) for (const k of NO_TR_KEYS) { const i = k.indexOf(':'); setA(el, k.slice(0, i), k.slice(i + 1)); } return el; }
 function mkEl(doc, tag, cls, attrs, text) {
  const n = doc.createElement(tag);
  if (tag === 'button') n.type = 'button';
  if (cls) n.className = cls;
  if (attrs) for (const k in attrs) setA(n, k, attrs[k]);
  if (isStr(text)) setText(n, text);
  return n;
 }
 function createSvgIcon(doc, kind) {
  if (!isFn(doc?.createElementNS)) return null;
  return safe(() => {
   const svg = doc.createElementNS(SVG_NS, 'svg'), path = doc.createElementNS(SVG_NS, 'path');
   setA(svg, 'viewBox', '0 0 16 16'); setA(svg, 'aria-hidden', 'true'); setA(path, 'd', ICONS[kind] || ICONS.sparkle); add(svg, path);
   return svg;
  }) || null;
 }
 function buildErrorBlock(doc, l, code, text) {
  const parts = String(text || l.failed || '').split('|');
  const box = mkEl(doc, 'div', 'ag-pe-err', { [TID_ATTR]: `${TID}notice`, 'data-tone': 'error', 'data-pe-error': String(code || '') });
  add(box, mkEl(doc, 'b', '', null, parts[0] || l.failed || ''));
  add(box, mkEl(doc, 'span', '', null, parts[1] || ''));
  const acts = mkEl(doc, 'div', 'ag-pe-bar');
  add(acts, mkEl(doc, 'button', 'ag-pe-pri', { [ACT]: 'retry' }, l.retry));
  add(acts, mkEl(doc, 'button', 'ag-pe-btn', { [ACT]: 'checkAi' }, l.eCheckAi));
  const clsBtn = mkEl(doc, 'button', 'ag-pe-ic', { [ACT]: 'close', [TID_ATTR]: `${TID}close` });
  setTip(clsBtn, l.close);
  const ic = createSvgIcon(doc, 'close');
  if (ic) add(clsBtn, ic); else setText(clsBtn, 'x');
  add(acts, clsBtn);
  add(box, acts);
  return box;
 }
 const LIGHT_CLASS_RE = /(^|\s)(theme-light|light-theme|light|vscode-light)(\s|$)/;
 function detectTheme(doc) {
  for (const el of [doc?.documentElement, doc?.body]) {
   if (!el) continue;
   const attr = getA(el, 'data-ag-cs-theme') || getA(el, 'data-theme');
   if (attr === 'light' || attr === 'dark') return attr;
   if (LIGHT_CLASS_RE.test(String(el.className || ''))) return 'light';
  }
  return 'dark';
 }
 function claimRelPos(win, el) {
  if (!el?.style) return null;
  const prev = String(el.style.position || ''), comp = isFn(win?.getComputedStyle) ? safe(() => win.getComputedStyle(el)?.position) : '';
  if (prev || (comp && comp !== 'static')) return null;
  el.style.position = 'relative';
  return () => { if (el.style) safe(() => { el.style.position = ''; }); };
 }
 const FROST_BTN_SEL = '[data-testid="holiday-frost-dismiss-button"]';
 const OV_SEL = '.overview-panel-host-sibling,[data-testid="overview-panel-host-sibling"]';
 const fin = (v, fb = 0) => (Number.isFinite(Number(v)) ? Number(v) : fb), px = (n) => `${Math.round(n)}px`;
 const isHiddenStyle = (st, ignOp) => Boolean(st && (st.display === 'none' || st.visibility === 'hidden' || (!ignOp && String(st.opacity) === '0')));
 function isVisibleNode(el, win, ignOp) {
  if (!el || el.hidden === true || el.isConnected === false) return false;
  const cs = win && isFn(win.getComputedStyle) ? safe(() => win.getComputedStyle(el)) : null;
  return !isHiddenStyle(el.style, ignOp) && !isHiddenStyle(cs, ignOp) && !up(el, '[hidden],.hidden') && (!isFn(el.checkVisibility) || el.checkVisibility());
 }
 function findFrostBtn(anchorEl) {
  if (!anchorEl) return null;
  const parent = anchorEl.parentElement || anchorEl.parentNode;
  return qOne(anchorEl, FROST_BTN_SEL) || (parent ? qOne(parent, FROST_BTN_SEL) : null);
 }
 function findOverviewSibling(doc, win) {
  for (const el of qAll(doc, OV_SEL)) if (isVisibleNode(el, win, false)) return el;
  return null;
 }
 function walkClipAncestors(anchorEl, win, withRect) {
  const out = [];
  for (let el = anchorEl?.parentElement || anchorEl?.parentNode; el && el.nodeType !== 9; el = el.parentElement || el.parentNode || el.host) {
   if (el.nodeType !== 1) continue;
   let ar = null;
   if (withRect) {
    ar = isFn(el.getBoundingClientRect) ? safe(() => el.getBoundingClientRect()) : null;
    if (!ar || !(fin(ar.width, 0) > 0)) continue;
   }
   const cs = win && isFn(win.getComputedStyle) ? safe(() => win.getComputedStyle(el)) : null;
   const ox = String(cs?.overflowX || el.style?.overflowX || cs?.overflow || el.style?.overflow || '').toLowerCase();
   const contain = String(cs?.contain || el.style?.contain || '').toLowerCase();
   const tid = getA(el, TID_ATTR), cls = String(el.className || getA(el, 'class') || '');
   if (/^(hidden|clip|auto|scroll)$/.test(ox) || /(?:paint|layout|strict|content)/.test(contain) || tid === 'conversation-view' || tid === 'autoscroll-viewport' || /(?:^|\s)(?:split-view-view|part|sidebar)(?:\s|$)/i.test(cls) || /split/i.test(tid)) {
    out.push(withRect ? { el, ar } : el);
   }
  }
  return out;
 }
 const findClipAncestors = (anchorEl, win) => walkClipAncestors(anchorEl, win, false);
 function positionSuite(els, anchorEl, win, doc) {
  const hst = els.host.style;
  if (!anchorEl) { if (hst.display !== 'none') hst.display = 'none'; return 'right'; }
  const rect = isFn(anchorEl.getBoundingClientRect) ? safe(() => anchorEl.getBoundingClientRect()) : null, rw = Number(rect?.width);
  if (!rect || !(rw > 0)) { if (hst.display !== 'none') hst.display = 'none'; return 'right'; }
  const de = doc?.documentElement, vpW = Number(win?.innerWidth) || Number(de?.clientWidth) || 1280;
  const left = fin(rect.left, 0), right = rect.right != null ? fin(rect.right) : left + rw;
  let safeLeft = 0, safeRight = vpW;
  const ovEl = findOverviewSibling(doc, win);
  const ovRect = ovEl && isFn(ovEl.getBoundingClientRect) ? safe(() => ovEl.getBoundingClientRect()) : null;
  const ovVis = Boolean(ovRect && fin(ovRect.width) > 0 && fin(ovRect.height) > 0);
  if (ovVis) {
   const ovLeft = fin(ovRect.left, vpW), ovRight = ovRect.right != null ? fin(ovRect.right) : ovLeft + fin(ovRect.width);
   if (ovRight > left) safeRight = Math.min(safeRight, ovLeft);
   if (ovLeft < right && ovRight <= left) safeLeft = Math.max(safeLeft, ovRight);
  }
  for (const { ar } of walkClipAncestors(anchorEl, win, true)) {
   const aLeft = fin(ar.left, 0), aRight = ar.right != null ? fin(ar.right) : aLeft + fin(ar.width, 0);
   if (aRight >= left) safeRight = Math.min(safeRight, aRight);
   if (aLeft <= right) safeLeft = Math.max(safeLeft, aLeft);
  }
  const rightGap = safeRight - right, dockMode = rightGap >= 44 ? 'right' : 'top';
  const undoPos = dockMode === 'right' ? (rightGap < 118 ? 'above' : 'side') : 'inline';
  let tabLeft = 10, tabTop = -28;
  if (dockMode !== 'right') {
   const dismissBtn = findFrostBtn(anchorEl), dRect = isVisibleNode(dismissBtn, win, true) && isFn(dismissBtn?.getBoundingClientRect) ? safe(() => dismissBtn.getBoundingClientRect()) : null;
   const dVis = Boolean(dRect && fin(dRect.width) > 0 && fin(dRect.height) > 0);
   const dRight = dVis ? (dRect.right != null ? fin(dRect.right) : fin(dRect.left) + fin(dRect.width)) : 0;
   tabLeft = dVis ? Math.max(8, Math.round(dRight - left + 8)) : 10;
   if (left + tabLeft + 64 > safeRight - 8) tabLeft = Math.max(8, Math.round(safeRight - 8 - left - 64));
   const hasTopPair = dVis && dRect.top != null && rect.top != null && Number.isFinite(Number(dRect.top)) && Number.isFinite(Number(rect.top));
   tabTop = hasTopPair ? Math.round(Number(dRect.top) - Number(rect.top)) : -28;
  }
  const mRect = els.menu && !els.menu.hidden && isFn(els.menu.getBoundingClientRect) ? safe(() => els.menu.getBoundingClientRect()) : null;
  const mwRaw = fin(mRect?.width, 0), menuW = Math.max(168, mwRaw > 0 && mwRaw < 320 ? Math.round(mwRaw) : 168);
  if (hst.display !== '') hst.display = '';
  setA(els.host, 'data-pe-dock', dockMode);
  setA(els.host, 'data-pe-undo-pos', undoPos);
  const est = els.earWrap.style;
  if (dockMode === 'right') {
   est.left = ''; est.top = ''; est.bottom = ''; est.right = '';
  } else {
   est.left = px(tabLeft); est.top = px(tabTop); est.bottom = 'auto'; est.right = 'auto';
  }
  if (els.menu) {
   const minMenuLeft = Math.round(safeLeft + 8 - left), maxMenuLeft = Math.max(minMenuLeft, Math.round(safeRight - 8 - left - menuW));
   const clampMenuLeft = (x) => Math.max(minMenuLeft, Math.min(Math.round(x), maxMenuLeft));
   const mst = els.menu.style;
   if (dockMode === 'right') {
    if (right + 6 + menuW <= safeRight - 8) {
     mst.left = ''; mst.right = ''; mst.bottom = ''; mst.top = '';
    } else {
     mst.left = px(clampMenuLeft(rw - menuW)); mst.right = 'auto'; mst.bottom = 'calc(100% + 8px)'; mst.top = 'auto';
    }
   } else {
    mst.left = px(clampMenuLeft(tabLeft)); mst.right = 'auto'; mst.bottom = 'calc(100% + 16px)'; mst.top = 'auto';
   }
  }
  return dockMode;
 }
 // @host-compat composerEditor / composerFooter / conversationView (src/compat/host-selectors.cjs)
 const ROOT_SEL = '.surface-composer,[data-testid="agent-input-box"],[data-testid="composer-editor"]';
 const ED_SEL = '[data-lexical-editor="true"],[contenteditable="true"],textarea,div[role="textbox"][contenteditable="true"]';
 const EXCL_SEL = `[data-testid="${TID}panel"],[data-testid="${TID}suite"],[data-ag-prism-pe-owned="1"],[data-side-panel-focus-scope="true"],[data-testid="side-question-panel"],[data-testid="subagent-tab-conversation"]`;
 const isOwnNode = (n) => Boolean(n && n.nodeType === 1 && (n.id === STYLE_ID || getA(n, 'data-ag-prism-pe-owned') || getA(n, TID_ATTR).startsWith(TID) || up(n, '[data-ag-prism-pe-owned="1"]')));
 const isExcluded = (el) => Boolean(up(el, EXCL_SEL));
 // 零回流读取：__lexicalTextContent 与自有数据属性优先，绝不触发原型或探针 getter
 function readEditor(ed) {
  if (!ed) return '';
  if (isStr(ed.value)) return ed.value;
  if (isStr(ed.__lexicalTextContent)) return ed.__lexicalTextContent;
  const ownTextDesc = Object.getOwnPropertyDescriptor(ed, 'innerText');
  return ownTextDesc && isStr(ownTextDesc.value) ? ownTextDesc.value : String(ed.textContent || '').replace(/\u00a0/g, '');
 }
 function resolveCascadeId(doc, rootEl, edEl) {
  const near = (el) => (el ? getA(el, 'data-cascade-id').trim() || getA(up(el, '[data-cascade-id]'), 'data-cascade-id').trim() : '');
  return near(edEl) || near(rootEl) || getA(qOne(doc, '[data-cascade-id]'), 'data-cascade-id').trim() || 'default-main';
 }
 let contextExtractor = null;
 function setContextExtractor(fn) { if (isFn(fn)) contextExtractor = fn; }
 function extractContext(doc, rootEl, limit) {
  const fn = contextExtractor || doc?.defaultView?.__agPrismPromptEnhancerFactory?.extractCleanContext || (typeof window !== 'undefined' ? window.__agPrismPromptEnhancerFactory?.extractCleanContext : null) || G.__agPrismPromptEnhancerFactory?.extractCleanContext;
  return isFn(fn) ? fn(doc, rootEl, limit) : [];
 }
 const isValidTarget = (el, win) => Boolean(el && !isExcluded(el) && !isOwnNode(el) && isVisibleNode(el, win, false));
 function findEditorForRoot(r, win) {
  if (!r) return null;
  if (isFn(r.matches) && safe(() => r.matches(ED_SEL))) return r;
  for (const ed of qAll(r, ED_SEL)) if (isValidTarget(ed, win)) return ed;
  return null;
 }
 const rootRank = (r) => (safe(() => r.matches?.('.surface-composer')) ? 0 : getA(r, 'data-testid') === 'agent-input-box' ? 1 : 2);
 function discoverPairs(doc) {
  const pairs = [], seen = new Set(), seenEditors = new Set();
  if (!isFn(doc?.querySelectorAll)) return pairs;
  const win = doc.defaultView || null;
  const pushPair = (r, ed) => { if (!seen.has(r) && !seenEditors.has(ed)) { seen.add(r); seenEditors.add(ed); pairs.push({ root: r, editor: ed }); } };
  for (const r of [...qAll(doc, ROOT_SEL)].sort((a, b) => rootRank(a) - rootRank(b))) {
   if (isValidTarget(r, win)) { const ed = findEditorForRoot(r, win); if (ed) pushPair(r, ed); }
  }
  if (!pairs.length) for (const ed of qAll(doc, ED_SEL)) if (isValidTarget(ed, win)) pushPair(ed.parentElement || ed, ed);
  return pairs;
 }
 const isEditorTarget = (t, bus) => {
  if (!t) return false;
  if (isFn(bus?.isEditorChildListTarget)) return bus.isEditorChildListTarget(t);
  const el = t.nodeType === 1 ? t : t.nodeType === 3 ? (t.parentElement || t.parentNode) : null;
  if (!el || el.nodeType !== 1) return false;
  return el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' || el.isContentEditable === true || getA(el, 'contenteditable') === 'true' || getA(el, 'data-lexical-editor') === 'true' || Boolean(up(el, '[contenteditable="true"],[data-lexical-editor="true"]'));
 };
 function isForeignChildList(m, bus) {
  if (!m || (m.type && m.type !== 'childList') || !m.target || isOwnNode(m.target) || isEditorTarget(m.target, bus)) return false;
  const added = m.addedNodes || [], removed = m.removedNodes || [];
  return (!added.length && !removed.length) || [...added, ...removed].some((n) => !isOwnNode(n));
 }
 function createSuite(ctx) {
  const { doc } = ctx, win = ctx.win || doc?.defaultView || null;
  const mk = (tag, cls, attrs, text) => mkEl(doc, tag, cls, attrs, text);
  const tree = (tag, cls, attrs, kids) => { const n = mk(tag, cls, attrs); for (const k of kids) if (k) add(n, k); return n; };
  const host = markOwned(mk('div', 'ag-pe-root', { [TID_ATTR]: `${TID}suite`, 'data-pe-dock': 'right', 'data-pe-undo-pos': 'side', 'data-pe-state': 'idle', 'data-pe-has-draft': '0' }));
  const useShadow = isFn(host.attachShadow);
  let mount = host;
  if (useShadow) try { mount = host.attachShadow({ mode: 'open' }); } catch {}
  const styleEl = markOwned(mk('style', '', { id: STYLE_ID }, EAR_CSS));
  add(mount, styleEl);
  const earLabel = mk('span', 'ag-pe-ear-lbl');
  const earBtn = tree('button', 'ag-pe-ear', { [TID_ATTR]: `${TID}btn`, [ACT]: 'enhance', 'data-pe-state': 'idle', 'data-pe-has-draft': '0', 'aria-busy': 'false' }, [createSvgIcon(doc, 'sparkle'), earLabel]);
  const restoreLbl = mk('span', 'ag-pe-undo-lbl');
  const restoreBtn = tree('button', 'ag-pe-undo', { [TID_ATTR]: `${TID}restore`, [ACT]: 'restore' }, [createSvgIcon(doc, 'restore'), restoreLbl]);
  setHidden(restoreBtn, true);
  const earWrap = tree('div', 'ag-pe-ear-wrap', { [TID_ATTR]: `${TID}ear` }, [earBtn, restoreBtn]);
  const menuItems = PRESETS.map((p) => {
   const lbl = mk('span'), chk = createSvgIcon(doc, 'check');
   const btn = tree('button', 'ag-pe-mi', { role: 'menuitemradio', [ACT]: 'preset', [ARG]: p, 'aria-checked': 'false', 'data-on': '0' }, [lbl, chk]);
   return [p, btn, lbl, chk];
  });
  const ctxLbl = mk('span'), ctxSw = mk('span', 'ag-pe-sw', { 'aria-hidden': 'true' });
  const ctxItem = tree('button', 'ag-pe-mi', { role: 'menuitemcheckbox', [TID_ATTR]: `${TID}ctx`, [ACT]: 'toggleCtx', 'aria-checked': 'false', 'data-on': '0' }, [ctxLbl, ctxSw]);
  const aiItem = mk('button', 'ag-pe-mi', { role: 'menuitem', [TID_ATTR]: `${TID}ai`, [ACT]: 'checkAi' });
  const menu = tree('div', 'ag-pe-menu', { role: 'menu', [TID_ATTR]: `${TID}menu` }, [...menuItems.map((x) => x[1]), mk('div', 'ag-pe-sep'), ctxItem, aiItem]);
  setHidden(menu, true);
  const toast = mk('div', 'ag-pe-toast', { role: 'status', [TID_ATTR]: `${TID}toast` });
  setHidden(toast, true);
  const floatWrap = tree('div', 'ag-pe-float', null, [toast]);
  const panel = markOwned(mk('div', 'ag-pe-panel', { role: 'dialog', 'aria-modal': 'false', [TID_ATTR]: `${TID}panel` }));
  const noticeEl = mk('div', 'ag-pe-notice', { [TID_ATTR]: `${TID}notice`, 'data-tone': 'warn' });
  const previewEl = mk('pre', 'ag-pe-preview', { [TID_ATTR]: `${TID}content` });
  const replaceBtn = mk('button', 'ag-pe-pri', { [TID_ATTR]: `${TID}replace`, [ACT]: 'replace' });
  const copyBtn = mk('button', 'ag-pe-btn', { [TID_ATTR]: `${TID}copy`, [ACT]: 'copy' });
  const closeBtn = mk('button', 'ag-pe-btn', { [TID_ATTR]: `${TID}close`, [ACT]: 'close' });
  const safetyBar = tree('div', 'ag-pe-bar', null, [replaceBtn, copyBtn, closeBtn]);
  add(mount, floatWrap); add(mount, earWrap); add(mount, menu);
  const els = { host, mount, styleEl, earWrap, earBtn, restoreBtn, menu, toast, floatWrap, panel, noticeEl, previewEl, replaceBtn, copyBtn, closeBtn };
  if (isFn(ctx.trackListener)) {
   ctx.trackListener(mount, 'pointerdown', (ev) => {
    if (up(ev?.target, `[${ACT}],.ag-pe-menu,.ag-pe-ear-wrap,.ag-pe-panel`)) ev.preventDefault?.();
   });
   ctx.trackListener(mount, 'contextmenu', (ev) => {
    if (!up(ev?.target, `[data-testid="${TID}btn"],.ag-pe-ear-wrap`)) return;
    ev.preventDefault?.(); ev.stopPropagation?.();
    ctx.onAction('toggleMenu', '');
   });
   ctx.trackListener(mount, 'click', (ev) => {
    const t = up(ev?.target, `[${ACT}]`);
    if (!t) return;
    ev.preventDefault?.(); ev.stopPropagation?.();
    ctx.onAction(getA(t, ACT), getA(t, ARG));
   });
  }
  const presetKey = (p) => `p${p[0].toUpperCase()}${p.slice(1)}`;
  const syncCardMount = (card) => {
   if (!card) { if (panel.parentNode === floatWrap) remChild(floatWrap, panel); return; }
   if (panel.parentNode !== floatWrap) add(floatWrap, panel);
  };
  const render = (st) => {
   const l = st.labels || {}, run = Boolean(st.running), pState = run ? 'running' : 'idle';
   const hd = st.hasDraft ? '1' : '0';
   setA(host, 'data-pe-state', pState); setA(earBtn, 'data-pe-state', pState);
   setA(host, 'data-pe-has-draft', hd); setA(earBtn, 'data-pe-has-draft', hd);
   setA(earBtn, 'aria-busy', String(run));
   setText(earLabel, run ? (l.loading || '...') : (l.button || ''));
   setTip(earBtn, run ? (l.loadingTitle || l.loading || '') : (l.buttonTitle || ''));
   setText(restoreLbl, l.restore || ''); setTip(restoreBtn, l.restoreTitle || l.restore || '');
   setHidden(restoreBtn, !st.canRest);
   setHidden(menu, !st.menuOpen);
   for (const [p, btn, lbl, chk] of menuItems) {
    const on = st.preset === p;
    setText(lbl, l[presetKey(p)] || p);
    setA(btn, 'aria-checked', String(on)); setA(btn, 'data-on', on ? '1' : '0');
    setHidden(chk, !on);
   }
   setText(ctxLbl, l.ctxRecent || ''); setA(ctxItem, 'aria-checked', String(Boolean(st.ctxOn)));
   setA(ctxItem, 'data-on', st.ctxOn ? '1' : '0');
   setText(aiItem, l.eCheckAi || '');
   setText(toast, st.toast || ''); setHidden(toast, !st.toast);
   const card = st.card || null;
   syncCardMount(card);
   if (card) {
    clearEl(panel);
    if (card.kind === 'error') {
     setA(panel, 'data-tone', 'error');
     add(panel, buildErrorBlock(doc, l, card.errorCode, card.errorText));
    } else {
     setA(panel, 'data-tone', 'warn');
     setText(noticeEl, card.notice || ''); setHidden(noticeEl, !card.notice);
     setText(previewEl, card.enhanced || '');
     setText(replaceBtn, l.replace || ''); setText(copyBtn, st.copied ? (l.copied || '') : (l.copy || '')); setText(closeBtn, l.close || '');
     add(panel, noticeEl); add(panel, previewEl); add(panel, safetyBar);
    }
   }
  };
  let curTheme = detectTheme(doc), dockMode = 'right', themeObs = null, positionRaf = 0, pendingAnchor = null, claimedAnchor = null, restoreAnchorPos = null;
  const applyTheme = () => { curTheme = detectTheme(doc); setA(host, 'data-pe-theme', curTheme); };
  function syncAnchorHost(anchorEl) {
   if (anchorEl !== claimedAnchor) {
    if (restoreAnchorPos) { restoreAnchorPos(); restoreAnchorPos = null; }
    claimedAnchor = anchorEl || null;
    if (claimedAnchor && (isFn(claimedAnchor.insertBefore) || isFn(claimedAnchor.appendChild))) restoreAnchorPos = claimRelPos(win, claimedAnchor);
   }
   const hasIns = isFn(anchorEl?.insertBefore), intoAnchor = hasIns || isFn(anchorEl?.appendChild), target = intoAnchor ? anchorEl : doc.body || doc.documentElement;
   if (target && (host.parentNode !== target || (hasIns && target.firstChild !== host))) {
    if (host.parentNode && host.parentNode !== target) safe(() => host.remove?.());
    if (hasIns) target.insertBefore(host, target.firstChild || null); else add(target, host);
    if ('isConnected' in host && target.isConnected !== false) safe(() => { host.isConnected = true; });
   }
  }
  const positionTo = (anchorEl) => { applyTheme(); syncAnchorHost(anchorEl); dockMode = positionSuite(els, anchorEl, win, doc); };
  const layout = () => { if (!positionRaf) return; positionRaf = 0; positionTo(pendingAnchor); };
  const bindTheme = () => {
   const MO = win?.MutationObserver || G.MutationObserver || null;
   if (!isFn(MO) || themeObs) return;
   const targets = [doc.documentElement, doc.body].filter((n, i, a) => Boolean(n && a.indexOf(n) === i));
   if (!targets.length) return;
   themeObs = new MO(applyTheme);
   for (const tg of targets) safe(() => themeObs.observe(tg, { attributes: true, attributeFilter: ['class', 'data-ag-cs-theme', 'data-theme'] }));
  };
  const mountSuite = (anchorEl) => { applyTheme(); positionTo(anchorEl); bindTheme(); };
  const unmountSuite = () => {
   if (positionRaf) { safe(() => (isFn(win?.cancelAnimationFrame) ? win.cancelAnimationFrame(positionRaf) : clearTimeout(positionRaf))); positionRaf = 0; }
   safe(() => themeObs?.disconnect()); themeObs = null;
   restoreAnchorPos?.(); restoreAnchorPos = null; claimedAnchor = null;
   safe(() => host.remove()); clearEl(mount);
  };
  const schedulePosition = (anchorEl) => {
   pendingAnchor = anchorEl;
   if (positionRaf) return;
   const raf = isFn(win?.requestAnimationFrame) ? win.requestAnimationFrame : null;
   positionRaf = raf ? raf(layout) : setTimeout(layout, 16);
   if (!raf) positionRaf?.unref?.();
  };
  return {
   els, useShadow, render, mount: mountSuite, unmount: unmountSuite, schedulePosition, positionTo,
   get theme() { return curTheme; },
   get dockMode() { return dockMode; },
  };
 }
 const api = Object.freeze({
  EAR_CSS, createSuite, buildErrorBlock, sanitizeEnhancedText, setHidden, markOwned, mkEl, createSvgIcon,
  ICONS, PRESETS, isOwnNode, isForeignChildList, readEditor, resolveCascadeId, setContextExtractor, extractContext, discoverPairs, findFrostBtn, findClipAncestors,
 });
 G.__agPrismPromptEnhancerPanelFactory = api;
 if (typeof window !== 'undefined' && window && window !== G) window.__agPrismPromptEnhancerPanelFactory = api;
 if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
