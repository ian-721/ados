import assert from 'node:assert/strict';
import test from 'node:test';
import { PassThrough, Writable } from 'node:stream';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { governanceConsoleSession } from '../src/governance/console.js';
import { GovernanceCoordinator } from '../src/coordinator/governance.js';
import { buildGovernanceV2View } from '../src/governance/v2-view.js';
import type { GovernanceRecordV2 } from '../src/governance/v2-types.js';
import { SIGNAL_PROFILE } from '../src/profiles/governance-profiles.js';
import { testCoordinator, testRuntime } from './governance-support.js';
import { controlV2 } from './governance-v2-support.js';

async function until(check: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 15000;
  while (!check()) { if (Date.now() > deadline) throw new Error(`Timed out: ${label}`); await new Promise(done => setTimeout(done, 10)); }
}
const workerCount = (record: GovernanceRecordV2): number => new Set(record.effects.flatMap(effect => effect.observations)
  .filter(observation => observation.evidence.worker_started === true).map(observation => observation.backend_identity)).size;
function session(runtimeRoot: string, openId?: string) {
  const input = new PassThrough(); let text = ''; let host!: GovernanceCoordinator; let failure: unknown;
  const output = new Writable({ write(chunk, _encoding, done) { text += chunk.toString(); done(); } });
  const done = governanceConsoleSession({ input, output, runtimeRoot, ...(openId ? { openId } : {}),
    testHost: { synthetic: true, onCoordinator: current => { host = current; } } }).catch(error => { failure = error; });
  const send = async (line: string, expected = 'ADOS 当前任务> '): Promise<string> => {
    const start = text.length; input.write(line + '\n');
    await until(() => text.slice(start).includes(expected) || failure !== undefined, `input ${line}`);
    if (failure) throw failure; return text.slice(start);
  };
  const choose = async (label: string): Promise<string> => {
    const menu = await send('');
    const entry = new RegExp(`(?:^|\\n|\\|\\s+)(\\d+) ${label}`).exec(menu);
    assert.ok(entry, `Visible menu has no ${label}: ${menu}`);
    return send(entry[1]!);
  };
  return { input, done, send, choose, text: () => text, host: () => host,
    finish: async () => { input.end(); await done; if (failure) throw failure; } };
}
function saveEvidence(label: string, runtimeRoot: string, snapshots: Record<string, GovernanceRecordV2>, transcript: string) {
  const directory = resolve('.ados-local/phase1-evidence/console-review'); mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, `${label}.json`), JSON.stringify({ control: 'SYNTHETIC_CONTROL', runtimeRoot, snapshots,
    worker_counts: Object.fromEntries(Object.entries(snapshots).map(([name, record]) => [name, workerCount(record)])) }, null, 2));
  writeFileSync(join(directory, `${label}-console.txt`), transcript);
}

