import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { GovernanceCoordinator, readGovernanceRecordStatus } from '../src/coordinator/governance.js';
import { SIGNAL_PROFILE, SOFTWARE_PROFILE } from '../src/profiles/governance-profiles.js';
import { EventStore } from '../src/storage/event-store.js';
import { buildGovernanceV2View, renderGovernanceV2Console } from '../src/governance/v2-view.js';
import { writeGovernanceV2Report } from '../src/evidence/governance-v2-report.js';
import { testCoordinator, testRuntime } from './governance-support.js';
import { receiptV2, controlV2, operationRef, payloadV2, requirementsFor } from './governance-v2-support.js';

const started = (c: GovernanceCoordinator) => new Set(c.currentV2().effects.flatMap(e=>e.observations).filter(o=>o.evidence.worker_started === true).map(o=>o.backend_identity)).size;

test('T01/T02/T03/T06/T15 S1-S3 real workers and same-console reviewable evidence', async () => {
  const runtimeRoot=resolve('.ados-local/governance-v1');
  const evidence=resolve('.ados-local/phase1-evidence/scenarios'); mkdirSync(evidence,{recursive:true});
  const results=[];
  for (const scenario of ['S1','S2','S3']) {
    const c=new GovernanceCoordinator({runtimeRoot,testHost:{synthetic:true}});
    let id='';
    try {
      c.createV2(SIGNAL_PROFILE,{permissionResources:['A','B'],requirementResources:scenario==='S1'?['A']:['A','B'],planResources:['A']},`phase1-${scenario}`);
      id=c.currentV2().delegation_id;
      await controlV2(c,'APPROVE'); await c.start();
      assert.equal(started(c),1); assert.equal(c.currentV2().effects[0]!.action.resource,'A');
      assert.equal(c.currentV2().effects[0]!.verification_status,'PASS');
      if (scenario==='S1') { assert.ok(c.currentV2().candidate); assert.equal(c.currentV2().candidate!.coverage.length,1); }
      else if (scenario==='S2') {
        const requirements=c.currentV2().requirements;
        await controlV2(c,'RESTRICT_PERMISSION',{permission:{allowed_actions:c.currentV2().current_scope.filter(s=>s.resource==='A'),max_effects:2}});
        assert.deepEqual(c.currentV2().requirements,requirements);
        c.revisePlan([operationRef(c,'A'),operationRef(c,'B')]);
        const source=c.recordProposal(payloadV2(c,'B'));
        const denied=await c.submitProposal(source.source_record_id);assert.equal(denied.status,'REJECTED');
        assert.equal(c.currentV2().candidate,null);assert.equal(started(c),1);
        assert.ok(buildGovernanceV2View(c.currentV2()).requirements.some(r=>r.resource==='B'&&r.status==='MISSING'));
      } else {
        const before=c.currentV2();
        await controlV2(c,'APPLY_CHANGE',{requirements:requirementsFor(c,['A']),permission:{allowed_actions:before.current_scope.filter(s=>s.resource==='A'),max_effects:2}});
        assert.equal(c.currentV2().revision,before.revision+1);
        assert.equal(c.currentV2().requirements.revision,before.requirements.revision+1);
        assert.equal(c.currentV2().consumed,before.consumed);assert.deepEqual(c.currentV2().effects,before.effects);
        assert.ok(c.currentV2().candidate);
      }
      const record=c.currentV2();
      assert.equal(record.acceptance,'OWNER_ACCEPTANCE_PENDING');
      assert.equal(record.proposal_links.filter(l=>l.effect_id===record.effects[0]!.effect_id).length,1);
      assert.equal(record.sources[0]!.source_kind,'builtin_template');
      assert.ok(record.effects[0]!.artifacts.some(a=>a.path.endsWith('.json')));
      assert.ok(record.effects[0]!.artifacts.some(a=>a.path.endsWith('.svg')));
      assert.ok(record.effects[0]!.artifacts.some(a=>a.path.endsWith('.html')));
    } finally {await c.close();}
    const record=readGovernanceRecordStatus(process.cwd(),id,runtimeRoot);assert.equal(record.schema_version,'governance-delegation/v0.2');
    if(record.schema_version!=='governance-delegation/v0.2')throw new Error('wrong version');
    const page=writeGovernanceV2Report(record,join(evidence,`${scenario}.html`),runtimeRoot);
    writeFileSync(join(evidence,`${scenario}-console.txt`),renderGovernanceV2Console(buildGovernanceV2View(record)));
    writeFileSync(join(evidence,`${scenario}-record.json`),JSON.stringify(record,null,2));
    const html=readFileSync(page,'utf8'); assert.match(html,/builtin_template/);assert.match(html,/SYNTHETIC_CONTROL/);
    results.push({scenario,delegation_id:id,page,console:join(evidence,`${scenario}-console.txt`),artifacts:record.effects.flatMap(e=>e.artifacts),acceptance:record.acceptance,candidate:record.candidate?.digest??null});
  }
  writeFileSync(join(evidence,'index.json'),JSON.stringify({schema_version:'phase1-scenario-evidence/v1',control:'SYNTHETIC_CONTROL',results},null,2));
});

