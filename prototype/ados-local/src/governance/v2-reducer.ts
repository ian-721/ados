import { parseStrictJson } from '../authority/wire.js';
import { evaluateAdmission, restrictAuthority, resumeAuthority, parseGovernanceAction, type GovernanceGrant, type GovernanceAuthorityState, type GovernanceActionScope } from '../authority/governance.js';
import { governanceActionDigest, governanceEffectTerminal, governanceScopeMatches, type GovernanceEffect,
  type GovernanceLease, type GovernanceObservation, type GovernanceRestriction } from './storage-types.js';
import { validateGovernanceObservation, type GovernanceStoredEvent } from './storage-reducer.js';
import { governanceCardDigestV2, type GovernanceCandidateV2, type GovernanceRecordV2, type GovernanceReceiptV2,
  type GovernanceSeedV2, type ProposalLinkV2, type ProposalSourceV2, type PlanV2 } from './v2-types.js';
import { actionFromSourceV2, exactV2, textV2, digestV2, naturalV2, timeV2, sameV2, validateSeedV2,
  validateReceiptV2, validateRequirementsV2, validatePermissionV2, validatePlanV2, validateSourceV2 } from './v2-wire.js';
import { buildCandidateV2 } from './v2-coverage.js';

export const V2_EVENT_TYPES = new Set(['governance.v2.created','governance.v2.lease','governance.v2.approved',
  'governance.v2.control','governance.v2.source','governance.v2.plan','governance.v2.admitted','governance.v2.linked',
  'governance.v2.dispatching','governance.v2.observed','governance.v2.candidate','governance.v2.decision']);
