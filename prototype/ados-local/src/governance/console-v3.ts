import type { DecisionPreview } from '../application/governed-task.js';
import type { GovernanceRecordV3 } from './v3-types.js';
import { governanceCardDigestV3 } from './v3-types.js';
import { terminalSafeText } from './view.js';

export function displayedV3DecisionIsCurrent(displayed: GovernanceRecordV3, current: GovernanceRecordV3): boolean {
  return displayed.delegation_id === current.delegation_id && displayed.revision === current.revision && governanceCardDigestV3(displayed) === governanceCardDigestV3(current);
}
export function renderApprovalV3(record: GovernanceRecordV3, outputRoot: string): string {
  const p = record.seed.model_policy;
  return ['', '请核对真实数据任务与模型披露（尚未批准）', `任务：${record.seed.goal}`,
    `选择来源：${String(record.seed.inputs.original_path)}；执行绑定快照 ${String(record.seed.inputs.input_digest)}`,
    `数据摘要：${JSON.stringify(record.seed.inputs.input_summary)}`, `列含义与单位：${JSON.stringify(record.seed.inputs.metadata)}`,
    '方法：带截距 OLS；保留所有观测，不删点、不插补、不修改原文件，不作仪器合格判定。',
    '成果：analysis.json、逐行 residuals.csv、fit.svg、residuals.svg、report.html、执行回执、独立 QR 检查和第二轮模型解释。',
    `模型接收方：${p.binding.endpoint}；提供方 ${p.binding.providerRef}；requested model ${p.binding.requestedModel}`,
    '允许外发：本任务用户说明、列含义/单位/行数/范围/格式摘要、能力和许可摘要、实际已验证结果。',
    '披露不含完整 CSV、绝对路径、环境变量、密钥、其它任务或认证参考答案。',
    `额度：本任务至多 ${p.maxAttempts} 次模型发送尝试，正常闭环预计 2 次；科学 OLS effect 至多 1 次；无自动重试或换模型。`,
    `单次：请求 ≤${p.maxRequestBytes / 1024} KiB、响应 ≤${p.maxResponseBytes / 1024} KiB、正文 ≤16 KiB、max_tokens=${p.maxOutputTokensPerAttempt}、非推理、等待 ≤${p.timeoutMs / 1000} 秒。`,
    `模型限制语义：${p.outputLimitSemanticsRef}；许可有效至 ${p.expiresAt}，不自动延长。`,
    `写入：${outputRoot} 下本任务目录；模型调用次数不等于货币硬限额。`,
    '批准并开始会立即进入第一轮模型提案；暂停关闭新增发送和业务派发，不能撤销已经发生的外发与费用。',
    record.seed.synthetic ? 'SYNTHETIC_CONTROL：隔离测试控制。真实 API 来源及真实 worker 另据证据记录；不是 Owner 批准或接受。' : '本地 Owner 通道；最终接受仅针对完整候选，不授权合并或发布。',
    '回车、查看或返回都不是批准。', ''].map(terminalSafeText).join('\n');
}
export function renderDecisionV3(preview: DecisionPreview): string {
  return `决定：${terminalSafeText(preview.actionId)} · ${terminalSafeText(preview.consequence)}\n绑定版本 ${preview.decision.expected_revision}；摘要 ${terminalSafeText(preview.digest)}\n`;
}
