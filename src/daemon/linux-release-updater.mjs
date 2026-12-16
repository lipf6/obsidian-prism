// Pure-Node Linux portable .tar.gz safe extractor & detached silent hot-upgrade launcher (0 external deps)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const TAR_BLOCK = 512;
const DEFAULT_MAX_EXTRACT_BYTES = 128 * 1024 * 1024;
const DEFAULT_MAX_FILES = 2000;
const MAX_METADATA_BYTES = 65536;

function readStr(buf, start, len) {
  let end = start + len;
  for (let i = start; i < end; i++) {
    if (buf[i] === 0) {
      end = i;
      break;
    }
  }
  return buf.subarray(start, end).toString('utf8');
}

function readOctal(buf, start, len) {
  const raw = readStr(buf, start, len).trim();
  if (!raw) return 0;
  if (!/^[0-7]+$/.test(raw)) return -1;
  const val = Number.parseInt(raw, 8);
  return Number.isSafeInteger(val) && val >= 0 ? val : -1;
}

function isZeroBlock(buf, offset) {
  for (let i = 0; i < TAR_BLOCK; i++) {
    if (buf[offset + i] !== 0) return false;
  }
  return true;
}

function parsePaxPath(buf) {
  let pos = 0;
  let paxPath = null;
  while (pos < buf.length) {
    const spaceIdx = buf.indexOf(0x20, pos);
    if (spaceIdx <= pos) throw new Error('invalid_pax_header');
    const lenStr = buf.subarray(pos, spaceIdx).toString('ascii');
    if (!/^[1-9]\d*$/.test(lenStr)) throw new Error('invalid_pax_header');
    const recLen = Number.parseInt(lenStr, 10);
    const recEnd = pos + recLen;
    if (!Number.isSafeInteger(recLen) || recEnd > buf.length || recLen <= (spaceIdx - pos + 2)) {
      throw new Error('invalid_pax_header');
    }
    if (buf[recEnd - 1] !== 0x0a) throw new Error('invalid_pax_header');
    const body = buf.subarray(spaceIdx + 1, recEnd - 1);
    const eqIdx = body.indexOf(0x3d);
    if (eqIdx <= 0) throw new Error('invalid_pax_header');
    const key = body.subarray(0, eqIdx).toString('utf8');
    if (key === 'path') {
      paxPath = body.subarray(eqIdx + 1).toString('utf8');
    }
    pos = recEnd;
  }
  return paxPath;
}

function normalizeSafeTarRelPath(rawName) {
  const orig = String(rawName || '');
  if (orig.includes('\0') || orig.includes('\\')) return null;
  let s = orig.trim();
  while (s.startsWith('./')) s = s.slice(2);
  while (s.endsWith('/')) s = s.slice(0, -1);
  if (!s || s.startsWith('/') || /^[a-zA-Z]:/.test(s)) return null;
  const segs = s.split('/');
  for (const seg of segs) {
    if (!seg || seg === '.' || seg === '..') return null;
  }
  return segs.join('/');
}

