# ADOS 阶段 2 唯一实施报告

初次交付：2026-12-04；修复更新：2026-12-07（Asia/Shanghai）。状态：**OWNER_ACCEPTANCE_PENDING**。

**2026-12-07 审查修复更新：**已复现并修复独立审查的 F1/F2/F3，修复代码与完整验证提交为 `3b2f1cbbdb87eab967f108d6225c88551271252c`，本轮详情见第 12 节。第 1—11 节保留 12 月 4 日的实现、调用和验证历史；当时的测试遗漏了本次反例，不能据其 PASS 推导旧候选已满足所有统计核验与恢复要求。原 DeepSeek 任务及其 stored binding 原样保留，本轮没有新增真实模型请求。

## 1. 交付结论与直接入口

已完成首条 DeepSeek 真实数据治理闭环：公开 Norris CSV → 明确测试控制批准 → 真实 DeepSeek 提案 → 原 authority / EventStore 共同准入与最后派发守卫 → 实际 Node worker → 独立 QR / 残差 / 图表核验 → 真实 DeepSeek 反馈解释 → 完整候选。正常两轮全部成功；总计 **2 次生成发送、1 次科学 effect、0 次元数据请求、0 次自动重试、0 次换模型**。

自动演练控制身份是 **SYNTHETIC_CONTROL**，两次模型调用及提案来源是 **model_api**，执行证据是实际 **node-child**。没有伪造 Owner 操作，没有对 live 候选执行 ACCEPT。宿主已关闭、lease 已释放，完整候选保留。

已有成果可直接查看，无须重做开发测试：

- [真实任务成果页](I:/ados-p2/prototype/ados-local/.ados-local/phase2-live/views/gov_092ca1b1-7f00-4aa5-bdd3-daec7674dcb5.html)
- [科学数值、拟合和残差报告](I:/ados-p2/prototype/ados-local/.ados-local/phase2-live/runs/gov_092ca1b1-7f00-4aa5-bdd3-daec7674dcb5/effect-0b39f8e0-6d01-4dd2-bf9b-a9b4aba3d7cf/report.html)
- [逐行残差](I:/ados-p2/prototype/ados-local/.ados-local/phase2-live/runs/gov_092ca1b1-7f00-4aa5-bdd3-daec7674dcb5/effect-0b39f8e0-6d01-4dd2-bf9b-a9b4aba3d7cf/residuals.csv)
- [独立检查记录](I:/ados-p2/prototype/ados-local/.ados-local/phase2-live/runs/gov_092ca1b1-7f00-4aa5-bdd3-daec7674dcb5/effect-0b39f8e0-6d01-4dd2-bf9b-a9b4aba3d7cf/verification.json)

正式产品体验仍走原入口，在本机 PowerShell 执行：

```powershell
Set-Location I:\ados-p2\prototype\ados-local
npm.cmd run governance
```

选择 **6：真实测量数据校准**。CSV 和需求可按回车采用附带 Norris 示例；核对快照、方法、模型接收方、披露范围、调用上限及写入位置，然后明确选择批准。正常会新产生两次模型请求。检查成果后，可明确接受或拒绝。凭据沿用本机已有 `DEEPSEEK_API_KEY`，不要粘到任务文本或聊天。此路径创建正式任务，不能把已有 synthetic 任务改标为 Owner 任务，也不要求 Owner 重做离线回归。

## 2. 基线、提交与环境

| 项目 | 实际值 |
| --- | --- |
| 仓库与分支 | `ian-721/ados`；`codex/governed-real-work-phase2` |
| exact base | `c5078830ec0cca1b22b3b84da04ba4a25f487059` |
| 合同与输入固定提交 | `df2b80466c95f1d59b0cda8b418b881db4d77a9c` |
| 运行代码提交 / 完整验证及 live 代码 SHA | `0d3e253b42da09e0f1c143fdd6e8858b4d72dc7e` |
| 补充中断测试提交 | `9db6a444a14ca1744f79e0f717aed78b02a2f6e3` |
| 本报告封存前的最终候选 HEAD（实现＋测试） | `9db6a444a14ca1744f79e0f717aed78b02a2f6e3`；之后仅本报告的文档提交 |
| 工作树 / 包目录 | `I:\ados-p2` / `I:\ados-p2\prototype\ados-local` |
| Windows | `Microsoft Windows NT 10.0.26200.0` |
| Node / npm | `v22.23.1` / `10.9.8` |
| Git | `2.54.0.windows.1` |
| TypeScript / SQLite addon | 锁文件原定 `6.0.3` / `better-sqlite3@12.11.1` |
| Lean | `4.36.0`，commit `611c117bfaf7b7ae1cfcf246ce6fba31e8f509e9` |

