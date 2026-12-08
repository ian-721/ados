import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import Database from 'better-sqlite3';
import { EventStore } from '../src/storage/event-store.js';
import { canonicalJson, hashCanonical, sha256Text } from '../src/canonical/index.js';
import { prepareCalibrationSeedV4, phase3Binding } from '../src/compiler/calibration-task-v4.js';
import { CALIBRATION_ARTIFACTS, DEFAULT_CALIBRATION_METADATA } from '../src/profiles/calibration/index.js';
import { PHASE3_CONTRACT_V4, EXTERNAL_ADAPTER_V4, governanceCardDigestV4, governanceDecisionDigestV4, semanticContextDigestV4,
  type ExternalProposalArguments, type ExternalSourceV4, type GovernanceDecisionV4, type GovernanceReceiptV4 } from '../src/governance/v4-types.js';
import { validateSeedV4, validateSourceV4 } from '../src/governance/v4-wire.js';
import { buildCandidateV4, resultReceiptV4 } from '../src/governance/v4-coverage.js';
import type { JsonValue } from '../src/types.js';
import type { GovernanceRecordV2 } from '../src/governance/v2-types.js';
import { testRuntime } from './governance-support.js';
import { v3StorageFixture } from './governance-v3-storage-support.js';

function fixture(name: string) {
  const root = testRuntime('v4-storage-' + name), db = join(root, 'state.sqlite'); let now = Date.parse('2026-12-08T03:00:00.000Z');
  const clock = () => new Date(now).toISOString();
  const seed = prepareCalibrationSeedV4({ userRequest: 'SYNTHETIC_CONTROL storage assertion only',
    inputPath: resolve('fixtures/calibration/norris-calibration.csv'), metadata: DEFAULT_CALIBRATION_METADATA },
  { packageRoot: process.cwd(), runtimeRoot: root, delegationId: 'gov:' + randomUUID(), actorId: 'synthetic-owner', synthetic: true, now: clock(), scenario: name });
  const store = new EventStore(db, { storeKind: 'governance-v1', now: clock }); let lease = store.createGovernanceV4(seed, 'fixture-holder', 120).lease;
  const current = () => store.getGovernanceV4(seed.delegation_id);
  function receipt(action: GovernanceDecisionV4['action'], payload: unknown = {}): GovernanceReceiptV4 {
    const record = current(), decision = { action, payload, expected_revision: record.revision, card_digest: governanceCardDigestV4(record) } as GovernanceDecisionV4;
    return { schema_version: 'governance-receipt/v0.4', receipt_id: randomUUID(), delegation_id: seed.delegation_id, actor_id: seed.owner_actor_id,
      controller_id: 'synthetic-test-controller/v0.1', authn_method: 'synthetic', decision, decision_digest: governanceDecisionDigestV4(decision), issued_at: clock(), reason: 'SYNTHETIC_CONTROL storage assertion only' };
  }
  function source(overrides: Partial<ExternalSourceV4> = {}, argumentsOverride: Partial<ExternalProposalArguments> = {}): ExternalSourceV4 {
    const record = current(), args = { operation_ref: seed.capabilities[0]!.operation_ref, expected_revision: record.revision,
      context_digest: semanticContextDigestV4(record), reason: 'SYNTHETIC_STORAGE_ASSERTION', ...argumentsOverride };
    const raw_payload = canonicalJson(args as unknown as JsonValue);
    return { schema_version: 'governance-external-source/v0.4', source_record_id: randomUUID(), delegation_id: seed.delegation_id,
      authenticated_subject: seed.subject, source_kind: 'synthetic_test', activation_id: 'activation-1', adapter_ref: EXTERNAL_ADAPTER_V4,
      native_call_id: randomUUID(), native_thread_id: null, native_session_id: null, protocol_request_id: 1,
      received_metadata: {}, raw_payload, raw_payload_digest: sha256Text(raw_payload), created_at: clock(),
      context: { revision: args.expected_revision, semantic_digest: args.context_digest }, ...overrides };
  }
  const recordSource = (s = source()) => store.recordGovernanceProposalSourceV4(seed.delegation_id, lease, s);
  const admit = (s: ExternalSourceV4, recoveryReceiptId?: string) => store.submitGovernanceProposalV4(seed.delegation_id, lease, s.source_record_id, undefined, recoveryReceiptId === undefined ? { intakeSource: s } : { recoveryReceiptId });
  return { root, db, store, seed, current, clock, receipt, source, recordSource, admit, lease: () => lease,
    approve: () => store.approveGovernanceV4(seed.delegation_id, lease, receipt('APPROVE')),
    control: (r: GovernanceReceiptV4) => store.controlGovernanceV4(seed.delegation_id, lease, r),
    advance: (ms: number) => { now += ms; }, replace: () => { lease = store.acquireGovernanceLease(seed.delegation_id, 'replacement-' + randomUUID(), 120); return lease; } };
}

