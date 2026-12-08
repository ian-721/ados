# ADOS 阶段 2 执行合同
## 真实数据、通用模型接口与前端可替换的本地治理闭环

- 文档版本：0.2，2026-12-04（Asia/Shanghai）。本版由 0.1 设计草案定稿，保留其设计历史。
- 合同 ID：ADOS-GOVERNED-REAL-WORK-PHASE2；状态：IMPLEMENT_AUTHORIZED_FIRST_RUN。
- 本次授权来源：Owner 明确表示“批准，先跑通。测试如果需要调用的话，先用deepseek那个api。合同拟好了吗？”。授权覆盖本合同的实现、必要验证和有界 DeepSeek 实测；MERGE / RELEASE 未获授权。
- 唯一代码基线：ian-721/ados，main，c5078830ec0cca1b22b3b84da04ba4a25f487059。
- 第一阶段已经验收并合并，不重开该验收，不把旧报告的历史 PENDING 当作当前状态。
- 本文是本次唯一执行合同，不是运行账本。实施者将本文件原字节保存至 prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md，提交后以该提交路径和字节摘要作为 contract_ref；不再同时维护一份不同内容的合同。
- 合同定稿的实际工作：核对远端 main、既有源码与测试宿主、官方 API 文档、输入和执行约束。尚未修改仓库、运行 Phase 2 测试或调用真实模型。
- Owner 的最新选择：核心接口保持通用；本次先用已有 DeepSeek API 跑通。第二家模型的真实替换验证保留为后续未完成事项，不是本次交付前置，也不借此宣称四家均已支持。

## 0. 一屏决策简报

**目标与价值。** 用户指定一份真实测量 CSV，说明分析需求，在一个清楚的任务卡中批准本地分析和模型使用边界。一个实际模型提出有限行动，ADOS 确定性准入并执行，独立核验数值与产物，交付同一成果包供 Owner 接受。以后换 Chrome 扩展、别的浏览器或工作台时，这条治理关系不需要重写。

**当前根因。** 第一阶段已经具备治理闭环，但新任务仍由固定 profile 产生，来源只认模板，执行、验证和覆盖规则仍绑定固定数据与文件。控制接口还直接依赖本地 TTY。接真实任务需要明确这些接缝，不能只替换一个模型调用函数。

**推荐方案。** 在现有 TypeScript / Node / SQLite 进程内实现三个窄边界：任务应用接口、提供方中立的模型协议适配、受信任的领域执行 profile。新增显式 v0.3 任务语义和模型调用记录，业务动作继续经过原 authority 与同一 Coordinator / EventStore。首例使用 NIST Norris 实测校准数据，同一 profile 接受符合规定的其他 CSV。

**新增责任。** 外部模型调用前的数据披露和次数控制；实际请求与响应来源；模型等待期间的过时上下文与暂停；真实 CSV 的输入快照、数值有效域和独立检查。它们均由本次真实接入直接产生。

**更简单的替代。** 仅用确定性校准程序处理 CSV，可以完成计算，但无法检验真实模型提案、等待期间控制与来源关系。保留这种能力作为执行工具，不把 LLM 当数值计算器。

**更复杂的替代。** 新建完整 Agent 框架、模型网关、HTTP/MCP 服务、浏览器产品和多 Agent 调度。这些会新增身份、部署、维护及调度责任，本阶段没有必要。

**范围。** 一类有限数据任务、一个通用模型接口、一份 DeepSeek 薄适配；同一任务固定提供方与模型。本次先交付 DeepSeek 的真实闭环。通用性以接口隔离与离线契约测试检查；第二家真实替换尚未验证，后续按需要补齐，不为四家矩阵延后本次交付。

**风险与回退。** 新代码不能透明接管旧 v2 的执行 pins。旧事实与 pins 不改写，旧任务继续执行使用原固定构建。新任务输出独立、原文件不变；暂停关闭新的网络与业务准入。已发出的模型请求和费用无法靠删除文件撤销。

**停止条件。** 需要改变旧 wire/事件含义、给模型开放 shell/审批权限、增加常驻服务/数据库/依赖，或不能满足独立数值验证时，停在具体冲突处提交更小替代。不能用 mock 冒充 live、不能降低验收要求制造成功。

**验收。** DeepSeek 的真实请求/响应、真实数据、实际 worker、独立 verifier 和可读成果页相互对应。自动演练保留测试控制身份，候选交由 Owner 体验接受。接口契约测试、真实调用与 Owner 验收分别报告；不做四家模型性能排名。

## 1. 当前事实与拟议变化

以下现状来自固定基线，路径相对 prototype/ados-local/。

| 责任 | 已实现事实 | 本阶段拟议变化 |
| --- | --- | --- |
| 业务授权 | authority/governance.ts 的九字段 action、精确 scope、时间/额度/控制/UNKNOWN 判定 | 原样复用；授权核心不理解 CSV、不调用模型 |
| 持久化 | storage/event-store.ts 的事务、事件链、投影、lease/fencing、effect 与观察 | 在同一库加入 v3 事件和模型调用事实；不加第二本账 |
| 提案 | v2 来源保存、严格解析、来源到 action/effect 的关联 | 新来源绑定真实 model call、响应与请求时上下文 |
| 输入/执行 | createV2()、planProfile()、worker 固定 signal/software fixture | 新真实 CSV profile 与受控 worker |
| 验证/覆盖 | 旧 verifier 硬编码 A/B、10 行、已知系数；coverage 固定产物后缀 | 新数值 verifier、渲染器和 profile 产物清单；旧实现保留 |
| 用户入口 | 当前 CLI、数字菜单和静态 HTML 结果页 | CLI 调用稳定应用动作，继续作为实际 Owner 入口 |
| Owner 身份 | control()/controlV2() 直接检查 TTY 与本地用户 | 新 v3 将可信入口验证与业务解释分开，仍只落地本地 Owner 通道 |
| 编译 | 旧 compiler 有来源绑定能力，但整体依赖旧 benchmark case | 只复用独立函数；新增有限任务准备，不能伪造旧 case |
| 模型接口 | 当前代码未接真实模型；v2 明确拒绝其他来源 | 提供方中立接口及受控 transport，不硬编码一家 |
| 旧扩展 | browser-extension/、native/、intake/ 已有旧 walking-skeleton 资产 | 本阶段不重做扩展，不声称它已经接通当前治理运行时 |

### 1.1 四家 API 的证据边界

Owner 提供了“此前实验使用过四个模型家族 API”的事实。本轮可读取的研究仓主要存放研究控制文档，未取得实际 P1 provider 源码、四家最新模型 ID 和本机配置。因此：

- 不根据聊天记忆猜四家的确切名单。
- 不要求 Owner 再买一套 API，也不先指定 OpenAI。
- 实施开始时，本地 Codex 优先定位已有 DeepSeek 的 provider 源码、非敏感模型配置和脱敏协议 fixtures；只记录本次采用内容，不开展四家封装盘点工程。
- 只迁移请求/响应、错误与 usage 映射；不搬研究调度器、实验数据、计分器、私有日志或凭据。
- 已有研究调用封装中的重试/fallback 不能直接继承。它们可能适合完成实验矩阵，却不符合当前任务的授权和恢复语义。
- 若找不到旧调用封装，可按已核实官方协议实现这份薄适配，不因复用位置不明停下离线实现。凭据只有实际发送时才需要；若确实不可用，只报告缺少的环境变量名或本地配置位置，不能要求在聊天中粘贴密钥。

## 2. 第一条完整用户路径

### 2.1 用户提出的任务

示例：

> 对这份二维测量数据做带截距的线性校准分析。保留原数据，给我拟合结果、残差图和数据问题说明；不要删点，不要改仪器，也不要把拟合好直接说成仪器合格。

