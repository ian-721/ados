import assert from 'node:assert/strict';
import test from 'node:test';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GovernanceCoordinator, type GovernanceTestHost } from '../src/coordinator/governance.js';
import { EventStore } from '../src/storage/event-store.js';
import { SIGNAL_PROFILE } from '../src/profiles/governance-profiles.js';
import { testRuntime } from './governance-support.js';
import { controlV2, payloadV2 } from './governance-v2-support.js';

const workerCount = (c: GovernanceCoordinator): number => new Set(c.currentV2().effects.flatMap(effect => effect.observations)
  .filter(observation => observation.evidence.worker_started === true).map(observation => observation.backend_identity)).size;

// The normal store admission transaction is committed, but dispatch has not been called.
// No event, grant, source, binding or projection is fabricated for these pending intents.
async function pending(label: string, options: { packageRoot?: string; testHost?: Partial<GovernanceTestHost> } = {}) {
  let now = Date.now();
  const clock = () => new Date(now).toISOString();
  const runtimeRoot = testRuntime(label);
  const c = new GovernanceCoordinator({ runtimeRoot, ...(options.packageRoot ? { packageRoot: options.packageRoot } : {}),
    testHost: { synthetic: true, now: clock, ...options.testHost } });
  c.createV2(SIGNAL_PROFILE, { permissionResources: ['A', 'B'], requirementResources: ['A'], planResources: ['A'] }, label);
  await controlV2(c, 'APPROVE', {}, clock());
  const source = c.recordProposal(payloadV2(c, 'A'));
  const store = new EventStore(join(runtimeRoot, 'state.sqlite'), { storeKind: 'governance-v1', now: clock });
  const record = c.currentV2(), id = record.delegation_id, lease = record.lease;
  const admitted = store.submitGovernanceProposal(id, lease, source.source_record_id);
  assert.equal(admitted.status, 'ADMITTED');
  if (admitted.status !== 'ADMITTED') throw new Error('Expected a committed first intent');
  const effect = admitted.effect;
  assert.equal(effect.status, 'INTENT_RECORDED'); assert.equal(effect.reservation, 'RESERVED');
  assert.equal(c.currentV2().consumed, 1); assert.equal(workerCount(c), 0);
  function unchangedIntent() {
    assert.equal(c.currentV2().effects.length, 1);
    assert.deepEqual(c.currentV2().effects[0], effect);
    assert.equal(c.currentV2().consumed, 1); assert.equal(workerCount(c), 0);
    assert.equal(c.currentV2().candidate, null);
    store.verifyEventChain(); store.verifyProjectionConsistency();
  }
  return { c, store, id, lease, effect, source, clock, unchangedIntent,
    advance: (milliseconds: number) => { now += milliseconds; },
    close: async () => { try { await c.close(); } finally { store.close(); } } };
}

test('T11 recovery refuses a removed plan operation; old source submission remains read-only', async () => {
  const f = await pending('v2-recover-plan');
  try {
    f.c.revisePlan([]);
    const before = f.c.currentV2(), eventCount = f.store.verifyEventChain().events;
    const result = await f.c.submitProposal(f.source.source_record_id);
    assert.equal(result.status, 'EXISTING'); assert.deepEqual(f.c.currentV2(), before);
    assert.equal(f.store.verifyEventChain().events, eventCount);
    await f.c.start(); f.unchangedIntent();
    assert.equal(f.c.currentV2().plan.operation_refs.length, 0);
  } finally { await f.close(); }
});

for (const action of ['RESTRICT_PERMISSION', 'CANCEL'] as const) {
  test(`T11 recovery cannot revive an intent closed by ${action}`, async () => {
    const f = await pending(`v2-recover-${action.toLowerCase()}`);
    try {
      await controlV2(f.c, action, action === 'RESTRICT_PERMISSION'
        ? { permission: { allowed_actions: f.c.currentV2().current_scope.filter(scope => scope.resource === 'B'), max_effects: 2 } } : {}, f.clock());
      const closed = f.c.currentV2().effects[0]!;
      assert.equal(closed.effect_id, f.effect.effect_id); assert.equal(closed.status, 'NOT_SENT');
      assert.equal(closed.cancel_status, 'CONFIRMED'); assert.equal(closed.reservation, 'RELEASED');
      assert.equal(f.c.currentV2().consumed, 0);
      const before = f.c.currentV2();
      assert.equal((await f.c.submitProposal(f.source.source_record_id)).status, 'EXISTING');
      assert.deepEqual(f.c.currentV2(), before);
      await f.c.start();
      assert.equal(f.c.currentV2().effects.length, 1); assert.deepEqual(f.c.currentV2().effects[0], closed);
      assert.equal(f.c.currentV2().consumed, 0); assert.equal(workerCount(f.c), 0);
      assert.equal(f.c.currentV2().candidate, null);
      f.store.verifyEventChain(); f.store.verifyProjectionConsistency();
    } finally { await f.close(); }
  });
}

