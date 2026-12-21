// Single-master Prism liveness signal & Borealis preset mirror for standalone coexistence
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assertNotSymlinkSync, writeFileAtomicSync } from './fs-atomic.mjs';
import fsSafe from '../utils/fs-safe.cjs';
import { PKG_VERSION } from './constants.mjs';

const VALID_BOREALIS_PRESETS = new Set(['terracotta', 'porcelain', 'lilac_mint', 'deep_night']);
const MASTER_SIGNAL_NAME = '.obsidian-prism-master.json';
const BOREALIS_CFG_NAME = 'borealis-config.json';
const STATE_LIMIT = 64 * 1024;
const HEARTBEAT_MS = 60_000;
const LEASE_MS = 3 * HEARTBEAT_MS;

function resolveGeminiConfigDir(opts = {}) {
  const homeDir = opts.homeDir || os.homedir();
  const raw = typeof opts.geminiConfigDir === 'string' && opts.geminiConfigDir.trim()
    ? path.resolve(opts.geminiConfigDir.trim())
    : path.join(path.resolve(homeDir), '.gemini', 'config');
  const dir = fsSafe.resolveTrustedWindowsGeminiRootJunction(raw, { homeDir }) || raw;
  assertNotSymlinkSync(dir, 'gemini config dir');
  return dir;
}

function readThemeState(target, label) {
  assertNotSymlinkSync(target, label);
  if (!fs.existsSync(target)) return null;
  const raw = JSON.parse(fsSafe.readBoundedRegularFileSync(target, STATE_LIMIT).toString('utf8').replace(/^\uFEFF/, ''));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('invalid_theme_state');
  return raw;
}

export function readActivePrismMasterSignal(opts = {}) {
  try {
    const target = path.join(resolveGeminiConfigDir(opts), MASTER_SIGNAL_NAME);
    const data = readThemeState(target, 'prism master signal');
    if (data?.master !== 'obsidian-prism' || data.active !== true || !data.instanceId) return null;
    return Date.parse(data.expiresAt) > (opts.now ?? Date.now()) ? data : null;
  } catch {
    return null;
  }
}

export function writePrismMasterSignal(opts = {}) {
  const { instanceId, renew = false, now = Date.now() } = opts;
  if (typeof instanceId !== 'string' || !instanceId) return { ok: false };
  try {
    const dir = resolveGeminiConfigDir(opts);
    if (!fs.existsSync(dir)) return { ok: false, skipped: true };
    const target = path.join(dir, MASTER_SIGNAL_NAME);
    assertNotSymlinkSync(target, 'prism master signal');
    if (renew) {
      const previous = readThemeState(target, 'prism master signal');
      if (previous?.instanceId !== instanceId) return { ok: false, skipped: true };
    }
    const payload = {
      master: 'obsidian-prism',
      active: opts.active !== false,
      instanceId,
      pid: opts.pid ?? process.pid,
      version: opts.version || PKG_VERSION,
      themeId: typeof opts.themeId === 'string' ? opts.themeId : 'classic',
      updatedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + LEASE_MS).toISOString(),
    };
    writeFileAtomicSync(target, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
    return { ok: true, path: target, payload };
  } catch {
    return { ok: false };
  }
}

export function clearPrismMasterSignal(opts = {}) {
  try {
    const dir = resolveGeminiConfigDir(opts);
    const target = path.join(dir, MASTER_SIGNAL_NAME);
    const previous = readThemeState(target, 'prism master signal');
    if (!opts.instanceId || previous?.instanceId !== opts.instanceId || previous.master !== 'obsidian-prism') {
      return { ok: true, removed: false };
    }
    fs.unlinkSync(target);
    return { ok: true, removed: true, path: target };
  } catch {
    return { ok: false };
  }
}

export function startPrismMasterSignal(readThemeId, opts = {}) {
  const instanceId = randomUUID();
  let themeId = readThemeId() || 'classic';
  if (!writePrismMasterSignal({ ...opts, instanceId, themeId }).ok) return null;
  const refresh = (nextTheme, heartbeat = false) => {
    const next = nextTheme || 'classic';
    if (!heartbeat && themeId === next) return;
    themeId = next;
    writePrismMasterSignal({ ...opts, instanceId, themeId, renew: true });
  };
  const timer = setInterval(() => refresh(readThemeId(), true), HEARTBEAT_MS);
  timer.unref();
  return {
    refresh,
    writePreset(preset) {
      if (readActivePrismMasterSignal(opts)?.instanceId !== instanceId) return { ok: false, skipped: true };
      return writeSharedBorealisPreset(preset, opts);
    },
    stop() {
      clearInterval(timer);
      clearPrismMasterSignal({ ...opts, instanceId });
    },
  };
}

export function readSharedBorealisConfig(opts = {}) {
  try {
    const dir = resolveGeminiConfigDir(opts);
    const target = path.join(dir, BOREALIS_CFG_NAME);
    const raw = readThemeState(target, 'borealis shared config');
    if (!raw) return null;
    const preset = typeof raw.homePreset === 'string' ? raw.homePreset.trim()
      : (typeof raw.borealisHomePreset === 'string' ? raw.borealisHomePreset.trim() : '');
    return {
      homePreset: VALID_BOREALIS_PRESETS.has(preset) ? preset : null,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
      source: typeof raw.source === 'string' ? raw.source : '',
    };
  } catch {
    return null;
  }
}

export function writeSharedBorealisPreset(preset, opts = {}) {
  const clean = typeof preset === 'string' ? preset.trim() : '';
  if (!VALID_BOREALIS_PRESETS.has(clean)) return { ok: false, error: 'invalid_preset' };
  try {
    const dir = resolveGeminiConfigDir(opts);
    if (!fs.existsSync(dir)) return { ok: false, skipped: true };
    const target = path.join(dir, BOREALIS_CFG_NAME);
    const prev = readThemeState(target, 'borealis shared config');
    const next = {
      ...prev,
      homePreset: clean,
      borealisHomePreset: clean,
      source: 'obsidian-prism',
      updatedAt: new Date().toISOString(),
    };
    const content = JSON.stringify(next, null, 2) + '\n';
    if (Buffer.byteLength(content) > STATE_LIMIT) return { ok: false, error: 'shared_config_too_large' };
    writeFileAtomicSync(target, content, { mode: 0o600 });
    return { ok: true, path: target, homePreset: clean };
  } catch {
    return { ok: false };
  }
}
