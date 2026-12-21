// 出网 SSRF / DNS Rebinding 防护与防符号链接独占原子落盘工具（L3 安全底座）
import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import fsSafe from '../utils/fs-safe.cjs';

export const BLOCKED_AI_PORTS = new Set([
  21, 22, 23, 25, 53, 110, 135, 139, 143, 445, 1433, 3306, 3389, 5432, 6379, 11211, 27017,
]);

export function parseIpv4Octets(raw) {
  const parts = String(raw || '').split('.');
  if (parts.length !== 4) return null;
  const out = [];
  for (let i = 0; i < 4; i++) {
    if (!/^\d{1,3}$/.test(parts[i])) return null;
    const n = Number(parts[i]);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    out.push(n);
  }
  return out;
}

export function isBlockedCloudOrUnspecifiedIpv4(a, b, c, d) {
  if (a === 0) return true; // 0.0.0.0/8 未指定地址
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 云元数据与链路本地
  if (a === 100 && b === 100 && c === 100 && d === 200) return true; // 阿里云元数据
  if (a >= 224) return true; // 组播与保留地址段（224.0.0.0/4、240.0.0.0/4、255.255.255.255）
  return false;
}

export function isPrivateOrLoopbackIpv4(a, b, c, d) {
  if (isBlockedCloudOrUnspecifiedIpv4(a, b, c, d)) return true;
  if (a === 127) return true; // 127.0.0.0/8 回环
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 基准测试/Clash fake-ip 段
  if (a >= 224) return true; // 组播与保留地址段
  return false;
}

// #437: profile-only HTTP exception. Never infer LAN permission from DNS,
// the proxy setting or a service-wide default. Permit HTTP port 80 or an allowed application port.
export function isLanModelEndpoint(url, allowInsecureHttp) {
  if (allowInsecureHttp !== true) return false;
  const target = url instanceof URL ? url : new URL(url);
  const port = Number(target.port || 80);
  if (target.protocol !== 'http:' || target.username || target.password || (port !== 80 && port < 1024) || BLOCKED_AI_PORTS.has(port)) return false;
  const ip = parseIpv4Octets(target.hostname);
  if (!ip || isBlockedCloudOrUnspecifiedIpv4(...ip)) return false;
  const [a, b] = ip;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

export function isClashFakeIp(rawIp) {
  let ip = String(rawIp || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return false;
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice(7);
    const v4 = parseIpv4Octets(tail);
    if (v4) return v4[0] === 198 && (v4[1] === 18 || v4[1] === 19);
    const hexParts = tail.split(':');
    if (hexParts.length === 2 && /^[0-9a-f]{1,4}$/.test(hexParts[0]) && /^[0-9a-f]{1,4}$/.test(hexParts[1])) {
      const hi = parseInt(hexParts[0], 16);
      const a = (hi >> 8) & 0xff;
      const b = hi & 0xff;
      return a === 198 && (b === 18 || b === 19);
    }
    return false;
  }
  const v4 = parseIpv4Octets(ip);
  return Boolean(v4 && v4[0] === 198 && (v4[1] === 18 || v4[1] === 19));
}

const DARWIN_TUN_IFACE_RE = /^(?:utun\d*|ipsec\d*|ppp\d*|tun\d*|tap\d*|wg\d*)$/i;
const LINUX_TUN_IFACE_RE = /^(?:tun\d*|tap\d*|wg\d*|mihomo[a-z0-9_-]*|utun\d*|tailscale\d*|clash[a-z0-9_-]*|sing-?box[a-z0-9_-]*)$/i;
const WIN_PHYSICAL_IFACE_RE = /\b(?:ethernet|wi-fi|wlan|bluetooth|loopback|teredo|isatap|vethernet|vmware|virtualbox|hyper-v)\b|以太网|无线|本地连接/i;
const WIN_TUN_IFACE_RE = /\b(?:wintun|clash|mihomo|meta|surge|sing-box|singbox|shadowrocket|nekoray|v2ray|xray|tun|tap|tailscale|wireguard)\b/i;
const NON_WIN_PHYSICAL_IFACE_RE = /^(?:lo\d*|eth\d+|en\d+|ens\d+|enp\d+\S*|eno\d+|em\d+|wlan\d+|wlp\d+\S*|awdl\d+|llw\d+|bridge\d+|anpi\d+|ap\d+|gif\d+|stf\d+|docker\d+|veth\S*|br-\S+|virbr\S*|vmnet\d+|vboxnet\d+)$/i;

function isFakeIpV4Octets(v4) {
  return Boolean(v4 && v4[0] === 198 && (v4[1] === 18 || v4[1] === 19));
}

function isLinkLocalOrUnspecifiedAddr(rawAddr) {
  let ip = String(rawAddr || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx >= 0) ip = ip.slice(0, zoneIdx);
  const v4 = parseIpv4Octets(ip);
  if (v4) return v4[0] === 0 || v4[0] === 127 || (v4[0] === 169 && v4[1] === 254);
  if (ip.includes(':')) {
    const h = parseIpv6Hextets(ip);
    if (!h) return true;
    if (h.every((x) => x === 0)) return true;
    if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0 && h[6] === 0 && h[7] === 1) return true;
    if ((h[0] & 0xffc0) === 0xfe80) return true;
    return false;
  }
  return true;
}

