import { governanceEffectTerminal, governanceScopeMatches } from './storage-types.js';
import { governanceCardDigestV2, type GovernanceRecordV2, type RequirementCoverageV2 } from './v2-types.js';
import { coverageV2 } from './v2-coverage.js';
import { terminalSafeText, type GovernanceEffectView } from './view.js';
import type { JsonObject, JsonValue } from '../types.js';

export interface GovernanceV2View {
  readonly schema_version: 'governance-view/v0.2';
  readonly delegation_id: string;
  readonly goal: string;
  readonly delivery_title: string;
  readonly scenario: string;
  readonly profile_id: string;
  readonly generated_at: string;
  readonly observed_at: string;
  readonly control_state: string;
  readonly control_text: string;
  readonly execution_text: string;
  readonly result_text: string;
  readonly acceptance: string;
  readonly control_provenance: 'SYNTHETIC_CONTROL' | 'LOCAL_OWNER_CHANNEL';
  readonly revision: number;
  readonly requirements_revision: number;
  readonly plan_revision: number;
  readonly capabilities: readonly { operation_ref: string; resource: string; kind: string; method: string; verifier_ref: string; parameters: JsonObject }[];
  readonly permission_label: string;
  readonly permission: readonly string[];
  readonly requirements: readonly (RequirementCoverageV2 & { resource: string; required_artifact_kinds: readonly string[] })[];
  readonly plan: readonly string[];
  readonly plan_source: string;
  readonly sources: readonly { source_record_id: string; source_kind: string; proposer_ref: string; authenticated_subject: string; created_at: string; plan_revision: number; raw_payload_digest: string; raw_payload: string; effect_id: string | null; action_digest: string | null }[];
  readonly effects: readonly GovernanceEffectView[];
  readonly pending: readonly string[];
  readonly limits: readonly string[];
  readonly max_effects: number;
  readonly consumed: number;
  readonly expires_at: string | null;
  readonly candidate_digest: string | null;
  readonly card_digest: string;
  readonly available_actions: readonly string[];
  readonly technical: JsonObject;
}

