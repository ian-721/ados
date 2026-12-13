# Agentic Delivery OS（ADOS）

*面向 AI 编排、执行治理与可靠任务委托。*

[English](README.md) · [整体架构](docs/ARCHITECTURE.md) · [运行原型](#运行-governed-local-work) · [实现状态](docs/STATUS.md)

ADOS 将一项任务的目标、许可、执行历史和验收成果关联起来。Agent 或工作流提出行动，确定性规则判断哪些行动可以执行，协调器记录实际发生的事，verifier 检查产物是否满足交付要求。委托人负责调整任务范围和接受成果。

项目关注持续工作中的一个具体问题：任务变化、中断或某次尝试失败后，总要有人重新弄清哪些操作仍获许可、哪些工作已经完成、还欠哪些成果。ADOS 在工作过程中保存这些事实，让任务能够从已知状态继续。减少这类协调工作，是产品的主要目标之一。

**当前原型为 Governed Harness v0.4。** 原生 Codex 可通过三个 MCP 工具读取已批准任务、提出已注册操作并取得验证结果；ADOS 复用已有授权核心、协调器、worker 和事件账本。2026 年 12 月 13 日，Owner 完成真实 Codex 流程、查看产物并接受科学候选，随后经 [PR #7](https://github.com/ian-721/ados/pull/7) 合并。详见[阶段 3 实施报告](prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)。

菜单 6 保留 CSV／DeepSeek 流程，原候选及其独立验收状态见[阶段 2 报告](prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md)。合成数据分析和一次性代码修复两个离线任务继续保留；阶段 1 已验收，并经 [PR #4](https://github.com/ian-721/ados/pull/4) 合并。

## 运行 Governed Local Work

按[原型安装说明](prototype/ados-local/README.zh-CN.md#运行离线原型)准备 **Node 22.23.1**、**npm 10.9.8**、Git，以及匹配的官方 `better-sqlite3` 预编译二进制。两个模板任务可以离线运行。菜单 **6** 的真实 CSV 校准在调用模型时需要本地配置 `DEEPSEEK_API_KEY`。菜单 **7** 使用已安装的 Codex CLI 及其现有账户、提供方；查看已有成果无需调用模型。

在 `prototype/ados-local/` 目录执行：

```bash
npm run governance
```

PowerShell 按脚本执行策略使用 `npm.cmd run governance`。控制台目前使用中文。选择任务并核对拟议范围。批准会启动模板与 DeepSeek 流程；菜单 **7** 的批准仅打开 Codex 连接，等待工具提案。同一会话可以查看成果、调整任务、接受或拒绝候选，并开始下一项任务。

| 任务 | 执行与交付 |
| --- | --- |
| 合成 A/B 分析 | 对固定测量数据拟合直线，生成 JSON 数值、SVG 图表与 HTML，并独立检查系数和残差。 |
| 一次性代码修复 | 创建无 remote 的本地 Git 仓库，执行固定的减法改加法修复，运行独立测试并生成实际 diff。 |
| 真实 CSV 校准 · 菜单 6 | 为所选 `x,y` CSV 建立快照，取得 DeepSeek 提案，执行一次 OLS 拟合，独立核验产物，再由模型解释已验证结果。 |
| 原生 Codex 校准 · 菜单 7 | Codex 通过 MCP 提出公开 Norris 校准操作；生成并独立检查五份科学产物，再将结果返回 Codex。 |

业务许可从批准起有效 60 分钟；菜单 6 的任务还在卡片上列出模型使用到期时间。每次行动都检查当前许可和剩余额度。`pause` 关闭新增业务准入，并在菜单 6 中关闭模型发送，已准入 worker 可完成；`cancel` 还会请求终止 worker。成果页是带时间的只读快照，接受成果在终端另行决定。

使用原生 Codex 时，选择 **7**，批准任务卡并保持 ADOS 运行，在另一终端执行生成的 `codex -C` 命令。Codex 保留自己的项目 trust 与工具调用确认。完成后回到 ADOS 查看并接受成果。详见 [Codex 流程](prototype/ados-local/README.zh-CN.md#新建-v04通过原生-codex-校准)。

使用 DeepSeek 流程时，选择 **6**，使用随包附带的公开 NIST Norris CSV，或选择符合格式的本地文件，核对任务与披露卡后批准。正常闭环使用两次模型请求和一次本地分析效果。详见 [CSV 与 DeepSeek 配置](prototype/ados-local/README.zh-CN.md#新建-v03真实-csv-校准与-deepseek)。

查询或重新打开已有任务：

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

`status` 读取已保存状态。v0.3、v0.4 的 `open` 先显示只读历史，明确进入任务操作后才获取租约并重新核验证据，此时仍不启动工作；v0.3 通过 `continue` 或 `resume` 推进符合条件的工作。v0.4 的 `resume` 恢复原许可但不派发，`continue` 明确继续已保存的工作。旧任务保留原有行为，继续时使用原兼容构建。详见[控制台使用说明](prototype/ados-local/README.zh-CN.md#打开已有委托)。

## 任务中的四个独立对象

| 对象 | 含义 |
| --- | --- |
| 能力 | 当前部署能够执行的操作。 |
| 计划 | 为本任务提出的操作及其顺序。 |
| 许可 | 当前获准的操作，以及额度和有效期。 |
| 交付要求 | 任务必须提供的成果与证据。 |

Governed Proposals v0.2 已将这些对象分开。例如，许可可以包含 A、B，而交付要求和计划仅包含 A。完成 A 即可满足任务，无需执行 B。如果 B 仍是必交项，禁止新增 B 操作后，该要求仍会保留，直到委托人修改要求，或已有适用成果覆盖它。

计划可以在已有许可内调整。许可和交付要求的变化各有明确决定与后果记录。已完成工作保留在历史中，复用前检查它是否仍符合当前要求。

## 架构

```mermaid
flowchart TD
    Owner["委托人"] --> Intake["请求与决定入口"]
    Intake --> Coordinator["协调器与事件账本"]
    Agent["Agent 或工作流"] -->|"行动提案"| Coordinator
    Coordinator --> Authority["确定性授权核心"]
    Authority -->|"准入结果"| Coordinator
    Coordinator -->|"已准入行动"| Execution["领域规则与执行适配器"]
    Execution --> Backend["工具或后端"]
    Backend --> Verification["状态观察与成果验证"]
    Verification --> Coordinator
    Coordinator --> View["任务与成果视图"]
    View --> Owner
```

[整体架构](docs/ARCHITECTURE.md)定义这些职责及接口。架构 v0.4 为当前设计版本；运行时 v0.4 增加外部 Harness 来源和结果回执，并保留 v0.1–v0.3 协议。

授权核心检查执行者、资源、输入、方法、有效期和额度。协调器将准入与效果记录一同持久化，跟踪执行、取消及未决结果。事件账本保存决定和观察，用于中断后的恢复。领域 profile 定义操作及成果要求，适配器连接实际工具，verifier 检查输出。

三类接口让外围系统可以替换：

- **请求与决定：**终端、浏览器扩展或工作台提供用户意图和明确决定。
- **认知与提案：**模型、Agent 或既有工作流提供计划和行动建议。
- **执行与观察：**本地进程或后端接受获准工作，并报告实际状态。

当前实现由本地协调器管理这些职责，使用终端、SQLite、有限模型接口和固定 worker。

### 与既有系统组合

| 已有系统 | ADOS 接入部分 | 原系统保留的职责 |
| --- | --- | --- |
| 模型接口 | 小型执行循环、任务许可与成果检查。 | 模型推理与领域工具。 |
| Agent 或 Harness | 在工具或资源边界加入任务级授权和交付检查。 | 规划、上下文、checkpoint 和原生控制。 |
| 业务或科研平台 | 作业级委托、证据交接和验收。 | 内部调度、访问控制、资源和恢复。 |

控制粒度取决于实际接口：单次行动、后端作业或成果检查。每种组合都明确哪些系统保存原始事实，以及 ADOS 能执行哪些决定。

软件任务需要文件和版本边界；数据任务需要输入、方法及外发规则；业务工具需要账号和记录身份；设备工作流需要操作条件与停止语义。这些内容由领域 profile 和后端适配器定义，设备保护由设备控制系统承担。

## 实现进展与下一步

| 工作 | 状态 |
| --- | --- |
| 拆分许可、计划和交付要求，保留提案到效果的关联 | 阶段 1 已实现并通过 Owner 验收。 |
| 真实本地 CSV 分析与模型提案、结果反馈循环 | 已通过通用接口接入 DeepSeek，候选待 Owner 体验。 |
| 接入既有 Harness | 原生 Codex 流程已实现，2026 年 12 月 13 日通过 Owner 验收，并经 PR #7 合并。 |
| 自适应委托与经验复用 | 架构设计，结合实际使用逐步实现。 |

已验收的 Codex 任务保留公开输入，执行一次已注册分析操作，核验产物并将事实返回 Agent。首次接入继续使用 CLI 和已有 worker；后续产品工作从实际使用中选择。[当前状态](docs/STATUS.md)记录进展，[实施计划](docs/IMPLEMENTATION_PLAN.md)保留交付顺序与依赖。

自适应委托关注决定前后的工作：准备授权范围、解释变化、选择合适的询问时机。预测可以帮助准备这些选择，明确决定仍是许可的依据。评估将同时考察人的总投入、结果质量和控制效果。

任务经验可以改进相应 profile、测试、工具或 Harness。在多个项目中也有用的改进，才适合形成共享规则。运行中的任务保留启动时的合同与实现版本，已采用的变化用于后续任务。

## 验证与运行边界

统一验证入口需要在运行依赖之外安装 **Lean 4.36.0**：

```bash
npm run verify:governance
```

它检查 TypeScript、存储与控制行为、保留的协议 fixture，以及 TypeScript/Lean 共享场景。[阶段 3 报告](prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)记录 MCP 接入、调用身份修复、离线回归和真实 Owner 验收。[阶段 2 报告](prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md)记录真实模型运行、后续审查修复及验证；[首阶段报告](prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md)保留此前已验收的结果。自动控制场景标记为 `SYNTHETIC_CONTROL`，常规验证使用离线模型 fixture。

原型运行在受信的本地 OS 用户和宿主环境中，执行固定 worker；同一用户下的恶意代码不在其隔离能力内。恢复依据已保存 intent、回执和独立产物检查，无法确定的外部结果保持未决。Lean 覆盖所述授权模型，数据库、进程处理与领域验证分别有对应测试。详见[运行接口](prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md)与[威胁模型](prototype/ados-local/docs/THREAT_MODEL.md)。

## 文档与源码

- [整体架构](docs/ARCHITECTURE.md)：对象、职责、接口和组合方式。
- [实施计划](docs/IMPLEMENTATION_PLAN.md)与[当前状态](docs/STATUS.md)：已完成工作、代码地图和下一项交付。
- [首阶段合同](docs/contracts/GOVERNED_PROPOSALS_PHASE1.md)与[实施报告](prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md)：已验收范围及证据。
- [阶段 2 合同](prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md)与[实施报告](prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md)：CSV／模型范围、实际证据和审查修复。
- [阶段 3 合同](prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.md)与[实施报告](prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)：原生 Codex 接入与验收证据。
- [原型 README](prototype/ados-local/README.zh-CN.md)：安装、命令、兼容性和保留的集成实验。
- 源码：[授权核心](prototype/ados-local/src/authority/governance.ts)、[协调器](prototype/ados-local/src/coordinator/governance.ts)、[事件账本](prototype/ados-local/src/storage/event-store.ts)、[verifier](prototype/ados-local/src/verifiers/governance-profiles.ts)和 [Lean 模型](prototype/ados-local/formal/authority/Governance.lean)。

## Objective & Evidence Kit

仓库同时包含一套 Python 工具，用于检查 Objective 记录、批准引用、状态转换和证据绑定。它支持 **Python 3.10 及以上**，无需额外 Python 依赖；原公开验证环境为 Linux / Python 3.13.5。

```bash
git clone https://github.com/ian-721/ados.git
cd ados
python tools/ados.py demo
python -m unittest discover -s tests -v
python tools/ados.py validate-binding examples/objectives/minimal-objective.json examples/evidence/minimal-evidence.json
```

按系统环境使用 `python3`。演示预期为 `Result: 14/14 expected outcomes`。该工具检查提供的记录，执行系统与 verifier 提供对应身份和产物证据。详见[工具命令](docs/CONTRACT_KIT.md)和[演示输出](docs/DEMO.md)。

## 研究与合作

ADOS 由独立 AI 研究者与研究工程师 **Yanyang（Ian）Zhao** 创建。项目属于 WSEOM 研究议程——*What Should Exist Outside the Model?*，研究外部支持、验证与授权机制如何影响 Agent 行为和任务交付。

AI4Science 是应用方向之一，包括本地数据分析、计算作业，以及与既有实验室系统连接的工作流。合作从具体任务、现有系统、成果检查方式和人的协调负担出发，通过与原工作流比较来确定工程优先级。

[GitHub](https://github.com/ian-721) · [LinkedIn](https://www.linkedin.com/in/yanyang-zhao/) · [ORCID](https://orcid.org/0009-0000-7190-4574) · [WSEOM 议程](https://doi.org/10.5281/zenodo.22992066) · [研究议题](docs/RESEARCH.md) · [参与贡献](CONTRIBUTING.md)

代码与文档采用 [Apache-2.0](LICENSE)，说明见 [NOTICE](NOTICE)。外部链接材料保留各自条款。引用本项目请使用 [CITATION.cff](CITATION.cff) 并记录所用提交；研究议程单独引用。
