import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync, writeFileSync, mkdirSync, cpSync, readdirSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { GovernanceCoordinator, readGovernanceStatus, terminalSafe, safeGovernanceName } from '../src/coordinator/governance.js';
import { SIGNAL_PROFILE, SOFTWARE_PROFILE, SOFTWARE_BEFORE } from '../src/profiles/governance-profiles.js';
import { EventStore } from '../src/storage/event-store.js';
import { governanceCardDigest } from '../src/governance/storage-types.js';
import { syntheticReceipt, syntheticControl, testRuntime, testCoordinator } from './governance-support.js';

const started = (c: GovernanceCoordinator): number => new Set(c.current().effects.flatMap(e => e.observations).filter(o => o.evidence.worker_started === true).map(o => o.backend_identity)).size;

test('G01 no approval creates neither worker nor business directory or software Git fixture', async () => {
  for (const profile of [SIGNAL_PROFILE, SOFTWARE_PROFILE]) {
    const c = testCoordinator('unapproved');
    try {
      c.create(profile, 'G01-no-approval'); await c.start(); c.report();
      assert.equal(c.current().grant, null); assert.deepEqual(c.current().effects, []);
      assert.equal(existsSync(join(c.runtimeRoot, 'runs')), false);
    } finally { await c.close(); }
  }
});

test('G03 existing output ancestor symlink is rejected before creating any business directory', async () => {
  const root = testRuntime('output-symlink');
  const outside = join(root, 'outside-runtime');
  mkdirSync(outside);
  const c = testCoordinator('output-symlink', {}, join(root, 'state'));
  try {
    c.create(SIGNAL_PROFILE, 'G03-output-ancestor-symlink');
    symlinkSync(outside, join(c.runtimeRoot, 'runs'), process.platform === 'win32' ? 'junction' : 'dir');
    await syntheticControl(c, 'APPROVE'); await c.start();
    assert.deepEqual(readdirSync(outside), []);
    assert.equal(started(c), 0);
    assert.equal(c.current().effects.length, 1);
    assert.equal(c.current().effects[0]?.status, 'FAILED');
    assert.match(c.current().effects[0]?.reason ?? '', /SCOPE_MISMATCH:symlink path/);
    assert.equal(c.current().candidate, null);
  } finally { await c.close(); }
});

test('G02 real two-profile completion uses one approval and keeps Owner acceptance pending', async () => {
  for (const profile of [SIGNAL_PROFILE, SOFTWARE_PROFILE]) {
    const c = testCoordinator('normal');
    try {
      c.create(profile, 'G02-normal'); await syntheticControl(c, 'APPROVE'); await c.start();
      const record = c.current(); assert.ok(record.candidate); assert.equal(record.acceptance, 'OWNER_ACCEPTANCE_PENDING');
      assert.equal(record.receipts.filter(r => r.action === 'APPROVE').length, 1);
      assert.equal(started(c), profile === SIGNAL_PROFILE ? 2 : 1);
      assert.ok(record.effects.every(e => e.status === 'SUCCEEDED' && e.verification_status === 'PASS'));
      const html = readFileSync(c.report(), 'utf8'); assert.match(html, /SYNTHETIC_CONTROL/);
      await c.start(); assert.equal(started(c), profile === SIGNAL_PROFILE ? 2 : 1);
    } finally { await c.close(); }
  }
});

