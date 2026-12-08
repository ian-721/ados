import { coverageV3 } from './v3-coverage.js';
import { governanceEffectTerminal } from './storage-types.js';
import { governanceCardDigestV3, modelSendCountV3, type GovernanceRecordV3 } from './v3-types.js';
import { terminalSafeText } from './view.js';

export function buildGovernanceV3View(record: GovernanceRecordV3, generatedAt = new Date().toISOString()) {
  const coverage = coverageV3(record);
  const scientificReady = coverage.length > 0 && coverage.every(item => item.status === 'COVERED');
  const inflight = record.model_calls.some(call => call.status === 'DISPATCH_MARKED');
  const unknown = record.has_unknown || record.model_calls.some(call => call.status === 'UNKNOWN');
  const workerActive = record.effects.some(effect => !governanceEffectTerminal(effect) && effect.status !== 'INTENT_RECORDED');
  const blockingCancellation = record.effects.some(effect => ['REQUESTED', 'UNKNOWN', 'FAILED'].includes(effect.cancel_status));
  const expired = Date.parse(generatedAt) >= Date.parse(record.seed.model_policy.expiresAt) || (record.grant !== null && Date.parse(generatedAt) >= record.grant.expires_at_ms);
  const complete = record.candidate !== null && scientificReady && !unknown && !inflight && !workerActive && !blockingCancellation;
  const sends = modelSendCountV3(record);
  const stoppedTurn = [...record.model_calls].reverse().find(call => call.status === 'SUCCEEDED' && ['need_input', 'unsupported', 'stop'].includes(String(call.response?.result?.kind)));
  const stopResult = stoppedTurn?.response?.result;
  const available: string[] = ['inspect', 'report'];
  if (!['CANCELLED', 'ACCEPTED'].includes(record.control_state)) {
    available.push('cancel');
    if (record.grant === null && record.control_state === 'OPEN' && !expired) available.push('approve');
    if (record.grant !== null && record.control_state === 'OPEN') available.push('pause');
    if (record.grant !== null && !expired && !unknown && !inflight && !workerActive && !blockingCancellation && !complete && !stoppedTurn && sends < record.seed.model_policy.maxAttempts) {
      if (record.control_state === 'OPEN') available.push('continue');
      else if (record.control_state === 'PAUSED') available.push('resume');
    }
    if (complete && record.acceptance === 'OWNER_ACCEPTANCE_PENDING') available.push('accept', 'reject');
  }
  const result = record.control_state === 'CANCELLED' ? '已取消；保留历史成果和外发事实' : record.acceptance === 'ACCEPTED' ? (complete ? '当前成果已接受' : '历史曾接受；当前完整性未确认') : complete ? '科学成果与模型解释已齐备，等待 Owner 查看接受' : scientificReady ? '数值成果已就绪，解释待完成' : '科学成果尚未通过独立检查';
  const pending: string[] = [];
  if (record.grant === null) pending.push('尚未批准；只读查看与任务准备不会发出模型请求或启动 worker。');
  if (stopResult) pending.push(`模型已停止当前循环（${String(stopResult.kind)}）：${String(stopResult.question ?? stopResult.reason ?? '未提供说明')}；补充信息或改变范围需准备新任务并重新批准，本任务不再自动请求。`);
  if (unknown) pending.push('模型或业务效果存在 UNKNOWN；停止相关循环，不自动重发或退回次数。');
  if (inflight) pending.push('正在等待模型；可立即暂停或取消，迟到响应不会自动解除控制。');
  if (expired) pending.push('许可已到期；不能自动续期。');
  if (record.control_state === 'PAUSED') pending.push('已暂停新增发送与业务派发；已发出的模型请求和费用无法撤销。');
  if (sends >= record.seed.model_policy.maxAttempts && !complete) pending.push('本任务模型发送次数已耗尽；不能换模型或新建请求绕过。');
  if (record.seed.synthetic) pending.push('SYNTHETIC_CONTROL：测试控制不等于 Owner 亲自批准或最终接受。');
  if (record.model_calls.some(call => call.status === 'FAILED')) pending.push('失败调用保留历史；显式继续仅在许可内补缺失轮次，不重跑成功 OLS。');
  return { schema_version: 'governance-view/v0.3' as const, delegation_id: record.delegation_id, revision: record.revision,
    goal: record.seed.goal, control_state: record.control_state, acceptance: record.acceptance, result_text: result,
    control_provenance: record.seed.synthetic ? 'SYNTHETIC_CONTROL' : 'LOCAL_OWNER_CHANNEL',
    scientific_ready: scientificReady, complete, model_sends: sends, model_limit: record.seed.model_policy.maxAttempts,
    scientific_effects: record.consumed, model_binding: record.seed.model_policy.binding, policy: record.seed.model_policy,
    coverage, effects: record.effects, model_calls: record.model_calls, pending, available_actions: available,
    card_digest: governanceCardDigestV3(record), candidate_digest: record.candidate?.digest ?? null,
    observed_at: record.updated_at, generated_at: generatedAt, input_digest: String(record.seed.inputs.input_digest),
  };
}
export type GovernanceV3View = ReturnType<typeof buildGovernanceV3View>;

export function renderGovernanceV3Brief(view: GovernanceV3View): string {
  const safe = terminalSafeText;
  return ['', 'ADOS · 真实测量数据校准', `${safe(view.control_provenance)} · 控制 ${safe(view.control_state)} · ${safe(view.acceptance)}`,
    `成果：${safe(view.result_text)}`,
    `模型：${safe(view.model_binding.providerRef)} / ${safe(view.model_binding.requestedModel)}；已标记发送 ${view.model_sends}/${view.model_limit}；业务效果 ${view.scientific_effects}/1`,
    ...view.pending.map(item => `提示：${safe(item)}`), ''].join('\n');
}
export function renderGovernanceV3Console(view: GovernanceV3View): string {
  const safe = terminalSafeText;
  return [renderGovernanceV3Brief(view), `目标：${safe(view.goal)}`, `输入快照：${safe(view.input_digest)}`,
    `模型接收方：${safe(view.model_binding.endpoint)}`, `许可有效至 ${safe(view.policy.expiresAt)}；每次等待至多 ${view.policy.timeoutMs / 1000} 秒。`,
    '科学结果与模型解释分别检查：数值 PASS 不证明整段模型解释正确。',
    '实际模型调用：', ...view.model_calls.map(call => `  ${safe(call.call_id)} · ${safe(call.source_kind)} · ${safe(call.turn_kind)} · ${safe(call.status)} · ${safe(call.response?.returned_model ?? 'returned model 未知')} · ${safe(call.reason)}`),
    '实际 worker 与独立检查：', ...view.effects.map(effect => `  ${safe(effect.effect_id)} · ${safe(effect.status)} / ${safe(effect.verification_status)} · ${safe(JSON.stringify(effect.evidence.summary ?? {}))}`),
    `控制 revision ${view.revision}；卡片 ${safe(view.card_digest)}`, `候选 ${safe(view.candidate_digest ?? '尚未齐备')}`,
    `观察 ${safe(view.observed_at)}；显示 ${safe(view.generated_at)}`, `可用动作：${view.available_actions.map(safe).join(' | ')}`, ''].join('\n');
}
