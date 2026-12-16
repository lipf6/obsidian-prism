// Obsidian Prism — M5 Node-Side High-Aesthetic SVG Vector Artboard & Floating HUD Stage (<= 550 lines)
export function createWorkbenchSvgStage({
  el,
  tr,
  copyPlainText,
  showToast,
  formatBytes,
  triggerBlobDownload,
  mountSafeSvgDom,
  readSvgDimensionsFromElement,
  serializeSafeSvgNode,
  onStartCapture,
  onStateChange,
}) {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const BG_BACKDROP_MAP = {
    light: '#F8FAFC',
    'checker-light': '#F8FAFC',
    checker: '#F8FAFC',
    'checker-dark': '#14161E',
    dark: '#0B0D12',
  };

  function mkSvgIcon(paths, sz = 16) {
    if (typeof document === 'undefined' || typeof document.createElementNS !== 'function') return el('span', '', '•');
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'wb-btn-svg');
    for (const [k, v] of [['width', String(sz)], ['height', String(sz)], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) svg.setAttribute(k, v);
    for (const d of paths) { const p = document.createElementNS(SVG_NS, 'path'); p.setAttribute('d', d); svg.appendChild(p); }
    return svg;
  }

  function exportArtboardPng({ svgMarkup, scaleMul, backdropMode, withBackdrop, baseName, copyToClipboard }) {
    const svgEl = mountSafeSvgDom(document, svgMarkup);
    if (!svgEl) return;
    const dims = readSvgDimensionsFromElement(svgEl);
    const MAX_DIM = 8192;
    const MAX_PIXELS = 33554432;
    let outW = Math.max(1, Math.round(dims.width * scaleMul));
    let outH = Math.max(1, Math.round(dims.height * scaleMul));
    if (outW > MAX_DIM || outH > MAX_DIM) {
      const k = MAX_DIM / Math.max(outW, outH);
      outW = Math.max(1, Math.floor(outW * k));
      outH = Math.max(1, Math.floor(outH * k));
    }
    if (outW * outH > MAX_PIXELS) {
      const k = Math.sqrt(MAX_PIXELS / (outW * outH));
      outW = Math.max(1, Math.floor(outW * k));
      outH = Math.max(1, Math.floor(outH * k));
    }
    const cleanXml = serializeSafeSvgNode(svgEl);
    if (!cleanXml) return;
    const blob = new Blob([cleanXml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = outW;
      cv.height = outH;
      const ctx = cv.getContext('2d');
      if (ctx) {
        try {
          if (withBackdrop) {
            ctx.fillStyle = BG_BACKDROP_MAP[backdropMode] || '#F8FAFC';
            ctx.fillRect(0, 0, outW, outH);
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, outW, outH);
          cv.toBlob(async (pngBlob) => {
            if (!pngBlob) return;
            if (copyToClipboard && typeof navigator !== 'undefined' && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
              try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
                showToast(`${tr('copiedOk')} (${outW}×${outH})`);
                return;
              } catch {}
            }
            const stem = (baseName || 'vector').replace(/\.[^.]+$/, '');
            triggerBlobDownload(pngBlob, `${stem}-${scaleMul}x.png`);
            showToast(`${tr('savedPng')} (${outW}×${outH})`);
          }, 'image/png');
        } catch {
          showToast(tr('loadError'));
        }
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }

  function mountSvgStage({ svgMarkup, rawSource, state, toolsEl, stageEl, setMetaPills }) {
    let viewMode = 'canvas';
    let backdrop = 'checker-light';
    let scale = 1;
    let panX = 0;
    let panY = 0;
    let natW = 800;
    let natH = 600;
    let viewBoxStr = '';
    let userTransformed = false;

    toolsEl.replaceChildren();
    stageEl.replaceChildren();

    const svgEl = mountSafeSvgDom(document, svgMarkup);
    if (!svgEl) {
      stageEl.replaceChildren(el('div', 'wb-empty', state.kind === 'mermaid' ? tr('waitingMermaid') : tr('emptyData')));
      return () => {};
    }

    const dims = readSvgDimensionsFromElement(svgEl);
    natW = dims.width;
    natH = dims.height;
    viewBoxStr = dims.viewBox;
    svgEl.style.width = `${natW}px`;
    svgEl.style.height = `${natH}px`;

    const viewport = el('div', 'wb-panzoom-viewport wb-svg-viewport');
    viewport.setAttribute('data-backdrop', backdrop);
    const layer = el('div', 'wb-panzoom-layer');
    const artboard = el('div', 'wb-svg-artboard');
    artboard.style.width = `${natW}px`;
    artboard.style.height = `${natH}px`;
    artboard.setAttribute('data-backdrop', backdrop);
    artboard.appendChild(svgEl);
    layer.appendChild(artboard);
    viewport.appendChild(layer);

    const sourcePane = el('pre', 'wb-source-pane');
    sourcePane.style.borderLeft = '0';
    sourcePane.hidden = true;
    sourcePane.textContent = rawSource || svgMarkup || '';

    const hud = el('div', 'wb-float-hud');
    viewport.appendChild(hud);
    stageEl.append(viewport, sourcePane);

    const zoomReadoutHud = el('span', 'wb-mono-readout', '100%');
    const applyTransform = () => {
      layer.style.transform = `translate3d(${panX.toFixed(2)}px, ${panY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      zoomReadoutHud.textContent = `${Math.round(scale * 100)}%`;
    };

    const fitToViewport = () => {
      const vw = viewport.clientWidth || 640;
      const vh = viewport.clientHeight || 420;
      if (natW <= 0 || natH <= 0) return;
      const fitS = Math.min((vw - 44) / natW, (vh - 44) / natH, 4);
      scale = Math.max(0.1, Math.min(16, Number.isFinite(fitS) && fitS > 0 ? fitS : 1));
      panX = (vw - natW * scale) * 0.5;
      panY = (vh - natH * scale) * 0.5;
      userTransformed = false;
      applyTransform();
    };

    const setZoomOneToOne = () => {
      const vw = viewport.clientWidth || 640;
      const vh = viewport.clientHeight || 420;
      scale = 1;
      panX = (vw - natW) * 0.5;
      panY = (vh - natH) * 0.5;
      userTransformed = true;
      applyTransform();
    };

    const zoomAroundPoint = (nextScaleRaw, cx, cy) => {
      const nextS = Math.max(0.1, Math.min(16, nextScaleRaw));
      const ratio = nextS / scale;
      panX = cx - (cx - panX) * ratio;
      panY = cy - (cy - panY) * ratio;
      scale = nextS;
      userTransformed = true;
      applyTransform();
    };

    const hudDotBtns = [];
    const setBackdrop = (nextBg) => {
      backdrop = nextBg === 'checker' ? 'checker-light' : nextBg;
      viewport.setAttribute('data-backdrop', backdrop);
      artboard.setAttribute('data-backdrop', backdrop);
      for (const d of hudDotBtns) d.setAttribute('data-active', d.getAttribute('data-hud-bg') === backdrop ? '1' : '0');
    };

    // 1. Minimalist single-row topbar: [Canvas | Source] + [Annotate (canvas only)] + [Copy/Export v]
    const modeSeg = el('div', 'wb-seg');
    const bCanvas = el('button', 'wb-seg-btn', tr('viewCanvas'));
    const bSrc = el('button', 'wb-seg-btn', tr('viewSource'));
    bCanvas.type = bSrc.type = 'button';
    bCanvas.setAttribute('data-active', '1');
    bSrc.setAttribute('data-active', '0');

    const btnAnnotate = el('button', 'wb-btn wb-icon-btn');
    btnAnnotate.type = 'button';
    btnAnnotate.title = tr('annotateBtn');
    btnAnnotate.setAttribute('aria-label', tr('annotateBtn'));
    btnAnnotate.setAttribute('data-testid', 'wb-annotate-btn');
    btnAnnotate.appendChild(mkSvgIcon(['M12 3v3', 'M12 18v3', 'M3 12h3', 'M18 12h3', 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z']));
    btnAnnotate.onclick = () => onStartCapture?.();

    const setMode = (m) => {
      viewMode = m || (viewMode === 'canvas' ? 'source' : 'canvas');
      const showCanvas = viewMode === 'canvas';
      viewport.hidden = !showCanvas;
      sourcePane.hidden = showCanvas;
      btnAnnotate.hidden = !showCanvas;
      bCanvas.setAttribute('data-active', showCanvas ? '1' : '0');
      bSrc.setAttribute('data-active', showCanvas ? '0' : '1');
      onStateChange?.({ canAnnotate: showCanvas, mode: viewMode });
    };
    bCanvas.onclick = () => setMode('canvas');
    bSrc.onclick = () => setMode('source');
    modeSeg.append(bCanvas, bSrc);

    const dropWrap = el('div', 'wb-drop-wrap');
    const dropBtn = el('button', 'wb-btn', `${tr('exportMenu')} ▾`);
    dropBtn.type = 'button';
    const dropMenu = el('div', 'wb-drop-menu');
    dropMenu.hidden = true;
    const addDrop = (label, fn) => {
      const it = el('button', 'wb-drop-item', label);
      it.type = 'button';
      it.onclick = () => { dropMenu.hidden = true; fn(); };
      dropMenu.appendChild(it);
    };
    addDrop(tr('copySvg'), () => void copyPlainText(rawSource || svgMarkup));
    addDrop(tr('exportAlpha'), () => exportArtboardPng({ svgMarkup, scaleMul: 2, backdropMode: backdrop, withBackdrop: false, baseName: state.name || 'diagram', copyToClipboard: false }));
    addDrop(`2x PNG (${tr('exportWithBg')})`, () => exportArtboardPng({ svgMarkup, scaleMul: 2, backdropMode: backdrop, withBackdrop: true, baseName: state.name || 'diagram', copyToClipboard: false }));
    addDrop(tr('copyPng'), () => exportArtboardPng({ svgMarkup, scaleMul: 2, backdropMode: backdrop, withBackdrop: false, baseName: state.name || 'diagram', copyToClipboard: true }));
    dropBtn.onclick = (ev) => { ev?.stopPropagation?.(); dropMenu.hidden = !dropMenu.hidden; };
    dropWrap.append(dropBtn, dropMenu);

    toolsEl.append(modeSeg, btnAnnotate, dropWrap);

    // 2. Centered bottom translucent HUD ONLY (zero topbar duplication, 4 distinct backdrop dots)
    const dotGroup = el('div', 'wb-hud-group');
    for (const [dotId, dotTitleKey] of [
      ['checker-light', 'bgCheckerLight'],
      ['checker-dark', 'bgCheckerDark'],
      ['light', 'bgLight'],
      ['dark', 'bgDark'],
    ]) {
      const dot = el('button', 'wb-hud-dot');
      dot.type = 'button';
      dot.title = tr(dotTitleKey);
      dot.setAttribute('data-hud-bg', dotId);
      dot.setAttribute('data-active', dotId === backdrop ? '1' : '0');
      dot.onclick = () => setBackdrop(dotId);
      hudDotBtns.push(dot);
      dotGroup.appendChild(dot);
    }

    const hudZoom = el('div', 'wb-hud-group');
    const hOut = el('button', 'wb-hud-btn', '−');
    const hIn = el('button', 'wb-hud-btn', '+');
    const hFit = el('button', 'wb-hud-btn', tr('fitWin'));
    const h100 = el('button', 'wb-hud-btn', tr('zoom100'));
    hOut.type = hIn.type = hFit.type = h100.type = 'button';
    hOut.onclick = () => zoomAroundPoint(scale / 1.25, (viewport.clientWidth || 400) * 0.5, (viewport.clientHeight || 300) * 0.5);
    hIn.onclick = () => zoomAroundPoint(scale * 1.25, (viewport.clientWidth || 400) * 0.5, (viewport.clientHeight || 300) * 0.5);
    hFit.onclick = fitToViewport;
    h100.onclick = setZoomOneToOne;
    hudZoom.append(hOut, zoomReadoutHud, hIn, hFit, h100);

    const metaLabel = `${natW}×${natH}` + (state.meta?.size ? ` · ${formatBytes(state.meta.size)}` : '');
    hud.append(dotGroup, hudZoom, el('span', 'wb-hud-meta', metaLabel));
    setMetaPills([`${natW}×${natH}`, state.meta?.size ? formatBytes(state.meta.size) : '']);

    const onWheel = (ev) => {
      ev.preventDefault();
      const rect = viewport.getBoundingClientRect ? viewport.getBoundingClientRect() : { left: 0, top: 0 };
      zoomAroundPoint(scale * (ev.deltaY < 0 ? 1.14 : 1 / 1.14), ev.clientX - rect.left, ev.clientY - rect.top);
    };
    let dragging = false, lastX = 0, lastY = 0;
    const onDown = (ev) => {
      if (ev.button !== 0 && ev.button !== 1) return;
      if (hud.contains?.(ev.target)) return;
      dragging = true; lastX = ev.clientX; lastY = ev.clientY; userTransformed = true;
      viewport.setPointerCapture?.(ev.pointerId);
    };
    const onMove = (ev) => {
      if (!dragging) return;
      panX += ev.clientX - lastX; panY += ev.clientY - lastY; lastX = ev.clientX; lastY = ev.clientY;
      applyTransform();
    };
    const onUp = (ev) => {
      if (!dragging) return;
      dragging = false; viewport.releasePointerCapture?.(ev.pointerId);
    };
    const onDocClick = (ev) => { if (!dropMenu.hidden && !dropWrap.contains?.(ev?.target)) dropMenu.hidden = true; };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    viewport.addEventListener('pointerdown', onDown);
    viewport.addEventListener('pointermove', onMove);
    viewport.addEventListener('pointerup', onUp);
    viewport.addEventListener('pointercancel', onUp);
    document.addEventListener?.('click', onDocClick);

    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(() => { if (!userTransformed && viewMode === 'canvas') fitToViewport(); });
      ro.observe(viewport);
    }
    requestAnimationFrame(fitToViewport);

    const cleanup = () => {
      viewport.removeEventListener('wheel', onWheel);
      viewport.removeEventListener('pointerdown', onDown);
      viewport.removeEventListener('pointermove', onMove);
      viewport.removeEventListener('pointerup', onUp);
      viewport.removeEventListener('pointercancel', onUp);
      document.removeEventListener?.('click', onDocClick);
      if (ro) { try { ro.disconnect(); } catch {} }
      if (typeof document !== 'undefined' && document.fullscreenElement === viewport) document.exitFullscreen?.().catch?.(() => {});
    };
    cleanup.setMode = (next) => setMode(next);
    cleanup.getState = () => ({ mode: viewMode, canAnnotate: viewMode === 'canvas', rawText: rawSource || svgMarkup || '' });
    return cleanup;
  }

  return { mountSvgStage, exportArtboardPng };
}
