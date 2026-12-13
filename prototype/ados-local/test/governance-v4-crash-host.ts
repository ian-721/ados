import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createV4Host } from './governance-v4-support.js';

// An actual process loss at a persisted boundary. This is an injected synthetic host, never production argv.
const boundary = process.argv[2]!, runtimeRoot = process.argv[3]!;
let snapshot: () => never;
const t = await createV4Host(`crash-${boundary}`, { runtimeRoot, testHost: { synthetic: true,
  ...(boundary === 'source' ? { afterExternalSource: () => snapshot() } : {}),
  ...(boundary === 'intent' ? { afterExternalAdmission: () => snapshot() } : {}),
  ...(boundary === 'dispatch' ? { afterSetup: () => snapshot() } : {}) } });
snapshot = (): never => {
  mkdirSync(runtimeRoot, { recursive: true });
  writeFileSync(join(runtimeRoot, 'crash-boundary.json'), JSON.stringify(t.host.currentV4(), null, 2) + '\n');
  process.exit(93);
};
await t.decide('approve'); await t.submit();
