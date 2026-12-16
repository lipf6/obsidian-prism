# ADR-011: `v1.1.0` Codex UX 按需通道（Ch27 / Ch28 / Ch29）立项与通道预算扩容

- **状态 / Status**: Accepted（经人类维护者授权于 `v1.1.0` Codex UX 波次下沉新通道并校准分通道预算）
- **守护铁律**: [`.github/ARCHITECTURE.md`](../../.github/ARCHITECTURE.md) 铁律 ② ③ ④ · **门禁**: [`bundle-budget.test.mjs`](../../test/gates/bundle-budget.test.mjs) / [`channel-registry-and-schema.test.mjs`](../../test/channel-registry-and-schema.test.mjs)

## 背景 / Context
`v1.1.0` Codex UX 体验波次在保持 `Ch1` 首屏核心轻量化的同时，引入了会话聚合流、防挫败守护与全屏舞台批注工作流；同期既有通道因合入 11 语种完整词典（[ADR-010](./ADR-010-11-locales-gate-admission.md)）、辅助浮层与语法/拖拽增强而逼近历史静态上限，需在唯一真相源 [`channel-specs.cjs`](../../src/channels/channel-specs.cjs) 与 [`registry.cjs`](../../src/channels/registry.cjs) 中完成立项与预算对齐。

## 决策 / Decision
1. **新通道立项与 `Ch29` 暂缓态**：
   - `Ch27 codexFlow`（`114,688 B` / `112 KB`，`runtime` 层）：承载 Codex 会话聚合流、原地内联画廊、防挫败守护（滚动锁屏与队列撤回等）与 `/customizations` 回退导航；默认 `on`，关态严格 `0 B`。
   - `Ch28 sideStage`（`81,920 B` / `80 KB`，`runtime` 层）：承载全屏侧栏舞台与可视化截图批注工作流（`annotation-basket.js`）；默认 `on`，关态严格 `0 B`，与 `Ch27` 在 Dock `codexSuite` 开关原子联动。
   - `Ch29 nativeSkin`（`nativeSkin`，`off` 暂缓预留）：保留源码于 `vendor/native-skin/*` 与 [`builders-ch28-ch29.cjs`](../../src/channels/builders-ch28-ch29.cjs)，当前从 `CHANNEL_STATIC_SPECS` 与主注入链路暂缓退出（延后至 post-beta M6 打磨），保证运行期 `0 B` 注入负担。
2. **既有通道按实际增量合理扩容（保持 [ADR-008](./ADR-008-budget-headroom-and-anti-obfuscation.md) 零单字母混淆与拆碎字面量红线）**：
   - `Ch2 omni`：`80 KB` → `120 KB`（`122,880 B`，合入多阶段工作台、`omni-aux-overlay.js`、`omni-artifact-polish.js` 与 11 语种扩展）；
   - `Ch6 inlineDiff`：`56 KB` → `112 KB`（`114,688 B`，合入 `host-ls-bridge.js`、`annotation-basket.js`、`inline-diff-syntax.js`、`inline-diff-renderer.js` 与 11 语种词典）；
   - `Ch12 homeStudio`：`72 KB` → `84 KB`（`86,016 B`，承载 `home-studio-models-chart.js` 与首页扩展能力）；
   - `Ch16 contextMenu`：`28 KB` → `120 KB`（`122,880 B`，拆分为 11 语种词典、样式、分享卡、分区与轮次条等独立模块）；
   - `Ch17 projectPartitions`：`64 KB` → `88 KB`（`90,112 B`，合入 `partitions-dnd.js` 拖拽排序与 11 语种支持）；
   - `Ch25 composerDrafts`：`32 KB` → `36 KB`（`36,864 B`，承载 Lexical 异步粘贴兜底、选区恢复与 `upsertEditorBlock` 增强）。
3. **不可放宽底线**：继续严守 `Ch1 < 450,000 B` 硬上限、[ADR-008](./ADR-008-budget-headroom-and-anti-obfuscation.md) 禁止反可读性混淆、全部按需通道关闭态三零（`0 B` 编译 / `0` 注入 / `0` 常驻内存），以及 0 `innerHTML` / 0 `:has(` / 11 语种非 CJK 0 汉字与四防安全红线。

## 为什么绝不能改回去 / Why Never Revert
将 Codex UX 与视觉辅助能力收敛至独立可卸载通道并给出匹配模块化实测的预算余量，既避免挤爆 `Ch1` 与强迫可读代码退化为单字母混淆，又保障未启用通道及暂缓通道对宿主零编译、零注入、零常驻开销。
