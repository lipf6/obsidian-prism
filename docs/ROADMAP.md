# Obsidian Prism Roadmap & Channel Registry / 路线图与通道预约

> **Current Release Status & Cycle Policy / 当前版本状态灯与周期定位**
>
> 🟢 **v1.1.0 Stabilization & Theme-DLC Milestone / `v1.1.0` 稳定化与主题 DLC 里程碑**
>
> - **`v1.1.0` Milestone Charter**: `v1.1.0` completes the architectural transition: **`Ch9` (`settings-panel.js`) legacy modal is retired into a thin bridge forwarding to `Ch20` (`prismDock`)**, **`Ch7` wallpaper studio is graduated into Prism Dock**, **3 official Ed25519-signed DLCs have shipped** (`theme-borealis` from `RMvdesi/prism-borealis-console`, `wallpaper-scene-engine`, `periodic-keyboard-3d`), and `codexSuite`/`codexFlow`/`sideStage`/`contextGuard` have graduated from Beta (`mascot` and `sidebarStudio` Chat Mode remain Beta). Going forward, all new feature proposals strictly follow **Issue / RFC slot-reservation first** and restrained admission. *(本里程碑已完成架构转轨：`Ch9` 旧设置弹窗收敛为跳往 `Ch20 prismDock` 的薄桥接层、`Ch7` 壁纸工作室转正合入棱镜侧边栏、3 款官方 Ed25519 签名 DLC 已交付，`codexSuite`/`codexFlow`/`sideStage`/`contextGuard` 已脱离 Beta（保留 `mascot` 与 `sidebarStudio` 对话模式为 Beta）；后续新功能继续严格执行 RFC 先领号与克制准入。)*
> - **Pinned Live Tracking Board / 置顶动态看板**: Follow real-time construction progress, freeze updates, and slot allocations in [GitHub Discussions #205](https://github.com/RMvdesi/obsidian-prism/discussions/205). *(实时施工进度与槽位动态请见置顶看板 [Discussions #205](https://github.com/RMvdesi/obsidian-prism/discussions/205)。)*

---

## 0. Current Construction & Freeze Zones / 当前施工冻结区

> **Contributors: Check this table before opening a PR.** Modifying frozen zones with new features or overlapping refactors risks merge conflicts and pause status. *(贡献者动手前请先核对下表；冻结区内除关键 Bug 修复外暂不接收新功能或重叠重构。)*

| Module / Area (`通道 / 模块`) | Status (`当前状态`) | Scope & Rules (`当前边界与规则`) | Target Milestone (`演进节点`) |
| --- | --- | --- | --- |
| **`settings-panel.js` (`Ch9`)** | ✅ **Migration Completed (Thin Dock Bridge)**<br>*迁移完成（薄桥接层）* | Legacy settings modal is retired. `settings-panel.js` now serves strictly as an `8 KB`-budget thin bridge redirecting native settings hosts into the unified right-hand Prism Sidebar Dock (`Ch20 prismDock`). *(旧版设置弹窗已下线，现仅保留 `8 KB` 预算薄桥接层引导至 `Ch20` 右侧统一棱镜侧边栏。)* | Completed in **`v1.1.0`** *(已在 `v1.1.0` 完成迁移)* |
| **Wallpaper System (`Ch7` / `vendor/wallpaper`)** | ✅ **Graduated into Prism Dock**<br>*已转正并合入右侧侧边栏* | Promoted from experimental studio to standard release and unified into the right-hand `Ch20 prismDock` Wallpaper tab (`Ch21` consolidated). Coordinate via [Discussions #205](https://github.com/RMvdesi/obsidian-prism/discussions/205) before major wallpaper UI changes. *(已转正并统一合入右侧棱镜侧边栏壁纸页签，不再平行另起炉灶。)* | Completed in **`v1.1.0`** *(已在 `v1.1.0` 转正)* |
| **Official Ed25519-Signed DLCs (`Ch7` / `Ch8` / `Ch30`)** | ✅ **3 Official Signed DLCs Shipped**<br>*3 款官方 Ed25519 签名 DLC 已交付* | Core runtime keeps lightweight defaults (`classic` theme, 2D picker). Three official Ed25519-signed DLCs have shipped: **`theme-borealis`** (hosted in independent repo `RMvdesi/prism-borealis-console`, assembled via `Ch30 themePack`), **`wallpaper-scene-engine`** (`engine-dlc` for `Ch7`), and **`periodic-keyboard-3d`** (`ui-addon` for `Ch8`). *(主包坚守轻量默认态，3 款官方 Ed25519 签名 DLC 已按隔离范式交付。)* | Shipped in **`v1.1.0`** *(已在 `v1.1.0` 交付)* |
| **Beta Graduation (`codexSuite` / `contextGuard` / `mascot` / `sidebarStudio`)** | 🔄 **4 Graduated · 2 Remaining Beta**<br>*4 项已转正 · 2 项保留 Beta* | `codexSuite`, `codexFlow` (`Ch27`), `sideStage` (`Ch28`), and `contextGuard` (`Ch24`) have graduated from Beta; **`mascot`** (`Ch10`/`Ch10.5`) and **`sidebarStudio` Chat Mode** (`Ch3`) remain labeled **Beta**. *(4 项已转正摘帽，`mascot` 与 `sidebarStudio` 对话模式继续保留 Beta 标签观察。)* | `v1.1.0` → Post-`v1.1.0` |

---

## 1. Scope & Non-Goals / 核心定位与边界

**Obsidian Prism** follows a disciplined, restrained engineering philosophy — focusing limited maintenance bandwidth on core optical craft and runtime reliability:

- **Core Focus / 核心聚焦**:
  1. **Optical Craft & Motion Order**: 4 dark & daylight themes, damped spring choreography, lightweight WebGL2 optical accents, and isolated Shadow DOM / `#ag-prism-overlay-portal` overlays. *(光学质感与动效秩序：4 套深浅配色、弹簧动效与隔离浮层)*
  2. **Zero-Degradation Lightweight Performance**: Keep 300Hz fluidity and frosted glass intact in default tiers via compile-time flattening, on-demand channels (`0 B` when off), `OffscreenCanvas` workers, and hot-path pruning. *(性能轻量与零负优化：默认档坚守 300Hz 与毛玻璃质感，关闭态 0 B)*
  3. **11-Locale First-Class Support**: Full-stack synchronized coverage across `en` / `zh-CN` / `zh-TW` / `ja` / `ko` / `es` / `fr` / `de` / `tr` / `vi` / `pt-BR` (`0` CJK characters in non-CJK locales). *(11 语种一等公民体验，非 CJK 语种 0 汉字)*
  4. **Telemetry & Core Workbench Interaction**: 512K context vial, dual-window quota forecasts, effort slider, 2D/3D periodic model picker, Omni viewer, thought translator, slash commands, and workbench enhancements. *(上下文遥测与核心工作台增效)*

- **Non-Goals / 明确不做的事** (Proposals crossing these boundaries stay outside the main repository; downstream `GPL-3.0-only` forks or independent companion tools are welcome):
  1. **Never patch host binaries or open host SQLite DBs**: Never touch `app.asar` or host executables, and never open `state.vscdb` or live `conversations/*.db`. *(不触碰宿主安装包与数据库)*
  2. **No multi-account auth hijacking or token-pool orchestration**: Never hijack login sessions, distribute token pools, or bypass platform limits. *(不接管账号认证与多开调度)*
  3. **Zero runtime npm dependencies**: Keep `0` third-party `node_modules` dependencies in `package.json`; rely strictly on Node >= 22 built-ins and standard Web APIs. *(不引入运行期 npm 依赖)*
  4. **No bloated cross-domain panels inside `Channel 1`**: Refuse heavy editors, unrelated workflows, or high-maintenance external service panels inside core runtime `Ch1`. *(不堆叠小众高耦合重功能进核心包)*

### North Star Charter & Hybrid Dual-Track DLC Architecture / 北极星宪章与混合同仓双轨 DLC 托管

1. **Professional-First Restrained Optical Workbench / 专业优先轻量化「克制光学工作台」**：坚持以高频开发效率、清晰视觉层次与 300Hz 流畅度为第一目标，拒绝炫技堆料与视觉噪音。
2. **Three-Tier Architecture Split / Core 骨肉 × 按需层 × DLC 三层切分**：
   - **Core 骨肉层**：仅保留光学基底、统一侧栏控制中枢与核心交互骨架；
   - **按需扩展层（On-Demand Channels）**：低频或可选功能全部独立通道化，开关关闭时严格满足 **0 编译、0 注入、0 常驻内存**；
   - **DLC 外挂层（Hybrid Same-Repo Dual-Track）**：
     - **纯 JS/CSS 轻包、声明式主题包与统一目录 `manifest.json`**：`periodic-keyboard-3d` 等轻包经同仓 `--orphan` 分支 + **GitHub Pages** 分发；`theme-borealis` 托管于独立仓库 **`RMvdesi/prism-borealis-console`**，经 `Ch30 themePack` 按 Ed25519 签名 `manifest.entry` 动态装配；
     - **原生 `.exe` 引擎 DLC**（`wallpaper-scene-engine` / `obsidian-prism-wgc-bridge.exe`）留在公开主仓由 [`.github/workflows/release.yml`](../.github/workflows/release.yml) 公开构建并经 **SignPath Foundation** 签名，随 `v*` GitHub Release 附 `SHA256SUMS.txt` 分发。
3. **Fresh Install Restrained Defaults × 100% Legacy Inheritance / 全新安装专业克制默认态 × 老用户 100% 继承**：全新安装默认呈现克制高效的专业工作台；老用户已有 `config.json` 与个人偏好 100% 无损继承，绝不静默重置。
4. **External Visual & Security Anchor Redlines / 外挂视觉与安全锚点红线**：所有外挂 DLC 严格受三类封闭范式（`theme` / `ui-addon` / `engine-dlc`）、文件后缀白名单、静态安全扫描及官方签核 SHA-256 信任根约束，绝不放行未签核第三方原生可执行文件。
5. **Host Parity Sunset Law / 宿主追平退场法则**：一旦 Antigravity 宿主原生补齐同类能力且体验追平，Prism 对应通道按「默认关闭 → 标记废弃 → 安全退场」有序收缩，不与宿主叠床架屋。
6. **`v1.1.0` Three-Step Surgical Slimming / `v1.1.0` 三步外科瘦身**：
   - **Step 1（已完成）**：已正式下线历史 `Ch9` (`settings-panel.js`) 旧设置模态框，收敛为薄桥接层并全权由 `Ch20` (`prismDock`) 接管；
   - **Step 2**：将 `Ch1` 剩余非首屏视觉特效继续下沉至按需通道，把 `Ch1` 压降至 **`<= 280 KB`**；
   - **Step 3**：建立并锁死**宿主 DOM 锚点配额**，控制对宿主不稳定选择器的依赖面。

---

## 2. On-Demand Channel Registry / 按需通道槽位登记表 (`src/channels/registry.cjs`)

To prevent channel collisions and core bundle bloat, every injected module is governed by [`src/channels/registry.cjs`](../src/channels/registry.cjs) as the single source of truth and enforced by [`test/gates/bundle-budget.test.mjs`](../test/gates/bundle-budget.test.mjs):

- **Core Entry `Ch1` (Core Runtime)**: Hard ceiling **`< 450,000 B`** across `auto` + all 11 locales (per [`ADR-008`](./adr/ADR-008-budget-headroom-and-anti-obfuscation.md) and [`ADR-010`](./adr/ADR-010-11-locales-gate-admission.md), live ceiling verified by [`test/gates/bundle-budget.test.mjs`](../test/gates/bundle-budget.test.mjs); `crystal-prism-core.js` resides in `Ch14`). Non-first-paint heavy modules must never be added to `Ch1`. *(主入口硬上限 `< 450,000 B`，以 `bundle-budget.test.mjs` 实测为准，严禁塞入非首屏重模块)*
- **Allocated On-Demand / Deferred Channels (29 active + 1 deferred (30 registered) in [`src/channels/registry.cjs`](../src/channels/registry.cjs), spanning `Ch2–Ch30`, including `Ch30 themePack`; live budgets enforced by `npm run test:gates`)**:

| Channel | ID | Module Label | Tier | Primary Config Keys | Budget (`budgetBytes`) | Default State |
| --- | --- | --- | --- | --- | --- | --- |
| `Ch2` | `omni` | Omni File Viewer | `core` | `omniModule`, `linkTarget` | `122,880 B` (`120 KB`) | `on` |
| `Ch3` | `sidebar` | Sidebar Studio | `core` | `sidebarStudio` | `147,456 B` (`144 KB`) | `off` |
| `Ch4` | `hostI18n` | Host UI Localization | `i18n` | `hostLocalization`, `language` | `573,440 B` (`560 KB`) | `auto` (on-demand) |
| `Ch4.5` | `swarmI18n` | Swarm Board Localization (`oopif-swarm`) | `i18n` | `hostLocalization`, `language` | `49,152 B` (`48 KB`) | `auto` (on-demand) |
| `Ch5` | `thought` | Thought Stream Translator | `addon` | `thoughtTranslate`, `thoughtTrigger`, `thoughtView` | `163,840 B` (`160 KB`) | `off` |
| `Ch6` | `inlineDiff` | Inline Diff Preview | `core` | `inlineDiff` | `114,688 B` (`112 KB`) | `on` |
| `Ch7` | `wallpaper` | Background Wallpaper Studio | `studio` | — | `65,536 B` (`64 KB`) | On-demand mount |
| `Ch8` | `periodicPicker` | Periodic Model Picker (2D default / 3D optional) | `studio` | `periodicModelPicker` | `839,680 B` (`820 KB`) | `on` (`standard` 2D) |
| `Ch9` | `settings` | Native Settings Dock Bridge (`on-demand-rpc`) | `addon` | `language` | `8,192 B` (`8 KB`) | Thin bridge on-demand |
| `Ch10` | `mascot` | Dual Mascot Rig | `addon` | `mascot` | `147,456 B` (`144 KB`) | `crab` (`on`) |
| `Ch10.5` | `mascotBond` | Mascot Bond & 18-Interaction Codex | `addon` | `mascot` | `65,536 B` (`64 KB`) | `off` (`0 B`, on-demand) |
| `Ch11` | `suggester` | Prompt Suggester | `addon` | — | `73,728 B` (`72 KB`) | `on` |
| `Ch12` | `homeStudio` | Home Studio Dashboard | `studio` | `homeLayout` | `86,016 B` (`84 KB`) | `studio` (`on`) |
| `Ch13` | `telemetry` | Telemetry Bar & Physical Vial | `runtime` | `telemetryModule`, `telemetryQuotaMode`, `telemetryMetrics`, `telemetrySpeedCard`, `telemetryCardOrder`, `language` | `147,456 B` (`144 KB`) | `auto` |
| `Ch14` | `effortSlider` | Reasoning Effort Slider (incl. `crystal-prism-core.js`) | `runtime` | `effortSliderModule`, `effortMemory` | `147,456 B` (`144 KB`) | `auto` |
| `Ch15` | `workbenchEnhancer` | Workbench Deep-Surface Enhancer | `runtime` | `sidebarNavFold`, `scrollBottomMotion`, `sidebarRestyle`, `motionLevel` | `73,728 B` (`72 KB`) | `on` |
| `Ch16` | `contextMenu` | Context Menu & `/btw` Side Chat | `runtime` | `contextMenu`, `language`, `motionLevel` | `122,880 B` (`120 KB`) | `on` |
| `Ch17` | `projectPartitions` | Project Partitions 3-Level Hierarchy | `addon` | `projectPartitions`, `language` | `90,112 B` (`88 KB`) | `off` (`0 B`) |
| `Ch18` | `sidePanelVtabs` | Side-Panel Vertical Tabs | `addon` | `sidePanelVerticalTabs` | `114,688 B` (`112 KB`) | `off` (`0 B`) |
| `Ch19` | `customAssets` | Custom CSS & UI/Terminal Fonts | `addon` | `customCss`, `uiFont`, `uiFontCustom`, `terminalFont`, `terminalFontCustom` | `49,152 B` (`48 KB`) | `off` (`0 B`) |
| `Ch20` | `prismDock` | Unified Prism Dock & Settings Studio | `addon` | `language`, `themeOverride`, `themeId`, `showDownloadableContent`, `hiddenDockTabs`, `prismDockPinned` | `294,912 B` (`288 KB`) | `on` (`hiddenDockTabs` / `features`) |
| `Ch22` | `visualAccents` | Visual Accents (User Bubbles & Duotone Permission Icons) | `addon` | `userBubbleStyle`, `permissionIconTone` | `40,960 B` (`40 KB`) | `classic` / `off` (`0 B`) |
| `Ch23` | `promptEnhancer` | Prompt Enhancer | `addon` | `promptEnhancer`, `hiddenDockTabs`, `language` | `65,536 B` (`64 KB`) | `off` (`0 B`) |
| `Ch24` | `contextGuard` | Context Guard & Auto-Compact | `addon` | `contextGuard`, `compactThreshold`, `language` | `65,536 B` (`64 KB`) | `off` (`0 B`) |
| `Ch25` | `composerDrafts` | Composer Draft Persistence | `addon` | `composerDrafts`, `language` | `36,864 B` (`36 KB`) | `off` (`0 B`) |
| `Ch26` | `hostPerf` | Antigravity Host Performance Accelerator | `runtime` | `hostPerf`, `motionLevel`, `performanceMode` | `32,768 B` (`32 KB`) | `on` (`0 B` when `off`) |
| `Ch27` | `codexFlow` | Codex Flow Aggregation & Inline Gallery | `runtime` | `codexFlow`, `language`, `motionLevel`, `performanceMode` | `114,688 B` (`112 KB`) | `on` (`0 B` when `off`) |
| `Ch28` | `sideStage` | Side Stage Fullscreen | `runtime` | `sideStage`, `sideStageMiniPod`, `language`, `motionLevel`, `performanceMode` | `81,920 B` (`80 KB`) | `on` (`0 B` when `off`) |
| `Ch29` | `nativeSkin` | Native Zone Theme Skin *(Deferred / Post-Beta M6)* | `runtime` | `nativeSkin`, `palette`, `themeOverride`, `lightPreset`, `accentTone`, `cornerStyle` | `0 B` active (`49,152 B` / `48 KB` reserved) | `off` (Deferred / withdrawn from active injection) |
| `Ch30` | `themePack` | Theme Pack Engine (Borealis & Declarative Themes) | `addon` | `themeId`, `borealisHomePreset`, `themeOverride`, `language`, `motionLevel`, `performanceMode` | `1,966,080 B` (`1,920 KB`) | `off` for `classic` (`0 B`) |

### `Ch18+` Reserved Channel Slot Registry / `Ch18+` 预留通道槽位表 & 准入规则

To prevent channel slot collisions across parallel backlog PRs and upcoming architecture modules, `Ch18+` slots are publicly locked as follows *(为避免并行 PR 与架构演进撞号，`Ch18+` 槽位公开锁定如下)*:

| Reserved Channel | ID | Assigned Owner / Source (`归属来源`) | Purpose & Notes (`定位与备注`) |
| --- | --- | --- | --- |
| `Ch18` | `sidePanelVtabs` | `v1.0.9` Shipped / 已在 `v1.0.9` 实装 ([PR #104](https://github.com/RMvdesi/obsidian-prism/pull/104), `@Chil1T`) | Side-panel vertical tabs; default `off` (`0 B`) *(侧边栏垂直标签页，已在 `v1.0.9` 实装，默认关闭态 `0 B`)* |
| `Ch19` | `customAssets` | `v1.0.9` Shipped / 已在 `v1.0.9` 实装 ([PR #185](https://github.com/RMvdesi/obsidian-prism/pull/185), `@Chil1T`) | Custom CSS (`custom.css`) & UI/terminal fonts; default `off` (`0 B`) *(自定义样式表与 UI/终端字体通道，已在 `v1.0.9` 实装，默认关闭态 `0 B`)* |
| `Ch20` | `prismDock` | Core Team (`Allocated / Active`) | Unified right-hand Prism Dock & Settings Studio *(右侧统一棱镜侧边栏与设置控制板)* |
| `Ch21` | `wallpaperStudio` | Core Team (`Reserved / Consolidated into Ch7 & Ch20 prismDock`) | Wallpaper graduation slot consolidated into `Ch7` & `Ch20` `prismDock` *(Wallpaper 转正并合入 `Ch7` 与 `Ch20 prismDock`)* |
| `Ch22` | `visualAccents` | Core Team (`Allocated / Active`) | On-demand user bubble styles (`prism` / `aura`) & duotone flat permission icons (`duotone`); default `classic` + `off` = `0 B` *(按需气泡质感与双色棱镜权限图标，默认关闭态 `0 B`)* |
| `Ch23` | `promptEnhancer` | `v1.0.9` Shipped / 已在 `v1.0.9` 实装 ([PR #118](https://github.com/RMvdesi/obsidian-prism/pull/118)) | Prompt enhancer on-demand channel; default `off` (`0 B`) *(提示词一键增强按需通道，已在 `v1.0.9` 实装，默认关闭态 `0 B`)* |
| `Ch24` | `contextGuard` | `v1.0.9` Shipped / 已在 `v1.0.9` 实装 ([PR #141](https://github.com/RMvdesi/obsidian-prism/pull/141)) | Context guard & auto-compact shield; default `off` (`0 B`) *(上下文临界守护与自动压缩通道，已在 `v1.0.9` 实装，默认关闭态 `0 B`)* |
| `Ch25` | `composerDrafts` | Core Team (`Allocated / Active`, Issue #260) | Composer draft persistence across restarts; default `off` (`0 B`) *(输入框未发送草稿跨重启保存按需通道，默认关闭态 `0 B`)* |
| `Ch26` | `hostPerf` | Core Team (`Allocated / Active`) | Antigravity host performance accelerator (safe containment, IO offscreen pause, streaming turn offload); default `on` (`0 B` when `off`) *(宿主性能加速引擎：安全隔离、离屏动画休眠、长对话流式历史减载，关闭态 `0 B`)* |
| `Ch27` | `codexFlow` | Core Team (`Allocated / Active`, `v1.1.0` Codex UX) | Codex Flow session aggregation, inline media gallery, anti-frustration guard & `/customizations` back navigation; default `on` (`0 B` when `off`) *(Codex 会话聚合流、原地内联画廊、防挫败守护与导航回溯，关闭态 `0 B`)* |
| `Ch28` | `sideStage` | Core Team (`Allocated / Active`, `v1.1.0` Codex UX) | Side Stage fullscreen canvas & visual capture / annotation workflow; default `on` (`0 B` when `off`) *(全屏侧栏舞台与截图批注工作流，关闭态 `0 B`)* |
| `Ch29` | `nativeSkin` | Core Team (`Deferred / Post-Beta M6`, withdrawn from active injection) | Native zone theme skinning; source preserved in `vendor/native-skin/*`, currently `off` and withdrawn from active `CHANNEL_REGISTRY` *(原生区换肤通道，当前 `off` 暂缓预留并退出主注入)* |
| `Ch30` | `themePack` | Core Team (`Allocated / Active`, ADR-013) | Declarative CSS themes including official Ed25519-signed `theme-borealis` (`RMvdesi/prism-borealis-console`, dynamically assembled via signed `manifest.entry`); default `classic` compiles to `0 B` |
| `Ch31+` | *TBD / 待议* | Queue / New RFCs | Reserved for future approved RFC channel reservations *(预留给后续已对齐 RFC 领号，待议)* |

1. **Issue / RFC First**: Any proposal touching **> 3 files** or adding a **`Ch18+` on-demand channel** **MUST first submit a GitHub Issue / RFC** to align on product necessity, Non-Goals, config keys, and byte budget before implementation, and receive an assigned channel slot from maintainers (see [Discussions #205](https://github.com/RMvdesi/obsidian-prism/discussions/205)). *(先领号，再开工：>3 文件新功能或新增 `Ch18+` 通道须先提 Issue/RFC 对齐并领号)*
2. **Pause Policy for Unaligned Large PRs**: Large feature PRs opened without prior direction alignment and slot reservation will be paused without a review schedule to protect architecture hygiene and maintainer bandwidth. *(未对齐大 PR 暂停评审且不承诺排期)*
3. **Triple-Zero Off-State Requirement**: Every new channel must register a cleanup handler in [`src/channels/channel-teardowns.cjs`](../src/channels/channel-teardowns.cjs) and guarantee **0 compile, 0 inject, and 0 resident memory** when disabled. *(关闭态三零硬要求：0 编译、0 注入、0 常驻内存)*

---

## 3. Release Cadence & Community Governance / 发版节奏与社区协作契约

1. **Batched Train Cadence (`v1.1.0` Stabilization & Theme-DLC Cycle)**:
   - **Emergency Hotfix**: Reserved strictly for **user data loss**, **high-severity security vulnerabilities**, or **host-update startup crashes**. *(仅限数据丢失、高危安全漏洞、启动崩死三类火情)*
   - **Regular Beta Trains**: Routine bug fixes and enhancements ship in batched Beta trains every **2–4 weeks** to avoid disruptive update churn. *(常规修复与新功能按 2~4 周攒批发布 Beta 班车)*
2. **GitHub Discussions for Ideas & Showcases**:
   - Long-term direction, early RFC pitches, custom wallpaper/theme showcases, and Q&A belong in **GitHub Discussions**; confirmed bugs and slotted channel proposals move to Issues. *(想法预沟通、展示与问答优先使用 Discussions)*
3. **Invited Reviewers & Code Signing Governance (SignPath Security)**:
   - Long-term contributors familiar with the architecture constitution are welcome as **Invited Reviewers** for PR pre-review and cross-platform verification.
   - Official releases and code signing are governed centrally by maintainers under [`docs/CODE_SIGNING_POLICY.md`](./CODE_SIGNING_POLICY.md) (SignPath Foundation supply-chain security policy). *(特邀评审与 SignPath 代码签名治理)*

---

## 4. Governance References / 相关治理文档

- Architecture Constitution & 10 Laws: [`.github/ARCHITECTURE.md`](../.github/ARCHITECTURE.md)
- AI Contribution & Human Accountability Policy: [`.github/AI_POLICY.md`](../.github/AI_POLICY.md)
- AI & Human Contributor Contract: [`AGENTS.md`](../AGENTS.md)
- Contributing Guide & Dual-Gate PR Review: [`.github/CONTRIBUTING.md`](../.github/CONTRIBUTING.md)
- Architecture Decision Records (ADRs): [`docs/adr/README.md`](./adr/README.md)
- Host Compatibility Matrix: [`docs/host-compat/matrix.md`](./host-compat/matrix.md)
- Code Signing Policy: [`docs/CODE_SIGNING_POLICY.md`](./CODE_SIGNING_POLICY.md)
- Community Contributors: [`docs/CONTRIBUTORS.md`](./CONTRIBUTORS.md)
