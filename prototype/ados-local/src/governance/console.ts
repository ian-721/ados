import { randomUUID } from "node:crypto";
import { userInfo } from "node:os";
import { createInterface } from "node:readline";
import { GovernanceCoordinator, readGovernanceRecordStatus, safeGovernanceName, type GovernanceTestHost, type GovernanceModelServices } from "../coordinator/governance.js";
import { SIGNAL_PROFILE, SOFTWARE_PROFILE, planProfile, profileFixturePath } from "../profiles/governance-profiles.js";
import { governanceCardDigest, type GovernanceRecord, type GovernanceReceipt, type GovernanceDecisionAction, type GovernanceRestriction } from "./storage-types.js";
import { buildGovernanceView, renderGovernanceConsole, terminalSafeText } from "./view.js";
import { execFile } from 'node:child_process';
import { resolve, join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sha256Text } from '../canonical/index.js';
import type { AnyGovernanceRecord } from './version-dispatcher.js';
import { governanceDecisionDigestV2, type GovernanceReceiptV2, type GovernanceDecisionV2, type GovernanceRecordV2 } from './v2-types.js';
import { buildGovernanceV2View, renderGovernanceV2Console, renderGovernanceV2Brief } from './v2-view.js';
import { assertCurrentV2Preview, displayedV2DecisionIsCurrent, makeOwnerReceiptV2, parseResourceSelection, prepareConsoleDecisionV2, renderConsoleDecisionV2, renderApprovalV2 } from './console-v2.js';
import { GovernedTaskApplication, readTaskList, type DecisionPreview } from '../application/governed-task.js';
import { authenticateLocalOwner, authenticateSyntheticController } from '../application/owner-context.js';
import { configuredDeepSeekBinding, configuredModelServices } from '../application/model-configuration.js';
import { buildGovernanceV3View, renderGovernanceV3Brief, renderGovernanceV3Console } from './v3-view.js';
import { displayedV3DecisionIsCurrent, renderApprovalV3, renderDecisionV3 } from './console-v3.js';
import { governanceCardDigestV3, type GovernanceRecordV3 } from './v3-types.js';
import { buildGovernanceV4View, renderGovernanceV4Brief, renderGovernanceV4Console } from './v4-view.js';
import { displayedV4DecisionIsCurrent, renderApprovalV4, renderDecisionV4 } from './console-v4.js';
import type { GovernanceRecordV4 } from './v4-types.js';
import { openTaskMcp, type TaskMcpConnection } from '../adapters/mcp/server.js';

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

function assertConsoleBinding(record: AnyGovernanceRecord, packageRoot: string): void {
  const binding = record.seed.inputs.implementation as { node_version: string; node_digest: string; lock_digest: string; modules: Record<string, string>; trusted_modules?: Record<string, string> };
  const base = new URL('../coordinator/governance.js', import.meta.url);
  if (binding.node_version !== process.version || binding.node_digest !== sha256Text(readFileSync(process.execPath)) ||
      binding.lock_digest !== sha256Text(readFileSync(join(packageRoot, 'package-lock.json'))) ||
      Object.entries({ ...binding.modules, ...binding.trusted_modules }).some(([path, digest]) => sha256Text(readFileSync(fileURLToPath(new URL(path, base)))) !== digest)) {
    throw new Error('SCOPE_MISMATCH:pinned implementation 不匹配；已保留旧任务，未获取写 lease。请用原固定构建处理；本构建可创建新任务。');
  }
}

/** Open only the exact report produced for the current coordinator, never input text. */
export async function openGovernanceReport(coordinator: GovernanceCoordinator, opener = openLocalFile): Promise<string> {
  const expected = resolve(coordinator.runtimeRoot, 'views', `${safeGovernanceName(coordinator.currentRecord().delegation_id)}.html`);
  const actual = resolve(coordinator.report());
  if (actual !== expected) throw new Error('INVALID_REPORT_PATH');
  try { await opener(actual); }
  catch (error) { throw new Error(`成果页打开失败：${error instanceof Error ? error.message : String(error)}；完整路径：${actual}`); }
  return actual;
}

function openLocalFile(path: string): Promise<void> {
  return new Promise((done, fail) => {
    // The path is data on stdin, not PowerShell code; no shell or user URL is evaluated.
    if (process.platform === 'win32') {
      const child = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '$p=[Console]::In.ReadToEnd(); Start-Process -FilePath $p -ErrorAction Stop'],
        { windowsHide: true, timeout: 10000 }, error => error ? fail(error) : done());
      child.stdin?.on('error', fail);
      child.stdin?.end(path);
    } else execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [path], { timeout: 10000 }, error => error ? fail(error) : done());
  });
}

interface ConsoleTestHost extends GovernanceTestHost {
  readonly onCoordinator?: (coordinator: GovernanceCoordinator) => void;
  readonly openReport?: (path: string) => Promise<void>;
  readonly modelServices?: GovernanceModelServices;
  readonly onConnection?: (connection: TaskMcpConnection) => void;
}
interface ConsoleSessionOptions {
  readonly packageRoot?: string;
  readonly input: Readable;
  readonly output: Writable;
  /** Explicit isolated test host, never supplied by governanceMain, argv or environment. */
  readonly testHost?: ConsoleTestHost;
  readonly runtimeRoot?: string;
  readonly openId?: string;
}

