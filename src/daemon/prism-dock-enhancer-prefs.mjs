import { isObject } from './prism-dock-reset.mjs';

const VALID_PRESETS = new Set(['concise', 'architecture', 'debug', 'elaborate']);

async function resolvePromptEnhancerSvc(env) {
  if (env.ctx?.promptEnhancerService) return env.ctx.promptEnhancerService;
  const services = env.ctx?.channelServices || env.ctx?.rpc?.channelOrchestrator?.services || null;
  if (typeof services?.ensurePromptEnhancerService === 'function') {
    const svc = await services.ensurePromptEnhancerService().catch(() => null);
    if (svc) return svc;
  }
  if (typeof env.ctx?.rpc?.channelOrchestrator?.ensurePromptEnhancerService === 'function') {
    const svc = await env.ctx.rpc.channelOrchestrator.ensurePromptEnhancerService().catch(() => null);
    if (svc) return svc;
  }
  return null;
}

async function readEnhancerCfg(svc) {
  if (typeof svc.getConfigSync === 'function') return svc.getConfigSync();
  if (typeof svc.loadConfig === 'function') return svc.loadConfig();
  if (typeof svc.getPublicState === 'function') {
    const st = await svc.getPublicState();
    return st?.config || {};
  }
  if (typeof svc.handleAction === 'function') {
    const st = await svc.handleAction('get-config', {});
    return st?.config || {};
  }
  return {};
}

function pickEnhancerPrefs(cfg) {
  const c = isObject(cfg) ? cfg : {};
  const rawPreset = typeof c.defaultPreset === 'string' ? c.defaultPreset : '';
  const defaultPreset = VALID_PRESETS.has(rawPreset) ? rawPreset : 'concise';
  const includeRecentContext = c.includeRecentContext === undefined ? true : Boolean(c.includeRecentContext);
  const rawCnt = Number(c.recentContextCount);
  const recentContextCount = Number.isFinite(rawCnt) ? Math.max(1, Math.min(5, Math.round(rawCnt))) : 3;
  const config = { ...c, defaultPreset, includeRecentContext, recentContextCount };
  return { defaultPreset, includeRecentContext, recentContextCount, config };
}

export async function handlePromptEnhancerPrefsAction(action, payload, env) {
  if (action !== 'prompt-enhancer-prefs-get' && action !== 'prompt-enhancer-prefs-save') return undefined;
  const svc = await resolvePromptEnhancerSvc(env);
  if (!svc) return { ok: false, code: 'bridge_offline', error: 'Prompt enhancer service is unavailable' };
  if (action === 'prompt-enhancer-prefs-get') {
    return { ok: true, ...pickEnhancerPrefs(await readEnhancerCfg(svc)) };
  }
  const p = isObject(payload) ? payload : {};
  const patch = {};
  if (Object.hasOwn(p, 'defaultPreset') && p.defaultPreset !== undefined) {
    if (typeof p.defaultPreset !== 'string' || !VALID_PRESETS.has(p.defaultPreset)) {
      return { ok: false, code: 'invalid_config', error: 'Invalid defaultPreset' };
    }
    patch.defaultPreset = p.defaultPreset;
  }
  if (Object.hasOwn(p, 'includeRecentContext') && p.includeRecentContext !== undefined) {
    if (typeof p.includeRecentContext !== 'boolean') {
      return { ok: false, code: 'invalid_config', error: 'Invalid includeRecentContext' };
    }
    patch.includeRecentContext = p.includeRecentContext;
  }
  if (Object.hasOwn(p, 'recentContextCount') && p.recentContextCount !== undefined) {
    if (typeof p.recentContextCount !== 'number' || !Number.isFinite(p.recentContextCount)) {
      return { ok: false, code: 'invalid_config', error: 'Invalid recentContextCount' };
    }
    patch.recentContextCount = Math.max(1, Math.min(5, Math.round(p.recentContextCount)));
  }
  let saved;
  if (typeof svc.saveConfig === 'function') saved = await svc.saveConfig(patch);
  else if (typeof svc.handleAction === 'function') saved = await svc.handleAction('save-config', patch);
  else return { ok: false, code: 'bridge_offline', error: 'Prompt enhancer service is unavailable' };
  if (saved?.ok === false) {
    return { ok: false, code: saved.code || 'config_write_failed', error: saved.error || 'Failed to save prompt enhancer preferences' };
  }
  const outCfg = isObject(saved?.config) ? saved.config : await readEnhancerCfg(svc);
  return { ok: true, ...pickEnhancerPrefs(outCfg) };
}