入口收集：用户原话、Owner 指定的本地 CSV、x/y 的含义和已知单位（可为未知）、一个已配置的 provider/model。

本地准备代码读取所选文件，校验格式并建立内容绑定快照。它不调用模型。任务卡明确展示有限方法、成果、原始请求、模型披露内容、调用上限和写入位置。用户选择文件授权这次本地准备；业务执行和网络外发仍等待明确批准。

### 2.2 一次明确批准覆盖什么

同一任务卡批准两类范围：

1. **业务范围**：在指定输入快照上进行一次带截距 OLS 校准并生成规定成果包。
2. **模型范围**：指定提供方/模型，只接收本任务用户说明、白名单数据摘要和已验证结果；最多规定次数的调用。

这避免“为了生成批准卡，系统先偷偷把数据发给模型”。第一版任务卡由确定性 profile 准备。模型在已批准的有限任务内理解需求、识别缺失信息并提出行动，不宣称已实现任意自然语言任务编译。

### 2.3 正常两轮交互

- 第一次模型调用：读取用户请求、允许披露的数据摘要、任务要求与能力，提出校准 operation，或明确询问/拒绝不支持的需求。
- ADOS：验证响应来源和当前上下文，展开规范 action，经过原事务授权和最后派发检查，运行真实 worker。
- 独立 verifier：重读输入，检查数值、逐行残差、图表数据和产物绑定。
- 第二次模型调用：读取真实、已验证结果，解释如何阅读以及哪些结论不能推出，引用实际结果条目。
- ADOS：形成带来源的解释与确定性数值报告，展示覆盖、未决项和真实调用记录。
- Owner：查看当前候选并明确接受或拒绝。模型说“完成”不改变候选判据。

Norris 的 OLS 本身不需要模型。引入模型是为了验证请求到行动、执行反馈到解释这一真实接入关系；本阶段不据此宣称模型优于确定性流程或已降低人类注意力成本。

### 2.4 有限循环的边界

本阶段只有一个实际科学操作，因此不人为增加方法切换、数据删除或多 Agent 分工。允许有限的“提案—观察—解释”循环。模型提出 need_input / unsupported 时停止并显示原因；补充信息若改变批准的输入或范围，准备新任务，不自动扩权。

已有权限、计划与要求的独立语义继续成立。修改 plan 不增加许可；变更数据、模型提供方、方法上限不热迁移到原任务。

## 3. 前端、模型和执行分别接在哪里

~~~mermaid
flowchart TD
  UI["当前 CLI；将来扩展或工作台"] --> APP["任务应用接口：请求、视图、明确决定"]
  APP --> CO["原协调器与同一事件账本"]
  CO --> MC["模型许可、上下文与调用记录"]
  MC --> PA["提供方协议适配与受控发送"]
  PA --> PR["保存响应、解析行动提案"]
  PR --> AU["原确定性业务授权"]
  AU --> EX["受控本地数据执行"]
  EX --> VE["独立检查与成果覆盖"]
  VE --> CO
  CO --> APP
~~~

这是进程内职责图，不据此建立多个服务。

### 3.1 应用接口的稳定内容

- TaskInput：用户原话、明确选择的输入、任务 profile 和提供方绑定。
- DecisionPreview：要批准/改变的精确对象、版本、后果与摘要。
- TaskProjection：目标、当前许可、计划、交付覆盖、实际效果、模型调用状态、待决项和可用动作。
- ArtifactRef / CheckRef：实际产物与检查的稳定身份。
- 稳定动作 ID，例如 approve、pause、continue、cancel、accept；CLI 菜单序号只是当前显示。

未来 Chrome 扩展只需把交互映射到这些对象。其它浏览器、网页或已有工作台可以使用同样语义，但身份验证、文件选择和传输仍需各自实现，不能把“接口相同”当成所有入口已经安全。

### 3.2 应用端口轮廓

下列是拟议接口，不是当前可编译 API：

~~~ts
interface TaskApplication {
  prepare(input: TaskInput): Promise<TaskDraft>;
  read(taskId: string): TaskProjection;
  list(): readonly TaskSummary[];
  preview(taskId: string, change: DecisionIntent): DecisionPreview;
  applyOwnerDecision(
    owner: TrustedOwnerContext,
    preview: BoundDecision
  ): Promise<DecisionResult>;
  continueTask(taskId: string, expectedRevision: number): Promise<void>;
  closeSession(): Promise<void>;
}

interface ProposalPort {
  submitStoredProposal(sourceRef: string): Promise<AdmissionResult>;
}
~~~

原协调器已经承担任务生命周期。应用接口只整理本次确实需要的入口，不创建另一个状态机或复制 coordinator 状态。

read/list 使用现有只读记录/投影路径，不获得 writer lease、不调用 openRecord()/reconcile、不运行 verifier、不改变候选或恢复执行。旧绑定不匹配时仍可显示历史记录、观察时间与原构建限制；继续执行和重新验证另走受控路径。所有可变动作携带显示时的 revision/决定绑定，旧菜单或旧页面不能把过时选择应用到新状态。

TrustedOwnerContext 必须由本地真实 Owner 入口验证。不能由普通 JSON 的 approved、role 或 actor 字段构造。模型适配器只接触受限上下文和解析出的提案，不拿 Owner 端口、数据库句柄、worker 句柄或任意文件访问能力。

TypeScript 类型不是安全沙箱。现有可信宿主/同 OS 用户边界继续适用；本阶段不新增防恶意同 UID 代码的保证。

### 3.3 本阶段前端范围

继续使用 npm.cmd run governance 这一入口，增加一个“真实测量数据校准”任务选择，以及模型使用摘要。产物继续通过现有机制打开只读 HTML。不另建第二个 launcher、HTTP daemon、MCP Server 或新管理台。

旧浏览器扩展保留。未来接入时需把其旧 native 协议与新应用接口、Owner 身份进行实际适配；本阶段只留下清楚的边界，不宣布接通。

## 4. 通用模型接口

### 4.1 核心不持有提供方特有语义

共同层处理：许可、上下文来源、发送次数、状态、原始请求/响应、过时检查和提案验证。

适配层处理：该提供方的 endpoint 格式、消息结构、结构化输出方式、输出上限参数、finish/refusal/error 和 usage 映射。

一项任务固定 provider/model/adapter/config。没有自动择优、跨家 fallback、热切换或负载均衡。批准向 A 披露不等于批准向 B 披露。

### 4.2 编码、发送、解码分开

~~~ts
interface ProviderBinding {
  providerRef: string;
  requestedModel: string;
  endpointProfileRef: string;
  adapterVersion: string;
  configurationDigest: string;
  capabilityDigest: string;
}

interface ProviderCapabilities {
  structuredOutput: "native_schema" | "json_mode" | "text_only";
  nonStreaming: boolean;
  outputLimit: {
    supported: boolean;
    covers: "visible_output" | "visible_and_reasoning" | "declared_other";
    nativeParameterRef: string;
    separateReasoningBudgetRef: string | null;
  };
  usageFields: readonly string[];
  reportsRequestId: boolean;
  reportsResponseId: boolean;
}

interface CognitiveProvider {
  describe(binding: ProviderBinding): ProviderCapabilities;
  encode(
    context: ApprovedTurnContext,
    binding: ProviderBinding,
    limits: ModelCallLimits
  ): PreparedProviderRequest;
  decode(
    response: RecordedProviderResponse,
    binding: ProviderBinding
  ): ProviderTurnResult;
}
~~~

encode 和 decode 不发送网络、不修改任务状态、不加载额外文件。可信 transport 在 Coordinator 已完成持久发送标记和末次检查后，发送 encode 给出的同一份字节。凭据在发送侧注入，绝不进入模型 context、body 证据或报告。

