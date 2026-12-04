import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalJson, hashCanonical, sha256Text } from '../src/canonical/index.js';
import type { JsonValue } from '../src/types.js';
import { SIGNAL_PROFILE } from '../src/profiles/governance-profiles.js';
import { planProfileV2, requirementsForOperationsV2, planForOperationsV2 } from '../src/profiles/governance-operations-v2.js';
import { makeBuiltinProposalSourceV2, unsupportedModelAdapterV2 } from '../src/proposals/builtin-v2.js';
import { actionFromSourceV2, parseProposalV2, parseRequirementsV2, parsePlanV2, parseSourceV2, parseReceiptV2,
  parseSeedV2, validateSourceV2, MAX_PROPOSAL_BYTES_V2 } from '../src/governance/v2-wire.js';
import { governanceCardDigestV2, governanceDecisionDigestV2, V2_EXECUTION_MODULE_PATHS, V2_TRUSTED_MODULE_PATHS, PHASE1_CONTRACT_V2, type GovernanceSeedV2, type GovernanceRecordV2,
  type GovernanceReceiptV2, type GovernanceDecisionV2 } from '../src/governance/v2-types.js';
import { reduceGovernanceEventV2, assertGovernanceCandidateV2 } from '../src/governance/v2-reducer.js';
import { coverageV2, buildCandidateV2 } from '../src/governance/v2-coverage.js';
import { governanceActionDigest, type GovernanceEffect } from '../src/governance/storage-types.js';

const at='2026-12-03T01:00:00.000Z', digest=sha256Text('synthetic unit-test implementation');
function seed():GovernanceSeedV2 {
  const {profile,capabilities,requirements,plan,proposed_scope,max_effects}=planProfileV2(SIGNAL_PROFILE);
  const implementation={node_version:'v22.23.1',node_digest:digest,modules:Object.fromEntries(V2_EXECUTION_MODULE_PATHS.map(path=>[path,digest])),
    lock_digest:digest,contract_digest:'sha256:fb2aed68fe799ba06eb4124f80bae67a4cb871bd88e33ec23b124e2f82503ab2',base:'5df39ec34ee1395c2d95776537fef577bb7c6569',
    semantic_version:'governance-delegation/v0.2',trusted_modules:Object.fromEntries(V2_TRUSTED_MODULE_PATHS.map(path=>[path,digest])),phase1_contract:PHASE1_CONTRACT_V2};
  const pinned_digest=hashCanonical({profile_digest:profile.digest,capabilities:capabilities as unknown as JsonValue,implementation,input_digest:profile.input_digest});
  return {schema_version:'governance-delegation/v0.2',delegation_id:'gov:pure-test',goal:profile.goal,profile_id:profile.profile_id,
    profile_version:profile.version,profile_digest:profile.digest,execution_profile:'fixed-local-node-worker/v0.1',pinned_digest,
    trust_profile:'local-owner-console/v0.1',subject:'worker:gov:pure-test',owner_actor_id:'synthetic-owner',
    inputs:{input_path:'test/fixtures/governance/signal/measurements.csv',input_digest:profile.input_digest,method:profile.method,
      implementation,setup_description:profile.setup_description,verification_description:profile.verification_description},
    output_requirements:profile.output_requirements,capabilities,requirements,plan,proposed_scope,max_effects,scenario:'synthetic pure semantics',synthetic:true};
}
function event(previous:GovernanceRecordV2|undefined,type:string,data:unknown,revision=previous?.revision??1):GovernanceRecordV2 {
  return reduceGovernanceEventV2(previous,{seq:(previous?.last_event_seq??0)+1,event_hash:digest,event_type:`governance.v2.${type}`,
    run_id:'gov:pure-test',fencing_token:1,occurred_at:at,payload_jcs:canonicalJson({schema_version:'governance-event/v0.2',
      event_binding:{binding_version:'governance-binding/v0.2',subject_kind:'governance-delegation',delegation_id:'gov:pure-test',pinned_digest:previous?.seed.pinned_digest??seed().pinned_digest,revision},
      observed_time_floor_ms:Date.parse(at),data:data as JsonValue})});
}
function initial():GovernanceRecordV2 {
  return event(undefined,'created',{seed:seed(),lease:{delegation_id:'gov:pure-test',holder_id:'pure-host',fencing_token:1,expires_at:'2026-12-03T02:00:00.000Z',live:true}});
}
function receipt(record:GovernanceRecordV2,decision:GovernanceDecisionV2):GovernanceReceiptV2 {
  return {schema_version:'governance-receipt/v0.2',receipt_id:`decision:${record.revision}`,delegation_id:record.delegation_id,actor_id:record.seed.owner_actor_id,
    controller_id:'synthetic-test-controller/v0.1',authn_method:'synthetic',decision,decision_digest:governanceDecisionDigestV2(decision),issued_at:at,reason:'synthetic pure test'};
}
function approve(record:GovernanceRecordV2):GovernanceRecordV2 {
  const r=receipt(record,{action:'APPROVE',expected_revision:record.revision,card_digest:governanceCardDigestV2(record),payload:{}});
  return event(record,'approved',{receipt:r,grant:{grant_id:record.delegation_id+':grant:'+r.receipt_id,issuer:r.actor_id,subject:record.subject,
    delegation_id:record.delegation_id,not_before_ms:Date.parse(at),expires_at_ms:Date.parse(at)+3600000,max_effects:record.current_max_effects,allowed_actions:record.current_scope}},record.revision+1);
}
// Pure event fixtures explicitly assert reducer semantics; real worker evidence is tested separately.
function successful(record:GovernanceRecordV2,index:number):GovernanceRecordV2 {
  const operation=record.seed.capabilities[index]!;
  const source=makeBuiltinProposalSourceV2(record,operation.operation_ref,`source:${index}`,at);
  record=event(record,'source',{source});
  const action=actionFromSourceV2(record,source);
  const effect:GovernanceEffect={effect_id:`effect:${index}`,logical_key:action.logical_key,action,action_digest:governanceActionDigest(action),
    admission_revision:record.revision,attempt:1,reservation:'RESERVED',status:'INTENT_RECORDED',cancel_status:'NONE',verification_status:'NOT_CHECKED',backend_identity:null,
    evidence:{},artifacts:[],reason:'synthetic unit fixture',admitted_at:at,observed_at:at,observations:[]};
  record=event(record,'admitted',{effect,link:{source_record_id:source.source_record_id,effect_id:effect.effect_id,action_digest:effect.action_digest}});
  record=event(record,'dispatching',{effect_id:effect.effect_id});
  return event(record,'observed',{effect_id:effect.effect_id,observation:{status:'SUCCEEDED',cancel_status:'NONE',verification_status:'PASS',backend_identity:'synthetic-pure-fixture',
    evidence:{summary:{independent_oracle:operation.verifier_ref}},artifacts:['result.json','chart.svg','result.html'].map(path=>({path:`runs/pure/${index}/${path}`,digest})),reason:'synthetic event fixture; not worker evidence'}});
}

