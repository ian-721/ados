import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { escapeHtml } from '../profiles/governance-profiles.js';
import { buildGovernanceV2View, effectResultSummary, type GovernanceV2View } from '../governance/v2-view.js';
import type { GovernanceRecordV2 } from '../governance/v2-types.js';
import { governanceReportStyle, safeArtifactHref } from './governance-report.js';

const h = escapeHtml;
const list = (values: readonly string[]): string => `<ul>${values.map(value => `<li>${h(value)}</li>`).join('')}</ul>`;
function artifactLabel(path: string): string {
  const name = path.split('/').at(-1)!;
  return ({ 'chart.svg': '拟合图', 'result.json': '拟合数值', 'result.html': '拟合结果', 'receipt.json': '执行回执',
    'add.mjs': '修复文件', 'verified.diff': '实际 diff', 'verification.json': '独立测试记录', 'candidate.diff': '补丁 diff', 'test-result.json': '测试记录' } as Record<string, string>)[name] ?? name;
}

export function renderGovernanceV2Report(view: GovernanceV2View, outputPath?: string, runtimeRoot?: string): string {
  const effectHtml = (effect: GovernanceV2View['effects'][number]): string => {
    const artifacts = effect.artifacts.map(artifact => ({ ...artifact, href: effect.verification_status === 'PASS' ? safeArtifactHref(artifact.path, view.delegation_id, outputPath, runtimeRoot) : null }));
    const plot = artifacts.find(artifact => artifact.path.endsWith('/chart.svg') && artifact.href !== null);
    return `<article class="effect"><h3>${h(effect.resource)} <span class="pill${effect.in_candidate ? '' : ' warning'}">${effect.in_candidate ? '覆盖当前候选' : '历史尝试'}</span></h3>
<p>${h(effectResultSummary(effect))}</p><p>${h(effect.status)} · 独立检查 ${h(effect.verification_status)} · 取消 ${h(effect.cancel_status)}</p>
${plot ? `<img src="${h(plot.href)}" alt="${h(effect.resource)} 的已验证实际 SVG 图表">` : ''}
<div class="artifact-list">${artifacts.map(artifact => artifact.href === null ? `<span>${h(artifactLabel(artifact.path))}（无有效链接）</span>` : `<a href="${h(artifact.href)}">${h(artifactLabel(artifact.path))}</a>`).join('')}</div>
<details><summary>检查与效果详情</summary><p>${h(effect.reason)}</p><p>仅记录范围匹配：${effect.applies_to_current_scope ? '是' : '否'}；不代表当前可执行。</p><p class="metadata">效果 ${h(effect.effect_id)}<br>观察 ${h(effect.observed_at)}</p><pre>${h(JSON.stringify(effect.summary, null, 2))}</pre></details></article>`;
  };
  const covered = view.effects.filter(effect => effect.in_candidate);
  const history = view.effects.filter(effect => !effect.in_candidate);
  const accepted = view.acceptance === 'ACCEPTED';
  const validAccepted = accepted && !view.result_text.includes('失效');
  const sources = view.sources.length ? view.sources.map(source => `<details class="evidence-details"><summary>${h(source.source_kind)} · plan v${source.plan_revision}</summary><pre>${h(JSON.stringify(source, null, 2))}</pre></details>`).join('') : '<p>尚无提案。来源是固定 builtin_template；没有真实模型接入。</p>';
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src file: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>ADOS · ${h(view.delivery_title)}</title><style>${governanceReportStyle}
main{overflow-wrap:anywhere}.effect img{display:block;max-width:100%;height:auto}pre{max-width:100%;overflow:auto}details{margin-top:1rem}summary{cursor:pointer}h1{font-size:clamp(1.65rem,4vw,2.8rem)}@media(max-width:600px){.status-panel,.overview,.effects{display:block}.status-panel>div,.overview>div,.effect{margin-bottom:1rem}.artifact-list{display:flex;flex-wrap:wrap;gap:.75rem}}</style></head><body><main>
<header class="brand"><div class="mark" aria-hidden="true">A</div><div><p class="eyebrow">ADOS · 只读成果页</p><h1>${h(view.delivery_title)}</h1></div></header>
<section class="status-panel" aria-label="控制、执行、结果分别显示"><div><strong>控制</strong><p>${h(view.control_text)}</p></div><div><strong>执行事实</strong><p>${h(view.execution_text)}</p></div><div><strong>结果与接受</strong><p>${validAccepted ? '本任务成果已接受，业务已关闭' : h(view.result_text)}<br>${h(view.acceptance)}</p></div></section>
<section class="card"><span class="pill">${h(view.control_provenance)}</span>${view.control_provenance === 'SYNTHETIC_CONTROL' ? '<p class="notice">SYNTHETIC_CONTROL：真实计算与文件，测试控制不代表 Owner 体验或整体验收。</p>' : ''}
<h2>成果与缺件</h2><p>${h(view.requirements.map(item => `${item.resource}：${item.status === 'COVERED' ? '已覆盖' : '缺件'}`).join('；'))}</p>
${list(view.pending)}
${covered.length ? `<div class="effects">${covered.map(effectHtml).join('')}</div>` : '<p>当前没有完整候选；已完成的局部成果和全部尝试见下方历史。</p>'}
<p class="acceptance-note">${validAccepted ? '可在原终端查看历史成果、开始新任务或退出，无需重复接受。' : accepted ? '历史曾接受；当前交付失效或未确认。请查看缺件与未决事实，不能将历史接受当作当前有效证明。' : view.available_actions.includes('accept') ? '查看真实成果后，在原终端选择“接受本任务成果”或“拒绝”。查看、关闭页面或返回菜单均不代表接受。' : '当前状态不提供接受操作；请按原终端提示处理缺件或未决事实。'}</p>
<h2>许可、要求与计划</h2><dl class="overview"><div><dt>许可范围</dt><dd>${h(view.permission.join('、') || '空')}<br>${h(view.permission_label)}</dd></div><div><dt>必交要求 v${view.requirements_revision}</dt><dd>${h(view.requirements.map(item => item.resource).join('、'))}</dd></div><div><dt>计划 v${view.plan_revision}</dt><dd>${h(view.plan.join(' → ') || '空；不自动补做')}</dd></div><div><dt>额度</dt><dd>上限 ${view.max_effects}；已耗／预留 ${view.consumed}</dd></div><div><dt>期限</dt><dd>${h(view.expires_at ?? '尚未批准；批准后 60 分钟')}</dd></div></dl>
<details class="evidence-details"${history.length ? ' open' : ''}><summary>全部实际尝试与历史（${view.effects.length} 项；非当前覆盖 ${history.length} 项）</summary>${history.map(effectHtml).join('') || '<p>没有额外历史尝试；当前覆盖的实际尝试见上方。</p>'}</details>
<details class="evidence-details"><summary>能力、方法与明确限制</summary>${list(view.limits)}${list(view.capabilities.map(item => `${item.resource} · ${item.method} · 参数 ${JSON.stringify(item.parameters)} · 检查 ${item.verifier_ref}`))}<p>要求存在不授予许可；计划变化也不会免除要求。界面不作授权判定，最终准入由原 authority／store 决定。</p></details>
<details class="evidence-details"><summary>提案来源</summary>${sources}</details>
<details class="evidence-details"><summary>完整目标、技术摘要与证据身份</summary><p>原始目标：${h(view.goal)}</p><p class="metadata">委托 ${h(view.delegation_id)} · ${h(view.scenario)}<br>控制 ${view.revision} / 要求 ${view.requirements_revision} / 计划 ${view.plan_revision}<br>卡片 ${h(view.card_digest)}<br>候选 ${h(view.candidate_digest ?? '尚无')}</p><pre>${h(JSON.stringify({ ...view.technical, capabilities: view.capabilities, requirements: view.requirements, sources: view.sources, effects: view.effects }, null, 2))}</pre></details>
</section><footer class="metadata">只读快照 · 生成 ${h(view.generated_at)} · 观察 ${h(view.observed_at)}。无后台、无批准按钮、不自动刷新；账本仍是原 EventStore。</footer></main></body></html>\n`;
}

export function writeGovernanceV2Report(record: GovernanceRecordV2, outputPath: string, runtimeRoot?: string): string {
  const absolute = resolve(outputPath);
  mkdirSync(dirname(absolute), { recursive: true });
  const temporary = `${absolute}.tmp-${randomUUID()}`;
  writeFileSync(temporary, renderGovernanceV2Report(buildGovernanceV2View(record), absolute, runtimeRoot), { encoding: 'utf8', flag: 'wx' });
  renameSync(temporary, absolute);
  return absolute;
}
