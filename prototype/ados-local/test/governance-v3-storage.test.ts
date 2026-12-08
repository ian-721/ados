import test from 'node:test';
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { join } from 'node:path';
import { EventStore } from '../src/storage/event-store.js';
import { hashCanonical, sha256Text } from '../src/canonical/index.js';
import { modelSendCountV3, scientificObservationDigestV3, type ModelResponseV3 } from '../src/governance/v3-types.js';
import { buildCandidateV3 } from '../src/governance/v3-coverage.js';
import { CALIBRATION_ARTIFACTS } from '../src/profiles/calibration/index.js';
import { v3StorageFixture } from './governance-v3-storage-support.js';
import { validateSeedV3 } from '../src/governance/v3-wire.js';

test('P2-01/P2-10 model sends require approval and reserve independently of business effects',()=>{
  const f=v3StorageFixture('approval',{max:1});try{
    const before=f.current(),events=f.store.verifyEventChain().events;assert.throws(()=>f.prepare(),/AUTHORITY_CLOSED/);assert.deepEqual(f.current(),before);assert.equal(f.store.verifyEventChain().events,events);
    f.approve();const c=f.prepare();assert.equal(modelSendCountV3(f.current()),0);assert.throws(()=>f.store.prepareGovernanceModelCallV3(f.seed.delegation_id,f.lease,f.call()),/MODEL_CALL_ACTIVE/);
    assert.throws(()=>f.store.markGovernanceModelDispatchV3(f.seed.delegation_id,f.lease,c.call_id,()=>{throw new Error('REQUEST_BYTES_CHANGED');}),/REQUEST_BYTES_CHANGED/);assert.equal(modelSendCountV3(f.current()),0);
    f.mark(c);assert.equal(modelSendCountV3(f.current()),1);assert.equal(f.current().consumed,0);f.store.assertGovernanceModelSendV3(f.seed.delegation_id,f.lease,c.call_id);
    assert.throws(()=>f.mark(c),/MODEL_CALL_NOT_PREPARED/);f.finish(c);assert.throws(()=>f.prepare(),/MODEL_BUDGET_EXCEEDED/);assert.equal(f.current().effects.length,0);f.store.verifyProjectionConsistency();
  }finally{f.store.close();}
});

test('P2-12 PREPARED recovery is ledger based, marked interruption becomes UNKNOWN without refund',()=>{
  const f=v3StorageFixture('recover');try{
    f.approve();const c=f.prepare();f.store.releaseGovernanceLease(f.seed.delegation_id,f.lease);const replacement=f.store.acquireGovernanceLease(f.seed.delegation_id,'replacement',120);
    assert.equal(f.current().model_calls[0]!.status,'PREPARED');assert.equal(modelSendCountV3(f.current()),0);
    assert.throws(()=>f.store.markGovernanceModelDispatchV3(f.seed.delegation_id,replacement,'orphan-file-call'),/MODEL_CALL_NOT_PREPARED/);
    f.store.markGovernanceModelDispatchV3(f.seed.delegation_id,replacement,c.call_id);f.store.releaseGovernanceLease(f.seed.delegation_id,replacement);
    const newest=f.store.acquireGovernanceLease(f.seed.delegation_id,'newest');assert.equal(f.current().model_calls[0]!.status,'UNKNOWN');assert.equal(f.current().has_unknown,true);assert.equal(modelSendCountV3(f.current()),1);
    assert.throws(()=>f.store.markGovernanceModelDispatchV3(f.seed.delegation_id,newest,c.call_id),/MODEL_CALL_NOT_PREPARED/);
    assert.throws(()=>f.store.prepareGovernanceModelCallV3(f.seed.delegation_id,newest,f.call()),/MODEL_CALL_UNKNOWN/);assert.equal(buildCandidateV3(f.current()),null);
    const before=f.current();f.store.rebuildProjections();assert.deepEqual(f.current(),before);f.store.verifyEventChain();f.store.verifyProjectionConsistency();
  }finally{f.store.close();}
});

