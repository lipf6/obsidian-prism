import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildRendererRpcExpression } from '../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs';
import { MetricsStore } from '../vendor/pulse-dashboard/sidecars/panel/store.mjs';
import { AntigravityClient } from '../vendor/pulse-dashboard/sidecars/panel/client.mjs';

function createRenderer(getUserStatus, retrieveUserQuotaSummary) {
  const ls = { getUserStatus, getCascadeTrajectory() {} };
  const root = { __reactContainer$status: { memoizedProps: { value: ls } } };
  const core = { cloudCodeService: { retrieveUserQuotaSummary } };
  const anchor = { __reactFiber$status: { memoizedProps: { value: { core } } } };
  const context = vm.createContext({
    WeakRef, document: { getElementById: () => root, querySelectorAll: () => [anchor] },
  });
  context.window = context;
  return (passiveQuotaOnly = false) => vm.runInContext(buildRendererRpcExpression('GetUserStatus', { passiveQuotaOnly }), context);
}
const account = (email, local = false) => ({ userStatus: { email, isUsingLocalGeminiApiKey: local } });

test('Late status from previous account cannot take ownership or spend a quota request', async () => {
  const slow = Promise.withResolvers();
  let calls = 0, cloud = 0;
  const status = createRenderer(() => ++calls === 1 ? slow.promise : account('new@example.test'), () => cloud++);
  const first = status();
  assert.equal((await status(true)).data.userStatus.email, 'new@example.test');
  slow.resolve(account('old@example.test'));
  assert.equal((await first).ok, false);
  assert.equal(cloud, 0);
});

test('Rejected cloud summary after switch never falls back to previous account, local API key stays passive', async () => {
  const pending = Promise.withResolvers(), started = Promise.withResolvers();
  let calls = 0, cloud = 0;
  const status = createRenderer(() => ++calls === 1 ? account('old@example.test') : account('new@example.test', true),
    () => { cloud++; started.resolve(); return pending.promise; });
  const first = status();
  await started.promise;
  const next = await status();
  pending.reject(new Error('disconnected'));
  assert.equal(next.data.userStatus.email, 'new@example.test');
  const stale = await first;
  assert.equal(stale.ok, false);
  assert.equal(stale.data, undefined);
  assert.equal(cloud, 1);
});

test('Switched account drops stale snapshot without transport rediscovery or retry', async (t) => {
  const client = new AntigravityClient();
  let calls = 0;
  client.discover = async () => ({ pid: 44 });
  client._callRendererProxy = async () => {
    calls++;
    throw new Error('Account changed during quota refresh');
  };
  const store = new MetricsStore(client);
  t.after(() => store.dispose());
  store.serverPid = 44;
  store.quota = [{ id: 'old' }];
  store.summaries = [{ id: 'old' }];
  store.identity = 'old';
  const snap = await store.snapshot({ force: true, selectLatest: false });
  assert.deepEqual(snap.groups, []);
  assert.deepEqual(snap.conversations, []);
  assert.equal(store.identity, null);
  assert.equal(calls, 1);
});

test('Server change detaches old in-flight quota and does not clear the replacement', async (t) => {
  const old = Promise.withResolvers(), replacement = Promise.withResolvers();
  const started = Promise.withResolvers();
  let calls = 0;
  const store = new MetricsStore({
    discover: async () => ({ pid: 2 }),
    call: async () => {
      if (++calls === 1) return old.promise;
      started.resolve();
      return replacement.promise;
    },
  });
  t.after(() => store.dispose());
  store.serverPid = 1;
  const before = store.refreshQuota();
  const after = store.snapshot({ selectLatest: false });
  await started.promise;
  old.resolve(account('old@example.test'));
  await assert.rejects(before);
  const concurrent = store.refreshQuota();
  replacement.resolve(account('new@example.test', true));
  await Promise.all([after, concurrent]);
  assert.equal(calls, 2);
  assert.equal(store.userStatus.userStatus.email, 'new@example.test');
});
