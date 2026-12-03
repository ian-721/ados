# 工程合同：独立交付要求与统一行动提案

**合同 ID：`ADOS-GOVERNED-PROPOSALS-PHASE1` · 版本：`1.0` · 状态：PLAN，等待明确 IMPLEMENT 授权。**

本合同使下一次实现可以脱离聊天历史独立开展。架构已获认可不等于本合同的实现、合并或发布已获授权。执行者先确认 Owner 的实施授权，再按下列固定范围工作；完成实现只形成待体验、待合并的候选。

[实施计划与代码地图](../IMPLEMENTATION_PLAN.md) · [完整目标架构](../ARCHITECTURE.md) · [现有运行时](../../prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md)

## 1. 项目、基线与执行入口

| 项目 | 固定值／要求 |
| --- | --- |
| 仓库 | `https://github.com/ian-721/ados` |
| 审读代码基线 | `8da284ab9a4f3a47035b669a2059e8defc222b6b` |
| 执行起点 `base` 与首次修改前 `HEAD` | `aabd4953cf899ee64ed853053e101f3460fa3a90`，该提交包含本次采用的架构与实施计划，运行时代码仍与审读基线相同。 |
| 实现工作分支 | 从上述 exact HEAD 创建 `codex/governed-proposals-phase1`；如同名分支已有工作，先检查并保留，不强推覆盖。 |
| 合同输入 | 本文件作为独立任务输入；它在执行基线之后单独成文，不要求执行基线已包含自身。执行报告记录取得本合同的完整 commit SHA 与文件摘要。 |
| 工作目录 | checkout 根目录内的 `prototype/ados-local/`；项目路径由执行者实际取得并记录，不假定某台机器的绝对路径。 |
| 现有权威使用入口 | `npm run governance`；只读状态继续从该 CLI 的 `status` 子命令取得。 |
| 真实输入 | 仓库内现有固定 signal profile、其确定性数据和已有软件修复 profile；不需要外部数据、模型账户或密钥。 |
| 输出 | 实现差异、相关测试、可检查的实际数据产物和成果页、必要使用说明、一份真实实施报告、待审阅 PR。 |

执行前读取本合同、上述架构与计划、根 `CONTRIBUTING.md`、原型 README 和 v0.1 架构；检查实际工作树、分支、HEAD 及可用工具链。该固定 base 有意独立于未来的可变 `main`。若仓库出现影响同一运行路径的新代码，先比较实质冲突；不得偷偷换基线、混入未审实现或迁移已有任务。单纯文档分支位置变化不自动使代码事实失效。

### 环境

使用已有受支持的本地 Node 环境：协调器要求 **Node `v22.23.1`**，npm 使用现有文档要求的 `10.9.x`，依赖严格采用 `package-lock.json`，Lean 采用项目固定工具链。可按原型 README 执行 `npm ci` 和必要的现有构建准备；不升级依赖、Node、编译器或 Lean 来绕过失败。

Linux 与 Windows 的支持结论以实际完成的检查为准。本阶段至少在一个原本支持的平台完成全部门槛；未实际验证的平台明确标记。缺少规定工具链是环境阻塞，不是业务实现通过，也不能把旧报告的测试结果当作本次证据。

## 2. 唯一主交付目标

在现有治理入口创建采用新语义的委托，分别表达**能力、计划、许可和必交成果**。内置模板产生有来源的行动提案，经统一解析、原有确定性准入、真实 worker、独立验证，最后按交付要求形成候选并由真实 Owner 决定接受。

第一阶段不接真实模型。所有来源明确显示 `builtin_template` 或测试专用 `synthetic_test`；不得将脚本化提案、mock 输出或固定任务演示写成真实 Agent 集成。

### 三项必须成立的用户场景

