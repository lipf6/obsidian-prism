import path from 'node:path';
import { createRequire } from 'node:module';
import { sanitizeLogLine } from '../../sidecars/daemon/redact.mjs';
import { refreshLegacyLlmState } from './prism-dock-actions.mjs';
import { saveNetworkProxySync } from './network-proxy-store.mjs';

const require = createRequire(import.meta.url);
export const { CHANNEL_STATIC_SPECS } = require('../channels/registry.cjs');

const CHANNEL_MODULE_OVERRIDES = Object.freeze({
  homeStudio: 'appearance', periodicPicker: 'appearance', customAssets: 'appearance', visualAccents: 'appearance',
  settings: 'system', hostI18n: 'system', swarmI18n: 'system', prismDock: 'system',
  wallpaper: 'wallpaper',
  mascot: 'mascot', mascotBond: 'mascot',
  thought: 'ai', suggester: 'ai', promptEnhancer: 'ai',
});
const CHANNEL_IDS_BY_MODULE = Object.freeze(
  Object.fromEntries(
    ['appearance', 'workspace', 'system', 'wallpaper', 'mascot', 'ai'].map((modId) => [
      modId,
      Object.freeze(CHANNEL_STATIC_SPECS.filter((s) => (CHANNEL_MODULE_OVERRIDES[s.id] || 'workspace') === modId).map((s) => s.id)),
    ])
  )
);
export const MODULE_OVERHEAD_DEFINITIONS = Object.freeze([
  Object.freeze({ id: 'appearance', tier: 'core', removable: false, channelIds: CHANNEL_IDS_BY_MODULE.appearance, hostDependencies: Object.freeze(['document.documentElement[data-theme]', '.agy-home', '[data-testid="model-selector-trigger"]']) }),
  Object.freeze({ id: 'workspace', tier: 'core', removable: false, channelIds: CHANNEL_IDS_BY_MODULE.workspace, hostDependencies: Object.freeze(['.agy-shell', '[data-testid="conversation-view"]', '[data-testid="agent-input-box"]']) }),
  Object.freeze({ id: 'system', tier: 'core', removable: false, channelIds: CHANNEL_IDS_BY_MODULE.system, hostDependencies: Object.freeze(['[role="dialog"]', 'config.json', 'backups/snapshots/']) }),
  Object.freeze({ id: 'wallpaper', tier: 'optional', removable: true, channelIds: CHANNEL_IDS_BY_MODULE.wallpaper, hostDependencies: Object.freeze(['__agPrismWallpaperCall', 'obsidian-prism-wallpaper.json', 'wallpapers/']) }),
  Object.freeze({ id: 'mascot', tier: 'optional', removable: true, channelIds: CHANNEL_IDS_BY_MODULE.mascot, hostDependencies: Object.freeze(['[data-testid="agent-input-box"]', 'dual-mascot-rig']) }),
  Object.freeze({ id: 'ai', tier: 'optional', removable: true, channelIds: CHANNEL_IDS_BY_MODULE.ai, hostDependencies: Object.freeze(['__agPrismThoughtCall', '__agPrismSuggestCall', 'llm-profiles.json']) }),
]);

export function resolveDockBaseDir(ctx) {
  if (typeof ctx.baseDir === 'string' && ctx.baseDir.trim()) return path.resolve(ctx.baseDir.trim());
  const orchRoot = ctx.rpc?.channelOrchestrator?._rootDir;
  if (typeof orchRoot === 'string' && orchRoot.trim()) return path.resolve(orchRoot.trim());
  const cdp = ctx.cdp || ctx.rpc?.getCdp?.();
  if (typeof cdp?.CONFIG_PATH === 'string' && cdp.CONFIG_PATH.trim()) return path.dirname(path.resolve(cdp.CONFIG_PATH));
  return process.cwd();
}

function warnLegacyLlmSync(rpc, label, err) {
  const detail = sanitizeLogLine(err?.message || err?.code || err || 'unknown');
  const msg = `[!] ${label}: ${detail}`;
  if (typeof rpc?.logger?.log === 'function') rpc.logger.log(msg);
  else if (typeof rpc?.log === 'function') rpc.log(msg);
  else if (typeof rpc?.channelOrchestrator?.log === 'function') rpc.channelOrchestrator.log(msg);
  else console.warn(msg);
}

export function refreshLlmCacheFromLegacy(rpc, thoughtMode, proxyInput = null, thoughtConfigFile = '') {
  if (proxyInput && (proxyInput.proxyMode !== undefined || proxyInput.customProxyUrl !== undefined)) {
    try {
      const saved = saveNetworkProxySync(
        {
          ...(proxyInput.proxyMode !== undefined && { proxyMode: proxyInput.proxyMode }),
          ...(proxyInput.customProxyUrl !== undefined && { customProxyUrl: proxyInput.customProxyUrl }),
        },
        { thoughtConfigFile },
      );
      if (saved && saved.ok === false) {
        warnLegacyLlmSync(rpc, 'network proxy sync skipped', saved.error || saved.code || 'save_failed');
      }
    } catch (err) {
      warnLegacyLlmSync(rpc, 'network proxy sync failed', err);
    }
  }
  if (!rpc?.channelOrchestrator?._rootDir) return;
  const ctx = { rpc };
  try {
    refreshLegacyLlmState(ctx, resolveDockBaseDir(ctx), thoughtMode);
  } catch (err) {
    warnLegacyLlmSync(rpc, 'legacy llm cache refresh failed', err);
  }
}

export const REFRESH_DOCK_AI = "if (window.__agPrismDock?.getState?.()?.activeTab === 'ai') window.__agPrismDock.sync();";

export function buildRefreshLegacyAiExpr(clearThoughtCache = false) {
  const clearStmt = clearThoughtCache
    ? "  try { window.__agPrismThought?.clearLocalCache?.(); } catch {}\n  try { localStorage?.removeItem?.('ag_prism_thought_zh_cache_v1'); } catch {}\n"
    : '';
  return `(() => {
  try { window.__agPrismSuggesterSettingsUi?.reloadProfiles?.(); } catch {}
  try { window.__agPrismSuggester?.sync?.(); } catch {}
  try { window.__agPrismPromptEnhancer?.sync?.(); } catch {}
${clearStmt}  try { window.__agPrismThought?.reloadConfig?.(); } catch {}
  try { window.__agPrismThought?.getConfig?.()?.catch?.(() => {}); } catch {}
  try { window.__agPrismThought?.scan?.(); } catch {}
  try { (document.getElementById('ag-cs-settings-sec') || document.getElementById('ag-prism-settings-sec'))?.__prismThoughtUiHandle?.reloadConfig?.(); } catch {}
})()`;
}
