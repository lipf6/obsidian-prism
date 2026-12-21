// Silent Ed25519-verified auto-updater & manual update-available cache for installed theme DLC packs
import { createRequire } from 'node:module';
import { purgeThemePackBundleCache } from '../dlc/dlc-config.mjs';

const require = createRequire(import.meta.url);
const { compareSemverCore } = require('../channels/theme-pack-reader.cjs');

const PENDING_UPDATES_BY_ROOT = new Map();

function normKey(baseDir) {
  return String(baseDir || 'default').replace(/\\/g, '/').toLowerCase();
}

export function getPendingThemeUpdates(baseDir = '') {
  return PENDING_UPDATES_BY_ROOT.get(normKey(baseDir)) || {};
}

export function clearPendingThemeUpdate(packId, baseDir = '') {
  const key = normKey(baseDir);
  const map = PENDING_UPDATES_BY_ROOT.get(key);
  if (!map || !Object.hasOwn(map, packId)) return;
  delete map[packId];
  if (!Object.keys(map).length) PENDING_UPDATES_BY_ROOT.delete(key);
}

export function recordPendingThemeUpdate(packId, latestVersion, baseDir = '') {
  if (!packId || !latestVersion) return;
  const key = normKey(baseDir);
  const map = PENDING_UPDATES_BY_ROOT.get(key) || {};
  map[packId] = { updateAvailable: true, latestVersion: String(latestVersion) };
  PENDING_UPDATES_BY_ROOT.set(key, map);
}

export async function checkAndAutoUpdateThemes({
  dlcService,
  readConfig = () => ({}),
  baseDir = '',
  dlcOpts = {},
  onThemeUpdated = null,
  log = () => {},
} = {}) {
  if (!dlcService || typeof dlcService.getDlcState !== 'function') {
    return { ok: false, skipped: true, updated: [], available: [] };
  }
  const canAutoApply = () => readConfig()?.themeAutoUpdate !== false;
  let state;
  try {
    state = await dlcService.getDlcState({ ...dlcOpts, showDownloadableContent: true });
  } catch (err) {
    return { ok: false, error: String(err?.message || 'dlc_state_failed'), updated: [], available: [] };
  }
  if (!state?.ok || !state.remoteFetched || !Array.isArray(state.packs)) {
    return { ok: true, offline: true, updated: [], available: [] };
  }
  const updated = [];
  const available = [];
  for (const pack of state.packs) {
    if (!pack || pack.kind !== 'theme' || !pack.installed) continue;
    // Never auto-overwrite standalone-managed or local dev theme trees
    if (pack.source === 'standalone' || pack.source === 'dev-local') {
      clearPendingThemeUpdate(pack.id, baseDir);
      continue;
    }
    const instVer = String(pack.installedVersion || '').trim();
    const remoteVer = String(pack.version || '').trim();
    if (!instVer || !remoteVer || compareSemverCore(remoteVer, instVer) <= 0) {
      clearPendingThemeUpdate(pack.id, baseDir);
      continue;
    }
    recordPendingThemeUpdate(pack.id, remoteVer, baseDir);
    if (!canAutoApply()) {
      available.push({ id: pack.id, from: instVer, to: remoteVer });
      continue;
    }
    if (typeof dlcService.installRemotePack !== 'function' || !pack.url || !pack.sha256) {
      available.push({ id: pack.id, from: instVer, to: remoteVer });
      continue;
    }
    try {
      const res = await dlcService.installRemotePack(pack.id, {
        ...dlcOpts,
        packMeta: pack,
        expectedPackId: pack.id,
        expectedKind: 'theme',
        canAutoApply,
      });
      if (res?.ok) {
        clearPendingThemeUpdate(pack.id, baseDir);
        purgeThemePackBundleCache({ baseDir, ...dlcOpts });
        updated.push({ id: pack.id, from: instVer, to: remoteVer });
        if (typeof onThemeUpdated === 'function') {
          try { await onThemeUpdated(pack.id, remoteVer); } catch {}
        }
      } else {
        available.push({ id: pack.id, from: instVer, to: remoteVer, error: res?.error || res?.code || '' });
        if (res?.error === 'theme_auto_update_disabled') continue;
        log(`theme-auto-update skipped ${pack.id}: ${res?.error || res?.code || 'install_failed'}`);
      }
    } catch (err) {
      available.push({ id: pack.id, from: instVer, to: remoteVer });
      log(`theme-auto-update error ${pack.id}: ${String(err?.message || err)}`);
    }
  }
  return { ok: true, autoEnabled: canAutoApply(), updated, available };
}