test('writer replacement and cancellation during setup prevent the old host from launching a worker', async () => {
  let now=Date.now(), output='';
  const c=testCoordinator('setup-takeover',{now:()=>new Date(now).toISOString(),afterSetup:(request,host)=>{
    output=request.output_dir; now+=31000;
    const other=new EventStore(join(host.runtimeRoot,'state.sqlite'),{storeKind:'governance-v1',now:()=>new Date(now).toISOString()});
    try {
      const id=host.current().delegation_id; const lease=other.acquireGovernanceLease(id,'synthetic-replacement');
      const record=other.getGovernance(id);
      other.controlGovernance(id,lease,{receipt_id:'synthetic-setup-cancel',delegation_id:id,action:'CANCEL',actor_id:record.seed.owner_actor_id,
        controller_id:'synthetic-test-controller/v0.1',authn_method:'synthetic',candidate_digest:governanceCardDigest(record),expected_revision:record.revision,
        issued_at:new Date(now).toISOString(),reason:'SYNTHETIC_CONTROL replacement during setup'});
    } finally {other.close();}
  }});
  try {
    c.create(SOFTWARE_PROFILE,'setup-takeover');await syntheticControl(c,'APPROVE',undefined,new Date(now).toISOString());
    await assert.rejects(c.start(),/LEASE_FENCED/);
    assert.equal(started(c),0);assert.equal(existsSync(join(output,'receipt.json')),false);
    assert.equal(readFileSync(join(output,'fixture/src/add.mjs'),'utf8'),SOFTWARE_BEFORE);
    assert.equal(c.current().control_state,'CANCELLED');assert.equal(c.current().candidate,null);
    const lease=c.current().lease;await c.close();
    const record=readGovernanceStatus(c.packageRoot,lease.delegation_id,c.runtimeRoot);
    assert.deepEqual(record.lease,lease); // old host may close its DB, never release the replacement lease
  } finally {await c.close();}
});

test('a failed RUNNING observation closes the owned child and does not strand an unhandled completion', async t => {
  const observe=EventStore.prototype.observeGovernance;let injected=false;
  t.mock.method(EventStore.prototype,'observeGovernance',function(this:EventStore,...args:Parameters<EventStore['observeGovernance']>){
    if(!injected&&args[3].status==='RUNNING'){injected=true;throw new Error('INJECTED_RUNNING_OBSERVATION_FAILURE');}
    return observe.apply(this,args);
  });
  const c=testCoordinator('running-observation',{checkpoint:()=>true});
  try {
    c.create(SIGNAL_PROFILE,'running-observation');await syntheticControl(c,'APPROVE');
    await assert.rejects(c.start(),/INJECTED_RUNNING_OBSERVATION_FAILURE/);
    assert.equal(injected,true);assert.equal(c.current().effects[0]?.evidence.close_confirmed,true);
    assert.equal(c.current().candidate,null);assert.equal(c.current().effects.length,1);
  } finally {await c.close();}
});

test('lease expiry during setup records known zero spawn and leaves the store usable for another delegation', async () => {
  let now=Date.now();const runtime=testRuntime('setup-expiry');
  const c=testCoordinator('setup-expiry',{now:()=>new Date(now).toISOString(),afterSetup:()=>{now+=31000;}},runtime);
  try {
    c.create(SOFTWARE_PROFILE,'setup-expiry');await syntheticControl(c,'APPROVE',undefined,new Date(now).toISOString());
    await assert.rejects(c.start(),/LEASE_FENCED/);
    const effect=c.current().effects[0]!;
    assert.equal(effect.status,'FAILED');assert.equal(effect.evidence.worker_not_started,true);
    assert.equal(effect.backend_identity,null);assert.equal(started(c),0);assert.equal(c.current().consumed,1);
  } finally {await c.close();}
  const next=testCoordinator('after-setup-expiry',{now:()=>new Date(now).toISOString()},runtime);
  try {
    next.create(SIGNAL_PROFILE,'after-setup-expiry');await syntheticControl(next,'APPROVE',undefined,new Date(now).toISOString());await next.start();
    assert.equal(started(next),2);assert.ok(next.current().candidate);
  } finally {await next.close();}
});

test('G06 restrict before admission and after A preserves A without starting removed B', async () => {
  for (const afterA of [false, true]) {
    const c = testCoordinator('restrict', afterA ? { afterObservation: async (effect, host) => {
      if (effect.action.resource === 'A') await syntheticControl(host, 'RESTRICT', { allowed_actions: host.current().current_scope.filter(s => s.resource === 'A'), max_effects: 1 });
    } } : {});
    try {
      c.create(SIGNAL_PROFILE, afterA ? 'G06-remove-B-after-A' : 'G06-remove-B-before-admission');
      if (!afterA) await syntheticControl(c, 'RESTRICT', { allowed_actions: c.current().current_scope.filter(s => s.resource === 'A'), max_effects: 1 });
      await syntheticControl(c, 'APPROVE'); await c.start();
      assert.ok(c.current().candidate); assert.equal(started(c), 1); assert.equal(c.current().effects[0]?.action.resource, 'A');
      assert.equal(c.current().requirements_revision, 2);
    } finally { await c.close(); }
  }
});

