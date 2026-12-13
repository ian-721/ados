import { parseStrictJson } from '../authority/wire.js';
import { canonicalJson, hashCanonical, sha256Text } from '../canonical/index.js';
import type { GovernanceAction } from '../authority/governance.js';
import type { JsonValue } from '../types.js';
import { calibrationOperation, CALIBRATION_PROFILE, CALIBRATION_METHOD, validateCalibrationMetadata } from '../profiles/calibration/index.js';
import type { OperationV2 } from './v2-types.js';
import { exactV2 as exact, textV2 as text, naturalV2 as natural, digestV2 as digest, timeV2 as time, sameV2 as same, validatePermissionV2, validateScopeV2 } from './v2-wire.js';
import { validateRequirementsV3, validatePlanV3 } from './v3-wire.js';
import { PHASE3_CONTRACT_V4, EXTERNAL_ADAPTER_V4, externalAccessPolicyV4, governanceDecisionDigestV4, semanticContextDigestV4,
  type GovernanceSeedV4, type GovernanceReceiptV4, type GovernanceRecordV4, type RequirementsV4, type PlanV4,
  type ExternalSourceV4, type ExternalProposalArguments, type ScientificFactsV4 } from './v4-types.js';

function fail(reason = 'INVALID_INPUT'): never { throw new Error(reason); }
function bounded(value: unknown, maximum = 512 * 1024): void {
  const raw = JSON.stringify(value); if (typeof raw !== 'string' || Buffer.byteLength(raw) > maximum) fail('INVALID_INPUT:wire limit'); parseStrictJson(raw);
}
export function validateRequirementsV4(value: unknown, capabilities?: readonly OperationV2[]): asserts value is RequirementsV4 {
  exact(value, ['schema_version', 'revision', 'items']);
  if (value.schema_version !== 'governance-requirements/v0.4') fail('UNSUPPORTED_GOVERNANCE_VERSION');
  validateRequirementsV3({ ...value, schema_version: 'governance-requirements/v0.3' }, capabilities);
}
export function validatePlanV4(value: unknown, capabilities?: readonly OperationV2[]): asserts value is PlanV4 {
  exact(value, ['schema_version', 'revision', 'operation_refs', 'source_ref']);
  if (value.schema_version !== 'governance-plan/v0.4') fail('UNSUPPORTED_GOVERNANCE_VERSION');
  validatePlanV3({ ...value, schema_version: 'governance-plan/v0.3' }, capabilities);
}
export function validateImplementationV4(value: unknown): void {
  exact(value, ['node_version', 'node_digest', 'modules', 'lock_digest', 'semantic_version', 'phase3_contract']);
  if (value.node_version !== 'v22.23.1' || value.semantic_version !== 'governance-delegation/v0.4' || !same(value.phase3_contract, PHASE3_CONTRACT_V4)) fail('UNSUPPORTED_CAPABILITY:implementation binding');
  digest(value.node_digest); digest(value.lock_digest);
  if (value.modules === null || typeof value.modules !== 'object' || Array.isArray(value.modules)) fail();
  const modules = value.modules as Record<string, unknown>; Object.values(modules).forEach(digest);
  for (const path of ['../governance/v4-types.js', '../governance/v4-wire.js', '../governance/v4-reducer.js', '../governance/v4-coverage.js', '../governance/common-effects.js', '../governance/version-dispatcher.js', '../storage/event-store.js', '../authority/governance.js', '../authority/wire.js', '../canonical/index.js', '../profiles/calibration/index.js', '../profiles/calibration/worker.js', '../profiles/calibration/input.js', '../profiles/calibration/fit.js', '../profiles/calibration/renderer.js', '../verifiers/calibration.js', '../compiler/calibration-task-v4.js', '../application/owner-context.js', '../application/governed-task.js', '../adapters/mcp/server.js', '../adapters/mcp/connection.js', '../governance/console.js', '../governance/console-v4.js', '../governance/v4-view.js', '../evidence/governance-v4-report.js', './governance.js']) {
    if (!Object.hasOwn(modules, path)) fail('UNSUPPORTED_CAPABILITY:missing trusted module ' + path);
  }
}
export function validateSeedV4(value: unknown): asserts value is GovernanceSeedV4 {
  bounded(value); exact(value, ['schema_version', 'delegation_id', 'goal', 'profile_id', 'profile_version', 'profile_digest', 'execution_profile', 'pinned_digest', 'trust_profile', 'subject', 'owner_actor_id', 'inputs', 'output_requirements', 'capabilities', 'requirements', 'plan', 'proposed_scope', 'max_effects', 'scenario', 'synthetic', 'external_access']);
  if (value.schema_version !== 'governance-delegation/v0.4' || value.profile_id !== CALIBRATION_PROFILE || value.profile_version !== 'v0.3' || value.execution_profile !== 'fixed-local-node-worker/v0.3' || value.trust_profile !== 'local-owner-console/v0.1' || typeof value.synthetic !== 'boolean' || value.max_effects !== 1) fail('UNSUPPORTED_CAPABILITY:seed');
  for (const key of ['delegation_id', 'subject', 'owner_actor_id', 'scenario']) text(value[key]); text(value.goal, 8192);
  if (!(value.delegation_id as string).startsWith('gov:') || value.subject === value.owner_actor_id) fail(); digest(value.profile_digest); digest(value.pinned_digest);
  const input = value.inputs; exact(input, ['input_path', 'input_digest', 'method', 'implementation', 'setup_description', 'verification_description', 'metadata', 'original_path', 'input_summary', 'input_bytes', 'input_identity']);
  exact(input.input_identity, ['dev', 'ino']); for (const v of Object.values(input.input_identity)) if (typeof v !== 'string' || !/^\d+$/.test(v)) fail();
  text(input.input_path); text(input.original_path); digest(input.input_digest); text(input.setup_description); text(input.verification_description); natural(input.input_bytes, 1);
  if (input.input_bytes > 1048576 || input.method !== CALIBRATION_METHOD) fail();
  const metadata = validateCalibrationMetadata(input.metadata); validateImplementationV4(input.implementation);
  const summary = input.input_summary; exact(summary, ['n', 'x_min', 'x_max', 'y_min', 'y_max', 'duplicate_x_count', 'duplicate_observation_count', 'format_check']);
  natural(summary.n, 3); if (summary.n > 10000 || summary.format_check !== 'PASS') fail(); natural(summary.duplicate_x_count); natural(summary.duplicate_observation_count);
  for (const field of ['x_min', 'x_max', 'y_min', 'y_max']) if (typeof summary[field] !== 'number' || !Number.isFinite(summary[field]) || Math.abs(summary[field] as number) > 1e9) fail();
  const operation = calibrationOperation(input.input_digest, metadata);
  if (!same(value.output_requirements, operation.artifact_kinds) || !same(value.capabilities, [operation]) || value.profile_digest !== operation.profile_digest) fail('UNSUPPORTED_CAPABILITY:capability directory');
  if (!same(value.external_access, externalAccessPolicyV4(operation.operation_ref))) fail('UNSUPPORTED_CAPABILITY:external policy');
  validateRequirementsV4(value.requirements, [operation]); validatePlanV4(value.plan, [operation]);
  if (value.requirements.revision !== 1 || value.plan.revision !== 1 || !Array.isArray(value.proposed_scope)) fail(); value.proposed_scope.forEach(validateScopeV2);
  if (!same(value.proposed_scope, [operation.scope])) fail();
  const pinned = hashCanonical({ profile_digest: value.profile_digest, capabilities: value.capabilities as JsonValue,
    implementation: input.implementation as JsonValue, input_digest: input.input_digest, external_access: value.external_access as JsonValue });
  if (value.pinned_digest !== pinned) fail('SCOPE_MISMATCH:pinned digest');
}
export function parseSeedV4(raw: unknown): GovernanceSeedV4 { const value = typeof raw === 'string' ? parseStrictJson(raw) : raw; validateSeedV4(value); return value; }
export function validateReceiptV4(value: unknown): asserts value is GovernanceReceiptV4 {
  bounded(value); exact(value, ['schema_version', 'receipt_id', 'delegation_id', 'actor_id', 'controller_id', 'authn_method', 'decision', 'decision_digest', 'issued_at', 'reason']);
  if (value.schema_version !== 'governance-receipt/v0.4') fail('UNSUPPORTED_GOVERNANCE_VERSION');
  for (const key of ['receipt_id', 'delegation_id', 'actor_id']) text(value[key]); text(value.reason, 4096, true); time(value.issued_at); digest(value.decision_digest);
  if (!((value.controller_id === 'local-owner-console/v0.1' && value.authn_method === 'os_user_presence') || (value.controller_id === 'synthetic-test-controller/v0.1' && value.authn_method === 'synthetic'))) fail('OWNER_CHANNEL_REQUIRED');
  const d = value.decision; exact(d, ['action', 'expected_revision', 'card_digest', 'payload']); natural(d.expected_revision, 1); digest(d.card_digest);
  switch (d.action) {
    case 'APPROVE': case 'PAUSE': case 'RESUME': case 'CANCEL': exact(d.payload, []); break;
    case 'CONTINUE': exact(d.payload, ['source_record_id', 'effect_id', 'context_digest']);
      for (const key of ['source_record_id', 'effect_id']) if (d.payload[key] !== null) text(d.payload[key]); digest(d.payload.context_digest); break;
    case 'RESTRICT_PERMISSION': exact(d.payload, ['permission']); validatePermissionV2(d.payload.permission); break;
    case 'REVISE_REQUIREMENTS': exact(d.payload, ['requirements']); validateRequirementsV4(d.payload.requirements); break;
    case 'APPLY_CHANGE': exact(d.payload, ['permission', 'requirements']); validatePermissionV2(d.payload.permission); validateRequirementsV4(d.payload.requirements); break;
    case 'ACCEPT': case 'REJECT': exact(d.payload, ['candidate_digest', 'requirements_revision']); digest(d.payload.candidate_digest); natural(d.payload.requirements_revision, 1); break;
    default: fail('UNSUPPORTED_CAPABILITY:decision');
  }
  if (governanceDecisionDigestV4(d as unknown as GovernanceReceiptV4['decision']) !== value.decision_digest) fail('DECISION_DIGEST_MISMATCH');
}
export function validateExternalProposalArguments(value: unknown): asserts value is ExternalProposalArguments {
  bounded(value, 65536); if (value === null || typeof value !== 'object' || Array.isArray(value)) fail();
  exact(value, ['operation_ref', 'expected_revision', 'context_digest', ...(Object.hasOwn(value, 'reason') ? ['reason'] : [])]);
  // JSON Schema maxLength counts Unicode code points, not UTF-8 bytes or UTF-16 units.
  if (typeof value.operation_ref !== 'string' || [...value.operation_ref].length < 1 || [...value.operation_ref].length > 256) fail('INVALID_INPUT:operation reference');
  natural(value.expected_revision, 1); digest(value.context_digest);
  if (Object.hasOwn(value, 'reason') && (typeof value.reason !== 'string' || [...value.reason].length > 1024)) fail('INVALID_INPUT:reason');
}
/** Preserve the entire SDK-decoded argument object before business validity checks. */
export function validateSourceV4(value: unknown, record?: GovernanceRecordV4, current = false): asserts value is ExternalSourceV4 {
  bounded(value); exact(value, ['schema_version', 'source_record_id', 'delegation_id', 'authenticated_subject', 'source_kind', 'activation_id', 'adapter_ref', 'native_call_id', 'native_thread_id', 'native_session_id', 'protocol_request_id', 'received_metadata', 'raw_payload', 'raw_payload_digest', 'created_at', 'context']);
  if (value.schema_version !== 'governance-external-source/v0.4' || !['external_harness', 'synthetic_test'].includes(value.source_kind as string) || value.adapter_ref !== EXTERNAL_ADAPTER_V4) fail('UNSUPPORTED_CAPABILITY:source');
  for (const key of ['source_record_id', 'delegation_id', 'authenticated_subject', 'activation_id']) text(value[key]);
  for (const key of ['native_call_id', 'native_thread_id', 'native_session_id']) if (value[key] !== null) text(value[key], 65536);
  if (value.protocol_request_id !== null && typeof value.protocol_request_id !== 'string' && !(typeof value.protocol_request_id === 'number' && Number.isFinite(value.protocol_request_id))) fail('INVALID_INPUT:protocol request identity');
  if (typeof value.protocol_request_id === 'string') text(value.protocol_request_id, 65536, true);
  if (value.received_metadata === null || typeof value.received_metadata !== 'object' || Array.isArray(value.received_metadata)) fail(); bounded(value.received_metadata, 65536);
  exact(value.context, ['revision', 'semantic_digest']); natural(value.context.revision, 1); digest(value.context.semantic_digest);
  text(value.raw_payload, 65536); digest(value.raw_payload_digest); time(value.created_at);
  const args = parseStrictJson(value.raw_payload); validateExternalProposalArguments(args);
  if (canonicalJson(args as unknown as JsonValue) !== value.raw_payload || sha256Text(value.raw_payload) !== value.raw_payload_digest) fail('SOURCE_DIGEST_MISMATCH');
  if (value.context.revision !== args.expected_revision || value.context.semantic_digest !== args.context_digest) fail('SOURCE_CONTEXT_MISMATCH');
  if (record) {
    if (value.delegation_id !== record.delegation_id || value.authenticated_subject !== record.subject) fail('SUBJECT_MISMATCH');
    if (value.source_kind === 'synthetic_test' && !record.seed.synthetic) fail('OWNER_CHANNEL_REQUIRED');
    if (current && (value.context.revision !== record.revision || value.context.semantic_digest !== semanticContextDigestV4(record))) fail('STALE_EXTERNAL_CONTEXT');
  }
}
export function actionFromOperationV4(record: GovernanceRecordV4, ref: string): GovernanceAction {
  const op = record.seed.capabilities.find(item => item.operation_ref === ref); if (!op) fail('UNSUPPORTED_CAPABILITY:operation');
  return { schema_version: 'governance-action/v0.1', delegation_id: record.delegation_id, actor_id: record.subject, logical_key: op.operation_ref, ...op.scope };
}
export function actionFromSourceV4(record: GovernanceRecordV4, source: ExternalSourceV4): GovernanceAction {
  validateSourceV4(source, record); return actionFromOperationV4(record, (parseStrictJson(source.raw_payload) as unknown as ExternalProposalArguments).operation_ref);
}
export function validateScientificFactsV4(value: unknown): asserts value is ScientificFactsV4 {
  exact(value, ['n', 'intercept', 'slope', 'SSE', 'residual_standard_deviation', 'R2', 'R2_status', 'warnings']); natural(value.n, 3);
  for (const key of ['intercept', 'slope', 'SSE', 'residual_standard_deviation']) if (typeof value[key] !== 'number' || !Number.isFinite(value[key])) fail('VERIFIED_FACT_INVALID');
  if ((value.SSE as number) < 0 || (value.residual_standard_deviation as number) < 0 || value.n > 10000) fail('VERIFIED_FACT_INVALID');
  if (!(value.R2_status === 'defined' && typeof value.R2 === 'number' && Number.isFinite(value.R2) || value.R2_status === 'not_defined_constant_y' && value.R2 === null)) fail('VERIFIED_FACT_INVALID');
  if (!Array.isArray(value.warnings) || value.warnings.length > 32) fail('VERIFIED_FACT_INVALID'); value.warnings.forEach(w => text(w, 2048)); bounded(value, 16384);
}