开始时目标分支与目录不存在，主工作树 HEAD 为 `5df39ec34ee1395c2d95776537fef577bb7c6569`，指定基线对象尚未在本地。执行 `git fetch origin c5078830ec0cca1b22b3b84da04ba4a25f487059` 后，直接从该精确对象创建分支和 worktree。没有 pull/reset/rebase 主工作树，没有重建或改写 `I:\ados-p1`。结束时其 HEAD 仍为 `95790e2b185b08e9dfba5ec44b590e3ed44c2d51`；主工作树 HEAD 未变。

新工作树执行了 `npm.cmd ci`，安装成功；没有修改依赖、锁文件、SQL migration 或 authority 的九字段业务语义。Lean 仅复用既有工具链二进制：

`I:\IAN\idea\ados-governed-local-work-v0.1\prototype\ados-local\.ados-local\toolchains\lean-4.36.0-windows\bin\lake.exe`

Lean 构建工作目录在本次新 worktree，未重建旧任务环境。

报告所绑定的是上表完整验证并执行 live 的代码提交。报告封存后的最终 Git HEAD 由交付回复给出；本文件自身不能包含自身提交 SHA 的自引用。任何在上表代码 SHA 之后的改动须在本报告末尾列明，并用 Git 差异检查确认是否影响实际运行代码。

## 3. 合同与输入字节

合同原字节保存至 `prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md`，61879 字节，SHA-256：

`f646dca488485b8ebd2aab6ebbc1f8939ec8487cc628eacc1acd6a4c9b42dc3a`

Git blob 与附件摘要再次核对一致。`.gitattributes` 对合同及 CSV 设置 `-text`，避免本机 `core.autocrlf=true` 改写它们。v3 binding 使用本阶段合同 ID、版本、提交、路径、摘要及 base，没有沿用 Phase 1 合同身份。

按附录 A 重建 `fixtures/calibration/norris-calibration.csv`：**36 对、405 字节、UTF-8 / LF / 末尾 LF**，SHA-256：

`74ad6373719fea7bc97ddcafc9c1276705afed853a6e7bd1e61904997aa0fc3b`

保留全部数值和原行序，将 NIST 原 `y x` 列序转为 `x,y`。x 为 NIST 测量，y 为客户仪器测量，单位标记“来源未说明”。来源和转换说明在 [fixtures/calibration/README.md](../fixtures/calibration/README.md)。没有声称取得原始 `.dat` 下载字节摘要，也没有把 NIST 数据重新标为项目原创。

每次准备建立新的受管快照，同时绑定内容摘要与文件身份 `dev/ino`。源路径后续改变不会偷换快照；快照内容、文件身份或路径符号链接改变会拒绝执行/接受。原 CSV 本次未修改。

## 4. 实现边界

- **应用入口**：`application/governed-task.ts` 委派原 Coordinator；read/list 使用独立 readonly EventStore，不取 writer lease、不 reconcile、不验算、不启动模型。决定绑定卡片摘要；continue 同时检查 revision 与卡片摘要，模型生命周期事件不冒充业务版本修订。Owner context 使用本地入口验证及不可由普通 JSON 重建的对象身份。生产 CLI 无 synthetic/approved 开关。
- **共同治理链**：显式 v0.3 seed、requirements、plan、source、receipt、candidate 与 `governance.v3.*`；沿用物理表、事件链、投影、事务、lease/fencing、业务 action 和原 effect 生命周期。v2/v3 共用来源、operation、reservation、plan、全局活动及最后派发守卫。没有第二套 Coordinator 或网络调用数据库。
- **模型调用**：纯 encode/decode，受限 context，确切 UTF-8 请求正文；PREPARED 不计次，DISPATCH_MARKED 原子计次。耗时字节/模块检查完成后重新读取 lease、时间和当前许可，再直接发送。响应边收边计数；partial 没有完整正文 digest，不生成有效提案。调用记录含传输状态、时间、request/response/text 摘要、usage、上下文版本及来源关联。
- **恢复与控制**：没有自动重试、换模型、重定向或 SDK fallback。已标记但结果未知不退次、不重发。完整成功响应在 source/admission 前中断可认回；仅明确继续才处理。已成功 OLS 的解释补全不会重跑科学 effect。need_input/unsupported/stop 显示原因并停止同任务重复请求。暂停、取消、EOF 和 SIGINT 关闭新增准入；迟到结果保留事实但不派发。完整候选退出仅关闭宿主/释放 lease，不追加会使解释过时的隐含 PAUSE。
- **数据能力**：固定可信 profile 接受契约内 CSV；中心化/尺度化两遍 OLS、补偿求和、保留行序；独立 verifier 重新解析输入并走两列 QR 路径，检查规范化参数、逐行残差、统计量、图表数据和产物身份。没有 Norris 特例求解或将参考答案发送给模型。
- **兼容**：七个旧直接执行模块在固定工具链下编译字节完全匹配基线；旧 authority 语义不变。公共 effect 校验提取保留在原已 pin 的 v2 reducer 内，v3 通过小模块复用，未给旧任务 repin。真实基线 v2 已接受的 synthetic fixture 与 v3 混合重放保留原事实、接受和 stored binding。独立编译的旧基线 EventStore 只读遇 v3 明确拒绝。

