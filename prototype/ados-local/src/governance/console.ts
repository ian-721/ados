import { randomUUID } from "node:crypto";
import { userInfo } from "node:os";
import { createInterface } from "node:readline";
import { GovernanceCoordinator, readGovernanceStatus } from "../coordinator/governance.js";
import { SIGNAL_PROFILE, SOFTWARE_PROFILE } from "../profiles/governance-profiles.js";
import { governanceCardDigest, type GovernanceRecord, type GovernanceReceipt, type GovernanceDecisionAction, type GovernanceRestriction } from "./storage-types.js";
import { buildGovernanceView, renderGovernanceConsole, terminalSafeText } from "./view.js";

export function requireOwnerChannel(): void {
  if (process.stdin.isTTY !== true || process.stdout.isTTY !== true) throw new Error("OWNER_CHANNEL_REQUIRED:请在本地交互终端运行 npm run governance；管道、环境变量或自动 yes 均不能批准。");
}

/** Called only in response to a real TTY command. The enum states the local-host assumption, not general human authentication. */
export function makeOwnerReceipt(record: GovernanceRecord, action: GovernanceDecisionAction, reason: string): GovernanceReceipt {
  requireOwnerChannel();
  if ((action === "ACCEPT" || action === "REJECT") && record.candidate === null) throw new Error("VERIFICATION_FAILED:尚无当前候选");
  return {
    receipt_id: `owner-console-${randomUUID()}`, delegation_id: record.delegation_id, action,
    actor_id: `local-owner:${userInfo().username}`, controller_id: "local-owner-console/v0.1", authn_method: "os_user_presence",
    candidate_digest: action === "ACCEPT" || action === "REJECT" ? record.candidate!.digest : governanceCardDigest(record),
    expected_revision: record.revision, issued_at: new Date().toISOString(), reason,
  };
}

export function parseConsoleRestriction(record: GovernanceRecord, argumentsText: string): GovernanceRestriction {
  if (argumentsText === "B") {
    if (!record.current_scope.some(scope => scope.resource === "B")) throw new Error("SCOPE_MISMATCH:当前范围没有 B；不能改变输入或方法。");
    return { allowed_actions: record.current_scope.filter(scope => scope.resource !== "B"), max_effects: record.current_max_effects };
  }
  const quota = /^quota (0|[1-9]\d*)$/.exec(argumentsText);
  if (quota !== null) {
    const maximum = Number(quota[1]);
    if (!Number.isSafeInteger(maximum) || maximum > record.current_max_effects) throw new Error("SCOPE_MISMATCH:restrict 只能降低效果次数上限。");
    return { allowed_actions: record.current_scope, max_effects: maximum };
  }
  throw new Error("INVALID_INPUT:使用 restrict B 移除 B，或 restrict quota <次数> 降低上限；改变输入/方法需要新委托。");
}

export function displayedDecisionIsCurrent(displayed: GovernanceRecord | null, current: GovernanceRecord): boolean {
  return displayed !== null && displayed.delegation_id === current.delegation_id &&
    displayed.revision === current.revision && governanceCardDigest(displayed) === governanceCardDigest(current);
}

export function ownerRestorableRecords(records: readonly GovernanceRecord[]): GovernanceRecord[] {
  return records.filter(record => !record.seed.synthetic);
}

