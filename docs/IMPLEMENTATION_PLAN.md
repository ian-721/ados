# ADOS v0.3 实施计划与现有代码地图

[总体架构](ARCHITECTURE.md) · [当前实现状态](STATUS.md) · [首阶段工程合同](contracts/GOVERNED_PROPOSALS_PHASE1.md)

**当前状态（2026-12-04）：阶段 1 已完成并通过 Owner 实际体验验收，PR #4 合并已获明确批准；阶段 2、3 尚未获实现授权。** 当前运行接口见 [Governed Proposals v0.2](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md)，实际验证与验收见[唯一实施报告第 11 节](../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md#11-独立复核真实-owner-体验与合并批准2026-12-04)。下文保留事前计划、基线代码地图与依赖关系，不将原计划重写成事后历史。

原规划审读代码基线为 `ian-721/ados@8da284ab9a4f3a47035b669a2059e8defc222b6b`。完整目标设计以 [ARCHITECTURE.md](ARCHITECTURE.md) 为准；该基线的运行语义见 [Governed Local Work v0.1](../prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md) 及对应源码。具体执行只使用获批合同固定的代码与任务输入，不用可变 `main` 代替执行基线。

## 1. 原规划的首项可验证成果（阶段 1 已验收）

下一阶段先交付一个清楚可体验的变化：**许可允许 A、B，用户只要求交 A，计划就可以只做 A；完成 A 后按要求形成候选。反过来，禁止新增 B 拟合不会自动免除 B 的交付要求。**

这项变化同时解决当前语义耦合和行动入口耦合。先让内置模板通过统一提案入口驱动现有真实 worker，再接一个真实模型，可以分别定位治理语义、数据处理与模型行为的问题。模板来源必须明确显示，不能将此阶段称为“真实 Agent 已接入”。

不先重写授权系统，也不先整理整个代码目录。必要的整理就是本页的代码地图、清楚的版本分派和少量新模块；只有实现切片确实需要时才改变代码。

## 2. 分阶段交付与依赖

| 阶段 | Owner 能直接看到的结果 | 进入条件 | 不在本阶段建设 |
| --- | --- | --- | --- |
| **1：独立要求与统一提案** | 同一控制台分别显示要求、许可、计划与来源；模板行动进入现有准入、执行和验证链；三项语义演示成立。 | 本页及[首阶段合同](contracts/GOVERNED_PROPOSALS_PHASE1.md)完成审阅，并明确授权该实现。 | 真模型、任意 CSV、通用 DAG、参数区间 DSL、设备、多 grant、自适应平台。 |
| **2：一个真实本地数据任务与一个模型** | 真实请求及数据进入；模型提出动作；越权被拒；实际运行生成独立核验的结果；Owner 检查同一成果包。 | 阶段 1 验收；真实数据、提供方、披露与费用许可、方法及验证标准已具备。 | 多提供方网关、多 Agent 调度、任意代码执行、物理设备。 |
| **3：一个已有 Harness 的接入** | 相同交付与权限语义在结构不同的宿主中成立；不复制其循环和任务状态。 | 前两阶段提供真实证据；选定宿主存在可检查的工具／资源接缝，且确有未满足需求。 | 为凑齐接口开发大量 adapter，或在完整平台外再套完整主管循环。 |

三阶段是依赖顺序，不是一次性实现授权。后两阶段须由其实际输入形成具体合同。预测辅助和经验晋升贯穿真实使用：先记录问题、验证改进、明确采用，再决定是否值得抽取共享能力；不提前建设通用 Memory 或预测服务。

## 3. 当前代码：直接复用与必要修改

以下路径相对于 `prototype/ados-local/`，结论来自上述基线的静态阅读。

