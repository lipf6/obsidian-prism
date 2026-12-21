// 输入框防自动抢焦点守卫（W11-U2）：仅放行显式点击/触摸与带修饰键快捷键，阻断程序化 .focus() / focusin 抢焦与发后回焦
(function (root, factory) {
  const api = factory(root);
  if (root) root.__agPrismStrictInputFocus = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__agPrismStrictInputFocus = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  // @host-compat host-selectors.cjs#HOST_INTERACTION_SELECTORS
  const CONTAINER_TIDS = new Set(['agent-input-box', 'composer-editor', 'composer-editor-input', 'subagent-tab-composer', 'composer-input', 'chat-input-box']);
  const CONTAINER_CLASSES = ['surface-composer-card', 'agy-composer', 'surface-composer'];
  const PANE_BOUNDARY_TIDS = new Set(['conversation-view', 'subagent-tab-content', 'side-question-panel', 'aux-pane-split']);
  const EXCLUDED_TIDS = new Set(['ag-prism-dock-host', 'conversation-list-sidebar', 'prism-prompt-enhancer-panel']);
  const EXCLUDED_IDS = new Set(['ag-cs-settings-sec', 'ag-prism-periodic-picker-root']);
  const SEND_TIDS = new Set(['input-send-button', 'send-button']), FOOTER_TIDS = new Set(['composer-footer', 'agent-input-footer', 'input-box-bottom-toolbar']);
  const SELECTION_ACTION_TIDS = new Set(['selection-quote-button', 'selection-btw-button']);
  const NON_TEXT_INPUTS = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'hidden', 'image', 'range', 'color']);
  const INTERACTIVE_ROLES = new Set(['button', 'menuitem', 'switch', 'slider', 'combobox', 'listbox', 'option']);
  const FOCUS_SHORTCUT_KEYS = new Set(['l', 'k', 'i', '/']), FOCUS_SHORTCUT_CODES = new Set(['KeyL', 'KeyK', 'KeyI', 'Slash']);
  const CAP_PASSIVE = Object.freeze({ capture: true, passive: true }), ACTIVE_BY_DOC = new WeakMap(), PROTO_PATCHES = new WeakMap();

  const isFn = (val) => typeof val === 'function', getTag = (el) => String(el?.tagName || '').toUpperCase();
  const getAttr = (el, key) => (el && isFn(el.getAttribute) ? el.getAttribute(key) : null);
  const getTid = (el) => String(getAttr(el, 'data-testid') || ''), getId = (el) => String(el?.id || getAttr(el, 'id') || '');
  const parentOf = (el) => (el && (el.parentElement || el.parentNode)) || null, normalizeEl = (node) => (node && node.nodeType === 3 ? parentOf(node) : node || null);
  const isEl = (node) => Boolean(node && (node.nodeType === 1 || (node.nodeType === undefined && typeof node.tagName === 'string')));
  const hasCls = (el, cls) => (el?.classList && isFn(el.classList.contains) ? el.classList.contains(cls) : typeof el?.className === 'string' && el.className.split(/\s+/).includes(cls));
  const containsNode = (root, target) => {
    if (!root || !target) return false;
    if (root === target) return true;
    if (isFn(root.contains)) { try { return Boolean(root.contains(target)); } catch {} }
    for (let cur = target, step = 0; cur && step < 32; step++) { if (cur === root) return true; cur = parentOf(cur); }
    return false;
  };
  const walkAncestors = (target, maxDepth, visitor) => {
    for (let cur = normalizeEl(target), step = 0; cur && step < maxDepth; step++) {
      const result = visitor(cur);
      if (result !== undefined) return result;
      const tag = getTag(cur);
      if (tag === 'BODY' || tag === 'HTML') break;
      cur = parentOf(cur);
    }
    return undefined;
  };
  const isExcludedNode = (el) => { const tid = getTid(el); return EXCLUDED_TIDS.has(tid) || tid.startsWith('prism-prompt-enhancer-') || EXCLUDED_IDS.has(getId(el)) || getAttr(el, 'data-ag-prism-pe-owned') === '1' || getAttr(el, 'role') === 'dialog' || hasCls(el, 'ag-prism-omni-pane') || hasCls(el, 'ag-prism-sidebar-popover'); };
  const hasExcludedAncestor = (el) => Boolean(walkAncestors(el, 24, (cur) => (isExcludedNode(cur) ? true : undefined)));
  const isEditableControl = (node) => {
    if (!isEl(node)) return false;
    const tag = getTag(node);
    if (tag === 'TEXTAREA') return !node.disabled && getAttr(node, 'disabled') === null;
    if (tag === 'INPUT') return !node.disabled && getAttr(node, 'disabled') === null && !NON_TEXT_INPUTS.has(String(node.type || getAttr(node, 'type') || 'text').trim().toLowerCase());
    if (node.isContentEditable === true) return true;
    const ce = getAttr(node, 'contenteditable');
    if (ce !== null) { const low = String(ce).trim().toLowerCase(); if (low === '' || low === 'true' || low === 'plaintext-only') return true; }
    return getAttr(node, 'role') === 'textbox' && getAttr(node, 'aria-disabled') !== 'true';
  };
  const isContainerNode = (node) => isEl(node) && (CONTAINER_TIDS.has(getTid(node)) || getId(node) === 'antigravity.agentSidePanelInputBox' || CONTAINER_CLASSES.some((cls) => hasCls(node, cls)));
  function findComposerContainer(el) {
    let found = null;
    for (let cur = normalizeEl(el), step = 0; cur && step < 24; step++) {
      if (isExcludedNode(cur)) return null;
      if (isContainerNode(cur)) found = cur;
      const tid = getTid(cur), tag = getTag(cur);
      if (tag === 'BODY' || tag === 'HTML' || PANE_BOUNDARY_TIDS.has(tid) || getAttr(cur, 'data-tiling-pane') !== null) break;
      cur = parentOf(cur);
    }
    return found;
  }
  function isComposerInputElement(el) {
    const node = normalizeEl(el);
    if (!isEl(node) || hasExcludedAncestor(node) || !isEditableControl(node)) return false;
    return Boolean(findComposerContainer(node)) || hasCls(node, 'ProseMirror') || getAttr(node, 'data-lexical-editor') === 'true';
  }
  function isComposerSendButton(target, container) {
    return Boolean(walkAncestors(target, 16, (cur) => {
      if (SEND_TIDS.has(getTid(cur))) return true;
      if (getTag(cur) === 'BUTTON') {
        const type = String(cur.type || getAttr(cur, 'type') || '').toLowerCase(), aria = String(getAttr(cur, 'aria-label') || '');
        if (type === 'submit' || (/\bsend\b/i.test(aria) && !/\b(?:cancel|stop)\b/i.test(aria))) return true;
      }
      if (cur === container) return false;
    }));
  }
  function isExplicitFocusShortcut(ev) {
    if (!ev || typeof ev !== 'object' || !(ev.ctrlKey || ev.metaKey) || ev.altKey) return false;
    const key = typeof ev.key === 'string' ? ev.key.toLowerCase() : '';
    return FOCUS_SHORTCUT_KEYS.has(key) || FOCUS_SHORTCUT_CODES.has(String(ev.code || ''));
  }
  const isPromptEnhancerControl = (target) => Boolean(walkAncestors(target, 10, (cur) => { const tid = getTid(cur); if (tid === 'prism-prompt-enhancer-btn' || tid === 'prism-prompt-enhancer-restore' || tid === 'prism-prompt-enhancer-replace') return true; }));
  const isSelectionActionControl = (target) => Boolean(walkAncestors(target, 8, (cur) => {
    if (SELECTION_ACTION_TIDS.has(getTid(cur))) return true;
    if (getTag(cur) === 'BUTTON' && walkAncestors(cur, 4, (anc) => (hasCls(anc, 'selection-quote-popup') || hasCls(anc, 'agy-selection-pill') ? true : undefined))) return true;
  }));
  const isSlashMenuTarget = (target) => Boolean(walkAncestors(target, 12, (cur) => { const tid = getTid(cur), id = getId(cur), role = getAttr(cur, 'role'); if (tid === 'slash-command-menu' || tid.includes('slash') || tid.includes('typeahead') || (role === 'option' && (id.startsWith('typeahead-item-') || getAttr(parentOf(cur), 'role') === 'listbox'))) return true; }));
  const hasSlashMenuOpen = (doc, activeEl) => {
    if (activeEl && (getAttr(activeEl, 'aria-activedescendant') || getAttr(activeEl, 'aria-expanded') === 'true')) return true;
    try { const menuNode = doc?.querySelector?.('[data-testid="slash-command-menu"],[id^="typeahead-item-"][role="option"]'); return Boolean(menuNode && menuNode.hidden !== true); } catch { return false; }
  };

  function mountStrictInputFocus(opts = {}) {
    const doc = opts.doc || opts.document || opts.win?.document || opts.window?.document || (typeof document !== 'undefined' ? document : null);
    const win = opts.win || opts.window || doc?.defaultView || (typeof window !== 'undefined' ? window : G || null);
    if (!doc) return null;
    const prevGuard = ACTIVE_BY_DOC.get(doc);
    if (prevGuard && !prevGuard.isDestroyed()) prevGuard.destroy();

    const getNow = isFn(opts.now) ? opts.now : () => (isFn(win?.Date?.now) ? win.Date.now() : Date.now());
    const authWindowMs = Number.isFinite(opts.authWindowMs) && opts.authWindowMs > 0 ? opts.authWindowMs : 1000;
    const shortcutWindowMs = Number.isFinite(opts.shortcutWindowMs) && opts.shortcutWindowMs > 0 ? opts.shortcutWindowMs : 500;
    const postSendWindowMs = Number.isFinite(opts.postSendWindowMs) && opts.postSendWindowMs > 0 ? opts.postSendWindowMs : 1200;

    let enabled = false, destroyed = false, listenersAttached = false, activeListeners = 0;
    let authUntil = 0, authContainer = null, postSendBlockUntil = 0, gestureRevoked = false, inComposition = false, blockedCount = 0;
    let tabNavPending = false, tabNavUntil = 0, returnFocusEl = null, returnFocusUntil = 0;
    const initActive = normalizeEl(doc.activeElement);
    let authorizedInputEl = isComposerInputElement(initActive) ? initActive : null;
    const seenKeyEvents = new WeakSet(), patchedProtos = [];

    const resetState = (clearBlocked) => { authUntil = 0; authContainer = null; postSendBlockUntil = 0; gestureRevoked = false; inComposition = false; tabNavPending = false; tabNavUntil = 0; returnFocusEl = null; returnFocusUntil = 0; authorizedInputEl = null; if (clearBlocked) blockedCount = 0; };
    const grantAuth = (container, windowMs, now) => { authUntil = now + windowMs; authContainer = container || null; postSendBlockUntil = 0; gestureRevoked = false; tabNavPending = false; tabNavUntil = 0; };
    const revokeAuth = (withPostSend, now) => { authUntil = 0; authContainer = null; authorizedInputEl = null; tabNavPending = false; tabNavUntil = 0; returnFocusEl = null; returnFocusUntil = 0; gestureRevoked = true; if (withPostSend) { postSendBlockUntil = now + postSendWindowMs; inComposition = false; } };
    const allowReturnFocusOnce = (el, windowMs = 120) => {
      if (!enabled || destroyed) return false;
      const target = normalizeEl(el);
      if (!target || target.isConnected === false || !isComposerInputElement(target)) return false;
      returnFocusEl = target; returnFocusUntil = getNow() + (Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 120); postSendBlockUntil = 0; gestureRevoked = false; return true;
    };
    const isAuthorizedForFocus = (el, now, fromFocusIn) => {
      const target = normalizeEl(el);
      if (!target) return false;
      if (returnFocusEl && target === returnFocusEl && target.isConnected !== false && now <= returnFocusUntil) { returnFocusEl = null; returnFocusUntil = 0; return true; }
      if (now < postSendBlockUntil) return false;
      if (now <= authUntil) return !authContainer || containsNode(authContainer, target);
      if (gestureRevoked) return false;
      if (fromFocusIn) return Boolean(authorizedInputEl && authorizedInputEl.isConnected !== false && target === authorizedInputEl);
      const ae = normalizeEl(doc.activeElement);
      if (!ae || !isComposerInputElement(ae)) { authorizedInputEl = null; return false; }
      if (ae === target || (authorizedInputEl && authorizedInputEl.isConnected !== false && target === authorizedInputEl)) return true;
      const activeContainer = findComposerContainer(ae);
      return Boolean(activeContainer && containsNode(activeContainer, target));
    };
    const classifyPointer = (rawTarget) => {
      const target = normalizeEl(rawTarget);
      if (!target) return { kind: 'outside', container: null };
      if (isPromptEnhancerControl(target)) return { kind: 'enhancer-control', container: null };
      if (isSelectionActionControl(target)) return { kind: 'selection-action', container: null };
      if (isSlashMenuTarget(target)) return { kind: 'slash-menu', container: null };
      const container = findComposerContainer(target);
      if (!container) {
        const inlineEditor = !hasExcludedAncestor(target) && walkAncestors(target, 12, (cur) => (isEditableControl(cur) && (hasCls(cur, 'ProseMirror') || getAttr(cur, 'data-lexical-editor') === 'true') ? cur : undefined));
        return inlineEditor ? { kind: 'input', container: inlineEditor } : { kind: 'outside', container: null };
      }
      if (isComposerSendButton(target, container)) return { kind: 'send', container };
      const insideRole = walkAncestors(target, 16, (cur) => {
        if (isEditableControl(cur)) return 'input';
        const tag = getTag(cur), role = String(getAttr(cur, 'role') || '').toLowerCase();
        if (tag === 'BUTTON' || tag === 'A' || tag === 'SELECT' || tag === 'LABEL' || (tag === 'INPUT' && !isEditableControl(cur)) || INTERACTIVE_ROLES.has(role) || hasCls(cur, 'agy-composer-footer') || FOOTER_TIDS.has(getTid(cur))) return 'aux';
        if (cur === container) return 'input';
      });
      return { kind: insideRole || 'input', container };
    };
    const onPointerDown = (ev) => {
      if (!enabled || destroyed || !ev) return;
      const now = getNow(), cls = classifyPointer((isFn(ev.composedPath) ? ev.composedPath()[0] : null) || ev.target);
      if (cls.kind === 'input') return grantAuth(cls.container, authWindowMs, now);
      if (cls.kind === 'selection-action') return grantAuth(null, authWindowMs, now);
      if (cls.kind === 'slash-menu' || cls.kind === 'enhancer-control') {
        const ae = normalizeEl(doc.activeElement), refEl = cls.kind === 'enhancer-control' ? (authorizedInputEl || ae) : ae;
        if (!gestureRevoked && now >= postSendBlockUntil && isComposerInputElement(refEl)) grantAuth(findComposerContainer(refEl) || refEl, authWindowMs, now);
        return;
      }
      inComposition = false; revokeAuth(cls.kind === 'send', now);
    };
    const onKeyDown = (ev) => {
      if (!enabled || destroyed || !ev) return;
      if (typeof ev === 'object') { if (seenKeyEvents.has(ev)) return; seenKeyEvents.add(ev); }
      const now = getNow(), ae = normalizeEl(doc.activeElement), inComp = isComposerInputElement(ae);
      if (ev.key === 'Tab' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { tabNavPending = true; tabNavUntil = now + 200; return; }
      if (inComp || ev.isComposing || inComposition) { if (inComp && ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.isComposing && !inComposition && ev.keyCode !== 229 && !hasSlashMenuOpen(doc, ae)) revokeAuth(true, now); return; }
      if (isExplicitFocusShortcut(ev)) return grantAuth(null, shortcutWindowMs, now);
      if (!ev.ctrlKey && !ev.metaKey && !ev.altKey) revokeAuth(false, now);
    };
    const onCompositionStart = (ev) => { if (enabled && !destroyed && (isComposerInputElement(ev?.target) || isComposerInputElement(doc.activeElement))) inComposition = true; };
    const onCompositionEnd = () => { inComposition = false; };
    const onFocusIn = (ev) => {
      if (!enabled || destroyed) return;
      const target = normalizeEl(ev?.target), now = getNow();
      if (!isComposerInputElement(target)) { inComposition = false; revokeAuth(false, now); return; }
      if (tabNavPending && now <= tabNavUntil) { tabNavPending = false; tabNavUntil = 0; postSendBlockUntil = 0; gestureRevoked = false; authorizedInputEl = target; return; }
      tabNavPending = false; tabNavUntil = 0;
      if (isAuthorizedForFocus(target, now, true)) { authorizedInputEl = target; gestureRevoked = false; return; }
      blockedCount += 1; try { if (isFn(target?.blur)) target.blur(); } catch {}
      if (normalizeEl(doc.activeElement) === target && doc.body && isFn(doc.body.focus)) try { doc.body.focus({ preventScroll: true }); } catch {}
    };
    const onFocusOut = (ev) => { if (enabled && !destroyed) { const target = normalizeEl(ev?.target), nextTarget = normalizeEl(ev?.relatedTarget); if (target === authorizedInputEl && getNow() > authUntil && !isComposerInputElement(nextTarget) && !isSlashMenuTarget(nextTarget) && !isPromptEnhancerControl(nextTarget)) authorizedInputEl = null; } };
    const DOC_LS = [['pointerdown', onPointerDown, CAP_PASSIVE], ['touchstart', onPointerDown, CAP_PASSIVE], ['focusin', onFocusIn, CAP_PASSIVE], ['focusout', onFocusOut, CAP_PASSIVE], ['compositionstart', onCompositionStart, CAP_PASSIVE], ['compositionend', onCompositionEnd, CAP_PASSIVE], ['compositioncancel', onCompositionEnd, CAP_PASSIVE], ['keydown', onKeyDown, CAP_PASSIVE]];
    const WIN_LS = [['mousedown', onPointerDown, CAP_PASSIVE], ['keydown', onKeyDown, CAP_PASSIVE]];
    const patchFocusProtos = () => {
      if (patchedProtos.length) return;
      const seen = new Set();
      for (const proto of [win?.HTMLElement?.prototype, win?.HTMLTextAreaElement?.prototype, win?.HTMLInputElement?.prototype]) {
        if (!proto || seen.has(proto) || !isFn(proto.focus)) continue;
        seen.add(proto); PROTO_PATCHES.get(proto)?.restore?.();
        const hadOwn = Object.prototype.hasOwnProperty.call(proto, 'focus');
        if (!hadOwn && proto !== win?.HTMLElement?.prototype) continue;
        const origDesc = hadOwn ? Object.getOwnPropertyDescriptor(proto, 'focus') : null, origFocus = proto.focus;
        const wrappedFocus = function strictInputFocusGuard() {
          if (enabled && !destroyed && isComposerInputElement(this)) { if (!isAuthorizedForFocus(this, getNow(), false)) { blockedCount += 1; return undefined; } authorizedInputEl = normalizeEl(this); }
          return origFocus.apply(this, arguments);
        };
        const restore = () => { const cur = PROTO_PATCHES.get(proto); if (!cur || cur.wrappedFocus !== wrappedFocus) return; const curDesc = Object.prototype.hasOwnProperty.call(proto, 'focus') ? Object.getOwnPropertyDescriptor(proto, 'focus') : null; if (curDesc && curDesc.value === wrappedFocus) { if (hadOwn && origDesc) { try { Object.defineProperty(proto, 'focus', origDesc); } catch { proto.focus = origFocus; } } else { try { delete proto.focus; } catch { proto.focus = origFocus; } } } PROTO_PATCHES.delete(proto); };
        PROTO_PATCHES.set(proto, { origFocus, wrappedFocus, restore }); proto.focus = wrappedFocus; patchedProtos.push(restore);
      }
    };
    const unpatchFocusProtos = () => { while (patchedProtos.length) try { patchedProtos.pop()(); } catch {} };
    const toggleListeners = (on) => { if (on === listenersAttached) return; const method = on ? 'addEventListener' : 'removeEventListener'; if (isFn(doc[method])) for (const [ev, fn, opt] of DOC_LS) try { doc[method](ev, fn, opt); activeListeners += on ? 1 : -1; } catch {} if (win && win !== doc && isFn(win[method])) for (const [ev, fn, opt] of WIN_LS) try { win[method](ev, fn, opt); activeListeners += on ? 1 : -1; } catch {} activeListeners = Math.max(0, activeListeners); listenersAttached = on; };
    const setEnabled = (next) => { if (destroyed) return false; const nextOn = next !== false && next !== 'off'; if (nextOn === enabled) return enabled; enabled = nextOn; if (enabled) { resetState(false); const curAe = normalizeEl(doc.activeElement); if (isComposerInputElement(curAe)) authorizedInputEl = curAe; patchFocusProtos(); toggleListeners(true); } else { toggleListeners(false); unpatchFocusProtos(); resetState(true); } return enabled; };
    const guard = { isEnabled: () => enabled, isDestroyed: () => destroyed, setEnabled, allowReturnFocus: allowReturnFocusOnce, destroy: () => { if (!destroyed) { setEnabled(false); destroyed = true; if (ACTIVE_BY_DOC.get(doc) === guard) ACTIVE_BY_DOC.delete(doc); } }, getStats: () => ({ enabled, destroyed, blockedCount, activeListeners, patchedPrototypes: patchedProtos.length, authActive: Boolean(enabled && (authUntil > getNow() || (authorizedInputEl && !gestureRevoked))), postSendBlocking: Boolean(enabled && postSendBlockUntil > getNow()) }) };
    ACTIVE_BY_DOC.set(doc, guard);
    if (opts.enabled !== false && opts.enabled !== 'off') setEnabled(true);
    return guard;
  }

  function allowReturnFocus(docOverride, el, windowMs) { const doc = docOverride || el?.ownerDocument || (typeof document !== 'undefined' ? document : null); const guard = doc ? ACTIVE_BY_DOC.get(doc) : null; return Boolean(guard && isFn(guard.allowReturnFocus) && guard.allowReturnFocus(el, windowMs)); }
  function dispose(docOverride, winOverride) { const doc = docOverride || winOverride?.document || (typeof document !== 'undefined' ? document : null); const guard = doc ? ACTIVE_BY_DOC.get(doc) : null; if (guard) guard.destroy(); }

  return { findComposerContainer, isComposerInputElement, isComposerSendButton, isExplicitFocusShortcut, allowReturnFocus, mountStrictInputFocus, dispose };
});
