import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { sha256Text } from '../src/canonical/index.js';
import { artifactIdentity, type GovernanceArtifact } from '../src/profiles/governance-profiles.js';
import { localProcessEnvironment } from '../src/profiles/governance-software.js';
import { CALIBRATION_PROFILE, CALIBRATION_METHOD, CALIBRATION_RESOURCE, DEFAULT_CALIBRATION_METADATA, calibrationOperation, calibrationWorkerEntryPath, parseCalibrationCsv, parseCalibrationWorkerRequest, prepareCalibrationInput, validateBoundCalibrationInput, type CalibrationAnalysis, type CalibrationReceipt, type CalibrationWorkerRequest } from '../src/profiles/calibration/index.js';
import { renderCalibrationHtml } from '../src/profiles/calibration/renderer.js';
import { verifyCalibration } from '../src/verifiers/calibration.js';

function fixture() {
  const parent = resolve('.ados-local/test'); mkdirSync(parent, { recursive: true });
  const root = mkdtempSync(join(parent, 'calibration-'));
  return { root, cleanup() { assert.ok(root.startsWith(parent + sep) && root !== parent); rmSync(root, { recursive: true, force: true }); } };
}
function makeRequest(root: string, csv: string | Buffer = readFileSync('fixtures/calibration/norris-calibration.csv')): CalibrationWorkerRequest {
  const original = join(root, 'source.csv'); writeFileSync(original, csv);
  const prepared = prepareCalibrationInput(original, join(root, 'input', 'snapshot.csv'));
  return { schema_version: 'calibration-worker-request/v0.3', effect_id: 'effect-calibration', attempt: 1,
    profile_id: CALIBRATION_PROFILE, input_path: prepared.input_path, input_digest: prepared.input_digest, input_identity: prepared.input_identity,
    method: CALIBRATION_METHOD, resource: CALIBRATION_RESOURCE, output_dir: join(root, 'effect'),
    metadata: prepared.metadata, synthetic_checkpoint: false };
}
function execute(request: CalibrationWorkerRequest) {
  assert.equal(process.version, 'v22.23.1');
  return spawnSync(process.execPath, [calibrationWorkerEntryPath(), JSON.stringify(request)], { cwd: process.cwd(), env: localProcessEnvironment(), shell: false, windowsHide: true, encoding: 'utf8', timeout: 10000, maxBuffer: 1048576 });
}
function analysis(request: CalibrationWorkerRequest): CalibrationAnalysis { return JSON.parse(readFileSync(join(request.output_dir, 'analysis.json'), 'utf8')) as CalibrationAnalysis; }
function rehash(request: CalibrationWorkerRequest, filename: string): void {
  const path = join(request.output_dir, 'receipt.json');
  const receipt = JSON.parse(readFileSync(path, 'utf8')) as CalibrationReceipt;
  const artifacts: GovernanceArtifact[] = receipt.artifacts.map(artifact => artifact.path === filename ? { ...artifact, digest: sha256Text(readFileSync(join(request.output_dir, filename))) } : artifact);
  writeFileSync(path, JSON.stringify({ ...receipt, artifacts, output_identity: artifactIdentity(artifacts) }) + '\n');
}

test('P2-03/P2-04: Norris exact source identity, prepared immutable snapshot and bound operation parameters', () => {
  const temp = fixture();
  try {
    const bytes = readFileSync('fixtures/calibration/norris-calibration.csv');
    assert.equal(bytes.length, 405); assert.equal(sha256Text(bytes), 'sha256:74ad6373719fea7bc97ddcafc9c1276705afed853a6e7bd1e61904997aa0fc3b');
    const parsed = parseCalibrationCsv(bytes); assert.equal(parsed.points.length, 36);
    assert.deepEqual(parsed.points[0], { row: 2, x: 0.2, y: 0.1 }); assert.deepEqual(parsed.points[35], { row: 37, x: 0.5, y: 0.2 });
    const request = makeRequest(temp.root), before = readFileSync(join(temp.root, 'source.csv'));
    assert.equal(existsSync(request.output_dir), false, 'preparation creates no scientific effect');
    writeFileSync(join(temp.root, 'source.csv'), 'x,y\n0,1\n1,3\n2,5\n');
    assert.equal(validateBoundCalibrationInput(request.input_path, request.input_digest, request.input_identity).summary.n, 36);
    assert.deepEqual(readFileSync(request.input_path), before);
    const operation = calibrationOperation(request.input_digest, request.metadata);
    assert.notEqual(calibrationOperation(sha256Text('different'), request.metadata).operation_ref, operation.operation_ref);
    assert.notEqual(calibrationOperation(request.input_digest, { ...request.metadata, x_unit: 'changed unit' }).scope.params_digest, operation.scope.params_digest);
    writeFileSync(request.input_path, 'x,y\n0,1\n1,3\n2,5\n');
    assert.throws(() => validateBoundCalibrationInput(request.input_path, request.input_digest, request.input_identity), /snapshot changed/u);
    assert.equal(execute(request).status, 1); assert.equal(existsSync(request.output_dir), false);
  } finally { temp.cleanup(); }
});

