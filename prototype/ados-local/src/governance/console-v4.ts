import type { DecisionPreview } from '../application/governed-task.js';
import { governanceCardDigestV4, type GovernanceRecordV4 } from './v4-types.js';
import { terminalSafeText } from './view.js';

export function displayedV4DecisionIsCurrent(displayed: GovernanceRecordV4, current: GovernanceRecordV4): boolean {
  return displayed.delegation_id === current.delegation_id && displayed.revision === current.revision && governanceCardDigestV4(displayed) === governanceCardDigestV4(current);
}

export function renderApprovalV4(record: GovernanceRecordV4, outputRoot: string): string {
  return ['', '请核对公开 Norris 校准任务与 Codex 披露（尚未批准）', `任务：${record.seed.goal}`,
    `输入：${String(record.seed.inputs.original_path)}；绑定快照 ${String(record.seed.inputs.input_digest)}`,
    `数据摘要：${JSON.stringify(record.seed.inputs.input_summary)}`, `列含义与单位：${JSON.stringify(record.seed.inputs.metadata)}`,
    '方法：既有带截距 OLS；保留全部 36 对观测，不删点、不插补、不修改原文件，不作仪器合格判定。',
    '五份科学产物：analysis.json、residuals.csv、fit.svg、residuals.svg、report.html；沿用独立数值 verifier。',
    '许可：批准后 60 分钟，至多一次科学效果；新工具请求或新连接不增加额度。',
    'Codex 可读取：公开输入摘要、目标、固定操作与交付要求、当前控制状态、已验证科学事实和当前任务产物引用。',
    '接口不提供原始 CSV、任意文件路径、凭据或整本账本；Codex 自身工具仍受其原生策略控制。',
    'Codex 继续使用其已配置的账户与提供方；ADOS 不观测其完整模型请求、token 用量或费用，不把未知填成零。',
    '批准并连接只开放临时本机接口；不生成提案、不调用模型、不启动 worker。',
    `科学证据写入：${outputRoot} 下本任务目录；临时连接按本任务独立保存。`,
    record.seed.synthetic ? 'SYNTHETIC_CONTROL：隔离自动演练，不代表 Owner 批准、接受或真实 Codex 体验。' : '本地 Owner 通道：接受仅针对当前候选，不授权 push、合并或发布。',
    '回车、查看、返回与 Codex 宣布完成都不是批准或接受。', ''].map(terminalSafeText).join('\n');
}

export function renderDecisionV4(preview: DecisionPreview): string {
  const decision = preview.decision;
  const target = decision.action === 'CONTINUE'
    ? `已保存来源：${terminalSafeText(decision.payload.source_record_id ?? '无')}；已有动作：${terminalSafeText(decision.payload.effect_id ?? '尚未准入')}\n`
    : decision.action === 'ACCEPT' || decision.action === 'REJECT' ? `当前候选：${terminalSafeText(decision.payload.candidate_digest)}\n` : '';
  return `决定：${terminalSafeText(preview.actionId)} · ${terminalSafeText(preview.consequence)}\n${target}绑定版本 ${decision.expected_revision}；摘要 ${terminalSafeText(preview.digest)}\n`;
}
