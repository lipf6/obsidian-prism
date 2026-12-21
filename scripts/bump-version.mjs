#!/usr/bin/env node
// Single-source-of-truth version validator & synchronizer for Obsidian Prism.
// Zero external dependencies. Reads package.json#version as canonical SSOT.
//
// Usage:
//   node scripts/bump-version.mjs --check
//   node scripts/bump-version.mjs <newVersion> [--dry-run]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..');

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export function parseSemver(raw) {
  const clean = String(raw || '').trim().replace(/^v/i, '');
  const m = SEMVER_RE.exec(clean);
  if (!m) return null;
  const major = Number(m[1]);
  const minor = Number(m[2]);
  const patch = Number(m[3]);
  const prerelease = m[4] || '';
  let build = 0;
  if (prerelease) {
    const numMatch = prerelease.match(/(\d+)$/);
    build = numMatch ? Number(numMatch[1]) : 0;
  }
  return {
    version: clean,
    major,
    minor,
    patch,
    prerelease,
    numeric3: `${major}.${minor}.${patch}`,
    windows4: `${major}.${minor}.${patch}.${build}`,
  };
}

export function toThreePartNumeric(version) {
  const p = parseSemver(version);
  if (!p) throw new Error(`Invalid SemVer: "${version}"`);
  return p.numeric3;
}

export function toFourPartWindowsVersion(version) {
  const p = parseSemver(version);
  if (!p) throw new Error(`Invalid SemVer: "${version}"`);
  return p.windows4;
}

/**
 * Inspect CHANGELOG.md for:
 * 1. Presence of `## [<expectedVersion>]` heading;
 * 2. Bilingual section order (`### English Summary` strictly precedes `### 中文更新摘要` / `### 中文更新日志`)
 *    with at least 1 substantive `- ` bullet in each language section for `expectedVersion` only;
 * 3. Zero accidental Markdown Setext heading glue (a non-blank text line immediately followed by `---` or `===`).
 */
export function checkChangelogHygiene(changelogText, expectedVersion) {
  const issues = [];
  const text = String(changelogText || '');
  const lines = text.split(/\r?\n/);

  if (expectedVersion) {
    const heading = `## [${expectedVersion}]`;
    const altHeading = `## [v${expectedVersion}]`;
    let secStart = -1;
    let secEnd = lines.length;
    let secFence = false;
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (/^```/.test(trimmed)) {
        secFence = !secFence;
        continue;
      }
      if (secFence) continue;
      if (secStart < 0) {
        if (trimmed.startsWith(heading) || trimmed.startsWith(altHeading)) {
          secStart = i;
        }
      } else if (/^##\s+\[/.test(trimmed)) {
        secEnd = i;
        break;
      }
    }

    if (secStart < 0) {
      issues.push(`CHANGELOG.md missing heading "${heading}"`);
    } else {
      const secLines = lines.slice(secStart + 1, secEnd);
      const secBody = secLines.join('\n');
      const enMatch = /^###\s+English Summary(?:$|\s|[:：])/m.exec(secBody);
      const zhMatch = /^###\s+(?:中文更新摘要|中文更新日志)(?:$|\s|[:：])/m.exec(secBody);
      const enIdx = enMatch ? enMatch.index : -1;
      const zhIdx = zhMatch ? zhMatch.index : -1;

      if (enIdx < 0) {
        issues.push(`CHANGELOG.md section "${heading}" missing "### English Summary"`);
      }
      if (zhIdx < 0) {
        issues.push(`CHANGELOG.md section "${heading}" missing "### 中文更新摘要" or "### 中文更新日志"`);
      }
      if (enIdx >= 0 && zhIdx >= 0 && enIdx >= zhIdx) {
        issues.push(
          `CHANGELOG.md section "${heading}": "### English Summary" (offset ${enIdx}) must precede Chinese summary (offset ${zhIdx})`
        );
      }

      const countSubSectionBullets = (startIdx) => {
        if (startIdx < 0) return 0;
        const afterHeading = secBody.slice(startIdx);
        const nl = afterHeading.indexOf('\n');
        const rest = nl >= 0 ? afterHeading.slice(nl + 1) : '';
        const subLines = rest.split(/\r?\n/);
        let count = 0;
        let inSubFence = false;
        for (const l of subLines) {
          const t = l.trim();
          if (/^```/.test(t)) {
            inSubFence = !inSubFence;
            continue;
          }
          if (inSubFence) continue;
          if (/^###\s+/.test(t)) break;
          if (/^\s*-\s+\S/.test(l)) count++;
        }
        return count;
      };

      if (enIdx >= 0 && countSubSectionBullets(enIdx) < 1) {
        issues.push(`CHANGELOG.md section "${heading}": "### English Summary" must contain at least 1 "- " item`);
      }
      if (zhIdx >= 0 && countSubSectionBullets(zhIdx) < 1) {
        issues.push(`CHANGELOG.md section "${heading}": Chinese summary must contain at least 1 "- " item`);
      }
    }
  }

  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/^```/.test(trimmed)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (/^(?:-{3,}|={3,})$/.test(trimmed) && i > 0) {
      const prev = lines[i - 1].trim();
      // A blank line before `---` produces an <hr>; a non-blank text/list/quote line before `---`/`===`
      // becomes a Markdown Setext heading in GitHub/CommonMark renderers.
      if (prev.length > 0 && !prev.startsWith('#') && !/^```/.test(prev) && !/^<!--/.test(prev)) {
        issues.push(
          `CHANGELOG.md line ${i + 1}: potential Setext heading glue ("${trimmed}" immediately follows non-blank line ${i}: "${prev.slice(0, 60)}")`
        );
      }
    }
  }
  return issues;
}

