import assert from 'node:assert/strict';
import test from 'node:test';
import { PassThrough, Writable } from 'node:stream';
import { mkdirSync, writeFileSync, readFileSync, cpSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { governanceConsoleSession, openGovernanceReport } from '../src/governance/console.js';
import { GovernanceCoordinator, readGovernanceRecordStatus, type GovernanceTestHost } from '../src/coordinator/governance.js';
import { buildGovernanceV2View, renderGovernanceV2Brief } from '../src/governance/v2-view.js';
import { renderGovernanceV2Report, writeGovernanceV2Report } from '../src/evidence/governance-v2-report.js';
import { SIGNAL_PROFILE } from '../src/profiles/governance-profiles.js';
import { testCoordinator, testRuntime } from './governance-support.js';
import { controlV2, operationRef } from './governance-v2-support.js';

async function until(check: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 15000;
  while (!check()) { if (Date.now() > deadline) throw new Error(`Timed out: ${label}`); await new Promise(done => setTimeout(done, 10)); }
}
function session(label: string, extra: Partial<GovernanceTestHost> = {}, opener?: (path: string) => Promise<void>, runtime = testRuntime(label)) {
  const input = new PassThrough(); let text = ''; const hosts: GovernanceCoordinator[] = [];
  const output = new Writable({ write(chunk, _encoding, done) { text += chunk.toString(); done(); } });
  let failure: unknown;
  const done = governanceConsoleSession({ input, output, runtimeRoot: runtime, testHost: { synthetic: true, ...extra,
    onCoordinator: host => hosts.push(host), ...(opener ? { openReport: opener } : {}) } }).catch(error => { failure = error; });
  const send = async (line: string, expected = 'ADOS 当前任务> '): Promise<string> => {
    const start = text.length; input.write(line + '\n');
    await until(() => text.slice(start).includes(expected) || failure !== undefined, `input ${line}: ${expected}`);
    if (failure) throw failure; return text.slice(start);
  };
  return { input, hosts, runtime, done, send, text: () => text, host: () => hosts.at(-1)!,
    finish: async () => { input.end(); await done; if (failure) throw failure; } };
}
const evidenceRoot = resolve('.ados-local/phase1-evidence/experience');
test('Owner experience: incompatible old task is refused before a write lease without changing its record', async () => {
  const packageRoot = join(testRuntime('console-old-build'), 'package');
  mkdirSync(join(packageRoot, 'test/fixtures/governance/signal'), { recursive: true });
  cpSync('migrations', join(packageRoot, 'migrations'), { recursive: true });
  cpSync('package-lock.json', join(packageRoot, 'package-lock.json'));
  cpSync('test/fixtures/governance/signal/measurements.csv', join(packageRoot, 'test/fixtures/governance/signal/measurements.csv'));
  const runtimeRoot = join(packageRoot, '.ados-local/governance-v1');
  const c = new GovernanceCoordinator({ packageRoot, runtimeRoot, testHost: { synthetic: true } });
  const id = c.createV2(SIGNAL_PROFILE).delegation_id; await c.close();
  const before = readGovernanceRecordStatus(packageRoot, id, runtimeRoot);
  writeFileSync(join(packageRoot, 'package-lock.json'), readFileSync(join(packageRoot, 'package-lock.json'), 'utf8') + '\n');
  const input = new PassThrough(); let text = '';
  const output = new Writable({ write(chunk, _encoding, done) { text += chunk.toString(); done(); } });
  const running = governanceConsoleSession({ packageRoot, runtimeRoot, input, output, openId: id, testHost: { synthetic: true } });
  await until(() => text.includes('未获取写 lease') && text.includes('ADOS 主菜单>'), 'binding refusal');
  input.end(); await running;
  assert.deepEqual(readGovernanceRecordStatus(packageRoot, id, runtimeRoot), before);
});
function evidence(label: string, host: GovernanceCoordinator, transcript: string) {
  mkdirSync(evidenceRoot, { recursive: true });
  const record = host.currentV2();
  writeFileSync(join(evidenceRoot, `${label}.json`), JSON.stringify({ runtimeRoot: host.runtimeRoot, record }, null, 2));
  writeFileSync(join(evidenceRoot, `${label}-console.txt`), transcript);
  writeGovernanceV2Report(record, join(evidenceRoot, `${label}.html`), host.runtimeRoot);
}

test('Owner experience: real input stream chooses A, explicitly accepts, then starts software in the same session', { timeout: 30000 }, async () => {
  let opened = 0;
  const s = session('console-normal', {}, async path => { assert.match(path, /views[\\/]gov_.*\.html$/); if (++opened === 1) throw new Error('injected opener unavailable'); });
  try {
    await s.send('bad-menu', 'ADOS 主菜单> ');
    await s.send('1', 'ADOS 新信号任务');
    const card = await s.send('1');
    const first = s.host(), draft = first.currentV2();
    assert.deepEqual(draft.current_scope.map(scope => scope.resource), ['A']);
    assert.deepEqual(draft.plan.operation_refs, [operationRef(first, 'A')]);
    assert.equal(draft.requirements.items.length, 1); assert.equal(draft.current_max_effects, 2);
    assert.equal(draft.grant, null); assert.equal(draft.effects.length, 0);
    assert.match(card, /整个 A\/B CSV/); assert.match(card, /最多 2 次/); assert.match(card, /60 分钟/);
    await s.send(''); assert.equal(first.currentV2().receipts.length, 0);
    await s.send('approve'); await until(() => first.currentV2().candidate !== null, 'signal candidate');
    await s.send('');
    const before = first.currentV2();
    assert.match(await s.send('report'), /成果页打开失败/);
    assert.deepEqual(first.currentV2().effects, before.effects); assert.deepEqual(first.currentV2().receipts, before.receipts);
    await s.send('report'); assert.equal(opened, 2);
    evidence('signal-candidate', first, s.text());
    await s.send('accept');
    assert.equal(first.currentV2().acceptance, 'ACCEPTED');
    assert.match(renderGovernanceV2Brief(buildGovernanceV2View(first.currentV2())), /本任务成果已接受|业务已关闭/);
    evidence('signal-accepted', first, s.text());
    await s.send('new', 'ADOS 主菜单> ');
    const softwareCard = await s.send('2'); const second = s.host();
    assert.notEqual(second, first); assert.equal(second.currentV2().grant, null);
    assert.equal(second.currentV2().receipts.length, 0); assert.doesNotMatch(softwareCard, /CSV|ADOS 配置/);
    assert.match(softwareCard, /无 remote/); assert.match(softwareCard, /独立测试不可改写/);
    await s.send('approve'); await until(() => second.currentV2().candidate !== null, 'software candidate');
    await s.send(''); evidence('software-candidate', second, s.text());
    assert.equal(second.currentV2().effects.length, 1); assert.equal(second.currentV2().effects[0]!.verification_status, 'PASS');
    assert.doesNotMatch(renderGovernanceV2Report(buildGovernanceV2View(second.currentV2())), /CSV/);
    await s.send('accept'); evidence('software-accepted', second, s.text());
    await s.send('list', 'ADOS 任务列表');
    await s.send('999', 'ADOS 任务列表'); await s.send('1');
    assert.equal(s.host().currentV2().acceptance, 'ACCEPTED');
    assert.equal(s.host().currentV2().effects.length, 1);
    assert.doesNotMatch(s.text().slice(s.text().lastIndexOf('ADOS · A')), /Owner 仍需核查产物和接受状态/);
  } finally { await s.finish(); }
});

test('Owner experience: advanced fields retry in place, draft adjustment and bare commands retain independent decisions', { timeout: 30000 }, async () => {
  const s = session('console-advanced');
  try {
    await s.send('1', 'ADOS 新信号任务'); await s.send('a', 'ADOS 配置 · 许可');
    await s.send('wrong', 'ADOS 配置 · 许可'); await s.send('1,2', 'ADOS 配置 · 必交要求');
    await s.send('bad', 'ADOS 配置 · 必交要求'); await s.send('1,2', 'ADOS 配置 · 计划');
    await s.send('bad', 'ADOS 配置 · 计划'); await s.send('1');
    const original = s.host().currentV2();
    await s.send('adjust', 'ADOS 配置 · 许可'); await s.send('', 'ADOS 配置 · 必交要求'); await s.send('', 'ADOS 配置 · 计划'); await s.send('');
    const host = s.host(); assert.notEqual(host.currentV2().delegation_id, original.delegation_id);
    assert.equal(host.currentV2().receipts.length, 0); assert.equal(host.currentV2().grant, null);
    await s.send('approve'); await until(() => host.currentV2().effects[0]?.status === 'SUCCEEDED', 'advanced A done'); await s.send('');
    assert.equal(host.currentV2().candidate, null);
    await s.send('pause'); assert.equal(host.currentV2().control_state, 'PAUSED');
    assert.match(await s.send('continue'), /恢复原许可并重新检查/); assert.equal(host.currentV2().control_state, 'PAUSED');
    evidence('advanced-paused', host, s.text());
    await s.send('resume'); await s.send('');
    await s.send('change', 'ADOS 配置 · 必交要求'); await s.send('1', 'ADOS 变更预览');
    const before = host.currentV2(); assert.equal(before.current_scope.length, 2); assert.equal(before.requirements.items.length, 2);
    const details = await s.send('inspect', 'ADOS 变更预览'); assert.match(details, /"action": "APPLY_CHANGE"/);
    await s.send('confirm'); assert.equal(host.currentV2().current_scope.length, 1); assert.equal(host.currentV2().requirements.items.length, 1);
    assert.equal(host.currentV2().effects[0]!.effect_id, before.effects[0]!.effect_id); assert.equal(host.currentV2().consumed, 1);
    evidence('advanced-joint-candidate', host, s.text());
    await s.send('plan', 'ADOS 配置 · 计划'); await s.send('-', 'ADOS 计划预览'); await s.send('discard');
    assert.equal(host.currentV2().plan.operation_refs.length, 1);
    await s.send('restrict quota', 'ADOS 收紧额度'); await s.send('3', 'ADOS 收紧额度'); await s.send('1', 'ADOS 变更预览'); await s.send('back');
    assert.equal(host.currentV2().current_max_effects, 2);
    assert.match(await s.send('npm.cmd run governance'), /当前已在 ADOS/);
  } finally { await s.finish(); }
});

test('Owner experience: stale numbered menu and pending preview cannot act on a new snapshot', { timeout: 20000 }, async () => {
  const s = session('console-stale');
  try {
    await s.send('1', 'ADOS 新信号任务'); await s.send('3'); const host = s.host();
    host.revisePlan([operationRef(host, 'A')]);
    assert.match(await s.send('1'), /菜单已过期/); assert.equal(host.currentV2().grant, null);
    await s.send('change A', 'ADOS 变更预览');
    host.revisePlan([]);
    assert.match(await s.send('confirm'), /STALE_REVISION/); assert.equal(host.currentV2().requirements.items.length, 2); assert.equal(host.currentV2().receipts.length, 0);
    await s.send('plan', 'ADOS 配置 · 计划'); await s.send('-', 'ADOS 计划预览'); await s.send('oops');
    assert.equal(host.currentV2().receipts.length, 0);
  } finally { await s.finish(); }
});

test('Owner experience: switching waits for the old worker and discards its task callbacks', { timeout: 20000 }, async () => {
  let release!: () => void, reached = false;
  const s = session('console-switch', { checkpoint: () => true, onCheckpoint: (_request, done) => { release = done; reached = true; } });
  try {
    await s.send('1', 'ADOS 新信号任务'); await s.send('1'); const first = s.host(); const id = first.currentV2().delegation_id;
    await s.send('approve'); await until(() => reached, 'checkpoint');
    await s.send('new', 'ADOS 主菜单> '); // close releases the artificial checkpoint, waits and preserves observations.
    const old = readGovernanceRecordStatus(process.cwd(), id, s.runtime);
    assert.equal(old.control_state, 'PAUSED'); assert.equal(old.effects[0]!.status, 'SUCCEEDED'); assert.notEqual(old.acceptance, 'ACCEPTED');
    const card = await s.send('2'); assert.doesNotMatch(card, /n=5|effect-/); assert.equal(s.host().currentV2().effects.length, 0);
  } finally { release?.(); await s.finish(); }
});

test('Owner experience: accepted, invalidated, expired, cancelled and software views state their actual limits', async () => {
  const host = testCoordinator('console-states');
  try {
    host.createV2(SIGNAL_PROFILE, { requirementResources: ['A'], planResources: ['A'] }); await controlV2(host, 'APPROVE'); await host.start();
    await controlV2(host, 'ACCEPT', { candidate_digest: host.currentV2().candidate!.digest, requirements_revision: 1 });
    const accepted = host.currentV2(); const html = renderGovernanceV2Report(buildGovernanceV2View(accepted));
    assert.match(html, /本任务成果已接受，业务已关闭/); assert.doesNotMatch(html, /当前许可允许新增|Owner 仍需核查|原终端选择“接受/);
    const invalid = { ...accepted, candidate: null, has_unknown: true };
    assert.match(renderGovernanceV2Report(buildGovernanceV2View(invalid)), /历史曾接受|当前交付失效/);
    const expired = buildGovernanceV2View({ ...accepted, control_state: 'OPEN', acceptance: 'OWNER_ACCEPTANCE_PENDING' }, new Date(accepted.grant!.expires_at_ms + 1).toISOString());
    assert.match(expired.control_text, /已到期/); assert.ok(!expired.available_actions.includes('continue'));
    const cancelled = buildGovernanceV2View({ ...accepted, control_state: 'CANCELLED', candidate: null, acceptance: 'OWNER_ACCEPTANCE_PENDING' });
    assert.match(cancelled.control_text, /业务关闭/); assert.ok(!cancelled.available_actions.includes('accept'));
    let launched = false;
    await assert.rejects(openGovernanceReport({ runtimeRoot: host.runtimeRoot, currentRecord: () => accepted, report: () => resolve('outside.html') } as unknown as GovernanceCoordinator,
      async () => { launched = true; }), /INVALID_REPORT_PATH/); assert.equal(launched, false);
  } finally { await host.close(); }
});

test('Owner experience: EOF during creation and quit during a pending preview do not approve or apply', async () => {
  const creation = session('console-eof');
  await creation.send('1', 'ADOS 新信号任务'); await creation.send('a', 'ADOS 配置 · 许可');
  await creation.finish();
  const read = new GovernanceCoordinator({ runtimeRoot: creation.runtime, testHost: { synthetic: true } });
  try { assert.equal(read.listRecords().length, 0); } finally { await read.close(); }
  const pending = session('console-preview-quit');
  await pending.send('1', 'ADOS 新信号任务'); await pending.send('3');
  const id = pending.host().currentV2().delegation_id;
  await pending.send('change A', 'ADOS 变更预览'); pending.input.write('q\n'); await pending.done;
  const record = readGovernanceRecordStatus(process.cwd(), id, pending.runtime);
  assert.equal(record.grant, null); assert.equal(record.receipts.length, 0);
  if (record.schema_version !== 'governance-delegation/v0.2') throw new Error('version');
  assert.equal(record.requirements.items.length, 2); assert.equal(record.lease.live, false);
});

test('Owner experience: actual accepted artifacts invalidated on reopen remain historical acceptance, never green completion', async () => {
  const host = testCoordinator('console-accepted-invalid'); let id = '';
  try {
    host.createV2(SIGNAL_PROFILE, { requirementResources: ['A'], planResources: ['A'] }); id = host.currentV2().delegation_id;
    await controlV2(host, 'APPROVE'); await host.start();
    await controlV2(host, 'ACCEPT', { candidate_digest: host.currentV2().candidate!.digest, requirements_revision: 1 });
    const artifact = host.currentV2().candidate!.artifacts.find(item => item.path.endsWith('/result.json'))!;
    writeFileSync(join(host.runtimeRoot, artifact.path), '{}');
  } finally { await host.close(); }
  const reopened = testCoordinator('console-invalid-reopen', {}, host.runtimeRoot);
  try {
    await reopened.openRecord(id);
    const view = buildGovernanceV2View(reopened.currentV2());
    assert.equal(view.acceptance, 'ACCEPTED'); assert.match(view.result_text, /历史曾接受.*失效/);
    assert.match(renderGovernanceV2Brief(view), /失效|未确认/);
    assert.doesNotMatch(renderGovernanceV2Report(view), /本任务成果已接受，业务已关闭/);
    assert.ok(!view.available_actions.includes('accept'));
  } finally { await reopened.close(); }
});