export function isPublicDomainHost(rawHost) {
  const host = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || net.isIP(host) !== 0) return false;
  if (isExplicitLoopbackHost(host) || isBlockedSsrfHost(host)) return false;
  if (!host.includes('.')) return false;
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.arpa') || host.endsWith('.localhost')) {
    return false;
  }
  const labels = host.split('.');
  return labels.length >= 2 && labels.every((label) => label.length > 0 && label.length <= 63);
}

/** Normalize and deduplicate pre-validated IP strings/records into { address, family } entries. */
export function normalizePinnedAddresses(rawAddresses) {
  const seen = new Set();
  const out = [];
  for (const entry of Array.isArray(rawAddresses) ? rawAddresses : rawAddresses ? [rawAddresses] : []) {
    const address = String(typeof entry === 'string' ? entry : entry?.address || '').trim().replace(/^\[|\]$/g, '');
    const family = net.isIP(address);
    if (!family || seen.has(address)) continue;
    seen.add(address);
    out.push({ address, family });
  }
  return out;
}

/** Build a Node http/https lookup callback strictly pinned to pre-validated addresses (supports Happy Eyeballs). */
export function createPinnedLookup(pinnedList) {
  const list = normalizePinnedAddresses(pinnedList);
  return (_host, opts, cb) => {
    const fn = typeof opts === 'function' ? opts : cb;
    if (typeof fn !== 'function') return;
    const rawFam = typeof opts === 'number' ? opts : opts?.family;
    const want = rawFam === 'IPv4' ? 4 : rawFam === 'IPv6' ? 6 : Number(rawFam) || 0;
    const matched = want === 4 || want === 6 ? list.filter((e) => e.family === want) : list;
    process.nextTick(() => {
      if (matched.length === 0) {
        fn(Object.assign(new Error('No pinned address matching family'), { code: 'ENOTFOUND' }));
        return;
      }
      if (opts && typeof opts === 'object' && opts.all) fn(null, matched);
      else fn(null, matched[0].address, matched[0].family);
    });
  };
}

/**
 * 零权限只读检测是否存在活跃 TUN/VPN 虚拟网卡特征（仅读取 os.networkInterfaces，绝不启动外部子进程）。
 */
export function detectActiveTunInterface(opts = {}) {
  const platform = opts.platform || process.platform;
  const getIfaces = typeof opts.networkInterfacesFn === 'function' ? opts.networkInterfacesFn : os.networkInterfaces;
  let ifaces;
  try {
    ifaces = getIfaces();
  } catch {
    return false;
  }
  if (!ifaces || typeof ifaces !== 'object') return false;

  for (const [rawName, entries] of Object.entries(ifaces)) {
    if (!Array.isArray(entries) || entries.length === 0) continue;
    const ifName = String(rawName || '').trim();
    if (!ifName) continue;
    const activeAddrs = entries.filter((item) => item && item.internal !== true && typeof item.address === 'string' && item.address.trim());
    if (activeAddrs.length === 0) continue;

    if (activeAddrs.some((item) => isClashFakeIp(item.address))) {
      return true;
    }
    if (!activeAddrs.some((item) => !isLinkLocalOrUnspecifiedAddr(item.address))) {
      continue;
    }
    if (platform === 'win32') {
      if (!WIN_PHYSICAL_IFACE_RE.test(ifName) && WIN_TUN_IFACE_RE.test(ifName)) return true;
    } else if (platform === 'darwin') {
      if (!NON_WIN_PHYSICAL_IFACE_RE.test(ifName) && DARWIN_TUN_IFACE_RE.test(ifName)) return true;
    } else if (!NON_WIN_PHYSICAL_IFACE_RE.test(ifName) && LINUX_TUN_IFACE_RE.test(ifName)) {
      return true;
    }
  }
  return false;
}