test('P2-13/P2-14 pause, changed plan and replaced lease close the last send gate and preserve stale response facts',()=>{
  for(const change of ['pause','plan','requirements','lease'] as const){const f=v3StorageFixture('stale-'+change);try{
    f.approve();const c=f.prepare();f.mark(c);const originalContext=c.context;
    if(change==='pause')f.store.controlGovernanceV3(f.seed.delegation_id,f.lease,f.receipt('PAUSE'));
    if(change==='plan')f.store.reviseGovernancePlanV3(f.seed.delegation_id,f.lease,{...f.current().plan,revision:2},f.current().revision,f.seed.subject);
    if(change==='requirements')f.store.controlGovernanceV3(f.seed.delegation_id,f.lease,f.receipt('REVISE_REQUIREMENTS',{requirements:{...f.current().requirements,revision:2}}));
    if(change==='lease'){f.advance(121000);f.store.acquireGovernanceLease(f.seed.delegation_id,'replaced');}
    assert.throws(()=>f.store.assertGovernanceModelSendV3(f.seed.delegation_id,f.lease,c.call_id),/AUTHORITY_CLOSED|STALE_MODEL_CONTEXT|LEASE_FENCED/);
    assert.throws(()=>f.finish(c),/STALE_MODEL_CONTEXT|LEASE_FENCED/);
    if(change!=='lease')f.store.finishGovernanceModelCallV3(f.seed.delegation_id,f.lease,c.call_id,'STALE',f.response(),'STALE_MODEL_CONTEXT');
    assert.deepEqual(f.current().model_calls[0]!.context,originalContext);assert.equal(f.current().effects.length,0);assert.equal(modelSendCountV3(f.current()),1);f.store.verifyProjectionConsistency();
  }finally{f.store.close();}}
});

test('P2-08/P2-15 stored exact proposal sources reject payload changes and duplicate operations retain one effect',()=>{
  const f=v3StorageFixture('sources');try{
    f.approve();const s=f.propose();const result=f.store.submitGovernanceProposalV3(f.seed.delegation_id,f.lease,s.source_record_id);assert.equal(result.status,'ADMITTED');
    const events=f.store.verifyEventChain().events;assert.equal(f.store.submitGovernanceProposalV3(f.seed.delegation_id,f.lease,s.source_record_id).status,'EXISTING');assert.equal(f.store.verifyEventChain().events,events);
    const another=f.propose();assert.equal(f.store.submitGovernanceProposalV3(f.seed.delegation_id,f.lease,another.source_record_id).status,'EXISTING');assert.equal(f.current().consumed,1);assert.equal(f.current().effects.length,1);
    for(const raw of [s.raw_payload.replace(/}$/,',"approved":true}'),s.raw_payload.replace('"kind":','"kind":"stop","kind":'),JSON.stringify({kind:'propose',operation_ref:'shell',reason:'unsafe'})]){
      assert.throws(()=>f.store.recordGovernanceProposalSourceV3(f.seed.delegation_id,f.lease,{...s,source_record_id:'bad-'+raw.length,raw_payload:raw,raw_payload_digest:sha256Text(raw)}));
    }
    f.store.reviseGovernancePlanV3(f.seed.delegation_id,f.lease,{...f.current().plan,revision:2,operation_refs:[]},f.current().revision,f.seed.subject);
    assert.throws(()=>f.store.dispatchGovernance(f.seed.delegation_id,f.lease,result.effect.effect_id),/STALE_PLAN/);assert.equal(f.current().effects[0]!.status,'INTENT_RECORDED');f.store.verifyProjectionConsistency();
  }finally{f.store.close();}
});

