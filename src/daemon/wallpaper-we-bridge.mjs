// Obsidian Prism Wallpaper Engine 原版定向控制桥、本机环境自动发现与离屏录制流水线（0 外部依赖）
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { assertNotSymlinkSync, writeFileAtomicSync } from './fs-atomic.mjs';
import { splitRawPropertyBatches } from './wallpaper-we-vdf.mjs';
import {
  WE_CONTROL_CHAR_RE, detectWeEnvironment, getDefaultBaseDir, resolveDlcDir, isPlainObject, runExecWeFile,
} from './wallpaper-we-env.mjs';
import { cleanupAllSceneWindows } from './wallpaper-scene-ledger.mjs';
import {
  buildFfmpegCaptureArgs, createWeRecorder, parseFfmpegProgressSeconds, removeSafeDirSync,
} from './wallpaper-we-recorder.mjs';
export { buildFfmpegCaptureArgs, parseFfmpegProgressSeconds } from './wallpaper-we-recorder.mjs';
export {
  detectWeEnvironment, parseSteamLibraryFoldersForApp, parseRegQueryValue, resolveWeExeCandidate,
  readWeVersion, detectRunningWeProcessPath, detectWeFromSteamLibraries,
  detectFfmpegExecutable, probeFfmpegCapabilities,
} from './wallpaper-we-env.mjs';

export const DEFAULT_WE_WINDOW_TITLE = 'ObsidianPrismScene';
export const DEFAULT_OFFSCREEN_WINDOW_POS = -32000;
export const FORBIDDEN_GLOBAL_WE_COMMANDS = new Set(['pause', 'play', 'stop', 'mute', 'unmute']);
export const WORKSHOP_ID_RE = /^\d{1,20}$/;

const FORBIDDEN_OBJ_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const BLOCKED_PROP_KEY_RE = /[\x00-\x1f\x7f"']|RAW~\(|\)~END|<(?:img|a\b|script|style|iframe|br|div|span)|^imgsrc(?:file|https?)/i;
const MAX_PROPS_BYTES = 256 * 1024;
const DEFAULT_EXEC_TIMEOUT_MS = 10000;
const DEFAULT_BATCH_RAW_LIMIT = 1000;
const DEFAULT_BATCH_DELAY_MS = 120;

const clampInt = (val, min, max, fb) => (Number.isFinite(Number(val)) ? Math.max(min, Math.min(max, Math.round(Number(val)))) : fb);

function sanitizeJsonValue(val, depth = 0, isPropsRoot = false) {
  if (depth > 8) return null;
  if (val === null || typeof val === 'boolean') return val;
  if (typeof val === 'string') return val.replace(/[\x00-\x1f\x7f]/g, '').replace(/RAW~\(|\)~END/g, '');
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (Array.isArray(val)) return val.map((item) => sanitizeJsonValue(item, depth + 1, false));
  if (isPlainObject(val)) {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (FORBIDDEN_OBJ_KEYS.has(k) || BLOCKED_PROP_KEY_RE.test(k) || v === undefined) continue;
      if (isPropsRoot && k.length > 64) continue;
      out[k] = sanitizeJsonValue(v, depth + 1, false);
    }
    return out;
  }
  return undefined;
}

function sanitizePropertiesObject(props) {
  if (props === undefined || props === null) return {};
  if (!isPlainObject(props)) throw new TypeError('Scene properties must be a plain object');
  const clean = sanitizeJsonValue(props, 0, true);
  return isPlainObject(clean) ? clean : {};
}

function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`;
  const keys = Object.keys(value).filter((k) => !FORBIDDEN_OBJ_KEYS.has(k) && value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

export function computePropertiesHash(props) {
  const clean = props == null ? {} : sanitizePropertiesObject(props);
  return crypto.createHash('sha256').update(canonicalStringify(clean)).digest('hex').slice(0, 12);
}

export function assertValidWorkshopId(workshopId) {
  const id = String(workshopId ?? '').trim();
  if (!WORKSHOP_ID_RE.test(id)) throw new Error(`Invalid Steam Workshop ID: "${id}"`);
  return id;
}

export function sanitizeWindowTitle(windowTitle = DEFAULT_WE_WINDOW_TITLE) {
  const title = String(windowTitle ?? DEFAULT_WE_WINDOW_TITLE).trim();
  if (!title || title.length > 128 || WE_CONTROL_CHAR_RE.test(title) || /["'`]/.test(title)) {
    throw new Error('Invalid Wallpaper Engine window title');
  }
  return title;
}

