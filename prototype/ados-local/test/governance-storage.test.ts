import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { EventStore } from '../src/storage/event-store.js';
import { BetterSqlite3Driver } from '../src/storage/better-sqlite3-driver.js';
import { hashCanonical } from '../src/canonical/index.js';
import type { GovernanceAction, GovernanceActionScope } from '../src/authority/governance.js';
import { governanceCardDigest, governanceCandidateArtifacts, governanceCandidateSummary, governanceCandidateDigest, type GovernanceDecisionAction, type GovernanceLease, type GovernanceReceipt, type GovernanceRecord, type GovernanceSeed } from '../src/governance/storage-types.js';

process.env.NODE_ENV='test';
const digest=hashCanonical({synthetic:'governance-storage'});
function action(id:string,resource='resource-1',key=resource):GovernanceAction {
  return {schema_version:'governance-action/v0.1',delegation_id:id,logical_key:key,actor_id:'fixed-worker',kind:'fixture.transform',resource,input_digest:digest,method:'fixture/v1',params_digest:digest};
}
function scope(resource='resource-1'):GovernanceActionScope { const a=action('unused',resource);return {kind:a.kind,resource:a.resource,input_digest:a.input_digest,method:a.method,params_digest:a.params_digest}; }
function fixture(name:string, maximum=2, realtime=false) {
  const parent=join(process.cwd(),'.ados-local','governance-test');mkdirSync(parent,{recursive:true});
  const root=mkdtempSync(join(parent,name+'-'));const db=join(root,'state.sqlite');
  let now=Date.now();
  const store=new EventStore(db,{storeKind:'governance-v1',...(realtime?{}:{now:()=>new Date(now).toISOString()})});
  const seed:GovernanceSeed={schema_version:'governance-delegation/v0.1',delegation_id:'gov:'+name,goal:'Synthetic storage regression',profile_id:'fixture',profile_version:'v0.1',profile_digest:digest,execution_profile:'fixed-fixture',pinned_digest:digest,trust_profile:'local-owner-console/v0.1',subject:'fixed-worker',owner_actor_id:'synthetic-owner',inputs:{fixture_digest:digest},output_requirements:['checked artifact'],proposed_scope:[scope(),scope('resource-2')],max_effects:maximum,scenario:name,synthetic:true};
  const created=store.createGovernance(seed,'test-holder');let count=0;
  function receipt(kind:GovernanceDecisionAction,record=store.getGovernance(seed.delegation_id)):GovernanceReceipt {
    return {receipt_id:'receipt-'+ ++count,delegation_id:seed.delegation_id,action:kind,actor_id:'synthetic-owner',controller_id:'synthetic-test-controller/v0.1',authn_method:'synthetic',candidate_digest:kind==='ACCEPT'||kind==='REJECT'?record.candidate?.digest??digest:governanceCardDigest(record),expected_revision:record.revision,issued_at:new Date(realtime?Date.now():now).toISOString(),reason:'synthetic test'};
  }
  return {root,db,store,seed,lease:created.lease,receipt,advance:(ms:number)=>{now+=ms;},approve:()=>store.approveGovernance(seed.delegation_id,created.lease,receipt('APPROVE'))};
}
function current(f:ReturnType<typeof fixture>):GovernanceRecord{return f.store.getGovernance(f.seed.delegation_id);}
function admit(f:ReturnType<typeof fixture>,a=action(f.seed.delegation_id)){return f.store.admitGovernance(f.seed.delegation_id,f.lease,a,current(f).revision);}

test('G01/G03/G04: no grant means no effects; changed actions and strict malformed JSON leave quota intact',()=>{
  const f=fixture('policy');try {
    assert.equal(admit(f).status,'REJECTED');assert.equal(current(f).effects.length,0);
    f.approve();const before=f.store.verifyEventChain().events;
    for(const change of [{actor_id:'impostor'},{input_digest:hashCanonical({changed:true})},{method:'different'},{resource:'outside'}]) assert.equal(admit(f,{...action(f.seed.delegation_id),...change}).status,'REJECTED');
    const raw=JSON.stringify(action(f.seed.delegation_id));
    for(const invalid of [raw.replace('"kind":','"kind":"first","kind":'),raw.replace(/}$/,',"extra":1}'),raw.replace('"kind":"fixture.transform"','"kind":1e999')]) assert.throws(()=>f.store.admitGovernance(f.seed.delegation_id,f.lease,invalid,current(f).revision));
    assert.equal(f.store.verifyEventChain().events,before);assert.equal(current(f).consumed,0);
    assert.equal(admit(f).status,'ADMITTED');assert.equal(current(f).consumed,1);
  } finally {f.store.close();}
});

