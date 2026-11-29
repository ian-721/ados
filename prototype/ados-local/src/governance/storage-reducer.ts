import type { JsonValue } from '../types.js';
import { canonicalJson } from '../canonical/index.js';
import { parseStrictJson } from '../authority/wire.js';
import { evaluateAdmission, restrictAuthority, resumeAuthority, type GovernanceGrant } from '../authority/governance.js';
import {
  governanceActionDigest, governanceCardDigest, governanceCandidateArtifacts, governanceCandidateSummary, governanceCandidateDigest, governanceEffectTerminal, governanceScopeMatches,
  type GovernanceCandidate, type GovernanceEffect, type GovernanceLease, type GovernanceObservation,
  type GovernanceReceipt, type GovernanceRecord, type GovernanceRestriction, type GovernanceSeed,
} from './storage-types.js';

export interface GovernanceStoredEvent {
  readonly seq: number;
  readonly event_hash: string;
  readonly event_type: string;
  readonly run_id: string;
  readonly fencing_token: number;
  readonly occurred_at: string;
  readonly payload_jcs: string;
}
export const GOVERNANCE_EVENT_TYPES = new Set([
  'governance.v1.created', 'governance.v1.lease', 'governance.v1.approved',
  'governance.v1.control', 'governance.v1.admitted', 'governance.v1.dispatching',
  'governance.v1.observed', 'governance.v1.candidate', 'governance.v1.decision',
]);
function equal(a: unknown, b: unknown): boolean { return canonicalJson(a as JsonValue) === canonicalJson(b as JsonValue); }
function invalid(): never { throw new Error('GOVERNANCE_EVENT_INVALID'); }
function exact(value: unknown, keys: readonly string[]): boolean {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value,key));
}
function nonempty(value: unknown): value is string { return typeof value === 'string' && value.length > 0; }
const receiptKeys = ['receipt_id','delegation_id','action','actor_id','controller_id','authn_method','candidate_digest','expected_revision','issued_at','reason'];
const leaseKeys = ['delegation_id','holder_id','fencing_token','expires_at','live'];
const observationKeys = ['status','cancel_status','verification_status','backend_identity','evidence','artifacts','reason'];
function artifactListValid(value: unknown): boolean {
  return Array.isArray(value) && value.every(a => exact(a,['path','digest']) && nonempty(a.path) && /^sha256:[0-9a-f]{64}$/.test(a.digest)) &&
    new Set(value.map(a => a.path)).size === value.length;
}
function observationOf(effect: GovernanceEffect): GovernanceObservation {
  return {status:effect.status,cancel_status:effect.cancel_status,verification_status:effect.verification_status,
    backend_identity:effect.backend_identity,evidence:effect.evidence,artifacts:effect.artifacts,reason:effect.reason};
}
function cancelEffect(effect: GovernanceEffect, at: string, reason: string): GovernanceEffect {
  if (governanceEffectTerminal(effect)) return effect;
  const unsent = effect.status === 'INTENT_RECORDED';
  const observation: GovernanceObservation = {...observationOf(effect),status:unsent?'NOT_SENT':effect.status,
    cancel_status:unsent?'CONFIRMED':'REQUESTED',reason};
  return {...effect,...observation,reservation:unsent?'RELEASED':effect.reservation,observed_at:at,observations:[...effect.observations,observation]};
}
function orphanEffect(effect: GovernanceEffect, at: string): GovernanceEffect {
  if (!['DISPATCHING','RUNNING'].includes(effect.status)) return effect;
  const observation: GovernanceObservation = {...observationOf(effect),status:'UNKNOWN',verification_status:'UNKNOWN',
    cancel_status:effect.cancel_status==='REQUESTED'?'UNKNOWN':effect.cancel_status,reason:'HOST_INTERRUPTED_EFFECT_UNCONFIRMED'};
  return {...effect,...observation,observed_at:at,observations:[...effect.observations,observation]};
}
const transitions: Record<string, readonly string[]> = {
  INTENT_RECORDED: ['DISPATCHING', 'NOT_SENT'],
  DISPATCHING: ['RUNNING', 'UNKNOWN', 'SUCCEEDED', 'FAILED'],
  RUNNING: ['SUCCEEDED', 'FAILED', 'CANCELLED', 'UNKNOWN'],
  UNKNOWN: ['RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'NOT_SENT'],
  NOT_SENT: [], SUCCEEDED: [], FAILED: [], CANCELLED: [],
};
export function validateGovernanceObservation(effect: GovernanceEffect, observation: GovernanceObservation): void {
  if (!exact(observation,observationKeys) || !artifactListValid(observation.artifacts) ||
      (observation.backend_identity !== null && !nonempty(observation.backend_identity)) ||
      observation.evidence === null || typeof observation.evidence !== 'object' || Array.isArray(observation.evidence) || !nonempty(observation.reason)) invalid();
  const conflictingTerminal = governanceEffectTerminal(effect) && ['NOT_SENT','SUCCEEDED','FAILED','CANCELLED'].includes(observation.status);
  if (!transitions[effect.status]?.includes(observation.status) && effect.status !== observation.status && !conflictingTerminal) invalid();
  if (!['NONE','REQUESTED','CONFIRMED','FAILED','UNKNOWN'].includes(observation.cancel_status) ||
      !['NOT_CHECKED','PASS','FAIL','UNKNOWN'].includes(observation.verification_status)) invalid();
  if (observation.verification_status === 'PASS' && observation.status !== 'SUCCEEDED') invalid();
  if (observation.status === 'NOT_SENT' && observation.backend_identity !== null) invalid();
  if (observation.cancel_status === 'CONFIRMED' && !['CANCELLED','NOT_SENT','SUCCEEDED','FAILED'].includes(observation.status)) invalid();
  if (observation.status === 'CANCELLED' && observation.cancel_status !== 'CONFIRMED') invalid();
}
export function assertGovernanceCandidate(record: GovernanceRecord, candidate: GovernanceCandidate): void {
  const { digest, ...body } = candidate;
  if (!exact(candidate,['schema_version','requirements_revision','effect_ids','artifacts','summary','digest']) || candidate.schema_version !== 'governance-candidate/v0.1' || digest !== governanceCandidateDigest(body) ||
      candidate.requirements_revision !== record.requirements_revision || record.grant === null ||
      ['CANCELLED','ACCEPTED'].includes(record.control_state) || record.has_unknown ||
      record.effects.some(e => !governanceEffectTerminal(e) || ['REQUESTED','UNKNOWN','FAILED'].includes(e.cancel_status)) ||
      candidate.effect_ids.length === 0 || new Set(candidate.effect_ids).size !== candidate.effect_ids.length) invalid();
  const expected = record.effects.filter(e => record.current_scope.some(s => governanceScopeMatches(s,e.action)));
  if (record.current_scope.some(s => !expected.some(e => governanceScopeMatches(s,e.action) && e.status === 'SUCCEEDED' && e.verification_status === 'PASS')) ||
      expected.some(e => e.status !== 'SUCCEEDED' || e.verification_status !== 'PASS') ||
      !equal([...candidate.effect_ids].sort(), expected.map(e => e.effect_id).sort())) invalid();
  const artifacts = governanceCandidateArtifacts(record);
  const supplied = [...candidate.artifacts].sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : a.digest < b.digest ? -1 : a.digest > b.digest ? 1 : 0);
  if (artifacts.length === 0 || !artifactListValid(artifacts) || !artifactListValid(candidate.artifacts) ||
      !equal(supplied,artifacts) || !equal(candidate.summary,governanceCandidateSummary(record))) invalid();
}
/** One reducer is used by append, replay and consistency checks. It consumes typed events, never a caller-supplied state snapshot. */
export function reduceGovernanceEvent(previous: GovernanceRecord | undefined, event: GovernanceStoredEvent): GovernanceRecord {
  if (!GOVERNANCE_EVENT_TYPES.has(event.event_type)) invalid();
  const payload = parseStrictJson(event.payload_jcs) as Record<string, unknown>;
  const binding = payload.event_binding as Record<string, unknown>;
  if (!exact(payload,['schema_version','event_binding','observed_time_floor_ms','data']) || !exact(binding,['binding_version','subject_kind','delegation_id','pinned_digest','revision']) || payload.schema_version !== 'governance-event/v0.1' || binding?.binding_version !== 'governance-binding/v0.1' ||
      binding.subject_kind !== 'governance-delegation' || binding.delegation_id !== event.run_id || !event.run_id.startsWith('gov:')) invalid();
  const data = payload.data as Record<string, unknown>;
  const at = Date.parse(event.occurred_at);
  const timeFloor = payload.observed_time_floor_ms as number;
  if (!Number.isSafeInteger(at) || !Number.isSafeInteger(timeFloor) || timeFloor < at) invalid();
  const expectedData: Record<string, readonly string[]> = {
    'governance.v1.created':['seed','lease'], 'governance.v1.lease':['lease'],
    'governance.v1.approved':['receipt','grant'], 'governance.v1.control':
      (data?.receipt as GovernanceReceipt | undefined)?.action==='RESTRICT'?['receipt','restriction']:['receipt'],
    'governance.v1.admitted':['effect'], 'governance.v1.dispatching':['effect_id'],
    'governance.v1.observed':['effect_id','observation'], 'governance.v1.candidate':['candidate'], 'governance.v1.decision':['receipt'],
  };
  if (!exact(data,expectedData[event.event_type]!)) invalid();
  let next: GovernanceRecord;
  if (event.event_type === 'governance.v1.created') {
    if (previous !== undefined) invalid();
    const seed = data.seed as unknown as GovernanceSeed;
    const lease = data.lease as unknown as GovernanceLease;
    if (!exact(seed,['schema_version','delegation_id','goal','profile_id','profile_version','profile_digest','execution_profile','pinned_digest','trust_profile','subject','owner_actor_id','inputs','output_requirements','proposed_scope','max_effects','scenario','synthetic']) ||
        !exact(lease,leaseKeys) || !nonempty(seed.owner_actor_id) || seed.owner_actor_id === seed.subject ||
        typeof seed.synthetic !== 'boolean' || !nonempty(lease.holder_id) || Date.parse(lease.expires_at) <= at || seed.schema_version !== 'governance-delegation/v0.1' || seed.delegation_id !== event.run_id ||
        binding.pinned_digest !== seed.pinned_digest || seed.trust_profile !== 'local-owner-console/v0.1' ||
        !/^sha256:[0-9a-f]{64}$/.test(seed.pinned_digest) || !/^sha256:[0-9a-f]{64}$/.test(seed.profile_digest) ||
        seed.subject.length === 0 || seed.goal.length === 0 || !Number.isSafeInteger(seed.max_effects) || seed.max_effects < 1 ||
        seed.proposed_scope.length === 0 || lease.delegation_id !== event.run_id || lease.fencing_token !== 1 || !lease.live) invalid();
    next = {
      schema_version: 'governance-delegation/v0.1', seed, delegation_id: seed.delegation_id, subject: seed.subject,
      revision: 1, requirements_revision: 1, control_state: 'OPEN', grant: null, consumed: 0, has_unknown: false,
      current_scope: seed.proposed_scope, current_max_effects: seed.max_effects, effects: [], receipts: [], lease,
      candidate: null, acceptance: 'OWNER_ACCEPTANCE_PENDING', last_seen_ms: timeFloor, updated_at: event.occurred_at,
      last_event_seq: event.seq, last_event_hash: event.event_hash,
    };
  } else {
    if (previous === undefined || binding.pinned_digest !== previous.seed.pinned_digest || timeFloor < previous.last_seen_ms) invalid();
    if (event.event_type !== 'governance.v1.lease' && (!previous.lease.live || event.fencing_token !== previous.lease.fencing_token)) invalid();
    const receiptAction = (data.receipt as GovernanceReceipt | undefined)?.action;
    const restrictedObservation = event.event_type === 'governance.v1.observed' ||
      (event.event_type === 'governance.v1.control' && (receiptAction === 'PAUSE' || receiptAction === 'CANCEL'));
    if (event.event_type !== 'governance.v1.lease' && !restrictedObservation && at >= Date.parse(previous.lease.expires_at)) invalid();
    next = { ...previous };
    if (data.receipt !== undefined) {
      const receipt = data.receipt as unknown as GovernanceReceipt;
      const wanted = event.event_type === 'governance.v1.decision' ? previous.candidate?.digest : governanceCardDigest(previous);
      const synthetic = receipt.controller_id === 'synthetic-test-controller/v0.1' && receipt.authn_method === 'synthetic';
      const real = receipt.controller_id === 'local-owner-console/v0.1' && receipt.authn_method === 'os_user_presence';
      const issued = Date.parse(receipt.issued_at);
      if (!exact(receipt,receiptKeys) || receipt.actor_id !== previous.seed.owner_actor_id || !nonempty(receipt.receipt_id) || typeof receipt.reason !== 'string' || receipt.delegation_id !== previous.delegation_id || receipt.expected_revision !== previous.revision ||
          receipt.candidate_digest !== wanted || previous.receipts.some(r => r.receipt_id === receipt.receipt_id) ||
          (previous.seed.synthetic ? !synthetic : !real) || !Number.isSafeInteger(issued) || issued > at || issued < at - 300000) invalid();
    }
    switch (event.event_type) {
      case 'governance.v1.lease': {
        const lease = data.lease as unknown as GovernanceLease;
        if (!exact(lease,leaseKeys) || !nonempty(lease.holder_id) || typeof lease.live !== 'boolean' || !Number.isSafeInteger(Date.parse(lease.expires_at)) || lease.delegation_id !== previous.delegation_id || lease.fencing_token < previous.lease.fencing_token ||
            lease.fencing_token > previous.lease.fencing_token + 1 ||
            (lease.fencing_token === previous.lease.fencing_token && lease.holder_id !== previous.lease.holder_id)) invalid();
        const takeover = lease.fencing_token === previous.lease.fencing_token + 1;
        if (takeover) {
          if ((previous.lease.live && Date.parse(previous.lease.expires_at) > at) || !lease.live || Date.parse(lease.expires_at) <= at) invalid();
          next = { ...next, effects: previous.effects.map(e => orphanEffect(e,event.occurred_at)) };
        } else {
          if (!previous.lease.live || (lease.live && (at < previous.last_seen_ms || Date.parse(previous.lease.expires_at) <= at || Date.parse(lease.expires_at) <= at)) ||
              (!lease.live && lease.expires_at !== previous.lease.expires_at)) invalid();
        }
        next = { ...next, lease };
        break;
      }
      case 'governance.v1.approved': {
        const receipt = data.receipt as unknown as GovernanceReceipt;
        const grant = data.grant as unknown as GovernanceGrant;
        if (!exact(grant,['grant_id','issuer','subject','delegation_id','not_before_ms','expires_at_ms','max_effects','allowed_actions']) || grant.issuer !== receipt.actor_id || previous.grant !== null || previous.control_state !== 'OPEN' || receipt.action !== 'APPROVE' ||
            grant.grant_id !== previous.delegation_id+':grant:'+receipt.receipt_id || grant.subject !== previous.subject || grant.delegation_id !== previous.delegation_id ||
            grant.max_effects !== previous.current_max_effects || !equal(grant.allowed_actions,previous.current_scope) ||
            grant.not_before_ms !== at || grant.expires_at_ms !== at + 60 * 60 * 1000) invalid();
        next = { ...next, grant, revision: previous.revision + 1, receipts: [...previous.receipts, receipt] };
        break;
      }
      case 'governance.v1.control': {
        const receipt = data.receipt as unknown as GovernanceReceipt;
        if (['CANCELLED','ACCEPTED'].includes(previous.control_state)) invalid();
        if (receipt.action === 'PAUSE') next = { ...next, control_state: 'PAUSED' };
        else if (receipt.action === 'RESUME') {
          if (previous.control_state !== 'PAUSED' || previous.grant === null || previous.has_unknown || at >= previous.grant.expires_at_ms || at < previous.last_seen_ms) invalid();
          next = { ...next, control_state: resumeAuthority(previous).control_state };
        } else if (receipt.action === 'CANCEL') {
          const effects = previous.effects.map(e => cancelEffect(e,event.occurred_at,'OWNER_CANCEL_REQUESTED'));
          next = { ...next, control_state: 'CANCELLED', candidate: null, effects, consumed:effects.filter(e=>e.reservation!=='RELEASED').length };
        } else if (receipt.action === 'RESTRICT') {
          const restriction = data.restriction as unknown as GovernanceRestriction;
          if (!exact(restriction,['allowed_actions','max_effects']) || !Number.isSafeInteger(restriction.max_effects) || restriction.max_effects < 0 || restriction.max_effects > previous.current_max_effects ||
              !restriction.allowed_actions.every(s => previous.current_scope.some(old => equal(old,s)))) invalid();
          const effects = previous.effects.map(e => restriction.allowed_actions.some(scope => governanceScopeMatches(scope,e.action)) ? e : cancelEffect(e,event.occurred_at,'OWNER_RESTRICTION_CANCEL_REQUESTED'));
          next = { ...next, effects, consumed:effects.filter(e=>e.reservation!=='RELEASED').length, current_scope: restriction.allowed_actions, current_max_effects: restriction.max_effects,
            requirements_revision: previous.requirements_revision + 1, candidate: null, acceptance: 'OWNER_ACCEPTANCE_PENDING',
            grant: previous.grant === null ? null : restrictAuthority(previous,restriction).grant };
        } else invalid();
        next = { ...next, revision: previous.revision + 1, receipts: [...previous.receipts, receipt] };
        break;
      }
      case 'governance.v1.admitted': {
        const effect = data.effect as unknown as GovernanceEffect;
        if (!exact(effect,['effect_id','logical_key','action','action_digest','admission_revision','attempt','reservation','status','cancel_status','verification_status','backend_identity','evidence','artifacts','reason','admitted_at','observed_at','observations']) ||
            effect.cancel_status!=='NONE' || effect.verification_status!=='NOT_CHECKED' || effect.backend_identity!==null || effect.artifacts.length!==0 || effect.observations.length!==0 || !equal(effect.evidence,{}) || effect.admitted_at!==event.occurred_at || effect.observed_at!==event.occurred_at ||
            previous.effects.some(e => e.logical_key === effect.logical_key || e.effect_id === effect.effect_id) ||
            effect.action_digest !== governanceActionDigest(effect.action) || effect.admission_revision !== previous.revision ||
            effect.status !== 'INTENT_RECORDED' || effect.reservation !== 'RESERVED' || effect.attempt !== 1 ||
            effect.logical_key !== effect.action.logical_key) invalid();
        if (evaluateAdmission(previous,effect.action,{now_ms:at,expected_revision:effect.admission_revision,clock_trusted:at>=previous.last_seen_ms}).decision !== 'ALLOW') invalid();
        next = { ...next, effects: [...previous.effects, effect], consumed: previous.consumed + 1, candidate: null };
        break;
      }
      case 'governance.v1.dispatching': {
        const effect = previous.effects.find(e => e.effect_id === data.effect_id);
        if (effect === undefined || effect.status !== 'INTENT_RECORDED') invalid();
        if (evaluateAdmission({...previous,consumed:Math.max(0,previous.consumed-1)},effect.action,{now_ms:at,expected_revision:previous.revision,clock_trusted:at>=previous.last_seen_ms}).decision !== 'ALLOW') invalid();
        next = { ...next, effects: previous.effects.map(e => e.effect_id === effect.effect_id ?
          { ...e, status: 'DISPATCHING', reservation: 'CONSUMED', observed_at: event.occurred_at } : e) };
        break;
      }
      case 'governance.v1.observed': {
        const effect = previous.effects.find(e => e.effect_id === data.effect_id);
        const observation = data.observation as unknown as GovernanceObservation;
        if (effect === undefined) invalid();
        validateGovernanceObservation(effect, observation);
        const conflict = governanceEffectTerminal(effect) && (effect.status !== observation.status ||
          (effect.backend_identity !== null && observation.backend_identity !== effect.backend_identity) ||
          (observation.artifacts.length > 0 && !equal(effect.artifacts,observation.artifacts)));
        if (conflict) {
          const recorded = {...observation,reason:'CONFLICTING_OBSERVATION:'+observation.reason};
          next = {...next, candidate:null, effects:previous.effects.map(e => e.effect_id===effect.effect_id ?
            {...e,verification_status:'UNKNOWN',reason:recorded.reason,observed_at:event.occurred_at,observations:[...e.observations,recorded]} : e)};
          break;
        }
        if (effect.cancel_status !== 'NONE' && observation.cancel_status === 'NONE') invalid();
        const release = observation.status === 'NOT_SENT' && effect.reservation === 'RESERVED';
        next = { ...next, effects: previous.effects.map(e => e.effect_id === effect.effect_id ?
          { ...e, ...observation, reservation: release ? 'RELEASED' : e.reservation, observed_at: event.occurred_at,
            observations: [...e.observations, observation] } : e), consumed: previous.consumed - (release ? 1 : 0), candidate: null };
        break;
      }
      case 'governance.v1.candidate': {
        const candidate = data.candidate as unknown as GovernanceCandidate;
        assertGovernanceCandidate(previous,candidate);
        next = { ...next, candidate, acceptance: 'OWNER_ACCEPTANCE_PENDING' };
        break;
      }
      case 'governance.v1.decision': {
        const receipt = data.receipt as unknown as GovernanceReceipt;
        if (previous.candidate === null || receipt.candidate_digest !== previous.candidate.digest) invalid();
        assertGovernanceCandidate(previous,previous.candidate);
        if (receipt.action === 'ACCEPT') next = { ...next, control_state: 'ACCEPTED', acceptance: 'ACCEPTED' };
        else if (receipt.action === 'REJECT' && receipt.reason.length > 0) next = { ...next, acceptance: 'REJECTED' };
        else invalid();
        next = { ...next, receipts: [...previous.receipts,receipt], revision: previous.revision + 1 };
        break;
      }
      default: invalid();
    }
    next = { ...next, has_unknown: next.effects.some(e => e.status === 'UNKNOWN' || e.verification_status === 'UNKNOWN' || ['REQUESTED','FAILED','UNKNOWN'].includes(e.cancel_status)),
      last_seen_ms: Math.max(previous.last_seen_ms, timeFloor), updated_at: event.occurred_at,
      last_event_seq: event.seq, last_event_hash: event.event_hash };
  }
  if (binding.revision !== next.revision || event.fencing_token !== next.lease.fencing_token) invalid();
  return next;
}
