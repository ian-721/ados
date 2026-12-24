import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, relative, resolve, sep } from 'node:path';
import { escapeHtml as h, assertLocalPath } from '../profiles/governance-profiles.js';
import { buildGovernanceV4View } from '../governance/v4-view.js';
import type { GovernanceRecordV4 } from '../governance/v4-types.js';
import { governanceReportStyle } from './governance-report.js';

function localHref(path: string, outputPath: string, runtimeRoot: string): string | null {
  const absolute = resolve(runtimeRoot, path), root = resolve(runtimeRoot);
  if (!absolute.startsWith(root + sep) || !existsSync(absolute)) return null;
  try { assertLocalPath(absolute); } catch { return null; }
  return relative(dirname(outputPath), absolute).split(sep).map(encodeURIComponent).join('/');
}

/** Owner-only local artifact links. The MCP result contains task-scoped references instead. */
export function renderGovernanceV4Report(record: GovernanceRecordV4, outputPath: string, runtimeRoot: string, view = buildGovernanceV4View(record)): string {
  const successful = record.effects.find(effect => effect.status === 'SUCCEEDED' && effect.verification_status === 'PASS');
  const artifacts = (successful?.artifacts ?? []).map(artifact => ({ ...artifact, href: localHref(artifact.path, outputPath, runtimeRoot) }));
  const snapshotHref = localHref(relative(runtimeRoot, String(record.seed.inputs.input_path)), outputPath, runtimeRoot);
  const review = view.available_actions.includes('accept')
    ? '请回到原 ADOS 终端，核对当前候选后明确接受或拒绝。接受前将重新核对输入、构建、产物和独立检查记录。'
    : view.acceptance === 'ACCEPTED' ? '接受决定已记录。保留签收历史，当前证据状态见上方。'
    : view.acceptance === 'REJECTED' ? '已记录拒绝决定，保留原候选和检查历史。'
    : '生成本页时没有可签收的候选。';
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>ADOS · Codex 校准任务</title><style>${governanceReportStyle}
main{max-width:1120px;overflow-wrap:anywhere}img{max-width:100%;height:auto}pre{overflow:auto;max-height:34rem;white-space:pre-wrap}.plots{display:grid;grid-template-columns:1fr 1fr;gap:16px}.artifact-list{display:flex;gap:16px;flex-wrap:wrap}@media(max-width:760px){.plots,.status-panel{display:block}}</style></head><body><main>
<header class="brand"><div class="mark">A</div><div><p class="eyebrow">ADOS · 只读成果页</p><h1>Codex 校准任务</h1></div></header>
<p class="notice">只读快照 · ${h(view.generated_at)} · 版本 ${view.revision}。后续变动不会更新本页，操作前请在原终端核对。</p>
<section class="status-panel"><div><strong>控制</strong><p>${h(record.control_state)}<br>${record.seed.synthetic ? 'SYNTHETIC_CONTROL' : '本地 Owner 通道'}</p></div><div><strong>实际执行</strong><p>科学额度 ${view.scientific_effects}/1<br>${view.effects.map(effect => h(`${effect.reservation} · ${effect.status} / ${effect.verification_status}`)).join('<br>') || '尚无执行记录'}</p></div><div><strong>候选与接受</strong><p>${h(record.acceptance)}<br>${h(view.result_text)}</p></div></section>
<section class="card"><h2>检查与接受</h2><p>${h(review)}</p>
${view.pending.map(text => `<p>${h(text)}</p>`).join('')}
<p>本页显示记录中的检查结论。查看页面、读取结果或 Codex 宣布完成都不会改变接受决定。</p></section>
<section class="card"><h2>任务与公开输入</h2><p>${h(record.seed.goal)}</p><p>方法：带截距 OLS；保留所有观测，不删点、不插补、不改仪器。高 R² 不证明仪器合格。</p>
<p>输入快照 ${snapshotHref ? `<a href="${h(snapshotHref)}">查看 CSV</a>` : '链接不可用'} · ${h(record.seed.inputs.input_bytes)} 字节 · ${h(record.seed.inputs.input_digest)}</p>
<pre>${h(JSON.stringify({ metadata: record.seed.inputs.metadata, summary: record.seed.inputs.input_summary }, null, 2))}</pre></section>
<section class="card"><h2>科学结果与独立检查</h2>${successful && !view.scientific_ready ? '<p>下列为历史检查记录，当前文件未通过复核。</p>' : ''}${successful ? `<pre>${h(JSON.stringify(successful.evidence.summary, null, 2))}</pre>` : '<p>尚无通过独立检查的结果。</p>'}
<div class="plots">${['fit.svg', 'residuals.svg'].map(name => { const plot = artifacts.find(artifact => artifact.path.replace(/\\/g, '/').endsWith('/' + name)); return plot?.href ? `<figure><img src="${h(plot.href)}" alt="${name === 'fit.svg' ? '实际数据与拟合曲线' : '逐行实际残差'}"><figcaption>${name === 'fit.svg' ? '实际数据与拟合' : '逐行残差'}</figcaption></figure>` : ''; }).join('')}</div>
<div class="artifact-list">${artifacts.map(artifact => artifact.href ? `<a href="${h(artifact.href)}">${h(artifact.path.replace(/\\/g, '/').split('/').at(-1))}</a>` : `<span>${h(artifact.path)}（链接不可用）</span>`).join('')}</div>
<details><summary>原来源 → action → effect → 独立验证</summary><pre>${h(JSON.stringify({ sources: record.sources, proposal_links: record.proposal_links, effects: record.effects }, null, 2))}</pre></details></section>
<section class="card"><h2>返回原生 Codex 的结果</h2><p>${view.complete ? '候选包含已检查的科学事实、五份产物引用和结果摘要。' : '没有完整的已核验候选。'}本页不证明 Codex 实际读取了结果。</p>
<p>Codex 的自然语言解释保留在原对话中，不是本候选必交科学产物，也不继承数值 verifier PASS。缺失解释不会重新运行已成功的 OLS。</p>
<p>提供方、模型身份、生成请求数、token 用量与费用：未观测，保持未知。ADOS 未创建或推断模型调用记录。</p>
<pre>${h(JSON.stringify(record.candidate, null, 2))}</pre></section>
<section class="card"><details><summary>合同与固定构建身份</summary><pre>${h(JSON.stringify({ profile: record.seed.profile_id, pinned_digest: record.seed.pinned_digest, implementation: record.seed.inputs.implementation }, null, 2))}</pre></details></section>
<footer>只读快照 · 观察 ${h(record.updated_at)} · 生成 ${h(view.generated_at)} · ${h(record.delegation_id)}</footer></main></body></html>\n`;
}

export function writeGovernanceV4Report(record: GovernanceRecordV4, outputPath: string, runtimeRoot: string, view = buildGovernanceV4View(record)): string {
  const output = resolve(outputPath); mkdirSync(dirname(output), { recursive: true });
  const temporary = `${output}.${randomUUID()}.tmp`;
  writeFileSync(temporary, renderGovernanceV4Report(record, output, runtimeRoot, view), { flag: 'wx' });
  renameSync(temporary, output); return output;
}
