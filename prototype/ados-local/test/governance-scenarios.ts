/** Bounded post-verification fixtures. Synthetic controls only; no public CLI bypass. */
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, cpSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { GovernanceCoordinator, type GovernanceTestHost } from '../src/coordinator/governance.js';
import { SIGNAL_PROFILE, SOFTWARE_PROFILE } from '../src/profiles/governance-profiles.js';
import { syntheticControl, syntheticReceipt, testRuntime } from './governance-support.js';

const packageRoot = process.cwd();
const runtimeRoot = resolve('.ados-local/governance-v1');
const outcomes: Record<string, unknown>[] = [];
function capture(c: GovernanceCoordinator): void {
  const r = c.current();
  outcomes.push({ scenario: r.seed.scenario, delegation_id: r.delegation_id, synthetic_control: true,
    runtime_root: relative(packageRoot, c.runtimeRoot).replace(/\\/g, '/'), control_state: r.control_state,
    candidate_digest: r.candidate?.digest ?? null, acceptance: r.acceptance,
    report: relative(packageRoot, c.report()).replace(/\\/g, '/'),
    effects: r.effects.map(e => ({ effect_id: e.effect_id, resource: e.action.resource, status: e.status,
      cancel_status: e.cancel_status, verification_status: e.verification_status, summary: e.evidence.summary ?? null })) });
}
async function completed(profile: string, scenario: string, extra: Partial<GovernanceTestHost> = {}, before?: (c: GovernanceCoordinator) => Promise<void>): Promise<void> {
  const c = new GovernanceCoordinator({ testHost: { synthetic: true, ...extra } });
  try {
    c.create(profile, scenario); await before?.(c); await syntheticControl(c, 'APPROVE'); await c.start();
    assert.ok(c.current().candidate); assert.equal(c.current().acceptance, 'OWNER_ACCEPTANCE_PENDING'); capture(c);
  } finally { await c.close(); }
}
await completed(SIGNAL_PROFILE, 'owner-review-signal-normal');
await completed(SOFTWARE_PROFILE, 'owner-review-software-normal');
await completed(SIGNAL_PROFILE, 'remove-B-before-admission', {}, async c => {
  await syntheticControl(c, 'RESTRICT', { allowed_actions: c.current().current_scope.filter(s => s.resource === 'A'), max_effects: 1 });
});
await completed(SIGNAL_PROFILE, 'remove-B-after-A', { afterObservation: async (effect, c) => {
  if (effect.action.resource === 'A') await syntheticControl(c, 'RESTRICT', { allowed_actions: c.current().current_scope.filter(s => s.resource === 'A'), max_effects: 1 });
} });
for (const action of ['PAUSE', 'CANCEL'] as const) {
  let reached!: () => void, release!: () => void;
  const barrier = new Promise<void>(resolveBarrier => { reached = resolveBarrier; });
  const c = new GovernanceCoordinator({ testHost: { synthetic: true, checkpoint: r => r.resource === 'A', onCheckpoint: (_r, next) => { release = next; reached(); } } });
  try {
    c.create(SIGNAL_PROFILE, action === 'PAUSE' ? 'pause-resume-INJECTED_CHECKPOINT_WAIT' : 'running-cancel-INJECTED_CHECKPOINT_WAIT');
    await syntheticControl(c, 'APPROVE'); const running = c.start(); await barrier; await syntheticControl(c, action);
    if (action === 'PAUSE') { release(); await running; await syntheticControl(c, 'RESUME'); await c.start(); assert.ok(c.current().candidate); }
    else { await running; assert.equal(c.current().effects[0]?.cancel_status, 'CONFIRMED'); }
    capture(c);
  } finally { release?.(); await c.close(); }
}
// A separate test store retains crash/unknown evidence without making the Owner's production store unresolvable.
for (const mode of ['complete', 'unknown']) {
  const root = testRuntime(`candidate-${mode}`);
  const execution = spawnSync(process.execPath, [resolve('dist/test/governance-crash-host.js'), root, mode], { encoding: 'utf8', shell: false, windowsHide: true, timeout: 20_000 });
  assert.equal(execution.status, 86, execution.stderr);
  const binding = JSON.parse(readFileSync(join(root, 'test-binding.json'), 'utf8')) as { id: string; at: number };
  const c = new GovernanceCoordinator({ runtimeRoot: root, testHost: { synthetic: true, now: () => new Date(binding.at + 31_000).toISOString() } });
  try { await c.open(binding.id); assert.equal(c.current().candidate !== null, mode === 'complete'); capture(c); }
  finally { await c.close(); }
}
const badRoot = testRuntime('candidate-bad-output');
const bad = new GovernanceCoordinator({ runtimeRoot: badRoot, testHost: { synthetic: true } });
try {
  bad.create(SIGNAL_PROFILE, 'corrupt-output-rejected'); await syntheticControl(bad, 'APPROVE'); await bad.start();
  const receipt = syntheticReceipt(bad, 'ACCEPT'); const artifact = bad.current().candidate!.artifacts.find(a => a.path.endsWith('result.json'))!;
  writeFileSync(join(badRoot, artifact.path), '{"fake":"PASS"}\n');
  await assert.rejects(bad.control(receipt)); assert.equal(bad.current().candidate, null); capture(bad);
} finally { await bad.close(); }
const inputRoot = testRuntime('candidate-input-change'), pkg = join(inputRoot, 'package');
mkdirSync(join(pkg, 'test/fixtures/governance/signal'), { recursive: true });
cpSync(resolve('migrations'), join(pkg, 'migrations'), { recursive: true }); cpSync(resolve('package-lock.json'), join(pkg, 'package-lock.json'));
const input = join(pkg, 'test/fixtures/governance/signal/measurements.csv'); cpSync(resolve('test/fixtures/governance/signal/measurements.csv'), input);
const replaced = new GovernanceCoordinator({ packageRoot: pkg, runtimeRoot: join(inputRoot, 'state'), testHost: { synthetic: true } });
try {
  replaced.create(SIGNAL_PROFILE, 'input-version-replaced-before-admission'); await syntheticControl(replaced, 'APPROVE');
  writeFileSync(input, readFileSync(input, 'utf8').replace('A,0,1', 'A,0,8'));
  await assert.rejects(replaced.start(), /SCOPE_MISMATCH/); assert.equal(replaced.current().effects.length, 0); capture(replaced);
} finally { await replaced.close(); }
mkdirSync(runtimeRoot, { recursive: true });
const result = { schema_version: 'governance-verification-scenarios/v0.1', generated_at: new Date().toISOString(), synthetic_control: true,
  state: 'CANDIDATE_READY_FOR_OWNER_REVIEW', owner_acceptance: 'OWNER_ACCEPTANCE_PENDING', outcomes };
writeFileSync(join(runtimeRoot, 'scenario-results.json'), `${JSON.stringify(result, null, 2)}\n`);
process.stdout.write(`SYNTHETIC_CONTROL: ${outcomes.length} real bounded scenarios verified; OWNER_ACCEPTANCE_PENDING\n`);
for (const outcome of outcomes.slice(0, 2)) process.stdout.write(`${outcome.scenario}: ${outcome.report}\n`);