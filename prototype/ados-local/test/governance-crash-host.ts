import { writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { testCoordinator, syntheticControl } from './governance-support.js';
import { SIGNAL_PROFILE } from '../src/profiles/governance-profiles.js';
const root = process.argv[2]!;
const mode = process.argv[3]!;
const at = Date.now();
const c = testCoordinator('crash-host', { now: () => new Date(at).toISOString(), afterWorkerClosed: request => {
  if (mode === 'unknown') unlinkSync(join(request.output_dir, 'receipt.json'));
  process.exit(86); // Real process termination: artifacts exist, terminal observation has not committed.
} }, root);
c.create(SIGNAL_PROFILE, mode === 'complete' ? 'G10-host-interruption-after-artifacts' : 'G11-missing-completion-receipt');
writeFileSync(join(root, 'test-binding.json'), JSON.stringify({ id: c.current().delegation_id, at }));
await syntheticControl(c, 'RESTRICT', { allowed_actions: c.current().current_scope.filter(s => s.resource === 'A'), max_effects: 1 }, new Date(at).toISOString());
await syntheticControl(c, 'APPROVE', undefined, new Date(at).toISOString());
await c.start();
throw new Error('FAULT_NOT_TRIGGERED');