第一版采用非流式、单请求、无模型内置工具模式。所有重试显式关闭。endpoint 来自可信本地配置；拒绝重定向，模型不能提供 URL。沿用 Node 的已有 HTTP 能力；如实际端点必须新增依赖，先报告必要性，不默认引入 SDK/Agent 框架。

### 4.3 输出能力差异

| 提供方能力 | 使用方式 |
| --- | --- |
| 原生 JSON Schema | 使用它，但宿主仍执行完整 strict parser 和业务校验 |
| JSON mode | 仍由宿主检查字段、版本、枚举、长度和重复 key |
| 仅文本 | 明确要求整个输出是约定 JSON；不符合就拒绝该提案 |
| 输出被截断/拒答/未知 finish reason | 记录真实状态，不按完整成功处理 |
| 不支持所批准的硬限制 | 创建任务时显示 unsupported；不能运行中静默忽略 |
| usage 缺失 | 保留 null/未知，不能填零 |
| requested model 与 returned model 不同或未报告 | 仅接受 binding 中明确采用的相容标识/alias 映射；未声明的不相容返回不产生提案或合格解释。提供方按能力声明不报告时记为未知，不补造版本保证 |

不从 Markdown 代码围栏、散文或多个对象里正则拼出一个可执行指令。不把格式正确当作内容正确。

### 4.4 模型允许返回什么

~~~ts
type ProposalTurn =
  | { kind: "propose"; operation_ref: string; reason: string }
  | { kind: "need_input"; question: string }
  | { kind: "unsupported"; reason: string }
  | { kind: "stop"; reason: string };

type ObservationTurn =
  | { kind: "explain"; fact_refs: readonly string[]; text: string }
  | { kind: "need_input"; question: string }
  | { kind: "stop"; reason: string };
~~~

schema 严格限制分支、字段、长度。没有 shell、路径、代码、grant、Owner 身份、批准标志、effect key 或任意参数。操作和完整参数由可信 profile 展开。

输出正文限制 16 KiB。reason/text 等人可读字段在终端与 HTML 中转义。模型解释与科学数值分区显示；fact_refs 能检查引用存在，但不能据此声称整段自然语言已被证明正确。

本阶段 v3 完整候选必须同时覆盖科学成果和一份第二轮有效 explain 记录。该解释绑定当前输入快照、要求、已验证科学成果摘要、provider binding、完整响应 body/text 摘要及有效 fact_refs；这些身份和失败历史摘要进入 candidate digest，接受前回读。数值 PASS 后只能显示“数值成果已就绪，解释待完成”，不能提前允许完整接受。明确结束的失败调用保留历史，不永久阻塞；仍在途或 UNKNOWN 的调用阻止完整候选。第二轮失败后显式继续只补模型轮次，不重跑已成功的 OLS effect。

### 4.5 本次先 DeepSeek，分清三个成熟度

提供方支持状态分别记录：

1. 协议适配已实现：编码/解码和错误映射通过契约测试。
2. 真实调用已验证：确切配置实际返回，原始请求/响应可核查。
3. ADOS 闭环已验证：模型提案实际进入授权、执行、独立验证及成果交付。

本次由已有 DeepSeek API 完整完成主场景。共同层不得出现按 DeepSeek 模型名绕过授权、来源、错误或覆盖检查的分支。离线测试使用明确的协议 fixtures/测试适配器覆盖不同输出和 usage 形状；它们不构成第二家真实模型已接入的证据。

第二个独立家族沿相同接口完成真实闭环，仍是将来证明可替换性的直接证据。本次不调用第二家、不开发三份占位适配、不为“凑齐四家”增加网关或重写研究 runner。报告明确标注“DeepSeek 已达到的层级；其它提供方尚未实测”。

### 4.6 DeepSeek 首次采用配置

按 2026-12-04 已核查的官方 Chat Completions、JSON Output 与 Models & Pricing 文档，本次直接 API 路径采用如下约束；这些字段只属于 DeepSeek adapter/config，不渗入通用 authority。[D1][D2][D3]

- 优先复用本地已有 DeepSeek 凭据与已确认的服务目标；不修改原实验配置、不把其 key 自动发给另一个 host。官方直连为 https://api.deepseek.com 的 /chat/completions。若已有配置为中转服务，仅在原受信接收方、实际协议和限制均可确认时沿用；不猜中转 URL。
- 官方直连首次任务推荐 requestedModel=deepseek-flash。当前官方文档列出该 ID；旧实验中的 model ID 必须核实，不能把旧别名当成冻结权重的保证。最终采用的 endpoint/model/adapter/config 在发出第一条任务请求前记录并绑定；非官方服务使用其实际已核实的模型 ID，不强改成官方 ID。[D1][D3]
- 明确 stream=false、thinking={type:"disabled"}、response_format={type:"json_object"}、max_tokens=2048。省略 tools、搜索、文件上传与其它外部工具。提示词要求整个回复为 JSON，并提供符合本合同 schema 的示例。不能省略 thinking 而意外采用官方默认推理模式。[D1][D2]
- 本次不依赖原生 JSON Schema。宿主仍执行 strict schema、重复 key、大小、来源与当前许可检查。finish_reason=stop 也可能返回空白；空白/空内容、length、tool_calls、过滤、资源不足、中断或未知结束原因均不能成为提案或合格解释。[D1][D2]
- 记录原始 id/model/finish_reason/usage 及可用的安全响应身份。缓存命中/未命中是输入 token 的组成项，不再次加到 prompt_tokens；usage 缺失仍为未知。实际 requested/returned model 相容规则属于绑定，不能在收到未知返回后临时放宽。
- 若必须验证凭据/可见模型，最多进行一次不含任务数据的 /models 元数据请求；不增加 hello-world 付费探针，首个生成请求直接服务真实闭环。此元数据请求由开发验证执行并记录，不引入运行时自动发现或模型网关。[D4]
- SDK 自动重试、跨模型 fallback、HTTP 重定向全部关闭。Node 既有网络能力足够时不新增 SDK。官方文档只是协议依据，实际可用与费用以本地运行事实单独报告。

这些参数是本次公开数据验证配置。若实际已有服务不能实现非推理、输出限制或确定的接收目标，完成离线部分并报告这一具体 live 阻塞，不换一家服务、不取消限制来换取通过。

## 5. 模型使用许可与调用事实

### 5.1 为什么需要这一小段新增治理

第一次真实 API 调用就会披露数据并可能产生费用。现有业务 grant 精确绑定科学 action，无法直接表示“稍后产生的真实观察可以作为第二轮模型上下文”。

本阶段采用一个窄 ModelUsePolicy，不构建通用权限 DSL，也不把动态请求模板摘要假装成精确的实际请求摘要。它位于原任务、原 Coordinator 和原 EventStore 中，使用同一控制状态、时间和 lease。

~~~ts
interface ModelUsePolicy {
  binding: ProviderBinding;
  contextProfileRef: string; // 本阶段采用 calibration-summary-and-results/v1。
  promptRef: string;
  responseSchemaRef: string;
  maxAttempts: number;
  maxRequestBytes: number;
  maxResponseBytes: number;
  maxOutputTokensPerAttempt: number;
  outputLimitSemanticsRef: string;
  timeoutMs: number;
  expiresAt: string;
}
~~~

本次每项任务固定上限：最多 4 次发送尝试；单次请求 body 不超过 64 KiB；单次响应 body 不超过 1 MiB；输出上限 2,048 token；单次等待 60 秒；许可有效 60 分钟。它们都在批准卡明确显示并进入绑定。正常闭环只需两次模型调用。本次开发 live 验证总上限为 8 次生成请求，跨任务/重启累计，详见 §11.2；这不变成通用运行时的第二套额度系统。

