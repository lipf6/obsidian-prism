// Obsidian Prism DLC 官方信任根常量（L0，零副作用）
'use strict';

const PERIODIC_3D_MIN_VERSION = '1.1.0';

const PERIODIC_3D_TRUSTED_FILES = Object.freeze({
  'pbr-grain-assets.js': Object.freeze(['42bb4854a3be43537f2c29a5218b5670bfd3a420028e3c6067fab994a3132a53']),
  'audio-fx.js': Object.freeze(['4a63607e6b214a3db938a930053e7054361412fcf14e62b22e169db826c42d09']),
  'oled-cyber-screen.js': Object.freeze([
    '023ff73b8273d15f843503a3bb26076cbad37b506cba5e04a981884dbefb70c8',
    'c1447a21098557b04aa3d09c067863bb174399e2786b3cbbb9ce1431ca59aa65',
    '1d0caf8560d5f0e1853c3a40d7c4d5d10672ef060dad78d85242575517ac74bc',
  ]),
  'keyboard-3d-gl.js': Object.freeze(['5e4c7d024256a85cf150746cc54ab72e9dbb3452fc44070b568a42ab1c4543f9']),
  'bento-ui.js': Object.freeze([
    '5d1ae4ea3887bcfe1968a3f107782645ea9bc853052f07e7daecff763d30179b',
    '75d762f21393dd958cfdd9d29f86d5bdacdafb79c863c72def596360ccf9b9e7',
  ]),
  'periodic-picker.js': Object.freeze([
    'c4d7b9908f5888c1b794f7d001184936caba4bcbec2091444824b10a9a96a9f3',
    '01d155d024202384da27636ad614b54bd4acb2c493f029ec3e816f246897c06e',
    '6fa58f7256dada4656de9c7893591625e0ee37f6c2e8b45803cc06a28cf9fe56',
    'bbae829fbf18411aaf38fd41b7a482b246ac0db834b5d77fc58c9908f57e9516',
    '2a38dcafcd761108a628c14c199cd281896c0363361aca5bc920907cbc1699c6',
  ]),
});

/**
 * 校验文件摘要是否命中多版本 SHA-256 白名单（兼容单字符串与字符串数组）。
 */
function isTrustedFileDigest(trustedFilesMap, fileName, digest) {
  if (!trustedFilesMap || typeof trustedFilesMap !== 'object' || !Object.hasOwn(trustedFilesMap, fileName)) return false;
  const accepted = trustedFilesMap[fileName];
  if (typeof digest !== 'string' || !digest) return false;
  if (Array.isArray(accepted)) return accepted.includes(digest);
  return typeof accepted === 'string' && accepted === digest;
}

const WGC_BRIDGE_REL = 'bin/obsidian-prism-wgc-bridge.exe';

// v1.0.0 signed legacy binary hash (keeps --token-only protocol compat).
// CI build-time updater (scripts/build-dlc-pack.mjs --register-wgc-exe / --register-wgc-sha256)
// appends v1.1.0+ SignPath-signed binary SHA-256 entries into WGC_TRUSTED_EXE_SHA256 below.
const WGC_TRUSTED_EXE_SHA256 = Object.freeze([
  '11a2cb29bef0986125dd916ec77bc45dd9ce8bd06b241499e0c3f99e997d4b83',
  '3ab6b34bfb54e2b1e402965aa47b46f85fff55e52d4574fbc4d0f44edc4e2cab',
  'd33dda446b2ee2c97b0b6d9c7ff68a9ee1bf6144ed22ac94bdd0a7c7dc0da78c',
  'b8bda8b31b5fcea9456ed05121b5886ba1f5770ae42a9250dbbd4f1377a2f896',
  'ba0478d57f006d7b952922b9a8028631559fe77f0d2964351c320a611484f4f1',
  'c8a521524ca133e594a8a18229afb2fb0ad3b86ad54fc16ecace802b9bc5ab65',
  // WGC_TRUSTED_EXE_SHA256_APPEND_MARKER
]);

const DLC_OFFICIAL_ED25519_PUBKEYS = Object.freeze(['x2uDORYuzN7hb7bS//VtS+WtpKSlcTgEPGPeaOZAojE=']);

/**
 * 构造 DLC 清单完整性规范化签名原文（L0 纯函数，零副作用）。
 */
function buildDlcIntegritySignPayload(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return '';
  const id = typeof manifest.id === 'string' ? manifest.id.trim() : '';
  const version = typeof manifest.version === 'string' ? manifest.version.trim() : '';
  if (!id || !version || /[\r\n]/.test(id) || /[\r\n]/.test(version)) return '';
  const files = manifest.integrity?.files;
  if (!files || typeof files !== 'object' || Array.isArray(files)) return '';
  const proto = Object.getPrototypeOf(files);
  if (proto !== Object.prototype && proto !== null) return '';
  const keys = Object.keys(files);
  if (keys.length === 0) return '';
  keys.sort();
  const lines = [];
  for (const rel of keys) {
    if (!rel || /[\r\n]/.test(rel) || files[rel] === null || files[rel] === undefined) return '';
    const digest = String(files[rel]).trim().toLowerCase();
    if (!digest || /[\r\n]/.test(digest)) return '';
    lines.push(`${rel}:${digest}`);
  }
  return `obsidian-prism-dlc-v1\n${id}\n${version}\n${lines.join('\n')}`;
}

module.exports = {
  PERIODIC_3D_MIN_VERSION,
  PERIODIC_3D_TRUSTED_FILES,
  WGC_BRIDGE_REL,
  WGC_TRUSTED_EXE_SHA256,
  DLC_OFFICIAL_ED25519_PUBKEYS,
  isTrustedFileDigest,
  buildDlcIntegritySignPayload,
};
