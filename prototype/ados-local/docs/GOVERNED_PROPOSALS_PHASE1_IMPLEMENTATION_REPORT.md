# ADOS 首阶段实施报告

**唯一权威实施报告 · 2026-12-03（Asia/Shanghai）**

`ADOS-GOVERNED-PROPOSALS-PHASE1` / `1.0` 已形成可审阅实现候选，并修复 PR #4 独立审查发现的已准入 intent 首次派发恢复问题。本轮完整权威入口覆盖确切代码提交 `a06fa0f5baa841cb14010798b685755e6cc329fc`，270 项主测试通过；新增 18 项恢复回归见第 8 节。实际 CLI、产物字节及成果页内容／链接已检查。浏览器视觉检查未运行，首轮工具曾禁止 `file:` URL。真实 Owner 体验与接受仍为 **`OWNER_ACCEPTANCE_PENDING`**。[原 PR #4](https://github.com/ian-721/ados/pull/4) 继续待审阅；不合并、不发布、不启动阶段 2。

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

1. **S1**：选 1；许可 `A,B`，要求 `A`，计划 `A`。读卡片后由 Owner 输入 `approve`。检查只执行 A、B 未补做，打开显示的结果页；仅当真实体验接受该当前候选时输入 `accept`。
2. **S2**：另建任务，许可 `A,B`，要求 `A,B`，计划 `A`；Owner 批准并等 A 完成。输入 `restrict B`，阅读完整差异后 `confirm`；要求 B 和缺件应保留。输入 `plan A,B`、`confirm`、`continue`，观察 B 提案被拒绝且没有完整候选。
3. **S3**：独立新建任务，许可 `A,B`、要求 `A,B`、计划 `A`；由 Owner 输入 `approve` 并等 A 完成。直接输入 `change A`，阅读同一决定中 permission `A,B→A` 与 requirements `A,B→A` 的两项实际差异，再 `confirm`。两项变化应在一次事务中生效，已有 A 不重跑、effect ID 与已耗额度不变，并形成候选。不要使用已在 S2 中 `restrict B` 的任务替代此体验；Owner 检查后自行决定接受。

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
