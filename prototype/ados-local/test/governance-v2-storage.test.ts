import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { EventStore } from '../src/storage/event-store.js';
import { hashCanonical, sha256Text } from '../src/canonical/index.js';
import { SIGNAL_PROFILE } from '../src/profiles/governance-profiles.js';
import { planProfileV2, planForOperationsV2, requirementsForOperationsV2 } from '../src/profiles/governance-operations-v2.js';
import { governanceCardDigestV2, governanceDecisionDigestV2, V2_EXECUTION_MODULE_PATHS, V2_TRUSTED_MODULE_PATHS, PHASE1_CONTRACT_V2,
  type GovernanceDecisionV2, type GovernanceReceiptV2, type GovernanceSeedV2, type ProposalSourceV2 } from '../src/governance/v2-types.js';
import type { JsonValue } from '../src/types.js';
import { actionFromSourceV2 } from '../src/governance/v2-wire.js';
import { evaluateLogicalAdmission } from '../src/authority/governance.js';
import { reduceVersionedGovernanceEvent } from '../src/governance/version-dispatcher.js';
import { buildCandidateV2 } from '../src/governance/v2-coverage.js';

process.env.NODE_ENV = 'test';
function fixture(name: string, options: { max?: number; realtime?: boolean; permission?: readonly string[] } = {}) {
  const parent = join(process.cwd(),'.ados-local','governance-v2-storage-test'); mkdirSync(parent,{recursive:true});
  const root = mkdtempSync(join(parent,name+'-')); const db = join(root,'state.sqlite'); let now = Date.now();
  const clock = () => new Date(options.realtime ? Date.now() : now).toISOString();
  const store = new EventStore(db,{storeKind:'governance-v1',...(options.realtime ? {} : {now:clock})});
  const planned = planProfileV2(SIGNAL_PROFILE,join(process.cwd(),'test/fixtures/governance/signal/measurements.csv'),{permissionResources:options.permission ?? ['A','B']});
  const profile = planned.profile;
  // Complete synthetic identities exercise the normal strict binding parser, never a test-only bypass.
  // Actual compiled-byte identities and real verifier execution belong to the runtime compatibility tests.
  const syntheticDigest = (identity: string): string => sha256Text(`SYNTHETIC_STORAGE_BINDING:${name}:${identity}`);
  const implementation = {node_version:'v22.23.1',node_digest:syntheticDigest('node'),
    modules:Object.fromEntries(V2_EXECUTION_MODULE_PATHS.map(path=>[path,syntheticDigest(path)])),lock_digest:syntheticDigest('lock'),
    contract_digest:'sha256:fb2aed68fe799ba06eb4124f80bae67a4cb871bd88e33ec23b124e2f82503ab2',base:'5df39ec34ee1395c2d95776537fef577bb7c6569',
    semantic_version:'governance-delegation/v0.2',trusted_modules:Object.fromEntries(V2_TRUSTED_MODULE_PATHS.map(path=>[path,syntheticDigest(path)])),
    phase1_contract:PHASE1_CONTRACT_V2};
  const pinnedDigest=hashCanonical({profile_digest:profile.digest,capabilities:planned.capabilities as unknown as JsonValue,implementation,input_digest:profile.input_digest});
  const seed: GovernanceSeedV2 = {schema_version:'governance-delegation/v0.2',delegation_id:'gov:'+name,goal:'SYNTHETIC_CONTROL storage regression',
    profile_id:profile.profile_id,profile_version:profile.version,profile_digest:profile.digest,execution_profile:'fixed-local-node-worker/v0.1',
    pinned_digest:pinnedDigest,trust_profile:'local-owner-console/v0.1',subject:'fixed-worker:'+name,owner_actor_id:'synthetic-owner',
    inputs:{input_path:'test/fixtures/governance/signal/measurements.csv',input_digest:profile.input_digest,method:profile.method,implementation,
      setup_description:profile.setup_description,verification_description:profile.verification_description},output_requirements:profile.output_requirements,
    capabilities:planned.capabilities,requirements:planned.requirements,plan:planned.plan,proposed_scope:planned.proposed_scope,max_effects:options.max ?? planned.max_effects,scenario:name,synthetic:true};
  const created = store.createGovernanceV2(seed,'test-holder'); const lease = created.lease; let counter = 0;
  const current = () => store.getGovernanceV2(seed.delegation_id);
  function receipt(action: GovernanceDecisionV2['action'], payload: unknown = {}): GovernanceReceiptV2 {
    const record = current();
    const decision = {action,expected_revision:record.revision,card_digest:governanceCardDigestV2(record),payload} as GovernanceDecisionV2;
    return {schema_version:'governance-receipt/v0.2',receipt_id:'receipt-'+ ++counter,delegation_id:seed.delegation_id,actor_id:'synthetic-owner',
      controller_id:'synthetic-test-controller/v0.1',authn_method:'synthetic',decision,decision_digest:governanceDecisionDigestV2(decision),issued_at:clock(),reason:'synthetic storage assertion'};
  }
  function source(resource = 'A', raw?: string): ProposalSourceV2 {
    const operation = seed.capabilities.find(item => item.scope.resource === resource)!;
    const rawPayload = raw ?? JSON.stringify({schema_version:'governance-proposal/v0.2',operation_ref:operation.operation_ref});
    return {schema_version:'governance-proposal-source/v0.2',source_record_id:'source-'+ ++counter,delegation_id:seed.delegation_id,
      authenticated_subject:seed.subject,source_kind:'synthetic_test',proposer_ref:'synthetic-storage-test/v0.2',plan_revision:current().plan.revision,
      raw_payload:rawPayload,raw_payload_digest:sha256Text(Buffer.from(rawPayload,'utf8')),created_at:clock()};
  }
  const save = (value = source()) => store.recordGovernanceProposalSource(seed.delegation_id,lease,value);
  const submit = (value: ProposalSourceV2) => store.submitGovernanceProposal(seed.delegation_id,lease,value.source_record_id);
  const approve = () => store.approveGovernanceV2(seed.delegation_id,lease,receipt('APPROVE'));
  const control = (value: GovernanceReceiptV2) => store.controlGovernanceV2(seed.delegation_id,lease,value);
  return {root,db,store,seed,lease,current,receipt,source,save,submit,approve,control,clock,advance:(ms:number)=>{now+=ms;}};
}

