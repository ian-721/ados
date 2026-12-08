import type { JsonValue } from '../types.js';

export type TurnKind = 'proposal' | 'observation';
export interface ProviderCapabilities {
  structuredOutput: 'native_schema' | 'json_mode' | 'text_only';
  nonStreaming: boolean;
  outputLimit: { supported: boolean; covers: 'visible_output' | 'visible_and_reasoning' | 'declared_other'; nativeParameterRef: string; separateReasoningBudgetRef: string | null };
  usageFields: readonly string[];
  reportsRequestId: boolean;
  reportsResponseId: boolean;
  reportsReturnedModel: boolean;
}
export interface ProviderBinding {
  providerRef: string;
  requestedModel: string;
  endpointProfileRef: string;
  endpoint: string;
  adapterVersion: string;
  configurationDigest: string;
  capabilityDigest: string;
  compatibleReturnedModels: readonly string[];
}
export interface ModelCallLimits {
  maxRequestBytes: number;
  maxResponseBytes: number;
  maxOutputTokensPerAttempt: number;
  timeoutMs: number;
}
export const PHASE2_MODEL_LIMITS: Readonly<ModelCallLimits> = Object.freeze({ maxRequestBytes: 64 * 1024, maxResponseBytes: 1024 * 1024, maxOutputTokensPerAttempt: 2048, timeoutMs: 60_000 });
export interface ModelUsePolicy extends ModelCallLimits {
  binding: ProviderBinding;
  contextProfileRef: string;
  promptRef: string;
  responseSchemaRef: string;
  maxAttempts: number;
  outputLimitSemanticsRef: string;
  expiresAt: string;
}
export interface ApprovedTurnContext {
  schemaVersion: 'calibration-summary-and-results/v1';
  turnKind: TurnKind;
  userRequest: string;
  data: { rowCount: number; xRange: readonly [number, number]; yRange: readonly [number, number]; xMeaning: string; yMeaning: string; xUnit: string; yUnit: string; formatCheck: 'PASS'; duplicateXCount: number; duplicateObservationCount: number };
  task: { inputDigest: string; operationRefs: readonly string[]; requirements: readonly string[]; planRevision: number; requirementsRevision: number; controlRevision: number; remainingModelAttempts: number; maxScientificEffects: 1 };
  observation: null | { resultDigest: string; verifierRef: string; status: 'PASS'; facts: readonly ModelFact[] };
}
export interface ModelFact { ref: string; value: number | string | boolean | null }
export interface PreparedProviderRequest {
  endpoint: string;
  method: 'POST';
  contentType: 'application/json';
  /** The exact UTF-8 body handed to transport. Never reserialize it before send. */
  body: string;
  bodyDigest: string;
}
export type TransportStatus = 'complete' | 'response_too_large' | 'aborted' | 'timeout' | 'network_error';
export interface RecordedProviderResponse {
  statusCode: number | null;
  safeHeaders: Readonly<Record<string, string>>;
  /** Full entity bytes when complete=true; otherwise only a bounded partial prefix. */
  body: Buffer;
  complete: boolean;
  receivedBytes: number;
  transportStatus: TransportStatus;
  startedAt: string;
  completedAt: string;
}
export type ProposalTurn = { kind: 'propose'; operation_ref: string; reason: string } | { kind: 'need_input'; question: string } | { kind: 'unsupported'; reason: string } | { kind: 'stop'; reason: string };
export type ObservationTurn = { kind: 'explain'; fact_refs: readonly string[]; text: string } | { kind: 'need_input'; question: string } | { kind: 'stop'; reason: string };
export type ModelTurn = ProposalTurn | ObservationTurn;
export interface NormalizedUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  cachedInputTokens: number | null;
  uncachedInputTokens: number | null;
  reasoningTokens: number | null;
  cacheSemantics: 'components_of_input';
}
export interface ProviderTurnResult {
  status: 'success' | 'failed';
  failureCode: string | null;
  requestId: string | null;
  responseId: string | null;
  returnedModel: string | null;
  finishReason: string | null;
  rawUsage: JsonValue | null;
  usage: NormalizedUsage;
  text: string | null;
  textDigest: string | null;
  turn: ModelTurn | null;
}
/** Both functions are pure. They receive no credential, database, filesystem or worker handle. */
export interface CognitiveProvider {
  describe(binding: ProviderBinding): ProviderCapabilities;
  encode(context: ApprovedTurnContext, binding: ProviderBinding, limits: ModelCallLimits): PreparedProviderRequest;
  decode(response: RecordedProviderResponse, binding: ProviderBinding): ProviderTurnResult;
}
export interface ProviderTransport {
  send(request: PreparedProviderRequest, limits: ModelCallLimits, options: { apiKey: string; signal?: AbortSignal }): Promise<RecordedProviderResponse>;
}
