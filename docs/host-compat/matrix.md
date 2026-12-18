# Antigravity 宿主版本兼容矩阵与 10 分钟高频追更手册

> 对应架构基建：[src/compat/host-selectors.cjs](../../src/compat/host-selectors.cjs) · [scripts/probe-host-compat.mjs](../../scripts/probe-host-compat.mjs) · [scripts/collect-host-diff.mjs](../../scripts/collect-host-diff.mjs) · [workbench/compat-v237-fixture.html](../../workbench/compat-v237-fixture.html) · [test/host-compat-probe.test.mjs](../../test/host-compat-probe.test.mjs) · [test/host-compat-and-i18n-guard.test.mjs](../../test/host-compat-and-i18n-guard.test.mjs)

本手册用于支撑 **Obsidian Prism** 在 Antigravity 宿主高频迭代期间的 **10 分钟极速排障与兼容追更**，同时通过弹性选择器契约与“跨越 2 个次版本回收旧补丁”制度，防止临时热修补丁不断堆积演变为历史债。

---

## 1. 宿主版本 DOM / CSS / RPC 已知变更台账

| Antigravity 版本 | 关键变更点 | 受影响契约 ID | 受影响 Prism 模块 | 适配策略与回收基线 |
| --- | --- | --- | --- | --- |
| **v2.33.x** | 确立 Standalone 主外壳 `.agy-shell`、分屏侧栏 `[data-testid="sidebar-split"]`、对话流 `[data-testid="conversation-view"]` 与输入框 `[data-testid="agent-input-box"]` 基础契约。 | `sidebarSplit`, `modelSelectorTrigger`, `modelSelectorPanel`, `composerFooter`, `composerEditor`, `conversationView`, `chatBackdropChain`, `mainContentBody` | `style.css`, `ui-runtime.js`, `smooth-caret.js`, `conv-aura.js` | 作为长期基线契约保留在 `primary` 层。 |
| **v2.34.x** | 引入 Radix Portal 悬浮卡片 (`[data-radix-popper-content-wrapper]`)、右侧辅助/概览宿主面板 (`overview-panel-host` / `aux-pane-split`)、自动滚动视口 (`autoscroll-viewport`) 与计划步骤卡片 (`step-plan`)；收紧主背景透明链层级。 | `hoverCardPortal`, `autoscrollViewport`, `overviewPanelHost`, `stepPlan`, `chatBackdropChain` | `style.css`, `ui-runtime.js`, `host-workbench-enhancer.js`, `vendor/omni-viewer/omni-client.js`, `vendor/thought-translator/thought-client.js` | 在 `primary` 补齐新 `data-testid`，保留 `.agy-*` 语义类在 `fallback`；预计在 **v2.36.x** 回收旧 v2.33 兼容分支。 |
| **v2.35.x** | 升级推理档位（Effort）触发控件与模型锁定状态选择器；新增侧边追问 `/btw` 原生入口 (`side-question-button`)；独立 Swarm Sidecar 窗口与主题同步属性 (`data-ag-prism-mode`) 联动增强。 | `modelSelectorTrigger`, `composerFooter`, `sideQuestionButton`, `chatBackdropChain` | `vendor/effort-slider/slider-coexist.js`, `context-menu-btw.js`, `vendor/host-i18n/swarm-i18n-runtime.js`, `style.css` | 统一通过 `host-selectors.cjs` 声明，避免在多模块硬编码脆弱 Tailwind 类名；预计在 **v2.37.x** 回收旧 v2.34 临时兜底。 |
| **v2.35.2** | 统一 `Gemini Models` 配额池并调整 `group.description` 文本（`#176`），若先扫描描述会误标为 `Gemini (Argon)`；暗色模式输入区直角外框与边框对比度调整（`#107`）。 | `modelSelectorTrigger`, `composerEditor` | `usage-core.js`, `inline-fallback.js`, `style.css` | `usage-core.js` / `inline-fallback.js` 改用结构化 `id` / `groupId` / `name` / `label` / `window.id` 优先判定配额池，仅在缺失或泛化时回退扫描 `group.description`；暗色输入区外框已在 `style.css` 对齐。 |
| **v2.36.0** (`Chrome/152`) | 宿主升级至 `Chrome/152`；设置弹窗改为预渲染 `display:none` 切页（聚焦输入框直开设置时 `runGuardedMut` 守卫易吞掉 `[role="dialog"]` 插入信号）；思考区 DOM 调整导致旧 `[data-testid="thinking-collapsible-trigger"]` 触发器回归跟踪中（`#184`）。 | `hoverCardPortal`, `stepPlan`（`thinkingCollapsibleTrigger` 跟踪中） | `ui-runtime.js`, `settings-panel.js`, `vendor/thought-translator/thought-client.js`, `style.css` | `ui-runtime.js` 已补齐 `dom-bus.replayRecords()` + `runGuardedMut` 守卫以兼容预渲染切页；`#184` 思考区触发器待在 `host-selectors.cjs` 补齐主锚点。**N-2 回收复核**：按第 4 节规约到达 `v2.36.0` 窗口对 `v2.33` 兼容分支执行复核——鉴于 `v2.33.0` 作为 `--remote-debugging-port=0` 机制起点及通用 `.agy-shell` 基础 `primary` 锚点仍承载既有用户入口，经复核决定保留核心 `v2.33` 基线契约并将冗余分支回收推迟至 `v2.37.x` 一并评估。 |
| **v2.37.0** (`Antigravity/2.37.0`, `Chrome/152 / Electron/44`) | 实机 CDP 探测确认 3 处主锚点结构漂移：① `composerFooter` 移除 `data-testid="composer-footer"` / `"agent-input-footer"`（仅存 `.agy-composer-footer` 与 `input-box-bottom-toolbar`）；② `stepPlan` 演进为 `step-plan-chip` / `thinking-collapsible-trigger` / `tool-group-collapsible` / `worked-for-collapsible`；③ `sideQuestionButton` 宿主真实锚点为 `[data-testid="side-question-toolbar-button"]`。新增只读问答条目 `ask-question-entry-readonly` 与 `overview-panel-row-review-detail`、`overview-decorator-row` 等概览行，以及多 `plugin://` `sidecar-iframe`。 | `composerFooter`, `stepPlan`, `sideQuestionButton`, `overviewPanelHost` | `src/compat/host-selectors.cjs`, `style.css`, `ui-runtime.js`, `host-workbench-enhancer.js`, `context-menu-btw.js`, `vendor/thought-translator/thought-client.js` | 已在 `src/compat/host-selectors.cjs` 将 `.agy-composer-footer`、2.37.0 思维/工具芯片及 `side-question-toolbar-button` 升入 `primary`，并保留 `v2.35/v2.36` 旧 `testid` 平滑兼容；补齐全量脱敏对话流快照 [workbench/compat-v237-fixture.html](../../workbench/compat-v237-fixture.html) 达成 13/13 `OK`，并纳入 [test/host-compat-and-i18n-guard.test.mjs](../../test/host-compat-and-i18n-guard.test.mjs) 守护。 |
| **v2.38.0** (`Antigravity/2.38.0`, `Chrome/152.0.7977.167 / Electron/44.9.1`) | 实机 CDP 探测确认 5 项视觉与结构演进：① 触发器与模型面板原生上线官方彩色图标 `[data-testid="model-selector-icon"]`（Orchestrator 行内置等宽占位保持列对齐）；② 模型面板升级为 Base UI Portal 级联菜单（`[data-testid="model-selector-effort-group-row"]` + `data-nested` 思考档位子菜单与 `[data-testid="model-selector-effort-header"]`）；③ 输入区新增冬季雪景彩蛋（`[data-testid="holiday-snow-overlay"]`、`<canvas>`、`[data-testid="holiday-snow-ridge-hit"]`、`[data-testid="holiday-frost-overlay"]`、`[data-testid="holiday-frost-dismiss-button"]`），默认相对原生 5px Onyx 外框上移绘制；④ 自绘窗口控制区容器 `testid` 定型为 `[data-testid="custom-window-controls"]`（含 `window-control-minimize/maximize/close`）；⑤ `side-question-toolbar-button` 在空闲态按需隐藏（仅运行态/侧边追问场景出现）。 | `modelSelectorTrigger`, `modelSelectorPanel`, `composerEditor`, `sideQuestionButton` | `model-glyph-crystal.js`, `style.css`, `ui-runtime.js`, `stream-choreography.js`, `vendor/periodic-picker/*`, `src/runtime/titlebar-overlay.js`, `vendor/host-i18n/*`, `src/compat/host-selectors.cjs`, `scripts/probe-host-compat.mjs` | 彻底退役我方旧 `.ag-cs-model-glyph` 与 `BRAND_PATHS` 并切锚至 `[data-testid="model-selector-icon"]`（完整保留思考档位滑块与 Orchestrator 水晶条，释放 Ch1 约 6 KB）；`style.css` 对雪脊画布与热区做纯 GPU `translateY(5.5px)` 零缝贴合并将霜冻层升至 `z-index: 0`（兼容深/浅/壁纸与双看板娘）；补齐 `host-i18n` 2.38.0 高频文案（`zh-CN.json` / `tr.json` / `reverse-patterns.js`）与 `custom-window-controls` DOM 兜底及健康巡检自愈。 |
| **v2.41.1** (`Antigravity/2.41.1`, `Chrome/152.0.7977.167 / Electron/44.9.1`) | 据社区 PR #457 的 macOS 实机只读 CDP 探测结果，全部关键主锚点 `brokenCritical=0`（展开模型面板时 `primary=11`：`modelSelectorPanel` 仍为 `primary` 正常命中）。发现 1 处误匹配漂移：模型选择器按钮 `[data-testid="model-selector-trigger"]` 的 `aria-label` 文案更新为 `"Select model, current: <model>. Applies to /btw and messages sent after this turn"`，触发 `sideQuestionButton` 语义兜底 `button[aria-label*="/btw" i]` 误命中模型选择器。 | `sideQuestionButton`, `modelSelectorTrigger`, `modelSelectorPanel` | `src/compat/host-selectors.cjs`, `test/host-compat-probe.test.mjs`, `docs/host-compat/matrix.md` | 在 `sideQuestionButton` 的 ARIA 兜底选择器中排除 `:not([data-testid="model-selector-trigger"])`，并补离线快照回归测试。 |

