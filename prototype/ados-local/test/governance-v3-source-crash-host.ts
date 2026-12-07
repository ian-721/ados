import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { GovernanceCoordinator } from '../src/coordinator/governance.js';
import { EventStore } from '../src/storage/event-store.js';
import { GovernedTaskApplication } from '../src/application/governed-task.js';
import { authenticateSyntheticController } from '../src/application/owner-context.js';
import { governanceCardDigestV3, governanceDecisionDigestV3, modelContextIdentityV3, type GovernanceDecisionV3 } from '../src/governance/v3-types.js';
import { fakeResponse, fakeServices, fixtureInput } from './governance-v3-support.js';

// This disposable host alone injects the crash after the real source transaction.
// All model responses are explicit fixtures; no network transport is installed.
const [mode, runtimeArgument, guard = 'none'] = process.argv.slice(2);
if (!runtimeArgument || !['crash', 'recover'].includes(mode ?? '') || (mode === 'recover' && !process.send)) throw new Error('ISOLATED_SOURCE_CRASH_TEST_HOST_REQUIRED');
const runtimeRoot = resolve(runtimeArgument);
let offset = 0, setupCount = 0, workerClosedCount = 0;
const now = (): string => new Date(Date.now() + offset).toISOString();
const fixture = fakeServices(request => ({ ...fakeResponse(request), startedAt: now(), completedAt: now() }));
const host = new GovernanceCoordinator({ runtimeRoot, modelServices: fixture.services, testHost: {
  synthetic: true, now, afterSetup: () => { setupCount++; }, afterWorkerClosed: () => { workerClosedCount++; },
} });
const application = new GovernedTaskApplication(host);
const owner = authenticateSyntheticController({ synthetic: true });

if (mode === 'crash') {
  const original = EventStore.prototype.recordGovernanceProposalSourceV3;
  EventStore.prototype.recordGovernanceProposalSourceV3 = function (...args) {
    const source = original.apply(this, args);
    const record = this.getGovernanceV3(args[0]);
    assert.equal(record.sources.length, 1); assert.deepEqual(record.sources[0], source);
    assert.equal(record.model_calls[0]!.status, 'SUCCEEDED'); assert.equal(record.effects.length, 0);
    writeFileSync(join(runtimeRoot, 'source-committed.json'), JSON.stringify({ record, sends: fixture.sent.length, setupCount, workerClosedCount }, null, 2));
    // No orderly close/PAUSE: simulate losing the process before admission commit.
    process.exit(93);
  };
  const record = await application.prepare(fixtureInput());
  await application.applyOwnerDecision(owner, application.preview(record.delegation_id, 'approve'), 'SYNTHETIC_CONTROL source-commit crash regression');
  await host.start();
  throw new Error('SOURCE_COMMIT_CRASH_NOT_REACHED');
}

const stored = host.listRecords()[0]!;
offset = Date.parse(stored.lease.expires_at) + 1 - Date.now();
if (guard === 'expired') offset = stored.grant!.expires_at_ms + 1 - Date.now();
await host.openRecord(stored.delegation_id);
const opened = host.currentV3();
assert.equal(fixture.sent.length, 0); assert.equal(setupCount, 0); assert.equal(workerClosedCount, 0);
process.send?.({ type: 'opened', record: opened, sends: 0, setupCount, workerClosedCount });

await new Promise<void>((resolveMessage, reject) => process.once('message', value => value === 'continue' ? resolveMessage() : reject(new Error('EXPLICIT_CONTINUE_REQUIRED'))));
const store = new EventStore(join(runtimeRoot, 'state.sqlite'), { storeKind: 'governance-v1', now });
let strictConflictRejected = false;
try {
  const source = opened.sources[0]!;
  // Reuse must not weaken the store's immutable-source conflict check.
  assert.throws(() => store.recordGovernanceProposalSourceV3(opened.delegation_id, opened.lease, { ...source, created_at: now() }), /PROPOSAL_SOURCE_CONFLICT/);
  strictConflictRejected = true;
  assert.deepEqual(host.currentV3().sources, opened.sources);
  if (guard === 'paused' || guard === 'cancelled') {
    const current = host.currentV3();
    const decision: GovernanceDecisionV3 = { action: guard === 'paused' ? 'PAUSE' : 'CANCEL', expected_revision: current.revision, card_digest: governanceCardDigestV3(current), payload: {} };
    await host.controlV3({ schema_version: 'governance-receipt/v0.3', receipt_id: 'synthetic-source-recovery-'+guard,
      delegation_id: current.delegation_id, actor_id: current.seed.owner_actor_id, controller_id: 'synthetic-test-controller/v0.1', authn_method: 'synthetic',
      decision, decision_digest: governanceDecisionDigestV3(decision), issued_at: now(), reason: 'SYNTHETIC_CONTROL recovery guard regression' }, owner);
  } else if (guard === 'input-changed') {
    writeFileSync(opened.seed.inputs.input_path as string, 'x,y\n0,0\n1,1\n2,2\n');
  } else if (guard === 'unknown') {
    const callId = 'synthetic-unconfirmed-send';
    store.prepareGovernanceModelCallV3(opened.delegation_id, opened.lease, {
      schema_version: 'governance-model-call/v0.3', call_id: callId, task_id: opened.delegation_id, turn_kind: 'proposal', source_kind: 'synthetic_test',
      context: modelContextIdentityV3(opened, null), request: opened.model_calls[0]!.request, status: 'PREPARED', send_sequence: null,
      prepared_at: now(), sent_at: null, returned_at: null, response: null, reason: 'Synthetic interrupted-send marker; no HTTP performed',
    });
    store.markGovernanceModelDispatchV3(opened.delegation_id, opened.lease, callId);
    store.finishGovernanceModelCallV3(opened.delegation_id, opened.lease, callId, 'UNKNOWN', null, 'Synthetic unconfirmed send; never retry');
  } else if (guard === 'lease-replaced') {
    store.releaseGovernanceLease(opened.delegation_id, opened.lease);
    store.acquireGovernanceLease(opened.delegation_id, 'synthetic-replacement-holder');
  }
} finally { store.close(); }

let error: string | null = null;
try {
  const shown = host.currentV3();
  await application.continueTask(shown.delegation_id, shown.revision, governanceCardDigestV3(shown));
} catch (failure) { error = failure instanceof Error ? failure.message : String(failure); }
const record = host.currentV3();
writeFileSync(join(runtimeRoot, 'source-recovered.json'), JSON.stringify({ record, error, sends: fixture.sent.length, setupCount, workerClosedCount, strictConflictRejected }, null, 2));
await host.close();
process.send?.({ type: 'completed', record, error, sends: fixture.sent.length, setupCount, workerClosedCount, strictConflictRejected });
process.disconnect();
