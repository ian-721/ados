import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PassThrough, Writable } from 'node:stream';
import test from 'node:test';
import { governanceConsoleSession } from '../src/governance/console.js';
import { GovernanceCoordinator, readGovernanceRecordStatus } from '../src/coordinator/governance.js';
import type { GovernanceRecordV2 } from '../src/governance/v2-types.js';
import { testRuntime } from './governance-support.js';

const workerCount = (record: GovernanceRecordV2): number => new Set(record.effects.flatMap(effect => effect.observations)
  .filter(observation => observation.evidence.worker_started === true).map(observation => observation.backend_identity)).size;
async function until(check: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 15000;
  while (!check()) { if (Date.now() > deadline) throw new Error(`Timed out: ${label}`); await new Promise(done => setTimeout(done, 10)); }
}
interface HostMessage { type: string; record?: GovernanceRecordV2; closeCalls?: number; openerReleased?: boolean }

for (const ending of ['EOF', 'SIGINT'] as const) test(`console exit: ${ending} closes admission while report opener waits, observes A and never dispatches B`, { timeout: 30000 }, async () => {
  const runtimeRoot = testRuntime(`console-report-${ending.toLowerCase()}`);
  const child = spawn(process.execPath, [resolve('dist/test/governance-console-exit-host.js'), runtimeRoot], {
    cwd: process.cwd(), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
  });
  const messages: HostMessage[] = []; let transcript = '', errors = '', exited = false;
  child.stdout!.on('data', bytes => { transcript += bytes.toString(); });
  child.stderr!.on('data', bytes => { errors += bytes.toString(); });
  child.on('message', message => messages.push(message as HostMessage));
  const exit = new Promise<number | null>(done => child.on('exit', code => { exited = true; done(code); }));
  const next = async (type: string): Promise<HostMessage> => {
    await until(() => messages.some(message => message.type === type) || exited, `${ending}: ${type}`);
    const message = messages.find(item => item.type === type);
    assert.ok(message, `${type} missing; stderr=${errors}; stdout=${transcript}`);
    return message;
  };
  try {
    child.stdin!.write('1\n3\napprove\n');
    await next('checkpoint'); child.stdin!.write('report\n');
    const opened = (await next('opener')).record!;
    assert.equal(opened.effects.length, 1); assert.equal(opened.effects[0]!.action.resource, 'A');
    assert.equal(opened.effects[0]!.status, 'RUNNING');
    // These queued commands must never become a second task after end-of-input.
    child.stdin!.write('new\n1\n3\napprove\n');
    if (ending === 'SIGINT') child.send('interrupt');
    else child.stdin!.end();
    const closedMessage = await next('closed'), closed = closedMessage.record!;
    assert.equal(closedMessage.openerReleased, false);
    assert.equal(closedMessage.closeCalls, 1);
    assert.equal(closed.control_state, 'PAUSED'); assert.equal(closed.lease.live, false);
    assert.equal(closed.effects.length, 1); assert.equal(closed.effects[0]!.effect_id, opened.effects[0]!.effect_id);
    assert.equal(closed.effects[0]!.status, 'SUCCEEDED'); assert.equal(closed.effects[0]!.verification_status, 'PASS');
    assert.equal(closed.consumed, 1); assert.equal(workerCount(closed), 1);
    assert.equal(closed.receipts.filter(receipt => receipt.decision.action === 'PAUSE').length, 1);
    assert.equal(closed.acceptance, 'OWNER_ACCEPTANCE_PENDING');
    child.send('duplicate-close'); const repeated = (await next('duplicate-closed')).record!;
    assert.deepEqual(repeated, closed);
    child.stdin!.end(); child.send('release-opener'); await next('session-ended');
    const observer = new GovernanceCoordinator({ runtimeRoot, testHost: { synthetic: true } });
    try { assert.equal(observer.listRecords().length, 1); } finally { await observer.close(); }
    assert.deepEqual(readGovernanceRecordStatus(process.cwd(), closed.delegation_id, runtimeRoot), closed);
    const directory = resolve('.ados-local/phase1-evidence/console-review'); mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, `exit-${ending.toLowerCase()}.json`), JSON.stringify({ control: 'SYNTHETIC_CONTROL',
      interrupt_delivery: ending === 'SIGINT' ? 'isolated child process.emit(SIGINT), duplicate signal; registered production handler' : 'actual stdin EOF',
      runtimeRoot, before: opened, record: closed, closed_before_opener_release: true, worker_count: workerCount(closed), close_calls_before_repeat: closedMessage.closeCalls }, null, 2));
    writeFileSync(join(directory, `exit-${ending.toLowerCase()}-console.txt`), transcript);
    child.send('finish'); assert.equal(await exit, 0, errors);
  } finally { if (!exited) { child.kill(); await exit; } }
});

for (const leave of ['new', 'q'] as const) test(`console exit: ${leave} pauses a completed unaccepted candidate once and preserves the result`, { timeout: 20000 }, async () => {
  const runtimeRoot = testRuntime(`console-candidate-${leave}`), input = new PassThrough();
  let text = '', failure: unknown; const hosts: GovernanceCoordinator[] = [];
  const output = new Writable({ write(chunk, _encoding, done) { text += chunk.toString(); done(); } });
  const running = governanceConsoleSession({ input, output, runtimeRoot, testHost: { synthetic: true, onCoordinator: host => hosts.push(host) } })
    .catch(error => { failure = error; });
  const send = async (line: string, expected: string): Promise<void> => {
    const start = text.length; input.write(line + '\n');
    await until(() => text.slice(start).includes(expected) || failure !== undefined, `${leave}: ${line}`);
    if (failure) throw failure;
  };
  try {
    await send('1', 'ADOS 新信号任务'); await send('1', 'ADOS 当前任务>'); await send('approve', 'ADOS 当前任务>');
    const first = hosts[0]!;
    await until(() => first.currentV2().candidate !== null, 'candidate');
    const before = first.currentV2();
    if (leave === 'new') {
      await send('new', 'ADOS 主菜单>'); await send('2', 'ADOS 当前任务>');
      assert.equal(hosts.length, 2); assert.equal(hosts[1]!.currentV2().grant, null);
      assert.equal(hosts[1]!.currentV2().receipts.length, 0); assert.equal(hosts[1]!.currentV2().effects.length, 0);
    } else { input.write('q\n'); await running; }
    const after = readGovernanceRecordStatus(process.cwd(), before.delegation_id, runtimeRoot) as GovernanceRecordV2;
    assert.equal(after.control_state, 'PAUSED'); assert.equal(after.lease.live, false);
    assert.equal(after.acceptance, 'OWNER_ACCEPTANCE_PENDING'); assert.equal(after.candidate?.digest, before.candidate!.digest);
    assert.deepEqual(after.effects, before.effects); assert.equal(after.consumed, 1);
    assert.equal(after.receipts.filter(receipt => receipt.decision.action === 'PAUSE').length, 1);
    await first.close(); assert.deepEqual(readGovernanceRecordStatus(process.cwd(), before.delegation_id, runtimeRoot), after);
  } finally { input.end(); await running; if (failure) throw failure; }
});