// 严格拦截全局桌面壁纸控制指令并要求定向窗口参数，杜绝串改用户桌面壁纸
export function assertSafeWeArgs(args) {
  if (!Array.isArray(args) || args.length === 0) throw new Error('Wallpaper Engine CLI args must be a non-empty array');
  let controlCmd = ''; let hasLocation = false; let hasPlayInWindow = false;
  for (let i = 0; i < args.length; i += 1) {
    const token = String(args[i] ?? '');
    if (WE_CONTROL_CHAR_RE.test(token)) throw new Error('Wallpaper Engine CLI arg contains illegal control characters');
    const lower = token.trim().toLowerCase();
    if (FORBIDDEN_GLOBAL_WE_COMMANDS.has(lower)) throw new Error(`Forbidden global Wallpaper Engine command rejected: "${token}"`);
    if (lower === '-control') {
      const next = String(args[i + 1] ?? '').trim();
      if (!next || FORBIDDEN_GLOBAL_WE_COMMANDS.has(next.toLowerCase())) throw new Error(`Forbidden global Wallpaper Engine command rejected: "${next}"`);
      controlCmd = next.toLowerCase();
    } else if (lower === '-location') hasLocation = Boolean(String(args[i + 1] ?? '').trim());
    else if (lower === '-playinwindow') hasPlayInWindow = Boolean(String(args[i + 1] ?? '').trim());
  }
  if (!controlCmd) throw new Error('Wallpaper Engine CLI invocation must specify an explicit -control command');
  if (controlCmd === 'openwallpaper' && !hasPlayInWindow) throw new Error('openWallpaper must specify -playInWindow to avoid altering desktop wallpaper');
  if ((controlCmd === 'applyproperties' || controlCmd === 'closewallpaper') && !hasLocation) throw new Error(`${controlCmd} must specify -location to target only the isolated window`);
  return args;
}

export function buildOpenWallpaperArgs({
  projectJsonPath, windowTitle = DEFAULT_WE_WINDOW_TITLE, width = 1920, height = 1080, borderless = true, activate = false,
  x, y, edgePosition = false, skipPosition = false,
} = {}) {
  const filePath = typeof projectJsonPath === 'string' ? projectJsonPath.trim() : '';
  if (!filePath || WE_CONTROL_CHAR_RE.test(filePath)) throw new Error('projectJsonPath must be a valid non-empty file path');
  const safeW = clampInt(width, 160, 7680, 1920), safeH = clampInt(height, 90, 4320, 1080);
  const args = [
    '-control', 'openWallpaper', '-file', filePath, '-playInWindow', sanitizeWindowTitle(windowTitle),
    '-width', String(safeW), '-height', String(safeH),
    '-borderless', borderless ? 'true' : 'false',
  ];
  // 无值 -activate 开关：仅显式激活时附加，绝不回传 'true'/'false' 值污染 WE CLI
  if (activate === true) args.push('-activate');
  const hasX = x !== undefined && x !== null && x !== '' && Number.isFinite(Number(x));
  const hasY = y !== undefined && y !== null && y !== '' && Number.isFinite(Number(y));
  if (skipPosition !== true) {
    let px; let py;
    if (hasX || hasY) {
      px = hasX ? clampInt(x, -32768, 32768, DEFAULT_OFFSCREEN_WINDOW_POS) : DEFAULT_OFFSCREEN_WINDOW_POS;
      py = hasY ? clampInt(y, -32768, 32768, DEFAULT_OFFSCREEN_WINDOW_POS) : DEFAULT_OFFSCREEN_WINDOW_POS;
    } else if (edgePosition === true) { px = safeW - 1; py = safeH - 1; }
    else { px = DEFAULT_OFFSCREEN_WINDOW_POS; py = DEFAULT_OFFSCREEN_WINDOW_POS; }
    args.push('-x', String(px), '-y', String(py));
  }
  return assertSafeWeArgs(args);
}

export function buildApplyPropertiesArgs({ windowTitle = DEFAULT_WE_WINDOW_TITLE, properties = {} } = {}) {
  const cleanProps = sanitizePropertiesObject(properties);
  return assertSafeWeArgs(['-control', 'applyProperties', '-location', sanitizeWindowTitle(windowTitle), '-properties', `RAW~(${JSON.stringify(cleanProps)})~END`]);
}

export function buildCloseWallpaperArgs({ windowTitle = DEFAULT_WE_WINDOW_TITLE } = {}) {
  return assertSafeWeArgs(['-control', 'closeWallpaper', '-location', sanitizeWindowTitle(windowTitle)]);
}