function invalid(reason='GOVERNANCE_EVENT_INVALID'): never { throw new Error(reason); }
function leaseValid(value:unknown): asserts value is GovernanceLease {
  exactV2(value,['delegation_id','holder_id','fencing_token','expires_at','live']);
  textV2(value.delegation_id);textV2(value.holder_id);naturalV2(value.fencing_token,1);timeV2(value.expires_at);
  if(typeof value.live!=='boolean') invalid();
}
function validateLink(record:GovernanceRecordV2,value:unknown,effect:GovernanceEffect):asserts value is ProposalLinkV2 {
  exactV2(value,['source_record_id','action_digest','effect_id']);textV2(value.source_record_id);digestV2(value.action_digest);textV2(value.effect_id);
  if(record.proposal_links.some(link=>link.source_record_id===value.source_record_id))invalid();
  const source=record.sources.find(source=>source.source_record_id===value.source_record_id);
  if(!source)invalid();
  validateSourceV2(source,record,{currentPlan:true});
  const action=actionFromSourceV2(record,source);
  if(value.action_digest!==governanceActionDigest(action)||value.effect_id!==effect.effect_id||!sameV2(action,effect.action)||effect.action_digest!==value.action_digest)invalid();
}
export function assertGovernanceCandidateV2(record:GovernanceRecordV2,candidate:GovernanceCandidateV2):void {
  exactV2(candidate,['schema_version','requirements_revision','requirements_digest','pinned_digest','profile_digest','input_digest','coverage','effect_ids','artifacts','summary','digest']);
  if(candidate.schema_version!=='governance-candidate/v0.2')invalid('UNSUPPORTED_CAPABILITY:candidate version');
  const expected=buildCandidateV2(record);
  if(expected===null||!sameV2(candidate,expected))invalid('GOVERNANCE_CANDIDATE_INVALID');
}
/** Explicit v2 event semantics. v1 replay continues through the unchanged v1 reducer. */
export function reduceGovernanceEventV2(previous:GovernanceRecordV2|undefined,event:GovernanceStoredEvent):GovernanceRecordV2 {
  if(!V2_EVENT_TYPES.has(event.event_type))invalid('UNSUPPORTED_CAPABILITY:event version');
  const payload=parseStrictJson(event.payload_jcs);exactV2(payload,['schema_version','event_binding','observed_time_floor_ms','data']);
  const binding=payload.event_binding;exactV2(binding,['binding_version','subject_kind','delegation_id','pinned_digest','revision']);
  if(payload.schema_version!=='governance-event/v0.2'||binding.binding_version!=='governance-binding/v0.2'||binding.subject_kind!=='governance-delegation'||binding.delegation_id!==event.run_id||!event.run_id.startsWith('gov:'))invalid();
  digestV2(binding.pinned_digest);naturalV2(binding.revision,1);naturalV2(payload.observed_time_floor_ms);timeV2(event.occurred_at);
  const at=Date.parse(event.occurred_at),timeFloor=payload.observed_time_floor_ms;
  if(timeFloor<at)invalid();
  const data=payload.data;
  const keys:Record<string,readonly string[]>={
    'governance.v2.created':['seed','lease'],'governance.v2.lease':['lease'],'governance.v2.approved':['receipt','grant'],
    'governance.v2.control':['receipt'],'governance.v2.source':['source'],'governance.v2.plan':['plan','authenticated_subject'],
    'governance.v2.admitted':['effect','link'],'governance.v2.linked':['link'],'governance.v2.dispatching':['effect_id'],
    'governance.v2.observed':['effect_id','observation'],'governance.v2.candidate':['candidate'],'governance.v2.decision':['receipt'],
  };exactV2(data,keys[event.event_type]!);
  let next:GovernanceRecordV2;
  if(event.event_type==='governance.v2.created') {
    if(previous!==undefined)invalid();
    validateSeedV2(data.seed);leaseValid(data.lease);
    const seed:GovernanceSeedV2=data.seed,lease:GovernanceLease=data.lease;
    if(seed.delegation_id!==event.run_id||binding.pinned_digest!==seed.pinned_digest||lease.delegation_id!==event.run_id||lease.fencing_token!==1||!lease.live||Date.parse(lease.expires_at)<=at)invalid();
    next={schema_version:'governance-delegation/v0.2',seed,delegation_id:seed.delegation_id,subject:seed.subject,revision:1,
      requirements_revision:seed.requirements.revision,requirements:seed.requirements,plan:seed.plan,sources:[],proposal_links:[],
      control_state:'OPEN',grant:null,consumed:0,has_unknown:false,current_scope:seed.proposed_scope,current_max_effects:seed.max_effects,
      effects:[],receipts:[],lease,candidate:null,acceptance:'OWNER_ACCEPTANCE_PENDING',last_seen_ms:timeFloor,
      updated_at:event.occurred_at,last_event_seq:event.seq,last_event_hash:event.event_hash};
  } else {
    if(previous===undefined||previous.schema_version!=='governance-delegation/v0.2'||binding.pinned_digest!==previous.seed.pinned_digest||timeFloor<previous.last_seen_ms)invalid();
    if(event.event_type!=='governance.v2.lease'&&(!previous.lease.live||event.fencing_token!==previous.lease.fencing_token))invalid();
    const receipt=data.receipt as GovernanceReceiptV2|undefined;
    const action=receipt?.decision?.action;
    const limitedObservation=event.event_type==='governance.v2.observed'||(event.event_type==='governance.v2.control'&&(action==='PAUSE'||action==='CANCEL'));
    if(event.event_type!=='governance.v2.lease'&&!limitedObservation&&at>=Date.parse(previous.lease.expires_at))invalid();
    next={...previous};
    if(receipt!==undefined) {
      validateReceiptV2(receipt);
      if(receipt.actor_id!==previous.seed.owner_actor_id||receipt.delegation_id!==previous.delegation_id||receipt.decision.expected_revision!==previous.revision||
        receipt.decision.card_digest!==governanceCardDigestV2(previous)||previous.receipts.some(item=>item.receipt_id===receipt.receipt_id)||
        previous.seed.synthetic!==(receipt.authn_method==='synthetic')||Date.parse(receipt.issued_at)>at||Date.parse(receipt.issued_at)<at-300000)invalid('STALE_DECISION');
    }
    switch(event.event_type) {
      case 'governance.v2.lease': {
        leaseValid(data.lease);const lease=data.lease;
        if(lease.delegation_id!==previous.delegation_id||lease.fencing_token<previous.lease.fencing_token||lease.fencing_token>previous.lease.fencing_token+1||
          (lease.fencing_token===previous.lease.fencing_token&&lease.holder_id!==previous.lease.holder_id))invalid();
        if(lease.fencing_token===previous.lease.fencing_token+1) {
          if((previous.lease.live&&Date.parse(previous.lease.expires_at)>at)||!lease.live||Date.parse(lease.expires_at)<=at)invalid();
          const effects=previous.effects.map(effect=>orphanEffect(effect,event.occurred_at));
          // A new reader/writer lease alone does not invalidate an accepted delivery.
          // Only newly uncertain execution facts remove the current candidate.
          next={...next,effects,...(sameV2(effects,previous.effects)?{}:{candidate:null})};
        } else if(!previous.lease.live||(lease.live&&(at<previous.last_seen_ms||Date.parse(previous.lease.expires_at)<=at||Date.parse(lease.expires_at)<=at))||
          (!lease.live&&lease.expires_at!==previous.lease.expires_at))invalid();
        next={...next,lease};break;
      }
      case 'governance.v2.approved': {
        const grant=data.grant as GovernanceGrant;
        exactV2(grant,['grant_id','issuer','subject','delegation_id','not_before_ms','expires_at_ms','max_effects','allowed_actions']);
        if(!receipt||receipt.decision.action!=='APPROVE'||previous.grant!==null||previous.control_state!=='OPEN'||
          grant.issuer!==receipt.actor_id||grant.grant_id!==previous.delegation_id+':grant:'+receipt.receipt_id||grant.subject!==previous.subject||grant.delegation_id!==previous.delegation_id||
          grant.max_effects!==previous.current_max_effects||!sameV2(grant.allowed_actions,previous.current_scope)||grant.not_before_ms!==at||grant.expires_at_ms!==at+3600000)invalid();
        next={...next,grant,revision:previous.revision+1,receipts:[...previous.receipts,receipt]};break;
      }
      case 'governance.v2.control': {
        if(!receipt||['CANCELLED','ACCEPTED'].includes(previous.control_state))invalid();
        const decision=receipt.decision;
        switch(decision.action) {
          case 'PAUSE':next={...next,control_state:'PAUSED'};break;
          case 'RESUME':
            if(previous.control_state!=='PAUSED'||previous.grant===null||previous.has_unknown||at>=previous.grant.expires_at_ms||at<previous.last_seen_ms)invalid();
            next={...next,control_state:resumeAuthority(previous).control_state};break;
          case 'CANCEL': {
            const effects=previous.effects.map(effect=>cancelEffect(effect,event.occurred_at,'OWNER_CANCEL_REQUESTED'));
            next={...next,control_state:'CANCELLED',effects,consumed:effects.filter(effect=>effect.reservation!=='RELEASED').length};break;
          }
          case 'RESTRICT_PERMISSION':next=restrictEffects(next,decision.payload.permission,event.occurred_at);break;
          case 'REVISE_REQUIREMENTS':case 'APPLY_CHANGE': {
            validateRequirementsV2(decision.payload.requirements,previous.seed.capabilities);
            if(decision.payload.requirements.revision!==previous.requirements.revision+1)invalid('STALE_DECISION');
            if(decision.action==='APPLY_CHANGE')next=restrictEffects(next,decision.payload.permission,event.occurred_at);
            next={...next,requirements:decision.payload.requirements,requirements_revision:decision.payload.requirements.revision,acceptance:'OWNER_ACCEPTANCE_PENDING'};break;
          }
          default:invalid();
        }
        next={...next,revision:previous.revision+1,receipts:[...previous.receipts,receipt],candidate:null};break;
      }
      case 'governance.v2.source': {
        if(['CANCELLED','ACCEPTED'].includes(previous.control_state))invalid('AUTHORITY_CLOSED');
        const source=data.source as ProposalSourceV2;validateSourceV2(source,previous,{currentPlan:true});
        if(previous.sources.some(old=>old.source_record_id===source.source_record_id)||Date.parse(source.created_at)>at)invalid();
        next={...next,sources:[...previous.sources,source],candidate:null};break;
      }
      case 'governance.v2.plan': {
        const plan=data.plan as PlanV2;validatePlanV2(plan,previous.seed.capabilities);
        if(data.authenticated_subject!==previous.subject||plan.revision!==previous.plan.revision+1||['CANCELLED','ACCEPTED'].includes(previous.control_state))invalid();
        next={...next,plan,revision:previous.revision+1};break;
      }
      case 'governance.v2.admitted': {
        const effect=data.effect as GovernanceEffect;
        assertNewEffect(previous,effect,event.occurred_at);
        validateLink(previous,data.link,effect);
        if(evaluateAdmission(previous,effect.action,{now_ms:at,expected_revision:effect.admission_revision,clock_trusted:at>=previous.last_seen_ms}).decision!=='ALLOW')invalid();
        next={...next,effects:[...previous.effects,effect],proposal_links:[...previous.proposal_links,data.link],consumed:previous.consumed+1,candidate:null};break;
      }
      case 'governance.v2.linked': {
        if(['CANCELLED','ACCEPTED'].includes(previous.control_state))invalid('AUTHORITY_CLOSED');
        const link=data.link as ProposalLinkV2;const effect=previous.effects.find(effect=>effect.effect_id===link?.effect_id);
        if(!effect)invalid();validateLink(previous,link,effect);
        next={...next,proposal_links:[...previous.proposal_links,link],candidate:null};break;
      }
      case 'governance.v2.dispatching': {
        const effect=previous.effects.find(effect=>effect.effect_id===data.effect_id);
        if(!effect||effect.status!=='INTENT_RECORDED'||!previous.proposal_links.some(link=>link.effect_id===effect.effect_id))invalid();
        if(evaluateAdmission({...previous,consumed:Math.max(0,previous.consumed-1)},effect.action,{now_ms:at,expected_revision:previous.revision,clock_trusted:at>=previous.last_seen_ms}).decision!=='ALLOW')invalid();
        next={...next,effects:previous.effects.map(old=>old.effect_id===effect.effect_id?{...old,status:'DISPATCHING',reservation:'CONSUMED',observed_at:event.occurred_at}:old)};break;
      }
      case 'governance.v2.observed': {
        next=observeEffect(next,data.effect_id,data.observation as GovernanceObservation,event.occurred_at);break;
      }
      case 'governance.v2.candidate': {
        const candidate=data.candidate as GovernanceCandidateV2;assertGovernanceCandidateV2(previous,candidate);
        next={...next,candidate,acceptance:'OWNER_ACCEPTANCE_PENDING'};break;
      }
      case 'governance.v2.decision': {
        if(!receipt||previous.candidate===null)invalid();assertGovernanceCandidateV2(previous,previous.candidate);
        const decision=receipt.decision;
        if((decision.action!=='ACCEPT'&&decision.action!=='REJECT')||decision.payload.candidate_digest!==previous.candidate.digest||decision.payload.requirements_revision!==previous.requirements.revision)invalid('STALE_DECISION');
        if(decision.action==='ACCEPT')next={...next,control_state:'ACCEPTED',acceptance:'ACCEPTED'};
        else {if(receipt.reason.length===0)invalid();next={...next,acceptance:'REJECTED'};}
        next={...next,receipts:[...previous.receipts,receipt],revision:previous.revision+1};break;
      }
      default:invalid();
    }
    next={...next,has_unknown:next.effects.some(effect=>effect.status==='UNKNOWN'||effect.verification_status==='UNKNOWN'||['REQUESTED','FAILED','UNKNOWN'].includes(effect.cancel_status)),
      last_seen_ms:Math.max(previous.last_seen_ms,timeFloor),updated_at:event.occurred_at,last_event_seq:event.seq,last_event_hash:event.event_hash};
  }
  if(binding.revision!==next.revision||event.fencing_token!==next.lease.fencing_token||next.requirements_revision!==next.requirements.revision)invalid();
  return next;
}

