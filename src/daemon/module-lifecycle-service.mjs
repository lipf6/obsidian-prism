// Obsidian Prism 模块生命周期服务：仅允许 wallpaper/mascot/ai 停用隐藏与恢复，防核心模块自锁与缓存/密钥边界隔离
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import schema from '../config/schema.cjs';
import { assertNotSymlinkSync as noSym, hasSymlinkSegment as hasSymSeg, isPathWithinRoot as inRoot, writeFileAtomicSync as writeAtomic } from './fs-atomic.mjs';
import { MODULE_MEMORY_FILENAME as MEM_FILE, createSnapshot } from './config-snapshot-service.mjs';
import { resolveThemeIdFromPackId } from '../channels/theme-pack-reader.cjs';
import { DLC_PARADIGM_REGISTRY } from '../dlc/dlc-paradigm.mjs';
import {
  ALLOWED_DOCK_MODULES, PROTECTED_CORE_MODULES, EMBEDDED_MODULES, DOCK_CATALOG_MODULES,
  MODULE_IMPACT_LEVELS, DLC_PARENTS, isManageableParentModule as isManageableParent, isRegisteredDlcKind as isDlcKind,
} from './module-catalog-defs.mjs';

export { ALLOWED_DOCK_MODULES, PROTECTED_CORE_MODULES, DOCK_CATALOG_MODULES };

const undos = new Map();
const UNDO_MS = 20_000, MAX_UNDOS = 24;
const SECRET_KEY_RE = /(?:key|token|secret|password|auth)/i;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SECRET_FIELDS = ['apiKey', 'key', 'token', 'secret'];
const THOUGHT_FILE = 'obsidian-prism-thought.json', SUGG_FILE = 'obsidian-prism-suggester.json';
const LLM_FILE = 'llm-profiles.json', WP_FILE = 'obsidian-prism-wallpaper.json';
const AI_FILES = [LLM_FILE, THOUGHT_FILE, SUGG_FILE];
const THOUGHT_CACHES = ['obsidian-prism-thought-cache.json', 'obsidian-prism-thought-cache.json.tmp'];
const CACHE_RELS = {
  // 严格只清缩略图与 .cache，绝不删用户 wallpapers 原图或任何 Steam 目录
  wallpaper: ['wallpapers/.cache', 'wallpapers/thumbnails', '.cache/wallpaper', '.cache/scene', 'thumbnails'],
  mascot: ['.cache/mascot', 'obsidian-prism-mascot-cache.json', 'mascot-cache.json'],
  ai: ['obsidian-prism-thought-cache.json', 'obsidian-prism-suggester-cache.json', '.cache/ai', '.cache/thought', '.cache/suggester'],
};

const has = Object.hasOwn;
const isObj = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const trim = (v) => (typeof v === 'string' ? v.trim() : '');
const resOpt = (v) => (trim(v) ? path.resolve(v.trim()) : '');
const isPreTheme = (v) => v === 'auto' || v === 'dark' || v === 'light';
const isSceneMedia = (v) => v === 'scene' || v === 'live-scene';
const isSceneSlot = (s) => isObj(s) && (isSceneMedia(s.mediaType) || s.bakedScene === true || s.source?.mediaType === 'scene' || s.source?.bakedScene === true);
const modErr = (code, msg) => Object.assign(new Error(msg), { code });
const findDlc = (dlcs, id) => dlcs?.find((x) => x?.id === id && x.installed !== false) || null;
const childDlcs = (id) => Object.keys(DLC_PARENTS).filter((d) => DLC_PARENTS[d] === id);
const withFeat = (cfg, k, v) => ({ ...(isObj(cfg.features) ? cfg.features : {}), [k]: v });
const getRoots = (cfgDir, root, opts) => [...new Set([cfgDir, root, resOpt(opts?.legacyConfigDir)].filter(Boolean))];
const sameBuf = (a, b) => (a === null ? b === null : Boolean(b && a.equals(b)));
const toJson = (v) => `${JSON.stringify(v, null, 2)}\n`;
const nowIso = () => new Date().toISOString();
const readBuf = (fp) => (noSym(fp, path.basename(fp))?.isFile() ? fs.readFileSync(fp) : null);
const stripSecrets = (obj) => Object.fromEntries(Object.entries(obj || {}).filter(([k]) => !FORBIDDEN_KEYS.has(k) && !SECRET_KEY_RE.test(k)));
const readMainCfg = (root, cur) => (isObj(cur) ? { ...cur } : readJson(path.join(root, 'config.json'), 'config.json') || {});
const findSidecars = (dirs, name) => [...new Set(dirs.map((d) => path.join(d, name)))].filter((p) => Boolean(noSym(p, name)?.isFile()));
const validateStrict = (roots, names) => names.forEach((n) => findSidecars(roots, n).forEach((fp) => readJson(fp, n, true)));
const clearCaches = (id, root, cfgDir) => [...cacheTargets(id, root, cfgDir)].filter(([t, d]) => rmCacheSafe(d, t)).map(([t]) => t);

