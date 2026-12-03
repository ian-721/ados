import { hashCanonical } from '../canonical/index.js';
import type { JsonObject, JsonValue } from '../types.js';
import type { GovernanceActionScope, GovernanceAuthorityState } from '../authority/governance.js';
import type { GovernanceEffect, GovernanceLease, GovernanceRestriction } from './storage-types.js';

export const V2_EXECUTION_MODULE_PATHS = [
  '../profiles/governance-worker.js', '../profiles/governance-profiles.js', '../profiles/governance-software.js',
  '../profiles/governance-renderer.js', '../verifiers/governance-profiles.js', '../authority/wire.js', '../canonical/index.js',
] as const;
export const V2_TRUSTED_MODULE_PATHS = [
  '../governance/v2-types.js', '../governance/v2-wire.js', '../governance/v2-reducer.js', '../governance/v2-coverage.js',
  '../profiles/governance-operations-v2.js', '../proposals/builtin-v2.js',
  '../authority/governance.js', '../governance/storage-types.js', '../governance/storage-reducer.js', '../governance/version-dispatcher.js',
  '../storage/event-store.js', '../storage/better-sqlite3-driver.js', '../storage/migrations.js', './governance.js',
  '../governance/console.js', '../governance/console-v2.js', '../governance/v2-view.js', '../evidence/governance-v2-report.js',
  '../governance/view.js', '../evidence/governance-report.js',
] as const;
export const PHASE1_CONTRACT_V2 = {
  id: 'ADOS-GOVERNED-PROPOSALS-PHASE1', version: '1.0', commit: 'efb3522dc64942388e84980bfa95344aaafcb532',
  digest: 'sha256:f6ecb7aae1cce00424bb0adc464055882afa444b4370e629014e97d8f4114725', base: 'aabd4953cf899ee64ed853053e101f3460fa3a90',
} as const;

