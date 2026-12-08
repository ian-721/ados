import { parseStrictJson } from '../authority/wire.js';
import { evaluateAdmission, resumeAuthority, type GovernanceGrant } from '../authority/governance.js';
import { governanceActionDigest, type GovernanceEffect, type GovernanceLease, type GovernanceObservation } from './storage-types.js';
import type { GovernanceStoredEvent } from './storage-reducer.js';
import { exactV2 as exact, textV2 as text, digestV2 as digest, naturalV2 as natural, timeV2 as time, sameV2 as same } from './v2-wire.js';
import { cancelEffect, orphanEffect, restrictEffects, assertNewEffect, observeEffect } from './common-effects.js';
import { buildCandidateV3, CALIBRATION_FACT_REFS_V3 } from './v3-coverage.js';
import { governanceCardDigestV3, modelSendCountV3, scientificObservationDigestV3, type GovernanceRecordV3, type GovernanceSeedV3, type GovernanceReceiptV3, type GovernanceCandidateV3, type ModelCallV3, type ModelResponseV3, type ProposalSourceV3 } from './v3-types.js';
import { validateSeedV3, validateReceiptV3, validateRequirementsV3, validatePlanV3, validateSourceV3, actionFromSourceV3, validateModelCallV3, validateModelResponseV3, currentModelContextV3 } from './v3-wire.js';
import type { ProposalLinkV2 } from './v2-types.js';

