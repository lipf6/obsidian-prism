// Obsidian Prism Wallpaper Studio 主题覆写、元信息拼装与一键深浅切换 CDP 调度器（Tier 2）
import { serializeJsonForEval } from './fs-atomic.mjs';

export const STUDIO_LOOPBACK_HOST = '127.0.0.1';
export const VALID_PRISM_SKINS = new Set(['prism-obsidian', 'prism-warm', 'prism-crystal', 'prism-alabaster']);
export const VALID_THEME_MODES = new Set(['toggle', 'dark', 'light', 'auto']);

export function buildStudioMasterMeta(port) {
  const p = Number.isInteger(port) && port > 0 && port <= 65535 ? port : 0;
  if (!p) return { studioBaseUrl: '', masterAssets: {} };
  const studioBaseUrl = `http://${STUDIO_LOOPBACK_HOST}:${p}`;
  return {
    studioBaseUrl,
    masterAssets: {
      'daylight-blinds': {
        beauty: `${studioBaseUrl}/masters/daylight-blinds.avif`,
        depth: `${studioBaseUrl}/masters/daylight-blinds-depth.png`,
      },
    },
  };
}

export function resolveStudioPortFromRpc(rpc) {
  const srv = rpc?.channelOrchestrator?.services?.wallpaperStudioServer
    || rpc?.channelOrchestrator?.wallpaperStudioServer
    || rpc?.wallpaperStudioServer || null;
  const p = typeof srv?.getPort === 'function' ? srv.getPort() : Number(srv?.port || 0);
  return Number.isInteger(p) && p > 0 && p <= 65535 ? p : 0;
}

export function resolveStudioTokenFromRpc(rpc) {
  const srv = rpc?.channelOrchestrator?.services?.wallpaperStudioServer
    || rpc?.channelOrchestrator?.wallpaperStudioServer
    || rpc?.wallpaperStudioServer || null;
  const tok = typeof srv?.getToken === 'function'
    ? srv.getToken()
    : (typeof srv?._resolveExpectedToken === 'function' ? srv._resolveExpectedToken() : '');
  return typeof tok === 'string' ? tok.trim() : '';
}

export function mergeStudioMetaObj(obj, meta) {
  const studioBaseUrl = obj.studioBaseUrl || meta.studioBaseUrl;
  const masterAssets = obj.masterAssets && Object.keys(obj.masterAssets).length > 0 ? obj.masterAssets : meta.masterAssets;
  return { ...obj, studioBaseUrl, masterAssets };
}

