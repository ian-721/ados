import { EventStore } from '../src/storage/event-store.js';
import type { GovernanceLease } from '../src/governance/storage-types.js';
const [db,id,rawLease,callId]=process.argv.slice(2);
const store=new EventStore(db!,{storeKind:'governance-v1'}),lease=JSON.parse(rawLease!) as GovernanceLease;
process.send?.({ready:true});process.once('message',()=>{try{store.markGovernanceModelDispatchV3(id!,lease,callId!);process.send?.({status:'MARKED'});}catch(error){process.send?.({status:'REJECTED',reason:error instanceof Error?error.message:String(error)});}finally{store.close();process.disconnect();}});
