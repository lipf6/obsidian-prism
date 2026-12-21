/**
 * Obsidian Prism - Live Telemetry Invoked Model Reader & Scoped Observer for Orchestrator Badge
 *
 * Contract:
 *   globalThis.__agPeriodicOrchLiveBadge (Browser) / module.exports (Node)
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__agPeriodicOrchLiveBadge = api;
  }
  if (typeof globalThis === 'object' && globalThis) {
    globalThis.__agPeriodicOrchLiveBadge = api;
  }
  if (typeof window === 'object' && window) {
    window.__agPeriodicOrchLiveBadge = api;
  }
})(
  typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this,
  function () {
    'use strict';

    var BAR_SELECTOR = '[data-ag-prism-pulse-bar], #ag-prism-pulse-bar, [data-ag-pulse-bar="true"], #ag-pulse-status-bar';
    var ORCH_LABEL_RE = /orchestrator|\u7f16\u6392|\u8c03\u5ea6\u5668/i;
    var ORCH_ONLY_RE = /^(?:orchestrator|\u7f16\u6392|\u8c03\u5ea6\u5668)$/i;

    function resolvePulseHostForTelemetry(doc, rt, opts) {
      var anchor = opts && opts.anchorBtn ? opts.anchorBtn : null;
      var tel = rt && rt.__agPrismTelemetry;
      try {
        if (anchor && tel && typeof tel.getBarForView === 'function') {
          var byView = tel.getBarForView(anchor);
          if (byView && byView.shadowRoot) return byView;
        }
      } catch (e0) {}
      try {
        if (anchor && typeof anchor.closest === 'function') {
          var inputPane = anchor.closest('[data-testid="agent-input-box"]');
          if (inputPane && typeof inputPane.querySelector === 'function') {
            var inputBar = inputPane.querySelector(BAR_SELECTOR);
            if (inputBar && inputBar.shadowRoot) return inputBar;
          }
          var convPane = anchor.closest('[data-testid="conversation-view"]');
          if (convPane && convPane !== inputPane && typeof convPane.querySelector === 'function') {
            var convBar = convPane.querySelector(BAR_SELECTOR);
            if (convBar && convBar.shadowRoot) return convBar;
          }
        }
      } catch (e1) {}
      try {
        if (tel && typeof tel.getActiveBar === 'function') {
          var actBar = tel.getActiveBar();
          if (actBar && actBar.shadowRoot) return actBar;
        }
      } catch (e2) {}
      try {
        if (!doc) return null;
        return (
          (typeof doc.getElementById === 'function' &&
            (doc.getElementById('ag-prism-pulse-bar') || doc.getElementById('ag-pulse-status-bar'))) ||
          (typeof doc.querySelector === 'function' && doc.querySelector(BAR_SELECTOR)) ||
          null
        );
      } catch (e3) {
        return null;
      }
    }

    function resolveLiveModelDomNode(doc, rt, opts) {
      var pulseHost = resolvePulseHostForTelemetry(doc, rt, opts);
      var sr = pulseHost && pulseHost.shadowRoot;
      if (!sr) return null;
      var node =
        (typeof sr.getElementById === 'function' && sr.getElementById('context-model')) ||
        (typeof sr.querySelector === 'function' && sr.querySelector('#context-model')) ||
        null;
      return node ? { pulseHost: pulseHost, node: node } : null;
    }

    function sanitizeLiveInvokedModelLabel(raw) {
      var s = String(raw || '').replace(/\s+/g, ' ').trim();
      if (!s || s === '\u2014' || s === '-') return '';
      if (/^antigravity\s+model$/i.test(s)) return '';
      if (ORCH_ONLY_RE.test(s)) return '';
      return s;
    }

    function readHostLiveInvokedModel(doc, rt, opts) {
      var tel = rt && rt.__agPrismTelemetry;
      var anchor = opts && opts.anchorBtn ? opts.anchorBtn : null;
      try {
        var hit = resolveLiveModelDomNode(doc, rt, opts);
        if (hit && hit.node) {
          var domModel = sanitizeLiveInvokedModelLabel(hit.node.textContent);
          if (domModel) {
            var isFallbackBar =
              typeof hit.pulseHost.getAttribute === 'function' &&
              hit.pulseHost.getAttribute('data-ag-prism-fallback') === '1';
            var skipLocalEst = false;
            if (isFallbackBar && tel && typeof tel.getSnapshotForBar === 'function') {
              try {
                var hostSnap = tel.getSnapshotForBar(hit.pulseHost);
                if (hostSnap && hostSnap.connection === 'local-estimate') skipLocalEst = true;
              } catch (eSnap0) {}
            }
            if (!skipLocalEst) return domModel;
          }
        }
      } catch (eDom) {}
      try {
        if (tel && typeof tel.getSnapshotForBar === 'function') {
          var scopedBar =
            anchor && typeof tel.getBarForView === 'function'
              ? tel.getBarForView(anchor)
              : typeof tel.getActiveBar === 'function'
              ? tel.getActiveBar()
              : null;
          var snap = tel.getSnapshotForBar(scopedBar || anchor);
          if (snap && typeof snap === 'object' && snap.connection !== 'local-estimate' && snap.speed) {
            var snapModel = sanitizeLiveInvokedModelLabel(
              (snap.speed.context && snap.speed.context.model) || snap.speed.model || ''
            );
            if (snapModel) return snapModel;
          }
        }
      } catch (eSnap1) {}
      return '';
    }

    function resolveLiveOrchBadge(btn, ctx) {
      if (!btn || !ctx || !ctx.catalog || !ctx.hostBridge) return null;
      var liveModel = readHostLiveInvokedModel(ctx.doc, ctx.root, { anchorBtn: btn });
      if (!liveModel) return null;
      var elP = ctx.catalog.parseElementModelLabel(liveModel);
      if (elP) {
        var slot = ctx.slotByZ && typeof ctx.slotByZ.get === 'function' ? ctx.slotByZ.get(elP.slotZ) : null;
        return {
          shortLabel: ctx.hostBridge.formatOrchElementCompactBadge(elP.slotZ, slot),
          miniKey: elP.slotZ === 1 || elP.slotZ === 2 ? elP.slotZ : 'orchestrator',
          liveModel: liveModel,
          slotZ: elP.slotZ,
        };
      }
      if (/\b(?:opus|sonnet|haiku|claude|flash|gpt|codex)\b/i.test(liveModel)) {
        return {
          shortLabel: ctx.hostBridge.formatOrchAuxCompactBadge(liveModel, liveModel),
          miniKey: 'orchestrator',
          liveModel: liveModel,
          slotZ: null,
        };
      }
      return null;
    }

    function isOrchTriggerButton(btn, hostBridge) {
      if (!btn || !hostBridge) return false;
      var lbl = hostBridge.readCleanButtonLabel(btn, false);
      if (ORCH_LABEL_RE.test(lbl)) return true;
      try {
        var badge = typeof btn.querySelector === 'function' ? btn.querySelector('.ag-pp-mini-keycap') : null;
        if (badge && typeof badge.getAttribute === 'function' && badge.getAttribute('data-aux-id') === 'orchestrator') {
          return true;
        }
      } catch (e) {}
      return false;
    }

    function createLiveModelObserverManager(ctx) {
      var observers = new Map();
      var attachTimer = 0;
      var attachAttempts = 0;

      function clearAttachTimer() {
        if (attachTimer && ctx.clearTimer) {
          ctx.clearTimer(attachTimer);
          attachTimer = 0;
        }
      }

      function disconnect() {
        clearAttachTimer();
        attachAttempts = 0;
        observers.forEach(function (obs) {
          try { obs.disconnect(); } catch (e) {}
        });
        observers.clear();
      }

      function ensure(buttons) {
        if (!ctx || !ctx.doc || !ctx.hostBridge) return;
        var activeNodes = new Set();
        var hasOrchBtn = false;
        var missingNode = false;
        var ObsCtor =
          (ctx.root && ctx.root.MutationObserver) ||
          (typeof MutationObserver === 'function' ? MutationObserver : null);
        for (var i = 0; i < buttons.length; i += 1) {
          var btn = buttons[i];
          if (!isOrchTriggerButton(btn, ctx.hostBridge)) continue;
          hasOrchBtn = true;
          var hit = resolveLiveModelDomNode(ctx.doc, ctx.root, { anchorBtn: btn });
          if (hit && hit.node) {
            // Hard guard: strictly observe ONLY the scoped #context-model node (never document/body/documentElement)
            if (hit.node === ctx.doc || hit.node === ctx.doc.body || hit.node === ctx.doc.documentElement) continue;
            activeNodes.add(hit.node);
            if (ObsCtor && !observers.has(hit.node)) {
              try {
                var mo = new ObsCtor(function () {
                  if (ctx.isActive && ctx.isActive()) ctx.scheduleBadgeSync(30);
                });
                mo.observe(hit.node, { childList: true, characterData: true, subtree: true });
                observers.set(hit.node, mo);
              } catch (eMo) {}
            }
          } else {
            missingNode = true;
          }
        }
        observers.forEach(function (obs, node) {
          if (!activeNodes.has(node) || (node && node.isConnected === false)) {
            try { obs.disconnect(); } catch (e) {}
            observers.delete(node);
          }
        });
        var rt = ctx.root;
        var hasTelemetryHost = Boolean(rt && (rt.agPulseHost || rt.__agPrismTelemetry || rt.__agCsPulseBridgeInst));
        if (!hasOrchBtn || !missingNode || !hasTelemetryHost) {
          clearAttachTimer();
          attachAttempts = 0;
          return;
        }
        if (!attachTimer && attachAttempts < 10 && ctx.setTimer) {
          attachTimer = ctx.setTimer(function () {
            attachTimer = 0;
            attachAttempts += 1;
            if (ctx.isActive && ctx.isActive()) ctx.scheduleBadgeSync(0);
          }, 600);
        }
      }

      return {
        ensure: ensure,
        disconnect: disconnect,
      };
    }

    function isOpenMenuNode(el) {
      if (!el || el.isConnected === false || el.hidden === true) return false;
      if (typeof el.hasAttribute === 'function' && (el.hasAttribute('hidden') || el.hasAttribute('inert'))) return false;
      if (typeof el.getAttribute === 'function') {
        if (el.getAttribute('aria-hidden') === 'true' || el.getAttribute('data-state') === 'closed') return false;
      }
      if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;
      return true;
    }

    function readScopeKey(btn, opts) {
      var readCtx = opts && opts.readCtx;
      var c = btn && typeof readCtx === 'function' ? readCtx(btn, opts.root, opts.doc) : null;
      var cid = c && c.conversationId ? String(c.conversationId).trim() : '';
      if (!cid && btn && typeof btn.closest === 'function') {
        var ce = btn.closest('[data-cascade-id]');
        if (ce && typeof ce.getAttribute === 'function') cid = String(ce.getAttribute('data-cascade-id') || '').trim();
      }
      var setter = (c && (c.unwrappedSetSelectedModel || c.setCurrentModelConfigByLabel)) || null;
      var pane =
        btn && typeof btn.closest === 'function'
          ? btn.closest('[data-tiling-pane],[data-testid="conversation-view"],[data-testid="agent-input-box"]')
          : null;
      return { cid: cid, setter: setter, pane: pane, ctx: c };
    }

    function createTriggerBadgeStore(opts) {
      var byCid = new Map();
      var byBtn = typeof WeakMap === 'function' ? new WeakMap() : null;
      var fallback = { z: null, aux: null };

      function getEntry(btn) {
        if (!btn) return fallback;
        var sk = readScopeKey(btn, opts);
        if (sk.cid) return byCid.get(sk.cid) || null;
        return (byBtn && byBtn.get(btn)) || null;
      }

      function ensureEntry(btn) {
        if (!btn) return fallback;
        var sk = readScopeKey(btn, opts);
        if (sk.cid) {
          var hit = byCid.get(sk.cid);
          if (!hit) { hit = { z: null, aux: null }; byCid.set(sk.cid, hit); }
          return hit;
        }
        if (byBtn) {
          var bHit = byBtn.get(btn);
          if (!bHit) { bHit = { z: null, aux: null }; byBtn.set(btn, bHit); }
          return bHit;
        }
        return fallback;
      }

      function sameScope(sA, tA, tB) {
        if (tA === tB) return true;
        var sB = readScopeKey(tB, opts);
        if (sA.cid && sB.cid) return sA.cid === sB.cid;
        if (sA.cid || sB.cid) return Boolean(sA.setter && sB.setter && sA.setter === sB.setter);
        if (sA.setter && sB.setter) return sA.setter === sB.setter;
        if (sA.ctx && sB.ctx && sA.ctx.setCurrentModelConfigByLabel && sA.ctx.setCurrentModelConfigByLabel === sB.ctx.setCurrentModelConfigByLabel && !sA.ctx.hasConversationSelector && !sB.ctx.hasConversationSelector) return true;
        if (sA.pane && sB.pane) return sA.pane === sB.pane;
        return Boolean(!sA.pane && !sB.pane);
      }

      return {
        getZ: function (btn) {
          var e = getEntry(btn);
          return e && e.z !== undefined && e.z !== null ? e.z : null;
        },
        getAux: function (btn) {
          var e = getEntry(btn);
          return (e && e.aux) || null;
        },
        set: function (btn, z, aux, allBtns) {
          var valZ = z !== undefined ? z : null;
          var valAux = aux || null;
          var e = ensureEntry(btn);
          e.z = valZ;
          e.aux = valAux;
          if (btn && Array.isArray(allBtns)) {
            var sA = readScopeKey(btn, opts);
            for (var i = 0; i < allBtns.length; i += 1) {
              var b = allBtns[i];
              if (!b || b === btn) continue;
              if (sameScope(sA, btn, b)) {
                var pb = ensureEntry(b);
                pb.z = valZ;
                pb.aux = valAux;
              }
            }
          }
        },
        clearAux: function (btn) {
          var e = getEntry(btn);
          if (e) e.aux = null;
        },
        clear: function (btn) {
          var e = getEntry(btn);
          if (e) { e.z = null; e.aux = null; }
        },
        reset: function () {
          byCid.clear();
          byBtn = typeof WeakMap === 'function' ? new WeakMap() : null;
          fallback = { z: null, aux: null };
        },
      };
    }

    function propagateLinkedCommit(ctx, targetOpt, doc, anchorBtn, h) {
      if (!doc || !targetOpt || !targetOpt.label || !h || typeof h.collectBtns !== 'function' || typeof h.readCtx !== 'function') return;
      var btns = h.collectBtns(doc);
      var aSc = anchorBtn ? readScopeKey(anchorBtn, { readCtx: function () { return ctx; } }) : { cid: (ctx && ctx.conversationId) || '', setter: (ctx && ctx.unwrappedSetSelectedModel) || null, pane: null, ctx: ctx };
      for (var i = 0; i < btns.length; i += 1) {
        var b = btns[i];
        if (!b || b === anchorBtn) continue;
        var bCtx = h.readCtx(b, null, doc);
        if (!bCtx) continue;
        var bSc = readScopeKey(b, { readCtx: function () { return bCtx; } });
        var linked = false;
        if (aSc.cid && bSc.cid) linked = aSc.cid === bSc.cid;
        else if (!aSc.cid && !bSc.cid) {
          if (aSc.setter && bSc.setter) linked = aSc.setter === bSc.setter;
          else if (aSc.ctx && bCtx.setCurrentModelConfigByLabel && aSc.ctx.setCurrentModelConfigByLabel === bCtx.setCurrentModelConfigByLabel) linked = true;
          else if (aSc.pane && bSc.pane) linked = aSc.pane === bSc.pane;
          else linked = !aSc.pane && !bSc.pane;
        }
        if (!linked) continue;
        if (typeof bCtx.unwrappedSetSelectedModel === 'function' && bCtx.unwrappedSetSelectedModel !== (ctx && ctx.unwrappedSetSelectedModel)) {
          var mo = null;
          if (Array.isArray(bCtx.modelOptions)) {
            for (var j = 0; j < bCtx.modelOptions.length; j += 1) {
              var cand = bCtx.modelOptions[j];
              if (cand && (cand.label === targetOpt.label || (targetOpt.modelId && cand.modelId === targetOpt.modelId && cand.value === targetOpt.value))) {
                mo = cand; break;
              }
            }
          }
          if (mo && (!bCtx.selectedModel || bCtx.selectedModel.label !== targetOpt.label)) {
            var pSc = b.closest ? b.closest('[data-testid="agent-input-box"],[data-testid="conversation-view"]') : null;
            var ed = pSc && pSc.querySelector ? pSc.querySelector('[contenteditable="true"]') : null;
            var prevEl = doc ? doc.activeElement : null;
            var blockF = function () { try { if (ed && ed.blur) ed.blur(); } catch (ef) {} };
            if (ed && ed.addEventListener) ed.addEventListener('focus', blockF, true);
            try {
              bCtx.unwrappedSetSelectedModel(mo);
              bCtx.selectedModel = mo;
              if (ed && doc && doc.activeElement === ed) {
                try { if (ed.blur) ed.blur(); } catch (eb) {}
                if (prevEl && prevEl !== ed && prevEl.focus) try { prevEl.focus(); } catch (ep) {}
              }
            } catch (e) {} finally {
              if (ed && ed.removeEventListener) ed.removeEventListener('focus', blockF, true);
            }
          }
        }
      }
      var rt = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : globalThis);
      try { if (rt && rt.__agCodexEffortSliderInstance && typeof rt.__agCodexEffortSliderInstance.rescan === 'function') rt.__agCodexEffortSliderInstance.rescan(); } catch (e2) {}
    }

    return {
      resolvePulseHostForTelemetry: resolvePulseHostForTelemetry,
      resolveLiveModelDomNode: resolveLiveModelDomNode,
      sanitizeLiveInvokedModelLabel: sanitizeLiveInvokedModelLabel,
      readHostLiveInvokedModel: readHostLiveInvokedModel,
      resolveLiveOrchBadge: resolveLiveOrchBadge,
      createLiveModelObserverManager: createLiveModelObserverManager,
      isOpenMenuNode: isOpenMenuNode,
      createTriggerBadgeStore: createTriggerBadgeStore,
      propagateLinkedCommit: propagateLinkedCommit,
    };
  }
);