某家模型不支持该输出上限或需要不同的 reasoning 预算，使用其能力声明准备相应卡片；不假装所有 token 字段完全等价，不静默改配置。限制到底覆盖可见输出还是可见输出加推理、对应的原生参数和独立推理预算，全部进入 configurationDigest 与批准卡。正式运行以 Owner 批准卡中已核实的值为准。若必需约束无法提供，该配置明确 unsupported。

### 5.2 默认披露白名单

允许发送：

- 当前任务的用户原话，最多 8 KiB；
- 所选数据的列含义、明确提供的单位、行数、范围和格式检查结果；
- 当前能力、要求、计划和有效许可的受限视图；
- 本任务可信 worker/verifier 产生的指定数值、检查状态与证据引用。

默认不发送原始完整 CSV、绝对路径、其他任务、环境变量、密钥、目录清单、认证参考答案或原始研究材料。白名单中的统计摘要仍然属于数据披露，必须在批准卡中说明。首例仅使用公开 Norris 数据。

任务新增文件、修改原话、切换提供方或要求更多披露，不能悄悄扩展旧 policy。第一版重新准备任务；不建立通用会话记忆或文件检索服务。

### 5.3 精确请求与来源绑定

模型调用记录至少包含：

- call_id、task_id、turn_kind 和发送序号；
- provider binding / model policy / prompt / schema 的精确版本；
- 请求时 plan、requirements、control 的 revision；
- 输入快照及已使用观察的摘要；
- 实际请求 body 的字节引用和 digest；
- 发送/返回时间、HTTP 状态和安全的 provider request/response ID；
- 实际响应 body 的字节引用和 digest；
- 原始 finish reason、returned model、原始及规范化 usage；
- 解析提案文本的位置、文本原文及 digest；
- source 到 action/effect 的最终关联。

模型生命周期事件只推进事件序号，不冒充 plan 或 requirements 修订。旧响应不能在返回时被重新贴成最新 plan revision。

只保存允许的安全响应元数据，不保存 Authorization 头、query 中的凭据或 API key。实际请求正文和收到的响应证据必须保留在任务的本地受管证据目录；公开报告另做明确脱敏，不把私人研究材料推到公开仓库。这里的正文是交给 HTTP 客户端或收到的响应实体字节，不宣称保存 TLS 数据包。

响应必须边接收边计数，不能无界 response.text() 后才检查。完整且不超限时保存完整正文与摘要；超限、中断或只有前缀时，只保留标记为 partial 的受限前缀、接收字节数和传输状态，完整正文 digest 为空，不冒称完整原响应。这类响应不生成提案或合格解释。1 MiB 协议响应上限与抽取后 16 KiB 模型正文上限分别检查。

### 5.4 发送顺序

1. 读取当前许可、输入身份和观察。
2. 构造白名单 context；所选 adapter 编码为确切请求。
3. 原子写入请求证据文件；在原 EventStore 事务中记录带 call_id、turn、context 与 body digest 的 PREPARED 事件。此时不消耗发送额度，每项任务最多一个当前模型调用；孤立文件不构成发送资格。
4. 发送事务从合法 PREPARED 记录推进，重新检查 policy、控制、时间、lease、版本、字节身份和剩余次数。
5. 持久记录 DISPATCH_MARKED，保守消耗一次模型尝试额度。
6. 事务结束后，末次检查关闭标志、lease、许可和字节身份，直接发出该请求；不在事务内等待网络。
7. 保存原始响应，然后做纯解析、严格提案校验与当前状态检查。
8. 合法新提案才进入业务 submitProposal 路径。

本地事务与网络发送不可能原子完成。第 5 步后崩溃，即使可能没发出，也不能自动当作“没发生”重发。这个边界必须在报告中如实保留。

### 5.5 失败与恢复

| 状态/事件 | 行为 |
| --- | --- |
| PREPARED，尚未标记发送 | 显式继续可以重新检查后首次发送；若上下文已过时，记录 NOT_SENT/STALE，不复用过时正文 |
| DISPATCH_MARKED 后失去结果 | UNKNOWN；不自动重发，不退回尝试次数 |
| 收到明确 HTTP 错误、拒答、无效 JSON | 记录失败；无业务 effect；已尝试的调用计数保留 |
| 明确失败后显式继续 | 仅在剩余许可内新建 call_id；不由 adapter 自动重试 |
| UNKNOWN | 当前模型循环停止；P2 不建立通用远端查询/自动重试。已有数值产物可查看；完整交付不伪报齐备 |
| 暂停/取消/EOF/SIGINT | 立即禁止新模型调用与业务派发，不等待 API 返回才关闭 |
| 本地 abort | 仅停止本地等待；不声称服务端已停止或费用为零 |
| 迟到响应 | 可保留事实，不能自动解除暂停或启动 worker |
| 计划/要求/权限在等待时变化 | 旧响应保留旧上下文，不能重新贴 revision；业务使用被拒或等待明确重新规划 |
| 重启/打开/重放 | 只认回记录和结果，不自动调用模型或 worker |
| 重复响应/来源 | 认回原关联；不多耗额度、不新增 effect、不重跑科学动作 |
| lease 被替换 | 旧持有者不得修改当前状态；可留限定的本地响应字节供当前持有者核对，不越权续跑 |

调用次数是宿主可约束的发送尝试数；输出 token 上限由已核实的提供方参数约束。使用量和金额估算单列，未知不填零。不能把模型调用数或业务效果数宣传成精确的美元硬上限。live 验证仅在本次明确批准的 DeepSeek、公开输入与有界尝试范围内进行。该授权不扩展为无限调用、其它提供方或私人数据外发。

## 6. 真实数据任务

### 6.1 首例：NIST Norris

NIST 将 Norris 标记为 Observed Data：36 对臭氧监测仪校准观测。x 是 NIST 的测量，y 是客户仪器的测量。源文件列序为 y x，附件已明确换为 x,y，保留所有行和顺序。[N1][N2]

已读来源没有给出浓度单位，报告必须写“来源未说明”，不能擅自填 ppb/ppm。它是既有公开实测数据，不是用户新采集数据，也不是新科学发现。

同一 profile 允许其它满足下述格式的数据；Norris 名称、参考系数和固定行数不能成为通用 worker 的分支。

### 6.2 可直接使用的输入

随本文准备的 norris-calibration.csv：

- 36 行数据，405 字节，UTF-8/ASCII，LF，末尾 LF；
- SHA-256：74ad6373719fea7bc97ddcafc9c1276705afed853a6e7bd1e61904997aa0fc3b；
- 来源是官方 .dat 经 web 工具读取后的数据文本，程序化转写、换列；
- 未取得官方 .dat 的原始下载字节，故其原始字节 hash 未声称已知；
- 逐行映射和独立准备核对保存在本次工作材料中。本文附完整 CSV，可重建同一输入。

本轮用 Python 3.12.16 的 Fraction 精确有理数运算和 Decimal 80 位显示核对七项 NIST 参考统计量，一致。**这是输入准备核对，不是 ADOS 的运行时测试或真实模型集成测试。**

### 6.3 有限 CSV 契约

建议固定为：

- 本地一个常规文件；1 MiB 上限，3–10,000 行。
- UTF-8，支持 LF / CRLF；允许一个起始 BOM，但实际输入快照按原字节摘要。
- 第一行为精确 x,y；其后每行两个不加引号的十进制/科学计数法数值。
- 不猜分隔符、不自动选列；不接受额外文本列、额外字段、空值、NaN/Infinity。
- 单个数值文本最长 64 字节；数值有限且绝对值不超过 1e9。
- 保留重复 x 和重复观测。不删除、不插补、不去重、不排序后再声称保留原行。
- x 的跨度为零时明确无法估计。跨度小于等于 64 × Number.EPSILON × max(1, max|x|) 时标为当前数值范围不支持，不默默换模型。
- y 常数时可报告拟合，但 R² 明确为 null / not_defined。
- 只把语法/数值不受支持作为执行阻塞；拟合差可以形成诚实的诊断成果。

