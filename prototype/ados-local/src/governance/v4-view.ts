import { coverageV4 } from './v4-coverage.js';
import { governanceEffectTerminal, type GovernanceEffect } from './storage-types.js';
import { governanceCardDigestV4, semanticContextDigestV4, type ExternalProposalArguments, type GovernanceRecordV4 } from './v4-types.js';
import { terminalSafeText } from './view.js';

export function workerStartedV4(effect: GovernanceEffect): boolean {
  return effect.status === 'RUNNING' && effect.backend_identity !== null && effect.evidence.worker_started === true;
}

/** Only the live coordinator knows whether an admitted intent is still being dispatched. */
export function buildGovernanceV4View(record: GovernanceRecordV4, generatedAt = new Date().toISOString(), tracked?: ReadonlySet<string>, evidenceIntact?: boolean) {
  const coverage = coverageV4(record);
  const scientificReady = evidenceIntact !== false && coverage.length > 0 && coverage.every(item => item.status === 'COVERED');
  const unfinished = record.effects.some(effect => !governanceEffectTerminal(effect));
  const blockingCancellation = record.effects.some(effect => ['REQUESTED', 'UNKNOWN', 'FAILED'].includes(effect.cancel_status));
  const at = Date.parse(generatedAt);
  const expired = record.grant !== null && at >= record.grant.expires_at_ms;
  const inWindow = record.grant !== null && at >= record.last_seen_ms && at >= record.grant.not_before_ms && !expired;
  const complete = record.candidate !== null && scientificReady && !record.has_unknown && !unfinished && !blockingCancellation;
  const context = semanticContextDigestV4(record);
  const pendingSource = record.sources.find(source => source.context.semantic_digest === context &&
    (JSON.parse(source.raw_payload) as ExternalProposalArguments).operation_ref === record.seed.external_access.operation_ref &&
    !record.proposal_links.some(link => link.source_record_id === source.source_record_id));
  const pendingIntent = record.effects.find(effect => effect.status === 'INTENT_RECORDED' && effect.backend_identity === null && effect.reservation === 'RESERVED');
  const trackedIntent = pendingIntent && tracked?.has(pendingIntent.effect_id);
  const recoverable = tracked !== undefined && (pendingIntent ? !trackedIntent : pendingSource && record.consumed === 0);
  const available = ['inspect', 'report'];
  if (!['CANCELLED', 'ACCEPTED'].includes(record.control_state)) {
    available.push('cancel');
    if (record.grant === null && record.control_state === 'OPEN') available.push('approve');
    if (record.grant !== null && record.control_state === 'OPEN') available.push('pause');
    if (inWindow && !record.has_unknown && (!unfinished || pendingIntent) && !blockingCancellation) {
      if (record.control_state === 'PAUSED') available.push('resume');
      if (record.control_state === 'OPEN') {
        available.push('connect');
        if (recoverable) available.push('continue');
      }
    }
    if (complete && record.acceptance === 'OWNER_ACCEPTANCE_PENDING') available.push('accept', 'reject');
  }
  const pending: string[] = [];
  if (tracked === undefined) pending.push('仅显示记录时点的判断，未复核当前文件或执行进度。操作前请在原终端重新核对。');
  if (evidenceIntact === false) pending.push('当前证据回读未通过。原检查结论仅供追溯，不能据此签收或重新提交。');
  if (expired) pending.push('许可已到期，不能新提交或自动续期。');
  if (record.control_state === 'PAUSED') pending.push('暂停新增准入，仍可读取。恢复许可不会自动派发。');
  if (available.includes('continue')) pending.push('已有保存的工作。可在终端显式继续，派发前将重新核对许可。');
  if (record.seed.synthetic) pending.push('SYNTHETIC_CONTROL：隔离测试，未代表 Owner 作出真实决定。');

  const effect = record.effects[0];
  const resultText = record.control_state === 'CANCELLED'
    ? (blockingCancellation ? '已关闭准入，执行终止尚未确认' : '已取消，保留来源、执行和验证历史')
    : record.acceptance === 'ACCEPTED' ? (complete ? '当前成果已接受，无需再次签收' : '历史曾接受，当前完整性未确认')
    : record.acceptance === 'REJECTED' ? '该候选已拒绝，保留原成果与决定'
    : evidenceIntact === false ? '未能确认当前候选的完整性'
    : record.has_unknown ? '执行或核验状态未知（UNKNOWN），保留原记录与额度，请核查原执行记录，勿重复提交'
    : available.includes('accept') ? '五份科学产物和结果回执已就绪，等待 Owner 决定'
    : pendingIntent ? (trackedIntent ? '已预约，协调器正在跟踪，尚无启动记录' : '已预约，尚无启动记录')
    : effect && workerStartedV4(effect) ? 'worker 已确认启动，记录显示正在执行'
    : effect && !unfinished ? '没有可验收的成果，请核对执行及独立检查记录'
    : effect ? '已记录派发，尚未确认启动'
    : pendingSource ? '已保存提案，尚未派发'
    : record.grant === null ? '尚未批准，未启动执行'
    : available.includes('connect') ? '等待原生 Codex 提交已登记的操作' : '当前不能新提交';
  return { schema_version: 'governance-view/v0.4' as const, delegation_id: record.delegation_id, revision: record.revision,
    goal: record.seed.goal, control_state: record.control_state, acceptance: record.acceptance, result_text: resultText,
    control_provenance: record.seed.synthetic ? 'SYNTHETIC_CONTROL' : 'LOCAL_OWNER_CHANNEL',
    scientific_ready: scientificReady, complete, scientific_effects: record.consumed,
    coverage, effects: record.effects, sources: record.sources, pending, available_actions: available,
    pending_source_id: pendingSource?.source_record_id ?? null, pending_effect_id: pendingIntent?.effect_id ?? null,
    card_digest: governanceCardDigestV4(record), candidate_digest: record.candidate?.digest ?? null,
    result_digest: record.candidate?.result.digest ?? null, expires_at_ms: record.grant?.expires_at_ms ?? null,
    observed_at: record.updated_at, generated_at: generatedAt, input_digest: String(record.seed.inputs.input_digest),
    provider: null, model: null, usage: null,
  };
}
export type GovernanceV4View = ReturnType<typeof buildGovernanceV4View>;

