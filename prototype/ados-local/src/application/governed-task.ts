import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { EventStore } from '../storage/event-store.js';
import { GovernanceCoordinator, readGovernanceRecordStatus, type AnyGovernanceRecord } from '../coordinator/governance.js';
import type { CalibrationTaskInput } from '../compiler/calibration-task.js';
import { governanceCardDigestV3, governanceDecisionDigestV3, type GovernanceRecordV3, type GovernanceDecisionV3 } from '../governance/v3-types.js';
import { assertTrustedOwner, type TrustedOwnerContext } from './owner-context.js';
import type { CalibrationTaskInputV4 } from '../compiler/calibration-task-v4.js';
import { governanceCardDigestV4, governanceDecisionDigestV4, semanticContextDigestV4,
  type GovernanceRecordV4, type GovernanceDecisionV4, type ExternalIngressContext, type ExternalProposalArguments } from '../governance/v4-types.js';
import type { ExternalSubmission } from '../coordinator/governance.js';
import type { JsonObject } from '../types.js';

export type { ExternalIngressContext, ExternalProposalArguments, ExternalSubmission };
export type AgentTaskView = JsonObject;
export type AgentResultView = JsonObject;
export interface AgentTaskPort {
  readTask(): Promise<AgentTaskView>;
  submitProposal(identity: ExternalIngressContext, args: ExternalProposalArguments, signal: AbortSignal): Promise<ExternalSubmission>;
  readResult(): Promise<AgentResultView>;
}

