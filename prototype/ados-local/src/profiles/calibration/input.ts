import type { CalibrationInputSummary, CalibrationPoint } from './index.js';

const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u;
export function parseCalibrationCsv(bytes: Uint8Array | string): { readonly points: readonly CalibrationPoint[]; readonly summary: CalibrationInputSummary } {
  const raw = typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : bytes;
  if (raw.byteLength > 1024 * 1024) throw new Error('INVALID_INPUT:calibration input exceeds 1 MiB');
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw); } catch { throw new Error('INVALID_INPUT:calibration UTF-8 required'); }
  if (text.startsWith('\ufeff')) text = text.slice(1);
  text = text.replaceAll('\r\n', '\n');
  if (text.includes('\r')) throw new Error('INVALID_INPUT:calibration line endings');
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  if (lines.shift() !== 'x,y' || lines.length < 3 || lines.length > 10000) throw new Error('INVALID_INPUT:calibration columns or row count');
  const points = lines.map((line, index): CalibrationPoint => {
    const fields = line.split(',');
    if (fields.length !== 2) throw new Error(`INVALID_INPUT:calibration row ${index + 2}`);
    const values = fields.map(field => {
      if (Buffer.byteLength(field, 'utf8') > 64 || !DECIMAL.test(field)) throw new Error(`INVALID_INPUT:calibration decimal at row ${index + 2}`);
      const value = Number(field);
      if (!Number.isFinite(value) || Math.abs(value) > 1e9) throw new Error(`INVALID_INPUT:calibration finite bounded value at row ${index + 2}`);
      if (value === 0 && /[1-9]/u.test(field.split(/[eE]/u)[0]!)) throw new Error('UNSUPPORTED_NUMERIC_RANGE:input decimal underflow');
      return value;
    });
    return { row: index + 2, x: values[0]!, y: values[1]! };
  });
  const xs = points.map(point => point.x), ys = points.map(point => point.y);
  const xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys);
  if (xmax === xmin) throw new Error('INVALID_INPUT:zero x span');
  if (xmax - xmin <= 64 * Number.EPSILON * Math.max(1, Math.abs(xmin), Math.abs(xmax))) throw new Error('UNSUPPORTED_NUMERIC_RANGE:x span below supported precision');
  return { points, summary: { n: points.length, x_min: xmin, x_max: xmax, y_min: ymin, y_max: ymax,
    duplicate_x_count: points.length - new Set(xs).size,
    duplicate_observation_count: points.length - new Set(points.map(point => `${point.x},${point.y}`)).size, format_check: 'PASS' } };
}
