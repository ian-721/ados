import { parseStrictJson } from '../authority/wire.js';
import { parseModelTurn } from '../cognition/turn-wire.js';
import { hashCanonical, sha256Text } from '../canonical/index.js';
import type { GovernanceAction } from '../authority/governance.js';
import type { JsonValue } from '../types.js';
import { calibrationOperation, CALIBRATION_PROFILE, CALIBRATION_METHOD, validateCalibrationMetadata } from '../profiles/calibration/index.js';
import { exactV2 as exact, textV2 as text, naturalV2 as natural, digestV2 as digest, timeV2 as time, sameV2 as same, validatePermissionV2, validateScopeV2 } from './v2-wire.js';
import { PHASE2_CONTRACT_V3, governanceDecisionDigestV3, modelContextIdentityV3, type GovernanceSeedV3, type GovernanceReceiptV3, type GovernanceRecordV3, type RequirementsV3, type PlanV3, type ProposalSourceV3, type ModelCallV3, type ModelContextIdentityV3, type ModelResponseV3, type OperationV3 } from './v3-types.js';

function fail(reason='INVALID_INPUT'):never {throw new Error(reason);}
function array(value:unknown,min=0,max=32):asserts value is unknown[] {if(!Array.isArray(value)||value.length<min||value.length>max)fail();}
function strings(value:unknown,min=0,max=32):asserts value is string[] {array(value,min,max);value.forEach(x=>text(x));if(new Set(value).size!==value.length)fail();}
function bounded(value:unknown):void {const raw=JSON.stringify(value);if(typeof raw!=='string'||Buffer.byteLength(raw)>512*1024)fail('INVALID_INPUT:wire limit');parseStrictJson(raw);}
export function validateRequirementsV3(value:unknown,capabilities?:readonly OperationV3[]):asserts value is RequirementsV3 {
  bounded(value);exact(value,['schema_version','revision','items']);if(value.schema_version!=='governance-requirements/v0.3')fail('UNSUPPORTED_GOVERNANCE_VERSION');natural(value.revision,1);array(value.items,1,1);
  for(const item of value.items){exact(item,['requirement_id','operation_ref','required_artifact_kinds','verifier_ref']);text(item.requirement_id);text(item.operation_ref);text(item.verifier_ref);strings(item.required_artifact_kinds,1);if(capabilities){const operation=capabilities.find(op=>op.operation_ref===item.operation_ref);if(!operation||operation.verifier_ref!==item.verifier_ref||!same(operation.artifact_kinds,item.required_artifact_kinds))fail('UNSUPPORTED_CAPABILITY:requirements');}}
}
export function validatePlanV3(value:unknown,capabilities?:readonly OperationV3[]):asserts value is PlanV3 {
  bounded(value);exact(value,['schema_version','revision','operation_refs','source_ref']);if(value.schema_version!=='governance-plan/v0.3')fail('UNSUPPORTED_GOVERNANCE_VERSION');natural(value.revision,1);strings(value.operation_refs,0,1);text(value.source_ref);if(capabilities&&value.operation_refs.some(ref=>!capabilities.some(op=>op.operation_ref===ref)))fail('UNSUPPORTED_CAPABILITY:plan');
}
export function validateModelPolicyV3(value:unknown):void {
  exact(value,['binding','contextProfileRef','promptRef','responseSchemaRef','maxAttempts','maxRequestBytes','maxResponseBytes','maxOutputTokensPerAttempt','outputLimitSemanticsRef','timeoutMs','expiresAt']);
  if(value.contextProfileRef!=='calibration-summary-and-results/v1'||value.promptRef!=='calibration-two-turn-json/v1'||value.responseSchemaRef!=='governed-model-turn/v0.3')fail('UNSUPPORTED_CAPABILITY:model policy');
  natural(value.maxAttempts,1);if(value.maxAttempts>4||value.maxRequestBytes!==65536||value.maxResponseBytes!==1048576||value.maxOutputTokensPerAttempt!==2048||value.timeoutMs!==60000)fail('UNSUPPORTED_CAPABILITY:model limits');text(value.outputLimitSemanticsRef);time(value.expiresAt);
  const b=value.binding;exact(b,['providerRef','requestedModel','endpointProfileRef','endpoint','adapterVersion','configurationDigest','capabilityDigest','compatibleReturnedModels']);
  for(const key of ['providerRef','requestedModel','endpointProfileRef','endpoint','adapterVersion'])text(b[key]);digest(b.configurationDigest);digest(b.capabilityDigest);strings(b.compatibleReturnedModels,0,32);
  const url=new URL(b.endpoint as string);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)fail('UNSUPPORTED_CAPABILITY:endpoint');
}
export function validateImplementationV3(value:unknown):void {
  exact(value,['node_version','node_digest','modules','lock_digest','semantic_version','phase2_contract']);
  if(value.node_version!=='v22.23.1'||value.semantic_version!=='governance-delegation/v0.3'||!same(value.phase2_contract,PHASE2_CONTRACT_V3))fail('UNSUPPORTED_CAPABILITY:implementation binding');
  digest(value.node_digest);digest(value.lock_digest);if(value.modules===null||typeof value.modules!=='object'||Array.isArray(value.modules))fail();
  const modules=value.modules as Record<string,unknown>;Object.values(modules).forEach(digest);
  for(const path of ['../governance/v3-types.js','../governance/v3-wire.js','../governance/v3-reducer.js','../governance/v3-coverage.js','../governance/common-effects.js','../governance/version-dispatcher.js','../storage/event-store.js','../authority/governance.js','../authority/wire.js','../canonical/index.js','../profiles/calibration/index.js','../profiles/calibration/worker.js','../verifiers/calibration.js','../cognition/provider.js','../cognition/turn-wire.js','../cognition/context.js','../cognition/transport.js','../cognition/validation.js','../cognition/providers/deepseek.js','../profiles/calibration/input.js','../profiles/calibration/fit.js','../profiles/calibration/renderer.js','../compiler/calibration-task.js','../application/owner-context.js','../application/governed-task.js','../application/model-configuration.js','../governance/console.js','../governance/console-v3.js','../governance/v3-view.js','../evidence/governance-v3-report.js','./governance.js'])if(!Object.hasOwn(modules,path))fail('UNSUPPORTED_CAPABILITY:missing trusted module '+path);
}
export function validateSeedV3(value:unknown):asserts value is GovernanceSeedV3 {
  bounded(value);exact(value,['schema_version','delegation_id','goal','profile_id','profile_version','profile_digest','execution_profile','pinned_digest','trust_profile','subject','owner_actor_id','inputs','output_requirements','capabilities','requirements','plan','proposed_scope','max_effects','scenario','synthetic','model_policy']);
  if(value.schema_version!=='governance-delegation/v0.3'||value.profile_id!==CALIBRATION_PROFILE||value.profile_version!=='v0.3'||value.execution_profile!=='fixed-local-node-worker/v0.3'||value.trust_profile!=='local-owner-console/v0.1'||typeof value.synthetic!=='boolean'||value.max_effects!==1)fail('UNSUPPORTED_CAPABILITY:seed');
  for(const key of ['delegation_id','subject','owner_actor_id','scenario'])text(value[key]);text(value.goal,8192);if(!(value.delegation_id as string).startsWith('gov:')||value.subject===value.owner_actor_id)fail();digest(value.profile_digest);digest(value.pinned_digest);strings(value.output_requirements,1);
  const input=value.inputs;exact(input,['input_path','input_digest','method','implementation','setup_description','verification_description','metadata','original_path','input_summary','input_bytes','input_identity']);
  exact(input.input_identity,['dev','ino']);for(const v of Object.values(input.input_identity))if(typeof v!=='string'||!/^\d+$/.test(v))fail();
  text(input.input_path);text(input.original_path);digest(input.input_digest);text(input.setup_description);text(input.verification_description);natural(input.input_bytes,1);if(input.input_bytes>1048576||input.method!==CALIBRATION_METHOD)fail();
  const metadata=validateCalibrationMetadata(input.metadata);validateImplementationV3(input.implementation);validateModelPolicyV3(value.model_policy);
  const summary=input.input_summary;exact(summary,['n','x_min','x_max','y_min','y_max','duplicate_x_count','duplicate_observation_count','format_check']);natural(summary.n,3);if(summary.n>10000||summary.format_check!=='PASS')fail();natural(summary.duplicate_x_count);natural(summary.duplicate_observation_count);for(const field of ['x_min','x_max','y_min','y_max'])if(typeof summary[field]!=='number'||!Number.isFinite(summary[field])||Math.abs(summary[field] as number)>1e9)fail();
  const operation=calibrationOperation(input.input_digest,metadata);if(!same(value.output_requirements,[...operation.artifact_kinds,'verified-result-model-explanation']))fail('UNSUPPORTED_CAPABILITY:output requirements');if(!same(value.capabilities,[operation])||value.profile_digest!==operation.profile_digest)fail('UNSUPPORTED_CAPABILITY:capability directory');
  validateRequirementsV3(value.requirements,[operation]);validatePlanV3(value.plan,[operation]);if(value.requirements.revision!==1||value.plan.revision!==1)fail();array(value.proposed_scope,1,1);value.proposed_scope.forEach(validateScopeV2);if(!same(value.proposed_scope,[operation.scope]))fail();
  const pinned=hashCanonical({profile_digest:value.profile_digest,capabilities:value.capabilities as JsonValue,implementation:input.implementation as JsonValue,input_digest:input.input_digest,model_policy:value.model_policy as JsonValue});if(value.pinned_digest!==pinned)fail('SCOPE_MISMATCH:pinned digest');
}
export function parseSeedV3(raw:unknown):GovernanceSeedV3 {const value=typeof raw==='string'?parseStrictJson(raw):raw;validateSeedV3(value);return value;}
export function validateReceiptV3(value:unknown):asserts value is GovernanceReceiptV3 {
  bounded(value);exact(value,['schema_version','receipt_id','delegation_id','actor_id','controller_id','authn_method','decision','decision_digest','issued_at','reason']);if(value.schema_version!=='governance-receipt/v0.3')fail('UNSUPPORTED_GOVERNANCE_VERSION');
  for(const key of ['receipt_id','delegation_id','actor_id'])text(value[key]);text(value.reason,4096,true);time(value.issued_at);digest(value.decision_digest);
  if(!((value.controller_id==='local-owner-console/v0.1'&&value.authn_method==='os_user_presence')||(value.controller_id==='synthetic-test-controller/v0.1'&&value.authn_method==='synthetic')))fail('OWNER_CHANNEL_REQUIRED');
  const d=value.decision;exact(d,['action','expected_revision','card_digest','payload']);natural(d.expected_revision,1);digest(d.card_digest);
  switch(d.action){case 'APPROVE':case 'PAUSE':case 'RESUME':case 'CANCEL':exact(d.payload,[]);break;
    case 'RESTRICT_PERMISSION':exact(d.payload,['permission']);validatePermissionV2(d.payload.permission);break;
    case 'REVISE_REQUIREMENTS':exact(d.payload,['requirements']);validateRequirementsV3(d.payload.requirements);break;
    case 'APPLY_CHANGE':exact(d.payload,['permission','requirements']);validatePermissionV2(d.payload.permission);validateRequirementsV3(d.payload.requirements);break;
    case 'ACCEPT':case 'REJECT':exact(d.payload,['candidate_digest','requirements_revision']);digest(d.payload.candidate_digest);natural(d.payload.requirements_revision,1);break;
    default:fail('UNSUPPORTED_CAPABILITY:decision');}
  if(governanceDecisionDigestV3(d as unknown as GovernanceReceiptV3['decision'])!==value.decision_digest)fail('DECISION_DIGEST_MISMATCH');
}
export function validateContextIdentityV3(value:unknown):asserts value is ModelContextIdentityV3 {exact(value,['revision','plan_revision','requirements_revision','input_digest','observation_digest','policy_digest','binding_digest']);for(const key of ['revision','plan_revision','requirements_revision'])natural(value[key],1);for(const key of ['input_digest','policy_digest','binding_digest'])digest(value[key]);if(value.observation_digest!==null)digest(value.observation_digest);}
export function currentModelContextV3(record:GovernanceRecordV3,context:ModelContextIdentityV3):boolean {return same(context,modelContextIdentityV3(record,context.observation_digest));}
export function validateBodyRefV3(value:unknown,maximum:number):void {exact(value,['path','digest','bytes']);text(value.path);digest(value.digest);natural(value.bytes);if(value.bytes>maximum)fail('MODEL_BODY_LIMIT');}
export function validateModelCallV3(value:unknown):asserts value is ModelCallV3 {
  bounded(value);exact(value,['schema_version','call_id','task_id','turn_kind','source_kind','context','request','status','send_sequence','prepared_at','sent_at','returned_at','response','reason']);if(value.schema_version!=='governance-model-call/v0.3'||!['proposal','observation'].includes(value.turn_kind as string)||!['model_api','synthetic_test'].includes(value.source_kind as string)||!['PREPARED','DISPATCH_MARKED','SUCCEEDED','FAILED','STALE','NOT_SENT','UNKNOWN'].includes(value.status as string))fail();
  text(value.call_id);text(value.task_id);text(value.reason,4096,true);validateContextIdentityV3(value.context);validateBodyRefV3(value.request,65536);time(value.prepared_at);if(value.sent_at!==null)time(value.sent_at);if(value.returned_at!==null)time(value.returned_at);if(value.send_sequence!==null)natural(value.send_sequence,1);if((value.send_sequence===null)!==(value.sent_at===null))fail();if(value.response!==null)validateModelResponseV3(value.response);
}
export function validateModelResponseV3(value:unknown):asserts value is ModelResponseV3 {
  exact(value,['transport_status','started_at','completed_at','body','partial_body','received_bytes','complete','http_status','provider_request_id','provider_response_id','returned_model','finish_reason','usage','raw_usage','text','text_digest','result']);
  if(!['complete','response_too_large','aborted','timeout','network_error'].includes(value.transport_status as string))fail('MODEL_TRANSPORT_INVALID');time(value.started_at);time(value.completed_at);if(Date.parse(value.completed_at)<Date.parse(value.started_at))fail('MODEL_TRANSPORT_TIME_INVALID');
  natural(value.received_bytes);if(typeof value.complete!=='boolean'||value.complete!==(value.transport_status==='complete'))fail('MODEL_TRANSPORT_COMPLETENESS_INVALID');if(value.http_status!==null){natural(value.http_status,100);if(value.http_status>599)fail();}
  for(const key of ['provider_request_id','provider_response_id','returned_model','finish_reason'])if(value[key]!==null)text(value[key],1024);
  if(value.complete){if(value.body===null||value.partial_body!==null)fail();validateBodyRefV3(value.body,1048576);if((value.body as {bytes:number}).bytes!==value.received_bytes)fail();}
  else {if(value.body!==null)fail();if(value.partial_body!==null){validateBodyRefV3(value.partial_body,1048576);if((value.partial_body as {bytes:number}).bytes>value.received_bytes)fail();}if(value.result!==null||value.text!==null||value.text_digest!==null)fail();}
  if(value.text!==null){text(value.text,16384,true);digest(value.text_digest);if(sha256Text(value.text)!==value.text_digest)fail('MODEL_TEXT_DIGEST_MISMATCH');}else if(value.text_digest!==null)fail();
  if(value.result!==null){if(value.text===null||!same(parseStrictJson(value.text),value.result))fail('MODEL_RESULT_MISMATCH');validateTurnV3(value.result);}
  if(value.usage!==null&&(typeof value.usage!=='object'||Array.isArray(value.usage)))fail();
}
export function validateTurnV3(value:unknown):void {parseModelTurn(JSON.stringify(value));}
export function validateSourceV3(value:unknown,record?:GovernanceRecordV3,current=true):asserts value is ProposalSourceV3 {
  bounded(value);exact(value,['schema_version','source_record_id','delegation_id','authenticated_subject','source_kind','proposer_ref','call_id','context','raw_payload','raw_payload_digest','created_at']);if(value.schema_version!=='governance-proposal-source/v0.3'||!['model_api','synthetic_test'].includes(value.source_kind as string))fail('UNSUPPORTED_CAPABILITY:source');
  for(const key of ['source_record_id','delegation_id','authenticated_subject','proposer_ref','call_id'])text(value[key]);validateContextIdentityV3(value.context);text(value.raw_payload,16384);digest(value.raw_payload_digest);time(value.created_at);if(sha256Text(value.raw_payload)!==value.raw_payload_digest)fail('SOURCE_DIGEST_MISMATCH');const turn=parseStrictJson(value.raw_payload);validateTurnV3(turn);if((turn as {kind:string}).kind!=='propose')fail('MODEL_NOT_PROPOSAL');
  if(record){if(value.delegation_id!==record.delegation_id||value.authenticated_subject!==record.subject)fail('SUBJECT_MISMATCH');if(value.source_kind==='synthetic_test'&&!record.seed.synthetic)fail('OWNER_CHANNEL_REQUIRED');const call=record.model_calls.find(c=>c.call_id===value.call_id);if(!call||call.status!=='SUCCEEDED'||call.turn_kind!=='proposal'||call.source_kind!==value.source_kind||call.response?.text!==value.raw_payload||call.response.text_digest!==value.raw_payload_digest||!same(call.context,value.context))fail('MODEL_SOURCE_UNBOUND');if(current&&!currentModelContextV3(record,value.context))fail('STALE_MODEL_CONTEXT');if(!record.seed.capabilities.some(op=>op.operation_ref===(turn as {operation_ref:string}).operation_ref))fail('UNSUPPORTED_CAPABILITY:operation');}
}
export function actionFromOperationV3(record:GovernanceRecordV3,ref:string):GovernanceAction {const op=record.seed.capabilities.find(item=>item.operation_ref===ref);if(!op)fail('UNSUPPORTED_CAPABILITY:operation');return {schema_version:'governance-action/v0.1',delegation_id:record.delegation_id,actor_id:record.subject,logical_key:op.operation_ref,...op.scope};}
export function actionFromSourceV3(record:GovernanceRecordV3,source:ProposalSourceV3):GovernanceAction {validateSourceV3(source,record,false);const payload=parseStrictJson(source.raw_payload) as {operation_ref:string};return actionFromOperationV3(record,payload.operation_ref);}
