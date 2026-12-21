// 桌宠羁绊与 18 项图鉴磁盘持久化存储（~/.gemini/config/obsidian-prism-mascot-bond.json）
// 跨 Antigravity 随机本地端口重启与多窗口单调合并，零外部依赖、原子写入、符号链接拒绝
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { assertNotSymlinkSync, writeFileAtomicSync } from './fs-atomic.mjs';

const require = createRequire(import.meta.url);
const { resolveTrustedWindowsGeminiRootJunction } = require('../utils/fs-safe.cjs');

export const MASCOT_BOND_FILENAME = 'obsidian-prism-mascot-bond.json';
const MAX_BOND_FILE_BYTES = 128 * 1024;
const MAX_XP = 1000000;
const MAX_COUNT = 1000000;
const PET_SPECIES = Object.freeze(['clawd', 'cat', 'dragon', 'whale']);
const PET_SET = new Set(PET_SPECIES);
const CODEX_SPECIES_MAP = Object.freeze({
  poke: null,
  pet: null,
  feed_donut: null,
  feed_coffee: null,
  sleep_wake: null,
  tower_stack: null,
  toss_angry: null,
  chroma_cat: Object.freeze(['cat']),
  typing_punct: null,
  send_salute: null,
  slash_theater: null,
  camp_handoff: null,
  code_copied: null,
  ripple_gaze: null,
  task_complete: null,
  files_changed: null,
  drag_social: null,
  mini_crabs: null,
});

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const isPlainObject = (val) => Boolean(val && typeof val === 'object' && !Array.isArray(val));
const clampInt = (val, maxVal) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(maxVal, Math.floor(num));
};

function normalizeSpecies(sp) {
  if (typeof sp !== 'string') return null;
  if (sp === 'crab') return 'clawd';
  return PET_SET.has(sp) ? sp : null;
}

export function emptyBondSnapshot() {
  return {
    v: 1,
    pets: { clawd: { xp: 0 }, cat: { xp: 0 }, dragon: { xp: 0 }, whale: { xp: 0 } },
    codex: {},
  };
}

export function sanitizeBondSnapshot(raw) {
  const out = emptyBondSnapshot();
  if (!isPlainObject(raw)) return out;
  if (isPlainObject(raw.pets)) {
    for (const sp of PET_SPECIES) {
      if (hasOwn(raw.pets, sp) && isPlainObject(raw.pets[sp])) {
        out.pets[sp].xp = clampInt(raw.pets[sp].xp, MAX_XP);
      }
    }
  }
  if (isPlainObject(raw.codex)) {
    for (const id of Object.keys(CODEX_SPECIES_MAP)) {
      if (!hasOwn(raw.codex, id)) continue;
      const rec = raw.codex[id];
      if (!isPlainObject(rec)) continue;
      const n = clampInt(rec.n, MAX_COUNT);
      const allowed = CODEX_SPECIES_MAP[id];
      const p = [];
      if (Array.isArray(rec.p)) {
        for (const item of rec.p) {
          const sp = normalizeSpecies(item);
          if (sp && (!allowed || allowed.includes(sp)) && !p.includes(sp)) p.push(sp);
        }
      }
      if (n > 0 || p.length > 0) out.codex[id] = { n, p };
    }
  }
  if (typeof raw.chroma === 'boolean') {
    out.chroma = raw.chroma;
    const ts = Number(raw.chromaUpdatedAt);
    if (Number.isFinite(ts) && ts > 0) out.chromaUpdatedAt = Math.floor(ts);
  }
  return out;
}

