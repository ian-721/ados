# ADOS 阶段 3：Codex 接入设计与执行合同

[English](GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.en.md)

**2026 年 12 月 8 日 · 合同 0.1 · 已批准 PLAN 与本地 IMPLEMENT／离线验证**

合同 ID：ADOS-GOVERNED-HARNESS-PHASE3。

Owner 已于 2026 年 12 月 8 日批准按本文开展本地实现与离线验证。首个真实 Codex 体验由 Owner 在候选就绪后启动；本次不授权实施者自行发起该 live 体验。中英文文件表达同一份合同；如果出现会影响执行的差异，先解决差异，再开展相关工作。

## 1. 决策简报

**目标。** 在已有 Codex 对话中提出真实校准操作，由 ADOS 授权并执行，再把经过验证的结果送回原对话。Owner 通过现有 ADOS 控制台暂停工作、查看实际产物并接受指定候选。

**推荐方案。** 在现有 Owner 控制台进程内增加一个临时、限定到当前任务的 MCP 接口。Codex 通过 127.0.0.1 上的 Streamable HTTP 连接。现有 Coordinator 继续独占账本写入和 worker 管理。使用 SDK 的无状态 handler，不引入持久 MCP session、独立桥进程、自定义 IPC 或后台常驻服务。

**改动范围。** 增加有限的 Agent 应用接口、明确的外部 Harness v0.4 记录、一个 MCP adapter，以及对应的控制台和成果页分支。复用校准输入/profile、authority、EventStore 物理表、效果生命周期、worker 和独立 verifier。

**新增维护责任。** 一个有大小和并发限制的本机接口、限定到任务的 bearer 凭据、临时 Codex 配置；固定两个运行依赖和一个测试客户端。接口只在 Owner 为该任务打开外部访问期间存在。

**可信替代。** CLI/文件交接更简单，但结果搬运和监督仍依赖用户。stdio MCP 可以保留原生界面，却需要另一个进程和通向 Owner 进程的自定义 IPC。app-server dynamic tools 适合更深的嵌入，但增加实验性回调和对话客户端职责。本次只实现推荐的 HTTP 路径。

**首例范围。** 一份公开 Norris CSV、一个既有 OLS 操作、一个真实 worker、一段 Codex CLI 对话。Codex 管理自己的对话和模型请求；ADOS 管理交给它的校准、证据和接受。浏览器扩展、私有数据隔离、其他宿主与跨项目调度另行安排。

**回退与停止。** 关闭新增准入、停止接口、作废凭据，保留账本和产物。旧工作区及 stored pins 不变。实际 Codex 不支持已核验接缝、必要控制将绕过 Owner/lease，或实现需要实质改变架构时停止。

**验收。** 一次真实 Codex 工具请求对应一个准入 effect、一次 worker、现有 verifier PASS，以及 Codex 中可见的实际返回结果。重试认回原效果。Owner 能操作控制并查看候选。自动控制继续标记 synthetic；真实接受只通过 Owner 通道记录。

现已获准开展第 12–14 节规定的本地实现和离线验证。真实 Codex 体验按第 14 节交给 Owner 启动。Push、建 PR、合并和发布不在此次授权内。

## 2. 已核验的起点

| 项目 | 准确起点 |
| --- | --- |
| 产品仓库 | https://github.com/ian-721/ados |
| 本次检查的 main／实施 base | eabc24ee71a889b0d86187cf83dfc439ca737f95 |
| 阶段 2 合并 | PR #6，https://github.com/ian-721/ados/pull/6 |
| 阶段 2 已审源码 | 2291b6f438408d9151ea6a4d6165b6e57cdf3e14 |
| 保留的既有工作区 | I:\ados-p1 与 I:\ados-p2，包括各自构建和证据 |
| 实施分支 | codex/governed-harness-phase3 |
| 拟建工作树 | I:\ados-p3；本地开始前检查是否已被占用 |
| 工具链 | 现有 Node 22.23.1、npm 10.9.8；完整验证需要 Lean 4.36.0 |
| 正常产品入口 | 在 prototype\ados-local 运行 npm.cmd run governance |
| 合同入库位置 | prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.md 及英文对应文件 |
| 唯一实施报告 | prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md |

阶段 2 的工程审查和合并已经完成。Windows 350 项主测试、独立审查和原 DeepSeek 证据继续对应各自的原始提交。阶段 2 的真实 Owner 体验尚未完成；这不重开已通过的审查，也不阻塞本轮设计。

已批准架构把已有 Harness 的规划/checkpoint 留给宿主，把受委托工作的授权、效果和验收交给 ADOS。在所检查的 base 中，架构的部分“当前状态”和实施代码地图仍停在阶段 2 之前；随本合同采用的中英文更新已修正这些部分。

### 本轮实际核查的来源

