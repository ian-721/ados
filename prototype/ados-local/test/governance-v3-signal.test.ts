import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import test from 'node:test';
import { readGovernanceRecordStatus } from '../src/coordinator/governance.js';
import type { GovernanceRecordV3 } from '../src/governance/v3-types.js';
import { readTaskList } from '../src/application/governed-task.js';
import { testRuntime } from './governance-support.js';

interface HostMessage { type: string; record?: GovernanceRecordV3; closeCalls?: number; abortCount?: number; sends?: number }
async function until(check: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 15_000;
  while (!check()) { if (Date.now() > deadline) throw new Error(`Timed out: ${label}`); await new Promise(resolveWait => setTimeout(resolveWait, 10)); }
}

for (const ending of ['SIGINT', 'cancel'] as const) test(`P2-13 v3 child console ${ending} aborts a pending synthetic model, closes lease and never launches worker or accepts`, { timeout: 30_000 }, async () => {
  const runtimeRoot = testRuntime(`v3-model-wait-${ending.toLowerCase()}`);
  const child = spawn(process.execPath, [resolve('dist/test/governance-v3-signal-host.js'), runtimeRoot], {
    cwd: process.cwd(), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
  });
  const messages: HostMessage[] = []; let transcript = '', errors = '', exited = false;
  child.stdout!.on('data', bytes => { transcript += bytes.toString(); });
  child.stderr!.on('data', bytes => { errors += bytes.toString(); });
  child.on('message', message => messages.push(message as HostMessage));
  const exit = new Promise<number | null>(resolveExit => child.on('exit', code => { exited = true; resolveExit(code); }));
  const next = async (type: string): Promise<HostMessage> => {
    await until(() => messages.some(message => message.type === type) || exited, `${ending}:${type}`);
    const found = messages.find(message => message.type === type);
    assert.ok(found, `${type} missing; stderr=${errors}; stdout=${transcript}`); return found;
  };
  try {
    child.stdin!.write('6\n\n\napprove\n');
    const pending = (await next('model-pending')).record!;
    assert.equal(pending.model_calls.length, 1); assert.equal(pending.model_calls[0]!.status, 'DISPATCH_MARKED');
    assert.equal(pending.model_calls[0]!.source_kind, 'synthetic_test'); assert.equal(pending.effects.length, 0);
    if (ending === 'SIGINT') child.send('interrupt');
    else child.stdin!.write('cancel\n');
    const aborted = await next('transport-aborted');
    assert.equal(aborted.abortCount, 1); assert.equal(aborted.sends, 1);
    if (ending === 'cancel') child.stdin!.end();
    const closedMessage = await next('closed'), closed = closedMessage.record!;
    assert.equal(closedMessage.closeCalls, 1); assert.equal(closedMessage.abortCount, 1); assert.equal(closedMessage.sends, 1);
    assert.equal(closed.control_state, ending === 'SIGINT' ? 'PAUSED' : 'CANCELLED'); assert.equal(closed.lease.live, false);
    assert.equal(closed.effects.length, 0); assert.equal(closed.consumed, 0); assert.equal(closed.sources.length, 0);
    assert.equal(closed.model_calls.length, 1); assert.equal(closed.model_calls[0]!.send_sequence, 1); assert.equal(closed.model_calls[0]!.status, 'UNKNOWN');
    assert.equal(closed.model_calls[0]!.response!.complete, false); assert.equal(closed.model_calls[0]!.response!.body, null);
    assert.equal(closed.acceptance, 'OWNER_ACCEPTANCE_PENDING'); assert.equal(closed.candidate, null);
    assert.ok(closed.receipts.every(receipt => receipt.authn_method === 'synthetic'));
    assert.equal(closed.receipts.filter(receipt => receipt.decision.action === 'ACCEPT').length, 0);
    assert.equal(closed.receipts.filter(receipt => receipt.decision.action === (ending === 'SIGINT' ? 'PAUSE' : 'CANCEL')).length, 1);
    child.send('duplicate-close'); assert.deepEqual((await next('duplicate-closed')).record, closed);
    await next('session-ended');
    assert.equal(readTaskList(process.cwd(), runtimeRoot).length, 1);
    assert.deepEqual(readGovernanceRecordStatus(process.cwd(), closed.delegation_id, runtimeRoot), closed);
    child.stdin!.end(); child.send('finish'); assert.equal(await exit, 0, errors);
  } finally { if (!exited) { child.kill(); await exit; } }
});
