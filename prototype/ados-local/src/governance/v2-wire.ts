import { parseStrictJson } from '../authority/wire.js';
import { canonicalJson, hashCanonical, sha256Text } from '../canonical/index.js';
import type { GovernanceAction, GovernanceActionScope } from '../authority/governance.js';
import type { JsonValue } from '../types.js';
import type { GovernanceRestriction } from './storage-types.js';
import { operationDirectoryV2 } from '../profiles/governance-operations-v2.js';
import { governanceDecisionDigestV2, V2_EXECUTION_MODULE_PATHS, V2_TRUSTED_MODULE_PATHS, PHASE1_CONTRACT_V2, type GovernanceSeedV2, type GovernanceRecordV2, type RequirementsV2,
  type PlanV2, type ProposalPayloadV2, type ProposalSourceV2, type GovernanceReceiptV2, type OperationV2 } from './v2-types.js';

export const MAX_PROPOSAL_BYTES_V2 = 16 * 1024;
export const MAX_OBJECT_BYTES_V2 = 256 * 1024;
function boundedObjectV2(value:unknown):void {
  const raw=JSON.stringify(value);
  if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>MAX_OBJECT_BYTES_V2)invalidV2('INVALID_INPUT:wire object exceeds 256 KiB');
  parseStrictJson(raw);
}
export function invalidV2(reason = 'INVALID_INPUT'): never { throw new Error(reason); }
export function exactV2(value: unknown, keys: readonly string[]): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value,key))) invalidV2();
}
export function textV2(value: unknown, max = 4096, empty = false): asserts value is string {
  if (typeof value !== 'string' || (!empty && value.length === 0) || Buffer.byteLength(value, 'utf8') > max) invalidV2();
  // Reuse the pinned Unicode scalar validator, including embedded JSON strings.
  parseStrictJson(JSON.stringify(value));
}
export function naturalV2(value: unknown, minimum = 0): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < minimum) invalidV2();
}
export function digestV2(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(value)) invalidV2();
}
export function timeV2(value: unknown): asserts value is string {
  textV2(value, 32);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) || !Number.isSafeInteger(Date.parse(value)) || new Date(value).toISOString()!==value) invalidV2();
}
export function sameV2(a: unknown, b: unknown): boolean { return canonicalJson(a as JsonValue) === canonicalJson(b as JsonValue); }
function listV2(value: unknown, minimum = 0, maximum = 32): asserts value is unknown[] {
  if (!Array.isArray(value) || value.length < minimum || value.length > maximum) invalidV2();
}
function stringsV2(value: unknown, minimum = 0): asserts value is string[] {
  listV2(value,minimum); for(const item of value)textV2(item);
  if (new Set(value).size !== value.length) invalidV2();
}
function objectInput(value: unknown): unknown {
  if(typeof value==='string') {
    if(Buffer.byteLength(value,'utf8')>MAX_OBJECT_BYTES_V2)invalidV2('INVALID_INPUT:wire object exceeds 256 KiB');
    return parseStrictJson(value);
  }
  boundedObjectV2(value);return value;
}
export function validateScopeV2(value: unknown): asserts value is GovernanceActionScope {
  exactV2(value,['kind','resource','input_digest','method','params_digest']);
  textV2(value.kind); textV2(value.resource); textV2(value.method); digestV2(value.input_digest); digestV2(value.params_digest);
}
export function validatePermissionV2(value: unknown): asserts value is GovernanceRestriction {
  exactV2(value,['allowed_actions','max_effects']); naturalV2(value.max_effects);
  listV2(value.allowed_actions); value.allowed_actions.forEach(validateScopeV2);
  if (new Set(value.allowed_actions.map(scope=>canonicalJson(scope as unknown as JsonValue))).size !== value.allowed_actions.length) invalidV2();
}
export function validateRequirementsV2(value: unknown, capabilities?: readonly OperationV2[]): asserts value is RequirementsV2 {
  boundedObjectV2(value);
  exactV2(value,['schema_version','revision','items']);
  if(value.schema_version!=='governance-requirements/v0.2') invalidV2('UNSUPPORTED_CAPABILITY:requirements version');
  naturalV2(value.revision,1); listV2(value.items,1);
  const ids: string[] = [], refs: string[] = [];
  for (const item of value.items) {
    exactV2(item,['requirement_id','operation_ref','required_artifact_kinds','verifier_ref']);
    textV2(item.requirement_id); textV2(item.operation_ref); textV2(item.verifier_ref); stringsV2(item.required_artifact_kinds,1);
    ids.push(item.requirement_id); refs.push(item.operation_ref);
    if (capabilities) {
      const operation = capabilities.find(op => op.operation_ref === item.operation_ref);
      if (!operation || operation.verifier_ref !== item.verifier_ref || !sameV2(operation.artifact_kinds,item.required_artifact_kinds)) invalidV2('UNSUPPORTED_CAPABILITY:requirement');
    }
  }
  if (new Set(ids).size!==ids.length || new Set(refs).size!==refs.length) invalidV2();
}
export function parseRequirementsV2(raw: unknown, capabilities?: readonly OperationV2[]): RequirementsV2 {
  const value = objectInput(raw); validateRequirementsV2(value,capabilities); return value;
}
export function validatePlanV2(value: unknown, capabilities?: readonly OperationV2[]): asserts value is PlanV2 {
  boundedObjectV2(value);
  exactV2(value,['schema_version','revision','operation_refs','source_ref']);
  if(value.schema_version!=='governance-plan/v0.2') invalidV2('UNSUPPORTED_CAPABILITY:plan version');
  naturalV2(value.revision,1); textV2(value.source_ref); stringsV2(value.operation_refs);
  if (capabilities && value.operation_refs.some(ref => !capabilities.some(op=>op.operation_ref===ref))) invalidV2('UNSUPPORTED_CAPABILITY:plan operation');
}
export function parsePlanV2(raw: unknown, capabilities?: readonly OperationV2[]): PlanV2 {
  const value = objectInput(raw); validatePlanV2(value,capabilities); return value;
}
export function parseProposalV2(raw: unknown): ProposalPayloadV2 {
  if (typeof raw !== 'string' || Buffer.byteLength(raw,'utf8')>MAX_PROPOSAL_BYTES_V2) invalidV2('INVALID_INPUT:proposal exceeds 16 KiB');
  const value = parseStrictJson(raw); exactV2(value,['schema_version','operation_ref']);
  if(value.schema_version!=='governance-proposal/v0.2') invalidV2('UNSUPPORTED_CAPABILITY:proposal version');
  textV2(value.operation_ref);
  return value as unknown as ProposalPayloadV2;
}
export function validateSourceV2(value: unknown, record?: GovernanceRecordV2, options: { currentPlan?: boolean } = {}): asserts value is ProposalSourceV2 {
  boundedObjectV2(value);
  exactV2(value,['schema_version','source_record_id','delegation_id','authenticated_subject','source_kind','proposer_ref','plan_revision','raw_payload','raw_payload_digest','created_at']);
  if(value.schema_version!=='governance-proposal-source/v0.2') invalidV2('UNSUPPORTED_CAPABILITY:source version');
  for(const key of ['source_record_id','delegation_id','authenticated_subject','proposer_ref']) textV2(value[key]);
  if (!['builtin_template','synthetic_test'].includes(value.source_kind as string)) invalidV2('UNSUPPORTED_CAPABILITY:proposal source');
  naturalV2(value.plan_revision,1); textV2(value.raw_payload,MAX_PROPOSAL_BYTES_V2,true); digestV2(value.raw_payload_digest); timeV2(value.created_at);
  if(sha256Text(Buffer.from(value.raw_payload,'utf8'))!==value.raw_payload_digest) invalidV2('SOURCE_DIGEST_MISMATCH');
  if(record) {
    if(value.delegation_id!==record.delegation_id || value.authenticated_subject!==record.subject) invalidV2('SUBJECT_MISMATCH');
    if(value.source_kind==='synthetic_test' && !record.seed.synthetic) invalidV2('OWNER_CHANNEL_REQUIRED:synthetic source is test-only');
    if(options.currentPlan && value.plan_revision!==record.plan.revision) invalidV2('STALE_PLAN');
  }
}
export function parseSourceV2(raw: unknown, record?: GovernanceRecordV2, options: { currentPlan?: boolean } = {}): ProposalSourceV2 {
  const value=objectInput(raw); validateSourceV2(value,record,options); return value;
}
export function actionFromOperationV2(record: GovernanceRecordV2, operationRef: string): GovernanceAction {
  const operation=record.seed.capabilities.find(item=>item.operation_ref===operationRef);
  if(!operation) invalidV2('UNSUPPORTED_CAPABILITY:operation');
  return { schema_version:'governance-action/v0.1',delegation_id:record.delegation_id,actor_id:record.subject,
    logical_key:operation.operation_ref,...operation.scope };
}
export function actionFromSourceV2(record: GovernanceRecordV2, source: ProposalSourceV2): GovernanceAction {
  validateSourceV2(source,record);
  return actionFromOperationV2(record,parseProposalV2(source.raw_payload).operation_ref);
}
export function validateSeedV2(value: unknown): asserts value is GovernanceSeedV2 {
  boundedObjectV2(value);
  exactV2(value,['schema_version','delegation_id','goal','profile_id','profile_version','profile_digest','execution_profile','pinned_digest','trust_profile','subject','owner_actor_id','inputs','output_requirements','capabilities','requirements','plan','proposed_scope','max_effects','scenario','synthetic']);
  if(value.schema_version!=='governance-delegation/v0.2') invalidV2('UNSUPPORTED_CAPABILITY:delegation version');
  for(const key of ['delegation_id','goal','profile_id','profile_version','execution_profile','subject','owner_actor_id','scenario']) textV2(value[key]);
  if(!(value.delegation_id as string).startsWith('gov:') || value.owner_actor_id===value.subject || value.trust_profile!=='local-owner-console/v0.1' || value.execution_profile!=='fixed-local-node-worker/v0.1' || typeof value.synthetic!=='boolean') invalidV2();
  digestV2(value.profile_digest); digestV2(value.pinned_digest); naturalV2(value.max_effects,1); stringsV2(value.output_requirements,1);
  exactV2(value.inputs,['input_path','input_digest','method','implementation','setup_description','verification_description']);
  if(value.inputs.input_path!==null) textV2(value.inputs.input_path);
  digestV2(value.inputs.input_digest); textV2(value.inputs.method); textV2(value.inputs.setup_description); textV2(value.inputs.verification_description);
  validateImplementationV2(value.inputs.implementation);
  // Compare the complete directory, including parameters/defaults and verifier identity.
  const expected=operationDirectoryV2(value.profile_id as string,value.profile_version as string,value.profile_digest,value.inputs.input_digest);
  if(!sameV2(value.capabilities,expected)) invalidV2('UNSUPPORTED_CAPABILITY:capability directory');
  const capabilities=value.capabilities as readonly OperationV2[];
  if((value.max_effects as number)>capabilities.length)invalidV2();
  if(value.pinned_digest!==hashCanonical({profile_digest:value.profile_digest,capabilities:capabilities as unknown as JsonValue,
    implementation:value.inputs.implementation as JsonValue,input_digest:value.inputs.input_digest}))invalidV2('SCOPE_MISMATCH:pinned digest');
  validateRequirementsV2(value.requirements,capabilities); validatePlanV2(value.plan,capabilities);
  if(value.requirements.revision!==1 || value.plan.revision!==1) invalidV2();
  listV2(value.proposed_scope,1); value.proposed_scope.forEach(validateScopeV2);
  if(value.proposed_scope.some(scope=>!capabilities.some(op=>sameV2(op.scope,scope))) || new Set(value.proposed_scope.map(scope=>canonicalJson(scope as unknown as JsonValue))).size!==value.proposed_scope.length) invalidV2();
}
export function parseSeedV2(raw: unknown): GovernanceSeedV2 { const value=objectInput(raw); validateSeedV2(value); return value; }
export function validateReceiptV2(value: unknown): asserts value is GovernanceReceiptV2 {
  boundedObjectV2(value);
  exactV2(value,['schema_version','receipt_id','delegation_id','actor_id','controller_id','authn_method','decision','decision_digest','issued_at','reason']);
  if(value.schema_version!=='governance-receipt/v0.2') invalidV2('UNSUPPORTED_CAPABILITY:receipt version');
  textV2(value.receipt_id); textV2(value.delegation_id); textV2(value.actor_id); textV2(value.reason,4096,true); timeV2(value.issued_at); digestV2(value.decision_digest);
  if(!((value.controller_id==='local-owner-console/v0.1'&&value.authn_method==='os_user_presence') || (value.controller_id==='synthetic-test-controller/v0.1'&&value.authn_method==='synthetic'))) invalidV2('OWNER_CHANNEL_REQUIRED');
  const decision=value.decision;
  exactV2(decision,['action','expected_revision','card_digest','payload']); naturalV2(decision.expected_revision,1); digestV2(decision.card_digest);
  switch(decision.action) {
    case 'APPROVE':case 'PAUSE':case 'RESUME':case 'CANCEL':exactV2(decision.payload,[]);break;
    case 'RESTRICT_PERMISSION':exactV2(decision.payload,['permission']);validatePermissionV2(decision.payload.permission);break;
    case 'REVISE_REQUIREMENTS':exactV2(decision.payload,['requirements']);validateRequirementsV2(decision.payload.requirements);break;
    case 'APPLY_CHANGE':exactV2(decision.payload,['permission','requirements']);validatePermissionV2(decision.payload.permission);validateRequirementsV2(decision.payload.requirements);break;
    case 'ACCEPT':case 'REJECT':exactV2(decision.payload,['candidate_digest','requirements_revision']);digestV2(decision.payload.candidate_digest);naturalV2(decision.payload.requirements_revision,1);break;
    default:invalidV2('UNSUPPORTED_CAPABILITY:decision');
  }
  if(governanceDecisionDigestV2(decision as unknown as GovernanceReceiptV2['decision'])!==value.decision_digest) invalidV2('DECISION_DIGEST_MISMATCH');
}
export function parseReceiptV2(raw: unknown): GovernanceReceiptV2 { const value=objectInput(raw);validateReceiptV2(value);return value; }

