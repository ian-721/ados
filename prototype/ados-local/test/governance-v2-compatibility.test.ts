import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import Database from 'better-sqlite3';
import { EventStore } from '../src/storage/event-store.js';
import { GovernanceCoordinator } from '../src/coordinator/governance.js';
import { SIGNAL_PROFILE } from '../src/profiles/governance-profiles.js';
import { testRuntime } from './governance-support.js';
import { controlV2 } from './governance-v2-support.js';

test('T13 exact-base compiled pins and historical lock bytes remain unchanged',()=>{
  const manifest=JSON.parse(readFileSync('test/fixtures/governance-v2/baseline-pins.json','utf8')) as {base:string;node:string;lock_lf_sha256:string;pins:Record<string,string>};
  assert.equal(manifest.base,'aabd4953cf899ee64ed853053e101f3460fa3a90');assert.equal(process.version,manifest.node);
  for(const [file,expected]of Object.entries(manifest.pins)) {
    // Phase 3 deliberately adds the approved SDK. The old lock binding remains
    // the exact historical Git object, not the new task's dependency manifest.
    if(file==='package-lock.json') {
      const original:Buffer=execFileSync('git',['show',`${manifest.base}:prototype/ados-local/package-lock.json`]);
      assert.equal(createHash('sha256').update(original).digest('hex'),manifest.lock_lf_sha256,file);
      continue;
    }
    const bytes=readFileSync(file);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,file);
  }
});

test('T08/T13/T14 actual baseline v1 RESTRICT fixture and v2 share one ledger without repin',async()=>{
  const fixture=JSON.parse(readFileSync('test/fixtures/governance-v2/v1-events.json','utf8')) as {events:Record<string,string|number|null>[]};
  const runtimeRoot=testRuntime('v2-mixed-baseline'),database=join(runtimeRoot,'state.sqlite');
  const initialized=new EventStore(database,{storeKind:'governance-v1'});initialized.close();
  const db=new Database(database);
  try{
    const fields=Object.keys(fixture.events[0]!);
    const insert=db.prepare(`INSERT INTO events (${fields.join(',')}) VALUES (${fields.map(()=>'?').join(',')})`);
    db.transaction(()=>{for(const event of fixture.events)insert.run(...fields.map(field=>event[field]));})();
  }finally{db.close();}
  const store=new EventStore(database,{storeKind:'governance-v1'});
  let v1id='';let v1pins:unknown;
  try{
    store.rebuildProjections();store.verifyEventChain();store.verifyProjectionConsistency();
    const record=store.listGovernance()[0]!;v1id=record.delegation_id;v1pins=record.seed.inputs.implementation;
    assert.equal(record.schema_version,'governance-delegation/v0.1');assert.equal(record.requirements_revision,2);
    assert.deepEqual(record.current_scope.map(s=>s.resource),['A']);assert.equal(record.effects.length,2);
    assert.deepEqual(record.candidate!.effect_ids,[record.effects.find(e=>e.action.resource==='A')!.effect_id]);
    assert.equal(record.receipts.at(-1)!.action,'RESTRICT');
  }finally{store.close();}
  const c=new GovernanceCoordinator({runtimeRoot,testHost:{synthetic:true}});
  let v2id='';
  try{
    c.createV2(SIGNAL_PROFILE,{requirementResources:['A'],planResources:['A']});v2id=c.currentV2().delegation_id;
    await controlV2(c,'APPROVE');await c.start();assert.ok(c.currentV2().candidate);
    const implementation=c.currentV2().seed.inputs.implementation as {trusted_modules:Record<string,string>};
    for(const file of ['../governance/v2-wire.js','../governance/v2-coverage.js','../governance/v2-reducer.js','../storage/event-store.js','./governance.js','../proposals/builtin-v2.js'])assert.ok(implementation.trusted_modules[file],file);
  }finally{await c.close();}
  const replay=new EventStore(database,{storeKind:'governance-v1'});
  try{
    const before=replay.listGovernanceRecords();replay.rebuildProjections();replay.verifyEventChain();replay.verifyProjectionConsistency();
    assert.deepEqual(replay.listGovernanceRecords(),before);assert.deepEqual(replay.getGovernance(v1id).seed.inputs.implementation,v1pins);
    assert.equal(replay.getGovernanceV2(v2id).candidate!.coverage.length,1);
  }finally{replay.close();}
  mkdirSync('.ados-local/phase1-evidence',{recursive:true});
  writeFileSync('.ados-local/phase1-evidence/mixed-database.json',JSON.stringify({runtimeRoot:resolve(runtimeRoot),database:resolve(database),v1id,v2id},null,2));
  const corrupt=new Database(database);
  try{const row=corrupt.prepare('SELECT state_json FROM governance_delegations WHERE delegation_id=?').get(v1id) as {state_json:string};const record=JSON.parse(row.state_json);record.seed.inputs.implementation.base='forged-repin';corrupt.prepare('UPDATE governance_delegations SET state_json=? WHERE delegation_id=?').run(JSON.stringify(record),v1id);}finally{corrupt.close();}
  const check=new EventStore(database,{storeKind:'governance-v1'});
  try{assert.throws(()=>check.verifyProjectionConsistency());check.rebuildProjections();check.verifyProjectionConsistency();assert.deepEqual(check.getGovernance(v1id).seed.inputs.implementation,v1pins);}finally{check.close();}
});
