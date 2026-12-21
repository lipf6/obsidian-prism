// Obsidian Prism Dock -- Appearance Tab
(function(G){'use strict';if(!G)return;
const F=Object.freeze,MV=new Set(['off','subtle','standard','ultra']),CC=F({palette:1,lightPreset:1,darkAura:1,accentTone:1,cornerStyle:1,logoInk:1,supportsWallpaper:1,supportsMascot:1}),BC=F({...CC,palette:false,lightPreset:false,darkAura:false,accentTone:false,cornerStyle:false,supportsWallpaper:false,supportsMascot:false}),LG=F({palette:{claude:'warm'},performanceMode:{auto:'balanced',eco:'performance'}});
const SCENE_PRESETS=F({
  ultra:F({motionLevel:'ultra',targetFps:'180',homeRipple:!0,homeGlow:!0,sidebarCompact:!1,smoothCaret:!0,ambientIntensity:'100'}),
  focus:F({motionLevel:'subtle',targetFps:'120',homeRipple:!1,homeGlow:!1,convRipple:'off',mascot:'off',sidebarCompact:!0,smoothCaret:!0,ambientIntensity:'35'}),
  eco:F({motionLevel:'off',targetFps:'60',homeRipple:!1,homeGlow:!1,convRipple:'off',mascot:'off',sidebarCompact:!1,smoothCaret:!1,ambientIntensity:'0'}),
});
const gR=(x,ck,gk)=>x?.[ck]||G[gk]||(typeof window!=='undefined'?window[gk]:null)||null;
const gK=(x)=>gR(x,'uiKit','__agPrismDockUiKit'),gB=(x)=>gR(x,'bridges','__agPrismDockBridges'),gS=(x)=>gR(x,'store','__agPrismDockStore'),gSp=(x)=>gR(x,'specimen','__agPrismDockSpecimen');
const gW=(x)=>x?.win||(typeof window!=='undefined'?window:G),dEl=(x)=>(x?.doc||(typeof document!=='undefined'?document:null))?.documentElement;
const DF=F({themeOverride:'auto',themeId:'classic',darkAura:'subtle',homeGlow:!0,homeRipple:!0,codeLigatures:!1,ignoreReducedMotion:!1,uiFont:'default',uiFontCustom:'',terminalFont:'default',terminalFontCustom:'',customCss:'off',...(G.__agPrismDockStore?.DEFAULT_CONFIG||null)});
const dF=(x)=>{const s=gS(x)?.DEFAULT_CONFIG;return s?{...DF,...s}:DF;};
const C={mt:'',m:null,mp:'',va:null,ca:null};
const sCol=(el,h)=>{if(!el)return;h=!!h;el.setAttribute('data-collapsed',h?'1':'0');if(h){el.setAttribute('aria-hidden','true');el.setAttribute('inert','');}else{el.removeAttribute('aria-hidden');el.removeAttribute('inert');}};
const subBox=(x,M,id,col,ks)=>{const w=M(x,'div',{class:'ws-subparams','data-app-subparams':id},[M(x,'div',{class:'ws-subparams-inner'},ks.filter(Boolean))]);sCol(w,col);return w;};
const tx=(x,k,fb)=>gB(x)?.tx?gB(x).tx(x,k,fb):/* CH20_ELIDE_START */(typeof x?.t==='function'?x.t(k,fb):fb||k)/* CH20_ELIDE_END */;
const gC=(x)=>gB(x)?.gCfg?gB(x).gCfg(x):/* CH20_ELIDE_START */(x?.state?.config&&typeof x.state.config==='object'?x.state.config:(x?.state||{}))/* CH20_ELIDE_END */;
const vO=(c,k,df=DF)=>{const r=c[k];if(r==null)return df[k];if(typeof df[k]==='boolean')return typeof r==='boolean'?r:r==='on'||r==='true'||r==='1';const s=String(r),m=LG[k];return m&&Object.prototype.hasOwnProperty.call(m,s)?m[s]:s;};
const ACCENT_DOTS=F({follow:'linear-gradient(135deg,#60a5fa,#a78bfa,#38bdf8)',cobalt:'#60a5fa',iris:'#a78bfa',amber:'#f2b84b',mono:'#94a3b8'});
const hasAstra=(x)=>false;
const isW=(x)=>{const st=x?.state||{},sw=gS(x)?.getState?.()?.wallpaper;if(st.wallpaper?.config?.enabled||st.wallpaper?.enabled||sw?.config?.enabled||sw?.enabled)return true;try{const h=dEl(x),l=h?.getAttribute?.('data-ag-wp-live');return h?.getAttribute?.('data-ag-prism-wallpaper')==='on'||l==='1'||l==='dark'||l==='light';}catch{return false;}};
const rTh=(x,c)=>{const o=vO(c,'themeOverride');if(o==='dark'||o==='light')return o;const s=x?.state||{},cd=s.resolvedTheme||s.effectiveTheme||s.hostTheme||s.activeTheme||s.theme;if(cd==='light'||cd==='dark')return cd;try{const a=dEl(x)?.getAttribute?.('data-ag-cs-theme');if(a==='light'||a==='dark')return a;}catch{}return'dark';};
const gEN=(x)=>{const e=gW(x)?.electronNative;return e&&typeof e.getZoomLevel==='function'&&typeof e.zoomIn==='function'&&typeof e.zoomOut==='function'&&typeof e.resetZoom==='function'?e:null;};
const gMf=(x,id)=>id==='classic'?{id:'classic',name:'Classic Obsidian',capabilities:{...CC}}:id==='borealis'?{id:'borealis',name:'Borealis',capabilities:{...BC}}:(x?.state?.themeManifest&&(!x.state.themeManifest.id||x.state.themeManifest.id===id)?x.state.themeManifest:(C.m&&C.mt===id?C.m:{id,name:id,capabilities:{...CC}}));
const hC=(id,m,k)=>id==='classic'||!m?.capabilities||typeof m.capabilities!=='object'||!Object.prototype.hasOwnProperty.call(m.capabilities,k)||m.capabilities[k]!==false;
const emMot=(x,lv)=>{const w=gW(x),d=x?.doc||(typeof document!=='undefined'?document:null),h=d?.documentElement;if(h&&(gC(x)?.themeId==='borealis'||h.hasAttribute?.('data-ag-borealis-motion')))try{h.setAttribute('data-ag-borealis-motion',lv);}catch{}const CE=w?.CustomEvent||(typeof CustomEvent==='function'?CustomEvent:null);if(CE){const dt={motionLevel:lv,effectiveMotion:lv,off:lv==='off'};try{w?.dispatchEvent?.(new CE('ag-br:motion-change',{detail:dt}));}catch{}try{d?.dispatchEvent?.(new CE('ag-br:motion-change',{detail:dt}));}catch{}}};
const pt=(x,o)=>{const p=typeof x?.patchConfig==='function'?Promise.resolve(x.patchConfig(o)).catch((e)=>{x.showHumanError?x.showHumanError(e||{code:'config_write_failed'}):/* CH20_ELIDE_START */x.toast?.(tx(x,'statusOffline'),'err')/* CH20_ELIDE_END */;return null;}):Promise.resolve(null);if(o&&typeof o==='object'&&('motionLevel'in o||'performanceMode'in o)){const lv=o.performanceMode==='performance'?'off':String(o.motionLevel||gC(x)?.motionLevel||'ultra').trim().toLowerCase();if(MV.has(lv))emMot(x,lv);}return p;};
const sTM=(x,v)=>{const m=(v==='dark'||v==='light'||v==='auto')?v:'auto';if(typeof x?.setThemeMode==='function')return Promise.resolve(x.setThemeMode(m));const w=gW(x);if(typeof w?.__agPrismToggleTheme==='function')try{const r=w.__agPrismToggleTheme(m);gS(x)?.syncFromShell?.({config:{...gC(x),themeOverride:r?.themeOverride||m},themeOverride:r?.themeOverride||m,resolvedTheme:r?.effectiveTheme});return Promise.resolve(r);}catch{}return pt(x,{themeOverride:m});};
const syA=(x,tid)=>{
  const st=x.state&&typeof x.state==='object'?x.state:null;
  if(tid==='borealis'){C.mt=tid;C.m={id:'borealis',name:'Borealis',builtin:true,kind:'theme',capabilities:{...BC}};if(st)st.themeManifest=C.m;return;}
  if(tid==='classic'){C.mt='classic';C.m={id:'classic',name:'Classic Obsidian',capabilities:{...CC}};return;}
  if(st?.themeManifest?.id===tid){C.mt=tid;C.m=st.themeManifest;return;}
  if(typeof x?.callDock==='function'&&C.mt!==tid&&C.mp!==tid){C.mp=tid;void Promise.resolve(x.callDock('dlc-theme-manifest',{themeId:tid})).then((r)=>{if(C.mp===tid)C.mp='';if(r?.ok&&r.manifest){C.mt=tid;C.m=r.manifest;if(st)st.themeManifest=r.manifest;x.refresh?.();}},()=>{if(C.mp===tid)C.mp='';});}
};
const mFnt=(x,K,M,df,k,cur,l,ph)=>{
  let last=String(cur||'');const sv=tx(x,'dock.common.save');
  const ip=M(x,'input',{type:'text',class:'prism-input is-full',value:last,placeholder:ph,maxlength:'160',autocomplete:'off',spellcheck:'false','data-testid':`prism-dock-${k}-input`});
  const ub=M(x,'span',{class:'micro-badge is-warn',text:tx(x,'inputUnsaved'),hidden:true,'data-testid':`prism-dock-${k}-unsaved`});
  const bt=M(x,'button',{type:'button',class:'btn-subtle',text:sv,title:`${sv} (Ctrl+S)`,'data-testid':`prism-dock-${k}-apply`});
  const isD=()=>String(ip.value||'').trim().slice(0,160)!==last,syD=()=>{const d=isD();ub.hidden=!d;bt.className=d?'btn-primary':'btn-subtle';},go=()=>{const n=String(ip.value||'').trim().slice(0,160);if(n!==last){last=n;syD();void pt(x,{[k]:n});}};
  if(typeof x?.registerDirtyGuard==='function'){const u=x.registerDirtyGuard('appearance',isD);x.onTabCleanup?.(u);}
  ip.addEventListener('input',syD);ip.addEventListener('blur',go);ip.addEventListener('keydown',(e)=>{if(!e?.isComposing&&e?.keyCode!==229&&(((e?.ctrlKey||e?.metaKey)&&String(e?.key||'').toLowerCase()==='s')||e?.key==='Enter')){e.preventDefault?.();go();}});bt.addEventListener('click',go);
  const rb=K.resetButton?K.resetButton(x,{key:k,defaultValue:df[k],value:last}):/* CH20_ELIDE_START */x.renderResetDot?.(k,df[k])/* CH20_ELIDE_END */;
  return M(x,'div',{class:'ctrl-row is-stacked','data-prism-control':k,'data-testid':`prism-dock-ctrl-${k}`},[M(x,'div',{class:'ctrl-label-wrap'},[M(x,'div',{class:'ctrl-label-line'},[M(x,'span',{class:'ctrl-label',text:l}),rb])]),M(x,'div',{style:'display:flex;flex-direction:column;gap:5px;width:100%'},[M(x,'div',{style:'display:flex;gap:6px;width:100%'},[ip,bt]),M(x,'div',{class:'dock-unsaved-bar'},[ub,M(x,'span',{class:'dock-muted',text:'Ctrl+S'})])])]);
};
function render(ct,x){
  const K=gK(x);if(!ct||!x||!K)return;K.clr(ct);
  const M=K.mk,cfg=gC(x),df=dF(x),t=(k)=>tx(x,k),o=(k)=>t('ao.'+k),wp=isW(x),rT=rTh(x,cfg),tid=vO(cfg,'themeId',df)||'classic',mf=gMf(x,tid);
  const pf=vO(cfg,'performanceMode',df)==='performance',mo=vO(cfg,'motionLevel',df)==='off',ho=vO(cfg,'homeLayout',df)==='off',at=(k)=>({'data-testid':`prism-dock-ctrl-${k}`});
  const sR=(k,lk,sp,dk,oh,sc)=>K.segmentRow(x,{key:k,title:t(lk),desc:dk?t(dk):'',overrideHint:oh||'',value:vO(cfg,k,df),defaultValue:df[k],...(sc?{segClass:sc}:null),attrs:at(k),options:sp.split(' ').map((p)=>{const[v,a]=p.split(':');return[v,a?a[0]==='@'?a.slice(1):o(a):o(v)];}),onChange:(v)=>void pt(x,{[k]:v})});
  const wR=(k,lk,oh)=>K.toggleRow(x,{key:k,title:t(lk),checked:!!vO(cfg,k,df),defaultValue:df[k],overrideHint:oh||'',attrs:at(k),onChange:(v)=>void pt(x,{[k]:v})});
  const sel=(k,lk,v,its,onP)=>K.selectRow(x,{key:k,title:t(lk),value:v,defaultValue:df[k],options:its,attrs:at(k),onChange:onP||((n)=>void pt(x,{[k]:n}))});
  const grp=(id,tk,ch)=>{const ks=ch.filter(Boolean);return ks.length?K.section(x,{id,title:t(tk),children:ks}):null;};
  const mOv=(h)=>h&&ho?t('ovHomeOff'):(mo?t('ovMotion'):(pf?t('ovPerf'):''));
  syA(x,tid);
  const runD=(b,act,onOk,er)=>{if(b.disabled)return;const fail=(e)=>x.showHumanError?x.showHumanError(e||{code:er}):/* CH20_ELIDE_START */x.toast?.(t('statusOffline'),'err')/* CH20_ELIDE_END */;if(typeof x.callDock!=='function'){fail();return;}b.disabled=true;let pr;try{pr=Promise.resolve(x.callDock(act,{}));}catch(e){pr=Promise.reject(e);}void pr.then((r)=>{b.disabled=false;onOk(r,fail);},(e)=>{b.disabled=false;fail(e);});};
  const en=gEN(x);let zR=null;
  if(en){
    const fZ=(v)=>{const n=+v;return`${Number.isFinite(n)&&n>0?Math.round(n*100):100}%`;},zB=(cl,s,al,id)=>M(x,'button',{type:'button',class:cl,text:s,...(al?{'aria-label':al}:null),'data-testid':id});
    const zO=zB('dock-zoom-btn','\u2212','Zoom Out','prism-host-zoom-out'),zV=zB('dock-zoom-btn dock-zoom-val','100%',0,'prism-host-zoom-reset'),zI=zB('dock-zoom-btn','+','Zoom In','prism-host-zoom-in');
    zV.title=t('btnResetDefault');
    const w=gW(x),zT=new Set(),clT=()=>{for(const id of zT)clearTimeout(id);zT.clear();};let zDead=0;
    const setZ=(v)=>{if(zDead)return;const s=fZ(v);if(zV.textContent!==s)zV.textContent=s;};
    const rd=()=>{if(zDead)return;try{const v=en.getZoomLevel();v?.then?void v.then(setZ,()=>{}):setZ(v);}catch{}};
    const sc=()=>{clT();for(const ms of[60,200]){const id=setTimeout(()=>{zT.delete(id);rd();},ms);zT.add(id);}};
    const ac=(fn)=>{try{const r=fn();if(r?.then)void r.then(()=>{rd();sc();},()=>{rd();sc();});else{rd();sc();}}catch{}};
    const onRz=()=>rd();
    w?.addEventListener?.('resize',onRz);
    x.onTabCleanup?.(()=>{zDead=1;clT();w?.removeEventListener?.('resize',onRz);});
    zO.addEventListener('click',()=>ac(()=>en.zoomOut()));zV.addEventListener('click',()=>ac(()=>en.resetZoom()));zI.addEventListener('click',()=>ac(()=>en.zoomIn()));rd();
    zR=M(x,'div',{class:'ctrl-row','data-prism-control':'hostZoom','data-testid':'prism-dock-ctrl-hostZoom'},[M(x,'div',{class:'ctrl-label-wrap'},[M(x,'div',{class:'ctrl-label-line'},[M(x,'span',{class:'ctrl-label',text:t('appZoom')})])]),M(x,'div',{class:'ctrl-action'},[M(x,'div',{class:'dock-zoom-bar',role:'group','aria-label':t('appZoom')},[zO,zV,zI])])]);
  }
  const sp=gSp(x);
  const mkDrawer=(num,foldId,secId,title,sumTxt,ch,testId)=>{
    const ks=ch.filter(Boolean);if(!ks.length)return null;
    if(sp?.renderDrawer)return sp.renderDrawer(x,{num,foldId,sectionId:secId,title,summary:sumTxt,children:ks,testId});
    return(/* CH20_ELIDE_START */(()=>{
      const atD={'data-dock-fold':foldId,'data-dock-section':secId,...(testId?{'data-testid':testId}:null)};
      return M(x,'details',{class:'prism-fold swiss-drawer',attrs:atD},[
        M(x,'summary',{class:'prism-fold-summary'},[
          M(x,'span',{class:'swiss-drawer-title'},[M(x,'span',{class:'swiss-idx-num',text:num}),M(x,'span',{text:`/ ${title}`})]),
          M(x,'span',{class:'swiss-drawer-right'},[sumTxt?M(x,'span',{class:'swiss-drawer-sum',text:sumTxt}):null,M(x,'span',{class:'prism-fold-chevron',text:'\u25be','aria-hidden':'true'})].filter(Boolean)),
        ]),
        M(x,'div',{class:'prism-fold-body'},ks),
      ]);
    })()/* CH20_ELIDE_END */)||null;
  };
  const bubV=vO(cfg,'userBubbleStyle',df),permV=vO(cfg,'permissionIconTone',df),vaOn=bubV!=='classic'||permV!=='off';
  const curAmb=vO(cfg,'ambientIntensity',df);
  const g1=K.section(x,{id:'appearance-theme',className:'dock-group is-spacious',title:`01 / ${t('swSecCoreApp')||t('appGrpTheme')}`,children:[
    K.segmentRow(x,{key:'themeOverride',title:t('appThemeMode'),value:vO(cfg,'themeOverride',df),defaultValue:df.themeOverride,attrs:at('themeOverride'),options:[['auto',t('appThemeAuto')],['dark',t('appThemeDark')],['light',t('appThemeLight')]],onChange:(v)=>void sTM(x,v),onReset:()=>void sTM(x,df.themeOverride)}),
    zR,
    sR('ambientIntensity','appAmbient','0:@0% 35:@35% 70:@70% 100:@100%','','','seg-group is-row-4'),
  ].filter(Boolean)});
  const vaSub=subBox(x,M,'visualAccents',!vaOn,[sR('userBubbleStyle','appUserBubbleStyle','classic prism aura','appUserBubbleStyleDesc'),sR('permissionIconTone','appPermissionIconTone','off duotone','appPermissionIconToneDesc')]);
  const vaRow=K.toggleRow(x,{key:'visualAccents',fieldId:'visualAccents',title:t('modTitleVisualAccents'),desc:t('modDescVisualAccents'),checked:vaOn,reset:false,attrs:at('visualAccents'),onChange:(nx)=>{if(!nx){if(bubV!=='classic'||permV!=='off')C.va={userBubbleStyle:bubV,permissionIconTone:permV};sCol(vaSub,1);void pt(x,{userBubbleStyle:'classic',permissionIconTone:'off'});return;}const m=C.va&&(C.va.userBubbleStyle!=='classic'||C.va.permissionIconTone!=='off')?C.va:{userBubbleStyle:'prism'};sCol(vaSub,0);void pt(x,m);}});
  const g2=mkDrawer('02','appearance-optics','appearance-atmosphere',t('modTitleVisualAccents'),vaOn?`${o(bubV)} · ${curAmb}%`:`${curAmb}%`,[vaRow,vaSub]);
  const uf=vO(cfg,'uiFont',df),cf=vO(cfg,'chatFont',df),kf=vO(cfg,'codeFont',df),tf=vO(cfg,'terminalFont',df),fO=(ls)=>[['default',o('def')],...ls,['custom',o('custom')]],sfO=fO([['system-sans',o('sysSans')],['noto-sans','Noto Sans'],['inter','Inter'],['harmony','HarmonyOS Sans']]);
  const cF=(k,ph)=>mFnt(x,K,M,df,k,vO(cfg,k,df),t('app'+k[0].toUpperCase()+k.slice(1)),ph);
  const cAct=(act,tid0,lk,ok)=>{const b=M(x,'button',{type:'button',class:'btn-subtle dock-btn-sm',text:t(lk),'data-dock-action':act,'data-testid':tid0});b.addEventListener('click',()=>runD(b,act,(r,fail)=>{if(r&&r.ok!==false)x.toast?.(t(ok),'ok');else fail(r);},'host_bridge_unavailable'));return b;};
  const cssOn=vO(cfg,'customCss',df)==='on',caOn=cssOn||uf!=='default'||tf!=='default';
  const cssRow=K.toggleRow(x,{key:'customCss',title:t('appCustomCss'),desc:t('appCustomCssDesc'),checked:cssOn,defaultValue:'off',attrs:at('customCss'),onChange:(v)=>void pt(x,{customCss:v?'on':'off'}),onReset:()=>void pt(x,{customCss:'off'})});
  const cssActs=M(x,'div',{class:'dock-btn-row','data-prism-control':'customCssActions','data-testid':'prism-dock-customCss-actions'},[cAct('custom-css-open','prism-custom-css-open','appCustomCssOpen','appCustomCssOpened'),cAct('custom-css-create-template','prism-custom-css-template','appCustomCssTemplate','appCustomCssTemplated'),cAct('custom-css-reload','prism-custom-css-reload','appCustomCssReload','appCustomCssReloaded')]);
  const caSub=subBox(x,M,'customAssets',!caOn,[sel('uiFont','appUiFont',uf,sfO),uf==='custom'?cF('uiFontCustom','"Inter", "MiSans", "PingFang SC"'):null,sel('terminalFont','appTerminalFont',tf,fO([['jetbrains','JetBrains Mono'],['cascadia','Cascadia Code'],['sfmono','SF Mono'],['nerd-mono',o('nerdMono')]])),tf==='custom'?cF('terminalFontCustom','"JetBrainsMono Nerd Font Mono", "Cascadia Code"'):null,cssRow,cssActs]);
  const caRow=K.toggleRow(x,{key:'customAssets',fieldId:'customAssets',title:t('modTitleCustomAssets'),desc:t('modDescCustomAssets'),checked:caOn,reset:false,attrs:at('customAssets'),onChange:(nx)=>{if(!nx){if(cssOn||uf!=='default'||tf!=='default')C.ca={customCss:cssOn?'on':'off',uiFont:uf,terminalFont:tf};sCol(caSub,1);void pt(x,{customCss:'off',uiFont:'default',terminalFont:'default'});return;}const m=C.ca&&(C.ca.customCss==='on'||C.ca.uiFont!=='default'||C.ca.terminalFont!=='default')?C.ca:{customCss:'on'};sCol(caSub,0);void pt(x,m);}});
  const curFs=vO(cfg,'uiFontSize',df),ligOn=!!vO(cfg,'codeLigatures',df);
  const typoSum=`${curFs==='default'?o('def'):curFs} \u00b7 ${ligOn?t('wsOn','On'):t('wsOff','Off')}`;
  const typePlate=sp?.renderTypeSpecimen?sp.renderTypeSpecimen(x,{uiFontSize:curFs,ligatures:ligOn}):null;
  const g3=mkDrawer('03','appearance-type','appearance-typo',t('swSecType')||t('appGrpTypo'),typoSum,[sR('uiFontSize','appUiFontSize','default:def 12px:@12px 14px:@14px 16px:@16px','','','seg-group is-row-4'),sel('chatFont','appChatFont',cf,sfO),cf==='custom'?cF('chatFontCustom','"Inter", "Noto Sans"'):null,sel('codeFont','appCodeFont',kf,fO([['jetbrains','JetBrains Mono'],['cascadia','Cascadia Code'],['sfmono','SF Mono']])),kf==='custom'?cF('codeFontCustom','"JetBrains Mono", "Fira Code"'):null,caRow,caSub,typePlate]);
  const matchPreset=(spec)=>Object.entries(spec).every(([k,v])=>vO(cfg,k,df)===v);
  const actPreset=Object.keys(SCENE_PRESETS).find((id)=>matchPreset(SCENE_PRESETS[id]))||'';
  const presetRow=M(x,'div',{class:'ctrl-row is-stacked','data-prism-control':'scenePreset','data-field-id':'scenePreset','data-testid':'prism-dock-ctrl-scenePreset'},[
    M(x,'div',{class:'ctrl-label-wrap'},[M(x,'div',{class:'ctrl-label-line'},[M(x,'span',{class:'ctrl-label',text:t('appScenePreset')})])]),
    M(x,'div',{class:'dock-btn-row',role:'group','aria-label':t('appScenePreset')},[['ultra','appPresetUltra'],['focus','appPresetFocus'],['eco','appPresetEco']].map(([pid,lk])=>M(x,'button',{type:'button',class:'dock-btn dock-btn-sm'+(actPreset===pid?' dock-btn-primary is-active':''),text:t(lk),'aria-pressed':actPreset===pid?'true':'false','data-dock-action':'scene-preset','data-scene-preset':pid,'data-testid':`prism-dock-preset-${pid}`,on:{click:()=>void pt(x,{...SCENE_PRESETS[pid]})}}))),
  ]);
  const bsRow=K.toggleRow(x,{key:'batterySaver',title:t('appBatterySaver'),desc:t('appBatterySaverDesc'),checked:vO(cfg,'batterySaver',df)==='on',defaultValue:'off',attrs:at('batterySaver'),onChange:(v)=>void pt(x,{batterySaver:v?'on':'off'}),onReset:()=>void pt(x,{batterySaver:'off'})});
  const curPerf=vO(cfg,'performanceMode',df),curFps=vO(cfg,'targetFps',df);
  const advSum=`${o(curPerf==='balanced'?'bal':(curPerf==='performance'?'perf':'qual'))} \u00b7 ${curFps==='native'?o('native'):curFps+'Hz'}`;
  const adv=mkDrawer('04','appearance-advanced','appearance-advanced',t('appGrpMotion'),advSum,[presetRow,sR('homeLayout','appHomeLayout','studio classic off'),wR('homeGlow','appHomeGlow',mOv(1)),wR('homeRipple','appHomeRipple',mOv(1)),sR('convRipple','appConvRipple','off subtle medium:med full','',mOv(0),'seg-group is-row-4'),sR('motionLevel','appMotionLevel','off subtle standard:std ultra','','','seg-group is-row-4'),sR('performanceMode','appPerfMode','balanced:bal performance:perf quality:qual'),sR('targetFps','appTargetFps','60:@60 120:@120 180:@180 native','',pf&&curFps!=='60'?t('ovPerfFps'):'','seg-group is-row-4'),bsRow,wR('codeLigatures','appCodeLigatures'),wR('ignoreReducedMotion','appIgnoreReducedMotion',mo?t('ovMotion'):'')], 'prism-dock-appearance-advanced');
  for(const n of[g1,g2,g3,adv])if(n)ct.appendChild(n);
  const wEv=gW(x);
  if(typeof wEv?.addEventListener==='function'){
    const onMot=(ev)=>{const lv=String(ev?.detail?.motionLevel||'').trim().toLowerCase();if(!MV.has(lv)||vO(gC(x),'motionLevel',dF(x))===lv)return;if(x.state?.config&&typeof x.state.config==='object')x.state.config.motionLevel=lv;if(!x.state?.activeTab||x.state.activeTab==='appearance')x.refresh?.({preserveScroll:true});};
    try{wEv.addEventListener('ag-br:motion-change',onMot);x.onTabCleanup?.(()=>{try{wEv.removeEventListener('ag-br:motion-change',onMot);}catch{}});}catch{}
  }
}
const SIDS=['appearance-theme','appearance-atmosphere','appearance-typo','appearance-custom-assets','appearance-motion','appearance-advanced'];
const SRCH='themeOverride|0|appThemeMode|dark light auto;hostZoom|0|appZoom|zoom scale;ambientIntensity|0|appAmbient|glow ambient;visualAccents|1|modTitleVisualAccents|visual accents bubble permission;userBubbleStyle|1|appUserBubbleStyle|bubble prism aura;permissionIconTone|1|appPermissionIconTone|permission icon duotone;uiFontSize|2|appUiFontSize|font size 12px 14px 16px;chatFont|2|appChatFont|font;chatFontCustom|2|appChatFontCustom|font custom;codeFont|2|appCodeFont|font mono;codeFontCustom|2|appCodeFontCustom|font custom;customAssets|3|modTitleCustomAssets|custom assets fonts css stylesheet;uiFont|3|appUiFont|ui font global sans;uiFontCustom|3|appUiFontCustom|ui font custom;terminalFont|3|appTerminalFont|terminal xterm font mono;terminalFontCustom|3|appTerminalFontCustom|terminal xterm font custom;customCss|3|appCustomCss|custom css stylesheet override;scenePreset|4|appScenePreset|scene preset ultra focus eco performance power;homeLayout|4|appHomeLayout|studio classic;homeGlow|4|appHomeGlow|glow;homeRipple|4|appHomeRipple|ripple;convRipple|4|appConvRipple|ripple;motionLevel|4|appMotionLevel|animation;performanceMode|4|appPerfMode|balanced quality;targetFps|4|appTargetFps|fps 60 120 180;batterySaver|4|appBatterySaver|battery power unplugged ac eco performance saver;codeLigatures|5|appCodeLigatures|font;ignoreReducedMotion|5|appIgnoreReducedMotion|motion'.split(';');
function getSearchItems(x){
  const secs=['appGrpTheme','modTitleVisualAccents','appGrpTypo','modTitleCustomAssets','appGrpMotion','appAdvTitle'].map((k)=>tx(x,k)),cfg=gC(x),df=dF(x);
  const vaOff=vO(cfg,'userBubbleStyle',df)==='classic'&&vO(cfg,'permissionIconTone',df)==='off';
  const caOff=vO(cfg,'customCss',df)!=='on'&&vO(cfg,'uiFont',df)==='default'&&vO(cfg,'terminalFont',df)==='default';
  const col={userBubbleStyle:vaOff,permissionIconTone:vaOff,uiFont:caOff,uiFontCustom:caOff,terminalFont:caOff,terminalFontCustom:caOff,customCss:caOff};
  const hd={hostZoom:!gEN(x),uiFontCustom:vO(cfg,'uiFont',df)!=='custom',chatFontCustom:vO(cfg,'chatFont',df)!=='custom',codeFontCustom:vO(cfg,'codeFont',df)!=='custom',terminalFontCustom:vO(cfg,'terminalFont',df)!=='custom'};
  return SRCH.map((r)=>r.split('|')).filter(([k])=>!hd[k]).map(([k,i,tk,kw])=>{const l=tx(x,tk);return{id:`appearance:${k}`,key:k,fieldId:k,tab:'appearance',sectionId:SIDS[+i],section:SIDS[+i],sectionLabel:secs[+i],title:l,label:l,collapsed:!!col[k],keywords:kw.split(' ')};});
}
const mod={render,getSearchItems};G.__agPrismDockModules=G.__agPrismDockModules||{};G.__agPrismDockModules.appearance=mod;
if(typeof module==='object'&&module&&module.exports)module.exports=mod;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:this);
