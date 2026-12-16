// Pulse Popover 3-Tier Layout, 280ms Long-Press Drag Reorder & Gear Dock Entry (Channel 13)
(function(R,F){const A=F(R);if(R)R.__agCsPulseCardLayout=A;if(typeof window!=="undefined"&&window&&window!==R)window.__agCsPulseCardLayout=A;if(typeof module==="object"&&module.exports)module.exports=A})(typeof globalThis!=="undefined"?globalThis:typeof window!=="undefined"?window:this,function(G){"use strict";
const F=Object.freeze,Z=s=>s.split("|"),SK="agCs.pulseCardLayout.v1",CMK="agCs.pulseCacheMode.v1",SA="data-ag-cs-pulse-layout-style",HM=280,DP="data-pvl-",HD="hidden",DW="data-warn",SP="span",DV="div",AV="avg",SC="section",DK="model";
const KP=F(Z("speed|ttft|cache")),BI=F(Z("ctx|perf|quota")),II=F(Z("model|comp|speed|ttft|cache|subagents"));
// Canonical 11 locales: zh-CN, zh-TW, en, ja, ko, es, fr, de, tr, vi, pt-BR
const L=F(Object.fromEntries("gearTip:遥测设置|遙測設定|Telemetry Settings|テレメトリ設定|텔레메트리 설정|Telemetría|Télémétrie|Telemetrie|Telemetri|Cài đặt telemetry|Config. telemetria~speed:速率||Speed|速度|속도|Velocidad|Débit|Tempo|Hız|Tốc độ|Vazão~ttft:首字||TTFT|初回|첫토큰|TTFT|||||~cache:缓存|快取|Cache|キャッシュ|캐시|Caché|Cache||Önbellek|Cache|~used:已用||used|使用|사용|usado|utilisé|belegt|dolu|đã dùng|usado~free:剩余|剩餘|free|残り|여유|libre||frei|boş|trống|livre~sys:系统|系統|System|システム|시스템|Sist.|Syst.|System|Sistem|Hệ thống|Sist.~msg:消息|訊息|Messages|会話|메시지|Mensajes|Messages|Nachr.|Mesaj|Tin nhắn|Mens.~tool:工具||Tools|ツール|도구|Herram.|Outils|Tools|Araç|Công cụ|Ferram.~cum:累计|累計|cum|累計|누적|acum.|cum.|ges.|topl.|tổng|acum.~avg:均值||avg|平均|평균|prom.|moy.|Ø|ort.|TB|méd.~lat:单轮|單輪|Latest|直近|최근|Últ.|Dern.|Aktuell|Son|Gần nhất|Rec.~avgM:均值||Avg|平均|평균|Prom.|Moy.|Ø|Ort.|TB|Méd.".split("~").map(x=>{const i=x.indexOf(":");let p="";return[x.slice(0,i),F(Z(x.slice(i+1)).map(c=>(p=c||p)))]})));
const M=Math,iT=(v,t)=>typeof v===t,iF=v=>iT(v,"function"),iB=v=>iT(v,"boolean"),iS=v=>iT(v,"string"),iO=v=>!!(v&&iT(v,"object")),iN=v=>iT(v,"number")&&Number.isFinite(v),stM=new WeakMap(),cT=(f,b)=>{try{return f()}catch{return b}};
const scOf=w=>(w||G)?.__agCsTelemetrySpeedCard||G?.__agCsTelemetrySpeedCard;
const dK=n=>!iN(n)||n<0?"—":n>=1e6?+(n/1e6).toFixed(1)+"M":n>=1e3?+(n/1e3).toFixed(1)+"k":""+M.round(n),dF=s=>iN(s)&&s>=0?s.toFixed(s<10?2:1)+"s":"—";
const lI=(r,w)=>scOf(w)?.localeIndex?.(r,w)??2;
const tr=(k,i)=>L[k]?.[i]||L[k]?.[2]||k,mM=(k,o)=>Object.fromEntries(k.map(x=>[x,iB(o?.[x])?o[x]:!0]));
const pO=r=>{const ls=Array.isArray(r)?r:iS(r)&&r.trim()?r.split(","):0,o=[];if(!ls)return null;for(const x of ls){const d=(""+(x||"")).trim().toLowerCase();BI.includes(d)&&!o.includes(d)&&o.push(d)}return o.length?(BI.forEach(d=>!o.includes(d)&&o.push(d)),o):null};
const dP=()=>({order:[...BI],blocks:mM(BI),items:mM(II)}),nP=r=>{if(!iO(r))return dP();const b=mM(BI,r.blocks),it=mM(II,r.items);b.perf=KP.some(k=>it[k])&&b.perf;if(!b.ctx&&!b.quota&&!b.perf)b.ctx=!0;return{order:pO(r.order)||[...BI],blocks:b,items:it}};
const ldP=g=>cT(()=>nP(JSON.parse(g?.getItem?.(SK))),dP()),svP=(g,p)=>cT(()=>g?.setItem?.(SK,JSON.stringify(p)));
const ldM=g=>cT(()=>g?.getItem?.(CMK)===AV?AV:"latest","latest"),svM=(g,m)=>cT(()=>g?.setItem?.(CMK,m));

// 100% ASCII CSS
const CSS=`#context-card[data-pvl="1"][data-ag-pulse-vial-mode="vial"]{width:min(436px,calc(100vw - 24px))!important;padding:13px 15px 14px 128px!important;min-height:242px!important}#context-card[data-pvl="1"][data-ag-pulse-vial-mode="bar"]{width:min(324px,calc(100vw - 24px))!important;padding:13px 15px 14px!important}#context-card[data-pvl="1"]>:is(#context-summary,#context-tokens,dl:not(.stats-grid)),#context-card[data-pvl="1"] .pv-bw .pv-tl,:is(.pvl-blk,.pvl-model,.pvl-msel,.pvl-mbadge,.pvl-comp,.pvl-leg-tip,.pvl-leg-dots,.pvl-kpi)[hidden]{display:none!important}#context-card[data-pvl="1"] #context-note[data-ag-ak="1"]{display:block!important;margin:8px 0 0;font-size:10.5px;opacity:.85}#context-card[data-pvl="1"] .pv-bw{margin:0}#context-card[data-pvl="1"] .pv-qt{margin-top:0!important;padding:0!important;border-top:0}#context-card[data-pvl="1"] .pv-rail{width:104px!important;top:11px;bottom:11px;left:11px}.pvl-gear-btn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border-radius:6px;border:1px solid var(--b);background:var(--ct);color:var(--ch);cursor:pointer}.pvl-gear-btn:hover{color:var(--f);border-color:var(--ac)}.pvl-deck,.pvl-blk,.pvl-comp,.pvl-kpi{display:flex;flex-direction:column}.pvl-deck{gap:11px;margin-top:2px}.pvl-blk{gap:7px;position:relative;border-radius:9px;touch-action:pan-y;transition:transform .16s,opacity .16s}.pvl-blk[data-sep="1"]{padding-top:10px;border-top:1px solid var(--d);border-radius:0}.pvl-blk[data-pvl-arm="1"]{transform:scale(.992);opacity:.94}.pvl-deck[data-pvl-dragging="1"] .pvl-blk:not([data-pvl-drag="1"]){opacity:.74}.pvl-blk[data-pvl-drag="1"]{z-index:6;cursor:grabbing;transform:translate3d(0,var(--pvl-dy,0px),0) scale(1.018);border-radius:10px;padding:8px 10px;margin:-8px -10px;border:1px solid var(--ac);background:var(--bg,#141722);box-shadow:0 12px 28px -8px rgba(0,0,0,.5)}.pvl-pct,.pvl-sub,.pvl-tok,.pvl-leg,.pvl-kv{font-variant-numeric:tabular-nums}.pvl-sub,.pvl-tok,.pvl-ld,.pvl-kl,.pvl-kv,.pvl-mtxt,.pvl-msel,.pvl-leg-tip{white-space:nowrap}.pvl-mtxt,.pvl-msel,.pvl-leg-tip,.pvl-kv{overflow:hidden;text-overflow:ellipsis}.pvl-ctx-top,.pvl-leg{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.pvl-leg{align-items:center;min-height:15px;font-size:10.5px;color:var(--mu)}.pvl-ctx-l,.pvl-kv,.pvl-leg-dots,.pvl-ld{display:inline-flex;align-items:baseline}.pvl-leg-dots,.pvl-ld{align-items:center}.pvl-ctx-l{gap:6px;min-width:0;flex-wrap:wrap}.pvl-pct{font:600 20px/1.05 var(--ui);letter-spacing:-.03em;color:var(--f)}.pvl-pct[data-warn="1"],.pvl-kpi[data-warn="1"] .pvl-kv,.pvl-model[data-mismatch="1"] .pvl-mtxt{color:var(--wn,#f59e0b)}.pvl-pct[data-warn="2"],.pvl-kpi[data-warn="2"] .pvl-kv{color:var(--er,#f87171)}.pvl-sub{font-size:11px;color:var(--mu)}.pvl-tok{font:500 11px/1.2 var(--mo);color:var(--lb)}.pvl-model{display:flex;align-items:center;gap:6px;min-width:0;font:500 11.5px/1.3 var(--ui);color:var(--ch)}.pvl-mdot{width:5px;height:5px;border-radius:999px;background:var(--ac);flex:none}.pvl-model[data-mismatch="1"]{flex-wrap:wrap;row-gap:3px}.pvl-model[data-mismatch="1"] .pvl-mdot{background:var(--wn,#f59e0b)}.pvl-msel{color:var(--mu);font-size:10.5px;flex:1 1 calc(100% - 14px)}.pvl-mbadge{color:#f59e0b;background:#f59e0b26;border:1px solid #f59e0b5c;border-radius:4px;padding:0 4px;font:600 9.5px/1.3 var(--ui);flex:none}.pvl-mtxt{min-width:0;flex:1 1 0}.pvl-comp{gap:5px}.pvl-leg-dots{gap:10px;flex-wrap:wrap}.pvl-ld{gap:4px}.pvl-ld i{width:6px;height:6px;border-radius:999px;background:var(--ldc,var(--ac))}.pvl-leg-tip{color:var(--ch);font-weight:500}.pvl-kpis{display:flex;border-radius:8px;border:1px solid var(--b);background:var(--ct);overflow:hidden}.pvl-kpi{flex:1 1 auto;gap:2px;padding:7px 9px;min-width:0}.pvl-kpi~.pvl-kpi{border-left:1px solid var(--d)}.pvl-kpi[data-pvl-kpi="cache"]{cursor:pointer;transition:background .14s}.pvl-kpi[data-pvl-kpi="cache"]:hover{background:color-mix(in srgb,var(--ac) 8%,#0000)}.pvl-kpi[data-pvl-kpi="cache"]:focus-visible{outline:1.5px solid var(--ac);outline-offset:-1.5px}.pvl-kpi[data-warn="1"]{background:color-mix(in srgb,var(--wn,#f59e0b) 9%,#0000)}.pvl-kpi[data-warn="2"]{background:color-mix(in srgb,var(--er,#f87171) 12%,#0000)}.pvl-kl{font:500 10.5px/1.2 var(--ui);color:var(--mu)}.pvl-kv{gap:3px;font:600 13px/1.2 var(--ui);color:var(--f)}.pvl-kv small{font:400 10px/1 var(--ui);color:var(--mu)}:host([data-pv-light="1"]) .pvl-kpis{background:rgba(15,23,42,.025)}:host([data-pv-light="1"]) .pvl-blk[data-pvl-drag="1"]{background:#fff}:host([data-pv-light="1"]) .pvl-mbadge{color:#b45309;background:#d9770624;border-color:#b4530961}:host([data-pv-light="1"]) .pvl-model[data-mismatch="1"] .pvl-mtxt{color:#b45309}:host([data-pv-motion="off"]) .pvl-blk{transition:none!important}@media (prefers-reduced-motion:reduce){:host(:not([data-pv-ignore-rm="1"])) .pvl-blk{transition:none!important}}`;

const tx=(e,v)=>{if(e)e.textContent=""+v},ga=(e,k)=>e?.getAttribute?.(k),sa=(e,k,v)=>e?.setAttribute?.(k,""+v),ra=(e,k)=>e?.removeAttribute?.(k),so=(e,k,v)=>v?sa(e,k,v):ra(e,k),gr=e=>e?.getBoundingClientRect?.(),qs=(e,s)=>e?.querySelector?.(s),sp=e=>{e?.preventDefault?.();e?.stopPropagation?.()},ae=(e,t,f,o)=>e?.addEventListener?.(t,f,o),tr0=v=>iS(v)?v.trim():"",reO=(h,ps)=>{svP(h.g,h.p);apply(h,h.l);h.p.order.join(",")!==ps&&iF(h.l?.onOrderChange)&&cT(()=>h.l.onOrderChange(h.p.order.slice()));(h.l?.onRelayout||h.l?.onR)?.()};
const detach=r=>{const h=r&&stM.get(r);if(h){cT(()=>{h.X?.();[h.w,h.q].forEach(n=>n&&h.c&&n.parentNode!==h.c&&h.c.appendChild(n));ra(h.c,"data-pvl")});stM.delete(r)}cT(()=>r?.querySelectorAll?.(`[${SA}="1"],.pvl-gear-btn,.pvl-deck`)?.forEach?.(n=>n.remove?.()))};
const apO=(h,v)=>{let pv="",k=0;for(const id of h.p.order){const el=h.m[id];if(!el)continue;const sh=v?!!v[id]:!el[HD];if(v)el[HD]=!sh;if(el.style)el.style.order=""+(k++);sh&&pv&&(id===BI[2]||pv===BI[2])?sa(el,"data-sep",1):ra(el,"data-sep");if(sh)pv=id}};
const apply=(h,c)=>{
  if(!h||!c)return;h.l=c;
  let ch=0,o=c.cfgOrder!=null?pO(c.cfgOrder):null;
  if(o){const s=o.join(",");if(s!==h.cO){h.cO=s;h.p.order.join(",")!==s&&(h.p.order=o,ch=1)}}
  else if(c.cfgOrder===""&&h.cO){h.cO="";const d=dP().order;h.p.order.join(",")!==d.join(",")&&(h.p.order=d,ch=1)}
  for(const[fk,ks,pk,ck]of[["cfgBlocks",BI,"blocks","cB"],["cfgItems",II,"items","cI"]]){
    const src=c[fk];
    if(src===null){if(h[ck]){h[ck]="";h.p=nP({...h.p,[pk]:mM(ks)});ch=1}continue}
    if(!iO(src))continue;
    const s=ks.map(k=>iB(src[k])?+src[k]:"_").join("");
    if(s!==h[ck]){h[ck]=s;const m={...h.p[pk]};for(const k of ks)iB(src[k])&&(m[k]=src[k]);h.p=nP({...h.p,[pk]:m});ch=1}
  }
  ch&&svP(h.g,h.p);
  const{st,rE,qK,T}=c,kS=iF(c.kS)?c.kS:dK,fS=iF(c.fS)?c.fS:dF,cs=c.cs||st?.cs,wn=c.win??c.w,i=lI(c.lang??c.l,wn),{blocks:B,items:I}=h.p;
  const pct=M.round(M.max(0,M.min(9.99,Number(st?.f)||0))*100),mx=st?.mx>0?st.mx:512e3,okS=v=>(v=tr0(v))&&v!=="—"?v:"",fk=(a,b)=>okS(st?.[a])||okS(st?.[b]),m=okS(st?.m),rm=fk("rm","routedModel"),sm=fk("sm","selectedModel"),me=fk("me","modelEnum"),mm=!!(st?.mm===!0||st?.routeMismatch===!0),dM=rm||sm||m,hs=typeof st?.hs==="number"?st.hs:-1,sK=["sys","msg","tool"];
  tx(h.P,pct+"%");so(h.P,DW,st?.cr?2:st?.wn?1:0);
  tx(h.S,`${tr("used",i)} · ${M.max(0,100-pct)}% ${tr("free",i)}`);tx(h.T,`${st?.u!=null?kS(st.u):pct+"%"} / ${kS(mx)}`);
  h.M[HD]=!(I.model&&dM);
  if(dM){tx(h.N,dM);so(h.M,"data-mismatch",mm?1:0);const sS=!!(mm&&sm&&sm!==dM);h.MS[HD]=!sS;sS&&tx(h.MS,sm+" \u2192");h.MB[HD]=!mm;so(h.M,"title",(rm||sm||me)?`Selected: ${sm||m||"—"} | Routed: ${rm||m||"—"}${me?` (${me})`:""}`:dM)}
  else{ra(h.M,"data-mismatch");ra(h.M,"title");h.MS[HD]=h.MB[HD]=!0}
  h.B[HD]=!I.comp;
  for(let k=0;k<3;k++){cs?.[k]&&h.I[k][0]?.style?.setProperty?.("--ldc",cs[k]);tx(h.I[k][1],tr(sK[k],i))}
  if(hs>=0&&hs<=2){const r=st?.rt?.[hs]||0;tx(h.L,`${iF(T)?T(2+hs):tr(sK[hs],i)} · ~${kS(M.round(r*mx))} (${(r*100).toFixed(1)}%)`);h.D[HD]=!0;h.L[HD]=!1}else{h.D[HD]=!1;h.L[HD]=!0}
  const co=iO(st?.cache)?st.cache:null,pc=v=>v>1&&v<=100?v:v*100,lat=iN(st?.lcr)?st.lcr:(co?.latestHitRate??st?.cacheLatestHitRate),all=iN(st?.acr)?st.acr:(co?.hitRate??st?.cacheHitRate??st?.cacheRate??co?.avgHitRate),cm=h.cm===AV?AV:"latest",tL=tr("lat",i),tA=tr("avgM",i),pri=cm===AV?all:lat,sec=cm===AV?lat:all,crE=h.s?.getElementById?.("cache-rate");
  let ct=iN(pri)?pc(pri).toFixed(1)+"%":iN(sec)?pc(sec).toFixed(1)+"%":"—",csub=iN(pri)&&iN(sec)?`${cm===AV?tL:tr(AV,i)} ${M.round(pc(sec))}%`:"";
  if(ct==="—"){const stC=tr0(st?.cacheText);if(stC)ct=stC;else{const dm=tr0(""+(crE?.textContent||""));dm&&dm!=="—"&&/\d/.test(dm)&&(ct=dm)}}
  const stS=tr0(st?.cacheSub);if(stS)csub=stS;else if(!csub&&(st?.cacheMode==="cum"||st?.cacheMode===AV)&&ct!=="—")csub=tr(st.cacheMode,i);
  const rw=st?.cacheWarn??co?.latestBreak??st?.cacheBreak,dw=ga(crE,DW)||ga(qs(h.s,'[data-card="cache"]'),DW);
  const wv=rw!=null&&rw!==!1&&rw!==0&&rw!==""?scOf(wn)?.warnLevel?.(rw):void 0,cw=wv??(dw==="2"?2:dw==="1"?1:0);
  const rt=st?.l??st?.t,okS0=iN(rt)&&rt>1e-6,okT=iN(st?.tf)&&st.tf>=0,sK2=(k,on,val,u,wn0,lb)=>{const[ce,kl,v,ue]=h.K[k];tx(kl,lb||tr(k,i));tx(v,val);tx(ue,u);ce[HD]=!on;so(ce,DW,wn0===1||wn0===2?wn0:0)};
  sK2(KP[0],I.speed,okS0?rt.toFixed(1):"—",okS0?"tok/s":"",0);sK2(KP[1],I.ttft,okT?fS(st.tf).replace(/s$/,""):"—",okT?"s":"",0);sK2(KP[2],I.cache,ct,csub,cw,`${tr(KP[2],i)} \u00b7 ${cm===AV?tA:tL}`);
  const cEl=h.K.cache[0],lP=iN(lat)?`${tL}: ${pc(lat).toFixed(1)}%`:"",aP=iN(all)?`${tA}: ${pc(all).toFixed(1)}%`:"",gT=tr("gearTip",i);
  sa(cEl,"data-cache-mode",cm);sa(cEl,"aria-pressed",cm===AV?"true":"false");so(cEl,"title",lP&&aP?`${lP} \u00b7 ${aP}`:lP||aP);
  const pOn=B.perf&&(I.speed||I.ttft||I.cache);rE&&(rE[HD]=!(pOn&&I.speed));qK&&(qK[HD]=!(Number(st?.tu?.subagents||0)>0&&I.subagents));
  apO(h,{ctx:B.ctx,perf:pOn,quota:B.quota&&!!(h.q&&!h.q[HD])});sa(h.b,"title",gT);sa(h.b,"aria-label",gT);
};

const bindD=(h,id,el)=>{
  ae(el,"pointerdown",ev=>{
    if((ev.button!=null&&ev.button!==0&&ev.pointerType!=="touch")||ev.target?.closest?.('button,a,input,select,.pv-seg,.pv-qsw,.pv-qbtn,.pv-btn,.pvl-gear-btn,[role="button"]'))return;
    h.X?.();const w=h.l?.win||h.l?.w||G,tg=w?.addEventListener?w:h.d,sx=ev.clientX||0,sy=ev.clientY||0,pid=ev.pointerId,st=el.style;
    let ly=sy,bY=sy,act=0,tm=0,dy=0,sO=null;
    const sY=v=>st?.setProperty?.("--pvl-dy",v),sDy=()=>sY((dy=M.max(-220,M.min(220,ly-bY))).toFixed(1)+"px"),evA=(fn)=>["move","up","cancel"].forEach(t=>tg?.[fn]?.("pointer"+t,t==="move"?onM:t==="up"?onU:end));
    const dn=ok=>{tm&&(tm=clearTimeout(tm)||0);ra(el,DP+"arm");evA("removeEventListener");if(h.X===end)h.X=null;if(!act)return;act=0;cT(()=>pid!=null&&el.releasePointerCapture?.(pid));ra(el,DP+"drag");ra(h.k,DP+"dragging");st?.removeProperty?.("--pvl-dy");h.W=Date.now()+260;if(ok)reO(h,sO?sO.join(","):"");else if(sO){h.p.order=sO;apO(h,null)}};
    const end=()=>dn(0),onU=()=>dn(1);
    function onM(e){
      ly=e.clientY||0;if(!act){M.hypot((e.clientX||0)-sx,ly-sy)>6&&dn(0);return}
      sp(e);sDy();
      const vo=h.p.order.filter(k=>h.m[k]&&!h.m[k][HD]),ci=vo.indexOf(id),er=gr(el);if(ci<0||!er)return;
      const dm=er.top+er.height/2,ck=k=>{const r=gr(h.m[k]);return r&&(k===vo[ci-1]?dm<r.top+r.height/2:dm>r.top+r.height/2)?k:""},sw=(ci>0&&ck(vo[ci-1]))||(ci<vo.length-1&&ck(vo[ci+1]));
      if(!sw)return;
      const nb=h.m[sw],oE=er.top-dy,oN=gr(nb).top,o=h.p.order,ia=o.indexOf(id),ib=o.indexOf(sw);
      [o[ia],o[ib]]=[o[ib],o[ia]];apO(h,null);
      const sh=oN-gr(nb).top,ns=nb.style,hsA=k=>ga(h.s?.host,"data-pv-"+k),rm=["off","subtle"].includes(hsA("motion"))||(hsA("ignore-rm")!=="1"&&!!w?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
      bY+=gr(el).top-dy-oE;sDy();
      if(ns&&M.abs(sh)>.5&&!rm){ns.transition="none";ns.transform=`translate3d(0,${sh.toFixed(1)}px,0)`;void nb.offsetHeight;ns.transition="transform .2s cubic-bezier(.22,1,.36,1)";ns.transform="";setTimeout(()=>{!ga(nb,DP+"drag")&&(ns.transition="")},220)}
    }
    sa(el,DP+"arm",1);h.X=end;evA("addEventListener");tm=setTimeout(()=>{tm=0;act=1;sO=h.p.order.slice();bY=ly;dy=0;ra(el,DP+"arm");sa(el,DP+"drag",1);sa(h.k,DP+"dragging",1);sY("0px");cT(()=>pid!=null&&el.setPointerCapture?.(pid))},280);
  });
};

const attach=(c)=>{
  const{sr,cd,hd,bw,qE}=c||{},d=c?.doc||c?.d,sg=c?.storage||c?.sg;
  if(!sr||!cd||!d||qs(sr,'dl.stats-grid,.quota-details,.quota-bar-head,[data-quota-section="1"]')||sr.getElementById?.("five-quota-section")||sr.getElementById?.("week-quota-section"))return null;
  if(stM.has(sr))return stM.get(sr);
  const E=(t,k,p,x,a)=>{const e=d.createElement(t);k&&(e.className="pvl-"+k);iS(x)&&tx(e,x);if(a)for(const u in a)sa(e,u,a[u]);p?.appendChild?.(e);return e},S=(t,a,p)=>{const n=d.createElementNS?d.createElementNS("http://www.w3.org/2000/svg",t):d.createElement(t);for(const k in a)sa(n,k,a[k]);p?.appendChild?.(n);return n};
  sa(E("style","",sr,CSS),SA,1);sa(cd,"data-pvl",1);
  const ac=qs(hd,".pv-acts"),cb=E("button","gear-btn",0,0,{type:"button",[DP+"gear"]:1});
  const gS=S("svg",{viewBox:"0 0 16 16",width:12,height:12,fill:"none",stroke:"currentColor","stroke-width":1.45,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"},cb);
  S("path",{d:"M7 1.6h2l.4 1.6 1.4.8 1.5-.5 1 1.7-1.1 1.2v3.2l1.1 1.2-1 1.7-1.5-.5-1.4.8L9 14.4H7l-.4-1.6-1.4-.8-1.5.5-1-1.7 1.1-1.2V6.4L2.7 5.2l1-1.7 1.5.5 1.4-.8z"},gS);S("circle",{cx:8,cy:8,r:2.1},gS);
  if(ac){const mb=qs(ac,".pv-btn");mb&&ac.insertBefore?ac.insertBefore(cb,mb):ac.appendChild(cb)}
  const dk=E(DV,"deck",0,0,{[DP+"deck"]:1}),rf=hd&&hd.parentNode===cd?hd.nextSibling:null;rf&&cd.insertBefore?cd.insertBefore(dk,rf):cd.appendChild(dk);
  const cK=E(SC,"blk",dk,0,{[DP+"blk"]:BI[0]}),cT0=E(DV,"ctx-top",cK),cL=E(SP,"ctx-l",cT0),pE=E("strong","pct",cL,"0%"),sE=E(SP,"sub",cL,""),tE=E(SP,"tok",cT0,""),mR=E(DV,DK,cK,0,{[DP+"item"]:DK});E(SP,"mdot",mR);const mS=E(SP,"msel",mR,""),mB=E(SP,"mbadge",mR,"\u26a1",{"aria-hidden":"true"}),mT=E(SP,"mtxt",mR,""),cB=E(DV,"comp",cK,0,{[DP+"item"]:"comp"});mS[HD]=mB[HD]=!0;bw&&cB.appendChild(bw);
  const lg=E(DV,"leg",cB),ld=E(SP,"leg-dots",lg),lt=E(SP,"leg-tip",lg,"");lt[HD]=!0;
  const li=[0,1,2].map(()=>{const w=E(SP,"ld",ld);return[E("i","",w),E(SP,"",w,"")]});
  const pK=E(SC,"blk",dk,0,{[DP+"blk"]:BI[1]}),ty=E(DV,"kpis",pK),qK=E(SC,"blk",dk,0,{[DP+"blk"]:BI[2]});qE&&qK.appendChild(qE);
  const kp=Object.fromEntries(KP.map(id=>{const ce=E(DV,"kpi",ty,0,{[DP+"kpi"]:id}),kl=E(SP,"kl",ce,""),kv=E(SP,"kv",ce);return[id,[ce,kl,E(SP,"",kv,"—"),E("small","",kv,"")]]}));
  const h={s:sr,c:cd,k:dk,w:bw,q:qE,d,g:sg,p:ldP(sg),cm:ldM(sg),l:c,b:cb,m:{ctx:cK,perf:pK,quota:qK},P:pE,S:sE,T:tE,M:mR,MS:mS,MB:mB,N:mT,B:cB,D:ld,I:li,L:lt,K:kp,W:0,X:null,cO:"",cB:"",cI:""};
  const cE=kp.cache[0],tgC=ev=>{sp(ev);h.cm=h.cm===AV?"latest":AV;svM(h.g,h.cm);apply(h,h.l)};
  sa(cE,"role","button");sa(cE,"tabindex",0);ae(cE,"click",tgC);ae(cE,"keydown",ev=>{(ev?.key==="Enter"||ev?.key===" ")&&tgC(ev)});
  ae(cd,"click",e=>{Date.now()<h.W&&sp(e)},!0);
  ae(cb,"click",ev=>{
    sp(ev);if(ev?.shiftKey){const ps=h.p.order.join(",");h.p=dP();reO(h,ps);return}
    if(iF(h.l?.onOpenDock)){cT(()=>h.l.onOpenDock(ev));return}
    const py={tab:"workspace",subtab:"telemetry"},w=h.l?.win||h.l?.w||G,dk0=w?.__agPrismDock||G?.__agPrismDock;let ok=0;
    dk0&&cT(()=>{ok=iF(dk0.open)&&dk0.open(py)!==!1;!ok&&iF(dk0.shuttle?.open)&&(ok=dk0.shuttle.open({...py,fieldId:"telemetryModule"})!==!1)});
    !ok&&w?.dispatchEvent&&cT(()=>{const C=w.CustomEvent||(typeof CustomEvent==="function"?CustomEvent:null);w.dispatchEvent(C?new C("ag-prism-open-dock",{detail:py}):Object.assign(new(w.Event||Event)("ag-prism-open-dock"),{detail:py}))});
  });
  BI.forEach(id=>bindD(h,id,h.m[id]));stM.set(sr,h);apply(h,c);return h;
};

return{STORAGE_KEY:SK,CACHE_MODE_KEY:CMK,HOLD_MS:HM,BLOCK_IDS:BI,ITEM_IDS:II,LOCALES_TABLE:L,defaultPrefs:dP,normPrefs:nP,attach,detach,sync:c=>{if(!c?.sr)return null;const h=stM.get(c.sr)||attach(c);h&&apply(h,c);return h},getCardWidth:(sr,m)=>!sr||!stM.has(sr)?(m==="vial"?396:304):(m==="vial"?436:324)};
});
