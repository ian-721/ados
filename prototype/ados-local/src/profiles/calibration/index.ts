import { closeSync, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashCanonical, sha256Text } from '../../canonical/index.js';
import { parseStrictJson } from '../../authority/wire.js';
import { assertLocalPath, exactObject, type GovernanceArtifact } from '../governance-profiles.js';
import type { OperationV2 } from '../../governance/v2-types.js';
import type { JsonObject, JsonValue } from '../../types.js';
import { parseCalibrationCsv } from './input.js';

export const CALIBRATION_PROFILE = 'local-calibration/v0.3';
export const CALIBRATION_METHOD = 'ols-linear-intercept-scaled/v1';
export const CALIBRATION_RESOURCE = 'selected-snapshot';
export const CALIBRATION_VERIFIER = 'scaled-two-column-qr/v1';
export const CALIBRATION_ARTIFACTS = [
  ['analysis.json', 'calibration-analysis'], ['residuals.csv', 'calibration-residuals'],
  ['fit.svg', 'calibration-fit-svg'], ['residuals.svg', 'calibration-residuals-svg'],
  ['report.html', 'calibration-report'],
] as const;
export interface CalibrationMetadata {
  readonly x_label: string; readonly y_label: string;
  readonly x_unit: string; readonly y_unit: string; readonly source_note: string;
}
export const DEFAULT_CALIBRATION_METADATA: CalibrationMetadata = {
  x_label: 'x', y_label: 'y', x_unit: '来源未说明', y_unit: '来源未说明', source_note: '用户选择的本地测量数据；来源由用户说明。',
};
export interface CalibrationPoint { readonly row: number; readonly x: number; readonly y: number }
export interface CalibrationInputSummary {
  readonly n: number; readonly x_min: number; readonly x_max: number;
  readonly y_min: number; readonly y_max: number; readonly duplicate_x_count: number;
  readonly duplicate_observation_count: number; readonly format_check: 'PASS';
}
export interface CalibrationInput {
  readonly input_path: string; readonly input_digest: string; readonly input_bytes: number;
  readonly input_identity: CalibrationInputIdentity;
  readonly metadata: CalibrationMetadata; readonly summary: CalibrationInputSummary;
}
export interface CalibrationInputIdentity { readonly dev: string; readonly ino: string }
export interface CalibrationWorkerRequest {
  readonly schema_version: 'calibration-worker-request/v0.3';
  readonly effect_id: string; readonly attempt: number; readonly profile_id: typeof CALIBRATION_PROFILE;
  readonly input_path: string; readonly input_digest: string; readonly method: typeof CALIBRATION_METHOD;
  readonly input_identity: CalibrationInputIdentity;
  readonly resource: typeof CALIBRATION_RESOURCE; readonly output_dir: string;
  readonly metadata: CalibrationMetadata; readonly synthetic_checkpoint: boolean;
}
export interface CalibrationAnalysis {
  readonly schema_version: 'calibration-analysis/v0.3'; readonly effect_id: string;
  readonly attempt: number; readonly input_digest: string; readonly metadata_digest: string;
  readonly method: typeof CALIBRATION_METHOD; readonly n: number;
  readonly intercept: number; readonly slope: number; readonly SSE: number;
  readonly residual_standard_deviation: number; readonly R2: number | null;
  readonly R2_status: 'defined' | 'not_defined_constant_y';
  readonly normalized: { readonly mx: number; readonly sx: number; readonly sy: number;
    readonly alpha: number; readonly beta: number; readonly SSE: number; readonly SST: number };
  readonly metadata: CalibrationMetadata; readonly summary: CalibrationInputSummary;
  readonly warnings: readonly string[];
}
export interface CalibrationResidual extends CalibrationPoint { readonly predicted: number; readonly residual: number }
export interface CalibrationReceipt {
  readonly schema_version: 'calibration-worker-receipt/v0.3'; readonly effect_id: string;
  readonly attempt: number; readonly profile_id: typeof CALIBRATION_PROFILE;
  readonly input_digest: string; readonly metadata_digest: string;
  readonly input_identity: CalibrationInputIdentity;
  readonly method: typeof CALIBRATION_METHOD; readonly resource: typeof CALIBRATION_RESOURCE;
  readonly output_identity: string; readonly artifacts: readonly GovernanceArtifact[];
}
export function calibrationWarnings(summary: CalibrationInputSummary, constantY: boolean): string[] {
  const warnings = [
    '带截距的普通最小二乘；全部观测按原行序保留，不删点、不插补、不去重。',
    '高 R² 不证明仪器合格；未作测量不确定度、溯源或计量合格判定。',
    '预测以中心化/尺度化表示为准；原尺度截距在大偏置、小跨度输入下可能受消减影响。',
    '核验容差是工程数值检查容差，不是仪器精度或测量不确定度。',
  ];
  if (summary.duplicate_x_count > 0) warnings.push(`重复 x：${summary.duplicate_x_count}；观测全部保留。`);
  if (summary.duplicate_observation_count > 0) warnings.push(`完全重复观测：${summary.duplicate_observation_count}；全部保留。`);
  if (constantY) warnings.push('y 为常数；R² 未定义，报告为 null，不将其视为零或一。');
  return warnings;
}
export function validateCalibrationMetadata(value: unknown): CalibrationMetadata {
  const object = exactObject(value, ['x_label', 'y_label', 'x_unit', 'y_unit', 'source_note']);
  for (const text of Object.values(object)) if (typeof text !== 'string' || text.length === 0 || Buffer.byteLength(text, 'utf8') > 1024 || /[\u0000-\u001f\u007f-\u009f]/u.test(text)) throw new Error('INVALID_INPUT:calibration metadata');
  return object as unknown as CalibrationMetadata;
}
export function calibrationMetadataDigest(metadata: CalibrationMetadata): string {
  return hashCanonical(validateCalibrationMetadata(metadata) as unknown as JsonValue);
}
export function validateCalibrationInputIdentity(value: unknown): CalibrationInputIdentity {
  const object = exactObject(value, ['dev', 'ino']);
  if (![object.dev, object.ino].every(value => typeof value === 'string' && /^(0|[1-9][0-9]{0,30})$/u.test(value))) throw new Error('INVALID_INPUT:calibration file identity');
  return object as unknown as CalibrationInputIdentity;
}
/** Bound reads also detect replacement by an identical-byte regular file. */
function readOpenedInput(path: string): { bytes: Buffer; input_identity: CalibrationInputIdentity } {
  assertLocalPath(path);
  if (!lstatSync(path).isFile()) throw new Error('INVALID_INPUT:regular calibration file required');
  const fd = openSync(path, 'r');
  try {
    const stat = fstatSync(fd, { bigint: true });
    if (!stat.isFile() || stat.size > 1048576n) throw new Error('INVALID_INPUT:calibration file exceeds 1 MiB');
    const buffer = Buffer.alloc(1048577);
    let count = 0;
    while (count < buffer.length) { const read = readSync(fd, buffer, count, buffer.length - count, null); if (read === 0) break; count += read; }
    if (BigInt(count) !== stat.size || count > 1048576 || fstatSync(fd, { bigint: true }).size !== stat.size) throw new Error('SCOPE_MISMATCH:input changed during selection');
    return { bytes: Buffer.from(buffer.subarray(0, count)), input_identity: { dev: stat.dev.toString(), ino: stat.ino.toString() } };
  } finally { closeSync(fd); }
}
export function readCalibrationInput(path: string, expectedIdentity?: CalibrationInputIdentity): Buffer {
  const opened = readOpenedInput(path);
  if (expectedIdentity !== undefined) {
    const identity = validateCalibrationInputIdentity(expectedIdentity);
    if (identity.dev !== opened.input_identity.dev || identity.ino !== opened.input_identity.ino) throw new Error('SCOPE_MISMATCH:calibration snapshot file was replaced');
  }
  return opened.bytes;
}
/** Selection authorizes local preparation only; never creates a business result. */
export function prepareCalibrationInput(sourcePath: string, snapshotPath: string, metadata: CalibrationMetadata = DEFAULT_CALIBRATION_METADATA): CalibrationInput {
  const source = resolve(sourcePath), snapshot = resolve(snapshotPath);
  assertLocalPath(source); assertLocalPath(snapshot);
  if (source === snapshot || existsSync(snapshot)) throw new Error('SCOPE_MISMATCH:input snapshot must be a new separate file');
  const bytes = readCalibrationInput(source);
  const parsed = parseCalibrationCsv(bytes);
  const acceptedMetadata = validateCalibrationMetadata(metadata);
  mkdirSync(dirname(snapshot), { recursive: true });
  writeFileSync(snapshot, bytes, { flag: 'wx' });
  const opened = readOpenedInput(snapshot);
  if (sha256Text(opened.bytes) !== sha256Text(bytes)) throw new Error('SCOPE_MISMATCH:snapshot readback');
  return { input_path: snapshot, input_digest: sha256Text(bytes), input_bytes: bytes.length, input_identity: opened.input_identity, metadata: { ...acceptedMetadata }, summary: parsed.summary };
}
export function validateBoundCalibrationInput(inputPath: string, inputDigest: string, inputIdentity: CalibrationInputIdentity): ReturnType<typeof parseCalibrationCsv> {
  const bytes = readCalibrationInput(inputPath, inputIdentity);
  if (sha256Text(bytes) !== inputDigest) throw new Error('SCOPE_MISMATCH:calibration snapshot changed');
  return parseCalibrationCsv(bytes);
}
export const CALIBRATION_PARAMETERS = {
  intercept: true, preserve_rows: true, delete_points: false, max_input_bytes: 1048576,
  min_rows: 3, max_rows: 10000, max_abs_value: 1e9, max_numeric_text_bytes: 64,
  normalized_atol: 1e-12, normalized_rtol: 1e-10, orthogonality_tolerance: 1e-10,
  x_span_factor: 64, normalized_prediction: 'sy*(alpha+beta*((x-mx)/sx))',
} as const;
export function calibrationOperation(inputDigest: string, metadata: CalibrationMetadata = DEFAULT_CALIBRATION_METADATA): OperationV2 {
  if (!/^sha256:[a-f0-9]{64}$/u.test(inputDigest)) throw new Error('INVALID_INPUT:input digest');
  const parameters: JsonObject = { ...CALIBRATION_PARAMETERS, metadata_digest: calibrationMetadataDigest(metadata) };
  const profileDigest = hashCanonical({ profile_id: CALIBRATION_PROFILE, version: 'v0.3', parameters, verifier: CALIBRATION_VERIFIER, artifacts: CALIBRATION_ARTIFACTS.map(pair => [...pair]) });
  const scope = { kind: 'calibration.fit', resource: CALIBRATION_RESOURCE, input_digest: inputDigest, method: CALIBRATION_METHOD, params_digest: hashCanonical({ profile_digest: profileDigest, parameters, input_digest: inputDigest }) };
  const body = { profile_id: CALIBRATION_PROFILE, profile_version: 'v0.3', profile_digest: profileDigest, scope, parameters, verifier_ref: CALIBRATION_VERIFIER, artifact_kinds: CALIBRATION_ARTIFACTS.map(pair => pair[1]) };
  return { operation_ref: `operation:${hashCanonical(body as unknown as JsonValue)}`, ...body };
}
export function parseCalibrationWorkerRequest(text: string): CalibrationWorkerRequest {
  const object = exactObject(parseStrictJson(text), ['schema_version', 'effect_id', 'attempt', 'profile_id', 'input_path', 'input_digest', 'input_identity', 'method', 'resource', 'output_dir', 'metadata', 'synthetic_checkpoint']);
  if (object.schema_version !== 'calibration-worker-request/v0.3' || typeof object.effect_id !== 'string' || !/^[a-zA-Z0-9:_-]{1,160}$/u.test(object.effect_id) || !Number.isSafeInteger(object.attempt) || (object.attempt as number) < 1 || object.profile_id !== CALIBRATION_PROFILE || object.method !== CALIBRATION_METHOD || object.resource !== CALIBRATION_RESOURCE || typeof object.synthetic_checkpoint !== 'boolean' || typeof object.input_digest !== 'string' || !/^sha256:[a-f0-9]{64}$/u.test(object.input_digest) || typeof object.input_path !== 'string' || typeof object.output_dir !== 'string') throw new Error('INVALID_INPUT:calibration worker binding');
  assertLocalPath(object.input_path); assertLocalPath(object.output_dir);
  const path = relative(object.output_dir, object.input_path);
  if (path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`))) throw new Error('SCOPE_MISMATCH:calibration input overlaps output');
  validateCalibrationMetadata(object.metadata);
  validateCalibrationInputIdentity(object.input_identity);
  return object as unknown as CalibrationWorkerRequest;
}
export function calibrationWorkerEntryPath(): string { return fileURLToPath(new URL('./worker.js', import.meta.url)); }
export { parseCalibrationCsv } from './input.js';
