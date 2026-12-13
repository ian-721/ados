import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { GovernanceCoordinator, type GovernanceCoordinatorOptions } from '../src/coordinator/governance.js';
import { GovernedTaskApplication, type StableActionId } from '../src/application/governed-task.js';
import { authenticateSyntheticController } from '../src/application/owner-context.js';
import { EXTERNAL_ADAPTER_V4, semanticContextDigestV4, type ExternalIngressContext, type ExternalProposalArguments } from '../src/governance/v4-types.js';
import { testRuntime } from './governance-support.js';

export const fixtureInputV4 = () => ({ userRequest: '校准公开 Norris 数据；保留全部观测，解释拟合和限制，不作仪器合格判定。',
  inputPath: join(process.cwd(), 'fixtures/calibration/norris-calibration.csv'),
  metadata: { x_label: 'NIST 测量', y_label: '客户仪器测量', x_unit: '来源未说明', y_unit: '来源未说明', source_note: 'NIST StRD Norris 公开实测数据，原 y x 转为 x,y。' } });
export function nativeIdentity(overrides: Partial<ExternalIngressContext> = {}): ExternalIngressContext {
  return { activation_id: 'synthetic-activation', adapter_ref: EXTERNAL_ADAPTER_V4, native_call_id: `call-${randomUUID()}`,
    native_thread_id: 'fixture-thread', native_session_id: null, protocol_request_id: 1, received_metadata: {}, ...overrides };
}
export function proposalArgs(host: GovernanceCoordinator): ExternalProposalArguments {
  const record = host.currentV4();
  return { operation_ref: record.seed.external_access.operation_ref, expected_revision: record.revision, context_digest: semanticContextDigestV4(record), reason: 'SYNTHETIC offline protocol regression' };
}
export async function until(predicate: () => boolean, label = 'condition', timeout = 15000): Promise<void> {
  const deadline = Date.now() + timeout;
  while (!predicate()) { assert.ok(Date.now() < deadline, `Timed out waiting for ${label}`); await new Promise(resolveWait => setTimeout(resolveWait, 10)); }
}
export async function createV4Host(name: string, options: Partial<GovernanceCoordinatorOptions> = {}) {
  const testHost = { synthetic: true as const, ...options.testHost };
  const host = new GovernanceCoordinator({ runtimeRoot: testRuntime(`v4-${name}`), ...options, testHost });
  const application = new GovernedTaskApplication(host), owner = authenticateSyntheticController(testHost);
  const record = await application.prepareExternal(fixtureInputV4());
  const decide = (action: StableActionId | 'resume') => application.applyOwnerDecision(owner, application.preview(record.delegation_id, action), 'SYNTHETIC_CONTROL regression; never real Owner acceptance');
  const port = application.agentPort(record.delegation_id);
  const submit = (identity = nativeIdentity(), args = proposalArgs(host), signal = new AbortController().signal) => port.submitProposal(identity, args, signal);
  return { host, application, owner, record, decide, port, submit };
}