test('G06 completed B becomes historical after restriction; A remains applicable', async () => {
  const c = testCoordinator('completed-restrict');
  try {
    c.create(SIGNAL_PROFILE, 'G06-remove-completed-B'); await syntheticControl(c, 'APPROVE'); await c.start();
    const a = c.current().effects.find(e => e.action.resource === 'A')!;
    await syntheticControl(c, 'RESTRICT', { allowed_actions: c.current().current_scope.filter(s => s.resource === 'A'), max_effects: 1 });
    assert.equal(c.current().effects.length, 2); assert.equal(c.current().consumed, 2);
    assert.deepEqual(c.current().candidate?.effect_ids, [a.effect_id]); assert.equal(started(c), 2);
    const html = readFileSync(c.report(), 'utf8'); assert.match(html, /历史|不纳入|excluded/i);
  } finally { await c.close(); }
});

test('G06 pause allows current worker to finish, then resume completes within original grant', async () => {
  let onCheckpoint!: () => void;
  const checkpoint = new Promise<void>(resolve => { onCheckpoint = resolve; });
  let release!: () => void;
  const c = testCoordinator('pause', { checkpoint: request => request.resource === 'A', onCheckpoint: (_request, resume) => { release = resume; onCheckpoint(); } });
  try {
    c.create(SIGNAL_PROFILE, 'G06-pause-resume'); await syntheticControl(c, 'APPROVE');
    const grant = c.current().grant!; const running = c.start(); await checkpoint;
    await syntheticControl(c, 'PAUSE'); assert.equal(c.current().effects[0]?.status, 'RUNNING');
    release(); await running; assert.equal(started(c), 1); assert.equal(c.current().control_state, 'PAUSED');
    await syntheticControl(c, 'RESUME'); await c.start(); assert.equal(started(c), 2); assert.ok(c.current().candidate);
    assert.equal(c.current().grant?.grant_id, grant.grant_id); assert.equal(c.current().grant?.expires_at_ms, grant.expires_at_ms);
  } finally { await c.close(); }
});

test('G05/G09 actual running child cancellation confirms exit; cancel before approval has zero effects', async () => {
  let reached!: () => void;
  const checkpoint = new Promise<void>(resolve => { reached = resolve; });
  const c = testCoordinator('cancel', { checkpoint: () => true, onCheckpoint: () => reached() });
  try {
    c.create(SIGNAL_PROFILE, 'G09-running-cancel'); await syntheticControl(c, 'APPROVE');
    const running = c.start(); await checkpoint; await syntheticControl(c, 'CANCEL'); await running;
    const record = c.current(); assert.equal(record.control_state, 'CANCELLED'); assert.equal(started(c), 1);
    assert.equal(record.effects[0]?.cancel_status, 'CONFIRMED'); assert.equal(record.effects[0]?.evidence.close_confirmed, true);
    assert.equal(record.effects[0]?.evidence.output_stable_after_close, true); assert.equal(record.candidate, null);
    await assert.rejects(syntheticControl(c, 'RESUME'), /AUTHORITY_CLOSED/);
  } finally { await c.close(); }
  const before = testCoordinator('cancel-before');
  try { before.create(SOFTWARE_PROFILE, 'G05-cancel-before'); await syntheticControl(before, 'CANCEL'); await before.start(); assert.equal(started(before), 0); assert.equal(existsSync(join(before.runtimeRoot, 'runs')), false); }
  finally { await before.close(); }
});

