// 共享外部 Telemetry DOM 恢复片段生成器（L1 纯静态字符串构建器，统一 teardown / channel-teardowns / builders-telemetry）
'use strict';

const EXTERNAL_PULSE_BAR_SEL = '#ag-pulse-status-bar,[data-ag-pulse-bar="true"]';
const PRISM_PULSE_HOST_SEL = `#ag-prism-pulse-bar,[data-ag-prism-pulse-bar],[data-ag-prism-fallback="1"],${EXTERNAL_PULSE_BAR_SEL}`;
const PULSE_SHADOW_STYLE_SEL = 'style[data-pv-static="1"],style[data-pt="1"],style[data-ag-cs-pulse-style="1"],[data-ag-cs-pulse-injected="1"]';
const PULSE_SHADOW_MF_SEL = '[data-pv-mf="1"]';
const HIDDEN_EXT_SEL = '[data-ag-prism-hidden="1"]';
const HIDDEN_STYLE_PROPS = Object.freeze([
  'display',
  'position',
  'left',
  'top',
  'width',
  'height',
  'opacity',
  'pointer-events',
  'visibility',
  'overflow',
]);

const SAFE_JS_REF_RE = /^[A-Za-z_$][A-Za-z0-9_$.]*$/;

function assertSafeJsRef(name, fallback = '') {
  const s = String(name || '');
  if (!s) return fallback;
  if (!SAFE_JS_REF_RE.test(s)) {
    throw new Error(`Invalid JS identifier reference: ${s}`);
  }
  return s;
}

function serializeJsonForEval(val) {
  const raw = JSON.stringify(val === undefined ? null : val);
  return String(raw).replace(/[<>/\u2028\u2029]/g, (ch) =>
    `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`
  );
}

function buildExternalPulseShadowCleanupSnippet({
  docRef = 'document',
  queryAllFn = '',
  includePrismHostAttrs = false,
  fallbackSelector = '[data-ag-prism-fallback="1"]',
  wrapTry = false,
} = {}) {
  const safeDocRef = assertSafeJsRef(docRef, 'document');
  const safeQueryAllFn = assertSafeJsRef(queryAllFn, '');
  const hostSel = includePrismHostAttrs ? PRISM_PULSE_HOST_SEL : EXTERNAL_PULSE_BAR_SEL;
  const hostBody = includePrismHostAttrs
    ? `if(host?.id!=='ag-pulse-status-bar'&&host?.getAttribute?.('data-ag-pulse-bar')!=='true'){host?.removeAttribute?.('data-t');host?.removeAttribute?.('data-wide')}`
    : '';
  const idList = includePrismHostAttrs ? `['ag-prism-pulse-bar','ag-pulse-status-bar']` : `['ag-pulse-status-bar']`;
  const attrSel = includePrismHostAttrs ? '[data-ag-prism-pulse-bar],[data-ag-prism-fallback="1"],[data-ag-pulse-bar="true"]' : '[data-ag-pulse-bar="true"]';
  const collectHosts = safeQueryAllFn
    ? `const _hs=new Set();for(const _id of ${idList}){const _n=${safeDocRef}?.getElementById?.(_id);if(_n)_hs.add(_n)}for(const _n of ${safeQueryAllFn}(${safeDocRef},${serializeJsonForEval(attrSel)}))_hs.add(_n);`
    : `const _hs=new Set();for(const _id of ${idList}){const _n=${safeDocRef}?.getElementById?.(_id);if(_n)_hs.add(_n)}${safeDocRef}.querySelectorAll?.(${serializeJsonForEval(attrSel)})?.forEach?.((_n)=>_hs.add(_n));`;
  if (safeQueryAllFn) {
    const fbStmt = fallbackSelector
      ? `for(const node of ${safeQueryAllFn}(${safeDocRef},${serializeJsonForEval(fallbackSelector)}))node.remove();`
      : '';
    const inner = `${fbStmt}${collectHosts}for(const host of _hs){${hostBody}const shadowRoot=host.shadowRoot;for(const node of ${safeQueryAllFn}(shadowRoot,${serializeJsonForEval(PULSE_SHADOW_STYLE_SEL)}))node.remove();for(const node of ${safeQueryAllFn}(shadowRoot,${serializeJsonForEval(PULSE_SHADOW_MF_SEL)})){node.removeAttribute?.('data-pv-mf');if(node.hidden)node.hidden=!1}}`;
    return wrapTry ? `try{${inner}}catch{}` : inner;
  }
  const shadowClean = `${hostBody}host?.shadowRoot?.querySelectorAll?.(${serializeJsonForEval(PULSE_SHADOW_STYLE_SEL)})?.forEach?.((n)=>n.remove());host?.shadowRoot?.querySelectorAll?.(${serializeJsonForEval(PULSE_SHADOW_MF_SEL)})?.forEach?.((n)=>{n.removeAttribute?.('data-pv-mf');if(n.hidden)n.hidden=false});`;
  const hostLoop = `{${collectHosts}_hs.forEach((host)=>{${shadowClean}});}`;
  const fbLoop = fallbackSelector
    ? `${safeDocRef}.querySelectorAll?.(${serializeJsonForEval(fallbackSelector)})?.forEach?.((n)=>n.remove());`
    : '';
  const body = includePrismHostAttrs
    ? `${wrapTry ? `try{${hostLoop}}catch{}` : hostLoop}${wrapTry ? `try{${fbLoop}}catch{}` : fbLoop}`
    : `${fbLoop}${hostLoop}`;
  return body;
}

