import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server, type RequestListener } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { sha256Text } from '../src/canonical/index.js';
import { buildApprovedTurnContext } from '../src/cognition/context.js';
import { parseModelTurn, validateTurnReferences } from '../src/cognition/turn-wire.js';
import { DeepSeekProvider, createDeepSeekBinding, normalizeDeepSeekUsage } from '../src/cognition/providers/deepseek.js';
import { HttpProviderTransport, savePreparedRequest, saveRecordedResponse } from '../src/cognition/transport.js';
import { PHASE2_MODEL_LIMITS, type ApprovedTurnContext, type PreparedProviderRequest, type RecordedProviderResponse } from '../src/cognition/provider.js';

const provider = new DeepSeekProvider();
const binding = createDeepSeekBinding();
function context(): ApprovedTurnContext {
  return { schemaVersion: 'calibration-summary-and-results/v1', turnKind: 'proposal', userRequest: '对公开测量数据做带截距 OLS，保留所有观测。',
    data: { rowCount: 36, xRange: [0.2, 999], yRange: [0.1, 998.5], xMeaning: 'NIST measurement', yMeaning: 'Customer measurement', xUnit: '来源未说明', yUnit: '来源未说明', formatCheck: 'PASS', duplicateXCount: 1, duplicateObservationCount: 0 },
    task: { inputDigest: sha256Text('selected bytes'), operationRefs: ['calibration:ols/v1'], requirements: ['OLS with intercept and residuals'], planRevision: 1, requirementsRevision: 1, controlRevision: 2, remainingModelAttempts: 4, maxScientificEffects: 1 }, observation: null };
}
function response(content = '{"kind":"propose","operation_ref":"calibration:ols/v1","reason":"Supported finite OLS"}', overrides: Record<string, unknown> = {}): RecordedProviderResponse {
  const body = Buffer.from(JSON.stringify({ id: 'chatcmpl-offline-fixture', model: 'deepseek-flash', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }], usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120, prompt_cache_hit_tokens: 60, prompt_cache_miss_tokens: 40 }, ...overrides }));
  return { statusCode: 200, safeHeaders: { 'x-request-id': 'offline-fixture' }, body, complete: true, receivedBytes: body.length, transportStatus: 'complete', startedAt: '2026-12-04T01:00:00.000Z', completedAt: '2026-12-04T01:00:01.000Z' };
}
async function localServer(listener: RequestListener): Promise<{ server: Server; endpoint: string }> {
  const server = createServer(listener);
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const address = server.address(); assert.ok(address && typeof address === 'object');
  return { server, endpoint: `http://127.0.0.1:${address.port}/chat/completions` };
}
function request(endpoint: string): PreparedProviderRequest {
  const body = '{"task":"公开数据","literal":"\\u0061"}';
  return { endpoint, method: 'POST', contentType: 'application/json', body, bodyDigest: sha256Text(body) };
}

test('P2-09 encoding uses only the explicit whitelist and frozen DeepSeek settings', () => {
  const contaminated = { ...context(), privateFile: 'PRIVATE', env: { SECRET: 'DO_NOT_SEND' }, credentials: 'DO_NOT_SEND' };
  const approved = buildApprovedTurnContext(contaminated);
  const prepared = provider.encode(approved, binding, PHASE2_MODEL_LIMITS);
  assert.equal(prepared.bodyDigest, sha256Text(Buffer.from(prepared.body)));
  assert.ok(!prepared.body.includes('DO_NOT_SEND')); assert.ok(!prepared.body.includes('PRIVATE'));
  assert.ok(!prepared.body.includes(binding.endpoint));
  const body = JSON.parse(prepared.body);
  assert.deepEqual(body.thinking, { type: 'disabled' }); assert.equal(body.stream, false); assert.equal(body.max_tokens, 2048);
  assert.deepEqual(body.response_format, { type: 'json_object' }); assert.ok(!Object.hasOwn(body, 'tools'));
  assert.deepEqual(Object.keys(body).sort(), ['max_tokens', 'messages', 'model', 'response_format', 'stream', 'thinking']);
  assert.throws(() => buildApprovedTurnContext({ ...context(), userRequest: 'x'.repeat(8193) }));
  assert.throws(() => buildApprovedTurnContext({ ...context(), turnKind: 'observation' }));
});

