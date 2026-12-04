# ADOS Local — 治理运行时与原型源码

阶段 2 在同一 `npm.cmd run governance` 入口新增 **6：真实测量数据校准**。选择 CSV 仅在本地生成内容绑定快照；明确批准任务卡后，才允许一次 OLS 科学 effect 及最多四次模型发送。接口保持提供方中立，本次采用已有官方 DeepSeek 配置。确切代码、验证、真实调用与体验状态以[阶段 2 唯一实施报告](docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md)为准；Owner 体验验收仍待完成。

最短体验：在 `I:\ados-p2\prototype\ados-local` 运行 `npm.cmd run governance`，选择 **6**，CSV 与需求可按回车采用公开 Norris 数据；核对披露卡后明确批准。正常两次模型调用生成数值、逐行残差、图表、独立检查及单独标记的模型解释。凭据沿用本机 `DEEPSEEK_API_KEY`，不要粘进任务说明。查看不代表接受，最后仍需 Owner 明确接受。旧任务事实和 pins 保留，继续旧任务须用原固定构建。

[English](README.md) · [ADOS 总览](../../README.zh-CN.md) · [当前状态](../../docs/STATUS.md) · [已实现架构](docs/GOVERNANCE_ARCHITECTURE_V0.1.md) · [实施报告](docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md)

**Governed Proposals v0.2 已通过 Owner 首阶段体验验收，沿用同一本地治理入口。** 它分别表达能力、许可、交付要求和计划，让 `builtin_template` 提案进入已有确定性准入、SQLite 账本、真实 worker 和独立 verifier。旧 v0.1 委托保持原义。Owner 于 2026 年 12 月 4 日完成真实本地体验验收并批准 PR #4 合并，详见唯一实施报告第 11 节。自动化控制仍明确标记 `SYNTHETIC_CONTROL`，不能替 Owner 接受成果，也不代表真实模型或 Agent 集成。

本次实际环境、检查和证据以[首阶段唯一实施报告](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md)为准。上方 v0.1 实施报告保留历史意义。

本目录也保留较早的 ADOS Local 编译器、浏览器扩展、Windows Native Host、执行／Forge adapter、测试和九份固定协议快照。这些路径有各自的固定环境与证据边界。新的终端治理检查不代表已经完成 Chrome、Codex 或 Forge 的实时集成验证。

源码发行不包含私有 Git 历史、真实任务／批准记录、设备秘密、凭据或运行数据库。原发布与依赖审查保留为[历史证据](review/OWNER_REVIEW.md)；本轮治理验证见实施报告。

## 当前入口实际做什么

| Profile | 实际工作 | 范围与限制 |
| --- | --- | --- |
| 合成信号分析 | 读取固定 A/B CSV，执行含截距的 OLS，生成 JSON／SVG／HTML，并独立检查参数与残差。 | 最多两个逻辑效果，每个所选资源一个。计算真实、数据合成；不调用模型、远程集群或仪器。 |
| 一次性 Git 修复 | 批准后创建本地 Git fixture，执行一次固定“减法改加法”，运行独立的正数／负数／零测试，并生成真实 diff。 | 一个逻辑效果；无 remote，不继承用户 Git hooks／配置，不生成任意补丁，也不访问生产仓库。 |

一次批准授予卡片展示的固定范围，初始有效期为 **60 分钟**。协调器仍会对每个动作检查当前权限，范围内的下一步无需重复索批。限制可以移除范围或降低效果次数上限；恢复不能延长期限、返还已消耗额度、扩大委托或复活已取消的任务。

额度计算的是**逻辑业务效果次数**，不是货币、CPU 时间或 OS 资源上限。产物通过独立检查、成为候选后，仍可处于待验收状态。worker 输出与测试通过都不是 Owner 决定。

当前信任边界是受信的本地 OS 用户与宿主。worker 接收固定请求，不持有 Owner 终端或治理数据库句柄。这不是隔离同一用户下任意代码的 OS 沙箱。本入口尚未实现一般 IAM、开放式模型 Agent、自然语言权限语义编译器或远程执行 adapter。

## 运行离线原型