export function renderGovernanceV4Brief(view: GovernanceV4View): string {
  const safe = terminalSafeText;
  return ['', 'ADOS · Codex 校准任务', `${safe(view.control_provenance)} · 控制 ${safe(view.control_state)} · ${safe(view.acceptance)}`,
    `成果：${safe(view.result_text)}`, `科学效果 ${view.scientific_effects}/1；提供方、模型与用量未观测。`,
    ...view.effects.map(effect => `额度：${safe(effect.reservation)} · ${safe(effect.status)} / ${safe(effect.verification_status)}`),
    ...view.pending.map(item => `提示：${safe(item)}`), ''].join('\n');
}

export function renderGovernanceV4Console(view: GovernanceV4View): string {
  const safe = terminalSafeText;
  return [renderGovernanceV4Brief(view), `目标：${safe(view.goal)}`, `输入快照：${safe(view.input_digest)}`,
    view.expires_at_ms === null ? '拟议许可：批准后 60 分钟，至多一次科学效果。' : `许可有效至 ${new Date(view.expires_at_ms).toISOString()}。`,
    '实际原生来源：', ...view.sources.map(source => `  ${safe(source.source_record_id)} · ${safe(source.source_kind)} · native call ${safe(source.native_call_id ?? '未提供')} · ${safe(source.created_at)}`),
    '实际 worker 与独立检查：', ...view.effects.map(effect => `  ${safe(effect.effect_id)} · ${safe(effect.status)} / ${safe(effect.verification_status)} · ${safe(JSON.stringify(effect.evidence.summary ?? {}))}`),
    `控制 revision ${view.revision}；卡片 ${safe(view.card_digest)}`, `候选 ${safe(view.candidate_digest ?? '尚未齐备')}`,
    `结果回执 ${safe(view.result_digest ?? '尚未形成')}`, 'Codex 的解释留在原对话中；不继承科学数值 PASS。',
    `观察 ${safe(view.observed_at)}；显示 ${safe(view.generated_at)}`, `可用动作：${view.available_actions.map(safe).join(' | ')}`, ''].join('\n');
}
