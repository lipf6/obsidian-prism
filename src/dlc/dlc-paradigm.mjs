import crypto from 'node:crypto';
import fs from 'node:fs';
import fsSafe from '../utils/fs-safe.cjs';
import path from 'node:path';
import { revertDlcConfig, revertWallpaperConfig } from './dlc-config.mjs';
import {
  DLC_OFFICIAL_ED25519_PUBKEYS,
  OFFICIAL_THEME_PACKS,
  PERIODIC_3D_MIN_VERSION,
  PERIODIC_3D_TRUSTED_FILES,
  WGC_BRIDGE_REL,
  WGC_TRUSTED_EXE_SHA256,
  buildDlcIntegritySignPayload,
  isTrustedFileDigest,
} from '../config/dlc-trust-roots.cjs';
import { verifyManifestEd25519SignatureSync } from '../channels/theme-pack-reader.cjs';
import { PERIODIC_3D_ONLY_FILES } from '../channels/builders-studio.cjs';
import { humanError } from './dlc-errors.mjs';

export const MAX_DLC_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;
export const MAX_DLC_FILE_COUNT = 256;
export const LOCAL_BRIDGE_RECEIPT = 'Local WebEngine bridge mode.\n';
export const OFFICIAL_PACK_KINDS = Object.freeze({
  'wallpaper-scene-engine': Object.freeze({ kind: 'engine-dlc', parentModule: 'wallpaper' }),
  'periodic-keyboard-3d': Object.freeze({ kind: 'ui-addon', parentModule: 'periodicModelPicker' }),
  ...Object.fromEntries(
    Object.entries(OFFICIAL_THEME_PACKS).map(([id, meta]) => [id, Object.freeze({ kind: 'theme', parentModule: meta.parentModule || 'appearance' })])
  ),
});

const freezeList = (items) => Object.freeze([...items]);
const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const fail = (code, extra = {}) => ({ ok: false, code, error: code, humanError: humanError(code, extra.id || 'package', extra.locale), ...extra });
const callLifecycle = (name) => async ({ opts = {}, ...context } = {}) => {
  if (typeof opts[name] === 'function') return opts[name](context);
  return { ok: true };
};

function stripJsComments(source) {
  let output = '', quote = '', escaped = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i], next = source[i + 1];
    if (quote) {
      output += char;
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = '';
    } else if (char === '"' || char === "'" || char === '`') {
      quote = char;
      output += char;
    } else if (char === '/' && next === '/') {
      output += ' ';
      while (i + 1 < source.length && source[i + 1] !== '\n' && source[i + 1] !== '\r') i += 1;
    } else if (char === '/' && next === '*') {
      output += ' ';
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 1;
    } else output += char;
  }
  return output;
}

function isAllowedExternalUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.username || parsed.password) return false;
    if (raw === 'http://www.w3.org/2000/svg' || raw === 'http://www.w3.org/1999/xlink' || raw === 'http://www.w3.org/1999/xhtml') return true;
    if (parsed.origin === 'https://rmvdesi.github.io') {
      return parsed.pathname.startsWith('/obsidian-prism/') && !/%(?:2f|5c)/i.test(parsed.pathname);
    }
    return parsed.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(parsed.hostname);
  } catch {
    return false;
  }
}

