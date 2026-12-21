import fs from 'node:fs';
import path from 'node:path';
import fsSafe from '../utils/fs-safe.cjs';
import { createRequire } from 'node:module';
import { assertNoSymlink } from '../security/net-guard.mjs';
import { DLC_PACK_ID_RE, isWithinDir } from './dlc-integrity.mjs';

const require = createRequire(import.meta.url);
const { compareSemverCore } = require('../channels/theme-pack-reader.cjs');

const strT = (v) => (typeof v === 'string' ? v.trim() : '');

export function calcDirSizeSafe(dirPath, rootDir) {
  try {
    const st = fs.lstatSync(dirPath);
    if (st.isSymbolicLink()) return 0;
    if (st.isFile()) return st.size;
  } catch { return 0; }
  let total = 0;
  let remaining = 4096;
  const walk = (cur, depth = 0) => {
    if (depth > 12 || remaining === 0) return;
    try {
      for (const ent of fsSafe.iterateDirectorySync(cur)) {
        if (remaining === 0) return;
        remaining--;
        if (ent.isSymbolicLink()) continue;
        const abs = path.join(cur, ent.name);
        if (!isWithinDir(abs, rootDir, false)) continue;
        try {
          const st = fs.lstatSync(abs);
          if (st.isDirectory()) walk(abs, depth + 1);
          else if (st.isFile()) total += st.size;
        } catch {}
      }
    } catch {}
  };
  walk(dirPath);
  return total;
}

export const buildBuiltinCatalogPack = (bp, loc) => ({
  ...bp, version: loc?.version || bp.version, installed: Boolean(loc), installedVersion: loc?.version || null,
  removable: loc?.removable !== undefined ? Boolean(loc.removable) : Boolean(loc), mode: loc?.mode || (loc ? 'installed' : null), sizeBytes: loc?.sizeBytes || 0,
  ...(loc?.source ? { source: loc.source } : {}),
  ...(bp?.repoUrl || loc?.repoUrl || bp?.repository || loc?.repository ? { repoUrl: bp?.repoUrl || loc?.repoUrl || bp?.repository || loc?.repository } : {}),
  ...(bp?.covers || loc?.covers ? { covers: bp?.covers || loc?.covers } : {}),
  ...(loc ? { verified: loc.verified !== false, corrupted: Boolean(loc.corrupted) } : {}),
  ...(loc?.installDir ? { installDir: loc.installDir } : {}), ...(bp?.preview ? { preview: bp.preview } : {}),
});

export function mergeCatalogState(catPacks, inst, builtinCatalog) {
  const lMap = new Map(inst.map((p) => [p.id, p])), bMap = new Map(builtinCatalog.map((p) => [p.id, p]));
  const s = (a, b, c = '') => (typeof a === 'string' && a ? a : b || c), mrg = [], seen = new Set();
  for (const it of catPacks) {
    const id = strT(it?.id);
    if (!DLC_PACK_ID_RE.test(id) || id === 'classic' || seen.has(id)) continue;
    seen.add(id);
    const loc = lMap.get(id), bp = bMap.get(id), hr = it.highResource !== undefined ? Boolean(it.highResource) : (loc?.highResource ?? bp?.highResource);
    const plat = s(strT(it.platform), loc?.platform, bp?.platform), lb = it.localBridgeSupported !== undefined ? Boolean(it.localBridgeSupported) : (loc?.localBridgeSupported ?? bp?.localBridgeSupported);
    const remVer = s(it.version, loc?.version, bp?.version);
    const instVer = loc?.version || null;
    const updAvail = Boolean(loc && loc.source === 'dlc' && instVer && remVer && compareSemverCore(remVer, instVer) > 0);
    const repoUrl = s(it.repoUrl || it.repository, bp?.repoUrl || bp?.repository, loc?.repoUrl || loc?.repository);
    mrg.push({
      id, kind: s(it.kind, loc?.kind, bp?.kind || 'pack'), name: s(it.name, loc?.name, bp?.name || id),
      version: remVer, minPrismVersion: s(it.minPrismVersion, loc?.minPrismVersion, bp?.minPrismVersion),
      license: s(it.license, loc?.license, bp?.license), description: s(it.description, loc?.description, bp?.description),
      url: typeof it.url === 'string' ? it.url : '', sha256: typeof it.sha256 === 'string' ? it.sha256.toLowerCase() : '',
      ...(repoUrl ? { repoUrl, repository: repoUrl } : {}),
      ...(bp?.covers || loc?.covers || it.covers ? { covers: bp?.covers || it.covers || loc?.covers } : {}),
      ...(bp?.themeId || loc?.themeId || it.themeId ? { themeId: bp?.themeId || loc?.themeId || it.themeId } : {}),
      ...(bp?.preview || it.preview ? { preview: bp?.preview || it.preview } : {}),
      ...(bp?.localZipSupported || bp?.estimatedBytes ? { ...(bp?.localZipSupported ? { localZipSupported: true } : {}), estimatedBytes: bp.estimatedBytes, parentModule: bp.parentModule } : {}),
      ...(hr !== undefined ? { highResource: hr } : {}), ...(plat ? { platform: plat } : {}), ...(lb !== undefined ? { localBridgeSupported: lb } : {}),
      ...(loc?.mode ? { mode: loc.mode } : {}), ...(loc?.source ? { source: loc.source } : {}), ...(loc ? { verified: loc.verified !== false, corrupted: Boolean(loc.corrupted) } : {}),
      ...(updAvail ? { updateAvailable: true, latestVersion: remVer } : {}),
      installed: Boolean(loc), installedVersion: instVer, removable: loc?.removable !== undefined ? Boolean(loc.removable) : Boolean(loc), sizeBytes: loc?.sizeBytes || Number(it.sizeBytes) || 0,
    });
  }
  for (const bp of builtinCatalog) if (!seen.has(bp.id)) { seen.add(bp.id); mrg.push(buildBuiltinCatalogPack(bp, lMap.get(bp.id))); }
  for (const loc of inst) if (!seen.has(loc.id)) mrg.push(loc);
  return mrg;
}

export function buildOfflineCatalogState(inst, builtinCatalog) {
  const bMap = new Map(builtinCatalog.map((p) => [p.id, p])), off = [], seen = new Set();
  for (const loc of inst) { seen.add(loc.id); const bp = bMap.get(loc.id); off.push(bp ? buildBuiltinCatalogPack(bp, loc) : loc); }
  for (const bp of builtinCatalog) if (!seen.has(bp.id)) { seen.add(bp.id); off.push(buildBuiltinCatalogPack(bp, null)); }
  return off;
}

export function readPackMetaLocal(targetDir) {
  try {
    const file = path.join(targetDir, '.dlc-meta.json'); if (!fs.existsSync(file)) return null;
    assertNoSymlink(file); const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 65536) return null;
    const value = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch { return null; }
}