### 1.1 Antigravity 2.37.0 UI 风格断层收敛台账（5 处跟踪清单）

1. **`AGY_CUSTOM_WINDOW_CONTROLS` 自绘窗口控制按钮（已补齐）**：[src/runtime/titlebar-overlay.js](../../src/runtime/titlebar-overlay.js) 已改为在 `customWindowControls === true` 时同步 `data-ag-custom-win-controls="1"` 与 `--ag-prism-winbar-bg` / `--ag-prism-winbar-fg`，[style.css](../../style.css) 已覆盖自绘窗口控制区背景、前景色及 `[data-testid="window-control-close"]` 悬停警示态。
2. **非 `dialog` 设置/扩展页与 `plugin://` Sidecar Iframe（部分收敛，保留边界说明）**：[style.css](../../style.css) 默认档已补齐 `iframe[data-testid="sidecar-iframe"]` 容器底色/配色方案对齐及非弹窗 `.agy-sheet .rounded-xl.bg-card` 嵌入式表单卡片基础材质；剩余边界：非弹窗全页设置/扩展市场视图及未消费 `theme-change` 消息的独立 `plugin://` Sidecar Iframe 内部自定义内容仍仅覆盖容器级背景与基础 `.agy-sheet` 卡片，不强行侵入子页私有结构。
3. **只读历史问答条目 `[data-testid="ask-question-entry-readonly"]`（已补齐）**：[style.css](../../style.css) 默认档已落盘只读历史问答条目的卡片圆角、边框、微阴影与浅色对比度对齐（Ch22 `visual-accents.js` 开启时进一步叠加强化）。
4. **2.37.0 新概览行与对话流控件（默认档样式已补齐，持续跟踪 `host-i18n`）**：[style.css](../../style.css) 默认档已落盘 `[data-testid="step-plan-chip"]`、`[data-testid="overview-decorator-row"]`、`[data-testid="overview-panel-row-review-detail"]`、`[data-testid="load-older-messages-button"]`、`[data-testid="system-message-row"]` 的深浅主题样式；`[data-testid="overview-panel-row-terminal"]` 与 `[data-testid="titlebar-more-actions"]` 继续跟踪 `host-i18n` 规则对齐（避免 `terminal` 子串规则误杀概览行）。
5. **权限菜单分隔线强制隐藏风险（已收敛）**：[style.css](../../style.css) 已移除对 `[data-testid="permissions-project-options"]+[role="separator"]` 的无差别隐藏，改由 [host-workbench-enhancer.js](../../host-workbench-enhancer.js) 精准标记 `[data-ag-perm-sandbox-sep="1"]` 仅隐藏沙箱提示相邻分隔线，保留宿主在项目权限下方新增其他分组的原生分隔结构。

