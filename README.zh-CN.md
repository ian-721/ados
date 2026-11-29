# Agentic Delivery OS（ADOS）

### 让工作持续推进，让授权由模型之外的系统执行。

**把目标委托出去，仍然掌握下一步允许发生什么。**

[English](README.md) · [运行本地治理](#运行-governed-local-work) · [已实现架构](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md) · [系统设计](docs/DESIGN.md) · [研究联系](docs/RESEARCH.md) · [现状与证据](docs/STATUS.md)

ADOS 是一个本地优先的研究与系统项目，探索如何**在模型之外管理持续委托与执行授权**。人批准目标及其边界；外围系统保存许可，依据当前有效授权检查每次拟议行动，记录实际效果，并在中断或经批准的需求变化后保留仍然有效的工作。人保留改变委托的决定权，以及最终成果的验收权。

这里是**赵焱阳（Yanyang Zhao）的 ADOS 设计、参考工具包与本地原型源码的公开入口**。其中可执行的治理参考实现 **Governed Local Work v0.1**，已经连接受信的本地 Owner 终端、确定性授权核心、SQLite 事务、受控 worker 进程和独立结果检查。两个固定本地任务共用这条路径：合成数据分析、一次性 Git 仓库修复。更完整的架构则说明，可替换的 Agent、科研工作流与执行服务如何接入同一组治理责任。

## 为什么要检查当前有效授权

假设你让 Agent 改进结账页面，保留付款逻辑，交付预览，但不允许部署。或者，你让科研工作流用固定方法比较两份输入，并给定计算上限。任务开始后，你删去一份输入、暂停任务，或控制进程意外退出。

系统需要回答的，已经超出“最初是否批准过”：**现在还允许做什么？** 哪个操作已经发出？结果是否来自获准使用的输入？中断留下了哪些未确认事项？Agent 的计划、一次测试通过或恢复出来的聊天记录，都不能补上缺失的许可。

ADOS 以**有版本的委托**作为持续工作的单位，分别保存批准范围、当前控制状态、真实执行事实和验收状态。执行前要回答一个具体问题：*在此刻有效的授权下，这个执行者能否使用这些输入与参数，对这些资源做这件事？*

产品目标包括减少人的重复准备、权限检查、协调和返工。实际能否减少总工作量，需要与任务质量、失控行为和失败恢复一起测量。

## 两种授权如何分工

| 形式 | 适用情形 | 需要绑定的内容 |
| --- | --- | --- |
| **任务范围许可** | 人一次批准明确边界，工作流在边界内连续执行，避免每一步重复索批。 | 执行者、委托、允许的动作与资源、输入和方法版本、参数约束、有效期及额度。 |
| **精确动作批准** | 人批准一项重要内容不能变化的具体行动，例如一次特定发布或消息发送。 | 完整行动及其相关内容；内容改变后需要新的决定。 |

新的治理入口实现的是**有限、固定的任务范围模板**，每次动作都要符合 profile 规定的精确绑定。保留的旧形式授权示例则单独建模完整邮件的精确批准与模拟发送，不会发送真实邮件。任意自然语言授权编译、一般性的多许可组合和机构身份策略仍属后续架构工作。

当前许可受原始委托和后续有效控制决定约束。收紧只能缩小范围；恢复不能扩大权限，也不能复活已取消的委托。领域 profile 负责说明资源、方法和限制的具体含义。以后接入外部系统时，其组织或设施本身的权限仍须满足。

## 架构与职责

```mermaid
flowchart TD
    Owner["Owner 界面：批准、变更、停止、验收"] --> Coordinator["协调器：当前状态与执行"]
    Agent["Agent 或工作流：提出行动"] --> Coordinator
    Coordinator --> Authority["确定性授权核心"]
    Coordinator --> Ledger["事务事件账本"]
    Coordinator --> Domain["领域 profile 与执行 adapter"]
    Domain --> Backend["worker 或既有执行系统"]
    Backend --> Verify["真实观察与独立检查"]
    Verify --> Coordinator
    Ledger --> Owner
    Lean["Lean 规格与证明检查"] -.-> Authority
```

图中表达的是职责分工。**当前新入口使用本地终端和两个固定 worker**，尚未接入开放式模型 Agent、远程计算集群或仪器。Lean 的虚线表示开发阶段的验证关系，不是运行时的批准服务。

| 部分 | 负责什么 | 与其他部分的关系 |
| --- | --- | --- |
| **Owner 界面** | 用可理解的方式呈现目标、范围、操作后果、待决事项与结果。 | 使用执行系统的同一份结构化状态；显示文字本身不产生权限。 |
| **授权核心** | 纯函数、确定性地检查执行者、动作、范围、时间、额度与控制状态。 | 不调用模型、不启动进程，也不独自认证人的身份。 |
| **协调器** | 控制命令、任务连续性、准入、派发、观察与交付。 | 把核心连接到实际执行，并维持一项委托的单一治理写入者。 |
| **事件账本** | 持久化有序事件、状态投影、租约、fencing 和效果身份。 | 在事务内关联当前授权与效果预留，支持检查后的状态重建。 |
| **领域 profile** | 具体动作与资源类型、输入绑定、允许参数和结果检查。 | 让共同核心不必理解某种材料、软件文件或实验方法。 |
| **执行 adapter** | 向执行后端提交、观察、取消和核对任务。 | 如实表达后端能够提供的保证；当前采用固定本地执行路径。 |
| **验证器** | 按 profile 的规则检查真实输入和产物。 | 检查通过可形成候选，但不能替 Owner 接受成果。 |
| **Lean 规格** | 明确小型授权模型的性质，并与 TypeScript 做可执行比较。 | 提供有边界的形式证据，不证明数据库、操作系统或完整运行时正确。 |

项目保留自己的代码、Harness、输入数据与执行事实。Harness 提供适用的命令、测试、约束和证据要求。未来的 ADOS adapter 应把这些事实关联到委托，避免另建一份与外部系统竞争的状态真相。经验可以用于改进后续规则，但要先经过明确评价与采用。

## 从批准到真实效果，如何连起来

当前治理路径连接了七项责任：

1. **描述委托提案。** 固定 profile 给出输入身份、允许操作、限制和预期产物。未批准的卡片仍然只是提案。
2. **记录 Owner 决定。** 本地控制台将决定绑定到所展示卡片的完整摘要、委托、当前版本、操作者与时间。
3. **检查当前授权。** 共同核心依据许可、控制状态、有效期、额度和未决效果检查完整动作。未知事实不能成为启动新工作的理由。
4. **通过事务准入。** 在已有 SQLite 事务内重新读取状态、检查写入租约、识别重复操作、预留额度并记录不可变的效果意图。策略判定通过还不等于 worker 已经启动。
5. **派发前再次核对。** 执行路径检查当前条件及固定实现、输入的身份，再向固定 worker 传入已记录的请求。认回一个已有效果不产生再次派发的许可。
6. **观察并验证结果。** 保存实际子进程状态，读取真实文件。完成回执帮助认回执行；独立检查仍要核查产物内容。恢复时，无法确认的旧效果保持明确的未决状态。
7. **交付当前候选，等待验收。** 候选绑定适用需求与经过检查的产物。Owner 验收是独立决定，worker 自述和测试通过都不替代它。

[已实现架构](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md)进一步说明实际事务、失败恢复与形式模型边界。这是一条已经连接实际执行并具有针对性证据的实现路径，不是对所有故障均已消除的承诺。

### 每种控制有明确后果

| Owner 操作 | Governed Local Work v0.1 的行为 |
| --- | --- |
| `approve` | 批准当前展示的模板并开始工作；初始许可有效 60 分钟。 |
| `pause` | 关闭新的业务准入；当前已经准入的 worker 可以完成。 |
| `restrict B` | 从信号分析任务中移除 B。未派发的 B 被阻止；正在执行的 B 会收到停止请求；已完成的 B 保留为历史，并从新候选中排除。 |
| `restrict quota N` | 降低逻辑效果次数上限，不退还已经消耗的额度；它不是货币或 CPU 预算。 |
| `resume` | 对暂停的委托重新检查相关状态，只在仍然有效的原许可内恢复。 |
| `cancel` | 关闭后续业务并请求终止受控 worker；停止请求与实际退出确认分别记录。 |
| `accept` / `reject <原因>` | 对当前经过检查的候选作出决定；拒绝不会自动产生改任务或重新执行的许可。 |

替换输入、更换方法、扩大范围或许可过期，都不能被悄悄当作普通恢复处理。本版这些变化需要新建委托。有序关闭控制台会暂停工作，不会接受成果。

## 系统基础如何降低授权负担

人应该能对一个可理解的任务边界作出一次决定。系统随后承担每次行动的重复检查，跟踪剩余额度，记住限制并保留证据。需要改变委托或验收成果时，再让人作出决定；范围内的下一步无需机械地重复索批。

旧的 **Owner-first Delegation Experience** 贡献了表达顺序：目标、范围、限制、操作后果、待决事项与交付。本版根据保存预览重建了这些表达，没有宣称恢复整个旧 UI 提交或浏览器集成。

旧的 **Formal Authority Core** 保留了完整邮件绑定示例、一次性使用、撤销、过期性质与严格输入处理；新增治理模型进一步描述任务控制和动作准入。实际运行时仍由 TypeScript、SQLite 和本地进程组成，Lean 用于开发阶段的证明检查与有限差分验证。

这些机制为降低注意力成本提供基础。两个步骤连续完成能展示一条有界交互路径，还不能证明人的总工作量已经下降。

## 仓库当前提供什么

| 部分 | 实际范围 | 证据与限制 |
| --- | --- | --- |
| **Governed Local Work v0.1** | 共同授权核心、事务准入、控制、效果记录、有界恢复、验证和成果页。 | 有针对性测试与实施记录的本地参考实现；依赖受信宿主与固定 worker。 |
| **信号分析 profile** | 对固定合成 A/B CSV 做真实 OLS，生成 JSON、SVG、HTML，并独立检查参数与残差。 | 计算和文件是真实的，科研输入是合成的；不代表科学发现或外部实验室集成。 |
| **软件修复 profile** | 在一次性 Git 仓库中执行固定的“减法改加法”，运行独立测试并生成实际差异。 | 确定性的有界修复，不涉及模型生成补丁或生产仓库访问。 |
| **Lean 授权示例** | 原邮件模型、新的顺序治理模型、证明及可执行比较。 | 支持模型性质与有限 TypeScript / Lean 一致性判断，不证明全部 TypeScript 或外部效果。 |
| **既有 ADOS Local 路径** | 编译器、浏览器扩展、Windows Native Host、存储、执行/Forge adapter 及历史测试。 | 保留源码及各自固定环境、集成限制；新的终端入口不代表已验证浏览器或 Forge 实时集成。 |
| **Objective & Evidence Kit** | Python Schema、虚构样例、校验器、状态转换与记录绑定检查。 | 只校验记录。这个旧工具包不对运行中的 worker 执行授权控制。 |
| **WSEOM** | [公开研究议程](https://doi.org/10.5281/zenodo.22992066)。 | 研究认知、经验、验证与行动权的分工，与产品验证区分。 |

**新的治理运行时**与**Python 记录工具包**承担不同职责。治理运行时将授权检查接到固定本地执行路径；Python 工具包检查提供给它的记录，不认证批准引用、不读取被声称的产物，也不观察外部操作。

当前信任边界是本地 OS 用户与受信宿主。worker 接收固定请求，不持有 Owner 终端或治理数据库句柄。这不能隔离同一用户下的恶意代码，也不提供一般身份认证，或约束绕开 ADOS 的工具与凭证。多用户角色、分布式执行、远程凭证控制、任意孤儿进程管理和通用跨设备连续性仍属后续工作。详见[已实现信任边界](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md)与[安全说明](SECURITY.md)。

## 面向个人工作与 AI4Science 的共同核心

个人软件工作和科研工作流可以共用委托身份、当前授权、效果跟踪与验收，同时使用不同资源类型和检查规则。软件任务可能绑定文件与补丁；科研任务可能绑定样品、数据版本、方法、单位和收敛判据。这些具体含义应放在 profile 和领域验证器中。

两个本地 profile 初步检查了共同核心可以脱离某封邮件、某个源文件或某个样品运行，尚不能证明它覆盖任意化学、物理工作流。未来的集群、数据平台和仪器 adapter 需要提供真实提交身份、观察与取消行为、凭证边界，以及相应领域验证。科研系统仍然负责科学证据和设备安全。

接下来的架构方向是让真实执行器接入同一受控路径，再加入一项有界的领域工作流。ADOS 可以在委托范围内治理既有调度器、来源记录系统或实验平台的使用，不必先替换它们。

## 运行 Governed Local Work

先按[原型 README 的固定安装说明](prototype/ados-local/README.md#run-the-offline-prototype)准备 **Node 22.23.1、npm 10.9.x、Git，以及匹配的官方 `better-sqlite3` 预编译二进制**。这条治理入口不需要执行历史 Native Host 注册或实时提供方演示。

完成准备后，在 `prototype/ados-local/` 目录运行：

```bash
npm run governance
```

PowerShell 若受脚本执行策略影响，使用 `npm.cmd run governance`。选择任务，阅读提案卡片，输入 `approve` 开始卡片所述的真实本地工作。控制台会打印实际成果页路径。检查文件后，输入 `accept` 或 `reject <原因>`。成果页是静态快照，不能批准任务，也不会自动刷新。

查看或重新打开既有委托：

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

`status` 是只读查询；`open` 恢复并展示状态，不自动开始工作。符合条件且仍为 OPEN 的委托使用 `continue`，暂停的委托使用 `resume`。真实控制要求本地交互终端；公开 CLI 没有自动批准开关。

运行当前有界验证套件：

```bash
npm run verify:governance
```

除运行依赖外，验证套件还需要固定的 **Lean 4.36.0** 工具链。普通任务执行不需要逐次运行 Lean。自动测试中的控制明确标记为 `SYNTHETIC_CONTROL`，不能视为 Owner 决定。记录环境、检查与限制见[实施报告](prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md)，更广泛的证据边界见[当前状态](docs/STATUS.md)。

## 从源码核查实现

| 要检查的问题 | 源码入口 |
| --- | --- |
| 一个动作在哪里被允许或拒绝？ | [纯授权核心](prototype/ados-local/src/authority/governance.ts) |
| 决定如何变成持久化效果意图？ | [EventStore](prototype/ados-local/src/storage/event-store.ts) 与[治理 reducer](prototype/ados-local/src/governance/storage-reducer.ts) |
| 谁真正启动、取消和核对工作？ | [治理协调器](prototype/ados-local/src/coordinator/governance.ts) |
| Owner 批准如何绑定所展示的内容？ | [本地控制台](prototype/ados-local/src/governance/console.ts)与[状态视图](prototype/ados-local/src/governance/view.ts) |
| 两种获准任务实际做什么？ | [Profiles](prototype/ados-local/src/profiles/governance-profiles.ts)、[worker](prototype/ados-local/src/profiles/governance-worker.ts)与[独立验证器](prototype/ados-local/src/verifiers/governance-profiles.ts) |
| 证明了什么，又测试了什么？ | [Lean 模型](prototype/ados-local/formal/authority/Governance.lean)、[形式对应](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md#形式对应--formal-correspondence)与[测试](prototype/ados-local/test) |
| 既有原型如何工作？ | [原型概览](prototype/ados-local/README.md)、[编译器](prototype/ados-local/src/compiler)、[安全检查](prototype/ados-local/src/safety)与[历史审查](prototype/ados-local/review/OWNER_REVIEW.md) |

## 运行参考工具包

设计的最低语言版本是 **Python 3.10+**；当前公开版本已在 **Linux / Python 3.13.5** 上测试。取得文件后，运行工具包无需第三方 Python 依赖、API Key、模型、账号或联网。

```bash
git clone https://github.com/ian-721/ados.git
cd ados
python tools/ados.py demo
python -m unittest discover -s tests -v
```

系统使用 `python3` 命令时，将 `python` 替换为 `python3`。演示会检查虚构的合法与非法记录，并输出：

```text
Result: 14/14 expected outcomes
```

例如：没有批准引用却从 `IMPLEMENT` 升到 `MERGE`，没有验收引用却宣布 `DONE`，或证据绑定了错误的任务规则，都会被相应检查拒绝。这里检查的是**记录说了什么**，不是实际授权或任务完成的证明。

同时验证目标及其证据：

```bash
python tools/ados.py validate-binding examples/objectives/minimal-objective.json examples/evidence/minimal-evidence.json
```

[命令、退出码与集成边界 →](docs/CONTRACT_KIT.md) · [实际演示输出 →](docs/DEMO.md)

## 为什么这里也讲研究

ADOS 起源于使用 AI Agent 做产品时遇到的实际问题：如何保留决定、应用过去的指导，以及判断任务是否真正完成。这些问题推动了 **WSEOM——What Should Exist Outside the Model?（模型之外应外置何物？）**。实践提出问题，受控研究则帮助检验系统设计中的假设。

研究议程关心：外部支持何时有帮助、何时造成伤害；哪些经验能够迁移；信息指导与可执行的权限约束有何不同；整个系统是否真的减少了人的工作。它不预设增加记忆、规则或 Agent 数量就一定更好。

因此，ADOS 需要分别测量**决策、证据质量、交付结果、资源成本和人的工作量**。Token 变少不等于总成本降低；引用更准确不等于决策更好；能影响行动的信息，不等于批准行动的权力。

[研究问题与证据边界 →](docs/RESEARCH.md)

## 作者与交流

项目由 **赵焱阳（Yanyang / Ian Zhao）** 创建。他是一名独立 AI 研究者与研究工程师，关注 Agent 评价与持续任务交付之间的联系：哪些工作应该在模型内完成，哪些由外围系统承担，哪些必须留在人类控制之下。

[GitHub](https://github.com/ian-721) · [LinkedIn](https://www.linkedin.com/in/yanyang-zhao/) · [ORCID](https://orcid.org/0009-0000-7190-4574) · [WSEOM 研究议程](https://doi.org/10.5281/zenodo.22992066)

欢迎指出具体失败案例、不清楚的信任边界，或提交可复现的工具包改进。参与方式见 [CONTRIBUTING](CONTRIBUTING.md)。研究合作与产品采用都应区分：有价值的假设、已经实现的机制，以及已经证明的收益。

## 许可与项目身份

**本仓库内**代码和文档采用 [Apache-2.0](LICENSE)，见 [NOTICE](NOTICE)。外链论文和未纳入本仓库的材料保留各自许可；本次发布不授权私有实现、个人记录或未公开研究数据。

这是 **`ian-721/ados` 下的赵焱阳 ADOS 项目**，与其他同名项目没有隶属关系。ADOS 仍是项目工作名称。引用本仓库时请使用 [CITATION.cff](CITATION.cff)，并记录实际使用的提交；研究议程另行引用。