test('G05/G08: cancellation fences dispatch, not recognition; identical keys never reserve twice',()=>{
  const f=fixture('cancel');try {
    f.approve();const first=admit(f);assert.equal(first.status,'ADMITTED');
    assert.equal(admit(f).status,'EXISTING');assert.equal(current(f).consumed,1);
    assert.equal(admit(f,{...action(f.seed.delegation_id),method:'changed'}).status,'REJECTED');
    f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('CANCEL'));
    assert.throws(()=>f.store.dispatchGovernance(f.seed.delegation_id,f.lease,first.effect.effect_id),/EFFECT_NOT_DISPATCHABLE/);
    assert.equal(current(f).effects[0]?.status,'NOT_SENT');assert.equal(current(f).consumed,0);
    assert.equal(admit(f).status,'EXISTING');
    f.store.observeGovernance(f.seed.delegation_id,f.lease,first.effect.effect_id,{status:'NOT_SENT',cancel_status:'CONFIRMED',verification_status:'NOT_CHECKED',backend_identity:null,evidence:{dispatch_count:0},artifacts:[],reason:'cancel committed before dispatch'});
    assert.equal(current(f).consumed,0);assert.equal(current(f).effects[0]?.reservation,'RELEASED');
    assert.throws(()=>f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('RESUME')),/AUTHORITY_CLOSED/);
    assert.equal(admit(f,action(f.seed.delegation_id,'resource-2')).status,'REJECTED');
    f.store.verifyEventChain();f.store.verifyProjectionConsistency();
  } finally {f.store.close();}
  const before=fixture('cancel-before');try { before.store.controlGovernance(before.seed.delegation_id,before.lease,before.receipt('CANCEL'));assert.equal(admit(before).status,'REJECTED');assert.equal(current(before).effects.length,0); }finally{before.store.close();}
});

test('G06/G14: preapproval restriction narrows grant; pause/resume preserves it and stale receipts cannot rebound',()=>{
  const f=fixture('controls');try {
    f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('RESTRICT'),{allowed_actions:[scope()],max_effects:1});
    const old=f.receipt('APPROVE');f.store.approveGovernance(f.seed.delegation_id,f.lease,old);
    assert.equal(current(f).grant?.allowed_actions.length,1);assert.equal(current(f).grant?.max_effects,1);
    assert.deepEqual(f.store.approveGovernance(f.seed.delegation_id,f.lease,old),current(f));
    const grant=current(f).grant;const stale=f.receipt('PAUSE');
    f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('PAUSE'));assert.equal(admit(f).status,'REJECTED');
    assert.throws(()=>f.store.controlGovernance(f.seed.delegation_id,f.lease,stale),/STALE_DECISION/);
    f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('RESUME'));assert.deepEqual(current(f).grant,grant);
    assert.throws(()=>f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('RESTRICT'),{allowed_actions:[scope(),scope('resource-2')],max_effects:2}),/SCOPE_MISMATCH/);
    assert.equal(admit(f).status,'ADMITTED');
    f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('RESTRICT'),{allowed_actions:[scope()],max_effects:0});
    assert.equal(current(f).consumed,1);assert.equal(current(f).current_max_effects,0);
  } finally {f.store.close();}
});

