# ADR-010: 11 语种扩展（`+vi` / `+pt-BR`）正式纳管门禁

- **状态 / Status**: Accepted（经维护者显式授权于 `v1.0.9` 基线合入 `vi` 与 `pt-BR`）
- **守护铁律**: [`.github/ARCHITECTURE.md`](../../.github/ARCHITECTURE.md) 铁律 ③ ④ ⑨ · **门禁**: [`i18n-and-version-sync.test.mjs`](../../test/gates/i18n-and-version-sync.test.mjs) / [`bundle-budget.test.mjs`](../../test/gates/bundle-budget.test.mjs) / [`repo-hygiene.test.mjs`](../../test/gates/repo-hygiene.test.mjs)

## 背景 / Context
在合入 PR #299（越南语 `vi`）与 PR #309（巴西葡萄牙语 `pt-BR`）及同步 Prompt Suite 全量词条后，全仓标准语种从 9 语种正式扩展至 **11 语种**（`zh-CN`、`zh-TW`、`en`、`ja`、`ko`、`es`、`fr`、`de`、`tr`、`vi`、`pt-BR`）。此前门禁夹具仅枚举前 9 语种，需将其纳入统一静态与编译门禁覆盖。

## 决策 / Decision
1. 正式批准将标准语种数组扩展为 **11 语种**，同步将 `WORKBENCH_I18N` 列数断言扩展为 11 列。
2. 正式将非 CJK 零汉字校验集合扩展至全部 **8 门非汉字语种**（`en`、`ko`、`es`、`fr`、`de`、`tr`、`vi`、`pt-BR`），并把 `hostI18n` / `swarmI18n` 预算校验扩展覆盖 `vi` 与 `pt-BR`。
3. 明确重申：**严禁放宽 `CH1_HARD_LIMIT`（`< 450,000 B`）、[`channel-specs.cjs`](../../src/channels/channel-specs.cjs) 任何分通道 `budgetBytes`、`LEGACY_SIZE_RATCHET` 单文件棘轮以及非 CJK 零汉字与零 `yue` 独立词典门禁**；所有新增词典与 Ch20 按需语种切片必须自洽压在既有预算内。

## 为什么绝不能改回去 / Why Never Revert
若不将 `vi` 与 `pt-BR` 纳入门禁强检，后续功能迭代极易造成新语种缺键、汉字泄漏或打包超限逃逸 CI 检查。
