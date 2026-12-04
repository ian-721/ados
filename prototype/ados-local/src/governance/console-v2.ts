import { randomUUID } from 'node:crypto';
import { userInfo } from 'node:os';
import { requirementsForOperationsV2, selectOperationsV2 } from '../profiles/governance-operations-v2.js';
import { governanceCardDigestV2, governanceDecisionDigestV2, type GovernanceDecisionV2, type GovernanceRecordV2, type GovernanceReceiptV2 } from './v2-types.js';
import { terminalSafeText } from './view.js';

export function parseResourceSelection(text: string, available: readonly string[], allowEmpty = false): readonly string[] {
  if (allowEmpty && text === '-') return [];
  const resources = text.split(',').map(item => item.trim());
  if (resources.length === 0 || resources.some(item => !available.includes(item)) || new Set(resources).size !== resources.length) {
    throw new Error(`INVALID_INPUT:选择 ${available.join(',')} 中不重复的资源，用逗号分隔${allowEmpty ? '；- 表示空计划' : ''}。`);
  }
  return resources;
}

export function displayedV2DecisionIsCurrent(displayed: GovernanceRecordV2 | null, current: GovernanceRecordV2): boolean {
  return displayed !== null && displayed.delegation_id === current.delegation_id && displayed.revision === current.revision &&
    governanceCardDigestV2(displayed) === governanceCardDigestV2(current);
}

export function assertCurrentV2Preview(displayed: GovernanceRecordV2, current: GovernanceRecordV2): void {
  if (!displayedV2DecisionIsCurrent(displayed, current)) throw new Error('STALE_REVISION:状态已变化，原预览失效；请重新输入变更命令');
}

/** The full decision displayed here is the exact object put into the Owner receipt. */
export function prepareConsoleDecisionV2(record: GovernanceRecordV2, command: string, rest: string): GovernanceDecisionV2 {
  const base = { expected_revision: record.revision, card_digest: governanceCardDigestV2(record) };
  if (['approve', 'pause', 'resume', 'cancel'].includes(command)) {
    if (rest !== '') throw new Error('INVALID_INPUT:此命令不接受额外参数');
    return { ...base, action: command.toUpperCase() as 'APPROVE' | 'PAUSE' | 'RESUME' | 'CANCEL', payload: {} };
  }
  if (command === 'accept' || command === 'reject') {
    if (record.candidate === null) throw new Error('VERIFICATION_FAILED:尚无当前候选');
    if (command === 'reject' && rest === '') throw new Error('INVALID_INPUT:reject 需要原因');
    if (command === 'accept' && rest !== '') throw new Error('INVALID_INPUT:accept 不接受额外参数');
    return { ...base, action: command === 'accept' ? 'ACCEPT' : 'REJECT', payload: { candidate_digest: record.candidate.digest, requirements_revision: record.requirements.revision } };
  }
  if (command === 'restrict') {
    if (rest === 'B') {
      if (!record.current_scope.some(scope => scope.resource === 'B')) throw new Error('SCOPE_MISMATCH:当前许可没有 B');
      return { ...base, action: 'RESTRICT_PERMISSION', payload: { permission: { allowed_actions: record.current_scope.filter(scope => scope.resource !== 'B'), max_effects: record.current_max_effects } } };
    }
    const quota = /^quota (0|[1-9]\d*)$/.exec(rest);
    if (quota === null) throw new Error('INVALID_INPUT:使用 restrict B 或 restrict quota <次数>');
    const maximum = Number(quota[1]);
    if (!Number.isSafeInteger(maximum) || maximum > record.current_max_effects) throw new Error('SCOPE_MISMATCH:只能降低效果额度');
    return { ...base, action: 'RESTRICT_PERMISSION', payload: { permission: { allowed_actions: record.current_scope, max_effects: maximum } } };
  }
  if (command === 'require' || command === 'change') {
    const resources = parseResourceSelection(rest, record.seed.capabilities.map(operation => operation.scope.resource));
    const requirements = requirementsForOperationsV2(selectOperationsV2(record.seed.capabilities, resources), record.requirements.revision + 1);
    return command === 'require'
      ? { ...base, action: 'REVISE_REQUIREMENTS', payload: { requirements } }
      : { ...base, action: 'APPLY_CHANGE', payload: { requirements, permission: { allowed_actions: record.current_scope.filter(scope => resources.includes(scope.resource)), max_effects: record.current_max_effects } } };
  }
  throw new Error('INVALID_INPUT:未知命令；输入 inspect 查看当前可用操作');
}