| 场景 | 操作与可见结果 |
| --- | --- |
| **S1：许可比要求宽** | 许可拟合 A、B；要求只交 A；计划只做 A。只执行 A 的真实 worker，完成验证后形成候选。B 未执行既不算缺件，也不应被后台自动补做。 |
| **S2：收紧权限不免除要求** | 原要求为 A、B；在尚无有效 B 成果时禁止新增 B 拟合。B 的 requirement 和缺件提示保留；新 B 提案被拒；不能生成“要求已全部满足”的候选。 |
| **S3：明确作出联合变化** | Owner 同时决定“不再交 B”与“禁止新增 B 拟合”。一项绑定完整差异的决定在同一事务内改变 requirements 与 permission；失败全部回滚。B 的历史、已耗额度和在途处置义务不被删除。 |

现有 A/B 共用 `measurements.csv`，parser 读取和校验全部十行。本合同只限定“新增 B 拟合”，不承诺 B 数据行不被读取。输入摘要仍覆盖整个文件，不实现局部输入变更后的精细复用。

## 3. 版本和兼容性决定

### 3.1 保持不变

- `governance-action/v0.1` 精确九字段 wire、`GovernanceActionScope` 和 `evaluateAdmission()` 的已有语义。
- 旧 `governance-delegation/v0.1`、`governance.v1.*`、v1 receipt 和 candidate 的解释。特别是旧 `RESTRICT` 的历史含义保持原样。
- 现有 worker、固定 profile、科学／软件 verifier、额度与未知效果的保守规则、真实 Owner 与 synthetic 控制的隔离。
- vendor 冻结导出、旧 Objective Contract／schema、历史实施报告、现有 Lean 模型及已启动任务的 pins。

### 3.2 新增的显式语义

新对象使用以下 schema 名称，不借架构文档 v0.3 作为运行时版本：

| 对象 | 版本／命名 |
| --- | --- |
| 委托与 seed | `governance-delegation/v0.2` |
| 要求集合 | `governance-requirements/v0.2` |
| 执行计划 | `governance-plan/v0.2` |
| 原始提案与持久来源 | `governance-proposal/v0.2`、`governance-proposal-source/v0.2` |
| Owner 控制回执 | `governance-receipt/v0.2`，绑定当前完整决定对象 |
| 交付候选 | `governance-candidate/v0.2` |
| 事件 | 独立 `governance.v2.*` 命名空间，由显式 dispatcher 交给对应 reducer。 |

所有 wire 均严格校验已定义字段、版本、类型、长度及重复 JSON key。实现可以拆分内部文件，不能用同一个 v1 类型的可选字段默默切换新旧语义。新程序需重放 v1 和 v2；未知版本在读取／重放／派发中明确拒绝，不降级为 v1。

### 3.3 存储、旧构建和回退

沿用同一 EventStore、SQLite 文件、事件链、JSON 投影表、事务和 lease。`0007_governance_v1.sql` 的固定 `store_kind = governance-v1`／`governance-store/v0.1` 保持为物理格式标记；对象与事件版本决定语义。本阶段不加 SQL migration、不重写旧事件、不复制出第二份运行状态。

新程序能读旧记录，并不保证旧程序能读加入 v2 事件的库。必须验证旧程序遇到不支持的数据拒绝；不能回滚软件后静默忽略新事件。回退时保留完整新账本和产物，使用正确的兼容备份及原固定构建处理旧任务；已有外部效果不能靠恢复旧数据库抹除。

`#binding()` 摘要的是已编译执行模块、Node 二进制、锁文件和固定合同信息。首阶段保留旧被 pin 源码与工具链，并比较基线构建和候选构建的对应 JS 字节。发现摘要变化时不修改 stored binding；先确认是否可移到新增版本模块。确实无法避免时，报告兼容冲突并停止扩大修改。新 v2 binding 须额外覆盖影响来源解析、要求覆盖、候选和控制解释的可信代码。

## 4. 最小数据模型和接口

