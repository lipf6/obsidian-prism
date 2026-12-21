// Obsidian Prism Dock tab: 'mascot' (optional hideable pixel mascot squad + on-demand Star Tavern stage).
(function(r,f){const m=f();r.__agPrismDockModules=r.__agPrismDockModules||{};r.__agPrismDockModules.mascot=m;if(typeof window!=='undefined'&&window&&window!==r){window.__agPrismDockModules=window.__agPrismDockModules||{};window.__agPrismDockModules.mascot=m;}if(typeof module==='object'&&module.exports)module.exports=m;})(typeof globalThis!=='undefined'?globalThis:(typeof window!=='undefined'?window:this),function(){'use strict';
const BD='var(--hairline-strong,rgba(148,163,184,.26))',PK=['__agStar','Tavern','Panel'].join('');
const PS={off:{c:0,k:0,d:0,w:0,minis:false},crab:{c:1,k:1,d:0,w:0,minis:false},dual:{c:1,k:1,d:0,w:0,minis:false},minis:{c:1,k:1,d:0,w:0,minis:true},quad:{c:1,k:1,d:1,w:1,minis:false},'quad-minis':{c:1,k:1,d:1,w:1,minis:true}};
const SL='c|masRoleCrab|#d97757|249,115,22;k|masRoleCat|#947fd6|139,92,246;d|masRoleDragon|#d7dfef|226,232,240;w|masRoleWhale|#4e6fff|59,130,246;m|masRoleMinis|#fb923c|251,146,60'.split(';').map((s)=>{const[key,lk,hex,rayA]=s.split('|');return{key,lk,hex,rayA};});
let actCln=null,bondCln=null;
const gC=(c)=>gB(c)?.gCfg?gB(c).gCfg(c):/* CH20_ELIDE_START */(c?.state?.config||c?.state?.cfg||{})/* CH20_ELIDE_END */,gW=(c)=>c?.win||(typeof window!=='undefined'?window:null);
const gR=(c,k,pk)=>c?.[pk]||(typeof globalThis!=='undefined'?globalThis[k]:null)||gW(c)?.[k]||null;
const gK=(x)=>gR(x,'__agPrismDockUiKit','uiKit'),gB=(x)=>gR(x,'__agPrismDockBridges','bridges'),gSp=(x)=>gR(x,'__agPrismDockSpecimen','specimen');
const tr=(x,k,v)=>{let s=gB(x)?.tx?gB(x).tx(x,k,v):/* CH20_ELIDE_START */(typeof x?.t==='function'?x.t(k,v):k)/* CH20_ELIDE_END */;if(v&&typeof v==='object'&&typeof s==='string')for(const[a,b]of Object.entries(v))s=s.replaceAll(`{${a}}`,String(b??''));return s;};
const BOND_PETS=['clawd','cat','dragon','whale'],BOND_TH=[0,30,90,200,360];
const readBond=(x,snapOv)=>{
  const w=gW(x),bm=gR(x,'__agPrismMascotBond');
  let sp=snapOv&&typeof snapOv==='object'?snapOv:null;
  if(!sp){
    if(typeof bm?.readSnapshot==='function'){try{sp=bm.readSnapshot(w);}catch{}}
    if(!sp){try{const raw=w?.localStorage?.getItem?.('ag-prism:mascot-bond-v1');if(typeof raw==='string'&&raw)sp=JSON.parse(raw);}catch{}}
  }
  const total=Array.isArray(bm?.CODEX_CATALOG)&&bm.CODEX_CATALOG.length?bm.CODEX_CATALOG.length:18;
  const lvOf=(xp)=>{
    if(typeof bm?.resolveBondLevel==='function'){try{const r=bm.resolveBondLevel(xp);if(r&&Number.isFinite(Number(r.lv)))return Number(r.lv);}catch{}}
    const v=Number.isFinite(Number(xp))?Math.max(0,Number(xp)):0;let lv=1;
    for(let i=1;i<BOND_TH.length;i++)if(v>=BOND_TH[i])lv=i+1;
    return lv;
  };
  let lv=1,done=0;
  for(const k of BOND_PETS){const cLv=lvOf(sp?.pets?.[k]?.xp||0);if(cLv>lv)lv=cLv;}
  const cdx=sp?.codex&&typeof sp.codex==='object'?sp.codex:null;
  if(cdx)for(const rec of Object.values(cdx))if(rec&&typeof rec==='object'&&((Array.isArray(rec.p)&&rec.p.length>0)||(Number(rec.n)||0)>0))done+=1;
  return{lv,done,total};
};
const err=(x,e)=>x?.showHumanError?x.showHumanError(e):gB(x)?.showHumanError?.(e,{ctx:x});
const norm=(v)=>v===false?'off':v==='dual'?'crab':(typeof v==='string'&&v?v:'crab'),isStd=(v)=>/^(?:crab|minis|quad|quad-minis|off)$/.test(norm(v));
const parse=(r)=>{const k=norm(r);if(PS[k])return{...PS[k]};const m=/^r:(?:([ckdw][0-4](?:,[ckdw][0-4])*)?(\+m)?)$/.exec(k);if(!m)return{c:1,k:1,d:0,w:0,minis:false};const o={c:0,k:0,d:0,w:0,minis:!!m[2]};if(m[1])for(const t of m[1].split(','))if('ckdw'.includes(t[0])&&+t.slice(1)>0)o[t[0]]=1;return o;};
const enc=(s={})=>{const c=s.c>0?1:0,k=s.k>0?1:0,d=s.d>0?1:0,w=s.w>0?1:0,m=!!s.minis;if(!c&&!k&&!d&&!w&&!m)return'off';if(c&&k&&!d&&!w)return m?'minis':'crab';if(c&&k&&d&&w)return m?'quad-minis':'quad';return'r:'+[['c1',c],['k1',k],['d1',d],['w1',w]].filter((p)=>p[1]).map((p)=>p[0]).join(',')+(m?'+m':'');};
const apply=(x,v,o={})=>{try{if(typeof x?.patchConfig==='function'){const r=x.patchConfig({mascot:v},o);if(r?.catch)r.catch((e)=>err(x,e));return;}/* CH20_ELIDE_START */gR(x,'__agPrismDockStore','store')?.setConfigKey?.('mascot',v,x);/* CH20_ELIDE_END */}catch(e){err(x,e);}};
const disp=(cm=false)=>{const f=actCln;actCln=null;if(typeof f==='function')try{f(cm);}catch{}};
const isHid=(rt,x)=>{
  if(!rt||rt.isConnected===false||x?.state?.open===false)return true;
  const dk=rt.closest?.('.prism-dock');
  if(dk){if(dk.hidden||dk.classList?.contains?.('is-closed')||dk.classList?.contains?.('is-closing'))return true;const sh=dk.getRootNode?.()?.host;if(sh&&(sh.isConnected===false||sh.getAttribute?.('data-dock-open')==='0'))return true;}
  const he=x?.hostEl||rt.closest?.('[data-dock-open]');
  return(he&&(he.isConnected===false||he.hidden||he.getAttribute?.('data-dock-open')==='0'))||(!!(x?.hostEl||x?.shadow)&&!dk);
};
const geo=(x,M,id)=>{
  const pips=(id==='off'?['#64748b']:id.startsWith('quad')?['#d97757','#947fd6','#d7dfef','#4e6fff']:['#d97757','#947fd6']).map((hx)=>M(x,'span',{class:'prism-geo-pip',style:{display:'inline-block',width:id==='off'?'12px':'9px',height:id==='off'?'4px':'9px',borderRadius:id==='off'?'999px':'2px',background:hx}}));
  if(id.includes('minis'))for(let i=0;i<3;i++)pips.push(M(x,'span',{class:'prism-geo-mini',style:{display:'inline-block',width:'5px',height:'5px',borderRadius:'999px',background:'#fb923c'}}));
  return M(x,'div',{class:`prism-mascot-badge prism-mascot-badge-${id}`,'aria-hidden':'true',style:{display:'inline-flex',alignItems:'center',gap:'4px',padding:'5px 8px',borderRadius:'8px'}},pips);
};
const liteStage=(x,ih,syncR,onCl)=>{
  const kit=gK(x),M=kit.mk;
  const bs=SL.map((sl)=>M(x,'button',{type:'button',class:'dock-btn',text:tr(x,sl.lk),'data-testid':`prism-tavern-slot-${sl.key}`,'data-tavern-slot':sl.key,style:{border:`1px solid ${BD}`,borderRadius:'9px',fontSize:'11px'},on:{click:(e)=>{e?.stopPropagation?.();const nx=parse(gC(x).mascot);if(sl.key==='m')nx.minis=!nx.minis;else nx[sl.key]=nx[sl.key]>0?0:1;const en=enc(nx);apply(x,en,{rerender:false});sy();syncR(en);}}}));
  const sy=()=>{const r=parse(gC(x).mascot);SL.forEach((sl,i)=>{const on=sl.key==='m'?r.minis:r[sl.key]>0;bs[i].setAttribute('aria-pressed',on?'true':'false');bs[i].setAttribute('data-active',on?'1':'0');if(bs[i].style)Object.assign(bs[i].style,{borderColor:on?`rgba(${sl.rayA},.72)`:BD,background:on?`rgba(${sl.rayA},.16)`:'var(--recessed,rgba(148,163,184,.08))'});});};
  sy();
  const wr=M(x,'div',{class:'prism-tavern-stage','data-testid':'prism-star-tavern-stage',style:{display:'flex',flexDirection:'column',gap:'8px'}},[M(x,'div',{class:'prism-row-desc',text:tr(x,'masTavern2dNote')}),M(x,'div',{class:'prism-tavern-slots','data-testid':'prism-star-tavern-slots',style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(84px,1fr))',gap:'6px'}},bs)]);
  let mh=null;
  const dp=(cm=false)=>{if(cm&&mh?.close){const m=mh;mh=null;try{m.close();}catch{}}if(wr.parentNode===ih)try{wr.remove?.();}catch{}if(actCln===dp)actCln=null;try{onCl?.();}catch{}};
  actCln=dp;
  if(typeof x?.openModal==='function')mh=x.openModal({title:tr(x,'masTavernTitle'),content:wr,actions:[{label:tr(x,'masTavernClose'),variant:'primary',onClick:(c)=>c(true)}],onClose:()=>dp(false),onCancel:()=>dp(false)});
  else if(ih){kit.clr(ih);ih.appendChild(wr);ih.hidden=false;}
};
function renderMascot(ct,x){
  const kit=gK(x);if(!ct||!kit)return;disp(true);if(typeof bondCln==='function'){try{bondCln();}catch{}bondCln=null;}kit.clr(ct);
  const M=kit.mk,cur=()=>norm(gC(x).mascot),tc=kit.themeCaps?kit.themeCaps(x):/* CH20_ELIDE_START */{tid:'classic',mf:null,mas:true,hostLight:false}/* CH20_ELIDE_END */,tid=tc.tid,tmf=tc.mf,masSup=tc.mas;
  const rc=M(x,'div',{class:'prism-roster-chips'}),rh=M(x,'div',{class:'prism-row-desc',text:tr(x,'masRosterHint')});
  const rb=M(x,'div',{class:'prism-roster-badge','data-testid':'prism-mascot-lineup'},[M(x,'span',{class:'prism-row-label',text:tr(x,'masTavernLineup')}),rc,rh]);
  const ps='crab|masCrab|masCrabSub;minis|masMinis|masMinisSub;quad|masQuad|masQuadSub;quad-minis|masQuadMinis|masQuadMinisSub;off|masOff|masOffSub'.split(';').map((s)=>s.split('|'));
  const rst=kit.resetButton?kit.resetButton(x,{key:'mascot',defaultValue:'off',value:cur()}):/* CH20_ELIDE_START */x?.renderResetDot?.('mascot','off')/* CH20_ELIDE_END */;
  let cs=[];
  const syR=(raw)=>{
    const v=norm(raw),std=isStd(v),sp=parse(v);
    for(const c of cs){const a=std&&c.getAttribute('data-mascot-preset')===v;c.setAttribute('aria-checked',a?'true':'false');a?c.setAttribute('data-active','1'):c.removeAttribute('data-active');}
    kit.clr(rc);let n=0;
    for(const sl of SL){if(!(sl.key==='m'?sp.minis:sp[sl.key]>0))continue;n++;rc.appendChild(M(x,'span',{class:'prism-roster-chip',text:tr(x,sl.lk),'data-mascot-role':sl.key,style:{borderColor:sl.hex}}));}
    if(!n)rc.appendChild(M(x,'span',{class:'prism-roster-chip',text:tr(x,'masOff'),'data-mascot-role':'off'}));
    rh.hidden=std;if(rst){const md=v!=='off';rst.hidden=!md;rst.classList?.toggle?.('is-modified',md);}
  };
  cs=ps.map(([id,tk,sk])=>M(x,'button',{type:'button',class:'prism-mascot-card',role:'radio','data-mascot-preset':id,'data-prism-key':`mascot-${id}`,'data-field-id':`mascot-${id}`,on:{click:(e)=>{e?.stopPropagation?.();if(!masSup)return;syR(id);apply(x,id);}}},[geo(x,M,id),M(x,'span',{class:'prism-mascot-title',text:tr(x,tk)}),M(x,'span',{class:'prism-mascot-sub',text:tr(x,sk)})]));
  const gr=M(x,'div',{class:'mascot-grid',role:'radiogroup','aria-label':tr(x,'masGrpRoster'),'data-prism-key':'mascot','data-field-id':'mascot'},cs);
  syR(cur());
  const gS=kit.section(x,{id:'mascot-squad',title:tr(x,'masGrpRoster'),children:[rb,gr],attrs:{'data-prism-group':'mascot-squad','data-dock-section':'mascot-squad'}});
  const gh=gS.querySelector?.('.group-head'),gt=gh?.querySelector?.('.group-title');
  if(gh){const bb=M(x,'span',{class:'micro-badge is-warn',text:'Beta'});if(gt&&gt.parentNode===gh){gt.remove?.();gh.appendChild(M(x,'div',{class:'module-name-row'},[gt,bb]));}else gh.appendChild(bb);if(rst)gh.appendChild(rst);}

  let ld=false,oB=null;const ih=M(x,'div',{class:'prism-tavern-inline',hidden:true,'data-testid':'prism-mascot-tavern-inline'});
  const syBtn=()=>{if(!oB)return;const on=actCln!==null;oB.textContent=tr(x,on?'masTavernClose':'masTavernOpen');oB.classList?.toggle?.('is-active',on);oB.setAttribute('aria-pressed',on?'true':'false');};
  const closeSt=()=>{disp(true);kit.clr(ih);ih.hidden=true;syBtn();};
  const openSt=async(e,b)=>{
    e?.stopPropagation?.();if(!masSup||ld)return;
    if(actCln!==null){closeSt();return;}
    const bt=b||oB,gp=()=>gR(x,PK),ge=()=>gR(x,'__agStarTavernStage');
    if((!gp()?.openStage||!ge()?.createStage)&&typeof x?.callDock==='function'){ld=true;if(bt){bt.disabled=true;bt.textContent=tr(x,'masTavernOpening');}try{await x.callDock('mascot-stage-open',{});}catch{}ld=false;if(bt)bt.disabled=false;}
    if(isHid(rt,x)){syBtn();return;}
    const p=gp();
    if(p?.openStage){
      const w=gW(x),sw=w&&!w.requestAnimationFrame&&typeof setTimeout==='function'?new Proxy(w,{get(t0,p0,r0){if(p0==='requestAnimationFrame')return(fn)=>{const id=setTimeout(()=>fn(Date.now()),33);id?.unref?.();return id;};if(p0==='cancelAnimationFrame')return(id)=>clearTimeout(id);const v=Reflect.get(t0,p0,r0);return typeof v==='function'?v.bind(t0):v;}}):w;
      const h=p.openStage(sw===w?x:{...x,win:sw},{tr:(k)=>tr(x,k),parseRosterSpec:parse,encodeRosterSpec:enc,applyMascotConfig:apply,onRosterUpdated:syR,inlineFallbackHost:ih,onDispose:(fn)=>{if(actCln===fn)actCln=null;kit.clr(ih);ih.hidden=true;syBtn();}});
      if(h?.dispose)actCln=h.dispose;
    }else liteStage(x,ih,syR,()=>{kit.clr(ih);ih.hidden=true;syBtn();});
    syBtn();
  };
  oB=M(x,'button',{type:'button',class:'btn-primary prism-tavern-btn',text:tr(x,'masTavernOpen'),'data-dock-action':'open-star-tavern','data-testid':'prism-mascot-tavern-open','aria-pressed':'false',on:{click:(e)=>void openSt(e,oB)}});
  const aR=M(x,'div',{class:'ctrl-row prism-tavern-row','data-prism-control':'starTavernStage','data-prism-key':'mascot-tavern','data-field-id':'mascot-tavern'},[M(x,'div',{class:'ctrl-label-wrap'},[M(x,'p',{class:'ctrl-desc',text:tr(x,'masTavernHint')})]),M(x,'div',{class:'ctrl-action'},[oB])]);
  const gT=kit.section(x,{id:'mascot-tavern',title:tr(x,'masTavernTitle'),children:[aR,ih],attrs:{'data-prism-group':'mascot-tavern','data-dock-section':'mascot-tavern','data-testid':'prism-mascot-tavern-card'}});
  const fmtBond=(sm)=>{const r=tr(x,'masCodexSummary',sm);return r==='masCodexSummary'?`Lv.${sm.lv} · ${sm.done}/${sm.total}`:r;};
  const cdxSum=M(x,'div',{class:'prism-row-label prism-codex-summary',text:fmtBond(readBond(x)),'data-testid':'prism-mascot-codex-summary'});
  const cdxBtn=M(x,'button',{type:'button',class:'btn-subtle dock-btn prism-codex-btn',text:tr(x,'masCodexBtn'),'data-dock-action':'open-mascot-codex','data-testid':'prism-mascot-codex-open',on:{click:(e)=>{e?.stopPropagation?.();if(!masSup)return;const codexUi=gR(x,'__agPrismMascotCodexUi');if(typeof codexUi?.openCodex==='function')codexUi.openCodex({doc:x?.doc||ct?.ownerDocument,win:gW(x),openModal:x?.openModal,getLang:()=>x?.lang||gC(x).language||'en',uiText:(l)=>gR(x,'__agPrismDockI18n')?.packs?.[l]||null});else x?.toast?.(tr(x,'masCodexUnavailable'),'info');}}});
  const cdxRow=M(x,'div',{class:'ctrl-row prism-codex-card','data-prism-control':'mascotCodex','data-prism-key':'mascot-codex','data-field-id':'mascot-codex'},[M(x,'div',{class:'ctrl-label-wrap'},[cdxSum,M(x,'p',{class:'ctrl-desc',text:tr(x,'masCodexDesc')})]),M(x,'div',{class:'ctrl-action'},[cdxBtn])]);
  const gCdx=kit.section(x,{id:'mascot-codex',title:tr(x,'masCodexTitle'),children:[cdxRow],attrs:{'data-prism-group':'mascot-codex','data-dock-section':'mascot-codex','data-testid':'prism-mascot-codex-card'}});
  const wBond=gW(x);
  if(masSup&&typeof wBond?.addEventListener==='function'){
    const onBondEv=(ev)=>{cdxSum.textContent=fmtBond(readBond(x,ev?.detail?.snapshot));};
    wBond.addEventListener('ag-prism:mascot-bond-updated',onBondEv);
    let cleaned=false;
    const rmBond=()=>{if(cleaned)return;cleaned=true;try{wBond.removeEventListener?.('ag-prism:mascot-bond-updated',onBondEv);}catch{}if(bondCln===rmBond)bondCln=null;};
    bondCln=rmBond;
    x?.onTabCleanup?.(rmBond);
  }
  const db=M(x,'button',{type:'button',class:'prism-btn-danger-ghost',text:tr(x,'masDisableBtn'),'data-prism-action':'disable-mascot','data-mascot-disable':'1',on:{click:(e)=>{e?.stopPropagation?.();if(!masSup)return;closeSt();const fn=x?.disableModuleWithUndo?(o)=>x.disableModuleWithUndo(o):/* CH20_ELIDE_START */(o)=>gB(x)?.disableModuleWithUndo?.({ctx:x,...o})/* CH20_ELIDE_END */;void fn({moduleId:'mascot',moduleLabel:tr(x,'tabMascot'),fallbackTab:x?.state?.lastCoreTab||'appearance',onAfterDisable:closeSt});}}});
  const tpH=tr(x,'tpSwitchHint');
  const ft=M(x,'footer',{class:'prism-quiet-strip','data-prism-group':'mascot-footer','data-dock-section':'mascot-footer','data-prism-key':'mascot-disable','data-field-id':'mascot-disable'},[M(x,'p',{class:'prism-quiet-note',text:tr(x,'masFooterNote')+(tpH&&tpH!=='tpSwitchHint'?' · '+tpH:'')}),db]);
  const spM=gSp(x),bSnap=readBond(x),mCur=cur();
  const mSt=spM?.renderSwissStatusHeader?spM.renderSwissStatusHeader(x,{text:`${tr(x,'swStatMascotReady','Mascot Stage')} \u00b7 ${mCur==='off'?tr(x,'masOff'):tr(x,'masCrab')}`,meta:`Lv.${bSnap.lv} \u00b7 ${bSnap.done}/${bSnap.total}`,active:mCur!=='off',testId:'prism-mascot-status-bar'}):null;
  const rt=M(x,'div',{class:'prism-tab-body','data-prism-tab':'mascot'},[mSt,gS,gCdx,gT,ft].filter(Boolean));
  if(!masSup&&typeof kit.unsupportedStage==='function'){
    const thN=tmf?.name||(tid==='borealis'?tr(x,'appThemeBorealis','Borealis'):tid);
    const u=kit.unsupportedStage(x,{prefix:'mascot',themeId:tid,themeName:thN,title:tr(x,'masUnsupportedTitle'),desc:tr(x,'masUnsupportedDesc'),cta:tr(x,'wpUnsupportedCta'),hostLight:tc.hostLight});
    u.underlay.appendChild(rt);ct.appendChild(u.stage);return;
  }
  x?.renderSlots?.(rt,'mascot');ct.appendChild(rt);
}
function getMascotSearchItems(x){
  const gRst=tr(x,'masGrpRoster'),gCdx=tr(x,'masCodexTitle'),gTav=tr(x,'masTavernTitle'),gDis=tr(x,'masDisableBtn');
  return'crab|masCrab|masCrabSub|crab cat dual;minis|masMinis|masMinisSub|minis mini;quad|masQuad|masQuadSub|quad dragon whale;quad-minis|masQuadMinis|masQuadMinisSub|quad-minis full;off|masOff|masOffSub|off resting'.split(';').map((r)=>{const[id,tk,sk,kw]=r.split('|');return{id:`mascot:${id}`,tab:'mascot',key:'mascot',fieldId:`mascot-${id}`,sectionId:'mascot-squad',sectionLabel:gRst,section:gRst,value:id,group:'mascot-squad',title:tr(x,tk),description:tr(x,sk),selector:`[data-mascot-preset="${id}"]`,keywords:[...kw.split(' '),'mascot',id]};}).concat([
    {id:'mascot:codex',tab:'mascot',key:'mascot-codex',fieldId:'mascot-codex',sectionId:'mascot-codex',sectionLabel:gCdx,section:gCdx,group:'mascot-codex',title:gCdx,description:tr(x,'masCodexDesc'),selector:'[data-testid="prism-mascot-codex-open"]',keywords:'bond codex level xp mascot'.split(' ')},
    {id:'mascot:star-tavern',tab:'mascot',key:'mascot-tavern',fieldId:'mascot-tavern',sectionId:'mascot-tavern',sectionLabel:gTav,section:gTav,group:'mascot-tavern',title:gTav,description:tr(x,'masTavernDesc'),selector:'[data-testid="prism-mascot-tavern-open"]',keywords:'tavern stage star pixel mascot'.split(' ')},
    {id:'mascot:disable-tab',tab:'mascot',key:'mascot-disable',fieldId:'mascot-disable',sectionId:'mascot-footer',sectionLabel:gDis,section:gDis,group:'mascot-footer',title:gDis,description:tr(x,'masFooterNote'),selector:'[data-prism-action="disable-mascot"]',keywords:'disable hide cache mascot'.split(' ')},
  ]);
}
return{render:renderMascot,getSearchItems:getMascotSearchItems};
});
