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

export function renderConsoleDecisionV2(record: GovernanceRecordV2, decision: GovernanceDecisionV2): string {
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
    `决定 digest：${governanceDecisionDigestV2(decision)}`,
    '绑定的完整决定对象：', ...JSON.stringify(decision, null, 2).split('\n'),
    '输入 confirm 应用这份决定；输入 discard 放弃。状态改变时本预览失效。',
  ];
  return lines.map(terminalSafeText).join('\n');
}

export function makeOwnerReceiptV2(record: GovernanceRecordV2, decision: GovernanceDecisionV2, reason: string): GovernanceReceiptV2 {
  if (process.stdin.isTTY !== true || process.stdout.isTTY !== true) throw new Error('OWNER_CHANNEL_REQUIRED:需要本地真实交互终端');
  if (record.seed.synthetic) throw new Error('OWNER_CHANNEL_REQUIRED:测试记录不能用真实 Owner 通道控制');
  return { schema_version: 'governance-receipt/v0.2', receipt_id: `owner-console-${randomUUID()}`, delegation_id: record.delegation_id,
    actor_id: `local-owner:${userInfo().username}`, controller_id: 'local-owner-console/v0.1', authn_method: 'os_user_presence',
    decision, decision_digest: governanceDecisionDigestV2(decision), issued_at: new Date().toISOString(), reason };
}
