import { randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { GovernanceCoordinator, type GovernanceTestHost } from '../src/coordinator/governance.js';
import { governanceCardDigest, type GovernanceReceipt, type GovernanceDecisionAction, type GovernanceRestriction } from '../src/governance/storage-types.js';
export function syntheticReceipt(c: GovernanceCoordinator, action: GovernanceDecisionAction, reason = 'SYNTHETIC_CONTROL scenario decision', now = new Date().toISOString()): GovernanceReceipt {
  const record = c.current();
  return { receipt_id: `synthetic-${randomUUID()}`, delegation_id: record.delegation_id, action,
    actor_id: record.seed.owner_actor_id, controller_id: 'synthetic-test-controller/v0.1', authn_method: 'synthetic',
    candidate_digest: action === 'ACCEPT' || action === 'REJECT' ? record.candidate?.digest ?? '' : governanceCardDigest(record),
    expected_revision: record.revision, issued_at: now, reason };
}
export async function syntheticControl(c: GovernanceCoordinator, action: GovernanceDecisionAction, restriction?: GovernanceRestriction, now?: string): Promise<void> {
  await c.control(syntheticReceipt(c, action, 'SYNTHETIC_CONTROL scenario decision', now), restriction);
}
export function testRuntime(label: string): string {
  const root = resolve('.ados-local/governance-tests'); mkdirSync(root, { recursive: true });
  return mkdtempSync(join(root, `${label}-`));
}
export function testCoordinator(label: string, extra: Partial<GovernanceTestHost> = {}, runtimeRoot = testRuntime(label)): GovernanceCoordinator {
  return new GovernanceCoordinator({ runtimeRoot, testHost: { synthetic: true, ...extra } });
}