- 上述 base 的 ADOS 架构、实施计划、状态、阶段 2 合同/报告，以及第 10 节列出的源码。
- 云端 Codex CLI 0.172.0-alpha.2 的帮助和生成的 app-server schema；这不是用户 Windows 的版本。
- 官方 Codex 固定源码 47a3465a581e8d3f1c86628a6ba6d478d2a92e29，以及现行官方 MCP/app-server 文档。
- 官方 TypeScript MCP SDK v2.4.0，固定源码 951fe5603a7ec0b2dcb6a0b95d92cd86f93ad9e5，包括包清单、server 和 Node adapter 源码。

本轮没有安装 SDK、运行新接入、调用模型、修改用户配置，也没有重跑已经通过的测试。用户 Windows 的客户端版本、账户/提供方和实际协商协议，仍需在本地实施时记录。

## 3. 用户实际怎样使用

正常入口仍是现有 governance 控制台。增加一项清楚的入口，建议为“7：通过 Codex 使用校准任务”；实现可根据现有菜单排布，保留已有选项。

1. Owner 选择公开 Norris 校准任务，核对输入、既有 OLS 方法、五种科学产物、一次效果额度和 60 分钟许可。卡片同时说明 Codex 能读取的任务摘要和已验证事实。
2. Owner 明确批准任务并打开 Codex 连接。这一步授予有限操作并开放临时 Agent 接口；它不生成提案，也不启动 worker。
3. ADOS 准备独立连接工作目录，显示一条原生命令：codex -C 加该目录的绝对路径。自动生成的项目配置包含本机地址和任务凭据，用户不用在两端搬运 ID、digest 或凭据。
4. 用户在原生 Codex 对话中提出请求，例如：“使用连接的 ADOS 任务完成校准，读取验证结果，解释拟合情况和限制。”
5. Codex 读取任务、提交已登记的 operation 引用、读取结果。ADOS 把引用展开为精确 action，检查当前许可，启动既有 worker。Codex 通过同一工具接口收到已验证事实和产物引用。
6. Owner 原来的控制台保持可用。Owner 打开真实成果页，接受或拒绝当前候选。Codex 的自然语言回答仍属于它自己的对话。

连接工作目录放在阶段 3 新 runtime root 下，按 task/activation 分开，只包含临时连接配置和简短的公开任务说明。输入快照和科学产物仍在 ADOS 的受管目录中。任务不要求模型另算一份结果或修改 ADOS。

首个实际验收目标是 Codex CLI。官方文档支持 desktop 或 IDE，并不代表用户安装的这些版本已经体验验证。以后前端可以复用应用接口，并在另行批准的设计中提供相应可信 Owner 通道。

## 4. 一个协调器，各自保留原来的职责

~~~mermaid
flowchart TD
  Owner["Owner 控制台"] -->|"决定"| App["既有应用接口与 Coordinator"]
  Codex["原生 Codex 对话"] -->|"三个 MCP 工具"| MCP["临时本机 MCP"]
  MCP -->|"Agent 请求"| App
  App -->|"授权与记录"| Store["Authority 与 EventStore"]
  App -->|"受控派发"| Work["既有 worker 与 verifier"]
  Work -->|"事实与产物"| App
  App -->|"验证结果"| MCP
  App -->|"候选与控制"| Owner
~~~

图中是逻辑职责。Owner 控制台、MCP handler、应用接口和 Coordinator 在同一进程；worker 保持现有受控子进程方式。

| 状态 | 归属 |
| --- | --- |
| 对话、规划、模型选择、重试、压缩、checkpoint | Codex |
| 输入、操作和交付要求的绑定 | ADOS compiler 与 profile |
| grant、控制、额度、来源/action/effect 关联 | 既有 ADOS Coordinator 与 EventStore |
| worker 进程句柄及恢复观察 | 既有 Coordinator |
| 数值和产物检查 | 既有 calibration verifier |
| 候选和接受 | ADOS；决定来自真实 Owner 控制台 |
| HTTP 连接与临时凭据 | 当前 Owner 进程；不保存另一套持久任务状态 |

MCP handler 只获得 Agent 应用接口，不能直接访问 EventStore、构造 TrustedOwnerContext、运行任意命令、启动 worker 或调用 Owner 方法。协议工厂、initialize 和 tools/list 均不产生业务效果。

Codex 原生工具继续受 Codex 自己的策略控制。本接入建立的是 ADOS 接受和交付受委托操作的真实路径；它不接管 Codex 全部 shell 命令或提供方请求。首例使用公开数据，沿用既有受信宿主/同 OS 用户边界。

## 5. 新增来源语义，保留执行核心

### 为什么需要 v0.4

现有 v0.3 是 ADOS 自己管理的两轮模型流程。它要求 source 对应真实成功的 ModelCallV3，candidate 包含第二轮 observation 回答及 explanation/model-history digest；start 会推进这条提供方循环。这些是实际合同规则。