function assertModuleId(moduleId) {
  const id = trim(moduleId);
  if (!id) throw modErr('INVALID_MODULE', 'Module id must be a non-empty string');
  if (PROTECTED_CORE_MODULES.includes(id)) throw modErr('PROTECTED_MODULE', `Refusing to modify protected core module: ${id}`);
  if (!ALLOWED_DOCK_MODULES.includes(id) && !has(EMBEDDED_MODULES, id)) throw modErr('UNKNOWN_MODULE', `Unknown module id: ${id}`);
  return id;
}
function normHiddenTabs(raw, mutate = null) {
  const seen = new Set();
  for (const part of trim(raw) ? raw.split(',') : (Array.isArray(raw) ? raw : [])) {
    const tok = trim(part);
    if (ALLOWED_DOCK_MODULES.includes(tok)) seen.add(tok);
  }
  mutate?.(seen);
  return ALLOWED_DOCK_MODULES.filter((m) => seen.has(m)).join(',');
}
function resolveDirs(baseDir, opts = {}) {
  const base = trim(baseDir);
  if (!base) throw new Error('baseDir must be a non-empty string');
  const root = path.resolve(base);
  noSym(root, 'base directory');
  const configDir = resOpt(opts?.configDir) || root;
  if (configDir !== root) noSym(configDir, 'config directory');
  const snapDir = path.join(root, 'backups', 'snapshots');
  return { root, configDir, snapDir, memPath: path.join(snapDir, MEM_FILE) };
}
function readJson(fp, label, strict = false) {
  if (!noSym(fp, label)?.isFile()) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8').replace(/^\uFEFF/, ''));
    if (isObj(parsed)) return parsed;
  } catch {
    if (strict) throw modErr('config_write_failed', `Invalid JSON in ${label || path.basename(fp)}`);
    return null;
  }
  if (strict) throw modErr('config_write_failed', 'Invalid API key store');
  return null;
}
function writeJson(fp, data, label) {
  noSym(fp, label);
  writeAtomic(fp, toJson(data), { mode: 0o600 });
}
function readMem(root, snapDir, memPath) {
  if (hasSymSeg(root, snapDir)) throw new Error(`Refusing symbolic link segment in snapshots path: ${snapDir}`);
  const p = readJson(memPath, MEM_FILE);
  return {
    ...p, version: p?.version ?? 1, modules: { ...p?.modules },
    sleepingDlcs: { ...p?.sleepingDlcs }, disabledDlcs: { ...p?.disabledDlcs },
  };
}
function loadState(baseDir, cur, opts = {}) {
  const d = resolveDirs(baseDir, opts);
  return { ...d, cfg: readMainCfg(d.root, cur), mem: readMem(d.root, d.snapDir, d.memPath) };
}

export function readDockWidthPx(config) {
  const w = config?.features?.dockWidthPx;
  return Number.isInteger(w) && w >= 380 && w <= 560 ? w : undefined;
}

export function isAttachedDlcDisabled(baseDir, id) {
  const { root, snapDir, memPath } = resolveDirs(baseDir);
  const mem = readMem(root, snapDir, memPath);
  return Boolean(mem.disabledDlcs[id] || mem.sleepingDlcs[id]);
}

function moduleEnabled(id, cfg) {
  const emb = EMBEDDED_MODULES[id];
  if (emb) {
    const mode = cfg[emb.configKey] ?? schema.DEFAULT_CONFIG[emb.configKey];
    if (mode !== (emb.offValue || 'off') && mode !== false) return true;
    for (const [k, defOff] of Object.entries(emb.extraOffDefaults || {})) {
      const cur = cfg[k] ?? schema.DEFAULT_CONFIG[k];
      if (cur !== undefined && cur !== defOff && cur !== false) return true;
    }
    return false;
  }
  if (normHiddenTabs(cfg.hiddenDockTabs).split(',').includes(id)) return false;
  if (id === 'ai' && cfg.features?.ai === false) return false;
  if (id === 'mascot' && cfg.features?.mascot === false) return false;
  return id !== 'wallpaper' || cfg.features?.wallpaper !== false;
}

function dlcStatus(id, cfg, mem, dlcs, packOverride = null) {
  const pack = packOverride || findDlc(dlcs, id);
  const rawKind = pack?.kind || (id === 'wallpaper-scene-engine' ? 'engine-dlc' : id === 'periodic-keyboard-3d' ? 'ui-addon' : '');
  const kind = rawKind || 'engine';
  const parentModule = DLC_PARENTS[id] || trim(pack?.parentModule) || (isDlcKind(rawKind) ? DLC_PARADIGM_REGISTRY[rawKind]?.parentModule : '') || '';
  const installed = Boolean(pack), corrupted = installed && (pack?.corrupted === true || pack?.verified === false);
  const verified = installed && !corrupted, parentOn = !isManageableParent(parentModule) || moduleEnabled(parentModule, cfg);
  const sleeping = installed && (Boolean(mem.sleepingDlcs[id]) || !parentOn), disabled = Boolean(mem.disabledDlcs[id]);
  let enabled = false;
  if (verified && !sleeping && !disabled) {
    if (kind === 'theme') enabled = cfg.themeId === resolveThemeIdFromPackId(id, pack) || cfg.themeId === id;
    else if (parentModule === 'periodicModelPicker' && id === 'periodic-keyboard-3d') enabled = parentOn && cfg.periodicModelPicker === 'keyboard3d';
    else enabled = parentOn;
  }
  return {
    id, kind, parentModule, installed, verified, corrupted, enabled, disabled, sleeping,
    sizeBytes: Number.isFinite(pack?.sizeBytes) ? pack.sizeBytes : 0,
  };
}

