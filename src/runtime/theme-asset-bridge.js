// Generic theme asset CDP-to-Blob bridge (L1 runtime, shared by all signed & external themes)
(function (root) {
'use strict';
if (!root || root.__agPrismThemeAssetBridge) return;
const pending = new Map();
const inFlight = new Map();
const objectUrls = new Map();
let nextRequestId = 0;
let epoch = 0;
let destroyed = false;
function validAssetPath(raw, themeId) {
  if (typeof raw !== 'string' || !raw || raw.length > 240 || /[\0-\x1f\x7f\\:]/.test(raw)) return '';
  const normalized = themeId === 'borealis' ? raw.replace(/^assets\//, '') : raw;
  if (!normalized || normalized.startsWith('/') || normalized.split('/').some((part) => !part || part === '.' || part === '..')) return '';
  if (!/\.(?:webp|png|woff2|glsl)$/i.test(normalized)) return '';
  return normalized;
}
function resolveRequest(reqId, result) {
  const waiter = pending.get(reqId);
  if (!waiter) return;
  pending.delete(reqId);
  if (!result || result.ok !== true) {
    waiter.reject(new Error(result?.error || 'theme_asset_failed'));
    return;
  }
  try {
    let bytes;
    if (typeof result.base64 === 'string') {
      const binary = atob(result.base64);
      bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    } else if (result.bytes instanceof ArrayBuffer) {
      bytes = new Uint8Array(result.bytes);
    } else if (result.bytes instanceof Uint8Array) {
      bytes = result.bytes;
    } else {
      throw new Error('theme_asset_payload_invalid');
    }
    waiter.resolve(new Blob([bytes], { type: String(result.mimeType || 'application/octet-stream') }));
  } catch {
    waiter.reject(new Error('theme_asset_decode_failed'));
  }
}
root.__agPrismThemeAssetResolve = resolveRequest;
function requestAsset(themeId, assetPath) {
  if (typeof root.__agPrismThemeAssetCall === 'function') {
    const reqId = ++nextRequestId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(reqId);
        reject(new Error('theme_asset_timeout'));
      }, 10000);
      pending.set(reqId, {
        resolve(value) { clearTimeout(timer); resolve(value); },
        reject(error) { clearTimeout(timer); reject(error); },
      });
      try {
        root.__agPrismThemeAssetCall(JSON.stringify({ reqId, themeId, assetPath }));
      } catch (error) {
        pending.delete(reqId);
        clearTimeout(timer);
        reject(error);
      }
    });
  }
  const query = new URLSearchParams({ themeId, path: assetPath });
  return fetch(`/api/theme-asset?${query.toString()}`, { credentials: 'same-origin', cache: 'no-store' })
    .then((response) => {
      if (!response.ok) throw new Error('theme_asset_unavailable');
      return response.blob();
    });
}
function loadAssetObjectUrl(relPath, themeId = 'borealis') {
  const assetPath = validAssetPath(relPath, themeId);
  if (destroyed || !assetPath || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(themeId) || themeId === 'classic') {
    return Promise.reject(new Error('invalid_theme_asset'));
  }
  const key = `${themeId}:${assetPath}`;
  if (objectUrls.has(key)) return Promise.resolve(objectUrls.get(key));
  if (inFlight.has(key)) return inFlight.get(key);
  const reqEpoch = epoch;
  const job = requestAsset(themeId, assetPath).then((blob) => {
    if (destroyed || reqEpoch !== epoch) throw new Error('theme_asset_cancelled');
    if (objectUrls.has(key)) return objectUrls.get(key);
    const objectUrl = URL.createObjectURL(blob);
    if (destroyed || reqEpoch !== epoch) {
      try { URL.revokeObjectURL(objectUrl); } catch {}
      throw new Error('theme_asset_cancelled');
    }
    const prevUrl = objectUrls.get(key);
    if (prevUrl && prevUrl !== objectUrl) {
      try { URL.revokeObjectURL(prevUrl); } catch {}
    }
    objectUrls.set(key, objectUrl);
    return objectUrl;
  }).finally(() => {
    if (inFlight.get(key) === job) inFlight.delete(key);
  });
  inFlight.set(key, job);
  return job;
}
function revokeAll() {
  epoch += 1;
  inFlight.clear();
  const urlsToRevoke = Array.from(objectUrls.values());
  objectUrls.clear();
  const waitersToCancel = Array.from(pending.entries());
  pending.clear();
  for (let i = 0; i < urlsToRevoke.length; i += 1) {
    try { URL.revokeObjectURL(urlsToRevoke[i]); } catch {}
  }
  for (let i = 0; i < waitersToCancel.length; i += 1) {
    waitersToCancel[i][1].reject(new Error('theme_asset_cancelled'));
  }
}
const bridgeApi = Object.freeze({
  loadAssetObjectUrl,
  revokeAll,
  getStats() { return { cached: objectUrls.size, pending: pending.size }; },
  destroy() {
    destroyed = true;
    revokeAll();
    try {
      if (root.__agPrismThemeAssetBridge === bridgeApi) delete root.__agPrismThemeAssetBridge;
      if (root.__agPrismBorealisAssetBridge === bridgeApi) delete root.__agPrismBorealisAssetBridge;
    } catch {}
  },
});
root.__agPrismThemeAssetBridge = bridgeApi;
root.__agPrismBorealisAssetBridge = bridgeApi;
})(typeof window !== 'undefined' ? window : globalThis);