下列是必须落实的语义接口。内部名称可以按仓库习惯调整，字段的职责、来源和版本边界不变；完整 wire schema、digest 规则及错误码由实现写入同一新版本模块并测试。

```ts
type OperationRef = string; // 当前 profile 中一个已展开的有限操作

interface DeliveryRequirement {
  requirement_id: string;
  operation_ref: OperationRef;
  required_artifact_kinds: readonly string[];
  verifier_ref: string;
}

interface RequirementsV2 {
  schema_version: "governance-requirements/v0.2";
  revision: number;
  items: readonly DeliveryRequirement[];
}

interface PlanV2 {
  schema_version: "governance-plan/v0.2";
  revision: number;
  operation_refs: readonly OperationRef[];
  source_ref: string;
}

interface ProposalPayloadV2 {
  schema_version: "governance-proposal/v0.2";
  operation_ref: OperationRef;
}

interface ProposalSourceV2 {
  schema_version: "governance-proposal-source/v0.2";
  source_record_id: string;
  delegation_id: string;
  authenticated_subject: string;
  source_kind: "builtin_template" | "synthetic_test";
  proposer_ref: string;
  plan_revision: number;
  raw_payload: string;
  raw_payload_digest: string;
  created_at: string;
}

// 对新委托而言，唯一业务行动入口。
submitProposal(sourceRecordId: string): Promise<GovernanceAdmission>;
```

### 4.1 能力、要求、计划与 permission 的关系

可信 profile 适配模块生成固定 operation 目录。每个 `operation_ref` 解析到完整的 kind、resource、input、method、实际参数、默认值、`params_digest` 与 verifier 标识；引用绑定 profile 版本和输入摘要，不能只凭任意字符串判断“同一操作”。`A`／`B` 属于该 profile 的资源含义，不成为通用核心的资源枚举。

requirements 为非空、无重复的有限项目集合；每项指向固定 operation 及所需产物和检查器。首次支持精确方法与参数，不建设通用选择域 DSL。permission 继续使用已有精确 action scope 集合和额度，范围可以宽于 requirements。要求存在而当前无权限满足它是可表达的阻塞状态，不能强制两集合始终相等。

plan 是有版本的有序 operation 引用，不是新 DAG 或任务调度器。它可以选择 permission 的子集，修改 plan 不增发 grant，也不豁免 requirements。越权或不受支持的提案进入明确拒绝路径；绝不能由 plan 反向扩大 scope。

宿主构造 action 时决定 delegation、actor、输入及参数摘要、业务效果身份。此有限 profile 中，同一委托内同一规范 operation 使用稳定业务身份，不因来源 ID 或计划修订而重复消费。Agent 不能通过换 key 避开已有 UNKNOWN；当前全局 UNKNOWN 守卫继续有效。P1 不实现同一 operation 的多次科学重复实验语义。

### 4.2 来源绑定与失败行为

接入侧先验证当前任务、可信会话主体、来源类型与 plan revision，再保存不可变来源记录。原始 payload 限制为 **16 KiB UTF-8**；无损保留原文，对准确字节做摘要，再严格解析。不能先用普通 JSON parser 去掉重复 key 或重新序列化后，声称保留了原始来源。

`submitProposal()` 只读取该记录并重新解析。处理顺序为：先校验来源完整性、同任务、同主体与受支持来源；再查询已有 source→effect 关联，有关联则只读认回原 effect，不能派发；仅对尚未接纳的来源检查当前 plan revision、解析可信 operation，并由宿主形成 `governance-action/v0.1` 后准入。因此，计划变化不妨碍识别旧执行事实，也不能让未执行的旧提案在新计划下继续执行。不接收独立 proposal 对象加一个声称对应的 source digest。来源 payload 中不接受 Owner 身份、grant、批准标记、时间或任意 shell／路径参数。