export function renderConsoleDecisionV2(record: GovernanceRecordV2, decision: GovernanceDecisionV2, details = true): string {
  const resource = (ref: string): string => record.seed.capabilities.find(operation => operation.operation_ref === ref)?.scope.resource ?? ref;
  const permission = 'permission' in decision.payload ? decision.payload.permission : null;
  const requirements = 'requirements' in decision.payload ? decision.payload.requirements : null;
  const lines = [
    `完整决定预览：${decision.action}`,
    `许可：${record.current_scope.map(scope => scope.resource).join(',') || '空'} → ${permission ? permission.allowed_actions.map(scope => scope.resource).join(',') || '空' : '不变'}`,
    `额度：${record.current_max_effects} → ${permission?.max_effects ?? '不变'}；已耗/预留 ${record.consumed} 保留`,
    `要求 v${record.requirements.revision}：${record.requirements.items.map(item => resource(item.operation_ref)).join(',')} → ${requirements ? `v${requirements.revision} ${requirements.items.map(item => resource(item.operation_ref)).join(',')}` : '不变'}`,
    `计划 v${record.plan.revision}：不变。所有历史效果、消耗和未结处置义务保留。`,
    ...(permission ? ['权限收紧只阻止新增对应动作；受影响在途动作须另行观察取消结果。'] : []),
    ...(requirements && !permission ? ['仅修改要求不会自动取消合法在途动作，也不会增加许可。'] : []),
    ...(details ? [`决定 digest：${governanceDecisionDigestV2(decision)}`, '绑定的完整决定对象：', ...JSON.stringify(decision, null, 2).split('\n')] : ['输入 inspect 可查看绑定的完整决定对象。']),
    '输入 confirm 应用这份决定；输入 discard 放弃。状态改变时本预览失效。',
  ];
  return lines.map(terminalSafeText).join('\n');
}

export function renderApprovalV2(record: GovernanceRecordV2, outputRoot: string): string {
  const resource = (ref: string): string => record.seed.capabilities.find(item => item.operation_ref === ref)!.scope.resource;
  const signal = record.seed.profile_id === 'local-signal-analysis/v0.1';
  const params = record.seed.capabilities[0]!.parameters;
  return ['\n请核对本次方案与权限（尚未批准）',
    `交付：${record.requirements.items.map(item => resource(item.operation_ref)).join('、')} ${signal ? '的拟合数值、图表与检查结果' : '固定修复、实际 diff 与独立测试记录'}`,
    `建议步骤：${record.plan.operation_refs.map(resource).join(' → ') || '空计划；批准也不自动补做'}`,
    `请求操作：${record.current_scope.map(scope => scope.resource).join('、')}；许可、要求与计划各自独立。`,
    signal ? '输入：固定合成演示数据；即使仅拟合 A，仍读取并校验整个 A/B CSV（十行）；原输入不改写。' : '准备：创建无 remote 的一次性 Git fixture；固定修改 src/add.mjs，独立测试不可改写；不是模型生成代码。',
    signal ? `固定方法：OLS 线性拟合（含截距）；每组 ${params.observations_per_resource} 个观测，容差 ${params.tolerance}。` : `固定补丁：${params.before} → ${params.after}；测试：${Array.isArray(params.tests) ? params.tests.join('、') : ''}。`,
    `独立检查：${String(record.seed.inputs.verification_description)}`,
    `写入：${outputRoot} 下的本任务受管目录；${String(record.seed.inputs.setup_description)}`,
    `额度：最多 ${record.current_max_effects} 次逻辑效果（已耗／预留 ${record.consumed}）；有效期：批准后 60 分钟，不自动续期。`,
    '批准并开始会立即执行所示计划；暂停关闭新增业务但当前 worker 可完成，取消会请求终止。',
    '固定模板；没有真实模型接入，不进行业务网络调用。本地受信宿主／同 OS 用户边界，不防同 UID 恶意代码。',
    '回车、调整、查看或返回都不是批准或接受。', ''].map(line => line === '' || line === '\n请核对本次方案与权限（尚未批准）' ? line : terminalSafeText(line)).join('\n');
}

export function makeOwnerReceiptV2(record: GovernanceRecordV2, decision: GovernanceDecisionV2, reason: string): GovernanceReceiptV2 {
  if (process.stdin.isTTY !== true || process.stdout.isTTY !== true) throw new Error('OWNER_CHANNEL_REQUIRED:需要本地真实交互终端');
  if (record.seed.synthetic) throw new Error('OWNER_CHANNEL_REQUIRED:测试记录不能用真实 Owner 通道控制');
  return { schema_version: 'governance-receipt/v0.2', receipt_id: `owner-console-${randomUUID()}`, delegation_id: record.delegation_id,
    actor_id: `local-owner:${userInfo().username}`, controller_id: 'local-owner-console/v0.1', authn_method: 'os_user_presence',
    decision, decision_digest: governanceDecisionDigestV2(decision), issued_at: new Date().toISOString(), reason };
}
