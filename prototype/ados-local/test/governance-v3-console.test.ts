import assert from 'node:assert/strict';
import test from 'node:test';
import { PassThrough, Writable } from 'node:stream';
import { readFileSync } from 'node:fs';
import { governanceConsoleSession } from '../src/governance/console.js';
import { GovernanceCoordinator, readGovernanceRecordStatus, type GovernanceModelServices } from '../src/coordinator/governance.js';
import { buildGovernanceV3View, renderGovernanceV3Brief } from '../src/governance/v3-view.js';
import { testRuntime } from './governance-support.js';
import { createV3Host, fakeServices, fakeResponse } from './governance-v3-support.js';

async function until(check: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (!check()) { if (Date.now() > deadline) throw new Error(`Timed out: ${label}`); await new Promise(resolve => setTimeout(resolve, 10)); }
}
function session(label: string, services: GovernanceModelServices, settings: { runtimeRoot?: string; openId?: string } = {}) {
  const input = new PassThrough(); let text = '', failure: unknown;
  const hosts: GovernanceCoordinator[] = [], opened: string[] = [];
  const runtimeRoot = settings.runtimeRoot ?? testRuntime(`v3-console-${label}`);
  const output = new Writable({ write(chunk, _encoding, done) { text += chunk.toString(); done(); } });
  const done = governanceConsoleSession({ input, output, runtimeRoot, ...(settings.openId ? { openId: settings.openId } : {}),
    testHost: { synthetic: true, modelServices: services, onCoordinator: host => hosts.push(host), openReport: async path => { opened.push(path); } } }).catch(error => { failure = error; });
  const send = async (line: string, expected = 'ADOS 当前任务> '): Promise<string> => {
    const start = text.length; input.write(line + '\n');
    await until(() => text.slice(start).includes(expected) || failure !== undefined, `input ${line} -> ${expected}`);
    if (failure) throw failure;
    return text.slice(start);
  };
  return { input, done, runtimeRoot, opened, send, text: () => text, host: () => hosts.at(-1)!,
    finish: async () => { input.end(); await done; if (failure) throw failure; },
    create: async () => { await send('6', 'ADOS 校准 · CSV 路径'); await send('', 'ADOS 校准 · 分析需求'); return send(''); } };
}

test('P2-01/02/21 existing console menu 6 prepares an unapproved real-data card through the application port', async () => {
  const fixture = fakeServices(), s = session('draft', fixture.services);
  try {
    const card = await s.create(); const record = s.host().currentV3();
    assert.equal(record.grant, null); assert.equal(record.receipts.length, 0); assert.equal(record.effects.length, 0); assert.equal(fixture.sent.length, 0);
    assert.match(s.text(), /1  信号演示/); assert.match(s.text(), /5  历史 v0.1 软件模板/); assert.match(s.text(), /6  真实测量数据校准/);
    for (const expected of [/SYNTHETIC_CONTROL/, /api\.deepseek\.com/, /deepseek-flash/, /非推理/, /max_tokens=2048/, /4 次模型/, /原文件/, /来源未说明/]) assert.match(card, expected);
    await s.send(''); await s.send('inspect'); await s.send('report');
    assert.equal(fixture.sent.length, 0); assert.equal(s.host().currentV3().effects.length, 0); assert.equal(s.opened.length, 1);
    assert.equal(s.host().currentV3().acceptance, 'OWNER_ACCEPTANCE_PENDING');
  } finally { await s.finish(); }
});

