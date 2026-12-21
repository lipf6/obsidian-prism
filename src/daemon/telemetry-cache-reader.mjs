// Read a complete snapshot before touching pending usage. Only a missing file starts an empty cache.
import fs from 'node:fs';
import path from 'node:path';
import { GUID_RE, USAGE_CACHE_MAX_BYTES, USAGE_CACHE_MAX_PER_SCOPE, USAGE_CACHE_MAX_SCOPES } from './constants.mjs';
import { normalizeUsageScopeKey, sanitizeUsageRecord, hasRealUsageRecord } from './telemetry-scope.mjs';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function readUsageSnapshot(cacheFile) {
  const scopesMap = new Map();
  const lst = fs.lstatSync(cacheFile, { throwIfNoEntry: false });
  if (!lst) return { scopesMap, healedAny: false };
  const dir = fs.lstatSync(path.dirname(cacheFile));
  if (!dir.isDirectory() || !lst.isFile() || !lst.size || lst.size > USAGE_CACHE_MAX_BYTES) return null;
  const raw = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  if (!isObject(raw)) return null;
  const legacy = raw.version === undefined && Object.keys(raw).every(id => GUID_RE.test(id));
  const scopes = legacy ? { local: raw } : raw.version === 2 && raw.scopes;
  if (!isObject(scopes)) return null;
  let healedAny = false;
  const parseScopeEntries = (obj) => {
    const m = new Map();
    for (const [k, v] of Object.entries(obj)) {
      if (m.size >= USAGE_CACHE_MAX_PER_SCOPE) break;
      const sc = Number(v?.stepCount || 0), lm = Number(v?.lastModifiedSec || 0);
      const dbMtimeSec = Number(v?.dbMtimeSec || 0), dbSize = Number(v?.dbSize || 0);
      if (GUID_RE.test(k) && v?.record?.days && lm > 0 && (sc > 0 || (dbMtimeSec > 0 && dbSize > 0) || hasRealUsageRecord(v.record))) {
        const clean = sanitizeUsageRecord(k, v.record);
        if (clean !== v.record) healedAny = true;
        m.set(k.toLowerCase(), {
          stepCount: Math.max(0, sc), lastModifiedSec: lm,
          ...(dbMtimeSec > 0 ? { dbMtimeSec } : {}), ...(dbSize > 0 ? { dbSize } : {}),
          ...(v.wsResolved ? { wsResolved: 1 } : {}), ...(v.forkSliced ? { forkSliced: 1 } : {}), record: clean,
        });
      }
    }
    return m;
  };
  for (const [rawScope, bucketObj] of Object.entries(scopes)) {
    if (scopesMap.size >= USAGE_CACHE_MAX_SCOPES) break;
    const sc = normalizeUsageScopeKey(rawScope);
    if (!sc) continue;
    if (!isObject(bucketObj)) return null;
    const bucket = parseScopeEntries(bucketObj);
    if (bucket.size) scopesMap.set(sc, bucket);
  }
  return { scopesMap, healedAny };
}

// Preserve bucket references held by active rollups. Never replace measured usage with a placeholder.
export function mergeRecoveredUsage(pending, disk) {
  for (const [scope, entries] of disk) {
    const bucket = pending.get(scope);
    if (!bucket) { pending.set(scope, entries); continue; }
    for (const [id, saved] of entries) {
      const edit = bucket.get(id);
      if (!edit) { bucket.set(id, saved); continue; }
      const placeholder = !edit.forkSliced && !hasRealUsageRecord(edit.record);
      if (hasRealUsageRecord(saved.record) && (placeholder || saved.lastModifiedSec > edit.lastModifiedSec)) bucket.set(id, saved);
    }
  }
}