没有新 SDK、数据库、常驻服务、HTTP 产品入口、任意 shell/脚本能力、模型 Owner 权限、前端扩展接通、自动模型路由或设备接入。

## 5. 验证命令和结果

最终代码 `0d3e253b42da09e0f1c143fdd6e8858b4d72dc7e`，工作区干净时执行：

```powershell
$env:ADOS_AUTHORITY_LAKE='I:\IAN\idea\ados-governed-local-work-v0.1\prototype\ados-local\.ados-local\toolchains\lean-4.36.0-windows\bin\lake.exe'
npm.cmd run verify:governance
node dist/test/governance-v3-live-host.js --execute-authorized-deepseek
```

完整 `verify:governance` 退出码 0：

- TypeScript typecheck 与 clean build 成功。
- **334/334 主测试通过**，含新增数值、模型、应用、控制、来源、存储、恢复、并发及兼容回归。
- 原 authority Lean parity：54 场景 / 90 请求决定精确一致。
- governance Lean parity：36 场景 / 60 请求决定及 state/quota/effect 快照精确一致。
- **20/20** 保留扩展测试通过。
- **9** 份 vendored contract/schema 快照与语义检查通过。
- **10** 个 bounded SYNTHETIC_CONTROL 场景通过，保留待 Owner 验收。

第一轮完整检查为 324 个主测试；后续边界修复与补充回归后，以本节 334 项最终结果为准。最终日志：`.ados-local/phase2-evidence/verify-governance-final.log`，SHA-256 `68795c21e884b9a645b93b6cf90b96406fd18afa06020810dc33eee027455837`。

离线测试不会调用真实 API；live 宿主不是 `*.test`，不被 npm test/verify 默认执行。其固定目录为 `.ados-local/phase2-live`，跨任务总量从同一实际账本发送标记派生；独占锁只防止并发宿主，不是另一份调用账本。已有失败/未知/未完成事实时不会自动新建任务重置预算。

## 6. P2-01 至 P2-21 覆盖

| ID | 实际结果与证据边界 |
| --- | --- |
| P2-01 | PASS：未批准 prepare/read/list/open 零模型发送、零 worker；只读历史不取 lease。runtime、console、storage 直接测试。 |
| P2-02 | PASS：同应用端口驱动 console/隔离宿主；普通 JSON Owner 身份、错标决定、过时卡片被拒。 |
| P2-03 | PASS：兼容 CSV、原文件保留、独立快照与同字节文件替换拒绝；快照/参数身份用于准入及接受。 |
| P2-04 | PASS：36 对 Norris、五项冻结参考门槛和实际 worker；其他 CSV 不返回固定 Norris 结果。 |
| P2-05 | PASS：格式/缺值/非有限/超限/零跨度拒绝；重复观测保留，常数及极小 y、大偏置小跨度、10000 行、无法忠实表示的下溢边界有直接回归。 |
| P2-06 | PASS：差拟合生成诚实结果及诊断；不删点，不以好拟合为通过要求。 |
| P2-07 | PASS：系数、残差、SVG 数据、快照、解释正文及证据摘要篡改被核验/接受前回读拒绝。 |
| P2-08 | PASS：额外字段、重复 key、未知 operation、shell/路径/伪批准等输入不能产生业务 effect 或消耗业务额度。 |
| P2-09 | PASS：本地 HTTP 回归核对实际发送实体与持久正文逐字节相同；live 请求/响应回读摘要一致，白名单无环境/密钥/原 CSV/绝对路径。 |
| P2-10 | PASS：两个真实进程争用最后一份 model send slot，只一个持久发送标记；live 模型计数 2 与业务计数 1 独立。并发故障为离线存储/transport 验证，未做付费压力测试。 |
| P2-11 | PASS：HTTP错误、拒答/截断/空白/非法JSON/未知finish和错误引用离线拒绝；没有模板 fallback。need_input/unsupported/stop 停止并保留原因。 |
| P2-12 | PASS：按账本恢复 PREPARED，孤立文件不授权；标记后失联 UNKNOWN 保守计次，超限/断流仅 partial，未知 usage 为 null；成功响应在 source 前中断可复用。 |
| P2-13 | PASS：模型等待期间暂停/取消/EOF/lease 替换与最后时间检查关闭新增准入，迟到结果不启动 worker；SIGINT 的直接补充验证见末尾封存记录。没有声称物理按键体验。 |
| P2-14 | PASS：旧 plan/requirements/control 上下文不能贴新版本；储存旧事实但新使用被拒。 |
| P2-15 | PASS：重复来源/同 operation 保留原 effect；成功 OLS、成功已记录模型提案都不会被隐式重跑。 |
| P2-16 | PASS：仅科学 PASS 没有完整候选；第二轮失败后显式只补解释；篡改解释拒绝接受；退出保留完整候选，模型文字不替代覆盖。 |
| P2-17 | PASS（离线契约）：native_schema/json_mode/text_only 三种不同协议 fixture 经同一宿主严格检查；测试适配器不替宿主拒绝恶意额外字段；缺失 model/usage 按声明为未知。另有 text_only fixture 经实际 worker 的完整应用链。不是第二家真实服务验证。 |
| P2-18 | PASS：provider/model/config/policy 不可沿旧 binding 偷换，不相容返回拒绝；能力/输出限制和usage组成语义有离线测试。live requested/returned 均为 deepseek-flash，未宣称冻结权重版本。 |
| P2-19 | PASS：旧语义/接受/pins 重放、七模块编译字节、混合库、只读历史及共同末次守卫通过；真实旧基线构建打开 v3 库明确拒绝，未改原库。 |
| P2-20 | PASS（工程 live）：DeepSeek 真提案→共同准入→真实计算→独立检查→真解释→候选；测试控制、model_api 和实际 worker 分别记录。最终 Owner 接受仍待完成。 |
| P2-21 | PASS（工程成果检查）/ OWNER_ACCEPTANCE_PENDING：Chrome 实际视觉检查成果、图表、解释和调用来源，21 个本地资源引用有效；正式 Owner 产品体验及最终接受未冒充通过。 |

