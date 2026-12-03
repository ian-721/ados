import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { readGovernanceRecordStatus } from '../src/coordinator/governance.js';
import { SIGNAL_PROFILE } from '../src/profiles/governance-profiles.js';
import { EventStore } from '../src/storage/event-store.js';
import type { GovernanceRecordV2 } from '../src/governance/v2-types.js';
import { testCoordinator, testRuntime } from './governance-support.js';
import { controlV2 } from './governance-v2-support.js';

const selection = { permissionResources: ['A'], requirementResources: ['A'], planResources: ['A'] };
const workerCount = (record: GovernanceRecordV2): number => new Set(record.effects.flatMap(effect => effect.observations)
  .filter(observation => observation.evidence.worker_started === true).map(observation => observation.backend_identity)).size;
function assertPending(record: GovernanceRecordV2): void {
  assert.equal(record.effects.length, 1);
  assert.equal(record.effects[0]!.status, 'INTENT_RECORDED');
  assert.equal(record.effects[0]!.reservation, 'RESERVED');
  assert.equal(record.consumed, 1);
  assert.equal(workerCount(record), 0);
  assert.equal(record.candidate, null);
}
function assertCompleted(before: GovernanceRecordV2, after: GovernanceRecordV2): void {
  assert.equal(after.effects.length, 1);
  assert.equal(after.effects[0]!.effect_id, before.effects[0]!.effect_id);
  assert.deepEqual(after.effects[0]!.action, before.effects[0]!.action);
  assert.equal(after.effects[0]!.action_digest, before.effects[0]!.action_digest);
  assert.equal(after.effects[0]!.attempt, before.effects[0]!.attempt);
  assert.equal(after.consumed, 1);
  assert.equal(workerCount(after), 1);
  assert.equal(after.effects[0]!.status, 'SUCCEEDED');
  assert.equal(after.effects[0]!.verification_status, 'PASS');
  assert.ok(after.candidate);
  assert.equal(after.acceptance, 'OWNER_ACCEPTANCE_PENDING');
}
function evidence(name: string, runtimeRoot: string, snapshots: Record<string, GovernanceRecordV2>): void {
  const directory = resolve('.ados-local/phase1-evidence/recovery');
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, `${name}.json`), JSON.stringify({
    schema_version: 'phase1-intent-recovery-evidence/v1', control: 'SYNTHETIC_CONTROL', runtime_root: runtimeRoot,
    snapshots, worker_counts: Object.fromEntries(Object.entries(snapshots).map(([key, record]) => [key, workerCount(record)])),
  }, null, 2));
}

test('T07/T11 two delegations: busy first dispatch recovers only after explicit continue, with one effect/quota/worker', { timeout: 30000 }, async () => {
  const runtimeRoot = testRuntime('v2-busy-intent');
  let signal!: () => void;
  const checkpoint = new Promise<void>(resolveReady => { signal = resolveReady; });
  let release!: () => void;
  const first = testCoordinator('v2-busy-first', { checkpoint: () => true, onCheckpoint: (_request, resume) => { release = resume; signal(); } }, runtimeRoot);
  const second = testCoordinator('v2-busy-second', {}, runtimeRoot);
  let recovered: ReturnType<typeof testCoordinator> | undefined;
  let firstRun: Promise<void> | undefined;
  try {
    first.createV2(SIGNAL_PROFILE, selection, 'SYNTHETIC_BUSY_FIRST');
    second.createV2(SIGNAL_PROFILE, selection, 'SYNTHETIC_BUSY_INTENT');
    await controlV2(first, 'APPROVE');
    await controlV2(second, 'APPROVE');
    firstRun = first.start();
    await checkpoint;
    await assert.rejects(second.start(), /EFFECT_UNKNOWN/);
    const pending = second.currentV2(); assertPending(pending);
    const sourceId = pending.sources[0]!.source_record_id;
    assert.equal((await second.submitProposal(sourceId)).status, 'EXISTING');
    assert.deepEqual(second.currentV2(), pending);
    release(); await firstRun;
    assert.equal(workerCount(first.currentV2()), 1);
    assert.equal((await second.submitProposal(sourceId)).status, 'EXISTING');
    assert.deepEqual(second.currentV2(), pending);
    await second.close();
    recovered = testCoordinator('v2-busy-reopened', {}, runtimeRoot);
    await recovered.openRecord(pending.delegation_id);
    const opened = recovered.currentV2(); assertPending(opened);
    assert.equal(opened.control_state, 'PAUSED');
    await controlV2(recovered, 'RESUME');
    const resumed = recovered.currentV2(); assertPending(resumed);
    assert.equal((await recovered.submitProposal(sourceId)).status, 'EXISTING');
    assert.deepEqual(recovered.currentV2(), resumed);
    await recovered.start();
    const completed = recovered.currentV2(); assertCompleted(pending, completed);
    assert.equal((await recovered.submitProposal(sourceId)).status, 'EXISTING');
    assert.deepEqual(recovered.currentV2(), completed);
    evidence('busy', runtimeRoot, { pending, opened, resumed, completed });
  } finally {
    release?.(); await firstRun?.catch(() => undefined);
    await recovered?.close(); await second.close(); await first.close();
  }
});

test('T07/T08/T11 real process interruption after admission: replay/open/submit observe; explicit start performs first dispatch', { timeout: 30000 }, async () => {
  const runtimeRoot = testRuntime('v2-intent-crash');
  const child = spawnSync(process.execPath, [resolve('dist/test/governance-v2-intent-crash-host.js'), runtimeRoot],
    { cwd: process.cwd(), encoding: 'utf8', timeout: 15000, windowsHide: true });
  assert.equal(child.status, 18, child.stdout + child.stderr);
  const pending = JSON.parse(readFileSync(join(runtimeRoot, 'intent-crash.json'), 'utf8')) as GovernanceRecordV2;
  assertPending(pending);
  const replay = new EventStore(join(runtimeRoot, 'state.sqlite'), { storeKind: 'governance-v1' });
  try {
    replay.rebuildProjections(); replay.verifyEventChain(); replay.verifyProjectionConsistency();
    assert.deepEqual(replay.getGovernanceV2(pending.delegation_id), pending);
  } finally { replay.close(); }
  const c = testCoordinator('v2-intent-crash-reopened', { now: () => new Date(Date.now() + 31000).toISOString() }, runtimeRoot);
  try {
    await c.openRecord(pending.delegation_id);
    const opened = c.currentV2(); assertPending(opened);
    const sourceId = pending.sources[0]!.source_record_id;
    assert.equal((await c.submitProposal(sourceId)).status, 'EXISTING');
    assert.deepEqual(c.currentV2(), opened);
    await c.start();
    const completed = c.currentV2(); assertCompleted(pending, completed);
    assert.equal((await c.submitProposal(sourceId)).status, 'EXISTING');
    assert.deepEqual(c.currentV2(), completed);
    evidence('crash-before-dispatch', runtimeRoot, { pending, opened, completed });
  } finally { await c.close(); }
  const readback = readGovernanceRecordStatus(process.cwd(), pending.delegation_id, runtimeRoot);
  assert.equal(readback.schema_version, 'governance-delegation/v0.2');
  assertCompleted(pending, readback as GovernanceRecordV2);
});
