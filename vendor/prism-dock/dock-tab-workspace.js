// Obsidian Prism Dock tab: 'workspace'
(function(r,f){'use strict';const m=f();r.__agPrismDockModules=r.__agPrismDockModules||{};r.__agPrismDockModules.workspace=m;if(typeof window!=='undefined'&&window&&window!==r){window.__agPrismDockModules=window.__agPrismDockModules||{};window.__agPrismDockModules.workspace=m;}if(typeof module==='object'&&module.exports)module.exports=m;})(typeof globalThis!=='undefined'?globalThis:(typeof window!=='undefined'?window:this),function(){'use strict';
const DLC='periodic-keyboard-3d',SUBS=['telemetry','models','sidebar'],A=Array.isArray,S=String,B=Boolean,Fn=(v)=>typeof v==='function';
const METS=['auto','five','week','speed','ttft','cache','tokens','context'];
const ORDS=['ctx','perf','quota'],ORD_LBL={ctx:'wsOrdCtx',perf:'wsOrdPerf',quota:'wsOrdQuota'};
const CT_OPTS=['75','80','85','90','off'],AOO_OPS=[['auto','wsAuto'],['on','wsOn'],['off','wsOff']];
const META='telemetryModule|wsTelModule|0||telemetry status bottom;telemetryQuotaMode|wsTelQuota|0||quota 5h weekly compact;telemetryVialMode|wsTelVialMode|0||vial bar tube context popover;telemetryPassiveQuotaOnly|wsTelPassiveQuota|0||telemetry passive quota redux rpc;telemetrySpeedCard|wsTelSpeedCard|0||telemetry speed card ttft cache;telemetryMetrics|wsTelMetrics|0||telemetry metrics chips bar;telemetryCardOrder|wsTelCardOrder|0||telemetry card order ctx perf quota;contextGuard|wsContextGuard|0|context-guard|context guard auto compact;compactThreshold|wsCompactThreshold|0|context-guard|compact threshold 75 80 85 90;periodicModelPicker|wsPickerMode|1||periodic model picker keyboard3d dlc;effortSliderModule|wsEffortModule|1||effort reasoning slider;effortMemory|wsEffortMemory|1||effort memory;composerRestyle|wsComposerRestyle|1||composer input;placeholderStyle|wsPlaceholderStyle|1||placeholder prompt;smoothCaret|wsSmoothCaret|1||caret cursor;sidebarRestyle|wsSidebarRestyle|2||sidebar restyle;sidebarCompact|wsSidebarCompact|2||sidebar compact;sidebarNavFold|wsSidebarNavFold|2||nav fold;projectPartitions|wsProjectPartitions|2||project partitions;omniModule|wsOmniModule|2||file viewer preview;linkTarget|wsLinkTarget|2||link target;sidebarStudio|wsSidebarStudio|2||chat mode sidebar;sidePanelVerticalTabs|wsSidePanelVtabs|2||side panel vertical tabs rail;scrollBottomMotion|wsScrollMotion|1|interact|scroll bottom smooth instant;contextMenu|wsContextMenu|1|interact|context menu right click;composerDrafts|wsComposerDrafts|1|composer|composer drafts autosave unsent text;inlineDiff|wsInlineDiff|1|interact|inline diff preview chip click sidebar;strictInputFocus|wsStrictInputFocus|1|interact|strict input focus steal block click shortcut'.split(';').map((s)=>{const[k,t,i,g,kw]=s.split('|'),sb=SUBS[i];return[k,t,sb,g||sb,kw];});
const KSUB=Object.fromEntries(META.map(([k,,st])=>[k,st])),STK={telemetry:'wsSubTelemetry',models:'wsSubModels',sidebar:'wsSubSidebar'};
const WSR={rowClass:'prism-row',labelWrapClass:'prism-row-meta',labelLineClass:'prism-row-title-line',labelClass:'prism-row-title',ctrlClass:'prism-row-ctrl'};
const gC=(c)=>brO(c)?.gCfg?brO(c).gCfg(c):/* CH20_ELIDE_START */(c?.state?.config||c?.state?.cfg||{})/* CH20_ELIDE_END */;
const brO=(c)=>c?.bridges||(typeof globalThis!=='undefined'?globalThis.__agPrismDockBridges:null)||null,kO=(c)=>c?.uiKit||(typeof globalThis!=='undefined'?globalThis.__agPrismDockUiKit:null)||/* CH20_ELIDE_START */(typeof window!=='undefined'?window.__agPrismDockUiKit:null)/* CH20_ELIDE_END */||null,spO=(c)=>c?.specimen||(typeof globalThis!=='undefined'?globalThis.__agPrismDockSpecimen:null)||null;
const tr=(c,k,v)=>brO(c)?.tx?brO(c).tx(c,k,v):/* CH20_ELIDE_START */(Fn(c?.t)?c.t(k,v):k)/* CH20_ELIDE_END */;
const sE=(c,e)=>Fn(c?.showHumanError)?c.showHumanError(e):(brO(c)?.showHumanError?brO(c).showHumanError(e,{ctx:c}):/* CH20_ELIDE_START */c?.toast?.(tr(c,'er.gen.w'),'error')/* CH20_ELIDE_END */);
const at=(el,k,v)=>{v==null?el.removeAttribute?.(k):el.setAttribute?.(k,v);};
const sCol=(el,h)=>{if(!el)return;h=B(h);at(el,'data-collapsed',h?'1':'0');at(el,'aria-hidden',h?'true':null);at(el,'inert',h?'':null);};
const sDis=(r,off)=>{if(!r)return;const d=B(off);r.classList?.toggle?.('is-disabled',d);const sg=r.querySelector?.('.prism-seg');if(sg){sg.classList?.toggle?.('is-disabled',d);at(sg,'aria-disabled',d?'true':null);}for(const q of['.prism-seg-btn','[role="switch"]'])for(const n of r.querySelectorAll?.(q)||[]){n.disabled=d;at(n,'disabled',d?'':null);at(n,'aria-disabled',d?'true':null);}};
const rB=(c,k,d)=>{const v=c[k];return(v===true||v==='on'||v==='true')?true:(v===false||v==='off'||v==='false')?false:d;};
const rOO=(c,k,d)=>rB(c,k,d==='on')?'on':'off';
const rAOO=(c,k,d)=>c[k]==='auto'?'auto':(c[k]===true||c[k]==='on')?'on':(c[k]===false||c[k]==='off')?'off':d;
const nPk=(v)=>{const s=typeof v==='string'?v.trim().toLowerCase():'';return(v===false||s==='false'||s==='off')?'off':(s==='keyboard3d'||s==='3d')?'keyboard3d':'standard';};
const dMets=(q)=>q==='both'?['five','week','speed','cache','context']:['auto','speed','cache','context'];
const rCsv=(v)=>A(v)?v.join(','):S(v||'');
const toL=(r)=>(A(r)?r:(typeof r==='string'?r.split(','):[])).map((x)=>S(x||'').trim().toLowerCase());
const pMets=(r)=>{const s=new Set(toL(r));return METS.filter((k)=>s.has(k));};
const pOrd=(r)=>{const o=[];for(const k of toL(r))if(ORDS.includes(k)&&!o.includes(k))o.push(k);for(const k of ORDS)if(!o.includes(k))o.push(k);return o;};
const syTel=(c)=>{try{c?.win?.__agPrismTelemetry?.sync?.(gC(c));}catch{}try{c?.win?.__agCsPulseBridgeInst?.sync?.();}catch{}};
const pt=(c,p)=>{try{const r=c?.patchConfig?.(p);if(r?.catch)r.catch((e)=>sE(c,e));}catch(e){sE(c,e);}};
const segR=(c,k,tk,os,cur,fn,lkV,onI,ov,desc)=>{
  const tl=tr(c,tk),kt=kO(c),ops=os.map(([v,lk])=>[v,tr(c,lk)]);
  if(!lkV&&!onI)return kt.segmentRow(c,{...WSR,key:k,prismKey:k,title:tl,desc:desc||'',value:cur,overrideHint:ov,segClass:'prism-seg',btnClass:'prism-seg-btn',options:ops,onChange:(v)=>{pt(c,{[k]:v});if(Fn(fn))fn(v);}});
  const M=kt.mk,bs=[],sy=(v)=>{for(const b of bs){const a=b.getAttribute('data-value')===v;b.setAttribute('aria-pressed',a?'true':'false');b.classList?.toggle?.('is-active',a);a?b.setAttribute('data-active','1'):b.removeAttribute('data-active');}};
  const g=M(c,'div',{class:'prism-seg',role:'group','aria-label':tl,'data-seg-count':S(os.length)},ops.map(([v,lb])=>{const ld=lkV===v,b=M(c,'button',{type:'button',class:'prism-seg-btn'+(ld?' is-locked':''),text:ld?`\ud83d\udd12 ${lb}`:lb,'data-value':v,...(ld?{'data-locked':'1','aria-disabled':'true'}:null),on:{click:(e)=>{e?.stopPropagation?.();if(Fn(onI)&&onI(v,b)===true)return;sy(v);pt(c,{[k]:v});if(Fn(fn))fn(v);}}});bs.push(b);return b;}));
  sy(cur);
  return M(c,'div',{class:'prism-row is-stacked','data-prism-key':k,'data-prism-control':k},[M(c,'div',{class:'prism-row-meta'},[M(c,'div',{class:'prism-row-title-line'},[M(c,'span',{class:'prism-row-title',text:tl}),kt.resetButton?kt.resetButton(c,{key:k}):/* CH20_ELIDE_START */c?.renderResetDot?.(k)/* CH20_ELIDE_END */]),desc?M(c,'div',{class:'ctrl-desc',text:desc}):0,ov?M(c,'div',{class:'ctrl-override-hint',text:ov,'data-override-hint':'1'}):0]),M(c,'div',{class:'prism-row-ctrl'},[g])]);
};
const swR=(c,k,tk,on,oo,fn,ov,desc)=>kO(c).toggleRow(c,{...WSR,key:k,prismKey:k,title:tr(c,tk),desc:desc||'',checked:B(on),overrideHint:ov||'',onChange:(n)=>{pt(c,{[k]:oo?(n?'on':'off'):n});if(Fn(fn))fn(n);}});
const subP=(c,id,col,ks)=>{const M=kO(c).mk,inn=M(c,'div',{class:'ws-subparams-inner'},ks.filter(Boolean)),w=M(c,'div',{class:'ws-subparams','data-ws-subparams':id},[inn]);w._inner=inn;sCol(w,col);return w;};
const rSl=(c,sec)=>kO(c).mk(c,'div',{class:'ws-reserved-slot','data-dock-section':sec});
const dInf=(st)=>{if(!st||typeof st!=='object')return{installed:false,corrupted:false,usable:false,enabled:false,sleeping:false,sizeBytes:0};const hit=(p)=>{const id=typeof p==='string'?p:p?.id;return id===DLC||id==='keyboard3d';},ins=A(st.installed)?st.installed:[],pks=A(st.packs)?st.packs:[],pH=pks.find(hit),iH=ins.find(hit),pk=(pH||iH)?{...(pH||{}),...(iH||{})}:(!A(st.packs)&&st.packs?st.packs[DLC]:null),installed=B(ins.some(hit)||pk?.installed),corrupted=B(installed&&(pk?.corrupted===true||pk?.verified===false)),usable=B(installed&&pk?.verified!==false&&pk?.corrupted!==true);return{installed,corrupted,usable,enabled:B(usable&&pk?.enabled===true),sleeping:B(installed&&pk?.sleeping===true),sizeBytes:+(pk?.sizeBytes||0)};};
let cDlc=null,cEp=-1,pDlc=null,lSub='telemetry';
const iSub=(c)=>{const r=S(c?.state?.activeSubtab||'').trim().toLowerCase();if(r==='composer')return'models';if(SUBS.includes(r))return r;const h=S(c?.state?.highlightSection||'').trim();return h&&KSUB[h]?KSUB[h]:h==='context-guard'?'telemetry':(h==='interact'?'models':(h==='advanced'?'sidebar':(SUBS.includes(lSub)?lSub:'telemetry')));};

function renderWorkspace(ct,c){
  const kit=kO(c);if(!ct||!kit)return;kit.clr(ct);
  const M=(t,o,ch)=>kit.mk(c,t,o,ch),cfg=gC(c),rt=M('div',{class:'prism-tab-body','data-prism-tab':'workspace'}),gen=(ct.__prismWsGen=(ct.__prismWsGen||0)+1);
  let curSub=iSub(c);lSub=curSub;const ps={};
  const spWs=spO(c);
  const wsSt=spWs?.renderSwissStatusHeader?spWs.renderSwissStatusHeader(c,{text:`${tr(c,'swStatWsReady','Workspace')} \u00b7 ${tr(c,STK[curSub])}`,meta:'3',active:true,testId:'prism-ws-status-bar'}):null;
  if(wsSt)rt.appendChild(wsSt);
  const apSub=(s)=>{curSub=SUBS.includes(s)?s:'telemetry';lSub=curSub;c?.onSubtabChange?.(curSub);wsSt?.updateStatus?.({text:`${tr(c,'swStatWsReady','Workspace')} \u00b7 ${tr(c,STK[curSub])}`});for(const id of SUBS){const p=ps[id];if(!p)continue;const on=id===curSub;p.hidden=!on;at(p,'hidden',on?null:'');at(p,'aria-hidden',on?null:'true');if(p.style)p.style.display=on?'':'none';}};
  if(Fn(kit.createSubTabs))rt.appendChild(kit.createSubTabs(c,SUBS.map((id)=>({id,label:tr(c,STK[id]),testId:`prism-ws-subtab-${id}`})),curSub,apSub));
  const card=(gp,sc,tk,rs,ft,bt)=>{const h=M('h3',{class:'prism-card-title',text:tr(c,tk)});return M('section',{class:'prism-card'+(ft?' prism-card-featured':''),'data-prism-group':gp,'data-dock-section':sc},[(bt||sc==='context-guard')?M('div',{class:'module-name-row'},[h,M('span',{class:'micro-badge is-warn',text:'Beta'})]):h,...rs.filter(Boolean)]);};
  const pnl=(id,ks)=>ps[id]=M('div',{class:'ws-subtab-panel','data-ws-subtab':id},ks);
  const syRb=(b,v)=>{if(!b)return;const m=B(v&&S(v).trim());b.hidden=!m;at(b,'hidden',m?null:'');b.classList?.toggle?.('is-modified',m);};
  const mkRb=(k,v,fn)=>kit.resetButton?kit.resetButton(c,{key:k,defaultValue:'',value:v,onReset:fn}):/* CH20_ELIDE_START */c?.renderResetDot?.(k)/* CH20_ELIDE_END */;
  const stkR=(k,tk,dk,rb,body)=>M('div',{class:'prism-row is-stacked','data-prism-key':k,'data-prism-control':k,'data-field-id':k},[M('div',{class:'prism-row-meta'},[M('div',{class:'prism-row-title-line'},[M('span',{class:'prism-row-title',text:tr(c,tk)}),rb]),M('div',{class:'ctrl-desc',text:tr(c,dk)})]),body]);

  const tV=rAOO(cfg,'telemetryModule','auto');
  let curQ=cfg.telemetryQuotaMode==='both'?'both':'compact',rawM=rCsv(cfg.telemetryMetrics),curM=pMets(rawM),mRb=null;
  const mBtns=[],syPills=(list)=>{const st=new Set(list);for(const b of mBtns){const on=st.has(b.getAttribute('data-metric'));at(b,'aria-pressed',on?'true':'false');b.classList?.toggle?.('is-active',on);}};
  const applyM=(nv,nl)=>{rawM=nv;curM=nv?nl:[];syPills(nl);syRb(mRb,nv);pt(c,{telemetryMetrics:nv});syTel(c);};
  mRb=mkRb('telemetryMetrics',rawM,()=>applyM('',dMets(curQ)));
  for(const k of METS)mBtns.push(M('button',{type:'button',class:'prism-metric-pill',text:tr(c,'wsMet'+k[0].toUpperCase()+k.slice(1)),'data-metric':k,'data-testid':`prism-dock-telemetryMetrics-${k}`,'aria-pressed':'false',on:{click:(e)=>{
    e?.stopPropagation?.();const act=new Set(curM.length?curM:dMets(curQ));
    if(act.has(k)){if(act.size<=1){c.toast?.(tr(c,'wsTelMetricsMinOne'),'warn');return;}act.delete(k);}else act.add(k);
    const nl=METS.filter((x)=>act.has(x)),dl=dMets(curQ);
    applyM(nl.length===dl.length&&nl.every((x,i)=>x===dl[i])?'':nl.join(','),nl);
  }}}));
  syPills(curM.length?curM:dMets(curQ));
  const mRow=stkR('telemetryMetrics','wsTelMetrics','wsTelMetricsDesc',mRb,M('div',{class:'prism-metric-pills',role:'group','aria-label':tr(c,'wsTelMetrics')},mBtns));
  const K_ORD='telemetryCardOrder',TID_ORD='prism-dock-telemetryCardOrder-';
  let rawOrd=rCsv(cfg[K_ORD]),curOrd=pOrd(rawOrd),oRb=null;
  const ordList=M('div',{class:'prism-order-list',role:'list','aria-label':tr(c,'wsTelCardOrder')});
  const applyOrd=(nv,nl)=>{rawOrd=nv;curOrd=nl;drawOrd();syRb(oRb,nv);pt(c,{[K_ORD]:nv});syTel(c);};
  const drawOrd=()=>{
    kit.clr(ordList);const upL=tr(c,'wsOrdUp'),dnL=tr(c,'wsOrdDown');
    curOrd.forEach((id,i)=>{
      const lb=tr(c,ORD_LBL[id]);
      ordList.appendChild(M('div',{class:'prism-order-item',role:'listitem','data-order-id':id,'data-testid':TID_ORD+id},[
        M('div',{class:'prism-order-meta'},[M('span',{class:'prism-order-idx',text:S(i+1)}),M('span',{class:'prism-order-name',text:lb})]),
        M('div',{class:'prism-order-acts'},[['up','\u2191',upL,i===0],['down','\u2193',dnL,i===2]].map(([d,g,al,dis])=>M('button',{type:'button',class:'dock-btn is-sm prism-order-btn',text:g,disabled:dis,title:al,'aria-label':`${al}: ${lb}`,'data-order-dir':d,'data-testid':`${TID_ORD}${id}-${d}`,on:{click:(e)=>{e?.stopPropagation?.();const j=d==='up'?i-1:i+1;if(j<0||j>2)return;const nx=[...curOrd];[nx[i],nx[j]]=[nx[j],nx[i]];applyOrd(nx.every((x,k)=>x===ORDS[k])?'':nx.join(','),nx);}}}))),
      ]));
    });
  };
  oRb=mkRb(K_ORD,rawOrd,()=>applyOrd('',[...ORDS]));
  drawOrd();
  const ordRow=stkR(K_ORD,'wsTelCardOrder','wsTelCardOrderDesc',oRb,ordList);
  const tSub=subP(c,'telemetry',tV==='off',[
    segR(c,'telemetryQuotaMode','wsTelQuota',[['compact','wsCompact'],['both','wsBoth']],curQ,(v)=>{curQ=v==='both'?'both':'compact';if(!curM.length)syPills(dMets(curQ));syTel(c);}),
    segR(c,'telemetryVialMode','wsTelVialMode',[['vial','wsVialModeVial'],['bar','wsVialModeBar']],cfg.telemetryVialMode==='bar'?'bar':'vial',()=>{syTel(c);}),
    swR(c,'telemetryPassiveQuotaOnly','wsTelPassiveQuota',rB(cfg,'telemetryPassiveQuotaOnly',false),0,()=>{syTel(c);},0,tr(c,'wsTelPassiveQuotaDesc')),
    swR(c,'telemetrySpeedCard','wsTelSpeedCard',rB(cfg,'telemetrySpeedCard',false),0,()=>{syTel(c);},0,tr(c,'wsTelSpeedCardDesc')),
    mRow,
    ordRow,
    rSl(c,'telemetry-ext'),
  ]);
  const cgOn=rOO(cfg,'contextGuard','off')==='on';
  const ctRaw=cfg.compactThreshold===false?'off':S(cfg.compactThreshold??'').trim().toLowerCase(),ctVal=CT_OPTS.includes(ctRaw)?ctRaw:'80';
  const cgS=subP(c,'contextGuard',!cgOn,[
    kit.selectRow(c,{...WSR,key:'compactThreshold',prismKey:'compactThreshold',fieldId:'compactThreshold',title:tr(c,'wsCompactThreshold'),value:ctVal,defaultValue:'80',options:[['75','75%'],['80','80%'],['85','85%'],['90','90%'],['off',tr(c,'wsOff')]],onChange:(v)=>pt(c,{compactThreshold:v})}),
    M('div',{class:'dock-notice-soft',text:tr(c,'wsContextGuardSafeHint'),'data-testid':'prism-ws-contextGuard-hint'}),
  ]);
  const tpH=(()=>{const s=tr(c,'tpSwitchHint');return s&&s!=='tpSwitchHint'?s:'';})();
  rt.appendChild(pnl('telemetry',[
    card('telemetry','telemetry','wsGrpTelemetry',[segR(c,'telemetryModule','wsTelModule',AOO_OPS,tV,(n)=>{sCol(tSub,n==='off');syTel(c);},'',0,'',tpH),tSub],1),
    card('context-guard','context-guard','wsGrpContextGuard',[swR(c,'contextGuard','wsContextGuard',cgOn,1,(n)=>sCol(cgS,!n)),cgS]),
  ]));

  const pH=M('div',{class:'prism-picker-block'}),shD=rB(cfg,'showDownloadableContent',true),oZip=()=>{if(!brO(c)?.runHumanErrorAction?.('import-zip',{ctx:c}))c?.switchTab?.('system','modules',{highlightSection:'dlc-offline-import'});},oDlc=()=>Fn(c?.shuttle?.open)?c.shuttle.open({tab:'system',subTab:'modules',fieldId:DLC}):c?.switchTab?.('system','modules',{highlightSection:DLC});
  let eSub=null;
  const drawPk=(dSt)=>{
    kit.clr(pH);const inf=dInf(dSt),rawP=nPk(gC(c).periodicModelPicker),curP=(!inf.usable&&rawP==='keyboard3d')?'standard':rawP;
    const dW=subP(c,'periodicModelPicker',curP==='off',[]),eH=M('div',{class:'dock-slot','data-testid':'prism-ws-dlc-error'});let barEl=null,wakeFn=null;
    const putE=(eo,rty)=>{kit.clr(eH);if(Fn(kit.createHumanErrorCard))eH.appendChild(kit.createHumanErrorCard(c,eo,(id)=>(id==='retry'||id==='retry-uninstall')&&Fn(rty)?rty():id==='import-zip'?oZip():brO(c)?.runHumanErrorAction?.(id,{ctx:c,onRetry:rty}),{onDismiss:()=>kit.clr(eH)}));};
    const syD=async(op)=>{let nx=null;try{const f=await c.callDock('dlc-state',{showDownloadableContent:shD});if(f&&f.ok!==false&&(A(f.packs)||A(f.installed)))nx=f;}catch{}if(!nx){const u=op==='uninstalled',p0={id:DLC,installed:!u,verified:!u,corrupted:false,enabled:!u,sleeping:false,sizeBytes:u?0:(inf.sizeBytes||0)};nx={ok:true,showDownloadableContent:shD,packs:[p0],installed:u?[]:[p0]};}cDlc=nx;cEp=+(c?.state?.dlcEpoch||0);if(c?.state)c.state.dlcState=nx;if(Fn(c.refresh))await c.refresh();else /* CH20_ELIDE_START */if(ct.__prismWsGen===gen)drawPk(cDlc)/* CH20_ELIDE_END */;};
    pH.appendChild(segR(c,'periodicModelPicker','wsPickerMode',[['standard','wsPicker2d'],['keyboard3d','wsPicker3d'],['off','wsOff']],curP,(v)=>{sCol(dW,v==='off');if(eSub)sCol(eSub,rAOO(gC(c),'effortSliderModule','auto')==='off'&&v==='off');},inf.usable?'':'keyboard3d',(val)=>{
      if(val!=='keyboard3d')return false;
      if(!inf.usable){c.toast?.(tr(c,inf.installed?'wsDlcCorruptedHint':'wsPicker3dLockedHint'),inf.installed?'error':'info');sCol(dW,false);if(inf.installed)putE({code:'dlc_integrity_failed'});if(barEl){try{barEl.scrollIntoView?.({behavior:'smooth',block:'nearest'});}catch{}barEl.classList?.add?.('prism-shuttle-pulse');setTimeout(()=>barEl?.classList?.remove?.('prism-shuttle-pulse'),1800);}return true;}
      if((inf.sleeping||!inf.enabled)&&Fn(c?.callDock)){void wakeFn?.();return true;}return false;
    },'',tr(c,'modDescPeriodic')));
    const stby=inf.usable&&!inf.sleeping&&!inf.enabled&&curP!=='keyboard3d';
    if(inf.installed||shD||rawP==='keyboard3d'){
      const acts=M('div',{class:'dock-btn-row'}),bar=barEl=M('div',{class:'prism-dlc-bar'+(inf.corrupted?' is-corrupted':(inf.sleeping?' is-sleeping':'')),'data-prism-dlc':DLC,'data-dlc-sleeping':inf.sleeping?'1':'0','data-dlc-corrupted':inf.corrupted?'1':'0'},[M('span',{class:'prism-dlc-status',text:tr(c,inf.corrupted?'wsDlcCorrupted':(inf.installed?(inf.sleeping?'wsDlcSleeping':(stby?'dlcStateInactive':'wsDlcYes')):'wsDlcNo'))}),acts]);
      wakeFn=async(wb)=>{if(!Fn(c?.callDock))return;if(wb)wb.disabled=true;kit.clr(eH);const f=(er)=>{if(wb)wb.disabled=false;putE(er,()=>wakeFn(wb));sE(c,er);};try{const r=await c.callDock('dlc-set-enabled',{id:DLC,packId:DLC,enabled:true});if(r&&r.ok!==false){if(!r.config||r.config.periodicModelPicker!=='keyboard3d')pt(c,{periodicModelPicker:'keyboard3d'});await syD('woken');}else f(r||{code:'unknown_error'});}catch(er){f(er||{code:'bridge_offline'});}};
      const mkA=(cls,lbl,act,fn)=>{const b=M('button',{type:'button',class:cls,text:lbl,'data-prism-action':act,on:{click:(e)=>{e?.stopPropagation?.();fn(b);}}});acts.appendChild(b);return b;};
      if(inf.usable&&inf.sleeping)mkA('prism-btn-accent',tr(c,'wsDlcWake'),'dlc-wake',(b)=>void wakeFn(b));
      else if(stby)mkA('prism-btn-accent',tr(c,'dlcBtnSwitch3d'),'dlc-switch-3d',(b)=>void wakeFn(b));
      const runOp=(b,iL,rpc,pay,un)=>{const go=async()=>{b.disabled=true;b.textContent=tr(c,un?'wsDlcUning':'dlcInstalling');kit.clr(eH);const f=(er)=>{b.disabled=false;b.textContent=iL;putE(er,go);sE(c,er);return false;};try{const r=await c.callDock(rpc,pay);if(r&&r.ok!==false){if(un&&(!r.config||r.config.periodicModelPicker!=='standard'))pt(c,{periodicModelPicker:'standard'});c.toast?.(tr(c,un?'wsDlcUnOk':'wsDlcInOk'),'ok');await syD(un?'uninstalled':'installed');return true;}return f(r||{code:'dlc_download_failed'});}catch(er){return f(er||{code:'dlc_download_failed'});}};return go;};
      if(inf.corrupted){const l=tr(c,'dlcBtnRepair'),b=mkA('prism-btn-accent',l,'dlc-repair',()=>{if(Fn(c?.callDock)&&!b.disabled)void go();}),go=runOp(b,l,'dlc-install',{id:DLC,packId:DLC,repair:true,forceRemote:true},0);}
      if(inf.installed||shD){
        const l=tr(c,inf.corrupted?'dlcBtnForceUninst':(inf.installed?'wsDlcUninstall':'wsDlcInstall'));
        const b=mkA(inf.installed?'prism-btn-ghost':'prism-btn-accent',l,inf.installed?'dlc-uninstall':'dlc-install',()=>{if(!Fn(c?.callDock)||b.disabled)return;if(inf.installed&&Fn(c?.openModal)){const sz=brO(c)?.formatBytes?.(inf.sizeBytes)||'';c.openModal({title:`${tr(c,'dlcUninstallTitle')}: ${tr(c,'dlcPeriodic3dName')}`,body:tr(c,'dlcUninstallDesc'),confirmText:sz?tr(c,'dlcUninstallBtn',{size:sz}):tr(c,inf.corrupted?'dlcBtnForceUninst':'dock.sys.uninstall'),cancelText:tr(c,'confirmCancel'),danger:true,onConfirm:go});return;}void go();});
        const go=runOp(b,l,inf.installed?'dlc-uninstall':'dlc-install',{id:DLC,packId:DLC},inf.installed);
      }else mkA('prism-btn-ghost',tr(c,'sysDlcImportZip'),'dlc-open-import',oZip);
      mkA('prism-btn-ghost',tr(c,'wsDlcManage3d'),'dlc-manage',oDlc);
      (dW._inner||dW).appendChild(bar);(dW._inner||dW).appendChild(eH);
    }else{
      const bar=barEl=M('div',{class:'prism-dlc-bar','data-prism-dlc':DLC},[M('span',{class:'prism-dlc-status',text:tr(c,'wsDlcNo')}),M('div',{class:'dock-btn-row'},[M('button',{type:'button',class:'prism-btn-ghost',text:tr(c,'wsDlcManage3d'),'data-prism-action':'dlc-manage',on:{click:(e)=>{e?.stopPropagation?.();oDlc();}}})])]);
      (dW._inner||dW).appendChild(bar);(dW._inner||dW).appendChild(eH);
    }
    pH.appendChild(dW);
  };
  const ep=+(c?.state?.dlcEpoch||0);if(cEp!==ep){cDlc=null;pDlc=null;cEp=ep;}if(c?.state?.dlcState){cDlc=c.state.dlcState;cEp=ep;}
  drawPk(c?.state?.dlcState||cDlc);
  if(!c?.state?.dlcState&&Fn(c?.callDock)){const rE=ep;if(!pDlc)pDlc=Promise.resolve(c.callDock('dlc-state',{showDownloadableContent:shD})).then((r)=>cEp!==rE?null:(r&&r.ok!==false?(cDlc=r):null),()=>null).finally(()=>{if(cEp===rE)pDlc=null;});pDlc.then((r)=>{if(r&&cEp===rE&&ct.__prismWsGen===gen)drawPk(r);});}
  const eV=rAOO(cfg,'effortSliderModule','auto');
  eSub=subP(c,'effortSliderModule',eV==='off'&&nPk(cfg.periodicModelPicker)==='off',[swR(c,'effortMemory','wsEffortMemory',rOO(cfg,'effortMemory','on')==='on',1)]);
  const sbOv=cfg.motionLevel==='off'?tr(c,'ovMotion'):(cfg.performanceMode==='performance'||cfg.performanceMode==='eco'?tr(c,'ovPerf'):'');
  const cOn=rB(cfg,'composerRestyle',true),phR=segR(c,'placeholderStyle','wsPlaceholderStyle',[['studio','wsStudio'],['host','wsHost']],cfg.placeholderStyle==='host'?'host':'studio');sDis(phR,!cOn);
  rt.appendChild(pnl('models',[
    card('composer','models','wsGrpModelInput',[pH,segR(c,'effortSliderModule','wsEffortModule',AOO_OPS,eV,(n)=>sCol(eSub,n==='off'&&nPk(gC(c).periodicModelPicker)==='off'),'',0,'',tr(c,'modDescEffortSlider')),eSub,swR(c,'composerRestyle','wsComposerRestyle',cOn,0,(n)=>sDis(phR,!n)),phR,swR(c,'smoothCaret','wsSmoothCaret',rB(cfg,'smoothCaret',true),0),swR(c,'composerDrafts','wsComposerDrafts',rOO(cfg,'composerDrafts','off')==='on',1,0,0,tr(c,'wsComposerDraftsDesc')),rSl(c,'models-ext')]),
    card('interact','interact','wsGrpInteract',[segR(c,'scrollBottomMotion','wsScrollMotion',[['smooth','wsSmooth'],['instant','wsInstant']],cfg.scrollBottomMotion==='instant'?'instant':'smooth',0,'',0,sbOv),swR(c,'contextMenu','wsContextMenu',rB(cfg,'contextMenu',true),0),swR(c,'inlineDiff','wsInlineDiff',rOO(cfg,'inlineDiff','on')==='on',1,0,0,tr(c,'wsInlineDiffDesc')),swR(c,'strictInputFocus','wsStrictInputFocus',rOO(cfg,'strictInputFocus','on')==='on',1,0,0,tr(c,'wsStrictInputFocusDesc'))]),
  ]));

  const sbOn=rB(cfg,'sidebarRestyle',true),prOn=rOO(cfg,'projectPartitions','off')==='on',omOn=rOO(cfg,'omniModule','on')==='on',stOn=rOO(cfg,'sidebarStudio','off')==='on';
  const sbS=subP(c,'sidebarRestyle',!sbOn,[swR(c,'sidebarCompact','wsSidebarCompact',rB(cfg,'sidebarCompact',false),0)]),nfR=swR(c,'sidebarNavFold','wsSidebarNavFold',rOO(cfg,'sidebarNavFold','off')==='on',1),prS=subP(c,'projectPartitions',!prOn,[rSl(c,'partitions-ext')]),omS=subP(c,'omniModule',!omOn,[segR(c,'linkTarget','wsLinkTarget',[['builtin','wsSidePane'],['external','wsExternal']],cfg.linkTarget==='external'?'external':'builtin')]),stS=subP(c,'sidebarStudio',!stOn,[rSl(c,'sidebar-studio-ext')]);sDis(nfR,!sbOn);
  rt.appendChild(pnl('sidebar',[card('sidebar','sidebar','wsGrpSidebar',[swR(c,'sidebarRestyle','wsSidebarRestyle',sbOn,0,(n)=>{sCol(sbS,!n);sDis(nfR,!n);}),sbS,nfR,swR(c,'projectPartitions','wsProjectPartitions',prOn,1,(n)=>sCol(prS,!n),0,tr(c,'modDescProjectPartitions')),prS,swR(c,'omniModule','wsOmniModule',omOn,1,(n)=>sCol(omS,!n),0,tr(c,'modDescOmni')+(tpH?' · '+tpH:'')),omS,swR(c,'sidebarStudio','wsSidebarStudio',stOn,1,(n)=>sCol(stS,!n),0,tr(c,'modDescSidebar')),stS,swR(c,'sidePanelVerticalTabs','wsSidePanelVtabs',rOO(cfg,'sidePanelVerticalTabs','off')==='on',1,0,0,tr(c,'wsSidePanelVtabsDesc')),rSl(c,'sidebar-ext')])]));

  apSub(curSub);c?.renderSlots?.(rt,'workspace');ct.appendChild(rt);
}
const XKW={periodicModelPicker:['wsPicker2d','wsPicker3d','modDescPeriodic'],effortSliderModule:['modDescEffortSlider'],projectPartitions:['modDescProjectPartitions'],omniModule:['modDescOmni'],sidebarStudio:['modDescSidebar'],sidePanelVerticalTabs:['wsSidePanelVtabsDesc'],composerDrafts:['wsComposerDraftsDesc'],telemetryModule:['modDescTelemetry'],contextGuard:['modDescContextGuard'],inlineDiff:['wsInlineDiffDesc'],strictInputFocus:['wsStrictInputFocusDesc']};
function getWorkspaceSearchItems(c){
  const cfg=gC(c),tOff=rAOO(cfg,'telemetryModule','auto')==='off',off={telemetryQuotaMode:tOff,telemetryVialMode:tOff,telemetrySpeedCard:tOff,telemetryMetrics:tOff,telemetryCardOrder:tOff,compactThreshold:rOO(cfg,'contextGuard','off')==='off',effortMemory:rAOO(cfg,'effortSliderModule','auto')==='off'&&nPk(cfg.periodicModelPicker)==='off',placeholderStyle:!rB(cfg,'composerRestyle',true),sidebarCompact:!rB(cfg,'sidebarRestyle',true),sidebarNavFold:!rB(cfg,'sidebarRestyle',true),linkTarget:rOO(cfg,'omniModule','on')==='off'};
  return META.map(([k,tk,sub,grp,kw])=>({id:`workspace:${k}`,tab:'workspace',subTab:sub,subtab:sub,fieldId:k,key:k,group:grp,sectionId:grp,section:grp,sectionLabel:tr(c,STK[sub]),title:tr(c,tk),label:tr(c,tk),description:XKW[k]?tr(c,XKW[k][XKW[k].length-1]):'',folded:false,disabled:B(off[k]),selector:`[data-prism-key="${k}"]`,keywords:[...kw.split(' '),k,sub,tr(c,STK[sub]),...(XKW[k]||[]).map((x)=>tr(c,x))]}));
}
return{render:renderWorkspace,getSearchItems:getWorkspaceSearchItems};
});
