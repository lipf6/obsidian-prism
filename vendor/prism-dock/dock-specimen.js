// Obsidian Prism Dock -- v2 Swiss Optical Specimen, Viewfinder, Status Header & Dialkit Slider Helper
// Pure DOM (0 HTML-sink writes), loaded before tab modules in Ch20 Prism Dock.
(function(r,f){'use strict';const a=f(r);if(r)r.__agPrismDockSpecimen=a;if(typeof globalThis!=='undefined'&&globalThis&&globalThis!==r)globalThis.__agPrismDockSpecimen=a;if(typeof window!=='undefined'&&window&&window!==r)window.__agPrismDockSpecimen=a;if(typeof module==='object'&&module.exports)module.exports=a;})(typeof globalThis!=='undefined'?globalThis:(typeof window!=='undefined'?window:this),function(G){'use strict';
  const VERSION='2.0.0';
  const Fn=(v)=>typeof v==='function',O=(v)=>!!(v&&typeof v==='object'&&!Array.isArray(v));
  const gK=(x)=>x?.uiKit||G?.__agPrismDockUiKit||(typeof window!=='undefined'?window.__agPrismDockUiKit:null)||null;
  const gB=(x)=>x?.bridges||G?.__agPrismDockBridges||(typeof window!=='undefined'?window.__agPrismDockBridges:null)||null;
  const tx=(x,k,fb)=>{const f=gB(x)?.tx;if(Fn(f))return f(x,k,fb);return(/* CH20_ELIDE_START */(()=>{if(Fn(x?.t)){try{const r=x.t(k,fb);if(typeof r==='string'&&r.trim()&&r!==k)return r;}catch{}}return typeof fb==='string'?fb:String(k??'');})()/* CH20_ELIDE_END */)||'';};
  const mk=(x,tg,o,ch)=>{
    const k=gK(x);
    if(Fn(k?.mk))return k.mk(x,tg,o,ch);
    return(/* CH20_ELIDE_START */(()=>{
      const d=x?.doc||x?.win?.document||(typeof document!=='undefined'?document:null);
      const n=d?.createElement?.(tg);if(!n)return null;
      if(O(o)){
        if(o.class)n.className=o.class;
        if(o.text!=null&&o.text!=='')n.textContent=String(o.text);
        if(o.style&&n.style){if(typeof o.style==='string')n.style.cssText=o.style;else if(O(o.style))for(const[sk,sv]of Object.entries(o.style)){if(sk.startsWith('--'))n.style.setProperty?.(sk,String(sv??''));else n.style[sk]=sv;}}
        if(O(o.attrs))for(const[ak,av]of Object.entries(o.attrs))if(av!=null&&av!==false)n.setAttribute?.(ak,av===true?'':String(av));
      }
      if(Array.isArray(ch))for(const c of ch)if(c&&typeof c==='object')n.appendChild(c);
      return n;
    })()/* CH20_ELIDE_END */)||null;
  };
  const dv=(x,c,ch)=>mk(x,'div',{class:c},ch),sp=(x,c,o,ch)=>mk(x,'span',{...(c?{class:c}:null),...o},ch),AH={attrs:{'aria-hidden':'true'}};
  const ACC_MAP={
    follow:{d:'#8ab4f8',l:'#42403a',g:'rgba(138,180,248,0.24)'},
    cobalt:{d:'#4f8ef7',l:'#2563eb',g:'rgba(79,142,247,0.28)'},
    iris:{d:'#9a7cf7',l:'#6d4aff',g:'rgba(154,124,247,0.26)'},
    amber:{d:'#e09a3c',l:'#b4690e',g:'rgba(224,154,60,0.26)'},
    mono:{d:'#b4bac8',l:'#181816',g:'rgba(180,186,200,0.16)'},
  };
  const RAD_MAP={sharp:'2px',balanced:'5px',soft:'9px'};
  const STR_MAP={subtle:'0.52',balanced:'0.88',vivid:'1'};

  function renderAppearanceSpecimen(ctx,opts={}){
    const o=O(opts)?opts:{},isL=o.resolvedTheme==='light';
    const pal=String(o.palette||'obsidian'),gs=String(o.glowStyle||'prism'),gStr=String(o.glowStrength||'subtle');
    const accKey=String(o.accentTone||'follow'),acc=ACC_MAP[accKey]||ACC_MAP.follow;
    const ambNum=Math.max(0,Math.min(100,Number(o.ambientIntensity??70)||0));
    const rad=RAD_MAP[String(o.cornerStyle||'balanced')]||'5px';
    const vaOn=!!o.visualAccents;
    const palLbl=isL?(o.lightPreset==='crystal'?tx(ctx,'ao.crys','Crystal'):tx(ctx,'ao.alab','Alabaster')):(pal==='host'?tx(ctx,'ao.host','Native'):(pal==='warm'?tx(ctx,'ao.warm','Warm'):tx(ctx,'ao.obs','Obsidian')));
    const glowLbl=gs==='neon'?tx(ctx,'ao.neon','Neon'):tx(ctx,'ao.prism','Prism');
    const rimGrad=gs==='neon'
      ?'linear-gradient(90deg,transparent,#38bdf8 24%,#a855f7 52%,#f472b6 78%,transparent)'
      :(pal==='warm'&&!isL?'linear-gradient(90deg,transparent,#e08a58 22%,#eab34d 54%,#d97757 82%,transparent)':'var(--prism-top-sheen)');
    const stObj={
      '--spec-radius':rad,
      '--spec-accent':isL?acc.l:acc.d,
      '--spec-accent-glow':acc.g,
      '--spec-bg-glow':((ambNum/100)*0.72).toFixed(2),
      '--spec-rim-gradient':rimGrad,
      '--spec-rim-opacity':STR_MAP[gStr]||'0.78',
    };
    if(vaOn){
      stObj['--spec-bubble-bg']=isL?`color-mix(in srgb,${acc.l} 10%,#fbf9f4)`:`color-mix(in srgb,${acc.d} 16%,#2e313d)`;
      stObj['--spec-bubble-border']=isL?`color-mix(in srgb,${acc.l} 26%,transparent)`:`color-mix(in srgb,${acc.d} 34%,transparent)`;
    }
    const ln=(c)=>dv(ctx,'swiss-spec-line '+c);
    const spec=mk(ctx,'div',{class:'swiss-specimen',style:stObj,attrs:{'data-testid':'prism-appearance-specimen','aria-hidden':'true'}},[
      dv(ctx,'swiss-spec-ambient'),
      dv(ctx,'swiss-spec-top',[
        sp(ctx,'swiss-spec-label',0,[
          sp(ctx,'',{text:tx(ctx,'swSpecimenTag','Live Optical Specimen')}),
          sp(ctx,'swiss-spec-meta',{text:`${palLbl} \u00b7 ${glowLbl}`}),
        ]),
        sp(ctx,'swiss-signal-dot'),
      ]),
      dv(ctx,'swiss-spec-ide',[
        dv(ctx,'swiss-spec-side',[
          dv(ctx,'swiss-spec-dots',[sp(ctx),sp(ctx),sp(ctx)]),
          ln('is-active'),ln('w64'),ln('w52'),ln('w64'),
        ]),
        dv(ctx,'swiss-spec-chat',[
          dv(ctx,'swiss-spec-msgs',[
            dv(ctx,'swiss-spec-ai',[ln('w92'),ln('w66')]),
            dv(ctx,'swiss-spec-user',[ln('w92'),ln('w66')]),
          ]),
          dv(ctx,'swiss-spec-comp',[sp(ctx,'swiss-spec-comp-bar'),sp(ctx,'swiss-spec-comp-send')]),
        ]),
      ]),
    ]);
    return mk(ctx,'div',{class:'swiss-hero-band',attrs:{'data-dock-section':'appearance-specimen'}},[spec]);
  }

  function renderWallpaperViewfinder(ctx,opts={}){
    const o=O(opts)?opts:{},eff=String(o.slotKey||'dark'),en=!!o.enabled;
    const dot=sp(ctx,'swiss-signal-dot'+(en?'':' is-off'),{attrs:{'data-role':'vf-signal-dot','aria-hidden':'true'}});
    const nameEl=sp(ctx,'wp-strip-name');
    const hudLeft=dv(ctx,'wp-strip-top',[dv(ctx,'wp-strip-titles wp-strip-info',[dot,nameEl]),o.lightBadge||null].filter(Boolean));
    const hudRight=dv(ctx,'swiss-vf-hud-actions',[o.masterToggle||null].filter(Boolean));
    return mk(ctx,'div',{class:'wp-current-strip swiss-viewfinder',attrs:{'data-testid':'prism-wp-current-strip','data-slot':eff}},[
      mk(ctx,'div',{class:'wp-thumb-mini',...AH}),
      mk(ctx,'div',{class:'swiss-vf-vignette',...AH}),
      ...['tl','tr','bl','br'].map((p)=>sp(ctx,'swiss-vf-bracket '+p,AH)),
      dv(ctx,'wp-strip-meta swiss-vf-hud',[hudLeft,hudRight]),
    ]);
  }

  function renderSwissStatusHeader(ctx,opts={}){
    const o=O(opts)?opts:{},tc=(a,t)=>t==='amber'?' is-amber':(a===false?' is-off':'');
    const dot=sp(ctx,'swiss-signal-dot'+tc(o.active,o.tone),AH);
    const txt=sp(ctx,'swiss-status-text',{text:String(o.text||'')});
    const meta=sp(ctx,'swiss-status-meta',{text:String(o.meta||'')});
    const bar=mk(ctx,'div',{class:'swiss-status-bar',attrs:{'data-testid':o.testId||null,'data-swiss-status':'1'}},[
      dv(ctx,'swiss-status-left',[dot,txt]),
      meta,
    ]);
    if(bar){
      bar.updateStatus=(nx={})=>{
        if(nx.text!==undefined)txt.textContent=String(nx.text||'');
        if(nx.meta!==undefined)meta.textContent=String(nx.meta||'');
        if(nx.active!==undefined||nx.tone!==undefined)dot.className='swiss-signal-dot'+tc(nx.active,nx.tone);
      };
    }
    return bar;
  }

  function enhanceDialkitSlider(rowEl,opts={}){
    if(!rowEl)return null;
    const re=rowEl.querySelector?.('.prism-range');
    if(!re||re.parentElement?.classList?.contains?.('swiss-dial-wrap'))return rowEl;
    const cx=(O(opts)?opts.ctx||opts:null)||{doc:rowEl.ownerDocument},ticks=[];
    for(let i=0;i<21;i++)ticks.push(sp(cx,'swiss-dial-tick'+(i%5===0?' is-major':'')));
    const fill=sp(cx,'swiss-dial-fill');
    const axis=mk(cx,'div',{class:'swiss-dial-axis',...AH},[dv(cx,'swiss-dial-ticks',ticks),fill]);
    const needle=sp(cx,'swiss-dial-needle',AH),focusRing=sp(cx,'swiss-dial-focus',AH);
    const wrap=dv(cx,'swiss-dial-wrap',[axis,needle]);
    if(!wrap)return rowEl;
    const parent=re.parentNode;
    if(parent){parent.insertBefore?.(wrap,re);wrap.appendChild(re);wrap.appendChild(focusRing);}
    const sync=()=>{
      const mn=Number(re.min||0),mx=Number(re.max||100),v=Number(re.value||0);
      const pStr=`${(mx>mn?Math.max(0,Math.min(100,((v-mn)/(mx-mn))*100)):0).toFixed(1)}%`;
      wrap.style?.setProperty?.('--dial-pct',pStr);
      if(fill?.style)fill.style.width=pStr;
      if(needle?.style)needle.style.left=pStr;
    };
    const dg=(on)=>wrap.classList?.toggle?.('is-dragging',on);
    for(const[ev,fn]of[['input',sync],['change',sync],['pointerdown',()=>dg(true)],['pointerup',()=>dg(false)],['pointercancel',()=>dg(false)]])re.addEventListener?.(ev,fn);
    sync();
    rowEl.__agSyncDial=sync;
    return rowEl;
  }

  function renderValueRow(rowEl){
    return rowEl||null;
  }

  function renderDrawer(ctx,opts={}){
    const o=O(opts)?opts:{};
    const sum=mk(ctx,'summary',{class:'prism-fold-summary'},[
      sp(ctx,'swiss-drawer-title',0,[
        o.num?sp(ctx,'swiss-idx-num',{text:String(o.num)}):null,
        sp(ctx,'',{text:`/ ${String(o.title||'')}`}),
      ].filter(Boolean)),
      sp(ctx,'swiss-drawer-right',0,[
        o.summary?sp(ctx,'swiss-drawer-sum',{text:String(o.summary)}):null,
        sp(ctx,'prism-fold-chevron',{text:'\u25be',...AH}),
      ].filter(Boolean)),
    ]);
    const body=dv(ctx,'prism-fold-body',(o.children||[]).filter(Boolean));
    const attrs={'data-dock-fold':o.foldId||o.id||null,'data-dock-section':o.sectionId||o.id||null,...(O(o.attrs)?o.attrs:null)};
    if(o.testId)attrs['data-testid']=o.testId;
    const det=mk(ctx,'details',{class:'prism-fold swiss-drawer',attrs},[sum,body]);
    if(o.open&&det){det.open=true;det.setAttribute?.('open','');}
    return det;
  }

  function renderTypeSpecimen(ctx,opts={}){
    const o=O(opts)?opts:{},sz=String(o.uiFontSize||'default'),px=sz==='12px'?'12px':(sz==='16px'?'16px':'14px');
    return mk(ctx,'div',{class:'swiss-type-plate',style:{'--swiss-type-sz':px},attrs:{'data-testid':'prism-type-specimen'}},[
      sp(ctx,'swiss-type-sample',{text:`${tx(ctx,'swTypeSample','Type Specimen')} \u00b7 ${px}`}),
      sp(ctx,'swiss-type-code',{text:'!== => 01:28',style:{fontVariantLigatures:o.ligatures?'common-ligatures contextual':'none'}}),
    ]);
  }

  const M_LV=new Set(['off','subtle','standard','ultra']);
  const FLIP_TTL=220,E_SPR='cubic-bezier(0.34, 1.32, 0.64, 1)',E_STD='cubic-bezier(0.22, 1, 0.36, 1)';
  const SEG_Q='.seg-group,.prism-seg,.dock-segment,.dock-subtabs';
  const BTN_Q='.seg-btn,.prism-seg-btn,.dock-seg-btn,.dock-subtab-btn';
  const ACT_Q='.is-active,[aria-selected="true"],[data-active="1"],[aria-pressed="true"],[aria-checked="true"]';

  function bindDockMotion(opts={}){
    const o=O(opts)?opts:{},dk=o.dock,mn=o.main,rl=o.rail;
    const w=o.win||(typeof window!=='undefined'?window:G),d=o.doc||dk?.ownerDocument||(typeof document!=='undefined'?document:null);
    if(!dk||!d)return{onTabSwitch:()=>{},beforeDraw:()=>{},afterDraw:()=>{},dispose:()=>{}};
    let dead=0,pend=null,snap=null,fly=null,rafId=0,micPend=0,ndCln=null,lastSpec='',lastTab=String(dk.getAttribute?.('data-active-tab')||'');
    const actAnims=new Set(),drRafs=new Set();
    const useRaf=Fn(w?.requestAnimationFrame)&&Fn(w?.cancelAnimationFrame);
    const cancelRaf=(id)=>{try{if(useRaf)w.cancelAnimationFrame(id);else clearTimeout(id);}catch{}};
    const clrDrRaf=(el)=>{if(!el?.__agDrRaf)return;const id=el.__agDrRaf;el.__agDrRaf=0;drRafs.delete(id);cancelRaf(id);};
    const ga=(n,k)=>n?.getAttribute?.(k),cl=(n,m,c)=>n?.classList?.[m]?.(c),f1=(n)=>n.toFixed(1),t3=(x,y,s='')=>`translate3d(${x},${y},0)${s}`;
    const rdLv=()=>{
      const raw=String((Fn(o.getMotion)?o.getMotion():ga(dk,'data-motion'))||'ultra').trim().toLowerCase();
      return M_LV.has(raw)?raw:'ultra';
    };
    const track=(an,onEnd)=>{
      if(!an)return;
      actAnims.add(an);
      let done=0;
      const fin=()=>{if(done)return;done=1;actAnims.delete(an);try{onEnd?.();}catch{}};
      an.onfinish=fin;an.oncancel=fin;
    };
    const clrRaf=()=>{if(!rafId)return;const id=rafId;rafId=0;cancelRaf(id);};
    const optsSig=(grp)=>{
      const bs=grp?.querySelectorAll?.(BTN_Q)||[];
      if(!bs.length)return'';
      const out=[];
      for(let i=0;i<bs.length;i++){
        const b=bs[i];
        out.push(ga(b,'data-value')||ga(b,'data-subtab')||ga(b,'data-testid')||(b.textContent||'').trim());
      }
      return out.join('|');
    };
    const G_AT=['data-dock-setting','data-setting','data-field-id'],R_AT=['data-prism-control','data-field-id','data-dock-setting','data-setting','data-prism-key'];
    const firstA=(n,ks)=>{if(!n)return'';for(const k of ks){const v=ga(n,k);if(v)return v;}return'';};
    const gKey=(grp)=>{
      if(!grp)return'';
      const tab=String(ga(dk,'data-active-tab')||'');
      if(cl(grp,'contains','dock-subtabs'))return`sub:${tab}:${optsSig(grp)}`;
      const rw=grp.closest?.('[data-prism-control],[data-field-id],[data-dock-setting],[data-setting],[data-prism-key]');
      const bs=grp.querySelector?.('[data-setting],[data-dock-setting]');
      const id=firstA(grp,G_AT)||firstA(rw,R_AT)||ga(bs,'data-setting')||ga(bs,'data-dock-setting')||ga(grp,'data-testid')||ga(grp,'aria-label')||'';
      if(id)return`${tab}:${id}`;
      const sig=optsSig(grp);
      return sig?`${tab}:sig:${sig}`:'';
    };
    const findGrp=(key,isSub)=>{
      if(!key)return null;
      const gs=dk.querySelectorAll?.(isSub?'.dock-subtabs':'.seg-group,.prism-seg,.dock-segment')||[];
      for(let i=0;i<gs.length;i++)if(gKey(gs[i])===key)return gs[i];
      return isSub&&gs.length===1?gs[0]:null;
    };
    const findAct=(grp)=>grp?.querySelector?.('.is-active')||grp?.querySelector?.(ACT_Q)||null;
    const readBox=(grp,el)=>{
      if(!grp||!el||!Fn(el.getBoundingClientRect)||!Fn(grp.getBoundingClientRect))return null;
      const cr=el.getBoundingClientRect(),gr=grp.getBoundingClientRect();
      if(!(cr.width>0&&cr.height>0))return null;
      return{x:cr.left-gr.left-(grp.clientLeft||0),y:cr.top-gr.top-(grp.clientTop||0),w:cr.width,h:cr.height};
    };

    const runFly=(grp,cur,p,lv,durOv)=>{
      const nb=readBox(grp,cur);
      if(!nb)return 0;
      const dx=p.x-nb.x,dy=p.y-nb.y,sx=p.w/nb.w,sy=p.h/nb.h;
      if(!(Math.abs(dx)>2||Math.abs(dy)>2))return -1;
      if(Fn(grp.__agFlipCln)){try{grp.__agFlipCln();}catch{}grp.__agFlipCln=null;}
      if(lv==='subtle'){
        if(Fn(cur.animate))track(cur.animate([{opacity:0.42},{opacity:1}],{duration:110,easing:'ease-out'}));
        return 1;
      }
      const fl=d.createElement('span');
      if(!fl||!Fn(fl.animate))return -1;
      fl.setAttribute('aria-hidden','true');
      let kf;
      const sx4=sx.toFixed(4),dx1=f1(dx)+'px';
      if(p.isSub){
        fl.className='swiss-flip-line';
        fl.style.cssText=`left:${f1(nb.x)}px;width:${f1(nb.w)}px;bottom:-1px;transform-origin:0 50%`;
        kf=[{transform:t3(dx1,0,` scaleX(${sx4})`)},{transform:t3(0,0,' scaleX(1)')}];
      }else{
        fl.className='swiss-flip-thumb';
        fl.style.cssText=`left:${f1(nb.x)}px;top:${f1(nb.y)}px;width:${f1(nb.w)}px;height:${f1(nb.h)}px;transform-origin:0 0`;
        const flat=Math.abs(dy)<=2&&Math.abs(sy-1)<0.03;
        kf=flat
          ?[{transform:t3(dx1,0,` scaleX(${sx4})`)},{transform:t3(0,0,' scaleX(1)')}]
          :[{transform:t3(dx1,f1(dy)+'px',` scaleX(${sx4}) scaleY(${sy.toFixed(4)})`)},{transform:t3(0,0,' scaleX(1) scaleY(1)')}];
      }
      const dur=durOv>0?durOv:(lv==='ultra'?240:180),ease=lv==='ultra'?E_SPR:E_STD;
      cl(cur,'add','is-flip-flying');
      grp.appendChild(fl);
      const an=fl.animate(kf,{duration:dur,easing:ease,fill:'both'});
      const rec={key:p.key,isSub:p.isSub,x:p.x,y:p.y,w:p.w,h:p.h,tx:nb.x,ty:nb.y,tw:nb.w,th:nb.h,lv,dur,startTs:Date.now()};
      fly=rec;
      const cln=()=>{cl(cur,'remove','is-flip-flying');try{fl.remove?.();}catch{}if(grp.__agFlipCln===cln)grp.__agFlipCln=null;if(fly===rec)fly=null;};
      grp.__agFlipCln=()=>{try{an.cancel();}catch{}cln();};
      track(an,cln);
      return 1;
    };

    const schedRaf=()=>{
      if(dead||rafId)return;
      const fn=()=>{rafId=0;if(!dead)flushFlip(1);};
      rafId=useRaf?w.requestAnimationFrame(fn):setTimeout(fn,16);
    };

    const flushFlip=(fromDraw)=>{
      if(dead)return;
      const lv=rdLv();
      if(lv==='off'){pend=null;snap=null;fly=null;clrRaf();return;}
      const now=Date.now();
      if(pend){
        if(now-pend.ts>FLIP_TTL){pend=null;}
        else{
          const grp=findGrp(pend.key,pend.isSub),cur=grp?findAct(grp):null;
          const st=grp&&cur?runFly(grp,cur,pend,lv,0):0;
          if(st===1){pend=null;snap=null;clrRaf();return;}
          if(st===0&&fromDraw)schedRaf();
          return;
        }
      }
      if(fromDraw&&fly&&now-fly.startTs<fly.dur-32){
        const grp=findGrp(fly.key,fly.isSub),cur=grp?findAct(grp):null;
        if(grp&&cur&&!grp.querySelector?.('.swiss-flip-thumb,.swiss-flip-line')){
          const nb=readBox(grp,cur);
          if(nb){
            const elap=now-fly.startTs,frac=Math.max(0,Math.min(0.85,elap/fly.dur));
            const sameT=Math.abs(nb.x-fly.tx)<=2&&Math.abs(nb.y-fly.ty)<=2;
            const curP={key:fly.key,isSub:fly.isSub,x:fly.x+(fly.tx-fly.x)*frac,y:fly.y+(fly.ty-fly.y)*frac,w:fly.w+(fly.tw-fly.w)*frac,h:fly.h+(fly.th-fly.h)*frac};
            runFly(grp,cur,curP,lv,sameT?Math.max(60,fly.dur-elap):0);
            snap=null;
            return;
          }
        }
      }
      if(fromDraw&&snap&&snap.size){
        const curSnap=snap;snap=null;
        for(const[k,p]of curSnap){
          if(now-p.ts>FLIP_TTL)continue;
          const grp=findGrp(k,p.isSub),cur=grp?findAct(grp):null;
          if(grp&&cur&&runFly(grp,cur,p,lv,0)===1)break;
        }
      }
    };

    const onCapClick=(ev)=>{
      if(dead||rdLv()==='off')return;
      const rawTg=(Fn(ev?.composedPath)?ev.composedPath()[0]:null)||ev?.target;
      const elTg=rawTg?.nodeType===3?rawTg.parentElement:rawTg;
      const btn=elTg?.closest?.(BTN_Q);
      if(!btn||btn.disabled)return;
      const grp=btn.closest?.(SEG_Q);if(!grp)return;
      const prev=findAct(grp);
      if(!prev||prev===btn)return;
      const pb=readBox(grp,prev);if(!pb)return;
      const key=gKey(grp);if(!key)return;
      pend={key,isSub:!!grp.classList?.contains?.('dock-subtabs'),x:pb.x,y:pb.y,w:pb.w,h:pb.h,ts:Date.now()};
      snap=null;fly=null;
      if(!micPend){
        micPend=1;
        Promise.resolve().then(()=>{micPend=0;flushFlip(0);});
      }
    };

    const onBubClick=(ev)=>{
      if(dead)return;
      const sum=ev?.target?.closest?.('details.swiss-drawer > summary.prism-fold-summary');
      if(!sum)return;
      const det=sum.parentElement,body=det?.querySelector?.('.prism-fold-body');
      const lv=rdLv();
      if(lv==='off'||!det||!body||!Fn(body.animate)||!Fn(w?.getComputedStyle))return;
      ev.preventDefault?.();
      const dur=lv==='ultra'?260:(lv==='standard'?200:120),ease=lv==='subtle'?'ease-out':E_STD,sh=lv==='subtle'?'0px':'-4px';
      const dKf=(h,cs)=>[{height:'0px',paddingTop:'0px',paddingBottom:'0px',marginBottom:'0px',opacity:0,transform:t3(0,sh)},{height:`${h}px`,paddingTop:cs.paddingTop,paddingBottom:cs.paddingBottom,marginBottom:cs.marginBottom,opacity:1,transform:t3(0,0)}];
      if(!det.open){
        clrDrRaf(det);
        if(det.__agDrAn){try{det.__agDrAn.cancel();}catch{}det.__agDrAn=null;}
        cl(det,'remove','is-closing');
        det.open=true;det.setAttribute?.('open','');
        const startOpen=()=>{
          if(det.__agDrRaf){drRafs.delete(det.__agDrRaf);det.__agDrRaf=0;}
          if(dead||!det.open)return;
          const cs=w.getComputedStyle(body),h=body.offsetHeight;
          if(!(h>0))return;
          body.style.overflow='hidden';
          const an=body.animate(dKf(h,cs),{duration:dur,easing:ease});
          det.__agDrAn=an;
          track(an,()=>{if(det.__agDrAn===an)det.__agDrAn=null;body.style.overflow='';});
          if(lv==='ultra'){
            const kids=Array.from(body.children||[]).slice(0,6);
            for(let i=0;i<kids.length;i++){
              const kc=kids[i];if(!Fn(kc?.animate))continue;
              track(kc.animate([{opacity:0,transform:t3(0,'-4px')},{opacity:1,transform:t3(0,0)}],{duration:190,delay:i*16,easing:E_STD,fill:'backwards'}));
            }
          }
        };
        const rid=useRaf?w.requestAnimationFrame(startOpen):setTimeout(startOpen,0);
        det.__agDrRaf=rid;drRafs.add(rid);
      }else{
        const cs=w.getComputedStyle(body),h=body.offsetHeight;
        clrDrRaf(det);
        if(det.__agDrAn){try{det.__agDrAn.cancel();}catch{}det.__agDrAn=null;}
        if(!(h>0)){det.open=false;det.removeAttribute?.('open');return;}
        cl(det,'add','is-closing');
        body.style.overflow='hidden';
        const an=body.animate(dKf(h,cs).reverse(),{duration:Math.max(90,Math.round(dur*0.85)),easing:ease});
        det.__agDrAn=an;
        let can=0;
        const fin=(close)=>{actAnims.delete(an);if(det.__agDrAn===an){det.__agDrAn=null;if(close){det.open=false;det.removeAttribute?.('open');}cl(det,'remove','is-closing');body.style.overflow='';}};
        an.oncancel=()=>{can=1;fin(0);};
        an.onfinish=()=>{if(!can)fin(1);else actAnims.delete(an);};
        actAnims.add(an);
      }
    };

    const onTabSwitch=({prevBtn,nextBtn,dir}={})=>{
      if(dead)return;
      const lv=rdLv();if(lv==='off')return;
      if(ndCln){try{ndCln();}catch{}ndCln=null;}
      if(lv!=='subtle'&&rl&&prevBtn&&nextBtn&&prevBtn!==nextBtn&&Fn(prevBtn.getBoundingClientRect)&&Fn(nextBtn.getBoundingClientRect)&&Fn(rl.getBoundingClientRect)){
        const pr=prevBtn.getBoundingClientRect(),nr=nextBtn.getBoundingClientRect(),rr=rl.getBoundingClientRect();
        if(pr.height>0&&nr.height>0){
          const pt=(pr.top-rr.top)+(pr.height-22)/2,nt=(nr.top-rr.top)+(nr.height-22)/2,dy=pt-nt;
          if(Math.abs(dy)>=1){
            const nd=d.createElement('span');
            if(nd&&Fn(nd.animate)){
              nd.className='swiss-rail-needle-fly';nd.setAttribute('aria-hidden','true');
              nd.style.cssText=`top:${f1(nt)}px;right:0`;
              cl(nextBtn,'add','is-needle-flying');
              rl.appendChild(nd);
              const dur=lv==='ultra'?240:180,ease=lv==='ultra'?E_SPR:E_STD,u=lv==='ultra';
              const kf=[{transform:t3(0,f1(dy)+'px',u?' scaleY(1.22)':'')},{transform:t3(0,0,u?' scaleY(1)':'')}];
              const an=nd.animate(kf,{duration:dur,easing:ease,fill:'both'});
              const cln=()=>{cl(nextBtn,'remove','is-needle-flying');try{nd.remove?.();}catch{}if(ndCln===cln)ndCln=null;};
              ndCln=()=>{try{an.cancel();}catch{}cln();};
              track(an,cln);
            }
          }
        }
      }
      const kids=Array.from(mn?.children||[]);if(!kids.length)return;
      const sgn=dir<0?-1:1,dur=lv==='ultra'?240:(lv==='standard'?180:120),ease=lv==='subtle'?'ease-out':E_STD;
      const sh=lv==='ultra'?10*sgn:(lv==='standard'?8*sgn:0);
      const kf=sh?[{opacity:0,transform:t3(0,`${sh}px`)},{opacity:1,transform:t3(0,0)}]:[{opacity:0},{opacity:1}];
      for(let i=0;i<kids.length;i++){
        const el=kids[i];if(!Fn(el?.animate))continue;
        track(el.animate(kf,{duration:dur,easing:ease}));
      }
    };

    const beforeDraw=(sameTab)=>{
      if(dead)return;
      const tab=String(ga(dk,'data-active-tab')||'');
      if(!sameTab||tab!==lastTab){pend=null;snap=null;fly=null;clrRaf();lastTab=tab;return;}
      if(pend||fly||rdLv()==='off')return;
      const gs=mn?.querySelectorAll?.(SEG_Q)||[];
      if(!gs.length)return;
      const m=new Map(),now=Date.now();
      for(let i=0;i<gs.length;i++){
        const g=gs[i],a=findAct(g),b=a?readBox(g,a):null,k=b?gKey(g):'';
        if(k)m.set(k,{key:k,isSub:!!cl(g,'contains','dock-subtabs'),x:b.x,y:b.y,w:b.w,h:b.h,ts:now});
      }
      snap=m.size?m:null;
    };

    const afterDraw=()=>{
      if(dead)return;
      lastTab=String(ga(dk,'data-active-tab')||'');
      flushFlip(1);
      const spec=mn?.querySelector?.('[data-testid="prism-appearance-specimen"]');
      if(!spec){lastSpec='';return;}
      const st=spec.style,sig=[...['radius','accent','bg-glow','rim-opacity','bubble-bg'].map((k)=>st?.getPropertyValue?.('--spec-'+k)),spec.querySelector?.('.swiss-spec-meta')?.textContent||''].join('|');
      if(lastSpec&&sig!==lastSpec){
        const lv=rdLv();
        if(lv!=='off'&&Fn(spec.animate)){
          const dur=lv==='ultra'?240:(lv==='standard'?180:120);
          track(spec.animate([{opacity:0.78},{opacity:1}],{duration:dur,easing:E_STD}));
        }
      }
      lastSpec=sig;
    };

    dk.addEventListener?.('click',onCapClick,true);
    dk.addEventListener?.('click',onBubClick,false);
    const dispose=()=>{
      if(dead)return;dead=1;pend=null;snap=null;fly=null;clrRaf();
      for(const id of drRafs)cancelRaf(id);drRafs.clear();
      dk.removeEventListener?.('click',onCapClick,true);
      dk.removeEventListener?.('click',onBubClick,false);
      if(ndCln){try{ndCln();}catch{}ndCln=null;}
      for(const an of[...actAnims])try{an.cancel();}catch{}
      actAnims.clear();
    };
    return{onTabSwitch,beforeDraw,afterDraw,dispose};
  }

  return Object.freeze({
    version:VERSION,
    renderAppearanceSpecimen,
    renderWallpaperViewfinder,
    renderSwissStatusHeader,
    enhanceDialkitSlider,
    renderValueRow,
    renderDrawer,
    renderTypeSpecimen,
    bindDockMotion,
  });
});