export function getDlcLifecycleStatus(baseDir, pack, currentCfg = null, opts = {}) {
  const id = trim(typeof pack === 'string' ? pack : pack?.id);
  if (!id) return null;
  const { cfg, mem } = loadState(baseDir, currentCfg, opts);
  const packObj = pack && typeof pack === 'object' && pack.installed !== false ? pack : null;
  return dlcStatus(id, cfg, mem, opts.installedDlcs, packObj);
}

/** 重装或离线导入 DLC 后清理 module-memory.json 中遗留的 disabledDlcs / sleepingDlcs 标记，防止状态陈旧。 */
export function clearStaleDlcLifecycleMemory(baseDir, dlcId, currentCfg = null, opts = {}) {
  const id = trim(dlcId);
  if (!id) return false;
  const { root, snapDir, memPath } = resolveDirs(baseDir, opts);
  if (!fs.existsSync(memPath)) return false;
  const mem = readMem(root, snapDir, memPath), cfg = readMainCfg(root, currentCfg), parent = DLC_PARENTS[id] || '';
  const clearDis = has(mem.disabledDlcs, id), clearSlp = (!parent || moduleEnabled(parent, cfg)) && has(mem.sleepingDlcs, id);
  if (!clearDis && !clearSlp) return false;
  if (clearDis) delete mem.disabledDlcs[id];
  if (clearSlp) delete mem.sleepingDlcs[id];
  writeJson(memPath, mem, MEM_FILE);
  return true;
}

export function getModulesCatalog(baseDir, currentCfg = null, opts = {}) {
  const { root, configDir, cfg, mem } = loadState(baseDir, currentCfg, opts);
  return DOCK_CATALOG_MODULES.map((id) => {
    const emb = EMBEDDED_MODULES[id], enabled = moduleEnabled(id, cfg);
    return {
      id, group: emb ? 'embedded' : 'standalone', category: emb ? 'tools' : 'visual', enabled,
      ...(emb ? { configKey: emb.configKey, offValue: emb.offValue || 'off', onValue: emb.onValue, ...(emb.beta ? { beta: true } : {}) } : {}),
      tags: emb ? [...emb.tags] : [id === 'ai' ? 'pure-css' : 'canvas-gpu'],
      impactLevel: MODULE_IMPACT_LEVELS[id], suspendedLabelKey: enabled ? '' : 'searchDisabledModule',
      attachedDlcs: childDlcs(id).map((d) => dlcStatus(d, cfg, mem, opts.installedDlcs)),
      ...getCacheStats(id, root, configDir),
    };
  });
}

function rollbackWrites(written, snaps) {
  const errs = [], seen = new Set();
  for (const [r, writtenBuf] of written.reverse()) {
    if (seen.has(r)) continue;
    seen.add(r);
    try {
      const prev = snaps.get(r), curBuf = readBuf(r);
      if (!sameBuf(writtenBuf, curBuf)) errs.push(new Error(`Rollback conflict on ${path.basename(r)}`));
      else if (prev === null) { if (curBuf !== null) fs.unlinkSync(r); }
      else if (!sameBuf(curBuf, prev)) writeAtomic(r, prev, { mode: 0o600 });
    } catch (rbErr) {
      errs.push(rbErr);
    }
  }
  return errs;
}

function txWriteJson(entries, opts = {}) {
  const { preSnapshotPaths = [], beforeWrites, afterWrites, writeFile = writeAtomic, wrapErrorCode = '' } = opts;
  const snaps = new Map(), written = [], preRes = [...new Set(preSnapshotPaths.map((fp) => path.resolve(fp)))];
  const capture = (fp) => {
    const r = path.resolve(fp);
    if (!snaps.has(r)) snaps.set(r, readBuf(r));
    return r;
  };
  const diffPre = (ignoreErr) => {
    for (const r of preRes) {
      try {
        const curBuf = readBuf(r);
        if (!sameBuf(snaps.get(r), curBuf)) written.push([r, curBuf]);
        else snaps.delete(r);
      } catch (err) {
        if (!ignoreErr) throw err;
      }
    }
  };
  try {
    for (const r of preRes) capture(r);
    if (Array.isArray(entries)) for (const [fp] of entries) capture(fp);
    if (typeof beforeWrites === 'function') {
      try { beforeWrites(); } catch (err) { diffPre(true); throw err; }
      diffPre(false);
    }
    for (const [fp, val] of typeof entries === 'function' ? entries() : entries) {
      const r = capture(fp), text = toJson(val);
      noSym(r, path.basename(r));
      writeFile(r, text, { mode: 0o600 });
      written.push([r, Buffer.from(text, 'utf8')]);
    }
    afterWrites?.();
  } catch (err) {
    const rbErrs = rollbackWrites(written, snaps);
    if (rbErrs.length) {
      throw Object.assign(new AggregateError([err, ...rbErrs], 'Module lifecycle rollback failed'), wrapErrorCode ? { code: wrapErrorCode } : {});
    }
    if (wrapErrorCode && err?.code !== wrapErrorCode) throw modErr(wrapErrorCode, err?.message || 'Transactional JSON write failed');
    throw err;
  }
}

function writeState(root, memPath, mem, nextCfg, writes = [], txOpts = {}) {
  fs.mkdirSync(path.dirname(memPath), { recursive: true, mode: 0o700 });
  txWriteJson([...writes, [memPath, mem], [path.join(root, 'config.json'), nextCfg]], txOpts);
}

