# ADOS 阶段 3 本地实施报告

2026-12-08（Asia/Shanghai）

**状态：候选已就绪，待 Owner 启动真实原生 Codex 体验并验收。** 已完成本地实现、Windows 离线总验证、SDK/真实 worker/独立 verifier 的端到端回归和实际终端、Chrome 页面检查。没有发起真实模型会话，没有 push、PR、合并或发布。SDK fixture 与全部自动控制均标明 synthetic，不替代真实 Codex 接入实证或 Owner 接受。

## 1. 身份与交接校验

| 项目 | 实际值 |
| --- | --- |
| 仓库、目录 | `ian-721/ados`；`I:\ados-p3` |
| 分支 | `codex/governed-harness-phase3` |
| 原始 base | `eabc24ee71a889b0d86187cf83dfc439ca737f95` |
| 初始 HEAD／已采用合同提交 | `7a5d466225fd90ba5a6ecf6831d778f5aa7353ca` |
| 最终运行时代码／实际测试 SHA | `9543a013b121a1b9839279849f9fbeb2e0f6446f` |
| 后续变更 | 仅本报告的文档提交；不改变运行时、测试、lockfile 或合同 |
| 最终交付 HEAD | [本地交付清单](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/delivery-manifest.json) 的 `final_head`。该值在报告提交后由 `git rev-parse HEAD` 写入，避免报告自嵌自身提交哈希；交付消息同时给出该 SHA。 |

实际先检查目标目录不存在，再从已校验完整历史 bundle clone 指定分支；移除导入用 handoff remote，设置正式 origin。没有从 base 重新建分支，没有修改旧 checkout 或全局 Git/Codex 配置。初始 HEAD 的直接父提交确为原始 base，初始提交只包含约定的六份文档。

| 字节对象 | 实际 SHA-256（匹配交接值） |
| --- | --- |
| 下载 ZIP | `320181fbc6bf9524ca54a242f68b82ecafc7fa5efb550266d3eb80db770cd6e9` |
| `phase3-contract.bundle` | `9d317800bad9420d70167adbb58df20e73d0190e073186931784111b547aeefc` |
| 主合同 | `007d4beec892d7d619008d9a32a35726111a5aebc984ee65c84efe79ebb8f7e8` |
| 英文合同 | `1874adcb2f90ffaed27b2f883f195f65a84e66ae3dd6a69511d8c67963b14708` |
| 原 Norris CSV | `74ad6373719fea7bc97ddcafc9c1276705afed853a6e7bd1e61904997aa0fc3b` |

已完整阅读 START_HERE 与中英文合同。Windows 系统 Git 的 autocrlf 最初转换了检出合同的换行；在新仓库恢复 Git 对象原字节，并为两份阶段 3 合同增加 `-text` 属性。合同文件没有内容 diff，也没有重新采用合同。以上导入校验不计入阶段 3 运行验证。

## 2. 完成的实现

正常入口仍为 `npm.cmd run governance`，新增菜单 **7：通过 Codex 使用公开 Norris 校准任务**。卡片展示公开输入、一次既有 OLS、五份科学产物、60 分钟许可和披露范围。批准只开放临时连接，等待原生工具提案。

- `calibration-task-v4`、v4 types/wire/reducer/coverage：明确 `governance-delegation/v0.4` 与 `governance.v4.*`，复用 calibration profile、operation、共享效果、worker 和 verifier。v4 没有 ADOS model policy、伪造模型记录或解释轮次要求。
- 现有 EventStore 物理表及版本分发：source 原始接收时间、完整 decoded canonical 参数、原生 metadata、语义 context、source/action/effect 关系和当前 Owner 决定进入原账本。没有 SQL migration 或第二写入器。
- 同一 Coordinator：持久化 source/admission 后注册受跟踪的推进并快速返回；最后的许可、时间、lease/fence 与关闭检查仍约束 worker 启动。HTTP abort 不接管或取消已移交 worker。
- 原生 invocation + payload 防重与 operation 逻辑效果防重分离。首次准入另用进程内一次性对象身份，不能在重新打开存储后伪造“当前 intake”。中断来源/intent 仅由绑定当前卡片及指定原对象的 `CONTINUE` 决定恢复，原时间和参数不改写。UNKNOWN 不重派发。
- `AgentTaskPort` 只提供任务读取、提案提交、结果读取。MCP handler 不接触 Owner capability、SQLite、worker 或任意命令。
- 官方 stateless SDK 实现唯一 `/mcp`：`127.0.0.1` 随机端口、每 activation 随机 256-bit bearer、精确 Host/port、拒绝任何 Origin、64 KiB 请求/返回、最多 8 个活跃 HTTP、同时 1 次提案准入、超时及活动 socket 关闭。没有 session map、daemon 或自写 JSON-RPC transport。
- 每 activation 独立 `.codex/config.toml`，包含 required、三个工具 allowlist、header 与有界 timeout。先建立 Windows 当前用户 ACL，再独占写入配置；退出先撤销能力，仅清理身份与内容仍匹配的配置，保留用户修改和科学证据。
- 确定性结果回执绑定原 source/action/effect、输入、verifier/observation、七项科学事实、warnings 与五份科学产物摘要。网络返回不是消费证明，Codex 文字不是接受。读取和接受回读真实文件，篡改拒绝。

