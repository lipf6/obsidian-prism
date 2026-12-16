# 第三方生态共存兼容指南（v1.1.0）

> 核心契约与守卫实现：[src/compat/third-party-compat.cjs](../src/compat/third-party-compat.cjs) · [src/runtime/third-party-guard.js](../src/runtime/third-party-guard.js) · [vendor/host-i18n/host-i18n-runtime.js](../vendor/host-i18n/host-i18n-runtime.js) · [test/third-party-compat.test.mjs](../test/third-party-compat.test.mjs)

从 **v1.1.0** 起，Obsidian Prism 对第三方 Antigravity 生态扩展全面采用 **“零越权、纯开关、无损让路”** 的共存架构，确保用户在同时使用外部遥测仪表盘、多语言 / RTL 语言包、账号切换工具或专属功能扩展时互不破坏、可自由按需启停。

---

## 1. 核心设计原则与配置继承

1. **零物理隔离与零越权破坏**：
   - Prism 永远不调用第三方扩展暴露的 `destroy()` / `dispose()` 等销毁接口，也不向外部插件的 Shadow DOM 强行注入 Prism 皮肤样式。
   - `.agy-composer-footer` 采用正向打标（`data-ag-cs-native-footer-right="1"`），`style.css` 仅修饰宿主原生发送区，天然放行所有第三方底栏挂件。
   - 关闭 Prism 同类模块（如 `telemetryModule: "off"`）仅隐藏 Prism 自建节点（`#ag-prism-pulse-bar`、`[data-ag-prism-pulse-bar]`、`[data-ag-prism-fallback="1"]`），绝不隐藏或改写外部 `#ag-pulse-status-bar` / `[data-ag-pulse-bar="true"]` 及其运行时桥接。
2. **方案 X 首启探测与老用户零干扰**：
   - **老用户（已有 `config.json`）**：100% 保留原有配置与开关状态，**绝不**触发首启探测改写。
   - **全新安装用户（`compatSeeded: false`）**：主界面就绪稳定 1500ms 后执行一次纯只读 `detectExternalPlugins()`（0 轮询定时器、仅触发一次并将 `compatSeeded` 置为 `true`）：若已安装第三方同类插件，则自动将对应 Prism 模块（遥测 / 宿主汉化 / Omni 预览）初始设为 `off` 让位，用户仍可随时在 Dock 中一键切换。

---

## 2. 生态分类共存矩阵

### A 档：独立高频插件（安全共存、双向免译与无损让位）

| 类别 | 覆盖生态代表 | Prism 共存机制 |
| --- | --- | --- |
| **上下文 / 配额遥测（CTX）** | `antigrative-dashboard` / `agy-context-dashboard`、`antigravity-context-viewer`、`antigravity-usage-monitor`、`agy-capsule`、`context-window-monitor`、`agy-telemetry`、`agy-quota-badge` | `auto` 模式自动让位且不向外部 ShadowRoot 注入样式；`off` 模式彻底释放外部节点并还原原始样式；如仅使用外部插件，在 Dock 中关闭 `telemetryModule` 即可。 |
| **多语言与 RTL 排版** | `CHANPAJN/antigravity-langpack`、`QingniaoDawn`、`qqxpee`、`Ace2025001`（自动识别 `strategy === 'panel-only'` 回退原版状态不误让）、`EasyAntigravity`、`GravityBox`、`antigravity-proxy`、`mmnaderi/antigravity-rtl` | Prism 自绘界面统一标记 4 合 1 出站免译属性（`data-agi18n-ignore="true"`、`data-ag-localization-skip="true"`、`translate="no"`、`data-ag-no-i18n="1"`）；`host-i18n` 入站精准跳过外部语言包控件与 RTL 容器；顶栏与对话流不强制覆写 `dir="rtl"` / `firstChild`。 |

### B 档：工具链与槽位共享扩展

- **`agy-powertools` / `antigravity-observer`**：Prism 跳过其悬浮宠物、状态栏与管理页容器；当账户切换器隐藏宿主 `[data-testid="settings-button"]` 时静默容错。
- **`EasyAntigravity` 等预设固定 CDP 端口工具**：若宿主启动参数已包含非 `0` 的 `--remote-debugging-port=N`（如 `9333`），Prism Daemon 直接复用该端口通信，**绝不覆写**用户的快捷方式启动参数。

### C 档：同域互斥与 CDP 冲突诊断

- **同类全量换肤扩展（`agy-claude-style` 及重度换肤主题）**：为避免多层全局样式互盖导致对比度异常或性能劣化，建议同一时间仅启用一套全局视觉主题。Prism 检测到互斥扩展时仅记录只读诊断标记（如 `data-ag-prism-mutex="agy-claude-style"`）并在 Dock 展示温和提示，**零 CSS 权重对抗、零销毁调用**。
- **文档增强预览（`office-viewer`）**：Prism 豁免 `#ag-office-container-v5` / `#ag-office-container-v6`，二者按 `omniModule` 开关二选一即可，Prism 绝不调用其 `__ag_office_dispose()`。
- **外部切号器 / 代理保活 CDP 建议**：若外部切号工具通过无参重启宿主或启用 `--remote-debugging-pipe`（如 `atom`），会导致 TCP CDP 端口缺失。Prism Daemon 会以只读脱敏日志诊断原因（`cdp-pipe-mode` / `cdp-flag-stripped` / `cdp-port-unreachable`），绝不强杀重启宿主；建议外部启动脚本在拉起 Antigravity 时保留 `--remote-debugging-port=0`（或固定端口）。

---

## 3. Dock 快速排障指引

在 **Prism Dock** 的对应设置项中，若您更偏好使用第三方同类插件，只需将对应的 Prism 开关（**遥测胶囊 / 宿主本地化 / Omni 预览 / 桌面伙伴**）切换为关闭即可即时让位。若 Dock 系统页顶部出现只读互斥提示横幅，请按提示保留单套主题或二选一开关后刷新页面。