test('P2-08/P2-11 one strict parser rejects extra fields, duplicate keys, code, fences and multi-object output', () => {
  for (const raw of [
    '{"kind":"propose","operation_ref":"calibration:ols/v1","reason":"ok","approved":true}',
    '{"kind":"propose","kind":"stop","operation_ref":"calibration:ols/v1","reason":"ok"}',
    '{"kind":"propose","operation_ref":"calibration:ols/v1","reason":"ok","shell":"calc"}',
    '{"kind":"propose","operation_ref":"calibration:ols/v1","reason":"ok","path":"C:/secret"}',
    '```json\n{"kind":"stop","reason":"ok"}\n```', '{"kind":"stop","reason":"ok"} {"kind":"stop","reason":"ok"}',
    '{"kind":"grant","reason":"ok"}', '{"kind":"stop","reason":""}', '{"kind":"stop","reason":"\\ud800"}',
    '{"kind":"explain","fact_refs":[],"text":"ok"}', '{"kind":"explain","fact_refs":["n","n"],"text":"ok"}',
  ]) assert.throws(() => parseModelTurn(raw), raw);
  assert.throws(() => parseModelTurn('x'.repeat(16 * 1024 + 1)));
  assert.throws(() => validateTurnReferences({ kind: 'propose', operation_ref: 'shell', reason: 'ok' }, 'proposal', ['calibration:ols/v1'], []));
  assert.throws(() => validateTurnReferences({ kind: 'explain', fact_refs: ['invented'], text: 'ok' }, 'observation', [], ['n']));
  assert.throws(() => parseModelTurn('{"kind":"explain","fact_refs":["n"],"text":"ok"}', 'proposal'));
});

test('P2-11/P2-18 DeepSeek preserves response provenance and rejects failed/unknown outcomes', () => {
  const valid = provider.decode(response(), binding);
  assert.equal(valid.status, 'success'); assert.equal(valid.turn?.kind, 'propose'); assert.equal(valid.responseId, 'chatcmpl-offline-fixture');
  assert.equal(valid.requestId, 'offline-fixture'); assert.equal(valid.textDigest, sha256Text(valid.text!));
  for (const finish_reason of ['length', 'tool_calls', 'content_filter', 'insufficient_system_resource', 'future_unknown']) {
    const failed = provider.decode(response('', { choices: [{ finish_reason, message: { role: 'assistant', content: '{}' } }] }), binding);
    assert.equal(failed.status, 'failed'); assert.equal(failed.finishReason, finish_reason); assert.equal(failed.turn, null);
  }
  for (const content of ['', '   ', 'not-json', '{}', '{"kind":"stop","reason":"ok","reason":"repeated"}', 'x'.repeat(16385)]) assert.equal(provider.decode(response(content), binding).status, 'failed');
  for (const message of [{ refusal: 'policy', content: '{}' }, { tool_calls: [{}], content: '{}' }, { reasoning_content: 'unrequested reasoning', content: '{}' }]) {
    assert.equal(provider.decode(response('', { choices: [{ finish_reason: 'stop', message: { role: 'assistant', ...message } }] }), binding).status, 'failed');
  }
  assert.equal(provider.decode({ ...response(), statusCode: 429 }, binding).failureCode, 'HTTP_ERROR:429');
  assert.equal(provider.decode({ ...response(), complete: false }, binding).failureCode, 'INCOMPLETE_PROVIDER_RESPONSE');
  assert.equal(provider.decode(response(undefined, { model: 'unapproved-model' }), binding).failureCode, 'RETURNED_MODEL_MISMATCH');
  assert.equal(provider.decode(response(undefined, { model: null }), binding).failureCode, 'RETURNED_MODEL_MISMATCH');
  const alias = createDeepSeekBinding({ compatibleReturnedModels: ['deepseek-flash', 'DeepSeek-V4.1-Flash-1017'] });
  assert.equal(provider.decode(response(undefined, { model: 'DeepSeek-V4.1-Flash-1017' }), alias).status, 'success');
  assert.notEqual(alias.configurationDigest, binding.configurationDigest);
  assert.throws(() => provider.encode(context(), { ...binding, requestedModel: 'another-model' }, PHASE2_MODEL_LIMITS));
  assert.throws(() => provider.encode(context(), { ...binding, endpoint: 'https://another.invalid/chat/completions' }, PHASE2_MODEL_LIMITS));
  assert.throws(() => provider.describe({ ...binding, capabilityDigest: sha256Text('other') }));
});