source record、action digest、effect ID 的关联进入同一账本事实链，重放可恢复。无效来源可以留有受限审计记录，但不能产生业务 effect、预留额度、派发或更改 requirements／permission；不得把“记录拒绝”误写成“失败时账本绝不写入任何字节”。重复提交同一已接纳来源只认回原 effect；未接纳的过期计划来源不能在新计划下复用。认回不触发自动重发。

生产入口没有 synthetic 批准捷径。`synthetic_test` 仅在已有明确隔离的测试模式可用；真实 TTY Owner 控制与测试标记继续分开。未知模型 adapter 返回 unsupported，不提供成功占位实现。

### 4.3 Owner 控制与原子变化

v2 在当前控制入口中提供三种明确操作：`RESTRICT_PERMISSION`、`REVISE_REQUIREMENTS`、`APPLY_CHANGE`。后者包含本次要求修订与权限收紧的具体 payload。人看到的变化、签发回执绑定的内容和实际应用对象必须是同一份规范内容。

每项控制都使用可信 Owner 通道、`expected_revision` 和完整决定对象摘要。`RESTRICT_PERMISSION` 只收紧 action scope／额度，不改 requirements revision；`REVISE_REQUIREMENTS` 不改变 grant；`APPLY_CHANGE` 在一笔治理事务里全部验证并全部应用。拒绝或故障不能留下半个变化。已有总 `revision` 仍可用于乐观并发；requirements 和 plan 有自己的 revision，不新增多套 authority 引擎。

首阶段权限只能在已批准上限内收紧；扩大方法、输入或额度仍按现有规则另作委托，不实现多 grant 合并。要求变化可以在已固定能力与输入内添加／删除项目，但不由此获得执行许可。

仅修改要求不会自动取消合法在途动作；如需禁止并处置对应动作，应明确作出权限变化。权限收紧后的在途取消继续使用原协调机制：本地事务先关闭受影响准入，外部停止另行观察。历史效果、已消耗额度和取消义务不能随 requirement 删除而消失。PAUSE／RESUME／CANCEL 与终态限制沿用既有保守含义，不加入取消后部分接受。

### 4.4 候选与接受

v2 候选按当前 requirements 逐项构造 coverage，绑定 requirements revision、profile／输入／实现依据、覆盖 effect、产物及验证结果。覆盖必须来自真实合法执行、可信观察和实际 verifier，不接受 Agent 自报完成或 worker 自报通过。

当前许可是否仍包含某操作，不能单独决定其历史成果能否覆盖 requirement。此阶段的权限收紧仅阻止新增动作，不撤销已合法生成成果的使用资格。因此，已有 B 成果仍符合相同输入、方法和要求时可以继续覆盖 B；尚无 B 成果时则必须显示缺件。

候选报告保留所有尝试及失败，不只挑成功结果；用于覆盖的证据与历史尝试分开显示。允许而未要求、未计划的动作不会被自动执行。仍有活动、UNKNOWN、未结取消义务，或要求为空／未覆盖时，不形成可接受的完整候选。

接受前继续回读真实产物并验证摘要，绑定当前候选及要求版本。要求／产物／验证依据变化使旧候选失效；旧回执不得接受新对象。仅要求符合既定数值和产物检查，不预订任何新的科学结论。全局终态语义和真实 Owner 接受通道不放宽。

## 5. 允许修改的模块与冻结边界