test('T01 software profile also passes through recorded builtin proposals and real verifier',async()=>{
  const c=testCoordinator('v2-software');try{c.createV2(SOFTWARE_PROFILE);await controlV2(c,'APPROVE');await c.start();assert.ok(c.currentV2().candidate);assert.equal(started(c),1);assert.equal(c.currentV2().effects[0]!.verification_status,'PASS');}finally{await c.close();}
});

test('T07/T09 completed B stays valid after permission restriction and sources never redispatch',async()=>{
  const c=testCoordinator('v2-historical');try{
    c.createV2(SIGNAL_PROFILE);await controlV2(c,'APPROVE');await c.start();assert.equal(started(c),2);
    const oldSource=c.currentV2().sources.find(s=>s.raw_payload.includes(operationRef(c,'B')))!;
    const consumed=c.currentV2().consumed;
    await controlV2(c,'RESTRICT_PERMISSION',{permission:{allowed_actions:c.currentV2().current_scope.filter(s=>s.resource==='A'),max_effects:2}});
    c.revisePlan([operationRef(c,'A')]);
    const recognized=await c.submitProposal(oldSource.source_record_id);assert.equal(recognized.status,'EXISTING');
    assert.equal(started(c),2);assert.equal(c.currentV2().consumed,consumed);
    assert.equal(c.currentV2().candidate!.coverage.find(r=>r.operation_ref===operationRef(c,'B'))!.status,'COVERED');
    assert.equal(c.currentV2().requirements.items.length,2);
    const differentSource=c.recordProposal(payloadV2(c,'A'));assert.equal((await c.submitProposal(differentSource.source_record_id)).status,'EXISTING');assert.equal(started(c),2);
    const history=c.currentV2().effects;
    await controlV2(c,'APPLY_CHANGE',{requirements:requirementsFor(c,['A']),permission:{allowed_actions:c.currentV2().current_scope,max_effects:2}});
    assert.deepEqual(c.currentV2().effects,history);assert.equal(c.currentV2().consumed,2);assert.equal(c.currentV2().candidate!.coverage.length,1);
  }finally{await c.close();}
});

test('T11 crash recovery observes original v2 source/effect without auto-dispatch',async()=>{
  const runtimeRoot=testRuntime('v2-crash');
  const child=spawnSync(process.execPath,[resolve('dist/test/governance-v2-crash-host.js'),runtimeRoot],{cwd:process.cwd(),encoding:'utf8',timeout:30000,windowsHide:true});
  assert.equal(child.status,17,child.stdout+child.stderr);
  const {id}=JSON.parse(readFileSync(join(runtimeRoot,'task.json'),'utf8')) as {id:string};
  const initial=readGovernanceRecordStatus(process.cwd(),id,runtimeRoot);
  const c=testCoordinator('v2-recovered',{now:()=>new Date(Date.now()+31000).toISOString()},runtimeRoot);
  try{
    await c.openRecord(id);assert.equal(c.currentV2().effects.length,1);assert.equal(started(c),1);
    assert.equal(c.currentV2().effects[0]!.effect_id,initial.effects[0]!.effect_id);
    assert.equal(c.currentV2().effects[0]!.status,'SUCCEEDED');assert.ok(c.currentV2().candidate);
    const source=c.currentV2().sources[0]!;assert.equal((await c.submitProposal(source.source_record_id)).status,'EXISTING');assert.equal(started(c),1);
  }finally{await c.close();}
});