test('P2-16/21 console produces actual worker results and separate synthetic model evidence without automatic acceptance', { timeout: 30_000 }, async () => {
  const fixture = fakeServices(), s = session('candidate', fixture.services);
  let taskId = '';
  try {
    await s.create(); taskId = s.host().currentV3().delegation_id;
    await s.send('approve');
    await until(() => s.host().currentV3().candidate !== null, 'complete console candidate'); await s.send('');
    const record = s.host().currentV3();
    assert.equal(fixture.sent.length, 2); assert.equal(record.effects.length, 1); assert.equal(record.effects[0]!.verification_status, 'PASS');
    assert.match(record.effects[0]!.backend_identity!, /^node-child:/); assert.equal(record.sources[0]!.source_kind, 'synthetic_test');
    assert.equal(record.receipts[0]!.authn_method, 'synthetic'); assert.equal(record.acceptance, 'OWNER_ACCEPTANCE_PENDING');
    await s.send('report'); assert.match(readFileSync(s.opened[0]!, 'utf8'), /SYNTHETIC_CONTROL/);
    assert.match(renderGovernanceV3Brief(buildGovernanceV3View(record)), /等待 Owner/);
  } finally { await s.finish(); }
  const saved = readGovernanceRecordStatus(process.cwd(), taskId, s.runtimeRoot);
  assert.equal(saved.acceptance, 'OWNER_ACCEPTANCE_PENDING'); assert.equal(saved.control_state, 'OPEN'); assert.equal(saved.lease.live, false);
  assert.ok(saved.candidate); assert.equal(fixture.sent.length, 2);
});

test('P2-13 console pause remains available during a model wait; late response cannot launch worker', { timeout: 30_000 }, async () => {
  let release!: () => void, waiting = false;
  const fixture = fakeServices(request => new Promise(resolve => { waiting = true; release = () => resolve(fakeResponse(request)); }));
  const s = session('pause', fixture.services);
  try {
    await s.create(); await s.send('approve'); await until(() => waiting, 'model pending');
    await s.send('pause');
    assert.equal(s.host().currentV3().control_state, 'PAUSED'); assert.equal(s.host().currentV3().effects.length, 0);
    release(); await until(() => s.host().currentV3().model_calls[0]!.status === 'STALE', 'late model response retained stale');
    assert.equal(fixture.sent.length, 1); assert.equal(s.host().currentV3().effects.length, 0);
  } finally { release?.(); await s.finish(); }
});

test('P2-13 console EOF aborts local model waiting and closes new admission without accepting', { timeout: 30_000 }, async () => {
  let waiting = false, aborted = false;
  const fixture = fakeServices((request, _count, signal) => new Promise(resolve => {
    waiting = true; signal!.addEventListener('abort', () => { aborted = true; resolve({ ...fakeResponse(request), body: Buffer.alloc(0), receivedBytes: 0, complete: false, transportStatus: 'aborted' }); }, { once: true });
  }));
  const s = session('eof', fixture.services);
  await s.create(); const id = s.host().currentV3().delegation_id;
  await s.send('approve'); await until(() => waiting, 'model pending'); await s.finish();
  const saved = readGovernanceRecordStatus(process.cwd(), id, s.runtimeRoot);
  assert.equal(aborted, true); assert.equal(saved.control_state, 'PAUSED'); assert.equal(saved.effects.length, 0);
  assert.equal(saved.acceptance, 'OWNER_ACCEPTANCE_PENDING'); assert.equal(fixture.sent.length, 1); assert.equal(saved.lease.live, false);
});

test('P2-01/19 console v3 open is a read-only historical observation until explicit entry', async () => {
  const t = await createV3Host('console-history'); const id = t.record.delegation_id; await t.host.close();
  const before = readGovernanceRecordStatus(process.cwd(), id, t.host.runtimeRoot);
  const fixture = fakeServices(), s = session('history', fixture.services, { runtimeRoot: t.host.runtimeRoot, openId: id });
  try {
    await until(() => s.text().includes('ADOS 历史 ·'), 'readonly history');
    assert.deepEqual(readGovernanceRecordStatus(process.cwd(), id, t.host.runtimeRoot), before);
    assert.equal(fixture.sent.length, 0); assert.match(s.text(), /没有恢复模型或 worker/);
  } finally { await s.finish(); }
  assert.deepEqual(readGovernanceRecordStatus(process.cwd(), id, t.host.runtimeRoot), before);
});