新增直接依赖严格为：运行时 `@modelcontextprotocol/server@2.4.0`、`@modelcontextprotocol/node@2.1.2`；开发依赖 `@modelcontextprotocol/client@2.4.0`。其必要传递依赖记录在 lockfile。未新增 Express、直接 Zod 层或测试框架。

v1/v2/v3 wire 规则和旧 pins 不改写。原兼容性测试关于“当前 lockfile 与阶段 1 相同”的断言不再适用于已批准 SDK 增量，因此只对 lockfile 改为校验固定历史 Git 对象与原 manifest 摘要；原 manifest、其他旧编译 pins 和科学判据均保留。

## 3. 实际环境与 Codex 接缝

| 项目 | 实际观察 |
| --- | --- |
| Windows Node / npm | `22.23.1` / `10.9.8`；`C:\Program Files\nodejs\node.exe` |
| TypeScript | `6.0.3` |
| Lean | `4.36.0`，commit `611c117bfaf7b7ae1cfcf246ce6fba31e8f509e9` |
| Codex CLI | `0.146.1`；npm shim `C:\Users\ian\AppData\Roaming\npm\codex.ps1` |
| Codex 原生可执行文件 | `C:\Users\ian\AppData\Roaming\npm\node_modules\@openai\codex\node_modules\@openai\codex-win32-x64\vendor\x86_64-pc-windows-msvc\bin\codex.exe` |
| Linux 验证 | WSL Ubuntu，内核 `6.18.33.1-microsoft-standard-WSL2`，x86_64，原生 Linux Node `22.23.1` / npm `10.9.8` |

只读执行 `codex --version`、`codex mcp add --help`，通过 `-c` 为一个临时 placeholder server 执行 `mcp get`，确认 URL、`http_headers.Authorization`、三工具限制和 timeout 配置被解析。`required` 的错误类型探针被准确拒绝，确认该键不是被静默忽略。没有运行 `mcp add`、修改 trust、登录、升级 Codex、切换账户/提供方或启动模型。

SDK 实际自动协商协议为 `2026-07-28`（modern）；测试另覆盖 legacy stateless 路径及不签发 session ID。这个值属于 SDK fixture，**不是已观测的 Codex 协商协议**。原生 Codex 的实际协议、工具 transcript、provider/model/usage 及消费结果仍待 Owner 体验；未知不填零。

## 4. 实际验证结果

最终 Windows 命令（工作目录 `I:\ados-p3\prototype\ados-local`）：

```powershell
$env:ADOS_AUTHORITY_LAKE='I:\IAN\idea\ados-governed-local-work-v0.1\prototype\ados-local\.ados-local\toolchains\lean-4.36.0-windows\bin\lake.exe'
npm.cmd run verify:governance
```

Lean 可执行文件沿用现有安装，只读使用；构建与验证输出写入新 checkout。

| 检查 | 实际结果 |
| --- | --- |
| 最终 `verify:governance` | exit 0；typecheck 与 clean build PASS |
| 主 Node 测试 | **382/382 PASS，0 fail，0 skip**；27.519 秒 |
| Authority Lean kernel／TypeScript parity | **1/1 PASS，0 skip**；8.569 秒；输出原公理依赖 |
| Governance Lean／TypeScript parity | **1/1 PASS，0 skip**；1.365 秒 |
| 浏览器扩展回归 | **20/20 PASS，0 skip** |
| 合同检查 | **PASS_CONTRACTS**；9 份 vendored contract/schema snapshots 及严格语义验证通过 |
| 原有 bounded scenarios | **10 个实际场景通过**，保留 SYNTHETIC_CONTROL / OWNER_ACCEPTANCE_PENDING |
| 阶段 3 定向回归 | **32/32 PASS，0 skip**；已包含在主套件中，不重复相加 |
| 成功结果的实际 HTTP 丢失补测 | **PASS，exit 0**；服务端已投影 PASS 结果后销毁真实 socket、客户端未收到 headers，再通过 SDK 回读完全相同 receipt/digest；仍一次 worker/effect/额度，无取消或接受 |
| 原阶段 2 实际账本的副本回放 | **PASS**；15 事件、1 个 v3 任务、1 次 verifier PASS、2 个原模型调用；原 DB/WAL/SHM 前后摘要均相同，投影和 stored pins 不变；原接受状态仍待 Owner |
| Linux `/mnt/i` DrvFS 首次运行 | **21/22 PASS，1 fail，0 skip**。唯一失败：挂载未启用 POSIX metadata，权限读回 `0777` 而非 `0600`。保留失败日志，没有放松断言或改变 Windows ACL。 |
| 原生 Linux ext4 重验 | **22/22 PASS，0 fail，0 skip，exit 0**；clean build 15.609 秒，测试 38.866 秒。同一提交、同一套未修改测试，隔离辅助目录 `/home/ian/ados-phase3-9543a013-gAMGsXjq`；产品 checkout/runtime 仍在 `I:\ados-p3`。 |