test('G09 RESTRICT cancels running B and builds candidate only from verified A', async () => {
  let reached!: () => void;
  const checkpoint = new Promise<void>(resolve => { reached = resolve; });
  const c = testCoordinator('restrict-running', { checkpoint: request => request.resource === 'B', onCheckpoint: () => reached() });
  try {
    c.create(SIGNAL_PROFILE, 'G09-restrict-running-B'); await syntheticControl(c, 'APPROVE'); const running = c.start(); await checkpoint;
    await syntheticControl(c, 'RESTRICT', { allowed_actions: c.current().current_scope.filter(s => s.resource === 'A'), max_effects: 1 }); await running;
    const b = c.current().effects.find(e => e.action.resource === 'B')!;
    assert.equal(b.cancel_status, 'CONFIRMED'); assert.equal(b.evidence.close_confirmed, true);
    assert.equal(c.current().candidate?.effect_ids.length, 1); assert.equal(c.current().consumed, 2);
  } finally { await c.close(); }
});

test('G10 real host interruption after atomic artifact recovers same effect without a worker restart', async () => {
  const runtime = testRuntime('crash');
  const child = spawnSync(process.execPath, [resolve('dist/test/governance-crash-host.js'), runtime, 'complete'], { encoding: 'utf8', shell: false, timeout: 20000, windowsHide: true });
  assert.equal(child.status, 86, child.stderr);
  const binding = JSON.parse(readFileSync(join(runtime, 'test-binding.json'), 'utf8')) as { id: string; at: number };
  const c = testCoordinator('recover', { now: () => new Date(binding.at + 31_000).toISOString() }, runtime);
  try {
    await c.open(binding.id); assert.ok(c.current().candidate); assert.equal(started(c), 1);
    assert.equal(c.current().effects[0]?.evidence.recovered_without_dispatch, true);
    assert.equal(c.current().effects[0]?.attempt, 1); await c.start(); assert.equal(started(c), 1);
  } finally { await c.close(); }
});

test('G11 unknown incomplete prior effect is retained and blocks new business, without PID-based kill', async () => {
  const runtime = testRuntime('unknown');
  const child = spawnSync(process.execPath, [resolve('dist/test/governance-crash-host.js'), runtime, 'unknown'], { encoding: 'utf8', shell: false, timeout: 20000, windowsHide: true });
  assert.equal(child.status, 86, child.stderr);
  const binding = JSON.parse(readFileSync(join(runtime, 'test-binding.json'), 'utf8')) as { id: string; at: number };
  const c = testCoordinator('unknown-open', { now: () => new Date(binding.at + 31_000).toISOString() }, runtime);
  try {
    await c.open(binding.id); assert.equal(c.current().has_unknown, true); assert.equal(c.current().effects[0]?.status, 'UNKNOWN');
    await c.start(); assert.equal(started(c), 1); assert.equal(c.current().candidate, null);
  } finally { await c.close(); }
});

test('G12/G14 corrupted artifact invalidates candidate and stale acceptance cannot accept', async () => {
  const c = testCoordinator('tamper');
  try {
    c.create(SIGNAL_PROFILE, 'G12-corrupted-output'); await syntheticControl(c, 'APPROVE'); await c.start();
    const accept = syntheticReceipt(c, 'ACCEPT'); const path = c.current().candidate!.artifacts.find(a => a.path.endsWith('result.json'))!.path;
    writeFileSync(join(c.runtimeRoot, path), '{"fake":"PASS"}\n');
    await assert.rejects(c.control(accept), /STALE_DECISION|VERIFICATION_FAILED|GOVERNANCE_EVENT_INVALID/);
    assert.equal(c.current().candidate, null); assert.equal(c.current().acceptance, 'OWNER_ACCEPTANCE_PENDING');
    assert.ok(c.current().effects.some(e => e.verification_status === 'FAIL')); assert.equal(started(c), 2);
  } finally { await c.close(); }
});