function scientificPass(f:ReturnType<typeof v3StorageFixture>):string {
  const source=f.propose(),admission=f.store.submitGovernanceProposalV3(f.seed.delegation_id,f.lease,source.source_record_id);assert.equal(admission.status,'ADMITTED');
  const effect=f.store.dispatchGovernance(f.seed.delegation_id,f.lease,admission.effect.effect_id);f.store.assertGovernanceWorkerLaunch(f.seed.delegation_id,f.lease,effect.effect_id);
  f.store.observeGovernance(f.seed.delegation_id,f.lease,effect.effect_id,{status:'SUCCEEDED',verification_status:'PASS',cancel_status:'NONE',backend_identity:'synthetic-storage-observation',evidence:{summary:{n:3},synthetic_storage_assertion:true},artifacts:CALIBRATION_ARTIFACTS.map(pair=>({path:'synthetic/'+pair[0],digest:hashCanonical({name:pair[0]})})),reason:'SYNTHETIC_STORAGE_ASSERTION; not live worker evidence'});return effect.effect_id;
}
test('P2-16 scientific PASS waits for a valid explanation; explicit retry preserves the successful OLS effect',()=>{
  const f=v3StorageFixture('candidate');try{
    f.approve();const effectId=scientificPass(f);assert.equal(buildCandidateV3(f.current()),null);const observation=scientificObservationDigestV3(f.current());assert.ok(observation);
    const failed=f.prepare(f.call('observation',observation));f.mark(failed);f.store.finishGovernanceModelCallV3(f.seed.delegation_id,f.lease,failed.call_id,'FAILED',f.response({kind:'stop',reason:'Synthetic failed provider'}),'HTTP_ERROR');assert.equal(buildCandidateV3(f.current()),null);
    const c=f.prepare(f.call('observation',observation));f.mark(c);f.finish(c,f.response({kind:'explain',fact_refs:['analysis.n','verification.status'],text:'Synthetic explanation referencing real-shaped fixture facts.'}));
    const candidate=buildCandidateV3(f.current());assert.ok(candidate);assert.equal(f.current().effects.length,1);assert.equal(f.current().effects[0]!.effect_id,effectId);assert.equal(modelSendCountV3(f.current()),3);
    f.store.setGovernanceCandidateV3(f.seed.delegation_id,f.lease,candidate);assert.equal(f.current().acceptance,'OWNER_ACCEPTANCE_PENDING');
    const before=f.current();f.store.rebuildProjections();assert.deepEqual(f.current(),before);
    f.store.decideGovernanceCandidateV3(f.seed.delegation_id,f.lease,f.receipt('ACCEPT',{candidate_digest:candidate.digest,requirements_revision:1}));assert.equal(f.current().acceptance,'ACCEPTED');
    f.store.releaseGovernanceLease(f.seed.delegation_id,f.lease);f.store.acquireGovernanceLease(f.seed.delegation_id,'after-accept');assert.equal(f.current().acceptance,'ACCEPTED');assert.deepEqual(f.current().candidate,candidate);f.store.verifyProjectionConsistency();
  }finally{f.store.close();}
});

test('P2-07/P2-11/P2-18 invalid results, partial bodies and incompatible model identities never become sources',()=>{
  for(const kind of ['partial','foreign-model','wrong-facts','altered-text'] as const){const f=v3StorageFixture('bad-'+kind);try{
    f.approve();const c=f.prepare();f.mark(c);const valid=f.response();let response:ModelResponseV3=valid;
    if(kind==='partial')response={...valid,complete:false,body:null,partial_body:valid.body};
    if(kind==='foreign-model')response={...valid,returned_model:'unapproved-model'};
    if(kind==='wrong-facts')response=f.response({kind:'explain',fact_refs:['secret.file'],text:'bad'});
    if(kind==='altered-text')response={...valid,text:'{"kind":"stop","reason":"changed"}'};
    assert.throws(()=>f.finish(c,response));assert.equal(f.current().model_calls[0]!.status,'DISPATCH_MARKED');assert.equal(f.current().sources.length,0);assert.equal(f.current().effects.length,0);
    f.store.finishGovernanceModelCallV3(f.seed.delegation_id,f.lease,c.call_id,'FAILED',null,'SYNTHETIC_INVALID_RESPONSE');assert.equal(modelSendCountV3(f.current()),1);f.store.verifyProjectionConsistency();
  }finally{f.store.close();}}
});

test('P2-10 two processes compete for the final model send slot; exactly one durable send mark', {timeout:15000}, async()=>{
  const f=v3StorageFixture('model-race',{max:1,realtime:true});const children:ReturnType<typeof fork>[]=[];try{
    f.approve();const call=f.prepare();for(let i=0;i<2;i++)children.push(fork(join(process.cwd(),'dist/test/governance-v3-storage-race.js'),[f.db,f.seed.delegation_id,JSON.stringify(f.lease),call.call_id],{stdio:['ignore','pipe','pipe','ipc'],env:{PATH:process.env.PATH??'',SystemRoot:process.env.SystemRoot??'',TEMP:process.env.TEMP??''}}));
    await Promise.all(children.map(c=>new Promise<void>((resolve,reject)=>{c.once('message',msg=>(msg as {ready?:boolean}).ready?resolve():reject(new Error('child not ready')));c.once('error',reject);c.once('exit',code=>{if(code!==0)reject(new Error('race exit '+code));});})));
    const outcomes=children.map(c=>new Promise<string>((resolve,reject)=>{c.once('message',msg=>resolve((msg as {status:string}).status));c.once('error',reject);}));children.forEach(c=>c.send('start'));assert.deepEqual((await Promise.all(outcomes)).sort(),['MARKED','REJECTED']);
    await Promise.all(children.map(c=>c.exitCode===null?new Promise<void>(resolve=>c.once('exit',()=>resolve())):Promise.resolve()));assert.equal(modelSendCountV3(f.current()),1);assert.equal(f.current().consumed,0);f.store.verifyProjectionConsistency();
  }finally{children.forEach(c=>{if(c.exitCode===null)c.kill();});f.store.close();}
});

