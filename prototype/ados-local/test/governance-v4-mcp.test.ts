import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, writeFileSync, lstatSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { request as httpRequest, Agent } from 'node:http';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { AgentTaskPort } from '../src/application/governed-task.js';
import type { ExternalIngressContext, ExternalProposalArguments } from '../src/governance/v4-types.js';
import type { JsonObject } from '../src/types.js';
import { openTaskMcp, MCP_BODY_LIMIT, type TaskMcpConnection } from '../src/adapters/mcp/server.js';
import { createV4Host, proposalArgs, until } from './governance-v4-support.js';

function fixtureRoot(): string { const parent = resolve('.ados-local/governance-phase3-tests/mcp'); mkdirSync(parent, { recursive: true }); return mkdtempSync(join(parent, 'run-')); }
const args = { operation_ref: 'operation:norris', expected_revision: 1, context_digest: `sha256:${'a'.repeat(64)}` };
function deferred<T = void>() { let resolve!: (value: T) => void; const promise = new Promise<T>((yes) => { resolve = yes; }); return { promise, resolve }; }
function port(overrides: Partial<AgentTaskPort> = {}): AgentTaskPort {
  return { readTask: async () => ({ operation_ref: args.operation_ref, revision: 1, context_digest: args.context_digest, status: 'awaiting_owner' }),
    readResult: async () => ({ status: 'awaiting_owner', reason_code: 'OWNER_APPROVAL_REQUIRED' }),
    submitProposal: async () => ({ status: 'awaiting_owner', reason_code: 'OWNER_APPROVAL_REQUIRED', source_ref: null, effect_ref: null }), ...overrides };
}
function authorization(connection: TaskMcpConnection): string {
  const config = readFileSync(join(connection.connectionDirectory, '.codex/config.toml'), 'utf8');
  const token = /Authorization = '(Bearer [a-f0-9]{64})'/.exec(config)?.[1];
  assert.ok(token, 'a random 256-bit capability exists in temporary configuration');
  return token;
}
function message(id: number, name = 'ados_get_task', parameters: JsonObject = {}): object {
  return { jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: parameters } };
}
async function raw(connection: TaskMcpConnection, body: object, extraHeaders: Record<string, string> = {}): Promise<{ status: number; body: string; headers: Headers }> {
  return new Promise((resolve, reject) => {
    const request = httpRequest(connection.url, { method: 'POST', headers: { authorization: authorization(connection), accept: 'application/json, text/event-stream', 'content-type': 'application/json', ...extraHeaders } }, (response) => {
      let result = ''; response.setEncoding('utf8'); response.on('data', (chunk: string) => { result += chunk; });
      response.on('error', reject); response.on('end', () => resolve({ status: response.statusCode!, body: result, headers: new Headers(Object.fromEntries(Object.entries(response.headers).filter((entry) => typeof entry[1] === 'string') as [string, string][])) }));
    });
    request.on('error', reject); request.end(JSON.stringify(body));
  });
}
function parseResult(body: string): Record<string, unknown> {
  const line = body.startsWith('event:') ? body.split('\n').find((part) => part.startsWith('data:'))!.slice(5).trim() : body;
  return JSON.parse(line) as Record<string, unknown>;
}