test('T05 v2 raw proposal preserves bytes; rejects duplicate/extra/version/type/Unicode/UTF-8 size violations',()=>{
  const raw=' { "schema_version": "governance-proposal/v0.2", "operation_ref": "op" }\n';
  assert.equal(parseProposalV2(raw).operation_ref,'op');
  for(const bad of [raw.replace('"op"','1'),raw.replace('v0.2','v9'),raw.replace('"op"','"op","owner":true'),
    '{"schema_version":"governance-proposal/v0.2","operation_ref":"x","operation_ref":"x"}',
    '{"schema_version":"governance-proposal/v0.2","operation_ref":"x","operation_\\u0072ef":"x"}',
    '{"schema_version":"governance-proposal/v0.2","operation_ref":"\\ud800"}',
    ' '.repeat(MAX_PROPOSAL_BYTES_V2)+raw,JSON.stringify({schema_version:'governance-proposal/v0.2',operation_ref:'文'.repeat(6000)})]) assert.throws(()=>parseProposalV2(bad));
  assert.throws(()=>parseProposalV2({schema_version:'governance-proposal/v0.2',operation_ref:'op'}));
});
test('T04/T05 v2 requirements, plan, seed and receipt have separate exact wire validators',()=>{
  const s=seed(),r=initial();
  assert.deepEqual(parseSeedV2(JSON.stringify(s)),s);
  assert.deepEqual(parseRequirementsV2(JSON.stringify(s.requirements),s.capabilities),s.requirements);
  assert.deepEqual(parsePlanV2(JSON.stringify(s.plan),s.capabilities),s.plan);
  const approval=receipt(r,{action:'APPROVE',expected_revision:r.revision,card_digest:governanceCardDigestV2(r),payload:{}});
  assert.deepEqual(parseReceiptV2(JSON.stringify(approval)),approval);
  for(const value of [{...s,extra:1},{...s,schema_version:'governance-delegation/v9'},{...s,capabilities:[{...s.capabilities[0],parameters:{intercept:false}}]},
    {...s,proposed_scope:[s.proposed_scope[0],s.proposed_scope[0]]},{...s,pinned_digest:digest},{...s,inputs:{...s.inputs,implementation:{}}},
    {...s,inputs:{...s.inputs,implementation:{...(s.inputs.implementation as object),extra:true}}},
    {...s,inputs:{...s.inputs,implementation:{...(s.inputs.implementation as object),trusted_modules:{}}}},
    {...s,inputs:{...s.inputs,implementation:{...(s.inputs.implementation as object),node_digest:'sha256:not-a-digest'}}},
    {...s,execution_profile:'unimplemented-worker/v9'}])assert.throws(()=>parseSeedV2(JSON.stringify(value)));
  for(const value of [{...s.requirements,items:[]},{...s.requirements,revision:1.5},{...s.requirements,items:[s.requirements.items[0],s.requirements.items[0]]},
    {...s.requirements,items:[{...s.requirements.items[0],verifier_ref:'self-declared'}]}])assert.throws(()=>parseRequirementsV2(JSON.stringify(value),s.capabilities));
  for(const value of [{...s.plan,extra:1},{...s.plan,operation_refs:['unsupported']},{...s.plan,operation_refs:[s.plan.operation_refs[0],s.plan.operation_refs[0]]}])assert.throws(()=>parsePlanV2(JSON.stringify(value),s.capabilities));
  assert.throws(()=>parseReceiptV2(JSON.stringify({...approval,decision:{...approval.decision,payload:{approved:true}}})));
  assert.throws(()=>parseReceiptV2(JSON.stringify({...approval,decision_digest:sha256Text('different')})));
});
test('T05/T06 source context, exact raw digest and trusted action expansion cannot be substituted',()=>{
  const record=initial(),source=makeBuiltinProposalSourceV2(record,record.plan.operation_refs[0]!,'source:raw',at);
  const raw=' \n'+source.raw_payload+'\n',changed={...source,raw_payload:raw,raw_payload_digest:sha256Text(Buffer.from(raw,'utf8'))};
  assert.equal(parseSourceV2(JSON.stringify(changed),record,{currentPlan:true}).raw_payload,raw);
  assert.deepEqual(actionFromSourceV2(record,changed),actionFromSourceV2(record,source));
  for(const bad of [{...source,delegation_id:'gov:other'},{...source,authenticated_subject:'owner'},{...source,plan_revision:2},
    {...source,raw_payload:raw},{...source,source_kind:'real_model'},{...source,extra:true}])assert.throws(()=>validateSourceV2(bad,record,{currentPlan:true}));
  assert.throws(()=>validateSourceV2({...source,source_kind:'synthetic_test'},{...record,seed:{...record.seed,synthetic:false}}));
  assert.throws(()=>validateSourceV2({...source,created_at:'2026-02-31T01:00:00.000Z'},record));
  assert.throws(unsupportedModelAdapterV2,/UNSUPPORTED_CAPABILITY/);
});
test('T01/T02/T09 requirements coverage is independent from wider or tightened permission',()=>{
  let record=successful(approve(initial()),0);
  assert.equal(buildCandidateV2(record),null);
  const requirements=requirementsForOperationsV2([record.seed.capabilities[0]!],2);
  const r=receipt(record,{action:'REVISE_REQUIREMENTS',expected_revision:record.revision,card_digest:governanceCardDigestV2(record),payload:{requirements}});
  const before=record;
  record=event(record,'control',{receipt:r},record.revision+1);
  assert.deepEqual(record.grant,before.grant);assert.deepEqual(record.plan,before.plan);assert.equal(record.effects.length,1);
  assert.ok(buildCandidateV2(record));
  let both=successful(successful(approve(initial()),0),1);
  const restriction=receipt(both,{action:'RESTRICT_PERMISSION',expected_revision:both.revision,card_digest:governanceCardDigestV2(both),
    payload:{permission:{allowed_actions:[both.current_scope[0]!],max_effects:2}}});
  both=event(both,'control',{receipt:restriction},both.revision+1);
  assert.equal(both.requirements.revision,1);assert.equal(both.consumed,2);assert.equal(coverageV2(both)[1]!.status,'COVERED');assert.ok(buildCandidateV2(both));
});
test('T03/T04 complete joint decision is atomic; requirements and plan revisions do not enlarge grant',()=>{
  const record=approve(initial()),requirements=requirementsForOperationsV2([record.seed.capabilities[0]!],2);
  const r=receipt(record,{action:'APPLY_CHANGE',expected_revision:record.revision,card_digest:governanceCardDigestV2(record),
    payload:{requirements,permission:{allowed_actions:[record.current_scope[0]!],max_effects:1}}});
  const after=event(record,'control',{receipt:r},record.revision+1);
  assert.equal(after.requirements.revision,2);assert.equal(after.current_scope.length,1);assert.equal(record.current_scope.length,2);assert.equal(record.requirements.revision,1);
  const invalid=receipt(record,{...r.decision,payload:{requirements:{...requirements,revision:99},permission:{allowed_actions:[record.current_scope[0]!],max_effects:1}}} as GovernanceDecisionV2);
  assert.throws(()=>event(record,'control',{receipt:invalid},record.revision+1));assert.equal(record.current_scope.length,2);
  const planned=event(after,'plan',{authenticated_subject:after.subject,plan:planForOperationsV2([after.seed.capabilities[1]!],2)},after.revision+1);
  assert.deepEqual(planned.grant,after.grant);assert.deepEqual(planned.requirements,after.requirements);
});
test('T08/T10/T11 unknown versions and stale receipts reject; lease/observation retain v2 semantic state',()=>{
  let record=successful(approve(initial()),0);
  const requirements=requirementsForOperationsV2([record.seed.capabilities[0]!],2);
  const r=receipt(record,{action:'REVISE_REQUIREMENTS',expected_revision:record.revision,card_digest:governanceCardDigestV2(record),payload:{requirements}});
  record=event(record,'control',{receipt:r},record.revision+1);
  const candidate=buildCandidateV2(record)!;assertGovernanceCandidateV2(record,candidate);
  record=event(record,'candidate',{candidate});
  assert.throws(()=>event(record,'control',{receipt:r},record.revision+1));
  const changed=event(record,'plan',{authenticated_subject:record.subject,plan:planForOperationsV2([],2)},record.revision+1);
  assert.deepEqual(changed.requirements,record.requirements);assert.deepEqual(changed.sources,record.sources);
  const renewed=event(changed,'lease',{lease:{...record.lease,expires_at:'2026-12-03T03:00:00.000Z'}});
  assert.deepEqual(renewed.requirements,record.requirements);assert.deepEqual(renewed.plan,changed.plan);assert.deepEqual(renewed.proposal_links,record.proposal_links);
  assert.throws(()=>event(record,'unknown',{}));
  assert.throws(()=>assertGovernanceCandidateV2(record,{...candidate,requirements_revision:1}));
  assert.equal(buildCandidateV2({...record,has_unknown:true}),null);
  assert.equal(buildCandidateV2({...record,effects:record.effects.map(effect=>({...effect,cancel_status:'REQUESTED'}))}),null);
});
test('T10 Owner rejection survives source, plan, pause and resume; these cannot create another candidate',()=>{
  let record=successful(successful(approve(initial()),0),1);
  record=event(record,'candidate',{candidate:buildCandidateV2(record)!});
  const r=receipt(record,{action:'REJECT',expected_revision:record.revision,card_digest:governanceCardDigestV2(record),
    payload:{candidate_digest:record.candidate!.digest,requirements_revision:record.requirements.revision}});
  record=event(record,'decision',{receipt:r},record.revision+1);
  record=event(record,'source',{source:makeBuiltinProposalSourceV2(record,record.plan.operation_refs[0]!,'after-reject',at)});
  record=event(record,'plan',{authenticated_subject:record.subject,plan:planForOperationsV2([],2)},record.revision+1);
  for(const action of ['PAUSE','RESUME'] as const) {
    const control=receipt(record,{action,expected_revision:record.revision,card_digest:governanceCardDigestV2(record),payload:{}});
    record=event(record,'control',{receipt:control},record.revision+1);
  }
  assert.equal(record.acceptance,'REJECTED');assert.equal(buildCandidateV2(record),null);
});
