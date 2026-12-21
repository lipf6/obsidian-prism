(function (root) {
  'use strict';
  if (!root || !root.location) return;

  const PRESETS = ['terracotta', 'porcelain', 'lilac_mint', 'deep_night'];
  const params = new URLSearchParams(root.location.search);
  const themeId = params.get('themeId') || '';
  const preset = params.get('borealisHomePreset') || '';
  const query = {};
  if (/^[a-z0-9][a-z0-9-]{0,63}$/.test(themeId)) query.themeId = themeId;
  if (PRESETS.includes(preset)) query.borealisHomePreset = preset;
  root.__agPrismReplicaThemeQuery = Object.freeze(query);

  let takeoverEl = null;

  function removeTakeoverCard() {
    if (takeoverEl) {
      takeoverEl.remove();
      takeoverEl = null;
    }
    root.document?.documentElement?.removeAttribute?.('data-ag-cs-takeover-open');
    root.__agPrismBorealis?.rescan?.();
    syncChips();
  }

  function mountTakeoverCard() {
    const doc = root.document;
    if (!doc) return false;
    removeTakeoverCard();
    const mount = doc.querySelector('#ag-stage-mount .overflow-y-auto > div') ||
      doc.querySelector('#ag-stage-mount [class*="overflow-y-auto"]') ||
      doc.getElementById('ag-stage-mount');
    if (!mount) return false;

    const card = doc.createElement('section');
    card.setAttribute('data-testid', 'interaction-takeover-card');
    card.style.margin = '12px auto';
    card.style.maxWidth = '720px';
    card.style.padding = '16px 18px';
    card.style.borderRadius = '16px';
    card.style.display = 'flex';
    card.style.flexDirection = 'column';
    card.style.gap = '10px';

    const header = doc.createElement('div');
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.justifyContent = 'space-between';
    const title = doc.createElement('strong');
    title.style.fontSize = '13.5px';
    title.textContent = 'Run command requires approval';
    const badge = doc.createElement('span');
    badge.style.fontSize = '11px';
    badge.style.opacity = '0.72';
    badge.textContent = 'WAITING';
    header.appendChild(title);
    header.appendChild(badge);

    const cmd = doc.createElement('pre');
    cmd.style.margin = '0';
    cmd.style.padding = '10px 12px';
    cmd.style.borderRadius = '10px';
    cmd.style.fontSize = '12px';
    cmd.style.overflowX = 'auto';
    cmd.textContent = 'npm run test:gates -- --theme-pack borealis';

    const actions = doc.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '8px';
    actions.style.justifyContent = 'flex-end';

    const denyBtn = doc.createElement('button');
    denyBtn.type = 'button';
    denyBtn.className = 'agy-button px-3 py-1.5 rounded-lg text-xs cursor-pointer';
    denyBtn.textContent = 'Deny';
    denyBtn.addEventListener('click', removeTakeoverCard);

    const allowBtn = doc.createElement('button');
    allowBtn.type = 'button';
    allowBtn.className = 'agy-button px-3 py-1.5 rounded-lg text-xs cursor-pointer';
    allowBtn.style.background = 'var(--ag-borealis-accent, #246bfd)';
    allowBtn.style.color = '#ffffff';
    allowBtn.style.border = 'none';
    allowBtn.textContent = 'Allow Once';
    allowBtn.addEventListener('click', removeTakeoverCard);

    actions.appendChild(denyBtn);
    actions.appendChild(allowBtn);
    card.appendChild(header);
    card.appendChild(cmd);
    card.appendChild(actions);

    mount.appendChild(card);
    takeoverEl = card;
    doc.documentElement.setAttribute('data-ag-cs-takeover-open', '1');
    root.__agPrismBorealis?.rescan?.();
    syncChips();
    return true;
  }

  function toggleTakeoverCard(force) {
    const want = typeof force === 'boolean' ? force : !takeoverEl;
    if (want) return mountTakeoverCard();
    removeTakeoverCard();
    return false;
  }

  function syncChips() {
    const doc = root.document;
    if (!doc) return;
    const activeTheme = doc.documentElement?.getAttribute('data-ag-theme-id') === 'borealis' ? 'borealis' : 'classic';
    const activePreset = doc.documentElement?.getAttribute('data-ag-borealis-preset') || query.borealisHomePreset || 'terracotta';
    doc.querySelectorAll('[data-theme-chip]').forEach((el) => {
      el.setAttribute('data-active', el.getAttribute('data-theme-chip') === activeTheme ? 'true' : 'false');
    });
    doc.querySelectorAll('[data-preset-chip]').forEach((el) => {
      el.setAttribute('data-active', el.getAttribute('data-preset-chip') === activePreset ? 'true' : 'false');
    });
    const tBtn = doc.querySelector('[data-replica-takeover="toggle"]');
    if (tBtn) tBtn.setAttribute('data-active', takeoverEl ? 'true' : 'false');
  }

  function bindReplicaControls() {
    const doc = root.document;
    if (!doc) return;
    doc.addEventListener('click', (event) => {
      const btn = event.target && event.target.closest ? event.target.closest('[data-replica-takeover="toggle"]') : null;
      if (btn) {
        event.preventDefault();
        toggleTakeoverCard();
        return;
      }
      if (event.target && event.target.closest && event.target.closest('[data-theme-chip],[data-preset-chip]')) {
        setTimeout(syncChips, 120);
      }
    });
    if (typeof root.MutationObserver === 'function') {
      const obs = new root.MutationObserver(() => syncChips());
      obs.observe(doc.documentElement, {
        attributes: true,
        attributeFilter: ['data-ag-theme-id', 'data-ag-borealis-preset', 'data-ag-cs-takeover-open'],
      });
    }
    syncChips();
  }

  root.__agPrismReplicaThemeCtrl = {
    setTheme(id) {
      if (typeof root.__agPrismConfigWrite === 'function') {
        root.__agPrismConfigWrite({ themeId: id });
      }
    },
    setPreset(nextPreset) {
      if (!PRESETS.includes(nextPreset)) return;
      if (typeof root.__agPrismConfigWrite === 'function') {
        root.__agPrismConfigWrite({ borealisHomePreset: nextPreset });
      }
    },
    toggleTakeover: toggleTakeoverCard,
    getThemeState() {
      const html = root.document?.documentElement;
      return {
        themeId: html?.getAttribute('data-ag-theme-id') || 'classic',
        preset: html?.getAttribute('data-ag-borealis-preset') || '',
        polarity: html?.getAttribute('data-ag-borealis-polarity') || '',
        takeoverOpen: Boolean(takeoverEl && takeoverEl.isConnected),
        borealis: root.__agPrismBorealis?.getDebugState?.() || null,
      };
    },
  };

  if (root.document?.readyState === 'loading') {
    root.document.addEventListener('DOMContentLoaded', bindReplicaControls);
  } else {
    bindReplicaControls();
  }
})(typeof window !== 'undefined' ? window : globalThis);