test('T03 APPLY_CHANGE binds both changes, rolls back injected projection failure, rejects concurrent stale decision',()=>{
  const f=fixture('atomic');try {
    f.approve(); const admitted=f.submit(f.save());assert.equal(admitted.status,'ADMITTED');
    const before=f.current();const count=f.store.verifyEventChain().events;
    const payload={permission:{allowed_actions:[f.seed.capabilities[0]!.scope],max_effects:1},requirements:requirementsForOperationsV2([f.seed.capabilities[0]!],2)};
    const joint=f.receipt('APPLY_CHANGE',payload);
    f.store.testOnlyExec("CREATE TEMP TRIGGER injected_v2_failure BEFORE UPDATE ON governance_delegations BEGIN SELECT RAISE(ABORT,'INJECTED_APPLY_FAILURE'); END;");
    assert.throws(()=>f.control(joint),/INJECTED_APPLY_FAILURE/);
    assert.deepEqual(f.current(),before);assert.equal(f.store.verifyEventChain().events,count);
    f.store.testOnlyExec('DROP TRIGGER injected_v2_failure;');
    const other=new EventStore(f.db,{storeKind:'governance-v1',now:f.clock});try {
      const stale=f.receipt('RESTRICT_PERMISSION',{permission:{allowed_actions:[],max_effects:0}});
      f.control(joint);
      assert.throws(()=>other.controlGovernanceV2(f.seed.delegation_id,f.lease,stale),/STALE_DECISION/);
    } finally {other.close();}
    const after=f.current();assert.equal(after.requirements.revision,2);assert.equal(after.requirements.items.length,1);
    assert.equal(after.current_scope.length,1);assert.equal(after.consumed,1);assert.deepEqual(after.effects,before.effects);
    assert.equal(f.store.verifyEventChain().events,count+1);assert.deepEqual(f.control(joint),after);
    const altered={...joint,decision:{...joint.decision,payload:{...payload,requirements:f.seed.requirements}} as GovernanceDecisionV2};
    assert.throws(()=>f.control(altered),/DECISION_DIGEST_MISMATCH/);
    f.store.verifyProjectionConsistency();
  } finally {f.store.close();}
});

