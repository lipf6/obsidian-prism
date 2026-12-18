import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLlmProfilesService, validateOutboundProfileUrl } from '../src/daemon/llm-profiles-service.mjs';
import { verifyOutboundUrlSafety } from '../src/security/net-guard.mjs';
import { ThoughtTranslatorService } from '../vendor/thought-translator/translator-service.mjs';
import { requestSuggesterCompletion } from '../vendor/prompt-suggester/suggester-llm-adapter.mjs';

const profile = {
  id: 'lan', baseUrl: 'http://192.168.2.5:3000/v1', protocol: 'openai-compat',
  defaultModel: 'local-chat', useProxy: true, allowInsecureHttp: true,
};

test('#437 LAN model opt-in is limited to explicit private IPv4 application endpoints', async () => {
  for (const host of ['10.0.0.5', '192.168.2.5', '172.16.1.5', '100.64.1.5']) {
    const url = 'http://' + host + ':3000/v1';
    await assert.rejects(validateOutboundProfileUrl(url));
    await assert.rejects(verifyOutboundUrlSafety(url));
    const result = await validateOutboundProfileUrl(url, { allowInsecureHttp: true });
    assert.deepEqual(result.resolvedAddresses, [host]);
  }
  for (const endpoint of [...[0, 22, 25, 135, 139, 445, 3389, 6379].map(port => '10.0.0.1:' + port), '169.254.1.2', '169.254.169.254:3000', '100.100.100.200:3000',
    '198.18.0.1:3000', '[::ffff:192.168.0.1]:3000', 'metadata.google.internal:3000', 'internal.example:3000']) {
    await assert.rejects(validateOutboundProfileUrl('http://' + endpoint, {
      allowInsecureHttp: true, dnsLookup: async () => [{ address: '192.168.2.5', family: 4 }],
    }), /blocked/i);
  }
});

test('#437 LAN profile save, model discovery and prompt completion use the configured IP without proxy', async (t) => {
  const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-lan-'));
  t.after(() => fs.rmSync(configDir, { recursive: true, force: true }));
  const svc = createLlmProfilesService({
    configDir, fetchImpl: async (url, init) => {
      assert.equal(url, profile.baseUrl + '/models');
      assert.equal(init.redirect, 'manual');
      return new Response(JSON.stringify({ data: [{ id: profile.defaultModel }] }));
    },
  });
  assert.equal(svc.saveProfile({ ...profile, allowInsecureHttp: false }).ok, false);
  const saved = await svc.validateAndSaveProfile(profile);
  assert.equal(saved.ok, true, saved.error);
  assert.equal((await svc.fetchModels(saved.profile.id)).ok, true);

  const tr = new ThoughtTranslatorService({ configDir, allowInsecureHttp: false, allowPrivateIp: false });
  tr._resolveProxyForUrlAsync = async () => assert.fail('LAN endpoint must bypass system proxy');
  let calls = 0;
  tr._fetchPinnedDirect = async (url, init, pin, opts) => {
    calls++;
    assert.equal(url, profile.baseUrl + '/chat/completions');
    assert.equal(init.redirect, 'error');
    assert.equal(pin, '192.168.2.5');
    assert.equal(opts.lan, true);
    return new Response(JSON.stringify({ choices: [{ message: { content: 'hello' } }] }));
  };
  const answer = await requestSuggesterCompletion({}, { ...profile, model: profile.defaultModel, tr }, {
    chatMessages: [{ role: 'user', content: 'test' }], secretKeys: [],
  });
  assert.equal(answer.text, 'hello', answer.error);
  assert.equal(calls, 1);
});

test('#437 translator honors service HTTP permission and explicit overrides on port 80', async t => {
  const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-http-'));
  t.after(() => fs.rmSync(configDir, { recursive: true, force: true }));
  const svc = new ThoughtTranslatorService({ configDir, allowInsecureHttp: true, allowPrivateIp: false });
  svc._resolveProxyForUrlAsync = async () => null;
  let calls = 0;
  svc._fetchPinnedDirect = async (url, init, pin, options) => {
    assert.equal(pin, '192.168.2.5');
    assert.equal(options.lan, true);
    assert.equal(init.redirect, 'error');
    calls++;
  };
  for (const port of ['', ':80', ':3000']) {
    const url = 'http://192.168.2.5' + port + '/v1';
    await assert.rejects(validateOutboundProfileUrl(url));
    await validateOutboundProfileUrl(url, { allowInsecureHttp: true });
    await svc._request(url);
    await assert.rejects(svc._request(url, {}, null, { allowInsecureHttp: false }));
  }
  assert.equal(calls, 3);
});