test('P3-01/02/03 SDK legacy and modern discovery expose exactly three strict task tools; metadata is received, never invented', { timeout: 20000 }, async () => {
  const received: { identity: ExternalIngressContext; payload: ExternalProposalArguments }[] = [];
  const connection = await openTaskMcp({ runtimeRoot: fixtureRoot(), taskId: 'synthetic-protocol-fixture', port: port({
    submitProposal: async (identity, payload) => { received.push({ identity, payload }); return { status: 'awaiting_owner', reason_code: 'OWNER_APPROVAL_REQUIRED', source_ref: null, effect_ref: null }; },
  }) });
  try {
    for (const mode of ['legacy', 'auto'] as const) {
      const client = new Client({ name: 'ados-offline-synthetic-fixture', version: '0.4.0' }, { versionNegotiation: { mode } });
      const transport = new StreamableHTTPClientTransport(new URL(connection.url), { requestInit: { headers: { Authorization: authorization(connection) } } });
      try {
        await client.connect(transport);
        assert.equal(client.getProtocolEra(), mode === 'legacy' ? 'legacy' : 'modern');
        assert.ok(client.getNegotiatedProtocolVersion());
        assert.equal(transport.sessionId, undefined, 'stateless SDK never issues a persistent MCP session');
        const tools = await client.listTools();
        assert.deepEqual(tools.tools.map((tool) => tool.name).sort(), ['ados_get_task', 'ados_read_result', 'ados_submit_proposal']);
        assert.equal(received.length, mode === 'legacy' ? 0 : 1);
        for (const tool of tools.tools) assert.equal(tool.inputSchema.additionalProperties, false);
        assert.ok((await client.callTool({ name: 'ados_get_task', arguments: {} })).structuredContent);
        const result = await client.callTool({ name: 'ados_submit_proposal', arguments: args,
          ...(mode === 'auto' ? { _meta: { itemId: 'observed-item', threadId: 'observed-thread', sessionId: 'observed-session', custom: { value: 1 } } } : {}) });
        assert.equal((result.structuredContent as JsonObject).status, 'awaiting_owner');
        assert.ok((await client.callTool({ name: 'ados_read_result', arguments: {} })).structuredContent);
      } finally { await client.close(); }
    }
    assert.equal(received.length, 2);
    assert.equal(received[0]!.identity.native_call_id, null);
    assert.equal(received[0]!.identity.native_thread_id, null);
    assert.equal(received[0]!.identity.native_session_id, null);
    assert.equal(received[1]!.identity.native_call_id, null);
    assert.equal(received[1]!.identity.received_metadata.itemId, 'observed-item');
    assert.equal(received[1]!.identity.native_thread_id, 'observed-thread');
    assert.equal(received[1]!.identity.native_session_id, 'observed-session');
    assert.deepEqual(received[1]!.identity.received_metadata.custom, { value: 1 });
    assert.deepEqual(received[1]!.payload, args);
    for (const field of ['actor', 'approval', 'path', 'method', 'effect_id', 'source_kind']) {
      const response = await raw(connection, message(20, 'ados_submit_proposal', { ...args, [field]: 'forged' }));
      const value = parseResult(response.body);
      assert.ok(value.error || (value.result as JsonObject)?.isError, field);
    }
    const badReason = await raw(connection, message(21, 'ados_submit_proposal', { ...args, reason: 'x'.repeat(1025) }));
    assert.ok(parseResult(badReason.body).error || (parseResult(badReason.body).result as JsonObject)?.isError);
    const unsupported = await raw(connection, { jsonrpc: '2.0', id: 22, method: 'tools/call', params: { name: 'ados_get_task', arguments: {}, _meta: { 'io.modelcontextprotocol/protocolVersion': '2099-01-01' } } });
    assert.ok(parseResult(unsupported.body).error);
    assert.equal(received.length, 2, 'SDK rejects before calling the application/source boundary');
  } finally { await connection.close(); }
});

test('P3-10 exact loopback Host, bearer, Origin, streamed size and bounded results fail without submission', { timeout: 20000 }, async () => {
  let submissions = 0;
  const diagnostics: string[] = [];
  const connection = await openTaskMcp({ runtimeRoot: fixtureRoot(), taskId: 'synthetic-http-boundaries', onDiagnostic: (code) => diagnostics.push(code), port: port({
    submitProposal: async () => { submissions++; return { status: 'admitted', reason_code: 'ADMITTED', source_ref: 's', effect_ref: 'e' }; },
    readResult: async () => ({ facts: 'x'.repeat(MCP_BODY_LIMIT) }),
  }) });
  const capability = authorization(connection);
  try {
    assert.equal(new URL(connection.url).hostname, '127.0.0.1');
    for (const [headers, status] of [[{ authorization: '' }, 401], [{ authorization: 'Bearer wrong-task' }, 401], [{ host: 'localhost:123' }, 403], [{ host: '127.0.0.1:1' }, 403], [{ origin: '' }, 403], [{ origin: 'http://127.0.0.1' }, 403]] as const) {
      assert.equal((await raw(connection, message(1, 'ados_submit_proposal', args), headers)).status, status, JSON.stringify(headers));
    }
    const oversized = await new Promise<number>((resolve, reject) => {
      const request = httpRequest(connection.url, { method: 'POST', headers: { authorization: capability, accept: 'application/json, text/event-stream', 'content-type': 'application/json', 'transfer-encoding': 'chunked' } }, (response) => {
        response.resume(); response.once('end', () => resolve(response.statusCode!));
      });
      request.on('error', reject);
      request.write(' '.repeat(MCP_BODY_LIMIT / 2)); request.write(' '.repeat(MCP_BODY_LIMIT / 2)); request.end(' ');
    });
    assert.equal(oversized, 413);
    const hugeResult = await raw(connection, message(2, 'ados_read_result'));
    assert.ok(Buffer.byteLength(hugeResult.body) < MCP_BODY_LIMIT);
    assert.match(hugeResult.body, /RESULT_TOO_LARGE/);
    assert.equal(submissions, 0);
    assert.ok(!JSON.stringify(diagnostics).includes(capability));
    assert.ok(!JSON.stringify(diagnostics).includes('Authorization'));
  } finally { await connection.close(); }
});