function rememberUndo(root, id, cfg, mem, writes, extraPatch = null) {
  const sidecars = writes.map(([fp]) => {
    const base = path.basename(fp), cur = readJson(fp, base);
    return base === THOUGHT_FILE ? [fp, cur?.mode, 'mode'] : [fp, cur?.enabled, 'enabled'];
  });
  const prevConfigPatch = { hidden: normHiddenTabs(cfg.hiddenDockTabs).split(',').includes(id), ...(extraPatch || {}) };
  const emb = EMBEDDED_MODULES[id];
  const keys = emb ? [emb.configKey, ...Object.keys(emb.extraOffDefaults || {})] : id === 'ai' ? ['thoughtTranslate'] : id === 'mascot' ? ['mascot'] : [];
  for (const k of keys) prevConfigPatch[k] = cfg[k];
  if (id === 'wallpaper') prevConfigPatch.featuresWallpaper = cfg.features?.wallpaper;
  if (id === 'mascot') prevConfigPatch.featuresMascot = cfg.features?.mascot;
  if (id === 'ai') prevConfigPatch.featuresAi = cfg.features?.ai;
  return {
    token: randomUUID(), root, moduleId: id, prevConfigPatch, sidecars, prevModule: mem.modules[id],
    prevSleepingDlcs: { ...mem.sleepingDlcs }, expiresAt: Date.now() + UNDO_MS,
  };
}
function delUndo(token) {
  clearTimeout(undos.get(token)?.timer);
  undos.delete(token);
}
function clearUndo(root, id) {
  for (const [token, prior] of undos) if (prior.root === root && prior.moduleId === id) delUndo(token);
}
function publishUndo(undo) {
  clearUndo(undo.root, undo.moduleId);
  if (undos.size >= MAX_UNDOS) delUndo(undos.keys().next().value);
  undo.timer = setTimeout(() => delUndo(undo.token), UNDO_MS).unref();
  undos.set(undo.token, undo);
}

function findWpConfigs(roots, opts = {}) {
  const extraDir = trim(opts.sidecarConfigDir), explicit = resOpt(opts.wallpaperConfigPath);
  return [...new Set([
    ...(explicit && noSym(explicit, WP_FILE)?.isFile() ? [explicit] : []),
    ...findSidecars(extraDir ? [extraDir, ...roots] : roots, WP_FILE).map((fp) => path.resolve(fp)),
  ])];
}
function patchFiles(files, label, writes, fn) {
  for (const p of files) {
    const doc = readJson(p, label);
    if (doc && fn(doc) !== false) writes.push([p, doc]);
  }
}
const patchSidecar = (roots, name, writes, fn) => patchFiles(findSidecars(roots, name), name, writes, fn);

function rmCacheSafe(rootDir, target) {
  if (!inRoot(rootDir, target) || hasSymSeg(rootDir, target)) return false;
  const st = noSym(target, 'cache target');
  if (!st) return false;
  if (st.isDirectory()) fs.rmSync(target, { recursive: true, force: true });
  else if (st.isFile()) fs.unlinkSync(target);
  else return false;
  return true;
}
function cacheTargets(id, root, cfgDir) {
  const targets = new Map();
  const dirs = id === 'wallpaper' || cfgDir === root ? [root] : [root, cfgDir];
  for (const dir of dirs) for (const rel of CACHE_RELS[id] || []) targets.set(path.join(dir, rel), dir);
  if (id === 'wallpaper' && cfgDir !== root) targets.set(path.join(cfgDir, '.cache', 'scene'), cfgDir);
  return targets;
}
function getCacheStats(id, root, cfgDir) {
  const pending = [...cacheTargets(id, root, cfgDir).keys()], visited = new Set();
  let cacheSizeBytes = 0, cacheFiles = 0;
  while (pending.length) {
    const t = pending.pop();
    if (visited.has(t) || hasSymSeg(path.parse(t).root, t)) continue;
    visited.add(t);
    try {
      const st = fs.lstatSync(t);
      if (st.isDirectory()) for (const c of fs.readdirSync(t)) pending.push(path.join(t, c));
      else if (st.isFile()) {
        cacheSizeBytes += st.size;
        cacheFiles += 1;
      }
    } catch {}
  }
  return { cacheSizeBytes, cacheFiles };
}
function clearThoughtCache(roots, opts) {
  for (const d of roots) for (const n of THOUGHT_CACHES) try { rmCacheSafe(d, path.join(d, n)); } catch {}
  try { opts?.clearThoughtCache?.(); } catch {}
}