export interface OperationV2 {
  readonly operation_ref: string;
  readonly profile_id: string;
  readonly profile_version: string;
  readonly profile_digest: string;
  readonly scope: GovernanceActionScope;
  readonly parameters: JsonObject;
  readonly verifier_ref: string;
  readonly artifact_kinds: readonly string[];
}
export interface DeliveryRequirement {
  readonly requirement_id: string;
  readonly operation_ref: string;
  readonly required_artifact_kinds: readonly string[];
  readonly verifier_ref: string;
}
export interface RequirementsV2 {
  readonly schema_version: 'governance-requirements/v0.2';
  readonly revision: number;
  readonly items: readonly DeliveryRequirement[];
}
export interface PlanV2 {
  readonly schema_version: 'governance-plan/v0.2';
  readonly revision: number;
  readonly operation_refs: readonly string[];
  readonly source_ref: string;
}
export interface ProposalPayloadV2 {
  readonly schema_version: 'governance-proposal/v0.2';
  readonly operation_ref: string;
}
export interface ProposalSourceV2 {
  readonly schema_version: 'governance-proposal-source/v0.2';
  readonly source_record_id: string;
  readonly delegation_id: string;
  readonly authenticated_subject: string;
  readonly source_kind: 'builtin_template' | 'synthetic_test';
  readonly proposer_ref: string;
  readonly plan_revision: number;
  readonly raw_payload: string;
  readonly raw_payload_digest: string;
  readonly created_at: string;
}
export interface ProposalLinkV2 {
  readonly source_record_id: string;
  readonly action_digest: string;
  readonly effect_id: string;
}
export interface GovernanceSeedV2 {
  readonly schema_version: 'governance-delegation/v0.2';
  readonly delegation_id: string;
  readonly goal: string;
  readonly profile_id: string;
  readonly profile_version: string;
  readonly profile_digest: string;
  readonly execution_profile: string;
  readonly pinned_digest: string;
  readonly trust_profile: 'local-owner-console/v0.1';
  readonly subject: string;
  readonly owner_actor_id: string;
  readonly inputs: JsonObject;
  readonly output_requirements: readonly string[];
  readonly capabilities: readonly OperationV2[];
  readonly requirements: RequirementsV2;
  readonly plan: PlanV2;
  readonly proposed_scope: readonly GovernanceActionScope[];
  readonly max_effects: number;
  readonly scenario: string;
  readonly synthetic: boolean;
}
export type GovernanceDecisionActionV2 = 'APPROVE' | 'PAUSE' | 'RESUME' | 'CANCEL' | 'RESTRICT_PERMISSION' | 'REVISE_REQUIREMENTS' | 'APPLY_CHANGE' | 'ACCEPT' | 'REJECT';
interface DecisionBase { readonly expected_revision: number; readonly card_digest: string }
export type GovernanceDecisionV2 = DecisionBase & (
  | { readonly action: 'APPROVE' | 'PAUSE' | 'RESUME' | 'CANCEL'; readonly payload: Record<string, never> }
  | { readonly action: 'RESTRICT_PERMISSION'; readonly payload: { readonly permission: GovernanceRestriction } }
  | { readonly action: 'REVISE_REQUIREMENTS'; readonly payload: { readonly requirements: RequirementsV2 } }
  | { readonly action: 'APPLY_CHANGE'; readonly payload: { readonly permission: GovernanceRestriction; readonly requirements: RequirementsV2 } }
  | { readonly action: 'ACCEPT' | 'REJECT'; readonly payload: { readonly candidate_digest: string; readonly requirements_revision: number } }
);
export interface GovernanceReceiptV2 {
  readonly schema_version: 'governance-receipt/v0.2';
  readonly receipt_id: string;
  readonly delegation_id: string;
  readonly actor_id: string;
  readonly controller_id: 'local-owner-console/v0.1' | 'synthetic-test-controller/v0.1';
  readonly authn_method: 'os_user_presence' | 'synthetic';
  readonly decision: GovernanceDecisionV2;
  readonly decision_digest: string;
  readonly issued_at: string;
  readonly reason: string;
}
export interface RequirementCoverageV2 {
  readonly requirement_id: string;
  readonly operation_ref: string;
  readonly verifier_ref: string;
  readonly effect_id: string | null;
  readonly status: 'COVERED' | 'MISSING';
  readonly artifacts: readonly { readonly path: string; readonly digest: string }[];
  readonly reason: string;
}
export interface GovernanceCandidateV2 {
  readonly schema_version: 'governance-candidate/v0.2';
  readonly requirements_revision: number;
  readonly requirements_digest: string;
  readonly pinned_digest: string;
  readonly profile_digest: string;
  readonly input_digest: string;
  readonly coverage: readonly RequirementCoverageV2[];
  readonly effect_ids: readonly string[];
  readonly artifacts: readonly { readonly path: string; readonly digest: string }[];
  readonly summary: JsonObject;
  readonly digest: string;
}
export interface GovernanceRecordV2 extends GovernanceAuthorityState {
  readonly schema_version: 'governance-delegation/v0.2';
  readonly seed: GovernanceSeedV2;
  readonly requirements_revision: number;
  readonly requirements: RequirementsV2;
  readonly plan: PlanV2;
  readonly sources: readonly ProposalSourceV2[];
  readonly proposal_links: readonly ProposalLinkV2[];
  readonly current_scope: readonly GovernanceActionScope[];
  readonly current_max_effects: number;
  readonly effects: readonly GovernanceEffect[];
  readonly receipts: readonly GovernanceReceiptV2[];
  readonly lease: GovernanceLease;
  readonly candidate: GovernanceCandidateV2 | null;
  readonly acceptance: 'OWNER_ACCEPTANCE_PENDING' | 'ACCEPTED' | 'REJECTED';
  readonly last_seen_ms: number;
  readonly updated_at: string;
  readonly last_event_seq: number;
  readonly last_event_hash: string;
}
export function governanceCardDigestV2(record: GovernanceRecordV2): string {
  return hashCanonical({ seed: record.seed as unknown as JsonValue, revision: record.revision,
    requirements: record.requirements as unknown as JsonValue, plan: record.plan as unknown as JsonValue,
    control_state: record.control_state, current_scope: record.current_scope as unknown as JsonValue,
    max_effects: record.current_max_effects, grant: record.grant as unknown as JsonValue,
    consumed: record.consumed, candidate_digest: record.candidate?.digest ?? null });
}
export function governanceDecisionDigestV2(decision: GovernanceDecisionV2): string { return hashCanonical(decision as unknown as JsonValue); }
export function governanceCandidateDigestV2(candidate: Omit<GovernanceCandidateV2, 'digest'>): string { return hashCanonical(candidate as unknown as JsonValue); }
