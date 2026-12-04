import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GovernanceCoordinator, readGovernanceRecordStatus } from '../src/coordinator/governance.js';
import { GovernedTaskApplication } from '../src/application/governed-task.js';
import { authenticateSyntheticController } from '../src/application/owner-context.js';
import { modelSendCountV3, governanceCardDigestV3 } from '../src/governance/v3-types.js';
import { createV3Host, fakeServices, fakeResponse, requestContext } from './governance-v3-support.js';

test('P2-01/02 prepare and readonly read/list do not send, execute, change lease or accept JSON identities', async () => {
  const t = await createV3Host('readonly');
  try {
    const before = t.host.currentV3();
    assert.equal(t.application.read(before.delegation_id).last_event_hash, before.last_event_hash);
    assert.equal(t.application.list()[0]!.last_event_hash, before.last_event_hash);
    await t.host.start();
    assert.equal(t.sent.length, 0); assert.equal(t.host.currentV3().effects.length, 0);
    await assert.rejects(t.application.applyOwnerDecision({ actorId: 'synthetic-owner', authentication: 'synthetic' }, t.application.preview(before.delegation_id, 'approve')), /OWNER_CHANNEL_REQUIRED/);
    const preview = t.application.preview(before.delegation_id, 'approve');
    await assert.rejects(t.application.applyOwnerDecision(t.owner, { ...preview, actionId: 'pause' }), /STALE_DECISION_PREVIEW/);
    await assert.rejects(t.application.applyOwnerDecision(t.owner, { ...preview, consequence: '只查看，不产生任何发送' }), /STALE_DECISION_PREVIEW/);
    assert.equal(t.host.currentV3().grant, null);
  } finally { await t.host.close(); }
});
test('P2-03/04/09/16 application full two-turn offline fixture runs actual worker and binds candidate to evidence', async () => {
  const t = await createV3Host('complete');
  try {
    await t.decide('approve'); await t.application.continueTask(t.record.delegation_id, t.host.currentV3().revision, governanceCardDigestV3(t.host.currentV3()));
    const record = t.host.currentV3();
    assert.ok(record.candidate); assert.equal(record.acceptance, 'OWNER_ACCEPTANCE_PENDING'); assert.equal(record.effects.length, 1);
    assert.equal(record.effects[0]!.verification_status, 'PASS'); assert.match(record.effects[0]!.backend_identity!, /^node-child:/);
    assert.equal(t.sent.length, 2); assert.equal(modelSendCountV3(record), 2); assert.equal(record.consumed, 1);
    assert.equal(record.sources[0]!.source_kind, 'synthetic_test'); assert.equal(record.proposal_links.length, 1);
    for (const [index, call] of record.model_calls.entries()) assert.equal(readFileSync(join(t.host.runtimeRoot, call.request.path), 'utf8'), t.sent[index]!.body);
    assert.equal(requestContext(t.sent[0]!).observation, null); assert.equal(requestContext(t.sent[1]!).observation?.status, 'PASS');
    assert.doesNotMatch(t.sent.map(x => x.body).join(''), /DEEPSEEK_API_KEY|original_path|input_path|norris-calibration.csv|0.262323073774029/);
    assert.match(readFileSync(t.host.report(), 'utf8'), /SYNTHETIC_CONTROL/);
    await t.decide('accept'); assert.equal(t.host.currentV3().acceptance, 'ACCEPTED');
  } finally { await t.host.close(); }
});
test('P2-08/11 invalid model proposal consumes model attempt only, never business effect or fallback', async () => {
  for (const payload of ['{"kind":"propose","kind":"stop","reason":"duplicate"}', '{"kind":"propose","operation_ref":"shell","reason":"x","approved":true}', '```json\n{}\n```', '{"kind":"propose","operation_ref":"unknown","reason":"x"}']) {
    const fixture = fakeServices(request => fakeResponse(request, payload)); const t = await createV3Host('invalid', {}, fixture);
    try { await t.decide('approve'); await t.host.start(); assert.equal(fixture.sent.length, 1); assert.equal(t.host.currentV3().effects.length, 0); assert.equal(t.host.currentV3().consumed, 0); assert.equal(t.host.currentV3().model_calls[0]!.status, 'FAILED'); }
    finally { await t.host.close(); }
  }
});
test('P2-16 explanation failure stays incomplete; explicit continue adds only explanation and never reruns OLS', async () => {
  const fixture = fakeServices((request, count) => fakeResponse(request, count === 2 ? '{"kind":"explain","fact_refs":["invented"],"text":"bad"}' : undefined));
  const t = await createV3Host('explain-recovery', {}, fixture);
  try {
    await t.decide('approve'); const shownBeforeRun = t.host.currentV3(); await t.host.start();
    const effect = t.host.currentV3().effects[0]!; assert.equal(effect.verification_status, 'PASS'); assert.equal(t.host.currentV3().candidate, null);
    assert.throws(() => t.application.preview(t.record.delegation_id, 'accept'), /VERIFICATION_FAILED/);
    await assert.rejects(t.application.continueTask(t.record.delegation_id, shownBeforeRun.revision, governanceCardDigestV3(shownBeforeRun)), /STALE_DECISION_PREVIEW/);
    await t.host.start(); assert.ok(t.host.currentV3().candidate); assert.equal(t.host.currentV3().effects.length, 1);
    assert.equal(t.host.currentV3().effects[0]!.backend_identity, effect.backend_identity); assert.equal(fixture.sent.length, 3);
    const call = t.host.currentV3().model_calls.at(-1)!; writeFileSync(join(t.host.runtimeRoot, call.response!.body!.path), 'tampered');
    await assert.rejects(t.decide('accept'), /model evidence changed/); assert.equal(t.host.currentV3().acceptance, 'OWNER_ACCEPTANCE_PENDING');
  } finally { await t.host.close(); }
});
test('P2-11 need_input, unsupported and stop terminate the task model loop without repeat sends', async () => {
  for (const turn of [{ kind: 'need_input', question: '请明确测量含义' }, { kind: 'unsupported', reason: '超出有限校准范围' }, { kind: 'stop', reason: '停止本任务' }]) {
    const fixture = fakeServices(request => fakeResponse(request, turn)); const t = await createV3Host('semantic-stop', {}, fixture);
    try { await t.decide('approve'); await t.host.start(); await t.host.start(); assert.equal(fixture.sent.length, 1); assert.equal(t.host.currentV3().effects.length, 0); assert.equal(t.host.currentV3().model_calls[0]!.status, 'SUCCEEDED'); }
    finally { await t.host.close(); }
  }
});
test('P2-12 post-send timeout becomes UNKNOWN, reopening and explicit continue never resend', async () => {
  const fixture = fakeServices(request => ({ ...fakeResponse(request), body: Buffer.alloc(0), receivedBytes: 0, complete: false, transportStatus: 'timeout' }));
  const t = await createV3Host('unknown', {}, fixture);
  await t.decide('approve'); await t.host.start();
  assert.equal(t.host.currentV3().model_calls[0]!.status, 'UNKNOWN'); await t.host.close();
  const reopened = new GovernanceCoordinator({ runtimeRoot: t.host.runtimeRoot, testHost: { synthetic: true }, modelServices: fixture.services });
  try { await reopened.openRecord(t.record.delegation_id); await reopened.start(); assert.equal(fixture.sent.length, 1); assert.equal(modelSendCountV3(reopened.currentV3()), 1); assert.equal(reopened.currentV3().candidate, null); }
  finally { await reopened.close(); }
});
test('P2-13 pause during model wait closes authority before late complete response; no worker', async () => {
  let deliver!: () => void, started!: () => void; const waiting = new Promise<void>(resolve => { started = resolve; });
  const fixture = fakeServices(request => new Promise(resolve => { deliver = () => resolve(fakeResponse(request)); started(); }));
  const t = await createV3Host('late', {}, fixture);
  try {
    await t.decide('approve'); const running = t.host.start(); await waiting;
    await t.decide('pause'); assert.equal(t.host.currentV3().control_state, 'PAUSED'); deliver(); await running;
    assert.equal(t.host.currentV3().model_calls[0]!.status, 'STALE'); assert.equal(t.host.currentV3().effects.length, 0); assert.equal(fixture.sent.length, 1);
  } finally { await t.host.close(); }
});
test('P2-13 orderly close aborts waiting model before completion and never starts worker', async () => {
  let started!: () => void; const waiting = new Promise<void>(resolve => { started = resolve; });
  const fixture = fakeServices((request, _count, signal) => new Promise(resolve => { signal!.addEventListener('abort', () => resolve({ ...fakeResponse(request), body: Buffer.alloc(0), receivedBytes: 0, complete: false, transportStatus: 'aborted' }), { once: true }); started(); }));
  const t = await createV3Host('close-wait', {}, fixture); await t.decide('approve'); const running = t.host.start(); await waiting;
  await t.host.close(); await running;
  const record = readGovernanceRecordStatus(process.cwd(), t.record.delegation_id, t.host.runtimeRoot);
  assert.equal(record.control_state, 'PAUSED'); assert.equal(record.effects.length, 0); assert.equal(fixture.sent.length, 1);
});
test('P2-07 acceptance rereads snapshot and artifacts', async () => {
  const t = await createV3Host('accept-tamper');
  try { await t.decide('approve'); await t.host.start(); const record = t.host.currentV3(); assert.ok(record.candidate);
    writeFileSync(record.seed.inputs.input_path as string, 'x,y\n0,0\n1,1\n2,2\n'); await assert.rejects(t.decide('accept'), /snapshot|input|calibration/i); assert.equal(t.host.currentV3().acceptance, 'OWNER_ACCEPTANCE_PENDING'); }
  finally { await t.host.close(); }
});
test('P2-12/15 successful stored proposal recovers before source admission without a second proposal send', async () => {
  let injected = false;
  const t = await createV3Host('response-source-interruption', { testHost: { synthetic: true,
    afterModelRecorded: call => { if (!injected && call.turn_kind === 'proposal') { injected = true; throw new Error('TEST_INTERRUPTION_AFTER_RESPONSE'); } } } });
  try {
    await t.decide('approve'); await assert.rejects(t.host.start(), /TEST_INTERRUPTION_AFTER_RESPONSE/);
    assert.equal(t.host.currentV3().model_calls[0]!.status, 'SUCCEEDED'); assert.equal(t.host.currentV3().sources.length, 0); assert.equal(t.host.currentV3().effects.length, 0);
    await t.host.start(); assert.equal(t.sent.length, 2); assert.equal(t.host.currentV3().effects.length, 1); assert.ok(t.host.currentV3().candidate);
  } finally { await t.host.close(); }
});