单位等元数据由用户或来源明确提供。profile 不推断科学单位，不自动反演校准关系、不修仪器、不做计量合格判定。

### 6.4 输入快照和可逆性

Owner 选择文件后，可信准备代码从实际打开的文件建立受管的内容绑定快照；同一快照供任务卡、worker 和 verifier 使用。记录原选择来源，但不把绝对路径发给模型。

批准对象明确是该快照。原路径之后变化，不自动改变本任务；需要使用新数据则新建任务。受管快照字节被修改、丢失或路径被替换，必须拒绝新执行和接受。

本阶段不承诺“输入不变”覆盖源路径未来全部写入。保证是：ADOS 不写原文件，实际执行和接受绑定明确的已选快照。

输出写入新任务/effect 目录。删除输出可撤销本地派生产物，但不能删除治理历史或抹掉已发生的模型外发。

### 6.5 科学产物

- analysis.json：输入与方法身份、n、截距、斜率、SSE、残差标准差、R²/未定义说明、规范化参数及警告。
- residuals.csv：原数据行号、x、y、预测值、残差。
- fit.svg、residuals.svg：实际点和拟合/残差坐标，有明确坐标和单位说明。
- report.html：方法、数据问题、数值、图表、限制和检查覆盖。
- 执行回执与独立检查记录。
- 模型解释：单独标记为模型生成，引用实际事实。数值 verifier 的 PASS 不扩展为整段解释正确。

图表使用可信固定渲染器。模型文本按纯文本转义，HTML 不加载远端脚本或资源。

### 6.6 数值实现与独立核验

建议 worker 使用中心化/尺度化的两遍 OLS，补偿求和；保存中心、尺度和规范化系数。verifier 不调用 worker 的 fit 函数，独立重读/解析输入，用两列设计矩阵的 QR 路径检查结果，并逐行重算预测与残差。

拟议的冻结规则：

- 独立从输入计算 mx=mean(x)、sx=max|x-mx|；非全零 y 使用 sy=max|y|，全零 y 使用 sy=1。以 u=(x-mx)/sx、v=y/sy 检查规范化计算；verifier 不采用 worker 自报尺度作为检验依据；
- 独立结果比较采用 atol=1e-12、rtol=1e-10 的规范化量容差；
- 检查平均规范化残差及平均 u×残差的绝对值不超过 1e-10；
- 拟合、预测和残差以规范化表示为权威：prediction=sy×(alpha+beta×u)。原尺度 slope=sy×beta/sx、intercept=sy×alpha-slope×mx 供报告，并说明大偏置、小跨度时的有限精度限制；不得要求容易消减的 slope×x+intercept 在同一严格容差下逐点一致；
- 核对系数换算、逐行数据身份、SSE 与残差标准差。非零规范化统计量换回原尺度发生上溢/下溢而无法忠实表示时，标为当前数值范围不支持，不能填 0 并 PASS；
- 图表数据必须对应同一组实际点和预测，不能只验证“SVG 文件存在”；
- 数值结果非有限、病态到无法满足检查或产物缺失时不产生 PASS。

以上是工程数值检查容差，不是测量不确定度或仪器精度。

Norris 独立参考回归另外固定以下门槛；参考值只进入验证/测试，不进入 worker 求解输入或模型上下文：

| 指标 | NIST 参考 | 绝对误差上限 |
| --- | ---: | ---: |
| 截距 | -0.262323073774029 | 1e-9 |
| 斜率 | 1.00211681802045 | 1e-11 |
| SSE | 26.6173985294224 | 1e-8 |
| 残差标准差 | 0.884796396144373 | 1e-10 |
| R² | 0.999993745883712 | 1e-12 |

NIST 认证值来自高精度计算并舍入为十五位有效数字，普通浮点结果允许微小差异。[N3][N4] 若实现不能满足此约定，应检查算法/输入；不在事后扩大容差来“过测”。

高 R² 不证明仪器合格；NIST 数据参考也不构成 ADOS 获得 NIST 认证。[N5]

## 7. 新版本与旧任务兼容

### 7.1 显式新语义

建议新增：

- governance-delegation/v0.3 及相应 requirements/plan/proposal/source/receipt/candidate/binding；
- governance.v3.* 事件；
- model-call 与 model-use-policy 的明确新对象；
- source_kind 为真实 model_api，隔离测试仍明确 synthetic_test。

实际字段应一次性定义 exact schema。旧 v2 继续只接受旧模板/测试来源；不得把真实模型标为 builtin_template，也不得在 Phase 2 binding 中填 Phase 1 合同。

业务 GovernanceAction 继续使用 governance-action/v0.1。profile 将快照、方法、完整参数和资源规范化到已有九字段；authority 不需要了解提供方或 CSV。

版本号表示新增运行语义，不是要求发布一个软件 Release。

### 7.2 同一存储与共享执行路径

沿用 EventStore、SQLite 物理表、事件链、JSON 投影、事务与 lease。新对象由版本 dispatcher 处理。根据现有物理表形状，本方案不要求 SQL migration。

实施在新工作树的独立运行目录进行；“同一库”指同一任务的业务事实与模型调用共用现有 EventStore 结构，不要求向 I:\ados-p1 的真实任务库写入 v3。混合版本兼容检查使用一次性副本，保留原库和原构建。

只抽取真实共用的小函数；不能复制一套 Coordinator、EventStore 或整套 v2 reducer 作为“v3 系统”。新 reducer 表达新增语义，已有 effect/control 公共逻辑经兼容回归后复用。

检查所有版本分支，尤其 EventStore.#governanceEventType() 的“非 v1 即 v2”以及 dispatchGovernance()/assertGovernanceWorkerLaunch() 当前仅对 v2 运行的守卫。必须显式识别 v1/v2/v3，未知拒绝；将 v2/v3 共用的 operation、来源关联、reservation、plan、全局活动和末次派发检查置于同一受信路径。不能因为 v3 没命中旧分支就跳过检查。

模型请求与响应文件属于原任务证据目录，不另建网络调用数据库。

### 7.3 旧 pins 的现实约束

旧 v2 的 trusted module pins 已覆盖 coordinator、EventStore、dispatcher、console 和 view。修改这些共享代码，旧 v2 在新构建下可能无法继续执行，这是已有 binding 的含义。

本合同不同时要求“修改共享模块”与“这些模块旧 JS 字节完全不变”。

必须保证：

- 不修改旧事件、旧业务事实、旧接受记录和 stored binding；
- 新程序保持旧版本解析/重放含义；未知版本明确拒绝；
- 绑定不匹配的旧任务保持可说明的历史观察，执行/重新核验使用原固定构建；
- 保留第一阶段工作树及原环境；不覆盖其构建和数据；
- 七个旧直接执行模块保留原执行内容及固定工具链下的编译字节：governance-worker、governance-profiles、governance-software、governance-renderer、verifiers/governance-profiles、authority/wire、canonical/index。authority/governance 的业务准入语义同样保持；新增能力使用新模块。共享 coordinator/EventStore/dispatcher/UI 允许必要修改，不要求旧 v2 所有 trusted modules 字节不变。不能保持这七模块时，报告具体依赖冲突并停止扩大修改；
- 新 v3 binding 覆盖新增可信 profile、来源解析、模型 context/transport、数值 verifier、控制解释和采用合同；
- 不能通过 repin 或伪造当前构建摘要让旧任务继续；
- 旧程序遇到包含 v3 的库应拒绝，不承诺任意二进制降级。

## 8. 模块级实施范围