test('T12 recovery rechecks the tightened total quota without reserving a second slot', async () => {
  const f = await pending('v2-recover-quota');
  try {
    await controlV2(f.c, 'RESTRICT_PERMISSION', { permission: { allowed_actions: f.c.currentV2().current_scope, max_effects: 0 } }, f.clock());
    await assert.rejects(f.c.start(), /BUDGET_EXCEEDED/);
    f.unchangedIntent();
  } finally { await f.close(); }
});

test('T12 recovery refuses expired permission while its writer lease remains live', async () => {
  const f = await pending('v2-recover-expiry');
  try {
    // Extend only this test's writer lease before advancing time; the original grant stays fixed.
    f.store.heartbeatGovernanceLease(f.id, f.lease, 7200);
    f.advance(3600001);
    assert.ok(Date.parse(f.c.currentV2().lease.expires_at) > Date.parse(f.clock()));
    assert.ok(f.c.currentV2().grant!.expires_at_ms < Date.parse(f.clock()));
    await assert.rejects(f.c.start(), /AUTHORITY_CLOSED/); f.unchangedIntent();
  } finally { await f.close(); }
});

for (const replaced of [false, true]) {
  test(`T12 recovery refuses a ${replaced ? 'replaced' : 'expired'} writer lease before dispatch`, async () => {
    const f = await pending(`v2-recover-lease-${replaced}`);
    try {
      f.advance(31000);
      if (replaced) {
        const next = f.store.acquireGovernanceLease(f.id, 'synthetic-replacement');
        assert.equal(next.fencing_token, f.lease.fencing_token + 1);
      }
      await assert.rejects(f.c.start(), /LEASE_FENCED/); f.unchangedIntent();
    } finally { await f.close(); }
  });
}

for (const cancellation of [false, true]) {
  test(`T11 recovery remains blocked by another delegation's ${cancellation ? 'unsettled cancellation' : 'UNKNOWN effect'}`, async () => {
    const f = await pending(`v2-recover-global-${cancellation}`);
    const other = new GovernanceCoordinator({ runtimeRoot: f.c.runtimeRoot, testHost: { synthetic: true, now: f.clock } });
    try {
      other.createV2(SIGNAL_PROFILE, { requirementResources: ['A'], planResources: ['A'] });
      await controlV2(other, 'APPROVE', {}, f.clock());
      const source = other.recordProposal(payloadV2(other, 'A')), record = other.currentV2();
      const admitted = f.store.submitGovernanceProposal(record.delegation_id, record.lease, source.source_record_id);
      assert.equal(admitted.status, 'ADMITTED');
      if (admitted.status !== 'ADMITTED') throw new Error('Expected other intent');
      f.store.dispatchGovernance(record.delegation_id, record.lease, admitted.effect.effect_id);
      f.store.observeGovernance(record.delegation_id, record.lease, admitted.effect.effect_id, {
        status: cancellation ? 'FAILED' : 'UNKNOWN', cancel_status: cancellation ? 'UNKNOWN' : 'NONE',
        verification_status: cancellation ? 'FAIL' : 'UNKNOWN', backend_identity: null, evidence: { synthetic_storage_observation: true },
        artifacts: [], reason: 'SYNTHETIC guard fixture: unresolved external effect, never real worker evidence',
      });
      assert.equal(other.currentV2().has_unknown, true);
      await assert.rejects(f.c.start(), /EFFECT_UNKNOWN/); f.unchangedIntent();
      assert.equal(workerCount(other), 0);
    } finally { await other.close(); await f.close(); }
  });
}

for (const changed of ['input', 'implementation'] as const) {
  test(`T13 recovery refuses changed ${changed} bytes without rewriting its stored binding`, async () => {
    const packageRoot = join(testRuntime(`v2-recover-${changed}-package`), 'package');
    mkdirSync(join(packageRoot, 'test/fixtures/governance/signal'), { recursive: true });
    cpSync('migrations', join(packageRoot, 'migrations'), { recursive: true });
    cpSync('package-lock.json', join(packageRoot, 'package-lock.json'));
    cpSync('test/fixtures/governance/signal/measurements.csv', join(packageRoot, 'test/fixtures/governance/signal/measurements.csv'));
    const f = await pending(`v2-recover-${changed}`, { packageRoot });
    try {
      const binding = f.c.currentV2().seed.inputs.implementation;
      const path = join(packageRoot, changed === 'input' ? 'test/fixtures/governance/signal/measurements.csv' : 'package-lock.json');
      const bytes = readFileSync(path, 'utf8');
      writeFileSync(path, changed === 'input' ? bytes.replace('A,0,1', 'A,0,9') : bytes + '\n');
      assert.notEqual(readFileSync(path, 'utf8'), bytes);
      await assert.rejects(f.c.start(), /SCOPE_MISMATCH/); f.unchangedIntent();
      assert.deepEqual(f.c.currentV2().seed.inputs.implementation, binding);
    } finally { await f.close(); }
  });
}

