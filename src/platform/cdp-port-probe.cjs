// Standalone loopback CDP /json/version probe helper (eliminates inline node -e AV heuristics).
'use strict';

const http = require('node:http');

function isAntigravityCdpVersionInfo(info, port) {
  if (!info || typeof info !== 'object') return false;
  const browserSig = `${String(info.Browser || '')} ${String(info['User-Agent'] || '')}`;
  if (/\bEdg\//i.test(browserSig) && !/\bAntigravity\b/i.test(browserSig)) {
    return false;
  }
  const wsUrl = typeof info.webSocketDebuggerUrl === 'string' ? info.webSocketDebuggerUrl.trim() : '';
  if (!wsUrl) return false;
  try {
    const parsed = new URL(wsUrl);
    const hostOk = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '[::1]';
    const portNum = parsed.port ? Number(parsed.port) : 80;
    return parsed.protocol === 'ws:' && hostOk && portNum === port && parsed.pathname.startsWith('/devtools/browser/');
  } catch {
    return false;
  }
}

function hasAntigravityCdpTarget(targets) {
  if (!Array.isArray(targets) || targets.length === 0) return false;
  return targets.some((t) => {
    if (!t || (t.type !== 'page' && t.type !== 'iframe') || !t.webSocketDebuggerUrl) return false;
    const url = String(t.url || '').trim().toLowerCase();
    const title = String(t.title || '').trim();
    if (!url) return false;
    if (url.startsWith('vscode-file://') || url.startsWith('app://') || url.startsWith('plugin:')) return true;
    if (url.startsWith('file://')) return /workbench|antigravity/i.test(url) || /\bantigravity\b/i.test(title);
    if (/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$)/i.test(url)) {
      return /\bantigravity\b/i.test(title) || /\/launchpad(?:\.html)?(?:[?#]|$)/i.test(url);
    }
    return false;
  });
}

function fetchLoopbackJson(port, jsonPath, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      resolve(val);
    };
    let req;
    try {
      req = http.get(
        { host: '127.0.0.1', port, path: jsonPath, timeout: timeoutMs },
        (res) => {
          if (res.statusCode !== 200) {
            try { res.resume(); } catch {}
            finish(null);
            return;
          }
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            body += chunk;
            if (body.length > 262144) {
              try { req.destroy(); } catch {}
              finish(null);
            }
          });
          res.on('end', () => {
            try { finish(JSON.parse(body)); } catch { finish(null); }
          });
          res.on('error', () => finish(null));
        }
      );
      req.on('timeout', () => {
        try { req.destroy(); } catch {}
        finish(null);
      });
      req.on('error', () => finish(null));
    } catch {
      finish(null);
    }
  });
}

async function probeCdpPort(port, timeoutMs = 1000, verifyTargets = false) {
  const p = Number(port);
  if (!Number.isInteger(p) || p < 1 || p > 65535) return false;
  const clampedTimeout = Math.max(200, Math.min(4000, Number(timeoutMs) || 1000));
  const info = await fetchLoopbackJson(p, '/json/version', clampedTimeout);
  if (!isAntigravityCdpVersionInfo(info, p)) return false;
  if (!verifyTargets) return true;
  const sig = `${String(info?.Browser || '')} ${String(info?.['User-Agent'] || '')}`;
  if (/\bAntigravity\b/i.test(sig)) return true;
  const targets = await fetchLoopbackJson(p, '/json/list', clampedTimeout);
  return hasAntigravityCdpTarget(targets);
}

if (require.main === module) {
  const portArg = Number(process.argv[2]);
  const timeoutArg = Number(process.argv[3]) || 1000;
  const verifyTargetsArg = process.argv[4] === '1';
  probeCdpPort(portArg, timeoutArg, verifyTargetsArg).then((ok) => {
    process.exit(ok ? 0 : 1);
  });
}

module.exports = {
  isAntigravityCdpVersionInfo,
  hasAntigravityCdpTarget,
  probeCdpPort,
};
