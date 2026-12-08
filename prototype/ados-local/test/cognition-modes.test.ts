import assert from 'node:assert/strict';
import test from 'node:test';
import { hashCanonical, sha256Text } from '../src/canonical/index.js';
import type { JsonValue } from '../src/types.js';
import type { CognitiveProvider, ProviderCapabilities, ProviderBinding, ProviderTurnResult, ModelTurn, ApprovedTurnContext, RecordedProviderResponse } from '../src/cognition/provider.js';
import { GovernanceCoordinator, type GovernanceModelServices } from '../src/coordinator/governance.js';
import { GovernedTaskApplication } from '../src/application/governed-task.js';
import { authenticateSyntheticController } from '../src/application/owner-context.js';
import { governanceCardDigestV3 } from '../src/governance/v3-types.js';
import { testRuntime } from './governance-support.js';
import { fixtureInput } from './governance-v3-support.js';

type Mode = ProviderCapabilities['structuredOutput'];
/** Deliberately permissive, distinct offline protocol shapes. These are not provider products.
 * The common host, not these fixture decoders, must reject extra action fields. */
function modeFixture(mode: Mode, answer: (context: ApprovedTurnContext) => unknown) {
  const capabilities: ProviderCapabilities = { structuredOutput: mode, nonStreaming: true,
    outputLimit: { supported: true, covers: 'visible_output', nativeParameterRef: 'fixture_visible_limit', separateReasoningBudgetRef: null },
    usageFields: [], reportsRequestId: false, reportsResponseId: false, reportsReturnedModel: false };
  const binding: ProviderBinding = { providerRef: `offline-fixture-${mode}`, requestedModel: 'fixture-model', endpointProfileRef: 'offline-no-network/v1',
    endpoint: 'https://offline-fixture.invalid/generate', adapterVersion: `offline-${mode}/v1`, capabilityDigest: hashCanonical(capabilities as unknown as JsonValue),
    configurationDigest: hashCanonical({ mode, protocol: 'offline fixture only', reportsReturnedModel: false }), compatibleReturnedModels: ['fixture-model'] };
  let sends = 0;
  const provider: CognitiveProvider = {
    describe: () => capabilities,
    encode: (context, selected) => { const body = JSON.stringify({ approved: context, output_mode: mode }); return { endpoint: selected.endpoint, method: 'POST', contentType: 'application/json', body, bodyDigest: sha256Text(body) }; },
    decode: response => {
      const envelope = JSON.parse(response.body.toString('utf8')) as Record<string, unknown>;
      const text = mode === 'native_schema' ? JSON.stringify(envelope.parsed_output) : String(mode === 'json_mode' ? envelope.json_output : envelope.text_output);
      return { status: 'success', failureCode: null, requestId: null, responseId: null, returnedModel: null, finishReason: null,
        rawUsage: null, usage: { inputTokens: null, outputTokens: null, totalTokens: null, cachedInputTokens: null, uncachedInputTokens: null, reasoningTokens: null, cacheSemantics: 'components_of_input' },
        text, textDigest: sha256Text(text), turn: JSON.parse(text) as ModelTurn } satisfies ProviderTurnResult;
    },
  };
  const services: GovernanceModelServices = { provider, sourceKind: 'synthetic_test', credential: () => 'offline-no-network',
    transport: { send: async request => {
      sends++; const context = JSON.parse(request.body).approved as ApprovedTurnContext;
      const value = answer(context);
      const body = Buffer.from(JSON.stringify(mode === 'native_schema' ? { parsed_output: value, status: 'completed' } : mode === 'json_mode' ? { json_output: JSON.stringify(value), done: true } : { text_output: JSON.stringify(value), ended: true }));
      const now = new Date().toISOString();
      return { statusCode: 200, safeHeaders: {}, body, receivedBytes: body.length, complete: true, transportStatus: 'complete', startedAt: now, completedAt: now } satisfies RecordedProviderResponse;
    } },
  };
  return { binding, services, sends: () => sends };
}
async function setup(mode: Mode, answer: (context: ApprovedTurnContext) => unknown) {
  const fixture = modeFixture(mode, answer), testHost = { synthetic: true as const };
  const host = new GovernanceCoordinator({ testHost, runtimeRoot: testRuntime(`mode-${mode}`), modelServices: fixture.services });
  const application = new GovernedTaskApplication(host), owner = authenticateSyntheticController(testHost);
  const record = await application.prepare({ ...fixtureInput(), binding: fixture.binding });
  await application.applyOwnerDecision(owner, application.preview(record.delegation_id, 'approve'), 'Offline interface contract fixture, never Owner acceptance');
  const run = () => application.continueTask(record.delegation_id, host.currentV3().revision, governanceCardDigestV3(host.currentV3()));
  return { host, application, record, fixture, run };
}

for (const mode of ['native_schema', 'json_mode', 'text_only'] as const) {
  test(`P2-17/18 ${mode}: common application rejects extra fields and keeps declared missing identities/usage unknown`, async () => {
    const malicious = await setup(mode, context => ({ kind: 'propose', operation_ref: context.task.operationRefs[0], reason: 'fixture', approved: true }));
    try {
      await malicious.run(); const record = malicious.host.currentV3();
      assert.equal(malicious.fixture.sends(), 1); assert.equal(record.effects.length, 0); assert.equal(record.consumed, 0);
      assert.equal(record.model_calls[0]!.status, 'FAILED'); assert.equal(record.model_calls[0]!.response!.result, null);
    } finally { await malicious.host.close(); }
    const unknown = await setup(mode, () => ({ kind: 'need_input', question: 'Which measurement unit did the source specify?' }));
    try {
      await unknown.run(); const record = unknown.host.currentV3();
      assert.equal(record.model_calls[0]!.status, 'SUCCEEDED'); assert.equal(record.model_calls[0]!.response!.returned_model, null);
      assert.equal(record.model_calls[0]!.response!.usage!.inputTokens, null); assert.equal(record.model_calls[0]!.response!.raw_usage, null);
      assert.equal(record.effects.length, 0); assert.equal(record.candidate, null);
      await unknown.run(); assert.equal(unknown.fixture.sends(), 1);
    } finally { await unknown.host.close(); }
  });
}

test('P2-17 provider-neutral text-only fixture follows the same application, actual worker and explanation coverage', async () => {
  const t = await setup('text_only', context => context.turnKind === 'proposal'
    ? { kind: 'propose', operation_ref: context.task.operationRefs[0], reason: 'One permitted intercept OLS.' }
    : { kind: 'explain', fact_refs: ['analysis.n', 'analysis.slope'], text: 'OFFLINE PROTOCOL FIXTURE: verified row count and slope do not certify instrument conformity.' });
  try {
    await t.run(); const record = t.host.currentV3();
    assert.equal(t.fixture.sends(), 2); assert.ok(record.candidate); assert.equal(record.acceptance, 'OWNER_ACCEPTANCE_PENDING');
    assert.equal(record.effects.length, 1); assert.equal(record.effects[0]!.verification_status, 'PASS'); assert.match(record.effects[0]!.backend_identity!, /^node-child:/);
    assert.equal(record.sources[0]!.source_kind, 'synthetic_test');
    assert.ok(record.model_calls.every(call => call.response!.returned_model === null));
  } finally { await t.host.close(); }
});