test('T12 recovery rechecks its plan after setup immediately before worker launch', async () => {
  let setups = 0;
  const f = await pending('v2-recover-final-plan', { testHost: { afterSetup: (_request, host) => { setups++; host.revisePlan([]); } } });
  try {
    await assert.rejects(f.c.start(), /PLAN|SCOPE_MISMATCH|EFFECT_NOT_DISPATCHABLE/);
    assert.equal(setups, 1); assert.equal(workerCount(f.c), 0);
    assert.equal(f.c.currentV2().effects.length, 1); assert.equal(f.c.currentV2().effects[0]!.effect_id, f.effect.effect_id);
    assert.equal(f.c.currentV2().consumed, 1); assert.equal(f.c.currentV2().candidate, null);
    assert.equal(f.c.currentV2().effects[0]!.evidence.worker_not_started, true);
    f.store.verifyEventChain(); f.store.verifyProjectionConsistency();
  } finally { await f.close(); }
});

for (const status of ['DISPATCHING', 'RUNNING', 'UNKNOWN'] as const) {
  test(`T11 recognition and explicit start never redispatch an existing ${status} effect`, async () => {
    const f = await pending(`v2-recover-no-redispatch-${status.toLowerCase()}`);
    try {
      f.store.dispatchGovernance(f.id, f.lease, f.effect.effect_id);
      if (status !== 'DISPATCHING') f.store.observeGovernance(f.id, f.lease, f.effect.effect_id, {
        status, cancel_status: 'NONE', verification_status: status === 'UNKNOWN' ? 'UNKNOWN' : 'NOT_CHECKED',
        backend_identity: 'synthetic-observer:existing-effect', evidence: { synthetic_storage_observation: true }, artifacts: [],
        reason: 'SYNTHETIC state fixture: no actual worker launched by this fixture',
      });
      const before = f.c.currentV2(), events = f.store.verifyEventChain().events;
      assert.equal((await f.c.submitProposal(f.source.source_record_id)).status, 'EXISTING');
      assert.deepEqual(f.c.currentV2(), before); assert.equal(f.store.verifyEventChain().events, events);
      await f.c.start();
      assert.equal(f.c.currentV2().effects.length, 1); assert.deepEqual(f.c.currentV2().effects[0], before.effects[0]);
      assert.equal(f.c.currentV2().consumed, 1); assert.equal(workerCount(f.c), 0);
      assert.equal(f.c.currentV2().candidate, null);
      assert.equal(f.store.eventTimeline(f.id).filter(event => event.event_type === 'governance.v2.dispatching').length, 1);
      f.store.verifyEventChain(); f.store.verifyProjectionConsistency();
    } finally { await f.close(); }
  });
}

test('T12 recovery refuses a cancellation obligation observed in another delegation after setup', async () => {
  let lateObservation!: () => void, setups = 0;
  const f = await pending('v2-recover-final-global', { testHost: { afterSetup: () => { setups++; lateObservation(); } } });
  const other = new GovernanceCoordinator({ runtimeRoot: f.c.runtimeRoot, testHost: { synthetic: true, now: f.clock } });
  try {
    other.createV2(SIGNAL_PROFILE, { requirementResources: ['A'], planResources: ['A'] });
    await controlV2(other, 'APPROVE', {}, f.clock());
    const source = other.recordProposal(payloadV2(other, 'A')), record = other.currentV2();
    const admitted = f.store.submitGovernanceProposal(record.delegation_id, record.lease, source.source_record_id);
    assert.equal(admitted.status, 'ADMITTED');
    if (admitted.status !== 'ADMITTED') throw new Error('Expected other intent');
    f.store.dispatchGovernance(record.delegation_id, record.lease, admitted.effect.effect_id);
    const failed = { status: 'FAILED' as const, cancel_status: 'NONE' as const, verification_status: 'FAIL' as const,
      backend_identity: null, evidence: { synthetic_storage_observation: true }, artifacts: [],
      reason: 'SYNTHETIC terminal observation fixture, never a real worker result' };
    f.store.observeGovernance(record.delegation_id, record.lease, admitted.effect.effect_id, failed);
    assert.equal(other.currentV2().has_unknown, false);
    lateObservation = () => {
      f.store.observeGovernance(record.delegation_id, record.lease, admitted.effect.effect_id, {
        ...failed, cancel_status: 'UNKNOWN', reason: 'SYNTHETIC late observation leaves an unresolved cancellation obligation',
      });
      assert.equal(other.currentV2().has_unknown, true);
    };
    await assert.rejects(f.c.start(), /EFFECT_UNKNOWN/);
    assert.equal(setups, 1); assert.equal(workerCount(f.c), 0); assert.equal(workerCount(other), 0);
    assert.equal(f.c.currentV2().effects.length, 1); assert.equal(f.c.currentV2().effects[0]!.effect_id, f.effect.effect_id);
    assert.equal(f.c.currentV2().effects[0]!.evidence.worker_not_started, true);
    assert.equal(f.c.currentV2().consumed, 1); assert.equal(f.c.currentV2().candidate, null);
    f.store.verifyEventChain(); f.store.verifyProjectionConsistency();
  } finally { await other.close(); await f.close(); }
});
