// Obsidian Prism — Omni Aux View Overlay, Frameless Header Toggle & Stacking Isolation (Ch2)
(function (root, factory) {
  'use strict';
  const api = factory();
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : {});
  G.__agPrismOmniAuxOverlay = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const AUX_PANE_ANCHOR_SEL = '[data-testid="aux-pane-split"], [data-side-panel-body], [data-side-panel-maximized]';
  const AUX_DUAL_SWITCH_EXTS = new Set(['md', 'mdx', 'json', 'jsonc', 'yaml', 'yml', 'png', 'jpg', 'jpeg', 'webp', 'gif']);
  const AUTO_DATA_EXTS = new Set(['json', 'jsonc', 'yaml', 'yml']);
  const ARTIFACT_OPT_IN_EXTS = new Set(['svg', 'json', 'jsonc', 'yaml', 'yml', 'png', 'jpg', 'jpeg', 'webp', 'gif']);
  const AUX_NON_FILE_SEL = '[data-testid="conversation-view"],[data-testid="subagent-tab-conversation"],[data-testid="side-question-panel"],[data-testid="autoscroll-viewport"],[data-testid="agent-response"],[data-testid="user-message"],[data-testid="overview-panel"],[data-testid="overview-panel-host"],aside,.agy-home,.ag-omni-menu,.xterm';
  const ARTIFACT_SHELL_SEL = '[data-testid="artifact-view"], [data-testid="commentable-content"]';
  const AUX_SUB_REF_IGNORE_SEL =
    'a, button, .ag-omni-pill, .inline-pill, [data-testid="entity-pill"], [data-testid="artifact-card"], [data-testid="bubble-artifact-card"], [data-testid="artifact-row"], [data-testid="user-message-document-chip"], [data-testid="commentable-content"], .markdown-body';
  const ALLOWED_AUX_TAB_TYPES = new Set(['fileView', 'artifactView', 'virtualFileView']);

  function readAuxFiberTabType(startEl) {
    let cur = startEl;
    for (let depth = 0; cur && depth < 6; cur = cur.parentElement, depth++) {
      let fk = '';
      try {
        const keys = Object.keys(cur);
        for (let i = 0; i < keys.length; i++) {
          if (keys[i].startsWith('__reactFiber$') || keys[i].startsWith('__reactInternalInstance$')) { fk = keys[i]; break; }
        }
      } catch (_) {}
      if (!fk) continue;
      let fib = cur[fk];
      for (let hops = 0; fib && hops < 16; fib = fib.return, hops++) {
        const mp = fib.memoizedProps;
        const tabType = mp?.tab?.content?.type || mp?.content?.type;
        if (typeof tabType === 'string' && tabType) return tabType;
      }
    }
    return '';
  }

  function isAllowedAuxFiberTab(startEl) {
    const tabType = readAuxFiberTabType(startEl);
    return !tabType || ALLOWED_AUX_TAB_TYPES.has(tabType);
  }

  function createOmniAuxOverlay(ctx) {
    const {
      W, D, isEnabled, isDestroyed, getServerMeta, isRemote, getStrings, markNoTranslate, getAuxPortal,
      ensureServerMeta, openFile, buildViewerUrl, detectPreviewKind, pushWorkbenchSyncToIframe,
      mountedAuxSwitches, auxSwitchByHost, auxSwitchByView, callOmniRpc, firstAttr, parseByteSize,
      readFiberFileHint, readFiberSizeHint, findClosest, matchesShallowHostError,
      parseFileUriToPath, getFileExt, AUTO_PREVIEW_MAX_BYTES, AUX_SWITCHABLE_EXTS, AUTO_PREVIEW_EXTS, AUX_FILE_VIEW_SELECTOR,
    } = ctx;

    let auxResizeObserver = null;
    let composerObserver = null;
    let auxLayoutRaf = null;
    let auxTransitionRaf = null;
    let auxTransitionFrames = 0;
    let auxScrollTimer = null;

    function extractAuxFileRef(viewEl) {
      if (!viewEl) return '';
      const directAttr = firstAttr(viewEl, ['data-omni-aux-file', 'data-active-file-uri', 'data-file-uri', 'data-uri', 'data-file-path']);
      if (directAttr) return directAttr;
      const activeNode = viewEl.querySelector?.('[data-active-file-uri]');
      const activeAttr = firstAttr(activeNode, ['data-active-file-uri']);
      if (activeAttr) return activeAttr;
      const fromSelf = readFiberFileHint(viewEl, 20);
      if (fromSelf) return fromSelf;
      if (viewEl.firstElementChild) {
        const fromChild = readFiberFileHint(viewEl.firstElementChild, 10);
        if (fromChild) return fromChild;
      }
      if (viewEl.parentElement && viewEl.parentElement !== D?.body && viewEl.parentElement !== D?.documentElement) {
        const fromParent = readFiberFileHint(viewEl.parentElement, 20);
        if (fromParent) return fromParent;
      }
      const subNodes = viewEl.querySelectorAll?.('[data-file-uri], [data-uri]') || [];
      for (let i = 0; i < subNodes.length; i++) {
        const node = subNodes[i];
        if (!node || findClosest(node, AUX_SUB_REF_IGNORE_SEL)) continue;
        const subAttr = firstAttr(node, ['data-file-uri', 'data-uri']);
        if (subAttr) return subAttr;
      }
      return '';
    }

    function readSyncFileSizeHint(viewEl, hostEl) {
      for (const el of [viewEl, hostEl]) {
        const attrVal = parseByteSize(el?.getAttribute?.('data-omni-file-size'));
        if (attrVal !== null) return attrVal;
      }
      for (const el of [hostEl, viewEl, hostEl?.firstElementChild, viewEl?.firstElementChild, hostEl?.parentElement]) {
        if (!el || el === D?.body || el === D?.documentElement) continue;
        const fz = readFiberSizeHint(el, 20);
        if (fz !== null) return fz;
      }
      return null;
    }

    function isRecStale(rec, opGen) {
      return !isEnabled() || isDestroyed() || !rec.hostEl?.isConnected || !mountedAuxSwitches.has(rec) || (opGen !== undefined && rec.gen !== opGen);
    }

    async function resolveAutoPreviewFileSize(rec, opGen) {
      if (isRemote()) return null;
      const syncSize = readSyncFileSizeHint(rec.viewEl, rec.hostEl);
      if (syncSize !== null) return syncSize;
      const hasRpc = Boolean(W?.__agPrismOmniBridge?.call || typeof W?.__agPrismOmniCall === 'function');
      if (hasRpc) {
        const res = await callOmniRpc('resolvePath', { rawPath: rec.filePath }, 1500);
        if (isRecStale(rec, opGen)) return null;
        if (res?.ok && res.exists !== false && typeof res.size === 'number' && Number.isFinite(res.size) && res.size >= 0) return res.size;
      }
      const fetchFn = typeof W?.fetch === 'function' ? W.fetch.bind(W) : (typeof fetch === 'function' ? fetch : null);
      if (fetchFn && getServerMeta()?.baseUrl && getServerMeta()?.token) {
        try {
          const url = `${getServerMeta().baseUrl}/meta?token=${encodeURIComponent(getServerMeta().token)}&path=${encodeURIComponent(rec.filePath)}&headBytes=1`;
          const resp = await fetchFn(url);
          if (isRecStale(rec, opGen)) return null;
          if (resp?.ok) {
            const data = await resp.json();
            if (isRecStale(rec, opGen)) return null;
            if (data && typeof data.size === 'number' && Number.isFinite(data.size) && data.size >= 0) return data.size;
          }
        } catch (_) {}
      }
      return null;
    }

    function isValidAuxShell(shell) {
      if (!shell || shell === D?.body || shell === D?.documentElement) return false;
      const shellTid = String(shell.getAttribute?.('data-testid') || '');
      if (shellTid.includes('split') || shellTid === 'overview-panel-host' || shellTid === 'conversation-view' || shellTid === 'subagent-tab-conversation' || shellTid === 'side-question-panel') return false;
      if (findClosest(shell, AUX_NON_FILE_SEL)) return false;
      if (shell.querySelector?.(AUX_NON_FILE_SEL)) return false;
      return isAllowedAuxFiberTab(shell);
    }

    function resolveAuxMountHost(viewEl) {
      const tid = String(viewEl.getAttribute?.('data-testid') || '');
      if (viewEl.classList?.contains?.('relative') && viewEl.classList?.contains?.('h-full') && isValidAuxShell(viewEl)) return viewEl;
      const isChildLeaf =
        tid === 'binary-file-no-preview' || tid === 'artifact-pdf-no-preview' ||
        viewEl.hasAttribute?.('data-omni-aux-error') || viewEl.hasAttribute?.('data-omni-aux-file') ||
        matchesShallowHostError(viewEl);
      if (isChildLeaf && viewEl.parentElement) {
        const shell = findClosest(viewEl.parentElement, '.relative.h-full.w-full');
        if (isValidAuxShell(shell)) return shell;
        const parent = viewEl.parentElement;
        const ptid = String(parent.getAttribute?.('data-testid') || '');
        if (parent !== D.body && parent !== D.documentElement && !ptid.includes('split') && ptid !== 'conversation-view' && parent.children?.length === 1) {
          return parent;
        }
      }
      return viewEl;
    }

    function isArtifactShell(shell) {
      if (!shell) return false;
      if (findClosest(shell, ARTIFACT_SHELL_SEL) || shell.querySelector?.(ARTIFACT_SHELL_SEL)) return true;
      return readAuxFiberTabType(shell) === 'artifactView';
    }

    function isAutoPreviewFilePath(filePath, isArt) {
      if (isArt) return false;
      const ext = getFileExt(filePath);
      return Boolean(ext && (AUTO_PREVIEW_EXTS.has(ext) || AUTO_DATA_EXTS.has(ext)));
    }

    function isNodeAncestorOf(ancestor, node) {
      let cur = node?.parentElement;
      while (cur) { if (cur === ancestor) return true; cur = cur.parentElement; }
      return false;
    }

    function hasMountedAuxAncestor(el) {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        if (auxSwitchByHost.has(cur) || auxSwitchByView.has(cur)) return true;
        cur = cur.parentElement;
      }
      return false;
    }

    function createToggleSvg() {
      if (!D || typeof D.createElementNS !== 'function') return D?.createElement?.('span');
      const svg = D.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '18');
      svg.setAttribute('height', '18');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.8');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');
      const r = D.createElementNS(SVG_NS, 'rect');
      r.setAttribute('x', '3'); r.setAttribute('y', '4'); r.setAttribute('width', '18'); r.setAttribute('height', '16'); r.setAttribute('rx', '2.5');
      const l = D.createElementNS(SVG_NS, 'path');
      l.setAttribute('d', 'M3 9h18M9 9v11');
      svg.append(r, l);
      return svg;
    }

    function findHeaderOverflowAnchor(rec) {
      if (!D || !rec) return null;
      const tabContainer = findClosest(rec.hostEl, '.h-full.w-full') || rec.hostEl;
      const localMore = tabContainer?.querySelector?.('[data-testid="more-actions-overflow"]');
      if (localMore) return localMore;
      const sideRoot = findClosest(rec.hostEl, '[data-side-panel-maximized], [data-testid="aux-pane-split"]') || D;
      const stripMore = sideRoot.querySelector?.('[data-side-panel-strip] [data-testid="more-actions-overflow"]') ||
        D.querySelector?.('[data-side-panel-strip] [data-testid="more-actions-overflow"]');
      if (stripMore) return stripMore;
      const stripMax = D.querySelector?.('[data-side-panel-strip] [data-testid="toggle-maximize-pane"]');
      if (stripMax) return stripMax;
      const anyMore = D.querySelector?.('[data-side-panel-body] [data-testid="more-actions-overflow"]');
      return anyMore || null;
    }

    function mountOrSyncHeaderToggle(rec) {
      if (!D || !rec) return;
      const anchor = findHeaderOverflowAnchor(rec);
      const targetParent = anchor?.parentNode || null;
      if (!targetParent) return;
      if (!rec.toggleBtn) {
        const btn = markNoTranslate(D.createElement('button'));
        btn.type = 'button';
        btn.className = 'ag-omni-hdr-toggle';
        btn.setAttribute('data-testid', 'ag-omni-aux-toggle');
        btn.setAttribute('data-ag-prism-omni-owned', '1');
        btn.setAttribute('data-ag-owned', '1');
        btn.appendChild(createToggleSvg());
        btn.addEventListener('click', (e) => {
          e?.preventDefault?.(); e?.stopPropagation?.();
          void rec.switchMode?.(rec.activeMode !== 'workbench');
        });
        rec.toggleBtn = btn;
      }
      if (rec.toggleBtn.parentNode !== targetParent || rec.toggleBtn.nextSibling !== anchor) {
        try { targetParent.insertBefore(rec.toggleBtn, anchor); } catch (_) {}
      }
    }

    function readFloatingComposerRect() {
      if (!D) return null;
      const host = D.querySelector?.('[data-testid="aux-pane-floating-composer-host"]');
      if (!host) return null;
      const presence = host.querySelector?.('[data-testid="aux-pane-floating-composer-presence"]');
      if (presence && presence.getAttribute?.('data-visible') === 'false') return null;
      const nodes = new Set();
      const base = (presence && presence.firstElementChild) || host.firstElementChild || host;
      if (base) nodes.add(base);
      host.querySelectorAll?.('[role="listbox"], [role="menu"]')?.forEach?.((el) => { if (el) nodes.add(el); });
      let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
      for (const el of nodes) {
        const r = el?.getBoundingClientRect?.();
        if (!r || r.width <= 0 || r.height <= 0) continue;
        if (r.left < minL) minL = r.left;
        if (r.top < minT) minT = r.top;
        if (r.right > maxR) maxR = r.right;
        if (r.bottom > maxB) maxB = r.bottom;
      }
      if (!Number.isFinite(minL) || maxR <= minL || maxB <= minT) return null;
      return { left: minL, top: minT, right: maxR, bottom: maxB, width: maxR - minL, height: maxB - minT };
    }

    function computeFloatingComposerInset(hostRect, cr) {
      if (!cr || !hostRect || !(hostRect.width > 0) || !(hostRect.height > 0)) return 0;
      const overlapX = Math.min(hostRect.right, cr.right) - Math.max(hostRect.left, cr.left);
      const overlapY = Math.min(hostRect.bottom, cr.bottom) - Math.max(hostRect.top, cr.top);
      if (overlapX <= 0 || overlapY <= 0) return 0;
      return Math.max(0, Math.round(hostRect.bottom - cr.top));
    }

    function applyFloatingComposerInset(rec, hostRect, cr) {
      if (!rec) return;
      const inset = computeFloatingComposerInset(hostRect, cr);
      if (rec.floatingComposerInset !== inset) {
        rec.floatingComposerInset = inset;
        if (rec.iframe?.contentWindow && rec.activeMode === 'workbench') {
          pushWorkbenchSyncToIframe(rec.iframe, { filePath: rec.filePath, floatingComposerInset: inset });
        }
      }
    }

    function syncAllAuxLayerRects() {
      auxLayoutRaf = null;
      if (!mountedAuxSwitches.size) return;
      const list = Array.from(mountedAuxSwitches);
      const rects = new Array(list.length);
      const scopedParents = new Array(list.length);
      const portalRects = new Map();
      let hasVisible = false;
      // Read phase FIRST: host rects, unique scoped portal rects, and floating composer bounds before ANY style write
      for (let i = 0; i < list.length; i++) {
        const h = list[i].hostEl;
        const r = h && h.isConnected && typeof h.getBoundingClientRect === 'function' ? h.getBoundingClientRect() : null;
        rects[i] = r;
        if (r && r.width > 0 && r.height > 0) {
          hasVisible = true;
          const layer = list[i].layer;
          const parentEl = layer?.parentElement;
          const isScoped = parentEl?.getAttribute?.('data-ag-prism-aux-portal') === '1';
          scopedParents[i] = isScoped ? parentEl : null;
          if (isScoped && !portalRects.has(parentEl)) {
            portalRects.set(parentEl, typeof parentEl.getBoundingClientRect === 'function' ? parentEl.getBoundingClientRect() : null);
          }
        }
      }
      const composerCutoutRect = hasVisible ? readFloatingComposerRect() : null;
      // Write phase SECOND: apply all layer styles cleanly with zero interleaved reads
      for (let i = 0; i < list.length; i++) {
        const rec = list[i];
        const layer = rec.layer;
        if (!layer || !layer.style) continue;
        const r = rects[i];
        if (!r || !(r.width > 0) || !(r.height > 0)) {
          layer.style.display = 'none';
        } else {
          const scopedParent = scopedParents[i];
          const pr = scopedParent ? portalRects.get(scopedParent) : null;
          layer.style.position = scopedParent ? 'absolute' : 'fixed';
          layer.style.display = 'flex';
          layer.style.left = `${Math.round(r.left - (pr ? pr.left : 0))}px`;
          layer.style.top = `${Math.round(r.top - (pr ? pr.top : 0))}px`;
          layer.style.width = `${Math.round(r.width)}px`;
          layer.style.height = `${Math.round(r.height)}px`;
          applyFloatingComposerInset(rec, r, composerCutoutRect);
        }
      }
    }

    function cancelAuxLayoutSync() {
      if (auxScrollTimer) { clearTimeout(auxScrollTimer); auxScrollTimer = null; }
      if (auxLayoutRaf !== null) { try { W?.cancelAnimationFrame?.(auxLayoutRaf); } catch (_) {} auxLayoutRaf = null; }
      if (auxTransitionRaf !== null) { try { W?.cancelAnimationFrame?.(auxTransitionRaf); } catch (_) {} auxTransitionRaf = null; auxTransitionFrames = 0; }
    }

    function trackSplitTransitionRaf() {
      if (!mountedAuxSwitches.size || typeof W?.requestAnimationFrame !== 'function') return;
      if (auxTransitionRaf !== null) return;
      auxTransitionFrames = 0;
      const step = () => {
        auxTransitionRaf = null;
        if (!mountedAuxSwitches.size) return;
        syncAllAuxLayerRects();
        const active = Boolean(D?.querySelector?.('[data-split-transition]:not([data-split-transition="false"])'));
        if (active && ++auxTransitionFrames < 60) auxTransitionRaf = W.requestAnimationFrame(step);
      };
      auxTransitionRaf = W.requestAnimationFrame(step);
    }

    function scheduleAuxLayoutSync(throttled = false, trackTransition = false) {
      if (!mountedAuxSwitches.size) return;
      if (trackTransition) { trackSplitTransitionRaf(); return; }
      if (throttled) {
        if (auxScrollTimer) return;
        auxScrollTimer = setTimeout(() => { auxScrollTimer = null; scheduleAuxLayoutSync(false); }, 48);
        return;
      }
      if (auxLayoutRaf !== null) return;
      if (typeof W?.requestAnimationFrame === 'function') auxLayoutRaf = W.requestAnimationFrame(syncAllAuxLayerRects);
      else syncAllAuxLayerRects();
    }

    function ensureAuxResizeObserver() {
      if (!auxResizeObserver && typeof W?.ResizeObserver === 'function') {
        try { auxResizeObserver = new W.ResizeObserver(() => scheduleAuxLayoutSync(false)); } catch (_) {}
      }
      if (!composerObserver && typeof W?.MutationObserver === 'function' && D) {
        const host = D.querySelector?.('[data-testid="aux-pane-floating-composer-host"]');
        if (host) {
          try {
            composerObserver = new W.MutationObserver(() => scheduleAuxLayoutSync(false));
            composerObserver.observe(host, { attributes: true, childList: true, subtree: true });
            auxResizeObserver?.observe?.(host);
          } catch (_) {}
        }
      }
      return auxResizeObserver;
    }

    function syncAuxBarUi(rec, strings) {
      if (!rec) return;
      const s = strings || getStrings();
      mountOrSyncHeaderToggle(rec);
      if (rec.toggleBtn) {
        const isWb = rec.activeMode === 'workbench';
        rec.toggleBtn.setAttribute('data-active', isWb ? '1' : '0');
        rec.toggleBtn.setAttribute('aria-pressed', isWb ? 'true' : 'false');
        const label = isWb ? s.omniViewRaw : s.omniViewWorkbench;
        rec.toggleBtn.title = rec.sizeBlocked ? `${label} · ${s.omniLargeAutoPreviewSkipped}` : label;
        rec.toggleBtn.setAttribute('aria-label', rec.toggleBtn.title);
      }
      if (rec.layer) {
        if (rec.activeMode === 'workbench') rec.layer.setAttribute('data-active-mode', 'workbench');
        else rec.layer.removeAttribute('data-active-mode');
      }
    }

    function isDualSwitchFilePath(filePath, isArt) {
      const ext = getFileExt(filePath);
      if (!ext) return false;
      if (isArt) return ARTIFACT_OPT_IN_EXTS.has(ext);
      return Boolean(AUTO_PREVIEW_EXTS.has(ext) || AUX_DUAL_SWITCH_EXTS.has(ext));
    }

    function isAutoPreviewAuxShell(shell) {
      if (!isValidAuxShell(shell)) return false;
      if (!findClosest(shell, AUX_PANE_ANCHOR_SEL)) return false;
      if (findClosest(shell, '[data-testid="csv-file-viewer"], video')) return false;
      if (shell.querySelector?.('[data-testid="csv-file-viewer"], video')) return false;
      const rawRef = extractAuxFileRef(shell);
      if (!rawRef) return false;
      return isDualSwitchFilePath(parseFileUriToPath(rawRef).filePath, isArtifactShell(shell));
    }

    function unmountSingleAuxSwitch(rec) {
      if (!rec) return;
      rec.gen += 1;
      try { auxResizeObserver?.unobserve?.(rec.hostEl); } catch (_) {}
      try { rec.toggleBtn?.remove?.(); } catch (_) {}
      try { rec.layer?.remove?.(); } catch (_) {}
      auxSwitchByHost.delete(rec.hostEl);
      auxSwitchByView.delete(rec.viewEl);
      rec.toggleBtn = null;
      mountedAuxSwitches.delete(rec);
      if (!mountedAuxSwitches.size) {
        cancelAuxLayoutSync();
        if (auxResizeObserver) { try { auxResizeObserver.disconnect(); } catch (_) {} auxResizeObserver = null; }
        if (composerObserver) { try { composerObserver.disconnect(); } catch (_) {} composerObserver = null; }
      }
    }

    function hasHostUnsupportedState(viewEl, hostEl) {
      const root = hostEl || viewEl;
      if (!root) return false;
      const tid = String(viewEl?.getAttribute?.('data-testid') || '');
      if (
        viewEl?.isConnected &&
        (tid === 'binary-file-no-preview' || tid === 'artifact-pdf-no-preview' ||
          viewEl.hasAttribute?.('data-omni-aux-error') || viewEl.hasAttribute?.('data-omni-aux-file'))
      ) return true;
      if (root.querySelector?.(AUX_FILE_VIEW_SELECTOR)) return true;
      return matchesShallowHostError(root);
    }

    async function maybeAutoActivateAux(rec) {
      if (isRemote()) return;
      const opGen = rec.gen;
      if (hasHostUnsupportedState(rec.viewEl, rec.hostEl)) {
        if (rec.activeMode === 'workbench' && rec.iframe && getServerMeta()?.baseUrl && getServerMeta()?.token) {
          const nextSrc = buildViewerUrl(getServerMeta(), { filePath: rec.filePath, kind: detectPreviewKind(rec.filePath), embed: 'aux' });
          if (rec.iframe.src !== nextSrc) { rec.iframe.removeAttribute('data-wb-ready'); rec.iframe.src = nextSrc; }
          pushWorkbenchSyncToIframe(rec.iframe, { filePath: rec.filePath, floatingComposerInset: rec.floatingComposerInset || 0 });
        } else {
          await rec.switchMode(true, { auto: true, gen: opGen });
        }
        return;
      }
      if (!isAutoPreviewFilePath(rec.filePath, rec.isArtifact)) {
        if (rec.activeMode === 'workbench') await rec.switchMode(false, { auto: true, gen: opGen });
        return;
      }
      let size = readSyncFileSizeHint(rec.viewEl, rec.hostEl);
      if (size === null) {
        size = await resolveAutoPreviewFileSize(rec, opGen);
        if (isRecStale(rec, opGen) || rec.userToggled) return;
      }
      rec.fileSize = size;
      if (size !== null && size > AUTO_PREVIEW_MAX_BYTES) {
        rec.sizeBlocked = true;
        if (rec.activeMode === 'workbench') await rec.switchMode(false, { auto: true, gen: opGen });
        else syncAuxBarUi(rec, getStrings());
        return;
      }
      rec.sizeBlocked = false;
      await rec.switchMode(true, { auto: true, gen: opGen });
    }

    function reconcileMountedAuxSwitches() {
      if (!mountedAuxSwitches.size) return;
      for (const rec of Array.from(mountedAuxSwitches)) {
        if (!rec.hostEl || !rec.hostEl.isConnected) { unmountSingleAuxSwitch(rec); continue; }
        const hostUnsupported = hasHostUnsupportedState(rec.viewEl, rec.hostEl);
        if (!hostUnsupported && rec.hostEl.querySelector?.('[data-testid="csv-file-viewer"], video')) {
          unmountSingleAuxSwitch(rec);
          continue;
        }
        mountOrSyncHeaderToggle(rec);
        const curPortal = getAuxPortal(rec.hostEl);
        if (curPortal && rec.layer && rec.layer.parentElement !== curPortal) {
          try { curPortal.appendChild(rec.layer); } catch (_) {}
        }
        const curRaw = extractAuxFileRef(rec.hostEl) || extractAuxFileRef(rec.viewEl);
        if (!curRaw) { if (!hostUnsupported) unmountSingleAuxSwitch(rec); continue; }
        const curPath = parseFileUriToPath(curRaw).filePath;
        const isArt = isArtifactShell(rec.hostEl);
        if ((curPath && curPath !== rec.filePath) || isArt !== rec.isArtifact) {
          const nextPath = curPath || rec.filePath;
          const nextExt = getFileExt(nextPath);
          const keepUnsupported = Boolean(nextExt && AUX_SWITCHABLE_EXTS.has(nextExt) && hostUnsupported);
          const keepDual = Boolean(nextExt && isDualSwitchFilePath(nextPath, isArt) && isAutoPreviewAuxShell(rec.hostEl));
          if (keepUnsupported || keepDual) {
            rec.filePath = nextPath;
            rec.isArtifact = isArt;
            rec.userToggled = false;
            rec.sizeBlocked = false;
            rec.fileSize = null;
            rec.gen += 1;
            syncAuxBarUi(rec, getStrings());
            void maybeAutoActivateAux(rec);
          } else {
            unmountSingleAuxSwitch(rec);
          }
        }
      }
      if (mountedAuxSwitches.size) syncAllAuxLayerRects();
    }

    function collectAuxCandidateViews(scopeEl) {
      const seen = new Set();
      const candidates = [];
      const pushUnique = (el) => { if (el && el.nodeType === 1 && !seen.has(el)) { seen.add(el); candidates.push(el); } };
      if (typeof scopeEl.matches === 'function' && scopeEl.matches(AUX_FILE_VIEW_SELECTOR)) pushUnique(scopeEl);
      for (const el of scopeEl.querySelectorAll(AUX_FILE_VIEW_SELECTOR)) pushUnique(el);

      const shellPool = new Set();
      if (scopeEl !== D.body && scopeEl !== D.documentElement) {
        const ancShell = findClosest(scopeEl, '.relative.h-full.w-full');
        if (isValidAuxShell(ancShell)) shellPool.add(ancShell);
      }
      for (const sh of scopeEl.querySelectorAll('.relative.h-full.w-full')) {
        if (isValidAuxShell(sh)) shellPool.add(sh);
      }
      const autoShells = [];
      for (const sh of shellPool) {
        if (sh.querySelector?.(AUX_FILE_VIEW_SELECTOR)) continue;
        if (matchesShallowHostError(sh)) pushUnique(sh);
        else if (isAutoPreviewAuxShell(sh)) autoShells.push(sh);
      }
      for (const sh of autoShells) {
        if (!autoShells.some((other) => other !== sh && isNodeAncestorOf(sh, other))) pushUnique(sh);
      }
      return candidates;
    }

    function decorateAuxUnsupportedViews(scopeEl) {
      if (isRemote()) {
        for (const rec of Array.from(mountedAuxSwitches)) unmountSingleAuxSwitch(rec);
        return;
      }
      if (!D || !scopeEl || typeof scopeEl.querySelectorAll !== 'function') return;
      reconcileMountedAuxSwitches();
      const candidates = collectAuxCandidateViews(scopeEl);
      for (const viewEl of candidates) {
        if (hasMountedAuxAncestor(viewEl) || findClosest(viewEl, AUX_NON_FILE_SEL) || !isAllowedAuxFiberTab(viewEl)) continue;
        const rawAttr = extractAuxFileRef(viewEl);
        if (!rawAttr) continue;
        const { filePath } = parseFileUriToPath(rawAttr);
        const ext = getFileExt(filePath);
        if (!ext || !AUX_SWITCHABLE_EXTS.has(ext)) continue;
        const hostEl = resolveAuxMountHost(viewEl);
        if (auxSwitchByHost.has(hostEl) || hasMountedAuxAncestor(hostEl)) continue;
        const portal = getAuxPortal(hostEl);
        if (!portal) continue;

        const isArt = isArtifactShell(hostEl);
        const isHostErr = hasHostUnsupportedState(viewEl, hostEl);
        const layer = markNoTranslate(D.createElement('div'));
        layer.className = 'ag-omni-aux-layer';
        layer.setAttribute('data-testid', 'ag-omni-aux-layer');
        layer.setAttribute('data-ag-prism-omni-owned', '1');
        if (filePath) layer.setAttribute('data-wb-path', filePath);
        if (layer.style) {
          layer.style.position = portal?.getAttribute?.('data-ag-prism-aux-portal') === '1' ? 'absolute' : 'fixed';
          layer.style.display = 'flex';
          layer.style.flexDirection = 'column';
          layer.style.pointerEvents = 'none';
          layer.style.overflow = 'hidden';
        }
        portal.appendChild(layer);

        const rec = {
          viewEl, hostEl, layer, toggleBtn: null, iframe: null,
          filePath, isArtifact: isArt, isHostError: isHostErr,
          activeMode: 'raw', userToggled: false, sizeBlocked: false, fileSize: null,
          floatingComposerInset: 0, annotatable: false, gen: 1,
        };
        const switchMode = async (toWorkbench, opts = {}) => {
          const isAuto = Boolean(opts.auto);
          const opGen = opts.gen ?? rec.gen;
          if (!isAuto) rec.userToggled = true;
          if (toWorkbench) {
            const meta = await ensureServerMeta();
            if (isRecStale(rec, opGen)) return;
            if (isAuto && rec.userToggled) return;
            if (!meta) { if (!isAuto) void openFile(rec.filePath, { mode: 'workbench' }); return; }
            rec.activeMode = 'workbench';
            rec.layer.setAttribute('data-active-mode', 'workbench');
            if (!rec.iframe) {
              const ifr = markNoTranslate(D.createElement('iframe'));
              ifr.className = 'ag-omni-aux-overlay';
              ifr.setAttribute('data-testid', 'ag-omni-aux-iframe');
              ifr.setAttribute('data-ag-prism-omni-owned', '1');
              ifr.setAttribute('referrerpolicy', 'no-referrer');
              ifr.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms');
              if (ifr.style) {
                ifr.style.backgroundColor = 'var(--ag-cs-tonal-0,var(--background,#0B0B0E))';
                ifr.style.opacity = '1';
                ifr.style.pointerEvents = 'auto';
              }
              ifr.addEventListener('load', () => {
                if (!mountedAuxSwitches.has(rec)) return;
                pushWorkbenchSyncToIframe(ifr, { filePath: rec.filePath, floatingComposerInset: rec.floatingComposerInset || 0 });
                if (!ifr.hasAttribute('data-wb-ready')) ifr.setAttribute('data-wb-ready', '1');
              });
              rec.iframe = ifr;
              rec.layer.appendChild(ifr);
            }
            const nextSrc = buildViewerUrl(meta, { filePath: rec.filePath, kind: detectPreviewKind(rec.filePath), embed: 'aux' });
            rec.iframe.hidden = false;
            if (rec.iframe.style) {
              rec.iframe.style.opacity = '1';
              rec.iframe.style.pointerEvents = 'auto';
              rec.iframe.style.backgroundColor = 'var(--ag-cs-tonal-0,var(--background,#0B0B0E))';
            }
            if (rec.iframe.src !== nextSrc) { rec.iframe.removeAttribute('data-wb-ready'); rec.iframe.src = nextSrc; }
            pushWorkbenchSyncToIframe(rec.iframe, { filePath: rec.filePath, floatingComposerInset: rec.floatingComposerInset || 0 });
            syncAuxBarUi(rec, getStrings());
            syncAllAuxLayerRects();
          } else {
            rec.activeMode = 'raw';
            rec.layer.removeAttribute('data-active-mode');
            rec.layer.removeAttribute('data-wb-annotatable');
            if (rec.iframe) {
              rec.iframe.hidden = true;
              if (rec.iframe.style) rec.iframe.style.pointerEvents = 'none';
            }
            syncAuxBarUi(rec, getStrings());
            syncAllAuxLayerRects();
          }
          try { (W?.__agPrismSideStage || globalThis.__agPrismSideStage)?.syncStageNow?.(); } catch (_) {}
        };
        rec.switchMode = switchMode;
        auxSwitchByHost.set(hostEl, rec);
        auxSwitchByView.set(viewEl, rec);
        mountedAuxSwitches.add(rec);
        syncAuxBarUi(rec, getStrings());
        try { ensureAuxResizeObserver()?.observe?.(hostEl); } catch (_) {}
        syncAllAuxLayerRects();
        void maybeAutoActivateAux(rec);
      }
    }

    function disconnectAuxObserver() {
      if (auxResizeObserver) { try { auxResizeObserver.disconnect(); } catch (_) {} auxResizeObserver = null; }
      if (composerObserver) { try { composerObserver.disconnect(); } catch (_) {} composerObserver = null; }
    }

    return { syncAllAuxLayerRects, cancelAuxLayoutSync, scheduleAuxLayoutSync, syncAuxBarUi, unmountSingleAuxSwitch, decorateAuxUnsupportedViews, disconnectAuxObserver };
  }
  return { createOmniAuxOverlay };
});