test('P2-05: strict CSV boundaries, duplicate observations retained, BOM/CRLF accepted', () => {
  const good = 'x,y\n0,1\n1,3\n2,5\n';
  assert.equal(parseCalibrationCsv('\ufeff' + good.replaceAll('\n', '\r\n')).summary.n, 3);
  assert.equal(parseCalibrationCsv(good.slice(0, -1)).summary.n, 3);
  const duplicates = parseCalibrationCsv(good + '1,3\n'); assert.equal(duplicates.summary.duplicate_x_count, 1); assert.equal(duplicates.summary.duplicate_observation_count, 1);
  for (const csv of [good.replace('x,y', 'y,x'), good.replace('0,1', '0,'), good.replace('0,1', '0,NaN'), good.replace('0,1', '0,Infinity'), good.replace('0,1', '0,1e10'), good.replace('0,1', '0,1e-999'), good.replace('0,1', '0,"1"'), good.replace('0,1', '0,1,2'), good.replace('0,1', '0, 1'), good.replace('0,1', '0,' + '1'.repeat(65)), good + '\n', 'x,y\n0,0\n1,1\n', 'x,y\n1,1\n1,2\n1,3\n', 'x,y\n1,1\n1.000000000000001,2\n1.000000000000002,3\n', 'x,y\n' + '0,1\n'.repeat(10001), 'x,y\n' + '0'.repeat(1048576)]) assert.throws(() => parseCalibrationCsv(csv), /INVALID_INPUT|UNSUPPORTED_NUMERIC_RANGE/u, csv.slice(0, 100));
  assert.throws(() => parseCalibrationCsv(Buffer.from([0xff, 0xfe, 0x00])), /UTF-8/u);
});

test('P2-04/P2-21: actual Norris worker matches independent NIST reference, QR and all graph/residual artifacts', () => {
  const temp = fixture();
  try {
    const request = makeRequest(temp.root), original = readFileSync(join(temp.root, 'source.csv'));
    const execution = execute(request); assert.equal(execution.status, 0, execution.stderr);
    const verified = verifyCalibration(request); assert.equal(verified.status, 'PASS', verified.reason); assert.equal(verified.artifacts.length, 7);
    const actual = analysis(request);
    for (const [value, expected, tolerance] of [[actual.intercept, -0.262323073774029, 1e-9], [actual.slope, 1.00211681802045, 1e-11], [actual.SSE, 26.6173985294224, 1e-8], [actual.residual_standard_deviation, 0.884796396144373, 1e-10], [actual.R2!, 0.999993745883712, 1e-12]]) assert.ok(Math.abs(value! - expected!) <= tolerance!, `${value} versus ${expected}`);
    assert.equal(actual.n, 36); assert.equal(actual.metadata.x_unit, '来源未说明'); assert.equal(actual.metadata.y_unit, '来源未说明');
    assert.deepEqual(readFileSync(join(temp.root, 'source.csv')), original);
    assert.equal((readFileSync(join(request.output_dir, 'fit.svg'), 'utf8').match(/<circle /gu) ?? []).length, 36);
    assert.equal(readFileSync(join(request.output_dir, 'residuals.csv'), 'utf8').split('\n').length, 38);
    assert.equal(verifyCalibration(request).status, 'PASS', 'repeat verification recognizes identical check');
    assert.equal(execute(request).status, 1, 'known effect must not rerun');
  } finally { temp.cleanup(); }
});

