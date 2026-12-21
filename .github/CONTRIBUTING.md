# Contributing to Obsidian Prism / 贡献指南

> **Architecture Constitution / 架构宪法**: Before editing code or opening a PR, please read **[`.github/ARCHITECTURE.md`](./ARCHITECTURE.md)** (zero-dependency `L0→L4` DAG, bundle-budget ratchets, single version SSOT across all static anchors checked by `npm run version:check`, anti-AV & host-safety boundaries, 11-locale rules (incl. `tr`, `vi`, `pt-BR`), and 6 suites / 28 automated fitness gates), **[AI Contribution Policy](./AI_POLICY.md)**, **[Roadmap & Channel Registry](../docs/ROADMAP.md)**, and **[`AGENTS.md`](../AGENTS.md)** (product identity card, 300Hz UX redlines & review discipline).
>
> **中文说明**：开工修改代码或提交 PR 前，请先阅读 **[`.github/ARCHITECTURE.md`](./ARCHITECTURE.md)**、**[AI 贡献政策](./AI_POLICY.md)**、**[路线图与通道预约表](../docs/ROADMAP.md)** 与 **[`AGENTS.md`](../AGENTS.md)**。

Thank you for contributing code, reproducible bug reports, and improvements to **Obsidian Prism**!
感谢你为 **Obsidian Prism（黑曜棱镜）** 贡献代码、问题复现与改进建议！

## Environment Requirements / 环境要求

- **Node.js >= 22.0.0** (uses built-in `fetch`, `WebSocket`, `node:sqlite`, and `node:test` only — **0 runtime npm dependencies**).
- **Node.js >= 22.0.0**（仅使用内置 `fetch`、`WebSocket`、`node:sqlite` 与 `node:test`，**保持 0 运行时 npm 依赖**）。

## Community Intake & Collaboration Rules / 社区准入与协作规范（必读）

### 1. Issue / RFC First Before Large Feature PRs / 先开 Issue / RFC 领号，再写大功能 PR
- **Currently in `v1.1.0` Beta Stabilization**: Focus is on bug fixes, Antigravity host compatibility adaptations, architecture slimming, and zero-degradation performance optimizations ahead of **`v1.1.0` Stable**. Major new feature proposals and new locales are queued for post-`v1.1.0` cycles — see [`docs/ROADMAP.md`](../docs/ROADMAP.md).
  - *当前处于 `v1.1.0` Beta 稳态收口期*：重点接收 Bug 修复、宿主兼容适配、架构瘦身与无损性能优化；大型新功能与新增语种窗口统一排入 `v1.1.0` 之后周期。
- **No unaligned mega-PRs or channel collisions**: Any new feature touching **> 3 files** or adding a new **`Ch18+` on-demand channel** **MUST first open an Issue / RFC** to align on scope, Non-Goals, and channel slot assignment. Unaligned large feature PRs will be paused without a merge schedule.
  - *禁止盲目写大 PR 撞号*：改动超过 3 个文件的新功能或新增 `Ch18+` 按需通道动工前**必须先开 Issue / RFC 对齐方向与领号**；未经对齐的大型功能 PR **将暂停评审且不承诺排期**。
- **Open a fresh Issue for new bugs**: File a new [Bug Report](./ISSUE_TEMPLATE/bug_report.yml) with version, OS, and reproduction logs — do **not** append new bugs onto closed or fixed issues.
  - *新 Bug 请单开新 Issue*：请提交新的 [Bug Report](./ISSUE_TEMPLATE/bug_report.yml)，**勿在已关闭或已修复的旧 Issue 下追报**。
- **AI disclosure & human accountability**: Pragmatic use of AI tooling is welcome under **[`.github/AI_POLICY.md`](./AI_POLICY.md)** — disclose the AI tools and scope honestly in the PR template, read and understand every changed line yourself, and be able to explain it without AI.
  - *AI 辅助贡献披露与人类负责*：提交者必须遵守 **[`.github/AI_POLICY.md`](./AI_POLICY.md)**，如实披露工具与范围并能脱离 AI 独立解释全部改动。