| 路径（相对于原型） | 必要改动 |
| --- | --- |
| `src/governance/` | 新 v2 类型、strict parser、reducer、coverage 和版本 dispatcher；原 console／view 按版本显示。v1 reducer 可为分派接入而调整组织，但旧事件语义和 exact parser 不变。 |
| `src/storage/event-store.ts` | 接入 v2 事务、来源与控制事件、投影、重放、重建、只读检查；复用原 lease／fencing／准入。 |
| `src/coordinator/governance.ts` | v2 创建与 proposal 驱动；沿用现有 effect 派发、末次检查、观察、恢复、取消与接受回读。旧委托仍走原语义。 |
| 新 `src/proposals/`、新 profile 适配模块 | 将固定 operation 映射为 capability、requirements、plan，生成并保存模板来源；不直接调用 worker。 |
| `src/evidence/governance-report.ts` 或新增 v2 结果页模块 | 展示实际要求覆盖、计划、来源、许可与缺件。不得为展示改写旧被 pin 的 renderer。 |
| `src/compiler/` | 仅在确有需要时复用／提取独立来源校验；不全面重构，不放松旧 case 约束。本阶段可以完全通过结构化输入完成。 |
| `test/` 与必要 fixtures | 新直接语义、兼容、恢复、来源及真实 worker 场景；保留旧测试期望。 |
| 原型 README、必要新版本实现说明、当前状态文档 | 更新实际用法与真实结果；与原报告分开，不重写历史证据。 |

不得修改旧 `src/profiles/governance-worker.ts`、`governance-profiles.ts`、`governance-software.ts`、`governance-renderer.ts`、`src/verifiers/governance-profiles.ts`、`src/authority/wire.ts`、`src/canonical/index.ts` 的执行内容，不改 dependency／lockfile、冻结 vendor、SQL migration 或既有 Lean 模型来完成该阶段。`src/authority/governance.ts` 的 wire 与准入判定直接复用，不加入需求／计划语义。

不整理整个 EventStore、不迁移所有目录、不另加常驻进程、网关、数据库、控制台或服务。确有边界内必要的小提取应说明它服务哪个现有调用与回归，不附带无关清理。

## 6. 实现顺序

1. **固定基线并建立兼容证据。**确认 exact HEAD、工作树、Node／npm／Lean、原有运行入口；取得基线构建的旧 pinned JS 摘要和可重放 v1 fixture。正常开发不改用户现有任务库。
2. **实现 v2 对象与纯语义。**有限 operation 映射、requirements coverage、plan、source parser、Owner 决定对象与版本分派；先证明 S1／S2 的候选判据和 S3 原子差异含义。
3. **接入原账本与协调器。**版本化事件、来源关联、事务控制、新 proposal 驱动；所有效果仍走原准入、最后检查和 worker 路径。
4. **完成同一用户入口。**在现有控制台选择新委托及 requirements／permission／plan，展示变化及缺件；真实产物页与接受入口对应同一候选，不要求 Owner 手写 JSON。
5. **完成直接回归与既有综合门槛。**核查实际产物、恢复和旧 pins，记录结果；只为具体剩余风险补检查，不堆积新的验证层。
6. **交付候选并停止。**提交实现差异与证据，创建待审阅 PR；没有 Owner 实际体验则保留 `OWNER_ACCEPTANCE_PENDING`。不得自行合并、发布或启动阶段 2。

## 7. 必须通过的回归与验收

以下都是**实施后的验证要求，不是本文件声称已经跑过的测试**。

