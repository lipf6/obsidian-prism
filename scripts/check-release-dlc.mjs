import { DLC_MANIFEST_URL } from '../src/dlc/dlc-manager.mjs';
import { sha256Hex, validateDlcPackManifest } from '../src/dlc/dlc-integrity.mjs';
import { prepareDlcZipInstall } from '../src/dlc/dlc-paradigm.mjs';
import {
  MAX_DLC_MANIFEST_BYTES, MAX_DLC_ZIP_BYTES, cancelRes, parseSafeZipBuffer,
  readResWithLimit, safeTrustedFetch, validateZipEntryPath,
} from '../src/dlc/dlc-zip.mjs';

async function readPublicAsset(url, cap) {
  const response = await safeTrustedFetch(url);
  if (!response.ok) {
    await cancelRes(response);
    throw new Error('HTTP ' + response.status);
  }
  return readResWithLimit(response, cap);
}

async function main(tag) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error('Expected a Stable release tag');
  const bytes = await readPublicAsset(DLC_MANIFEST_URL, MAX_DLC_MANIFEST_BYTES);
  const catalog = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(catalog?.packs)) throw new Error('Invalid public DLC catalog');

  const requiredPacks = [
    { id: 'periodic-keyboard-3d', kind: 'ui-addon' },
    { id: 'theme-borealis', kind: 'theme' },
  ];
  const errors = [];
  for (const { id, kind } of requiredPacks) {
    try {
      const entries = catalog.packs.filter((entry) => entry?.id === id);
      if (entries.length !== 1) throw new Error('Expected exactly one entry in public catalog');
      const entry = entries[0];
      if (entry.kind !== kind || !Number.isSafeInteger(entry.sizeBytes)
        || entry.sizeBytes < 1 || !/^[a-f0-9]{64}$/i.test(entry.sha256)) {
        throw new Error('Invalid public DLC metadata');
      }
      const zip = await readPublicAsset(entry.url, MAX_DLC_ZIP_BYTES);
      if (entry.sizeBytes !== zip.length || entry.sha256.toLowerCase() !== sha256Hex(zip)) {
        throw new Error('Public ZIP size or SHA-256 differs from catalog');
      }
      const verified = prepareDlcZipInstall(zip, {
        expectedPackId: id, expectedKind: kind, currentPrismVersion: tag.slice(1),
        remoteCatalogVerified: true,
      }, { sha256Hex, validateDlcPackManifest, parseSafeZipBuffer, validateZipEntryPath });
      if (!verified.ok) throw new Error(verified.error);
      if (entry.version !== verified.manifest.version) throw new Error('ZIP version differs from catalog');
      if (kind === 'theme' && (!verified.signedTheme || verified.manifest.integrity.sigVersion !== 2)) {
        throw new Error('Official theme signature with signed manifest metadata required');
      }
      console.log(id + ' ' + entry.version + ' is publicly downloadable and verified');
    } catch (error) {
      errors.push(id + ': ' + error.message);
    }
  }
  if (errors.length) throw new Error(errors.join('\n'));
}

main(process.argv[2] || '').catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