function scrubApiKeys(parsed, { countApiKeys = false, scrubTopLevel = true } = {}) {
  let touched = false, clearedCount = 0;
  for (const prof of Array.isArray(parsed.profiles) ? parsed.profiles : []) {
    if (!isObj(prof)) continue;
    if (countApiKeys && typeof prof.apiKey === 'string' && prof.apiKey !== '') clearedCount += 1;
    for (const f of SECRET_FIELDS) {
      if (has(prof, f) && prof[f] !== '') {
        prof[f] = '';
        touched = true;
      }
    }
  }
  if (scrubTopLevel && typeof parsed.apiKey === 'string' && parsed.apiKey !== '') {
    parsed.apiKey = '';
    touched = true;
  }
  return { touched, clearedCount };
}
function resetTxOpts(root, configDir, roots, opts, onReset = null) {
  return {
    preSnapshotPaths: roots.flatMap((d) => AI_FILES.map((f) => path.join(d, f))),
    wrapErrorCode: 'config_write_failed',
    beforeWrites: () => {
      const res = opts.resetProfiles({ baseDir: root, configDir, legacyConfigDir: opts.legacyConfigDir });
      if (res?.ok === false || res === false) throw modErr('config_write_failed', 'API key cleanup failed');
      onReset?.(res);
    },
  };
}
function pauseLlmBindings(b, paused) {
  if (!isObj(b)) return;
  if (b.thought?.mode === 'llm') {
    b.thought = { ...b.thought, mode: 'machine', profileId: '', modelOverride: '' };
    paused.add('thought');
  }
  for (const k of ['suggester', 'promptEnhancer']) {
    if (b[k] && (b[k].enabled || b[k].profileId)) {
      b[k] = { enabled: false, profileId: '', modelOverride: '', status: 'PAUSED_NEEDS_PROFILE' };
      paused.add(k);
    }
  }
}

/** 停用指定专享模块：先落盘快照与记忆，再关停开关、写入 hiddenDockTabs 并按选项隔离清理缓存/密钥。 */
export function disableModule(baseDir, moduleId, currentCfg = null, opts = {}) {
  const id = assertModuleId(moduleId);
  const { root, configDir, snapDir, memPath } = resolveDirs(baseDir, opts);
  const cfg = readMainCfg(root, currentCfg), snapshot = createSnapshot(root, `disable:${id}`, cfg);
  const mem = readMem(root, snapDir, memPath);
  const nextCfg = { ...cfg }, remCfg = {}, remSide = {}, writes = [];
  const roots = getRoots(configDir, root, opts), emb = EMBEDDED_MODULES[id];
  let undoExtra = null;

  if (emb) {
    remCfg[emb.configKey] = cfg[emb.configKey] ?? emb.onValue;
    nextCfg[emb.configKey] = emb.offValue || 'off';
    for (const [ek, eOff] of Object.entries(emb.extraOffDefaults || {})) {
      if (has(cfg, ek)) remCfg[ek] = cfg[ek];
      nextCfg[ek] = eOff;
    }
  } else if (id === 'mascot') {
    remCfg.mascot = trim(cfg.mascot) || 'crab';
    remCfg.featuresMascot = cfg?.features?.mascot !== false;
    nextCfg.mascot = 'off';
    nextCfg.features = withFeat(cfg, 'mascot', false);
  } else if (id === 'ai') {
    remCfg.thoughtTranslate = typeof cfg.thoughtTranslate === 'string' ? cfg.thoughtTranslate : 'off';
    if (cfg.thoughtTrigger !== undefined) remCfg.thoughtTrigger = cfg.thoughtTrigger;
    if (cfg.thoughtView !== undefined) remCfg.thoughtView = cfg.thoughtView;
    nextCfg.thoughtTranslate = 'off';
    nextCfg.features = withFeat(cfg, 'ai', false);
    patchSidecar(roots, SUGG_FILE, writes, (c) => { remSide.suggesterEnabled = Boolean(c.enabled); c.enabled = false; });
    patchSidecar(roots, THOUGHT_FILE, writes, (c) => { if (trim(c.mode)) remSide.thoughtMode = c.mode; c.mode = 'off'; });
  } else if (id === 'wallpaper') {
    remCfg.featuresWallpaper = cfg?.features?.wallpaper !== false;
    nextCfg.features = withFeat(cfg, 'wallpaper', false);
    patchFiles(findWpConfigs(roots, opts), WP_FILE, writes, (c) => {
      remSide.wallpaperEnabled = c.enabled !== false;
      if (isPreTheme(c.preWallpaperTheme) && cfg.themeOverride !== c.preWallpaperTheme && !has(remCfg, 'themeOverride')) {
        remCfg.themeOverride = cfg.themeOverride ?? 'auto';
        nextCfg.themeOverride = c.preWallpaperTheme;
        undoExtra = { themeOverride: cfg.themeOverride };
      }
      c.enabled = false;
    });
  }

  if (!emb) nextCfg.hiddenDockTabs = normHiddenTabs(cfg.hiddenDockTabs, (s) => s.add(id));
  const undo = rememberUndo(root, id, cfg, mem, writes, undoExtra);
  if (moduleEnabled(id, cfg) || !mem.modules[id]) {
    mem.modules[id] = { disabledAt: nowIso(), config: stripSecrets(remCfg), sidecar: stripSecrets(remSide) };
  }
  for (const d of childDlcs(id)) {
    if (dlcStatus(d, cfg, mem, opts.installedDlcs).installed) {
      mem.sleepingDlcs[d] ??= { parentModule: id, prevEnabled: true, sleepingAt: nowIso() };
    }
  }
  const cacheStats = getCacheStats(id, root, configDir), keyWrites = [];
  const clearKeys = id === 'ai' && opts?.clearApiKeys === true;
  let scrubbed = false, txOpts = typeof opts?.writeFileAtomicSync === 'function' ? { writeFile: opts.writeFileAtomicSync } : {};
  if (clearKeys) {
    const hasReset = typeof opts.resetProfiles === 'function';
    validateStrict(roots, hasReset ? [THOUGHT_FILE, SUGG_FILE] : AI_FILES);
    for (const [, c] of writes) if (scrubApiKeys(c).touched) scrubbed = true;
    if (hasReset) txOpts = { ...txOpts, ...resetTxOpts(root, configDir, roots, opts) };
    else for (const p of findSidecars(roots, LLM_FILE)) {
      const parsed = readJson(p, LLM_FILE, true);
      if (parsed && scrubApiKeys(parsed).touched) keyWrites.push([p, parsed]);
    }
  }
  writeState(root, memPath, mem, nextCfg, [...writes, ...keyWrites], txOpts);
  publishUndo(undo);
  if (clearKeys) clearThoughtCache(roots, opts);
  const clearedCaches = opts?.clearCache === true ? clearCaches(id, root, configDir) : [];
  return {
    ok: true, moduleId: id, config: nextCfg, snapshotId: snapshot.id,
    memory: { ...mem.modules[id], ...cacheStats }, undoToken: undo.token,
    cacheCleared: opts?.clearCache === true, clearedCaches, ...cacheStats,
    apiKeysCleared: scrubbed || keyWrites.length > 0 || Boolean(txOpts.beforeWrites),
  };
}

