import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GovernanceCoordinator, readGovernanceRecordStatus } from '../src/coordinator/governance.js';
import { GovernedTaskApplication } from '../src/application/governed-task.js';
import { authenticateSyntheticController } from '../src/application/owner-context.js';
import { EventStore } from '../src/storage/event-store.js';
import { createV4Host, nativeIdentity, proposalArgs, until } from './governance-v4-support.js';

test('P3-01/02 observation and approval do not execute; forged Owner context and task capability fail', async () => {
  const t = await createV4Host('readonly');
  try {
    const hash = t.host.currentV4().last_event_hash;
    await t.port.readTask(); await t.port.readResult(); await t.host.start();
    assert.equal(t.host.currentV4().last_event_hash, hash);
    assert.throws(() => t.application.agentPort('another-task'), /TASK_CAPABILITY_MISMATCH/);
    await assert.rejects(t.application.applyOwnerDecision({ actorId: 'synthetic-owner', authentication: 'synthetic' }, t.application.preview(t.record.delegation_id, 'approve')), /OWNER_CHANNEL_REQUIRED/);
    assert.equal((await t.submit()).status, 'awaiting_owner');
    assert.equal(t.host.currentV4().grant, null); assert.equal(t.host.currentV4().effects.length, 0);
    await t.decide('approve'); await t.host.start(); assert.equal(t.host.currentV4().effects.length, 0);
  } finally { await t.host.close(); }
});

test('P3-04/05/07/11 slow genuine worker has fast acknowledgement; duplicates preserve one effect and receipt', async () => {
  let release!: () => void, entered = false;
  const t = await createV4Host('one-worker', { testHost: { synthetic: true, checkpoint: () => true,
    onCheckpoint: (_request, resume) => { release = resume; entered = true; } } });
  try {
    await t.decide('approve'); const identity = nativeIdentity(), args = proposalArgs(t.host);
    const acknowledged = await t.submit(identity, args); assert.equal(acknowledged.status, 'admitted');
    await until(() => entered, 'worker checkpoint');
    const same = await t.submit(identity, args); assert.equal(same.source_ref, acknowledged.source_ref); assert.equal(same.effect_ref, acknowledged.effect_ref);
    assert.equal((await t.submit(identity, { ...args, reason: 'changed' })).reason_code, 'NATIVE_INVOCATION_CONFLICT');
    const changedIds = await t.submit(nativeIdentity({ protocol_request_id: 999 }), args); assert.equal(changedIds.effect_ref, acknowledged.effect_ref);
    assert.equal((await t.submit(nativeIdentity({ native_call_id: null, native_thread_id: null }), args)).effect_ref, acknowledged.effect_ref);
    await t.decide('pause'); assert.equal(t.host.currentV4().control_state, 'PAUSED'); release();
    await until(() => Boolean(t.host.currentV4().candidate), 'candidate');
    const record = t.host.currentV4(); assert.equal(record.effects.length, 1); assert.equal(record.consumed, 1);
    assert.equal(record.effects[0]!.verification_status, 'PASS'); assert.match(record.effects[0]!.backend_identity!, /^node-child:/);
    assert.ok(!('model_calls' in record)); assert.equal(record.sources[0]!.source_kind, 'synthetic_test');
    assert.equal(record.candidate!.result.artifacts.length, 5); assert.equal(record.candidate!.result.source_record_id, acknowledged.source_ref);
    const first = await t.port.readResult(), repeated = await t.port.readResult(); assert.deepEqual(first, repeated);
    assert.equal(record.acceptance, 'OWNER_ACCEPTANCE_PENDING'); assert.equal(record.candidate!.result.facts.n, 36);
    assert.doesNotMatch(JSON.stringify(first), /input_path|original_path|Bearer|model_history_digest|explanation_call_id/);
    assert.match(readFileSync(t.host.report(), 'utf8'), /SYNTHETIC/);
    await t.decide('accept'); assert.equal(t.host.currentV4().acceptance, 'ACCEPTED');
  } finally { release?.(); await t.host.close(); }
});

for (const boundary of ['source', 'intent'] as const) test(`P3-06 ${boundary} interruption requires explicit current Owner continuation after reopen`, async () => {
  const fault = (): never => { throw new Error('INJECTED_INTERRUPTION'); };
  const t = await createV4Host(`recover-${boundary}`, { testHost: { synthetic: true,
    ...(boundary === 'source' ? { afterExternalSource: fault } : { afterExternalAdmission: fault }) } });
  await t.decide('approve'); await assert.rejects(t.submit(), /INJECTED_INTERRUPTION/);
  const original = t.host.currentV4().sources[0]!;
  assert.equal((await t.submit(nativeIdentity({ activation_id: 'fresh-activation' }))).status, 'recovery_required');
  assert.equal(t.host.currentV4().sources.length, boundary === 'source' ? 1 : 2);
  await t.host.close();
  const host = new GovernanceCoordinator({ runtimeRoot: t.host.runtimeRoot, testHost: { synthetic: true } });
  try {
    await host.openRecord(t.record.delegation_id); await host.start();
    const app = new GovernedTaskApplication(host), port = app.agentPort(t.record.delegation_id);
    const retried = await port.submitProposal(nativeIdentity({ activation_id: 'reopened' }), proposalArgs(host), new AbortController().signal);
    assert.equal(retried.status, 'recovery_required'); assert.deepEqual(host.currentV4().sources[0], original);
    assert.equal(host.currentV4().effects.filter(e => e.backend_identity !== null).length, 0);
    await app.applyOwnerDecision(authenticateSyntheticController({ synthetic: true }), app.preview(t.record.delegation_id, 'continue'));
    await until(() => Boolean(host.currentV4().candidate), 'recovered candidate');
    assert.deepEqual(host.currentV4().sources[0], original); assert.equal(host.currentV4().effects.length, 1); assert.equal(host.currentV4().consumed, 1);
  } finally { await host.close(); }
});