test('P2-17 usage stays unknown when missing and cache tokens are not counted twice', () => {
  const usage = provider.decode(response(), binding).usage;
  assert.deepEqual(usage, { inputTokens: 100, outputTokens: 20, totalTokens: 120, cachedInputTokens: 60, uncachedInputTokens: 40, reasoningTokens: null, cacheSemantics: 'components_of_input' });
  assert.equal(provider.decode(response(undefined, { usage: null }), binding).usage.inputTokens, null);
  assert.equal(provider.decode(response(undefined, { usage: {} }), binding).usage.totalTokens, null);
  for (const bad of [{ prompt_tokens: -1 }, { prompt_tokens: 100, prompt_cache_hit_tokens: 90, prompt_cache_miss_tokens: 90 }, { prompt_tokens: 1, completion_tokens: 2, total_tokens: 99 }, { completion_tokens: 2049 }, { completion_tokens_details: { reasoning_tokens: 1 } }]) {
    assert.throws(() => normalizeDeepSeekUsage(bad)); assert.equal(provider.decode(response(undefined, { usage: bad }), binding).status, 'failed');
  }
});

test('P2-09/P2-12 actual HTTP entity bytes equal saved request; redirects are not followed; credentials are never saved', async () => {
  let sends = 0; let actual = Buffer.alloc(0); let authorization = '';
  const { server, endpoint } = await localServer((req, res) => {
    sends++; authorization = req.headers.authorization ?? ''; const chunks: Buffer[] = [];
    req.on('data', chunk => chunks.push(chunk)); req.on('end', () => { actual = Buffer.concat(chunks); res.writeHead(307, { location: '/do-not-follow', 'x-request-id': 'safe-id', 'set-cookie': 'private_cookie' }); res.end('redirect'); });
  });
  const directory = mkdtempSync(join(tmpdir(), 'ados-cognition-'));
  try {
    const prepared = request(endpoint);
    const evidence = savePreparedRequest(directory, 'call-offline', prepared);
    const recorded = await new HttpProviderTransport({ allowLoopbackHttpForTests: true }).send(prepared, PHASE2_MODEL_LIMITS, { apiKey: 'offline-test-only' });
    const saved = saveRecordedResponse(directory, 'call-offline', recorded);
    assert.equal(sends, 1); assert.equal(recorded.statusCode, 307); assert.equal(recorded.complete, true);
    assert.deepEqual(actual, readFileSync(evidence.bodyRef)); assert.equal(authorization, 'Bearer offline-test-only');
    assert.equal(saved.bodyDigest, sha256Text('redirect')); assert.equal(saved.prefixDigest, null);
    assert.ok(!readFileSync(evidence.bodyRef, 'utf8').includes('offline-test-only'));
    assert.ok(!JSON.stringify(recorded.safeHeaders).includes('private_cookie'));
    assert.equal(provider.decode(recorded, binding).status, 'failed');
  } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); rmSync(directory, { recursive: true, force: true }); }
});