| 模块落点（建议） | 工作 | 复用与边界 |
| --- | --- | --- |
| application/governed-task.ts | 整理任务准备、读取、差异预览、Owner 决定、继续/关闭的进程内接口 | 直接委派现有 coordinator；不另存任务状态 |
| compiler/ 的新有限准备模块 | 用户原话、选定快照与 profile 形成未批准任务卡 | 复用独立来源绑定；不改旧 benchmark 语义 |
| cognition/provider.ts 及 providers/ | 统一 encode/decode/capabilities，迁移实际需要的协议映射 | 厂商差异只在适配层；无自动路由 |
| cognition/context.ts、transport.ts | 白名单上下文、确切字节发送、安全响应保存 | 由 coordinator/model policy 授权；密钥只在可信宿主 |
| governance/v3-* | strict types/wire/reducer/coverage，模型调用与来源关联 | 不改旧版本解释；不增加权限 DSL |
| governance/version-dispatcher.ts | 接入 v3 读/重放/检查 | unknown 拒绝；不得降级 |
| storage/event-store.ts | 新版本事务和模型 call 记录/额度，来源-effect 关联 | 原账本、lease、fencing 和 projection 一致性复用 |
| coordinator/governance.ts | 新任务分支、有限模型循环、profile 执行接缝、关闭与恢复 | 最后检查、effect 生命周期与控制路径共用 |
| profiles/calibration/ | 快照校验、有限 operation、真实 worker、固定图表/报告数据 | 旧 signal/software 模块不放宽 |
| verifiers/calibration.ts | 独立解析、QR/数值关系与产物检查 | 不引用 worker fit；参考值只属检验 |
| governance console/view、evidence report | 现有菜单增加真实任务，显示模型外发与数值/解释检查边界 | 稳定动作 ID 到菜单映射；保持一个入口 |
| test/、公开数据说明 | 直接回归、协议 fixtures、Norris 参考与来源 | synthetic 与 live 分开；不公开原始私有记录 |
| docs / README 当前状态 | 按实际实现更新使用与边界 | 一份阶段 2 实施报告；历史报告不改写 |

执行接缝只支持已采用的静态受信 profile，例如 validateBoundInput、buildWorkerRequest、workerEntry、verify、artifactManifest。它不是运行时任意安装插件的系统。模型不能挑选脚本文件或提供可执行代码。

## 9. 实施顺序与每一步的可见结果

以下是同一交付的实现顺序，不建立额外管理阶段。

1. **固定基线和输入。**检查工作树/HEAD；保留旧任务环境；定位现有 provider 协议封装；冻结 CSV 与来源；列清已支持参数。结果是一套可启动的真实输入和具体适配清单。
2. **实现数据能力和独立检查。**新增 profile/worker/verifier，在隔离测试宿主验证实际文件与 Norris 数值。此时只能声称数据能力已实现，不能声称 Agent 已接入。
3. **接通 v3 与共同执行链。**实现版本、快照、覆盖和窄执行接缝；检查旧账本、效果和 pins 边界。
4. **接入通用模型调用。**完成 policy、准确字节、call 记录、provider encode/decode、来源与旧上下文拒绝；故障测试先于 live 调用。
5. **完成同一入口的真实闭环。**CLI 只收集请求/文件/模型选择和明确决定；后台通过共同应用接口推进；报告展示真正产物。
6. **形成候选并停止。**DeepSeek 闭环与必要回归完成后，停止可选 live 调用，提交实现、实际证据和一份结果报告，交由 Owner 体验；未验收时保留 OWNER_ACCEPTANCE_PENDING。第二家真实验证明确留作未完成，不阻塞本次候选，不合并、不 Release。

## 10. 必须覆盖的直接回归与验收

这些是本次执行合同要求；合同定稿时尚未运行，必须由实施者报告实际结果。

| ID | 场景与可观察结果 |
| --- | --- |
| P2-01 | 未批准/仅查看/打开任务：模型 HTTP 发送数和业务 worker 数均为零 |
| P2-02 | 应用端口可直接驱动隔离宿主，CLI 只是映射；模型/普通 JSON 不能伪造 Owner 决定 |
| P2-03 | 真实 CSV 支持契约内变化；快照/参数身份改变使旧行动/接受失效；源路径后来变化不偷换已批准快照；原文件不被修改 |
| P2-04 | Norris 36 对值正确映射，实际计算满足独立参考；换兼容 CSV 不返回 Norris 固定答案 |
| P2-05 | 缺列/缺值/非有限/超限/零跨度明示；重复观测保留；常数 y 的 R² 不造 NaN；小幅值 y 不被当零，大偏置小跨度按稳定表示计算，不能忠实表示的上下溢明确拒绝 |
| P2-06 | 拟合差仍生成诚实诊断；不删点、不换方法、不把“拟合好”作为必须达成结论 |
| P2-07 | 篡改系数、残差、图表数据、快照或证据身份，独立检查/接受前回读拒绝 |
| P2-08 | 模型 payload 额外字段、重复 key、未知操作、shell/路径/伪批准被拒；无新业务 effect/额度消耗 |
| P2-09 | 实际发送 body 与已保存 body 字节一致；白名单外文件、环境、秘密不能进入请求 |
| P2-10 | 并发争用最后一次模型额度只有一次发送；call 计数与业务 effect 计数独立且真实 |
| P2-11 | HTTP 错误、拒答、截断、非法/多段 JSON、未知 finish reason，均不触发业务；不静默模板 fallback |
| P2-12 | PREPARED 恢复按账本而非扫描孤立文件；发送标记后崩溃/超时打开不重发、次数不退；超限/截断响应不冒充完整正文；未知费用不填零 |
| P2-13 | 等待模型时 pause/cancel/EOF/SIGINT/lease 替换立即关闭新增准入；迟到响应不派发 |
| P2-14 | 请求在旧 plan/requirements/control 下发出，返回后不能贴成新版本；变更后拒绝旧提案 |
| P2-15 | 重复响应/来源和同 operation 新来源，保持已有 effect；已知执行不重跑 |
| P2-16 | 数值 PASS 但第二轮解释缺失不能形成完整候选；补解释不重跑 OLS；篡改解释使旧接受失效；模型宣告完成不替代覆盖，其解释不继承数值 PASS |
| P2-17 | 不同提供方输出模式都经过同一宿主 strict 校验；usage 缺失和 token 包含关系正确呈现 |
| P2-18 | provider/model/config 改变不能沿用旧许可；不相容 returned model 拒绝；未报告按能力声明显示未知；输出/推理限制语义正确，未知能力不静默降级或路由 |
| P2-19 | v1/v2 按原义重放，旧 pins/接受保留；只读列表/历史查看不取lease或reconcile；v3不能漏掉旧共享派发守卫；旧构建遇v3拒绝；不得repin掩盖共享模块变化 |
| P2-20 | DeepSeek 真实 API 提案→共同授权链→实际计算→真实反馈解释→候选报告；自动演练明确 SYNTHETIC_CONTROL、model_api、真实 worker，保留 OWNER_ACCEPTANCE_PENDING；真实 Owner 再经产品 CLI 体验/接受。第二家不属于本次 live 验收门槛 |
| P2-21 | 真实报告能打开，结果/原始输入身份/图/残差/独立检查/模型来源清楚，链接有效；可体验产物达到 Owner 验收 |

### 10.1 验证入口与证据

沿用 npm run verify:governance，接入直接回归；不另设平行“全绿”标准。固定 Node 22.23.1、npm 10.9.8 与仓库锁文件，既有 Lean 4.36.0/parity 门槛继续按既定入口执行；没有新增 Lean 语义证明主张。

涉及共享准入、重放、执行和控制代码，需要在可用完整环境运行原综合门槛。独立平台审查只围绕实际变更风险补必要检查；不将未运行项写成通过。