test('P2-04/P2-05/P2-06: same actual worker handles other data, constant and tiny y, large offset and poor fits', () => {
  for (const csv of [
    'x,y\n0,1\n1,3\n2,5\n1,3\n', 'x,y\n0,7\n1,7\n2,7\n', 'x,y\n0,0\n1,0\n2,0\n',
    'x,y\n0,1e-100\n1,2.1e-100\n2,2.9e-100\n3,4.2e-100\n',
    'x,y\n999999999.8,1\n999999999.85,2.2\n999999999.9,2.8\n999999999.95,4.1\n1000000000,4.9\n',
    'x,y\n0,999999999.8\n1,999999999.85\n2,999999999.9\n3,1000000000\n',
    'x,y\n0,1\n1,-1\n2,1\n3,-1\n4,1\n',
    'x,y\n0,1e-300\n1,1e-300\n2,1e-300\n', 'x,y\n0,5e-324\n1,5e-324\n2,5e-324\n',
  ]) {
    const temp = fixture();
    try {
      const request = makeRequest(temp.root, csv), execution = execute(request); assert.equal(execution.status, 0, execution.stderr);
      const verified = verifyCalibration(request); assert.equal(verified.status, 'PASS', verified.reason);
      const actual = analysis(request); assert.notEqual(actual.n, 36); assert.ok(actual.warnings.some(text => text.includes('不证明仪器合格')));
      assert.doesNotMatch(readFileSync(join(request.output_dir, 'fit.svg'), 'utf8'), /(?:NaN|Infinity)/u);
      if (csv.includes('1e-100')) assert.ok(actual.SSE > 0 && actual.SSE < 1e-195);
      if (csv.includes(',7\n') || csv.includes('1e-300') || csv.includes('x,y\n0,0')) { assert.equal(actual.R2, null); assert.equal(actual.R2_status, 'not_defined_constant_y'); }
      if (csv.includes('0,1\n1,-1')) assert.ok(actual.R2! < .01, 'poor fit remains an honest scientific result');
    } finally { temp.cleanup(); }
  }
});

const offsetPoorFit = 'x,y\n0,1000000000\n1,999999999.9\n2,1000000000\n3,999999999.9\n4,1000000000\n';
const nearUlpPoorFit = 'x,y\n0,1000000000\n1,999999999.9999999\n2,1000000000\n3,999999999.9999999\n4,1000000000\n';
test('F1: a large response offset with an honest poor fit keeps nonzero SSE and R2 near zero', () => {
  const temp = fixture();
  try {
    const request = makeRequest(temp.root, offsetPoorFit), execution = execute(request);
    assert.equal(execution.status, 0, execution.stderr);
    const actual = analysis(request), result = verifyCalibration(request);
    assert.equal(result.status, 'PASS', result.reason);
    assert.ok(Math.abs(actual.R2!) < 1e-12);
    assert.ok(Math.abs(actual.SSE - 0.012000001985768987) < 1e-15);
    assert.ok(actual.normalized.SSE > 0 && actual.normalized.SSE < 1e-19);
    assert.ok(actual.residual_standard_deviation > 0);
    const residuals = readFileSync(join(request.output_dir, 'residuals.csv'), 'utf8').trim().split('\n').slice(1).map(line => Number(line.split(',')[4]));
    assert.ok(residuals.every(value => value !== 0));
    assert.ok(Math.abs(residuals.reduce((total, value) => total + value * value, 0) - actual.SSE) < 1e-15);
  } finally { temp.cleanup(); }
});

test('F1: one-ulp response variation remains supported with nonzero residual statistics', () => {
  const temp = fixture();
  try {
    const request = makeRequest(temp.root, nearUlpPoorFit), execution = execute(request);
    assert.equal(execution.status, 0, execution.stderr);
    const actual = analysis(request), result = verifyCalibration(request);
    assert.equal(result.status, 'PASS', result.reason);
    assert.ok(actual.SSE > 0 && actual.normalized.SSE > 0 && actual.normalized.SST > 0 && actual.residual_standard_deviation > 0);
    const values = [1, 999999999.9999999 / 1e9, 1, 999999999.9999999 / 1e9, 1];
    const differences = values.map(value => value - values[0]!);
    const mean = differences.reduce((total, value) => total + value, 0) / values.length;
    const independentlyCenteredSST = differences.reduce((total, value) => total + (value - mean) ** 2, 0);
    const residuals = readFileSync(join(request.output_dir, 'residuals.csv'), 'utf8').trim().split('\n').slice(1).map(line => Number(line.split(',')[4]));
    const independentlyReadSSE = residuals.reduce((total, value) => total + (value / 1e9) ** 2, 0);
    assert.ok(Math.abs(actual.R2! - (1 - independentlyReadSSE / independentlyCenteredSST)) < 1e-12);
    assert.ok(actual.R2! < 0, 'finite-precision predictions honestly have more SSE than the centered response variation');
  } finally { temp.cleanup(); }
});

