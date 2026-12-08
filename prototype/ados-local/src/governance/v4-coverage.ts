import { hashCanonical } from '../canonical/index.js';
import type { JsonValue } from '../types.js';
import { CALIBRATION_ARTIFACTS } from '../profiles/calibration/index.js';
import { governanceEffectTerminal, governanceScopeMatches } from './storage-types.js';
import type { RequirementCoverageV2 } from './v2-types.js';
import { governanceCandidateDigestV4, type GovernanceCandidateV4, type GovernanceRecordV4, type ResultReceiptV4 } from './v4-types.js';
import { validateScientificFactsV4 } from './v4-wire.js';

export function coverageV4(record: GovernanceRecordV4): readonly RequirementCoverageV2[] {
  return record.requirements.items.map(requirement => {
    const operation = record.seed.capabilities.find(op => op.operation_ref === requirement.operation_ref);
    const effect = record.effects.find(effect => operation && governanceScopeMatches(operation.scope, effect.action) &&
      effect.logical_key === operation.operation_ref && effect.status === 'SUCCEEDED' && effect.verification_status === 'PASS' && effect.cancel_status === 'NONE' &&
      record.proposal_links.some(link => link.effect_id === effect.effect_id && link.action_digest === effect.action_digest) && requirement.verifier_ref === operation.verifier_ref &&
      requirement.required_artifact_kinds.every(kind => { const pair = CALIBRATION_ARTIFACTS.find(pair => pair[1] === kind); return pair && effect.artifacts.some(a => a.path.replaceAll('\\', '/').endsWith('/' + pair[0])); }));
    return { requirement_id: requirement.requirement_id, operation_ref: requirement.operation_ref, verifier_ref: requirement.verifier_ref,
      effect_id: effect?.effect_id ?? null, status: effect ? 'COVERED' : 'MISSING', artifacts: effect ? [...effect.artifacts] : [],
      reason: effect ? '实际科学产物已通过独立数值核验' : '缺少已验证的科学产物' };
  });
}
/** Pure projection of the original source-linked verified observation; no clock, HTTP identity, or candidate cycle. */
export function resultReceiptV4(record: GovernanceRecordV4): ResultReceiptV4 | null {
  const coverage = coverageV4(record);
  if (coverage.length !== 1 || coverage[0]!.status !== 'COVERED') return null;
  const effect = record.effects.find(e => e.effect_id === coverage[0]!.effect_id)!;
  const link = record.proposal_links.find(l => l.effect_id === effect.effect_id && l.action_digest === effect.action_digest)!;
  const source = record.sources.find(s => s.source_record_id === link.source_record_id);
  if (!source) return null;
  const facts = effect.evidence.scientific_facts; validateScientificFactsV4(facts);
  const body: Omit<ResultReceiptV4, 'digest'> = {
    schema_version: 'governance-result/v0.4', delegation_id: record.delegation_id, source_record_id: source.source_record_id,
    source_digest: hashCanonical(source as unknown as JsonValue), operation_ref: effect.logical_key, action_digest: effect.action_digest,
    effect_id: effect.effect_id, input_digest: record.seed.inputs.input_digest as string, verifier_ref: coverage[0]!.verifier_ref,
    observation_digest: hashCanonical({ evidence: effect.evidence, artifacts: effect.artifacts as unknown as JsonValue,
      verification_status: effect.verification_status, status: effect.status }), facts,
    artifacts: CALIBRATION_ARTIFACTS.map(([name, kind]) => ({ kind, artifact_ref: `${record.delegation_id}/${effect.effect_id}/${name}`,
      digest: effect.artifacts.find(a => a.path.replaceAll('\\', '/').endsWith('/' + name))!.digest })),
  };
  return { ...body, digest: hashCanonical(body as unknown as JsonValue) };
}
export function buildCandidateV4(record: GovernanceRecordV4): GovernanceCandidateV4 | null {
  const coverage = coverageV4(record);
  if (record.grant === null || record.acceptance === 'REJECTED' || ['CANCELLED', 'ACCEPTED'].includes(record.control_state) || record.has_unknown ||
      record.effects.some(e => !governanceEffectTerminal(e) || ['REQUESTED', 'FAILED', 'UNKNOWN'].includes(e.cancel_status)) || coverage.some(c => c.status !== 'COVERED')) return null;
  const result = resultReceiptV4(record); if (!result) return null;
  const effect_ids = coverage.map(c => c.effect_id!);
  const artifacts = record.effects.filter(e => effect_ids.includes(e.effect_id)).flatMap(e => e.artifacts)
    .filter(a => CALIBRATION_ARTIFACTS.some(([name]) => a.path.replaceAll('\\', '/').endsWith('/' + name)))
    .map(a => ({ ...a })).sort((a, b) => a.path.localeCompare(b.path, 'en'));
  const body: Omit<GovernanceCandidateV4, 'digest'> = { schema_version: 'governance-candidate/v0.4', requirements_revision: record.requirements.revision,
    requirements_digest: hashCanonical(record.requirements as unknown as JsonValue), pinned_digest: record.seed.pinned_digest,
    profile_digest: record.seed.profile_digest, input_digest: record.seed.inputs.input_digest as string, coverage, effect_ids, artifacts, result,
    summary: { control_identity: record.seed.synthetic ? 'SYNTHETIC_CONTROL' : 'LOCAL_OWNER', result_digest: result.digest,
      source_record_id: result.source_record_id, action_digest: result.action_digest, effect_id: result.effect_id,
      native_explanation: 'EXTERNAL_CONVERSATION_NOT_SCIENTIFICALLY_VERIFIED', provider_model: null, provider_usage: null } };
  return { ...body, digest: governanceCandidateDigestV4(body) };
}
