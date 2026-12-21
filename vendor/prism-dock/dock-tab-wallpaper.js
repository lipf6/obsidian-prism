// Obsidian Prism Dock — Wallpaper Tab Slim Shell (3 Flat Subtabs + Dynamic Dark/Light Slot + Undo Disable)
(function(G){
'use strict';
if(!G)return;
const GOLDEN_WORLDS='obsidian-caustics|Caustics|#0f1628,#23498f 55%,#5b8ff9;daylight-blinds|Blinds|#e5ecf6,#c7d6ec 52%,#f4e6d2;liquid-mica|Mica|#171c2b,#3c4d73 50%,#8fa8d8;obsidian-facets|Facets|#12131c,#2b2f45 55%,#626c94;monolith-meridian|Meridian|#161b26,#36425c 50%,#c49a6c'
  .split(';').map((r)=>{const[id,fb,g]=r.split('|');return{id,tKey:'wpWorld'+fb,fb,grad:`linear-gradient(135deg,${g})`};});
const LRE=/^(http:\/\/127\.0\.0\.1:\d{1,5})(?:\/|$)/i,VRE=/\.(?:mp4|webm|mov|mkv|m4v)(?:[?#]|$)/i;
const A=Array.isArray,S=String,O=(v)=>!!(v&&typeof v==='object'&&!A(v)),Fn=(v)=>typeof v==='function',St=(v)=>typeof v==='string';
const gw=(k)=>G[k]||(typeof window!=='undefined'?window[k]:null)||null;
const POSTER_LS_KEY='ag_prism_wp_posters_v1',POSTER_MAX=16,posterCache=new Map();let posterLoaded=false;
const ui={subtab:'gallery',localFilter:'all',galleryQuery:'',gallerySource:'all',steamCandidates:[],steamItems:[],studioToken:'',footerEl:null,dlcOk:false,dlcStatus:'missing',dlcChk:false,ep:-1,renderGen:0,svSeq:0,svInFlight:0,committedSeq:0,committedCtx:null,lastCommitted:null,lastPreview:null,box:null,stickyEl:null,subBarHost:null,lastSub:'',rSig:'',activeSceneId:'',loadErr:null,ws:true,mp:'',tc:{}};
const gTmf=(c,tid,m)=>{
  if(m&&m.id===tid)return(ui.tc[tid]=m);if(ui.tc[tid])return ui.tc[tid];
  if(tid!=='classic'&&tid!=='borealis'&&Fn(c?.callDock)&&ui.mp!==tid){ui.mp=tid;void Promise.resolve(c.callDock('dlc-theme-manifest',{themeId:tid})).then((r)=>{ui.mp='';if(r?.ok&&r.manifest){ui.tc[tid]=r.manifest;if(O(c?.state))c.state.themeManifest=r.manifest;ui.box&&(!c?.state?.activeTab||c.state.activeTab==='wallpaper')&&render(ui.box,c);}},()=>{ui.mp='';});}
  return m||null;
};
const lm=(k,rel,m)=>{const x=gw(k);if(x&&Fn(x[m]))return x;/* CH20_ELIDE_START */try{const r=typeof require==='function'&&require(rel);if(r&&Fn(r[m]))return r;}catch{}/* CH20_ELIDE_END */;return null;};
const gal=()=>lm('__agPrismDockWpGallery','./dock-wp-gallery.js','renderGallery');
const opt=()=>lm('__agPrismDockWallpaperOptics','./dock-tab-wallpaper-optics.js','renderOptics');
const weP=()=>lm('__agPrismDockWeProps','./dock-we-props.js','mountSceneSlot');
const gK=(c)=>c?.uiKit||gw('__agPrismDockUiKit'),gB=(c)=>c?.bridges||gw('__agPrismDockBridges');
const tx=(c,k,fb)=>gB(c)?.tx?.(c,k,fb)??/* CH20_ELIDE_START */(Fn(c?.t)?c.t(k,fb):fb||k)/* CH20_ELIDE_END */;
const clr=(e,c)=>(gK(c)?.clr||gB(c)?.clearNode)?.(e)??/* CH20_ELIDE_START */(e&&(e.textContent=''))/* CH20_ELIDE_END */;
const td=(s)=>({'data-testid':'prism-wp-'+s}),tdS=(s)=>'[data-testid="prism-wp-'+s+'"]',qs=(n,s)=>n?.querySelector?.(s),stSel=tdS('sticky');
const mk=(c,t,a,ch)=>gK(c)?.mk?.(c,t,a,ch)??/* CH20_ELIDE_START */c?.el?.(t,O(a)?a:{})/* CH20_ELIDE_END */??null;
const dv=(c,cl,ch,ex)=>mk(c,'div',St(ex)?{class:cl,...td(ex)}:{class:cl,...ex},ch);
const bt=(c,cl,t,fn,id,at)=>mk(c,'button',{type:'button',class:cl,text:t,...(id?td(id):0),...at,...(fn?{onClick:fn}:0)});
const bn=(p)=>S(p||'').trim().split(/[/\\]/).pop()||'',nP=(p)=>S(p||'').trim().replace(/\\/g,'/').toLowerCase();
const pS=(...a)=>a.find((v)=>St(v)&&v.trim())?.trim()||'',okOv=(x)=>(x==='auto'||x==='dark'||x==='light'?x:'');
const gWp=(c)=>{const wp=O(c?.state?.wallpaper)?c.state.wallpaper:O(c?.state?.wallpaperState)?c.state.wallpaperState:{};return{wp,cfg:O(wp.config)?wp.config:wp};};
const resolveSlotKey=()=>'dark',gSc=(cfg,wp)=>{const sl=O(cfg?.slots)?cfg.slots:(O(wp?.slots)?wp.slots:null),r=sl?.dark||cfg?.activeSlot||wp?.activeSlot||sl?.light;return O(r)?r:{};};
const pickPreTheme=(c,wp,cfg)=>okOv(cfg?.preWallpaperTheme)||okOv(wp?.preWallpaperTheme)||okOv((c?.store||gw('__agPrismDockStore'))?.getState?.()?.wallpaper?.preWallpaperTheme)||okOv(c?.state?.config?.themeOverride)||'auto';
const prePayload=(c)=>gWp(c).cfg.enabled?{}:{preWallpaperTheme:okOv(c?.state?.config?.themeOverride)||'auto'};
const gIt=(wp)=>A(wp.steam?.items)&&wp.steam.items.length?wp.steam.items:ui.steamItems;
const showErr=(c,e)=>Fn(c?.showHumanError)?c.showHumanError(e):(Fn(gB(c)?.showHumanError)?gB(c).showHumanError(e,{ctx:c}):/* CH20_ELIDE_START */(c?.toast?.(tx(c,'er.gen.w'),'err'),null)/* CH20_ELIDE_END */);
const rBase=(w,g)=>{const sh=pS(w?.studioBaseUrl,g?.studioBaseUrl,w?.masterAssets?.['daylight-blinds']?.beauty,g?.masterAssets?.['daylight-blinds']?.beauty);if(LRE.test(sh))return LRE.exec(sh)[1];const sp=+w?.studioPort||+g?.studioPort||0;if(sp>0&&sp<=65535&&Number.isInteger(sp))return'http://127.0.0.1:'+sp;const fh=pS(w?.mediaUrl,g?.mediaUrl,g?.slotMediaUrls?.dark,g?.slotMediaUrls?.light),fp=+w?.diagnostics?.serverPort||0;return LRE.test(fh)?LRE.exec(fh)[1]:(fp>0&&fp<=65535&&Number.isInteger(fp)?'http://127.0.0.1:'+fp:'');};
const rTok=(c,w,g)=>pS(w.studioToken,g.studioToken,c?.state?.studioToken,ui.studioToken,G.__SIDECAR_UI_TOKEN__);
const thU=(c,w,g,rt)=>{const b=rBase(w,g);if(!b)return'';const r=rt[0]==='/'?rt:'/'+rt,t=rTok(c,w,g);return!t||/[?&]token=/.test(r)?b+r:b+r+(r.includes('?')?'&':'?')+'token='+encodeURIComponent(t);};
const mU=(w,g,id)=>{const b=pS(w.masterAssets?.[id]?.beauty,g.masterAssets?.[id]?.beauty);return LRE.test(b)?b:(id==='daylight-blinds'?thU(null,w,g,'/masters/daylight-blinds.avif'):'');};
const syncSt=(c,o)=>{try{(c?.store||gw('__agPrismDockStore'))?.setWallpaperState?.(o);}catch{}};
const setCommitted=(c,wp,cfg)=>{if(ui.committedCtx!==c||!ui.svInFlight){ui.committedCtx=c;ui.lastCommitted={enabled:!!cfg.enabled,preWallpaperTheme:okOv(cfg.preWallpaperTheme)||okOv(wp.preWallpaperTheme)||'auto'};}};

function resolveActiveScene(wp,cfg){
  const sl=O(cfg?.slots)?cfg.slots:(O(wp?.slots)?wp.slots:null),hasSlots=Boolean(sl),sc=hasSlots?(O(sl.dark)?sl.dark:{}):(O(cfg?.activeSlot)?cfg.activeSlot:(O(wp?.activeSlot)?wp.activeSlot:{}));
  const src=O(sc.source)?sc.source:{},sm=O(cfg?.slotMediaMeta?.dark)?cfg.slotMediaMeta.dark:{};
  const it=gIt(wp),srcSid=src.kind==='steam'&&src.steamId?S(src.steamId):'';
  const liveSlotOk=sm.liveScene?.workshopId||(!hasSlots&&cfg?.liveScene?.workshopId)||'';
  const sid=S(srcSid||liveSlotOk||(ui.activeSceneId&&srcSid===ui.activeSceneId?ui.activeSceneId:''));
  const found=sid?it.find((x)=>S(x?.id)===sid&&x?.type==='scene'):null;
  const mt=S(sm.mediaType||sc.mediaType||(!hasSlots?cfg?.mediaType:'')||''),sk=S(src.kind||'');
  const isScene=!!(found||sk==='scene'||sk==='live-scene'||mt==='scene'||mt==='live-scene'||sc.bakedScene===true||src.bakedScene===true||(!hasSlots&&cfg?.bakedScene===true));
  return isScene?{isScene:true,item:found||(sid?{id:sid,title:sm.title||bn(src.path||(!hasSlots?cfg?.mediaPath:''))||'Steam #'+sid,type:'scene'}:null)}:{isScene:false,item:null};
}
function syncR(c,r){
  if(!O(r))return;
  if(!ui.svInFlight){
    const rc=O(r.config)?r.config:r,hasE=rc.enabled!==undefined||r.enabled!==undefined,hasP=okOv(rc.preWallpaperTheme)||okOv(r.preWallpaperTheme);
    if(hasE||hasP){const{wp,cfg}=gWp(c),prev=ui.lastCommitted||{enabled:!!cfg.enabled,preWallpaperTheme:pickPreTheme(c,wp,cfg)};ui.committedCtx=c;ui.lastCommitted={enabled:hasE?!!(rc.enabled!==undefined?rc.enabled:r.enabled):prev.enabled,preWallpaperTheme:hasP||prev.preWallpaperTheme||'auto'};}
  }
  const g=gal();if(g?.syncResp)return g.syncResp(c,r,ui,syncSt);
  const t=pS(r.studioToken,r.config?.studioToken,r.uiToken);if(t)ui.studioToken=t;
  if(!O(c?.state))return;
  const nx={...(O(c.state.wallpaper)?c.state.wallpaper:null),...(O(r.config)?{...r.config,config:r.config}:null),...(O(r.steam)?{steam:r.steam}:null)};
  for(const k of'diagnostics masterAssets studioBaseUrl studioPort serverRunning preWallpaperTheme'.split(' '))if(r[k]!==undefined)nx[k]=r[k];
  nx.activeSlotKey=nx.effectiveSlotKey='dark';
  if(t)nx.studioToken=c.state.studioToken=t;c.state.wallpaper=nx;syncSt(c,nx);
}
async function callWp(c,act,p,o){
  if(!Fn(c?.callWallpaper))return{ok:false,error:'wallpaper_rpc_unavailable'};
  try{const r=await c.callWallpaper(act,p||{});if(r&&r.ok!==false){if(!Fn(o?.accept)||o.accept(r))syncR(c,r);}else if(r&&!o?.silentError)showErr(c,r);if(!o?.skipRefresh)c.refresh?.();return r;}
  catch(e){if(!o?.silentError)showErr(c,e||{offline:true});return{ok:false,error:S(e?.message||e)};}
}
const mkSeg=(c,pfx,cur,opts,fn,cmp,ex)=>dv(c,'seg-group'+(cmp?' is-compact':'')+(ex?' '+ex:''),opts.map(([v,l])=>{const a=S(cur)===S(v);return bt(c,'seg-btn'+(a?' is-active':''),l,()=>fn(v),pfx+'-'+v,{'aria-pressed':S(a),'data-value':S(v)});}),{role:'group'});
function loadPosterCache(w){
  if(posterLoaded)return;posterLoaded=true;
  try{
    const ls=w?.localStorage||(typeof localStorage!=='undefined'?localStorage:null);
    const raw=ls?.getItem?.(POSTER_LS_KEY);if(!raw)return;
    const obj=JSON.parse(raw);if(!O(obj))return;
    for(const[k,v]of Object.entries(obj))if(St(v)&&v.startsWith('data:image/')&&v.length<32768){posterCache.set(k,v);if(posterCache.size>=POSTER_MAX)break;}
  }catch{}
}
function getPoster(key,w){loadPosterCache(w);return key?posterCache.get(key)||'':'';}
function savePoster(key,dataUrl,w){
  if(!key||!St(dataUrl)||!dataUrl.startsWith('data:image/')||dataUrl.length>=32768)return;
  loadPosterCache(w);
  if(posterCache.has(key))posterCache.delete(key);
  posterCache.set(key,dataUrl);
  while(posterCache.size>POSTER_MAX){const first=posterCache.keys().next().value;if(first===undefined)break;posterCache.delete(first);}
  try{
    const ls=w?.localStorage||(typeof localStorage!=='undefined'?localStorage:null);
    if(ls?.setItem)ls.setItem(POSTER_LS_KEY,JSON.stringify(Object.fromEntries(posterCache.entries())));
  }catch{}
}
function captureVideoFrame(vid,doc){
  try{
    if(!vid||Number(vid.readyState)<2||!(Number(vid.videoWidth)>0&&Number(vid.videoHeight)>0))return'';
    const d=doc||(typeof document!=='undefined'?document:null);if(!Fn(d?.createElement))return'';
    const cv=d.createElement('canvas');if(!cv||!Fn(cv.getContext)||!Fn(cv.toDataURL))return'';
    const cw=112,ch=72;cv.width=cw;cv.height=ch;
    const ctx=cv.getContext('2d');if(!ctx||!Fn(ctx.drawImage))return'';
    const vw=Number(vid.videoWidth),vh=Number(vid.videoHeight),sc=Math.max(cw/vw,ch/vh),dw=vw*sc,dh=vh*sc;
    ctx.drawImage(vid,(cw-dw)/2,(ch-dh)/2,dw,dh);
    const u=cv.toDataURL('image/jpeg',0.82);
    return St(u)&&u.startsWith('data:image/')?u:'';
  }catch{return'';}
}
function releasePreviewVideo(v){if(!v)return;try{v.pause?.();v.removeAttribute?.('src');v.src='';v.load?.();}catch{}}
function sD(c,wp,cfg,eff){
  const sc=gSc(cfg,wp),it=gIt(wp),rawS=O(sc.source)?sc.source:{};
  const s=rawS.kind?rawS:(cfg.mediaPath?{kind:'local',path:cfg.mediaPath}:(wp.mediaPath?{kind:'local',path:wp.mediaPath}:(cfg.builtinId?{kind:'builtin',builtinId:cfg.builtinId}:{})));
  const w=GOLDEN_WORLDS.find((x)=>x.id===s.builtinId)||GOLDEN_WORLDS[0],dn=tx(c,w.tKey,w.fb),en=!!cfg.enabled;
  if(!s.kind&&!en&&ui.lastPreview)return{...ui.lastPreview,sc,w:ui.lastPreview.w||w,en,it};
  let kind=s.kind||'builtin',key='builtin:'+w.id,tu=mU(wp,cfg,w.id),nm=dn,isVideo=false,grad=w.grad;
  if(s.kind==='steam'&&s.steamId){
    const sid=S(s.steamId);kind='steam';key='steam:'+sid;grad='';
    tu=thU(c,wp,cfg,'/api/wallpaper/media/steam-thumb/'+encodeURIComponent(sid));
    nm=it.find((x)=>S(x.id)===sid)?.title||cfg.slotMediaMeta?.[eff]?.title||wp.slotMediaMeta?.[eff]?.title||bn(s.path)||('Steam #'+sid);
  }else if(s.kind==='local'&&s.path){
    const lp=S(s.path);kind='local';key='local:'+nP(lp);nm=bn(lp)||dn;grad='';
    const recList=A(cfg.library?.recent)?cfg.library.recent:(A(wp.library?.recent)?wp.library.recent:[]);
    const recHit=recList.find((x)=>x?.path&&nP(x.path)===nP(lp));
    const mt=S(cfg.slotMediaMeta?.[eff]?.mediaType||wp.slotMediaMeta?.[eff]?.mediaType||cfg.slotMediaTypes?.[eff]||wp.slotMediaTypes?.[eff]||sc.mediaType||cfg.mediaType||wp.mediaType||recHit?.kind||'').toLowerCase();
    isVideo=Boolean(VRE.test(lp)||mt==='video');
    const liveU=en?pS(cfg.slotMediaUrls?.[eff],wp.slotMediaUrls?.[eff],wp.mediaUrl,cfg.mediaUrl):'';
    const recU=recHit?.id?thU(c,wp,cfg,'/api/wallpaper/media/recent/'+encodeURIComponent(S(recHit.id))):'';
    const slotU=thU(c,wp,cfg,'/api/wallpaper/media/slot-preview/'+encodeURIComponent(eff));
    const rawU=pS(liveU,recU,slotU,cfg.slotMediaUrls?.[eff],wp.slotMediaUrls?.[eff],wp.mediaUrl,cfg.mediaUrl);
    tu=LRE.test(rawU)?rawU:'';
    if(!tu&&ui.lastPreview?.key===key&&ui.lastPreview.tu)tu=ui.lastPreview.tu;
  }
  const poster=isVideo?getPoster(key,c?.win):'';
  const out={sc,w,kind,key,tu,poster,isVideo,grad,nm,en,it};
  ui.lastPreview={kind,key,tu,poster,isVideo,grad,nm,w};
  return out;
}
const isHostLight=(c)=>{try{const h=c?.doc?.documentElement;const a=h?.getAttribute?.('data-ag-cs-theme')||h?.getAttribute?.('data-ag-wp-live');if(a==='light'||a==='dark')return a==='light';}catch{}return c?.state?.theme==='light'||c?.state?.resolvedTheme==='light';};
const getPauseMode=(c,cfg)=>{
  if(!cfg?.enabled)return'';
  const h=c?.doc?.documentElement,wc=c?.win?.__agPrismWallpaper||gw('__agPrismWallpaper');
  let st=null;try{st=Fn(wc?.getState)?wc.getState():null;}catch{}
  const motOff=Boolean(st?.pausedByMotionOff===true||h?.getAttribute?.('data-ag-cs-motion')==='off'||c?.state?.config?.motionLevel==='off');
  const ignRm=Boolean(c?.state?.config?.ignoreReducedMotion===true||h?.getAttribute?.('data-ag-cs-ignore-rm')==='1'||st?.ignoreReducedMotion===true);
  const sysRm=!ignRm&&Boolean(st?(st.pausedBySystemReducedMotion!==undefined?st.pausedBySystemReducedMotion:(st.pausedByReducedMotion===true&&!motOff)):false);
  return motOff&&sysRm?'both':(motOff?'motion-off':(sysRm?'rm':''));
};
function apStrip(c,st,d,eff){
  if(!st)return;const sw=qs(st,tdS('master-enabled')),rb=qs(st,'.dock-reset-btn'),cs=qs(st,tdS('current-strip'));
  if(cs)cs.setAttribute?.('data-slot',eff);
  if(sw){if('checked'in sw)sw.checked=d.en;sw.setAttribute?.('aria-checked',d.en?'true':'false');sw.classList?.toggle?.('is-on',d.en);}
  if(rb){rb.hidden=!d.en;rb.classList?.toggle?.('is-modified',d.en);}
  const ne=qs(st,'.wp-strip-name');if(ne){ne.textContent=d.nm;ne.setAttribute?.('title',d.nm);}
  const vd0=qs(st,'[data-role="vf-signal-dot"]');if(vd0)vd0.classList?.toggle?.('is-off',!d.en);
  const lb=qs(st,tdS('light-badge'));if(lb){const showL=Boolean(d.en&&isHostLight(c));lb.hidden=!showL;lb.textContent=tx(c,'wpLightModeBadge');}
  const tm=qs(st,'.wp-thumb-mini');if(!tm)return;
  tm.setAttribute?.('data-wp-preview-key',d.key||'');
  tm.setAttribute?.('data-wp-preview-kind',d.kind||'');
  if(tm.style)tm.style.backgroundImage=d.grad||'none';
  const exIm=tm.querySelector?.('img.wp-card-canvas'),exVd=tm.querySelector?.('video.wp-card-canvas');
  const setImg=(src,isPoster)=>{
    if(exVd){releasePreviewVideo(exVd);exVd.parentNode?.removeChild?.(exVd);}
    if(exIm){if((exIm.getAttribute?.('src')||exIm.src)!==src){exIm.setAttribute?.('src',src);exIm.src=src;}if(isPoster)exIm.setAttribute?.('data-wp-poster','1');else exIm.removeAttribute?.('data-wp-poster');}
    else{
      const im=mk(c,'img',{class:'wp-card-canvas',alt:'',src,...(isPoster?{'data-wp-poster':'1'}:null),style:{objectFit:'cover'},onError:()=>im.parentNode?.removeChild?.(im)});
      if(im&&im.src!==src)try{im.src=src;}catch{}
      tm.appendChild(im);
    }
  };
  if(d.isVideo){
    let poster=d.poster||getPoster(d.key,c?.win);
    if(!poster&&d.en&&c?.doc?.querySelector){
      const liveVid=c.doc.querySelector('#ag-prism-wallpaper-root video.ag-prism-wp-media');
      const livePoster=captureVideoFrame(liveVid,c.doc);
      if(livePoster){poster=livePoster;savePoster(d.key,poster,c?.win);if(ui.lastPreview?.key===d.key)ui.lastPreview.poster=poster;}
    }
    if(poster){setImg(poster,true);return;}
    if(exIm)exIm.parentNode?.removeChild?.(exIm);
    if(d.tu&&LRE.test(d.tu)){
      if(exVd&&exVd.getAttribute?.('data-wp-vsrc')===d.tu)return;
      if(exVd){releasePreviewVideo(exVd);exVd.parentNode?.removeChild?.(exVd);}
      const vSrc=d.tu.includes('#')?d.tu:d.tu+'#t=0.15';
      const vd=mk(c,'video',{class:'wp-card-canvas',muted:'',playsinline:'',preload:'metadata',crossorigin:'anonymous','data-wp-video-cover':'1','data-wp-vsrc':d.tu,src:vSrc,style:{objectFit:'cover'}});
      if(vd){
        try{vd.muted=true;vd.defaultMuted=true;vd.playsInline=true;vd.controls=false;vd.src=vSrc;}catch{}
        let captured=false;
        const onFrame=()=>{
          if(captured)return;
          const cap=captureVideoFrame(vd,c?.doc);
          if(!cap)return;
          captured=true;savePoster(d.key,cap,c?.win);
          if(ui.lastPreview?.key===d.key)ui.lastPreview.poster=cap;
          if(tm.getAttribute?.('data-wp-preview-key')===d.key){
            releasePreviewVideo(vd);vd.parentNode?.removeChild?.(vd);
            const curIm=tm.querySelector?.('img.wp-card-canvas');
            if(curIm){curIm.setAttribute?.('src',cap);curIm.src=cap;curIm.setAttribute?.('data-wp-poster','1');}
            else{const im=mk(c,'img',{class:'wp-card-canvas',alt:'',src:cap,'data-wp-poster':'1',style:{objectFit:'cover'}});if(im)try{im.src=cap;}catch{}tm.appendChild(im);}
          }
        };
        vd.addEventListener?.('loadeddata',onFrame);
        vd.addEventListener?.('seeked',onFrame);
        vd.addEventListener?.('error',()=>{releasePreviewVideo(vd);vd.parentNode?.removeChild?.(vd);});
        tm.appendChild(vd);
      }
    }else if(exVd){releasePreviewVideo(exVd);exVd.parentNode?.removeChild?.(exVd);}
    return;
  }
  if(exVd){releasePreviewVideo(exVd);exVd.parentNode?.removeChild?.(exVd);}
  if(d.tu&&(LRE.test(d.tu)||d.tu.startsWith('data:image/')))setImg(d.tu,false);
  else exIm?.parentNode?.removeChild?.(exIm);
}
const goSub=(c,v)=>{ui.subtab=v;c?.onSubtabChange?.(v);if(ui.box)render(ui.box,c);else c?.refresh?.();};
function buildSubTabs(c,kit,sceneActive){
  const items=[['gallery','wpSubGallery'],['optics','wpSubOptics'],...(sceneActive?[['scene','wpSubScene','Scene Props']]:[])].map(([id,k,fb])=>({id,label:tx(c,k,fb),testId:'prism-wp-subtab-'+id}));
  const onPick=(v)=>{if(ui.subtab===v)return;if(v!=='gallery')gal()?.disposeActive?.('subtab-'+v);if(v!=='scene')weP()?.disposeActive?.();goSub(c,v);};
  return Fn(kit?.createSubTabs)?kit.createSubTabs(c,items,ui.subtab,onPick):dv(c,'dock-subtabs',[mkSeg(c,'subtab',ui.subtab,items.map((x)=>[x.id,x.label]),onPick)],'subtabs');
}
function syncActiveSelection(c){
  if(!c)return;const{wp,cfg}=gWp(c),eff=resolveSlotKey(c),d=sD(c,wp,cfg,eff),sn=resolveActiveScene(wp,cfg),sl=O(cfg.slots)?cfg.slots:(O(wp.slots)?wp.slots:null);
  syncSt(c,{activeSlotKey:eff,effectiveSlotKey:eff,config:cfg,...(sl?{slots:sl}:null)});
  apStrip(c,ui.stickyEl||ui.box?.querySelector?.(stSel)||c.shadow?.querySelector?.(stSel),d,eff);
  if(!sn.isScene&&ui.subtab==='scene')goSub(c,'gallery');
  else{const kit=gK(c);if(ui.subBarHost&&kit){clr(ui.subBarHost,c);ui.subBarHost.appendChild(buildSubTabs(c,kit,sn.isScene));}}
  gal()?.syncActiveSelection?.(c,bridge);
}
function openSceneSubtab(c,sceneId){if(sceneId)ui.activeSceneId=S(sceneId);goSub(c,'scene');}
const bridge=Object.freeze({GOLDEN_WORLDS,state:ui,tx,mk,clearNode:clr,baseName:bn,normPath:nP,getWp:gWp,resolveSlotKey,getSlotCfg:gSc,prePayload,resolveLoopbackBase:rBase,resolveStudioToken:rTok,buildThumbUrl:thU,buildMasterUrl:mU,syncStoreWp:syncSt,syncResp:syncR,callWp,makeSeg:mkSeg,syncActiveSelection,openSceneSubtab,onDlcStateChanged:(c,on)=>{ui.dlcOk=!!on;ui.dlcChk=true;gal()?.syncFooter?.(c,bridge);}});

const loadSub=(slot,c,gen,sub,pk,rpc,getMod,onOk,onFail)=>{
  clr(slot,c);slot.appendChild(dv(c,'empty-state-muted',null,{...td(sub+'-loading'),text:tx(c,'dock.sys.loadingModules')}));
  const ok=()=>ui.renderGen===gen&&ui.subtab===sub&&slot.parentNode&&slot.isConnected!==false&&(sub!=='gallery'||(c?.state?.open!==false&&c?.hostEl?.getAttribute?.('data-dock-open')!=='0'&&(!c?.state?.activeTab||c.state.activeTab==='wallpaper')));
  if(!Fn(c?.callDock))return onFail({code:'bridge_offline'},ok);
  ui[pk]=ui[pk]||Promise.resolve(c.callDock(rpc,{})).finally(()=>{ui[pk]=null;});
  void ui[pk].then((r)=>{const m=getMod();ok()&&(r&&r.ok!==false&&m?onOk(m):onFail(r,ok));},(e)=>onFail(e,ok));
};
function mountGal(slot,c,gen){
  const m=gal();if(m)return m.renderGallery(slot,c,bridge);
  loadSub(slot,c,gen,'gallery','galP','wp-gallery-open',gal,(m2)=>m2.renderGallery(slot,c,bridge),(_,ok)=>ok()&&(clr(slot,c),slot.appendChild(dv(c,'empty-state-muted dock-empty-inline',[mk(c,'span',{text:tx(c,'statusOffline')}),bt(c,'btn-subtle','\u21bb '+tx(c,'wpSubGallery'),()=>mountGal(slot,c,gen),'gallery-retry')]))));
}
function mountSceneTab(slot,c,gen,eff,wp,cfg,sn){
  const showDlc=cfg?.showDownloadableContent!==false&&c?.state?.config?.showDownloadableContent!==false,sm=O(cfg.slotMediaMeta?.[eff])?cfg.slotMediaMeta[eff]:{};
  const draw=(m)=>m.renderSceneTab(slot,c,{installed:ui.dlcOk,showDownloadableContent:showDlc,steamItem:sn.item,slotKey:eff,callWp:(act,p,o)=>callWp(c,act,p,o),activeSlotMediaType:sm.mediaType||cfg.slots?.[eff]?.mediaType||cfg.mediaType||'',activeLiveScene:sm.liveScene||cfg.liveScene||null,onInstalled:()=>{ui.dlcOk=ui.dlcChk=true;gal()?.syncFooter?.(c,bridge);if(ui.box)render(ui.box,c);}});
  const m=weP();if(Fn(m?.renderSceneTab))return draw(m);
  loadSub(slot,c,gen,'scene','weP','we-scene-props-open',()=>{const m2=weP();return Fn(m2?.renderSceneTab)?m2:null;},draw,(err,ok)=>{
    if(!ok())return;clr(slot,c);const kit=gK(c),retry=()=>mountSceneTab(slot,c,gen,eff,wp,cfg,sn);
    if(Fn(kit?.createHumanErrorCard))return void slot.appendChild(kit.createHumanErrorCard(c,err||{code:'dlc_download_failed'},(id)=>{if(id==='retry')retry();},{onDismiss:()=>clr(slot,c)}));
    slot.appendChild(dv(c,'dock-human-error',[dv(c,'err-what',null,{text:tx(c,'er.dlc.w')}),dv(c,'dock-human-error-foot',[bt(c,'btn-subtle dock-btn-sm',tx(c,'errAct.retry'),retry,'scene-retry')])],{role:'alert',...td('scene-error')}));
  });
}

function render(box,c){
  const kit=gK(c);if(!box||!c||!kit)return;
  const{wp,cfg}=gWp(c),eff=resolveSlotKey(c),sn=resolveActiveScene(wp,cfg);
  if(/^(?:gallery|optics|scene)$/.test(c.state?.activeSubtab||''))ui.subtab=c.state.activeSubtab;
  if(ui.subtab==='scene'&&!sn.isScene){ui.subtab='gallery';c.onSubtabChange?.('gallery');}
  const d=sD(c,wp,cfg,eff),{sc,it}=d,lb=cfg.library,mp=(a,f)=>A(a)?a.map(f):'';
  const rmMode=getPauseMode(c,cfg),hostL=isHostLight(c),tc=kit.themeCaps?kit.themeCaps(c):/* CH20_ELIDE_START */{tid:'classic',mf:null,wp:true}/* CH20_ELIDE_END */,tid=tc.tid,tmf=gTmf(c,tid,tc.mf),wpSup=tid==='classic'||Boolean(tmf?.capabilities?.supportsWallpaper===true);
  const sig=[nP(c.lang||c.state?.lang||''),eff,ui.localFilter,+ui.dlcOk,ui.dlcStatus||'',+sn.isScene,rmMode,+hostL,tid,+wpSup,ui.steamCandidates.length,cfg.steam?.authorizedRoot||wp.steam?.authorizedRoot||'',mp(lb?.recent,(x)=>x?.id),mp(lb?.favorites,(x)=>x),mp(it,(x)=>x?.id+':'+x?.type),ui.loadErr?'err':''].join('|');
  if(box===ui.box&&ui.lastSub===ui.subtab&&ui.subtab==='gallery'&&!ui.loadErr&&ui.rSig===sig&&ui.ws===wpSup&&qs(box,stSel)&&(wpSup?qs(box,tdS('gallery-host'))&&qs(box,tdS('zone-light')):qs(box,tdS('unsupported-scrim')))){
    setCommitted(c,wp,cfg);syncActiveSelection(c);gal()?.syncFooter?.(c,bridge);return;
  }
  const gen=++ui.renderGen;gal()?.disposeActive?.('rerender');weP()?.disposeActive?.();
  const openFolds=new Set();
  const prevDs=box.querySelectorAll?.('details[data-dock-fold]')||[];
  for(let i=0;i<prevDs.length;i++)if(prevDs[i].open||prevDs[i].hasAttribute?.('open')){const fk=prevDs[i].getAttribute?.('data-dock-fold');if(fk)openFolds.add(fk);}
  clr(box,c);
  ui.box=box;ui.lastSub=ui.subtab;ui.rSig=sig;ui.ws=wpSup;
  let hostBox=box;
  if(!wpSup){
    const u=kit.unsupportedStage(c,{prefix:'wp',themeId:tid,themeName:tmf?.name||(tid==='borealis'?tx(c,'appThemeBorealis'):tid),title:tx(c,'wpUnsupportedTitle'),desc:tx(c,'wpUnsupportedDesc'),cta:tx(c,'wpUnsupportedCta'),hostLight:hostL});
    hostBox=u.underlay;box.appendChild(u.stage);
  }
  if(!ui.hydrated&&!ui.hydrating&&!ui.loadErr&&Fn(c?.callWallpaper)){
    if(wp.slots||wp.config){ui.hydrated=true;ui.loadErr=null;}
    else{
      ui.hydrating=true;
      const done=(r,er)=>{
        ui.hydrating=false;
        if(r&&r.ok!==false){ui.hydrated=true;ui.loadErr=null;}
        else ui.loadErr=er||{code:'bridge_offline'};
        const activeOk=!c?.state?.activeTab||c.state.activeTab==='wallpaper';
        const canDraw=ui.box===box&&ui.renderGen===gen&&activeOk&&c?.state?.open!==false&&!S(c?.state?.searchQuery||'').trim()&&!c?.state?.modifiedOnly;
        if(canDraw){if(r&&r.ok!==false)gal()?.onHydrated?.(c,bridge);render(ui.box,c);}
        else if(!ui.box&&!er&&activeOk)c.refresh?.({preserveScroll:true});
      };
      void callWp(c,'get-state',{},{silentError:true,skipRefresh:true}).then((r)=>done(r,r&&r.ok!==false?null:r),(e)=>done(0,e));
    }
  }
  const sl0=O(cfg.slots)?cfg.slots:(O(wp.slots)?wp.slots:null);
  syncSt(c,{activeSlotKey:'dark',effectiveSlotKey:'dark',config:cfg,...(sl0?{slots:sl0}:null)});
  setCommitted(c,wp,cfg);
  const sv=async(v)=>{
    const seq=++ui.svSeq,on=!!v,st0=gWp(c),baseCfg={...st0.cfg},baseSlots=O(baseCfg.slots)?baseCfg.slots:(O(st0.wp?.slots)?st0.wp.slots:null),h=c?.doc?.documentElement,wc=c?.win?.__agPrismWallpaper||gw('__agPrismWallpaper');
    if(!ui.svInFlight)setCommitted(c,st0.wp,baseCfg);
    const curOv=okOv(c?.state?.config?.themeOverride)||'auto',exPre=okOv(baseCfg.preWallpaperTheme)||okOv(st0.wp?.preWallpaperTheme)||okOv((c?.store||gw('__agPrismDockStore'))?.getState?.()?.wallpaper?.preWallpaperTheme),pre=(on&&!baseCfg.enabled)?(curOv==='light'&&exPre&&exPre!=='light'?exPre:curOv):pickPreTheme(c,st0.wp,baseCfg);
    const ap=(en,pv=pre,allowWc=false,rCfg=null)=>{
      const slA=O(rCfg?.slots)?rCfg.slots:baseSlots;
      const nx={...baseCfg,...(O(rCfg)?rCfg:null),...(slA?{slots:slA}:null),enabled:en,preWallpaperTheme:pv},wRef=O(c?.state?.wallpaper)?c.state.wallpaper:(O(c?.state?.wallpaperState)?c.state.wallpaperState:null);
      if(wRef)try{wRef.enabled=en;wRef.preWallpaperTheme=pv;if(slA)wRef.slots=slA;if(O(wRef.config)){wRef.config.enabled=en;wRef.config.preWallpaperTheme=pv;if(slA)wRef.config.slots=slA;}}catch{}
      syncSt(c,{enabled:en,preWallpaperTheme:pv,config:nx,...(slA?{slots:slA}:null)});
      const msw=ui.stickyEl?.querySelector?.('[data-testid="prism-wp-master-enabled"][role="switch"],[data-testid="prism-wp-master-enabled"] [role="switch"],[data-prism-control="wp.enabled"] [role="switch"]');
      if(msw){msw.setAttribute?.('aria-checked',en?'true':'false');msw.classList?.toggle?.('is-on',en);}
      if(Fn(wc?.applyConfig)){
        const un=Fn(wc.getDebugState)&&!wc.getDebugState()?.runtimeMounted;
        const rcSeq=Number(rCfg?.configMutSeq),curSt=Fn(wc.getState)?wc.getState():null;
        const alreadyLive=en&&allowWc&&!un&&curSt?.enabled&&Number.isFinite(rcSeq)&&rcSeq>0&&Number(curSt.configMutSeq)>=rcSeq;
        if(!alreadyLive){if(!en||!un)try{wc.applyConfig(nx);}catch{}else if(allowWc)try{(wc.requestRuntimeBundle||wc.bridge?.requestRuntimeBundle)?.();}catch{}}
      }else if(h)try{en?(allowWc&&h.setAttribute?.('data-ag-prism-wallpaper','on')):(h.removeAttribute?.('data-ag-prism-wallpaper'),h.removeAttribute?.('data-ag-wp-live'));}catch{}
    };
    ap(on,pre);
    let r;ui.svInFlight++;
    try{r=await callWp(c,'save-config',{enabled:on,preWallpaperTheme:pre,slot:'dark',slotKey:'dark'},{skipRefresh:true,accept:()=>seq===ui.svSeq});}
    finally{ui.svInFlight=Math.max(0,ui.svInFlight-1);}
    if(r&&r.ok!==false&&seq>ui.committedSeq){ui.committedSeq=seq;const rc=O(r.config)?r.config:r;ui.committedCtx=c;ui.lastCommitted={enabled:rc.enabled!==undefined?!!rc.enabled:on,preWallpaperTheme:okOv(rc.preWallpaperTheme)||okOv(r.preWallpaperTheme)||pre};if(seq!==ui.svSeq&&!ui.svInFlight){syncR(c,r);ap(ui.lastCommitted.enabled,ui.lastCommitted.preWallpaperTheme,true,rc);syncActiveSelection(c);}}
    if(seq!==ui.svSeq)return;
    if(!r||r.ok===false){const lc=ui.lastCommitted||{enabled:false,preWallpaperTheme:pre};ap(lc.enabled,lc.preWallpaperTheme,true);syncActiveSelection(c);return;}
    if(on){const rc=O(r.config)?r.config:r;ap(true,ui.lastCommitted?.preWallpaperTheme||pre,true,rc);}
    if(!on){
      const tg=c?.win?.__agPrismToggleTheme||gw('__agPrismToggleTheme');
      if(Fn(tg))try{tg(pre,null,null,true);}catch{}
      else if(pre!==curOv&&Fn(c?.patchConfig))await Promise.resolve(c.patchConfig({themeOverride:pre},{rerender:false})).catch(()=>{});
      if(seq!==ui.svSeq)return;
    }
    syncActiveSelection(c);c.refresh?.({preserveScroll:true});
  };
  ui.subBarHost=dv(c,'wp-subtabs-host',[buildSubTabs(c,kit,sn.isScene)],'subtabs');
  const lightBadge=mk(c,'span',{class:'micro-badge',text:tx(c,'wpLightModeBadge'),hidden:!(d.en&&hostL),...td('light-badge')});
  const sp=c?.specimen||gw('__agPrismDockSpecimen');
  const mTog=kit.toggleRow(c,{key:'wp.enabled',title:tx(c,'wpMasterEnable'),checked:d.en,defaultValue:false,slotKey:eff,testId:'prism-wp-master-enabled',onChange:sv,onReset:sv});
  const vfStrip=sp?.renderWallpaperViewfinder
    ?sp.renderWallpaperViewfinder(c,{slotKey:eff,enabled:d.en,lightBadge,masterToggle:mTog})
    :/* CH20_ELIDE_START */dv(c,'wp-current-strip',[dv(c,'wp-thumb-mini',null,{'aria-hidden':'true'}),dv(c,'wp-strip-meta',[dv(c,'wp-strip-top',[dv(c,'wp-strip-titles wp-strip-info',[mk(c,'span',{class:'wp-strip-name'})]),lightBadge])])],{...td('current-strip'),'data-slot':eff})/* CH20_ELIDE_END */;
  const stEl=ui.stickyEl=kit.section(c,{
    id:'wp-sticky',className:'dock-group is-subdominant wp-sticky-card',attrs:td('sticky'),
    children:sp?.renderWallpaperViewfinder?[vfStrip,ui.subBarHost]:[mTog,vfStrip,ui.subBarHost],
  });
  apStrip(c,stEl,d,eff);
  if(stEl?.style)Object.assign(stEl.style,{position:'relative',zIndex:'6'});
  hostBox.appendChild(stEl);
  if(rmMode){
    let rmCard=null;
    const needMot=rmMode==='motion-off'||rmMode==='both',needRm=rmMode==='rm'||rmMode==='both';
    const onResume=async()=>{
      const h=c?.doc?.documentElement,w=c?.win||G,wc=c?.win?.__agPrismWallpaper||gw('__agPrismWallpaper'),patch={};
      if(needRm){try{h?.setAttribute?.('data-ag-cs-ignore-rm','1');}catch{}if(O(c?.state?.config))c.state.config.ignoreReducedMotion=true;patch.ignoreReducedMotion=true;}
      if(needMot){try{h?.setAttribute?.('data-ag-cs-motion','standard');}catch{}if(O(c?.state?.config))c.state.config.motionLevel='standard';patch.motionLevel='standard';}
      if(rmCard)rmCard.hidden=true;
      try{await Promise.resolve(c.patchConfig?.(patch));}catch{}
      try{const CE=w?.CustomEvent||(typeof CustomEvent==='function'?CustomEvent:null);w?.dispatchEvent?.(CE?new CE('ag-prism-rm-change',{detail:patch}):{type:'ag-prism-rm-change',detail:patch});}catch{}
      try{wc?.syncVideoPlayback?.();}catch{}
      c.toast?.(tx(c,'wpRmResumedToast'),'ok');
    };
    const rTitle=rmMode==='motion-off'?tx(c,'wpMotionOffTitle',tx(c,'ovMotion','Paused (Motion off)')):tx(c,'wpRmTitle');
    const rDesc=rmMode==='motion-off'?tx(c,'wpMotionOffDesc',`${tx(c,'appMotionLevel','Motion')}: ${tx(c,'wsOff','Off')} \u00b7 ${tx(c,'ovMotion','Paused (Motion off)')}`):(rmMode==='both'?`${tx(c,'wpRmDesc')} (${tx(c,'ovMotion','Paused (Motion off)')})`:tx(c,'wpRmDesc'));
    const rBtn=rmMode==='motion-off'?tx(c,'wpMotionOffResumeBtn',tx(c,'wpRmResumeBtn','Enable Motion Playback')):tx(c,'wpRmResumeBtn');
    rmCard=dv(c,'dock-guide-card',[
      dv(c,'dock-guide-head',[mk(c,'span',{class:'dock-guide-title',text:rTitle})]),
      mk(c,'p',{class:'ctrl-desc',text:rDesc}),
      dv(c,'dock-btn-row',[bt(c,'btn-primary dock-btn-sm',rBtn,()=>void onResume(),'rm-resume')]),
    ],{role:'status','data-pause-reason':rmMode,...td('rm-banner')});
    hostBox.appendChild(rmCard);
  }
  const wEvt=c?.win||G;
  if(Fn(wEvt?.addEventListener)){
    const onRmEvt=()=>{if(ui.box===box&&ui.renderGen===gen&&(!c?.state?.activeTab||c.state.activeTab==='wallpaper'))render(box,c);};
    try{wEvt.addEventListener('ag-prism-rm-change',onRmEvt);c.onTabCleanup?.(()=>{try{wEvt.removeEventListener('ag-prism-rm-change',onRmEvt);}catch{}});}catch{}
  }
  if(ui.loadErr&&!ui.hydrated){
    const rty=()=>{ui.loadErr=null;ui.hydrated=ui.hydrating=false;if(ui.box)render(ui.box,c);};
    hostBox.appendChild(Fn(kit?.loadErrCard)?kit.loadErrCard(c,ui.loadErr,rty,'prism-wp-load-error','prism-wp-load-retry'):dv(c,'dock-human-error',[dv(c,'err-what',null,{text:tx(c,'loadFailed')}),bt(c,'btn-subtle dock-btn-sm',tx(c,'errAct.retry'),rty,'load-retry')],{role:'alert',...td('load-error')}));
  }
  if(ui.subtab==='optics')opt()?.renderOptics(hostBox,c,{cfg,slotKey:eff,slotCfg:sc},(p,o)=>callWp(c,'save-config',p,o));
  else{const isS=ui.subtab==='scene',s=dv(c,isS?'wp-scene-host':'wp-gallery-host',null,isS?'scene-host':'gallery-host');hostBox.appendChild(s);isS?mountSceneTab(s,c,gen,eff,wp,cfg,sn):mountGal(s,c,gen);}
  ui.footerEl=mk(c,'footer',{class:'dock-footer-note','data-prism-control':'wp.disableModule',...td('quiet-footer')},[mk(c,'span',{class:'dock-footer-text',text:tx(c,'wpDisableDesc')}),dv(c,'dock-footer-actions',[bt(c,'btn-danger-quiet',tx(c,'wpDisableBtn'),()=>{const fn=c.disableModuleWithUndo||gB(c)?.disableModuleWithUndo;if(Fn(fn))void fn({ctx:c,moduleId:'wallpaper',moduleLabel:tx(c,'tabWallpaper','Wallpaper'),fallbackTab:'appearance'});},'disable-btn')])]);
  gal()?.syncFooter?.(c,bridge);hostBox.appendChild(ui.footerEl);
  if(openFolds.size){const nextDs=box.querySelectorAll?.('details[data-dock-fold]')||[];for(let i=0;i<nextDs.length;i++){const fk=nextDs[i].getAttribute?.('data-dock-fold');if(fk&&openFolds.has(fk)){nextDs[i].open=true;nextDs[i].setAttribute?.('open','');}}}
}

function getSearchItems(c){
  const{wp,cfg}=gWp(c),eff=resolveSlotKey(c),hasScene=resolveActiveScene(wp,cfg).isScene;
  const gG=tx(c,'wpSubGallery'),gO=tx(c,'wpSubOptics'),gS=tx(c,'wpSubScene'),rawO=opt()?.getOpticsSearchItems?.(c);
  const m=(r)=>{const[k,tk,kw,st]=r.split('|'),t=tx(c,tk),sub=st||'gallery',secId=sub==='scene'?'wp-scene':(k==='wp.enabled'?'wp-sticky':(k==='wp.steam'?'wp-steam':'wp-gallery')),secLbl=sub==='scene'?gS:gG;return{id:'wallpaper:'+k,key:k,fieldId:k,sectionId:secId,sectionLabel:secLbl,tab:'wallpaper',subtab:sub,subTab:sub,section:secLbl,title:t,label:t,keywords:kw.split(' ')};};
  const base='wp.enabled|wpMasterEnable|wallpaper;wp.gallery|wpCuratedWorlds|world search filter;wp.local|wpLocalImport|local video;wp.steam|wpSteamTitle|steam scene dlc;wp.recent|wpRecentTitle|recent'.split(';');
  if(hasScene)base.push('wp.sceneProps|wpSubScene|scene properties live|scene');
  base.push('wp.disableModule|wpDisableBtn|disable uninstall');
  return[...base.map(m),...(A(rawO)?rawO.map((o)=>({...o,key:o.key||o.controlKey,fieldId:o.fieldId||o.key||o.controlKey,sectionId:o.sectionId||'wp-optics-director',sectionLabel:o.sectionLabel||o.section||gO,tab:'wallpaper',subtab:'optics',subTab:'optics',section:o.section||gO,title:o.title||o.label})):[])];
}
G.__agPrismDockModules=G.__agPrismDockModules||{};
const mod=G.__agPrismDockModules.wallpaper={render,getSearchItems,resolveSlotKey};
if(typeof module==='object'&&module&&module.exports)module.exports=mod;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:this);
