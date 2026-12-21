// Obsidian Prism Dock -- Themes Tab (thin on-demand gallery shell)
(function(G){'use strict';if(!G)return;
const W0=typeof window!=='undefined'?window:G,C={gp:0,gv:0,ui:{}},gW=(x)=>x?.win||W0,gR=(x,c,g)=>x?.[c]||G[g]||W0[g]||0,dEl=(x)=>(x?.doc||W0.document)?.documentElement,gal=(x)=>gW(x)?.__agPrismThemeGallery||G.__agPrismThemeGallery||0;
const BM=Object.freeze({id:'borealis',name:'Borealis',builtin:!0,kind:'theme',capabilities:{palette:!1,lightPreset:!1,darkAura:!1,accentTone:!1,cornerStyle:!1,logoInk:1,supportsWallpaper:!1,supportsMascot:!1}});
const gB=(x)=>gR(x,'bridges','__agPrismDockBridges'),tx=(x,k,fb)=>gB(x)?.tx?.(x,k,fb)??/* CH20_ELIDE_START */(x?.t?.(k,fb)||fb||k)/* CH20_ELIDE_END */;
const gC=(x)=>gB(x)?.gCfg?.(x)??/* CH20_ELIDE_START */(x?.state?.config||x?.state||{})/* CH20_ELIDE_END */;
const hasA=(x)=>{const s=x?.state;return!!(dEl(x)?.hasAttribute?.('data-astra-engine')||s?.dlcState?.astraInstalled||s?.dlc?.astraInstalled||s?.config?.__astraInstalled);};
const pt=(x,o)=>x?.patchConfig?Promise.resolve(x.patchConfig(o)).catch((e)=>(x.showHumanError?.(e||{code:'config_write_failed'}),null)):Promise.resolve(null);
function render(ct,x){
  const K=gR(x,'uiKit','__agPrismDockUiKit');if(!ct||!x||!K)return;K.clr(ct);
  const M=K.mk,cfg=gC(x),t=(k,fb)=>tx(x,k,fb),rT=String(cfg.themeId||'classic'),g=gal(x);
  const fb=/* CH20_ELIDE_START */(()=>{const ok=(p)=>p?.kind==='theme'&&p.installed!==!1&&p.verified!==!1&&!p.corrupted&&!p.sleeping&&p.enabled!==!1,ls=[{id:'classic',value:'classic',label:t('appThemeClassic')},{id:'borealis',value:'borealis',label:t('appThemeBorealis','Borealis')}],sn=new Set(['classic','borealis','theme-borealis','lithos-demo']),dl=x.state?.dlcState||x.state?.dlc;for(const p of dl?[...(dl.installed||[]),...(dl.packs||[])]:[]){const i=p?.id?.trim?.();if(i&&!sn.has(i)&&ok(p)){sn.add(i);ls.push({id:i,value:i,label:p.name?.trim?.()||i});}}return{ls,tid:ls.some((z)=>z.id===rT)?rT:'classic'};})()/* CH20_ELIDE_END */;
  const tid=fb?fb.tid:rT;if(tid==='borealis'&&x.state)x.state.themeManifest=BM;
  const sub=String(x.state?.activeSubtab||'').trim().toLowerCase();
  if((!g||!C.gv)&&!C.gp&&x.callDock){const had=!!g,pendH=String(x.state?.highlightSection||'');C.gp=1;Promise.resolve(x.callDock('theme-gallery-open',{})).then((r)=>{C.gp=0;if(had||r?.ok)C.gv=1;if(r?.ok&&gal(x)){if(pendH&&x.state)x.state.highlightSection=pendH;if(!had||r.injected)x.refresh?.();}},()=>{C.gp=0;if(had)C.gv=1;});}
  x.onTabCleanup?.(()=>{C.gv=0;});
  let g1;
  if(typeof g?.renderThemeGallery==='function'){
    g1=M(x,'div',{class:'pd-theme-gallery-host','data-dock-section':'themes-pack','data-testid':'prism-dock-theme-gallery-host'});
    g.renderThemeGallery({...x,config:cfg,patchConfig:(p)=>pt(x,p),onCleanup:x.onTabCleanup,closeDock:()=>x.close?.()},g1,{dlcState:x.state?.dlcState||x.state?.dlc||0,uiState:C.ui,detailThemeId:sub,onRerender:()=>x.refresh?.()});
  }else{
    const sEl=M(x,'div',{class:'pd-theme-ext-slot','data-theme-slot':tid,'data-testid':'prism-dock-theme-ext-slot'}),sA=gW(x)?.__agPrismThemeDockSlots?.[tid];
    const isDk=()=>{const o=cfg.themeOverride,s=x.state||{};return(/^(dark|light)$/.test(o)?o:s.resolvedTheme||s.effectiveTheme||s.hostTheme||s.activeTheme||s.theme||dEl(x)?.getAttribute?.('data-ag-cs-theme'))!=='light';};
    if(typeof sA?.mount==='function'){try{sA.mount(sEl,{config:cfg,patchConfig:(p)=>pt(x,p),getThemeId:()=>tid,getPreset:()=>String(cfg.borealisHomePreset||'terracotta'),setPreset:(p)=>pt(x,{borealisHomePreset:p}),isDark:isDk,closeDock:()=>x.close?.()});}catch{}x.onTabCleanup?.(()=>{try{sA.unmount?.(sEl);}catch{}});}
    const fs=/* CH20_ELIDE_START */(()=>{const sel=(k,lk,v,its,cb)=>K.selectRow(x,{key:k,title:t(lk),value:v,defaultValue:k==='themeId'?'classic':'terracotta',options:its,attrs:{'data-testid':'prism-dock-ctrl-'+k},onChange:cb||((n)=>void pt(x,{[k]:n}))}),hS=Boolean(sEl.childNodes?.length||sEl.children?.length),bp='terracotta|Terracotta;porcelain|Porcelain;lilac_mint|LilacMint;deep_night|DeepNight'.split(';');return[sel('themeId','appThemeId',tid,fb.ls,(nx)=>void pt(x,{themeId:nx}).then(()=>{if(nx==='borealis'&&x.state)x.state.themeManifest=BM;x.refresh?.();})),tid==='borealis'&&!hS?sel('borealisHomePreset','appBorealisHomePreset',String(cfg.borealisHomePreset||'terracotta'),bp.map((s)=>{const[k,l]=s.split('|');return[k,t('ao.borealis'+l)];})):0];})()/* CH20_ELIDE_END */||[];
    g1=K.section(x,{id:'themes-pack',className:'dock-group is-spacious',title:'01 / '+t('tabThemes'),children:[...fs,sEl].filter(Boolean)});
  }
  const rH=dEl(x),MO=gW(x)?.MutationObserver;
  if(rH&&MO){let pa=hasA(x);const mo=new MO(()=>{if(hasA(x)!==pa){pa=!pa;x.refresh?.();}});try{mo.observe(rH,{attributes:!0,attributeFilter:['data-astra-engine']});x.onTabCleanup?.(()=>mo.disconnect());}catch{}}
  ct.appendChild(g1);
}
const SR='themeId|0||appThemeId|theme pack borealis classic gallery;borealisHomePreset|3|borealis|appBorealisHomePreset|borealis preset terracotta porcelain lilac mint deep night ceramic;palette|2|classic|appPalette|classic obsidian warm host palette;darkAuraStyle|2|classic|appDarkAuraStyle|classic glow prism neon;darkAura|2|classic|appDarkAura|classic glow aura;lightPreset|2|classic|appLightPreset|classic crystal alabaster light paper;accentTone|2|classic|appAccentTone|classic cobalt iris amber mono accent;cornerStyle|2|classic|appCornerStyle|classic radius corner sharp soft;logoInk|2|classic|appLogoInk|classic logo ink accent;astraSynergy|1|astra|appAstraTitle|ad astra external theme synergy host palette'.split(';');
function getSearchItems(x){
  const s=[tx(x,'tabThemes'),tx(x,'appAstraTitle'),tx(x,'appThemeClassic','Classic Obsidian'),tx(x,'appThemeBorealis','Borealis')],c=gC(x);
  const ov=String(c.themeOverride||''),st=x?.state||{},lt=(ov==='light'||ov==='dark'?ov:(st.resolvedTheme||st.theme||dEl(x)?.getAttribute?.('data-ag-cs-theme')))==='light';
  return SR.map((r)=>r.split('|')).filter(([k])=>(k==='astraSynergy'?hasA(x):k==='lightPreset'?lt:(k==='darkAuraStyle'||k==='darkAura')?!lt:!0)).map(([k,i,sub,tk,kw])=>{
    const l=tx(x,tk),si=+i===1?'themes-astra-synergy':(+i===2?'classic-colors':'themes-pack');
    return{id:'themes:'+k,key:k,fieldId:k,tab:'themes',...(sub?{subtab:sub,subTab:sub}:null),sectionId:si,section:si,sectionLabel:s[+i],title:l,label:l,collapsed:!1,keywords:kw.split(' ')};
  });
}
const mod={render,getSearchItems};(G.__agPrismDockModules=G.__agPrismDockModules||{}).themes=mod;
if(typeof module==='object'&&module&&module.exports)module.exports=mod;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:this);