for (const input of [{ name: '0.1 response variation', csv: offsetPoorFit, inflatedSST: 1e-13 }, { name: 'one-ulp response variation', csv: nearUlpPoorFit, inflatedSST: 1e-29 }]) for (const attack of ['inflated SST', 'zero SSE'] as const) {
  test(`F1: ${attack} with ${input.name} is rejected on first verification even after HTML and receipt are rehashed`, () => {
    const temp = fixture();
    try {
      const request = makeRequest(temp.root, input.csv), execution = execute(request);
      assert.equal(execution.status, 0, execution.stderr);
      const original = analysis(request);
      const preserved = ['residuals.csv', 'fit.svg', 'residuals.svg'].map(name => [name, readFileSync(join(request.output_dir, name))] as const);
      const changed: CalibrationAnalysis = attack === 'inflated SST'
        ? { ...original, normalized: { ...original.normalized, SST: input.inflatedSST }, R2: 1 - original.normalized.SSE / input.inflatedSST }
        : { ...original, normalized: { ...original.normalized, SSE: 0 }, SSE: 0, residual_standard_deviation: 0, R2: 1 };
      assert.equal(existsSync(join(request.output_dir, 'verification.json')), false);
      writeFileSync(join(request.output_dir, 'analysis.json'), JSON.stringify(changed, null, 2) + '\n');
      writeFileSync(join(request.output_dir, 'report.html'), renderCalibrationHtml(changed));
      rehash(request, 'analysis.json'); rehash(request, 'report.html');
      for (const [name, bytes] of preserved) assert.deepEqual(readFileSync(join(request.output_dir, name)), bytes);
      const result = verifyCalibration(request);
      assert.equal(result.status, 'FAIL', result.reason);
      assert.match(result.reason, attack === 'inflated SST' ? /independent centered SST/u : /residual SSE relation/u);
      assert.equal(existsSync(join(request.output_dir, 'verification.json')), false, 'rejection must not write scientific PASS evidence');
    } finally { temp.cleanup(); }
  });
}

test('F3: asymmetric large x offset and every row permutation pass in common QR coordinates', () => {
  const points = ['999999999.99,1', '999999999.93,2', '999999999.9,3'];
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const temp = fixture();
    try {
      const csv = 'x,y\n' + order.map(index => points[index]).join('\n') + '\n';
      const request = makeRequest(temp.root, csv), original = readFileSync(request.input_path), execution = execute(request);
      assert.equal(execution.status, 0, execution.stderr);
      const actual = analysis(request), result = verifyCalibration(request);
      assert.equal(result.status, 'PASS', `${order}: ${result.reason}`);
      // Independent 80-digit Decimal OLS reference for these exact binary64 input values.
      assert.ok(Math.abs(actual.SSE - 0.0714289363552469813283040181715883) < 1e-14, `${order}: ${actual.SSE}`);
      assert.deepEqual(readFileSync(request.input_path), original);
      const residualRows = readFileSync(join(request.output_dir, 'residuals.csv'), 'utf8').trim().split('\n').slice(1).map(line => line.split(',').map(Number));
      for (const [i, values] of residualRows.entries()) {
        assert.equal(values[0], i + 2);
        assert.deepEqual(values.slice(1, 3), points[order[i]!]!.split(',').map(Number));
      }
    } finally { temp.cleanup(); }
  }
});

test('P2-05: scientific statistics underflow is an explicit unsupported range, never zero with PASS', () => {
  const temp = fixture();
  try {
    const request = makeRequest(temp.root, 'x,y\n0,1e-200\n1,2.1e-200\n2,2.9e-200\n3,4.2e-200\n');
    const execution = execute(request); assert.equal(execution.status, 1); assert.match(execution.stderr, /UNSUPPORTED_NUMERIC_RANGE:SSE/u);
    assert.equal(existsSync(join(request.output_dir, 'receipt.json')), false); assert.equal(verifyCalibration(request).status, 'UNKNOWN');
  } finally { temp.cleanup(); }
});

