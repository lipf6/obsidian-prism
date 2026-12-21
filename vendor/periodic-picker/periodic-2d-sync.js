// Obsidian Prism - Standard 2D Periodic Picker DOM, Hold-Ring & Live-Badge Sync Helpers
// Adapted from RMvdesi/prism-periodic-console (GPL-3.0)
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && typeof module.exports === 'object') module.exports = api;
  var hs = [root, typeof globalThis === 'object' ? globalThis : null, typeof window === 'object' ? window : null];
  for (var i = 0; i < hs.length; i += 1) {
    if (hs[i] && typeof hs[i] === 'object' && hs[i].__agPeriodic2dView && typeof hs[i].__agPeriodic2dView === 'object') {
      hs[i].__agPeriodic2dView.__sync = api;
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var MENU_SEL = '[data-testid="model-selector-panel"],[role="menu"],[data-radix-popper-content-wrapper],[data-radix-menu-content]';

  function isFn(v) { return typeof v === 'function'; }
  function normTarget(n) { return n && n.nodeType === 3 ? n.parentNode : n; }
  function stopEv(ev) {
    if (!ev) return;
    if (isFn(ev.preventDefault)) ev.preventDefault();
    if (isFn(ev.stopPropagation)) ev.stopPropagation();
    if (isFn(ev.stopImmediatePropagation)) ev.stopImmediatePropagation();
  }

  function isConn(docRef, n) {
    if (!n || typeof n !== 'object' || n.isConnected === false) return false;
    if (n.parentNode) {
      for (var c = n, g = 0; c && g < 64; c = c.parentNode, g += 1) {
        if (c.isConnected === false) return false;
        if (docRef && (c === docRef || c === docRef.body || c === docRef.documentElement)) return true;
      }
      return false;
    }
    return n.isConnected === true || Boolean(docRef && (n === docRef || n === docRef.body || n === docRef.documentElement));
  }

  function isIn(node, target) {
    if (!node || !target) return false;
    try { return node === target || (isFn(node.contains) && Boolean(node.contains(target))); } catch (e) { return false; }
  }

  function isEditable(ev, docRef, ownRoot) {
    var chk = function (n) {
      if (!n || typeof n !== 'object' || (ownRoot && isIn(ownRoot, n))) return false;
      var tag = typeof n.tagName === 'string' ? n.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || n.isContentEditable === true) return true;
      if (isFn(n.getAttribute)) {
        var ce = n.getAttribute('contenteditable'), r = n.getAttribute('role');
        if (ce === '' || ce === 'true' || ce === 'plaintext-only' || r === 'textbox' || r === 'searchbox' || r === 'combobox') return true;
      }
      var anc = isFn(n.closest) && n.closest('input,textarea,select,[contenteditable="true"],[contenteditable=""],[role="textbox"]');
      return Boolean(anc && (!ownRoot || !isIn(ownRoot, anc)));
    };
    return chk(ev && ev.target) || Boolean(docRef && chk(docRef.activeElement));
  }

  function mkSynthEvent(doc, rt, kind, type, init) {
    var w = (doc && doc.defaultView) || rt || (typeof globalThis !== 'undefined' ? globalThis : null);
    var Ctor = (kind === 'pointer' && w && isFn(w.PointerEvent) && w.PointerEvent) || (w && isFn(w.MouseEvent) && w.MouseEvent) || (w && isFn(w.Event) && w.Event) || null;
    if (Ctor) { try { return new Ctor(type, init); } catch (e) {} }
    return Object.assign({
      type: type, bubbles: true, cancelable: true, composed: true, defaultPrevented: false, propagationStopped: false, immediatePropagationStopped: false,
      preventDefault: function () { this.defaultPrevented = true; },
      stopPropagation: function () { this.propagationStopped = true; },
      stopImmediatePropagation: function () { this.immediatePropagationStopped = true; this.propagationStopped = true; },
    }, init);
  }

  function isNativeMenuOpen(docRef, btn, ownRoot) {
    try {
      if (btn && isFn(btn.getAttribute)) {
        if (btn.getAttribute('aria-expanded') === 'true' || btn.getAttribute('data-state') === 'open') return true;
        var pop = btn.getAttribute('data-popup-open');
        if (pop !== null && pop !== 'false') return true;
      }
      if (docRef && isFn(docRef.querySelectorAll)) {
        var ms = docRef.querySelectorAll(MENU_SEL);
        for (var i = 0; i < ms.length; i += 1) {
          var m = ms[i];
          if (!m || (ownRoot && isIn(ownRoot, m))) continue;
          if (isFn(m.getAttribute) && (m.getAttribute('data-state') === 'closed' || m.getAttribute('aria-hidden') === 'true' || (m.hasAttribute && m.hasAttribute('hidden')))) continue;
          if (isFn(m.getBoundingClientRect)) {
            var r = m.getBoundingClientRect();
            if (r && r.width === 0 && r.height === 0 && !(m.textContent && String(m.textContent).trim())) continue;
          }
          return true;
        }
      }
    } catch (e) {}
    return false;
  }

  function resolveHost(doc, br, trig) {
    try {
      var eff = (trig && isConn(doc, trig) ? trig : null) || br.findFallbackModelTrigger(doc, trig);
      var conv = (eff && eff.closest && eff.closest('[data-testid="conversation-view"]')) || (doc && doc.querySelector && doc.querySelector('[data-testid="conversation-view"]'));
      if (conv && isFn(conv.appendChild)) return { host: conv, inFlow: true };
    } catch (e) {}
    return { host: doc ? doc.body : null, inFlow: false };
  }

  function resolveHoldRingStops(p) {
    if (p.accent === 'cobalt') return { track: p.isLight ? 'rgba(37,99,235,0.16)' : 'rgba(102,157,246,0.20)', stops: p.isLight ? [['0%', '#3B82F6'], ['100%', '#1D4ED8']] : [['0%', '#8AC4FF'], ['100%', '#4F8BFF']] };
    if (p.accent === 'iris') return { track: p.isLight ? 'rgba(124,58,237,0.16)' : 'rgba(165,138,248,0.20)', stops: p.isLight ? [['0%', '#8B5CF6'], ['100%', '#5B21B6']] : [['0%', '#C4B5FD'], ['100%', '#8B5CF6']] };
    if (p.accent === 'amber') return { track: p.isLight ? 'rgba(180,83,9,0.18)' : 'rgba(242,184,75,0.20)', stops: p.isLight ? [['0%', '#D97706'], ['100%', '#B45309']] : [['0%', '#FDE68A'], ['100%', '#D97706']] };
    if (p.accent === 'mono') return { track: p.isLight ? 'rgba(15,23,42,0.15)' : 'rgba(212,215,224,0.18)', stops: p.isLight ? [['0%', '#475569'], ['100%', '#0F172A']] : [['0%', '#F2F4F8'], ['100%', '#9BA3B4']] };
    if (p.id === 'warm-dark') return { track: 'rgba(245,232,212,0.18)', stops: [['0%', '#F2B18C'], ['100%', '#D97757']] };
    if (p.id === 'alabaster-light') return { track: 'rgba(52,40,26,0.15)', stops: [['0%', '#D97757'], ['100%', '#A8431E']] };
    if (p.isLight) return { track: 'rgba(15,23,42,0.14)', stops: [['0%', '#3B82F6'], ['100%', '#1D4ED8']] };
    return { track: 'rgba(218,228,255,0.16)', stops: [['0%', '#8AC4FF'], ['100%', '#669DF6']] };
  }

  function spawnHoldRing(doc, rt, sty, btn, reqRaf, holdOpenDelayMs, holdRingDelayMs) {
    if (!doc || !doc.body || !btn || !isFn(btn.getBoundingClientRect)) return null;
    var rect = btn.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    var spec = resolveHoldRingStops(sty.resolvePrismThemeProfile(doc, rt));
    var pad = 2, w = Math.round(rect.width + pad * 2), h = Math.round(rect.height + pad * 2);
    var rw = Math.max(2, w - 2), rh = Math.max(2, h - 2), maxR = Math.min(rw, rh) / 2, r = maxR;
    try {
      if (rt && isFn(rt.getComputedStyle)) {
        var parsedR = parseFloat((rt.getComputedStyle(btn) || {}).borderRadius);
        if (Number.isFinite(parsedR) && parsedR >= 0) r = Math.min(maxR, parsedR + pad - 1);
      }
    } catch (e) {}
    var rStr = r.toFixed(2);
    var wrap = sty.markPeriodicOwnedRoot(sty.mkEl(doc, 'div', 'ag-pp-hold-ring'));
    sty.setStyleVar(wrap, 'left', Math.round(rect.left - pad) + 'px');
    sty.setStyleVar(wrap, 'top', Math.round(rect.top - pad) + 'px');
    sty.setStyleVar(wrap, 'width', w + 'px');
    sty.setStyleVar(wrap, 'height', h + 'px');
    var svg = sty.mkSvg(doc, 'svg', { viewBox: '0 0 ' + w + ' ' + h, fill: 'none', 'aria-hidden': 'true' }), defs = sty.mkSvg(doc, 'defs');
    var grad = sty.mkSvg(doc, 'linearGradient', { id: 'ag-pp-ring-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
    for (var i = 0; i < spec.stops.length; i += 1) grad.appendChild(sty.mkSvg(doc, 'stop', { offset: spec.stops[i][0], 'stop-color': spec.stops[i][1] }));
    defs.appendChild(grad); svg.appendChild(defs);
    svg.appendChild(sty.mkSvg(doc, 'rect', { x: '1', y: '1', width: String(rw), height: String(rh), rx: rStr, ry: rStr, stroke: spec.track, 'stroke-width': '0.9' }));
    var prog = sty.mkSvg(doc, 'rect', { x: '1', y: '1', width: String(rw), height: String(rh), rx: rStr, ry: rStr, pathLength: '1', stroke: 'url(#ag-pp-ring-grad)', 'stroke-width': '1.4', 'stroke-linecap': 'round', 'stroke-dasharray': '1' });
    svg.appendChild(prog); wrap.appendChild(svg); doc.body.appendChild(wrap);
    var reduced = Boolean(sty && isFn(sty.isReducedMotion) && sty.isReducedMotion(doc, rt));
    var cRaf = rt && isFn(rt.cancelAnimationFrame) ? rt.cancelAnimationFrame.bind(rt) : null;
    var stopped = false, anim = null;
    var handle = {
      el: wrap,
      raf: 0,
      anim: null,
      stop: function () {
        stopped = true;
        if (anim) {
          try { if (isFn(anim.cancel)) anim.cancel(); } catch (e2) {}
          anim = null;
          handle.anim = null;
        }
        if (handle.raf && cRaf) cRaf(handle.raf);
        handle.raf = 0;
      },
      remove: function () {
        handle.stop();
        sty.safeRemove(wrap);
      },
    };
    if (reduced) {
      prog.setAttribute('stroke-dashoffset', '0');
      prog.setAttribute('opacity', '0.78');
      return handle;
    }
    prog.setAttribute('stroke-dashoffset', '1');
    var remainMs = Math.max(80, (Number(holdOpenDelayMs) || 420) - (Number(holdRingDelayMs) || 110));
    if (isFn(prog.animate)) {
      try {
        anim = prog.animate([{ strokeDashoffset: '1' }, { strokeDashoffset: '0' }], { duration: remainMs, easing: 'linear', fill: 'forwards' });
      } catch (e3) { anim = null; }
      if (anim) {
        handle.anim = anim;
        return handle;
      }
    }
    var nowMs = function () { return rt && rt.performance && isFn(rt.performance.now) ? rt.performance.now() : Date.now(); };
    var startMs = nowMs();
    var step = function () {
      handle.raf = 0;
      if (stopped || (doc && doc.hidden) || wrap.isConnected === false) return;
      var p = Math.max(0, Math.min(1, (nowMs() - startMs) / remainMs));
      prog.setAttribute('stroke-dashoffset', p >= 1 ? '0' : (1 - p).toFixed(4));
      if (p < 1 && reqRaf) handle.raf = reqRaf(step);
    };
    if (reqRaf) handle.raf = reqRaf(step);
    else prog.setAttribute('stroke-dashoffset', '0');
    return handle;
  }

  function inferOrchBadge(ctx, rawLbl, cat, br, slotByZ, comZ) {
    var cs = [];
    if (ctx && ctx.orchestratorPick && ctx.orchestratorPick.model) cs.push(ctx.orchestratorPick.model);
    var pm = rawLbl ? /\(([^)]+)\)/.exec(String(rawLbl)) : null;
    if (pm && pm[1]) { cs.push('Gemini ' + pm[1].trim()); cs.push(pm[1].trim()); }
    if (ctx && ctx.orchestratorDefaultPlanner) cs.push(ctx.orchestratorDefaultPlanner);
    for (var i = 0; i < cs.length; i += 1) {
      var p = cat.parseElementModelLabel(cs[i]);
      if (p) return br.formatOrchElementCompactBadge(p.slotZ, slotByZ.get(p.slotZ));
      var rs = typeof cs[i] === 'string' ? cs[i] : String(cs[i].label || cs[i].modelId || '');
      if (/\b(?:opus|sonnet|haiku|claude|flash|gpt|codex)\b/i.test(rs)) return br.formatOrchAuxCompactBadge(rs, rs);
    }
    return comZ !== null ? br.formatOrchElementCompactBadge(comZ, slotByZ.get(comZ)) : '0\u00b76C';
  }

  function resolveBadge(btn, env) {
    if (!btn) return null;
    var rt = env.rt, doc = env.doc, cat = env.cat, br = env.br, vw = env.vw, olb = env.olb;
    var slotByZ = env.slotByZ, exclRe = env.exclRe;
    var ctx = br.readHostModelContext(btn, rt, doc), sel = ctx && ctx.selectedModel;
    var cln = br.readCleanButtonLabel(btn, false), cLbl = sel && typeof sel.label === 'string' ? sel.label.trim() : '';
    var getLive = function () {
      return olb && isFn(olb.resolveLiveOrchBadge)
        ? olb.resolveLiveOrchBadge(btn, { doc: doc, root: rt, catalog: cat, hostBridge: br, slotByZ: slotByZ })
        : null;
    };
    var comAux = env.getComAux ? env.getComAux(btn) : null;
    if (comAux) {
      var mBtn = cln && cln === comAux.label;
      var mCtx = (!cln || cln === cLbl) && cLbl && cLbl === comAux.label;
      if (mBtn || mCtx) {
        var lv0 = comAux.id === 'orchestrator' ? getLive() : null;
        return {
          kind: 'aux', auxId: comAux.id,
          shortLabel: lv0 ? lv0.shortLabel : comAux.shortLabel,
          miniKey: lv0 ? lv0.miniKey : comAux.miniKey || 'fallback',
          liveModel: lv0 ? lv0.liveModel : '',
        };
      }
      if (!env.isOpen() && (cln || cLbl) && env.clearComAux) env.clearComAux(btn);
    }
    var mkAux = function (raw, mid) {
      var ah = vw.classifyDirectAuxBadge(raw, mid, function () {
        return inferOrchBadge(ctx, raw, cat, br, slotByZ, env.getComZ ? env.getComZ(btn) : null);
      });
      if (ah && ah.auxId === 'orchestrator') {
        var lv = getLive();
        if (lv) { ah.shortLabel = lv.shortLabel; ah.miniKey = lv.miniKey; ah.liveModel = lv.liveModel || ''; }
        else ah.liveModel = '';
      }
      return ah;
    };
    if (cln) {
      if (!exclRe.test(cln)) {
        var dir = cat.parseElementModelLabel(cln) || (sel && sel.modelId ? cat.parseElementModelLabel({ label: cln, modelId: sel.modelId }) : null);
        if (dir) return { kind: 'element', slotZ: dir.slotZ, symbol: dir.symbol };
      }
      var ah = mkAux(cln, sel && typeof sel.modelId === 'string' && (!cLbl || cLbl === cln) ? sel.modelId : '');
      return ah || null;
    }
    if (sel) {
      var fp = cat.parseElementModelLabel(sel);
      return fp ? { kind: 'element', slotZ: fp.slotZ, symbol: fp.symbol } : mkAux(sel.label, sel.modelId);
    }
    return null;
  }

  function syncMiniKeycapOnButton(btn, prof, env) {
    if (!btn || !env.doc) return;
    var doc = env.doc, sty = env.sty, vw = env.vw, cat = env.cat;
    var ex = btn.querySelector ? btn.querySelector('.ag-pp-mini-keycap') : null;
    var d = resolveBadge(btn, env);
    if (!d) { if (ex) sty.safeRemove(ex); return; }
    var isA = d.kind === 'aux', zT = isA ? '' : String(d.slotZ), sT = isA ? d.shortLabel : d.symbol;
    var lm = isA && d.liveModel ? String(d.liveModel) : '';
    var col = cat.resolveThemeNativeMiniBadgeColors(isA ? d.miniKey : d.slotZ, prof);
    var sig = (isA ? 'aux:' + d.auxId + ':' + sT + ':' + (d.miniKey || '') + ':' + lm : d.slotZ + ':' + d.symbol) + ':' + prof.id + ':' + prof.accent + ':' + (prof.isMono ? '1' : '0');
    var b = ex || sty.markPeriodicOwnedRoot(sty.mkEl(doc, 'span', 'ag-pp-mini-keycap'));
    if (!ex) {
      b.setAttribute('aria-hidden', 'true');
      b.appendChild(sty.mkEl(doc, 'span', 'ag-pp-mk-z', zT));
      b.appendChild(sty.mkEl(doc, 'span', 'ag-pp-mk-sym', sT));
    }
    vw.placeMiniBadge(btn, b);
    if (b.getAttribute('data-sig') !== sig) {
      b.setAttribute('data-sig', sig);
      var zn = b.querySelector ? b.querySelector('.ag-pp-mk-z') : b.firstChild;
      var sn = b.querySelector ? b.querySelector('.ag-pp-mk-sym') : b.children && b.children[1];
      if (zn && zn.textContent !== zT) zn.textContent = zT;
      if (sn && sn.textContent !== sT) sn.textContent = sT;
      if (isA) {
        b.removeAttribute('data-z');
        b.setAttribute('data-aux-id', d.auxId);
        if (lm) b.setAttribute('data-live-model', lm); else b.removeAttribute('data-live-model');
      } else {
        b.removeAttribute('data-aux-id');
        b.removeAttribute('data-live-model');
        b.setAttribute('data-z', String(d.slotZ));
      }
      b.setAttribute('data-symbol', sT);
      sty.setStyleVar(b, '--mk-bg', col.bg);
      sty.setStyleVar(b, '--mk-fg', col.fg);
      sty.setStyleVar(b, '--mk-border', col.border);
    }
  }

  function buildOrchestratorRegistry(ctx, cat) {
    var az = new Set(), aa = new Set(), pz = new Map(), pa = new Map(), lbs = (cat && cat.EFFORT_LABELS) || {};
    var rec = function (raw, fe) {
      if (!raw) return;
      var o = typeof raw === 'string' ? { label: raw, value: raw } : raw;
      if (!o || typeof o.label !== 'string' || !o.label.trim()) return;
      var pe = cat.parseElementModelLabel(o);
      if (pe) {
        az.add(pe.slotZ);
        var ec = fe ? cat.normalizeEnEffortWord(fe) : pe.effort || 'high';
        if (!lbs[ec]) ec = 'high';
        var zm = pz.get(pe.slotZ) || new Map(); pz.set(pe.slotZ, zm);
        if (!zm.has(ec)) zm.set(ec, o);
        return;
      }
      var c = cat.classifyNonElementOption(o, fe);
      if (c && c.groupKey && c.groupKey !== 'orchestrator') {
        aa.add(c.groupKey);
        var am = pa.get(c.groupKey) || new Map(); pa.set(c.groupKey, am);
        if (!am.has(c.variantEffort || 'high')) am.set(c.variantEffort || 'high', o);
      }
    };
    if (ctx && Array.isArray(ctx.orchestratorPlanners)) for (var i = 0; i < ctx.orchestratorPlanners.length; i += 1) rec(ctx.orchestratorPlanners[i], '');
    if (ctx && ctx.orchestratorPlannerIndex instanceof Map) ctx.orchestratorPlannerIndex.forEach(function (m) { if (m instanceof Map) m.forEach(function (o, k) { rec(o, String(k || '')); }); });
    if (!az.size && !aa.size) { az.add(6); az.add(10); az.add(18); aa.add('claude-opus'); }
    return { allowedZSet: az, allowedAuxIdSet: aa, plannerByZ: pz, plannerByAuxId: pa };
  }

  function mergeOrderedLevels(base, pMap, cat) {
    var ord = (cat && cat.EFFORT_ORDER) || ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
    var lbs = (cat && cat.EFFORT_LABELS) || {}, byE = new Map(), out = [];
    for (var i = 0; Array.isArray(base) && i < base.length; i += 1) if (base[i] && base[i].effort) byE.set(base[i].effort, Object.assign({}, base[i]));
    if (pMap instanceof Map) pMap.forEach(function (o, e) { if (!byE.has(e)) byE.set(e, { effort: e, label: lbs[e] || e, option: o, modelOption: o }); });
    for (var k = 0; k < ord.length; k += 1) if (byE.has(ord[k])) out.push(byE.get(ord[k]));
    byE.forEach(function (lv, k) { if (ord.indexOf(k) === -1) out.push(lv); });
    return out;
  }

  return {
    isFn: isFn, normTarget: normTarget, stopEv: stopEv, isConn: isConn, isIn: isIn,
    isEditable: isEditable, mkSynthEvent: mkSynthEvent, isNativeMenuOpen: isNativeMenuOpen,
    resolveHost: resolveHost, resolveHoldRingStops: resolveHoldRingStops, spawnHoldRing: spawnHoldRing,
    inferOrchBadge: inferOrchBadge, resolveBadge: resolveBadge, syncMiniKeycapOnButton: syncMiniKeycapOnButton,
    buildOrchestratorRegistry: buildOrchestratorRegistry, mergeOrderedLevels: mergeOrderedLevels,
  };
});
