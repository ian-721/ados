import assert from 'node:assert/strict';
import test from 'node:test';
import { PassThrough, Writable } from 'node:stream';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { governanceConsoleSession } from '../src/governance/console.js';
import { GovernanceCoordinator, readGovernanceRecordStatus, type GovernanceTestHost } from '../src/coordinator/governance.js';
import type { TaskMcpConnection } from '../src/adapters/mcp/server.js';
import { fakeServices } from './governance-v3-support.js';
import { testRuntime } from './governance-support.js';

async function until(check: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 20000;
  while (!check()) { if (Date.now() > deadline) throw new Error(`Timed out: ${label}`); await new Promise(done => setTimeout(done, 10)); }
}
function session(label: string, settings: { runtimeRoot?: string; openId?: string; testHost?: Partial<GovernanceTestHost> } = {}) {
  const input = new PassThrough(); let text = '', failure: unknown;
  const fixture = fakeServices(), hosts: GovernanceCoordinator[] = [], connections: TaskMcpConnection[] = [], opened: string[] = [];
  const runtimeRoot = settings.runtimeRoot ?? testRuntime(`phase3-console-${label}`);
  const output = new Writable({ write(chunk, _encoding, done) { text += chunk.toString(); done(); } });
  const done = governanceConsoleSession({ input, output, runtimeRoot, ...(settings.openId ? { openId: settings.openId } : {}),
    testHost: { synthetic: true, ...settings.testHost, modelServices: fixture.services,
      onCoordinator: host => hosts.push(host), onConnection: connection => connections.push(connection), openReport: async path => { opened.push(path); } } })
    .catch(error => { failure = error; });
  const send = async (line: string, expected = 'ADOS 当前任务> '): Promise<string> => {
    const start = text.length; input.write(line + '\n');
    await until(() => text.slice(start).includes(expected) || failure !== undefined, `console input ${line}`);
    if (failure) throw failure; return text.slice(start);
  };
  return { input, done, runtimeRoot, connections, opened, send, text: () => text, host: () => hosts.at(-1)!, sent: fixture.sent,
    finish: async () => { input.end(); await done; if (failure) throw failure; } };
}
async function connectClient(connection: TaskMcpConnection): Promise<Client> {
  const config = readFileSync(join(connection.connectionDirectory, '.codex/config.toml'), 'utf8');
  const authorization = /Authorization = '([^']+)'/.exec(config)?.[1];
  assert.ok(authorization, 'generated task capability is present');
  const client = new Client({ name: 'synthetic-console-fixture', version: '0.4' });
  await client.connect(new StreamableHTTPClientTransport(new URL(connection.url), { requestInit: { headers: { Authorization: authorization } } }));
  return client;
}