test('T02/T04 requirements and plan revisions never grant authority, permission restriction never removes requirements',()=>{
  const f=fixture('separation',{permission:['A']});try {
    f.approve();const grant=f.current().grant;const requirements=f.current().requirements;
    const plan=planForOperationsV2([f.seed.capabilities[1]!],2);
    f.store.reviseGovernancePlan(f.seed.delegation_id,f.lease,plan,f.current().revision,f.seed.subject);
    assert.deepEqual(f.current().grant,grant);assert.deepEqual(f.current().requirements,requirements);
    assert.equal(f.submit(f.save(f.source('B'))).status,'REJECTED');
    f.control(f.receipt('REVISE_REQUIREMENTS',{requirements:requirementsForOperationsV2([f.seed.capabilities[1]!],2)}));
    assert.deepEqual(f.current().grant,grant);assert.equal(f.current().current_scope.length,1);
    assert.equal(f.submit(f.save(f.source('B'))).status,'REJECTED');
    const required=f.current().requirements;
    f.control(f.receipt('RESTRICT_PERMISSION',{permission:{allowed_actions:[],max_effects:0}}));
    assert.deepEqual(f.current().requirements,required);assert.equal(f.current().requirements_revision,2);
    assert.throws(()=>f.control(f.receipt('RESTRICT_PERMISSION',{permission:{allowed_actions:f.seed.capabilities.map(o=>o.scope),max_effects:2}})));
    const snapshot=f.current();
    assert.throws(()=>f.store.reviseGovernancePlan(f.seed.delegation_id,f.lease,{...plan,revision:3,operation_refs:['unsupported']},snapshot.revision,f.seed.subject),/UNSUPPORTED_CAPABILITY/);
    assert.throws(()=>f.store.reviseGovernancePlan(f.seed.delegation_id,f.lease,{...plan,revision:3},snapshot.revision,'wrong-subject'),/SUBJECT_MISMATCH/);
    assert.deepEqual(f.current(),snapshot);f.store.verifyEventChain();f.store.verifyProjectionConsistency();
  } finally {f.store.close();}
});

test('T05 bad source identity, digest, stale plan and malformed raw payload never create effects or spend quota',()=>{
  const f=fixture('source-boundary');try {
    f.approve();const good=f.source(); const baseline=f.current();
    for (const bad of [{...good,delegation_id:'gov:other'},{...good,authenticated_subject:'other'},
      {...good,source_kind:'model'},{...good,raw_payload_digest:hashCanonical({wrong:true})},{...good,plan_revision:99},
      {...good,raw_payload:'界'.repeat(6000),raw_payload_digest:sha256Text('界'.repeat(6000))}]) {
      assert.throws(()=>f.save(bad as ProposalSourceV2));assert.deepEqual(f.current(),baseline);
    }
    const raw=good.raw_payload;
    for(const payload of [raw.replace('"operation_ref":','"operation_ref":"first","operation_ref":'),
      raw.replace(/}$/,',"owner":true}'),raw.replace('governance-proposal/v0.2','governance-proposal/v9'),
      JSON.stringify({schema_version:'governance-proposal/v0.2',operation_ref:'unknown'})]) {
      const saved=f.save(f.source('A',payload));const before=f.current();assert.throws(()=>f.submit(saved));
      assert.deepEqual(f.current(),before);assert.equal(f.current().consumed,0);assert.equal(f.current().effects.length,0);
    }
    const stale=f.save();
    f.store.reviseGovernancePlan(f.seed.delegation_id,f.lease,{...f.current().plan,revision:2},f.current().revision,f.seed.subject);
    assert.throws(()=>f.submit(stale),/STALE_PLAN/);assert.equal(f.current().consumed,0);
    assert.throws(()=>f.store.admitGovernance(f.seed.delegation_id,f.lease,actionFromSourceV2(f.current(),good),f.current().revision),/UNSUPPORTED_GOVERNANCE_VERSION/);
    f.store.verifyProjectionConsistency();
  } finally {f.store.close();}
});