export function scanJs(buffer) {
  const source = stripJsComments(Buffer.from(buffer).toString('utf8'));
  if (/\.(?:innerHTML|outerHTML|insertAdjacentHTML)\b|\bdocument\s*\.\s*write(?:ln)?\s*\(|\bsrcdoc\b/i.test(source)) return 'html_injection_api';
  if (/\b(?:eval|Function|import)\s*\(/.test(source)) return 'dynamic_code_execution';
  if (/data\s*:\s*text\/html/i.test(source)) return 'html_data_url';
  for (const match of source.matchAll(/https?:\/\/[^\s"'`<>)}\]]+/gi)) {
    if (!isAllowedExternalUrl(match[0].replace(/[.,;]+$/, ''))) return 'untrusted_external_url';
  }
  return null;
}

function extractBalancedParens(source, openParenIndex) {
  if (source[openParenIndex] !== '(') return null;
  let depth = 0;
  let quote = '';
  for (let i = openParenIndex; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) return null;
      i = end + 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return { content: source.slice(openParenIndex + 1, i), endIndex: i + 1 };
    }
  }
  return null;
}

const SEL_PUNC_ESC_RE = /^[!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~-]$/;
function isSafeSelectorEsc(source, idx) {
  const ch = source[idx + 1];
  if (!ch || !SEL_PUNC_ESC_RE.test(ch)) return false;
  let stmtStart = 0;
  for (let i = idx - 1; i >= 0; i -= 1) {
    const c = source[i];
    if (c === '{' || c === '}' || c === ';') { stmtStart = i + 1; break; }
  }
  if (/^\s*@/.test(source.slice(stmtStart, idx))) return false;
  for (let i = idx + 2, q = ''; i < source.length; i += 1) {
    const c = source[i];
    if (q) { if (c === '\\') i += 1; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === '/' && source[i + 1] === '*') { const end = source.indexOf('*/', i + 2); if (end === -1) return false; i = end + 1; continue; }
    if (c === '{') return true;
    if (c === ';' || c === '}') return false;
  }
  return false;
}

function scanThemeCssUrls(source, relPath) {
  // Ignore CSS comments and ordinary strings. Allow standard punctuation escapes inside CSS selectors
  // while rejecting escapes in declarations, at-rules, and resource URLs.
  const tokens = /\/\*[\s\S]*?(?:\*\/|$)|"(?:(?:\\[\s\S])|[^"\\])*"|'(?:(?:\\[\s\S])|[^'\\])*'|\\|@import(?![\w-])|(?<![\w-])(?:url|(?:-webkit-)?image(?:-set)?)\s*\(/gi;
  const urlValue = /^url\s*\(\s*(?:"([^"]*)"|'([^']*)'|([^()\s"'\\]+))\s*\)/i;
  const importValue = /^\s*(?:"([^"]*)"|'([^']*)')/;
  const skipSpaceAndComments = /^(?:\s+|\/\*[\s\S]*?\*\/)*/;
  const isValidLocalTarget = (target) => {
    const resolved = path.posix.join(path.posix.dirname(relPath), target);
    return /^[\w.~][\w.~ /-]*$/.test(target) && resolved !== '..' && !resolved.startsWith('../');
  };
  for (let token; (token = tokens.exec(source));) {
    const spelling = token[0].toLowerCase();
    if (spelling === '\\') {
      if (isSafeSelectorEsc(source, token.index)) { tokens.lastIndex += 1; continue; }
      return 'active_css_content';
    }
    if (spelling.startsWith('/*') || spelling.startsWith('"') || spelling.startsWith("'")) continue;
    const isImport = spelling === '@import';
    if (!isImport && !spelling.endsWith('(')) continue;
    if (!isImport && !spelling.startsWith('url')) {
      const balanced = extractBalancedParens(source, tokens.lastIndex - 1);
      if (!balanced) return 'external_css_url';
      const innerTokens = /\/\*[\s\S]*?(?:\*\/|$)|"(?:(?:\\[\s\S])|[^"\\])*"|'(?:(?:\\[\s\S])|[^'\\])*'|\\|(?<![\w-])url\s*\(/gi;
      const body = balanced.content;
      for (let inner; (inner = innerTokens.exec(body));) {
        const innerSpelling = inner[0].toLowerCase();
        if (innerSpelling === '\\') return 'active_css_content';
        if (innerSpelling.startsWith('/*')) continue;
        if (innerSpelling.startsWith('"') || innerSpelling.startsWith("'")) {
          if (!isValidLocalTarget(inner[0].slice(1, -1))) return 'external_css_url';
          continue;
        }
        const urlMatch = urlValue.exec(body.slice(inner.index));
        const target = urlMatch?.[1] ?? urlMatch?.[2] ?? urlMatch?.[3] ?? '';
        if (!isValidLocalTarget(target)) return 'external_css_url';
        innerTokens.lastIndex = inner.index + urlMatch[0].length;
      }
      tokens.lastIndex = balanced.endIndex;
      continue;
    }
    const value = isImport
      ? source.slice(tokens.lastIndex).replace(skipSpaceAndComments, '')
      : source.slice(token.index);
    const match = urlValue.exec(value) || (isImport && importValue.exec(value));
    const target = match?.[1] ?? match?.[2] ?? match?.[3] ?? '';
    if (!isValidLocalTarget(target)) {
      return isImport ? 'external_css_import' : 'external_css_url';
    }
  }
  return null;
}

