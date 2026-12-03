import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { escapeHtml } from '../profiles/governance-profiles.js';
import { buildGovernanceV2View, type GovernanceV2View } from '../governance/v2-view.js';
import type { GovernanceRecordV2 } from '../governance/v2-types.js';
import { governanceReportStyle, safeArtifactHref } from './governance-report.js';

const h = escapeHtml;
const list = (values: readonly string[]): string => `<ul>${values.map(value => `<li>${h(value)}</li>`).join('')}</ul>`;

export function renderGovernanceV2Report(view: GovernanceV2View, outputPath?: string, runtimeRoot?: string): string {
  const effects = view.effects.map(effect => {
    const artifacts = effect.artifacts.map(artifact => ({ ...artifact, href: effect.verification_status === 'PASS' ? safeArtifactHref(artifact.path, view.delegation_id, outputPath, runtimeRoot) : null }));
    const plot = artifacts.find(artifact => artifact.path.endsWith('/chart.svg') && artifact.href !== null);
    return `<article class="effect"><h3>${h(effect.resource)} <span class="pill${effect.in_candidate ? '' : ' warning'}">${effect.in_candidate ? '覆盖当前候选' : '历史尝试'}</span></h3><p>${h(effect.status)} · 独立验证 ${h(effect.verification_status)} · 取消 ${h(effect.cancel_status)}</p><p class="metadata">${effect.applies_to_current_scope ? '当前许可允许新增此操作（仍需逐次准入）' : '当前禁止新增此操作；合法历史证据的适用性单独判断'}</p>${Object.keys(effect.summary).length ? `<dl class="facts">${Object.entries(effect.summary).map(([key, value]) => `<div><dt>${h(key)}</dt><dd>${h(typeof value === 'object' ? JSON.stringify(value) : String(value))}</dd></div>`).join('')}</dl>` : '<p>尚无可核验数值；缺失不等于零或成功。</p>'}${plot ? `<img src="${h(plot.href)}" alt="${h(effect.resource)} 的已验证实际 SVG 图表">` : ''}<p>${h(effect.reason)}</p><div class="artifact-list">${artifacts.map(artifact => artifact.href === null ? `<span>${h(artifact.path.split('/').at(-1))}（无有效链接）</span>` : `<a href="${h(artifact.href)}">${h(artifact.path.split('/').at(-1))}</a>`).join('')}</div><p class="metadata">效果 ${h(effect.effect_id)}<br>观察 ${h(effect.observed_at)}</p></article>`;
  }).join('');
  const coverage = view.requirements.map(item => `<article class="effect"><h3>${h(item.resource)} <span class="pill${item.status === 'COVERED' ? '' : ' warning'}">${item.status === 'COVERED' ? '已覆盖' : '缺件'}</span></h3><p>必交 ${h(item.required_artifact_kinds.join('、'))}</p><p>${h(item.reason)}</p><p class="metadata">验证器 ${h(item.verifier_ref)}<br>覆盖效果 ${h(item.effect_id ?? '尚无')}<br>要求 ${h(item.requirement_id)}</p></article>`).join('');
  const sources = view.sources.length ? view.sources.map(source => `<details class="evidence-details"><summary>${h(source.source_kind)} · plan v${source.plan_revision} · ${h(source.effect_id ?? '未接纳')}</summary><p class="metadata">来源 ${h(source.source_record_id)}<br>提出方 ${h(source.proposer_ref)}<br>宿主认证的提案主体 ${h(source.authenticated_subject)}（不是 Owner 身份或批准）<br>来源保存时间 ${h(source.created_at)}<br>原文 digest ${h(source.raw_payload_digest)}<br>规范 action digest ${h(source.action_digest ?? '尚无')}<br>effect ${h(source.effect_id ?? '尚无')}</p><pre>${h(source.raw_payload)}</pre></details>`).join('') : '<p>尚无已保存提案。推进时由 builtin_template 生成原始提案；不代表真实 Agent 集成。</p>';
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src file: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>ADOS · ${h(view.goal)}</title><style>${governanceReportStyle}</style></head><body><main>
<header class="brand"><div class="mark" aria-hidden="true">A</div><div><p class="eyebrow">ADOS · GOVERNED PROPOSALS v0.2</p><h1>你的工作，由你掌控。</h1></div></header>
<p class="time">只读快照 · 生成 ${h(view.generated_at)}<br>事实观察截至 ${h(view.observed_at)} · 此页不批准、不连接后台、不自动刷新。</p>
<section class="status-panel" aria-label="控制、执行、结果分别显示"><div><strong>控制</strong><p>${h(view.control_text)} · ${h(view.control_state)}</p></div><div><strong>执行事实</strong><p>${h(view.execution_text)}</p></div><div><strong>结果与接受</strong><p>${h(view.result_text)}<br>${h(view.acceptance)}</p></div></section>
<section class="card" aria-labelledby="goal"><div class="card-kicker"><span>REVIEW YOUR DELEGATION</span><span class="pill${view.control_provenance === 'SYNTHETIC_CONTROL' ? ' warning' : ''}">${h(view.control_provenance)}</span></div><p class="eyebrow">你的目标</p><h2 id="goal">${h(view.goal)}</h2>
${view.control_provenance === 'SYNTHETIC_CONTROL' ? '<p class="notice">SYNTHETIC_CONTROL · 实际文件、计算与验证可核查；测试控制不能替代真实 Owner 体验和验收。</p>' : '<p class="notice">决定来自本地交互终端；此通道不证明一般人类身份，也不防同 UID 恶意代码。</p>'}
<dl class="overview"><div><dt>能力</dt><dd>${h(view.capabilities.map(item => item.resource).join('、'))} · 固定输入、方法与参数</dd></div><div><dt>许可</dt><dd>${h(view.permission_label)}<br>${h(view.permission.join('、') || '空；不新增业务')}</dd></div><div><dt>计划</dt><dd>v${view.plan_revision} · ${h(view.plan.join(' → ') || '空；不自动补做')}</dd></div><div><dt>必交要求</dt><dd>v${view.requirements_revision} · ${h(view.requirements.map(item => `${item.resource} ${item.status === 'COVERED' ? '已覆盖' : '缺件'}`).join('；'))}</dd></div><div><dt>额度</dt><dd>${view.max_effects} 次逻辑效果；已消耗或预留 ${view.consumed} 次</dd></div><div><dt>到期</dt><dd>${h(view.expires_at ?? '尚未批准；批准后 60 分钟')}</dd></div></dl>
<div class="section"><h3>能力：实际支持什么</h3>${list(view.capabilities.map(item => `${item.resource} · ${item.kind} · ${item.method}`))}<p>能力存在不代表获得执行许可。来源仅为 builtin_template 或测试专用 synthetic_test；尚未接入真实模型。</p></div>
<div class="section"><h3>许可：现在允许新增什么</h3>${list(view.permission.length ? view.permission : ['空；不新增业务'])}<p>RESTRICT_PERMISSION 只收紧许可；已有合法成果能否使用由当前要求与验证决定。</p></div>
<div class="section"><h3>计划：准备按什么顺序推进</h3><p>v${view.plan_revision} · ${h(view.plan.join(' → ') || '空；不会自动补做')}</p><p class="metadata">计划来源 ${h(view.plan_source)}</p><p>计划不增发许可，也不豁免要求。许可内未计划的动作不会自动执行。</p></div>
<div class="section"><h3>要求：必须交付什么</h3><div class="effects">${coverage}</div><p>REVISE_REQUIREMENTS 单独修订要求；APPLY_CHANGE 将完整要求修订和权限收紧在同一事务内应用。历史效果、已耗额度与在途处置义务继续保留。</p></div>
<div class="section limits"><h3>明确限制</h3>${list(view.limits)}</div>
<div class="section"><h3>待决与缺件</h3>${list(view.pending)}</div>
<div class="section"><h3>提案来源与效果关联</h3>${sources}</div>
<div class="section"><h3>全部实际尝试与产物</h3>${effects ? `<div class="effects">${effects}</div>` : '<p class="notice">尚无已准入效果或业务产物。</p>'}<p class="acceptance-note">覆盖要求的证据与全部历史尝试分别显示。Owner 查看当前候选后在同一终端明确接受；测试通过、模板完成或关闭终端均不替代接受。</p></div>
<details class="evidence-details"><summary>技术摘要与证据身份</summary><p class="metadata">委托 ${h(view.delegation_id)} · ${h(view.scenario)}<br>控制 ${view.revision} / 要求 ${view.requirements_revision} / 计划 ${view.plan_revision}<br>卡片 digest ${h(view.card_digest)}<br>候选 digest ${h(view.candidate_digest ?? '尚无')}</p><pre>${h(JSON.stringify({ ...view.technical, capabilities: view.capabilities, sources: view.sources, effects: view.effects }, null, 2))}</pre></details>
</section><footer class="metadata">同一 governance-view/v0.2 派生的只读成果页；账本是原 EventStore，无第二套状态。OWNER_ACCEPTANCE_PENDING 在真实 Owner 接受前保持。</footer></main></body></html>\n`;
}

export function writeGovernanceV2Report(record: GovernanceRecordV2, outputPath: string, runtimeRoot?: string): string {
  const absolute = resolve(outputPath);
  mkdirSync(dirname(absolute), { recursive: true });
  const temporary = `${absolute}.tmp-${randomUUID()}`;
  writeFileSync(temporary, renderGovernanceV2Report(buildGovernanceV2View(record), absolute, runtimeRoot), { encoding: 'utf8', flag: 'wx' });
  renameSync(temporary, absolute);
  return absolute;
}
