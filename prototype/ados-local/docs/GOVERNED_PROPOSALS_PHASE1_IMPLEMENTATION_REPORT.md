# ADOS 首阶段实施报告

**唯一权威实施报告 · 更新于 2026-12-04（Asia/Shanghai）**

`ADOS-GOVERNED-PROPOSALS-PHASE1` / `1.0` **已通过 Owner 首阶段体验验收，Owner 于 2026-12-04 明确批准 [PR #4](https://github.com/ian-721/ados/pull/4) 合并**。已验收候选为 `95790e2b185b08e9dfba5ec44b590e3ed44c2d51`，Windows 完整验证覆盖代码提交 `22c6192c8f5169f76f0862b5dc96b6e55701f78d`。独立 Linux 相关检查、真实 Windows 终端／桌面成果页体验及批准范围见**第 11 节**。合并状态与最终提交以 PR 和远端 main 为准；未创建发行版，不启动阶段 2。

第 1–10 节保留各轮的历史事实、提交及证据，其中“本轮”、`PENDING` 和 `NOT RUN` 指各自当时的执行轮次，不能替代第 11 节的最新结果。第 6 节为菜单步骤。单个任务的 ACCEPTED 事实与首阶段实现验收分别记录；实现验收不会替今后的任务批准或接受成果。

## 1. 授权、来源与确切实现

Owner 在实施消息中明确授权 IMPLEMENT、合同内测试、本地提交、专用分支推送和待审阅 PR；合同首部 PLAN 是成文时状态，本次没有重复索取授权。

| 项目 | 实际值 |
| --- | --- |
| 仓库 / origin | `https://github.com/ian-721/ados.git` |
| 已合并文档 main | `c923727b20ff4f74837cf55ba138d5a093b2e3a4` |
| 合同来源 commit | `efb3522dc64942388e84980bfa95344aaafcb532` |
| 合同路径 | `docs/contracts/GOVERNED_PROPOSALS_PHASE1.md` |
| 合同 Git blob | `b3fdf0df3a3e536385afca1018856862b348f275` |
| 原始 Git 内容字节数 | `23107` |
| 原始内容 SHA-256 | `f6ecb7aae1cce00424bb0adc464055882afa444b4370e629014e97d8f4114725` |
| exact base / 首次修改代码前 HEAD | `aabd4953cf899ee64ed853053e101f3460fa3a90` |
| 实现分支 | `codex/governed-proposals-phase1` |
| 首轮完整入口／后续测试夹具提交 | `b47a3a555df8ada847ccdf9fbb8f8f19e5d3b216` / `cca0ddbf0d510a08a6c8f9b0d6c752427c81e09c` |
| 本轮独立审查 exact HEAD | `5f5bdb3615d6ef3ed41f42013fb1835db629874a`；开始时分支匹配、工作区干净，无后续变更需要覆盖 |
| 本轮完整权威入口／最终运行时与测试提交 | `a06fa0f5baa841cb14010798b685755e6cc329fc`；运行时、测试与体验说明均已提交后再执行完整入口 |
| 当前实施工作区 | `I:\ados-p1` |
| 原型工作目录 | `I:\ados-p1\prototype\ados-local` |

合同经 `git fetch origin main` 后，使用 `git show <固定commit>:<路径>` 读取。摘要通过 Node `execFileSync` 返回的原始 Buffer 计算，没有用 PowerShell 文本重定向或换行转换后的文本计算摘要。固定 base 中没有合同文件是预期情况，执行基线没有换成 main。main 与 exact base 的差异仅为新增合同文档。

首轮在完整入口通过后补充固定 Git 对象的 LF lockfile 摘要，未修改锁文件或运行时。本轮恢复修复改变 Coordinator 和 EventStore 两个 v2 可信模块，所以重新创建了 S1–S3 和恢复任务；没有更新任何历史 stored binding。新证据的 27 个执行／可信编译模块全部与本轮构建摘要一致，旧七个执行模块及锁文件兼容回归仍通过。最终证据提交只更新本报告、当前状态和派生产物；其交付 HEAD 在 PR 和交付消息中列出。当前候选证据不得与首轮任务的旧实现绑定混用。

初始目录 `I:\IAN\idea\ados` 是旧 main 工作树，另有 `I:\IAN\idea\ados-governed-local-work-v0.1`。本次从 exact base 创建独立 worktree，保留了这两个工作树、分支、原数据及原运行程序。最初新路径为 `I:\IAN\idea\ados-governed-proposals-phase1`；固定软件 profile 在该长路径下遇到 Windows Git `Filename too long`，随后通过 `git worktree move` 将同一个工作区移动到 `I:\ados-p1`，没有新建第二个执行工作区，也没有修改冻结软件模块或全局 Git 设置。

适用父目录与仓库内没有发现 `AGENTS.md`。已读取固定合同、架构、实施计划、CONTRIBUTING、原型 README 和 v0.1 运行时架构。构建、测试和账本均在该独立 worktree。首轮开发中间态的 synthetic 数据完整保留在 `.ados-local/phase1-evidence/development-store-before-final-schema/`；首轮最终场景使用新建的默认库。本轮在该默认库追加新 S1–S3 任务，恢复回归使用本 worktree 中新建的一次性测试库，没有迁移、清空或改写旧任务库。

## 2. 实现内容与冻结边界

新增独立的 v0.2 delegation、requirements、plan、proposal/source、receipt、candidate 和 `governance.v2.*` reducer；显式 dispatcher 与旧 reducer 共同重放原 EventStore。requirements 不从当前 permission 派生，plan 不发放许可。固定 profile 适配器展开包含输入、方法、实际参数、默认值和 verifier 的有限 operation 身份。

模板先保存准确原文及可信主体，再由 `submitProposal(sourceRecordId)` 重新解析、构造原九字段 action、事务准入并走原真实 worker／verifier。相同 operation 使用稳定 effect 身份；已有来源先认回原 effect，不因 plan 修订重发。新语义的可信模块全部纳入独立 binding。

Owner 的权限收紧、要求修订及联合变化使用完整决定对象摘要、当前卡片和 expected revision。联合变化是一笔事件／SQLite 事务；在途取消继续与外部退出观察分开。候选按当前要求及合法已验证历史构造 coverage，保留全部尝试。接受前回读真实产物、输入和实现依据。

同一控制台分别选择能力范围内的许可、要求与计划；变更展示完整差异后由 `confirm` 应用。新结果页和控制台共用 v0.2 view。真实通道仍要求 TTY；没有 synthetic CLI 开关，没有模型接入或成功占位 adapter。

以下内容保持不变：`governance-action/v0.1`、`GovernanceActionScope`、authority 判定；旧 seed/event/receipt/candidate 解释和 RESTRICT；七个旧执行 pins；锁文件、依赖、SQL migration、vendor、Lean 模型及历史报告。旧结果页只导出已有样式与安全链接函数供新页复用，冻结 `governance-renderer.ts` 未改。旧存储快照测试的注入点两行改为新的混合读取方法，原断言和行为期望未变。

[完整接口、wire、摘要与错误码](GOVERNED_PROPOSALS_V0.2.md)；[本轮机器可读证据索引](evidence/governed-proposals-phase1/recovery-fix/manifest.json)；[保留的首轮证据索引](evidence/governed-proposals-phase1/manifest.json)。证据副本是派生输出，不是第二份运行状态或第二份实施报告。

## 3. 实际环境与命令结果

平台为 Windows `win32/x64`，系统 build `10.0.26200`。Node 可执行文件 `C:\Program Files\nodejs\node.exe`，SHA-256 为 `f8d162c0641dcee512132f3bcf8a68169c7ecb852efd8e1a46c9fec5a0f469ed`。

| 工具 | 实测版本 |
| --- | --- |
| Node | `v22.23.1` |
| npm | `10.9.8` |
| TypeScript | `6.0.3`（原锁文件） |
| Git | `2.54.0.windows.1` |
| Lean | `4.36.0`, commit `611c117bfaf7b7ae1cfcf246ce6fba31e8f509e9`, `x86_64-w64-windows-gnu` |
| Python | `3.13.9` |

Lean 使用已有规定版本的二进制：`I:\IAN\idea\ados-governed-local-work-v0.1\prototype\ados-local\.ados-local\toolchains\lean-4.36.0-windows\bin\lake.exe`，由本次进程的 `ADOS_AUTHORITY_LAKE` 指定。仅复用工具链，Lean 构建工作目录仍在新 worktree；没有复制旧数据库或改变全局默认工具链。

| 命令／检查 | 最终结果 |
| --- | --- |
| 首轮 `npm.cmd ci --ignore-scripts` | PASS，原锁文件安装 49 个包；本轮沿用，没有升级或重装依赖。首轮 audit 输出不作为持续安全保证 |
| 首轮在 `node_modules/better-sqlite3` 执行 `node ../prebuild-install/bin.js` | PASS，官方匹配 prebuilt，未使用 node-gyp 回退；本轮复用 |
| 基线 `npm.cmd run build` | PASS，保留编译快照与 pins 摘要；生成真实 v1 RESTRICT fixture |
| 最终 `npm.cmd run typecheck` / `npm.cmd run build` | PASS |
| lockfile LF／CRLF、旧 pins 与混合库兼容回归 | PASS，两项兼容测试已纳入本轮完整入口 |
| 原五个 v2 回归文件及本轮两个 recovery 回归文件 | PASS，原 31 项及新增 18 项均纳入权威入口；新增用例也单独执行 18 pass、0 fail、0 skip |
| **`npm.cmd run verify:governance`** | **PASS，exit 0** |
| 上述入口的全部 Node 测试 | 270 pass、0 fail、0 skip |
| 原 authority 实际 TS／Lean parity | 54 scenarios / 90 request decisions，一致；对应单项测试通过 |
| governance 实际 TS／Lean parity | 36 scenarios / 60 request decisions，状态／额度／效果快照一致；对应单项测试通过 |
| 原浏览器扩展回归 | 20 pass、0 fail、0 skip |
| 冻结合同检查 | 9 份快照及原 fixtures 通过 |
| 原 synthetic 场景验证 | 10 个真实有界场景通过；仍为 synthetic control |
| 首轮 `python tools/ados.py demo`（仓库根） | 14/14 expected outcomes；本轮未重跑，根 Python 未修改 |
| 首轮 `python -m unittest discover -s tests -v`（仓库根） | 30 pass；本轮未重跑 |
| `git diff --check` 及冻结路径差异检查 | PASS，无冻结路径变动 |
| 实际产物摘要、JSON 数值、HTML 本地链接 | PASS；新 S1–S3 和两个恢复案例共 20 份产物、25 个页面资源链接全部存在且摘要对应 |
| 真实 CLI `governance status` 及控制台输出 | PASS，本轮实际查看新 S1 与 S3／恢复快照；首轮 TTY 菜单／三个集合选择通过，本轮未重做 TTY 批准 |
| 已有账本与 stored binding 保留 | PASS；原 125 条事件及 13 个完整任务记录摘要全部未变，账本仅追加新任务事实 |
| 浏览器视觉检查 | **NOT RUN**：工具拒绝本地 `file:` 协议；未绕过、未另建服务 |
| Linux 本次验证 | **NOT RUN**；不沿用历史 Linux 结果 |
| Owner 实际体验／接受 | **PENDING** |

本轮完整权威日志：`.ados-local/phase1-evidence/recovery/verify-governance.log`；退出码文件与日志 SHA-256 见同目录及本轮证据 manifest。原始日志仍保留。执行命令：

```powershell
Set-Location I:\ados-p1\prototype\ados-local
$env:ADOS_AUTHORITY_LAKE='I:\IAN\idea\ados-governed-local-work-v0.1\prototype\ados-local\.ados-local\toolchains\lean-4.36.0-windows\bin\lake.exe'
npm.cmd run verify:governance
```

开发过程中确有失败，均未计入通过：长路径导致固定软件 Git setup 失败（移动本次 worktree 后复测通过）；两处测试误按重复观察条数统计 worker（改为稳定 backend identity 去重）；旧快照测试注入钩子需要随混合读取入口调整；新增 UI 测试的两处 TypeScript delete 类型错误已修复。独立审查还修复了已接受候选重新获取 lease 后丢失、终态新增来源改变候选、直接 submit 尚未观察完毕就关闭数据库的问题，并加入直接回归。最终上述自动检查没有残留失败。

## 4. 合同 T01–T15 结果

| 编号 | 实际检查与结果 |
| --- | --- |
| T01 | PASS：S1 许可 A/B、要求 A、计划 A；一个 A worker，真实 JSON/SVG/HTML 通过原 verifier，coverage 完整。固定软件 profile 同样经提案执行成功。 |
| T02 | PASS：限制 B 后 requirements revision 和 B 项不变，B 新提案拒绝，页面保留缺件且没有完整候选。 |
| T03 | PASS：一笔联合事件改变要求与许可；SQL 故障注入整笔回滚，两连接 stale 冲突不半应用；保留历史 effects／消耗。 |
| T04 | PASS：要求修订不扩 grant，plan 修订不改要求或许可；不支持／越权提案拒绝；删除要求不取消仍合法的在途 B。 |
| T05 | PASS：任务、主体、source kind、plan、digest、重复 key、额外字段、非法 Unicode、类型及长度边界拒绝，不产生业务效果／额度变化。允许保留原始来源审计。 |
| T06 | PASS：来源原文及精确摘要、主体、plan、canonical action digest、effect、观察、verifier 和产物可关联；游离 payload 不能替换来源。 |
| T07 | PASS：同来源／同业务重复认回，旧已关联来源在计划变化后仍认回；key 冲突拒绝；换来源不消除全局 UNKNOWN，不自动重发。 |
| T08 | PASS：实际 exact-base v1 fixture 按旧 RESTRICT／candidate 重放；v2 来源、计划、要求、联合控制与候选重建一致；未知对象／事件版本拒绝。 |
| T09 | PASS：完成 B 后收紧许可，B 历史仍可覆盖同一 requirement；没有 B 成果时仍缺件。 |
| T10 | PASS：stale candidate／receipt、实际产物与输入修改拒绝接受；精确 operation 无变化时复用许可；REJECT 不被计划／来源／暂停恢复悄悄重置；已接受候选正常 reopen 保留。 |
| T11 | PASS：PAUSE、CANCEL、在途取消、失败停止导致 UNKNOWN、真实 host 崩溃后观察、直接提交与 orderly close；已准入但从未派发的 intent 可经显式继续首次派发。打开／重放／来源认回不自动派发；DISPATCHING／RUNNING／UNKNOWN 不重发。 |
| T12 | PASS：两真实进程争最后额度、lease/fencing、dispatch 前及 setup 后最后检查、接受回读继续有效。 |
| T13 | PASS：同一工具链的七个旧编译 JS 和锁文件摘要一致；原 Node 二进制相同；伪造 repin 投影被拒绝，重建恢复原绑定；v2 额外可信模块进入 binding。 |
| T14 | PASS：新程序在单一混合库重放一致；实际基线构建启动混合库报 `GOVERNANCE_EVENT_INVALID`，前后事件账本摘要相同；仅用本次一次性数据库。 |
| T15 | PASS（功能／内容）：同一 CLI 与 HTML 区分能力、许可、要求、计划、来源、实际产物、历史失败及未决状态；生产无 synthetic 批准入口。实际浏览器视觉检查单独 NOT RUN，不能据此声称布局已人工看过。 |

新回归由原 `dist/test/*.test.js` 发现，不新增平行通过标准。未修改 Lean 语义或新增形式证明主张。

## 5. S1–S3 真实证据与阅读方式

以下均为本轮代码构建后新建的任务，使用 **实际 worker／独立 verifier + `builtin_template` 来源 + `SYNTHETIC_CONTROL` 决定**。三者均保持 `OWNER_ACCEPTANCE_PENDING`。A 的固定数据结果均为 `n=5, a=2, b=1, SSE=0`，是合成输入的真实计算，不是新科学结论。首轮任务和成果页仍保留在原目录，未改绑定或复用为本轮候选。

| 场景 | 实际委托与结果 | 可打开证据 |
| --- | --- | --- |
| S1 | `gov:6315a96e-beb0-4981-9284-f77c1fad1329`；permission A/B，plan A，requirements v1 A；只发生 1 个 A effect，完整候选 | [成果页](evidence/governed-proposals-phase1/recovery-fix/S1.html) · [实际控制台快照](evidence/governed-proposals-phase1/recovery-fix/S1-console.txt) |
| S2 | `gov:7529781b-a527-4cdb-9374-ac33ad33e9a3`；permission A，requirements v1 A/B 保留，plan v2 A/B；B 新提案拒绝，只有 A 产物，无候选；有序关闭后 PAUSED | [成果页](evidence/governed-proposals-phase1/recovery-fix/S2.html) · [实际控制台快照](evidence/governed-proposals-phase1/recovery-fix/S2-console.txt) |
| S3 | `gov:89c1226c-2174-4213-b99c-65cfeca09f9b`；独立任务的 permission 与 requirements 原本均 A/B，没有先 restrict；一次 APPLY_CHANGE 同时改为 A，原 A 成果／effect／一次消耗保留，完整候选 | [成果页](evidence/governed-proposals-phase1/recovery-fix/S3.html) · [实际控制台快照](evidence/governed-proposals-phase1/recovery-fix/S3-console.txt) |

成果页“全部实际尝试与产物”提供真实 `result.json`、`chart.svg`、`result.html`、`receipt.json` 链接。每个副本与原 `.ados-local/governance-v1/runs/` 的已验证摘要一致；manifest 记录完整 effect、候选和产物身份。页面是静态快照，不具备审批控件或后台状态。

本轮实际执行 `node dist/src/cli/index.js governance status gov:6315a96e-beb0-4981-9284-f77c1fad1329`，检查四对象、A 覆盖、来源和待接受状态，并检查新 S3 与恢复控制台文本。首轮实际使用 TTY 入口选择菜单 1、permission `A,B`、requirements `A`、plan `A`，核对未批准卡片后 `quit`；该草稿 `gov:835f7a0c-7484-40f1-9540-1396b1fa948c` 原记录完整保留，grant=null、effects=0、receipts=0。它不是 Owner 体验或真实批准，本轮未复做该 TTY 操作。

首轮浏览器自动化拒绝本地 `file:` 页面，理由是 URL policy 只允许 HTTP/HTTPS，未绕过。本轮没有再次尝试浏览器视觉检查；新 HTML 内容及 25 个本地资源引用已检查，像素布局／桌面和窄屏视觉仍为 NOT RUN，留待 Owner 本地打开。

## 6. Owner 体验步骤

在 `I:\ados-p1\prototype\ados-local` 运行 `npm.cmd run governance`。创建自己的新 v0.2 委托，不将 synthetic 场景回执当成自己的批准。

1. **S1**：选 1（信号）→ `a`（高级）；许可 `A,B`，要求 `A`，计划 `A`。读卡片后由 Owner 选择显示的“批准并开始”。检查只执行 A、B 未补做，选择“查看成果”；仅当真实体验接受该当前候选时选择“接受本任务成果”。
2. **S2**：通过“新任务”返回主菜单，选 1 → `a`；许可 `A,B`，要求 `A,B`，计划 `A`；Owner 批准并等 A 完成。输入 `restrict B`，阅读完整差异后 `confirm`；要求 B 和缺件应保留。输入 `plan A,B`、`confirm`、`continue`，观察 B 提案被拒绝且没有完整候选。
3. **S3**：独立新建任务，选 1 → `a`；许可 `A,B`、要求 `A,B`、计划 `A`；Owner 批准并等 A 完成。直接输入 `change A`（也可裸 `change` 后选 A），阅读同一决定中 permission `A,B→A` 与 requirements `A,B→A` 的两项实际差异，再 `confirm`。两项变化应在一次事务中生效，已有 A 不重跑、effect ID 与已耗额度不变，并形成候选。不要使用已在 S2 中 `restrict B` 的任务替代此体验；Owner 检查后自行决定接受。

`inspect` 刷新只读快照；`status <id> --json` 是既有只读入口；`open <id>` 只观察并显示，后续 `continue`／`resume` 仍需明确操作。许可仅 60 分钟；过期执行需新委托，不能为演示续期。A/B 共享整个 CSV，限制 B 拟合不表示不读取 B 数据。

## 7. 兼容、回退与剩余边界

基线构建和真实 v1 fixture 保存在 `.ados-local/phase1-evidence/baseline/`、`v1-fixture/`；可提交的 baseline pins 与原始事件 fixture 位于 `test/fixtures/governance-v2/`。v1 旧 RESTRICT 后 requirements revision=2，历史仍有 A/B，候选仅含 A。新程序按原义重放，未改 stored binding。证据目录的局部 `.gitattributes` 禁止换行转换，保留实际复制产物的准确字节；它不改变源代码、旧数据或冻结导出的属性。

物理 store marker、SQLite 文件、事件链、投影、事务及 lease 保持原格式。旧程序不能处理含 v2 的账本；验证旧程序拒绝的 wrapper 将预期异常记录为内部 exit 42，检查命令自身 exit 0，并比较前后事件账本相同。回退须保留完整新账本与产物，选择兼容备份及原固定构建处理旧任务；不能恢复旧库来抹除已发生效果。

本阶段只覆盖可信本地宿主与同 OS 用户、固定输入／方法的两种 profile。不证明恶意同 UID 隔离、远程身份、任意 orphan 终止、科学普适性、整套 TypeScript/SQLite/OS 正确性或人的注意力节省。真实模型、业务网络调用、开放 shell、通用规划器及阶段 2 均未实现。

**交付状态：自动工程门槛通过，待审阅与本地体验候选；浏览器视觉检查未运行；Owner 接受待定。** 任何 synthetic ACCEPT 测试仅测试状态机，不构成 Owner 接受本次工程或场景成果。

## 8. PR #4 独立审查恢复修复

审查发现：同库甲的 worker 活动时，乙的来源与 INTENT_RECORDED／RESERVED 已提交，但首次 dispatch 被全局活动检查拒绝。旧 v2 驱动遇到 EXISTING 就退出，因而无法推进这个尚未执行的 intent。

修复只在显式 start／continue 中处理当前计划里的原 INTENT_RECORDED，直接完成首次派发，不重新准入、不增加来源或业务效果，也不再次预留额度。submitProposal 对已关联来源继续立即只读返回。首次 dispatch 和 setup 后末次启动分别检查当前计划及完整 action/source 关联、reservation 与未启动事实，并沿用当前许可、时间、额度、全局活动／取消义务、lease/fencing、输入和实现绑定检查。DISPATCHING、RUNNING、UNKNOWN 保持原观察／认回规则。

本轮新增 18 项直接回归全部通过，并由原 wildcard 测试入口发现：两个真实恢复案例、计划移除、权限收紧、CANCEL、额度收紧、许可过期且 lease 仍有效、lease 过期／替换、全局 UNKNOWN／取消义务、输入／实现字节变化、setup 后计划／全局取消义务变化，以及三个可能已开始状态不重发。状态守卫用例的 synthetic 观察均明确标记，不冒充实际 worker 结果。真实进程中断用例仅在一次性子进程中，于实际准入提交后、首次 dispatch 调用前退出（预期 exit 18）。

| 恢复证据 | 事实 |
| --- | --- |
| [同库临时竞争后的成果页](evidence/governed-proposals-phase1/recovery-fix/recovery-busy.html) | 委托 `gov:fcc5d8ae-1184-4c4c-b5bc-7c7d7ea73075`，effect `effect-99151cb5-a24f-425c-bb7e-0287609347f8`。甲完成后，乙重复 submit、关闭重开、RESUME 均保持 worker=0；显式 start 后同 effect、attempt=1、consumed=1、唯一 worker=1、verifier PASS。 |
| [准入后真实进程中断的成果页](evidence/governed-proposals-phase1/recovery-fix/recovery-crash-before-dispatch.html) | 委托 `gov:2b64b434-7627-4855-8f6f-4fa3de704a19`，effect `effect-a90f1f32-65da-494a-9b96-9d8e2d8b79c8`。重放／重开／重复 submit 均 worker=0；显式 start 后同 effect、attempt=1、consumed=1、唯一 worker=1、verifier PASS。 |
| [阶段快照与当前证据索引](evidence/governed-proposals-phase1/recovery-fix/manifest.json) | 记录 pending/opened/resumed/completed 的原 effect、业务摘要、来源、额度、worker 数、候选、真实产物摘要和确切验证提交；全部 OWNER_ACCEPTANCE_PENDING。 |

保留性检查在修复前记录原账本 125 条事件与 13 个完整任务投影摘要，完整验证后逐项一致；旧 stored binding 没有更新，旧 v2 任务不会被本轮构建接管执行。新 S1–S3 和恢复产物均匹配本轮 27 个模块的编译摘要。原 v1 fixture、旧七个 pins、原锁文件、真实旧程序拒绝混合库及事件账本不变检查再次通过。完整测试后未再修改运行时或测试；后续仅提交本报告、状态链接与证据文件。

## 9. 现有 CLI 与成果页体验修整（前轮候选）

本次按 Owner 下发的 `ADOS_PHASE1_OWNER_EXPERIENCE_REPAIR.md` 实施，替换仅修输入退出的任务。开始 HEAD 为 `0eecf1b18ec15d19798731b938f6c060deac4e86`，指定工作树、原分支匹配且干净；没有覆盖后续修改、重建工作区或改动合同来源／执行 base。附件的原始字节摘要和本轮确切构建见[当前证据索引](evidence/governed-proposals-phase1/owner-experience/manifest.json)。

**验证代码提交：`696999188f137c096ff962485c29139c7da5abf3`。** 完整入口和最终 Windows 终端演练均使用该已提交代码。之后的交付提交只更新文档与派生证据，其完整 HEAD 由原 PR 和交付消息给出；无需因这次文档提交重新构建或更改 stored binding。

### 9.1 修改与边界

生产变更仅在原 `console.ts`、`console-v2.ts`、`v2-view.ts`、`governance-v2-report.ts` 四个文件。普通信号选择 A／B／A+B，软件直接给出固定修复建议；草稿内生成三个独立集合，信号额度仍为 2。高级配置保留三集合分离与空计划。首次批准卡片展示真实输入、写入、固定方法／参数、检查、额度、60 分钟期限与控制后果；空输入及配置默认值均不批准或接受。

日常刷新使用简短状态，`inspect` 保留完整事实；裸 `change`、`plan`、`restrict quota` 在原 CLI 中补充输入。数字菜单绑定显示快照，过期选择拒绝；确认仍应用保存的完整 pending decision。同会话提供新任务、任务列表和返回菜单，有序关闭旧 coordinator 并清理旧回调。旧 pins 不匹配时在获取写 lease 前拒绝打开并保留原记录。成果页按结果、缺件、许可概览、可展开证据排序；信号与软件边界分别呈现，有效接受与历史接受后失效分别显示。

“查看成果”只接受当前 coordinator 的准确受管 HTML 路径；Windows 打开时固定 PowerShell 程序接收 stdin 中的路径数据，用户输入不会被拼为命令。受管路径和失败后继续操作有直接回归；实际 OS 浏览器启动未运行，不计为通过。

没有修改 coordinator、EventStore、authority、准入／恢复、worker、verifier、wire、receipt、candidate 或 digest 定义，没有新增依赖、服务或数据库。四个显示／控制模块本来就在 v2 trusted modules 中，仍全部绑定；新候选的 27 个编译模块摘要一致。之前的 intent 恢复修复及 18 项回归保留。

### 9.2 实际验证结果

环境仍为 Windows x64 build `10.0.26200`、Node `v22.23.1`、npm `10.9.8`、固定 Lean `4.36.0`；二进制路径与第 3 节相同。沿用锁文件和现有依赖，没有重装或升级。

| 检查／命令 | 实际结果与范围 |
| --- | --- |
| `npm.cmd run build`；`node --test dist/test/governance-console-session.test.js` | PASS：8 项真实输入流／多步交互回归；在最终入口中再次通过 |
| `npm.cmd run verify:governance` | **PASS，exit 0；278 pass、0 fail、0 skip**；覆盖上述确切代码提交 |
| 原 authority / governance TS–Lean parity | PASS：54 场景／90 次决定，36 场景／60 次决定 |
| 扩展回归／冻结合同／原场景 | PASS：20 项、9 份冻结快照、10 个真实有界 synthetic 场景 |
| `python tools/ados.py demo`；`python -m unittest discover -s tests -v`（仓库根） | 本次重新执行，PASS：14/14 与 30 项 |
| `node dist/test/governance-console-experience-host.js`（实际 Windows PTY） | PASS，exit 0；4 个隔离任务、真实 worker／verifier；Ctrl-C 有序退出。测试宿主未连接生产 argv／环境开关 |
| 新成果页与真实产物 | PASS：8 页、32 份产物字节、39 个本地链接；信号真实 n=5、a=2、b=1、SSE=0；软件实际 diff 与 3 项测试结果 PASS |
| 原旧程序混合库拒绝、旧协议／pins／重放 | PASS：实际基线程序报预期 `GOVERNANCE_EVENT_INVALID`，账本前后相同；旧 fixture、7 个执行模块与锁文件兼容回归仍通过 |
| 旧账本／Owner 任务保留 | PASS，见 9.4；两份原真实接受事实保留，不当作本轮体验接受 |
| 桌面与窄窗口浏览器视觉／真实截图 | **NOT RUN／NOT OBTAINED**；见下方具体限制 |
| 实际 OS 报告打开 | **NOT RUN**；只有精确路径及失败恢复直接回归通过 |
| Linux | **NOT RUN** |
| 新体验的真实 Owner 认可 | **OWNER_ACCEPTANCE_PENDING** |

8 项新增直接回归覆盖：旧绑定在写 lease 前拒绝；普通 A 和软件的独立三集合、批准前零回执／效果及一次会话下一任务；三个高级字段原地重试与草稿调整；暂停／恢复与联合变更；空计划／额度补充输入的错误和放弃；过期数字菜单和 pending preview；worker 观察中切换不串回调；有效接受／失效接受／过期／取消文案；报告错误路径与打开失败恢复；EOF／q 不批准或确认，以及真实已接受产物损坏后重开显示失效。所有自动控制都明确 synthetic；生产非 TTY 拒绝及既有身份隔离回归继续通过。

完整日志保留在 `.ados-local/phase1-evidence/experience/verify-governance.log`，退出码与摘要写入 manifest；[公开计数摘要](evidence/governed-proposals-phase1/owner-experience/verification-summary.txt) 不替代原入口。没有新增第二套验证门槛。最终入口后没有再改生产或测试代码。

浏览器此前拒绝 `file:`，本次未另建 HTTP 服务或放宽 CSP 绕过。可用 computer-use 技能的 guidance 明确写有 “Do not automate terminal applications such as Windows Terminal, Command Prompt, or Windows PowerShell.”，因此没有通过桌面自动化补拍终端截图；真实 PTY 文本不冒充截图。没有声称 HTML 内容／链接核对等于视觉检查，也没有声称实际 OS opener 已成功打开浏览器。这些项留给最小本地体验。

### 9.3 新候选与 Windows 演练记录

以下页面均从上述确切构建的新任务生成。产物为真实执行结果；控制仍为 `SYNTHETIC_CONTROL`。页面是静态快照，不能用于批准、接受或更新账本。完整身份、候选、effect、绑定和产物摘要在同一 [manifest](evidence/governed-proposals-phase1/owner-experience/manifest.json)。

| 入口 | 实际结果 |
| --- | --- |
| [普通 A 成果](evidence/governed-proposals-phase1/owner-experience/signal.html) | 许可／要求／计划初始各 A，上限 2，一次 A 执行和消耗，待接受 |
| [普通软件成果](evidence/governed-proposals-phase1/owner-experience/software.html) | 不输入三遍路径，固定 a−b→a+b，独立测试 3 项 PASS，待接受；无信号 CSV 文案 |
| [高级联合变更成果](evidence/governed-proposals-phase1/owner-experience/joint-change.html) | 初始许可／要求 A+B、计划 A；裸 change 选 A 后一次 confirm 同时收窄两项，同一 A effect、一次消耗、一次真实 worker，待接受 |
| [模拟接受后的页面](evidence/governed-proposals-phase1/owner-experience/accepted.html) | 本任务成果已接受、业务已关闭；不提示重复接受。测试模拟 ACCEPT 不是 Owner 验收 |
| [暂停与缺件页面](evidence/governed-proposals-phase1/owner-experience/paused.html) | 显示 B 缺件、暂停与恢复原许可提示，不把已记录 scope 当成当前执行许可 |
| [当前 S1](evidence/governed-proposals-phase1/owner-experience/S1.html) · [当前 S2](evidence/governed-proposals-phase1/owner-experience/S2.html) · [当前 S3](evidence/governed-proposals-phase1/owner-experience/S3.html) | 原合同三场景用新 pins 重新生成；S2 仍缺 B，无候选；S3 为独立任务的双变化 |

[实际 Windows PTY 文本](evidence/governed-proposals-phase1/owner-experience/terminal-session.txt) 保留回显和终端折行，移除 ANSI 控制序列与行尾空格并统一换行；原输出保留本地并记录摘要。操作顺序是：普通 A → 明确 synthetic 批准 → 实际计算通过 → 模拟接受 → 同会话 new → 软件明确批准并完成 → new → 高级 A+B／A+B／A → 完成 A → pause → continue 拒绝并提示 resume → resume → 裸 change 选 A → confirm 双变化 → new → 普通 A 完成 → Ctrl-C 有序退出。最后一个 A 与软件候选均未接受。实际候选及当前 S1–S3 都核对了原产物字节，未将模板描述为真实 Agent。

### 9.4 旧历史与真实 Owner 记录

本次开始时记录旧库 611 条事件、24 个任务和各 stored implementation 摘要。结束时原 611 条事件逐字节不变，所有 24 个任务的 stored binding 与业务事实不变。旧 Owner 程序仍在运行，对其中一个旧任务追加相同 holder 的 lease 心跳；只有 lease、last_seen、updated_at 和事件游标随之更新。因此“所有投影完整摘要不变”的初始检查确实失败，不能把它写成通过。进一步只读逐项核对确认新增类型均为 `governance.v2.lease`，seed、grant、control、acceptance、effects、receipts、requirements、plan、sources、links、consumed 没有改变，既有进程未被停止。公开 manifest 只保留聚合结果。

本地只读检查确认附件所指两个真实 Owner 任务仍为非 synthetic 且 ACCEPTED；没有重跑、补回执、改 pins 或重新接受。真实身份、任务原始日志与本机页面没有复制进公共证据。旧任务须使用其原固定构建处理；本构建不会承诺自动接管旧绑定任务。

### 9.5 最小 Owner 体验

在 `I:\ados-p1\prototype\ados-local` 执行 `npm.cmd run governance`。只需新建一个普通任务并尝试下一任务，无需重跑底层回归：

1. 选择“信号演示”→“仅 A”，核对卡片中的交付、整个 CSV 读取、额度 2 与 60 分钟期限；选择“批准并开始”。
2. 完成后按当前菜单“查看成果”，检查图表和数值；可缩窄窗口查看结果位置与链接。若系统打开失败，CLI 会给出完整路径并保持可用。真实体验认可该候选时再选择“接受本任务成果”。
3. 在同一 CLI 选择“新任务”→“软件演示”，确认不再重复输入内部路径；查看固定修复建议，可自行决定批准。退出使用 q／quit／Ctrl-C。

需要复核高级双变化时按第 6 节 S3 独立新建；无需用已经 restrict 的 S2 代替。Owner 只需判断：能否看懂交付和权限、无需记内部参数推进、找到真实成果、明确接受并开始下一任务。尚未收到对本次新体验的明确认可，保持 **OWNER_ACCEPTANCE_PENDING**；不合并、不发布、不进入阶段 2。

## 10. 独立审查：退出时机与 intent 恢复菜单（最新候选）

起点 `090ba59f731ce9793b8aa2c91c56a6cc7eef6ae8` 与指定分支一致，工作树干净；原合同、执行 base、工作区及 PR #4 均沿用，没有 reset、rebase 或强推。**实际验证代码提交为 `22c6192c8f5169f76f0862b5dc96b6e55701f78d`**。后续仅文档与派生证据提交，其交付完整 HEAD 在 PR 与交付消息列出。生产变更只在原 console 和 v2-view；不改治理核心、依赖、存储或身份边界。

### 10.1 两项修复

此前 onEnd／onInterrupt 只标记结束，report 正在等待 OS opener 时无法进入 finally，因而 A 完成后仍可能继续派发 B。现在退出事件立即对捕获的当前 host 启动现有有序关闭，按 host 复用同一关闭 Promise；报告等待与退出信号竞争，不再阻塞控制台结束。结束后清空并拒绝排队输入、禁止新 launch，旧回调不能操作下一任务。仍允许已准入 worker 完成原观察；离开未接受但已有候选的 OPEN 任务也通过原 PAUSE 控制接口暂停，再关闭和释放 lease。没有新增治理关闭机制或改 coordinator.close。

此前菜单用候选的 unresolved 条件同时禁止 continue／resume，隐藏了已知从未派发 intent 的首次派发恢复。现在候选完整性检查保持原样；菜单仅将 INTENT_RECORDED、RESERVED、无 backend／观察／产物、未检查且没有取消义务的原 intent 与可能已执行状态区分。OPEN 显示“尝试恢复未派发动作（重新检查）”，PAUSED 显示“恢复原许可并重新检查”。这只是显式尝试入口，当前计划、权限、时间、额度、lease、输入／绑定及全局守卫仍由原治理链检查。打开和重放不派发，RUNNING／DISPATCHING／UNKNOWN 不获得重发入口。

### 10.2 实际检查

环境：Windows x64、Node `22.23.1`、npm `10.9.8`、固定 Lean `4.36.0`（Lake 报告 `5.0.0-src+611c117`，Lean 版本仍为 `4.36.0`）。沿用第 3 节工具链路径及原锁文件，未重新安装依赖。

| 命令／范围 | 结果 |
| --- | --- |
| `npm.cmd run build` 后 `node --test dist/test/governance-console-exit.test.js dist/test/governance-console-intent-menu.test.js` | PASS：新增 7 项，0 fail／skip；完整入口再次执行 |
| `node --test dist/test/governance-console-session.test.js dist/test/governance-v2-view.test.js` | PASS：原正常流程及 view 13 项；完整入口再次执行 |
| `npm.cmd run verify:governance` | **PASS，exit 0；285 主测试，0 fail，0 skip**，覆盖上述确切代码提交 |
| authority／governance parity、扩展、冻结合同、原场景 | PASS：54/90、36/60；20 项扩展；9 份快照；10 个真实有界 synthetic 场景 |
| 根目录 `python tools/ados.py demo`；`python -m unittest discover -s tests -v` | PASS：14/14 与 30 项 |
| 旧协议、执行 pins、重放、旧程序拒绝混合库 | PASS：完整入口兼容回归通过；真实 exact-base 程序拒绝 `GOVERNANCE_EVENT_INVALID`，账本前后摘要一致 |
| 浏览器桌面／窄屏、实际 OS opener、Linux | **NOT RUN**；没有把注入的阻塞 opener 当作真实浏览器打开 |
| 物理 Windows Ctrl-C／新增截图 | **NOT RUN／NOT OBTAINED**；SIGINT 回归方式见下文 |
| 真实 Owner 新体验认可 | **OWNER_ACCEPTANCE_PENDING** |

完整日志在 `.ados-local/phase1-evidence/console-review/verify-governance.log`，其摘要、当前模块绑定与新证据见[本轮索引](evidence/governed-proposals-phase1/console-review/manifest.json)。开发时测试宿主的 ForkOptions 类型检查曾失败，改为带 `windowsHide` 的参数化 spawn 后通过；未改变依赖或生产 opener。最终没有残留自动测试失败，没有另立验证入口。

退出回归使用隔离子进程的真实 stdin、真实 A worker 和可控 checkpoint。report opener 保持未完成时，实际 stdin EOF 或注册处理器收到两次 SIGINT，都先完成关闭：A 为 SUCCEEDED／verifier PASS，同一个 effect、一次消耗、一次 worker；没有 B effect，lease.live=false，一次 PAUSE；重复关闭投影不变，排队 new／approve 没有创建第二任务。SIGINT 由隔离子进程 `process.emit('SIGINT')` 送达生产注册处理器，不声称物理按键检查。另有 new／q 离开已完成未接受候选的直接输入测试，候选摘要、产物及消耗保留，状态为 PAUSED。

恢复回归在同库真实 worker 忙碌时产生乙的已准入原 intent，通过显示的数字菜单再次尝试仍被全局 busy 拒绝。甲完成后，OPEN 菜单或暂停／关闭／重开后的 RESUME 菜单均恢复同一 effect，attempt=1、consumed=1、真实 worker=1、verifier PASS。重开时 worker=0。额度收紧后的数字菜单尝试仍被 BUDGET_EXCEEDED 拒绝；未知／可能已启动／取消义务的 read-model 夹具不显示恢复入口。原 18 项恢复守卫回归继续包含在完整入口中。

### 10.3 新证据、保留性与体验

本轮证据是新构建、新任务、真实 worker／verifier 与明确 `SYNTHETIC_CONTROL`，不代替 Owner 接受。退出案例保留 B 缺件；两个恢复案例形成待接受候选。当前 S1–S3 也按新绑定重新生成，S3 仍为独立任务的联合变化。旧公开证据目录不覆盖，本轮之前的本地 experience／recovery／scenarios 派生文件另外保存在 `.ados-local/phase1-evidence/pre-console-review-090ba59/`。

| 新成果页／交互证据 | 实际可检查内容 |
| --- | --- |
| [EOF 退出](evidence/governed-proposals-phase1/console-review/exit-eof.html) · [输入流](evidence/governed-proposals-phase1/console-review/exit-eof-session.txt) | opener 未释放前 PAUSED／lease 释放；只有 A 的真实产物，B 缺件 |
| [SIGINT 处理器](evidence/governed-proposals-phase1/console-review/exit-sigint.html) · [输入流](evidence/governed-proposals-phase1/console-review/exit-sigint-session.txt) | 隔离进程重复信号；一次关闭、无 B 派发 |
| [OPEN 数字菜单恢复](evidence/governed-proposals-phase1/console-review/intent-menu-open.html) · [输入流](evidence/governed-proposals-phase1/console-review/intent-menu-open-session.txt) | 同一 intent 完成首次派发并形成候选 |
| [暂停重开后菜单恢复](evidence/governed-proposals-phase1/console-review/intent-menu-reopen.html) · [输入流](evidence/governed-proposals-phase1/console-review/intent-menu-reopen-session.txt) | 重开 worker=0，显式选择 resume 后 worker=1，候选待接受 |
| [S1](evidence/governed-proposals-phase1/console-review/S1.html) · [S2](evidence/governed-proposals-phase1/console-review/S2.html) · [S3](evidence/governed-proposals-phase1/console-review/S3.html) | 当前绑定下的原合同三场景 |

7 页、28 份产物准确字节、35 个本地引用和 27 个编译模块绑定均核对通过；A 实际值 n=5、a=2、b=1、SSE=0。公开输入流仅统一换行并去除行尾空格，原文本保留本地，源／副本摘要均在 manifest 中；文本不是截图。

开始时原账本 2911 条事件、33 个任务；结束后原事件前缀、全部 stored implementation bindings 与业务事实不变。一个原有会话继续写相同 holder 的 lease 心跳，只有 lease、时间和事件游标改变，不能声称所有投影字节不变。两个真实 Owner ACCEPTED 事实只读确认并保留，没有重跑、补回执、repin 或公开真实身份日志。旧任务仍须按原固定构建处理。

Owner 普通体验仍按第 9.5 节：`npm.cmd run governance` → 信号仅 A → 核对并明确批准 → 查看成果 → 自行决定接受 → 同会话新建软件任务。若遇到未派发 intent，按回车刷新菜单，再选择显示的“尝试恢复未派发动作”；暂停任务选择“恢复原许可并重新检查”。若守卫拒绝，保留原事实并按提示处理，不能靠重复提交绕过。退出时可直接 Ctrl-C；控制台将开始关闭准入，无需等待报告打开后再退出。

工程候选保持 **OWNER_ACCEPTANCE_PENDING**。真实浏览器布局、OS 打开和本次物理 Ctrl-C 未验证，不把它们写成通过。没有合并、发布、阶段 2 或其它新功能。

## 11. 独立复核、真实 Owner 体验与合并批准（2026-12-04）

### 11.1 验收对象与授权

Owner 在本地完成普通使用流程，提交终端记录、四份 HTML 与四张桌面浏览器截图供审阅。材料与已审实现一致，审阅结论为当前首阶段体验检查通过、没有新的阻塞；随后 Owner 明确批准接受本阶段交付并推进 PR #4 合并。

| 身份 | 确切值 |
| --- | --- |
| 体验与独立复核候选 | `95790e2b185b08e9dfba5ec44b590e3ed44c2d51` |
| Windows 完整验证代码 | `22c6192c8f5169f76f0862b5dc96b6e55701f78d`；285 项主测试及其余既定门槛见第 10 节 |
| 合并前 main | `c923727b20ff4f74837cf55ba138d5a093b2e3a4` |
| 原执行 base／合同来源 | `aabd4953cf899ee64ed853053e101f3460fa3a90`／`efb3522dc64942388e84980bfa95344aaafcb532`，保持不变 |

授权包含本阶段验收、必要的当前状态文档收尾及 PR #4 合并，不包含发行版、部署、阶段 2、真实模型或外部设备接入。历史任务、回执、产物与 stored binding 不改写。

### 11.2 独立 Linux 复核

独立审阅在隔离 Linux 工作树、Node `22.23.1`、npm `10.9.8` 下，针对上述完整候选实际执行 `npm run typecheck`、`npm run build`，均通过。以下七个测试文件共 **44 项通过，0 失败、0 跳过**：

- `governance-console-exit.test.js`、`governance-console-intent-menu.test.js`、`governance-console-session.test.js`；
- `governance-v2-view.test.js`、`governance-view.test.js`；
- `governance-v2-recovery.test.js`、`governance-v2-recovery-guards.test.js`。

另用独立的一次性任务库和真实 worker 复查原反例，控制明确为 `SYNTHETIC_CONTROL`：

| 场景 | 实际观察 |
| --- | --- |
| OPEN 任务从显示的数字菜单恢复未派发 intent | 同一 effect／action digest，attempt=1、来源=1、消耗=1、worker=1，独立验证 PASS。 |
| 暂停、关闭、重开后从显示菜单恢复 | 重开时 worker=0；明确选择恢复后原 effect 完成，未重扣额度或重复执行。 |
| A 运行、报告 opener 等待期间收到 EOF | opener 未释放，控制台已经有序关闭；A 成功且 PASS，B 无 effect，PAUSED、lease 已释放，只有一条 PAUSE。排队输入未创建第二任务；重复关闭和 opener 晚完成不改变记录。 |

新增七项回归中的 SIGINT 使用隔离子进程的注册处理器；独立反例脚本验证 EOF。这里没有运行 Linux 完整 `verify:governance` 或 Lean parity，不将 Windows 全量结果归为本侧执行。

### 11.3 Owner 实际体验与证据边界

Windows PowerShell 中，Owner 在同一 CLI 完成创建、详情查看、任务切换、批准、浏览器报告打开、接受、从列表重开及正常退出：

- 两个软件任务各有一个 `SUCCEEDED`／verifier `PASS` 效果、一次消耗、一个提案来源；回执为真实本地通道的 `APPROVE → ACCEPT`。接受回执与各自候选摘要对应，最终页面为 ACCEPTED。
- 一个新 v0.2 信号草稿及一个旧 v0.1 信号草稿均未批准，没有 effect 或消耗；查看、打开报告和离开没有触发执行。本次不新增 Owner 信号执行验收证据。
- 软件任务中一次计划预览被放弃，计划仍为 v1、没有新增变更回执。已接受任务重新打开仍保留原结果，没有新增执行记录。
- 桌面截图呈现真实本地 `file:` 报告，标题、状态、成果和链接在所示视口可读；同一软件任务的待接受与已接受截图对应实际操作顺序。静态页面不自动刷新。

附件候选、决定、提案原文摘要及 ACCEPT 的候选绑定均一致；三个 v0.2 页面各 27 个模块绑定与已审构建相符，v0.1 页的七个执行模块也一致。本轮只读核查页面及其嵌入证据；相对链接指向的实际 runs 文件未随附件提供，不声称重新读取这些文件。窄屏、全部页面滚动范围和物理 Windows Ctrl-C 未补测。没有通过截图推导新的科学结果或总人工成本收益。

原始 Owner HTML、回执、终端对话与带个人浏览器内容的截图不进入公开仓库；此处只保留去标识化的验收摘要。自动化证据仍明确为 synthetic，不能替代真实用户批准。

### 11.4 文档收尾与停止范围

此次合并收尾仅同步当前 README、STATUS、实施计划入口与本报告；第 1–10 节的历史结果和原工程合同保留。文档提交相对已验收候选的运行时、测试、依赖、协议、Lean 与既有证据字节不变，因此不机械重跑既定测试。main 相对原执行 base 只增加原工程合同，正常合并保留它，不更换基线或重写历史。

软件调整菜单中的“禁止新增 B 拟合”是已观察到的非阻塞通用文案残留，留待后续已授权的界面工作，不在本次合并中改代码。首阶段验收到此收尾；后续真实数据／模型接入仍须独立方案与授权。
