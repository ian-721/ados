import { CALIBRATION_METHOD, calibrationMetadataDigest, calibrationWarnings, type CalibrationAnalysis, type CalibrationInputSummary, type CalibrationPoint, type CalibrationResidual, type CalibrationWorkerRequest } from './index.js';

/** Neumaier compensation; the verifier deliberately uses a separate QR solver. */
function sum(values: readonly number[]): number {
  let total = 0, correction = 0;
  for (const value of values) {
    const next = total + value;
    correction += Math.abs(total) >= Math.abs(value) ? (total - next) + value : (value - next) + total;
    total = next;
  }
  return total + correction;
}
function supported(value: number, label: string, nonzero = false): number {
  if (!Number.isFinite(value) || (nonzero && value === 0)) throw new Error(`UNSUPPORTED_NUMERIC_RANGE:${label}`);
  return value;
}
function squared(value: number): number { return supported(value * value, 'squared residual underflow', value !== 0); }
/** Centered/scaled two-pass OLS. No dataset names or reference coefficients occur here. */
export function fitCalibration(request: CalibrationWorkerRequest, points: readonly CalibrationPoint[], summary: CalibrationInputSummary): { analysis: CalibrationAnalysis; residuals: readonly CalibrationResidual[] } {
  const n = points.length, mx = sum(points.map(point => point.x)) / n;
  const sx = Math.max(...points.map(point => Math.abs(point.x - mx)));
  const maxAbsY = Math.max(...points.map(point => Math.abs(point.y))), sy = maxAbsY === 0 ? 1 : maxAbsY;
  supported(sx, 'x scale', true); supported(sy, 'y scale', true);
  const u = points.map(point => supported((point.x - mx) / sx, 'scaled x'));
  const v = points.map(point => supported(point.y / sy, 'scaled y underflow', point.y !== 0));
  const mu = sum(u) / n, mv = sum(v) / n;
  const variance = sum(u.map(value => (value - mu) ** 2));
  supported(variance, 'x variance', true);
  const beta = supported(sum(u.map((value, i) => (value - mu) * (v[i]! - mv))) / variance, 'normalized slope');
  const alpha = supported(mv - beta * mu, 'normalized intercept');
  const scaledResiduals = v.map((value, i) => supported(value - (alpha + beta * u[i]!), 'normalized residual'));
  const scaledSSE = supported(sum(scaledResiduals.map(squared)), 'normalized SSE');
  // Center small response differences, not a rounded mean near a large common offset.
  // This preserves the observed variation even when it is only one normalized ulp.
  const responseDifferences = v.map(value => value - v[0]!);
  const meanDifference = sum(responseDifferences) / n;
  const scaledSST = supported(sum(responseDifferences.map(value => squared(value - meanDifference))), 'normalized SST');
  const rootSSE = supported(Math.sqrt(scaledSSE) * sy, 'residual scale underflow', scaledSSE !== 0);
  const SSE = supported(rootSSE * rootSSE, 'SSE cannot be faithfully represented', scaledSSE !== 0);
  const residualStandardDeviation = supported(rootSSE / Math.sqrt(n - 2), 'residual standard deviation underflow', scaledSSE !== 0);
  const slope = supported(sy * beta / sx, 'slope underflow', beta !== 0);
  const intercept = supported(sy * alpha - slope * mx, 'intercept');
  const constantY = points.every(point => point.y === points[0]!.y);
  if (!constantY && scaledSST === 0) throw new Error('UNSUPPORTED_NUMERIC_RANGE:nonconstant y variation lost');
  const R2 = constantY ? null : supported(1 - scaledSSE / scaledSST, 'R2');
  const residuals = points.map((point, i): CalibrationResidual => ({ ...point,
    predicted: supported(sy * (alpha + beta * u[i]!), 'prediction underflow', alpha + beta * u[i]! !== 0),
    residual: supported(sy * scaledResiduals[i]!, 'residual underflow', scaledResiduals[i] !== 0),
  }));
  return { analysis: { schema_version: 'calibration-analysis/v0.3', effect_id: request.effect_id, attempt: request.attempt,
    input_digest: request.input_digest, metadata_digest: calibrationMetadataDigest(request.metadata), method: CALIBRATION_METHOD,
    n, intercept, slope, SSE, residual_standard_deviation: residualStandardDeviation, R2,
    R2_status: constantY ? 'not_defined_constant_y' : 'defined', normalized: { mx, sx, sy, alpha, beta, SSE: scaledSSE, SST: scaledSST },
    metadata: request.metadata, summary, warnings: calibrationWarnings(summary, constantY) }, residuals };
}
