// Obsidian Prism Dock -- System Subtab: Tree-Structured Modules & Extensions Center
(function(G){'use strict';
const WSE='wallpaper-scene-engine',P3D='periodic-keyboard-3d',BO='bridge_offline';
const isA=Array.isArray,S0=String,PR=new Set(['wallpaper','mascot','ai']),SU=new Set(['codexSuite']),BT=new Set(['mascot']);
const M={wallpaper:['tabWallpaper','modDescWallpaper'],mascot:['tabMascot','modDescMascot'],ai:['tabAi','modDescAi'],periodicModelPicker:['wsPicker2d','modDescPeriodic'],codexSuite:['modTitleCodexSuite','modDescCodexSuite','modTipCodexSuite']};
const DN={[WSE]:'dlcSceneName',[P3D]:'dlcPeriodic3dName'};
const IMP={'high-gpu':['modTagGpu','dock-tag-gpu'],medium:['modTagMedium','dock-tag-medium'],light:['modTagLight','dock-tag-light']};
const impactOf=(m)=>{const ts=m?.tags||[];return IMP[m?.impactLevel]||(ts.includes?.('canvas-gpu')||ts.includes?.('gpu')?IMP['high-gpu']:ts.includes?.('pure-css')||ts.includes?.('css')?IMP.light:IMP.medium);};
const gB=(x)=>x?.bridges||G.__agPrismDockBridges,gK=(x)=>x?.uiKit||G.__agPrismDockUiKit,gSp=(x)=>x?.specimen||G.__agPrismDockSpecimen;
const tx=(x,k,v)=>(gB(x)?.tx||/* CH20_ELIDE_START */((a,b,c)=>a?.t?.(b,c)||c||b)/* CH20_ELIDE_END */)(x,k,v);
const CACHE=new WeakMap();
const fpOf=(cr,dr,sh,lg,ts='')=>{try{return JSON.stringify([sh?1:0,lg||'',ts,cr?.modules||[],dr?.installed||[],dr?.packs||[]]);}catch{return'';}};
const thCap=(ctx)=>gK(ctx)?.themeCaps?.(ctx)||/* CH20_ELIDE_START */{tid:'classic',wp:true,mas:true,sig:'classic:1:1'}/* CH20_ELIDE_END */;

function renderModules(ct,ctx){
  const d=ctx?.doc||ct?.ownerDocument||(typeof document!=='undefined'?document:null);if(!ct||!d)return;
  const k=gK(ctx),b=gB(ctx),ux=ctx?.doc?ctx:{...ctx,doc:d},t=(k0,v0)=>tx(ctx,k0,v0),s=(k0)=>t('dock.sys.'+k0);
  const clr=(n)=>(k?.clr||b?.clearNode||/* CH20_ELIDE_START */((e)=>{if(e)e.textContent='';})/* CH20_ELIDE_END */)(n);
  const E=(tg,o,ks)=>k?.mk?k.mk(d,tg,o,ks):/* CH20_ELIDE_START */Object.assign(d.createElement(tg),typeof o==='string'?{className:o,textContent:typeof ks==='string'?ks:''}:{className:o?.class||'',textContent:o?.text||''})/* CH20_ELIDE_END */;
  const dv=(cl,ks,at)=>E('div',at?{class:cl,...at}:cl,ks),sp=(cl,t1)=>E('span',cl,t1),sc=(id,tit,ks,at)=>E('section',{class:'dock-card',...at,'data-dock-section':id},[tit?E('h3','dock-card-title',tit):0,...ks]);
  const dk=(a,p)=>(b?.callD||/* CH20_ELIDE_START */((c,m,q)=>Promise.resolve(c?.callDock?c.callDock(m,q||{}):{ok:false}))/* CH20_ELIDE_END */)(ctx,a,p);
  const er=(e,cb)=>ctx?.showHumanError?ctx.showHumanError(e,cb?{onRetry:cb}:{}):b?.showHumanError?.(e,{ctx,onRetry:cb});
  const bt=(l,a,fn,cl,at)=>E('button',{type:'button',class:(cl||'btn-subtle')+' dock-btn-sm',text:l,'data-dock-action':a,...at,...(fn?{on:{click:fn}}:null)});
  const seq=(Number(ct.__agDockSysModSeq)||0)+1;ct.__agDockSysModSeq=seq;
  const st=(ctx&&ctx.state)||{},stale=()=>ct.__agDockSysModSeq!==seq||(st.activeSubtab&&st.activeSubtab!=='modules');
  const cacheKey=(ctx&&ctx.state&&typeof ctx.state==='object')?ctx.state:ct;
  let pend=S0(st._pendingFocus||st.highlightSection||'').trim();
  clr(ct);const cfg=st.config||st.cfg||{};let showDlc=cfg.showDownloadableContent!==false;
  const curLang=()=>S0(st.lang||ctx?.lang||cfg.language||cfg.lang||'');
  const mLbl=(id)=>M[id]?t(M[id][0]):id;
  const pulse=(el,fSel)=>{const cl=el?.classList;if(!cl||cl.contains('prism-shuttle-pulse')||cl.contains('is-highlighted'))return 0;try{el.scrollIntoView?.({behavior:'smooth',block:'center'});}catch{}cl.add('prism-shuttle-pulse');const tid=setTimeout(()=>cl.remove('prism-shuttle-pulse'),1800);ctx?.onTabCleanup?.(()=>clearTimeout(tid));if(fSel)try{el.querySelector?.(fSel)?.focus?.();}catch{}return 1;};
  const showE=(slot,e,rty)=>{slot.appendChild(k?.createHumanErrorCard?k.createHumanErrorCard(e,(id)=>{if(id==='retry'||id==='retry-uninstall')rty?.();else if(id==='import-zip')pulse(ct.querySelector?.('#dlc-offline-import'),'input');else b?.runHumanErrorAction?.(id,{ctx,onRetry:rty});},ctx,{onDismiss:()=>clr(slot)}):/* CH20_ELIDE_START */E('div',{class:'dock-human-error',text:t('er.gen.w'),role:'alert'})/* CH20_ELIDE_END */);er(e,rty);};
  const okReload=(r,msg,tn='ok')=>{ctx?.toast?.(msg,tn);ctx?.refresh?.(r?.config?{config:r.config}:{});void load();};
  const callB=(btn,act,pay,okF,erF,pr,pId)=>{const lb0=btn.textContent,di=t('dlcInstalling'),set=(v)=>{btn.disabled=v;btn.classList?.toggle?.('is-loading',v);if(pr)pr[0].hidden=!v;btn.textContent=v&&act[4]==='i'?di:lb0;};set(true);let pt=0,on=1;const clrP=()=>{on=0;clearTimeout(pt);},fin=(r,isE)=>{clrP();if(!stale()){set(false);!isE&&r?.ok?okF(r):erF(r);}};if(pId){ctx?.onTabCleanup?.(clrP);const pl=async()=>{if(!on||stale())return;try{const ps=await dk('dlc-install-status',{id:pId,packId:pId});if(on&&!stale()&&ps?.ok!==false&&ps?.phase&&ps.phase!=='idle'){const pc=ps.phase==='downloading'?Math.max(0,Math.min(100,Math.round(+ps.percent||0))):/^[ved]/.test(ps.phase)?100:0,x=pc?`${di} ${pc}%`:di;pr[2].classList?.remove?.('is-indeterminate');if(pr[2].style)pr[2].style.width=pc+'%';pr[1].textContent=btn.textContent=x;}}catch{}if(on&&!stale())pt=setTimeout(pl,250);};pt=setTimeout(pl,250);}void dk(act,pay).then(fin,(e)=>fin(e,1));};

  const dlcRow=k?.toggleRow?k.toggleRow(ux,{title:t('sysShowDlcToggle'),desc:t('sysShowDlcToggleHint'),checked:showDlc,reset:false,rowClass:'dock-row',labelWrapClass:'dock-row-info',labelClass:'dock-row-label',switchClass:'dock-switch',testId:'prism-sys-show-dlc-switch',onChange:(nx)=>{showDlc=nx;if(ctx?.patchConfig)ctx.patchConfig({showDownloadableContent:nx},{rerender:false});else try{cfg.showDownloadableContent=nx;}catch{}const c=CACHE.get(cacheKey);if(c?.cr&&isA(c.cr.modules)){clr(tree);paint(c.cr,c.dr);hasData=true;lastFp=fpOf(c.cr,c.dr,showDlc,curLang(),thCap(ctx).sig);}void load();}}):/* CH20_ELIDE_START */E('div','dock-row')/* CH20_ELIDE_END */;
  dlcRow?.querySelector?.('[role="switch"]')?.setAttribute?.('data-dock-setting','showDownloadableContent');
  const statHost=dv('dock-slot',[],{'data-dock-section':'modules-status'});
  const tree=dv('dock-slot',[],{id:'prism-dock-section-modules','data-dock-section':'modules','data-prism-control':'hiddenDockTabs'});
  const zIn=E('input',{class:'dock-input',type:'text','data-dock-field':'dlcZipPath',placeholder:s('dlcZipPh')}),zEr=dv('dock-slot');
  const zBt=bt(s('importZip'),'dlc-import-zip',()=>{
    const p=S0(zIn.value||'').trim();clr(zEr);
    if(!p)return ctx?.toast?.(s('dlcZipEmpty'),'warn');
    callB(zBt,'dlc-import-zip',{zipPath:p},()=>{zIn.value='';ctx?.toast?.(s('dlcImported'),'ok');void load();},(e)=>showE(zEr,e||{code:'dlc_download_failed'}));
  });
  for(const n of[
    statHost,
    sc('dlc',0,[dlcRow],{'data-prism-control':'showDownloadableContent','data-testid':'prism-sys-show-dlc-card'}),
    tree,
    sc('dlc-offline',t('dlcOfflineTitle'),[dv('dock-inline-group',[zIn,zBt]),zEr],{id:'dlc-offline-import','data-field-id':'dlc-offline-import'}),
  ])ct.appendChild(n);

  const mkDlc=(p,pid)=>{
    const id=p.id,ins=!!p.installed,crp=ins&&(p.corrupted===true||p.verified===false),okI=ins&&!crp,slp=okI&&!!p.sleeping,ver=S0(p.version||'');
    const rawEn=p.enabled!==void 0?!!p.enabled:(id===P3D?cfg.periodicModelPicker==='keyboard3d':p.disabled!==true);
    const en=okI&&!slp&&rawEn,leg=okI&&(p.legacy===true||p.nonCanonical===true||p.updateAvailable===true||(id===WSE&&ver==='1.0.0'));
    const nm=p.name||(DN[id]?t(DN[id]):id),sz=b?.formatBytes?.(p.sizeBytes)||'',ds=t('dlcInstalling'),lb=id===WSE&&!p.url&&p.localBridgeSupported;
    const[bCl,bKy]=crp?[' is-danger','dlcStateCorrupted']:slp?[' is-sleeping','dlcStateSleeping']:okI&&!en?['','dlcStateInactive']:ins?[' is-ok','dock.sys.dlcInstalled']:['','dlcStateNotInstalled'];
    const inf=dv('dock-dlc-top',[dv('dock-dlc-head',[sp('ctrl-label dock-dlc-title',nm+(id==='theme-borealis'||/-beta\b/i.test(ver)?' · Beta':(ver?` v${ver}`:''))),dv('dock-mod-tags',[sp('micro-badge'+bCl,t(bKy)),sz?sp('micro-badge',sz):0])]),p.description?sp('ctrl-desc',p.description):0]);
    const eS=dv('dock-slot'),pLb=sp('dock-muted',ds),pFl=dv('telemetry-bar-fill is-indeterminate'),pr=dv('dock-dlc-progress',[pLb,dv('telemetry-bar-track',[pFl],{role:'progressbar','aria-label':ds})],{hidden:true,'aria-busy':'true'});
    const db=(l,a,fn,cl,ex)=>bt(l,a,fn,cl,{'data-dlc-id':id,...ex});
    const repPay={packId:id,repair:true,...(lb?{localBridge:true,forceLocalReceipt:true}:{forceRemote:true})};
    const mkInst=(lk,ex,bc)=>{
      const go=()=>callB(ib,'dlc-install',ex||(lb?{packId:id,localBridge:true}:{packId:id}),(r)=>okReload(r,s('dlcInstalledToast')),(e)=>showE(eS,e||{code:'dlc_download_failed'},go),[pr,pLb,pFl],id);
      const ib=db(t(lk),'dlc-install',go,bc||'btn-primary',ex?.repair?{'data-dlc-repair':'1','data-testid':`prism-dlc-repair-${id}`}:null);
      return ib;
    };
    const unL=t(crp?'dlcBtnForceUninst':'dock.sys.uninstall'),nx=slp||!en,btns=[];
    if(!ins)btns.push(mkInst('dock.sys.install'));
    else{
      if(crp)btns.push(mkInst('dlcBtnRepair',repPay));
      else{
        const tb=db(t(nx?(id===P3D?'dlcBtnSwitch3d':'aiSuggesterEnable'):'dlcBtnDisable'),nx?'dlc-enable':'dlc-disable',()=>{clr(eS);callB(tb,'dlc-set-enabled',{id,packId:id,enabled:nx},(r)=>okReload(r,r.autoEnabledParent?t('modAutoEnabledParent',{name:mLbl(r.autoEnabledParent)}):t('statusSaved'),r.autoEnabledParent?'info':'ok'),(e)=>showE(eS,e||{code:'unknown_error'}));},nx?'btn-primary':'btn-subtle');
        btns.push(tb);
        if(leg)btns.push(mkInst('dlcBtnRepair',repPay,'btn-subtle'));
      }
      btns.push(db(unL,'dlc-uninstall',()=>{
        const run=async()=>{const r=await dk('dlc-uninstall',{packId:id,id});if(r?.ok){okReload(r,s('dlcRemoved'));return true;}er(r||{code:'dlc_files_locked'});return false;};
        ctx?.openModal?ctx.openModal({title:`${t('dlcUninstallTitle')}: ${nm}`,body:t('dlcUninstallDesc'),confirmText:sz?t('dlcUninstallBtn',{size:sz}):unL,cancelText:t('confirmCancel'),danger:true,onConfirm:run}):void run();
      },'btn-danger-quiet',crp?{'data-dlc-force':'1'}:null));
    }
    return dv('dock-dlc-node'+(crp?' is-corrupted':(slp?' is-sleeping':'')),[inf,btns.length?dv('dock-btn-row dock-dlc-actions',btns):0,pr,eS],{'data-dlc-id':id,'data-field-id':id,'data-parent-module':pid||'','data-dlc-sleeping':slp?'1':'0','data-dlc-corrupted':crp?'1':'0'});
  };

  const mkMod=(m,dm,tc)=>{
    const mEn=!!m.enabled,lbl=mLbl(m.id),dKey=M[m.id]?.[1],tipKey=M[m.id]?.[2],[ik,ic]=impactOf(m),rl=()=>{if(!stale())void load();};
    const tip=tipKey?t(tipKey):'',isBeta=!!(m.beta||BT.has(m.id));
    const thUnsup=(m.id==='wallpaper'&&tc&&!tc.wp)||(m.id==='mascot'&&tc&&!tc.mas);
    const sw=E('button',{class:'dock-switch'+(mEn?' is-on':''),type:'button',role:'switch','aria-checked':mEn?'true':'false','aria-label':lbl,'data-dock-action':'module-toggle','data-module-id':m.id,on:{click:(ev)=>{
      ev?.stopPropagation?.();const nx=sw.getAttribute('aria-checked')!=='true';sw.disabled=true;
      if(!nx){
        const o={moduleId:m.id,moduleLabel:lbl,fallbackTab:'system',onAfterDisable:rl,onAfterUndo:rl};
        void Promise.resolve(ctx?.disableModuleWithUndo?ctx.disableModuleWithUndo(o):b?.disableModuleWithUndo?.({ctx,...o})).finally(()=>{if(!stale())sw.disabled=false;});
        return;
      }
      callB(sw,'module-enable',{moduleId:m.id},(r)=>{sw.setAttribute('aria-checked','true');sw.classList?.add?.('is-on');okReload(r,`${lbl}: ${t('dock.common.enabled')}`);},(e)=>er(e||{code:'unknown_error'}));
    }}});
    const vis=(m.attachedDlcs||[]).map((x)=>{const ex=dm.get(x.id);return ex?{...ex,...x,sizeBytes:x.sizeBytes||ex.sizeBytes||0}:x;}).filter((x)=>x.installed||showDlc);
    const tipBt=tip?E('button',{type:'button',class:'dock-help-tip',text:'?','aria-label':tip,'data-tip':tip,title:tip,on:{click:(ev)=>{ev?.stopPropagation?.();}}}):0;
    const titRow=dv('module-name-row',[sp('swiss-signal-dot'+(mEn?'':' is-off'),''),E('strong','module-name',lbl),isBeta?sp('micro-badge is-warn','Beta'):0,tipBt]);
    const tags=[sp('micro-badge '+(mEn?ic:'dock-tag-zero'),t(mEn?ik:'modTagZero'))];
    if(thUnsup)tags.push(E('span',{class:'micro-badge is-warn',text:t('modThemeUnsupported','Theme Unsupported'),'data-testid':`prism-mod-theme-unsupported-${m.id}`}));
    return dv('dock-mod-card',[
      dv('dock-mod-head',[dv('dock-row-info',[titRow,dKey?sp('ctrl-desc',t(dKey)):0,dv('dock-mod-tags',tags)]),sw]),
      vis.length?dv('dock-mod-dlc-tree',vis.map((p)=>mkDlc(p,m.id)),{'data-parent-dlc-tree':m.id}):0,
    ],{'data-module-id':m.id,'data-module-group':m.group||'embedded'});
  };

  const applyFocus=()=>{
    const rawT=S0(st._pendingFocus||st.highlightSection||pend||'').trim(),sT=rawT.replace(/[^a-zA-Z0-9_:.-]/g,'');pend='';
    const tg=sT&&(tree.querySelector?.(`.dock-dlc-node[data-dlc-id="${sT}"],.dock-mod-card[data-module-id="${sT}"]`)||tree.querySelector?.(`[data-dlc-id="${sT}"],[data-module-id="${sT}"]`));
    if(tg&&pulse(tg)){if(st._pendingFocus===rawT)st._pendingFocus='';if(st.highlightSection===rawT)st.highlightSection='';}
  };
  const paint=(cr,dr)=>{
    const tc=thCap(ctx),dm=new Map(),ms=cr.modules,mList=(ls)=>dv('dock-module-list',ls.map((m)=>mkMod(m,dm,tc)));
    for(const p of[...(dr?.installed||[]),...(dr?.packs||[])])if(p?.id&&!dm.has(p.id))dm.set(p.id,p);
    const p1=[],p2=[],p3=[];
    for(const m of ms){
      const id=m?.id;
      if(PR.has(id))p1.push(m);else if(SU.has(id))p2.push(m);else if(m?.beta||BT.has(id))p3.push(m);
      else for(const x of m?.attachedDlcs||[])if(x?.id){const e0=dm.get(x.id);dm.set(x.id,{...(e0||null),...x,parentModule:x.parentModule||id,sizeBytes:x.sizeBytes||e0?.sizeBytes||0});}
    }
    const aIds=new Set(p1.flatMap((m)=>(m.attachedDlcs||[]).map((x)=>x?.id).filter(Boolean)));
    const ex=[...dm.values()].filter((p)=>!aIds.has(p.id)&&p.id!=='lithos-demo'&&(p.installed||showDlc));
    if(!p1.length&&!p2.length&&!p3.length&&!ex.length){tree.appendChild(E('p','dock-muted',s('noModules')));return;}
    const spMod=gSp(ctx);clr(statHost);
    if(spMod?.renderSwissStatusHeader){
      const enCnt=ms.filter((m)=>m&&m.enabled).length,ver=S0(st.prismVersion||G.__agPrismVersion||b?.version||'1.1.0').trim().replace(/^v/i,'');
      statHost.appendChild(spMod.renderSwissStatusHeader(ctx,{text:`${enCnt}/${ms.length} ${t('swStatModRun','Modules Active')}`,meta:`v${ver||'1.1.0'}`,active:enCnt>0,testId:'prism-sys-status-bar'}));
    }
    if(p1.length)tree.appendChild(sc('modules-standalone',`01 / ${t('sysModGrpStandalone')}`,[E('p','ctrl-desc',t('sysModPrimaryDesc')),mList(p1)]));
    if(p2.length)tree.appendChild(sc('modules-suite',`02 / ${t('sysModGrpEmbedded')}`,[mList(p2)]));
    if(p3.length)tree.appendChild(sc('modules-beta',`02 / ${t('sysModGrpBeta')}`,[mList(p3)]));
    if(ex.length)tree.appendChild(sc('dlc-extras',`03 / ${s('dlcTitle')}`,ex.map((p)=>mkDlc(p,p.parentModule||''))));
    applyFocus();
  };
  let hasData=false,lastFp='',loadSeq=0;
  const cached=CACHE.get(cacheKey);
  if(cached?.cr&&isA(cached.cr.modules)){
    paint(cached.cr,cached.dr);hasData=true;lastFp=fpOf(cached.cr,cached.dr,showDlc,curLang(),thCap(ctx).sig);
  }else tree.appendChild(E('p','dock-muted',s('loadingModules')));
  async function load(){
    const lSeq=++loadSeq;
    const[cr,dr]=await Promise.all([dk('modules-catalog',{}).catch((e)=>({ok:false,code:BO,error:S0(e?.message||e||'')})),dk('dlc-state',{showDownloadableContent:showDlc}).catch(()=>({}))]);
    if(stale()||lSeq!==loadSeq)return;
    if(!cr||cr.ok===false||!isA(cr.modules)){
      if(!hasData){clr(tree);tree.appendChild(k?.loadErrCard?k.loadErrCard(ctx,cr||{code:BO},load,'prism-sys-modules-load-error','prism-sys-modules-retry'):/* CH20_ELIDE_START */E('div',{class:'dock-human-error',text:t('er.gen.w'),role:'alert'})/* CH20_ELIDE_END */);}
      return;
    }
    const useDr=dr&&dr.ok!==false&&(isA(dr.packs)||isA(dr.installed))?dr:(CACHE.get(cacheKey)?.dr||st.dlcState||{});
    CACHE.set(cacheKey,{cr,dr:useDr});
    const nxFp=fpOf(cr,useDr,showDlc,curLang(),thCap(ctx).sig);
    if(!hasData||nxFp!==lastFp){clr(tree);paint(cr,useDr);hasData=true;lastFp=nxFp;}else applyFocus();
  }
  void load();
}

function getModulesSearchItems(ctx){
  const sL=tx(ctx,'sysSubModules');
  return`modules|hiddenDockTabs|modules|sysSubModules|module tab;codexSuite|codexFlow|modules-suite|modTitleCodexSuite|codex suite;dlc|showDownloadableContent|dlc|sysShowDlcToggle|dlc pack install uninstall;dlc-zip||dlc-offline-import|dlcOfflineTitle|offline zip import;dlc-3d||${P3D}|dlcPeriodic3dName|3d keyboard dlc;dlc-scene||${WSE}|dlcSceneName|wallpaper scene engine dlc`.split(';').map((r)=>{const[id,key,section,k,keywords]=r.split('|'),o={id:'sys-'+id,tab:'system',subtab:'modules',subTab:'modules',section,sectionId:section,sectionLabel:sL,fieldId:key||section,label:tx(ctx,k),keywords};if(key)o.key=key;return o;});
}
const api=Object.freeze({renderModules,getModulesSearchItems});
G.__agPrismDockSystemModules=api;
if(typeof window!=='undefined'&&window!==G)window.__agPrismDockSystemModules=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);