### 2. Dual-Gate PR Review / PR 双闸门审查机制
Every community Pull Request must pass two review gates:
1. **Gate 1 (Product & Architecture Review)**: Product necessity and restraint against [`docs/ROADMAP.md`](../docs/ROADMAP.md), long-term maintenance cost, on-demand channel isolation (`0 B` when `off`), and visual restraint.
2. **Gate 2 (Code, Security & 300Hz UX Redlines)**: Zero-trust host safety (`0 innerHTML`, `0 :has(`, strict CDP allowlist, zero `app.asar` / host `.db` access), 6 suites / 28 automated fitness gates, and **300Hz UX redlines** (no low-FPS `steps()` downgrades, no stripping default frosted glass / scroll flicker, no freezing host spinners on window blur, no layout-breaking `content-visibility: auto`).

> **中文对照**：所有 PR 须过「**第一闸门（产品必要性 / 长期维护税 / 按需隔离度 `off = 0 B` / 视觉克制）** + **第二闸门（四防安全红线 / 6 套 28 项自动化门禁 / 300Hz 体验红线：禁绝 C 类负优化）**」双闸门审查。

### 3. Immutable Gates Lock & Budget Integrity / 门禁不可篡改锁与预算规则
- **Never tamper with `test/gates/*`**: Do not relax byte/line thresholds, delete security/architecture assertions, or add new entries to `LEGACY_*` / `ALLOWED_*` allowlists in your PR.
- **Never minify or obfuscate source to game budgets**: Meet live bundle budgets (`Ch1 < 450,000 B` per [`ADR-008`](../docs/adr/ADR-008-budget-headroom-and-anti-obfuscation.md); exact per-channel ceilings enforced by [`src/channels/registry.cjs`](../src/channels/registry.cjs) and `npm run test:gates`) through genuine modular splitting, on-demand channel offloading, or code simplification — never by stripping whitespace or obfuscating readable source.

> **中文对照**：严禁在 PR 中放宽 `test/gates/*` 阈值、删除断言或往白名单塞新条目；严禁手工删空格/压扁/混淆可读源码绕过体积预算。

### 4. Safe Integration & Attribution / 安全集成与署名机制说明
- To preserve [code signing compliance](../docs/CODE_SIGNING_POLICY.md) and zero gate regressions, maintainers may cherry-pick, harden edge cases, and re-verify community contributions before landing them on `main`.
- Regardless of direct merge or cherry-pick integration, original contributors are always credited via **`Co-authored-by:`** Git trailers and permanently listed in [`docs/CONTRIBUTORS.md`](../docs/CONTRIBUTORS.md) and [`CHANGELOG.md`](../CHANGELOG.md).

> **中文对照**：为确保[代码签名合规](../docs/CODE_SIGNING_POLICY.md)与门禁零回归，维护者会对社区贡献执行安全拆拣、边界加固与全量测试复验，同时严格保留原作者 **`Co-authored-by:`** 提交署名并在 [`docs/CONTRIBUTORS.md`](../docs/CONTRIBUTORS.md) 与 [`CHANGELOG.md`](../CHANGELOG.md) 永久致谢。

## Repository Layout / 仓库目录规范（RFC #69）