test('P2-19 read-only v3 listing neither takes lease nor changes pending model facts',()=>{
  const f=v3StorageFixture('readonly');try{
    f.approve();const c=f.prepare();f.mark(c);const before=f.current(),events=f.store.verifyEventChain().events;
    const reader=new EventStore(f.db,{storeKind:'governance-v1',readonly:true});try{assert.deepEqual(reader.getGovernanceRecord(f.seed.delegation_id),before);assert.deepEqual(reader.listGovernanceRecords(),[before]);}finally{reader.close();}
    assert.deepEqual(f.current(),before);assert.equal(f.store.verifyEventChain().events,events);assert.equal(modelSendCountV3(f.current()),1);
  }finally{f.store.close();}
});

test('P2-09/P2-13 final model gate rechecks time after slow byte/pin readback; durable marker is never refunded',()=>{
  for(const marked of [false,true]){const f=v3StorageFixture('slow-readback-'+marked);try{
    f.approve();const c=f.prepare();if(marked)f.mark(c);
    const gate=()=>marked?f.store.assertGovernanceModelSendV3(f.seed.delegation_id,f.lease,c.call_id,()=>f.advance(3600001)):f.store.markGovernanceModelDispatchV3(f.seed.delegation_id,f.lease,c.call_id,()=>f.advance(3600001));
    assert.throws(gate,/LEASE_FENCED|AUTHORITY_CLOSED/);assert.equal(modelSendCountV3(f.current()),marked?1:0);assert.equal(f.current().model_calls[0]!.status,marked?'DISPATCH_MARKED':'PREPARED');f.store.verifyProjectionConsistency();
  }finally{f.store.close();}}
});

test('P2-12 partial timeout response records bounded prefix and transport identity without a full body digest',()=>{
  const f=v3StorageFixture('partial-timeout');try{
    f.approve();const revision=f.current().revision,c=f.prepare();f.mark(c);const full=f.response();
    const partial:ModelResponseV3={...full,transport_status:'timeout',complete:false,body:null,partial_body:full.body,received_bytes:full.body!.bytes+20,text:null,text_digest:null,result:null};
    f.store.finishGovernanceModelCallV3(f.seed.delegation_id,f.lease,c.call_id,'UNKNOWN',partial,'Timeout; service completion and cost unknown');
    const call=f.current().model_calls[0]!;assert.equal(call.response!.body,null);assert.equal(call.response!.transport_status,'timeout');assert.equal(call.response!.complete,false);assert.equal(call.response!.usage,null);assert.equal(call.response!.raw_usage,null);assert.equal(call.status,'UNKNOWN');assert.equal(modelSendCountV3(f.current()),1);assert.equal(f.current().revision,revision);
    const before=f.current();f.store.rebuildProjections();assert.deepEqual(f.current(),before);f.store.verifyProjectionConsistency();
  }finally{f.store.close();}
});

test('P2-18 exact seed binding rejects provider/config/policy or explanation requirement substitution',()=>{
  const f=v3StorageFixture('seed-binding');try{
    validateSeedV3(f.seed);
    for(const replacement of [
      {...f.seed,model_policy:{...f.seed.model_policy,binding:{...f.seed.model_policy.binding,providerRef:'different-provider'}}},
      {...f.seed,model_policy:{...f.seed.model_policy,binding:{...f.seed.model_policy.binding,requestedModel:'different-model'}}},
      {...f.seed,model_policy:{...f.seed.model_policy,binding:{...f.seed.model_policy.binding,configurationDigest:hashCanonical({changed:true})}}},
      {...f.seed,model_policy:{...f.seed.model_policy,maxAttempts:5}},
      {...f.seed,output_requirements:f.seed.capabilities[0]!.artifact_kinds},
    ])assert.throws(()=>validateSeedV3(replacement),/SCOPE_MISMATCH|UNSUPPORTED_CAPABILITY/);
    assert.equal(f.current().grant,null);assert.equal(f.current().model_calls.length,0);assert.equal(f.current().effects.length,0);
  }finally{f.store.close();}
});