test('P3-08 actual source-bound delayed intake cannot admit after HTTP abort, pause or close', async () => {
  for (const control of ['abort', 'pause', 'cancel', 'close'] as const) {
    let resume!: () => void, entered = false;
    const t = await createV4Host(`intake-${control}`, { testHost: { synthetic: true, afterExternalSource: () => new Promise<void>(resolveNext => { resume = resolveNext; entered = true; }) } });
    const abort = new AbortController(); await t.decide('approve'); const pending = t.submit(nativeIdentity(), proposalArgs(t.host), abort.signal);
    await until(() => entered);
    if (control === 'abort') abort.abort(); else if (control === 'close') t.application.closeAdmission(); else await t.decide(control);
    resume(); const result = await pending; assert.notEqual(result.status, 'admitted');
    assert.equal(t.host.currentV4().effects.length, 0); assert.equal(t.host.currentV4().sources.length, 1);
    await t.host.close();
  }
});

test('P3-08 final launch guards beat admission when pause/cancel/expiry/closure happens before dispatch', async () => {
  for (const control of ['pause', 'cancel', 'expire', 'close'] as const) {
    let offset = 0;
    const t = await createV4Host(`launch-${control}`, { testHost: { synthetic: true, now: () => new Date(Date.now() + offset).toISOString() } });
    try {
      await t.decide('approve'); assert.equal((await t.submit()).status, 'admitted');
      if (control === 'expire') offset += 3600001; else if (control === 'close') t.application.closeAdmission(); else await t.decide(control);
      await new Promise(resolveNext => setTimeout(resolveNext, 30));
      assert.equal(t.host.currentV4().effects.filter(e => e.backend_identity !== null).length, 0);
    } finally { await t.host.close(); }
  }
});

test('P3-11 result readback and acceptance reject tampered scientific output; close is idempotent', async () => {
  const t = await createV4Host('tamper'); await t.decide('approve'); await t.submit();
  await until(() => Boolean(t.host.currentV4().candidate), 'candidate');
  const artifact = t.host.currentV4().candidate!.artifacts.find(value => value.path.endsWith('analysis.json'))!;
  writeFileSync(join(t.host.runtimeRoot, artifact.path), '{}');
  assert.equal((await t.port.readResult()).reason_code, 'RESULT_READBACK_FAILED');
  await assert.rejects(t.decide('accept')); assert.equal(t.host.currentV4().acceptance, 'OWNER_ACCEPTANCE_PENDING');
  await Promise.all([t.host.close(), t.host.close()]);
  const record = readGovernanceRecordStatus(process.cwd(), t.record.delegation_id, t.host.runtimeRoot);
  assert.equal(record.lease.live, false); const hash = record.last_event_hash; await t.host.close();
  assert.equal(readGovernanceRecordStatus(process.cwd(), t.record.delegation_id, t.host.runtimeRoot).last_event_hash, hash);
});

test('P3-08 lease replacement during final setup fences the original coordinator before worker spawn', async () => {
  let replacement: EventStore | undefined;
  let replaced = false;
  const t = await createV4Host('fenced-launch', { testHost: { synthetic: true, afterSetup: (_request, coordinator) => {
    replacement = new EventStore(join(coordinator.runtimeRoot, 'state.sqlite'), { storeKind: 'governance-v1',
      migrationsDirectory: join(process.cwd(), 'migrations'), now: () => new Date(Date.now() + 60000).toISOString() });
    replacement.acquireGovernanceLease(coordinator.currentV4().delegation_id, 'synthetic-replacement'); replaced = true;
  } } });
  try {
    await t.decide('approve'); await t.submit(); await until(() => replaced, 'lease replacement');
    const record = t.host.currentV4(); assert.equal(record.effects[0]!.status, 'UNKNOWN'); assert.equal(record.effects[0]!.backend_identity, null);
    assert.equal(record.effects[0]!.observations.some(observation => observation.evidence.worker_started === true), false);
  } finally {
    await t.host.close();
    if (replacement) { const record = replacement.getGovernanceV4(t.record.delegation_id); replacement.releaseGovernanceLease(record.delegation_id, record.lease); replacement.close(); }
  }
});
