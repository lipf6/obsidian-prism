import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

import {
  parseDaemonJsonRecord,
  readDaemonJsonRecords,
  matchLiveDaemonRecords,
  resolveCsrfTokenChain,
  selectDaemonDirectServer,
  isEndpointLossError,
} from '../vendor/pulse-dashboard/sidecars/panel/daemon-records.mjs';
import { discoverServers, discoverWindowsPorts, discoverProcesses } from '../vendor/pulse-dashboard/sidecars/panel/discovery.mjs';
import { AntigravityClient } from '../vendor/pulse-dashboard/sidecars/panel/client.mjs';

test('parseDaemonJsonRecord & readDaemonJsonRecords validate schema, limits, and newest mtime order', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'prism-daemon-json-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  const fOld = path.join(dir, 'hub_1001.json');
  const fNew = path.join(dir, 'ls_2002.json');
  const fBadPort = path.join(dir, 'bad_port.json');
  const fBig = path.join(dir, 'too_big.json');
  const fNotes = path.join(dir, 'readme.txt');

  await fs.writeFile(fOld, JSON.stringify({ pid: 1001, httpPort: 31001, httpsPort: 31002, lsVersion: '2.38.0', csrfToken: 'tok-old' }), 'utf8');
  await fs.writeFile(fNew, JSON.stringify({ pid: 2002, httpPort: 32001, httpsPort: 32002, lsVersion: '2.38.1', csrfToken: 'tok-new' }), 'utf8');
  await fs.writeFile(fBadPort, JSON.stringify({ pid: 3003, httpPort: 99999, httpsPort: 0, csrfToken: 'tok-bad' }), 'utf8');
  await fs.writeFile(fBig, JSON.stringify({ pid: 4004, httpPort: 34001, csrfToken: 'x'.repeat(20000) }), 'utf8');
  await fs.writeFile(fNotes, 'ignored', 'utf8');

  await fs.utimes(fOld, new Date(1000000), new Date(1000000));
  await fs.utimes(fNew, new Date(2000000), new Date(2000000));

  const records = await readDaemonJsonRecords({ daemonDir: dir });
  assert.equal(records.length, 2);
  assert.equal(records[0].pid, 2002);
  assert.equal(records[0].httpPort, 32001);
  assert.equal(records[0].httpsPort, 32002);
  assert.equal(records[0].csrfToken, 'tok-new');
  assert.equal(records[0].lsVersion, '2.38.1');
  assert.equal(records[1].pid, 1001);

  // Port-named hub_<httpPort>.json (where filename number is httpPort, not pid) must match livePorts while filtering stale hub_*.json
  const fPortNamed = path.join(dir, 'hub_33001.json');
  await fs.writeFile(fPortNamed, JSON.stringify({ pid: 9911, httpPort: 33001, httpsPort: 33002, lsVersion: '2.38.0', csrfToken: 'tok-hub' }), 'utf8');
  const filteredByPort = await readDaemonJsonRecords({ daemonDir: dir, livePids: new Set([9911]), livePorts: new Set([33001, 33002]) });
  assert.equal(filteredByPort.length, 1);
  assert.equal(filteredByPort[0].pid, 9911);
  assert.equal(filteredByPort[0].httpPort, 33001);

  assert.equal(parseDaemonJsonRecord('{broken json'), null);
  assert.equal(parseDaemonJsonRecord(JSON.stringify({ pid: -1, httpPort: 1000, csrfToken: 'abc' })), null);
  assert.equal(parseDaemonJsonRecord(JSON.stringify({ pid: 100, httpPort: 1000, csrfToken: 'bad\ntok' })), null);
});

