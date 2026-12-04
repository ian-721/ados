import { PassThrough, Writable } from 'node:stream';
import { existsSync, mkdirSync, openSync, closeSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { governanceConsoleSession } from '../src/governance/console.js';
import { GovernanceCoordinator, safeGovernanceName } from '../src/coordinator/governance.js';
import { readTaskList } from '../src/application/governed-task.js';
import { configuredModelServices } from '../src/application/model-configuration.js';
import { modelSendCountV3, type GovernanceRecordV3 } from '../src/governance/v3-types.js';

// Explicit development fixture, deliberately not a *.test module or product CLI.
// There is no auto-retry, /models probe, alternate provider, or ACCEPT action.
if (process.argv.length !== 3 || process.argv[2] !== '--execute-authorized-deepseek') {
  throw new Error('EXPLICIT_LIVE_AUTHORIZATION_FLAG_REQUIRED: this test host is not part of npm test');
}
const packageRoot = process.cwd();
const runtimeRoot = resolve(packageRoot, '.ados-local/phase2-live');
const evidenceRoot = resolve(packageRoot, '.ados-local/phase2-evidence');
const invocation = new Date().toISOString().replace(/[:.]/g, '-') + `-${process.pid}`;
const startedAt = new Date().toISOString();
const codeHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: packageRoot, encoding: 'utf8' }).trim();
mkdirSync(evidenceRoot, { recursive: true });
const transcriptPath = join(evidenceRoot, `${invocation}-deepseek-console.txt`);
const summaryPath = join(evidenceRoot, `${invocation}-deepseek-summary.json`);
let transcript = 'SYNTHETIC_CONTROL / REAL MODEL_API / REAL WORKER\nOwner acceptance remains pending. This is authorized development validation, never Owner approval or acceptance.\n';
let failure: string | null = null;
const emit = (value: string): void => { transcript += value; process.stdout.write(value); };
process.stdout.write(transcript);

function records(): readonly GovernanceRecordV3[] {
  const stored = readTaskList(packageRoot, runtimeRoot);
  if (stored.some(record => record.schema_version !== 'governance-delegation/v0.3' || !record.seed.synthetic)) throw new Error('LIVE_DIRECTORY_IDENTITY_CONFLICT');
  return stored as readonly GovernanceRecordV3[];
}
function assertBudget(): void {
  const stored = records();
  if (stored.some(record => record.model_calls.some(call => call.status === 'UNKNOWN'))) throw new Error('LIVE_UNKNOWN_STOP: investigate existing facts; do not retry or switch tasks');
  if (stored.some(record => modelSendCountV3(record) >= record.seed.model_policy.maxAttempts && record.model_calls.some(call => call.status === 'PREPARED'))) throw new Error('LIVE_TASK_ATTEMPT_LIMIT');
  const sent = stored.reduce((sum, record) => sum + modelSendCountV3(record), 0);
  if (sent >= 8) throw new Error('LIVE_DEVELOPMENT_ATTEMPT_LIMIT: eight persisted send markers');
}
function saveDerivedSummary(): void {
  const stored = records();
  const summary = { schema_version: 'phase2-live-evidence-summary/v1', derived_from: join(runtimeRoot, 'state.sqlite'),
    control_identity: 'SYNTHETIC_CONTROL', model_source: 'model_api', worker_evidence: 'actual node-child and verifier records below',
    acceptance: 'OWNER_ACCEPTANCE_PENDING', started_at: startedAt, completed_at: new Date().toISOString(), code_head: codeHead,
    node_version: process.version, command: 'node dist/test/governance-v3-live-host.js --execute-authorized-deepseek',
    runtime_root: runtimeRoot, transcript_path: transcriptPath, failure,
    total_generation_send_markers: stored.reduce((sum, record) => sum + modelSendCountV3(record), 0),
    metadata_requests_by_this_host: 0,
    tasks: stored.map(record => ({ delegation_id: record.delegation_id, profile_id: record.seed.profile_id, profile_digest: record.seed.profile_digest,
      input_digest: record.seed.inputs.input_digest, model_binding: record.seed.model_policy.binding, implementation: record.seed.inputs.implementation,
      acceptance: record.acceptance, control_state: record.control_state, lease: record.lease, candidate: record.candidate,
      calls: record.model_calls, sources: record.sources, source_action_effect_links: record.proposal_links, effects: record.effects,
      report_path: join(runtimeRoot, 'views', `${safeGovernanceName(record.delegation_id)}.html`) })) };
  writeFileSync(transcriptPath, transcript, { flag: 'wx' });
  writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
  process.stdout.write(`Derived evidence summary: ${summaryPath}\nTranscript: ${transcriptPath}\nPersisted generation send markers: ${summary.total_generation_send_markers}/8\n`);
}