### 1.2 `v2.33` / `v2.34` 旧补丁 N-2 回收评估清单（v2.37.0 窗口）

按第 4 节 N-2 规约，在 `v2.37.0` 窗口对 `v2.33` 与 `v2.34` 历史兼容条目逐项复核：

- **确认保留（活跃基线）**：`sidebarSplit`、`chatBackdropChain`（`.agy-shell`）、`mainContentBody`、`composerEditor`、`conversationView`、`modelSelectorTrigger`、`modelSelectorPanel`、`hoverCardPortal`、`autoscrollViewport`、`overviewPanelHost` 在 `v2.37.0` 实机仍为稳定 `primary` 锚点，继续作为基线保留。
- **暂缓回收（保留 1 个过渡窗口至 `v2.38.x`）**：
  - `composerFooter` 原 `primary` 中的 `[data-testid="composer-footer"]`、`[data-testid="agent-input-footer"]`（`v2.37.0` 已移除，但为兼容 `v2.35/v2.36` 桌面客户端暂留于 `primary` 末尾，预计 `v2.38.0` 降出）；
  - `stepPlan` 原 `primary` 中的 `[data-testid="step-plan"]`、`[data-testid="agent-plan-card"]`（`v2.37.0` 主干已演进为 `*-chip` / `*-collapsible`，但 [workbench/replica.html](../../workbench/replica.html) 与部分旧分支仍使用，预计 `v2.38.0` 评估退为 `fallback`）；
  - `sideQuestionButton` 原 `primary` 中的 `[data-testid="side-question-button"]`、`[data-testid="btw-button"]`（`v2.37.0` 已统一为 `side-question-toolbar-button`，拟于 `v2.38.0` 清理旧别名）。