/** One read model feeds both existing Owner surfaces; it cannot authorize work. */
export function buildGovernanceV2View(record: GovernanceRecordV2, generatedAt = new Date().toISOString()): GovernanceV2View {
  const capabilities = record.seed.capabilities;
  const resource = (ref: string): string => capabilities.find(operation => operation.operation_ref === ref)?.scope.resource ?? `不支持的操作 ${ref}`;
  const coverage = coverageV2(record);
  const effects = record.effects.map(effect => ({
    effect_id: effect.effect_id, resource: effect.action.resource, kind: effect.action.kind,
    status: effect.status, status_text: effect.status, cancel_status: effect.cancel_status, verification_status: effect.verification_status,
    applies_to_current_scope: record.current_scope.some(scope => governanceScopeMatches(scope, effect.action)),
    in_candidate: record.candidate?.effect_ids.includes(effect.effect_id) ?? false,
    observed_at: effect.observed_at, reason: effect.reason,
    summary: effect.evidence.summary !== null && typeof effect.evidence.summary === 'object' && !Array.isArray(effect.evidence.summary) ? effect.evidence.summary : {},
    artifacts: effect.artifacts,
  }));
  const unresolved = record.has_unknown || record.effects.some(effect => !governanceEffectTerminal(effect) || ['REQUESTED', 'UNKNOWN', 'FAILED'].includes(effect.cancel_status));
  // A committed reservation is still unresolved for delivery, but has not started an external
  // effect. Offering an explicit attempt does not replace the coordinator/store dispatch guards.
  const awaitingFirstDispatch = record.effects.filter(effect => effect.status === 'INTENT_RECORDED' &&
    effect.reservation === 'RESERVED' && effect.backend_identity === null && effect.cancel_status === 'NONE' &&
    effect.verification_status === 'NOT_CHECKED' && effect.artifacts.length === 0 && effect.observations.length === 0);
  const continuationBlocked = record.has_unknown || record.effects.some(effect =>
    (!governanceEffectTerminal(effect) && !awaitingFirstDispatch.includes(effect)) || ['REQUESTED', 'UNKNOWN', 'FAILED'].includes(effect.cancel_status));
  const eligible = record.candidate !== null && record.candidate.requirements_revision === record.requirements.revision &&
    coverage.length > 0 && coverage.every(item => item.status === 'COVERED') && !unresolved;
  const synthetic = record.seed.synthetic || record.receipts.some(receipt => receipt.authn_method === 'synthetic');
  const expired = record.grant !== null && Date.parse(generatedAt) >= record.grant.expires_at_ms;
  const active = record.effects.filter(effect => !governanceEffectTerminal(effect));
  const pending: string[] = [];
  if (record.grant === null && record.control_state === 'OPEN') pending.push('尚未批准。approve 绑定当前卡片，批准后只推进当前计划；许可内未计划的操作不会自动补做。');
  for (const item of coverage.filter(item => item.status === 'MISSING')) pending.push(`缺件 ${resource(item.operation_ref)}：${item.reason}。交付要求仍保留。`);
  if (record.control_state === 'PAUSED') pending.push('已暂停新增业务；当前已准入工作可完成。resume 会重新检查原许可和未决效果。');
  if (record.control_state === 'CANCELLED') pending.push('委托已取消；保留全部历史和处置义务，不能接受为完整交付。');
  if (unresolved) pending.push(awaitingFirstDispatch.length && !continuationBlocked
    ? '已有已准入但从未派发的动作；尚不能接受完整候选。可显式尝试恢复首次派发，当前计划、权限、额度、lease 与全局状态仍须重新检查；打开或重放只观察，不自动派发。'
    : '仍有活动、UNKNOWN 或未结取消义务，不能生成或接受完整候选；重新打开任务只观察，不重发。');
  if (expired) pending.push('新增业务许可已到期，不会自动续期。此前合法产物仍可按当前要求检查。');
  if (record.current_max_effects < record.consumed) pending.push('额度上限低于既有消耗；历史消耗不退款。');
  if (record.effects.some(effect => effect.status === 'FAILED' || effect.verification_status === 'FAIL')) pending.push('存在执行或验证失败的历史尝试；其记录保留在下方，不按成功覆盖。');
  if (record.acceptance === 'ACCEPTED' && !eligible) pending.push('历史接受记录保留，但当前产物已失效或未确认，历史接受不能证明当前交付有效。');
  if (record.acceptance === 'REJECTED') pending.push('当前候选已拒绝；拒绝不扩大许可，也不自动重跑。');
  if (eligible && record.control_state !== 'CANCELLED' && record.acceptance === 'OWNER_ACCEPTANCE_PENDING') pending.push('候选已齐备；Owner 查看真实产物后决定 accept 或 reject。');
  if (synthetic) pending.push('SYNTHETIC_CONTROL：测试控制不是 Owner 体验或验收。');
  if (record.acceptance === 'ACCEPTED' && eligible) pending.push('本任务成果已接受，业务已关闭。可查看历史成果或开始新任务。');
  if (pending.length === 0) pending.push('没有新的待决请求。');
  const available = ['inspect', 'quit'];
  if (!['CANCELLED', 'ACCEPTED'].includes(record.control_state)) {
    available.push('cancel', 'restrict quota <次数>', 'require <资源列表>', 'change <资源列表>', 'plan <资源列表>');
    if (record.current_scope.some(scope => scope.resource === 'B')) available.push('restrict B');
    if (record.grant === null && record.control_state === 'OPEN') available.push('approve');
    if (record.grant !== null && record.control_state === 'OPEN') { available.push('pause'); if (!expired && !continuationBlocked) available.push('continue'); }
    if (record.control_state === 'PAUSED' && !expired && !continuationBlocked) available.push('resume');
    if (eligible && record.acceptance === 'OWNER_ACCEPTANCE_PENDING') available.push('accept', 'reject <原因>');
  }
  const controls: Record<string, string> = { OPEN: record.grant === null ? '等待明确批准' : expired ? '新增业务许可已到期' : '已批准；新增动作仍须逐次准入', PAUSED: '已暂停新业务', CANCELLED: '已取消，业务关闭', ACCEPTED: eligible ? '本任务成果已接受，业务已关闭' : '业务已关闭；历史接受不证明当前交付有效' };
  const signal = record.seed.profile_id === 'local-signal-analysis/v0.1';
  return {
    schema_version: 'governance-view/v0.2', delegation_id: record.delegation_id, goal: record.seed.goal, scenario: record.seed.scenario,
    delivery_title: signal ? `${coverage.map(item => resource(item.operation_ref)).join('、')} 的拟合结果与图表` : '加法修复与独立测试结果',
    profile_id: record.seed.profile_id, generated_at: generatedAt, observed_at: record.updated_at, control_state: record.control_state,
    control_text: controls[record.control_state] ?? '未知控制状态',
    execution_text: record.has_unknown ? '有未知效果，禁止盲目重试' : active.length ? `${active.length} 项准入或执行尚未结束` : `${effects.length} 项历史效果，当前无运行中 worker`,
    result_text: record.acceptance === 'ACCEPTED' ? (eligible ? (synthetic ? '测试模拟接受；不是 Owner 验收' : 'Owner 已接受当前候选') : '历史曾接受；当前候选已失效或未确认') : record.control_state === 'CANCELLED' ? '仅保留历史，不能接受完整交付' : record.acceptance === 'REJECTED' ? '当前候选已拒绝' : eligible ? 'CANDIDATE_READY_FOR_OWNER_REVIEW' : '要求未齐备或存在未决义务',
    acceptance: record.acceptance, control_provenance: synthetic ? 'SYNTHETIC_CONTROL' : 'LOCAL_OWNER_CHANNEL',
    revision: record.revision, requirements_revision: record.requirements.revision, plan_revision: record.plan.revision,
    capabilities: capabilities.map(operation => ({ operation_ref: operation.operation_ref, resource: operation.scope.resource, kind: operation.scope.kind, method: operation.scope.method, verifier_ref: operation.verifier_ref, parameters: operation.parameters })),
    permission_label: record.grant === null ? '请求许可 · 尚未批准' : '记录中的许可范围 · 不代表当前可执行',
    permission: record.current_scope.map(scope => scope.resource),
    requirements: coverage.map(item => ({ ...item, resource: resource(item.operation_ref), required_artifact_kinds: record.requirements.items.find(requirement => requirement.requirement_id === item.requirement_id)!.required_artifact_kinds })),
    plan: record.plan.operation_refs.map(resource), plan_source: record.plan.source_ref,
    sources: record.sources.map(source => { const link = record.proposal_links.find(item => item.source_record_id === source.source_record_id); return { source_record_id: source.source_record_id, source_kind: source.source_kind, proposer_ref: source.proposer_ref, authenticated_subject: source.authenticated_subject, created_at: source.created_at, plan_revision: source.plan_revision, raw_payload: source.raw_payload, raw_payload_digest: source.raw_payload_digest, effect_id: link?.effect_id ?? null, action_digest: link?.action_digest ?? null }; }),
    effects, pending, limits: [
      `最多 ${record.current_max_effects} 次逻辑效果；已消耗或预留 ${record.consumed} 次，不表示金钱或 CPU 上限。`,
      '能力固定；计划不增加许可，收紧许可不免除交付要求，修改要求也不增发许可。',
      '权限收紧只禁止新增相应动作；合法历史成果能否覆盖要求由固定输入、方法和独立验证决定。',
      ...(signal ? ['固定合成演示数据：A/B 共用整个 CSV；所有十行均被读取校验。只拟合 A 仍读取 B 数据；原输入不改写。'] : ['在受管目录创建无 remote 的一次性 Git fixture；仅固定修改 src/add.mjs，独立测试不可改写。这是固定补丁，不是模型生成代码。']),
      '只有 builtin_template；synthetic_test 仅限测试宿主。未集成真实模型，不进行业务网络调用。',
      '本地 OS 用户与受信宿主边界；不防同 UID 恶意代码。',
    ],
    max_effects: record.current_max_effects, consumed: record.consumed, expires_at: record.grant === null ? null : new Date(record.grant.expires_at_ms).toISOString(),
    candidate_digest: record.candidate?.digest ?? null, card_digest: governanceCardDigestV2(record), available_actions: available,
    technical: { profile_digest: record.seed.profile_digest, pinned_digest: record.seed.pinned_digest, inputs: record.seed.inputs, requirements: record.requirements as unknown as JsonValue, plan: record.plan as unknown as JsonValue, candidate: record.candidate as unknown as JsonValue, receipts: record.receipts as unknown as JsonValue, ledger_seq: record.last_event_seq, ledger_hash: record.last_event_hash },
  };
}