export async function execWeCommand(weExe, args, opts = {}) {
  assertSafeWeArgs(args);
  const exePath = typeof weExe === 'string' ? weExe.trim() : '';
  if (!exePath || WE_CONTROL_CHAR_RE.test(exePath)) throw new Error('Wallpaper Engine executable path is missing');
  const execFileImpl = typeof opts.execFileImpl === 'function' ? opts.execFileImpl : execFile;
  const runBatch = (batchArgs) => {
    const hasRaw = batchArgs.some((a) => String(a).startsWith('RAW~(') && String(a).endsWith(')~END'));
    const verbatim = process.platform === 'win32' && hasRaw;
    const finalArgs = verbatim ? batchArgs.map((a) => (!String(a).startsWith('RAW~(') && /\s/.test(String(a)) ? `"${a}"` : a)) : batchArgs;
    return runExecWeFile(execFileImpl, exePath, finalArgs, { timeout: opts.timeoutMs || DEFAULT_EXEC_TIMEOUT_MS, windowsHide: true, ...(verbatim ? { windowsVerbatimArguments: true } : {}) });
  };
  const pIdx = args.findIndex((a) => String(a) === '-properties');
  const rawArg = pIdx >= 0 ? String(args[pIdx + 1] ?? '') : '';
  const batchLimit = clampInt(opts.batchRawLimit, 64, 1500, DEFAULT_BATCH_RAW_LIMIT);
  const batchDelayMs = clampInt(opts.batchDelayMs, 0, 2000, DEFAULT_BATCH_DELAY_MS);
  if (rawArg.startsWith('RAW~(') && rawArg.endsWith(')~END') && rawArg.length > batchLimit) {
    const batches = splitRawPropertyBatches(JSON.parse(rawArg.slice(5, -5)), batchLimit);
    if (batches.length === 0) return { stdout: '', stderr: '' };
    let last = { stdout: '', stderr: '' };
    for (let i = 0; i < batches.length; i += 1) {
      if (i > 0 && batchDelayMs > 0) await new Promise((r) => setTimeout(r, batchDelayMs));
      const subArgs = args.slice(); subArgs[pIdx + 1] = `RAW~(${JSON.stringify(batches[i])})~END`;
      last = await runBatch(subArgs);
    }
    return last;
  }
  return runBatch(args);
}

function resolvePropsFilePath(workshopId, opts = {}) {
  const id = assertValidWorkshopId(workshopId);
  const baseDir = typeof opts.baseDir === 'string' && opts.baseDir.trim()
    ? path.resolve(opts.baseDir.trim()) : getDefaultBaseDir(opts.homeDir || os.homedir());
  const propsDir = path.join(baseDir, 'we-scene-props');
  return { id, propsDir, filePath: path.join(propsDir, `${id}.json`) };
}

export function loadSceneProperties(workshopId, opts = {}) {
  const { filePath } = resolvePropsFilePath(workshopId, opts);
  try {
    const st = assertNotSymlinkSync(filePath, 'scene properties file');
    if (!st || !st.isFile() || st.size > MAX_PROPS_BYTES) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').trim());
    if (!isPlainObject(parsed)) return {};
    const payload = isPlainObject(parsed.properties) && Object.keys(parsed).every((k) => ['workshopId', 'properties', 'updatedAt'].includes(k))
      ? parsed.properties : parsed;
    return sanitizePropertiesObject(payload);
  } catch { return {}; }
}

export function saveSceneProperties(workshopId, props, opts = {}) {
  const { id, propsDir, filePath } = resolvePropsFilePath(workshopId, opts);
  const clean = sanitizePropertiesObject(props);
  fs.mkdirSync(propsDir, { recursive: true, mode: 0o700 });
  assertNotSymlinkSync(propsDir, 'scene properties dir');
  writeFileAtomicSync(filePath, `${JSON.stringify(clean, null, 2)}\n`, { mode: 0o600 });
  return { ok: true, workshopId: id, path: filePath, properties: clean, hash: computePropertiesHash(clean) };
}

function readProjectDefaultProperties(projectJsonPath, readFileFn) {
  const defaults = {}; const schema = {};
  if (typeof projectJsonPath !== 'string' || !projectJsonPath.trim()) return { defaults, schema };
  try {
    const rawProps = JSON.parse(String(readFileFn(projectJsonPath.trim(), 'utf8') || '').replace(/^\uFEFF/, '').trim())?.general?.properties;
    if (!isPlainObject(rawProps)) return { defaults, schema };
    for (const [key, def] of Object.entries(rawProps)) {
      if (FORBIDDEN_OBJ_KEYS.has(key) || !isPlainObject(def)) continue;
      schema[key] = sanitizeJsonValue(def, 0);
      if (def.value !== undefined) defaults[key] = sanitizeJsonValue(def.value, 0);
    }
  } catch {}
  return { defaults, schema };
}

