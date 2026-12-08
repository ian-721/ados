import { hashCanonical } from '../canonical/index.js';
import type { JsonObject, JsonValue } from '../types.js';
import type { GovernanceAuthorityState, GovernanceActionScope } from '../authority/governance.js';
import type { GovernanceEffect, GovernanceLease, GovernanceRestriction } from './storage-types.js';
import type { DeliveryRequirement, OperationV2, ProposalLinkV2, RequirementCoverageV2 } from './v2-types.js';

export const PHASE3_CONTRACT_V4 = {
  id: 'ADOS-GOVERNED-HARNESS-PHASE3', version: '0.1',
  commit: '7a5d466225fd90ba5a6ecf6831d778f5aa7353ca',
  base: 'eabc24ee71a889b0d86187cf83dfc439ca737f95',
  path: 'prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.md',
  digest: 'sha256:007d4beec892d7d619008d9a32a35726111a5aebc984ee65c84efe79ebb8f7e8',
  english_path: 'prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.en.md',
  english_digest: 'sha256:1874adcb2f90ffaed27b2f883f195f65a84e66ae3dd6a69511d8c67963b14708',
} as const;
export const EXTERNAL_ADAPTER_V4 = 'codex-loopback-mcp/v0.4';
export const DISCLOSURE_PROFILE_V4 = 'public-calibration-summary-and-verified-facts/v0.4';
export const EXTERNAL_TOOL_SCHEMAS_V4 = {
  ados_get_task: { type: 'object', properties: {}, additionalProperties: false },
  ados_submit_proposal: { type: 'object', properties: {
    operation_ref: { type: 'string', minLength: 1, maxLength: 256 },
    expected_revision: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
    context_digest: { type: 'string', pattern: '^sha256:[a-f0-9]{64}$' },
    reason: { type: 'string', maxLength: 1024 },
  }, required: ['operation_ref', 'expected_revision', 'context_digest'], additionalProperties: false },
  ados_read_result: { type: 'object', properties: {}, additionalProperties: false },
} as const;
export interface ExternalAccessPolicyV4 {
  readonly adapter_ref: typeof EXTERNAL_ADAPTER_V4;
  readonly tool_schema_digest: string;
  readonly disclosure_profile: typeof DISCLOSURE_PROFILE_V4;
  readonly operation_ref: string;
}
export function externalAccessPolicyV4(operationRef: string): ExternalAccessPolicyV4 {
  return { adapter_ref: EXTERNAL_ADAPTER_V4, tool_schema_digest: hashCanonical(EXTERNAL_TOOL_SCHEMAS_V4 as unknown as JsonValue),
    disclosure_profile: DISCLOSURE_PROFILE_V4, operation_ref: operationRef };
}
export interface RequirementsV4 { readonly schema_version: 'governance-requirements/v0.4'; readonly revision: number; readonly items: readonly DeliveryRequirement[] }
export interface PlanV4 { readonly schema_version: 'governance-plan/v0.4'; readonly revision: number; readonly operation_refs: readonly string[]; readonly source_ref: string }
export interface GovernanceSeedV4 {
  readonly schema_version: 'governance-delegation/v0.4';
  readonly delegation_id: string; readonly goal: string; readonly profile_id: string; readonly profile_version: string;
  readonly profile_digest: string; readonly execution_profile: string; readonly pinned_digest: string;
  readonly trust_profile: 'local-owner-console/v0.1'; readonly subject: string; readonly owner_actor_id: string;
  readonly inputs: JsonObject; readonly output_requirements: readonly string[]; readonly capabilities: readonly OperationV2[];
  readonly requirements: RequirementsV4; readonly plan: PlanV4; readonly proposed_scope: readonly GovernanceActionScope[];
  readonly max_effects: number; readonly scenario: string; readonly synthetic: boolean; readonly external_access: ExternalAccessPolicyV4;
}
export interface ExternalProposalArguments {
  readonly operation_ref: string; readonly expected_revision: number; readonly context_digest: string; readonly reason?: string;
}
export interface ExternalIngressContext {
  readonly activation_id: string; readonly adapter_ref: string;
  readonly native_call_id: string | null; readonly native_thread_id: string | null; readonly native_session_id: string | null;
  readonly protocol_request_id: string | number | null;
  readonly received_metadata: JsonObject;
}
export interface ExternalSourceV4 extends ExternalIngressContext {
  readonly schema_version: 'governance-external-source/v0.4'; readonly source_record_id: string; readonly delegation_id: string;
  readonly authenticated_subject: string; readonly source_kind: 'external_harness' | 'synthetic_test';
  readonly raw_payload: string; readonly raw_payload_digest: string; readonly created_at: string;
  readonly context: { readonly revision: number; readonly semantic_digest: string };
}
interface DecisionBaseV4 { readonly expected_revision: number; readonly card_digest: string }
export type GovernanceDecisionV4 = DecisionBaseV4 & (
  | { readonly action: 'APPROVE' | 'PAUSE' | 'RESUME' | 'CANCEL'; readonly payload: Record<string, never> }
  | { readonly action: 'CONTINUE'; readonly payload: { readonly source_record_id: string | null; readonly effect_id: string | null; readonly context_digest: string } }
  | { readonly action: 'RESTRICT_PERMISSION'; readonly payload: { readonly permission: GovernanceRestriction } }
  | { readonly action: 'REVISE_REQUIREMENTS'; readonly payload: { readonly requirements: RequirementsV4 } }
  | { readonly action: 'APPLY_CHANGE'; readonly payload: { readonly permission: GovernanceRestriction; readonly requirements: RequirementsV4 } }
  | { readonly action: 'ACCEPT' | 'REJECT'; readonly payload: { readonly candidate_digest: string; readonly requirements_revision: number } }
);
export interface GovernanceReceiptV4 {
  readonly schema_version: 'governance-receipt/v0.4'; readonly receipt_id: string; readonly delegation_id: string;
  readonly actor_id: string; readonly controller_id: 'local-owner-console/v0.1' | 'synthetic-test-controller/v0.1';
  readonly authn_method: 'os_user_presence' | 'synthetic'; readonly decision: GovernanceDecisionV4;
  readonly decision_digest: string; readonly issued_at: string; readonly reason: string;
}
export interface ScientificFactsV4 {
  readonly n: number; readonly intercept: number; readonly slope: number; readonly SSE: number;
  readonly residual_standard_deviation: number; readonly R2: number | null;
  readonly R2_status: 'defined' | 'not_defined_constant_y'; readonly warnings: readonly string[];
}
export interface ResultReceiptV4 {
  readonly schema_version: 'governance-result/v0.4'; readonly delegation_id: string; readonly source_record_id: string;
  readonly source_digest: string; readonly operation_ref: string; readonly action_digest: string; readonly effect_id: string;
  readonly input_digest: string; readonly verifier_ref: string; readonly observation_digest: string;
  readonly facts: ScientificFactsV4;
  readonly artifacts: readonly { readonly kind: string; readonly artifact_ref: string; readonly digest: string }[];
  readonly digest: string;
}
export interface GovernanceCandidateV4 {
  readonly schema_version: 'governance-candidate/v0.4'; readonly requirements_revision: number; readonly requirements_digest: string;
  readonly pinned_digest: string; readonly profile_digest: string; readonly input_digest: string;
  readonly coverage: readonly RequirementCoverageV2[]; readonly effect_ids: readonly string[];
  readonly artifacts: readonly { readonly path: string; readonly digest: string }[];
  readonly result: ResultReceiptV4; readonly summary: JsonObject; readonly digest: string;
}
export interface GovernanceRecordV4 extends GovernanceAuthorityState {
  readonly schema_version: 'governance-delegation/v0.4'; readonly seed: GovernanceSeedV4;
  readonly requirements_revision: number; readonly requirements: RequirementsV4; readonly plan: PlanV4;
  readonly sources: readonly ExternalSourceV4[]; readonly proposal_links: readonly ProposalLinkV2[];
  readonly current_scope: readonly GovernanceActionScope[]; readonly current_max_effects: number; readonly effects: readonly GovernanceEffect[];
  readonly receipts: readonly GovernanceReceiptV4[]; readonly lease: GovernanceLease; readonly candidate: GovernanceCandidateV4 | null;
  readonly acceptance: 'OWNER_ACCEPTANCE_PENDING' | 'ACCEPTED' | 'REJECTED'; readonly last_seen_ms: number;
  readonly updated_at: string; readonly last_event_seq: number; readonly last_event_hash: string;
}
export function semanticContextDigestV4(record: GovernanceRecordV4): string {
  return hashCanonical({ input_digest: record.seed.inputs.input_digest!, metadata: record.seed.inputs.metadata!,
    operations: record.seed.capabilities as unknown as JsonValue, requirements: record.requirements as unknown as JsonValue,
    plan: record.plan as unknown as JsonValue, profile_digest: record.seed.profile_digest, pinned_digest: record.seed.pinned_digest,
    external_access: record.seed.external_access as unknown as JsonValue });
}
export function governanceCardDigestV4(record: GovernanceRecordV4): string {
  return hashCanonical({ seed: record.seed as unknown as JsonValue, revision: record.revision, requirements: record.requirements as unknown as JsonValue,
    plan: record.plan as unknown as JsonValue, control_state: record.control_state, current_scope: record.current_scope as unknown as JsonValue,
    max_effects: record.current_max_effects, grant: record.grant as unknown as JsonValue, consumed: record.consumed,
    sources: record.sources as unknown as JsonValue, proposal_links: record.proposal_links as unknown as JsonValue,
    candidate_digest: record.candidate?.digest ?? null });
}
export function governanceDecisionDigestV4(value: GovernanceDecisionV4): string { return hashCanonical(value as unknown as JsonValue); }
export function governanceCandidateDigestV4(value: Omit<GovernanceCandidateV4, 'digest'>): string { return hashCanonical(value as unknown as JsonValue); }
export function nativeInvocationKeyV4(value: ExternalIngressContext): string | null {
  return value.native_call_id === null ? null : hashCanonical({ activation_id: value.activation_id,
    native_session_id: value.native_session_id, native_thread_id: value.native_thread_id, native_call_id: value.native_call_id });
}