export function readThemeOverrideFromConfig(cdp) {
  try {
    const v = String(cdp?.readConfig?.()?.themeOverride || '').trim();
    return v === 'dark' || v === 'light' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function detectActiveThemeFromConfig(cdp) {
  try {
    const cfg = typeof cdp?.readConfig === 'function' ? cdp.readConfig() : null;
    if (cfg?.themeOverride === 'light' || cfg?.themeOverride === 'dark') return cfg.themeOverride;
    if (cfg?.theme === 'light' || cfg?.theme === 'dark') return cfg.theme;
    const skin = typeof cfg?.skin === 'string' ? cfg.skin.trim() : '';
    if (skin === 'prism-crystal' || skin === 'prism-alabaster') return 'light';
  } catch {}
  return 'dark';
}

export function detectActiveSkinFromConfig(cdp) {
  try {
    const skin = String(cdp?.readConfig?.()?.skin || '').trim();
    if (VALID_PRISM_SKINS.has(skin)) return skin;
    return detectActiveThemeFromConfig(cdp) === 'light' ? 'prism-crystal' : 'prism-obsidian';
  } catch {
    return 'prism-obsidian';
  }
}

export function attachStudioMetaToResult(result, port, themeMeta = null, studioToken = '') {
  if (!result || typeof result !== 'object' || !result.ok) return result;
  const p = Number.isInteger(port) && port > 0 && port <= 65535 ? port : 0;
  const meta = buildStudioMasterMeta(p);
  const next = mergeStudioMetaObj(result, meta);
  if (p > 0) {
    next.studioPort = next.studioPort || p;
    next.serverRunning = true;
    if (next.diagnostics && typeof next.diagnostics === 'object') {
      next.diagnostics = {
        ...next.diagnostics,
        serverRunning: true,
        studioRunning: true,
        studioPort: p,
        serverPort: next.diagnostics.serverPort || p,
      };
    }
  }
  const rawTok = typeof studioToken === 'string' && studioToken.trim()
    ? studioToken.trim()
    : (typeof themeMeta?.studioToken === 'string' && themeMeta.studioToken.trim()
      ? themeMeta.studioToken.trim()
      : (typeof next.studioToken === 'string' ? next.studioToken.trim() : ''));
  if (rawTok && next.studioBaseUrl) {
    next.studioToken = rawTok;
  }
  const rawOv = next.themeOverride || themeMeta?.themeOverride || '';
  const themeOverride = rawOv === 'dark' || rawOv === 'light' || rawOv === 'auto' ? rawOv : 'auto';
  const fallbackHost = next.hostTheme === 'light' || next.hostTheme === 'dark'
    ? next.hostTheme
    : (next.activeTheme === 'light' || next.activeTheme === 'dark'
      ? next.activeTheme
      : (themeMeta?.hostTheme === 'light' || themeMeta?.hostTheme === 'dark' ? themeMeta.hostTheme : 'dark'));
  next.themeOverride = themeOverride;
  next.hostTheme = themeOverride === 'dark' || themeOverride === 'light' ? themeOverride : fallbackHost;
  if (next.config && typeof next.config === 'object' && next.studioBaseUrl) {
    next.config = mergeStudioMetaObj(next.config, { studioBaseUrl: next.studioBaseUrl, masterAssets: next.masterAssets });
  }
  return next;
}

export function pickTrustedHostEntry(rpc, preferredEntry = null) {
  if (preferredEntry && !preferredEntry.session?.closed && !preferredEntry.wallpaperSkipped) {
    const t = rpc.resolveTrustedBroadcastContextId(preferredEntry);
    if (t.ok) return { entry: preferredEntry, ctxId: t.contextId };
  }
  for (const c of rpc.sessionRegistry?.sessions?.values?.() || []) {
    if (!c || c.session?.closed || c.wallpaperSkipped) continue;
    const t = rpc.resolveTrustedBroadcastContextId(c);
    if (t.ok) return { entry: c, ctxId: t.contextId };
  }
  return null;
}

export function buildStudioIframeSyncStatement(syncMsgJson, studioPort = 0) {
  const validPort = Number.isInteger(studioPort) && studioPort > 0;
  const portPat = validPort ? String(studioPort) : '\\d{1,5}';
  const sel = validPort
    ? `iframe[data-testid="sidecar-iframe"],iframe[src*="obsidian-prism--daemon-"],iframe[src^="http://127.0.0.1:${studioPort}"]`
    : 'iframe[data-testid="sidecar-iframe"],iframe[src*="obsidian-prism--daemon-"]';
  return `try{const msg=${syncMsgJson},fs=document.querySelectorAll?.('${sel}');if(fs)for(const f of fs){const s=String(f?.getAttribute?.('src')||f?.src||''),m=/^(plugin:\\/\\/obsidian-prism--daemon-[a-z0-9._-]+|http:\\/\\/127\\.0\\.0\\.1:${portPat})(?:\\/|$|\\?)/i.exec(s);if(m&&f.contentWindow&&typeof f.contentWindow.postMessage==='function')f.contentWindow.postMessage(msg,m[1]);}}catch{}`;
}

export async function dispatchSetThemeAction(rpc, rawPayload = {}, { preferredEntry = null } = {}) {
  const run = () => dispatchSetThemeActionUnlocked(rpc, rawPayload, { preferredEntry });
  if (!rpc || typeof rpc !== 'object') return run();
  const prev = rpc._themeSetQueue || Promise.resolve();
  const next = prev.then(run, run);
  rpc._themeSetQueue = next.then(() => undefined, () => undefined);
  return next;
}

async function dispatchSetThemeActionUnlocked(rpc, rawPayload = {}, { preferredEntry = null } = {}) {
  const inp = rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload) ? rawPayload : {};
  const mode = typeof inp.mode === 'string' && inp.mode.trim() ? inp.mode.trim().toLowerCase() : 'toggle';
  if (!VALID_THEME_MODES.has(mode)) return { ok: false, error: `Invalid theme mode: ${mode}` };
  const cdp = rpc.getCdp?.();
  const picked = pickTrustedHostEntry(rpc, preferredEntry);

  const evalToggle = async (targetEntry, ctxId, targetMode, skipWpSave = false) => {
    const mJson = serializeJsonForEval(targetMode);
    const callExpr = skipWpSave ? `f(${mJson},null,null,true)` : `f(${mJson})`;
    const expr = `(()=>{try{const f=window.__agPrismToggleTheme||globalThis.__agPrismToggleTheme;return typeof f==='function'?${callExpr}:{ok:false,error:'toggle_theme_unavailable'};}catch(e){return{ok:false,error:String(e&&e.message||e).slice(0,200)};}})()`;
    const p = { expression: expr, returnByValue: true, awaitPromise: false };
    if (typeof ctxId === 'number') p.contextId = ctxId;
    try {
      return (await targetEntry.session.send('Runtime.evaluate', p, 3500))?.result?.value || null;
    } catch {
      return null;
    }
  };

  let svc = null;
  try {
    svc = await rpc.channelOrchestrator?.ensureWallpaperService?.();
  } catch {}

  let nextOv = '';
  let effTheme = '';
  if (picked) {
    const val = await evalToggle(picked.entry, picked.ctxId, mode, false);
    if (val && val.ok && (val.themeOverride === 'auto' || val.themeOverride === 'dark' || val.themeOverride === 'light')) {
      nextOv = val.themeOverride;
      effTheme = val.effectiveTheme === 'light' ? 'light' : 'dark';
    }
  }
  if (!nextOv) {
    const cur = detectActiveThemeFromConfig(cdp);
    nextOv = mode === 'toggle' ? (cur === 'dark' ? 'light' : 'dark') : mode;
    effTheme = nextOv === 'auto' ? (rpc._lastHostTheme || cur) : nextOv;
  }
  rpc._lastHostTheme = effTheme;

  try {
    if (typeof rpc.channelOrchestrator?.updateConfigSetting === 'function') {
      rpc.channelOrchestrator.updateConfigSetting('themeOverride', nextOv);
    } else if (typeof cdp?.writeConfig === 'function' && typeof cdp?.readConfig === 'function') {
      cdp.writeConfig({ ...cdp.readConfig(), themeOverride: nextOv });
    }
  } catch {}

  try {
    if (!svc) svc = await rpc.channelOrchestrator?.ensureWallpaperService?.();
    if (typeof svc?.reconcileActiveLiveScene === 'function') {
      await svc.reconcileActiveLiveScene('theme-switch', { activeTheme: effTheme }).catch(() => null);
    }
  } catch {}

  for (const other of rpc.sessionRegistry?.sessions?.values?.() || []) {
    if (!other || other === picked?.entry || other.session?.closed || other.wallpaperSkipped) continue;
    const t = rpc.resolveTrustedBroadcastContextId(other);
    if (t.ok) await evalToggle(other, t.contextId, nextOv, true).catch(() => null);
  }

  const studioPort = resolveStudioPortFromRpc(rpc);
  const studioToken = resolveStudioTokenFromRpc(rpc);
  const studioMeta = buildStudioMasterMeta(studioPort);
  let latestCfg = null;
  try {
    if (!svc) svc = await rpc.channelOrchestrator?.ensureWallpaperService?.();
    latestCfg = typeof svc?.getConfigSync === 'function' ? svc.getConfigSync('dark') : null;
  } catch {}
  const activeSkin = detectActiveSkinFromConfig(cdp);
  const syncPayload = {
    ok: true,
    themeOverride: nextOv,
    hostTheme: effTheme,
    activeTheme: effTheme,
    activeSkin,
    ...(latestCfg ? { config: studioMeta.studioBaseUrl ? mergeStudioMetaObj(latestCfg, studioMeta) : latestCfg } : {}),
    ...(studioMeta.studioBaseUrl ? studioMeta : {}),
  };
  const iframeStmt = buildStudioIframeSyncStatement(
    serializeJsonForEval({ type: 'wallpaper-state-sync', payload: syncPayload }),
    studioPort
  );
  const hostApplyStmt = syncPayload.config
    ? `try{window.__agPrismWallpaper?.applyConfig?.(${serializeJsonForEval(syncPayload.config)});}catch{}`
    : '';
  for (const winEntry of rpc.sessionRegistry?.sessions?.values?.() || []) {
    if (!winEntry || winEntry.session?.closed || winEntry.wallpaperSkipped) continue;
    const t = rpc.resolveTrustedBroadcastContextId(winEntry);
    if (!t.ok) continue;
    const p = { expression: `(()=>{${hostApplyStmt}${iframeStmt}})()`, returnByValue: true, awaitPromise: false };
    if (typeof t.contextId === 'number') p.contextId = t.contextId;
    await winEntry.session.send('Runtime.evaluate', p, 2000).catch(() => {});
  }

  return attachStudioMetaToResult(
    { ok: true, mode, themeOverride: nextOv, effectiveTheme: effTheme, hostTheme: effTheme, activeTheme: effTheme, activeSkin },
    studioPort,
    { themeOverride: nextOv, hostTheme: effTheme, studioToken }
  );
}