export function createWeBridgeService(opts = {}) {
  const baseDir = typeof opts.baseDir === 'string' && opts.baseDir.trim()
    ? path.resolve(opts.baseDir.trim()) : getDefaultBaseDir(opts.homeDir || os.homedir());
  const dlcDir = resolveDlcDir({ ...opts, baseDir });
  const defaultTitle = sanitizeWindowTitle(opts.windowTitle || DEFAULT_WE_WINDOW_TITLE);
  const warmupMs = clampInt(opts.warmupMs, 0, 15000, 800);
  const execFileImpl = typeof opts.execFileImpl === 'function' ? opts.execFileImpl : execFile;
  const spawnImpl = typeof opts.spawnImpl === 'function' ? opts.spawnImpl : spawn;
  const existsFn = typeof opts.existsSync === 'function' ? opts.existsSync : fs.existsSync;
  const readFileFn = typeof opts.readFileSync === 'function' ? opts.readFileSync : fs.readFileSync;
  const renderedCacheDir = path.join(dlcDir, 'wallpaper-scene-engine', 'rendered-cache');

  let cachedEnv = null; let envCachedAt = 0; let envInFlight = null;
  const envCacheTtlMs = clampInt(opts.envCacheTtlMs, 0, 300000, 30000);
  const debounceBuckets = new Map();
  let propEpoch = 0;
  const inflightPropTasks = new Set();

  async function detectEnvironment(forceOrOpts = false) {
    const forceRefresh = forceOrOpts === true || Boolean(isPlainObject(forceOrOpts) && (forceOrOpts.forceRefresh === true || forceOrOpts.force === true));
    if (!forceRefresh && cachedEnv && Date.now() - envCachedAt < envCacheTtlMs) return cachedEnv;
    if (!forceRefresh && envInFlight) return envInFlight;
    const request = typeof opts.detectEnvironmentImpl === 'function'
      ? Promise.resolve(opts.detectEnvironmentImpl({ forceRefresh }))
      : detectWeEnvironment({
        platform: opts.platform, execFileImpl, existsSync: existsFn, readFileSync: readFileFn,
        env: opts.env, dlcDir, baseDir, ffmpegExe: opts.ffmpegExe,
      });
    envInFlight = request;
    try {
      const result = await request;
      cachedEnv = result;
      envCachedAt = Date.now();
      return result;
    } finally {
      if (envInFlight === request) envInFlight = null;
    }
  }

  function getSceneProperties(workshopId, projectJsonPath) {
    const id = assertValidWorkshopId(workshopId);
    const saved = loadSceneProperties(id, { baseDir });
    const { defaults, schema } = readProjectDefaultProperties(projectJsonPath, readFileFn);
    const merged = { ...defaults, ...saved };
    return { ok: true, workshopId: id, defaults, saved, properties: merged, schema, hash: computePropertiesHash(merged) };
  }

  const saveProps = (workshopId, props) => saveSceneProperties(workshopId, props, { baseDir });

  function applyPropertiesDebounced(workshopId, props, { delayMs = 100, persist = false, windowTitle } = {}) {
    const id = workshopId != null && String(workshopId).trim() !== '' ? assertValidWorkshopId(workshopId) : 'default';
    const cleanProps = sanitizePropertiesObject(props);
    const targetTitle = sanitizeWindowTitle(windowTitle || defaultTitle);
    const waitMs = clampInt(delayMs, 0, 5000, 100);
    const bucketKey = `${id}::${targetTitle}`;
    const capturedEpoch = propEpoch;
    let bucket = debounceBuckets.get(bucketKey);
    if (!bucket) { bucket = { timer: null, pendingProps: {}, mergedCount: 0, persist: false, waiters: [] }; debounceBuckets.set(bucketKey, bucket); }
    Object.assign(bucket.pendingProps, cleanProps);
    bucket.mergedCount += 1;
    if (persist) bucket.persist = true;
    if (bucket.timer) clearTimeout(bucket.timer);

    return new Promise((resolve) => {
      bucket.waiters.push(resolve);
      bucket.timer = setTimeout(() => {
        debounceBuckets.delete(bucketKey);
        const snapshotProps = { ...bucket.pendingProps };
        const { mergedCount, persist: shouldPersist } = bucket;
        const waiters = bucket.waiters.slice();
        const cancelledResult = () => ({ ok: false, cancelled: true, workshopId: id, properties: snapshotProps, mergedCount });
        const task = (async () => {
          let result;
          try {
            if (capturedEpoch !== propEpoch) {
              result = cancelledResult();
            } else {
              if (shouldPersist && WORKSHOP_ID_RE.test(id)) {
                saveSceneProperties(id, { ...loadSceneProperties(id, { baseDir }), ...snapshotProps }, { baseDir });
              }
              const envInfo = await detectEnvironment(false);
              if (capturedEpoch !== propEpoch) {
                result = cancelledResult();
              } else if (!envInfo?.supported || !envInfo?.weExe) {
                result = { ok: false, error: 'we_not_found', workshopId: id, properties: snapshotProps, mergedCount };
              } else {
                const args = buildApplyPropertiesArgs({ windowTitle: targetTitle, properties: snapshotProps });
                if (capturedEpoch !== propEpoch) {
                  result = cancelledResult();
                } else {
                  await execWeCommand(envInfo.weExe, args, { execFileImpl });
                  result = { ok: true, workshopId: id, windowTitle: targetTitle, properties: snapshotProps, mergedCount, args };
                }
              }
            }
          } catch (err) {
            result = capturedEpoch !== propEpoch
              ? cancelledResult()
              : {
                  ok: false, error: err?.message || String(err), code: err?.code ?? null,
                  stderr: typeof err?.stderr === 'string' ? err.stderr.slice(-400) : '',
                  workshopId: id, properties: snapshotProps, mergedCount,
                };
          }
          for (const fn of waiters) fn(result);
        })().finally(() => {
          inflightPropTasks.delete(task);
        });
        inflightPropTasks.add(task);
      }, waitMs);
    });
  }

  async function closeSceneWindow(windowTitle = defaultTitle, closeOpts = {}) {
    const targetTitle = sanitizeWindowTitle(windowTitle || defaultTitle);
    const envInfo = await detectEnvironment(false);
    if (!envInfo?.supported || !envInfo?.weExe) return { ok: true, closed: false, windowTitle: targetTitle, reason: 'we_not_found' };
    const args = buildCloseWallpaperArgs({ windowTitle: targetTitle });
    const timeoutMs = clampInt(closeOpts?.timeoutMs, 100, 10000, 2500);
    await execWeCommand(envInfo.weExe, args, { execFileImpl, timeoutMs });
    return { ok: true, closed: true, windowTitle: targetTitle, args };
  }

  const recorder = createWeRecorder({
    renderedCacheDir, defaultTitle, warmupMs, execFileImpl, spawnImpl, detectEnvironment,
    assertValidWorkshopId, sanitizePropertiesObject, computePropertiesHash, sanitizeWindowTitle,
    execWeCommand, buildOpenWallpaperArgs, buildApplyPropertiesArgs, buildCloseWallpaperArgs,
  });

  async function cleanupForUninstall({ clearProps = false } = {}) {
    propEpoch += 1;
    for (const [key, bucket] of debounceBuckets.entries()) {
      if (bucket.timer) clearTimeout(bucket.timer);
      for (const fn of bucket.waiters) fn({ ok: false, cancelled: true });
      debounceBuckets.delete(key);
    }
    if (inflightPropTasks.size > 0) {
      await Promise.allSettled([...inflightPropTasks]);
    }
    const cancelRes = await recorder.cancelRender();
    let closedWindow = false;
    try { closedWindow = Boolean((await closeSceneWindow(defaultTitle))?.closed); } catch {}
    const ledgerCleanup = await cleanupAllSceneWindows({ weExe: (await detectEnvironment(false))?.weExe || '' }).catch(() => null);
    const removedCacheDir = removeSafeDirSync(renderedCacheDir, 'render cache dir');
    const removedPropsDir = clearProps ? removeSafeDirSync(path.join(baseDir, 'we-scene-props'), 'scene properties dir') : false;
    return { ok: true, cancelledRender: Boolean(cancelRes?.cancelled), closedWindow, removedCacheDir, removedPropsDir, ledgerCleanup };
  }

  return {
    detectEnvironment, getSceneProperties, saveSceneProperties: saveProps, applyPropertiesDebounced,
    computePropertiesHash,
    startSceneRender: recorder.startSceneRender,
    getRenderStatus: recorder.getRenderStatus,
    waitForRender: recorder.waitForRender,
    cancelRender: recorder.cancelRender,
    closeSceneWindow, cleanupForUninstall,
  };
}
