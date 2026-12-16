(function(S){'use strict';
const T='[data-testid="model-selector-trigger"]',C='ag-pp-mini-keycap',K='__agPrismPeriodicStub',F='__agPeriodicFullLoaded',P='__agPeriodicPendingOpen',
B=' hydr1H bery4Be carb6C neon10Ne argo18Ar iron26Fe kryp36Kr xeno54Xe flasFL opusOP sonnSN haikHK clauCL gptGP codeCX',
fa={TRIGGER_SELECTOR:T,mountPeriodicPickerStub({root:R=S,doc:D=R?.document}={}){
let st='',la=0,tm=0,un;
const up=()=>!!R[F]&&destroy(1),
fT=(ev,n=ev?.target||ev)=>up()?null:(n?.closest?n:n?.parentNode)?.closest?.(T)||null,
add=(p,cl,tx,rf)=>{const e=D.createElement('span');e.className=cl;e.textContent=tx;return rf&&rf.parentNode===p?p.insertBefore(e,rf):p.appendChild(e)},
ga=(e,k)=>e.getAttribute(k)||'',sa=(e,k,v)=>e.setAttribute(k,v),qs=(e,s)=>e.querySelector(s),
mt=(s,m)=>{String(s||'').toLowerCase().replace(/\b[a-z]{3,4}/g,w=>{m=B.match(` ${w}(\\d*)([A-Z]\\w*)`)||m});return m},
paint=()=>{tm=0;if(up())return;for(const e of D.querySelectorAll(T)){try{
const tx=`${e.textContent} ${ga(e,'aria-label')}`.toLowerCase(),orch=/\borch(?:estrator)?\b|\u7f16\u6392|\u8c03\u5ea6\u5668/.test(tx);
let m=mt(tx,null);
if(orch&&!m){const g=R.__agPrismTelemetry,sn=g?.getSnapshotForBar?.(g.getBarForView?.(e)||e);m=mt(sn?.speed?.context?.model||sn?.speed?.model||D.getElementById?.('context-model')?.textContent,m)}
let b=qs(e,'.'+C);if(!m&&!orch){b?.remove();continue}
let[,z='',sym='OR']=m||[];if(orch&&m)sym='0\u00b7'+(z?(sym[1]?sym:z+sym):sym[0]+sym[1].toLowerCase());if(orch)z='';
const ic=qs(e,'[data-testid="model-selector-icon"]'),rf=ic&&ic.parentNode===e?ic.nextSibling:e.firstChild;
if(!b){b=add(e,C,'',rf);add(b,'ag-pp-mk-z',z);add(b,'ag-pp-mk-sym',sym)}
else{if(ic&&ic.parentNode===e?ic.nextSibling!==b:e.firstChild!==b)(rf?e.insertBefore(b,rf):e.appendChild(b));const zn=qs(b,'.ag-pp-mk-z'),sn=qs(b,'.ag-pp-mk-sym');if(zn&&zn.textContent!==z)zn.textContent=z;if(sn&&sn.textContent!==sym)sn.textContent=sym}
sa(b,'data-symbol',sym);z?sa(b,'data-z',z):b.removeAttribute('data-z');orch?sa(b,'data-aux-id','orchestrator'):b.removeAttribute('data-aux-id');
}catch{}}},
sc=()=>!st&&!up()&&!tm&&(tm=R.setTimeout(paint,99)),
mId=(p,e)=>p&&(p.pointerId==null||e?.pointerId==null||e.pointerId===p.pointerId),
onC=(e)=>{mId(R[P],e)&&delete R[P]},
onR=(e)=>{const p=R[P];mId(p,e)&&(p.releasedAt||=Date.now())-p.pointerDownAt<260&&(p.releasedEarly=!0,p.autoOpen=!1,p.relEv={clientX:e?.clientX||0,clientY:e?.clientY||0,pointerId:e?.pointerId??1,pointerType:e?.pointerType||'mouse'})},
onA=(tp)=>(ev)=>{if(ev.button||ev.ctrlKey||ev.metaKey||ev.altKey||ev.shiftKey)return;if(tp==='keydown'&&(ev.isComposing||ev.keyCode===229||!/^(Enter| |ArrowD)/.test(ev.key)))return;const tr=fT(ev),nw=Date.now();if(!tr||(tp!=='pointerdown'&&nw-la<2e3))return;la=nw;if(tp==='pointerdown')R[P]={trigger:tr,pointerDownAt:nw,pointerId:ev?.pointerId,autoOpen:true};R.__agPrismSetting?.(`{"action":"request-periodic-picker","reason":"${tp}"}`)},
evs=['pointerdown','click','keydown'].map(k=>[k,onA(k)]),
bind=(on)=>{const fn=on?'addEventListener':'removeEventListener';for(const[k,h]of evs)D[fn](k,h,true);D[fn]('pointerup',onR,true);D[fn]('pointercancel',onC,true);R[fn]?.('popstate',sc)},
destroy=(kp)=>{if(st)return 1;st='destroyed';R.clearTimeout(tm);bind(0);un?.();if(!kp&&!R[F])D.querySelectorAll('.'+C).forEach(n=>n.remove());delete R[K];return 1},
api={destroy,onHostTriggerChanged:sc,getStatus:()=>({status:st||'stub',mode:st==='upgraded'?'on':st?'off':'stub'})};
if(!D?.addEventListener||R[F])return(st=R[F]?'upgraded':'off'),api;
R[K]?.destroy?.();bind(1);
try{if(R.__agDomBus)un=R.__agDomBus.subscribe(sc,{filter:r=>r.type==='characterData'?!!r.target?.parentNode?.closest?.(T):r.attributeName==='aria-label'?!!r.target?.closest?.(T):[...r.addedNodes].some(n=>n.querySelector?.(T)||fT(n))});else{const mo=new R.MutationObserver(sc);mo.observe(D.body,{childList:true,subtree:true});un=()=>mo.disconnect()}}catch{}
paint();return(R[K]=api)}};
S[K+'Factory']=fa;if(typeof module==='object'&&module)module.exports=fa;
})(globalThis);