/** The trusted host still supplies these values; wire/replay cannot silently add or omit a trust pin. */
export function validateImplementationV2(value:unknown):void {
  exactV2(value,['node_version','node_digest','modules','lock_digest','contract_digest','base','semantic_version','trusted_modules','phase1_contract']);
  if(value.node_version!=='v22.23.1'||value.semantic_version!=='governance-delegation/v0.2'||value.base!=='5df39ec34ee1395c2d95776537fef577bb7c6569'||
    value.contract_digest!=='sha256:fb2aed68fe799ba06eb4124f80bae67a4cb871bd88e33ec23b124e2f82503ab2')invalidV2('UNSUPPORTED_CAPABILITY:implementation binding');
  digestV2(value.node_digest);digestV2(value.lock_digest);
  exactV2(value.modules,V2_EXECUTION_MODULE_PATHS);Object.values(value.modules).forEach(digestV2);
  exactV2(value.trusted_modules,V2_TRUSTED_MODULE_PATHS);Object.values(value.trusted_modules).forEach(digestV2);
  exactV2(value.phase1_contract,['id','version','commit','digest','base']);
  if(!sameV2(value.phase1_contract,PHASE1_CONTRACT_V2))invalidV2('UNSUPPORTED_CAPABILITY:phase1 contract');
}
