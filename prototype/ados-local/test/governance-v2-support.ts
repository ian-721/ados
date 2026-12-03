import { randomUUID } from 'node:crypto';
import { GovernanceCoordinator } from '../src/coordinator/governance.js';
import { governanceCardDigestV2, governanceDecisionDigestV2, type GovernanceDecisionV2, type GovernanceReceiptV2 } from '../src/governance/v2-types.js';

export function receiptV2(c: GovernanceCoordinator, action: GovernanceDecisionV2['action'], payload: GovernanceDecisionV2['payload'] = {}, now = new Date().toISOString()): GovernanceReceiptV2 {
  const record = c.currentV2();
  const decision = { action, payload, expected_revision: record.revision, card_digest: governanceCardDigestV2(record) } as GovernanceDecisionV2;
  return { schema_version: 'governance-receipt/v0.2', receipt_id: `synthetic:${randomUUID()}`, delegation_id: record.delegation_id,
    actor_id: record.seed.owner_actor_id, controller_id: 'synthetic-test-controller/v0.1', authn_method: 'synthetic', decision,
    decision_digest: governanceDecisionDigestV2(decision), issued_at: now, reason: 'SYNTHETIC_CONTROL Phase 1 regression, never Owner acceptance' };
}
export const controlV2 = (c: GovernanceCoordinator, action: GovernanceDecisionV2['action'], payload: GovernanceDecisionV2['payload'] = {}, now?: string): Promise<void> => c.controlV2(receiptV2(c, action, payload, now));
export const operationRef = (c: GovernanceCoordinator, resource: string): string => c.currentV2().seed.capabilities.find(operation => operation.scope.resource === resource)!.operation_ref;
export const payloadV2 = (c: GovernanceCoordinator, resource: string): string => JSON.stringify({schema_version:'governance-proposal/v0.2',operation_ref:operationRef(c,resource)});
export function requirementsFor(c: GovernanceCoordinator, resources: readonly string[]) {
  const record = c.currentV2();
  return { schema_version: 'governance-requirements/v0.2' as const, revision: record.requirements.revision + 1,
    items: record.seed.capabilities.filter(operation => resources.includes(operation.scope.resource)).map(operation => ({
      requirement_id: `require:${operation.scope.resource}`, operation_ref: operation.operation_ref,
      required_artifact_kinds: operation.artifact_kinds, verifier_ref: operation.verifier_ref,
    })) };
}