/** One input stream and one coordinator at a time. Production always checks the real TTY. */
export async function governanceConsoleSession(options: ConsoleSessionOptions): Promise<void> {
  if (!options.testHost) requireOwnerChannel();
  const packageRoot = options.packageRoot ?? process.cwd();
  const terminal = createInterface({ input: options.input, output: options.output, terminal: options.input === process.stdin && process.stdin.isTTY === true, historySize: 0 });
  const lines: string[] = [];
  let ended = false, wake: (() => void) | undefined;
  let coordinator: GovernanceCoordinator | undefined;
  const phase3Root = options.runtimeRoot ?? join(packageRoot, '.ados-local/governance-phase3');
  const historyRoots = options.runtimeRoot ? [options.runtimeRoot] : [join(packageRoot, '.ados-local/governance-v1'), phase3Root];
  const observedTasks = () => historyRoots.flatMap(runtimeRoot => readTaskList(packageRoot, runtimeRoot).map(record => ({ record, runtimeRoot })));
  const connections = new Map<GovernanceCoordinator, TaskMcpConnection>();
  const connecting = new Map<GovernanceCoordinator, Promise<TaskMcpConnection>>();
  const applications = new WeakMap<GovernanceCoordinator, GovernedTaskApplication>();
  const application = (host: GovernanceCoordinator): GovernedTaskApplication => {
    let app = applications.get(host); if (!app) { app = new GovernedTaskApplication(host); applications.set(host, app); } return app;
  };
  const ownerContext = () => options.testHost ? authenticateSyntheticController(options.testHost) : authenticateLocalOwner();
  const taskHosts = new Set<GovernanceCoordinator>();
  const closing = new Map<GovernanceCoordinator, Promise<void>>();
  let signalEnd!: () => void;
  const ending = new Promise<void>(done => { signalEnd = done; });
  const output = (text: string): void => { options.output.write(text); };
  const onLine = (line: string): void => { if (!ended) { lines.push(line); wake?.(); } };
  const onEnd = (): void => {
    if (ended) return;
    ended = true; lines.length = 0; signalEnd(); wake?.();
    // Start closing the captured host now, even while an external opener is pending.
    if (coordinator) void closeHost(coordinator).catch(errorText);
  };
  const onInterrupt = (): void => { lines.length = 0; onEnd(); terminal.close(); };
  terminal.on('line', onLine); terminal.on('close', onEnd); terminal.on('SIGINT', onInterrupt);
  if (options.input === process.stdin) process.on('SIGINT', onInterrupt);
  const EXIT = Symbol('exit'), BACK = Symbol('back');
  const read = async (prompt: string): Promise<string> => {
    output(prompt);
    while (!lines.length && !ended) await new Promise<void>(done => { wake = done; });
    wake = undefined;
    if (ended || !lines.length) throw EXIT;
    const line = lines.shift()!.trim();
    if (['q', 'quit', 'exit'].includes(line)) throw EXIT;
    if (['back', 'menu', '返回'].includes(line)) throw BACK;
    return line;
  };
  const errorText = (error: unknown): void => output(`操作未完成：${terminalSafeText(error instanceof Error ? error.message : String(error))}\n`);
  const isInputError = (error: unknown): boolean => error instanceof Error && /^(INVALID_INPUT|SCOPE_MISMATCH):/.test(error.message);
  const select = async (label: string, available: readonly string[], defaults: readonly string[], empty = false): Promise<readonly string[]> => {
    while (true) {
      output(`${label}：${available.map((item, index) => `${index + 1}=${item}`).join('，')}${empty ? '；-=空计划' : ''}。可输入序号或精确资源；逗号分隔。\n`);
      const answer = await read(`ADOS 配置 · ${label} [回车=${defaults.join(',') || '-'}；back 返回；q 退出]> `);
      const tokens = answer.split(',').map(item => item.trim());
      const mapped = tokens.every(item => /^[1-9]\d*$/.test(item)) ? tokens.map(item => available[Number(item) - 1] ?? item).join(',') : answer;
      try { return parseResourceSelection(mapped || defaults.join(',') || '-', available, empty); }
      catch (error) { if (!isInputError(error)) throw error; errorText(error); }
    }
  };
  type Selection = { permissionResources: readonly string[]; requirementResources: readonly string[]; planResources: readonly string[] };
  const advanced = async (profile: string, defaults?: Selection): Promise<Selection> => {
    const resources = planProfile(profile, profileFixturePath(packageRoot)).resources;
    const permissionResources = await select('许可', resources, defaults?.permissionResources ?? resources);
    const requirementResources = await select('必交要求', resources, defaults?.requirementResources ?? resources);
    const planResources = await select('计划', resources, defaults?.planResources ?? requirementResources, true);
    return { permissionResources, requirementResources, planResources };
  };
  const receiptV2 = (record: GovernanceRecordV2, decision: GovernanceDecisionV2, reason: string): GovernanceReceiptV2 => {
    if (!options.testHost) return makeOwnerReceiptV2(record, decision, reason);
    if (!record.seed.synthetic) throw new Error('OWNER_CHANNEL_REQUIRED:测试通道不能控制真实任务');
    return { schema_version: 'governance-receipt/v0.2', receipt_id: `synthetic-console:${randomUUID()}`, delegation_id: record.delegation_id,
      actor_id: record.seed.owner_actor_id, controller_id: 'synthetic-test-controller/v0.1', authn_method: 'synthetic',
      decision, decision_digest: governanceDecisionDigestV2(decision), issued_at: options.testHost.now?.() ?? new Date().toISOString(), reason: `SYNTHETIC_CONTROL ${reason}` };
  };
  const closeHost = (host: GovernanceCoordinator): Promise<void> => {
    const existing = closing.get(host);
    if (existing) return existing;
    if (taskHosts.has(host)) {
      try { if (host.currentRecord().schema_version === 'governance-delegation/v0.4') application(host).closeAdmission(); }
      catch (error) { if (!(error instanceof Error && error.message === 'INVALID_INPUT:no delegation open')) throw error; }
    }
    connections.get(host)?.invalidate();
    const stopped = (async () => {
      try {
        const pending = connecting.get(host);
        const connection = connections.get(host) ?? (pending ? await pending : undefined);
        if (connection) { connection.invalidate(); await connection.close(); }
        if (taskHosts.has(host)) {
          let record: AnyGovernanceRecord | undefined;
          try { record = host.currentRecord(); }
          catch (error) { if (!(error instanceof Error && error.message === 'INVALID_INPUT:no delegation open')) throw error; }
          // close() already pauses unfinished work. An unaccepted candidate must
          // retain the same leave-task consequence, using the existing control API.
          if (record?.control_state === 'OPEN' && record.grant !== null && record.candidate !== null && record.schema_version !== 'governance-delegation/v0.3' && record.schema_version !== 'governance-delegation/v0.4') {
            const reason = 'Leave task: pause new admission; not acceptance';
            if (record.schema_version === 'governance-delegation/v0.2') {
              await host.controlV2(receiptV2(record, prepareConsoleDecisionV2(record, 'pause', ''), reason));
            } else await host.control(options.testHost ? {
              receipt_id: `synthetic-console:${randomUUID()}`, delegation_id: record.delegation_id, action: 'PAUSE',
              actor_id: record.seed.owner_actor_id, controller_id: 'synthetic-test-controller/v0.1', authn_method: 'synthetic',
              candidate_digest: governanceCardDigest(record), expected_revision: record.revision,
              issued_at: options.testHost.now?.() ?? new Date().toISOString(), reason,
            } : makeOwnerReceipt(record, 'PAUSE', reason));
          }
        }
      // A complete v3 candidate keeps its already-validated explanation context.
      // closeSession synchronously closes host admission and releases its lease;
      // it does not create another model turn or pretend the Owner accepted it.
      } finally { await application(host).closeSession(); }
    })();
    closing.set(host, stopped);
    return stopped;
  };
  const createHost = (runtimeRoot = options.runtimeRoot): GovernanceCoordinator => {
    const host = new GovernanceCoordinator({ packageRoot, modelServices: options.testHost?.modelServices ?? configuredModelServices(), ...(runtimeRoot ? { runtimeRoot } : {}), ...(options.testHost ? { testHost: options.testHost } : {}) });
    options.testHost?.onCoordinator?.(host); return host;
  };
  const connectTask = async (host: GovernanceCoordinator): Promise<void> => {
    if (ended || closing.has(host)) return;
    let connection = connections.get(host);
    if (!connection) {
      const record = host.currentV4();
      if (!buildGovernanceV4View(record).available_actions.includes('connect')) throw new Error('AUTHORITY_CLOSED:先批准或恢复当前许可');
      let pending = connecting.get(host);
      if (!pending) {
        pending = openTaskMcp({ port: application(host).agentPort(record.delegation_id), runtimeRoot: host.runtimeRoot, taskId: record.delegation_id });
        connecting.set(host, pending);
      }
      try { connection = await pending; } finally { connecting.delete(host); }
      connections.set(host, connection);
      if (ended || closing.has(host)) { connection.invalidate(); await connection.close(); return; }
      options.testHost?.onConnection?.(connection);
    }
    output(`临时 Codex 连接已打开。请保持本 ADOS 终端运行，在另一终端执行：\n${terminalSafeText(connection.command)}\n`);
    output('在原生 Codex 中请求：“使用连接的 ADOS 任务完成校准，读取验证结果，解释拟合情况和限制。”\n');
    output('Codex 的项目 trust 提示由你决定。ADOS 尚未自动发起提案或模型请求；可随时 pause、cancel 或 q。\n');
    output('Codex 返回后，在此按回车刷新候选，或输入 report 查看当前成果；接受仍需在本终端明确选择。\n');
  };
  const openObserved = async (host: GovernanceCoordinator, record: AnyGovernanceRecord): Promise<boolean> => {
    try { assertConsoleBinding(record, packageRoot); }
    catch (error) {
      errorText(error);
      output('以下为原账本历史观察，未获取写 lease、未重新核验或恢复执行。\n');
      output(record.schema_version === 'governance-delegation/v0.4' ? renderGovernanceV4Console(buildGovernanceV4View(record)) : record.schema_version === 'governance-delegation/v0.3' ? renderGovernanceV3Console(buildGovernanceV3View(record)) : record.schema_version === 'governance-delegation/v0.2' ? renderGovernanceV2Console(buildGovernanceV2View(record)) : renderGovernanceConsole(buildGovernanceView(record)));
      return false;
    }
    if (record.schema_version === 'governance-delegation/v0.3' || record.schema_version === 'governance-delegation/v0.4') {
      output('只读历史观察：没有恢复模型或 worker；下列检查状态属于原记录，尚未重新核验。\n');
      output(record.schema_version === 'governance-delegation/v0.4' ? renderGovernanceV4Console(buildGovernanceV4View(record)) : renderGovernanceV3Console(buildGovernanceV3View(record)));
      while (true) {
        const answer = await read('ADOS 历史 · 1 进入当前任务操作（重新核验；不自动执行）／back／q> ');
        if (answer === '1' || answer === 'operate') break;
        output('尚未进入操作；只读查看不产生新的模型请求或业务效果。\n');
      }
      const current = application(host).read(record.delegation_id);
      if (current.last_event_hash !== record.last_event_hash) throw new Error('INVALID_INPUT:历史记录已变化，请重新查看');
    }
    taskHosts.add(host); await host.openRecord(record.delegation_id); return true;
  };
  let initialId = options.openId;
  let next = 'menu';
  try {
    while (!ended) {
      try {
        if (!coordinator) coordinator = createHost();
        let profile: string | undefined, selection: Selection | undefined;
        if (next === 'selected') { next = 'menu'; }
        else if (initialId) { const id = initialId; initialId = undefined; const found = observedTasks().find(item => item.record.delegation_id === id); if (!found) throw new Error('INVALID_INPUT:未找到任务'); if (resolve(coordinator.runtimeRoot) !== resolve(found.runtimeRoot)) { await closeHost(coordinator); coordinator = createHost(found.runtimeRoot); } if (!await openObserved(coordinator, found.record)) continue; }
        else {
          let choice = next === 'list' ? '3' : '';
          next = 'menu';
          while (!['1', '2', '3', '4', '5', '6', '7'].includes(choice)) {
            output('\nADOS 主菜单\n1  信号演示：选择要交付的拟合结果\n2  软件演示：固定加法修复\n3  已有任务（仅观察，不自动恢复）\n4  历史 v0.1 信号模板\n5  历史 v0.1 软件模板\n6  真实测量数据校准（DeepSeek）\n7  通过 Codex 使用公开 Norris 校准任务\nq  退出整个程序\n');
            choice = await read('ADOS 主菜单> ');
            if (/^npm(?:\.cmd)? run governance$/.test(choice)) output('你已在 ADOS 内。任务中输入 menu 返回主菜单；q 才退出到 PowerShell。\n');
            else if (!['1', '2', '3', '4', '5', '6', '7'].includes(choice)) output('请选择显示的 1–7 或 q；尚未创建任务。\n');
          }
          if (choice === '3') {
            const entries = observedTasks().filter(item => item.record.seed.synthetic === Boolean(options.testHost));
            const records = entries.map(item => item.record);
            if (!records.length) { output('尚无可打开的任务；返回主菜单。\n'); continue; }
            output('任务列表（打开只观察；旧构建绑定不匹配时保留旧任务，使用对应原构建）\n');
            records.forEach((record, index) => output(`${index + 1}  ${record.schema_version === 'governance-delegation/v0.2' ? terminalSafeText(buildGovernanceV2View(record).delivery_title) : terminalSafeText(record.seed.goal)} · ${record.control_state} · ${record.acceptance}\n`));
            let index = -1;
            while (index < 0 || index >= records.length) { const value = await read('ADOS 任务列表 · 序号／back／q> '); index = /^[1-9]\d*$/.test(value) ? Number(value) - 1 : -1; if (index < 0 || index >= records.length) output('无此序号，请按上方列表选择；没有打开或控制任务。\n'); }
            const record = records[index]!, entry = entries[index]!, current = readTaskList(packageRoot, entry.runtimeRoot).find(item => item.delegation_id === record.delegation_id);
            if (!current || current.last_event_hash !== record.last_event_hash) { output('任务列表已变化，请重新选择。\n'); next = 'list'; continue; }
            if (resolve(coordinator.runtimeRoot) !== resolve(entry.runtimeRoot)) { await closeHost(coordinator); coordinator = createHost(entry.runtimeRoot); }
            if (!await openObserved(coordinator, record)) continue;
          } else if (choice === '4' || choice === '5') coordinator.create(choice === '4' ? SIGNAL_PROFILE : SOFTWARE_PROFILE);
          else if (choice === '7') {
            if (resolve(coordinator.runtimeRoot) !== resolve(phase3Root)) { await closeHost(coordinator); coordinator = createHost(phase3Root); }
            output('准备公开 NIST Norris 校准任务；下方完整卡片等待明确批准，尚未打开连接或执行。\n');
            await application(coordinator).prepareExternal({
              userRequest: '对公开 Norris 数据做带截距线性校准，保留全部观测，交付拟合、残差与数据限制；不作仪器合格判定。',
              inputPath: join(packageRoot, 'fixtures/calibration/norris-calibration.csv'),
              metadata: { x_label: 'NIST 测量值', y_label: '客户仪器测量值', x_unit: '来源未说明', y_unit: '来源未说明', source_note: 'NIST StRD Norris；公开臭氧监测仪校准实测数据；保留 36 对观测；原 y x 列序转换为 x,y。' },
            });
          }
          else if (choice === '6') {
            const fixture = join(packageRoot, 'fixtures/calibration/norris-calibration.csv');
            output('选择一个 x,y CSV；只在本地准备内容绑定快照，批准前不调用模型。回车选择随包附带的公开 NIST Norris 实测数据。\n');
            const pathAnswer = await read('ADOS 校准 · CSV 路径 [回车=Norris；back／q]> ');
            const inputPath = resolve(pathAnswer || fixture);
            const norris = inputPath === resolve(fixture);
            const defaultRequest = '对这份二维测量数据做带截距的线性校准分析。保留原数据，给我拟合结果、残差图和数据问题说明；不要删点，不要改仪器，也不要把拟合好直接说成仪器合格。';
            const userRequest = await read('ADOS 校准 · 分析需求 [回车=带截距 OLS、全部观测、拟合与残差图；back／q]> ') || defaultRequest;
            const metadata = norris ? { x_label: 'NIST 测量值', y_label: '客户仪器测量值', x_unit: '来源未说明', y_unit: '来源未说明', source_note: 'NIST StRD Norris；公开臭氧监测仪校准实测数据；保留 36 对观测；原 y x 列序转换为 x,y。' } : {
              x_label: await read('ADOS 校准 · x 含义 [回车=x；back／q]> ') || 'x',
              y_label: await read('ADOS 校准 · y 含义 [回车=y；back／q]> ') || 'y',
              x_unit: await read('ADOS 校准 · x 单位 [回车=未知；back／q]> ') || '未知',
              y_unit: await read('ADOS 校准 · y 单位 [回车=未知；back／q]> ') || '未知', source_note: 'Owner 明确选择的本地 CSV；来源与单位按 Owner 提供信息记录。',
            };
            await application(coordinator).prepare({ userRequest, inputPath, metadata, binding: configuredDeepSeekBinding() });
          }
          else {
            profile = choice === '1' ? SIGNAL_PROFILE : SOFTWARE_PROFILE;
            if (choice === '1') {
              let value = '';
              while (!['1', '2', '3', 'a'].includes(value)) { output('交付目标：1 仅 A；2 仅 B；3 A 和 B；a 高级：分别配置许可／要求／计划\n'); value = await read('ADOS 新信号任务 · 目标（无默认批准；back／q）> '); if (!['1', '2', '3', 'a'].includes(value)) output('请选择 1、2、3 或 a。\n'); }
              if (value === 'a') selection = await advanced(profile);
              else { const resources = value === '1' ? ['A'] : value === '2' ? ['B'] : ['A', 'B']; selection = { permissionResources: [...resources], requirementResources: [...resources], planResources: [...resources] }; }
            } else selection = { permissionResources: ['src/add.mjs'], requirementResources: ['src/add.mjs'], planResources: ['src/add.mjs'] };
            coordinator.createV2(profile, selection);
          }
        }
        // All callbacks capture this task host, never a mutable coordinator for the next task.
        const host = coordinator;
        taskHosts.add(host);
        let live = true, driving: Promise<void> | undefined;
        const launch = (): void => {
          if (ended || closing.has(host)) return;
          if (driving) { output('当前任务仍在观察 worker；没有另启一次执行。\n'); return; }
          const current = host.currentRecord();
          driving = (current.schema_version === 'governance-delegation/v0.3' ? application(host).continueTask(current.delegation_id, current.revision, governanceCardDigestV3(current)) : host.start()).catch(errorText).finally(() => {
            driving = undefined;
            if (live && !ended) {
              const record = host.currentRecord();
              if (record.schema_version === 'governance-delegation/v0.2') output(renderGovernanceV2Brief(buildGovernanceV2View(record)));
              else if (record.schema_version === 'governance-delegation/v0.3') output(renderGovernanceV3Brief(buildGovernanceV3View(record)));
              output('状态有更新，按回车显示当前操作；旧序号不会用于新状态。\n');
              try { host.report(); } catch (error) { errorText(error); }
            }
          });
        };
        try {
          let stay = true;
          while (stay && !ended) {
            const displayed = host.currentRecord();
            const v2 = displayed.schema_version === 'governance-delegation/v0.2';
            const v3 = displayed.schema_version === 'governance-delegation/v0.3';
            const v4 = displayed.schema_version === 'governance-delegation/v0.4';
            const view = v2 ? buildGovernanceV2View(displayed) : null;
            const view3 = v3 ? buildGovernanceV3View(displayed) : null;
            const view4 = v4 ? buildGovernanceV4View(displayed) : null;
            if (v4) output(displayed.grant === null && displayed.control_state === 'OPEN' ? renderApprovalV4(displayed, join(host.runtimeRoot, 'runs')) : renderGovernanceV4Brief(view4!));
            else if (v3) output(displayed.grant === null && displayed.control_state === 'OPEN' ? renderApprovalV3(displayed, join(host.runtimeRoot, 'runs')) : renderGovernanceV3Brief(view3!));
            else if (view && displayed.grant === null && displayed.control_state === 'OPEN') output(renderApprovalV2(displayed as GovernanceRecordV2, join(host.runtimeRoot, 'runs')));
            else output(view ? renderGovernanceV2Brief(view) : renderGovernanceConsole(buildGovernanceView(displayed as GovernanceRecord)));
            const actions: [string, string][] = [];
            if (view4) {
              if (view4.available_actions.includes('approve')) actions.push(['approve', '批准所示任务并打开 Codex 连接']);
              actions.push(['report', '查看成果（只读）']);
              if (view4.available_actions.includes('accept')) actions.push(['accept', '接受当前科学候选'], ['reject', '拒绝当前候选']);
              if (view4.available_actions.includes('resume')) actions.push(['resume', '恢复原许可（不自动派发）']);
              if (view4.available_actions.includes('connect')) actions.push(['connect', connections.has(host) ? '显示当前 Codex 连接命令' : '打开 Codex 连接（不自动派发）']);
              if (view4.available_actions.includes('continue')) actions.push(['continue', '显式继续已保存来源或动作']);
              if (view4.available_actions.includes('pause')) actions.push(['pause', '暂停新增业务（保留结果读取）']);
              if (view4.available_actions.includes('cancel')) actions.push(['cancel', '取消任务并请求终止']);
            } else if (view3) {
              if (view3.available_actions.includes('approve')) actions.push(['approve', '批准所示任务与模型披露并开始']);
              actions.push(['report', '查看成果（只读）']);
              if (view3.available_actions.includes('accept')) actions.push(['accept', '接受完整候选'], ['reject', '拒绝当前候选']);
              if (view3.available_actions.includes('resume')) actions.push(['resume', '恢复原许可并重新检查']);
              if (view3.available_actions.includes('pause')) actions.push(['pause', '暂停新增模型与业务派发']);
              if (view3.available_actions.includes('continue')) actions.push(['continue', '显式继续缺失轮次（不重跑成功 OLS）']);
              if (view3.available_actions.includes('cancel')) actions.push(['cancel', '取消任务并请求终止']);
            } else if (view?.available_actions.includes('approve')) actions.push(['approve', '批准并开始'], ['adjust', '调整／高级设置']);
            else {
              actions.push(['report', '查看成果（只读）']);
              if (view?.available_actions.includes('accept')) actions.push(['accept', '接受本任务成果'], ['reject', '拒绝当前候选']);
              if (view?.available_actions.includes('resume')) actions.push(['resume', '恢复原许可并重新检查']);
              if (view?.available_actions.includes('pause')) actions.push(['pause', '暂停新增业务（当前 worker 可完成）']);
              if (view?.available_actions.includes('continue')) actions.push(['continue', view.effects.some(effect => effect.status === 'INTENT_RECORDED') ? '尝试恢复未派发动作（重新检查）' : '继续当前计划（重新检查）']);
              if (view?.available_actions.includes('cancel')) actions.push(['edit', '调整要求／许可／计划'], ['cancel', '取消任务并请求终止']);
            }
            actions.push(['inspect', '完整详情'], ['new', '新任务（关闭新增业务并等待当前观察）'], ['list', '任务列表（关闭新增业务并等待当前观察）'], ['menu', '返回主菜单（关闭新增业务并等待当前观察）'], ['quit', '退出程序（有序关闭）']);
            actions.forEach(([_, label], index) => output(`${index + 1} ${label}${index % 2 === 1 || index === actions.length - 1 ? '\n' : '  |  '}`));
            let input: string;
            try { input = await read('ADOS 当前任务> '); } catch (error) { if (error === BACK) { stay = false; continue; } throw error; }
            if (!input) continue;
            if (/^npm(?:\.cmd)? run governance$/.test(input)) { output('当前已在 ADOS；menu 返回主菜单，new 新任务，q 退出到 PowerShell。\n'); continue; }
            try {
              const explicitlyTypedStop = (v3 || v4) && (input === 'pause' || input === 'cancel');
              if (/^\d+$/.test(input)) {
                const index = Number(input) - 1;
                if (!actions[index]) throw new Error('INVALID_INPUT:请选择本次显示的序号');
                const current = host.currentRecord();
                const sameCard = current.schema_version === 'governance-delegation/v0.4' && displayed.schema_version === current.schema_version ? displayedV4DecisionIsCurrent(displayed, current) : current.schema_version === 'governance-delegation/v0.3' && displayed.schema_version === current.schema_version ? displayedV3DecisionIsCurrent(displayed, current) : current.schema_version === 'governance-delegation/v0.2' && displayed.schema_version === current.schema_version
                  ? displayedV2DecisionIsCurrent(displayed, current) : current.schema_version === 'governance-delegation/v0.1' && displayed.schema_version === current.schema_version && displayedDecisionIsCurrent(displayed, current);
                if (!sameCard || JSON.stringify(current.effects) !== JSON.stringify(displayed.effects)) { output('菜单已过期；请核对刷新后的操作重新选择，未执行旧序号。\n'); continue; }
                input = actions[index]![0];
              }
              if (input === 'quit') throw EXIT;
              if (['new', 'list', 'menu'].includes(input)) { next = input === 'list' ? 'list' : 'menu'; stay = false; continue; }
              if (input === 'report' || input === '查看成果') { const path = await Promise.race([openGovernanceReport(host, options.testHost?.openReport), ending.then(() => { throw EXIT; })]); if (ended) throw EXIT; output(`已请求打开只读成果页：${terminalSafeText(path)}\n`); continue; }
              if (input === 'inspect') { output(v4 ? renderGovernanceV4Console(buildGovernanceV4View(host.currentV4())) : v3 ? renderGovernanceV3Console(buildGovernanceV3View(host.currentV3())) : view ? renderGovernanceV2Console(buildGovernanceV2View(host.currentV2())) : renderGovernanceConsole(buildGovernanceView(host.current()))); output(`只读成果页：${terminalSafeText(host.report())}\n`); continue; }
              if (input === 'help') { output(v4 ? '本任务只有固定公开 Norris 输入和既有 OLS 操作。approve 开放临时连接但不执行；connect 显示连接命令；continue 只恢复已保存工作；pause、resume、cancel、accept、reject 均绑定当前卡片。\n' : v3 ? '本任务使用固定输入快照、OLS 方法与模型绑定。可 approve、pause、resume、continue、cancel、accept、reject；改变输入或模型需要新任务和重新批准。\n' : '也可输入 change、require、plan、restrict quota；缺参数会引导补充。confirm 只确认当前预览，discard 放弃。\n'); continue; }
              if (v4) {
                const current = host.currentV4();
                if (!explicitlyTypedStop && !displayedV4DecisionIsCurrent(displayed as GovernanceRecordV4, current)) { output('卡片已更新；请核对后重新选择。本次未记录决定。\n'); continue; }
                const space = input.indexOf(' '), command = space < 0 ? input : input.slice(0, space);
                let reason = space < 0 ? '' : input.slice(space + 1).trim();
                if (!buildGovernanceV4View(current).available_actions.includes(command)) throw new Error('AUTHORITY_CLOSED:该动作当前不可用；暂停任务先 resume');
                if (command === 'connect') { await connectTask(host); continue; }
                if (!['approve', 'pause', 'resume', 'continue', 'cancel', 'accept', 'reject'].includes(command)) throw new Error('INVALID_INPUT:请选择当前显示的动作');
                if (command === 'reject' && !reason) reason = await read('ADOS 拒绝原因（不可为空；back／q）> ');
                if (command === 'reject' && !reason) throw new Error('INVALID_INPUT:拒绝原因不可为空');
                const app = application(host), preview = app.preview(current.delegation_id, command as DecisionPreview['actionId']);
                output(renderDecisionV4(preview));
                await app.applyOwnerDecision(ownerContext(), preview, reason || `明确选择 ${command}`);
                if (ended) throw EXIT;
                if (command === 'approve') await connectTask(host);
                host.report();
              } else if (v3) {
                const current = host.currentV3();
                // A freshly typed stop command is a new narrowing intent; bind it to
                // the current preview below. Old numbered menus still fail above.
                if (!explicitlyTypedStop && !displayedV3DecisionIsCurrent(displayed as GovernanceRecordV3, current)) { output('卡片已更新；请核对后重新选择。本次未记录决定。\n'); continue; }
                const space = input.indexOf(' '), command = space < 0 ? input : input.slice(0, space);
                let reason = space < 0 ? '' : input.slice(space + 1).trim();
                if (!buildGovernanceV3View(current).available_actions.includes(command)) throw new Error('AUTHORITY_CLOSED:该动作当前不可用，请查看详情；暂停任务须先 resume');
                if (command === 'continue') { launch(); continue; }
                if (!['approve', 'pause', 'resume', 'cancel', 'accept', 'reject'].includes(command)) throw new Error('INVALID_INPUT:请选择当前显示的动作');
                const app = application(host);
                const preview = app.preview(current.delegation_id, command as DecisionPreview['actionId']);
                if (command === 'reject' && !reason) reason = await read('ADOS 拒绝原因（不可为空；back／q）> ');
                if (command === 'reject' && !reason) throw new Error('INVALID_INPUT:拒绝原因不可为空');
                output(renderDecisionV3(preview));
                await app.applyOwnerDecision(ownerContext(), preview, reason || `明确选择 ${command}`);
                if (ended) throw EXIT;
                if (command === 'approve' || command === 'resume') launch();
                host.report();
              } else if (v2) {
                const current = host.currentV2();
                if (!displayedV2DecisionIsCurrent(displayed as GovernanceRecordV2, current)) { output('卡片已更新；请核对后重新选择。本次未记录决定。\n'); continue; }
                if (input === 'adjust') {
                  if (current.grant !== null || current.control_state !== 'OPEN') throw new Error('AUTHORITY_CLOSED:高级创建仅用于未批准草稿');
                  selection = await advanced(current.seed.profile_id, { permissionResources: current.current_scope.map(scope => scope.resource), requirementResources: view!.requirements.map(item => item.resource), planResources: view!.plan });
                  profile = current.seed.profile_id;
                  live = false; await closeHost(host); if (ended) throw EXIT; coordinator = createHost(); coordinator.createV2(profile, selection); taskHosts.add(coordinator);
                  output('旧未批准草稿保留；新的独立配置尚未批准。\n');
                  stay = false; next = 'draft'; continue;
                }
                if (input === 'edit') {
                  output('调整：1 联合改变要求与许可；2 只改要求；3 只改计划；4 收紧额度；5 禁止新增 B 拟合\n');
                  const option = await read('ADOS 调整 · 序号／back／q> ');
                  const edits: Record<string, string> = { '1': 'change', '2': 'require', '3': 'plan', '4': 'restrict quota', '5': 'restrict B' };
                  if (!edits[option]) throw new Error('INVALID_INPUT:请选择显示的调整操作'); input = edits[option]!;
                }
                const space = input.indexOf(' '), command = space < 0 ? input : input.slice(0, space);
                let rest = space < 0 ? '' : input.slice(space + 1).trim();
                if (command === 'continue') {
                  if (current.control_state === 'PAUSED') throw new Error('AUTHORITY_CLOSED:任务已暂停；请选择“恢复原许可并重新检查”或 resume，不会自动恢复');
                  if (rest || current.control_state !== 'OPEN' || current.grant === null) throw new Error('AUTHORITY_CLOSED:continue 需要已批准且 OPEN');
                  launch(); continue;
                }
                if (['change', 'require', 'plan'].includes(command) && !rest) {
                  const defaults = command === 'plan' ? view!.plan : view!.requirements.map(item => item.resource);
                  rest = (await select(command === 'plan' ? '计划' : '必交要求', view!.capabilities.map(item => item.resource), defaults, command === 'plan')).join(',') || '-';
                }
                if (command === 'restrict' && rest === 'quota') {
                  while (true) { const value = await read(`ADOS 收紧额度 · 当前 ${current.current_max_effects}，输入 0–${current.current_max_effects}（无默认；back／q）> `); if (/^(0|[1-9]\d*)$/.test(value) && Number(value) <= current.current_max_effects) { rest = `quota ${value}`; break; } output('请输入不高于当前上限的整数；尚未生成决定。\n'); }
                }
                if (command === 'reject' && !rest) { rest = await read('ADOS 拒绝原因（不可为空；back／q）> '); }
                assertCurrentV2Preview(current, host.currentV2());
                if (command === 'plan') {
                  const resources = parseResourceSelection(rest, view!.capabilities.map(item => item.resource), true);
                  const operations = resources.map(resource => current.seed.capabilities.find(item => item.scope.resource === resource)!.operation_ref);
                  output(`计划：${view!.plan.join(' → ') || '空'} → ${resources.join(' → ') || '空'}；许可、要求和已耗额度不变；不自动启动。\n`);
                  const confirmation = await read('ADOS 计划预览 · confirm 应用／discard 放弃> ');
                  if (confirmation === 'confirm') { assertCurrentV2Preview(current, host.currentV2()); host.revisePlan(operations, 'builtin_template:owner-plan/v0.2'); }
                  else output('预览已放弃，未修改计划。\n');
                  continue;
                }
                const decision = prepareConsoleDecisionV2(current, command, rest);
                if (['RESTRICT_PERMISSION', 'REVISE_REQUIREMENTS', 'APPLY_CHANGE'].includes(decision.action)) {
                  output(renderConsoleDecisionV2(current, decision, false) + '\n');
                  let confirmation = await read('ADOS 变更预览 · confirm／inspect／discard> ');
                  while (confirmation === 'inspect') { output(renderConsoleDecisionV2(current, decision, true) + '\n'); confirmation = await read('ADOS 变更预览 · confirm／discard> '); }
                  if (confirmation !== 'confirm') { output('预览已放弃，未记录控制回执。\n'); continue; }
                  assertCurrentV2Preview(current, host.currentV2());
                }
                if ((decision.action === 'ACCEPT' || decision.action === 'REJECT') && !buildGovernanceV2View(host.currentV2()).available_actions.includes('accept')) throw new Error('VERIFICATION_FAILED:当前候选不可验收');
                await host.controlV2(receiptV2(current, decision, rest || `明确选择 ${command}`));
                if (ended) throw EXIT;
                if (decision.action === 'APPROVE' || decision.action === 'RESUME') launch();
                host.report();
              } else {
                // Historical v1 commands keep their original scope/control/receipt semantics.
                const current = host.current();
                if (!displayedDecisionIsCurrent(displayed as GovernanceRecord, current)) { output('旧版本卡片已变化，请重新选择。\n'); continue; }
                const [command, ...parts] = input.split(' '); const rest = parts.join(' ');
                if (command === 'continue') { if (current.grant === null || current.control_state !== 'OPEN') throw new Error('AUTHORITY_CLOSED:暂停请使用 resume'); launch(); continue; }
                const action = ({ approve: 'APPROVE', pause: 'PAUSE', resume: 'RESUME', cancel: 'CANCEL', accept: 'ACCEPT', reject: 'REJECT', restrict: 'RESTRICT' } as Record<string, GovernanceDecisionAction>)[command!];
                if (!action || (action === 'REJECT' && !rest)) throw new Error('INVALID_INPUT:输入 inspect 查看旧版本命令；reject 需要原因');
                await host.control(makeOwnerReceipt(current, action, rest || `Owner entered ${command}`), action === 'RESTRICT' ? parseConsoleRestriction(current, rest) : undefined);
                if (ended) throw EXIT;
                if (['APPROVE', 'RESUME', 'RESTRICT'].includes(action)) launch();
              }
            } catch (error) { if (error === EXIT) throw error; if (error === BACK) output('放弃尚未确认的输入／预览，未记录决定。\n'); else errorText(error); }
          }
        } finally { live = false; await closeHost(host); await driving; if (coordinator === host) coordinator = undefined; }
        // A replacement draft is already created; re-enter its task without another create/open.
        if (next === 'draft') next = 'selected';
      } catch (error) {
        if (error === EXIT) break;
        if (coordinator) { await closeHost(coordinator); coordinator = undefined; }
        if (error !== BACK) { errorText(error); if (!isInputError(error) && !(error instanceof Error && /pinned implementation/.test(error.message))) throw error; }
      }
    }
  } finally {
    if (coordinator) await closeHost(coordinator); terminal.off('line', onLine); terminal.off('close', onEnd); terminal.off('SIGINT', onInterrupt);
    process.off('SIGINT', onInterrupt); terminal.close();
  }
}