test('P3-10 eight HTTP exchanges and one proposal admission are bounded without queueing', { timeout: 20000 }, async () => {
  const readsReady = deferred(); const readsRelease = deferred(); let reads = 0;
  const proposalReady = deferred(); const proposalRelease = deferred(); let submissions = 0;
  const connection = await openTaskMcp({ runtimeRoot: fixtureRoot(), taskId: 'synthetic-concurrency', port: port({
    readTask: async () => { if (++reads === 8) readsReady.resolve(); await readsRelease.promise; return { status: 'awaiting_owner' }; },
    submitProposal: async () => { submissions++; proposalReady.resolve(); await proposalRelease.promise; return { status: 'admitted', reason_code: 'ADMITTED', source_ref: 's', effect_ref: 'e' }; },
  }) });
  try {
    const pendingReads = Array.from({ length: 8 }, (_, i) => raw(connection, message(i)));
    await readsReady.promise;
    assert.equal((await raw(connection, message(9))).status, 429);
    assert.equal(reads, 8);
    readsRelease.resolve(); await Promise.all(pendingReads);
    const pendingProposal = raw(connection, message(10, 'ados_submit_proposal', args));
    await proposalReady.promise;
    assert.match((await raw(connection, message(11, 'ados_submit_proposal', args))).body, /ADMISSION_BUSY/);
    assert.equal(submissions, 1);
    proposalRelease.resolve(); await pendingProposal;
  } finally { readsRelease.resolve(); proposalRelease.resolve(); await connection.close(); }
});

