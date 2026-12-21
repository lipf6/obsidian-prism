(function(G){'use strict';if(!G)return;const F=Object.freeze,NS='http://www.w3.org/2000/svg',OPEN='data-dock-open',AL='aria-label',CL='is-closed',ACT='is-active',TBAR='[data-testid="pane-titlebar-toolbar"]';
const ICONS=F({prism:'M12 4.2L3.2 19.8h17.6L12 4.2z|M12 4.2v15.6|M7.6 12h8.8',theme:'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z',themes:'@M4.6 4h3.8q1 .3 1.3 1.4v13.2q-.3 1.1-1.5 1.4H5q-.7 0-1.2-.3-.6-.5-.7-1V5.4A2 2 0 0 1 4.6 4m12.9 4h.5l.8.7 1 1 .5.7q.7.5.6 1.3-.3 1-1.3 1.3L18 14.2l-5.7 4-2 1 .3-.5 4.4-7.4 1.2-2 .4-.6.4-.5q.3-.3.6-.2m-6-3.4q.7 0 1.2.3l1.1.5 1 .5q1 .2 1.3 1v1l-.4.6-.9 1.4-2.7 4.5-1.8 3V5.5q.3-1 1.2-1M6.3 15.7a1.4 1.4 0 1 1 .2 2.8 1.4 1.4 0 0 1-.2-2.8',sun:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 3v3m0 12v3M3 12h3m12 0h3M6 6l1.5 1.5m9 9L18 18m0-12-1.5 1.5M7.5 16.5 6 18',pin:'M12 17v5|M9 11V4h6v7l2 2v2H7v-2l2-2z',close:'M18 6L6 18|M6 6l12 12',plus:'M12 5v14|M5 12h14',peek:'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z|M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',search:'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z|M21 21l-4.35-4.35',appearance:'@M11.8 3.8h1c3.6.1 6.8 2.5 7.8 6q.4.8.3 1.8l-.3.9q-.2.5-.8.8-1.2.6-2.5.5c-1.1 0-2.4.3-3 1.4q-.4 1 .2 1.9.6.7.3 1.6-.8 1.1-2 1.3l-1.1.2a8 8 0 0 1-5.7-2 8 8 0 0 1-3-5.6Q3 9.5 5.1 7a9 9 0 0 1 6.7-3.2m-.3 1.5a1.8 1.8 0 1 1 .2 3.7 1.8 1.8 0 0 1-.2-3.7m5 1.7a1.8 1.8 0 1 1 .2 3.7 1.8 1.8 0 0 1-.2-3.6M7 8.2a1.8 1.8 0 1 1 .3 3.6A1.8 1.8 0 0 1 7 8.2M7 13a1.8 1.8 0 1 1 .2 3.5 1.8 1.8 0 0 1-.1-3.6',wallpaper:'@M4.9 5h14.3A2 2 0 0 1 21 6.9v10.5q0 .5-.5 1a2 2 0 0 1-1.3.6H4.8a2 2 0 0 1-1.7-1.8V7.3q-.1-.8.5-1.7A2 2 0 0 1 4.9 5m10.2 5.4c.8 0 1 .3 1.5.8l.6.6 1.2 1.3.8.9q.4.3.6.8v1q0 .8-.3 1.2-.4.4-1 .3H5a1 1 0 0 1-.8-1q0-.7.3-1.1L5.7 14l1.1-1q.6-.8 1.4-.8.5 0 .8.2l.7.6 1.2 1.2.7-.8 1.5-1.6.7-.7.4-.5zM7.6 6.8A2 2 0 1 1 8 11a2 2 0 0 1-.4-4.2',workspace:'@M9.5 4.3H20q.7 0 .8.7v8.2q0 .8-.7.9H9.6q-.3 0-.5-.2l-.4-.6V5.1q.1-.7.8-.8m-5.7 0h3.8L8 5v13.9q0 .7-.8 1H4.3q-.5 0-.8-.2-.6-.5-.4-1.2V5.2q0-.7.7-1m5.7 10.6H20l.5.1q.4.5.3 1.2v2.7q0 .8-.8 1H10l-.8-.2-.4-.6v-2.8q0-.8.3-1.2z',system:'@M10.4 11H13q0 .2-.2.3-.3.9 0 1.8H4l-.5-.3a1 1 0 0 1 0-1.4q.1-.3.6-.3zm.8 5.2h8q1-.1 1.4.5.3.3.2.7t-.5.7-.9.1H11l.2-.2q.3-.9 0-1.8m0-10.5H19q1-.1 1.7.5.4.8-.4 1.4l-.4.1H11q.6-1 .2-2m-2.3-1a2 2 0 1 1 .2 4 2 2 0 0 1-.2-4M9 15.2a2 2 0 1 1 0 4 2 2 0 0 1 0-4m5.9-5.2a2 2 0 1 1 .4 4.1 2 2 0 0 1-.4-4M4 16.3h2.8q-.4 1 0 2H4.1a1 1 0 0 1 0-2M5 5.8h1.8q-.4 1 0 2H4.4q-.6 0-1-.3A1 1 0 0 1 3.8 6H5m14 5h.9c1 .1 1.4 1.5.4 2h-3.1l.1-.1q.4-.7.1-1.5v-.3z',mascot:'@m17.4 10.8-.5-.2a3 3 0 0 1-1.7-2q0-.7.2-1.3t1-.3q.3.1.4.4c.2.1 1 1 1.2.9.1-.2-.3-1.4-.3-1.6q-.2-.3-.1-.7l.3-.3q.6-.1 1.1.2 1.2.5 1.7 1.7.8 2.3-1.4 3.4v.3q-.3 1.2-1.4 1.8v.2l-.1 1.4q1 .2 1.6 1 .3.6.2 1.2-.4.8-1 .3l-.3-.7q-.4-.7-1-.8l-.3.3q.5.3.8 1 .2.5 0 1-.4.7-1 0-.2-.2-.2-.5-.2-.6-.8-.8-1 .2-2.1.2h-3.3q-1.2 0-2.2-.2-.2 0-.3.2-.5.2-.5.6t-.2.6q-.5.5-1 0-.3-.9.3-1.6.2-.4.5-.5l-.2-.3h-.2q-.7.3-1 1 .1.4-.4.7h-.5q-.7-.8-.1-1.6.7-1 1.6-1.1-.2-.8 0-1.6l-.7-.5q-.8-.7-.8-1.6a2 2 0 0 1-1.6-2c-.2-1.6 1-3 2.6-3.3h.5q.5.5 0 1.2V7l-.2.7v.4c.3.2 1.3-1 1.5-1.1l.2-.2q.7-.1 1 .6.2.7 0 1.5-.7 1.4-2 1.8l.2.6.1-.3.3-.3q1.9-1.5 4.4-1.3h1q2.4 0 4 1.5l.3.4zm-3.2.8a1 1 0 1 1 .3 2 1 1 0 0 1-.3-2m-4.7 0a1 1 0 1 1 .3 2 1 1 0 0 1-.3-2',ai:'@M9.9 6c.6 0 .6 1.2.7 1.7l.3 1q1.5 3.6 5.3 4.2.3 0 .6.3 0 .5-.3.7l-.6.2-.7.1a6 6 0 0 0-4.4 4.4l-.3 1.1q0 .4-.5.6h-.4l-.3-.7a8 8 0 0 0-1-2.7A6 6 0 0 0 5 14.3l-.7-.2-.9-.2q-.5-.7.2-1 1.8-.3 3.4-1.3a7 7 0 0 0 2.4-4.7q0-.6.6-.8m7-2.5c.3.1.4.7.4.9a4 4 0 0 0 3 2.9q.3 0 .5.3v.2q-.3.3-.7.3l-.7.2a4 4 0 0 0-2.1 2.7q0 .4-.4.6c-.4.1-.4-.5-.5-.8q0-.5-.3-.8-1-1.7-2.9-2l-.2-.2v-.2q.3-.3 1-.4 1.8-.7 2.3-2.5l.1-.4q0-.5.4-.8'});
const isF=(v)=>typeof v==='function',q=(n,s)=>n?.querySelector?.(s),ga=(n,k)=>n?.getAttribute?.(k),gB0=()=>G.__agPrismDockBridges||(typeof window!=='undefined'?window.__agPrismDockBridges:null);
const sa=(n,k,v)=>(gB0()?.sa||/* CH20_ELIDE_START */((a,b,c)=>a&&isF(a.setAttribute)&&ga(a,b)!==String(c)&&a.setAttribute(b,String(c)))/* CH20_ELIDE_END */)(n,k,v);
const sas=(n,m)=>(gB0()?.sas||/* CH20_ELIDE_START */((a,b)=>{if(a)for(const[k,v]of Object.entries(b))sa(a,k,v);})/* CH20_ELIDE_END */)(n,m);
const isPrev=(p,a,b)=>(gB0()?.isPrev||/* CH20_ELIDE_START */((x,y,z)=>!!(x&&y&&z&&y.parentNode===x&&y.nextElementSibling===z))/* CH20_ELIDE_END */)(p,a,b);
const mkIcon=(D,n,z=16)=>{const k=(t)=>(isF(D.createElementNS)?D.createElementNS(NS,t):D.createElement(t)),g=k('svg'),r=ICONS[n]||ICONS.prism,fl=r[0]==='@';sas(g,{viewBox:'0 0 24 24',width:z,height:z,...(fl?{fill:'currentColor',stroke:'none','fill-rule':'evenodd'}:{fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'}),'aria-hidden':'true'});for(const d of(fl?r.slice(1):r).split('|')){const p=k('path');p.setAttribute('d',d);fl&&p.setAttribute('fill-rule','evenodd');g.appendChild(p);}return g;};
const getPortal=(D)=>{if(!D?.body)return null;let p=D.getElementById?.('ag-prism-overlay-portal')||q(D,'#ag-prism-overlay-portal');if(!p){p=D.createElement('div');p.id='ag-prism-overlay-portal';sas(p,{'data-ag-owned':'1','data-ag-no-i18n':'1','data-agi18n-ignore':'true',translate:'no','data-no-translate':'true'});if(p.style)p.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:9990;contain:layout style';D.body.appendChild(p);}return p;};
const isMac=(W)=>{const n=W?.navigator,p=String(n?.userAgentData?.platform||n?.platform||n?.userAgent||'');return/mac|darwin/i.test(p)&&!/win/i.test(p);};
const findRs=(D)=>{const s=q(D,'.agy-inset-shell');if(s?.children)for(let i=0;i<s.children.length;i++){const c=s.children[i];if(String(c?.tagName||'').toUpperCase()==='DIV'&&c.classList?.contains?.('absolute')&&c.classList?.contains?.('right-0'))return c;}return q(D,'.agy-inset-shell > div.absolute.right-0');};
const mInset=(W,D)=>{if(isMac(W))return 0;if(D){const rd=(n,k)=>{if(!n||!isF(n.getBoundingClientRect))return 0;let r=null;try{r=n.getBoundingClientRect();}catch{}const v=k?(r?Math.round(+r.top||0):0):(r&&r.height>0?Math.round(+r.bottom||((+r.top||0)+(+r.height||0))):0);return v>=24&&v<=64?v:0;};for(const[n,k]of[[q(D,'[data-testid="custom-window-controls"]'),0],[q(D,'[data-testid="title-menu-bar"]'),0],[q(D,'.agy-inset-shell'),1],[q(D,'.agy-sheet'),1],[q(D,TBAR),0],[findRs(D),0]]){const v=rd(n,k);if(v)return v;}}return 36;};
const TRIG_CSS_ID='ag-prism-dock-trigger-css';
function createDockHostTrigger(R){
  const{isO,yn,ok,ra,oA,tC0:tC,wO,S,B,io,W,D,eTC:rE,sS,pC,cW,cD,uH,dr,tg,t,qA,gB,gT}=R;
  let tB=0,ob=0,tO=0,uT=0,uH0=0,rf=0,rF=0,tw=0,rH=0,rO=0,bMo=0,rOb=0,lyF=0,drEnd=0;
  const BH='data-has-browser-hole',HB='data-browser-hole',BHQ='['+HB+']',YLD='data-ag-dock-sheet-yield',RSY='data-ag-dock-right-slot-yield',AX='[data-testid="aux-pane-split"]',DRO='--dock-right-offset',DTI='--dock-titlebar-inset',DPI='--dock-pin-inset',DUW='--ag-dock-user-width',Z0=F({off:0,fy:false}),roT=new Set();
  const lb=(b,s)=>sas(b,{title:s,[AL]:s}),aT=(v)=>v==='dark'||v==='light',aO=(v)=>aT(v)||v==='auto',sP=(k,v)=>ok(()=>v?R.h?.style?.setProperty?.(k,v):R.h?.style?.removeProperty?.(k)),sRP=(k,v)=>ok(()=>v?D?.documentElement?.style?.setProperty?.(k,v):D?.documentElement?.style?.removeProperty?.(k)),hasBH=()=>ga(D?.body,BH)==='true',bhs=()=>ok(()=>Array.from(D.querySelectorAll?.(BHQ)||[]).filter((n)=>ga(n,HB)!=='false'))||[],rc=(n)=>n?ok(()=>n.getBoundingClientRect?.()):0;
  const clW=(v)=>{const n=(v==null||v==='')?NaN:Math.round(+v);return Number.isFinite(n)?Math.max(380,Math.min(560,n)):420;};
  const rdW=()=>{const w=S.config?.features?.dockWidthPx;return w==null||w===''?null:(Number.isFinite(+w)?clW(w):null);};
  const sW=(px,sk)=>{const w=px!==void 0?(px==null||px===''?null:clW(px)):rdW(),v=w!==null?w+'px':'';sP(DUW,v);sRP(DUW,v);if(!sk&&rH)sa(rH,'aria-valuenow',String(w??420));return w;};
  const bR=(dk)=>{
    if(!dk||!D||rH)return rH;
    const h=R.el?R.el('div',{class:'dock-resize-handle',role:'separator','aria-orientation':'vertical',tabindex:'0','aria-valuemin':'380','aria-valuemax':'560','aria-valuenow':String(rdW()||420),[AL]:t('dockResizeLabel'),'data-testid':'prism-dock-resize-handle'}):/* CH20_ELIDE_START */D.createElement('div')/* CH20_ELIDE_END */;
    let dg=0,sx=0,sw=420,cw=420,lw=-1;
    const svW=(w)=>{S.config.features={...(isO(S.config.features)?S.config.features:null),dockWidthPx:w};void cD?.('dock-set-width',{widthPx:w});};
    const mv=(ev)=>{if(!dg)return;const nx=clW(sw+(sx-(+ev?.clientX||0)));if(nx===cw)return;cw=nx;if(!rF)rF=qA(()=>{rF=0;if(!dg||cw===lw)return;lw=cw;sW(cw);});};
    const end=(sv)=>{if(rF){qA(rF,1);rF=0;}if(!dg&&!rO)return;const w0=dg;dg=0;gB()?.setDragResizing?.(false);ra(D.documentElement,'data-ag-cs-resizing');tC(dk,'is-resizing',0);tC(h,'is-dragging',0);if(rO){ok(()=>bL(0));rO=0;}if(w0){if(cw!==lw){lw=cw;sW(cw);}else if(rH)sa(rH,'aria-valuenow',String(cw));if(sv)svW(cw);}};
    const up=()=>end(1),bL=(on)=>{const m=on?'addEventListener':'removeEventListener';for(const[e,f]of[['pointermove',mv],['pointerup',up],['pointercancel',up],['blur',up]])W?.[m]?.(e,f);h[m]?.('lostpointercapture',up);};
    drEnd=()=>end(0);
    h.addEventListener?.('pointerdown',(ev)=>{if(R.d||(ev?.button!==void 0&&ev.button!==0))return;ev?.preventDefault?.();ev?.stopPropagation?.();if(dg||rO)end(0);dg=1;sx=+ev?.clientX||0;sw=cw=lw=clW(ok(()=>dk.getBoundingClientRect?.())?.width||rdW()||420);gB()?.setDragResizing?.(true);sa(D.documentElement,'data-ag-cs-resizing','1');tC(dk,'is-resizing',1);tC(h,'is-dragging',1);ok(()=>h.setPointerCapture?.(ev.pointerId));bL(1);rO=1;});
    h.addEventListener?.('keydown',(ev)=>{const k=ev?.key;if(k!=='ArrowLeft'&&k!=='ArrowRight')return;ev?.preventDefault?.();const nx=clW((rdW()||420)+(k==='ArrowLeft'?(ev.shiftKey?40:16):-(ev.shiftKey?40:16)));sW(nx);svW(nx);});
    dk.appendChild(h);rH=h;sW();return h;
  };
  const sI=()=>{const px=mInset(W,D);sP(DTI,px+'px');return px;};
  const inFl=()=>{const h=R.h,p=h?.parentNode;return ga(D?.documentElement,YLD)==='1'||(S.open&&S.layout==='pinned'&&!!p&&p.id!=='ag-prism-overlay-portal'&&p!==D?.body);};
  const mBh=(hWidth)=>{if(!S.open||S.layout==='drawer'||!hasBH())return Z0;const w=Number(W?.innerWidth||D?.documentElement?.clientWidth||0),ns=bhs();if(w<=0||!ns.length)return Z0;const isYield=ga(D?.documentElement,YLD)==='1',inFlow=isYield||inFl(),curDockW=inFlow?(hWidth>0?hWidth:(rdW()||400)):0;let m=Infinity;for(const n of ns){const r=rc(n),effRight=r?(r.right+curDockW):0;if(!r||!(r.width>0&&r.height>0&&effRight>=w-48))continue;const sr0=rc(ok(()=>n.closest?.('[data-side-panel-focus-scope="true"]'))),le=sr0&&sr0.width>0?Math.min(r.left,sr0.left):r.left;if(le<m)m=le;}const wasFy=isYield||(S.layout==='pinned'&&!S.pinned),minLeft=wasFy?420:396;return Number.isFinite(m)?(m>=minLeft?{off:Math.max(0,Math.round(w-m)),fy:false}:{off:0,fy:true}):Z0;};
  const sLy=()=>{if(R.d||!S.open||lyF)return;lyF=qA(()=>{lyF=0;if(R.d||!S.open)return;if(gB()?.isTransitionGuarded?.()){if(!tO)tO=0;lyF=W?.setTimeout?.(()=>{lyF=0;if(!R.d&&S.open)ly();},180)||0;return;}ly();});};
  const cRO=()=>{if(rOb)ok(()=>rOb.disconnect());roT.clear();};
  const sRO=()=>{
    if(R.d||!S.open||!hasBH()||!isF(W?.ResizeObserver)){cRO();return;}
    if(!rOb)rOb=ok(()=>new W.ResizeObserver(()=>sLy()))||0;
    if(!rOb)return;
    const want=new Set(),ax=q(D,AX);if(ax)want.add(ax);for(const n of bhs())if(n)want.add(n);
    if(!want.size){cRO();return;}
    for(const n of[...roT])if(!want.has(n)){if(isF(rOb.unobserve)){ok(()=>rOb.unobserve(n));roT.delete(n);}else{cRO();break;}}
    for(const n of want)if(!roT.has(n)){ok(()=>rOb.observe(n));roT.add(n);}
  };
  const ly=()=>{const h=R.h;if(!h||!D)return;if(!S.open){const pExist=D.getElementById?.('ag-prism-overlay-portal')||q(D,'#ag-prism-overlay-portal'),p=pExist||getPortal(D)||D.body,l=S.pinned?'pinned':'overlay';S.layout=l;sa(h,'data-dock-layout',l);oA(D.documentElement,YLD,'');oA(D.documentElement,RSY,'');sP(DRO,'');oA(h,'data-dock-yield','');sP(DPI,'');sW();if(p&&h.parentNode!==p)p.appendChild(h);tC(R.sc,CL,1);tC(R.sc,'is-open',0);if(R.pB){tC(R.pB,ACT,S.pinned);sa(R.pB,'aria-pressed',yn(S.pinned));lb(R.pB,t(S.pinned?'actUnpin':'actPin'));}cRO();return;}const insetPx=mInset(W,D),inFlow=inFl(),hW=inFlow?(rc(h)?.width||rdW()||400):0,bh=mBh(hW),sh=q(D,'.agy-sheet'),ax=q(D,AX)||q(D,'[data-testid="overview-panel-host"]')?.parentNode,a=(S.open&&(S.pinned||bh.fy))?(sh||ax):null,pExist=a?null:(D.getElementById?.('ag-prism-overlay-portal')||q(D,'#ag-prism-overlay-portal')),p=a||pExist||getPortal(D)||D.body,l=S.pinned?'pinned':(S.open&&bh.fy&&a?'pinned':'overlay'),yld=!!(a&&sh&&a===sh),rs=findRs(D),rsy=!!(yld&&(insetPx===0||(rs&&q(rs,'[data-testid="toggle-aux-sidebar"]')&&!q(rs,'[data-testid="custom-window-controls"]')))),pinInset=rsy?0:Math.max(0,insetPx-Math.max(0,Math.round(+(rc(a||h)?.top)||0)));S.layout=l;sa(h,'data-dock-layout',l);oA(D.documentElement,YLD,yld?'1':'');oA(D.documentElement,RSY,rsy?'1':'');const off=l==='overlay'&&S.open&&bh.off>0?bh.off:0;sP(DRO,off>0?off+'px':'');oA(h,'data-dock-yield',off>0?'1':'');sP(DTI,insetPx+'px');sP(DPI,l==='pinned'?pinInset+'px':'');sW();if(p&&h.parentNode!==p)p.appendChild(h);tC(R.sc,CL,!S.open||l==='pinned');tC(R.sc,'is-open',S.open&&l!=='pinned');if(R.pB){tC(R.pB,ACT,S.pinned);sa(R.pB,'aria-pressed',yn(S.pinned));lb(R.pB,t(S.pinned?'actUnpin':'actPin'));}sRO();};
  const tm=()=>{if(!R.h)return;const a=B.resolveThemeAttrs(S.config,D,W,io),e=a.theme;S.theme=e;S.lang=a.lang;S.agyDockManaged=a.agyDockManaged;sas(R.h,{'data-theme':e,'data-accent':a.accent,'data-dark-tone':a.darkTone,'data-light-paper':a.lightPaper,'data-skin':a.skin,[OPEN]:S.open?'1':'0'});oA(R.h,'data-glass',a.glass);oA(R.h,'data-agy-dock',a.agyDockManaged?'1':'');const fs=String(S.config?.uiFontSize||'');sP('--ag-dock-font-size',/^(?:12|14|16)px$/.test(fs)?fs:'');if(rH)sa(rH,AL,t('dockResizeLabel'));sS();};
  const sHT=(ov,ef)=>{if(R.d)return;const pT=S.theme,pO=S.config.themeOverride,rE=ef;if(aO(ov))S.config.themeOverride=ov;else if(S.config.themeOverride!=='auto'&&aT(ef))S.config.themeOverride=ef;tm();if(aT(rE)&&S.config.themeOverride==='auto'&&S.theme!==rE){S.theme=rE;sa(R.h,'data-theme',rE);}sS();if(S.theme!==pT||S.config.themeOverride!==pO){uH();if(S.open&&(S.activeTab==='appearance'||S.activeTab==='themes'||S.activeTab==='wallpaper'||S.modifiedOnly))dr({preserveScroll:true});}};
  const sTM=(m)=>{
    if(R.d)return null;const rq=aO(m)?m:'toggle';
    if(isF(W?.__agPrismToggleTheme)){const pT=S.theme,r=ok(()=>W.__agPrismToggleTheme(rq)),ov=r?.mode||r?.themeOverride,ef=r?.resolvedTheme||r?.effectiveTheme;if(aO(ov))sHT(ov,ef);else if(rq!=='toggle')sHT(rq,ef||(rq==='auto'?B.resolveHostTheme?.(D):rq));else{const ht=aT(ef)?ef:(B.resolveHostTheme?.(D)||''),nx=aT(ht)&&ht!==pT?ht:(pT==='dark'?'light':'dark');sHT(nx,nx);}return{mode:S.config.themeOverride,resolvedTheme:S.theme};}
    const nx=rq==='toggle'?(S.theme==='dark'?'light':'dark'):rq;
    pC({themeOverride:nx});
    return{mode:S.config.themeOverride,resolvedTheme:S.theme};
  };
  const onHA=(recs)=>{
    const h=D?.documentElement;if(R.d||!h)return;
    let bhc=0,oth=!Array.isArray(recs);
    if(!oth)for(const m of recs){if(m?.attributeName===BH)bhc=1;else oth=1;}
    if(bhc){sRO();if(S.open)sLy();}
    if(!oth)return;
    const hl=ga(h,'data-ag-cs-lang'),lc=ok(()=>W?.__agPrism?.getState?.()?.cfg),nl=lc?.language||hl||'';let ch=0;
    if(nl&&nl!==S.config.language&&(hl||lc?.language)){const nn=B.normalizeLang(nl,D,W);if(nn!==S.lang||(lc?.language&&lc.language!==S.config.language)){if(lc?.language)S.config.language=lc.language;S.lang=nn;ch=1;}}
    const ov=ga(h,'data-ag-cs-theme-override'),th=ga(h,'data-ag-cs-theme');
    if(aO(ov))sHT(ov,th);else if(aT(th))sHT(S.config.themeOverride==='auto'?'auto':th,th);else tm();
    if(ch){uH();if(S.open&&!R.isD?.())dr({preserveScroll:true});}
    gT()?.sync?.();
  };
  const onTS=(ev)=>{if(R.d)return;const d=isO(ev?.detail)?ev.detail:{},ov=d.mode||d.themeOverride,ef=d.resolvedTheme||d.effectiveTheme;if(aO(ov)||aT(ef))sHT(ov,ef);else onHA();};
  const TID='ag-prism-dock-trigger',TS=`[data-testid="${TID}"]`;
  const tr=()=>{if(R.d||!D)return false;rE?.();const b=q(D,TBAR);if(!b)return false;const dp=q(b,TS);if(dp&&dp!==tB)ok(()=>dp.remove());const op=S.open?'1':'0',ex=yn(S.open);if(!tB){const tt=t('dockTriggerTooltip');tB=R.bt(TID,{'data-testid':TID,'data-ag-no-i18n':'1','data-agi18n-ignore':'true','data-ag-owned':'1',[AL]:tt,title:tt,'aria-expanded':ex,[OPEN]:op,onClick:(e)=>{e?.preventDefault?.();e?.stopPropagation?.();tg();}});const g=R.ic('prism',18);g&&tB.appendChild(g);}else sas(tB,{'aria-expanded':ex,[OPEN]:op});const ov=q(b,'[data-testid="toggle-overview-panel"]');if(ov&&ov.parentNode===b){if(!isPrev(b,tB,ov))b.insertBefore(tB,ov);}else if(tB.parentNode!==b)b.appendChild(tB);gT()?.sync?.();const thT=q(b,'#ag-prism-theme-toggle');if(thT&&thT.parentNode===b&&!isPrev(b,thT,tB))b.insertBefore(thT,tB);return true;};
  const fTG=(m)=>{if(R.d||!m)return false;if(m.type==='attributes')return Boolean(S.open&&hasBH()&&m.attributeName===HB);if(m.type!=='childList')return false;if((S.open&&hasBH())||!tB?.isConnected)return true;const tg=m.target,tp=tB.parentNode;return tg===tp||tg===tp?.parentNode||ga(tg,'data-testid')==='pane-titlebar-toolbar';};
  const sTG=(recs)=>{if(R.d)return;if(Array.isArray(recs)&&recs.length&&!recs.some(fTG))return;if(S.open&&hasBH()&&(!Array.isArray(recs)||recs.some((m)=>m?.attributeName===HB||m?.type==='childList')))sLy();if(tw||(tB?.isConnected&&(!R.tC||R.tC.hasBtn?.())))return;tw=1;rf=qA(()=>{tw=0;rf=0;if(!R.d)tr();});};
  const bO=()=>{
    const bs=gB(),h=D?.documentElement,af=['data-ag-cs-theme','data-ag-cs-theme-override','data-ag-cs-lang','data-ag-prism-wallpaper','data-ag-wp-live',BH];
    const sub=(k,fn,op,fb)=>{if(isF(bs?.subscribe))return ok(()=>bs.subscribe(k,fn,{doc:D,win:W,...op}))||0;if(isF(W?.MutationObserver))return ok(()=>{const o=new W.MutationObserver(fn);o.observe(fb(),op.observeOptions||{childList:true,subtree:true});return o;})||0;return 0;};
    if(!tO&&!uH0&&h){const r=sub('prism-dock-theme',onHA,{priority:'high',observeBody:true,observeOptions:{childList:false,subtree:false,attributes:true,attributeFilter:af}},()=>h);if(isF(r))uH0=r;else tO=r;}
    tr();
    if(!ob&&!uT&&D?.body){const r=sub('prism-dock-trig',sTG,{priority:'low',throttleMs:160,filter:fTG,observeOptions:{childList:true,subtree:true,attributes:true,attributeFilter:[HB]}},()=>q(D,TBAR)?.parentNode||q(D,'.agy-shell,.agy-inset-shell')||D.body);if(isF(r))uT=r;else ob=r;}
    if(!bMo&&!uH0&&D?.body&&isF(W?.MutationObserver))bMo=ok(()=>{const o=new W.MutationObserver(()=>{sRO();if(S.open)sLy();});o.observe(D.body,{attributes:true,attributeFilter:[BH,HB],subtree:true,childList:false});return o;})||0;
    sRO();
  };
  const ds=()=>{if(rf)qA(rf,1);rf=0;if(rF)qA(rF,1);rF=0;if(lyF)qA(lyF,1);lyF=0;tw=0;ra(D?.documentElement,'data-ag-cs-resizing');ra(D?.documentElement,YLD);ra(D?.documentElement,RSY);sRP(DUW);sP(DRO);sP(DPI);ra(R.h,'data-dock-yield');if(drEnd){ok(drEnd);drEnd=0;}rO=0;ok(()=>rH?.remove?.());rH=0;for(const f of[uT,uH0])if(isF(f))ok(f);cRO();for(const o of[ob,tO,bMo])if(o)ok(()=>o.disconnect());uT=uH0=ob=tO=bMo=rOb=0;ok(()=>{tB?.remove?.();D?.getElementById?.(TRIG_CSS_ID)?.remove?.();});tB=0;};
  return{syncInset:sI,syncWidth:sW,bindResize:bR,lay:ly,thm:tm,setThemeMode:sTM,onThemeSwitch:onTS,trig:tr,bindObservers:bO,getTriggerBtn:()=>tB,destroy:ds};
}
const unp=(s,sp)=>{const o={};for(const p of s.split(';')){const[g,vs]=p.split('=');if(!sp)o[g]=vs;else for(const x of vs.split(' ')){const[k,v]=x.split(':');o[k]=g+(v||k);}}return F(o);};
const CLASSIC_SKIN_KEYS=new Set(['palette','lightPreset','darkAura','darkAuraStyle','accentTone','cornerStyle','logoInk']);
const keyToTab=(k)=>((k==='themeId'||k==='borealisHomePreset'||CLASSIC_SKIN_KEYS.has(k))?'themes':k==='mascot'?'mascot':(k==='promptEnhancer'||k.startsWith('thought'))?'ai':/^(?:theme|motion|chatFont|codeFont|codeLig|uiFont|terminalFont|customCss|customAssets|visualAccents|ambient|home|convRipple|userBubbleStyle|permissionIconTone|batterySaver)/.test(k)?'appearance':/^(?:telemetry|effort|periodic|composer|placeholder|sidebar|sidePanel|contextGuard|compactThreshold|project|smoothCaret|scrollBottom|contextMenu|omni|linkTarget)/.test(k)?'workspace':/^(?:codexFlow|sideStage|nativeSkin)/.test(k)?'system':'system');
const[WP_I18N,KEY_I18N,VAL_I18N]=[
  'wp=enabled:MasterEnable directorMood:OpticsMood stage:OpticsStage fit:Fit opacity:Opacity blurPx:Blur pauseOnBlur:PauseBlur adaptiveTint:AdaptiveTint bottomAura:BottomAura',
  'app=themeId:ThemeId borealisHomePreset:BorealisHomePreset uiFontSize:UiFontSize userBubbleStyle:UserBubbleStyle permissionIconTone:PermissionIconTone uiFont:UiFont uiFontCustom:UiFontCustom terminalFont:TerminalFont terminalFontCustom:TerminalFontCustom customCss:CustomCss;=pollIntervalMs:sysPollInterval prismDockPinned:actPin mascot:masGrpRoster hiddenDockTabs:sysModulesTitle features.dockWidthPx:dockResizeLabel telemetryCardOrder:wsTelCardOrder telemetryMetrics:wsTelMetrics codexFlow:modTitleCodexSuite',
  'ao.=warm host prism aura duotone neon subtle vivid follow cobalt iris amber mono sharp soft accent custom studio full ultra native obsidian:obs balanced:bal crystal:crys alabaster:alab foreground:fg default:def system-sans:sysSans medium:med performance:perf quality:qual nerd-mono:nerdMono;appTheme=dark:Dark light:Light;wpStage=melt:Melt island:Island aperture:Aperture;wpMood=editorial:Editorial focus:Focus;wpFit=cover:Cover contain:Contain;mas=crab:Crab minis:Minis quad:Quad quad-minis:QuadMinis;aiThought=machine:Machine ai:Llm llm:Llm;dock.ai.=preload expand bilingual;dock.sys.=stable:channelStable beta:channelBeta;ws=keyboard3d:Picker3d compact:Compact both:Both builtin:SidePane external:External smooth:Smooth instant:Instant',
].map((s)=>unp(s,1));
const LANG_NAMES=unp('zh-CN=简体中文;zh-TW=繁體中文;en=English;ja=日本語;ko=한국어;es=Español;fr=Français;de=Deutsch;tr=Türkçe;vi=Tiếng Việt;pt-BR=Português (BR)');
const FRESH_OVR=F({configVersion:2,homeRipple:false,ripple:'off',homeGlow:false,hiddenDockTabs:'wallpaper,mascot,ai',mascot:'off',convRipple:'off',features:F({wallpaper:false,mascot:false,ai:false})});
function collectMods(S,DEF,SKIP,st){
  const br=gB0(),nrm=isF(st?.normCfgVal)?st.normCfgVal:G.__agPrismDockStore?.normCfgVal,eq=isF(st?.eqVal)?st.eqVal:(br?.eqVal||/* CH20_ELIDE_START */((a,b)=>a===b)/* CH20_ELIDE_END */),o=[];
  const hT=Boolean(S.dlcState&&[...(S.dlcState.installed||[]),...(S.dlcState.packs||[])].some((p)=>p?.kind==='theme'&&p.installed!==false&&p.id!=='classic'&&p.id!=='lithos-demo'));
  const fr=Number(S.config?.configVersion)>=2;
  for(const[k,d0]of Object.entries(DEF)){if(k==='configVersion'||k==='features'||SKIP.has(k)||(k==='themeId'&&!hT))continue;const r=S.config[k];if(r==null)continue;const nv=isF(nrm)?nrm(k,r):r,d=(fr&&Object.prototype.hasOwnProperty.call(FRESH_OVR,k))?FRESH_OVR[k]:d0;if(!eq(nv,d)){const tb=keyToTab(k),sub=CLASSIC_SKIN_KEYS.has(k)?'classic':(k==='borealisHomePreset'?'borealis':'');o.push({key:k,current:nv,defVal:d,tab:tb,...(sub?{subtab:sub}:null)});}}
  const rw=S.config?.features?.dockWidthPx,dw=rw==null||rw===''?NaN:+rw;if(Number.isFinite(dw)&&Math.round(dw)!==420)o.push({key:'features.dockWidthPx',current:`${Math.round(dw)}px`,defVal:'420px',tab:'system',subtab:'general'});
  const wp=st&&isF(st.getState)&&isF(st.isModified)?st.getState()?.wallpaper:null;
  if(wp){
    const sk='dark',sl=wp.slots?.dark||{},wc=wp.config||{};
    for(const k of Object.keys(WP_I18N)){
      if(k==='enabled'){if(wc.enabled)o.push({key:'wp.enabled',wpField:k,slotKey:sk,current:true,defVal:false,tab:'wallpaper',subtab:'gallery'});continue;}
      if(k==='adaptiveTint'){if(wc.adaptiveTint!==void 0&&!wc.adaptiveTint)o.push({key:'wp.adaptiveTint',wpField:k,slotKey:sk,current:false,defVal:true,tab:'wallpaper',subtab:'optics'});continue;}
      if(k==='fit'&&sl.fit===void 0&&wc.fit===void 0)continue;
      if(st.isModified('wp.'+k,sk)){
        const cur=k==='opacity'?(sl.exposure??sl.opacity??wc.exposure??wc.opacity):(k==='bottomAura'?(sl.advanced?.bottomAura??wc.advanced?.bottomAura??sl.bottomAura??wc.bottomAura):(sl[k]!==void 0?sl[k]:wc[k]));
        o.push({key:'wp.'+k,wpField:k,slotKey:sk,current:cur,defVal:st.getDefaultValue('wp.'+k,sk),tab:'wallpaper',subtab:'optics'});
      }
    }
  }
  return o;
}
const UF=F({pollIntervalMs:' ms',ambientIntensity:'%',targetFps:' FPS',compactThreshold:'%'});
function formatModVal(t,lg,tL,k,v){
  if(v===true||v==='on')return t('dock.common.on');if(v===false||v==='off')return t('ao.off');
  if(v==='auto')return t(k==='themeOverride'?'appThemeAuto':'dock.common.auto');if(v===''||v==null)return t('ao.def');
  const s=String(v);
  if(k==='language'&&LANG_NAMES[s])return LANG_NAMES[s];
  if(UF[k]&&/^\d+$/.test(s))return s+UF[k];
  if(k==='hiddenDockTabs')return s.split(',').map((i)=>i.trim()).filter(Boolean).map(tL).join(', ')||t('ao.def');
  if(k==='wp.opacity'&&Number.isFinite(+v))return `${Math.round(+v*100)}%`;if(k==='wp.blurPx'&&Number.isFinite(+v))return `${Math.round(+v)}px`;
  if(s==='immersive')return t(k==='thoughtView'?'dock.ai.immersive':'wpMoodImmersive');
  if(s==='standard')return t(k==='periodicModelPicker'?'wsPicker2d':'ao.std');if(s==='classic')return t(k==='themeId'?'appThemeClassic':'ao.classic');
  return VAL_I18N[s]?t(VAL_I18N[s]):s;
}
function resolveModTitle(o,ms,ctx,t){
  if(o.wpField&&WP_I18N[o.wpField])return t(WP_I18N[o.wpField]);
  let x=0;try{x=isF(ms?.[o.tab]?.getSearchItems)?ms[o.tab].getSearchItems(ctx):0;}catch{}
  if(Array.isArray(x)){const h=x.find((u)=>u&&(u.key===o.key||u.id===`${o.tab}:${o.key}`)),l=h&&(h.title||h.label);if(typeof l==='string'&&l.trim())return l.trim();}
  return KEY_I18N[o.key]?t(KEY_I18N[o.key]):o.key;
}
function focusFieldIn(m,raw,cls,tT,dead,o){
  const s=String(raw||'').trim().replace(/[^a-zA-Z0-9_:.-]/g,'');if(!s||!m)return null;
  let g=q(m,`[data-field-id="${s}"]`)||q(m,`#${s.replace(/[\\:.]/g,'\\$&')}`);
  if(!g)for(const a of'prism-control prism-key dock-section dock-control dock-setting dock-group profile-id dlc-id module-id'.split(' '))if((g=q(m,`[data-${a}="${s}"]`)))break;
  if(!g)return null;
  const op=(n)=>{if(n&&!n.open){n.open=true;sa(n,'open','');}},isB=(n)=>!!(n&&(ga(n,'data-collapsed')==='1'||n.inert===true||n.hasAttribute?.('inert'))),tn=(n)=>String(n?.tagName||'').toUpperCase();
  let bw=0;for(let p=g;p&&p!==m;p=p.parentElement||p.parentNode)if(isB(p)){bw=p;break;}
  const tg=bw?(bw.previousElementSibling||bw.closest?.('[data-prism-group],[data-dock-section],.prism-card,.dock-card')||bw.parentElement||g):g;
  for(let p=tg;p&&p!==m;p=p.parentElement||p.parentNode)if(tn(p)==='DETAILS')op(p);
  if(bw)try{o?.onBlockedParent?.(tg,g);}catch{}else op(q(g,'details'));
  try{tg.scrollIntoView?.({behavior:'smooth',block:'center'});}catch{}
  tg.classList?.add?.(cls);
  if(!bw)try{(/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(tn(tg))?tg:q(tg,'input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),[tabindex]'))?.focus?.();}catch{}
  const id=setTimeout(()=>{tT?.delete?.(id);if(!dead?.())tg.classList?.remove?.(cls);},1800);tT?.add?.(id);return tg;
}
function resetModItem(R,o){
  const{S,D,W,gS,cW,cD,pC,shErr,uH,dr,ht,hidSet,isO,ok,ra}=R,st=gS?.(),rd=()=>{uH();if(S.open&&S.modifiedOnly)dr({preserveScroll:true});};
  if(o.wpField){
    if(o.wpField==='enabled'){
      const wp=st?.getState?.()?.wallpaper||{},pr=wp.preWallpaperTheme||wp.config?.preWallpaperTheme||'auto';
      return Promise.resolve(cW('save-config',{enabled:false,preWallpaperTheme:pr,slot:'dark',slotKey:'dark'})).then((r)=>{if(r&&r.ok!==false){ra(D?.documentElement,'data-ag-prism-wallpaper');ra(D?.documentElement,'data-ag-wp-live');ok(()=>st?.setWallpaperState?.({...(isO(r.config)?r.config:null),enabled:false,preWallpaperTheme:pr}));if(/^(?:auto|dark|light)$/.test(pr))ht.setThemeMode(pr);}else if(r&&r.ok===false)shErr(r);rd();});
    }
    return Promise.resolve(cW('reset-optics-field',{field:o.wpField==='bottomAura'?'advanced.bottomAura':o.key,slotKey:o.slotKey})).then(async(r)=>{if(r&&r.ok!==false&&st){if(isO(r.config)||isO(r.slots))S.wallpaper=st.setWallpaperState(r);else{await st.setConfigKey(o.key,o.defVal,R.ctx);S.wallpaper=st.getState().wallpaper;}}else if(r&&r.ok===false)shErr(r);rd();});
  }
  if(o.key==='themeOverride')return ht.setThemeMode('auto');
  if(o.key==='features.dockWidthPx'){
    const prevW=isO(S.config.features)?S.config.features.dockWidthPx:void 0;
    if(isO(S.config.features))delete S.config.features.dockWidthPx;
    ht.syncWidth?.();
    const fail=(er)=>{if(prevW!==void 0)S.config.features={...(isO(S.config.features)?S.config.features:null),dockWidthPx:prevW};ht.syncWidth?.();shErr(er);};
    return Promise.resolve(cD('dock-set-width',{widthPx:420})).then((r)=>{if(r?.ok===false)fail(r);rd();},(e)=>{fail(e);rd();});
  }
  if(o.key==='hiddenDockTabs'){const ids=[...hidSet(S.config.hiddenDockTabs)];if(ids.length&&isF(W?.__agPrismDockCall))return(async()=>{for(const id of ids){const r=await cD('module-enable',{moduleId:id});if(r&&r.ok===false){shErr(r);break;}}rd();})();}
  pC({[o.key]:o.defVal});
}
function renderSearch(R,m,q0){
  const{S,W,t,el,dv,bt,tabLbl:tL,hidSet,clrQ,reenable:re,switchTab:sw,setPinned:sP,empty,reg,ctx,isO,ALL_TABS}=R;
  const{modules:ms}=reg(W),h=hidSet(S.config.hiddenDockTabs),p=[],qr=q0.trim().toLowerCase(),sc='dock-search-card';
  p.push({id:'dock:prismDockPinned',key:'prismDockPinned',fieldId:'prismDockPinned',tab:'system',subtab:'general',title:t('actPin'),sectionLabel:t('dockTitle'),keywords:['pin','dock','固定','置顶'],onRun:()=>{clrQ();sP(!S.pinned);}});
  for(const i of ALL_TABS){const x=isF(ms[i]?.getSearchItems)?(ms[i].getSearchItems(ctx)||[]):[];if(Array.isArray(x)&&x.length){for(const o of x)if(isO(o))p.push({...o,tab:o.tab||i,hiddenModule:h.has(o.tab||i)});}else if(h.has(i))p.push({id:`module-${i}`,tab:i,title:tL(i),desc:t('searchDisabledModule'),keywords:[i,tL(i)],hiddenModule:true});}
  const hs=p.filter((o)=>{if(S.agyDockManaged&&o.managedHide)return false;const w=Array.isArray(o.keywords)?o.keywords:typeof o.keywords==='string'?[o.keywords]:[];return[o.title,o.label,o.desc,o.description,o.key,o.sectionLabel,o.section,o.tab,tL(o.tab),...w].filter(Boolean).join(' ').toLowerCase().includes(qr);});
  if(!hs.length)return empty(t('searchNoMatch'));
  const l=dv('dock-search-results');
  for(const o of hs){
    const d=o.desc||o.description,f=o.fieldId||o.key||o.sectionId||o.section||'',sl=o.sectionLabel||(o.section&&o.section!==f?o.section:'');
    const ac=()=>{if(isF(o.onRun))return o.onRun();if(o.hiddenModule)return void re(o.tab);clrQ();sw(o.tab,o.subtab||o.subTab||'',{highlightSection:f});};
    const c=el('div',{class:o.hiddenModule||o.disabled||o.collapsed?`${sc} is-muted`:sc,'data-search-tab':o.tab,'data-search-key':o.key||o.id||'',role:'button',tabindex:'0',onClick:()=>{if(!o.hiddenModule)ac();},onKeydown:(ev)=>{if(!ev||ev.isComposing||ev.keyCode===229)return;if(ev.key==='Enter'||ev.key===' '||ev.code==='Space'){ev.preventDefault?.();ac();}}},dv(`${sc}-main`,el('div',{class:`${sc}-title`,text:String(o.title||o.label||o.key||'')}),el('div',{class:`${sc}-meta`,text:[tL(o.tab),sl].filter(Boolean).join(' / ')}),d?el('div',{class:`${sc}-desc`,text:String(d)}):null),o.hiddenModule?bt('dock-reenable-btn',{'data-reenable-module':o.tab,text:t('btnReenableModule'),onClick:(e)=>{e?.stopPropagation?.();void re(o.tab);}}):(o.disabled||o.collapsed?el('span',{class:'dock-badge is-muted',text:t('searchDisabledModule')}):null));
    c.__agRunSearch=ac;l.appendChild(c);
  }
  m.appendChild(l);
}
function renderModified(R,m){
  const{S,W,t,el,dv,bt,tabLbl:tL,gMod,switchTab:sw,empty,reg,ctx}=R,x=gMod(),dm='dock-modified-';
  if(!x.length)return empty(t('modifiedFilterEmpty'));
  const l=dv(`${dm}list`),ms=reg(W).modules;
  for(const o of x){
    const w=resolveModTitle(o,ms,ctx,t),fm=(v)=>formatModVal(t,S.lang,tL,o.key,v),d=fm(o.defVal),c=fm(o.current),rl=`${t('btnResetDefault')}: ${d}`;
    const rb=bt('dock-reset-btn',{title:rl,[AL]:`${t('btnResetDefault')} ${w}`,onClick:()=>{void resetModItem(R,o);}},el('span',{class:'dot-icon','aria-hidden':'true',text:'\u21ba'}));
    sa(rb,'title',rl);l.appendChild(el('div',{class:`${dm}row`,'data-modified-key':o.key},el('div',{class:`${dm}info`,onClick:()=>{S.modifiedOnly=false;sw(o.tab,o.subtab||'',{highlightSection:o.key});}},el('div',{class:`${dm}key`,text:w}),el('div',{class:`${dm}diff`,text:`${tL(o.tab)} · ${d} \u2192 ${c}`})),rb));
  }
  m.appendChild(l);
}
const eqCfg=(a,b)=>{
  if(a===b)return true;
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
    const aa=Array.isArray(a);if(aa!==Array.isArray(b))return false;
    if(aa)return a.length===b.length&&a.every((v,i)=>eqCfg(v,b[i]));
    const ka=Object.keys(a),kb=Object.keys(b);
    return ka.length===kb.length&&ka.every((k)=>Object.prototype.hasOwnProperty.call(b,k)&&eqCfg(a[k],b[k]));
  }
  return gB0()?.eqVal?gB0().eqVal(a,b):false;
};
const hasNode=(r,n)=>{if(!r||!n)return false;if(isF(r.contains))return!!r.contains(n);for(let c=n;c;c=c.parentNode||c.parentElement)if(c===r)return true;return false;};
const isFormEd=(m,sr,D)=>{
  const ae=(sr?.activeElement&&hasNode(m,sr.activeElement)?sr.activeElement:null)||(D?.activeElement&&hasNode(m,D.activeElement)?D.activeElement:null);
  if(!ae)return false;
  const tn=String(ae.tagName||'').toUpperCase();
  if(tn==='TEXTAREA'||tn==='SELECT'||ae.isContentEditable||ga(ae,'contenteditable')==='true')return true;
  if(tn==='INPUT'){const tp=String(ae.type||ga(ae,'type')||'text').toLowerCase();return!/^(?:range|button|submit|reset|checkbox|radio)$/.test(tp);}
  return false;
};
const keyHitsTab=(k,tab)=>{
  if(k==='language'||k==='lang'||k==='hiddenDockTabs')return true;
  if(k==='showDownloadableContent')return tab==='system'||tab==='wallpaper'||tab==='workspace';
  if(k==='performanceMode'||k==='motionLevel')return tab==='appearance'||tab==='workspace';
  if(k==='ignoreReducedMotion'||k==='targetFps')return tab==='appearance';
  if(k==='themeId')return tab==='themes'||tab==='appearance';
  if(k==='features')return tab==='system'||tab==='wallpaper'||tab==='mascot'||tab==='ai';
  return keyToTab(k)===tab;
};
function syncNeedsDraw(S,m,sr,D,chKs,meta){
  if(!S?.open)return false;
  if(meta?.tabChanged)return true;
  const any=Boolean((chKs&&chKs.length)||meta?.wpCh||meta?.thCh||meta?.layCh);
  if(!any)return false;
  if(isFormEd(m,sr,D))return false;
  if(meta?.langCh||meta?.mgrCh||S.modifiedOnly||String(S.searchQuery||'').trim())return true;
  if(meta?.themeCh&&(S.activeTab==='appearance'||S.activeTab==='themes'||S.activeTab==='wallpaper'))return true;
  if(meta?.wpCh&&S.activeTab==='wallpaper')return true;
  return Array.isArray(chKs)&&chKs.some((k)=>keyHitsTab(k,S.activeTab));
}
const normWp=(r,isO)=>isO(r?.config)?{...r,...r.config,config:r.config,...(isO(r.steam)?{steam:r.steam}:null),...(isO(r.slots)?{slots:r.slots}:null)}:r;
function syncShell(R,cfg,wpState){
  const{S,D,isO,ok,aCfg,css,dPr,init,ht,gS,hidSet}=R;
  const force=cfg===void 0&&wpState===void 0;
  const pT=S.theme,pL=S.lang,pP=S.pinned,pM=S.agyDockManaged,pAt=S.activeTab,pH=(S.hiddenTabs||[]).join(',');
  const pW=isO(wpState)?ok(()=>JSON.stringify(S.wallpaper||null))||'':'';
  const u=isO(cfg)?aCfg(cfg):null;
  let wpCh=0;
  if(isO(wpState)){const w=gS?.()?.setWallpaperState?.(normWp(wpState,isO));if(w){S.wallpaper=w;wpCh=(ok(()=>JSON.stringify(w))||'')!==pW?1:0;}}
  if(!init())return false;
  css();ht.thm();
  const chKs=u?Object.keys(u):[],nxH=[...hidSet(S.config.hiddenDockTabs)].join(',');
  const themeCh=S.theme!==pT,langCh=S.lang!==pL,mgrCh=S.agyDockManaged!==pM,thCh=themeCh||langCh||mgrCh,layCh=S.pinned!==pP||nxH!==pH;
  if(!force&&!chKs.length&&!wpCh&&!thCh&&!layCh){ht.trig();return true;}
  ht.lay();R.uH();ht.syncWidth?.();ht.trig();
  if((force&&S.open&&!isFormEd(R.m,R.sr,D))||syncNeedsDraw(S,R.m,R.sr,D,chKs,{tabChanged:S.activeTab!==pAt,wpCh,thCh,themeCh,langCh,mgrCh,layCh}))dPr();
  return true;
}
function hydCfg(R,cfg,bEp){
  const{S,D,aCfg,dPr,ht,sAT,uH}=R;
  const pT=S.theme,pL=S.lang,pM=S.agyDockManaged,pAt=S.activeTab;
  const u=aCfg(cfg,!0,bEp,!1),ks=u?Object.keys(u):[];
  if(!ks.length)return;
  sAT();ht.thm();ht.lay();uH();ht.syncWidth?.();
  if(syncNeedsDraw(S,R.m,R.sr,D,ks,{tabChanged:S.activeTab!==pAt,thCh:S.theme!==pT||S.lang!==pL||S.agyDockManaged!==pM,themeCh:S.theme!==pT,langCh:S.lang!==pL,mgrCh:S.agyDockManaged!==pM}))dPr();
}
function hydWp(R,r){
  const{S,D,isO,ok,gS,uH,dPr}=R,st0=gS?.();if(!st0)return;
  const pW=ok(()=>JSON.stringify(S.wallpaper||null))||'',w=st0.setWallpaperState?.(normWp(r,isO));
  if(w){S.wallpaper=w;if((ok(()=>JSON.stringify(w))||'')!==pW){uH();S.activeTab==='wallpaper'&&!isFormEd(R.m,R.sr,D)&&dPr();}}
}
const api={ICONS,TRIG_CSS_ID,FRESH_OVR,mkIcon,getPortal,isMac,isPrev,keyToTab,eqCfg,isFormEd,syncNeedsDraw,syncShell,hydCfg,hydWp,collectMods,formatModVal,resolveModTitle,focusFieldIn,resetModItem,renderSearch,renderModified,createDockHostTrigger};
G.__agPrismDockHostTrigger=api;if(typeof window!=='undefined'&&window!==G)window.__agPrismDockHostTrigger=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);
