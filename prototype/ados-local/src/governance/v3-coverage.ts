import { hashCanonical } from '../canonical/index.js';
import type { JsonValue } from '../types.js';
import { CALIBRATION_ARTIFACTS } from '../profiles/calibration/index.js';
import { governanceEffectTerminal, governanceScopeMatches } from './storage-types.js';
import type { RequirementCoverageV2 } from './v2-types.js';
import { currentModelContextV3 } from './v3-wire.js';
import { scientificObservationDigestV3, governanceCandidateDigestV3, type GovernanceCandidateV3, type GovernanceRecordV3 } from './v3-types.js';

export const CALIBRATION_FACT_REFS_V3 = ['analysis.n','analysis.intercept','analysis.slope','analysis.SSE','analysis.residual_standard_deviation','analysis.R2','analysis.R2_status','verification.status','input.digest'] as const;
export function coverageV3(record:GovernanceRecordV3):readonly RequirementCoverageV2[] {
  return record.requirements.items.map(requirement=>{
    const operation=record.seed.capabilities.find(op=>op.operation_ref===requirement.operation_ref);
    const effect=record.effects.find(effect=>operation&&governanceScopeMatches(operation.scope,effect.action)&&effect.logical_key===operation.operation_ref&&effect.status==='SUCCEEDED'&&effect.verification_status==='PASS'&&
      record.proposal_links.some(link=>link.effect_id===effect.effect_id&&link.action_digest===effect.action_digest)&&requirement.verifier_ref===operation.verifier_ref&&
      requirement.required_artifact_kinds.every(kind=>{const pair=CALIBRATION_ARTIFACTS.find(pair=>pair[1]===kind);return pair&&effect.artifacts.some(a=>a.path.replaceAll('\\','/').endsWith('/'+pair[0]));}));
    return {requirement_id:requirement.requirement_id,operation_ref:requirement.operation_ref,verifier_ref:requirement.verifier_ref,effect_id:effect?.effect_id??null,status:effect?'COVERED':'MISSING',artifacts:effect?[...effect.artifacts]:[],reason:effect?'实际科学产物已通过独立数值核验':'缺少已验证的科学产物'};
  });
}
export function buildCandidateV3(record:GovernanceRecordV3):GovernanceCandidateV3|null {
  const coverage=coverageV3(record),observationDigest=scientificObservationDigestV3(record);
  if(record.grant===null||record.acceptance==='REJECTED'||['CANCELLED','ACCEPTED'].includes(record.control_state)||record.has_unknown||record.effects.some(e=>!governanceEffectTerminal(e)||['REQUESTED','FAILED','UNKNOWN'].includes(e.cancel_status))||coverage.some(c=>c.status!=='COVERED')||!observationDigest||record.model_calls.some(c=>['PREPARED','DISPATCH_MARKED','UNKNOWN'].includes(c.status)))return null;
  const explanation=[...record.model_calls].reverse().find(call=>call.status==='SUCCEEDED'&&call.turn_kind==='observation'&&currentModelContextV3(record,call.context)&&call.context.observation_digest===observationDigest&&call.response?.complete&&call.response.body&&call.response.text_digest&&call.response.result?.kind==='explain'&&Array.isArray(call.response.result.fact_refs)&&call.response.result.fact_refs.length>0&&call.response.result.fact_refs.every(ref=>(CALIBRATION_FACT_REFS_V3 as readonly unknown[]).includes(ref)));
  if(!explanation)return null;
  const effect_ids=coverage.map(c=>c.effect_id!),artifacts=record.effects.filter(e=>effect_ids.includes(e.effect_id)).flatMap(e=>e.artifacts).map(a=>({...a})).sort((a,b)=>a.path.localeCompare(b.path,'en'));
  const body:Omit<GovernanceCandidateV3,'digest'>={schema_version:'governance-candidate/v0.3',requirements_revision:record.requirements.revision,requirements_digest:hashCanonical(record.requirements as unknown as JsonValue),pinned_digest:record.seed.pinned_digest,profile_digest:record.seed.profile_digest,input_digest:record.seed.inputs.input_digest as string,coverage,effect_ids,artifacts,
    explanation_call_id:explanation.call_id,explanation_digest:hashCanonical({context:explanation.context as unknown as JsonValue,response:explanation.response as unknown as JsonValue}),model_history_digest:hashCanonical(record.model_calls as unknown as JsonValue),
    summary:{scientific_observation_digest:observationDigest,model_explanation_status:'MODEL_GENERATED_NOT_SCIENTIFICALLY_PROVEN',control_identity:record.seed.synthetic?'SYNTHETIC_CONTROL':'LOCAL_OWNER',model_calls:record.model_calls as unknown as JsonValue,sources:record.sources as unknown as JsonValue,proposal_links:record.proposal_links as unknown as JsonValue}};
  return {...body,digest:governanceCandidateDigestV3(body)};
}