使用 **Node 22.23.1**、npm **10.9.x** 和 Git。协调器会检查 Node 精确版本。`better-sqlite3@12.11.1` 是唯一原生扩展，必须安装匹配的官方预编译包；没有兼容包就停止，不以本地 `node-gyp` 编译或修改固定依赖文件来绕过安装要求。

在本目录的 Linux 终端运行：

```bash
npm ci --ignore-scripts
cd node_modules/better-sqlite3
node ../prebuild-install/bin.js
cd ../..
npm run governance
```

或在 PowerShell 运行：

```powershell
npm.cmd ci --ignore-scripts
Push-Location node_modules/better-sqlite3
node ../prebuild-install/bin.js
Pop-Location
npm.cmd run governance
```

上一条成功后再运行下一条。单独调用 `prebuild-install` 不会退回本地原生编译。`npm ci --ignore-scripts` 避免执行依赖安装钩子。保留 `package.json`、`package-lock.json` 和 `.node-version` 原样。

使用干净检出与新的 `.ados-local/` 数据。不要复制私有安装的数据库、设备密钥或批准记录。治理入口不需要 Native Host 注册、API Key、模型、浏览器扩展或服务器。当前实际控制台使用中文，两份 README 中的命令词相同。

### 新 v0.2：先选择想要的交付

菜单 **1** 提供 **1 仅 A／2 仅 B／3 A 和 B**；菜单 **2** 直接展示固定软件修复建议，不重复输入路径。普通草稿按交付生成三个独立的初始集合，后续互不联动。信号即使只选 A，额度仍如实显示为 **2 次逻辑效果**。

信号目标菜单选 **a**，或未批准卡片选 **调整／高级设置**，可分别配置：

1. **允许新增的操作**，例如 `A,B`。
2. **必须交付的成果**，例如 `A`。
3. **计划顺序**，例如 `A`；`-` 表示空计划。

Enter 只采用明确显示的配置默认值，输入错误会原地重问并保留前面的选择；`back` 放弃未确认输入，`q` 退出。资源列表可用序号或精确标识，不接受任意路径、shell 或 JSON。阅读完整授权卡片后明确选 **批准并开始** 或输入 `approve`，才授予 60 分钟的所示许可并启动当前计划。回车、采用默认值、查看和返回都不是批准或接受。未批准草稿的高级调整会保留旧草稿并创建新的未批准草稿。

默认反馈只显示交付、执行、验收和阻塞；`inspect` 提供完整详情。数字操作绑定刚展示的卡片，过期则刷新并要求重新选择。后台状态有更新后，按回车显示当前操作。`new`／`list`／`menu` 会关闭新增业务、等待当前观察并结束旧任务会话，然后在同一程序内新建、选任务或返回主菜单；不代表接受。只有 `q`／`quit`、Ctrl-C 或 EOF 才退出整个程序。

EOF／Ctrl-C 在等待成果页打开时也会立即开始有序关闭准入；已准入工作可完成观察，排队输入不能启动下一任务。离开已批准但未接受的任务时，即使已有候选也暂停新增业务。从未派发的原 intent 会显示“尝试恢复未派发动作（重新检查）”，暂停任务显示“恢复原许可并重新检查”。这些入口仍由原守卫决定能否派发，不能重试 RUNNING／DISPATCHING／UNKNOWN；打开本身不派发。