/**
 * Declarative registry of all static version anchors synchronized from package.json#version.
 * Node modules (cdp.js, tools/install-plugin.cjs, update-service.mjs, omni-server.mjs, workbench/server.cjs)
 * read package.json dynamically at runtime; their fallback defaults and compiled C#/Swift/browser anchors live here.
 */
function buildAnchorSpecs(parsed) {
  const { version, numeric3, windows4 } = parsed;
  const shieldsBadgeVer = version.replace(/-/g, '--');
  return [
    {
      rel: 'package.json',
      label: 'package.json#version',
      pattern: /^(\s*"version"\s*:\s*")([^"]+)(")/m,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'plugin.json',
      label: 'plugin.json#version',
      pattern: /^(\s*"version"\s*:\s*")([^"]+)(")/m,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'CITATION.cff',
      label: 'CITATION.cff version',
      pattern: /^(version:\s*)([^\r\n]+)$/m,
      expected: version,
      replace: (_, pre) => `${pre}${version}`,
    },
    {
      rel: 'installer/setup/app.manifest',
      label: 'app.manifest assemblyIdentity 4-part version',
      pattern: /(<assemblyIdentity\s+version=")([^"]+)(")/,
      expected: windows4,
      replace: (_, pre, _cur, post) => `${pre}${windows4}${post}`,
    },
    {
      rel: 'installer/watcher/app.manifest',
      label: 'watcher app.manifest assemblyIdentity 4-part version',
      pattern: /(<assemblyIdentity\s+version=")([^"]+)(")/,
      expected: windows4,
      replace: (_, pre, _cur, post) => `${pre}${windows4}${post}`,
    },
    {
      rel: 'installer/common/CdpClient.cs',
      label: 'CdpClient.cs PluginManifest fallback version',
      pattern: /(m\.Version\s*=\s*GetString\(raw,\s*"version",\s*")([^"]+)("\);)/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'installer/setup/Program.cs',
      label: 'Program.cs DisplayVersion fallback',
      pattern: /(key\.SetValue\("DisplayVersion",\s*version\s*\?\?\s*")([^"]+)(")/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'installer/macos/Common/CdpClient.swift',
      label: 'CdpClient.swift PluginManifest fallback version',
      pattern: /(let version = raw\["version"\]\?\.stringValue \?\? ")([^"]+)(")/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'installer/macos/Setup/main.swift',
      label: 'main.swift launcher CFBundleShortVersionString fallback',
      pattern: /(let safeShort = xmlEscape\(version\.isEmpty \? ")([^"]+)(" : version\))/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'installer/macos/Setup/main.swift',
      label: 'main.swift launcher numericParts fallback',
      pattern: /(let numericParts = version\.split\(separator: "-"\)\.first\.map\(String\.init\) \?\? ")([^"]+)(")/,
      expected: numeric3,
      replace: (_, pre, _cur, post) => `${pre}${numeric3}${post}`,
    },
    {
      rel: 'installer/macos/Setup/main.swift',
      label: 'main.swift launcher CFBundleVersion fallback',
      pattern: /(let safeBundleVer = xmlEscape\(numericParts\.isEmpty \? ")([^"]+)(" : numericParts\))/,
      expected: numeric3,
      replace: (_, pre, _cur, post) => `${pre}${numeric3}${post}`,
    },
    {
      rel: 'scripts/build-macos.mjs',
      label: 'build-macos.mjs CFBundleVersion fallback',
      pattern: /(const safeBundleVersion = escapeXml\(numericMatch \? numericMatch\[0\] : ')([^']+)('\);)/,
      expected: windows4,
      replace: (_, pre, _cur, post) => `${pre}${windows4}${post}`,
    },
    {
      rel: 'ui-runtime.js',
      label: 'ui-runtime.js VERSION constant',
      pattern: /(const VERSION = ')([^']+)(';)/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'settings-panel.js',
      label: 'settings-panel.js export default version param',
      pattern: /(buildSanitizedConfigExport = \(currentSettings = \{\}, rawThoughtCfg = null, version = ')([^']+)('\))/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'settings-panel.js',
      label: 'settings-panel.js export fallback version',
      pattern: /(schema: 'obsidian-prism-config-v1', version: String\(version \|\| ')([^']+)('\))/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'vendor/omni-viewer/omni-client.js',
      label: 'omni-client.js VERSION constant',
      pattern: /(const VERSION = ')([^']+)(';)/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'workbench/app.js',
      label: 'workbench/app.js about preview title',
      pattern: /(Obsidian Prism v)([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)/,
      expected: version,
      replace: (_, pre) => `${pre}${version}`,
    },
    {
      rel: '.github/ISSUE_TEMPLATE/bug_report.yml',
      label: 'bug_report.yml version placeholder',
      pattern: /(id:\s*prism_version[\s\S]*?placeholder:\s*["']v)([^"'\r\n]+)(["'])/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'src/utils/fs-safe.cjs',
      label: 'fs-safe.cjs readPkgVersionSafe fallback',
      pattern: /(function readPkgVersionSafe\(rootDir,\s*fallback\s*=\s*')([^']+)('\))/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'src/daemon/constants.mjs',
      label: 'constants.mjs PKG_VERSION fallback',
      pattern: /(PKG_VERSION\s*=\s*\(\(\)\s*=>\s*\{[\s\S]*?return ')([^']+)(';)/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'sidecars/daemon/update-service.mjs',
      label: 'update-service.mjs readPackageVersion fallback',
      pattern: /(function readPackageVersion\(fallback\s*=\s*')([^']+)('\))/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'vendor/omni-viewer/omni-server.mjs',
      label: 'omni-server.mjs readPackageVersion fallback',
      pattern: /(function readPackageVersion\(fallback\s*=\s*')([^']+)('\))/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'workbench/server.cjs',
      label: 'workbench/server.cjs PKG_VERSION fallback',
      pattern: /(PKG_VERSION\s*=\s*\(\(\)\s*=>\s*\{[\s\S]*?return ')([^']+)(';)/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'tools/install-plugin.cjs',
      label: 'install-plugin.cjs resolveDefaultPluginVersion fallback',
      pattern: /(return PLUGIN_VERSION \|\| ")([^"]+)(";)/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'scripts/build-installer.mjs',
      label: 'build-installer.mjs resolveBuildVersion fallback',
      pattern: /(parseSemver\(raw \|\| cdp\.PLUGIN_VERSION \|\| ')([^']+)('\))/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'README.md',
      label: 'README.md version badge URL',
      pattern: /(img\.shields\.io\/badge\/Version-)([0-9]+\.[0-9]+\.[0-9]+(?:--[0-9A-Za-z.-]+)?)(-0f172a\?style=flat-square)/,
      expected: shieldsBadgeVer,
      replace: (_, pre, _cur, post) => `${pre}${shieldsBadgeVer}${post}`,
    },
    {
      rel: 'README.md',
      label: 'README.md version badge alt',
      pattern: /(alt="Version )([^"]+)(")/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'README.md',
      label: 'README.md showcase alt',
      pattern: /(alt="Obsidian Prism v)([^"\s]+)( showcase")/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'README.md',
      label: 'README.md technical details heading',
      pattern: /(\*\*Obsidian Prism \(`v)([^`]+)(`\)\*\*)/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'README.md',
      label: 'README.md plugin.json layout comment',
      pattern: /(obsidian-prism@)([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)/,
      expected: version,
      replace: (_, pre) => `${pre}${version}`,
    },
    {
      rel: 'README.md',
      label: 'README.md BibTeX citation version',
      pattern: /(version\s*=\s*\{)([^}]+)(\},)/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'docs/README.zh-CN.md',
      label: 'docs/README.zh-CN.md version badge URL',
      pattern: /(img\.shields\.io\/badge\/Version-)([0-9]+\.[0-9]+\.[0-9]+(?:--[0-9A-Za-z.-]+)?)(-0f172a\?style=flat-square)/,
      expected: shieldsBadgeVer,
      replace: (_, pre, _cur, post) => `${pre}${shieldsBadgeVer}${post}`,
    },
    {
      rel: 'docs/README.zh-CN.md',
      label: 'docs/README.zh-CN.md version badge alt',
      pattern: /(alt="Version )([^"]+)(")/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'docs/README.zh-CN.md',
      label: 'docs/README.zh-CN.md showcase alt',
      pattern: /(alt="Obsidian Prism v)([^"\s]+)( 界面演示")/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'docs/README.zh-CN.md',
      label: 'docs/README.zh-CN.md technical details heading',
      pattern: /(\*\*Obsidian Prism \(`v)([^`]+)(`\)\*\*)/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
    {
      rel: 'docs/README.zh-CN.md',
      label: 'docs/README.zh-CN.md plugin.json layout comment',
      pattern: /(obsidian-prism@)([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)/,
      expected: version,
      replace: (_, pre) => `${pre}${version}`,
    },
    {
      rel: 'docs/README.zh-CN.md',
      label: 'docs/README.zh-CN.md BibTeX citation version',
      pattern: /(version\s*=\s*\{)([^}]+)(\},)/,
      expected: version,
      replace: (_, pre, _cur, post) => `${pre}${version}${post}`,
    },
  ];
}

export function readRootVersion(rootDir = DEFAULT_ROOT) {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const parsed = parseSemver(pkg?.version);
  if (!parsed) {
    throw new Error(`Invalid package.json#version: "${pkg?.version}"`);
  }
  return parsed;
}

export function checkVersionSync(rootDir = DEFAULT_ROOT) {
  const parsed = readRootVersion(rootDir);
  const specs = buildAnchorSpecs(parsed);
  const errors = [];
  const checked = [];

  for (const spec of specs) {
    const abs = path.join(rootDir, spec.rel);
    if (!fs.existsSync(abs)) {
      errors.push(`[missing] ${spec.rel} (${spec.label})`);
      continue;
    }
    const content = fs.readFileSync(abs, 'utf8');
    const m = spec.pattern.exec(content);
    if (!m) {
      errors.push(`[pattern-not-found] ${spec.rel} (${spec.label})`);
      continue;
    }
    const actual = m[2].trim();
    checked.push({ rel: spec.rel, label: spec.label, expected: spec.expected, actual });
    if (actual !== spec.expected) {
      errors.push(`[mismatch] ${spec.rel} (${spec.label}): expected "${spec.expected}", found "${actual}"`);
    }
  }

  const changelogAbs = path.join(rootDir, 'CHANGELOG.md');
  if (!fs.existsSync(changelogAbs)) {
    errors.push('[missing] CHANGELOG.md');
  } else {
    const changelogText = fs.readFileSync(changelogAbs, 'utf8');
    const clIssues = checkChangelogHygiene(changelogText, parsed.version);
    for (const issue of clIssues) errors.push(`[changelog] ${issue}`);
  }

  return { ok: errors.length === 0, version: parsed.version, windows4: parsed.windows4, checked, errors };
}

export function bumpVersion(newVersionRaw, { rootDir = DEFAULT_ROOT, dryRun = false } = {}) {
  const parsed = parseSemver(newVersionRaw);
  if (!parsed) {
    throw new Error(`Invalid SemVer target: "${newVersionRaw}" (expected e.g. 1.0.8 or 1.0.8-beta.4)`);
  }
  const specs = buildAnchorSpecs(parsed);
  const byFile = new Map();
  for (const spec of specs) {
    if (!byFile.has(spec.rel)) byFile.set(spec.rel, []);
    byFile.get(spec.rel).push(spec);
  }

  const updated = [];
  const errors = [];

  for (const [rel, fileSpecs] of byFile.entries()) {
    const abs = path.join(rootDir, rel);
    if (!fs.existsSync(abs)) {
      errors.push(`Missing target file: ${rel}`);
      continue;
    }
    const orig = fs.readFileSync(abs, 'utf8');
    let next = orig;
    for (const spec of fileSpecs) {
      if (!spec.pattern.test(next)) {
        errors.push(`Pattern not matched in ${rel} (${spec.label})`);
        continue;
      }
      next = next.replace(spec.pattern, spec.replace);
    }
    if (next !== orig) {
      if (!dryRun) {
        fs.writeFileSync(abs, next, 'utf8');
      }
      updated.push(rel);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Version bump aborted with errors:\n- ${errors.join('\n- ')}`);
  }

  return { version: parsed.version, windows4: parsed.windows4, numeric3: parsed.numeric3, updated, dryRun };
}

function runCli(argv) {
  const args = argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log('Usage:\n  node scripts/bump-version.mjs --check [--tag vX.Y.Z]\n  node scripts/bump-version.mjs <newVersion> [--dry-run]');
    process.exit(0);
  }
  if (args.includes('--check')) {
    const res = checkVersionSync(DEFAULT_ROOT);
    const tagIndex = args.indexOf('--tag');
    if (tagIndex >= 0 && args[tagIndex + 1] !== 'v' + res.version) {
      res.errors.push('[tag] Release tag must match package.json version v' + res.version);
    }
    if (res.errors.length > 0) {
      console.error(`Version sync check FAILED (SSOT=${res.version}, win4=${res.windows4}):`);
      for (const err of res.errors) console.error(`  - ${err}`);
      process.exit(1);
    }
    console.log(`Version sync check PASSED: ${res.checked.length} anchors aligned to ${res.version} (win4=${res.windows4}) + CHANGELOG.md clean.`);
    process.exit(0);
  }

  const dryRun = args.includes('--dry-run');
  const target = args.find((a) => !a.startsWith('-'));
  if (!target) {
    console.error('Error: missing <newVersion> argument.');
    process.exit(1);
  }
  const res = bumpVersion(target, { rootDir: DEFAULT_ROOT, dryRun });
  console.log(
    `${dryRun ? '[dry-run] ' : ''}Synced ${res.updated.length} file(s) to ${res.version} (win4=${res.windows4}, num3=${res.numeric3}):`
  );
  for (const rel of res.updated) console.log(`  - ${rel}`);
  console.log(`Remember to add a "## [${res.version}] - YYYY-MM-DD" section to CHANGELOG.md before running --check.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  runCli(process.argv);
}