test('P2-05: maximum row count executes and verifies without dropping observations', () => {
  const temp = fixture();
  try {
    const csv = 'x,y\n' + Array.from({ length: 10000 }, (_, i) => `${i},${2 * i + 1 + (i % 3) / 10}`).join('\n') + '\n';
    const request = makeRequest(temp.root, csv), execution = execute(request); assert.equal(execution.status, 0, execution.stderr);
    const result = verifyCalibration(request); assert.equal(result.status, 'PASS', result.reason); assert.equal(result.summary.n, 10000);
    assert.equal(readFileSync(join(request.output_dir, 'residuals.csv'), 'utf8').split('\n').length, 10002);
  } finally { temp.cleanup(); }
});

test('P2-07: independent verification rejects forged coefficients, residuals, plotted data, snapshot and evidence identities even with rehashed receipt', () => {
  for (const kind of ['coefficient', 'residual', 'plot', 'snapshot', 'replacement', 'receipt', 'verification'] as const) {
    const temp = fixture();
    try {
      const request = makeRequest(temp.root); assert.equal(execute(request).status, 0);
      if (kind === 'coefficient') { const changed = analysis(request); writeFileSync(join(request.output_dir, 'analysis.json'), JSON.stringify({ ...changed, normalized: { ...changed.normalized, beta: changed.normalized.beta + 0.01 } })); rehash(request, 'analysis.json'); }
      if (kind === 'residual') { const path = join(request.output_dir, 'residuals.csv'), lines = readFileSync(path, 'utf8').split('\n'); const fields = lines[1]!.split(','); fields[4] = '99'; lines[1] = fields.join(','); writeFileSync(path, lines.join('\n')); rehash(request, 'residuals.csv'); }
      if (kind === 'plot') { const path = join(request.output_dir, 'fit.svg'); writeFileSync(path, readFileSync(path, 'utf8').replace('cx="', 'cx="99')); rehash(request, 'fit.svg'); }
      if (kind === 'snapshot') writeFileSync(request.input_path, readFileSync(request.input_path, 'utf8').replace('0.2,0.1', '0.2,0.2'));
      if (kind === 'replacement') { const bytes = readFileSync(request.input_path); renameSync(request.input_path, request.input_path + '.old'); writeFileSync(request.input_path, bytes); assert.throws(() => validateBoundCalibrationInput(request.input_path, request.input_digest, request.input_identity), /was replaced/u); }
      if (kind === 'receipt') { const path = join(request.output_dir, 'receipt.json'), receipt = JSON.parse(readFileSync(path, 'utf8')); writeFileSync(path, JSON.stringify({ ...receipt, effect_id: 'other-effect' })); }
      if (kind === 'verification') { assert.equal(verifyCalibration(request).status, 'PASS'); const path = join(request.output_dir, 'verification.json'); writeFileSync(path, readFileSync(path, 'utf8').replace('"model_explanation_verified": false', '"model_explanation_verified": true')); }
      assert.equal(verifyCalibration(request).status, 'FAIL', kind);
    } finally { temp.cleanup(); }
  }
});

test('worker request rejects duplicate keys, unknown parameters, output/input overlap and escapes text in reports', () => {
  const temp = fixture();
  try {
    const request = makeRequest(temp.root, 'x,y\n0,1\n1,3\n2,5\n'), serialized = JSON.stringify(request);
    assert.throws(() => parseCalibrationWorkerRequest(serialized.replace('{', '{"attempt":2,')), /DUPLICATE_JSON_KEY/u);
    assert.throws(() => parseCalibrationWorkerRequest(JSON.stringify({ ...request, command: 'arbitrary' })), /INVALID_INPUT/u);
    assert.throws(() => parseCalibrationWorkerRequest(JSON.stringify({ ...request, method: 'other' })), /INVALID_INPUT/u);
    assert.throws(() => parseCalibrationWorkerRequest(JSON.stringify({ ...request, input_path: join(request.output_dir, 'input.csv') })), /overlaps/u);
    const escaped = { ...request, metadata: { ...DEFAULT_CALIBRATION_METADATA, x_label: '<script>bad</script>' } };
    assert.equal(execute(escaped).status, 0); assert.equal(verifyCalibration(escaped).status, 'PASS');
    const html = readFileSync(join(request.output_dir, 'report.html'), 'utf8'); assert.ok(html.includes('&lt;script&gt;bad&lt;/script&gt;')); assert.ok(!html.includes('<script>bad'));
  } finally { temp.cleanup(); }
});