/** Only the existing CLI dispatches this entry. No synthetic controller or approval bypass is exposed. */
export async function governanceMain(args: readonly string[], packageRoot = process.cwd()): Promise<void> {
  if (args[0] === "status") {
    if (args[1] === undefined || args.length > 3 || (args[2] !== undefined && args[2] !== "--json")) throw new Error("INVALID_INPUT:governance status <delegation-id> [--json]");
    const record = readGovernanceStatus(packageRoot, args[1]);
    const view = buildGovernanceView(record);
    process.stdout.write(args[2] === "--json" ? `${JSON.stringify(view, null, 2)}\n` : renderGovernanceConsole(view));
    return;
  }
  if (args.length > 0 && (args[0] !== "open" || args.length !== 2 || args[1] === undefined)) throw new Error("INVALID_INPUT:使用 governance、governance open <delegation-id> 或 governance status <delegation-id> --json。");
  requireOwnerChannel(); // Before opening any writable store or creating preparation records.
  const coordinator = new GovernanceCoordinator({ packageRoot });
  const terminal = createInterface({ input: process.stdin, output: process.stdout, terminal: true, historySize: 0 });
  let selected = false;
  let displayedRecord: GovernanceRecord | null = null;
  let closing = false;
  let driving: Promise<void> | null = null;
  let commands = Promise.resolve();
  let finish!: () => void;
  const finished = new Promise<void>(resolve => { finish = resolve; });
  const printError = (error: unknown): void => { process.stdout.write(`\n未执行该操作：${terminalSafeText(error instanceof Error ? error.message : error)}\n`); };
  const printCurrent = (): void => {
    if (!selected || closing) return;
    displayedRecord = coordinator.current();
    process.stdout.write(renderGovernanceConsole(buildGovernanceView(displayedRecord)));
    process.stdout.write(`只读结果页：${terminalSafeText(coordinator.report())}\n`);
  };
  const prompt = (): void => { if (!closing) { terminal.setPrompt("governance> "); terminal.prompt(); } };
  const shutdown = async (reason: string): Promise<void> => {
    if (closing) return;
    closing = true;
    try {
      if (selected) {
        const record = coordinator.current();
        if (record.control_state === "OPEN" && record.grant !== null) {
          displayedRecord = record;
          process.stdout.write(renderGovernanceConsole(buildGovernanceView(record)));
          await coordinator.control(makeOwnerReceipt(record, "PAUSE", reason));
          process.stdout.write("\n已关闭新业务准入；等待当前 worker 完成观察后退出。需要立即终止请在会话中使用 cancel。\n");
        }
      }
      await coordinator.close();
      if (driving !== null) await driving;
    } catch (error) { printError(error); }
    finally { terminal.close(); process.off("SIGINT", onInterrupt); finish(); }
  };
  const onInterrupt = (): void => { void shutdown("Owner ended the local console with Ctrl-C; orderly PAUSE"); };
  const launch = (): void => {
    const record = coordinator.current();
    if (driving !== null || record.grant === null || record.control_state !== "OPEN" || record.has_unknown) return;
    driving = coordinator.start().catch(printError).finally(() => {
      driving = null;
      if (!closing) { printCurrent(); prompt(); }
    });
  };
  const handle = async (line: string): Promise<void> => {
    if (closing) return;
    const input = line.trim();
    const space = input.indexOf(" ");
    const command = (space < 0 ? input : input.slice(0, space)).toLowerCase();
    const rest = space < 0 ? "" : input.slice(space + 1).trim();
    if (command === "quit" || command === "exit" || command === "q") { await shutdown("Owner entered quit; orderly PAUSE"); return; }
    if (command === "inspect" || command === "help" || command === "") { printCurrent(); prompt(); return; }
    let record = coordinator.current();
    if (command === "continue") {
      if (!displayedDecisionIsCurrent(displayedRecord, record)) { printCurrent(); process.stdout.write("当前卡片已更新。请核对后再次输入 continue；尚未启动。\n"); prompt(); return; }
      if (record.control_state !== "OPEN" || record.grant === null) throw new Error("AUTHORITY_CLOSED:continue 仅继续已批准且 OPEN 的原范围；暂停请使用 resume。");
      process.stdout.write("继续原许可内的工作；每次效果会重新核查当前范围、输入、期限与未决事实。\n");
      launch(); prompt(); return;
    }
    let action: GovernanceDecisionAction;
    let restriction: GovernanceRestriction | undefined;
    if (command === "approve") action = "APPROVE";
    else if (command === "pause") {
      if (record.grant === null) throw new Error("OWNER_CHANNEL_REQUIRED:尚未批准，没有正在执行的业务需要暂停；可 restrict 或 cancel。");
      action = "PAUSE";
    } else if (command === "resume") action = "RESUME";
    else if (command === "restrict") { action = "RESTRICT"; restriction = parseConsoleRestriction(record, rest); }
    else if (command === "cancel") action = "CANCEL";
    else if (command === "accept") action = "ACCEPT";
    else if (command === "reject") {
      if (rest === "") throw new Error("INVALID_INPUT:reject 需要写明拒绝当前候选的原因。");
      action = "REJECT";
    } else throw new Error("INVALID_INPUT:未知命令。输入 inspect 查看当前可用动作。");
    if (action === "PAUSE" || action === "CANCEL") {
      // A stop request applies immediately to a freshly displayed state; it never expands authority.
      printCurrent(); record = coordinator.current();
    } else if (!displayedDecisionIsCurrent(displayedRecord, record)) {
      printCurrent();
      process.stdout.write(`当前卡片或候选已更新。请核对后再次输入 ${terminalSafeText(command)}；本次没有记录决定。\n`);
      prompt(); return;
    }
    if ((action === "ACCEPT" || action === "REJECT") && !buildGovernanceView(record).available_actions.includes("accept")) throw new Error("VERIFICATION_FAILED:当前候选尚不可验收。");
    const reason = action === "RESTRICT" ? `Owner requested ${input}` : rest || `Owner entered ${command} for the displayed current card`;
    await coordinator.control(makeOwnerReceipt(record, action, reason), restriction);
    printCurrent();
    if (action === "APPROVE" || action === "RESUME" || action === "RESTRICT") launch();
    prompt();
  };
  terminal.on("SIGINT", onInterrupt);
  process.on("SIGINT", onInterrupt);
  terminal.once("close", () => { void shutdown("Owner closed the local input channel; orderly PAUSE"); });
  try {
    if (args[0] === "open") {
      await coordinator.open(args[1]!);
      selected = true;
    } else {
      process.stdout.write("\nADOS · Governed Local Work v0.1\n新委托先显示实际范围，approve 才会开始真实本地工作。\n1  分析固定合成数据 A/B\n2  一次性 Git fixture 的固定加法修复\n3  恢复已有委托（恢复本身不批准或执行）\nq  退出\n");
      const question = (label: string): Promise<string> => new Promise(resolveAnswer => {
        let settled = false;
        const settle = (answer: string): void => { if (!settled) { settled = true; terminal.off("close", onClose); resolveAnswer(answer); } };
        const onClose = (): void => settle("q");
        terminal.once("close", onClose);
        terminal.question(label, settle);
      });
      const choice = (await question("选择 1 / 2 / 3 / q：")).trim();
      if (closing) return;
      if (choice === "q" || choice === "quit") { await shutdown("Owner left selection menu"); return; }
      if (choice === "1" || choice === "2") {
        coordinator.create(choice === "1" ? SIGNAL_PROFILE : SOFTWARE_PROFILE);
        selected = true;
      } else if (choice === "3") {
        const records = ownerRestorableRecords(coordinator.list());
        process.stdout.write("仅列出真实 Owner 委托。SYNTHETIC_CONTROL 验证情景只供 status 或 HTML 只读查看，不属于用户委托。\n");
        for (const record of records) process.stdout.write(`${terminalSafeText(record.delegation_id)}  ${terminalSafeText(record.control_state)}  ${terminalSafeText(record.seed.goal)}\n`);
        if (records.length === 0) throw new Error("INVALID_INPUT:尚无可恢复的真实 Owner 委托；重新启动后选择 1 或 2。");
        const id = (await question("输入上述 delegation ID：")).trim();
        if (closing) return;
        await coordinator.open(id); selected = true;
      } else throw new Error("INVALID_INPUT:请选择 1、2、3 或 q。");
    }
    printCurrent();
    process.stdout.write("说明：approve 立即开始真实工作；continue 继续 OPEN 的原许可；pause 等当前步骤结束；cancel 请求终止；quit 有序暂停。\n");
    terminal.on("line", line => {
      commands = commands.then(() => handle(line)).catch(error => { printError(error); prompt(); });
    });
    prompt();
    await finished;
  } finally {
    if (!closing) await shutdown("Owner console ended; orderly PAUSE");
  }
}