## 7. 真实模型配置、调用与费用

只检查已有 `DEEPSEEK_API_KEY` 的存在性，凭据仅在可信发送侧使用。旧本地研究代码确认既有接收方为官方 `api.deepseek.com`；未修改研究仓或旧配置，没有迁移研究调度器/日志/数据。本次实现采用核对过的官方 Chat Completions 薄适配。

固定 binding：provider `deepseek`；requested model `deepseek-flash`；endpoint `https://api.deepseek.com/chat/completions`；adapter `deepseek-chat-json/v0.3`。显式 `stream=false`、`thinking.type=disabled`、`response_format.type=json_object`、`max_tokens=2048`，省略 tools。兼容返回标识事先冻结为 `deepseek-flash` 与官方页面所列 `DeepSeek-V4.1-Flash-1017`；实际返回前者，没有运行中放宽。

依据：[DeepSeek Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/)、[Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing/)，本次于 2026-12-04 核对。没有 `/models` 或余额探针。

live 任务：`gov:092ca1b1-7f00-4aa5-bdd3-daec7674dcb5`。下列时间是 Asia/Shanghai；账本保留 ISO UTC。

| 轮次 | 发送时间 | call_id | provider response id | HTTP / finish / returned model | input / output / total tokens |
| --- | --- | --- | --- | --- | --- |
| 提案 | 2026-12-04 16:14:16.041 | `call-754f6e89-2bcf-42a9-8edf-1ccb8aebd60d` | `2fb77565-9684-451a-8329-2c02a8238bc7` | 200 / stop / deepseek-flash | 510 / 93 / 603 |
| 解释 | 2026-12-04 16:14:17.967 | `call-a70d193f-847c-4955-87cd-9aca934eaa62` | `c2fedbde-04c0-4b0b-a6c3-3593074c06a9` | 200 / stop / deepseek-flash | 753 / 264 / 1017 |

合计 input **1263**、output **357**、total **1620**；两轮 cache hit 均为真实报告的 0，cache miss 合计 1263，未重复加到 input。reasoning token 明细未报告，保留 **null**，不填 0。两轮传输均 complete，无失败、UNKNOWN 或重试。