for (const reopen of [false, true]) {
  test(`intent recovery menu: busy clears, ${reopen ? 'paused task reopens and chooses resume' : 'OPEN task chooses continuation'} with one effect/quota/worker`, { timeout: 30000 }, async () => {
    const runtimeRoot = testRuntime(reopen ? 'console-intent-reopen' : 'console-intent-open');
    let release!: () => void, reached = false;
    const first = testCoordinator('console-busy-first', { checkpoint: () => true, onCheckpoint: (_request, resume) => { release = resume; reached = true; } }, runtimeRoot);
    let s = session(runtimeRoot), firstRun: Promise<void> | undefined;
    const snapshots: Record<string, GovernanceRecordV2> = {};
    let previousText = '';
    try {
      first.createV2(SIGNAL_PROFILE, { permissionResources: ['A'], requirementResources: ['A'], planResources: ['A'] });
      await controlV2(first, 'APPROVE'); firstRun = first.start(); await until(() => reached, 'real busy worker');
      await s.send('1', 'ADOS 新信号任务'); await s.send('1'); await s.choose('批准并开始');
      await until(() => s.text().includes('EFFECT_UNKNOWN'), 'dispatch rejected by global activity');
      snapshots.pending = s.host().currentV2();
      assert.equal(snapshots.pending.effects[0]!.status, 'INTENT_RECORDED');
      assert.equal(snapshots.pending.effects[0]!.reservation, 'RESERVED');
      assert.equal(snapshots.pending.consumed, 1); assert.equal(workerCount(snapshots.pending), 0);
      assert.ok(buildGovernanceV2View(snapshots.pending).available_actions.includes('continue'));
      assert.ok(!buildGovernanceV2View(snapshots.pending).available_actions.includes('accept'));
      // A visible recovery attempt does not bypass the global guard while the first task is busy.
      const busyErrors = (s.text().match(/EFFECT_UNKNOWN/g) ?? []).length;
      await s.choose('尝试恢复未派发动作');
      await until(() => (s.text().match(/EFFECT_UNKNOWN/g) ?? []).length > busyErrors, 'retry still busy');
      assert.deepEqual(s.host().currentV2().effects, snapshots.pending.effects);
      assert.equal(s.host().currentV2().consumed, 1); assert.equal(workerCount(s.host().currentV2()), 0);
      release(); await firstRun; assert.equal(workerCount(first.currentV2()), 1);
      if (reopen) {
        await s.choose('暂停新增业务');
        snapshots.paused = s.host().currentV2();
        assert.ok(buildGovernanceV2View(snapshots.paused).available_actions.includes('resume'));
        await s.finish(); previousText = s.text();
        s = session(runtimeRoot, snapshots.pending.delegation_id);
        await until(() => s.text().includes('ADOS 当前任务> '), 'reopened task menu');
        snapshots.opened = s.host().currentV2();
        assert.equal(snapshots.opened.control_state, 'PAUSED');
        assert.deepEqual(snapshots.opened.effects, snapshots.pending.effects); assert.equal(workerCount(snapshots.opened), 0);
        await s.choose('恢复原许可并重新检查');
      } else await s.choose('尝试恢复未派发动作');
      await until(() => s.host().currentV2().candidate !== null, 'candidate after numbered recovery');
      snapshots.completed = s.host().currentV2();
      assert.equal(snapshots.completed.effects.length, 1);
      assert.equal(snapshots.completed.effects[0]!.effect_id, snapshots.pending.effects[0]!.effect_id);
      assert.equal(snapshots.completed.effects[0]!.action_digest, snapshots.pending.effects[0]!.action_digest);
      assert.equal(snapshots.completed.effects[0]!.attempt, 1); assert.equal(snapshots.completed.consumed, 1);
      assert.equal(workerCount(snapshots.completed), 1); assert.equal(snapshots.completed.effects[0]!.verification_status, 'PASS');
      assert.equal(snapshots.completed.acceptance, 'OWNER_ACCEPTANCE_PENDING');
      saveEvidence(reopen ? 'intent-menu-reopen' : 'intent-menu-open', runtimeRoot, snapshots, previousText + s.text());
    } finally { release?.(); await firstRun?.catch(() => undefined); await s.finish(); await first.close(); }
  });
}

test('intent recovery menu: unknown, started and cancellation facts remain unavailable; quota is checked on selection', { timeout: 30000 }, async () => {
  const runtimeRoot = testRuntime('console-intent-guards');
  let release!: () => void, reached = false;
  const first = testCoordinator('console-busy-guard', { checkpoint: () => true, onCheckpoint: (_request, resume) => { release = resume; reached = true; } }, runtimeRoot);
  const s = session(runtimeRoot); let firstRun: Promise<void> | undefined;
  try {
    first.createV2(SIGNAL_PROFILE, { requirementResources: ['A'], planResources: ['A'] });
    await controlV2(first, 'APPROVE'); firstRun = first.start(); await until(() => reached, 'real busy worker');
    await s.send('1', 'ADOS 新信号任务'); await s.send('1'); await s.choose('批准并开始');
    await until(() => s.text().includes('EFFECT_UNKNOWN'), 'pending reservation');
    const record = s.host().currentV2(), intent = record.effects[0]!;
    // Read-model fixtures only: never written to the ledger or described as worker evidence.
    const blocked: GovernanceRecordV2[] = [
      { ...record, has_unknown: true },
      ...(['DISPATCHING', 'RUNNING', 'UNKNOWN'] as const).map(status => ({ ...record, effects: [{ ...intent, status }] })),
      ...(['REQUESTED', 'FAILED', 'UNKNOWN'] as const).map(cancel_status => ({ ...record, effects: [{ ...intent, cancel_status }] })),
      { ...record, effects: [{ ...intent, backend_identity: 'synthetic-view-possibly-started' }] },
      { ...record, effects: [{ ...intent, reservation: 'CONSUMED' }] },
    ];
    for (const snapshot of blocked) {
      assert.ok(!buildGovernanceV2View(snapshot).available_actions.includes('continue'));
      assert.ok(!buildGovernanceV2View({ ...snapshot, control_state: 'PAUSED' }).available_actions.includes('resume'));
    }
    release(); await firstRun;
    await s.send(''); await s.send('restrict quota 0', 'ADOS 变更预览'); await s.send('confirm');
    const before = s.host().currentV2(); const output = await s.choose('尝试恢复未派发动作');
    assert.match(output, /BUDGET_EXCEEDED/);
    assert.equal(s.host().currentV2().consumed, 1); assert.equal(workerCount(s.host().currentV2()), 0);
    assert.deepEqual(s.host().currentV2().effects, before.effects); assert.equal(s.host().currentV2().candidate, null);
  } finally { release?.(); await firstRun?.catch(() => undefined); await s.finish(); await first.close(); }
});