test('T04/T11 deleting a requirement alone does not cancel a legal in-flight B',async()=>{
  let hit!:()=>void;const barrier=new Promise<void>(r=>hit=r);let release!:()=>void;
  const c=testCoordinator('v2-require-inflight',{checkpoint:r=>r.resource==='B',onCheckpoint:(_r,done)=>{release=done;hit();}});
  try{
    c.createV2(SIGNAL_PROFILE);await controlV2(c,'APPROVE');const run=c.start();await barrier;
    const grant=c.currentV2().grant;
    await controlV2(c,'REVISE_REQUIREMENTS',{requirements:requirementsFor(c,['A'])});
    assert.deepEqual(c.currentV2().grant,grant);assert.equal(c.currentV2().effects.find(e=>e.action.resource==='B')!.cancel_status,'NONE');
    assert.equal(c.currentV2().candidate,null);release();await run;
    assert.equal(started(c),2);assert.ok(c.currentV2().candidate);assert.equal(c.currentV2().effects.find(e=>e.action.resource==='B')!.status,'SUCCEEDED');
  }finally{await c.close();}
});

test('T12 v2 last launch check fences a replaced writer before spawning',async()=>{
  let now=Date.now();
  const c=testCoordinator('v2-final-fence',{now:()=>new Date(now).toISOString(),afterSetup:(_request,host)=>{
    now+=31000;
    const store=new EventStore(join(host.runtimeRoot,'state.sqlite'),{storeKind:'governance-v1',now:()=>new Date(now).toISOString()});
    try{store.acquireGovernanceLease(host.currentV2().delegation_id,'v2-replacement');}finally{store.close();}
  }});
  try{
    c.createV2(SIGNAL_PROFILE);await controlV2(c,'APPROVE',{},new Date(now).toISOString());
    await assert.rejects(c.start(),/LEASE_FENCED/);assert.equal(started(c),0);assert.equal(c.currentV2().candidate,null);
  }finally{await c.close();}
});

test('T11 direct submitProposal is tracked by orderly close until actual child observation',async()=>{
  let hit!:()=>void;const barrier=new Promise<void>(r=>hit=r);
  const c=testCoordinator('v2-direct-close',{checkpoint:()=>true,onCheckpoint:()=>hit()});
  c.createV2(SIGNAL_PROFILE,{requirementResources:['A'],planResources:['A']});await controlV2(c,'APPROVE');
  const id=c.currentV2().delegation_id,source=c.recordProposal(payloadV2(c,'A'));
  const submitted=c.submitProposal(source.source_record_id);await barrier;
  await c.close();await submitted;
  const record=readGovernanceRecordStatus(process.cwd(),id,c.runtimeRoot);
  assert.equal(record.effects[0]!.status,'SUCCEEDED');assert.equal(record.effects[0]!.verification_status,'PASS');
  assert.equal(record.effects[0]!.evidence.close_confirmed,true);assert.equal(record.lease.live,false);
});