外部 Codex 工具请求是另一种观察事实。因此定义 governance-delegation/v0.4 和 governance.v4.* 事件，表达这类来源及候选，保留 v1、v2、v3 的版本分发和语义。科学 profile 继续使用 local-calibration/v0.3，worker 请求继续使用 calibration-worker-request/v0.3。

### 最小记录

复用现有 OperationV2、DeliveryRequirement、ProposalLinkV2、RequirementCoverageV2、GovernanceAction、GovernanceEffect、lease 和共享效果函数。新增类型只描述发生变化的对象外层：

- GovernanceSeedV4：既有任务/profile/input/requirements/plan 字段、固定 operation、一次效果上限、外部访问策略；没有 ADOS model_policy。
- ExternalSourceV4：source ID、task、可信宿主确定的 ADOS subject、adapter/activation 身份、实际收到的原生 metadata、规范化工具参数及 digest、原始接收时间、当时展示的上下文。
- GovernanceRecordV4：既有授权、效果、控制和投影字段，加外部来源与 proposal links；不伪造 ModelCallV3。
- GovernanceCandidateV4：科学产物覆盖、原 source/action/effect 关联、artifacts、implementation pins、确定性结果回执；没有 explanation_call_id 和 model_history_digest。

真实原生来源标记 external_harness；离线协议 fixture 只能通过已有注入式 test host 使用 synthetic_test，网络参数不能选择该标签。来源和控制身份分别记录：synthetic-control 测试可以观测真实 Codex 请求，但这不是人类批准或接受。

外部访问策略绑定 adapter 版本、工具 schema、披露投影和选定 operation。临时端口和 secret 不进入科学输入身份。每次打开连接由 ADOS 分配 activation ID，source 保存它；secret 不写账本。

### 来源与重复请求

在 SDK 完成 envelope/schema 校验后、ADOS 业务校验或规范化前，保留完整解码参数，保存 canonical JSON 及 digest，不删字段。被 SDK schema 拒绝的调用不创建 ADOS source/effect。canonical JSON 表示解码后的参数对象，不称为原始 HTTP 字节。收到的 metadata 单独保存；实际有 Codex call/thread/session ID 时记录，没有则为 null。提供方原始请求、模型身份和 usage 未观测到时保持未知。

权限来自已配置且限定到任务的接口；客户端 metadata 用来关联实际 Codex 运行，不证明人类身份，也不防同一 OS 用户程序冒充客户端。

两个防重判断承担不同职责：

1. 实际收到的稳定 native invocation identity，在 ADOS activation 和已提供的 native session 范围内可认回 source。相同身份、相同 canonical payload 复用原 source；同身份换 payload 则拒绝冲突。
2. 固定 operation_ref 决定既有逻辑效果身份。换 native ID、HTTP request ID 或 source，只要仍是同一 operation，就认回原 effect，不能再预约或执行一次。

HTTP/JSON-RPC request ID 只是响应关联字段。没有稳定 native identity 时，由 ADOS 分配 source ID，保留这个来源限制，依靠 operation-level identity 保证效果不重复。不得让模型自己填写一个“可信 call ID”。

### 上下文与恢复

新提案携带当时展示的控制 revision 和语义 context digest。语义摘要包含输入、operation、requirements、plan、profile 和 adapter/schema binding。新 source 用于执行前检查两者，准入事务再次检查当前授权。

已保存 source 不可修改。暂停或重开后的显式 Owner 恢复，可以使用绑定当前卡片及指定 stored source/intent 的新决定，重新评估原 source。恢复要求保存的语义 context digest 保持相同；新决定提供当前控制资格，同时仍检查当前许可、时间、额度、lease 和 UNKNOWN。原 revision、时间和 payload 不变，恢复决定单独记录。语义 digest 变化后必须取得新提案。网络重试和只读重开不能代替恢复决定。

接收新 source 前，先检查同一 operation、相同语义 context 是否已有未关联 effect 的 source。如有，返回 recovery_required 和原 source 引用；换 native/protocol ID 或 activation 也不能绕过。只有显式 Owner 继续才能准入该 stored source。这可由已有 sources 和 proposal links 推导，无需新队列。当前活跃 intake 刚写入的 source 可完成自己的首次准入；后来的请求不能自动接管这一步。

## 6. 应用接口与 MCP 工具

以下是拟议接口，不是当前已经导出的符号。实现应通过现有 GovernedTaskApplication 与 Coordinator。

~~~ts
interface AgentTaskPort {
  readTask(): Promise<AgentTaskView>;
  submitProposal(
    identity: ExternalIngressContext,
    args: ExternalProposalArguments,
    signal: AbortSignal
  ): Promise<ExternalSubmission>;
  readResult(): Promise<AgentResultView>;
}

interface ExternalProposalArguments {
  operation_ref: string;
  expected_revision: number;
  context_digest: string;
  reason?: string;
}

interface ExternalIngressContext {
  activation_id: string;       // 当前 ADOS 宿主签发
  adapter_ref: string;         // 来自可信宿主配置
  native_call_id: string | null;
  native_thread_id: string | null;
  native_session_id: string | null;
  protocol_request_id: string | number | null;
}
~~~

