# ADOS 实施计划与代码地图

[English](IMPLEMENTATION_PLAN.en.md) · [总体架构](ARCHITECTURE.md) · [当前状态](STATUS.md) · [阶段 1 合同](contracts/GOVERNED_PROPOSALS_PHASE1.md)

**更新于 2026-12-13。** 对应 Architecture v0.4，运行实现基线 `ac6e62f56fa6323a6ef66aa11d722118167ed80c`。阶段 1、3 已通过 Owner 验收并分别经 [PR #4](https://github.com/ian-721/ados/pull/4) 与 [PR #7](https://github.com/ian-721/ados/pull/7) 合并。阶段 2 已经 [PR #6](https://github.com/ian-721/ados/pull/6) 合并，原 DeepSeek 候选仍待单独验收。第 6.1 节说明下一项交付，实施需另行批准执行合同。

本页说明实现顺序和代码分工。[架构 v0.4](ARCHITECTURE.md) 描述完整系统设计；[Governed Proposals v0.2](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md) 描述保留的模板接口；[阶段 2 合同](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md)与实施报告分别记录 v0.3 的约定和实际结果。原规划审读基线为 `8da284ab9a4f3a47035b669a2059e8defc222b6b`，对应的 v0.1 设计和实施记录继续保留在原文档中。

## 1. 阶段 1 已交付什么

一项任务现在可以分别表达能力、计划、许可和交付要求。例如，许可允许 A、B，用户只要求 A，计划只执行 A；A 完成并通过检查后即可形成候选。若用户仍要求 A、B，但禁止新增 B 拟合，B 会继续显示为缺件。

内置模板通过统一提案入口驱动实际 worker。提案先保存来源，准入时重新解析，再进入原有授权、额度、执行和验证链。这个入口为真实模型接入提供了基础，同时保持模板来源清楚可见。

同一控制台提供创建、批准、变化预览、暂停、恢复、结果查看和接受。阶段 1 的验证、修复及真实 Owner 体验见[实施报告](../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md)。

## 2. 交付顺序

| 阶段 | 可见结果 | 状态与依赖 | 实现范围 |
| --- | --- | --- | --- |
| **1：独立要求与统一提案** | 要求、许可、计划和来源分别显示；模板提案驱动真实执行；权限与交付变更按各自含义生效。 | 已完成、验收并合并。 | 两个固定本地 profile、有限操作集合、现有控制台和事件存储。 |
| **2：真实数据与模型提案** | 用户指定真实数据；模型提出行动；ADOS 执行并独立核验；实际结果反馈给模型，形成可审阅成果。 | 已实现并经 PR #6 合并；原 DeepSeek live 与修复证据已记录。Owner 体验与成果接受待完成。 | 一个 CSV 线性校准任务、通用模型接口、受控 API 调用、现有 CLI。 |
| **3：已有 Harness 接入** | 原生 Codex 保留自己的循环，通过 ADOS 提出并完成现有有限 CSV 操作，再读取验证结果。 | 已于 2026 年 12 月 13 日完成真实 Codex 体验、Owner 接受并经 PR #7 合并。 | Owner CLI 内临时 loopback Streamable HTTP MCP、三个工具、v0.4 来源与结果回执；继续使用一个协调器和账本。 |
| **下一项：任务状态与结果回读一致性** | 人与 Agent 回到同一任务后，准确理解成果、缺口和当前待决事项。 | Architecture v0.4 建议，实施待单独批准。 | 现有 v4 视图、读取、检查及 Agent 端口。 |

预测辅助和经验采用从实际使用中积累：先定位问题并验证改进，再将可复用部分纳入共享规则或能力。

## 3. 当前代码分工

以下路径相对 `prototype/ados-local/`。

| 模块 | 当前职责 | 下一步的衔接 |
| --- | --- | --- |
| [`src/compiler/validator.ts`](../prototype/ados-local/src/compiler/validator.ts) 及 compiler 底层函数 | 校验来源文本、选择和摘要；部分流程依赖旧 benchmark 的 `case_id`、`CaseExpectation` 与敏感输出规则。 | 保留已有校验资产；有限 CSV 任务使用下列专用准备入口。 |
| [`src/compiler/calibration-task.ts`](../prototype/ados-local/src/compiler/calibration-task.ts) 与 [`calibration-task-v4.ts`](../prototype/ados-local/src/compiler/calibration-task-v4.ts) | 分别准备 v3 模型委托和 v4 外部 Harness 委托；复用输入快照与固定能力，分别绑定合同和实现。 | v4 不创建模型策略或第二轮解释要求。 |
| [`src/application/governed-task.ts`](../prototype/ados-local/src/application/governed-task.ts)、[`owner-context.ts`](../prototype/ados-local/src/application/owner-context.ts) 与 [`model-configuration.ts`](../prototype/ados-local/src/application/model-configuration.ts) | 提供进程内任务入口、任务查询、分版本 Owner 决定与有限 AgentTaskPort。 | 三个 Agent 方法仅能读任务、提交固定操作和读结果；Owner 控制留在当前可信宿主。 |
| [`src/cognition/provider.ts`](../prototype/ados-local/src/cognition/provider.ts)、[`transport.ts`](../prototype/ados-local/src/cognition/transport.ts)、[`context.ts`](../prototype/ados-local/src/cognition/context.ts)、[`turn-wire.ts`](../prototype/ados-local/src/cognition/turn-wire.ts) 与 [`providers/deepseek.ts`](../prototype/ados-local/src/cognition/providers/deepseek.ts) | 通用模型接口、限定披露、两轮协议、真实发送及响应证据。 | 保留 v3 自有模型循环；原生 Codex 接入由 Codex 管理模型循环。 |
| [`src/authority/governance.ts`](../prototype/ados-local/src/authority/governance.ts) | 解析 `governance-action/v0.1`，检查主体、委托、精确 scope、有效期、额度、控制和 UNKNOWN。 | 继续作为业务准入核心；模型与 CSV 细节留在调用侧。 |
| [`src/governance/v2-types.ts`](../prototype/ados-local/src/governance/v2-types.ts)、[`v2-wire.ts`](../prototype/ados-local/src/governance/v2-wire.ts)、[`v2-reducer.ts`](../prototype/ados-local/src/governance/v2-reducer.ts)、[`v2-coverage.ts`](../prototype/ados-local/src/governance/v2-coverage.ts) | 独立 requirements、plan、proposal/source、控制决定和成果覆盖。 | 为新语义增加明确版本；旧记录按其原版本解释。 |
| [`src/governance/v3-types.ts`](../prototype/ados-local/src/governance/v3-types.ts)、[`v3-wire.ts`](../prototype/ados-local/src/governance/v3-wire.ts)、[`v3-reducer.ts`](../prototype/ados-local/src/governance/v3-reducer.ts) 与 [`v3-coverage.ts`](../prototype/ados-local/src/governance/v3-coverage.ts) | 模型策略、调用事实、真实响应来源及需要第二轮解释的校准候选。 | 保留 v3 模型来源与第二轮解释语义；外部来源由下列 v4 表达。 |
| [`src/governance/v4-types.ts`](../prototype/ados-local/src/governance/v4-types.ts)、[`v4-wire.ts`](../prototype/ados-local/src/governance/v4-wire.ts)、[`v4-reducer.ts`](../prototype/ados-local/src/governance/v4-reducer.ts) 与 [`v4-coverage.ts`](../prototype/ados-local/src/governance/v4-coverage.ts) | 外部来源、严格参数、原生 invocation 与 operation 防重、stored work 显式恢复、五份产物及确定性结果回执。 | 复用共享 effect 生命周期；不伪造模型调用记录。 |
| [`src/governance/storage-types.ts`](../prototype/ados-local/src/governance/storage-types.ts)、[`storage-reducer.ts`](../prototype/ados-local/src/governance/storage-reducer.ts) 与 [`version-dispatcher.ts`](../prototype/ados-local/src/governance/version-dispatcher.ts) | v1 记录、共享效果结构及版本分派。 | 复用共同逻辑，显式识别支持的版本。 |
| [`src/storage/event-store.ts`](../prototype/ados-local/src/storage/event-store.ts) | SQLite 事务、额度预留、去重、lease/fencing、v1/v2/v3/v4 事件、各版本来源、投影和回读；没有新增 SQL 表。 | 外部来源与业务效果仍写入同一任务账本。 |
| [`src/coordinator/governance.ts`](../prototype/ados-local/src/coordinator/governance.ts) | 模板和 v3 模型循环、v4 有跟踪的快速准入确认、最后派发检查、同一 worker 观察、取消、显式恢复和候选组装。 | 复用派发、验证和控制；外部 Harness 的循环留在原宿主。 |
| [`src/profiles/governance-operations-v2.ts`](../prototype/ados-local/src/profiles/governance-operations-v2.ts) 与 [`src/proposals/builtin-v2.ts`](../prototype/ados-local/src/proposals/builtin-v2.ts) | 将固定 profile 映射为能力、要求、计划和模板提案。 | 保留 v2 模板入口和原有含义。 |
| [`src/profiles/governance-profiles.ts`](../prototype/ados-local/src/profiles/governance-profiles.ts)、[`governance-worker.ts`](../prototype/ados-local/src/profiles/governance-worker.ts) 与 [`src/verifiers/governance-profiles.ts`](../prototype/ados-local/src/verifiers/governance-profiles.ts) | 固定 A/B 拟合、固定软件修复及独立检查。 | 保留旧执行模块和任务证据。 |
| [`src/profiles/calibration/index.ts`](../prototype/ados-local/src/profiles/calibration/index.ts)、[`input.ts`](../prototype/ados-local/src/profiles/calibration/input.ts)、[`worker.ts`](../prototype/ados-local/src/profiles/calibration/worker.ts) 与 [`src/verifiers/calibration.ts`](../prototype/ados-local/src/verifiers/calibration.ts) | 有限 CSV 快照、固定 OLS worker、五类科学产物和独立 QR 核验。 | 现有外部接入复用同一 profile、worker 和 verifier。 |
| [`src/governance/console.ts`](../prototype/ados-local/src/governance/console.ts)、[`console-v3.ts`](../prototype/ados-local/src/governance/console-v3.ts)、[`v3-view.ts`](../prototype/ados-local/src/governance/v3-view.ts) 与 [`src/evidence/governance-v3-report.ts`](../prototype/ados-local/src/evidence/governance-v3-report.ts) | 本地 Owner 交互、菜单 6 校准、模型证据和只读成果页；保留 v1/v2 视图。 | v3 第二轮解释要求不变。 |
| [`src/adapters/mcp/server.ts`](../prototype/ados-local/src/adapters/mcp/server.ts) 与 [`connection.ts`](../prototype/ados-local/src/adapters/mcp/connection.ts) | 官方无状态 SDK、限流量/并发的 loopback HTTP、任务 bearer、临时 Codex 项目配置与关闭清理。 | 不接触账本、Owner 能力或 worker；不修改全局 Codex 配置。 |
| [`src/governance/console-v4.ts`](../prototype/ados-local/src/governance/console-v4.ts)、[`v4-view.ts`](../prototype/ados-local/src/governance/v4-view.ts) 与 [`src/evidence/governance-v4-report.ts`](../prototype/ados-local/src/evidence/governance-v4-report.ts) | 菜单 7、公开 Norris 审批卡、连接命令、可响应控制、原生来源、真实产物链接与当前候选接受。 | 重开先只读；模型身份、用量与费用保持未观测。 |
| [`formal/authority/Governance.lean`](../prototype/ados-local/formal/authority/Governance.lean) 与 parity 测试 | 对形式模型证明性质，并对比 TypeScript 与 Lean 的有限案例。 | 保留现有检查；新增运行语义先由对应回归覆盖。 |

### 3.1 记录版本

v1 的 `RESTRICT` 同时收缩范围并改变交付要求。v2 将权限、要求与计划分开，因此使用独立对象和 `governance.v2.*` 事件。v3 用 `governance.v3.*` 事件记录模型发送、响应来源和校准候选；正常完成需要经过验证的科学产物及第二轮解释。v4 用 `governance.v4.*` 保存外部工具来源，并将五份科学产物、原 source/action/effect 与确定性结果回执绑定到候选；不需要 ADOS 模型调用记录或第二轮解释。业务动作继续使用 `governance-action/v0.1`。

版本分派按记录版本重放，未知版本被拒绝。既有委托保留原语义。架构 v0.4 是文档版本，与这些运行协议分别维护。

### 3.2 存储与回退

[`0007_governance_v1.sql`](../prototype/ados-local/migrations/0007_governance_v1.sql) 提供事件、`state_json`、`effect_json` 和 lease。v2、v3 与 v4 复用了这些物理表。`store_kind = governance-v1` 与 `schema_version = governance-store/v0.1` 标记物理存储格式，记录内的版本决定业务语义。

旧程序遇到不支持的事件会拒绝打开。回退需要兼容的备份和原固定构建，同时保留新事件账本中的执行事实。

### 3.3 实现绑定

任务绑定记录已编译执行模块、Node 二进制、锁文件、合同和基线身份。v2 还绑定提案解析、覆盖判断、协调器、存储和视图等可信模块；v3 的 `phase2Binding()` 包含整个编译后 `src` JavaScript 树。v4 的 `phase3Binding()` 绑定已采用的双语合同字节、整个编译后 `src`（包括应用与 MCP adapter）、锁文件与 Node 二进制。准入、执行和接受时按相应路径重新核对。

共享模块变化或新增编译文件后，旧任务可能需要原固定构建才能继续。旧事件、接受记录和 stored binding 保持原值；新任务采用新的实现绑定。阶段 2 使用独立工作树和运行目录，原 live 构建与旧工作区均保留。

## 4. 保留的 v0.2 模板提案路径

```mermaid
flowchart TD
  Intake["控制台：要求、许可、计划"] --> Seed["v0.2 委托"]
  Seed --> Source["模板生成并保存提案"]
  Source --> Normalize["重新解析来源，展开精确动作"]
  Normalize --> Admission["事务准入"]
  Admission -->|允许| Worker["实际 worker 与观察"]
  Admission -->|拒绝或待决定| View["任务视图"]
  Worker --> Verify["独立检查与要求覆盖"]
  Verify --> Candidate["当前候选与 Owner 接受"]
  Verify -->|缺件或未知| View
```

提案入口接收持久化来源 ID，重新解析其原始 payload。可信 profile 决定主体、输入、方法和完整参数，来源记录与准入效果在账本中关联。计划是有限 operation 引用的有序列表；v0.2 来源为 `builtin_template` 或测试专用 `synthetic_test`。v0.3 的真实模型路径见下一节。

### 4.1 三个已实现的场景

| 用户决定 | 行为 |
| --- | --- |
| 许可 A、B；要求 A；计划 A | A 完成并验证后形成候选；B 不执行，也不算缺件。 |
| 要求 A、B；禁止新增 B 拟合；尚无有效 B 成果 | 拒绝新 B 动作，保留 B 的交付要求并显示缺件。 |
| 同时取消 B 要求并禁止新增 B 拟合 | 一个决定在同一事务中修改要求与许可；历史和在途处置义务保留。 |

固定 A/B profile 共用整个 `measurements.csv`，parser 读取并校验全部十行。“禁止新增 B 拟合”约束的是操作，当前没有按组隔离读取或按行复用输入的机制。

## 5. 阶段 2：真实 CSV 与 DeepSeek

首个任务是**二维测量数据的线性校准与诊断**。用户指定 CSV 和分析要求，原数据保持只读，输出进入新的受管目录。首份输入采用公开 NIST Norris 校准数据；同一 profile 接受符合约定的其他 CSV。

已实现的交付包括：

- 确定性的任务准备、输入快照和范围展示；
- 提供方中立的编码/解码接口，首份真实适配使用已有 DeepSeek API；
- 模型使用许可、披露白名单、发送记录、调用上限和等待期间的控制；
- 模型提案经过同一业务准入链，执行实际 OLS 并生成残差与图表；
- 独立数值检查，以及基于已验证结果生成的第二轮模型解释；
- 通过现有 CLI 和只读成果页完成查看与接受。

CSV 格式、数值有效域、方法、产物、误差容限、准确基线和调用限制由[阶段 2 执行合同](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md)固定。[实施报告](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md)记录原 live 的两次真实 DeepSeek 请求、一次 worker，以及后续统计量、来源恢复和大偏置输入修复。原 live 的控制身份为 `SYNTHETIC_CONTROL`；真实模型证据与自动测试控制分别记录，未替 Owner 接受成果。

模型只接收获准的任务上下文并提出有限操作。可信宿主负责凭据、请求发送、动作展开与实际派发。暂停、取消、过时上下文和未知调用结果沿同一任务控制处理。

Owner 可从 `npm run governance` 的菜单 6 体验正式任务；查看已有成果不调用模型，新任务批准后才发送请求。Owner 体验与成果接受仍待完成。第二家真实验证留待后续，通用接口通过明确的协议边界和离线契约检查维护。数据分析可以得到较差拟合或适用性限制；交付质量取决于计算与解释是否忠实反映数据。

## 6. 阶段 3：已验收的原生 Codex 接入

本地实现使用三个有限工具：`ados_get_task` 读取任务，`ados_submit_proposal` 提交固定 operation 引用，`ados_read_result` 回读独立核验结果。Codex 保留模型循环、上下文与会话；ADOS 维护委托、准入、效果、验证和 Owner 决定。2026 年 12 月 13 日，原生 Codex 读取获准任务、纠正被拒绝的操作引用、取得验证结果并返回原对话。Owner 查看真实产物后接受了单效果候选。离线 SDK 回归与真实体验分别记录在[阶段 3 实施报告](../prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)。

临时 Streamable HTTP MCP 位于同一 Owner CLI 进程，只监听 `127.0.0.1` 的临时端口。ADOS MCP adapter 采用官方无状态 handler，并实施 bearer、Host/port、无 Origin、64 KiB 请求/返回、八个活跃请求和一个提案准入限制。关闭先停止准入并作废凭据，再结束 HTTP 交换、清理未改动的临时配置，最后完成既有 worker 观察和 lease 清理。

v0.4 保存已解码原参数及实际 metadata，缺失原生身份保持 null；原生 invocation 防重与 operation 效果防重分别生效。流程中断后，恢复遗留的待准入 source 或未派发 intent 需要 Owner 显式选择继续。协调器仍在跟踪的首次派发无需重复确认。来源、五份科学产物、独立验证和确定性结果回执属于同一候选；Codex 文本既不是必交科学产物，也不继承 verifier PASS。

`npm run governance` 菜单 7 使用新的 `.ados-local/governance-phase3` 目录。批准后显示 `codex -C` 命令，只开放接口，不生成提案或启动 worker。Owner 在另一终端启动原生 Codex，处理其原生 trust 与工具提示，返回 ADOS 查看实际成果并明确接受或拒绝；旧工作区、历史证据及 stored pins 保留。

### 6.1 下一项交付：任务状态与结果回读一致性

**目标。** 当人或 Agent 返回一项已存在的委托，能够正确知道工作到了哪里、成果是否可用、当前允许做什么，以及是否还需要作出决定。通过现有终端、成果页和 Agent 端口检查同一项 v4 委托，不新增交互入口或任务协议。

阶段 3 验收后的成果页显示 `ACCEPTED`，末尾却仍提示接受或拒绝。源码检查另发现三个待隔离复现的条件路径：UNKNOWN 可能被视图称为正在运行，OPEN 但已到期的任务可能仍收到提交建议，已有候选的结果读取、重开后的常规复核及接受前重检可能重建缺失的 `verification.json`。本项交付针对这些问题，保留阶段 3 的原验收。

| 现有落点 | 拟议改进 |
| --- | --- |
| `src/governance/v4-view.ts`、`v4-coverage.ts`、`src/coordinator/governance.ts` 的读取路径 | 复用状态、覆盖和可用操作条件。给定相同记录、评价时间、证据范围和原协调器实际跟踪信息，共同事实一致；当前准入与接受仍由原权威重检。区分额度预约、已记录派发、确认启动、成功与 UNKNOWN；已预约且仍受协调器跟踪的工作，不误报为待 Owner 显式继续。跟踪信息缺失时不推断正在推进。 |
| `src/evidence/governance-v4-report.ts`、`src/governance/console-v4.ts` 及现有应用／MCP 返回 | 根据事实生成状态、成果、缺件和待决提示；已接受不重复催签，过期、暂停或 UNKNOWN 不建议新提交。历史页带时点，技术记录按需展开。角色可见范围不增加。 |
| `src/verifiers/calibration.ts` 与 coordinator 的调用点 | 分离检查计算和证据保存，按操作目的核对所有受影响的共享调用点。已有候选的结果查看、重开时的常规复核及接受前回读不修复缺失或不一致的历史检查证据；报告缺口并阻止当前接受，保留历史接受。首次正式验证及明确获准的恢复写入保留原职责；不能因持有 writer lease 而补写原历史记录。既有版本的正式验证、恢复和 pins 保持原有约束。 |

只在需要的现有模块中修改，优先移除重复判断。现有字段、枚举、事件格式、摘要构成、业务授权和接受权限继续使用；允许更正外层状态映射和提示。保留旧任务、原构建、stored pins、证据和历史决定；新构建验证使用新委托。若必须扩大协议、修改历史记录、增加服务或改变身份边界，先停在方案阶段。

### 6.2 验收与最小回归

| 情形 | 必须能够实际观察到的行为 |
| --- | --- |
| 正常合法任务、错误提案后纠正 | 合法路径仍能执行、独立检查并形成候选。拒绝错误提案不消耗额外 effect；旧准入与显式恢复规则保持。 |
| 候选待审、已接受及历史回看 | 人清楚看到实际产物、检查范围、欠交和待决事项。已接受版本不再被要求签收；旧快照不声称代表当前状态。 |
| 只有预约／派发记录，或 UNKNOWN | 显示实际已知阶段和原额度占用或已扣状态；没有启动证据不声称正在运行。区分协调器正在跟踪的已预约动作与中断后待显式继续的同类持久状态，前者不催促 Owner 继续。UNKNOWN 不自动释放或重复扣减额度，不建议盲等、换键或再提交。保留原效果与恢复约束。 |
| 暂停、到期、待显式继续 | 读取不恢复执行、不建议越过当前条件的提交；原有合法控制和明确继续路径仍可使用。 |
| 已有候选，检查记录缺失或证据变化 | 用新建的隔离委托，在原合法连接仍有效时执行真实 SDK 结果回读；不修复文件，不新增业务事件、尝试或额度消耗，按现有 `RESULT_READBACK_FAILED` 返回缺口。用独立场景分别验证重开时的常规复核和接受前回读。接受场景从仍待审的候选直接进入真实接受流程，避免重开复核先清除候选。两条路径均不得补写或覆盖历史检查文件。证据缺失或不一致时必须阻止本次接受，保留原执行和历史接受记录。允许按原规则记录真实复核观察，不得新增执行或修复。外层 rejected 不解释为 Owner 拒绝。另验证首次正式检查及明确获准恢复的合法保存路径仍正常。 |
| 角色与信息范围 | 相同记录、时点、证据范围和实际跟踪信息在终端、成果页及实际 SDK 返回中相容；受限角色不能因看不到原始证据而把部分可见成果当成完整交付，也不新增材料披露。已接受的旧任务只检查历史回看及原有权限边界，不假定允许重新打开 MCP 连接。 |

先复现实际缺陷，再修改对应责任处，运行直接回归和受影响的兼容检查；具体验证入口、代码边界、环境及停止条件由下一份执行合同固定。保存可查看的实际成果页、终端输出和 SDK 返回供 Owner 验收。对历史已接受记录只在隔离副本上验证回看，不重开原连接，不改写原记录；对待审候选及需要实际操作的反例，使用新建隔离委托。涉及 SDK 回读时，使用该委托仍有效的原授权连接。检查回读前后证据文件、接受记录、效果、尝试和额度；将正常重开、合法恢复和接受决定所需的记录更新与纯读取分开验证。不重跑阶段 3 已验收的原生模型会话，不额外调用付费模型，不把这一项交付扩大为用户研究。

### 6.3 后续方向

完成上述交付后，从真实使用中选取一个有价值的日常委托，比较简化接入与继续扩展内核的价值。阶段 3 已观察到的连接命令搬运、原生工具重复确认、长操作引用传递是明确的设计输入。先区分各权限提示的实际责任，尝试复用原生能力和可信参数绑定；涉及持久连接、新身份通道或协议变化时单独决策。随后再根据实际使用决定预测介入时机、局部成果复用与 Governed Experience 的实施范围。当前仅保留方向，不预订下一阶段功能。

## 7. 验证与交付

阶段 1 的直接回归覆盖独立要求与许可、联合变更原子性、计划不增权、来源绑定、重复准入、UNKNOWN 恢复、版本重放、候选时效、旧 pins 和实际成果回读。[阶段 1 合同](contracts/GOVERNED_PROPOSALS_PHASE1.md)保留完整清单。

共享治理代码的修改沿用 `prototype/ados-local/package.json` 中的验证入口：

```bash
npm run verify:governance
```

结果记录实际提交、环境、命令、退出码和产物。文档修改核对文字、链接和变更范围；运行结果沿用其原始执行记录。

产品交付包含可读控制台或成果页、实际输出与缺件说明，以及绑定当前候选的接受入口。自动演练标记测试控制身份，真实 Owner 体验单独记录。

阶段 2 的运行结论以其实施报告为准。[阶段 3 合同](../prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.md)已固定接入、认证、来源、回执、恢复与体验验收；[唯一实施报告](../prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)记录本次代码、实际离线执行、终端与产物检查，以及已完成的真实 Codex 体验与 Owner 接受；旧任务 pins 和历史语义继续保留。

## 8. 文档分工

| 文档 | 维护内容 |
| --- | --- |
| README | 产品介绍、使用入口与成熟度。 |
| 总体架构 | 职责、共同对象和协作关系。 |
| 本页 | 实施顺序与代码地图。 |
| 各阶段执行合同 | 一次实施采用的基线、输入、权限和验收条件。 |
| 各阶段实施报告 | 实际修改、验证、证据和 Owner 验收。 |
| 历史架构与冻结协议 | 对应版本的原有语义。 |

当前说明随交付更新；历史报告和已运行任务的绑定保留其原始身份。
