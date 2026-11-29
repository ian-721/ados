import { SIGNAL_METHOD, escapeHtml, type SignalResult, type SignalPoint } from "./governance-profiles.js";

/** Fixed renderer: no arbitrary HTML or script supplied by workers or inputs. */
export function renderSignalSvg(result: SignalResult, points: readonly SignalPoint[]): string {
  const group = points.filter(point => point.sample === result.sample);
  const minX = Math.min(...group.map(point => point.x));
  const maxX = Math.max(...group.map(point => point.x));
  const minY = Math.min(0, ...group.map(point => point.y));
  const maxY = Math.max(1, ...group.map(point => point.y));
  const x = (value: number): number => 46 + (value - minX) / (maxX - minX) * 370;
  const y = (value: number): number => 224 - (value - minY) / (maxY - minY) * 184;
  const circles = group.map(point => `<circle cx="${x(point.x)}" cy="${y(point.y)}" r="5"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 270" role="img" aria-label="合成样本 ${escapeHtml(result.sample)} 的线性拟合"><rect width="460" height="270" fill="#f8fafc"/><g stroke="#64748b"><path d="M46 28V224H430" fill="none"/></g><path d="M${x(minX)} ${y(result.a * minX + result.b)}L${x(maxX)} ${y(result.a * maxX + result.b)}" stroke="#0f766e" stroke-width="3" fill="none"/><g fill="#2563eb">${circles}</g><g font-family="system-ui,sans-serif" font-size="14" fill="#334155"><text x="24" y="22">y</text><text x="432" y="244">x</text><text x="56" y="254">${escapeHtml(result.sample)}: y = ${result.a}x + ${result.b}; SSE = ${result.SSE}</text></g></svg>\n`;
}
export function renderSignalHtml(result: SignalResult, svg: string): string {
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>合成样本 ${escapeHtml(result.sample)} · 实际拟合</title><style>body{font:16px/1.6 system-ui,sans-serif;margin:24px auto;padding:0 16px;max-width:720px;color:#183042}svg{width:100%;height:auto}dl{display:grid;grid-template-columns:1fr 1fr;gap:8px}dd{margin:0;overflow-wrap:anywhere}aside{color:#526575}</style><h1>样本 ${escapeHtml(result.sample)} 的真实拟合</h1><p>数据为合同指定的合成数据；此页是计算产物，不是 Owner 接受记录。</p><dl><dt>点数 n</dt><dd>${result.n}</dd><dt>斜率 a</dt><dd>${result.a}</dd><dt>截距 b</dt><dd>${result.b}</dd><dt>残差平方和 SSE</dt><dd>${result.SSE}</dd></dl>${svg}<aside>方法 ${SIGNAL_METHOD}。当前治理状态请查看同委托的只读结果快照。</aside></html>\n`;
}