test('P3-08/09 actual aborted HTTP exchange reaches application signal; normal completion is not cancellation', { timeout: 20000 }, async () => {
  const entered = deferred(); const aborted = deferred(); let normal = true; let beforeAdmission = 0;
  const connection = await openTaskMcp({ runtimeRoot: fixtureRoot(), taskId: 'synthetic-abort', port: port({
    submitProposal: async (_identity, _payload, signal) => {
      if (normal) { assert.equal(signal.aborted, false); return { status: 'admitted', reason_code: 'ADMITTED', source_ref: 's', effect_ref: 'e' }; }
      entered.resolve();
      await new Promise<void>((resolve) => signal.addEventListener('abort', () => { aborted.resolve(); resolve(); }, { once: true }));
      if (!signal.aborted) beforeAdmission++;
      return { status: 'rejected', reason_code: 'REQUEST_ABORTED', source_ref: null, effect_ref: null };
    },
  }) });
  try {
    assert.match((await raw(connection, message(1, 'ados_submit_proposal', args))).body, /ADMITTED/);
    normal = false;
    const controller = new AbortController();
    const pending = fetch(connection.url, { method: 'POST', headers: { authorization: authorization(connection), 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify(message(2, 'ados_submit_proposal', args)), signal: controller.signal }).catch(() => null);
    await entered.promise; controller.abort(); await aborted.promise; await pending;
    assert.equal(beforeAdmission, 0);
    assert.match((await raw(connection, message(3, 'ados_read_result'))).body, /awaiting_owner/);
  } finally { await connection.close(); }
});

test('P3-08/09 close revokes before active keep-alive shutdown; generated config cleanup preserves user edits and stale credentials fail another task', { timeout: 20000 }, async () => {
  const runtimeRoot = fixtureRoot();
  const first = await openTaskMcp({ runtimeRoot, taskId: 'synthetic-close-a', port: port() });
  const stale = authorization(first);
  const firstConfig = join(first.connectionDirectory, '.codex/config.toml');
  const agent = new Agent({ keepAlive: true });
  try {
    await new Promise<void>((resolve, reject) => {
      const request = httpRequest(first.url, { agent, method: 'POST', headers: { authorization: stale, accept: 'application/json, text/event-stream', 'content-type': 'application/json' } }, (response) => { response.resume(); response.on('end', resolve); });
      request.on('error', reject); request.end(JSON.stringify(message(1)));
    });
    const active = httpRequest(first.url, { agent, method: 'POST', headers: { authorization: stale, 'content-type': 'application/json', 'transfer-encoding': 'chunked' } });
    const disconnected = new Promise<void>((resolve) => { active.on('error', () => resolve()); active.on('close', resolve); });
    active.write('{');
    await new Promise((resolve) => setImmediate(resolve));
    first.invalidate();
    await Promise.all([first.close(), first.close(), disconnected]);
    assert.equal(existsSync(firstConfig), false);
    const second = await openTaskMcp({ runtimeRoot, taskId: 'synthetic-close-b', port: port() });
    const secondConfig = join(second.connectionDirectory, '.codex/config.toml');
    try {
      assert.notEqual(first.activationId, second.activationId);
      assert.notEqual(first.connectionDirectory, second.connectionDirectory);
      assert.equal((await raw(second, message(3), { authorization: stale })).status, 401);
      const contents = readFileSync(secondConfig, 'utf8');
      assert.match(contents, /required = true/); assert.doesNotMatch(contents, /bearer_token_env_var/);
      if (process.platform !== 'win32') assert.equal(lstatSync(secondConfig).mode & 0o777, 0o600);
      writeFileSync(secondConfig, '# user modification\n');
      await second.close();
      assert.equal(readFileSync(secondConfig, 'utf8'), '# user modification\n');
      assert.equal(existsSync(join(second.connectionDirectory, 'README.md')), true);
    } finally { await second.close(); }
  } finally { agent.destroy(); await first.close(); }
});

test('P3-03/04/05/07/11 real SDK loopback → application → one genuine CSV worker → independent verification → stable result', { timeout: 30000 }, async () => {
  let resume!: () => void, checkpoint = false;
  const t = await createV4Host('sdk-real-worker', { testHost: { synthetic: true, checkpoint: () => true,
    onCheckpoint: (_request, continueWorker) => { checkpoint = true; resume = continueWorker; } } });
  const connection = await openTaskMcp({ runtimeRoot: t.host.runtimeRoot, taskId: t.record.delegation_id, port: t.port });
  const client = new Client({ name: 'ados-offline-synthetic-fixture', version: '0.4.0' }, { versionNegotiation: { mode: 'auto' } });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(connection.url), { requestInit: { headers: { Authorization: authorization(connection) } } }));
    const tools = await client.listTools();
    await client.callTool({ name: 'ados_get_task', arguments: {} });
    await client.callTool({ name: 'ados_read_result', arguments: {} });
    assert.equal(t.host.currentV4().sources.length, 0); assert.equal(t.host.currentV4().effects.length, 0);
    await t.decide('approve');
    const task = await client.callTool({ name: 'ados_get_task', arguments: {} });
    const submittedArgs = proposalArgs(t.host);
    const ack = await client.callTool({ name: 'ados_submit_proposal', arguments: { ...submittedArgs }, _meta: { callId: 'sdk-observed-norris', threadId: 'synthetic-sdk-thread', sessionId: 'synthetic-sdk-session' } });
    assert.equal((ack.structuredContent as JsonObject).status, 'admitted');
    await until(() => checkpoint, 'genuine worker checkpoint');
    assert.equal(t.host.currentV4().effects.length, 1);
    assert.notEqual(t.host.currentV4().effects[0]!.status, 'SUCCEEDED', 'acknowledgement precedes slow worker completion');
    const duplicate = await client.callTool({ name: 'ados_submit_proposal', arguments: { ...submittedArgs }, _meta: { callId: 'sdk-new-id', threadId: 'synthetic-sdk-thread', sessionId: 'synthetic-sdk-session' } });
    assert.equal((duplicate.structuredContent as JsonObject).effect_ref, (ack.structuredContent as JsonObject).effect_ref);
    await t.decide('pause'); // HTTP tool acknowledgement does not hold the Owner console hostage.
    resume(); await until(() => Boolean(t.host.currentV4().candidate), 'verified candidate');
    const first = await client.callTool({ name: 'ados_read_result', arguments: {} });
    const second = await client.callTool({ name: 'ados_read_result', arguments: {} });
    assert.deepEqual(first.structuredContent, second.structuredContent);
    const record = t.host.currentV4(), result = first.structuredContent as JsonObject;
    assert.equal(result.status, 'succeeded');
    assert.equal((result.result as JsonObject).digest, record.candidate!.result.digest);
    assert.equal(record.effects.length, 1); assert.equal(record.consumed, 1);
    assert.equal(record.effects[0]!.verification_status, 'PASS');
    assert.match(record.effects[0]!.backend_identity!, /^node-child:/);
    assert.equal(record.sources[0]!.source_kind, 'synthetic_test');
    assert.equal(record.candidate!.result.facts.n, 36);
    assert.equal(record.candidate!.result.artifacts.length, 5);
    assert.equal(record.acceptance, 'OWNER_ACCEPTANCE_PENDING');
    assert.ok(!('model_calls' in record));
    const observation = { label: 'SYNTHETIC offline SDK protocol fixture; not a native Codex experience', client: 'SDK 2.4.0 / auto negotiation',
      protocol: client.getNegotiatedProtocolVersion(), protocol_era: client.getProtocolEra(),
      tools: tools.tools, task: task.structuredContent, acknowledgement: ack.structuredContent, result: first.structuredContent };
    assert.doesNotMatch(JSON.stringify(observation), /Bearer |Authorization|input_path|output_dir/);
    writeFileSync(join(t.host.runtimeRoot, 'sdk-protocol-observation.json'), JSON.stringify(observation, null, 2), { flag: 'wx' });
  } finally { resume?.(); await client.close(); connection.invalidate(); t.application.closeAdmission(); await connection.close(); await t.application.closeSession(); }
});

