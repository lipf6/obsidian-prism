// Obsidian Prism Dock — Wallpaper Gallery Search, Source Pills, Zone 1, Thumb Pool & Undo Recent Helpers
(function(root){
'use strict';
const G=root||(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);
if(!G)return;
const A=Array.isArray,S=String,O=(v)=>!!(v&&typeof v==='object'&&!A(v)),Fn=(v)=>typeof v==='function';
const LRE=/^(http:\/\/127\.0\.0\.1:\d{1,5})(?:\/|$)/i,MAX_T=4,THUMB_MS=8000;
const _st=(f,ms)=>(G.setTimeout||setTimeout)(f,ms),_ct=(id)=>{try{(G.clearTimeout||clearTimeout)(id);}catch{}};
const SOURCES=Object.freeze([['all','wpFilterAll','All'],['builtin','wpFilterBuiltin','Built-in'],['local','wpFilterLocal','Local'],['steam-media','wpFilterSteam','Steam Media'],['scene','wpFilterScene','Scenes'],['fav','wpFilterFav','★ Fav']]);
const tx=(c,k,fb)=>{try{const r=c?.t?.(k);if(typeof r==='string'&&r.trim()&&r!==k)return r;}catch{}return fb||k;};
const td=(s)=>({'data-testid':'prism-wp-'+s});
const showErr=(c,err,opts)=>{
  if(Fn(c?.showHumanError))return c.showHumanError(err,opts);
  const br=c?.bridges||G.__agPrismDockBridges;
  if(Fn(br?.showHumanError))return br.showHumanError(err,{ctx:c,...opts});
  const he=Fn(br?.formatClientHumanError)?br.formatClientHumanError(c,err):null;
  c?.toast?.(he?.what||tx(c,'er.gen.w'), 'err');return null;
};

const P={n:0,q:[],qs:new Set(),act:new Set(),obs:null,obsRoot:null,gen:0};
const doneT=(t)=>{if(!t||t.d)return;t.d=true;if(t.tm!==null){_ct(t.tm);t.tm=null;}if(P.act.delete(t))P.n=Math.max(0,P.n-1);pump();};
function pump(){
  while(P.n<MAX_T&&P.q.length){
    const t=P.q.shift();P.qs.delete(t);
    if(!t||t.x||t.s||t.d||t.g!==P.gen||(t.cd&&!t.cd.parentNode))continue;
    t.s=true;P.n+=1;P.act.add(t);t.tm=_st(()=>{if(!t.d&&!t.x)t.f();},THUMB_MS);t.im.src=t.u;
  }
}
function unobs(rt){
  if(!rt)return;
  const act=[];
  const kl=(el)=>{
    const t=el?._pt;if(!t)return;
    t.x=true;P.qs.delete(t);const i=P.q.indexOf(t);if(i>=0)P.q.splice(i,1);
    try{P.obs?.unobserve?.(el);}catch{}
    if(t.s)act.push(t);
  };
  kl(rt);const ls=rt.querySelectorAll?.('[data-wp-id]');if(ls)for(let i=0;i<ls.length;i+=1)kl(ls[i]);
  for(let i=0;i<act.length;i+=1){const t=act[i];try{t.im?.removeAttribute?.('src');}catch{}doneT(t);}
}
function rstPl(){
  P.gen+=1;try{P.obs?.disconnect?.();}catch{}P.obs=null;P.obsRoot=null;
  for(const t of P.q)t.x=true;P.q.length=0;P.qs.clear();
  for(const t of P.act){t.x=t.d=true;if(t.tm!==null){_ct(t.tm);t.tm=null;}try{t.im?.removeAttribute?.('src');}catch{}}
  P.act.clear();P.n=0;
}
function attachThumb(c,br,host,u,cd,sr){
  if(!host||!u||!LRE.test(u))return;
  const im=br.mk(c,'img',{class:'wp-card-canvas',alt:'',decoding:'async',loading:'lazy',style:{objectFit:'cover'}});
  const t={cd:cd||host,im,u,g:P.gen,s:false,d:false,x:false,tm:null,f:null};
  t.f=()=>{doneT(t);im.parentNode?.removeChild?.(im);};
  im.addEventListener('load',()=>doneT(t));im.addEventListener('error',t.f);host.appendChild(im);
  if(cd)cd._pt=t;
  if(typeof IntersectionObserver==='function'&&cd){
    const rootNode=sr||null;
    if(P.obs&&P.obsRoot!==rootNode){try{P.obs.disconnect();}catch{}P.obs=null;P.obsRoot=null;}
    if(!P.obs){
      P.obsRoot=rootNode;
      P.obs=new IntersectionObserver((es)=>{for(const e of es){const k=e.target?._pt;if(!k||k.d||k.x||k.g!==P.gen)continue;if(e.isIntersecting){if(!k.s&&!P.qs.has(k)){P.q.push(k);P.qs.add(k);}}else if(!k.s&&P.qs.has(k)){P.qs.delete(k);const i=P.q.indexOf(k);if(i>=0)P.q.splice(i,1);}}pump();},{root:rootNode,rootMargin:'120px 0px',threshold:0.01});
    }
    P.obs.observe(cd);
  }else{P.q.push(t);P.qs.add(t);_st(pump,0);}
}

function matchesQuery(item,rawQ){
  const q=S(rawQ||'').trim().toLowerCase();if(!q)return true;
  return[item?.title,item?.name,item?.id,item?.path,item?.builtinId,item?.label].filter(Boolean).join(' ').toLowerCase().includes(q);
}
function isShowDlc(c,cfg){
  return cfg?.showDownloadableContent!==false&&c?.state?.config?.showDownloadableContent!==false;
}
function createFilterState(ui){
  if(!O(ui))return{query:'',source:'all'};
  if(typeof ui.galleryQuery!=='string')ui.galleryQuery='';
  if(typeof ui.gallerySource!=='string'||!SOURCES.some((s)=>s[0]===ui.gallerySource))ui.gallerySource='all';
  return{get query(){return ui.galleryQuery;},set query(v){ui.galleryQuery=S(v||'');},get source(){return ui.gallerySource;},set source(v){ui.gallerySource=SOURCES.some((s)=>s[0]===v)?v:'all';}};
}

function renderFilterBar(c,br,ui,onChange){
  const st=createFilterState(ui),mk=(t,a,ch)=>br.mk(c,t,a,ch);
  const inp=mk('input',{type:'search',class:'prism-input is-full wp-gallery-search-input',value:st.query,placeholder:tx(c,'wpSearchPh','Search title or ID...'),autocomplete:'off',spellcheck:'false','aria-label':tx(c,'wpSearchPh','Search title or ID...'),...td('gallery-search')});
  const clrBtn=mk('button',{type:'button',class:'btn-ghost dock-btn-sm wp-search-clear',text:'\u00d7',hidden:!st.query,'aria-label':tx(c,'searchClear','Clear'),...td('gallery-search-clear')});
  const pills=[],syncP=()=>{for(const b of pills){const on=b.getAttribute('data-wp-filter')===st.source;b.classList?.toggle?.('is-active',on);b.setAttribute?.('aria-pressed',on?'true':'false');}clrBtn.hidden=!st.query;};
  inp.addEventListener('input',()=>{st.query=inp.value;clrBtn.hidden=!st.query;onChange?.({query:st.query,source:st.source});});
  clrBtn.addEventListener('click',()=>{st.query='';inp.value='';clrBtn.hidden=true;onChange?.({query:st.query,source:st.source});});
  const pillWrap=mk('div',{class:'seg-group is-compact wp-source-pills',role:'group',...td('source-pills')},SOURCES.map(([id,tk,fb])=>{
    const on=st.source===id,b=mk('button',{type:'button',class:on?'seg-btn is-active':'seg-btn',text:tx(c,tk,fb),'data-wp-filter':id,'aria-pressed':on?'true':'false',...td('filter-'+id)});
    b.addEventListener('click',()=>{if(st.source===id)return;st.source=id;syncP();onChange?.({query:st.query,source:st.source});});
    pills.push(b);return b;
  }));
  const bar=mk('div',{class:'dock-group wp-filter-bar',...td('filter-bar')},[mk('div',{class:'dock-inline-group wp-search-row'},[inp,clrBtn]),pillWrap]);
  bar.resetControls=()=>{st.query='';st.source='all';inp.value='';syncP();};
  return bar;
}

function renderEmptyFilter(c,br,onClear){
  const mk=(t,a,ch)=>br.mk(c,t,a,ch);
  const btn=mk('button',{type:'button',class:'btn-subtle dock-btn-sm',text:tx(c,'wpFilterClear','Clear Filters'),...td('filter-clear')});
  btn.addEventListener('click',()=>onClear?.());
  return mk('div',{class:'empty-state-muted dock-empty-inline wp-filter-empty',...td('filter-empty')},[mk('span',{text:tx(c,'wpFilterEmpty','No matching wallpapers')}),btn]);
}

async function removeRecentWithUndo(c,br,item,slotKey,onUpdated){
  const r=await br.callWp(c,'remove-recent',{id:item.id,slot:slotKey,slotKey},{silentError:true,skipRefresh:true});
  if(!r||r.ok===false){showErr(c,r||{error:'config_write_failed'});return r;}
  onUpdated?.(r);
  const acts=r.undoToken?[{label:tx(c,'toastUndo','Undo'),primary:true,onClick:async()=>{
    const u=await br.callWp(c,'restore-recent',{undoToken:r.undoToken,slot:slotKey,slotKey},{silentError:true,skipRefresh:true});
    if(u&&u.ok!==false){c.toast?.(tx(c,'wpRecentRestored','Recent item restored'),'ok');onUpdated?.(u);c.refresh?.();}
    else showErr(c,u||{code:'undo_expired'});
  }}]:[];
  c.toast?.(tx(c,'wpRecentRemoved','Removed from Recent'),{durationMs:6000,tone:'info',actions:acts});
  c.refresh?.();return r;
}

function applyGalleryFilterDom(host,c,br,ui,onClear){
  if(!host||!c||!br)return 0;
  const st=createFilterState(ui),q=st.query.trim().toLowerCase(),src=st.source,active=!!(q||src!=='all');
  const cards=host.querySelectorAll?.('.wp-card')||[];let visible=0;const seenFav=src==='fav'?new Set():null;
  for(let i=0;i<cards.length;i+=1){
    const cd=cards[i],kd=cd.getAttribute?.('data-wp-kind')||'',ws=cd.getAttribute?.('data-wp-source')||kd,fav=cd.getAttribute?.('data-wp-fav')==='1',wid=cd.getAttribute?.('data-wp-id')||'';
    const okS=src==='all'||(src==='builtin'&&ws==='builtin')||(src==='local'&&(ws==='local'||kd==='recent'))||(src==='steam-media'&&ws==='steam-media')||(src==='scene'&&ws==='scene')||(src==='fav'&&fav);
    const hay=(cd.getAttribute?.('data-wp-search')||cd.getAttribute?.('aria-label')||wid).toLowerCase();
    let show=okS&&(!q||hay.includes(q));
    if(show&&seenFav){const dk=kd+':'+wid;if(seenFav.has(dk))show=false;else seenFav.add(dk);}
    cd.hidden=!show;if(cd.style)cd.style.display=show?'':'none';
    if(show)visible+=1;
  }
  host.querySelector?.('[data-testid="prism-wp-filter-empty"]')?.remove?.();
  const z1=host.querySelector?.('[data-testid="prism-wp-zone-light"]'),z2=host.querySelector?.('[data-testid="prism-wp-zone-engine"]');
  if(z1){const h1=active&&(!(src==='all'||src==='builtin'||src==='local'||src==='steam-media'||src==='fav')||!Array.from(z1.querySelectorAll?.('.wp-card')||[]).some((x)=>!x.hidden));z1.hidden=h1;if(z1.style)z1.style.display=h1?'none':'';}
  if(z2){const h2=active&&(!(src==='all'||src==='scene'||src==='fav')||!Array.from(z2.querySelectorAll?.('.wp-card')||[]).some((x)=>!x.hidden));z2.hidden=h2;if(z2.style)z2.style.display=h2?'none':'';}
  if(active&&visible===0)host.appendChild(renderEmptyFilter(c,br,onClear));
  return visible;
}

function buildCard(c,br,o,attFn,sr){
  const mk=(t,a,ch)=>br.mk(c,t,a,ch);
  const cls=['wp-card',o.sel&&'is-selected',o.pend&&'is-pending',o.unsup&&'is-unsupported'].filter(Boolean).join(' ');
  const btn=mk('div',{
    role:'button',tabindex:'0',class:cls,'aria-pressed':S(!!o.sel),'aria-label':o.title,'data-wp-kind':o.kind||'','data-wp-source':o.sourceKind||o.kind||'','data-wp-id':S(o.id||''),'data-wp-fav':o.fav?'1':'0','data-wp-search':[o.title,o.id,o.path].filter(Boolean).join(' ').toLowerCase(),
    ...(o.path?{'data-wp-path':o.path}:null),...(o.tid?td(o.tid):{'data-testid':''}),style:o.grad?{backgroundImage:o.grad}:null,...(o.unsup?{'data-wp-unsupported':o.unsup}:null),
  });
  btn.addEventListener('click',o.onSel);
  btn.addEventListener('keydown',(e)=>{if(!e||e.target!==btn)return;if(e.key==='Enter'||e.key===' '||e.code==='Space'){e.preventDefault?.();o.onSel?.(e);}});
  if(o.thumb&&Fn(attFn))attFn(btn,o.thumb,btn,sr);
  const tags=o.badge?[mk('span',{class:'wp-card-tag',text:o.badge})]:[];
  if(Fn(o.onFav)){const l=tx(c,o.fav?'wpFavRemove':'wpFavAdd'),fb=mk('button',{type:'button',class:'wp-card-tag',text:o.fav?'\u2605':'\u2606',title:l,'aria-label':l,'aria-pressed':S(!!o.fav)});fb.addEventListener('click',(e)=>{e.stopPropagation?.();o.onFav();});tags.push(fb);}
  if(Fn(o.onRm)){const l=tx(c,'wpFavRemove'),rb=mk('button',{type:'button',class:'wp-card-tag',text:'\u00d7',title:l,'aria-label':l,...td('remove-recent-'+S(o.id||''))});rb.addEventListener('click',(e)=>{e.stopPropagation?.();o.onRm();});tags.push(rb);}
  btn.appendChild(mk('div',{class:'wp-card-overlay'},[mk('span',{class:'wp-card-title',text:o.title,title:o.title}),mk('div',{class:'wp-card-tags'},tags)]));
  return btn;
}

function buildZone1(c,br,ctx){
  const {wp,cfg,eff,src,fav,rec,its,sr,lt,mkC,mkSC,mkInp,sub,dv,sp,bt,cw,onClearScene}=ctx,ui=br.state,mk=(t,a,ch)=>br.mk(c,t,a,ch);
  const preP=()=>Fn(br.prePayload)?br.prePayload(c):{};
  const saveSrc=async(source)=>{ui.autoScanTried=false;onClearScene();await cw('save-config',{enabled:true,...preP(),slot:eff,slotKey:eff,source},{skipRefresh:true});br.syncActiveSelection?.(c);};
  const wC=(w,id)=>mkC({kind:'builtin',sourceKind:'builtin',id:w.id,title:tx(c,w.tKey,w.fb),grad:w.grad,thumb:br.buildMasterUrl(wp,cfg,w.id),sel:src.kind==='builtin'&&src.builtinId===w.id,fav:fav.has('builtin:'+w.id),tid:id||'',onSel:()=>void saveSrc({kind:'builtin',builtinId:w.id}),onFav:()=>void cw('toggle-favorite',{key:'builtin:'+w.id})},sr);
  const rC=(x,rm)=>mkC({kind:'recent',sourceKind:'local',id:x.id,path:x.path||'',title:x.name||br.baseName(x.path),thumb:x.kind==='video'?'':br.buildThumbUrl(c,wp,cfg,'/api/wallpaper/media/recent/'+encodeURIComponent(x.id)),badge:tx(c,x.kind==='video'?'wpTypeVideo':'wpTypeImage'),sel:src.kind==='local'&&br.normPath(src.path||'')===br.normPath(x.path||''),fav:fav.has('recent:'+x.id),tid:rm?'recent-'+x.id:'',onSel:async()=>{ui.autoScanTried=false;onClearScene();await cw('select-recent',{id:x.id,slot:eff,slotKey:eff,autoEnable:true,...preP()},{skipRefresh:true});br.syncActiveSelection?.(c);},onFav:()=>void cw('toggle-favorite',{key:'recent:'+x.id}),...(rm?{onRm:()=>void removeRecentWithUndo(c,br,x,eff)}:null)},sr);
  const goP=(el)=>{const p=S(el.value||'').trim();if(!p)return void c.toast?.(tx(c,'wpPathPlaceholder'),'warn');void saveSrc({kind:'local',path:p});};
  const pInp=mkInp(src.kind==='local'?S(src.path||''):'',tx(c,'wpPathPlaceholder'),'local-path',goP);
  const shownInGrids=new Set([...br.GOLDEN_WORLDS.map((w)=>'builtin:'+w.id),...its.filter((x)=>x&&x.type!=='web').map((x)=>'steam:'+S(x.id||''))]);
  const rList=ui.localFilter==='favorites'?(()=>{const seen=new Set(),out=[];for(const x of rec){const k='recent:'+S(x.id||'');if(fav.has(k)&&!seen.has(k)){seen.add(k);out.push(rC(x,false));}}for(const w of br.GOLDEN_WORLDS){const k='builtin:'+w.id;if(fav.has(k)&&!shownInGrids.has(k)&&!seen.has(k)){seen.add(k);out.push(wC(w));}}for(const x of its){const k='steam:'+S(x.id||'');if(fav.has(k)&&!shownInGrids.has(k)&&!seen.has(k)){seen.add(k);out.push(mkSC(wp,cfg,eff,src,fav,sr,x));}}return out;})():rec.map((x)=>rC(x,true));
  return mk('section',{class:'dock-group wp-zone wp-zone-light',...td('zone-light')},[
    dv('wp-zone-head',[dv('wp-zone-title-wrap',[mk('h3',{class:'wp-zone-title',text:lt(c,'z1Title')}),mk('p',{class:'wp-zone-sub',text:lt(c,'z1Sub')})])]),
    sub(tx(c,'wpCuratedWorlds'),dv('wp-gallery-grid',br.GOLDEN_WORLDS.map((w)=>wC(w,'world-'+w.id)),'worlds-grid'),{'data-dock-section':'wp-worlds','data-prism-control':'wp.gallery'}),
    sub(tx(c,'wpLocalImport'),[bt('btn-primary wp-pick-primary',tx(c,'wpPickFile'),()=>{onClearScene();void cw('pick-media',{autoEnable:true,...preP(),slot:eff,slotKey:eff});},'pick-btn'),mk('details',{class:'wp-path-fold',...td('path-fold')},[mk('summary',{class:'wp-path-fold-summary'},[sp('',tx(c,'wpManualPathToggle')),sp('wp-path-fold-chevron','\u25b8',{'aria-hidden':'true'})]),dv('wp-path-fold-body',[pInp,bt('s',tx(c,'wpApplyPath'),()=>goP(pInp),'apply-path-btn')])])],{'data-dock-section':'wp-local','data-prism-control':'wp.local'}),
    dv('wp-subblock',[dv('group-head',[mk('h4',{class:'wp-subhead-title',text:tx(c,'wpRecentTitle')}),br.makeSeg(c,'recent-filter',ui.localFilter,[['all',tx(c,'wpRecentTitle')],['favorites','\u2605']],(v)=>{ui.localFilter=v;c.refresh?.();},true)]),rList.length?dv('wp-gallery-grid',rList,'recent-grid'):dv('empty-state-muted',null,{text:tx(c,ui.localFilter==='favorites'?'wpEmptyFav':'wpEmptyRecent')})],{'data-dock-section':'wp-recent','data-prism-control':'wp.recent'}),
  ]);
}

function buildSteamDirFold(c,br,ctx){
  const {wp,cfg,its,lt,mkInp,dv,sp,bt,cw,rBsy}=ctx,ui=br.state,mk=(t,a,ch)=>br.mk(c,t,a,ch);
  const mkSB=(id,tk,lk,fn)=>{const b=bt('s',tx(c,tk),null,id);b.addEventListener('click',()=>void rBsy(b,tx(c,lk),fn));return b;};
  let sInp=null;
  const authB=mkSB('steam-authorize','wpSteamAuth','wpAuthorizing',async()=>{ui.autoScanTried=false;await cw('authorize-steam',{path:S(sInp.value||'').trim()});});
  sInp=mkInp(S(cfg.steam?.authorizedRoot||wp.steam?.authorizedRoot||''),'Steam workshop/content/431960...','steam-root',()=>authB.click());
  const dKs=[sInp,dv('dock-btn-row',[mkSB('steam-detect','wpSteamDetect','wpDetecting',async()=>{const r=await cw('detect-steam',{},{skipRefresh:true}),cs=r?.candidates||r?.roots||[];ui.steamCandidates=A(cs)?cs:[];if(!ui.steamCandidates.length)c.toast?.(tx(c,'wpSteamEmpty'),'warn');c.refresh?.();}),authB,mkSB('steam-scan','wpSteamScan','wpScanning',async()=>{ui.autoScanTried=false;ui.steamBusy=true;try{await cw('scan-steam',{});}finally{ui.steamBusy=false;}})])];
  for(const cd of ui.steamCandidates){const rp=typeof cd==='string'?cd:S(cd?.root||cd?.path||'');if(!rp)continue;const u=bt('s',tx(c,'wpSteamAuth'),()=>void rBsy(u,tx(c,'wpAuthorizing'),async(sl)=>{sInp.value=rp;const r=await cw('authorize-steam',{path:rp},{skipRefresh:true});if(r&&r.ok!==false){sl(tx(c,'wpScanning'));await cw('scan-steam',{});}}));dKs.push(dv('ctrl-row',[sp('ctrl-desc',rp,{title:rp}),u]));}
  const col=!!((cfg.steam?.authorized||wp.steam?.authorized||cfg.steam?.authorizedRoot||wp.steam?.authorizedRoot)&&its.length>0&&!ui.steamCandidates.length);
  const dirR=sp('dock-inline-group','');dirR.appendChild(sp('ctrl-desc','','steam-status'));dirR.appendChild(sp('wp-path-fold-chevron','\u25b8',{'aria-hidden':'true'}));
  return mk('details',{class:'wp-steam-dir-fold',...td('steam-dir-fold'),...(col?{}:{open:true})},[mk('summary',{class:'wp-path-fold-summary'},[sp('',lt(c,'steamDirSummary')),dirR]),dv('wp-steam-dir-body',dKs)]);
}

function makeHumanErrNodes(c,br,he,fb){
  const mk=(t,a,ch)=>br.mk(c,t,a,ch);
  return O(he)&&(he.what||he.why||he.action)?[['err-what',he.what],['err-why',he.why],['err-action',he.action]].filter((x)=>x[1]).map(([cl,v])=>mk('div',{class:cl,text:S(v)})):[mk('p',{class:'ctrl-desc',text:S(fb||tx(c,'er.gen.w'))})];
}
function syncResp(c,r,ui,syncSt){
  if(!O(r))return;
  const t=[r.studioToken,r.config?.studioToken,r.uiToken].find((v)=>typeof v==='string'&&v.trim())?.trim()||'';if(t)ui.studioToken=t;
  if(A(r.items||r.steam?.items))ui.steamItems=r.items||r.steam.items;else if(r.authorizedRoot==='')ui.steamItems=[];
  if(A(r.candidates||r.roots))ui.steamCandidates=r.candidates||r.roots;if(!O(c?.state))return;
  const nx={...(O(c.state.wallpaper)?c.state.wallpaper:null),...(O(r.config)?{...r.config,config:r.config}:null)},st={...(O(nx.steam)?nx.steam:null),...(O(r.steam)?r.steam:null)};
  if(typeof r.authorizedRoot==='string')Object.assign(st,{authorized:!!r.authorizedRoot,authorizedRoot:r.authorizedRoot});
  if(A(r.items))Object.assign(st,{authorized:true,authorizedRoot:r.root||st.authorizedRoot||nx.config?.steam?.authorizedRoot||'',scanned:true,items:r.items});
  if(Object.keys(st).length)nx.steam=st;
  for(const k of'diagnostics masterAssets studioBaseUrl studioPort serverRunning preWallpaperTheme'.split(' '))if(r[k]!==undefined)nx[k]=r[k];
  nx.activeSlotKey='dark';nx.effectiveSlotKey='dark';
  if(t)nx.studioToken=c.state.studioToken=t;c.state.wallpaper=nx;syncSt?.(c,nx);
}

const api=Object.freeze({SOURCES,matchesQuery,isShowDlc,createFilterState,renderFilterBar,renderEmptyFilter,removeRecentWithUndo,applyGalleryFilterDom,buildCard,buildZone1,buildSteamDirFold,makeHumanErrNodes,syncResp,showErr,attachThumb,unobs,rstPl});
G.__agPrismDockWpGalleryFilter=api;
if(typeof window!=='undefined'&&window&&window!==G)window.__agPrismDockWpGalleryFilter=api;
if(typeof module==='object'&&module&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:this);
