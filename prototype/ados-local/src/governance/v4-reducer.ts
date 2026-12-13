import { parseStrictJson } from '../authority/wire.js';
import { evaluateAdmission, resumeAuthority, type GovernanceGrant } from '../authority/governance.js';
import { governanceActionDigest, type GovernanceEffect, type GovernanceLease, type GovernanceObservation } from './storage-types.js';
import type { GovernanceStoredEvent } from './storage-reducer.js';
import { exactV2 as exact, textV2 as text, digestV2 as digest, naturalV2 as natural, timeV2 as time, sameV2 as same } from './v2-wire.js';
import { cancelEffect, orphanEffect, restrictEffects, assertNewEffect, observeEffect } from './common-effects.js';
import { buildCandidateV4 } from './v4-coverage.js';
import { governanceCardDigestV4, semanticContextDigestV4, nativeInvocationKeyV4, type GovernanceRecordV4, type GovernanceSeedV4,
  type GovernanceReceiptV4, type GovernanceCandidateV4, type ExternalSourceV4 } from './v4-types.js';
import { validateSeedV4, validateReceiptV4, validateRequirementsV4, validatePlanV4, validateSourceV4, actionFromSourceV4 } from './v4-wire.js';
import type { ProposalLinkV2 } from './v2-types.js';