| v0.2 命令 | 效果 |
| --- | --- |
| `approve` / `continue` | 批准并启动当前计划／继续已批准且 OPEN 的当前计划，每项提案仍检查当前权限。 |
| `restrict B` | 预览 `RESTRICT_PERMISSION`：禁止新增 B 拟合，保留 B 交付要求及全部历史。 |
| `restrict quota N` | 预览降低逻辑效果上限；已消耗额度不返还。 |
| `require A` / `require A,B` | 预览 `REVISE_REQUIREMENTS`；不改许可或计划，不自动取消合法在途动作。 |
| `change A` | 预览 `APPLY_CHANGE`：只要求 A，并把当前许可收紧到 A；同一事务内应用。计划不变，历史、消耗和取消义务保留。 |
| `plan A` / `plan A,B` / `plan -` | 预览有序计划修订；不增发许可、不豁免要求。 |
| `confirm` / `discard` | 应用完整预览／放弃预览。过期预览拒绝；应用变更后不自动启动，准备好后使用 `continue`。 |
| `pause` / `resume` / `cancel` | 沿用保守停止／恢复语义；取消请求与真实退出观察分别显示。 |
| `inspect` | 显示当前状态，并从同一 view 写入只读 HTML 成果页。 |
| `report`／查看成果 | 只打开当前任务生成的受管 HTML，不接收任意路径或 URL。打不开时给出完整路径并保留 CLI；查看不授权、不执行。 |
| `new`／`list`／`menu` | 有序关闭当前任务会话后，在同一程序内新建、按序号选任务或返回主菜单。 |
| `accept` / `reject <原因>` | 回读真实产物后决定当前候选；缺件、活动、UNKNOWN 或未结处置义务不会生成可接受的完整候选。 |
| `quit` / Ctrl-C | 有序暂停关闭，不等于验收。 |

许可和要求可以不同；要求存在而当前无权完成是可表达的缺件状态。禁止新增 B 拟合后，已经合法生成的 B 成果仍按固定输入、方法、产物和 verifier 判断能否覆盖要求。A/B 共用整个 CSV，parser 读取并校验全部十行；禁止新增 B 拟合不表示不读取 B 数据。

裸 `change`、`require`、`plan`、`restrict quota` 会引导补齐参数，未确认前不改状态。变更预览中的 `inspect` 显示保存的完整决定，`confirm` 应用原对象。暂停后须明确选“恢复原许可并重新检查”或输入 `resume`，`continue` 不会替你恢复。

成果页先显示当前交付和真实结果，再显示许可／要求／计划概览；限制、来源、历史和技术身份可展开。链接以拟合图、拟合数值、修复文件、实际 diff、测试记录等用途标注。有效接受显示业务关闭；历史接受但产物失效仍明确显示问题。软件页只显示其 fixture 与测试边界，不混入信号 CSV 文案。页面保持静态只读，`inspect` 或“查看成果”生成当前快照。

### 在同一控制台体验 S1–S3

每项场景重新从菜单 1 选 **a 高级**创建委托，S3 不复用已经 restrict B 的 S2 任务。这里运行固定合成数据的真实本地计算。真实 TTY 中的明确选择才生成 Owner 控制；自动化证据始终单独标记 synthetic。

| 场景 | 初始选择：许可／要求／计划 | 操作与结果 |
| --- | --- | --- |
| S1 | `A,B`／`A`／`A` | `approve` 后 A 只执行一次，三种实际产物通过原 verifier，形成覆盖 A 的候选。B 不执行、不算缺件。`inspect` 后打开打印的成果页。 |
| S2 | `A,B`／`A,B`／`A` | `approve` 后等 A 完成。输入 `restrict B`，阅读完整权限差异并 `confirm`。B 要求与缺件保留。输入 `plan A,B`、`confirm`、`continue`，新 B 提案被拒，不能生成完整候选。 |
| S3 | `A,B`／`A,B`／`A` | `approve` 后等 A 完成。输入 `change A`，阅读完整联合差异并 `confirm`。要求与许可同一事务改变，A 可覆盖新要求；原效果和已耗额度继续可见。 |

`accept` 由真实 Owner 看过当前任务候选后自行决定。首阶段实现通过体验验收，不会替今后的任务批准或接受成果；工程测试不提供 Owner 决定。

### 保留 v0.1：批准、控制与检查

选择 **4** 创建旧信号模板，选择 **5** 创建旧软件修复模板。打开已有 v0.1 委托也保持下列旧命令含义。阅读实际展示的目标、输入身份、允许范围、限制和启动后果，再输入 `approve` 记录决定并启动所述本地工作。批准前不会启动业务 worker，也不会创建一次性软件 fixture。

