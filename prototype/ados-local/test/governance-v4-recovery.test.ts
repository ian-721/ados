import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { GovernanceCoordinator } from '../src/coordinator/governance.js';
import { GovernedTaskApplication } from '../src/application/governed-task.js';
import { authenticateSyntheticController } from '../src/application/owner-context.js';
import type { GovernanceRecordV4 } from '../src/governance/v4-types.js';
import { nativeIdentity, proposalArgs, until } from './governance-v4-support.js';
import { testRuntime } from './governance-support.js';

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
