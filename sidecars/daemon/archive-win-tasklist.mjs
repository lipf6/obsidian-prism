// Windows tasklist.exe CSV parsing & targeted two-stage /V lookup helpers (0 WMI, fail-closed)

export const WIN_ANTIGRAVITY_EXE_RE = /^antigravity\.exe$/i;
export const WIN_TASKLIST_BASE_ARGS = ['/NH', '/FO', 'CSV'];
export const WIN_TASKLIST_ANTIGRAVITY_VERBOSE_ARGS = ['/FI', 'IMAGENAME eq Antigravity.exe', '/NH', '/FO', 'CSV', '/V'];

export const WIN_TASKLIST_NO_MATCH_RE = /^(?:INFO|信息|資訊|情報|정보|INFORMACI[ÓO]N|INFORMATION|B[İI]LG[İI]|ИНФОРМАЦИЯ)\s*[:：]/i;

export function formatProbeErrorCode(err) {
  if (err?.code) return String(err.code);
  if (err?.killed || err?.signal === 'SIGTERM') return 'ETIMEDOUT';
  return 'ERR';
}

export function parseCsvFields(line) {
  const s = String(line || '').trim();
  if (!s) return [];
  const fields = [];
  let i = 0;
  while (i < s.length) {
    if (s[i] === '"') {
      i += 1;
      let val = '';
      while (i < s.length) {
        if (s[i] === '"') {
          if (s[i + 1] === '"') {
            val += '"';
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        val += s[i];
        i += 1;
      }
      fields.push(val);
      while (i < s.length && s[i] !== ',') i += 1;
      if (i < s.length && s[i] === ',') {
        i += 1;
        if (i === s.length) fields.push('');
      }
    } else {
      const nextComma = s.indexOf(',', i);
      if (nextComma < 0) {
        fields.push(s.slice(i).trim());
        break;
      }
      fields.push(s.slice(i, nextComma).trim());
      i = nextComma + 1;
      if (i === s.length) fields.push('');
    }
  }
  return fields;
}

export function decodeWindowsConsoleOutput(buf) {
  if (typeof buf === 'string') return buf;
  if (!buf || (typeof buf.byteLength !== 'number' && !Buffer.isBuffer(buf))) return String(buf ?? '');
  const raw = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  if (raw.length === 0) return '';
  const utf8 = raw.toString('utf8');
  if (!utf8.includes('\uFFFD')) return utf8;
  for (const enc of ['gb18030', 'big5', 'shift_jis', 'euc-kr']) {
    try {
      const decoded = new TextDecoder(enc, { fatal: false }).decode(raw);
      if (!decoded.includes('\uFFFD')) return decoded;
    } catch {}
  }
  try {
    return new TextDecoder('gb18030', { fatal: false }).decode(raw);
  } catch {}
  return utf8;
}

export function needsAntigravityVerboseLookup(baseCsvText, selfPid) {
  for (const rawLine of String(baseCsvText || '').split(/\r?\n/)) {
    const fields = parseCsvFields(rawLine);
    if (fields.length < 2) continue;
    const imageName = fields[0];
    const pid = Number(fields[1]);
    if (!imageName || !Number.isInteger(pid)) continue;
    if (Number.isInteger(selfPid) && selfPid > 0 && pid === selfPid) continue;
    if (WIN_ANTIGRAVITY_EXE_RE.test(imageName) && fields.length < 9) return true;
  }
  return false;
}

export function mergeWindowsAntigravityVerboseCsv(baseCsvText, verboseCsvRaw) {
  const verboseText = decodeWindowsConsoleOutput(verboseCsvRaw).trim();
  if (!verboseText) return baseCsvText;
  const verboseLines = verboseText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const verboseAgRows = [];
  const seenPids = new Set();
  for (const line of verboseLines) {
    const fields = parseCsvFields(line);
    if (fields.length >= 9 && WIN_ANTIGRAVITY_EXE_RE.test(fields[0])) {
      const pid = Number(fields[1]);
      if (Number.isInteger(pid) && !seenPids.has(pid)) {
        seenPids.add(pid);
        verboseAgRows.push(line);
      }
    }
  }
  const isLocalizedNoMatch = verboseAgRows.length === 0 && verboseLines.length > 0 && verboseLines.every((l) => WIN_TASKLIST_NO_MATCH_RE.test(l));
  if (verboseAgRows.length === 0 && !isLocalizedNoMatch) return baseCsvText;
  const merged = [];
  for (const rawLine of String(baseCsvText || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const fields = parseCsvFields(line);
    if (fields.length >= 2 && WIN_ANTIGRAVITY_EXE_RE.test(fields[0]) && Number.isInteger(Number(fields[1]))) continue;
    merged.push(line);
  }
  merged.push(...verboseAgRows);
  return merged.join('\r\n');
}

const WIN_TASKLIST_LS_ARGS = ['/FI', 'IMAGENAME eq language_server*', '/NH', '/FO', 'CSV'];
const WIN_TASKLIST_AGY_ARGS = ['/FI', 'IMAGENAME eq agy.exe', '/NH', '/FO', 'CSV'];
const WIN_TASKLIST_SENTINEL_ROW = '"System Idle Process","0","Services","0","8 K"';

function parseTargetedTasklistBatch(rawBuf, expected, minCols = 2) {
  const text = decodeWindowsConsoleOutput(rawBuf).trim();
  if (!text) return { ok: false, rows: [] };
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { ok: false, rows: [] };
  const rows = [];
  for (const line of lines) {
    const fields = parseCsvFields(line);
    if (lines.length === 1 && WIN_TASKLIST_NO_MATCH_RE.test(line)) return { ok: true, rows: [] };
    if (fields.length < minCols || !expected.test(fields[0]) || !/^[1-9]\d*$/.test(fields[1])) return { ok: false };
    rows.push(line);
  }
  return { ok: true, rows };
}

function combineTargetedGateCsv(lsRaw, agRaw, agyRaw) {
  const ls = parseTargetedTasklistBatch(lsRaw, /^language_server.*\.exe$/i);
  const ag = parseTargetedTasklistBatch(agRaw, WIN_ANTIGRAVITY_EXE_RE, 9);
  const agy = parseTargetedTasklistBatch(agyRaw, /^agy\.exe$/i);
  if (!ls.ok || !ag.ok || !agy.ok) return '';
  return [WIN_TASKLIST_SENTINEL_ROW, ...ls.rows, ...ag.rows, ...agy.rows].join('\r\n');
}

function queryWindowsTargetedFallbackSync(exec) {
  const opts = { encoding: 'buffer', windowsHide: true, timeout: 10000, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] };
  const lsRaw = exec('tasklist.exe', WIN_TASKLIST_LS_ARGS, opts);
  const agRaw = exec('tasklist.exe', WIN_TASKLIST_ANTIGRAVITY_VERBOSE_ARGS, opts);
  const agyRaw = exec('tasklist.exe', WIN_TASKLIST_AGY_ARGS, opts);
  return combineTargetedGateCsv(lsRaw, agRaw, agyRaw);
}

async function queryWindowsTargetedFallbackAsync(execAsync) {
  const opts = { encoding: 'buffer', windowsHide: true, timeout: 10000, maxBuffer: 4 * 1024 * 1024 };
  const [lsRaw, agRaw, agyRaw] = await Promise.all([
    execAsync('tasklist.exe', WIN_TASKLIST_LS_ARGS, opts),
    execAsync('tasklist.exe', WIN_TASKLIST_ANTIGRAVITY_VERBOSE_ARGS, opts),
    execAsync('tasklist.exe', WIN_TASKLIST_AGY_ARGS, opts),
  ]);
  return combineTargetedGateCsv(lsRaw, agRaw, agyRaw);
}

export function queryWindowsGateCsvSync(exec, selfPid) {
  let baseRaw;
  try {
    baseRaw = exec('tasklist.exe', WIN_TASKLIST_BASE_ARGS, { encoding: 'buffer', windowsHide: true, timeout: 7000, maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    if (formatProbeErrorCode(err) !== 'ETIMEDOUT') throw err;
    return queryWindowsTargetedFallbackSync(exec);
  }
  const baseText = decodeWindowsConsoleOutput(baseRaw);
  if (!needsAntigravityVerboseLookup(baseText, selfPid)) return baseText;
  const verboseRaw = exec('tasklist.exe', WIN_TASKLIST_ANTIGRAVITY_VERBOSE_ARGS, { encoding: 'buffer', windowsHide: true, timeout: 10000, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  return mergeWindowsAntigravityVerboseCsv(baseText, verboseRaw);
}

export async function queryWindowsGateCsvAsync(execAsync, selfPid) {
  let baseRaw;
  try {
    baseRaw = await execAsync('tasklist.exe', WIN_TASKLIST_BASE_ARGS, { encoding: 'buffer', windowsHide: true, timeout: 7000, maxBuffer: 8 * 1024 * 1024 });
  } catch (err) {
    if (formatProbeErrorCode(err) !== 'ETIMEDOUT') throw err;
    return await queryWindowsTargetedFallbackAsync(execAsync);
  }
  const baseText = decodeWindowsConsoleOutput(baseRaw);
  if (!needsAntigravityVerboseLookup(baseText, selfPid)) return baseText;
  const verboseRaw = await execAsync('tasklist.exe', WIN_TASKLIST_ANTIGRAVITY_VERBOSE_ARGS, { encoding: 'buffer', windowsHide: true, timeout: 10000, maxBuffer: 4 * 1024 * 1024 });
  return mergeWindowsAntigravityVerboseCsv(baseText, verboseRaw);
}
