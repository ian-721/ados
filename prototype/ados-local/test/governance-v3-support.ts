import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { GovernanceCoordinator, type GovernanceCoordinatorOptions, type GovernanceModelServices } from '../src/coordinator/governance.js';
import { configuredDeepSeekBinding } from '../src/application/model-configuration.js';
import { DeepSeekProvider } from '../src/cognition/providers/deepseek.js';
import type { ApprovedTurnContext, PreparedProviderRequest, RecordedProviderResponse } from '../src/cognition/provider.js';
import { GovernedTaskApplication } from '../src/application/governed-task.js';
import { authenticateSyntheticController } from '../src/application/owner-context.js';
import { testRuntime } from './governance-support.js';

export const fixtureInput = () => ({ userRequest: '对公开测量数据做带截距线性校准。保留所有观测，给出拟合、残差和问题说明；不把拟合好解释为仪器合格。',
  inputPath: join(process.cwd(), 'fixtures/calibration/norris-calibration.csv'), binding: configuredDeepSeekBinding(),
  metadata: { x_label: 'NIST 测量', y_label: '客户仪器测量', x_unit: '来源未说明', y_unit: '来源未说明', source_note: 'NIST StRD Norris 公开实测数据，原 y x 转为 x,y。' } });
export function requestContext(request: PreparedProviderRequest): ApprovedTurnContext { return JSON.parse(JSON.parse(request.body).messages[1].content) as ApprovedTurnContext; }
export function fakeResponse(request: PreparedProviderRequest, turn?: unknown): RecordedProviderResponse {
  const context = requestContext(request);
  const content = turn ?? (context.turnKind === 'proposal' ? { kind: 'propose', operation_ref: context.task.operationRefs[0], reason: 'Use the approved OLS and preserve all rows.' }
    : { kind: 'explain', fact_refs: ['analysis.n', 'analysis.slope', 'analysis.R2'], text: 'SYNTHETIC MODEL FIXTURE: these verified results do not establish instrument conformity.' });
  const body = Buffer.from(JSON.stringify({ id: `fixture-${randomUUID()}`, model: 'deepseek-flash', choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: typeof content === 'string' ? content : JSON.stringify(content) } }], usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 } }));
  return { statusCode: 200, safeHeaders: {}, body, complete: true, receivedBytes: body.length, transportStatus: 'complete', startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
}
export function fakeServices(factory?: (request: PreparedProviderRequest, count: number, signal?: AbortSignal) => Promise<RecordedProviderResponse> | RecordedProviderResponse) {
  const sent: PreparedProviderRequest[] = [];
  const services: GovernanceModelServices = { provider: new DeepSeekProvider(), sourceKind: 'synthetic_test', credential: () => 'offline-fixture-never-network',
    transport: { send: async (request, _limits, options) => { sent.push(request); return factory ? factory(request, sent.length, options.signal) : fakeResponse(request); } } };
  return { services, sent };
}
export async function createV3Host(name: string, options: Partial<GovernanceCoordinatorOptions> = {}, fixture = fakeServices()) {
  const testHost = { synthetic: true as const, ...options.testHost };
  const host = new GovernanceCoordinator({ runtimeRoot: testRuntime(`v3-${name}`), ...options, testHost, modelServices: options.modelServices ?? fixture.services });
  const application = new GovernedTaskApplication(host), owner = authenticateSyntheticController(testHost);
  const record = await application.prepare(fixtureInput());
  const decide = (action: 'approve' | 'pause' | 'resume' | 'cancel' | 'accept' | 'reject') => application.applyOwnerDecision(owner, application.preview(record.delegation_id, action), 'SYNTHETIC_CONTROL regression, never real Owner acceptance');
  return { host, application, owner, record, decide, sent: fixture.sent };
}
