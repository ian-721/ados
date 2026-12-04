import { escapeHtml } from '../governance-profiles.js';
import type { CalibrationAnalysis, CalibrationResidual } from './index.js';

export function renderCalibrationResiduals(rows: readonly CalibrationResidual[]): string {
  return 'row,x,y,predicted,residual\n' + rows.map(row => [row.row, row.x, row.y, row.predicted, row.residual].join(',')).join('\n') + '\n';
}
function display(value: number): string { return Number(value.toPrecision(6)).toString(); }
/** Fixed SVG renderer: data attributes retain the plotted values for inspection. */
export function renderCalibrationSvg(analysis: CalibrationAnalysis, rows: readonly CalibrationResidual[], kind: 'fit' | 'residuals'): string {
  const width = 860, height = 480, left = 102, right = 28, top = 52, bottom = 86;
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const xmin = analysis.summary.x_min, xmax = analysis.summary.x_max;
  // Plot in normalized y coordinates so even representable subnormal constants
  // have a nonzero plotting span. Data attributes and tick labels stay in units.
  const yScale = analysis.normalized.sy;
  const yValues = (kind === 'fit' ? rows.flatMap(row => [row.y, row.predicted]) : rows.map(row => row.residual)).map(value => value / yScale);
  let ymin = Math.min(...yValues), ymax = Math.max(...yValues);
  if (kind === 'residuals') { const bound = Math.max(Math.abs(ymin), Math.abs(ymax)); ymin = -bound; ymax = bound; }
  const span = ymax - ymin;
  const margin = span > 0 ? span * .08 : (Math.abs(ymin) > 0 ? Math.abs(ymin) * .1 : 1);
  ymin -= margin; ymax += margin;
  const xOffset = Math.max(Math.abs(xmin), Math.abs(xmax)) > 1e5 * (xmax - xmin) ? xmin : 0;
  const normalizedYOffset = span > 0 && Math.max(Math.abs(ymin), Math.abs(ymax)) > 1e5 * span ? Math.min(...yValues) : 0;
  const px = (x: number): number => left + ((x - xmin) / (xmax - xmin)) * plotWidth;
  const pyNormalized = (y: number): number => top + (1 - ((y - ymin) / (ymax - ymin))) * plotHeight;
  const py = (y: number): number => pyNormalized(y / yScale);
  const coordinate = (value: number): string => value.toFixed(6);
  const title = kind === 'fit' ? '观测与带截距线性拟合' : '残差与 x';
  const xLabel = `${analysis.metadata.x_label}（${analysis.metadata.x_unit}）${xOffset === 0 ? '' : `；刻度 x − ${xOffset}`}`;
  const yLabel = `${kind === 'fit' ? analysis.metadata.y_label : '残差'}（${analysis.metadata.y_unit}）${normalizedYOffset === 0 ? '' : `；刻度值减去 ${normalizedYOffset * yScale}`}`;
  const grid = Array.from({ length: 6 }, (_, i) => {
    const x = xmin + (xmax - xmin) * i / 5, y = ymin + (ymax - ymin) * i / 5;
    return `<line x1="${coordinate(px(x))}" y1="${top}" x2="${coordinate(px(x))}" y2="${height - bottom}" stroke="#e2e8f0"/><line x1="${left}" y1="${coordinate(pyNormalized(y))}" x2="${width - right}" y2="${coordinate(pyNormalized(y))}" stroke="#e2e8f0"/><text x="${coordinate(px(x))}" y="${height - bottom + 24}" text-anchor="middle">${display(x - xOffset)}</text><text x="${left - 12}" y="${coordinate(pyNormalized(y) + 5)}" text-anchor="end">${display((y - normalizedYOffset) * yScale)}</text>`;
  }).join('\n');
  const dots = rows.map(row => `<circle data-row="${row.row}" data-x="${row.x}" data-y="${kind === 'fit' ? row.y : row.residual}" cx="${coordinate(px(row.x))}" cy="${coordinate(py(kind === 'fit' ? row.y : row.residual))}" r="3.8" fill="#0369a1" fill-opacity="0.78"><title>CSV 行 ${row.row}: x=${row.x}; y=${row.y}; predicted=${row.predicted}; residual=${row.residual}</title></circle>`).join('\n');
  const predicted = (x: number): number => analysis.normalized.sy * (analysis.normalized.alpha + analysis.normalized.beta * ((x - analysis.normalized.mx) / analysis.normalized.sx));
  const line = kind === 'fit'
    ? `<line data-x1="${xmin}" data-y1="${predicted(xmin)}" data-x2="${xmax}" data-y2="${predicted(xmax)}" x1="${coordinate(px(xmin))}" y1="${coordinate(py(predicted(xmin)))}" x2="${coordinate(px(xmax))}" y2="${coordinate(py(predicted(xmax)))}" stroke="#c2410c" stroke-width="2.5"/>`
    : `<line x1="${left}" y1="${coordinate(py(0))}" x2="${width - right}" y2="${coordinate(py(0))}" stroke="#c2410c" stroke-width="1.5"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc"><title id="title">${title}</title><desc id="desc">${escapeHtml(xLabel)}；${escapeHtml(yLabel)}；${rows.length} 个原始观测，全部保留。</desc><rect width="${width}" height="${height}" fill="#fff"/><g font-family="Segoe UI,Arial,sans-serif" font-size="13" fill="#334155"><text x="${left}" y="28" font-size="19" font-weight="600">${title}</text>${grid}<path d="M ${left} ${top} V ${height - bottom} H ${width - right}" fill="none" stroke="#475569"/>${line}${dots}<text x="${left + plotWidth / 2}" y="${height - 30}" text-anchor="middle">${escapeHtml(xLabel)}</text><text transform="translate(21 ${top + plotHeight / 2}) rotate(-90)" text-anchor="middle">${escapeHtml(yLabel)}</text></g></svg>\n`;
}
export function renderCalibrationHtml(analysis: CalibrationAnalysis): string {
  const metrics = [['观测数 n', analysis.n], ['截距', analysis.intercept], ['斜率', analysis.slope], ['SSE', analysis.SSE], ['残差标准差', analysis.residual_standard_deviation], ['R²', analysis.R2 ?? '未定义（y 为常数）']];
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>真实测量数据校准成果</title><style>body{font:16px/1.65 system-ui,sans-serif;margin:0;background:#f1f5f9;color:#172033}main{max-width:1050px;margin:32px auto;padding:32px;background:white;border-radius:12px}h1{margin-top:0}h2{margin-top:32px}table{border-collapse:collapse;width:100%}th,td{padding:10px 16px;border-bottom:1px solid #e2e8f0;text-align:left}th{width:30%}code{overflow-wrap:anywhere;font-size:.88em}img{width:100%;height:auto}a{color:#0369a1}.note{padding:14px 18px;background:#fff7ed;border-left:4px solid #c2410c}.muted{color:#526076}</style></head><body><main><p class="muted">ADOS · 科学产物 · 原始观测不改写</p><h1>真实测量数据校准成果</h1><p>${escapeHtml(analysis.metadata.source_note)}</p><p class="note">该页展示真实 worker 计算的确定性数值。独立核验状态见 <a href="verification.json">独立检查记录</a>；模型解释及 Owner 接受状态在任务成果页中单独展示。数值通过不证明模型解释正确。</p><h2>输入与方法</h2><p>x：${escapeHtml(analysis.metadata.x_label)}，单位：${escapeHtml(analysis.metadata.x_unit)}。y：${escapeHtml(analysis.metadata.y_label)}，单位：${escapeHtml(analysis.metadata.y_unit)}。</p><p>输入快照摘要：<code>${analysis.input_digest}</code><br>方法：<code>${analysis.method}</code><br>effect：<code>${escapeHtml(analysis.effect_id)}</code>，attempt：${analysis.attempt}</p><h2>数值成果</h2><table><tbody>${metrics.map(([label, value]) => `<tr><th>${label}</th><td>${value}</td></tr>`).join('')}</tbody></table><p>预测以规范化表示为准：<code>sy × (alpha + beta × ((x − mx) / sx))</code>。中心、尺度与系数详见 <a href="analysis.json">analysis.json</a>。</p><h2>观测与拟合</h2><img src="fit.svg" alt="实际观测与线性拟合；含坐标名称和单位说明"><h2>逐行残差</h2><img src="residuals.svg" alt="实际逐行残差与 x"><p><a href="residuals.csv">下载全部逐行数据、预测与残差</a> · <a href="receipt.json">真实 worker 执行回执</a> · <a href="verification.json">独立 QR 检查</a></p><h2>数据问题与结论边界</h2><ul>${analysis.warnings.map(warning => `<li>${escapeHtml(warning)}</li>`).join('')}</ul></main></body></html>\n`;
}
