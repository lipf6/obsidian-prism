# ADR-012: 修正架构适应度门禁 `Law 6a` 的 `assertCssHygiene` 入参

- **状态 / Status**: Accepted（经联合维护者明确授权修正门禁自身入参 bug）
- **守护铁律**: [`.github/ARCHITECTURE.md`](../../.github/ARCHITECTURE.md) 铁律 ⑥ · **门禁**: [`architecture-fitness.test.mjs`](../../test/gates/architecture-fitness.test.mjs)

## 背景 / Context
[`architecture-fitness.test.mjs`](../../test/gates/architecture-fitness.test.mjs) 中的 `Law 6a` 原先以文件路径字符串 `assertCssHygiene(cssPath)` 调用 [`assertCssHygiene(cssText, label)`](../../test/helpers/mini-dom.mjs)，导致辅助函数实际只校验了路径文本而非 `style.css` 源码正文。

## 决策 / Decision
1. 按 [PR #472](https://github.com/RMvdesi/obsidian-prism/pull/472) 与人类维护者授权，将 `Law 6a` 改为先读取 `const cssText = fs.readFileSync(cssPath, 'utf8');`，再传入 `assertCssHygiene(cssText, 'style.css')`。
2. `style.css` 本身保持 100% ASCII、0 `:has(`、花括号平衡与自定义变量约束不变；不得以修改门禁阈值的方式放水。

## 为什么绝不能改回去 / Why Never Revert
若回退为传 `cssPath` 字符串，将重新丧失对 `style.css` 正文反腐化卫生线的实际静态校验能力。