所有输入使用严格 schema，拒绝额外字段。reason 可选，最多 1,024 字符，仅作说明，不解释成指令。模型不能选择 task path、可执行程序、method、effect ID、actor、grant、有效期或输出目录。

| MCP 工具 | 参数 | 返回与效果 |
| --- | --- | --- |
| ados_get_task | 空对象 | 经过筛选的目标、获准公开输入摘要、operation_ref、交付要求、控制 revision、context digest、当前状态及下一步；不执行。 |
| ados_submit_proposal | ExternalProposalArguments | 已持久化 source/effect 引用及当前准入状态；只有该工具可能进入那一次受控 worker。 |
| ados_read_result | 空对象 | 该接口所绑定任务的状态或有大小限制的验证结果；不新增准入。 |

任务准备和 Owner 决定不作为 MCP 工具。不增加通用资源/文件读取、shell、sampling、elicitation、提示词注入入口、OAuth 服务或批准回调。

结果至少区分 awaiting_owner、rejected、admitted、running、succeeded、failed、unknown、recovery_required。返回稳定原因码，以及已经存在的 source/effect 引用；不能全部压成一个 success 布尔值。

### 快速确认需要真实修改 Coordinator

目前 submitProposal 会等待 worker 结束。只在外面包一层 HTTP，工具调用仍会持续等待。

v4 入口必须先持久化 source 与 admission，再把后续推进注册进同一 Coordinator 已有的 driver/submission 跟踪，尽快返回持久状态。复用派发函数、最后启动检查和 worker 所有权。不能在 HTTP 回调里放一个无人跟踪的 promise，也不新建持久队列。

准入和注册进 Coordinator 跟踪生命周期构成接管边界。准入前已知 HTTP abort 时，不再新增准入；完成接管后，HTTP abort 只影响响应传递，推进和观察继续由 Coordinator 负责。Owner 控制、到期和 fencing 仍在最后启动检查中生效。进程若在接管窗口崩溃，stored intent 需显式恢复。原宿主持有既有 worker，直到正常关闭路径完成。v2/v3 的 submit 行为不变。

### 返回的结果

通过独立验证后返回：

- 输入 digest、operation/effect 引用和 verifier 身份；
- 从已检查科学输出读取的 n、intercept、slope、SSE、residual_standard_deviation、R2、R2_status；
- 既有 warnings、五种 artifact 的类型/引用/digest；
- 确定性 result digest、当前 candidate/acceptance 状态，以及通过 Owner 界面查看的提示。

工具不返回原始 CSV、任意路径、凭据或整本账本。artifact_ref 限定到当前任务；实际本地文件链接在 Owner 成果页中提供。这限定 ADOS 接口提供的内容，不声称限制 Codex 通过其他原生工具读取的全部内容。

## 7. 候选与结果的含义

v4 候选包含既有五份科学产物：

1. analysis.json；
2. residuals.csv；
3. fit.svg；
4. residuals.svg；
5. report.html。

继续使用原 profile 中的名称、内容要求和 verifier。

从 source-linked verified effect 生成纯函数、确定性的结果投影。回执绑定原始准入 source、精确 action/effect、输入、observation/verifier、有大小限制的科学事实及 artifact digests。把该回执绑定到既有候选形成事件中；不再增加结果生命周期或传输账本。digest 不包含当前墙钟时间、后续 HTTP request ID。响应外层可以另带当前 candidate digest，避免循环哈希。

回执表示已检查结果可以返回。HTTP 写入成功不能证明 Codex 已经消费它；真实 Codex transcript 用来证明该次体验中实际收到并使用了结果。

Codex 可以在对话中解释这些事实。解释不作为 v4 必交科学产物，也不继承 verifier PASS。因此回答中断或缺失不应重跑科学计算，也不让已经验证的产物消失。既有 v3 仍要求第二轮模型解释。

接受前仍回读实际输入、binding、artifacts 和当前 candidate。过时或被篡改的结果拒绝接受。只读访问、Codex 宣布完成、MCP 返回和关闭页面均不是接受。

## 8. 接口、配置与生命周期

只开一个 /mcp，绑定 127.0.0.1 和 OS 分配的临时端口。使用官方 stateless handler；不签发 MCP session ID，不维护 session map、SSE 重放存储或靠心跳跟踪对话。

对 legacy client，SDK 可能使用单次请求的 SSE 响应格式。这只是单个交换的传输格式，不是持久订阅或持久 session。协商协议支持时优先 JSON mode；不为去掉 SDK 这一细节而手写另一套 JSON-RPC transport。

### 访问规则

