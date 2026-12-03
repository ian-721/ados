import { hashCanonical } from '../canonical/index.js';
import type { JsonValue } from '../types.js';
import { governanceEffectTerminal, governanceScopeMatches } from './storage-types.js';
import { governanceCandidateDigestV2, type GovernanceCandidateV2, type GovernanceRecordV2, type RequirementCoverageV2 } from './v2-types.js';

const artifactSuffix: Readonly<Record<string,string>> = {
  'signal-json':'result.json','signal-svg':'chart.svg','signal-html':'result.html',
  'software-candidate':'fixture/src/add.mjs','software-diff':'verified.diff','software-test-record':'verification.json',
};
/** Coverage concerns immutable operation identity and verified history, never today's permission. */
export function coverageV2(record: GovernanceRecordV2): readonly RequirementCoverageV2[] {
  return record.requirements.items.map(requirement => {
    const operation=record.seed.capabilities.find(op=>op.operation_ref===requirement.operation_ref)!;
    const effect=record.effects.find(effect=>operation && governanceScopeMatches(operation.scope,effect.action) &&
      effect.action.logical_key===operation.operation_ref && effect.status==='SUCCEEDED' && effect.verification_status==='PASS' &&
      record.proposal_links.some(link=>link.effect_id===effect.effect_id && link.action_digest===effect.action_digest) &&
      requirement.verifier_ref===operation.verifier_ref && requirement.required_artifact_kinds.every(kind=>
        artifactSuffix[kind]!==undefined && effect.artifacts.some(artifact=>artifact.path.endsWith('/'+artifactSuffix[kind]))));
    return { requirement_id:requirement.requirement_id,operation_ref:requirement.operation_ref,verifier_ref:requirement.verifier_ref,
      effect_id:effect?.effect_id??null,status:effect?'COVERED':'MISSING',artifacts:effect?[...effect.artifacts]:[],
      reason:effect?'合法执行产物已通过独立 verifier':'缺少与当前要求、输入和方法相符的已验证成果' };
  });
}
export function buildCandidateV2(record: GovernanceRecordV2): GovernanceCandidateV2|null {
  const coverage=coverageV2(record);
  if(record.grant===null || record.acceptance==='REJECTED' || ['CANCELLED','ACCEPTED'].includes(record.control_state) || record.has_unknown ||
    record.effects.some(effect=>!governanceEffectTerminal(effect)||['REQUESTED','FAILED','UNKNOWN'].includes(effect.cancel_status)) ||
    coverage.length===0 || coverage.some(item=>item.status!=='COVERED')) return null;
  const effect_ids=[...new Set(coverage.map(item=>item.effect_id!))].sort();
  const artifacts=record.effects.filter(effect=>effect_ids.includes(effect.effect_id)).flatMap(effect=>effect.artifacts)
    .map(artifact=>({...artifact})).sort((a,b)=>a.path.localeCompare(b.path,'en'));
  const body:Omit<GovernanceCandidateV2,'digest'>={schema_version:'governance-candidate/v0.2',requirements_revision:record.requirements.revision,
    requirements_digest:hashCanonical(record.requirements as unknown as JsonValue),pinned_digest:record.seed.pinned_digest,
    profile_digest:record.seed.profile_digest,input_digest:record.seed.inputs.input_digest as string,coverage,effect_ids,artifacts,
    summary:{profile_id:record.seed.profile_id,requirements_revision:record.requirements.revision,
      attempts:record.effects.map(effect=>({effect_id:effect.effect_id,action:effect.action as unknown as JsonValue,status:effect.status,
        verification_status:effect.verification_status,cancel_status:effect.cancel_status,evidence:effect.evidence,reason:effect.reason})),
      sources:record.sources as unknown as JsonValue,proposal_links:record.proposal_links as unknown as JsonValue}};
  return {...body,digest:governanceCandidateDigestV2(body)};
}