test('P3-01/02 v4 strict envelopes preserve schema-valid rejected input without Owner authority', () => {
  const f = fixture('strict'); try {
    const bad = f.recordSource(f.source({}, { operation_ref: 'unregistered-operation' }));
    assert.throws(() => f.admit(bad), /UNSUPPORTED_CAPABILITY:operation/);
    assert.equal(f.current().sources[0]!.raw_payload, bad.raw_payload); assert.equal(f.current().effects.length, 0); assert.equal(f.current().grant, null);
    const before = f.store.verifyEventChain().events;
    for (const extra of ['actor', 'approved', 'task_path', 'method', 'schema_version']) {
      const raw = canonicalJson({ ...JSON.parse(f.source().raw_payload), [extra]: 'forged' });
      assert.throws(() => f.recordSource(f.source({ raw_payload: raw, raw_payload_digest: sha256Text(raw) })));
    }
    assert.throws(() => validateSeedV4({ ...f.seed, model_policy: {} }));
    assert.throws(() => f.recordSource(f.source({ delegation_id: 'gov:other' })), /SUBJECT_MISMATCH/);
    assert.throws(() => f.recordSource(f.source({ adapter_ref: 'unsupported-adapter' })), /UNSUPPORTED_CAPABILITY/);
    assert.equal(f.store.verifyEventChain().events, before); f.store.verifyProjectionConsistency();
    const unicode = f.recordSource(f.source({}, { operation_ref: '😀'.repeat(256), reason: '😀'.repeat(1024) }));
    assert.equal(f.current().sources.at(-1)!.raw_payload, unicode.raw_payload);
    assert.throws(() => f.admit(unicode), /UNSUPPORTED_CAPABILITY:operation/);
  } finally { f.store.close(); }
});

test('P3-05 native invocation payload conflicts and operation-level duplicates keep one reservation', () => {
  const f = fixture('dedupe'); try {
    f.approve(); const original = f.recordSource(); const result = f.admit(original); assert.equal(result.status, 'ADMITTED');
    const duplicate = f.source({ native_call_id: original.native_call_id, protocol_request_id: 999 });
    assert.deepEqual(f.recordSource(duplicate), original);
    const conflict = f.source({ native_call_id: original.native_call_id }, { reason: 'changed' });
    assert.throws(() => f.recordSource(conflict), /PROPOSAL_SOURCE_CONFLICT/);
    const fresh = f.recordSource(f.source({ native_call_id: null, activation_id: 'activation-2' }));
    assert.equal(f.admit(fresh).status, 'EXISTING'); assert.equal(f.current().consumed, 1); assert.equal(f.current().effects.length, 1);
    assert.equal(f.current().sources[1]!.native_call_id, null); assert.equal(f.current().sources[0]!.created_at, original.created_at);
    f.store.verifyProjectionConsistency();
  } finally { f.store.close(); }
});

