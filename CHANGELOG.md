# Changelog / 更新日志

All notable changes to **Obsidian Prism** are documented in this file.
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) and [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

本项目遵循语义化版本（SemVer）规范，记录各正式版本的新增功能、架构变更、安全加固与缺陷修复。

## [1.1.1] - 2026-12-20

> **Obsidian Prism `v1.1.1` (Stable)** consolidates the entire `v1.1.0-beta.1` through `v1.1.0-beta.6` release cycle together with **Antigravity `v2.33.0–v2.42.0` compatibility** and the post-`v1.1.0` DLC reliability, true-cover gallery, and macOS symlink hotfixes (superseding the withdrawn `v1.1.0` release): the official **Borealis `4×2` Ceramic Theme DLC** ([`RMvdesi/prism-borealis-console`](https://github.com/RMvdesi/prism-borealis-console), Ed25519 V2 manifest signing) and **Multi-Theme Product Cover Gallery** (built-in zero-latency dual-polarity WebP covers, standalone recognition, in-gallery README previews, and optional theme pack auto-updates), the unified right-hand **Prism Dock v3** (`Ch20`) with a lightweight default **2D Flat Periodic Model Picker** (`-80%+` payload, **`Gemini Helium 2He` `501.6nm`**, optional `periodic-keyboard-3d` DLC), graduated **Interaction & Workflow Suite (`Ch27 codexFlow` + `Ch28 sideStage`)**, **All-Scene Inline Diff (`Ch6`)**, **4-Zone Context Menu & Share Cards (`Ch16`)**, **Side Preview (`Ch2`)**, **Native-Style Silent Context Guard (`Ch24`)**, and **Prompt Studio (`Ch11/Ch23`)**, promoted **Static/Video/Live Scene Wallpaper (`Ch7`)**, full **11-locale coverage** (adding `vi`, `pt-BR`, and on-demand `zh-TW`), **zero-stall telemetry with 3-tier model routing & `2.41.3+` 60s manual quota refresh**, **zero-resident Windows Watcher**, **3-tier memory watermark / `GOMEMLIMIT` & hardened offline session archive interlocking**, **bounded-I/O memory fuses**, **Windows NTFS Junction compatibility (`#492`)**, and **opt-in plaintext HTTP & SSRF isolation**.
>
> **Obsidian Prism `v1.1.1` 正式版**汇总 `v1.1.0-beta.1` 至 `v1.1.0-beta.6` 全部迭代成果、**`Antigravity v2.33.0–v2.42.0` 全系兼容**与 `v1.1.0` 撤回后补齐的 DLC 下载可靠性、内置真封面零闪烁及 macOS 软链路径修复：正式推出官方 **Borealis 极光 `4×2` 陶瓷主题签名扩展包**（[`RMvdesi/prism-borealis-console`](https://github.com/RMvdesi/prism-borealis-console)，Ed25519 V2 清单签名）与**多主题产品封面画廊**（未安装态内置双极 WebP 真封面 0ms 秒显、独立主题目录互认、画廊内 README 亮点预览与自动更新开关）；升级右侧统一 **Prism Dock v3 工作台（`Ch20`）**与默认轻量 **2D 扁平元素周期表**（`-80%+` 载荷，支持 **`Gemini Helium 2He` `501.6nm`**，可选 `periodic-keyboard-3d` 3D 键盘扩展包）；**交互与工作流增强（`Ch27 codexFlow` + `Ch28 sideStage`）**与**原生风静默上下文守卫（`Ch24`）**正式转正，协同全场景行内审阅（`Ch6`）、四区高定右键菜单与长图分享（`Ch16`）、右侧预览台（`Ch2`）与提示词润色工坊（`Ch11/Ch23`）；转正动静态与 WGC 实时场景壁纸（`Ch7`），全面覆盖 **11 语种**（新增 `vi` / `pt-BR` 与 `zh-TW` 按需分包）；落地**零假死遥测、三级零误判模型路由与 `2.41.3+` 60 秒手动配额刷新**，并完成 **Windows Watcher 零常驻按需唤醒、三级内存水位/`GOMEMLIMIT` 与离线会话归档防重开实时互锁加固、有界文件/目录读取内存硬保险丝、Windows NTFS Junction 受信兼容（`#492`）及局域网明文自建模型与公网凭据安全隔离**。
>
> *3D Periodic Table Console attribution: optional `periodic-keyboard-3d` DLC assets build upon [RMvdesi/prism-periodic-console](https://github.com/RMvdesi/prism-periodic-console) under GPL-3.0.*

### Upgrade & Installation Notes / 升级与安装温馨提示

- **Seamless Upgrade from `v1.0.9` or `v1.1.0-beta.1–beta.6`**: Running the `v1.1.1` installer, updater, or CLI over an existing installation preserves `config.json`, `custom.css`, `wallpapers/`, `project-partitions.json`, `composer-drafts`, mascot bond/codex progress, DLC packs, and telemetry ledgers losslessly. Modules still evolving (`Mascot` and optional `Chat Mode` in `sidebarStudio`) remain labeled **`Beta`** in Prism Dock.
  - **无损覆盖升级**：从 `v1.0.9` 或 `v1.1.0-beta.1–beta.6` 覆盖升级时，配置、自定义样式、壁纸、分区、草稿箱、桌宠等级与互动图鉴、DLC 扩展包与遥测账本 100% 无损保留；持续打磨中的 **`桌宠（Mascot）`** 与 **`Chat Mode（sidebarStudio）`** 继续标注 **`Beta`**。
- **Zero-`.exe` CLI Alternative**: For strict endpoint antivirus environments, deploy directly from source with zero binaries via `npm run install:plugin` (Node.js >= 22 required).
  - **免 `.exe` CLI 安装方式**：严格杀软环境下可直接跳过 `.exe`，执行 `npm run install:plugin` 纯净源码部署（零二进制、需 Node.js >= 22）。
- **Official Theme & DLC Integrity**: Official DLCs (`theme-borealis`, `periodic-keyboard-3d`, `wallpaper-scene-engine`) use strict allowlisting and cryptographic verification (`sigVersion: 2` Ed25519 manifest signing for `theme-borealis`). Unsigned external theme packs remain strictly CSS-only with zero JavaScript execution.
  - **官方主题与扩展包校验**：三款官方扩展包均经严格白名单与完整性校验（`theme-borealis` 采用 Ed25519 V2 全清单签名）；未签名第三方主题严格限定为纯 CSS，禁止执行任何 JS。

---

### English Summary

#### Borealis Ceramic Theme DLC (Beta · `Ch30`) & Multi-Theme Cover Gallery
- **Official Borealis `4×2` Ceramic Theme DLC (Beta · [`RMvdesi/prism-borealis-console`](https://github.com/RMvdesi/prism-borealis-console))**:
  - Decoupled Borealis into a dedicated official theme repository (labeled **`Beta`**, versioned independently of Prism core) loaded dynamically through `Ch30 themePack` using **Ed25519 V2 full-manifest signing** (`sigVersion: 2`) and manifest-declared entry ordering (`manifest.entry`).
  - Delivers `4×2` ceramic tonal palettes (dark & daylight), tactile surface elevation, crisp `Google Sans Flex` typography, subtle motion tiers, acoustic feedback, and clean `supportsMascot: false` / `supportsWallpaper: false` capability badges so Prism Dock automatically presents matching frosted-glass guidance overlays without altering saved mascot or wallpaper data.
- **Multi-Theme Product Cover Gallery & Standalone Recognition**:
  - Rebuilt **Prism Dock → Themes** with dual-polarity studio product covers (loaded lazily via the read-only `cover-asset` CDP binding as `Blob` URLs with strict `revokeObjectURL` cleanup and `0fps` rest state with gentle `:hover` sheen), plus **0px rail alignment** across System, AI, Appearance, Workspace, and theme detail pages.
  - Clicking any theme card—installed or not—opens a dedicated detail view featuring an **in-gallery README highlights preview**, direct repository link, automatic **standalone theme directory recognition** (`~/.gemini/config/plugins/{borealis,prism-borealis-console}`, hiding Uninstall to protect standalone installs), and a global **Theme Auto-Update** toggle (`themeAutoUpdate`, default on, with pre-apply checks and manual update prompts when disabled).

#### Prism Dock v3 (`Ch20`), 2D Periodic Picker (`Ch8`) & Graduated Workbench Suite
- **Unified Prism Dock v3 & Default 2D Flat Periodic Model Picker (`Gemini Helium 2He`)**:
  - Consolidated settings into the hideable right-hand Shadow DOM **Prism Dock v3** (`380–560px` drag-resizable, Swiss optical segmented controls with FLIP thumb flight, **4 core tabs + 3 hideable modules**, shortcuts `1–7`, **7 solid vector Dock icons**, SemVer 2.0 prerelease theme upgrades, **`Ad Astra` inactive-engine disabled guidance**, 6s Undo toast), retiring new feature work in legacy `Ch9` (`settings-panel.js` kept as a thin bridge).
  - Defaults `Ch8` to the pure-DOM **2D Flat Periodic Model Picker** (`-80%+` payload, `0` resident WebGL2/AudioContext/`rAF`), adds full **`Gemini Helium (2He)` (`501.6nm`)** support and unified `0·10Ne` / `0·18Ar` orchestrator badges (`#464`), and offers the optional **`periodic-keyboard-3d`** DLC on demand.
- **Graduated Workflow Modules & Full Workbench Craft**:
  - **Interaction & Workflow Suite (`Ch27 codexFlow` + `Ch28 sideStage`)** graduated from Beta: turn-flow aggregation with error/approval preservation, native media-card deduplication and frosted lightbox delegation, smooth overlay scrollbar dragging under reading lock (`#455`, [PR #456](https://github.com/RMvdesi/obsidian-prism/pull/456)), docked-browser fullscreen stage, and `queued-message` withdrawal cleanup.
  - **All-Scene Inline Diff (`Ch6`)**: Non-Git code-action diff support, clean zero-green new-file styling (`2px` emerald rail), and annotation basket.
  - **4-Zone Context Menu & Share Cards (`Ch16`)**: Refined `16px` rounded popover menu, per-turn action bar, standalone composer **Paste / Clear / Image Paste** with visible quick-action labels even when `composerDrafts` is off (`#463`), and prefix/suffix-trimmed clipboard diff with unchanged-section folding (`#494`, [PR #495](https://github.com/RMvdesi/obsidian-prism/pull/495), [PR #501](https://github.com/RMvdesi/obsidian-prism/pull/501), [PR #502](https://github.com/RMvdesi/obsidian-prism/pull/502), [PR #503](https://github.com/RMvdesi/obsidian-prism/pull/503), [PR #504](https://github.com/RMvdesi/obsidian-prism/pull/504)).
  - **Side Preview (`Ch2 Omni`)**: Native-first deference with zero-mutation `CSS.highlights` linking, loopback `206 Range` media streaming, and accurate Markdown/Plan Artifact routing ([PR #430](https://github.com/RMvdesi/obsidian-prism/pull/430)).
  - **Native-Style Silent Context Guard (`Ch24`, graduated from Beta, `#93`, `#141`)**: Compact monochrome status-bar card (`75% / 80% / 85% / 90% / Off` + **Compact now**), strict main vs. `/btw` / subagent session isolation, live snapshot re-checks, and zero focus stealing.
  - **Prompt Studio (`Ch11` + `Ch23`)**: Low-noise monochrome sticky-note enhancer with word diff, SSE streaming, silence-gated orthogonal follow-up suggestions, and opt-in `x-opencode-session` forwarding for `opencode.ai` (`#439`, [PR #440](https://github.com/RMvdesi/obsidian-prism/pull/440)).

#### Promoted Wallpaper Studio (`Ch7`), 11 Locales & `Antigravity v2.33.0–v2.42.0`
- **Promoted Wallpaper Studio (`Ch7`) & Live Stage DLC**:
  - Unified static/video/web local and Steam wallpapers (`Gallery | Optics | Scene`) with light-mode wallpaper support (`#321`), instant slot previews (`#391`), docked-browser geometric cutouts & borderless Home top bar ([PR #441](https://github.com/RMvdesi/obsidian-prism/pull/441)), and the optional `wallpaper-scene-engine` WGC live stage DLC.
- **Full 11-Locale Support**:
  - Added **Vietnamese (`vi`)** and **Brazilian Portuguese (`pt-BR`)** alongside expanded on-demand **Traditional Chinese (`zh-TW`, `#429`)** localization packs (including live `/` command popup descriptions while keeping command tokens untouched), plus accurate 11-locale coverage across Dock, menus, and docs.
- **Zero-Stall Telemetry, 3-Tier Model Routing & `v2.42.0` Compatibility**:
  - Added **3-tier zero-false-positive model routing** (protecting `-tiered` and single-character suffixes), live `routedModel` & gray-route indicator (`⚡`), **Home Studio Total / Billable** toggle (`#422`), `3.5s` coalesced live usage writeback (`#438`), `EBUSY`-safe initial cache merging (`#474`, [PR #477](https://github.com/RMvdesi/obsidian-prism/pull/477)), active `5h` quota preservation (`#473`, [PR #476](https://github.com/RMvdesi/obsidian-prism/pull/476)), account-switch `quotaEpoch`/`quotaSince` isolation (`#406`), `6h` weekly reset classification (`#443`), `telemetryVialMode` persistence ([PR #449](https://github.com/RMvdesi/obsidian-prism/pull/449)), streaming `transcript.jsonl` fallback for large conversations ([PR #462](https://github.com/RMvdesi/obsidian-prism/pull/462)), and **`2.41.3+` manual 60s quota refresh**.
  - Full **`Antigravity v2.33.0–v2.42.0`** compatibility: selection `Quote` / `Side Question` (`Add to Chat`) focus return (`#489`, [PR #490](https://github.com/RMvdesi/obsidian-prism/pull/490)), project-partition `pointer-drag-shield` piercing & sidecar/ungrouped count fixes ([PR #488](https://github.com/RMvdesi/obsidian-prism/pull/488)), sidebar virtualized wrapper handling, cross-project list glide-pill origin guard & translucent light glide pill (`#491`, [PR #503](https://github.com/RMvdesi/obsidian-prism/pull/503)), `2.42.0` custom-scheme isolation guards (`agy-mcp-app://`, `agy-browser-stream://`, `agy-favicon://`) across JS renderer/CDP/archive/telemetry and native C#/Swift `CdpClient`, `N-2` `v2.35/v2.36` selector aliases demoted to `fallback`, cross-platform bootstrap token redaction (`csrf`, `_workstationAccessToken`, `_cloudshellAccessToken`, `#t=`/`&t=`), and local `wcvBrowser.setThemeColor` curtain-color sync (`#500`, [PR #501](https://github.com/RMvdesi/obsidian-prism/pull/501), [PR #502](https://github.com/RMvdesi/obsidian-prism/pull/502), [PR #503](https://github.com/RMvdesi/obsidian-prism/pull/503), [PR #504](https://github.com/RMvdesi/obsidian-prism/pull/504)), `2.41.1` `/btw` trigger guard ([PR #457](https://github.com/RMvdesi/obsidian-prism/pull/457)), animated icon duplicate-SVG suppression ([PR #479](https://github.com/RMvdesi/obsidian-prism/pull/479)), duotone permission icon auto-heal (`#465`), and composer cut/paste safety guards ([PR #472](https://github.com/RMvdesi/obsidian-prism/pull/472), `#475` / [PR #478](https://github.com/RMvdesi/obsidian-prism/pull/478)).
  - **Mascot Persistence & Feel (`Beta`)**: Disk-backed bond & codex persistence across restarts (`#485`, [PR #486](https://github.com/RMvdesi/obsidian-prism/pull/486)), back-and-forth hover head-patting (`#482`, [PR #484](https://github.com/RMvdesi/obsidian-prism/pull/484)), prop clearance & `inPropHold` drag handling (`#470`, [PR #471](https://github.com/RMvdesi/obsidian-prism/pull/471)), mount transition flash suppression ([PR #469](https://github.com/RMvdesi/obsidian-prism/pull/469)), and airborne grab recovery (`#460`, [PR #459](https://github.com/RMvdesi/obsidian-prism/pull/459)).

#### Runtime Hardening, Bounded Memory Fuses & Security Isolation
- **Zero-Resident Windows Watcher & Safe Relaunch**:
  - Removed the persistent Windows `--watch` login startup task in favor of strictly on-demand one-shot helpers (`--once-archive`, `--once-relaunch`, `--once-relaunch-prompt` with 24h cooldown and `autoPromptCdpRelaunch` toggle), two-stage Windows process filtering (`#453`, [PR #454](https://github.com/RMvdesi/obsidian-prism/pull/454)), and removed OS-denial fallback Shell/Explorer delegation inside `watcher.exe`.
- **3-Tier Memory Watermark, `GOMEMLIMIT` & Hardened Offline Session Archive Interlocking**:
  - Combined macOS/Linux/Windows memory pressure probes (suppressing false macOS `vm_pressure_level=2` banners when `>= 2.5 GB` RAM is free, [PR #480](https://github.com/RMvdesi/obsidian-prism/pull/480)) with `GOMEMLIMIT` guidance and **retained, hardened offline session archiving** — adding a live uncached host-process liveness re-check right before moving each `.db` / `.db-wal` / `.db-shm` triplet, an exclusive `.archive.lock`, and in-place atomic rollback if any file move fails mid-triplet.
- **Bounded-I/O Memory Fuses & Windows NTFS Junction Support (`#492`)**:
  - Enforced strict file-count, total-byte, depth, and `.git`/`node_modules` directory limits prior to `readFileSync` across `theme-pack-reader`, `dlc-integrity`, `builders-ch30`, and `fs-safe`, paired with V8 heap caps (`--max-old-space-size=768` for background daemons and `1536` for test runners) and atomic hot-heal dual-manifest commit ordering (`#448`, [PR #461](https://github.com/RMvdesi/obsidian-prism/pull/461)).
  - Extended trusted `~/.gemini/{config,antigravity,antigravity-cli}` Windows NTFS Junction resolution across telemetry caches, composer drafts (with canonicalized cross-path write-barrier keys), local conversations, and mascot bond storage (`#492`, [PR #364](https://github.com/RMvdesi/obsidian-prism/pull/364), [PR #504](https://github.com/RMvdesi/obsidian-prism/pull/504)).
- **Credential Isolation & Release Hardening**:
  - Hardened outbound LLM networking so non-loopback plaintext `http://` endpoints carrying API keys/auth headers are blocked by default (`allowInsecureHttp: false`), while permitting custom non-SSRF plaintext `http://` LAN/relay endpoints only when the user explicitly opts in via `allowInsecureHttp: true` (`#437`; link-local `169.254.*`/cloud metadata SSRF remains hard-blocked), requiring key re-entry when changing base URLs; enabled **Happy Eyeballs (`autoSelectFamily`)** across pre-validated dual-stack pinned DNS addresses with per-address SSRF re-validation and family-aware async `ENOTFOUND` fallback ([PR #499](https://github.com/RMvdesi/obsidian-prism/pull/499)) to prevent AI translation/enhancer timeouts when IPv6 routes fail.
  - Integrated the hardened Linux `.tar.gz` updater ([PR #354](https://github.com/RMvdesi/obsidian-prism/pull/354)), release preflight gates, deterministic `SHA256SUMS.txt` generation, anonymous DLC release verification, and two-stage serial CI scheduling (`#444`).
- **DLC Reliability, True Covers & macOS Symlink Hotfix (`v1.1.1`)**:
  - Aligned DLC timeouts and cancellation (`125s` RPC install/import, `30s` `dlc-state`, `90s` ZIP download, `6s` remote catalog fallback, and `AbortSignal.any` signal composition), added **hot-reload takeover of legacy 15s `__agPrismDockBridge` instances** with complete `cD()`/`channel-teardowns` cleanup for `ThemeGallery`/`ThemeCovers`/`ThemeReadme`, and upgraded theme, wallpaper engine, and module galleries to non-destructive in-place progress polling with live `%` button feedback, optimistic post-install updates, retryable `dlc-state` checks, and surfaced errors.
  - Ships **built-in dual-polarity Borealis WebP covers** (`assets/covers/borealis-{dark,light}.webp`) for `0ms` offline poster rendering even when uninstalled, removed the legacy SVG wireframe fallback, fixed **offscreen `isConnected === false` synchronous cache-hit drops** so cached posters stay flicker-free across redraws, added bounded remote `cover-cache` fallback (`RIFF....WEBP`, `<= 2 MiB`, `8s` timeout, trusted allowlist), and fixed **macOS `/var -> /private/var` realpath symlink comparison** in `tryReadVerifiedThemeDlc` plus `thought-and-settings.test.mjs` CI parity.

---

### 中文更新摘要

#### Borealis 极光陶瓷主题官方 DLC（Beta · `Ch30`）与多主题产品封面画廊
- **官方 Borealis `4×2` 陶瓷主题扩展包（Beta · [`RMvdesi/prism-borealis-console`](https://github.com/RMvdesi/prism-borealis-console)）**：
  - 将 Borealis 正式解耦至独立官方仓库（UI 标注 **`Beta`**，独立于主程序版本号迭代），经 `Ch30 themePack` 通过 **Ed25519 V2 全清单签名（`sigVersion: 2`）**与自描述 `manifest.entry` 顺序动态装配；提供深浅双极 `4×2` 陶瓷色阶、`Google Sans Flex` 排版、细腻动效分档与陶瓷轻音，并对齐 `supportsMascot: false` / `supportsWallpaper: false` 能力声明（切至该主题时 Dock 自动展示同源毛玻璃指引遮罩，不改动已存桌宠与壁纸配置）。
- **多主题产品封面画廊与独立版互认**：
  - 全面升级 **Prism Dock → 主题** 画廊为深浅双极产品图封面（经只读 `cover-asset` CDP 绑定按 `Blob URL` 加载并严格回收，平时静止 `0fps`、悬停轻浮泛光），同时实现系统/AI/外观/工作区/主题详情全页签 `0px` 外轨水平对齐。
  - 无论主题是否已安装，点击封面即可推入二级详情页**直接预览主题 README 亮点与仓库链接**；自动识别本机独立版目录（`~/.gemini/config/plugins/{borealis,prism-borealis-console}`，隐藏卸载钮防误删）；并提供全局**主题自动更新开关**（`themeAutoUpdate`，默认开启，装前复核状态，关闭后仅提示手动更新）。

#### Prism Dock v3（`Ch20`）、默认 2D 周期表（`Ch8`）与工作台全量转正
- **统一 Prism Dock v3 与默认 2D 扁平元素周期表（`Gemini Helium 2He`）**：
  - 整合为右侧可隐藏 Shadow DOM **Prism Dock v3 工作台**（`380–560px` 拖拽调宽、瑞士光学精密分段轨与 FLIP 滑块动画、**4 核心页签 + 3 可隐藏模块**、`1–7` 快捷键、**7 枚实心真矢量 Dock 图标**、SemVer 2.0 预发布主题自动更新、**`Ad Astra` 未激活态置灰与直白指引**、6 秒撤销提示），旧版 `Ch9` 收敛为兼容薄桥。
  - `Ch8` 默认启用纯 DOM **2D 扁平元素周期表**（`-80%+` 载荷、`0` 常驻 WebGL2/AudioContext/`rAF`），新增 **`Gemini Helium (2He)`（`501.6nm`）** 与统一编排器徽章 `0·10Ne` / `0·18Ar`（`#464`），并支持按需安装 `periodic-keyboard-3d` 3D 键盘扩展包。
- **交互与工作流增强转正及核心工具升级**：
  - **`Ch27 codexFlow` + `Ch28 sideStage` 正式转正**：支持对话流低噪聚合（报错与审批绝不折叠）、原生媒体卡去重与毛玻璃灯箱委托、阅读锁下悬浮滚动条平滑拖拽（`#455`、[PR #456](https://github.com/RMvdesi/obsidian-prism/pull/456)）、停靠浏览器全屏舞台与排队消息撤回清理。
  - **全场景行内审阅（`Ch6`）**：支持非 Git 环境 `getCodeActionDiff`、新建文件去满屏绿（仅保留 `2px` 翡翠左轨）与批注篮。
  - **四区高定右键菜单与长图分享（`Ch16`）**：`16px` 大圆角留白菜单与每轮操作栏，关闭草稿箱时仍独立支持输入框**粘贴 / 清空 / 贴图**及可见短标（`#463`），剪贴板 Diff 支持前后缀裁剪与相同段折叠（`#494`、[PR #495](https://github.com/RMvdesi/obsidian-prism/pull/495), [PR #501](https://github.com/RMvdesi/obsidian-prism/pull/501), [PR #502](https://github.com/RMvdesi/obsidian-prism/pull/502), [PR #503](https://github.com/RMvdesi/obsidian-prism/pull/503), [PR #504](https://github.com/RMvdesi/obsidian-prism/pull/504)）。
  - **右侧预览台（`Ch2 Omni`）**：坚持原生优先让位与 `CSS.highlights` 零 DOM 改写高亮、回环 `206 Range` 流媒体预览及准确的 Markdown / Plan Artifact 路由（[PR #430](https://github.com/RMvdesi/obsidian-prism/pull/430)）。
  - **原生风静默上下文守卫（`Ch24`，正式转正，`#93`、`#141`）**：内嵌状态栏极简卡片（`75% / 80% / 85% / 90% / 关闭` 与「立即压缩」），严格隔离主会话与 `/btw` / 子代理并实时复核快照，零抢焦不扰草稿。
  - **提示词润色工坊（`Ch11` + `Ch23`）**：极简便利贴增强与词级 Diff / SSE 流式输出、强静默正交追问建议，以及 `opencode.ai` `x-opencode-session` 请求头自动补全（`#439`、[PR #440](https://github.com/RMvdesi/obsidian-prism/pull/440)）。

#### 壁纸转正（`Ch7`）、11 语种覆盖与 `Antigravity v2.33.0–v2.42.0` 全系兼容
- **动静态与实时场景壁纸转正（`Ch7`）**：
  - 统一本地及 Steam 静/动/网页壁纸（`Gallery | Optics | Scene`），支持浅色模式壁纸（`#321`）、即时槽位预览（`#391`）、右侧内置浏览器几何挖空与 Home 顶栏去硬边挡板（[PR #441](https://github.com/RMvdesi/obsidian-prism/pull/441)），搭配可选 `wallpaper-scene-engine` WGC 实时舞台扩展包。
- **全栈 11 语种覆盖**：
  - 新增**越南语（`vi`）**与**巴西葡萄牙语（`pt-BR`）**，并大幅扩充按需分包的**繁体中文（`zh-TW`，`#429`）**正体词库（含 `/` 斜杠弹层命令说明实时汉化、保留左侧命令名英文不变）。
- **零假死遥测、三级零误判模型路由与 `v2.42.0` 全量适配**：
  - 落地**三级零误判模型路由**（精准保护 `-tiered` 与单字后缀）、`routedModel` 与灰路由徽标（`⚡`）、**Home Studio 总计 / 计费切换**（`#422`）、`3.5s` 合并节流实时回写（`#438`）、`EBUSY` 读重试防覆盖历史统计（`#474`、[PR #477](https://github.com/RMvdesi/obsidian-prism/pull/477)）、未过期 `5h` 配额防回退覆盖（`#473`、[PR #476](https://github.com/RMvdesi/obsidian-prism/pull/476)）、切号 `quotaEpoch`/`quotaSince` 隔离（`#406`）、`6h` 周配额重置分窗修正（`#443`）、`telemetryVialMode` 持久化（[PR #449](https://github.com/RMvdesi/obsidian-prism/pull/449)）、大会话流式 `transcript.jsonl` 兜底（[PR #462](https://github.com/RMvdesi/obsidian-prism/pull/462)）与 **`2.41.3+` 60 秒手动配额刷新**。
  - 完整适配 **`Antigravity v2.33.0–v2.42.0`**：放行原生划词 `Quote` / `Side Question`（`Add to Chat`）回焦输入框（`#489`、[PR #490](https://github.com/RMvdesi/obsidian-prism/pull/490)）、项目分区穿透 `pointer-drag-shield` 与排除未归组/sidecar 计数（[PR #488](https://github.com/RMvdesi/obsidian-prism/pull/488)）、侧栏虚拟列表包裹层穿透、跨项目列表滑块起点防飞与浅色滑块胶囊透底修复（`#491`、[PR #503](https://github.com/RMvdesi/obsidian-prism/pull/503)）、全链路（含 JS 渲染器/CDP/归档/遥测及原生 C#/Swift `CdpClient`）拦截 `2.42.0` 特权子视图 scheme（`agy-mcp-app://` / `agy-browser-stream://` / `agy-favicon://`）并将 `N-2` `v2.35/v2.36` 旧别名降级至 `fallback`、补齐四端 bootstrap 令牌（`csrf` / `_workstationAccessToken` / `_cloudshellAccessToken` / `#t=`·`&t=`）脱敏与本地 `wcvBrowser.setThemeColor` 幕布底色同步（`#500`、[PR #501](https://github.com/RMvdesi/obsidian-prism/pull/501)、[PR #502](https://github.com/RMvdesi/obsidian-prism/pull/502)）、`2.41.1` `/btw` 选择器防误触（[PR #457](https://github.com/RMvdesi/obsidian-prism/pull/457)）、注入动画图标去重（[PR #479](https://github.com/RMvdesi/obsidian-prism/pull/479)）、历史会话双色调权限图标自愈（`#465`）及剪切/延迟粘贴安全护栏（[PR #472](https://github.com/RMvdesi/obsidian-prism/pull/472)、`#475` / [PR #478](https://github.com/RMvdesi/obsidian-prism/pull/478)）。
  - **桌宠持久化与手感优化（`Beta`）**：等级经验与互动图鉴跨重启落盘（`#485`、[PR #486](https://github.com/RMvdesi/obsidian-prism/pull/486)）、鼠标来回轻扫摸头手势（`#482`、[PR #484](https://github.com/RMvdesi/obsidian-prism/pull/484)）、摆件避让与手拖驻留 `inPropHold`（`#470`、[PR #471](https://github.com/RMvdesi/obsidian-prism/pull/471)）、挂载首帧防闪烁（[PR #469](https://github.com/RMvdesi/obsidian-prism/pull/469)）与空中抓取动作恢复（`#460`、[PR #459](https://github.com/RMvdesi/obsidian-prism/pull/459)）。

#### 运行时稳定性、有界内存硬保险丝与安全加固
- **Windows Watcher 零常驻按需唤醒与安全重启**：
  - 移除 `--watch` 开机自启常驻进程，全面重构为 `--once-archive` / `--once-relaunch` / `--once-relaunch-prompt` 三类按需一次性助手（附 24h 免打扰冷却与 `autoPromptCdpRelaunch` 开关），补齐 Windows 两段式进程过滤（`#453`、[PR #454](https://github.com/RMvdesi/obsidian-prism/pull/454)），并移除系统拒绝后的 Shell/Explorer 委派 fallback。
- **三级内存水位、`GOMEMLIMIT` 与离线会话归档实时互锁加固**：
  - 完善跨平台内存压力检测（在可用内存充足 `>= 2.5 GB` 时抑制 macOS `vm_pressure_level=2` 误报横幅，[PR #480](https://github.com/RMvdesi/obsidian-prism/pull/480)）与 `GOMEMLIMIT` 指导；**保留并加固离线会话归档**：在每个会话 `.db/.db-wal/.db-shm` 文件组移动前执行实时无缓存宿主进程存活复检，配合 `.archive.lock` 独占锁与中途失败原地原子回滚。
- **有界 I/O 内存硬保险丝与 Windows NTFS Junction 兼容（`#492`）**：
  - 在 `theme-pack-reader`、`dlc-integrity`、`builders-ch30` 与 `fs-safe` 全链路补齐文件数、累计字节、递归深度与 `.git`/`node_modules` 硬上限（在 `readFileSync` 前提前短路拦截），配合守护进程 `768 MB` / 测试运行器 `1536 MB` V8 堆封顶与双清单原子提交热愈熔断（`#448`、[PR #461](https://github.com/RMvdesi/obsidian-prism/pull/461)）；全面打通 `~/.gemini/{config,antigravity,antigravity-cli}` 受信 Windows NTFS Junction 读写兼容并归一化草稿跨路径写屏障键（`#492`、[PR #364](https://github.com/RMvdesi/obsidian-prism/pull/364)、[PR #504](https://github.com/RMvdesi/obsidian-prism/pull/504)）。
- **凭据安全隔离与发版工程加固**：
  - 收紧出网 LLM 凭据策略：默认（`allowInsecureHttp: false`）严格拦截非回环明文 `http://` 端点携带 API Key/Auth 头；仅在用户显式开启 `allowInsecureHttp: true` 时放行非 SSRF 的自定义明文 `http://` 局域网/中转端点（`#437`，`169.254.*`/云元数据等 SSRF 仍硬拦截），变更接口地址须重新输入密钥；在校验钉死的双栈 DNS 地址列表中启用 **Happy Eyeballs 并发回退（`autoSelectFamily`）**并补齐逐地址 SSRF 复验与按族异步 `ENOTFOUND`（[PR #499](https://github.com/RMvdesi/obsidian-prism/pull/499)），修复 IPv6 路由不通时 AI 翻译/增强直连超时；同步合入加固版 Linux `.tar.gz` 更新器（[PR #354](https://github.com/RMvdesi/obsidian-prism/pull/354)）、发版前置预检、确定性 `SHA256SUMS.txt`、匿名 DLC 发布校验与两阶段防抖 CI 调度（`#444`）。
- **扩展包下载进度、真封面与 macOS 软链热修（`v1.1.1`）**：
  - 统一拉齐 DLC 超时与取消链（前端 RPC `125s` 安装/导入、`30s` `dlc-state`，后端 `90s` ZIP 下载、`6s` 远程目录回退与 `AbortSignal.any` 组合超时），支持**热重注接管旧版 15s `__agPrismDockBridge`** 并补齐 `cD()` / `channel-teardowns` 对 `ThemeGallery`/`ThemeCovers`/`ThemeReadme` 的全量清理；主题、壁纸引擎与系统模块画廊全面改为原地非破坏式进度条轮询、按钮实时百分比反馈、安装后乐观态零闪回、`dlc-state` 失败可重试与错误上浮提示。
  - 主包直接内置双极 **Borealis 真 WebP 封面海报**（`assets/covers/borealis-{dark,light}.webp`），未安装/刚卸载亦 `0ms` 离线秒显真封面；彻底移除旧假窗口/蓝球 SVG 简笔画，修复**离屏 `isConnected === false` 同步缓存命中丢图**实现重绘零闪烁，新增受信任远程 `cover-cache` 兜底（`RIFF....WEBP`、`<= 2 MiB`、`8s` 超时）；并修复 **`tryReadVerifiedThemeDlc` 在 macOS `/var -> /private/var` 下的真实路径比对问题**与 `thought-and-settings.test.mjs` CI 回归断言。

---

### Acknowledgements / 社区致谢（Community Credits）

- Heartfelt thanks to every community contributor and feedback reporter who shaped **Obsidian Prism `v1.1.1`** (all merged PR authors carry Git commit `Author` / `Co-authored-by` attribution and permanent credits in [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md)):
  - **Code Contributors (PRs)**: **[@awlu9547](https://github.com/awlu9547)** ([PR #490](https://github.com/RMvdesi/obsidian-prism/pull/490)), **[@Su-1003](https://github.com/Su-1003)** ([PR #472](https://github.com/RMvdesi/obsidian-prism/pull/472), [PR #476](https://github.com/RMvdesi/obsidian-prism/pull/476), [PR #477](https://github.com/RMvdesi/obsidian-prism/pull/477), [PR #478](https://github.com/RMvdesi/obsidian-prism/pull/478), [PR #495](https://github.com/RMvdesi/obsidian-prism/pull/495), [PR #501](https://github.com/RMvdesi/obsidian-prism/pull/501), [PR #502](https://github.com/RMvdesi/obsidian-prism/pull/502), [PR #503](https://github.com/RMvdesi/obsidian-prism/pull/503), [PR #504](https://github.com/RMvdesi/obsidian-prism/pull/504)), **[@hanson828](https://github.com/hanson828)** ([PR #462](https://github.com/RMvdesi/obsidian-prism/pull/462)), **[@CNjpg-lgtm](https://github.com/CNjpg-lgtm)** ([PR #461](https://github.com/RMvdesi/obsidian-prism/pull/461)), **[@Fl4tsnark](https://github.com/Fl4tsnark)** ([PR #449](https://github.com/RMvdesi/obsidian-prism/pull/449)), **[@shyboy](https://github.com/shyboy)** ([PR #454](https://github.com/RMvdesi/obsidian-prism/pull/454)), **[@linmeng862-byte](https://github.com/linmeng862-byte)** ([PR #457](https://github.com/RMvdesi/obsidian-prism/pull/457), [PR #469](https://github.com/RMvdesi/obsidian-prism/pull/469)), **[@wcbspp](https://github.com/wcbspp)** ([PR #440](https://github.com/RMvdesi/obsidian-prism/pull/440), [PR #499](https://github.com/RMvdesi/obsidian-prism/pull/499)), **[@Lookatm3ovo](https://github.com/Lookatm3ovo)** ([PR #427](https://github.com/RMvdesi/obsidian-prism/pull/427), [PR #441](https://github.com/RMvdesi/obsidian-prism/pull/441), [PR #488](https://github.com/RMvdesi/obsidian-prism/pull/488)), **[@beihuNF](https://github.com/beihuNF)** ([PR #414](https://github.com/RMvdesi/obsidian-prism/pull/414), [PR #445](https://github.com/RMvdesi/obsidian-prism/pull/445), [PR #450](https://github.com/RMvdesi/obsidian-prism/pull/450), [PR #451](https://github.com/RMvdesi/obsidian-prism/pull/451), [PR #479](https://github.com/RMvdesi/obsidian-prism/pull/479), [PR #480](https://github.com/RMvdesi/obsidian-prism/pull/480)), **[@Gruu6y](https://github.com/Gruu6y)** ([PR #456](https://github.com/RMvdesi/obsidian-prism/pull/456), [PR #459](https://github.com/RMvdesi/obsidian-prism/pull/459), [PR #471](https://github.com/RMvdesi/obsidian-prism/pull/471), [PR #484](https://github.com/RMvdesi/obsidian-prism/pull/484), [PR #486](https://github.com/RMvdesi/obsidian-prism/pull/486)), **[@Riverstrive](https://github.com/Riverstrive)** ([PR #452](https://github.com/RMvdesi/obsidian-prism/pull/452)), **[@OyatsuSuki](https://github.com/OyatsuSuki)** ([PR #354](https://github.com/RMvdesi/obsidian-prism/pull/354)), **[@fishrc](https://github.com/fishrc)** ([PR #413](https://github.com/RMvdesi/obsidian-prism/pull/413)), **[@zjp007](https://github.com/zjp007)** ([PR #428](https://github.com/RMvdesi/obsidian-prism/pull/428)), **[@y10reo](https://github.com/y10reo)** ([PR #430](https://github.com/RMvdesi/obsidian-prism/pull/430)), and **[@keaihh0325](https://github.com/keaihh0325)** ([PR #420](https://github.com/RMvdesi/obsidian-prism/pull/420)).
  - **Issue Reports & Diagnostics**: **[@wyc-1368](https://github.com/wyc-1368)** (`#492`), **[@wysxxx](https://github.com/wysxxx)** (`#446`, `#491`), **[@XiaoYin320](https://github.com/XiaoYin320)** (`#482`, `#485`), **[@albertmaxwell91](https://github.com/albertmaxwell91)** (`#470`), **[@lris-xxx](https://github.com/lris-xxx)** (`#465`, `#473`), **[@Wenzi1911](https://github.com/Wenzi1911)** (`#464`), **[@peco331](https://github.com/peco331)** (`#463`), **[@laaaj6](https://github.com/laaaj6)** (`#448`), **[@EdmundDHu](https://github.com/EdmundDHu)** (`#443`), **[@simoncaoyhy2022](https://github.com/simoncaoyhy2022)** (`#438`), **[@lanayalouisforever](https://github.com/lanayalouisforever)** (`#437`), **[@Asaka-RUM](https://github.com/Asaka-RUM)** (`#431`, `#432`), **[@Christina-jpg](https://github.com/Christina-jpg)** (`#422`), **[@Apollyonin](https://github.com/Apollyonin)** (`#373`), and **[@hukun01](https://github.com/hukun01)** (`#406`).

---

## [1.1.0-beta.6] - 2026-12-17

> **Obsidian Prism `v1.1.0-beta.6` (Preview)** delivers **Hot-Heal Circuit Breaking & Atomic Dual-Manifest Sync (`#448`, [PR #461](https://github.com/RMvdesi/obsidian-prism/pull/461))**, **Hardened Windows One-Shot Archive & Safe Relaunch Reliability (`#453`, [PR #454](https://github.com/RMvdesi/obsidian-prism/pull/454))**, **Opt-In Plaintext HTTP LAN Model Endpoints (`#437`) & Account-Switch Quota Scope Isolation (`#406`)**, **`telemetryVialMode` Persistence & Telemetry Passive Reset Polish ([PR #449](https://github.com/RMvdesi/obsidian-prism/pull/449))**, **Prism Dock & Host Compatibility Fixes ([PR #450](https://github.com/RMvdesi/obsidian-prism/pull/450), [PR #451](https://github.com/RMvdesi/obsidian-prism/pull/451), [PR #452](https://github.com/RMvdesi/obsidian-prism/pull/452), [PR #456](https://github.com/RMvdesi/obsidian-prism/pull/456), [PR #457](https://github.com/RMvdesi/obsidian-prism/pull/457), [PR #459](https://github.com/RMvdesi/obsidian-prism/pull/459), `#455`, `#460`)**, **Standalone Context-Menu Composer Paste/Clear & Visible Quick-Action Labels (`#463`)**, **`0·10Ne` / `0·18Ar` Orchestrator Badges (`#464`)**, **Duotone Permission Icon Auto-Heal (`#465`)**, and **Core Bundle Slimming, Sharded Compile-Cache Recovery & Contributor Credits**.
>
> **Obsidian Prism `v1.1.0-beta.6`（预览版）**带来：**热自愈版本失配熔断与双目录独立清单原子同步（`#448`、[PR #461](https://github.com/RMvdesi/obsidian-prism/pull/461)）**、**Windows 归档两段式过滤与嵌套进程组下一次性归档/安全重启可靠性提升（`#453`、[PR #454](https://github.com/RMvdesi/obsidian-prism/pull/454)）**、**显式允许局域网明文 HTTP 与 80 端口模型直连（`#437`）及切号配额作用域严格隔离（`#406`）**、**`telemetryVialMode` 跨端口持久化与被动配额重置圆点对齐（[PR #449](https://github.com/RMvdesi/obsidian-prism/pull/449)）**、**Prism Dock / 分区 / 滚动条 / `2.41.1` `/btw` / 桌宠多项兼容性修复（[PR #450](https://github.com/RMvdesi/obsidian-prism/pull/450)、[PR #451](https://github.com/RMvdesi/obsidian-prism/pull/451)、[PR #452](https://github.com/RMvdesi/obsidian-prism/pull/452)、[PR #456](https://github.com/RMvdesi/obsidian-prism/pull/456)、[PR #457](https://github.com/RMvdesi/obsidian-prism/pull/457)、[PR #459](https://github.com/RMvdesi/obsidian-prism/pull/459)、`#455`、`#460`）**、**关闭草稿箱时输入框右键粘贴/清空/贴图与快捷轨可见短标（`#463`）**、**编排器 `0·10Ne` / `0·18Ar` 统一徽章（`#464`）**、**切入历史会话双色调权限图标自动恢复（`#465`）**，以及 **`Ch1` 瘦身、分片编译缓存恢复与社区贡献者名录补录**。
>
> *3D Periodic Table Console attribution: optional `periodic-keyboard-3d` DLC assets build upon [RMvdesi/prism-periodic-console](https://github.com/RMvdesi/prism-periodic-console) under GPL-3.0.*

### Upgrade & Installation Notes / 升级与安装温馨提示

- **Beta Upgrade Safety**: Upgrading from `v1.0.9` or `v1.1.0-beta.1–beta.5` preserves `config.json`, `custom.css`, `wallpapers/`, `project-partitions.json`, `composer-drafts`, DLC packs, and telemetry ledgers losslessly. Modules still under active iteration (`Interaction & Workflow Suite`, `Context Guard`, and `Mascot`) carry **`Beta`** badges in Prism Dock.
  - **Beta 升级保护**：从 `v1.0.9` 或 `v1.1.0-beta.1–beta.5` 覆盖升级时，配置、样式、壁纸、分区、草稿、DLC 与遥测账本 100% 无损保留；三大持续打磨模块均已标识 **`Beta`**。
- **Git Source / CLI**: Run `git pull --ff-only` (or **Prism Dock → System → Sync**) and restart Antigravity once, or deploy binary-free via `npm run install:plugin` (Node.js >= 22).
  - **Git 源码 / CLI 安装**：执行 `git pull --ff-only`（或在 **Prism Dock → 系统 → 同步**）后重启一次 Antigravity，或使用 `npm run install:plugin` 免二进制部署（需 Node.js >= 22）。

---

### English Summary

#### Stability, Sync Integrity, Archive Reliability & Security Isolation
- **Hot-Heal Circuit Breaking & Dual-Manifest Atomic Commit (`#448`, [PR #461](https://github.com/RMvdesi/obsidian-prism/pull/461))**:
  - Deferred `install-manifest.json` alongside `plugin.json` and `package.json` during atomic upgrades so partial sync never bumps versions prematurely, and added a repeated version-mismatch circuit breaker in session healing (`>3` retries stop reinjection until repaired or navigated).
- **Windows Archive Filtering & Nested Process Group Reliability (`#453`, [PR #454](https://github.com/RMvdesi/obsidian-prism/pull/454))**:
  - Applied two-stage Windows process filtering in archive rescue loops (eliminating verbose `/V` stalls and preserving loop throttling) and improved one-shot archive and safe-relaunch reliability under nested Windows process groups with strict parent verification.
- **LAN HTTP Opt-In (`#437`) & Account-Switch Quota Isolation (`#406`)**:
  - Allowed explicit opt-in plaintext HTTP endpoints on private IPv4 LAN hosts—including port `80` and non-privileged ports—with automatic proxy bypass for local/LAN LLM models while keeping public/remote endpoints strictly HTTPS.
  - Isolated quota caches by `quotaEpoch` and `quotaSince` across account switches so stale snapshots from a previous account or degraded local-API-key checks never overwrite the active account, and clarified passive-mode & telemetry disclaimers in documentation.

#### Host Compatibility, Prism Dock & Interaction Fixes
- **`telemetryVialMode` Persistence & Dock Polish ([PR #449](https://github.com/RMvdesi/obsidian-prism/pull/449), [PR #450](https://github.com/RMvdesi/obsidian-prism/pull/450), [PR #451](https://github.com/RMvdesi/obsidian-prism/pull/451))**:
  - Persisted `telemetryVialMode` (`vial` / `bar`) cleanly across restarts and ports in `config.json`, added `telemetryPassiveQuotaOnly: false` to Dock default tables so its reset indicator activates accurately, scaled Dock reset indicators proportionally via `em`, and guarded theme-switch transitions against dismissing Prism Dock.
- **Project Partitions, Overlay Scrollbar, `/btw` & Mascot Fixes ([PR #452](https://github.com/RMvdesi/obsidian-prism/pull/452), [PR #456](https://github.com/RMvdesi/obsidian-prism/pull/456), [PR #457](https://github.com/RMvdesi/obsidian-prism/pull/457), [PR #459](https://github.com/RMvdesi/obsidian-prism/pull/459), `#455`, `#460`)**:
  - Prioritized `projectId` matching cleanly in `Ch17` project partitions ([PR #452](https://github.com/RMvdesi/obsidian-prism/pull/452)).
  - Allowed smooth dragging on the floating overlay scrollbar even while the reading position lock is active (`#455`, [PR #456](https://github.com/RMvdesi/obsidian-prism/pull/456)).
  - Excluded `[data-testid="model-selector-trigger"]` from the `Antigravity 2.41.1` `/btw` side-question button fallback selector to prevent false clicks ([PR #457](https://github.com/RMvdesi/obsidian-prism/pull/457)).
  - Restored mascot mid-air grab motion recovery and reclaimed unfocused starlight canvas overhead (`#460`, [PR #459](https://github.com/RMvdesi/obsidian-prism/pull/459)).
- **Independent Context-Menu Composer Actions, Unified Orchestrator Badges & Permission Icon Auto-Heal (`#463`, `#464`, `#465`)**:
  - Made Lexical and `<textarea>` right-click **Paste**, **Clear**, and clipboard **Image Paste** work independently even when `composerDrafts` is disabled, and exposed compact visible labels on quick-action rail buttons across all 11 locales (`#463`).
  - Unified compact orchestrator badges to `0·10Ne` and `0·18Ar` across the 2D picker, stub, and host bridge (`#464`).
  - Automatically healed duotone permission icons when switching into historical conversations or after React icon unmounts (`#465`).

#### Core Slimming, Sharded Cache Recovery & Contributors
- Reduced `Ch1` core payload overhead, restored per-shard `bundle-cache` write confirmation (`markChannelWritten`) with cache integrity checks, and backfilled historical and new contributors in [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md).

---

### 中文更新摘要

#### 稳定性、同步一致性、归档可靠性与安全隔离
- **热自愈版本失配熔断与双目录独立清单原子提交（`#448`、[PR #461](https://github.com/RMvdesi/obsidian-prism/pull/461)）**：
  - 在原子升级排序中将 `install-manifest.json` 与 `plugin.json`、`package.json` 一并延后提交，防止半途同步提前改写版本号；并在会话自愈中加入版本失配熔断（连续失配 3 次即停用重注入，直到修复或切换页面后恢复）。
- **Windows 归档两段式过滤与嵌套进程组可靠性提升（`#453`、[PR #454](https://github.com/RMvdesi/obsidian-prism/pull/454)）**：
  - 为 Windows 归档守护循环接入两段式进程过滤（消除全量 `/V` 超时卡顿并保持循环节流），同时提升嵌套 Windows 进程组下一次性归档与安全重启的可靠性，并补充严格的父进程与作业校验。
- **局域网 HTTP 显式放行（`#437`）与切号配额严格隔离（`#406`）**：
  - 在用户显式开启明文 HTTP 后，支持私有 IPv4 局域网端点（含 `80` 端口及非特权端口）直连并自动绕过系统代理，公网地址仍保持严格 HTTPS 约束。
  - 按 `quotaEpoch` 与 `quotaSince` 对切号时的配额缓存做严格隔离，杜绝旧账号延迟回包或本地 API Key 降级检测污染当前账号视图，并在说明文档中澄清被动模式与账号隔离边界。

#### 宿主兼容性、Prism Dock 与交互体验修复
- **`telemetryVialMode` 持久化与 Prism Dock 细节打磨（[PR #449](https://github.com/RMvdesi/obsidian-prism/pull/449)、[PR #450](https://github.com/RMvdesi/obsidian-prism/pull/450)、[PR #451](https://github.com/RMvdesi/obsidian-prism/pull/451)）**：
  - 补全底栏上下文遥测显示模式（试管 / 细条）的 `config.json` 跨端口/跨重启持久化，并在 Dock 默认表中补入 `telemetryPassiveQuotaOnly: false` 使恢复默认小圆点正常点亮；修复标题缩放时重置按钮尺寸随 `em` 等比同步，以及切主题过渡期间误关闭 Dock 的问题。
- **项目分区、悬浮滚动条、`/btw` 防误中与桌宠恢复（[PR #452](https://github.com/RMvdesi/obsidian-prism/pull/452)、[PR #456](https://github.com/RMvdesi/obsidian-prism/pull/456)、[PR #457](https://github.com/RMvdesi/obsidian-prism/pull/457)、[PR #459](https://github.com/RMvdesi/obsidian-prism/pull/459)、`#455`、`#460`）**：
  - 优化 `Ch17` 项目分区按 `projectId` 优先匹配的准确性（[PR #452](https://github.com/RMvdesi/obsidian-prism/pull/452)）。
  - 修复开启阅读位置锁定后拖动悬浮滚动条被意外弹回的问题（`#455`、[PR #456](https://github.com/RMvdesi/obsidian-prism/pull/456)）。
  - 从 `Antigravity 2.41.1` `/btw` 按钮兜底选择器中排除 `[data-testid="model-selector-trigger"]`，避免误触模型选择器（[PR #457](https://github.com/RMvdesi/obsidian-prism/pull/457)）。
  - 修复桌宠空中抓取后的动作恢复，并在窗口失焦时及时回收星屑画布占用的绘制资源（`#460`、[PR #459](https://github.com/RMvdesi/obsidian-prism/pull/459)）。
- **草稿箱关闭时右键独立粘贴清空、统一编排器徽章与权限图标自愈（`#463`、`#464`、`#465`）**：
  - 关闭 `composerDrafts` 时，右键菜单依然独立支持 Lexical 与标准输入框的**粘贴**、**清空**及剪贴板**图片粘贴**，并为 11 语快操作按钮增加紧凑可见短标（`#463`）。
  - 统一 2D 周期表、懒加载 stub 与宿主桥中的编排器精简徽章为 `0·10Ne` 与 `0·18Ar`（`#464`）。
  - 修复切换进入历史会话或宿主重绘后双色调权限图标退回原生样式的问题（`#465`）。

#### 核心包瘦身、分片编译缓存恢复与贡献者名录
- 进一步精简 `Ch1` 首屏注入体积，恢复按分片逐项确认写入的 `bundle-cache`（`markChannelWritten`）并补全异常回滚测试，同时在 [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md) 中系统补录历史及本批新增社区贡献者。

---

### Acknowledgements / 社区致谢（Community Credits）

- Heartfelt thanks to every community contributor and feedback reporter advancing **Obsidian Prism `v1.1.0-beta.6`** (merged PRs carry `Co-authored-by` attribution and permanent credits in [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md)):
  - **Code Contributors (PRs)**: **[@CNjpg-lgtm](https://github.com/CNjpg-lgtm)** ([PR #461](https://github.com/RMvdesi/obsidian-prism/pull/461)), **[@Fl4tsnark](https://github.com/Fl4tsnark)** ([PR #449](https://github.com/RMvdesi/obsidian-prism/pull/449)), **[@beihuNF](https://github.com/beihuNF)** ([PR #450](https://github.com/RMvdesi/obsidian-prism/pull/450), [PR #451](https://github.com/RMvdesi/obsidian-prism/pull/451)), **[@Riverstrive](https://github.com/Riverstrive)** ([PR #452](https://github.com/RMvdesi/obsidian-prism/pull/452)), **[@shyboy](https://github.com/shyboy)** ([PR #454](https://github.com/RMvdesi/obsidian-prism/pull/454)), **[@Gruu6y](https://github.com/Gruu6y)** ([PR #456](https://github.com/RMvdesi/obsidian-prism/pull/456), [PR #459](https://github.com/RMvdesi/obsidian-prism/pull/459)), and **[@linmeng862-byte](https://github.com/linmeng862-byte)** ([PR #457](https://github.com/RMvdesi/obsidian-prism/pull/457)).
  - **Issue Reports & Community Feedback**: **[@lris-xxx](https://github.com/lris-xxx)** (`#465`), **[@Wenzi1911](https://github.com/Wenzi1911)** (`#464`), **[@peco331](https://github.com/peco331)** (`#463`), **[@laaaj6](https://github.com/laaaj6)** (`#448`), **[@lanayalouisforever](https://github.com/lanayalouisforever)** (`#437`), and **[@hukun01](https://github.com/hukun01)** (`#406`).

## [1.1.0-beta.5] - 2026-12-15

> **Obsidian Prism `v1.1.0-beta.5` (Preview)** delivers **Redesigned Native-Feel Silent Context Guard & `Antigravity 2.40.1` Compatibility (`Beta`, `#93`, `#141`)**, **Wallpaper Studio Docked-Browser Cutout Anti-Flicker & Clear Home Top Bar ([PR #441](https://github.com/RMvdesi/obsidian-prism/pull/441))**, and **Target Fixes for `2.40.1` Sidebar Automation Badge Hover Readability (`#446`), `"Instructions and tools"` Localization, `6h` Weekly Quota Reset Classification (`#443`), Prism Dock Card Badge Wrapping ([PR #445](https://github.com/RMvdesi/obsidian-prism/pull/445)), and Two-Stage Serial CI Test Scheduling (`#444`)**.
>
> **Obsidian Prism `v1.1.0-beta.5`（预览版）**带来：**原生风格静默上下文守卫重塑与 `Antigravity 2.40.1` 适配（`Beta`，`#93`、`#141`）**、**壁纸工坊右侧内置浏览器几何挖空防闪烁与 Home 首页顶栏通透去硬边毛玻璃挡板（[PR #441](https://github.com/RMvdesi/obsidian-prism/pull/441)）**，以及 **`2.40.1` 侧栏自动化角标悬停防透底（`#446`）与上下文明细词条、周配额重置 `6h` 分窗修正（`#443`）、Prism Dock 卡片徽章自动换行（[PR #445](https://github.com/RMvdesi/obsidian-prism/pull/445)）与两阶段防抖 CI 测试调度（`#444`）**。
>
> *3D Periodic Table Console attribution: optional `periodic-keyboard-3d` DLC assets build upon [RMvdesi/prism-periodic-console](https://github.com/RMvdesi/prism-periodic-console) under GPL-3.0.*

### Upgrade & Installation Notes / 升级与安装温馨提示

- **Beta Upgrade Safety**: Upgrading from `v1.0.9` or `v1.1.0-beta.1/2/3/4` preserves `config.json`, `custom.css`, `wallpapers/`, `project-partitions.json`, `composer-drafts`, DLC packs, and telemetry ledgers losslessly. Modules still under active iteration (`Interaction & Workflow Suite`, `Context Guard`, and `Mascot`) carry **`Beta`** badges in Prism Dock.
  - **Beta 升级保护**：从 `v1.0.9` 或 `v1.1.0-beta.1/2/3/4` 覆盖升级时，配置、样式、壁纸、分区、草稿、DLC 与遥测账本 100% 无损保留；三大持续打磨模块均已标识 **`Beta`**。
- **Git Source / CLI**: Run `git pull --ff-only` (or **Prism Dock → System → Sync**) and restart Antigravity once, or deploy binary-free via `npm run install:plugin` (Node.js >= 22).
  - **Git 源码 / CLI 安装**：执行 `git pull --ff-only`（或在 **Prism Dock → 系统 → 同步**）后重启一次 Antigravity，或使用 `npm run install:plugin` 免二进制部署（需 Node.js >= 22）。

---

### English Summary

#### Silent Context Guard Redesign & Antigravity 2.40.1 Compatibility
- **Redesigned Native-Feel Silent Context Guard (`Beta`, `#93`, `#141`)**:
  - Rebuilt Context Guard into a compact, monochrome native-style card inside the status bar (`75% / 80% / 85% / 90% / Off` thresholds plus a one-click **Compact now** action) that executes `/compact` silently in the background without stealing focus, altering unsent drafts, or showing intrusive overlays.
  - Added strict per-session isolation (separating main conversations from `/btw` side-panel tabs and subagent tabs while keeping the maximized floating main composer supported), live pre-send snapshot re-verification, offline/history fallback filtering, native compaction detection to prevent duplicate triggers, background subagent queue awareness, `Antigravity 2.40.1` model-selection compatibility, and full 11-locale status hints.

#### Wallpaper Studio Cutout, Clear Home Top Bar & 2.40.1 Fixes
- **Wallpaper Docked-Browser Cutout & Clear Home Top Bar ([PR #441](https://github.com/RMvdesi/obsidian-prism/pull/441))**:
  - Preserves live wallpaper visibility outside docked side-panel browsers via clean geometric cutouts while keeping non-browser panes transparent and debouncing Mica split-drag image pre-decoding (`200ms`).
  - Removed the hard-edged frosted top-bar slab on the Home screen across dark, light, Mica, and Eco modes so custom wallpapers blend cleanly edge-to-edge while keeping active chat top bars untouched.
- **2.40.1 UI Readability, Telemetry Quota & Dock Polish (`#446`, `#443`, [PR #445](https://github.com/RMvdesi/obsidian-prism/pull/445), `#444`)**:
  - Added an opaque hover mask behind `Antigravity 2.40.1` sidebar automation badge icons (`#446`) and localized the new `"Instructions and tools"` context breakdown entry across supported locales.
  - Corrected weekly vs. 5-hour quota window classification in `GetUserStatus` by lowering the reset-horizon boundary from `>12h` to `>6h` (`#443`).
  - Wrapped long stacked status badges inside Prism Dock cards to prevent horizontal clipping ([PR #445](https://github.com/RMvdesi/obsidian-prism/pull/445)).
  - Split timing-sensitive and heavy test suites into a serial Stage 2 pass in the CI runner to eliminate multi-core contention flakes (`#444`).

---

### 中文更新摘要

#### 原生风静默上下文守卫重塑与 Antigravity 2.40.1 适配
- **静默上下文守卫全面重塑（`Beta`，`#93`、`#141`）**：
  - 将上下文守卫精简重塑为内嵌状态栏的极简原生风格卡片（提供 `75% / 80% / 85% / 90% / 关闭` 阈值与「立即压缩」按钮），在后台静默发起 `/compact`，零焦点抢占、零覆盖未发送草稿、零多余浮层打扰。
  - 新增严格单会话隔离（精准区分主会话与标签页 `/btw` / 子代理侧栏，同时完整支持最大化浮动主输入框）、发包前实时重采快照复核、离线/历史缓存过滤、宿主原生自压防重入识别、子代理后台排队感知、`Antigravity 2.40.1` 模型选择兼容以及 11 语状态说明对齐。

#### 壁纸工坊挖空防闪烁、Home 顶栏通透化与 2.40.1 专项修复
- **右侧内置浏览器几何挖空与 Home 首页顶栏通透化（[PR #441](https://github.com/RMvdesi/obsidian-prism/pull/441)）**：
  - 为右侧停靠的内置浏览器区域自动生成几何挖空蒙版，避免切换或隐藏浏览器时壁纸闪烁丢失，同时清理中间遮挡层并为 Mica 拖拽缩放加入 `200ms` 防抖预解码。
  - 移除 Home 首页顶栏在深色、浅色、Mica 与节能四态下的硬边毛玻璃挡板，让壁纸完整通透铺满顶部区域，同时保持会话页顶栏效果不变。
- **`2.40.1` 界面细节、周配额分窗与 Dock / CI 稳定性修复（`#446`、`#443`、[PR #445](https://github.com/RMvdesi/obsidian-prism/pull/445)、`#444`）**：
  - 修复 `Antigravity 2.40.1` 侧栏自动化角标悬停时的背景透底问题（`#446`），并补齐新增的 `"Instructions and tools"` 上下文明细词条多语汉化。
  - 将 `GetUserStatus` 配额重置时间的周配额判定阈值由 `>12h` 修正为 `>6h`（`#443`），解决周重置窗口偏短时被误归类的问题。
  - 修复 Prism Dock 卡片内较长状态徽章不换行导致的横向溢出裁切（[PR #445](https://github.com/RMvdesi/obsidian-prism/pull/445)）。
  - 将 CI 测试运行器拆分为「Stage 1 并发快测 + Stage 2 串行重测」两阶段调度，消除多核争抢引发的定时测试抖动（`#444`）。

---

### Acknowledgements / 社区致谢（Community Credits）

- Heartfelt thanks to every community contributor and feedback reporter advancing **Obsidian Prism `v1.1.0-beta.5`** (merged PRs carry `Co-authored-by` attribution and permanent credits in [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md)):
  - **Code Contributors (PRs)**: **[@Lookatm3ovo](https://github.com/Lookatm3ovo)** ([PR #441](https://github.com/RMvdesi/obsidian-prism/pull/441)), and **[@beihuNF](https://github.com/beihuNF)** ([PR #445](https://github.com/RMvdesi/obsidian-prism/pull/445)).
  - **Issue Reports & Community Feedback**: **[@wysxxx](https://github.com/wysxxx)** (`#446`), **[@EdmundDHu](https://github.com/EdmundDHu)** (`#443`), and **[@Gruu6y](https://github.com/Gruu6y)** (`#444`).

## [1.1.0-beta.4] - 2026-12-14

> **Obsidian Prism `v1.1.0-beta.4` (Preview)** delivers **Complete Windows `watcher.exe` De-Residency & On-Demand Zero-Resident Windows Helper Architecture (`0` background watcher process, one-shot independent archive/relaunch execution, and 24h-cooled bare-host relaunch prompt)**, **Coalesced Live Usage Telemetry Writeback & Home Studio Total/Billable Toggle (`#438`, `#422`)**, **Complete `zh-TW` Localization Packs, Live Slash Popup Fix & `Extra High` Descender Fix (`#429`)**, **`updateChannel` Beta Self-Update Propagation, Accurate Manual-Update Notice & Hardened Linux `.tar.gz` Updater (`PR #354`)**, and **OpenCode Session Header Forwarding (`#439`, `PR #440`)**.
>
> **Obsidian Prism `v1.1.0-beta.4`（预览版）**带来：**Windows `watcher.exe` 彻底去常驻化与按需零常驻辅助进程架构（日常后台 0 常驻进程、一次性独立归档/重启执行与含 24h 防打扰冷却的裸启宿主按需弹窗引导）**、**实时用量遥测防污染聚合回写与 Home Studio 总计/计费切换开关（`#438`、`#422`）**、**完整繁体中文 `zh-TW` 词库与全链路地道正体术语清洗、实机 `/` 斜杠弹层汉化修复及 `Extra High` 字体下伸笔画防裁切（`#429`）**、**`updateChannel` Beta 检查通道透传、更新状态准确提示与加固版 Linux `.tar.gz` 自更新器（`PR #354`）**，以及 **OpenCode 会话请求头透传（`#439`、`PR #440`）**。
>
> *3D Periodic Table Console attribution: optional `periodic-keyboard-3d` DLC assets build upon [RMvdesi/prism-periodic-console](https://github.com/RMvdesi/prism-periodic-console) under GPL-3.0.*

### Upgrade & Installation Notes / 升级与安装温馨提示

- **Beta Upgrade Safety**: Upgrading from `v1.0.9` or `v1.1.0-beta.1/2/3` preserves `config.json`, `custom.css`, `wallpapers/`, `project-partitions.json`, `composer-drafts`, DLC packs, and telemetry ledgers losslessly. Modules still under active iteration (`Interaction & Workflow Suite`, `Context Guard`, and `Mascot`) carry **`Beta`** badges in Prism Dock.
  - **Beta 升级保护**：从 `v1.0.9` 或 `v1.1.0-beta.1/2/3` 覆盖升级时，配置、样式、壁纸、分区、草稿、DLC 与遥测账本 100% 无损保留；三大持续打磨模块均已标识 **`Beta`**。
- **Git Source / CLI**: Run `git pull --ff-only` (or **Prism Dock → System → Sync**) and restart Antigravity once, or deploy binary-free via `npm run install:plugin` (Node.js >= 22).
  - **Git 源码 / CLI 安装**：执行 `git pull --ff-only`（或在 **Prism Dock → 系统 → 同步**）后重启一次 Antigravity，或使用 `npm run install:plugin` 免二进制部署（需 Node.js >= 22）。

---

### English Summary

#### On-Demand Zero-Resident Windows Helper & Linux/Host Updates
- **Zero-Residency Windows Watcher (`obsidian-prism-watcher.exe`)**:
  - Eliminated the Windows Login Startup shortcut (`Startup\Obsidian-Prism.lnk`) and persistent background `--watch` daemon; Windows installation now leaves **`0` running watcher processes** and operates strictly on demand.
  - Replaced resident polling with three independent one-shot helpers launched only when triggered by archive/restart or bare-host CDP detection: `--once-archive` (with a `210s` timeout guard and `180s` archive execution window), `--once-relaunch`, and `--once-relaunch-prompt` (preserving bare-launch Antigravity detection when debugging is disabled).
  - Enforced bidirectional safety preflight checks before execution, automatic exit upon task completion, `watch.log` diagnostics across `--once-*` runs, a 24-hour decline cooldown plus Prism Dock System toggle (`autoPromptCdpRelaunch`) with trilingual plain-language prompts, and safe refusal in `relaunch-helper.cjs` (`WATCHER_REQUIRED_WIN32_SIDECAR`) when a usable Windows helper is unavailable.
- **Hardened Linux `.tar.gz` Silent Self-Updater & `updateChannel` Propagation ([PR #354](https://github.com/RMvdesi/obsidian-prism/pull/354))**:
  - Integrated the Linux portable `.tar.gz` updater (`src/daemon/linux-release-updater.mjs`) with SHA-256 verification before extraction, strict `typeFlag` symlink/hardlink/special-entry rejection, scoped PAX `x` `path=` parsing, `ELECTRON_RUN_AS_NODE=1` support, and `--target <rootDir>` pass-through to `tools/install-plugin.cjs --install`.
  - Forwarded `updateChannel` (`stable` / `beta`) cleanly across Prism Dock update checks, sidecar IPC, and GitHub release queries; prevented false "Update applied" toasts when `manualRequired` is set; and mapped SHA-256 checksum / archive safety error codes cleanly in Prism Dock human-readable errors.

#### Telemetry Rollup Reliability, `zh-TW` Localization & OpenCode Support
- **Live Usage Telemetry Coalescing & Home Studio Total/Billable Filter (`#438`, `#422`)**:
  - Wired `MetricsStore` live `session()` / delegated subagent `onSource()` usage callbacks into `telemetry-cache` with 3.5s coalesced writeback, monotonic non-decreasing deltas, remote isolation, immediate flush on hero return / step delta / exit, and self-healing against legacy `{calls:1, total:0}` stub poisoning.
  - Added a **Total / Billable** rollup toggle in Home Studio (with native cache-exclusion hover tooltips, synchronized billable reading-equivalent copy, full `Favorite model` label fit, and local-date telemetry test stabilization).
- **Complete `zh-TW` Localization, Live Slash Popup Fix & `Extra High` Descender Fix (`#429`)**:
  - Expanded `hostI18n` and `swarmI18n` Traditional Chinese (`zh-TW`) phrase and pattern coverage alongside native Taiwanese UI terminology cleanup across Dock, context menu, and effort pickers (`#429`); fixed live `/` slash-command popup description translation while keeping command tokens untranslated; and fixed `Extra High` model-trigger descender clipping across main and sidebar triggers.
- **OpenCode Session Header Forwarding (`#439`, [PR #440](https://github.com/RMvdesi/obsidian-prism/pull/440))**:
  - Automatically injects a process-scoped `x-opencode-session` header strictly for `opencode.ai` / `*.opencode.ai` hostnames when absent, resolving `/zen/go/v1` `400 MissingSessionID` errors.

---

### 中文更新摘要

#### Windows 按需零常驻辅助进程架构与 Linux / 宿主自更新加固
- **Windows `obsidian-prism-watcher.exe` 零常驻重构**：
  - 彻底移除开机自启快捷方式（`Startup\Obsidian-Prism.lnk`）与 `--watch` 常驻进程，Windows 安装完成后保持 **0 个常驻 Watcher 进程**，仅在必要时按需拉起。
  - 将原常驻轮询重构为三大独立一次性助手：`--once-archive`、`--once-relaunch` 与 `--once-relaunch-prompt`（保留裸启 Antigravity 无调试端口时的弹窗重启引导），仅在归档重启或裸启端口引导时按需独立拉起、完事自动退出。
  - 内置 `210s` 超时保护（`180s` 归档执行窗口）、双向安全预检与 `--once-*` 全程 `watch.log` 诊断日志，并配备三语大白话弹窗文案、点击「否」后 `24` 小时同版本免打扰冷却与 Prism Dock 系统页独立开关；当 Windows 缺少可用辅助程序时，`relaunch-helper.cjs` 会安全拒绝非受控重启（`WATCHER_REQUIRED_WIN32_SIDECAR`）。
- **Linux `.tar.gz` 静默自更新器与 `updateChannel` 透传（[PR #354](https://github.com/RMvdesi/obsidian-prism/pull/354)）**：
  - 合入 Linux 便携版自更新器（`src/daemon/linux-release-updater.mjs`），在解压前强制校验 SHA-256，严格拒收符号链接/硬链接/特殊 `typeFlag` 与越界 PAX `x` `path=`，兼容 `ELECTRON_RUN_AS_NODE=1` 并向 `install-plugin.cjs --install` 准确传递 `--target <rootDir>`。
  - 修复 Prism Dock 更新检查与守护进程 IPC 中的 `updateChannel`（`stable` / `beta`）通道透传，修正需手动更新平台误报“更新已应用”的问题，并为更新校验/归档安全错误码补齐 11 语人话提示。

#### 实时用量遥测聚合、繁体中文 `zh-TW` 词库与 OpenCode 适配
- **实时用量回写防污染与 Home Studio 总计/计费切换（`#438`、`#422`）**：
  - 打通 `MetricsStore` 会话与子代理实时用量回写至 `telemetry-cache`（3.5s 合并节流、单调递增保护、远端隔离、返回首页/步进/退出即时落盘），自愈 `{calls:1, total:0}` 占位污染，并在 Home Studio 新增 **总计 / 计费（Total / Billable）** 统计切换（附缓存排除悬停说明、计费态底部趣味换算句联动及最常用模型卡片完整展示 `Gemini 4 Neon (XHigh)`）；同步修复遥测同步单测的本地跨日时区边界问题。
- **完整繁体中文 `zh-TW` 词库清洗、实机 `/` 斜杠弹层与 `Extra High` 下伸笔画修复（`#429`）**：
  - 扩充 `Ch4 hostI18n` 与 `Ch4.5 swarmI18n` 繁体中文（`zh-TW`）覆盖并统一清洗 Dock、右键菜单及周期表中的地道正体术语（`#429`）；打通输入框 `/` 斜杠弹层命令说明实时汉化（严守左侧命令标识保持英文），并同步修复主/侧栏模型触发器 `Extra High` 下伸笔画裁切。
- **OpenCode 会话头透传（`#439`、[PR #440](https://github.com/RMvdesi/obsidian-prism/pull/440)）**：
  - 仅针对 `opencode.ai` / `*.opencode.ai` 主机名在缺失时自动注入进程级 `x-opencode-session` 请求头，解决 `/zen/go/v1` `400 MissingSessionID` 报错。

---

### Acknowledgements / 社区致谢（Community Credits）

- Heartfelt thanks to every community contributor and feedback reporter advancing **Obsidian Prism `v1.1.0-beta.4`** (merged PRs carry `Co-authored-by` attribution and permanent credits in [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md)):
  - **Code Contributors (PRs)**: **[@wcbspp](https://github.com/wcbspp)** ([PR #440](https://github.com/RMvdesi/obsidian-prism/pull/440) · `#439`), and **[@OyatsuSuki](https://github.com/OyatsuSuki)** ([PR #354](https://github.com/RMvdesi/obsidian-prism/pull/354)).
  - **Bug & Localization Feedback**: **[@simoncaoyhy2022](https://github.com/simoncaoyhy2022)** (`#438`), **[@Christina-jpg](https://github.com/Christina-jpg)** (`#422`), and **[@CNjpg-lgtm](https://github.com/CNjpg-lgtm)** (`#429`).

## [1.1.0-beta.3] - 2026-12-14

> **Obsidian Prism `v1.1.0-beta.3` (Preview)** delivers the **Wallpaper Studio Guided Setup & Search/Filter/Playback Overhaul (`WP-UX1/2`, `#391`, `#321`)**, **Prism Dock v3 Swiss Optical Controls & FLIP Thumb Flight (`W4`, `T2-E`, `#373`, `#402`)**, **Configurable Passive Quota Mode (`telemetryPassiveQuotaOnly`) & Cross-Platform Watcher Single-Sovereignty Lock (`#433`)**, **Zero-Degradation Bundle & 240–300Hz Performance Improvements**, **Quota Pool Normalization**, **Ch27 Inline Media Native-Card Deduplication & Lightbox Delegation**, **Community PRs (`PR #427`, `PR #428`, `PR #430`, `PR #420` 4-locale UI parity)**, and **Orchestrator Badge & Cut-Crystal Canvas Pooling Fixes (`#431`, `#432`)**.
>
> **Obsidian Prism `v1.1.0-beta.3`（预览版）**带来：**壁纸引导卡、槽位预览与库内搜索/分类/播控全面升级（`WP-UX1/2`、`#391`、`#321`）**、**Prism Dock v3 瑞士光学精密控件与 FLIP 滑块飞跃动画（`W4`、`T2-E`、`#373`、`#402`）**、**可选严格被动配额开关（`telemetryPassiveQuotaOnly`）与跨平台守护进程单主权互斥锁（`#433`）**、**零降级包体瘦身与 240–300Hz 性能提升**、**配额池归一化显示**、**Ch27 原生媒体卡去重与灯箱委托点击**、**社区 PR 集成（`PR #427`、`PR #428`、`PR #430` 与 `PR #420` 四语常规词条对齐）**，以及 **编排徽章与水晶面板 WebGL2 池化复用修复（`#431`、`#432`）**。
>
> *3D Periodic Table Console attribution: optional `periodic-keyboard-3d` DLC assets build upon [RMvdesi/prism-periodic-console](https://github.com/RMvdesi/prism-periodic-console) under GPL-3.0.*

### Upgrade & Installation Notes / 升级与安装温馨提示

- **Beta Upgrade Safety**: Upgrading from `v1.0.9` or `v1.1.0-beta.1/2` preserves `config.json`, `custom.css`, `wallpapers/`, `project-partitions.json`, `composer-drafts`, DLC packs, and telemetry ledgers losslessly. Modules still under active iteration (`Interaction & Workflow Suite`, `Context Guard`, and `Mascot`) carry **`Beta`** badges in Prism Dock.
  - **Beta 升级保护**：从 `v1.0.9` 或 `v1.1.0-beta.1/2` 覆盖升级时，配置、样式、壁纸、分区、草稿、DLC 与遥测账本 100% 无损保留；三大持续打磨模块均已标识 **`Beta`**。
- **Git Source / CLI**: Run `git pull --ff-only` (or **Prism Dock → System → Sync**) and restart Antigravity once, or deploy binary-free via `npm run install:plugin` (Node.js >= 22).
  - **Git 源码 / CLI 安装**：执行 `git pull --ff-only`（或在 **Prism Dock → 系统 → 同步**）后重启一次 Antigravity，或使用 `npm run install:plugin` 免二进制部署（需 Node.js >= 22）。

---

### English Summary

#### Wallpaper Studio Guided UX, Prism Dock v3 & Telemetry/Daemon Hardening
- **Wallpaper Studio & Prism Dock v3 Overhaul (`WP-UX1/2`, `W4`, `T2-E`, `#391`, `#321`, `#373`, `#402`)**:
  - Added guided Wallpaper onboarding cards, instant dark/light slot previews even before wallpaper activation (`#391`), blur/transition smoothness upgrades (`#321`), and built-in Wallpaper Library search, category filtering, and playback controls.
  - Upgraded Prism Dock to v3 Swiss optical segmented tracks with FLIP thumb animations, `T2-E` refinements, conditional `#373` theme coexistence hints, and the "Archive & Safe Restart" action in the System tab (`#402`).
- **Configurable Passive Quota Telemetry & Single-Sovereignty Watcher Lock (`#433`)**:
  - Added `telemetryPassiveQuotaOnly` (default `false` across `schema.cjs`, `CdpClient.cs`, and `CdpClient.swift`) so `Ch13` telemetry runs in read-only local/in-memory `auto` monitoring by default and can be switched to strict passive quota mode anytime.
  - Updated Windows C# and macOS Swift Watchers (`ShouldSuppressNativeDaemonRespawn()` / `shouldSuppressNativeDaemonRespawn(...)`) to yield when `sidecars/daemon/sidecar.json` is present (`#433`), preventing respawn races under managed AGY Dock hosting, and calibrated wording across `README.md`, `docs/README.zh-CN.md`, and `.github/ARCHITECTURE.md` (reflecting 29 channels and 11 UI languages).
- **Zero-Degradation Bundle & 240–300Hz Performance Improvements**:
  - Halved the `Ch7` L0 resident bundle by separating legacy UI code, expanded `Ch1`, `Ch13`, and `CdpClient.cs` headroom (extracting Windows shortcut codec into `installer/common/WindowsShortcut.cs`), and eliminated layout thrashing in DnD, Omni, and Dock alongside `Ch27` incremental turn sync for steady 240–300Hz responsiveness.
- **Quota Pool Normalization**:
  - Merged `3p` and `Claude` pools into a single `Claude / GPT` pill while keeping live `5h` and `weekly` quota updates synchronized.

#### Ch27 Inline Media Polish, Community PRs & Regression Fixes
- **Ch27 `codexFlow` Native Media Card Deduplication & Headroom Expansion**:
  - Pre-scans non-collapsible `[data-testid="media-card-frame"] img` nodes (`nativeShown`, tracked in `turnCacheKey` via `img.length`) to suppress redundant `.ag-cf-inline-card` mounts while keeping 16px pill mini-thumbs and hover popovers intact; scoped `/static/artifacts/` `<img>` capture strictly to collapsible work/tool groups; delegated clicks on native media cards (excluding buttons/links/stickers) directly to the Prism frosted-glass lightbox; expanded Ch27 budget headroom to `> 7 KB`.
- **Community PRs (`PR #427`, `PR #428`, `PR #430`, `PR #420`) & Bug Fixes (`#431`, `#432`, macOS Bundle Cache)**:
  - Merged [PR #427](https://github.com/RMvdesi/obsidian-prism/pull/427) (`@Lookatm3ovo`): added `configMutEpoch` and `sync({ resetMutSeq: true })` so wallpaper reconnects after daemon restarts never drop fresh configs.
  - Merged [PR #428](https://github.com/RMvdesi/obsidian-prism/pull/428) (`@zjp007`): fixed Ch17 project-partition drag-and-drop, tooltip, and sync edge cases.
  - Merged [PR #430](https://github.com/RMvdesi/obsidian-prism/pull/430) (`@y10reo`): fixed Omni Aux overlay mis-routing Markdown/Plan Artifacts to `.html` preview.
  - Cherry-picked 48 missing ordinary host UI strings and 3 regex patterns from [PR #420](https://github.com/RMvdesi/obsidian-prism/pull/420) (`@keaihh0325`) aligned across `zh-CN`, `tr`, `vi`, and `pt-BR` (`4,891` exact + `472` patterns, keeping effort-tier labels untouched).
  - Fixed `#431` (`@Asaka-RUM`): fixed `periodic-picker-stub` nested-icon insertion, telemetry `0·1H` badge fallback, `onHostTriggerChanged` updates, and cold-start short-click replay (`relEv`) handing off cleanly to the full 2D picker.
  - Fixed `#432` (`@Asaka-RUM`): pooled the `orch-crystal-panel` WebGL2 `<canvas>` and instance across normal panel open/close cycles (`dispose()` only on destroy, off, or context loss), eliminating the ~2s shader recompile stutter.
  - Fixed `macos-26-intel` `v107-bundle-cache` timer-precision test flake (`BUNDLE_CACHE_ROOT_MEM_TTL_MS` increased to `2000ms` with deterministic clock freeze in test).

---

### 中文更新摘要

#### 壁纸引导与播控升级、Prism Dock v3、被动只读遥测与守护互斥
- **壁纸引导体系与 Prism Dock v3 光学升级（`WP-UX1/2`、`W4`、`T2-E`、`#391`、`#321`、`#373`、`#402`）**：
  - 上线壁纸引导卡片，支持未开启壁纸时直接预览深浅槽位媒体（`#391`）、模糊与切换平滑度优化（`#321`），以及壁纸库搜索、分类筛选与播控工具栏。
  - Prism Dock 升级 v3 瑞士光学分段轨道与 FLIP 滑块飞跃动效，合入 `T2-E`、`#373` 条件主题协同卡与系统页「归档并安全重启」入口（`#402`）。
- **可选严格被动配额遥测与跨平台 Watcher 单主权互斥锁（`#433`）**：
  - 新增 `telemetryPassiveQuotaOnly`（默认 `false`，全端与 Windows/macOS Schema 对齐），使 `Ch13` 遥测默认运行于本地/内存态只读 `auto` 模式，并支持按需切换至严格被动配额模式。
  - 同步更新 Windows C# 与 macOS Swift Watcher（`ShouldSuppressNativeDaemonRespawn()` / `shouldSuppressNativeDaemonRespawn(...)`）在检测到 `sidecars/daemon/sidecar.json` 时主动退让（`#433`），消除托管环境下的拉起竞态；同步校准 `README.md`、`docs/README.zh-CN.md` 与 `.github/ARCHITECTURE.md` 表述并更新为 29 条按需通道与 11 种界面语言。
- **零降级包体瘦身与 240–300Hz 性能提升**：
  - 通过分离旧版 UI 将 `Ch7` L0 常驻包体减半，扩充 `Ch1`、`Ch13` 与 `CdpClient.cs` 预算余量（将 Windows 快捷方式编解码抽离至 `installer/common/WindowsShortcut.cs`），并结合 `Ch27` 增量回合同步消除 DnD、Omni 与 Dock 中的布局抖动，维持 240–300Hz 丝滑帧率。
- **配额池归一化显示**：
  - 将 `3p` 与 `Claude` 合并为单一 `Claude / GPT` 配额胶囊，同时保持 `5h` 与 `weekly` 实时额度同步刷新。

#### Ch27 媒体去重灯箱、社区 PR 合入与专项回归修复
- **Ch27 `codexFlow` 原生媒体卡去重与预算扩充**：
  - 预扫非折叠区 `[data-testid="media-card-frame"] img` 并在 `turnCacheKey` 追加 `img.length`，命中已原生展示的图片时跳过重复 `.ag-cf-inline-card` 但保留胶囊 `16px` 小缩略图与悬停大窗；将 `/static/artifacts/` 图片收集限缩于折叠工具区；点击原生媒体卡空白图像区直接呼出 Prism 毛玻璃灯箱；Ch27 预算余量扩充至 `> 7 KB`。
- **社区 PR 集成（`PR #427`、`PR #428`、`PR #430`、`PR #420`）与缺陷修复（`#431`、`#432`、macOS 缓存抖动）**：
  - 合入 [PR #427](https://github.com/RMvdesi/obsidian-prism/pull/427)（`@Lookatm3ovo`）：引入 `configMutEpoch` 与 `sync({ resetMutSeq: true })`，防止守护重启后旧序号丢弃新壁纸配置。
  - 合入 [PR #428](https://github.com/RMvdesi/obsidian-prism/pull/428)（`@zjp007`）：修复 Ch17 侧栏项目分区拖拽、悬停提示与状态同步边界问题。
  - 合入 [PR #430](https://github.com/RMvdesi/obsidian-prism/pull/430)（`@y10reo`）：修复 Omni Aux 覆盖层误将 Markdown/Plan Artifact 劫持为 `.html` 预览的问题。
  - 选择性挑拣 [PR #420](https://github.com/RMvdesi/obsidian-prism/pull/420)（`@keaihh0325`）中 48 条常规宿主 UI 词条与 3 条正则规则，对齐 `zh-CN` / `tr` / `vi` / `pt-BR` 四语词典（`4,891` 条精确 + `472` 条正则），保持推理档位词条纯净。
  - 修复 `#431`（`@Asaka-RUM`）：修复 `periodic-picker-stub` 嵌套图标挂载定位、遥测 `0·1H` 回退徽章、`onHostTriggerChanged` 刷新与冷启动短按点击回放（`relEv`）交接至 2D 周期表。
  - 修复 `#432`（`@Asaka-RUM`）：为 `orch-crystal-panel` 复用 WebGL2 `<canvas>` 与渲染实例，常规关闭仅卸载暂停而不销毁上下文，消除重开编排面板 ~2s 卡顿。
  - 修复 `macos-26-intel` `v107-bundle-cache` 时钟精度抖动（内存根目录缓存 TTL 提至 `2000ms` 并在单测冻结 `Date.now`）。

---

### Acknowledgements / 社区致谢（Community Credits）

- Heartfelt thanks to every community contributor and feedback reporter advancing **Obsidian Prism `v1.1.0-beta.3`** (merged PRs carry `Co-authored-by` attribution and permanent credits in [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md)):
  - **Code Contributors (PRs)**: **[@Lookatm3ovo](https://github.com/Lookatm3ovo)** ([PR #427](https://github.com/RMvdesi/obsidian-prism/pull/427)), **[@zjp007](https://github.com/zjp007)** ([PR #428](https://github.com/RMvdesi/obsidian-prism/pull/428)), **[@y10reo](https://github.com/y10reo)** ([PR #430](https://github.com/RMvdesi/obsidian-prism/pull/430)), and **[@keaihh0325](https://github.com/keaihh0325)** ([PR #420](https://github.com/RMvdesi/obsidian-prism/pull/420)).
  - **Bug & UX Feedback**: **[@Asaka-RUM](https://github.com/Asaka-RUM)** (`#431`, `#432`).

## [1.1.0-beta.2] - 2026-12-13

> **Obsidian Prism `v1.1.0-beta.2` (Preview)** advances the `v1.1.0` cycle with **consumption-driven zero-risk telemetry weekly & `5h` split freshness sync**, **dual-layer `wallpaper-scene-engine` DLC trust roots & offline Ed25519 signature verification**, **native host-aligned skin (`Ch29 nativeSkin`) unified under the Interaction & Workflow Suite**, **Antigravity `v2.40.0` `text-box-trim` / `"Scroll to Top"` / fullscreen tab / inline lightbox polish**, **Prism Dock fold-state preservation ([PR #414](https://github.com/RMvdesi/obsidian-prism/pull/414))**, **legacy settings dialog focus-flicker elimination (`#421`)**, and **active-parent subagent archive sparing (`#417`)**.
>
> **Obsidian Prism `v1.1.0-beta.2`（预览版）**进一步完善 `v1.1.0` 系列体验，核心包含：**消耗事件驱动零风控周额度与 `5h` 分窗保鲜合并**、**场景壁纸引擎 DLC 双层信任根与 `node:crypto` Ed25519 离线验签**、**原生设置/审批卡克制换肤（`Ch29 nativeSkin`）并入交互与工作流增强总开关**、**`Antigravity 2.40.0` 底栏 `text-box-trim` 防裁切 / `"Scroll to Top"` 译词 / 全屏页签防拖拽与高清原图灯箱**、**Prism Dock 折叠态记忆与路径输入框防越界（[PR #414](https://github.com/RMvdesi/obsidian-prism/pull/414)）**、**旧版设置弹窗打开 Dock 防闪烁（`#421`）**，以及 **活跃主会话在跑子代理归档豁免（`#417`）**。
>
> *3D Periodic Table Console attribution: optional `periodic-keyboard-3d` DLC assets build upon [RMvdesi/prism-periodic-console](https://github.com/RMvdesi/prism-periodic-console) under GPL-3.0.*

### Upgrade & Installation Notes / 升级与安装温馨提示

- **Beta Upgrade Safety**: Upgrading from `v1.0.9` or `v1.1.0-beta.1` preserves `config.json`, `custom.css`, `wallpapers/`, `project-partitions.json`, `composer-drafts`, DLC packs, and telemetry ledgers losslessly. Modules still under active iteration (`Interaction & Workflow Suite`, `Context Guard`, and `Mascot`) carry **`Beta`** badges in Prism Dock.
  - **Beta 升级保护**：从 `v1.0.9` 或 `v1.1.0-beta.1` 覆盖升级时，配置、样式、壁纸、分区、草稿、DLC 与遥测账本 100% 无损保留；三大持续打磨模块均已标识 **`Beta`**。
- **Git Source / CLI**: Run `git pull --ff-only` (or **Prism Dock → System → Sync**) and restart Antigravity once, or deploy binary-free via `npm run install:plugin` (Node.js >= 22).
  - **Git 源码 / CLI 安装**：执行 `git pull --ff-only`（或在 **Prism Dock → 系统 → 同步**）后重启一次 Antigravity，或使用 `npm run install:plugin` 免二进制部署（需 Node.js >= 22）。

---

### English Summary

#### Telemetry Quota Freshness & `wallpaper-scene-engine` DLC Dual-Layer Trust Fix
- **Consumption-Driven Weekly & `5h` Split Quota Freshness (Zero-Risk Hardened)**:
  - Upgraded `inspectReduxQuota()` in `renderer-rpc-adapter.mjs` to track `fulfilledTimeStamp`, selecting the fresher snapshot (`Math.max(rx.at, lazy.at)`) between Redux and `__agPrismLazyQuota`, clearing cache immediately on account switches, and absorbing manual `View Usage` updates immediately when `rx.at > lazy.at`.
  - Replaced single-shot cold-start hydration with a four-gate consumption-driven trigger (`!quotaSummary`, `clientModelConfigs` 5h change, Redux `trajectorySummaries` step/timestamp advance, or crossed `minResetMs` + visible foreground non-remote window + `>= 300s` pre-locked cooldown, emitting strictly `0` idle requests over 12h) calling `cloud.retrieveUserQuotaSummary(false)` (`forceRefresh` permanently `false`).
  - Upgraded `store.mjs` `refreshQuota()` to split-merge freshness per pool: cooled `summaryQuota` supplies `weekly` while live `GetUserStatus` always keeps `5h` up to date without stale snapshot overwrite.
- **Dual-Layer `wallpaper-scene-engine` DLC Trust Roots & Ed25519 Offline Verification**:
  - Permanently added released `v1.0.9` (`ba0478d5...`) and `v1.1.0-beta.1` (`c8a52152...`) WGC bridge SHA-256 hashes into `src/config/dlc-trust-roots.cjs`, and decoupled `tools/wgc-scene-bridge/*` (`1.1.0` / `1.1.0.0`) from routine plugin version bumps in `scripts/bump-version.mjs` to preserve AV binary reputation and stop cross-version rejection.
  - Added dual-track verification (`WGC_TRUSTED_EXE_SHA256` whitelist OR zero-dependency `node:crypto` Ed25519 public key `DLC_OFFICIAL_ED25519_PUBKEYS`) across `dlc-integrity.mjs`, `dlc-paradigm.mjs`, `wgc-transport.mjs`, `build-dlc-pack.mjs`, and `release.yml` (gracefully skipping signing when `DLC_ED25519_PRIVATE_KEY` secret is unset), plus clearer 11-locale `dock-dlc-errors.mjs` guidance distinguishing outdated Prism versions from unofficial ZIPs.

#### Interaction & Workflow Suite (`Ch27` + `Ch28` + `Ch29`), Community PRs & Compatibility Fixes
- **Restrained Native Skin (`Ch29`), Scroll Distinction (`#419`/`#9`), Fullscreen Tabs & HiDPI Lightbox**:
  - Added neutral host-aligned styling (`Ch29 nativeSkin`) unified under the `Interaction & Workflow Suite (Beta)` toggle with `palette="host"` co-existence yield (`#373`) and `0 B` teardown, plus 11-locale tooltip copy (`modTipCodexSuite`).
  - Distinguished `Antigravity v2.40.0` top `.agy-scroll-bottom.top-4` (`Scroll to Top`) from bottom `Scroll to Bottom` (`#419`, `#9`) so bottom clicks glide smoothly and clear scroll-lock; added `"Scroll to Top"` translations across `zh-CN`, `tr`, `vi`, and `pt-BR`.
  - Unified Pinned Dock width variables, excluded the right-side fullscreen tab strip and `×` close button from window-drag hitboxes (`no-drag`, `z-index: 45`), and upgraded inline conversation galleries with `640px` thumbnails, separate original/thumb caches, redacted `mediaId` high-res lightbox viewing, and `IntersectionObserver` lazy hydration.
- **Merged Community PRs & Targeted Bug Fixes (`PR #413`, `PR #414`, `#412`, `#415`, `#426`, `#421`, `#417`)**:
  - Merged [PR #413](https://github.com/RMvdesi/obsidian-prism/pull/413) (`@fishrc`) and fixed `#412` + `#415` + `#426`: switched footer trigger spans and `effort-slider` menu labels to `overflow: clip visible` + `text-box: normal`, eliminating descender and `16px` CJK vertical clipping on model names, `Extra High` depth labels, and permissions pills while keeping narrow collapse intact.
  - Merged [PR #414](https://github.com/RMvdesi/obsidian-prism/pull/414) (`@beihuNF`): preserved expanded `<details>` folds across in-place Prism Dock `patchConfig` rerenders (`dock-shell.js`) and prevented `.wp-path-fold-body` custom path inputs from overflowing (`dock-components.css`).
  - Fixed `#421`: added `e.stopPropagation()` and a `0ms` next-tick defer when clicking the Prism Dock bridge button inside legacy `[role="dialog"]` settings modals (`settings-panel.js`), preventing focus-trap flicker.
  - Fixed `#417`: kept completed subagent `.db` files intact when their `parentId` belongs to a running unarchived main session while strictly upholding `Law 7b` (zero access to host `conversation_summaries.db`).

---

### 中文更新摘要

#### 遥测周额度与 `5h` 分窗保鲜根治 × 场景引擎 DLC 双层信任根
- **消耗事件驱动的零风控周额度与 `5h` 分窗保鲜合并**：
  - 升级 `renderer-rpc-adapter.mjs` `inspectReduxQuota()` 提取 `fulfilledTimeStamp`，在 Redux 与 `__agPrismLazyQuota` 之间始终按 `Math.max(rx.at, lazy.at)` 择新，切换账号立即清缓存，手点官方 `View Usage` 使 Redux 更新时即时无感吸纳；
  - 将冷启动单次触发升级为四重零风控消耗驱动门禁（冷启动空缺、`clientModelConfigs` 5h 分数变化、`trajectorySummaries` 对话推进、或跨过最早重置点 + 窗口前台可见 + 前置 `300s` 冷却死锁，挂机不聊天 12h 严格 `0` 请求），仅在页内同源被动调用 `cloud.retrieveUserQuotaSummary(false)`（严禁 `forceRefresh`）；
  - 升级 `store.mjs` 为 **`5h` 与 `weekly` 分窗口保鲜合并**：冷却期内周额度取最新 `summaryQuota`，而 `5h` 始终优先采用 `GetUserStatus` 实时新鲜分数，彻底杜绝旧快照反向锁死 `5h`。
- **场景壁纸引擎 `wallpaper-scene-engine` DLC 双层信任根与 Ed25519 验签**：
  - 在 `src/config/dlc-trust-roots.cjs` 永久补入已公开发布的 `v1.0.9`（`ba0478d5...`）与 `v1.1.0-beta.1`（`c8a52152...`）桥接器哈希，并在 `scripts/bump-version.mjs` 将 `tools/wgc-scene-bridge/*` 版本号冻结为独立 `1.1.0` / `1.1.0.0`（不再随插件日常发版机械重编，保护杀软信誉分）；
  - 全链路落地 **`WGC_TRUSTED_EXE_SHA256` 白名单 || `node:crypto` 官方 Ed25519 公钥（`DLC_OFFICIAL_ED25519_PUBKEYS`）离线验签**双轨校验（无 `DLC_ED25519_PRIVATE_KEY` 密钥时 `build-dlc-pack.mjs` 与 `release.yml` 静默跳过签名、继续走 `wgc-trust` 兜底不报错），同步优化 11 语 `dock-dlc-errors.mjs` 拦截提示区分“插件版本较旧”与“非官方包”。

#### 交互与工作流增强（`Ch27` + `Ch28` + `Ch29`）、社区 PR 合入与专项修复
- **原生设置/审批卡克制换肤（`Ch29`）、`2.40.0` 顶底滚钮区分、全屏页签与高清灯箱**：
  - 新增 `Ch29 nativeSkin` 中性克制换肤并统一归入 `交互与工作流增强 (Beta)` 总开关（支持 `palette="host"` 礼让 `#373` 等外部主题、停用 `0 B` 零残余并更新 11 语 `?` 简介）；
  - 精准区分 `Antigravity 2.40.0` 顶部 `Scroll to Top`（`.top-4`）与底部回底按钮（`#419` / `#9`），并在 `zh-CN`/`tr`/`vi`/`pt-BR` 补齐 `"Scroll to Top"` 译文；修复全屏侧栏页签右半区与 `×` 按钮 `no-drag` 点击及固定 Dock 宽变量统一；升级会话画廊 `640px` 缩略图、缩略/原图分离防毒化与脱敏 `mediaId` 高清原图灯箱。
- **社区 PR 收编与多点缺陷修复（`PR #413`、`PR #414`、`#412`、`#415`、`#426`、`#421`、`#417`）**：
  - 洗净合入 [PR #413](https://github.com/RMvdesi/obsidian-prism/pull/413)（`@fishrc`）并连带根治 `#412` + `#415` + `#426`：将底栏模型与权限胶囊标签及菜单 `Extra High` 深度文本改为 `overflow: clip visible` + `text-box: normal`，根除 `16px` 大字号下中文及字母下伸笔画上下裁切同时保住窄屏折叠；
  - 洗净合入 [PR #414](https://github.com/RMvdesi/obsidian-prism/pull/414)（`@beihuNF`）：`dock-shell.js` 原地重绘保留已展开 `<details>` 折叠块，并修复 `.wp-path-fold-body` 壁纸路径框按钮挤压越界；
  - 修复 `#421`：旧宿主 `[role="dialog"]` 设置弹窗内点击打开 Prism Dock 时补齐 `stopPropagation()` 与 `0ms` 下一帧延迟打开，消除焦点争抢闪烁；
  - 修复 `#417`：在严格遵守 `Law 7b` 零读写宿主索引库的前提下，于归档筛选中跳过所属活跃运行中未归档主会话（`parentId`）的子代理 `.db`，减少宿主重启 `LoadUnsafe` 刷屏。

---

### Acknowledgements / 社区致谢（Community Credits）

- Heartfelt thanks to every community contributor and feedback reporter advancing **Obsidian Prism `v1.1.0-beta.2`** (merged PRs carry `Co-authored-by` attribution and permanent credits in [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md)):
  - **Code Contributors (PRs)**: **[@fishrc](https://github.com/fishrc)** ([PR #413](https://github.com/RMvdesi/obsidian-prism/pull/413)) and **[@beihuNF](https://github.com/beihuNF)** ([PR #414](https://github.com/RMvdesi/obsidian-prism/pull/414)).
  - **Bug & UX Feedback**: **[@Pasitearko](https://github.com/Pasitearko)** (`#412`), **[@Orion3754](https://github.com/Orion3754)** (`#415`), **[@PomeloRuii](https://github.com/PomeloRuii)** (`#426`), **[@baihao2006](https://github.com/baihao2006)** (`#421`), **[@Yikai-Liao](https://github.com/Yikai-Liao)** (`#417`), and **[@agkp4ever-creator](https://github.com/agkp4ever-creator)** (`#9`).

## [1.1.0-beta.1] - 2026-12-12

> **Obsidian Prism `v1.1.0-beta.1` (Preview)** opens the `v1.1.0` cycle with the **Interaction & Workflow Suite (`Ch27 codexFlow` + `Ch28 sideStage`)**, **full-chain telemetry risk eradication (`#406` Risk #0 — pure in-renderer `renderer-proxy`, zero bare Node HTTP / `RetrieveUserQuotaSummary`, plus pure in-memory Redux `5h + weekly` quota sync and `MODEL_PLACEHOLDER_M*` false gray-route elimination)**, **root-cause render pipeline & `PR #409` V8 compile-cache cold-start optimizations (zero visual degradation)**, **double-channel prompt workflows (`Ch11` + `Ch23`)**, **11-locale full parity (`vi` + `pt-BR`)**, **33-plugin isolated coexistence**, and **all 5-dimension `README` disclaimers**.
>
> **Obsidian Prism `v1.1.0-beta.1`（预览版）**正式开启 `v1.1.0` 迭代周期，核心聚焦：**交互与工作流增强（`Ch27 codexFlow` + `Ch28 sideStage`）**、**遥测系统全链路重构与 `#406` 零风险加固（100% 回归宿主内 `renderer-proxy`，废除外部 Node HTTP 直连与已废弃配额接口，并接入纯内存 Redux `5h + weekly` 双配额直读与 `MODEL_PLACEHOLDER_M*` 假灰测清零）**、**根源级渲染管线与 `PR #409` V8 编译缓存冷启动提速（零视觉降级）**、**提示词双通道重塑（`Ch11` + `Ch23`）**、**11 语全覆盖（新增越南语 `vi` 与巴西葡语 `pt-BR`）**、**33 款第三方插件生态隔离共存**，以及 **全语种 `README` 5 大维度免责声明补全**。

### Upgrade & Installation Notes / 升级与安装温馨提示

- **Beta Upgrade Safety**: Upgrading from `v1.0.9` or `v1.0.9-beta.*` preserves `config.json`, `custom.css`, `wallpapers/`, `project-partitions.json`, `composer-drafts`, DLC packs, and telemetry ledgers losslessly. Modules still under active iteration (`Interaction & Workflow Suite`, `Context Guard`, and `Mascot`) are clearly marked with **`Beta`** badges in Prism Dock.
  - **Beta 升级保护**：从 `v1.0.9` 覆盖升级至 `v1.1.0-beta.1` 时，现有配置、自定义样式、壁纸、项目分区、草稿箱、DLC 扩展与遥测账本 100% 无损保留；Prism Dock 已为仍在快速打磨中的三大模块（交互与工作流增强、上下文守卫、Clawd 桌宠）统一标识 **`Beta`** 徽标。
- **Git Source / CLI**: Run `git pull --ff-only` (or **Prism Dock → System → Sync**) and restart Antigravity once, or deploy binary-free via `npm run install:plugin` (Node.js >= 22).
  - **Git 源码 / CLI 安装**：执行 `git pull --ff-only`（或在 **Prism Dock → 系统 → 同步**）后重启一次 Antigravity，或使用 `npm run install:plugin` 免二进制部署（需 Node.js >= 22）。

---

### English Summary

#### Interaction & Workflow Suite (`Ch27 codexFlow` + `Ch28 sideStage`) & Workflow Upgrades
- **Interaction & Workflow Suite (`Ch27 codexFlow` + `Ch28 sideStage`, marked `Beta`)**:
  - Added `Ch27 codexFlow` step folding aggregation and visual noise reduction with zero-path-leak local inline image galleries (`40px` step thumbnails, `160ms` hover preview, `IntersectionObserver` offload, and tracked `blob:` / `httpUrl` A/B lightbox) plus guarded `post-render` / scroll-loop breakers.
  - Added `Ch28 sideStage` fullscreen split view with equal main-conversation tabs, top-pinned fullscreen tab strip, semantic `sidebarPanel` / `editorCode` flat file actions, active `aux` tab path resolution, and visual box-select annotation basket (`#ag-prism-side-stage`).
- **Inline Diff, Context Menus, Partitions & Reading Ergonomics (`Ch6`, `Ch16`, `Ch2`, `Ch17`)**:
  - Upgraded `Ch6` inline diff (`Vitesse` paper-extended theme, zero-Git 100% fallback availability, word-level pills, left hunk-expand rail without full-screen green fills on newly created files, and multi-hunk inline `+` annotation integration).
  - Unified `Ch16` four-zone refined context menus (`#ag-prism-overlay-portal`) with per-turn bottom `[...]` actions and long-image screenshot sharing while cleanly yielding to self-owned/third-party menus (`Ch23`, `Ch14`, `[data-ag-ext-plugin="1"]`); polished `Ch2` right-hand Omni Viewer preview pane (translucent lightbox, file-card polish, and `browser-hole` cutout isolation); added fiber-free pointer drag categorization and nested collapsible groups in `Ch17 projectPartitions` ([PR #395](https://github.com/RMvdesi/obsidian-prism/pull/395) / `#322`); added Home Studio model-chart click focus highlighting ([PR #367](https://github.com/RMvdesi/obsidian-prism/pull/367)); eliminated streaming scroll-stealing with remembered reading positions and switch-to-top guard (`#266–#270`); restored in-pane Back navigation inside the Extension Marketplace (`#225`); applied unified **`Beta`** badges across the Interaction & Workflow Suite, Context Guard, and Mascot sections; and delivered **Antigravity `v2.40.0` Day-0 compatibility** (hover-reveal sidebar header de-orphaning, native pin callback passthrough, cold-start weekly quota cache hydration, and new UI localization) alongside **Argon retirement & unified `Gemini` + `Claude / GPT` dual-pool quota alignment**.

#### Full-Chain Telemetry Refactor & Risk Hardening (`#406` Risk #0 Eradication)
- **Strict Pure In-Renderer Telemetry (`renderer-proxy` only)**:
  - Abolished direct Node HTTP connections to local Language Server ports (`AntigravityClient` now routes strictly through same-origin in-renderer `renderer-proxy` and fails closed without `rendererRpc`), completely removed the deprecated `RetrieveUserQuotaSummary` endpoint, all `forceRefresh` upstream hammering, and bulk historical trajectory scans on Home entry.
- **Accuracy, Quota Normalization & Account Isolation (`PR #411`, `#402`, `#403`)**:
  - Resolved main-conversation telemetry loss when Side Stage / sidebar opens, zeroed native fullscreen footer telemetry HUD, false `⚡` gray-routing markers on `*-tiered` adaptive sidebar/subagent models, and misreported multi-account enumeration (`#406`).
  - Merged [PR #411](https://github.com/RMvdesi/obsidian-prism/pull/411) (skip unpopulated zero-fraction `quotaInfo` placeholders), fixed `#403` model metrics normalization, `#402` forced local cache refresh upon account switches, and clear direct-mode guidance when using your own Gemini API Key.

#### Root-Cause Render Pipeline & Cold-Start Performance (`PR #409`, Zero Visual Degradation)
- **Observer Convergence, Zero-Reflow DOM & Memory Leak Elimination**:
  - Converged redundant full-tree `MutationObserver` loops across `Ch28`/`Ch27`/`Ch16`/`Ch14`/`Ch20`/`Ch2` onto the shared `__agDomBus` (zero idle scans outside fullscreen and eliminated >150-turn dual sweeps & ~300 subtree queries), introduced `$O(1)` React Fiber key caching, fixed 4 synchronous Write-to-Read layout thrashing paths, and eliminated `blob:` URL and floating pill event listener leaks.
  - Enforced true `0fps` hibernation when minimized/hidden while keeping foreground `blur(16px)` glassmorphism and 300Hz responsiveness uncompromised; decoupled popup dual `backdrop-filter` layers and clipped the `76px` aura gradient layer.
- **Cold-Start Acceleration (`PR #409`)**:
  - Integrated and upgraded [PR #409](https://github.com/RMvdesi/obsidian-prism/pull/409) (`sidecars/daemon/boot.mjs`) activating 100% ESM+CJS V8 compile-cache with delayed `flushCompileCache()` for Windows JobObject retention and `ch1Only` first-paint concurrent Ch1 injection before background housekeeping convergence.

#### Prompt Double-Channel (`Ch11` + `Ch23`), 11-Locale Parity & Core Stability
- **Prompt Double-Channel (`Ch11` + `Ch23`)**:
  - Added `Ch11` follow-up suggestion cards anchored to stable turn structure (surviving async translation/collapse rerenders and native context menus) and `Ch23` compact fold-ear composer prompt enhancer (`#388`).
- **11-Locale Parity (`ADR-010`) & 33-Plugin Isolated Coexistence**:
  - Added full Vietnamese (`vi`, [PR #299](https://github.com/RMvdesi/obsidian-prism/pull/299)) and Brazilian Portuguese (`pt-BR`, [PR #309](https://github.com/RMvdesi/obsidian-prism/pull/309) / `#239`) coverage reaching 11 first-class locales across core UI, host/Swarm dictionaries, Dock, and Prompt Suite.
  - Isolated 33 third-party host extensions (`[data-ag-ext-plugin="1"]`) and retired the legacy 512KB `Ch9` settings panel into a lean 51-line Prism Dock redirect bridge; pinned the main conversation composer firmly to the bottom edge (`#516`).
- **Merged Community PRs, Targeted Fixes & Disclaimers**:
  - Merged [PR #353](https://github.com/RMvdesi/obsidian-prism/pull/353) (suppress false single-tilde `remark-gfm` strikethrough), [PR #389](https://github.com/RMvdesi/obsidian-prism/pull/389) / [PR #390](https://github.com/RMvdesi/obsidian-prism/pull/390) (linear Dock zoom readout & clean `.dock-search-input` focus/clear ergonomics), and [PR #407](https://github.com/RMvdesi/obsidian-prism/pull/407) (vertical wheel pass-through on wide wallpaper tables).
  - Fixed `#392` (`2.39.0` monochrome host logo contrast), `#393` (partition header i18n), `#394` (composer draft async double-paste & switch deletion guard), `#398` / `#404` (honest self-update timeouts & GitHub `429` cooldown reporting), `#401` (prevent host-i18n translation inside right-sidebar code previews), and `#410` (`View Usage` nested submenu flip clamping); added 5-dimension disclaimers across all README locales.

---

### 中文更新摘要

#### 交互与工作流增强（`Ch27 codexFlow` + `Ch28 sideStage`）与工作流升级
- **交互与工作流增强（`Ch27 codexFlow` + `Ch28 sideStage`，统一标明 `Beta`）**：
  - 上线 `Ch27 codexFlow` 对话步骤聚合折叠与视觉降噪、零本机路径泄露的内联本地图像画廊（`40px` 步骤缩略图、`160ms` 悬停预览、`IntersectionObserver` 按需加载、受控 `blob:` / `httpUrl` 双图对照灯箱）与流式防顶插死循环守卫。
  - 上线 `Ch28 sideStage` 全屏分屏协作（支持主对话平权 Tab、全屏置顶页签栏、文件菜单语义化平面图标、精准活动 `aux` 页签路径解析与视觉框选批注篮）。
- **行内审计、统一右键菜单、项目分区与防抢滚人体工学（`Ch6` / `Ch16` / `Ch2` / `Ch17`）**：
  - 升级 `Ch6` 非 Git 环境 100% 可用行内代码审计（`Vitesse` 暖纸扩展主题、去除新建文件满屏刺眼绿底、词级增量胶囊与左侧 Hunk 展开轨联动行内多处 `+` 批注）。
  - 统一 `Ch16` 全局四区高定右键菜单（`#ag-prism-overlay-portal`）及每轮底栏 `[⋯]` 快捷动作与长图分享，并放行 `Ch23` 提示词折耳便签、`Ch14` 推理滑块与 `[data-ag-ext-plugin="1"]` 自有右键菜单；精修 `Ch2` 右侧预览区（半透灯箱、无框卡片、`browser-hole` 透空隔离）；实现 `Ch17` 侧栏项目分区无 Fiber 指针拖拽归类与多级折叠（[PR #395](https://github.com/RMvdesi/obsidian-prism/pull/395) / `#322`）、Home Studio 模型统计点击聚焦高亮（[PR #367](https://github.com/RMvdesi/obsidian-prism/pull/367)）、流式防抢滚与阅读位置记忆 + 切会话防拉顶（`#266–#270`）、扩展市场页内返回（`#225`），并在 Prism Dock 为交互与工作流增强、上下文守卫与 Clawd 桌宠三大仍在持续完善中的模块统一标注 **`Beta`** 徽标。

#### 遥测系统全链路重构与风控安全加固（`#406` 零风险根治）
- **100% 回归宿主同源 `renderer-proxy`（废除外部 Node HTTP 直连）**：
  - 彻底切除外部 Node 进程直连 Language Server 端口的逻辑（`AntigravityClient` 锁定纯页内同源 `renderer-proxy` 且无凭据时严格 fail-closed 拒退），物理移除已废弃的 `RetrieveUserQuotaSummary` 接口、一切 `forceRefresh` 强制上游刷新及进首页批量扫库行为。
- **配额归一化、切号刷盘与异常提示完善（`PR #411`、`#402`、`#403`）**：
  - 根治开启侧边栏时主会话遥测丢失、全屏底部原生悬浮框遥测归零、侧栏/子代理默认自适应 `*-tiered` 误标 `⚡` 灰测路由徽标，以及多账号枚举误报（`#406`）。
  - 合入 [PR #411](https://github.com/RMvdesi/obsidian-prism/pull/411)（跳过尚未填充的零分片占位 `quotaInfo`），修复 `#403` 模型统计归一化、`#402` 切换账号时强制刷新本地遥测缓存，以及使用自有 Gemini API Key 直连模式时的配额提示。

#### 根源级渲染管线与冷启动性能优化（`PR #409`，零视觉降级）
- **共享观察器总线、零重排与内存泄漏清零**：
  - 将 `Ch28` / `Ch27` / `Ch16` / `Ch14` / `Ch20` / `Ch2` 等通道的冗余全树 `MutationObserver` 全部收口至统一 `__agDomBus`（未全屏零空转、长会话 >150 轮消除双扫与约 300 次子树重查询），落地 `$O(1)` React Fiber 键缓存，修复 4 处强制同步重排（Write→Read），并彻底清除画廊 `blob:` 与悬浮胶囊事件监听慢漏。
  - 落地窗口最小化/隐藏态真 `0fps` 深度休眠（前台 `blur(16px)` 单层毛玻璃与 300Hz 流畅动效 100% 满血），拆离弹层双重 `backdrop-filter` 并裁剪 `76px` 呼吸光层。
- **冷启动首屏分帧提速（`PR #409`）**：
  - 升级合入 [PR #409](https://github.com/RMvdesi/obsidian-prism/pull/409)（`sidecars/daemon/boot.mjs`），全量激活 ESM+CJS V8 编译缓存并延迟刷新避免 Windows JobObject 强杀丢缓存，冷启动优先无阻塞并发注入 `Ch1` 首屏视觉通道后再收敛后台服务。

#### 提示词双通道重塑（`Ch11` + `Ch23`）、11 语国际化与核心稳定性修复
- **提示词双通道重塑（`Ch11` + `Ch23`）**：
  - 上线 `Ch11` 追问建议卡（绑定稳定轮次结构锚点，抵御异步思考翻译/折叠重绘与右键菜单误拆卡）与 `Ch23` 输入框微折耳提示词增强工具（根治 `#388`）。
- **11 语种全栈覆盖（`ADR-010`）、33 款插件隔离共存与输入框钉底**：
  - 新增越南语 `vi`（[PR #299](https://github.com/RMvdesi/obsidian-prism/pull/299)）与巴西葡萄牙语 `pt-BR`（[PR #309](https://github.com/RMvdesi/obsidian-prism/pull/309) / `#239`），达成 11 种主流语言全链路同步。
  - 实现 33 款第三方宿主扩展（`[data-ag-ext-plugin="1"]`）安全隔离共存，将旧版 512KB `Ch9` 设置面板精简为 51 行 Prism Dock 引导桥，并焊死主会话输入框使其在各视口下稳固贴底（`#516`）。
- **社区 PR 合入、专项修复与免责声明**：
  - 合入 [PR #353](https://github.com/RMvdesi/obsidian-prism/pull/353)（禁用 `remark-gfm` 单波浪线误判删除线）、[PR #389](https://github.com/RMvdesi/obsidian-prism/pull/389) / [PR #390](https://github.com/RMvdesi/obsidian-prism/pull/390)（Prism Dock 线性缩放百分比换算与搜索框去重焦距美化）、[PR #407](https://github.com/RMvdesi/obsidian-prism/pull/407)（壁纸模式下宽表格纵向滚轮穿透）。
  - 修复 `#392`（`Antigravity 2.39.0` Logo 墨色对比）、`#393`（分区标题汉化）、`#394`（草稿异步粘贴双写与首页切换误删）、`#398` / `#404`（自更新超时与 GitHub API `429` 限流冷却如实报错）、`#401`（右侧栏代码预览免误汉化）、`#410`（`View Usage` 嵌套子菜单防上翻重叠），并同步落地 **Antigravity `v2.40.0` Day-0 零日兼容**（侧栏悬停渐显头去孤儿双胞胎按钮、原生置顶透传、冷启动周配额缓存只读读取与新版壳层词条汉化）以及 **Argon 下架清理与 `Gemini` + `Claude / GPT` 官方双配额池统一对齐**；在全语种 `README` 中增补 5 大维度全方位免责声明。

---

### Acknowledgements / 社区致谢（Community Credits）

- Heartfelt thanks to every community contributor and tester advancing **Obsidian Prism `v1.1.0-beta.1`** (merged PRs carry `Co-authored-by` attribution and permanent credits in [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md)):
  - **Code Contributors (PRs)**: **[@dyan-premeq](https://github.com/dyan-premeq)** (`premeQ`, [PR #409](https://github.com/RMvdesi/obsidian-prism/pull/409)), **[@Healway](https://github.com/Healway)** ([PR #411](https://github.com/RMvdesi/obsidian-prism/pull/411)), **[@OyatsuSuki](https://github.com/OyatsuSuki)** ([PR #353](https://github.com/RMvdesi/obsidian-prism/pull/353), [PR #367](https://github.com/RMvdesi/obsidian-prism/pull/367), [PR #376](https://github.com/RMvdesi/obsidian-prism/pull/376)), **[@Smoke-Holmes01](https://github.com/Smoke-Holmes01)** (`AnJie`, [PR #407](https://github.com/RMvdesi/obsidian-prism/pull/407)), **[@beihuNF](https://github.com/beihuNF)** ([PR #389](https://github.com/RMvdesi/obsidian-prism/pull/389), [PR #390](https://github.com/RMvdesi/obsidian-prism/pull/390)), **[@Riverstrive](https://github.com/Riverstrive)** ([PR #395](https://github.com/RMvdesi/obsidian-prism/pull/395)), **[@whitenew1610-max](https://github.com/whitenew1610-max)** ([PR #299](https://github.com/RMvdesi/obsidian-prism/pull/299)), and **[@LuizAppelt](https://github.com/LuizAppelt)** ([PR #309](https://github.com/RMvdesi/obsidian-prism/pull/309)).

## [1.0.9] - 2026-12-09

> **Obsidian Prism `v1.0.9` (Stable)** consolidates the entire `v1.0.9-beta.1` through `v1.0.9-beta.10` architecture transition together with **Antigravity `v2.37.0`–`v2.39.0` compatibility** and final release hardening: the unified right-hand Shadow DOM **Prism Dock (`Ch20`)** with 3 core tabs and 3 hideable modules, promoted **Wallpaper Mode (`Ch7`)** with a strict **Official DLC Paradigm** (`wallpaper-scene-engine` & `periodic-keyboard-3d`), **7 newly integrated on-demand channels (`Ch18`/`Ch19`/`Ch22`/`Ch23`/`Ch24`/`Ch25`/`Ch26` + lazy `mascotBond`)**, **7.2s telemetry stall elimination & unified `daemon/*.json` discovery + `/btw` prefix slicing**, **pre-paint 0ms translation hydration**, **300Hz main-thread/GPU acceleration & OS memory probing**, **AGY Dock managed packaging (`rmvdesi.obsidian-prism-v1.0.9.zip`)**, **SignPath `@v3.2` two-step code signing**, **25+ security & CodeQL fixes**, and **55+ absorbed community PRs**.
>
> **Obsidian Prism `v1.0.9` 正式版**汇总 `v1.0.9-beta.1` 至 `v1.0.9-beta.10` 全阶段架构升级、**Antigravity `v2.37.0`–`v2.39.0` 全方位兼容**与发版收口加固：上线右侧统一可隐藏 Shadow DOM **Prism Dock 工作台（`Ch20`）**（3 项核心页签 + 3 项可隐藏可选模块）、**Wallpaper 转正（`Ch7`）与混合双轨官方可安装/卸载 DLC 体系**（`wallpaper-scene-engine` 与 `periodic-keyboard-3d`）、**7 项全新按需通道与懒加载模块（`Ch18`/`Ch19`/`Ch22`/`Ch23`/`Ch24`/`Ch25`/`Ch26` 与 `mascotBond`）**、**7.2 秒遥测假死根治与 `daemon/*.json` 直连发现 + `/btw` 独立计费**、**Paint 前 0ms 零闪屏思考/工具/标题翻译**、**300Hz 主线程与 OS 内存精确探测**、**AGY Dock 官方托管插件包（`rmvdesi.obsidian-prism-v1.0.9.zip`）**、**SignPath `@v3.2` 两步双签**、**25+ 项安全与 CodeQL 清零**，以及 **55+ 项社区 PR 深度融合**。
>
> **Design Provenance & License Notice / 3D 元素周期表协议归属说明**: The optional 3D periodic-table keyboard DLC (`periodic-keyboard-3d`) integrated in this release originates from the author's separate design study repository **[RMvdesi/prism-periodic-console](https://github.com/RMvdesi/prism-periodic-console)** (`All Rights Reserved`) and is implemented and released here by the original author under `obsidian-prism`'s **GPL-3.0** license.
> *本版可选 3D 元素周期表键盘 DLC（`periodic-keyboard-3d`）基于原作者另一仓库 [RMvdesi/prism-periodic-console](https://github.com/RMvdesi/prism-periodic-console)（该设计稿仓库采用 `All Rights Reserved`）视觉与交互方案在本仓库独立集成实现，并按 `obsidian-prism` 的 **GPL-3.0** 协议开源发布。*

### Upgrade & Installation Notes / 升级与安装温馨提示

- **Seamless Upgrade from `v1.0.8` or `v1.0.9-beta.*`**: Standalone installer users can upgrade seamlessly via in-app update or by running the `v1.0.9` installer directly over the existing installation—your `config.json`, `custom.css`, `wallpapers/`, `project-partitions.json`, `composer-drafts`, DLC packs, and telemetry archives are strictly preserved (existing user configs migrate losslessly at 100%, while fresh installations default to a restrained baseline).
  - **独立安装包用户**：从 `v1.0.8` 或 `v1.0.9-beta.*` 可通过设置面板一键更新或直接运行新版安装包覆盖升级，所有配置、自定义样式、壁纸、分区目录、草稿箱、DLC 扩展与遥测账本均完整保留（老配置 100% 无损继承，全新安装默认采用克制轻量基线）。
- **Git Source Users**: Run `git pull --ff-only` (or click Sync in **Prism Dock → System**) and **restart Antigravity once** so the updated `v1.0.9` daemon and `src/**` modules take over cleanly (respecting branch tracking remotes on multi-remote clones, [PR #355](https://github.com/RMvdesi/obsidian-prism/pull/355)).
  - **Git 源码安装用户**：执行 `git pull`（或在设置栏点击同步）后**重启一次 Antigravity** 即可让新版后台守护进程与全量模块平滑接管（多 remote 仓自动识别跟踪分支，[PR #355](https://github.com/RMvdesi/obsidian-prism/pull/355)）。
- **Zero-`.exe` CLI Alternative & AGY Dock Package**: For strict endpoint antivirus environments, deploy directly from source with zero binaries via `npm run install:plugin` (`node tools/install-plugin.cjs --install`, Node.js >= 22 required). Managed AGY Dock users can install `rmvdesi.obsidian-prism-v1.0.9.zip` directly from Release assets.
  - **免 `.exe` CLI 安装与 AGY Dock 插件包**：在严格杀软环境下可跳过 `.exe` 安装包，直接使用 `npm run install:plugin`（零二进制、需 Node.js >= 22）；AGY Dock 托管用户可直接使用本版 Release 附件 `rmvdesi.obsidian-prism-v1.0.9.zip`。

---

### English Summary

#### Unified Prism Dock (`Ch20`), Wallpaper Promotion (`Ch7`) & Official DLC Ecosystem
- **Unified Right-Hand Prism Dock (`Ch20 prismDock`) & Memory-Backed Dual-Column Home Studio ([PR #287](https://github.com/RMvdesi/obsidian-prism/pull/287), [PR #325](https://github.com/RMvdesi/obsidian-prism/pull/325), [PR #344](https://github.com/RMvdesi/obsidian-prism/pull/344), [PR #358](https://github.com/RMvdesi/obsidian-prism/pull/358))**:
  - Introduces a Shadow DOM workbench docked on the right edge (`380–560px` drag-resizable, `1–6` shortcuts, 9-locale pill reflow, and automatic `WebContentsView` / `.agy-sheet` Flex-Yield avoidance) organized into 3 core tabs and 3 hideable modules with instant toggle + 6s Undo toast, while retiring new features in legacy `settings-panel.js` (`Ch9`).
  - Fixes overlay titlebar `no-drag` lockups ([#323](https://github.com/RMvdesi/obsidian-prism/issues/323)), macOS/Windows pinned top-inset and `toggle-aux-sidebar` right-slot yielding, Pin/Unpin `4px` vertical jumps, and card-header `20px` shift ([PR #357](https://github.com/RMvdesi/obsidian-prism/pull/357)), plus `language="auto"` host `<html lang>` short-circuiting ([#349](https://github.com/RMvdesi/obsidian-prism/issues/349)) and `external` theme passthrough (`data-ag-cs-palette="host"` in light/dark modes, [#373](https://github.com/RMvdesi/obsidian-prism/issues/373)).
  - Upgrades Home Studio with remembered compact/expanded dual-column layout (`520x466px <-> 768x466px`, unified 6-KPI height alignment with paired `5h`/`weekly` quota pools), workspace-less local session verification ([PR #336](https://github.com/RMvdesi/obsidian-prism/pull/336)), and clear "Archived & Deleted" labels ([PR #285](https://github.com/RMvdesi/obsidian-prism/pull/285) / [#256](https://github.com/RMvdesi/obsidian-prism/issues/256)).
- **Dual Light Theme Porcelain Refinement & Overlay Polish ([#356](https://github.com/RMvdesi/obsidian-prism/issues/356))**:
  - Refined `Daylight Crystal` (`crystal`) and `Warm Alabaster` (`alabaster`) multi-step porcelain surface craft, Prism Dock light-mode hierarchy, borderless light-theme vertical context vial framing (`.pv-well`), and eliminated light+`soft` rounded overlay menu double borders ([#356](https://github.com/RMvdesi/obsidian-prism/issues/356)).
- **Promoted Wallpaper Mode (`Ch7`) & Official DLC Paradigm (`src/dlc/dlc-paradigm.mjs`)**:
  - Consolidates local images/videos and Steam static/video/web wallpapers under `Gallery | Optics | Scene` with deep obsidian Mica softening (decoupled from `.ag-cs-home-panel`, [#350](https://github.com/RMvdesi/obsidian-prism/issues/350)), fullscreen ripple suppression, and top-menu stacking fixes ([PR #362](https://github.com/RMvdesi/obsidian-prism/pull/362)).
  - Ships an allowlisted DLC framework with 1:1 ZIP integrity verification, multi-version SHA-256 trust roots, symmetric uninstall, and two official packs: `wallpaper-scene-engine` (native WGC live stage with throttled capture/encoding) and `periodic-keyboard-3d` (`0 B` in core bundles when uninstalled).

#### Antigravity `v2.37.0`–`v2.39.0` Compatibility & 7 New On-Demand Channels
- **Antigravity `v2.37.0` / `v2.38.0` / `v2.39.0` Compatibility**:
  - Updates centralized `src/compat/host-selectors.cjs` for drifted anchors, retires legacy brand-path injections in favor of native `model-selector-icon` SVG glyphs, aligns `v2.38.0` compact snow ridges ([#348](https://github.com/RMvdesi/obsidian-prism/issues/348)) and frosted overlays ([#283](https://github.com/RMvdesi/obsidian-prism/issues/283)), and adds Turkish `Görünüm` / `data-prism-anchor="appearance"` settings mounting ([#207](https://github.com/RMvdesi/obsidian-prism/issues/207)).
  - Ships full `Antigravity v2.39.0` compatibility: tolerates missing `retrieveUserQuotaSummary` and locates paired `core.cloudCodeService.retrieveUserQuotaSummary(boolean)` via React Fiber (`WeakMap`-cached, isolated from remote contexts, [PR #386](https://github.com/RMvdesi/obsidian-prism/pull/386)) plus `quotaInfo.window` / `>12h` weekly fallback ([#372](https://github.com/RMvdesi/obsidian-prism/issues/372), [#374](https://github.com/RMvdesi/obsidian-prism/issues/374), [#383](https://github.com/RMvdesi/obsidian-prism/issues/383), [PR #377](https://github.com/RMvdesi/obsidian-prism/pull/377)), fixes `Forked from` 29px banner overflow on `.agy-scroll-bottom` ([PR #376](https://github.com/RMvdesi/obsidian-prism/pull/376)), restores immediate Orchestrator crystal slider styling (`_syP()`) and `26px` knob ([PR #380](https://github.com/RMvdesi/obsidian-prism/pull/380) / [#369](https://github.com/RMvdesi/obsidian-prism/issues/369)), unblocks external telemetry bars ([PR #368](https://github.com/RMvdesi/obsidian-prism/pull/368)), and aligns AI test timeouts (`60s`, [#366](https://github.com/RMvdesi/obsidian-prism/issues/366)).
- **7 Newly Integrated On-Demand Modules (`0 B` when `off`)**:
  - `Ch18 sidePanelVtabs` ([PR #104](https://github.com/RMvdesi/obsidian-prism/pull/104) / [PR #331](https://github.com/RMvdesi/obsidian-prism/pull/331), default `off` with Chrome-style single toggle & semantic collapsed icons), `Ch19 customAssets` ([PR #185](https://github.com/RMvdesi/obsidian-prism/pull/185) global UI fonts & live `custom.css`), `Ch22 visualAccents` (on-demand user message bubble styles `prism`/`aura` and duotone flat permission icons `duotone`, `0 B` default when `classic`/`off`), `Ch23 promptEnhancer` ([PR #118](https://github.com/RMvdesi/obsidian-prism/pull/118) / [PR #303](https://github.com/RMvdesi/obsidian-prism/pull/303)), `Ch24 contextGuard` ([PR #141](https://github.com/RMvdesi/obsidian-prism/pull/141) automatic `/compact` protection), `Ch25 composerDrafts` (cross-restart Lexical draft safety, [#260](https://github.com/RMvdesi/obsidian-prism/issues/260)), `Ch26 hostPerf` (300Hz host performance accelerator), plus lazy `mascotBond` Progression Codex ([PR #204](https://github.com/RMvdesi/obsidian-prism/pull/204)), independent `Ch6 inlineDiff` toggle ([PR #300](https://github.com/RMvdesi/obsidian-prism/pull/300)), `batterySaver` ([#315](https://github.com/RMvdesi/obsidian-prism/issues/315)), and Chat per-mode `Pure`/`Spark` instructions ([PR #320](https://github.com/RMvdesi/obsidian-prism/pull/320)).

#### Telemetry Accuracy, 0ms Translation, 300Hz Performance & Security Hardening
- **Telemetry Accuracy, `daemon/*.json` Discovery & `/btw` Prefix Slicing ([PR #361](https://github.com/RMvdesi/obsidian-prism/pull/361), [PR #363](https://github.com/RMvdesi/obsidian-prism/pull/363), [PR #377](https://github.com/RMvdesi/obsidian-prism/pull/377))**:
  - Eliminated the ~7.2s main-thread stall caused by uncached `GetCascadeTrajectory` reloads via `PeekContextState` alignment, explicit-baseline preflight, single-spawn Windows `tasklist.exe` memory probing, and immediate live upgrades from degraded snapshots.
  - Added `daemon/*.json` + loopback `ANTIGRAVITY_LS_ADDRESS` / `ANTIGRAVITY_CSRF_TOKEN` discovery with strict OS PID-port ownership checks (refusing unverified or foreign-PID ports), unified `/btw` (`ephemeralFork`) prefix slicing across both `renderer-proxy` and HTTP direct `daemon-json` with stale-cache self-healing, displayed `routedModel` & real gray-route indicator (`⚡` pill, avoiding sticky `used_claude` false alarms) alongside a clickable Latest/Avg cache hit rate toggle ([#365](https://github.com/RMvdesi/obsidian-prism/issues/365)), and fixed post-compaction `sampledAt` locks ([#352](https://github.com/RMvdesi/obsidian-prism/issues/352)).
- **Pre-Paint 0ms Translation, 300Hz Relief & Focus/Scroll Ergonomics**:
  - Eliminated thought/tool-step/title English FOUC via pre-paint microtask `thought-fast-cache` hydration and three dedicated LRU pools; preserved custom AI relay base URLs without forced `/v1` ([#347](https://github.com/RMvdesi/obsidian-prism/issues/347)) and routed Sidecar HTTP through system/manual proxies with Fake-IP auto-mode support ([#304](https://github.com/RMvdesi/obsidian-prism/issues/304)).
  - Added `strictInputFocus` anti-steal guards, deterministic `View Usage` / `Orchestrator L2` submenu dismissal ([PR #311](https://github.com/RMvdesi/obsidian-prism/pull/311), [PR #295](https://github.com/RMvdesi/obsidian-prism/pull/295)), Windows middle-mouse hold/cruise autoscroll, fractional-DPI mascot pixel snapping & airborne blur recovery ([PR #371](https://github.com/RMvdesi/obsidian-prism/pull/371)), composer Y-axis geometry invalidation, bottom ambient rim reflection, and isolated `ag-th-sw` HiDPI theme transitions ([PR #359](https://github.com/RMvdesi/obsidian-prism/pull/359)).
- **Idle Ambient Aura Motion (`conv-aura`, [#213](https://github.com/RMvdesi/obsidian-prism/issues/213)) & Winter Holiday Optical Rework**:
  - Restored gentle low-frequency dual-harmonic idle micro-motion in `conv-aura` under `balanced` / `quality` foreground focus while keeping strict `0fps` deep sleep on blur or `performance` mode ([#213](https://github.com/RMvdesi/obsidian-prism/issues/213)).
  - Reworked the native holiday frost overlay rescue and zero-FPS background pause, persistent composer typing snow-shedding (`holiday-snow-enhancer.js`, 128-particle ring-buffered pool with CJK IME `compositionend` triggers), **Clawd pixel winter outfit** (`mascot-winter-decor.js`: red/white knit hat, warm red-gold scarf, and shell/claw snow dust), and 2.5D companion directional & silhouette backlighting (`dual-mascot-rig.js`, `0` extra `rAF`s).
- **Cross-Platform Storage Guard, Security Hardening & CI Parity**:
  - Added macOS `memory_pressure -Q` / `Pages purgeable` / kernel pressure & Linux `MemAvailable` probes suppressing mild standalone `os-free-low` banners ([PR #333](https://github.com/RMvdesi/obsidian-prism/pull/333), [PR #381](https://github.com/RMvdesi/obsidian-prism/pull/381)), Windows two-stage targeted `tasklist` exit checks ([PR #352](https://github.com/RMvdesi/obsidian-prism/pull/352) / [#351](https://github.com/RMvdesi/obsidian-prism/issues/351)), macOS `sidecar_sdk` orphan exemption + POSIX rescue relaunch ([PR #346](https://github.com/RMvdesi/obsidian-prism/pull/346) / [#343](https://github.com/RMvdesi/obsidian-prism/issues/343)), and Windows Sidecar `WATCHER_REQUIRED_WIN32_SIDECAR` fast-fail ([PR #206](https://github.com/RMvdesi/obsidian-prism/pull/206)).
  - Resolved 25+ CodeQL alerts, switched CI/Release to SignPath `@v3.2` two-step signing, permitted trusted Windows `~/.gemini/{config,antigravity,antigravity-cli}` junctions ([PR #364](https://github.com/RMvdesi/obsidian-prism/pull/364)) and macOS `/var` root symlinks while keeping strict fail-closed containment, stripped UTF-8 BOM from `config.json` ([PR #211](https://github.com/RMvdesi/obsidian-prism/pull/211)), and capped `npm test` concurrency (`--test-concurrency=4`, [PR #385](https://github.com/RMvdesi/obsidian-prism/pull/385)).

---

### 中文更新摘要

#### 统一右侧 Prism Dock 工作台（`Ch20`）、壁纸转正（`Ch7`）与官方 DLC 生态
- **右侧统一可隐藏 Prism Dock 工作台（`Ch20 prismDock`）与记忆式双栏 Home Studio（[PR #287](https://github.com/RMvdesi/obsidian-prism/pull/287)、[PR #325](https://github.com/RMvdesi/obsidian-prism/pull/325)、[PR #344](https://github.com/RMvdesi/obsidian-prism/pull/344)、[PR #358](https://github.com/RMvdesi/obsidian-prism/pull/358)）**：
  - 推出右侧贴边 Shadow DOM 统一工作台（支持 `380–560px` 拖拽调宽、`1–6` 快捷键、9 语自适应胶囊换行及原生预览窗口 Flex-Yield 自动避让），收拢为 3 项核心页签与 3 项支持即时隐藏/6 秒撤销的拓展模块；同步冻结旧版 `settings-panel.js`（`Ch9`）。
  - 修复覆盖态锁死标题栏拖动（[#323](https://github.com/RMvdesi/obsidian-prism/issues/323)）、Windows/macOS 固定顶距与右上 `toggle-aux-sidebar` 按钮避让、Pin/Unpin `4px` 垂直跳动及卡片头 `20px` 防跳动（[PR #357](https://github.com/RMvdesi/obsidian-prism/pull/357)），修复 `language="auto"` 被宿主 `<html lang="en">` 短路（[#349](https://github.com/RMvdesi/obsidian-prism/issues/349)）以及浅色/暗色模式下外部主题透明穿透（`data-ag-cs-palette="host"`，[#373](https://github.com/RMvdesi/obsidian-prism/issues/373)）。
  - Home Studio 升级为**统一 6-KPI 等高对齐且集成 `5h`/`weekly` 双窗口配额池**的记忆式紧凑/双栏展开切换（`520×466px ↔ 768×466px`）、修复无工作区本地会话作用域与重子代理挤占（[PR #336](https://github.com/RMvdesi/obsidian-prism/pull/336)），并将历史用量标签正名为「已归档与已删除」（[PR #285](https://github.com/RMvdesi/obsidian-prism/pull/285) / [#256](https://github.com/RMvdesi/obsidian-prism/issues/256)）。
- **双浅色主题瓷感精修与浮层优化（[#356](https://github.com/RMvdesi/obsidian-prism/issues/356)）**：
  - 精修 `Daylight Crystal`（白昼冷晶）与 `Warm Alabaster`（暖白画册）多阶瓷白表面层级及 Prism Dock 浅色质感，移除浅色竖直上下文试管（`.pv-well`）外框实现无边框悬浮，并消除浅色 + `soft` 圆角组合下浮层菜单的双重边框（[#356](https://github.com/RMvdesi/obsidian-prism/issues/356)）。
- **Wallpaper 转正（`Ch7`）与混合双轨官方 DLC 体系（`src/dlc/dlc-paradigm.mjs`）**：
  - 将本地静/动态壁纸与 Steam 静/动态/网页壁纸统一收纳至 `Gallery | Optics | Scene` 三段结构，落地深黑曜石毛玻璃柔化（解耦首页卡片防拉伸，[#350](https://github.com/RMvdesi/obsidian-prism/issues/350)）、激活壁纸自动压制全屏波纹及顶部菜单叠层修复（[PR #362](https://github.com/RMvdesi/obsidian-prism/pull/362)）。
  - 上线严格白名单校验、1:1 ZIP 完整性与多版本 SHA-256 信任根校验的可安装/可卸载官方 DLC 框架，首批推出 `wallpaper-scene-engine`（WGC 实时场景引擎 + 限帧降载）与 `periodic-keyboard-3d`（未安装时主包 `0 B`）。

#### Antigravity `v2.37.0`–`v2.39.0` 全方位兼容与 7 项全新按需通道
- **Antigravity `v2.37.0` / `v2.38.0` / `v2.39.0` 全栈兼容**：
  - 跟进宿主锚点漂移更新集中式选择器真源 `src/compat/host-selectors.cjs`，全面改用原生 `model-selector-icon` 彩色图标（削减主包体积），对齐 `v2.38.0` 紧凑输入框下雪顶脊（[#348](https://github.com/RMvdesi/obsidian-prism/issues/348)）与雪雾层（[#283](https://github.com/RMvdesi/obsidian-prism/issues/283)），并根治土耳其语宿主汉化设置挂载（[#207](https://github.com/RMvdesi/obsidian-prism/issues/207)）。
  - 完整护航 `Antigravity v2.39.0`：兼容缺失 `retrieveUserQuotaSummary` 并通过配对 React Fiber（`WeakMap` 缓存且隔离远端窗口，[PR #386](https://github.com/RMvdesi/obsidian-prism/pull/386)）调用 `core.cloudCodeService.retrieveUserQuotaSummary(boolean)` 与 `quotaInfo.window` / `>12h` 周配额识别（[#372](https://github.com/RMvdesi/obsidian-prism/issues/372)、[#374](https://github.com/RMvdesi/obsidian-prism/issues/374)、[#383](https://github.com/RMvdesi/obsidian-prism/issues/383)、[PR #377](https://github.com/RMvdesi/obsidian-prism/pull/377)），修复 `Forked from` 横幅把回底按钮顶入输入框（[PR #376](https://github.com/RMvdesi/obsidian-prism/pull/376)），修复 Orchestrator 水晶滑条首次挂载即时同步与 `26px` 旋钮（[PR #380](https://github.com/RMvdesi/obsidian-prism/pull/380) / [#369](https://github.com/RMvdesi/obsidian-prism/issues/369)），解除第三方遥测栏误屏蔽（[PR #368](https://github.com/RMvdesi/obsidian-prism/pull/368)）并统一 AI 测试超时至 `60s`（[#366](https://github.com/RMvdesi/obsidian-prism/issues/366)）。
- **7 项全新按需开启通道（关闭态 `0 B` 零注入）**：
  - `Ch18 sidePanelVtabs`（右栏纵向标签轨，出厂默认 `off` 按需启用，[PR #104](https://github.com/RMvdesi/obsidian-prism/pull/104) / [PR #331](https://github.com/RMvdesi/obsidian-prism/pull/331)）、`Ch19 customAssets`（全局 UI 字体与 `custom.css` 热重载，[PR #185](https://github.com/RMvdesi/obsidian-prism/pull/185)）、`Ch22 visualAccents`（按需用户气泡质感 `prism`/`aura` 与双色扁平权限图标 `duotone`，默认 `classic` + `off` 时 `0 B`）、`Ch23 promptEnhancer`（AI 提示词增强，[PR #118](https://github.com/RMvdesi/obsidian-prism/pull/118) / [PR #303](https://github.com/RMvdesi/obsidian-prism/pull/303)）、`Ch24 contextGuard`（上下文自动 `/compact` 守卫，[PR #141](https://github.com/RMvdesi/obsidian-prism/pull/141)）、`Ch25 composerDrafts`（跨重启输入框草稿保护，[#260](https://github.com/RMvdesi/obsidian-prism/issues/260)）、`Ch26 hostPerf`（300Hz 宿主性能加速），外加桌宠羁绊图鉴 `mascotBond`（[PR #204](https://github.com/RMvdesi/obsidian-prism/pull/204)）、`inlineDiff` 独立开关（[PR #300](https://github.com/RMvdesi/obsidian-prism/pull/300)）、省电守卫 `batterySaver`（[#315](https://github.com/RMvdesi/obsidian-prism/issues/315)）与 Chat `Pure`/`Spark` 分模式自定义指令（[PR #320](https://github.com/RMvdesi/obsidian-prism/pull/320)）。

#### 遥测精准防假死、0ms 翻译直贴、300Hz 流畅交互与安全加固
- **遥测 7.2 秒假死根治、`daemon/*.json` 发现与 `/btw` 独立计费（[PR #361](https://github.com/RMvdesi/obsidian-prism/pull/361)、[PR #363](https://github.com/RMvdesi/obsidian-prism/pull/363)、[PR #377](https://github.com/RMvdesi/obsidian-prism/pull/377)）**：
  - 拉平本地长会话 `PeekContextState` 与缓存基线，彻底消除每 ~7.2 秒穿透重拉大轨迹引发的主线程假死，合并 Windows `tasklist.exe` 进程采样，并支持本地降级快照在元数据就绪后首帧即时升级为实时数据。
  - 新增 `daemon/*.json` 与回环 `ANTIGRAVITY_LS_ADDRESS` / `ANTIGRAVITY_CSRF_TOKEN` 发现并严格校验 OS PID-端口归属（拒绝跨进程借口或未验证端口凭据直连），打通 `renderer-proxy` 与 HTTP 直连 `daemon-json` 的 `/btw`（`ephemeralFork`）前缀切片与旧缓存自动自愈，新增 `routedModel` 与灰路由微标（`⚡` 徽标，消除 `used_claude` 历史误报粘滞）及支持点击切换的单次（Latest）/平均（Avg）缓存命中率指标（[#365](https://github.com/RMvdesi/obsidian-prism/issues/365)），并修复压缩后 `sampledAt` 空锁（[#352](https://github.com/RMvdesi/obsidian-prism/issues/352)）。
- **Paint 前 0ms 零闪屏翻译、300Hz 减负与交互人体工学**：
  - 为思考块、工具步骤摘要、面包屑及标题接入 Paint 前 `<=1.5ms` 微任务直贴通道与三池独立预热；保留自定义 AI 中转完整路径不强拼 `/v1`（[#347](https://github.com/RMvdesi/obsidian-prism/issues/347)），支持 Sidecar 代理栈与 TUN Fake-IP 自动模式（[#304](https://github.com/RMvdesi/obsidian-prism/issues/304)）。
  - 落地 `strictInputFocus` 防抢焦、`View Usage` / `Orchestrator L2` 子菜单确定性收口（[PR #311](https://github.com/RMvdesi/obsidian-prism/pull/311)、[PR #295](https://github.com/RMvdesi/obsidian-prism/pull/295)）、Windows 鼠标中键防卡死双模滚屏、桌面双宠非整数 DPI 像素对齐与悬空失焦物理兜底（[PR #371](https://github.com/RMvdesi/obsidian-prism/pull/371)）、输入框 Y 轴几何缓存失效、卡片底边借光棱镜以及隔离 `ag-th-sw` HiDPI 主题切换（[PR #359](https://github.com/RMvdesi/obsidian-prism/pull/359)）。
- **对话流空闲微动效（`conv-aura`，[#213](https://github.com/RMvdesi/obsidian-prism/issues/213)）、冬季雪景彩蛋重构与桌宠 2.5D 光影**：
  - 在 `balanced` / `quality` 前台聚焦下恢复 `conv-aura` 低频双谐波轻柔空闲微动效，同时在失焦或 `performance` 档严格保持 `0fps` 深度休眠（[#213](https://github.com/RMvdesi/obsidian-prism/issues/213)）。
  - 重构原生冬季霜冻覆盖层透出救援与后台 `0fps` 冻结机制，上线持久化输入框打字落雪粒子池（`holiday-snow-enhancer.js`，128 粒子环形池，兼容中日韩 IME `compositionend` 触发）、**Clawd 像素冬日装扮**（`mascot-winter-decor.js`：红白针织圣诞帽、暖红金纹围巾及壳/钳积雪），以及 2.5D 桌宠方向性环境光与背光轮廓边缘光（`dual-mascot-rig.js`，零额外 `rAF`）。
- **跨平台存储守卫、安全红线与工程稳态**：
  - 接入 macOS `memory_pressure -Q` / `Pages purgeable` / 内核压力分级与 Linux `MemAvailable`，抑制孤立温和 `os-free-low` 闲时横幅（[PR #333](https://github.com/RMvdesi/obsidian-prism/pull/333)、[PR #381](https://github.com/RMvdesi/obsidian-prism/pull/381)）；上线 Windows 两阶段定向 `tasklist` 退出检测（[PR #352](https://github.com/RMvdesi/obsidian-prism/pull/352) / [#351](https://github.com/RMvdesi/obsidian-prism/issues/351)）、macOS `sidecar_sdk` 豁免与 POSIX 救援重启（[PR #346](https://github.com/RMvdesi/obsidian-prism/pull/346) / [#343](https://github.com/RMvdesi/obsidian-prism/issues/343)）以及 Windows Sidecar 无 Watcher 快速失败（[PR #206](https://github.com/RMvdesi/obsidian-prism/pull/206)）。
  - 清零 25+ 项 CodeQL 安全告警，上线 SignPath `@v3.2` 两步双签，按规则安全放行 Windows `~/.gemini/{config,antigravity,antigravity-cli}` 受信任目录 Junction（[PR #364](https://github.com/RMvdesi/obsidian-prism/pull/364)）与 macOS `/var` 系统根软链，剥除 `config.json` UTF-8 BOM（[PR #211](https://github.com/RMvdesi/obsidian-prism/pull/211)），并将 `npm test` 文件并发限制为 4（[PR #385](https://github.com/RMvdesi/obsidian-prism/pull/385)）。

---

### Acknowledgements / 社区致谢（Community Credits）

- Heartfelt thanks to every community contributor and diagnostician who shaped **Obsidian Prism `v1.0.9`** (all merged PR authors carry `Co-authored-by` attribution and are permanently credited in [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md)):
  - **Code Contributors (PRs)**: **[@beihuNF](https://github.com/beihuNF)**, **[@OyatsuSuki](https://github.com/OyatsuSuki)**, **[@Gruu6y](https://github.com/Gruu6y)**, **[@zzirui321-rgb](https://github.com/zzirui321-rgb)**, **[@Aflydream](https://github.com/Aflydream)**, **[@DDykarc](https://github.com/DDykarc)**, **[@AaronWu77](https://github.com/AaronWu77)**, **[@orbitoo](https://github.com/orbitoo)**, **[@tone-leh](https://github.com/tone-leh)**, **[@Antonioxv](https://github.com/Antonioxv)**, **[@SednaMi](https://github.com/SednaMi)**, **[@TheSixPasserby](https://github.com/TheSixPasserby)**, **[@WANGSHUISHUI2725](https://github.com/WANGSHUISHUI2725)**, **[@Chil1T](https://github.com/Chil1T)**, **[@Yaniuan](https://github.com/Yaniuan)**, **[@Smoke-Holmes01](https://github.com/Smoke-Holmes01)**, **[@changjun-zheng](https://github.com/changjun-zheng)**, **[@KitaHare](https://github.com/KitaHare)**, **[@Kaankrby](https://github.com/Kaankrby)**, **[@quantai1314](https://github.com/quantai1314)**, **[@AndrewHCL-ktn](https://github.com/AndrewHCL-ktn)**, **[@Zoe-spec-max](https://github.com/Zoe-spec-max)**, **[@shenjack69-hue](https://github.com/shenjack69-hue)**, **[@fjl-gj](https://github.com/fjl-gj)**, **[@xxTvTxx](https://github.com/xxTvTxx)**, **[@CJstate](https://github.com/CJstate)**, **[@StockRabbit](https://github.com/StockRabbit)**, **[@Spavvvv](https://github.com/Spavvvv)**, **[@LOKOP10](https://github.com/LOKOP10)**, **[@pan11123](https://github.com/pan11123)**, **[@whitenew1610-max](https://github.com/whitenew1610-max)**, **[@gaozige81-cyber](https://github.com/gaozige81-cyber)**, **[@Stellarznith](https://github.com/Stellarznith)**, **[@ethanhe-036](https://github.com/ethanhe-036)**, **[@weltzk325](https://github.com/weltzk325)**, **[@mrxYan6](https://github.com/mrxYan6)**, **[@Laz1do](https://github.com/Laz1do)**, and **[@PeterNiu7403](https://github.com/PeterNiu7403)**.
  - **Issue Reporters & Diagnostics Partners**: **[@ColorTR](https://github.com/ColorTR)**, **[@palering](https://github.com/palering)**, **[@Alexa-Lin](https://github.com/Alexa-Lin)**, **[@wysxxx](https://github.com/wysxxx)**, **[@JonathanLJH](https://github.com/JonathanLJH)**, **[@minh282906](https://github.com/minh282906)**, **[@mlpoki](https://github.com/mlpoki)**, **[@neavo](https://github.com/neavo)**, **[@LendLord](https://github.com/LendLord)**, **[@xiaonn232](https://github.com/xiaonn232)**, **[@zherta](https://github.com/zherta)**, **[@w4230213](https://github.com/w4230213)**, **[@wmy5555](https://github.com/wmy5555)**, **[@4mrco](https://github.com/4mrco)**, **[@ouztunga](https://github.com/ouztunga)**, **[@Asaka-RUM](https://github.com/Asaka-RUM)**, **[@zengas7](https://github.com/zengas7)**, **[@WilliamK7](https://github.com/WilliamK7)**, **[@aethomancyccc](https://github.com/aethomancyccc)**, **[@Boooil](https://github.com/Boooil)**, **[@WILLELLIW](https://github.com/WILLELLIW)**, **[@octpeach](https://github.com/octpeach)**, and **[@18678815113](https://github.com/18678815113)**.

## [1.0.8] - 2026-11-29

> **Obsidian Prism `v1.0.8` (Stable)** consolidates all `v1.0.8-beta.1` through `v1.0.8-beta.6` milestones together with final release stabilization: a **default pure-DOM 2D Flat Periodic Model Picker (`Ch8`, -80%+ payload, 0 resident WebGL2) with selectable 3D Keyboard Mode**, **full-stack Class-A 300Hz zero-degradation performance engineering & tiered `localStorage` (`1.44 MB -> 68.7 KB`) + IndexedDB storage**, **microkernel architecture (17 on-demand channels `Ch2–Ch17`, `Ch1 < 390 KB`)**, **9 first-class UI languages with English-primary docs & language hot-switch sync**, **AGY Dock managed plugin packaging (`rmvdesi.obsidian-prism-v1.0.8.zip`)**, **4-layer zero-risk `language_server` memory governance**, **native Linux support**, **four-species pixel companions & 3D Parallax Obsidian Star Tavern Pixel Stage**, **Antigravity `v2.34–v2.36` compatibility**, **10.5x faster Kaspersky-clean installers**, and **35+ absorbed community PRs**.
>
> **Obsidian Prism `v1.0.8` 正式版**汇总 `v1.0.8-beta.1` 至 `v1.0.8-beta.6` 全部能力与发版收口打磨：默认启用 **纯 DOM 2D 扁平元素周期表模型选择器（`Ch8` 载荷降幅超 80%、0 常驻 WebGL2）并保留可选 3D 机械键盘模式**、**全链路 A 类 300Hz 无损性能根治与 `localStorage`（`1.44 MB -> 68.7 KB`）+ IndexedDB 分级存储**、**声明式微内核架构（`Ch2–Ch17` 17 条按需通道，`Ch1 < 390 KB`）**、**英文主站点与全栈 9 语种补齐及语言热切换同步**、**AGY Dock 官方托管插件包（`rmvdesi.obsidian-prism-v1.0.8.zip`）**、**4 层零风控 `language_server` 内存治理**、**完整 Linux 原生支持**、**四物种像素桌宠与 3D 视差黑曜石星辰酒馆像素舞台**、**Antigravity `v2.34–v2.36` 全方位兼容**、**卡巴斯基零误报 10.5x 安装提速**，以及 **35+ 项社区 PR 深度融合与安全加固**。
>
> **Design Provenance & License Notice / 3D 元素周期表协议归属说明**：The Channel 8 3D periodic-table model picker integrated in this release originates from the author's separate design study repository **[RMvdesi/prism-periodic-console](https://github.com/RMvdesi/prism-periodic-console)** (`All Rights Reserved`) and is implemented and released here by the original author under `obsidian-prism`'s **GPL-3.0** license.
> *本版包含基于原作者另一仓库 [RMvdesi/prism-periodic-console](https://github.com/RMvdesi/prism-periodic-console)（该设计稿仓库采用 `All Rights Reserved`）视觉与交互方案在本仓库独立集成实现的 Channel 8 元素周期表模块，并按 `obsidian-prism` 的 **GPL-3.0** 协议开源发布。*

### Upgrade & Installation Notes / 升级与安装温馨提示

- **Seamless Upgrade from `v1.0.7` or `v1.0.8-beta.1 ~ beta.6`**: Standalone installer users can upgrade seamlessly via in-app update or by running the new `v1.0.8` installer directly over the existing installation—your `config.json`, `custom.css`, `wallpapers/`, `project-partitions.json`, and telemetry archives are strictly preserved.
  - **独立安装包用户**：从 `v1.0.7` 或 `v1.0.8-beta.1 ~ beta.6` 可通过设置面板自动/一键升级或直接运行新版安装包覆盖升级，所有用户配置、自定义样式、壁纸与归档账本均完整保留。
- **Git Source Users**: Run `git pull --ff-only` (or click Sync in **Settings → About**) and **restart Antigravity once** so the updated `v1.0.8` background daemon and `src/**` modules take over cleanly (the daemon also includes hot-upgrade ESM drift detection and graceful self-restart, [#187](https://github.com/RMvdesi/obsidian-prism/issues/187) / [PR #194](https://github.com/RMvdesi/obsidian-prism/pull/194)).
  - **Git 源码安装用户**：执行 `git pull`（或在设置页点击同步）后**重启一次 Antigravity** 即可让新版后台守护进程与全量模块平滑接管（内置热升级 ESM 漂移自检测与优雅自启重启）。
- **Zero-`.exe` CLI Alternative & AGY Dock Package**: For strict endpoint antivirus environments (e.g., Kaspersky), skip the C# `.exe` installer and deploy directly from source with zero binaries via `npm run install:plugin` (`node tools/install-plugin.cjs --install`, Node.js >= 22 required). Managed AGY Dock users can install `rmvdesi.obsidian-prism-v1.0.8.zip` directly from Release assets.
  - **免 `.exe` CLI 安装与 AGY Dock 插件包**：在严格杀软环境下可跳过 `.exe` 安装包，直接使用 `npm run install:plugin`（`node tools/install-plugin.cjs --install`，零二进制、需 Node.js >= 22）；AGY Dock 托管用户可直接使用本版 Release 附件 `rmvdesi.obsidian-prism-v1.0.8.zip`。

### 2D Flat Periodic Model Picker (Default) & 3D Keyboard Mode (`Ch8`) / 默认 2D 扁平元素周期表与可选 3D 模式

- **Default Pure-DOM 2D Flat Periodic Model Picker ([#191](https://github.com/RMvdesi/obsidian-prism/issues/191))**:
  - Expands `periodicModelPicker` to a tri-state setting (`"standard" | "keyboard3d" | "off"`, defaulting to `"standard"` with backward-compatible legacy alias migration across `schema.cjs`, `ui-runtime.js`, `settings-panel.js`, `CdpClient.cs`, and `CdpClient.swift`).
  - Splits Channel 8 conditional bundling with an independent `periodicPicker2d` disk-cache slot: the default **2D Flat Periodic Picker** reduces Ch8 payload by **>80%** (`~160 KB vs ~831 KB`), spawns **0 resident WebGL2 contexts**, **0 AudioContexts**, and **0 continuous `rAF` loops**, while preserving live Orchestrator sub-model badges ([PR #157](https://github.com/RMvdesi/obsidian-prism/pull/157)), dynamic model visibility, native effort-slider click passthrough, composer top prism reflection mirroring, paired drawer transitions, 4-tier `motionLevel` linkage, obsidian mist tray, and astrolabe hover spotlight. Switch back to **3D Keyboard Mode** (`keyboard3d`) anytime in Settings with symmetric hot-switch teardown.
  - **默认 2D 扁平元素周期表（#191）**：将 `periodicModelPicker` 升级为三态（`standard | keyboard3d | off`，默认 `standard` 2D 扁平版并三端同步）；`Ch8` 按需分包使载荷锐减 **80%+**（0 常驻 WebGL2 / 0 AudioContext / 0 持续 rAF），保留实时 Orchestrator 徽标（PR #157）、4 档 `motionLevel` 联动、星盘悬停光斑、黑曜雾面托盘与冷启动点击穿透，并支持随时热切回 **3D 机械键盘模式**。

### 300Hz Zero-Degradation Performance & Tiered Storage (`Wave P3` + Class-A) / 300Hz 无损性能根治与分级存储

- **Zero-Reflow Hot Paths & Runtime Bus Zero-Amplification ([#151](https://github.com/RMvdesi/obsidian-prism/issues/151) · [#189](https://github.com/RMvdesi/obsidian-prism/issues/189) · [PR #120](https://github.com/RMvdesi/obsidian-prism/pull/120) · [PR #126](https://github.com/RMvdesi/obsidian-prism/pull/126) · [PR #127](https://github.com/RMvdesi/obsidian-prism/pull/127) · [PR #130](https://github.com/RMvdesi/obsidian-prism/pull/130) · [PR #138](https://github.com/RMvdesi/obsidian-prism/pull/138) · [PR #153](https://github.com/RMvdesi/obsidian-prism/pull/153) · [PR #180](https://github.com/RMvdesi/obsidian-prism/pull/180) · [PR #182](https://github.com/RMvdesi/obsidian-prism/pull/182) · [PR #188](https://github.com/RMvdesi/obsidian-prism/pull/188) · [PR #192](https://github.com/RMvdesi/obsidian-prism/pull/192) · [PR #193](https://github.com/RMvdesi/obsidian-prism/pull/193))**:
  - **Full Class-A 300Hz Engineering**: Keeps frosted glass (`backdrop-filter`), smooth GPU animations, and dual-screen background run indicators intact in default `balanced`/`quality` tiers, while lifting live mouse-sweep responsiveness from `92.7 fps (max 220.0ms)` to **`300.0 fps (max 3.6ms, 0% >4ms, 0 LongTasks)`** (Renderer CPU -69%, GPU -63%).
  - **Zero Runtime `:has()` / `universal-via-:is` / `*` Selectors**: Expands top-level `:is()` selectors at compile time (`230 → 0` `universal-via-:is`, `-85.93%` universal rules, `-58%–63%` `RecalcStyle`), eliminates all 15 `:has()` and 4 residual `*` selectors, decouples `win-blur` / `resizing` CSS gates to `data-ag-cs-blur-p` (eco-only) & direct leaf `[data-ag-cs-rz="1"]` (eliminating `35–88ms` full-page recalcs, [#189](https://github.com/RMvdesi/obsidian-prism/issues/189) / [PR #193](https://github.com/RMvdesi/obsidian-prism/pull/193)), isolates `overview-panel` `backdrop-filter` onto static `::before`, and removes residual whole-turn / `<pre>` `content-visibility: auto` outside the bottom 16 turns.
  - **Hot-Path Micro-Optimizations & Quiet-Idle Pruning**: Eliminates `84–111ms` hover long frames in `host-i18n-runtime.js`; isolates overlay menus in `#ag-prism-overlay-portal` (fixing `156ms` `<body>` invalidation); adds zero-regex `sse-delta-scanner.mjs` with `56ms` coalescing and `noThink` rejection cache ([PR #130](https://github.com/RMvdesi/obsidian-prism/pull/130)); tunes WebGL2/Canvas (`OffscreenCanvas` `ripple-worker.js`, `lmix()` + 3-channel TPDF anti-banding shader [PR #167](https://github.com/RMvdesi/obsidian-prism/pull/167), `TANH_LUT`, gradient caches, `0.5x` conv glow, `.cancel()` `opacity: 0.04` switch fix); prunes `dual-mascot-rig.js` quiet-sleep 10Hz evals with 0ms event wake-up; throttles `omni-client` `>=256` highlight pruning; and adds `dom-bus.replayRecords()` + `compile-cache-guard.mjs`.
  - **全栈 300Hz 无损性能优化**：默认档完整保留毛玻璃与 GPU 丝滑动画及双屏运行圈；鼠标扫过帧率从 `92.7 → 300.0 fps`（最大帧时 `220.0ms → 3.6ms`）；编译期展开顶层 `:is()`（`230 → 0`）、全仓清零 `:has()` 与 `*` 通用选择器、解耦 `win-blur` / `resizing` 根属性消除 `35–88ms` 重算（#189/PR #193）、消除 `host-i18n` `84–111ms` 悬停长帧、落地 WebGL2 `OffscreenCanvas` Worker 与线性光消色带（PR #167）、零正则同步 SSE 扫描器（PR #130）、`dual-mascot` 静默 10Hz 剪枝与 `0ms` 唤醒，以及版本化 RPC 缓存（`49 KB → 283 B`）。
- **Home Studio Tiered `localStorage` (`1.44 MB → 68.7 KB`) + IndexedDB Persistence**:
  - Extracts `src/runtime/home-studio-storage.js` implementing 6-tier `localStorage` compaction (`<= 72,000 chars / <80 KB`, cutting `1.44 MB → 68.7 KB`) + lossless `_cold` buckets + async **IndexedDB** full-ledger persistence and cold-start hydration + `cacheDirty` write guard, preserving 100% of [#40](https://github.com/RMvdesi/obsidian-prism/issues/40) historical/archived session token totals while keeping `Ch12` within `57,344 B`.
  - **Home Studio `localStorage` 分级瘦身 + IndexedDB**：将 `localStorage` 从 `1.44 MB` 压降至 `68.7 KB`（6 级压缩 + 无损冷桶），全量历史账本异步落盘 **IndexedDB** 并冷启动水合，100% 保留已删除/归档会话真实 Token 统计（#40）。
- **Low-End Hardware Auto-Adaptation & 60Hz VSync Calibration ([#95](https://github.com/RMvdesi/obsidian-prism/issues/95) · [#123](https://github.com/RMvdesi/obsidian-prism/issues/123) · [PR #126](https://github.com/RMvdesi/obsidian-prism/pull/126))**:
  - Adds read-only zero-AV-risk hardware detection across JS / Windows C# / macOS Swift to auto-select `performance` mode on low-end devices, plus 3-tier `performanceMode` (`balanced` / `performance` / `quality`) and 60Hz VSync frame calibration.
  - **低配自适应与 60Hz VSync 校准**：三端零风控只读硬件探测自动匹配省电档，新增三档 `performanceMode` 并修复 60Hz 半帧与 2D 降级 CPU 尖峰。

### Microkernel Architecture, AGY Dock Packaging & 17 On-Demand Channels / 微内核架构、AGY Dock 市场包与 17 按需通道

- **Layered Microkernel (`src/`) & 17 On-Demand Channels (`Ch2–Ch17`, `Ch1 < 390 KB`)**:
  - Decomposes `cdp.js` and `sidecars/daemon/main.mjs` into an acyclic `src/{config,utils,cdp,compat,compiler,channels,platform,runtime,security,daemon}` hierarchy with explicit `session-fsm.mjs` state machine, `host-selectors.cjs`, compile-time CSS flattening, and `src/utils/sync-manifest.cjs` (`src/**` completeness fix for online Git upgrades, [#134](https://github.com/RMvdesi/obsidian-prism/issues/134) / [PR #137](https://github.com/RMvdesi/obsidian-prism/pull/137)).
  - Registers all **17 on-demand channels (`Ch2–Ch17`)** in `src/channels/registry.cjs` (`0 B` compiled/injected/resident when off), including offloading `crystal-prism-core.js` to **Channel 14** (`effortSlider`) and keeping Channel 1 well below the `390,000 B` budget (`~378 KB`).
  - **声明式微内核与 17 按需通道**：完成 `src/` 单向无环分层与 `session-fsm.mjs` 状态机重构，统一 17 条按需通道注册（关闭态 0 编译/0 注入/0 内存）、迁移 `crystal-prism-core` 至 Ch14、修复老版 Git 在线升级漏拷 `src/**`（#134/PR #137），`Ch1` 主包体积压至 `~378 KB`。
- **AGY Dock Managed Plugin Package (`rmvdesi.obsidian-prism-v1.0.8.zip`)**:
  - Adds `scripts/agy-dock-entry.mjs`, `scripts/build-agy-dock-zip.mjs`, `test/agy-dock-zip.test.mjs`, and Release CI integration so stable releases automatically build, checksum (`SHA256SUMS.txt`), and publish `rmvdesi.obsidian-prism-v1.0.8.zip` for AGY Dock with zero host-shortcut modification, zero relaunch prompts, and clean `--daemon` / `--stop` lifecycle isolation.
  - **AGY Dock 官方市场插件包**：正式版自动构建并附带 SHA-256 校验发布 `rmvdesi.obsidian-prism-v1.0.8.zip`，提供完全由 AGY Dock 托管的 `--daemon` / `--stop` 隔离生命周期。
- **Sidebar Project Partitions (`Ch17 projectPartitions`, [PR #113](https://github.com/RMvdesi/obsidian-prism/pull/113))**:
  - Opt-in on-demand module (`0 B` when off) adding a 3-level project partition hierarchy with custom partition CRUD, native project menu integration, `project-partitions.json` atomic cross-restart persistence, and prototype-safe `Object.create(null)` hardening.
  - **侧栏三级项目分区（Ch17 `projectPartitions`，PR #113）**：默认关闭 0 开销，开启后支持自定义项目分区管理、原生菜单归类与跨重启原子持久化。

### Internationalization (English Home + 9 First-Class Locales) / 全面国际化（英文主场 + 全栈 9 语种）

- **English Primary Home & Full 9-Locale Completeness (`en`, `zh-CN`, `zh-TW`, `ja`, `ko`, `es`, `fr`, `de`, `tr`)**:
  - Promotes `README.md` to English primary home (with [`docs/README.zh-CN.md`](./docs/README.zh-CN.md) for Simplified Chinese) and bilingualizes community governance docs.
  - Adds **Turkish (`tr`)** as the 9th first-class locale ([PR #117](https://github.com/RMvdesi/obsidian-prism/pull/117), including `vendor/host-i18n/tr.json` with 4,763 exact + 406 patterns and `swarm-tr.json`) and completes **9-locale coverage** across all frontend UI modules (`P0-1~P1-6`), backend services, daemon guards, archive CLI, and installer self-check summary (`0` CJK characters in non-CJK locales).
  - Fixes Ch8 3D single-locale slice invalidation and aligns `Ch3/Ch8` `cfgSig` on live language hot-switching, alongside `0ms` v2.35/v2.36 tool-step localization, Base UI portal zero-flash sidebar localization ([PR #133](https://github.com/RMvdesi/obsidian-prism/pull/133)), scoped model-panel localization ([PR #145](https://github.com/RMvdesi/obsidian-prism/pull/145)), Swarm OOPIF pure-CDP localization ([#18](https://github.com/RMvdesi/obsidian-prism/issues/18)), and reversible native-English restoration.
  - **英文主站点与全 9 语种补齐/热切修复**：`README.md` 升级为英文主页（双语文档联动）；接入第 9 语种土耳其语（PR #117）并完成前端 UI、后台守护、归档 CLI 与安装自检全 9 语覆盖（非 CJK 零汉字）；修复 Ch8 3D 单语切片失效与 Ch3/Ch8 语言热切换 `cfgSig` 对齐；集成 0ms 工具步骤条与侧栏/Swarm 面板无损按需本地化。

### New Features, Visuals & Thought Translation / 新功能、桌面舞台、壁纸与思考翻译

- **Four-Species Pixel Companions, 11 Day/Night Habitat Props & 3D Parallax Obsidian Star Tavern Pixel Stage ([#109](https://github.com/RMvdesi/obsidian-prism/issues/109) · [#162](https://github.com/RMvdesi/obsidian-prism/issues/162) · [#175](https://github.com/RMvdesi/obsidian-prism/issues/175) · [PR #45](https://github.com/RMvdesi/obsidian-prism/pull/45) · [PR #111](https://github.com/RMvdesi/obsidian-prism/pull/111) · [PR #114](https://github.com/RMvdesi/obsidian-prism/pull/114) · [PR #152](https://github.com/RMvdesi/obsidian-prism/pull/152) · [PR #163](https://github.com/RMvdesi/obsidian-prism/pull/163) · [PR #178](https://github.com/RMvdesi/obsidian-prism/pull/178))**:
  - Adds **GPT White Dragon** & **DeepSeek Blue Whale** mascots, 11 day/night pixel habitat props with 3-layer zero-rAF GPU ambient lighting, and an on-demand WebGL2 **3D Parallax Obsidian Star Tavern Pixel Stage** in Channel 9 (`0x0` + context reclaim when closed); fixes mini-crab stacking/sprints, closed-eye `loaf`/`sleep` resting, click-to-wake, continuous typing write animation, and spatial home top-toolbar runway avoidance.
  - **四物种像素桌宠、11 款昼夜摆件与 3D 视差黑曜石星辰酒馆像素舞台**：新增白龙与蓝鲸桌宠、三层 GPU 环境光摆件及 Channel 9 按需星辰酒馆舞台，修复迷你蟹叠高与唤醒、长按打字书写与首页空间跑道避让。
- **Multi-Pane Split View, Conversation Matrix Ripple (`convRipple`), `homeGlow` Toggle, Custom Fonts & `ignoreReducedMotion` ([#62](https://github.com/RMvdesi/obsidian-prism/issues/62) · [#63](https://github.com/RMvdesi/obsidian-prism/issues/63) · [#98](https://github.com/RMvdesi/obsidian-prism/issues/98) · [#101](https://github.com/RMvdesi/obsidian-prism/issues/101) · [#149](https://github.com/RMvdesi/obsidian-prism/issues/149))**:
  - Full Split View support (1px sashes, per-pane telemetry/rim/effort/picker/thought-badge isolation, shared WebGL2 `convRipple` 4-tier backdrop); decouples standalone `homeGlow` toggle across all 56 `CONFIG_SCHEMA` keys and native clients; adds custom chat/code fonts (dropping `.xterm` `!important` overrides so built-in terminal box-drawing grid alignment stays intact, [#200](https://github.com/RMvdesi/obsidian-prism/issues/200)) and `ignoreReducedMotion`.
  - **多分屏隔离、对话页字符波纹、`homeGlow` 拆开关、自定义字体与 `ignoreReducedMotion`**：全面适配多栏分屏；解耦 `homeGlow` 与波纹开关；新增对话/代码自定义字体（移除 `.xterm` `!important` 覆写修复终端框线错位 #200）与忽略系统减少动画开关。
- **Video Wallpaper 403 Fix & `convOverlay` Scrim Slider ([#59](https://github.com/RMvdesi/obsidian-prism/issues/59) · [#165](https://github.com/RMvdesi/obsidian-prism/issues/165)) · Thought Translation & Prompt Suggester (`Ch11`) ([#184](https://github.com/RMvdesi/obsidian-prism/issues/184) · [PR #42](https://github.com/RMvdesi/obsidian-prism/pull/42) · [PR #88](https://github.com/RMvdesi/obsidian-prism/pull/88) · [PR #119](https://github.com/RMvdesi/obsidian-prism/pull/119) · [PR #139](https://github.com/RMvdesi/obsidian-prism/pull/139) · [PR #156](https://github.com/RMvdesi/obsidian-prism/pull/156))**:
  - Fixes dynamic MP4 video wallpaper 403 on `no-cors` `Sec-Fetch-Dest: video|image` while preserving loopback `Host` & 256-bit token checks; adds `convOverlay` (`0%..100%`) scrim slider; adds Google GTX ⇄ Bing dual-live free MT with UTF-16 surrogate-safe chunking, GPT-5/o-series `max_completion_tokens`, concise 9-locale English tool-summary prompts, `dirtyStyle` preset persistence, `scanTimer` bus deadlock fix + `4ms` slicing + `#184` v2.36.0 collapsed-thought 9-locale notice; adds Channel 11 Prompt Suggester (Beta) and dark horizon `prism`/`neon` aura presets ([PR #74](https://github.com/RMvdesi/obsidian-prism/pull/74)).
  - **视频壁纸 403 根治与蒙版滑块、双活思考翻译与 `Ch11`**：修复视频壁纸 403 并新增 `0%..100%` `convOverlay`；思考翻译落地 Google⇄Bing 双活、UTF-16 安全分块、GPT-5 适配、`scanTimer` 死锁修复与 `v2.36.0` 折叠提示（#184）。
- **Quota Cards, 47-Key Settings Export/Import Sync, Inline Diff & Sidebar Polish ([#146](https://github.com/RMvdesi/obsidian-prism/issues/146) · [#176](https://github.com/RMvdesi/obsidian-prism/issues/176) · [#196](https://github.com/RMvdesi/obsidian-prism/issues/196) · [PR #115](https://github.com/RMvdesi/obsidian-prism/pull/115) · [PR #172](https://github.com/RMvdesi/obsidian-prism/pull/172) · [PR #183](https://github.com/RMvdesi/obsidian-prism/pull/183) · [PR #197](https://github.com/RMvdesi/obsidian-prism/pull/197) · [PR #198](https://github.com/RMvdesi/obsidian-prism/pull/198))**:
  - Adds compact 5h/weekly quota chips, recalibrated `750px` `tok/s` breakpoints (#146), structured quota-pool classification (#176), 1:1 47-key settings export/import parity with live `settings-ext-beta4` sync (#196/PR #197), scroll-position stability on conversation enter & work-detail expand (PR #172), selected vs background running sidebar row hierarchy (PR #183), and inline-diff single-scrollbar / 28px thumb / `.bleed-contain` gutter / `L<line>` hunk anchor polish (PR #198).
  - **配额卡片、47 键导入导出对齐、行内对比与侧栏精修**：5h/周配额卡、750px `tok/s` 校准、47 键全量同步、进会话位置稳定（PR #172）、选中/后台运行行层级（PR #183）及行内 Diff 单滚动条与 `L<line>` 锚点（PR #198）。

### Memory Governance, Cross-Platform Installers & Security Hardening / 内存治理、跨平台安装与安全加固

- **4-Layer `language_server` Memory Governance & Storage Workbench ([#40](https://github.com/RMvdesi/obsidian-prism/issues/40) · [#47](https://github.com/RMvdesi/obsidian-prism/issues/47) · [PR #41](https://github.com/RMvdesi/obsidian-prism/pull/41) · [PR #48](https://github.com/RMvdesi/obsidian-prism/pull/48) · [PR #56](https://github.com/RMvdesi/obsidian-prism/pull/56) · [PR #66](https://github.com/RMvdesi/obsidian-prism/pull/66) · [PR #177](https://github.com/RMvdesi/obsidian-prism/pull/177))**:
  - Adds idle-only Storage Guard banner (with `nothing-archivable` suppression, PR #177), optional exit subagent auto-archiving, optional `GOMEMLIMIT`, About-sheet Storage Details & Lossless Archive Workbench (Top-5 ranking, multi-batch restore, `>14d` preset), isolated `agy acp` process filtering (PR #66), and self-referential `rootConversationId` repair.
  - **4 层内存治理与存储工作台**：无感空闲守护、About 存储明细与无损归档工作台、孤立 `agy acp` 过滤及无可归档误报拦截。
- **10.5x Kaspersky-Clean Windows Installer, macOS Launch Guard/FD Fix & Full Linux Native Support ([#38](https://github.com/RMvdesi/obsidian-prism/issues/38) · [#44](https://github.com/RMvdesi/obsidian-prism/issues/44) · [#71](https://github.com/RMvdesi/obsidian-prism/issues/71) · [#89](https://github.com/RMvdesi/obsidian-prism/issues/89) · [#144](https://github.com/RMvdesi/obsidian-prism/issues/144) · [#147](https://github.com/RMvdesi/obsidian-prism/issues/147) · [PR #61](https://github.com/RMvdesi/obsidian-prism/pull/61) · [PR #68](https://github.com/RMvdesi/obsidian-prism/pull/68) · [PR #92](https://github.com/RMvdesi/obsidian-prism/pull/92) · [PR #148](https://github.com/RMvdesi/obsidian-prism/pull/148))**:
  - Eliminates all hidden PowerShell `-EncodedCommand`, WMI `Win32_Process`, and `WScript.Shell` across JS & C# via pure-Node/C# MS-SHLLINK `.lnk` codecs, PEB probing, and `MoveFileExW` (`55.95s → 5.31s`, **10.5x** faster under Kaspersky `klif.sys` with 0 alerts); resolves registry-redirected Windows Desktop shortcuts (#144) and Windows tray quit `Browser.close` validation (PR #61).
  - Ships macOS `LaunchGuard.swift` + lossless launcher, fixes macOS Watcher subprocess pipe FD leaks via `CdpHelper.readProcessOutput(_:)` (#147/PR #148), and adds full native Linux portable `.tar.gz` packaging with rootless XDG `.desktop` shadow overrides and `SIGHUP` shutdown (#44).
  - **跨平台安装器与守护加固**：JS + C# 清零 WMI/隐藏 PowerShell 并实现卡巴斯基 `klif.sys` 10.5x 提速；修复 Windows 重定向桌面扫描（#144）与 macOS Watcher 管道句柄泄漏（#147/PR #148）；新增完整 Linux 便携包支持（#44）。
- **Prototype Pollution Defense, CodeQL Zero & GitHub Governance Phase 1 ([PR #70](https://github.com/RMvdesi/obsidian-prism/pull/70) · [PR #86](https://github.com/RMvdesi/obsidian-prism/pull/86) · [PR #201](https://github.com/RMvdesi/obsidian-prism/pull/201) · [PR #202](https://github.com/RMvdesi/obsidian-prism/pull/202))**:
  - Hardens `home-studio-storage.js` and `projectPartitions` with null-prototype maps and `__proto__`/`constructor`/`prototype` guards; resolves all CodeQL High alerts; pins SignPath Action to commit SHA (PR #201); adds repo-wide `.catch()` / linear-regex / `Number.isNaN` hardening (PR #202); adds `ROADMAP.md`, AI policy, YAML issue/discussion forms, `AGENTS.md`, `docs/adr/`, deterministic CI workflows, and `test/gates/` fitness gates.
  - **原型污染防护、CodeQL 清零与 GitHub 治理 Phase 1**：加固存储与分区映射原型安全、清零 CodeQL 告警、锁定 SignPath Action SHA（PR #201）、补齐全局异步容错（PR #202）并落地 `ROADMAP.md`、YAML 表单、零抖动 CI 与自动化架构门禁。

### Acknowledgements / 社区致谢（Community Credits）

- Heartfelt thanks to every contributor and diagnostician who shaped **Obsidian Prism `v1.0.8`** (all PR authors carry `Co-authored-by` attribution and are permanently credited in [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md)):
  - **Code Contributors (PRs)**: **[@OyatsuSuki](https://github.com/OyatsuSuki)** ([PR #41](https://github.com/RMvdesi/obsidian-prism/pull/41) · [#43](https://github.com/RMvdesi/obsidian-prism/pull/43) · [#48](https://github.com/RMvdesi/obsidian-prism/pull/48) · [#60](https://github.com/RMvdesi/obsidian-prism/pull/60) · [#61](https://github.com/RMvdesi/obsidian-prism/pull/61) · [#67](https://github.com/RMvdesi/obsidian-prism/pull/67) · [#68](https://github.com/RMvdesi/obsidian-prism/pull/68) · [#70](https://github.com/RMvdesi/obsidian-prism/pull/70) · [#75](https://github.com/RMvdesi/obsidian-prism/pull/75) · [#76](https://github.com/RMvdesi/obsidian-prism/pull/76) · [#77](https://github.com/RMvdesi/obsidian-prism/pull/77) · [#127](https://github.com/RMvdesi/obsidian-prism/pull/127) · [#128](https://github.com/RMvdesi/obsidian-prism/pull/128) · [#167](https://github.com/RMvdesi/obsidian-prism/pull/167) · [#172](https://github.com/RMvdesi/obsidian-prism/pull/172) · [#198](https://github.com/RMvdesi/obsidian-prism/pull/198) · [#201](https://github.com/RMvdesi/obsidian-prism/pull/201) · [#202](https://github.com/RMvdesi/obsidian-prism/pull/202)), **[@tone-leh](https://github.com/tone-leh)** ([PR #53](https://github.com/RMvdesi/obsidian-prism/pull/53) · [#54](https://github.com/RMvdesi/obsidian-prism/pull/54) · [#55](https://github.com/RMvdesi/obsidian-prism/pull/55) · [#56](https://github.com/RMvdesi/obsidian-prism/pull/56) · [#92](https://github.com/RMvdesi/obsidian-prism/pull/92) · [#100](https://github.com/RMvdesi/obsidian-prism/pull/100) · [#137](https://github.com/RMvdesi/obsidian-prism/pull/137)), **[@DDykarc](https://github.com/DDykarc)** ([PR #79](https://github.com/RMvdesi/obsidian-prism/pull/79) · [#114](https://github.com/RMvdesi/obsidian-prism/pull/114) · [#115](https://github.com/RMvdesi/obsidian-prism/pull/115) · [#135](https://github.com/RMvdesi/obsidian-prism/pull/135) · [#193](https://github.com/RMvdesi/obsidian-prism/pull/193) · [#194](https://github.com/RMvdesi/obsidian-prism/pull/194)), **[@SuzumiyaHaruhi719](https://github.com/SuzumiyaHaruhi719)** ([PR #120](https://github.com/RMvdesi/obsidian-prism/pull/120) · [#153](https://github.com/RMvdesi/obsidian-prism/pull/153)), **[@Gruu6y](https://github.com/Gruu6y)** ([PR #45](https://github.com/RMvdesi/obsidian-prism/pull/45) · [#111](https://github.com/RMvdesi/obsidian-prism/pull/111) · [#163](https://github.com/RMvdesi/obsidian-prism/pull/163) · [#164](https://github.com/RMvdesi/obsidian-prism/pull/164) · [#178](https://github.com/RMvdesi/obsidian-prism/pull/178)), **[@World-false](https://github.com/World-false)** ([PR #138](https://github.com/RMvdesi/obsidian-prism/pull/138) · [#139](https://github.com/RMvdesi/obsidian-prism/pull/139) · [#179](https://github.com/RMvdesi/obsidian-prism/pull/179) · [#180](https://github.com/RMvdesi/obsidian-prism/pull/180)), **[@yzd05](https://github.com/yzd05)** ([PR #42](https://github.com/RMvdesi/obsidian-prism/pull/42) · [#66](https://github.com/RMvdesi/obsidian-prism/pull/66)), **[@Aflydream](https://github.com/Aflydream)** ([PR #182](https://github.com/RMvdesi/obsidian-prism/pull/182) · [#188](https://github.com/RMvdesi/obsidian-prism/pull/188)), **[@allen2life](https://github.com/allen2life)** ([PR #139](https://github.com/RMvdesi/obsidian-prism/pull/139) · [#180](https://github.com/RMvdesi/obsidian-prism/pull/180)), **[@Antonioxv](https://github.com/Antonioxv)** ([PR #135](https://github.com/RMvdesi/obsidian-prism/pull/135) · [#140](https://github.com/RMvdesi/obsidian-prism/pull/140) · [#174](https://github.com/RMvdesi/obsidian-prism/pull/174)), **[@bileizhen](https://github.com/bileizhen)** ([PR #96](https://github.com/RMvdesi/obsidian-prism/pull/96) · [#145](https://github.com/RMvdesi/obsidian-prism/pull/145)), **[@qhchen31](https://github.com/qhchen31)** ([PR #156](https://github.com/RMvdesi/obsidian-prism/pull/156) · [#160](https://github.com/RMvdesi/obsidian-prism/pull/160)), **[@itsKyze](https://github.com/itsKyze)** ([PR #152](https://github.com/RMvdesi/obsidian-prism/pull/152) · [#154](https://github.com/RMvdesi/obsidian-prism/pull/154)), **[@hukun01](https://github.com/hukun01)** ([PR #49](https://github.com/RMvdesi/obsidian-prism/pull/49) · [#50](https://github.com/RMvdesi/obsidian-prism/pull/50)), **[@kspinfps](https://github.com/kspinfps)** ([PR #117](https://github.com/RMvdesi/obsidian-prism/pull/117)), **[@Cace-ggg](https://github.com/Cace-ggg)** ([PR #113](https://github.com/RMvdesi/obsidian-prism/pull/113)), **[@liuye0209](https://github.com/liuye0209)** ([PR #130](https://github.com/RMvdesi/obsidian-prism/pull/130)), **[@L-yifan](https://github.com/L-yifan)** ([PR #197](https://github.com/RMvdesi/obsidian-prism/pull/197)), **[@xiu-cpu](https://github.com/xiu-cpu)** ([PR #192](https://github.com/RMvdesi/obsidian-prism/pull/192)), **[@Trmachel](https://github.com/Trmachel)** ([PR #183](https://github.com/RMvdesi/obsidian-prism/pull/183)), **[@Johnbjoseph-cybersec](https://github.com/Johnbjoseph-cybersec)** ([PR #119](https://github.com/RMvdesi/obsidian-prism/pull/119)), **[@Wlaeg](https://github.com/Wlaeg)** ([PR #126](https://github.com/RMvdesi/obsidian-prism/pull/126)), **[@luck-caicai](https://github.com/luck-caicai)** ([PR #133](https://github.com/RMvdesi/obsidian-prism/pull/133)), **[@ellislrving](https://github.com/ellislrving)** ([PR #148](https://github.com/RMvdesi/obsidian-prism/pull/148)), **[@Aperfish](https://github.com/Aperfish)** ([PR #157](https://github.com/RMvdesi/obsidian-prism/pull/157)), **[@AaronWu77](https://github.com/AaronWu77)** ([PR #150](https://github.com/RMvdesi/obsidian-prism/pull/150)), **[@WANGSHUISHUI2725](https://github.com/WANGSHUISHUI2725)** ([PR #166](https://github.com/RMvdesi/obsidian-prism/pull/166)), **[@Kaankrby](https://github.com/Kaankrby)** ([PR #177](https://github.com/RMvdesi/obsidian-prism/pull/177)), **[@PeterNiu7403](https://github.com/PeterNiu7403)** ([PR #102](https://github.com/RMvdesi/obsidian-prism/pull/102)), **[@sundaysebasidian-byte](https://github.com/sundaysebasidian-byte)** ([PR #103](https://github.com/RMvdesi/obsidian-prism/pull/103)), **[@dengshu2](https://github.com/dengshu2)** ([PR #108](https://github.com/RMvdesi/obsidian-prism/pull/108)), **[@xiaozhaodong](https://github.com/xiaozhaodong)** ([PR #88](https://github.com/RMvdesi/obsidian-prism/pull/88)), **[@ZaneColinSD](https://github.com/ZaneColinSD)** ([PR #74](https://github.com/RMvdesi/obsidian-prism/pull/74)), **[@alanheverton](https://github.com/alanheverton)** ([PR #86](https://github.com/RMvdesi/obsidian-prism/pull/86)), and **[@zmzwynzj](https://github.com/zmzwynzj)** ([PR #51](https://github.com/RMvdesi/obsidian-prism/pull/51)).
  - **Issue Reporters & Verification Partners**: **[@orbitoo](https://github.com/orbitoo)** ([#200](https://github.com/RMvdesi/obsidian-prism/issues/200)), **[@123456789-code](https://github.com/123456789-code)** ([#191](https://github.com/RMvdesi/obsidian-prism/issues/191)), **[@LianHe-BI](https://github.com/LianHe-BI)** ([#189](https://github.com/RMvdesi/obsidian-prism/issues/189)), **[@Daizhdd](https://github.com/Daizhdd)** ([#187](https://github.com/RMvdesi/obsidian-prism/issues/187)), **[@Carefreeeeee](https://github.com/Carefreeeeee)** ([#184](https://github.com/RMvdesi/obsidian-prism/issues/184)), **[@KitaHare](https://github.com/KitaHare)** ([#142](https://github.com/RMvdesi/obsidian-prism/issues/142) · [#143](https://github.com/RMvdesi/obsidian-prism/issues/143) · [#144](https://github.com/RMvdesi/obsidian-prism/issues/144) · [#176](https://github.com/RMvdesi/obsidian-prism/issues/176)), **[@ChenYueC](https://github.com/ChenYueC)** ([#146](https://github.com/RMvdesi/obsidian-prism/issues/146)), **[@Michael-IT001](https://github.com/Michael-IT001)** ([#149](https://github.com/RMvdesi/obsidian-prism/issues/149)), **[@yuaniyuan](https://github.com/yuaniyuan)** ([#59](https://github.com/RMvdesi/obsidian-prism/issues/59) · [#165](https://github.com/RMvdesi/obsidian-prism/issues/165)), **[@yaoguaiLYG](https://github.com/yaoguaiLYG)** ([#109](https://github.com/RMvdesi/obsidian-prism/issues/109) · [#162](https://github.com/RMvdesi/obsidian-prism/issues/162)), **[@zzirui321-rgb](https://github.com/zzirui321-rgb)** ([#175](https://github.com/RMvdesi/obsidian-prism/issues/175)), **[@Folozz](https://github.com/Folozz)** ([#95](https://github.com/RMvdesi/obsidian-prism/issues/95)), **[@fenzsen](https://github.com/fenzsen)** ([#161](https://github.com/RMvdesi/obsidian-prism/issues/161)), **[@IASUI](https://github.com/IASUI)** ([#58](https://github.com/RMvdesi/obsidian-prism/issues/58) · [#62](https://github.com/RMvdesi/obsidian-prism/issues/62)), **[@VehideX](https://github.com/VehideX)** ([#63](https://github.com/RMvdesi/obsidian-prism/issues/63)), **[@water707](https://github.com/water707)** ([#64](https://github.com/RMvdesi/obsidian-prism/issues/64)), **[@Xinbeok](https://github.com/Xinbeok)** ([PR #60](https://github.com/RMvdesi/obsidian-prism/pull/60)), **[@wanghaoyi216](https://github.com/wanghaoyi216)** ([#44](https://github.com/RMvdesi/obsidian-prism/issues/44)), **[@legegeCoder](https://github.com/legegeCoder)** ([#57](https://github.com/RMvdesi/obsidian-prism/issues/57)), **[@neavo](https://github.com/neavo)** ([#98](https://github.com/RMvdesi/obsidian-prism/issues/98)), **[@miles2542](https://github.com/miles2542)** ([#101](https://github.com/RMvdesi/obsidian-prism/issues/101)), **[@LnGXi](https://github.com/LnGXi)** ([#107](https://github.com/RMvdesi/obsidian-prism/issues/107)), **[@test886660-cell](https://github.com/test886660-cell)** ([#110](https://github.com/RMvdesi/obsidian-prism/issues/110)), **[@xiaojiang233](https://github.com/xiaojiang233)** ([#112](https://github.com/RMvdesi/obsidian-prism/issues/112)), **[@Wenzi1911](https://github.com/Wenzi1911)** ([#72](https://github.com/RMvdesi/obsidian-prism/issues/72) · [#73](https://github.com/RMvdesi/obsidian-prism/issues/73)), **[@zxyzx0430](https://github.com/zxyzx0430)** ([#78](https://github.com/RMvdesi/obsidian-prism/issues/78)), **[@peco331](https://github.com/peco331)** ([#80](https://github.com/RMvdesi/obsidian-prism/issues/80) · [#81](https://github.com/RMvdesi/obsidian-prism/issues/81)), and **[@uwu9039](https://github.com/uwu9039)** ([#80](https://github.com/RMvdesi/obsidian-prism/issues/80)).

## [1.0.7] - 2026-11-24

> **Obsidian Prism `v1.0.7` 正式版**汇总了自 `v1.0.6` 以来的全部 Beta 阶段迭代与最终打磨，涵盖 **Smoked Obsidian 视觉打磨与桌面双宠光学交互**、**模块化按需加载架构与 45x 冷启动提速**、**思考过程与新会话标题自动翻译 / 一键诊断**、**中英双语 Windows & macOS 安装器与更新后自动恢复**、**10 个社区 PR 融合**以及**修复全部 CodeQL 安全告警**。

### Visual Polish, Desktop Companions & UX / 视觉打磨、桌面双宠与交互体验

- **统一 Smoked Obsidian 烟熏黑曜切面与细节打磨**：
  - 全面重塑用户消息气泡、文件变更条、Artifact 卡片与石墨键帽风格「允许执行」按钮，消除行内文件芯片双层边框，增强底部卡片二次反光与嵌套滚动条阶梯错位，上下文烧杯置顶显示并加入 80% 迟滞告警；
  - 移除 Home Studio 浅色模式“头发丝”背景椭圆轨道弧线，保持首页 KPI 与热力图通透清爽；**仅**将子代理/后台运行中图标核心恢复为居中 `7px × 2px` 发光短横线（主会话保持 `4px × 4px` 发光圆点）；
  - 强化问答选项卡（`ask_question`）已选选项与手写项在深浅双主题及全 Accent 下的高亮对比度（命中 Antigravity v2.34 `.bg-secondary.border-border`），同时通过 Phase 1/2 零回流布局避让防止遮挡「提交」按钮。
  - *Unified Smoked Obsidian Facets & UI Polish*: Refines chat bubbles, file strips, Artifact cards, keycap "Allow" buttons, single-frame chips, and pinned context vials; strips hairline orbital arcs from Home Studio; restores `7px × 2px` luminous dash cores for subagent spinners only; and boosts `ask_question` selected contrast & zero-reflow Submit clearance.
- **桌面双宠（Clawd & 小紫猫）防遮挡探头、棱镜环境反光、首页穿透与像素微剧场（[#39](https://github.com/RMvdesi/obsidian-prism/issues/39)）**：
  - 接通 `yieldMode: 'peek'` 趴边探头姿态并抬高构图（`body` / 眼睛 / 猫耳上移，抓边小爪稳按输入框顶边）：问答卡、排队/运行卡、斜杠菜单或模型菜单打开时自动切换 `peek` 态，严格位于 `棱镜边 (7) < peek 桌宠 (8) < 卡片 (12) < 菜单 (60)` 层级并启用 `pointer-events: none !important` 全穿透，既不被棱镜边横穿也不挡卡片点击；
  - **新增输入框棱镜边环境反光**：鼠标靠近输入框顶边点亮棱镜光边时，联动 `prism-rim-canvas` 热点位置、光强与 6 套调色盘/深浅主题，在桌宠像素剪影内（`source-atop`）投射底部漫反射与 1 格贴边反光（零溢光、不染影子、离地衰减、量化去重且绝不唤醒 `0fps` 休眠）；
  - 修复首页新会话界面底部工具栏空白区挡住桌宠主体拖拽与点击的问题（[#39](https://github.com/RMvdesi/obsidian-prism/issues/39)）；新增 `0fps` 像素栖息地摆件、投喂彩蛋与 9 大 Slash 命令微剧场。
  - *Desktop Mascots Elevated `peek`, Prism Rim Ambient Bounce Light, Home Pass-Through (#39) & Pixel Micro-Theaters*: Elevates `peek` geometry above the prism rim (`z: 8`) behind overlays (`z: 12+`) with full pointer pass-through; adds `source-atop` silhouette-contained bottom ambient rim bounce lighting synced with the 6 prism palettes while preserving `0fps` sleep; fixes home toolbar occlusion (#39); and adds `0fps` habitat props, feeding easter eggs, and 9 slash micro-theaters.
- **设置中心双栏重塑、全配置端到端实效与「跨模型记住推理档位」开关（[#9](https://github.com/RMvdesi/obsidian-prism/issues/9) · [#11](https://github.com/RMvdesi/obsidian-prism/issues/11)）**：
  - 升级为双栏大弹窗布局、10 项滑动拇指开关与 5 色光学强调圆点；新增 `sidebarNavFold`（侧栏导航折叠）、`scrollBottomMotion`（滚底动效）与独立开关 **`effortMemory`（跨模型记住推理档位，默认开启）**——即使关闭「模型推理等级滑块」，仍以零 UI/零 CSS 轻量守卫跨会话记住各普通模型与 Orchestrator 的推理档位（关闭开关则 100% 退回原生无记忆行为）；全部 **34 项**设置端到端完整生效；
  - 新增设置内「Beta 内容」分类与实验性功能提示横幅，将自定义背景壁纸迁入该分类明确实验定位。
  - *Two-Column Settings Overhaul, Independent `effortMemory` Toggle (#9/#11) & Beta Tab*: Redesigns settings with 10 thumb switches and 5 accent dots; adds `sidebarNavFold`, `scrollBottomMotion`, and `effortMemory` (default `on`, remembers per-model & Orchestrator effort even when the effort slider is off); and organizes experimental items under a clearly labeled "Beta" tab.

### Modular Architecture, Translation & Performance / 模块化架构、思考翻译与性能优化

- **独立按需加载模块、零-`eval` LZSS 与统一磁盘缓存（冷启 45x 提速）**：
  - 将思考过程翻译（关闭态 `0 B` 注入）、代码行内 Diff 展开预览与自定义本地静态/动态视频背景壁纸（Beta，支持 `JPG/PNG/WebP/GIF/AVIF/MP4/WebM`、纯本机 `127.0.0.1` 流式读取、失焦/最小化/对话中 `0fps` 自动暂停与 Browser Hole 避让，默认关闭零开销）拆分为按需独立模块；
  - 引入 **统一磁盘缓存（`.bundle-cache.json`）** 将跨进程冷启动编译压至 `~26 ms`；结合零-`eval` 同步 UTF-16 LZSS 与内置无损压缩器优化，在大幅扩充功能的前提下仍将核心主包稳守在 **`~684 KB`**（低于 `685,000 B` 门禁）；落地 Canvas VRAM `0x0` 休眠回收、左栏运行态零蓝闪、右栏拖拽防风暴与 60fps 小螃蟹拖甩。
  - *On-Demand Modules, Zero-`eval` LZSS & Unified Disk Cache (45x Cold Start)*: Splits Thought Translator (`0 B` when off), Inline Diff Preview, and local static/video Wallpapers (Beta, off by default) into on-demand modules with `.bundle-cache.json` (`~26 ms` cold start), Canvas VRAM `0x0` sleep reclamation, and the core bundle kept under `685,000 B`.
- **思考过程与新会话标题自动翻译、一键诊断 & 系统/手动代理（[#14](https://github.com/RMvdesi/obsidian-prism/issues/14) · [#27](https://github.com/RMvdesi/obsidian-prism/issues/27)）**：
  - 修复思考翻译 5 处偶发失效根因，新增零依赖异步 OS 系统代理自动检测（Windows/macOS）、手动 HTTP/HTTPS/SOCKS5 代理地址栏、可选「工具摘要批量翻译」与 5 语「一键诊断」状态灯；
  - 新增可选「会话标题自动翻译」（`translateTitles`，默认关闭），支持侧栏、历史列表、面包屑末段以及**新会话异步生成标题**的自动无损翻译（仅定向监听侧栏标题与面包屑节点，物理排除聊天流输出，自有译文写入零循环，关闭/卸载 100% 还原原标题）。
  - *Thought & Async New-Conversation Title Translation, 1-Click Diagnose & Proxy Support (#14/#27)*: Resolves 5 intermittent translator root causes; adds async OS proxy detection, manual HTTP/HTTPS/SOCKS5 proxy config, opt-in tool-summary batch translation, 5-locale 1-Click Diagnose, and opt-in `translateTitles` with targeted MutationObserver support for asynchronously generated new conversation titles (excluding chat streams, lossless restore on disable).
- **推理等级滑动条 60fps 重构与多项交互修复（[#31](https://github.com/RMvdesi/obsidian-prism/issues/31) · [#11](https://github.com/RMvdesi/obsidian-prism/issues/11) · [#15](https://github.com/RMvdesi/obsidian-prism/issues/15) · [#16](https://github.com/RMvdesi/obsidian-prism/issues/16)）**：
  - 重构推理等级滑块为缓存轨道尺寸 + 单帧 `rAF` 合并 + GPU `translate3d` 与预计算色表 `fillRect` Canvas，消除 60fps 拖拽掉帧与回流；
  - 修复 React 19 多文本节点切档异常（[#11](https://github.com/RMvdesi/obsidian-prism/issues/11)）、中文界面「中等 ↔ Medium」乒乓与文字下坠闪动（[#16](https://github.com/RMvdesi/obsidian-prism/issues/16) · [#31](https://github.com/RMvdesi/obsidian-prism/issues/31)）、右侧栏全屏挤压、深浅模式原生 `<select>` 对比度（[#15](https://github.com/RMvdesi/obsidian-prism/issues/15)）以及 `/btw` 捕获阶段右键菜单与 v2.34 原生斜杠指令芯片双写问题（`/compact/compact`）。
  - *60fps Effort Slider Refactor & Core Interaction Fixes (#11/#15/#16/#31)*: Eliminates per-frame reflows during slider drags; fixes React 19 multi-HostText switching (#11), bilingual label flicker/drop (#16/#31), side-pane maximize squeeze, native `<select>` contrast (#15), capture-phase `/btw` menus, and v2.34 `/compact` double-insert.

### Bilingual Installers, Localization & Post-Update Resilience / 双语安装器、汉化控制与更新持久性

- **Windows & macOS 安装器/托盘中英双语化 + 内置汉化即时回滚（[#37](https://github.com/RMvdesi/obsidian-prism/issues/37)）**：
  - Windows（C# Setup / Watcher）与 macOS（Swift Setup / Watcher）全面接入 `InstallerI18n`，自动随系统语言切换完整英文/中文界面与日志（支持 `--lang en|zh` 与 `AG_PRISM_LANG` 覆盖），同步补齐滑块弹窗与 Pulse 面板英文文案；
  - 修复关闭内置汉化（`hostLocalization: 'off'` 或 `auto` + 非简体中文）时的回滚滞后与脱离复用节点漏还原问题，并在检测到外部汉化插件或 `app.asar` 汉化补丁接管时显示醒目的五语琥珀色提示条；补齐 Antigravity 内置 Swarm 宿主卡片与技能词条（[#18](https://github.com/RMvdesi/obsidian-prism/issues/18) 层 A）。
  - *Bilingual Win/macOS Installers, Instant Host-i18n Rollback & External Patch Notice (#37 / #18 Layer A)*: Localizes all C#/Swift installer wizards, tray menus, and logs with `--lang` overrides; completes English UI strings; ensures instant lossless `host-i18n` teardown with an amber external-patch notice pill; and adds built-in Swarm host card strings (#18 Layer A).
- **Antigravity 更新后持久性加固 + 修复 macOS 重开丢调试端口与新增无损启动器（[#38](https://github.com/RMvdesi/obsidian-prism/issues/38)）**：
  - 修复 macOS「立即重开」后丢失 `--remote-debugging-port=0`：`cdp.js` 与 `CdpClient.swift` 统一归一化 `.app` 路径、使用 `on run argv` 优雅退出、等待主进程/全部 Helper/`SingletonLock` 彻底释放、剥离 `ELECTRON_RUN_AS_NODE` 并以 `open -na` 拉起；新增可选无损包装启动器 `~/Applications/Antigravity Prism.app`（不改动 `/Applications/Antigravity.app` 签名，支持安装向导默认勾选与 CLI `--create-launcher` / `--no-launcher`）；
  - 双端安装器与 Watcher 全面加固：实测探活 `DevToolsActivePort` 识别死端口、放行 CompactOS `WOF` / OneDrive `Cloud` / `Dedup` 同时真 Fail-Closed 拦截符号链接/Junction、只读清理与 PE `.old` 绕锁失败自动回滚、精确命令行白名单防误杀无关 `node` 进程、结构化失败诊断与 macOS `O_NOFOLLOW` `0o600` 原子写。
  - *Post-Update Persistence Hardening & macOS Relaunch / Lossless Launcher (#38)*: Fixes macOS relaunches dropping `--remote-debugging-port=0` via normalized `.app` paths, Helper/`SingletonLock` waits, `ELECTRON_RUN_AS_NODE` stripping, `open -na`, and an optional signature-safe `~/Applications/Antigravity Prism.app` launcher; hardens Win/macOS/CLI installers against stale ports, safe reparse tags (WOF/Cloud/Dedup), file locks, and PID reuse.

### Community PRs & Security Hardening / 社区 PR 融合与安全加固

- **完整吸收并加固 10 个社区 PR 与关键缺陷修复**：
  - [PR #10](https://github.com/RMvdesi/obsidian-prism/pull/10)（[@yzd05](https://github.com/yzd05)）：修复 Orchestrator L1/L2 菜单悬停过快关闭与冗余 L3 子菜单；
  - [PR #12](https://github.com/RMvdesi/obsidian-prism/pull/12)（[@DDykarc](https://github.com/DDykarc)）：修复中文界面推理强度「中等 ↔ Medium」闪烁；
  - [PR #13](https://github.com/RMvdesi/obsidian-prism/pull/13)（[@yzd05](https://github.com/yzd05)）：深化后台服务 UNC/NT 路径拦截、Fail-Closed `Host` 校验、内存预写 SHA-256 校验与顶层 `mainFrame` 门禁；
  - [PR #17](https://github.com/RMvdesi/obsidian-prism/pull/17)（[@SuzumiyaHaruhi719](https://github.com/SuzumiyaHaruhi719)）：修复 Home Studio 外部 `agPulseHost` 空配额时回退 Prism 自带桥接；
  - [PR #19](https://github.com/RMvdesi/obsidian-prism/pull/19)（[@Kazaorus](https://github.com/Kazaorus)）：修复软链 / Windows Junction 下 CLI 入口路径判定；
  - [PR #20](https://github.com/RMvdesi/obsidian-prism/pull/20) / [PR #21](https://github.com/RMvdesi/obsidian-prism/pull/21) / [PR #22](https://github.com/RMvdesi/obsidian-prism/pull/22) / [PR #23](https://github.com/RMvdesi/obsidian-prism/pull/23) / [PR #29](https://github.com/RMvdesi/obsidian-prism/pull/29)（[@yzd05](https://github.com/yzd05)）：会话导轨独立 `☰` 大纲入口、地平线波浪相位连续与 450ms 语义混色、跨端口用量持久化（叠加本机/Remote-SSH 隔离）、动态图标 WeakMap 与首页波纹 `rAF` 合并、浅色覆层与宿主配色子菜单可读性修复（[#26](https://github.com/RMvdesi/obsidian-prism/issues/26)）；
  - [PR #30](https://github.com/RMvdesi/obsidian-prism/pull/30)（[@zzirui321-rgb](https://github.com/zzirui321-rgb) · [#28](https://github.com/RMvdesi/obsidian-prism/issues/28)）：修复 Windows 200% 高 DPI 安装器裁剪；
  - [PR #33](https://github.com/RMvdesi/obsidian-prism/pull/33)（[@zzirui321-rgb](https://github.com/zzirui321-rgb) · [#32](https://github.com/RMvdesi/obsidian-prism/issues/32)）：修复 Antigravity v2.34 首页概览 Protobuf `BigInt` 崩溃卡骨架屏并补齐 `WeakRef` Redux 摘要回退；
  - [PR #35](https://github.com/RMvdesi/obsidian-prism/pull/35)（[@zzirui321-rgb](https://github.com/zzirui321-rgb) · [#34](https://github.com/RMvdesi/obsidian-prism/issues/34)）：阻止点击模型菜单「View Usage / 查看用量」弹层误切模型至 `Orchestrator`（$O(n)$ 零 ReDoS 剥离）；
  - **修复 `/compact` 后底部 `Ctx %` 与实体试管水位自动刷新**（[#36](https://github.com/RMvdesi/obsidian-prism/issues/36) · [@zzirui321-rgb](https://github.com/zzirui321-rgb)）：接入 v2.34 原生 `contextWindowUsage` / `compactedAtStepIndices` / `CortexStepCheckpoint` 与零原文泄露纯内存探针 `PeekContextState`，秒级刷新压缩后水位。
- **修复全部 CodeQL 安全告警 & 三端 Node 22 CI 全绿**：
  - 修复全部 GitHub Security CodeQL 告警（`#32`–`#37`）；强化行内 Diff Git 沙箱边界、壁纸单 `fd` TOCTOU/魔数复核、NTFS 8.3 短名拦截与中文 IME 回车保护；修复 `translator-service.mjs` Node 22 unref 定时器排空与跨平台测试竞态，全量测试规模扩充至 **`584 pass / 0 fail`**。
  - *Zero CodeQL Alerts & All-OS Node 22 CI Green*: Resolves all CodeQL alerts (`#32`–`#37`), sandboxes inline-diff Git RPCs and wallpaper single-`fd` reads, fixes Node 22 timer/SIGTERM CI races, and expands automated tests to **`584 pass / 0 fail`**.

### Acknowledgements / 社区致谢（Community Credits）

- 衷心感谢通过 PR、深度根因分析、复现视频与细心建议推动 `v1.0.7` 正式版落地的每一位社区伙伴（PR 贡献者均已保留 `Co-authored-by` 署名并永久收录于 [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md)）：
  - **代码贡献（PR）**：**[@yzd05](https://github.com/yzd05)**（PR #10 / #13 / #20 / #21 / #22 / #23 / #29）、**[@zzirui321-rgb](https://github.com/zzirui321-rgb)**（PR #30 / #33 / #35 & #28 / #32 / #34 / #36）、**[@Kazaorus](https://github.com/Kazaorus)**（PR #19）、**[@DDykarc](https://github.com/DDykarc)**（PR #12）、**[@SuzumiyaHaruhi719](https://github.com/SuzumiyaHaruhi719)**（PR #17）。
  - **问题定位与社区反馈**：**[@boy14204367](https://github.com/boy14204367)**（#9 / #11 / #14 / #15）、**[@nanpi8633-spec](https://github.com/nanpi8633-spec)**（#38）、**[@yanzhem02](https://github.com/yanzhem02)**（#37）、**[@awasllll0317](https://github.com/awasllll0317)**（#39）、**[@baihao2006](https://github.com/baihao2006)**（#31）、**[@fenzsen](https://github.com/fenzsen)**（#27）、**[@L-yifan](https://github.com/L-yifan)**（#26）、**[@Gruu6y](https://github.com/Gruu6y)**（#18）、**[@Freezecatmeow](https://github.com/Freezecatmeow)**（#16）。
  - *Special thanks to all PR authors and issue reporters who shaped `v1.0.7`: [@yzd05](https://github.com/yzd05), [@zzirui321-rgb](https://github.com/zzirui321-rgb), [@Kazaorus](https://github.com/Kazaorus), [@DDykarc](https://github.com/DDykarc), [@SuzumiyaHaruhi719](https://github.com/SuzumiyaHaruhi719), [@boy14204367](https://github.com/boy14204367), [@nanpi8633-spec](https://github.com/nanpi8633-spec), [@yanzhem02](https://github.com/yanzhem02), [@awasllll0317](https://github.com/awasllll0317), [@baihao2006](https://github.com/baihao2006), [@fenzsen](https://github.com/fenzsen), [@L-yifan](https://github.com/L-yifan), [@Gruu6y](https://github.com/Gruu6y), and [@Freezecatmeow](https://github.com/Freezecatmeow).*

## [1.0.6] - 2026-11-21

### Performance / 全链路性能优化（#2 / #3 / #4 / #5 / #7 / PR #6）

- **宿主汉化引擎重构与交互零卡顿**：内置 327 条正则规则快速索引与 `2048` 容量的有界正/负向缓存（冷启动提速 **3.2x**、未命中负缓存提速 **25.9x**）；消除弹窗/悬停 `pointerenter` 递归深扫（0 重扫），引入 `5ms` 帧预算时间切片。
  - *Host Localization Engine Overhaul*: Adds 327-regex fast indexing and `2048`-entry bounded positive/negative caches (**3.2x** faster cold start, **25.9x** faster negative-cache lookups), eliminates `pointerenter` recursive DOM rescans (0 rescans), and adds `5ms` frame-budget time slicing.
- **移除顶层 `:has()` 与设置面板零回流**：移除 `style.css` 顶层 `:has()` 选择器，改由精准属性标记（`data-ag-cs-aux-dual`、`data-ag-cs-model-menu`）驱动，压降 Blink `RecalcStyle` 开销约 **80%**；设置面板实行折叠态懒构建与 Read-then-Write 批量读写，消除 238 次点击强制回流与 600 按钮全量扫描。
  - *Zero Top-Level `:has()` & Zero-Reflow Settings Panel*: Eliminates all top-level `:has()` selectors in `style.css` via targeted `O(1)` attributes (reducing Blink `RecalcStyle` by ~80%), and introduces collapsed lazy-building plus Read-then-Write updates in `settings-panel.js` (eliminating 238 click-time layout reflows and 600-button full scans).
- **桌面双宠 RLE Canvas 批处理与真 `0fps` 休眠**：桌面像素双宠改为水平行程编码（RLE）`fillRect` 批处理与 2D 上下文缓存（CPU 占用 **-90%**）；完善高刷屏与 macOS 失焦（`data-ag-cs-win-blur="1"`）下的真 `0fps` / 0 RPC 休眠与获焦瞬时唤醒。
  - *Mascot RLE Canvas Batching & True `0fps` Blur Hibernation*: Batches pixel draws via horizontal RLE `fillRect` + `lastFill` skip + cached 2D context (**-90%** CPU), and honors `data-ag-cs-win-blur="1"` for true `0fps` / zero-RPC hibernation on macOS and high-refresh displays.
- **`v2.34.0` `renderer-proxy` 分级缓存与 Daemon / 安装包瘦身**：`vendor/pulse-dashboard/` 引入 `WeakRef` Language Server 包装器缓存、并发请求合并（in-flight coalescing）与分级 TTL 缓存；Daemon 常驻堆内存降低 **35.5 MiB**，安装器打包自动排除宣传图体积瘦身至 **~1.6 MB（-85%）**。
  - *`v2.34.0` `renderer-proxy` Tiered Caching, Daemon Heap & Installer Slimming*: Caches LS wrapper via `WeakRef` with request coalescing and tiered TTLs; trims daemon resident heap by **35.5 MiB** and excludes promo screenshots from installer bundles (**~1.6 MB**, **-85%**).

### Fixed / 关键稳定性与界面修复（#8 等）

- **修复 CDP 主 Frame 失联问题**：修复 `Page.getFrameTree` 超时导致 `mainFrameId === null` 进而使全部 CDP Privileged Binding（含 AI 思考转译）失效的问题。
  - *Fix P0 `mainFrameId === null` CDP Binding Paralysis*: Resolves `Page.getFrameTree` timeouts that permanently disabled all privileged CDP bindings (including Thought Translator).
- **修复窗口滚动条与界面细节回归**：修复 Windows 下 `autoscroll-viewport` 同时渲染原生与自定义双滚动条及底部原生箭头外露问题（[#8](https://github.com/RMvdesi/obsidian-prism/issues/8)）；修复遥测栏子代理文字截断、排队消息按钮 3 齿轮误替换，以及从 `XHigh` 切换至 `Carbon` 时残留紫色 `Extra` 徽章的问题。
  - *Fix Scrollbars & UI Regressions*: Fixes Windows dual scrollbars and exposed native arrows ([#8](https://github.com/RMvdesi/obsidian-prism/issues/8)), telemetry subagent label truncation, queued-message 3-gear button mis-replacement, and stale purple `Extra` badge when switching from `XHigh` to `Carbon`.

### Compatibility & Release Channels / 生态兼容与双更新通道

- **13 家主流汉化插件礼让与防误翻免疫**：内置 GitHub Top 13 家主流活跃汉化插件精准指纹识别自动礼让、零 `Map.prototype` 劫持免疫、5 项反向防误翻豁免属性，以及中英双语模型名称与思考强度解析。
  - *13-Provider Localization Coexistence & Hardening*: Adds fingerprinting to politely yield to the top 13 active community localization plugins on GitHub, zero `Map.prototype` hijacking immunity, 5 anti-mistranslation exemption attributes, and bilingual model/effort parsing.
- **正式版 / Beta 双更新通道与社区讨论模板**：设置面板扩展至 **30 项**可校验配置，上线「正式版（Stable）/ Beta 尝鲜版」双更新通道（`updateChannel`）与 CI 自动 `--prerelease` 标签识别；新增社区「讨论」Issue 模板（`.github/ISSUE_TEMPLATE/discussion.md`）。
  - *Stable / Beta Update Channels & Discussion Template*: Expands validated settings to **30** keys with `updateChannel` (`stable` / `beta`), automatic CI `--prerelease` tagging, and a new community Discussion issue template.

### Acknowledgements / 社区致谢

- 特别感谢 **[PR #6](https://github.com/RMvdesi/obsidian-prism/pull/6)** 作者 **[@TheSixPasserby](https://github.com/TheSixPasserby)**（ハチケイ，已通过 `Co-authored-by` 正式纳入 Contributors 榜单）对 Blink `:has()`、RLE Canvas、macOS `0fps` 休眠与 `v2.34.0` `renderer-proxy` 缓存的重大贡献，以及提交深度剖析与缺陷反馈的社区贡献者 **[@Gruu6y](https://github.com/Gruu6y)**（[#2](https://github.com/RMvdesi/obsidian-prism/issues/2) / [#3](https://github.com/RMvdesi/obsidian-prism/issues/3) / [#8](https://github.com/RMvdesi/obsidian-prism/issues/8)）、**[@Gyf0402](https://github.com/Gyf0402)**（[#4](https://github.com/RMvdesi/obsidian-prism/issues/4)）、**[@TheSixPasserby](https://github.com/TheSixPasserby)**（[#5](https://github.com/RMvdesi/obsidian-prism/issues/5)）和 **[@boy14204367](https://github.com/boy14204367)**（[#7](https://github.com/RMvdesi/obsidian-prism/issues/7)）。
  - *Special thanks to [@TheSixPasserby](https://github.com/TheSixPasserby) (PR #6, credited via `Co-authored-by`) and community contributors [@Gruu6y](https://github.com/Gruu6y) (#2/#3/#8), [@Gyf0402](https://github.com/Gyf0402) (#4), [@TheSixPasserby](https://github.com/TheSixPasserby) (#5), and [@boy14204367](https://github.com/boy14204367) (#7) for their profiling, PRs, and actionable bug reports.*

## [1.0.5] - 2026-11-21

### Added / 新增特性

- **内置宿主汉化包（按需加载模块）**：不修改官方 `app.asar`，通过独立按需模块（`vendor/host-i18n/`）注入而不占用主包体积，内置 `3,361` 精确词条与 `327` 正则规则。设置面板提供三态开关（`自动 / 开启 / 关闭`，默认 `自动`），并集成四层通用外部汉化自动礼让机制与防死循环熔断器（`3000ms` 乒乓冲突熔断）；基于 `WeakRef` / `WeakMap` 零泄漏快照实现 `0fps` 失焦休眠与 100% 无损原文还原。
  - *Built-in Host Localization (On-Demand Runtime Module)*: Zero modification to official `app.asar`; injected on-demand via an isolated runtime module (`vendor/host-i18n/`) with zero static main-bundle overhead, shipping `3,361` exact entries and `327` regex rules. Exposes a tri-state setting (`auto` / `on` / `off`, defaulting to `auto`), a universal 4-layer auto-yield and `3000ms` ping-pong circuit breaker for external localization plugins, `WeakRef`/`WeakMap`-backed zero-leak snapshots, `0fps` blur hibernation, and 100% lossless original-text restoration.

### Fixed / 核心缺陷修复

- **修复 GitHub Issue #1（窄屏或侧栏打开时底部栏拥挤与抽搐）**：落地 5 阶流体折叠动效（Tier 1 优先优雅收起模型名并保留图标/配额/箭头，逐级收拢至 `26×26` 磨砂玻璃上下文圆环）、`0-Reflow` `ResizeObserver` 与 GPU `transform: scale(1.27)` 平滑缩放，并新增相对容器宽度 `min(332px, 46%)` 右侧分栏防坍缩保护（完全兼容最大化面板）。
  - *Fix GitHub Issue #1 (Narrow-Screen & Side-Panel Bottom Bar Crowding / Jitter)*: Introduces 5-tier fluid collapse choreography (Tier 1 gracefully collapses the model name first while retaining icon, quota, and chevron, progressively compacting down to a `26×26` frosted-glass context ring), `0-Reflow` `ResizeObserver` sizing with GPU `transform: scale(1.27)`, and container-relative `min(332px, 46%)` right-pane anti-collapse protection (compatible with maximized panels).
- **双桌宠（Cat + Clawd）侧栏推拉吸附、防抖抛物线回弹 & 模型选择器保留交接动画**：优化窄屏及侧栏开合/拖拽过程中双宠避让与接管动画，支持滑行期抓宠不瞬移、宽屏精准落点、迷你蟹叠塔对齐，以及点击穿透不拦截模型菜单关闭。
  - *Dual-Mascot (Cat + Clawd) Side-Panel Snap, Debounced Parabolic Rebound & Model-Selector Handoff Animation*: Eliminates teleportation when grabbing sliding mascots, stabilizes wide-screen landing positions, aligns mini-crab totem stacks, and ensures click-through never blocks model-menu dismissal.

### Security & Quality / 安全与质量加固

- **CodeQL 告警修复与安全稳定性审计收口**：消除 CodeQL Alerts #30/#31 与正则多项式回溯隐患，完成多轮专项安全与稳定性审计并修复全部 27 项问题。
  - *CodeQL & Security Audit Hardening*: Resolves CodeQL Alerts #30/#31 and polynomial regex backtracking risks, closing all 27 security and stability findings identified during audits.

### Acknowledgements / 开源致谢

- 明确致谢 **[yiheng8023/antigravity-chinese](https://github.com/yiheng8023/antigravity-chinese)**（`v3.3.19`, `MIT License`, `Copyright (c) 2026 Antigravity Chinese Localization Contributors`）提供的中文本地化词库与前端 DOM 翻译匹配思路参考。
  - *Acknowledgements*: Gratefully acknowledges **[yiheng8023/antigravity-chinese](https://github.com/yiheng8023/antigravity-chinese)** (`v3.3.19`, `MIT License`, `Copyright (c) 2026 Antigravity Chinese Localization Contributors`) for the Chinese localization dictionary and frontend DOM translation pattern reference.

## [1.0.4] - 2026-11-21

### Added / 新增特性

- **插件自动检测更新、可选自动更新开关（默认关闭 `autoUpdate: "off"`）与热加载更新**：新增独立 Node 后端 `sidecars/daemon/update-service.mjs`（零前端外网请求，启动 `45s` 首检 + `6h` 周期，手动检查 `10s` 冷却），仅信任 GitHub 官方域名白名单（`api.github.com` / `github.com` / `objects.githubusercontent.com` / `release-assets.githubusercontent.com`）与最多 5 跳逐跳重定向校验、`64 MiB` 流式下载限流及 **SHA-256 强制 Fail-Closed 校验**（无 `digest` 或 `SHA256SUMS.txt` 直接拒绝执行）；CI 发布工作流（`.github/workflows/release.yml`）同步自动生成并上传 `SHA256SUMS.txt`。设置面板扩展至 **28 项**配置键（覆盖全 5 语种），在 **设置 → 关于** 提供检测状态、标题角标、一键热加载更新及「支持热加载即时生效，部分核心/样式或后台服务变更需强刷页面（`Ctrl+R` / `Cmd+R`）或重启」提示；Windows 支持静默原地升级并热注入所有已开窗口，源码仓支持 `git pull --ff-only` 热推并标注底层变更，macOS 提供官方 `.dmg` 下载链接引导。
  - *Auto-Update Check, Optional Auto-Update Toggle (`autoUpdate: "off"` by Default) & Hot-Reload Upgrades*: Adds an isolated Node-side `sidecars/daemon/update-service.mjs` (zero outbound requests from renderer code; `45s` startup check + `6h` interval, `10s` manual cooldown) enforcing strict GitHub host allowlists with hop-by-hop redirect validation, a `64 MiB` download cap, and **mandatory fail-closed SHA-256 verification** against release `digest` / `SHA256SUMS.txt` (simultaneously generated and uploaded by `.github/workflows/release.yml`). Expands the settings schema to **28** validated keys across all 5 languages, adding status badges, one-click hot-reload updates, and reload/restart guidance in **Settings → About**; supports silent in-place upgrades with live multi-window hot-reinject on Windows, `git pull --ff-only` hot-sync with core-change notices for source repos, and official `.dmg` release links on macOS.
- **设置页「一键卸载（可选清除数据）」与遥测磁盘 LRU 治理**：在 **设置 → 关于** 新增带内联二次确认的卸载入口（默认不勾选清除数据，自动将 `config.json` 备份至 `~/.gemini/config/obsidian-prism-config.backup.json` 并在重装时自动恢复）；勾选清除数据（统一 `--purge-data` 标识覆盖 Windows / macOS / CLI）可精准清理插件配置、缓存、12 个自有 `localStorage` 键及 `telemetry/` 目录，三端强制拦截符号链接/重解析点、`AG_PRISM_TELEMETRY_DIR` 环境变量归属校验及三大用户数据红线目录及其任意子目录（`conversations_archive`、`prism-knowledge-space`、`Antigravity-Spark`）。为 `history.mjs` 与 `usage.mjs` 新增跳过并发活跃文件的 LRU 磁盘容量上限自动修剪（`UsageLedger` 默认上限 `256` 文件）。
  - *In-Settings One-Click Uninstall (Optional Data Purge) & Telemetry Disk LRU Governance*: Adds an inline-confirmed uninstall workflow in **Settings → About** (data purge unchecked by default; automatically backs up `config.json` to `~/.gemini/config/obsidian-prism-config.backup.json` and restores it on reinstall). Opting into purge (`--purge-data` across Windows, macOS, and CLI) cleanly removes plugin configs, caches, 12 Prism `localStorage` keys, and `telemetry/`, while strictly blocking symlinks/reparse points, unowned `AG_PRISM_TELEMETRY_DIR` overrides, and user-data redline directories (`conversations_archive`, `prism-knowledge-space`, `Antigravity-Spark`) and their descendants. Adds active-file-safe LRU disk pruning to `history.mjs` and `usage.mjs` (`UsageLedger` defaults to `256` files).

### Fixed / 核心缺陷修复

- **修复多套餐与跨版本「选择模型卡住」问题**：重写推理滑块点击捕获为严格 **Fail-Open** 机制，全面覆盖 **Jio / Free**（单档位 `Claude 4.6 (Thinking)`、`GPT-OSS 120B`、`Gemini 3.8 Flash (Minimal)`）、**Pro**（无 Carbon 及禁用态模型行）、**Ultra 20x** 以及 `v2.33`/`v2.34`/未来未知版本（React Fiber 失效时 100% 放行原生点击）。原生二级菜单隐藏规则受 `html[data-ces-slider-ready='1']` 条件门控并在关闭面板瞬间立即清理（修复 `justClosed` 漏清理与闭屏 `localStorage` 缓存失效）；消除双 `MutationObserver` 互激并将 Orchestrator WebGL2 首帧挂载延后 1 帧 `rAF`。
  - *Eliminate Multi-Tier & Cross-Version Model-Selector Deadlocks*: Rewrites effort-slider click interception as strictly **Fail-Open**, covering **Jio / Free** (single-tier `Claude 4.6 (Thinking)`, `GPT-OSS 120B`, `Gemini 3.8 Flash (Minimal)`), **Pro** (disabled/non-Carbon rows), **Ultra 20x**, and `v2.33`/`v2.34`/future hosts (100% native click pass-through whenever React Fiber lookup misses). Gates native submenu hiding behind `html[data-ces-slider-ready='1']` and clears it immediately on menu close (fixing `justClosed` cleanup and closed-state `localStorage` cache misses), eliminates dual `MutationObserver` feedback loops, and defers Orchestrator WebGL2 mount by one `rAF` frame.
- **修复思考翻译「中英混排中途停翻」并打通 5 国目标语种全链路**：重构前后端 `isAlreadyTargetLang` 判定逻辑，避免含中文片段的中英混排推理被误判跳过；修复 `res.skipped === true` 污染本地缓存与锁死渲染态的缺陷，统一 `zh-HK`/`zh-MO -> yue` 规范化与短文本边界判定，全面打通简中（`zh-CN`）、繁中（`zh-TW`）、粤语（`yue`）、英文（`en`）、日文（`ja`）目标语种提示词、机翻映射与按语种隔离缓存。
  - *Fix Mid-Stream Mixed-Language Translation Halts & End-to-End 5-Locale Support*: Refactors client/server `isAlreadyTargetLang` heuristics so mixed Chinese/English reasoning is no longer skipped prematurely, stops `res.skipped === true` from poisoning local caches or locking render state, normalizes `zh-HK`/`zh-MO -> yue` and short-text boundaries, and wires locale-isolated caching, prompts, and machine-translation targets across `zh-CN`, `zh-TW`, `yue`, `en`, and `ja`.

### Security & Compliance / 安全与 Google Antigravity 风控加固

- **降频防风控、去除原生原型链篡改与编译产物零外联**：拖动思考力度滑块改为仅松手（`pointerup`）提交 `1` 次请求；移除 `HTMLElement.prototype.focus` / `Element.prototype.focus` 全局原型链覆盖；`reserveSession` 缓存 `startCascade` 协议阶段消除重复试探报错；移除渲染进程直连 `translate.googleapis.com`（确保编译产物零 Google 翻译 / GitHub API 外网请求）；提高配额悬停冷却至 `20s` / 手动刷新冷却 `5s`，并将历史步骤批量折叠改为 `rAF` 分帧执行；全套单测扩展至 **297 项**，默认静态主包控制在 **`692,096 B`（`675.88 KiB` < `680 KiB` 硬上限）**。
  - *Rate-Limit & Anti-Detection Hardening, Zero Prototype Patching & Zero Renderer Outbound Calls*: Effort slider drags now commit once on `pointerup`; removes all `HTMLElement.prototype.focus` / `Element.prototype.focus` prototype overrides; caches `startCascade` protocol stage in `reserveSession` to eliminate repeated probing errors; removes direct renderer calls to `translate.googleapis.com` (guaranteeing zero Google Translate / GitHub API outbound requests in compiled bundles); increases quota hover cooldown to `20s` / manual cooldown to `5s` and slices historical step folding across `rAF` frames; expands automated tests to **297** cases while keeping the default static main bundle at **`692,096 B` (`675.88 KiB` < `680 KiB` hard cap)**.

### Platform Testing Note / 平台测试说明

> **Important / 重要说明**：本次 `v1.0.4` 的所有 Windows 安装包、守护进程、热更新、卸载及 Antigravity `v2.34.0` 真机功能均已完成编译与实测验证；macOS 端相关变更（`installer/macos/Setup/main.swift`、`installer/macos/Common/CdpClient.swift` 及 macOS 更新引导）由于当前为 Windows 开发环境，尚未在真实 macOS 设备上进行编译与实机测试，将在 GitHub Actions macOS CI 构建后进一步验证，macOS 用户如遇问题欢迎提交 Issue 反馈。
>
> All Windows installer, daemon, hot-update, uninstall, and live Antigravity `v2.34.0` features in `v1.0.4` have been compiled and verified on Windows. Because this release was prepared in a Windows development environment, macOS-specific changes (`installer/macos/Setup/main.swift`, `installer/macos/Common/CdpClient.swift`, and macOS update prompts) have not yet been compiled or tested on physical macOS hardware and will be verified on GitHub Actions macOS CI; macOS users are welcome to report any issues via GitHub Issues.

## [1.0.3] - 2026-11-21

### Fixed / Antigravity Desktop `v2.34.0+` 紧急兼容适配

- **修复推理等级滑块锁死、Orchestrator 专属「生长水晶 × 液态晶床」WebGL2 棱镜滑块与 Claude 图标联动**：适配 Antigravity `v2.34.0` 将 `selectorCtx.effortIndex` 索引键由展示名（如 `Gemini 4 Neon`）切换为 kebab-case slug（如 `gemini-4-neon`、`claude-opus-5-5`、`gemini-3.8-flash`）的变化，新增 `normalizeEffortIndex` 与统一 slug 归一化查表，全面恢复 7 组多档位模型的滑块拖动与准确档位着色。针对 `v2.34.0` 新增的可自选底层规划模型的 Orchestrator，保留原生右侧二级子菜单（Neon / Carbon / Argon / Claude Opus 5.5），同时以无框极简布局直接融入菜单，打造专属 WebGL2 棱镜推理滑块：**左侧**为随档位生长的凸起高光泽切割水晶（立体切面 + 顶面锐利玻璃反光丝 + 105px 近场色散 + 4 路星芒），**右侧**为凹陷的深冷晶床原胚底槽与轻柔慢流的类液体待结晶母液光晕（拖满 `Extra` / 减动效 / 关闭氛围光 / 关闭菜单自动回到 `0fps` 休眠），配 **`2×8px`** 双态光刻档位刻度与**深冷钛灰缎面游标**（外缘搭载与输入框同源、32px 小半径的鼠标跟随光谱棱镜边）；旧版不可调宿主则无损回退带微雕锁的静态 `Auto` 棱镜条。当 Orchestrator 选用 Claude 规划模型时，底部模型触发按钮自动切换为 Claude 品牌图标并同步阵营态。
  - *Effort Slider Unlock, Living-Crystal Orchestrator Prism Bar & Claude Icon Sync*: Adapts to Antigravity `v2.34.0`'s shift from display-name keys to kebab-case slugs in `selectorCtx.effortIndex` (`gemini-4-neon`, `claude-opus-5-5`, `gemini-3.8-flash`) via `normalizeEffortIndex` and unified slug lookup, restoring unlocked multi-tier dragging and accurate tier badges across all 7 model groups. For `v2.34.0`'s selectable-planner Orchestrator, keeps the native submenu while seamlessly blending a frameless WebGL2 prism slider into the menu: the **active left side** renders polished, glossy cut crystal (crisp facet depth, top glass specular ribbon, 105px spectral dispersion, and 4-anchor glints), while the **inactive right side** recesses into an etched crystal-bed channel with subtle slow-flowing precursor liquid caustics (automatically sleeping at `0fps` when full, reduced-motion, ambient-off, or menu-closed), paired with **`2×8px`** dual-contrast etched detent ticks and a **gunmetal titanium-grey knob** ringed by a compact 32px mouse-tracking composer prism rim (falling back to the laser-etched locked `Auto` bar on legacy hosts). Selecting a Claude planner under Orchestrator automatically shows the Claude brand icon and camp state on the composer trigger.
- **恢复遥测悬浮栏与 512K 上下文液瓶（只读宿主渲染器 `lsWrapper` 代理回退，0 B 主包增量）**：针对 Antigravity `v2.34.0` 的 `language_server` 取消命令行 `--csrf_token` 参数（改为 stdin 注入）导致本地直连遥测停摆的问题，新增纯 Node 侧只读回退适配器 `vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs`（保留 `v2.33.x` 及更早版本直连通道 100% 不变）。仅当无 CLI 凭据时自动切入 `renderer-proxy` 模式，复用宿主已认证的 `lsWrapper` 并严格限制 5 个只读 RPC 白名单与 UUID 校验；在渲染器端原地剥离所有 `systemPrompt`、`messagePrompts`、会话摘要正文、工具输出与 `tokenBreakdown` 子树，仅跨 CDP 传输数 KB 纯数字/时间戳结构，并将 Protobuf-ES `Timestamp`、`Duration`、oneof `remaining`、数字 `apiProvider` 枚举及 `step.case` 归一化为标准遥测协议，完整恢复实时速率（TPS）、首字延迟（TTFT）、缓存命中率、5h/weekly 额度组与 512K 实体试管。
  - *Telemetry Bar & 512K Context Vial Recovery (Read-Only Renderer `lsWrapper` Fallback, 0 B Main-Bundle Cost)*: Restores live telemetry on Antigravity `v2.34.0` where `language_server` no longer passes `--csrf_token` on the command line. Adds a Node-side read-only fallback (`renderer-rpc-adapter.mjs`) while keeping the direct HTTP path 100% intact for `v2.33.x` and earlier. Enforces a 5-method read-only allowlist and strict UUID validation, projects numeric/timestamp telemetry in-renderer while stripping all prompts, snippets, tool payloads, and token breakdown trees before crossing CDP, and normalizes Protobuf-ES `Timestamp`, `Duration`, oneof `remaining`, numeric `apiProvider`, and `step.case` fields back into live TPS, TTFT, cache hit rate, quota buckets, and 512K vial metrics.
- **恢复首页/面板用量统计（Usage Rollup）全量会话、步数、24 小时分布与子代理归属**：适配 `v2.34.0` 渲染器移除 `getAllCascadeTrajectories` 的变化，在 `renderer-proxy` 模式下通过只读 `discoverLocalConversations` 补齐 `searchConversations` 遗漏的本地 `.db` 会话 ID；`fetchUsageRollupBatch` 直接复用含完整 `steps[i].metadata.createdAt` 与 `invokeSubagent` 的投影轨迹，并修正 `usage-core.js` 对 `summaryObj.stepCount === 0` 的判定，修复步数归零、24 小时调用分布坍缩到单小时及子代理漏统的问题。
  - *Usage Rollup Full History, Step Counts, 24h Distribution & Subagent Recovery*: Compensates for the removal of `getAllCascadeTrajectories` in `v2.34.0` by supplementing `searchConversations` with read-only local `.db` ID discovery via `discoverLocalConversations`, reusing projected trajectories with full `steps[i].metadata.createdAt` and `invokeSubagent` links inside `fetchUsageRollupBatch`, and fixing `stepCount === 0` precedence in `usage-core.js` to restore accurate step counts, hourly distribution, and subagent attribution.
- **恢复 `v2.34.0` 正文流式动效与离线上下文估算选择器**：适配 `v2.34.0` 将回答正文容器由 `[data-testid="planner-response-text"]` 变更为 `[data-testid="agent-response"] [data-markdown-root]`，`stream-choreography.js` 与 `vendor/pulse-dashboard/inline-fallback.js` 同步扩展双版本选择器，全面恢复流式分段淡入、逐词水墨羽化与代码扫描动效。
  - *Streaming Prose Choreography & Fallback Selector Adaptation*: Extends `stream-choreography.js` and `vendor/pulse-dashboard/inline-fallback.js` to match both legacy `[data-testid="planner-response-text"]` and `v2.34.0` `[data-testid="agent-response"] [data-markdown-root]`, restoring streaming fade-ins and code-scan animations.

### Changed & Optimized / 性能优化、模型目录补全与测试稳定化

- **消除 `renderer-proxy` 模式每 15 秒重复扫描进程开销**：将 `AntigravityClient.discover()` 在 `renderer-proxy` 模式下的缓存周期由 `15s` 延长至 `120s`（错误时立即强刷），消除 `v2.34.0` 后台周期性拉起 PowerShell/netstat 寻找 `--csrf_token` 的 CPU 尖峰；同步在 `renderer-proxy` 模式下跳过依赖直连 CSRF 的后台 worker 线程，并将代理投影上限对齐 `8 MiB`。
  - *Eliminate 15s Process-Discovery Churn in `renderer-proxy` Mode*: Extends `AntigravityClient.discover()` cache TTL from `15s` to `120s` under `renderer-proxy` (still refreshing immediately on error) to stop periodic PowerShell/netstat scans, skips direct-CSRF background worker spawning in proxy mode, and aligns the projected trajectory budget to `8 MiB`.
- **补全 Gemini 4 系列与 Orchestrator 变体识别、稳定化跨平台 CI 与主包预算控制**：完善 `usage.mjs`、`context.mjs`、`model-glyph-crystal.js` 对 `Gemini 4 Neon / Carbon / Argon / Hydrogen` 与 `Orchestrator (Neon|Carbon|Argon)` 的家族和展示名识别；加固 `renderer-rpc-adapter.mjs` 对字符串型 `modelOrAlias.choice.value` 防 `NaN` 保护与按修改时间降序截断；稳定化 `test/vendor-coexist.test.mjs` 在 macOS CI 下的异步回调轮询时序；零新增 WebGL2 Uniform 完成滑块分区着色器升级，默认静态主包控制在 **`684,659 B`（`668.61 KiB`）**（严格低于 `670 KiB` / `686,080 B` 硬红线，余量 **`+1,421 B`**），新增 `test/v234-compat.test.mjs` 回归套件使全仓自动化测试扩展至 **276 项**。
  - *Gemini 4 / Orchestrator Catalog Updates, CI Stability & Main-Bundle Discipline*: Adds `Gemini 4 Neon / Carbon / Argon / Hydrogen` and `Orchestrator (Neon|Carbon|Argon)` recognition across `usage.mjs`, `context.mjs`, and `model-glyph-crystal.js`, guards non-numeric `modelOrAlias.choice.value` against `NaN` and sorts summaries by recency before truncation in `renderer-rpc-adapter.mjs`, replaces a fixed-delay wait in `test/vendor-coexist.test.mjs` with bounded polling for macOS CI stability, upgrades the prism slider shader with zero new WebGL2 uniforms while keeping the default static bundle at **`684,659 B` (`668.61 KiB`)** (`+1,421 B` headroom under `670 KiB`), and adds `test/v234-compat.test.mjs` (bringing the suite to **276** tests).

## [1.0.2] - 2026-11-21

### Added / 新增特性

- **Chat 对话模式（Beta · 默认关闭，`sidebarStudio`）**：在 **设置 → 外观 → Beta 内容** 中新增 `Chat 对话模式 (Beta)` 实验性开关（默认关闭 `"off"`，支持运行期无感热开/热关，扩展外观控制中心至 **27 项**配置键并覆盖全 5 语种）。关闭态不编译客户端、不注册 CDP 绑定、不拉起后台服务；开启后通过独立按需模块注入 Code / Chat 双极工作台：
  - **Pure 纯对话隔离与动态白名单**：基于单会话级 `CustomAgentSpec` 实现默认零工具/零 MCP/零钩子隔离，在输入框提供内联策略胶囊（联网搜索、图片与文件、保留用户规则、`zeroTools` 零工具模式），并支持动态识别已安装插件与 MCP 配置单会话白名单，100% 保持全局 Code 权限零写入（`globalPermissionWrites === 0`）。
  - **Spark 单目录工作区与安全导入**：支持为单个目录创建隔离的 Spark 对话空间，内置跨平台原生目录选择器与文件夹浏览器，支持拖入/选择文件安全导入、自动冲突重命名与退出还原基线；跨平台共享目录识别兼容 Win32 大小写/尾斜杠、UNC、WSL `/mnt/<drive>/...` 与底层 File ID（`dev:ino`）。
  - **侧栏整理、批量操作与精简对话视图**：支持文件夹 CRUD、按时间分桶与会话拖拽归类、置顶/重命名/归档/还原/删除及多选批量操作（自动跳过运行中会话且绝不触碰 Code 会话）；运行态对话页提供顶栏快捷条（置顶、重命名、导出 Markdown、新建）、带推理档位（Low/Medium/High/XHigh）的 Gemini 模型菜单、`data-ag-chat-minimal` 极简 Pulse 轻卡片与启动提示词芯片。
  - *Chat Mode (Beta · Off by Default, `sidebarStudio`)*: Adds an experimental `Chat Mode (Beta)` toggle under **Settings → Appearance → Beta** (`"off"` by default, hot-toggleable without restart, expanding the validated settings schema to **27** keys across all 5 languages). In the off state, the client is never compiled, no CDP binding is registered, and no background service starts. When enabled via an isolated on-demand module, it adds a Code / Chat dual-mode workspace featuring: (1) **Pure** per-session `CustomAgentSpec` isolation with inline policy toggles (web search, images/files, user rules, `zeroTools`) and dynamic plugin/MCP allowlists while keeping global Code permissions untouched (`globalPermissionWrites === 0`); (2) **Spark** single-directory workspaces with native folder pickers, safe file drag-and-drop import, and cross-platform Win32/UNC/WSL/`dev:ino` shared-directory detection; (3) sidebar folder drag-and-drop grouping, multi-select batch actions (skipping running/Code sessions), chat topbar actions (pin, rename, Markdown export, new chat), Gemini reasoning-tier model menu, minimal Pulse cards, and starter chips.
- **对话库体积体检与离线安全归档工具（`npm run archive:conversations`）**：在 **设置 → 关于** 中自动体检本地对话库体积与历史隐藏子代理占比（5 语种界面），支持一键生成离线安全归档与无损还原脚本，缓解大量历史子代理会话堆积导致的 `language_server` 内存膨胀。归档全程**只移动不删除**，将 `.db` + `.db-wal` + `.db-shm` 三件套捆绑移入带 `manifest.json` 的独立批次目录，完整保留主对话与活跃子代理并支持一键无损还原与异常批次恢复。
  - *Conversation Storage Health & Offline Archiver (`npm run archive:conversations`)*: Adds 5-language local conversation DB diagnostics in **Settings → About** and one-click offline archive/restore script generation to curb `language_server` memory bloat from accumulated hidden subagent `.db` files. Strictly move-only (never deletes), bundling `.db` + `.db-wal` + `.db-shm` sets into manifest-tracked batches while preserving main conversations and active subagents, with lossless restore and recovery support.
- **Windows & macOS 交互式安装确认流程**：双端图形安装器（`installer/setup/Program.cs` 与 `installer/macos/Setup/main.swift`）打开后改为先做只读环境预检（检测 Antigravity Desktop 路径/版本/调试端口及现有安装态，零文件写入），由用户显式点击 **「立即安装」/「重新安装 / 升级」**、**「卸载并恢复原版」** 或 **「取消」** 后才执行操作，不再双击即自动静默安装；命令行 `--silent` 自动化链路保持完全兼容。
  - *Interactive GUI Install Confirmation (Windows & macOS)*: Both desktop installers now run a read-only environment preflight on launch (zero writes) and wait for explicit user choice (**Install / Reinstall & Upgrade**, **Uninstall & Restore**, or **Cancel**) instead of auto-installing immediately; `--silent` CLI automation remains fully compatible.
- **本地可视化光学与 `/studio` 预览工作台（`npm run workbench`）**：随开源仓库提供完整的本地 `workbench/` 工程预览台，支持 Single / Split / Quad / Matrix 四模式实时调参及隔离沙盒化的 `/studio` 双极 Chat 交互预览与项目级权限审计抽屉；全仓自动化测试扩展至 **270 项**，覆盖 Ubuntu 24.04 / Windows / macOS 三平台 CI 与 CodeQL 安全门禁。
  - *Local Optical & `/studio` Preview Workbench (`npm run workbench`)*: Includes the local `workbench/` visual preview suite (Single / Split / Quad / Matrix optical inspector plus sandboxed `/studio` Chat preview with project-scoped permission audit drawer), backed by **270** automated tests across Ubuntu 24.04, Windows, and macOS CI plus CodeQL security gates.

### Changed & Optimized / 架构与性能优化

- **Host Turbo 运行态减负与 GPU 纹理显存回收**：新增非侵入式 Host Turbo 优化——将宿主重复内联注入的 `alert.css` 去重为 `<head>` 单例（保留 React 原节点仅置 `disabled=true`，卸载时无损还原）；为对话图片自动补齐 `decoding="async"` 与 `loading="lazy"`；窗口失焦 `1.2s` 后暂停呼吸/旋转/Shimmer 动画并在恢复焦点或交互时 **`0ms` 瞬时唤醒**；侧栏折叠态与隐藏（`0×0`）扩展面板 iframe 自动跳过样式采样与主题推送并由 `ResizeObserver` 在显露时即时补推；已完成的历史 `<pre>` 代码块缓存短路跳过子节点重扫；`ag-v2-chroma-fx` 粒子画布在空闲及动画结束后自动回收至 `0×0` 释放 GPU 纹理显存。
  - *Host Turbo Runtime Relief & GPU Texture Reclamation*: Deduplicates repeated inline host `alert.css` `<style>` tags into a `<head>` singleton (restored losslessly on teardown), applies `decoding="async"` / `loading="lazy"` to images, pauses ambient/shimmer animations `1.2s` after window blur with `0ms` instant wake on focus/input, skips style reads and `postMessage` for collapsed/hidden extension iframes (syncing via `ResizeObserver` on reveal), short-circuits sealed `<pre>` code-block scans, and reclaims idle `ag-v2-chroma-fx` particle canvases to `0×0` to free GPU memory.
- **后台遥测引擎与 Daemon 内存/轮询瘦身**：`vendor/pulse-dashboard/` 改用持久化 HTTP Keep-Alive 连接池（`maxSockets: 2`）并在 `GetCascadeTrajectoryGeneratorMetadata` 默认传入 `includeMessages: false`；`TrajectoryJson` 为被 Schema 丢弃的超大字段引入零分配丢弃快路径；多级内存与轮询预算全面收紧（`trajectory-reader` `4 MiB`、`store` `32` 会话 LRU 并保护处理中后台任务、`delegated-usage` `2 MiB`、Worker 老生代上限收紧至 `48 MB` / `32 MB` 并补充 OOM 诊断字段）；思考转译内存缓存上限收敛至 `400` 条；Daemon 支持 `telemetryModule === 'off'` 或闲置 `120s` 自动释放遥测客户端，并延长后台摘要缓存至 `15s`。
  - *Background Telemetry & Daemon Memory Slimming*: Switches `vendor/pulse-dashboard/` to persistent Keep-Alive HTTP pooling (`maxSockets: 2`) with `includeMessages: false`, adds a zero-allocation discard fast path in `TrajectoryJson`, tightens memory/polling budgets (`4 MiB` reader, `32`-session LRU protecting active background jobs, `2 MiB` delegated usage, `48 MB` / `32 MB` worker old-space caps with OOM diagnostics), trims translator in-memory cache to `400` entries, and releases idle telemetry clients in Daemon after `120s` (or when `telemetryModule === 'off'`).
- **Chat 列表节流与静态主包无损压缩（`662.15 KiB < 670 KiB`）**：`live-host-adapter.mjs` 实施 `lastKnownById`（`<= 2000`）与已删会话 tombstone（`<= 1000` / 5 分钟 TTL）封顶，`sidebar-client.js` 引入确定性时间戳、隐藏页签跳过同步与渲染签名短路防无效 DOM 重建；`cdp.js` 落地带严格接口/关键字/预处理保护的 `minifyGlsl` 局部变量压缩、声明值安全 6→3 位 Hex 色值压缩与安全成员访问池化，`thought-settings-ui.js` 精简 5 语种字典表并整数化品牌 SVG 坐标，使默认静态主包收敛至 **`678,046 B`（`662.15 KiB`）**，留足 **`+8,034 B`** 安全余量。
  - *Chat Throttling & Lossless Main Bundle Slimming (`662.15 KiB < 670 KiB`)*: Bounds `lastKnownById` (`<= 2000`) and deleted tombstones (`<= 1000` / 5m TTL), adds deterministic timestamp parsing and render-signature DOM diff skipping in `sidebar-client.js`, and adds interface-safe `minifyGlsl` local-identifier shortening, safe 6-to-3 hex CSS compaction, compact 5-language dictionaries, and integer SVG coordinates—bringing the default static bundle down to **`678,046 B` (`662.15 KiB`)** with `+8,034 B` headroom.

### Security / 纵深安全加固

- **Thought Translator 全量 IPv6 SSRF 防护与凭据防泄漏**：`translator-service.mjs` 新增完整 IPv4 / 8 段 IPv6 解析，严格拦截未指定地址、链路本地（`169.254.0.0/16`、`fe80::/10`）、云元数据（`fd00:ec2::/32`、`100.100.100.200`、`.metadata.google.internal`）以及 IPv4-mapped、IPv4-translated、IPv4-compatible、NAT64、6to4 变体封装，收紧无密钥本地 ULA 前缀正则防止公网域名误放行；自定义 `baseUrl` 被安全规则拦截时直接拒绝发请求并报错，杜绝静默回退至 `api.openai.com` 导致第三方 API Key 泄漏。
  - *Full IPv6 SSRF Defense & API Key Leak Prevention*: Adds complete IPv4 / 8-hextet IPv6 parsing in `translator-service.mjs` to block link-local, unspecified, cloud-metadata, IPv4-mapped/translated/compatible, NAT64, and 6to4 bypasses, tightens keyless local ULA prefix matching against public-domain spoofing, and rejects blocked custom `baseUrl` values outright rather than silently falling back to `api.openai.com` with third-party credentials.
- **Chat Beta 后端硬门禁、Fail-Closed 隔离与沙盒防护**：`inject.js` 与 `sidecars/daemon/main.mjs` 对 `SIDEBAR_BINDING` 实施关闭态零注册 + `JSON.parse` 前置硬拦截、主 Frame 与文档代际强校验及销毁撤权、基于标准化动作的 `Buffer.byteLength` 载荷上限（`128 KiB` / `12 MiB`）与 `setPrefValue(s)` 客户端拒载；`sidebar-client.js` 在 Chat 隔离构包失败时强制 fail-closed 拒发绝不回退无隔离参数，关闭态零监听零轮询并对称解绑；`sidebar-service.mjs` 与 `live-host-adapter.mjs` 加固 `sandboxRoot` 复核、扩大危险导入扩展名拦截清单、阻断原型污染键并全面采用零 Shell 拼接参数数组调用。
  - *Chat Beta Backend Gating, Fail-Closed Isolation & Sandbox Hardening*: Enforces disabled-state zero binding registration and pre-parse gating on `SIDEBAR_BINDING`, main-frame/document-generation verification with teardown revocation, normalized-action `Buffer.byteLength` payload caps (`128 KiB` / `12 MiB`), and client `setPrefValue(s)` rejection; enforces fail-closed Chat message send/creation isolation and zero-listener disabled state in `sidebar-client.js`; hardens `sandboxRoot` verification, blocked import extensions, prototype-pollution filtering, and zero-shell native picker invocations.
- **双端安装器、归档器与守护进程文件系统安全加固**：`installer/setup/Program.cs` 新增 Zip Slip 路径前缀边界校验、重解析点/符号链接链拦截、系统与用户根目录防误删护栏、PID 命令行身份复核，并以 `powershell.exe -EncodedCommand` + 环境变量替代 `cmd.exe` 字符串拼接；`conversation-archive.mjs` 升级全平台 `language_server` / 宿主进程检测（涵盖 Windows 平台后缀进程且查询异常 fail-closed）、CLI 非法数值参数 fail-closed 拒绝、逐级防符号链接与 `0o700` 辅助脚本权限；`main.mjs`、`tools/install-plugin.cjs` 与 `cdp.js` 全面对齐 `O_EXCL ('wx')` 排他原子写、`0o600` 权限、双向防符号链接及跳过 `.daemon.pid` / `*.log` / `*.tmp`。
  - *Installer, Archiver & Daemon Filesystem Hardening*: Adds Zip Slip prefix checks, reparse-point chain blocking, protected system/user root uninstall guards, PID identity checks, and `powershell.exe -EncodedCommand` (replacing `cmd.exe`) in `Program.cs`; hardens `conversation-archive.mjs` with full-platform `language_server` / host process detection (fail-closed on query error), strict CLI numeric validation, symlink-chain rejection, and `0o700` helper scripts; aligns `main.mjs`, `install-plugin.cjs`, and `cdp.js` on `O_EXCL ('wx')` atomic writes, `0o600` permissions, and symlink defenses.
- **Workbench、Omni、Host Bridge 硬化与 CodeQL 告警修复**：`workbench/server.cjs` 补齐 `fs.realpathSync` 根目录校验及回环 Host / Origin / `Sec-Fetch-Site` / `X-Studio-Token`（`timingSafeEqual`）核验；`workbench/app.js` 收敛 DOM 属性白名单，`main.mjs` 补全 `SIDEBAR_BINDING` 数值转义屏障，修复全部 CodeQL 告警；`workbench-page.mjs` 移除 `postMessage` 本地完整路径并锁定 `targetOrigin`；`host-workbench-enhancer.js` 限制扩展面板 iframe 主题 `postMessage` 仅放行 `plugin://`、`vscode-webview://` 及本地回环源。
  - *Workbench, Omni & Host Bridge Hardening (0 CodeQL Alerts)*: Adds `fs.realpathSync` containment and loopback Host/Origin/`Sec-Fetch-Site`/`X-Studio-Token` (`timingSafeEqual`) checks in `workbench/server.cjs`, allowlists DOM attributes in `workbench/app.js` and sanitizes `SIDEBAR_BINDING` eval IDs in `main.mjs` (bringing open CodeQL alerts to **0**), strips local full paths from `workbench-page.mjs` `postMessage`, and restricts extension iframe theme `postMessage` to `plugin://`, `vscode-webview://`, and loopback origins.

### Fixed / 缺陷修复

- **消除虚拟滚动切换会话误闪烁与双极切换干扰**：`stream-choreography.js` 改用真实会话标识（`data-cascade-id` / `href`）替代易随虚拟滚动漂移的列表下标 `selIdx` 判定会话切换，并新增 `suppressEntryMotion` 与 Chat 模式宠物让位逻辑。
  - *Virtual-Scroll Session Flicker & Dual-Mode Transition Fixes*: Tracks real session IDs (`data-cascade-id` / `href`) instead of shifting virtual-scroll DOM indices in `stream-choreography.js`, adding `suppressEntryMotion` and Chat-mode mascot clearance.
- **修复样式自愈指纹、Beta 分栏持久化与生命周期并发竞态**：对齐 `data-ag-cs-flat` 长度指纹自愈及热刷新清除逻辑；修复设置面板重启后丢失 **Beta 内容** 分栏状态的问题并去重内联 Repo 桥接；`ui-runtime.js` `teardownCore()` 清理游离 `220ms` 脉冲条校准定时器；`main.mjs` 将 `verifyAndHealEntry` 纳入 `_runEntryExclusive` 串行队列并修复 `_handleStorageAction` `NaN` 索引时间跳过刷新及 `ensureLsClient` 并发释放问题；清理多处未引用死代码与冗余 CSS。
  - *Style Self-Healing, Beta Tab Persistence & Concurrency Fixes*: Aligns `data-ag-cs-flat` length-fingerprinted self-healing, fixes **Beta** sub-tab persistence in `settings-panel.js`, cancels pending `220ms` pulse-bar timers on `teardownCore()`, serializes `verifyAndHealEntry` via `_runEntryExclusive`, fixes `NaN` storage-index refresh and `_telemetryInFlight` protection in `_handleStorageAction`, and removes dead helpers/CSS.
- **修复 macOS 跨平台兼容性与全链路版本/协议元数据**：`conversation-archive.mjs` 兼容 macOS 系统根符号链接（`/var -> private/var`、`/tmp -> private/tmp`）同时严格拒绝其他任意符号链接，并修正大小写不敏感 APFS 下的路径共享断言；统一全仓版本号与许可证标识为 **`1.0.2`** / **`GPL-3.0`**（含 `package.json`、`plugin.json`、`CITATION.cff`、`app.manifest`、`workbench/app.js`、Issue 模板与安装器兜底）。
  - *macOS Compatibility & Version/License Alignment*: Allows macOS system root links (`/var`, `/tmp`) in `conversation-archive.mjs` while keeping all other symlinks blocked, fixes case-insensitive APFS path assertions in tests, and aligns `1.0.2` / `GPL-3.0` metadata across all manifests, templates, installers, and workbench views.

## [1.0.1] - 2026-11-18

### Added / 新增特性

- **Omni 宿主原生右侧内置浏览器联动与 `v2.33.0+` 官方优先礼让 (`omniModule` / `linkTarget`)**：对宿主原生 `<a href="http...">` 链接 100% 礼让官方内置路由、页内搜索、外链确认窗与原生右键菜单，同时对纯文本裸 URL / `localhost` 端口与思考转译内链接直连宿主原生右侧可拖拽拉伸、多标签可关闭的内置 Browser Tab（基于宿主隔离 `wcvBrowser` 真内核渲染与 `browser-hole-ancestor` 全链路透明视口穿透，同步兼容 `v2.33.0+` 宿主右侧面板签名）。
  - *Omni Native Right-Pane Browser Tab Integration & `v2.33.0+` Stock-First Yielding (`omniModule` / `linkTarget`)*: Yields 100% of stock `<a href="http...">` clicks and context menus to the host's native `defaultLinkOpenTarget`, in-page search, and confirmation modals, while routing bare URLs, `localhost` ports, and translated links into native resizable, multi-tab closable host Browser Tabs (`wcvBrowser` isolated views with `browser-hole-ancestor` transparent viewport pass-through and `v2.33.0+` right-pane scope compatibility).
- **零悬停干扰纯右键操作菜单**：日常阅读保持零悬停浮条干扰，仅在右键点击（`contextmenu`）裸链接、文件药丸、Artifact 卡片、代码块路径头或 Mermaid 图表时弹出操作菜单，支持内外部浏览器/检视台打开、在文件夹中定位选中、复制绝对/相对路径、作为 `@引用` 填入输入框及 Mermaid 图表无损缩放。
  - *Right-Click Context Menu (Zero Hover Clutter)*: Keeps reading surfaces free of hover toolbars; surfaces actions strictly on `contextmenu` over bare links, file pills, Artifact cards, code headers, and Mermaid diagrams (open in side-pane/default app, reveal in folder, copy absolute/relative paths, insert as `@mention` into composer, and zoom Mermaid diagrams).
- **本地 `127.0.0.1` 流式媒体网关与超限文件自动接管检视台**：内置仅绑定本地回环接口的随机令牌鉴权 HTTP `206 Range` 流式网关，对宿主正常支持的 `<= 200MB` 音视频及原生 CSV/PDF/HTML 预览 100% 礼让官方预览器，仅当宿主右侧边栏报体积超限（`> 20MB` / `> 200MB`）或无预览时自动原位接管为五大流式检视台（切回正常文件自动卸载还原）：① 大体积视频逐帧步进（`1/30s`）、倍速、`A-B` 区间循环与当前帧无损 PNG 截图；② 音频实时波形渲染与毫秒级时间码打点；③ SVG 与透明图像棋盘格无损缩放画布及 `1x/2x/4x` PNG 光栅化导出；④ 本地 HTML 响应式视口沙盒与 PDF 原生流式阅读；⑤ `CSV/TSV/JSONL` 冻结表头检索排序分页与 `TTF/OTF/WOFF2` 字体多字号瀑布流样张预览。
  - *Loopback HTTP `206 Range` Streaming Gateway & Unsupported-File Auto-Upgrade*: Adds a loopback-only (`127.0.0.1`) token-authenticated streaming server that yields cleanly to native host viewers (`<= 200MB` media, CSV, PDF, HTML, images) and automatically upgrades `> 20MB` / `> 200MB` size-limit or unsupported views in-place into five workbenches: (1) frame-stepped (`1/30s`) large video inspection, `A-B` loop, and lossless PNG frame capture; (2) real-time audio waveform rendering with millisecond markers; (3) checkerboard SVG/transparent-image zoom canvas with `1x/2x/4x` PNG export; (4) responsive local HTML sandboxes and streaming PDF reader; (5) frozen-header `CSV/TSV/JSONL` table search/sorting/pagination and `TTF/OTF/WOFF2` font waterfall specimens.
- **`CSS.highlights` 零 DOM 篡改逐词水墨羽化流式淡入与裸链接激活**：采用 CSS Custom Highlight API 实现主对话与原生思考流的五级 `::highlight(ag-stream-f0..f4)` 逐词水墨羽化淡入（配合思考转译 Smooth Token Pacer 柔焦步进引擎，完结即归零至 `0fps`），并无损激活对话与终端内的裸 `http(s)://`、`localhost` 端口与本地文件路径，零 `replaceChild` 节点拆分，100% 保持宿主 React 19 `HostText` 节点完整。
  - *Zero-DOM-Mutation Ink-Feather Streaming Fade & Bare URL/Path Activation (`CSS.highlights`)*: Delivers 5-stage `::highlight(ag-stream-f0..f4)` word-level ink-feather streaming fade-ins across main responses and native thinking blocks (paired with a Smooth Token Pacer soft-focus engine in Thought Translator that settles to `0fps` on completion), while activating bare URLs, `localhost` ports, and local file paths without splitting or detaching host React 19 `HostText` nodes.
- **工作台与扩展面板适配、26 项设置扩展与思考转译增强**：新增 `plugin://*` 扩展面板四主题变量实时同步桥、已完成长代码块（`>= 48` 行）Sticky 吸顶与手动折叠、左侧会话导轨章节刻度与悬停大纲过滤（含 `Alt+↑/↓` 轮次跳转）、三态 `0fps` 静态语义边缘余晖；设置中心扩充至 **26 项**可校验配置键（含 `omniModule`、`linkTarget`、5 档强调色含纯银钛单色 `mono`、3 档圆角、4 档代码字体与连字、环境光浓度、双语对照视图），提供三档场景预设（完整光效 / 专注编码 / 静默省电）、脱敏 JSON 导入/导出备份与已存翻译 API Key 一键清除按钮；思考转译新增 `file://` 行号药丸还原、本地免密 Ollama/LM Studio/vLLM 直连与并发限流队列；双端独立安装器支持直接部署完整本地插件树。
  - *Host Workbench Integration, 26-Key Settings Center & Thought Translator Upgrades*: Adds real-time four-theme token syncing for `plugin://*` extension iframes, sticky headers with manual folding for completed code blocks (`>= 48` lines), conversation rail outline filtering with `Alt+↑/↓` navigation, and three-state `0fps` semantic edge cues; expands the settings schema to **26** validated keys with three scene presets (Full Visuals / Deep Focus / Silent Eco), sanitized JSON config backup/restore, and one-click stored API key clearing; adds `file://` line-number jump pills, keyless local LLM endpoints, concurrency queuing, and full local plugin deployment in Windows/macOS installers.

### Changed & Optimized / 架构重构与优化

- **`ui-runtime.js` 微内核拆分**：将原单体运行时重构为轻量微内核加 6 个独立控制器模块（`home-studio-panel.js`、`home-ripple-host.js`、`model-glyph-crystal.js`、`stream-choreography.js`、`prism-rim-canvas.js`、`host-workbench-enhancer.js`）。
  - *Microkernel Runtime Split*: Decomposes `ui-runtime.js` into a compact microkernel orchestrating 6 independent controller modules.
- **全局共享字符串池编译与按需动态注入**：`cdp.js` 引入跨模块共享字符串池、GLSL 着色器预压缩与内嵌 CSS 常量折叠，静态主包体积收敛至 **`669.08 KiB`**（低于 `670 KiB` / `680 KiB` 门限），Omni 客户端通过独立按需模块注入；增量配置刷新构建耗时降至 **`< 3.6ms`**，并在 300Hz 高刷屏下将稳态背景极光限频至 `~30fps`、空闲 `1.2s` 转入 `0fps` 休眠。
  - *Shared-Pool Compiler & On-Demand Injection*: Upgrades `cdp.js` with a cross-module shared string pool, GLSL minification, and CSS constant folding (`669.08 KiB < 670 KiB` static main bundle, plus on-demand Omni client injection); reduces warm config refresh builds to `< 3.6ms` and enforces `~30fps` steady-state throttling with `0fps` idle sleep on 300Hz displays.
- **长会话运行态零损性能优化与思考缓存零阻塞重构（`52.5×` 流式帧率跃升）**：对核心渲染管线与全模块实施 `O(1)` 缓存与批量读写分离（含 `smooth-caret` 选区快筛后置滚动读取、`prism-rim-canvas` 几何缓存读写拆相、双流 `CSS.highlights` 同名桶零冲突共享及阻断外部 Pulse 2s 重注入回流死锁）；全链路重构思考转译存储缓存，采用 `checkVisibility()` 拦截外层折叠组幽灵 DOM 水合、视口 `800px` 捕获滚动懒水合、消除折叠块 `preload` 缓存命中重复大正则、L1 热窗口空闲防抖刷盘、`custom` 风格标签首帧命中与 Daemon 单飞异步原子落盘，在 `34k+` 节点超长活跃会话流式并发压测下帧数提升 **`52.5×`**、帧间隔 P50 降至 **`3.30ms`**、满缓存流式耗时比空缓存反降 **`74.5%`**，且 100% 保留全部光学与动效细节。
  - *Zero-Visual-Loss Long-Session Optimization & Lock-Free Thought-Cache Overhaul (`52.5×` Streaming FPS Boost)*: Implements `O(1)` caching and strict DOM write/read phase separation across all runtime modules (`smooth-caret` fast-path selection gating, two-phase `prism-rim-canvas` geometry reads, conflict-free shared `CSS.highlights` buckets, and external Pulse re-injection deadlock prevention); overhauls Thought Translator storage caching with `checkVisibility()` hidden-ancestor ghost-DOM suppression, `800px` viewport-band lazy hydration on captured scroll, `O(1)` folded-preload regex/hash elimination, L1 hot-window idle-debounced flushes, first-frame persisted `custom` style-tag hits, and Daemon single-flight async atomic disk writes—delivering a `52.5×` streaming frame-rate boost (`3.30ms` P50 frame interval, `0.00ms` forced synchronous layout, and `74.5%` lower task time under full cache) in `34k+`-node sessions.
- **遥测引擎对齐 `v0.9.1`、饱满光学配额条与 1:1 原版像素点阵滑块**：`vendor/pulse-dashboard/` 对齐上游 `ATtacK030130/antigrative-dashboard` `v0.9.1`（MIT），重塑饱满实心光学渐变配额条，支持主会话与 Swarm/子代理 Token 消耗拆分、Cache 命中率与基于 CDP 进程族谱的多实例归属；Windows 平台采用 `NtQueryInformationProcess` 零 WMI 内核直读快车道（`< 520ms`），内置胶囊采用独立 `#ag-prism-pulse-bar` 宿主标识并在新建会话首页自动隐退，上下文试管卡片收敛为黄金紧凑比例且右边界向内对齐主输入框；推理等级滑块 1:1 忠实还原原版 Claude / Gemini 高对比像素方块点阵、档位刻度圆点与 `High` 档发光细边框，并支持 `mono` 纯银钛与全局动效档位联动。
  - *Telemetry `v0.9.1` Alignment, Solid Optical Quota Bars & 1:1 Pixel-Matrix Effort Slider*: Aligns `vendor/pulse-dashboard/` with `ATtacK030130/antigrative-dashboard` `v0.9.1` (MIT) with redesigned solid optical-gradient quota bars, main vs. Swarm/subagent token attribution, cache hit rate, and CDP process-lineage discovery; introduces a zero-WMI `NtQueryInformationProcess` fast path on Windows (`< 520ms`), dedicated `#ag-prism-pulse-bar` host isolation (auto-hidden on New Conversation home screens) with compact right-aligned context vial cards, and 1:1 faithful Claude / Gemini pixel-dot matrix, detent dots, and `High`-tier luminous border rendering on the effort slider.
- **冗余配置键与遗留文件清理**：清退 3 个零前端消费者的历史配置键（`ringMode`、`effortSliderStyle`、`effortAccent`），移除 `vendor/pulse-dashboard/compat/` 下 8 个无引用的遗留文件，并清理未引用的多语言死词条、冗余精灵表与废弃 CSS 样式。
  - *Legacy Key & Dead-File Cleanup*: Retires 3 unreferenced legacy config keys (`ringMode`, `effortSliderStyle`, `effortAccent`), removes 8 unused legacy files under `vendor/pulse-dashboard/compat/`, and prunes unused localization entries, sprite tables, and stale CSS rules.

### Security / 纵深安全加固

- **本地 HTML 预览单目录 HMAC 子令牌与沙盒隔离**：`/sandbox` 挂载采用 `HMAC-SHA256(secret, mountId)` 派生的单目录只读子令牌（严禁访问 `/meta`、`/stream`、`/viewer` 等其他路由，带滑动 TTL 淘汰），预览容器剥离 `allow-same-origin` 以不透明源（opaque origin）沙盒运行。
  - *Per-Directory HMAC Sub-Tokens & Opaque Sandbox Isolation*: Protects local HTML preview mounts with `HMAC-SHA256(secret, mountId)` read-only sub-tokens (isolated from `/meta`, `/stream`, and `/viewer` with sliding TTL eviction) inside opaque `sandbox` iframes without `allow-same-origin`.
- **CDP 特权绑定顶层主 Frame 上下文校验**：守护进程与跨平台 Watcher 追踪顶层 `mainFrameId` 与主世界执行上下文 ID，拒绝任何子 `<iframe>` 发起的 `__agPrism*` CDP Binding 越权调用。
  - *Top-Level Frame Verification on CDP Bindings*: Enforces top-level `mainFrameId` and main-world context validation across all `__agPrism*` CDP bindings, rejecting sub-`<iframe>` RPC calls.
- **敏感凭据文件双重拦截与远程 UNC 阻断**：本地流式网关在 `realpath` 解析前后双重拦截敏感凭据文件（`.env*`、`.ssh`、`.aws`、私钥证书、浏览器凭据库及本地翻译密钥配置等），并阻断远程 Windows UNC 网络路径（防范 NetNTLMv2 哈希泄露）与危险可执行快捷方式。
  - *Sensitive Credential & Remote UNC Blocking*: Applies pre- and post-`realpath` denylists for `.env*`, `.ssh`, `.aws`, private keys, browser credential stores, and local translator config files, while blocking remote Windows UNC paths (preventing NetNTLMv2 hash leakage) and executable shortcuts.
- **跨站请求防护、线性白名单 SVG 净化与 CodeQL 全链路硬化**：流式网关强制校验 `Host` 头与 `Sec-Fetch-Site`、显式钳制切片读取上界并下发严格 `CSP` 与 `Referrer-Policy: no-referrer`；检视台采用 `O(n)` 线性指针词法白名单与 `createElementNS` 构建干净 SVG 节点树（零 `innerHTML` / `DOMParser` Sink）；全量 CDP 动态回调载荷统一经 `serializeJsonForEval` 转义，路径分词采用互斥字符类消除 ReDoS 回溯；思考转译请求设置 `redirect: 'error'` 并拦截云元数据网段、`0.0.0.0` 及高危端口。
  - *Cross-Site Guards, Linear Allowlist SVG Builder & CodeQL Hardening*: Enforces `Host`, `Sec-Fetch-Site`, explicit slice allocation bounds, strict `CSP`, and `Referrer-Policy: no-referrer`; builds sanitized SVG DOM trees via an `O(n)` lexical allowlist scanner and `createElementNS` (zero `innerHTML` / `DOMParser` sinks); escapes all dynamic CDP callback payloads via `serializeJsonForEval`, eliminates ReDoS backtracking in path tokenizers, and blocks redirects/cloud-metadata IPs in translator requests.

### Fixed / 缺陷修复

- **修复快速连点设置回弹与脚本句柄泄漏**：引入会话级 `pendingAckEpoch` 与单飞合并广播队列，串行化启动脚本替换并过滤过期快照，确保 26 项设置连续快速切换零回弹、零句柄泄漏。
  - *Single-Flight Config Broadcast & `pendingAckEpoch` Guard*: Eliminates UI state rebound during rapid consecutive setting toggles and prevents startup script handle leaks via session-scoped `pendingAckEpoch` tracking and single-flight broadcast coalescing.
- **修复思考转译流式 `appendData` 零闪烁、V8 原生绑定断路与假降级徽章**：采用原生 `TextNode.appendData` 保持存活 `CSS.highlights` Range 零坍缩，配合流式行尾半成品 Markdown 缓冲与块级增量复用消除流式重绘闪烁；打通前端经 `window.__agPrismThoughtBridge.call` 调用后端缓存统计、清空磁盘缓存与队列取消的完整链路，并修复 AI 转译成功时误显「机翻降级」徽章。
  - *Thought Translator Zero-Flicker `appendData` Streaming, V8 Binding & Badge Fixes*: Preserves live `CSS.highlights` ranges via `TextNode.appendData` with incomplete-Markdown tail buffering and block-level DOM reuse for zero streaming flicker; connects cache stats, disk cache clearing, and queue cancellation through `window.__agPrismThoughtBridge.call`, and fixes false fallback badges on AI responses.
- **原生兼容 `Antigravity v2.33.0+` 双层端口自愈、双端免 Node 本地守护自举与开机 PID 复用保护**：针对 `Antigravity v2.33.0+` 按需开启调试桥接的机制，自动无损维护桌面/开始菜单/任务栏 `Antigravity.lnk` 启动参数 `--remote-debugging-port=0`（卸载时精准剥离还原），并在客户端 `quitAndInstall` 在线升级裸启后提供跨进程单次去重确认提示与单实例锁安全重开恢复；Windows `.exe` 与 macOS `.dmg/.app` 安装器无需系统 `node` 即可借力宿主自带 Electron 运行时（`ELECTRON_RUN_AS_NODE=1`）静默自举完整本地后台 `Daemon`，配齐 `NtQueryInformationProcess` / `ps` 100% 强制命令行核验、断电重启陈旧 `.daemon.pid` 自愈与 Swarm Full View（`Untitled Conversation`）防误拆护栏。
  - *`Antigravity v2.33.0+` Dual-Layer Port Self-Healing, Zero-Node Daemon Bootstrap & Stale-PID Guard*: Automatically maintains `--remote-debugging-port=0` on `Antigravity.lnk` shortcuts for `Antigravity v2.33.0+` (cleanly stripped on uninstall) and offers deduplicated single-prompt safe relaunch recovery after `quitAndInstall` auto-updates; bootstraps the full local background `Daemon` via bundled Electron (`ELECTRON_RUN_AS_NODE=1`) without system Node.js, enforces 100% command-line signature checks (`NtQueryInformationProcess` / `ps`) with stale `.daemon.pid` self-healing, and prevents false style teardown in Swarm Full View (`Untitled Conversation`).
- **修复 Windows 代码字体/连字回退、`mono` 纯银钛同步与浅色对比度**：补齐 Windows 平台 `SF Mono -> Consolas` 字体栈与编程连字回退；对齐水试管、配额条与推理滑块的 `mono` 纯银钛单色表现；校准底栏遥测弹出卡片与像素宠物舞台的堆叠上下文层级；修复 `mascot: "minis"` 持久化、WebGL 上下文丢失 2D 自动回退，并将浅色模式检视台对比度提升至 WCAG AA 标准（`>= 4.87:1`）。
  - *Font Fallbacks, Monochrome Token Sync & WCAG AA Contrast*: Adds Windows `Consolas` fallback for `SF Mono` and code ligatures; aligns the context vial, quota bars, and effort slider with `mono` silver-titanium tokens; calibrates stacking context layering between bottom telemetry popover cards and the pixel mascot stage; fixes `mascot: "minis"` persistence, `webglcontextlost` 2D fallback, and light-mode workbench contrast (`>= 4.87:1` WCAG AA).

## [1.0.0] - 2026-11-17

### Added / 初始正式版发布

- **四套深浅光学主题**：发布深空黑曜（`obsidian`）、暖炭玄岩（`warm`）、白昼冷晶（`crystal`）与暖白画册（`alabaster`）四套配色方案，支持跟随宿主亮暗模式自动切换与简/繁/粤/英/日 5 语种界面。
  - *Four Dark/Daylight Themes*: Initial release with `obsidian`, `warm`, `crystal`, and `alabaster` palettes, automatic host light/dark tracking, and 5 UI languages (`zh-CN`, `zh-TW`, `yue`, `en`, `ja`).
- **弹簧动画、WebGL2 背景与像素宠物**：内置 4 档二阶阻尼弹簧物理引擎、底部地平线着色器与字符波纹矩阵、读写分离编辑器光标跟随及可开关的输入框桌面像素宠物。
  - *Spring Motion, WebGL2 Shaders & Pixel Mascots*: Introduces 4-tier damped spring physics, WebGL2 horizon and glyph wavefields, read/write-separated smooth caret tracking, and optional composer pixel mascots.
- **智能共存遥测、推理滑块与双模思考转译**：集成 512K 浅水波上下文胶囊、模型菜单推理等级滑块（检测到独立外部插件时自动礼貌避让 Auto-Yield）及支持机器翻译/OpenAI 兼容接口的思考转译模块，提供 Windows `.exe` 与 macOS Universal `.dmg` 独立安装器及 `GPL-3.0-only` + `NOTICE` 开源合规体系。
  - *Smart-Coexisting Telemetry, Effort Slider & Dual-Mode Thought Translator*: Ships the 512K shallow-water context vial, model-menu effort slider with Auto-Yield coexistence, dual-mode thought translation, standalone Windows/macOS installers, and `GPL-3.0-only` + `NOTICE` compliance metadata.