| 模块 | 当前实际能力／限制 | 阶段 1 处理 |
| --- | --- | --- |
| [`src/compiler/validator.ts`](../prototype/ados-local/src/compiler/validator.ts) 及 compiler 底层函数 | 已有来源文本规范化、选择与摘要检查；同时依赖旧 benchmark 的 `case_id`、`CaseExpectation` 及特定敏感输出规则。 | 需要时复用独立的来源校验函数。新委托先使用结构化输入；不伪造旧 case，不全局放松旧 validator，不声称已有通用自然语言 Compiler。 |
| [`src/authority/governance.ts`](../prototype/ados-local/src/authority/governance.ts) | 严格解析 `governance-action/v0.1`；确定性检查主体、委托、精确 scope、时间、额度、控制与 UNKNOWN。 | 直接复用 action wire、scope 和 `evaluateAdmission()`；有限精确动作集合足以证明“允许 ≠ 必交”。 |
| [`src/governance/storage-types.ts`](../prototype/ados-local/src/governance/storage-types.ts) | seed、scope、requirements revision、effects、receipt、candidate 等对象存在；没有独立 plan 或结构化 requirements。 | 新增显式 v0.2 类型；保持 v0.1 exact schema 不变。 |
| [`src/governance/storage-reducer.ts`](../prototype/ados-local/src/governance/storage-reducer.ts) | 当前候选依赖全部 `current_scope` 成功且验证通过；`RESTRICT` 同时收缩 scope 并递增 requirements revision。 | v1 原义保留；新版本分别处理权限、要求与计划。新候选按 requirements 的证据覆盖形成。 |
| [`src/storage/event-store.ts`](../prototype/ados-local/src/storage/event-store.ts) | 已有 SQLite 事务、额度预留、去重、lease／fencing、效果、重放、投影一致性与回读。 | 原存储增加显式版本分派和来源／要求／计划事件；不另建状态库。维护所有写入、重放、重建与只读路径的一致性。 |
| [`src/coordinator/governance.ts`](../prototype/ados-local/src/coordinator/governance.ts) | `create()` 使用 `planProfile()`；驱动按当前 scope 找未完成动作；已有最后派发检查、进程观察、取消和恢复。 | 新任务由 plan／source proposal 推进，进入同一事务准入和派发链；旧任务保持旧驱动语义。 |
| [`src/profiles/governance-profiles.ts`](../prototype/ados-local/src/profiles/governance-profiles.ts) | 固定 A/B 数据及固定软件修复；展开受限操作、输入、方法与参数摘要。 | 新薄适配模块将其映射为 capability、requirements、plan 和模板提案；保留旧执行模块。 |
| [`src/profiles/governance-worker.ts`](../prototype/ados-local/src/profiles/governance-worker.ts) 与 [`src/verifiers/governance-profiles.ts`](../prototype/ados-local/src/verifiers/governance-profiles.ts) | 真实有限计算／修复与独立检查；并非任意科研数据运行器。 | 直接执行、观察与验证；阶段 1 不扩大科学方法或 worker 权限。 |
| [`src/governance/console.ts`](../prototype/ados-local/src/governance/console.ts)、[`view.ts`](../prototype/ados-local/src/governance/view.ts)、[`src/evidence/governance-report.ts`](../prototype/ados-local/src/evidence/governance-report.ts) | 本地 TTY Owner 控制、只读投影和结果页。 | 在同一入口显示四对象、来源、缺件与变化后果；不建第二个控制台。 |
| [`formal/authority/Governance.lean`](../prototype/ados-local/formal/authority/Governance.lean) 与现有 parity 测试 | 有限形式模型与 TS 对照，不是全系统证明。 | 保留既有模型与验证；新要求／计划语义用直接回归验证，不自动宣称已经形式证明。 |

### 3.1 为什么要新增语义版本

不能一面保留旧 `RESTRICT` 的含义，一面让同一事件突然不再修改交付要求。阶段 1 使用新的 delegation／requirements／plan／proposal／candidate 协议和 `governance.v2.*` 事件；动作本身继续使用 `governance-action/v0.1`。架构文档的 v0.3 不决定这些协议的版本号。

运行中的旧委托不迁移。新的程序必须识别和重放两类记录，各自按对应语义解释；未知版本拒绝。不是在 v1 exact parser 中加入可选字段，再靠字段是否存在偷偷改变旧规则。

### 3.2 同一数据库，不新建治理真相

[`0007_governance_v1.sql`](../prototype/ados-local/migrations/0007_governance_v1.sql) 已提供通用事件、`state_json`、`effect_json` 和 lease。首阶段复用这些物理表，不需要为 requirements 和 plan 再加数据库或镜像。

固定 `store_kind = governance-v1` 与 `schema_version = governance-store/v0.1` 在本阶段保留为**物理存储格式标记**；记录内显式版本决定业务语义。若实现发现现有表无法表达已批准范围，应说明具体冲突，不能自行升级数据库结构或改变标记。

新程序兼容旧记录，不代表旧程序支持混有新事件的库。旧程序遇到不支持的事件应拒绝，不能承诺任意二进制降级；回退须保留新事件账本，并使用与目标程序兼容的备份和原固定构建，不能丢弃执行事实。

### 3.3 旧任务的实现 pins 是实际兼容边界

当前 `#binding()` 会摘要 worker、profile、software setup、renderer、verifier、authority wire、canonical 的**已编译 JS 文件**，以及 Node 二进制、锁文件、固定合同摘要和基线常量。`#assertImplementation()`／`#validateInputs()` 会再次核对。[源码](../prototype/ados-local/src/coordinator/governance.ts)

首阶段应保持这些旧模块和工具链不变，通过新版本文件承载新增语义，并检查两次构建中旧被 pin 的 JS 字节是否一致。不能为了旧任务继续而修改 stored binding。新任务的 binding 还须覆盖新增提案解析、要求覆盖和候选解释的可信实现。旧 binding 并未自动覆盖整个宿主进程，不得扩大其保证。

## 4. 首阶段的实际数据流

```mermaid
flowchart TD
  Intake["同一控制台：要求、许可、计划"] --> Seed["显式 v0.2 委托"]
  Seed --> Source["内置模板产生并保存原始提案"]
  Source --> Normalize["按来源重新解析，可信 profile 展开动作"]
  Normalize --> Admission["事务准入：旧 authority＋当前状态"]
  Admission -->|允许| Worker["现有 worker 与观察链"]
  Admission -->|拒绝或待决定| View["同一任务视图"]
  Worker --> Verify["独立检查与要求覆盖"]
  Verify --> Candidate["当前候选与 Owner 接受"]
  Verify -->|缺件或未知| View
```