export function effectResultSummary(effect: GovernanceEffectView): string {
  const s = effect.summary;
  if (effect.kind === 'signal.fit') return ['n', 'a', 'b', 'SSE'].filter(key => typeof s[key] === 'number').map(key => `${key}=${s[key]}`).join('，') || '尚无可核验数值';
  return [typeof s.patch === 'string' ? `修复 ${s.patch}` : '', typeof s.independent_tests === 'number' ? `${s.independent_tests} 项独立测试` : '', typeof s.test_status === 'string' ? s.test_status : ''].filter(Boolean).join(' · ') || '尚无可核验结果';
}

/** Daily feedback is deliberately short; inspect retains the complete read model. */
export function renderGovernanceV2Brief(view: GovernanceV2View): string {
  const safe = terminalSafeText;
  return ['', `ADOS · ${safe(view.delivery_title)}`, `${safe(view.control_text)} | ${safe(view.execution_text)}`,
    `成果：${safe(view.result_text === 'CANDIDATE_READY_FOR_OWNER_REVIEW' ? '已齐备，请查看成果后决定是否接受' : view.result_text)} · ${safe(view.acceptance)}`,
    `交付：${view.requirements.map(item => `${safe(item.resource)} ${item.status === 'COVERED' ? '已覆盖' : '缺件'}`).join('；')}`,
    ...view.effects.filter(effect => effect.in_candidate).map(effect => `${safe(effect.resource)}：${safe(effectResultSummary(effect))} · 独立检查 ${safe(effect.verification_status)}`),
    ...view.pending.filter(item => !item.startsWith('候选已齐备') && !item.startsWith('尚未批准') && !item.startsWith('本任务成果已接受')).map(item => `提示：${safe(item)}`), ''].join('\n');
}

