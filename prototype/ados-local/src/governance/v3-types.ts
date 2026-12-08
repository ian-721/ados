import { hashCanonical } from '../canonical/index.js';
import type { JsonObject, JsonValue } from '../types.js';
import type { GovernanceActionScope, GovernanceAuthorityState } from '../authority/governance.js';
import type { GovernanceEffect, GovernanceLease, GovernanceRestriction } from './storage-types.js';
import type { DeliveryRequirement, OperationV2, ProposalLinkV2, RequirementCoverageV2 } from './v2-types.js';
import type { ProviderBinding } from '../cognition/provider.js';

export const PHASE2_CONTRACT_V3 = {
  id: 'ADOS-GOVERNED-REAL-WORK-PHASE2', version: '0.2',
  commit: 'df2b80466c95f1d59b0cda8b418b881db4d77a9c',
  digest: 'sha256:f646dca488485b8ebd2aab6ebbc1f8939ec8487cc628eacc1acd6a4c9b42dc3a',
  base: 'c5078830ec0cca1b22b3b84da04ba4a25f487059',
  path: 'prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md',
} as const;
export type OperationV3 = OperationV2;
export interface RequirementsV3 { readonly schema_version:'governance-requirements/v0.3'; readonly revision:number; readonly items:readonly DeliveryRequirement[] }
export interface PlanV3 { readonly schema_version:'governance-plan/v0.3'; readonly revision:number; readonly operation_refs:readonly string[]; readonly source_ref:string }
export interface ModelUsePolicyV3 {
  readonly binding:ProviderBinding;
  readonly contextProfileRef:string;
  readonly promptRef:string;
  readonly responseSchemaRef:string;
  readonly maxAttempts:number;
  readonly maxRequestBytes:number;
  readonly maxResponseBytes:number;
  readonly maxOutputTokensPerAttempt:number;
  readonly outputLimitSemanticsRef:string;
  readonly timeoutMs:number;
  readonly expiresAt:string;
}
export interface GovernanceSeedV3 {
  readonly schema_version:'governance-delegation/v0.3';
  readonly delegation_id:string; readonly goal:string; readonly profile_id:string; readonly profile_version:string;
  readonly profile_digest:string; readonly execution_profile:string; readonly pinned_digest:string;
  readonly trust_profile:'local-owner-console/v0.1'; readonly subject:string; readonly owner_actor_id:string;
  readonly inputs:JsonObject; readonly output_requirements:readonly string[]; readonly capabilities:readonly OperationV3[];
  readonly requirements:RequirementsV3; readonly plan:PlanV3; readonly proposed_scope:readonly GovernanceActionScope[];
  readonly max_effects:number; readonly scenario:string; readonly synthetic:boolean; readonly model_policy:ModelUsePolicyV3;
}
interface DecisionBaseV3 { readonly expected_revision:number; readonly card_digest:string }
export type GovernanceDecisionV3 = DecisionBaseV3 & (
  | {readonly action:'APPROVE'|'PAUSE'|'RESUME'|'CANCEL';readonly payload:Record<string,never>}
  | {readonly action:'RESTRICT_PERMISSION';readonly payload:{readonly permission:GovernanceRestriction}}
  | {readonly action:'REVISE_REQUIREMENTS';readonly payload:{readonly requirements:RequirementsV3}}
  | {readonly action:'APPLY_CHANGE';readonly payload:{readonly permission:GovernanceRestriction;readonly requirements:RequirementsV3}}
  | {readonly action:'ACCEPT'|'REJECT';readonly payload:{readonly candidate_digest:string;readonly requirements_revision:number}}
);
export interface GovernanceReceiptV3 {
  readonly schema_version:'governance-receipt/v0.3'; readonly receipt_id:string; readonly delegation_id:string;
  readonly actor_id:string; readonly controller_id:'local-owner-console/v0.1'|'synthetic-test-controller/v0.1';
  readonly authn_method:'os_user_presence'|'synthetic'; readonly decision:GovernanceDecisionV3;
  readonly decision_digest:string; readonly issued_at:string; readonly reason:string;
}
export interface ModelContextIdentityV3 {
  readonly revision:number; readonly plan_revision:number; readonly requirements_revision:number;
  readonly input_digest:string; readonly observation_digest:string|null; readonly policy_digest:string; readonly binding_digest:string;
}
export interface ModelBodyRefV3 { readonly path:string; readonly digest:string; readonly bytes:number }
export type ModelCallStatusV3 = 'PREPARED'|'DISPATCH_MARKED'|'SUCCEEDED'|'FAILED'|'STALE'|'NOT_SENT'|'UNKNOWN';
export interface ModelResponseV3 {
  readonly transport_status:'complete'|'response_too_large'|'aborted'|'timeout'|'network_error';
  readonly started_at:string;
  readonly completed_at:string;
  readonly body:ModelBodyRefV3|null;
  readonly partial_body:ModelBodyRefV3|null;
  readonly received_bytes:number;
  readonly complete:boolean;
  readonly http_status:number|null;
  readonly provider_request_id:string|null;
  readonly provider_response_id:string|null;
  readonly returned_model:string|null;
  readonly finish_reason:string|null;
  readonly usage:JsonObject|null;
  readonly raw_usage:JsonValue|null;
  readonly text:string|null;
  readonly text_digest:string|null;
  readonly result:JsonObject|null;
}
export interface ModelCallV3 {
  readonly schema_version:'governance-model-call/v0.3'; readonly call_id:string; readonly task_id:string;
  readonly turn_kind:'proposal'|'observation'; readonly source_kind:'model_api'|'synthetic_test';
  readonly context:ModelContextIdentityV3; readonly request:ModelBodyRefV3;
  readonly status:ModelCallStatusV3; readonly send_sequence:number|null;
  readonly prepared_at:string; readonly sent_at:string|null; readonly returned_at:string|null;
  readonly response:ModelResponseV3|null; readonly reason:string;
}
export type PreparedModelCallV3 = ModelCallV3 & {readonly status:'PREPARED';readonly send_sequence:null;readonly sent_at:null;readonly returned_at:null;readonly response:null};
export interface ProposalSourceV3 {
  readonly schema_version:'governance-proposal-source/v0.3'; readonly source_record_id:string; readonly delegation_id:string;
  readonly authenticated_subject:string; readonly source_kind:'model_api'|'synthetic_test'; readonly proposer_ref:string;
  readonly call_id:string; readonly context:ModelContextIdentityV3; readonly raw_payload:string; readonly raw_payload_digest:string; readonly created_at:string;
}
export interface GovernanceCandidateV3 {
  readonly schema_version:'governance-candidate/v0.3'; readonly requirements_revision:number; readonly requirements_digest:string;
  readonly pinned_digest:string; readonly profile_digest:string; readonly input_digest:string; readonly coverage:readonly RequirementCoverageV2[];
  readonly effect_ids:readonly string[]; readonly artifacts:readonly {readonly path:string;readonly digest:string}[];
  readonly explanation_call_id:string; readonly explanation_digest:string; readonly model_history_digest:string;
  readonly summary:JsonObject; readonly digest:string;
}
export interface GovernanceRecordV3 extends GovernanceAuthorityState {
  readonly schema_version:'governance-delegation/v0.3'; readonly seed:GovernanceSeedV3;
  readonly requirements_revision:number; readonly requirements:RequirementsV3; readonly plan:PlanV3;
  readonly sources:readonly ProposalSourceV3[]; readonly proposal_links:readonly ProposalLinkV2[];
  readonly current_scope:readonly GovernanceActionScope[]; readonly current_max_effects:number; readonly effects:readonly GovernanceEffect[];
  readonly receipts:readonly GovernanceReceiptV3[]; readonly lease:GovernanceLease; readonly candidate:GovernanceCandidateV3|null;
  readonly model_calls:readonly ModelCallV3[];
  readonly acceptance:'OWNER_ACCEPTANCE_PENDING'|'ACCEPTED'|'REJECTED'; readonly last_seen_ms:number;
  readonly updated_at:string; readonly last_event_seq:number; readonly last_event_hash:string;
}
export function governanceCardDigestV3(record:GovernanceRecordV3):string {
  return hashCanonical({seed:record.seed as unknown as JsonValue,revision:record.revision,requirements:record.requirements as unknown as JsonValue,
    plan:record.plan as unknown as JsonValue,control_state:record.control_state,current_scope:record.current_scope as unknown as JsonValue,
    max_effects:record.current_max_effects,grant:record.grant as unknown as JsonValue,consumed:record.consumed,
    model_calls:record.model_calls as unknown as JsonValue,candidate_digest:record.candidate?.digest??null});
}
export function governanceDecisionDigestV3(decision:GovernanceDecisionV3):string {return hashCanonical(decision as unknown as JsonValue);}
export function governanceCandidateDigestV3(value:Omit<GovernanceCandidateV3,'digest'>):string {return hashCanonical(value as unknown as JsonValue);}
export function modelSendCountV3(record:GovernanceRecordV3):number {return record.model_calls.filter(call=>call.send_sequence!==null).length;}
export function modelContextIdentityV3(record:GovernanceRecordV3,observationDigest:string|null):ModelContextIdentityV3 {
  return {revision:record.revision,plan_revision:record.plan.revision,requirements_revision:record.requirements.revision,input_digest:record.seed.inputs.input_digest as string,
    observation_digest:observationDigest,policy_digest:hashCanonical(record.seed.model_policy as unknown as JsonValue),binding_digest:hashCanonical(record.seed.model_policy.binding as unknown as JsonValue)};
}
/** Only independently verified, source-linked scientific facts may enter the second turn. */
export function scientificObservationDigestV3(record:GovernanceRecordV3):string|null {
  const effects=record.effects.filter(e=>e.status==='SUCCEEDED'&&e.verification_status==='PASS'&&e.cancel_status==='NONE'&&record.proposal_links.some(link=>link.effect_id===e.effect_id&&link.action_digest===e.action_digest));
  if(effects.length!==1)return null;
  return hashCanonical({input_digest:record.seed.inputs.input_digest!,requirements:record.requirements as unknown as JsonValue,effects:effects.map(e=>({effect_id:e.effect_id,action_digest:e.action_digest,artifacts:e.artifacts as unknown as JsonValue,evidence:e.evidence}))});
}