test('P3-14 console option 7 prepares public Norris and approval opens a connection without a proposal or worker', { timeout: 30000 }, async () => {
  const s = session('draft');
  try {
    const card = await s.send('7');
    const draft = s.host().currentV4();
    assert.equal(draft.grant, null); assert.equal(draft.sources.length, 0); assert.equal(draft.effects.length, 0);
    assert.equal(s.connections.length, 0); assert.equal(s.sent.length, 0);
    for (const expected of [/SYNTHETIC_CONTROL/, /Norris/, /60 分钟/, /五份科学产物/, /36 对观测/, /来源未说明/, /不调用模型/]) assert.match(card, expected);
    await s.send('inspect'); await s.send('report');
    assert.equal(s.host().currentV4().receipts.length, 0);
    const opened = await s.send('approve');
    assert.match(opened, /codex -C "/); assert.equal(s.connections.length, 1);
    assert.equal(s.host().currentV4().sources.length, 0); assert.equal(s.host().currentV4().effects.length, 0); assert.equal(s.sent.length, 0);
    await s.send('pause'); assert.equal(s.host().currentV4().control_state, 'PAUSED');
    await s.send('resume'); assert.equal(s.host().currentV4().control_state, 'OPEN');
    assert.equal(s.host().currentV4().effects.length, 0); assert.equal(s.connections.length, 1);
    assert.ok(!s.text().includes('Bearer '));
  } finally { await s.finish(); }
  assert.equal(existsSync(join(s.connections[0]!.connectionDirectory, '.codex/config.toml')), false);
});

// The report command reuses one filename. Preserve each observation beside it so
// the relative artifact links still resolve after the next console operation.
async function observeCandidate(s: ReturnType<typeof session>, client: Client, label: 'pending' | 'accepted' | 'rejected') {
  const started_at = new Date().toISOString();
  const record = s.host().currentV4();
  const terminalOutput = await s.send('inspect') + await s.send('report');
  const report = s.opened.at(-1)!;
  const base = join(dirname(report), label);
  const page = base + '.html', terminal = base + '.txt', sdk = base + '.json';
  writeFileSync(page, readFileSync(report), { flag: 'wx' });
  writeFileSync(terminal, terminalOutput, { flag: 'wx' });
  const ados_get_task = await client.callTool({ name: 'ados_get_task', arguments: {} });
  const ados_read_result = await client.callTool({ name: 'ados_read_result', arguments: {} });
  writeFileSync(sdk, JSON.stringify({ ados_get_task, ados_read_result }, null, 2), { flag: 'wx' });
  return { started_at, finished_at: new Date().toISOString(), page, terminal, sdk,
    version: record.schema_version, revision: record.revision, task: record.delegation_id,
    candidate: record.candidate?.digest, acceptance: record.acceptance, control_state: record.control_state,
    pinned_digest: record.seed.pinned_digest, observed_at: record.updated_at,
    task_response: ados_get_task.structuredContent as Record<string, unknown>,
    result_response: ados_read_result.structuredContent as Record<string, unknown> };
}

for (const outcome of ['accepted', 'rejected'] as const) test(`P3-03/11/14 actual SDK exchange through the console preserves five artifact links before and after synthetic ${outcome} decision`, { timeout: 40000 }, async () => {
  const s = session(outcome); let client: Client | undefined, taskId = '';
  let pending: Awaited<ReturnType<typeof observeCandidate>>, final: typeof pending;
  let repeated: unknown;
  try {
    await s.send('7'); await s.send('approve'); taskId = s.host().currentV4().delegation_id;
    client = await connectClient(s.connections[0]!);
    const tools = await client.listTools();
    assert.deepEqual(tools.tools.map(tool => tool.name).sort(), ['ados_get_task', 'ados_read_result', 'ados_submit_proposal']);
    const task = (await client.callTool({ name: 'ados_get_task', arguments: {} })).structuredContent as Record<string, unknown>;
    const submission = await client.callTool({ name: 'ados_submit_proposal', arguments: {
      operation_ref: task.operation_ref, expected_revision: task.expected_revision, context_digest: task.context_digest,
    } });
    assert.ok(submission.structuredContent);
    await until(() => s.host().currentV4().candidate !== null, 'real calibration candidate');
    const record = s.host().currentV4();
    assert.equal(record.sources[0]!.source_kind, 'synthetic_test'); assert.equal(record.effects.length, 1);
    assert.match(record.effects[0]!.backend_identity!, /^node-child:/); assert.equal(record.effects[0]!.verification_status, 'PASS');
    assert.equal(record.candidate!.artifacts.length, 5); assert.equal(record.acceptance, 'OWNER_ACCEPTANCE_PENDING');
    assert.equal(s.sent.length, 0); assert.ok(!('model_calls' in record));
    await s.send('');
    pending = await observeCandidate(s, client, 'pending');
    repeated = (await client.callTool({ name: 'ados_read_result', arguments: {} })).structuredContent;
    await s.send(outcome === 'accepted' ? 'accept' : 'reject SYNTHETIC_CONTROL review declined');
    final = await observeCandidate(s, client, outcome);
  } finally { await client?.close(); await s.finish(); }

  const before = readGovernanceRecordStatus(process.cwd(), taskId, s.runtimeRoot);
  const configRemoved = !existsSync(join(s.connections[0]!.connectionDirectory, '.codex/config.toml'));
  const evidence = resolve('.ados-local/phase3-evidence/console'); mkdirSync(evidence, { recursive: true });
  writeFileSync(join(evidence, `sdk-console-${outcome}.json`), JSON.stringify({
    control: 'SYNTHETIC_CONTROL', real_codex: false, runtime_root: s.runtimeRoot,
    visibility: { terminal: 'local synthetic Owner', page: 'local synthetic Owner', sdk: 'bound AgentTaskPort' },
    pending, final, connection_config_removed: configRemoved, lease_released: !before.lease.live,
  }, null, 2));
  assert.ok(configRemoved); assert.equal(before.lease.live, false);
  assert.equal(before.receipts.at(-1)!.authn_method, 'synthetic');
  assert.equal(before.effects.length, 1); assert.equal(before.consumed, 1);
  assert.equal(pending.acceptance, 'OWNER_ACCEPTANCE_PENDING');
  assert.equal(final.acceptance, outcome === 'accepted' ? 'ACCEPTED' : 'REJECTED');
  assert.ok(pending.candidate); assert.equal(final.candidate, pending.candidate);
  assert.deepEqual(pending.result_response, repeated);
  for (const point of [pending, final]) {
    const page = readFileSync(point.page, 'utf8');
    const terminal = readFileSync(point.terminal, 'utf8');
    assert.equal(point.task_response.task_ref, taskId);
    assert.equal(point.task_response.expected_revision, point.revision);
    assert.equal(point.task_response.control_state, point.control_state);
    assert.equal(point.result_response.task_ref, taskId);
    assert.equal(point.result_response.acceptance, point.acceptance);
    assert.equal(point.result_response.candidate_digest, point.candidate);
    assert.ok(page.includes(point.acceptance)); assert.ok(terminal.includes(point.acceptance));
    assert.match(page, /SYNTHETIC_CONTROL/); assert.match(page, /提供方、模型身份/); assert.match(page, /未知/);
    for (const artifact of ['analysis.json', 'residuals.csv', 'fit.svg', 'residuals.svg', 'report.html']) {
      const href = [...page.matchAll(/href="([^"]+)"/g)].map(match => match[1]!).find(path => path.endsWith('/' + artifact));
      assert.ok(href, `actual report link for ${artifact}`);
      assert.ok(existsSync(resolve(dirname(point.page), decodeURIComponent(href))), `actual linked file ${artifact}`);
    }
    if (point === pending) {
      assert.match(terminal, /接受当前科学候选/); assert.match(terminal, /拒绝当前候选/);
      assert.match(page, /接受.{0,20}拒绝/);
      assert.match(String(point.result_response.owner_review), /accept/i);
    } else {
      assert.doesNotMatch(terminal, /接受当前科学候选|拒绝当前候选/);
      assert.doesNotMatch(page, /明确接受或拒绝|等待 Owner 检查/);
      assert.doesNotMatch(String(point.result_response.owner_review), /explicitly accept or reject/i);
    }
  }
  const reopened = session('history', { runtimeRoot: s.runtimeRoot, openId: taskId });
  try {
    await until(() => reopened.text().includes('ADOS 历史 ·'), 'readonly v4 history');
    assert.deepEqual(readGovernanceRecordStatus(process.cwd(), taskId, s.runtimeRoot), before);
    assert.equal(reopened.connections.length, 0); assert.equal(reopened.sent.length, 0);
  } finally { await reopened.finish(); }
  assert.deepEqual(readGovernanceRecordStatus(process.cwd(), taskId, s.runtimeRoot), before);
});

test('P3-04/08/14 slow real worker leaves console pause responsive and EOF observes completion before lease release', { timeout: 30000 }, async () => {
  let reached = false;
  const s = session('slow', { testHost: { checkpoint: () => true, onCheckpoint: () => { reached = true; } } });
  let client: Client | undefined, id = '';
  try {
    await s.send('7'); await s.send('approve'); id = s.host().currentV4().delegation_id;
    client = await connectClient(s.connections[0]!);
    const task = (await client.callTool({ name: 'ados_get_task', arguments: {} })).structuredContent as Record<string, unknown>;
    const ack = await client.callTool({ name: 'ados_submit_proposal', arguments: {
      operation_ref: task.operation_ref, expected_revision: task.expected_revision, context_digest: task.context_digest,
    } });
    assert.equal((ack.structuredContent as Record<string, unknown>).status, 'admitted');
    await until(() => reached, 'real worker at injected barrier');
    assert.equal(s.host().currentV4().candidate, null);
    await s.send('pause'); assert.equal(s.host().currentV4().control_state, 'PAUSED');
    assert.equal(s.host().currentV4().candidate, null);
    const read = await client.callTool({ name: 'ados_read_result', arguments: {} });
    assert.equal((read.structuredContent as Record<string, unknown>).control_state, 'PAUSED');
    await client.close(); client = undefined;
    await s.finish(); // orderly close releases only the injected checkpoint, then observes the actual child
  } finally { await client?.close(); await s.finish(); }
  const saved = readGovernanceRecordStatus(process.cwd(), id, s.runtimeRoot);
  assert.equal(saved.lease.live, false); assert.equal(saved.effects.length, 1);
  assert.equal(saved.effects[0]!.verification_status, 'PASS'); assert.equal(saved.acceptance, 'OWNER_ACCEPTANCE_PENDING');
  assert.equal(existsSync(join(s.connections[0]!.connectionDirectory, '.codex/config.toml')), false);
});

test('P3-06/14 explicit console continuation binds an interrupted stored source after pause/resume', { timeout: 30000 }, async () => {
  const s = session('recovery', { testHost: { afterExternalSource: () => { throw new Error('SYNTHETIC_INTAKE_INTERRUPTION'); } } });
  let client: Client | undefined;
  try {
    await s.send('7'); await s.send('approve');
    client = await connectClient(s.connections[0]!);
    const task = (await client.callTool({ name: 'ados_get_task', arguments: {} })).structuredContent as Record<string, unknown>;
    await client.callTool({ name: 'ados_submit_proposal', arguments: {
      operation_ref: task.operation_ref, expected_revision: task.expected_revision, context_digest: task.context_digest,
    } });
    const source = s.host().currentV4().sources[0]!;
    assert.ok(source); assert.equal(s.host().currentV4().effects.length, 0);
    await s.send('pause'); await s.send('resume');
    assert.equal(s.host().currentV4().effects.length, 0);
    const continued = await s.send('continue');
    assert.match(continued, /已保存来源/); assert.ok(continued.includes(source.source_record_id));
    await until(() => s.host().currentV4().candidate !== null, 'explicit stored-source continuation');
    assert.deepEqual(s.host().currentV4().sources, [source]); assert.equal(s.host().currentV4().effects.length, 1);
    assert.equal(s.host().currentV4().consumed, 1); assert.equal(s.host().currentV4().effects[0]!.verification_status, 'PASS');
    assert.ok(s.host().currentV4().receipts.some(receipt => receipt.decision.action === 'CONTINUE' && receipt.decision.payload.source_record_id === source.source_record_id));
  } finally { await client?.close(); await s.finish(); }
});