test('matchLiveDaemonRecords filters stale PIDs, SSH tunnels, and mismatched ports; resolveCsrfTokenChain enforces priority', () => {
  const records = [
    { file: 'stale.json', pid: 9999, httpPort: 41001, httpsPort: 41002, port: 41001, csrfToken: 'stale-tok', mtimeMs: 5000 },
    { file: 'ssh.json', pid: 8888, httpPort: 42001, httpsPort: 42002, port: 42001, csrfToken: 'ssh-tok', mtimeMs: 4000 },
    { file: 'wrongport.json', pid: 7777, httpPort: 43001, httpsPort: 43002, port: 43001, csrfToken: 'wrong-tok', mtimeMs: 3000 },
    { file: 'live.json', pid: 5555, httpPort: 44001, httpsPort: 44002, port: 44001, lsVersion: '2.38.0', csrfToken: 'json-tok', mtimeMs: 2000 },
  ];
  const processes = [
    { ProcessId: 8888, Name: 'ssh.exe', CommandLine: 'ssh -L 42001:127.0.0.1:42001 remote-box', Ports: [42001] },
    { ProcessId: 7777, Name: 'language_server.exe', CommandLine: 'language_server.exe --standalone', Ports: [43999] },
    { ProcessId: 5555, Name: 'language_server_windows_x64.exe', CommandLine: 'language_server_windows_x64.exe --standalone', Ports: [44001, 44002] },
  ];

  const matched = matchLiveDaemonRecords(records, processes);
  assert.equal(matched.length, 1);
  assert.equal(matched[0].record.pid, 5555);
  assert.equal(matched[0].port, 44001);

  assert.deepEqual(
    resolveCsrfTokenChain({ commandLine: 'ls --csrf_token=cli-tok', daemonRecord: { csrfToken: 'json-tok' }, env: { ANTIGRAVITY_CSRF_TOKEN: 'env-tok' } }),
    { token: 'cli-tok', source: 'cli' }
  );
  assert.deepEqual(
    resolveCsrfTokenChain({ commandLine: 'ls --standalone', daemonRecord: { csrfToken: 'json-tok' }, env: { ANTIGRAVITY_CSRF_TOKEN: 'env-tok' } }),
    { token: 'json-tok', source: 'daemon-json' }
  );
  assert.deepEqual(
    resolveCsrfTokenChain({ commandLine: 'ls --standalone', daemonRecord: null, env: { ANTIGRAVITY_CSRF_TOKEN: 'env-tok' } }),
    { token: 'env-tok', source: 'env' }
  );
  assert.deepEqual(resolveCsrfTokenChain({ commandLine: 'ls --standalone', daemonRecord: null, env: {} }), { token: null, source: null });

  const picked = selectDaemonDirectServer({ daemonRecords: records, processes });
  assert.equal(picked.port, 44001);
  assert.equal(picked.csrf, 'json-tok');
  assert.equal(picked.csrfSource, 'daemon-json');
  assert.equal(picked.mode, 'daemon-json');
});

test('discoverServers feeds daemon JSON ports into process port probing cleanly', async () => {
  let seenExpectedPorts = [];
  const res = await discoverServers({
    expectedPorts: [50001],
    readDaemonRecords: async () => [
      { file: 'ls_123.json', pid: 123, httpPort: 50002, httpsPort: 50003, port: 50002, csrfToken: 't1', mtimeMs: 100 },
    ],
    processesFn: async ({ expectedPorts }) => {
      seenExpectedPorts = expectedPorts;
      return [{ ProcessId: 123, Name: 'language_server.exe', CommandLine: 'language_server.exe --standalone', Ports: [50002] }];
    },
  });
  assert.deepEqual(seenExpectedPorts.sort((a, b) => a - b), [50001, 50002, 50003]);
  assert.equal(res.matched.length, 1);
  assert.equal(res.matched[0].port, 50002);
});

