import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { GovernanceCoordinator, safeGovernanceName } from '../src/coordinator/governance.js';
import { sha256Text } from '../src/canonical/index.js';
import { GovernedTaskApplication } from '../src/application/governed-task.js';
import { authenticateSyntheticController } from '../src/application/owner-context.js';
import type { GovernanceRecordV4 } from '../src/governance/v4-types.js';
import { createV4Host, nativeIdentity, proposalArgs, until } from './governance-v4-support.js';
import { testRuntime } from './governance-support.js';

test('v4 opening an unfinished verification may save the first check without a second execution', { timeout: 30000 }, async () => {
  let output: string | undefined;
  const t = await createV4Host('unfinished-verification', { testHost: { synthetic: true, afterWorkerClosed(request) {
    output = request.output_dir;
    throw new Error('INJECTED_INTERRUPTION_BEFORE_FIRST_CHECK');
  } } });
  try {
    await t.decide('approve'); await t.submit();
    await until(() => output !== undefined, 'worker receipt before first verification');
  } finally { await t.host.close(); }
  const id = t.record.delegation_id, file = join(output!, 'verification.json');
  const before = t.application.read(id) as GovernanceRecordV4;
  const missing = !existsSync(file);
  const host = new GovernanceCoordinator({ runtimeRoot: t.host.runtimeRoot, testHost: { synthetic: true } });
  try {
    await host.openRecord(id);
    const after = host.currentV4(), effect = after.effects[0]!;
    const digest = existsSync(file) ? sha256Text(readFileSync(file)) : null;
    const out = resolve('.ados-local/phase3-evidence/readback'); mkdirSync(out, { recursive: true });
    const view = (r: GovernanceRecordV4) => ({ last_event_seq: r.last_event_seq, consumed: r.consumed, acceptance: r.acceptance,
      candidate: r.candidate?.digest ?? null, effects: r.effects.map(e => ({ id: e.effect_id, attempt: e.attempt,
        status: e.status, verification: e.verification_status, starts: e.observations.filter(o => o.status === 'RUNNING' && o.evidence.worker_started === true).length })) });
    writeFileSync(join(out, `recovery-${safeGovernanceName(id)}.json`), JSON.stringify({
      control: 'SYNTHETIC_CONTROL', id, before: view(before), missing, after: view(after), digest,
      recovered_without_dispatch: effect.evidence.recovered_without_dispatch,
    }, null, 2), { flag: 'wx' });
    assert.equal(before.candidate, null); assert.equal(before.effects[0]!.verification_status, 'NOT_CHECKED');
    assert.equal(missing, true); assert.ok(digest);
    assert.equal(effect.evidence.recovered_without_dispatch, true);
    assert.equal(effect.verification_status, 'PASS');
    assert.ok(after.candidate);
    assert.equal(effect.artifacts.find(a => a.path.endsWith('/verification.json'))?.digest, digest);
    assert.equal(after.effects.length, 1); assert.equal(effect.effect_id, before.effects[0]!.effect_id);
    assert.equal(effect.attempt, 1); assert.equal(after.consumed, 1);
    assert.equal(effect.observations.filter(o => o.status === 'RUNNING' && o.evidence.worker_started === true).length, 1);
  } finally { await host.close(); }
});

for (const boundary of ['source', 'intent', 'dispatch'] as const) test(`P3-06/07 process crash at ${boundary} preserves original source and explicit recovery boundary`, { timeout: 30000 }, async () => {
  const runtimeRoot = testRuntime(`v4-process-${boundary}`);
  const child = spawnSync(process.execPath, [resolve('dist/test/governance-v4-crash-host.js'), boundary, runtimeRoot],
    { cwd: process.cwd(), encoding: 'utf8', timeout: 15000, windowsHide: true });
  assert.equal(child.status, 93, child.stdout + child.stderr);
  const before = JSON.parse(readFileSync(join(runtimeRoot, 'crash-boundary.json'), 'utf8')) as GovernanceRecordV4;
  assert.equal(before.sources.length, 1); assert.equal(before.effects.some(effect => effect.backend_identity !== null), false);
  const host = new GovernanceCoordinator({ runtimeRoot, testHost: { synthetic: true, now: () => new Date(Date.now() + 60000).toISOString() } });
  try {
    await host.openRecord(before.delegation_id); const application = new GovernedTaskApplication(host), port = application.agentPort(before.delegation_id);
    assert.deepEqual(host.currentV4().sources, before.sources); assert.equal(host.currentV4().lease.fencing_token, before.lease.fencing_token + 1);
    await host.start(); assert.equal(host.currentV4().effects.some(effect => effect.backend_identity !== null), false);
    const response = await port.submitProposal(nativeIdentity({ activation_id: 'new-after-crash' }), proposalArgs(host), new AbortController().signal);
    if (boundary === 'dispatch') {
      assert.equal(host.currentV4().effects[0]!.status, 'UNKNOWN'); assert.equal(response.status, 'unknown');
      await assert.rejects(application.applyOwnerDecision(authenticateSyntheticController({ synthetic: true }), application.preview(before.delegation_id, 'continue')));
      assert.equal(host.currentV4().effects[0]!.backend_identity, null); assert.equal(host.currentV4().candidate, null);
    } else {
      assert.equal(response.status, 'recovery_required');
      await application.applyOwnerDecision(authenticateSyntheticController({ synthetic: true }), application.preview(before.delegation_id, 'continue'));
      await until(() => Boolean(host.currentV4().candidate), 'candidate after real process crash');
      const after = host.currentV4(); assert.deepEqual(after.sources[0], before.sources[0]); assert.equal(after.effects.length, 1); assert.equal(after.consumed, 1);
      assert.equal(after.effects[0]!.observations.filter(value => value.evidence.worker_started === true).length, 1);
      assert.equal(after.effects[0]!.verification_status, 'PASS'); assert.equal(after.candidate!.result.source_record_id, before.sources[0]!.source_record_id);
    }
  } finally { await host.close(); }
});
