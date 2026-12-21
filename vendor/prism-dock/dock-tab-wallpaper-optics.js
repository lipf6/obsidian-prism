// Obsidian Prism Dock -- Wallpaper Optics Subtab Module
(function(R){'use strict';
const G=R||(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);if(!G)return;
const O=(v)=>!!(v&&typeof v==='object'&&!Array.isArray(v)),Fn=(v)=>typeof v==='function';
const pG=(x,ck,gk)=>x?.[ck]||G[gk]||(typeof window!=='undefined'?window[gk]:null)||null;
const gK=(x)=>pG(x,'uiKit','__agPrismDockUiKit'),gB=(x)=>pG(x,'bridges','__agPrismDockBridges'),gS=(x)=>pG(x,'store','__agPrismDockStore'),gW=(x)=>x?.win?.__agPrismWallpaper||pG(0,'','__agPrismWallpaper'),gSp=(x)=>pG(x,'specimen','__agPrismDockSpecimen');
const tx=(x,k,fb)=>{const f=gB(x)?.tx;if(Fn(f))return f(x,k,fb);/* CH20_ELIDE_START */if(Fn(x?.t))try{const r=x.t(k,fb);if(typeof r==='string'&&r.trim()&&r!==k)return r;}catch{}return fb||k;/* CH20_ELIDE_END */};
const clp=(v,a,b,fb)=>{const n=+v;return!Number.isFinite(n)?fb:n<a?a:n>b?b:n;};
const eq=(a,b)=>{const f=gB()?.eqVal||gS()?.eqVal;return Fn(f)?f(a,b):/* CH20_ELIDE_START */(a===b||(typeof a==='boolean'||typeof b==='boolean'?!!a===!!b:a!==''&&b!==''&&a!=null&&b!=null&&Number.isFinite(+a)&&Number.isFinite(+b)?Math.abs(+a-+b)<=1e-6:String(a)===String(b)))/* CH20_ELIDE_END */;};
const sE=(x,e)=>Fn(x?.showHumanError)?x.showHumanError(e):(Fn(gB(x)?.showHumanError)?gB(x).showHumanError(e,{ctx:x}):/* CH20_ELIDE_START */(x?.toast?.(tx(x,'er.gen.w'),'err'),null)/* CH20_ELIDE_END */);
const syR=(r,c,d)=>{const b=r?.querySelector?.('[data-reset-key]');if(!b)return;const m=!eq(c,d);b.hidden=!m;m?b.removeAttribute?.('hidden'):b.setAttribute?.('hidden','');b.classList?.toggle?.('is-modified',m);};
const rSk=()=>'dark';
const nW=(c,ws)=>{const r=O(ws)?ws:{},cfg=O(r.cfg)?r.cfg:(O(r.config)?r.config:r),sl=O(cfg.slots)?cfg.slots:{},pk=O(r.slotCfg)?r.slotCfg:(O(sl.dark)?sl.dark:(O(cfg.activeSlot)?cfg.activeSlot:(sl.light||{})));return{cfg,activeSlotKey:'dark',slotKey:'dark',slotCfg:O(pk)?pk:{}};};
const exV=(c,s)=>({directorMood:['auto','editorial','focus','immersive'].includes(s.directorMood)?s.directorMood:'auto',stage:['melt','island','aperture'].includes(s.stage)?s.stage:'melt',adaptiveTint:c.adaptiveTint!==false,bottomAura:s?.advanced?.bottomAura!==false,opacity:clp(s.exposure??s.opacity??c.opacity,0.1,0.95,0.36),blurPx:Math.round(clp(s.blurPx??c.blurPx,0,18,0)),fit:(s.fit||c.fit)==='contain'?'contain':'cover',pauseOnBlur:c.pauseOnBlur!==false});
const hasM=(s)=>!!(s?.source?.kind&&s.source.kind!=='builtin');
function renderOptics(ct,x,ws,svW){
  if(!x)return null;const k=gK(x),st=gS(x);if(!k)return null;
  const{cfg,slotKey:sk,slotCfg:sc}=nW(x,ws),v=exV(cfg,sc),pct=(n)=>`${Math.round(n*100)}%`,sm={slot:sk,slotKey:sk};
  const pre=()=>{if(cfg.enabled)return{};const o=x?.state?.config?.themeOverride;return{preWallpaperTheme:o==='auto'||o==='dark'||o==='light'?o:'auto'};};
  const pub=(p)=>{if(Fn(st?.setWallpaperState))try{st.setWallpaperState({effectiveSlotKey:sk,activeSlotKey:sk,...p});}catch{}};
  pub({slots:{[sk]:{...sc,opacity:v.opacity,exposure:v.opacity}},config:{...cfg,adaptiveTint:v.adaptiveTint,pauseOnBlur:v.pauseOnBlur}});
  const syS=(f,nv,p0)=>{
    const p=O(p0)?p0:{};
    if(f==='bottomAura'){const b=!!nv,sA=(t)=>{if(O(t))t.advanced={...(O(t.advanced)?t.advanced:{}),bottomAura:b};};sA(sc);for(const r of[cfg.slots,x.state?.wallpaper?.slots])if(O(r))sA(O(r[sk])?r[sk]:(r[sk]={}));const h=(x.doc||x.win?.document||G.document)?.documentElement;if(h?.getAttribute?.('data-ag-wp-live'))try{h.setAttribute('data-ag-wp-bottom-aura',b?'1':'0');}catch{}pub({slots:{[sk]:{advanced:{bottomAura:b}}}});return p;}
    const sp=f==='opacity'?{opacity:nv,exposure:nv}:{[f]:nv};Object.assign(sc,sp);Object.assign(cfg,sp);
    for(const sl of[cfg.slots,x.state?.wallpaper?.slots])if(O(sl))Object.assign(O(sl[sk])?sl[sk]:(sl[sk]={}),sp);
    if(O(x.state?.wallpaper)){const w=x.state.wallpaper;if(O(w.config))Object.assign(w.config,sp);Object.assign(w,sp);}
    pub({slots:{[sk]:sp},config:sp});return p;
  };
  const svK=(ky,nv,p)=>{syS(ky.startsWith('wp.')?ky.slice(3):ky,nv,p);return Fn(svW)?Promise.resolve(svW(p,{silentBusy:true,skipRefresh:true})):Fn(st?.setConfigKey)?Promise.resolve(st.setConfigKey(ky,nv,x)):Fn(x.callWallpaper)?Promise.resolve(x.callWallpaper('save-config',p)):Promise.resolve(null);};
  const rstF=async(ky,f,dv,bp)=>{syS(f,dv,bp(dv));if(Fn(x.callWallpaper))try{const r=await x.callWallpaper('reset-optics-field',{field:f==='bottomAura'?'advanced.bottomAura':f,...sm});if(r&&r.ok!==false)return r;if(r?.code&&r.code!=='unknown_action'){sE(x,r);return r;}}catch(e){sE(x,e);return null;}return svK(ky,dv,bp(dv));};
  const up={};
  const mC=(kd,s)=>{
    const iT=kd==='toggle';let cur=iT?!!s.v:s.v,sup=0,rw=null;
    const ap=(nx)=>{cur=iT?!!nx:String(nx);if(!rw)return;const el=iT?((sw)=>sw&&(sw.getAttribute?.('aria-checked')==='true')!==cur?sw:null)(rw.querySelector?.('.prism-switch')):Array.from(rw.querySelectorAll?.('.seg-btn')||[]).find((b)=>b.getAttribute?.('data-value')===cur);if(el){sup=1;try{el.click();}finally{sup=0;}}syR(rw,cur,s.d);};
    const bs={key:s.k,title:s.l,defaultValue:s.d,slotKey:sk,onChange:(n)=>{if(!sup){cur=iT?!!n:String(n);syR(rw,cur,s.d);void svK(s.k,cur,s.bp(cur));}},onReset:(d)=>{ap(iT?!!d:d);void rstF(s.k,s.f,cur,s.bp);}};
    rw=iT?k.toggleRow(x,{...bs,checked:cur,testId:s.id}):k.segmentRow(x,{...bs,value:cur,stacked:true,rowClass:'ctrl-row prism-row',segClass:s.sc||'seg-group prism-seg',btnClass:'seg-btn',testIdPrefix:s.tp,options:s.os});
    syR(rw,cur,s.d);up[s.f]=ap;return rw;
  };
  const mS=(f,tk,mn,mx,st0,d,fm,bp)=>{
    let last=+v[f],rw=null;const sp=gSp(x);const pv=(n)=>{try{gW(x)?.previewVisualVars?.({[f]:n});}catch{}},nv=(r)=>{const n=clp(r,mn,mx,d);return st0>=1?Math.round(n):+n.toFixed(2);};
    const ap=(r)=>{const n=nv(r);last=n;if(rw){const re=rw.querySelector?.('.prism-range'),ve=rw.querySelector?.('.prism-slider-val');if(re)re.value=String(n);if(ve)ve.textContent=fm(n);rw.__agSyncDial?.();syR(rw,n,d);}pv(n);};
    rw=k.sliderRow(x,{key:'wp.'+f,controlAttr:'wp.'+f,title:tx(x,tk),min:mn,max:mx,step:st0,value:v[f],defaultValue:d,slotKey:sk,format:fm,bindGhost:true,rowClass:'ctrl-row prism-slider-row',testId:`prism-wp-slider-${f}`,attrs:{'data-testid':`prism-dock-ctrl-wp-${f}`},onInput:(n)=>{const c=clp(n,mn,mx,d);syR(rw,c,d);pv(c);},onCommit:(r)=>{const n=nv(r);syR(rw,n,d);if(!eq(n,last)){last=n;void svK('wp.'+f,n,bp(n));}},onReset:(d0)=>{ap(d0);void rstF('wp.'+f,f,d0,bp);}});
    sp?.enhanceDialkitSlider?.(rw,{ctx:x});
    syR(rw,v[f],d);up[f]=ap;return rw;
  };
  const mO=(s)=>s.split(' ').map((p)=>{const[va,lk]=p.split(':');return{value:va,label:tx(x,lk)};});
  const mdR=mC('seg',{k:'wp.directorMood',f:'directorMood',v:v.directorMood,d:'auto',l:tx(x,'wpOpticsMood'),tp:'prism-wp-mood',sc:'seg-group prism-seg is-row-4',os:mO('auto:wpMoodAuto editorial:wpMoodEditorial focus:wpMoodFocus immersive:wpMoodImmersive'),bp:(n)=>({enabled:true,...pre(),...sm,directorMood:n})});
  const stR=mC('seg',{k:'wp.stage',f:'stage',v:v.stage,d:'melt',l:tx(x,'wpOpticsStage'),tp:'prism-wp-stage',os:mO('melt:wpStageMelt island:wpStageIsland aperture:wpStageAperture'),bp:(n)=>({enabled:true,...pre(),...sm,stage:n})});
  const atR=mC('toggle',{k:'wp.adaptiveTint',f:'adaptiveTint',v:v.adaptiveTint,d:true,l:tx(x,'wpAdaptiveTint'),id:'prism-wp-adaptive-tint',bp:(n)=>({adaptiveTint:n})});
  const baR=mC('toggle',{k:'wp.bottomAura',f:'bottomAura',v:v.bottomAura,d:true,l:tx(x,'wpBottomAura'),id:'prism-wp-bottom-aura',bp:(n)=>({...sm,advanced:{bottomAura:n}})});
  const sls=[mS('opacity','wpOpacity',0.1,0.95,0.01,0.36,pct,(n)=>({...sm,opacity:n,exposure:n})),mS('blurPx','wpBlur',0,18,1,0,(n)=>`${Math.round(n)}px`,(n)=>({...sm,blurPx:Math.round(n)}))];
  const ftR=hasM(sc)?mC('seg',{k:'wp.fit',f:'fit',v:v.fit,d:'cover',l:tx(x,'wpFit'),tp:'prism-wp-fit',os:mO('cover:wpFitCover contain:wpFitContain'),bp:(n)=>({...sm,fit:n})}):null;
  const psR=mC('toggle',{k:'wp.pauseOnBlur',f:'pauseOnBlur',v:v.pauseOnBlur,d:true,l:tx(x,'wpPauseBlur'),id:'prism-wp-pause-blur',bp:(n)=>({pauseOnBlur:n})});
  const rpR=k.actionRow(x,{key:'wp.resetMediaPreset',title:tx(x,'wpResetMediaPreset'),buttonLabel:tx(x,'btnResetDefault'),buttonClass:'btn-subtle',testId:'prism-wp-reset-media-preset',onClick:async(_e,b)=>{
    if(!Fn(x.callWallpaper)||b?.disabled)return;if(b){b.disabled=true;b.classList?.add('is-loading');}
    try{const r=await x.callWallpaper('reset-media-preset',sm);if(r&&r.ok!==false){const nc=O(r.config)?r.config:{...cfg,slots:{...(cfg.slots||{}),[sk]:{}}},ns=O(nc.slots?.[sk])?nc.slots[sk]:{},nv=exV(nc,ns);Object.assign(cfg,nc);Object.assign(sc,ns);if(O(x.state?.wallpaper))x.state.wallpaper={...x.state.wallpaper,config:nc,...nc};pub({config:nc,slots:nc.slots});for(const[fk,fn]of Object.entries(up))if(nv[fk]!==void 0)fn(nv[fk]);x.toast?.(tx(x,'statusSaved'),'ok');}else sE(x,r||{error:'config_write_failed'});}catch(e){sE(x,e||{offline:true});}finally{if(b){b.disabled=false;b.classList?.remove('is-loading');}}
  }});
  const isLightMode=(()=>{try{const h=(x.doc||x.win?.document||G.document)?.documentElement;const a=h?.getAttribute?.('data-ag-cs-theme')||h?.getAttribute?.('data-ag-wp-live');if(a==='light'||a==='dark')return a==='light';}catch{}return x?.state?.theme==='light';})();
  const lightNote=isLightMode?k.mk(x,'div',{class:'dock-notice-soft',text:tx(x,'wpLightVeilHint'),attrs:{'data-testid':'prism-wp-light-veil-hint'}}):null;
  const sp=gSp(x);
  const stLbl=tx(x,v.stage==='island'?'wpStageIsland':(v.stage==='aperture'?'wpStageAperture':'wpStageMelt'));
  const advSum=ftR?`${stLbl} \u00b7 ${tx(x,v.fit==='contain'?'wpFitContain':'wpFitCover')}`:stLbl;
  const coreSec=k.section(x,{id:'wp-optics-director',className:'dock-group is-spacious',title:`01 / ${tx(x,'swSecCoreWp',tx(x,'wallpaper.opticsDirectorTitle'))}`,children:[lightNote,mdR,...sls].filter(Boolean)});
  const advKids=[stR,ftR,atR,baR,psR,rpR].filter(Boolean);
  const advSec=sp?.renderDrawer
    ?sp.renderDrawer(x,{num:'02',foldId:'wp-optics-adv',sectionId:'wp-optics-playback',title:tx(x,'swSecWpAdv',tx(x,'wallpaper.opticsPlaybackTitle')),summary:advSum,children:advKids})
    :/* CH20_ELIDE_START */k.mk(x,'details',{class:'prism-fold swiss-drawer',attrs:{'data-dock-fold':'wp-optics-adv','data-dock-section':'wp-optics-playback'}},[
      k.mk(x,'summary',{class:'prism-fold-summary'},[k.mk(x,'span',{class:'swiss-drawer-title'},[k.mk(x,'span',{class:'swiss-idx-num',text:'02'}),k.mk(x,'span',{text:`/ ${tx(x,'swSecWpAdv',tx(x,'wallpaper.opticsPlaybackTitle'))}`})]),k.mk(x,'span',{class:'swiss-drawer-right'},[k.mk(x,'span',{class:'swiss-drawer-sum',text:advSum}),k.mk(x,'span',{class:'prism-fold-chevron',text:'\u25be','aria-hidden':'true'})])]),
      k.mk(x,'div',{class:'prism-fold-body'},advKids),
    ])/* CH20_ELIDE_END */;
  const body=k.mk(x,'div',{class:'wp-subtab-body',attrs:{'data-subtab':'optics','data-slot':sk}},[coreSec,advSec]);
  ct?.appendChild?.(body);return body;
}
function getOpticsSearchItems(x){
  const g=tx(x,'wpSubOptics'),sF=hasM(nW(x,x?.state?.wallpaper||x?.state?.wallpaperState||gS(x)?.getState?.()?.wallpaper).slotCfg);
  const ls='wp.directorMood|wpOpticsMood|director mood auto editorial focus immersive|0;wp.stage|wpOpticsStage|stage melt island aperture|0;wp.opacity|wpOpacity|opacity exposure brightness clarity reveal slider|0;wp.blurPx|wpBlur|blur gaussian softness px slider|0;wp.fit|wpFit|fit cover contain aspect|0;wp.adaptiveTint|wpAdaptiveTint|adaptive tint color wallpaper follow theme|1;wp.bottomAura|wpBottomAura|bottom aura ambient glow horizon wallpaper light|1;wp.pauseOnBlur|wpPauseBlur|pause blur video battery performance|1;wp.resetMediaPreset|wpResetMediaPreset|reset media preset default optics|1'.split(';');
  return ls.map((r)=>r.split('|')).filter(([k])=>k!=='wp.fit'||sF).map(([k,lk,kw,si])=>{const t=tx(x,lk),sId=si==='1'?'wp-optics-playback':'wp-optics-director';return{id:`wallpaper:${k}`,key:k,tab:'wallpaper',subtab:'optics',subTab:'optics',fieldId:k,controlKey:k,sectionId:sId,sectionLabel:g,selector:`[data-prism-control="${k}"]`,section:g,group:g,title:t,label:t,keywords:kw};});
}
const api={renderOptics,getOpticsSearchItems,resolveSlotKey:rSk};
G.__agPrismDockWallpaperOptics=api;
if(typeof globalThis!=='undefined'&&globalThis&&globalThis!==G)globalThis.__agPrismDockWallpaperOptics=api;
if(typeof window!=='undefined'&&window&&window!==G)window.__agPrismDockWallpaperOptics=api;
if(typeof module==='object'&&module&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:this);