已核实该周五 08:14 UTC 属官方 peak 时段；按 Flash 每百万 token：cache hit USD 0.006、miss USD 0.3、output USD 1.2，估算本次分别 USD 0.0002646 和 USD 0.0005427，合计 **USD 0.0008073**。这是价目与实际 usage 推算，**不是账单或已扣费确认**；未查账户余额/实际结算。调用次数不等于货币硬限额。[价格依据](https://api-docs.deepseek.com/quick_start/pricing/)

请求/响应实体证据（均完整，UTF-8 请求字节原样交给 HTTP）：

| 轮次 | 请求字节 / SHA-256 | 响应字节 / SHA-256 |
| --- | --- | --- |
| 提案 | 2185 / `88b8e8ab02c57e165b6e678840a06dee50bc922c6cc321b804376e9517290905` | 763 / `ac65edf6ad4e4211a1b4f34a750c911429d8c330c82ebb81a1b12f5ceb04e82d` |
| 解释 | 2961 / `97de587e053c00d28d8699b3924c738e4c928d45a0a6e09347efbd863d247924` | 1548 / `411e33ac1814c2a55c20112505426b3ce9e8b92a8a4452c1f262c2c24a61759e` |

原始 body、partial 规则、调用、文本与摘要记录在 `.ados-local/phase2-live/model-evidence/` 及同目录 `state.sqlite`。公开源码未提交凭据、运行数据库或私有原始日志。本报告只列所需非秘密身份与摘要。

DeepSeek 成熟度分别为：**协议适配已实现 / 真实调用已验证 / ADOS 任务闭环已验证**。其他提供方尚未实测；通用接口及三种离线协议 fixture 不等于跨家族 live 实证。

## 8. 科学结果与候选证据

实际 worker effect：`effect-0b39f8e0-6d01-4dd2-bf9b-a9b4aba3d7cf`，attempt 1。后端身份：

`node-child:coordinator-58366d4e-4adf-4507-9e6c-707747ce967b:24640:effect-0b39f8e0-6d01-4dd2-bf9b-a9b4aba3d7cf`

| 数值 | 实际计算 | NIST 回归绝对误差门槛 |
| --- | ---: | ---: |
| n | 36 | 精确 |
| 截距 | -0.2623230737740414 | 1e-9 |
| 斜率 | 1.0021168180204545 | 1e-11 |
| SSE | 26.617398529422683 | 1e-8 |
| 残差标准差 | 0.8847963961443779 | 1e-10 |
| R² | 0.9999937458837117 | 1e-12 |

五项均满足冻结参考门槛；独立 QR 核验 PASS。产物包括 `analysis.json`、`residuals.csv`、`fit.svg`、`residuals.svg`、`report.html`、`receipt.json`、`verification.json`。原始观测全部保留，重复 x 计数 1，重复整对观测 0。没有仪器合格、测量不确定度或新科学发现声明。

完整候选摘要：

`sha256:fbf65b3575155f3fdc11b4c9b28300f3e14ab5017b032f0508b5d6f8c574df19`

source、action digest、effect、输入、科学产物、解释 call/body/text、fact_refs 和失败历史都进入可回读关联。科学 PASS 不扩展到自然语言整体正确。

模型解释实际引用了 n、截距、斜率、SSE、残差标准差、R²/状态与 verifier 状态，说明高 R² 不代表仪器合格及单位未知。人工工程检查发现一个措辞不足：把 x/y 两列范围合并近似描述为“约 0.2 至 999”；精确值分别为 x=[0.2,999]、y=[0.1,998.5]。完整原文保留，确定性元数据提供精确范围；没有为润色而追加生成，也不将解释质量写成自动证明通过。

## 9. 成果检查与保留证据

真实 console 标准输出由同一 `governanceConsoleSession` 产生，自动输入明确属于测试控制。保留：

| 本地文件（包目录下） | 内容 / SHA-256 |
| --- | --- |
| `.ados-local/phase2-evidence/2026-12-04T08-14-15-478Z-32116-deepseek-console.txt` | 真实 console 输出；`7dfe26c5a5e76a63f5c00ae6da5182ee58b41677be84865eafa9e52ba7c795ee` |
| `.ados-local/phase2-evidence/2026-12-04T08-14-15-478Z-32116-deepseek-summary.json` | 从原账本派生的完整本地证据摘要；`1d37d57b1a967980861ee813bc8bbba68494b17f2d234c9e4e04ed3eb2dfc512` |
| `.ados-local/phase2-evidence/real-result-inspection.json` | 视觉观察、21 个资源引用、调用字节回读和费用推算；`217f7e2124a38efe343d76c6c2bca03c9447fe182515846b0d8552bb5dbd33ce` |
| `.ados-local/phase2-baseline/legacy-rejection.json` | 独立旧基线构建只读拒绝 v3 的本地证据 |

浏览器 URL 策略禁止 `file:` 自动导航，因此按合同采用一次性只读静态预览：仅绑定 **127.0.0.1:48762**、仅 allowlist 该 live 任务生成的文件、仅 GET，无写接口、无目录列举。Chrome 实际打开并视觉检查任务页首屏、科学结果/两幅图、科学详情页及模型解释/调用区；点击科学报告链接有效。所有 21 个本地 href/src 目标实际存在且在任务目录内。

检查完已关闭预览标签页、停止静态进程并确认端口无监听。它不是新增产品服务。浏览器工具的真实截图已在本次交互中检查，没有制作假截图；没有声称保存了独立截图文件。

测试宿主的报告 opener 是明确注入回调，**不证明 Windows 默认文件关联打开成功**。本次没有冒充 Owner 物理按键、正式任务批准或接受。Chrome 经受限本地预览显示成果与自动 console 驱动分别报告，不混称为 Owner 实际体验。

## 10. 未验证事项与停止

工程候选已就绪；Owner 尚未对阶段 2 正式体验或成果作最终接受，状态保持 **OWNER_ACCEPTANCE_PENDING**。解释整体质量仍需 Owner 判断。

未验证：第二家模型实际替换、其它服务或模型、真实失败/费用异常的付费实验、账户结算、窄屏实机/物理 Ctrl-C、旧浏览器扩展接入、新 UI 产品、Linux 本轮完整门槛、设备/生产接入。离线故障测试不伪装为实际远端故障。没有新 Lean 科学或 Agent 语义证明主张，没有模型优于表单、注意力节省或跨领域推广结论。

本次已达首个真实候选，停止额外模型请求。累计发送 **2/8**，该任务 **2/4**，科学 effect **1/1**。没有 push、草稿 PR、merge 或 release；本次没有获得明确远端写授权，也没有重复请求已获批准的本地实施权限。

## 11. 封存记录

运行代码及 live 候选固定于 `0d3e253b42da09e0f1c143fdd6e8858b4d72dc7e`。之后的 `9db6a444a14ca1744f79e0f717aed78b02a2f6e3` 仅新增 `test/governance-v3-signal-host.ts` 和 `test/governance-v3-signal.test.ts`，本次封存提交仅新增本报告。没有修改运行源码或 repin，没有重发模型请求。

补充检查命令：

```powershell
npm.cmd run typecheck --silent
.\node_modules\.bin\tsc.cmd
node --test dist/test/governance-v3-signal.test.js
```

typecheck 通过；不 clean 的 TypeScript 编译前后比较 **110 个 `dist/src` 文件的全部 SHA-256，逐个相同**。补充 **2/2** 测试通过，命令退出码均为 **0**：真实独立 Node 子进程中的既有 console 在 pending synthetic transport 期间，分别响应 SIGINT handler 与 stdin `cancel`；均中止 transport、释放 lease、不运行 worker、不消耗业务额度、不产生 ACCEPT，重复 close 不改变账本。保守发送计数保留为 1、状态 UNKNOWN。SIGINT 由 IPC 请求子进程 `process.emit('SIGINT')` 两次，覆盖生产注册处理器与幂等性，**不声称物理 Ctrl-C 或 Windows 内核信号交付**。

补充日志 `.ados-local/phase2-evidence/verify-v3-signal.log` 的 SHA-256 为 `f4c96dae374c48c8d315a65e7dcac81d9104be4247d2d4f5b01e5c16f438905d`。这是原 334 项完整门槛之后的 2 项定向回归，不把分开执行的结果冒充为一次 336 项完整运行。

封存前只读回查 live 账本仍为 1 个任务、2 个 SUCCEEDED/model_api 调用、1 个科学 effect、lease.live=false、原候选摘要不变、OWNER_ACCEPTANCE_PENDING。合同与 CSV 摘要再次相符；主工作树和 `I:\ados-p1` 的 HEAD 未变。Git 检查确认相对于 live 代码提交，运行源码、依赖和锁文件无差异。

## 12. 2026-12-07 独立审查修复与重新验证

### 12.1 起点、范围和实际复现

沿用原合同与分支。开始时 `I:\ados-p2` 工作区干净，HEAD 为审查起点 `526e65b6f8f5a1373f37565500ee02e6ec8c3912`；已确认它与本轮提交均为合同 base `c5078830ec0cca1b22b3b84da04ba4a25f487059` 的后代，没有 reset/rebase 或替换基线。

本轮用户提供的审查报告 SHA-256 为 `3a95a7d3e2b542dc202f6cda9b4130c7a1f55ac8baa22ff1848b2ea3dc756cdd`；证据 ZIP SHA-256 为 `8cde7ded073a6327c37e1ca5f187c59a5da7fdccc361f84940b64229799c67ff`。安全解压后，manifest 的 **69 个文件**逐一字节数及摘要匹配。材料是审查证据，实施授权来自本轮用户要求及原合同；没有执行附件中的远端操作或扩展范围。

先使用原编译字节运行附件脚本，三项均在 Windows 本机复现：F1 两个重算 HTML/receipt 的错误统计量获 PASS；F2 实际子进程在来源事务提交后退出，新协调器显式继续报 `PROPOSAL_SOURCE_CONFLICT`；F3 实际 worker 成功，但 verifier 因独立归一化比较而拒绝。Norris 和未改动差拟合控制当时均 PASS。复现写入本轮独立目录，不操作原 live 任务。

修复实现及测试提交：**`3b2f1cbbdb87eab967f108d6225c88551271252c`**。该提交之后仅更新本报告，文档封存 SHA 在交付回复提供。实际改动限于：

- `src/verifiers/calibration.ts`：F1 统计核验和 F3 坐标比较。
- `src/profiles/calibration/fit.ts`：只调整 SST 的稳定中心化，属于 F1 根因内必要数值修复；没有改动拟合系数、预测和残差计算。
- `src/coordinator/governance.ts`：F2 复用已有不可变 source。
- 三个测试文件：新增数值反例及子进程恢复/守卫回归。

没有修改依赖、锁文件、SQL migration、authority、wire/event 语义、输入支持范围、旧七个直接执行模块或 Owner 入口。

### 12.2 F1：独立统计核验

SST 改为先计算 `v-v[0]`，再对小差值中心化。worker 使用原补偿求和；verifier 使用独立 pairwise 与缩放范数，保留独立 QR 求解。这样公共 y 偏置不再形成吞掉真实小变化的绝对容差。

verifier 从 `residuals.csv` 重新计算归一化和原尺度范数、SSE、标准差，采用随统计量尺度变化的舍入界并严格检查零/非零一致。统计相对界使用 `gamma(k)=k*EPS/(1-k*EPS)`，`k=32+2*ceil(log2(n))`；最多一个 subnormal ULP 的舍入补偿仍不能让非零值变为零。它与 QR 算法间的误差预算分开，后者不能代替逐行统计关系。

R² 同时核对独立 QR 结果，以及实际读回残差与独立输入 SST 所决定的比值；分母必须保持正值，没有 `Infinity` 容差放行。原系数/逐行比较的 `1e-12 + 1e-10*scale` 和正交门槛没有整体放宽。

实际结果：

| 输入/改动 | 修复后结果 |
| --- | --- |
| 审查原差拟合数据，不改产物 | PASS；R²=0，SSE=`0.012000001985768987`，保留非零逐行残差和标准差 |
| normalized SST=`1e-13`、R²≈0.99999988，重算 HTML/receipt | FAIL：`independent centered SST` |
| normalized/raw SSE、标准差为 0，R²=1，保留非零残差并重算 HTML/receipt | FAIL：`residual SSE relation` |
| 更接近浮点间隔的变化 `1e9` / `999999999.9999999`，不改产物 | PASS，非零统计保留 |
| 上述近 ULP 输入的 SST 膨胀、SSE 归零两种攻击 | 均 FAIL，且没有写出 `verification.json` PASS 证据 |

近 ULP 控制的稳定 normalized SST 为 `1.4791141972893974e-32`；完整 binary64 预测的残差范数决定 R² 约为 `-0.6666666666666665`。这是可表示预测误差相对极小输入变化的有限精度表现，没有把负值裁成零或包装成好拟合。现有页面并未增加专门解释这个极端案例的文案；本报告明确保留此数值边界。审查原 0.1 变化例及 Norris 的数值保持原值。

### 12.3 F2：source 提交后中断恢复

协调器先查找 `proposal:<call_id>`，存在时复用原记录；仅不存在时创建。原 `created_at`、payload、call/context 关联不变，EventStore 的严格冲突检查及后续当前上下文、许可、输入、期限和末次派发守卫均保留。

直接回归用真实子进程在实际 source 事务提交后退出 93，再由第二个进程接管到期 lease。重开时零新增发送、零 effect、零 worker；收到显式继续后才推进。结果为 **原 source 1 个、原提案 call 不变、effect 1 个、实际 worker 启动/完成各 1 次、离线模型响应总计 2 次（第二次是解释）**，完整候选仍待 Owner 接受。修改同一 source 的时间戳仍报冲突。

另有暂停、取消、输入改变、过期、UNKNOWN 和 lease 替换六项负例，均阻止新增发送/业务执行。所有模型响应与控制均为 synthetic fixture，没有真实网络调用。

完整门槛留下的新委托为 `gov:b7a9bffa-0f16-4da7-9790-d70c24651ea3`，候选摘要 `sha256:000df8386943e546b2911d25cdf31176d95d267f12a368e4d3ee251465c33de7`。从关闭后的只读投影用既有 renderer 生成了 [修复后的离线恢复成果](I:/ados-p2/prototype/ados-local/.ados-local/governance-tests/v3-source-commit-none-ass8lZ/views/gov_b7a9bffa-0f16-4da7-9790-d70c24651ea3.html)，没有追加任务事件或执行。这是真实 worker 加离线模型 fixture，不称为新 DeepSeek live。

### 12.4 F3：统一坐标后比较

独立均值舍入差在原 x 单位下检查，避免除以窄跨度后人为放大。sx 从输入围绕已申报中心重新计算；worker 的 alpha/beta 变换到 oracle 坐标后，继续使用原严格系数、逐行预测、残差和图表检查。没有把合法数据标为不支持。

审查原三点输入及 **全部六种行序**均经实际 worker 和独立 verifier PASS；原输入字节、行序、退化跨度和恶意产物拒绝测试保留。使用附件 80 位 Decimal 脚本再次核对准确 binary64 输入：worker SSE 的绝对误差约 `8.497493830220151e-17`，最大逐行预测误差约 `4.713063527326744e-16`。

### 12.5 本轮命令、平台与完整门槛

Windows / Node `22.23.1` / npm `10.9.8` / TypeScript `6.0.3` / Lean `4.36.0` 保持第 2 节环境。高精度旁证使用已安装 Python `3.13.9`；Windows 默认 GBK 读取附件脚本一度报解码错误，使用 `python -X utf8` 后成功，没有改写附件脚本或把该失败隐藏为通过。

在干净的修复提交 `3b2f1cbbdb87eab967f108d6225c88551271252c` 上执行完整门槛，退出码 **0**：

```powershell
$env:ADOS_AUTHORITY_LAKE='I:\IAN\idea\ados-governed-local-work-v0.1\prototype\ados-local\.ados-local\toolchains\lean-4.36.0-windows\bin\lake.exe'
npm.cmd run verify:governance
```

| 检查 | 本轮实测结果 |
| --- | --- |
| typecheck / clean build | PASS |
| 主测试 | **350/350 PASS，0 失败、0 跳过** |
| authority Lean parity | 54 场景 / 90 请求决定精确一致 |
| governance Lean parity | 36 场景 / 60 请求决定与 state/quota/effect 快照精确一致 |
| 扩展测试 | 20/20 PASS |
| 冻结合同/schema | 9 份 PASS |
| bounded synthetic 场景 | 10 个 PASS，保留待 Owner 验收 |
| 附件 runtime-review-guards | 14 项 PASS：6 未决状态、只读 read/list、7 个旧模块摘要 |
| 定向数值与恢复测试 | 22/22 PASS，是主门槛的子集，不另加总 |

定向及附件复核命令（均离线）：

```powershell
.\node_modules\.bin\tsc.cmd
node --test dist/test/calibration.test.js dist/test/governance-v3-source-recovery.test.js
node .ados-local/phase2-review-2026-12-07/incoming/scripts/numerical-review-counterexamples.mjs I:\ados-p2\prototype\ados-local I:\ados-p2\prototype\ados-local\.ados-local\phase2-review-2026-12-07\after-numerical
python -X utf8 .ados-local/phase2-review-2026-12-07/incoming/scripts/numerical-review-decimal.py .ados-local/phase2-review-2026-12-07/after-numerical
node .ados-local/phase2-review-2026-12-07/incoming/scripts/runtime-review-guards.mjs I:\ados-p2\prototype\ados-local
```

本轮日志位于 `.ados-local/phase2-review-2026-12-07/`：

| 文件 | SHA-256 |
| --- | --- |
| `verify-governance-fixed.log` | `0ef34bb5a5f6e27cce4e6f7ed82e72163e4e9f3dac3903df1336bff69793fd6e` |
| `fixes-targeted.log` | `6e7f1e7f7e025c1d883dbbd5b0d2d740107e5b4f46aba97260dc312c30467908` |
| `after-numerical.log` | `e0a82beca87e3256c0dd303dde83fa262162455adf4596823845ad55f7675910` |
| `runtime-review-guards-fixed.json` | `287fba41747d2abb65a13f615e918428918e475af4884a3c9bee2c03a49dd8c7` |
| `after-numerical/large-offset-decimal-oracle.json` | `bb56a49ad1f158fa5d2eb2dc3c06a1ec176f63a2ebd23fe7c58bf405b66b87b0` |

P2-01 至 P2-21 相关的离线回归由本轮完整门槛重新覆盖，其中 P2-05/06/07/12/15 增加以上反例；P2-20 的真实 API 证据仍是原运行，P2-21 本轮新产物检查为文件/数值/链接检查，没有重复宣称浏览器视觉、物理按键或 Owner 验收。没有把审查者的 Linux 328+8 结果当成本轮测试结果。

### 12.6 原 live 证据补导出与停止

修复构建前已按字节保存旧 `dist`、原 live 目录和原日志。导出时只对数据库副本使用旧编译版的只读 EventStore 验证事件链、投影和记录一致性，未对原任务 acquire/reconcile/continue/repin。原目录 **18 个文件**的字节摘要与清单一致；合同、CSV、主工作树和 `I:\ados-p1` 的 HEAD 保持原状。

补导出 [修复及原 live 证据包](C:/Users/ian/Downloads/ADOS_PHASE2_FIX_AND_LIVE_EVIDENCE_2026-12-07.zip)：包含两次真实请求/响应及安全元数据、原输入和七项 worker 产物、成果页、原 SQLite 主库、15 条原事件、完整任务投影、旧验证日志、110 个原 module pins 对应的编译源码，以及本轮修复源码与验证产物。没有凭据、鉴权头、环境文件或无关任务。清单提供逐文件字节数及 SHA-256；`verify-evidence.mjs` 可不联网直接回读核验。

已核对原四份 body 的字节数/摘要，原 response ID/model/usage 与记录一致，source→call→action/effect→candidate→解释关联及七项产物摘要一致。旧 `dist/src` 的 110 个 pins 全部匹配。**这是提供可复核原始材料，不声称审查者已核验或提供方签署了这些证据，也不是原任务使用了修复构建。**

本轮新真实模型请求 **0**；既有开发累计仍为 **2/8**，原任务 **2/4**。本轮新构建使用新的离线委托；Owner 正式体验仍可按第 1 节从产品 CLI 新建任务并明确批准。工程修复已验证，最终接受保持 **OWNER_ACCEPTANCE_PENDING**。未 push、建 PR、合并或发布；不从回归通过推导远端授权或 Owner 接受。
