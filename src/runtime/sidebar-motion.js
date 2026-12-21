// Animate stable conversation columns without resizing their text every frame.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.__agPrismSidebarMotion = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // @host-compat sidebarSplit, conversationView and autoscrollViewport contracts.
  const SPLIT = '[data-testid="sidebar-split"]', TOGGLE = '[data-testid="sidebar-toggle"]';
  const ATTR = 'data-ag-sidebar-motion';
  const SCOPE = '[' + ATTR + ']';
  const CSS = SCOPE + '>div,' + SCOPE + ' .agy-layout-vars{transition:none!important}' +
    SCOPE + '> :first-child,' + SCOPE + ' [class~="@container/titlebar"]{overflow:visible!important;visibility:visible!important}';
  const measure = nodes => nodes.map(node => node.getBoundingClientRect());

  function create(doc, win, getConfig = () => ({})) {
    let stopped = false, generation = 0, active = null, animations = [], sheet = null;
    function cancel() {
      generation++;
      for (const animation of animations) { try { animation.cancel(); } catch (_) {} }
      animations = [];
      active?.removeAttribute(ATTR); active = null;
    }
    function collect(split) {
      const [panel, sash, main] = split.children;
      const inner = panel?.firstElementChild, convs = main?.querySelectorAll('[data-testid="conversation-view"]');
      if (!inner || !sash || convs?.length !== 1 || !inner.animate) return null;
      const conv = convs[0], vp = conv.querySelector('[data-testid="autoscroll-viewport"]');
      const chat = vp?.firstElementChild, dock = conv.lastElementChild;
      const composer = dock?.firstElementChild;
      const header = main.querySelector('[data-testid="pane-titlebar-toolbar"]')?.parentElement;
      const aux = main.querySelector('[data-testid="aux-pane-split"]');
      if (!chat || !composer || !dock.contains?.(conv.querySelector('[data-testid="agent-input-box"]'))) return null;
      // Native layout handles narrow panes, overlays, multi-pane work and resizing.
      if (main.querySelector('#ag-prism-periodic-picker-root,[data-testid="overview-panel"]') ||
          aux?.lastElementChild?.style.width && !/^0(?:px)?$/.test(aux.lastElementChild.style.width)) return null;
      const rail = conv.firstElementChild;
      const title = header?.firstElementChild?.firstElementChild;
      if (!title) return null;
      const nodes = [inner, sash, chat, composer, title, header.lastElementChild];
      if (rail?.classList.contains('absolute')) nodes.push(rail);
      const rects = measure(nodes);
      const width = split.getBoundingClientRect().width - rects[0].width - rects[1].width;
      if (width < Math.max(rects[2].width, rects[3].width) + 32 || rects[2].width < 1) return null;
      return { nodes, rects };
    }
    function isMotionBlocked(cfg) {
      const rootEl = doc?.documentElement;
      if (cfg?.motionLevel === 'off') return true;
      if (rootEl?.getAttribute?.('data-ag-theme-id') === 'borealis' || rootEl?.getAttribute?.('data-ag-cs-motion') === 'off' || rootEl?.getAttribute?.('data-ag-cs-battery-saving') === '1') return true;
      if (typeof win?.__agPrismReducedMotion === 'function' && win.__agPrismReducedMotion(doc, win)) return true;
      return !cfg?.ignoreReducedMotion && Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    }
    function onClick(event) {
      if (stopped || doc.hidden) return;
      const button = event.target?.closest?.(TOGGLE);
      if (!button) { if (active) cancel(); return; }
      const cfg = getConfig();
      if (event.defaultPrevented || event.button > 0 || isMotionBlocked(cfg)) { cancel(); return; }
      const split = button.closest(SPLIT) || doc.querySelector(SPLIT);
      let state;
      try { state = collect(split); } catch (_) { cancel(); return; }
      if (!state) { cancel(); return; }
      // Capture current visual positions before cancelling an interrupted effect.
      cancel();
      if (!sheet) { sheet = doc.createElement('style'); sheet.textContent = CSS; (doc.head || doc.documentElement).appendChild(sheet); }
      active = split; split.setAttribute(ATTR, '1');
      const token = generation;
      const finish = () => { if (token === generation) cancel(); };
      // React's discrete-event commit runs before this second microtask, before paint.
      Promise.resolve().then(() => Promise.resolve()).then(() => {
        if (token !== generation || stopped || isMotionBlocked(getConfig())) { if (token === generation) cancel(); return; }
        if (!split.isConnected || state.nodes.some(node => !node.isConnected)) { cancel(); return; }
        try {
          const after = measure(state.nodes);
          const duration = cfg.motionLevel === 'subtle' ? 180 : 260;
          state.nodes.forEach((node, i) => {
            const dx = state.rects[i].left - after[i].left;
            if (Math.abs(dx) > 0.5) animations.push(node.animate([{ translate: dx + 'px 0' }, { translate: '0 0' }], {
              duration, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards',
            }));
          });
          Promise.all(animations.map(a => a.finished)).then(finish, finish);
        } catch (_) { finish(); }
      });
    }
    function onPointerDown(event) { if (active && event.target?.closest?.('[data-sash-handle]')) cancel(); }
    function onReducedMotionChange() { if (active && isMotionBlocked(getConfig())) cancel(); }
    const events = { click: onClick, pointerdown: onPointerDown, resize: cancel, visibilitychange: cancel, 'ag-prism-rm-change': onReducedMotionChange };
    for (const name in events) win?.addEventListener?.(name, events[name], true);
    return { destroy() {
      if (stopped) return;
      stopped = true; cancel(); sheet?.remove(); sheet = null;
      for (const name in events) win?.removeEventListener?.(name, events[name], true);
    } };
  }
  return { create };
});
