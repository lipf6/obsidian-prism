// Obsidian Prism Dock -- AI Tab
(function(G){'use strict';if(!G)return;
const Fn=(x)=>typeof x==='function',S=String;let lPs=[];
const gB=(x)=>x?.bridges||G.__agPrismDockBridges||null,gK=(x)=>x?.uiKit||G.__agPrismDockUiKit||null,gSp=(x)=>x?.specimen||G.__agPrismDockSpecimen||null;
const tx=(x,k,v)=>gB(x)?.tx?.(x,k,v)??/* CH20_ELIDE_START */k/* CH20_ELIDE_END */,add=(p,ls)=>{for(const c of ls)if(c)p.appendChild(c);return p;};
const gCfg=(x)=>gB(x)?.gCfg?gB(x).gCfg(x):/* CH20_ELIDE_START */(x?.state?.cfg||x?.state?.config||x?.cfg||x?.config||{})/* CH20_ELIDE_END */;
const setCfg=(x,k,v,o)=>gB(x)?.setCfg?gB(x).setCfg(x,k,v,o):/* CH20_ELIDE_START */Promise.resolve(x?.patchConfig?x.patchConfig({[k]:v},o||{rerender:false}):{ok:true})/* CH20_ELIDE_END */;
const callD=(x,a,p)=>gB(x).callD(x,a,p),sErr=(x,e,o)=>Fn(x?.showHumanError)?x.showHumanError(e,o):gB(x)?.showHumanError?.(e,{ctx:x,...o});
const pMod=()=>G.__agPrismDockAiProfiles||/* CH20_ELIDE_START */(()=>{try{return typeof require==='function'?require('./dock-tab-ai-profiles.js'):null;}catch{return null;}})()/* CH20_ELIDE_END */;
const setSw=(b,ck)=>{b.setAttribute('aria-checked',ck?'true':'false');b.classList?.toggle?.('is-on',ck);};
const isMig=(...os)=>os.some((o)=>o?.status==='migrated_to_appearance'||o?.targetTab==='Appearance');
const defB=()=>({thought:{mode:'off',profileId:'',modelOverride:''},suggester:{enabled:false,profileId:'',modelOverride:''},promptEnhancer:{enabled:false,profileId:'',modelOverride:''}});
const nxOv=(bd0,dd,pid)=>dd.modelOverride!==void 0?dd.modelOverride:(dd.profileId!==void 0&&pid!==(bd0?.profileId||'')?'':(bd0?.modelOverride||''));

function render(ct,x){
  const K=gK(x),d=x?.doc||ct?.ownerDocument||(typeof document!=='undefined'?document:null);if(!ct||!d||!K)return;
  const seq=(Number(ct.__agDockAiSeq)||0)+1;ct.__agDockAiSeq=seq;
  const stale=()=>ct.__agDockAiSeq!==seq,B=gB(x),t=(k,v)=>B?.tx?.(x,k,v)??k,ux=x?.doc?x:{...x,doc:d};
  const E=K.el?K.el(d):/* CH20_ELIDE_START */((tg,cl,s,at,ks)=>{const aS=Array.isArray(s),aA=Array.isArray(at);return K.mk(d,tg,{...(cl?{class:cl}:0),...(!aS&&s!=null&&s!==''?{text:s}:0),...(aS||aA?0:at)},aS?s:(aA?at:ks));})/* CH20_ELIDE_END */,cln=(n)=>K.clr(n);
  const seg=(k,tk,lc,os,v,fn)=>K.seg?K.seg(ux,t,k,tk,lc,os,v,fn):/* CH20_ELIDE_START */K.segmentRow(ux,{key:k,reset:false,title:t(tk),value:v,options:os.split(' ').map((p)=>{const[a,b]=p.split(':');return[a,t(b)];}),rowClass:'dock-row',labelWrapClass:'dock-row-info',labelClass:lc,segClass:'dock-segment',btnClass:'dock-seg-btn',role:'radiogroup',itemRole:'radio',settingAttr:k,skipSame:1,onChange:fn})/* CH20_ELIDE_END */;
  const swR=(rc,tk,ck,act,fn)=>K.sw?K.sw(ux,t,rc,tk,ck,act,fn):/* CH20_ELIDE_START */(()=>{const r=K.toggleRow(ux,{reset:false,title:t(tk),checked:ck,rowClass:rc,labelWrapClass:'dock-row-info',labelClass:'dock-row-title',switchClass:'dock-switch',onChange:fn});r.querySelector?.('[role="switch"]')?.setAttribute?.('data-dock-action',act);return r;})()/* CH20_ELIDE_END */;
  cln(ct);
  const bBody=E('div','dock-card-body',[E('p','dock-muted',t('dock.ai.probing'))]);
  const bCard=E('section','dock-card','',{'data-dock-group':'host-thinking-bridge','data-dock-section':'host-thinking-bridge'},[E('h3','dock-card-title',t('dock.ai.hostBridgeTitle')),bBody]);
  const pCard=E('section','dock-card','',{'data-dock-group':'llm-profiles','data-dock-section':'ai-profiles-section',id:'ai-profiles-section'});
  const fBody=E('div','dock-card-body'),fCard=E('section','dock-card','',{'data-dock-group':'ai-features','data-dock-section':'ai-bindings-section',id:'ai-bindings-section'},[E('h3','dock-card-title',t('dock.ai.featuresTitle')),fBody]);
  const prxRow=E('div','dock-shortcut-row','',{'data-dock-section':'ai-proxy-shortcut','data-field-id':'open-network-proxy'},[E('span','dock-muted',t('dock.sys.proxyTitle')),E('button','dock-btn dock-btn-sm',t('aiOpenProxyBtn'),{type:'button','data-dock-action':'open-network-proxy','data-testid':'prism-ai-open-proxy',onClick:()=>{Fn(x?.shuttle?.open)?x.shuttle.open({tab:'system',subTab:'general',fieldId:'sys-proxy-section'}):x?.switchTab?.('system','general');}})]);
  const clrB=E('button','dock-btn dock-btn-sm dock-btn-danger',t('aiClearKeysBtn'),{type:'button','data-dock-action':'clear-all-api-keys','data-field-id':'clear-all-api-keys'});
  const disB=E('button','dock-btn dock-btn-quiet',t('dock.ai.disableTab'),{type:'button','data-dock-action':'disable-ai-module',onClick:()=>{const fn=x?.disableModuleWithUndo||B?.disableModuleWithUndo;if(Fn(fn))void fn({ctx:x,moduleId:'ai',moduleLabel:t('tabAi'),fallbackTab:'appearance'});}});
  const spAi=gSp(x);
  const aiStatus=spAi?.renderSwissStatusHeader?spAi.renderSwissStatusHeader(x,{text:`AI \u00b7 ${t('swStatAiIdle','Needs Setup')}`,meta:'',active:false,testId:'prism-ai-status-bar'}):null;
  const syncAiStatus=()=>{
    if(!aiStatus?.updateStatus)return;
    const av=st.profiles.filter((p)=>p&&p.enabled!==false);
    const bTh=st.bindings?.thought||{},bp=av.find((p)=>p.id===bTh.profileId)||av[0];
    const mdl=S(bTh.modelOverride||bp?.defaultModel||bp?.name||'').trim();
    const ok=Boolean(bp);
    aiStatus.updateStatus({active:ok,text:ok?`${mdl||'AI'} \u00b7 ${t('swStatAiReady','Ready')}`:`AI \u00b7 ${t('swStatAiIdle','Needs Setup')}`,meta:thCache.loaded||sgPrefs.loaded?t('aiSugCache',{count:sgPrefs.cacheCount}):''});
  };
  ct.appendChild(E('div','dock-tab-panel dock-tab-ai','',{'data-dock-tab':'ai'},[aiStatus,bCard,pCard,fCard,prxRow,E('div','dock-footer-quiet','',{'data-dock-group':'ai-footer','data-dock-section':'ai-footer'},[E('span','dock-muted',t('dock.ai.footerHint')),E('div','dock-footer-actions',[clrB,disB])])].filter(Boolean)));

  const st={profiles:[],bindings:defB()};
  let deg={thought:0,suggester:0,promptEnhancer:0},llmErr=null,mutSeq=0,loadSeq=0;
  const thPrefs={translateToolSummaries:false,translateTitles:false,stylePreset:'technical',customPrompt:'',loaded:false};
  const thCache={local:0,disk:0,diskBytes:0,loaded:false};
  const sgPrefs={ttlMinutes:15,cacheCount:0,loaded:false};
  const pePrefs={defaultPreset:'concise',includeRecentContext:true,recentContextCount:3,loaded:false};
  let thDiag=null,thDiagBusy=false,promptDirty=false;
  const readLocalThoughtCache=()=>{
    const w=x?.win||G,api=w?.__agPrismThought||G.__agPrismThought;
    if(Fn(api?.getLocalCacheStats)){const s=api.getLocalCacheStats();return Number(s?.memEntries??s?.storageEntries)||0;}
    try{
      let n=0;
      for(const k of['ag_prism_thought_zh_cache_v1','ag_prism_short_tr_cache_v1']){
        const raw=w?.localStorage?.getItem?.(k);if(!raw)continue;
        const p=JSON.parse(raw);
        if(Array.isArray(p))n+=p.length;
        else if(p&&typeof p==='object'){const e=Array.isArray(p.entries)?p.entries:Object.keys(p.entries||p);n+=e.length;}
      }
      return n;
    }catch{return 0;}
  };
  const clearLocalThoughtCache=()=>{
    const w=x?.win||G;
    try{(w?.__agPrismThought||G.__agPrismThought)?.clearLocalCache?.();}catch{}
    try{w?.localStorage?.removeItem?.('ag_prism_thought_zh_cache_v1');w?.localStorage?.removeItem?.('ag_prism_short_tr_cache_v1');}catch{}
  };
  const fmtThCache=()=>{
    const loc=readLocalThoughtCache();thCache.local=loc;
    const total=Math.max(loc,thCache.disk),sz=thCache.diskBytes>0?` · ${(thCache.diskBytes/1024).toFixed(1)} KB`:'';
    return t('aiCacheBadge',{total,local:loc,disk:thCache.disk,size:sz});
  };
  let thCacheEl=null,thDiagEl=null,sgCacheEl=null,thToolSw=null,thTitleSw=null,thPromptTa=null,sgTtlSel=null,pePresetSeg=null,peCtxSw=null,peMutSeq=0;
  const syncPeDom=()=>{
    if(pePresetSeg)for(const b of Array.from(pePresetSeg.querySelectorAll?.('.seg-btn')||[])){const on=b.getAttribute?.('data-value')===pePrefs.defaultPreset;b.classList?.toggle?.('is-active',on);b.setAttribute?.('aria-pressed',on?'true':'false');on?b.setAttribute?.('data-active','1'):b.removeAttribute?.('data-active');}
    if(peCtxSw)setSw(peCtxSw,pePrefs.includeRecentContext);
  };
  const savePePrefs=(patch)=>{
    const prev={...pePrefs},mySeq=++peMutSeq;
    Object.assign(pePrefs,patch);
    const rollback=(err)=>{if(stale()||peMutSeq!==mySeq)return;Object.assign(pePrefs,prev);syncPeDom();sErr(x,err||{code:'bridge_offline'});};
    return callD(x,'prompt-enhancer-prefs-save',patch).then((r)=>{
      if(stale()||peMutSeq!==mySeq)return r;
      if(r&&r.ok!==false){
        if(r.defaultPreset)pePrefs.defaultPreset=r.defaultPreset;
        if(typeof r.includeRecentContext==='boolean')pePrefs.includeRecentContext=r.includeRecentContext;
        if(typeof r.recentContextCount==='number')pePrefs.recentContextCount=r.recentContextCount;
        syncPeDom();
        try{(x?.win||G).__agPrismPromptEnhancer?.sync?.();}catch{}
        x?.toast?.(t('statusSaved'),'ok');
      }else if(r&&r.ok===false)rollback(r);
      return r;
    },(e)=>{rollback(e);});
  };
  const syncLiveThought=(patch)=>{
    const w=x?.win||G,api=w?.__agPrismThought||G.__agPrismThought;
    try{if(patch.translateToolSummaries!==void 0)api?.setTranslateToolSummaries?.(patch.translateToolSummaries,{persistDaemon:false});}catch{}
    try{if(patch.translateTitles!==void 0)api?.setTranslateTitles?.(patch.translateTitles,{persistDaemon:false});}catch{}
    try{if(patch.stylePreset!==void 0||patch.customPrompt!==void 0)api?.reloadConfig?.();}catch{}
  };
  const paintDiag=()=>{
    if(!thDiagEl)return;cln(thDiagEl);
    if(!thDiag){thDiagEl.hidden=true;return;}
    thDiagEl.hidden=false;
    const okConn=thDiag.mode==='off'?null:Boolean(thDiag.connectivity?.ok&&thDiag.profileReady!==false);
    const ms=Number(thDiag.connectivity?.latencyMs)||0;
    const head=thDiag.mode==='off'?t('aiDiagOff'):(okConn?t('aiDiagHealthy',{ms}):t('aiDiagIssue'));
    const why=[thDiag.mode?`mode=${thDiag.mode}`:'',thDiag.effectiveProxy?`proxy=${thDiag.effectiveProxy}`:'',thDiag.connectivity?.error||''].filter(Boolean).join(' · ');
    const act=Array.isArray(thDiag.suggestions)?thDiag.suggestions.join(', '):'';
    thDiagEl.appendChild(E('div','dock-notice-soft','',{'data-testid':'prism-ai-diagnose-result',role:'status'},[
      E('div','dock-row-title',head),
      why?E('div','dock-muted',why):0,
      act&&act!=='all_healthy'?E('div','dock-muted',act):0,
    ]));
  };
  const saveThPrefs=(patch,rerenderAfter)=>{
    Object.assign(thPrefs,patch);syncLiveThought(patch);
    return callD(x,'thought-prefs-save',patch).then((r)=>{
      if(stale())return r;
      if(r&&r.ok!==false){
        if(r.translateToolSummaries!==void 0)thPrefs.translateToolSummaries=Boolean(r.translateToolSummaries);
        if(r.translateTitles!==void 0)thPrefs.translateTitles=Boolean(r.translateTitles);
        if(r.stylePreset)thPrefs.stylePreset=r.stylePreset;
        if(typeof r.customPrompt==='string'&&!promptDirty)thPrefs.customPrompt=r.customPrompt;
        if(rerenderAfter)rFeat();
      }else if(r&&r.ok===false)sErr(x,r);
      return r;
    },(e)=>{if(!stale())sErr(x,e||{code:'bridge_offline'});});
  };
  const applySt=(s)=>{if(!s||typeof s!=='object')return;if(Array.isArray(s.profiles)){st.profiles=s.profiles;lPs=s.profiles.slice();}if(s.bindings&&typeof s.bindings==='object'){const db=defB();for(const k of Object.keys(db))db[k]={...db[k],...s.bindings[k]};st.bindings=db;}clrB.hidden=!st.profiles.some((p)=>p.hasApiKey||p.apiKey);};
  const avail=()=>st.profiles.filter((p)=>p&&p.enabled!==false),hasEd=()=>pCard.querySelector?.('[data-testid="prism-ai-profile-editor"]');
  const rBF=(cls,tid,hk,bk,act,btid)=>{
    cln(bBody);const ob=E('button',btid?'dock-btn dock-btn-sm':'dock-btn',t(bk),{type:'button','data-dock-action':act,...(btid?{'data-testid':btid}:0),onClick:()=>{ob.disabled=true;const dn=(r)=>{ob.disabled=false;if(r&&r.navigated===false&&r.openedSettings===true)x?.toast?.(t('dock.ai.bridgeFallbackToast'),'info');else if(!r?.ok)sErr(x,r||{code:'host_bridge_unavailable'});};callD(x,act,{}).then(dn,dn);}});
    bBody.appendChild(E('div',cls,'',tid?{'data-testid':tid}:0,[E('div','dock-row-info',[E('div','dock-row-title',t('dock.ai.showThinking')),E('div','dock-muted',t(hk))]),ob]));
  };
  const rBMig=()=>rBF('dock-notice-soft dock-bridge-migrated','prism-ai-thinking-migrated','aiThinkingMigrated','aiOpenNativeAppear','host-bridge-open-appearance','prism-ai-open-native-appearance');
  const rBFb=()=>rBF('dock-row dock-bridge-fallback','','dock.ai.bridgeFallbackHint','dock.ai.openNativeSettings','host-bridge-open-settings','');
  const rBProbe=(r)=>{
    if(stale())return;const s=(r?.probe?.entries||[]).find((e)=>e?.id==='showThinking');
    if(isMig(r,s))return rBMig();
    if(!r||r.ok===false||r.fallbackToNative||!s||!s.found||s.status!=='READY'||s.fallbackToNative)return rBFb();
    cln(bBody);
    bBody.appendChild(swR('dock-row dock-bridge-ready','dock.ai.showThinking',Boolean(s.checked),'host-bridge-toggle-thinking',(nv,b)=>{b.disabled=true;callD(x,'host-bridge-toggle-thinking',{nextVal:nv}).then((r0)=>{if(stale())return;b.disabled=false;if(isMig(r0))return rBMig();if(r0?.ok&&!r0.fallbackToNative)setSw(b,Boolean(r0.checked));else{x?.toast?.(t('dock.ai.bridgeFallbackToast'),'warn');rBFb();}},()=>{if(!stale()){b.disabled=false;rBFb();}});}));
  };
  const openBind=(fk)=>{
    const onS=(r)=>{
      mutSeq++;if(r?.state)applySt(r.state);const sid=r?.profile?.id;
      if(!fk||!sid){rAll(true);return null;}
      const bp={},prevTh=st.bindings.thought.mode==='llm'?'ai':(st.bindings.thought.mode||'off'),prevPe=gCfg(x).promptEnhancer==='on'||gCfg(x).promptEnhancer===true?'on':'off';
      if(fk==='thought'){bp.thought={mode:'llm',profileId:sid};setCfg(x,'thoughtTranslate','ai');}else{bp[fk]={enabled:true,profileId:sid};if(fk==='promptEnhancer')setCfg(x,'promptEnhancer','on');}
      deg[fk]=0;const fail=(e)=>{if(fk==='thought')setCfg(x,'thoughtTranslate',prevTh);if(fk==='promptEnhancer')setCfg(x,'promptEnhancer',prevPe);rAll(true);sErr(x,e||{code:'config_write_failed'});return{toastHandled:true};};
      return callD(x,'llm-save-bindings',{bindings:bp}).then((br)=>{if(!br||br.ok===false)return fail(br);if(br.state)applySt(br.state);rAll(true);x?.toast?.(t('dock.ai.profileSavedBound'),'ok');return{toastHandled:true};},(e)=>fail(e||{code:'bridge_offline'}));
    };
    if(Fn(pCard.__agOpenInlineEditor))return pCard.__agOpenInlineEditor(null,onS);
    pMod()?.openProfileModal?.(x,null,onS,{container:ct});
  };
  const focusPick=(fk)=>{if(!avail().length)return openBind(fk);try{pCard.scrollIntoView?.({behavior:'smooth',block:'nearest'});}catch{}pCard.classList?.add?.('prism-shuttle-pulse');setTimeout(()=>pCard.classList?.remove?.('prism-shuttle-pulse'),1800);};
  const onMut=(op,p,r)=>{
    mutSeq++;applySt(r?.state||r);const fb=r?.fallbackSummary||{},rIds=Object.values(fb.rebound||{}).filter(Boolean),dg=fb.degraded||{},dKs=Object.keys(dg);
    if(dg.thought==='machine'){setCfg(x,'thoughtTranslate','machine');deg.thought=1;}if(dg.suggester)deg.suggester=1;if(dg.promptEnhancer)deg.promptEnhancer=1;
    rAll(true);if(op==='enable')return void x?.toast?.(t('statusSaved'),'ok');
    const nm=p?.name||p?.id||'',msg=rIds.length?t(op==='disable'?'aiDisabledRebound':'aiDeletedRebound',{name:nm,next:st.profiles.find((z)=>z.id===rIds[0])?.name||rIds[0]}):dKs.length?t(op==='disable'?'aiDisabledDegraded':'aiDeletedDegraded',{name:nm}):t('aiDeletedPlain',{name:nm});
    const acts=r?.undoToken?[{label:t('toastUndo'),primary:true,onClick:async()=>{mutSeq++;const u=await callD(x,'llm-undo-delete',{undoToken:r.undoToken});if(stale())return;if(u&&u.ok!==false){deg={thought:0,suggester:0,promptEnhancer:0};applySt(u.state||u);if(st.bindings.thought.mode==='llm')setCfg(x,'thoughtTranslate','ai');if(st.bindings.promptEnhancer?.enabled)setCfg(x,'promptEnhancer','on');rAll(true);x?.toast?.(t('aiRestoredProfile'),'ok');}else if(u?.code==='undo_expired')x?.toast?.(t('aiUndoExpired'),'warn');else sErr(x,u||{code:'unknown_error'});}}]:[];
    x?.toast?.(msg,{durationMs:6000,tone:dKs.length?'warn':'info',actions:acts});
  };
  const svBind=(bp)=>{mutSeq++;return callD(x,'llm-save-bindings',{bindings:bp}).then((r)=>{if(stale())return r;if(r?.ok){for(const k of Object.keys(bp||{})){deg[k]=0;if(!r.state&&st.bindings[k])st.bindings[k]={...st.bindings[k],...bp[k]};}if(r.state)applySt(r.state);rFeat();}else if(r&&!r.ok)sErr(x,r);return r;},(e)=>{if(!stale())sErr(x,e||{code:'bridge_offline'});});};
  const opt=(v,l,s)=>K.mk(d,'option',{text:l,value:v,attrs:{value:v},...(s?{selected:true}:0)});
  const bBind=(fk,bd,onC)=>{
    const w=E('div','dock-binding-box','',{'data-dock-binding-box':fk}),av=avail();
    if(bd?.status==='PAUSED_NEEDS_PROFILE'||(deg[fk]&&!bd?.profileId))w.appendChild(E('div','dock-empty-inline dock-paused-banner','',{'data-paused-feature':fk},[E('span','micro-badge is-warn',t('aiPausedNeedProfile')),E('button','dock-btn dock-btn-primary dock-btn-sm',t('aiChooseProfileCta'),{type:'button','data-dock-action':'choose-profile-cta','data-feature':fk,onClick:()=>focusPick(fk)})]));
    if(!av.length){if(!w.firstChild)w.appendChild(E('div','dock-empty-inline',[E('span','dock-muted',t('dock.ai.zeroProfileHint')),E('button','dock-btn dock-btn-primary dock-btn-sm',t('dock.ai.createFirstProfile'),{type:'button','data-dock-action':'llm-create-first-profile','data-feature':fk,onClick:()=>openBind(fk)})]));return w;}
    const sel=E('select','prism-select dock-input','',{'data-binding-feature':fk,onChange:()=>onC({profileId:sel.value})},[opt('',t('dock.ai.selectProfile'),0),...av.map((p)=>opt(p.id,p.name+(p.defaultModel?` (${p.defaultModel})`:''),bd.profileId===p.id))]);
    sel.value=av.some((p)=>p.id===bd.profileId)?bd.profileId:'';
    const bp=av.find((p)=>p.id===bd.profileId),ovM=S(bd.modelOverride||'').trim(),efM=S(ovM||bp?.defaultModel||'').trim();
    const efR=bp&&efM?E('div','dock-row dock-effective-model','',{'data-testid':'prism-ai-effective-model-'+fk},[E('span','dock-muted',t('aiEffectiveModel')),E('span','dock-badge-subtle dock-mono',ovM?`${efM} (${t('dock.ai.modelOverrideFold')})`:efM)]):0;
    const ov=E('input','dock-input','',{type:'text','data-model-override':fk,placeholder:t('dock.ai.modelOverridePh'),value:bd.modelOverride||'',onChange:()=>onC({modelOverride:S(ov.value||'').trim()})});
    return add(w,[E('div','dock-row is-stacked',[E('span','dock-row-label',t('dock.ai.boundProfile')),sel]),efR,E('details','dock-fold',[E('summary','dock-fold-summary',t('dock.ai.modelOverrideFold')),E('div','dock-fold-body',[ov])])]);
  };
  const togBlk=(fk,tk,act,extra)=>{
    const bd=st.bindings[fk]||{enabled:false,profileId:'',modelOverride:''};
    return E('div','dock-subblock','',{'data-dock-feature':fk},[swR('dock-row',tk,Boolean(bd.enabled)&&bd.status!=='PAUSED_NEEDS_PROFILE',act,(on,b)=>{const av=avail();if(on&&!av.length){setSw(b,false);return openBind(fk);}const pid=bd.profileId||av[0]?.id||'';svBind({[fk]:{enabled:on&&!!pid,profileId:pid,...(pid!==(bd.profileId||'')?{modelOverride:''}:0)}});}),bBind(fk,bd,(dd)=>{const pid=dd.profileId!==void 0?dd.profileId:bd.profileId;svBind({[fk]:{enabled:pid?Boolean(bd.enabled||bd.status==='PAUSED_NEEDS_PROFILE'):false,profileId:pid,modelOverride:nxOv(bd,dd,pid)}});}),...(extra||[])]);
  };
  const rFeat=()=>{
    cln(fBody);thCacheEl=thDiagEl=sgCacheEl=thToolSw=thTitleSw=thPromptTa=sgTtlSel=pePresetSeg=peCtxSw=null;
    const cfg=gCfg(x),av=avail(),bTh=st.bindings.thought||{},bAi=bTh.mode==='llm'&&!!bTh.profileId,m=(cfg.thoughtTranslate==='off'||cfg.thoughtTranslate==='machine'||cfg.thoughtTranslate==='ai')?cfg.thoughtTranslate:(bAi?'ai':(bTh.mode==='llm'?'ai':bTh.mode)||'off');
    const svT=(o)=>{st.bindings.thought={...st.bindings.thought,...o};svBind({thought:o});};
    const mkPrefSw=(key,tk,dk,tid,checked,onCh)=>{
      const row=K.toggleRow(ux,{reset:false,key,fieldId:key,title:t(tk),desc:t(dk),checked,rowClass:'dock-row',labelWrapClass:'dock-row-info',labelClass:'dock-row-label',switchClass:'dock-switch',testId:tid,onChange:onCh});
      const sw=row.querySelector?.('[role="switch"]');if(sw)sw.setAttribute('data-dock-setting',key);
      return{row,sw};
    };
    const toolObj=m!=='off'?mkPrefSw('translateToolSummaries','aiToolSum','aiToolSumDesc','prism-ai-tool-summaries',thPrefs.translateToolSummaries,(nv)=>void saveThPrefs({translateToolSummaries:nv})):null;
    const titleObj=m!=='off'?mkPrefSw('translateTitles','aiTransTitles','aiTransTitlesDesc','prism-ai-translate-titles',thPrefs.translateTitles,(nv)=>void saveThPrefs({translateTitles:nv})):null;
    thToolSw=toolObj?.sw||null;thTitleSw=titleObj?.sw||null;
    let styleBlk=0,promptBlk=0;
    if(m==='ai'){
      styleBlk=K.segmentRow(ux,{key:'stylePreset',fieldId:'stylePreset',reset:false,title:t('aiStylePreset'),value:thPrefs.stylePreset,options:[['technical',t('aiStyleTech')],['concise',t('aiStyleConcise')],['custom',t('ao.custom')]],rowClass:'dock-row',labelWrapClass:'dock-row-info',labelClass:'dock-row-label',segClass:'dock-segment',btnClass:'dock-seg-btn',role:'radiogroup',itemRole:'radio',settingAttr:'stylePreset',skipSame:1,attrs:{'data-testid':'prism-ai-style-preset'},onChange:(v)=>{thPrefs.stylePreset=v;rFeat();void saveThPrefs({stylePreset:v},false);}});
      if(thPrefs.stylePreset==='custom'){
        const ta=thPromptTa=E('textarea','dock-textarea','',{rows:'3','data-dock-field':'customPrompt','data-field-id':'customPrompt','data-testid':'prism-ai-custom-prompt',placeholder:t('aiCustomPromptPh'),value:thPrefs.customPrompt});
        ta.value=thPrefs.customPrompt;
        const svBtn=E('button','dock-btn dock-btn-sm dock-btn-primary',t('dock.common.save'),{type:'button','data-dock-action':'thought-save-prompt','data-testid':'prism-ai-save-prompt'});
        const doSave=()=>{const nextVal=S(ta.value||'').trim().slice(0,2000);promptDirty=false;void saveThPrefs({stylePreset:'custom',customPrompt:nextVal}).then((r)=>{if(r&&r.ok!==false)x?.toast?.(t('statusSaved'),'ok');});};
        ta.addEventListener('input',()=>{promptDirty=true;});
        ta.addEventListener('keydown',(ev)=>{if(!ev?.isComposing&&ev?.keyCode!==229&&(ev?.ctrlKey||ev?.metaKey)&&S(ev?.key||'').toLowerCase()==='s'){ev.preventDefault?.();doSave();}});
        svBtn.addEventListener('click',doSave);
        promptBlk=E('div','dock-row is-stacked','',{'data-field-id':'customPrompt','data-prism-control':'customPrompt'},[ta,E('div','dock-btn-row',[svBtn])]);
      }
    }
    thCacheEl=E('span','dock-muted',fmtThCache(),{'data-testid':'prism-ai-thought-cache-badge'});
    const clrThBtn=E('button','dock-btn dock-btn-sm',t('aiClearCache'),{type:'button','data-dock-action':'thought-clear-cache','data-testid':'prism-ai-clear-thought-cache',onClick:()=>{
      clrThBtn.disabled=true;clearLocalThoughtCache();
      void callD(x,'thought-clear-cache',{}).then((r)=>{
        if(stale())return;clrThBtn.disabled=false;
        thCache.local=0;thCache.disk=0;thCache.diskBytes=0;
        if(thCacheEl)thCacheEl.textContent=fmtThCache();
        if(r&&r.ok===false)sErr(x,r);else x?.toast?.(t('aiCacheCleared'),'ok');
      },(e)=>{if(!stale()){clrThBtn.disabled=false;if(thCacheEl)thCacheEl.textContent=fmtThCache();x?.toast?.(t('aiCacheCleared'),'ok');}});
    }});
    const diagBtn=E('button','dock-btn dock-btn-sm',t(thDiagBusy?'aiDiagnosing':'aiDiagnose'),{type:'button','data-dock-action':'thought-diagnose','data-testid':'prism-ai-diagnose-btn',disabled:thDiagBusy,onClick:()=>{
      if(thDiagBusy)return;thDiagBusy=true;diagBtn.disabled=true;diagBtn.textContent=t('aiDiagnosing');
      void callD(x,'thought-diagnose',{mode:m}).then((r)=>{
        if(stale())return;thDiagBusy=false;diagBtn.disabled=false;diagBtn.textContent=t('aiDiagnose');
        if(r&&r.ok!==false){thDiag=r;paintDiag();}else sErr(x,r||{code:'diagnose_failed'});
      },(e)=>{if(!stale()){thDiagBusy=false;diagBtn.disabled=false;diagBtn.textContent=t('aiDiagnose');sErr(x,e||{code:'bridge_offline'});}});
    }});
    thDiagEl=E('div','dock-slot','',{'data-dock-section':'ai-thought-diagnose',hidden:!thDiag});
    if(thDiag)paintDiag();
    const maintBar=E('div','dock-row is-stacked','',{'data-dock-section':'ai-thought-cache','data-field-id':'thoughtCache'},[thCacheEl,E('div','dock-btn-row',[clrThBtn,diagBtn]),thDiagEl]);
    const ttB=E('div','dock-subblock','',{'data-dock-feature':'thought'},[
      seg('thoughtTranslate','dock.ai.thoughtTranslator','dock-row-title','off:dock.common.off machine:dock.ai.machine ai:dock.ai.aiMode',m,(nx)=>{
        deg.thought=0;if(nx==='ai'&&!avail().length){openBind('thought');return rFeat();}
        setCfg(x,'thoughtTranslate',nx);const pid=st.bindings.thought.profileId||av[0]?.id||'';
        if(nx==='ai'&&pid)svT({mode:'llm',profileId:pid,...(pid!==(st.bindings.thought.profileId||'')?{modelOverride:''}:0)});else if(nx!=='ai')svT({mode:nx});else rFeat();
      }),
      deg.thought&&m==='machine'?E('div','micro-badge is-ok',t('aiThoughtFallbackNote'),{'data-testid':'prism-ai-thought-fallback'}):0,
      toolObj?toolObj.row:0,
      titleObj?titleObj.row:0,
      ...(m==='ai'?[
        seg('thoughtTrigger','dock.ai.thoughtTrigger','dock-row-label','preload:dock.ai.preload expand:dock.ai.expand',cfg.thoughtTrigger||'preload',(v)=>setCfg(x,'thoughtTrigger',v)),
        seg('thoughtView','dock.ai.thoughtView','dock-row-label','immersive:dock.ai.immersive bilingual:dock.ai.bilingual',cfg.thoughtView||'immersive',(v)=>{setCfg(x,'thoughtView',v);const w=x?.win||G,tb=w?.__agPrismThoughtBridge||G.__agPrismThoughtBridge,f=w?.__agPrismThoughtCall;if(Fn(tb?.call))void Promise.resolve(tb.call({action:'save-config',viewMode:v})).catch(()=>{});else if(Fn(f))try{void Promise.resolve(f(JSON.stringify({id:Date.now(),action:'save-config',input:{action:'save-config',viewMode:v}}))).catch(()=>{});}catch{}void saveThPrefs({viewMode:v});}),
        styleBlk,
        promptBlk,
        bBind('thought',bTh,(dd)=>{const pid=dd.profileId!==void 0?dd.profileId:bTh.profileId;svBind({thought:{mode:pid?'llm':'off',profileId:pid,modelOverride:nxOv(bTh,dd,pid)}});}),
      ]:[]),
      maintBar,
    ]);
    const ttlVals=[5,15,30,60];
    const applyTtl=(mins)=>{
      const v=ttlVals.includes(Number(mins))?Number(mins):15;
      sgPrefs.ttlMinutes=v;
      if(sgTtlSel){
        sgTtlSel._val=S(v);
        for(const b of Array.from(sgTtlSel.querySelectorAll?.('.seg-btn')||[])){
          const on=b.getAttribute?.('data-value')===S(v);
          b.classList?.toggle?.('is-active',on);b.setAttribute?.('aria-pressed',on?'true':'false');
        }
      }
      void callD(x,'suggester-prefs-save',{ttlMinutes:v}).then((r)=>{if(!stale()&&r&&r.ok!==false){if(typeof r.cacheCount==='number'){sgPrefs.cacheCount=r.cacheCount;if(sgCacheEl)sgCacheEl.textContent=t('aiSugCache',{count:sgPrefs.cacheCount});}x?.toast?.(t('statusSaved'),'ok');}else if(!stale()&&r&&r.ok===false)sErr(x,r);});
    };
    const curTtl=ttlVals.includes(sgPrefs.ttlMinutes)?sgPrefs.ttlMinutes:15;
    sgTtlSel=E('div','seg-group is-row-4','',{'role':'group','data-dock-setting':'ttlMinutes','data-field-id':'ttlMinutes','data-testid':'prism-ai-suggester-ttl','data-seg-count':'4'},ttlVals.map((v)=>{
      const on=curTtl===v;
      return E('button','seg-btn'+(on?' is-active':''),`${v}m`,{type:'button','data-value':S(v),'aria-pressed':on?'true':'false','data-testid':`prism-ai-suggester-ttl-${v}`,onClick:()=>applyTtl(v)});
    }));
    sgTtlSel._val=S(curTtl);
    try{Object.defineProperty(sgTtlSel,'value',{get:()=>sgTtlSel._val,set:(nv)=>{sgTtlSel._val=S(nv);for(const b of Array.from(sgTtlSel.querySelectorAll?.('.seg-btn')||[])){const on=b.getAttribute?.('data-value')===sgTtlSel._val;b.classList?.toggle?.('is-active',on);b.setAttribute?.('aria-pressed',on?'true':'false');}},configurable:true});}catch{}
    sgTtlSel.addEventListener?.('change',()=>applyTtl(Number(sgTtlSel.value)||15));
    sgCacheEl=E('span','dock-muted',t('aiSugCache',{count:sgPrefs.cacheCount}),{'data-testid':'prism-ai-suggester-cache-badge'});
    const clrSgBtn=E('button','dock-btn dock-btn-sm',t('aiClearCache'),{type:'button','data-dock-action':'suggester-clear-cache','data-testid':'prism-ai-clear-suggester-cache',onClick:()=>{
      clrSgBtn.disabled=true;
      void callD(x,'suggester-clear-cache',{}).then((r)=>{
        if(stale())return;clrSgBtn.disabled=false;
        if(r&&r.ok!==false){sgPrefs.cacheCount=0;if(sgCacheEl)sgCacheEl.textContent=t('aiSugCache',{count:0});x?.toast?.(t('aiCacheCleared'),'ok');}
        else sErr(x,r||{code:'bridge_offline'});
      },(e)=>{if(!stale()){clrSgBtn.disabled=false;sErr(x,e||{code:'bridge_offline'});}});
    }});
    const sgExtras=[
      E('div','dock-row is-stacked','',{'data-field-id':'ttlMinutes','data-prism-control':'ttlMinutes'},[E('span','dock-row-label',t('aiSugTtl')),sgTtlSel]),
      E('div','dock-ai-meta-bar',[sgCacheEl,clrSgBtn]),
    ];
    const cfgPe=cfg.promptEnhancer,bdPe=st.bindings.promptEnhancer||{enabled:false,profileId:'',modelOverride:''};
    const peOn=(cfgPe==='on'||cfgPe===true||(cfgPe==null&&Boolean(bdPe.enabled)))&&bdPe.status!=='PAUSED_NEEDS_PROFILE';
    let peTray=0;
    if(peOn){
      const pePresetRow=K.segmentRow(ux,{
        key:'defaultPreset',fieldId:'defaultPreset',reset:false,title:t('aiPePreset'),value:pePrefs.defaultPreset,
        options:[['concise',t('aiPePresetConcise')],['architecture',t('aiPePresetArch')],['debug',t('aiPePresetDebug')],['elaborate',t('aiPePresetElaborate')]],
        rowClass:'dock-row is-stacked',labelWrapClass:'dock-row-info',labelClass:'dock-row-label',segClass:'seg-group is-row-4',btnClass:'seg-btn',
        testIdPrefix:'prism-ai-pe-preset',attrs:{'data-testid':'prism-ai-pe-preset'},
        onChange:(v)=>{void savePePrefs({defaultPreset:v});},
      });
      pePresetSeg=pePresetRow?.querySelector?.('.seg-group')||null;
      const peCtxObj=mkPrefSw('includeRecentContext','aiPeRecentCtx','aiPeRecentCtxDesc','prism-ai-pe-recent-ctx',pePrefs.includeRecentContext,(nv)=>void savePePrefs({includeRecentContext:nv,recentContextCount:pePrefs.recentContextCount||3}));
      peCtxSw=peCtxObj?.sw||null;
      peTray=E('div','dock-ai-subtray','',{'data-testid':'prism-ai-pe-prefs'},[pePresetRow,peCtxObj.row]);
    }
    const peB=E('div','dock-subblock','',{'data-dock-feature':'promptEnhancer','data-field-id':'promptEnhancer'},[
      swR('dock-row','dock.ai.promptEnhancer',peOn,'toggle-prompt-enhancer',(on,b)=>{
        const av0=avail();if(on&&!av0.length){setSw(b,false);return openBind('promptEnhancer');}
        const pid=av0.some((p)=>p.id===bdPe.profileId)?bdPe.profileId:(av0[0]?.id||'');
        setCfg(x,'promptEnhancer',on?'on':'off');
        svBind({promptEnhancer:{enabled:on&&!!pid,profileId:pid,...(pid!==(bdPe.profileId||'')?{modelOverride:''}:0)}});
      }),
      bBind('promptEnhancer',bdPe,(dd)=>{
        const pid=dd.profileId!==void 0?dd.profileId:bdPe.profileId;
        const nextEn=pid?Boolean(peOn||bdPe.status==='PAUSED_NEEDS_PROFILE'):false;
        if(!pid)setCfg(x,'promptEnhancer','off');
        else if(nextEn)setCfg(x,'promptEnhancer','on');
        svBind({promptEnhancer:{enabled:nextEn,profileId:pid,modelOverride:nxOv(bdPe,dd,pid)}});
      }),
      peTray,
    ]);
    add(fBody,[ttB,togBlk('suggester','dock.ai.promptSuggester','toggle-suggester',sgExtras),peB]);
  };
  let loadLlm=()=>{};
  const rProf=(force)=>{
    if(!force&&hasEd())return;
    if(llmErr&&!st.profiles.length&&!pCard.__agAiEditor?.isDirty?.()){cln(pCard);add(pCard,[E('h3','dock-card-title',t('dock.ai.profilesTitle')),Fn(K.loadErrCard)?K.loadErrCard(ux,llmErr,()=>void loadLlm(),'prism-ai-load-error','prism-ai-load-retry'):/* CH20_ELIDE_START */E('div','dock-human-error','',{role:'alert','data-testid':'prism-ai-load-error'},[E('div','err-what',t('loadFailed'))])/* CH20_ELIDE_END */]);return;}
    const m=pMod();
    if(Fn(m?.renderProfilesGroup))m.renderProfilesGroup(pCard,x,st,{isStale:stale,modalContainer:ct,onStateChange:(n)=>{mutSeq++;if(n)applySt(n);rAll(true);},onProfileMutated:onMut});
    else /* CH20_ELIDE_START */{cln(pCard);add(pCard,[E('h3','dock-card-title',t('dock.ai.profilesTitle')),E('p','dock-muted',t('dock.ai.profilesUnavailable'))]);}/* CH20_ELIDE_END */
  };
  const rAll=(force)=>{if(!stale()){syncAiStatus();rProf(force);rFeat();}};
  clrB.addEventListener('click',()=>{
    const cnt=st.profiles.filter((p)=>p.hasApiKey||p.apiKey).length||st.profiles.length;
    const go=async()=>{mutSeq++;try{const r=await callD(x,'ai-clear-keys',{});if(!r||r.ok===false){sErr(x,r||{code:'config_write_failed'});return false;}if(r.state)applySt(r.state);else{st.profiles=st.profiles.map((p)=>({...p,apiKey:'',hasApiKey:false}));if(st.bindings.thought?.mode==='llm')st.bindings.thought={...st.bindings.thought,mode:'machine',profileId:''};if(st.bindings.suggester?.enabled)st.bindings.suggester={...st.bindings.suggester,enabled:false,status:'PAUSED_NEEDS_PROFILE'};if(st.bindings.promptEnhancer?.enabled||gCfg(x).promptEnhancer==='on'||gCfg(x).promptEnhancer===true){st.bindings.promptEnhancer={...st.bindings.promptEnhancer,enabled:false,status:'PAUSED_NEEDS_PROFILE'};setCfg(x,'promptEnhancer','off');}lPs=st.profiles.slice();}clrB.hidden=true;if(r.config&&typeof r.config==='object')try{Object.assign(gCfg(x),r.config);}catch{}rAll(true);x?.toast?.(t('aiKeysCleared'),'ok');return true;}catch(e){sErr(x,e||{code:'bridge_offline'});return false;}};
    Fn(x?.openModal)?x.openModal({title:t('aiClearKeysTitle'),body:t('aiClearKeysDesc'),confirmText:t('aiClearKeysConfirm',{count:cnt}),cancelText:t('dock.common.cancel'),danger:true,onConfirm:go}):/* CH20_ELIDE_START */void go()/* CH20_ELIDE_END */;
  });
  rAll();
  callD(x,'host-bridge-probe',{}).then(rBProbe,()=>!stale()&&rBFb());
  loadLlm=()=>{
    llmErr=null;const reqMut=mutSeq,reqLoad=++loadSeq;
    const onFail=(e)=>{if(stale()||mutSeq!==reqMut||loadSeq!==reqLoad)return;llmErr=e||{code:'bridge_offline'};if(!hasEd())rProf(true);};
    return callD(x,'llm-state',{}).then((s)=>{if(stale()||mutSeq!==reqMut||loadSeq!==reqLoad)return;if(s&&s.ok!==false){llmErr=null;applySt(s);rAll();}else onFail(s);},onFail);
  };
  void loadLlm();
  void callD(x,'thought-prefs-get',{}).then((r)=>{
    if(stale()||!r||r.ok===false)return;
    const prevStyle=thPrefs.stylePreset;
    if(typeof r.translateToolSummaries==='boolean'){thPrefs.translateToolSummaries=r.translateToolSummaries;if(thToolSw)setSw(thToolSw,r.translateToolSummaries);}
    if(typeof r.translateTitles==='boolean'){thPrefs.translateTitles=r.translateTitles;if(thTitleSw)setSw(thTitleSw,r.translateTitles);}
    if(r.stylePreset==='technical'||r.stylePreset==='concise'||r.stylePreset==='custom')thPrefs.stylePreset=r.stylePreset;
    const ae=x?.shadow?.activeElement||d.activeElement;
    if(typeof r.customPrompt==='string'&&!promptDirty&&ae!==thPromptTa){thPrefs.customPrompt=r.customPrompt;if(thPromptTa)thPromptTa.value=r.customPrompt;}
    thPrefs.loaded=true;
    if(thPrefs.stylePreset!==prevStyle&&!hasEd()&&ae!==thPromptTa)rFeat();
  },()=>{});
  void callD(x,'thought-cache-stats',{}).then((r)=>{
    if(stale()||!r||r.ok===false)return;
    if(typeof (r.entries??r.count)==='number'){thCache.disk=Number(r.entries??r.count)||0;thCache.diskBytes=Number(r.diskBytes)||0;thCache.loaded=true;if(thCacheEl)thCacheEl.textContent=fmtThCache();}
  },()=>{});
  void callD(x,'suggester-prefs-get',{}).then((r)=>{
    if(stale()||!r||r.ok===false)return;
    if(typeof r.ttlMinutes==='number'&&r.ttlMinutes>0){sgPrefs.ttlMinutes=r.ttlMinutes;if(sgTtlSel&&[5,15,30,60].includes(r.ttlMinutes))sgTtlSel.value=S(r.ttlMinutes);}
    if(typeof (r.cacheCount??r.count)==='number'){sgPrefs.cacheCount=Number(r.cacheCount??r.count)||0;if(sgCacheEl)sgCacheEl.textContent=t('aiSugCache',{count:sgPrefs.cacheCount});}
    sgPrefs.loaded=true;
  },()=>{});
  const peGetSeq=peMutSeq;
  void callD(x,'prompt-enhancer-prefs-get',{}).then((r)=>{
    if(stale()||peMutSeq!==peGetSeq||!r||r.ok===false)return;
    if(r.defaultPreset&&['concise','architecture','debug','elaborate'].includes(r.defaultPreset))pePrefs.defaultPreset=r.defaultPreset;
    if(typeof r.includeRecentContext==='boolean')pePrefs.includeRecentContext=r.includeRecentContext;
    if(typeof r.recentContextCount==='number'&&r.recentContextCount>0)pePrefs.recentContextCount=r.recentContextCount;
    syncPeDom();
    pePrefs.loaded=true;
  },()=>{});
}
const ASRCH='ai-host-thinking|host-thinking-bridge|dock.ai.hostBridgeTitle|thinking appearance sync;ai-llm-profiles|ai-profiles-section|dock.ai.profilesTitle|ai api key account openai gemini anthropic;ai-thought-translate|ai-bindings-section|dock.ai.thoughtTranslator|thought translate local ai|thoughtTranslate;ai-tool-summaries|ai-bindings-section|aiToolSum|tool summary translate step|translateToolSummaries;ai-translate-titles|ai-bindings-section|aiTransTitles|conversation title translate|translateTitles;ai-thought-trigger|ai-bindings-section|dock.ai.thoughtTrigger|thought trigger preload expand|thoughtTrigger;ai-thought-view|ai-bindings-section|dock.ai.thoughtView|thought layout bilingual immersive|thoughtView;ai-style-preset|ai-bindings-section|aiStylePreset|style preset technical concise custom prompt|stylePreset;ai-custom-prompt|ai-bindings-section|ao.custom|custom prompt system translate|customPrompt;ai-thought-cache|ai-thought-cache|aiClearCache|thought translation cache clear local disk|thoughtCache;ai-thought-diagnose|ai-thought-cache|aiDiagnose|diagnose thought translate network proxy|thoughtCache;ai-prompt-suggester|ai-bindings-section|dock.ai.promptSuggester|prompt suggester autocomplete;ai-suggester-ttl|ai-bindings-section|aiSugTtl|suggester cache ttl clear minutes|ttlMinutes;ai-prompt-enhancer|ai-bindings-section|dock.ai.promptEnhancer|prompt enhancer rewrite polish|promptEnhancer;ai-pe-preset|ai-bindings-section|aiPePreset|prompt enhancer default preset concise architecture debug elaborate|defaultPreset;ai-pe-recent-ctx|ai-bindings-section|aiPeRecentCtx|prompt enhancer recent 3 turns context|includeRecentContext;ai-open-proxy|ai-proxy-shortcut|aiOpenProxyBtn|network proxy http|open-network-proxy;ai-clear-keys|ai-footer|aiClearKeysBtn|clear api keys|clear-all-api-keys;ai-disable-module|ai-footer|dock.ai.disableTab|disable hide ai'.split(';');
function getSearchItems(x){
  const aiOn=gCfg(x).thoughtTranslate==='ai';
  const b=ASRCH.map((r)=>{const[id,sec,tk,kw,k]=r.split('|'),extra=id==='ai-thought-cache'?' '+tx(x,'aiCacheCleared'):'';return{id,tab:'ai',section:sec,sectionId:sec,sectionLabel:tx(x,'tabAi'),fieldId:k||sec,...(k&&!k.includes('-')?{key:k}:null),label:tx(x,tk),keywords:kw+extra};}).filter((o)=>aiOn||(o.key!=='thoughtTrigger'&&o.key!=='thoughtView'));
  return[...b,...lPs.filter((p)=>p?.id).map((p)=>({id:`ai-profile:${p.id}`,tab:'ai',section:'ai-profiles-section',sectionId:'ai-profiles-section',sectionLabel:tx(x,'dock.ai.profilesTitle'),fieldId:p.id,label:p.name||p.id,keywords:[p.name,p.protocol,p.defaultModel,'ai'].filter(Boolean).join(' ')}))];
}
const mod=Object.freeze({id:'ai',render,getSearchItems});
G.__agPrismDockModules=G.__agPrismDockModules||{};G.__agPrismDockModules.ai=mod;
if(typeof window!=='undefined'&&window!==G){window.__agPrismDockModules=window.__agPrismDockModules||{};window.__agPrismDockModules.ai=mod;}
if(typeof module==='object'&&module.exports)module.exports=mod;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:this);