| 命令 | 效果 |
| --- | --- |
| `approve` | 批准当前展示的模板并开始工作。 |
| `continue` | 在仍有效的原许可内继续已经批准且为 OPEN 的委托。 |
| `pause` | 关闭新的业务准入，当前已准入步骤可以完成。 |
| `resume` | 重新检查暂停的委托，在剩余权限内恢复。 |
| `restrict B` | 从信号任务移除 B。未派发的 B 被阻止，运行中的 B 收到停止请求，已完成的 B 保留历史并从新候选排除。 |
| `restrict quota N` | 降低逻辑效果次数上限，不返还已经消耗的额度。 |
| `cancel` | 关闭业务权限并请求终止当前持有的 worker；实际退出与未决状态分别展示。 |
| `inspect` | 刷新当前状态并生成成果快照。 |
| `accept` | 重新检查产物，接受当前展示的候选。 |
| `reject <原因>` | 记录独立的拒绝决定，不自动授权重跑或扩大任务。 |
| `quit` / Ctrl-C | 停止后续启动，对尚未完成的已批准工作有序暂停，按需要等待已准入工作。关闭不等于验收。 |

真实控制要求 stdin 与 stdout 都是 TTY。没有 `--yes` 开关或环境变量自动批准。展示的版本或摘要过期时，系统刷新卡片但不应用本次请求；阅读新卡片后再明确作出决定。

控制台打印实际 HTML 快照路径。打开该文件即可检查数值、图表、修复代码或 diff。它是带时间的只读快照，没有控制按钮、后台刷新或 Web 服务器。`inspect` 会生成更新快照；以前保存的页面可能已过期。

固定拟合通常很快。自动取消场景通过明确标记的 `INJECTED_CHECKPOINT_WAIT` 暂停点暴露竞态；这不代表自然计算时长，也没有测量注意力节省。

### 打开既有委托

在本目录运行：

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

PowerShell 按需使用 `npm.cmd`。`status` 校验并读取已有存储，不执行业务变更或迁移。SQLite 在只读打开已有 WAL 数据库时可能创建 WAL／SHM 锁侧文件；事件与投影内容不变。

`open` 获取写入租约，核对已有证据并展示状态，**不会**自动开始、批准或恢复工作。符合条件的 OPEN 任务使用 `continue`，暂停任务使用 `resume`。菜单选项 3 为真实 Owner 委托提供相同恢复入口；合成验证记录属于检查证据，不进入这个菜单。

许可过期、输入变化或方法变化需要新建委托。既有任务还固定实现身份；升级 worker 或 verifier 不会静默迁移已经批准的任务。

### 文件与恢复边界

治理入口使用一个固定运行目录：

| `.ados-local/governance-v1/` 下的路径 | 用途 |
| --- | --- |
| `state.sqlite` | 治理事件、当前投影、租约与效果身份。 |
| `runs/` | 按委托／效果保存的 worker 输出、回执与 profile 验证产物。 |
| `views/` | 从状态派生的只读 HTML 快照。 |
| `scenario-results.json` | 仅由合成场景套件生成；它是派生证据索引，不是另一份状态真相。 |

存储沿用 `0007_governance_v1.sql` 和 `governance-store/v0.1` 物理格式标记。v0.1/v0.2 对象与事件使用同一账本和投影表，本阶段没有 SQL migration。不会把旧迁移／旧数据库重命名或静默转换为治理存储。已有的无标记／旧数据库会以 `STORE_KIND_MISMATCH` 拒绝。新库首次初始化如果在标记提交前被中断，重新打开也可能按同一错误拒绝。

新程序显式分派 v1/v2 并拒绝未知版本；旧程序不支持 v2 数据，不能假定可随意降级。回退保留完整新账本和产物，用兼容备份及原 pinned 构建处理旧任务。数据库回退不能抹除已经发生的效果；既有任务不会静默 repin。

恢复可以依据绑定完整的回执和独立产物检查认回已完成的逻辑效果，不再次启动 worker。证据缺失或冲突仍然是未决或失败。回执不能证明另一宿主上的旧进程已经退出，本版也不依据历史 PID 安全终止任意孤儿进程。SQLite 提交与 OS worker 创建是两个操作。详见[事务与恢复语义](docs/GOVERNANCE_ARCHITECTURE_V0.1.md)。

## 验证治理实现

