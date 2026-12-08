import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashCanonical, sha256Text } from '../canonical/index.js';
import { PHASE3_CONTRACT_V4, externalAccessPolicyV4, type GovernanceSeedV4 } from '../governance/v4-types.js';
import { calibrationOperation, prepareCalibrationInput, type CalibrationMetadata } from '../profiles/calibration/index.js';
import type { JsonObject, JsonValue } from '../types.js';

export interface CalibrationTaskInputV4 { readonly userRequest: string; readonly inputPath: string; readonly metadata: CalibrationMetadata }
export function phase3Binding(packageRoot: string): JsonObject {
  const root = fileURLToPath(new URL('../', import.meta.url)), coordinator = join(root, 'coordinator');
  const files: string[] = [];
  const visit = (dir: string): void => { for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name); if (entry.isDirectory()) visit(path); else if (entry.isFile() && path.endsWith('.js')) files.push(path);
  } };
  visit(root);
  for (const [path, digest] of [[PHASE3_CONTRACT_V4.path, PHASE3_CONTRACT_V4.digest], [PHASE3_CONTRACT_V4.english_path, PHASE3_CONTRACT_V4.english_digest]]) {
    if (sha256Text(readFileSync(join(packageRoot, 'docs', path!.split('/').at(-1)!))) !== digest) throw new Error('SCOPE_MISMATCH:Phase 3 contract bytes');
  }
  return { node_version: process.version, node_digest: sha256Text(readFileSync(process.execPath)),
    modules: Object.fromEntries(files.sort().map(path => { const key = relative(coordinator, path).replace(/\\/g, '/'); return [key.startsWith('.') ? key : `./${key}`, sha256Text(readFileSync(path))]; })),
    lock_digest: sha256Text(readFileSync(join(packageRoot, 'package-lock.json'))), semantic_version: 'governance-delegation/v0.4', phase3_contract: { ...PHASE3_CONTRACT_V4 } };
}
export function prepareCalibrationSeedV4(input: CalibrationTaskInputV4, options: {
  packageRoot: string; runtimeRoot: string; delegationId: string; actorId: string; synthetic: boolean; now: string; scenario: string;
}): GovernanceSeedV4 {
  if (!input.userRequest.trim() || Buffer.byteLength(input.userRequest, 'utf8') > 8192) throw new Error('INVALID_INPUT:user request limit');
  const snapshotPath = join(options.runtimeRoot, 'inputs', options.delegationId.replace(/[^A-Za-z0-9_-]/g, '_'), 'input.csv');
  const snapshot = prepareCalibrationInput(resolve(input.inputPath), snapshotPath, input.metadata);
  const operation = calibrationOperation(snapshot.input_digest, input.metadata), implementation = phase3Binding(options.packageRoot);
  const external_access = externalAccessPolicyV4(operation.operation_ref);
  const inputs: JsonObject = { input_path: snapshot.input_path, input_digest: snapshot.input_digest, input_bytes: snapshot.input_bytes,
    input_identity: snapshot.input_identity as unknown as JsonValue, input_summary: snapshot.summary as unknown as JsonValue,
    method: operation.scope.method, implementation, setup_description: '在独立任务目录生成一次带截距 OLS；保留原始输入及全部观测。',
    verification_description: '独立 QR、逐行残差、图表数据、证据绑定；不作仪器合格判定。', metadata: input.metadata as unknown as JsonValue, original_path: resolve(input.inputPath) };
  return { schema_version: 'governance-delegation/v0.4', delegation_id: options.delegationId, goal: input.userRequest,
    profile_id: operation.profile_id, profile_version: operation.profile_version, profile_digest: operation.profile_digest,
    execution_profile: 'fixed-local-node-worker/v0.3', trust_profile: 'local-owner-console/v0.1',
    pinned_digest: hashCanonical({ profile_digest: operation.profile_digest, capabilities: [operation] as unknown as JsonValue, implementation, input_digest: snapshot.input_digest, external_access: external_access as unknown as JsonValue }),
    subject: `worker:${options.delegationId}`, owner_actor_id: options.actorId, inputs, output_requirements: operation.artifact_kinds, capabilities: [operation],
    requirements: { schema_version: 'governance-requirements/v0.4', revision: 1, items: [{ requirement_id: 'require:calibration',
      operation_ref: operation.operation_ref, required_artifact_kinds: operation.artifact_kinds, verifier_ref: operation.verifier_ref }] },
    plan: { schema_version: 'governance-plan/v0.4', revision: 1, operation_refs: [operation.operation_ref], source_ref: 'trusted-calibration-preparation/v0.4' },
    proposed_scope: [operation.scope], max_effects: 1, scenario: options.scenario, synthetic: options.synthetic, external_access };
}
