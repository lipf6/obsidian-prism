import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { assertFileHygiene } from './helpers/mini-dom.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const FORBIDDEN_TERM_RE = new RegExp('\\u516b\\u65b9\\u65c5\\u4eba|octo' + 'path', 'i');

const DOC_FILES = [
  'README.md',
  'README.en.md',
  'docs/README.zh-CN.md',
  'docs/CONTRIBUTORS.md',
];

function readDoc(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Law 10 & Law 9b: READMEs, CONTRIBUTORS.md, and regression test have 0 BOM, 0 CRLF, and 0 forbidden terms', () => {
  assertFileHygiene([
    ...DOC_FILES.map((rel) => path.join(ROOT, rel)),
    path.join(ROOT, 'test/docs-disclaimer.test.mjs'),
  ]);

  for (const rel of DOC_FILES) {
    const content = readDoc(rel);
    assert.equal(FORBIDDEN_TERM_RE.test(content), false, `${rel} must contain 0 forbidden terms (Law 9b)`);
  }
});

test('License & attribution invariants remain intact in README.md and docs/README.zh-CN.md', () => {
  const requiredTokens = [
    'GPL-3.0-only',
    'NOTICE',
    'RMvdesi/prism-periodic-console',
    'THIRD_PARTY_NOTICES.md',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'CODE_SIGNING_POLICY.md',
  ];

  for (const rel of ['README.md', 'docs/README.zh-CN.md']) {
    const content = readDoc(rel);
    for (const token of requiredTokens) {
      assert.ok(content.includes(token), `${rel} must retain "${token}"`);
    }
  }
});

test('5-dimension disclaimers are fully covered in README.md, docs/README.zh-CN.md, and summarized in README.en.md', () => {
  const readmeEn = readDoc('README.md');
  assert.match(readmeEn, /#disclaimer--safety-boundaries/);
  assert.match(readmeEn, /## Disclaimer & Safety Boundaries/);
  assert.match(readmeEn, /Google LLC/);
  assert.match(readmeEn, /"AS IS"/);
  assert.match(readmeEn, /Sections?\s*15[–-]16/i);
  assert.match(readmeEn, /app\.asar/);
  assert.match(readmeEn, /credential\/token harvesting/i);
  assert.match(readmeEn, /API proxy\/relay/i);
  assert.match(readmeEn, /multi-account switcher/i);
  assert.match(readmeEn, /Ch13.*Ch5.*Ch11/);
  assert.match(readmeEn, /RMvdesi\/obsidian-prism\/releases/);
  assert.match(readmeEn, /SHA256SUMS\.txt/);
  assert.match(readmeEn, /custom\.css/);
  assert.match(readmeEn, /Steam Workshop/i);

  const readmeZh = readDoc('docs/README.zh-CN.md');
  assert.match(readmeZh, /#免责声明与安全边界说明/);
  assert.match(readmeZh, /## 免责声明与安全边界说明/);
  assert.match(readmeZh, /Google LLC/);
  assert.match(readmeZh, /"AS IS"/);
  assert.match(readmeZh, /第\s*15[–-]16\s*条/);
  assert.match(readmeZh, /app\.asar/);
  assert.match(readmeZh, /零凭据\/令牌窃取/);
  assert.match(readmeZh, /零 API 代理\/中转/);
  assert.match(readmeZh, /零多号切换器/);
  assert.match(readmeZh, /Ch13.*Ch5.*Ch11/);
  assert.match(readmeZh, /RMvdesi\/obsidian-prism\/releases/);
  assert.match(readmeZh, /SHA256SUMS\.txt/);
  assert.match(readmeZh, /custom\.css/);
  assert.match(readmeZh, /Steam 创意工坊/);

  const pointerEn = readDoc('README.en.md');
  assert.match(pointerEn, /## Summary Disclaimer \(5 Dimensions\)/);
  assert.match(pointerEn, /README\.md#disclaimer--safety-boundaries/);
  assert.match(pointerEn, /docs\/README\.zh-CN\.md#免责声明与安全边界说明/);
  assert.match(pointerEn, /Google LLC/);
  assert.match(pointerEn, /"AS IS"/);
  assert.match(pointerEn, /app\.asar/);
  assert.match(pointerEn, /SHA256SUMS\.txt/);
  assert.match(pointerEn, /custom\.css/);
});

test('docs/CONTRIBUTORS.md credits @Smoke-Holmes01 (AnJie) for PR #407', () => {
  const contributors = readDoc('docs/CONTRIBUTORS.md');
  const row = contributors
    .split('\n')
    .find((line) => line.includes('@Smoke-Holmes01'));
  assert.ok(row, 'docs/CONTRIBUTORS.md must contain a row for @Smoke-Holmes01');
  assert.match(row, /AnJie/);
  assert.match(row, /\[PR #407\]\(https:\/\/github\.com\/RMvdesi\/obsidian-prism\/pull\/407\)/);
  assert.match(row, /\.agy-md-table/);
  assert.match(row, /\.md-table-frame/);
  assert.match(row, /\.md-table-host/);
  assert.match(row, /\.md-table-scroll/);
  assert.match(row, /overscroll-behavior-x: contain;\s*overscroll-behavior-y: auto/);
});
