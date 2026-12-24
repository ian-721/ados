import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { hashCanonical, sha256Text } from '../canonical/index.js';
import { parseStrictJson } from '../authority/wire.js';
import { artifactIdentity, exactObject, withinOutput, type GovernanceArtifact } from '../profiles/governance-profiles.js';
import { CALIBRATION_ARTIFACTS, CALIBRATION_METHOD, CALIBRATION_VERIFIER, calibrationMetadataDigest, calibrationWarnings, parseCalibrationWorkerRequest, readCalibrationInput, type CalibrationAnalysis, type CalibrationInputSummary, type CalibrationPoint, type CalibrationResidual, type CalibrationWorkerRequest } from '../profiles/calibration/index.js';
import { renderCalibrationHtml, renderCalibrationResiduals, renderCalibrationSvg } from '../profiles/calibration/renderer.js';
import type { GovernanceVerification } from './governance-profiles.js';
import type { JsonValue } from '../types.js';

function check(value: unknown, reason: string): asserts value { if (!value) throw new Error(`VERIFICATION_FAILED:calibration ${reason}`); }
function finite(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value); }
function near(a: number, b: number): boolean { return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-12 + 1e-10 * Math.max(Math.abs(a), Math.abs(b)); }
/** Independent pairwise accumulation, not the worker's compensation implementation. */
function pairwise(values: readonly number[], start = 0, end = values.length): number {
  if (end - start < 16) { let value = 0; for (let i = start; i < end; i++) value += values[i]!; return value; }
  const middle = start + Math.floor((end - start) / 2);
  return pairwise(values, start, middle) + pairwise(values, middle, end);
}
function roundoff(operations: number): number { return operations * Number.EPSILON / (1 - operations * Number.EPSILON); }
/** Scaling prevents the norm calculation itself from losing small squared terms. */
function norm(values: readonly number[]): number {
  const scale = Math.max(...values.map(Math.abs));
  return scale === 0 ? 0 : scale * Math.sqrt(pairwise(values.map(value => (value / scale) ** 2)));
}
/** Two reductions have at most 15 leaf additions and log2(n) tree additions each. */
function statisticsRoundoff(n: number): number { return roundoff(32 + 2 * Math.ceil(Math.log2(n))); }
function sameStatistic(actual: number, expected: number, n: number): boolean {
  // One subnormal ulp covers final rounding, but never permits a nonzero norm to become zero.
  return finite(actual) && finite(expected) && actual >= 0 && expected >= 0 && (actual === 0) === (expected === 0)
    && Math.abs(actual - expected) <= statisticsRoundoff(n) * Math.max(actual, expected) + Number.MIN_VALUE;
}
function ratioError(numerator: number, numeratorError: number, denominator: number, denominatorError: number): number {
  const lower = denominator - denominatorError;
  check(lower > 0, 'independent R2 denominator');
  return numeratorError / lower + (numerator / denominator) * (denominatorError / lower)
    + roundoff(4) * (1 + Math.abs(numerator / denominator));
}
/** Independent CSV parse: no worker parser or fit routine is used by this oracle. */
function oracleInput(bytes: Uint8Array): { rows: readonly CalibrationPoint[]; summary: CalibrationInputSummary } {
  check(bytes.length <= 1048576, 'input byte limit');
  let text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  if (text.charCodeAt(0) === 0xfeff) text = text.substring(1);
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  check(!text.replaceAll('\r\n', '').includes('\r') && lines[0] === 'x,y' && lines.length >= 4 && lines.length <= 10001, 'input CSV shape');
  const rows: CalibrationPoint[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i]!.split(',');
    check(values.length === 2, 'input two columns');
    const parsed: number[] = [];
    for (const value of values) {
      check(value.length <= 64 && /^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/u.test(value), 'input decimal grammar');
      const number = Number(value);
      check(Number.isFinite(number) && Math.abs(number) <= 1e9, 'input finite range');
      check(number !== 0 || !/[1-9]/u.test(value.split(/[eE]/u)[0]!), 'input underflow');
      parsed.push(number);
    }
    rows.push({ row: i + 1, x: parsed[0]!, y: parsed[1]! });
  }
  const xs = rows.map(row => row.x), ys = rows.map(row => row.y);
  const xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys);
  check(xmax - xmin > 64 * Number.EPSILON * Math.max(1, Math.abs(xmin), Math.abs(xmax)), 'supported x span');
  return { rows, summary: { n: rows.length, x_min: xmin, x_max: xmax, y_min: ymin, y_max: ymax,
    duplicate_x_count: rows.length - new Set(xs).size,
    duplicate_observation_count: rows.length - new Set(rows.map(row => `${row.x},${row.y}`)).size, format_check: 'PASS' } };
}
/** Thin two-column QR with reorthogonalization of the second column. */
function qrOracle(rows: readonly CalibrationPoint[]) {
  const n = rows.length, mx = pairwise(rows.map(row => row.x)) / n;
  const sx = Math.max(...rows.map(row => Math.abs(row.x - mx)));
  const sy = Math.max(...rows.map(row => Math.abs(row.y))) || 1;
  const u = rows.map(row => (row.x - mx) / sx), v = rows.map(row => row.y / sy);
  check(v.every((value, i) => Number.isFinite(value) && (rows[i]!.y === 0 || value !== 0)), 'scaled y faithful');
  // Center the response before projecting it. Subtracting an input anchor first avoids
  // cancellation of a large common y offset in both the QR solve and the SST oracle.
  const differences = v.map(value => value - v[0]!), meanDifference = pairwise(differences) / n;
  const centered = differences.map(value => value - meanDifference);
  const r00 = Math.sqrt(n), q0 = 1 / r00;
  let r01 = pairwise(u.map(value => q0 * value));
  let second = u.map(value => value - q0 * r01);
  const correction = pairwise(second.map(value => q0 * value));
  r01 += correction;
  second = second.map(value => value - q0 * correction);
  const r11 = Math.sqrt(pairwise(second.map(value => value * value)));
  check(Number.isFinite(r11) && r11 > 0, 'QR rank');
  const q1 = second.map(value => value / r11);
  const z0 = pairwise(centered.map(value => q0 * value)), z1 = pairwise(centered.map((value, i) => q1[i]! * value));
  const beta = z1 / r11, centeredAlpha = (z0 - r01 * beta) / r00;
  const alpha = v[0]! + (meanDifference + centeredAlpha);
  const residuals = centered.map((value, i) => value - (centeredAlpha + beta * u[i]!));
  const residualNorm = norm(residuals), variationNorm = norm(centered);
  return { mx, sx, sy, alpha, beta, u, v, residualNorm, variationNorm, SSE: residualNorm ** 2, SST: variationNorm ** 2 };
}
function parseAnalysis(text: string, request: CalibrationWorkerRequest): CalibrationAnalysis {
  const raw = exactObject(parseStrictJson(text), ['schema_version', 'effect_id', 'attempt', 'input_digest', 'metadata_digest', 'method', 'n', 'intercept', 'slope', 'SSE', 'residual_standard_deviation', 'R2', 'R2_status', 'normalized', 'metadata', 'summary', 'warnings']);
  check(raw.schema_version === 'calibration-analysis/v0.3' && raw.effect_id === request.effect_id && raw.attempt === request.attempt && raw.input_digest === request.input_digest && raw.metadata_digest === calibrationMetadataDigest(request.metadata) && raw.method === CALIBRATION_METHOD, 'analysis identity');
  check(['n', 'intercept', 'slope', 'SSE', 'residual_standard_deviation'].every(key => finite(raw[key])) && (raw.R2 === null || finite(raw.R2)), 'finite analysis');
  const normalized = exactObject(raw.normalized, ['mx', 'sx', 'sy', 'alpha', 'beta', 'SSE', 'SST']);
  check(Object.values(normalized).every(finite), 'finite normalized result');
  exactObject(raw.summary, ['n', 'x_min', 'x_max', 'y_min', 'y_max', 'duplicate_x_count', 'duplicate_observation_count', 'format_check']);
  check(hashCanonical(raw.metadata as JsonValue) === calibrationMetadataDigest(request.metadata), 'metadata identity');
  check(Array.isArray(raw.warnings) && raw.warnings.every(value => typeof value === 'string') && raw.warnings.length >= 4, 'scientific limits');
  return raw as unknown as CalibrationAnalysis;
}
function verifyScience(request: CalibrationWorkerRequest): Record<string, string | number | boolean> {
  const bytes = readCalibrationInput(request.input_path, request.input_identity);
  check(sha256Text(bytes) === request.input_digest, 'input snapshot identity');
  const { rows, summary } = oracleInput(bytes), oracle = qrOracle(rows);
  const analysis = parseAnalysis(readFileSync(withinOutput(request.output_dir, 'analysis.json'), 'utf8'), request);
  const a = analysis.normalized;
  check(analysis.n === rows.length && hashCanonical(analysis.summary as unknown as JsonValue) === hashCanonical(summary as unknown as JsonValue), 'row count and data summary');
  const n = rows.length, depth = Math.ceil(Math.log2(n));
  // The independent pairwise mean and compensated worker mean may round differently.
  // Bound that difference in x units; scaling it by a narrow span would amplify one ulp.
  const meanError = roundoff(20 + depth) * (pairwise(rows.map(row => Math.abs(row.x))) / n) + Number.MIN_VALUE;
  check(a.sx > 0 && a.sy === oracle.sy && Math.abs(a.mx - oracle.mx) <= meanError
    && a.sx === Math.max(...rows.map(row => Math.abs(row.x - a.mx))), 'independently derived normalization');
  const alphaInOracle = (a.sy / oracle.sy) * (a.alpha + a.beta * (oracle.mx - a.mx) / a.sx);
  const betaInOracle = (a.sy / oracle.sy) * a.beta * oracle.sx / a.sx;
  check(near(alphaInOracle, oracle.alpha) && near(betaInOracle, oracle.beta), 'independent QR coefficients');
  const constantY = rows.every(row => row.y === rows[0]!.y);
  check(JSON.stringify(analysis.warnings) === JSON.stringify(calibrationWarnings(summary, constantY)), 'fixed scientific warnings and data issues');
  // Both statistics center the small input differences, so their error is relative
  // to actual variation; a common y offset must not create an absolute error floor.
  const sstError = statisticsRoundoff(n) * oracle.SST;
  check(sameStatistic(a.SST, oracle.SST, n), 'independent centered SST');
  check(constantY ? analysis.R2 === null && analysis.R2_status === 'not_defined_constant_y' : oracle.SST > 0 && analysis.R2 !== null && analysis.R2_status === 'defined' && analysis.R2 === 1 - a.SSE / a.SST, 'R2 semantics');
  const rawSlope = a.sy * a.beta / a.sx, rawIntercept = a.sy * a.alpha - rawSlope * a.mx;
  check(Number.isFinite(rawSlope) && (a.beta === 0 || rawSlope !== 0) && analysis.slope === rawSlope && analysis.intercept === rawIntercept, 'raw coefficient conversion');
  const rootSSE = Math.sqrt(a.SSE) * a.sy, expectedSSE = rootSSE * rootSSE, expectedDeviation = rootSSE / Math.sqrt(rows.length - 2);
  check(Number.isFinite(expectedSSE) && (a.SSE === 0 || expectedSSE > 0) && Number.isFinite(expectedDeviation) && (a.SSE === 0 || expectedDeviation > 0) && analysis.SSE === expectedSSE && analysis.residual_standard_deviation === expectedDeviation, 'faithful original-scale statistics');
  const residualText = readFileSync(withinOutput(request.output_dir, 'residuals.csv'), 'utf8');
  const lines = residualText.split('\n');
  check(lines.shift() === 'row,x,y,predicted,residual' && lines.pop() === '' && lines.length === rows.length, 'residual CSV shape');
  const actual: CalibrationResidual[] = lines.map((line, i) => {
    const values = line.split(','); check(values.length === 5 && values.every(value => value.length > 0 && Number.isFinite(Number(value))), 'finite residual CSV');
    const [row, x, y, predicted, residual] = values.map(Number), source = rows[i]!;
    check(row === source.row && x === source.x && y === source.y, 'residual row identity');
    const u = (source.x - a.mx) / a.sx, prediction = a.sy * (a.alpha + a.beta * u), normalizedResidual = source.y / a.sy - (a.alpha + a.beta * u);
    check(Number.isFinite(prediction) && (a.alpha + a.beta * u === 0 || prediction !== 0) && predicted === prediction && residual === a.sy * normalizedResidual && (normalizedResidual === 0 || residual !== 0), 'residual and normalized prediction');
    check(near(predicted! / oracle.sy, oracle.alpha + oracle.beta * oracle.u[i]!) && near(residual! / oracle.sy, oracle.v[i]! - (oracle.alpha + oracle.beta * oracle.u[i]!)), 'independent per-row QR prediction and residual');
    return { row: row!, x: x!, y: y!, predicted: predicted!, residual: residual! };
  });
  const normalizedResiduals = actual.map(row => row.residual / oracle.sy);
  check(Math.abs(pairwise(normalizedResiduals) / rows.length) <= 1e-10 && Math.abs(pairwise(normalizedResiduals.map((value, i) => value * oracle.u[i]!)) / rows.length) <= 1e-10, 'mean residual orthogonality');
  const actualNorm = norm(normalizedResiduals), actualSSE = actualNorm ** 2;
  const rawNorm = norm(actual.map(row => row.residual)), rawSSE = rawNorm ** 2, rawDeviation = rawNorm / Math.sqrt(n - 2);
  check((actualNorm === 0 || actualSSE > 0) && sameStatistic(a.SSE, actualSSE, n), 'residual SSE relation');
  check((rawNorm === 0 || rawSSE > 0 && rawDeviation > 0) && sameStatistic(analysis.SSE, rawSSE, n)
    && sameStatistic(analysis.residual_standard_deviation, rawDeviation, n), 'independent original-scale residual statistics');
  // Four reduction paths (up to 15 leaf + log2(n) additions) and projections are
  // bounded at the centered-response scale. Recovering/evaluating the worker's
  // full prediction additionally rounds the mean, intercept and row arithmetic.
  // These algorithm budgets never weaken the arithmetic consistency checks.
  const qrNormError = roundoff(64 + 4 * depth) * oracle.variationNorm + roundoff(8) * norm(oracle.v);
  check(Math.abs(actualNorm - oracle.residualNorm) <= qrNormError, 'independent QR residual norm');
  if (!constantY) {
    const qrSSEError = 2 * oracle.residualNorm * qrNormError + qrNormError ** 2 + statisticsRoundoff(n) * oracle.SSE;
    check(Math.abs(analysis.R2! - (1 - oracle.SSE / oracle.SST)) <= ratioError(oracle.SSE, qrSSEError, oracle.SST, sstError), 'independent QR R2');
    // Also use the read-back residuals and independent input SST. This much tighter
    // check prevents the QR comparison budget from excusing inconsistent statistics.
    check(Math.abs(analysis.R2! - (1 - actualSSE / oracle.SST)) <= ratioError(actualSSE, statisticsRoundoff(n) * actualSSE + Number.MIN_VALUE, oracle.SST, sstError), 'independent residual and input R2');
  }
  check(residualText === renderCalibrationResiduals(actual), 'canonical residual artifact');
  check(readFileSync(withinOutput(request.output_dir, 'fit.svg'), 'utf8') === renderCalibrationSvg(analysis, actual, 'fit'), 'actual fit SVG point and line coordinates');
  check(readFileSync(withinOutput(request.output_dir, 'residuals.svg'), 'utf8') === renderCalibrationSvg(analysis, actual, 'residuals'), 'actual residual SVG coordinates');
  check(readFileSync(withinOutput(request.output_dir, 'report.html'), 'utf8') === renderCalibrationHtml(analysis), 'fixed scientific HTML renderer');
  return { n: analysis.n, intercept: analysis.intercept, slope: analysis.slope, SSE: analysis.SSE,
    residual_standard_deviation: analysis.residual_standard_deviation, R2: analysis.R2 ?? 'r2_not_defined',
    independent_oracle: CALIBRATION_VERIFIER, input_digest: request.input_digest, input_origin: 'selected-local-csv',
    normalized_atol: 1e-12, normalized_rtol: 1e-10, orthogonality_tolerance: 1e-10 };
}
/** Receipt is a clue, never proof; reread all inputs and outputs before PASS/acceptance. */
export function verifyCalibration(input: CalibrationWorkerRequest, mode: 'check' | 'first' = 'first'): GovernanceVerification {
  const artifacts: GovernanceArtifact[] = [];
  try {
    const request = parseCalibrationWorkerRequest(JSON.stringify(input));
    const receiptPath = withinOutput(request.output_dir, 'receipt.json');
    if (!existsSync(receiptPath)) return { status: 'UNKNOWN', reason: 'EFFECT_UNKNOWN:calibration receipt missing; do not redispatch', artifacts: [], summary: {} };
    const receipt = exactObject(parseStrictJson(readFileSync(receiptPath, 'utf8')), ['schema_version', 'effect_id', 'attempt', 'profile_id', 'input_digest', 'input_identity', 'metadata_digest', 'method', 'resource', 'output_identity', 'artifacts']);
    check(receipt.schema_version === 'calibration-worker-receipt/v0.3' && receipt.effect_id === request.effect_id && receipt.attempt === request.attempt && receipt.profile_id === request.profile_id && receipt.input_digest === request.input_digest && receipt.metadata_digest === calibrationMetadataDigest(request.metadata) && receipt.method === request.method && receipt.resource === request.resource, 'receipt binding');
    check(hashCanonical(receipt.input_identity as JsonValue) === hashCanonical(request.input_identity as unknown as JsonValue), 'receipt input file identity');
    check(Array.isArray(receipt.artifacts) && receipt.artifacts.length === CALIBRATION_ARTIFACTS.length, 'manifest count');
    receipt.artifacts.forEach((value: unknown, i: number) => {
      const raw = exactObject(value, ['path', 'digest', 'kind']), expected = CALIBRATION_ARTIFACTS[i]!;
      check(raw.path === expected[0] && raw.kind === expected[1] && typeof raw.digest === 'string', 'manifest path and kind');
      const digest = sha256Text(readFileSync(withinOutput(request.output_dir, expected[0])));
      check(digest === raw.digest, 'artifact bytes');
      artifacts.push({ path: expected[0], kind: expected[1], digest });
    });
    check(receipt.output_identity === artifactIdentity(artifacts), 'receipt output identity');
    const allowed = [...CALIBRATION_ARTIFACTS.map(pair => pair[0]), 'receipt.json', 'verification.json'];
    check(readdirSync(request.output_dir).every(name => allowed.includes(name)), 'unexpected output');
    const summary = verifyScience(request);
    artifacts.push({ path: 'receipt.json', kind: 'worker-completion-receipt', digest: sha256Text(readFileSync(receiptPath)) });
    const record = { schema_version: 'calibration-verification/v0.3', verifier_ref: CALIBRATION_VERIFIER,
      effect_id: request.effect_id, attempt: request.attempt, input_digest: request.input_digest, input_identity: request.input_identity,
      metadata_digest: calibrationMetadataDigest(request.metadata), output_identity: receipt.output_identity,
      checked_artifacts: artifacts, status: 'PASS', summary, model_explanation_verified: false };
    const content = JSON.stringify(record, null, 2) + '\n', path = withinOutput(request.output_dir, 'verification.json');
    if (existsSync(path)) check(readFileSync(path, 'utf8') === content, 'stored independent check identity');
    else if (mode === 'check') throw new Error('VERIFICATION_FAILED:stored independent check missing');
    else { const temporary = `${path}.tmp-verifier`; writeFileSync(temporary, content, { flag: 'wx' }); renameSync(temporary, path); }
    artifacts.push({ path: 'verification.json', kind: 'calibration-independent-check', digest: sha256Text(content) });
    return { status: 'PASS', reason: 'independent scaled QR, row residuals, artifact and input verification passed', artifacts, summary };
  } catch (error) { return { status: 'FAIL', reason: error instanceof Error ? error.message : 'VERIFICATION_FAILED:calibration', artifacts: [], summary: {} }; }
}
