// Obsidian Prism Dock Bridges (i18n, DOM, RPC, Modal/Toast, Ghost Slider, Theme Attrs)
(function(R,F){const a=F(R);if(R)R.__agPrismDockBridges=a;if(typeof window!=='undefined'&&window&&window!==R)window.__agPrismDockBridges=a;if(typeof module==='object'&&module&&module.exports)module.exports=a;})(typeof globalThis!=='undefined'?globalThis:window,function(G){'use strict';
const O=(v)=>!!(v&&typeof v==='object'&&!Array.isArray(v)),Fn=(v)=>typeof v==='function',S=(v)=>typeof v==='string',NF=Number.isFinite,isEr=(e)=>e instanceof Error||Object.prototype.toString.call(e)==='[object Error]',isNd=(a)=>!!(a&&typeof a==='object'&&!(a instanceof Error)&&!isEr(a)&&(Number.isInteger(a.nodeType)||Fn(a.appendChild))),isDomNode=(c)=>Boolean(c&&typeof c==='object'&&!(c instanceof Error)&&!isEr(c)&&Number.isInteger(c.nodeType)&&(c.nodeType===1||c.nodeType===3||c.nodeType===11)&&(typeof c.nodeName==='string'||typeof c.tagName==='string')),ct=(i)=>{if(i)try{clearTimeout(i);}catch{}};
const dW=(w)=>w||(typeof window!=='undefined'&&window?window:G),dD=(d,w)=>d||dW(w)?.document||(typeof document!=='undefined'?document:null);
const bV=(v)=>v===true||v==='true'||v==='on'?true:(v===false||v==='false'||v==='off'?false:null);
const nNum=(v)=>typeof v==='number'?(NF(v)?v:NaN):(S(v)&&v.trim()!==''?Number(v):NaN);
const eqVal=(a,b)=>{if(a==null||b==null)return a===b;if((typeof a==='number'&&!NF(a))||(typeof b==='number'&&!NF(b)))return false;if(a===b)return true;const ba=bV(a),bb=bV(b);if(typeof a==='boolean'||typeof b==='boolean'||(ba!==null&&bb!==null))return ba!==null&&ba===bb;if(typeof a==='number'||typeof b==='number'){const na=nNum(a),nb=nNum(b);return NF(na)&&NF(nb)&&Math.abs(na-nb)<=1e-6;}return false;};
const sa=(n,k,v)=>{if(n&&Fn(n.setAttribute)&&n.getAttribute?.(k)!==String(v))n.setAttribute(k,String(v));};
const sas=(n,m)=>{if(n&&O(m))for(const[k,v]of Object.entries(m))sa(n,k,v);};
const isPrev=(p,a,b)=>{if(!p||!a||!b||a.parentNode!==p||b.parentNode!==p)return false;if(a.nextElementSibling!==void 0)return a.nextElementSibling===b;const c=p.children;if(!Array.isArray(c))return false;const i=c.indexOf(a);return i>=0&&i===c.indexOf(b)-1;};
const tx=(x,k,fb)=>{if(Fn(x?.t))try{const r=x.t(k,fb);if(S(r)&&r.trim()&&r!==k)return r;}catch{}return S(fb)?fb:String(k??'');};
/* CH20_ELIDE_START */const SK='dockTitle dockTriggerTooltip tabAppearance tabWallpaper tabWorkspace tabMascot tabAi tabSystem railAddTooltip actToggleTheme actPin actUnpin actPeek actClose searchPlaceholder searchClear modifiedPill modifiedFilterEmpty searchNoMatch searchDisabledModule btnReenableModule btnResetDefault confirmCancel confirmOk statusOffline statusSaved'.split(' ');const EF='Prism Dock|Prism Dock|Appearance|Wallpaper|Workspace|Mascot|AI|System|Modules|Toggle theme|Pin|Unpin|Peek|Close|Search...|Clear|{n} mod|No changes|No matches|Disabled module|Re-enable|Reset|Cancel|Confirm|Offline|Saved'.split('|');const SI=Object.freeze(Object.fromEntries(SK.map((k,i)=>[k,i])));/* CH20_ELIDE_END */;
const ka=(p,s)=>s.split(' ').map((x)=>{const[k,v]=x.split(':');return[p+k,v];});
const KA=Object.freeze(Object.fromEntries([...ka('wallpaper.','directorMood:wpOpticsMood stage:wpOpticsStage opacity:wpOpacity blurPx:wpBlur fit:wpFit pauseOnBlur:wpPauseBlur'),...ka('dock.ai.','hostBridgeTitle:aiHostBridgeTitle showThinking:aiShowThinking bridgeFallbackHint:aiBridgeFallback openNativeSettings:aiOpenNativeSettings profilesTitle:aiProfilesTitle addProfile:aiProfileAdd addProfileModal:aiProfileAdd noProfiles:aiProfileEmpty profileName:aiProfileName protocol:aiProfileProtocol baseUrl:aiProfileBaseUrl apiKey:aiProfileApiKey leaveBlankKeep:aiProfileApiKeyKeep keepKeyPh:aiProfileApiKeyKeep defaultModel:aiProfileDefaultModel timeoutMs:aiProfileTimeout useProxy:aiProfileUseProxy test:aiProfileTest thoughtTranslator:aiThoughtTitle machine:aiThoughtMachine aiMode:aiThoughtLlm thoughtTrigger:aiThoughtTrigger thoughtView:aiThoughtView promptSuggester:aiSuggesterTitle boundProfile:aiBindProfile selectProfile:aiSelectProfile createFirstProfile:aiQuickAddProfile modelOverrideFold:aiModelOverride modelOverridePh:aiModelOverrideHint disableTab:aiDisableBtn'),...ka('dock.sys.','subManage:sysSubManage langTitle:sysGrpLang language:sysLanguage hostLoc:sysHostLoc proxyTitle:sysGrpProxy storageTitle:sysGrpStorage autoArchive:sysAutoArchive archiveNow:sysArchiveNow openDir:sysOpenArchiveDir snapshotsTitle:sysSnapshotsTitle createSnapshot:sysSnapshotCreate previewRestore:sysSnapshotRestore previewRestoreTitle:sysSnapshotDiffTitle noSnapshots:sysSnapshotEmpty exportCfg:sysExportConfig importCfg:sysImportConfig resetDefaults:sysResetAll advTitle:sysAdvTitle pollInterval:sysPollInterval dlcTitle:sysDlcTitle importZip:sysDlcImportZip aboutTitle:sysAboutTitle checkUpdate:sysCheckUpdate hostSettings:sysOpenNativeSettings ackTitle:sysAckTitle uninstallPlugin:sysUninstallBtn uninstallWarn:sysUninstallConfirm uninstallConfirm:sysUninstallBtn'),...ka('dock.mod.','appearance:tabAppearance wallpaper:tabWallpaper workspace:tabWorkspace mascot:tabMascot ai:tabAi system:tabSystem'),['dock.common.cancel','confirmCancel'],['dock.common.off','aiThoughtOff'],['dock.wallpaper.disablePrompt','wpDisableDesc'],['dock.wallpaper.disableFail','statusOffline'],['dock.system.firstRunHint','sysFirstRunHint'],['dock.system.about.firstRunHint','sysFirstRunHint']]));
const C9=Object.freeze(Object.fromEntries([...('auto=自动|自動|Auto|自動|자동|Auto|Auto|Auto|Oto|Tự động|Auto;on=开启|開啟|On|オン|켜짐|Activado|Actif|Ein|Acik|Bật|Ativado;save=保存|儲存|Save|保存|저장|Guardar|Enregistrer|Speichern|Kaydet|Lưu|Salvar;edit=编辑|編輯|Edit|編集|편집|Editar|Modifier|Bearbeiten|Duzenle|Sửa|Editar;delete=删除|刪除|Delete|削除|삭제|Eliminar|Supprimer|Loschen|Sil|Xóa|Excluir;enabled=已启用|已啟用|Enabled|有効|활성화됨|Activado|Active|Aktiviert|Etkin|Đã bật|Ativado;disabled=已停用|已停用|Disabled|無効|비활성화됨|Desactivado|Desactive|Deaktiviert|Devre disi|Đã tắt|Desativado'.split(';').map((s)=>{const[k,v]=s.split('=');return['dock.common.'+k,v.split('|')];})),...('install=安装|安裝|Install|導入|설치|Instalar|Installer|Installieren|Yukle|Cài đặt|Instalar;uninstall=卸载|卸載|Uninstall|削除|제거|Desinstalar|Desinstaller|Deinstallieren|Kaldir|Gỡ cài đặt|Desinstalar;channelStable=稳定版|穩定版|Stable|安定版|안정판|Estable|Stable|Stabil|Kararli|Ổn định|Estável;channelBeta=测试版|測試版|Beta|ベータ|베타|Beta|Beta|Beta|Beta|Thử nghiệm|Beta'.split(';').map((s)=>{const[k,v]=s.split('=');return['dock.sys.'+k,v.split('|')];}))]));
const LC={'zh-CN':0,'zh-TW':1,en:2,ja:3,ko:4,es:5,fr:6,de:7,tr:8,vi:9,'pt-BR':10};
const nLang=(raw,doc,win)=>{const w=dW(win),d=dD(doc,w),nm=G.__agCsI18nCore?.normalizeLanguage||w?.__agCsI18nCore?.normalizeLanguage,cd=raw&&raw!=='auto'?raw:(d?.documentElement?.getAttribute?.('data-ag-cs-lang')||w?.navigator?.language||w?.navigator?.languages?.[0]||d?.documentElement?.getAttribute?.('lang')||'zh-CN'),s=String(cd||'').trim().toLowerCase().replace(/_/g,'-');if(s==='vi'||s.startsWith('vi-'))return'vi';if(s==='pt'||s==='pt-br'||s.startsWith('pt-'))return'pt-BR';if(Fn(nm))return nm(cd,'zh-CN');for(const c of['en','ja','ko','es','fr','de','tr'])if(s===c||s.startsWith(c+'-'))return c;return/^zh-(?:tw|hk|mo|hant)/.test(s)?'zh-TW':'zh-CN';};
const rLang=(cs,doc,win)=>nLang(O(cs)?(cs.language||cs.lang||cs.config?.language||cs.config?.lang||''):cs,doc,win);
function mkTr(st,o={}){
  return function t(k,vf){
    const w=dW(o.win),d=dD(o.doc,w),lg=(S(st)?nLang(st,d,w):(st?.lang||rLang(st?.config||st,d,w)))||'zh-CN';
    const vs=O(vf)?vf:null,fb=S(vf)?vf:null,ex=G.__agPrismDockI18n||w?.__agPrismDockI18n,rk=KA[k]||k;
    let r=C9[k]?C9[k][LC[lg]??2]:null;
    if(!r&&ex)r=ex.packs?.[lg]?.[rk]||(Fn(ex.t)?ex.t(lg,rk,vs):Fn(ex)?ex(lg,rk,vs):ex.dict?.[lg]?.[rk]||ex[lg]?.[rk]);
    if(!S(r)||!r||r===rk){const i=typeof SI!=='undefined'?SI[rk]:void 0;r=typeof i==='number'?EF[i]:(ex?.packs?.en?.[rk]||ex?.dict?.en?.[rk]||null);}
    if(!S(r)||!r){const lc=G.__agCsLocales||w?.__agCsLocales,ui=Fn(lc?.getUiStrings)?lc.getUiStrings(lg):lc?.[lg];if(S(ui?.[k]))r=ui[k];}
    let out=S(r)&&r?r:(fb!==null?fb:String(k||''));
    if(vs)for(const[a,b]of Object.entries(vs))out=out.replaceAll(`{${a}}`,String(b??''));
    return out;
  };
}
const gT=(c,s,doc,win)=>Fn(c?.t)?c.t:mkTr(s||{},{doc,win});
const DP=new Set('value checked disabled selected hidden type placeholder title'.split(' ')),BA=new Set('disabled hidden checked'.split(' '));
const SAFE_EL=new WeakMap();
function cEl(doc){
  const apText=(p,v,d)=>{if(Fn(d?.createTextNode))p.appendChild(d.createTextNode(String(v)));else p.textContent=(p.textContent||'')+String(v);};
  const ap=(p,c,d)=>{
    if(c==null||typeof c==='boolean')return;
    if(Array.isArray(c)){for(let i=0;i<c.length;i++)ap(p,c[i],d);return;}
    const safeNode=O(c)&&!isEr(c)?SAFE_EL.get(c):null;
    if(safeNode){p.appendChild(safeNode);return;}
    apText(p,c,d);
  };
  return function el(tg,at,...ch){
    const d=dD(doc),n=d.createElement(tg);
    if(O(n))SAFE_EL.set(n,n);
    if(O(at))for(const[k,v]of Object.entries(at)){
      if(v==null||v===false)continue;
      if(k==='class'||k==='className')n.className=String(v);
      else if(k==='text'||k==='textContent')n.textContent=String(v);
      else if(k==='style'&&n.style){if(S(v))n.style.cssText=v;else if(O(v))Object.assign(n.style,v);}
      else if(k==='dataset'&&O(v)){for(const[dk,dv]of Object.entries(v))if(dv!=null)n.setAttribute('data-'+dk.replace(/[A-Z]/g,(m)=>'-'+m.toLowerCase()),String(dv));}
      else if(k.startsWith('on')&&Fn(v))n.addEventListener(k.slice(2).toLowerCase(),v);
      else if(DP.has(k)){n[k]=v;if(v===true&&BA.has(k))n.setAttribute(k,'');}
      else n.setAttribute(k,v===true?'':String(v));
    }
    for(const c of ch)ap(n,c,d);return n;
  };
}
function mkRpc(gR,rK,bK,w,tM=15000){
  let sq=1;const pd=new Map(),pv=Fn(w?.[rK])?w[rK]:null;
  const resolve=(id,r)=>{const e=pd.get(+id);if(!e)return pv?!!pv(id,r):false;pd.delete(+id);ct(e.t);e.r(O(r)?r:{ok:false,error:'invalid_response'});return true;};
  const call=(a,p)=>{
    const fn=gR();if(!Fn(fn))return Promise.resolve({ok:false,offline:true,action:a,error:'bridge_offline'});
    const rT=Number(p?.timeoutMs??p?.profile?.timeoutMs??p?.draft?.timeoutMs),lm=a==='llm-fetch-models'||a==='llm-validate-and-save'||a==='llm-test-profile';
    const id=sq++,ms=NF(rT)&&rT>0?Math.min(135000,lm?Math.max(tM,rT+5000):Math.max(1000,rT)):(lm?30000:a==='apply-update'?125000:a==='check-update'?45000:tM);
    return new Promise((res)=>{
      const t=setTimeout(()=>{if(pd.delete(id))res({ok:false,timeout:true,action:a,error:'rpc_timeout'});},ms);
      pd.set(id,{r:res,t});
      const ep=Number(p?.clientEpoch);
      try{const r=fn(JSON.stringify({id,action:a,...(NF(ep)&&ep>0?{clientEpoch:ep}:null),payload:O(p)?p:{}}));if(Fn(r?.then))r.then((v)=>resolve(id,v),(e)=>resolve(id,{ok:false,action:a,error:String(e?.message||e)}));}
      catch(e){resolve(id,{ok:false,action:a,error:String(e?.message||e)});}
    });
  };
  const dispose=()=>{for(const[id,e]of pd){pd.delete(id);ct(e.t);try{e.r({ok:false,offline:true,error:'bridge_disposed'});}catch{}}};
  const br={call,resolve,isOnline:()=>Fn(gR()),dispose};
  if(w)try{if(rK)w[rK]=resolve;if(bK&&!w[bK])w[bK]=br;}catch{}return br;
}
const rB=new WeakMap(),gB=(w)=>{const t=dW(w);let b=rB.get(t);if(!b)rB.set(t,b={d:0,w:0,r:0});return{t,b};};
const eD=(w)=>{const{t,b}=gB(w);if(!b.d)b.d=mkRpc(()=>t?.__agPrismDockCall,'__agPrismDockResolve','__agPrismDockBridge',t,15000);if(t)try{if(!Fn(t.__agPrismDockResolve))t.__agPrismDockResolve=b.d.resolve;if(!t.__agPrismDockBridge)t.__agPrismDockBridge=b.d;}catch{}return b.d;};
const cD=(a,p={},w)=>{if((a==null||O(a))&&S(p)){const py=O(w)?w:{};if(Fn(a?.callDock))try{return Promise.resolve(a.callDock(p,py));}catch(e){return Promise.resolve({ok:false,action:p,error:String(e?.message||e)});}return cD(p,py,a?.win);}const{t}=gB(w),r=eD(t),ex=t?.__agPrismDockBridge;return ex&&ex!==r&&Fn(ex.call)?Promise.resolve(ex.call(a,p)):r.call(a,p);};
const cW=(a,p={},w)=>{const{t,b}=gB(w),ex=t?.__agPrismWallpaperBridge||G.__agPrismWallpaperBridge;if(ex&&Fn(ex.call))return Promise.resolve(ex.call(a,p));if(!b.w)b.w=mkRpc(()=>t?.__agPrismWallpaperCall,'__agPrismWallpaperResolve',null,t,20000);return b.w.call(a,p);};
const AB=new Set('update uninstall update-status check-update apply-update pull sync status'.split(' '));
const isM=(w,s)=>{const t=dW(w),d=dD(0,t);return!!(s?.agyDockManaged||t?.__agPrismAgyDockManaged||G.__agPrismAgyDockManaged||d?.documentElement?.getAttribute?.('data-agy-dock')==='1'||t?.__agPrismDock?.getState?.()?.agyDockManaged);};
const cR=(a,p={},w,s=null)=>{if((a==null||O(a))&&S(p)){const py=O(w)?w:{};if(Fn(a?.callRepo))try{return Promise.resolve(a.callRepo(p,py));}catch(e){return Promise.resolve({ok:false,action:p,error:String(e?.message||e)});}return cR(p,py,a?.win,a?.state);}const ac=String(a||'');if(AB.has(ac)&&isM(w,s))return Promise.resolve({ok:false,managedByAgyDock:true,error:'Managed by Antigravity Dock'});const{t,b}=gB(w),ex=t?.__agPrismRepoBridge||G.__agPrismRepoBridge,ag=O(p)?{...p,action:ac}:{action:ac};if(Fn(ex))return Promise.resolve(ex(ag));if(ex&&Fn(ex.call))return Promise.resolve(ex.call(ag));if(!b.r)b.r=mkRpc(()=>t?.__agPrismRepoCall,'__agPrismRepoResolve',null,t,15000);return b.r.call(ac,p);};
const dRpc=(w)=>{const b=rB.get(dW(w));if(b){b.d?.dispose?.();b.w?.dispose?.();b.r?.dispose?.();}};
const aM=new WeakMap(),hM=(l)=>!!(l&&aM.has(l)),cN=(n)=>{if(n)n.replaceChildren?n.replaceChildren():(n.textContent='');};
function clM(l,o){if(!l)return false;const e=aM.get(l);if(e){if(o?.fromUser&&Fn(e.tryCan))return e.tryCan();aM.delete(l);cN(l);l.hidden=true;try{(Fn(e)?e:e.can)?.();}catch{}return true;}cN(l);l.hidden=true;return true;}
function opM(a,b,c={}){
  const isL=isNd(a),ly=isL?a:a?.modalLayer,raw=isL?b:a,cg=isL?(c||{}):(b||{});
  if(!ly||cg.isDestroyed?.())return Promise.resolve(false);
  const doc=cg.doc||ly.ownerDocument,e=Fn(cg.el)?cg.el:cEl(doc),t=gT(cg,cg.state),o=Fn(raw)?{}:(raw||{});
  const force=o.force===true||cg.force===true;
  if(!clM(ly,force?null:{fromUser:true}))return Promise.resolve(false);
  if(hM(ly)&&!clM(ly,force?null:{fromUser:true}))return Promise.resolve(false);
  let cF=()=>{};
  const pr=new Promise((res)=>{
    let dn=0,bs=0;
    const ent={},isCur=()=>aM.get(ly)===ent;
    const fin=(ok,ic)=>{if(dn)return;dn=1;if(isCur()){aM.delete(ly);cN(ly);ly.hidden=true;}if(ic)try{o.onCancel?.();}catch{}if(!ic||o.onClose!==o.onCancel)try{o.onClose?.();}catch{}res(!!ok);};
    const can=()=>fin(false,true),cls=(ok=true)=>fin(!!ok,false),tryCan=()=>{if(bs||dn)return false;if(Fn(o.onBeforeClose)&&o.onBeforeClose()===false)return false;can();return true;};
    ent.can=can;ent.tryCan=tryCan;cF=can;aM.set(ly,ent);
    const eb=e('div',{class:'dock-modal-error dock-inline-status is-err',role:'alert',hidden:true});
    const sE=(m)=>{const he=fmtE(m,cg.state||{},doc,cg.win);eb.textContent=String(he.message||he.what||t('er.gen.w'));eb.hidden=false;},cE=()=>{eb.textContent='';eb.hidden=true;};
    let card;
    if(Fn(raw)){card=e('div',{class:'dock-modal-card',role:'dialog','aria-modal':'true',tabindex:'-1'});try{raw(card,cls);}catch(er){sE(er);card.appendChild(eb);}}
    else{
      const bd0=isDomNode(o.content)?o.content:e('div',{class:'dock-modal-body',text:String(o.body||'')}),ar=e('div',{class:'dock-modal-actions'});
      if(Array.isArray(o.actions)&&o.actions.length){
        const ab=[],sd=(f)=>{for(const x of ab)x.disabled=f;};
        for(const ac of o.actions)if(O(ac)){
          const v=ac.variant||ac.tone||(ac.danger?'danger':ac.primary?'primary':'');
          const bt=e('button',{type:'button',class:v?`dock-btn is-${v}`:'dock-btn',text:String(ac.label||''),onClick:async()=>{if(dn||bs)return;if(!Fn(ac.onClick)){const p=v==='primary'||v==='danger';fin(p,!p);return;}bs=1;sd(true);cE();try{if(await ac.onClick(cls)===false)return;}catch(er){if(!dn&&isCur())sE(er);}finally{bs=0;if(!dn)sd(false);}}});
          ab.push(bt);ar.appendChild(bt);
        }
      }else{
        if(!o.hideCancel)ar.appendChild(e('button',{type:'button',class:'dock-btn',text:o.cancelText||t('confirmCancel'),onClick:tryCan}));
        const okB=e('button',{type:'button',class:o.danger?'dock-btn is-danger':'dock-btn is-primary',text:o.confirmText||t('confirmOk'),onClick:async()=>{if(dn||bs)return;if(!Fn(o.onConfirm))return fin(true,false);bs=1;cE();okB.disabled=true;try{const r=await o.onConfirm(cls);if(dn||!isCur())return;if(r===false){bs=0;okB.disabled=false;return;}fin(true,false);}catch(er){bs=0;if(dn||!isCur())return;okB.disabled=false;sE(er);}}});
        ar.appendChild(okB);
      }
      card=e('div',{class:'dock-modal-card',role:'dialog','aria-modal':'true',tabindex:'-1'});
      if(o.title)card.appendChild(e('h3',{class:'dock-modal-title',text:String(o.title)}));
      card.appendChild(bd0);card.appendChild(eb);card.appendChild(ar);
    }
    const bd=e('div',{class:'dock-modal-backdrop',onClick:(ev)=>{if(ev.target===bd)tryCan();}},card);
    if(dn||!isCur())return;
    cN(ly);ly.appendChild(bd);ly.hidden=false;
    try{(card.querySelector?.('input:not([disabled]),textarea:not([disabled]),select:not([disabled]),button:not([disabled])')||card).focus?.();}catch{}
  });
  pr.close=cF;return pr;
}
function sTst(a,m,to='info',h={}){
  const L=isNd(a),ly=L?a:a?.toastLayer,tx=L?m:a?.msg;
  const o=O(to)?to:(L?{}:(O(a)?a:{})),lv=O(to)?(o.tone||'info'):(L?to:(a?.tone||'info')),c=L?(h||{}):(a||{});
  if(!ly||c.isDestroyed?.())return null;
  const doc=c.doc||ly.ownerDocument,e=Fn(c.el)?c.el:cEl(doc),ac=Array.isArray(o.actions)?o.actions.filter(O):[],dur=NF(+o.durationMs)?Math.max(800,+o.durationMs):(ac.length?6000:2800);
  let tid=0,dead=0,rem=dur,st=Date.now();
  const cTd=()=>{if(tid){ct(tid);c.toastTimers?.delete?.(tid);tid=0;}};
  const off=()=>{if(dead)return;dead=1;cTd();try{it.remove();}catch{}};
  const arm=(ms)=>{if(dead||c.isDestroyed?.())return;cTd();st=Date.now();rem=Math.max(600,ms);tid=setTimeout(()=>{c.toastTimers?.delete?.(tid);tid=0;off();},rem);c.toastTimers?.add?.(tid);};
  const ps=()=>{if(dead||!tid)return;cTd();rem=Math.max(800,rem-(Date.now()-st));},rs=()=>{if(!dead&&!tid)arm(rem);};
  const cl=gT(c,c.state,doc,c.win)('actClose','Close'),ks=[e('span',{class:'dock-toast-msg',text:String(tx||'')})];
  if(ac.length)ks.push(e('span',{class:'dock-toast-actions'},ac.map((x)=>e('button',{type:'button',class:x.primary?'dock-toast-btn is-primary':'dock-toast-btn',text:String(x.label||''),onClick:async(ev)=>{ev?.stopPropagation?.();if(!Fn(x.onClick)){off();return;}ps();try{if(await x.onClick(off)!==false)off();else rs();}catch{off();}}}))));
  ks.push(e('button',{type:'button',class:'dock-toast-close',text:'\u00d7',title:cl,'aria-label':cl,'data-toast-dismiss':'1',onClick:(ev)=>{ev?.stopPropagation?.();off();}}));
  const it=e('div',{class:'dock-toast','data-tone':String(lv||'info'),role:'status',onPointerenter:ps,onPointerleave:rs,onMouseenter:ps,onMouseleave:rs},ks);
  it.dismiss=off;ly.appendChild(it);arm(dur);return it;
}
const EM=Object.freeze(Object.fromEntries('auth_invalid:review-key:auth ai_reenter_key_for_new_url:review-key:auth rate_limited:retry:rate dlc_http_429:retry:rate network_unreachable:open-proxy:net http_error:open-proxy:net proxy_error:open-proxy:net timeout:open-proxy:net dlc_network_timeout:open-proxy:net invalid_url:review-url:net ssrf_blocked:review-url:net invalid_response:retry:gen dlc_download_failed:import-zip:dlc dlc_integrity_failed:import-zip:dlc dlc_untrusted_engine_binary:import-zip:dlc dlc_unsupported_kind:import-zip:dlc dlc_unsupported_file_type:import-zip:dlc dlc_manifest_mismatch:import-zip:dlc dlc_zip_too_large:import-zip:dlc dlc_files_locked:retry-uninstall:dlc update_integrity_failed:retry:upd update_archive_unsafe:retry:upa host_bridge_unavailable:open-native-settings:host appearance_nav_missing:open-native-settings:host profile_not_found:choose-profile:gen config_write_failed:retry:cfg open_archive_dir_failed:copy-archive-path:cfg host_busy:retry:gen archive_busy:retry:gen watcher_required_win32_sidecar:retry:gen archive_spawn_failed:retry:gen ffmpeg_not_found:retry:dlc we_not_found:retry:dlc bridge_offline:retry:cfg unknown_error:retry:gen'.split(' ').map((s)=>{const[c,a,b]=s.split(':');return[c,[a,b]];})));
const NA=new Set('review-key open-proxy import-zip open-native-settings open-native-appearance copy-archive-path choose-profile review-url'.split(' '));
const ER=[[/reenter_key/,'ai_reenter_key_for_new_url'],[/sha256_mismatch|sha256_unavailable/,'update_integrity_failed'],[/tar_extract_limit|tar_metadata_limit|refused_tar_|unsafe_tar_path|tar_path_escape|linux_installer_entry_missing|invalid_tar_entry_size|installer_asset_not_found/,'update_archive_unsafe'],[/ffmpeg_not_found|ffmpeg_missing/,'ffmpeg_not_found'],[/we_not_found|wallpaper_engine_missing/,'we_not_found'],[/open_archive_dir/,'open_archive_dir_failed'],[/host_busy/,'host_busy'],[/archive_in_progress|archive_busy|archive_scheduled/,'archive_busy'],[/watcher_required/,'watcher_required_win32_sidecar'],[/archive_spawn_failed|spawn_failed|watcher_handoff_failed/,'archive_spawn_failed'],[/timeout|timed_out|etimedout/,'timeout'],[/offline|bridge_unavailable|bridge_disposed/,'bridge_offline'],[/auth|unauth|forbidden|invalid_key/,'auth_invalid'],[/rate|quota|429/,'rate_limited'],[/proxy/,'proxy_error'],[/ssrf|blocked_url|untrusted/,'ssrf_blocked'],[/invalid_url|bad_url/,'invalid_url'],[/invalid_response/,'invalid_response'],[/http_error/,'http_error'],[/econn|enotfound|network|fetch/,'network_unreachable'],[/lock|ebusy|eperm_uninst/,'dlc_files_locked'],[/corrupt|integrity/,'dlc_integrity_failed'],[/dlc|pack|zip/,'dlc_download_failed'],[/host_bridge|anchor_missing|trigger_missing|appearance_nav_missing/,'host_bridge_unavailable'],[/profile_not_found|no_profile/,'profile_not_found'],[/eacces|eperm|enospc|erofs|config_write/,'config_write_failed']];
const mkD=(e)=>{if(!O(e)||isEr(e))return'';const st=+e.status||+e.httpStatus||0,u=S(e.upstreamMessage)?e.upstreamMessage:(S(e.detail)?e.detail:''),p=[];if(NF(st)&&st>=400)p.push('HTTP '+st);if(u.trim())p.push(u.replace(/sk-[A-Za-z0-9_-]{6,}|Bearer\s+\S+/gi,'***').replace(/\s+/g,' ').trim().slice(0,120));return p.join(': ');};
const infE=(e)=>{if(O(e?.humanError)&&EM[e.humanError.code])return e.humanError.code;if(e?.offline)return'bridge_offline';if(e?.timeout)return'timeout';const st=+e?.status||+e?.httpStatus||0;if(st===401||st===403)return'auth_invalid';if(st===429)return'rate_limited';const r=String(e?.code||e?.reason||e?.error||(S(e)?e:'')||'').trim().toLowerCase().replace(/-/g,'_');if(EM[r]&&(st<400||r!=='network_unreachable'))return r;if(st>=400)return'http_error';for(const[re,c]of ER)if(re.test(r))return c;return'unknown_error';};
function fmtE(e,loc,doc,win){
  const p=O(e?.humanError)?e.humanError:null,dt=mkD(e);
  if(p&&S(p.what)&&p.what.trim()){const c=EM[p.code]?p.code:infE(e),a=p.actionId||EM[c][0],w=p.what.trim(),y0=String(p.why||'').trim(),ac=String(p.action||'').trim(),y=dt&&!y0.includes(dt)?(y0?`${y0} (${dt})`:dt):y0,m0=p.message||[w,y,ac].filter(Boolean).join(' '),message=dt&&!m0.includes(dt)?`${m0} (${dt})`:m0;return{code:c,what:w,why:y,action:ac,actionId:a,message};}
  const c=infE(e),[a,bk]=EM[c],t=mkTr(loc||'en',{doc,win}),w=t(`er.${bk}.w`),y0=t(`er.${bk}.y`,''),y=dt?(y0?`${y0} (${dt})`:dt):y0,ac=t(`er.${bk}.a`,'');
  return{code:c,what:w,why:y,action:ac,actionId:a,message:[w,y,ac].filter(Boolean).join(' ')};
}
const AS=Object.freeze({'review-key':['ai','','ai-profiles-section'],'review-url':['ai','','ai-profiles-section'],'open-proxy':['system','general','sys-proxy-section'],'import-zip':['system','modules','dlc-offline-import'],'choose-profile':['ai','','ai-bindings-section']});
function runEA(id,o={}){
  const c=o?.ctx||o,w=dW(c?.win||o?.win),sh=w?.__agPrismDockShuttle||G.__agPrismDockShuttle,t0=AS[id];
  if(t0){sh?.open?.({tab:t0[0],subTab:t0[1],fieldId:t0[2]});return true;}
  const sObj=Fn(c?.toast)?c:(Fn(o?.toast)?o:null),st=o?.state||c?.state||o?.locale||'en',doc=o?.doc||c?.doc,tf=gT(c,st,doc,w);
  if(id==='open-native-settings'||id==='open-native-appearance'){const ac=id==='open-native-appearance'?'host-bridge-open-appearance':'host-bridge-open-settings',er=(e)=>{const x=O(e)&&(e.code||e.reason||e.error||e.humanError||e.offline||e.timeout)?e:{code:'host_bridge_unavailable'};if(Fn(c?.showHumanError))c.showHumanError(x);else sObj?.toast(String(fmtE(x,st,doc,w).message||tf('er.host.w')),'error');};try{Promise.resolve(Fn(c?.callDock)?c.callDock(ac,{}):cD(ac,{},w)).then((r)=>{if(r&&r.navigated===false&&r.openedSettings===true)sObj?.toast(tf('dock.ai.bridgeFallbackToast'),'info');else if(!r||(!r.ok&&!r.openedSettings))er(r);},er);}catch(e){er(e);}return true;}
  if(id==='copy-archive-path'){const dir=String(o?.archiveDir||'').trim();if(dir){const wt=w?.navigator?.clipboard?.writeText,warn=()=>{const l=tf('sysCopyPath','');sObj?.toast(l?`${l}: ${dir}`:dir,'warn');};if(!Fn(wt))warn();else try{Promise.resolve(wt.call(w.navigator.clipboard,dir)).then(()=>sObj?.toast(dir,'ok'),warn);}catch{warn();}}return true;}
  if((id==='retry'||id==='retry-uninstall')&&Fn(o?.onRetry)){o.onRetry();return true;}
  return false;
}
const AL=Object.freeze({'open-proxy':'sysProxySummary','import-zip':'sysDlcImportZip','open-native-settings':'sysOpenNativeSettings','open-native-appearance':'appNativeAppearBtn','copy-archive-path':'sysCopyPath','retry-uninstall':'errAct.retry'});
const eAL=(id,c,doc,win)=>{const tf=gT(c,c||'en',doc,win);return tf(AL[id]||`errAct.${id}`,tf('errAct.retry'));};
function shE(e,o={}){
  const c=o?.ctx||null,st=o?.state||c?.state||o?.locale||'en',d=o?.doc||c?.doc,w=o?.win||c?.win,he=fmtE(e,st,d,w),ad=String(o?.archiveDir||e?.archiveDir||'').trim();
  const okA=(he.actionId==='copy-archive-path'?!!ad:NA.has(he.actionId))||Fn(o?.onRetry)||Fn(o?.onAction);
  const acts=okA?[{label:eAL(he.actionId,c||st,d,w),primary:true,onClick:()=>(Fn(o?.onAction)?o.onAction(he.actionId,he):runEA(he.actionId,{ctx:c,win:w,onRetry:o?.onRetry,archiveDir:ad}))}]:[];
  const to={tone:o?.tone||'error',durationMs:o?.durationMs||6500,actions:acts};
  const msg=String(he.message||'');if(o?.toastLayer)sTst(o.toastLayer,msg,to,o);else c?.toast?.(msg,to);return he;
}
const fB=(n)=>{const v=+n;return!NF(v)||v<=0?'':v<1024?`${Math.round(v)} B`:v<1048576?`${(v/1024).toFixed(1)} KB`:v<1073741824?`${(v/1048576).toFixed(1)} MB`:`${(v/1073741824).toFixed(2)} GB`;};
async function disM(o={}){
  const c=o?.ctx||null,id=String(o?.moduleId||'').trim();if(!id)return{ok:false};
  const t=gT(c,c?.state),lb=o.moduleLabel||id,cd=Fn(c?.callDock)?c.callDock:(a,p)=>cD(a,p,c?.win),sl=id==='wallpaper'||id==='mascot'||id==='ai';
  let r;try{r=await cd('module-disable',{moduleId:id});}catch(e){shE(e,{ctx:c});return{ok:false};}
  if(!r||r.ok===false){shE(r||{error:'unknown_error'},{ctx:c});return{ok:false,res:r};}
  if(Fn(o.onAfterDisable))try{o.onAfterDisable(r);}catch{}
  c?.refresh?.(O(r.config)?{config:r.config}:{});
  if(sl&&c?.state?.activeTab===id)c?.switchTab?.(o.fallbackTab||c?.state?.lastCoreTab||'appearance','',{force:true});
  const acts=[];
  if(r.undoToken)acts.push({label:t('toastUndo'),primary:true,onClick:async()=>{const u=await cd('module-undo',{undoToken:r.undoToken}).catch((e)=>({ok:false,error:e?.message}));if(u&&u.ok!==false){c?.refresh?.(O(u.config)?{config:u.config}:{});if(sl)c?.switchTab?.(id,'',{force:true});if(Fn(o.onAfterUndo))try{o.onAfterUndo(u);}catch{}c?.toast?.(t('modRestored',{name:lb}),'ok');}else if(u?.code==='INVALID_UNDO_TOKEN')c?.toast?.(t('modUndoExpired'),'warn');else shE(u||{error:'unknown_error'},{ctx:c});}});
  if(sl||Fn(o.onCleanCache))acts.push({label:t('toastCleanCache'),onClick:()=>{if(!Fn(c?.openModal))return;const sz=fB(o.cacheBytes??r?.cacheSizeBytes??r?.memory?.cacheSizeBytes??0),cnt=+(o.cacheFiles??r?.cacheFiles??r?.memory?.cacheFiles??0),sl0=sz&&cnt>0?`${sz} / ${cnt}`:(sz||(cnt>0?String(cnt):'')),mt=t('modCleanCacheTitle',{name:lb});c.openModal({title:mt,body:t('modCleanCacheDesc'),confirmText:sl0?t('modCleanCacheConfirm',{size:sl0}):mt,cancelText:t('confirmCancel'),danger:true,onConfirm:async()=>{const cr=Fn(o.onCleanCache)?await o.onCleanCache():await cd('module-disable',{moduleId:id,clearCache:true});if(cr&&cr.ok!==false){c?.toast?.(t('modCacheCleared'),'ok');return true;}shE(cr||{error:'unknown_error'},{ctx:c});return false;}});}});
  c?.toast?.(t('modDisabledUndo',{name:lb}),{durationMs:6000,tone:'info',actions:acts});return{ok:true,res:r};
}
function bGh(a,b,c,d,e){
  let dk,rw,rg,cb,h;if(Fn(c)||(c===void 0&&O(d))){rw=a;rg=b;cb=c;h=d||{};dk=h.dockEl||null;}else{dk=a;rw=b;rg=c;cb=d;h=e||{};}
  if(!Fn(rg?.addEventListener))return()=>{};
  let ac=0,mv=0,gh=0,cm=0,sx=0,sy=0,st=0,rt=0;const ts=h.ghostTimers||new Set(),grp=()=>rw?.closest?.('.dock-group');
  const cl=()=>{gh=0;dk?.classList?.remove?.('is-ghosting','has-ghost-anchor');rw?.classList?.remove?.('is-ghost-anchor');grp()?.classList?.remove?.('has-ghost-anchor');};
  const sp=(id)=>{if(id){ct(id);ts.delete(id);}return 0;};
  const onD=(ev)=>{ac=1;mv=cm=0;sx=+ev?.clientX||0;sy=+ev?.clientY||0;rt=sp(rt);};
  const onM=(ev)=>{if(!ac||mv)return;const dx=(+ev?.clientX||0)-sx,dy=(+ev?.clientY||0)-sy;if(dx*dx+dy*dy<16)return;mv=1;st=setTimeout(()=>{ts.delete(st);st=0;if(!ac||h.isDestroyed?.()||(Fn(h.isOpen)&&!h.isOpen()))return;gh=1;dk?.classList?.add?.('is-ghosting','has-ghost-anchor');rw?.classList?.add?.('is-ghost-anchor');grp()?.classList?.add?.('has-ghost-anchor');},120);ts.add(st);};
  const onU=()=>{if(!ac)return;ac=0;st=sp(st);cm=1;try{cb?.(rg.value,rg);}catch{}if(gh){rt=setTimeout(()=>{ts.delete(rt);rt=0;cl();},180);ts.add(rt);}};
  const onC=()=>{if(cm){cm=0;return;}try{cb?.(rg.value,rg);}catch{}};
  const evs=[['pointerdown',onD],['pointermove',onM],['pointerup',onU],['pointercancel',onU],['change',onC]];
  for(const[ev,fn]of evs)rg.addEventListener(ev,fn);
  const cln=()=>{ac=0;st=sp(st);rt=sp(rt);cl();for(const[ev,fn]of evs)rg.removeEventListener(ev,fn);};
  h.tabCleanups?.push?.(cln);return cln;
}
function rRD(x,k,dV,oR){
  const st=x?.state||{},dv=dV!==void 0?dV:x?.defaultConfig?.[k],cur=st.config?.[k],md=cur!==void 0&&dv!==void 0&&!eqVal(cur,dv);
  const el=Fn(x?.el)?x.el:cEl(x?.doc),lb=gT(x,st)('btnResetDefault');
  return el('button',{type:'button',class:'dock-reset-dot reset-dot-btn dock-reset-btn'+(md?' is-modified':''),hidden:!md,title:`${lb}: ${String(dv??'')}`,'aria-label':`${lb} ${k}`,'data-reset-key':k,onClick:(ev)=>{ev?.stopPropagation?.();Fn(oR)?oR(dv,k):x?.patchConfig?.({[k]:dv});}},el('span',{class:'dot-icon','aria-hidden':'true',text:'\u21ba'}));
}
function rHT(d){
  const h=d?.documentElement;for(const k of['data-ag-cs-theme','data-theme','data-ag-cs-theme-override']){const v=h?.getAttribute?.(k);if(v==='light'||v==='dark')return v;}
  for(const n of[d?.body,h]){const c=n?.classList;if(!Fn(c?.contains))continue;if(c.contains('theme-light')||c.contains('light-theme')||c.contains('light'))return'light';if(c.contains('theme-dark')||c.contains('dark-theme')||c.contains('dark'))return'dark';}
  return'dark';
}
const rTh=(c,d)=>(c?.themeOverride==='dark'||c?.themeOverride==='light')?c.themeOverride:rHT(d);
function rTA(c={},d,w,io={}){
  const W=dW(w),D=dD(d,W),pl=c.palette==='claude'?'warm':(c.palette||'obsidian');
  return{theme:rTh(c,D),lang:rLang(c,D,W),accent:c.accentTone||'follow',darkTone:pl==='warm'?'warm':(pl==='host'?'host':'obsidian'),lightPaper:c.lightPreset==='alabaster'?'alabaster':'crystal',glass:c.performanceMode==='performance'?'solid':'',skin:'',agyDockManaged:!!(io?.agyDockManaged||W?.__agPrismAgyDockManaged||G.__agPrismAgyDockManaged||D?.documentElement?.getAttribute?.('data-agy-dock')==='1')};
}
const db=eD(dW());
const gCfg=(x)=>{if(!x)return{};if(Fn(x.getConfig))try{const c=x.getConfig();if(O(c))return c;}catch{}return x.state?.cfg||x.state?.config||x.cfg||x.config||{};};
const setCfg=(x,k,v,o)=>{if(Fn(x?.patchConfig))return Promise.resolve(x.patchConfig({[k]:v},o||{rerender:false}));/* CH20_ELIDE_START */const f=x?.setSetting||x?.updateSetting||x?.saveSetting;if(Fn(f))return Promise.resolve(f.call(x,k,v));try{gCfg(x)[k]=v;}catch{}try{G.__agPrismSetting?.(JSON.stringify({key:k,value:v}));}catch{}return Promise.resolve({ok:true});/* CH20_ELIDE_END */};
if(typeof window!=='undefined'&&window&&window!==G)try{if(!Fn(window.__agPrismDockResolve))window.__agPrismDockResolve=db.resolve;if(!window.__agPrismDockBridge)window.__agPrismDockBridge=db;}catch{}
return{normalizeLang:nLang,resolveLang:rLang,createTranslator:mkTr,createEl:cEl,callDock:cD,callWallpaper:cW,callRepo:cR,openModal:opM,closeModal:clM,hasOpenModal:hM,showToast:sTst,bindGhostSlider:bGh,renderResetDot:rRD,resolveHostTheme:rHT,resolveThemeAttrs:rTA,ensureDockBridge:eD,disposeWindowRpcs:dRpc,formatClientHumanError:fmtE,runHumanErrorAction:runEA,getErrorActionLabel:eAL,showHumanError:shE,formatBytes:fB,disableModuleWithUndo:disM,eqVal,sa,sas,isPrev,clearNode:cN,tx,callD:cD,callR:cR,gCfg,setCfg};
});
