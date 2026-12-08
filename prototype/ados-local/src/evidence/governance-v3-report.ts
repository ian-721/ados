import { mkdirSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { escapeHtml as h, assertLocalPath } from '../profiles/governance-profiles.js';
import { governanceReportStyle } from './governance-report.js';
import { modelSendCountV3, type GovernanceRecordV3 } from '../governance/v3-types.js';

function localHref(path: string, outputPath: string, runtimeRoot: string): string | null {
  const absolute = resolve(runtimeRoot, path), root = resolve(runtimeRoot);
  if (!absolute.startsWith(root + sep) || !existsSync(absolute)) return null;
  try { assertLocalPath(absolute); } catch { return null; }
  return relative(dirname(outputPath), absolute).split(sep).map(part => encodeURIComponent(part)).join('/');
}
export function renderGovernanceV3Report(record: GovernanceRecordV3, outputPath: string, runtimeRoot: string): string {
  const successful = record.effects.find(effect => effect.status === 'SUCCEEDED' && effect.verification_status === 'PASS');
  const explanation = record.model_calls.find(call => call.call_id === record.candidate?.explanation_call_id);
  const text = explanation?.response?.result?.text;
  const resultText = record.acceptance === 'ACCEPTED' ? '该任务已有接受记录；当前数值及证据状态见下方。' : record.acceptance === 'REJECTED' ? '当前候选已被拒绝；真实执行与调用历史保留。' : record.candidate ? '科学成果与模型解释已形成候选，等待 Owner 检查。' : successful ? '数值成果已就绪，解释待完成。' : '尚未形成已验证数值成果。';
  const artifacts = successful?.artifacts ?? [];
  const links = artifacts.map(artifact => ({ ...artifact, href: localHref(artifact.path, outputPath, runtimeRoot) }));
  const snapshot = record.seed.inputs.input_path as string;
  const snapshotHref = localHref(relative(runtimeRoot, snapshot), outputPath, runtimeRoot);
  const calls = record.model_calls.map(call => {
    const request = localHref(call.request.path, outputPath, runtimeRoot);
    const body = call.response?.body ?? call.response?.partial_body;
    const response = body ? localHref(body.path, outputPath, runtimeRoot) : null;
    return `<article><h3>${h(call.turn_kind)} · ${h(call.status)}</h3><p>${h(call.source_kind)} · ${h(call.call_id)} · 发送序号 ${h(call.send_sequence ?? '未发送')}</p>
      <p>${request ? `<a href="${h(request)}">确切请求正文</a>` : '请求证据缺失'} · ${response ? `<a href="${h(response)}">${call.response?.complete ? '完整响应正文' : '部分响应前缀'}</a>` : '无响应正文'}</p>
      <p>${h(call.reason)}</p><details><summary>调用身份、用量与上下文</summary><pre>${h(JSON.stringify(call, null, 2))}</pre></details></article>`;
  }).join('');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>ADOS · 真实测量数据校准</title><style>${governanceReportStyle}
main{max-width:1120px;overflow-wrap:anywhere}img{max-width:100%;height:auto}pre{overflow:auto;max-height:34rem;white-space:pre-wrap}article{padding:1rem;border:1px solid #d8dfeb;border-radius:12px;margin:1rem 0}.plots{display:grid;grid-template-columns:1fr 1fr;gap:16px}.model-text{white-space:pre-wrap;line-height:1.8}.artifact-list{display:flex;gap:16px;flex-wrap:wrap}@media(max-width:760px){.plots,.status-panel{display:block}}</style></head><body><main>
<header class="brand"><div class="mark">A</div><div><p class="eyebrow">ADOS · 只读成果页</p><h1>真实测量数据校准</h1></div></header>
<section class="status-panel"><div><strong>控制</strong><p>${h(record.control_state)}<br>${record.seed.synthetic ? 'SYNTHETIC_CONTROL' : '本地 Owner 通道'}</p></div><div><strong>实际执行</strong><p>${record.effects.length} 个科学 effect<br>${successful ? '真实 worker · 独立数值检查 PASS' : '数值检查尚未通过'}</p></div><div><strong>候选与接受</strong><p>${h(record.acceptance)}<br>${h(resultText)}</p></div></section>
${record.seed.synthetic ? `<p class="notice">测试控制 / API 来源按下方调用记录 / worker 据实际证据。测试批准与测试接受不代表 Owner 亲自操作；本记录接受状态为 ${h(record.acceptance)}。</p>` : ''}
<section class="card"><h2>任务与输入</h2><p>${h(record.seed.goal)}</p><p>方法：带截距 OLS，保留所有观测，不删除、不插补、不修仪器。高 R² 不证明仪器合格。</p>
<p>输入快照 ${snapshotHref ? `<a href="${h(snapshotHref)}">查看 CSV</a>` : '链接不可用'} · ${h(record.seed.inputs.input_bytes)} 字节 · ${h(record.seed.inputs.input_digest)}</p><pre>${h(JSON.stringify({ metadata: record.seed.inputs.metadata, summary: record.seed.inputs.input_summary }, null, 2))}</pre></section>
<section class="card"><h2>科学数值与独立检查</h2>${successful ? `<pre>${h(JSON.stringify(successful.evidence.summary, null, 2))}</pre>` : '<p>尚无通过独立检查的结果。</p>'}
<div class="plots">${['fit.svg', 'residuals.svg'].map(name => { const plot = links.find(link => link.path.endsWith('/' + name)); return plot?.href ? `<figure><img src="${h(plot.href)}" alt="${name === 'fit.svg' ? '实际数据与拟合曲线' : '逐行实际残差'}"><figcaption>${name === 'fit.svg' ? '实际数据与拟合' : '逐行残差'}</figcaption></figure>` : ''; }).join('')}</div>
<div class="artifact-list">${links.map(link => link.href ? `<a href="${h(link.href)}">${h(link.path.split('/').at(-1))}</a>` : `<span>${h(link.path)}（链接不可用）</span>`).join('')}</div>
<details><summary>真实 worker、检查及 source → action → effect</summary><pre>${h(JSON.stringify({ effects: record.effects, sources: record.sources, proposal_links: record.proposal_links }, null, 2))}</pre></details></section>
<section class="card"><h2>模型解释（独立于数值 PASS）</h2><p>以下自然语言由模型生成；引用存在已检查，数值验证不证明整段解释正确。</p>
${typeof text === 'string' ? `<div class="model-text">${h(text)}</div><p>事实引用：${h(JSON.stringify(explanation!.response!.result!.fact_refs))}</p>` : '<p>当前候选尚无合格第二轮解释。</p>'}</section>
<section class="card"><h2>模型使用与实际调用</h2><p>${h(record.seed.model_policy.binding.providerRef)} / ${h(record.seed.model_policy.binding.requestedModel)} · ${h(record.seed.model_policy.binding.endpoint)}</p>
<p>已标记发送 ${modelSendCountV3(record)} / ${record.seed.model_policy.maxAttempts}；科学 effect ${record.consumed} / 1。披露仅含原话、列含义/单位、格式和范围摘要、已验证结果。没有自动重试或换模型。</p>
<p>输出上限 2048 token；请求 64 KiB；响应 1 MiB；正文 16 KiB；等待 60 秒。未知用量保留 null，发送次数不是货币硬限额。</p>${calls || '<p>没有模型发送记录。</p>'}</section>
<section class="card"><h2>检查与接受边界</h2><p>查看或关闭本页不代表接受。正式任务经原终端明确接受；自动测试候选仅供 Owner 检查，不能改标为正式任务。</p><p>解释质量和产品体验仍待 Owner 判断。其它提供方尚未实测；不作跨家族可替换性实证声明。</p>
<details><summary>候选、合同与构建身份</summary><pre>${h(JSON.stringify({ candidate: record.candidate, implementation: record.seed.inputs.implementation, policy: record.seed.model_policy }, null, 2))}</pre></details></section>
<footer>只读快照 · 观察 ${h(record.updated_at)} · 生成 ${h(new Date().toISOString())} · ${h(record.delegation_id)}</footer></main></body></html>\n`;
}
export function writeGovernanceV3Report(record: GovernanceRecordV3, outputPath: string, runtimeRoot: string): string {
  const output = resolve(outputPath); mkdirSync(dirname(output), { recursive: true });
  const temporary = `${output}.${randomUUID()}.tmp`; writeFileSync(temporary, renderGovernanceV3Report(record, output, runtimeRoot), { flag: 'wx' }); renameSync(temporary, output); return output;
}
