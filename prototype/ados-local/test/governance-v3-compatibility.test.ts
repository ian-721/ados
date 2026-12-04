import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import Database from 'better-sqlite3';
import { EventStore } from '../src/storage/event-store.js';
import type { GovernanceRecordV2 } from '../src/governance/v2-types.js';
import { v3StorageFixture } from './governance-v3-storage-support.js';

test('P2-19 seven direct execution modules retain exact Phase 2 baseline compiled bytes',()=>{
  assert.equal(process.version,'v22.23.1');
  const pins:Record<string,string>={
    'profiles/governance-software.js':'b8a3aba4add01b8bbd95a63571f65c182204acff0941894394c911b1f217acb8',
    'profiles/governance-worker.js':'00e69826e6981b78bf6a6ecc4da4e3b100c7f452bc727ce6ce2a0f87188c3955',
    'canonical/index.js':'5e6cf1264c53f1b83291333325fe49d4c2aceef0a8f60e7a2f4fcfccc5437c56',
    'profiles/governance-profiles.js':'cae3695688a65a1243b0456af2eaa560ee89957d9f873bfe0a1d434bb38cebac',
    'verifiers/governance-profiles.js':'b34798c97a770f785d248f4fe70a7c25f4aa2d972d39ec44827ebd9d1d328f7e',
    'authority/wire.js':'50d866dc4440feb68ba7dd15ec21a88483c5a4504ebcf65a1df7e5178096f3d1',
    'profiles/governance-renderer.js':'caf2f01223321b29cbf66b3458abf9b6c2857b2896ad59aeb88cc0950d94bb6f',
  };
  for(const [path,digest] of Object.entries(pins))assert.equal(createHash('sha256').update(readFileSync('dist/src/'+path)).digest('hex'),digest,path);
});

test('P2-19 actual fixed-base v2 acceptance, source links and pins replay unchanged alongside v3 in the same physical tables',()=>{
  const baseline=JSON.parse(readFileSync('test/fixtures/governance-v3/fixed-base-v2-events.json','utf8')) as {base:string;synthetic:boolean;record:GovernanceRecordV2;events:Record<string,string|number|null>[]};
  assert.equal(baseline.base,'c5078830ec0cca1b22b3b84da04ba4a25f487059');assert.equal(baseline.synthetic,true);assert.equal(baseline.record.acceptance,'ACCEPTED');
  const f=v3StorageFixture('mixed-v3'),v3Seed=f.seed;f.store.close();
  const path=f.root+'/mixed.sqlite',empty=new EventStore(path,{storeKind:'governance-v1'});empty.close();
  const database=new Database(path);try{const fields=Object.keys(baseline.events[0]!);const insert=database.prepare(`INSERT INTO events (${fields.join(',')}) VALUES (${fields.map(()=>'?').join(',')})`);database.transaction(()=>{for(const event of baseline.events)insert.run(...fields.map(field=>event[field]));})();}finally{database.close();}
  const store=new EventStore(path,{storeKind:'governance-v1',now:f.clock});try{
    store.rebuildProjections();store.verifyEventChain();store.verifyProjectionConsistency();assert.deepEqual(store.getGovernanceV2(baseline.record.delegation_id),baseline.record);
    store.createGovernanceV3(v3Seed,'v3-holder');const before=store.listGovernanceRecords();assert.equal(before.length,2);
    store.rebuildProjections();store.verifyEventChain();store.verifyProjectionConsistency();assert.deepEqual(store.listGovernanceRecords(),before);
    const after=store.getGovernanceV2(baseline.record.delegation_id);assert.deepEqual(after,baseline.record);assert.deepEqual(after.seed.inputs.implementation,baseline.record.seed.inputs.implementation);
    assert.throws(()=>store.getGovernanceV2(v3Seed.delegation_id),/UNSUPPORTED_GOVERNANCE_VERSION/);
  }finally{store.close();}
});