export function extractLinuxTarGzSafe(gzBuf, destDir, {
  maxExtractBytes = DEFAULT_MAX_EXTRACT_BYTES,
  maxFiles = DEFAULT_MAX_FILES,
} = {}) {
  let tarBuf;
  try {
    tarBuf = zlib.gunzipSync(gzBuf, { maxOutputLength: maxExtractBytes });
  } catch (err) {
    if (err?.code === 'ERR_BUFFER_TOO_LARGE' || err?.code === 'ERR_BUFFER_OUT_OF_RANGE') {
      throw new Error('tar_extract_limit_exceeded');
    }
    throw err;
  }
  const absDest = path.resolve(destDir);
  const destPrefix = absDest.endsWith(path.sep) ? absDest : absDest + path.sep;
  let offset = 0;
  let totalBytes = 0;
  let fileCount = 0;
  let pendingLongName = null;
  let pendingPaxPath = null;

  while (offset + TAR_BLOCK <= tarBuf.length) {
    if (isZeroBlock(tarBuf, offset)) break;
    const typeFlag = String.fromCharCode(tarBuf[offset + 156] || 48);
    const size = readOctal(tarBuf, offset + 124, 12);
    if (size < 0 || offset + TAR_BLOCK + size > tarBuf.length) {
      throw new Error('invalid_tar_entry_size');
    }
    const dataStart = offset + TAR_BLOCK;
    const dataEnd = dataStart + size;
    const nextOffset = dataStart + Math.ceil(size / TAR_BLOCK) * TAR_BLOCK;

    if (typeFlag === 'L') {
      if (size > MAX_METADATA_BYTES) throw new Error('tar_metadata_limit_exceeded');
      pendingLongName = tarBuf.subarray(dataStart, dataEnd).toString('utf8').replace(/\0+$/, '');
      offset = nextOffset;
      continue;
    }
    if (typeFlag === 'x') {
      if (size > MAX_METADATA_BYTES) throw new Error('tar_metadata_limit_exceeded');
      const paxPath = parsePaxPath(tarBuf.subarray(dataStart, dataEnd));
      if (paxPath !== null) pendingPaxPath = paxPath;
      offset = nextOffset;
      continue;
    }
    if (typeFlag === 'g') {
      if (size > MAX_METADATA_BYTES) throw new Error('tar_metadata_limit_exceeded');
      offset = nextOffset;
      continue;
    }

    const namePart = readStr(tarBuf, offset, 100);
    const prefixPart = readStr(tarBuf, offset + 345, 155);
    const rawName = pendingPaxPath !== null
      ? pendingPaxPath
      : pendingLongName !== null
        ? pendingLongName
        : (prefixPart ? `${prefixPart}/${namePart}` : namePart);
    pendingPaxPath = null;
    pendingLongName = null;

    if (typeFlag === '1' || typeFlag === '2') {
      throw new Error('refused_tar_symlink');
    }
    if (typeFlag !== '0' && typeFlag !== '\0' && typeFlag !== '5') {
      throw new Error('refused_tar_entry_type');
    }

    const relPath = normalizeSafeTarRelPath(rawName);
    if (!relPath) {
      if (typeFlag === '5' && (rawName === './' || rawName === '.')) {
        offset = nextOffset;
        continue;
      }
      throw new Error('unsafe_tar_path');
    }

    const outPath = path.resolve(absDest, ...relPath.split('/'));
    if (!outPath.startsWith(destPrefix)) {
      throw new Error('tar_path_escape');
    }

    if (typeFlag === '5') {
      fs.mkdirSync(outPath, { recursive: true, mode: 0o755 });
    } else {
      fileCount += 1;
      totalBytes += size;
      if (fileCount > maxFiles || totalBytes > maxExtractBytes) {
        throw new Error('tar_extract_limit_exceeded');
      }
      fs.mkdirSync(path.dirname(outPath), { recursive: true, mode: 0o755 });
      const mode = readOctal(tarBuf, offset + 100, 8);
      const safeMode = mode > 0 ? (mode & 0o755) | 0o600 : 0o644;
      const fd = fs.openSync(outPath, 'wx', safeMode);
      try {
        fs.writeFileSync(fd, tarBuf.subarray(dataStart, dataEnd));
      } finally {
        fs.closeSync(fd);
      }
    }
    offset = nextOffset;
  }
  return { fileCount, totalBytes };
}

export function stageAndSpawnLinuxUpgrade({
  buf,
  tmpDir,
  targetDir = '',
  lstatSyncFn = fs.lstatSync,
  spawnFn,
  nodeExecPath = process.execPath,
  env = process.env,
  maxExtractBytes,
  maxFiles,
} = {}) {
  extractLinuxTarGzSafe(buf, tmpDir, { maxExtractBytes, maxFiles });
  const installerJs = path.join(tmpDir, 'obsidian-prism-linux', 'native-plugin', 'tools', 'install-plugin.cjs');
  let st = null;
  try {
    st = lstatSyncFn(installerJs);
  } catch {
    throw new Error('linux_installer_entry_missing');
  }
  if (!st || (typeof st.isSymbolicLink === 'function' && st.isSymbolicLink()) || (typeof st.isFile === 'function' && !st.isFile())) {
    throw new Error('linux_installer_entry_missing');
  }
  const args = [installerJs, '--install'];
  if (typeof targetDir === 'string' && targetDir.trim()) {
    args.push('--target', path.resolve(targetDir.trim()));
  }
  const child = spawnFn(nodeExecPath, args, {
    detached: true,
    cwd: path.dirname(installerJs),
    stdio: 'ignore',
    env: { ...(env || process.env), ELECTRON_RUN_AS_NODE: '1' },
  });
  child?.on?.('error', () => {});
  child?.unref?.();
  return { installerJs };
}