for (const mode of ['legacy', 'auto'] as const) {
  test(`P3-05 SDK ${mode} correlates callId, rejects changed payloads and runs the operation once`, { timeout: 30000 }, async () => {
    let admissions = 0, workers = 0;
    const t = await createV4Host(`sdk-call-id-${mode}`, { testHost: { synthetic: true,
      afterExternalAdmission: () => { admissions++; }, checkpoint: () => true,
      onCheckpoint: (_request, release) => { workers++; release(); } } });
    const connection = await openTaskMcp({ runtimeRoot: t.host.runtimeRoot, taskId: t.record.delegation_id, port: t.port });
    const client = new Client({ name: 'ados-offline-synthetic-fixture', version: '0.4.0' }, { versionNegotiation: { mode } });
    try {
      await t.decide('approve');
      await client.connect(new StreamableHTTPClientTransport(new URL(connection.url), { requestInit: { headers: { Authorization: authorization(connection) } } }));
      assert.equal(client.getProtocolEra(), mode === 'legacy' ? 'legacy' : 'modern');
      const payload = { ...proposalArgs(t.host) };
      const submit = async (metadata?: JsonObject, parameters: JsonObject = payload) => {
        const response = await client.callTool({ name: 'ados_submit_proposal', arguments: parameters, ...(metadata && { _meta: metadata }) });
        assert.ok(response.structuredContent);
        return response.structuredContent as JsonObject;
      };
      const identity = { callId: 'native-1', threadId: 'thread', sessionId: 'session' };
      const first = await submit(identity);
      assert.equal(first.status, 'admitted');
      await until(() => Boolean(t.host.currentV4().candidate), 'verified SDK callId candidate');
      const original = t.host.currentV4();
      assert.equal(original.sources.length, 1);
      const source = original.sources[0]!;
      assert.equal(source.native_call_id, identity.callId);
      assert.equal(source.native_thread_id, identity.threadId);
      assert.equal(source.native_session_id, identity.sessionId);
      assert.equal(source.source_record_id, first.source_ref);
      const retry = await submit(identity, Object.fromEntries(Object.entries(payload).reverse()));
      assert.equal(retry.source_ref, first.source_ref);
      assert.equal(retry.effect_ref, first.effect_ref);
      assert.equal(retry.status, 'succeeded');
      const conflict = await submit(identity, { ...payload, reason: 'changed reason' });
      assert.equal(conflict.status, 'rejected');
      assert.equal(conflict.reason_code, 'NATIVE_INVOCATION_CONFLICT');
      assert.equal(conflict.source_ref, first.source_ref);
      assert.deepEqual(t.host.currentV4().sources, original.sources);
      assert.deepEqual(t.host.currentV4().proposal_links, original.proposal_links);

      const both = { ...identity, callId: 'native-2', itemId: 'separate-item', custom: { value: 1 } };
      const variants = [both, { callId: 'bare-call' }, { itemId: both.itemId }, undefined] as const;
      const duplicates = [];
      for (const metadata of variants) {
        const duplicate = await submit(metadata);
        duplicates.push(duplicate);
        assert.equal(duplicate.effect_ref, first.effect_ref);
        const stored = t.host.currentV4().sources.find(s => s.source_record_id === duplicate.source_ref)!;
        assert.equal(stored.native_call_id, metadata && 'callId' in metadata ? metadata.callId : null);
        for (const [key, value] of Object.entries(metadata ?? {})) assert.deepEqual(stored.received_metadata[key], value);
      }
      const record = t.host.currentV4();
      assert.deepEqual(record.effects, original.effects);
      assert.equal(record.effects.length, 1);
      assert.equal(record.effects[0]!.reservation, 'CONSUMED');
      assert.equal(record.effects[0]!.attempt, 1);
      assert.equal(record.effects[0]!.verification_status, 'PASS');
      assert.equal(record.consumed, 1);
      assert.equal(admissions, 1);
      assert.equal(workers, 1);
      assert.equal(record.candidate!.digest, original.candidate!.digest);
      const observation = { label: 'SYNTHETIC_CONTROL / offline SDK', protocol: client.getNegotiatedProtocolVersion(),
        era: client.getProtocolEra(), first, retry, conflict, duplicates, sources: record.sources, admissions, workers, consumed: record.consumed };
      writeFileSync(join(t.host.runtimeRoot, 'sdk-call-id.json'), JSON.stringify(observation, null, 2), { flag: 'wx' });
    } finally { await client.close(); connection.invalidate(); t.application.closeAdmission(); await connection.close(); await t.application.closeSession(); }
  });
}

