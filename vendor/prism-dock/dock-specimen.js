// Obsidian Prism Dock -- v2 Swiss Optical Specimen, Viewfinder, Status Header & Dialkit Slider Helper
// Pure DOM (0 HTML-sink writes), loaded before tab modules in Ch20 Prism Dock.
(function(r,f){'use strict';const a=f(r);if(r)r.__agPrismDockSpecimen=a;if(typeof globalThis!=='undefined'&&globalThis&&globalThis!==r)globalThis.__agPrismDockSpecimen=a;if(typeof window!=='undefined'&&window&&window!==r)window.__agPrismDockSpecimen=a;if(typeof module==='object'&&module.exports)module.exports=a;})(typeof globalThis!=='undefined'?globalThis:(typeof window!=='undefined'?window:this),function(G){'use strict';
  const VERSION='2.0.0';
  const Fn=(v)=>typeof v==='function',O=(v)=>!!(v&&typeof v==='object'&&!Array.isArray(v));
  const gK=(x)=>x?.uiKit||G?.__agPrismDockUiKit||(typeof window!=='undefined'?window.__agPrismDockUiKit:null)||null;
  const gB=(x)=>x?.bridges||G?.__agPrismDockBridges||(typeof window!=='undefined'?window.__agPrismDockBridges:null)||null;
  const tx=(x,k,fb)=>{const f=gB(x)?.tx;if(Fn(f))return f(x,k,fb);if(Fn(x?.t)){try{const r=x.t(k,fb);if(typeof r==='string'&&r.trim()&&r!==k)return r;}catch{}}return typeof fb==='string'?fb:String(k??'');};
  const mk=(x,tg,o,ch)=>{
    const k=gK(x);
    if(Fn(k?.mk))return k.mk(x,tg,o,ch);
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
  };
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
    const spec=mk(ctx,'div',{class:'swiss-specimen',style:stObj,attrs:{'data-testid':'prism-appearance-specimen','aria-hidden':'true'}},[
      mk(ctx,'div',{class:'swiss-spec-ambient'}),
      mk(ctx,'div',{class:'swiss-spec-top'},[
        mk(ctx,'span',{class:'swiss-spec-label'},[
          mk(ctx,'span',{text:tx(ctx,'swSpecimenTag','Live Optical Specimen')}),
          mk(ctx,'span',{class:'swiss-spec-meta',text:`${palLbl} \u00b7 ${glowLbl}`}),
        ]),
        mk(ctx,'span',{class:'swiss-signal-dot'}),
      ]),
      mk(ctx,'div',{class:'swiss-spec-ide'},[
        mk(ctx,'div',{class:'swiss-spec-side'},[
          mk(ctx,'div',{class:'swiss-spec-dots'},[mk(ctx,'span',{}),mk(ctx,'span',{}),mk(ctx,'span',{})]),
          mk(ctx,'div',{class:'swiss-spec-line is-active'}),
          mk(ctx,'div',{class:'swiss-spec-line w64'}),
          mk(ctx,'div',{class:'swiss-spec-line w52'}),
          mk(ctx,'div',{class:'swiss-spec-line w64'}),
        ]),
        mk(ctx,'div',{class:'swiss-spec-chat'},[
          mk(ctx,'div',{class:'swiss-spec-msgs'},[
            mk(ctx,'div',{class:'swiss-spec-ai'},[mk(ctx,'div',{class:'swiss-spec-line w92'}),mk(ctx,'div',{class:'swiss-spec-line w66'})]),
            mk(ctx,'div',{class:'swiss-spec-user'},[mk(ctx,'div',{class:'swiss-spec-line w92'}),mk(ctx,'div',{class:'swiss-spec-line w66'})]),
          ]),
          mk(ctx,'div',{class:'swiss-spec-comp'},[mk(ctx,'span',{class:'swiss-spec-comp-bar'}),mk(ctx,'span',{class:'swiss-spec-comp-send'})]),
        ]),
      ]),
    ]);
    return mk(ctx,'div',{class:'swiss-hero-band',attrs:{'data-dock-section':'appearance-specimen'}},[spec]);
  }

  function renderWallpaperViewfinder(ctx,opts={}){
    const o=O(opts)?opts:{},eff=String(o.slotKey||'dark'),en=!!o.enabled;
    const dot=mk(ctx,'span',{class:'swiss-signal-dot'+(en?'':' is-off'),attrs:{'data-role':'vf-signal-dot','aria-hidden':'true'}});
    const nameEl=mk(ctx,'span',{class:'wp-strip-name'});
    const hudLeft=mk(ctx,'div',{class:'wp-strip-top'},[
      mk(ctx,'div',{class:'wp-strip-titles wp-strip-info'},[dot,nameEl]),
      o.lightBadge||null,
    ].filter(Boolean));
    const hudRight=mk(ctx,'div',{class:'swiss-vf-hud-actions'},[o.masterToggle||null].filter(Boolean));
    return mk(ctx,'div',{class:'wp-current-strip swiss-viewfinder',attrs:{'data-testid':'prism-wp-current-strip','data-slot':eff}},[
      mk(ctx,'div',{class:'wp-thumb-mini',attrs:{'aria-hidden':'true'}}),
      mk(ctx,'div',{class:'swiss-vf-vignette',attrs:{'aria-hidden':'true'}}),
      mk(ctx,'span',{class:'swiss-vf-bracket tl',attrs:{'aria-hidden':'true'}}),
      mk(ctx,'span',{class:'swiss-vf-bracket tr',attrs:{'aria-hidden':'true'}}),
      mk(ctx,'span',{class:'swiss-vf-bracket bl',attrs:{'aria-hidden':'true'}}),
      mk(ctx,'span',{class:'swiss-vf-bracket br',attrs:{'aria-hidden':'true'}}),
      mk(ctx,'div',{class:'wp-strip-meta swiss-vf-hud'},[hudLeft,hudRight]),
    ]);
  }

  function renderSwissStatusHeader(ctx,opts={}){
    const o=O(opts)?opts:{},tone=o.tone==='amber'?' is-amber':(o.active===false?' is-off':'');
    const dot=mk(ctx,'span',{class:'swiss-signal-dot'+tone,attrs:{'aria-hidden':'true'}});
    const txt=mk(ctx,'span',{class:'swiss-status-text',text:String(o.text||'')});
    const meta=mk(ctx,'span',{class:'swiss-status-meta',text:String(o.meta||'')});
    const bar=mk(ctx,'div',{class:'swiss-status-bar',attrs:{'data-testid':o.testId||null,'data-swiss-status':'1'}},[
      mk(ctx,'div',{class:'swiss-status-left'},[dot,txt]),
      meta,
    ]);
    if(bar){
      bar.updateStatus=(nx={})=>{
        if(nx.text!==undefined)txt.textContent=String(nx.text||'');
        if(nx.meta!==undefined)meta.textContent=String(nx.meta||'');
        if(nx.active!==undefined||nx.tone!==undefined){
          dot.className='swiss-signal-dot'+(nx.tone==='amber'?' is-amber':(nx.active===false?' is-off':''));
        }
      };
    }
    return bar;
  }

  function enhanceDialkitSlider(rowEl,opts={}){
    if(!rowEl)return null;
    const re=rowEl.querySelector?.('.prism-range');
    if(!re||re.parentElement?.classList?.contains?.('swiss-dial-wrap'))return rowEl;
    const ctx=O(opts)?opts.ctx||opts:null;
    const ticks=[];
    for(let i=0;i<21;i++)ticks.push(mk(ctx||{doc:rowEl.ownerDocument},'span',{class:'swiss-dial-tick'+(i%5===0?' is-major':'')}));
    const fill=mk(ctx||{doc:rowEl.ownerDocument},'span',{class:'swiss-dial-fill'});
    const axis=mk(ctx||{doc:rowEl.ownerDocument},'div',{class:'swiss-dial-axis',attrs:{'aria-hidden':'true'}},[
      mk(ctx||{doc:rowEl.ownerDocument},'div',{class:'swiss-dial-ticks'},ticks),
      fill,
    ]);
    const needle=mk(ctx||{doc:rowEl.ownerDocument},'span',{class:'swiss-dial-needle',attrs:{'aria-hidden':'true'}});
    const focusRing=mk(ctx||{doc:rowEl.ownerDocument},'span',{class:'swiss-dial-focus',attrs:{'aria-hidden':'true'}});
    const wrap=mk(ctx||{doc:rowEl.ownerDocument},'div',{class:'swiss-dial-wrap'},[axis,needle]);
    if(!wrap)return rowEl;
    const parent=re.parentNode;
    if(parent){
      parent.insertBefore?.(wrap,re);
      wrap.appendChild(re);
      wrap.appendChild(focusRing);
    }
    const sync=()=>{
      const mn=Number(re.min||0),mx=Number(re.max||100),v=Number(re.value||0);
      const pct=mx>mn?Math.max(0,Math.min(100,((v-mn)/(mx-mn))*100)):0;
      const pStr=`${pct.toFixed(1)}%`;
      if(wrap.style?.setProperty)wrap.style.setProperty('--dial-pct',pStr);
      if(fill?.style)fill.style.width=pStr;
      if(needle?.style)needle.style.left=pStr;
    };
    re.addEventListener?.('input',sync);
    re.addEventListener?.('change',sync);
    re.addEventListener?.('pointerdown',()=>wrap.classList?.add?.('is-dragging'));
    re.addEventListener?.('pointerup',()=>wrap.classList?.remove?.('is-dragging'));
    re.addEventListener?.('pointercancel',()=>wrap.classList?.remove?.('is-dragging'));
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
      mk(ctx,'span',{class:'swiss-drawer-title'},[
        o.num?mk(ctx,'span',{class:'swiss-idx-num',text:String(o.num)}):null,
        mk(ctx,'span',{text:`/ ${String(o.title||'')}`}),
      ].filter(Boolean)),
      mk(ctx,'span',{class:'swiss-drawer-right'},[
        o.summary?mk(ctx,'span',{class:'swiss-drawer-sum',text:String(o.summary)}):null,
        mk(ctx,'span',{class:'prism-fold-chevron',text:'\u25be',attrs:{'aria-hidden':'true'}}),
      ].filter(Boolean)),
    ]);
    const body=mk(ctx,'div',{class:'prism-fold-body'},(o.children||[]).filter(Boolean));
    const attrs={'data-dock-fold':o.foldId||o.id||null,'data-dock-section':o.sectionId||o.id||null,...(O(o.attrs)?o.attrs:null)};
    if(o.testId)attrs['data-testid']=o.testId;
    const det=mk(ctx,'details',{class:'prism-fold swiss-drawer',attrs},[sum,body]);
    if(o.open&&det){det.open=true;det.setAttribute?.('open','');}
    return det;
  }

  function renderTypeSpecimen(ctx,opts={}){
    const o=O(opts)?opts:{},sz=String(o.uiFontSize||'default'),lig=!!o.ligatures;
    const px=sz==='12px'?'12px':(sz==='16px'?'16px':'14px');
    return mk(ctx,'div',{class:'swiss-type-plate',style:{'--swiss-type-sz':px},attrs:{'data-testid':'prism-type-specimen'}},[
      mk(ctx,'span',{class:'swiss-type-sample',text:`${tx(ctx,'swTypeSample','Type Specimen')} \u00b7 ${px}`}),
      mk(ctx,'span',{class:'swiss-type-code',text:'!== => 01:28',style:{fontVariantLigatures:lig?'common-ligatures contextual':'none'}}),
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
    const rdLv=()=>{
      const raw=String((Fn(o.getMotion)?o.getMotion():dk.getAttribute?.('data-motion'))||'ultra').trim().toLowerCase();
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
        out.push(b.getAttribute?.('data-value')||b.getAttribute?.('data-subtab')||b.getAttribute?.('data-testid')||(b.textContent||'').trim());
      }
      return out.join('|');
    };
    const gKey=(grp)=>{
      if(!grp)return'';
      const tab=String(dk.getAttribute?.('data-active-tab')||'');
      if(grp.classList?.contains?.('dock-subtabs'))return`sub:${tab}:${optsSig(grp)}`;
      const rw=grp.closest?.('[data-prism-control],[data-field-id],[data-dock-setting],[data-setting],[data-prism-key]');
      const bs=grp.querySelector?.('[data-setting],[data-dock-setting]');
      const id=grp.getAttribute?.('data-dock-setting')||grp.getAttribute?.('data-setting')||grp.getAttribute?.('data-field-id')||rw?.getAttribute?.('data-prism-control')||rw?.getAttribute?.('data-field-id')||rw?.getAttribute?.('data-dock-setting')||rw?.getAttribute?.('data-setting')||rw?.getAttribute?.('data-prism-key')||bs?.getAttribute?.('data-setting')||bs?.getAttribute?.('data-dock-setting')||grp.getAttribute?.('data-testid')||grp.getAttribute?.('aria-label')||'';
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
      if(p.isSub){
        fl.className='swiss-flip-line';
        fl.style.cssText=`left:${nb.x.toFixed(1)}px;width:${nb.w.toFixed(1)}px;bottom:-1px;transform-origin:0 50%`;
        kf=[{transform:`translate3d(${dx.toFixed(1)}px,0,0) scaleX(${sx.toFixed(4)})`},{transform:'translate3d(0,0,0) scaleX(1)'}];
      }else{
        fl.className='swiss-flip-thumb';
        fl.style.cssText=`left:${nb.x.toFixed(1)}px;top:${nb.y.toFixed(1)}px;width:${nb.w.toFixed(1)}px;height:${nb.h.toFixed(1)}px;transform-origin:0 0`;
        const flat=Math.abs(dy)<=2&&Math.abs(sy-1)<0.03;
        kf=flat
          ?[{transform:`translate3d(${dx.toFixed(1)}px,0,0) scaleX(${sx.toFixed(4)})`},{transform:'translate3d(0,0,0) scaleX(1)'}]
          :[{transform:`translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0) scaleX(${sx.toFixed(4)}) scaleY(${sy.toFixed(4)})`},{transform:'translate3d(0,0,0) scaleX(1) scaleY(1)'}];
      }
      const dur=durOv>0?durOv:(lv==='ultra'?240:180),ease=lv==='ultra'?E_SPR:E_STD;
      cur.classList?.add?.('is-flip-flying');
      grp.appendChild(fl);
      const an=fl.animate(kf,{duration:dur,easing:ease,fill:'both'});
      const rec={key:p.key,isSub:p.isSub,x:p.x,y:p.y,w:p.w,h:p.h,tx:nb.x,ty:nb.y,tw:nb.w,th:nb.h,lv,dur,startTs:Date.now()};
      fly=rec;
      const cln=()=>{cur.classList?.remove?.('is-flip-flying');try{fl.remove?.();}catch{}if(grp.__agFlipCln===cln)grp.__agFlipCln=null;if(fly===rec)fly=null;};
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
      const dur=lv==='ultra'?260:(lv==='standard'?200:120);
      const ease=lv==='subtle'?'ease-out':E_STD;
      const sh=lv==='subtle'?'0px':'-4px';
      if(!det.open){
        clrDrRaf(det);
        if(det.__agDrAn){try{det.__agDrAn.cancel();}catch{}det.__agDrAn=null;}
        det.classList?.remove?.('is-closing');
        det.open=true;det.setAttribute?.('open','');
        const startOpen=()=>{
          if(det.__agDrRaf){drRafs.delete(det.__agDrRaf);det.__agDrRaf=0;}
          if(dead||!det.open)return;
          const cs=w.getComputedStyle(body),h=body.offsetHeight,pt=cs.paddingTop,pb=cs.paddingBottom,mb=cs.marginBottom;
          if(!(h>0))return;
          body.style.overflow='hidden';
          const an=body.animate([
            {height:'0px',paddingTop:'0px',paddingBottom:'0px',marginBottom:'0px',opacity:0,transform:`translate3d(0,${sh},0)`},
            {height:`${h}px`,paddingTop:pt,paddingBottom:pb,marginBottom:mb,opacity:1,transform:'translate3d(0,0,0)'},
          ],{duration:dur,easing:ease});
          det.__agDrAn=an;
          track(an,()=>{if(det.__agDrAn===an)det.__agDrAn=null;body.style.overflow='';});
          if(lv==='ultra'){
            const kids=Array.from(body.children||[]).slice(0,6);
            for(let i=0;i<kids.length;i++){
              const kc=kids[i];if(!Fn(kc?.animate))continue;
              track(kc.animate([{opacity:0,transform:'translate3d(0,-4px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],{duration:190,delay:i*16,easing:E_STD,fill:'backwards'}));
            }
          }
        };
        const rid=useRaf?w.requestAnimationFrame(startOpen):setTimeout(startOpen,0);
        det.__agDrRaf=rid;drRafs.add(rid);
      }else{
        const cs=w.getComputedStyle(body),h=body.offsetHeight,pt=cs.paddingTop,pb=cs.paddingBottom,mb=cs.marginBottom;
        clrDrRaf(det);
        if(det.__agDrAn){try{det.__agDrAn.cancel();}catch{}det.__agDrAn=null;}
        if(!(h>0)){det.open=false;det.removeAttribute?.('open');return;}
        det.classList?.add?.('is-closing');
        body.style.overflow='hidden';
        const cDur=Math.max(90,Math.round(dur*0.85));
        const an=body.animate([
          {height:`${h}px`,paddingTop:pt,paddingBottom:pb,marginBottom:mb,opacity:1,transform:'translate3d(0,0,0)'},
          {height:'0px',paddingTop:'0px',paddingBottom:'0px',marginBottom:'0px',opacity:0,transform:`translate3d(0,${sh},0)`},
        ],{duration:cDur,easing:ease});
        det.__agDrAn=an;
        let can=0;
        an.oncancel=()=>{can=1;actAnims.delete(an);if(det.__agDrAn===an){det.__agDrAn=null;det.classList?.remove?.('is-closing');body.style.overflow='';}};
        an.onfinish=()=>{actAnims.delete(an);if(!can&&det.__agDrAn===an){det.__agDrAn=null;det.open=false;det.removeAttribute?.('open');det.classList?.remove?.('is-closing');body.style.overflow='';}};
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
              nd.style.cssText=`top:${nt.toFixed(1)}px;right:0`;
              nextBtn.classList?.add?.('is-needle-flying');
              rl.appendChild(nd);
              const dur=lv==='ultra'?240:180,ease=lv==='ultra'?E_SPR:E_STD;
              const kf=lv==='ultra'
                ?[{transform:`translate3d(0,${dy.toFixed(1)}px,0) scaleY(1.22)`},{transform:'translate3d(0,0,0) scaleY(1)'}]
                :[{transform:`translate3d(0,${dy.toFixed(1)}px,0)`},{transform:'translate3d(0,0,0)'}];
              const an=nd.animate(kf,{duration:dur,easing:ease,fill:'both'});
              const cln=()=>{nextBtn.classList?.remove?.('is-needle-flying');try{nd.remove?.();}catch{}if(ndCln===cln)ndCln=null;};
              ndCln=()=>{try{an.cancel();}catch{}cln();};
              track(an,cln);
            }
          }
        }
      }
      const kids=Array.from(mn?.children||[]);if(!kids.length)return;
      const sgn=dir<0?-1:1,dur=lv==='ultra'?240:(lv==='standard'?180:120),ease=lv==='subtle'?'ease-out':E_STD;
      const sh=lv==='ultra'?10*sgn:(lv==='standard'?8*sgn:0);
      const kf=sh?[{opacity:0,transform:`translate3d(0,${sh}px,0)`},{opacity:1,transform:'translate3d(0,0,0)'}]:[{opacity:0},{opacity:1}];
      for(let i=0;i<kids.length;i++){
        const el=kids[i];if(!Fn(el?.animate))continue;
        track(el.animate(kf,{duration:dur,easing:ease}));
      }
    };

    const beforeDraw=(sameTab)=>{
      if(dead)return;
      const tab=String(dk.getAttribute?.('data-active-tab')||'');
      if(!sameTab||tab!==lastTab){pend=null;snap=null;fly=null;clrRaf();lastTab=tab;return;}
      if(pend||fly||rdLv()==='off')return;
      const gs=mn?.querySelectorAll?.(SEG_Q)||[];
      if(!gs.length)return;
      const m=new Map(),now=Date.now();
      for(let i=0;i<gs.length;i++){
        const g=gs[i],a=findAct(g),b=a?readBox(g,a):null,k=b?gKey(g):'';
        if(k)m.set(k,{key:k,isSub:!!g.classList?.contains?.('dock-subtabs'),x:b.x,y:b.y,w:b.w,h:b.h,ts:now});
      }
      snap=m.size?m:null;
    };

    const afterDraw=()=>{
      if(dead)return;
      lastTab=String(dk.getAttribute?.('data-active-tab')||'');
      flushFlip(1);
      const spec=mn?.querySelector?.('[data-testid="prism-appearance-specimen"]');
      if(!spec){lastSpec='';return;}
      const st=spec.style,sig=[st?.getPropertyValue?.('--spec-radius'),st?.getPropertyValue?.('--spec-accent'),st?.getPropertyValue?.('--spec-bg-glow'),st?.getPropertyValue?.('--spec-rim-opacity'),st?.getPropertyValue?.('--spec-bubble-bg'),spec.querySelector?.('.swiss-spec-meta')?.textContent||''].join('|');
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
