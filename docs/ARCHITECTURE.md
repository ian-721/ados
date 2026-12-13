# ADOS 架构 v0.3

## 持续委托、受控执行与成果交付

[English](ARCHITECTURE.en.md) · [中文介绍](../README.zh-CN.md) · [实施计划](IMPLEMENTATION_PLAN.md) · [当前实现](STATUS.md) · [v0.2 接口](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md)

ADOS 管理一项委托从用户请求到成果接受的全过程。它记录目标和许可，检查 Agent 提出的行动，跟踪实际执行，并把结果与交付要求联系起来。目标、权限或输入发生变化时，系统保留历史，重新判断哪些工作仍然适用。

本文定义共同对象、模块职责、接入方式和运行规则。v0.3 是架构文档版本；运行时协议各自版本化。

**实现状态，2026-12-13。** Governed Real Work v0.3 已通过 [PR #6](https://github.com/ian-721/ados/pull/6) 合并至 `main`，合并基线为 `eabc24ee71a889b0d86187cf83dfc439ca737f95`。阶段 2 已实现真实 CSV、DeepSeek 两轮调用、本地执行和独立验证；原 live 证据及后续修复见实施报告，Owner 实际体验与成果接受仍待完成。阶段 1 的独立要求、许可、计划与模板入口继续保留。阶段 3 v0.4 已完成离线验证和原生 Codex 真实体验；一次科学执行通过独立检查，Owner 已接受候选并批准合并。真实工具来源、结果读取与接受记录见阶段 3 实施报告。第 15 节列出当前能力与后续设计。[GOV2][PHASE1][PHASE2][PHASE3]

## 0. 架构决定

ADOS 保留 compiler、authority、coordinator、event store、domain profile、execution adapter、verifier 和面向用户的任务视图。它们共同维护一项任务的目标、决定、行动和证据。

核心采用以下分工：

- Agent 或已有工作流组织步骤并提出行动。
- 确定性授权核心根据当前许可和事实判定行动是否可以执行。
- 协调器负责原子准入、额度、效果身份、控制和恢复。
- 领域 profile 定义动作、方法、依赖和验证规则；执行后端负责真实作业与设备状态。
- 候选成果按交付要求组装，由 Owner 接受指定版本。
- 交互建议和经验改进分别管理，通过明确采用影响后续任务。

这些是逻辑职责，可以由同一个本地进程承载。接入已有系统时，ADOS 使用该系统已有的循环、调度、资源控制和检查能力，补充任务所需的委托与交付关系。

## 1. 设计原则

| 原则 | 设计中的具体含义 |
| --- | --- |
| 用户掌握目标和决定 | 界面先展示目标、后果、待决事项和真实成果。一项决定绑定清楚的对象，已覆盖的许可直接复用。 |
| 规划与授权分工 | 计划可以调整，每次行动仍按当前许可准入。偏好预测和完成声明属于建议或观察。 |
| 任务事实有明确归属 | 治理账本保存决定、准入和效果关联；已有 Harness 保留内部计划与 checkpoint；后端保留实际执行状态。 |
| 领域规则独立 | 资源、单位、方法、SOP、数据质量与设备条件由相应 profile 和设施定义。 |
| 变化后保留有效工作 | 权限、要求、输入和检查规则分别版本化，按实际依赖判断已有成果。 |
| 执行、验证与接受分别记录 | 一次成功执行产生待检查产物；检查提供指定范围内的证据；Owner 接受当前候选。 |
| 自适应交互可独立关闭 | 建议和询问时机可以改进，正常委托、授权和交付流程保持可用。 |
| 改进来自真实使用 | 问题、纠正、验证和采用形成记录，适用范围清楚后再推广。 |

范围许可允许 Agent 在已批准的选择域内自主行动。只有越出该范围、改变精确批准内容、修订交付要求或调整已冻结研究约定时，才需要新的决定。限制使用某资源与取消该资源的交付要求是两种决定，也可以一次明确地联合提交。

## 2. 用户工作流

用户可以从聊天界面、工作台、CLI 或浏览器扩展发起委托。入口保存请求来源、选择的材料和用户决定，并连接同一任务接口。

1. **提出目标。**保留用户原话、指定输入和已有授权。
2. **准备任务。**根据可用能力和领域规则，整理成果、方法选择域、输入、额度、限制和验收要求；补齐会影响执行的缺失信息。
3. **批准并推进。**用户确认必要边界后，Agent 或工作流提出行动，ADOS 逐次检查并执行。
4. **处理变化。**显示权限与要求的差异、在途工作的处置，以及已有成果的适用性。
5. **查看并接受。**提供实际产物、检查结果和未决事项，接受决定绑定当前候选。
6. **改进后续工作。**从实际问题形成有条件、有证据的改进，交给相应责任方采用。

任务视图持续回答五个问题：要交付什么、现在允许做什么、实际发生了什么、哪些结果仍然有效、当前需要用户决定什么。技术细节按需展开；未知状态、取消请求和停止确认分别显示。

产品评价关注用户花在准备、解释、监督、切换、恢复上下文、核对和返工上的总时间，同时记录错误决定和成果质量。第 18 节给出评价问题。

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
    C -->|"观察与可用选项"| P
    C --> O["任务与成果视图"]
    O --> U
```

部署决定实际控制粒度：工具接口可以检查每次动作；job 接口可以检查整项作业；结果导出接口提供观察和核验。强制控制所需的身份、凭据与资源隔离见第 8.4 节。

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
| 变化影响分析 | 控制或版本变化、依赖 → 保留、重查、不适用或未知 | profile 与 coordinator 共同计算，写回同一任务记录。 |
| Owner Projection 与交互建议 | 治理事实、明确偏好、获准历史 → 任务卡、差异和询问 | 基础视图可确定性重建；预测组件负责建议。 |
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

v0.2 已将这四个对象分开：`RESTRICT_PERMISSION` 收紧权限，`REVISE_REQUIREMENTS` 修改要求，`APPLY_CHANGE` 原子地联合修改两者；计划单独修订。v0.1 的固定 scope 与旧 `RESTRICT` 保持历史含义。[GOV2][V2REDUCER]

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

## 7. 从请求到接受的数据流

1. **接收请求。**保存原话、选定材料、身份和来源。
2. **检查外部调用许可。**模型或检索调用前核对数据范围、用途、提供方及额度。有效既有许可直接复用；缺少许可时先准备不依赖外发的任务卡。本地来源整理和格式检查可先完成。
3. **准备委托。**Compiler 使用已采用的 profile、能力视图和获准知识，形成要求、权限候选、显式默认值、缺失项和初始计划。
4. **关联用户决定。**任务卡与回执使用同一规范对象。可信入口中已有的明确授权可以直接关联，新增决定绑定当前内容。
5. **固定执行依据。**保存合同、Harness、profile、规范化规则和执行配置，向 Agent 提供当前目标、观察和可用能力。
6. **保存行动提案。**保留实际模型响应或宿主工具请求，以及请求时的版本和上下文。
7. **规范化并准入。**Coordinator 从来源构造完整动作，在事务内重读控制、额度和 lease，调用 authority，识别重复或冲突，并预约额度、记录 effect 意图。
8. **末次检查与派发。**执行端核对当前条件，提交已准入的不可变动作，保存后端身份或未知状态。
9. **观察与等待。**通过后端事件或有界查询更新事实；观察回到原 Harness，供其决定下一步。
10. **处理变化。**分别处理要求、许可、输入和恢复请求，处置在途效果，重新判断已有产物。
11. **验证并组装。**按当前交付要求汇集实际产物、检查、尝试历史及未决事项。
12. **接受或修订。**接受前回读关键产物和版本；拒绝后明确成果缺口与剩余授权。
13. **形成改进。**按第 11 节记录、验证和采用经验。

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

业务效果数、模型请求数、token、费用、GPU 时间和仪器时间使用各自单位。每项限制声明计量来源、预约与释放规则，以及能够强制执行的范围。当前原型分别限制逻辑业务效果与 v3 模型发送次数；一次校准任务允许一个科学效果、最多四次模型发送，正常完成使用两次。[AD2][AD3][PHASE2]

共享资源池由一个记账权威或明确的子额度分配管理。例如，父额度 100 分配 30 给子任务，子任务消费 8，剩余 22 在满足释放条件后归还。分配额与消费额分别记录，子任务使用其实际分配份额。

同一 effect 的技术重试沿用业务效果身份；新的实验属于新业务。实际发生的多次模型请求分别计量。取消、失联和未确认的预约按证据处理，资源排他仍由原 scheduler 或设施管理。

### 8.4 强制控制的部署条件

对一组受保护资源实行强制控制，需要覆盖所有实际访问路径：执行端检查当前有效决定和完整动作；Agent 的其他命令、网络、工具和凭据无法直接修改这些资源；任务规则、账本、审批身份与独立检查器由可信侧维护。

已有宿主沙箱、工具 allowlist、受限工作区、服务身份和后端权限可以提供这些条件。每个 execution／trust profile 记录采用的机制和覆盖范围。

当前本地原型采用受信宿主与有限 worker，同 OS 用户的其他程序处于信任范围内。远端或设备接入需要按实际部署定义资源隔离和凭据控制。[REPORT][AD4]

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

各维度按所属协议解释。目标架构扩展状态时提供明确版本和映射，现有 Objective 与 governance 记录保持其原 schema。[OBJECTIVE][GOV2]

### 9.2 停止后的处置

暂停阻止新业务；在途执行能否暂停由后端能力决定。收紧减少有效范围。取消关闭委托的新业务，并记录查询、终止或释放资源等处置义务。恢复重新检查当前条件后解除可恢复状态，已取消任务和已撤销或到期的许可保持原状态。

控制事件包含目标类型和身份。目标架构中的 grant 级 REVOKE 终止指定 grant；委托级 REVOKE、CANCEL 或 SUPERSEDE 终止该任务的新业务。BLOCK、SUPERSEDE 和多 grant 属于后续扩展，现有版本使用自己的控制集合。

处置权限预先限定到已知效果和资源，覆盖查询、取消、必要证据保存与资源释放。冷却、回零、排空等设备操作由设施规则定义。界面分别显示控制生效、效果仍在途以及后端确认的状态。迟到结果保存为执行事实。

### 9.3 外部效果与 UNKNOWN

本地事务与 OS spawn、网络提交或设备动作之间存在执行边界。Adapter 记录末次检查点和剩余竞态窗口，后端幂等、查询与 fencing 决定可提供的执行保证。

`EXISTING` 表示认回逻辑效果。回执丢失时，先按稳定身份查询；只有后端幂等保证或明确事实允许，才重试同一效果。无法判断时保留 UNKNOWN、原 key 和已预约额度。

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

选择性继续需要已验证的依赖和资源独立性。当前实现对活动与 UNKNOWN 使用全局守卫，通用分支独立恢复仍属后续设计。[AD3][V2REDUCER]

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

审阅、复核和保存使用限定的验收或处置权限。补算、修复结果与再次调用仪器属于新业务。当前 v1/v2/v3 取消状态下的候选规则保持原义；PARTIAL 由未来显式语义版本实现。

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

系统可以根据明确偏好和获准历史预填范围建议、提前解释选择、合并相关决定并安排提示时机。已经获准的独立工作继续推进，需要的决定在执行前取得。

明确偏好、观察行为和有效许可分别保存。未看到、未回复、拒绝和同意分别记录。固定规范动作与治理快照时，预测变化不改变 admission；预测可以影响下一提案及其解释方式。

关闭预测组件后，固定任务卡、提案、授权和接受仍然工作。初期建议可以直接使用现有事件的只读视图。混合主动交互研究中的行动、对话、等待与打扰成本为这部分设计提供了参考。[HORVITZ]

### 11.3 三类信息

| 类型 | 内容 | 归属 |
| --- | --- | --- |
| 任务事实与证据 | 目标、许可、effect、产物、检查与接受 | 项目及任务账本。 |
| 工作上下文 | 会话摘要、检索材料、内部计划与 checkpoint | 已有 Harness。 |
| 经验候选 | 失败原因、方法条件、偏好估计和规则建议 | 待验证、待采用的改进记录。 |

经验采用依次完成：从真实任务定位问题，确定责任模块，实施纠正并验证，提取可复用部分，在不同任务或宿主验证适用范围，再由责任人采用到规则、Skill、脚本、测试、schema、Eval 或领域定义。

失败或取消任务也能提供问题线索。纠正后的效果决定改进是否采用。动态日志、客户数据和项目实现保留在原项目，共享规则只引用必要的脱敏证据。

### 11.4 Core、RulePack、Owner Steering 与 Portfolio

Core 管理共同合同和采用规则；项目 Harness 管理项目规则与运行证据；RulePack 表达已采用的稳定规则；Owner Steering 表达跨项目优先级与偏好。这些职责按需求落地。

Portfolio 组织项目与待决事项，任务权限仍由相应授权记录提供。将来的 Mission Control 可以读取原有事实形成决策视图。跨项目数据或经验交接同时核对来源方的输出权限与接收方的使用权限，有效既有许可直接复用。

## 12. 三种组合方式

Harness 提供 Agent 的上下文、循环、工具和交互环境；runtime 承担执行与生命周期。一个系统可以同时具备这两类职责及治理能力。ADOS 按实际接入点组合，而不是按产品名称固定分类。[D1][Z1][Z3][G1]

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

## 13. 场景设计

以下场景用于说明接口分工。已实现能力与集成进度见第 15 节。

### 13.1 本地科研数据

用户选择独立数据集 A、B，要求保留原文件，将分析、图表、方法和限制写入新目录。profile 定义单位、输入检查、方法、参数、产物和验证规则，Agent 在批准范围内提出行动。

A 变化后，依赖 A 的结果重新判断；独立 B 的成果可以保留。若两组共享基线或参与联合拟合，B 的相关结果也需要检查。停止后续使用 B 与取消 B 的交付要求分别处理。

阶段 2 的首次实现采用真实二维 CSV、固定带截距线性拟合、残差和独立数值检查，模型通过通用接口提出有限行动并解释实际结果。

### 13.2 软件开发

用户批准在指定仓库、基线和工作区实现功能并交付候选。Codex 或 OpenHands 等 Harness 处理上下文、编辑和测试，ADOS 维护委托范围、变更、证据与接受关系。仓库状态仍归项目。[D1][D2]

实现、合并与发布使用各自授权；关键验收规则和受保护检查路径按其可信身份维护。已有宿主的沙箱、权限和审批可以直接参与这条执行路径。[OBJECTIVE]

### 13.3 计算科学

用户在工作台准备结构和计算方案，领域系统解释方法、参数与资源。已有 Agent 或工作流提出 VASP／Slurm／AiiDA job，ADOS 在提交点绑定任务与许可，后端继续排队、运行并保存 provenance。[V1][V2][A1][A2]

回执丢失后按稳定身份查询原 job；取消通过真实后端状态确认。交付检查还包括输入对应、收敛和方法符合性。实际部署接入时明确其身份、凭据和控制拓扑。

### 13.4 自主实验室

领域系统负责实验方案、SOP、样品、仪器能力、资源互斥和安全恢复。ADOS 接收经领域编译的受限任务或完整实验 job，关联目标、许可、预算、证据和交付要求。

机械臂和设备通过设施原有控制系统执行，实时控制、硬件联锁、校准和现场判断由设施负责。已有实验平台保留内部调度与恢复，ADOS 处理所需的跨系统交接。[C3][C4][L1][H1][B1]

### 13.5 对外业务动作

报告或邮件草稿可以在范围许可内生成。发送按策略绑定收件人、附件和实际内容；内容变化后重新核对精确批准。未知发送结果按原业务身份查询。现有邮件 Lean 示例提供有限规则模型，真实发信服务属于后续集成。[ARCH]

## 14. 相关系统与设计参考

下表列出已阅读的关键机制，以及它们对应的 ADOS 设计选择。源码链接固定到所读版本。

| 系统或研究 | 参考机制 | ADOS 中的设计选择 |
| --- | --- | --- |
| Osprey | 主体与范围、额度、撤销、精确审批和执行读回。[O1][O3][O4] | 把检查放在执行边界，记录可信主体和末次检查窗口。 |
| Codex、OpenHands | Agent 循环、工具执行、审批、策略、上下文与运行状态。[D1][D2][D3][D4][D5] | 保留已有循环，通过实际工具边界接入；成果接受使用独立对象。 |
| ZEOS | principal 能力收缩、kernel 准入与 gate。[Z1][Z2][Z3] | 为不同入口统一检查受保护动作，明确组合授权规则。 |
| LangGraph | checkpoint、interrupt 和 ToolNode 接入点。[G1][G2] | 恢复宿主上下文时查询原任务，并重新检查外部许可。 |
| Temporal | workflow 与 activity 分工、重放、重试和取消。[T1][T2] | 将控制流恢复与外部效果恢复分开，保留稳定效果身份。 |
| AiiDA | job 身份、调度状态、parser 和计算 provenance。[A1][A2] | 计算后端保存运行事实，ADOS 保存任务关联与证据引用。 |
| AlabOS、Bluesky | 资源占用、重启清理、checkpoint 和停止恢复。[L1][L2][B1] | 分别记录取消请求、执行终止和设备安全状态。 |
| ChemOS、ChemAgents、multi-bot | 优化反馈、领域角色、知识与约束调度。[H1][H3][C2][C3][C4] | 支持模型、优化器和确定性流程作为规划来源，领域调度留在后端。 |
| XDL | 结构化步骤、硬件图、锁和执行准备。[X1] | 由领域编译器解释科学步骤，通用核心检查权限与效果关系。 |
| OPA、Cedar、RFC 9396 | 策略与执行分离、允许／拒绝组合及类型化范围语义。[P1][P2][RFC9396] | 采用纯判定核心，profile 定义领域覆盖关系。 |
| 混合主动交互 | 行动、对话、等待、用户控制与打扰成本。[HORVITZ] | 分别管理交互建议与有效许可，评价总注意力成本。 |

## 15. 实现进度

阶段 2 的合并基线为 `eabc24ee71a889b0d86187cf83dfc439ca737f95`。模板接口见 [v0.2 语义文档][GOV2]；真实数据、模型来源和修复后的验证结果见[阶段 2 实施报告][PHASE2]。该报告保留各次运行的实际构建身份，Owner 体验与成果接受仍为待完成状态。

| 能力 | 当前状态 | 后续工作 |
| --- | --- | --- |
| 确定性准入 | 已实现有限精确动作检查 | 按实际任务扩展选择域；多 grant 另行定义。 |
| 事件、事务、额度、lease 与重放 | 已实现本地治理主干 | 新语义继续使用同一 EventStore。 |
| 受控派发、控制与恢复 | 已实现固定 worker，以及未派发 intent 的显式继续 | 远端能力由相应 adapter 实现。 |
| 来源绑定提案 | v0.2 保存模板来源；v0.3 绑定模型响应；v0.4 保存外部工具参数、实际 metadata、上下文与 effect 关联 | 原生 Codex 的真实提案、结果返回与读取已有记录，见[阶段 3 实施报告][PHASE3]。 |
| 要求、许可与计划分离 | v0.2 已实现独立修改与联合变更；v0.3 沿用有限任务对象 | 外部接入继续保持对象职责。 |
| 验证与接受 | 独立验证和接受前回读继续复用；v3 要求第二轮解释，v4 绑定五份科学产物和确定性结果回执 | 阶段 2 与阶段 3 的真实 Owner 体验、成果接受分别记录。 |
| 意图准备 | 已有有限 CSV 任务准备、快照、范围和应用入口 | 通用自然语言编译待后续验证。 |
| 模型接口与真实数据 | 通用接口、DeepSeek 适配及真实闭环已实现；原 live 为两次请求、一次 worker | 另一提供方尚无 live 验证。 |
| 细粒度变化分析 | 具备有限 A/B 成果覆盖 | 通用依赖传播与选择性继续尚未实现。 |
| 自适应交互与经验采用 | 架构已定义职责 | 以真实项目问题确定实现和评价。 |
| 跨 Harness 与设备接入 | 阶段 3 已实现 Owner CLI 进程内临时、无状态 loopback MCP；复用唯一 Coordinator 和现有 CSV worker/verifier，已完成原生 Codex 体验与 Owner 接受 | 设备接入尚未实现，按实际任务另行确定。 |
| Lean | 有限授权模型与既有 parity 检查 | 按明确语义增量扩展模型与回归。 |

历史报告保留各自的代码版本、环境和测试结果。阶段 3 的准确测试提交、离线证据、真实原生 Codex 调用、成果页检查及 Owner 接受集中记录在[唯一实施报告][PHASE3]，原任务 pins 保留。

## 16. 不变量与验证

### 16.1 架构不变量

| 性质 | 检查方式 |
| --- | --- |
| 授权来自有效决定 | 计划、模型输出与预测不能构造 grant；执行核对身份和范围。 |
| 对象独立 | 计划变化保持权限与要求；要求修订使用独立决定。 |
| 收紧权限 | 固定动作、时间、消耗及其他条件，只收紧 scope／额度时，允许集合不增加。 |
| 恢复保持控制 | 恢复检查当前状态，保留撤销、取消、到期与额度事实。 |
| 稳定效果身份 | 重复认回同一 effect；新的派发需要对应的恢复与执行条件。 |
| UNKNOWN 保留不确定性 | 回执缺失保留身份与预约，按可用后端证据确认。 |
| 接受绑定内容 | 要求、产物、检查和接受回执一致，变化后重查相关证据。 |
| 限定处置 | 查询、取消和释放作用于已知效果及授权资源。 |
| 预测与准入分工 | 固定动作和治理事实，预测变化不改变 admission。 |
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
| 联合变更要求与许可 | 两项变化原子应用，历史与处置义务保留。 |
| 来源含指令或伪批准 | 来源按数据解析，Owner 决定通道拒绝不合法身份。 |
| 决定展示后内容变化 | 过时精确决定拒绝；范围内新动作重新准入。 |
| 相同 key 重复或冲突 | 相同动作认回 effect，不同动作报告冲突。 |
| 派发前后撤权 | 发送前在末次检查点阻止；发送后按能力观察和处置。 |
| 回执丢失 | 查询原后端身份或保留 UNKNOWN。 |
| 并发争用额度 | 原子预约，共享资源池和子额度记账一致。 |
| 独立与共享依赖变化 | 分别判断相关成果，无关结果保留。 |
| 部分接受 | 仅覆盖明确的稳定成果，取消与未结义务继续可见。 |
| 预测变化 | 同一动作与事实得到相同准入结果。 |
| 运行中出现新规则 | 保留 pins，记录外部限制或明确迁移。 |
| 修改 verifier 或规则 | 候选改动经过独立采用流程。 |
| 其他访问路径 | 按部署验证受保护资源的实际隔离。 |
| 负结果与失败尝试 | 按真实证据交付，保留方法和尝试历史。 |

### 16.4 设计审查

新场景应能回答：目标和领域规则如何进入系统，三个 adapter 各自转换什么，谁维护状态，哪些变化影响成果，执行保证由哪项部署能力提供，以及用户接受的具体对象是什么。这些答案用于确定下一次实施的边界与验收。

## 17. 实施顺序

| 阶段 | 交付内容 | 状态与依赖 |
| --- | --- | --- |
| 1 | 独立要求、许可和计划；来源绑定提案；既有真实 worker 与成果接受 | 已验收并通过 PR #4 合并。 |
| 2 | 一个真实本地数据任务、通用模型接口、DeepSeek 首个闭环 | 已实现并通过 PR #6 合并；原 live、修复和验证见阶段 2 报告。Owner 体验与成果接受待完成。 |
| 3 | 原生 Codex 保留自己的循环，通过 ADOS 完成现有有限 CSV 任务 | v0.4 已完成直接离线回归和菜单 7 的原生 Codex 真实体验；2026-12-13 Owner 已接受候选并批准合并。 |
| 按需扩展 | 依赖复用、交互建议或经验采用 | 在项目中验证后再提取共享能力。 |

[实施计划](IMPLEMENTATION_PLAN.md)维护代码地图与依赖，各执行合同固定任务范围、基线和验收。领域规则先放在 profile，重复机械问题进入工具、schema 或回归测试，共同需求经验证后进入核心。

接入范围应与实际能力匹配：缺少身份、完整动作或回读时先补对应接缝；已有系统能完成的职责继续复用。接入若要求复制整个宿主状态机，应重新划分状态所有权。

## 18. 产品评价

ADOS 要改善的是长期委托中的协调：用户改变目标、权限或材料之后，仍能理解当前工作，保留适用成果，并得到有依据的交付。评价应围绕真实任务展开。

| 问题 | 比较条件 | 指标 |
| --- | --- | --- |
| 用户是否更容易管理任务 | 原生系统、必要的小型改动、ADOS 集成；匹配任务与资源 | 主动投入时间、澄清、切换、误解、返工与成果质量。 |
| 变化后是否准确保留工作 | 撤权、要求和输入变化、检查修复、回执丢失 | 错误复用、多余重算、错误接受、重复效果和恢复成本。 |
| 集成是否易于维护 | 结构不同的宿主或后端 | 新增代码和配置、维护职责、状态复制与原生能力保留。 |
| 交互建议是否有帮助 | 固定卡片、启发式与预测方案 | 总注意力成本、错误决定和必要介入遗漏。 |
| 采用经验是否改善后续任务 | 经验证纠正与原流程 | 同类错误、适用范围和成果质量。 |

这些评价尚待相应实现和用户任务支持，结果将进入项目证据与后续设计决定。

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