test('P3-06/08 actual HTTP abort after durable source cannot admit; new activation retry requires explicit Owner continuation', { timeout: 30000 }, async () => {
  const sourceEntered = deferred(), sourceRelease = deferred(); let incomingSignal: AbortSignal | undefined;
  const t = await createV4Host('http-abort-stored-source', { testHost: { synthetic: true,
    afterExternalSource: async () => { sourceEntered.resolve(); await sourceRelease.promise; } } });
  await t.decide('approve');
  const connection = await openTaskMcp({ runtimeRoot: t.host.runtimeRoot, taskId: t.record.delegation_id,
    port: { ...t.port, submitProposal: (identity, payload, signal) => { incomingSignal = signal; return t.port.submitProposal(identity, payload, signal); } } });
  let reopened: TaskMcpConnection | undefined;
  try {
    const controller = new AbortController();
    const pending = fetch(connection.url, { method: 'POST', headers: { authorization: authorization(connection), 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify(message(1, 'ados_submit_proposal', { ...proposalArgs(t.host) })), signal: controller.signal }).catch(() => null);
    await sourceEntered.promise;
    const original = structuredClone(t.host.currentV4().sources[0]!);
    controller.abort(); await until(() => incomingSignal?.aborted === true, 'HTTP abort propagated');
    sourceRelease.resolve(); await pending;
    await until(() => t.host.currentV4().effects.length === 0, 'no admission');
    await connection.close();
    reopened = await openTaskMcp({ runtimeRoot: t.host.runtimeRoot, taskId: t.record.delegation_id, port: t.port });
    const retry = await raw(reopened, message(99, 'ados_submit_proposal', { ...proposalArgs(t.host) }));
    assert.match(retry.body, /recovery_required/);
    assert.deepEqual(t.host.currentV4().sources, [original]);
    assert.equal(t.host.currentV4().effects.length, 0);
    await t.decide('continue');
    await until(() => Boolean(t.host.currentV4().candidate), 'Owner-continued candidate');
    assert.equal(t.host.currentV4().effects.length, 1);
    assert.deepEqual(t.host.currentV4().sources, [original]);
  } finally { sourceRelease.resolve(); await connection.close(); await reopened?.close(); await t.host.close(); }
});
