<div align="center">

<img src="../assets/logo.svg" width="96" height="96" alt="Obsidian Prism Logo" />

# Obsidian Prism · 黑曜棱镜

**更好看、更顺手的完全体 Antigravity**

[English](../README.md) | **简体中文 (当前)**

原生光学多主题画廊 × 对标 Codex / Claude 桌面端的清爽工作流与实用增强套件 · 按需启停，不用即 `0` 负担

[**路线图与通道预约 (Roadmap)**](./ROADMAP.md) · [**宿主兼容矩阵 (Host Matrix)**](./host-compat/matrix.md) · [**更新日志 (CHANGELOG)**](../CHANGELOG.md) · [**下载安装包 (Releases)**](https://github.com/RMvdesi/obsidian-prism/releases) · [**社区讨论 (Discussions)**](https://github.com/RMvdesi/obsidian-prism/discussions) · [**问题反馈 (Issues)**](https://github.com/RMvdesi/obsidian-prism/issues)

<p>
  <a href="https://github.com/RMvdesi/obsidian-prism/releases"><img src="https://img.shields.io/github/v/release/RMvdesi/obsidian-prism?style=flat-square&color=3186ff&label=Release" alt="Latest Release" /></a>
  <img src="https://img.shields.io/badge/Version-1.1.1-0f172a?style=flat-square" alt="Version 1.1.1" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20Universal%20%7C%20Linux-1e293b?style=flat-square" alt="Platform" />
  <a href="https://github.com/RMvdesi/obsidian-prism/actions"><img src="https://img.shields.io/github/actions/workflow/status/RMvdesi/obsidian-prism/ci.yml?branch=main&style=flat-square&label=CI" alt="CI Status" /></a>
  <a href="../LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-2563eb?style=flat-square" alt="License: GPL-3.0" /></a>
  <a href="../NOTICE"><img src="https://img.shields.io/badge/Attribution-Required%20(NOTICE)-8b5cf6?style=flat-square" alt="Attribution Required" /></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/screenshots/hero-dark.webp" />
  <source media="(prefers-color-scheme: light)" srcset="../assets/screenshots/hero-light.webp" />
  <img src="../assets/screenshots/hero-dark.webp" width="100%" alt="Obsidian Prism v1.1.1 界面演示" />
</picture>

<sub>以上画面由离线渲染舞台直接运行本仓库前端源码逐帧录制，示例工作区与对话内容均为虚构。</sub>

</div>

> **非官方社区项目与商标免责声明 (Non-Affiliation Disclaimer)**
>
> **Obsidian Prism is an independent open-source project and is not affiliated with or endorsed by Google LLC.**
> 本项目为独立的开源社区工程，与 Google LLC 无任何隶属、赞助或官方背书关系；文中提及的 “Antigravity” 与 “Google” 仅作兼容性说明用途。安装前请先阅读文末完整 [**五维免责声明与安全边界说明**](#免责声明与安全边界说明)。

---

## 01 · 多主题产品画廊：Classic 黑曜棱镜 × Borealis 素烧极光双旗舰

<p align="center">
  <img src="../assets/screenshots/prism-dock-gallery.webp" width="100%" alt="全新实心矢量图标 Prism Dock 与 Classic / Borealis 多主题产品封面画廊" />
</p>

- **全新右侧 Prism Dock 控制坞**：换装 7 枚高辨识度实心矢量导航图标（`Alt+Shift+P` 呼出、`380–560px` 拖拽调宽、`1–7` 快捷键），收拢 **4 项核心页签**（外观 / 主题 / 工作区 / 系统）与 **3 项可隐藏模块**（壁纸 / 桌宠 / AI），停用支持 6 秒一键撤销。
- **先看简介再启用**：内置多主题封面画廊，深浅实时封面同框预览，点开就能直接看主题介绍、一键下载并启用，还能自动识别本机独立安装的主题包。
- **扩展主题自动更新、关掉零负担**：提供全局扩展主题自动更新开关（`themeAutoUpdate`，默认开启）；未启用的主题包在日常使用中占 `0` 资源负担。

### Classic 经典四色（内置即用）

<p align="center">
  <img src="../assets/screenshots/palettes.webp" width="100%" alt="经典四套深浅配色方案" />
</p>

| 主题预设 | 配置键值 | 侧栏底色 | 主画布 | 适合场景 |
| :--- | :--- | :--- | :--- | :--- |
| **深空黑曜** | `palette: "obsidian"` | `#09090B` | `#0E0E11` | 冷调深灰高对比，长时间写代码更锐利 |
| **暖炭玄岩** | `palette: "warm"` | `#10100F` | `#141413` | 低蓝光暖炭底色，夜间阅读更护眼 |
| **白昼冷晶** | `lightPreset: "crystal"` | `#E8EEF6` | `#F4F7FB` | 清冷浅灰蓝侧栏，白天办公通透清爽 |
| **暖白画册** | `lightPreset: "alabaster"` | `#EBE6DC` | `#F6F4EE` | 柔和暖白纸感，久看也不刺眼 |

### Borealis 素烧极光（Beta · 官方陶瓷主题包）

<p align="center">
  <img src="../assets/screenshots/borealis-showcase.webp" width="100%" alt="Borealis 陶瓷主题展示图" />
</p>

- **4×2 四季素烧陶瓷画室**：陶土暖红、素白青瓷、丁香薄荷、深海静夜，每套均配齐深浅双态与柔和哑光层叠质感。
- **3D 极光灵球，后台静默休眠**：轻柔灵动不抢戏，切走窗口即安静休眠；启用 Borealis 时像素桌宠会自动让位，保持画面纯粹。
- **官方离线签名扩展**：独立托管于 [**`RMvdesi/prism-borealis-console`**](https://github.com/RMvdesi/prism-borealis-console)，经 Ed25519 签名校验后按需加载，不启用即 `0` 负担。

---

## 02 · 不抓狂的清爽对话与代码审阅流（对标 Codex / Claude 桌面端手感）

<p align="center">
  <img src="../assets/screenshots/codex-flow-diff.webp" width="100%" alt="清爽无硬框动态步骤聚合流与翡翠左轨行内 Diff" />
</p>

- **去掉杂乱硬边框的步骤聚合流**：把零碎工具卡片收纳为干净连贯的动态时间线，配会话内联画廊与快捷回溯导航，长任务一眼扫到底。
- **告别刺眼荧光绿的行内 Diff**：改用清爽干净的底色搭配 `2px` 翡翠左轨标识改动；长代码块自带吸顶表头，完成态可随时手动折叠腾空间。
- **不抢焦点、滚屏顺滑、草稿防丢**：AI 流式吐字时再也不抢走你正在打字的光标；Windows 鼠标中键巡航滚屏告别卡死；未发出的输入草稿跨刷新、跨重启自动留存。
- **无感防爆窗 & 全屏侧栏舞台**：长对话在后台静默守护避免突然撞顶爆窗，需要精看截图或批注时一键展开全屏侧栏分屏舞台。

---

## 03 · 一眼看清的双池额度试管 & 零闪烁思考秒翻

<p align="center">
  <img src="../assets/screenshots/optics.webp" width="100%" alt="512K 上下文试管、推理等级滑块与 Orchestrator 切工水晶" />
</p>

- **512K 呼吸试管，双池余额一点就看**：点击底部试管直接展开 **5 小时 + 周度（Weekly）双池额度余量**、缓存命中率（点一下切换单次 / 平均）与支持宿主上的**一键手动刷新**（60 秒冷却）。
- **真实路由模型一目了然**：直接显示实际应答的模型代号，遇灰测漂移自动亮起 `⚡` 提醒；模型菜单自带星空推理滑块，切到 Orchestrator 时化作折射光线的切工水晶。
- **思考过程 0 闪烁直出母语**：思考内容、工具摘要与会话标题首帧直接呈现译文（支持**沉浸单语 / 双语对照**），告别先闪一秒英文再跳变的割裂感。
- **免配即用，也支持自带 API**：内置免配置机翻，随时可切任意 OpenAI 兼容接口（自动识别系统代理、支持 HTTP/SOCKS5 与双栈快速回退、保留自定义中转路径），顶部附**「一键诊断」**秒查连通性。

---

## 04 · 自由选装扩展与省心底座（用哪个开哪个，关掉即 `0` 占用）

<p align="center">
  <img src="../assets/screenshots/companions.webp" width="100%" alt="像素伙伴叠叠乐与彩虹彩蛋" />
</p>

<p align="center">
  <img src="../assets/screenshots/chat-mode.webp" width="100%" alt="Chat 对话模式（可选 · Beta）" />
</p>

- **默认超轻 2D 扁平周期表选模器 & 可选 3D 机械键盘**：开箱即享轻快纯平面周期表（已支持最新 **`Gemini Helium`**），喜欢立体按键光效可随时按需安装/卸载官方 **3D 机械键盘扩展包**。
- **动静态与 Steam 实时场景壁纸工作室**：精选世界、本机只读图片（JPG/PNG/WebP/GIF/AVIF）与 MP4/WebM 视频、Steam 实时场景一处管全，自带 **对话蒙版滑块（`0%–100%`）**，切出窗口静默暂停省电。
- **像素小宠物（Beta）& 可选日常 Chat 对话模式（Beta）**：可拖拽叠起 5 层高塔，配 11 款昼夜光影摆件、冬日针织帽围巾与打字抖雪互动（Borealis 下自动休眠）。开启 **Chat 模式**即可用文件夹整理日常对话，搭配内置侧栏浏览器与大文件流式检视台。
- **11 国界面语言与零骚扰 Windows 底座**：完整覆盖 `en` / `zh-CN` / `zh-TW` / `ja` / `ko` / `es` / `fr` / `de` / `tr` / `vi` / `pt-BR`。**Windows 零后台常驻进程**（随客户端按需唤醒不惹杀软），内置 **三级内存水位护盾 + 离线会话安全归档**，原生兼容 **Windows 目录映射（NTFS Junction）**。

> 所有扩展模块与 3 款官方 DLC（`theme-borealis`、`wallpaper-scene-engine`、`periodic-keyboard-3d`）均独立按需安装启停——**不用即 `0` 占用**。

---

<details>
<summary><strong>技术细节：架构、性能、安全边界、遥测与配置（点击展开）</strong></summary>

**Obsidian Prism (`v1.1.1`)** 在不改动宿主业务逻辑、不触碰外部插件锁文件的前提下，通过模块化按需加载插件架构为 Antigravity 桌面端提供经典四套配色与 Borealis（4×2 陶瓷主题 DLC）、多主题封面画廊、右侧统一 Prism Dock 控制坞、工作台交互与行内 Diff 增强、侧边栏内置浏览器与多格式流式检视台、零假死配额遥测、0ms 思考过程转译、动静态与实时场景壁纸及 3 款经签名或 SHA-256 校验的官方按需 DLC 扩展：

- **经典四套配色、Borealis 陶瓷 DLC 与多主题封面画廊**：内置经典深色（`obsidian` 深空黑曜、`warm` 暖炭玄岩）与瓷白精修浅色（`crystal` 白昼冷晶、`alabaster` 暖白画册）四套配色，支持跟随系统/宿主亮暗切换与 `external` 主题穿透；统一 Smoked Obsidian 烟熏黑曜切面，提供 5 档工业强调色（跟随模型 / 钴蓝 `cobalt` / 鸢尾紫 `iris` / 琥珀金 `amber` / 纯银钛单色 `mono`）、可选 `Ch22` `prism`/`aura` 用户气泡与 `duotone` 权限图标、3 档全局圆角、4 档代码等宽字体与连字开关、环境光浓度调节；并支持通过 `Ch30 themePack` 按需加载官方 Ed25519 V2 签名的 [**Borealis**（`theme-borealis`）](https://github.com/RMvdesi/prism-borealis-console) 4×2 陶瓷主题 DLC（`terracotta` / `porcelain` / `lilac_mint` / `deep_night` × 深浅双态 + 3D 极光球），于 **Prism Dock → 主题画廊** 统一呈现实时封面、内嵌 README 简介、独立主题识别与全局扩展主题自动更新开关（`themeAutoUpdate`，默认开启）。
- **300Hz 零降质性能优化、五级水墨流式淡入与 `0fps` 语义余晖**：坚持零砍画质——保留核心浮层毛玻璃质感与丝滑 GPU 合成动画，通过作用域 `WeakMap` 可见性缓存与 `ResizeObserver` 消除交互回流（鼠标连续扫过 `92.7 → 300.0 fps`），加载期展开顶层 `:is()`（Blink `universal-via-:is` `230 → 0`、总通用规则 `-85.93%`），将 `overview-panel` 毛玻璃解耦至独立静态 `::before` 层，采用线性光 `lmix()` + 3 通道 TPDF 抖动消除暗部色带；流式吐字基于 `CSS.highlights` 五级水墨淡入（零 DOM 包裹、零回流），在前台 `balanced`/`quality` 恢复 `conv-aura` 低频双谐波轻柔空闲微动效并在失焦或 `performance` 档进入严格 `0fps` 休眠。
- **工作台与扩展面板集成**：通过宿主原生 `preload` 协议向 `plugin://*` 扩展面板同步 24 项主题色彩变量消除浅色闪白；Markdown 与 Artifacts 代码块顶栏支持 Sticky 吸顶，已完成且 `>= 48` 行的长代码块支持手动折叠/展开；左侧原生会话导轨支持章节刻度、悬停提问大纲与关键词过滤、`Alt+↑` / `Alt+↓` 上下轮跳转；统一底部终端与后台任务 Console Well 样式，并集成 `strictInputFocus` 防抢焦守卫与 Windows 鼠标中键防卡死双模滚屏。
- **Omni 宿主原生内置浏览器联动、右键菜单与流式检视台**：支持开关控制（`omniModule`）与链接打开位置（`linkTarget`），100% 礼让官方原生链接、页内搜索与 `<= 200MB` 预览；通过 `CSS.highlights` 零 DOM 篡改激活裸 URL 与本地路径，宿主报超限或无预览时原位升级为基于 `127.0.0.1` HTTP `206 Range` 的流式检视台（大视频逐帧、音频波形、SVG 缩放导出 PNG、HTML 沙盒、PDF、CSV/TSV/JSONL 与字体瀑布流）。
- **纵深安全边界与本地隔离**：CDP 特权绑定强制校验顶层主 Frame 上下文；本地流式网关与守护服务实施 Fail-Closed `Host` 与跨站校验、UNC/NT 设备路径拦截、`realpath` 敏感凭据防护（安全放行受信任的 `~/.gemini/{config,antigravity,antigravity-cli}` Windows NTFS Junction，见 [`#492`](https://github.com/RMvdesi/obsidian-prism/issues/492) / [PR #364](https://github.com/RMvdesi/obsidian-prism/pull/364)，以及 macOS `/var` 系统软链）与更新包 SHA-256 内存校验；行内 Diff 强制校验 Git 仓边界；本地 HTML 预览采用单目录 `HMAC-SHA256` 只读子令牌与受限 `sandbox` 隔离；思考转译防跨源 `apiKey` 复用并阻断内网/云元数据 SSRF。
- **零假死遥测、双窗口配额与 512K 上下文指示**：通过增量状态对齐根治 7.2 秒轨迹重载假死，支持 **`Gemini Helium (2He)`**（`501.6nm`）、**三级零误判模型路由**与 **`2.41.3+` 手动 60 秒配额刷新**，严格执行本机回环地址 OS PID-端口归属验证，支持 `/btw`（`ephemeralFork`）前缀切片防双倍计费、实时 `routedModel` 与灰路由微标（`⚡`）、可点击切换单次/平均 Cache 命中率，适配配对 5h/周度配额预测并与上游 [`ATtacK030130/antigrative-dashboard`](https://github.com/ATtacK030130/antigrative-dashboard) `v0.9.1` 对齐，在 Home Studio 提供 6-KPI 等高双栏展开视图与 `5h`/`weekly` 配额池，并在外部插件启用时自动礼貌避让。
- **双模思考转译工作台**：独立按需加载模块（关闭态 `0 B`），支持 Paint 前 `0ms` 直贴防闪屏（`thought-fast-cache`）、免配置机器翻译与 OpenAI 兼容流式转译、异步 OS 代理检测（含 Fake-IP TUN 自动模式）与免密本地端点（Ollama/LM Studio/vLLM）、保留自定义中转路径不强拼 `/v1`，`file://` 白名单还原源码跳转，`0600` 权限保存配置。
- **30 通道按需微内核与 3 款官方 DLC**：前端拆解为 `ui-runtime.js` 微内核与 **30 条按需/延迟通道（`Ch2–Ch30`，29 条活跃 + 1 条暂缓预留 `Ch29 nativeSkin`）**，结合零-`eval` UTF-16 LZSS 压缩与统一磁盘缓存（`.bundle-cache.json`）加快冷启动，配置变更通过单飞增量广播在 `< 10 ms` 内生效，支持 API 密钥脱敏导出/导入、Windows Watcher 零常驻按需唤醒、三级内存水位 / `GOMEMLIMIT` 与实时互锁离线归档护盾，并通过 `src/dlc/dlc-paradigm.mjs` 为 **3 款官方 DLC**——`theme-borealis`（[`RMvdesi/prism-borealis-console`](https://github.com/RMvdesi/prism-borealis-console)，Ed25519 V2 签名）、`wallpaper-scene-engine` 与 `periodic-keyboard-3d`（pinned SHA-256 + Ed25519 签名）——提供白名单约束、1:1 ZIP 完整性与多版本 SHA-256 信任根校验，配合全局扩展主题自动更新开关（`themeAutoUpdate`，默认开启）。

</details>

---

## 快速安装指南 (Quick Start)

Obsidian Prism 提供 **「免环境图形安装包」** 与 **「Node CLI / 源码部署」** 安装方式，原生兼容 **`Antigravity v2.33.0–v2.42.0`**（`Chrome/152`，自动维护启动入口 `--remote-debugging-port=0` 并在客户端在线更新后支持一键带参重开恢复），随时可无痕卸载还原：

> [!IMPORTANT]
> **请自行运行安装器或终端命令，切勿让 Antigravity 宿主内的 AI 代理替你安装或重启它自己！**
> 让正在对话中的宿主 AI 代理自行执行安装脚本或结束/重启 Antigravity 宿主进程，容易导致当前会话中断、丢失 `--remote-debugging-port=0` 或误把单次 `npm run inject` 当作完整安装。请由你本人直接运行 GUI 安装器或在外部终端粘贴执行 CLI 命令。

### 方式一：独立安装包（推荐普通用户）
点击下方直链下载对应系统安装包（或前往 [**GitHub Releases**](https://github.com/RMvdesi/obsidian-prism/releases) 查看历史版本与 Beta 预发布版）：
1. **Windows (`x64`)**：下载 [**`obsidian-prism-installer.exe`**](https://github.com/RMvdesi/obsidian-prism/releases/latest/download/obsidian-prism-installer.exe) 并双击运行，点击安装即可一键部署完整本地插件至 `~/.gemini/config/plugins/obsidian-prism`，自动复用 Antigravity 内置运行时无窗拉起后台守护服务（零后台常驻进程，随客户端按需无感就位）；再次运行同一程序可一键干净卸载还原。
   - *卡巴斯基等严格杀软误报提示*：未签名开源 `.exe` 可能触发启发式误报——建议直接改用下方 **方式二（免 `.exe` 纯 Node CLI 安装）**！
2. **macOS (`Apple Silicon & Intel Universal`)**：下载 [**`Obsidian-Prism-macOS-universal.dmg`**](https://github.com/RMvdesi/obsidian-prism/releases/latest/download/Obsidian-Prism-macOS-universal.dmg)，挂载镜像并将 `Obsidian Prism.app` 拖入 `/Applications`，随后**双击运行一次 `Obsidian Prism.app`** 即可完成本地插件部署与 `LaunchAgent` 自启配置（同一应用亦提供一键卸载还原）。
3. **Linux (`Portable Archive`)**：下载 [**`obsidian-prism-linux-portable.tar.gz`**](https://github.com/RMvdesi/obsidian-prism/releases/latest/download/obsidian-prism-linux-portable.tar.gz)，解压后在目录内执行 `./install.sh` 即可无损部署本地插件并拉起后台守护（需系统已安装 Node.js >= 22，随包附带 `./uninstall.sh` 一键卸载还原）。

> **首次打开系统安全提示（未签名开源构建说明）**
> - **Windows SmartScreen**：首次运行安装器若弹出「Windows 已保护你的电脑」，请点击 **「更多信息」→「仍要运行」**。Windows 官方发版产物计划由 [SignPath Foundation](https://signpath.org/)（[SignPath.io](https://signpath.io/)）提供免费开源代码签名，可复现 `@v3.2` 签名流水线已集成于 [`.github/workflows/release.yml`](../.github/workflows/release.yml)，待公开 CI 签名管道启用后于官方公开标签发版生效，详见 [**代码签名策略 (`CODE_SIGNING_POLICY.md`)**](./CODE_SIGNING_POLICY.md)。
> - **macOS 15+ Gatekeeper**：由于安装包采用开源 Ad-hoc 签名，首次打开若提示「未打开 / 无法验证开发者」，请打开 **「系统设置 → 隐私与安全性」** 滑至底部点击 **「仍要打开」**，或在终端执行：
>   ```bash
>   xattr -cr "/Applications/Obsidian Prism.app"
>   ```

### 方式二：Node CLI / 源码部署（免 `.exe` · 推荐开发者与严格杀软环境）
需 **Node.js >= 22.0.0**（零第三方 `npm install` 外部依赖）：
```bash
git clone https://github.com/RMvdesi/obsidian-prism.git
cd obsidian-prism

# 1. 执行完整本地插件部署（同步全部模块并启动后台常驻守护进程）
npm run install:plugin

# 2. 执行安装状态自检，确认后台守护与按需模块均已就绪
node tools/install-plugin.cjs --status
```
安装完成后点击右上角 **Prism Dock** 棱镜图标（或按 `Alt+Shift+P`）打开右侧控制坞（亦可通过 **设置 (Settings) → 外观 (Appearance)** 兼容入口展开调整各项参数）。

### 标准部署规范 & 思考翻译排查清单
- **严禁仅执行 `npm run inject` 替代安装**：`npm run inject` 仅做单次临时前端注入，**不会**将插件部署至 `~/.gemini/config/plugins/obsidian-prism`，也**不会**启动常驻后台守护进程——这会导致思考翻译、本地遥测与动态壁纸等后台服务功能离线，且在窗口刷新、重启或更新后立即失效。
- **核对 `--status` 自检项**：确认返回 JSON 中 `installed: true`、`daemonAlive: true`、`hasThoughtTranslator: true`、`hasWallpaperChannel: true`；若 `bareAntigravityRunning: true`（常见于客户端在线更新后裸启），请关闭 Antigravity 并通过已自动补齐 `--remote-debugging-port=0` 的桌面/开始菜单快捷方式重开一次即可激活。
- **思考过程翻译排查清单**：
  1. **出厂默认关闭**：思考过程翻译默认关闭（`thoughtTranslate: "off"`，零注入），安装后需打开 **Prism Dock → AI**（或兼容入口 **设置 (Settings) → 外观 (Appearance) → Obsidian Prism**），手动切换为 **机器翻译（免配置）** 或 **AI 模型流式转译**（按需可同时开启「会话标题自动翻译」）。
  2. **开启后无反应**：点击思考翻译卡片内的 **「一键诊断」** 按钮，即可一键核验守护桥接在线态、当前模式/模型配置、系统代理与上游网络连通性；也可重新执行 `node tools/install-plugin.cjs --status` 确认 `daemonAlive: true`。
  3. **更新或裸启后样式暂时回退**：若客户端刚完成在线自动更新且当次裸启无调试端口，接受守护进程弹出的温和重开恢复提示，或直接通过桌面/开始菜单快捷方式重启一次 Antigravity 即可恢复。

---

## 常见问题与 `Antigravity v2.33.0–v2.42.0` 兼容说明 (FAQ)

- **当前已验证兼容哪些 Antigravity 宿主版本？**
  支持 **`Antigravity v2.33.0–v2.42.0`**（`Chrome/152`）客户端版本；各版本 DOM / CSS / 接口已知变更与实测适配状态见 [**宿主版本兼容矩阵 (`docs/host-compat/matrix.md`)**](./host-compat/matrix.md)。
- **为什么卡巴斯基（Kaspersky）或其他杀毒软件会误报 `obsidian-prism-installer.exe`？**
  未商业 EV 签名的 C# 自解压安装包在拉起后台 Node/Antigravity 进程时，容易触发卡巴斯基等严格安全软件的启发式误报（可复现 SignPath Foundation `@v3.2` 签名流程已集成于 [`.github/workflows/release.yml`](../.github/workflows/release.yml)，正式开源代码签名计划于公开 CI 签名管道启用后生效，见 [`CODE_SIGNING_POLICY.md`](./CODE_SIGNING_POLICY.md)）。**遇到误报无需冒险加白 `.exe`**：直接采用上方 **方式二（免 `.exe` 纯 Node CLI 安装：`git clone` + `npm run install:plugin`）**，全仓 100% 开源 JS/ESM 可审计，零二进制可执行文件、零外部 npm 依赖、零隐藏 PowerShell/WMI 调用。
- **可以让 Antigravity 里面的 AI 助手直接帮我安装 Obsidian Prism 吗？**
  **请务必自行运行安装包或终端命令，不要让宿主内的 AI 代理替你安装或重启它自己！** 让宿主内的 AI 代理中途操作自身插件目录或结束/重启 Antigravity 宿主，极易造成会话突然断开、丢失 `--remote-debugging-port=0` 参数，或误运行临时 `npm run inject` 而未启动后台守护。
- **为什么客户端在线自动更新到 `v2.33.0+` 当次重启后界面暂时回到原生状态？**
  自 `Antigravity v2.33.0` 起，宿主将本地调试桥接改为显式按需启用（`--remote-debugging-port=0`），且客户端内置在线更新器（`quitAndInstall`）当次拉起进程时不携带命令行参数。Obsidian Prism 内置双层自动恢复机制：
  1. **日常启动零感生效**：安装器、插件脚本与后台守护会自动为桌面、开始菜单及任务栏固定栏的 `Antigravity` 快捷方式维护 `--remote-debugging-port=0` 参数（卸载插件时精准剥离还原）。
  2. **在线更新裸启一键恢复**：当守护进程检测到运行中的客户端未开启本地桥接端口时，会弹出**单次确认提示框**（同一客户端进程生命周期最多提示 1 次），确认后自动带 `--remote-debugging-port=0` 重新打开恢复全套界面；macOS 用户亦可执行 `open -a "/Applications/Antigravity.app" --args --remote-debugging-port=0`。
- **想法建议、壁纸展示或提交大功能 PR 该去哪里？**
  - **日常提问、早期想法、壁纸与样式展示**：欢迎前往 [**GitHub Discussions**](https://github.com/RMvdesi/obsidian-prism/discussions)；
  - **大功能或新按需通道**：动工前请先阅读 [**路线图与通道预约 (`docs/ROADMAP.md`)**](./ROADMAP.md) 并通过 Issue / RFC 领号对齐。

<details>
<summary><strong>命令行维护工具与仓库目录结构（点击展开）</strong></summary>

#### 常用开发与维护命令
```bash
npm run inject                 # 单次实时注入当前已打开的 Antigravity 窗口
npm run remove                 # 移除全部注入样式与组件，立即恢复宿主原生界面
npm run archive:conversations  # 检查本地对话库体积并离线安全归档历史子代理会话（支持无损还原）
npm run test:gates             # 运行 6 套自动化架构、安全、预算、11 语种与版本门禁
npm run version:check          # 校验静态版本锚点与 CHANGELOG 格式
npm test                       # 运行完整零依赖安全、性能与回归测试套件
npm run build:installer        # 编译 Windows 独立安装器 (.exe)
npm run build:macos            # 编译 macOS Universal 安装包 (.dmg)
```

#### 仓库核心目录结构
```text
obsidian-prism/
├── plugin.json                         # Antigravity 原生插件清单 (obsidian-prism@1.1.1)
├── LICENSE / NOTICE / CITATION.cff     # GPL-3.0 许可证、附加署名声明与仓库引用元数据
├── THIRD_PARTY_NOTICES.md              # 吸收整合的上游 MIT 项目完整版权与许可声明
├── assets/                             # 插件矢量图标与说明文档截图资源
├── docs/                               # README.zh-CN.md, ROADMAP.md, host-compat/matrix.md, CODE_SIGNING_POLICY.md, CONTRIBUTORS.md, adr/
├── .github/                            # ARCHITECTURE.md, CONTRIBUTING.md, AI_POLICY.md, SECURITY.md, 工作流与模板
├── cdp.js / inject.js / remove.js      # 零-eval LZSS 打包器、按需分块磁盘缓存与注入卸载协议
├── style.css                           # 四套深浅主题、Smoked Obsidian 切面与宿主表面样式表
├── i18n-locales.js / i18n-core.js      # 11 语种多语言词条模块（简中/繁中/英/日/韩/西/法/德/土/越/葡(巴)）
├── motion-engine.js / animated-icons.js# 4 档二阶阻尼弹簧动画与微动态图标模块
├── ripple-core.js / conv-aura.js       # 300Hz 分频 WebGL2 地平线着色器与三态 0fps 语义余晖
├── smooth-caret.js / dual-mascot-rig.js# 读写分离编辑器光标跟随与桌面像素双宠模块
├── usage-core.js / vial-core.js        # 用量统计/双窗口配额预测纯函数与 512K 浅水波胶囊
├── pulse-vial-bridge.js                # 上下文切片拆分与 5h/周配额浮窗桥接器
├── settings-panel.js                   # 历史外观设置模态框（Ch9，v1.0.9 起功能冻结由 Prism Dock 接管）
├── home-studio-panel.js                # 控制器 1：Studio 新建会话看板（概览/趋势/配额三视图）
├── home-ripple-host.js                 # 控制器 2：首页字符波纹矩阵宿主控制器
├── model-glyph-crystal.js              # 控制器 3：模型星标与 WebGL2 棱镜状态栏控制器
├── stream-choreography.js              # 控制器 4：CSS.highlights 五级水墨流式淡入与表格行级防抖控制器
├── prism-rim-canvas.js                 # 控制器 5：近场指针边框高光控制器
├── host-workbench-enhancer.js          # 控制器 6：扩展面板主题同步桥、代码折叠与导轨大纲控制器
├── ui-runtime.js                       # 前端微内核：配置热同步、DOM 观察器与生命周期编排
├── src/                                # 分层核心库 (L0–L3)：config / utils / cdp / compat / compiler / channels (30 条按需/延迟通道：Ch2–Ch30，29 条活跃 + 1 条暂缓预留 Ch29 nativeSkin) / dlc / security / runtime (含 mascotBond Ch10.5、visualAccents Ch22、hostPerf Ch26、codexFlow Ch27、sideStage Ch28、nativeSkin Ch29、themePack Ch30) / platform / daemon
├── sidecars/daemon/                    # 本地常驻守护服务 (设置/遥测/用量/Git/归档/思考/Omni/行内Diff/壁纸/项目分区/DLC)
├── vendor/                             # 按需通道模块实现：pulse-dashboard (v0.9.1)、effort-slider、thought-translator、inline-diff、wallpaper、omni-viewer、sidebar-studio、host-i18n、periodic-picker、clawd-mascot、prompt-suggester、project-partitions (Ch17)、side-panel-vtabs (Ch18)、custom-assets (Ch19)、prism-dock (Ch20)、prompt-enhancer (Ch23)、context-guard (Ch24)、composer-drafts (Ch25)、codex-flow (Ch27)、side-stage (Ch28) 与 native-skin (Ch29，暂缓源码)
│                                       # 说明：borealis（Ch30 内容）托管于官方独立仓库 RMvdesi/prism-borealis-console，通过签名 DLC 动态加载
└── installer/ & tools/                 # Windows (C#) / macOS (Swift) / Linux 原生插件安装器、WGC 场景桥接器与工具链
```
</details>

---

## 开源协议、二次开发规范与引用格式

### 1. 二次开发与分发协议 (`GPL-3.0-only` + `NOTICE`)
**Obsidian Prism**（`Copyright (C) 2026 RMvdesi`）采用 **[GNU General Public License v3.0 (`GPL-3.0-only`)](../LICENSE)** 开源发布，并附带基于 GPL-3.0 第 7 条的法定附加归属声明 **[`NOTICE`](../NOTICE)**。

- **元素周期表设计归属声明**：Channel 8 元素周期表模型选择器（含默认 2D 扁平模式与可选 3D 键盘模式）源于原作者另一设计稿仓库 **[`RMvdesi/prism-periodic-console`](https://github.com/RMvdesi/prism-periodic-console)**（`All Rights Reserved`），由原作者在本仓库独立集成实现并以 **`GPL-3.0-only`** 开源发布。

基于本项目进行修改、二次开发、移植或打包再分发时，须遵守以下三项要求：
1. **同源开源义务（Copyleft）**：任何包含或修改自本项目代码的衍生插件、主题包或安装程序，整体须同样以 **`GPL-3.0`** 免费开放完整对应源代码，禁止闭源打包、代码混淆锁死或商业闭源售卖。
2. **保留署名与致谢链（Attribution Required）**：须在衍生仓库根目录完整保留 [`LICENSE`](../LICENSE)、[`NOTICE`](../NOTICE) 与 [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md)，并在 README 或设置界面保留对原作者 `RMvdesi` 及原仓库 `RMvdesi/obsidian-prism` 的来源链接。
3. **标注修改记录与非官方背书（Mark Modifications）**：修改过的文件须注明修改日期与变更摘要；未经书面许可不得以未修改的 `Obsidian Prism` 官方原版名义发布衍生版本。

#### 下游二次开发 README 署名模板
```markdown
> Built upon [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) by [@RMvdesi](https://github.com/RMvdesi), licensed under [GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html). Upstream component notices are preserved in `NOTICE` and `THIRD_PARTY_NOTICES.md`.
```

#### 引用格式 (`CITATION.cff` / BibTeX)
```bibtex
@software{rmvdesi_obsidian_prism_2026,
  author       = {RMvdesi},
  title        = {{Obsidian Prism: Modular Optical UI, Workbench Enhancements, Omni File Viewer, Quota Telemetry & Thought Translator for Antigravity}},
  year         = {2026},
  version      = {1.1.1},
  license      = {GPL-3.0-only},
  url          = {https://github.com/RMvdesi/obsidian-prism}
}
```

---

### 2. 上游开源项目与致谢 (Upstream Credits)

本项目吸收适配的第三方组件原采用 **MIT License**（与 `GPL-3.0-only` 兼容），完整原始版权声明与许可全文保留于 [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md)：

1. **[0DNANCY/agy-claude-style](https://github.com/0DNANCY/agy-claude-style)** — `MIT License`, `Copyright (c) 2026 0DNANCY`（基础配色框架、弹簧动画底座、WebGL2 地平线/字符波纹矩阵、像素宠物底座与打包器雏形）。
2. **[ATtacK030130/antigrative-dashboard](https://github.com/ATtacK030130/antigrative-dashboard)** (`v0.9.1`) — `MIT License`, `Copyright (c) 2026 AG Pulse contributors`（吸收适配于 `vendor/pulse-dashboard/`，用于实时吞吐速率、Cache 命中率、5h/周双窗口模型配额预测、主/子代理消耗拆分与多实例进程血缘归属）。
3. **[LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider)** — `MIT License`, `Copyright (c) 2026 月上寒 (LLYSH-HANNARI)`（吸收适配于 `vendor/effort-slider/`，用于模型菜单推理等级滑块与智能共存让位）。
4. **[yiheng8023/antigravity-chinese](https://github.com/yiheng8023/antigravity-chinese)** (`v3.3.63`) — `MIT License`, `Copyright (c) 2026 Antigravity Chinese Localization Contributors`（参考其 `zh-CN` 词库与前端界面翻译匹配思路；本项目已在 `vendor/host-i18n/` 重构为不修改宿主安装包的按需加载本地化模块，并新增四层未知插件通用自动礼让、防死循环熔断与 `WeakMap` 100% 无损还原）。
5. **[Nwflower/dsh-claude-style](https://github.com/Nwflower/dsh-claude-style)** — Studio 极简排版、输入框边框结构与暖白浅色配色参考致谢。
6. **[Microqian2th/dsh-codex-effort-slider](https://github.com/Microqian2th/dsh-codex-effort-slider)** — 轨道刻度分档、迟滞吸附与阻尼运动曲线参考致谢。
7. **[mobius/dsh-performance-slider](https://github.com/mobius/dsh-performance-slider)** — 性能档位滑块交互与实时反馈设计参考致谢。
8. **[claudenoshujin/claude-web](https://github.com/claudenoshujin/claude-web)** (by `lulu`) — 桌面宠物堆叠交互设计参考致谢（本项目物理逻辑为净室独立实现）。
9. **[wp3171216237/dsh-TUI](https://github.com/wp3171216237/dsh-TUI)** — `MIT License`, `Copyright (c) 2026 chimney (@wp3171216237)`（**Deepy** DeepSeek 蓝鲸桌宠轮廓配色与喷水动画设计参考致谢，本项目以 `16×10` 零描边像素语法独立适配于 `dual-mascot-rig.js`）。

---

### 3. 社区贡献者 (Community Contributors)

衷心感谢所有通过 Pull Request、安全加固、性能剖析与一线缺陷定位推动 Obsidian Prism 持续演进的社区伙伴！项目累计已汇聚 **80+ 位代码贡献者**、**220+ 项吸收/合并 PR** 与 **75+ 位一线排障诊断伙伴** 的共同打磨。

- **完整社区贡献者荣誉名录与贡献详情**：请见 [**`docs/CONTRIBUTORS.md`**](./CONTRIBUTORS.md)（永久收录全部 PR 贡献者与核心 Issue 定位反馈者，并同步留档于 [`CHANGELOG.md`](../CHANGELOG.md)）。
- 日常交流、功能想法与壁纸展示欢迎前往 [**Discussions**](https://github.com/RMvdesi/obsidian-prism/discussions)；缺陷反馈与代码贡献欢迎通过 [Issues](https://github.com/RMvdesi/obsidian-prism/issues) 与 [Pull Requests](https://github.com/RMvdesi/obsidian-prism/pulls) 一起参与打磨！

---

### 4. 代码签名策略与发版验真 (Code Signing Policy)

- **代码签名计划与策略**：完整签名范围、公开 CI 签名流程与团队审签治理请见 [**`docs/CODE_SIGNING_POLICY.md`**](./CODE_SIGNING_POLICY.md)。Windows 官方发版产物（`obsidian-prism-wgc-bridge.exe`、`obsidian-prism-watcher.exe` 与 `obsidian-prism-installer.exe`）计划采用 [SignPath.io](https://signpath.io/) 提供的免费开源代码签名服务，并由 [SignPath Foundation](https://signpath.org/) 颁发证书；可复现 `@v3.2` 签名流水线已集成于 [`.github/workflows/release.yml`](../.github/workflows/release.yml)，**待公开仓库 CI 签名管道启用后于官方公开标签发版生效**（在签名管道正式启用前，未签名构建仍可能触发系统初次运行提示）。
- **开源协议、项目成员与安全政策**：本项目采用 **[`GPL-3.0-only`](../LICENSE)** 开源许可（附 [`NOTICE`](../NOTICE) 归属声明），全部源码公开可审计且零运行期外部 npm 依赖；项目维护者与社区贡献者名单见 [`docs/CONTRIBUTORS.md`](./docs/CONTRIBUTORS.md)，安全漏洞披露与证书撤销机制见 [`.github/SECURITY.md`](../.github/SECURITY.md)。
- **发版产物验真**：每次 GitHub Release 均附带由公开 CI 生成的 `SHA256SUMS.txt` 校验清单；用户可随时核对文件 SHA-256 哈希，并在签名管道启用后通过 PowerShell `Get-AuthenticodeSignature` 核验 Authenticode 数字签名。

---

### 5. 生态兼容与友情链接 (Ecosystem & Friends)

- **[Ad Astra Theme for Antigravity](https://github.com/Apollyonin/astra-theme-antigravity)**（作者 `@Apollyonin`）— 面向 Antigravity 的主题插件；双方已完成运行期深度共存与隔离适配，用户可安心共同安装或搭配使用。

---

### 6. 支持与赞助 (Support & Sponsorship)

**Obsidian Prism 与全部官方 DLC 扩展包永久 100% 免费开源（`GPL-3.0-only`），零付费专属功能或特权**。如果这个项目让你的日常使用更顺手，欢迎随缘请喝一杯咖啡，支持持续维护与宿主版本适配：

- **国内赞助渠道**：[**爱发电 (Afdian)**](https://afdian.com/a/RMvdesi) — `https://afdian.com/a/RMvdesi`
- **国际赞助渠道**：[**Ko-fi**](https://ko-fi.com/rmvdesi) — `https://ko-fi.com/rmvdesi`

---

## 免责声明与安全边界说明

1. **非官方归属与商标边界**：**Obsidian Prism** 是基于 `GPL-3.0-only` 协议发布的独立非官方社区开源项目，**与 Google LLC 及 Antigravity 官方团队无任何隶属、赞助或官方背书关系**；文档中出现的 `"Google"` 与 `"Antigravity"` 仅用于兼容性描述与说明。
2. **GPL-3.0 `"AS IS"` 无担保条款与宿主升级兼容风险**：本软件依据 [`GPL-3.0-only`](../LICENSE) 第 15–16 条按**「现状（`"AS IS"`）」**提供，不附带任何明示或默示担保。上游 Antigravity 宿主客户端升级（UI / DOM / CSS / 宿主通信接口变更）在适配完成前可能暂时影响或中断部分视觉增强与桥接体验，用户须自行评估并承担使用风险。
3. **账号合规安全与高危工具严格划界**：上游账号风控策略与服务条款会独立演进，用户须自行评估其所在组织规范与上游条款的合规性。**核心安全底线**：Obsidian Prism **严格定位于纯界面与工作台体验增强**——**零 `app.asar` 二进制篡改**、**零凭据/令牌窃取**、**零 API 代理/中转**、**零多号切换器**；`Ch13` 遥测在默认模式（`auto`）下读取宿主状态，缓存缺失或过期时可能通过前台宿主请求刷新配额。开启被动配额模式（`telemetryPassiveQuotaOnly`）可停止该额外刷新，也可以直接关闭遥测，`Ch5` 思考转译与 `Ch11` 提示词建议器保持按需开启（Opt-in）。
4. **数据备份与供应链/篡改分支验真**：安装或升级前请务必备份本地设置与工作区数据（可使用内置配置 `export` 导出与会话 `archive` 归档工具）。请**仅**从官方 [**`RMvdesi/obsidian-prism` Releases**](https://github.com/RMvdesi/obsidian-prism/releases) 下载二进制与安装归档，并核对公开 CI 生成的 `SHA256SUMS.txt` 校验摘要（以及签名管道启用后的代码签名，见 [`CODE_SIGNING_POLICY.md`](./CODE_SIGNING_POLICY.md)），防范非官方篡改分支或二次打包产物。
5. **用户自带 API Key、费用及自定义素材版权**：当用户自行配置外部 LLM 接口或密钥（如思考转译 `Ch5` 或提示词建议器 `Ch11` 的 BYOK 场景）时，密钥安全、账单费用、配额限制及数据隐私合规均由用户自行承担；用户自行导入的 `custom.css`、自定义字体、图片、视频或 Steam 创意工坊壁纸素材，其版权与许可合规亦由用户自行负责。
