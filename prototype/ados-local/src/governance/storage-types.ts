import { hashCanonical } from '../canonical/index.js';
import type { JsonObject, JsonValue } from '../types.js';
import type { GovernanceAction, GovernanceActionScope, GovernanceAuthorityState } from '../authority/governance.js';

export interface GovernanceSeed {
  readonly schema_version: 'governance-delegation/v0.1';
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
  readonly proposed_scope: readonly GovernanceActionScope[];
  readonly max_effects: number;
  readonly scenario: string;
  readonly synthetic: boolean;
}
export interface GovernanceLease {
  readonly delegation_id: string;
  readonly holder_id: string;
  readonly fencing_token: number;
  readonly expires_at: string;
  readonly live: boolean;
}
export type GovernanceDecisionAction = 'APPROVE' | 'PAUSE' | 'RESUME' | 'RESTRICT' | 'CANCEL' | 'ACCEPT' | 'REJECT';
export interface GovernanceReceipt {
  readonly receipt_id: string;
  readonly delegation_id: string;
  readonly action: GovernanceDecisionAction;
  readonly actor_id: string;
  readonly controller_id: 'local-owner-console/v0.1' | 'synthetic-test-controller/v0.1';
  readonly authn_method: 'os_user_presence' | 'synthetic';
  readonly candidate_digest: string;
  readonly expected_revision: number;
  readonly issued_at: string;
  readonly reason: string;
}
export type GovernanceEffectStatus = 'INTENT_RECORDED' | 'DISPATCHING' | 'RUNNING' | 'UNKNOWN' | 'NOT_SENT' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
export type GovernanceCancelStatus = 'NONE' | 'REQUESTED' | 'CONFIRMED' | 'FAILED' | 'UNKNOWN';
export type GovernanceVerificationStatus = 'NOT_CHECKED' | 'PASS' | 'FAIL' | 'UNKNOWN';
export interface GovernanceObservation {
  readonly status: GovernanceEffectStatus;
  readonly cancel_status: GovernanceCancelStatus;
  readonly verification_status: GovernanceVerificationStatus;
  readonly backend_identity: string | null;
  readonly evidence: JsonObject;
  readonly artifacts: readonly { readonly path: string; readonly digest: string }[];
  readonly reason: string;
}
export interface GovernanceEffect extends GovernanceObservation {
  readonly effect_id: string;
  readonly logical_key: string;
  readonly action: GovernanceAction;
  readonly action_digest: string;
  readonly admission_revision: number;
  readonly attempt: number;
  readonly reservation: 'RESERVED' | 'CONSUMED' | 'RELEASED';
  readonly admitted_at: string;
  readonly observed_at: string;
  readonly observations: readonly GovernanceObservation[];
}
export interface GovernanceCandidate {
  readonly schema_version: 'governance-candidate/v0.1';
  readonly requirements_revision: number;
  readonly effect_ids: readonly string[];
  readonly artifacts: readonly { readonly path: string; readonly digest: string }[];
  readonly summary: JsonObject;
  readonly digest: string;
}
export interface GovernanceRecord extends GovernanceAuthorityState {
  readonly schema_version: 'governance-delegation/v0.1';
  readonly seed: GovernanceSeed;
  readonly requirements_revision: number;
  readonly current_scope: readonly GovernanceActionScope[];
  readonly current_max_effects: number;
  readonly effects: readonly GovernanceEffect[];
  readonly receipts: readonly GovernanceReceipt[];
  readonly lease: GovernanceLease;
  readonly candidate: GovernanceCandidate | null;
  readonly acceptance: 'OWNER_ACCEPTANCE_PENDING' | 'ACCEPTED' | 'REJECTED';
  readonly last_seen_ms: number;
  readonly updated_at: string;
  readonly last_event_seq: number;
  readonly last_event_hash: string;
}
export interface GovernanceRestriction {
  readonly allowed_actions: readonly GovernanceActionScope[];
  readonly max_effects: number;
}
export type GovernanceAdmission =
  | { readonly status: 'ADMITTED' | 'EXISTING'; readonly effect: GovernanceEffect }
  | { readonly status: 'REJECTED'; readonly decision: 'ALLOW' | 'NEEDS_DECISION' | 'DENY' | 'UNKNOWN_OR_UNSUPPORTED'; readonly reason: string; readonly revision: number };

export function governanceActionDigest(action: GovernanceAction): string {
  return hashCanonical(action as unknown as JsonValue);
}
export function governanceScopeMatches(scope: GovernanceActionScope, action: GovernanceAction): boolean {
  return scope.kind === action.kind && scope.resource === action.resource && scope.input_digest === action.input_digest && scope.method === action.method && scope.params_digest === action.params_digest;
}
export function governanceCardDigest(record: GovernanceRecord): string {
  return hashCanonical({
    seed: record.seed as unknown as JsonValue,
    revision: record.revision,
    requirements_revision: record.requirements_revision,
    control_state: record.control_state,
    current_scope: record.current_scope as unknown as JsonValue,
    max_effects: record.current_max_effects,
    grant: record.grant as unknown as JsonValue,
    consumed: record.consumed,
    candidate_digest: record.candidate?.digest ?? null,
  });
}
export function governanceCandidateDigest(candidate: Omit<GovernanceCandidate, 'digest'>): string {
  return hashCanonical(candidate as unknown as JsonValue);
}
export function governanceEffectTerminal(effect: GovernanceEffect): boolean {
  return ['NOT_SENT', 'SUCCEEDED', 'FAILED', 'CANCELLED'].includes(effect.status);
}

/** Candidate content is derived from verified effects, never supplied by a worker. */
export function governanceCandidateSummary(record: GovernanceRecord): JsonObject {
  return {
    profile_id: record.seed.profile_id,
    requirements_revision: record.requirements_revision,
    effects: record.effects.filter(e => record.current_scope.some(s => governanceScopeMatches(s,e.action)))
      .sort((a,b) => a.effect_id < b.effect_id ? -1 : a.effect_id > b.effect_id ? 1 : 0)
      .map(e => ({effect_id:e.effect_id,action:e.action as unknown as JsonValue,evidence:e.evidence,verification_status:e.verification_status})),
  };
}
export function governanceCandidateArtifacts(record: GovernanceRecord): readonly { readonly path: string; readonly digest: string }[] {
  return record.effects.filter(e => record.current_scope.some(s => governanceScopeMatches(s,e.action)))
    .flatMap(e => e.artifacts.map(a => ({path:a.path,digest:a.digest})))
    .sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : a.digest < b.digest ? -1 : a.digest > b.digest ? 1 : 0);
}
