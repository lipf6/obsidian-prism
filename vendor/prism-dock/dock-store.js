// Obsidian Prism Dock -- Unified State Bus
(function(R,F){'use strict';const a=F(R);if(R)R.__agPrismDockStore=a;if(typeof globalThis!=='undefined'&&globalThis&&globalThis!==R)globalThis.__agPrismDockStore=a;if(typeof window!=='undefined'&&window&&window!==R)window.__agPrismDockStore=a;if(typeof module==='object'&&module&&module.exports)module.exports=a;})(typeof globalThis!=='undefined'?globalThis:(typeof window!=='undefined'?window:this),function(G){'use strict';
const O=(v)=>!!(v&&typeof v==='object'&&!Array.isArray(v)),Fn=(v)=>typeof v==='function',isT=(v)=>v==='dark'||v==='light',isO=(v)=>v==='auto'||isT(v),F=Object.freeze,own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const fl=(v,ks)=>Object.fromEntries(ks.split(' ').map((k)=>[k,v]));
const DEF=(()=>{const o={...fl('auto','language themeOverride telemetryModule effortSliderModule hostLocalization'),...fl('off','thoughtTranslate convRipple sidebarNavFold projectPartitions sidebarStudio autoUpdate sidePanelVerticalTabs customCss promptEnhancer contextGuard composerDrafts batterySaver sideStageMiniPod'),...fl(true,'homeRipple homeGlow composerRestyle sidebarRestyle smoothCaret contextMenu showDownloadableContent'),...fl(false,'ignoreReducedMotion sidebarCompact codeLigatures autoArchiveOnExit prismDockPinned telemetrySpeedCard telemetryPassiveQuotaOnly'),...fl('','chatFontCustom codeFontCustom hiddenDockTabs uiFontCustom terminalFontCustom telemetryMetrics telemetryCardOrder'),...fl('default','chatFont codeFont uiFontSize uiFont terminalFont'),...fl('studio','homeLayout placeholderStyle'),...fl('balanced','performanceMode cornerStyle'),...fl('on','effortMemory omniModule storageGuard hostPerf inlineDiff strictInputFocus codexFlow sideStage nativeSkin'),palette:'obsidian',preAstraPalette:'',lightPreset:'crystal',darkAura:'subtle',darkAuraStyle:'prism',motionLevel:'ultra',targetFps:'180',telemetryQuotaMode:'compact',telemetryVialMode:'vial',periodicModelPicker:'standard',thoughtTrigger:'preload',thoughtView:'immersive',mascot:'crab',logoInk:'accent',scrollBottomMotion:'smooth',accentTone:'follow',ambientIntensity:'100',linkTarget:'builtin',updateChannel:'stable',pollIntervalMs:2500,configVersion:1,themeId:'classic',borealisHomePreset:'terracotta',userBubbleStyle:'classic',permissionIconTone:'off',compactThreshold:'80'};for(const[k,v]of Object.entries({features:F({wallpaper:true,mascot:true,ai:true}),lang:'auto',homeMode:'studio',ripple:'on',composer:'on',promptStyle:'studio',sidebar:'on'}))Object.defineProperty(o,k,{value:v,enumerable:false});return F(o);})();
const FRESH_OVR=F({configVersion:2,homeRipple:false,ripple:'off',homeGlow:false,hiddenDockTabs:'wallpaper,mascot,ai',mascot:'off',convRipple:'off',features:F({wallpaper:false,mascot:false,ai:false})});
const WDF=F({enabled:false,preWallpaperTheme:'',syncLightDarkSlot:false,directorMood:'auto',stage:'melt',opacity:0.36,exposure:0.36,blurPx:0,fit:'cover',pauseOnBlur:true,adaptiveTint:true,bottomAura:true});
const WSD=F({dark:F({opacity:0.36,exposure:0.36})});
const SB=new Set('ignoreReducedMotion sidebarCompact codeLigatures autoArchiveOnExit prismDockPinned telemetrySpeedCard telemetryPassiveQuotaOnly'.split(' ')),OB=new Set('telemetryModule effortSliderModule effortMemory sidebarNavFold projectPartitions omniModule sidebarStudio autoUpdate sidePanelVerticalTabs customCss promptEnhancer contextGuard storageGuard hostPerf composerDrafts inlineDiff strictInputFocus batterySaver codexFlow sideStage sideStageMiniPod nativeSkin'.split(' '));
const LEG=F({palette:F({claude:'warm'}),preAstraPalette:F({claude:'warm'}),performanceMode:F({auto:'balanced',eco:'performance'}),mascot:F({dual:'crab','r:c1,k1':'crab','r:c1,k1+m':'minis','r:c1,k1,d1,w1':'quad','r:c1,k1,d1,w1+m':'quad-minis'}),periodicModelPicker:F({true:'standard',on:'standard','2d':'standard',lowpower:'standard','3d':'keyboard3d',false:'off'}),convRipple:F({true:'medium',on:'medium',false:'off'})});
const nV=(k,r)=>{if(r===void 0||r===null)return r;if((k==='telemetryMetrics'||k==='telemetryCardOrder')&&Array.isArray(r))return r.join(',');const d=DEF[k];if(typeof d==='boolean')return typeof r==='boolean'?r:(r==='on'||r==='true'||r==='1'?true:r==='off'||r==='false'||r==='0'?false:(SB.has(k)?false:!!r));if(OB.has(k)&&(typeof r==='boolean'||r==='true'||r==='false'))return r===true||r==='true'?'on':'off';const sl=typeof r==='string'?r.trim().toLowerCase():String(r);if(k==='language'&&typeof r==='string'&&/^(?:yue(?:-|$)|zh-yue$)|cantonese/.test(sl.replace(/_/g,'-')))return'zh-CN';const m=LEG[k],s=k==='periodicModelPicker'||k==='convRipple'?sl:String(r);if(m&&own(m,s))return m[s];if(k==='convRipple'&&(sl==='subtle'||sl==='medium'||sl==='full'))return sl;if(k==='periodicModelPicker'&&sl==='standard')return sl;return typeof d==='number'?((typeof r==='number'||(typeof r==='string'&&r.trim()!==''))&&Number.isFinite(+r)?+r:r):r;};
const nP=(r,fb='')=>isO(r)?r:(isO(fb)?fb:'');
const cS=(o)=>O(o)?{...o,...(O(o.source)?{source:{...o.source}}:null)}:{};
const cM=(r,fb)=>Array.isArray(r)?r.map((x)=>O(x)?{...x}:x):O(r)?Object.fromEntries(Object.entries(r).map(([k,v])=>[k,O(v)?{...v}:v])):(fb!==void 0?cM(fb,{}):{});
const cSt=(s)=>O(s)?{...s,...(Array.isArray(s.items)?{items:s.items.map((x)=>O(x)?{...x}:x)}:null)}:null;
const cO=(o)=>O(o)?{...o}:null;
const cW=(w)=>{const s=cSt(w.steam),sl={dark:cS(w.slots?.dark),light:cS(w.slots?.light)},cf=O(w.config)?{...w.config}:{};cf.slots={dark:cS(sl.dark),light:cS(sl.light)};const o={effectiveSlotKey:'dark',activeSlotKey:'dark',preWallpaperTheme:nP(w.preWallpaperTheme),syncLightDarkSlot:false,slots:sl,mediaPresets:cM(w.mediaPresets,{}),config:cf};if(s)o.steam=s;for(const k of['diagnostics','masterAssets','slotMediaUrls','slotMediaTypes','slotMediaMeta'])if(O(w[k]))o[k]=cO(w[k]);for(const k of['studioBaseUrl','studioToken','mediaUrl','mediaPath','mediaType'])if(typeof w[k]==='string'&&w[k])o[k]=w[k];if(Number.isInteger(+w.studioPort)&&+w.studioPort>0)o.studioPort=+w.studioPort;if(w.serverRunning!==void 0)o.serverRunning=!!w.serverRunning;return o;};
/* CH20_ELIDE_START */const bV=(v)=>v===true||v==='true'||v==='on'?true:(v===false||v==='false'||v==='off'?false:null),nNum=(v)=>typeof v==='number'?(Number.isFinite(v)?v:NaN):(typeof v==='string'&&v.trim()!==''?Number(v):NaN),eqFb=(a,b)=>{if(a==null||b==null)return a===b;if((typeof a==='number'&&!Number.isFinite(a))||(typeof b==='number'&&!Number.isFinite(b)))return false;if(a===b)return true;const ba=bV(a),bb=bV(b);if(typeof a==='boolean'||typeof b==='boolean'||(ba!==null&&bb!==null))return ba!==null&&ba===bb;if(typeof a==='number'||typeof b==='number'){const na=nNum(a),nb=nNum(b);return Number.isFinite(na)&&Number.isFinite(nb)&&Math.abs(na-nb)<=1e-6;}return false;};/* CH20_ELIDE_END */;
const eq=(a,b)=>{const f=G?.__agPrismDockBridges?.eqVal||(typeof window!=='undefined'?window.__agPrismDockBridges?.eqVal:null);return Fn(f)?f(a,b):(typeof eqFb==='function'?eqFb(a,b):a===b);};
const dHT=(x)=>{try{const a=(x?.doc||x?.win?.document||(typeof document!=='undefined'?document:null))?.documentElement?.getAttribute?.('data-ag-cs-theme');if(isT(a))return a;}catch{}return'dark';};
function mkStore(init={}){
  const o=O(init)?init:{},ls=new Set(),c0={...DEF,features:{...DEF.features},lang:'auto',homeMode:'studio',ripple:'on',composer:'on',promptStyle:'studio',sidebar:'on',...(O(o.config)?o.config:null)},ov0=isO(o.themeOverride)?o.themeOverride:(isO(c0.themeOverride)?c0.themeOverride:'auto');
  c0.themeOverride=ov0;const w0=O(o.wallpaper)?o.wallpaper:{};
  const st={config:c0,themeOverride:ov0,resolvedTheme:isT(o.resolvedTheme)?o.resolvedTheme:(isT(ov0)?ov0:'dark'),lang:typeof o.lang==='string'&&o.lang?o.lang:(c0.language||'auto'),wallpaper:{effectiveSlotKey:'dark',activeSlotKey:'dark',preWallpaperTheme:nP(w0.preWallpaperTheme,w0.config?.preWallpaperTheme),syncLightDarkSlot:false,slots:{dark:cS(w0.slots?.dark),light:cS(w0.slots?.light)},mediaPresets:cM(w0.mediaPresets,{}),config:O(w0.config)?{...w0.config}:{}}};
  const gS=()=>({config:{...st.config},themeOverride:st.themeOverride,resolvedTheme:st.resolvedTheme,lang:st.lang,wallpaper:cW(st.wallpaper)});
  const nt=(m)=>{if(!ls.size)return;const sn=gS();for(const f of[...ls])try{f(sn,m||{});}catch{}};
  const sub=(f)=>Fn(f)?(ls.add(f),()=>{ls.delete(f);}):()=>{};
  const aW=(ws,si)=>{
    if(!O(ws))return gS().wallpaper;
    const src=O(ws.config)?ws.config:(O(ws.cfg)?ws.cfg:ws),cw=st.wallpaper,ss=O(ws.slots)?ws.slots:(O(src.slots)?src.slots:null);
    const nD=ss&&O(ss.dark)?{...cw.slots.dark,...cS(ss.dark)}:{...cw.slots.dark},nL=ss&&O(ss.light)?{...cw.slots.light,...cS(ss.light)}:{...cw.slots.light};
    if(O(ws.slotCfg))Object.assign(nD,cS(ws.slotCfg));
    const pre=nP(ws.preWallpaperTheme!==void 0?ws.preWallpaperTheme:src.preWallpaperTheme,cw.preWallpaperTheme);
    const pr=(Array.isArray(ws.mediaPresets)||O(ws.mediaPresets))?ws.mediaPresets:((Array.isArray(src.mediaPresets)||O(src.mediaPresets))?src.mediaPresets:null),mc={...cw.config};
    for(const[k,v]of Object.entries(src))if(!/^(?:slots|mediaPresets|config|cfg|slotCfg)$/.test(k))mc[k]=v;
    mc.syncLightDarkSlot=false;mc.activeSlotKey=mc.effectiveSlotKey='dark';mc.slots={dark:cS(nD),light:cS(nL)};if(pre)mc.preWallpaperTheme=pre;
    const nw={effectiveSlotKey:'dark',activeSlotKey:'dark',preWallpaperTheme:pre,syncLightDarkSlot:false,slots:{dark:nD,light:nL},mediaPresets:pr!==null?cM(pr):cM(cw.mediaPresets,{}),config:mc};
    if(O(ws.steam))nw.steam=cSt(ws.steam);else if(cw.steam)nw.steam=cw.steam;
    for(const k of['diagnostics','masterAssets','slotMediaUrls','slotMediaTypes','slotMediaMeta']){const v=O(ws[k])?ws[k]:(O(src[k])?src[k]:null);if(v)nw[k]=cO(v);else if(cw[k])nw[k]=cO(cw[k]);}
    for(const k of['studioBaseUrl','studioToken']){const v=(typeof ws[k]==='string'&&ws[k])?ws[k]:((typeof src[k]==='string'&&src[k])?src[k]:'');if(v)nw[k]=v;else if(cw[k])nw[k]=cw[k];}
    for(const k of['mediaUrl','mediaPath','mediaType']){if(own(ws,k)&&typeof ws[k]==='string')nw[k]=ws[k];else if(own(src,k)&&typeof src[k]==='string')nw[k]=src[k];else if(typeof cw[k]==='string'&&cw[k])nw[k]=cw[k];}
    const sp=+ws.studioPort||+src.studioPort||+cw.studioPort||0;if(Number.isInteger(sp)&&sp>0)nw.studioPort=sp;
    if(ws.serverRunning!==void 0)nw.serverRunning=!!ws.serverRunning;else if(cw.serverRunning!==void 0)nw.serverRunning=cw.serverRunning;
    st.wallpaper=nw;if(!si)nt({type:'wallpaper'});return gS().wallpaper;
  };
  const sW=(ws)=>aW(ws,0);
  const sy=(sn)=>{
    if(!O(sn))return gS();if(O(sn.config))st.config={...st.config,...sn.config};
    const nO=isO(sn.themeOverride)?sn.themeOverride:(isO(st.config.themeOverride)?st.config.themeOverride:st.themeOverride);
    st.themeOverride=st.config.themeOverride=nO;
    const cd=sn.resolvedTheme||sn.effectiveTheme||sn.theme;if(isT(cd))st.resolvedTheme=cd;else if(isT(nO))st.resolvedTheme=nO;
    if(typeof sn.lang==='string'&&sn.lang.trim())st.lang=sn.lang.trim();else if(typeof st.config.language==='string'&&st.config.language.trim())st.lang=st.config.language.trim();
    const ws=O(sn.wallpaper)?sn.wallpaper:(O(sn.wallpaperState)?sn.wallpaperState:null);if(ws)aW(ws,1);nt({type:'sync'});return gS();
  };
  const gD=(k)=>{if(typeof k!=='string'||!k)return;if(k.startsWith('wp.')){const s=k.slice(3);return own(WSD.dark,s)?WSD.dark[s]:(own(WDF,s)?WDF[s]:void 0);}if(Number(st.config?.configVersion)>=2&&own(FRESH_OVR,k))return FRESH_OVR[k];return own(DEF,k)?DEF[k]:void 0;};
  const rW=(s)=>{const w=st.wallpaper,sl=w.slots?.dark||{},c=w.config||{};return s==='opacity'||s==='exposure'?(sl.exposure??sl.opacity??c.exposure??c.opacity):s==='syncLightDarkSlot'?false:s==='preWallpaperTheme'?(w.preWallpaperTheme||c.preWallpaperTheme||''):s==='adaptiveTint'?c.adaptiveTint:s==='bottomAura'?(sl.advanced?.bottomAura??c.advanced?.bottomAura??sl.bottomAura??c.bottomAura):(sl[s]!==void 0?sl[s]:c[s]);};
  const iM=(k)=>{if(typeof k!=='string'||!k)return false;const d=gD(k);if(d===void 0)return false;if(k.startsWith('wp.')){const v=rW(k.slice(3));return v!=null&&!eq(v,d);}const r=st.config[k];if(k==='features'&&O(r)&&O(d))return['wallpaper','mascot','ai'].some((f)=>Boolean(r[f])!==Boolean(d[f]));return r!=null&&!eq(nV(k,r),d);};
  const sK=(k,v,x)=>{
    if(typeof k!=='string'||!k)return Promise.resolve(null);
    if(k.startsWith('wp.')){
      const s=k.slice(3),p=s==='opacity'?{opacity:v,exposure:v}:(s==='bottomAura'?{advanced:{...(O(st.wallpaper.slots?.dark?.advanced)?st.wallpaper.slots.dark.advanced:null),bottomAura:!!v}}:{[s]:v});
      aW({slots:{dark:p},config:p},0);return Fn(x?.callWallpaper)?Promise.resolve(x.callWallpaper('save-config',{activeSlotKey:'dark',slot:'dark',...p})):Promise.resolve({ok:true});
    }
    st.config[k]=v;if(k==='themeOverride'&&isO(v)){st.themeOverride=v;st.resolvedTheme=isT(v)?v:dHT(x);}if((k==='language'||k==='lang')&&typeof v==='string')st.lang=v;
    nt({type:'config',key:k,value:v});
    if(Fn(x?.patchConfig))return Promise.resolve(x.patchConfig({[k]:v}));
    if(Fn(x?.setSetting))return Promise.resolve(x.setSetting(k,v));
    const w=x?.win||(typeof window!=='undefined'?window:G);if(Fn(w?.__agPrismSetting))try{w.__agPrismSetting(JSON.stringify({key:k,value:v}));}catch{}
    return Promise.resolve({ok:true});
  };
  const sT=(m,x)=>{
    const tg=isO(m)?m:(st.resolvedTheme==='dark'?'light':'dark'),w=x?.win||(typeof window!=='undefined'?window:G),f=Fn(w?.__agPrismToggleTheme)?w.__agPrismToggleTheme:(Fn(G?.__agPrismToggleTheme)?G.__agPrismToggleTheme:null);
    if(f){let r=null;try{r=f(tg);}catch{}const nO=isO(r?.themeOverride)?r.themeOverride:tg,nE=isT(r?.effectiveTheme)?r.effectiveTheme:(isT(nO)?nO:dHT(x));st.themeOverride=st.config.themeOverride=nO;st.resolvedTheme=nE;nt({type:'theme',themeOverride:nO,resolvedTheme:nE});return Promise.resolve(r||{ok:true,themeOverride:nO,effectiveTheme:nE});}
    return sK('themeOverride',tg,x);
  };
  return{getState:gS,subscribe:sub,syncFromShell:sy,setConfigKey:sK,setThemeMode:sT,setWallpaperState:sW,getDefaultValue:gD,isModified:iM};
}
const sg=mkStore();
return F({DEFAULT_CONFIG:DEF,WALLPAPER_DEFAULTS:WDF,FRESH_OVR,createDockStore:mkStore,normCfgVal:nV,eqVal:eq,...sg});
});
