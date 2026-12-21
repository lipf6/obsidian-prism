// Obsidian Prism Dock -- Consumer UI Primitives Kit (Pure DOM, zero HTML-sink writes, stacked segments, reset glyph)
(function(r,f){'use strict';const a=f(r);if(r)r.__agPrismDockUiKit=a;if(typeof globalThis!=='undefined'&&globalThis&&globalThis!==r)globalThis.__agPrismDockUiKit=a;if(typeof window!=='undefined'&&window&&window!==r)window.__agPrismDockUiKit=a;if(typeof module==='object'&&module.exports)module.exports=a;})(typeof globalThis!=='undefined'?globalThis:(typeof window!=='undefined'?window:this),function(G){'use strict';
const isO=(v)=>!!(v&&typeof v==='object'&&!Array.isArray(v)),isF=(v)=>typeof v==='function';
const gD=(x)=>isF(x?.createElement)?x:(x?.doc||x?.win?.document||(typeof document!=='undefined'?document:null));
const gS=(x)=>x?.store||G?.__agPrismDockStore||(typeof window!=='undefined'?window.__agPrismDockStore:null)||null;
const gB=(x)=>x?.bridges||G?.__agPrismDockBridges||(typeof window!=='undefined'?window.__agPrismDockBridges:null)||null;
const tx=(x,k,fb)=>{const f=gB(x)?.tx;if(isF(f))return f(x,k,fb);return(/* CH20_ELIDE_START */(()=>{if(isF(x?.t)){try{const r=x.t(k,fb);if(typeof r==='string'&&r.trim()&&r!==k)return r;}catch{}}return typeof fb==='string'?fb:String(k??'');})()/* CH20_ELIDE_END */)||'';};
const clr=(n)=>{const f=gB()?.clearNode;if(isF(f))return f(n);return/* CH20_ELIDE_START */(n&&(n.replaceChildren?n.replaceChildren():(n.textContent='')))/* CH20_ELIDE_END */;};
const SP=new Set('class className text textContent hidden disabled title type attrs props on'.split(' '));
const mk=(x,tg,o={},ch=[])=>{
  const p=isO(o)?o:(typeof o==='string'?{class:o,text:typeof ch==='string'||typeof ch==='number'?String(ch):void 0}:{}),d=gD(x),n=isF(x?.el)?x.el(tg):d?.createElement?.(tg);if(!n)return null;
  const c=p.class||p.className||'';if(c)n.className=c;
  const tx0=p.text!=null?p.text:p.textContent;if(tx0!=null&&tx0!=='')n.textContent=String(tx0);
  if(typeof p.hidden==='boolean'){n.hidden=p.hidden;p.hidden?n.setAttribute?.('hidden',''):n.removeAttribute?.('hidden');}
  if(p.disabled!==undefined){n.disabled=!!p.disabled;if(p.disabled)n.setAttribute?.('disabled','');else n.removeAttribute?.('disabled');}
  if(p.title!=null){n.title=String(p.title);n.setAttribute?.('title',String(p.title));}
  if(p.type!==undefined){n.type=String(p.type);n.setAttribute?.('type',String(p.type));}
  for(const[k,v]of Object.entries(p)){
    if(SP.has(k)||v==null||v===false)continue;
    if(k==='style'&&n.style){if(typeof v==='string')n.style.cssText=v;else if(isO(v))for(const[sk,sv]of Object.entries(v)){if(sk.startsWith('--'))n.style.setProperty?.(sk,String(sv??''));else n.style[sk]=sv;}}
    else if(k.startsWith('on')&&isF(v))n.addEventListener?.(k.slice(2).toLowerCase(),v);
    else if(k==='value'||k==='checked'||k==='selected'){n[k]=v;if(v===true&&k!=='value')n.setAttribute?.(k,'');}
    else n.setAttribute?.(k,v===true?'':String(v));
  }
  if(isO(p.attrs))for(const[k,v]of Object.entries(p.attrs))if(v!=null&&v!==false)n.setAttribute?.(k,v===true?'':String(v));
  if(isO(p.props))for(const[k,v]of Object.entries(p.props))if(v!==undefined)n[k]=v;
  if(isO(p.on))for(const[ev,fn]of Object.entries(p.on))if(isF(fn))n.addEventListener?.(ev,fn);
  if(Array.isArray(ch))for(const k of ch)if(k&&typeof k==='object')n.appendChild(k);
  return n;
};
const normO=(os)=>Array.isArray(os)?os.map((i)=>Array.isArray(i)?{value:String(i[0]??''),label:String(i[1]??i[0]??'')}:(isO(i)?{value:String(i.value??''),label:String(i.label??i.value??'')}:null)).filter(Boolean):[];
function shouldStackSegment(os){
  const ls=normO(os);if(!ls.length)return false;if(ls.length>=3)return true;
  let mw=0,tw=0,tl=0,hw=0;
  for(const o of ls){let w=0,s=o.label;for(let i=0;i<s.length;i++){if(s.charCodeAt(i)>0x7f){w+=2;hw=1;}else w++;}if(w>mw)mw=w;tw+=w;tl+=s.length;}
  return mw>=8||tw>=12||(!!hw&&tl>=6);
}
/* CH20_ELIDE_START */const bV=(v)=>v===true||v==='true'||v==='on'?true:(v===false||v==='false'||v==='off'?false:null),nNum=(v)=>typeof v==='number'?(Number.isFinite(v)?v:NaN):(typeof v==='string'&&v.trim()!==''?Number(v):NaN),eqFb=(a,b)=>{if(a==null||b==null)return a===b;if((typeof a==='number'&&!Number.isFinite(a))||(typeof b==='number'&&!Number.isFinite(b)))return false;if(a===b)return true;const ba=bV(a),bb=bV(b);if(typeof a==='boolean'||typeof b==='boolean'||(ba!==null&&bb!==null))return ba!==null&&ba===bb;if(typeof a==='number'||typeof b==='number'){const na=nNum(a),nb=nNum(b);return Number.isFinite(na)&&Number.isFinite(nb)&&Math.abs(na-nb)<=1e-6;}return false;};/* CH20_ELIDE_END */;
const eqV=(a,b,x)=>{const f=gB(x)?.eqVal;return isF(f)?f(a,b):(typeof eqFb==='function'?eqFb(a,b):a===b);};
const FR_OVR=/* CH20_ELIDE_START */{configVersion:2,homeRipple:false,ripple:'off',homeGlow:false,hiddenDockTabs:'wallpaper,mascot,ai',mascot:'off',convRipple:'off',features:{wallpaper:false,mascot:false,ai:false}}/* CH20_ELIDE_END */||0;
const rSt=(x,o)=>{
  const k=o.key||'',st=gS(x),sCfg=x?.state?.config||x?.state?.cfg||null,cfg=sCfg||st?.getState?.()?.config||null,fo=st?.FRESH_OVR||G?.__agPrismDockStore?.FRESH_OVR||FR_OVR;
  const dv=k&&!k.startsWith('wp.')&&Number(cfg?.configVersion)>=2&&fo&&Object.prototype.hasOwnProperty.call(fo,k)?fo[k]:(o.defaultValue!==undefined?o.defaultValue:(o.defVal!==undefined?o.defVal:(st&&k?st.getDefaultValue(k,o.slotKey):undefined)));
  if(typeof o.modified==='boolean')return{dv,md:o.modified};
  if(o.value!==undefined&&dv!==undefined)return{dv,md:!eqV(o.value,dv,x)};
  if(k&&!k.startsWith('wp.')&&isO(sCfg)&&sCfg[k]!==undefined&&dv!==undefined)return{dv,md:!eqV(sCfg[k],dv,x)};
  return st&&k?{dv,md:!!st.isModified(k,o.slotKey)}:{dv,md:false};
};
function resetButton(x,ko,da,oa){
  const o=isO(ko)?ko:{key:String(ko||''),defaultValue:da,onReset:oa},k=String(o.key||''),{dv,md}=rSt(x,o),isTw=/^zh[-_](?:tw|hk|mo|hant)/i.test(String(x?.state?.config?.language||'')),lb=o.label||tx(x,'btnResetDefault',isTw?'恢復預設':'恢复默认'),onR=isF(o.onReset)?o.onReset:null;
  return mk(x,'button',{type:'button',class:'dock-reset-btn dock-reset-dot reset-dot-btn'+(md?' is-modified':''),text:'\u21ba',hidden:!md,title:o.title||lb,attrs:{'aria-label':k?`${lb} ${k}`:lb,'data-reset-key':k||null,'data-testid':k?`prism-dock-reset-${k}`:null},on:{click(ev){ev?.stopPropagation?.();if(onR){onR(dv,k);return;}const st=gS(x);if(k==='themeOverride'){if(isF(x?.setThemeMode))return x.setThemeMode(dv);if(isF(st?.setThemeMode))return st.setThemeMode(dv,x);}if(isF(x?.patchConfig)&&k&&!k.startsWith('wp.'))return x.patchConfig({[k]:dv});if(st&&k)st.setConfigKey(k,dv,x);}}});
}
const lblBlk=(x,o)=>{
  const lk=[mk(x,'span',{class:o.labelClass||'ctrl-label',text:o.title||o.label||''})];
  if(o.reset!==false&&(o.key||o.resetKey||o.resetOpts)){const b=resetButton(x,isO(o.resetOpts)?o.resetOpts:{key:o.resetKey||o.key,defaultValue:o.defaultValue,value:o.value,modified:o.modified,slotKey:o.slotKey,onReset:o.onReset});if(b)lk.push(b);}
  const wk=[mk(x,'div',{class:o.labelLineClass||'ctrl-label-line'},lk)];
  if(o.desc)wk.push(mk(x,'div',{class:o.descClass||'ctrl-desc',text:o.desc}));
  if(o.overrideHint)wk.push(mk(x,'div',{class:'ctrl-override-hint',text:o.overrideHint,attrs:{'data-override-hint':'1'}}));
  return mk(x,'div',{class:o.labelWrapClass||'ctrl-label-wrap'},wk);
};
const wrapRow=(x,p,cls,ch)=>mk(x,'div',{class:cls,attrs:{'data-prism-control':p.controlAttr||p.key||null,'data-prism-key':p.prismKey||null,'data-field-id':p.fieldId||null,...(isO(p.attrs)?p.attrs:null)}},ch);
function section(x,o={}){
  const p=isO(o)?o:{},ks=[];
  if(p.title){const hk=[mk(x,'h3',{class:p.titleClass||'group-title',text:p.title})];if(p.meta)hk.push(mk(x,'span',{class:'group-meta',text:p.meta}));ks.push(mk(x,'div',{class:'group-head'},hk));}
  if(p.notice)ks.push(mk(x,'div',{class:'group-notice',text:p.notice}));
  if(Array.isArray(p.children))for(const c of p.children)if(c&&typeof c==='object')ks.push(c);
  return mk(x,'section',{class:p.className||(p.featured?'dock-group prism-card-featured':'dock-group'),attrs:{'data-dock-section':p.id||null,...(isO(p.attrs)?p.attrs:null)}},ks);
}
function toggleRow(x,o={}){
  const p=isO(o)?o:{},dis=!!p.disabled;let ck=!!p.checked;const sc=p.switchClass||'prism-switch';
  const sw=mk(x,'button',{type:'button',disabled:dis,class:ck?`${sc} is-on`:sc,attrs:{role:'switch','aria-checked':ck?'true':'false','aria-disabled':dis?'true':null,'aria-label':p.title||p.label||p.key||'','data-testid':p.testId||(p.key?`prism-dock-${p.key}-switch`:null)}});
  sw.addEventListener?.('click',(ev)=>{ev?.stopPropagation?.();if(dis||sw.disabled)return;const c=sw.getAttribute?.('aria-checked');ck=!(c==='true'||(c!=='false'&&ck));sw.setAttribute?.('aria-checked',ck?'true':'false');sw.classList?.toggle?.('is-on',ck);p.onChange?.(ck,sw);});
  return wrapRow(x,p,p.rowClass||'ctrl-row',[lblBlk(x,{...p,value:ck}),mk(x,'div',{class:p.ctrlClass||'ctrl-action'},[sw])]);
}
function segmentRow(x,o={}){
  const p=isO(o)?o:{},ls=normO(p.options),dis=!!p.disabled;let cur=String(p.value??'');
  const stk=p.stacked!==undefined?!!p.stacked:(p.autoStack?shouldStackSegment(ls):true),bc=p.rowClass||'ctrl-row',rc=stk&&!bc.split(/\s+/).includes('is-stacked')?`${bc} is-stacked`:bc,bb=p.btnClass||'seg-btn',ir=p.itemRole||'',bs=[];
  const sy=(v)=>{cur=String(v);for(const b of bs){const a=b.getAttribute?.('data-value')===cur;b.classList?.toggle?.('is-active',a);b.setAttribute?.(ir==='radio'?'aria-checked':'aria-pressed',a?'true':'false');a?b.setAttribute?.('data-active','1'):b.removeAttribute?.('data-active');}};
  const sc0=p.segClass||'seg-group',seg=mk(x,'div',{class:dis?`${sc0} is-disabled`:sc0,attrs:{role:p.role||'group','aria-label':p.title||p.label||p.key||'','aria-disabled':dis?'true':null,'data-dock-setting':p.settingAttr||null,'data-seg-count':String(ls.length)}});
  for(const it of ls){
    const a=it.value===cur,at={'data-value':it.value,'data-testid':p.testIdPrefix?`${p.testIdPrefix}-${it.value}`:(p.key?`prism-dock-${p.key}-${it.value}`:null)};
    if(ir==='radio'){at.role='radio';at['aria-checked']=a?'true':'false';}else at['aria-pressed']=a?'true':'false';if(a)at['data-active']='1';
    const b=mk(x,'button',{type:'button',disabled:dis,class:a?`${bb} is-active`:bb,text:it.label,attrs:at,on:{click(ev){ev?.stopPropagation?.();if(dis||b.disabled)return;if(p.skipSame&&it.value===cur)return;sy(it.value);p.onChange?.(it.value,b);}}});
    bs.push(b);seg.appendChild(b);
  }
  return wrapRow(x,p,rc,[lblBlk(x,{...p,value:cur}),p.ctrlClass?mk(x,'div',{class:p.ctrlClass},[seg]):seg]);
}
function sliderRow(x,o={}){
  const p=isO(o)?o:{},fmt=isF(p.format)?p.format:(v)=>String(v),ve=mk(x,'span',{class:'prism-slider-val',text:fmt(p.value)});
  const re=mk(x,'input',{class:'prism-range',disabled:!!p.disabled,props:{type:'range',min:String(p.min??0),max:String(p.max??100),step:String(p.step??1),value:String(p.value??0)},attrs:{'aria-label':p.title||p.label||p.key||'','data-testid':p.testId||(p.key?`prism-slider-${p.key}`:null)}});
  re.addEventListener?.('input',()=>{const n=+re.value;ve.textContent=fmt(n);p.onInput?.(n,re);});
  re.addEventListener?.('change',()=>{const n=+re.value;ve.textContent=fmt(n);p.onCommit?.(n,re);});
  const row=wrapRow(x,p,p.rowClass||'prism-row prism-slider-row',[mk(x,'div',{class:'prism-slider-head'},[lblBlk(x,{...p,labelWrapClass:'prism-row-title-wrap',labelLineClass:'prism-row-title-line',labelClass:'prism-row-label'}),ve]),re]);
  if(p.bindGhost&&isF(x?.bindGhostSlider))x.bindGhostSlider(row,re,(v)=>p.onCommit?.(+v,re));
  return row;
}
function selectRow(x,o={}){
  const p=isO(o)?o:{},ls=normO(p.options),cur=String(p.value??''),dis=!!p.disabled;
  const bc=p.rowClass||'ctrl-row',rc=p.stacked&&!bc.split(/\s+/).includes('is-stacked')?`${bc} is-stacked`:bc;
  const sel=mk(x,'select',{class:p.selectClass||'prism-select',disabled:dis,attrs:{'aria-label':p.title||p.label||p.key||'','aria-disabled':dis?'true':null,'data-testid':p.testId||(p.key?`prism-dock-${p.key}-select`:null)}},ls.map((i)=>mk(x,'option',{text:i.label,props:{value:i.value,selected:i.value===cur},attrs:{value:i.value}})));
  sel.value=cur;sel.addEventListener?.('change',(ev)=>{if(dis||sel.disabled)return;p.onChange?.(ev?.target?String(ev.target.value):String(sel.value),sel);});
  return wrapRow(x,p,rc,[lblBlk(x,{...p,value:cur}),p.stacked?sel:mk(x,'div',{class:p.ctrlClass||'ctrl-action'},[sel])]);
}
function actionRow(x,o={}){
  const p=isO(o)?o:{},b=mk(x,'button',{type:'button',class:p.buttonClass||'btn-subtle',text:p.buttonLabel||'',attrs:{'data-dock-action':p.action||null,'data-testid':p.testId||null},on:{click:(ev)=>p.onClick?.(ev,b)}});
  return wrapRow(x,p,p.rowClass||'ctrl-row',[lblBlk(x,{...p,reset:false}),mk(x,'div',{class:p.ctrlClass||'ctrl-action'},[b])]);
}
function createSubTabs(a,b,c,d){
  const lc=!Array.isArray(a),x=lc?a:(d||null),its=Array.isArray(lc?b:a)?(lc?b:a):[];let cur=String((lc?c:b)??(its[0]?.id||''));
  const onC=isF(lc?d:c)?(lc?d:c):null,bs=new Map(),bar=mk(x,'div',{class:'dock-subtabs',attrs:{role:'tablist'}});
  const setActive=(id)=>{cur=String(id||'');for(const[k,bt]of bs){const on=k===cur;bt.classList?.toggle?.('is-active',on);bt.setAttribute?.('aria-selected',on?'true':'false');}};
  for(const i of its){if(!isO(i)||!i.id)continue;const id=String(i.id),on=id===cur,bt=mk(x,'button',{type:'button',class:on?'dock-subtab-btn is-active':'dock-subtab-btn',text:String(i.label||id),attrs:{role:'tab','data-subtab':id,'aria-selected':on?'true':'false','data-testid':i.testId||`prism-subtab-${id}`},on:{click(ev){ev?.stopPropagation?.();if(id===cur)return;setActive(id);onC?.(id,bt);}}});bs.set(id,bt);bar.appendChild(bt);}
  bar.setActive=setActive;return bar;
}
function createHumanErrorCard(a,b,c,d){
  const ef=isO(a)&&('what'in a||'message'in a||'code'in a||'humanError'in a),x=ef?(c||null):a,raw=ef?a:b,onA=isF(ef?b:c)?(ef?b:c):null;
  const opt=isO(d)?d:(ef?(isO(c)?c:null):(!isF(c)&&isO(c)?c:null)),onD=isF(opt?.onDismiss)?opt.onDismiss:(isF(x?.onDismiss)?x.onDismiss:null);
  const br=gB(x);
  const he=br?.formatClientHumanError?br.formatClientHumanError(raw,x?.state||'en',gD(x),x?.win):{what:String(raw?.what||tx(x,'er.gen.w','')),why:String(raw?.why||''),action:String(raw?.action||''),actionId:raw?.actionId||'retry'};
  const clLbl=tx(x,'actClose','Close');
  let card=null;
  const clB=mk(x,'button',{type:'button',class:'dock-human-error-close',text:'\u00d7',title:clLbl,attrs:{'aria-label':clLbl,'data-error-dismiss':'1'},on:{click(ev){ev?.stopPropagation?.();try{card?.remove?.();}catch{}try{onD?.();}catch{}}}});
  const ks=[mk(x,'div',{class:'dock-human-error-head'},[mk(x,'div',{class:'err-what',text:he.what}),clB]),he.why?mk(x,'div',{class:'err-why',text:he.why}):null,he.action?mk(x,'div',{class:'err-action',text:he.action}):null].filter(Boolean);
  if(he.actionId&&(onA||/^(?:review-key|open-proxy|import-zip|open-native-settings|open-native-appearance|copy-archive-path|choose-profile|review-url)$/.test(he.actionId))){
    ks.push(mk(x,'div',{class:'dock-human-error-foot'},[mk(x,'button',{type:'button',class:'btn-subtle dock-btn-sm',text:br?.getErrorActionLabel?br.getErrorActionLabel(he.actionId,x||'en',gD(x),x?.win):tx(x,'errAct.retry',''),attrs:{'data-error-action':he.actionId},on:{click(ev){ev?.stopPropagation?.();if(onA)onA(he.actionId,he);else br?.runHumanErrorAction?.(he.actionId,{ctx:x});}}})]));
  }
  card=mk(x,'div',{class:'dock-human-error',attrs:{role:'alert','data-error-code':he.code||''}},ks);
  return card;
}
function loadErrCard(x,err,onRty,tid,rTid){
  const c=createHumanErrorCard(x,err,(id)=>{if(id==='retry')onRty?.();});
  if(tid)c.setAttribute?.('data-testid',tid);
  const b=c.querySelector?.('[data-error-action="retry"]')||c.querySelector?.('button');
  if(b&&rTid)b.setAttribute?.('data-testid',rTid);
  return c;
}
const el=(d)=>(tg,cl,s,at,ks)=>{const aS=Array.isArray(s),aA=Array.isArray(at);return mk(d,tg,{...(cl?{class:cl}:0),...(!aS&&s!=null&&s!==''?{text:s}:0),...(aS||aA?0:at)},aS?s:(aA?at:ks));};
const seg=(ux,t,k,tk,lc,os,v,fn)=>segmentRow(ux,{key:k,reset:false,title:t(tk),value:v,options:os.split(' ').map((p)=>{const[a,b]=p.split(':');return[a,t(b)];}),rowClass:'dock-row',labelWrapClass:'dock-row-info',labelClass:lc,segClass:'dock-segment',btnClass:'dock-seg-btn',role:'radiogroup',itemRole:'radio',settingAttr:k,skipSame:1,onChange:fn});
const sw=(ux,t,rc,tk,ck,act,fn)=>{const r=toggleRow(ux,{reset:false,title:t(tk),checked:ck,rowClass:rc,labelWrapClass:'dock-row-info',labelClass:'dock-row-title',switchClass:'dock-switch',onChange:fn});r.querySelector?.('[role="switch"]')?.setAttribute?.('data-dock-action',act);return r;};
function themeCaps(x){
  const st=x?.state||{},c=gB(x)?.gCfg?.(x)||st.config||st.cfg||{},tid=String(c.themeId||st.themeId||'classic').trim().toLowerCase()||'classic',m=st.themeManifest;
  const mf=tid==='classic'?{id:tid,capabilities:{supportsWallpaper:true,supportsMascot:true}}:(tid==='borealis'?{id:tid,name:'Borealis',capabilities:{supportsWallpaper:false,supportsMascot:false}}:(isO(m)&&(!m.id||String(m.id).trim().toLowerCase()===tid)?m:{id:tid,name:tid,capabilities:{}}));
  const cp=mf?.capabilities,wp=tid==='classic'||cp?.supportsWallpaper===true,mas=tid==='classic'||cp?.supportsMascot===true;
  const ov=String(c.themeOverride||'').toLowerCase(),th=ov==='light'||ov==='dark'?ov:String(st.resolvedTheme||st.hostTheme||st.theme||'').toLowerCase();
  let hostLight=th==='light';
  if(!hostLight&&th!=='dark')try{hostLight=gD(x)?.documentElement?.getAttribute?.('data-ag-cs-theme')==='light';}catch{}
  return{tid,mf,wp,mas,hostLight,sig:`${tid}:${+wp}:${+mas}`};
}
function unsupportedStage(x,o={}){
  const p=o.prefix||'wp',tid=String(o.themeId||'borealis'),uT=String(o.title||''),lt=o.hostLight?' is-light':'',dt=(s)=>({'data-testid':`prism-${p}-unsupported-${s}`});
  const underlay=mk(x,'div',{class:`dock-unsup-underlay ${p}-unsupported-underlay`,'aria-hidden':'true',inert:''});
  const card=mk(x,'div',{class:`dock-card dock-unsup-card ${p}-unsupported-card${lt}`,attrs:dt('card')},[
    mk(x,'span',{class:'micro-badge',text:String(o.themeName||tid),attrs:dt('theme')}),
    mk(x,'h3',{text:uT,attrs:dt('title')}),
    mk(x,'p',{class:'ctrl-desc',text:String(o.desc||''),attrs:dt('desc')}),
    mk(x,'button',{type:'button',class:'btn-primary dock-btn-sm',text:String(o.cta||''),attrs:dt('go-themes'),on:{click:(ev)=>{ev?.stopPropagation?.();x?.switchTab?.('themes');}}}),
  ]);
  const scrim=mk(x,'div',{class:`dock-unsup-scrim ${p}-unsupported-scrim${lt}`,attrs:{role:'region','aria-label':uT,...dt('scrim')}},[card]);
  const stage=mk(x,'div',{class:`dock-unsup-stage ${p}-unsupported-stage`,attrs:{'data-theme-id':tid,...dt('stage')}},[underlay,scrim]);
  return{stage,underlay,scrim,card};
}
return Object.freeze({section,toggleRow,segmentRow,sliderRow,selectRow,actionRow,resetButton,shouldStackSegment,createSubTabs,createHumanErrorCard,loadErrCard,themeCaps,unsupportedStage,mk,clr,el,seg,sw});
});