test('P3-06 stored unlinked source survives reopen and needs a current source-bound Owner continuation', () => {
  const f = fixture('recover-source'); try {
    f.approve(); const original = f.recordSource(); const raw = canonicalJson(original as unknown as JsonValue);
    f.store.releaseGovernanceLease(f.seed.delegation_id, f.lease()); f.replace(); f.advance(1000);
    assert.throws(() => f.recordSource(f.source({ activation_id: 'activation-2', native_call_id: 'new-native-call' })), /RECOVERY_REQUIRED/);
    f.control(f.receipt('PAUSE'));
    assert.throws(() => f.admit(original), /RECOVERY_DECISION_REQUIRED|STALE_EXTERNAL_CONTEXT/);
    const recovery = f.receipt('CONTINUE', { source_record_id: original.source_record_id, effect_id: null, context_digest: semanticContextDigestV4(f.current()) });
    f.control(recovery); assert.equal(f.current().control_state, 'OPEN');
    assert.equal(f.admit(original, recovery.receipt_id).status, 'ADMITTED');
    assert.equal(canonicalJson(f.current().sources[0] as unknown as JsonValue), raw);
    const before = f.current(); f.store.rebuildProjections(); assert.deepEqual(f.current(), before); f.store.verifyProjectionConsistency();
  } finally { f.store.close(); }
});

test('P3-06 changed semantic context cannot recover the original source and current Owner revision is checked', () => {
  const f = fixture('semantic'); try {
    f.approve(); const original = f.recordSource();
    f.store.reviseGovernancePlanV4(f.seed.delegation_id, f.lease(), { ...f.current().plan, revision: 2 }, f.current().revision, f.seed.subject);
    assert.throws(() => f.control(f.receipt('CONTINUE', { source_record_id: original.source_record_id, effect_id: null, context_digest: semanticContextDigestV4(f.current()) })), /RECOVERY_SOURCE_MISMATCH/);
    assert.throws(() => f.admit(original), /STALE_EXTERNAL_CONTEXT/);
    const fresh = f.recordSource(); assert.equal(f.admit(fresh).status, 'ADMITTED');
    f.store.verifyProjectionConsistency();
  } finally { f.store.close(); }
});

test('P3-06 reopening storage at unchanged control revision cannot reuse an old or reconstructed live intake claim', () => {
  const f = fixture('reopen-intake'); f.approve(); const original = f.recordSource(), revision = f.current().revision;
  f.store.releaseGovernanceLease(f.seed.delegation_id, f.lease()); f.store.close();
  const reopened = new EventStore(f.db, { storeKind: 'governance-v1', now: f.clock });
  try {
    const lease = reopened.acquireGovernanceLease(f.seed.delegation_id, 'new-process-holder', 120);
    let record = reopened.getGovernanceV4(f.seed.delegation_id); assert.equal(record.revision, revision);
    assert.throws(() => reopened.submitGovernanceProposalV4(f.seed.delegation_id, lease, original.source_record_id), /RECOVERY_DECISION_REQUIRED/);
    assert.throws(() => reopened.submitGovernanceProposalV4(f.seed.delegation_id, lease, original.source_record_id, undefined, { intakeSource: original }), /RECOVERY_DECISION_REQUIRED/);
    const retry = reopened.recordGovernanceProposalSourceV4(f.seed.delegation_id, lease, original);
    assert.throws(() => reopened.submitGovernanceProposalV4(f.seed.delegation_id, lease, original.source_record_id, undefined, { intakeSource: retry }), /RECOVERY_DECISION_REQUIRED/);
    assert.equal(reopened.getGovernanceV4(f.seed.delegation_id).effects.length, 0);
    const decision: GovernanceDecisionV4 = { action: 'CONTINUE', expected_revision: record.revision, card_digest: governanceCardDigestV4(record),
      payload: { source_record_id: original.source_record_id, effect_id: null, context_digest: semanticContextDigestV4(record) } };
    const receipt: GovernanceReceiptV4 = { schema_version: 'governance-receipt/v0.4', receipt_id: randomUUID(), delegation_id: record.delegation_id,
      actor_id: record.seed.owner_actor_id, controller_id: 'synthetic-test-controller/v0.1', authn_method: 'synthetic', decision,
      decision_digest: governanceDecisionDigestV4(decision), issued_at: f.clock(), reason: 'SYNTHETIC_CONTROL current recovery' };
    reopened.controlGovernanceV4(f.seed.delegation_id, lease, receipt);
    assert.equal(reopened.submitGovernanceProposalV4(f.seed.delegation_id, lease, original.source_record_id, undefined, { recoveryReceiptId: receipt.receipt_id }).status, 'ADMITTED');
    record = reopened.getGovernanceV4(f.seed.delegation_id); assert.deepEqual(record.sources[0], original); assert.equal(record.consumed, 1);
    reopened.verifyProjectionConsistency();
  } finally { reopened.close(); }
});

