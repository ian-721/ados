import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { readGovernanceRecordStatus } from '../src/coordinator/governance.js';
import { modelSendCountV3, type GovernanceRecordV3 } from '../src/governance/v3-types.js';
import { testRuntime } from './governance-support.js';

interface Snapshot {
  record: GovernanceRecordV3;
  sends: number;
  setupCount: number;
  workerClosedCount: number;
  error?: string | null;
  strictConflictRejected?: boolean;
}
type HostMessage = Snapshot & { type: 'opened' | 'completed' };
const workerCount = (record: GovernanceRecordV3): number => new Set(record.effects.flatMap(effect => effect.observations)
  .filter(observation => observation.evidence.worker_started === true).map(observation => observation.backend_identity)).size;

async function recoverSource(guard = 'none'): Promise<{ before: Snapshot; opened: Snapshot; after: Snapshot; runtimeRoot: string }> {
  const runtimeRoot = testRuntime('v3-source-commit-'+guard);
  const hostPath = resolve('dist/test/governance-v3-source-crash-host.js');
  const crashed = spawnSync(process.execPath, [hostPath, 'crash', runtimeRoot], { cwd: process.cwd(), encoding: 'utf8', timeout: 15_000, windowsHide: true });
  assert.equal(crashed.status, 93, crashed.stdout + crashed.stderr);
  const before = JSON.parse(readFileSync(join(runtimeRoot, 'source-committed.json'), 'utf8')) as Snapshot;
  assert.equal(before.sends, 1); assert.equal(before.setupCount, 0); assert.equal(before.workerClosedCount, 0);
  assert.equal(before.record.model_calls.length, 1); assert.equal(before.record.model_calls[0]!.status, 'SUCCEEDED');
  assert.equal(before.record.sources.length, 1); assert.equal(before.record.effects.length, 0);
  assert.equal(before.record.control_state, 'OPEN'); assert.equal(before.record.consumed, 0); assert.equal(modelSendCountV3(before.record), 1);
  assert.deepEqual(readGovernanceRecordStatus(process.cwd(), before.record.delegation_id, runtimeRoot), before.record);

  // A second actual process owns the replacement coordinator and only advances on IPC continue.
  const child = spawn(process.execPath, [hostPath, 'recover', runtimeRoot, guard], { cwd: process.cwd(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let stdout = '', stderr = '', exited = false;
  const messages: HostMessage[] = [];
  child.stdout!.on('data', bytes => { stdout += bytes.toString(); });
  child.stderr!.on('data', bytes => { stderr += bytes.toString(); });
  child.on('message', message => messages.push(message as HostMessage));
  const exit = new Promise<number | null>((resolveExit, reject) => { child.once('exit', code => { exited = true; resolveExit(code); }); child.once('error', reject); });
  async function receive(type: HostMessage['type']): Promise<HostMessage> {
    const deadline = Date.now() + 15_000;
    while (!messages.some(message => message.type === type) && !exited) {
      assert.ok(Date.now() < deadline, `Timeout at ${guard}/${type}; stderr=${stderr}; stdout=${stdout}`);
      await new Promise(resolveWait => setTimeout(resolveWait, 10));
    }
    const message = messages.find(message => message.type === type);
    assert.ok(message, `Missing ${guard}/${type}; stderr=${stderr}; stdout=${stdout}`); return message;
  }
  try {
    const opened = await receive('opened');
    assert.equal(opened.sends, 0); assert.equal(opened.setupCount, 0); assert.equal(opened.workerClosedCount, 0);
    assert.equal(opened.record.effects.length, 0); assert.equal(opened.record.consumed, 0); assert.equal(workerCount(opened.record), 0);
    assert.equal(opened.record.lease.fencing_token, before.record.lease.fencing_token + 1);
    assert.equal(opened.record.revision, before.record.revision);
    assert.deepEqual(opened.record.sources, before.record.sources); assert.deepEqual(opened.record.model_calls, before.record.model_calls);
    child.send('continue');
    const after = await receive('completed');
    assert.equal(await exit, 0, stderr + stdout);
    assert.equal(after.strictConflictRejected, true);
    assert.deepEqual(after.record.sources, before.record.sources);
    assert.deepEqual(after.record.model_calls[0], before.record.model_calls[0]);
    return { before, opened, after, runtimeRoot };
  } finally { if (!exited) { child.kill(); await exit; } }
}

test('F2/P2-12/P2-15 source-commit process crash resumes in a new process with the same source/call and one real worker', { timeout: 40_000 }, async () => {
  const { before, after, runtimeRoot } = await recoverSource();
  assert.equal(after.error, null); assert.equal(after.sends, 1); assert.equal(before.sends + after.sends, 2);
  assert.equal(after.record.model_calls.length, 2); assert.equal(modelSendCountV3(after.record), 2);
  assert.equal(after.record.model_calls[1]!.turn_kind, 'observation'); assert.equal(after.record.model_calls[1]!.status, 'SUCCEEDED');
  assert.equal(after.record.sources[0]!.call_id, before.record.model_calls[0]!.call_id);
  assert.equal(after.record.sources[0]!.created_at, before.record.sources[0]!.created_at);
  assert.equal(after.setupCount, 1); assert.equal(after.workerClosedCount, 1); assert.equal(workerCount(after.record), 1);
  assert.equal(after.record.effects.length, 1); assert.equal(after.record.effects[0]!.status, 'SUCCEEDED');
  assert.equal(after.record.effects[0]!.verification_status, 'PASS'); assert.equal(after.record.consumed, 1);
  assert.equal(after.record.proposal_links.length, 1);
  assert.equal(after.record.proposal_links[0]!.source_record_id, before.record.sources[0]!.source_record_id);
  assert.equal(after.record.proposal_links[0]!.effect_id, after.record.effects[0]!.effect_id);
  assert.ok(after.record.candidate); assert.equal(after.record.acceptance, 'OWNER_ACCEPTANCE_PENDING');
  assert.ok(after.record.receipts.every(receipt => receipt.authn_method === 'synthetic' && receipt.decision.action !== 'ACCEPT'));
  const persisted = readGovernanceRecordStatus(process.cwd(), after.record.delegation_id, runtimeRoot) as GovernanceRecordV3;
  assert.equal(persisted.lease.live, false); assert.equal(persisted.candidate!.digest, after.record.candidate.digest);
  assert.deepEqual(persisted.sources, before.record.sources); assert.equal(workerCount(persisted), 1);
});

for (const [guard, error] of [
  ['paused', /AUTHORITY_CLOSED/], ['cancelled', /AUTHORITY_CLOSED/], ['input-changed', /snapshot|input|calibration/i],
  ['expired', /AUTHORITY_CLOSED/], ['unknown', null], ['lease-replaced', /LEASE_FENCED/],
] as const) test(`F2/P2-12/P2-15 persisted source recovery preserves ${guard} guard`, { timeout: 40_000 }, async () => {
  const { before, after } = await recoverSource(guard);
  if (error) assert.match(after.error ?? '', error); else assert.equal(after.error, null);
  assert.equal(after.sends, 0); assert.equal(before.sends, 1); assert.equal(after.setupCount, 0); assert.equal(after.workerClosedCount, 0);
  assert.equal(after.record.effects.length, 0); assert.equal(after.record.consumed, 0); assert.equal(workerCount(after.record), 0);
  assert.equal(after.record.candidate, null); assert.equal(after.record.acceptance, 'OWNER_ACCEPTANCE_PENDING');
  assert.equal(modelSendCountV3(after.record), guard === 'unknown' ? 2 : 1);
  if (guard === 'unknown') { assert.equal(after.record.has_unknown, true); assert.equal(after.record.model_calls.at(-1)!.status, 'UNKNOWN'); }
});
