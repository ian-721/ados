import { EventStore } from '../src/storage/event-store.js';
import type { GovernanceAction } from '../src/authority/governance.js';
import type { GovernanceLease } from '../src/governance/storage-types.js';

// Only the Node test host starts this IPC child; it is not reachable from the product CLI.
const [databasePath, delegationId, leaseJson, actionJson, revision] = process.argv.slice(2);
if (!databasePath || !delegationId || !leaseJson || !actionJson || !revision || !process.send) throw new Error('TEST_HOST_REQUIRED');
const store = new EventStore(databasePath, {storeKind:'governance-v1'});
process.send({ready:true});
process.once('message', () => {
  try {
    const result=store.admitGovernance(delegationId,JSON.parse(leaseJson) as GovernanceLease,JSON.parse(actionJson) as GovernanceAction,Number(revision));
    process.send?.({status:result.status});
  } catch(error) { process.send?.({error:error instanceof Error?error.message:String(error)});process.exitCode=1; }
  finally {store.close();process.disconnect();}
});