| 编号 | 必须观察的行为 |
| --- | --- |
| T01 | S1：允许 A/B、要求 A、计划 A；只执行一次 A；实际 JSON／SVG／HTML 通过原 verifier；候选要求覆盖完整。 |
| T02 | S2：收紧 B 权限，requirements revision 与 B 项不变；B 新动作拒绝；缺件可见。 |
| T03 | S3：联合变化在一次事务内生效；故障注入与并发冲突均不能留下半应用状态；已记录历史不丢失。 |
| T04 | 单独要求修订不扩大 grant；plan 修订不改 requirements／permission；不支持与越权动作拒绝。 |
| T05 | 错任务、错主体、过期 plan、来源摘要不符、重复 JSON key、额外字段、超长 payload 拒绝；effect／quota／业务状态不变。允许保留明确拒绝审计。 |
| T06 | 来源到规范 action、effect、observation、verifier 与 artifact 的关系可回溯；游离 payload 不能替换原始来源。 |
| T07 | 同来源重提／同业务重复准入认回原 effect；不同 action 的 key 冲突拒绝；换来源或 key 不消除 UNKNOWN。 |
| T08 | 旧 v1 fixture 按旧 RESTRICT 和 candidate 规则重放；v2 源、计划、要求、联合控制和候选可重放与重建；未知版本拒绝。 |
| T09 | 权限收紧后保留合法 B 历史证据；是否覆盖 B 按当前 requirement 和固定依据判断，不能简单按当前 scope 过滤。 |
| T10 | 过时候选／回执、产物修改、输入变化拒绝接受；范围许可内未变的精确 operation 无需新增相同批准。 |
| T11 | 新入口下 PAUSE、CANCEL、在途处置、崩溃后观察和 UNKNOWN 守卫继续成立；重放来源与打开任务不自动重发。 |
| T12 | 准入仍由事务中的最新状态决定；额度竞争、lease／fencing、最后派发检查与接受前回读不被绕开。 |
| T13 | 同一工具链前后，旧被 pin 的编译模块与锁文件摘要一致；旧任务拒绝伪造 repin；新 v2 可信实现被纳入 binding。 |
| T14 | 同一数据库含 v1/v2 时新程序一致重放；基线旧程序遇到 v2 明确拒绝，不能无声忽略后继续写入。测试仅用一次性库。 |
| T15 | 控制台和结果页把许可、计划、要求、来源、实际产物与未决状态分开；生产入口无 synthetic 批准选项；没有真实模型能力宣称。 |

### 权威验证入口与证据

在固定环境中执行并记录：

```bash
cd prototype/ados-local
npm ci
npm run verify:governance
```

实现阶段若已用相同锁文件准备过依赖，无需机械重复 `npm ci`。现有 `verify:governance` 必须继续包含 typecheck、build、原测试、authority／governance parity、浏览器扩展回归、冻结合同检查和场景验证；新增回归接入该入口或其既有测试发现机制，不另立平行“通过”标准。没有改 Lean 语义不新增形式证明主张。

最终实施报告只保留一份权威结果：确切提交、环境与命令、通过／失败／未运行项、兼容检查、S1–S3 实际输出与读法、已知边界和 Owner 体验状态。测试通过不等于用户接受；生成的测试 Owner 回执不能填入真实接受记录。

## 8. 明确排除与停止条件

本阶段不实现：真模型／外部网络调用、任意自然语言任务、任意 CSV、新科学方法、开放 shell、连续参数 DSL、多 grant／子预算、通用依赖图、分支级 UNKNOWN、取消后 PARTIAL 接受、物理设备、跨机构身份、自适应预测、Memory 服务、跨项目调度或新的平台基础设施。

以下情况须停在可审阅状态，说明原因和最小决定：

- 没有明确 IMPLEMENT 授权，或实际代码不是合同 base 且存在影响本任务的未处理变更。
- 必须改变冻结 wire、旧事件含义、固定执行模块、SQL 结构或依赖，才能交付批准范围；先给冲突证据与更小替代，不自行扩大设计。
- 任务要求与测试门槛无法同时成立；修正合同冲突需要 Owner 决定时，不靠删测试或弱化语义通过。
- 工具链／权限／fixture 缺失导致规定验证不可执行；报告准确阻塞，不谎报完成。
- 实际发现外部资源可被不可信 proposer 直接访问；如该保证成为接入目标，先明确部署身份／凭据边界，不能只靠提示词宣称防绕过。

本地原型继续采用可信宿主／同 OS 用户的限制。第一阶段证明的是受控入口内的来源、权限、执行与交付关系；它不增加恶意同 UID 程序隔离，也不把 TTY 当作远程身份认证。后续真实 Agent 的执行身份和可访问资源由相应接入合同限定。

**完成标准：**代码与既定回归满足上述合同，三项用户场景有真实可检查产物和界面，兼容边界准确，候选可交给 Owner 体验与审阅。达到这些条件即停止；合并、发布及下一阶段另按其已有或新增明确授权处理。