/** 仅清空 AI 密钥并安全暂停依赖 AI 渠道的活跃绑定，绝不隐藏 AI 页签也不把 features.ai 设为 false。 */
export function clearAiModuleApiKeys(baseDir, currentCfg = null, opts = {}) {
  const { root, configDir } = resolveDirs(baseDir, opts);
  const cfg = readMainCfg(root, currentCfg), hasReset = typeof opts.resetProfiles === 'function';
  const roots = getRoots(configDir, root, opts);
  const specs = [
    [THOUGHT_FILE, (c) => (c.mode !== 'off' && c.mode !== 'machine' ? ((c.mode = 'machine'), true) : false)],
    [SUGG_FILE, (c) => (c.enabled !== false ? ((c.enabled = false), true) : false)],
  ];
  let llmFiles = [], clearedCount = 0, pausedBindings = [], state = null;
  try {
    llmFiles = findSidecars(roots, LLM_FILE);
    validateStrict(roots, hasReset ? [THOUGHT_FILE, SUGG_FILE] : AI_FILES);
  } catch (err) {
    throw err?.code === 'config_write_failed' ? err : modErr('config_write_failed', err?.message || 'API key cleanup failed');
  }
  const nextCfg = { ...cfg }, patchCfg = nextCfg.thoughtTranslate === 'ai';
  if (patchCfg) nextCfg.thoughtTranslate = 'machine';
  const txOpts = {
    writeFile: typeof opts.writeFileAtomicSync === 'function' ? opts.writeFileAtomicSync : writeAtomic,
    wrapErrorCode: 'config_write_failed',
    ...(hasReset ? resetTxOpts(root, configDir, roots, opts, (res) => {
      clearedCount = Number(res?.clearedCount) || 0;
      pausedBindings = Array.isArray(res?.pausedBindings) ? [...res.pausedBindings] : [];
      state = res?.state || null;
    }) : {}),
  };

  txWriteJson(() => {
    const entries = [];
    if (!hasReset) {
      const paused = new Set();
      for (const fp of llmFiles) {
        const parsed = readJson(fp, LLM_FILE, true);
        if (!parsed) continue;
        clearedCount += scrubApiKeys(parsed, { countApiKeys: true, scrubTopLevel: false }).clearedCount;
        pauseLlmBindings(parsed.bindings, paused);
        entries.push([fp, parsed]);
        state ??= {
          version: parsed.version || 1,
          profiles: (parsed.profiles || []).map((p) => ({ ...p, apiKey: '', hasApiKey: false })),
          bindings: parsed.bindings || {},
        };
      }
      pausedBindings = [...paused];
    }
    for (const [name, patch] of specs) {
      for (const fp of findSidecars(roots, name)) {
        const target = readJson(fp, name, true);
        if (target && (scrubApiKeys(target).touched || patch(target))) entries.push([fp, target]);
      }
    }
    if (patchCfg) entries.push([path.join(root, 'config.json'), nextCfg]);
    return entries;
  }, txOpts);

  clearThoughtCache(roots, opts);
  return { ok: true, clearedCount, pausedBindings, apiKeysCleared: true, config: nextCfg, state };
}

