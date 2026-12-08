import { coverageV4 } from './v4-coverage.js';
import { governanceEffectTerminal } from './storage-types.js';
import { governanceCardDigestV4, semanticContextDigestV4, type ExternalProposalArguments, type GovernanceRecordV4 } from './v4-types.js';
import { terminalSafeText } from './view.js';

export function buildGovernanceV4View(record: GovernanceRecordV4, generatedAt = new Date().toISOString()) {
  const coverage = coverageV4(record);
  const scientificReady = coverage.length > 0 && coverage.every(item => item.status === 'COVERED');
  const workerActive = record.effects.some(effect => !governanceEffectTerminal(effect) && effect.status !== 'INTENT_RECORDED');
  const blockingCancellation = record.effects.some(effect => ['REQUESTED', 'UNKNOWN', 'FAILED'].includes(effect.cancel_status));
  const expired = record.grant !== null && Date.parse(generatedAt) >= record.grant.expires_at_ms;
  const complete = record.candidate !== null && scientificReady && !record.has_unknown && !workerActive && !blockingCancellation;
  const context = semanticContextDigestV4(record);
  const pendingSource = record.sources.find(source => source.context.semantic_digest === context &&
    (JSON.parse(source.raw_payload) as ExternalProposalArguments).operation_ref === record.seed.external_access.operation_ref &&
    !record.proposal_links.some(link => link.source_record_id === source.source_record_id));
  const pendingIntent = record.effects.find(effect => effect.status === 'INTENT_RECORDED' && effect.backend_identity === null && effect.reservation === 'RESERVED');
  const available = ['inspect', 'report'];
  if (!['CANCELLED', 'ACCEPTED'].includes(record.control_state)) {
    available.push('cancel');
    if (record.grant === null && record.control_state === 'OPEN') available.push('approve');
    if (record.grant !== null && record.control_state === 'OPEN') available.push('pause');
    if (record.grant !== null && !expired && !record.has_unknown && !workerActive && !blockingCancellation) {
      if (record.control_state === 'PAUSED') available.push('resume');
      if (record.control_state === 'OPEN') {
        available.push('connect');
        if (pendingSource || pendingIntent) available.push('continue');
      }
    }
    if (complete && record.acceptance === 'OWNER_ACCEPTANCE_PENDING') available.push('accept', 'reject');
  }
  const pending: string[] = [];
  if (record.grant === null) pending.push('尚未批准；任务准备与查看不会启动 worker。');
  if (record.has_unknown) pending.push('执行存在 UNKNOWN；保留不确定性，不自动再启动 worker。');
  if (expired) pending.push('许可已到期；不能自动续期或换连接绕过。');
  if (record.control_state === 'PAUSED') pending.push('已暂停新增准入；读取仍可用，当前 worker 可完成。');
  if (pendingSource || pendingIntent) pending.push('已有持久化工作等待 Owner 显式继续；连接重开和工具重试不自动恢复。');
  if (record.seed.synthetic) pending.push('SYNTHETIC_CONTROL：测试控制与协议 fixture 不代表真实 Owner 接受或 Codex 体验。');
  const resultText = record.control_state === 'CANCELLED' ? '已取消；保留来源、执行和验证历史'
    : record.acceptance === 'ACCEPTED' ? (complete ? '当前成果已接受' : '历史曾接受；当前完整性未确认')
      : record.acceptance === 'REJECTED' ? '当前候选已拒绝；原历史保留'
        : complete ? '五份科学产物与结果回执已就绪，等待 Owner 查看接受'
          : workerActive ? '已有 worker 正在执行；Owner 控制保持可用'
            : record.grant !== null ? '等待原生 Codex 提案或当前工作完成' : '等待 Owner 核对批准';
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