- 每个 activation 新生成一个随机 256-bit bearer 凭据，每次请求（包括 discovery）必须携带它；该凭据只授权当前任务的三个工具。
- 校验实际 loopback Host/port。该原生客户端入口拒绝带 Origin 的请求，不开放宽松 CORS。
- 请求和结构化返回上限均为 64 KiB。输入边读边限流量，不只信任 Content-Length。结果有界，不通过该接口下载原始 artifact。
- 最多八个活跃 HTTP 请求，同时只处理一个修改性提案准入。它们是本地传输限制，不构成工作队列；繁忙时明确拒绝，不排队。
- 对空闲、超大和破损请求设置有界超时。工具确认和读取不等待 Owner 决定或整个 worker 完成。
- 凭据不进入控制台日志、报告、trace、截图或提交的配置；诊断记录先去掉 Authorization header。

### 临时原生配置

每个 activation 生成独立工作目录及其 .codex/config.toml，写入实际 URL、required=true、三个工具 allowlist、有界 tool timeout，以及http_headers 中包含临时能力凭据的 Authorization 项。Owner 在该目录启动原生 CLI。不修改全局 Codex 配置、不换账户/模型/提供方，也不假设已打开的 desktop 进程会继承新环境变量。

生成配置应填写实际端口与凭据，以下仅示意：

~~~toml
[mcp_servers.ados]
url = 'http://127.0.0.1:ACTUAL_PORT/mcp'
http_headers = { Authorization = 'Bearer EPHEMERAL_CAPABILITY' }
enabled_tools = ['ados_get_task', 'ados_submit_proposal', 'ados_read_result']
required = true
startup_timeout_sec = 10
tool_timeout_sec = 60
~~~

不要同时配置 Authorization header 和 bearer_token_env_var。SDK 派发前显式检查完整 Host/port，并按 Origin 是否存在来拒绝；SDK 的通用 hostname/origin helper 本身不能完整表达这两条精确规则。

用独占创建和平台支持的限制性文件权限。关闭时先作废能力凭据，再清理身份/内容仍与 ADOS 创建版本一致的配置；保留用户修改和科学证据。旧配置必须失败，不能连接到另一个任务。新任务或重新打开宿主时使用新凭据。

项目 trust 提示由 Codex 原生流程交给用户决定，不静默修改其信任配置。实施时记录实际启动和协商协议。该凭据是 ADOS Agent 能力，不是提供方 API key，也不是 Owner 身份。

### 控制与传输分开

| 事件 | 应有行为 |
| --- | --- |
| Owner 已批准，Codex 尚未启动 | 等待提案；没有 worker；不用因为连接稍晚再批准一次。 |
| HTTP 请求正常结束 | 任务按已有许可保持开放。 |
| 响应丢失或请求 abort | 停止等待，保留已提交 source/effect。准入前已知 abort 则不新增准入；准入并完成跟踪接管后，signal 只影响响应传递，driver/worker 继续由宿主观察。 |
| Codex 停止或空闲 | 不声称无状态 HTTP 能即时知道它退出；许可由真实 Owner 控制或有效期关闭。 |
| Owner 暂停 | 立即关闭新增准入；允许读取；当前 worker 可完成；晚到请求不能恢复任务。 |
| Owner 显式继续 | 重新检查当前任务及指定的 stored work，只恢复获准路径；不调用提供方或生成提案。 |
| Owner 取消 | 使用既有取消、终止请求和确认规则。 |
| Owner 接受/拒绝 | 使用绑定当前 candidate 的既有决定语义；接受关闭业务。 |
| Owner 关闭／EOF／SIGINT | 先关闭应用准入并作废外部凭据，再停止 listener 和活动 HTTP 交换，然后按原路径完成 worker 观察与 lease 清理；重复关闭无副作用。 |
| 宿主重启或任务重开 | 只观察；Owner 明确操作后才重新开放新接口；旧接口/凭据失败。 |

MCP cancellation、HTTP DELETE 或 Codex 自己的批准，不得转成 ADOS Owner CANCEL、APPROVE、ACCEPT。无状态接口可以按 SDK/规范拒绝不支持的 GET/DELETE。

## 9. 恢复责任

| 已持久化边界 | 恢复 |
| --- | --- |
| source 尚未提交 | 没有 effect；后续显式提案正常评估。 |
| source 已提交，尚无 admission | 保留 ID、时间和 payload；重试（含新 ID/activation）返回 recovery_required；Owner 显式继续后，在相同语义 digest 和当前授权下重评原 source。 |
| INTENT_RECORDED，未派发 | 重复请求认回一次预约；显式继续经当前守卫后可完成首次派发。 |
| 已记录派发，是否 spawn 不确定 | 保留 UNKNOWN/恢复观察；不自动再启动 worker。 |
| worker 完成，尚缺 observation | 检查原 worker 证据并独立验证。 |
| 已有验证结果，HTTP 回复丢失 | 返回同一确定性结果；不增加 effect 或额度。 |
| Owner 暂停、许可过期或 lease 被替换 | 当前授权/fence 阻止新增派发，包括较早 handler 启动的工作。 |
| 接受前 candidate/artifact 变化 | 回读拒绝过时候选，原事实保留。 |

