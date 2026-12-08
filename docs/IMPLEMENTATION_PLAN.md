# ADOS 实施计划与代码地图

[English](IMPLEMENTATION_PLAN.en.md) · [总体架构](ARCHITECTURE.md) · [当前状态](STATUS.md) · [阶段 1 合同](contracts/GOVERNED_PROPOSALS_PHASE1.md)

**更新于 2026-12-08。** 阶段 2 已实现，并经 [PR #6](https://github.com/ian-721/ados/pull/6) 合并至 `main`；合并基线为 `eabc24ee71a889b0d86187cf83dfc439ca737f95`。真实 CSV、DeepSeek 闭环及修复后的验证见[阶段 2 实施报告](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md)，Owner 实际体验与成果接受仍待完成。阶段 1 保留已验收、已合并状态。阶段 3 已完成本地 v0.4 实现与直接离线回归；准确验证范围见[唯一实施报告](../prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)。真实 Codex 对话、Owner 体验和接受待 Owner 启动。

本页说明实现顺序和代码分工。[架构 v0.3](ARCHITECTURE.md) 描述完整系统设计；[Governed Proposals v0.2](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md) 描述保留的模板接口；[阶段 2 合同](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md)与实施报告分别记录 v0.3 的约定和实际结果。原规划审读基线为 `8da284ab9a4f3a47035b669a2059e8defc222b6b`，对应的 v0.1 设计和实施记录继续保留在原文档中。

## 1. 阶段 1 已交付什么

一项任务现在可以分别表达能力、计划、许可和交付要求。例如，许可允许 A、B，用户只要求 A，计划只执行 A；A 完成并通过检查后即可形成候选。若用户仍要求 A、B，但禁止新增 B 拟合，B 会继续显示为缺件。

内置模板通过统一提案入口驱动实际 worker。提案先保存来源，准入时重新解析，再进入原有授权、额度、执行和验证链。这个入口为真实模型接入提供了基础，同时保持模板来源清楚可见。

同一控制台提供创建、批准、变化预览、暂停、恢复、结果查看和接受。阶段 1 的验证、修复及真实 Owner 体验见[实施报告](../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md)。

## 2. 交付顺序

| 阶段 | 可见结果 | 状态与依赖 | 实现范围 |
| --- | --- | --- | --- |
| **1：独立要求与统一提案** | 要求、许可、计划和来源分别显示；模板提案驱动真实执行；权限与交付变更按各自含义生效。 | 已完成、验收并合并。 | 两个固定本地 profile、有限操作集合、现有控制台和事件存储。 |
| **2：真实数据与模型提案** | 用户指定真实数据；模型提出行动；ADOS 执行并独立核验；实际结果反馈给模型，形成可审阅成果。 | 已实现并经 PR #6 合并；原 DeepSeek live 与修复证据已记录。Owner 体验与成果接受待完成。 | 一个 CSV 线性校准任务、通用模型接口、受控 API 调用、现有 CLI。 |
| **3：已有 Harness 接入** | 原生 Codex 保留自己的循环，通过 ADOS 提出并完成现有有限 CSV 操作，再读取验证结果。 | 本地实现及直接离线回归已完成；原生 Codex 体验与 Owner 接受待完成。 | Owner CLI 内临时 loopback Streamable HTTP MCP、三个工具、v0.4 来源与结果回执；继续使用一个协调器和账本。 |

预测辅助和经验采用从实际使用中积累：先定位问题并验证改进，再将可复用部分纳入共享规则或能力。

## 3. 当前代码分工

以下路径相对 `prototype/ados-local/`。

| 模块 | 当前职责 | 下一步的衔接 |
| --- | --- | --- |
| [`src/compiler/validator.ts`](../prototype/ados-local/src/compiler/validator.ts) 及 compiler 底层函数 | 校验来源文本、选择和摘要；部分流程依赖旧 benchmark 的 `case_id`、`CaseExpectation` 与敏感输出规则。 | 保留已有校验资产；有限 CSV 任务使用下列专用准备入口。 |
| [`src/compiler/calibration-task.ts`](../prototype/ados-local/src/compiler/calibration-task.ts) 与 [`calibration-task-v4.ts`](../prototype/ados-local/src/compiler/calibration-task-v4.ts) | 分别准备 v3 模型委托和 v4 外部 Harness 委托；复用输入快照与固定能力，分别绑定合同和实现。 | v4 不创建模型策略或第二轮解释要求。 |
| [`src/application/governed-task.ts`](../prototype/ados-local/src/application/governed-task.ts)、[`owner-context.ts`](../prototype/ados-local/src/application/owner-context.ts) 与 [`model-configuration.ts`](../prototype/ados-local/src/application/model-configuration.ts) | 提供进程内任务入口、只读查询、分版本 Owner 决定与有限 AgentTaskPort。 | 三个 Agent 方法仅能读任务、提交固定操作和读结果；Owner 控制留在当前可信宿主。 |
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
| [`src/profiles/calibration/index.ts`](../prototype/ados-local/src/profiles/calibration/index.ts)、[`input.ts`](../prototype/ados-local/src/profiles/calibration/input.ts)、[`worker.ts`](../prototype/ados-local/src/profiles/calibration/worker.ts) 与 [`src/verifiers/calibration.ts`](../prototype/ados-local/src/verifiers/calibration.ts) | 有限 CSV 快照、固定 OLS worker、五类科学产物和独立 QR 核验。 | 首个外部接入复用同一 profile、worker 和 verifier。 |
| [`src/governance/console.ts`](../prototype/ados-local/src/governance/console.ts)、[`console-v3.ts`](../prototype/ados-local/src/governance/console-v3.ts)、[`v3-view.ts`](../prototype/ados-local/src/governance/v3-view.ts) 与 [`src/evidence/governance-v3-report.ts`](../prototype/ados-local/src/evidence/governance-v3-report.ts) | 本地 Owner 交互、菜单 6 校准、模型证据和只读成果页；保留 v1/v2 视图。 | v3 第二轮解释要求不变。 |
| [`src/adapters/mcp/server.ts`](../prototype/ados-local/src/adapters/mcp/server.ts) 与 [`connection.ts`](../prototype/ados-local/src/adapters/mcp/connection.ts) | 官方无状态 SDK、限流量/并发的 loopback HTTP、任务 bearer、临时 Codex 项目配置与关闭清理。 | 不接触账本、Owner 能力或 worker；不修改全局 Codex 配置。 |
| [`src/governance/console-v4.ts`](../prototype/ados-local/src/governance/console-v4.ts)、[`v4-view.ts`](../prototype/ados-local/src/governance/v4-view.ts) 与 [`src/evidence/governance-v4-report.ts`](../prototype/ados-local/src/evidence/governance-v4-report.ts) | 菜单 7、公开 Norris 审批卡、连接命令、可响应控制、原生来源、真实产物链接与当前候选接受。 | 重开先只读；模型身份、用量与费用保持未观测。 |
| [`formal/authority/Governance.lean`](../prototype/ados-local/formal/authority/Governance.lean) 与 parity 测试 | 对形式模型证明性质，并对比 TypeScript 与 Lean 的有限案例。 | 保留现有检查；新增运行语义先由对应回归覆盖。 |

### 3.1 记录版本

v1 的 `RESTRICT` 同时收缩范围并改变交付要求。v2 将权限、要求与计划分开，因此使用独立对象和 `governance.v2.*` 事件。v3 用 `governance.v3.*` 事件记录模型发送、响应来源和校准候选；正常完成需要经过验证的科学产物及第二轮解释。v4 用 `governance.v4.*` 保存外部工具来源，并将五份科学产物、原 source/action/effect 与确定性结果回执绑定到候选；不需要 ADOS 模型调用记录或第二轮解释。业务动作继续使用 `governance-action/v0.1`。

版本分派按记录版本重放，未知版本被拒绝。既有委托保留原语义。架构 v0.3 是文档版本，与这些运行协议分别维护。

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

## 6. 阶段 3：原生 Codex 接入候选

本地实现使用三个有限工具：`ados_get_task` 读取任务，`ados_submit_proposal` 提交固定 operation 引用，`ados_read_result` 回读独立核验结果。Codex 保留模型循环、上下文与会话；ADOS 维护委托、准入、效果、验证和 Owner 决定。实际 SDK 与既有真实 worker 的离线链路已验证；原生 Codex 真实对话仍由 Owner 启动，未用 SDK fixture 代替。

临时 Streamable HTTP MCP 位于同一 Owner CLI 进程，只监听 `127.0.0.1` 的临时端口；采用官方无状态 handler，限定 bearer、Host/port、无 Origin、64 KiB 请求/返回、八个活跃请求和一个提案准入。关闭先停止准入并作废凭据，再结束 HTTP 交换、清理未改动的临时配置，最后完成既有 worker 观察和 lease 清理。

v0.4 保存已解码原参数及实际 metadata，缺失原生身份保持 null；原生 invocation 防重与 operation 效果防重分别生效。持久化 source 或未派发 intent 需要当前 Owner 显式继续。来源、五份科学产物、独立验证和确定性结果回执属于同一候选；Codex 文本既不是必交科学产物，也不继承 verifier PASS。

`npm run governance` 菜单 7 使用新的 `.ados-local/governance-phase3` 目录。批准后显示 `codex -C` 命令，只开放接口，不生成提案或启动 worker。Owner 在另一终端启动原生 Codex，返回 ADOS 查看实际成果并明确接受或拒绝；旧工作区、历史证据及 stored pins 保留。

## 7. 验证与交付

阶段 1 的直接回归覆盖独立要求与许可、联合变更原子性、计划不增权、来源绑定、重复准入、UNKNOWN 恢复、版本重放、候选时效、旧 pins 和实际成果回读。[阶段 1 合同](contracts/GOVERNED_PROPOSALS_PHASE1.md)保留完整清单。

共享治理代码的修改沿用 `prototype/ados-local/package.json` 中的验证入口：

```bash
npm run verify:governance
```

结果记录实际提交、环境、命令、退出码和产物。文档修改核对文字、链接和变更范围；运行结果沿用其原始执行记录。

产品交付包含可读控制台或成果页、实际输出与缺件说明，以及绑定当前候选的接受入口。自动演练标记测试控制身份，真实 Owner 体验单独记录。

阶段 2 的运行结论以其实施报告为准。[阶段 3 合同](../prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.md)已固定接入、认证、来源、回执、恢复与体验验收；[唯一实施报告](../prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)记录本次代码、实际离线执行、终端与产物检查，以及待 Owner 启动的真实 Codex 体验；旧任务 pins 和历史语义继续保留。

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