test('T06/T07 source links survive replay; duplicates recognize original effect before stale-plan check and UNKNOWN cannot be bypassed',()=>{
  const f=fixture('links');try {
    f.approve();const source=f.save();const admitted=f.submit(source);assert.equal(admitted.status,'ADMITTED');
    const effect=admitted.effect;const linked=f.current().proposal_links[0]!;
    assert.deepEqual(linked,{source_record_id:source.source_record_id,action_digest:effect.action_digest,effect_id:effect.effect_id});
    assert.equal(f.current().sources[0]!.raw_payload,source.raw_payload);
    const events=f.store.verifyEventChain().events;
    assert.equal(f.submit(source).status,'EXISTING');assert.equal(f.store.verifyEventChain().events,events);
    const another=f.save();assert.equal(f.submit(another).status,'EXISTING');assert.equal(f.current().consumed,1);
    f.store.reviseGovernancePlan(f.seed.delegation_id,f.lease,{...f.current().plan,revision:2},f.current().revision,f.seed.subject);
    assert.equal(f.submit(source).status,'EXISTING');
    const forged=f.source('B');assert.throws(()=>f.save({...forged,source_record_id:source.source_record_id}),/PROPOSAL_SOURCE_CONFLICT/);
    const collision=evaluateLogicalAdmission(f.current(),{...effect.action,method:'different'},
      {now_ms:Date.parse(f.clock()),expected_revision:f.current().revision,clock_trusted:true},effect);
    assert.equal(collision.status,'REJECTED');
    f.store.dispatchGovernance(f.seed.delegation_id,f.lease,effect.effect_id);
    f.store.observeGovernance(f.seed.delegation_id,f.lease,effect.effect_id,{status:'UNKNOWN',cancel_status:'NONE',verification_status:'UNKNOWN',backend_identity:null,evidence:{synthetic_unknown:true},artifacts:[],reason:'SYNTHETIC missing observation'});
    assert.equal(f.submit(source).status,'EXISTING');assert.equal(f.submit(f.save(f.source('B'))).status,'REJECTED');
    assert.equal(f.current().effects.length,1);assert.equal(f.current().consumed,1);
    const before=f.current();f.store.rebuildProjections();assert.deepEqual(f.current(),before);f.store.verifyEventChain();f.store.verifyProjectionConsistency();
    assert.equal(f.submit(source).status,'EXISTING');assert.equal(f.current().effects[0]!.status,'UNKNOWN');
  } finally {f.store.close();}
});

