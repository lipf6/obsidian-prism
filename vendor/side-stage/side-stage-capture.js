// Obsidian Prism -- Ch28 Visual Box Annotation Capture Overlay (vendor/side-stage/side-stage-capture.js)
// CleanShot X cutout spotlight (0 role="dialog" so 2.39.0 Browser Hole never blacks out), multi-box numbered annotations -> shared basket.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const PORTAL_ID = 'ag-prism-overlay-portal';
  const NO_TR = [
    ['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'],
    ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'],
    ['data-ag-no-i18n', '1'], ['data-agi18n-ignore', 'true'], ['data-ag-owned', '1'],
  ];
  const CIRCLES = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳'];

  const isFn = (v) => typeof v === 'function';
  const stopEv = (e) => { e?.preventDefault?.(); e?.stopPropagation?.(); };
  const markOwned = (el) => { if (isFn(el?.setAttribute)) for (let i = 0; i < NO_TR.length; i++) el.setAttribute(NO_TR[i][0], NO_TR[i][1]); return el; };
  const circle = (n) => (n >= 1 && n <= CIRCLES.length ? CIRCLES[n - 1] : `(${n})`);

  function createCaptureOverlay(opts = {}) {
    const win = opts.win || opts.window || (typeof window !== 'undefined' ? window : G);
    const doc = opts.doc || opts.document || win?.document || (typeof document !== 'undefined' ? document : null);
    const getLang = isFn(opts.getLang) ? opts.getLang : () => 'en';
    const tr = (k, v) => {
      const m = opts.i18n || win?.__agPrismSideStageI18n || G.__agPrismSideStageI18n;
      return m?.t ? m.t(getLang(), k, v) : k;
    };
    const getBasket = () => opts.basket || win?.__agPrismAnnotationBasket || G.__agPrismAnnotationBasket || null;
    const getPreviewTitle = isFn(opts.getPreviewTitle) ? opts.getPreviewTitle : () => String(doc?.title || 'Preview');

    let active = false;
    let layerEl = null;
    let hudEl = null;
    let countEl = null;
    let draftBoxEl = null;
    let spotlightBoxEl = null;
    let editorEl = null;
    let dragStart = null;
    let unsubs = [];
    let shotSeq = 1;
    let baseShot = null;
    const boxes = [];

    function requestVisualCapture(clip) {
      const rpc = win?.__agPrismVisualCaptureRpc || G.__agPrismVisualCaptureRpc;
      if (!isFn(rpc)) return Promise.resolve(null);
      const id = shotSeq++;
      const map = win.__agPrismVisualCapturePending || (win.__agPrismVisualCapturePending = new Map());
      if (!isFn(win.__agPrismVisualCaptureResolve)) {
        win.__agPrismVisualCaptureResolve = (rid, res) => {
          const fn = map.get(rid);
          if (fn) { map.delete(rid); fn(res || null); }
        };
      }
      return new Promise((resolve) => {
        const setT = win?.setTimeout || setTimeout;
        const tid = setT(() => { if (map.has(id)) { map.delete(id); resolve(null); } }, 4500);
        map.set(id, (res) => { try { (win?.clearTimeout || clearTimeout)(tid); } catch {} resolve(res); });
        try { rpc(JSON.stringify({ reqId: id, action: 'capture', clip: clip || null })); } catch { map.delete(id); resolve(null); }
      });
    }

    async function captureCleanViewport() {
      const prevVis = layerEl?.style ? layerEl.style.visibility : '';
      const dock = doc?.querySelector?.('.ag-ab-dock');
      const prevDockVis = dock?.style ? dock.style.visibility : '';
      if (layerEl?.style) layerEl.style.visibility = 'hidden';
      if (dock?.style) dock.style.visibility = 'hidden';
      try {
        await new Promise((r) => (isFn(win?.requestAnimationFrame) ? win.requestAnimationFrame(() => win.requestAnimationFrame(r)) : setTimeout(r, 32)));
        const res = await requestVisualCapture(null);
        if (res?.ok && res.base64) {
          baseShot = { base64: res.base64, viewport: { w: Number(win?.innerWidth) || 1280, h: Number(win?.innerHeight) || 800 } };
          if (win) win.__agPrismLastVisualShot = baseShot;
          return baseShot;
        }
      } finally {
        if (layerEl?.style) layerEl.style.visibility = prevVis;
        if (dock?.style) dock.style.visibility = prevDockVis;
      }
      return null;
    }

    const mk = (tag, cls, txt) => {
      const el = doc.createElement(tag);
      if (cls) el.className = cls;
      if (txt != null) el.textContent = String(txt);
      return el;
    };

    function setSpotlight(boxNode) {
      if (spotlightBoxEl && spotlightBoxEl !== boxNode) spotlightBoxEl.classList?.remove?.('is-spotlight');
      spotlightBoxEl = boxNode || null;
      if (spotlightBoxEl) {
        spotlightBoxEl.classList?.add?.('is-spotlight');
        layerEl?.classList?.add?.('has-spotlight');
      } else {
        layerEl?.classList?.remove?.('has-spotlight');
      }
    }

    function ensurePortal() {
      if (!doc?.body || !isFn(doc.createElement)) return null;
      let p = (isFn(doc.getElementById) ? doc.getElementById(PORTAL_ID) : null) || doc.body.querySelector?.('#' + PORTAL_ID);
      if (!p) {
        p = markOwned(doc.createElement('div'));
        p.id = PORTAL_ID;
        p.setAttribute('id', PORTAL_ID);
        if (p.style) p.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9990;contain:layout style';
        doc.body.appendChild(p);
      }
      return p;
    }

    function resolveStageRect() {
      const el = doc?.querySelector?.('[data-side-panel-body]') || doc?.querySelector?.('.ag-omni-aux-layer[data-active-mode="workbench"]');
      const r = el?.getBoundingClientRect?.();
      if (r && r.width > 20 && r.height > 20) {
        return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
      }
      return null;
    }

    function clampToStage(x, y, sr) {
      if (!sr) return { x: Math.round(x), y: Math.round(y) };
      return { x: Math.round(Math.max(sr.left, Math.min(sr.right, x))), y: Math.round(Math.max(sr.top, Math.min(sr.bottom, y))) };
    }

    function captureFreezeHint() {
      const body = doc?.querySelector?.('[data-side-panel-body]');
      const br = body?.getBoundingClientRect?.();
      const hasHole = doc?.body?.getAttribute?.('data-has-browser-hole') === 'true';
      const title = String(getPreviewTitle() || '').trim().slice(0, 80);
      return {
        previewTitle: title || 'Preview',
        hasBrowserHole: hasHole,
        panelRect: br ? { x: Math.round(br.left), y: Math.round(br.top), w: Math.round(br.width), h: Math.round(br.height) } : null,
        viewport: { w: Number(win?.innerWidth) || 1280, h: Number(win?.innerHeight) || 800 },
      };
    }

    function updateCountBadge() {
      if (countEl) countEl.textContent = tr('capCount', { n: boxes.length });
    }

    function closeEditor() {
      try { editorEl?.remove?.(); } catch {}
      editorEl = null;
    }

    function setEchoVisible(id, vis) {
      const rec = boxes.find((b) => b.id === id);
      if (rec?.echoEl) rec.echoEl.classList?.[vis ? 'add' : 'remove']?.('is-visible');
    }

    function renumberPins() {
      for (let i = 0; i < boxes.length; i++) {
        if (boxes[i].pinEl) boxes[i].pinEl.textContent = circle(i + 1);
      }
      updateCountBadge();
    }

    function removePinDom(rec) {
      try { rec?.pinEl?.remove?.(); } catch {}
      try { rec?.echoEl?.remove?.(); } catch {}
      try { rec?.el?.remove?.(); } catch {}
    }

    function commitBox(rect, noteText, boxNode, isPoint, editRec) {
      setSpotlight(null);
      try { boxNode?.remove?.(); } catch {}
      const note = String(noteText || '').trim();
      const basket = getBasket();
      if (editRec) {
        if (!note) {
          removePinDom(editRec);
          const idx = boxes.indexOf(editRec);
          if (idx >= 0) boxes.splice(idx, 1);
          basket?.remove?.(editRec.id);
          renumberPins();
          return null;
        }
        editRec.note = note;
        basket?.update?.(editRec.id, { note });
        return editRec;
      }
      if (!note) return null;
      const idx = boxes.length + 1;
      const snap = captureFreezeHint();
      const sourceLabel = snap.previewTitle || tr('capRegionLabel', { n: idx });
      let added = null;
      if (basket?.add) {
        added = basket.add({
          kind: 'visual-box',
          sourceLabel,
          note,
          meta: { rect, isPoint: Boolean(isPoint), viewport: snap.viewport, previewTitle: snap.previewTitle, hasBrowserHole: snap.hasBrowserHole, shotBase64: baseShot?.base64 || win?.__agPrismLastVisualShot?.base64 || '' },
        });
      }
      const finalIdx = added?.index || idx;
      const pinId = added?.id || `local-${idx}`;
      let echoEl = null;
      if (!isPoint && rect.w > 0 && rect.h > 0 && layerEl) {
        echoEl = markOwned(mk('div', 'ag-ss-cap-echo'));
        if (echoEl.style) Object.assign(echoEl.style, { left: rect.x + 'px', top: rect.y + 'px', width: rect.w + 'px', height: rect.h + 'px' });
        layerEl.appendChild(echoEl);
      }
      const pinEl = markOwned(mk('button', 'ag-ss-cap-pin', circle(finalIdx)));
      pinEl.type = 'button';
      pinEl.setAttribute('data-ag-ss-pin-id', pinId);
      pinEl.setAttribute('title', note);
      if (pinEl.style) {
        pinEl.style.left = (isPoint ? Math.max(0, rect.x - 12) : rect.x) + 'px';
        pinEl.style.top = (isPoint ? Math.max(0, rect.y - 12) : rect.y) + 'px';
      }
      const rec = { id: pinId, rect, isPoint: Boolean(isPoint), note, el: null, echoEl, pinEl };
      pinEl.addEventListener('pointerdown', (e) => stopEv(e));
      pinEl.addEventListener('mouseenter', () => setEchoVisible(pinId, true));
      pinEl.addEventListener('mouseleave', () => setEchoVisible(pinId, false));
      pinEl.addEventListener('click', (e) => { stopEv(e); openNoteEditor(rect, null, Boolean(isPoint), rec); });
      layerEl?.appendChild?.(pinEl);
      boxes.push(rec);
      updateCountBadge();
      return added;
    }

    function openNoteEditor(rect, boxNode, isPoint, editRec) {
      closeEditor();
      if (!layerEl) return;
      if (boxNode) setSpotlight(boxNode);
      const ed = markOwned(mk('div', 'ag-ss-cap-editor'));
      ed.setAttribute('data-ag-cs-prism-box', '1');
      ed.setAttribute('data-ag-cs-prism-reflect', 'bottom');
      ed.addEventListener('pointerdown', (e) => e.stopPropagation?.());

      const ta = mk('textarea', 'ag-ss-cap-ta');
      ta.setAttribute('placeholder', tr('capNotePlaceholder'));
      ta.setAttribute('aria-label', tr('capNotePlaceholder'));
      if (editRec?.note) ta.value = editRec.note;
      const row = mk('div', 'ag-ss-cap-row');
      const btnCancel = mk('button', 'ag-ss-cap-btn', tr('capCancel'));
      btnCancel.type = 'button';
      const btnSave = mk('button', 'ag-ss-cap-btn is-primary', tr('capSave'));
      btnSave.type = 'button';
      btnSave.setAttribute('data-ag-ss-cap-save', '1');

      const cancel = () => { closeEditor(); setSpotlight(null); if (boxNode) try { boxNode.remove(); } catch {} };
      const save = () => {
        const val = String(ta.value || '').trim();
        closeEditor();
        if (!val && !editRec) { setSpotlight(null); try { boxNode?.remove?.(); } catch {} return; }
        commitBox(rect, val, boxNode, isPoint, editRec);
      };

      btnCancel.addEventListener('click', (e) => { stopEv(e); cancel(); });
      btnSave.addEventListener('click', (e) => { stopEv(e); save(); });
      ta.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { stopEv(e); cancel(); }
        else if (e.key === 'Enter' && !e.shiftKey) { stopEv(e); save(); }
      });

      row.appendChild(btnCancel);
      row.appendChild(btnSave);
      ed.appendChild(ta);
      ed.appendChild(row);
      layerEl.appendChild(ed);

      const vw = Number(win?.innerWidth) || 1280;
      const vh = Number(win?.innerHeight) || 800;
      const ew = 276, eh = 122;
      const rw = Math.max(24, rect.w || 0), rh = Math.max(24, rect.h || 0);
      const left = Math.max(10, Math.min(rect.x + rw + 8 <= vw - ew - 10 ? rect.x + rw + 8 : rect.x, vw - ew - 10));
      const top = Math.max(58, Math.min(rect.y + rh + 8 <= vh - eh - 10 ? rect.y + rh + 8 : rect.y - eh - 8, vh - eh - 10));
      if (ed.style) { ed.style.left = Math.round(left) + 'px'; ed.style.top = Math.round(top) + 'px'; }
      editorEl = ed;
      try { win?.__agPrismStrictInputFocus?.allowReturnFocus?.(doc, ta, 320); } catch {}
      try { ta.focus?.(); } catch {}
      try { win?.__agPrismRim?.mountNewBoxes?.(); } catch {}
    }

    function open() {
      if (active || !doc?.body) return false;
      const portal = ensurePortal();
      if (!portal) return false;
      active = true;
      boxes.length = 0;
      baseShot = null;

      // Hard invariant: NEVER set role="dialog" here; 2.39.0 Browser Hole occluder blacks out the screen on [role="dialog"].
      const layer = markOwned(mk('div', 'ag-ss-cap-layer'));
      layer.setAttribute('data-ag-ss-capture', '1');
      layer.setAttribute('aria-label', tr('annotateBtn'));

      const hud = markOwned(mk('div', 'ag-ss-cap-hud'));
      hud.setAttribute('data-ag-cs-prism-box', '1');
      hud.setAttribute('data-ag-cs-prism-reflect', 'bottom');
      hud.addEventListener('pointerdown', (e) => e.stopPropagation?.());

      const hint = mk('span', '', tr('capHint'));
      const cnt = mk('span', 'ag-ss-cap-count', tr('capCount', { n: 0 }));
      const doneBtn = mk('button', 'ag-ss-cap-btn is-primary', tr('capDone'));
      doneBtn.type = 'button';
      doneBtn.setAttribute('data-ag-ss-cap-done', '1');
      doneBtn.addEventListener('click', (e) => { stopEv(e); close(); });

      hud.appendChild(hint);
      hud.appendChild(cnt);
      hud.appendChild(doneBtn);
      layer.appendChild(hud);
      portal.appendChild(layer);

      const stageRect = resolveStageRect();
      if (stageRect) {
        const frame = markOwned(mk('div', 'ag-ss-stage-frame'));
        if (frame.style) Object.assign(frame.style, { left: stageRect.left + 'px', top: stageRect.top + 'px', width: stageRect.width + 'px', height: stageRect.height + 'px' });
        layer.appendChild(frame);
      }

      layerEl = layer;
      hudEl = hud;
      countEl = cnt;
      void captureCleanViewport();

      const onDown = (ev) => {
        if (!active || ev.button === 2) return;
        if (editorEl && editorEl.contains?.(ev.target)) return;
        if (hudEl && hudEl.contains?.(ev.target)) return;
        if (ev.target?.closest?.('.ag-ss-cap-pin')) return;
        const sr = resolveStageRect() || stageRect;
        const rx = Number(ev.clientX) || 0, ry = Number(ev.clientY) || 0;
        if (sr && (rx < sr.left || rx > sr.right || ry < sr.top || ry > sr.bottom)) { stopEv(ev); return; }
        stopEv(ev);
        if (spotlightBoxEl) { try { spotlightBoxEl.remove(); } catch {} }
        closeEditor();
        setSpotlight(null);
        dragStart = clampToStage(rx, ry, sr);
        const box = markOwned(mk('div', 'ag-ss-cap-box'));
        if (box.style) Object.assign(box.style, { left: dragStart.x + 'px', top: dragStart.y + 'px', width: '2px', height: '2px' });
        layer.appendChild(box);
        draftBoxEl = box;
        setSpotlight(box);
      };

      const onMove = (ev) => {
        if (!dragStart || !draftBoxEl) return;
        const sr = resolveStageRect() || stageRect;
        const { x: cx, y: cy } = clampToStage(Number(ev.clientX) || 0, Number(ev.clientY) || 0, sr);
        const x = Math.min(dragStart.x, cx);
        const y = Math.min(dragStart.y, cy);
        const w = Math.abs(cx - dragStart.x);
        const h = Math.abs(cy - dragStart.y);
        if (draftBoxEl.style) Object.assign(draftBoxEl.style, { left: Math.round(x) + 'px', top: Math.round(y) + 'px', width: Math.max(4, Math.round(w)) + 'px', height: Math.max(4, Math.round(h)) + 'px' });
      };

      const onUp = (ev) => {
        if (!dragStart || !draftBoxEl) return;
        const sr = resolveStageRect() || stageRect;
        const { x: cx, y: cy } = clampToStage(Number(ev.clientX) || 0, Number(ev.clientY) || 0, sr);
        const x = Math.round(Math.min(dragStart.x, cx));
        const y = Math.round(Math.min(dragStart.y, cy));
        const w = Math.round(Math.abs(cx - dragStart.x));
        const h = Math.round(Math.abs(cy - dragStart.y));
        const box = draftBoxEl;
        dragStart = null;
        draftBoxEl = null;
        const isPoint = Math.hypot(cx - x - w / 2, cy - y - h / 2) < 6 && w < 8 && h < 8;
        if (isPoint) {
          setSpotlight(null);
          if (box.style) Object.assign(box.style, { left: Math.max(0, cx - 12) + 'px', top: Math.max(0, cy - 12) + 'px', width: '24px', height: '24px', borderRadius: '999px' });
          openNoteEditor({ x: cx, y: cy, w: 0, h: 0 }, box, true, null);
          return;
        }
        const badge = mk('span', 'ag-ss-cap-badge', circle(boxes.length + 1));
        box.appendChild(badge);
        openNoteEditor({ x, y, w, h }, box, false, null);
      };

      const onPinHover = (ev) => { if (ev?.detail?.id) setEchoVisible(ev.detail.id, Boolean(ev.detail.active)); };
      const onBasketChange = (ev) => {
        const ids = new Set((ev?.detail?.items || []).map((it) => it.id));
        for (let i = boxes.length - 1; i >= 0; i--) {
          if (!boxes[i].id.startsWith('local-') && !ids.has(boxes[i].id)) {
            removePinDom(boxes[i]);
            boxes.splice(i, 1);
          }
        }
        renumberPins();
      };

      const onKey = (ev) => {
        if (ev?.key === 'Escape' && !editorEl) {
          stopEv(ev);
          close();
        }
      };

      const bind = (t, n, f, o) => {
        if (!isFn(t?.addEventListener)) return;
        t.addEventListener(n, f, o);
        unsubs.push(() => { try { t.removeEventListener?.(n, f, o); } catch {} });
      };
      bind(layer, 'pointerdown', onDown, false);
      bind(win, 'pointermove', onMove, false);
      bind(win, 'pointerup', onUp, false);
      bind(win, 'ag-prism:pin-hover', onPinHover, false);
      bind(win, 'ag-prism:annotations-change', onBasketChange, false);
      bind(doc, 'keydown', onKey, true);
      try { win?.__agPrismRim?.mountNewBoxes?.(); } catch {}
      return true;
    }

    function close() {
      if (!active && !layerEl) return;
      active = false;
      dragStart = null;
      draftBoxEl = null;
      setSpotlight(null);
      closeEditor();
      while (unsubs.length) try { unsubs.pop()(); } catch {}
      try { layerEl?.remove?.(); } catch {}
      layerEl = null;
      hudEl = null;
      countEl = null;
      baseShot = null;
      boxes.length = 0;
      if (isFn(opts.onClose)) try { opts.onClose(); } catch {}
    }

    return { open, close, isOpen: () => active, destroy: close, captureCleanViewport };
  }

  const api = { createCaptureOverlay };
  G.__agPrismSideStageCapture = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismSideStageCapture = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
