import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { GovernanceCoordinator } from '../src/coordinator/governance.js';
import { EventStore } from '../src/storage/event-store.js';
import { SIGNAL_PROFILE } from '../src/profiles/governance-profiles.js';
import { controlV2 } from './governance-v2-support.js';

// Fault at the real transaction boundary, after persisted admission and before
// any dispatch event, setup or worker. Only this disposable child is patched.
const runtimeRoot = resolve(process.argv[2]!);
EventStore.prototype.dispatchGovernance = function (id) {
  writeFileSync(join(runtimeRoot, 'intent-crash.json'), JSON.stringify(this.getGovernanceV2(id), null, 2));
  process.exit(18);
};
const c = new GovernanceCoordinator({ runtimeRoot, testHost: { synthetic: true } });
c.createV2(SIGNAL_PROFILE, { permissionResources: ['A'], requirementResources: ['A'], planResources: ['A'] }, 'SYNTHETIC_CRASH_BEFORE_FIRST_DISPATCH');
await controlV2(c, 'APPROVE');
await c.start();
throw new Error('Admission/dispatch crash checkpoint did not execute');
