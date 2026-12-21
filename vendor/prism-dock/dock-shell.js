// Obsidian Prism Dock Shell
(function(r,f){
const a=f(r);
if(r)r.__agPrismDock=a;
if(typeof window!=='undefined'&&window&&window!==r)window.__agPrismDock=a;
if(typeof module==='object'&&module.exports)module.exports=a;
})(typeof globalThis!=='undefined'?globalThis:window,function(G){
'use strict';
const F=Object.freeze,K=Object.keys,E=Object.entries,St=String,Nu=Number,M=Math.max,isA=Array.isArray,sT=setTimeout,U=void 0;
const WIN=typeof window!=='undefined'?window:null,DOC=typeof document!=='undefined'?document:null;
const TABS=F(['appearance','themes','wallpaper','workspace','mascot','ai','system']);
const OTB=F(['wallpaper','mascot','ai']),CTB=new Set(['appearance','themes','workspace','system']);
const SKM=new Set('lang homeMode ripple composer promptStyle sidebar features autoPromptCdpRelaunch autoRelaunchOnBareLaunch compatSeeded binding'.split(' '));
const OPEN='data-dock-open',AL='aria-label',CL='is-closed',ACT='is-active',IO='is-open',ICL='is-closing',IH='is-highlighted',AP='aria-pressed',PK='prismDockPinned',TI='data-testid',AT='activeTab',SQ='searchQuery',MO='modifiedOnly',HS='highlightSection';
const P1=F({preserveScroll:!0}),P0=F({preserveScroll:!1});
const FB_CSS=/* CH20_ELIDE_START */':host([data-dock-open="0"]),.prism-dock.is-closed,.dock-backdrop-scrim.is-closed,.dock-modal-layer[hidden]{display:none!important}'/* CH20_ELIDE_END */||'';
const TRIG_CSS_ID='ag-prism-dock-trigger-css';
const TRIG_CSS='[data-testid="pane-titlebar-toolbar"]{display:inline-flex;align-items:center;gap:4px!important}.ag-prism-dock-trigger.ag-prism-dock-trigger[data-testid="ag-prism-dock-trigger"]{appearance:none;display:inline-grid;place-items:center;width:28px;height:28px;padding:0;margin:0;border:0;border-radius:6px!important;background:0 0!important;color:var(--secondary-foreground,var(--muted-foreground));cursor:pointer;flex:none;outline:0;-webkit-app-region:no-drag;app-region:no-drag;transition:background .12s,color .12s,transform .12s;&:hover{background:#FFFFFF1A!important;color:var(--foreground)}html[data-ag-cs-theme="light"] &:hover{background:#0F172A14!important}&:active{transform:scale(.94)}&:focus-visible{outline:2px solid var(--accent,var(--ag-prism-accent,currentColor));outline-offset:1px}& svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}}html[data-ag-dock-sheet-yield="1"] .agy-sheet>[data-testid="aux-pane-split"]{flex:1 1 0%!important;min-width:0!important;width:auto!important}html[data-ag-dock-right-slot-yield="1"] .agy-inset-shell>div.absolute.right-0{right:calc(clamp(340px,min(var(--ag-dock-user-width,var(--dock-pin-width,400px)),max(340px,44vw)),min(560px,max(340px,calc(100vw - 560px)))) + 1px)!important;pointer-events:none!important;-webkit-app-region:no-drag!important;app-region:no-drag!important}html[data-ag-dock-right-slot-yield="1"] .agy-inset-shell>div.absolute.right-0 :is(button,[role="button"],a,[data-testid="toggle-aux-sidebar"]){pointer-events:auto!important;-webkit-app-region:no-drag!important;app-region:no-drag!important}';
const ok=(f)=>{try{return f();}catch{}},gf=(k,w)=>G[k]||(w||WIN)?.[k]||null;
const rq=(k,r,w)=>gf(k,w)||(typeof require==='function'?ok(()=>require(r)):null);
const getHT=(w)=>rq('__agPrismDockHostTrigger','./dock-host-trigger.js',w);
const DFC=rq('__agPrismDockStore','./dock-store.js')?.DEFAULT_CONFIG||/* CH20_ELIDE_START */(()=>{const o={configVersion:1,pollIntervalMs:2500},d=(k,v)=>Object.defineProperty(o,k,{value:v});for(const p of'auto=language themeOverride telemetryModule effortSliderModule hostLocalization;off=thoughtTranslate convRipple sidebarNavFold projectPartitions sidebarStudio autoUpdate permissionIconTone sidePanelVerticalTabs customCss promptEnhancer contextGuard composerDrafts batterySaver sideStageMiniPod;1=homeRipple homeGlow composerRestyle sidebarRestyle smoothCaret contextMenu showDownloadableContent;0=ignoreReducedMotion sidebarCompact codeLigatures autoArchiveOnExit prismDockPinned telemetrySpeedCard telemetryPassiveQuotaOnly;=chatFontCustom codeFontCustom hiddenDockTabs uiFontCustom terminalFontCustom telemetryMetrics telemetryCardOrder;default=chatFont codeFont uiFontSize uiFont terminalFont;studio=homeLayout placeholderStyle;balanced=performanceMode cornerStyle;on=effortMemory omniModule storageGuard hostPerf inlineDiff strictInputFocus codexFlow sideStage nativeSkin;@=palette:obsidian lightPreset:crystal darkAura:subtle darkAuraStyle:prism motionLevel:ultra targetFps:180 telemetryQuotaMode:compact telemetryVialMode:vial periodicModelPicker:standard thoughtTrigger:preload mascot:crab logoInk:accent scrollBottomMotion:smooth accentTone:follow ambientIntensity:100 thoughtView:immersive linkTarget:builtin updateChannel:stable themeId:classic borealisHomePreset:terracotta userBubbleStyle:classic compactThreshold:80'.split(';')){const[g,vs]=p.split('=');for(const x of vs.split(' '))if(g==='@'){const[k,v]=x.split(':');o[k]=v;}else o[x]=g==='1'?!0:g==='0'?!1:g;}d('features',F({wallpaper:!0,mascot:!0,ai:!0}));for(const x of'lang:auto homeMode:studio ripple:on composer:on promptStyle:studio sidebar:on'.split(' '))d(...x.split(':'));return F(o);})()/* CH20_ELIDE_END */;
const iO=(v)=>!!(v&&typeof v==='object'&&!isA(v));
const iF=(v)=>typeof v==='function',iS=(v)=>typeof v==='string',iB=(v)=>typeof v==='boolean';
const yn=(v)=>(v?'true':'false'),qs=(n,s)=>n?.querySelector?.(s);
const ga=(n,k)=>n?.getAttribute?.(k),ra=(n,k)=>n?.removeAttribute?.(k);
const tog=(n,c,on)=>n?.classList?.toggle?.(c,!!on),cTm=(id)=>id?(ok(()=>clearTimeout(id)),0):0,clrT=(s)=>{for(const id of s)cTm(id);s.clear();};
const isWpOn=(d)=>{const h=d?.documentElement,l=ga(h,'data-ag-wp-live');return ga(h,'data-ag-prism-wallpaper')==='on'||l==='1'||l==='dark'||l==='light';};
const gBdg=(w)=>{const b=rq('__agPrismDockBridges','./dock-bridges.js',w);if(!b)throw new Error('__agPrismDockBridges_unavailable');return b;};
const reg=(w)=>{const m='__agPrismDockModules',s='__agPrismDockSlots';if(!iO(G[m]))G[m]={};if(!isA(G[s]))G[s]=[];if(w&&w!==G)ok(()=>{if(!iO(w[m]))w[m]=G[m];if(!isA(w[s]))w[s]=G[s];});return{modules:G[m],slots:G[s]};};
const hSet=(raw)=>{const out=new Set();for(const p of(isA(raw)?raw:St(raw||'').split(','))){const id=St(p||'').trim();if(OTB.includes(id))out.add(id);}return out;};
const nPt=(p)=>{const o={...p};if(o.palette==='claude')o.palette='warm';if(o.language!==U&&o.lang===U)o.lang=o.language;else if(o.lang!==U&&o.language===U)o.language=o.lang;for(const[k,a]of[['homeLayout','homeMode'],['placeholderStyle','promptStyle']])if(o[k]!==U&&o[a]===U)o[a]=o[k];for(const[k,a]of[['homeRipple','ripple'],['composerRestyle','composer'],['sidebarRestyle','sidebar']]){if(iB(o[k])&&o[a]===U)o[a]=o[k]?'on':'off';else if(o[a]!==U&&o[k]===U)o[k]=o[a]!=='off'&&o[a]!==!1;}return o;};
const inEdit=(ev,sr)=>{for(const n of[iF(ev?.composedPath)?ev.composedPath()[0]:null,ev?.target,sr?.activeElement])if(n&&(/^(INPUT|TEXTAREA|SELECT)$/.test(St(n.tagName||'').toUpperCase())||n.isContentEditable||ga(n,'contenteditable')==='true'))return!0;return!1;};
function createDockShell(io={}){
 let W=io.window||WIN||G,D=io.document||W?.document||DOC;
 const B=gBdg(W),hm=getHT(W),IC=hm?.ICONS,{sa,sas}=B;
 reg(W);B.ensureDockBridge?.(W);
 let dead=0,mnt=0,bound=0,docB=0,pDownIn=0,ep=0,wpEp=0,dInF=0,sReq=1,cfgHyd=0,wpHyd=0,kbIdx=-1,pSR=0,hadTr=0,host=0,sr=0,sty=0,scrim=0,dock=0,tit=0,titBeta=0,thB=0,pnB=0,pkB=0,clB=0,qEl=0,cBtn=0,mPill=0,addB=0,main=0,rail=0,tip=0,modL=0,tstL=0,thC=0,mCtl=0,rzR=0,tipT=0,clsT=0,qDebT=0,fRT=0,qComp=0,inSS=0,stUnsub=0,rAn=0,lastMt='';
 const MV=new Set(['off','subtle','standard','ultra']),effM=()=>{const pm=S.config?.performanceMode;if(pm===!0||pm==='performance')return'off';const r=St(S.config?.motionLevel||'ultra').trim().toLowerCase(),lv=MV.has(r)?r:'ultra';if(lv==='off')return'off';const rd=!S.config?.ignoreReducedMotion&&iF(W?.matchMedia)&&!!ok(()=>W.matchMedia('(prefers-reduced-motion: reduce)')?.matches);return rd?'off':lv;};
 const nEp=()=>{const c=M(Nu(W?.__agPrismWriteEpoch)||0,Nu(ep)||0)+1;ep=c;W&&ok(()=>{W.__agPrismWriteEpoch=c;});return c;};
 const aFl=()=>{if(!(ep>0)||pSet.size||dInF||!W)return;ok(()=>{const g=W.__agEp;if(iO(g)){g.a=M(Nu(g.a)||0,ep);g.p=M(Nu(g.p)||0,g.a);}else W.__agEp={a:ep,p:ep};});};
 const getTh=()=>(!thC&&!dead&&D&&(thC=R.tC=ok(()=>gf('__agPrismThemeToggle',W)?.mountForDock?.({W,D,S,sa,patchConfig:pCf,ok,isDead:()=>dead,callWp:cW}))||null),thC);
 const iCss=iS(io.cssText)?io.cssText:'';
 const clns=[],gT=new Set(),tT=new Set(),rBtns=new Map(),dG=new Map(),pSet=new Map(),kEp=new Map(),kPd=new Map(),lReq=new Set();
 const gSt=()=>gf('__agPrismDockStore',W),gUk=()=>gf('__agPrismDockUiKit',W),gB=()=>gf('__agPrismDomBus',W)||gf('__agDomBus',W);
 const dfc=gSt()?.DEFAULT_CONFIG||DFC,cfg0=nPt({...dfc,...(iO(dfc?.features)?{features:{...dfc.features}}:null),...(iO(io.config)?nPt(io.config):null)});
 let lCfg={...cfg0};
 const S={open:!1,pinned:!!cfg0[PK],[AT]:TABS.includes(io.tab)?io.tab:'appearance',lastCoreTab:'appearance',activeSubtab:'',[HS]:'',[SQ]:'',[MO]:!1,layout:'overlay',theme:'dark',lang:B.normalizeLang(cfg0.language,D,W),agyDockManaged:!!(io.agyDockManaged||W?.__agPrismAgyDockManaged),hiddenTabs:[...hSet(cfg0.hiddenDockTabs)],modifiedCount:0,dlcEpoch:0,config:cfg0};
 const mem={lastTab:S[AT],lSub:{},lastSearchQuery:'',sTop:{}};
 const svM=()=>{mem.lastTab=S[AT];mem.lSub[S[AT]]=S.activeSubtab;mem.lastSearchQuery=S[SQ];if(main)mem.sTop[S[AT]]=main.scrollTop||0;};
 let el=D?B.createEl(D):0;
 const dv=(c,...h)=>el('div',{class:c},...h),bt=(c,a,...h)=>el('button',{type:'button',class:c,...a},...h);
 const ic=(n,z)=>hm?.mkIcon?hm.mkIcon(D,n,z):/* CH20_ELIDE_START */(iF(D.createElementNS)?D.createElementNS('http://www.w3.org/2000/svg','svg'):D.createElement('svg'))/* CH20_ELIDE_END */;
 const t=B.createTranslator(S,{doc:D,win:W}),tabLbl=(i)=>t(i?'tab'+i[0].toUpperCase()+i.slice(1):'dockTitle'),lbl=(b,s)=>sas(b,{title:s,[AL]:s}),empty=(x,e='')=>main.appendChild(el('div',{class:'dock-empty-state'+e,text:String(x??'')}));
 const cHd=()=>hSet(S.config.hiddenDockTabs),gSub=(o)=>(iS(o?.subTab)?o.subTab:(iS(o?.subtab)?o.subtab:'')),gFid=(o)=>(iS(o?.fieldId)?o.fieldId:(iS(o?.[HS])?o[HS]:''));
 const pickRet=()=>{const a=D?.activeElement;if(a&&!host?.contains?.(a)&&a!==D.body)rAn=a;};
 const syMt=()=>{const mt=effM(),h=D?.documentElement;if(h&&(S.config?.themeId==='borealis'||ga(h,'data-ag-borealis-motion')))sa(h,'data-ag-borealis-motion',mt);if(mt!==lastMt){lastMt=mt;ok(()=>{const CE=W?.CustomEvent;if(iF(CE)){const dt={motionLevel:mt,effectiveMotion:mt,off:mt==='off'};W?.dispatchEvent?.(new CE('ag-br:motion-change',{detail:dt}));D?.dispatchEvent?.(new CE('ag-br:motion-change',{detail:dt}));}});}};
 const sH=(p)=>{if(!iO(p))return;ok(()=>W?.__agPrism?.sync?.(p));if(p.userBubbleStyle!==U||p.permissionIconTone!==U)ok(()=>W?.__agPrismVisualAccents?.sync?.(S.config));if(p.palette!==U||p.themeOverride!==U||p.lightPreset!==U||p.accentTone!==U||p.cornerStyle!==U||p.nativeSkin!==U)ok(()=>W?.__agPrismNativeSkin?.sync?.(S.config));if(p.motionLevel!==U||p.performanceMode!==U||p.ignoreReducedMotion!==U||p.themeId!==U)syMt();};
 const cD=async(a,p={})=>{const bEp=ep,frc=/^(?:snapshot-restore|config-(?:import|reset(?:-preferences)?))$/.test(a),wr=frc||/^(?:module-(?:disable|enable|undo)|ai-clear-keys|dlc-(?:install|uninstall|import-zip|set-enabled)|config-patch|dock-set-width)$/.test(a),hE=iO(p)&&Nu(p.clientEpoch)>0,py=wr&&!hE?{...(iO(p)?p:null),clientEpoch:nEp()}:p;let r,okR=!1;if(wr)dInF++;try{r=await B.callDock(a,py,W);okR=!!(r&&r.ok!==!1);}finally{if(wr){dInF=M(0,dInF-1);if(!okR&&!hE)aFl();}}if(okR&&iO(r.config)&&wr){aCfg(r.config,!0,bEp,frc);ht.syncWidth?.();}if(okR&&/^dlc-(?:install|uninstall|import-zip|set-enabled)$/.test(a)){S.dlcState=null;S.dlcEpoch=(S.dlcEpoch||0)+1;}return r;};
 const cW=(a,p={})=>B.callWallpaper(a,a==='save-config'?(iO(p)&&Nu(p.clientEpoch)>0?p:{...(iO(p)?p:null),clientEpoch:++wpEp}):p,W);
 const bO={el,t,doc:D,win:W,state:S,defaultConfig:dfc,patchConfig:pCf,toastTimers:tT,isDestroyed:()=>dead};
 const toast=(m,o='info')=>B.showToast(tstL,m,o,bO);
 const shErr=(e,o={})=>B.showHumanError(e,{ctx,...o}),cM=(o)=>B.closeModal?.(modL,o),oM=(o={})=>B.openModal(modL,o,bO);
 const onCln=(fn)=>{if(!iF(fn))return()=>{};clns.push(fn);return()=>{const i=clns.indexOf(fn);if(i>=0)clns.splice(i,1);};};
 const regDG=(tabId,g)=>{if(!iF(g)&&!iF(g?.isDirty))return()=>{};let s=dG.get(tabId);if(!s){s=new Set();dG.set(tabId,s);}s.add(g);return()=>s.delete(g);};
 const aDG=(tab=S[AT])=>{const s=dG.get(tab),o=[];if(s)for(const g of s)if(ok(iF(g)?g:g?.isDirty))o.push(g);return o;};
 const isD=()=>aDG().length>0;
 const chkD=(go)=>{const tab=S[AT],ds=aDG(tab);if(!ds.length){go?.();return!0;}const sv=ds.filter((g)=>iF(g?.save)),drop=(cl)=>{dG.delete(tab);cl?.();go?.();},b={title:t('dirtyLeaveTitle'),body:t('dirtyLeaveDesc')};oM(sv.length?{...b,actions:[{label:t('dirtyLeaveStay'),onClick:(cl)=>cl?.()},{label:t('dirtyLeaveDiscard'),danger:!0,onClick:drop},{label:t('aiSaveAndLeave'),primary:!0,onClick:async(cl)=>{for(const g of sv)if(!(await g.save()))return!1;drop(cl);return!0;}}]}:{...b,confirmText:t('dirtyLeaveDiscard'),cancelText:t('dirtyLeaveStay'),danger:!0,onConfirm:()=>{drop();return!0;}});return!1;};
 const cQT=()=>{qDebT=cTm(qDebT);},clrQ=()=>{cQT();kbIdx=-1;S[SQ]='';mem.lastSearchQuery='';if(qEl)qEl.value='';if(cBtn)cBtn.hidden=!0;};
 const sS=()=>{if(inSS||dead)return;const s=gSt();if(!iF(s?.syncFromShell))return;inSS=1;try{ok(()=>s.syncFromShell({config:S.config,themeOverride:S.config.themeOverride,resolvedTheme:S.theme,lang:S.lang}));}finally{inSS=0;}};
 const aCfg=(r,auth=!0,bEp=-1,frc=!1)=>{if(!iO(r))return null;const n=nPt(r),out={},eq=hm?.eqCfg||B.eqVal;for(const[k,v]of E(n)){if(k[0]==='_'&&k[1]==='_')continue;if(auth&&((bEp>=0&&(kEp.get(k)||0)>bEp)||(!frc&&kPd.has(k))))continue;const ch=!eq(S.config[k],v);if(ch)S.config[k]=v;if(auth){lCfg[k]=v;if(frc&&kPd.has(k)){kPd.delete(k);kEp.set(k,ep);}}if(ch)out[k]=v;}if(PK in out)S.pinned=!!out[PK];if('language' in out||'lang' in out){S.lang=B.normalizeLang(S.config.language,D,W);hydLang(S.lang);}if('motionLevel'in out||'performanceMode'in out||'ignoreReducedMotion'in out)syMt();K(out).length&&sS();return out;};
 const gMod=()=>hm?.collectMods?hm.collectMods(S,dfc,SKM,gSt()):[];
 const clrFR=()=>{if(fRT){tT.delete(fRT);fRT=cTm(fRT);}};
 const cTb=()=>{clrFR();main?.querySelectorAll?.(`[${TI}="prism-wp-we-slot"]`)?.forEach?.((n)=>{const d=n.__agWePropsDispose;if(d){n.__agWePropsDispose=0;ok(d);}});while(clns.length)ok(()=>clns.pop()());clrT(gT);dock?.classList?.remove?.('is-ghosting','has-ghost-anchor');};
 const cCT=()=>{clsT=cTm(clsT);},sAT=()=>{const h=cHd();S.hiddenTabs=[...h];if(!TABS.includes(S[AT])||(h.has(S[AT])&&!CTB.has(S[AT]))){S[AT]=S.lastCoreTab||'appearance';S.activeSubtab='';}if(CTB.has(S[AT]))S.lastCoreTab=S[AT];return h;};
 const hTip=()=>{tipT=cTm(tipT);if(tip){tip.hidden=!0;tog(tip,'is-visible',0);}};
 const sTip=(b,x)=>{hTip();if(!S.open||!tip)return;tipT=sT(()=>{tipT=0;if(dead||!S.open||!tip)return;tip.textContent=x;if(tip.style){const mr=Math.round,r=iF(b.getBoundingClientRect)?b.getBoundingClientRect():0;tip.style.top=`${r?.height?mr(r.top+r.height/2):(b.offsetTop||0)+mr((b.offsetHeight||32)/2)}px`;tip.style.right=`${r?.width&&W?.innerWidth?Math.max(54,mr(W.innerWidth-r.left+8)):56}px`;}tip.hidden=!1;tog(tip,'is-visible',1);},120);};
 const tipEv=(gB0,gL)=>({onPointerenter:()=>sTip(gB0(),gL()),onPointerleave:hTip,onFocus:()=>sTip(gB0(),gL()),onBlur:hTip});
 const qA=(f,c)=>c?ok(()=>(iF(W?.cancelAnimationFrame)?W.cancelAnimationFrame:clearTimeout)(f)):(iF(W?.requestAnimationFrame)?W.requestAnimationFrame(f):sT(f,16));
 const eTC=()=>{if(dead||!D)return;let s=D.getElementById?.(TRIG_CSS_ID);if(!s){s=el('style',{id:TRIG_CSS_ID,'data-ag-owned':'1'});(D.head||D.documentElement)?.appendChild?.(s);}if(s.textContent!==TRIG_CSS)s.textContent=TRIG_CSS;};
 const R={W,D,B,S,io,ALL_TABS:TABS,h:0,sc:0,pB:0,tC:0,d:0,el:0,m:0,sr:0,dv,bt,ic,t,tabLbl,hidSet:hSet,gMod,clrQ,reenable,switchTab:swT,setPinned:sPn,shErr,empty,reg,qA,eTC,sS,aCfg,sAT,pC:pCf,cW,cD,ts:toast,gS:gSt,uH:()=>uH(),css:()=>css(),dPr:()=>dPr(),init:()=>init(),dr:(o)=>draw(o),tg:(o)=>toggle(o),isD,gB,gT:getTh,isO:iO,yn,ok,ra,oA:(n,k,v)=>(v?sa(n,k,v):ra(n,k)),tC0:tog,wO:isWpOn};
 const ht=R.ht=hm?.createDockHostTrigger?hm.createDockHostTrigger(R):/* CH20_ELIDE_START */(()=>{let b=0;const P='ag-prism-overlay-portal',p=()=>D.getElementById?.(P)||qs(D,'#'+P)||(D?.body?D.body.appendChild(el('div',{id:P})):0),lay=()=>{if(!host||!D)return;const a=S.pinned&&(qs(D,`[${TI}="aux-pane-split"]`)||qs(D,`[${TI}="overview-panel-host"]`)?.parentNode),r=a||p()||D.body,y=a?'pinned':'overlay';S.layout=y;sa(host,'data-dock-layout',y);r&&host.parentNode!==r&&r.appendChild(host);},thm=()=>{S.theme=S.config.themeOverride==='light'?'light':(S.config.themeOverride==='dark'?'dark':(B.resolveHostTheme?.(D)||'dark'));host&&sas(host,{'data-theme':S.theme,[OPEN]:S.open?'1':'0'});},trig=()=>{const w=qs(D,`[${TI}="pane-titlebar-toolbar"]`);if(!dead&&w){if(!b){b=bt('ag-prism-dock-trigger',{[TI]:'ag-prism-dock-trigger','data-ag-no-i18n':'1','data-agi18n-ignore':'true',onClick:()=>toggle()});const g=ic('prism',18);g&&b.appendChild(g);}const o=qs(w,`[${TI}="toggle-overview-panel"]`);o&&o.parentNode===w?w.insertBefore(b,o):w.appendChild(b);return 1;}};return{syncInset:()=>36,lay,thm,setThemeMode:m=>{const nx=m==='toggle'?(S.theme==='dark'?'light':'dark'):m;pCf({themeOverride:nx});},onThemeSwitch:thm,trig,bindObservers:trig,getTriggerBtn:()=>b,destroy:()=>ok(()=>b?.remove?.())};})()/* CH20_ELIDE_END */;
 const css=()=>{if(!sty)return;const x=gf('__agPrismDockCssText',W),n=iS(x)?x:iCss||FB_CSS;if(sty.textContent!==n)sty.textContent=n;};
 const uH=()=>{const hid=sAT(),tB=ht.getTriggerBtn(),mt=effM();host&&sas(host,{'data-lang':S.lang,'data-motion':mt});dock&&sas(dock,{'data-lang':S.lang,'data-motion':mt,'data-active-tab':S[AT]});if(tit)tit.textContent=tabLbl(S[AT])||t('dockTitle');if(titBeta){const mb=S[AT]==='mascot';titBeta.hidden=!mb;mb?ra(titBeta,'hidden'):sa(titBeta,'hidden','');}for(const[b,k]of[[thB,'actToggleTheme'],[pkB,'actPeek'],[clB,'actClose'],[tB,'dockTriggerTooltip']])b&&lbl(b,t(k));if(thB&&IC){const p=qs(thB,'path');p&&sa(p,'d',IC[S.theme==='light'?'sun':'theme']);}if(qEl){const ph=t('searchPlaceholder');qEl.placeholder=ph;sa(qEl,AL,ph);}if(cBtn){cBtn.hidden=!S[SQ];sa(cBtn,AL,t('searchClear'));}const n=gMod().length;S.modifiedCount=n;if(mPill){const l=t('modifiedPill',{n});mPill.textContent=l;sas(mPill,{'data-count':n,title:l,[AL]:l,[AP]:yn(S[MO])});tog(mPill,ACT,S[MO]);tog(mPill,'has-modified',n>0);tog(mPill,'is-hidden',n===0);}for(const[id,b]of rBtns.entries()){const isHid=!CTB.has(id)&&hid.has(id);b.hidden=isHid;tog(b,'is-hidden-module',isHid);const on=!S[SQ].trim()&&!S[MO]&&S[AT]===id;tog(b,ACT,on);sas(b,{'aria-selected':yn(on),[AL]:tabLbl(id)});}sa(addB,AL,t('railAddTooltip'));};
 function rSl(ct,tabId,sec){const{slots}=reg(W);if(!ct||!slots.length)return 0;let c=0;for(const s of slots.filter((x)=>x&&x.tab===tabId&&iF(x.render)&&(sec===U||x.section===sec)).sort((a,b)=>(+a.order||100)-(+b.order||100))){const sid=St(s.id||`slot-${c}`);if(qs(ct,`[data-dock-slot-id="${sid}"]`))continue;const w=el('div',{class:'dock-slot','data-dock-slot-id':sid,'data-dock-slot-section':s.section||''});ok(()=>{s.render(w,ctx);if(w.childNodes?.length||w.children?.length){ct.appendChild(w);c++;}});}return c;}
 async function reenable(id){const r=await cD('module-enable',{moduleId:id});if(r&&r.ok!==!1){if(!iO(r.config)){const n=cHd();n.delete(id);S.config.hiddenDockTabs=OTB.filter((i)=>n.has(i)).join(',');}toast(t('statusSaved'),'ok');clrQ();swT(id,'',{force:!0});}else shErr(r||{error:'bridge_offline'});}
 const syncKb=(cs)=>{for(let i=0;i<cs.length;i++)tog(cs[i],'is-kb-active',i===kbIdx);kbIdx>=0&&cs[kbIdx]&&ok(()=>cs[kbIdx].scrollIntoView?.({block:'nearest'}));};
 const dS=(q0)=>{kbIdx=-1;hm?.renderSearch?.(R,main,q0);},dM=()=>{hm?.renderModified?.(R,main);};
 const fFd=(raw,cls=IH)=>hm?.focusFieldIn?hm.focusFieldIn(main,raw,cls,tT,()=>dead,{onBlockedParent:()=>toast(t('searchNeedParent'),'info')}):null;
 const fRty=(raw,cls=IH)=>{clrFR();if(!raw||dead||!S.open)return null;const tg=fFd(raw,cls);if(tg)return tg;const tab=S[AT];fRT=sT(()=>{tT.delete(fRT);fRT=0;if(!dead&&S.open&&S[AT]===tab)fFd(raw,cls);},80);tT.add(fRT);return null;};
 const lH=()=>{const r=S[HS];if(!r)return;S[HS]='';fRty(r,IH);};
 const fKey=(d,i)=>ga(d,'data-dock-fold')||ga(d,'data-dock-section')||ga(d,TI)||`${ga(d?.closest?.('[data-dock-section]'),'data-dock-section')||''}:${i}`;
 const draw=(o={})=>{if(!main||dead||!S.open)return;sAT();const q=S[SQ].trim(),kp=o.preserveScroll!==!1,top=kp?main.scrollTop||0:0,opF=kp&&!q&&!S[MO]?new Set():null;mCtl?.beforeDraw?.(!!opF);if(opF){const ds=main.querySelectorAll?.('details')||[];for(let i=0;i<ds.length;i++)if(ds[i].open||ds[i].hasAttribute?.('open'))opF.add(fKey(ds[i],i));}cTb();B.clearNode(main);if(q)dS(q);else if(S[MO])dM();else{const{modules,slots}=reg(W),m=modules[S[AT]];if(iF(m?.render))try{m.render(main,ctx);}catch(e){empty(B.formatClientHumanError(e,S,D,W).what||B.tx(ctx,'er.gen.w'),' is-error');}else empty(t('searchNoMatch'));for(const s of slots)if(s?.tab===S[AT]&&iF(s.render))rSl(s.section?(qs(main,`[data-dock-section="${s.section}"]`)||main):main,S[AT],s.section);if(opF&&opF.size){const ds=main.querySelectorAll?.('details')||[];for(let i=0;i<ds.length;i++)if(opF.has(fKey(ds[i],i))){ds[i].open=!0;sa(ds[i],'open','');}}S[HS]&&lH();}if(kp&&top>0)main.scrollTop=top;mCtl?.afterDraw?.();};
 const chr=()=>{ht.thm();ht.lay();uH();},dPr=()=>S.open&&!isD()&&draw(P1);
 const stlP=(e,r)=>{const{ep:qEp,keys,prev,ap,o}=e,rc=iO(r?.config)?nPt(r.config):null,okR=!!(r&&r.ok!==!1),upd={};let any=0;for(const k of keys){if(kEp.get(k)!==qEp)continue;if(kPd.get(k)===qEp)kPd.delete(k);const has=rc&&(k in rc),v=has?rc[k]:(okR?ap[k]:(k in lCfg?lCfg[k]:prev[k]));if(okR||has)lCfg[k]=v;if(!okR||(has&&!B.eqVal(S.config[k],v))){upd[k]=v;any=1;}}if(okR&&rc)aCfg(rc,!0,qEp,!1);if(any){aCfg(upd,!1);if(okR||o?.syncHost!==!1)sH(upd);chr();ht.syncWidth?.();dPr();if(!okR&&!r?.silent)shErr((r?.humanError||r?.code||r?.error||r?.offline||r?.timeout)?r:{code:'config_write_failed'});}if(!okR)aFl();};
 const errO=(e)=>({ok:!1,error:St(e?.message||e||'config_write_failed')}),finId=(id,r)=>{const e=pSet.get(+id);if(!e)return 0;pSet.delete(+id);if(e.t)e.t=cTm(e.t);stlP(e,r);return 1;},onSettingRes=(id,res)=>finId(id,res)?!0:(pSR?ok(()=>pSR(id,res)):!1);
 const hasDB=()=>iF(W?.__agPrismDockCall)||(iF(W?.__agPrismDockBridge?.call)&&(!iF(W.__agPrismDockBridge.isOnline)||W.__agPrismDockBridge.isOnline()));
 const hydLang=(lg)=>{const lc=St(lg||S.lang||'').trim();if(!lc||lc==='en'||dead||!hasDB()||lReq.has(lc))return;const ex=gf('__agPrismDockI18n',W);if(ex?.packs?.[lc]||ex?.dict?.[lc]||ex?.[lc])return;lReq.add(lc);void B.callDock('dock-i18n-pack',{lang:lc},W).then((r)=>{if(dead||!r||r.ok===!1||!iO(r.dict))return;const k=St(r.lang||lc),cur=gf('__agPrismDockI18n',W)||{packs:{}};if(!iO(cur.packs))cur.packs={};cur.packs[k]=r.dict;ok(()=>{G.__agPrismDockI18n=cur;if(W&&W!==G)W.__agPrismDockI18n=cur;});if(S.lang===lc||S.lang===k){uH();dPr();}}).catch(()=>{}).finally(()=>{lReq.delete(lc);});};
 const hydCfg=()=>{if(cfgHyd||!hasDB())return;cfgHyd=1;const bEp=ep;void B.callDock('get-state',{},W).then((r)=>{if(!dead&&r&&r.ok!==!1&&iO(r.config))hm?.hydCfg?.(R,r.config,bEp);}).catch(()=>{}).finally(()=>{cfgHyd=0;});};
 const hydWp=()=>{if(wpHyd||cHd().has('wallpaper')||!gSt()||!iF(W?.__agPrismWallpaperCall))return;wpHyd=1;void cW('get-state',{}).then((r)=>{if(!dead&&r&&r.ok!==!1)hm?.hydWp?.(R,r);}).catch(()=>{}).finally(()=>{wpHyd=0;});};
 function pCf(p,o={}){
  if(!iO(p))return;const ap=nPt(p),ks=K(p),keys=K(ap);if(!keys.length)return;
  const prev={};for(const k of keys)prev[k]=S.config[k];
  const sd=W?.__agPrismSetting||W?.__agClaudeStyleSetting,canSd=iF(sd),hasBr=hasDB();
  if(canSd||hasBr)hadTr=1;const doP=o.persist!==!1&&(canSd||hasBr||hadTr),reqEp=doP?nEp():0;
  if(doP)for(const k of keys){kEp.set(k,reqEp);kPd.set(k,reqEp);}
  aCfg(ap,!1);if(!doP)for(const k of keys)if(!kPd.has(k))lCfg[k]=ap[k];
  if(o.syncHost!==!1)sH(ap);chr();if(S.open&&o.silent!==!0&&o.rerender!==!1)draw(P1);
  if(!doP)return;const ent={ep:reqEp,keys,prev,ap,o,t:0};
  if(canSd){const id=sReq++;if(pSet.size>32)finId(pSet.keys().next().value,{ok:!1,silent:!0});ent.t=sT(()=>finId(id,{ok:!1,timeout:!0,error:'rpc_timeout'}),15000);pSet.set(id,ent);const py=JSON.stringify({id,clientEpoch:reqEp,...(ks.length===1?{key:ks[0],value:p[ks[0]]}:{action:'patch-batch',entries:p})});try{const x=sd(py);if(iF(x?.then))x.then((r)=>iO(r)&&finId(id,r),(e)=>finId(id,errO(e)));}catch(e){finId(id,errO(e));}}
  else if(hasBr)void cD('config-patch',{entries:p,clientEpoch:reqEp}).then((r)=>stlP(ent,r),(e)=>stlP(ent,errO(e)));
  else stlP(ent,{ok:!1,offline:!0,error:'bridge_offline'});
 }
 const rSc=(tg)=>{const v=mem.sTop[tg];if(!main||!(v>0))return;main.scrollTop=v;if(main.scrollTop<v){const fn=()=>{if(!dead&&S.open&&S[AT]===tg&&main&&main.scrollTop===0)main.scrollTop=v;};qA(fn);const id=sT(()=>{tT.delete(id);fn();},180);tT.add(id);}};
 function swT(id,sub='',o={}){
  const tg=TABS.includes(id)?id:'appearance',rqSub=iS(sub)?sub:'';if(cHd().has(tg)&&!CTB.has(tg)&&!o.force)return!1;
  const go=()=>{const pTb=S[AT],pBt=rBtns.get(pTb);svM();S[AT]=tg;if(CTB.has(tg))S.lastCoreTab=tg;S.activeSubtab=rqSub||(mem.lSub[tg]||'');S[HS]=iS(o[HS])?o[HS]:'';if(!o.keepSearch){clrQ();S[MO]=!1;}mem.lastTab=tg;mem.lSub[tg]=S.activeSubtab;const hadH=!!S[HS];uH();if(S.open){draw(P0);!hadH&&rSc(tg);if(pTb!==tg)mCtl?.onTabSwitch?.({prevBtn:pBt,nextBtn:rBtns.get(tg),dir:TABS.indexOf(tg)>TABS.indexOf(pTb)?1:-1});}};
  if(!o.force&&isD()){if(tg===S[AT]&&!S[MO]&&!S[SQ].trim()&&(!rqSub||rqSub===S.activeSubtab)){o[HS]&&S.open&&fRty(o[HS],IH);return!0;}chkD(go);return!1;}
  go();return!0;
 }
 function refresh(o={}){iO(o.config)&&aCfg(o.config);sAT();css();chr();ht.syncWidth?.();hydLang(S.lang);if(S.open&&(o.force===!0||!isD()))draw(o.preserveScroll!==!1?P1:P0);if(o?.skipHydrate!==!0){hydCfg();hydWp();}}
 const shuttle={open(o={}){if(dead)return!1;const run=()=>{rAn=o.returnAnchor||(pickRet(),rAn);const tg=o.tab||S[AT],sub=gSub(o),fid=gFid(o);if(!S.open)open({tab:tg,subtab:sub,[HS]:fid});else if(o.tab||sub)swT(tg,sub,{force:!0,[HS]:fid});fid&&qA(()=>{if(!dead&&S.open&&S[AT]===tg){S[HS]='';fRty(fid,'prism-shuttle-pulse');}});};if(S.open&&!o.force&&isD()){chkD(run);return!1;}run();return!0;}};
 const ctx=R.ctx={get doc(){return D;},get shadow(){return sr;},get win(){return W;},get hostEl(){return host;},get lang(){return S.lang;},get slots(){return reg(W).slots;},get store(){return gSt();},get uiKit(){return gUk();},get bridges(){return B;},state:S,get el(){return el;},t,patchConfig:pCf,setThemeMode:(m)=>ht.setThemeMode(m),callDock:cD,callWallpaper:cW,callRepo:(a,p={})=>B.callRepo(a,p,W,S),openModal:oM,closeModal:cM,toast,showHumanError:shErr,disableModuleWithUndo:(o={})=>B.disableModuleWithUndo({ctx,...o}),bindGhostSlider:(r,g,c)=>B.bindGhostSlider(dock,r,g,c,{ghostTimers:gT,tabCleanups:clns,isOpen:()=>S.open,isDestroyed:()=>dead}),renderResetDot:(k,d,c)=>B.renderResetDot(bO,k,d,c),switchTab:swT,refresh,rerender:refresh,renderSlots:rSl,onTabCleanup:onCln,registerDirtyGuard:regDG,checkDirtyLeave:chkD,shuttle,onSubtabChange:(sub)=>{S.activeSubtab=St(sub||'');mem.lSub[S[AT]]=S.activeSubtab;}};
 const sPk=(on)=>{tog(dock,'is-peeking',on);tog(scrim,'is-peeking',on);},stP=()=>sPk(!1),oFl=()=>{uH();draw(P0);},rCl=(co)=>chkD(()=>close({fromUser:!0,...(iO(co)?co:0)}));
 const bUi=()=>{
  if(mnt||!D)return;if(!el)el=B.createEl(D);R.el=el;
  host=R.h=el('div',{'data-ag-owned':'1','data-ag-no-i18n':'1','data-agi18n-ignore':'true','data-ag-prism-ui':'1',[TI]:'ag-prism-dock-host','data-dock-layout':'overlay',[OPEN]:'0'});
  sr=R.sr=iF(host.attachShadow)?host.attachShadow({mode:'open'}):host;sty=el('style',{'data-ag-prism-dock-style':'1'});css();sr.appendChild(sty);
  scrim=R.sc=el('div',{class:`dock-backdrop-scrim ${CL}`,onClick:(e)=>{e?.stopPropagation?.();S.open&&S.layout!=='pinned'&&rCl({restoreFocus:!1});}});tit=el('h2',{class:'dock-title',text:t('dockTitle')});titBeta=el('span',{class:'micro-badge is-warn',text:'Beta',hidden:!0,'data-dock-tab-beta':'mascot'});
  const mkH=(a,i,x,c='head-btn')=>{const b=bt(c,{'data-dock-action':a,...x}),g=ic(i,15);g&&b.appendChild(g);return b;};
  thB=mkH('theme',S.theme==='light'?'sun':'theme',{onClick:()=>ht.setThemeMode('toggle')});
  pnB=R.pB=mkH('pin','pin',{[AP]:'false',onClick:()=>sPn(!S.pinned)});
  pkB=mkH('peek','peek',{onPointerdown:()=>sPk(!0),onPointerup:stP,onPointercancel:stP,onPointerleave:stP},'head-btn is-peek-btn');
  clB=mkH('close','close',{onClick:rCl});
  const applyQ=(raw)=>{S[SQ]=St(raw||'');mem.lastSearchQuery=S[SQ];if(cBtn)cBtn.hidden=!S[SQ];oFl();};
  const schedQ=(raw)=>{const nv=St(raw||'');if(nv.trim()&&isD()){if(qEl)qEl.value=S[SQ];chkD(()=>{if(qEl)qEl.value=nv;applyQ(nv);});return;}cQT();qDebT=sT(()=>{qDebT=0;!dead&&applyQ(nv);},60);};
  qEl=el('input',{type:'search',class:'dock-search-input',onFocus:()=>{if(!S[SQ]&&isD()){ok(()=>qEl.blur?.());chkD(()=>ok(()=>qEl?.focus?.()));}},onCompositionstart:()=>{qComp=1;},onCompositionend:(e)=>{qComp=0;schedQ(e?.target?.value);},onInput:(e)=>{!qComp&&schedQ(e?.target?.value);},onKeydown:(e)=>{if(!e||e.isComposing||e.keyCode===229||!S[SQ].trim()||!main)return;const cs=Array.from(main.querySelectorAll?.('.dock-search-card')||[]),k=e.key;if(!cs.length)return;if(k==='ArrowDown'||k==='ArrowUp'){e.preventDefault?.();kbIdx=k==='ArrowDown'?(kbIdx+1)%cs.length:(kbIdx<=0?cs.length-1:kbIdx-1);syncKb(cs);}else if(k==='Enter'){e.preventDefault?.();const tg=cs[kbIdx>=0?kbIdx:0];iF(tg?.__agRunSearch)?tg.__agRunSearch():tg?.click?.();}}});
  cBtn=bt('dock-search-clear',{hidden:!0,onClick:()=>{clrQ();oFl();ok(()=>qEl.focus());}});{const g=ic('close',12);g&&cBtn.appendChild(g);}
  mPill=bt('modified-pill is-hidden',{[AP]:'false',text:'0',onClick:()=>{const go=()=>{S[MO]=!S[MO];oFl();};!S[MO]&&isD()?chkD(go):go();}});
  const sWr=dv('dock-search-wrap');{const g=ic('search',14);g&&sWr.appendChild(g);}sWr.appendChild(qEl);sWr.appendChild(cBtn);sWr.appendChild(mPill);
  const hd=dv('dock-head',dv('dock-head-top',dv('module-name-row',tit,titBeta),dv('dock-head-actions',thB,pnB,pkB,clB)),sWr);
  main=R.m=el('div',{class:'dock-main',role:'tabpanel'});tip=el('div',{class:'rail-tooltip',role:'tooltip',hidden:!0});
  const topG=dv('rail-top-group'),botG=dv('rail-bottom-group');
  rail=el('nav',{class:'dock-rail',role:'tablist'},topG,botG,tip);rBtns.clear();
  for(const id of TABS){const b=bt('rail-btn',{role:'tab','data-tab':id,onClick:()=>{hTip();swT(id);},...tipEv(()=>b,()=>tabLbl(id))}),g=ic(id,17);g&&b.appendChild(g);rBtns.set(id,b);topG.appendChild(b);}
  addB=bt('rail-btn is-add-btn',{'data-dock-action':'add-modules',onClick:()=>{hTip();swT('system','modules');},...tipEv(()=>addB,()=>t('railAddTooltip'))});{const g=ic('plus',16);g&&addB.appendChild(g);}botG.appendChild(addB);
  dock=el('aside',{class:`prism-dock ${CL}`,'data-active-tab':S[AT],role:'complementary'},hd,main,rail);ht.bindResize?.(dock);
  modL=el('div',{class:'dock-modal-layer',hidden:!0});tstL=el('div',{class:'dock-toast-layer','aria-live':'polite'});
  for(const n of[scrim,dock,modL,tstL])sr.appendChild(n);mCtl=ok(()=>gf('__agPrismDockSpecimen',W)?.bindDockMotion?.({dock,main,rail,win:W,doc:D,getMotion:effM}))||0;mnt=1;chr();
 };
 const onKey=(e)=>{
  if(dead||!e||e.isComposing||e.keyCode===229)return;
  if(e.altKey&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&(e.code==='KeyP'||St(e.key||'').toLowerCase()==='p')){e.preventDefault?.();toggle();return;}
  if(!S.open)return;
  if(e.key==='Escape'||e.code==='Escape'){e.preventDefault?.();if(B.hasOpenModal?.(modL))cM({fromUser:!0});else rCl();return;}
  if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!inEdit(e,sr)&&!B.hasOpenModal?.(modL)){if(e.key==='/'){e.preventDefault?.();chkD(()=>ok(()=>{qEl?.focus?.();qEl?.select?.();}));return;}const inF=sr?.activeElement||(host&&D?.activeElement&&(D.activeElement===host||host.contains?.(D.activeElement)));if(inF&&/^[1-7]$/.test(St(e.key||''))){const h=cHd(),vis=TABS.filter((i)=>CTB.has(i)||!h.has(i)),tg=vis[Nu(e.key)-1];if(tg){e.preventDefault?.();swT(tg);}}}
 };
 const onRz=()=>{if(dead||!S.open||rzR)return;rzR=qA(()=>{rzR=0;if(!dead&&S.open){ht.syncInset();ht.lay();}});};
 const isEvInDock=(ev)=>{
  const path=iF(ev?.composedPath)?ev.composedPath():null,tg=ev?.target,tb=ht.getTriggerBtn?.(),tt=D?.getElementById?.('ag-prism-theme-toggle');
  const hit=(n)=>!!(n&&(n===host||n===dock||n===modL||n===tstL||n===tb||n===tt||(n.nodeType&&(host?.contains?.(n)||dock?.contains?.(n)||tb?.contains?.(n)||tt?.contains?.(n)))));
  if(path&&path.length){for(let i=0;i<path.length;i++)if(hit(path[i]))return!0;return!1;}
  return hit(tg);
 };
 const inThSw=()=>!!D?.documentElement?.classList?.contains?.('ag-th-sw');
 const onDocPd=(ev)=>{pDownIn=(!dead&&S.open&&(isEvInDock(ev)||inThSw()))?1:0;};
 const onDocClick=(ev)=>{
  const wasIn=pDownIn;pDownIn=0;
  if(dead||!S.open||S.layout!=='overlay'||wasIn||B.hasOpenModal?.(modL)||inThSw())return;
  if(isEvInDock(ev))return;
  ev.preventDefault?.();ev.stopPropagation?.();ev.stopImmediatePropagation?.();
  rCl({restoreFocus:!1});
 };
 const wE=[['keydown',onKey],['ag-prism-open-dock',(ev)=>!dead&&open(iO(ev?.detail)?ev.detail:{})],['ag-prism-theme-switch',(ev)=>ht.onThemeSwitch(ev)],['ag-br:motion-change',(ev)=>{const lv=St(ev?.detail?.motionLevel||'').trim().toLowerCase();if(!dead&&MV.has(lv)&&lv!==lastMt){lastMt=lv;if(S.config?.motionLevel!==lv){S.config.motionLevel=lv;lCfg.motionLevel=lv;sS();uH();S.open&&(S[AT]==='appearance'||S[AT]==='themes')&&draw(P1);}}}],['resize',onRz],['blur',stP]];
 const setEv=(a)=>{
  const m=a?'addEventListener':'removeEventListener';
  if(W&&iF(W[m])){for(const[e,f]of wE)W[m](e,f);bound=a;}
  if(D&&iF(D[m])){D[m]('pointerdown',onDocPd,!0);D[m]('click',onDocClick,!0);docB=a;}
 };
 const init=()=>{
  if(!D){W=io.window||WIN||G;D=io.document||W?.document||DOC;if(D&&!el)el=B.createEl(D);}
  if(!D||dead)return!1;R.W=W;R.D=D;R.el=el;bO.win=W;bO.doc=D;bO.el=el;reg(W);B.ensureDockBridge?.(W);
  if(iF(W?.__agPrismSetting||W?.__agClaudeStyleSetting||W?.__agPrismDockCall))hadTr=1;
  if(W&&W.__agPrismSettingResolve!==onSettingRes){pSR=iF(W.__agPrismSettingResolve)?W.__agPrismSettingResolve:0;ok(()=>{W.__agPrismSettingResolve=onSettingRes;});}
  ok(()=>{G.__agPrismDockShuttle=shuttle;if(W)W.__agPrismDockShuttle=shuttle;});
  if(!stUnsub){const st=gSt();if(iF(st?.subscribe))stUnsub=st.subscribe((_,m)=>{if(!dead&&m?.type==='wallpaper'){uH();S.open&&S[MO]&&draw(P1);}});}
  !mnt&&bUi();!bound&&setEv(1);ht.bindObservers();hydLang(S.lang);return!0;
 };
 function open(o={},s){
  if(iS(o))o={tab:o,...(iS(s)?{subtab:s}:iO(s)?s:0)};if(dead||!init())return!1;cCT();const hasT=iS(o?.tab)&&TABS.includes(o.tab),sub=gSub(o),fid=gFid(o),tg=hasT?o.tab:S[AT];
  if(S.open&&isD()&&!o?.force){if(iB(o?.pinned)){S.pinned=o.pinned;ht.lay();}if(!hasT&&!sub){fid&&fRty(fid,IH);uH();ht.trig();return!0;}const okS=swT(tg,sub||(mem.lSub[tg]||''),{[HS]:fid});okS&&ht.trig();return okS;}
  if(iB(o?.pinned))S.pinned=o.pinned;if(!S.open&&!rAn)pickRet();
  S.open=!0;css();ht.thm();ht.lay();ht.syncInset();tog(dock,ICL,0);tog(dock,CL,0);tog(dock,IO,1);hydLang(S.lang);
  if(o?.skipHydrate!==!0){hydCfg();hydWp();}
  if(hasT||sub||fid)swT(tg,sub||(mem.lSub[tg]||''),{[HS]:fid,force:!0});
  else{const h=cHd();if(TABS.includes(mem.lastTab)&&(CTB.has(mem.lastTab)||!h.has(mem.lastTab)))S[AT]=mem.lastTab;S.activeSubtab=mem.lSub[S[AT]]||'';S[SQ]=mem.lastSearchQuery||'';if(qEl)qEl.value=S[SQ];if(cBtn)cBtn.hidden=!S[SQ];uH();draw(P0);rSc(S[AT]);}
  ht.trig();return!0;
 }
 function close(o={}){
  if(dead)return!1;cCT();pDownIn=0;const w=S.open;w&&svM();S.open=!1;stP();hTip();cM();cTb();
  tog(scrim,IO,0);tog(scrim,CL,1);sa(host,OPEN,'0');ht.lay();sas(ht.getTriggerBtn(),{'aria-expanded':'false',[OPEN]:'0'});
  const hm0=iF(W?.matchMedia),rd=!S.config.ignoreReducedMotion&&hm0&&!!ok(()=>W.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
  tog(dock,IO,0);
  if(o?.immediate||!w||!hm0||rd||effM()==='off'){tog(dock,ICL,0);tog(dock,CL,1);}
  else{tog(dock,CL,0);tog(dock,ICL,1);clsT=sT(()=>{clsT=0;if(!S.open){tog(dock,ICL,0);tog(dock,CL,1);}},220);}
  const ra0=rAn;rAn=0;
  if(!o?.immediate&&o?.restoreFocus!==!1&&(ra0||o?.fromUser))ok(()=>{const rf=ra0&&ra0.isConnected!==!1&&iF(ra0.focus)?ra0:qs(D,'.surface-composer-card [contenteditable], textarea');if(rf){(W?.__agPrismStrictInputFocus||G?.__agPrismStrictInputFocus)?.allowReturnFocus?.(D,rf,120);rf.focus?.();}});
  return!0;
 }
 const toggle=(o)=>(S.open?rCl():open(o));
 function sPn(p,o={}){const nx=!!p;if(o.persist!==!1)pCf({[PK]:nx},{rerender:!1});else{S.pinned=nx;S.config[PK]=nx;if(!kPd.has(PK))lCfg[PK]=nx;sS();mnt&&ht.lay();}return S.layout;}
 function sync(c,w){return dead?!1:(hm?.syncShell?hm.syncShell(R,c,w):(iO(c)&&aCfg(c),init()&&(css(),chr(),ht.trig(),dPr(),!0)));}
 const getState=()=>({...S,hiddenTabs:[...S.hiddenTabs],destroyed:dead,config:{...S.config}});
 function destroy(){
  if(dead)return;close({immediate:!0,restoreFocus:!1});dead=R.d=1;cCT();cQT();clrFR();
  rzR&&qA(rzR,1);rzR=0;if(stUnsub){ok(stUnsub);stUnsub=0;}dG.clear();
  for(const e of pSet.values())cTm(e?.t);pSet.clear();kPd.clear();
  if(W&&W.__agPrismSettingResolve===onSettingRes)ok(()=>{if(pSR)W.__agPrismSettingResolve=pSR;else delete W.__agPrismSettingResolve;});
  clrT(tT);ht.destroy();(bound||docB)&&setEv(0);B.disposeWindowRpcs?.(W);
  for(const x of[G,W])ok(()=>{if(x?.__agPrismDockShuttle===shuttle)delete x.__agPrismDockShuttle;});
  ok(()=>{mCtl?.dispose?.();mCtl=0;thC?.dispose?.();thC=R.tC=0;host?.remove?.();});host=sr=main=R.h=R.sc=R.pB=R.m=R.sr=0;mnt=0;
 }
 D&&init();
 return{open,close,toggle,setPinned:sPn,switchTab:swT,sync,syncWp:(wp)=>sync(U,wp),destroy,getState,registerDirtyGuard:regDG,checkDirtyLeave:chkD,shuttle,__prismCodeHash:St(G.__agPrismDockCodeHash||''),createDockShell};
}
ok(()=>{const prev=G.__agPrismDock||(WIN?WIN.__agPrismDock:null);if(prev&&iF(prev.destroy))prev.destroy();});
reg(WIN||G);
return createDockShell();
});