export function parseIpv6Hextets(raw) {
  let s = String(raw || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zoneIdx = s.indexOf('%');
  if (zoneIdx >= 0) s = s.slice(0, zoneIdx);
  if (!s.includes(':')) return null;

  let ipv4Tail = null;
  const lastColon = s.lastIndexOf(':');
  const tailPart = s.slice(lastColon + 1);
  if (tailPart.includes('.')) {
    const octets = parseIpv4Octets(tailPart);
    if (!octets) return null;
    ipv4Tail = [(octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]];
    if (lastColon > 0 && s[lastColon - 1] === ':') {
      s = s.slice(0, lastColon + 1);
    } else {
      s = s.slice(0, lastColon);
    }
  }

  const targetGroups = ipv4Tail ? 6 : 8;
  const dblIdx = s.indexOf('::');
  let groups;
  if (dblIdx >= 0) {
    if (s.indexOf('::', dblIdx + 2) >= 0) return null;
    const leftStr = s.slice(0, dblIdx);
    const rightStr = s.slice(dblIdx + 2);
    const left = leftStr ? leftStr.split(':') : [];
    const right = rightStr ? rightStr.split(':') : [];
    const missing = targetGroups - left.length - right.length;
    if (missing < 1) return null;
    groups = [...left, ...new Array(missing).fill('0'), ...right];
  } else {
    groups = s.split(':');
    if (groups.length !== targetGroups) return null;
  }

  const hextets = [];
  for (let i = 0; i < groups.length; i++) {
    if (!/^[0-9a-f]{1,4}$/.test(groups[i])) return null;
    hextets.push(parseInt(groups[i], 16));
  }
  if (ipv4Tail) {
    hextets.push(ipv4Tail[0], ipv4Tail[1]);
  }
  return hextets.length === 8 ? hextets : null;
}

function extractEmbeddedIpv4FromIpv6(h) {
  const isV4Mapped = h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff;
  const isV4Translated = h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0xffff && h[5] === 0;
  const isV4Compatible = h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0;
  const isNat64 =
    h[0] === 0x0064 &&
    h[1] === 0xff9b &&
    ((h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) || h[2] === 0x0001);
  if (isV4Mapped || isV4Translated || isV4Compatible || isNat64) {
    return [h[6] >> 8, h[6] & 0xff, h[7] >> 8, h[7] & 0xff];
  }
  if (h[0] === 0x2002) {
    return [h[1] >> 8, h[1] & 0xff, h[2] >> 8, h[2] & 0xff];
  }
  return null;
}

export const REMOTE_HTTP_CREDENTIALS_ERROR = 'API credentials require HTTPS for non-loopback endpoints unless allowInsecureHttp is explicitly enabled. For plain HTTP without opting in, use HTTPS or enable allowInsecureHttp.';

const MODEL_CREDENTIAL_HEADERS = new Set(['authorization', 'x-api-key', 'x-goog-api-key']);

export function isRemoteInsecureHttpWithCredentials(rawUrl, apiKey = '', headers = null, allowInsecureHttp = false) {
  let url;
  try {
    url = rawUrl instanceof URL ? rawUrl : new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' || isExplicitLoopbackHost(url.hostname)) return false;
  if (allowInsecureHttp === true) return false;
  if (url.username || url.password || String(apiKey || '').trim()) return true;

  const entries = Array.isArray(headers) ? headers
    : typeof headers?.entries === 'function' ? headers.entries()
      : Object.entries(headers || {});
  for (const [name, value] of entries) {
    if (MODEL_CREDENTIAL_HEADERS.has(String(name).trim().toLowerCase()) && String(value || '').trim()) return true;
  }
  return false;
}

export function isExplicitLoopbackHost(rawHost) {
  const host = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host) return false;
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  const v4 = parseIpv4Octets(host);
  if (v4) return v4[0] === 127;
  if (host.includes(':')) {
    const h = parseIpv6Hextets(host);
    if (!h) return false;
    return h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0 && h[6] === 0 && h[7] === 1;
  }
  return false;
}

/**
 * 静态元数据 / 未指定 / 链路本地 SSRF 主机拦截（永远拒绝，即便允许内网/明文 HTTP）。
 */
export function isBlockedSsrfHost(rawHost) {
  const host = String(rawHost || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host) return true;
  if (
    host === 'metadata.google.internal' ||
    host.endsWith('.metadata.google.internal') ||
    host === 'metadata.goog' ||
    host === 'metadata' ||
    host === 'instance-data'
  ) {
    return true;
  }
  const v4 = parseIpv4Octets(host);
  if (v4) {
    return isBlockedCloudOrUnspecifiedIpv4(v4[0], v4[1], v4[2], v4[3]);
  }
  if (host.includes(':')) {
    const h = parseIpv6Hextets(host);
    if (!h) return true;
    if (h.every((x) => x === 0)) return true;
    if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0 && h[6] === 0 && h[7] === 1) {
      return false;
    }
    if ((h[0] & 0xffc0) === 0xfe80) return true; // fe80::/10
    if ((h[0] & 0xff00) === 0xff00) return true; // ff00::/8 组播地址
    if (h[0] === 0xfd00 && h[1] === 0x0ec2) return true; // AWS IMDSv2 IPv6
    const emb = extractEmbeddedIpv4FromIpv6(h);
    if (emb && isBlockedCloudOrUnspecifiedIpv4(emb[0], emb[1], emb[2], emb[3])) return true;
    return false;
  }
  return false;
}