test('G15: governance projection rebuild preserves lease/effect/budget, stale writer is fenced',()=>{
  const f=fixture('replay');try {
    f.approve();admit(f);const before=current(f);
    f.store.rebuildProjections();assert.deepEqual(current(f),before);
    f.advance(31_000);const next=f.store.acquireGovernanceLease(f.seed.delegation_id,'next-holder');
    assert.equal(next.fencing_token,f.lease.fencing_token+1);
    assert.throws(()=>f.store.admitGovernance(f.seed.delegation_id,f.lease,action(f.seed.delegation_id,'resource-2'),current(f).revision),/LEASE_FENCED/);
    assert.throws(()=>f.store.observeGovernance(f.seed.delegation_id,f.lease,current(f).effects[0]!.effect_id,{status:'NOT_SENT',cancel_status:'NONE',verification_status:'NOT_CHECKED',backend_identity:null,evidence:{},artifacts:[],reason:'old writer'}),/LEASE_FENCED/);
    f.store.testOnlyExec("UPDATE governance_delegations SET state_json=json_set(state_json,'$.consumed',0)");
    assert.throws(()=>f.store.verifyProjectionConsistency(),/GOVERNANCE_PROJECTION_DRIFT/);
    f.store.rebuildProjections();assert.equal(current(f).consumed,1);assert.equal(current(f).lease.fencing_token,next.fencing_token);
  } finally {f.store.close();}
});

test('governance store rejects legacy DB without migration; status readonly does not write and legacy defaults stay at 3',()=>{
  const f=fixture('readonly');const db=f.db;f.store.close();
  const before=readFileSync(db);const ro=new EventStore(db,{storeKind:'governance-v1',readonly:true});try{
    ro.getGovernance(f.seed.delegation_id);ro.verifyEventChain();ro.verifyProjectionConsistency();assert.throws(()=>ro.createGovernance(f.seed,'bad'),/READ_ONLY_STORE/);
  } finally {ro.close();}assert.deepEqual(readFileSync(db),before);
  assert.throws(()=>new EventStore(db),/STORE_KIND_MISMATCH/);
  const legacyPath=join(f.root,'legacy.sqlite');const legacy=new EventStore(legacyPath);assert.equal(legacy.migrations.length,3);legacy.close();const original=readFileSync(legacyPath);
  assert.throws(()=>new EventStore(legacyPath,{storeKind:'governance-v1'}),/STORE_KIND_MISMATCH/);assert.deepEqual(readFileSync(legacyPath),original);
});

test('trusted host clock rollback blocks admission and cannot prolong grant',()=>{
  const f=fixture('clock');try {f.approve();const expiry=current(f).grant!.expires_at_ms;f.advance(-1000);const result=admit(f);assert.equal(result.status,'REJECTED');if(result.status==='REJECTED')assert.equal(result.reason,'CLOCK_UNTRUSTED');assert.equal(current(f).grant!.expires_at_ms,expiry);}finally{f.store.close();}
});

test('G07: two real processes compete for the final quota under BEGIN IMMEDIATE',{timeout:15000},async()=>{
  const f=fixture('race',1,true);let children:ReturnType<typeof fork>[]=[];try {
    f.approve();const revision=current(f).revision;
    children=['resource-1','resource-2'].map(resource=>fork(join(process.cwd(),'dist/test/governance-storage-race.js'),[f.db,f.seed.delegation_id,JSON.stringify(f.lease),JSON.stringify(action(f.seed.delegation_id,resource)),String(revision)],{stdio:['ignore','pipe','pipe','ipc'],env:{PATH:process.env.PATH??'',SystemRoot:process.env.SystemRoot??'',TEMP:process.env.TEMP??''}}));
    const ready=children.map(child=>new Promise<void>((resolve,reject)=>{child.once('message',m=>{if((m as {ready?:boolean}).ready)resolve();else reject(new Error(JSON.stringify(m)));});child.once('error',reject);child.once('exit',code=>{if(code!==0)reject(new Error('race child exited '+code));});}));
    await Promise.all(ready);
    const outcomes=children.map(child=>new Promise<string>((resolve,reject)=>{child.once('message',m=>{const r=m as {status?:string,error?:string};if(r.status)resolve(r.status);else reject(new Error(r.error));});child.once('error',reject);}));
    for(const child of children)child.send('start');
    assert.deepEqual((await Promise.all(outcomes)).sort(),['ADMITTED','REJECTED']);
    await Promise.all(children.map(child=>child.exitCode===null?new Promise<void>(resolve=>child.once('exit',()=>resolve())):Promise.resolve()));
    assert.equal(current(f).consumed,1);assert.equal(current(f).effects.length,1);f.store.verifyProjectionConsistency();
  } finally {for(const child of children)if(child.exitCode===null)child.kill();f.store.close();}
});

