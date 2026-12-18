# AGENTS.md — Obsidian Prism 实战开发与五防工程合同

> **定位**：所有协作代理在 Obsidian Prism 仓库执行研发、瘦身与审查的工程不变量。已由秒级门禁 `npm run test:gates`（28/28）自动校验的规则（零外部运行期依赖、L0→L4 单向 DAG、`.cjs`/`.mjs` 边界、模块行数棘轮、通道预算、四防安全、11 语种中非中日韩语言零汉字泄漏、目录与编码卫生）保持代码化常驻守护，交卷以门禁全绿与实机生效为准。
>
> - 架构宪法：[`.github/ARCHITECTURE.md`](./.github/ARCHITECTURE.md) ｜ 架构决策卡（ADR）：[`docs/adr/README.md`](./docs/adr/README.md) ｜ 路线图：[`docs/ROADMAP.md`](./docs/ROADMAP.md)

---

## 一、产品身份卡与反胶水架构三尺子（审改代码必对齐）

- **产品定位与运行环境**：面向个人用户的本地 Antigravity 桌面客户端光学 UI 与体验增强套件（核心目标：打造体验对标 Codex / Claude Desktop 的更好 Antigravity + 补齐官方短板；模块按需启停、关闭态 `0 B`、大功能 DLC 可卸），运行于单机渲染进程与本地 Node 守护进程，**无公网多租户后端**。
- **审查聚焦真痛点**：守住宿主零白屏崩溃、不绑随机混淆类名、监听器与定时器干净回收、用户受保护配置零触碰、300Hz 丝滑与毛玻璃质感。对于单机局部逻辑，保持直接清晰的结构，不为假想的高并发后端场景堆叠工厂容器或多余锁层，改动严格收敛在本次任务边界内。

1. **外边界一次性收窄 × 内部核心清爽直通**：
   - **L1 外部不可信边界**（用户配置/文件读写、本地 HTTP/IPC 入参、第三方响应、宿主 DOM、权限校验）：在入口处一次性完成清洗校验并显式报错或降级，绝不静默吞错假装成功；
   - **L2 已清洗内部核心**：移除重复判空与宽泛 `try/catch` 吞错胶水；核心不变量异常时直接向上暴露由边界统一接管。
2. **本质复杂用显式状态机 × 模型松散直接换简模型**：
   - 守护进程生命周期、异步取消与多步流转采用清晰的显式有限状态机（参考 [`src/daemon/session-fsm.mjs`](./src/daemon/session-fsm.mjs)）；
   - 若竞态或繁琐判空源于缓存/布尔标志设计过散，直接替换为单串行队列或单一状态源消灭非法状态，不在旧模型上叠锁打补丁。
3. **外部 AI 审查（Codex 等）三元裁决律**：
   - 发起审查必附产品定位与本次改动作用说明；收回意见逐条按三类处理：**A 类（真外边界洞/数据损坏路径）**必改；**B 类（模型松散诱发的真隐患）**换简模型根治；**C 类（脱离单机语境的假想并发表演）**明确拒改，保持核心代码干净。

---

## 二、五道安全与体验红线（发包前结构化验真基准）

1. **① 防屎山与预算水位**：零运行期 `node_modules`，新建模块 `<= 800 行 / 40 KB`，Ch1 `< 450,000 B`（见 [`ADR-008`](./docs/adr/ADR-008-budget-headroom-and-anti-obfuscation.md)，保持可读变量命名）；`>3` 文件新功能先对齐 [`docs/ROADMAP.md`](./docs/ROADMAP.md) 领号并在 [`src/channels/registry.cjs`](./src/channels/registry.cjs)、[`src/config/schema.cjs`](./src/config/schema.cjs)、[`config.example.json`](./config.example.json) 单源同步。
2. **② 防 Google 与宿主风控**：保持宿主 `app.asar`、二进制与 `state.vscdb` / `conversations/*.db` 零触碰；CDP 严格运行于白名单（`Page.*` / `Runtime.*` / `Target.*` / `Browser.close`）；宿主进程探测仅走只读安全查询，收口易碎选择器至 [`src/compat/host-selectors.cjs`](./src/compat/host-selectors.cjs)。
3. **③ 防杀软误报（卡巴斯基 / Win Defender 零高敏特征）**：全仓运行期与安装脚本保持 0 隐藏 PowerShell/编码命令/WMI/内联破坏性 `node -e` 及明文凭据特征词（规则外置 `sidecars/daemon/sensitive-path-rules.json`）；Windows 原生产物补齐完整 PE 版本元数据与 `asInvoker` 清单（见 [`docs/CODE_SIGNING_POLICY.md`](./docs/CODE_SIGNING_POLICY.md)）。
4. **④ 防隐私泄露与门面合规**：实机热同步走 [`src/platform/install-manifest.cjs`](./src/platform/install-manifest.cjs) 并校验用户 `config.json` SHA-256 前后一致；本地 HTTP 显式绑定 `127.0.0.1` + `Sec-Fetch-Site`；日志路径脱敏 `<USER_HOME>`；公开仓文案保持 0 敏感禁用词、保留 `RMvdesi/prism-periodic-console` GPL-3.0 归属，本机私有规划与复盘档案独立存放于仓库外。
5. **⑤ 防性能与功能劣化（四态真交付）**：明确区分 ① 进仓门禁全绿 ② 0-DIFF 实机热同步 ③ `installer/` C#/Swift 改动后重编替换实机二进制 ④ 实机 CDP（`brokenCritical=0`、帧率 `HEALTHY`）与双图验收（浮层改宽查至最外层可视外壳 `0px` 穿框，核对全屏 + 外扩 60px 特写双图；保持默认档 GPU 流畅动画与毛玻璃不降级）。`test/gates/*` 阈值与白名单调整须先经维护者专项批准并补写 ADR。

- 贡献指南：[`.github/CONTRIBUTING.md`](./.github/CONTRIBUTING.md) ｜ 安全边界：[`.github/SECURITY.md`](./.github/SECURITY.md)