/**
 * 判断解析出的 IP 是否属于私有内网 / 回环 / 云元数据 / 链路本地 / 未指定地址。
 * 用于封堵非回环域名经 DNS Rebinding 解析到内网或本机回环的 SSRF 攻击。
 */
export function isPrivateOrReservedIp(rawIp) {
  const ip = String(rawIp || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;
  const v4 = parseIpv4Octets(ip);
  if (v4) {
    return isPrivateOrLoopbackIpv4(v4[0], v4[1], v4[2], v4[3]);
  }
  if (ip.includes(':')) {
    const h = parseIpv6Hextets(ip);
    if (!h) return true;
    if (h.every((x) => x === 0)) return true; // ::
    if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0 && h[6] === 0 && h[7] === 1) {
      return true; // ::1
    }
    if ((h[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((h[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((h[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    const emb = extractEmbeddedIpv4FromIpv6(h);
    if (emb && isPrivateOrLoopbackIpv4(emb[0], emb[1], emb[2], emb[3])) return true;
    return false;
  }
  return true;
}

/**
 * 对出网目标 URL 执行静态 + DNS 二次解析 SSRF / DNS Rebinding 校验：
 * - 用户显式填写的本机回环（127.0.0.1 / localhost / [::1]）放行（支持本地 Ollama / LM Studio）；
 * - 非回环域名若经 DNS 解析到回环/私有内网/云元数据 IP，立即拦截；
 * - 代理模式下若本地无法解析（ENOTFOUND/EAI_AGAIN），可按 allowUnresolvedForProxy 交由代理处理。
 */
export async function verifyOutboundUrlSafety(urlStr, opts = {}) {
  let target;
  try {
    target = new URL(String(urlStr || ''));
  } catch {
    throw new Error('Invalid request URL');
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new Error(`Unsupported request protocol: ${target.protocol}`);
  }
  const host = target.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  const port = target.port ? Number(target.port) : target.protocol === 'https:' ? 443 : 80;
  if (!host || /[\r\n\0\s]/.test(host)) {
    throw new Error('Invalid target host');
  }
  if (BLOCKED_AI_PORTS.has(port)) {
    throw new Error(`Blocked target port: ${port}`);
  }
  if (isBlockedSsrfHost(host)) {
    throw new Error('Blocked target host (SSRF protection)');
  }

  // 用户显式填写的合法回环端点（如 http://127.0.0.1:11434 / http://localhost:1234 / http://[::1]:8000）放行
  if (isExplicitLoopbackHost(host)) {
    return { ok: true, host, loopback: true };
  }

  // 非回环 IP 字面量：永远拦截 198.18.0.0/15 字面 IP；其余私有/保留地址段拒绝（除非显式配置 allowPrivateIp）
  if (net.isIP(host) !== 0) {
    const h6 = host.includes(':') ? parseIpv6Hextets(host) : null;
    const embFake = h6 ? isFakeIpV4Octets(extractEmbeddedIpv4FromIpv6(h6)) : false;
    if (isClashFakeIp(host) || embFake) {
      throw new Error('Blocked private or reserved IP address (SSRF protection)');
    }
    if (isPrivateOrReservedIp(host) && !opts.allowPrivateIp) {
      throw new Error('Blocked private or reserved IP address (SSRF protection)');
    }
    return { ok: true, host, resolvedAddresses: [host] };
  }

  if (opts.skipDnsLookup) {
    return { ok: true, host, dnsSkipped: true };
  }

  const lookupFn =
    typeof opts.dnsLookup === 'function'
      ? opts.dnsLookup
      : (hostname) => dns.promises.lookup(hostname, { all: true });

  let records;
  try {
    records = await lookupFn(host, { all: true });
  } catch (err) {
    const code = err?.code;
    if (opts.allowUnresolvedForProxy && (code === 'ENOTFOUND' || code === 'EAI_AGAIN')) {
      return { ok: true, host, unresolvedForProxy: true };
    }
    throw err;
  }

  const rawList = Array.isArray(records) ? records : records ? [records] : [];
  const addresses = rawList
    .map((item) => (typeof item === 'string' ? item : item && typeof item.address === 'string' ? item.address : ''))
    .filter(Boolean);

  if (addresses.length === 0) {
    throw new Error(`DNS resolution returned no addresses for ${host}`);
  }

  const allowFakeIp = Boolean(opts.allowProxyFakeIp ?? opts.allowUnresolvedForProxy);
  const canProbeTunFakeIp =
    !allowFakeIp &&
    (opts.allowTunFakeIp === true || (opts.proxyMode === 'auto' && opts.allowTunFakeIp !== false)) &&
    isPublicDomainHost(host);
  let tunChecked = false;
  let tunActive = false;
  const isTunActive = () => {
    if (!tunChecked) {
      tunChecked = true;
      tunActive = canProbeTunFakeIp && detectActiveTunInterface({
        networkInterfacesFn: opts.networkInterfacesFn,
        platform: opts.platform,
      });
    }
    return tunActive;
  };

  const publicAddresses = [];
  const fakeIpAddresses = [];
  for (const ip of addresses) {
    if (isBlockedSsrfHost(ip) || isPrivateOrReservedIp(ip)) {
      if (isClashFakeIp(ip)) {
        if (allowFakeIp) continue;
        if (isTunActive()) {
          fakeIpAddresses.push(ip);
          continue;
        }
        throw new Error(
          `Blocked DNS-resolved private/loopback/metadata IP for ${host} (SSRF / DNS Rebinding protection). ` +
          `Detected Fake-IP (198.18.0.0/15) without an active proxy or detected TUN adapter: ` +
          `for pure TUN / Fake-IP mode, switch Proxy Mode to Custom with your proxy port or add "${host}" to fake-ip-filter.`
        );
      }
      throw new Error(`Blocked DNS-resolved private/loopback/metadata IP for ${host} (SSRF / DNS Rebinding protection)`);
    }
    publicAddresses.push(ip);
  }
  if (publicAddresses.length > 0) {
    return { ok: true, host, resolvedAddresses: publicAddresses };
  }
  if (fakeIpAddresses.length > 0) {
    return { ok: true, host, resolvedAddresses: fakeIpAddresses, tunFakeIp: true };
  }
  return { ok: true, host, unresolvedForProxy: true, fakeIpForProxy: true };
}

const DARWIN_SYSTEM_ROOT_SYMLINKS = new Map([
  ['/var', '/private/var'],
  ['/tmp', '/private/tmp'],
  ['/etc', '/private/etc'],
]);

function isAllowedDarwinSystemSymlink(curPath, platform, f) {
  if (platform !== 'darwin') return false;
  const expectedTarget = DARWIN_SYSTEM_ROOT_SYMLINKS.get(curPath);
  if (!expectedTarget) return false;
  try {
    return f.realpathSync(curPath) === expectedTarget;
  } catch {
    return false;
  }
}

export function assertNoSymlink(filePath, { expectDir = false, platform = process.platform, fsOps = null } = {}) {
  const f = fsOps || fs;
  const raw = String(filePath || '');
  const pathImpl = platform !== 'win32' && process.platform === 'win32' && raw.startsWith('/') ? path.posix : path;
  const resolved = pathImpl.resolve(raw);
  const root = pathImpl.parse(resolved).root;
  const rel = pathImpl.relative(root, resolved);
  const parts = rel ? rel.split(pathImpl.sep).filter(Boolean) : [];
  let cur = root;
  for (const part of parts) {
    cur = pathImpl.join(cur, part);
    try {
      const st = f.lstatSync(cur);
      if (st.isSymbolicLink()) {
        if (!isAllowedDarwinSystemSymlink(cur, platform, f) && !fsSafe.isTrustedWindowsGeminiRootJunction(cur, { platform, fsImpl: f })) {
          throw new Error(`Refusing symbolic link path: ${cur}`);
        }
        if (cur === resolved) {
          if (!expectDir) {
            throw new Error(`Refusing unsafe non-regular or hardlinked target: ${cur}`);
          }
          const realSt = f.statSync(cur);
          if (!realSt.isDirectory()) {
            throw new Error(`Refusing non-directory path: ${cur}`);
          }
        }
        continue;
      }
      if (cur === resolved) {
        if (expectDir) {
          if (!st.isDirectory()) throw new Error(`Refusing non-directory path: ${cur}`);
        } else if (!st.isFile() || (typeof st.nlink === 'number' && st.nlink > 1)) {
          throw new Error(`Refusing unsafe non-regular or hardlinked target: ${cur}`);
        }
      }
    } catch (err) {
      if (err && err.code === 'ENOENT') break;
      throw err;
    }
  }
  return resolved;
}

export function atomicWriteFileExclusiveSync(filePath, content, mode = 0o600) {
  const resolved = assertNoSymlink(filePath);
  const dir = path.dirname(resolved);
  fs.mkdirSync(dir, { recursive: true });
  assertNoSymlink(dir, { expectDir: true });
  const tmp = path.join(
    dir,
    `.${path.basename(resolved)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  try {
    fs.writeFileSync(tmp, content, { encoding: 'utf8', mode, flag: 'wx' });
    assertNoSymlink(resolved);
    for (let attempt = 0; ; attempt++) {
      try {
        fs.renameSync(tmp, resolved);
        break;
      } catch (err) {
        if (process.platform !== 'win32' || attempt >= 3 || !['EBUSY', 'EPERM', 'EACCES'].includes(err?.code)) {
          throw err;
        }
        try {
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15 * (attempt + 1));
        } catch {}
      }
    }
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {}
    throw err;
  }
}

export async function atomicWriteFileExclusiveAsync(filePath, content, mode = 0o600) {
  const resolved = assertNoSymlink(filePath);
  const dir = path.dirname(resolved);
  await fs.promises.mkdir(dir, { recursive: true });
  assertNoSymlink(dir, { expectDir: true });
  const tmp = path.join(
    dir,
    `.${path.basename(resolved)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  try {
    await fs.promises.writeFile(tmp, content, { encoding: 'utf8', mode, flag: 'wx' });
    assertNoSymlink(resolved);
    for (let attempt = 0; ; attempt++) {
      try {
        await fs.promises.rename(tmp, resolved);
        break;
      } catch (err) {
        if (process.platform !== 'win32' || attempt >= 3 || !['EBUSY', 'EPERM', 'EACCES'].includes(err?.code)) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, 15 * (attempt + 1)));
      }
    }
  } catch (err) {
    await fs.promises.unlink(tmp).catch(() => {});
    throw err;
  }
}

const LOCK_SLEEP_SAB = new Int32Array(new SharedArrayBuffer(4));
const ACTIVE_LOCK_DEPTH = new Map();

function lockSyncSleepMs(ms) {
  if (ms <= 0) return;
  try { Atomics.wait(LOCK_SLEEP_SAB, 0, 0, ms); } catch {}
}

function isLockPidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (err) { return err?.code === 'EPERM'; }
}

export function withCrossProcessConfigLock(targetFilePath, fn, opts = {}) {
  const resolvedTarget = path.resolve(String(targetFilePath || ''));
  const lockFile = `${resolvedTarget}.lock`;
  const lockKey = process.platform === 'win32' ? lockFile.toLowerCase() : lockFile;
  const currentDepth = ACTIVE_LOCK_DEPTH.get(lockKey) || 0;
  if (currentDepth > 0) {
    ACTIVE_LOCK_DEPTH.set(lockKey, currentDepth + 1);
    let asyncHeld = false;
    const dec = () => {
      const left = (ACTIVE_LOCK_DEPTH.get(lockKey) || 1) - 1;
      if (left <= 0) ACTIVE_LOCK_DEPTH.delete(lockKey);
      else ACTIVE_LOCK_DEPTH.set(lockKey, left);
    };
    try {
      const res = fn();
      if (res && typeof res.then === 'function') { asyncHeld = true; return res.finally(dec); }
      return res;
    } finally {
      if (!asyncHeld) dec();
    }
  }

  const lockTimeoutMs = opts.lockTimeoutMs !== undefined ? Math.max(1, Number(opts.lockTimeoutMs) || 1) : 5000;
  const staleTtlMs = opts.staleTtlMs !== undefined ? Math.max(1, Number(opts.staleTtlMs) || 1) : 10_000;
  const lockDir = path.dirname(lockFile);
  assertNoSymlink(lockDir, { expectDir: true });
  fs.mkdirSync(lockDir, { recursive: true });
  assertNoSymlink(lockDir, { expectDir: true });
  assertNoSymlink(lockFile);

  const isWinLockRace = (e) => process.platform === 'win32' && (e?.code === 'EPERM' || e?.code === 'EBUSY');
  const nonce = crypto.randomBytes(12).toString('hex');
  const deadline = Date.now() + lockTimeoutMs;
  const sleepBackoff = () => {
    const rem = deadline - Date.now();
    if (rem > 0) lockSyncSleepMs(Math.min(25, Math.max(10, rem)));
  };
  let acquired = false, attempts = 0, lastWinErr = null;
  while (!acquired) {
    if (attempts > 0 && Date.now() >= deadline) break;
    attempts += 1;
    assertNoSymlink(lockFile);
    try {
      const fd = fs.openSync(lockFile, 'wx', 0o600);
      try { fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, nonce, acquiredAt: Date.now() }), 'utf8'); } finally { fs.closeSync(fd); }
      acquired = true;
    } catch (err) {
      if (err?.code !== 'EEXIST') {
        if (!isWinLockRace(err) || Date.now() >= deadline) throw err;
        lastWinErr = err;
        sleepBackoff();
        continue;
      }
      lastWinErr = null;
      let stale = false;
      try {
        const st = fs.lstatSync(lockFile);
        if (st.isSymbolicLink()) throw new Error(`Refusing symbolic link path: ${lockFile}`);
        if (!st.isFile() || (typeof st.nlink === 'number' && st.nlink > 1)) {
          throw new Error(`Refusing unsafe non-regular or hardlinked target: ${lockFile}`);
        }
        let rawText = '';
        try { rawText = fs.readFileSync(lockFile, 'utf8'); } catch (readErr) {
          if (readErr?.code === 'ENOENT') stale = true;
          else throw readErr;
        }
        if (!stale) {
          let parsed = null;
          try { parsed = rawText ? JSON.parse(rawText) : null; } catch {}
          const now = Date.now(), acquiredAt = Number(parsed?.acquiredAt), pid = Number(parsed?.pid);
          const hasValidPid = Number.isInteger(pid) && pid > 0;
          const pidAlive = hasValidPid ? (pid === process.pid ? true : isLockPidAlive(pid)) : false;
          const ageMs = Number.isFinite(acquiredAt) ? now - acquiredAt : now - st.mtimeMs;
          let staleMeta = null;
          if (hasValidPid) {
            if (!pidAlive && ((now - st.mtimeMs > 100) || ageMs > staleTtlMs)) {
              stale = true;
              staleMeta = { nonce: typeof parsed?.nonce === 'string' ? parsed.nonce : null, rawText, mtimeMs: st.mtimeMs };
            }
          } else if (ageMs > staleTtlMs || (now - st.mtimeMs > staleTtlMs)) {
            stale = true;
            staleMeta = { nonce: typeof parsed?.nonce === 'string' ? parsed.nonce : null, rawText, mtimeMs: st.mtimeMs };
          }
          if (stale && staleMeta) {
            let unlinked = false;
            const recoverLock = `${lockFile}.recover`, recoverNonce = crypto.randomBytes(8).toString('hex');
            let recoverHeld = false;
            try {
              assertNoSymlink(recoverLock);
              try {
                const rfd = fs.openSync(recoverLock, 'wx', 0o600);
                try { fs.writeFileSync(rfd, JSON.stringify({ pid: process.pid, nonce: recoverNonce, at: Date.now() }), 'utf8'); } finally { fs.closeSync(rfd); }
                recoverHeld = true;
              } catch (rErr) {
                if (rErr?.code === 'EEXIST' || isWinLockRace(rErr)) {
                  try {
                    const rst = fs.lstatSync(recoverLock);
                    if (!rst.isSymbolicLink() && Date.now() - rst.mtimeMs > 2000) {
                      let rpid = 0;
                      try { rpid = Number(JSON.parse(fs.readFileSync(recoverLock, 'utf8'))?.pid); } catch {}
                      if (!Number.isInteger(rpid) || rpid <= 0 || !isLockPidAlive(rpid)) { try { fs.unlinkSync(recoverLock); } catch {} }
                    }
                  } catch {}
                } else {
                  throw rErr;
                }
              }
              if (recoverHeld) {
                const stCheck = fs.lstatSync(lockFile);
                if (stCheck.isSymbolicLink()) throw new Error(`Refusing symbolic link path: ${lockFile}`);
                if (stCheck.isFile()) {
                  const curRaw = fs.readFileSync(lockFile, 'utf8');
                  let curParsed = null;
                  try { curParsed = curRaw ? JSON.parse(curRaw) : null; } catch {}
                  const sameOwner = staleMeta.nonce !== null
                    ? curParsed?.nonce === staleMeta.nonce
                    : (curRaw === staleMeta.rawText && stCheck.mtimeMs === staleMeta.mtimeMs);
                  if (sameOwner) {
                    const staleTmp = `${lockFile}.stale-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
                    fs.renameSync(lockFile, staleTmp);
                    try { fs.unlinkSync(staleTmp); } catch {}
                    unlinked = true;
                  }
                }
              }
            } catch (unlinkErr) {
              if (unlinkErr?.code === 'ENOENT') unlinked = true;
              else if (/symbolic link/i.test(String(unlinkErr?.message || ''))) throw unlinkErr;
            } finally {
              if (recoverHeld) {
                try {
                  const rParsed = JSON.parse(fs.readFileSync(recoverLock, 'utf8'));
                  if (rParsed?.nonce === recoverNonce) fs.unlinkSync(recoverLock);
                } catch {}
              }
            }
            if (unlinked) continue;
          }
        }
      } catch (statErr) {
        if (statErr?.code === 'ENOENT') continue;
        if (!isWinLockRace(statErr) || Date.now() >= deadline) throw statErr;
      }
      if (Date.now() >= deadline) break;
      sleepBackoff();
    }
  }
  if (!acquired) throw lastWinErr || Object.assign(new Error('Config lock timeout'), { code: 'config_write_conflict' });

  ACTIVE_LOCK_DEPTH.set(lockKey, 1);
  let asyncHeld = false;
  const release = () => {
    const left = (ACTIVE_LOCK_DEPTH.get(lockKey) || 1) - 1;
    if (left <= 0) ACTIVE_LOCK_DEPTH.delete(lockKey);
    else ACTIVE_LOCK_DEPTH.set(lockKey, left);
    if (left > 0) return;
    try {
      const st = fs.lstatSync(lockFile);
      if (st.isSymbolicLink() || !st.isFile()) return;
      const raw = fs.readFileSync(lockFile, 'utf8');
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed?.nonce === nonce) fs.unlinkSync(lockFile);
    } catch {}
  };
  try {
    const res = fn();
    if (res && typeof res.then === 'function') { asyncHeld = true; return res.finally(release); }
    return res;
  } finally {
    if (!asyncHeld) release();
  }
}