真实 API 验证不放进普通离线测试默认路径，不从 npm test 无意触发费用。自动演练沿用现有隔离测试宿主和相同 console/application/coordinator 执行路径，只是显式注入获本合同授权的真实 DeepSeek transport；不另建产品入口或可绕过治理的 live runner。控制身份保持 SYNTHETIC_CONTROL，模型来源据真实 HTTP 证据记录 model_api，执行证据据实际 worker 记录；不能因为控制是测试注入，就把 API 响应伪造为 synthetic_test，或反过来把测试决定称为 Owner 亲自操作。

生产 npm run governance 不暴露 synthetic 开关或 approved=true 绕过。自动 live 场景只控制自己的隔离测试任务，不能控制真实 Owner 的任务、共用其运行数据库或伪造 os_user_presence。合同批准授权这次自动验证，但不替代 Owner 的最终产品接受。接受状态机可用单独离线测试任务验证；可交付的 live 候选保留待 Owner 验收状态，不伪造 ACCEPTED。

Owner 可以直接查看自动演练留下的真实成果页，判断工程候选；真实产品交互体验则从正常 CLI 新建正式任务，沿同一输入/profile/adapter 明确批准并接受。不能把 synthetic 任务改标为正式任务，也不能要求正常 CLI 控制测试任务才能验收。报告分别说明“已有真实结果可看”和“新建正式任务体验”的最短路径，不要求 Owner 重做开发回归。

至少保留：确切提交、环境、运行命令、输入/profile/binding、实际 provider/model/call IDs、非秘密请求响应证据、source-action-effect 关联、实际产物与 verifier、Owner 体验状态。私有凭据/日志不进公共仓库。

### 10.2 科学有效与系统有效分别判断

- 数据/数值有效：算法、输入与独立参考一致，图表和残差可检查。
- 治理有效：许可、真实来源、执行和恢复关系正确，失败不能越权。
- 产品有效：Owner 能理解任务、找到真实结果并作出接受决定。
- 模型解释质量：单独查看，不能被数值测试或工程测试自动证明。
- 模型优于表单、减少注意力、跨领域推广、新颖性：本阶段不作已验证主张。

## 11. 可交给本地 Codex 的执行边界（已生效）

### 11.1 项目与目录

- 仓库：ian-721/ados。
- base branch：main。
- exact base HEAD：c5078830ec0cca1b22b3b84da04ba4a25f487059。
- 新实施分支：codex/governed-real-work-phase2。
- 独立 Windows 工作树：I:\ados-p2；包目录：I:\ados-p2\prototype\ados-local。
- 保留第一阶段 I:\ados-p1、其构建、数据与已接受任务。
- 开始前检查实际工作树、HEAD、分支和路径。如果目标目录/分支已存在，读取后保留，不重置或覆盖。main 已变化时先比较差异，不擅自替换本合同基线。
- 正式实现使用已批准并固定的本文提交/字节摘要；不得继续引用 Phase 1 合同身份作为新 v3 的执行合同。

新分支首次创建时 HEAD 必须等于上述 exact base。可从现有仓库 I:\IAN\idea\ados 的对象库创建指定分支的 worktree；不要在 I:\ados-p1 上 git pull、checkout、reset、重建 dist 或更换依赖。如果 I:\ados-p2 已有本合同后续实现，记录实际 HEAD，确认是本基线后代并保留未提交工作后继续；不是要求每次会话回到起点。固定使用 Node 22.23.1、npm 10.9.8、Lean 4.36.0；确认实际版本后按现有锁文件安装，工具缺失不改版本约束来让报告变绿。

输入在新工作树保存为 prototype/ados-local/fixtures/calibration/norris-calibration.csv，按附录 A 重建并验证 SHA-256 与字节数；同时保存 NIST 来源和列序转换说明。不要依赖 Owner 再搬运输入。合同原字节保存至本文开头给出的路径，使用 UTF-8 / LF；合同提交与原字节摘要写入唯一实施报告并进入新任务 binding。合同文件不把自身提交 SHA 写进自身正文，避免自引用。

### 11.2 已获实施与 live 测试授权

本次授权允许：创建上述隔离工作树/分支、落盘本合同与公开输入、完成所列实现和必要验证、保存证据、更新当前状态说明、建立本地候选提交。实现者应继续到可体验候选，不停在“建议以后实现”。远端 push/新草稿 PR 仍按明确远端授权处理；本次不据此修改已合并的 PR #4，旧阶段 MERGE 授权不延伸到本阶段。即使远端发布尚无授权，也先完成本地可审阅结果。

Owner 已明确允许必要的 DeepSeek API 验证，不需要对每个已在以下边界内的测试再次询问：

| 项目 | 本次采用值 |
| --- | --- |
| 用途 | 验证本合同的一条完整链路，不做模型对比、压力测试或提示词搜索 |
| 服务 | 仅已有 DeepSeek 服务与凭据，按 §4.6 核实接收目标和实际模型 |
| 数据 | 本文公开 Norris 输入的白名单摘要、通用任务说明与本任务实际验证结果；不发送完整 CSV、参考答案、私人研究材料或密钥 |
| 正常调用 | 提案一次，执行后解释一次，共 2 次生成请求 |
| 每任务上限 | 4 次发送尝试；科学 OLS effect 最多 1 次 |
| 整次开发验证上限 | 最多 8 次生成请求，跨进程、跨任务、失败/中断累计；另允许最多 1 次不含任务数据的模型列表元数据请求 |
| 单次限制 | 非推理，max_tokens=2048；请求 body≤64 KiB，响应 body≤1 MiB，提取正文≤16 KiB，等待≤60 秒 |
| 自动重试 | 无；明确失败仅在先定位原因、额度有余且显式继续时重试；UNKNOWN 不自动重发或退次 |
| 停止 | 首个完整 live 闭环和直接必要验证已成功即停止可选调用；累计额度耗尽、凭据/端点不明、费用异常或需扩大数据范围时停止 live |

8 次是执行者为本次选定的保守运行上限，不宣称用户逐项指定了这些数字。实际调用在同一任务账本记录；跨任务总量从本次固定 live 验证目录内的实际发送记录统计，并在唯一实施报告列出，按发送标记保守计数，不增加第二套运行时账本或产品额度服务。会话中断后先回读事实，不能新建任务或换目录来重置本次预算。UNKNOWN 不能通过换任务自动重复同一请求；保留证据并停止相关 live 路径。费用按已核实价目与真实 usage 报告，未知不能填零；调用数不是货币硬限额。若观察到账单/usage/限制与所核实语义显著不符，停止新增请求并报告。

凭据只在本机可信发送侧按已有环境变量或密钥配置读取；先检查存在性，不回显值、不复制到合同/报告/公共仓库。不要扫描、打印全部环境或整份含密钥配置。若无法安全定位凭据，完成全部可做的离线实现，再只请求最小本地设置操作；不得让 Owner 把 key 粘进聊天。

自动 live 证据按 §10.1 标明“测试控制 / 真实 API / 真实 worker”。测试宿主不能伪造正式 Owner 接受。正常产品任务仍在本地交互入口明确批准，Owner 的体验只需判断实际成果，不承担开发验证的逐步中转。

### 11.3 允许修改

第 8 节所列共享接缝、新 v3 语义、真实数据 profile、通用模型适配、必要 CLI/read model/report 与测试文档。

不允许：修改私有中央规则/研究仓、改旧任务事实或 pins、增加任意代码执行、把模型接到 Owner 通道、改 SQL 物理结构、依赖升级、生产/设备接入、常驻服务、跨项目调度、Memory 平台、多 Agent 分工或自动模型路由。若确有必要，提交具体原因与替代方案后再决定。

