// Obsidian Prism - Ch7 L1 Optical Curator Runtime Factory
(function(root){
  'use strict';
  const G=root||(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);if(!G)return;
  const isFn=(v)=>typeof v==='function',req=isFn(typeof require!=='undefined'?require:null)?require:null;
  const pick=(k,rel,opt)=>G[k]||(typeof window!=='undefined'&&window[k])||(req?(opt?(()=>{try{return req(rel);}catch{return null;}})():req(rel)):null);
  const colorMod=pick('__agPrismWpOpticsColor','./optics-color.js'),C=pick('__agPrismWpOpticsCss','./optics-css.js');
  const layoutMod=pick('__agPrismWpOpticsLayout','./optics-layout.js'),livingMod=pick('__agPrismWpLivingStage','./living-stage.js');
  const plaqueMod=pick('__agPrismWpHomePlaque','./home-plaque.js'),curatorMod=pick('__agPrismWpRuntimeCurator','./runtime-curator.js');
  const stageBridgeMod=pick('__agPrismWpStageBridge','./stage-bridge.js',true),domMod=pick('__agPrismWpRuntimeDom','./runtime-dom.js');
  const admireMod=pick('__agPrismWpAdmire','./wallpaper-admire.js',true);
  if(req&&!G.__agPrismWallpaperProcedural){try{req('./wallpaper-procedural.js');}catch{}}
  const{OPTICAL_PRESETS,clampNum}=colorMod,{markNoTrOwned}=C,VARS_ID=C.WALLPAPER_VARS_STYLE_ID||'ag-prism-wp-vars-css';
  const{createDefaultLayoutMetrics,getSplitChildDivs,measureLayoutMetrics,haveLayoutMetricsChanged}=layoutMod;
  const{isReducedMotionActive,isPerformanceEcoMode,isEditableTarget,createLivingStageController,wrapStageBridgeForZeroBlur}=livingMod;
  const isIgnoreReducedMotion=isFn(livingMod.isIgnoreReducedMotion)?livingMod.isIgnoreReducedMotion:(d,w)=>Boolean(d?.documentElement?.getAttribute?.('data-ag-cs-ignore-rm')==='1'||w?.__agPrism?.getState?.()?.cfg?.ignoreReducedMotion===true||w?.__agPrismDock?.getState?.()?.config?.ignoreReducedMotion===true);
  const{createHomePlaqueController}=plaqueMod,{releaseVideoElement,parseHotkeySpec,createCuratorHelpers}=curatorMod,{createRuntimeDomHelpers}=domMod;
  const RE_STAGE=/^(?:melt|island|aperture)$/,RE_MOOD=/^(?:auto|editorial|focus|immersive)$/,RE_VIBE=/^(?:static|ambient|reactive)$/;
  const normDepth=(ds)=>(typeof ds==='boolean'?(ds?'auto':'off'):(ds==='off'?'off':'auto'));
  const specKey=(sp)=>(sp.kind==='builtin'?`builtin:${sp.builtinId}`:sp.kind==='live-scene'?`live:${sp.liveScene?.workshopId||''}:${sp.liveScene?.switchSeq||0}:${sp.liveScene?.port||0}:${sp.liveScene?.token||''}`:(sp.mediaUrl||''));
  const NOOP=()=>{},RET_FALSE=()=>false,VIDEO_LOAD_TIMEOUT_MS=6500;
  const NOOP_ADMIRE=Object.freeze({setAdmire:RET_FALSE,onDocDblClick:NOOP,onDocPointerDown:NOOP,handleWindowBlur:NOOP,handleKeyDown:RET_FALSE,handleKeyUp:NOOP,cleanup:NOOP});

  function createWallpaperRuntime(opts={}){
    const{window:win,document:doc,bridge,normalizeWallpaperConfig,onNotify}=opts;
    const notify=()=>{if(isFn(onNotify))onNotify();},getProceduralMod=()=>(win&&win.__agPrismWallpaperProcedural)||G.__agPrismWallpaperProcedural||null;

    const rt={
      state:opts.initialState||normalizeWallpaperConfig({enabled:false}),destroyed:false,winBlurred:Boolean(opts.initialWinBlurred),
      rootEl:null,stageEl:null,ambientEl:null,dimEl:null,grainEl:null,adoptedSheet:null,
      appliedCssMode:'',appliedCssText:'',lastBrandSig:'',lastVarsEventSig:'',mediaEl:null,rawMirrorEl:null,fxCanvasEl:null,splitCurtainEl:null,
      mediaTag:'',activeSrc:'',activeObjectUrl:'',renderMode:'idle',lastError:'',blobFallbackTriedKey:'',blobFallbackInFlight:false,blobFallbackToken:0,
      explicitStageSlots:{dark:false},switchEpoch:0,lastConfigMutSeq:-1,lastConfigMutEpoch:'',activeLiveEpoch:0,activeLiveSwitchSeq:0,liveDnaRetryLeft:0,
      videoRetryCount:0,videoRetryTimer:null,videoLoadTimer:null,videoResampleTimer:null,videoPausedByRule:false,
      htmlObserver:null,bodyObserver:null,auraObserver:null,dockObserver:null,resizeObserver:null,observedResizeNodes:new Set(),
      listenersBound:false,parallaxBound:false,lastLayoutChanged:true,pointerIdleTimer:null,layoutThrottleTimer:null,sceneFollowupTimer:null,
      postTransitionTimer:null,postTransitionIdleId:0,parallaxRafId:0,cssBatchRafId:0,pendingParallax:null,currentParallaxScale:1,
      lastHoleState:null,holeMode:'none',lastTelemetrySig:'',peekActive:false,admireActive:false,admireEnteredAt:0,admireKeyDownAt:0,admireKeyHeld:false,
      splitActive:false,splitPct:50,varsCssText:'',lastSeatEl:null,lastShellEl:null,paletteData:null,dnaData:null,focalPoint:{fx:0.5,fy:0.42},
      smartComposition:null,polarityPressure:null,apcaDiagnostics:null,currentApcaLc:0,currentContrast:14.0,lowContrastWarning:false,
      activeRimRgb:[91,137,214],activeMediaKey:'',lastCuratedMediaKey:'',pendingCuratorResetKey:'',highlightRolloff:0,
      procEngine:null,liveSceneCtl:null,dnaCanvas:null,dnaCtx:null,lastVpW:0,lastVpH:0,layoutMetrics:createDefaultLayoutMetrics(),
      brandApplied:false,savedInlineBrand:null,curator:null,dom:null,livingStage:null,homePlaque:null,stageBridge:null,
    };
    const isAnyHole=()=>{const b=doc.body;return!!(b?.getAttribute&&(b.getAttribute('data-has-browser-hole')==='true'||b.getAttribute('data-has-drawer-browser-hole')==='true'));};
    const isBrowserHoleActive=()=>rt.holeMode==='cutout'?false:(rt.holeMode==='full'||isAnyHole());
    const isActiveSidecarIframe=()=>{
      const ae=doc?.activeElement;if(!ae||String(ae.tagName||'').toUpperCase()!=='IFRAME')return false;
      const tid=String(ae.getAttribute?.('data-testid')||'');
      return tid==='sidecar-iframe'||tid.includes('sidecar-iframe')||/^plugin:\/\//i.test(String(ae.src||ae.getAttribute?.('src')||''));
    };

    function shouldPauseDynamic(){
      if(rt.destroyed||!rt.state.enabled||isBrowserHoleActive()||doc.hidden===true||isReducedMotionActive(doc,win))return true;
      const html=doc.documentElement,sidecar=isActiveSidecarIframe();
      if(html?.getAttribute){
        if(html.getAttribute('data-ag-prism-mode')==='chat')return true;
        if(html.getAttribute('data-ag-pp-open')==='1'){
          const pm=String(html.dataset?.agCsPerfMode||html.getAttribute('data-ag-cs-perf-mode')||'').trim().toLowerCase();
          if(pm==='performance'||pm==='eco')return true;
        }
        if(rt.state.pauseOnBlur!==false&&!sidecar&&html.getAttribute('data-ag-cs-win-blur')==='1')return true;
      }
      return!!(rt.state.pauseOnBlur!==false&&!sidecar&&rt.winBlurred);
    }

    const alive=()=>!rt.destroyed&&rt.state.enabled,clearT=(k)=>{if(rt[k]){try{clearTimeout(rt[k]);}catch{}rt[k]=null;}};
    const clearPostIdle=()=>{if(!rt.postTransitionIdleId)return;const id=rt.postTransitionIdleId;rt.postTransitionIdleId=0;try{(win.cancelIdleCallback||(typeof cancelIdleCallback==='function'?cancelIdleCallback:null))?.(id);}catch{}};
    const isInThemeTransition=()=>Boolean(doc.documentElement?.classList?.contains?.('ag-th-sw')||doc.documentElement?.classList?.contains?.('no-transitions'));
    const schedulePostTransitionSync=(delayMs=400)=>{
      if(!alive())return;clearPostIdle();clearT('postTransitionTimer');
      rt.postTransitionTimer=setTimeout(()=>{
        rt.postTransitionTimer=null;if(!alive())return;
        const run=()=>{if(alive()){refreshLayout();rt.dom.applyCssVars({batch:true});rt.curator.broadcastCuratorSync(true);}};
        const ric=win.requestIdleCallback||(typeof requestIdleCallback==='function'?requestIdleCallback:null);
        if(isFn(ric)){clearPostIdle();rt.postTransitionIdleId=ric(()=>{rt.postTransitionIdleId=0;run();},{timeout:120});}else run();
      },Number.isFinite(delayMs)?delayMs:400);
    };
    const syncSceneViewport=()=>{
      if(rt.destroyed||!bridge?.isOnline?.())return;
      const vw=Math.round(Number(win.innerWidth)||0),vh=Math.round(Number(win.innerHeight)||0);
      if(vw>0&&vh>0&&(vw!==rt.lastVpW||vh!==rt.lastVpH)){rt.lastVpW=vw;rt.lastVpH=vh;void bridge.call?.('we-scene-viewport',{viewportWidth:vw,viewportHeight:vh})?.catch?.(()=>{});}
    };
    const refreshLayout=()=>{
      const prev=rt.layoutMetrics,next=measureLayoutMetrics(doc,win,{resizeObserver:rt.resizeObserver,observedResizeNodes:rt.observedResizeNodes,enabled:rt.state.enabled,prevMetrics:prev});
      rt.layoutMetrics=next;
      const seat=doc.querySelector?.('[data-ag-cs-conv-seat="1"]')||null,shell=doc.querySelector?.('.agy-shell')||null;
      rt.lastLayoutChanged=seat!==rt.lastSeatEl||shell!==rt.lastShellEl||(haveLayoutMetricsChanged?haveLayoutMetricsChanged(prev,next):(!prev||!next||prev.scene!==next.scene));
      rt.lastSeatEl=seat;rt.lastShellEl=shell;rt.liveSceneCtl?.invalidateGeometry?.();if(isAnyHole())rt.dom?.syncHoleAvoidance?.();return next;
    };
    const scheduleLayoutRefresh=(delayMs,onlyIfChanged)=>{
      if(!alive()||rt.layoutThrottleTimer)return;
      const base=Number.isFinite(delayMs)?delayMs:64;
      rt.layoutThrottleTimer=setTimeout(()=>{rt.layoutThrottleTimer=null;if(!alive())return;refreshLayout();if(!onlyIfChanged||rt.lastLayoutChanged)rt.dom.applyCssVars({batch:true});},isInThemeTransition()?Math.max(base,400):base);
    };
    const setPeek=(active)=>{
      if(rt.destroyed)return false;
      const want=!!active&&rt.state.enabled&&!isAnyHole();if(rt.peekActive===want)return rt.peekActive;
      rt.peekActive=want;const h=doc.documentElement;
      if(h)want?h.setAttribute(C.WALLPAPER_PEEK_ATTR,'1'):h.removeAttribute(C.WALLPAPER_PEEK_ATTR);
      rt.dom?.syncWpLiveAttr?.();rt.livingStage?.syncMicaLoop?.();notify();return rt.peekActive;
    };
    const admireCtl = admireMod?.createAdmireController
      ? admireMod.createAdmireController({ win, doc, rt, alive, notify: () => { rt.livingStage?.syncMicaLoop?.(); notify(); }, isBrowserHoleActive: isAnyHole, isEditableTarget, admireAttr: C.WALLPAPER_ADMIRE_ATTR || 'data-ag-wp-admire' })
      : NOOP_ADMIRE;
    const { setAdmire } = admireCtl;

    const helperCtx = { win, doc, bridge, rt, notify, getProceduralMod, isBrowserHoleActive, isAnyHole, onHoleModeChange: () => syncPlayback(), shouldPauseDynamic, isReducedMotionActive, refreshLayout, syncParallaxListener, styleId: C.WALLPAPER_STYLE_ID };
    const curator = createCuratorHelpers(helperCtx); rt.curator = curator;
    const syncCurator = (f) => (isInThemeTransition() ? (schedulePostTransitionSync(400), 0) : curator.broadcastCuratorSync(f));
    const sharedCtrl = { win, doc, markNoTrOwned, isBrowserHoleActive, isDestroyed: () => rt.destroyed, isEnabled: () => !!rt.state.enabled, getActiveSlot: curator.getActiveSlot, getLayoutMetrics: () => rt.layoutMetrics };
    const livingStage = createLivingStageController({
      ...sharedCtrl, shouldPauseDynamic, getThemeProfile: curator.getThemeProfile, getRootEl: () => rt.rootEl, getAmbientEl: () => rt.ambientEl,
      getMediaEl: () => rt.mediaEl, getMediaTag: () => rt.mediaTag, getRenderMode: () => rt.renderMode,
      getIsLivePaused: () => !!(rt.liveSceneCtl?.isPaused?.() || shouldPauseDynamic()), isLiveSceneWorkerMica: () => !!rt.liveSceneCtl?.isWorkerMode?.(),
      isPeekOrSplitActive: () => rt.peekActive || rt.splitActive, readAgentSignals: curator.readAgentSignals,
      onReapplyVars: () => dom.applyCssVars({ batch: true }), onCuratorSync: () => syncCurator(),
      onActChange: (act) => { rt.stageBridge?.setTheaterAct?.(act); },
      onCompletionRipple: (ms) => { rt.stageBridge?.triggerCompletionRipple?.(ms); rt.procEngine?.triggerRipple?.(ms); },
    });
    rt.livingStage = livingStage;
    const homePlaque = createHomePlaqueController({
      ...sharedCtrl, isBrowserHoleActive: isAnyHole, getStateRef: () => rt.state, getActiveSlotKey: curator.getActiveSlotKey, getThemeProfile: curator.getThemeProfile, getDnaData: () => rt.dnaData,
      onSelectSwatch: (i, p) => curator.selectSwatch(i, p), onSetPeek: setPeek,
      onDismissPersist: (sk) => { rt.stageBridge?.clearDepthSandwich?.(false, 'plaque-dismissed'); syncCurator(); notify(); if (bridge.isOnline()) void bridge.saveConfig({ slot: sk, advanced: { homePlaque: false } }).catch?.(() => {}); },
    });
    rt.homePlaque = homePlaque;
    if (stageBridgeMod?.createStageBridgeController) {
      const rawSb = stageBridgeMod.createStageBridgeController({
        ...sharedCtrl, shouldPauseDynamic, getStateRef: () => rt.state, getDnaData: () => rt.dnaData, getStageEl: () => rt.stageEl, getHomePlaque: () => rt.homePlaque,
        onMasterDnaReady: (imgEl) => { if (!alive()) return; curator.sampleSourceDna(imgEl); dom.applyCssVars({ batch: false }); dom.syncProceduralState(false); syncCurator(); notify(); },
        onDepthStateChanged: () => { if (alive()) syncCurator(); },
      });
      rt.stageBridge = wrapStageBridgeForZeroBlur ? wrapStageBridgeForZeroBlur(rawSb, { getStateRef: () => rt.state, getActiveSlot: curator.getActiveSlot }) : rawSb;
    }

    const dom = createRuntimeDomHelpers(helperCtx);
    rt.dom = dom;
    const isParallaxEligible = () => {
      if (!alive() || !rt.listenersBound || shouldPauseDynamic()) return false;
      const slot = curator.getActiveSlot();
      if (!slot || slot.vibe === 'static') return false;
      if (rt.liveSceneCtl || rt.mediaTag === 'LIVE_SCENE') return true;
      if (isPerformanceEcoMode(doc, win) || isReducedMotionActive(doc, win)) return false;
      const m = curator.detectHostThemeMeta().motion;
      if (m !== 'standard' && m !== 'ultra') return false;
      const pv = slot.advanced?.parallax ?? slot.parallax ?? rt.state.parallax;
      return !(pv !== undefined && Number(pv) <= 0);
    };
    function syncParallaxListener() {
      const want = isParallaxEligible();
      if (want === rt.parallaxBound) return want;
      rt.parallaxBound = want;
      try { if (want) doc.addEventListener?.('pointermove', onDocPointerMove, { passive: true }); else { doc.removeEventListener?.('pointermove', onDocPointerMove); dom.cancelParallaxRaf(); } } catch {}
      return want;
    }
    const isLiveBusy = () => {
      try { const b = win?.__agDomBus || win?.__agPrismDomBus || G.__agDomBus || G.__agPrismDomBus; if (b?.isStreaming?.() || b?.isBusy?.()) return true; } catch {}
      const h = doc.documentElement;
      return h?.getAttribute?.('data-ag-cs-stream-active') === '1' || h?.getAttribute?.('data-ag-perf-busy') === '1';
    };
    const syncPlayback = () => {
      dom.syncVideoPlayback();
      if (rt.liveSceneCtl) {
        rt.liveSceneCtl.setPaused?.(shouldPauseDynamic());
        if (isLiveBusy()) rt.liveSceneCtl.setThrottle?.(true, 12);
        else rt.liveSceneCtl.syncThrottle?.();
      }
      livingStage.syncMicaLoop?.();
      syncParallaxListener();
    };
    const pauseStage = () => { setPeek(false); admireCtl.handleWindowBlur?.(); livingStage.stopAmbilight(false); };
    const onVisibilityChange = () => { if (!rt.destroyed) { if (doc.hidden) pauseStage(); syncPlayback(); } };
    const onWindowBlur = () => { if (rt.destroyed) return; if (isActiveSidecarIframe()) { rt.winBlurred = false; admireCtl.handleWindowBlur?.(); } else { rt.winBlurred = true; pauseStage(); } syncPlayback(); };
    const onWindowFocus = () => { if (!rt.destroyed) { rt.winBlurred = false; syncPlayback(); scheduleLayoutRefresh(40); } };
    const onWindowResize = () => { if (alive()) { if (isAnyHole()) dom.syncHoleAvoidance(); scheduleLayoutRefresh(48); rt.stageBridge?.resize?.(); dom.syncProceduralState(true); syncSceneViewport(); } };
    const onRouteChange = () => { if (alive()) scheduleLayoutRefresh(60); };
    const onComposerGeomDirty = () => { if (alive()) scheduleLayoutRefresh(32, true); };
    const onWindowMessage = (ev) => { if (!rt.destroyed && ev?.data?.type === 'wallpaper-studio-ready') curator.broadcastCuratorSync(true); };
    const onPerfOrRmChange = () => { if (alive()) { dom.applyCssVars({ batch: true }); syncPlayback(); rt.stageBridge?.syncLifecycle?.(shouldPauseDynamic()); notify(); } };
    const onThemeSwitch = () => { if (alive()) { dom.cancelCssBatchRaf?.(); dom.syncWpLiveAttr(); dom.applyCssVars({ batch: false, forceSync: true }); dom.syncProceduralState(false); if (isInThemeTransition()) schedulePostTransitionSync(400); notify(); } };
    const isPkEv = (ev) => { try { for (const n of (isFn(ev?.composedPath) ? ev.composedPath() : [])) if (n?.getAttribute && (n.getAttribute('data-dock-action') === 'peek' || n.getAttribute('data-testid') === 'prism-dock-peek' || n.getAttribute('data-ag-wp-peek-trigger') === '1')) return true; return !!ev?.target?.closest?.('[data-dock-action="peek"],[data-testid="prism-dock-peek"],[data-ag-wp-peek-trigger="1"]'); } catch { return false; } };
    const onDocDblClick = admireCtl.onDocDblClick;
    const onDocPointerDown = (ev) => {
      if (rt.destroyed) return;
      if (rt.peekActive && !isPkEv(ev)) setPeek(false);
      admireCtl.onDocPointerDown(); if (rt.winBlurred) { rt.winBlurred = false; syncPlayback(); }
      if (!rt.state.enabled) return;
      scheduleLayoutRefresh(90, true); clearT('sceneFollowupTimer');
      rt.sceneFollowupTimer = setTimeout(() => { rt.sceneFollowupTimer = null; if (alive()) { refreshLayout(); if (rt.lastLayoutChanged) dom.applyCssVars(); else livingStage.syncMicaLoop?.(); } }, 280);
    };
    const flushParallaxFrame = () => {
      rt.parallaxRafId = 0; const nx = rt.pendingParallax; rt.pendingParallax = null;
      if (!alive() || shouldPauseDynamic() || !nx) return;
      const m = curator.detectHostThemeMeta(), sl = curator.getActiveSlot();
      if (sl.vibe === 'static' || m.motion === 'off' || m.motion === 'subtle' || isPerformanceEcoMode(doc, win) || isReducedMotionActive(doc, win)) { dom.resetStageTransform(); return; }
      if (rt.stageEl?.style) rt.stageEl.style.transform = `translate3d(${nx.px}px,${nx.py}px,0) scale(${nx.scale})`;
      if (rt.mediaTag !== 'VIDEO') { rt.procEngine?.setPointer?.(nx.nx, nx.ny); rt.stageBridge?.setPointer?.(nx.nx, nx.ny); }
    };
    const getRaf = () => win.requestAnimationFrame || (isFn(typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame : null) ? requestAnimationFrame : null);
    const onDocPointerMove=(ev)=>{
      if(!alive()||shouldPauseDynamic())return;
      const sl=curator.getActiveSlot();
      if(!sl||sl.vibe==='static')return;
      rt.liveSceneCtl?.forwardPointer?.(ev?.clientX,ev?.clientY);
      const m=curator.detectHostThemeMeta();
      if(m.motion==='off'||m.motion==='subtle'||isPerformanceEcoMode(doc,win))return;
      const vw=Math.max(1,Number(win.innerWidth)||1280),vh=Math.max(1,Number(win.innerHeight)||720);
      const nx=clampNum((Number(ev?.clientX)/vw)*2-1,-1,1,0),ny=clampNum((Number(ev?.clientY)/vh)*2-1,-1,1,0);
      const maxS=m.motion==='ultra'?6:4.5;
      rt.pendingParallax={px:(-nx*maxS).toFixed(2),py:(-ny*maxS).toFixed(2),scale:rt.currentParallaxScale||1.022,nx,ny};
      if(!rt.parallaxRafId){const raf=getRaf();if(isFn(raf))rt.parallaxRafId=raf(flushParallaxFrame);else flushParallaxFrame();}
      clearT('pointerIdleTimer');rt.pointerIdleTimer=setTimeout(()=>{rt.pointerIdleTimer=null;},1200);
    };
    const onKeyDown=(ev)=>{
      if(!alive()||!ev)return;
      const k=String(ev.key||'').toLowerCase();
      if(rt.peekActive&&k==='escape'){setPeek(false);return;}
      if(admireCtl.handleKeyDown(ev,k)||isEditableTarget(doc.activeElement)||isEditableTarget(ev.target))return;
      const hk=parseHotkeySpec(rt.state.peekHotkey);
      if(!!ev.altKey===hk.alt&&!!ev.shiftKey===hk.shift&&!!ev.ctrlKey===hk.ctrl&&!!ev.metaKey===hk.meta&&k===hk.key&&!rt.peekActive)setPeek(true);
    };
    const onKeyUp=(ev)=>{
      if(rt.destroyed||!ev)return;
      const k=String(ev.key||'').toLowerCase();
      admireCtl.handleKeyUp(k);
      if(rt.peekActive){const hk=parseHotkeySpec(rt.state.peekHotkey);if(k===hk.key||k==='alt'||k==='shift'||k==='control'||k==='meta')setPeek(false);}
      if(rt.state.enabled&&(ev.ctrlKey||ev.metaKey||ev.altKey))scheduleLayoutRefresh(120);
    };
    const DOC_EVENTS = [['visibilitychange', onVisibilityChange], ['pointerdown', onDocPointerDown, { passive: true }], ['dblclick', onDocDblClick], ['keydown', onKeyDown], ['keyup', onKeyUp]];
    const WIN_EVENTS = [['blur', onWindowBlur], ['focus', onWindowFocus], ['resize', onWindowResize, { passive: true }], ['popstate', onRouteChange], ['hashchange', onRouteChange], ['message', onWindowMessage], ['ag-prism-theme-switch', onThemeSwitch], ['ag-prism-rm-change', onPerfOrRmChange], ['ag-prism-perf-mode-change', onPerfOrRmChange], ['ag-prism-composer-geom-dirty', onComposerGeomDirty]];
    const toggleAllEv = (m) => { try { for (const [ev, fn, opt] of DOC_EVENTS) doc[m]?.(ev, fn, opt); } catch {} try { for (const [ev, fn, opt] of WIN_EVENTS) win[m]?.(ev, fn, opt); } catch {} };

    function bindObserversAndListeners() {
      if (rt.destroyed || rt.listenersBound) return;
      rt.listenersBound = true; toggleAllEv('addEventListener'); syncParallaxListener();
      const RO = win.ResizeObserver || (typeof ResizeObserver === 'function' ? ResizeObserver : null);
      if (isFn(RO)) {
        try {
          rt.resizeObserver = new RO(() => { if (alive()) scheduleLayoutRefresh(64, true); });
          rt.observedResizeNodes.clear();
          const aS = getSplitChildDivs(doc, 'aux-pane-split'), sS = getSplitChildDivs(doc, 'sidebar-split');
          for (const n of [doc.body, aS.first, aS.last, sS.first].filter(Boolean)) { rt.resizeObserver.observe(n); rt.observedResizeNodes.add(n); }
        } catch { rt.resizeObserver = null; }
      }
      const MO = win.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
      if (!isFn(MO)) return;
      const obs = (el, attrs, fn) => { if (!el) return null; const m = new MO(fn); try { m.observe(el, { attributes: true, attributeFilter: attrs }); } catch {} return m; };
      const hEl=doc.documentElement,CS='data-ag-cs-';
      const H_ATTRS='win-blur prism-mode motion palette accent pp-open sidebar-collapsed perf-mode ignore-rm lang stream-active theme theme-override light-preset'.split(' ').map((k)=>(k==='prism-mode'||k==='pp-open'?`data-ag-${k}`:CS+k)).concat('data-ag-perf-busy','data-theme');
      rt.htmlObserver=obs(hEl,H_ATTRS,(recs)=>{
        if(rt.destroyed)return;let pal=0,lp=0,rm=0;
        for(let i=0;i<recs.length;i++){
          const a=recs[i]?.attributeName||'';
          if(a===`${CS}win-blur`){rt.winBlurred=hEl.getAttribute(`${CS}win-blur`)==='1'&&!isActiveSidecarIframe();if(rt.winBlurred){setPeek(false);admireCtl.handleWindowBlur?.();}}
          else if(a===`${CS}palette`||a===`${CS}accent`||a===`${CS}theme`||a===`${CS}theme-override`||a===`${CS}light-preset`||a==='data-theme')pal=1;
          else if(a===`${CS}ignore-rm`||a===`${CS}motion`){lp=1;rm=1;}
          else if(a==='data-ag-prism-mode'||a===`${CS}sidebar-collapsed`||a===`${CS}lang`||a===`${CS}perf-mode`)lp=1;
        }
        if((pal||lp)&&rt.state.enabled){
          if(pal)dom.syncWpLiveAttr();
          if(isInThemeTransition()){dom.applyCssVars({batch:false});schedulePostTransitionSync(400);}
          else{if(lp)refreshLayout();dom.applyCssVars(rm&&!pal?{batch:true}:undefined);if(pal)dom.syncProceduralState(false);}
        }
        syncPlayback();
        if(rm&&rt.state.enabled)rt.stageBridge?.syncLifecycle?.(shouldPauseDynamic());
        if(pal||rm)notify();
      });
      const syncDockObs=()=>{if(!rt.dockObserver&&!rt.destroyed)rt.dockObserver=obs(doc.querySelector?.('[data-testid="ag-prism-dock-host"]'),['data-dock-open'],()=>{if(alive()){dom.syncDockOpenAttr?.();dom.applyCssVars({batch:true});rt.liveSceneCtl?.invalidateGeometry?.();}});};
      rt.bodyObserver=obs(doc.body,['data-has-browser-hole','data-has-drawer-browser-hole'],()=>{if(!rt.destroyed){syncDockObs();dom.syncHoleAvoidance();syncPlayback();}});
      syncDockObs();
      try{rt.auraObserver=obs(doc.querySelector?.('[data-aura-phase]'),['data-aura-phase'],()=>{if(alive()){livingStage.syncAgentBreathing(shouldPauseDynamic()?null:curator.readAgentSignals());dom.syncProceduralState(false);}});}catch{}
    }

    function unbindObserversAndListeners(){
      dom.stopHoleTracking?.();dom.cancelParallaxRaf();dom.cancelCssBatchRaf?.();livingStage.teardownAll(false);clearPostIdle();
      for(const k of'pointerIdle layoutThrottle sceneFollowup postTransition coldReveal'.split(' '))clearT(`${k}Timer`);
      admireCtl.cleanup();
      for(const o of[rt.htmlObserver,rt.bodyObserver,rt.auraObserver,rt.dockObserver,rt.resizeObserver])try{o?.disconnect?.();}catch{}
      rt.htmlObserver=rt.bodyObserver=rt.auraObserver=rt.dockObserver=rt.resizeObserver=null;rt.observedResizeNodes.clear();
      if(rt.parallaxBound){rt.parallaxBound=false;try{doc.removeEventListener?.('pointermove',onDocPointerMove);}catch{}}
      if(rt.listenersBound){rt.listenersBound=false;toggleAllEv('removeEventListener');}
    }

    function renderMedia(){
      if(rt.destroyed)return;
      const teardownIdle=(err)=>{rt.peekActive=false;rt.coldRevealPending=false;clearT('coldRevealTimer');try{doc.documentElement?.removeAttribute?.(C.WALLPAPER_PEEK_ATTR);}catch{}rt.blobFallbackInFlight=false;rt.blobFallbackTriedKey='';unbindObserversAndListeners();dom.unmountRootLayer(true);rt.renderMode='idle';if(err!==undefined)rt.lastError=err;curator.broadcastCuratorSync();notify();};
      if(!rt.state.enabled)return teardownIdle('');
      const spec=curator.resolveActiveMediaSpec();
      if(spec.kind==='none')return teardownIdle(rt.state.mediaError||undefined);
      const wasOff=doc.documentElement?.getAttribute?.(C.WALLPAPER_HTML_ATTR)!=='on';
      if(wasOff)rt.lastVarsEventSig='';
      dom.ensureStyleTag();bindObserversAndListeners();
      const layer=dom.ensureRootLayer();if(!layer||!rt.stageEl)return;
      const inTransition=isInThemeTransition();if(!inTransition)refreshLayout();
      const ls=spec.liveScene,wantTag=spec.kind==='builtin'?'CANVAS':spec.kind==='live-scene'?'LIVE_SCENE':spec.mediaType==='video'?'VIDEO':'IMG';
      const targetKey=specKey(spec),blobKey=`${rt.state.rev}:${spec.slotKey}:${targetKey}`;
      const nextUsesStageWebgl=wantTag==='IMG'||(wantTag==='CANVAS'&&spec.builtinId==='daylight-blinds');
      const needRebuild=!rt.mediaEl||rt.mediaTag!==wantTag||(wantTag==='CANVAS'&&(rt.activeSrc!==targetKey||rt.renderMode==='fallback-builtin'))||(wantTag!=='CANVAS'&&rt.renderMode!=='blob-fallback'&&rt.activeSrc!==targetKey)||(wantTag==='IMG'&&rt.renderMode==='blob-fallback'&&blobKey!==rt.blobFallbackTriedKey&&targetKey&&targetKey!==rt.activeSrc);
      const mountStageNode=(n,first)=>(first&&rt.stageEl.firstChild&&isFn(rt.stageEl.insertBefore)?rt.stageEl.insertBefore(n,rt.stageEl.firstChild):rt.stageEl.appendChild(n));
      const mkMedia=(tag,attrs)=>{const el=markNoTrOwned(doc.createElement(tag));el.className='ag-prism-wp-media';el.setAttribute('aria-hidden','true');for(const[k,v]of attrs)el.setAttribute(k,v);return el;};
      const hotLive=needRebuild&&wantTag==='LIVE_SCENE'&&rt.mediaTag==='LIVE_SCENE'&&rt.liveSceneCtl&&!rt.liveSceneCtl.isDestroyed?.()&&rt.liveSceneCtl.matchesConnection?.(ls);
      if(hotLive){rt.switchEpoch+=1;rt.activeLiveEpoch=rt.switchEpoch;rt.activeLiveSwitchSeq=Number(ls?.switchSeq)||0;rt.dnaData=rt.paletteData=null;rt.activeSrc=targetKey;rt.liveDnaRetryLeft=0;rt.livingStage?.resetMicaForScene?.(rt.switchEpoch);rt.liveSceneCtl.beginHotSwitch(spec.previewUrl||'',ls?.switchSeq,ls?.workshopId);}
      else if(needRebuild){
        if(rt.activeSrc&&rt.activeSrc!==targetKey)rt.dnaData=rt.paletteData=null;
        dom.unmountMediaNode({preserveWebgl:nextUsesStageWebgl});
        const ep=rt.switchEpoch;rt.blobFallbackInFlight=false;if(blobKey!==rt.blobFallbackTriedKey)rt.blobFallbackTriedKey='';
        const isCur=(el)=>alive()&&el===rt.mediaEl&&ep===rt.switchEpoch,syncD=()=>{if(isInThemeTransition())schedulePostTransitionSync(400);else curator.broadcastCuratorSync();notify();};
        const armRev=(el,ms)=>{const rev=()=>{clearT('coldRevealTimer');rt.coldRevealPending=false;if(el?.style&&el.style.opacity==='0')el.style.opacity='';};rt.coldRevealPending=true;if(el?.style)el.style.opacity='0';clearT('coldRevealTimer');rt.coldRevealTimer=setTimeout(()=>{if(isCur(el))rev();},ms);return rev;};
        if(wantTag==='CANVAS'){
          const cv=mkMedia('canvas',[]);mountStageNode(cv,true);
          rt.mediaEl=cv;rt.mediaTag='CANVAS';rt.activeSrc=targetKey;rt.renderMode='builtin';rt.lastError='';
          if(!(spec.builtinId==='daylight-blinds'&&rt.stageBridge?.attachDaylightBlindsMaster?.(()=>{if(isCur(cv))dom.attachFxAndProcedural(cv);})))dom.attachFxAndProcedural(cv);
        }else if(wantTag==='LIVE_SCENE'){
          dom.mountLiveScene?.(spec,ls,ep,{alive,syncD,syncSceneViewport,onControlPlayback:(action,payload)=>{if(!rt.destroyed&&bridge?.isOnline?.()&&isFn(bridge.call))return bridge.call(action,payload)?.catch?.(()=>null);return null;}});
          rt.activeSrc=targetKey;rt.renderMode='live-wgc';rt.lastError='';
          dom.releaseFxCanvas();
        }else if(wantTag==='VIDEO'){
          const el=mkMedia('video',[['draggable','false'],['muted',''],['loop',''],['playsinline',''],['preload','auto'],['tabindex','-1'],['crossorigin','anonymous']]);
          const lkM=()=>{try{el.muted=true;el.defaultMuted=true;el.volume=0;}catch{}};
          lkM();el.loop=el.playsInline=true;
          el.addEventListener('volumechange',()=>{if(!el.muted||el.volume!==0)lkM();});
          const rev=(wasOff||!(Number(el.readyState)>=2))?armRev(el,380):NOOP;
          const onVF=()=>{if(!isCur(el))return;rev();dom.clearVideoTimers();if(rt.videoRetryCount<1){rt.videoRetryCount+=1;rt.videoRetryTimer=setTimeout(()=>{if(isCur(el))try{el.src=targetKey;el.load?.();dom.syncVideoPlayback();}catch{dom.activateBuiltinFallback('video-stream-blocked');}},240);return;}dom.activateBuiltinFallback('video-stream-blocked');};
          let rsmp=false,rsTry=0,tuDone=false;
          const badD=(p)=>!p||p.isFallbackDna||(p.pixelCount||0)<4||p.meanLuma<0.015;
          const syncV=()=>{dom.applyCssVars({forceSync:true});livingStage.syncAmbilightLoop();dom.syncProceduralState(false);rev();syncD();};
          const doRs=(fin)=>{if(rsmp||!isCur(el))return;const p=curator.sampleSourceDna(el,{forceResample:true});if(!badD(p)){rsmp=true;clearT('videoResampleTimer');}else if(!fin&&rsTry<3){rsTry+=1;clearT('videoResampleTimer');rt.videoResampleTimer=setTimeout(()=>doRs(rsTry>=3),rsTry===1?120:rsTry===2?280:520);}else if(fin&&p&&!p.isFallbackDna&&(p.pixelCount||0)>=4)rsmp=true;syncV();};
          const stopAmb=()=>{if(!rt.destroyed&&el===rt.mediaEl)livingStage.stopAmbilight(false);};
          const onReady=()=>{if(!isCur(el))return;dom.clearVideoTimers();rt.videoRetryCount=rsTry=0;tuDone=false;const p=curator.sampleSourceDna(el);if(badD(p)){rsmp=false;const raf=getRaf();if(isFn(raf))raf(()=>doRs(false));else rt.videoResampleTimer=setTimeout(()=>doRs(false),80);}else rsmp=true;syncV();};
          el.addEventListener('loadeddata',onReady);
          el.addEventListener('canplay',()=>{if(isCur(el)&&el.readyState>=2){if(!rsmp)doRs(false);else rev();}});
          el.addEventListener('playing',()=>{if(isCur(el)){rev();if(!rsmp)doRs(false);else livingStage.syncMicaLoop?.();}});
          el.addEventListener('play',()=>{if(isCur(el))livingStage.syncAmbilightLoop();});
          el.addEventListener('pause',stopAmb);el.addEventListener('ended',stopAmb);
          el.addEventListener('timeupdate',()=>{if(!rsmp&&!tuDone&&isCur(el)&&Number(el.currentTime)>=0.05){tuDone=true;clearT('videoResampleTimer');doRs(false);}});
          el.addEventListener('error',onVF);
          el.src=targetKey;mountStageNode(el,false);
          rt.mediaEl=el;rt.mediaTag='VIDEO';rt.activeSrc=targetKey;rt.renderMode='http';rt.lastError='';
          dom.releaseFxCanvas();
          if(typeof el.readyState==='number')rt.videoLoadTimer=setTimeout(()=>{if(isCur(el)&&el.readyState<2&&!shouldPauseDynamic())onVF();},VIDEO_LOAD_TIMEOUT_MS);
        }else{
          const el=mkMedia('img',[['draggable','false'],['alt',''],['decoding','async'],['crossorigin','anonymous']]),curRev=rt.state.rev;
          let rev=NOOP;
          const onImg=()=>{if(isCur(el)){curator.sampleSourceDna(el);dom.applyCssVars({forceSync:true});rt.stageBridge?.attachStaticImage?.(el,spec);dom.syncProceduralState(false);rev();syncD();}};
          el.addEventListener('load',onImg);
          el.addEventListener('error',()=>{if(!isCur(el))return;rev();if(rt.activeObjectUrl&&el.src===rt.activeObjectUrl){rt.renderMode='error';rt.lastError='image-decode-failed';notify();return;}void dom.tryImageBlobFallback(el,curRev,blobKey,ep);});
          el.src=targetKey;if(!(el.complete&&el.naturalWidth>0))rev=armRev(el,320);
          mountStageNode(el,true);rt.mediaEl=el;rt.mediaTag='IMG';rt.activeSrc=targetKey;rt.renderMode='http';rt.lastError='';
          dom.releaseFxCanvas();if(el.complete&&el.naturalWidth>0)onImg();
        }
      }else dom.syncProceduralState(false);
      dom.applyCssVars({batch:false,forceSync:true});
      if(doc.documentElement)doc.documentElement.setAttribute(C.WALLPAPER_HTML_ATTR,'on');
      if(rt.splitActive)dom.ensureSplitCurtain();
      dom.syncHoleAvoidance();syncPlayback();
      if(inTransition)schedulePostTransitionSync(400);else curator.broadcastCuratorSync();
      notify();
    }

    function applyConfig(nextCfg){
      if(rt.destroyed||!nextCfg||typeof nextCfg!=='object')return curator.getState();
      const re=typeof nextCfg.configMutEpoch==='string'?nextCfg.configMutEpoch.trim():'';
      if(re&&re!==rt.lastConfigMutEpoch){rt.lastConfigMutSeq=-1;rt.lastConfigMutEpoch=re;}
      const rs=nextCfg.configMutSeq;
      if(rs!==undefined&&rs!==null&&rs!==''){const sq=Number(rs);if(Number.isFinite(sq)){if(sq<rt.lastConfigMutSeq)return curator.getState();rt.lastConfigMutSeq=sq;}}
      if(bridge.isOnline()&&rt.lastError==='bridge-offline')rt.lastError='';
      const pRev=rt.state.rev,pUrl=rt.state.mediaUrl,sKey=(r,sp)=>`${r}:${sp.slotKey}:${specKey(sp)}`;
      const pBk=sKey(pRev,curator.resolveActiveMediaSpec()),pMk=curator.getCurrentMediaKey(),pRec=rt.state.mediaRecipes;
      if(RE_STAGE.test(String(nextCfg.slots?.dark?.stage||'')))rt.explicitStageSlots.dark=true;
      rt.state=normalizeWallpaperConfig(nextCfg,rt.state);
      curator.reconcileRecipesOnConfig(nextCfg,pMk,pRec);
      const nBk=sKey(rt.state.rev,curator.resolveActiveMediaSpec());
      if(rt.state.rev!==pRev||rt.state.mediaUrl!==pUrl||nBk!==pBk){rt.blobFallbackTriedKey='';if(rt.renderMode==='blob-fallback'){dom.revokeActiveObjectUrl();rt.renderMode='idle';}}
      renderMedia();return curator.getState();
    }
    function previewVisualVars(patch={}){
      if(rt.destroyed||!patch||typeof patch!=='object')return;
      const sl=curator.getActiveSlot(),st=rt.state;let t=0,pb=0;
      const op=patch.exposure??patch.opacity;
      if(op!==undefined){sl.exposure=st.opacity=clampNum(op,0.05,0.95,patch.exposure!==undefined?sl.exposure:st.opacity);t=1;}
      if(patch.blurPx!==undefined){sl.blurPx=st.blurPx=clampNum(patch.blurPx,0,24,st.blurPx);t=1;}
      if(patch.dimOverlay!==undefined)sl.dimOverlay=st.dimOverlay=clampNum(patch.dimOverlay,0,0.85,st.dimOverlay);
      if('convOverlay'in patch){st.convOverlay=patch.convOverlay===null||patch.convOverlay===''?null:clampNum(patch.convOverlay,0,1,st.convOverlay);t=1;}
      if(patch.fit==='cover'||patch.fit==='contain'){sl.fit=st.fit=patch.fit;t=1;}
      if(RE_STAGE.test(String(patch.stage||''))){sl.stage=patch.stage;rt.explicitStageSlots.dark=true;t=1;}
      if(RE_MOOD.test(String(patch.directorMood||''))){sl.directorMood=patch.directorMood;t=1;}
      if(/^(?:focus|balanced|airy|custom)$/.test(String(patch.preset||'')))sl.preset=patch.preset;
      if(RE_VIBE.test(String(patch.vibe||'')))sl.vibe=patch.vibe;
      if(patch.adaptiveTint!==undefined)st.adaptiveTint=Boolean(patch.adaptiveTint);
      if(patch.pauseOnBlur!==undefined){st.pauseOnBlur=Boolean(patch.pauseOnBlur);pb=1;}
      if(typeof patch.bottomAura==='boolean')sl.advanced={...sl.advanced,bottomAura:patch.bottomAura};
      if(patch.advanced&&typeof patch.advanced==='object'){
        const adv={...sl.advanced,...patch.advanced},ds=patch.advanced.depthSandwich;
        if(ds!==undefined){adv.depthSandwich=normDepth(ds);t=1;}
        sl.advanced=adv;
        if(patch.advanced.homePlaque===true)homePlaque.resetDismissed();
        if(patch.advanced.focalMode!==undefined||patch.advanced.selectedSwatchIndex!==undefined)t=1;
      }
      if(t){const mk=curator.getCurrentMediaKey();curator.saveLocalRecipeCustomization(mk);rt.lastCuratedMediaKey=mk;rt.pendingCuratorResetKey='';}
      if(st.enabled){refreshLayout();dom.applyCssVars({forceSync:true});if(pb)syncPlayback();livingStage.syncAmbilightLoop();syncParallaxListener();dom.syncProceduralState(false);curator.broadcastCuratorSync();}
    }
    function handleCommand(cmd,openHudFn){
      if(rt.destroyed||!cmd||typeof cmd!=='object')return{ok:false};
      const c=String(cmd.command||cmd.action||''),pv=previewVisualVars;
      if(c==='toggle-hud'||c==='open-hud'||c==='close-hud')return openHudFn?.(c==='open-hud'?true:c==='close-hud'?false:undefined),{ok:true};
      if(c==='set-peek')return{ok:true,active:setPeek(!!cmd.active)};
      if(c==='set-admire'||c==='toggle-admire')return{ok:true,active:setAdmire(c==='set-admire'?!!cmd.active:!rt.admireActive)};
      if(c==='toggle-split'||c==='set-split')return{ok:true,active:dom.setSplit(c==='set-split'?!!cmd.active:!rt.splitActive,cmd.pct)};
      if(c==='sync-config'&&cmd.config)return applyConfig(cmd.config),{ok:true};
      if(c==='set-stage'&&RE_STAGE.test(String(cmd.stage||'')))return pv({stage:cmd.stage,...(cmd.resetBlur?{blurPx:0}:{})}),{ok:true,stage:cmd.stage};
      if(c==='set-director-mood'&&RE_MOOD.test(String(cmd.directorMood||'')))return pv({directorMood:cmd.directorMood}),{ok:true,directorMood:cmd.directorMood};
      if(c==='set-depth-sandwich'){const m=normDepth(cmd.depthSandwich);return pv({advanced:{depthSandwich:m}}),{ok:true,depthSandwich:m};}
      if(c==='trigger-ripple')return{ok:!!livingStage.triggerCompletionRipple?.(cmd.durationMs)};
      if(c==='apply-preset'&&OPTICAL_PRESETS[cmd.preset]){const p=OPTICAL_PRESETS[cmd.preset];return pv({preset:cmd.preset,exposure:p.exposure,blurPx:p.blurPx,dimOverlay:p.dimOverlay,advanced:{zonalReadingMask:p.zonalReadingMask,zonalSidebarTrans:p.zonalSidebarTrans}}),{ok:true};}
      if(c==='set-vibe'&&RE_VIBE.test(String(cmd.vibe||'')))return pv({vibe:cmd.vibe}),{ok:true};
      if(c==='select-swatch')return{ok:true,index:curator.selectSwatch(cmd.index,!!cmd.persist),curator:curator.buildCuratorSnapshot()};
      if(c==='reset-curator')return curator.resetCurator(!!cmd.persist);
      return{ok:false,code:'unknown-command'};
    }

    function destroy(){
      if(rt.destroyed)return;
      rt.peekActive=false;try{doc.documentElement?.removeAttribute?.(C.WALLPAPER_PEEK_ATTR);}catch{}
      rt.destroyed=true;unbindObserversAndListeners();rt.stageBridge?.teardownAll?.();dom.unmountRootLayer(true);livingStage.teardownAll(true);
      for(const id of'SPLIT PULSE PLAQUE FG_CANVAS HITL_RIM RIPPLE_RING STYLE'.split(' ').map((k)=>C[`WALLPAPER_${k}_ID`]).concat(VARS_ID,'ag-prism-wallpaper-ui-css','ag-prism-wp-hud-css'))if(id)try{doc.getElementById?.(id)?.remove?.();}catch{}
      curator.disposeDnaCanvas();
    }
    syncSceneViewport();
    return{
      applyConfig,previewVisualVars,syncHoleAvoidance:dom.syncHoleAvoidance,syncVideoPlayback:syncPlayback,
      shouldPauseVideo:()=>(curator.resolveActiveMediaSpec().mediaType!=='video'&&rt.state.mediaType!=='video'?true:shouldPauseDynamic()),
      setPeek,setAdmire,setSplit:dom.setSplit,handleCommand,
      attachProceduralEngine(mod){if(!rt.destroyed&&mod){try{win.__agPrismWallpaperProcedural=G.__agPrismWallpaperProcedural=mod;}catch{}if(rt.state.enabled&&rt.rootEl&&rt.mediaTag==='CANVAS')dom.attachFxAndProcedural(rt.mediaEl);}},
      setLastError(err){rt.lastError=err||'';},resetMutSeq(){rt.lastConfigMutSeq=-1;rt.lastConfigMutEpoch='';},getLastError:()=>rt.lastError,getEnvironmentTone:curator.getEnvironmentTone,getState:curator.getState,getDebugState:curator.getDebugState,destroy,
    };
  }

  G.__agPrismWallpaperRuntimeFactory=createWallpaperRuntime;
  if(typeof window!=='undefined')window.__agPrismWallpaperRuntimeFactory=createWallpaperRuntime;
  const exCli=(typeof window!=='undefined'&&window.__agPrismWallpaper)||G.__agPrismWallpaper;
  if(exCli&&isFn(exCli.attachRuntimeModules))try{exCli.attachRuntimeModules(createWallpaperRuntime);}catch{}
  if(typeof module==='object'&&module.exports)module.exports={createWallpaperRuntime,releaseVideoElement,isIgnoreReducedMotion};
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);