export type TaskInput = CalibrationTaskInput;
export type StableActionId = 'approve' | 'pause' | 'continue' | 'cancel' | 'accept' | 'reject';
export interface DecisionPreview {
  readonly taskId: string; readonly actionId: StableActionId | 'resume';
  readonly decision: GovernanceDecisionV3 | GovernanceDecisionV4; readonly digest: string; readonly consequence: string;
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
  async prepareExternal(input: CalibrationTaskInputV4): Promise<GovernanceRecordV4> { return this.coordinator.createV4(input); }
  read(taskId: string): TaskProjection { return readGovernanceRecordStatus(this.packageRoot, taskId, this.runtimeRoot); }
  list(): readonly TaskProjection[] { return readTaskList(this.packageRoot, this.runtimeRoot); }
  preview(taskId: string, actionId: DecisionPreview['actionId']): DecisionPreview {
    const record = this.read(taskId);
    if (record.schema_version === 'governance-delegation/v0.4') return this.#previewExternal(record, actionId);
    if (record.schema_version !== 'governance-delegation/v0.3') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    if (actionId === 'continue') throw new Error('INVALID_INPUT:v3 uses its original continue path');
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
    if (this.coordinator.currentRecord().schema_version === 'governance-delegation/v0.4') {
      const record = this.coordinator.currentV4();
      assertTrustedOwner(owner, record.seed.synthetic, record.seed.owner_actor_id);
      const canonicalPreview = this.preview(record.delegation_id, bound.actionId);
      if (record.delegation_id !== bound.taskId || governanceDecisionDigestV4(bound.decision as GovernanceDecisionV4) !== bound.digest ||
          canonicalPreview.digest !== bound.digest || canonicalPreview.consequence !== bound.consequence) throw new Error('STALE_DECISION_PREVIEW');
      await this.coordinator.controlV4({ schema_version: 'governance-receipt/v0.4', receipt_id: `application:${randomUUID()}`, delegation_id: record.delegation_id,
        actor_id: owner.actorId, controller_id: owner.authentication === 'synthetic' ? 'synthetic-test-controller/v0.1' : 'local-owner-console/v0.1',
        authn_method: owner.authentication, decision: canonicalPreview.decision as GovernanceDecisionV4, decision_digest: bound.digest,
        issued_at: new Date().toISOString(), reason: `${owner.authentication === 'synthetic' ? 'SYNTHETIC_CONTROL ' : ''}${reason}` }, owner);
      return this.read(record.delegation_id);
    }
    const record = this.coordinator.currentV3();
    assertTrustedOwner(owner, record.seed.synthetic, record.seed.owner_actor_id);
    const canonicalPreview = this.preview(record.delegation_id, bound.actionId);
    if (record.delegation_id !== bound.taskId || governanceDecisionDigestV3(bound.decision as GovernanceDecisionV3) !== bound.digest ||
        canonicalPreview.digest !== bound.digest || canonicalPreview.consequence !== bound.consequence ||
        bound.decision.expected_revision !== record.revision || bound.decision.card_digest !== governanceCardDigestV3(record)) throw new Error('STALE_DECISION_PREVIEW');
    await this.coordinator.controlV3({ schema_version: 'governance-receipt/v0.3', receipt_id: `application:${randomUUID()}`, delegation_id: record.delegation_id,
      actor_id: owner.actorId, controller_id: owner.authentication === 'synthetic' ? 'synthetic-test-controller/v0.1' : 'local-owner-console/v0.1',
      authn_method: owner.authentication, decision: bound.decision as GovernanceDecisionV3, decision_digest: bound.digest, issued_at: new Date().toISOString(),
      reason: `${owner.authentication === 'synthetic' ? 'SYNTHETIC_CONTROL ' : ''}${reason}` }, owner);
    return this.read(record.delegation_id);
  }
  async continueTask(taskId: string, expectedRevision: number, expectedCardDigest: string): Promise<void> {
    const record = this.coordinator.currentV3();
    if (record.delegation_id !== taskId || record.revision !== expectedRevision || governanceCardDigestV3(record) !== expectedCardDigest) throw new Error('STALE_DECISION_PREVIEW');
    if (!record.grant || record.control_state !== 'OPEN') throw new Error('AUTHORITY_CLOSED');
    await this.coordinator.start();
  }
  #previewExternal(record: GovernanceRecordV4, actionId: DecisionPreview['actionId']): DecisionPreview {
    const action = ({ approve: 'APPROVE', pause: 'PAUSE', resume: 'RESUME', continue: 'CONTINUE', cancel: 'CANCEL', accept: 'ACCEPT', reject: 'REJECT' } as const)[actionId];
    const base = { expected_revision: record.revision, card_digest: governanceCardDigestV4(record) };
    let decision: GovernanceDecisionV4;
    if (action === 'ACCEPT' || action === 'REJECT') {
      if (!record.candidate) throw new Error('VERIFICATION_FAILED:complete candidate required');
      decision = { ...base, action, payload: { candidate_digest: record.candidate.digest, requirements_revision: record.requirements.revision } };
    } else if (action === 'CONTINUE') {
      const context = semanticContextDigestV4(record);
      const effect = record.effects.find(value => value.status === 'INTENT_RECORDED');
      const source = effect ? record.sources.find(value => record.proposal_links.some(link => link.effect_id === effect.effect_id && link.source_record_id === value.source_record_id))
        : record.sources.find(value => value.context.semantic_digest === context &&
          (JSON.parse(value.raw_payload) as ExternalProposalArguments).operation_ref === record.seed.external_access.operation_ref &&
          !record.proposal_links.some(link => link.source_record_id === value.source_record_id));
      decision = { ...base, action, payload: { source_record_id: source?.source_record_id ?? null, effect_id: effect?.effect_id ?? null, context_digest: context } };
    } else decision = { ...base, action, payload: {} };
    const consequence = { approve: '批准公开 Norris 快照的一次既有 OLS，许可 60 分钟；等待 Codex 提案，不启动 worker。',
      pause: '立即关闭新增准入；已启动的 worker 可完成，结果仍可读取。', resume: '恢复当前许可；不提交新提案，不自动派发 stored work。',
      continue: decision.action === 'CONTINUE' && (decision.payload.source_record_id || decision.payload.effect_id)
        ? '绑定当前卡片及指定已保存来源／intent，重新检查授权后继续首次派发；不生成提案。' : '恢复当前许可并等待 Codex 提案；不启动 worker。',
      cancel: '关闭任务准入并请求终止现有 worker，保留证据。', accept: '回读输入、实现绑定及五份科学产物后接受当前候选；Codex 文本不属于 verifier PASS。',
      reject: '拒绝当前候选并保留真实历史。' }[actionId];
    return { taskId: record.delegation_id, actionId, decision, digest: governanceDecisionDigestV4(decision), consequence };
  }
  /** Captures a single selected task; the HTTP adapter receives no Coordinator or Owner methods. */
  agentPort(taskId: string): AgentTaskPort {
    const assertTask = (): void => { if (this.coordinator.currentV4().delegation_id !== taskId) throw new Error('TASK_CAPABILITY_MISMATCH'); };
    assertTask();
    return Object.freeze({ readTask: async () => { assertTask(); return this.coordinator.readExternalTask(); },
      submitProposal: async (identity: ExternalIngressContext, args: ExternalProposalArguments, signal: AbortSignal) => { assertTask(); return this.coordinator.submitExternalProposal(identity, args, signal); },
      readResult: async () => { assertTask(); return this.coordinator.readExternalResult(); } });
  }
  closeAdmission(): void { this.coordinator.closeAdmission(); }
  async closeSession(): Promise<void> { await this.coordinator.close(); }
}
/** Listing and history do not construct a coordinator, acquire a lease or reconcile artifacts. */
export function readTaskList(packageRoot: string, runtimeRoot = join(packageRoot, '.ados-local/governance-v1')): readonly TaskProjection[] {
  const database = resolve(runtimeRoot, 'state.sqlite');
  if (!existsSync(database)) return [];
  const store = new EventStore(database, { storeKind: 'governance-v1', readonly: true, migrationsDirectory: join(packageRoot, 'migrations') });
  try { store.verifyEventChain(); store.verifyProjectionConsistency(); return store.listGovernanceRecords(); } finally { store.close(); }
}
