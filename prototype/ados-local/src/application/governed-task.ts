import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { EventStore } from '../storage/event-store.js';
import { GovernanceCoordinator, readGovernanceRecordStatus, type AnyGovernanceRecord } from '../coordinator/governance.js';
import type { CalibrationTaskInput } from '../compiler/calibration-task.js';
import { governanceCardDigestV3, governanceDecisionDigestV3, type GovernanceRecordV3, type GovernanceDecisionV3 } from '../governance/v3-types.js';
import { assertTrustedOwner, type TrustedOwnerContext } from './owner-context.js';

export type TaskInput = CalibrationTaskInput;
export type StableActionId = 'approve' | 'pause' | 'continue' | 'cancel' | 'accept' | 'reject';
export interface DecisionPreview {
  readonly taskId: string; readonly actionId: Exclude<StableActionId, 'continue'> | 'resume';
  readonly decision: GovernanceDecisionV3; readonly digest: string; readonly consequence: string;
}
export type TaskProjection = AnyGovernanceRecord;

/** A process-local application port over the existing coordinator; no copied lifecycle or store. */
export class GovernedTaskApplication {
  readonly packageRoot: string;
  readonly runtimeRoot: string;
  constructor(private readonly coordinator: GovernanceCoordinator) {
    this.packageRoot = coordinator.packageRoot; this.runtimeRoot = coordinator.runtimeRoot;
  }
  async prepare(input: TaskInput): Promise<GovernanceRecordV3> { return this.coordinator.createV3(input); }
  read(taskId: string): TaskProjection { return readGovernanceRecordStatus(this.packageRoot, taskId, this.runtimeRoot); }
  list(): readonly TaskProjection[] { return readTaskList(this.packageRoot, this.runtimeRoot); }
  preview(taskId: string, actionId: DecisionPreview['actionId']): DecisionPreview {
    const record = this.read(taskId);
    if (record.schema_version !== 'governance-delegation/v0.3') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    const action = ({ approve: 'APPROVE', pause: 'PAUSE', resume: 'RESUME', cancel: 'CANCEL', accept: 'ACCEPT', reject: 'REJECT' } as const)[actionId];
    if (!action) throw new Error('INVALID_INPUT:stable action');
    if ((action === 'ACCEPT' || action === 'REJECT') && !record.candidate) throw new Error('VERIFICATION_FAILED:complete candidate required');
    const decision = { action, expected_revision: record.revision, card_digest: governanceCardDigestV3(record),
      payload: action === 'ACCEPT' || action === 'REJECT' ? { candidate_digest: record.candidate!.digest, requirements_revision: record.requirements.revision } : {} } as GovernanceDecisionV3;
    const consequences = { approve: '批准快照上的一次 OLS 及指定模型最多 4 次发送；随后可开始。', pause: '立即停止新增模型发送和业务准入；已发出的请求及费用不能撤销。',
      resume: '恢复原有许可并重新检查；不增加额度。', cancel: '关闭任务准入并请求终止正在执行的本地 worker。', accept: '回读数值和模型证据后接受当前候选；不授权合并或发布。', reject: '拒绝当前候选，保留真实历史。' };
    return { taskId, actionId, decision, digest: governanceDecisionDigestV3(decision), consequence: consequences[actionId] };
  }
  async applyOwnerDecision(owner: TrustedOwnerContext, bound: DecisionPreview, reason = 'Explicit application decision'): Promise<TaskProjection> {
    const record = this.coordinator.currentV3();
    assertTrustedOwner(owner, record.seed.synthetic, record.seed.owner_actor_id);
    const canonicalPreview = this.preview(record.delegation_id, bound.actionId);
    if (record.delegation_id !== bound.taskId || governanceDecisionDigestV3(bound.decision) !== bound.digest ||
        canonicalPreview.digest !== bound.digest || canonicalPreview.consequence !== bound.consequence ||
        bound.decision.expected_revision !== record.revision || bound.decision.card_digest !== governanceCardDigestV3(record)) throw new Error('STALE_DECISION_PREVIEW');
    await this.coordinator.controlV3({ schema_version: 'governance-receipt/v0.3', receipt_id: `application:${randomUUID()}`, delegation_id: record.delegation_id,
      actor_id: owner.actorId, controller_id: owner.authentication === 'synthetic' ? 'synthetic-test-controller/v0.1' : 'local-owner-console/v0.1',
      authn_method: owner.authentication, decision: bound.decision, decision_digest: bound.digest, issued_at: new Date().toISOString(),
      reason: `${owner.authentication === 'synthetic' ? 'SYNTHETIC_CONTROL ' : ''}${reason}` }, owner);
    return this.read(record.delegation_id);
  }
  async continueTask(taskId: string, expectedRevision: number, expectedCardDigest: string): Promise<void> {
    const record = this.coordinator.currentV3();
    if (record.delegation_id !== taskId || record.revision !== expectedRevision || governanceCardDigestV3(record) !== expectedCardDigest) throw new Error('STALE_DECISION_PREVIEW');
    if (!record.grant || record.control_state !== 'OPEN') throw new Error('AUTHORITY_CLOSED');
    await this.coordinator.start();
  }
  async closeSession(): Promise<void> { await this.coordinator.close(); }
}
/** Listing and history do not construct a coordinator, acquire a lease or reconcile artifacts. */
export function readTaskList(packageRoot: string, runtimeRoot = join(packageRoot, '.ados-local/governance-v1')): readonly TaskProjection[] {
  const database = resolve(runtimeRoot, 'state.sqlite');
  if (!existsSync(database)) return [];
  const store = new EventStore(database, { storeKind: 'governance-v1', readonly: true, migrationsDirectory: join(packageRoot, 'migrations') });
  try { store.verifyEventChain(); store.verifyProjectionConsistency(); return store.listGovernanceRecords(); } finally { store.close(); }
}