保持 EXISTING 与“允许派发”的区别。工具重试、initialize、list、read、server 启动和 replay 都不构成显式继续。

## 10. 模块级实施范围

下列路径均相对于 prototype/ados-local。

| 模块 | 改动 |
| --- | --- |
| src/authority/governance.ts | 直接复用确定性准入和逻辑效果规则。 |
| src/profiles/calibration/*、src/verifiers/calibration.ts | 复用输入、operation、固定方法、五种产物和 verifier，不改变科学方法。 |
| src/compiler/calibration-task.ts 与有限 v4 compiler | 复用底层准备，构造不含 v3 provider policy/解释要求的外部 Harness seed；仅提取实际需要共享的准备代码。 |
| src/governance/v4-types.ts、v4-wire.ts、v4-reducer.ts、v4-coverage.ts | 严格的新版本对象；复用共享效果及 operation/requirement 类型，不复制模型请求状态机。 |
| src/governance/version-dispatcher.ts、src/storage/event-store.ts | 在原表/事务中显式分发 v4 事件、关联 source、准入、候选和 Owner 决定；预计无需 SQL migration。 |
| src/coordinator/governance.ts | 使校准选择显式支持已验证 v4；增加有跟踪的快速确认及 stored source/intent 继续；保持同一 worker 生命周期；v4 不进入 #runV3。 |
| src/application/governed-task.ts | 加有限 Agent port、v4 准备、分版本的 Owner preview/decision。 |
| src/application/owner-context.ts | 原样复用 TTY/WeakSet 检查，不经 HTTP 暴露能力。 |
| src/adapters/mcp/* | 三个工具 schema、无状态 SDK 绑定、有界本机 handler、临时连接配置；不含 SQLite、任意文件读取、自己的 worker 或调度器。 |
| 现有 governance console 与分版本 view/report | 增加正常 v4 入口、连接状态、真实产物链接及候选控制，准确显示未获取的 provider telemetry。 |
| package.json、package-lock.json | 仅增加下列获批 SDK 及其必需传递依赖。 |

新文件名可以遵循仓库惯例调整。职责和范围是合同要求，不开发多余 plugin registry 或通用 transport framework。

### 依赖

| 角色 | 固定直接依赖 |
| --- | --- |
| 运行时 MCP server | @modelcontextprotocol/server 2.4.0 |
| 运行时 Node HTTP adapter | @modelcontextprotocol/node 2.1.2 |
| 离线协议测试客户端 | @modelcontextprotocol/client 2.4.0，开发依赖 |

版本已按官方 v2.4.0 release/source 核查。server/client 要求 Node >=20。Node adapter 有声明的传递依赖，不能声称“没有新依赖”。使用 McpServer、fromJsonSchema、createMcpHandler、toNodeHandler 等公开导出。不增加直接 Zod schema 层、Express server、Inspector 或第二套测试框架。

## 11. 兼容与实现绑定

现有 v3 phase2Binding 会 hash 整个编译后 src 树；旧版本也绑定 package-lock 或共享模块。因此新增 adapter 会改变新构建身份，即使科学函数未变。

旧任务、原事件、接受记录、原始证据和 stored binding 保持原样，不 repin、迁移或改标签。保留 I:\ados-p1、I:\ados-p2 对应构建的可用性。新接入创建阶段 3 构建下的 v4 委托。

新构建可以通过既有只读路径查看支持的历史记录；旧任务若与当前构建不兼容，执行仍应明确失败。兼容 replay 不等于最新构建能执行所有旧任务。

v4 pins 包含获批合同身份/字节、schema/profile、可信应用与 adapter 的编译模块、lockfile、Node binary。沿用既有绑定方式，明确 v4 语义即可，不另建通用依赖分析系统。旧协议快照和旧绑定规则不变。

## 12. 本地实施指令

1. 读取仓库指令和本合同。写入前检查 worktrees、工作树状态、remote、exact HEAD 和 branch；可读取远端事实，不自动 rebase 或覆盖。
2. 原始 base 固定为 eabc24ee71a889b0d86187cf83dfc439ca737f95。交接 Git bundle 在该 base 上包含一份文档提交：获批的中英文合同及四份当前状态文档。bundle 包含该分支完整可达历史。核验后，从 bundle 在 I:\ados-p3 创建独立检出，使用 codex/governed-harness-phase3 和交接指令列明的 initial HEAD；不需要修改旧工作区。文档 HEAD 不替换原始 base。目录或分支如已存在，先检查并保留，不能为满足计划而删除。
3. 通过帮助/配置只读检查，记录真实 Windows Codex 版本、可执行文件、CLI 是否可用和 URL/header 配置支持。不暴露 provider 凭据、不升级 Codex、不换账户/提供方、不调用模型。接缝不可用时说明具体不兼容并停止。
4. 获批合同已经随交接文档提交入库。核对交接指令中的该提交与两份合同摘要，并将此 commit/digest 绑定到新协议。不要重复提交、重新生成或改写合同字节来获得新的合同身份；合同采用和代码实现分别记录。
5. 先实现分版本应用/source/candidate 改动，再做 SDK 接口和控制台连接。只写新 worktree/runtime。复用内部共享效果函数，不复制 reducer。
6. 增加第 13 节直接回归，执行已有验证入口。只修本次范围导致的失败或新暴露的实际阻塞；不得修改科学判据来制造通过。
7. 检查真实控制台、成果页、全部产物链接和实际协议返回。视觉检查使用工具支持的本地服务方式或真实浏览器/OS 打开；生成的截图 fixture 不能冒充实际页面检查。
8. 在唯一实施报告中记录 tested code SHA、后续纯文档提交、环境、命令/结果、剩余限制、证据路径和最短 Owner 体验。

### 固定输入与输出

首份输入为上述 base 的 prototype/ados-local/fixtures/calibration/norris-calibration.csv。

SHA-256：74ad6373719fea7bc97ddcafc9c1276705afed853a6e7bd1e61904997aa0fc3b。

复用原公开数据说明、单位/metadata 约定和数值有效域，通过既有输入准备生成并绑定快照。不修改 fixture 来得到期望结果。

在 I:\ados-p3\prototype\ados-local 下使用新的阶段 3 runtime root，按 task 分配 run/output/connection 目录。不复用原阶段 2 live 账本。临时传输配置、日志与不可改写科学证据分开。

## 13. 必要回归与产品检查

这些是语义义务，不预订测试数量。

| ID | 直接验证 |
| --- | --- |
| P3-01 | initialize/list/read/discovery 只观察；未批准的原生形状提案不启动 worker，不生成批准。 |
| P3-02 | 工具不暴露 Owner 方法；伪 actor/批准/path/method、错误 task capability、未知 operation、未支持 schema 均拒绝。 |
| P3-03 | 实际 SDK client 经真实 loopback HTTP 发现准确三个工具、提交提案、读取结构化结果；该回归不需要模型。 |
| P3-04 | 故意延迟的 worker 不阻塞提案确认和 Owner UI；Coordinator 一直跟踪它直到完成/关闭。 |
| P3-05 | 相同 native invocation 和 payload 认回原 source；冲突拒绝。换 request/native ID 仍保持同一 operation 的一次效果/预约/worker。缺失 native metadata 如实处理。 |
| P3-06 | source 提交后中断，保留原 source/时间；新 ID/activation 重试仍返回 recovery_required；intent 未派发的恢复只由当前 Owner 显式继续启动首次派发；重开和工具重试不派发。 |
| P3-07 | 派发不确定时保持 UNKNOWN；成功后回复丢失，返回同一 result digest，不重跑。 |
| P3-08 | 暂停、取消、到期、lease fencing、CLI 关闭均约束延迟提案的最后启动检查；覆盖真实 abort HTTP 和关闭期间活动 keep-alive。 |
| P3-09 | HTTP 正常结束、Codex 空闲不被写成业务取消；重复关闭只清理一次；旧凭据/配置不能接到另一个任务。 |
| P3-10 | 不提供非 loopback 监听；错/缺 bearer、Host、浏览器 Origin、流式超大 body、超并发准入均无业务效果地拒绝；诊断无凭据。 |
| P3-11 | v4 候选绑定五份已检查产物及 source/effect/result 投影，无伪造 model 记录；原生回答不能接受候选；回读拒绝篡改。 |
| P3-12 | v1/v2/v3 replay、旧 pins、已接受事实保持原值；原旧程序拒绝 v4；同 profile 新任务采用新 pins。 |
| P3-13 | 既有差拟合/统计量、大偏置/行序、退化、产物篡改检查语义保留；adapter 不替换数值 verifier。 |
| P3-14 | 真实终端流程：创建、核对、批准、连接、使用原生 Codex、查看产物、明确接受/拒绝、重开、退出；不要求搬运机器 ID 或修改全局配置。 |

本计划修改共享 Coordinator/storage/replay 和 lockfile，因此在固定 Windows 环境执行 npm.cmd run verify:governance，按实际输出记录后续检查。有 Linux 环境时运行直接受影响的 HTTP/生命周期用例，写清平台跳过，不声称未运行的平台。后续只改文档不机械重跑整套测试。

使用已有 Node test runner 和真实本地 worker/process 边界。Synthetic Owner 仍标记 synthetic；真实人类接受另行记录。

## 14. 真实 Codex 体验授权与交付

此次 IMPLEMENT 批准覆盖本地实现与离线验证，不包含自行发起真实 Codex 体验。先前 DeepSeek 额度不自动转为 Codex live 授权。

本地实现和离线测试完成后，交付可供 Owner 启动的入口。首个体验范围为：**一段由 Owner 启动并监督的原生 Codex 对话**，使用已配置账户/提供方、不切换，完成一项公开 Norris 任务，最多一次科学效果。若后续 Owner 明确改为授权实施者进行该体验，再按那次授权执行。

一段对话不等于一次 provider 请求。Codex 可能产生 ADOS 无法看到的多次调用、重试或压缩。不得虚构 generation-call/token/金额硬上限，也不能把未知 usage 填为零。Owner 要求的准确花费上限须先在真实提供方/宿主中建立。没有明确 live 授权时，由 Owner 启动；已经明确批准一段体验时，实施者可完成该段体验，不虚构数值调用或花费上限。

不自动重试失败 live、不换模型/提供方、不消耗额度做更大宿主或提供方矩阵。保留失败证据，返回具体原因。没有 live 授权时，离线协议回归和本地实现仍可完成。

Live 证据应展示 Codex 中真实工具请求/返回，以及 ADOS source → action → effect → worker → verification → candidate 的对应关系。记录客户端/版本及观察到的 metadata，不记录 bearer/provider secret。

完整实现但尚未经用户体验时，状态为**候选已就绪，待 Owner 体验验收**。如果 live 尚未授权或观测，则明确原生接入尚未实证，不用 SDK 测试代替真实 Codex 运行。

## 15. 文档、范围与停止条件

配套维护仅限以下文件的当前状态、代码地图和对应链接：

- docs/ARCHITECTURE.md、docs/ARCHITECTURE.en.md；
- docs/IMPLEMENTATION_PLAN.md、docs/IMPLEMENTATION_PLAN.en.md。

阶段 3 实施通过后，可按实际完成范围更新 README/STATUS。历史合同、报告、来源证据和中央私有规则仓库保留，不另建 Portfolio 或项目日志。

不增加前端、任意代码工具、模型网关、第二提供方实验、数据库迁移、常驻服务安装、跨项目 orchestrator、新科学方法、私有数据隔离主张或多个宿主 adapter。

以下情况应停下并给出具体冲突：

- 本地 HEAD/base、工作树或输入不匹配，且不能在保留已有工作的前提下解决。
- Codex/SDK 接缝需要另一个持久服务、对话控制器、身份边界或依赖家族。
- 需要用 MCP/client metadata 伪造 Owner 决定，或另一个 writer 绕过 lease。
- 需要改写原记录、已接受结果、冻结合同或 pins。
- 同一结构性接入故障已经重复两次，接下来只能再叠一层补偿。先比较根因与整条路径复杂度，再推进。

拟合本身较差不是工程停止理由；沿用 profile 如实计算并呈现结果。

达到批准的交付终点后，本地提交并保持新工作树干净，保留实际证据，交付唯一报告与候选。本地 IMPLEMENT 批准不包含 push、建 PR、合并或 release。

## 16. 原始来源

### 所检查 base 的 ADOS

- [总体架构](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/docs/ARCHITECTURE.md)，重点为已有 Harness 接入与状态所有权。
- [实施计划](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/docs/IMPLEMENTATION_PLAN.md)与[当前状态](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/docs/STATUS.md)。
- [阶段 2 实施报告](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md)。
- [应用接口](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/application/governed-task.ts)、[Owner context](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/application/owner-context.ts)、[Coordinator](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/coordinator/governance.ts)、[EventStore](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/storage/event-store.ts)。
- [v3 来源规则](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/governance/v3-wire.ts)、[候选规则](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/governance/v3-coverage.ts)、[compiler/binding](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/compiler/calibration-task.ts)。

### 原生接缝与 SDK

- [Codex MCP 官方文档](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)：Streamable HTTP、项目配置、http_headers、工具限制。
- [Codex app-server 官方文档](https://learn.chatgpt.com/docs/app-server)：dynamicTools/item-tool 回调及其实验性状态。
- [Codex 请求 metadata](https://github.com/openai/codex/blob/47a3465a581e8d3f1c86628a6ba6d478d2a92e29/codex-rs/core/src/mcp_tool_call.rs)。
- [Codex MCP client](https://github.com/openai/codex/blob/47a3465a581e8d3f1c86628a6ba6d478d2a92e29/codex-rs/rmcp-client/src/rmcp_client.rs)：请求 header、无状态 HTTP 行为与实际客户端路径。
- [Codex elicitation](https://github.com/openai/codex/blob/47a3465a581e8d3f1c86628a6ba6d478d2a92e29/codex-rs/codex-mcp/src/elicitation.rs)：原生 permission 回答不等于 ADOS Owner 能力。
- [MCP transport 规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)：loopback、Origin、认证、JSON 返回、可选 session 和断开语义。
- [官方 SDK v2.4.0 release](https://github.com/modelcontextprotocol/typescript-sdk/releases/tag/v2.4.0)与[固定源码树](https://github.com/modelcontextprotocol/typescript-sdk/tree/951fe5603a7ec0b2dcb6a0b95d92cd86f93ad9e5)。

源码核查支持接缝选择及其约束。实际兼容性和产品行为留给实施验收。