模板不直接调用 worker。提案入口只接收持久化来源 ID，重新解析其原始 payload；主体、输入摘要、完整参数和最终 action 由可信接入侧决定。来源记录与准入效果在原账本中关联，不能提交一个 source digest 再执行另一个游离对象。

首阶段提案只选择已有有限 operation，plan 只是一组有序 operation 引用；先不做通用规划器。来源标识为 `builtin_template` 或测试专用 `synthetic_test`。尚未支持的模型来源明确拒绝，不放入返回成功的占位 adapter。

### 4.1 三项直接体验

| 用户决定 | 预期行为 |
| --- | --- |
| 许可 A、B；要求 A；计划 A | A 经真实 worker 完成、验证并形成候选；不自动执行 B，不把 B 视为缺件。 |
| 要求 A、B；禁止新增 B 拟合，且还没有有效 B 成果 | B 要求仍在；新 B 动作被拒；视图解释缺少什么及什么决定能解除阻塞，不假报完成。 |
| 明确取消 B 的交付要求，同时禁止新增 B 拟合 | 一项绑定具体变化的 Owner 决定在同一事务内修改要求和许可；失败全部回滚，历史与在途处置义务保留。 |

**A/B 的范围须说准：**现有两个拟合动作共用同一个 `measurements.csv`；parser 读取并校验全部十行。因此这里只能保证“不再新增 B 拟合”，不能说“不再读取 B 数据”。摘要绑定整个文件，也不能声称已经支持输入局部变化后的逐行选择性复用。

## 5. 第二阶段的首个真实任务

建议选择**本地二维测量数据的线性校准与诊断报告**：用户提供格式明确的数值 CSV，要求给出拟合、残差、诊断图、被排除或无效记录的说明及方法适用性。输入只读，输出写入新工作目录，可删除输出回退；不连接设备或修改原始数据。该任务可用于多类实验测量，不把核心绑定到某个学科或机构。

这是拟议任务，不是对当前固定 signal profile 的能力描述。具体列、单位、样本数范围、缺失值策略、数值条件、方法选择域、图表和独立核验容差，要在阶段 2 合同中固定。线性关系不成立可以是有效结果；不得把“拟合良好”写成必须交付的科学结论。

接入一个真实可用的模型服务：保留实际请求／响应及允许记录的使用信息，绑定 proposal source，再走阶段 1 入口。模型只承担理解和行动建议；不获得工作目录写权限、Owner 控制通道或工具凭据。模型调用本身需要已批准的数据披露、调用次数／费用范围；不能到业务动作准入时才发现原始数据已经发出。

选择该任务的理由是输入、方法、数值结果和独立检查都能被人直接核查，同时足以检验真实请求、模型提案、确定性准入、实际执行与接受的整条链。若真实项目提供更有价值而同样可逆的输入，可在阶段 2 立项时比较替换，不能在执行中偷偷改验收目标。

## 6. 关键验证、证据和停止条件

首阶段直接回归包括：允许集合大于必交集合、单独收紧权限、单独修订要求、联合变化的原子性、plan 不增权、来源与任务／主体绑定、重复准入、UNKNOWN 不重发、旧 v1 重放与新 v2 重放、过时候选拒绝、旧绑定不漂移及真实成果回读。[完整清单](contracts/GOVERNED_PROPOSALS_PHASE1.md)

修改共享治理路径后，沿用 `prototype/ados-local/package.json` 中的 `npm run verify:governance` 综合入口，保留现有合同检查、parity 和场景测试。结果须报告实际环境、命令、退出码、失败及产物位置。文档采用阶段只核对文档与变更范围，不把历史测试数搬成这次运行结果。

工程通过后，还要提供三项可体验结果：可读控制台／结果页、实际输出和缺件说明、绑定当前候选的真实 Owner 接受入口。自动化测试必须标为 synthetic；没有真实体验时只能报告候选就绪，不能替 Owner 验收。

遇到以下情况，停止扩大该阶段：

- 需要更改冻结 authority wire、vendor 合同、旧历史解释或已有任务 pins 才能实现；先说明冲突与最小替代。
- 新语义无法在现有物理存储表达，或必须新增常驻服务／依赖／身份体系；先给实际原因与更小方案。
- 只有靠关闭原回归、伪造模型或验证结果、降低 Owner 可见保证才能通过；不交付虚假的成功。
- 原生宿主已经完整满足选定任务，ADOS 组合没有可检验的补充价值；先选择更短路径，不为完成接入而接入。

## 7. 文档与实现的维护关系

README 负责产品入口与成熟度；总体架构负责完整责任和不变量；本页负责实施依赖与代码地图；首阶段合同负责一次具体执行的边界。旧原型架构、实施报告和冻结导出继续保留历史含义。

首阶段完成后，只按真实结果更新当前状态与相应实施说明；不能把“代码已合并”直接写成“产品已体验验收”，也不能把一个固定任务的成功外推成所有模式已验证。