除运行依赖外，安装精确的 **Lean 4.36.0** 工具链，不需要第三方 Lean 库。测试优先使用 `ADOS_AUTHORITY_LAKE`，其次使用文档指定的本地 Windows 工具链，再使用 PATH 中的 `lake`。它会检查 Lean 精确版本，不改变全局默认值。详见[形式工具链安装](src/authority/README.md#run)。

在本目录运行：

```bash
npm run verify:governance
```

这是统一验证入口：TypeScript 类型检查／构建、全部离线 Node 测试、真实执行的旧／新 Lean 对照、保留的扩展测试、九份冻结协议快照以及有界合成控制产物。Lean 用于这些证明／差分检查，普通治理任务不需要逐步调用 Lean。

本次已验收实现的精确版本、环境、命令结果、总数、跳过项、实际产物路径和界面检查见[首阶段实施报告](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md)。[v0.1 历史报告](docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md)中的 Windows 运行和 Linux 复现不是本轮结果；未实际运行的平台仍标记未验证。

Lean 证明的是所述顺序授权模型的性质，有限 TypeScript／Lean 一致性支持被检查的案例。两者都不等于证明全部 TypeScript、SQLite、进程创建、领域科学或整个 ADOS 正确。当前授权已经进入真实固定执行链，人的总工作量是否下降仍未实测。

## 源码入口

| 源码 | 职责 |
| --- | --- |
| [授权核心](src/authority/governance.ts)与[严格 wire 解析](src/authority/wire.ts) | 当前权限纯函数、精确逻辑效果识别、限制／恢复与严格 JSON 边界。 |
| [治理协调器](src/coordinator/governance.ts) | 固定输入／实现、受控 worker 启动、观察、恢复与候选形成。 |
| [EventStore](src/storage/event-store.ts)、[reducer](src/governance/storage-reducer.ts)与[记录](src/governance/storage-types.ts) | 持久事件、事务准入、投影、额度、回执与 fencing。 |
| [控制台](src/governance/console.ts)、[view](src/governance/view.ts)与[报告](src/evidence/governance-report.ts) | Owner 命令及共用的只读成果模型。 |
| [Profiles](src/profiles/governance-profiles.ts)、[worker](src/profiles/governance-worker.ts)与[verifier](src/verifiers/governance-profiles.ts) | 两个固定任务及真实产物检查。 |
| [Lean 模型](formal/authority/Governance.lean)与[可执行入口](formal/authority/GovernanceMain.lean) | 小型形式规格与独立执行的场景。 |
| `src/compiler`、`src/capture`、`src/intake` | 保留的选中消息采集、不可信模型输出校验、交付卡片与持久接收。 |
| `src/safety/slice4`、`src/resolver`、旧 coordinator／adapter | 保留的身份／范围检查、固定项目／宿主绑定及 Forge 核对。 |
| `browser-extension`、`native-host`、`scripts` | 保留的 Chrome 侧栏、Native Messaging 与 Windows 注册。 |

## 保留的形式授权示例

[形式授权核心](src/authority/README.md)包含原 TypeScript 起草／发送模拟器、完整邮件内容绑定、Lean 模型／证明与共享场景。在治理扩展前，已经恢复其 13 文件来源包；原邮件示例继续与新运行时分开。严格 JSON 语法检查被共用，但邮件示例没有因此接入真实服务。

使用 `npm run verify:authority` 验证该示例，或使用 `npm run demo:authority` 运行离线演示。它不发送邮件，也不授权历史 Git／Forge 路径。另一个来源是保存的 Owner-first HTML 预览，它影响新成果页的表达；这不等于恢复整个旧 UI 提交及其中的浏览器 stub。

## 既有原型路径与历史证据

Owner 已于 **2026 年 10 月 25 日**批准较早的公开源码候选 `75f5c44a5aa2cd894bd6c62c2efab547255f136d`。[发布前报告](review/OWNER_REVIEW.md)、清单与演示输出保留该候选的证据，包括当时的 OWNER_REVIEW 表述。报告中的“实现字节不变”“发布只修改文档”描述那次历史发行，不描述后来的治理扩展。

历史批准的依赖修复将间接依赖 `fast-uri` 从 `3.1.5` 升至 `3.1.9`。当时干净回归和审计报告零个已知漏洞。这是历史证据，不是当前审计或安全认证。本轮治理工作保留锁文件，没有升级依赖。

### 历史离线命令

`demo:walking-skeleton` 使用假执行器，但执行真实 SQLite 事务和 verifier 进程。它到达 `OWNER_REVIEW` 后，通过明确标记的模拟 T4 验收到达 `DONE`。`.ados-local/evidence/` 中的证据属于合成 fixture，没有真实 Objective 被接受或发布。

其他保留的离线命令是 `demo:duplicate`、`demo:crash-recovery`、`demo:forged-approval`、`demo:false-completion`、`demo:cancel`、`demo:scope-violation`、`demo:invalid-transition`、`demo:storage-integrity`、`demo:storage-rebuild` 和 `demo:storage-backup-restore`。它们是独立的历史演示，不是新的治理入口或治理成果记录。

### Fixture 隔离

`fixtures/public-bindings.json` 提供合成 capture／candidate／request／card 记录及固定摘要预像，不含设备秘密、签名 challenge token 或真实批准。测试使用保留的校验器和生成函数重新计算绑定。Git 风格的合成修订标识只标识 fixture，不代表远端存在相应提交。

较早的绑定版本带有 `-public.1`，刻意区别于私有安装。`fixture.invalid/...` 不连接实时系统，本包不创建 GitHub fixture 仓库。历史 Forge 路径仍要求唯一固定的**私有** fixture 仓；源码公开不授权向公开仓库写入。新的软件治理 profile 则使用无 remote 的一次性本地仓库。

九份协议快照保持原 Git blob 身份。其 manifest 摘要对应 CRLF 检出字节，由 `.gitattributes` 保留；分发归档也须保留这些换行。公开时移除了历史批准／安装元数据，没有改变协议版本或文件摘要。

### Windows 与实时提供方限制

保留的 Native Host 仍仅支持 **Windows x64／Node 22.23.1**，使用 Chrome Native Messaging 与 `HKCU` Registry64。注册拒绝管理员进程、身份碰撞与布局漂移；公开 fixture 使用独立扩展密钥／origin 和 Host 名。

固定安装路径是 `C:\ADOS-Public-Fixture\prototype\ados-local`。`fixtures/public-native-host-manifest.json` 及 launcher 字节已经固定到准入，移动目录会被拒绝。这是 fixture 布局，不是通用安装器。

治理／离线快速体验不应包含 `native:slice3a-register`。它会写当前用户注册表并要求上述 Windows 布局；`native:slice3a-unregister` 是移除入口。新的治理检查没有证明本发行的实际注册或 Chrome → Host 通路可用。

实时编译器／执行器保留精确 Codex 二进制与版本门槛：后期路径使用 `codex-cli 0.147.0-alpha.1.2`，早期路径使用 `0.146.0-alpha.9.2`。本发行没有证明这些二进制的可获得性或行为；未知二进制继续被拒绝。

`demo:gate0a`、`demo:gate0a-card`、`demo:gate0b`、`demo:slice2*`、`demo:slice3b-dispatch/resume`、`demo:slice4-safety-card` 和历史 `reports` 命令**不是离线安装步骤**。它们需要原来的实时环境／证据，部分路径获授权后会写 Git／GitHub。非实时 fixture 引用不会让这些路径自动可运行。`demo:gate0s`／`verify:storage` 保留 Windows 专属二进制门槛。

真实产品 Dogfood、当前 ChatGPT 页面采集、Chrome／Native Host／Codex／Forge 实时交付、通用可移植性与实际减少人工工作量仍未验证。[威胁模型](docs/THREAT_MODEL.md)描述控制意图与边界，不是独立安全认证。

## 许可

纳入本仓库的项目代码与文档适用 [Apache-2.0](../../LICENSE)。依赖保留各自许可，源码发行不捆绑依赖。私有历史、排除记录与外部论文不属于本次许可范围。`package.json` 保留 `private: true`，防止意外发布到 npm。
