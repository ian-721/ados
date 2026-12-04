# ADOS Local

[English](README.md) · [项目介绍](../../README.zh-CN.md) · [整体架构](../../docs/ARCHITECTURE.md) · [当前状态](../../docs/STATUS.md) · [首阶段报告](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md)

**Governed Proposals v0.2** 将本地任务串联为批准、确定性准入、执行、独立验证和 Owner 验收。许可、交付要求与计划分别记录。持久保存的 `builtin_template` 提案选择操作，协调器将它绑定到具体 action，并在 SQLite 中跟踪执行效果。

阶段 1 已通过 Owner 实际体验，于 2026 年 12 月 4 日通过 [PR #4](https://github.com/ian-721/ados/pull/4) 合并。下一项已批准实现的工作，是通过通用接口接入真实 CSV 任务和 DeepSeek。下文说明当前固定模板运行时；已有 v0.1 委托保持原有语义。

## 可运行任务

| Profile | 工作 | 交付与限制 |
| --- | --- | --- |
| 合成信号分析 | 读取固定 A/B CSV，做含截距的 OLS 线性拟合。 | 独立检查后的 JSON、SVG 和 HTML。最多两个逻辑效果，每个选中资源一次。 |
| 一次性 Git 修复 | 创建本地 Git fixture，执行固定的减法改加法补丁，运行正数、负数和零值测试。 | 修复文件、实际 diff 和独立测试记录。一个逻辑效果；fixture 无 remote，使用隔离的 Git 配置。 |

批准授予所示范围 **60 分钟**的许可，后续每次操作仍经过当前准入检查。收紧可以缩小操作范围或降低效果次数上限；恢复沿用原范围、到期时间和已耗额度。额度衡量逻辑业务效果次数，金额与 CPU 使用量另有含义。

运行时信任本地 OS 用户和宿主。worker 只接收固定请求，不持有 Owner 终端或治理数据库句柄；同一用户下的恶意代码不在这个进程边界的隔离能力内。当前任务使用固定输入与方法，模型、远端系统和通用代码执行需要相应 profile 与绑定。

## 运行离线原型

使用 **Node 22.23.1**、**npm 10.9.x** 和 Git。协调器检查精确 Node 版本。唯一原生 addon 是 **better-sqlite3 12.11.1**，安装其匹配的官方预编译二进制。支持的安装路径使用冻结依赖和预编译文件，不包含本地原生编译。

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

使用新检出目录及独立的 `.ados-local/`。其它安装的数据库、设备密钥与批准记录留在原位置。治理命令无需 API key、Lean、浏览器扩展、Native Host 注册或服务器。控制台使用中文，下列命令名称与英文文档一致。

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

`open` 获取写入租约，核对已有证据并展示任务。推进须明确使用 `continue`（符合条件的 OPEN 任务）或 `resume`（暂停任务）。菜单 **3** 为真实 Owner 任务提供此入口，合成测试记录不进入该列表。

如果准入已经提交，而首次派发受阻或中断，“尝试恢复未派发动作（重新检查）”会在核对当前许可后，尝试派发原 `INTENT_RECORDED` effect，保留原效果身份及预留额度。暂停任务使用“恢复原许可并重新检查”。重开或重复提交提案只认回已有记录；`DISPATCHING`、`RUNNING` 和 `UNKNOWN` 效果不进入首次派发恢复路径。

许可过期、输入或方法变化需要新建委托。任务还固定实现身份，旧任务应使用原兼容构建继续，不修改其 stored binding。

### 文件与恢复

治理运行目录为 `.ados-local/governance-v1/`：

| 路径 | 用途 |
| --- | --- |
| `state.sqlite` | 事件、投影、租约与效果身份。 |
| `runs/` | 每个任务／效果的 worker 输出、回执与验证产物。 |
| `views/` | 生成的只读 HTML 快照。 |
| `scenario-results.json` | 合成场景套件生成的派生索引。 |

物理格式为 `governance-store/v0.1`，由 `0007_governance_v1.sql` 初始化。v0.1/v0.2 记录共用这些表，由显式记录／事件版本决定语义；阶段 1 无 SQL migration。无标记或不属于此格式的数据库以 `STORE_KIND_MISMATCH` 拒绝，首次初始化在标记提交前中断也可能产生该错误。

当前程序明确分派 v1/v2，拒绝未知版本；旧构建拒绝 v2 事件。恢复旧任务时，保留完整账本和产物，使用兼容备份与原构建。恢复数据库不会撤销外部已经发生的效果。

恢复通过绑定回执和独立产物检查认回已完成效果；缺少或冲突的证据保持未决或失败。SQLite 提交与 OS 进程创建是独立操作，历史 PID 本身不足以确认或终止孤儿 worker。[运行时架构](docs/GOVERNANCE_ARCHITECTURE_V0.1.md)详述这些事务与观察边界。

## 验证治理实现

在运行依赖之外安装 **Lean 4.36.0**。测试依次寻找 `ADOS_AUTHORITY_LAKE`、文档中的本地 Windows 工具链、PATH 中的 `lake`，要求精确版本，无需第三方 Lean 库。详见[形式工具链安装](src/authority/README.md#run)。

```bash
npm run verify:governance
```

该入口运行 TypeScript 类型检查和构建、离线 Node 测试、实际执行的 TypeScript/Lean 对照、扩展测试、九份协议快照检查，以及产生真实产物的合成控制场景。普通治理任务不调用 Lean。

[首阶段报告](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md)记录已验证代码、环境、结果、产物与界面检查。更早的 Windows、Linux 检查保留在 [v0.1 报告](docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md)，各报告标明平台实际执行的项目。

形式证明覆盖所述顺序授权模型，共享可执行场景比较指定的 TypeScript/Lean 行为。存储、进程与科学结果另有测试和检查。取消测试通过标记为 `INJECTED_CHECKPOINT_WAIT` 的暂停点，让短时 worker 的竞态能够被观察。

## 源码地图

| 源码 | 职责 |
| --- | --- |
| [授权核心](src/authority/governance.ts)、[wire 解析](src/authority/wire.ts) | 当前许可检查、精确效果识别与严格 JSON 解析。 |
| [协调器](src/coordinator/governance.ts) | 输入／实现绑定、worker 派发、观察、恢复与候选。 |
| [EventStore](src/storage/event-store.ts)、[v1 reducer](src/governance/storage-reducer.ts)、[v2 reducer](src/governance/v2-reducer.ts) | 持久事件、事务准入、投影、额度、回执与 fencing。 |
| [v2 类型](src/governance/v2-types.ts)、[覆盖](src/governance/v2-coverage.ts)、[版本分派](src/governance/version-dispatcher.ts) | 独立计划、许可与要求语义，按版本重放。 |
| [控制台](src/governance/console.ts)、[v2 view](src/governance/v2-view.ts)、[v2 报告](src/evidence/governance-v2-report.ts) | Owner 交互与共用成果投影。 |
| [Profile](src/profiles/governance-profiles.ts)、[worker](src/profiles/governance-worker.ts)、[verifier](src/verifiers/governance-profiles.ts) | 固定任务及产物检查。 |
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