export function renderGovernanceV2Console(view: GovernanceV2View): string {
  const safe = terminalSafeText;
  return [
    '', 'ADOS · 独立交付要求与统一行动提案 v0.2', `委托 ${safe(view.delegation_id)} · ${safe(view.control_provenance)}`,
    `控制：${safe(view.control_text)} | 执行：${safe(view.execution_text)}`, `结果：${safe(view.result_text)} | 接受：${safe(view.acceptance)}`,
    `目标：${safe(view.goal)}`, '能力：', ...view.capabilities.map(item => `  - ${safe(item.resource)} · ${safe(item.kind)} · ${safe(item.method)}`),
    `${safe(view.permission_label)}：${view.permission.map(safe).join('、') || '空；不新增动作'}`,
    `计划 v${view.plan_revision}：${view.plan.map(safe).join(' → ') || '空；不自动补做'}（${safe(view.plan_source)}）`,
    `必交要求 v${view.requirements_revision}：`, ...view.requirements.map(item => `  - ${safe(item.resource)}：${item.status === 'COVERED' ? '已覆盖' : '缺件'} · ${safe(item.required_artifact_kinds.join('、'))} · ${safe(item.reason)}`),
    '提案来源：', ...(view.sources.length ? view.sources.map(source => `  - ${safe(source.source_kind)} · ${safe(source.source_record_id)} · plan v${source.plan_revision} → ${safe(source.effect_id ?? '尚未接纳，无业务效果')}`) : ['  尚无已保存提案；首次推进时由 builtin_template 提出。']),
    '限制：', ...view.limits.map(item => `  - ${safe(item)}`), `许可到期：${safe(view.expires_at ?? '批准后 60 分钟')}`,
    '待决与缺件：', ...view.pending.map(item => `  - ${safe(item)}`), '全部实际尝试与产物：',
    ...view.effects.map(effect => `  ${safe(effect.resource)}：${safe(effect.status)} / 验证 ${safe(effect.verification_status)} / 取消 ${safe(effect.cancel_status)}${effect.in_candidate ? ' · 覆盖当前候选' : ' · 历史尝试'}${effect.applies_to_current_scope ? '' : ' · 当前禁止新增该动作'} · ${safe(JSON.stringify(effect.summary))}`),
    '变更先显示完整差异，confirm 才生效；许可、要求、计划各自独立。',
    `版本：控制 ${view.revision} / 要求 ${view.requirements_revision} / 计划 ${view.plan_revision}`,
    `卡片 digest ${safe(view.card_digest)}`, `候选 digest ${safe(view.candidate_digest ?? '尚无候选')}`,
    `观察 ${safe(view.observed_at)}；快照 ${safe(view.generated_at)}`, `可用命令：${view.available_actions.map(safe).join(' | ')}`, '',
  ].join('\n');
}