export function mergeBondSnapshots(baseRaw, incomingRaw) {
  const base = sanitizeBondSnapshot(baseRaw);
  const inc = sanitizeBondSnapshot(incomingRaw);
  const out = emptyBondSnapshot();
  for (const sp of PET_SPECIES) {
    out.pets[sp].xp = Math.max(base.pets[sp].xp, inc.pets[sp].xp);
  }
  for (const id of Object.keys(CODEX_SPECIES_MAP)) {
    const a = base.codex[id];
    const b = inc.codex[id];
    if (!a && !b) continue;
    const n = Math.max(a?.n || 0, b?.n || 0);
    const p = [];
    for (const sp of [...(a?.p || []), ...(b?.p || [])]) {
      if (!p.includes(sp)) p.push(sp);
    }
    if (n > 0 || p.length > 0) out.codex[id] = { n, p };
  }
  const hasA = typeof base.chroma === 'boolean';
  const hasB = typeof inc.chroma === 'boolean';
  if (hasA && hasB) {
    const tA = base.chromaUpdatedAt || 0;
    const tB = inc.chromaUpdatedAt || 0;
    if (tB >= tA) {
      out.chroma = inc.chroma;
      if (tB > 0) out.chromaUpdatedAt = tB;
    } else {
      out.chroma = base.chroma;
      if (tA > 0) out.chromaUpdatedAt = tA;
    }
  } else if (hasB) {
    out.chroma = inc.chroma;
    if (inc.chromaUpdatedAt) out.chromaUpdatedAt = inc.chromaUpdatedAt;
  } else if (hasA) {
    out.chroma = base.chroma;
    if (base.chromaUpdatedAt) out.chromaUpdatedAt = base.chromaUpdatedAt;
  }
  return out;
}

export function resolveMascotBondFilePath(opts = {}) {
  const explicit = typeof opts?.bondFile === 'string' && opts.bondFile.trim() ? opts.bondFile.trim() : '';
  if (explicit) return path.resolve(explicit);
  const dir = typeof opts?.configDir === 'string' && opts.configDir.trim()
    ? path.resolve(opts.configDir.trim())
    : path.join(os.homedir(), '.gemini', 'config');
  return path.join(dir, MASCOT_BOND_FILENAME);
}

function resolveSafeMascotBondFilePath(filePath, opts = {}) {
  const homeDir = typeof opts?.homeDir === 'string' && opts.homeDir.trim() ? opts.homeDir.trim() : undefined;
  const rawDir = path.dirname(filePath);
  const trustedDir = resolveTrustedWindowsGeminiRootJunction(rawDir, homeDir ? { homeDir } : undefined);
  return trustedDir ? path.join(trustedDir, path.basename(filePath)) : filePath;
}

function serializeSnapshot(snap) {
  return JSON.stringify(snap);
}

export function readMascotBondSync(opts = {}) {
  const filePath = resolveSafeMascotBondFilePath(resolveMascotBondFilePath(opts), opts);
  const parentDir = path.dirname(filePath);
  assertNotSymlinkSync(parentDir, 'mascot bond config directory');
  const st = assertNotSymlinkSync(filePath, 'mascot bond file');
  if (!st) return { ok: true, exists: false, snapshot: emptyBondSnapshot(), filePath };
  if (!st.isFile() || st.size > MAX_BOND_FILE_BYTES) {
    return { ok: false, code: 'invalid_bond_file', error: 'Mascot bond file is invalid or too large', snapshot: emptyBondSnapshot() };
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    const parsed = raw.trim() ? JSON.parse(raw) : null;
    return { ok: true, exists: true, snapshot: sanitizeBondSnapshot(parsed), filePath };
  } catch {
    return { ok: true, exists: true, corrupted: true, snapshot: emptyBondSnapshot(), filePath };
  }
}

export function syncMascotBondSync(incoming, opts = {}) {
  const filePath = resolveSafeMascotBondFilePath(resolveMascotBondFilePath(opts), opts);
  const parentDir = path.dirname(filePath);
  assertNotSymlinkSync(parentDir, 'mascot bond config directory');
  if (!fs.existsSync(parentDir)) fs.mkdirSync(parentDir, { recursive: true, mode: 0o700 });
  const prev = readMascotBondSync({ bondFile: filePath });
  if (!prev.ok) return prev;
  const merged = mergeBondSnapshots(prev.snapshot, incoming);
  const nextJson = serializeSnapshot(merged);
  const prevJson = prev.exists && !prev.corrupted ? serializeSnapshot(prev.snapshot) : '';
  const shouldWrite = !prev.exists || prev.corrupted || nextJson !== prevJson;
  if (shouldWrite) {
    writeFileAtomicSync(filePath, `${nextJson}\n`, { mode: 0o600 });
  }
  return { ok: true, snapshot: merged, written: shouldWrite, filePath };
}