test('P3-07 dispatch-before-spawn uncertainty remains UNKNOWN after lease replacement and retries never reserve twice', () => {
  const f = fixture('unknown'); try {
    f.approve(); const source = f.recordSource(), admission = f.admit(source); assert.equal(admission.status, 'ADMITTED');
    f.store.dispatchGovernance(f.seed.delegation_id, f.lease(), admission.effect.effect_id);
    f.advance(121000); f.replace(); const record = f.current();
    assert.equal(record.effects[0]!.status, 'UNKNOWN'); assert.equal(record.has_unknown, true); assert.equal(record.consumed, 1);
    assert.equal(f.admit(source).status, 'EXISTING');
    assert.throws(() => f.store.dispatchGovernance(f.seed.delegation_id, f.lease(), admission.effect.effect_id));
    assert.throws(() => f.control(f.receipt('CONTINUE', { source_record_id: source.source_record_id, effect_id: admission.effect.effect_id, context_digest: semanticContextDigestV4(record) })), /AUTHORITY_CLOSED/);
    assert.equal(buildCandidateV4(record), null); f.store.rebuildProjections(); assert.deepEqual(f.current(), record);
  } finally { f.store.close(); }
});

test('P3-11 result projection binds original source and checked facts independently from HTTP retries and native prose', () => {
  const f = fixture('receipt'); try {
    f.approve(); const source = f.recordSource(), admission = f.admit(source); assert.equal(admission.status, 'ADMITTED');
    f.store.dispatchGovernance(f.seed.delegation_id, f.lease(), admission.effect.effect_id);
    f.store.observeGovernance(f.seed.delegation_id, f.lease(), admission.effect.effect_id, { status: 'SUCCEEDED', verification_status: 'PASS', cancel_status: 'NONE',
      backend_identity: 'synthetic-storage-observation', evidence: { synthetic_storage_assertion: true, scientific_facts: { n: 3, intercept: 1, slope: 1, SSE: 0,
        residual_standard_deviation: 0, R2: 1, R2_status: 'defined', warnings: ['SYNTHETIC_STORAGE_ASSERTION; not a worker result'] } },
      artifacts: CALIBRATION_ARTIFACTS.map(([name]) => ({ path: 'synthetic/' + name, digest: sha256Text(name) })), reason: 'SYNTHETIC_STORAGE_ASSERTION' });
    const candidate = buildCandidateV4(f.current()); assert.ok(candidate); assert.equal(candidate.artifacts.length, 5); assert.equal(candidate.result.artifacts.length, 5);
    f.store.setGovernanceCandidateV4(f.seed.delegation_id, f.lease(), candidate);
    const duplicate = f.recordSource(f.source({ activation_id: 'later-activation' })); assert.equal(f.admit(duplicate).status, 'EXISTING');
    assert.equal(resultReceiptV4(f.current())!.digest, candidate.result.digest); assert.equal(buildCandidateV4(f.current())!.digest, candidate.digest);
    assert.equal(candidate.result.source_record_id, source.source_record_id); assert.ok(!('model_calls' in f.current())); assert.ok(!('explanation_call_id' in candidate));
    assert.equal(f.current().acceptance, 'OWNER_ACCEPTANCE_PENDING');
    assert.throws(() => f.store.setGovernanceCandidateV4(f.seed.delegation_id, f.lease(), { ...candidate, result: { ...candidate.result, facts: { ...candidate.result.facts, slope: 2 } } }), /GOVERNANCE_CANDIDATE_INVALID/);
    f.store.verifyProjectionConsistency();
  } finally { f.store.close(); }
});