test('G14 reject binds current candidate, is not execution failure and cannot trigger re-run; synthetic accept is labelled', async () => {
  for (const decision of ['REJECT', 'ACCEPT'] as const) {
    const c = testCoordinator('decision');
    try {
      c.create(SIGNAL_PROFILE, `G14-synthetic-${decision.toLowerCase()}`); await syntheticControl(c, 'APPROVE'); await c.start();
      const receipt = syntheticReceipt(c, decision); await c.control(receipt); await c.start();
      assert.equal(c.current().acceptance, decision === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED');
      assert.ok(c.current().effects.every(e => e.status === 'SUCCEEDED')); assert.equal(started(c), 2);
      assert.equal(c.current().seed.synthetic, true);
    } finally { await c.close(); }
  }
});

test('G16 nonTTY approval denied and worker text cannot inject a terminal control', async () => {
  const value = terminalSafe('\u001b[2J\rAPPROVE\u0007\u202e');
  assert.doesNotMatch(value, /[\x00-\x1f\x7f-\x9f\u202e]/); assert.match(value, /\\u001b/);
  const child = spawnSync(process.execPath, [resolve('dist/src/cli/index.js'), 'governance'], { encoding: 'utf8', shell: false, timeout: 5000 });
  assert.equal(child.status, 1); assert.match(child.stderr, /OWNER_CHANNEL_REQUIRED/);
});

test('G06 orderly close pauses durably, releases synthetic barrier and never starts B', async () => {
  let reached!: () => void;
  const checkpoint = new Promise<void>(resolve => { reached = resolve; });
  const c = testCoordinator('orderly-exit', { checkpoint: () => true, onCheckpoint: () => reached() });
  const record = c.create(SIGNAL_PROFILE, 'G06-orderly-exit'); await syntheticControl(c, 'APPROVE');
  const running = c.start(); await checkpoint; await c.close(); await running;
  const state = readGovernanceStatus(c.packageRoot, record.delegation_id, c.runtimeRoot);
  assert.equal(state.control_state, 'PAUSED'); assert.equal(state.effects.length, 1); assert.equal(state.effects[0]?.status, 'SUCCEEDED');
  assert.equal(state.lease.live, false); assert.equal(state.acceptance, 'OWNER_ACCEPTANCE_PENDING');
});
test('G03 actual input replacement is denied before admission and spends no quota', async () => {
  const runtime = testRuntime('input-version');
  const pkg = join(runtime, 'package');
  mkdirSync(join(pkg, 'test/fixtures/governance/signal'), { recursive: true });
  cpSync(resolve('migrations'), join(pkg, 'migrations'), { recursive: true });
  cpSync(resolve('package-lock.json'), join(pkg, 'package-lock.json'));
  const input = join(pkg, 'test/fixtures/governance/signal/measurements.csv');
  cpSync(resolve('test/fixtures/governance/signal/measurements.csv'), input);
  const c = new GovernanceCoordinator({ packageRoot: pkg, runtimeRoot: join(runtime, 'state'), testHost: { synthetic: true } });
  try {
    c.create(SIGNAL_PROFILE, 'G03-input-replaced'); await syntheticControl(c, 'APPROVE');
    writeFileSync(input, readFileSync(input, 'utf8').replace('A,0,1', 'A,0,9'));
    await assert.rejects(c.start(), /SCOPE_MISMATCH/);
    assert.equal(c.current().effects.length, 0); assert.equal(c.current().consumed, 0); assert.equal(existsSync(join(c.runtimeRoot, 'runs')), false);
  } finally { await c.close(); }
});

test('G13 late successful result after CANCEL records history but never becomes accepted', async () => {
  let reached!: () => void, release!: () => void;
  const checkpoint = new Promise<void>(resolve => { reached = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  const c = testCoordinator('late-cancel', { afterWorkerClosed: async () => { reached(); await held; } });
  try {
    c.create(SIGNAL_PROFILE, 'G13-late-completion-after-cancel'); await syntheticControl(c, 'APPROVE');
    const running = c.start(); await checkpoint;
    const cancellation = syntheticControl(c, 'CANCEL'); release(); await cancellation; await running;
    assert.equal(c.current().control_state, 'CANCELLED'); assert.equal(c.current().effects.length, 1);
    assert.equal(c.current().effects[0]?.status, 'SUCCEEDED'); assert.equal(c.current().effects[0]?.cancel_status, 'CONFIRMED');
    assert.equal(c.current().candidate, null); assert.equal(c.current().acceptance, 'OWNER_ACCEPTANCE_PENDING');
    await c.start(); assert.equal(started(c), 1);
  } finally { release(); await c.close(); }
});
test('G09 cancellation timeout remains UNKNOWN until real owned child close resolves it', async () => {
  let reached!: () => void, release!: () => void;
  const checkpoint = new Promise<void>(resolve => { reached = resolve; });
  const c = testCoordinator('cancel-timeout', { checkpoint: () => true, onCheckpoint: (_request, next) => { release = next; reached(); },
    requestTermination: () => false, cancelWaitMs: 30 });
  try {
    c.create(SIGNAL_PROFILE, 'G09-INJECTED-kill-failure'); await syntheticControl(c, 'APPROVE');
    const running = c.start(); await checkpoint; await syntheticControl(c, 'CANCEL');
    assert.equal(c.current().effects[0]?.status, 'UNKNOWN'); assert.equal(c.current().effects[0]?.cancel_status, 'UNKNOWN');
    assert.equal(c.current().candidate, null); assert.equal(started(c), 1);
    release(); await running;
    assert.equal(c.current().effects[0]?.cancel_status, 'CONFIRMED'); assert.equal(c.current().effects[0]?.evidence.close_confirmed, true);
    assert.equal(c.current().control_state, 'CANCELLED'); assert.equal(started(c), 1); assert.equal(c.current().candidate, null);
  } finally { release?.(); await c.close(); }
});

function isolatedPackage(runtime: string): string {
  const pkg = join(runtime, 'package');
  mkdirSync(join(pkg, 'test/fixtures/governance/signal'), { recursive: true });
  cpSync(resolve('migrations'), join(pkg, 'migrations'), { recursive: true });
  cpSync(resolve('package-lock.json'), join(pkg, 'package-lock.json'));
  cpSync(resolve('test/fixtures/governance/signal/measurements.csv'), join(pkg, 'test/fixtures/governance/signal/measurements.csv'));
  return pkg;
}

test('G16 real-mode preparation uses host clock and still denies nonTTY real approval', async () => {
  const pkg = isolatedPackage(testRuntime('real-preparation'));
  const c = new GovernanceCoordinator({ packageRoot: pkg });
  try {
    c.create(SIGNAL_PROFILE); assert.equal(c.current().seed.synthetic, false); assert.equal(c.current().effects.length, 0);
    const fake = { ...syntheticReceipt(c, 'APPROVE'), controller_id: 'local-owner-console/v0.1' as const, authn_method: 'os_user_presence' as const };
    await assert.rejects(c.control(fake), /OWNER_CHANNEL_REQUIRED/);
    assert.equal(c.current().grant, null);
  } finally { await c.close(); }
});

test('G03 implementation pin changes block open and acceptance without rewriting prior facts', async () => {
  const runtime = testRuntime('pin-change'), pkg = isolatedPackage(runtime), state = join(runtime, 'state');
  const c = new GovernanceCoordinator({ packageRoot: pkg, runtimeRoot: state, testHost: { synthetic: true } });
  let id: string;
  try {
    id = c.create(SIGNAL_PROFILE, 'G03-pin-change').delegation_id; await syntheticControl(c, 'APPROVE'); await c.start();
    const candidate = c.current().candidate!.digest, accept = syntheticReceipt(c, 'ACCEPT');
    writeFileSync(join(pkg, 'package-lock.json'), `${readFileSync(join(pkg, 'package-lock.json'), 'utf8')}\n`);
    await assert.rejects(c.control(accept), /SCOPE_MISMATCH:pinned implementation/);
    assert.equal(c.current().candidate?.digest, candidate); assert.equal(c.current().acceptance, 'OWNER_ACCEPTANCE_PENDING');
  } finally { await c.close(); }
  const reopened = new GovernanceCoordinator({ packageRoot: pkg, runtimeRoot: state, testHost: { synthetic: true } });
  try { await assert.rejects(reopened.open(id!), /SCOPE_MISMATCH:pinned implementation/); }
  finally { await reopened.close(); }
});