Linux 使用该精确提交的 `git archive`，没有覆盖 Windows dist 或 node_modules。WSL 直接访问 npm registry 超时，改用 66 份锁定 integrity 的公共包缓存做离线安装，另使用官方 `better-sqlite3@12.11.1` Linux ABI127 预构建。Linux Node tar SHA-256 `9749e988f437343b7fa832c69ded82a312e41a03116d766797ac14f6f9eee578` 已对照官方 SHASUMS；SQLite 预构建 SHA-256 `94ce113ea2d9347fcd1cf8e46445cc271d1dbd02d05a64aa460442222f023b11` 已核对发布资产摘要。未升级用户全局工具。

Linux 两次产品测试都运行 `npm run build` 后执行以下原样命令；ext4 上包含 `0600` 的同一权限断言通过。辅助 `/tmp` 路径还曾在 WSL 空闲重启后消失，导致一次测试命令找不到 cwd（0 个测试运行），原日志保留，不算产品测试失败或通过。

```text
node --test dist/test/governance-v4-mcp.test.js dist/test/governance-v4-runtime.test.js dist/test/governance-v4-recovery.test.js dist/test/governance-v4-console.test.js
```

Linux 只执行上述直接受影响套件，未声称在 Linux 重跑全部历史套件或 Lean；完整总验证在 Windows 执行。

开发期曾发现暂停后延迟提案虽被存储拒绝，但返回缺少明确原因与 source 引用；已修复并由最终回归覆盖。另修正了测试中的固定时钟与“新来源等于新效果”的错误预期。没有修改数值容差、删点规则或 verifier 来获得通过。

## 5. P3 验收映射与边界

| 合同项 | 离线证据／结论 |
| --- | --- |
| P3-01 | initialize/list/read 不产生业务效果；未批准提案无 grant/worker；storage/runtime/MCP 测试通过。 |
| P3-02 | 严格 schema 拒绝 actor/approval/path/method 等额外字段，未知 operation、错 capability/adapter、伪 Owner context 均被拒绝；schema 合法的业务拒绝保留完整来源。 |
| P3-03 | 官方 SDK 实际发现且只发现三个工具，经 loopback 调用真实应用、worker、verifier，再读取结构化结果。 |
| P3-04 | 人为 checkpoint 的真实 worker 未阻塞工具确认或 Owner pause；关闭仍观察原 worker。 |
| P3-05 | 相同 native invocation+payload 复用 source，冲突拒绝；换 native/request ID 或缺 metadata 仍只有一次效果、预约、worker。 |
| P3-06 | source、intent 的实际子进程崩溃后重开；新 activation/ID 不能恢复；当前 Owner CONTINUE 指定原对象后首次派发，原 payload/time 保留。存储实例替换后不能重建 intake claim。 |
| P3-07 | dispatch-before-spawn 实际崩溃保持 UNKNOWN；额外实际断开 PASS 响应后回读摘要不变、无重跑。 |
| P3-08 | pause/cancel/expiry/close 与最后启动检查、实际 lease 替换、真实 HTTP abort、活动 keep-alive 关闭均覆盖。 |
| P3-09 | 正常 HTTP 完成不取消业务；重复 close 清理一次；旧配置/凭据不能连接另一任务；重开观察不执行。 |
| P3-10 | loopback、凭据、Host/Origin、streamed body 与返回大小、8 HTTP/1 准入上限通过；诊断仅固定原因码。Linux DrvFS 权限限制如上单列。 |
| P3-11 | 五份科学产物与原 source/action/effect/result 绑定；无虚构模型记录；原生文字不能接受；文件篡改读取/接受拒绝。 |
| P3-12 | v1/v2/v3 replay/pins 保持；原 `I:\ados-p2` 可执行程序实际拒绝 v4 event/record；真实历史 v3 账本副本校验保留原事实。 |
| P3-13 | 原差拟合、统计量、大偏置/行序、退化与篡改语义由完整 382 项测试覆盖；原科学模块无改动。 |
| P3-14 | 真实 Windows PTY + 注入式 synthetic controller、实际 SDK、Chrome 原文件成果页已检查；自动化还覆盖接受、拒绝、重开和退出。**原生 Codex 对话与真实 Owner 接受未运行，故本项仅离线产品路径完成，live 部分待 Owner。** |

