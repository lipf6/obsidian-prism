// Obsidian Prism -- Ch27 Inline Image Gallery & Frosted Glass Lightbox (vendor/codex-flow/codex-flow-gallery.js)
// Zero disk-path leakage in DOM (opaque 128-bit mediaId only), <360,000 px blob thumbs (bypasses Ch26), 0 innerHTML.
(function(root){
'use strict';
const G=root||(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);
if(!G)return;

const PORTAL_ID='ag-prism-overlay-portal',MAX_VISIBLE_THUMBS=6,AUTO_EXPAND_RECENT_TURNS=2,THUMB_MAX_DIM=640,MAX_THUMB_PIXELS=340000,RPC_TIMEOUT_MS=5500,MAX_CACHE=128;
const EXT='(?:png|jpe?g|webp|gif|bmp|avif|svg)',IMAGE_EXT_RE=new RegExp(`\\.${EXT}(?:$|[?#])`,'i'),SL='A-Za-z0-9_\\u0080-\\uFFFF@+',SEG=`[${SL}-][${SL}().-]*`;
const qBr=(q)=>`(?<=${q})(?!https?:|data:|blob:)(?:[A-Za-z]:[\\\\/]|(?:\\.{1,2}|~)?\\/|[^\\s${q}<>|?*:\\r\\n\\\\/]+[\\\\/])[^${q}<>|?*:\\r\\n]+\\.${EXT}(?=${q})`;
const BARE_IMG_RE=new RegExp(`(?:${qBr('"')}|${qBr("'")}|${qBr('`')}|(?<![A-Za-z0-9_])[A-Za-z]:[\\\\/][^\\s<>"'|?*:\\r\\n]+\\.${EXT}|(?<![${SL}):\\/.-])(?:\\.{1,2}\\/|~\\/|\\/(?![\\/\\s])|${SEG}\\/)(?:${SEG}\\/)*${SEG}\\.${EXT})(?=$|[\\s.,;:!?)\\]>"'\`])`,'gi');
const SVG_EXT_RE=/\.svg(?:$|[?#])/i,SVG_NS='http://www.w3.org/2000/svg',STATIC_ART_RE=/^(?:https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?)?\/static\/artifacts\//i;
const NO_TR='translate:no,data-no-translate:true,data-ag-localization-skip:true,data-agy-no-translate:true,data-antigravity-zh-skip:1,data-ag-no-i18n:,data-agi18n-ignore:true,data-ag-owned:1'.split(',').map((s)=>s.split(':'));
const ICONS={
img:['M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z','M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z','M21 15l-5-5L5 21'],
chev:['M6 9l6 6 6-6'],close:['M18 6L6 18','M6 6l12 12'],ext:['M15 3h6v6','M10 14L21 3','M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'],
prev:['M15 18l-6-6 6-6'],next:['M9 18l6-6-6-6'],plus:['M12 5v14','M5 12h14'],minus:['M5 12h14'],
quote:['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],copy:['M9 9h11v11H9z','M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
folder:['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z'],check:['M20 6L9 17l-5-5'],
};

const St=String,isA=Array.isArray,isFn=(v)=>typeof v==='function',isStr=(v)=>typeof v==='string',isObj=(v)=>Boolean(v&&typeof v==='object');
const safe=(f)=>{try{return f();}catch{}},stopEv=(e)=>{e?.preventDefault?.();e?.stopPropagation?.();},live=(e)=>e?.isConnected!==false;
const ga=(e,k)=>e?.getAttribute?.(k)??null,sa=(e,k,v)=>e.setAttribute(k,v),qs=(e,s)=>e?.querySelector?.(s)||null,qsa=(e,s)=>e?.querySelectorAll?.(s)||[];
const on=(e,ev,fn,o)=>e?.addEventListener?.(ev,fn,o),off=(e,ev,fn,o)=>e?.removeEventListener?.(ev,fn,o),clearKids=(e)=>{while(e.firstChild)e.removeChild(e.firstChild);};
const markOwned=(el)=>{if(isFn(el?.setAttribute))for(let i=0;i<NO_TR.length;i++)sa(el,NO_TR[i][0],NO_TR[i][1]);return el;};
const isDirectStaticUrl=(raw)=>STATIC_ART_RE.test(St(raw||'').trim());

function safeBasename(raw){
const p=St(raw||'').split(/[?#]/)[0].split(/[\\/]+/).filter(Boolean);
return(p[p.length-1]||'image').slice(0,96);
}
function normalizePathUri(raw){
if(!isStr(raw))return '';
let s=raw.trim();
if(!s)return '';
if(/^(?:file|vscode-file|antigravity-ide):/i.test(s)){
s=s.replace(/^(?:file|vscode-file|antigravity-ide):\/\/(?:file\/)?/i,'');
try{s=decodeURIComponent(s);}catch{}
if(/^\/[A-Za-z]:/.test(s))s=s.slice(1);
}
return s.split(/[?#]/)[0];
}
function canonPathKey(p){return normalizePathUri(p).replace(/\\/g,'/').replace(/^([A-Za-z]):/,(_,d)=>d.toLowerCase()+':');}
function isLocalImagePath(raw){const s=normalizePathUri(raw);return Boolean(s&&!/^(?:https?|data|blob):/i.test(s)&&!isDirectStaticUrl(s)&&IMAGE_EXT_RE.test(s));}
function extractMetaCandidates(meta){
const out=[];
if(!isObj(meta))return out;
const wsRoot=isStr(meta.workspaceRoot)?meta.workspaceRoot:'',cid=isStr(meta.cascadeId)?meta.cascadeId:'';
const pushP=(u)=>{if(isLocalImagePath(u))out.push({kind:'path',path:normalizePathUri(u),workspaceRoot:wsRoot,cascadeId:cid});};
for(const k of['absolutePathUri','uri','filePath','path','screenshotUri','screenshotPath'])pushP(meta[k]);
if(isA(meta.uris))for(const u of meta.uris)pushP(u);
if(isA(meta.media))for(const m of meta.media){
if(!isObj(m))continue;
if(isLocalImagePath(m.uri))pushP(m.uri);
else if(isStr(m.data)&&m.data.length>16)out.push({kind:'inline',mimeType:St(m.mimeType||'image/png'),data:m.data,name:safeBasename(m.uri||'generated.png')});
}
const gm=meta.generatedMedia;
if(isObj(gm)){pushP(gm.uri);if(isA(gm.uris))for(const u of gm.uris)pushP(u);}
const inl=meta.inlineData||gm?.inlineData;
if(isObj(inl)&&isStr(inl.data)&&inl.data.length>16)out.push({kind:'inline',mimeType:St(inl.mimeType||'image/png'),data:inl.data,name:St(inl.name||'generated.png')});
return out;
}
function mkSvg(doc,paths,sz=14){
if(!isFn(doc?.createElementNS))return doc.createElement('span');
const svg=doc.createElementNS(SVG_NS,'svg');
for(const[k,v]of[['width',sz],['height',sz],['viewBox','0 0 24 24'],['fill','none'],['stroke','currentColor'],['stroke-width',1.65],['stroke-linecap','round'],['stroke-linejoin','round'],['aria-hidden',true]])sa(svg,k,St(v));
for(const d of paths){const p=doc.createElementNS(SVG_NS,'path');sa(p,'d',d);svg.appendChild(p);}
return svg;
}
function base64ToBlob(b64,mimeType,win){
try{
const atobFn=win?.atob||(typeof atob==='function'?atob:null),BlobCtor=win?.Blob||(typeof Blob==='function'?Blob:null);
if(!atobFn||!BlobCtor)return null;
const bin=atobFn(b64),bytes=new Uint8Array(bin.length);
for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
return new BlobCtor([bytes],{type:mimeType||'image/png'});
}catch{return null;}
}

function createCodexFlowGallery(opts={}){
const win=opts.win||opts.window||(typeof window!=='undefined'?window:G);
const doc=opts.doc||opts.document||win?.document||(typeof document!=='undefined'?document:null);
const i18n=opts.i18n||G.__agPrismCodexFlowI18n||(typeof module==='object'&&typeof require==='function'?require('./codex-flow-i18n.js'):null);
const getLang=isFn(opts.getLang)?opts.getLang:()=>(i18n?i18n.resolveLang(doc,win,opts.config):'en');
const tr=(k,v)=>(i18n?i18n.t(getLang(),k,v):k);

let dead=false,reqSeq=1,lastCid='',lbClean=null,prevTurns=[];
const pRpc=new Map(),mCache=new Map(),regIds=new Set(),tBlobs=new Set(),eBlobs=new Set(),mById=new Map(),nMap=new WeakMap(),inHyd=new Map(),fKeys=new Set();
const getCreateBmp=()=>win?.createImageBitmap||(typeof createImageBitmap==='function'?createImageBitmap:null);
const cvToBlob=(cv,mime,q)=>new Promise((r)=>{try{cv.toBlob((b)=>r(b||null),mime,q);}catch{r(null);}});

const mk=(tag,cls,txt,...kids)=>{
const el=doc.createElement(tag);
if(cls)el.className=cls;
if(txt!=null)el.textContent=St(txt);
for(let i=0;i<kids.length;i++)if(kids[i])el.appendChild(kids[i]);
return el;
};
const mkBtn=(cls,label,icon,sz,onClick)=>{
const b=mk('button',cls);b.type='button';
if(label){sa(b,'title',label);sa(b,'aria-label',label);}
if(icon)b.appendChild(mkSvg(doc,ICONS[icon],sz||13));
if(onClick){on(b,'pointerdown',stopEv);on(b,'mousedown',stopEv);on(b,'click',(ev)=>{stopEv(ev);onClick(ev);});}
return b;
};
const bindNode=(el,item)=>{
if(!el||!item)return;
nMap.set(el,item);
if(item.mediaId){sa(el,'data-ag-cf-media-id',item.mediaId);mById.set(item.mediaId,item);}
if(item.kind==='direct'&&item.directUrl&&!/^file:/i.test(item.directUrl))sa(el,'data-ag-cf-full',item.directUrl);
};

const getUrlApi=()=>win?.URL||(typeof URL!=='undefined'?URL:null);
function mkBlobUrl(blob){
if(dead)return '';
const U=getUrlApi();
if(!blob||!isFn(U?.createObjectURL))return '';
return safe(()=>{const u=U.createObjectURL(blob);if(u)tBlobs.add(u);return u;})||'';
}
function revokeAllBlobs(){
const U=getUrlApi();
if(isFn(U?.revokeObjectURL))for(const u of tBlobs)safe(()=>U.revokeObjectURL(u));
tBlobs.clear();eBlobs.clear();
}
function onRpcResolve(reqId,res){
const e=pRpc.get(reqId);
if(!e)return;
pRpc.delete(reqId);
if(e.timer)clearTimeout(e.timer);
safe(()=>e.resolve(res||null));
}
if(win)safe(()=>{win.__agPrismCodexMediaResolve=onRpcResolve;});

function callMediaRpc(payload){
if(dead||!isFn(win?.__agPrismCodexMediaRpc))return Promise.resolve(null);
safe(()=>{win.__agPrismCodexMediaResolve=onRpcResolve;});
const reqId=reqSeq++;
return new Promise((resolve)=>{
const timer=setTimeout(()=>{if(pRpc.delete(reqId))resolve({ok:false,error:'timeout'});},RPC_TIMEOUT_MS);
pRpc.set(reqId,{resolve,timer});
try{win.__agPrismCodexMediaRpc(JSON.stringify({reqId,...payload}));}
catch{const h=pRpc.get(reqId);if(h){pRpc.delete(reqId);clearTimeout(h.timer);}resolve({ok:false,error:'rpc_error'});}
});
}
function revokeRegisteredMedia(){
if(!regIds.size)return;
const ids=[...regIds];
regIds.clear();mCache.clear();mById.clear();
if(isFn(win?.__agPrismCodexMediaRpc))safe(()=>win.__agPrismCodexMediaRpc(JSON.stringify({reqId:reqSeq++,action:'revoke',mediaIds:ids})));
}
function chkConv(){
let cid=St(safe(()=>win?.__agPrismHostLsBridge?.readCascadeId?.())||'');
if(!cid)cid=St(safe(()=>ga(qs(doc,'[data-cascade-id]'),'data-cascade-id'))||'');
if(cid&&lastCid&&cid!==lastCid){prevTurns=[];closeLightbox();revokeAllBlobs();mCache.clear();mById.clear();inHyd.clear();fKeys.clear();revokeRegisteredMedia();}
if(cid)lastCid=cid;
return cid;
}

const USER_MEDIA_EXCL='[data-testid="user-message-media-scroll"],[data-testid="user-message"],[data-testid="user-message-bubble"]';
const isInUserZone=(el)=>Boolean(el?.closest?.(USER_MEDIA_EXCL));
function resolveFallbackWsRoot(turnEl){
return St(safe(()=>win?.__agPrismHostLsBridge?.readTurnMeta?.(turnEl)?.workspaceRoot)||ga(doc?.documentElement,'data-workspace-root')||safe(()=>win?.__agPrismOmni?.getState?.()?.workspaceRoot)||'').trim();
}

function collectTurnImages(turnEl){
if(!turnEl||!isFn(turnEl.querySelectorAll))return[];
const items=[],seen=new Set(),bridge=win?.__agPrismHostLsBridge;
const addUniq=(k,e)=>{if(k&&!seen.has(k)){seen.add(k);e.canonKey=k;items.push(e);}};
let turnCid='';
try{turnCid=St(bridge?.readTurnMeta?.(turnEl)?.cascadeId||'').trim();}catch{}
const fallbackWs=resolveFallbackWsRoot(turnEl);
const addDirect=(rawUrl,sourceEl)=>addUniq('src:'+rawUrl.slice(0,96)+':'+rawUrl.length,{kind:'direct',directUrl:rawUrl,displayName:safeBasename(rawUrl),isSvg:/^data:image\/svg/i.test(rawUrl)||SVG_EXT_RE.test(rawUrl),sourceEl});
const addLocalPath=(rawPath,wsRoot,sourceEl,itemCid)=>{
if(isDirectStaticUrl(rawPath)){addDirect(St(rawPath).trim(),sourceEl);return;}
if(!isLocalImagePath(rawPath))return;
const p=normalizePathUri(rawPath);
addUniq('p:'+canonPathKey(p),{kind:'path',path:p,workspaceRoot:wsRoot||'',cascadeId:itemCid||turnCid||'',displayName:safeBasename(p),isSvg:SVG_EXT_RE.test(p),sourceEl});
};
const stepNodes=qsa(turnEl,'[data-testid="view-file-step"],[data-testid="tool-call-row"],[data-ag-tool-row="1"],[data-testid="entity-pill"],button.inline-pill,.inline-pill[data-uri],.inline-pill[title],a[href]');
for(let i=0;i<stepNodes.length;i++){
const el=stepNodes[i];
if(!el||el.closest?.('.ag-cf-gallery')||isInUserZone(el))continue;
if(el.tagName==='A'){
const href=St(ga(el,'href')||'');
if(isDirectStaticUrl(href)&&IMAGE_EXT_RE.test(href)){addDirect(href.trim(),el);continue;}
if(!/^(?:file|vscode-file|antigravity-ide):/i.test(href))continue;
}
let stepCid=turnCid;
if(bridge&&isFn(bridge.readStepMeta)){
let meta=null;try{meta=bridge.readStepMeta(el);}catch{}
if(isStr(meta?.cascadeId)&&meta.cascadeId)stepCid=meta.cascadeId;
for(const c of extractMetaCandidates(meta)){
if(c.kind==='path')addLocalPath(c.path,c.workspaceRoot||fallbackWs,el,c.cascadeId||stepCid);
else addUniq('inl:'+c.data.slice(0,32)+':'+c.data.length,{kind:'inline',mimeType:c.mimeType,data:c.data,displayName:safeBasename(c.name),isSvg:/svg/i.test(c.mimeType),sourceEl:el});
}
}
addLocalPath(ga(el,'data-uri')||ga(el,'data-path')||ga(el,'href')||ga(el,'title')||'',fallbackWs,el,stepCid);
}
const proseNodes=qsa(turnEl,'[data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="worked-for-collapsible"],[data-testid="tool-group-collapsible"]');
for(let i=0;i<proseNodes.length;i++){
const box=proseNodes[i];
if(!box||box.closest?.('.ag-cf-gallery')||isInUserZone(box))continue;
const txt=St(box.textContent||'');
if(!txt||txt.length>32000||!/\.(?:png|jpe?g|webp|gif|bmp|avif|svg)\b/i.test(txt))continue;
BARE_IMG_RE.lastIndex=0;
let m;while((m=BARE_IMG_RE.exec(txt))!==null)addLocalPath(m[0],fallbackWs,box,turnCid);
}
const imgs=qsa(turnEl,'img');
for(let i=0;i<imgs.length;i++){
const img=imgs[i];
if(!img||img.closest?.('.ag-cf-gallery')||isInUserZone(img))continue;
const src=St(ga(img,'src')||img.src||'').trim(),isStatic=isDirectStaticUrl(src);
if(!src||(!isStatic&&!src.startsWith('data:image/')&&!src.startsWith('blob:')&&!src.startsWith('http://127.0.0.1')))continue;
let inTarget=isStatic?Boolean(img.closest?.('[data-testid="worked-for-collapsible"],[data-testid="tool-group-collapsible"]')):false;
for(let cur=img.parentElement,d=0;!isStatic&&!inTarget&&cur&&cur!==turnEl&&d<10;cur=cur.parentElement,d++){
if(/generate|media|browser|subagent|screenshot|view-file/.test(St(ga(cur,'data-testid')||'').toLowerCase()))inTarget=true;
}
if(inTarget)addUniq('src:'+src.slice(0,96)+':'+src.length,{kind:'direct',directUrl:src,displayName:safeBasename(ga(img,'alt')||(isStatic?src:'screenshot.png')),isSvg:/^data:image\/svg/i.test(src)||SVG_EXT_RE.test(src),sourceEl:img});
}
return items;
}

async function fetchBlob(url){
const f=win?.fetch||(typeof fetch==='function'?fetch:null);
if(!url||!isFn(f))return null;
try{const r=await f(url,{credentials:'omit'});return r?.ok?await r.blob():null;}catch{return null;}
}
const itemCacheKey=(it,cid)=>(it.kind==='inline'||it.kind==='direct')?(it.canonKey||(it.kind==='inline'?'inl:'+St(it.data||'').slice(0,32)+':'+St(it.data||'').length:'src:'+St(it.directUrl||'').slice(0,96)+':'+St(it.directUrl||'').length)):((it.cascadeId||cid||'')+'|'+it.path);

async function registerSinglePath(item,cid){
const effCid=item.cascadeId||cid||lastCid||'',rpcReq={action:'register',paths:[item.path],cascadeId:effCid},wsRoot=item.workspaceRoot||resolveFallbackWsRoot(item.sourceEl);
if(wsRoot)rpcReq.workspaceRoot=wsRoot;
let resp=await callMediaRpc(rpcReq),rec=isA(resp?.items)?resp.items[0]:null;
if(!dead&&(!resp||!resp.ok||resp.error==='timeout'||resp.error==='rpc_error'||rec?.code==='media_server_unavailable')&&!item._rpcRetried){
item._rpcRetried=true;resp=await callMediaRpc(rpcReq);rec=isA(resp?.items)?resp.items[0]:null;
}
return{resp,rec,effCid};
}

function ensureFullBlobUrl(item){
if(dead||!item)return Promise.resolve('');
if(item.fullBlobUrl)return Promise.resolve(item.fullBlobUrl);
if(item._fullPromise)return item._fullPromise;
const url=item.httpUrl;
if((!url||!/^http:\/\/127\.0\.0\.1/i.test(url))&&!(item.kind==='path'&&item.path&&!item._fullRetried))return Promise.resolve(item.fullUrl||item.thumbUrl||'');
const cid=item._cid||item.cascadeId||lastCid,ck=item._cacheKey||itemCacheKey(item,cid);
const run=(async()=>{
let blob=url?await fetchBlob(url):null;
if(dead)return '';
if(!blob&&item.kind==='path'&&item.path&&!item._fullRetried){
item._fullRetried=true;mCache.delete(ck);
const{resp,rec}=await registerSinglePath(item,cid);
if(dead)return '';
if(resp?.ok&&rec&&rec.ok!==false&&rec.mediaId&&rec.url){
regIds.add(rec.mediaId);item.mediaId=rec.mediaId;item.httpUrl=rec.url;mById.set(rec.mediaId,item);
cachePut(ck,{mediaId:rec.mediaId,url:rec.url,mimeType:rec.mimeType||item.mimeType,isSvg:Boolean(rec.isSvg||item.isSvg),thumbUrl:item.thumbUrl||''});
blob=await fetchBlob(rec.url);
if(dead)return '';
}
}
if(!blob)return '';
const u=mkBlobUrl(blob);
if(!u)return '';
if(item.fullBlobUrl){rvBlob(u);return item.fullBlobUrl;}
item.fullBlobUrl=u;item.fullUrl=u;
if(item.path){const c=mCache.get(ck);if(c)c.fullBlobUrl=u;}
return u;
})();
item._fullPromise=run;
return run.finally(()=>{if(item._fullPromise===run)item._fullPromise=null;});
}

async function mkThumb(srcUrl,isSvg,inlineBlob){
if(dead)return '';
const blob=inlineBlob||(srcUrl?await fetchBlob(srcUrl):null);
if(dead)return '';
if(isSvg)return(blob?mkBlobUrl(blob):'')||srcUrl||'';
if(!blob)return srcUrl||'';
const createBmp=getCreateBmp();
if(!isFn(createBmp)||!isFn(doc?.createElement))return mkBlobUrl(blob)||srcUrl;
let bmp=null;
try{
bmp=await createBmp(blob,{resizeWidth:THUMB_MAX_DIM});
if(dead){safe(()=>bmp?.close?.());return '';}
let w=Math.max(1,Math.round(bmp.width||THUMB_MAX_DIM)),h=Math.max(1,Math.round(bmp.height||THUMB_MAX_DIM));
if(w*h>MAX_THUMB_PIXELS){const sc=Math.sqrt(MAX_THUMB_PIXELS/(w*h));w=Math.max(1,Math.floor(w*sc));h=Math.max(1,Math.floor(h*sc));}
const cv=doc.createElement('canvas');cv.width=w;cv.height=h;
const ctx=isFn(cv.getContext)?cv.getContext('2d'):null;
if(!ctx||!isFn(ctx.drawImage)||!isFn(cv.toBlob)){safe(()=>bmp.close?.());return mkBlobUrl(blob)||srcUrl;}
ctx.drawImage(bmp,0,0,w,h);safe(()=>bmp.close?.());bmp=null;
const outBlob=await cvToBlob(cv,'image/webp',0.86);
return dead?'':(mkBlobUrl(outBlob||blob)||srcUrl);
}catch{safe(()=>bmp?.close?.());return dead?'':(mkBlobUrl(blob)||srcUrl);}
}

const applyHit=(it,h)=>{
Object.assign(it,{mediaId:h.mediaId,httpUrl:h.url||'',fullUrl:h.fullUrl||'',fullBlobUrl:h.fullBlobUrl||'',thumbUrl:h.thumbUrl||h.url||'',isSvg:h.isSvg,hydrated:true,failed:false});
if(h.mediaId)mById.set(h.mediaId,it);
return it;
};
function collectActiveBlobs(){
const active=new Set();
if(!doc?.querySelectorAll)return active;
const els=qsa(doc,'img,[data-ag-cf-blob],[data-ag-cf-mini-blob]');
for(let i=0;i<els.length;i++){
const el=els[i];if(!live(el))continue;
for(const u of[ga(el,'src'),el.src,ga(el,'data-ag-cf-blob'),ga(el,'data-ag-cf-mini-blob')])if(isStr(u)&&u.startsWith('blob:'))active.add(u);
}
return active;
}
function pruneBlobs(extra){
const cand=new Set(eBlobs);
if(extra)for(const u of extra)cand.add(u);
if(!cand.size)return;
const active=collectActiveBlobs(),U=getUrlApi();
for(const u of cand){
if(!u||!tBlobs.has(u)){eBlobs.delete(u);continue;}
if(active.has(u)){eBlobs.add(u);continue;}
safe(()=>U?.revokeObjectURL?.(u));
tBlobs.delete(u);eBlobs.delete(u);
}
}
const rvBlob=(u)=>{if(u)pruneBlobs([u]);};
function touchCache(k){const h=mCache.get(k);if(!h)return null;mCache.delete(k);mCache.set(k,h);return h;}
function cachePut(k,v){
if(mCache.has(k))mCache.delete(k);
const ev=[];
while(mCache.size>=MAX_CACHE){
const fk=mCache.keys().next().value;
if(fk===undefined)break;
const old=mCache.get(fk);mCache.delete(fk);
if(old?.mediaId)mById.delete(old.mediaId);
if(old?.thumbUrl?.startsWith('blob:'))ev.push(old.thumbUrl);
if(old?.fullUrl?.startsWith('blob:')&&old.fullUrl!==old.thumbUrl)ev.push(old.fullUrl);
if(old?.fullBlobUrl?.startsWith('blob:')&&old.fullBlobUrl!==old.fullUrl&&old.fullBlobUrl!==old.thumbUrl)ev.push(old.fullBlobUrl);
}
if(ev.length)pruneBlobs(ev);
mCache.set(k,v);
}

function markFailed(item,cascadeId){
if(!item)return item;
const ck=item._cacheKey||itemCacheKey(item,item._cid||cascadeId||lastCid);
item.failed=true;item.hydrated=true;
if(ck){
if(fKeys.size>=256){const fk=fKeys.values().next().value;if(fk!==undefined)fKeys.delete(fk);}
fKeys.add(ck);cachePut(ck,{mediaId:item.mediaId||('dead-'+(reqSeq++)),failed:true});
}
return item;
}

function hydrateItem(item,cascadeId){
if(dead||!item||item.hydrated)return Promise.resolve(item);
if(item._hydPromise)return item._hydPromise;
const cid=cascadeId||'',ck=itemCacheKey(item,cid);
item._cid=cid;item._cacheKey=ck;
if(fKeys.has(ck)){item.failed=true;item.hydrated=true;return Promise.resolve(item);}
const hit=touchCache(ck);
if(hit)return Promise.resolve(hit.failed?(item.failed=true,item.hydrated=true,item):applyHit(item,hit));
const ex=inHyd.get(ck);
if(ex){
const p=ex.then((res)=>{
if(dead)return item;
if(fKeys.has(ck)||res?.failed){item.failed=true;item.hydrated=true;return item;}
const h2=touchCache(ck);
return h2?applyHit(item,h2):item;
});
item._hydPromise=p;
return p.finally(()=>{if(item._hydPromise===p)item._hydPromise=null;});
}
const cid0=lastCid,isStale=()=>dead||(cid0&&lastCid!==cid0);
const run=(async()=>{
if(item.kind==='inline'||item.kind==='direct'){
let fullUrl='',thumbUrl='';
if(item.kind==='inline'){
const blob=base64ToBlob(item.data,item.mimeType,win);
fullUrl=blob?mkBlobUrl(blob):'';
thumbUrl=item.isSvg?fullUrl:await mkThumb('',false,blob);
}else{
fullUrl=item.directUrl;
thumbUrl=item.isSvg?item.directUrl:await mkThumb(item.directUrl,false,null);
}
if(isStale()){rvBlob(fullUrl);rvBlob(thumbUrl);return item;}
const recObj={mediaId:item.kind+'-'+(reqSeq++),url:'',fullUrl,mimeType:item.mimeType||'',isSvg:Boolean(item.isSvg),thumbUrl};
cachePut(ck,recObj);
return applyHit(item,recObj);
}
const{resp,rec}=await registerSinglePath(item,cid);
if(isStale())return item;
if(!resp?.ok||!rec||rec.ok===false||!rec.mediaId||!rec.url){item.failed=true;item.hydrated=true;return item;}
const isSvg=Boolean(rec.isSvg||item.isSvg),thumbUrl=await mkThumb(rec.url,isSvg,null);
if(isStale()){rvBlob(thumbUrl);return item;}
const recObj={mediaId:rec.mediaId,url:rec.url,mimeType:rec.mimeType,isSvg,thumbUrl};
cachePut(ck,recObj);regIds.add(rec.mediaId);
return applyHit(item,recObj);
})();
inHyd.set(ck,run);item._hydPromise=run;
return run.finally(()=>{if(inHyd.get(ck)===run)inHyd.delete(ck);if(item._hydPromise===run)item._hydPromise=null;});
}

function rehydrateItem(item,cascadeId){
if(dead||!item)return Promise.resolve(item);
if(item._rehydPromise)return item._rehydPromise;
const cid=cascadeId||item._cid||'',ck=item._cacheKey||itemCacheKey(item,cid);
const run=(async()=>{
if(item.kind==='direct'&&item.directUrl&&!/^data:/i.test(item.directUrl)){
const blob=await fetchBlob(item.directUrl);
if(dead)return item;
if(!blob)return markFailed(item,cid);
}
fKeys.delete(ck);mCache.delete(ck);
Object.assign(item,{hydrated:false,failed:false,fullBlobUrl:'',fullUrl:'',thumbUrl:'',httpUrl:'',_fullRetried:false,_rpcRetried:false,_fullPromise:null});
const res=await hydrateItem(item,cid);
if(res?.failed&&ck)fKeys.add(ck);
return res;
})();
item._rehydPromise=run;
return run.finally(()=>{if(item._rehydPromise===run)item._rehydPromise=null;});
}

function ensurePortal(){
if(!doc?.body||!isFn(doc.createElement))return null;
let p=(isFn(doc.getElementById)?doc.getElementById(PORTAL_ID):null)||qs(doc.body,'#'+PORTAL_ID);
if(!p){p=markOwned(doc.createElement('div'));p.id=PORTAL_ID;sa(p,'id',PORTAL_ID);if(p.style)p.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:9990;contain:layout style';doc.body.appendChild(p);}
return p;
}

function insertQuoteToComposer(item){
const prompt=tr('quoteTemplate',{name:item.displayName||'image'}),dom=win?.__agPrismComposerDraftsDom;
const found=(dom?.findComposer?dom.findComposer(doc):null)||(()=>{const r=qs(doc,'[data-testid="agent-input-box"]'),ed=qs(r,'[data-lexical-editor="true"],[contenteditable="true"],textarea');return ed?{rootEl:r,editor:ed}:null;})();
if(!found?.editor)return false;
safe(()=>win?.__agPrismStrictInputFocus?.allowReturnFocus?.(doc,found.editor,280));
if(isFn(dom?.insertNativeQuotePill))return Boolean(dom.insertNativeQuotePill(win,doc,found.editor,prompt,'Quote'));
if(isFn(dom?.appendEditorPlainText))return Boolean(dom.appendEditorPlainText(win,doc,found.editor,prompt));
if(dom?.writeEditorPlainText){const prev=isFn(dom.readEditorPlainText)?dom.readEditorPlainText(found.editor):'';return Boolean(dom.writeEditorPlainText(win,doc,found.editor,prev?.trim()?prev.replace(/\s+$/,'')+'\n'+prompt:prompt));}
try{if(isStr(found.editor.value))found.editor.value=prompt;else found.editor.textContent=prompt;return true;}catch{return false;}
}

function closeLightbox(){if(isFn(lbClean)){const fn=lbClean;lbClean=null;safe(fn);}pruneBlobs();}

async function copyImageBitmap(item){
const src=item?.fullBlobUrl||item?.httpUrl||item?.fullUrl||item?.thumbUrl||'';
const navClip=win?.navigator?.clipboard,ClipItem=win?.ClipboardItem||(typeof ClipboardItem==='function'?ClipboardItem:null);
if(!src||!isFn(navClip?.write)||!ClipItem)return false;
try{
let blob=await fetchBlob(src);
if(!blob)return false;
if(blob.type!=='image/png'&&isFn(doc?.createElement)){
const createBmp=getCreateBmp();
if(isFn(createBmp)){
const bmp=await createBmp(blob),cv=doc.createElement('canvas');
cv.width=Math.max(1,bmp.width||1);cv.height=Math.max(1,bmp.height||1);
const ctx=cv.getContext?.('2d');
if(ctx&&isFn(cv.toBlob)){ctx.drawImage(bmp,0,0);bmp.close?.();const png=await cvToBlob(cv,'image/png');if(png)blob=png;}else bmp.close?.();
}
}
await navClip.write([new ClipItem({'image/png':blob})]);
return true;
}catch{return false;}
}

function openLightbox(items,startIdx){
if(dead||!doc||!items.length)return;
closeLightbox();
const portal=ensurePortal();
if(!portal)return;

let idx=Math.max(0,Math.min(items.length-1,startIdx||0)),zoom=1,panX=0,panY=0,compareMode='off',wipePct=50,dragState=null,downTarget=null,wasDragging=false;
const overlay=markOwned(mk('div','ag-cf-lightbox'));sa(overlay,'data-ag-ext-plugin','1');sa(overlay,'aria-modal','true');
const titleBadge=mk('div','ag-cf-lb-title','');
const sbBtn=mkBtn('ag-cf-lb-btn',tr('openSidebar'),'ext',13,()=>{const cur=items[idx];closeLightbox();safe(()=>{if(cur?.path&&isFn(win?.__agPrismOmni?.openFile))void win.__agPrismOmni.openFile(cur.path);else cur?.sourceEl?.click?.();});});
sbBtn.appendChild(mk('span','',tr('openSidebar')));
const topBar=mk('div','ag-cf-lb-top',null,sbBtn,mkBtn('ag-cf-lb-btn',tr('close'),'close',14,closeLightbox));
const stage=mk('div','ag-cf-lb-stage');
overlay.appendChild(titleBadge);overlay.appendChild(topBar);overlay.appendChild(stage);

const stepIdx=(delta)=>{idx=(idx+delta+items.length)%items.length;resetView();renderStage();};
if(items.length>1){overlay.appendChild(mkBtn('ag-cf-lb-nav is-prev',tr('prevImage'),'prev',16,()=>stepIdx(-1)));overlay.appendChild(mkBtn('ag-cf-lb-nav is-next',tr('nextImage'),'next',16,()=>stepIdx(1)));}
const zoomLabel=mk('button','ag-cf-lb-btn','100%');zoomLabel.type='button';sa(zoomLabel,'title',tr('zoomFit'));
const applyZoom=(nz)=>{zoom=Math.max(0.25,Math.min(6,Math.round(nz*100)/100));if(zoom<=1){panX=0;panY=0;}zoomLabel.textContent=Math.round(zoom*100)+'%';const im=qs(stage,'.ag-cf-lb-img');if(im?.style)im.style.transform=`translate3d(${panX}px,${panY}px,0) scale(${zoom})`;};
const resetView=()=>{zoom=1;panX=0;panY=0;zoomLabel.textContent='100%';};
on(zoomLabel,'click',(ev)=>{stopEv(ev);applyZoom(zoom===1?1.5:1);});
const cmpBtn=items.length>=2?mkBtn('ag-cf-lb-btn','',null,13,()=>{compareMode=compareMode==='off'?'split':compareMode==='split'?'wipe':'off';resetView();renderStage();}):null;
const counterEl=mk('span','ag-cf-lb-meta',(idx+1)+' / '+items.length);
const cpBtn=mkBtn('ag-cf-lb-btn',tr('copyImage'),'copy',13,async()=>{const ok=await copyImageBitmap(items[idx]),lbl=qs(cpBtn,'.ag-cf-lb-cp-lbl');if(lbl){lbl.textContent=tr(ok?'copiedImage':'copyFailed');setTimeout(()=>{if(!dead&&live(lbl))lbl.textContent=tr('copyImage');},1400);}});
cpBtn.appendChild(mk('span','ag-cf-lb-cp-lbl',tr('copyImage')));
const qBtn=mkBtn('ag-cf-lb-btn',tr('quoteAsk'),'quote',13,()=>{if(items[idx])insertQuoteToComposer(items[idx]);closeLightbox();});qBtn.appendChild(mk('span','',tr('quoteAsk')));
const revBtn=mkBtn('ag-cf-lb-btn',tr('revealFolder'),'folder',13,()=>{const cur=items[idx];if(cur?.path)safe(()=>win?.__agPrismOmni?.revealInFolder?.(cur.path));});revBtn.appendChild(mk('span','',tr('revealFolder')));
const sep=()=>mk('span','ag-cf-lb-sep');
const hud=mk('div','ag-cf-lb-hud',null,mkBtn('ag-cf-lb-btn',tr('zoomOut'),'minus',13,()=>applyZoom(zoom/1.25)),zoomLabel,mkBtn('ag-cf-lb-btn',tr('zoomIn'),'plus',13,()=>applyZoom(zoom*1.25)),cmpBtn?sep():null,cmpBtn,sep(),counterEl,sep(),cpBtn,qBtn,revBtn);
sa(hud,'data-ag-cs-prism-box','1');sa(hud,'data-ag-cs-prism-reflect','bottom');overlay.appendChild(hud);

function renderStage(){
clearKids(stage);
const cur=items[idx],nxt=items[(idx+1)%items.length];
counterEl.textContent=(idx+1)+' / '+items.length;revBtn.hidden=!cur?.path;
titleBadge.textContent=(compareMode!=='off'&&items.length>=2)?`${cur?.displayName||'A'}  vs  ${nxt?.displayName||'B'}`:(cur?.displayName||'image');
if(cmpBtn){cmpBtn.textContent=tr(compareMode==='split'?'compareSplit':compareMode==='wipe'?'compareWipe':'compareOff');sa(cmpBtn,'data-active',compareMode==='off'?'0':'1');}
const gS=(it)=>it?.fullBlobUrl||it?.fullUrl||it?.thumbUrl||'',sA=gS(cur),sB=gS(nxt);
const up=(el,it)=>{if(el&&it&&!it.fullBlobUrl&&(it.httpUrl||(it.kind==='path'&&it.path)))ensureFullBlobUrl(it).then((u)=>{if(!dead&&u&&live(el))el.src=u;});};
if(compareMode==='split'&&items.length>=2){
const w=mk('div','ag-cf-lb-split');
for(const[it,src]of[[cur,sA],[nxt,sB]]){const p=mk('div','ag-cf-lb-split-pane'),im=mk('img','');im.src=src;im.alt=it?.displayName||'image';p.appendChild(im);w.appendChild(p);up(im,it);}
stage.appendChild(w);return;
}
if(compareMode==='wipe'&&items.length>=2){
const wipe=mk('div','ag-cf-lb-wipe'),bImg=mk('img','ag-cf-lb-wipe-base'),oImg=mk('img','ag-cf-lb-wipe-over'),rail=mk('div','ag-cf-lb-wipe-rail');
bImg.src=sB;bImg.alt=nxt?.displayName||'B';oImg.src=sA;oImg.alt=cur?.displayName||'A';up(bImg,nxt);up(oImg,cur);rail.appendChild(mk('div','ag-cf-lb-wipe-knob','↔'));
const syncW=(pct)=>{wipePct=Math.max(4,Math.min(96,pct));if(oImg.style)oImg.style.clipPath=`inset(0 ${(100-wipePct).toFixed(2)}% 0 0)`;if(rail.style)rail.style.left=wipePct.toFixed(2)+'%';};
syncW(wipePct);
on(rail,'pointerdown',(ev)=>{stopEv(ev);dragState={onMove:(e)=>{const r=wipe.getBoundingClientRect?.();if(r?.width)syncW(((e.clientX-r.left)/r.width)*100);}};});
wipe.appendChild(bImg);wipe.appendChild(oImg);wipe.appendChild(rail);stage.appendChild(wipe);return;
}
const im=mk('img','ag-cf-lb-img');im.src=sA;im.alt=cur?.displayName||'image';up(im,cur);if(cur?.mediaId)sa(im,'data-ag-cf-media-id',cur.mediaId);
on(im,'pointerdown',(ev)=>{if(zoom<=1)return;stopEv(ev);sa(im,'data-dragging','1');const sx=ev.clientX-panX,sy=ev.clientY-panY;dragState={img:im,onMove:(e)=>{panX=e.clientX-sx;panY=e.clientY-sy;if(im.style)im.style.transform=`translate3d(${panX}px,${panY}px,0) scale(${zoom})`;}};});
stage.appendChild(im);
}

const onWheel=(ev)=>{if(compareMode==='off'){stopEv(ev);applyZoom(zoom*(ev.deltaY<0?1.15:0.87));}};
const onPtrMove=(ev)=>{if(dragState?.onMove){wasDragging=true;dragState.onMove(ev);}};
const onPtrUp=()=>{if(dragState?.img)dragState.img.removeAttribute('data-dragging');dragState=null;};
const onKey=(ev)=>{
const k=ev?.key;
if(k==='Escape'){stopEv(ev);closeLightbox();}
else if(k==='ArrowLeft'&&items.length>1){stopEv(ev);stepIdx(-1);}
else if(k==='ArrowRight'&&items.length>1){stopEv(ev);stepIdx(1);}
else if(k==='+'||k==='='){stopEv(ev);applyZoom(zoom*1.25);}
else if(k==='-'){stopEv(ev);applyZoom(zoom/1.25);}
else if(k==='0'){stopEv(ev);applyZoom(1);}
};
on(overlay,'pointerdown',(ev)=>{downTarget=ev.target;wasDragging=false;});
on(overlay,'click',(ev)=>{const dt=downTarget,wd=wasDragging;downTarget=null;wasDragging=false;if(!wd&&(dt===overlay||dt===stage)&&(ev.target===overlay||ev.target===stage))closeLightbox();});
on(overlay,'wheel',onWheel,{passive:false});on(win,'pointermove',onPtrMove);on(win,'pointerup',onPtrUp);on(win,'keydown',onKey,true);
renderStage();portal.appendChild(overlay);safe(()=>win?.__agPrismRim?.mountNewBoxes?.());
lbClean=()=>{off(win,'pointermove',onPtrMove);off(win,'pointerup',onPtrUp);off(win,'keydown',onKey,true);safe(()=>overlay.remove());};
}

function renderTurnGallery(turnEl,state,cascadeId){
if(dead||!doc||!turnEl||!live(turnEl))return;
const items=state.items;
if(!items.length){if(state.rootEl){safe(()=>state.rootEl.remove());state.rootEl=null;}pruneBlobs();return;}
if(!state.rootEl||!live(state.rootEl)){state.rootEl=markOwned(mk('div','ag-cf-gallery'));sa(state.rootEl,'data-ag-cf-gallery','1');turnEl.appendChild(state.rootEl);}
const rootEl=state.rootEl;clearKids(rootEl);

const toggleBtn=mkBtn('ag-cf-gal-toggle','','img',13,()=>{state.expanded=!state.expanded;state.userTouched=true;renderTurnGallery(turnEl,state,cascadeId);});
const lblKey=state.processOnly?'processImages':'galleryCount',countLbl=mk('span','',tr(lblKey,{n:items.filter((it)=>!it.failed).length}));
sa(toggleBtn,'aria-expanded',state.expanded?'true':'false');toggleBtn.appendChild(countLbl);
const chev=mkSvg(doc,ICONS.chev,13);sa(chev,'class','ag-cf-gal-chev');toggleBtn.appendChild(chev);rootEl.appendChild(toggleBtn);
const body=mk('div','ag-cf-gal-body');
if(!state.expanded){body.hidden=true;sa(body,'hidden','');rootEl.appendChild(body);pruneBlobs();return;}

const grid=mk('div','ag-cf-gal-grid'),limit=state.showAll?items.length:Math.min(items.length,MAX_VISIBLE_THUMBS);
let mBtn=null;
const syncRootVis=()=>{
const alive=items.filter((it)=>!it.failed),vis=items.slice(0,limit);
countLbl.textContent=tr(lblKey,{n:alive.length});
if(mBtn){const rem=alive.length-MAX_VISIBLE_THUMBS;mBtn.hidden=rem<=0;if(!state.showAll&&rem>0)mBtn.textContent='··· +'+rem;}
rootEl.hidden=!!(vis.length&&vis.every((it)=>it.hydrated)&&!vis.some((it)=>!it.failed&&(it.thumbUrl||it.fullUrl)));
};
const dropThumb=(b,it)=>{it.failed=true;if(it._errRetried)markFailed(it,cascadeId);safe(()=>b.remove());b.hidden=true;syncRootVis();};
for(let i=0;i<limit;i++){
const item=items[i],btn=mk('button','ag-cf-thumb'),nm=item.displayName||'image';
btn.type='button';sa(btn,'aria-label',nm);sa(btn,'title',nm);
const mount=()=>{
clearKids(btn);bindNode(btn,item);
if(item.failed||!(item.thumbUrl||item.fullUrl)){dropThumb(btn,item);return;}
btn.hidden=false;const im=mk('img','');im.src=item.thumbUrl||item.fullUrl;im.alt=nm;sa(im,'decoding','async');bindNode(im,item);
on(im,'error',()=>{
if(!ga(im,'src'))return;
if(!item._errRetried&&(item.kind==='path'||item.kind==='direct')){
item._errRetried=true;
rehydrateItem(item,item.cascadeId||cascadeId).then(()=>{
if(dead||!live(btn))return;
const ns=item.thumbUrl||item.fullUrl;
if(!item.failed&&ns){im.src=ns;sa(im,'src',ns);bindNode(im,item);bindNode(btn,item);}else dropThumb(btn,item);
});
return;
}
dropThumb(btn,item);
});
btn.appendChild(im);btn.appendChild(mk('span','ag-cf-thumb-name',nm));syncRootVis();
};
if(item.hydrated)mount();else hydrateItem(item,cascadeId).then(()=>{if(!dead&&live(btn))mount();});
on(btn,'click',(ev)=>{stopEv(ev);Promise.all(items.map((it)=>hydrateItem(it,cascadeId))).then(()=>{if(dead)return;const v=items.filter((it)=>!it.failed&&(it.fullUrl||it.thumbUrl));openLightbox(v,Math.max(0,v.indexOf(item)));});});
grid.appendChild(btn);
}
body.appendChild(grid);
if(items.length>MAX_VISIBLE_THUMBS){
const rem=items.length-MAX_VISIBLE_THUMBS;
mBtn=mk('button','ag-cf-gal-more',state.showAll?tr('galleryCollapse'):'··· +'+rem);
mBtn.type='button';sa(mBtn,'data-ag-cf-gal-more','1');sa(mBtn,'title',state.showAll?tr('galleryCollapse'):tr('galleryMore',{n:rem}));
on(mBtn,'click',(ev)=>{stopEv(ev);state.showAll=!state.showAll;renderTurnGallery(turnEl,state,cascadeId);});
body.appendChild(mBtn);
}
rootEl.appendChild(body);pruneBlobs();
}

const ts=new WeakMap(),stM=new WeakMap();
const turnSig=(te,cid,po,lK,fe)=>cid+':'+po+':'+lK+':'+(fe<AUTO_EXPAND_RECENT_TURNS?1:0)+':'+(te?.children?.length||0)+':'+(te?.getElementsByTagName?.('a')?.length||0)+':'+(te?.getElementsByTagName?.('button')?.length||0);
function resolveActiveTurn(turns,opts){
if(opts&&'activeTurnEl'in opts)return opts.activeTurnEl||null;
const run=qs(doc,'[data-testid="status-loading-spinner"],[data-ag-turn-running="1"]');
if(!run)return null;
const set=new Set(turns);
for(let c=run;c;c=c.parentElement||c.parentNode)if(set.has(c))return c;
return null;
}
function syncTurns(turns,opts){
if(dead||!isA(turns))return;
const cid=chkConv(),ex=opts?.excludeMap,preMap=opts?.preScannedMap,dirty=opts?.dirtyTurns,po=Boolean(opts?.processOnly),lK=St(getLang()||'en');
const activeTurn=resolveActiveTurn(turns,opts),sameTurns=Boolean(dirty&&prevTurns.length===turns.length&&turns.every((el,idx)=>el===prevTurns[idx]));
prevTurns=turns.slice();
for(let i=0;i<turns.length;i++){
const te=turns[i],fe=turns.length-1-i,xs=ex?.get?.(te),p=ts.get(te),expF=fe<AUTO_EXPAND_RECENT_TURNS,xsN=xs?.size||0;
const isStreaming=Boolean(te&&(te===activeTurn||ga(te,'data-ag-turn-running')==='1')),isDirty=Boolean(dirty&&dirty.has(te));
const st=isStreaming?null:stM.get(te);
if(st&&!isDirty&&(!p||!p.rootEl||live(p.rootEl))&&((sameTurns&&st.cid===cid&&st.po===po&&st.lK===lK&&st.exp===expF&&st.xs===xsN)||st.sK===turnSig(te,cid,po,lK,fe)))continue;
if(isStreaming)stM.delete(te);
const setSt=()=>{if(!isStreaming)stM.set(te,{sK:turnSig(te,cid,po,lK,fe),cid,po,lK,exp:expF,xs:xsN});};
const pre=preMap?.get?.(te),raw=isA(pre)?pre:collectTurnImages(te),col=xs?.size?raw.filter((c)=>!xs.has(c.canonKey)):raw;
if(!col.length){if(p?.rootEl){try{p.rootEl.remove();}catch{}p.rootEl=null;p.items=[];p.sig='';pruneBlobs();}setSt();continue;}
const sig=(po?'P::':'')+lK+'::'+col.map((c)=>c.path||c.directUrl||(c.data?c.data.slice(0,24):'')).join('|'),defExp=po?false:expF;
if(p&&p.sig===sig&&live(p.rootEl)){
if(!p.userTouched&&p.expanded!==defExp){p.expanded=defExp;renderTurnGallery(te,p,cid);}
setSt();continue;
}
const nx={expanded:p?.userTouched?p.expanded:defExp,showAll:Boolean(p?.showAll),userTouched:Boolean(p?.userTouched),processOnly:po,sig,rootEl:p?.rootEl||null,items:col};
ts.set(te,nx);renderTurnGallery(te,nx,cid);setSt();
}
if(eBlobs.size)pruneBlobs();
}
function destroy(){
if(dead)return;
dead=true;prevTurns=[];closeLightbox();
for(const e of pRpc.values()){if(e?.timer)clearTimeout(e.timer);safe(()=>e?.resolve?.(null));}
pRpc.clear();revokeAllBlobs();mCache.clear();mById.clear();inHyd.clear();fKeys.clear();revokeRegisteredMedia();
if(win?.__agPrismCodexMediaResolve===onRpcResolve)safe(()=>{delete win.__agPrismCodexMediaResolve;});
safe(()=>qsa(doc,'.ag-cf-gallery')?.forEach?.((n)=>n.remove()));
}
const apiObj={
syncTurns,collectTurnImages,hydrateItem,rehydrateItem,markFailed,ensureFullBlobUrl,bindNode,openLightbox,closeLightbox,ensurePortal,resolveFallbackWsRoot,destroy,
getStats:()=>({trackedBlobs:tBlobs.size,cachedMedia:mCache.size,registeredMedia:regIds.size,mediaById:mById.size,lightboxOpen:Boolean(lbClean)}),
};
activeLightboxOpener=(spec={})=>{
const s=isStr(spec)?{src:spec}:(spec||{}),node=s.node||null,mid=St(s.mediaId||ga(node,'data-ag-cf-media-id')||'').trim();
const tracked=(node&&nMap.get(node))||(mid&&mById.get(mid))||null;
if(tracked&&!dead){ensureFlowCss(doc,win);openLightbox([tracked],0);return true;}
const src=St(s.fullSrc||ga(node,'data-ag-cf-full')||s.src||node?.currentSrc||node?.src||ga(node,'src')||'').trim();
if(!src||dead)return false;
ensureFlowCss(doc,win);openLightbox([{fullUrl:src,thumbUrl:src,displayName:St(s.alt||node?.alt||safeBasename(src)),sourceEl:node}],0);
return true;
};
return apiObj;
}

let activeLightboxOpener=null;
function ensureFlowCss(doc,win){
const css=win?.__agPrismCodexFlowCss||G.__agPrismCodexFlowCss,sid=win?.__agPrismCodexFlowStyleId||G.__agPrismCodexFlowStyleId||'ag-prism-codex-flow-css';
if(!css||!doc?.createElement||doc.getElementById?.(sid))return;
const st=markOwned(doc.createElement('style'));st.id=sid;st.textContent=css;
(doc.head||doc.documentElement||doc.body)?.appendChild?.(st);
}
function openSingle(spec={}){
const s=isStr(spec)?{src:spec}:(spec||{});
if(isFn(activeLightboxOpener)&&activeLightboxOpener(s))return true;
const win=s.win||(typeof window!=='undefined'?window:G),doc=s.doc||win?.document||(typeof document!=='undefined'?document:null);
if(!doc)return false;
createCodexFlowGallery({win,doc});
return isFn(activeLightboxOpener)?activeLightboxOpener(s):false;
}

const lightboxApi={openSingle};
const api={createCodexFlowGallery,openSingle,safeBasename,isLocalImagePath,isDirectStaticUrl,normalizePathUri,canonPathKey,extractMetaCandidates,BARE_IMG_RE,MAX_VISIBLE_THUMBS,AUTO_EXPAND_RECENT_TURNS,MAX_THUMB_PIXELS};
G.__agPrismCodexFlowGallery=api;G.__agPrismGalleryLightbox=lightboxApi;
if(typeof window!=='undefined'&&window&&window!==G){window.__agPrismCodexFlowGallery=api;window.__agPrismGalleryLightbox=lightboxApi;}
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:this);