export function scanCss(buffer, themePath = null) {
  const source = Buffer.from(buffer).toString('utf8');
  if (/[^\u0000-\x7f]/.test(source)) return 'non_ascii_css';
  const stripped = source.replace(/\/\*[\s\S]*?\*\//g, ' ');
  if (/:has\s*\(/i.test(source) || /:has\s*\(/i.test(stripped)) return 'css_has_selector';
  if (/@(?:\\|import(?![\w-])[^;\n{}]*\\)/i.test(stripped)) return 'external_css_import';
  if (/@import(?![\w-])\s*(?:url\s*\(\s*)?['"]?\s*(?:https?:|\/\/|data:|blob:|javascript:|ftp:|file:)/i.test(stripped)) {
    return 'external_css_import';
  }
  if (/javascript\s*:|expression\s*\(/i.test(stripped)) return 'active_css_content';
  return scanThemeCssUrls(source, themePath || 'entry.css');
}

const parseSemverCore = (raw) => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(String(raw || '').trim());
  if (!m) return null;
  const nums = [Number(m[1]), Number(m[2]), Number(m[3])];
  return nums.every(Number.isSafeInteger) ? nums : null;
};
const compareSemver = (a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]);

const uiAddon = Object.freeze({
  kind: 'ui-addon',
  parentModule: 'periodicModelPicker',
  allowedExtensions: freezeList(['.js', '.css', '.json', '.png', '.webp', '.woff2', '.glsl', '.md', '.txt']),
  officialPackIds: freezeList(Object.keys(OFFICIAL_PACK_KINDS).filter((id) => OFFICIAL_PACK_KINDS[id].kind === 'ui-addon')),
  officialTrustedReleases: Object.freeze({
    'periodic-keyboard-3d': Object.freeze({
      minVersion: PERIODIC_3D_MIN_VERSION,
      files: PERIODIC_3D_TRUSTED_FILES,
    }),
  }),
  staticSecurityScan(relPath, buffer) {
    const ext = path.posix.extname(relPath);
    const reason = ext === '.js' ? scanJs(buffer) : ext === '.css' ? scanCss(buffer, relPath) : null;
    return reason ? fail('dlc_static_security_failed', { reason }) : { ok: true };
  },
  activate: callLifecycle('activate'),
  deactivate: callLifecycle('deactivate'),
  uninstallFallback: ({ id, opts = {} } = {}) => revertDlcConfig(id, 'ui-addon', opts),
});

const engineDlc = Object.freeze({
  kind: 'engine-dlc',
  parentModule: 'wallpaper',
  allowedExtensions: freezeList(['.exe', '.dll', '.node', '.json', '.txt', '.md']),
  officialPackIds: freezeList(Object.keys(OFFICIAL_PACK_KINDS).filter((id) => OFFICIAL_PACK_KINDS[id].kind === 'engine-dlc')),
  officialTrustedBinaries: Object.freeze({
    'wallpaper-scene-engine': Object.freeze({
      files: Object.freeze({
        [WGC_BRIDGE_REL]: WGC_TRUSTED_EXE_SHA256,
      }),
    }),
  }),
  staticSecurityScan: () => ({ ok: true }),
  activate: callLifecycle('activate'),
  deactivate: callLifecycle('deactivate'),
  uninstallFallback: ({ id, opts = {} } = {}) => revertWallpaperConfig(id, opts),
});

const theme = Object.freeze({
  kind: 'theme',
  parentModule: 'appearance',
  allowedExtensions: freezeList(['.css', '.json', '.png', '.webp', '.woff2', '.glsl', '.md', '.txt']),
  staticSecurityScan(relPath, buffer, opts = null) {
    const ext = path.posix.extname(relPath);
    if (ext === '.js') {
      if (opts?.allowThemeJs !== true) return fail('dlc_disallowed_extension', { file: relPath });
      const reason = scanJs(buffer);
      return reason ? fail('dlc_static_security_failed', { reason }) : { ok: true };
    }
    const reason = ext === '.css' ? scanCss(buffer, relPath) : null;
    return reason ? fail('dlc_static_security_failed', { reason }) : { ok: true };
  },
  activate: callLifecycle('activate'),
  deactivate: callLifecycle('deactivate'),
  uninstallFallback: ({ id, opts = {} } = {}) => revertDlcConfig(id, 'theme', opts),
});

export const DLC_PARADIGM_REGISTRY = Object.freeze({ 'ui-addon': uiAddon, 'engine-dlc': engineDlc, theme });
export const DLC_MANIFEST_FILES = freezeList(['dlc.manifest.json', 'manifest.json']);
export const DLC_NATIVE_EXTENSIONS = freezeList(['.exe', '.dll', '.node']);

export function isOfficialSignedTheme(manifest, extraPubkeys = null) {
  if (!manifest || manifest.kind !== 'theme') return false;
  const id = String(manifest.id || '').trim();
  if (!id || (!Object.hasOwn(OFFICIAL_PACK_KINDS, id) && !id.startsWith('theme-'))) return false;
  return verifyManifestEd25519SignatureSync(manifest, extraPubkeys);
}

export function isDlcExtensionAllowed(kind, relPath, opts = null) {
  if (!Object.hasOwn(DLC_PARADIGM_REGISTRY, kind)) return false;
  const paradigm = DLC_PARADIGM_REGISTRY[kind];
  const ext = path.posix.extname(relPath);
  if (kind === 'theme' && opts?.allowThemeJs === true && ext === '.js') return true;
  return Boolean(ext && paradigm.allowedExtensions.includes(ext));
}

export const verifyManifestEd25519Signature = verifyManifestEd25519SignatureSync;

function verifySignedManifestFiles(packId, fileMap, opts, { requiredFiles, errorCode, hashMismatchReason }) {
  const declared = isPlainObject(opts.manifest?.integrity?.files) ? opts.manifest.integrity.files : null;
  if (!declared || !Object.keys(declared).length) {
    return fail(errorCode, { id: packId, locale: opts.locale, reason: 'missing_trusted_files' });
  }
  const excluded = (rel) => DLC_MANIFEST_FILES.includes(rel) || rel === '.dlc-meta.json';
  const actual = [...fileMap.keys()].filter((rel) => !excluded(rel));
  const hashFn = typeof opts.sha256Hex === 'function'
    ? opts.sha256Hex
    : (buf) => crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
  for (const rel of new Set([...requiredFiles, ...Object.keys(declared), ...actual])) {
    if (!Object.hasOwn(declared, rel)) {
      return fail(errorCode, {
        id: packId,
        file: rel,
        locale: opts.locale,
        reason: actual.includes(rel) ? 'untrusted_file_name' : 'missing_trusted_file',
      });
    }
    if (!fileMap.has(rel)) {
      return fail(errorCode, { id: packId, file: rel, locale: opts.locale, reason: 'missing_trusted_file' });
    }
    const value = fileMap.get(rel);
    const digest = hashFn(Buffer.isBuffer(value) ? value : Buffer.from(value));
    if (digest !== String(declared[rel]).trim().toLowerCase()) {
      return fail(errorCode, { id: packId, file: rel, locale: opts.locale, reason: hashMismatchReason });
    }
  }
  return { ok: true };
}

export function validateDlcPackageFiles(manifest, files, opts = {}) {
  const officialKind = OFFICIAL_PACK_KINDS[manifest?.id]?.kind;
  if (!Object.hasOwn(DLC_PARADIGM_REGISTRY, manifest?.kind) || (officialKind && manifest.kind !== officialKind)) {
    return fail('dlc_unknown_kind', { id: manifest?.id, locale: opts.locale });
  }
  const paradigm = DLC_PARADIGM_REGISTRY[manifest?.kind];
  const allowThemeJs = manifest.kind === 'theme' && (opts.signedTheme ?? isOfficialSignedTheme(manifest, opts.trustedEd25519Pubkeys));
  const declared = manifest.integrity.files;
  const fileMap = files instanceof Map ? files : new Map(Object.entries(files || {}));
  const actual = new Set(fileMap.keys());
  const expected = new Set(Object.keys(declared));
  const excluded = (rel) => DLC_MANIFEST_FILES.includes(rel) || rel === '.dlc-meta.json';

  for (const rel of actual) {
    if (excluded(rel)) continue;
    if (!isDlcExtensionAllowed(manifest.kind, rel, { allowThemeJs })) return fail('dlc_disallowed_extension', { id: manifest.id, locale: opts.locale, file: rel });
  }
  for (const [rel, value] of fileMap) {
    if (excluded(rel)) continue;
    if (!expected.has(rel)) return fail('dlc_undeclared_file', { id: manifest.id, locale: opts.locale, file: rel });
    const content = Buffer.isBuffer(value) ? value : Buffer.from(value);
    if (manifest.kind !== 'engine-dlc') {
      const scan = paradigm.staticSecurityScan(rel, content, { allowThemeJs });
      if (!scan.ok) return fail(scan.code || 'dlc_static_security_failed', { id: manifest.id, locale: opts.locale, file: rel, reason: scan.reason });
    }
    const digest = opts.sha256Hex(content);
    if (digest !== declared[rel]) return fail('dlc_integrity_failed', { id: manifest.id, locale: opts.locale, file: rel, mismatchedFiles: [rel] });
  }
  for (const rel of expected) {
    if (!actual.has(rel)) return fail('dlc_integrity_failed', { id: manifest.id, locale: opts.locale, missingFiles: [rel] });
  }
  if (manifest.kind === 'engine-dlc') {
    const trust = verifyTrustedEngineFiles(manifest.id, fileMap, { ...opts, manifest });
    if (!trust.ok) return trust;
  }
  if (manifest.kind === 'ui-addon') {
    const trust = verifyTrustedUiAddonFiles(manifest.id, fileMap, { ...opts, manifest, packVersion: manifest?.version });
    if (!trust.ok) return trust;
  }
  return { ok: true };
}

export function verifyTrustedUiAddonFiles(packId, files, opts = {}) {
  const fileMap = files instanceof Map ? files : new Map(Object.entries(files || {}));
  const injected = isPlainObject(opts.trustedUiReleases) ? opts.trustedUiReleases : {};
  const baseRelease = Object.hasOwn(uiAddon.officialTrustedReleases, packId) ? uiAddon.officialTrustedReleases[packId] : null;
  const addedRelease = Object.hasOwn(injected, packId) ? injected[packId] : null;
  if (!uiAddon.officialPackIds.includes(packId) && !isPlainObject(addedRelease)) {
    return fail('dlc_untrusted_ui_addon', { id: packId, locale: opts.locale, reason: 'untrusted_pack_id' });
  }
  const release = isPlainObject(addedRelease) ? addedRelease : baseRelease;
  if (!isPlainObject(addedRelease) && release?.minVersion && opts.packVersion !== undefined && opts.packVersion !== null) {
    const curCore = parseSemverCore(opts.packVersion);
    const minCore = parseSemverCore(release.minVersion);
    if (!curCore || (minCore && compareSemver(curCore, minCore) < 0)) {
      return fail('dlc_untrusted_ui_addon', { id: packId, locale: opts.locale, reason: 'untrusted_ui_addon_version' });
    }
  }
  const trustedFiles = isPlainObject(release?.files) ? release.files : null;
  if (!addedRelease && opts.manifest?.id === packId && verifyManifestEd25519Signature(opts.manifest, opts.trustedEd25519Pubkeys)) {
    return verifySignedManifestFiles(packId, fileMap, opts, {
      requiredFiles: trustedFiles ? Object.keys(trustedFiles) : [],
      errorCode: 'dlc_untrusted_ui_addon',
      hashMismatchReason: 'untrusted_ui_addon_hash',
    });
  }
  if (!trustedFiles) return fail('dlc_untrusted_ui_addon', { id: packId, locale: opts.locale, reason: 'missing_trusted_files' });
  const required = Object.keys(trustedFiles);
  const excluded = (rel) => DLC_MANIFEST_FILES.includes(rel) || rel === '.dlc-meta.json';
  const actual = [...fileMap.keys()].filter((rel) => !excluded(rel));
  if (!required.length) return fail('dlc_untrusted_ui_addon', { id: packId, locale: opts.locale, reason: 'missing_trusted_files' });
  const hashFn = typeof opts.sha256Hex === 'function' ? opts.sha256Hex : (buf) => crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
  for (const rel of new Set([...required, ...actual])) {
    if (!Object.hasOwn(trustedFiles, rel)) {
      return fail('dlc_untrusted_ui_addon', { id: packId, file: rel, locale: opts.locale, reason: 'untrusted_file_name' });
    }
    if (!fileMap.has(rel)) {
      return fail('dlc_untrusted_ui_addon', { id: packId, file: rel, locale: opts.locale, reason: 'missing_trusted_file' });
    }
    const value = fileMap.get(rel);
    const digest = hashFn(Buffer.isBuffer(value) ? value : Buffer.from(value));
    if (!isTrustedFileDigest(trustedFiles, rel, digest)) {
      return fail('dlc_untrusted_ui_addon', { id: packId, file: rel, locale: opts.locale, reason: 'untrusted_ui_addon_hash' });
    }
  }
  return { ok: true };
}

export function verifyTrustedEngineFiles(packId, files, opts = {}) {
  const fileMap = files instanceof Map ? files : new Map(Object.entries(files || {}));
  const injected = isPlainObject(opts.trustedEngineReleases) ? opts.trustedEngineReleases : {};
  const baseRelease = Object.hasOwn(engineDlc.officialTrustedBinaries, packId) ? engineDlc.officialTrustedBinaries[packId] : null;
  const addedRelease = Object.hasOwn(injected, packId) ? injected[packId] : null;
  if (!isPlainObject(addedRelease ?? baseRelease)) return fail('dlc_untrusted_engine_binary', { id: packId, locale: opts.locale, reason: 'untrusted_pack_id' });
  const trustedFiles = isPlainObject(addedRelease?.files) ? addedRelease.files : baseRelease?.files;
  const zipHashes = Array.isArray(addedRelease?.zipSha256) ? addedRelease.zipSha256 : (baseRelease?.zipSha256 || []);
  if (opts.checkZipHash !== false && zipHashes.length && !zipHashes.includes(String(opts.zipSha256 || '').toLowerCase())) {
    return fail('dlc_untrusted_engine_binary', { id: packId, locale: opts.locale, reason: 'untrusted_zip_hash' });
  }
  // The built-in local install can create a receipt without a bundled binary.
  // A ZIP cannot opt into local mode or supply installed metadata.
  const localReceipt = opts.localBridgeMode === true && packId === 'wallpaper-scene-engine'
    && fileMap.get('local-bridge.txt')?.toString('utf8') === LOCAL_BRIDGE_RECEIPT
    && [...fileMap.keys()].every((rel) => DLC_MANIFEST_FILES.includes(rel) || rel === '.dlc-meta.json' || rel === 'local-bridge.txt');
  if (localReceipt) return { ok: true };
  const sigOk = !addedRelease && opts.manifest?.id === packId && verifyManifestEd25519Signature(opts.manifest, opts.trustedEd25519Pubkeys);
  if (sigOk) {
    const signedRes = verifySignedManifestFiles(packId, fileMap, opts, {
      requiredFiles: [WGC_BRIDGE_REL],
      errorCode: 'dlc_untrusted_engine_binary',
      hashMismatchReason: 'untrusted_binary_hash',
    });
    if (!signedRes.ok) return signedRes;
  } else {
    const required = Object.keys(trustedFiles || {});
    if (!required.length) return fail('dlc_untrusted_engine_binary', { id: packId, locale: opts.locale, reason: 'missing_trusted_files' });
    const excluded = (rel) => DLC_MANIFEST_FILES.includes(rel) || rel === '.dlc-meta.json';
    const actual = [...fileMap.keys()].filter((rel) => !excluded(rel));
    for (const rel of new Set([...required, ...actual])) {
      if (!Object.hasOwn(trustedFiles, rel)) {
        return fail('dlc_untrusted_engine_binary', { id: packId, locale: opts.locale, file: rel, reason: 'untrusted_file_name' });
      }
      if (!fileMap.has(rel)) {
        return fail('dlc_untrusted_engine_binary', { id: packId, locale: opts.locale, file: rel, reason: 'missing_trusted_file' });
      }
      const value = fileMap.get(rel), accepted = trustedFiles[rel];
      const digest = typeof opts.sha256Hex === 'function' ? opts.sha256Hex(Buffer.isBuffer(value) ? value : Buffer.from(value)) : '';
      if (!Array.isArray(accepted) || !accepted.includes(digest)) {
        return fail('dlc_untrusted_engine_binary', { id: packId, locale: opts.locale, file: rel, reason: 'untrusted_binary_hash' });
      }
    }
  }
  if (!addedRelease && (!sigOk || opts.allowOfficialBinaryOfflineImport === false) && opts.checkZipHash !== false && zipHashes.length === 0
    && opts.isZipInstall === true && opts.remoteCatalogVerified !== true
    && opts.sha256Verified !== true && opts.allowOfficialBinaryOfflineImport !== true) {
    return fail('dlc_untrusted_engine_binary', { id: packId, locale: opts.locale, reason: 'untrusted_zip_hash' });
  }
  return { ok: true };
}

export function prepareDlcZipInstall(zipBuf, opts, deps) {
  const actualSha = Buffer.isBuffer(zipBuf) ? deps.sha256Hex(zipBuf) : '';
  const parsed = deps.parseSafeZipBuffer(zipBuf, {
    maxBytes: Math.min(MAX_DLC_UNCOMPRESSED_BYTES, Math.max(1, Number(opts.maxBytes) || MAX_DLC_UNCOMPRESSED_BYTES)),
    maxFiles: Math.min(MAX_DLC_FILE_COUNT, Math.max(1, Number(opts.maxFiles) || MAX_DLC_FILE_COUNT)),
    ...(opts.trustedEd25519Pubkeys ? { trustedEd25519Pubkeys: opts.trustedEd25519Pubkeys } : {}),
  });
  if (!parsed.ok) return parsed.error?.startsWith('dlc_') ? fail(parsed.error, { id: 'package', locale: opts.locale, file: parsed.file }) : parsed;
  const manifestEntry = parsed.entries.find((entry) => entry.path === 'dlc.manifest.json')
    || parsed.entries.find((entry) => entry.path === 'manifest.json');
  if (!manifestEntry) return { ok: false, error: 'missing_pack_manifest' };
  let rawManifest;
  try { rawManifest = JSON.parse(manifestEntry.data.toString('utf8').replace(/^\uFEFF/, '')); } catch {
    return { ok: false, error: 'invalid_manifest_json' };
  }
  const check = deps.validateDlcPackManifest(rawManifest, {
    expectedPackId: opts.expectedPackId || null, expectedKind: opts.expectedKind, currentPrismVersion: opts.currentPrismVersion || null,
    platform: opts.platform, arch: opts.arch, locale: opts.locale, trustedEd25519Pubkeys: opts.trustedEd25519Pubkeys,
  });
  if (!check.ok) return check;
  const allowThemeJs = check.signedTheme;
  for (const entry of parsed.entries) {
    const pathCheck = deps.validateZipEntryPath(entry.path, { kind: check.manifest.kind, allowThemeJs });
    if (!pathCheck.ok) return fail(pathCheck.error, { id: check.manifest.id, locale: opts.locale, file: entry.path, ext: pathCheck.ext });
  }
  const fileMap = new Map(parsed.entries.map((entry) => [entry.path, entry.data]));
  if (check.manifest.id === 'periodic-keyboard-3d') {
    const declared = check.manifest.integrity.files;
    if (!DLC_MANIFEST_FILES.includes(manifestEntry.path) || rawManifest.parentModule !== uiAddon.parentModule
      || Object.keys(declared).length !== PERIODIC_3D_ONLY_FILES.length
      || PERIODIC_3D_ONLY_FILES.some((name) => !fileMap.get(name)?.length || !Object.hasOwn(declared, name))) {
      return fail('dlc_integrity_failed', { id: check.manifest.id, locale: opts.locale });
    }
  }
  const fileCheck = validateDlcPackageFiles(check.manifest, fileMap, {
    sha256Hex: deps.sha256Hex, trustedEngineReleases: opts.trustedEngineReleases,
    trustedUiReleases: opts.trustedUiReleases, remoteCatalogVerified: opts.remoteCatalogVerified === true,
    sha256Verified: opts.sha256Verified === true,
    ...(typeof opts.allowOfficialBinaryOfflineImport === 'boolean'
      ? { allowOfficialBinaryOfflineImport: opts.allowOfficialBinaryOfflineImport }
      : {}),
    signedTheme: check.signedTheme, trustedEd25519Pubkeys: opts.trustedEd25519Pubkeys,
    isZipInstall: true,
    zipSha256: actualSha, locale: opts.locale,
  });
  return fileCheck.ok ? { ok: true, manifest: check.manifest, signedTheme: check.signedTheme, parsed, actualSha } : fileCheck;
}

export function assertSafeEngineRuntimeCacheDir(cacheDir, symlinkError = 'zip_symlink_not_allowed') {
  let entries = 0;
  for (const entry of fsSafe.iterateDirectorySync(cacheDir)) {
    if (++entries > 4096) throw new Error('dlc_runtime_cache_too_many_entries');
    const abs = path.join(cacheDir, entry.name);
    const stat = fs.lstatSync(abs);
    if (stat.isSymbolicLink()) throw new Error(symlinkError);
    if (!stat.isFile()) throw new Error('invalid_entry');
    if (path.extname(entry.name).toLowerCase() !== '.mp4') throw new Error('dlc_disallowed_extension');
  }
}

export function installLocalEnginePackage(packId, opts, deps) {
  const defaultPack = deps.defaultPack;
  const id = String(packId || defaultPack.id).trim() || defaultPack.id;
  const platform = opts.platform ?? process.platform;
  if (!deps.DLC_PACK_ID_RE.test(id)) return { ok: false, error: 'invalid_pack_id' };
  if (id !== defaultPack.id) return { ok: false, error: 'unsupported_local_engine_dlc' };
  if (platform !== 'win32') return { ok: false, error: 'unsupported_platform', platform, requiredPlatform: 'win32' };
  const dlcDir = deps.getDlcRootDir(opts), key = deps.statusKey(id, opts), targetDir = path.join(dlcDir, id), payloads = new Map();
  try {
    if (fs.existsSync(targetDir)) {
      const targetStat = fs.lstatSync(targetDir);
      if (targetStat.isSymbolicLink()) throw new Error('refused_symlink_migration');
      if (targetStat.isDirectory() && opts.forceLocalReceipt !== true) {
        const existingFiles = new Map();
        let canInspect = true;
        let visited = 0;
        let remaining = MAX_DLC_UNCOMPRESSED_BYTES;
        const visit = (dir, depth = 0) => {
          if (depth > 8) { canInspect = false; return; }
          for (const entry of fsSafe.iterateDirectorySync(dir)) {
            if (++visited > MAX_DLC_FILE_COUNT * 4) { canInspect = false; return; }
            const abs = path.join(dir, entry.name), stat = fs.lstatSync(abs);
            if (stat.isSymbolicLink()) { canInspect = false; return; }
            if (stat.isDirectory()) {
              if (dir === targetDir && id === 'wallpaper-scene-engine' && entry.name === 'rendered-cache') continue;
              visit(abs, depth + 1);
              if (!canInspect) return;
            } else if (stat.isFile()) {
              const rel = path.relative(targetDir, abs).split(path.sep).join('/');
              if (!['dlc.manifest.json', 'manifest.json', '.dlc-meta.json'].includes(rel)) {
                if (existingFiles.size >= MAX_DLC_FILE_COUNT || stat.size > remaining) { canInspect = false; return; }
                const data = fsSafe.readBoundedRegularFileSync(abs, remaining);
                remaining -= data.length;
                existingFiles.set(rel, data);
              }
            } else {
              canInspect = false;
              return;
            }
          }
        };
        visit(targetDir);
        const bridgeRel = 'bin/obsidian-prism-wgc-bridge.exe';
        if (canInspect && existingFiles.size === 1 && existingFiles.has(bridgeRel)) {
          const trust = verifyTrustedEngineFiles(id, existingFiles, {
            sha256Hex: deps.sha256Hex, trustedEngineReleases: opts.trustedEngineReleases,
            checkZipHash: false, localBridgeMode: false, locale: opts.locale,
          });
          if (trust.ok) {
            let manifestHealthy = true;
            const mFile = DLC_MANIFEST_FILES.map((n) => path.join(targetDir, n)).find((p) => {
              try { const st = fs.lstatSync(p); return st.isFile() && !st.isSymbolicLink(); } catch { return false; }
            });
            if (mFile) {
              try {
                const mObj = JSON.parse(fs.readFileSync(mFile, 'utf8').replace(/^\uFEFF/, ''));
                const mCheck = deps.validateDlcPackManifest(mObj, {
                  expectedPackId: id, currentPrismVersion: opts.currentPrismVersion || null, platform, arch: opts.arch, locale: opts.locale,
                });
                const exeDigest = deps.sha256Hex(existingFiles.get(bridgeRel));
                const declKeys = mCheck.ok ? Object.keys(mCheck.manifest.integrity.files) : [];
                if (!mCheck.ok || declKeys.length !== 1 || declKeys[0] !== bridgeRel || mCheck.manifest.integrity.files[bridgeRel] !== exeDigest) {
                  manifestHealthy = false;
                }
              } catch {
                manifestHealthy = false;
              }
            }
            if (manifestHealthy) payloads.set(bridgeRel, existingFiles.get(bridgeRel));
          }
        }
      }
    }
    if (payloads.size === 0) payloads.set('local-bridge.txt', Buffer.from(deps.localBridgeReceipt));
    const integrityFiles = Object.fromEntries([...payloads].map(([rel, data]) => [rel, deps.sha256Hex(data)]));
    const check = deps.validateDlcPackManifest({ ...defaultPack, integrity: { algorithm: 'sha256', files: integrityFiles } }, {
      expectedPackId: id, currentPrismVersion: opts.currentPrismVersion || null, platform, arch: opts.arch, locale: opts.locale,
    });
    if (!check.ok) return check;
    const fileCheck = validateDlcPackageFiles(check.manifest, payloads, {
      sha256Hex: deps.sha256Hex, trustedEngineReleases: opts.trustedEngineReleases,
      checkZipHash: false, localBridgeMode: true, locale: opts.locale,
    });
    if (!fileCheck.ok) return fileCheck;
    const manifestData = Buffer.from(`${JSON.stringify(check.manifest, null, 2)}\n`, 'utf8');
    const entries = [...payloads].map(([rel, data]) => ({ path: rel, segments: rel.split('/'), data }));
    for (const name of DLC_MANIFEST_FILES) entries.push({ path: name, segments: [name], data: manifestData });
    deps.bumpEpoch(key);
    deps.abortInflight(key);
    const installed = deps.atomicExtractZipEntries(entries, check.manifest, dlcDir, {
      source: 'local-we-bridge', mode: 'local-we-bridge', totalBytes: entries.reduce((total, entry) => total + entry.data.length, 0),
    });
    if (!installed.ok) {
      deps.setInstallState(key, id, 'error', 0, manifestData.length, 0, installed.error);
      return installed;
    }
    deps.setInstallState(key, id, 'done', manifestData.length, manifestData.length, 100);
    return { ...installed, mode: 'local-we-bridge', manifest: check.manifest };
  } catch (error) {
    const code = String(error?.message || 'local_engine_dlc_install_failed');
    deps.setInstallState(key, id, 'error', 0, 0, 0, code);
    return { ok: false, error: code };
  }
}

export function isPlainDlcObject(value) {
  return isPlainObject(value);
}

export function commitValidatedDlcEntries(entries, manifest, dlcDir, meta, deps) {
  const renameDir = typeof deps.renameSync === 'function' ? deps.renameSync : fs.renameSync;
  const writeExclusive = (filePath, data) => {
    const fd = fs.openSync(filePath, 'wx', 0o600);
    try { fs.writeFileSync(fd, data); try { fs.fsyncSync(fd); } catch {} } finally { fs.closeSync(fd); }
  };
  const removeTree = (target) => { if (target) try { fs.rmSync(target, { recursive: true, force: true }); } catch {} };
  let realDlc, targetDir, targetExists, targetIsFile = false;
  try {
    ({ realDlc, targetDir, exists: targetExists, isFile: targetIsFile = false } = deps.resolveSafePackTarget(dlcDir, manifest.id, { createDlcDir: true, allowNonDirTarget: true }));
  } catch (error) {
    return { ok: false, error: String(error?.message || 'target_stat_failed') };
  }
  const nonce = crypto.randomBytes(6).toString('hex');
  let stagingDir = path.join(dlcDir, `.staging-${manifest.id}-${process.pid}-${nonce}`), backupDir = null;
  try {
    fs.mkdirSync(stagingDir, { mode: 0o700 });
    const realStaging = fs.realpathSync(stagingDir);
    if (!deps.isWithinDir(realStaging, realDlc, false)) throw new Error('refused_symlink_staging');
    for (const entry of entries) {
      const destFile = path.resolve(stagingDir, ...entry.segments);
      if (!deps.isWithinDir(destFile, stagingDir, false)) throw new Error('zip_slip_detected');
      const parentDir = path.dirname(destFile);
      fs.mkdirSync(parentDir, { recursive: true, mode: 0o700 });
      deps.assertNoSymlink(parentDir, { expectDir: true });
      if (!deps.isWithinDir(fs.realpathSync(parentDir), realStaging, true)) throw new Error('zip_slip_detected');
      writeExclusive(destFile, entry.data);
    }
    const periodicManifest = manifest.id === 'periodic-keyboard-3d'
      && (entries.find((entry) => entry.path === 'dlc.manifest.json') || entries.find((entry) => entry.path === 'manifest.json'));
    const manifestSha256 = periodicManifest && crypto.createHash('sha256').update(periodicManifest.data).digest('hex');
    const metaJson = `${JSON.stringify({ ...(manifestSha256 ? { manifestSha256 } : {}), id: manifest.id, version: manifest.version, source: meta.source || 'offline', ...(meta.mode ? { mode: meta.mode } : {}), sha256: meta.sha256 || '', totalBytes: meta.totalBytes || 0, fileCount: entries.length, installedAt: new Date().toISOString() }, null, 2)}\n`;
    writeExclusive(path.join(stagingDir, '.dlc-meta.json'), Buffer.from(metaJson, 'utf8'));
    if (targetExists) {
      backupDir = path.join(dlcDir, `.backup-${manifest.id}-${process.pid}-${nonce}`);
      renameDir(targetDir, backupDir);
      try {
        renameDir(stagingDir, targetDir);
        stagingDir = null;
        if (!targetIsFile && manifest.id === 'wallpaper-scene-engine' && manifest.kind === 'engine-dlc') {
          const prevCacheDir = path.join(backupDir, 'rendered-cache');
          if (fs.existsSync(prevCacheDir)) {
            const cacheStat = fs.lstatSync(prevCacheDir);
            if (cacheStat.isSymbolicLink() || !cacheStat.isDirectory()) throw new Error('refused_symlink_migration');
            assertSafeEngineRuntimeCacheDir(prevCacheDir, 'refused_symlink_migration');
            renameDir(prevCacheDir, path.join(targetDir, 'rendered-cache'));
          }
        }
      } catch (error) {
        let rollbackError = null;
        try {
          if (fs.existsSync(targetDir)) removeTree(targetDir);
          renameDir(backupDir, targetDir);
        } catch (rbErr) {
          rollbackError = rbErr;
        }
        const preservedBackupDir = backupDir;
        backupDir = null;
        if (rollbackError) {
          throw Object.assign(
            new Error(
              `DLC update failed (${String(error?.message || error)}) and rollback restore failed (${String(rollbackError?.message || rollbackError)}). `
              + `Preserved backup at: ${preservedBackupDir}`
            ),
            {
              code: 'dlc_rollback_failed',
              cause: error,
              rollbackError,
              backupDir: preservedBackupDir,
              targetDir,
            }
          );
        }
        throw error;
      }
      removeTree(backupDir);
      backupDir = null;
    } else {
      renameDir(stagingDir, targetDir);
      stagingDir = null;
    }
    deps.clearMigrationTombstone(manifest.id, dlcDir);
    return { ok: true, id: manifest.id, version: manifest.version, manifest, fileCount: entries.length, totalBytes: meta.totalBytes || 0, sha256: meta.sha256 || '', installDir: targetDir };
  } catch (error) {
    return {
      ok: false,
      ...(error?.code ? { code: error.code } : {}),
      error: String(error?.message || 'dlc_extract_failed'),
      ...(error?.backupDir ? {
        backupDir: error.backupDir,
        targetDir: error.targetDir,
        rollbackFailed: true,
        recoverySteps: [
          'Close any process or viewer locking the DLC directory.',
          `Move or rename "${error.backupDir}" back to "${error.targetDir}", or retry reinstalling the DLC.`,
          'Verify DLC integrity after restore.',
        ],
      } : {}),
    };
  } finally {
    removeTree(stagingDir);
    removeTree(backupDir);
  }
}