const SUFFIXES=['created','lease','approved','control','source','plan','admitted','linked','dispatching','observed','candidate','decision','model_prepared','model_dispatch','model_finished'] as const;
export const V3_EVENT_TYPES=new Set<string>(SUFFIXES.map(suffix=>'governance.v3.'+suffix));
function invalid(reason='GOVERNANCE_EVENT_INVALID'):never {throw new Error(reason);}
function leaseValid(value:unknown):asserts value is GovernanceLease {exact(value,['delegation_id','holder_id','fencing_token','expires_at','live']);text(value.delegation_id);text(value.holder_id);natural(value.fencing_token,1);time(value.expires_at);if(typeof value.live!=='boolean')invalid();}
function validateLink(record:GovernanceRecordV3,value:unknown,effect:GovernanceEffect):asserts value is ProposalLinkV2 {
  exact(value,['source_record_id','action_digest','effect_id']);text(value.source_record_id);digest(value.action_digest);text(value.effect_id);
  const source=record.sources.find(s=>s.source_record_id===value.source_record_id);if(!source||record.proposal_links.some(l=>l.source_record_id===value.source_record_id))invalid();validateSourceV3(source,record);
  const action=actionFromSourceV3(record,source);if(value.effect_id!==effect.effect_id||value.action_digest!==governanceActionDigest(action)||value.action_digest!==effect.action_digest||!same(action,effect.action)||!record.plan.operation_refs.includes(action.logical_key))invalid('PROPOSAL_SOURCE_CONFLICT');
}
export function assertGovernanceCandidateV3(record:GovernanceRecordV3,value:GovernanceCandidateV3):void {const expected=buildCandidateV3(record);if(!expected||!same(expected,value))invalid('GOVERNANCE_CANDIDATE_INVALID');}
/** Policy and context checks run in the same transaction as the durable send marker. */
export function assertModelAdmissionV3(record:GovernanceRecordV3,call:ModelCallV3,at:number,alreadyMarked=false):void {
  if(record.control_state!=='OPEN'||!record.grant||at<record.grant.not_before_ms||at>=record.grant.expires_at_ms||at>=Date.parse(record.seed.model_policy.expiresAt))invalid('AUTHORITY_CLOSED');
  if(at<record.last_seen_ms)invalid('CLOCK_UNTRUSTED');
  if(record.has_unknown||record.model_calls.some(c=>c.status==='UNKNOWN'))invalid('MODEL_CALL_UNKNOWN');
  if(!currentModelContextV3(record,call.context)||call.task_id!==record.delegation_id)invalid('STALE_MODEL_CONTEXT');
  const observed=scientificObservationDigestV3(record);
  if(call.turn_kind==='proposal'&&call.context.observation_digest!==null||call.turn_kind==='observation'&&(!observed||call.context.observation_digest!==observed))invalid('MODEL_OBSERVATION_UNVERIFIED');
  if(record.model_calls.some(c=>c.call_id!==call.call_id&&['PREPARED','DISPATCH_MARKED'].includes(c.status)))invalid('MODEL_CALL_ACTIVE');
  if(modelSendCountV3(record)-(alreadyMarked?1:0)>=record.seed.model_policy.maxAttempts)invalid('MODEL_BUDGET_EXCEEDED');
  if(call.request.bytes>record.seed.model_policy.maxRequestBytes)invalid('MODEL_BODY_LIMIT');
}
export function reduceGovernanceEventV3(previous:GovernanceRecordV3|undefined,event:GovernanceStoredEvent):GovernanceRecordV3 {
  if(!V3_EVENT_TYPES.has(event.event_type))invalid('UNSUPPORTED_GOVERNANCE_VERSION');
  const payload=parseStrictJson(event.payload_jcs);exact(payload,['schema_version','event_binding','observed_time_floor_ms','data']);const binding=payload.event_binding;
  exact(binding,['binding_version','subject_kind','delegation_id','pinned_digest','revision']);
  if(payload.schema_version!=='governance-event/v0.3'||binding.binding_version!=='governance-binding/v0.3'||binding.subject_kind!=='governance-delegation'||binding.delegation_id!==event.run_id||!event.run_id.startsWith('gov:'))invalid();
  digest(binding.pinned_digest);natural(binding.revision,1);natural(payload.observed_time_floor_ms);time(event.occurred_at);
  const at=Date.parse(event.occurred_at),floor=payload.observed_time_floor_ms;if(floor<at)invalid();const data=payload.data;
  const keyMap:Record<string,readonly string[]>={created:['seed','lease'],lease:['lease'],approved:['receipt','grant'],control:['receipt'],source:['source'],plan:['plan','authenticated_subject'],admitted:['effect','link'],linked:['link'],dispatching:['effect_id'],observed:['effect_id','observation'],candidate:['candidate'],decision:['receipt'],model_prepared:['call'],model_dispatch:['call_id'],model_finished:['call_id','status','response','reason']};
  const suffix=event.event_type.slice('governance.v3.'.length);exact(data,keyMap[suffix]!);let next:GovernanceRecordV3;
  if(suffix==='created'){
    if(previous)invalid();validateSeedV3(data.seed);leaseValid(data.lease);const seed:GovernanceSeedV3=data.seed,lease=data.lease;
    if(seed.delegation_id!==event.run_id||seed.pinned_digest!==binding.pinned_digest||lease.delegation_id!==event.run_id||lease.fencing_token!==1||!lease.live||Date.parse(lease.expires_at)<=at)invalid();
    next={schema_version:'governance-delegation/v0.3',seed,delegation_id:seed.delegation_id,subject:seed.subject,revision:1,requirements_revision:seed.requirements.revision,requirements:seed.requirements,plan:seed.plan,sources:[],proposal_links:[],model_calls:[],control_state:'OPEN',grant:null,consumed:0,has_unknown:false,current_scope:seed.proposed_scope,current_max_effects:seed.max_effects,effects:[],receipts:[],lease,candidate:null,acceptance:'OWNER_ACCEPTANCE_PENDING',last_seen_ms:floor,updated_at:event.occurred_at,last_event_seq:event.seq,last_event_hash:event.event_hash};
  }else{
    if(!previous||previous.schema_version!=='governance-delegation/v0.3'||binding.pinned_digest!==previous.seed.pinned_digest||floor<previous.last_seen_ms)invalid();
    const receipt=data.receipt as GovernanceReceiptV3|undefined;
    if(suffix!=='lease'&&(!previous.lease.live||event.fencing_token!==previous.lease.fencing_token))invalid('LEASE_FENCED');
    const limited=suffix==='observed'||suffix==='model_finished'||suffix==='control'&&['PAUSE','CANCEL'].includes(receipt?.decision.action??'');
    if(suffix!=='lease'&&!limited&&at>=Date.parse(previous.lease.expires_at))invalid('LEASE_FENCED');next={...previous};
    if(receipt){validateReceiptV3(receipt);if(receipt.actor_id!==previous.seed.owner_actor_id||receipt.delegation_id!==previous.delegation_id||receipt.decision.expected_revision!==previous.revision||receipt.decision.card_digest!==governanceCardDigestV3(previous)||previous.receipts.some(r=>r.receipt_id===receipt.receipt_id)||previous.seed.synthetic!==(receipt.authn_method==='synthetic')||Date.parse(receipt.issued_at)>at||Date.parse(receipt.issued_at)<at-300000)invalid('STALE_DECISION');}
    switch(suffix){
      case 'lease':{
        leaseValid(data.lease);const lease=data.lease;if(lease.delegation_id!==previous.delegation_id||lease.fencing_token<previous.lease.fencing_token||lease.fencing_token>previous.lease.fencing_token+1||lease.fencing_token===previous.lease.fencing_token&&lease.holder_id!==previous.lease.holder_id)invalid();
        if(lease.fencing_token===previous.lease.fencing_token+1){if(previous.lease.live&&Date.parse(previous.lease.expires_at)>at||!lease.live||Date.parse(lease.expires_at)<=at)invalid();const effects=previous.effects.map(e=>orphanEffect(e,event.occurred_at));const calls=previous.model_calls.map(c=>c.status==='DISPATCH_MARKED'?{...c,status:'UNKNOWN' as const,reason:'HOST_INTERRUPTED_MODEL_SEND_UNCONFIRMED'}:c);next={...next,effects,model_calls:calls,...(same(effects,previous.effects)&&same(calls,previous.model_calls)?{}:{candidate:null})};}
        else if(!previous.lease.live||lease.live&&(at<previous.last_seen_ms||Date.parse(lease.expires_at)<=at)||!lease.live&&lease.expires_at!==previous.lease.expires_at)invalid();next={...next,lease};break;
      }
      case 'approved':{
        const grant=data.grant as GovernanceGrant;exact(grant,['grant_id','issuer','subject','delegation_id','not_before_ms','expires_at_ms','max_effects','allowed_actions']);
        if(!receipt||receipt.decision.action!=='APPROVE'||previous.grant||previous.control_state!=='OPEN'||grant.issuer!==receipt.actor_id||grant.grant_id!==previous.delegation_id+':grant:'+receipt.receipt_id||grant.subject!==previous.subject||grant.delegation_id!==previous.delegation_id||grant.max_effects!==previous.current_max_effects||!same(grant.allowed_actions,previous.current_scope)||grant.not_before_ms!==at||grant.expires_at_ms!==at+3600000||Date.parse(previous.seed.model_policy.expiresAt)<=at||Date.parse(previous.seed.model_policy.expiresAt)>grant.expires_at_ms)invalid();next={...next,grant,revision:previous.revision+1,receipts:[...previous.receipts,receipt]};break;
      }
      case 'control':{
        if(!receipt||['CANCELLED','ACCEPTED'].includes(previous.control_state))invalid();const d=receipt.decision;
        switch(d.action){case 'PAUSE':next={...next,control_state:'PAUSED'};break;
          case 'RESUME':if(previous.control_state!=='PAUSED'||!previous.grant||previous.has_unknown||previous.model_calls.some(c=>['DISPATCH_MARKED','UNKNOWN'].includes(c.status))||at>=previous.grant.expires_at_ms||at<previous.last_seen_ms)invalid();next={...next,control_state:resumeAuthority(previous).control_state};break;
          case 'CANCEL':{const effects=previous.effects.map(e=>cancelEffect(e,event.occurred_at,'OWNER_CANCEL_REQUESTED'));next={...next,control_state:'CANCELLED',effects,consumed:effects.filter(e=>e.reservation!=='RELEASED').length};break;}
          case 'RESTRICT_PERMISSION':next=restrictEffects(next,d.payload.permission,event.occurred_at);break;
          case 'REVISE_REQUIREMENTS':case 'APPLY_CHANGE':validateRequirementsV3(d.payload.requirements,previous.seed.capabilities);if(d.payload.requirements.revision!==previous.requirements.revision+1)invalid('STALE_DECISION');if(d.action==='APPLY_CHANGE')next=restrictEffects(next,d.payload.permission,event.occurred_at);next={...next,requirements:d.payload.requirements,requirements_revision:d.payload.requirements.revision,acceptance:'OWNER_ACCEPTANCE_PENDING'};break;
          default:invalid();}
        next={...next,revision:previous.revision+1,receipts:[...previous.receipts,receipt],candidate:null};break;
      }
      case 'plan':validatePlanV3(data.plan,previous.seed.capabilities);if(data.authenticated_subject!==previous.subject||data.plan.revision!==previous.plan.revision+1||['CANCELLED','ACCEPTED'].includes(previous.control_state))invalid();next={...next,plan:data.plan,revision:previous.revision+1,candidate:null};break;
      case 'source':{const source=data.source as ProposalSourceV3;validateSourceV3(source,previous);if(previous.control_state!=='OPEN'||previous.sources.some(s=>s.source_record_id===source.source_record_id)||Date.parse(source.created_at)>at)invalid();next={...next,sources:[...previous.sources,source],candidate:null};break;}
      case 'admitted':{const effect=data.effect as GovernanceEffect;assertNewEffect(previous,effect,event.occurred_at);validateLink(previous,data.link,effect);next={...next,effects:[...previous.effects,effect],proposal_links:[...previous.proposal_links,data.link],consumed:previous.consumed+1,candidate:null};break;}
      case 'linked':{const link=data.link as ProposalLinkV2,effect=previous.effects.find(e=>e.effect_id===link?.effect_id);if(!effect||['CANCELLED','ACCEPTED'].includes(previous.control_state))invalid();validateLink(previous,link,effect);next={...next,proposal_links:[...previous.proposal_links,link],candidate:null};break;}
      case 'dispatching':{const effect=previous.effects.find(e=>e.effect_id===data.effect_id);if(!effect||effect.status!=='INTENT_RECORDED'||effect.reservation!=='RESERVED'||!previous.plan.operation_refs.includes(effect.logical_key)||!previous.proposal_links.some(l=>l.effect_id===effect.effect_id))invalid();if(evaluateAdmission({...previous,consumed:Math.max(0,previous.consumed-1)},effect.action,{now_ms:at,expected_revision:previous.revision,clock_trusted:at>=previous.last_seen_ms}).decision!=='ALLOW')invalid();next={...next,effects:previous.effects.map(e=>e.effect_id===effect.effect_id?{...e,status:'DISPATCHING',reservation:'CONSUMED',observed_at:event.occurred_at}:e)};break;}
      case 'observed':next=observeEffect(next,data.effect_id,data.observation as GovernanceObservation,event.occurred_at);break;
      case 'candidate':assertGovernanceCandidateV3(previous,data.candidate as GovernanceCandidateV3);next={...next,candidate:data.candidate as GovernanceCandidateV3,acceptance:'OWNER_ACCEPTANCE_PENDING'};break;
      case 'decision':{if(!receipt||!previous.candidate)invalid();assertGovernanceCandidateV3(previous,previous.candidate);const d=receipt.decision;if((d.action!=='ACCEPT'&&d.action!=='REJECT')||d.payload.candidate_digest!==previous.candidate.digest||d.payload.requirements_revision!==previous.requirements.revision)invalid('STALE_DECISION');if(d.action==='ACCEPT')next={...next,control_state:'ACCEPTED',acceptance:'ACCEPTED'};else {if(!receipt.reason)invalid();next={...next,acceptance:'REJECTED'};}next={...next,receipts:[...previous.receipts,receipt],revision:previous.revision+1};break;}
      case 'model_prepared':{
        const call=data.call as ModelCallV3;validateModelCallV3(call);if(call.status!=='PREPARED'||call.send_sequence!==null||call.sent_at!==null||call.returned_at!==null||call.response!==null||previous.model_calls.some(c=>c.call_id===call.call_id)||Date.parse(call.prepared_at)>at||call.source_kind==='synthetic_test'&&!previous.seed.synthetic)invalid('MODEL_CALL_INVALID');assertModelAdmissionV3(previous,call,at);next={...next,model_calls:[...previous.model_calls,call],candidate:null};break;
      }
      case 'model_dispatch':{const call=previous.model_calls.find(c=>c.call_id===data.call_id);if(!call||call.status!=='PREPARED')invalid('MODEL_CALL_NOT_PREPARED');assertModelAdmissionV3(previous,call,at);next={...next,model_calls:previous.model_calls.map(c=>c.call_id===call.call_id?{...c,status:'DISPATCH_MARKED',send_sequence:modelSendCountV3(previous)+1,sent_at:event.occurred_at}:c),candidate:null};break;}
      case 'model_finished':{
        const call=previous.model_calls.find(c=>c.call_id===data.call_id),status=data.status as ModelCallV3['status'],response=data.response as ModelResponseV3|null;text(data.reason,4096,true);
        if(!call||!['PREPARED','DISPATCH_MARKED'].includes(call.status)||!['SUCCEEDED','FAILED','STALE','NOT_SENT','UNKNOWN'].includes(status)||call.status==='PREPARED'&&!['NOT_SENT','STALE'].includes(status)||call.status==='DISPATCH_MARKED'&&status==='NOT_SENT')invalid('MODEL_CALL_TRANSITION_INVALID');
        if(response!==null)validateModelResponseV3(response);
        if(response!==null&&(Date.parse(response.started_at)<Date.parse(call.sent_at??call.prepared_at)||Date.parse(response.completed_at)>at))invalid('MODEL_TRANSPORT_TIME_INVALID');
        if(call.status==='PREPARED'&&response!==null)invalid('MODEL_RESPONSE_BEFORE_SEND');
        if(status==='SUCCEEDED'){
          if(!response?.complete||!response.body||!response.text||!response.result||response.http_status===null||response.http_status<200||response.http_status>=300)invalid('MODEL_RESPONSE_INVALID');
          if(!currentModelContextV3(previous,call.context)||previous.control_state!=='OPEN'||!previous.grant||at>=previous.grant.expires_at_ms||at>=Date.parse(previous.seed.model_policy.expiresAt))invalid('STALE_MODEL_CONTEXT');
          if(call.turn_kind==='proposal'&&!['propose','need_input','unsupported','stop'].includes(response.result.kind as string)||call.turn_kind==='observation'&&!['explain','need_input','stop'].includes(response.result.kind as string))invalid('MODEL_TURN_INVALID');
          if(response.returned_model!==null&&!previous.seed.model_policy.binding.compatibleReturnedModels.includes(response.returned_model))invalid('MODEL_ID_MISMATCH');
          if(response.result.kind==='explain'&&(!Array.isArray(response.result.fact_refs)||response.result.fact_refs.some(ref=>!(CALIBRATION_FACT_REFS_V3 as readonly unknown[]).includes(ref))||call.context.observation_digest!==scientificObservationDigestV3(previous)))invalid('MODEL_FACT_REF_INVALID');
        }
        next={...next,model_calls:previous.model_calls.map(c=>c.call_id===call.call_id?{...c,status,response,reason:data.reason as string,returned_at:response===null?null:event.occurred_at}:c),candidate:null};break;
      }
      default:invalid();
    }
    next={...next,has_unknown:next.effects.some(e=>e.status==='UNKNOWN'||e.verification_status==='UNKNOWN'||['REQUESTED','FAILED','UNKNOWN'].includes(e.cancel_status))||next.model_calls.some(c=>c.status==='UNKNOWN'),last_seen_ms:Math.max(previous.last_seen_ms,floor),updated_at:event.occurred_at,last_event_seq:event.seq,last_event_hash:event.event_hash};
  }
  if(binding.revision!==next.revision||event.fencing_token!==next.lease.fencing_token||next.requirements_revision!==next.requirements.revision)invalid();return next;
}