## 6. 可检查的本地证据与候选

统一证据目录：`I:\ados-p3\prototype\ados-local\.ados-local\phase3-evidence\9543a013b121a1b9839279849f9fbeb2e0f6446f`。

- [Windows 总验证原始日志](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/windows-verify-governance.log)
- [实际 SDK 协议及结构化返回](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/sdk-protocol-observation.json)
- [最终实际终端 transcript](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/terminal/console-transcript.txt) 与 [记录/返回](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/terminal/records.json)
- [实际页面、全部链接及构建核对](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/final-evidence.json)
- [响应丢失补测](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/lost-result-response.json)；同目录保留 `.mjs` 脚本，SHA-256 `b3cade5c0ce8e0b53fafbf0380f2ae7757f1030d8c201d847bc7afa5b1eac65c`
- [真实历史 v3 只读副本验证](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/legacy-v3-copy/readonly-replay-summary.json)
- [Linux DrvFS 首次构建](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/linux-build.log) 与 [首次测试原始日志（含权限失败）](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/linux-affected-tests.log)
- [Linux ext4 全通过日志](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/linux-ext4-affected-tests.log)、[完整执行环境/命令/结果](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/linux-execution.json) 及 [Linux 科学证据归档（排除凭据配置）](../.ados-local/phase3-evidence/9543a013b121a1b9839279849f9fbeb2e0f6446f/linux-ext4-runtime-evidence.tar.gz)

最终终端演练任务 `gov:8873eb86-4632-47fe-a317-ad914fb7622b` 的[实际只读成果页](../.ados-local/governance-tests/phase3-terminal-jHxV0w/views/gov_8873eb86-4632-47fe-a317-ad914fb7622b.html)由真实 Chrome 打开，已观察状态卡、synthetic 标识、拟合/残差图和科学报告。页面 8 个本地文件链接及 2 个图像引用全部解析到现存受管文件，JSON/SVG 解析、全部 effect artifact digest 校验通过。核对其 120 个编译模块摘要与最终代码构建一致；退出后 lease 已释放、临时配置已清理。此前完整拒绝/重开终端演练也保存在 `terminal-preliminary/`，没有覆盖其原账本。

该候选仍为 synthetic 的 `OWNER_ACCEPTANCE_PENDING`：

- candidate：`sha256:edc481709413f889aa6ee2e7e727d04b6aa16cf908f537290eb125bd01d92c6b`
- result：`sha256:524a3c30e8a55cfdc96dadddf31b35ae3788caa47ed3ba19c1f9d913d372a9af`
- 实际数值：n=36，intercept=-0.2623230737740414，slope=1.0021168180204545，SSE=26.617398529422683，残差标准差=0.8847963961443779，R²=0.9999937458837117（defined）。这些是科学核验结果，不是仪器合格判定或模型解释核验。

这些本地日志和任务数据保留在 gitignored runtime，避免把临时配置/凭据提交到仓库。本报告为唯一实施报告。

## 7. Owner 最短真实体验步骤

1. 在 Windows PowerShell 执行：

   ```powershell
   Set-Location I:\ados-p3\prototype\ados-local
   npm.cmd run governance
   ```

2. 选择 **7**，核对公开 Norris 卡片，明确选择“批准所示任务并打开 Codex 连接”。保持 ADOS 终端运行；此时没有启动 worker。
3. 在另一终端执行 ADOS 显示的 `codex -C "绝对连接目录"`。由你处理原生 project trust 提示，沿用现有账户/模型/提供方；无需搬运 ID、digest、bearer 或编辑全局配置。
4. 在这**一段原生 Codex 对话**中请求：“使用连接的 ADOS 任务完成校准，读取验证结果，解释拟合情况和限制。”
5. Codex 返回后，在 ADOS 按回车刷新，选择 `report` 检查实际产物，再明确 `accept` 或 `reject`。可以 `pause`/`cancel`；中断留下的来源/intent 只通过显示当前目标的 `continue` 恢复。`q` 有序关闭。

这一步尚未执行。原生 Codex 可能产生 ADOS 未观测的多次模型请求；没有虚构 request/token/金额上限。失败不自动重试或切换模型。旧 `I:\ados-p1`（HEAD `95790e2b185b08e9dfba5ec44b590e3ed44c2d51`）、`I:\ados-p2`（HEAD `2291b6f438408d9151ea6a4d6165b6e57cdf3e14`）、原构建、账本、历史证据及 stored pins 均保留。本次在本地候选交付处停止。