test('P2-12 response caps preserve bounded partial evidence without a full digest', async () => {
  const { server, endpoint } = await localServer((_req, res) => { res.writeHead(200); res.end('z'.repeat(4096)); });
  const directory = mkdtempSync(join(tmpdir(), 'ados-cognition-partial-'));
  try {
    const recorded = await new HttpProviderTransport({ allowLoopbackHttpForTests: true }).send(request(endpoint), { ...PHASE2_MODEL_LIMITS, maxResponseBytes: 128 }, { apiKey: 'offline' });
    assert.equal(recorded.complete, false); assert.equal(recorded.transportStatus, 'response_too_large'); assert.equal(recorded.body.length, 128); assert.ok(recorded.receivedBytes > 128);
    const evidence = saveRecordedResponse(directory, 'partial', recorded);
    assert.equal(evidence.bodyDigest, null); assert.equal(evidence.prefixDigest, sha256Text('z'.repeat(128))); assert.match(evidence.bodyRef, /response\.partial$/);
    assert.equal(provider.decode(recorded, binding).failureCode, 'INCOMPLETE_PROVIDER_RESPONSE');
  } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); rmSync(directory, { recursive: true, force: true }); }
});

test('P2-12/P2-13 timeout, abort and interrupted body never retry or become complete', async () => {
  let sends = 0;
  const { server, endpoint } = await localServer((_req, res) => { sends++; res.writeHead(200, { 'content-length': '1000' }); res.write('prefix'); });
  const transport = new HttpProviderTransport({ allowLoopbackHttpForTests: true });
  try {
    const timed = await transport.send(request(endpoint), { ...PHASE2_MODEL_LIMITS, timeoutMs: 30 }, { apiKey: 'offline' });
    assert.equal(timed.transportStatus, 'timeout'); assert.equal(timed.complete, false); assert.equal(timed.body.toString(), 'prefix'); assert.equal(sends, 1);
    const controller = new AbortController(); const pending = transport.send(request(endpoint), PHASE2_MODEL_LIMITS, { apiKey: 'offline', signal: controller.signal });
    setTimeout(() => controller.abort(), 30); const aborted = await pending;
    assert.equal(aborted.transportStatus, 'aborted'); assert.equal(aborted.complete, false); assert.equal(sends, 2);
    const before = sends; const already = AbortSignal.abort();
    assert.equal((await transport.send(request(endpoint), PHASE2_MODEL_LIMITS, { apiKey: 'offline', signal: already })).transportStatus, 'aborted'); assert.equal(sends, before);
  } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
});

test('transport rejects untrusted URL forms and changed bytes before a request', () => {
  const transport = new HttpProviderTransport();
  for (const url of ['http://example.com/chat/completions', 'https://user:password@example.com/chat/completions', 'https://example.com/chat?key=value', 'https://example.com/chat#fragment']) assert.throws(() => transport.send(request(url), PHASE2_MODEL_LIMITS, { apiKey: 'offline' }));
  assert.throws(() => transport.send({ ...request('https://example.com/chat'), bodyDigest: sha256Text('changed') }, PHASE2_MODEL_LIMITS, { apiKey: 'offline' }));
  assert.throws(() => transport.send(request('https://example.com/chat'), PHASE2_MODEL_LIMITS, { apiKey: 'bad\nheader' }));
});

test('P2-12 an interrupted HTTP entity is retained as partial and is never decoded as success', async () => {
  let sends = 0;
  const { server, endpoint } = await localServer((_req, res) => {
    sends++; res.writeHead(200, { 'content-length': '1000' }); res.flushHeaders(); res.write('prefix');
    setTimeout(() => res.destroy(), 15);
  });
  try {
    const recorded = await new HttpProviderTransport({ allowLoopbackHttpForTests: true }).send(request(endpoint), PHASE2_MODEL_LIMITS, { apiKey: 'offline' });
    assert.equal(recorded.transportStatus, 'network_error'); assert.equal(recorded.complete, false); assert.equal(sends, 1);
    assert.ok(recorded.body.length <= 6); assert.equal(recorded.receivedBytes, recorded.body.length);
    assert.equal(provider.decode(recorded, binding).failureCode, 'INCOMPLETE_PROVIDER_RESPONSE');
  } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
});