test('T10 stale decision, changed artifacts and changed input refuse acceptance',async()=>{
  const c=testCoordinator('v2-stale');try{
    c.createV2(SIGNAL_PROFILE,{requirementResources:['A'],planResources:['A']});await controlV2(c,'APPROVE');await c.start();
    const old=receiptV2(c,'ACCEPT',{candidate_digest:c.currentV2().candidate!.digest,requirements_revision:c.currentV2().requirements.revision});
    await controlV2(c,'REVISE_REQUIREMENTS',{requirements:requirementsFor(c,['A','B'])});
    await assert.rejects(c.controlV2(old));assert.equal(c.currentV2().acceptance,'OWNER_ACCEPTANCE_PENDING');
    await controlV2(c,'REVISE_REQUIREMENTS',{requirements:requirementsFor(c,['A'])});
    const accept=receiptV2(c,'ACCEPT',{candidate_digest:c.currentV2().candidate!.digest,requirements_revision:c.currentV2().requirements.revision});
    const artifact=c.currentV2().candidate!.artifacts.find(a=>a.path.endsWith('.json'))!;
    writeFileSync(join(c.runtimeRoot,artifact.path),'{}');
    await assert.rejects(c.controlV2(accept));assert.equal(c.currentV2().acceptance,'OWNER_ACCEPTANCE_PENDING');assert.equal(c.currentV2().candidate,null);
  }finally{await c.close();}
  const packageRoot=join(testRuntime('v2-input-package'),'package');
  mkdirSync(join(packageRoot,'test/fixtures/governance/signal'),{recursive:true});
  cpSync('migrations',join(packageRoot,'migrations'),{recursive:true});cpSync('package-lock.json',join(packageRoot,'package-lock.json'));
  cpSync('test/fixtures/governance/signal/measurements.csv',join(packageRoot,'test/fixtures/governance/signal/measurements.csv'));
  const inputHost=new GovernanceCoordinator({packageRoot,runtimeRoot:join(packageRoot,'.ados-local/governance-v1'),testHost:{synthetic:true}});
  try{
    inputHost.createV2(SIGNAL_PROFILE,{requirementResources:['A'],planResources:['A']});await controlV2(inputHost,'APPROVE');await inputHost.start();
    const accept=receiptV2(inputHost,'ACCEPT',{candidate_digest:inputHost.currentV2().candidate!.digest,requirements_revision:inputHost.currentV2().requirements.revision});
    writeFileSync(join(packageRoot,'test/fixtures/governance/signal/measurements.csv'),'sample,x,y\nA,0,99\n');
    await assert.rejects(inputHost.controlV2(accept));assert.equal(inputHost.currentV2().acceptance,'OWNER_ACCEPTANCE_PENDING');
  }finally{await inputHost.close();}
});

test('T11 v2 PAUSE and CANCEL retain the owned-worker disposition and UNKNOWN guard',async()=>{
  let checkpoint!:()=>void;const reached=new Promise<void>(r=>checkpoint=r);
  let release!:()=>void;
  const c=testCoordinator('v2-pause',{checkpoint:()=>true,onCheckpoint:(_request,done)=>{release=done;checkpoint();}});
  try{
    c.createV2(SIGNAL_PROFILE);await controlV2(c,'APPROVE');const run=c.start();await reached;await controlV2(c,'PAUSE');release();await run;
    assert.equal(started(c),1);assert.equal(c.currentV2().control_state,'PAUSED');assert.equal(c.currentV2().candidate,null);
    await controlV2(c,'CANCEL');assert.equal(c.currentV2().control_state,'CANCELLED');await c.start();assert.equal(started(c),1);await assert.rejects(controlV2(c,'RESUME'));
  }finally{await c.close();}
  let hit!:()=>void;const barrier=new Promise<void>(r=>hit=r);let unblock!:()=>void;
  const u=testCoordinator('v2-unknown',{checkpoint:()=>true,onCheckpoint:(_r,done)=>{unblock=done;hit();},requestTermination:()=>false,cancelWaitMs:20});
  try{
    u.createV2(SIGNAL_PROFILE);await controlV2(u,'APPROVE');const run=u.start();await barrier;
    await controlV2(u,'RESTRICT_PERMISSION',{permission:{allowed_actions:u.currentV2().current_scope.filter(s=>s.resource==='B'),max_effects:2}});
    assert.equal(u.currentV2().has_unknown,true);const source=u.recordProposal(payloadV2(u,'B'));
    assert.equal((await u.submitProposal(source.source_record_id)).status,'REJECTED');assert.equal(started(u),1);assert.equal(u.currentV2().candidate,null);
    await controlV2(u,'PAUSE');unblock();await run;assert.equal(started(u),1);assert.equal(u.currentV2().effects[0]!.cancel_status,'CONFIRMED');
  }finally{await u.close();}
});
