# ADOS Local

[English](README.md) · [项目介绍](../../README.zh-CN.md) · [整体架构](../../docs/ARCHITECTURE.md) · [当前状态](../../docs/STATUS.md) · [首阶段报告](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md) · [阶段 2 报告](docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md) · [阶段 3 报告](docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)

**Governed Harness v0.4** 将原生 Codex 接入已有本地治理链路。Codex 通过三个 MCP 工具读取任务、提出已注册操作、取得验证结果；ADOS 在同一协调器和事件账本中管理准入、worker 执行、证据及 Owner 决定。**2026 年 12 月 13 日**，Owner 完成这条真实流程并接受科学候选，已批准合并。离线验证与实际体验见[阶段 3 报告](docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)。

**Governed Real Work v0.3** 保留 CSV／DeepSeek 路径，通过通用模型接口记录模型调用，并单独要求解释轮次。

保留的 **Governed Proposals v0.2** 任务分别记录许可、交付要求与计划。持久保存的 `builtin_template` 提案选择有限操作，协调器将它绑定到具体 action 并跟踪效果。

阶段 1 已通过 Owner 实际体验，于 2026 年 12 月 4 日通过 [PR #4](https://github.com/ian-721/ados/pull/4) 合并。[阶段 2 实施报告](docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md)记录首个真实 DeepSeek 闭环及后续数值、恢复修复，候选待 Owner 体验验收。已有 v0.1–v0.3 委托保持原有语义和 stored binding。

## 可运行任务

| Profile | 工作 | 交付与限制 |
| --- | --- | --- |
| 合成信号分析 | 读取固定 A/B CSV，做含截距的 OLS 线性拟合。 | 独立检查后的 JSON、SVG 和 HTML。最多两个逻辑效果，每个选中资源一次。 |
| 一次性 Git 修复 | 创建本地 Git fixture，执行固定的减法改加法补丁，运行正数、负数和零值测试。 | 修复文件、实际 diff 和独立测试记录。一个逻辑效果；fixture 无 remote，使用隔离的 Git 配置。 |
| 真实 CSV 校准 · 菜单 6 | 为所选 CSV 建立快照，取得 DeepSeek 提案，执行固定 OLS 拟合，再将已验证结果交给模型解释。 | 数值 JSON、逐行残差、图表、HTML、执行／验证记录和独立列出的模型解释。一个科学效果，最多四次模型发送尝试。 |
| 原生 Codex 校准 · 菜单 7 | 接收针对公开 Norris 数据的原生工具提案，执行已有 OLS worker，返回独立验证后的结果。 | 五份科学产物和确定性结果回执。一个科学效果；Codex 管理自己的模型会话。 |

业务许可从批准起有效 **60 分钟**；菜单 6 的任务还在卡片上列出模型使用到期时间。后续每次操作仍经过当前准入检查。收紧可以缩小操作范围或降低效果次数上限；恢复沿用原范围、到期时间和已耗额度。额度衡量逻辑业务效果次数，金额与 CPU 使用量另有含义。

运行时信任本地 OS 用户和宿主。worker 只接收固定请求，不持有 Owner 终端或治理数据库句柄；同一用户下的恶意代码不在这个进程边界的隔离能力内。离线模板使用固定输入和方法；校准任务固定输入快照与方法。菜单 6 还固定模型绑定；菜单 7 使用 Codex 自己的账户和提供方。

## 运行离线原型

使用 **Node 22.23.1**、**npm 10.9.8** 和 Git。协调器检查精确 Node 版本。唯一原生 addon 是 **better-sqlite3 12.11.1**，安装其匹配的官方预编译二进制。支持的安装路径使用冻结依赖和预编译文件，不包含本地原生编译。

在本目录，Linux 执行：

```bash
npm ci --ignore-scripts
cd node_modules/better-sqlite3
node ../prebuild-install/bin.js
cd ../..
npm run governance
```

PowerShell 执行：

```powershell
npm.cmd ci --ignore-scripts
Push-Location node_modules/better-sqlite3
node ../prebuild-install/bin.js
Pop-Location
npm.cmd run governance
```

每条命令成功后再运行下一条。`npm ci --ignore-scripts` 跳过依赖安装钩子，单独运行的 `prebuild-install` 没有编译回退。如果官方预编译文件不可用，停止安装并保留 `package.json`、`package-lock.json` 和 `.node-version`。

使用新检出目录及独立的 `.ados-local/`。其它安装的数据库、设备密钥与批准记录留在原位置。离线任务和已有成果查看无需 API key。执行菜单 **6** 需要在本地进程环境中配置 `DEEPSEEK_API_KEY`。菜单 **7** 需要已安装的 Codex CLI，并在 ADOS 进程内打开临时 loopback MCP 连接。普通任务执行不需要 Lean、浏览器扩展、Native Host 注册或独立服务器。控制台使用中文，下列命令名称与英文文档一致。

### 新建 v0.4：通过原生 Codex 校准

沿用 `npm run governance` 入口，以及已安装 Codex CLI 的现有账户、模型和提供方。

1. 选择 **7：通过 Codex 使用公开 Norris 校准任务**，核对固定公开输入、一次 OLS 操作、五份科学产物和 60 分钟许可。
2. 选择“批准所示任务并打开 Codex 连接”。此时只打开临时 MCP 接口并显示命令，不启动模型请求或 worker。
3. 保持 ADOS 运行，在另一终端执行生成的完整 `codex -C "..."` 命令，处理 Codex 的项目 trust 与工具调用确认。输入：“使用连接的 ADOS 任务完成校准，读取验证结果，解释拟合情况和限制。”
4. Codex 使用 `ados_get_task`、`ados_submit_proposal` 和 `ados_read_result`。ADOS 检查提议的操作，执行一次已有 worker，再独立验证产物。
5. 返回 ADOS，按回车刷新，用 `report` 查看产物，再选择 `accept` 或 `reject`。`q` 有序关闭会话。

科学候选包含 `analysis.json`、`residuals.csv`、`fit.svg`、`residuals.svg` 和 `report.html`，另有执行与验证记录。Codex 的解释保留在原对话中。`pause` 关闭新增 ADOS 准入，已启动 worker 可完成；Codex 自身会话和权限仍由 Codex 管理。`connect` 显示连接命令；`continue` 核对当前条件后继续指定的已保存 source 或未派发 intent。

Owner 于 2026 年 12 月 13 日接受了这条流程。准确范围与证据见[阶段 3 合同](docs/GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.md)及[实施报告](docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)。

### 新建 v0.3：真实 CSV 校准与 DeepSeek

完成上述安装后，继续使用同一个 `npm run governance` 入口，PowerShell 使用 `npm.cmd run governance`。当前配置采用 `deepseek-flash`，端点为 `https://api.deepseek.com/chat/completions`。批准实时任务前，将已有的 `DEEPSEEK_API_KEY` 加载到进程环境中；凭据由 transport 读取，不作为任务说明输入。`DEEPSEEK_MODEL` 和 `DEEPSEEK_BASE_URL` 为可选项，须符合已采用的 [DeepSeek 配置](src/application/model-configuration.ts)。

1. 选择 **6：真实测量数据校准**。输入 CSV 路径，或回车使用随包附带的公开 NIST Norris 数据；输入分析需求，或采用显示的默认值。
2. 核对任务卡中的数据摘要、OLS 方法、输出目录、模型接收方、外发范围、次数上限和到期时间。准备步骤只建立本地快照，不发送模型请求。
3. 选择“批准所示任务与模型披露并开始”或输入 `approve`。第一轮模型提出获准操作，ADOS 检查准入、执行一次本地 worker、核验产物，再让模型解释已验证结果。
4. 用 `report` 查看候选，再明确 `accept` 或 `reject`。查看成果不会新增模型请求，也不代表接受。

该 profile 接受 UTF-8 CSV，表头必须为 `x,y`，包含 3–10,000 个有限数值观测，文件不超过 1 MiB，数值绝对值不超过 1e9。保留全部观测，所选原文件不改写。完整输入与数值规则见[阶段 2 合同](docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md)。

正常闭环使用**两次模型请求和一次科学效果**。每个任务最多四次模型发送尝试，不自动重试或换模型。模型接收用户说明、列含义和单位、格式／范围摘要及已验证结果事实；该上下文不包含完整 CSV 和本地路径。完整候选包含 `analysis.json`、`residuals.csv`、`fit.svg`、`residuals.svg`、`report.html`、执行回执、独立验证记录和单独标识的模型解释。

`pause` 关闭新增模型发送和业务准入；`cancel` 还会请求终止运行中的 worker。解释明确失败后，显式继续会复用成功的 OLS 成果。发送结果为 UNKNOWN 时停止模型循环并保留尝试次数。更换输入或模型需要新任务和重新批准。共用命令为 `approve`、`pause`、`resume`、`continue`、`cancel`、`inspect`、`report`、`accept`、`reject`、`new`、`list`、`menu` 和 `quit`；下文 v0.2 的变更命令适用于模板任务。

[阶段 2 报告](docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md)分别记录真实 DeepSeek 运行、后续离线审查修复和对应构建。原 live 任务保留 stored binding，新任务使用当前安装构建；其它提供方尚未进行实时验证。

### 新建 v0.2：选择交付目标

菜单 **1** 开始信号分析，**1 = A**、**2 = B**、**3 = A 和 B**；菜单 **2** 提出固定软件修复。初始交付选择分别写入要求、计划与请求许可，后续可独立修改。仅选 A 时，信号额度仍为 **2**。

需要分别配置时，在信号目标提示选择 **a**，或在未批准卡片选择“调整／高级设置”：

1. **许可：**允许执行哪些资源的操作，例如 `A,B`。
2. **要求：**必须交付哪些资源的已验证成果，例如 `A`。
3. **计划：**按什么顺序提出操作，例如 `A`；`-` 表示空计划。

回车采用界面显示的配置默认值。输入错误会重问当前字段，保留前面的选择。`back` 放弃未确认输入，`q` 退出。阅读任务卡后，选择“批准并开始”或输入 `approve`，才会启动当前计划。查看、返回或采用默认值时仍待批准；调整未批准草稿会新建另一份未批准草稿，原草稿保留。

任务视图显示交付覆盖、执行、接受状态和阻塞项，`inspect` 查看完整详情。数字操作绑定所显示的状态；后台更新后，旧序号失效，按回车显示当前选项。`new`、`list` 和 `menu` 会先关闭新增业务、等待当前观察并释放协调器，再在程序内导航。

EOF、Ctrl-C 和 `quit` 立即开始有序关闭，包括正在等待报告打开时。已准入工作可完成观察，排队输入不会启动下一任务。离开已批准但未接受的任务会暂停新增业务，接受成果仍须单独执行 `accept`。

| v0.2 命令 | 行为 |
| --- | --- |
| `approve` | 批准所示任务，启动当前计划。 |
| `continue` | 重新检查准入后推进已批准且为 OPEN 的任务。 |
| `restrict B` | 预览权限收紧：禁止新增 B 拟合，保留 B 要求与历史。 |
| `restrict quota N` | 预览更低的逻辑效果上限，保留既有消耗。 |
| `require A` / `require A,B` | 预览交付要求变化，许可与计划不变；在途动作继续受已有控制约束。 |
| `change A` | 预览原子变更：仅要求 A，许可与 A 取交集。计划、历史、额度消耗及取消义务保留。 |
| `plan A` / `plan A,B` / `plan -` | 预览有序计划修订，许可与要求不变。 |
| `confirm` / `discard` | 应用或放弃精确预览；过期预览被拒绝。变更生效后用 `continue` 推进。 |
| `pause` / `resume` | 关闭新增准入／重新检查后在原许可内恢复。 |
| `cancel` | 关闭任务并请求终止 worker，单独显示实际退出观察。 |
| `inspect` | 打印完整状态，生成只读 HTML 快照。 |
| `report` / 查看成果 | 打开当前任务生成的 HTML；失败时显示路径并保留 CLI 会话。 |
| `new` / `list` / `menu` | 关闭当前协调器后，新建任务、选择已有任务或返回主菜单。 |
| `accept` / `reject <原因>` | 产物回读后决定当前候选；缺件或未决执行义务会阻止接受。 |
| `quit` / Ctrl-C / EOF | 有序关闭会话。 |

裸 `change`、`require`、`plan`、`restrict quota` 会先询问参数，再展示预览。在预览中输入 `inspect` 可查看保存的决定。暂停任务须选择“恢复原许可并重新检查”或输入 `resume`；`continue` 用于 OPEN 任务。

缺少执行许可的必交项仍会显示为缺件。禁止进一步执行后，输入、方法、产物和验证仍匹配的历史成果可以覆盖要求。A、B 操作都读取并校验整个十行 CSV；`restrict B` 限制拟合 B，而非禁止读取 B 行。

成果页先显示交付覆盖和实际结果，再列许可、要求与计划。图表、数值、修复、diff 和测试链接按用途命名；来源、限制与技术身份可展开。接受后业务关闭，任务仍可查看。如果已接受产物之后未通过验证，页面保留接受历史，同时显示当前失败。

### 在同一控制台体验 S1–S3

每项场景从菜单 1 选择 **a** 新建任务，S3 与 S2 独立。worker 对固定合成输入执行真实本地计算；自动测试控制标记为 `SYNTHETIC_CONTROL`，终端明确选择使用本地 Owner 通道。

| 场景 | 许可／要求／计划 | 操作与预期结果 |
| --- | --- | --- |
| S1 | `A,B`／`A`／`A` | `approve`；A 执行一次，三种产物通过验证并覆盖任务。B 不执行，也不列为缺件。查看成果页。 |
| S2 | `A,B`／`A,B`／`A` | 批准并等 A 完成。输入 `restrict B`，核对后 `confirm`。B 仍缺件。应用 `plan A,B` 后 `continue`：B 提案被拒，任务仍不完整。 |
| S3 | `A,B`／`A,B`／`A` | 批准并等 A 完成。输入 `change A`，核对后 `confirm`。许可和要求同时改变，已有 A 成果覆盖新任务。原效果与消耗仍有记录。 |

查看完整候选后，委托人可以接受或拒绝。[首阶段报告](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md)分别记录自动证据和实际 Owner 体验。

### 保留 v0.1：批准、控制与检查

菜单 **4** 创建 v0.1 信号模板，**5** 创建其软件模板。已有 v0.1 记录按原命令语义处理；批准启动卡片所述工作，包括一次性软件 fixture 的准备。

共用命令为 `approve`、`continue`、`pause`、`resume`、`restrict quota N`、`cancel`、`inspect`、`accept`、`reject <原因>` 和 `quit`。**`restrict B` 的含义不同：**v0.1 从范围与新候选中移除 B，阻止未派发的 B，请求终止运行中的 B，并把已完成 B 保留为历史；v0.2 仅收紧许可，交付要求保持不变。

真实 Owner 控制要求 stdin 与 stdout 均为交互 TTY。版本或卡片摘要过期时，系统刷新，让用户依据当前卡片决定。HTML 是带时间的快照，`inspect` 生成最新版本，控制入口在终端。

### 打开已有委托

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

PowerShell 按需使用 `npm.cmd`。`status` 校验并读取已有库，不作业务变更或迁移。SQLite 只读打开 WAL 数据库时可能创建 WAL／SHM 锁侧文件，账本和投影内容保持不变。

v0.3、v0.4 的 `open` 先显示只读历史，不获取写入租约或重新核验产物。选择“进入当前任务操作”后才取得租约并核验证据，此时仍不启动工作。保留的 v0.1/v0.2 `open` 路径在进入时取得租约并核验证据。v0.3 推进须明确使用 `continue`（符合条件的 OPEN 任务）或 `resume`（暂停任务）。v0.4 的 `resume` 恢复原许可但不派发，`continue` 明确推进已保存的工作。菜单 **3** 为真实 Owner 任务提供这些入口，合成测试记录不进入该列表。

如果准入已经提交，而首次派发受阻或中断，“尝试恢复未派发动作（重新检查）”会在核对当前许可后，尝试派发原 `INTENT_RECORDED` effect，保留原效果身份及预留额度。暂停任务使用“恢复原许可并重新检查”。重开或重复提交提案只认回已有记录；`DISPATCHING`、`RUNNING` 和 `UNKNOWN` 效果不进入首次派发恢复路径。

v0.3 在提案来源已经提交后发生中断，显式继续会复用原 source、模型 call 和时间戳。只缺少解释时，也会复用已完成的科学成果。仅打开任务不会发送模型请求或派发 worker。

许可过期、输入或方法变化需要新建委托。任务还固定实现身份，旧任务应使用原兼容构建继续，不修改其 stored binding。

### 文件与恢复

v0.1–v0.3 任务使用 `.ados-local/governance-v1/`；菜单 7 的 v0.4 任务使用 `.ados-local/governance-phase3/`。两者使用同一存储实现：

| 路径 | 用途 |
| --- | --- |
| `state.sqlite` | 事件、投影、租约与效果身份。 |
| `inputs/` | v0.3/v0.4 任务的内容绑定 CSV 快照。 |
| `model-evidence/` | v0.3 的确切请求正文、完整响应或已记录的响应前缀。 |
| `connections/` | v0.4 临时 Codex 项目配置；关闭连接时移除未被用户修改的生成配置。 |
| `runs/` | 每个任务／效果的 worker 输出、回执与验证产物。 |
| `views/` | 生成的只读 HTML 快照。 |
| `scenario-results.json` | 合成场景套件生成的派生索引。 |

物理格式为 `governance-store/v0.1`，由 `0007_governance_v1.sql` 初始化。v0.1–v0.4 记录使用这些表，由显式记录／事件版本决定语义；阶段 1–3 均未新增 SQL migration。无标记或不属于此格式的数据库以 `STORE_KIND_MISMATCH` 拒绝，首次初始化在标记提交前中断也可能产生该错误。

当前程序明确分派 v1/v2/v3/v4，拒绝未知版本；旧构建拒绝其不支持的记录版本。恢复旧任务时，保留完整账本和产物，使用兼容备份与原构建。恢复数据库不会撤销外部已经发生的效果。

恢复通过绑定回执和独立产物检查认回已完成效果；缺少或冲突的证据保持未决或失败。SQLite 提交与 OS 进程创建是独立操作，历史 PID 本身不足以确认或终止孤儿 worker。[运行时架构](docs/GOVERNANCE_ARCHITECTURE_V0.1.md)详述这些事务与观察边界。

## 验证治理实现

在运行依赖之外安装 **Lean 4.36.0**。测试依次寻找 `ADOS_AUTHORITY_LAKE`、文档中的本地 Windows 工具链、PATH 中的 `lake`，要求精确版本，无需第三方 Lean 库。详见[形式工具链安装](src/authority/README.md#run)。

```bash
npm run verify:governance
```

该入口运行 TypeScript 类型检查和构建、离线 Node 测试、实际执行的 TypeScript/Lean 对照、扩展测试、九份协议快照检查，以及产生真实产物的合成控制场景。普通治理任务不调用 Lean。

[阶段 3 报告](docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)记录原生 Codex 实现、调用身份修复、真实 Owner 验收及验证范围：Windows 主测试 384 项、Linux 受影响测试 24 项，并单独标明独立审查的重跑结果。[阶段 2 报告](docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md)记录 CSV／模型实现、真实调用证据及审查修复；[首阶段报告](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md)保留原验证版本和已验收体验。更早的 Windows、Linux 检查保留在 [v0.1 报告](docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md)，各报告标明构建和实际验证范围。常规测试入口使用离线模型 fixture，不产生付费模型调用。

形式证明覆盖所述顺序授权模型，共享可执行场景比较指定的 TypeScript/Lean 行为。存储、进程与科学结果另有测试和检查。取消测试通过标记为 `INJECTED_CHECKPOINT_WAIT` 的暂停点，让短时 worker 的竞态能够被观察。

## 源码地图

| 源码 | 职责 |
| --- | --- |
| [授权核心](src/authority/governance.ts)、[wire 解析](src/authority/wire.ts) | 当前许可检查、精确效果识别与严格 JSON 解析。 |
| [协调器](src/coordinator/governance.ts) | 输入／实现绑定、受控模型调用、worker 派发、观察、恢复与候选。 |
| [应用端口](src/application/governed-task.ts)、[Owner context](src/application/owner-context.ts) | 任务准备、只读查看，以及绑定身份和版本的决定。 |
| [模型接口](src/cognition/provider.ts)、[DeepSeek 适配器](src/cognition/providers/deepseek.ts)、[transport](src/cognition/transport.ts) | 受限上下文编码、受控发送、响应证据与严格提案解析。 |
| [EventStore](src/storage/event-store.ts)、[v1 reducer](src/governance/storage-reducer.ts)、[v2 reducer](src/governance/v2-reducer.ts)、[v3 reducer](src/governance/v3-reducer.ts) | 持久事件、事务准入、投影、额度、回执与 fencing。 |
| [v2 类型](src/governance/v2-types.ts)、[覆盖](src/governance/v2-coverage.ts)、[版本分派](src/governance/version-dispatcher.ts) | 独立计划、许可与要求语义，按版本重放。 |
| [控制台](src/governance/console.ts)、[v2 view](src/governance/v2-view.ts)、[v2 报告](src/evidence/governance-v2-report.ts) | Owner 交互与共用成果投影。 |
| [Profile](src/profiles/governance-profiles.ts)、[worker](src/profiles/governance-worker.ts)、[verifier](src/verifiers/governance-profiles.ts) | 保留的固定任务及产物检查。 |
| [校准准备](src/compiler/calibration-task.ts)、[profile](src/profiles/calibration/index.ts)、[verifier](src/verifiers/calibration.ts) | CSV 快照、OLS 产物和独立数值验证。 |
| [Lean 模型](formal/authority/Governance.lean)、[可执行入口](formal/authority/GovernanceMain.lean) | 形式策略与独立执行的共享场景。 |
| `src/compiler`、`src/capture`、`src/intake` | 早期选中消息采集、模型输出验证、交付卡片与持久接收。 |
| `src/safety/slice4`、`src/resolver`、早期 coordinator/adapter | 早期身份、范围、项目绑定与 Forge 核对。 |
| `browser-extension`、`native-host`、`scripts` | Chrome 侧栏、Native Messaging 与 Windows 注册。 |

## 形式授权示例

[授权示例](src/authority/README.md)包含内存中的起草／发送模拟器、精确邮件内容许可、Lean 证明与共享场景，展示单次使用许可、到期、撤销和恢复。`npm run verify:authority` 验证该示例，`npm run demo:authority` 运行离线演示。治理运行时共用严格 JSON 解析，并有自己的策略模块。

## 早期集成实验

仓库保留原编译器、浏览器扩展、Windows Native Host 和 Forge 适配器供后续开发，它们有独立于治理快速安装的环境与实时提供方要求。

[历史审阅](review/OWNER_REVIEW.md)记录了 2026 年 10 月 25 日接受的候选 `75f5c44a5aa2cd894bd6c62c2efab547255f136d`。其依赖审阅包含 `fast-uri` 从 3.1.5 到 3.1.9 的间接依赖更新。历史结果仍归属于该候选与环境。

### 离线演示与 fixture

`demo:walking-skeleton` 用假执行器运行真实 SQLite 事务与 verifier 进程，再模拟 T4 接受。[保存的输出](docs/OWNER_DEMO.md)与 `.ados-local/evidence/` 产物归属于该合成场景。其它保留的离线演示覆盖重复操作、崩溃恢复、伪造批准、虚假完成、取消、范围及状态转换越界、存储完整性、重建和备份恢复。

`fixtures/public-bindings.json` 提供合成 capture、candidate、request 和 card 记录及可重算摘要，测试重新生成对应绑定。`fixture.invalid/...` 与 Git 风格的合成修订标识指向 fixture 数据；早期 `-public.1` 绑定区分公开 fixture 与私有安装。历史 Forge 路径要求其精确私有 fixture 仓库，当前软件 profile 则创建无 remote 的本地仓库。

九份协议快照保留原 Git blob 身份。manifest 摘要对应 CRLF 检出字节，由 `.gitattributes` 维持；分发归档须保留这些换行。源码包不包含运行数据库、凭据、设备秘密、私有历史或真实批准记录。

### Windows 与实时提供方环境

| 保留路径 | 所需环境 |
| --- | --- |
| Native Host | Windows x64、Node 22.23.1、Chrome Native Messaging 与 `HKCU` Registry64。注册会拒绝管理员进程、身份冲突和布局变化。 |
| 公开 Native Host fixture | 精确路径 `C:\ADOS-Public-Fixture\prototype\ados-local`，固定 `fixtures/public-native-host-manifest.json` 与 launcher 字节，独立扩展 key/origin 和 host 名。 |
| 后期 Codex 编译／执行器 | 精确 `codex-cli 0.147.0-alpha.1.2` 二进制与版本门槛。 |
| 早期 Codex 路径 | 精确 `codex-cli 0.146.0-alpha.9.2` 二进制与版本门槛。 |

`native:slice3a-register` 会写当前用户注册表并要求上述固定布局，`native:slice3a-unregister` 移除注册；仅在 Native Host 集成工作中使用。

`demo:gate0a`、`demo:gate0a-card`、`demo:gate0b`、`demo:slice2*`、`demo:slice3b-dispatch/resume`、`demo:slice4-safety-card` 和历史 `reports` 命令需要原实时环境及证据，其中部分会执行获准的 Git/GitHub 写入。`demo:gate0s` 与 `verify:storage` 保留 Windows 二进制门槛。治理测试不运行这些实时路径，其源码与历史证据见[威胁模型](docs/THREAT_MODEL.md)。

## 许可

项目代码与文档采用 [Apache-2.0](../../LICENSE)。依赖与外部出版物保留各自许可，源码发行不包含依赖二进制或私有记录。`package.json` 保留 `private: true`，防止意外发布至 npm。