- **候选清理（下个清理 PR 可直接移除）**：`v2.33` 时代 `body.monaco-workbench` / `.agy-shell > div` 等过宽结构兜底在 Standalone 2.37.0 已无触发需求；待全量单测与 `v2.38` 实机复核后一并收敛。

### 1.3 Antigravity 2.38.0 视觉兼容与锚点收敛台账

1. **官方彩色模型图标上线与旧品牌图标退役（已收敛）**：[model-glyph-crystal.js](../../model-glyph-crystal.js) 移除 `BRAND_PATHS` 及 `.ag-cs-model-glyph` / `.ag-cs-panel-row-glyph` 注入（思考星芒复用 [animated-icons.js](../../animated-icons.js) `renderGoogleSparkOrbitSvg`，Orchestrator 水晶条完整保留）；[style.css](../../style.css)、[stream-choreography.js](../../stream-choreography.js) 与 `vendor/periodic-picker/*`（[host-bridge.js](../../vendor/periodic-picker/host-bridge.js) / [periodic-picker.js](../../vendor/periodic-picker/periodic-picker.js) / [periodic-2d-view.js](../../vendor/periodic-picker/periodic-2d-view.js) / [periodic-picker-stub.js](../../vendor/periodic-picker/periodic-picker-stub.js)）统一切换锚定 `[data-testid="model-selector-icon"]`，Orchestrator 行在无图标时依赖宿主等宽占位自然对齐。
2. **冬季雪景彩蛋（Seasonal Touches）无缝贴合（已收敛）**：实机 CDP 逐像素测定显示，2.38.0 雪脊画布底缘位于 `#antigravity.agentSidePanelInputBox` 顶缘 `-5.0px`（适配原生 5px Onyx 外框），而 Prism `composer="on"` 去除了外框阴影导致 5px 缝隙，同时 `.surface-composer-card` 的 `z-index: auto` 使 `-z-[1]` 的 `[data-testid="holiday-frost-overlay"]` 落至卡片背景之后。[style.css](../../style.css) 现对 `#antigravity\.agentSidePanelInputBox [data-testid="holiday-snow-overlay"]` 下 `<canvas>` 与 `[data-testid="holiday-snow-ridge-hit"]` 应用纯 GPU `transform: translateY(5.5px)`（保留 `"Hide snow"` 按钮于原位避开双看板娘），并将 `[data-testid="holiday-frost-overlay"]` 升至 `z-index: 0` + `border-radius: inherit`，在深/浅主题、壁纸模式与 `.ag-cs-dual-stage`（`z-index: 22`）下均零缝贴合、零穿模。
3. **`data-ag-custom-win-controls` 根因排查与加固（已收敛）**：早期侦察（`09:51`）报 `attr=0` 系在线插件尚未同步 `0c7515e` 之后的 [titlebar-overlay.js](../../src/runtime/titlebar-overlay.js)（热同步后实机探针立即恢复 `attr=1`）。本次同步将 `[data-testid="custom-window-controls"]` 补入 [style.css](../../style.css)、[titlebar-overlay.js](../../src/runtime/titlebar-overlay.js) DOM 兜底、[ui-runtime.js](../../ui-runtime.js) 健康巡检自愈与 [probe-host-compat.mjs](../../scripts/probe-host-compat.mjs)。
4. **`sideQuestionButton` 与 `host-i18n` 2.38.0 补齐（已收敛）**：实机确认 `[data-testid="side-question-toolbar-button"]` 在 2.38.0 空闲输入栏中按需隐藏，保留 `optional` 契约且不干扰 `/btw` 主流程；[zh-CN.json](../../vendor/host-i18n/zh-CN.json)、[tr.json](../../vendor/host-i18n/tr.json) 与 [reverse-patterns.js](../../vendor/host-i18n/reverse-patterns.js) 同步补全 `Hide snow`、`Hide Seasonal Touches`、`Scroll turns up/down`、`Turn X of Y`、`N subagents running`、`Pinned Actions`、`Open in External Browser`、`Thinking effort` 等高频文案（双语键对齐、非 CJK 0 汉字、`Ch4` 守预算）。

