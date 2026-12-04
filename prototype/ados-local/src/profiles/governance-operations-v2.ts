import { hashCanonical } from '../canonical/index.js';
import type { JsonObject, JsonValue } from '../types.js';
import type { GovernanceActionScope } from '../authority/governance.js';
import { planProfile, SIGNAL_PROFILE, SOFTWARE_PROFILE, SIGNAL_METHOD, SOFTWARE_METHOD, type GovernanceProfilePlan } from './governance-profiles.js';
import type { OperationV2, RequirementsV2, PlanV2 } from '../governance/v2-types.js';

export interface ProfileSelectionV2 {
  readonly permissionResources?: readonly string[];
  readonly requirementResources?: readonly string[];
  readonly planResources?: readonly string[];
}
export function operationRefV2(operation: Omit<OperationV2, 'operation_ref'>): string {
  return `operation:${hashCanonical(operation as unknown as JsonValue)}`;
}
/** Complete finite definitions; no proposer-controlled path, command or parameter. */
export function operationDirectoryV2(profileId: string, profileVersion: string, profileDigest: string, inputDigest: string): readonly OperationV2[] {
  const signal = profileId === SIGNAL_PROFILE;
  if ((!signal && profileId !== SOFTWARE_PROFILE) || profileVersion !== 'v0.1') throw new Error('UNSUPPORTED_CAPABILITY:profile version');
  return (signal ? ['A', 'B'] : ['src/add.mjs']).map(resource => {
    const method = signal ? SIGNAL_METHOD : SOFTWARE_METHOD;
    const parameters: JsonObject = signal
      ? { intercept: true, tolerance: 1e-10, observations_per_resource: 5, input_read_scope: 'entire-fixed-csv' }
      : { target: 'src/add.mjs', before: 'a - b', after: 'a + b', tests: ['positive', 'negative', 'zero'] };
    const scope: GovernanceActionScope = { kind: signal ? 'signal.fit' : 'software.apply_fixed_patch', resource,
      input_digest: inputDigest, method, params_digest: hashCanonical({ profile_digest: profileDigest, resource, method }) };
    const body = { profile_id: profileId, profile_version: profileVersion, profile_digest: profileDigest, scope, parameters,
      verifier_ref: signal ? 'normal-equations-and-residuals/v1' : 'independent-node-tests/v1',
      artifact_kinds: signal ? ['signal-json', 'signal-svg', 'signal-html'] : ['software-candidate', 'software-diff', 'software-test-record'] };
    return { operation_ref: operationRefV2(body), ...body };
  });
}
export function requirementsForOperationsV2(operations: readonly OperationV2[], revision = 1): RequirementsV2 {
  return { schema_version: 'governance-requirements/v0.2', revision,
    items: operations.map(operation => ({ requirement_id: `requirement:${operation.operation_ref}`, operation_ref: operation.operation_ref,
      required_artifact_kinds: [...operation.artifact_kinds], verifier_ref: operation.verifier_ref })) };
}
export function planForOperationsV2(operations: readonly OperationV2[], revision = 1, sourceRef = 'builtin_template:fixed-profile/v0.2'): PlanV2 {
  return { schema_version: 'governance-plan/v0.2', revision, operation_refs: operations.map(operation => operation.operation_ref), source_ref: sourceRef };
}
export function selectOperationsV2(operations: readonly OperationV2[], resources: readonly string[]): readonly OperationV2[] {
  if (!Array.isArray(resources) || resources.length > operations.length || new Set(resources).size !== resources.length) throw new Error('INVALID_INPUT:operation selection');
  return resources.map(resource => {
    const operation = operations.find(item => item.scope.resource === resource);
    if (!operation) throw new Error('UNSUPPORTED_CAPABILITY:operation');
    return operation;
  });
}
export function planProfileV2(profileId: string, inputPath?: string, selection: ProfileSelectionV2 = {}): {
  profile: GovernanceProfilePlan; capabilities: readonly OperationV2[]; requirements: RequirementsV2; plan: PlanV2;
  proposed_scope: readonly GovernanceActionScope[]; max_effects: number;
} {
  const profile = planProfile(profileId, inputPath);
  const capabilities = operationDirectoryV2(profile.profile_id, profile.version, profile.digest, profile.input_digest);
  const permission = selectOperationsV2(capabilities, selection.permissionResources ?? profile.resources);
  const required = selectOperationsV2(capabilities, selection.requirementResources ?? profile.resources);
  const planned = selectOperationsV2(capabilities, selection.planResources ?? required.map(operation => operation.scope.resource));
  if (permission.length === 0 || required.length === 0) throw new Error('INVALID_INPUT:nonempty permission and requirements required');
  return { profile, capabilities, requirements: requirementsForOperationsV2(required), plan: planForOperationsV2(planned),
    proposed_scope: permission.map(operation => operation.scope), max_effects: profile.max_effects };
}
