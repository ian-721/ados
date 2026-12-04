import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { userInfo } from 'node:os';
import { spawn, type ChildProcess } from 'node:child_process';
import { EventStore } from '../storage/event-store.js';
import { hashCanonical, sha256Text } from '../canonical/index.js';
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

export type AnyGovernanceRecord = GovernanceRecord | GovernanceRecordV2;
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
  readonly checkpoint?: (request: GovernanceWorkerRequest) => boolean;
  readonly onCheckpoint?: (request: GovernanceWorkerRequest, release: () => void) => void;
  readonly requestTermination?: (child: ChildProcess) => boolean;
  readonly cancelWaitMs?: number;
  readonly afterSetup?: (request: GovernanceWorkerRequest, coordinator: GovernanceCoordinator) => void;
  readonly afterWorkerClosed?: (request: GovernanceWorkerRequest) => void | Promise<void>;
  readonly afterObservation?: (effect: GovernanceEffect, coordinator: GovernanceCoordinator) => void | Promise<void>;
}
export interface GovernanceCoordinatorOptions {
  readonly packageRoot?: string;
  readonly runtimeRoot?: string;
  readonly testHost?: GovernanceTestHost;
}
interface ActiveWorker { child: ChildProcess; effectId: string; request: GovernanceWorkerRequest; done: Promise<void>; release: () => void }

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
  #id: string | undefined;
  #lease: GovernanceLease | undefined;
  #active: ActiveWorker | undefined;
  #drive: Promise<void> | undefined;
  readonly #submissions = new Set<Promise<GovernanceAdmission>>();
  #heartbeat: ReturnType<typeof setInterval> | undefined;
  #stopping = false;
  #closed = false;
  #heartbeatFailure: Error | undefined;

  constructor(options: GovernanceCoordinatorOptions = {}) {
    if (process.version !== 'v22.23.1') throw new Error('UNSUPPORTED_CAPABILITY:Node 22.23.1 required');
    this.packageRoot = resolve(options.packageRoot ?? process.cwd());
    this.runtimeRoot = resolve(options.runtimeRoot ?? join(this.packageRoot, '.ados-local/governance-v1'));
    // Alternate storage is a test-only facility. The production entrance has one fixed store.
    if (!options.testHost && this.runtimeRoot !== resolve(this.packageRoot, '.ados-local/governance-v1')) throw new Error('STORE_KIND_MISMATCH');
    assertLocalPath(this.runtimeRoot);
    this.#testHost = options.testHost;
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
  #currentBinding(): JsonObject { return this.currentRecord().schema_version === 'governance-delegation/v0.2' ? this.#bindingV2() : this.#binding(); }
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
      catch (error) { this.#heartbeatFailure = new Error(message(error)); this.#stopping = true; }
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
    const input = record.seed.inputs.input_path;
    const plan = planProfile(record.seed.profile_id, typeof input === 'string' ? resolve(this.packageRoot, input) : undefined);
    const params = hashCanonical({ profile_digest: plan.digest, resource: action.resource, method: plan.method });
    if (plan.digest !== record.seed.profile_digest || plan.input_digest !== action.input_digest || plan.method !== action.method ||
        plan.action_kind !== action.kind || !plan.resources.includes(action.resource) || params !== action.params_digest ||
        hashCanonical(this.#currentBinding()) !== hashCanonical(record.seed.inputs.implementation!)) throw new Error('SCOPE_MISMATCH:input, method or implementation changed; create a new delegation');
  };
  #request(effect: GovernanceEffect): GovernanceWorkerRequest {
    const record = this.currentRecord();
    const input = record.seed.inputs.input_path;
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
    this.currentV2();
    const admission = this.#store.submitGovernanceProposal(id, lease, sourceRecordId, this.#validateInputs);
    if (admission.status !== 'ADMITTED') return admission;
    return { status: 'ADMITTED', effect: await this.#dispatchProposalIntent(admission.effect.effect_id) };
  }
  async #dispatchProposalIntent(effectId: string): Promise<GovernanceEffect> {
    const { id, lease } = this.#owned();
    const effect = this.#store.dispatchGovernance(id, lease, effectId, this.#validateInputs);
    await this.#execute(effect);
    const observed = this.currentV2().effects.find(item => item.effect_id === effect.effect_id)!;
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
  async #execute(effect: GovernanceEffect): Promise<void> {
    let request = this.#request(effect);
    request = { ...request, synthetic_checkpoint: this.#testHost?.checkpoint?.(request) ?? false };
    try { assertLocalPath(request.output_dir); mkdirSync(request.output_dir, { recursive: true }); setupProfile(request); }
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
    const child = spawn(process.execPath, [workerEntryPath(), JSON.stringify(request)], {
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
          const verification = verifyProfile({ ...request, synthetic_checkpoint: false });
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
      const verification = verifyProfile(this.#request(effect));
      const artifacts = verification.status === 'PASS' ? verification.artifacts.map(artifact => ({ path: relative(this.runtimeRoot, join(this.#request(effect).output_dir, artifact.path)).replace(/\\/g, '/'), digest: artifact.digest })) : [];
      const terminal = governanceEffectTerminal(effect);
      // A conflicting late readback preserves execution history, but invalidates result eligibility.
      const status = terminal ? effect.status : verification.status === 'PASS' ? 'SUCCEEDED' : verification.status === 'FAIL' ? 'FAILED' : 'UNKNOWN';
      const observation: GovernanceObservation = { status, verification_status: verification.status,
        cancel_status: effect.cancel_status === 'REQUESTED' ? (verification.status === 'PASS' ? 'CONFIRMED' : 'UNKNOWN') : effect.cancel_status,
        backend_identity: effect.backend_identity, artifacts, reason: verification.reason,
        evidence: { ...effect.evidence, recovered_without_dispatch: !terminal, summary: verification.summary } };
      if (terminal && effect.verification_status === verification.status && hashCanonical(json(effect.artifacts)) === hashCanonical(json(artifacts))) continue;
      this.#observe(effect, observation);
    }
  }
  #refreshCandidate(): void {
    const record = this.currentRecord();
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
    return record.schema_version === 'governance-delegation/v0.2'
      ? writeGovernanceV2Report(record, output, this.runtimeRoot) : writeGovernanceReport(record, output, this.runtimeRoot);
  }
  async close(): Promise<void> {
    if (this.#closed) return;
    this.#stopping = true;
    const ownsLease = (record: AnyGovernanceRecord): boolean => record.lease.live &&
      record.lease.holder_id === this.#lease?.holder_id && record.lease.fencing_token === this.#lease?.fencing_token;
    try {
      if (this.#id !== undefined && this.#lease !== undefined) {
        const record = this.currentRecord();
        if (ownsLease(record) && record.control_state === 'OPEN' && record.grant !== null && record.candidate === null) {
          if (record.schema_version === 'governance-delegation/v0.2') {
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