test('G12/G13/G14: candidate requires checked terminal current scope; late fact after cancel cannot reopen it',()=>{
  const f=fixture('candidate');try {
    f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('RESTRICT'),{allowed_actions:[scope()],max_effects:1});f.approve();
    const admission=admit(f);assert.notEqual(admission.status,'REJECTED');if(admission.status==='REJECTED')return;
    const effectId=admission.effect.effect_id;f.store.dispatchGovernance(f.seed.delegation_id,f.lease,effectId);
    f.store.observeGovernance(f.seed.delegation_id,f.lease,effectId,{status:'RUNNING',cancel_status:'NONE',verification_status:'NOT_CHECKED',backend_identity:'synthetic-storage-test-child',evidence:{},artifacts:[],reason:'synthetic storage fact'});
    const body={schema_version:'governance-candidate/v0.1' as const,requirements_revision:current(f).requirements_revision,effect_ids:[effectId],artifacts:[],summary:{synthetic:true}};
    const candidate={...body,digest:governanceCandidateDigest(body)};
    assert.throws(()=>f.store.setGovernanceCandidate(f.seed.delegation_id,f.lease,candidate),/GOVERNANCE_EVENT_INVALID/);
    f.store.observeGovernance(f.seed.delegation_id,f.lease,effectId,{status:'SUCCEEDED',cancel_status:'NONE',verification_status:'FAIL',backend_identity:'synthetic-storage-test-child',evidence:{exit_code:0},artifacts:[{path:'synthetic/check.txt',digest}],reason:'independent check failed'});
    assert.throws(()=>f.store.setGovernanceCandidate(f.seed.delegation_id,f.lease,candidate),/GOVERNANCE_EVENT_INVALID/);
    f.store.observeGovernance(f.seed.delegation_id,f.lease,effectId,{status:'SUCCEEDED',cancel_status:'NONE',verification_status:'PASS',backend_identity:'synthetic-storage-test-child',evidence:{synthetic_recheck:true},artifacts:[{path:'synthetic/check.txt',digest}],reason:'synthetic unit check'});
    const checkedBody={...body,artifacts:governanceCandidateArtifacts(current(f)),summary:governanceCandidateSummary(current(f))};
    const checkedCandidate={...checkedBody,digest:governanceCandidateDigest(checkedBody)};
    f.store.setGovernanceCandidate(f.seed.delegation_id,f.lease,checkedCandidate);const stale=f.receipt('ACCEPT');
    f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('CANCEL'));
    assert.throws(()=>f.store.decideGovernanceCandidate(f.seed.delegation_id,f.lease,stale),/STALE_DECISION/);
    f.store.observeGovernance(f.seed.delegation_id,f.lease,effectId,{status:'SUCCEEDED',cancel_status:'NONE',verification_status:'PASS',backend_identity:'synthetic-storage-test-child',evidence:{late:true},artifacts:[{path:'synthetic/check.txt',digest}],reason:'late receipt'});
    assert.equal(current(f).control_state,'CANCELLED');assert.equal(current(f).candidate,null);assert.equal(current(f).acceptance,'OWNER_ACCEPTANCE_PENDING');
    assert.throws(()=>f.store.setGovernanceCandidate(f.seed.delegation_id,f.lease,candidate),/GOVERNANCE_EVENT_INVALID/);
    f.store.verifyEventChain();f.store.rebuildProjections();
  }finally{f.store.close();}
});


test('G06: pause leaves an unsent intent reserved; resume rechecks current scope without second admission',()=>{
  const f=fixture('intent-pause');try{
    f.approve();const admitted=admit(f);assert.equal(admitted.status,'ADMITTED');
    const effectId=admitted.effect.effect_id;const revision=admitted.effect.admission_revision;
    f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('PAUSE'));
    assert.throws(()=>f.store.dispatchGovernance(f.seed.delegation_id,f.lease,effectId),/AUTHORITY_CLOSED/);
    assert.equal(current(f).effects[0]?.status,'INTENT_RECORDED');
    f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('RESUME'));
    const dispatched=f.store.dispatchGovernance(f.seed.delegation_id,f.lease,effectId);
    assert.equal(dispatched.admission_revision,revision);assert.equal(current(f).consumed,1);assert.equal(current(f).effects.length,1);
    f.store.verifyEventChain();f.store.verifyProjectionConsistency();
  }finally{f.store.close();}
});