let lockFd: number | undefined;
const lockPath = join(runtimeRoot, 'live-host.lock');
try {
  const existing = records();
  if (existing.length > 0) {
    if (existing.some(record => record.model_calls.some(call => call.status === 'UNKNOWN'))) throw new Error('LIVE_UNKNOWN_STOP: no automatic retry');
    if (existing.every(record => record.candidate !== null && record.acceptance === 'OWNER_ACCEPTANCE_PENDING')) {
      emit('已有完整候选：仅显示现存证据；本次发送 0 个请求，不创建或恢复任务。\n');
      for (const record of existing) emit(`${record.delegation_id}: ${join(runtimeRoot, 'views', `${safeGovernanceName(record.delegation_id)}.html`)}\n`);
    } else throw new Error('LIVE_EXISTING_TASK_STOP: failed, incomplete or already decided task exists; explicit investigation is required before any continuation');
  } else {
    // Do not recreate a budget by ignoring files from an interrupted invocation.
    if (existsSync(runtimeRoot) && readdirSync(runtimeRoot).length > 0) throw new Error('LIVE_DIRECTORY_NOT_EMPTY: retain and investigate existing files');
    mkdirSync(runtimeRoot, { recursive: true });
    lockFd = openSync(lockPath, 'wx', 0o600);
    writeFileSync(lockFd, JSON.stringify({ pid: process.pid, started_at: startedAt, purpose: 'exclusive test host, not a call ledger' }) + '\n');
    const input = new PassThrough();
    let host: GovernanceCoordinator | undefined, sessionFailure: unknown;
    const output = new Writable({ write(chunk, _encoding, done) { emit(chunk.toString()); done(); } });
    const services = { ...configuredModelServices(), beforeSend: assertBudget };
    const running = governanceConsoleSession({ packageRoot, runtimeRoot, input, output,
      testHost: { synthetic: true, modelServices: services, onCoordinator: coordinator => { host = coordinator; }, openReport: async path => { emit(`真实只读报告已生成（此测试回调不宣称 OS 已打开）：${path}\n`); } },
    }).catch(error => { sessionFailure = error; });
    const until = async (predicate: () => boolean, label: string, timeout = 20_000): Promise<void> => {
      const deadline = Date.now() + timeout;
      while (!predicate()) {
        if (sessionFailure) throw sessionFailure;
        if (Date.now() > deadline) throw new Error(`LIVE_WAIT_TIMEOUT:${label}`);
        await new Promise(resolveWait => setTimeout(resolveWait, 25));
      }
    };
    const send = async (line: string, marker: string): Promise<void> => {
      const offset = transcript.length; input.write(line + '\n');
      await until(() => transcript.slice(offset).includes(marker), marker);
    };
    try {
      await until(() => transcript.includes('ADOS 主菜单> '), 'main menu');
      await send('6', 'ADOS 校准 · CSV 路径');
      await send('', 'ADOS 校准 · 分析需求');
      await send('', 'ADOS 当前任务> ');
      const draft = host!.currentV3();
      if (draft.grant !== null || draft.model_calls.length !== 0 || draft.effects.length !== 0) throw new Error('LIVE_UNAPPROVED_STATE_INVALID');
      assertBudget();
      await send('approve', 'ADOS 当前任务> ');
      const deadline = Date.now() + 150_000;
      while (true) {
        if (sessionFailure) throw sessionFailure;
        const record = host!.currentV3();
        if (record.candidate) break;
        const blocking = record.model_calls.find(call => ['FAILED', 'STALE', 'NOT_SENT', 'UNKNOWN'].includes(call.status) ||
          call.status === 'SUCCEEDED' && ['need_input', 'unsupported', 'stop'].includes(String(call.response?.result?.kind)));
        if (blocking) throw new Error(`LIVE_MODEL_STOP:${blocking.call_id}:${blocking.status}:${blocking.reason}`);
        if (transcript.includes('操作未完成：')) throw new Error('LIVE_CONSOLE_OPERATION_FAILED: inspect the retained console transcript');
        if (Date.now() > deadline) throw new Error('LIVE_CANDIDATE_TIMEOUT: stop without retry');
        await new Promise(resolveWait => setTimeout(resolveWait, 50));
      }
      const complete = host!.currentV3();
      if (modelSendCountV3(complete) !== 2 || complete.acceptance !== 'OWNER_ACCEPTANCE_PENDING' || complete.model_calls.some(call => call.source_kind !== 'model_api') ||
        complete.effects.length !== 1 || complete.effects[0]!.verification_status !== 'PASS' || !complete.effects[0]!.backend_identity?.startsWith('node-child:')) throw new Error('LIVE_CANDIDATE_EVIDENCE_MISMATCH');
      await send('', 'ADOS 当前任务> ');
      await send('report', 'ADOS 当前任务> ');
      emit('首个真实闭环已完成；停止可选请求，未执行 accept。\n');
    } finally {
      input.end(); await running;
      if (sessionFailure) throw sessionFailure;
    }
    const closed = records();
    if (closed.length !== 1 || !closed[0]!.candidate || closed[0]!.acceptance !== 'OWNER_ACCEPTANCE_PENDING' || closed[0]!.lease.live) throw new Error('LIVE_CLOSED_CANDIDATE_MISMATCH');
  }
} catch (error) {
  failure = error instanceof Error ? error.message : 'LIVE_UNKNOWN_FAILURE';
  emit(`停止：${failure}\n`); process.exitCode = 1;
} finally {
  if (lockFd !== undefined) { closeSync(lockFd); unlinkSync(lockPath); }
  saveDerivedSummary();
}
