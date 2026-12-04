import { EventStore } from '../src/storage/event-store.js';
import type { GovernanceLease } from '../src/governance/storage-types.js';
const [db,id,leaseRaw,sourceId]=process.argv.slice(2);
const store=new EventStore(db!,{storeKind:'governance-v1'});
process.send?.({ready:true});
process.once('message',()=>{
  try {process.send?.({status:store.submitGovernanceProposal(id!,JSON.parse(leaseRaw!) as GovernanceLease,sourceId!).status});}
  catch(error){process.send?.({error:error instanceof Error?error.message:String(error)});process.exitCode=1;}
  finally {store.close();process.disconnect();}
});
