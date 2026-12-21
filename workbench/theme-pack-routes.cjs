'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { normalizeThemeId } = require('../src/config/schema.cjs');
const { readVerifiedThemePackFiles } = require('../src/channels/theme-pack-reader.cjs');

const PRESETS = new Set(['terracotta', 'porcelain', 'lilac_mint', 'deep_night']);
const ASSET_MIME = Object.freeze({
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.glsl': 'text/plain; charset=utf-8',
});
const ASSET_MAX_BYTES = 8 * 1024 * 1024;
const BOREALIS_SOURCE_FILES = Object.freeze([
  'vendor/borealis/borealis-styles-tokens.css',
  'vendor/borealis/borealis-styles-host-native.css',
  'vendor/borealis/borealis-styles-workspace.css',
  'vendor/borealis/borealis-styles-composer.css',
  'vendor/borealis/borealis-styles-sidebar.css',
  'vendor/borealis/borealis-styles-home.css',
  'vendor/borealis/borealis-styles-islands.css',
  'vendor/borealis/borealis-styles-prism-addons.css',
  'vendor/borealis/borealis-asset-bridge.js',
  'vendor/borealis/engines/borealis-orb-v7.bundle.js',
  'vendor/borealis/engines/borealis-props-3d.bundle.js',
  'vendor/borealis/engines/borealis-kit-status.bundle.js',
  'vendor/borealis/engines/borealis-fluid-stage.bundle.js',
  'vendor/borealis/borealis-prism-compat.js',
  'vendor/borealis/borealis-user-profile.js',
  'vendor/borealis/borealis-icon-kit.js',
  'vendor/borealis/borealis-icons-status.js',
  'vendor/borealis/borealis-action-orb.js',
  'vendor/borealis/borealis-model-fiber.js',
  'vendor/borealis/borealis-model-picker.js',
  'vendor/borealis/borealis-workspace-fx.js',
  'vendor/borealis/borealis-composer-attachments.js',
  'vendor/borealis/borealis-conversation-fx.js',
  'vendor/borealis/borealis-home-popovers.js',
  'vendor/borealis/borealis-home-theater.js',
  'vendor/borealis/borealis-home-stage.js',
  'vendor/borealis/borealis-quick-settings.js',
  'vendor/borealis/borealis-swarm-glyphs.js',
  'vendor/borealis/borealis-session-masthead.js',
  'vendor/borealis/borealis-account-hero.js',
  'vendor/borealis/borealis-client.js',
]);

function applyThemeQuery(searchParams, config) {
  const rawId = searchParams.get('themeId');
  const themeId = normalizeThemeId(rawId);
  if (themeId) config.themeId = themeId;
  const preset = searchParams.get('borealisHomePreset');
  if (PRESETS.has(preset)) config.borealisHomePreset = preset;
  return config;
}

function cacheSourcePaths(repoRoot) {
  const verified = readVerifiedThemePackFiles('borealis', { repoRoot });
  const base = verified?.installDir;
  const bridge = path.join(repoRoot, 'src', 'runtime', 'theme-asset-bridge.js');
  if (!base) return [bridge];
  return [bridge, ...BOREALIS_SOURCE_FILES
    .filter((rel) => rel !== 'vendor/borealis/borealis-asset-bridge.js')
    .map((rel) => path.join(base, ...rel.replace(/^vendor\/borealis\//, '').split('/')))];
}

function appendThemePackChannel(cdp, config, expression, repoRoot) {
  if (typeof cdp?.shouldEnableThemePack !== 'function' || !cdp.shouldEnableThemePack(config)
    || typeof cdp.buildThemePackChannel !== 'function') return expression;
  const themePack = String(cdp.buildThemePackChannel(config, { rootDir: repoRoot, noCache: true }) || '');
  return themePack ? `${expression};\n${themePack}` : expression;
}

function normalizeAssetPath(raw) {
  if (typeof raw !== 'string' || !raw || raw.length > 240 || /[\0-\x1f\x7f\\:]/.test(raw)
    || raw.startsWith('/') || /^[A-Za-z]:/.test(raw)) return '';
  const rel = raw.replace(/^assets\//, '');
  return rel && !rel.split('/').some((part) => !part || part === '.' || part === '..') ? rel : '';
}

function resolveAsset(repoRoot, rawPath) {
  const assetPath = normalizeAssetPath(rawPath);
  if (!assetPath) return { error: 'invalid_asset_path' };
  const ext = path.extname(assetPath).toLowerCase();
  const mimeType = ASSET_MIME[ext];
  if (!mimeType) return { error: 'asset_extension_not_allowed' };
  const verified = readVerifiedThemePackFiles('borealis', { repoRoot });
  const root = verified?.installDir
    ? path.resolve(verified.installDir, 'assets')
    : path.resolve(repoRoot, 'vendor', 'borealis', 'assets');
  const absolute = path.resolve(root, ...assetPath.split('/'));
  const relative = path.relative(root, absolute);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return { error: 'invalid_asset_path' };
  }
  let cursor = root;
  for (const segment of relative.split(path.sep)) {
    cursor = path.join(cursor, segment);
    let stat;
    try { stat = fs.lstatSync(cursor); } catch { return { error: 'asset_not_found' }; }
    if (stat.isSymbolicLink()) return { error: 'asset_not_found' };
    if (cursor !== absolute && !stat.isDirectory()) return { error: 'asset_not_found' };
    if (cursor === absolute && !stat.isFile()) return { error: 'asset_not_found' };
  }
  try {
    const realRoot = fs.realpathSync(root);
    const realAsset = fs.realpathSync(absolute);
    const realRel = path.relative(realRoot, realAsset);
    if (!realRel || realRel === '..' || realRel.startsWith(`..${path.sep}`) || path.isAbsolute(realRel)) {
      return { error: 'asset_not_found' };
    }
    const stat = fs.statSync(realAsset);
    if (stat.size > ASSET_MAX_BYTES) return { error: 'asset_too_large' };
    return { assetPath, mimeType, bytes: fs.readFileSync(realAsset) };
  } catch {
    return { error: 'asset_not_found' };
  }
}

function handleThemeAssetRequest(req, res, {
  pathname,
  server,
  repoRoot,
  verifyLoopbackHostAndOrigin,
} = {}) {
  if (pathname !== '/api/theme-asset') return false;
  const security = verifyLoopbackHostAndOrigin(req, server, { requireOrigin: false });
  if (!security.ok) {
    res.writeHead(security.status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: false, error: security.error }));
    return true;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end('Method Not Allowed');
    return true;
  }
  let url;
  try { url = new URL(req.url || '/', 'http://127.0.0.1'); } catch {
    res.writeHead(400, { 'Cache-Control': 'no-store' });
    res.end();
    return true;
  }
  if (url.searchParams.get('themeId') !== 'borealis') {
    res.writeHead(400, { 'Cache-Control': 'no-store' });
    res.end();
    return true;
  }
  const asset = resolveAsset(repoRoot, url.searchParams.get('path'));
  if (asset.error) {
    const status = asset.error === 'asset_too_large' ? 413 : asset.error === 'asset_not_found' ? 404 : 400;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: false, error: asset.error }));
    return true;
  }
  res.writeHead(200, {
    'Content-Type': asset.mimeType,
    'Content-Length': asset.bytes.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : asset.bytes);
  return true;
}

module.exports = {
  applyThemeQuery,
  cacheSourcePaths,
  appendThemePackChannel,
  resolveAsset,
  handleThemeAssetRequest,
};
