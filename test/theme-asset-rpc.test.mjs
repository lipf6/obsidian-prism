import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { handleThemeAssetRpcBinding, resolveThemeAssetPayload } from '../src/daemon/theme-asset-rpc.mjs';

const require = createRequire(import.meta.url);
const { createCh30Builders } = require('../src/channels/builders-ch30.cjs');
const ROOT = path.resolve(import.meta.dirname, '..');

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function createVerifiedTheme(baseDir) {
  const dlcDir = path.join(baseDir, 'dlc');
  const installDir = path.join(dlcDir, 'aurora-glass');
  const assetDir = path.join(installDir, 'assets');
  fs.mkdirSync(assetDir, { recursive: true });
  const cssText = 'html { background: url("assets/tile.webp"); }\n';
  const assetBytes = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x01, 0x02, 0x03, 0x04]);
  fs.writeFileSync(path.join(installDir, 'theme.css'), cssText);
  fs.writeFileSync(path.join(assetDir, 'tile.webp'), assetBytes);
  fs.writeFileSync(path.join(installDir, 'dlc.manifest.json'), JSON.stringify({
    id: 'aurora-glass',
    kind: 'theme',
    name: 'Aurora Glass',
    version: '1.0.0',
    minPrismVersion: '1.0.9',
    license: 'GPL-3.0-only',
    integrity: {
      algorithm: 'sha256',
      files: {
        'theme.css': sha256(cssText),
        'assets/tile.webp': sha256(assetBytes),
      },
    },
  }));
  return { dlcDir, installDir, assetBytes };
}

test('themePack verifies declarative CSS and serves only declared, hashed assets', async (t) => {
  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-theme-pack-'));
  t.after(() => fs.rmSync(baseDir, { recursive: true, force: true }));
  const theme = createVerifiedTheme(baseDir);

  const builder = createCh30Builders({ rootDir: ROOT });
  const expression = builder.buildThemePackChannel(
    { themeId: 'aurora-glass' },
    { dlcDir: theme.dlcDir, noDiskCache: true },
  );
  assert.ok(expression.length > 0);
  assert.match(expression, /aurora-glass/);
  assert.match(expression, /tile\.webp/);

  const result = resolveThemeAssetPayload({
    themeId: 'aurora-glass',
    assetPath: 'assets/tile.webp',
    dlcOpts: { dlcDir: theme.dlcDir },
  });
  assert.equal(result.ok, true);
  assert.equal(result.mimeType, 'image/webp');
  assert.equal(result.bytes, theme.assetBytes.byteLength);
  assert.equal(Buffer.from(result.base64, 'base64').equals(theme.assetBytes), true);

  assert.equal(resolveThemeAssetPayload({
    themeId: 'aurora-glass',
    assetPath: '../theme.css',
    dlcOpts: { dlcDir: theme.dlcDir },
  }).ok, false);

  const context = { frameId: 'main', isDefault: true, type: 'default', docGen: 4 };
  const replies = [];
  const entry = {
    contextFrames: new Map([[9, context]]),
    sidebarDocument: 4,
    sidebarVerifiedDocument: 4,
    sidebarHostVerified: true,
    mainFrameId: 'main',
    session: { closed: false },
  };
  await handleThemeAssetRpcBinding(
    { channelOrchestrator: { _rootDir: ROOT, _deps: { dlcOpts: { dlcDir: theme.dlcDir } } } },
    entry,
    JSON.stringify({ reqId: 7, themeId: 'aurora-glass', assetPath: 'assets/tile.webp' }),
    9,
    {
      isTrustedHostContext: (_entry, _id, docGen, opts) =>
        docGen === 4 && opts.expectedContext === context && opts.requireTrackedFrames === true,
      sendFireAndForgetEval: async (_session, expression, contextId) => replies.push({ expression, contextId }),
    },
  );
  assert.equal(replies.length, 1);
  assert.equal(replies[0].contextId, 9);
  assert.match(replies[0].expression, /__agPrismThemeAssetResolve/);
  assert.match(replies[0].expression, /"ok":true/);

  const blocked = await handleThemeAssetRpcBinding(
    {},
    entry,
    JSON.stringify({ reqId: 8, themeId: 'aurora-glass', assetPath: 'assets/tile.webp' }),
    9,
    {
      isTrustedHostContext: () => false,
      sendFireAndForgetEval: async () => assert.fail('untrusted context received a reply'),
    },
  );
  assert.equal(blocked, undefined);
});
