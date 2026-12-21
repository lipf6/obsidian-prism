import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';

export const MIN_QUOTA_FORCE_REFRESH_COOLDOWN_MS = 60_000;
export const QUOTA_ACCOUNT_ROUTE_STORAGE = new AsyncLocalStorage();

export function runWithQuotaAccountContext(ctx, fn) {
  return QUOTA_ACCOUNT_ROUTE_STORAGE.run(ctx, fn);
}

export function quotaAccountHash(email) {
  return email ? createHash('sha256').update(email).digest('hex') : null;
}

export function quotaContextKey(scopeKey, accountHash) {
  return createHash('sha256').update(JSON.stringify([scopeKey.toLowerCase(), accountHash])).digest('hex');
}

export function withoutQuotaForce({ forceRefresh, ...body }) {
  return body;
}

const QUOTA_CADENCE_RE = /(?:5\s*h(?:r|ours?)?|five_?hours?|week(?:ly)?|1w|7\s*d(?:ays?)?|7_?days?)/i;
const NON_QUOTA_CADENCE_RE = /(?:^|[-_])(?:daily|monthly|annual|yearly|hourly)(?:$|[-_])/i;

function isUsableQuotaBucket(b) {
  if (!b || typeof b !== 'object' || b.disabled === true) return false;
  const winStr = typeof b.window === 'string' ? b.window.trim() : '';
  const idStr = typeof b.bucketId === 'string' ? b.bucketId.trim() : '';
  if (winStr) {
    if (!QUOTA_CADENCE_RE.test(winStr)) return false;
  } else {
    if (!idStr) return false;
    if (!QUOTA_CADENCE_RE.test(idStr) && NON_QUOTA_CADENCE_RE.test(idStr)) return false;
  }
  const remObj = b.remaining && typeof b.remaining === 'object' ? b.remaining : null;
  const rawFrac = b.remainingFraction !== undefined
    ? b.remainingFraction
    : remObj
      ? (remObj.case === 'remainingFraction' ? remObj.value : remObj.remainingFraction)
      : undefined;
  const rawAmt = b.remainingAmount !== undefined
    ? b.remainingAmount
    : remObj
      ? (remObj.case === 'remainingAmount' ? remObj.value : remObj.remainingAmount)
      : undefined;
  const fracNum = typeof rawFrac === 'number' || (typeof rawFrac === 'string' && rawFrac.trim() !== '') ? Number(rawFrac) : NaN;
  const hasValidFrac = Number.isFinite(fracNum) && fracNum >= 0;
  const hasValidAmt = rawAmt !== undefined && rawAmt !== null && rawAmt !== '';
  return hasValidFrac || hasValidAmt;
}

function hasUsableWindowOrBucket(g) {
  if (!g || typeof g !== 'object') return false;
  if (g.windows && typeof g.windows === 'object') {
    return Boolean(g.windows['5h']?.available || g.windows.weekly?.available);
  }
  if (Array.isArray(g.buckets)) {
    return g.buckets.some(isUsableQuotaBucket);
  }
  return false;
}

export function isValidQuotaSuccess(result) {
  if (!result || typeof result !== 'object' || Array.isArray(result) || result.error || result.ok === false) return false;
  if ('response' in result) {
    const res = result.response;
    if (!res || typeof res !== 'object' || Array.isArray(res)) return false;
    if (Array.isArray(res.groups)) return res.groups.some(hasUsableWindowOrBucket);
    if (Array.isArray(res.buckets)) return res.buckets.some(isUsableQuotaBucket);
    return false;
  }
  if (Array.isArray(result.groups)) {
    return result.groups.some(hasUsableWindowOrBucket);
  }
  if (Array.isArray(result.buckets)) {
    return result.buckets.some(isUsableQuotaBucket);
  }
  if ('groups' in result || 'buckets' in result) return false;
  if ('userStatus' in result) {
    if (Array.isArray(result.quotaSummary?.groups) && result.quotaSummary.groups.some(hasUsableWindowOrBucket)) return true;
    const configs = result.userStatus?.cascadeModelConfigData?.clientModelConfigs;
    if (!Array.isArray(configs)) return false;
    return configs.some((cfg) => {
      const qi = cfg?.quotaInfo;
      if (!qi || typeof qi !== 'object') return false;
      const rawFrac = qi.remainingFraction ?? qi.remaining?.remainingFraction ?? qi.remaining;
      const fracNum = typeof rawFrac === 'number' || (typeof rawFrac === 'string' && rawFrac.trim() !== '') ? Number(rawFrac) : NaN;
      return (Number.isFinite(fracNum) && fracNum >= 0) || (qi.remainingAmount !== undefined && qi.remainingAmount !== null && qi.remainingAmount !== '');
    });
  }
  return Object.keys(result).length > 0;
}

export class QuotaForceRefreshGuard {
  constructor({ cooldownMs = MIN_QUOTA_FORCE_REFRESH_COOLDOWN_MS, now = Date.now } = {}) {
    const duration = Number(cooldownMs);
    this.cooldownMs = Number.isFinite(duration) ? Math.max(MIN_QUOTA_FORCE_REFRESH_COOLDOWN_MS, duration) : MIN_QUOTA_FORCE_REFRESH_COOLDOWN_MS;
    this.now = now;
    this.entries = new Map();
  }

  slotFor(context, now) {
    let slot = this.entries.get(context);
    if (!slot) {
      for (const [key, entry] of this.entries) {
        if (now - Math.max(entry.lastForceRefreshAt, entry.fetchedAt) >= this.cooldownMs) this.entries.delete(key);
      }
      slot = { lastForceRefreshAt: -Infinity, fetchedAt: -Infinity, result: null };
      this.entries.set(context, slot);
    }
    return slot;
  }

  prepare(body = {}, context = '', allowReplay = true) {
    if (body?.forceRefresh !== true) return { action: 'forward', body: withoutQuotaForce(body || {}), downgraded: false };
    const now = this.now();
    const slot = this.entries.get(context);
    const remainingMs = slot ? slot.lastForceRefreshAt + this.cooldownMs - now : 0;
    if (remainingMs > 0) {
      if (allowReplay && slot.result && now - slot.fetchedAt < this.cooldownMs)
        return { action: 'cached', result: slot.result, fetchedAt: slot.fetchedAt, remainingMs, downgraded: true };
      return { action: 'forward', body: withoutQuotaForce(body), remainingMs, downgraded: true };
    }
    return { action: 'forward', body, downgraded: false };
  }

  recordSuccess(result, context = '') {
    const fetchedAt = this.now();
    if (isValidQuotaSuccess(result)) {
      Object.assign(this.slotFor(context, fetchedAt), { result, fetchedAt, lastForceRefreshAt: fetchedAt });
    }
    return fetchedAt;
  }

  getState(context = '') {
    const slot = this.entries.get(context);
    return {
      cooldownMs: this.cooldownMs,
      lastForceRefreshAt: Number.isFinite(slot?.lastForceRefreshAt) ? slot.lastForceRefreshAt : 0,
      hasCache: !!slot?.result,
      remainingMs: slot ? Math.max(0, slot.lastForceRefreshAt + this.cooldownMs - this.now()) : 0,
    };
  }
}