test('receipt actor must match the pinned Owner; worker cannot approve even through an otherwise well-formed receipt',()=>{
  const f=fixture('owner-binding');try{
    const receipt=f.receipt('APPROVE');
    assert.throws(()=>f.store.approveGovernance(f.seed.delegation_id,f.lease,{...receipt,actor_id:f.seed.subject}),/OWNER_CHANNEL_REQUIRED/);
    assert.equal(current(f).grant,null);assert.equal(current(f).receipts.length,0);
    f.store.approveGovernance(f.seed.delegation_id,f.lease,receipt);assert.equal(current(f).grant?.issuer,f.seed.owner_actor_id);
  }finally{f.store.close();}
});

test('G12: candidate cannot omit, duplicate, add or counterfeit the verified effects artifacts or summary',()=>{
  const f=fixture('candidate-binding');try{
    f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('RESTRICT'),{allowed_actions:[scope()],max_effects:1});f.approve();
    const admitted=admit(f);assert.equal(admitted.status,'ADMITTED');const effectId=admitted.effect.effect_id;
    f.store.dispatchGovernance(f.seed.delegation_id,f.lease,effectId);
    f.store.observeGovernance(f.seed.delegation_id,f.lease,effectId,{status:'SUCCEEDED',cancel_status:'NONE',verification_status:'PASS',backend_identity:'synthetic-binding-child',evidence:{synthetic_oracle:'PASS'},artifacts:[{path:'effect-1/result.json',digest}],reason:'synthetic storage observation'});
    const body={schema_version:'governance-candidate/v0.1' as const,requirements_revision:current(f).requirements_revision,effect_ids:[effectId],artifacts:governanceCandidateArtifacts(current(f)),summary:governanceCandidateSummary(current(f))};
    for(const changed of [
      {...body,artifacts:[]},
      {...body,artifacts:[...body.artifacts,...body.artifacts]},
      {...body,artifacts:[...body.artifacts,{path:'unrelated.html',digest}]},
      {...body,artifacts:[{path:'effect-1/result.json',digest:hashCanonical({counterfeit:true})}]},
      {...body,summary:{claimed:'PASS'}},
    ])assert.throws(()=>f.store.setGovernanceCandidate(f.seed.delegation_id,f.lease,{...changed,digest:governanceCandidateDigest(changed)}),/GOVERNANCE_EVENT_INVALID/);
    assert.equal(current(f).candidate,null);
    f.store.setGovernanceCandidate(f.seed.delegation_id,f.lease,{...body,digest:governanceCandidateDigest(body)});
    assert.notEqual(current(f).candidate,null);f.store.verifyEventChain();f.store.rebuildProjections();
  }finally{f.store.close();}
});

test('G06/G11: removing a sent resource records cancellation obligation atomically and blocks new work until observed terminal',()=>{
  const f=fixture('restriction-obligation');try{
    f.approve();const admitted=admit(f,action(f.seed.delegation_id,'resource-2'));assert.equal(admitted.status,'ADMITTED');const id=admitted.effect.effect_id;
    f.store.dispatchGovernance(f.seed.delegation_id,f.lease,id);
    f.store.observeGovernance(f.seed.delegation_id,f.lease,id,{status:'RUNNING',cancel_status:'NONE',verification_status:'NOT_CHECKED',backend_identity:'synthetic-owned-child',evidence:{},artifacts:[],reason:'synthetic started'});
    f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('RESTRICT'),{allowed_actions:[scope()],max_effects:2});
    assert.equal(current(f).effects[0]?.cancel_status,'REQUESTED');assert.equal(current(f).has_unknown,true);assert.equal(admit(f).status,'REJECTED');
    assert.throws(()=>f.store.observeGovernance(f.seed.delegation_id,f.lease,id,{status:'RUNNING',cancel_status:'NONE',verification_status:'NOT_CHECKED',backend_identity:'synthetic-owned-child',evidence:{},artifacts:[],reason:'erase pending cancellation'}),/GOVERNANCE_EVENT_INVALID/);
    f.store.observeGovernance(f.seed.delegation_id,f.lease,id,{status:'CANCELLED',cancel_status:'CONFIRMED',verification_status:'FAIL',backend_identity:'synthetic-owned-child',evidence:{close_confirmed:true},artifacts:[],reason:'synthetic close observation'});
    assert.equal(current(f).has_unknown,false);assert.equal(current(f).consumed,1);assert.equal(admit(f).status,'ADMITTED');
    f.store.verifyEventChain();f.store.rebuildProjections();
  }finally{f.store.close();}
});

