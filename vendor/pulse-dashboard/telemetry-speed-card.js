// Optional Independent Speed Card (#speed-card) & Bottom-Bar Metrics Helper (Channel 13)
(function(R,F){const A=F(R);if(R)R.__agCsTelemetrySpeedCard=A;if(typeof window!=="undefined"&&window&&window!==R)window.__agCsTelemetrySpeedCard=A;if(typeof module==="object"&&module.exports)module.exports=A})(typeof globalThis!=="undefined"?globalThis:typeof window!=="undefined"?window:this,function(G){"use strict";
const MS=new Set(["auto","five","week","speed","ttft","cache","tokens","context"]),EX=[["winTps","speed-win-tps"],["sessTps","speed-sess-tps"],["cacheHit","speed-cache"]];
const LOCALES_TABLE=Object.freeze(Object.fromEntries("zh-CN:吞吐速率|首字延迟|最近速率|5 步滑窗速率|全程速率|缓存命中~zh-TW:吞吐速率|首字延遲|最近速率|5 步滑窗速率|全程速率|快取命中~en:Throughput|TTFT|Latest Rate|5-Step Window|Session TPS|Cache Hit~ja:スループット|初回応答|最新速度|5ステップ速度|セッション平均|キャッシュ命中~ko:처리 속도|첫 토큰 지연|최근 속도|5단계 이동 속도|세션 평균 속도|캐시 적중률~es:Rendimiento|TTFT|Velocidad rec.|Ventana 5 pasos|TPS sesión|Aciertos caché~fr:Débit|TTFT|Dernier débit|Fenêtre 5 étapes|Débit session|Taux de cache~de:Durchsatz|TTFT|Akt. Rate|5-Schritt-Rate|Sitzungsrate|Cache-Treffer~tr:Verim|TTFT|Son Hız|5 Adım Hızı|Oturum Hızı|Önbellek İsabeti~vi:Thông lượng|TTFT|Tốc độ gần nhất|Cửa sổ 5 bước|TPS phiên|Trúng Cache~pt-BR:Vazão|TTFT|Taxa recente|Janela 5 etapas|TPS da sessão|Taxa de cache".split("~").map(x=>{const i=x.indexOf(":"),[speedHeading,ttft,latestRate,winTps,sessTps,cacheHit]=x.slice(i+1).split("|");return[x.slice(0,i),Object.freeze({speedHeading,ttft,latestRate,winTps,sessTps,cacheHit})]})));
const LOCALES=Object.freeze(Object.keys(LOCALES_TABLE));
const tq=(n,t)=>String(n?.tagName||"").toUpperCase()===t,iN=v=>typeof v==="number"&&Number.isFinite(v),st=(e,v)=>{const s=""+v;if(e&&e.textContent!==s)e.textContent=s},gA=(e,k)=>e?.getAttribute?.(k),kd=e=>e?.children||e?.childNodes||[];
const fI=(r,id)=>!r||!id?null:r.getElementById?.(id)||r.querySelector?.("#"+id)||[...kd(r)].reduce((a,c)=>a||(c?.nodeType===1&&(c.id===id||gA(c,"id")===id)?c:c?.nodeType===1?fI(c,id):null),null);
const fD=(dl,dd,k)=>dl?.querySelector?.(`dt[data-sc-i18n="${k}"]`)||(tq(dd?.previousElementSibling,"DT")?dd.previousElementSibling:null)||(()=>{const ks=kd(dl);for(let i=1;i<ks.length;i++)if(ks[i]===dd&&tq(ks[i-1],"DT"))return ks[i-1];return null})();
const nL=(r,w)=>{
  const cl=v=>(""+(v||"")).trim(),lc=v=>cl(v).toLowerCase().replace(/_/g,"-");
  let o=cl(r),s=lc(o);
  if(!s||s==="auto"){const nv=(w||G)?.navigator;o=cl(nv?.languages?.[0]||nv?.language);s=lc(o)}
  if(!s||s==="auto")return"en";
  const ic=(w||G)?.__agCsI18nCore;
  if(typeof ic?.normalizeLanguage==="function")return ic.normalizeLanguage(o,"en");
  return/^(?:yue(?:-|$)|zh-yue|.*cantonese)/.test(s)?"zh-CN":/^(?:zh-(?:tw|hant|hk|mo)|tw$|hant$)/.test(s)?"zh-TW":/^zh/.test(s)?"zh-CN":/^portugu/.test(s)?"pt-BR":/^ti[eế]ng[\s-]*vi[eệ]t/.test(s)?"vi":{ja:"ja",jp:"ja",japanese:"ja",ko:"ko",kr:"ko",korean:"ko",es:"es",spanish:"es",fr:"fr",french:"fr",de:"de",german:"de",tr:"tr",turkish:"tr","türkçe":"tr",turkce:"tr",vi:"vi",vietnamese:"vi",pt:"pt-BR"}[s.split("-")[0]]||"en";
};
const lI=(r,w)=>LOCALES.indexOf(nL(r,w));
const gL=(x,w)=>x&&typeof x==="object"?{...(LOCALES_TABLE[nL(x.lang||x.language,w)]||LOCALES_TABLE.en),...x}:LOCALES_TABLE[nL(x,w)]||LOCALES_TABLE.en;
const ensR=(doc,sc,lb)=>{
  if(!doc||!sc)return null;
  const t=gL(lb),dl=sc.querySelector?.("dl")||[...kd(sc)].find(n=>tq(n,"DL"))||sc.appendChild(doc.createElement("dl"));
  const ttft=fI(sc,"ttft"),latestRate=fI(sc,"latest-rate"),rows={ttft,latestRate};
  t.ttft&&st(fD(dl,ttft,"ttft"),t.ttft);t.latestRate&&st(fD(dl,latestRate,"latestRate"),t.latestRate);
  for(const[k,id]of EX){let dd=fI(sc,id),dt=dd?fD(dl,dd,k):null;if(!dd){dt=doc.createElement("dt");dd=doc.createElement("dd");dd.setAttribute("id",id);dd.id=id;st(dd,"—");dl.appendChild(dt);dl.appendChild(dd)}if(dt&&t[k]){dt.setAttribute("data-sc-i18n",k);st(dt,t[k])}rows[k]=dd}
  return{dl,rows};
};
const brk=r=>!r?0:r===2||r==="2"||/^(?:critical|severe|high)$/.test(r)?2:r===1||r==="1"||r===!0||/^(?:warn|warning|mild)$/.test(r)?1:typeof r==="object"?(r.broken===!1||r.level===0?0:(r.level===2||/^(?:critical|severe)$/.test(r.severity)||r.severe===!0||(iN(r.drop)&&r.drop>=.35))?2:1):0;
const syncSC=(sr,sn,lb,h)=>{
  if(!sr)return null;
  const sc=fI(sr,"speed-card"),doc=h?.doc||sc?.ownerDocument||sr.ownerDocument||(typeof document!=="undefined"?document:null);
  doc&&sc&&ensR(doc,sc,lb);
  const sp=sn?.speed&&typeof sn.speed==="object"?sn.speed:{},fn=k=>typeof h?.[k]==="function"&&h[k],fS=fn("fmtSec")||(v=>`${v.toFixed(2)}s`),fT=fn("fmtTps")||(v=>`${v.toFixed(1)} tok/s`),fP=fn("fmtPct")||(v=>`${(v>1&&v<=100?v:v*100).toFixed(1)}%`);
  const wT=sp.windowTps??sp.tps,sT=sp.sessionTps,lT=sp.latestTps,tf=iN(sp.ttftSeconds)&&sp.ttftSeconds>=0?sp.ttftSeconds:null,co=sp.cache&&typeof sp.cache==="object"?sp.cache:null,hr=co?.latestHitRate??co?.hitRate??sp.cacheHitRate;
  const sf=(id,v)=>{const e=fI(sc||sr,id);e&&st(e,v);return e};
  sf("ttft",tf!=null?fS(tf):"—");sf("latest-rate",iN(lT)&&lT>0?fT(lT):"—");sf("speed-win-tps",iN(wT)&&wT>0?fT(wT):"—");sf("speed-sess-tps",iN(sT)&&sT>0?fT(sT):"—");
  const ce=sf("speed-cache",iN(hr)&&hr>=0?fP(hr):"—");if(ce){const w=brk(co?.latestBreak??sp.cacheBreak);w===1||w===2?ce.setAttribute?.("data-warn",w):ce.removeAttribute?.("data-warn")}
  return{sCard:sc,ttftSec:tf,latestTps:iN(lT)?lT:null,winTps:iN(wT)?wT:null,sessTps:iN(sT)?sT:null,hitRate:iN(hr)?hr:null};
};
const pM=r=>{if(r==null)return null;const ps=typeof r==="string"?(r.trim()?r.split(","):null):Array.isArray(r)?r:r instanceof Set?[...r]:null;if(!ps)return null;const o=new Set();for(const x of ps){const k=(""+(x||"")).trim().toLowerCase();MS.has(k)&&o.add(k)}return o.size?o:null};
const GRE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RMRE=/^(?:ssh|remote|wsl|dev-container):/i,RMTI=/\[(?:SSH|WSL|Dev Container|Tunnel|Codespaces)(?::|\]|\s)/i;
const isLocalEst=(s)=>!!(s&&(s.connection==="local-estimate"||s.source==="local-estimate"));
const tsMs=(v,fb=NaN)=>{if(iN(v))return v;const t=Date.parse(v||"");return iN(t)?t:fb};
const isValidSnap=(cid,snap,prev)=>{
  if(!snap||typeof snap!=="object")return false;
  const rid=snap?.speed?.conversationId;
  if(rid&&rid!==cid)return false;
  if(prev&&typeof prev==="object"){
    const sE=isLocalEst(snap),pE=isLocalEst(prev);
    if(sE!==pE)return!sE;
  }
  const snapTs=tsMs(snap?.speed?.context?.sampledAt),prevTs=tsMs(prev?.speed?.context?.sampledAt);
  return!(snap?.speed&&iN(snapTs)&&iN(prevTs)&&snapTs<prevTs);
};
const QCL=/claude|anthropic|sonnet|opus|haiku|gpt|openai|\bo[134]\b|(?:^|[-_\s])3p(?:$|[-_\s])|third[-_\s]?party/i;
const QGM=/gemini|google|neon|carbon|hydrogen|argon|helium|orchestrator|wtu|pro|flash/i;
const qPK=g=>{const m=t=>QCL.test(t)?"claude":QGM.test(t)?"gemini":"";return m([g.id,g.groupId,g.name,g.label,g.displayName,g.windows?.["5h"]?.id,g.windows?.weekly?.id].filter(Boolean).join(" "))||(g.description?m(g.description):"")||(""+(g.id||"")).trim()};
const uWin=w=>!!(w&&w.available===true&&w.disabled!==true&&(w.remaining!=null||w.amount!=null));
const pWin=(a,b)=>{const ao=uWin(a),bo=uWin(b);if(!bo)return a||b;if(!ao)return b;const ar=tsMs(a.resetAt),br=tsMs(b.resetAt);if(iN(ar)&&iN(br)&&ar!==br)return br>ar?b:a;return b.remaining!=null&&(a.remaining==null||b.remaining<=a.remaining)?b:a};
const normQG=gs=>{
  if(!Array.isArray(gs)||!gs.length)return gs;
  const mp=new Map();
  let chg=false;
  for(const g of gs){
    if(!g||typeof g!=="object"){chg=true;continue}
    const k=qPK(g),nm=k==="claude"?"Claude / GPT":k==="gemini"?"Gemini":g.name;
    const ng=k&&(g.id!==k||g.name!==nm)?{...g,id:k,name:nm}:g;
    if(ng!==g)chg=true;
    const rk=k||Symbol(),pv=mp.get(rk);
    if(!pv){mp.set(rk,ng);continue}
    chg=true;
    const w={...(pv.windows||{})};
    for(const wk of["5h","weekly"]){const pw=pWin(pv.windows?.[wk],ng.windows?.[wk]);if(pw)w[wk]=pw}
    mp.set(rk,{...pv,name:pv.id==="claude"?"Claude / GPT":pv.id==="gemini"?"Gemini":(pv.name||ng.name),description:pv.description||ng.description||"",windows:w});
  }
  return chg?[...mp.values()]:gs;
};
const syncQuotaGroups=(s,box,fr=false)=>{
  if(!s||typeof s!=="object"||isLocalEst(s))return s;
  const isM=typeof box?.get==="function",qc=s.quotaContext||"",cur=isM?box.qg:box.q;
  let cQc=isM?(box.quotaContext||""):(cur?.qc||"");
  if(qc&&cQc&&qc!==cQc){if(isM){box.clear();delete box.qg}else box.q=null;cQc=""}
  const hasG=Array.isArray(s.groups)&&s.groups.length>0,ng=hasG?normQG(s.groups):s.groups,qt=tsMs(s?.quotaUpdatedAt,0),c2=isM?box.qg:box.q;
  const cGs=c2?.gs?normQG(c2.gs):c2?.gs;
  if(c2&&cGs!==c2.gs)c2.gs=cGs;
  const setQ=(q0,s0,g0)=>{if(isM)box.qg={qt:q0,iso:s0,gs:g0};else box.q={qc:qc||cQc,qt:q0,iso:s0,gs:g0}};
  const mQ=()=>s.groups!==c2.gs||s.quotaUpdatedAt!==c2.iso?{...s,groups:c2.gs,...(c2.iso?{quotaUpdatedAt:c2.iso}:{})}:s;
  if(hasG){
    if(!c2||(qc&&!cQc))setQ(qt,s.quotaUpdatedAt||null,ng);
    else if(qt>0?(c2.qt<=0||qt>=c2.qt):(!(c2.qt>0&&cGs?.length)&&fr))setQ(qt>0?qt:0,qt>0?s.quotaUpdatedAt:null,ng);
    else if(qt>0||(c2.qt>0&&cGs?.length))return mQ();
  }else if(c2&&(!qc||!cQc||qc===cQc))return mQ();
  return ng!==s.groups?{...s,groups:ng}:s;
};
const readReactCid=(n)=>{
  for(let c=n,i=0;c&&i<4;c=c.parentElement,i++){
    for(const k in c){
      if(k[0]==="_"&&k.startsWith("__react")&&c[k]?.return){
        for(let f=c[k],s=0;f&&s<24;f=f.return,s++){
          const p=f.memoizedProps||f.pendingProps,v=p?.cascadeId||p?.conversationId||p?.activeConversationId;
          if(typeof v==="string"&&GRE.test(v))return v;
        }
      }
    }
  }
  return null;
};
const readDomCid=(n,cidAttr='data-cascade-id',cvSel='[data-testid="conversation-view"]')=>{
  const cidS=`[${cidAttr}]`,c=gA(n?.closest?.(cidS),cidAttr);
  if(c&&GRE.test(c))return c;
  const cv=n?.closest?.(cvSel),cc=gA(cv,cidAttr)||gA(cv?.querySelector?.(cidS),cidAttr);
  return cc&&GRE.test(cc)?cc:readReactCid(cv||n);
};
const readCtxState=(x)=>x?{u:iN(x.usedTokens)?x.usedTokens:null,f:iN(x.usedFraction)?x.usedFraction:null,c:!!(x.compacted||x.estimatedAfterCompaction)}:null;
const isCompactDrop=(b,s)=>{const x=s?.speed?.context,q=x&&!isLocalEst(s)?readCtxState(x):null;return!!(q&&((q.c&&(!b||!b.c||(q.u!==null&&b.u!==null&&q.u<b.u*.85)))||(b&&b.u>0&&q.u!==null&&q.u<b.u*.72)||(b&&b.f>.15&&q.f!==null&&q.f<b.f-.12)))};
const readInputText=(n,ibSel='[data-testid="agent-input-box"]')=>{const b=n?.closest?.(ibSel),ed=(b&&b.querySelector?.('[contenteditable="true"],textarea,input'))||n;return String(ed?.value??ed?.innerText??ed?.textContent??"").replace(/\u200B/g,"").trim()};
const hasBusyButton=(d,sel)=>{const e=d?.querySelector?.(sel);return!!(e&&e.hidden!==true&&e.style?.display!=="none")};
const isRemoteHost=(w,d,lm,lastSnap)=>{
  if(lm?.remote||w?.__agPrismRemoteAuthority||RMRE.test(gA(d?.documentElement,"data-ag-prism-scope")||"")||RMRE.test(lastSnap?.scopeKey||""))return true;
  const href=String((w?.location?.href||"")+(w?.location?.search||""));
  return/(?:remoteAuthority|ssh-remote|vscode-remote|dev-container)/i.test(href)||RMTI.test(String(d?.title||""));
};
const URE=/\/c\/([0-9a-f-]{36})/i;
const routeKey=(w)=>{const l=w?.location;return l?`${l.href||""}|${l.pathname||""}|${l.hash||""}`:""};
const extractUrlCid=(w)=>{const l=w?.location,m=(typeof l?.pathname==="string"&&l.pathname.match(URE))||(typeof l?.href==="string"&&l.href.match(URE));return m?m[1]:null};
const clearNavPend=(nv)=>{nv.pNC=null;nv.pNE=0;nv.pNA=0;nv.pNS.clear()};
const syncNavPending=(nv,w,lvI,doc,ml)=>{
  const cH=routeKey(w),uC=cH!==nv.lHr,cU=extractUrlCid(w)||"",uU=!!(cU&&cU!==nv.lUC);
  if(uC)nv.lHr=cH;
  if(ml){if(nv.pNC)clearNavPend(nv);if(cU)nv.lUC=cU;return{uC,cU,uU:false}}
  if(uU){
    nv.pNS.clear();
    if(nv.lUC)nv.pNS.add(nv.lUC);
    for(const it of lvI){nv.pNS.add(readDomCid(it.host));if(it.cid)nv.pNS.add(it.cid)}
    if(doc){const cs=typeof doc.querySelectorAll==="function"?Array.from(doc.querySelectorAll("[data-cascade-id]")):[];if(!cs.length&&typeof doc.querySelector==="function"){const o=doc.querySelector("[data-cascade-id]");if(o)cs.push(o)}for(const el of cs)nv.pNS.add(gA(el,"data-cascade-id"))}
    nv.pNS.delete(null);nv.pNS.delete("");nv.pNS.delete(cU);
    nv.nEp++;nv.pNC=cU;nv.pNE=nv.nEp;nv.pNA=Date.now();nv.lUC=cU;
  }else if(uC&&!cU){if(nv.pNC||nv.lUC){nv.nEp++;clearNavPend(nv)}nv.lUC=""}
  if(nv.pNC&&(!cU||cU===nv.pNC)&&(lvI.some((it)=>readDomCid(it.host)===nv.pNC)||Date.now()-nv.pNA>4500))clearNavPend(nv);
  return{uC,cU,uU};
};
const resolveNavCid=(nv,n,w,ml,domOv,skipUrl)=>{
  try{
    const c=domOv!==void 0?domOv:readDomCid(n),rawU=extractUrlCid(w)||null,u=ml||skipUrl?null:rawU;
    if(!ml&&nv.pNC&&nv.pNE===nv.nEp&&(!rawU||rawU===nv.pNC)){
      if(c===nv.pNC){clearNavPend(nv);return c}
      if(Date.now()-nv.pNA<=4500&&(!c||nv.pNS.has(c)||!nv.pNS.size))return nv.pNC;
    }
    return c||u||null;
  }catch{return null}
};
const buildEstSnap=(model,usedTokens,nw)=>({connection:"local-estimate",speed:{model,tps:null,latestTps:null,ttftSeconds:null,rounds:0,cacheHitRate:null,totalTokens:usedTokens,context:{model,usedTokens,maxTokens:null,usedFraction:null,sampledAt:nw}},groups:[]});
const recordLastMetrics=(lm,qBox,cid,sn,inc,sig,tr)=>{
  if(!sn||typeof sn!=="object"||isLocalEst(sn))return null;
  if(!qBox&&sn.quotaContext&&sn.quotaContext!==lm.quotaContext){lm.clear();delete lm.qg;lm.quotaContext=sn.quotaContext}
  sn=syncQuotaGroups(sn,qBox||lm,true);
  const tr0=tr||sn.transport||(sn.connection==="renderer-proxy"?"renderer-proxy":"");
  const px=tr0==="renderer-proxy"?true:(sn.connection==="live"&&!tr0?false:null);
  const ck=cid||"",wasRm=!!lm.remote;
  if(RMRE.test(sn.scopeKey||""))lm.remote=true;
  lm.delete(ck);lm.set(ck,{at:Date.now(),snap:sn,inc:!!inc,sig:typeof sig==="string"?sig:(typeof sn.sig==="string"?sn.sig:""),tr:tr0});
  if(lm.size>16)lm.delete(lm.keys().next().value);
  return{px,resched:!wasRm&&lm.remote};
};
const mergeCarrySnap=(sy,pv,ctx,qBox)=>{
  const same=pv?.quotaContext===ctx,ks=same&&!sy.speed&&pv?.speed,kc=same&&!sy.conversations?.length&&pv?.conversations?.length;
  return syncQuotaGroups(ks||kc?{...sy,...(ks?{speed:pv.speed}:{}),...(kc?{conversations:pv.conversations}:{})}:sy,qBox,true);
};
const resolveHostCid=(h,w,d,nav,ml,q)=>{
  try{
    if(q?.isSidePanelNode?.(h))return GRE.test(d=q.resolveSideCascadeId?.(h,w,d)||"")?d:null;
    if(q?.isFloatingMainComposer?.(h)){const m=q.resolveMainCascadeId?.(h,w,d)||null;return nav?resolveNavCid(nav,h,w,ml,m,!0)||null:m}
    return nav?(resolveNavCid(nav,h,w,ml)||null):(readDomCid(h)||(!ml?extractUrlCid(w):null))
  }catch{return null}
};
return{LOCALES_TABLE,normalizeLang:nL,localeIndex:lI,warnLevel:brk,getLabels:gL,resolveChipTargetCard:(k,on,s,x)=>(k==="speed"||k==="ttft")&&on&&s?s:x,ensureSpeedCardRows:ensR,syncSpeedCard:syncSC,parseMetrics:pM,routeKey,extractUrlCid,isLocalEst,tsMs,isValidSnap,syncQuotaGroups,readReactCid,readCtxState,isCompactDrop,readInputText,hasBusyButton,isRemoteHost,clearNavPend,syncNavPending,resolveHostCid,buildEstSnap,recordLastMetrics,mergeCarrySnap};
});