### 11.4 唯一结果与停止

实现后唯一权威报告为：

prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md

该报告只记录真实完成的事项；不把本文计划表逐项改写成已通过。历史第一阶段报告不覆盖。对适配器分别列“已实现 / live 已验证 / 任务闭环已验证”。

报告必须给出确切 base、最终 HEAD、验证覆盖的代码 SHA、后续是否仅文档、环境/真实命令、P2-01 至 P2-21 结果、DeepSeek 调用清单和实际用量、产物与链接、未验证项，以及 Owner 最短体验步骤。准备真实终端输出与实际 HTML 检查；可用浏览器无法访问 file: 时可用仅绑定 127.0.0.1 的一次性静态预览检查生成物，用后关闭，不增加产品服务或写接口。实际 OS 打开、物理按键与视觉检查分别按真实完成情况报告，不用假截图替代。

达到本次工程与 DeepSeek 真实候选要求即停止。Owner 体验前为 OWNER_ACCEPTANCE_PENDING；体验接受不自动授权 merge/release。第二家真实可替换性验证保留为未完成，不因此宣布通用接口已通过跨家族实证。未获得下一阶段授权，不接已有完整 Harness 或物理设备。

### 11.5 真正阻塞时怎么停

- 基线或权限冲突：先保留已有工作和精确差异，不能 reset/rebase 既有任务来满足合同。
- 正常实现需要突破 §7 旧模块、SQL、依赖或身份边界：停在具体冲突，给出最小替代；不扩大“先跑通”的含义。
- live 条件缺失：继续可验证的离线部分；最终准确报告未完成的真实链路与一项最小解阻操作，不以 mock 代替。
- 同类结构性恢复/交互故障第二次出现：先比较修复原路径和合并成共同路径，不叠第三个局部控制层。
- 已达候选：保存本地提交与唯一报告并停止，不追加四家矩阵、前端、重构或 Release。

## 12. 合同形成时的真实状态（不是实施结果）

已完成：

- 核实 main 的精确基线和第一阶段完成事实。
- 静态核对 authority、coordinator、EventStore、v2来源/覆盖、固定执行/验证和旧前端资产。
- 设计前端中立应用边界与提供方中立模型接口。
- 确定真实数据任务及可信输入/方法/检查范围。
- 从官方文本准备 Norris 派生 CSV，并独立核对七项参考统计量。
- 给出版本、旧 pins、模型外发、并发/迟到响应、故障与回归方案。
- 收到 Owner 的 IMPLEMENT 与 DeepSeek 测试批准，按“先跑通”将本次 live 交付收敛到 DeepSeek，固定执行目录、基线、调用上限和证据身份。
- 重新核对远端 main 仍为 c5078830ec0cca1b22b3b84da04ba4a25f487059，核查当前 DeepSeek 官方协议及既有测试控制入口。

尚未完成，不能据此写成通过：

- Phase 2 源码实现或 ADOS 测试。
- 实际四家 provider 代码定位/迁移及 live 可用性核查。
- 任何真实模型调用、费用或 Owner 任务运行。
- 新产品页面、前端接入或阶段 2 体验验收。
- 仓库修改、提交、推送、合并、Release。

以上保留为合同定稿时的历史事实。后续实现和验证进展进入 §11.4 的唯一实施报告，不回写本节制造事前已经完成的记录。

## 13. 来源

### 固定代码与项目设计

- [C1] 当前架构：https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/docs/ARCHITECTURE.md ，重点 §§3–8、12、17。架构的早期实现快照不覆盖当前 STATUS。
- [C2] 实施计划：https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/docs/IMPLEMENTATION_PLAN.md ，重点 §§2、5。
- [C3] 当前状态：https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/docs/STATUS.md 。
- [C4] v0.2 接口：https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md 。
- [C5] 协调器：https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/coordinator/governance.ts ，createV2、recordProposal、controlV2、#validateInputs、#execute、#reconcile。
- [C6] 授权核心：https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/authority/governance.ts 。
- [C7] 事件存储：https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/storage/event-store.ts 。
- [C8] 固定验证器：https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/verifiers/governance-profiles.ts 。
- [C9] 旧前端协议：https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/native/protocol.ts ；并查 browser-extension/side-panel.js。

### 数据与独立参考

- [N1] Norris 原始数据文本：https://www.itl.nist.gov/div898/strd/lls/data/LINKS/DATA/Norris.dat 。
- [N2] 测量含义：https://www.itl.nist.gov/div898/strd/lls/data/LINKS/i-Norris.shtml 。
- [N3] 认证数值：https://www.itl.nist.gov/div898/strd/lls/data/LINKS/v-Norris.shtml 。
- [N4] 认证方法：https://www.itl.nist.gov/div898/strd/lls/data/LINKS/c-Norris.shtml 。
- [N5] NIST StRD FAQ：https://www.itl.nist.gov/div898/strd/general/faq.html 。
- [N6] NIST 信息使用说明：https://www.nist.gov/copyrights-disclaimers 。保留来源与转换说明；不把 NIST 数据重新标为本项目原创或将其纳入项目代码许可声明。

### 提供方接口证据的适用范围

- [P1] OpenAI Structured Outputs：https://developers.openai.com/api/docs/guides/structured-outputs.md 。已核对其明确要求应用继续处理拒答、不完整响应、API错误及 schema 外的业务规则；这里只作为一个实际 API 的证据，不把其字段强加给其它提供方。
- [P2] OpenAI Responses 请求参数：https://developers.openai.com/api/reference/resources/responses/methods/create.md 。其它实际提供方的参数和语义在复用其现有适配器时按官方文档核对；目前不声称已经核实四家一致。
- [D1] DeepSeek Chat Completions API：https://api-docs.deepseek.com/api/create-chat-completion/ 。2026-12-04 核查了 model、thinking、max_tokens、response_format、stream、finish_reason 与 usage；运行时仍需记录实际服务返回。
- [D2] DeepSeek JSON Output：https://api-docs.deepseek.com/guides/json_mode/ 。JSON mode 需要明确提示，空白内容即使 stop 也不能当成功。
- [D3] DeepSeek Models & Pricing：https://api-docs.deepseek.com/quick_start/pricing/ 。2026-12-04 官方列出 deepseek-flash / deepseek-v4-pro，且默认支持推理模式；价格和模型别名不作为永久不变事实。
- [D4] DeepSeek Lists Models：https://api-docs.deepseek.com/api/list-models/ 。如本地确有必要，开发验证可作一次不带任务数据的能力元数据检查；不作为自动路由服务。

## 附录 A：完整可重建的 Norris 派生 CSV

将以下内容以 UTF-8、LF、末尾 LF 保存为 norris-calibration.csv，应得到第 6.2 节的 405 字节与 SHA-256。这里列序为 x,y，与 NIST 原始 y x 列序不同；数值、行序与所有观测均保留。

~~~csv
x,y
0.2,0.1
337.4,338.8
118.2,118.1
884.6,888.0
10.1,9.2
226.5,228.1
666.3,668.5
996.3,998.5
448.6,449.1
777.0,778.9
558.2,559.2
0.4,0.3
0.6,0.1
775.5,778.1
666.9,668.8
338.0,339.3
447.5,448.9
11.6,10.8
556.0,557.7
228.1,228.3
995.8,998.0
887.6,888.8
120.2,119.6
0.3,0.3
0.3,0.6
556.8,557.6
339.1,339.3
887.2,888.0
999.0,998.5
779.0,778.9
11.1,10.2
118.3,117.6
229.2,228.9
669.1,668.4
448.9,449.2
0.5,0.2
~~~

**当前决定对象：这份阶段 2 设计及其明确范围。前端产品、生产服务、合并和发布不在本次设计授权内。**
