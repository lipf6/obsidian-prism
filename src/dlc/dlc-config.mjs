import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveThemeIdFromPackId } from '../channels/theme-pack-reader.cjs';
import { assertNoSymlink } from '../security/net-guard.mjs';
import { writeFileAtomicSync } from '../utils/fs-atomic.cjs';

function isSceneSource(slot) {
  const source = slot?.source && typeof slot.source === 'object' ? slot.source : slot;
  return ['scene', 'live-scene', 'bakedScene'].includes(source?.kind) || ['scene', 'live-scene'].includes(slot?.mediaType) || slot?.bakedScene === true;
}

export function revertWallpaperConfig(id, opts = {}) {
  const configDir = opts.geminiConfigDir || path.join(opts.homeDir || os.homedir(), '.gemini', 'config');
  let wallpaperConfigPath = opts.wallpaperConfigPath || path.join(configDir, 'obsidian-prism-wallpaper.json');
  if (!fs.existsSync(wallpaperConfigPath) && opts.configDir) wallpaperConfigPath = path.join(opts.configDir, 'obsidian-prism-wallpaper.json');
  const reverted = [];
  try {
    if (fs.existsSync(wallpaperConfigPath)) {
      assertNoSymlink(wallpaperConfigPath);
      const raw = JSON.parse(fs.readFileSync(wallpaperConfigPath, 'utf8'));
      let touched = false;
      for (const side of ['dark', 'light']) {
        const slot = raw?.slots?.[side];
        if (!slot || typeof slot !== 'object' || Array.isArray(slot) || !isSceneSource(slot)) continue;
        const builtin = { kind: 'builtin', builtinId: 'obsidian-caustics' };
        if (slot.source && typeof slot.source === 'object') slot.source = builtin;
        else raw.slots[side] = builtin;
        for (const key of ['bakedScene', 'mediaType', 'mediaPath']) {
          delete slot[key];
          if (slot.source && typeof slot.source === 'object') delete slot.source[key];
        }
        reverted.push(side);
        touched = true;
      }
      if (raw && (raw.mediaType === 'scene' || raw.mediaType === 'live-scene' || raw.bakedScene === true)) {
        raw.mediaType = '';
        raw.mediaPath = '';
        if (Object.prototype.hasOwnProperty.call(raw, 'path')) raw.path = '';
        delete raw.bakedScene;
        touched = true;
      }
      if (touched) writeFileAtomicSync(wallpaperConfigPath, `${JSON.stringify(raw, null, 2)}\n`, { mode: 0o600 });
    }
  } catch (error) {
    return { wallpaperConfigPath, reverted, error: String(error?.message || 'wallpaper_fallback_failed') };
  }
  return { wallpaperConfigPath, reverted };
}

export function purgeThemePackBundleCache(opts = {}) {
  const homes = new Set([
    ...(Array.isArray(opts.cacheDirs) ? opts.cacheDirs : []),
    opts.baseDir,
    opts.pluginDir,
    opts.geminiConfigDir,
    opts.configDir,
  ].filter((d) => typeof d === 'string' && d.trim()));
  const removed = [];
  for (const dir of homes) {
    const resolvedDir = path.resolve(dir.trim());
    const candidates = [
      path.join(resolvedDir, '.bundle-cache', 'ch-themePack.json'),
      path.join(resolvedDir, 'ch-themePack.json'),
    ];
    for (const target of candidates) {
      try {
        if (!fs.existsSync(target)) continue;
        assertNoSymlink(path.dirname(target), { expectDir: true });
        const st = fs.lstatSync(target);
        if (st.isSymbolicLink() || !st.isFile()) continue;
        fs.unlinkSync(target);
        removed.push(target);
      } catch {}
    }
  }
  return removed;
}

export function prepareThemeUninstall(id, packKind, opts, humanErrorFn) {
  if (packKind !== 'theme') return null;
  if (!(opts?.configJsonPath || opts?.configPath || opts?.geminiConfigDir || opts?.configDir || opts?.baseDir || opts?.pluginDir || opts?.homeDir)) return null;
  const fb = revertDlcConfig(id, 'theme', opts);
  if (fb.error) {
    return {
      ok: false, id, removed: false, verifiedRemoved: false, freedBytes: 0,
      code: 'dlc_config_fallback_failed', error: fb.error, fallback: fb,
      humanError: typeof humanErrorFn === 'function' ? humanErrorFn('dlc_config_fallback_failed', id, opts?.locale) : undefined,
    };
  }
  return null;
}

export function revertDlcConfig(id, kind, opts = {}) {
  const configDir = opts.geminiConfigDir || opts.configDir || (opts.baseDir ? path.join(opts.baseDir, 'config') : path.join(opts.homeDir || os.homedir(), '.gemini', 'config'));
  const configPath = opts.configJsonPath || opts.configPath || path.join(configDir, 'config.json');
  const key = kind === 'theme' ? 'themeId' : 'periodicModelPicker';
  const themeTarget = kind === 'theme' ? resolveThemeIdFromPackId(id) : id;
  const target = kind === 'theme' ? id : 'keyboard3d';
  const fallback = kind === 'theme' ? 'classic' : 'standard';
  if (kind === 'ui-addon' && id !== 'periodic-keyboard-3d') return { configPath, reverted: false };
  try {
    if (!fs.existsSync(configPath)) return { configPath, reverted: false };
    assertNoSymlink(configPath);
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const cur = config?.[key];
    const isMatch = kind === 'theme' ? (cur === target || (themeTarget && cur === themeTarget)) : cur === target;
    if (!config || typeof config !== 'object' || Array.isArray(config) || !isMatch) return { configPath, reverted: false };
    config[key] = fallback;
    writeFileAtomicSync(configPath, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
    return { configPath, reverted: true, key, value: fallback };
  } catch (error) {
    return { configPath, reverted: false, error: String(error?.message || 'dlc_config_fallback_failed') };
  }
}
