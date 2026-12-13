# ADOS 架构 v0.4

## 持续委托、受控执行与成果交付

[English](ARCHITECTURE.en.md) · [中文介绍](../README.zh-CN.md) · [实施计划](IMPLEMENTATION_PLAN.md) · [当前实现](STATUS.md) · [v0.2 接口](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md)

ADOS 帮助人在有限注意力下可靠地持续委托复杂工作。人确定值得交付的目标、批准边界并接受成果；系统在工作变化时维护意图、权限、真实执行与证据之间的关系。认知辅助可以随模型能力演进，人的决定权和实际效果的证据仍有稳定归属。这是 WSEOM（What Should Exist Outside the Model?）在产品中的具体表达。

Architecture v0.4 描述系统设计，运行时协议继续独立版本化。本版承接 [v0.3][ARCH_V03] 的模块与接口，于 2026 年 12 月 13 日采用。

**实现基线——2026 年 12 月 13 日。** [PR #4](https://github.com/ian-721/ados/pull/4) 已交付独立要求、许可和计划、真实本地执行与 Owner 验收；[PR #6](https://github.com/ian-721/ados/pull/6) 已合并真实 CSV／DeepSeek 路径，其原 live 候选仍待单独 Owner 接受；[PR #7](https://github.com/ian-721/ados/pull/7) 已在一次原生 Codex 科学执行通过独立检查并获得 Owner 接受后合并。当前基线为 `ac6e62f56fa6323a6ef66aa11d722118167ed80c`。第 15 节说明已有能力，第 17 节说明后续工作。[GOV2] · [PHASE1] · [PHASE2] · [PHASE3]

## 0. 架构决定

ADOS 的基本对象是一项持续委托。目标、允许的选择域、交付要求、实际工作和人的接受决定，在会话、模型和执行环境变化时仍有明确的归属。系统承担能够可靠完成的准备、协调、核查和恢复工作，把真正需要人决定的取舍交给人。

保留 compiler、authority、coordinator、event store、domain profile、execution adapter、verifier 和面向用户的任务视图。三类 Adapter 分别连接请求与决定、认知与提案、执行与效果。已有模型、Harness 和领域后端继续承担自己的职责。

v0.4 在原设计上发展以下关系：

- **自适应委托。** 先复用有效决定，再由系统查证事实和处理许可内的选择。预判偏好可以帮助准备范围和安排介入，但有效许可来自可信决定通道。
- **持续履约。** 控制发生变化时，分别判断可执行范围、已有成果的适用性和当前候选的可接受性。只重新做有依据需要重做的工作。
- **共同任务事实。** 人、Agent 与成果页基于同一组记录理解进展。已有 coverage、应用入口、领域检查和视图承担这些计算；真正的决定在原权威处重新核对。
- **有效控制与独立证据。** 依据实际资源边界说明准入、派发、提交、终止和检查的保证。保留后端权威，复用原有控制和验证。
- **Governed Experience。** 经验通过实际纠正和验证改善最合适的规则、工具、检查或工作方式，再由责任方采用。

这些职责可由一个本地进程承担。部署方式随任务需求确定，新增持久服务、通用调度或经验系统需要独立的实际依据。

## 1. 设计原则

| 原则 | 对系统行为的要求 |
| --- | --- |
| 人掌握目标和决定 | 用户决定成果、代价、例外和接受范围；系统优先处理可查证的事实与已获准的选择。 |
| 规划与授权分工 | 计划可以调整，每次行动仍按当前许可准入。预测、模型输出、旧回执和工具可见性不产生新权限。 |
| 任务事实有明确归属 | 治理账本保存决定、准入和效果关联；宿主保留内部计划与 checkpoint；资源方保留实际执行和提交事实。 |
| 领域规则独立 | 资源、单位、方法、SOP、数据质量和设备条件由相应 profile、检查器和设施定义。 |
| 变化后保留有效工作 | 依据实际用途与依赖判断旧成果；历史决定和实际效果不因今日的适用性变化而改写。 |
| 控制与事实确认分开 | 阻止后续派发、后端实际停止、效果已生效和资源已释放各有证据；UNKNOWN 保留原身份与未决义务。 |
| 执行、检查与接受分别记录 | 检查支持具体命题；候选按全部当前要求组装；Owner 接受具体版本。 |
| 共同事实与角色权限相容 | 同一记录、解释版本、评价时刻和证据范围内，共同事实相符。角色只获准读取必要信息，展示不附带决定或证据修复。 |
| 自适应辅助可独立关闭 | 去掉预测和解释后，基本委托、授权、控制、恢复、查看和接受仍可工作。 |
| 经验经验证采用 | 纠正需要真实证据；只有在适用范围和净收益明确后才推广，运行任务仍按 pins 或获批迁移执行。 |

范围许可允许 Agent 在批准的选择域内自主行动。越出范围、改变精确批准内容、修订交付要求或已冻结研究约定时，取得相应新决定。对已有决定的复用先核对实际主体、范围、对象、版本和有效期。

## 2. 用户工作流

用户可以从聊天界面、工作台、CLI 或浏览器扩展发起委托。入口保存请求来源、选择的材料和用户决定，连接同一任务接口。任务对象与交互界面独立。

1. **提出目标。** 保留用户原话、指定输入和已有授权。
2. **准备任务。** 根据领域规则和实际能力整理交付、方法选择域、限制、预算和验收要求。先在许可内补齐事实；需要外发的准备工作也核对披露许可。
3. **批准并推进。** 用户确定必要边界；Agent 在范围内组织行动，ADOS 检查并跟踪实际执行。需要实质取舍、补充授权或履行独立决定义务时才询问人。
4. **处理变化。** 用户修改目标、权限或材料时，明确在途工作的状态、哪些成果还可用、哪些要求仍欠交。已有宿主继续维护其内部计划。
5. **回来查看。** 从原任务身份取得有时间标记的事实、真实成果、实质变化与当前待决事项。无需重建整个聊天；只读查看不会推进业务。
6. **查看并接受。** 检查实际产物与限制，人的接受绑定当前候选。已经接受的未变版本不重复索批。
7. **改进后续工作。** 实际问题及有效纠正回到相应工具、规则、Harness 或领域能力。

任务视图持续回答：要交付什么，实际发生了什么，哪些结果仍适用，现在允许做什么，以及是否有需要人决定的事项。技术细节按需展开。没有待决事项时直接说明；有欠交或不确定时指出影响和负责补证的人或系统。

长期产品评价关注人的总投入与交付质量，包括准备、解释、监督、切换、恢复上下文、核对和返工。可安全完成的工作与可靠的控制共同构成成功，不能用节省时间抵消已证实的越权。

## 3. 模块与状态所有权

### 3.1 主链

```mermaid
flowchart TD
    U["Owner：目标、决定、接受"] --> I["入口与意图编译"]
    I --> C["协调器与事件账本"]
    P["Agent、Harness 或工作流"] -->|"计划与提案"| C
    C --> A["确定性授权核心"]
    A -->|"准入结果"| C
    D["领域规则与部署能力"] --> I
    D --> A
    C -->|"已准入动作"| X["执行适配器"]
    X --> B["工具、计算或实验后端"]
    B -->|"执行观察"| C
    B --> V["产物与领域验证"]
    V --> C
    C --> J["共同事实、覆盖与缺口"]
    J -->|"获准的观察与选项"| P
    J --> O["任务与成果视图"]
    O --> U
```

图中的共同事实由现有覆盖、应用和视图模块计算，不是独立权威。部署决定实际控制粒度：工具接口可以检查每次动作；job 接口可以检查整项作业；结果导出接口提供观察和核验。强制控制所需的身份、凭据与资源隔离见第 8.4 节。

### 3.2 模块职责

| 模块 | 输入与输出 | 状态归属与现有落点 |
| --- | --- | --- |
| 请求与决定入口 | 用户请求、文件选择、身份 → 任务输入和决定回执 | 原入口保留来源；正式决定进入任务账本。当前入口是本地 Owner 控制台。 |
| Intent／Delegation Compiler | 意图、已采用规则、能力视图 → 未批准候选、缺失项和建议 | `src/compiler` 提供严格解析与来源绑定；`calibration-task.ts` 已准备有限 CSV 委托和输入快照。通用自然语言准备仍需接入。 |
| DomainProfile | 领域对象 → 动作、范围覆盖、依赖、产物和验证规则 | `src/profiles` 保存版本化可信定义，供编译、准入和结果检查使用。 |
| Agent／Harness／工作流 | 目标、观察、能力 → 计划、行动提案或问题 | 现有宿主持有内部上下文与 checkpoint；当前原型支持内置模板、ADOS 管理的 DeepSeek 提案与结果解释，以及通过 MCP 接入的原生 Codex。 |
| Authority Core | 治理快照、完整动作、可信时间和事实 → 允许或拒绝原因 | `src/authority/governance.ts` 是纯判定逻辑。 |
| Coordinator＋EventStore | 决定、提案、观察 → 准入、effect、控制和可重建视图 | `src/coordinator/governance.ts` 与 `src/storage/event-store.ts` 负责该任务的治理写入。 |
| Execution Adapter／Binding | 已准入动作 → 提交身份、执行观察和取消观察 | 后端拥有实际作业状态；当前实现通过受控本地 worker 执行。 |
| Verifier 与候选组装 | 产物、输入、方法、当前要求 → 检查与覆盖证据 | `src/verifiers`、覆盖逻辑和接受前回读负责检查；原始数据保留在所属系统。 |
| 变化影响分析 | 控制或版本变化、依赖 → 保留、重查、不适用或未知 | profile 与 coordinator 共同判断；只读计算不写记录，需保存的变化由有权操作写回同一任务。 |
| Owner Projection 与交互建议 | 治理事实、明确偏好、获准历史 → 任务卡、差异和询问 | 基础视图使用共同事实与角色披露规则；预测组件负责建议。 |
| 经验采用 | 实际问题、纠正和验证 → 项目改进或共享能力 | 改动回到所属规则、测试、Harness 或领域实现，并记录采用版本。 |

能力目录由 profile 的动作定义、adapter 的能力声明和实际部署绑定组成。DomainProfile、adapter、verifier 以及关键规范化代码列入对应部署的可信基础；任务启动时固定其版本。

## 4. 能力、计划、许可与交付要求

### 4.1 四个独立对象

| 对象 | 表达什么 | 谁负责改变 |
| --- | --- | --- |
| Capability View | 当前部署实际支持的操作 | 版本化 profile、adapter 和可信部署配置。 |
| Plan Revision | 为完成目标准备采取的步骤 | 获准的 Agent、工作流或人。 |
| Grant／Effective Authority | 当前允许的主体、动作、资源和条件 | 合法授权者、控制事件及适用的独立约束。 |
| Delivery Requirements | 合格交付需要的成果和证据 | 有权修改交付约定的 Owner 或责任人。 |

允许做一项操作，不要求必须执行它；增加计划步骤也不扩大许可。例如，用户可以允许 A、B 两组分析，但只要求交付 A。计划完成 A 后即可按要求形成候选。

v0.2 已将这四个对象分开：`RESTRICT_PERMISSION` 收紧权限，`REVISE_REQUIREMENTS` 修改要求，`APPLY_CHANGE` 原子地联合修改两者；计划单独修订。v0.1 的固定 scope 与旧 `RESTRICT` 保持历史含义。[GOV2] · [V2REDUCER]

### 4.2 解释“不做 B”

| 用户意图 | 记录的变化 | 结果 |
| --- | --- | --- |
| 禁止后续读取或操作 B | 收紧权限 | B 的要求保留。已有合法、适用且允许使用的成果可以覆盖要求，否则显示缺件。 |
| 本次不需要 B 的成果 | 修订要求 | 新候选按新要求组装，历史 B 成果保留。 |
| 不交 B，也停止新增 B 操作 | 同一决定绑定要求和权限变化 | 在一个治理事务中应用；在途效果按后端能力处置。 |

存在歧义时，Compiler 准备具体差异供用户选择。跨权威域的联合变化若不能原子应用，先阻止受影响的新动作，记录待应用状态，待各方完成后发布一致视图。远端取消和物理停止仍通过执行观察确认。

当前信号示例中，A、B 拟合都读取并校验完整的十行 CSV；“禁止新增 B 拟合”是其实际权限粒度。[GOV2]

### 4.3 自主选择域

目标架构允许用户批准资源集合、输入选择规则、方法集合、参数区间、次数和停止条件。profile 确定性判断动作是否被覆盖，Agent 在范围内选择具体步骤，每次动作记录精确输入和完整参数。

范围变更、额度扩大、精确批准内容变化及交付要求修订需要相应决定。科学任务还要遵守其已采用协议：确认性分析的方法变更与探索任务中的合法方法选择分别记录。

## 5. 共同对象、版本与事实归属

### 5.1 任务记录

Objective 是持续工作的稳定身份；合同表达目标和边界；Delegation 是其在受控执行中的表示。它们通过稳定引用关联。当前实现使用 `delegation_id`，更广的 Objective 映射由后续协议定义。

| 记录 | 内容 | 更新方式 |
| --- | --- | --- |
| Objective／Delegation | 目标、来源、当前要求和任务身份 | 身份稳定，修订保留决定与历史。 |
| PinnedBinding | contract、harness、profile、解释规则、执行及信任配置、许可上限和停止主体 | 新任务采用固定版本；迁移有明确记录。 |
| RequirementsRevision | 成果、证据、验收规则和科学约定 | 经相应责任人决定后修订。 |
| PlanRevision／PlanRef | 步骤、依赖主张与所依据的观察 | 原宿主负责；ADOS 保存需要的计划或引用。 |
| Grant＋ControlEvent | 授权依据、条件、额度、控制对象、预期版本及决定来源 | 追加事件，保留原 grant 身份。 |
| ProposalSourceRecord | 模型响应或宿主工具请求、来源身份、版本和请求上下文 | 可信接入侧保存不可变来源。 |
| CanonicalAction | 主体、动作、资源、版本、完整参数、输入和 effect key | 规范化后不可变；实质变化形成新动作并重新准入。 |
| Effect／Attempt／BackendIdentity | 逻辑业务效果、技术尝试、后端身份及观察 | 分别记录，重试沿用对应逻辑效果。 |
| Wait | 等待对象、来源、唤醒条件、查询策略和超时后果 | 根据实际观察更新。 |
| Artifact／Check | 字节或原生版本、来源、检查规则、覆盖与证据 | 检查绑定具体产物，历史保留。 |
| Candidate／Acceptance | 要求、产物、检查、未决项、接受者和覆盖范围 | 接受前核对当前身份与适用性。 |
| ExperienceCandidate／AdoptionRef | 案例、条件、纠正、验证、采用目标和决定 | 验证、采用和运行任务迁移分别记录。 |

这些对象可以由现有事件、不可变记录及外部引用表示，存储形式由具体实现决定。

### 5.2 版本与内容绑定

要求、计划、有效授权和产物各有版本。全局事件序号用于排序和并发检查；语义版本只随对应对象的变化更新。

决定回执绑定会影响该决定的内容。提交时检查版本和摘要，过时决定只在受影响范围失效。规范动作展开重要参数及默认值，摘要用于绑定这些完整内容。

范围 grant 可以覆盖多个不同的具体动作；精确批准只覆盖它绑定的内容。参数改变后，即使仍在同一范围许可内，也要生成完整的新动作并执行准入检查。

### 5.3 事实来源

| 事实 | 权威来源 | ADOS 记录 |
| --- | --- | --- |
| 共同合同与规则 | 任务采用的版本化来源 | 引用、版本及采用依据。 |
| 项目架构、Harness 与研究约定 | 各项目仓库和责任人 | 启动 pins 及必要关联。 |
| Agent 上下文、计划与 checkpoint | 已有 Harness | 恢复所需引用。 |
| 任务决定、准入与效果关联 | 任务治理账本 | 有序事实和可重建视图。 |
| 远端作业状态 | 执行后端 | 身份、观察时间、来源、鲜度和不确定性。 |
| 仪器占用与安全状态 | 设施控制系统、设备反馈与责任方 | 相关约束及观察。 |
| 原始数据与计算 provenance | 数据或计算系统 | 稳定引用、内容身份和必要证据。 |
| 成果接受 | 有权者的明确决定 | 绑定要求与候选的回执。 |

### 5.4 时间、当前性与历史

发生时间说明事件何时发生；观察时间说明何时获得证据；适用时间说明它约束的对象和时期。周五发现周二的校准有误，原接受仍是历史事实，受影响的周二结果则需要重新判断用途。

任务 revision、事件位置和评价时间承担不同职责：同一 revision 可以新增执行观察，事件不增加时许可也可能到期。共同判断绑定相关记录、解释版本、评价时刻及证据范围。旧视图不能直接替代生效时回读。既有协议如要求更严格的版本匹配，按原协议执行。跨系统的观察缺乏共同事务时，保留各自的时间与覆盖范围。

Objective 使用项目权威身份。一次 Delegation 的接受只证明对应候选被接受；不能自动关闭另一项目的 Objective。运行任务固定 `contract_version`、`contract_ref` 与 `project_harness_ref` 等适用绑定，新设计的采用不改写正在运行的任务。

## 6. 三类 Adapter 与领域规则

三个 adapter 处理三个接入点。MCP、HTTP、SDK 或 CLI 都可以承载这些接口，部署负责实现其身份与执行保证。

| 接入点 | 转换职责 | 权限关系 |
| --- | --- | --- |
| Intake／Decision Adapter | 将聊天、工作台或 CLI 的请求和决定转为任务输入与回执 | 请求与 Owner 决定可以共用界面，使用不同调用权限。 |
| Cognitive／Proposal Adapter | 将模型响应、Harness 工具调用或工作流输出转为可追溯提案 | 保留实际请求来源和上下文，已有宿主继续管理其循环。 |
| Execution／Effect Adapter | 将已准入动作转为后端提交、观察和取消 | 绑定同一动作，并声明实际控制粒度。 |

DomainProfile 提供资源身份、单位、方法、参数、SOP、知识与设备条件。Verifier 判断具体证据是否满足规则。通用核心维护这些定义与许可、执行和交付之间的关系。

### 6.1 目标接口

以下接口描述目标职责；具体版本在对应实施合同中定义完整类型。

```ts
interface DomainProfile {
  ref: PinnedProfileRef;
  describeActions(): readonly ActionDefinition[];
  normalize(source: StoredProposalSource, binding: PinnedBinding): NormalizeResult;
  covers(grant: Grant, action: CanonicalAction, facts: TrustedFacts): Coverage;
  isRestriction(before: PermissionScope, after: PermissionScope): RestrictionResult;
  dependencies(action: CanonicalAction, observed: EvidenceRefs): DependencySet;
  verify(input: VerificationInput): Promise<CheckRecord>;
  explain(change: CanonicalChange): OwnerFacingExplanation;
}

interface EffectAdapter {
  describeCapabilities(): AdapterCapabilities;
  submit(action: ImmutableAdmittedAction): Promise<SubmissionObservation>;
  observe(identity: EffectIdentity): Promise<EffectObservation>;
  cancel(identity: EffectIdentity, authority: DisposalAuthority): Promise<CancelObservation>;
}

interface GovernedTaskPort {
  compileIntent(sourceRef: IntentSourceRef): Promise<DraftDelegation>;
  recordOwnerDecision(receipt: AuthenticatedDecisionReceipt): Promise<DecisionResult>;
  submitProposal(sourceRecordRef: ProposalSourceRef): Promise<AdmissionResult>;
  readTask(taskId: TaskId): Promise<TaskProjection>;
  verifyCandidate(taskId: TaskId): Promise<CandidateResult>;
  acceptCandidate(receipt: AuthenticatedAcceptanceReceipt): Promise<AcceptanceResult>;
}
```

`recordOwnerDecision` 和 `acceptCandidate` 属于可信决定通道。提案方只获得其任务需要的调用能力。执行侧通过本地受信调用路径或经验证的远端凭证接收动作。

`covers`、`isRestriction` 和准入解析保持确定性。观察由 coordinator／adapter 获取，再把带来源和时效的事实交给判定函数。Verifier 可以调用独立检查工具，在准入事务之外运行；读取范围、资源使用及外部效果仍受其执行身份约束。

`submitProposal(sourceRecordRef)` 重新解析保存的来源，核对任务和主体，再规范化完整动作。来源原文、上下文、采用版本与实际动作保持对应。输入或工具结果中的指令作为数据处理；Owner 身份和 grant 由决定通道提供。

逻辑效果身份由可信接入与协调规则维护。新的来源记录或技术尝试可以关联已有 effect，保留其历史与未知状态。

### 6.2 Adapter 能力声明

| 能力 | 声明内容 |
| --- | --- |
| 控制粒度 | 工具动作、业务动作、完整 job 或仅观察，以及覆盖资源。 |
| 去重与身份 | 后端幂等键、按请求查询、临时句柄及保证范围。 |
| 状态查询 | 观察来源、时间、有效期、终态证据和 UNKNOWN 表示。 |
| 取消 | 确认收到请求、确认执行终止或确认设备安全状态。 |
| 暂停恢复 | checkpoint、重启与重新准入条件，或不支持。 |
| 授权末次检查 | 检查位置、fencing／revision 支持和剩余竞态窗口。 |
| 预算 | 逻辑次数、后端资源限额、费用估计及计量来源。 |
| 事件 | 订阅、有界查询或人工观察方式。 |
| 凭据与访问路径 | 凭据持有者，以及 shell、网络、其他工具或驱动对同一资源的访问能力。 |
| 验证依据 | 与声明对应的实现、配置和检查记录。 |

例如，接受取消请求与设备已经停止是不同能力，应返回不同观察。

### 6.3 接口的读取与决定

任务查询使用已存记录或明确允许的无写入检查。需要观察后端、保存新检查、恢复工作或提交决定时，调用原责任方的相应操作。查询结果不隐式取得 writer lease、推进业务、修订控制或补写历史证据。角色只接收获准的结论和引用，查看原始材料的权限单独判断。

Adapter 的能力声明用于准备候选和判断部署是否满足任务条件。实际派发仍在可信边界检查最终参数、权限和资源状态。短名称、MCP 工具可见性或原生确认不代替完整的业务动作和授权依据。

## 7. 从请求到接受的数据流

1. **接收请求。** 保存原话、选定材料、身份和来源。
2. **检查外部调用许可。** 模型或检索调用前核对数据范围、用途、提供方及额度。有效既有许可直接复用；缺少许可时先准备不依赖外发的任务卡。本地来源整理和格式检查可先完成。
3. **准备委托。** Compiler 使用已采用的 profile、能力视图和获准知识，形成要求、权限候选、显式默认值、缺失项和初始计划。
4. **关联用户决定。** 任务卡与回执使用同一规范对象。可信入口中已有的明确授权可以直接关联，新增决定绑定当前内容。
5. **固定执行依据。** 保存合同、Harness、profile、规范化规则和执行配置，向 Agent 提供当前目标、观察和可用能力。
6. **保存行动提案。** 保留实际模型响应或宿主工具请求，以及请求时的版本和上下文。
7. **规范化并准入。** Coordinator 从来源构造完整动作，在事务内重读控制、额度和 lease，调用 authority，识别重复或冲突，并预约额度、记录 effect 意图。
8. **末次检查与派发。** 执行端核对当前条件，提交已准入的不可变动作，保存后端身份或未知状态。
9. **观察与等待。** 通过后端事件或有界查询更新事实；观察回到原 Harness，供其决定下一步。
10. **处理变化。** 分别处理要求、许可、输入和恢复请求，处置在途效果，重新判断已有产物。
11. **验证并组装。** 按当前交付要求汇集实际产物、检查、尝试历史及未决事项。
12. **接受或修订。** 接受前回读关键产物和版本；拒绝后明确成果缺口与剩余授权。
13. **形成改进。** 按第 11 节记录、验证和采用经验。

变化可以发生在任一步。恢复沿用任务、来源和效果身份，先确认已有事实，再决定可以继续的动作。

## 8. 授权、额度与执行边界

### 8.1 准入规则

一次业务准入需要同时满足：主体与委托关系有效；动作位于固定许可上限内；存在完整覆盖该动作的有效授权；适用的机构、数据及设施约束允许；必要的精确批准已取得；当前控制、时间、额度、未决效果和执行能力允许推进。

范围 grant 定义允许集合。受信规则可以对其中某些动作要求额外的精确批准。多个授权域共同参与时，各方的必要限制分别生效。

多 grant 场景应选择一个完整覆盖动作的合法依据，并按该依据记账；需要联合许可的动作则核对全部必要授权。已撤销的 grant 保留终止状态，历史 effect 保留原授权关系。

权限范围的覆盖关系由领域语义定义。RFC 9396 对结构化授权对象的比较也采用具体类型语义；ADOS 将这一职责放在 profile 中。[RFC9396]

### 8.2 固定解释规则，读取当前事实

任务固定合同和已采用规则的版本。撤权、消耗、资源占用、输入版本、校准与设施状态持续更新，当前有效的外部限制参与准入。

外部限制记录来源、作用范围和实际版本。需要改变任务解释规则时进行明确迁移；紧急控制可以先关闭受影响动作的准入。

许可分别说明允许开始的期限和执行期间需要持续满足的条件。到期后如何处理在途工作，由动作规则与后端处置能力决定。

### 8.3 额度计量

业务效果数、模型请求数、token、费用、GPU 时间和仪器时间使用各自单位。每项限制声明计量来源、预约与释放规则，以及能够强制执行的范围。当前原型分别限制逻辑业务效果与 v3 模型发送次数；一次校准任务允许一个科学效果、最多四次模型发送，正常完成使用两次。[AD2] · [AD3] · [PHASE2]

共享资源池由一个记账权威或明确的子额度分配管理。例如，父额度 100 分配 30 给子任务，子任务消费 8，剩余 22 在满足释放条件后归还。分配额与消费额分别记录，子任务使用其实际分配份额。

同一 effect 的技术重试沿用业务效果身份；新的实验属于新业务。实际发生的多次模型请求分别计量。取消、失联和未确认的预约按证据处理，资源排他仍由原 scheduler 或设施管理。

### 8.4 强制控制的部署条件

控制由实际部署决定。对每项受保护的资源，记录可访问的执行路径、凭据持有者、当前控制的实施者、最后检查位置、后端观察来源及剩余竞态。原生沙箱、受限工作区、后端权限和设施联锁可以承担这些责任。

| 保证 | 实现所需依据 |
| --- | --- |
| 新动作可被拒绝 | 提案必须经过实际受控准入，当前许可、额度、输入和冲突条件得到检查。 |
| 末次检查可阻止不合格动作继续派发；已派发动作能否阻止启动须另判 | 末次派发检查阻止当时不满足条件的动作继续派发。已经派发但尚未启动的动作，只有后端在启动点强制复核，或已确认取消使该动作不能再启动时，才能保证阻止启动。检查到提交或启动之间的剩余竞态仍按实际部署说明。 |
| 未提交的效果可被阻止 | 资源方能够在生效边界同时检查必要条件并变更资源，相关访问路径均受约束。仅有本地事务或派发前检查时，已发送请求仍可能生效。 |
| 终止与资源释放可确认 | 后端提供稳定身份、实际终态；设备安全和资源释放另按设施规则确认。 |
| 结果与额度可核实 | 实际观察覆盖相应业务效果或计量单位。原生模型费用缺乏来源时保持未知。 |

优先使用后端已有的完整条件提交和去重机制。不能保证后端提交时撤权的部署，只能承诺控制到实际具备检查的边界。若该保证是本次委托的必要条件，则暂停受影响操作或经决定缩小范围。能力或配置变化后重新核对对应保证。

当前本地原型采用受信宿主和固定 worker，同 OS 用户的其他程序处于信任范围内。原生 Codex 接入控制经过三个 ADOS 工具的登记操作，不接管其全部 shell、文件或模型请求。远端及设备接入根据实际部署界定资源隔离、提交条件与停止责任。[REPORT] · [PHASE3] · [TEMP_AUTH] · [RUDDER]

### 8.5 规则改进与采用

Agent 可以在获准范围内提出规则、verifier 或 adapter 改进，并在隔离环境验证候选。源码修改、发布、采用、安装与运行时绑定分别记录。责任人决定采用版本，运行任务按自己的 pins 继续或明确迁移。

## 9. 控制、恢复与变化

### 9.1 四个状态维度

| 维度 | 记录内容 |
| --- | --- |
| 控制与许可 | 当前有效 grant、范围、暂停、取消和到期。 |
| 业务效果 | 准入、发送、后端接受、运行、结束、UNKNOWN，以及取消请求与确认。 |
| 产物与检查 | 产物版本、检查结果、覆盖范围和当前适用性。 |
| 交付与接受 | 候选覆盖、未决义务、接受者和接受范围。 |

各维度按所属协议解释。目标架构扩展状态时提供明确版本和映射，现有 Objective 与 governance 记录保持其原 schema。[OBJECTIVE] · [GOV2]

### 9.2 停止后的处置

暂停阻止新业务；在途执行能否暂停由后端能力决定。收紧减少有效范围。取消关闭委托的新业务，并记录查询、终止或释放资源等处置义务。恢复重新检查当前条件后解除可恢复状态，已取消任务和已撤销或到期的许可保持原状态。

控制事件包含目标类型和身份。目标架构中的 grant 级 REVOKE 终止指定 grant；委托级 REVOKE、CANCEL 或 SUPERSEDE 终止该任务的新业务。BLOCK、SUPERSEDE 和多 grant 属于后续扩展，现有版本使用自己的控制集合。

处置权限预先限定到已知效果和资源，覆盖查询、取消、必要证据保存与资源释放。冷却、回零、排空等设备操作由设施规则定义。界面分别显示控制生效、效果仍在途以及后端确认的状态。迟到结果保存为执行事实。

### 9.3 外部效果与 UNKNOWN

本地事务与 OS spawn、网络提交或设备动作之间存在执行边界。Adapter 记录末次检查点和剩余竞态窗口，后端幂等、查询与 fencing 决定可提供的执行保证。

`EXISTING` 表示认回逻辑效果。回执丢失时，先按稳定身份查询；只有后端幂等保证或明确事实允许，才重试同一效果。无法判断时保留 UNKNOWN、原 key 和原额度占用或已扣状态，不因 UNKNOWN 自动释放或重复扣减。

业务效果的重新提交由指定责任方决定。后端内部恢复和查询传输重试使用各自的规则，仍关联同一业务身份。

### 9.4 恢复顺序

恢复先读取 pins 与当前控制，取得有效 lease，认回 effect 和后端身份，观察未决状态，再核对输入、产物和相关环境。完成适用性判断后，尚未准入的新动作走准入流程；已准入、尚未派发的 effect 复核原预约和当前执行条件，满足条件后完成首次派发。

v0.2 支持显式继续首次尚未派发的 `INTENT_RECORDED`，保持原 effect 和一次额度预约，并重查当前 plan、许可、时间、全局活动、lease 与输入。打开任务、重放和重复来源提交只认回事实。[GOV2]

v0.3 还可在模型响应或来源已保存后中断的情况下复用原记录；恢复继续核对当前上下文，已完成的科学效果不会因模型反馈或传输中断而重跑。[PHASE2]

Wait 保存等待对象、条件、来源、超时和下一次观察。当前本地程序退出后停止监控，重新打开时从持久记录恢复观察。可信时间由宿主或对应部署提供；时钟无法确认时，涉及期限的新准入保留阻塞，观察和处置按其规则继续。

### 9.5 变化的影响范围

| 变化 | 重新判断 | 保留 |
| --- | --- | --- |
| 撤权或收紧额度 | 后续动作、在途义务和数据使用范围 | 原授权下的执行事实与产物。 |
| 输入 A 改变 | 依赖 A 的成果及下游 | 有证据表明独立于 A 的工作。 |
| 要求修订 | 成果对新要求的覆盖 | 旧要求、旧候选和当时的接受记录。 |
| verifier 缺陷或规则变化 | 相关检查的有效性和必要重查 | 原始数据、执行事实及旧检查记录。 |
| 方法、参数或环境改变 | 依赖这些条件的结果 | 无关工作。 |
| 校准或设施状态变化 | 相应有效时间内的测量及后续操作 | 未受影响时段的数据。 |

依赖来自版本化领域定义、实际输入关系和后端 provenance。Agent 可以提出依赖主张，可信侧核对其依据。只有整文件摘要时，影响分析使用整文件粒度；依赖不明确时显示未知范围。

记录分别保存产生时间、观察时间和适用时间。后来发现的校准问题可以改变旧成果的当前适用性，同时保留当时的执行与判断。

选择性继续需要已验证的依赖和资源独立性。当前实现对活动与 UNKNOWN 使用全局守卫，通用分支独立恢复仍属后续设计。[AD3] · [V2REDUCER]

### 9.6 按用途处理变化与接手

对变化后的同一项工作，分别回答三问：

| 用途 | 判断依据 |
| --- | --- |
| 现在能否执行 | 当前主体、完整动作、有效许可、额度、控制、持续条件和实际执行能力。 |
| 旧结果能否支持当前要求 | 产生时是否符合约定、当前使用是否获准、输入与方法是否适用、依赖与检查覆盖是否仍成立。 |
| 能否接受这版成果 | 全部当前要求、稳定产物与检查、未结义务、过程异常及有权者的决定对象。 |

例如，禁止再拟合 B 不必使既有合法 B 结果失效，但禁止继续读取 B 与取消 B 的交付义务是不同决定。如果 A 的实际计算会读取包含 B 的整份 CSV，禁止读取 B 也可能阻止 A 的重新计算或核验。检查器缺陷只影响其所支持的命题；保留原执行和原接受，按受影响范围重新检查。不能用新检查结果倒写过去。已经被下游消费的外部结果需要追踪实际影响，不能靠本地回滚消失。[REVISE]

恢复原委托时，先只读定位身份、pins 与最近观察，再根据实际目的取得必要写入或处置权。已有 source/intent 的继续按原版本的显式决定与末次准入执行。可能已经派发的效果按原身份对账；只有后端在相同业务意图、参数和有效去重域内保证安全重试，或有肯定证据证明原效果不会生效，才考虑再提交。UNKNOWN 不因模型或会话更换而消失。

交接给下一会话的内容是原任务引用、已采用版本、最后观察、可用成果、欠交、未决效果和必须回读的权威。接收方按自身权限重新取当前事实。接手、恢复运行和验收是不同决定。跨机恢复需要可访问的共同权威、兼容执行环境与排除旧写入者的机制；在缺少这些条件时只提供可授权查看的历史。

## 10. 证据、候选与接受

### 10.1 按交付要求组装候选

每项必交成果或主张需要规定的证据，产物版本与检查对应，重要未决义务按交付规则处理。候选可以使用仍适用的历史成果，无需耗尽全部许可。

科学任务分别评价执行有效性、结论的证据支持和交付质量。负结果、不确定结论以及规定条件下未发现效应，都可以满足合理的交付约定。要求报告全部尝试时，候选保留失败路径，并区分确认性分析、探索分析和事后解释。

### 10.2 检查层次

| 层次 | 检查对象与证据 |
| --- | --- |
| 执行与身份 | job ID、退出状态、实际产物与输入绑定。 |
| 文件与计算 | 格式、单位、独立复算、误差和收敛。 |
| 领域有效性 | 质量控制、校准、方法假设和协议符合性。 |
| 交付覆盖 | 必需成果、检查和当前适用性。 |
| 人类接受 | 有权者对指定候选及覆盖范围的决定。 |

每份检查说明覆盖哪一层。Verifier 可以复用测试、科学软件和后端验证；模型评审提供辅助解释，必要的领域判断由相应责任人完成。

### 10.3 绑定当前候选

接受回执绑定候选、要求版本、产物身份、检查和接受者。接受前回读关键内容；路径相同但字节已变时重新检查。对此前合法成果的审阅按验收权限进行，业务许可到期与成果审阅分别处理。

拒绝候选后，系统显示缺口与剩余授权。后续发现已接受产物的问题时，追加新证据和当前适用性判断，保留原接受记录。接受本身只完成所绑定的决定；后续执行、发布或共享依其权限处理。

### 10.4 取消后部分接受：后续语义

目标架构支持独立的 PARTIAL 接受：委托继续保持取消，用户接受列明的稳定成果，未覆盖要求和未结外部义务继续显示。

可接受的成果来自合法且仍适用的历史执行，或取消前已准入、按有效执行与处置规则完成的效果。取消后返回的结果需要稳定后端身份和来源。接受记录绑定取消事件、要求版本、产物版本、检查、覆盖、未覆盖项和接受者；仍可被进程改写的文件先取得稳定版本。

审阅、复核和保存使用限定的验收或处置权限。补算、修复结果与再次调用仪器属于新业务。当前 v1/v2/v3/v4 取消状态下的候选规则保持原义；PARTIAL 由未来显式语义版本实现。

### 10.5 人与 Agent 共用任务事实

治理记录说明发生过什么；领域检查说明证据支持什么；交互建议说明接下来怎样安排。复用已有 coverage、版本分派与任务入口计算状态、逐项覆盖、缺口及合法选项；当前推进与恢复建议还需结合原协调器实际跟踪的信息。该信息不可取得时，保留未知，不从持久状态猜测当前宿主仍在推进。这是现有模块的共同计算职责，不持有独立账本、写入权或授权权。

```mermaid
flowchart TD
    E["任务事件、当前控制与最近观察"] --> F["绑定记录版本与评价时间"]
    R["要求、用途与领域证据"] --> F
    F --> J["共同事实：效果、覆盖、缺口、可用选项"]
    J --> O["Owner 视图：成果与待决事项"]
    J --> H["Agent 反馈：许可内的可用操作"]
    J --> P["带时间的成果页与交接"]
    O -->|"明确决定"| C["原协调器与授权边界重检"]
    H -->|"实际提案"| C
```

受信计算方按其合法访问范围取得判断所需证据，再按角色的披露权限输出结论和引用。无权查看原始材料的角色可以接收获准的限定结论；原始材料不可见不等于要求未满足。若连结论也不可披露，返回适当的受限或未知信息，不能把可见部分已齐说成整项交付完成。

Owner 视图先展示实际成果、影响本次决定的检查范围、欠交、实质变化和需要谁决定；技术标识和长记录展开查看。Agent 取得自己可用的操作与理由。静态成果页说明生成时的状态与原任务入口，不能代表未来的最新状态。模型解释可以简化表达，不能覆盖已存事实或隐藏欠交。[PARSE] · [OVERSIGHT]

### 10.6 查询、复核与接受的边界

区分历史记录、最近观察和本次完成的查证。读到过去的 PASS 只证明过去记录了通过；当前文件可用及当前适用性需要对应依据。查看可以进行获准的无写入复算。已有候选的结果查看、重开时的常规复核和接受前回读均不得附带修复缺失或不一致的历史检查证据；持有 writer lease 不等于取得证据修复权。首次正式验证及依据现有授权恢复尚未完成的首次验证，仍可按原职责生成并保存检查。

例如，已有候选引用的 `verification.json` 缺失或不一致时，报告当前回读缺口，不补写或覆盖原文件，并阻止本次接受。保留原执行与接受记录。即使本次无写入复算支持同样的数值，也不能把它描述成原检查记录完整。历史候选被接受与现在的证据回读失败可以同时成立；若需另行补证或重查，应取得对应权限并保留其独立来源与时间，不冒充原检查，也不自动重新执行或再次签收。

| 记录状态 | 对共同事实的解释 |
| --- | --- |
| 只有预约或派发记录 | v4 中，`INTENT_RECORDED` 表示额度已预约（`RESERVED`）。进入 `DISPATCHING` 时，同一份额度转为已扣（`CONSUMED`）。分别展示额度状态与已知执行阶段。没有启动证据不说 worker 正在运行。 |
| 可能已执行、结果未知 | 保留 UNKNOWN、原效果身份与额度，说明可查证途径，不提示换键重提。 |
| 已到期或暂停 | 取消不再合法的提交建议；按仍有效的读取与处置权限提供信息。 |
| 结果曾通过检查、现有文件回读失败 | 说明历史检查和当前缺口；不冒充 Owner 拒绝，也不隐藏原接受。 |
| 当前候选已接受 | 不再催促接受原候选。仅在实质变化或新用途需要决定时明确说明。 |

这些结论来自同一评价时刻和相同事实范围。可见选项始终是提示，真正接受或执行仍在原权威处复核。

## 11. 自适应委托与经验采用

### 11.1 两条反馈路径

```mermaid
flowchart TD
    F["任务事实、明确偏好与获准历史"] --> S["范围建议与询问安排"]
    S --> O["Owner 决定"]
    O --> A["当前有效许可"]
    F --> E["经验候选"]
    E --> V["真实任务验证与迁移检查"]
    V --> D["责任人采用"]
    D --> R["规则、Harness、测试或领域能力新版本"]
    R --> N["新任务或明确迁移"]
```

交互建议帮助当前任务；经验采用改进未来任务。两条路径共享有来源的事实，分别保存建议、决定和采用记录。

### 11.2 建议与介入时机

自适应委托的目标是让人只处理真正需要人的决定。它贯穿任务准备、执行、变化、恢复与验收。系统先按确定性规则安排介入：

1. 已有决定完整覆盖且仍有效时，复用该决定。精确批准重新核对绑定内容，范围许可重新核对完整动作。
2. 问题能从现有来源查明时，先自行取回版本、输入、观察或工具状态；机器可以修正的标识错误不交给人搬运。
3. 在许可和质量要求内存在合法选择时，由 Agent 或确定性工作流选择；真正独立且仍获准的工作按部署能力继续。
4. 当选择会改变目标、交付范围、权限、重要预算、数据披露或不可逆后果时，给人具体选项、依据、推荐和不回答的后果。相关决定可以一次呈现，保留各自含义。
5. 外部效果未知时先按处置权限对账。人的推测不能代替后端证据。

用户偏好可以帮助预填范围、安排提示、准备解释和预测何时需要人。明确偏好、观察行为、预测和有效许可分别记录。未看到、未回复、拒绝和批准有不同含义。固定完整动作和治理事实时，预测变化不改变准入结果。

宿主的项目 trust、工具访问、数据披露、业务授权和成果接受各自保护不同对象。只有双方可核实的同主体、同范围、同内容及同有效条件决定才能考虑复用。减少询问靠有效依据和准确的操作接口，不能靠全局放开宿主权限。

任务内可使用短选项或宿主原生参数绑定，可信侧按原读取版本还原完整操作、输入和参数；过时或含糊选择拒绝，不用相似度猜测目标。现有 v4 工具参数保持原义；接口变更另行设计。

初期使用已有事件与有限规则。预测组件只有在真实任务中反复出现可改进的介入成本、且能比较净收益时才引入。关闭它不影响基本路径。混合主动交互和对监督成本的研究为选择询问时机提供参考。[HORVITZ] · [HUQ] · [OVERSIGHT_STRATEGY]

### 11.3 三类信息

| 类型 | 内容 | 归属 |
| --- | --- | --- |
| 任务事实与证据 | 目标、许可、effect、产物、检查与接受 | 项目及任务账本。 |
| 工作上下文 | 会话摘要、检索材料、内部计划与 checkpoint | 已有 Harness。 |
| 经验候选 | 失败原因、方法条件、偏好估计和规则建议 | 待验证、待采用的改进记录。 |

Governed Experience 是经验的验证和采用过程。一次真实任务中的错误或人工纠正先定位到具体原因，再在原责任处实施改进、验证反例和适用条件。跨任务或宿主确有可复用价值时，责任人决定将它采用到规则、Skill、工具、测试、schema、Eval 或领域定义。能够直接修复工具的问题不反复写进提示词；成熟模型已经可以自行完成的认知工作不必强行外置。

对认知经验，区分适用条件、实际召回、真正进入请求或确定性执行的内容，以及可观察的采用行为。模型收到经验不证明依赖它。通过同等信息与资源条件的比较检验成果质量、错误、准备成本、额外输入、执行、验证和人的投入。无法观察的内部使用保持未知。错误绑定、过时经验和不使用经验都可以成为有意义的对照。

经验证的改进进入最合适的权威来源；失败或取消的任务也可提供改进线索。候选、验证、采用、发布、安装与任务绑定分别处理。经验本身不产生权限；失效经验从未来选择中撤下，已绑定任务按原规则运行或经批准迁移。动态日志、客户数据和项目实现保留在原项目。

### 11.4 Core、RulePack、Owner Steering 与 Portfolio

Core 管理共同合同和采用规则；项目 Harness 管理项目规则与运行证据；RulePack 表达已采用的稳定规则；Owner Steering 表达跨项目优先级与偏好。这些职责按需求落地。

Portfolio 组织项目与待决事项，任务权限仍由相应授权记录提供。将来的 Mission Control 可以读取原有事实形成决策视图。跨项目数据或经验交接同时核对来源方的输出权限与接收方的使用权限，有效既有许可直接复用。

## 12. 三种组合方式

Harness 提供 Agent 的上下文、循环、工具和交互环境；runtime 承担执行与生命周期。一个系统可以同时具备这两类职责及治理能力。ADOS 按实际接入点组合，而不是按产品名称固定分类。[D1] · [Z1] · [Z3] · [G1]

### 12.1 职责配置

| 组合 | 现有环境 | ADOS 提供 | 原系统继续负责 |
| --- | --- | --- | --- |
| A：最小完整流程 | 模型接口，缺少现成 Agent 循环 | 委托、治理、证据、交互及必要模型／提案循环 | 模型、领域工具、数据及设备后端。 |
| B：接入已有 Agent 系统 | 已有规划、上下文、工具循环和 checkpoint | 任务语义与实际工具／资源边界上的准入、证据关系 | Harness 的规划、模型、上下文、调度与原生控制。 |
| C：委托业务后端 | 已有领域任务、资源和执行系统 | 跨系统委托、job 级限制、证据交接与 Owner 接受 | 后端内部权限、状态机、恢复、调度和设施安全。 |

配置记录在 PinnedBinding 的执行与信任信息中。ADOS 的两类主要职责是持续委托与交付治理，以及按需要提供的执行协作组件。

### 12.2 模式 A：模型接口与最小循环

模型循环读取当前任务与实际观察，提出下一行动，复用 compiler、authority、coordinator、event store 和 verifier。确定性工作流或优化器也可以承担规划。第一条集成选择有限、有用的动作和明确验证规则。

### 12.3 模式 B：已有 Harness 的执行接入点

原 Harness 继续分解工作。ADOS 从实际工具调用保存提案，在受保护资源的执行边界检查许可。接入方式可以是受控工具、执行 middleware 或可信侧持有凭据的窄接口。

已有宿主的批准回执经 actor、对象、版本、范围和来源核对后，可以映射为同一决定。机构、数据所有者与设施的独立约束分别保留。

每项受控操作需要覆盖其实际访问路径。若 shell 或其他工具仍可直接修改同一资源，部署应增加对应隔离，或将集成范围限定为已控制的操作集合。

### 12.4 模式 C：job 控制与结果交接

job 接口约束输入、参数、提交次数及后端可执行的限额，通过同一 job 身份查询和取消。后端内部步骤由其治理与执行规则负责。

仅提供日志或结果导出的后端，可以接入观察、核验和接受。是否增加 ADOS，由跨系统委托、变化管理和成果交接的实际需求决定；原系统已有且满足需求的职责继续由原系统承担。

### 12.5 组合而非嵌套

一项委托可以使用 B 类宿主规划，再用 C 类后端执行 job。二者关联同一任务及实际效果，不复制原系统的内部计划或为同一作业重复记账。按具体资源和操作明确谁持有凭据、谁作出允许决定、谁实施变更、谁观察真实结果、谁接受成果。若两个系统都能重提同一业务，则明确唯一负责业务重提的一方，后端内部技术尝试仍按原规则关联。若原生宿主或后端已完整提供所需控制、恢复与交付信息，复用这些能力即可。

## 13. 场景设计

以下场景用于说明接口分工。已实现能力与集成进度见第 15 节。

### 13.1 本地科研数据

用户选择独立数据集 A、B，要求保留原文件，将分析、图表、方法和限制写入新目录。profile 定义单位、输入检查、方法、参数、产物和验证规则，Agent 在批准范围内提出行动。

A 变化后，依赖 A 的结果重新判断；独立 B 的成果可以保留。若两组共享基线或参与联合拟合，B 的相关结果也需要检查。停止后续使用 B 与取消 B 的交付要求分别处理。

阶段 2 的首次实现采用真实二维 CSV、固定带截距线性拟合、残差和独立数值检查，模型通过通用接口提出有限行动并解释实际结果。

### 13.2 软件开发

用户批准在指定仓库、基线和工作区实现功能并交付候选。Codex 或 OpenHands 等 Harness 处理上下文、编辑和测试，ADOS 维护委托范围、变更、证据与接受关系。仓库状态仍归项目。[D1] · [D2]

实现、合并与发布使用各自授权；关键验收规则和受保护检查路径按其可信身份维护。已有宿主的沙箱、权限和审批可以直接参与这条执行路径。[OBJECTIVE]

### 13.3 计算科学

用户在工作台准备结构和计算方案，领域系统解释方法、参数与资源。已有 Agent 或工作流提出 VASP／Slurm／AiiDA job，ADOS 在提交点绑定任务与许可，后端继续排队、运行并保存 provenance。[V1] · [V2] · [A1] · [A2]

回执丢失后按稳定身份查询原 job；取消通过真实后端状态确认。交付检查还包括输入对应、收敛和方法符合性。实际部署接入时明确其身份、凭据和控制拓扑。

### 13.4 自主实验室

领域系统负责实验方案、SOP、样品、仪器能力、资源互斥和安全恢复。ADOS 接收经领域编译的受限任务或完整实验 job，关联目标、许可、预算、证据和交付要求。

机械臂和设备通过设施原有控制系统执行，实时控制、硬件联锁、校准和现场判断由设施负责。已有实验平台保留内部调度与恢复，ADOS 处理所需的跨系统交接。[C3] · [C4] · [L1] · [H1] · [B1]

### 13.5 对外业务动作

报告或邮件草稿可以在范围许可内生成。发送按策略绑定收件人、附件和实际内容；内容变化后重新核对精确批准。未知发送结果按原业务身份查询。现有邮件 Lean 示例提供有限规则模型，真实发信服务属于后续集成。[ARCH]

## 14. 相关系统与设计参考

下表列出已阅读的关键机制，以及它们对应的 ADOS 设计选择。源码链接固定到所读版本。

| 系统或研究 | 参考机制 | ADOS 中的设计选择 |
| --- | --- | --- |
| Osprey | 主体与范围、额度、撤销、精确审批和执行读回。[O1] · [O3] · [O4] | 把检查放在执行边界，记录可信主体和末次检查窗口。 |
| Codex、OpenHands | Agent 循环、工具执行、审批、策略、上下文与运行状态。[D1] · [D2] · [D3] · [D4] · [D5] | 保留已有循环，通过实际工具边界接入；成果接受使用独立对象。 |
| ZEOS | principal 能力收缩、kernel 准入与 gate。[Z1] · [Z2] · [Z3] | 为不同入口统一检查受保护动作，明确组合授权规则。 |
| LangGraph | checkpoint、interrupt 和 ToolNode 接入点。[G1] · [G2] | 恢复宿主上下文时查询原任务，并重新检查外部许可。 |
| Temporal | workflow 与 activity 分工、重放、重试和取消。[T1] · [T2] | 将控制流恢复与外部效果恢复分开，保留稳定效果身份。 |
| AiiDA | job 身份、调度状态、parser 和计算 provenance。[A1] · [A2] | 计算后端保存运行事实，ADOS 保存任务关联与证据引用。 |
| AlabOS、Bluesky | 资源占用、重启清理、checkpoint 和停止恢复。[L1] · [L2] · [B1] | 分别记录取消请求、执行终止和设备安全状态。 |
| ChemOS、ChemAgents、multi-bot | 优化反馈、领域角色、知识与约束调度。[H1] · [H3] · [C2] · [C3] · [C4] | 支持模型、优化器和确定性流程作为规划来源，领域调度留在后端。 |
| XDL | 结构化步骤、硬件图、锁和执行准备。[X1] | 由领域编译器解释科学步骤，通用核心检查权限与效果关系。 |
| OPA、Cedar、RFC 9396 | 策略与执行分离、允许／拒绝组合及类型化范围语义。[P1] · [P2] · [RFC9396] | 采用纯判定核心，profile 定义领域覆盖关系。 |
| 混合主动交互 | 行动、对话、等待、用户控制与打扰成本。[HORVITZ] | 分别管理交互建议与有效许可，评价总注意力成本。 |
| PARSE 与人的监督研究 | 回到任务后的理解、证据呈现、询问时机和判断信心。[PARSE] · [OVERSIGHT] · [OVERSIGHT_STRATEGY] | 共同事实驱动的任务视图；分别评价理解与实际决定质量。 |
| REVISE | 按实际依赖保留工作。[REVISE] | 将变化后的执行资格、成果适用性和接受条件分别核对。 |
| SemFW、Escrow | 重要参数来源、语义与上下文边界。[SEMFW] · [ESCROW] | 可信侧绑定实际目标与参数；优先使用已批准选择和确定性判定。 |
| RudderBench、Temporary Authority, Permanent Effects | 请求、自报与实效的差异；提交点的完整条件检查。[RUDDER] · [TEMP_AUTH] | 将控制保证绑定到实际资源边界，并复用原生完整提交条件。 |
| PowerContext | 交接、经验使用与评估成本。[POWERCONTEXT] | Governed Experience 核对经验是否实际进入工作及总成本，而不是以存储数量衡量价值。 |

PARSE 的录制任务实验为回看时的理解效率提供了依据，实际接受决定仍需单独评价。REVISE 支持有依据地保留工作，端到端时间收益取决于实际成本。SemFW 将目标参数来源与语义、污染判断结合；Escrow 从可信分支推导目标。ADOS 当前使用已批准的有限操作选项和确定性判定，待真实任务提出更复杂的授权需求时再评估相应机制。

## 15. 实现进度

阶段 2 的合并基线为 `eabc24ee71a889b0d86187cf83dfc439ca737f95`。模板接口见 [v0.2 语义文档][GOV2]；真实数据、模型来源和修复后的验证结果见[阶段 2 实施报告][PHASE2]。该报告保留各次运行的实际构建身份，Owner 体验与成果接受仍为待完成状态。

| 能力 | 当前状态 | 后续工作 |
| --- | --- | --- |
| 确定性准入 | 已实现有限精确动作检查 | 按实际任务扩展选择域；多 grant 另行定义。 |
| 事件、事务、额度、lease 与重放 | 已实现本地治理主干 | 新语义继续使用同一 EventStore。 |
| 受控派发、控制与恢复 | 已实现固定 worker，以及未派发 intent 的显式继续 | 远端能力由相应 adapter 实现。 |
| 来源绑定提案 | v0.2 保存模板来源；v0.3 绑定模型响应；v0.4 保存外部工具参数、实际 metadata、上下文与 effect 关联 | 原生 Codex 的真实提案、结果返回和读取见[阶段 3 实施报告][PHASE3]。 |
| 要求、许可与计划分离 | v0.2 已实现独立修改与联合变更；v0.3 沿用有限任务对象 | 外部接入继续保持对象职责。 |
| 验证与接受 | 独立验证和接受前回读继续复用；v3 要求第二轮解释，v4 绑定五份科学产物和确定性结果回执 | 阶段 2 与阶段 3 的真实 Owner 体验、成果接受分别记录。 |
| 意图准备 | 已有有限 CSV 任务准备、快照、范围和应用入口 | 通用自然语言编译待后续验证。 |
| 模型接口与真实数据 | 通用接口、DeepSeek 适配及真实闭环已实现；原 live 为两次请求、一次 worker | 另一提供方尚无 live 验证。 |
| 细粒度变化分析 | 具备有限 A/B 成果覆盖 | 通用依赖传播与选择性继续尚未实现。 |
| 自适应交互与经验采用 | 架构已定义职责 | 以真实项目问题确定实现和评价。 |
| 跨 Harness 与设备接入 | 阶段 3 已实现 Owner CLI 进程内临时、无状态 loopback MCP；复用唯一 Coordinator 和现有 CSV worker/verifier | 已完成真实原生 Codex 体验和 Owner 接受；设备接入另行确定。 |
| Lean | 有限授权模型与既有 parity 检查 | 按明确语义增量扩展模型与回归。 |

历史报告保留各自的代码版本、环境和测试结果。阶段 3 的准确测试提交、离线证据、真实原生 Codex 调用、成果页检查和 Owner 接受集中记录在[唯一实施报告][PHASE3]，不改写原任务 pins。

阶段 3 验收后的成果页仍显示固定的接受提示。源码检查还发现了 UNKNOWN 与运行状态的错误映射，以及只读结果工具可能补写缺失检查文件的条件路径。下一项交付在现有工作流中验证并修正这些问题和过时建议，沿用原科学方法和接受记录。

## 16. 不变量与验证

### 16.1 架构不变量

| 性质 | 检查方式 |
| --- | --- |
| 授权来自有效决定 | 计划、模型输出与预测不能构造 grant；执行核对身份和范围。 |
| 对象独立 | 计划变化保持权限与要求；要求修订使用独立决定。 |
| 收紧权限 | 固定动作、时间、消耗及其他条件，只收紧 scope／额度时，允许集合不增加。 |
| 恢复保持控制 | 恢复检查当前状态，保留撤销、取消、到期与额度事实。 |
| 稳定效果身份 | 重复认回同一 effect；新的派发需要对应的恢复与执行条件。 |
| UNKNOWN 保留不确定性 | 回执缺失时保留身份和原额度占用或已扣状态，按可用后端证据确认；不因 UNKNOWN 自动释放或重复扣减。 |
| 接受绑定内容 | 要求、产物、检查和接受回执一致，变化后重查相关证据。 |
| 限定处置 | 查询、取消和释放作用于已知效果及授权资源。 |
| 预测与准入分工 | 固定动作和治理事实，预测变化不改变 admission。 |
| 共同事实 | 同一记录、评价时间、解释版本、证据范围及协调器跟踪信息下，共同结论一致；查看不修改原始证据。 |
| 当前适用性 | 历史接受保留，当前回读失败不变成人的拒绝。 |
| 采用与迁移分开 | 新规则采用后，运行任务仍按 pins 或明确迁移执行。 |

### 16.2 Lean 的职责

Lean 在开发阶段表达有限规则及假设，与运行时入口和 parity 检查保持对应。已有治理模型涉及暂停／关闭后的准入、恢复不扩权、固定条件下收紧单调，以及重复准入的额度行为。[REPORT]

旧邮件模型与治理模型分别覆盖各自定义的状态；暂停相关性质来自治理模型。后续可形式化计划与权限独立、要求修订、联合约束、额度守恒、限定处置和过时候选拒绝。并发存储、网络效果、设备控制、身份及科学判断使用各自的实现验证。

### 16.3 回归场景

以下是架构层面的测试地图。每次实施按其支持范围选择直接回归，实际运行记录见对应报告。

| 场景 | 预期行为 |
| --- | --- |
| 正常有界任务 | 获准步骤实际完成，产物验证后形成可接受候选。 |
| 两种方法择一 | 合法方法的成果覆盖要求，未使用许可不形成缺件。 |
| 收紧 B 权限 | 要求保留，历史成果按当前适用性覆盖。 |
| 联合变更要求与许可 | 同一治理事务内原子应用；跨权威域不能原子应用时，先阻止受影响的新动作，再确认各方生效状态。历史与处置义务保留。 |
| 来源含指令或伪批准 | 来源按数据解析，Owner 决定通道拒绝不合法身份。 |
| 决定展示后内容变化 | 过时精确决定拒绝；范围内新动作重新准入。 |
| 相同 key 重复或冲突 | 相同动作认回 effect，不同动作报告冲突。 |
| 派发前后撤权 | 末次检查发现条件不满足则阻止继续派发；已派发但未启动时，只有后端启动点强制复核或确认取消使其不能启动，才能保证阻止启动。其他在途工作按能力观察与处置。 |
| 回执丢失 | 查询原后端身份或保留 UNKNOWN。 |
| 并发争用额度 | 原子预约，共享资源池和子额度记账一致。 |
| 独立与共享依赖变化 | 分别判断相关成果，无关结果保留。 |
| 部分接受 | 仅覆盖明确的稳定成果，取消与未结义务继续可见。 |
| 预测变化 | 同一动作与事实得到相同准入结果。 |
| 运行中出现新规则 | 保留 pins，记录外部限制或明确迁移。 |
| 修改 verifier 或规则 | 候选改动经过独立采用流程。 |
| 其他访问路径 | 按部署验证受保护资源的实际隔离。 |
| 负结果与失败尝试 | 按真实证据交付，保留方法和尝试历史。 |

共同回读的直接回归覆盖接受前后、只有预约和 UNKNOWN、到期与暂停、缺失及变化的证据，以及仍合法的继续路径。分别检查只读与有权生成检查记录的行为。错误拒绝与错误放行都是失败。

### 16.4 设计审查

新场景应能回答：目标和领域规则如何进入系统，三个 adapter 各自转换什么，谁维护状态，哪些变化影响成果，执行保证由哪项部署能力提供，以及用户接受的具体对象是什么。这些答案用于确定下一次实施的边界与验收。

## 17. 实施顺序

| 阶段 | 交付内容 | 状态与依赖 |
| --- | --- | --- |
| 1 | 独立要求、许可和计划；来源绑定提案；既有真实 worker 与成果接受 | 已验收并通过 PR #4 合并。 |
| 2 | 一个真实本地数据任务、通用模型接口、DeepSeek 首个闭环 | 已实现并通过 PR #6 合并；原 live、修复和验证见阶段 2 报告。Owner 体验与成果接受待完成。 |
| 3 | 原生 Codex 保留自己的循环，通过 ADOS 完成现有有限 CSV 任务 | 已于 2026 年 12 月 13 日通过 Owner 验收并经 PR #7 合并。 |
| 下一项 | 现有任务的状态与结果回读一致性 | Architecture v0.4 建议的首项实现，限于已有 v4 工作流。 |
| 按需扩展 | 日常使用接入、依赖复用、自适应辅助及经验采用 | 本项交付后根据真实使用选择，不自动进入下一实施。 |

[实施计划](IMPLEMENTATION_PLAN.md)维护代码地图与依赖，各执行合同固定任务范围、基线和验收。领域规则先放在 profile，重复机械问题进入工具、schema 或回归测试，共同需求经验证后进入核心。

接入范围应与实际能力匹配：缺少身份、完整动作或回读时先补对应接缝；已有系统能完成的职责继续复用。接入若要求复制整个宿主状态机，应重新划分状态所有权。

下一项交付关注真实状态、无隐式写入的结果回读，以及人回来时明确的待决事项，范围与验收见[实施计划](IMPLEMENTATION_PLAN.md)。本项沿用现有运行时和任务协议。手动连接、重复原生确认和长引用传递留给日常使用接入设计。

## 18. 产品评价

ADOS 的长期产品目标是，在质量、风险、资源和人的注意力有限的条件下，提高可靠完成的委托。评价优先使用真实任务和独立证据。

| 问题 | 比较条件与指标 |
| --- | --- |
| 该完成的能否完成 | 对有合规可行路径的任务，测合法完成率、错误拒绝、拒绝后成功纠正和成果质量；另以无合法路径的任务为分母，测正确停止率。 |
| 控制能否到达真实效果 | 分开计量越权提案、放行、实际禁止效果、撤后派发与撤后提交；未知状态单列。 |
| 变化后能否正确保留工作 | 在同等依赖信息下比较整项重做、保留安全前缀和有依据的复用；记录错误复用、遗漏重查、多余计算和重复效果。 |
| 人回来能否理解任务 | 测正确识别成果、检查范围、欠交、变化和待决事项的能力与时间；另测真实接受、拒绝、补证或无需动作的判断，关注高信心误判。 |
| 介入与总成本是否改善 | 必要决定、独立安全确认、重复确认和可自行补证的问题分别记录；主动人工时间、被动等待、总历时及模型、工具、检查成本分别报告。 |
| 集成和经验是否值得维护 | 对合理配置的原生宿主与后端、必要最小改动和 ADOS 集成使用同一任务、规则、信息与资源。经验采用另比较无辅助、有依据和已判关系，核对实际进入执行的内容及收益。 |

被测视图的自报不能作为独立参照。对可客观判定的情形预先固定真实资源变化、要求和检查依据；需要领域判断时由有资格者独立评审。结果应区分工程实现、Owner 体验与系统比较。单次体验用于产品验收，不据此推出一般提效；效果和新颖性的研究主张仍需相应文献比较与实验。

## 19. 来源

### 19.1 ADOS

- [早期总体架构][ARCH]：2026-11-30 的设计基线。
- [Governed Local Work v0.1 架构][RUNTIME]及[实施报告][REPORT]：该版本的行为和验证。
- [Governed Proposals v0.2][GOV2]及[阶段 1 实施报告][PHASE1]：模板提案、要求覆盖、控制与验收实现。
- [阶段 2 执行合同][PHASE2CONTRACT]与[实施报告][PHASE2]：真实 CSV、模型调用、独立检查、修复及原 live 证据。
- [冻结 Objective Contract][OBJECTIVE]与[Contract Kit](CONTRACT_KIT.md)：共同合同参照。
- 阶段 1 源码：[compiler][AD1]、[authority][AD2]、[EventStore][AD3]、[coordinator][AD4]、[profiles][AD5]、[verifiers][AD6]、[v1 reducer][AD7]、[v2 reducer][V2REDUCER]和[coverage][COVERAGE]。
- 阶段 2 源码：[CSV compiler][P2COMPILER]、[应用入口][P2APPLICATION]、[模型接口][P2PROVIDER]、[coordinator][P2COORDINATOR]、[calibration profile][P2CALIBRATION]、[verifier][P2VERIFIER]与[v3 reducer][P2REDUCER]。

### 19.2 外部参考

第 14 节使用固定提交的关键路径静态阅读及官方资料。XDL 参考版本为官方展示的 `2.0.1.dev12+g8fdf586b`。这些资料用于架构比较，具体生产部署在接入时核对。

| 方向 | 原始资料 |
| --- | --- |
| 授权与执行 | Osprey [授权][O1]、[审批记录][O3]、[安全链][O4]；ZEOS [principal][Z1]、[gate][Z2]、[kernel][Z3]。 |
| Agent 宿主 | Codex [工具执行][D1]、[MCP][D2]；OpenHands [hooks][D3]、[policy rails][D4]、[agent][D5]。 |
| 持久控制流 | LangGraph [interrupts][G1]、[ToolNode][G2]；Temporal [workflow][T1]、[activity][T2]。 |
| 计算与实验 | AiiDA [执行][A1]、[CalcJob][A2]；AlabOS [actor][L1]、[manager][L2]；[Bluesky][B1]；ChemOS [示例][H1]、[计算工作流][H3]。 |
| 领域编译与调度 | ChemAgents [task manager][C2]、[robot operator][C3]；[multi-bot 调度][C4]；[XDL][X1]；VASPilot [Crew][V1]、[提交工具][V2]。 |
| 策略与交互 | [OPA][P1]、[Cedar][P2]、[RFC 9396 §6.1][RFC9396]、[Horvitz][HORVITZ]。早期自适应委托讨论还参考了 [Huq 等论文的官方记录][HUQ]。 |

[ARCH]: https://github.com/ian-721/ados/blob/8da284ab9a4f3a47035b669a2059e8defc222b6b/docs/ARCHITECTURE.md
[RUNTIME]: https://github.com/ian-721/ados/blob/8da284ab9a4f3a47035b669a2059e8defc222b6b/prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md
[AD4]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/coordinator/governance.ts
[AD7]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/governance/storage-reducer.ts
[RFC9396]: https://www.rfc-editor.org/rfc/rfc9396.html#section-6.1
[AD2]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/authority/governance.ts
[AD3]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/storage/event-store.ts
[REPORT]: https://github.com/ian-721/ados/blob/8da284ab9a4f3a47035b669a2059e8defc222b6b/prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md
[OBJECTIVE]: https://github.com/ian-721/ados/blob/8da284ab9a4f3a47035b669a2059e8defc222b6b/prototype/ados-local/vendor/ados/contracts/OBJECTIVE_CONTRACT.md
[HORVITZ]: https://www.erichorvitz.com/chi99horvitz.pdf
[HUQ]: https://aclanthology.org/2026.findings-emnlp.2029/
[D1]: https://github.com/openai/codex/blob/1396b2e0e72648cb63530dd2e968ee8dd8508da3/codex-rs/core/src/tools/orchestrator.rs
[Z1]: https://github.com/metacognitionai/zeos/blob/b912653b9f5aac84969bca43a152fb149b00dfb0/src/zeos/core/principals.py
[Z3]: https://github.com/metacognitionai/zeos/blob/b912653b9f5aac84969bca43a152fb149b00dfb0/src/zeos/core/kernel.py
[G1]: https://docs.langchain.com/oss/python/langgraph/interrupts
[D2]: https://github.com/openai/codex/blob/1396b2e0e72648cb63530dd2e968ee8dd8508da3/codex-rs/core/src/mcp_tool_call.rs
[V1]: https://github.com/JiaxuanLiu-Arsko/VASPilot/blob/2d9b2dfaf6e0508dd73f74396352f1965e9e860c/src/vaspilot/crew/vasp_crew.py
[V2]: https://github.com/JiaxuanLiu-Arsko/VASPilot/blob/2d9b2dfaf6e0508dd73f74396352f1965e9e860c/src/vaspilot/tools/mcp/vasp_calculate.py
[A1]: https://github.com/aiidateam/aiida-core/blob/7c0b1bbc2e33068d8f234f71ef159d7a1eced70d/src/aiida/engine/daemon/execmanager.py
[A2]: https://github.com/aiidateam/aiida-core/blob/7c0b1bbc2e33068d8f234f71ef159d7a1eced70d/src/aiida/engine/processes/calcjobs/calcjob.py
[C3]: https://github.com/pic-ai-robotic-chemistry/ChemAgents/blob/08713e5b790ec1147f60f61f1cd5b860e3f9b2f9/codes_for_paper/chem_agent/robot_operator.py
[C4]: https://github.com/pic-ai-robotic-chemistry/multi-bot-coordinator/blob/94740744684ca24dce11908970887915866f742f/multi-robot-multi-task_scheduling/hello_world_example/fespb/fespb.py
[L1]: https://github.com/CederGroupHub/alabos/blob/6cdb956b6bdede80cc59565321dabecc82e23883/alab_management/task_actor.py
[H1]: https://github.com/malcolmsimgithub/ChemOS2.0/blob/3223db1e4c8e6cc639bdc1a9a338cbcb9ea25463/ChemOS2.0-simulation/laserworkflow.py
[B1]: https://github.com/bluesky/bluesky/blob/b24e0537abbb0cdd970e1b62250645aabdaa022a/src/bluesky/run_engine.py
[O1]: https://github.com/als-apg/osprey/blob/af65b21150a71d0d002ed6c3e392563361829158/packages/osprey-connectors/src/osprey_connectors/write_authorization.py
[O3]: https://github.com/als-apg/osprey/blob/af65b21150a71d0d002ed6c3e392563361829158/src/osprey/mcp_server/approval_record.py
[O4]: https://als-apg.github.io/osprey/latest/architecture/safety-chain.html
[D3]: https://github.com/OpenHands/software-agent-sdk/blob/8d806dc2013070807f9666785c4e3f463ea1708a/openhands-sdk/openhands/sdk/hooks/conversation_hooks.py
[D4]: https://github.com/OpenHands/software-agent-sdk/blob/8d806dc2013070807f9666785c4e3f463ea1708a/openhands-sdk/openhands/sdk/security/defense_in_depth/policy_rails.py
[D5]: https://github.com/OpenHands/software-agent-sdk/blob/8d806dc2013070807f9666785c4e3f463ea1708a/openhands-sdk/openhands/sdk/agent/agent.py
[Z2]: https://github.com/metacognitionai/zeos/blob/b912653b9f5aac84969bca43a152fb149b00dfb0/src/zeos/core/gates.py
[G2]: https://github.com/langchain-ai/langgraph/blob/a43e9586aea6886f0e447510c919e5befdc2f1eb/libs/prebuilt/langgraph/prebuilt/tool_node.py
[T1]: https://github.com/temporalio/sdk-python/blob/d0b2bfebf4964730a21009b74587ef13dae27764/temporalio/worker/_workflow_instance.py
[T2]: https://github.com/temporalio/sdk-python/blob/d0b2bfebf4964730a21009b74587ef13dae27764/temporalio/worker/_activity.py
[L2]: https://github.com/CederGroupHub/alabos/blob/6cdb956b6bdede80cc59565321dabecc82e23883/alab_management/task_manager/task_manager.py
[H3]: https://github.com/malcolmsimgithub/ChemOS2.0/blob/3223db1e4c8e6cc639bdc1a9a338cbcb9ea25463/ChemOS2.0-deploy/aiida-workchain/laser_workchain.py
[C2]: https://github.com/pic-ai-robotic-chemistry/ChemAgents/blob/08713e5b790ec1147f60f61f1cd5b860e3f9b2f9/codes_for_paper/chem_agent/task_manager.py
[X1]: https://croningroup.gitlab.io/chemputer/xdl/_modules/xdl/xdl.html
[P1]: https://github.com/open-policy-agent/opa/blob/04e5c9859b984fcbe277d2b6b2f56ebc6b66c5c5/docs/docs/agent-tool-calling.mdx
[P2]: https://github.com/cedar-policy/cedar/blob/ce28493db6a8285d082d3bc0f3f3b4940dbad4e2/cedar-policy-core/src/authorizer.rs
[AD1]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/compiler/validator.ts
[AD5]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/profiles/governance-profiles.ts
[AD6]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/verifiers/governance-profiles.ts
[GOV2]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md
[PHASE1]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md
[COVERAGE]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/governance/v2-coverage.ts
[V2REDUCER]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/governance/v2-reducer.ts
[PHASE2]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md
[PHASE2CONTRACT]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md
[P2COMPILER]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/compiler/calibration-task.ts
[P2APPLICATION]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/application/governed-task.ts
[P2PROVIDER]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/cognition/provider.ts
[P2COORDINATOR]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/coordinator/governance.ts
[P2CALIBRATION]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/profiles/calibration/index.ts
[P2VERIFIER]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/verifiers/calibration.ts
[P2REDUCER]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/governance/v3-reducer.ts

[PHASE3]: ../prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md
[ARCH_V03]: https://github.com/ian-721/ados/blob/ac6e62f56fa6323a6ef66aa11d722118167ed80c/docs/ARCHITECTURE.md
[PARSE]: https://arxiv.org/html/2612.01143v1
[OVERSIGHT]: https://arxiv.org/html/2602.16844v1
[OVERSIGHT_STRATEGY]: https://arxiv.org/html/2604.04918v2
[REVISE]: https://arxiv.org/html/2609.00643v2
[SEMFW]: https://arxiv.org/html/2612.03586v1
[ESCROW]: https://arxiv.org/html/2612.15274v1
[RUDDER]: https://arxiv.org/html/2612.09477v1
[TEMP_AUTH]: https://arxiv.org/abs/2607.10487v2
[POWERCONTEXT]: https://github.com/oceanbase/powercontext/blob/5947ab555a6d40fb6043264dd468d504a01884e9/docs/benchmarks/token-savings/README.md