---

## 2. 集中式弹性选择器契约矩阵（13 条核心契约）

所有关键宿主 DOM 锚点统一登记在 `src/compat/host-selectors.cjs`，采用 **三层降级防御模型**：

1. **`primary`（稳定契约层）**：优先绑定 `data-testid` / `role` / 语义 `data-*` 属性；命中记为 `OK`。
2. **`fallback`（语义类降级层）**：宿主重构 `data-testid` 时临时承接（如 `.agy-*` / `aria-label`）；命中记为 `FALLBACK_ONLY`，提示需在下个迭代更新主选择器。
3. **`structural`（易碎结构兜底，`fragile: true`）**：仅作紧急定位信号（如 Tailwind 工具类或直系子元素结构）；命中同样触发 `FALLBACK_ONLY [FRAGILE]` 告警。

| 契约 ID | 级别 (`tier`) | 作用域 (`scope`) | 起始宿主版本 | 主要受影响模块 |
| --- | --- | --- | --- | --- |
| `sidebarSplit` | `critical` | `shell` | `2.33.0` | `style.css`, `ui-runtime.js`, `host-workbench-enhancer.js` |
| `chatBackdropChain` | `critical` | `shell` | `2.33.0` | `style.css`, `ui-runtime.js`, `home-ripple-host.js`, `conv-aura.js` |
| `mainContentBody` | `critical` | `shell` | `2.33.0` | `style.css`, `ui-runtime.js`, `home-studio-panel.js`, `host-workbench-enhancer.js` |
| `conversationView` | `critical` | `conversation` | `2.33.0` | `style.css`, `ui-runtime.js`, `stream-choreography.js`, `conv-aura.js`, `context-menu-btw.js` |
| `composerEditor` | `critical` | `conversation` | `2.33.0` | `style.css`, `ui-runtime.js`, `smooth-caret.js`, `vendor/prompt-suggester/suggester-client.js` |
| `modelSelectorTrigger` | `critical` | `conversation` | `2.33.0` | `ui-runtime.js`, `vendor/periodic-picker/periodic-picker.js`, `vendor/effort-slider/slider-coexist.js` |
| `overviewPanelHost` | `major` | `shell` | `2.34.0` | `style.css`, `ui-runtime.js`, `vendor/omni-viewer/omni-client.js` |
| `composerFooter` | `major` | `conversation` | `2.33.0` | `style.css`, `ui-runtime.js`, `vendor/effort-slider/slider-coexist.js` |
| `autoscrollViewport` | `major` | `conversation` | `2.34.0` | `style.css`, `ui-runtime.js`, `host-workbench-enhancer.js` |
| `modelSelectorPanel` | `optional` | `overlay` | `2.33.0` | `style.css`, `ui-runtime.js`, `vendor/periodic-picker/periodic-picker.js` |
| `hoverCardPortal` | `optional` | `overlay` | `2.34.0` | `style.css`, `ui-runtime.js` |
| `stepPlan` | `optional` | `overlay` | `2.34.0` | `style.css`, `ui-runtime.js`, `vendor/thought-translator/thought-client.js` |
| `sideQuestionButton` | `optional` | `overlay` | `2.35.0` | `context-menu-btw.js`, `ui-runtime.js` |