function buildHiddenExternalRestoreSnippet({
  docRef = 'document',
  queryAllFn = '',
  hiddenPropsVar = '',
  camelFallback = true,
  wrapTry = false,
} = {}) {
  const safeDocRef = assertSafeJsRef(docRef, 'document');
  const safeQueryAllFn = assertSafeJsRef(queryAllFn, '');
  const propsExpr = hiddenPropsVar ? assertSafeJsRef(hiddenPropsVar) : serializeJsonForEval(HIDDEN_STYLE_PROPS);
  if (!camelFallback && safeQueryAllFn) {
    const inner = `for(const extBar of ${safeQueryAllFn}(${safeDocRef},${serializeJsonForEval(HIDDEN_EXT_SEL)})){extBar.removeAttribute('data-ag-prism-hidden');const styleObj=extBar.style,origPrefix='data-ag-prism-orig-',origStyleJson=extBar.getAttribute?.(origPrefix+'st'),origDisplay=extBar.getAttribute?.('data-ag-prism-orig-disp'),origPosition=extBar.getAttribute?.(origPrefix+'pos');if(styleObj){for(const prop of ${propsExpr})styleObj.removeProperty?.(prop);let restoredFromJson=0;if(origStyleJson)try{for(const[prop,val,pri]of JSON.parse(origStyleJson))if(prop){restoredFromJson=1;styleObj.setProperty?.(prop,val??'',pri||'')}}catch{}if(!restoredFromJson){origDisplay&&styleObj.setProperty?.('display',origDisplay,'');origPosition&&styleObj.setProperty?.('position',origPosition,'')}}for(const suffix of['st','disp','pos'])extBar.removeAttribute?.(origPrefix+suffix)}`;
    return wrapTry ? `try{${inner}}catch{}` : inner;
  }
  const camelClear = camelFallback
    ? `else{st.display=st.position=st.left=st.top=st.width=st.height=st.opacity=st.pointerEvents=st.visibility=st.overflow=''}`
    : '';
  const camelSet = camelFallback
    ? `else st[p.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v`
    : '';
  const camelOd = camelFallback ? `else st.display=od` : '';
  const camelOp = camelFallback ? `else st.position=op` : '';
  const body = `el.removeAttribute('data-ag-prism-hidden');const os=el.getAttribute?.('data-ag-prism-orig-st'),od=el.getAttribute?.('data-ag-prism-orig-disp'),op=el.getAttribute?.('data-ag-prism-orig-pos'),st=el.style;if(st){if(typeof st.removeProperty==='function'){${propsExpr}.forEach((p)=>st.removeProperty(p))}${camelClear}let restored=false;if(os){try{const arr=JSON.parse(os);if(Array.isArray(arr)){restored=true;arr.forEach((item)=>{if(!Array.isArray(item)||!item[0])return;const p=String(item[0]),v=String(item[1]??''),pri=String(item[2]||'');if(typeof st.setProperty==='function')st.setProperty(p,v,pri);${camelSet}})}}catch{}}if(!restored){if(od){if(typeof st.setProperty==='function')st.setProperty('display',od,'');${camelOd}}if(op){if(typeof st.setProperty==='function')st.setProperty('position',op,'');${camelOp}}}}if(os!==null&&os!==undefined)el.removeAttribute?.('data-ag-prism-orig-st');if(od!==null&&od!==undefined)el.removeAttribute?.('data-ag-prism-orig-disp');if(op!==null&&op!==undefined)el.removeAttribute?.('data-ag-prism-orig-pos');`;
  const loop = `${safeDocRef}.querySelectorAll?.(${serializeJsonForEval(HIDDEN_EXT_SEL)})?.forEach?.((el)=>{${body}});`;
  return wrapTry ? `try{${loop}}catch{}` : loop;
}

module.exports = {
  EXTERNAL_PULSE_BAR_SEL,
  HIDDEN_STYLE_PROPS,
  buildExternalPulseShadowCleanupSnippet,
  buildHiddenExternalRestoreSnippet,
};
