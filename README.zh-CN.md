# Agentic Delivery OS（ADOS）

*面向 AI 编排、执行治理与可靠任务委托的通用基座。*

[English](README.md) · [整体架构](docs/ARCHITECTURE.md) · [运行原型](#运行-governed-local-work) · [实现与验证](docs/STATUS.md)

ADOS 在建设一个通用的授权与执行治理基座，用于管理交给 AI 的持续任务。人确定目标、允许的操作和交付要求；系统保存这些决定，在执行过程中检查每次行动，并将实际结果关联到同一项委托。项目希望减少重复确认、状态追踪和失败后的重新组织，让人把精力留给需要判断的选择。

这套设计围绕委托、授权、执行、恢复和成果展开，可以作为软件、数据、业务工具及设备工作流的共同基础。各类任务如何表达操作、怎样连接实际系统、如何检查结果，由相应领域规则和适配器承担。不同机构和部署环境还需要各自的身份、凭证和组织策略。

目前仓库提供一个可运行的本地原型 **Governed Local Work v0.1**，通过合成数据分析和一次性代码修复两个固定任务，连接授权检查、任务控制、执行记录、结果验证和成果审阅。真实 Agent、其他领域与外部执行系统的接入，以及自适应委托，都在这条基础上继续设计和验证。

## 一项委托怎样持续推进

一项委托可能是修改代码、处理一批数据、整理业务记录，或运行一组设备操作。工作往往经过多个步骤：准备输入、选择方案、调用工具、等待结果，再检查交付。期间，人可能收紧范围、暂停工作，执行进程也可能意外退出。

接着推进之前，系统需要弄清哪些操作还允许执行、哪些工作已经发生、哪些结果仍然适用，以及什么事实尚未确认。若这些信息只散落在聊天记录和工具日志里，人就要反复核对并重新解释要求。

ADOS 将这项工作保存为一份有版本的委托。批准范围、后续变更、实际执行和成果验收各有明确记录。每次行动都依据当前许可检查；恢复时先核对已经发生的事实，再决定如何继续。任务范围内的连续工作可以由系统推进，改变范围和接受成果的决定保留给委托人。

例如，取消一次尚未发布的内容修改，与停止已经运行的设备，需要不同的具体操作；两者都需要区分“提出了停止要求”与“确认了停止结果”。共同核心保存这类关系，领域实现说明怎样取得相应事实。

## 架构如何分工

模型或既有工作流负责提出计划与行动。授权核心依据明确规则检查执行者、资源、输入、有效期和额度；协调器将获准行动交给执行工具，并跟踪结果。事务账本保存许可与执行记录，使中断后的工作能够从已知状态继续。

领域规则让这些对象具有业务含义。下表说明拟议接入时需要分别处理的内容，而非当前已经支持的领域清单。

| 任务类型 | 领域规则与适配需要说明什么 |
| --- | --- |
| 软件与内容工作 | 允许修改的文件、版本和发布范围，以及测试或审阅要求。 |
| 数据工作 | 输入版本、处理方法、数据外发边界及结果检查。 |
| 业务工具 | 账号与记录身份、允许写入的字段、金额或次数限制，以及撤销和对账方式。 |
| 设备与计算作业 | 操作条件、后端作业身份、停止方式、资源计量及设备保护要求。 |

执行适配负责提交、查询、取消和结果回读，按后端实际能力报告状态。个人本地使用、团队协作和远程服务还需要不同的身份与凭证安排。接入时，已有平台的访问权限和组织规则共同限制有效许可；ADOS 保存任务所需的关联，原系统继续提供其业务事实。

```mermaid
flowchart TD
    Human["委托人：批准范围、调整任务、验收"] --> Core["授权核心与协调器"]
    Agent["Agent 或工作流：提出行动"] --> Core
    Adaptive["自适应委托：准备建议、安排询问"] -.-> Human
    Core --> Ledger["事务账本：许可与执行记录"]
    Core --> Domain["领域规则与执行适配"]
    Domain --> Backend["本地程序、业务系统或设备"]
    Backend --> Verify["状态观察与成果检查"]
    Verify --> Core
```

图中是整体设计的责任分工。当前原型运行本地终端与两个固定执行程序；真实 Agent、外部后端和自适应委托仍是后续接入工作。详细接口与实现状态见[整体架构报告](docs/ARCHITECTURE.md)。

许可可以覆盖一组有界操作，也可以绑定一个具体行动。前者适合连续的数据处理或代码修改；后者适合需要确认完整内容的发送、发布等操作。当前治理原型实现固定模板的范围许可，保留的形式授权示例则演示完整邮件内容的精确批准与模拟发送。

## 自适应委托：更好地准备人的决定

即使执行边界已经清楚，理解任务、配置权限和处理例外仍会消耗人的注意力。下一步设计是在现有治理机制之上，帮助人准备三类决定：

- **授权建议。** 根据当前任务和明确偏好，整理允许的操作、资源限制及需要单独批准的事项。
- **介入建议。** 当任务出现重要选择或可能导致返工的分歧时，提前准备选项及其后果。
- **询问时机。** 将适合一起处理的问题集中呈现，同时及时送达必须处理的决定。

这一设计受到 [Modeling Distinct Human Interaction in Web Agents](https://aclanthology.org/2026.findings-emnlp.2029/) 的启发。该研究预测用户何时会介入网页 Agent 的工作；在 ADOS 中，授权候选和决策安排是有待检验的进一步应用。

预测结果只形成建议。有效许可仍来自明确批准，执行仍经过确定性检查。系统不能因为预测某人“大概率同意”而扩大权限、隐藏必要批准，或将等待超时解释为同意。委托人明确表达的偏好、历史行为和某次任务的有效授权应分别保存；没有回应不能说明无需介入，旧任务的许可也不会自动转移到新任务。

初期可复用现有事件记录和显式偏好，用简单规则准备候选与提醒，再评估是否需要学习模型。评价应覆盖准备、理解、处理例外和返工的总耗时，以及成果质量和控制效果。这部分目前属于架构设计，尚未进入运行时。

## 当前可以体验什么

| 任务 | 实际执行与交付 |
| --- | --- |
| 合成测量 A/B 分析 | 对固定 CSV 进行线性拟合，生成 JSON、SVG 和 HTML；独立检查参数关系与残差。 |
| 一次性代码修复 | 创建无 remote 的 Git 仓库，执行固定的加法修复，运行独立测试并生成真实 diff。 |

两条路径共用同一授权核心和执行账本。一次批准覆盖当前范围，后续动作逐次检查；运行期间可暂停、收紧、取消和恢复。取消请求与实际退出分别记录，恢复时回读已有产物。符合当前要求的结果形成候选，最后由委托人接受或拒绝。

当前许可有效期为 60 分钟，额度按逻辑业务效果次数计算。收紧只缩小范围；恢复沿用原许可。更换输入或方法、扩大范围、许可过期后继续工作，都需要新建委托。成果页是带时间标记的只读快照，实际控制入口在本地终端。

原型运行于受信的本地用户和宿主环境，执行固定程序，尚未隔离同一系统用户下的恶意代码。这条治理入口还未接入业务平台、远程调度器或设备控制系统。它提供有界恢复与去重，不能保证任意外部服务只执行一次。Lean 用于检查小型授权模型的性质，并与 TypeScript 做有限场景对照；实际运行还依赖数据库、进程和领域验证。具体实现与测试范围集中记录在[治理架构](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md)和[实施报告](prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md)。

此前的 Owner-first 设计延续到终端和成果页的信息组织：先说明目标、范围和操作后果，再展示待决事项与成果。旧授权模型也已保留。仓库中的编译器、浏览器扩展和 Windows Native Host 源码仍可供后续集成参考，其运行条件见[原型说明](prototype/ados-local/README.md)。

## 运行 Governed Local Work

先按[原型安装说明](prototype/ados-local/README.md#run-the-offline-prototype)准备 Node 22.23.1、npm 10.9.x、Git，以及匹配的官方 `better-sqlite3` 预编译二进制。当前终端入口可以离线运行，普通任务不需要模型 API 或 Lean。

在 `prototype/ados-local/` 目录运行：

```bash
npm run governance
```

PowerShell 若受脚本执行策略影响，使用 `npm.cmd run governance`。选择任务、阅读委托卡后输入 `approve`，开始卡片所述的本地工作。控制台会给出成果页路径；检查产物后，输入 `accept` 或 `reject <原因>`。

运行期间可使用 `pause`、`resume`、`restrict quota N` 和 `cancel`；分析任务还可用 `restrict B` 移除 B。暂停允许当前步骤完成，取消会请求终止当前受控程序。重新打开既有委托时：

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

`status` 为只读查询；`open` 核对并展示状态，不自动执行。已获批且开放的任务可用 `continue` 继续，暂停的任务用 `resume`。真实批准要求本地交互终端。

运行验证套件需另外准备 Lean 4.36.0：

```bash
npm run verify:governance
```

自动测试中的控制会标记为 `SYNTHETIC_CONTROL`。工具链、实际测试结果和平台差异见[实施报告](prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md)。

## 接下来的工作

近期重点是把真实请求和 Agent 行动提案接入现有治理路径，优先复用已有编译器，从一项真实、本地、可逆的任务开始。随后选择另一类操作特征不同的真实任务，检验哪些机制可以共用、哪些语义需要留在领域层，再按需求接入外部执行服务。自适应委托先从可解释的建议规则做起，是否采用学习模型由实际使用效果决定。

每次接入都从具体任务判断价值：今天如何执行，哪里需要人反复协调，怎样检查结果，现有系统已经解决了什么。对照应包括原流程和最简单的修补方案，比较工作质量、人的总耗时、运行成本和控制效果，再决定是否需要共同治理机制。

进一步阅读：

- [整体架构报告](docs/ARCHITECTURE.md)：完整设计、自适应委托、领域接入与演进顺序。
- [治理架构](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md)：当前事务、状态、控制和恢复语义。
- [源码入口](prototype/ados-local/src)：[授权核心](prototype/ados-local/src/authority/governance.ts)、[协调器](prototype/ados-local/src/coordinator/governance.ts)、[账本](prototype/ados-local/src/storage/event-store.ts)、[领域验证](prototype/ados-local/src/verifiers/governance-profiles.ts)及 [Lean 模型](prototype/ados-local/formal/authority/Governance.lean)。
- [当前状态](docs/STATUS.md)与[研究议题](docs/RESEARCH.md)。

## 科研应用与合作探索

AI4Science 是重点探索方向之一。化学、物理、生物等领域的数据分析、科学计算和自主实验，可以沿用共同的委托与授权机制，同时由领域实现处理样品身份、方法、单位、设备条件和科学验证。结果检查与解释仍需相应领域知识，设备保护由实际控制系统承担。

一个拟议案例是面向物理所相关工作流，分别考察 VASPilot 的计算任务、MatElab 的实验记录接口，以及 MatRouter 的数据与证据接口。各接口的负责人和实际部署情况需与相应团队确认；当前尚未完成这些集成。具体接入问题与合作方式见[整体架构报告](docs/ARCHITECTURE.md)中的科研案例。

## 记录校验工具包

仓库同时保留 Objective & Evidence Kit，用于检查目标、授权引用、状态转换和证据记录之间的关系。它是 Python 记录校验工具，与上面的可执行治理原型分别使用。

Python 最低版本为 3.10；公开版本记录的验证环境为 Linux / Python 3.13.5。取得源码后无需额外 Python 依赖或联网：

```bash
git clone https://github.com/ian-721/ados.git
cd ados
python tools/ados.py demo
python -m unittest discover -s tests -v
```

使用 `python3` 的系统请相应替换命令。演示的预期结果为 `Result: 14/14 expected outcomes`。工具包会检查记录中的批准与验收引用、任务版本和证据绑定；真实身份、产物内容和外部执行仍须由相应系统确认。

```bash
python tools/ados.py validate-binding examples/objectives/minimal-objective.json examples/evidence/minimal-evidence.json
```

[工具包命令与集成说明](docs/CONTRACT_KIT.md) · [演示输出](docs/DEMO.md)

## 作者、研究与合作

ADOS 由赵焱阳（Yanyang / Ian Zhao）创建。他是一名独立 AI 研究者与研究工程师，关注智能体评价、持续任务交付和模型之外的系统支持。

项目与 WSEOM（What Should Exist Outside the Model?）研究议程相互联系：实际工作提出问题，受控研究检验外部支持、验证和授权机制在什么条件下有效。ADOS 的评估会分别考虑结果质量、证据、资源消耗和人的工作量。

[GitHub](https://github.com/ian-721) · [LinkedIn](https://www.linkedin.com/in/yanyang-zhao/) · [ORCID](https://orcid.org/0009-0000-7190-4574) · [WSEOM 研究议程](https://doi.org/10.5281/zenodo.22992066)

欢迎交流实际工作流、失败案例及可复现的改进。参与方式见 [CONTRIBUTING](CONTRIBUTING.md)。

本仓库的代码和文档采用 [Apache-2.0](LICENSE)，见 [NOTICE](NOTICE)；外链材料保留各自许可。这里是赵焱阳在 `ian-721/ados` 下维护的 ADOS 项目，与其他同名项目没有隶属关系。引用请使用 [CITATION.cff](CITATION.cff) 并记录所用提交，研究议程另行引用。
