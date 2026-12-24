import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, openSync, fstatSync, readSync, closeSync } from 'node:fs';
import { join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { userInfo } from 'node:os';
import { spawn, type ChildProcess } from 'node:child_process';
import { EventStore } from '../storage/event-store.js';
import { canonicalJson, hashCanonical, sha256Text } from '../canonical/index.js';
import type { JsonObject, JsonValue } from '../types.js';
import type { GovernanceAction, GovernanceActionScope } from '../authority/governance.js';
import {
  governanceCardDigest, governanceCandidateDigest, governanceCandidateSummary, governanceCandidateArtifacts,
  governanceScopeMatches, governanceEffectTerminal,
  type GovernanceRecord, type GovernanceSeed, type GovernanceLease, type GovernanceReceipt,
  type GovernanceRestriction, type GovernanceEffect, type GovernanceObservation, type GovernanceDecisionAction,
  type GovernanceAdmission,
} from '../governance/storage-types.js';
import { planProfile, workerEntryPath, assertLocalPath, type GovernanceWorkerRequest } from '../profiles/governance-profiles.js';
import { setupProfile, localProcessEnvironment } from '../profiles/governance-software.js';
import { verifyProfile } from '../verifiers/governance-profiles.js';
import { writeGovernanceReport } from '../evidence/governance-report.js';
import { writeGovernanceV2Report } from '../evidence/governance-v2-report.js';
import { planProfileV2 } from '../profiles/governance-operations-v2.js';
import { makeBuiltinProposalSourceV2 } from '../proposals/builtin-v2.js';
import { buildCandidateV2 } from '../governance/v2-coverage.js';
import { governanceCardDigestV2, governanceDecisionDigestV2, V2_TRUSTED_MODULE_PATHS, PHASE1_CONTRACT_V2,
  type GovernanceRecordV2, type GovernanceSeedV2, type GovernanceReceiptV2,
  type ProposalSourceV2, type GovernanceDecisionV2 } from '../governance/v2-types.js';

import { type GovernanceRecordV3, type GovernanceReceiptV3, type ModelCallV3, type ModelResponseV3,
  governanceCardDigestV3, governanceDecisionDigestV3, modelContextIdentityV3, modelSendCountV3, scientificObservationDigestV3 } from '../governance/v3-types.js';
import { buildCandidateV3 } from '../governance/v3-coverage.js';
import { prepareCalibrationSeed, phase2Binding, type CalibrationTaskInput } from '../compiler/calibration-task.js';
import { CALIBRATION_PROFILE, CALIBRATION_METHOD, CALIBRATION_RESOURCE, calibrationOperation, calibrationWorkerEntryPath,
  validateBoundCalibrationInput, type CalibrationWorkerRequest, type CalibrationMetadata, type CalibrationInputSummary, type CalibrationAnalysis } from '../profiles/calibration/index.js';
import { verifyCalibration } from '../verifiers/calibration.js';
import { buildApprovedTurnContext } from '../cognition/context.js';
import { savePreparedRequest, saveRecordedResponse } from '../cognition/transport.js';
import { validateTurnReferences } from '../cognition/turn-wire.js';
import type { CognitiveProvider, ProviderTransport, PreparedProviderRequest, ApprovedTurnContext, ModelFact } from '../cognition/provider.js';
import { assertTrustedOwner, type TrustedOwnerContext } from '../application/owner-context.js';
import { writeGovernanceV3Report } from '../evidence/governance-v3-report.js';
import { type GovernanceRecordV4, type GovernanceReceiptV4, type ExternalSourceV4, type ExternalIngressContext,
  type ExternalProposalArguments, governanceCardDigestV4, governanceDecisionDigestV4, semanticContextDigestV4, nativeInvocationKeyV4 } from '../governance/v4-types.js';
import { buildGovernanceV4View, workerStartedV4 } from '../governance/v4-view.js';
import { buildCandidateV4 } from '../governance/v4-coverage.js';
import { prepareCalibrationSeedV4, phase3Binding, type CalibrationTaskInputV4 } from '../compiler/calibration-task-v4.js';
import { writeGovernanceV4Report } from '../evidence/governance-v4-report.js';

export type AnyGovernanceRecord = GovernanceRecord | GovernanceRecordV2 | GovernanceRecordV3 | GovernanceRecordV4;
export type ExternalStatus = 'awaiting_owner' | 'awaiting_proposal' | 'rejected' | 'admitted' | 'running' | 'succeeded' | 'failed' | 'unknown' | 'recovery_required';
export interface ExternalSubmission {
  readonly status: ExternalStatus; readonly reason_code: string;
  readonly source_ref: string | null; readonly effect_ref: string | null;
}
export type AnyWorkerRequest = GovernanceWorkerRequest | CalibrationWorkerRequest;
export interface GovernanceModelServices {
  readonly provider: CognitiveProvider;
  readonly transport: ProviderTransport;
  readonly credential: () => string;
  readonly sourceKind: 'model_api' | 'synthetic_test';
  /** Explicit test-host hook for bounded live validation; no second runtime ledger. */
  readonly beforeSend?: () => void;
}
export interface GovernanceSelectionV2 {
  readonly permissionResources?: readonly string[];
  readonly requirementResources?: readonly string[];
  readonly planResources?: readonly string[];
}

const CONTRACT_DIGEST = 'sha256:fb2aed68fe799ba06eb4124f80bae67a4cb871bd88e33ec23b124e2f82503ab2';
const BASE = '5df39ec34ee1395c2d95776537fef577bb7c6569';
export const safeGovernanceName = (id: string): string => id.replace(/[^A-Za-z0-9_-]/g, '_');
const json = (value: unknown): JsonValue => value as JsonValue;
const message = (error: unknown): string => error instanceof Error ? error.message : 'UNKNOWN_FAILURE';
export function terminalSafe(value: string): string {
  return value.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, ch => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/** Only the trusted test host can inject this object; never accepted by the CLI, worker or environment. */
export interface GovernanceTestHost {
  readonly synthetic: true;
  readonly now?: () => string;
  readonly checkpoint?: (request: AnyWorkerRequest) => boolean;
  readonly onCheckpoint?: (request: AnyWorkerRequest, release: () => void) => void;
  readonly requestTermination?: (child: ChildProcess) => boolean;
  readonly cancelWaitMs?: number;
  readonly afterSetup?: (request: AnyWorkerRequest, coordinator: GovernanceCoordinator) => void;
  readonly afterWorkerClosed?: (request: AnyWorkerRequest) => void | Promise<void>;
  readonly afterObservation?: (effect: GovernanceEffect, coordinator: GovernanceCoordinator) => void | Promise<void>;
  readonly afterModelRecorded?: (call: ModelCallV3) => void;
  readonly afterExternalSource?: (source: ExternalSourceV4, coordinator: GovernanceCoordinator) => void | Promise<void>;
  readonly afterExternalAdmission?: (effect: GovernanceEffect, coordinator: GovernanceCoordinator) => void | Promise<void>;
}
export interface GovernanceCoordinatorOptions {
  readonly packageRoot?: string;
  readonly runtimeRoot?: string;
  readonly testHost?: GovernanceTestHost;
  readonly modelServices?: GovernanceModelServices;
}
interface ActiveWorker { child: ChildProcess; effectId: string; request: AnyWorkerRequest; done: Promise<void>; release: () => void }

export function readGovernanceStatus(packageRoot: string, id: string, runtimeRoot = join(packageRoot, '.ados-local/governance-v1')): GovernanceRecord {
  const store = new EventStore(join(runtimeRoot, 'state.sqlite'), { storeKind: 'governance-v1', readonly: true, migrationsDirectory: join(packageRoot, 'migrations') });
  try { store.verifyEventChain(); store.verifyProjectionConsistency(); return store.getGovernance(id); }
  finally { store.close(); }
}
export function readGovernanceRecordStatus(packageRoot: string, id: string, runtimeRoot = join(packageRoot, '.ados-local/governance-v1')): AnyGovernanceRecord {
  const store = new EventStore(join(runtimeRoot, 'state.sqlite'), { storeKind: 'governance-v1', readonly: true, migrationsDirectory: join(packageRoot, 'migrations') });
  try { store.verifyEventChain(); store.verifyProjectionConsistency(); return store.getGovernanceRecord(id); }
  finally { store.close(); }
}

/** One writer owns controls, transaction admission and observations. Workers never receive this object or DB path. */
export class GovernanceCoordinator {
  readonly packageRoot: string;
  readonly runtimeRoot: string;
  readonly #testHost: GovernanceTestHost | undefined;
  readonly #store: EventStore;
  readonly #holder = `coordinator-${randomUUID()}`;
  readonly #now: () => string;
  readonly #models: GovernanceModelServices | undefined;
  #modelAbort: AbortController | undefined;
  #id: string | undefined;
  #lease: GovernanceLease | undefined;
  #active: ActiveWorker | undefined;
  #drive: Promise<void> | undefined;
  readonly #submissions = new Set<Promise<unknown>>();
  #externalIntake = false;
  readonly #externalEffects = new Set<string>();
  #closing: Promise<void> | undefined;
  #heartbeat: ReturnType<typeof setInterval> | undefined;
  #stopping = false;
  #closed = false;
  #heartbeatFailure: Error | undefined;

  constructor(options: GovernanceCoordinatorOptions = {}) {
    if (process.version !== 'v22.23.1') throw new Error('UNSUPPORTED_CAPABILITY:Node 22.23.1 required');
    this.packageRoot = resolve(options.packageRoot ?? process.cwd());
    this.runtimeRoot = resolve(options.runtimeRoot ?? join(this.packageRoot, '.ados-local/governance-v1'));
    // Alternate storage is a test-only facility. The production entrance has one fixed store.
    if (!options.testHost && !['.ados-local/governance-v1', '.ados-local/governance-phase3'].some(root => this.runtimeRoot === resolve(this.packageRoot, root))) throw new Error('STORE_KIND_MISMATCH');
    assertLocalPath(this.runtimeRoot);
    this.#testHost = options.testHost;
    this.#models = options.modelServices;
    if (!options.testHost && options.modelServices?.sourceKind === 'synthetic_test') throw new Error('OWNER_CHANNEL_REQUIRED:synthetic model source is test-only');
    this.#now = options.testHost?.now ?? (() => new Date().toISOString());
    this.#store = new EventStore(join(this.runtimeRoot, 'state.sqlite'), { storeKind: 'governance-v1', migrationsDirectory: join(this.packageRoot, 'migrations'), ...(options.testHost?.now ? { now: options.testHost.now } : {}) });
    this.#store.verifyEventChain(); this.#store.verifyProjectionConsistency();
  }
  list(): readonly GovernanceRecord[] { return this.#store.listGovernance(); }
  listRecords(): readonly AnyGovernanceRecord[] { return this.#store.listGovernanceRecords(); }
  current(): GovernanceRecord {
    if (this.#id === undefined) throw new Error('INVALID_INPUT:no delegation open');
    return this.#store.getGovernance(this.#id);
  }
  currentRecord(): AnyGovernanceRecord {
    if (this.#id === undefined) throw new Error('INVALID_INPUT:no delegation open');
    return this.#store.getGovernanceRecord(this.#id);
  }
  currentV2(): GovernanceRecordV2 {
    if (this.#id === undefined) throw new Error('INVALID_INPUT:no delegation open');
    return this.#store.getGovernanceV2(this.#id);
  }
  currentV3(): GovernanceRecordV3 {
    if (this.#id === undefined) throw new Error('INVALID_INPUT:no delegation open');
    return this.#store.getGovernanceV3(this.#id);
  }
  currentV4(): GovernanceRecordV4 {
    if (this.#id === undefined) throw new Error('INVALID_INPUT:no delegation open');
    return this.#store.getGovernanceV4(this.#id);
  }
  currentViewV4(record = this.currentV4()) {
    const intact = record.candidate ? this.#checkResultV4(record) : undefined;
    return buildGovernanceV4View(record, this.#now(), this.#externalEffects, intact);
  }
  #binding(): JsonObject {
    // Pin every directly executed profile/verifier module, not just a display name.
    const files = [
      '../profiles/governance-worker.js', '../profiles/governance-profiles.js', '../profiles/governance-software.js',
      '../profiles/governance-renderer.js', '../verifiers/governance-profiles.js', '../authority/wire.js', '../canonical/index.js',
    ];
    return { node_version: process.version, node_digest: sha256Text(readFileSync(process.execPath)),
      modules: Object.fromEntries(files.map(path => [path, sha256Text(readFileSync(fileURLToPath(new URL(path, import.meta.url))))])),
      lock_digest: sha256Text(readFileSync(join(this.packageRoot, 'package-lock.json'))), contract_digest: CONTRACT_DIGEST, base: BASE };
  }
  #bindingV2(): JsonObject {
    const files = V2_TRUSTED_MODULE_PATHS;
    return { ...this.#binding(), semantic_version: 'governance-delegation/v0.2',
      trusted_modules: Object.fromEntries(files.map(path => [path, sha256Text(readFileSync(fileURLToPath(new URL(path, import.meta.url))))])),
      phase1_contract: { ...PHASE1_CONTRACT_V2 } };
  }
  #currentBinding(): JsonObject {
    const version = this.currentRecord().schema_version;
    return version === 'governance-delegation/v0.4' ? phase3Binding(this.packageRoot) : version === 'governance-delegation/v0.3' ? phase2Binding(this.packageRoot) : version === 'governance-delegation/v0.2' ? this.#bindingV2() : this.#binding();
  }
  createV4(input: CalibrationTaskInputV4, scenario = 'owner-external-calibration'): GovernanceRecordV4 {
    if (this.#id !== undefined) throw new Error('INVALID_INPUT:close current console first');
    const seed = prepareCalibrationSeedV4(input, { packageRoot: this.packageRoot, runtimeRoot: this.runtimeRoot,
      delegationId: `gov:${randomUUID()}`, actorId: this.#testHost ? 'synthetic-owner' : `local-owner:${userInfo().username}`,
      synthetic: Boolean(this.#testHost), now: this.#now(), scenario });
    const record = this.#store.createGovernanceV4(seed, this.#holder);
    this.#id = record.delegation_id; this.#lease = record.lease; this.#beginHeartbeat(); return record;
  }
  createV3(input: CalibrationTaskInput, scenario = 'owner-real-calibration'): GovernanceRecordV3 {
    if (this.#id !== undefined) throw new Error('INVALID_INPUT:close current console first');
    if (!this.#models) throw new Error('UNSUPPORTED_CAPABILITY:model configuration unavailable');
    const seed = prepareCalibrationSeed(input, this.#models.provider, { packageRoot: this.packageRoot, runtimeRoot: this.runtimeRoot,
      delegationId: `gov:${randomUUID()}`, actorId: this.#testHost ? 'synthetic-owner' : `local-owner:${userInfo().username}`,
      synthetic: Boolean(this.#testHost), now: this.#now(), scenario });
    const record = this.#store.createGovernanceV3(seed, this.#holder);
    this.#id = record.delegation_id; this.#lease = record.lease; this.#beginHeartbeat(); return record;
  }
  create(profileId: string, scenario = 'owner-session'): GovernanceRecord {
    if (this.#id !== undefined) throw new Error('INVALID_INPUT:close current console first');
    const plan = planProfile(profileId, join(this.packageRoot, 'test/fixtures/governance/signal/measurements.csv'));
    const delegationId = `gov:${randomUUID()}`;
    const scope: GovernanceActionScope[] = plan.resources.map(resource => ({ kind: plan.action_kind, resource,
      input_digest: plan.input_digest, method: plan.method, params_digest: hashCanonical({ profile_digest: plan.digest, resource, method: plan.method }) }));
    const immutable = { profile_digest: plan.digest, scope: json(scope), implementation: this.#binding(), input_digest: plan.input_digest };
    const seed: GovernanceSeed = {
      schema_version: 'governance-delegation/v0.1', delegation_id: delegationId, goal: plan.goal,
      profile_id: plan.profile_id, profile_version: plan.version, profile_digest: plan.digest,
      execution_profile: 'fixed-local-node-worker/v0.1', pinned_digest: hashCanonical(immutable), trust_profile: 'local-owner-console/v0.1',
      subject: `worker:${delegationId}`, owner_actor_id: this.#testHost ? 'synthetic-owner' : `local-owner:${userInfo().username}`,
      inputs: { input_path: plan.input_path === null ? null : relative(this.packageRoot, plan.input_path).replace(/\\/g, '/'),
        input_digest: plan.input_digest, method: plan.method, implementation: immutable.implementation,
        setup_description: plan.setup_description, verification_description: plan.verification_description },
      output_requirements: plan.output_requirements, proposed_scope: scope, max_effects: plan.max_effects,
      scenario, synthetic: this.#testHost !== undefined,
    };
    const record = this.#store.createGovernance(seed, this.#holder);
    this.#id = record.delegation_id; this.#lease = record.lease; this.#beginHeartbeat();
    return record;
  }
  createV2(profileId: string, selection: GovernanceSelectionV2 = {}, scenario = 'owner-session'): GovernanceRecordV2 {
    if (this.#id !== undefined) throw new Error('INVALID_INPUT:close current console first');
    const adapted = planProfileV2(profileId, join(this.packageRoot, 'test/fixtures/governance/signal/measurements.csv'), selection);
    const profile = adapted.profile;
    const delegationId = `gov:${randomUUID()}`;
    const implementation = this.#bindingV2();
    const immutable = { profile_digest: profile.digest, capabilities: json(adapted.capabilities), implementation, input_digest: profile.input_digest };
    const seed: GovernanceSeedV2 = {
      schema_version: 'governance-delegation/v0.2', delegation_id: delegationId, goal: profile.goal,
      profile_id: profile.profile_id, profile_version: profile.version, profile_digest: profile.digest,
      execution_profile: 'fixed-local-node-worker/v0.1', pinned_digest: hashCanonical(immutable), trust_profile: 'local-owner-console/v0.1',
      subject: `worker:${delegationId}`, owner_actor_id: this.#testHost ? 'synthetic-owner' : `local-owner:${userInfo().username}`,
      inputs: { input_path: profile.input_path === null ? null : relative(this.packageRoot, profile.input_path).replace(/\\/g, '/'),
        input_digest: profile.input_digest, method: profile.method, implementation,
        setup_description: profile.setup_description, verification_description: profile.verification_description },
      output_requirements: profile.output_requirements, capabilities: adapted.capabilities,
      requirements: adapted.requirements, plan: adapted.plan, proposed_scope: adapted.proposed_scope, max_effects: adapted.max_effects,
      scenario, synthetic: this.#testHost !== undefined,
    };
    const record = this.#store.createGovernanceV2(seed, this.#holder);
    this.#id = record.delegation_id; this.#lease = record.lease; this.#beginHeartbeat();
    return record;
  }
  async open(id: string): Promise<GovernanceRecord> {
    this.#store.getGovernance(id); // Legacy API never silently interprets v2.
    await this.openRecord(id);
    return this.current();
  }
  async openRecord(id: string): Promise<AnyGovernanceRecord> {
    if (this.#id !== undefined) throw new Error('INVALID_INPUT:close current console first');
    const record = this.#store.getGovernanceRecord(id);
    if (record.seed.synthetic !== (this.#testHost !== undefined)) throw new Error('OWNER_CHANNEL_REQUIRED:synthetic control is test-only');
    this.#lease = this.#store.acquireGovernanceLease(id, this.#holder);
    this.#id = id; this.#beginHeartbeat();
    await this.#reconcile();
    // Recovery observes; it never dispatches or resumes permission by itself.
    this.#refreshCandidate();
    return this.currentRecord();
  }
  #beginHeartbeat(): void {
    this.#heartbeat = setInterval(() => {
      if (this.#id === undefined || this.#lease === undefined) return;
      try { this.#lease = this.#store.heartbeatGovernanceLease(this.#id, this.#lease); }
      catch (error) { this.#heartbeatFailure = new Error(message(error)); this.#stopping = true; this.#modelAbort?.abort(); }
    }, 5_000);
    this.#heartbeat.unref();
  }
  #owned(): { id: string; lease: GovernanceLease } {
    if (this.#closed || this.#id === undefined || this.#lease === undefined) throw new Error('LEASE_FENCED');
    return { id: this.#id, lease: this.#lease };
  }
  #assertImplementation(): void {
    if (hashCanonical(this.#currentBinding()) !== hashCanonical(this.currentRecord().seed.inputs.implementation!)) throw new Error('SCOPE_MISMATCH:pinned implementation changed; existing task cannot adopt new verifier');
  }
  #validateInputs = (action: GovernanceAction): void => {
    const record = this.currentRecord();
    if (record.schema_version === 'governance-delegation/v0.3' || record.schema_version === 'governance-delegation/v0.4') {
      validateBoundCalibrationInput(record.seed.inputs.input_path as string, record.seed.inputs.input_digest as string, record.seed.inputs.input_identity as unknown as CalibrationWorkerRequest['input_identity']);
      const operation = calibrationOperation(record.seed.inputs.input_digest as string, record.seed.inputs.metadata as unknown as CalibrationMetadata);
      if (hashCanonical(json(operation)) !== hashCanonical(json(record.seed.capabilities[0]!)) || !governanceScopeMatches(operation.scope, action)) throw new Error('SCOPE_MISMATCH:calibration input or parameters');
      this.#assertImplementation(); return;
    }
    const input = record.seed.inputs.input_path;
    const plan = planProfile(record.seed.profile_id, typeof input === 'string' ? resolve(this.packageRoot, input) : undefined);
    const params = hashCanonical({ profile_digest: plan.digest, resource: action.resource, method: plan.method });
    if (plan.digest !== record.seed.profile_digest || plan.input_digest !== action.input_digest || plan.method !== action.method ||
        plan.action_kind !== action.kind || !plan.resources.includes(action.resource) || params !== action.params_digest ||
        hashCanonical(this.#currentBinding()) !== hashCanonical(record.seed.inputs.implementation!)) throw new Error('SCOPE_MISMATCH:input, method or implementation changed; create a new delegation');
  };
  #request(effect: GovernanceEffect): AnyWorkerRequest {
    const record = this.currentRecord();
    const input = record.seed.inputs.input_path;
    if (record.schema_version === 'governance-delegation/v0.3' || record.schema_version === 'governance-delegation/v0.4') return {
      schema_version: 'calibration-worker-request/v0.3', effect_id: effect.effect_id, attempt: effect.attempt,
      profile_id: CALIBRATION_PROFILE, input_path: input as string, input_digest: effect.action.input_digest,
      input_identity: record.seed.inputs.input_identity as unknown as CalibrationWorkerRequest['input_identity'],
      method: CALIBRATION_METHOD, resource: CALIBRATION_RESOURCE,
      output_dir: join(this.runtimeRoot, 'runs', safeGovernanceName(record.delegation_id), safeGovernanceName(effect.effect_id)),
      metadata: record.seed.inputs.metadata as unknown as CalibrationMetadata, synthetic_checkpoint: false };
    return { schema_version: 'governance-worker-request/v0.1', effect_id: effect.effect_id, attempt: effect.attempt,
      profile_id: record.seed.profile_id as GovernanceWorkerRequest['profile_id'], input_path: typeof input === 'string' ? resolve(this.packageRoot, input) : null,
      input_digest: effect.action.input_digest, method: effect.action.method, resource: effect.action.resource,
      output_dir: join(this.runtimeRoot, 'runs', safeGovernanceName(record.delegation_id), safeGovernanceName(effect.effect_id)), synthetic_checkpoint: false };
  }
  async control(receipt: GovernanceReceipt, restriction?: GovernanceRestriction): Promise<void> {
    const { id, lease } = this.#owned();
    const record = this.current();
    if (this.#testHost === undefined && (!process.stdin.isTTY || !process.stdout.isTTY || receipt.actor_id !== `local-owner:${userInfo().username}`)) throw new Error('OWNER_CHANNEL_REQUIRED');
    if (record.seed.synthetic !== (receipt.authn_method === 'synthetic')) throw new Error('OWNER_CHANNEL_REQUIRED');
    if (receipt.action === 'APPROVE') this.#store.approveGovernance(id, lease, receipt);
    else if (receipt.action === 'ACCEPT' || receipt.action === 'REJECT') {
      // Recheck actual files now. A stale green snapshot cannot authorize acceptance of altered output.
      if (receipt.action === 'ACCEPT') {
        await this.#reconcile();
        this.#refreshCandidate();
      }
      this.#store.decideGovernanceCandidate(id, lease, receipt);
    } else {
      if (receipt.action === 'RESUME') {
        await this.#reconcile();
        for (const scope of this.currentRecord().current_scope) this.#validateInputs(this.#action(scope));
      }
      this.#store.controlGovernance(id, lease, receipt, restriction);
    }
    await this.#applyDisposition();
  }
  async controlV2(receipt: GovernanceReceiptV2): Promise<void> {
    const { id, lease } = this.#owned();
    const record = this.currentV2();
    if (this.#testHost === undefined && (!process.stdin.isTTY || !process.stdout.isTTY || receipt.actor_id !== `local-owner:${userInfo().username}`)) throw new Error('OWNER_CHANNEL_REQUIRED');
    if (record.seed.synthetic !== (receipt.authn_method === 'synthetic')) throw new Error('OWNER_CHANNEL_REQUIRED');
    const action = receipt.decision.action;
    if (action === 'APPROVE') this.#store.approveGovernanceV2(id, lease, receipt);
    else if (action === 'ACCEPT' || action === 'REJECT') {
      if (action === 'ACCEPT') { await this.#reconcile(); this.#refreshCandidate(); }
      this.#store.decideGovernanceCandidateV2(id, lease, receipt);
    } else {
      if (action === 'RESUME') {
        await this.#reconcile();
        for (const scope of this.currentV2().current_scope) this.#validateInputs(this.#action(scope));
      }
      this.#store.controlGovernanceV2(id, lease, receipt);
    }
    await this.#applyDisposition();
  }
  async controlV3(receipt: GovernanceReceiptV3, owner: TrustedOwnerContext): Promise<void> {
    const record = this.currentV3();
    assertTrustedOwner(owner, record.seed.synthetic, record.seed.owner_actor_id);
    if (receipt.actor_id !== owner.actorId || receipt.authn_method !== owner.authentication) throw new Error('OWNER_CHANNEL_REQUIRED');
    await this.#controlV3(receipt);
  }
  async #controlV3(receipt: GovernanceReceiptV3): Promise<void> {
    const { id, lease } = this.#owned(); const action = receipt.decision.action;
    if (action === 'APPROVE') this.#store.approveGovernanceV3(id, lease, receipt);
    else if (action === 'ACCEPT' || action === 'REJECT') {
      if (action === 'ACCEPT') { await this.#reconcile(); this.#verifyModelEvidence(); this.#refreshCandidate(); }
      this.#store.decideGovernanceCandidateV3(id, lease, receipt);
    } else {
      if (action === 'RESUME') { await this.#reconcile(); for (const scope of this.currentV3().current_scope) this.#validateInputs(this.#action(scope)); }
      this.#store.controlGovernanceV3(id, lease, receipt);
      if (['PAUSE', 'CANCEL'].includes(action)) this.#modelAbort?.abort();
    }
    await this.#applyDisposition();
  }
  async controlV4(receipt: GovernanceReceiptV4, owner: TrustedOwnerContext): Promise<void> {
    const record = this.currentV4();
    assertTrustedOwner(owner, record.seed.synthetic, record.seed.owner_actor_id);
    if (receipt.actor_id !== owner.actorId || receipt.authn_method !== owner.authentication) throw new Error('OWNER_CHANNEL_REQUIRED');
    await this.#controlV4(receipt);
  }
  async #controlV4(receipt: GovernanceReceiptV4): Promise<void> {
    const { id, lease } = this.#owned(), action = receipt.decision.action;
    if (action === 'APPROVE') this.#store.approveGovernanceV4(id, lease, receipt);
    else if (action === 'ACCEPT' || action === 'REJECT') {
      if (action === 'ACCEPT') { await this.#reconcile(); this.#refreshCandidate(); }
      this.#store.decideGovernanceCandidateV4(id, lease, receipt);
    } else {
      if (action === 'RESUME' || action === 'CONTINUE') {
        if (this.#stopping) throw new Error('AUTHORITY_CLOSED');
        await this.#reconcile();
        for (const scope of this.currentV4().current_scope) this.#validateInputs(this.#action(scope));
      }
      this.#store.controlGovernanceV4(id, lease, receipt);
      if (receipt.decision.action === 'CONTINUE') {
        const selected = receipt.decision.payload;
        if (selected.effect_id !== null) {
          const effect = this.currentV4().effects.find(value => value.effect_id === selected.effect_id);
          if (effect?.status === 'INTENT_RECORDED') this.#trackExternalDispatch(effect);
        } else if (selected.source_record_id !== null) {
          const admission = this.#store.submitGovernanceProposalV4(id, lease, selected.source_record_id, this.#validateInputs, { recoveryReceiptId: receipt.receipt_id });
          if (admission.status === 'REJECTED') throw new Error(admission.reason);
          if (admission.status === 'ADMITTED') this.#trackExternalDispatch(admission.effect);
        }
      }
    }
    await this.#applyDisposition();
  }
  #externalState(sourceRef: string | null, effect?: GovernanceEffect): ExternalSubmission {
    const record = this.currentV4();
    const base = { source_ref: sourceRef, effect_ref: effect?.effect_id ?? null };
    if (effect) {
      if (effect.status === 'INTENT_RECORDED') return this.#externalEffects.has(effect.effect_id)
        ? { ...base, status: 'admitted', reason_code: 'DURABLE_ADMISSION_TRACKED' }
        : { ...base, status: 'recovery_required', reason_code: 'STORED_INTENT_REQUIRES_OWNER' };
      if (effect.status === 'UNKNOWN' || effect.verification_status === 'UNKNOWN') return { ...base, status: 'unknown', reason_code: 'EFFECT_UNKNOWN' };
      if (workerStartedV4(effect)) return { ...base, status: 'running', reason_code: 'WORKER_OWNED_BY_COORDINATOR' };
      if (effect.status === 'DISPATCHING' || effect.status === 'RUNNING') return { ...base, status: 'admitted', reason_code: 'WORKER_OWNED_BY_COORDINATOR' };
      if (effect.status === 'SUCCEEDED' && effect.verification_status === 'PASS') return { ...base, status: 'succeeded', reason_code: 'VERIFIED_RESULT_AVAILABLE' };
      return { ...base, status: 'failed', reason_code: 'EFFECT_NOT_SUCCESSFUL' };
    }
    if (!record.grant) return { ...base, status: 'awaiting_owner', reason_code: 'OWNER_APPROVAL_REQUIRED' };
    return { ...base, status: 'recovery_required', reason_code: 'STORED_SOURCE_REQUIRES_OWNER' };
  }
  /** HTTP response lifetime never owns the worker. The tracked promise is registered before acknowledgement. */
  #trackExternalDispatch(effect: GovernanceEffect): void {
    if (this.#externalEffects.has(effect.effect_id)) return;
    this.#externalEffects.add(effect.effect_id);
    const continuation = new Promise<void>(resolveNext => setImmediate(resolveNext)).then(async () => {
      if (this.#stopping) return;
      await this.#dispatchProposalIntent(effect.effect_id);
    });
    this.#submissions.add(continuation);
    const finish = (): void => { this.#submissions.delete(continuation); this.#externalEffects.delete(effect.effect_id); };
    void continuation.then(finish, finish);
  }
  async submitExternalProposal(identity: ExternalIngressContext, args: ExternalProposalArguments, signal: AbortSignal): Promise<ExternalSubmission> {
    const rejected = (reason_code: string, source_ref: string | null = null): ExternalSubmission => ({ status: 'rejected', reason_code, source_ref, effect_ref: null });
    if (this.#stopping) return rejected('AUTHORITY_CLOSED');
    if (signal.aborted) return rejected('REQUEST_ABORTED_BEFORE_ADMISSION');
    if (this.#externalIntake) return rejected('ADMISSION_BUSY');
    this.#externalIntake = true;
    try {
      const { id, lease } = this.#owned();
      let record = this.currentV4();
      if (identity.adapter_ref !== record.seed.external_access.adapter_ref) return rejected('ADAPTER_BINDING_MISMATCH');
      // The full decoded argument object is captured before business validation; no normalization or field removal.
      const raw = canonicalJson(json(args)), digest = sha256Text(raw), key = nativeInvocationKeyV4(identity);
      const existingSource = key === null ? undefined : record.sources.find(source => nativeInvocationKeyV4(source) === key);
      if (existingSource) {
        if (existingSource.raw_payload_digest !== digest) return rejected('NATIVE_INVOCATION_CONFLICT', existingSource.source_record_id);
        const link = record.proposal_links.find(value => value.source_record_id === existingSource.source_record_id);
        return this.#externalState(existingSource.source_record_id, record.effects.find(effect => effect.effect_id === link?.effect_id));
      }
      const pending = record.sources.find(source => source.context.semantic_digest === args.context_digest &&
        (JSON.parse(source.raw_payload) as ExternalProposalArguments).operation_ref === args.operation_ref &&
        !record.proposal_links.some(link => link.source_record_id === source.source_record_id));
      if (pending) return { status: 'recovery_required', reason_code: 'STORED_SOURCE_REQUIRES_OWNER', source_ref: pending.source_record_id, effect_ref: null };
      const source = this.#store.recordGovernanceProposalSourceV4(id, lease, { ...identity,
        schema_version: 'governance-external-source/v0.4', source_record_id: `external:${randomUUID()}`, delegation_id: id,
        authenticated_subject: record.subject, source_kind: this.#testHost ? 'synthetic_test' : 'external_harness',
        raw_payload: raw, raw_payload_digest: digest, created_at: this.#now(), context: { revision: args.expected_revision, semantic_digest: args.context_digest } });
      await this.#testHost?.afterExternalSource?.(source, this);
      if (this.#stopping || signal.aborted) return { status: 'recovery_required', reason_code: 'INTAKE_INTERRUPTED_BEFORE_ADMISSION', source_ref: source.source_record_id, effect_ref: null };
      let admission: GovernanceAdmission;
      try { admission = this.#store.submitGovernanceProposalV4(id, lease, source.source_record_id, this.#validateInputs, { intakeSource: source }); }
      catch (error) { return rejected(message(error).split(':')[0]!, source.source_record_id); }
      if (admission.status === 'REJECTED') {
        record = this.currentV4();
        return { status: record.grant ? 'rejected' : 'awaiting_owner', reason_code: admission.reason.split(':')[0]!, source_ref: source.source_record_id, effect_ref: null };
      }
      if (admission.status === 'EXISTING') return this.#externalState(source.source_record_id, admission.effect);
      await this.#testHost?.afterExternalAdmission?.(admission.effect, this);
      this.#trackExternalDispatch(admission.effect);
      return { status: 'admitted', reason_code: 'DURABLE_ADMISSION_TRACKED', source_ref: source.source_record_id, effect_ref: admission.effect.effect_id };
    } finally { this.#externalIntake = false; }
  }
  readExternalTask(): JsonObject {
    const record = this.currentV4(), effect = record.effects[0];
    const view = this.currentViewV4(record);
    const stored: ExternalSubmission = effect ? this.#externalState(record.proposal_links.find(link => link.effect_id === effect.effect_id)?.source_record_id ?? null, effect)
      : view.pending_source_id ? this.#externalState(view.pending_source_id)
      : view.available_actions.includes('connect')
        ? { status: 'awaiting_proposal', reason_code: 'AWAITING_EXTERNAL_PROPOSAL', source_ref: null, effect_ref: null }
        : { status: 'awaiting_owner', reason_code: record.grant ? 'AUTHORITY_CLOSED' : 'OWNER_APPROVAL_REQUIRED', source_ref: null, effect_ref: null };
    const state: ExternalSubmission = record.has_unknown || effect?.cancel_status === 'REQUESTED'
      ? { ...stored, status: 'unknown', reason_code: 'EFFECT_UNKNOWN' }
      : record.control_state === 'CANCELLED' ? { ...stored, status: 'rejected', reason_code: 'AUTHORITY_CLOSED' }
      : effect?.status === 'SUCCEEDED' && !view.complete ? { ...stored, status: 'failed', reason_code: 'RESULT_READBACK_FAILED' }
      : stored;
    const nextStep = state.reason_code === 'RESULT_READBACK_FAILED' ? 'Execution was recorded. The result cannot be verified. Do not resubmit.'
      : record.control_state === 'CANCELLED' && state.status !== 'unknown' ? 'Task cancelled. No candidate is available.'
      : state.status === 'awaiting_proposal' ? 'Submit the registered operation with this revision and context digest.'
      : state.status === 'unknown' ? 'Outcome unknown. Keep the original effect and consult the Owner. Do not resubmit.'
      : state.status === 'admitted' ? 'Already admitted. Worker start is not confirmed. Read this task again, do not resubmit.'
      : state.status === 'running' ? 'Worker started. Read this task again, do not resubmit.'
      : state.status === 'succeeded' ? 'Read the verified result and its review status.'
      : 'Consult the Owner in the ADOS console. Do not submit a new proposal.';
    return { schema_version: 'ados-agent-task/v0.4', task_ref: record.delegation_id, goal: record.seed.goal,
      input: { digest: record.seed.inputs.input_digest!, summary: record.seed.inputs.input_summary!, metadata: record.seed.inputs.metadata! },
      operation_ref: record.seed.external_access.operation_ref, requirements: json(record.requirements.items),
      expected_revision: record.revision, context_digest: semanticContextDigestV4(record), control_state: record.control_state,
      status: state.status, reason_code: state.reason_code, source_ref: state.source_ref, effect_ref: state.effect_ref,
      next_step: nextStep,
      provider_telemetry: null };
  }
  /** Read-only recheck shared by the live Owner views and the task-scoped port. */
  #checkResultV4(record: GovernanceRecordV4): boolean {
    const candidate = record.candidate;
    if (!candidate) return false;
    try {
      return candidate.effect_ids.length > 0 && candidate.effect_ids.every(id => {
        const effect = record.effects.find(value => value.effect_id === id);
        if (!effect) return false;
        this.#validateInputs(effect.action); // Includes the pinned implementation.
        const request = this.#request(effect);
        const verification = this.#verifyRequest(request, 'check');
        if (verification.status !== 'PASS') return false;
        const artifacts = verification.artifacts.map(artifact => ({
          path: relative(this.runtimeRoot, join(request.output_dir, artifact.path)).replace(/\\/g, '/'), digest: artifact.digest,
        }));
        return hashCanonical(json(artifacts)) === hashCanonical(json(effect.artifacts));
      });
    } catch { return false; }
  }
  readExternalResult(): JsonObject {
    const record = this.currentV4();
    if (!record.candidate) return { ...this.readExternalTask(), result: null, candidate_digest: null, acceptance: record.acceptance };
    const view = this.currentViewV4(record);
    if (!view.complete) return { schema_version: 'ados-agent-result/v0.4', task_ref: record.delegation_id, status: 'rejected', reason_code: 'RESULT_READBACK_FAILED',
      result: null, candidate_digest: record.candidate.digest, acceptance: record.acceptance };
    return { schema_version: 'ados-agent-result/v0.4', task_ref: record.delegation_id, status: 'succeeded', reason_code: 'VERIFIED_RESULT_AVAILABLE',
      result: json(record.candidate.result), candidate_digest: record.candidate.digest, acceptance: record.acceptance,
      owner_review: view.available_actions.includes('accept')
        ? 'Use the ADOS Owner console to open the actual artifacts and explicitly accept or reject this candidate.'
        : 'No review is pending for this candidate. See the recorded acceptance status.',
      provider_telemetry: null };
  }
  revisePlan(operationRefs: readonly string[], sourceRef = 'builtin-template:owner-plan/v0.2'): GovernanceRecordV2 {
    const { id, lease } = this.#owned();
    const record = this.currentV2();
    this.#store.reviseGovernancePlan(id, lease, {
      schema_version: 'governance-plan/v0.2', revision: record.plan.revision + 1,
      operation_refs: operationRefs, source_ref: sourceRef,
    }, record.revision, record.subject);
    this.#refreshCandidate();
    return this.currentV2();
  }
  /** Trusted local intake derives identity and time; no caller supplied Owner or action object. */
  recordProposal(rawPayload: string, sourceKind: ProposalSourceV2['source_kind'] = 'builtin_template', proposerRef = 'builtin-template/v0.2'): ProposalSourceV2 {
    const { id, lease } = this.#owned();
    const record = this.currentV2();
    if (sourceKind !== 'builtin_template' && sourceKind !== 'synthetic_test') throw new Error('UNSUPPORTED_SOURCE');
    if (sourceKind === 'synthetic_test' && !this.#testHost) throw new Error('OWNER_CHANNEL_REQUIRED:synthetic source is test-only');
    const source: ProposalSourceV2 = { schema_version: 'governance-proposal-source/v0.2', source_record_id: `proposal:${randomUUID()}`,
      delegation_id: id, authenticated_subject: record.subject, source_kind: sourceKind, proposer_ref: proposerRef,
      plan_revision: record.plan.revision, raw_payload: rawPayload, raw_payload_digest: sha256Text(Buffer.from(rawPayload, 'utf8')), created_at: this.#now() };
    return this.#store.recordGovernanceProposalSource(id, lease, source);
  }
  /** The sole new-business entrance for v2. EXISTING recognizes facts and never dispatches. */
  submitProposal(sourceRecordId: string): Promise<GovernanceAdmission> {
    if (this.#stopping) return Promise.reject(new Error('AUTHORITY_CLOSED:coordinator is closing'));
    const submission = this.#submitProposal(sourceRecordId);
    this.#submissions.add(submission);
    void submission.then(() => this.#submissions.delete(submission), () => this.#submissions.delete(submission));
    return submission;
  }
  async #submitProposal(sourceRecordId: string): Promise<GovernanceAdmission> {
    const { id, lease } = this.#owned();
    const admission = this.currentRecord().schema_version === 'governance-delegation/v0.3'
      ? this.#store.submitGovernanceProposalV3(id, lease, sourceRecordId, this.#validateInputs)
      : this.#store.submitGovernanceProposal(id, lease, sourceRecordId, this.#validateInputs);
    if (admission.status !== 'ADMITTED') return admission;
    return { status: 'ADMITTED', effect: await this.#dispatchProposalIntent(admission.effect.effect_id) };
  }
  async #dispatchProposalIntent(effectId: string): Promise<GovernanceEffect> {
    if (this.#stopping) throw new Error('AUTHORITY_CLOSED:dispatch while closing');
    const { id, lease } = this.#owned();
    const effect = this.#store.dispatchGovernance(id, lease, effectId, this.#validateInputs);
    await this.#execute(effect);
    const observed = this.currentRecord().effects.find(item => item.effect_id === effect.effect_id)!;
    await this.#testHost?.afterObservation?.(observed, this);
    this.#refreshCandidate();
    return observed;
  }
  async #applyDisposition(): Promise<void> {
    const after = this.currentRecord();
    for (const effect of after.effects) {
      const excluded = !after.current_scope.some(scope => governanceScopeMatches(scope, effect.action));
      if ((after.control_state === 'CANCELLED' || excluded) && effect.status === 'INTENT_RECORDED') {
        this.#observe(effect, { status: 'NOT_SENT', cancel_status: 'CONFIRMED', verification_status: 'NOT_CHECKED', reason: 'Control closed before dispatch; reservation released', backend_identity: null, evidence: {}, artifacts: [] });
      }
    }
    if (this.#active && (after.control_state === 'CANCELLED' || !after.current_scope.some(scope => governanceScopeMatches(scope, this.currentRecord().effects.find(effect => effect.effect_id === this.#active!.effectId)!.action)))) {
      const active = this.#active;
      const killed = this.#testHost?.requestTermination ? this.#testHost.requestTermination(active.child) : active.child.kill();
      if (!killed && active.child.exitCode === null && active.child.signalCode === null) {
        const effect = this.currentRecord().effects.find(item => item.effect_id === active.effectId)!;
        this.#observe(effect, { status: effect.status, verification_status: effect.verification_status, backend_identity: effect.backend_identity, evidence: effect.evidence, artifacts: effect.artifacts, cancel_status: 'FAILED', reason: 'Worker termination request failed; exit not confirmed' });
      }
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const completed = await Promise.race([active.done.then(() => true), new Promise<false>(resolveTimeout => { timeout = setTimeout(() => resolveTimeout(false), this.#testHost?.cancelWaitMs ?? 5_000); })]);
      if (timeout) clearTimeout(timeout);
      if (!completed) {
        const effect = this.currentRecord().effects.find(item => item.effect_id === active.effectId)!;
        this.#observe(effect, { status: 'UNKNOWN', verification_status: 'UNKNOWN', backend_identity: effect.backend_identity, evidence: effect.evidence, artifacts: effect.artifacts, cancel_status: 'UNKNOWN', reason: 'Cancellation requested; child exit not confirmed within bounded observation window' });
      }
    }
    if (!this.#active) this.#refreshCandidate();
  }
  #action(scope: GovernanceActionScope): GovernanceAction {
    const record = this.currentRecord();
    return { schema_version: 'governance-action/v0.1', delegation_id: record.delegation_id,
      logical_key: `${scope.kind}:${scope.resource}`, actor_id: record.subject, ...scope };
  }
  start(): Promise<void> {
    if (this.#drive) return this.#drive;
    if (this.#stopping) return Promise.resolve();
    this.#drive = this.#run().finally(() => { this.#drive = undefined; });
    return this.#drive;
  }
  async #run(): Promise<void> {
    this.#owned();
    while (!this.#stopping) {
      if (this.#heartbeatFailure) throw this.#heartbeatFailure;
      const record = this.currentRecord();
      if (record.control_state !== 'OPEN' || record.grant === null || record.has_unknown || record.acceptance === 'REJECTED') break;
      // V4 never fabricates a proposal or advances stored work through the legacy start entry.
      if (record.schema_version === 'governance-delegation/v0.4') break;
      if (record.schema_version === 'governance-delegation/v0.3') { await this.#runV3(); break; }
      if (record.schema_version === 'governance-delegation/v0.2') {
        const operation = record.plan.operation_refs.map(ref => record.seed.capabilities.find(item => item.operation_ref === ref)!)
          .find(item => !record.effects.some(effect => governanceScopeMatches(item.scope, effect.action) && governanceEffectTerminal(effect)));
        if (!operation) break;
        const pending = record.effects.find(effect => effect.logical_key === operation.operation_ref);
        if (pending !== undefined) {
          // Explicit advancement can finish the first dispatch of a committed intent.
          // Source recognition, open/replay, and possibly-started effects never enter here.
          if (pending.status !== 'INTENT_RECORDED') break;
          const observed = await this.#dispatchProposalIntent(pending.effect_id);
          if (observed.status !== 'SUCCEEDED' || observed.verification_status !== 'PASS') break;
          continue;
        }
        const { id, lease } = this.#owned();
        const source = makeBuiltinProposalSourceV2(record, operation.operation_ref, `proposal:${randomUUID()}`, this.#now());
        this.#store.recordGovernanceProposalSource(id, lease, source);
        const admission = await this.submitProposal(source.source_record_id);
        if (admission.status === 'REJECTED') throw new Error(admission.reason);
        if (admission.status === 'EXISTING' || admission.effect.status !== 'SUCCEEDED' || admission.effect.verification_status !== 'PASS') break;
        continue;
      }
      const scope = record.current_scope.find(item => !record.effects.some(effect => governanceScopeMatches(item, effect.action) && governanceEffectTerminal(effect)));
      if (scope === undefined) break;
      const { id, lease } = this.#owned();
      const admission = this.#store.admitGovernance(id, lease, this.#action(scope), record.revision, this.#validateInputs);
      if (admission.status === 'REJECTED') throw new Error(admission.reason);
      if (admission.effect.status !== 'INTENT_RECORDED') break; // recognition is not permission to redispatch
      const effect = this.#store.dispatchGovernance(id, lease, admission.effect.effect_id, this.#validateInputs);
      await this.#execute(effect);
      const observed = this.currentRecord().effects.find(item => item.effect_id === effect.effect_id)!;
      await this.#testHost?.afterObservation?.(observed, this);
      if (observed.status !== 'SUCCEEDED' || observed.verification_status !== 'PASS') break;
    }
    this.#refreshCandidate();
  }
  #observe(effect: GovernanceEffect, observation: GovernanceObservation): GovernanceEffect {
    const { id, lease } = this.#owned();
    return this.#store.observeGovernance(id, lease, effect.effect_id, observation);
  }
  #verifyRequest(request: AnyWorkerRequest, mode: 'check' | 'first') {
    return request.schema_version === 'calibration-worker-request/v0.3' ? verifyCalibration(request, mode) : verifyProfile(request);
  }
  #scientificFacts(request: AnyWorkerRequest, analysisDigest: string): JsonObject {
    const bytes = readFileSync(join(request.output_dir, 'analysis.json'));
    if (sha256Text(bytes) !== analysisDigest) throw new Error('VERIFICATION_FAILED:analysis changed after verification');
    const analysis = JSON.parse(bytes.toString('utf8')) as CalibrationAnalysis;
    return { n: analysis.n, intercept: analysis.intercept, slope: analysis.slope, SSE: analysis.SSE,
      residual_standard_deviation: analysis.residual_standard_deviation, R2: analysis.R2, R2_status: analysis.R2_status, warnings: [...analysis.warnings] };
  }
  #modelEvidenceRoot(): string { return join(this.runtimeRoot, 'model-evidence', safeGovernanceName(this.currentV3().delegation_id)); }
  #bodyPath(path: string): string {
    const absolute = resolve(this.runtimeRoot, path), base = this.#modelEvidenceRoot();
    if (!absolute.startsWith(base + sep)) throw new Error('SCOPE_MISMATCH:model evidence path');
    assertLocalPath(absolute); return absolute;
  }
  #readModelBody(ref: { path: string; bytes: number; digest: string }): Buffer {
    if (!Number.isSafeInteger(ref.bytes) || ref.bytes < 0 || ref.bytes > 1048576) throw new Error('MODEL_BODY_LIMIT');
    const fd = openSync(this.#bodyPath(ref.path), 'r');
    try {
      const info = fstatSync(fd);
      if (!info.isFile() || info.size !== ref.bytes) throw new Error('SCOPE_MISMATCH:model evidence changed');
      const storage = Buffer.alloc(ref.bytes + 1); let count = 0;
      while (count < storage.length) { const got = readSync(fd, storage, count, storage.length - count, null); if (!got) break; count += got; }
      const bytes = storage.subarray(0, count);
      if (count !== ref.bytes || fstatSync(fd).size !== ref.bytes || sha256Text(bytes) !== ref.digest) throw new Error('SCOPE_MISMATCH:model evidence changed');
      return bytes;
    } finally { closeSync(fd); }
  }
  #verifyModelEvidence(): void {
    const record = this.currentV3();
    validateBoundCalibrationInput(record.seed.inputs.input_path as string, record.seed.inputs.input_digest as string, record.seed.inputs.input_identity as unknown as CalibrationWorkerRequest['input_identity']);
    for (const call of record.model_calls) {
      for (const ref of [call.request, call.response?.body, call.response?.partial_body]) {
        if (!ref) continue;
        this.#readModelBody(ref);
      }
      if (call.response?.text !== null && call.response?.text !== undefined && sha256Text(call.response.text) !== call.response.text_digest) throw new Error('SCOPE_MISMATCH:model explanation changed');
    }
  }
  #approvedContext(turnKind: 'proposal' | 'observation'): ApprovedTurnContext {
    const record = this.currentV3();
    const summary = record.seed.inputs.input_summary as unknown as CalibrationInputSummary;
    const metadata = record.seed.inputs.metadata as unknown as CalibrationMetadata;
    let observation: ApprovedTurnContext['observation'] = null;
    if (turnKind === 'observation') {
      const digest = scientificObservationDigestV3(record);
      const effect = record.effects.find(item => item.status === 'SUCCEEDED' && item.verification_status === 'PASS');
      if (!digest || !effect) throw new Error('VERIFICATION_FAILED:no verified scientific result');
      const request = this.#request(effect);
      const verification = this.#verifyRequest(request, 'check');
      if (verification.status !== 'PASS') throw new Error('VERIFICATION_FAILED:scientific result changed');
      const analysis = JSON.parse(readFileSync(join(request.output_dir, 'analysis.json'), 'utf8')) as CalibrationAnalysis;
      const facts: ModelFact[] = ['n', 'intercept', 'slope', 'SSE', 'residual_standard_deviation', 'R2', 'R2_status'].map(key => ({ ref: `analysis.${key}`, value: analysis[key as keyof CalibrationAnalysis] as number | string | null }));
      facts.push({ ref: 'verification.status', value: 'PASS' }, { ref: 'input.digest', value: record.seed.inputs.input_digest as string });
      observation = { resultDigest: digest, verifierRef: record.seed.capabilities[0]!.verifier_ref, status: 'PASS', facts };
    }
    return buildApprovedTurnContext({ schemaVersion: 'calibration-summary-and-results/v1', turnKind, userRequest: record.seed.goal,
      data: { rowCount: summary.n, xRange: [summary.x_min, summary.x_max], yRange: [summary.y_min, summary.y_max],
        xMeaning: metadata.x_label, yMeaning: metadata.y_label, xUnit: metadata.x_unit, yUnit: metadata.y_unit,
        formatCheck: 'PASS', duplicateXCount: summary.duplicate_x_count, duplicateObservationCount: summary.duplicate_observation_count },
      task: { inputDigest: record.seed.inputs.input_digest as string, operationRefs: record.plan.operation_refs,
        requirements: record.seed.output_requirements, planRevision: record.plan.revision, requirementsRevision: record.requirements.revision,
        controlRevision: record.revision, remainingModelAttempts: record.seed.model_policy.maxAttempts - modelSendCountV3(record), maxScientificEffects: 1 }, observation });
  }
  async #modelTurn(turnKind: 'proposal' | 'observation'): Promise<ModelCallV3 | null> {
    if (!this.#models) throw new Error('UNSUPPORTED_CAPABILITY:model configuration unavailable');
    const services = this.#models, { id, lease } = this.#owned();
    let record = this.currentV3();
    if (this.#stopping || record.control_state !== 'OPEN' || record.model_calls.some(call => ['DISPATCH_MARKED', 'UNKNOWN'].includes(call.status))) return null;
    // Credential is host-only and never serialized. Missing configuration does not spend a send attempt.
    const apiKey = services.credential();
    if (!apiKey) throw new Error('MODEL_CREDENTIAL_UNAVAILABLE:DEEPSEEK_API_KEY');
    this.#assertImplementation();
    const policy = record.seed.model_policy;
    const context = this.#approvedContext(turnKind);
    const identity = modelContextIdentityV3(record, context.observation?.resultDigest ?? null);
    let call = record.model_calls.find(item => item.status === 'PREPARED');
    let request: PreparedProviderRequest;
    if (call) {
      if (call.turn_kind !== turnKind || hashCanonical(json(call.context)) !== hashCanonical(json(identity))) {
        this.#store.finishGovernanceModelCallV3(id, lease, call.call_id, 'NOT_SENT', null, 'Prepared context is stale; explicit continuation required'); return null;
      }
      request = { endpoint: policy.binding.endpoint, method: 'POST', contentType: 'application/json',
        body: this.#readModelBody(call.request).toString('utf8'), bodyDigest: call.request.digest };
    } else {
      request = services.provider.encode(context, policy.binding, policy);
      if (request.endpoint !== policy.binding.endpoint) throw new Error('PROVIDER_BINDING_MISMATCH:endpoint');
      const callId = `call-${randomUUID()}`;
      const evidence = savePreparedRequest(this.#modelEvidenceRoot(), callId, request);
      call = this.#store.prepareGovernanceModelCallV3(id, lease, { schema_version: 'governance-model-call/v0.3', call_id: callId,
        task_id: id, turn_kind: turnKind, source_kind: services.sourceKind, context: identity,
        request: { path: relative(this.runtimeRoot, evidence.bodyRef).replace(/\\/g, '/'), digest: evidence.bodyDigest!, bytes: evidence.byteLength },
        status: 'PREPARED', send_sequence: null, prepared_at: this.#now(), sent_at: null, returned_at: null, response: null, reason: 'Exact request prepared; no network send yet' });
    }
    const selectedCall = call;
    const validate = (): void => {
      if (this.#stopping) throw new Error('AUTHORITY_CLOSED:model send while closing');
      this.#assertImplementation(); this.#verifyModelEvidence();
      const bytes = this.#readModelBody(selectedCall.request);
      if (!bytes.equals(Buffer.from(request.body, 'utf8')) || request.bodyDigest !== selectedCall.request.digest || request.endpoint !== policy.binding.endpoint) throw new Error('REQUEST_BYTES_MISMATCH');
      const current = this.currentV3();
      if (hashCanonical(json(modelContextIdentityV3(current, turnKind === 'observation' ? scientificObservationDigestV3(current) : null))) !== hashCanonical(json(selectedCall.context))) throw new Error('STALE_MODEL_CONTEXT');
    };
    services.beforeSend?.();
    this.#store.markGovernanceModelDispatchV3(id, lease, call.call_id, validate);
    this.#modelAbort = new AbortController();
    try {
      // No awaited operation between durable dispatch, the last check, and the exact transport call.
      this.#store.assertGovernanceModelSendV3(id, lease, call.call_id, validate);
      const response = await services.transport.send(request, policy, { apiKey, signal: this.#modelAbort.signal });
      const evidence = saveRecordedResponse(this.#modelEvidenceRoot(), call.call_id, response);
      const decoded = services.provider.decode(response, policy.binding);
      let reason = decoded.failureCode ?? 'Complete response parsed';
      let success = decoded.status === 'success';
      if (success && decoded.turn) {
        try { validateTurnReferences(decoded.turn, turnKind, context.task.operationRefs, context.observation?.facts.map(fact => fact.ref) ?? []); }
        catch (error) { success = false; reason = message(error); }
      }
      const body = { path: relative(this.runtimeRoot, evidence.bodyRef).replace(/\\/g, '/'), digest: (evidence.bodyDigest ?? evidence.prefixDigest)!, bytes: evidence.byteLength };
      const recordedResponse: ModelResponseV3 = { body: response.complete ? body : null, partial_body: response.complete ? null : body,
        transport_status: response.transportStatus, started_at: response.startedAt, completed_at: response.completedAt,
        received_bytes: response.receivedBytes, complete: response.complete, http_status: response.statusCode,
        provider_request_id: decoded.requestId, provider_response_id: decoded.responseId, returned_model: decoded.returnedModel,
        finish_reason: decoded.finishReason, usage: decoded.usage as unknown as JsonObject, raw_usage: decoded.rawUsage,
        text: decoded.text, text_digest: decoded.textDigest, result: success ? decoded.turn as unknown as JsonObject : null };
      record = this.currentV3();
      const expired = Date.parse(this.#now()) >= Date.parse(policy.expiresAt) || (record.grant !== null && Date.parse(this.#now()) >= record.grant.expires_at_ms);
      const stale = this.#stopping || expired || record.control_state !== 'OPEN' || hashCanonical(json(modelContextIdentityV3(record, turnKind === 'observation' ? scientificObservationDigestV3(record) : null))) !== hashCanonical(json(call.context));
      const status = !response.complete ? 'UNKNOWN' : stale ? 'STALE' : success ? 'SUCCEEDED' : 'FAILED';
      this.#store.finishGovernanceModelCallV3(id, lease, call.call_id, status, recordedResponse, stale ? 'Late response retained; current control/context prevents use' : reason);
      const recorded = this.currentV3().model_calls.find(item => item.call_id === call!.call_id)!;
      this.#testHost?.afterModelRecorded?.(recorded);
      return recorded;
    } catch (error) {
      // A committed send marker is never refunded/retried, including transport throws and fenced writers.
      const current = this.currentV3().model_calls.find(item => item.call_id === call!.call_id);
      if (current?.status === 'DISPATCH_MARKED') {
        try { this.#store.finishGovernanceModelCallV3(id, lease, current.call_id, 'UNKNOWN', null, 'Result unavailable after dispatch marker; explicit investigation required'); } catch { /* replacement owner alone may append */ }
      }
      throw error;
    } finally { this.#modelAbort = undefined; }
  }
  async #runV3(): Promise<void> {
    this.#assertImplementation();
    await this.#reconcile();
    let record = this.currentV3();
    if (record.model_calls.some(call => ['UNKNOWN', 'DISPATCH_MARKED'].includes(call.status)) || record.has_unknown || record.plan.operation_refs.length === 0) return;
    if (record.model_calls.some(call => call.status === 'SUCCEEDED' && ['need_input', 'unsupported', 'stop'].includes(String(call.response?.result?.kind)))) return;
    const pending = record.effects.find(effect => effect.status === 'INTENT_RECORDED');
    if (pending) await this.#dispatchProposalIntent(pending.effect_id);
    record = this.currentV3();
    if (record.effects.length === 0) {
      // A complete recorded response remains a fact after an interruption before source/admission.
      // Reuse only the exact still-current context; opening alone never reaches this branch.
      const identity = modelContextIdentityV3(record, null);
      const reusable = record.model_calls.findLast(call => call.turn_kind === 'proposal' && call.status === 'SUCCEEDED' &&
        call.response?.result?.kind === 'propose' && hashCanonical(json(call.context)) === hashCanonical(json(identity)));
      if (reusable) this.#verifyModelEvidence();
      const call = reusable ?? await this.#modelTurn('proposal');
      if (!call || call.status !== 'SUCCEEDED' || call.response?.result?.kind !== 'propose' || this.#stopping) return;
      const { id, lease } = this.#owned();
      const sourceId = `proposal:${call.call_id}`;
      // A committed source is immutable, including its original creation time.
      // Recovery still submits that source through the current-context admission checks.
      const source = this.currentV3().sources.find(item => item.source_record_id === sourceId) ?? this.#store.recordGovernanceProposalSourceV3(id, lease, {
        schema_version: 'governance-proposal-source/v0.3', source_record_id: sourceId, delegation_id: id,
        authenticated_subject: record.subject, source_kind: call.source_kind, proposer_ref: record.seed.model_policy.binding.providerRef,
        call_id: call.call_id, context: call.context, raw_payload: call.response.text!, raw_payload_digest: call.response.text_digest!, created_at: this.#now() });
      const admitted = await this.submitProposal(source.source_record_id);
      if (admitted.status === 'REJECTED') throw new Error(admitted.reason);
    }
    record = this.currentV3();
    if (this.#stopping || record.control_state !== 'OPEN' || !scientificObservationDigestV3(record) || buildCandidateV3(record)) return;
    await this.#modelTurn('observation');
  }
  async #execute(effect: GovernanceEffect): Promise<void> {
    let request = this.#request(effect);
    request = { ...request, synthetic_checkpoint: this.#testHost?.checkpoint?.(request) ?? false };
    try { assertLocalPath(request.output_dir); mkdirSync(request.output_dir, { recursive: true }); if (request.schema_version === 'governance-worker-request/v0.1') setupProfile(request); }
    catch (error) { this.#observe(effect, { status: 'FAILED', verification_status: 'FAIL', cancel_status: 'NONE', backend_identity: null, evidence: { setup_failed: true }, artifacts: [], reason: terminalSafe(message(error)) }); return; }
    this.#testHost?.afterSetup?.(request, this);
    // Preparation can block longer than a lease. Finish all file checks before
    // rereading current authority; no awaited or blocking work follows this check.
    try {
      this.#validateInputs(effect.action);
      const { id, lease } = this.#owned();
      this.#store.assertGovernanceWorkerLaunch(id, lease, effect.effect_id);
    } catch (error) {
      const record = this.currentRecord();
      const current = record.effects.find(item => item.effect_id === effect.effect_id);
      if (record.lease.live && record.lease.holder_id === this.#lease?.holder_id && record.lease.fencing_token === this.#lease?.fencing_token && current?.status === 'DISPATCHING') {
        // This host knows it has not spawned. Record that fact even if its lease
        // expired; a replaced writer must leave reconciliation to the new holder.
        this.#observe(current, { status: 'FAILED', verification_status: 'FAIL', cancel_status: current.cancel_status === 'NONE' ? 'NONE' : 'CONFIRMED',
          backend_identity: null, evidence: { setup_completed: true, worker_not_started: true }, artifacts: [], reason: `Worker launch refused: ${terminalSafe(message(error))}` });
      }
      throw error;
    }
    // Only fixed local Node + fixed worker. No shell, stdin, database or inherited secrets.
    if (this.#stopping) throw new Error('AUTHORITY_CLOSED:worker launch while closing');
    const child = spawn(process.execPath, [request.schema_version === 'calibration-worker-request/v0.3' ? calibrationWorkerEntryPath() : workerEntryPath(), JSON.stringify(request)], {
      cwd: request.output_dir, shell: false, env: localProcessEnvironment(), stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true,
    });
    let stdout = '', stderr = '';
    child.stdout?.on('data', (chunk: Buffer) => { stdout = (stdout + terminalSafe(chunk.toString('utf8'))).slice(0, 8192); });
    child.stderr?.on('data', (chunk: Buffer) => { stderr = (stderr + terminalSafe(chunk.toString('utf8'))).slice(0, 8192); });
    const backend = `node-child:${this.#holder}:${child.pid ?? 'spawn-failed'}:${effect.effect_id}`;
    let spawnError: string | null = null;
    child.on('error', error => { spawnError = terminalSafe(error.message); });
    const release = (): void => { if (child.connected) child.send({ type: 'release_checkpoint' }); };
    const done = new Promise<void>((resolveDone, rejectDone) => {
      child.once('close', (code, signal) => {
        void (async () => {
          if (code === 0 && existsSync(join(request.output_dir, 'receipt.json'))) await this.#testHost?.afterWorkerClosed?.(request);
          const current = this.currentRecord().effects.find(item => item.effect_id === effect.effect_id)!;
          const verification = this.#verifyRequest({ ...request, synthetic_checkpoint: false }, 'first');
          const cancel = current.cancel_status === 'REQUESTED' || current.cancel_status === 'FAILED' || current.cancel_status === 'UNKNOWN';
          const succeeded = code === 0 && verification.status === 'PASS';
          const status = succeeded ? 'SUCCEEDED' : cancel ? 'CANCELLED' : 'FAILED';
          const artifacts = verification.status === 'PASS' ? verification.artifacts.map(artifact => ({ path: relative(this.runtimeRoot, join(request.output_dir, artifact.path)).replace(/\\/g, '/'), digest: artifact.digest })) : [];
          const snapshot = this.#outputSnapshot(request.output_dir);
          // close means stdio closed and the actual owned child exited; fixed worker spawns no descendants.
          this.#observe(current, { status, cancel_status: cancel ? 'CONFIRMED' : 'NONE', verification_status: succeeded ? 'PASS' : 'FAIL',
            backend_identity: backend, artifacts, reason: succeeded ? 'Worker exited; independent verification passed' : cancel ? 'Owned child exit/close confirmed; no further business dispatch' : verification.reason,
            evidence: { exit_code: code, exit_signal: signal, close_confirmed: true, spawn_error: spawnError, stdout, stderr,
              checkpoint: request.synthetic_checkpoint ? 'INJECTED_CHECKPOINT_WAIT' : null, summary: verification.summary,
              ...(this.currentRecord().schema_version === 'governance-delegation/v0.4' && succeeded
                ? { scientific_facts: this.#scientificFacts(request, verification.artifacts.find(artifact => artifact.path === 'analysis.json')!.digest) } : {}),
              output_snapshot: snapshot, output_stable_after_close: hashCanonical(snapshot) === hashCanonical(this.#outputSnapshot(request.output_dir)) } });
        })().then(resolveDone, rejectDone).finally(() => { if (this.#active?.child === child) this.#active = undefined; });
      });
    });
    // Attach a handler before any observation can throw. The explicit await below
    // still propagates failures, including a writer being replaced after spawn.
    void done.catch(() => undefined);
    this.#active = { child, effectId: effect.effect_id, request, done, release };
    try {
      if (child.pid !== undefined) this.#observe(effect, { status: 'RUNNING', cancel_status: 'NONE', verification_status: 'NOT_CHECKED', backend_identity: backend,
        evidence: { worker_started: true, pid: child.pid ?? null, checkpoint: request.synthetic_checkpoint ? 'INJECTED_CHECKPOINT_WAIT' : null }, artifacts: [], reason: 'Actual controlled worker started' });
      child.on('message', value => {
        // The fixed IPC message is a test scheduling hint only, never a control command or approval.
        if (request.synthetic_checkpoint && value !== null && typeof value === 'object' && (value as { type?: unknown }).type === 'checkpoint') this.#testHost?.onCheckpoint?.(request, release);
      });
      await done;
    } catch (error) {
      // We retain the real child handle, even if our writer was replaced. A kill
      // request is cleanup, never evidence that another host may declare a stop.
      if (child.exitCode === null && child.signalCode === null) child.kill();
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([done.catch(() => undefined), new Promise<void>(resolveWait => { timer = setTimeout(resolveWait, this.#testHost?.cancelWaitMs ?? 5_000); })]);
      if (timer) clearTimeout(timer);
      throw error;
    }
  }
  #outputSnapshot(root: string): JsonObject {
    const values: JsonObject = {};
    if (!existsSync(root)) return values;
    const visit = (path: string): void => { for (const item of readdirSync(path, { withFileTypes: true })) {
      if (item.name === '.git') continue;
      const next = join(path, item.name);
      if (item.isDirectory()) visit(next);
      else if (item.isFile()) values[relative(root, next).replace(/\\/g, '/')] = { digest: sha256Text(readFileSync(next)), size: statSync(next).size };
    } };
    visit(root); return values;
  }
  async #reconcile(): Promise<void> {
    this.#assertImplementation();
    for (const effect of this.currentRecord().effects) {
      if (effect.status === 'INTENT_RECORDED' || effect.status === 'NOT_SENT' || effect.status === 'FAILED' || effect.status === 'CANCELLED') continue;
      if (this.#active?.effectId === effect.effect_id) continue;
      // Only recovery of an unfinished dispatch can complete its first check.
      // A later UNKNOWN or invalidated candidate never authorizes rebuilding history.
      const firstCheck = !governanceEffectTerminal(effect) && effect.reservation === 'CONSUMED' &&
        effect.observations.every(item => item.verification_status === 'NOT_CHECKED' || item.verification_status === 'UNKNOWN');
      const verification = this.#verifyRequest(this.#request(effect), firstCheck ? 'first' : 'check');
      const artifacts = verification.status === 'PASS' ? verification.artifacts.map(artifact => ({ path: relative(this.runtimeRoot, join(this.#request(effect).output_dir, artifact.path)).replace(/\\/g, '/'), digest: artifact.digest })) : [];
      const terminal = governanceEffectTerminal(effect);
      // A conflicting late readback preserves execution history, but invalidates result eligibility.
      const status = terminal ? effect.status : verification.status === 'PASS' ? 'SUCCEEDED' : verification.status === 'FAIL' ? 'FAILED' : 'UNKNOWN';
      const observation: GovernanceObservation = { status, verification_status: verification.status,
        cancel_status: effect.cancel_status === 'REQUESTED' ? (verification.status === 'PASS' ? 'CONFIRMED' : 'UNKNOWN') : effect.cancel_status,
        backend_identity: effect.backend_identity, artifacts, reason: verification.reason,
        evidence: { ...effect.evidence, recovered_without_dispatch: !terminal, summary: verification.summary,
          ...(this.currentRecord().schema_version === 'governance-delegation/v0.4' && verification.status === 'PASS'
            ? { scientific_facts: this.#scientificFacts(this.#request(effect), verification.artifacts.find(artifact => artifact.path === 'analysis.json')!.digest) } : {}) } };
      if (terminal && effect.verification_status === verification.status && hashCanonical(json(effect.artifacts)) === hashCanonical(json(artifacts))) continue;
      this.#observe(effect, observation);
    }
  }
  #refreshCandidate(): void {
    const record = this.currentRecord();
    if (record.schema_version === 'governance-delegation/v0.4') {
      const candidate = buildCandidateV4(record);
      if (candidate) { const { id, lease } = this.#owned(); this.#store.setGovernanceCandidateV4(id, lease, candidate); }
      return;
    }
    if (record.schema_version === 'governance-delegation/v0.3') {
      const candidate = buildCandidateV3(record);
      if (candidate) { this.#verifyModelEvidence(); const { id, lease } = this.#owned(); this.#store.setGovernanceCandidateV3(id, lease, candidate); }
      return;
    }
    if (record.schema_version === 'governance-delegation/v0.2') {
      const candidate = buildCandidateV2(record);
      if (candidate) { const { id, lease } = this.#owned(); this.#store.setGovernanceCandidateV2(id, lease, candidate); }
      return;
    }
    if (['CANCELLED', 'ACCEPTED'].includes(record.control_state) || record.grant === null || record.has_unknown || record.acceptance === 'REJECTED' ||
        record.effects.some(effect => !governanceEffectTerminal(effect) || ['REQUESTED', 'UNKNOWN', 'FAILED'].includes(effect.cancel_status)) ||
        record.current_scope.length === 0 || record.current_scope.some(scope => !record.effects.some(effect => governanceScopeMatches(scope, effect.action) && effect.status === 'SUCCEEDED' && effect.verification_status === 'PASS'))) return;
    const applicable = record.effects.filter(effect => record.current_scope.some(scope => governanceScopeMatches(scope, effect.action)));
    const body = { schema_version: 'governance-candidate/v0.1' as const, requirements_revision: record.requirements_revision,
      effect_ids: applicable.map(effect => effect.effect_id).sort(), artifacts: governanceCandidateArtifacts(record), summary: governanceCandidateSummary(record) };
    const { id, lease } = this.#owned();
    this.#store.setGovernanceCandidate(id, lease, { ...body, digest: governanceCandidateDigest(body) });
  }
  report(): string {
    const record = this.currentRecord();
    const output = join(this.runtimeRoot, 'views', `${safeGovernanceName(record.delegation_id)}.html`);
    if (record.schema_version === 'governance-delegation/v0.4') return writeGovernanceV4Report(record, output, this.runtimeRoot, this.currentViewV4(record));
    if (record.schema_version === 'governance-delegation/v0.3') return writeGovernanceV3Report(record, output, this.runtimeRoot);
    return record.schema_version === 'governance-delegation/v0.2'
      ? writeGovernanceV2Report(record, output, this.runtimeRoot) : writeGovernanceReport(record, output, this.runtimeRoot);
  }
  closeAdmission(): void { this.#stopping = true; this.#modelAbort?.abort(); }
  close(): Promise<void> {
    this.closeAdmission();
    this.#closing ??= this.#close();
    return this.#closing;
  }
  async #close(): Promise<void> {
    if (this.#closed) return;
    this.#stopping = true;
    this.#modelAbort?.abort();
    const ownsLease = (record: AnyGovernanceRecord): boolean => record.lease.live &&
      record.lease.holder_id === this.#lease?.holder_id && record.lease.fencing_token === this.#lease?.fencing_token;
    try {
      if (this.#id !== undefined && this.#lease !== undefined) {
        const record = this.currentRecord();
        if (ownsLease(record) && record.control_state === 'OPEN' && record.grant !== null && record.candidate === null) {
          if (record.schema_version === 'governance-delegation/v0.4') {
            const decision = { action: 'PAUSE' as const, expected_revision: record.revision, card_digest: governanceCardDigestV4(record), payload: {} };
            await this.#controlV4({ schema_version: 'governance-receipt/v0.4', receipt_id: `shutdown-${randomUUID()}`, delegation_id: record.delegation_id,
              actor_id: record.seed.owner_actor_id, controller_id: this.#testHost ? 'synthetic-test-controller/v0.1' : 'local-owner-console/v0.1',
              authn_method: this.#testHost ? 'synthetic' : 'os_user_presence', decision, decision_digest: governanceDecisionDigestV4(decision), issued_at: this.#now(),
              reason: 'Control host shutdown closes new admission; never Owner acceptance' });
          } else if (record.schema_version === 'governance-delegation/v0.3') {
            const decision = { action: 'PAUSE' as const, expected_revision: record.revision, card_digest: governanceCardDigestV3(record), payload: {} };
            await this.#controlV3({ schema_version: 'governance-receipt/v0.3', receipt_id: `shutdown-${randomUUID()}`, delegation_id: record.delegation_id,
              actor_id: record.seed.owner_actor_id, controller_id: this.#testHost ? 'synthetic-test-controller/v0.1' : 'local-owner-console/v0.1',
              authn_method: this.#testHost ? 'synthetic' : 'os_user_presence', decision, decision_digest: governanceDecisionDigestV3(decision), issued_at: this.#now(),
              reason: 'Control host shutdown closes new admission; never Owner acceptance' });
          } else if (record.schema_version === 'governance-delegation/v0.2') {
            const decision: GovernanceDecisionV2 = { action: 'PAUSE', expected_revision: record.revision, card_digest: governanceCardDigestV2(record), payload: {} };
            await this.controlV2({ schema_version: 'governance-receipt/v0.2', receipt_id: `shutdown-${randomUUID()}`, delegation_id: record.delegation_id,
              actor_id: record.seed.owner_actor_id, controller_id: this.#testHost ? 'synthetic-test-controller/v0.1' : 'local-owner-console/v0.1',
              authn_method: this.#testHost ? 'synthetic' : 'os_user_presence', decision, decision_digest: governanceDecisionDigestV2(decision),
              issued_at: this.#now(), reason: 'Control host orderly shutdown: close new admission, wait for admitted worker; not acceptance' });
          } else {
        const receipt: GovernanceReceipt = { receipt_id: `shutdown-${randomUUID()}`, delegation_id: record.delegation_id, action: 'PAUSE',
          actor_id: record.seed.owner_actor_id, controller_id: this.#testHost ? 'synthetic-test-controller/v0.1' : 'local-owner-console/v0.1',
          authn_method: this.#testHost ? 'synthetic' : 'os_user_presence', candidate_digest: governanceCardDigest(record), expected_revision: record.revision,
          issued_at: this.#now(), reason: 'Control host orderly shutdown: close new admission, wait for admitted worker; not acceptance' };
          await this.control(receipt);
          }
        }
      }
    } finally {
      // Tests must not strand an orderly exit at their artificial barrier.
      this.#active?.release();
      try { await this.#drive; await Promise.all([...this.#submissions]); } finally {
        if (this.#heartbeat) clearInterval(this.#heartbeat);
        try {
          if (this.#id !== undefined && this.#lease !== undefined && ownsLease(this.currentRecord())) this.#store.releaseGovernanceLease(this.#id, this.#lease);
        } finally {
          this.#store.close(); this.#closed = true;
        }
      }
    }
  }
}