test('T08 unknown event/object versions fail closed; v2 projection rebuild restores source, plan and controls',()=>{
  const f=fixture('version');try {
    f.approve();f.save();f.control(f.receipt('APPLY_CHANGE',{permission:{allowed_actions:[f.seed.capabilities[0]!.scope],max_effects:1},requirements:requirementsForOperationsV2([f.seed.capabilities[0]!],2)}));
    f.store.reviseGovernancePlan(f.seed.delegation_id,f.lease,planForOperationsV2([f.seed.capabilities[0]!],2),f.current().revision,f.seed.subject);
    const before=f.current();f.store.rebuildProjections();assert.deepEqual(f.current(),before);
    assert.throws(()=>reduceVersionedGovernanceEvent(before,{seq:before.last_event_seq+1,event_hash:hashCanonical({unknown:true}),event_type:'governance.v9.plan',
      run_id:before.delegation_id,fencing_token:before.lease.fencing_token,occurred_at:f.clock(),payload_jcs:'{}'}),/UNSUPPORTED_GOVERNANCE_VERSION/);
    assert.throws(()=>f.store.getGovernance(f.seed.delegation_id),/UNSUPPORTED_GOVERNANCE_VERSION/);
    f.store.testOnlyExec("UPDATE governance_delegations SET state_json=json_set(state_json,'$.schema_version','governance-delegation/v9')");
    assert.throws(()=>f.store.getGovernanceRecord(f.seed.delegation_id),/UNSUPPORTED_GOVERNANCE_VERSION/);
    assert.throws(()=>f.store.listGovernanceRecords(),/UNSUPPORTED_GOVERNANCE_VERSION/);
    f.store.rebuildProjections();assert.deepEqual(f.current(),before);f.store.verifyProjectionConsistency();
  } finally {f.store.close();}
});

test('T12 two actual processes compete for one v2 effect slot through persisted sources',{timeout:15000},async()=>{
  const f=fixture('quota-race',{max:1,realtime:true});let children:ReturnType<typeof fork>[]=[];try {
    f.approve();const sources=[f.save(f.source('A')),f.save(f.source('B'))];
    children=sources.map(source=>fork(join(process.cwd(),'dist/test/governance-v2-storage-race.js'),[f.db,f.seed.delegation_id,JSON.stringify(f.lease),source.source_record_id],
      {stdio:['ignore','pipe','pipe','ipc'],env:{PATH:process.env.PATH??'',SystemRoot:process.env.SystemRoot??'',TEMP:process.env.TEMP??''}}));
    await Promise.all(children.map(child=>new Promise<void>((resolve,reject)=>{child.once('message',value=>(value as {ready?:boolean}).ready?resolve():reject(new Error(JSON.stringify(value))));child.once('error',reject);child.once('exit',code=>{if(code!==0)reject(new Error('race child exit '+code));});})));
    const outcomes=children.map(child=>new Promise<string>((resolve,reject)=>{child.once('message',value=>{const result=value as {status?:string;error?:string};if(result.status)resolve(result.status);else reject(new Error(result.error));});child.once('error',reject);}));
    children.forEach(child=>child.send('start'));assert.deepEqual((await Promise.all(outcomes)).sort(),['ADMITTED','REJECTED']);
    await Promise.all(children.map(child=>child.exitCode===null?new Promise<void>(resolve=>child.once('exit',()=>resolve())):Promise.resolve()));
    assert.equal(f.current().consumed,1);assert.equal(f.current().effects.length,1);assert.equal(f.current().proposal_links.length,1);f.store.verifyEventChain();f.store.verifyProjectionConsistency();
  } finally {children.forEach(child=>{if(child.exitCode===null)child.kill();});f.store.close();}
});

test('T12 v2 last dispatch check uses current permission and lease fencing persists across rebuild',()=>{
  const f=fixture('fencing');try {
    f.approve();const source=f.save();const admission=f.submit(source);assert.equal(admission.status,'ADMITTED');
    const effect=f.store.dispatchGovernance(f.seed.delegation_id,f.lease,admission.effect.effect_id);
    f.control(f.receipt('RESTRICT_PERMISSION',{permission:{allowed_actions:[],max_effects:0}}));
    assert.throws(()=>f.store.assertGovernanceWorkerLaunch(f.seed.delegation_id,f.lease,effect.effect_id),/EFFECT_NOT_DISPATCHABLE|AUTHORITY_CLOSED|SCOPE_MISMATCH/);
    f.advance(31000);const newer=f.store.acquireGovernanceLease(f.seed.delegation_id,'new-holder');assert.equal(newer.fencing_token,f.lease.fencing_token+1);
    assert.throws(()=>f.submit(source),/LEASE_FENCED/);assert.throws(()=>f.store.assertGovernanceWorkerLaunch(f.seed.delegation_id,f.lease,effect.effect_id),/LEASE_FENCED/);
    const before=f.current();f.store.rebuildProjections();assert.deepEqual(f.current(),before);assert.equal(f.current().has_unknown,true);f.store.verifyProjectionConsistency();
  } finally {f.store.close();}
});