// Shared effect transitions retain the v2 semantics and trusted-module pin.
export function observationOf(effect:GovernanceEffect):GovernanceObservation {
  return {status:effect.status,cancel_status:effect.cancel_status,verification_status:effect.verification_status,
    backend_identity:effect.backend_identity,evidence:effect.evidence,artifacts:effect.artifacts,reason:effect.reason};
}
export function cancelEffect(effect:GovernanceEffect,at:string,reason:string):GovernanceEffect {
  if(governanceEffectTerminal(effect))return effect;
  const unsent=effect.status==='INTENT_RECORDED';
  const observation:GovernanceObservation={...observationOf(effect),status:unsent?'NOT_SENT':effect.status,cancel_status:unsent?'CONFIRMED':'REQUESTED',reason};
  return {...effect,...observation,reservation:unsent?'RELEASED':effect.reservation,observed_at:at,observations:[...effect.observations,observation]};
}
export function orphanEffect(effect:GovernanceEffect,at:string):GovernanceEffect {
  if(!['DISPATCHING','RUNNING'].includes(effect.status))return effect;
  const observation:GovernanceObservation={...observationOf(effect),status:'UNKNOWN',verification_status:'UNKNOWN',
    cancel_status:effect.cancel_status==='REQUESTED'?'UNKNOWN':effect.cancel_status,reason:'HOST_INTERRUPTED_EFFECT_UNCONFIRMED'};
  return {...effect,...observation,observed_at:at,observations:[...effect.observations,observation]};
}
interface EffectRecord extends GovernanceAuthorityState {
  readonly effects:readonly GovernanceEffect[]; readonly current_max_effects:number; readonly current_scope:readonly GovernanceActionScope[];
}
export function restrictEffects<T extends EffectRecord>(record:T,permission:GovernanceRestriction,at:string):T {
  validatePermissionV2(permission);
  if(permission.max_effects>record.current_max_effects||!permission.allowed_actions.every(scope=>record.current_scope.some(old=>sameV2(old,scope))))invalid();
  const effects=record.effects.map(effect=>permission.allowed_actions.some(scope=>governanceScopeMatches(scope,effect.action))?effect:cancelEffect(effect,at,'OWNER_RESTRICTION_CANCEL_REQUESTED'));
  return {...record,current_scope:permission.allowed_actions,current_max_effects:permission.max_effects,effects,
    consumed:effects.filter(effect=>effect.reservation!=='RELEASED').length,
    grant:record.grant===null?null:restrictAuthority(record,permission).grant};
}
export function assertNewEffect(record:GovernanceAuthorityState & {readonly effects:readonly GovernanceEffect[];readonly last_seen_ms:number},effect:GovernanceEffect,occurredAt:string):void {
  exactV2(effect,['effect_id','logical_key','action','action_digest','admission_revision','attempt','reservation','status','cancel_status','verification_status','backend_identity','evidence','artifacts','reason','admitted_at','observed_at','observations']);
  textV2(effect.effect_id);textV2(effect.reason);parseGovernanceAction(JSON.stringify(effect.action));
  if(effect.cancel_status!=='NONE'||effect.verification_status!=='NOT_CHECKED'||effect.backend_identity!==null||!sameV2(effect.artifacts,[])||!sameV2(effect.observations,[])||!sameV2(effect.evidence,{})||
    effect.admitted_at!==occurredAt||effect.observed_at!==occurredAt||record.effects.some(old=>old.effect_id===effect.effect_id||old.logical_key===effect.logical_key)||
    effect.action_digest!==governanceActionDigest(effect.action)||effect.admission_revision!==record.revision||effect.status!=='INTENT_RECORDED'||effect.reservation!=='RESERVED'||effect.attempt!==1||effect.logical_key!==effect.action.logical_key)invalid();
  const at=Date.parse(occurredAt);if(evaluateAdmission(record,effect.action,{now_ms:at,expected_revision:effect.admission_revision,clock_trusted:at>=record.last_seen_ms}).decision!=='ALLOW')invalid();
}
export function observeEffect<T extends {readonly effects:readonly GovernanceEffect[];readonly consumed:number;readonly candidate:unknown}>(record:T,effectId:unknown,observation:GovernanceObservation,at:string):T {
  const effect=record.effects.find(effect=>effect.effect_id===effectId);if(!effect)invalid();validateGovernanceObservation(effect,observation);
  const conflict=governanceEffectTerminal(effect)&&(effect.status!==observation.status||(effect.backend_identity!==null&&observation.backend_identity!==effect.backend_identity)||(observation.artifacts.length>0&&!sameV2(effect.artifacts,observation.artifacts)));
  if(conflict){const recorded={...observation,reason:'CONFLICTING_OBSERVATION:'+observation.reason};return {...record,candidate:null,effects:record.effects.map(old=>old.effect_id===effect.effect_id?{...old,verification_status:'UNKNOWN',reason:recorded.reason,observed_at:at,observations:[...old.observations,recorded]}:old)};}
  if(effect.cancel_status!=='NONE'&&observation.cancel_status==='NONE')invalid();
  const release=observation.status==='NOT_SENT'&&effect.reservation==='RESERVED';
  return {...record,candidate:null,consumed:record.consumed-(release?1:0),effects:record.effects.map(old=>old.effect_id===effect.effect_id?{...old,...observation,reservation:release?'RELEASED':old.reservation,observed_at:at,observations:[...old.observations,observation]}:old)};
}