test('G11/G15: takeover marks an unobserved dispatched effect UNKNOWN and terminal conflicts stay historical',()=>{
  const f=fixture('orphan');try{
    f.approve();const admitted=admit(f);assert.equal(admitted.status,'ADMITTED');const id=admitted.effect.effect_id;
    f.store.dispatchGovernance(f.seed.delegation_id,f.lease,id);
    f.advance(31000);const next=f.store.acquireGovernanceLease(f.seed.delegation_id,'recovery-holder');
    assert.equal(current(f).effects[0]?.status,'UNKNOWN');assert.equal(current(f).has_unknown,true);
    const denied=f.store.admitGovernance(f.seed.delegation_id,next,action(f.seed.delegation_id,'resource-2'),current(f).revision);assert.equal(denied.status,'REJECTED');
    f.store.observeGovernance(f.seed.delegation_id,next,id,{status:'CANCELLED',cancel_status:'CONFIRMED',verification_status:'FAIL',backend_identity:'synthetic-known-exited',evidence:{close_confirmed:true},artifacts:[],reason:'synthetic terminal readback'});
    f.store.observeGovernance(f.seed.delegation_id,next,id,{status:'SUCCEEDED',cancel_status:'NONE',verification_status:'PASS',backend_identity:'synthetic-known-exited',evidence:{late:true},artifacts:[{path:'late/result.json',digest}],reason:'conflicting late completion'});
    assert.equal(current(f).effects[0]?.status,'CANCELLED');assert.match(current(f).effects[0]?.reason??'',/CONFLICTING_OBSERVATION/);assert.equal(current(f).has_unknown,true);
    f.store.verifyEventChain();f.store.rebuildProjections();
  }finally{f.store.close();}
});

test('clock high-water includes denied requests so rollback above the prior committed floor still blocks',()=>{
  const f=fixture('clock-denied');try{
    f.approve();f.advance(10000);assert.equal(admit(f,{...action(f.seed.delegation_id),resource:'out-of-scope'}).status,'REJECTED');
    f.advance(-5000);const result=admit(f);assert.equal(result.status,'REJECTED');if(result.status==='REJECTED')assert.equal(result.reason,'CLOCK_UNTRUSTED');
    f.advance(5000);assert.equal(admit(f).status,'ADMITTED');
  }finally{f.store.close();}
});


test('one active dispatch across independent delegation leases; a second session cannot send another worker',()=>{
  const f=fixture('one-dispatch');try{
    f.approve();const first=admit(f);assert.equal(first.status,'ADMITTED');f.store.dispatchGovernance(f.seed.delegation_id,f.lease,first.effect.effect_id);
    const id='gov:second-dispatch';const second=f.store.createGovernance({...f.seed,delegation_id:id},'second-controller');
    const receipt={...f.receipt('APPROVE'),delegation_id:id,candidate_digest:governanceCardDigest(second),expected_revision:second.revision};
    const approved=f.store.approveGovernance(id,second.lease,receipt);
    const admission=f.store.admitGovernance(id,second.lease,action(id),approved.revision);assert.equal(admission.status,'ADMITTED');
    assert.throws(()=>f.store.dispatchGovernance(id,second.lease,admission.effect.effect_id),/EFFECT_UNKNOWN/);
    assert.equal(f.store.getGovernance(id).effects[0]?.status,'INTENT_RECORDED');
    f.store.verifyEventChain();f.store.verifyProjectionConsistency();
  }finally{f.store.close();}
});