/** Production entry: no test host, synthetic switch, arbitrary opener or approval bypass. */
export async function governanceMain(args: readonly string[], packageRoot = process.cwd()): Promise<void> {
  if (args[0] === 'status') {
    if (!args[1] || args.length > 3 || (args[2] !== undefined && args[2] !== '--json')) throw new Error('INVALID_INPUT:governance status <delegation-id> [--json]');
    const record = [join(packageRoot, '.ados-local/governance-v1'), join(packageRoot, '.ados-local/governance-phase3')].flatMap(root => readTaskList(packageRoot, root)).find(item => item.delegation_id === args[1]);
    if (!record) throw new Error('INVALID_INPUT:未找到任务');
    const view = record.schema_version === 'governance-delegation/v0.4' ? buildGovernanceV4View(record) : record.schema_version === 'governance-delegation/v0.3' ? buildGovernanceV3View(record) : record.schema_version === 'governance-delegation/v0.2' ? buildGovernanceV2View(record) : buildGovernanceView(record);
    process.stdout.write(args[2] === '--json' ? JSON.stringify(view, null, 2) + '\n' : record.schema_version === 'governance-delegation/v0.4' ? renderGovernanceV4Console(buildGovernanceV4View(record)) : record.schema_version === 'governance-delegation/v0.3' ? renderGovernanceV3Console(buildGovernanceV3View(record)) : record.schema_version === 'governance-delegation/v0.2' ? renderGovernanceV2Console(buildGovernanceV2View(record)) : renderGovernanceConsole(buildGovernanceView(record)));
    return;
  }
  if (args.length && (args[0] !== 'open' || args.length !== 2)) throw new Error('INVALID_INPUT:使用 governance、governance open <id> 或 governance status <id> --json');
  requireOwnerChannel();
  await governanceConsoleSession({ packageRoot, input: process.stdin, output: process.stdout, ...(args[1] ? { openId: args[1] } : {}) });
}