test('T08/T10 terminal delivery survives a new lease; existing sources recognize without new terminal provenance',()=>{
  const f=fixture('accepted-reopen');try {
    f.control(f.receipt('REVISE_REQUIREMENTS',{requirements:requirementsForOperationsV2([f.seed.capabilities[0]!],2)}));
    f.approve();const source=f.save();const admission=f.submit(source);assert.equal(admission.status,'ADMITTED');
    const unlinked=f.save(); // Captured before acceptance, but never associated with an effect.
    const effect=f.store.dispatchGovernance(f.seed.delegation_id,f.lease,admission.effect.effect_id);
    f.store.observeGovernance(f.seed.delegation_id,f.lease,effect.effect_id,{status:'SUCCEEDED',cancel_status:'NONE',verification_status:'PASS',
      backend_identity:'synthetic-storage-observation',evidence:{synthetic_storage_assertion:true},reason:'SYNTHETIC storage fixture, not real verifier evidence',
      artifacts:['result.json','chart.svg','result.html'].map(path=>({path:'synthetic/'+path,digest:hashCanonical({path})}))});
    const candidate=buildCandidateV2(f.current());assert.ok(candidate);
    f.store.setGovernanceCandidateV2(f.seed.delegation_id,f.lease,candidate);
    f.store.decideGovernanceCandidateV2(f.seed.delegation_id,f.lease,f.receipt('ACCEPT',{candidate_digest:candidate.digest,requirements_revision:f.current().requirements.revision}));
    f.store.releaseGovernanceLease(f.seed.delegation_id,f.lease);
    const replacement=f.store.acquireGovernanceLease(f.seed.delegation_id,'reopened-holder');
    assert.equal(f.current().acceptance,'ACCEPTED');assert.deepEqual(f.current().candidate,candidate);
    const before=f.current();const events=f.store.verifyEventChain().events;
    assert.equal(f.store.submitGovernanceProposal(f.seed.delegation_id,replacement,source.source_record_id).status,'EXISTING');
    assert.deepEqual(f.store.recordGovernanceProposalSource(f.seed.delegation_id,replacement,source),source);
    assert.throws(()=>f.store.submitGovernanceProposal(f.seed.delegation_id,replacement,unlinked.source_record_id),/AUTHORITY_CLOSED/);
    assert.throws(()=>f.store.recordGovernanceProposalSource(f.seed.delegation_id,replacement,f.source()),/AUTHORITY_CLOSED/);
    assert.deepEqual(f.current(),before);assert.equal(f.store.verifyEventChain().events,events);
    f.store.rebuildProjections();assert.deepEqual(f.current(),before);f.store.verifyProjectionConsistency();
  } finally {f.store.close();}
  const cancelled=fixture('cancelled-source');try {
    cancelled.approve();const source=cancelled.save();const admission=cancelled.submit(source);assert.equal(admission.status,'ADMITTED');
    const unlinked=cancelled.save();cancelled.control(cancelled.receipt('CANCEL'));const before=cancelled.current();
    assert.equal(cancelled.submit(source).status,'EXISTING');
    assert.throws(()=>cancelled.submit(unlinked),/AUTHORITY_CLOSED/);
    assert.throws(()=>cancelled.save(),/AUTHORITY_CLOSED/);assert.deepEqual(cancelled.current(),before);
    cancelled.store.verifyEventChain();cancelled.store.verifyProjectionConsistency();
  } finally {cancelled.store.close();}
});