test('projection rebuild holds one writer snapshot and cannot erase a concurrent admission',()=>{
  const f=fixture('rebuild-snapshot',1); const other=new EventStore(f.db,{storeKind:'governance-v1'});
  const verify=f.store.verifyEventChain.bind(f.store); let attempted=false;
  try {
    f.approve();
    f.store.verifyEventChain=()=>{
      if(!attempted){attempted=true;assert.throws(()=>other.admitGovernance(f.seed.delegation_id,f.lease,action(f.seed.delegation_id),current(f).revision),/locked|busy/i);}
      return verify();
    };
    f.store.rebuildProjections(); assert.equal(attempted,true);
    assert.equal(admit(f).status,'ADMITTED');
    assert.equal(admit(f,action(f.seed.delegation_id,'resource-2')).status,'REJECTED');
    assert.equal(current(f).consumed,1); assert.equal(current(f).effects.length,1);
    f.store.verifyProjectionConsistency();
  } finally {other.close();f.store.close();}
});

test('failed final rebuild validation rolls back all projection writes',()=>{
  const f=fixture('rebuild-rollback'); const reader=new BetterSqlite3Driver(f.db,{readonly:true});
  const verify=f.store.verifyProjectionConsistency.bind(f.store);
  try {
    f.approve(); assert.equal(admit(f).status,'ADMITTED');
    const before=reader.get('SELECT * FROM projection_meta'); const record=current(f);
    f.advance(1000);
    f.store.verifyProjectionConsistency=()=>{throw new Error('INJECTED_FINAL_REPLAY_CHECK');};
    assert.throws(()=>f.store.rebuildProjections(),/INJECTED_FINAL_REPLAY_CHECK/);
    assert.deepEqual(reader.get('SELECT * FROM projection_meta'),before); assert.deepEqual(current(f),record);
    f.store.verifyProjectionConsistency=verify; verify();
  } finally {reader.close();f.store.close();}
});

test('readonly projection verification observes one snapshot during a legitimate heartbeat',()=>{
  const f=fixture('read-snapshot'); const ro=new EventStore(f.db,{storeKind:'governance-v1',readonly:true});
  const list=ro.listGovernanceRecords.bind(ro); let interleaved=false;
  try {
    f.approve();
    ro.listGovernanceRecords=()=>{
      if(!interleaved){interleaved=true;f.store.heartbeatGovernanceLease(f.seed.delegation_id,f.lease);}
      return list();
    };
    ro.verifyProjectionConsistency(); assert.equal(interleaved,true); ro.verifyProjectionConsistency();
  } finally {ro.close();f.store.close();}
});

test('worker launch rechecks current authority after preparation without another event or quota charge',()=>{
  for(const change of ['none','pause','cancel','restrict','quota','lease-expiry','grant-expiry','takeover'] as const){
    const f=fixture('launch-'+change);
    try {
      f.approve(); const admitted=admit(f); assert.equal(admitted.status,'ADMITTED'); const id=admitted.effect.effect_id;
      assert.throws(()=>f.store.assertGovernanceWorkerLaunch(f.seed.delegation_id,f.lease,id),/EFFECT_NOT_DISPATCHABLE/);
      f.store.dispatchGovernance(f.seed.delegation_id,f.lease,id);
      if(change==='pause'||change==='cancel') f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt(change==='pause'?'PAUSE':'CANCEL'));
      if(change==='restrict'||change==='quota') f.store.controlGovernance(f.seed.delegation_id,f.lease,f.receipt('RESTRICT'),{allowed_actions:change==='restrict'?[scope('resource-2')]:current(f).current_scope,max_effects:change==='quota'?0:2});
      if(change==='grant-expiry'){f.store.heartbeatGovernanceLease(f.seed.delegation_id,f.lease,7200);f.advance(3600000);}
      if(change==='lease-expiry'||change==='takeover')f.advance(31000);
      if(change==='takeover')f.store.acquireGovernanceLease(f.seed.delegation_id,'replacement-holder');
      const events=f.store.verifyEventChain().events, consumed=current(f).consumed;
      if(change==='none') f.store.assertGovernanceWorkerLaunch(f.seed.delegation_id,f.lease,id);
      else assert.throws(()=>f.store.assertGovernanceWorkerLaunch(f.seed.delegation_id,f.lease,id),/LEASE_FENCED|AUTHORITY_CLOSED|EFFECT_NOT_DISPATCHABLE|BUDGET_EXCEEDED/);
      assert.equal(f.store.verifyEventChain().events,events);assert.equal(current(f).consumed,consumed);f.store.verifyProjectionConsistency();
    } finally {f.store.close();}
  }
});
