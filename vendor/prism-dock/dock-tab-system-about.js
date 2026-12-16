// Obsidian Prism Dock -- System About Card (Version, Updates, Native Settings, Credits, Uninstall)
(function(r,f){'use strict';
const a=f(),g=r||(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:{});
g.__agPrismDockSystemAbout=a;if(typeof window!=='undefined'&&window&&window!==g)window.__agPrismDockSystemAbout=a;
if(typeof module==='object'&&module.exports)module.exports=a;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:this,function(){'use strict';
const gR=(k)=>typeof globalThis!=='undefined'?globalThis[k]:(typeof window!=='undefined'?window[k]:null);
const gB=(x)=>x?.bridges||gR('__agPrismDockBridges');
const gK=(x)=>x?.uiKit||gR('__agPrismDockUiKit');
const tx=(x,k,v)=>gB(x)?.tx?gB(x).tx(x,k,v):/* CH20_ELIDE_START */(x?.t?.(k,v)||v||k)/* CH20_ELIDE_END */;
function renderAbout(ct,ctx,H0){
  if(!ct)return;const H=H0||{},d=H.gD?H.gD(ct,ctx):(ctx?.doc||ct.ownerDocument||(typeof document!=='undefined'?document:null));if(!d)return;
  const t=H.t||tx,b=gB(ctx),k=gK(ctx),clr=H.clr||k?.clr||b?.clearNode||/* CH20_ELIDE_START */((n)=>{if(n)n.textContent='';})/* CH20_ELIDE_END */;
  const mk=H.mk||((d0,tg,cl,t1,at,ks)=>k?.mk?k.mk(d0,tg,{...(cl?{class:cl}:null),...(t1!=null&&t1!==''?{text:String(t1)}:null),...at},ks):/* CH20_ELIDE_START */d0.createElement(tg)/* CH20_ELIDE_END */);
  const mkBt=H.mkBt||((d0,l,a,c,at)=>mk(d0,'button','dock-btn dock-btn-sm'+(c?' '+c:''),l,{type:'button','data-dock-action':a,...at}));
  const cd=H.cd||((x,a,p)=>b?.callD?b.callD(x,a,p):/* CH20_ELIDE_START */Promise.resolve(x?.callDock?x.callDock(a,p||{}):{ok:false})/* CH20_ELIDE_END */);
  const cr=H.cr||((x,a,p)=>b?.callR?b.callR(x,a,p):/* CH20_ELIDE_START */Promise.resolve(x?.callRepo?x.callRepo(a,p||{}):{ok:false})/* CH20_ELIDE_END */);
  const er=H.er||((x,e)=>x?.showHumanError?x.showHumanError(e):b?.showHumanError?.(e,{ctx:x}));
  clr(ct);
  const st=(ctx&&ctx.state)||{},ver=(ctx&&ctx.version)||st.version||gR('__agPrism')?.version||'1.0.9';
  const uS=mk(d,'span','dock-muted',t(ctx,'dock.sys.updateIdle'));
  const ck=mkBt(d,t(ctx,'dock.sys.checkUpdate'),'check-update');
  const ap=mkBt(d,t(ctx,'dock.sys.applyUpdate'),'apply-update','dock-btn-primary',{disabled:true});
  ap.disabled=true;
  const reqSeq=(Number(ct.__agAboutSeq)||0)+1;ct.__agAboutSeq=reqSeq;
  ck.addEventListener('click',()=>{ct.__agAboutSeq++;ck.disabled=true;uS.textContent=t(ctx,'dock.sys.checkingUpdate');void cr(ctx,'check-update',{force:true,manual:true,channel:st?.config?.updateChannel==='beta'?'beta':'stable'}).then((r)=>{ck.disabled=false;const errCode=r?.lastError||r?.error||r?.code||'';if(r?.ok&&!errCode){const hasU=Boolean(r.hasUpdate||r.hasUpdates||r.updateAvailable);ap.disabled=!hasU;if(hasU)ap.removeAttribute?.('disabled');else ap.setAttribute?.('disabled','');uS.textContent=hasU?t(ctx,'dock.sys.updateAvailable')+(r.latestVersion?`: v${r.latestVersion}`:''):t(ctx,'dock.sys.upToDate');}else{ap.disabled=true;ap.setAttribute?.('disabled','');const h=er(ctx,r?{...r,code:errCode||(r.ok?'unknown_error':undefined)}:{code:'network_unreachable'});uS.textContent=h?.what||t(ctx,'dock.sys.updateCheckFail');}}).catch((e)=>{ck.disabled=false;ap.disabled=true;ap.setAttribute?.('disabled','');const h=er(ctx,e);uS.textContent=h?.what||t(ctx,'dock.sys.updateCheckFail');});});
  ap.addEventListener('click',()=>{ap.disabled=true;void cr(ctx,'apply-update',{confirm:true}).then((r)=>{ap.disabled=false;if(!r?.ok)return er(ctx,r||{code:'unknown_error'});if(r.applied===false||r.manualRequired){const v=r.targetVersion?` (v${String(r.targetVersion).replace(/^v/i,'')})`:'';uS.textContent=t(ctx,'dock.sys.updateManual')+v;ctx?.toast?.(uS.textContent,'info');return;}ctx?.toast?.(t(ctx,'dock.sys.updateApplied'),'ok');}).catch((e)=>{ap.disabled=false;er(ctx,e);});});
  const nb=mkBt(d,t(ctx,'dock.ai.openNativeSettings'),'host-bridge-open-settings');
  nb.addEventListener('click',()=>void cd(ctx,'host-bridge-open-settings',{}).then((r)=>{if(!r?.ok)er(ctx,r||{code:'host_bridge_unavailable'});}).catch((e)=>er(ctx,e)));
  const ub=mk(d,'button','dock-btn dock-btn-quiet dock-btn-danger',t(ctx,'dock.sys.uninstallPlugin'),{type:'button','data-dock-action':'uninstall-plugin'});
  ub.addEventListener('click',()=>{
    const purgeCb=mk(d,'input','','',{type:'checkbox','data-dock-field':'purgeData','data-testid':'prism-uninstall-purge-checkbox'});
    const go=async()=>{const r=await cr(ctx,'uninstall',{confirm:true,purgeData:Boolean(purgeCb.checked)});if(r?.ok){ctx?.toast?.(t(ctx,'dock.sys.uninstallDone'),'ok');return true;}er(ctx,r||{code:'unknown_error'});return false;};
    const bodyEl=mk(d,'div','dock-modal-stack','',0,[mk(d,'p','',t(ctx,'dock.sys.uninstallWarn')),mk(d,'label','dock-check-row','',0,[purgeCb,mk(d,'span','',t(ctx,'sysUninstPurge'))])]);
    ctx?.openModal?ctx.openModal({title:t(ctx,'dock.sys.uninstallPlugin'),body:t(ctx,'dock.sys.uninstallWarn'),content:bodyEl,confirmText:t(ctx,'dock.sys.uninstallConfirm'),cancelText:t(ctx,'dock.common.cancel'),danger:true,onConfirm:go}):void go();
  });
  ct.appendChild(mk(d,'section','dock-card','',{'data-dock-section':'about-version','data-field-id':'about-version'},[
    mk(d,'div','dock-row','',0,[mk(d,'h3','dock-card-title',t(ctx,'dock.sys.aboutTitle')),mk(d,'span','dock-badge','v'+String(ver).replace(/^v/i,''))]),
    mk(d,'div','dock-row','',{'data-ag-prism-managed-hide':'update'},[uS,mk(d,'div','dock-btn-row','',0,[ck,ap])]),
    mk(d,'div','dock-row','',{'data-field-id':'host-bridge-open-settings'},[mk(d,'span','dock-row-label',t(ctx,'dock.sys.hostSettings')),nb]),
    mk(d,'div','dock-ack-box','',{'data-dock-section':'acknowledgements','data-field-id':'acknowledgements'},[mk(d,'div','dock-section-sub',t(ctx,'dock.sys.ackTitle')),mk(d,'p','dock-muted','Obsidian Prism (GPL-3.0-only) · RMvdesi/prism-periodic-console (GPL-3.0)')]),
    mk(d,'div','dock-footer-quiet','',{'data-ag-prism-managed-hide':'uninstall'},[ub]),
  ]));
  void cr(ctx,'update-status',{version:ver,channel:st?.config?.updateChannel==='beta'?'beta':'stable'}).then((r)=>{if(ct.__agAboutSeq!==reqSeq||!r||r.ok===false)return;const hasU=Boolean(r.hasUpdate||r.hasUpdates||r.updateAvailable);ap.disabled=!hasU;if(hasU){ap.removeAttribute?.('disabled');uS.textContent=t(ctx,'dock.sys.updateAvailable')+(r.latestVersion?`: v${r.latestVersion}`:'');}else ap.setAttribute?.('disabled','');}).catch(()=>{});
}
const ASRCH='sys-about|about-version|about-version|aboutTitle|version credits gpl|;sys-check-update|about-version|about-version|checkUpdate|update upgrade|update;sys-host-settings|about-version|host-bridge-open-settings|hostSettings|host settings native|;sys-acknowledgements|acknowledgements|acknowledgements|ackTitle|credits license gpl acknowledgements|;sys-uninstall|about-version|about-version|uninstallPlugin|uninstall remove|uninstall'.split(';');
function getAboutSearchItems(ctx){
  const sL=tx(ctx,'sysSubGeneral');
  return ASRCH.map((r)=>{const[id,sec,fid,k,kw,mh]=r.split('|'),o={id,tab:'system',subtab:'general',subTab:'general',section:sec,sectionId:sec,sectionLabel:sL,fieldId:fid,label:tx(ctx,'dock.sys.'+k),keywords:kw};if(mh)o.managedHide=mh;return o;});
}
return Object.freeze({renderAbout,getAboutSearchItems});
});