---

## 3. 10 分钟高频追更标准作业流程（SOP）

当 Antigravity 发布新版本并疑似破坏样式或交互时，按以下 4 步在 10 分钟内闭环定位：

1. **第 0~2 分钟 · 一键只读体检**
   - 本机已运行 Antigravity（并已开启 `--remote-debugging-port`）时：
     ```bash
     npm run compat:probe -- --live
     node scripts/collect-host-diff.mjs --live
     ```
   - 仅有离线 DOM 快照或本地仿真页时：
     ```bash
     npm run compat:probe -- --snapshot workbench/compat-v237-fixture.html
     npm run compat:probe -- --snapshot workbench/replica.html
     node scripts/collect-host-diff.mjs --snapshot workbench/compat-v237-fixture.html
     ```
   - 探针仅执行只读 `querySelectorAll` 与 `getBoundingClientRect`，**零点击、零 DOM 写入、零副作用**。
2. **第 2~5 分钟 · 判读状态与精准定位模块**
   - `OK`：全部关键主锚点命中；若视觉异常则直接查 CSS 变量或动画层。
   - `FALLBACK_ONLY`：关键/主要契约已退化到 `fallback` 或 `[FRAGILE]` 层，按报告中的 `affectedModules` 锁定受影响通道。
   - `BROKEN_CRITICAL`（退出码 `2`）：核心契约彻底失联，立即导出 `--json` 定位断裂 ID 并检查宿主新 DOM。
3. **第 5~8 分钟 · 集中更新与回归锁死**
   - 先更新 `src/compat/host-selectors.cjs` 中对应契约的 `primary` / `sinceHostVersion`，再更新对应受影响通道与 `style.css`。
   - 同步补记本台账第 1 节，并在 `test/host-compat-probe.test.mjs` 增补回归用例。
4. **第 8~10 分钟 · 全量门禁验绿**
   - 运行 `npm run test:gates` 与 `node --test test/host-compat-probe.test.mjs` 确认 0 回归。

---

## 4. 补丁回收规约（“跨越 2 个次版本回收旧补丁”）

为防止宿主兼容补丁无限膨胀、避免 `style.css` 与运行期模块变成历史兼容补丁堆场，全仓统一执行 **N-2 回收纪律**：

- **版本标注**：任何针对特定宿主版本新增的选择器降级分支或 CSS/JS 兜底，必须在 `src/compat/host-selectors.cjs`（`sinceHostVersion`）和本文档第 1 节台账中显式标注起始次版本（如 `v2.34`）。
- **回收触发条件**：当 Antigravity 稳定版推进至 **`v2.(X + 2).0`**（例如到达 `v2.36.0` 时回收 `v2.34` 之前的临时旧补丁，保留 `v2.35` 与 `v2.36` 两个相邻次版本兼容窗口）时，必须在对应版本的维护窗口中：
  1. 将旧版本专属且无活跃用户的 `fallback` / `structural` 补丁标记删除；
  2. 同步清理对应在 `style.css` / 通道代码中的过期分支；
  3. 更新本文档台账并重跑 `npm run compat:probe` 与 `npm run test:gates` 确认预算回落。
- **例外审批**：仅当官方 LTS/企业渠道明确滞后超过 2 个次版本时，方可在本台账注明延期理由与下一次复核版本。