test('P3-12 v4 uses adopted contract bytes and new implementation pins without rewriting historical accepted v2 facts', () => {
  const baseline = JSON.parse(readFileSync('test/fixtures/governance-v3/fixed-base-v2-events.json', 'utf8')) as { record: GovernanceRecordV2; events: Record<string, string | number | null>[] };
  const f = fixture('mixed'); f.store.close(); const path = join(f.root, 'mixed.sqlite');
  new EventStore(path, { storeKind: 'governance-v1' }).close();
  const db = new Database(path);
  try { const fields = Object.keys(baseline.events[0]!); const insert = db.prepare(`INSERT INTO events (${fields.join(',')}) VALUES (${fields.map(() => '?').join(',')})`);
    db.transaction(() => { for (const event of baseline.events) insert.run(...fields.map(field => event[field])); })();
  } finally { db.close(); }
  const store = new EventStore(path, { storeKind: 'governance-v1', now: f.clock });
  try {
    store.rebuildProjections(); assert.deepEqual(store.getGovernanceV2(baseline.record.delegation_id), baseline.record);
    store.createGovernanceV4(f.seed, 'v4-holder'); const before = store.listGovernanceRecords();
    store.rebuildProjections(); store.verifyEventChain(); store.verifyProjectionConsistency(); assert.deepEqual(store.listGovernanceRecords(), before);
    assert.deepEqual(store.getGovernanceV2(baseline.record.delegation_id).seed.inputs.implementation, baseline.record.seed.inputs.implementation);
    assert.equal(store.getGovernanceV2(baseline.record.delegation_id).acceptance, 'ACCEPTED');
    const binding = phase3Binding(process.cwd()); assert.deepEqual(binding.phase3_contract, PHASE3_CONTRACT_V4);
    assert.equal(binding.lock_digest, sha256Text(readFileSync('package-lock.json'))); assert.equal(binding.semantic_version, 'governance-delegation/v0.4');
    assert.notEqual(f.seed.pinned_digest, baseline.record.seed.pinned_digest);
  } finally { store.close(); }
});

test('P3-12 existing v3 model/source/pins replay unchanged alongside v4', () => {
  const v3 = v3StorageFixture('v4-mixed-v3'); const f = fixture('v3-companion'); f.store.close();
  try {
    v3.approve(); v3.propose(); const old = v3.current(); v3.store.createGovernanceV4(f.seed, 'v4-holder');
    const before = v3.store.listGovernanceRecords(); v3.store.rebuildProjections(); v3.store.verifyEventChain(); v3.store.verifyProjectionConsistency();
    assert.deepEqual(v3.store.listGovernanceRecords(), before); assert.deepEqual(v3.current(), old);
  } finally { v3.store.close(); }
});

const oldDispatcher = process.env.ADOS_PHASE2_DISPATCHER ?? (process.platform === 'win32' ? 'I:/ados-p2/prototype/ados-local/dist/src/governance/version-dispatcher.js' : '');
test('P3-12 preserved old executable explicitly rejects a v4 record and v4 event', { skip: !oldDispatcher || !existsSync(oldDispatcher) }, () => {
  const before = sha256Text(readFileSync(oldDispatcher));
  const result = spawnSync(process.execPath, ['--input-type=module', '--eval',
    `import assert from 'node:assert/strict'; import {readVersionedGovernanceRecord,governanceEventVersion} from ${JSON.stringify(pathToFileURL(oldDispatcher).href)}; assert.throws(()=>readVersionedGovernanceRecord(JSON.stringify({schema_version:'governance-delegation/v0.4',seed:{schema_version:'governance-delegation/v0.4'}})),/UNSUPPORTED_GOVERNANCE_VERSION/); assert.throws(()=>governanceEventVersion('governance.v4.created'),/UNSUPPORTED_GOVERNANCE_VERSION/); console.log('OLD_EXECUTABLE_REJECTED_V4');`], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); assert.match(result.stdout, /OLD_EXECUTABLE_REJECTED_V4/); assert.equal(sha256Text(readFileSync(oldDispatcher)), before);
});