- **Repository Root**: Core metadata (`README.md`, `README.en.md`, `CHANGELOG.md`, `LICENSE`, `NOTICE`, `THIRD_PARTY_NOTICES.md`, `CITATION.cff`, `package.json`, `plugin.json`, `config.example.json`, `AGENTS.md`) and allowlisted legacy runtime modules only — **do not add stray docs, scripts, or temp files to root**.
- **`.github/`**: GitHub workflows, Issue/Discussion/PR templates, and governance docs (`ARCHITECTURE.md`, `CONTRIBUTING.md`, `AI_POLICY.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `labeler.yml`, `release-drafter.yml`).
- **`docs/`**: Chinese home (`docs/README.zh-CN.md`), Roadmap & Channel Registry (`docs/ROADMAP.md`), Contributors (`docs/CONTRIBUTORS.md`), Code Signing Policy (`docs/CODE_SIGNING_POLICY.md`), ADRs (`docs/adr/README.md`), and Host Compatibility Matrix (`docs/host-compat/matrix.md`).
- **`scripts/`**: Build scripts, test runner (`scripts/run-tests.mjs`), version SSOT checker/bumper (`scripts/bump-version.mjs`), and Windows helper batch scripts (`scripts/win/*.bat`).
- **`src/`, `sidecars/` & `vendor/`**: Layered core libraries (`.cjs` / `.mjs`), persistent background daemon, and on-demand channel modules registered in [`src/channels/registry.cjs`](../src/channels/registry.cjs) (currently **30 on-demand channels (`Ch2`–`Ch30`)**).
- **`test/`**:
  - `test/helpers/`: Shared test fixtures (e.g., `test/helpers/mini-dom.mjs` — reuse instead of duplicating DOM mocks).
  - `test/gates/`: 6 suites / 28 structural, architectural, budget, security, 11-locale (incl. `tr`, `vi`, `pt-BR`), and performance fitness gates (`npm run test:gates`).
  - **Test naming convention**: Append regression tests to the corresponding domain test file or name new test files by module domain (e.g. `settings-panel.test.mjs`). **Never create `v10x-*` / `w*-*` / `issueXX-*` version- or issue-stamped test files** (enforced by CI gates).

> **中文对照**：根目录严禁新增散落文档/脚本；新增测试优先归入对应模块域文件或按模块域命名（**严禁新增 `v10x-*` / `w*-*` / `issueXX-*` 碎片测试文件**）。

## Local Development & Verification Commands / 本地开发与验证命令

```bash
# 1. Run all 6 architectural fitness gate suites (28 checks, seconds)
npm run test:gates

# 2. Verify all static version anchors (currently 41) & CHANGELOG hygiene
npm run version:check

# 3. Fast dev test loop (skips heavy installer packaging / long sandboxes)
npm run test:fast

# 4. Run full zero-dependency test suite (required before opening a PR)
npm test

# 5. Start local 4-theme optical debug workbench (127.0.0.1:4321)
npm run workbench

# 6. Install & hot-deploy to local Antigravity plugin directory
npm run install:plugin
```

## Pull Request Self-Check List / Pull Request 自检清单

1. For `> 3`-file features or new on-demand channels (`Ch18+`), [`docs/ROADMAP.md`](../docs/ROADMAP.md) was reviewed and scope/slot alignment completed via Issue / RFC first. *(大功能/新通道已先阅读路线图并通过 Issue/RFC 领号对齐。)*
2. Read [`.github/AI_POLICY.md`](./AI_POLICY.md), disclosed AI tool usage honestly in the PR description, and can independently explain every line changed. *(已如实披露 AI 工具使用情况并能独立解释全部变更。)*
3. Maintained **0 external runtime dependencies** (Node >= 22 built-ins + standard browser Web APIs only). *(保持运行时 0 外部依赖。)*
4. All edited files use **UTF-8 without BOM + LF**; `style.css` remains **100% ASCII, 0 `:has(`, balanced braces**; `Ch1` across all **11 locales (incl. `tr`, `vi`, `pt-BR`)** + `auto` compiles to **`< 450,000 B`** (and all registered channels stay within [`src/channels/registry.cjs`](../src/channels/registry.cjs) budgets) without modifying `test/gates/*` or obfuscating source. *(全文件 UTF-8 无 BOM + LF，满足 `style.css` 与 `Ch1` 及全通道预算，未篡改门禁或压扁源码。)*
5. Non-CJK locales (`en` / `ko` / `es` / `fr` / `de` / `tr` / `vi` / `pt-BR`) contain **0 CJK characters**, 0 standalone `yue` dictionaries, and 0 forbidden terms. *(非 CJK 语种 0 汉字、0 `yue` 词典、0 禁用词。)*
6. Complies with **300Hz UX & Wave P3 no-regression redlines** (no Class-C visual/UX downgrades), and contains zero plaintext API keys, private LAN URLs, personal machine paths, or compiled `.exe` / `.dmg` binaries. *(遵守 300Hz 体验红线，无敏感信息与二进制文件。)*
7. Preserves `GPL-3.0` license, `NOTICE`, and `THIRD_PARTY_NOTICES.md` attribution chains, with `npm run test:gates`, `npm run version:check`, and `npm test` all passing (`0 fail`). *(保留完整开源归属链且全量门禁与测试 0 fail。)*