/** 恢复指定专享模块：从 module-memory.json 回填停用前记忆子开关并移出 hiddenDockTabs。 */
function enableMod(baseDir, moduleId, currentCfg, opts, wakeDlc = null) {
  const id = assertModuleId(moduleId);
  const { root, configDir, memPath, cfg, mem } = loadState(baseDir, currentCfg, opts);
  const memEntry = isObj(mem.modules[id]) ? mem.modules[id] : null;
  const memCfg = isObj(memEntry?.config) ? memEntry.config : {}, memSide = isObj(memEntry?.sidecar) ? memEntry.sidecar : {};
  const nextCfg = { ...cfg }, restoredKeys = [], writes = [];
  const emb = EMBEDDED_MODULES[id], roots = getRoots(configDir, root, opts);
  const restoreKeys = (keys) => {
    for (const k of keys) if (has(memCfg, k)) {
      nextCfg[k] = memCfg[k];
      restoredKeys.push(k);
    }
  };

  if (emb) {
    const key = emb.configKey, saved = memCfg[key], offVal = emb.offValue || 'off';
    const hasExtraOn = emb.extraOffDefaults && Object.entries(emb.extraOffDefaults).some(
      ([ek, eOff]) => has(memCfg, ek) && memCfg[ek] !== eOff && memCfg[ek] !== false,
    );
    nextCfg[key] = wakeDlc?.as3d ? 'keyboard3d'
      : (saved && saved !== offVal && saved !== false) ? saved
        : (hasExtraOn && (saved === offVal || saved === false)) ? saved : emb.onValue;
    restoredKeys.push(key);
    const handledExtra = new Set();
    for (const [ek, eOn] of Object.entries(emb.extraOnDefaults || {})) {
      const eOff = emb.extraOffDefaults?.[ek] ?? 'off', savedExtra = memCfg[ek];
      nextCfg[ek] = (has(memCfg, ek) && savedExtra && savedExtra !== eOff && savedExtra !== false) ? savedExtra : eOn;
      restoredKeys.push(ek);
      handledExtra.add(ek);
    }
    restoreKeys(Object.keys(emb.extraOffDefaults || {}).filter((ek) => !handledExtra.has(ek)));
  } else if (id === 'mascot') {
    const isValidMascot = (v) => {
      const s = trim(v);
      return Boolean(s && s !== 'off' && (s === 'dual' || schema.normalizeMascotConfigValue(s) !== null));
    };
    nextCfg.mascot = isValidMascot(memCfg.mascot) ? trim(memCfg.mascot) : isValidMascot(cfg.mascot) ? trim(cfg.mascot) : 'crab';
    nextCfg.features = withFeat(cfg, 'mascot', true);
    restoredKeys.push('mascot', 'features.mascot');
  } else if (id === 'ai') {
    restoreKeys(['thoughtTranslate', 'thoughtTrigger', 'thoughtView']);
    nextCfg.features = withFeat(cfg, 'ai', true);
    restoredKeys.push('features.ai');
    if (has(memSide, 'suggesterEnabled')) patchSidecar(roots, SUGG_FILE, writes, (c) => { c.enabled = Boolean(memSide.suggesterEnabled); });
    if (trim(memSide.thoughtMode) && memSide.thoughtMode !== 'off') patchSidecar(roots, THOUGHT_FILE, writes, (c) => { c.mode = memSide.thoughtMode; });
  } else if (id === 'wallpaper') {
    nextCfg.features = withFeat(cfg, 'wallpaper', true);
    restoredKeys.push('features.wallpaper');
    if (has(memSide, 'wallpaperEnabled')) patchFiles(findWpConfigs(roots, opts), WP_FILE, writes, (c) => { c.enabled = Boolean(memSide.wallpaperEnabled); });
  }

  if (!emb) nextCfg.hiddenDockTabs = normHiddenTabs(cfg.hiddenDockTabs, (s) => s.delete(id));
  delete mem.modules[id];
  for (const d of childDlcs(id)) delete mem.sleepingDlcs[d];
  if (wakeDlc?.id) {
    delete mem.disabledDlcs[wakeDlc.id];
    delete mem.sleepingDlcs[wakeDlc.id];
  }
  writeState(root, memPath, mem, nextCfg, writes);
  clearUndo(root, id);
  return { ok: true, moduleId: id, config: nextCfg, restoredKeys, memoryRestored: Boolean(memEntry) };
}

export const enableModule = (baseDir, moduleId, currentCfg = null, opts = {}) => enableMod(baseDir, moduleId, currentCfg, opts);

export function setModuleDlcEnabled(baseDir, dlcId, enabled, currentCfg = null, opts = {}) {
  const id = trim(dlcId);
  if (!id || typeof enabled !== 'boolean') throw modErr('INVALID_DLC', 'A valid DLC id and a boolean enabled flag are required');
  const { root, memPath, cfg, mem } = loadState(baseDir, currentCfg, opts);
  const pack = findDlc(opts.installedDlcs, id);
  if (!has(DLC_PARENTS, id)) {
    if (!pack) throw modErr('DLC_NOT_INSTALLED', 'The requested DLC is not installed');
    if (!isDlcKind(pack.kind)) throw modErr('INVALID_DLC', `Unsupported DLC paradigm kind: ${String(pack.kind || 'unknown')}`);
  }
  const status = dlcStatus(id, cfg, mem, opts.installedDlcs, pack);
  if (!status.installed) throw modErr('DLC_NOT_INSTALLED', 'The requested DLC is not installed');
  if (enabled && status.corrupted) throw modErr('DLC_CORRUPTED', 'The requested DLC is corrupted and must be reinstalled');
  const { parentModule, kind } = status;
  if (enabled && isManageableParent(parentModule) && !moduleEnabled(parentModule, cfg)) {
    const res = enableMod(baseDir, parentModule, cfg, opts, { id, as3d: id === 'periodic-keyboard-3d' });
    return { ...res, id, kind, enabled: true, disabled: false, sleeping: false, autoEnabledParent: parentModule };
  }
  const nextCfg = { ...cfg }, isKbd3d = id === 'periodic-keyboard-3d' && parentModule === 'periodicModelPicker';
  const themeTid = kind === 'theme' ? resolveThemeIdFromPackId(id, pack) : id;
  if (enabled) {
    delete mem.disabledDlcs[id];
    delete mem.sleepingDlcs[id];
    if (isKbd3d) nextCfg.periodicModelPicker = 'keyboard3d';
    else if (kind === 'theme') nextCfg.themeId = themeTid;
  } else {
    mem.disabledDlcs[id] = true;
    if (isKbd3d && cfg.periodicModelPicker === 'keyboard3d') nextCfg.periodicModelPicker = 'standard';
    else if (kind === 'theme' && (cfg.themeId === themeTid || cfg.themeId === id)) nextCfg.themeId = 'classic';
  }
  writeState(root, memPath, mem, nextCfg);
  return { ok: true, ...dlcStatus(id, nextCfg, mem, opts.installedDlcs, pack), config: nextCfg };
}