const SUFFIXES = ['created', 'lease', 'approved', 'control', 'source', 'plan', 'admitted', 'linked', 'dispatching', 'observed', 'candidate', 'decision'] as const;
export const V4_EVENT_TYPES = new Set<string>(SUFFIXES.map(suffix => 'governance.v4.' + suffix));
function invalid(reason = 'GOVERNANCE_EVENT_INVALID'): never { throw new Error(reason); }
function leaseValid(value: unknown): asserts value is GovernanceLease {
  exact(value, ['delegation_id', 'holder_id', 'fencing_token', 'expires_at', 'live']); text(value.delegation_id); text(value.holder_id);
  natural(value.fencing_token, 1); time(value.expires_at); if (typeof value.live !== 'boolean') invalid();
}
function validateLink(record: GovernanceRecordV4, value: unknown, effect: GovernanceEffect): asserts value is ProposalLinkV2 {
  exact(value, ['source_record_id', 'action_digest', 'effect_id']); text(value.source_record_id); digest(value.action_digest); text(value.effect_id);
  const source = record.sources.find(s => s.source_record_id === value.source_record_id);
  if (!source || record.proposal_links.some(l => l.source_record_id === value.source_record_id)) invalid();
  validateSourceV4(source, record); const action = actionFromSourceV4(record, source);
  if (source.context.semantic_digest !== semanticContextDigestV4(record) || value.effect_id !== effect.effect_id || value.action_digest !== governanceActionDigest(action) ||
      value.action_digest !== effect.action_digest || !same(action, effect.action) || !record.plan.operation_refs.includes(action.logical_key)) invalid('PROPOSAL_SOURCE_CONFLICT');
}
export function assertGovernanceCandidateV4(record: GovernanceRecordV4, value: GovernanceCandidateV4): void {
  const expected = buildCandidateV4(record); if (!expected || !same(expected, value)) invalid('GOVERNANCE_CANDIDATE_INVALID');
}
/** A recovery decision is a current Owner fact. It cannot rewrite the saved source or grant new quota. */
export function assertContinueV4(record: GovernanceRecordV4, receipt: GovernanceReceiptV4, at: number): void {
  const d = receipt.decision;
  if (d.action !== 'CONTINUE' || !record.grant || !['OPEN', 'PAUSED'].includes(record.control_state) || record.has_unknown ||
      at < record.last_seen_ms || at < record.grant.not_before_ms || at >= record.grant.expires_at_ms || d.payload.context_digest !== semanticContextDigestV4(record)) invalid('AUTHORITY_CLOSED');
  const source = d.payload.source_record_id === null ? undefined : record.sources.find(s => s.source_record_id === d.payload.source_record_id);
  const effect = d.payload.effect_id === null ? undefined : record.effects.find(e => e.effect_id === d.payload.effect_id);
  if (d.payload.source_record_id !== null && (!source || source.context.semantic_digest !== d.payload.context_digest)) invalid('RECOVERY_SOURCE_MISMATCH');
  if (d.payload.effect_id !== null && (!effect || effect.status !== 'INTENT_RECORDED' || effect.reservation !== 'RESERVED' ||
      !source || !record.proposal_links.some(l => l.source_record_id === source.source_record_id && l.effect_id === effect.effect_id))) invalid('RECOVERY_INTENT_MISMATCH');
  if (source && effect === undefined && record.proposal_links.some(l => l.source_record_id === source.source_record_id)) invalid('RECOVERY_SOURCE_ALREADY_LINKED');
  if (source) actionFromSourceV4(record, source);
}
/** Version-specific envelope transitions delegate all worker/effect transitions to the existing shared core. */
export function reduceGovernanceEventV4(previous: GovernanceRecordV4 | undefined, event: GovernanceStoredEvent): GovernanceRecordV4 {
  if (!V4_EVENT_TYPES.has(event.event_type)) invalid('UNSUPPORTED_GOVERNANCE_VERSION');
  const payload = parseStrictJson(event.payload_jcs); exact(payload, ['schema_version', 'event_binding', 'observed_time_floor_ms', 'data']);
  const binding = payload.event_binding; exact(binding, ['binding_version', 'subject_kind', 'delegation_id', 'pinned_digest', 'revision']);
  if (payload.schema_version !== 'governance-event/v0.4' || binding.binding_version !== 'governance-binding/v0.4' || binding.subject_kind !== 'governance-delegation' || binding.delegation_id !== event.run_id || !event.run_id.startsWith('gov:')) invalid();
  digest(binding.pinned_digest); natural(binding.revision, 1); natural(payload.observed_time_floor_ms); time(event.occurred_at);
  const at = Date.parse(event.occurred_at), floor = payload.observed_time_floor_ms; if (floor < at) invalid();
  const data = payload.data, suffix = event.event_type.slice('governance.v4.'.length);
  const keys: Record<string, readonly string[]> = { created: ['seed', 'lease'], lease: ['lease'], approved: ['receipt', 'grant'], control: ['receipt'],
    source: ['source'], plan: ['plan', 'authenticated_subject'], admitted: ['effect', 'link', 'recovery_receipt_id'], linked: ['link'],
    dispatching: ['effect_id'], observed: ['effect_id', 'observation'], candidate: ['candidate'], decision: ['receipt'] };
  exact(data, keys[suffix]!); let next: GovernanceRecordV4;
  if (suffix === 'created') {
    if (previous) invalid(); validateSeedV4(data.seed); leaseValid(data.lease); const seed: GovernanceSeedV4 = data.seed, lease = data.lease;
    if (seed.delegation_id !== event.run_id || seed.pinned_digest !== binding.pinned_digest || lease.delegation_id !== event.run_id || lease.fencing_token !== 1 || !lease.live || Date.parse(lease.expires_at) <= at) invalid();
    next = { schema_version: 'governance-delegation/v0.4', seed, delegation_id: seed.delegation_id, subject: seed.subject, revision: 1,
      requirements_revision: seed.requirements.revision, requirements: seed.requirements, plan: seed.plan, sources: [], proposal_links: [], control_state: 'OPEN',
      grant: null, consumed: 0, has_unknown: false, current_scope: seed.proposed_scope, current_max_effects: seed.max_effects, effects: [], receipts: [], lease,
      candidate: null, acceptance: 'OWNER_ACCEPTANCE_PENDING', last_seen_ms: floor, updated_at: event.occurred_at, last_event_seq: event.seq, last_event_hash: event.event_hash };
  } else {
    if (!previous || previous.schema_version !== 'governance-delegation/v0.4' || binding.pinned_digest !== previous.seed.pinned_digest || floor < previous.last_seen_ms) invalid();
    const receipt = data.receipt as GovernanceReceiptV4 | undefined;
    if (suffix !== 'lease' && (!previous.lease.live || event.fencing_token !== previous.lease.fencing_token)) invalid('LEASE_FENCED');
    const limited = suffix === 'observed' || suffix === 'control' && ['PAUSE', 'CANCEL'].includes(receipt?.decision.action ?? '');
    if (suffix !== 'lease' && !limited && at >= Date.parse(previous.lease.expires_at)) invalid('LEASE_FENCED'); next = { ...previous };
    if (receipt) {
      validateReceiptV4(receipt);
      if (receipt.actor_id !== previous.seed.owner_actor_id || receipt.delegation_id !== previous.delegation_id || receipt.decision.expected_revision !== previous.revision ||
          receipt.decision.card_digest !== governanceCardDigestV4(previous) || previous.receipts.some(r => r.receipt_id === receipt.receipt_id) ||
          previous.seed.synthetic !== (receipt.authn_method === 'synthetic') || Date.parse(receipt.issued_at) > at || Date.parse(receipt.issued_at) < at - 300000) invalid('STALE_DECISION');
    }
    switch (suffix) {
      case 'lease': {
        leaseValid(data.lease); const lease = data.lease;
        if (lease.delegation_id !== previous.delegation_id || lease.fencing_token < previous.lease.fencing_token || lease.fencing_token > previous.lease.fencing_token + 1 || lease.fencing_token === previous.lease.fencing_token && lease.holder_id !== previous.lease.holder_id) invalid();
        if (lease.fencing_token === previous.lease.fencing_token + 1) {
          if (previous.lease.live && Date.parse(previous.lease.expires_at) > at || !lease.live || Date.parse(lease.expires_at) <= at) invalid();
          const effects = previous.effects.map(e => orphanEffect(e, event.occurred_at)); next = { ...next, effects, ...(same(effects, previous.effects) ? {} : { candidate: null }) };
        } else if (!previous.lease.live || lease.live && (at < previous.last_seen_ms || Date.parse(lease.expires_at) <= at) || !lease.live && lease.expires_at !== previous.lease.expires_at) invalid();
        next = { ...next, lease }; break;
      }
      case 'approved': {
        const grant = data.grant as GovernanceGrant; exact(grant, ['grant_id', 'issuer', 'subject', 'delegation_id', 'not_before_ms', 'expires_at_ms', 'max_effects', 'allowed_actions']);
        if (!receipt || receipt.decision.action !== 'APPROVE' || previous.grant || previous.control_state !== 'OPEN' || grant.issuer !== receipt.actor_id ||
            grant.grant_id !== previous.delegation_id + ':grant:' + receipt.receipt_id || grant.subject !== previous.subject || grant.delegation_id !== previous.delegation_id ||
            grant.max_effects !== previous.current_max_effects || !same(grant.allowed_actions, previous.current_scope) || grant.not_before_ms !== at || grant.expires_at_ms !== at + 3600000) invalid();
        next = { ...next, grant, revision: previous.revision + 1, receipts: [...previous.receipts, receipt] }; break;
      }
      case 'control': {
        if (!receipt || ['CANCELLED', 'ACCEPTED'].includes(previous.control_state)) invalid(); const d = receipt.decision;
        switch (d.action) {
          case 'PAUSE': next = { ...next, control_state: 'PAUSED' }; break;
          case 'RESUME': if (previous.control_state !== 'PAUSED' || !previous.grant || previous.has_unknown || at >= previous.grant.expires_at_ms || at < previous.last_seen_ms) invalid(); next = { ...next, control_state: resumeAuthority(previous).control_state }; break;
          case 'CONTINUE': assertContinueV4(previous, receipt, at); next = { ...next, control_state: 'OPEN' }; break;
          case 'CANCEL': { const effects = previous.effects.map(e => cancelEffect(e, event.occurred_at, 'OWNER_CANCEL_REQUESTED')); next = { ...next, control_state: 'CANCELLED', effects, consumed: effects.filter(e => e.reservation !== 'RELEASED').length }; break; }
          case 'RESTRICT_PERMISSION': next = restrictEffects(next, d.payload.permission, event.occurred_at); break;
          case 'REVISE_REQUIREMENTS': case 'APPLY_CHANGE': validateRequirementsV4(d.payload.requirements, previous.seed.capabilities); if (d.payload.requirements.revision !== previous.requirements.revision + 1) invalid('STALE_DECISION'); if (d.action === 'APPLY_CHANGE') next = restrictEffects(next, d.payload.permission, event.occurred_at); next = { ...next, requirements: d.payload.requirements, requirements_revision: d.payload.requirements.revision, acceptance: 'OWNER_ACCEPTANCE_PENDING' }; break;
          default: invalid();
        }
        next = { ...next, revision: previous.revision + 1, receipts: [...previous.receipts, receipt], candidate: null }; break;
      }
      case 'plan': validatePlanV4(data.plan, previous.seed.capabilities); if (data.authenticated_subject !== previous.subject || data.plan.revision !== previous.plan.revision + 1 || ['CANCELLED', 'ACCEPTED'].includes(previous.control_state)) invalid(); next = { ...next, plan: data.plan, revision: previous.revision + 1, candidate: null }; break;
      case 'source': {
        const source = data.source as ExternalSourceV4; validateSourceV4(source, previous);
        if (['CANCELLED', 'ACCEPTED'].includes(previous.control_state) || previous.sources.some(s => s.source_record_id === source.source_record_id ||
          nativeInvocationKeyV4(source) !== null && nativeInvocationKeyV4(source) === nativeInvocationKeyV4(s)) || Date.parse(source.created_at) > at) invalid();
        next = { ...next, sources: [...previous.sources, source] }; break;
      }
      case 'admitted': {
        const effect = data.effect as GovernanceEffect; assertNewEffect(previous, effect, event.occurred_at); validateLink(previous, data.link, effect);
        const source = previous.sources.find(s => s.source_record_id === (data.link as unknown as ProposalLinkV2).source_record_id)!;
        if (data.recovery_receipt_id === null) { if (source.context.revision !== previous.revision) invalid('STALE_EXTERNAL_CONTEXT'); }
        else { text(data.recovery_receipt_id); const recovery = previous.receipts.find(r => r.receipt_id === data.recovery_receipt_id);
          if (!recovery || recovery.decision.action !== 'CONTINUE' || recovery.decision.payload.source_record_id !== source.source_record_id || recovery.decision.payload.effect_id !== null ||
            recovery.decision.expected_revision + 1 !== previous.revision || recovery.decision.payload.context_digest !== semanticContextDigestV4(previous)) invalid('RECOVERY_DECISION_REQUIRED'); }
        next = { ...next, effects: [...previous.effects, effect], proposal_links: [...previous.proposal_links, data.link], consumed: previous.consumed + 1, candidate: null }; break;
      }
      case 'linked': { const link = data.link as ProposalLinkV2, effect = previous.effects.find(e => e.effect_id === link?.effect_id); if (!effect || ['CANCELLED', 'ACCEPTED'].includes(previous.control_state)) invalid(); validateLink(previous, link, effect); next = { ...next, proposal_links: [...previous.proposal_links, link] }; break; }
      case 'dispatching': {
        const effect = previous.effects.find(e => e.effect_id === data.effect_id);
        if (!effect || effect.status !== 'INTENT_RECORDED' || effect.reservation !== 'RESERVED' || !previous.plan.operation_refs.includes(effect.logical_key) || !previous.proposal_links.some(l => l.effect_id === effect.effect_id)) invalid();
        if (evaluateAdmission({ ...previous, consumed: Math.max(0, previous.consumed - 1) }, effect.action, { now_ms: at, expected_revision: previous.revision, clock_trusted: at >= previous.last_seen_ms }).decision !== 'ALLOW') invalid();
        next = { ...next, effects: previous.effects.map(e => e.effect_id === effect.effect_id ? { ...e, status: 'DISPATCHING', reservation: 'CONSUMED', observed_at: event.occurred_at } : e) }; break;
      }
      case 'observed': next = observeEffect(next, data.effect_id, data.observation as GovernanceObservation, event.occurred_at); break;
      case 'candidate': assertGovernanceCandidateV4(previous, data.candidate as GovernanceCandidateV4); next = { ...next, candidate: data.candidate as GovernanceCandidateV4, acceptance: 'OWNER_ACCEPTANCE_PENDING' }; break;
      case 'decision': {
        if (!receipt || !previous.candidate) invalid(); assertGovernanceCandidateV4(previous, previous.candidate); const d = receipt.decision;
        if ((d.action !== 'ACCEPT' && d.action !== 'REJECT') || d.payload.candidate_digest !== previous.candidate.digest || d.payload.requirements_revision !== previous.requirements.revision) invalid('STALE_DECISION');
        if (d.action === 'ACCEPT') next = { ...next, control_state: 'ACCEPTED', acceptance: 'ACCEPTED' }; else { if (!receipt.reason) invalid(); next = { ...next, acceptance: 'REJECTED' }; }
        next = { ...next, receipts: [...previous.receipts, receipt], revision: previous.revision + 1 }; break;
      }
      default: invalid();
    }
    next = { ...next, has_unknown: next.effects.some(e => e.status === 'UNKNOWN' || e.verification_status === 'UNKNOWN' || ['REQUESTED', 'FAILED', 'UNKNOWN'].includes(e.cancel_status)),
      last_seen_ms: Math.max(previous.last_seen_ms, floor), updated_at: event.occurred_at, last_event_seq: event.seq, last_event_hash: event.event_hash };
  }
  if (binding.revision !== next.revision || event.fencing_token !== next.lease.fencing_token || next.requirements_revision !== next.requirements.revision) invalid(); return next;
}
