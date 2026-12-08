import { parseStrictJson } from '../../authority/wire.js';
import { hashCanonical, sha256Text } from '../../canonical/index.js';
import type { JsonValue } from '../../types.js';
import { buildApprovedTurnContext, modelSystemPrompt } from '../context.js';
import { parseModelTurn } from '../turn-wire.js';
import { validateProviderEndpoint, validateModelCallLimits } from '../validation.js';
import { PHASE2_MODEL_LIMITS, type ApprovedTurnContext, type CognitiveProvider, type ModelCallLimits, type NormalizedUsage, type PreparedProviderRequest, type ProviderBinding, type ProviderCapabilities, type ProviderTurnResult, type RecordedProviderResponse } from '../provider.js';

export const DEEPSEEK_ADAPTER_VERSION = 'deepseek-chat-json/v0.3';
export const DEEPSEEK_CAPABILITIES: Readonly<ProviderCapabilities> = Object.freeze({
  structuredOutput: 'json_mode', nonStreaming: true,
  outputLimit: Object.freeze({ supported: true, covers: 'visible_output', nativeParameterRef: 'max_tokens;thinking=disabled', separateReasoningBudgetRef: null }),
  usageFields: Object.freeze(['prompt_tokens', 'completion_tokens', 'total_tokens', 'prompt_cache_hit_tokens', 'prompt_cache_miss_tokens', 'completion_tokens_details.reasoning_tokens']),
  reportsRequestId: false, reportsResponseId: true, reportsReturnedModel: true,
});
const capabilitiesDigest = hashCanonical(DEEPSEEK_CAPABILITIES as unknown as JsonValue);
function configuration(binding: Omit<ProviderBinding, 'configurationDigest'>): JsonValue {
  return { providerRef: binding.providerRef, requestedModel: binding.requestedModel, endpointProfileRef: binding.endpointProfileRef,
    endpoint: binding.endpoint, adapterVersion: binding.adapterVersion, capabilityDigest: binding.capabilityDigest,
    compatibleReturnedModels: [...binding.compatibleReturnedModels], stream: false, thinking: { type: 'disabled' }, response_format: { type: 'json_object' },
    max_tokens: 2048, tools: 'omitted', redirect: 'error', retry: 'disabled' };
}
export function createDeepSeekBinding(options: { endpoint?: string; requestedModel?: string; compatibleReturnedModels?: readonly string[]; endpointProfileRef?: string } = {}): ProviderBinding {
  const endpoint = options.endpoint ?? 'https://api.deepseek.com/chat/completions';
  validateProviderEndpoint(endpoint);
  const requestedModel = options.requestedModel ?? 'deepseek-flash';
  const binding = { providerRef: 'deepseek', requestedModel, endpointProfileRef: options.endpointProfileRef ?? 'deepseek-official-chat-completions/v1', endpoint,
    adapterVersion: DEEPSEEK_ADAPTER_VERSION, capabilityDigest: capabilitiesDigest, compatibleReturnedModels: [...(options.compatibleReturnedModels ?? [requestedModel])] };
  const complete = { ...binding, configurationDigest: hashCanonical(configuration(binding)) };
  validateDeepSeekBinding(complete);
  return complete;
}
export function validateDeepSeekBinding(binding: ProviderBinding): void {
  validateProviderEndpoint(binding.endpoint);
  if (binding.providerRef !== 'deepseek' || binding.adapterVersion !== DEEPSEEK_ADAPTER_VERSION || binding.capabilityDigest !== capabilitiesDigest || binding.configurationDigest !== hashCanonical(configuration(binding))) throw new Error('PROVIDER_BINDING_MISMATCH');
  if (!/^[A-Za-z0-9._/-]{1,128}$/.test(binding.requestedModel) || binding.endpointProfileRef.length < 1 || binding.endpointProfileRef.length > 256 || binding.compatibleReturnedModels.length < 1 || binding.compatibleReturnedModels.length > 16 || new Set(binding.compatibleReturnedModels).size !== binding.compatibleReturnedModels.length || binding.compatibleReturnedModels.some(model => !/^[A-Za-z0-9._/-]{1,128}$/.test(model))) throw new Error('INVALID_PROVIDER_BINDING');
}
export function unknownUsage(): NormalizedUsage {
  return { inputTokens: null, outputTokens: null, totalTokens: null, cachedInputTokens: null, uncachedInputTokens: null, reasoningTokens: null, cacheSemantics: 'components_of_input' };
}
function object(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function safeIdentity(value: unknown): string | null { return typeof value === 'string' && /^[\x20-\x7e]{1,256}$/.test(value) ? value : null; }
function token(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw new Error('INVALID_PROVIDER_USAGE');
  return value as number;
}
export function normalizeDeepSeekUsage(value: unknown): NormalizedUsage {
  if (value === undefined || value === null) return unknownUsage();
  if (!object(value)) throw new Error('INVALID_PROVIDER_USAGE');
  const details = value.completion_tokens_details;
  if (details !== undefined && details !== null && !object(details)) throw new Error('INVALID_PROVIDER_USAGE');
  const usage: NormalizedUsage = { inputTokens: token(value.prompt_tokens), outputTokens: token(value.completion_tokens), totalTokens: token(value.total_tokens),
    cachedInputTokens: token(value.prompt_cache_hit_tokens), uncachedInputTokens: token(value.prompt_cache_miss_tokens), reasoningTokens: token(object(details) ? details.reasoning_tokens : undefined), cacheSemantics: 'components_of_input' };
  if (usage.inputTokens !== null) {
    if ((usage.cachedInputTokens !== null && usage.cachedInputTokens > usage.inputTokens) || (usage.uncachedInputTokens !== null && usage.uncachedInputTokens > usage.inputTokens) ||
      (usage.cachedInputTokens !== null && usage.uncachedInputTokens !== null && usage.cachedInputTokens + usage.uncachedInputTokens !== usage.inputTokens)) throw new Error('INVALID_PROVIDER_USAGE:input components');
  }
  if (usage.inputTokens !== null && usage.outputTokens !== null && usage.totalTokens !== null && usage.inputTokens + usage.outputTokens !== usage.totalTokens) throw new Error('INVALID_PROVIDER_USAGE:total');
  if (usage.reasoningTokens !== null && usage.reasoningTokens !== 0) throw new Error('UNEXPECTED_REASONING_USAGE');
  if (usage.outputTokens !== null && usage.outputTokens > 2048) throw new Error('OUTPUT_LIMIT_EXCEEDED');
  return usage;
}

export class DeepSeekProvider implements CognitiveProvider {
  describe(binding: ProviderBinding): ProviderCapabilities { validateDeepSeekBinding(binding); return structuredClone(DEEPSEEK_CAPABILITIES); }
  encode(context: ApprovedTurnContext, binding: ProviderBinding, limits: ModelCallLimits): PreparedProviderRequest {
    validateDeepSeekBinding(binding); validateModelCallLimits(limits);
    if (limits.maxOutputTokensPerAttempt !== 2048) throw new Error('PROVIDER_BINDING_MISMATCH:output limit');
    const approved = buildApprovedTurnContext(context);
    const body = JSON.stringify({ model: binding.requestedModel, messages: [{ role: 'system', content: modelSystemPrompt(approved.turnKind) }, { role: 'user', content: JSON.stringify(approved) }],
      stream: false, thinking: { type: 'disabled' }, response_format: { type: 'json_object' }, max_tokens: limits.maxOutputTokensPerAttempt });
    if (Buffer.byteLength(body, 'utf8') > limits.maxRequestBytes) throw new Error('MODEL_REQUEST_TOO_LARGE');
    return { endpoint: binding.endpoint, method: 'POST', contentType: 'application/json', body, bodyDigest: sha256Text(body) };
  }
  decode(response: RecordedProviderResponse, binding: ProviderBinding): ProviderTurnResult {
    validateDeepSeekBinding(binding);
    const result: ProviderTurnResult = { status: 'failed', failureCode: null, requestId: safeIdentity(response.safeHeaders['x-request-id'] ?? response.safeHeaders['request-id']), responseId: null, returnedModel: null, finishReason: null, rawUsage: null, usage: unknownUsage(), text: null, textDigest: null, turn: null };
    const fail = (code: string): ProviderTurnResult => ({ ...result, status: 'failed', failureCode: code, turn: null });
    if (!response.complete || response.transportStatus !== 'complete' || response.body.byteLength > PHASE2_MODEL_LIMITS.maxResponseBytes || response.body.byteLength !== response.receivedBytes) return fail('INCOMPLETE_PROVIDER_RESPONSE');
    if (response.statusCode === null || response.statusCode < 200 || response.statusCode >= 300) return fail(`HTTP_ERROR:${response.statusCode ?? 'unknown'}`);
    try {
      const raw = new TextDecoder('utf-8', { fatal: true }).decode(response.body);
      const value = parseStrictJson(raw);
      if (!object(value)) return fail('INVALID_PROVIDER_ENVELOPE');
      result.responseId = safeIdentity(value.id); result.returnedModel = safeIdentity(value.model);
      result.rawUsage = (value.usage ?? null) as JsonValue | null;
      if (Array.isArray(value.choices) && value.choices.length === 1 && object(value.choices[0])) result.finishReason = safeIdentity(value.choices[0].finish_reason);
      result.usage = normalizeDeepSeekUsage(value.usage);
      if (result.returnedModel === null || !binding.compatibleReturnedModels.includes(result.returnedModel)) return fail('RETURNED_MODEL_MISMATCH');
      if (result.responseId === null || !Array.isArray(value.choices) || value.choices.length !== 1 || !object(value.choices[0])) return fail('INVALID_PROVIDER_ENVELOPE');
      const choice = value.choices[0]; result.finishReason = safeIdentity(choice.finish_reason);
      if (!object(choice.message)) return fail('INVALID_PROVIDER_MESSAGE');
      const message = choice.message;
      if (typeof message.content === 'string') {
        if (Buffer.byteLength(message.content, 'utf8') > 16 * 1024) return fail('MODEL_TEXT_TOO_LARGE');
        result.text = message.content; result.textDigest = sha256Text(message.content);
      }
      if (result.finishReason !== 'stop') return fail('UNSUCCESSFUL_FINISH_REASON');
      if (message.role !== 'assistant' || (message.refusal !== undefined && message.refusal !== null && message.refusal !== '') || (message.tool_calls !== undefined && message.tool_calls !== null && (!Array.isArray(message.tool_calls) || message.tool_calls.length > 0)) || (message.server_tool_calls !== undefined && message.server_tool_calls !== null && (!Array.isArray(message.server_tool_calls) || message.server_tool_calls.length > 0))) return fail('UNSUPPORTED_PROVIDER_RESPONSE');
      if (message.reasoning_content !== undefined && message.reasoning_content !== null && message.reasoning_content !== '') return fail('UNEXPECTED_REASONING_CONTENT');
      if (result.text === null || result.text.trim() === '') return fail('EMPTY_MODEL_TEXT');
      result.turn = parseModelTurn(result.text);
      return { ...result, status: 'success', failureCode: null };
    } catch (error) {
      // Never echo a provider body or possible secret in a parse error.
      const code = error instanceof Error && /^(INVALID_PROVIDER_USAGE|UNEXPECTED_REASONING_USAGE|OUTPUT_LIMIT_EXCEEDED)/.test(error.message) ? error.message : 'INVALID_PROVIDER_JSON_OR_TURN';
      return fail(code);
    }
  }
}