export function undoModuleDisable(baseDir, undoToken, currentCfg = null, opts = {}) {
  const { root, snapDir, memPath } = resolveDirs(baseDir, opts);
  const undo = undos.get(undoToken);
  if (!undo || undo.root !== root || undo.expiresAt <= Date.now()) throw modErr('INVALID_UNDO_TOKEN', 'The undo token is invalid or expired');
  const { moduleId, prevConfigPatch, prevSleepingDlcs, prevModule, sidecars } = undo;
  const nextCfg = readMainCfg(root, currentCfg), mem = readMem(root, snapDir, memPath);
  if (!has(EMBEDDED_MODULES, moduleId)) {
    nextCfg.hiddenDockTabs = normHiddenTabs(nextCfg.hiddenDockTabs, (s) => (prevConfigPatch.hidden ? s.add(moduleId) : s.delete(moduleId)));
  }
  for (const [k, v] of Object.entries(prevConfigPatch)) {
    if (k === 'hidden') continue;
    if (k === 'featuresWallpaper' || k === 'featuresMascot') {
      const featKey = k === 'featuresWallpaper' ? 'wallpaper' : 'mascot';
      nextCfg.features = { ...nextCfg.features };
      if (v === undefined) delete nextCfg.features[featKey];
      else nextCfg.features[featKey] = v;
    } else if (k === 'featuresAi') nextCfg.features = withFeat(nextCfg, 'ai', true);
    else if (v === undefined) delete nextCfg[k];
    else nextCfg[k] = v;
  }
  for (const d of childDlcs(moduleId)) {
    if (prevSleepingDlcs[d]) mem.sleepingDlcs[d] = prevSleepingDlcs[d];
    else delete mem.sleepingDlcs[d];
  }
  if (prevModule) mem.modules[moduleId] = prevModule;
  else delete mem.modules[moduleId];
  const writes = [];
  for (const [fp, val, field = 'enabled'] of sidecars) {
    const doc = readJson(fp, path.basename(fp));
    if (!doc) continue;
    if (val === undefined) delete doc[field];
    else doc[field] = val;
    writes.push([fp, doc]);
  }
  writeState(root, memPath, mem, nextCfg, writes);
  delUndo(undoToken);
  return { ok: true, moduleId, enabled: moduleEnabled(moduleId, nextCfg), config: nextCfg };
}

/** 卸载 wallpaper-scene-engine DLC 时安全清理场景缓存并将 scene/bakedScene 槽位回退为内置默认壁纸。绝不触碰 Steam 与原图。 */
export function cleanupWallpaperSceneDlcOnUninstall(baseDir, opts = {}) {
  const { root, configDir } = resolveDirs(baseDir, opts);
  const dlcRoot = resOpt(opts?.dlcDir) || path.join(root, 'dlc');
  if (fs.existsSync(dlcRoot)) noSym(dlcRoot, 'dlc directory');
  const clearPairs = [
    [dlcRoot, path.join(dlcRoot, 'wallpaper-scene-engine', 'rendered-cache')],
    [root, path.join(root, '.cache', 'scene')],
    ...(configDir !== root ? [[configDir, path.join(configDir, '.cache', 'scene')]] : []),
  ];
  const clearedCaches = clearPairs.filter(([r, t]) => rmCacheSafe(r, t)).map(([, t]) => t);
  const revertedSlots = [], updatedConfigPaths = [];
  for (const wpPath of findWpConfigs(getRoots(configDir, root, opts), opts)) {
    const wpCfg = readJson(wpPath, WP_FILE);
    if (!wpCfg) continue;
    let touched = false;
    if (isObj(wpCfg.slots)) {
      for (const slotKey of ['dark', 'light']) {
        const slot = wpCfg.slots[slotKey];
        if (!isSceneSlot(slot)) continue;
        slot.source = { kind: 'builtin', builtinId: 'obsidian-caustics' };
        if (isSceneMedia(slot.mediaType)) delete slot.mediaType;
        delete slot.bakedScene;
        revertedSlots.push(slotKey);
        touched = true;
      }
    }
    if (isSceneMedia(wpCfg.mediaType) || wpCfg.bakedScene === true) {
      wpCfg.mediaType = wpCfg.mediaPath = '';
      if (has(wpCfg, 'path')) wpCfg.path = '';
      delete wpCfg.bakedScene;
      touched = true;
    }
    if (touched) {
      writeJson(wpPath, wpCfg, WP_FILE);
      updatedConfigPaths.push(wpPath);
    }
  }
  return { ok: true, clearedCaches, revertedSlots, updatedConfigPaths };
}