test('AntigravityClient enforces strict renderer-proxy isolation (0 direct daemon/*.json HTTP, 0 RetrieveUserQuotaSummary) while preserving metadata helpers', async (t) => {
  const srv = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ userStatus: { email: 'direct@example.com' } }));
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const addr = srv.address();
  t.after(() => srv.close());

  let fakeNow = 10000;
  let processScans = 0;
  let daemonScans = 0;
  let proxyCalls = 0;
  const client = new AntigravityClient({
    now: () => fakeNow,
    paths: () => ({ log: '/nonexistent/missing.log', logCandidates: ['/nonexistent/missing.log'] }),
    readLog: async () => { throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); },
    readDaemonRecords: async () => {
      daemonScans += 1;
      return [{ file: 'ls.json', pid: 4242, httpPort: addr.port, httpsPort: addr.port + 1, port: addr.port, csrfToken: 'tok-1', mtimeMs: fakeNow }];
    },
    processes: async () => {
      processScans += 1;
      return [{ ProcessId: 4242, Name: 'language_server.exe', CommandLine: 'language_server.exe --standalone', Ports: [addr.port] }];
    },
    rendererRpc: async (method) => {
      proxyCalls += 1;
      if (method === 'Probe') return { available: true };
      if (method === 'GetUserStatus') return { userStatus: { email: 'proxy@example.com', cascadeModelConfigData: { clientModelConfigs: [] } } };
      return {};
    },
  });
  t.after(() => client.dispose());

  // 1) Connects exclusively via renderer-proxy (0 direct HTTP to daemon/*.json, 0 OS/daemon scans)
  const first = await client.call('GetUserStatus');
  assert.equal(first.userStatus.email, 'proxy@example.com');
  assert.equal(client.server.mode, 'renderer-proxy');
  assert.equal(processScans, 0);
  assert.equal(daemonScans, 0);
  assert.ok(proxyCalls >= 2);

  // 2) RetrieveUserQuotaSummary is physically blocked (nonTransport: true) without scanning OS or daemon/*.json
  await assert.rejects(
    () => client.call('RetrieveUserQuotaSummary', { forceRefresh: true }),
    (err) => err?.nonTransport === true && /RetrieveUserQuotaSummary/.test(err.message)
  );
  assert.equal(processScans, 0);
  assert.equal(daemonScans, 0);

  assert.equal(isEndpointLossError({ status: 401 }), true);
  assert.equal(isEndpointLossError({ status: 403 }), true);
  assert.equal(isEndpointLossError({ code: 'ETIMEDOUT' }), true);
  assert.equal(isEndpointLossError(new Error('fetch failed')), true);
  assert.equal(isEndpointLossError(new Error('exceeded limit')), false);
});

test('discoverWindowsPorts skips ports owned by other PIDs and matchLiveDaemonRecords rejects unverified or probed-only ports', async () => {
  // 1) Port owned by unrelated PID 9999 in netstat must NEVER be probed for PID 2001
  const probedPorts = [];
  const netstatForeignOwner = [
    '  TCP    127.0.0.1:6123         0.0.0.0:0              LISTENING       9999',
  ].join('\n');
  const foreignResult = await discoverWindowsPorts([2001], {
    expectedPorts: new Map([[2001, [6123]]]),
    preloadedNetstatStdout: netstatForeignOwner,
    probe: async (port) => {
      probedPorts.push(port);
      return true;
    },
  });
  assert.deepEqual(probedPorts, [], 'must not probe expected port already owned by another PID');
  assert.deepEqual(foreignResult.get(2001) || [], [], 'must not attribute another PID port to candidate PID');

  // 2) TUN State-0 unowned port probe succeeds for discovery, but sets ProbedPorts so daemon/*.json auth rejects it
  const procs = await discoverProcesses({
    platform: 'win32',
    expectedPorts: [6124],
    run: async (cmd) => {
      if (String(cmd).toLowerCase().includes('tasklist')) {
        return { stdout: '"language_server_windows_x64.exe","2001","Console","1","100,000 K"\n' };
      }
      return { stdout: '' };
    },
    probe: async (port) => port === 6124,
  });
  assert.equal(procs.length, 1);
  assert.deepEqual(procs[0].Ports, [6124]);
  assert.deepEqual(procs[0].ProbedPorts, [6124]);

  const records = [{ file: 'ls_2001.json', pid: 2001, httpPort: 6124, httpsPort: 6125, csrfToken: 'secret-csrf', mtimeMs: 1000 }];
  assert.deepEqual(matchLiveDaemonRecords(records, procs), [], 'probed-only port must not match daemon/*.json');
  assert.deepEqual(
    matchLiveDaemonRecords(records, [{ ProcessId: 2001, CommandLine: 'language_server.exe --standalone', Ports: [] }]),
    [],
    'empty Ports list must not match daemon/*.json without OS listening port ownership'
  );
  assert.equal(selectDaemonDirectServer({ matched: [] }), null);
});
