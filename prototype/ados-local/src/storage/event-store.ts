import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import { canonicalJson, hashCanonical } from "../canonical/index.js";
import {
  trustNumber,
  type JsonObject,
  type JsonValue,
  type RunProjection,
  type RunSeed,
  type RunState,
  type TrustLevel,
  type WriterLease,
} from "../types.js";
import { BetterSqlite3Driver } from "./better-sqlite3-driver.js";
import type { SqlRow, StorageDriver } from "./driver.js";
import { evaluateAdmission, evaluateLogicalAdmission, parseGovernanceAction, type GovernanceAction, type GovernanceGrant } from '../authority/governance.js';
import {
  governanceActionDigest, governanceCardDigest, governanceEffectTerminal, governanceScopeMatches,
  type GovernanceAdmission, type GovernanceCandidate, type GovernanceEffect, type GovernanceLease,
  type GovernanceObservation, type GovernanceReceipt, type GovernanceRecord, type GovernanceRestriction, type GovernanceSeed,
} from '../governance/storage-types.js';
import { assertGovernanceCandidate, validateGovernanceObservation } from '../governance/storage-reducer.js';
import { reduceVersionedGovernanceEvent, governanceEventVersion, readVersionedGovernanceRecord, type AnyGovernanceRecord } from '../governance/version-dispatcher.js';
import { governanceCardDigestV2, type GovernanceRecordV2, type GovernanceSeedV2, type GovernanceReceiptV2, type GovernanceCandidateV2, type PlanV2, type ProposalSourceV2, type ProposalLinkV2 } from '../governance/v2-types.js';
import { validateSeedV2, validateReceiptV2, validateSourceV2, validatePlanV2, actionFromSourceV2, actionFromOperationV2 } from '../governance/v2-wire.js';
import { assertGovernanceCandidateV2 } from '../governance/v2-reducer.js';
import { governanceCardDigestV3, type GovernanceRecordV3, type GovernanceSeedV3, type GovernanceReceiptV3, type GovernanceCandidateV3, type PlanV3, type ProposalSourceV3, type ModelCallV3, type PreparedModelCallV3, type ModelResponseV3 } from '../governance/v3-types.js';
import { validateSeedV3, validateReceiptV3, validateSourceV3, validatePlanV3, actionFromSourceV3, actionFromOperationV3, validateModelCallV3 } from '../governance/v3-wire.js';
import { assertGovernanceCandidateV3, assertModelAdmissionV3 } from '../governance/v3-reducer.js';
import { governanceCardDigestV4, semanticContextDigestV4, nativeInvocationKeyV4, type GovernanceRecordV4, type GovernanceSeedV4, type GovernanceReceiptV4, type GovernanceCandidateV4, type PlanV4, type ExternalSourceV4, type ExternalProposalArguments } from '../governance/v4-types.js';
import { validateSeedV4, validateReceiptV4, validateSourceV4, validatePlanV4, actionFromSourceV4, actionFromOperationV4 } from '../governance/v4-wire.js';
import { assertGovernanceCandidateV4 } from '../governance/v4-reducer.js';
import { applyAndVerifyMigrations, verifyExistingMigrations, type MigrationIdentity } from "./migrations.js";

interface EventRow extends SqlRow {
  readonly seq: number;
  readonly event_id: string;
  readonly run_id: string;
  readonly event_type: string;
  readonly payload_jcs: string;
  readonly occurred_at: string;
  readonly idempotency_key: string;
  readonly prev_hash: string | null;
  readonly event_hash: string;
  readonly fencing_token: number;
}

interface RunRow extends SqlRow, RunProjection {}
interface LeaseRow extends SqlRow, WriterLease {}

interface ObligationRow extends SqlRow {
  readonly run_id: string;
  readonly obligation_id: string;
  readonly category: "engineering" | "product_candidate" | "publication" | "owner";
  readonly verifier_id: string;
  readonly minimum_trust: number;
  readonly status: "PENDING" | "SATISFIED" | "FAILED" | "BLOCKED";
  readonly achieved_trust: number | null;
  readonly last_event_seq: number;
}

interface AppendedEvent {
  readonly seq: number;
  readonly eventId: string;
  readonly eventHash: string;
  readonly occurredAt: string;
}

export interface StoreOptions {
  readonly storeKind?: 'governance-v1';
  readonly readonly?: boolean;
  readonly migrationsDirectory?: string;
  readonly now?: () => string;
  readonly idFactory?: (prefix: string) => string;
}

export interface CreateRunResult {
  readonly disposition: "CREATED" | "DUPLICATE_RECONCILED";
  readonly run: RunProjection;
  readonly lease: WriterLease;
}

interface IntakeEventRow extends SqlRow {
  readonly seq: number;
  readonly event_id: string;
  readonly activation_id: string;
  readonly event_type: string;
  readonly occurred_at: string;
  readonly previous_digest: string | null;
  readonly event_digest: string;
  readonly payload_json: string;
}

interface AuthenticatedIntakeRow extends SqlRow {
  readonly activation_id: string;
  readonly activation_request_id: string;
  readonly activation_request_digest: string;
  readonly activation_receipt_id: string;
  readonly activation_status: string;
  readonly activation_created_at: string;
  readonly activation_last_event: number;
  readonly request_json: string;
  readonly receipt_id: string;
  readonly actor_id: string;
  readonly authn_method: string;
  readonly action: string;
  readonly authorization: string;
  readonly approval_ref: string;
  readonly owner_turn_digest: string;
  readonly receipt_request_digest: string;
  readonly approved_at: string;
  readonly challenge_requested_authorization: string;
  readonly challenge_request_id: string;
  readonly challenge_request_digest: string;
  readonly challenge_receipt_id: string | null;
}

interface DispatchApprovalRow extends SqlRow {
  readonly receipt_id: string;
  readonly run_id: string;
  readonly authn_method: string;
  readonly authorization: string;
  readonly request_digest: string;
}

export interface ActivationDispatchBindingInput {
  readonly dispatch_id: string;
  readonly activation_id: string;
  readonly resolver_profile_id: "resolver.fixture-single-running-objective";
  readonly resolver_profile_version: "0.1.0-public.1" | "0.1.1-public.1";
  readonly resolver_capability_digest: string;
  readonly resolution_digest: string;
  readonly repository_full_name: "fixture.invalid/ados-fixture-delivery";
  readonly repository_id: string;
  readonly objective_ref: "fixture.invalid/ados-fixture-delivery#3" | "fixture.invalid/ados-fixture-delivery#5";
  readonly objective_digest: string;
  readonly project_harness_ref:
    | "fixture.invalid/ados-fixture-delivery@e75d162750acf4775a7a1ba1d1955ca9d60bc73f#docs/HARNESS.md"
    | "fixture.invalid/ados-fixture-delivery@4e772e775cbc843420c8580fcff8a85c92754bdd#docs/HARNESS.md";
  readonly harness_digest: string;
  readonly base_sha:
    | "e75d162750acf4775a7a1ba1d1955ca9d60bc73f"
    | "4e772e775cbc843420c8580fcff8a85c92754bdd";
  readonly execution_profile_id: "executor.codex-app-server.fixture-v0.1";
  readonly execution_profile_version: "0.1.0-public.1" | "0.1.0-slice4-repair-public.1";
  readonly execution_capability_digest: string;
  readonly seed: RunSeed;
  readonly fault?: "before_commit" | "after_commit";
}

export interface ActivationDispatchBindingRecord extends SqlRow {
  readonly dispatch_id: string;
  readonly activation_id: string;
  readonly request_id: string;
  readonly request_digest: string;
  readonly receipt_id: string;
  readonly resolver_profile_id: string;
  readonly resolver_profile_version: string;
  readonly resolver_capability_digest: string;
  readonly resolution_digest: string;
  readonly repository_full_name: string;
  readonly repository_id: string;
  readonly objective_ref: string;
  readonly objective_digest: string;
  readonly project_harness_ref: string;
  readonly harness_digest: string;
  readonly base_sha: string;
  readonly execution_profile_id: string;
  readonly execution_profile_version: string;
  readonly execution_capability_digest: string;
  readonly run_id: string;
  readonly envelope_digest: string;
  readonly bound_at: string;
  readonly last_event_seq: number;
}

export interface BindActivationResult extends CreateRunResult {
  readonly binding: ActivationDispatchBindingRecord;
  readonly receipt: OwnerReceiptInput;
}

export interface VerifierReceiptInput {
  readonly verifier_receipt_id: string;
  readonly obligation_id: string;
  readonly verifier_id: string;
  readonly trust_level: TrustLevel;
  readonly result: "PASS" | "FAIL" | "BLOCKED" | "NOT_APPLICABLE";
  readonly input_digest: string;
  readonly result_digest: string;
  readonly evidence_ref: string;
}

export interface OwnerReceiptInput {
  readonly receipt_id: string;
  readonly actor_id: string;
  readonly authn_method:
    | "local_extension_confirm"
    | "os_user_presence"
    | "platform_signed"
    | "external_owner_record";
  readonly action: "approve_delivery";
  readonly authorization: "DISCOVERY" | "PLAN" | "IMPLEMENT" | "MERGE" | "RELEASE";
  readonly approval_ref: string;
  readonly owner_turn_digest: string;
  readonly request_digest: string;
  readonly approved_at: string;
}

export interface OwnerCancellationReceiptInput {
  readonly receipt_id: string;
  readonly actor_id: string;
  readonly authn_method: "local_extension_confirm" | "os_user_presence";
  readonly action: "cancel_run";
  readonly run_id: string;
  readonly envelope_digest: string;
  readonly challenge_binding_digest: string;
  readonly reason_digest: string;
  readonly decided_at: string;
  readonly idempotency_key: string;
}

export interface OwnerCancellationReceiptRecord extends OwnerCancellationReceiptInput {
  readonly receipt_digest: string;
}

export interface EvidenceInput {
  readonly evidence_id: string;
  readonly candidate_revision: number;
  readonly request_digest: string;
  readonly objective_digest: string;
  readonly envelope_digest: string;
  readonly candidate_digest: string;
  readonly product_acceptance_status: "PENDING_OWNER" | "ACCEPTED" | "REJECTED";
}

export interface ArtifactInput {
  readonly artifact_id: string;
  readonly kind: string;
  readonly location: string;
  readonly artifact_digest: string;
}

export interface WorkspaceFactInput {
  readonly repository_full_name: string;
  readonly base_sha: string;
  readonly branch_name: string;
  readonly worktree_path_digest: string;
  readonly candidate_sha: string | null;
  readonly candidate_revision: number;
  readonly status: "BOUND" | "MUTATED" | "VERIFIED" | "PUBLISHED";
}

export interface ExternalEffectIntentInput {
  readonly outbox_id: string;
  readonly effect_kind: string;
  readonly identity_key: string;
  readonly target_ref: string;
  readonly candidate_sha: string | null;
  readonly payload: JsonObject;
}

export interface ExternalEffectResultInput {
  readonly outbox_id: string;
  readonly effect_kind: string;
  readonly identity_key: string;
  readonly result_ref: string;
  readonly readback_digest: string;
}

export interface EvidenceCorrectionInput {
  readonly evidence_outbox_id: string;
  readonly correction_outbox_id: string;
  readonly identity_key: string;
  readonly candidate_sha: string;
  readonly comment_id: number;
  readonly comment_url: string;
  readonly prior_manifest_digest: string;
  readonly corrected_manifest_digest: string;
  readonly corrected_comment_readback_digest: string;
}

export interface PublicationRecord {
  readonly run_id: string;
  readonly effect_kind: string;
  readonly identity_key: string;
  readonly outbox_id: string;
  readonly target_ref: string;
  readonly candidate_sha: string | null;
  readonly status: "INTENT_COMMITTED" | "CONFIRMED";
  readonly result_ref: string | null;
  readonly readback_digest: string | null;
  readonly last_event_seq: number;
}

export interface WorkspaceRecord extends WorkspaceFactInput {
  readonly run_id: string;
  readonly last_event_seq: number;
}

export interface SessionRecord {
  readonly run_id: string;
  readonly profile_id: string;
  readonly thread_id: string;
  readonly turn_id: string | null;
  readonly status: string;
  readonly capability_digest: string;
  readonly last_event_seq: number;
}

export interface StoreSummary {
  readonly run: RunProjection;
  readonly lease: WriterLease;
  readonly event_count: number;
  readonly chain_head: string;
  readonly obligations: readonly ObligationRow[];
  readonly approval_count: number;
  readonly verifier_receipt_count: number;
  readonly artifact_count: number;
  readonly evidence_count: number;
  readonly session_count: number;
  readonly outbox_count: number;
  readonly workspace_count: number;
  readonly publication_count: number;
}

export interface EventTimelineItem {
  readonly seq: number;
  readonly event_type: string;
  readonly occurred_at: string;
  readonly event_hash: string;
}

export interface VerifierReceiptRecord {
  readonly verifier_receipt_id: string;
  readonly obligation_id: string;
  readonly verifier_id: string;
  readonly trust_level: number;
  readonly result: string;
  readonly input_digest: string;
  readonly result_digest: string;
  readonly evidence_ref: string;
}

const transitions: Readonly<Record<RunState, readonly RunState[]>> = {
  PREPARED: ["EXECUTING", "BLOCKED", "CANCELLED"],
  EXECUTING: ["WAITING_OWNER", "VERIFYING", "BLOCKED", "FAILED", "CANCELLED"],
  WAITING_OWNER: ["EXECUTING", "BLOCKED", "CANCELLED"],
  VERIFYING: ["EXECUTING", "PUBLISHING", "BLOCKED", "FAILED", "CANCELLED"],
  PUBLISHING: ["OWNER_REVIEW", "BLOCKED", "FAILED"],
  BLOCKED: ["EXECUTING", "VERIFYING", "PUBLISHING", "CANCELLED"],
  FAILED: ["EXECUTING", "VERIFYING", "PUBLISHING", "CANCELLED"],
  OWNER_REVIEW: ["EXECUTING", "DONE", "CANCELLED"],
  CANCELLED: [],
  DONE: [],
};

function asJson(value: unknown): JsonValue {
  return value as JsonValue;
}

function numberValue(value: number | bigint): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) {
    throw new Error("SQLITE_INTEGER_OUT_OF_RANGE");
  }
  return result;
}

export class EventStore {
  readonly #driver: StorageDriver;
  readonly #governance: boolean;
  readonly #readonly: boolean;
  readonly #injectedGovernanceClock: boolean;
  #governanceTimeHighWater = 0;
  // A newly persisted source can finish only its current process-local intake.
  // This is a one-shot identity claim, not durable work or another queue.
  readonly #externalIntakesV4 = new WeakMap<ExternalSourceV4, { readonly sourceId: string; readonly holderId: string; readonly fence: number }>();
  #transactionMode: 'read' | 'write' | undefined;
  readonly #now: () => string;
  readonly #idFactory: (prefix: string) => string;
  public readonly migrations: readonly MigrationIdentity[];

  public constructor(databasePath: string, options: StoreOptions = {}) {
    this.#governance = options.storeKind === 'governance-v1';
    this.#injectedGovernanceClock = options.now !== undefined;
    this.#readonly = options.readonly ?? false;
    if (this.#readonly && !existsSync(databasePath)) throw new Error('STORE_KIND_MISMATCH');
    if (!this.#readonly) mkdirSync(dirname(databasePath), { recursive: true });
    this.#now = options.now ?? (() => new Date().toISOString());
    this.#idFactory = options.idFactory ?? ((prefix) => `${prefix}-${randomUUID()}`);
    this.#driver = new BetterSqlite3Driver(databasePath, { readonly: this.#readonly, fileMustExist: this.#readonly });
    try {
      const tables = this.#driver.all<{ readonly name: string }>("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
      const marked = tables.some(t => t.name === 'governance_store');
      if (this.#governance) {
        if ((tables.length > 0 && !marked) || (this.#readonly && !marked)) throw new Error('STORE_KIND_MISMATCH');
        if (marked) {
          const marker = this.#driver.get<{ readonly store_kind: string; readonly schema_version: string }>('SELECT store_kind,schema_version FROM governance_store WHERE singleton=1');
          if (marker?.store_kind !== 'governance-v1' || marker.schema_version !== 'governance-store/v0.1') throw new Error('STORE_KIND_MISMATCH');
        }
      } else if (marked) throw new Error('STORE_KIND_MISMATCH');
      if (this.#readonly) {
        this.#driver.pragma('foreign_keys = ON');
        this.#driver.pragma('busy_timeout = 5000');
        this.#driver.pragma('trusted_schema = OFF');
        this.migrations = verifyExistingMigrations(this.#driver, options.migrationsDirectory ?? join(process.cwd(), 'migrations'), this.#governance ? 7 : 3);
        this.verifySchema();
        return;
      }
      this.#establishPragmas();
      this.migrations = applyAndVerifyMigrations(
        this.#driver,
        options.migrationsDirectory ?? join(process.cwd(), "migrations"),
        this.#now,
        this.#governance ? 7 : 3,
      );
      this.verifyPragmas();
      this.verifySchema();
    } catch (error) {
      this.#driver.close();
      throw error;
    }
  }

  #establishPragmas(): void {
    this.#driver.pragma("journal_mode = WAL");
    this.#driver.pragma("synchronous = FULL");
    this.#driver.pragma("foreign_keys = ON");
    this.#driver.pragma("busy_timeout = 5000");
    this.#driver.pragma("trusted_schema = OFF");
  }

  public verifyPragmas(): Record<string, string | number> {
    const readback = {
      journal_mode: String(this.#driver.pragma("journal_mode", true)).toLowerCase(),
      synchronous: Number(this.#driver.pragma("synchronous", true)),
      foreign_keys: Number(this.#driver.pragma("foreign_keys", true)),
      trusted_schema: Number(this.#driver.pragma("trusted_schema", true)),
      busy_timeout: Number(this.#driver.pragma("busy_timeout", true)),
    };
    if (
      readback.journal_mode !== "wal" ||
      readback.synchronous !== 2 ||
      readback.foreign_keys !== 1 ||
      readback.trusted_schema !== 0 ||
      readback.busy_timeout < 5000
    ) {
      throw new Error(`PRAGMA_MISMATCH:${JSON.stringify(readback)}`);
    }
    return readback;
  }

  public verifySchema(): void {
    const dispatchMigrationApplied = (this.#driver.get<{ readonly count: number }>(
      "SELECT count(*) AS count FROM schema_migrations WHERE version = 5 AND name = '0005_activation_dispatch.sql'",
    )?.count ?? 0) === 1;
    const requiredTables = new Set([
      "schema_migrations",
      "events",
      "runs",
      "lease_counters",
      "leases",
      "obligations",
      "approvals",
      "verifier_receipts",
      "artifacts",
      "evidence_records",
      "sessions",
      "outbox",
      "workspaces",
      "publications",
      "projection_meta",
    ]);
    if (dispatchMigrationApplied) requiredTables.add("activation_dispatch_bindings");
    if (this.#governance) for (const table of ['governance_store','governance_delegations','governance_effects','governance_leases']) requiredTables.add(table);
    const tables = this.#driver.all<{ readonly name: string; readonly sql: string }>(
      "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    );
    for (const table of tables) {
      requiredTables.delete(table.name);
      if (!/\)\s*STRICT\s*;?$/i.test(table.sql)) {
        throw new Error(`SCHEMA_TABLE_NOT_STRICT:${table.name}`);
      }
    }
    if (requiredTables.size > 0) {
      throw new Error(`SCHEMA_TABLE_MISSING:${[...requiredTables].sort().join(",")}`);
    }
    const triggers = new Set(
      this.#driver
        .all<{ readonly name: string }>("SELECT name FROM sqlite_master WHERE type = 'trigger'")
        .map((row) => row.name),
    );
    const requiredTriggers = [
      "events_no_update",
      "events_no_delete",
      "migrations_no_update",
      "migrations_no_delete",
    ];
    if (dispatchMigrationApplied) {
      requiredTriggers.push(
        "activation_dispatch_bindings_no_update",
        "activation_dispatch_bindings_no_delete",
      );
    }
    if (this.#governance) requiredTriggers.push('governance_store_no_update','governance_store_no_delete');
    for (const trigger of requiredTriggers) {
      if (!triggers.has(trigger)) {
        throw new Error(`SCHEMA_TRIGGER_MISSING:${trigger}`);
      }
    }
  }

  #transaction<T>(operation: () => T, mode: 'read' | 'write' = 'write'): T {
    if (mode === 'write' && this.#readonly) throw new Error('READ_ONLY_STORE');
    // Verification inside a write transaction must inspect that same snapshot.
    // A read snapshot never permits a nested write or silently upgrades its lock.
    if (this.#transactionMode !== undefined) {
      if (mode === 'read') return operation();
      throw new Error('NESTED_WRITE_TRANSACTION');
    }
    this.#driver.exec(mode === 'write' ? 'BEGIN IMMEDIATE' : 'BEGIN');
    this.#transactionMode = mode;
    try {
      const result = operation();
      this.#driver.exec("COMMIT");
      return result;
    } catch (error) {
      this.#driver.exec("ROLLBACK");
      throw error;
    } finally {
      this.#transactionMode = undefined;
    }
  }

  #appendEvent(
    runId: string,
    eventType: string,
    payload: JsonObject,
    idempotencyKey: string,
    fencingToken: number,
    occurredAt = this.#now(),
  ): AppendedEvent {
    const duplicate = this.#driver.get<{ readonly event_hash: string }>(
      "SELECT event_hash FROM events WHERE idempotency_key = ?",
      [idempotencyKey],
    );
    if (duplicate !== undefined) {
      throw new Error(`DUPLICATE_EVENT:${idempotencyKey}`);
    }
    const previous = this.#driver.get<{ readonly event_hash: string }>(
      "SELECT event_hash FROM events WHERE run_id = ? ORDER BY seq DESC LIMIT 1",
      [runId],
    );
    let boundPayload: JsonObject;
    if (runId.startsWith('gov:') || eventType.startsWith('governance.')) {
      if (!this.#governance || !runId.startsWith('gov:')) throw new Error('EVENT_BINDING_INVALID');
      const version = governanceEventVersion(eventType);
      const binding = payload.event_binding as JsonObject | undefined;
      if (payload.schema_version !== `governance-event/${version}` || binding?.binding_version !== `governance-binding/${version}` ||
          binding.subject_kind !== 'governance-delegation' || binding.delegation_id !== runId ||
          !/^sha256:[0-9a-f]{64}$/.test(String(binding.pinned_digest)) || !Number.isSafeInteger(binding.revision)) throw new Error('EVENT_BINDING_INVALID');
      boundPayload = payload;
    } else {
    if (this.#governance) throw new Error('STORE_KIND_MISMATCH');
    const existingRun = this.#driver.get<{
      readonly objective_ref: string;
      readonly objective_digest: string;
      readonly envelope_digest: string;
      readonly candidate_revision: number;
    }>(
      "SELECT objective_ref, objective_digest, envelope_digest, candidate_revision FROM runs WHERE run_id = ?",
      [runId],
    );
    const binding = {
      objective_ref: existingRun?.objective_ref ?? String(payload.objective_ref ?? ""),
      objective_digest: existingRun?.objective_digest ?? String(payload.objective_digest ?? ""),
      envelope_digest: existingRun?.envelope_digest ?? String(payload.envelope_digest ?? ""),
      candidate_revision: existingRun?.candidate_revision ?? Number(payload.candidate_revision),
    };
    if (
      binding.objective_ref.length === 0 ||
      !/^sha256:[0-9a-f]{64}$/.test(binding.objective_digest) ||
      !/^sha256:[0-9a-f]{64}$/.test(binding.envelope_digest) ||
      !Number.isSafeInteger(binding.candidate_revision) ||
      binding.candidate_revision < 1
    ) {
      throw new Error(`EVENT_BINDING_INVALID:${runId}`);
    }
    boundPayload = {
      ...payload,
      event_binding: binding,
    };
    }
    const eventId = this.#idFactory("evt");
    const prevHash = previous?.event_hash ?? null;
    const eventBody: JsonObject = {
      event_id: eventId,
      run_id: runId,
      event_type: eventType,
      payload: boundPayload,
      occurred_at: occurredAt,
      idempotency_key: idempotencyKey,
      prev_hash: prevHash,
      fencing_token: fencingToken,
    };
    const eventHash = hashCanonical(eventBody);
    const result = this.#driver.run(
      `INSERT INTO events(
        event_id, run_id, event_type, payload_jcs, occurred_at,
        idempotency_key, prev_hash, event_hash, fencing_token
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        eventId,
        runId,
        eventType,
        canonicalJson(boundPayload),
        occurredAt,
        idempotencyKey,
        prevHash,
        eventHash,
        fencingToken,
      ],
    );
    const seq = numberValue(result.lastInsertRowid);
    this.#driver.run(
      "UPDATE projection_meta SET last_event_seq = ?, last_event_hash = ? WHERE singleton = 1",
      [seq, eventHash],
    );
    return { seq, eventId, eventHash, occurredAt };
  }

  #getRunRow(runId: string): RunRow {
    const run = this.#driver.get<RunRow>("SELECT * FROM runs WHERE run_id = ?", [runId]);
    if (run === undefined) {
      throw new Error(`RUN_NOT_FOUND:${runId}`);
    }
    return run;
  }

  #getLeaseRow(runId: string): LeaseRow {
    const lease = this.#driver.get<LeaseRow>("SELECT * FROM leases WHERE run_id = ?", [runId]);
    if (lease === undefined) {
      throw new Error(`LEASE_NOT_FOUND:${runId}`);
    }
    return lease;
  }

  #assertWriter(runId: string, holderId: string, fencingToken: number): {
    readonly run: RunRow;
    readonly lease: LeaseRow;
  } {
    const run = this.#getRunRow(runId);
    const lease = this.#getLeaseRow(runId);
    if (
      lease.live !== 1 ||
      lease.holder_id !== holderId ||
      lease.fencing_token !== fencingToken ||
      run.fencing_token !== fencingToken
    ) {
      throw new Error(`FENCING_REJECTED:${runId}`);
    }
    return { run, lease };
  }

  #reconcileRunSeed(seed: RunSeed): CreateRunResult | null {
    const existing = this.#driver.get<RunRow>(
      "SELECT * FROM runs WHERE request_id = ?",
      [seed.request_id],
    );
    if (existing !== undefined) {
      if (
        existing.run_id !== seed.run_id ||
        existing.objective_ref !== seed.objective_ref ||
        existing.request_digest !== seed.request_digest ||
        existing.objective_digest !== seed.objective_digest ||
        existing.envelope_digest !== seed.envelope_digest
      ) {
        throw new Error(`REQUEST_STATE_DRIFT:${seed.request_id}`);
      }
      return {
        disposition: "DUPLICATE_RECONCILED",
        run: existing,
        lease: this.#getLeaseRow(existing.run_id),
      };
    }
    return null;
  }

  #createRunLocked(seed: RunSeed): CreateRunResult {
    const held = this.#driver.get<LeaseRow>(
      "SELECT * FROM leases WHERE lease_key = ? AND live = 1",
      [seed.lease_key],
    );
    if (held !== undefined) {
      throw new Error(`LEASE_HELD:${seed.lease_key}`);
    }
    const counter = this.#driver.get<{ readonly last_token: number }>(
      "SELECT last_token FROM lease_counters WHERE lease_key = ?",
      [seed.lease_key],
    );
    const fencingToken = (counter?.last_token ?? 0) + 1;
    this.#driver.run(
      `INSERT INTO lease_counters(lease_key, last_token) VALUES (?, ?)
       ON CONFLICT(lease_key) DO UPDATE SET last_token = excluded.last_token`,
      [seed.lease_key, fencingToken],
    );
    const at = this.#now();
    const expiresAt = new Date(Date.parse(at) + seed.ttl_seconds * 1000).toISOString();
    const obligationPayload = seed.obligations.map((obligation) => ({
      obligation_id: obligation.obligation_id,
      category: obligation.category,
      verifier_id: obligation.verifier_id,
      minimum_trust: trustNumber[obligation.minimum_trust],
    }));
    const payload: JsonObject = {
      request_id: seed.request_id,
      objective_id: seed.objective_id,
      objective_ref: seed.objective_ref,
      request_digest: seed.request_digest,
      objective_digest: seed.objective_digest,
      envelope_digest: seed.envelope_digest,
      candidate_revision: 1,
      generation: seed.generation,
      lease_key: seed.lease_key,
      holder_id: seed.holder_id,
      expires_at: expiresAt,
      obligations: asJson(obligationPayload),
      outbox: {
        outbox_id: `${seed.run_id}:prepared`,
        kind: "RUN_PREPARED",
        status: "PENDING",
      },
    };
    const event = this.#appendEvent(
      seed.run_id,
      "RUN_PREPARED",
      payload,
      `${seed.run_id}:prepare`,
      fencingToken,
      at,
    );
    this.#driver.run(
      `INSERT INTO runs(
        run_id, request_id, objective_id, objective_ref, request_digest, objective_digest,
        envelope_digest, generation, state, candidate_revision, fencing_token,
        updated_at, last_event_seq, last_event_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PREPARED', 1, ?, ?, ?, ?)`,
      [
        seed.run_id,
        seed.request_id,
        seed.objective_id,
        seed.objective_ref,
        seed.request_digest,
        seed.objective_digest,
        seed.envelope_digest,
        seed.generation,
        fencingToken,
        at,
        event.seq,
        event.eventHash,
      ],
    );
    this.#driver.run(
      `INSERT INTO leases(
        lease_key, run_id, holder_id, fencing_token, heartbeat_at, expires_at, live
      ) VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [seed.lease_key, seed.run_id, seed.holder_id, fencingToken, at, expiresAt],
    );
    for (const obligation of seed.obligations) {
      this.#driver.run(
        `INSERT INTO obligations(
          run_id, obligation_id, category, verifier_id, minimum_trust,
          status, achieved_trust, last_event_seq
        ) VALUES (?, ?, ?, ?, ?, 'PENDING', NULL, ?)`,
        [
          seed.run_id,
          obligation.obligation_id,
          obligation.category,
          obligation.verifier_id,
          trustNumber[obligation.minimum_trust],
          event.seq,
        ],
      );
    }
    this.#driver.run(
      `INSERT INTO outbox(outbox_id, run_id, kind, payload_jcs, status, event_seq)
       VALUES (?, ?, 'RUN_PREPARED', ?, 'PENDING', ?)`,
      [
        `${seed.run_id}:prepared`,
        seed.run_id,
        canonicalJson({ run_id: seed.run_id, state: "PREPARED" }),
        event.seq,
      ],
    );
    return {
      disposition: "CREATED",
      run: this.#getRunRow(seed.run_id),
      lease: this.#getLeaseRow(seed.run_id),
    };
  }

  public createRun(seed: RunSeed): CreateRunResult {
    return this.#transaction(() => this.#reconcileRunSeed(seed) ?? this.#createRunLocked(seed));
  }

  #verifyIntakeEventChain(): void {
    const events = this.#driver.all<IntakeEventRow>("SELECT * FROM intake_events ORDER BY seq");
    let previous: string | null = null;
    for (const event of events) {
      const expected = hashCanonical({
        event_id: event.event_id,
        activation_id: event.activation_id,
        event_type: event.event_type,
        occurred_at: event.occurred_at,
        previous_digest: previous,
        payload: JSON.parse(event.payload_json) as JsonValue,
      });
      if (event.previous_digest !== previous || event.event_digest !== expected) {
        throw new Error(`INTAKE_EVENT_CHAIN_INVALID:${event.event_id}`);
      }
      previous = event.event_digest;
    }
    const counts = this.#driver.get<{
      readonly requests: number;
      readonly receipts: number;
      readonly activations: number;
      readonly events: number;
    }>(`SELECT
      (SELECT count(*) FROM approved_delivery_requests) AS requests,
      (SELECT count(*) FROM intake_receipts) AS receipts,
      (SELECT count(*) FROM activations) AS activations,
      (SELECT count(*) FROM intake_events) AS events`);
    if (
      counts === undefined ||
      counts.requests !== counts.receipts ||
      counts.requests !== counts.activations ||
      counts.requests !== counts.events
    ) {
      throw new Error("INTAKE_PROJECTION_CARDINALITY_DRIFT");
    }
  }

  #authenticatedImplementIntake(activationId: string): {
    readonly request: JsonObject;
    readonly receipt: OwnerReceiptInput;
    readonly row: AuthenticatedIntakeRow;
    readonly event: IntakeEventRow;
  } {
    this.#verifyIntakeEventChain();
    const row = this.#driver.get<AuthenticatedIntakeRow>(
      `SELECT
        a.activation_id,
        a.request_id AS activation_request_id,
        a.request_digest AS activation_request_digest,
        a.receipt_id AS activation_receipt_id,
        a.status AS activation_status,
        a.created_at AS activation_created_at,
        a.last_intake_event AS activation_last_event,
        d.request_json,
        r.receipt_id,
        r.actor_id,
        r.authn_method,
        r.action,
        r.authorization,
        r.approval_ref,
        r.owner_turn_digest,
        r.request_digest AS receipt_request_digest,
        r.approved_at,
        c.requested_authorization AS challenge_requested_authorization,
        c.request_id AS challenge_request_id,
        c.request_digest AS challenge_request_digest,
        c.receipt_id AS challenge_receipt_id
      FROM activations a
      JOIN approved_delivery_requests d ON d.request_id = a.request_id
      JOIN intake_receipts r ON r.receipt_id = a.receipt_id
      JOIN intake_challenges c ON c.challenge_id = r.challenge_id
      WHERE a.activation_id = ?`,
      [activationId],
    );
    if (row === undefined) {
      throw new Error(`BLOCKED_DISPATCH_ACTIVATION_NOT_FOUND:${activationId}`);
    }
    const request = JSON.parse(row.request_json) as JsonObject;
    const receipt: OwnerReceiptInput = {
      receipt_id: row.receipt_id,
      actor_id: row.actor_id,
      authn_method: row.authn_method as OwnerReceiptInput["authn_method"],
      action: row.action as OwnerReceiptInput["action"],
      authorization: row.authorization as OwnerReceiptInput["authorization"],
      approval_ref: row.approval_ref,
      owner_turn_digest: row.owner_turn_digest,
      request_digest: row.receipt_request_digest,
      approved_at: row.approved_at,
    };
    const requestReceipt = request.owner_authorization_receipt;
    if (
      row.activation_status !== "APPROVED_NOT_DISPATCHED" ||
      row.challenge_requested_authorization !== "IMPLEMENT" ||
      row.authorization !== "IMPLEMENT" ||
      row.authn_method !== "local_extension_confirm" ||
      row.action !== "approve_delivery" ||
      row.activation_request_id !== row.challenge_request_id ||
      row.activation_request_digest !== row.challenge_request_digest ||
      row.activation_request_digest !== row.receipt_request_digest ||
      row.activation_receipt_id !== row.receipt_id ||
      row.challenge_receipt_id !== row.receipt_id ||
      request.request_id !== row.activation_request_id ||
      request.request_digest !== row.activation_request_digest ||
      request.requested_authorization !== "IMPLEMENT" ||
      requestReceipt === null ||
      typeof requestReceipt !== "object" ||
      Array.isArray(requestReceipt) ||
      canonicalJson(requestReceipt) !== canonicalJson(receipt as unknown as JsonValue)
    ) {
      throw new Error("BLOCKED_DISPATCH_AUTHORIZATION");
    }
    const event = this.#driver.get<IntakeEventRow>(
      "SELECT * FROM intake_events WHERE seq = ?",
      [row.activation_last_event],
    );
    if (event === undefined || event.activation_id !== row.activation_id || event.event_type !== "INTAKE_APPROVED") {
      throw new Error("INTAKE_PROJECTION_EVENT_DRIFT");
    }
    const payload = JSON.parse(event.payload_json) as Record<string, unknown>;
    const expectedActivation = {
      activation_id: row.activation_id,
      request_id: row.activation_request_id,
      request_digest: row.activation_request_digest,
      receipt_id: row.activation_receipt_id,
      status: row.activation_status,
      created_at: row.activation_created_at,
      last_intake_event: event.event_id,
    };
    if (
      payload.request_id !== row.activation_request_id ||
      payload.request_digest !== row.activation_request_digest ||
      payload.receipt_id !== row.receipt_id ||
      payload.activation_id !== row.activation_id ||
      canonicalJson(payload.request as JsonValue) !== canonicalJson(request) ||
      canonicalJson(payload.receipt as JsonValue) !== canonicalJson(receipt as unknown as JsonValue) ||
      canonicalJson(payload.activation as JsonValue) !== canonicalJson(expectedActivation)
    ) {
      throw new Error("INTAKE_PROJECTION_DRIFT");
    }
    return { request, receipt, row, event };
  }

  #dispatchBindingMatches(
    binding: ActivationDispatchBindingRecord,
    input: ActivationDispatchBindingInput,
    requestId: string,
    requestDigest: string,
    receiptId: string,
  ): boolean {
    return (
      binding.dispatch_id === input.dispatch_id &&
      binding.activation_id === input.activation_id &&
      binding.request_id === requestId &&
      binding.request_digest === requestDigest &&
      binding.receipt_id === receiptId &&
      binding.resolver_profile_id === input.resolver_profile_id &&
      binding.resolver_profile_version === input.resolver_profile_version &&
      binding.resolver_capability_digest === input.resolver_capability_digest &&
      binding.resolution_digest === input.resolution_digest &&
      binding.repository_full_name === input.repository_full_name &&
      binding.repository_id === input.repository_id &&
      binding.objective_ref === input.objective_ref &&
      binding.objective_digest === input.objective_digest &&
      binding.project_harness_ref === input.project_harness_ref &&
      binding.harness_digest === input.harness_digest &&
      binding.base_sha === input.base_sha &&
      binding.execution_profile_id === input.execution_profile_id &&
      binding.execution_profile_version === input.execution_profile_version &&
      binding.execution_capability_digest === input.execution_capability_digest &&
      binding.run_id === input.seed.run_id &&
      binding.envelope_digest === input.seed.envelope_digest
    );
  }

  public bindActivationToRun(input: ActivationDispatchBindingInput): BindActivationResult {
    const digests = [
      input.resolver_capability_digest,
      input.resolution_digest,
      input.objective_digest,
      input.harness_digest,
      input.execution_capability_digest,
      input.seed.request_digest,
      input.seed.objective_digest,
      input.seed.envelope_digest,
    ];
    if (
      input.seed.objective_ref !== input.objective_ref ||
      input.seed.objective_digest !== input.objective_digest ||
      input.repository_id.trim().length === 0 ||
      !digests.every((digest) => /^sha256:[0-9a-f]{64}$/.test(digest))
    ) {
      throw new Error("BLOCKED_DISPATCH_BINDING_INPUT");
    }
    const result = this.#transaction(() => {
      const intake = this.#authenticatedImplementIntake(input.activation_id);
      if (
        input.seed.request_id !== intake.row.activation_request_id ||
        input.seed.request_digest !== intake.row.activation_request_digest
      ) {
        throw new Error("BLOCKED_DISPATCH_AUTHORIZATION");
      }
      const collisions = this.#driver.all<ActivationDispatchBindingRecord>(
        `SELECT * FROM activation_dispatch_bindings
         WHERE activation_id = ? OR dispatch_id = ? OR run_id = ?
            OR request_id = ? OR request_digest = ? OR receipt_id = ?`,
        [
          input.activation_id,
          input.dispatch_id,
          input.seed.run_id,
          intake.row.activation_request_id,
          intake.row.activation_request_digest,
          intake.row.receipt_id,
        ],
      );
      if (collisions.length > 1) {
        throw new Error("BLOCKED_DISPATCH_BINDING_COLLISION");
      }
      const existingBinding = collisions[0];
      if (existingBinding !== undefined) {
        if (!this.#dispatchBindingMatches(
          existingBinding,
          input,
          intake.row.activation_request_id,
          intake.row.activation_request_digest,
          intake.row.receipt_id,
        )) {
          throw new Error("BLOCKED_DISPATCH_BINDING_CONFLICT");
        }
        const existingRun = this.#reconcileRunSeed(input.seed);
        const approvalCount = this.#driver.get<{ readonly count: number }>(
          "SELECT count(*) AS count FROM approvals WHERE run_id = ? AND receipt_id = ?",
          [input.seed.run_id, intake.receipt.receipt_id],
        )?.count ?? 0;
        if (existingRun === null || approvalCount !== 1) {
          throw new Error("BLOCKED_DISPATCH_BINDING_RECONCILIATION");
        }
        return {
          ...existingRun,
          binding: existingBinding,
          receipt: intake.receipt,
        };
      }
      if (this.#reconcileRunSeed(input.seed) !== null) {
        throw new Error("BLOCKED_DISPATCH_BINDING_CONFLICT");
      }
      if (input.fault === "before_commit") {
        throw new Error("TEST_FAULT:BEFORE_DISPATCH_COMMIT");
      }
      const created = this.#createRunLocked(input.seed);
      this.#recordOwnerApprovalLocked(
        input.seed.run_id,
        input.seed.holder_id,
        created.lease.fencing_token,
        intake.receipt,
        `${input.seed.run_id}:authenticated-owner-approval`,
      );
      const run = this.#getRunRow(input.seed.run_id);
      this.#driver.run(
        `INSERT INTO activation_dispatch_bindings(
          dispatch_id, activation_id, request_id, request_digest, receipt_id,
          resolver_profile_id, resolver_profile_version, resolver_capability_digest,
          resolution_digest, repository_full_name, repository_id,
          objective_ref, objective_digest, project_harness_ref, harness_digest,
          base_sha, execution_profile_id, execution_profile_version,
          execution_capability_digest, run_id, envelope_digest, bound_at, last_event_seq
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.dispatch_id,
          input.activation_id,
          intake.row.activation_request_id,
          intake.row.activation_request_digest,
          intake.row.receipt_id,
          input.resolver_profile_id,
          input.resolver_profile_version,
          input.resolver_capability_digest,
          input.resolution_digest,
          input.repository_full_name,
          input.repository_id,
          input.objective_ref,
          input.objective_digest,
          input.project_harness_ref,
          input.harness_digest,
          input.base_sha,
          input.execution_profile_id,
          input.execution_profile_version,
          input.execution_capability_digest,
          input.seed.run_id,
          input.seed.envelope_digest,
          run.updated_at,
          run.last_event_seq,
        ],
      );
      const binding = this.#driver.get<ActivationDispatchBindingRecord>(
        "SELECT * FROM activation_dispatch_bindings WHERE activation_id = ?",
        [input.activation_id],
      );
      if (binding === undefined) {
        throw new Error("BLOCKED_DISPATCH_BINDING_READBACK");
      }
      return {
        disposition: created.disposition,
        run,
        lease: created.lease,
        binding,
        receipt: intake.receipt,
      };
    });
    if (input.fault === "after_commit") {
      throw new Error("TEST_FAULT:AFTER_DISPATCH_COMMIT");
    }
    return result;
  }

  public dispatchBinding(activationId: string): ActivationDispatchBindingRecord | null {
    return this.#driver.get<ActivationDispatchBindingRecord>(
      "SELECT * FROM activation_dispatch_bindings WHERE activation_id = ?",
      [activationId],
    ) ?? null;
  }

  public transition(
    runId: string,
    expectedState: RunState,
    nextState: RunState,
    holderId: string,
    fencingToken: number,
    idempotencyKey: string,
  ): RunProjection {
    return this.#transaction(() => {
      const { run } = this.#assertWriter(runId, holderId, fencingToken);
      const duplicate = this.#driver.get<EventRow>(
        "SELECT * FROM events WHERE idempotency_key = ?",
        [idempotencyKey],
      );
      if (duplicate !== undefined) {
        const payload = JSON.parse(duplicate.payload_jcs) as Record<string, unknown>;
        if (
          duplicate.run_id === runId &&
          duplicate.event_type === "RUN_STATE_CHANGED" &&
          payload.from === expectedState &&
          payload.to === nextState &&
          run.state === nextState
        ) {
          if (expectedState === "PREPARED" && nextState === "EXECUTING") {
            const preparedOutbox = this.#driver.get<{
              readonly kind: string;
              readonly status: string;
            }>("SELECT kind, status FROM outbox WHERE outbox_id = ? AND run_id = ?", [
              `${runId}:prepared`,
              runId,
            ]);
            if (preparedOutbox?.kind !== "RUN_PREPARED" || preparedOutbox.status !== "DELIVERED") {
              throw new Error("RUN_PREPARED_OUTBOX_RECONCILIATION");
            }
          }
          return run;
        }
        throw new Error(`DUPLICATE_EVENT_DRIFT:${idempotencyKey}`);
      }
      if (run.state !== expectedState) {
        throw new Error(`STATE_DRIFT:${run.state}:${expectedState}`);
      }
      if (!transitions[run.state].includes(nextState)) {
        throw new Error(`INVALID_TRANSITION:${run.state}:${nextState}`);
      }
      if (expectedState === "PREPARED" && nextState === "EXECUTING") {
        const preparedOutbox = this.#driver.get<{
          readonly kind: string;
          readonly payload_jcs: string;
          readonly status: string;
        }>("SELECT kind, payload_jcs, status FROM outbox WHERE outbox_id = ? AND run_id = ?", [
          `${runId}:prepared`,
          runId,
        ]);
        if (
          preparedOutbox?.kind !== "RUN_PREPARED" ||
          preparedOutbox.status !== "PENDING" ||
          preparedOutbox.payload_jcs !== canonicalJson({ run_id: runId, state: "PREPARED" })
        ) {
          throw new Error("RUN_PREPARED_OUTBOX_DRIFT");
        }
      }
      if (nextState === "OWNER_REVIEW") {
        const unsatisfied = this.#driver.get<{ readonly count: number }>(
          "SELECT count(*) AS count FROM obligations WHERE run_id = ? AND category <> 'owner' AND status <> 'SATISFIED'",
          [runId],
        );
        const evidence = this.#driver.get<{ readonly count: number }>(
          "SELECT count(*) AS count FROM evidence_records WHERE run_id = ?",
          [runId],
        );
        const artifact = this.#driver.get<{ readonly count: number }>(
          "SELECT count(*) AS count FROM artifacts WHERE run_id = ?",
          [runId],
        );
        if ((unsatisfied?.count ?? 1) !== 0 || (evidence?.count ?? 0) === 0 || (artifact?.count ?? 0) === 0) {
          throw new Error("FALSE_COMPLETION_REJECTED:OWNER_REVIEW");
        }
      }
      if (nextState === "DONE") {
        const owner = this.#driver.get<{ readonly count: number }>(
          "SELECT count(*) AS count FROM obligations WHERE run_id = ? AND category = 'owner' AND status = 'SATISFIED' AND achieved_trust = 4",
          [runId],
        );
        if ((owner?.count ?? 0) === 0) {
          throw new Error("FALSE_COMPLETION_REJECTED:DONE_REQUIRES_T4");
        }
      }
      const outboxId = `${runId}:${idempotencyKey}:state`;
      const payload: JsonObject = {
        from: run.state,
        to: nextState,
        outbox: { outbox_id: outboxId, kind: "RUN_STATE_CHANGED", status: "PENDING" },
      };
      const event = this.#appendEvent(
        runId,
        "RUN_STATE_CHANGED",
        payload,
        idempotencyKey,
        fencingToken,
      );
      this.#driver.run(
        `UPDATE runs SET state = ?, updated_at = ?, last_event_seq = ?, last_event_hash = ?
         WHERE run_id = ? AND state = ? AND fencing_token = ?`,
        [nextState, event.occurredAt, event.seq, event.eventHash, runId, expectedState, fencingToken],
      );
      this.#driver.run(
        `INSERT INTO outbox(outbox_id, run_id, kind, payload_jcs, status, event_seq)
         VALUES (?, ?, 'RUN_STATE_CHANGED', ?, 'PENDING', ?)`,
        [outboxId, runId, canonicalJson({ run_id: runId, from: run.state, to: nextState }), event.seq],
      );
      if (expectedState === "PREPARED" && nextState === "EXECUTING") {
        const consumed = this.#driver.run(
          "UPDATE outbox SET status = 'DELIVERED', event_seq = ? WHERE outbox_id = ? AND run_id = ? AND kind = 'RUN_PREPARED' AND status = 'PENDING'",
          [event.seq, `${runId}:prepared`, runId],
        );
        if (consumed.changes !== 1) throw new Error("RUN_PREPARED_OUTBOX_CONSUME_FAILED");
      }
      if (nextState === "CANCELLED" || nextState === "DONE") {
        this.#driver.run("UPDATE leases SET live = 0 WHERE run_id = ?", [runId]);
      }
      return this.#getRunRow(runId);
    });
  }

  public recordAgentClaim(
    runId: string,
    holderId: string,
    fencingToken: number,
    claim: string,
    idempotencyKey: string,
  ): RunProjection {
    return this.#transaction(() => {
      const { run } = this.#assertWriter(runId, holderId, fencingToken);
      if (["CANCELLED", "DONE"].includes(run.state)) {
        throw new Error(`TERMINAL_RUN:${run.state}`);
      }
      const event = this.#appendEvent(
        runId,
        "AGENT_CLAIM_T0",
        { claim, trust: "T0" },
        idempotencyKey,
        fencingToken,
      );
      this.#driver.run(
        "UPDATE runs SET updated_at = ?, last_event_seq = ?, last_event_hash = ? WHERE run_id = ?",
        [event.occurredAt, event.seq, event.eventHash, runId],
      );
      return this.#getRunRow(runId);
    });
  }

  #recordOwnerApprovalLocked(
    runId: string,
    holderId: string,
    fencingToken: number,
    receipt: OwnerReceiptInput,
    idempotencyKey: string,
  ): string {
    const { run } = this.#assertWriter(runId, holderId, fencingToken);
    if (
      receipt.action !== "approve_delivery" ||
      receipt.authorization !== "IMPLEMENT" ||
      receipt.request_digest !== run.request_digest ||
      receipt.approval_ref.trim().length < 8 ||
      !/^sha256:[0-9a-f]{64}$/.test(receipt.owner_turn_digest)
    ) {
      throw new Error("OWNER_RECEIPT_REJECTED:BINDING");
    }
    const receiptDigest = hashCanonical(asJson(receipt));
    const event = this.#appendEvent(
      runId,
      "OWNER_APPROVAL_RECORDED",
      { receipt: asJson(receipt), receipt_digest: receiptDigest },
      idempotencyKey,
      fencingToken,
    );
    this.#driver.run(
      `INSERT INTO approvals(
        receipt_id, run_id, actor_id, authn_method, action, authorization,
        approval_ref, owner_turn_digest, request_digest, approved_at,
        receipt_digest, last_event_seq
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        receipt.receipt_id,
        runId,
        receipt.actor_id,
        receipt.authn_method,
        receipt.action,
        receipt.authorization,
        receipt.approval_ref,
        receipt.owner_turn_digest,
        receipt.request_digest,
        receipt.approved_at,
        receiptDigest,
        event.seq,
      ],
    );
    this.#driver.run(
      "UPDATE runs SET updated_at = ?, last_event_seq = ?, last_event_hash = ? WHERE run_id = ?",
      [event.occurredAt, event.seq, event.eventHash, runId],
    );
    return receiptDigest;
  }

  public recordOwnerApproval(
    runId: string,
    holderId: string,
    fencingToken: number,
    receipt: OwnerReceiptInput,
    idempotencyKey: string,
  ): string {
    return this.#transaction(() => this.#recordOwnerApprovalLocked(
      runId,
      holderId,
      fencingToken,
      receipt,
      idempotencyKey,
    ));
  }

  public recordOwnerCancellation(
    runId: string,
    holderId: string,
    fencingToken: number,
    receipt: OwnerCancellationReceiptInput,
  ): { readonly disposition: "CREATED" | "DUPLICATE_RECONCILED"; readonly receipt_digest: string } {
    return this.#transaction(() => {
      const run = this.#getRunRow(runId);
      if (
        receipt.action !== "cancel_run" ||
        receipt.run_id !== runId ||
        receipt.envelope_digest !== run.envelope_digest ||
        receipt.actor_id !== "owner" ||
        !["local_extension_confirm", "os_user_presence"].includes(receipt.authn_method) ||
        !/^sha256:[0-9a-f]{64}$/u.test(receipt.challenge_binding_digest) ||
        !/^sha256:[0-9a-f]{64}$/u.test(receipt.reason_digest) ||
        receipt.idempotency_key.trim().length < 8 ||
        !Number.isFinite(Date.parse(receipt.decided_at))
      ) {
        throw new Error("OWNER_CANCELLATION_RECEIPT_REJECTED:BINDING");
      }
      const receiptDigest = hashCanonical(asJson(receipt));
      const duplicate = this.#driver.get<EventRow>(
        "SELECT * FROM events WHERE idempotency_key = ?",
        [receipt.idempotency_key],
      );
      if (duplicate !== undefined) {
        const payload = JSON.parse(duplicate.payload_jcs) as Record<string, unknown>;
        if (
          duplicate.run_id === runId &&
          duplicate.event_type === "OWNER_CANCELLATION_RECORDED" &&
          canonicalJson(payload.receipt as JsonValue) === canonicalJson(receipt as unknown as JsonValue) &&
          payload.receipt_digest === receiptDigest
        ) {
          return { disposition: "DUPLICATE_RECONCILED", receipt_digest: receiptDigest };
        }
        throw new Error(`OWNER_CANCELLATION_RECEIPT_DRIFT:${receipt.idempotency_key}`);
      }
      this.#assertWriter(runId, holderId, fencingToken);
      if (["CANCELLED", "DONE"].includes(run.state)) throw new Error(`TERMINAL_RUN:${run.state}`);
      const event = this.#appendEvent(
        runId,
        "OWNER_CANCELLATION_RECORDED",
        { receipt: asJson(receipt), receipt_digest: receiptDigest },
        receipt.idempotency_key,
        fencingToken,
        receipt.decided_at,
      );
      this.#driver.run(
        `INSERT INTO approvals(
          receipt_id, run_id, actor_id, authn_method, action, authorization,
          approval_ref, owner_turn_digest, request_digest, approved_at,
          receipt_digest, last_event_seq
        ) VALUES (?, ?, ?, ?, 'cancel_run', 'IMPLEMENT', ?, ?, ?, ?, ?, ?)`,
        [
          receipt.receipt_id,
          runId,
          receipt.actor_id,
          receipt.authn_method,
          `local-cancel://${runId}/${receipt.idempotency_key}`,
          receipt.challenge_binding_digest,
          run.request_digest,
          receipt.decided_at,
          receiptDigest,
          event.seq,
        ],
      );
      this.#driver.run(
        "UPDATE runs SET updated_at = ?, last_event_seq = ?, last_event_hash = ? WHERE run_id = ?",
        [event.occurredAt, event.seq, event.eventHash, runId],
      );
      return { disposition: "CREATED", receipt_digest: receiptDigest };
    });
  }

  public ownerCancellationReceipt(runId: string): OwnerCancellationReceiptRecord | null {
    const row = this.#driver.get<{
      readonly receipt_id: string;
      readonly actor_id: string;
      readonly authn_method: "local_extension_confirm" | "os_user_presence";
      readonly receipt_digest: string;
      readonly payload_jcs: string;
    }>(
      `SELECT a.receipt_id, a.actor_id, a.authn_method, a.receipt_digest, e.payload_jcs
       FROM approvals a
       JOIN events e ON e.seq = a.last_event_seq
       WHERE a.run_id = ? AND a.action = 'cancel_run'`,
      [runId],
    );
    if (row === undefined) return null;
    const payload = JSON.parse(row.payload_jcs) as Record<string, unknown>;
    const receipt = payload.receipt as OwnerCancellationReceiptInput | undefined;
    if (
      receipt === undefined ||
      receipt.receipt_id !== row.receipt_id ||
      receipt.actor_id !== row.actor_id ||
      receipt.authn_method !== row.authn_method ||
      hashCanonical(asJson(receipt)) !== row.receipt_digest
    ) {
      throw new Error("OWNER_CANCELLATION_RECEIPT_PROJECTION_DRIFT");
    }
    return { ...receipt, receipt_digest: row.receipt_digest };
  }

  public satisfyObligation(
    runId: string,
    holderId: string,
    fencingToken: number,
    receipt: VerifierReceiptInput,
    idempotencyKey: string,
  ): void {
    this.#transaction(() => {
      const { run } = this.#assertWriter(runId, holderId, fencingToken);
      if (["CANCELLED", "DONE"].includes(run.state)) {
        throw new Error(`TERMINAL_RUN:${run.state}`);
      }
      const obligation = this.#driver.get<ObligationRow>(
        "SELECT * FROM obligations WHERE run_id = ? AND obligation_id = ?",
        [runId, receipt.obligation_id],
      );
      if (obligation === undefined) {
        throw new Error(`OBLIGATION_NOT_FOUND:${receipt.obligation_id}`);
      }
      const trust = trustNumber[receipt.trust_level];
      if (
        receipt.result !== "PASS" ||
        receipt.verifier_id !== obligation.verifier_id ||
        trust < obligation.minimum_trust ||
        (obligation.category === "owner" && trust !== trustNumber.T4)
      ) {
        throw new Error(`OBLIGATION_TRUST_REJECTED:${receipt.obligation_id}`);
      }
      if (obligation.status === "SATISFIED") {
        throw new Error(`OBLIGATION_ALREADY_SATISFIED:${receipt.obligation_id}`);
      }
      const event = this.#appendEvent(
        runId,
        "OBLIGATION_SATISFIED",
        { receipt: asJson(receipt), trust },
        idempotencyKey,
        fencingToken,
      );
      this.#driver.run(
        `INSERT INTO verifier_receipts(
          verifier_receipt_id, run_id, obligation_id, verifier_id, trust_level,
          result, input_digest, result_digest, evidence_ref, last_event_seq
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          receipt.verifier_receipt_id,
          runId,
          receipt.obligation_id,
          receipt.verifier_id,
          trust,
          receipt.result,
          receipt.input_digest,
          receipt.result_digest,
          receipt.evidence_ref,
          event.seq,
        ],
      );
      this.#driver.run(
        `UPDATE obligations SET status = 'SATISFIED', achieved_trust = ?, last_event_seq = ?
         WHERE run_id = ? AND obligation_id = ?`,
        [trust, event.seq, runId, receipt.obligation_id],
      );
      this.#driver.run(
        "UPDATE runs SET updated_at = ?, last_event_seq = ?, last_event_hash = ? WHERE run_id = ?",
        [event.occurredAt, event.seq, event.eventHash, runId],
      );
    });
  }

  public recordArtifact(
    runId: string,
    holderId: string,
    fencingToken: number,
    artifact: ArtifactInput,
    idempotencyKey: string,
  ): void {
    this.#recordBoundProjection(
      runId,
      holderId,
      fencingToken,
      "ARTIFACT_RECORDED",
      { artifact: asJson(artifact) },
      idempotencyKey,
      (event) => {
        this.#driver.run(
          `INSERT INTO artifacts(artifact_id, run_id, kind, location, artifact_digest, last_event_seq)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [artifact.artifact_id, runId, artifact.kind, artifact.location, artifact.artifact_digest, event.seq],
        );
      },
    );
  }

  public recordEvidence(
    runId: string,
    holderId: string,
    fencingToken: number,
    evidence: EvidenceInput,
    idempotencyKey: string,
  ): string {
    const run = this.#getRunRow(runId);
    if (
      evidence.request_digest !== run.request_digest ||
      evidence.objective_digest !== run.objective_digest ||
      evidence.envelope_digest !== run.envelope_digest ||
      evidence.candidate_revision !== run.candidate_revision ||
      evidence.product_acceptance_status !== "PENDING_OWNER"
    ) {
      throw new Error("EVIDENCE_BINDING_REJECTED");
    }
    const evidenceDigest = hashCanonical(asJson(evidence));
    this.#recordBoundProjection(
      runId,
      holderId,
      fencingToken,
      "EVIDENCE_RECORDED",
      { evidence: asJson(evidence), evidence_digest: evidenceDigest },
      idempotencyKey,
      (event) => {
        this.#driver.run(
          `INSERT INTO evidence_records(
            evidence_id, run_id, candidate_revision, request_digest, objective_digest,
            envelope_digest, candidate_digest, evidence_digest,
            product_acceptance_status, last_event_seq
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            evidence.evidence_id,
            runId,
            evidence.candidate_revision,
            evidence.request_digest,
            evidence.objective_digest,
            evidence.envelope_digest,
            evidence.candidate_digest,
            evidenceDigest,
            evidence.product_acceptance_status,
            event.seq,
          ],
        );
      },
    );
    return evidenceDigest;
  }

  public recordSessionFact(
    runId: string,
    holderId: string,
    fencingToken: number,
    fact: {
      readonly profile_id: string;
      readonly thread_id: string;
      readonly turn_id: string | null;
      readonly status: string;
      readonly capability_digest: string;
    },
    idempotencyKey: string,
  ): void {
    this.#recordBoundProjection(
      runId,
      holderId,
      fencingToken,
      "SESSION_BOUND",
      { session: asJson(fact) },
      idempotencyKey,
      (event) => {
        this.#driver.run(
          `INSERT INTO sessions(
            run_id, profile_id, thread_id, turn_id, status, capability_digest, last_event_seq
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(run_id, profile_id, thread_id) DO UPDATE SET
            turn_id = excluded.turn_id,
            status = excluded.status,
            capability_digest = excluded.capability_digest,
            last_event_seq = excluded.last_event_seq`,
          [
            runId,
            fact.profile_id,
            fact.thread_id,
            fact.turn_id,
            fact.status,
            fact.capability_digest,
            event.seq,
          ],
        );
      },
    );
  }

  public recordWorkspaceFact(
    runId: string,
    holderId: string,
    fencingToken: number,
    fact: WorkspaceFactInput,
    idempotencyKey: string,
  ): void {
    if (
      !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fact.repository_full_name) ||
      !/^[0-9a-f]{40}$/.test(fact.base_sha) ||
      !/^sha256:[0-9a-f]{64}$/.test(fact.worktree_path_digest) ||
      (fact.candidate_sha !== null && !/^[0-9a-f]{40}$/.test(fact.candidate_sha)) ||
      !Number.isSafeInteger(fact.candidate_revision) ||
      fact.candidate_revision < 1
    ) {
      throw new Error("WORKSPACE_FACT_INVALID");
    }
    this.#recordBoundProjection(
      runId,
      holderId,
      fencingToken,
      "WORKSPACE_BOUND",
      { workspace: asJson(fact) },
      idempotencyKey,
      (event) => {
        this.#driver.run(
          `INSERT INTO workspaces(
            run_id, repository_full_name, base_sha, branch_name, worktree_path_digest,
            candidate_sha, candidate_revision, status, last_event_seq
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(run_id) DO UPDATE SET
            repository_full_name = excluded.repository_full_name,
            base_sha = excluded.base_sha,
            branch_name = excluded.branch_name,
            worktree_path_digest = excluded.worktree_path_digest,
            candidate_sha = excluded.candidate_sha,
            candidate_revision = excluded.candidate_revision,
            status = excluded.status,
            last_event_seq = excluded.last_event_seq`,
          [
            runId,
            fact.repository_full_name,
            fact.base_sha,
            fact.branch_name,
            fact.worktree_path_digest,
            fact.candidate_sha,
            fact.candidate_revision,
            fact.status,
            event.seq,
          ],
        );
      },
    );
  }

  public recordExternalEffectIntent(
    runId: string,
    holderId: string,
    fencingToken: number,
    intent: ExternalEffectIntentInput,
    idempotencyKey: string,
  ): "CREATED" | "REUSED" {
    if (
      intent.outbox_id.length < 3 ||
      intent.effect_kind.length < 1 ||
      intent.identity_key.length < 3 ||
      intent.target_ref.length < 1 ||
      (intent.candidate_sha !== null && !/^[0-9a-f]{40}$/.test(intent.candidate_sha))
    ) {
      throw new Error("EXTERNAL_EFFECT_INTENT_INVALID");
    }
    return this.#transaction(() => {
      const { run } = this.#assertWriter(runId, holderId, fencingToken);
      if (["CANCELLED", "DONE"].includes(run.state)) {
        throw new Error(`TERMINAL_RUN:${run.state}`);
      }
      const existing = this.#driver.get<PublicationRecord & SqlRow>(
        "SELECT * FROM publications WHERE outbox_id = ?",
        [intent.outbox_id],
      );
      if (existing !== undefined) {
        if (
          existing.run_id !== runId ||
          existing.effect_kind !== intent.effect_kind ||
          existing.identity_key !== intent.identity_key ||
          existing.target_ref !== intent.target_ref ||
          existing.candidate_sha !== intent.candidate_sha
        ) {
          throw new Error(`EXTERNAL_EFFECT_INTENT_DRIFT:${intent.outbox_id}`);
        }
        return "REUSED";
      }
      const payload: JsonObject = {
        intent: asJson({
          outbox_id: intent.outbox_id,
          effect_kind: intent.effect_kind,
          identity_key: intent.identity_key,
          target_ref: intent.target_ref,
          candidate_sha: intent.candidate_sha,
          payload: intent.payload,
        }),
      };
      const event = this.#appendEvent(
        runId,
        "EXTERNAL_EFFECT_INTENT_RECORDED",
        payload,
        idempotencyKey,
        fencingToken,
      );
      this.#driver.run(
        `INSERT INTO outbox(outbox_id, run_id, kind, payload_jcs, status, event_seq)
         VALUES (?, ?, ?, ?, 'PENDING', ?)`,
        [intent.outbox_id, runId, intent.effect_kind, canonicalJson(intent.payload), event.seq],
      );
      this.#driver.run(
        `INSERT INTO publications(
          run_id, effect_kind, identity_key, outbox_id, target_ref, candidate_sha,
          status, result_ref, readback_digest, last_event_seq
        ) VALUES (?, ?, ?, ?, ?, ?, 'INTENT_COMMITTED', NULL, NULL, ?)`,
        [
          runId,
          intent.effect_kind,
          intent.identity_key,
          intent.outbox_id,
          intent.target_ref,
          intent.candidate_sha,
          event.seq,
        ],
      );
      this.#driver.run(
        "UPDATE runs SET updated_at = ?, last_event_seq = ?, last_event_hash = ? WHERE run_id = ?",
        [event.occurredAt, event.seq, event.eventHash, runId],
      );
      return "CREATED";
    });
  }

  public reconcileExternalEffect(
    runId: string,
    holderId: string,
    fencingToken: number,
    result: ExternalEffectResultInput,
    idempotencyKey: string,
  ): "CONFIRMED" | "REUSED" {
    if (!/^sha256:[0-9a-f]{64}$/.test(result.readback_digest)) {
      throw new Error("EXTERNAL_EFFECT_READBACK_INVALID");
    }
    return this.#transaction(() => {
      const { run } = this.#assertWriter(runId, holderId, fencingToken);
      if (["CANCELLED", "DONE"].includes(run.state)) {
        throw new Error(`TERMINAL_RUN:${run.state}`);
      }
      const existing = this.#driver.get<PublicationRecord & SqlRow>(
        "SELECT * FROM publications WHERE outbox_id = ?",
        [result.outbox_id],
      );
      if (
        existing === undefined ||
        existing.run_id !== runId ||
        existing.effect_kind !== result.effect_kind ||
        existing.identity_key !== result.identity_key
      ) {
        throw new Error(`EXTERNAL_EFFECT_INTENT_NOT_FOUND:${result.outbox_id}`);
      }
      if (existing.status === "CONFIRMED") {
        if (
          existing.result_ref !== result.result_ref ||
          existing.readback_digest !== result.readback_digest
        ) {
          throw new Error(`EXTERNAL_EFFECT_RESULT_DRIFT:${result.outbox_id}`);
        }
        return "REUSED";
      }
      const event = this.#appendEvent(
        runId,
        "EXTERNAL_EFFECT_RECONCILED",
        { result: asJson(result) },
        idempotencyKey,
        fencingToken,
      );
      this.#driver.run(
        "UPDATE outbox SET status = 'DELIVERED', event_seq = ? WHERE outbox_id = ? AND status = 'PENDING'",
        [event.seq, result.outbox_id],
      );
      this.#driver.run(
        `UPDATE publications SET status = 'CONFIRMED', result_ref = ?, readback_digest = ?,
           last_event_seq = ? WHERE outbox_id = ? AND status = 'INTENT_COMMITTED'`,
        [result.result_ref, result.readback_digest, event.seq, result.outbox_id],
      );
      this.#driver.run(
        "UPDATE runs SET updated_at = ?, last_event_seq = ?, last_event_hash = ? WHERE run_id = ?",
        [event.occurredAt, event.seq, event.eventHash, runId],
      );
      return "CONFIRMED";
    });
  }

  public workspace(runId: string): WorkspaceRecord | null {
    return this.#driver.get<WorkspaceRecord & SqlRow>(
      "SELECT * FROM workspaces WHERE run_id = ?",
      [runId],
    ) ?? null;
  }

  public publications(runId: string): readonly PublicationRecord[] {
    return this.#driver.all<PublicationRecord & SqlRow>(
      "SELECT * FROM publications WHERE run_id = ? ORDER BY effect_kind, identity_key",
      [runId],
    );
  }

  public sessions(runId: string): readonly SessionRecord[] {
    return this.#driver.all<SessionRecord & SqlRow>(
      "SELECT * FROM sessions WHERE run_id = ? ORDER BY profile_id, thread_id",
      [runId],
    );
  }

  public pendingExternalEffects(runId: string): readonly PublicationRecord[] {
    return this.#driver.all<PublicationRecord & SqlRow>(
      "SELECT * FROM publications WHERE run_id = ? AND status = 'INTENT_COMMITTED' ORDER BY effect_kind, identity_key",
      [runId],
    );
  }

  public reconcileEvidenceCorrection(
    runId: string,
    holderId: string,
    fencingToken: number,
    correction: EvidenceCorrectionInput,
    idempotencyKey: string,
  ): "RECORDED" | "REUSED" {
    if (
      correction.evidence_outbox_id.length < 3 ||
      correction.correction_outbox_id.length < 3 ||
      correction.identity_key.length < 3 ||
      !/^[0-9a-f]{40}$/.test(correction.candidate_sha) ||
      !Number.isSafeInteger(correction.comment_id) ||
      correction.comment_id < 1 ||
      !correction.comment_url.endsWith(`#issuecomment-${correction.comment_id}`) ||
      !/^sha256:[0-9a-f]{64}$/.test(correction.prior_manifest_digest) ||
      !/^sha256:[0-9a-f]{64}$/.test(correction.corrected_manifest_digest) ||
      correction.prior_manifest_digest === correction.corrected_manifest_digest ||
      !/^sha256:[0-9a-f]{64}$/.test(correction.corrected_comment_readback_digest)
    ) {
      throw new Error("EVIDENCE_CORRECTION_INVALID");
    }
    return this.#transaction(() => {
      const { run } = this.#assertWriter(runId, holderId, fencingToken);
      if (run.state !== "OWNER_REVIEW") {
        throw new Error(`EVIDENCE_CORRECTION_STATE_INVALID:${run.state}`);
      }
      const duplicate = this.#driver.get<EventRow>(
        "SELECT * FROM events WHERE idempotency_key = ?",
        [idempotencyKey],
      );
      if (duplicate !== undefined) {
        const payload = JSON.parse(duplicate.payload_jcs) as Record<string, unknown>;
        const recorded = payload.correction as Record<string, unknown> | undefined;
        const publication = this.#driver.get<PublicationRecord & SqlRow>(
          "SELECT * FROM publications WHERE outbox_id = ?",
          [correction.evidence_outbox_id],
        );
        if (
          duplicate.run_id === runId &&
          duplicate.event_type === "EVIDENCE_CORRECTION_RECONCILED" &&
          recorded !== undefined &&
          canonicalJson(asJson(recorded)) === canonicalJson(asJson(correction)) &&
          publication?.readback_digest === correction.corrected_comment_readback_digest
        ) {
          return "REUSED";
        }
        throw new Error(`EVIDENCE_CORRECTION_DRIFT:${idempotencyKey}`);
      }
      const evidencePublication = this.#driver.get<PublicationRecord & SqlRow>(
        "SELECT * FROM publications WHERE outbox_id = ?",
        [correction.evidence_outbox_id],
      );
      const correctionPublication = this.#driver.get<PublicationRecord & SqlRow>(
        "SELECT * FROM publications WHERE outbox_id = ?",
        [correction.correction_outbox_id],
      );
      if (
        evidencePublication?.run_id !== runId ||
        evidencePublication.effect_kind !== "EVIDENCE_COMMENT" ||
        evidencePublication.identity_key !== correction.identity_key ||
        evidencePublication.candidate_sha !== correction.candidate_sha ||
        evidencePublication.status !== "CONFIRMED" ||
        evidencePublication.result_ref !== correction.comment_url ||
        correctionPublication?.run_id !== runId ||
        correctionPublication.effect_kind !== "EVIDENCE_CORRECTION" ||
        correctionPublication.identity_key !== correction.identity_key ||
        correctionPublication.candidate_sha !== correction.candidate_sha ||
        correctionPublication.status !== "CONFIRMED" ||
        correctionPublication.result_ref !== correction.comment_url ||
        correctionPublication.readback_digest !== correction.corrected_comment_readback_digest
      ) {
        throw new Error("EVIDENCE_CORRECTION_PUBLICATION_DRIFT");
      }
      const event = this.#appendEvent(
        runId,
        "EVIDENCE_CORRECTION_RECONCILED",
        { correction: asJson(correction) },
        idempotencyKey,
        fencingToken,
      );
      this.#driver.run(
        "UPDATE publications SET readback_digest = ?, last_event_seq = ? WHERE outbox_id = ?",
        [correction.corrected_comment_readback_digest, event.seq, correction.evidence_outbox_id],
      );
      this.#driver.run(
        "UPDATE runs SET updated_at = ?, last_event_seq = ?, last_event_hash = ? WHERE run_id = ?",
        [event.occurredAt, event.seq, event.eventHash, runId],
      );
      return "RECORDED";
    });
  }

  #recordBoundProjection(
    runId: string,
    holderId: string,
    fencingToken: number,
    eventType: string,
    payload: JsonObject,
    idempotencyKey: string,
    projection: (event: AppendedEvent) => void,
  ): void {
    this.#transaction(() => {
      const { run } = this.#assertWriter(runId, holderId, fencingToken);
      if (["CANCELLED", "DONE"].includes(run.state)) {
        throw new Error(`TERMINAL_RUN:${run.state}`);
      }
      const event = this.#appendEvent(
        runId,
        eventType,
        payload,
        idempotencyKey,
        fencingToken,
      );
      projection(event);
      this.#driver.run(
        "UPDATE runs SET updated_at = ?, last_event_seq = ?, last_event_hash = ? WHERE run_id = ?",
        [event.occurredAt, event.seq, event.eventHash, runId],
      );
    });
  }

  public heartbeat(
    runId: string,
    holderId: string,
    fencingToken: number,
    ttlSeconds: number,
    idempotencyKey: string,
  ): WriterLease {
    return this.#transaction(() => {
      this.#assertWriter(runId, holderId, fencingToken);
      const at = this.#now();
      const expiresAt = new Date(Date.parse(at) + ttlSeconds * 1000).toISOString();
      const event = this.#appendEvent(
        runId,
        "LEASE_HEARTBEAT",
        { heartbeat_at: at, expires_at: expiresAt },
        idempotencyKey,
        fencingToken,
        at,
      );
      this.#driver.run(
        "UPDATE leases SET heartbeat_at = ?, expires_at = ? WHERE run_id = ? AND fencing_token = ?",
        [at, expiresAt, runId, fencingToken],
      );
      this.#driver.run(
        "UPDATE runs SET updated_at = ?, last_event_seq = ?, last_event_hash = ? WHERE run_id = ?",
        [at, event.seq, event.eventHash, runId],
      );
      return this.#getLeaseRow(runId);
    });
  }

  public getRun(runId: string): RunProjection {
    return this.#getRunRow(runId);
  }

  public getLease(runId: string): WriterLease {
    return this.#getLeaseRow(runId);
  }

  public summary(runId: string): StoreSummary {
    const run = this.#getRunRow(runId);
    const count = (table: string): number => {
      if (!new Set([
        "events",
        "approvals",
        "verifier_receipts",
        "artifacts",
        "evidence_records",
        "sessions",
        "outbox",
        "workspaces",
        "publications",
      ]).has(table)) {
        throw new Error("UNSAFE_TABLE_NAME");
      }
      return this.#driver.get<{ readonly count: number }>(
        `SELECT count(*) AS count FROM ${table} WHERE run_id = ?`,
        [runId],
      )?.count ?? 0;
    };
    return {
      run,
      lease: this.#getLeaseRow(runId),
      event_count: count("events"),
      chain_head: run.last_event_hash,
      obligations: this.#driver.all<ObligationRow>(
        "SELECT * FROM obligations WHERE run_id = ? ORDER BY obligation_id",
        [runId],
      ),
      approval_count: count("approvals"),
      verifier_receipt_count: count("verifier_receipts"),
      artifact_count: count("artifacts"),
      evidence_count: count("evidence_records"),
      session_count: count("sessions"),
      outbox_count: count("outbox"),
      workspace_count: count("workspaces"),
      publication_count: count("publications"),
    };
  }

  public eventTimeline(runId: string): readonly EventTimelineItem[] {
    return this.#driver.all<EventTimelineItem & SqlRow>(
      `SELECT seq, event_type, occurred_at, event_hash
       FROM events WHERE run_id = ? ORDER BY seq`,
      [runId],
    );
  }

  public verifierReceipts(runId: string): readonly VerifierReceiptRecord[] {
    return this.#driver.all<VerifierReceiptRecord & SqlRow>(
      `SELECT verifier_receipt_id, obligation_id, verifier_id, trust_level,
              result, input_digest, result_digest, evidence_ref
       FROM verifier_receipts WHERE run_id = ? ORDER BY verifier_receipt_id`,
      [runId],
    );
  }

  public verifyEventChain(): { readonly events: number; readonly head: string | null } {
    const rows = this.#driver.all<EventRow>("SELECT * FROM events ORDER BY seq");
    const heads = new Map<string, string | null>();
    const governance = new Map<string, AnyGovernanceRecord>();
    let globalHead: string | null = null;
    for (const row of rows) {
      const expectedPrevious = heads.get(row.run_id) ?? null;
      if (row.prev_hash !== expectedPrevious) {
        throw new Error(`EVENT_CHAIN_PREVIOUS_MISMATCH:${row.seq}`);
      }
      const payload = JSON.parse(row.payload_jcs) as JsonValue;
      const expectedHash = hashCanonical({
        event_id: row.event_id,
        run_id: row.run_id,
        event_type: row.event_type,
        payload,
        occurred_at: row.occurred_at,
        idempotency_key: row.idempotency_key,
        prev_hash: row.prev_hash,
        fencing_token: row.fencing_token,
      });
      if (expectedHash !== row.event_hash) {
        throw new Error(`EVENT_CHAIN_HASH_MISMATCH:${row.seq}`);
      }
      if (row.run_id.startsWith('gov:') || row.event_type.startsWith('governance.')) {
        if (!this.#governance) throw new Error('STORE_KIND_MISMATCH');
        governance.set(row.run_id, reduceVersionedGovernanceEvent(governance.get(row.run_id),row));
      } else {
      const run = this.#getRunRow(row.run_id);
      const binding = (payload as Record<string, unknown>).event_binding as
        | Record<string, unknown>
        | undefined;
      if (
        binding?.objective_ref !== run.objective_ref ||
        binding.objective_digest !== run.objective_digest ||
        binding.envelope_digest !== run.envelope_digest ||
        binding.candidate_revision !== run.candidate_revision
      ) {
        throw new Error(`EVENT_BINDING_MISMATCH:${row.seq}`);
      }
      }
      heads.set(row.run_id, row.event_hash);
      globalHead = row.event_hash;
    }
    return { events: rows.length, head: globalHead };
  }

  public verifyProjectionConsistency(): void {
    return this.#transaction(() => this.#verifyProjectionConsistency(), 'read');
  }

  #verifyProjectionConsistency(): void {
    if (this.#governance) this.#verifyGovernanceProjectionConsistency();
    for (const run of this.#driver.all<RunRow>("SELECT * FROM runs ORDER BY run_id")) {
      const events = this.#driver.all<EventRow>(
        "SELECT * FROM events WHERE run_id = ? ORDER BY seq",
        [run.run_id],
      );
      const latest = events.at(-1);
      if (
        latest === undefined ||
        run.last_event_seq !== latest.seq ||
        run.last_event_hash !== latest.event_hash ||
        run.fencing_token !== latest.fencing_token
      ) {
        throw new Error(`PROJECTION_DRIFT:${run.run_id}`);
      }
      let expectedState: RunState | undefined;
      const expectedObligations = new Map<string, "PENDING" | "SATISFIED">();
      for (const event of events) {
        const payload = JSON.parse(event.payload_jcs) as Record<string, unknown>;
        if (event.event_type === "RUN_PREPARED") {
          expectedState = "PREPARED";
          for (const obligation of payload.obligations as Array<Record<string, unknown>>) {
            expectedObligations.set(String(obligation.obligation_id), "PENDING");
          }
        } else if (event.event_type === "RUN_STATE_CHANGED") {
          expectedState = String(payload.to) as RunState;
        } else if (event.event_type === "OBLIGATION_SATISFIED") {
          const receipt = payload.receipt as Record<string, unknown>;
          expectedObligations.set(String(receipt.obligation_id), "SATISFIED");
        }
      }
      if (run.state !== expectedState) {
        throw new Error(`PROJECTION_STATE_DRIFT:${run.run_id}:${run.state}:${expectedState ?? "missing"}`);
      }
      const actualObligations = this.#driver.all<ObligationRow>(
        "SELECT * FROM obligations WHERE run_id = ? ORDER BY obligation_id",
        [run.run_id],
      );
      if (actualObligations.length !== expectedObligations.size) {
        throw new Error(`PROJECTION_OBLIGATION_COUNT_DRIFT:${run.run_id}`);
      }
      for (const obligation of actualObligations) {
        if (expectedObligations.get(obligation.obligation_id) !== obligation.status) {
          throw new Error(`PROJECTION_OBLIGATION_DRIFT:${run.run_id}:${obligation.obligation_id}`);
        }
      }
    }
    const dispatchTablePresent = (this.#driver.get<{ readonly count: number }>(
      "SELECT count(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'activation_dispatch_bindings'",
    )?.count ?? 0) === 1;
    for (const binding of dispatchTablePresent
      ? this.#driver.all<ActivationDispatchBindingRecord>(
          "SELECT * FROM activation_dispatch_bindings ORDER BY dispatch_id",
        )
      : []) {
      const run = this.#driver.get<RunRow>(
        "SELECT * FROM runs WHERE run_id = ?",
        [binding.run_id],
      );
      const approval = this.#driver.get<DispatchApprovalRow>(
        "SELECT * FROM approvals WHERE run_id = ? AND receipt_id = ?",
        [binding.run_id, binding.receipt_id],
      );
      if (
        run === undefined ||
        approval === undefined ||
        run.request_id !== binding.request_id ||
        run.request_digest !== binding.request_digest ||
        run.objective_ref !== binding.objective_ref ||
        run.objective_digest !== binding.objective_digest ||
        run.envelope_digest !== binding.envelope_digest ||
        approval.request_digest !== binding.request_digest ||
        approval.authorization !== "IMPLEMENT" ||
        approval.authn_method !== "local_extension_confirm"
      ) {
        throw new Error(`ACTIVATION_DISPATCH_BINDING_DRIFT:${binding.dispatch_id}`);
      }
    }
  }

  public integrity(): { readonly quick_check: string; readonly integrity_check: string } {
    this.verifySchema();
    const quick = String(this.#driver.pragma("quick_check", true));
    const full = String(this.#driver.pragma("integrity_check", true));
    if (quick !== "ok" || full !== "ok") {
      throw new Error(`DATABASE_CORRUPT:${quick}:${full}`);
    }
    return { quick_check: quick, integrity_check: full };
  }

  public sqliteVersion(): string {
    const row = this.#driver.get<{ readonly version: string }>(
      "SELECT sqlite_version() AS version",
    );
    if (row === undefined) {
      throw new Error("SQLITE_VERSION_UNAVAILABLE");
    }
    return row.version;
  }

  public checkpoint(mode: "PASSIVE" | "FULL" | "RESTART" | "TRUNCATE" = "FULL"): unknown {
    return this.#driver.checkpoint(mode);
  }

  public async backup(destinationPath: string): Promise<void> {
    mkdirSync(dirname(destinationPath), { recursive: true });
    await this.#driver.backup(destinationPath);
  }

  public rebuildProjections(): void {
    this.#transaction(() => {
      const events = this.#driver.all<EventRow>("SELECT * FROM events ORDER BY seq");
      this.verifyEventChain();
      if (this.#governance) {
        this.#driver.exec('DELETE FROM governance_effects');
        this.#driver.exec('DELETE FROM governance_leases');
        this.#driver.exec('DELETE FROM governance_delegations');
      }
      for (const table of [
        "publications",
        "workspaces",
        "outbox",
        "evidence_records",
        "sessions",
        "artifacts",
        "verifier_receipts",
        "approvals",
        "obligations",
        "leases",
        "runs",
        "lease_counters",
      ]) {
        this.#driver.exec(`DELETE FROM ${table}`);
      }
      this.#driver.run(
        "UPDATE projection_meta SET last_event_seq = 0, last_event_hash = NULL, rebuilt_at = ? WHERE singleton = 1",
        [this.#now()],
      );
      for (const event of events) {
        this.#replayProjection(event);
      }
      // A failed replay or comparison rolls back; no stale projection is committed.
      this.verifyEventChain();
      this.verifyProjectionConsistency();
    });
  }

  #replayProjection(event: EventRow): void {
    if (event.run_id.startsWith('gov:') || event.event_type.startsWith('governance.')) {
      if (!this.#governance) throw new Error('STORE_KIND_MISMATCH');
      const previous = this.#readGovernance(event.run_id);
      this.#writeGovernanceProjection(reduceVersionedGovernanceEvent(previous,event));
      this.#driver.run('UPDATE projection_meta SET last_event_seq=?,last_event_hash=? WHERE singleton=1',[event.seq,event.event_hash]);
      return;
    }
    const payload = JSON.parse(event.payload_jcs) as Record<string, unknown>;
    if (event.event_type === "RUN_PREPARED") {
      this.#driver.run(
        `INSERT INTO runs(
          run_id, request_id, objective_id, objective_ref, request_digest, objective_digest,
          envelope_digest, generation, state, candidate_revision, fencing_token,
          updated_at, last_event_seq, last_event_hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PREPARED', 1, ?, ?, ?, ?)`,
        [
          event.run_id,
          String(payload.request_id),
          String(payload.objective_id),
          String(payload.objective_ref),
          String(payload.request_digest),
          String(payload.objective_digest),
          String(payload.envelope_digest),
          Number(payload.generation),
          event.fencing_token,
          event.occurred_at,
          event.seq,
          event.event_hash,
        ],
      );
      const leaseKey = String(payload.lease_key);
      this.#driver.run("INSERT INTO lease_counters(lease_key, last_token) VALUES (?, ?)", [leaseKey, event.fencing_token]);
      this.#driver.run(
        `INSERT INTO leases(lease_key, run_id, holder_id, fencing_token, heartbeat_at, expires_at, live)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [leaseKey, event.run_id, String(payload.holder_id), event.fencing_token, event.occurred_at, String(payload.expires_at)],
      );
      const obligations = payload.obligations as Array<Record<string, unknown>>;
      for (const obligation of obligations) {
        this.#driver.run(
          `INSERT INTO obligations(
            run_id, obligation_id, category, verifier_id, minimum_trust,
            status, achieved_trust, last_event_seq
          ) VALUES (?, ?, ?, ?, ?, 'PENDING', NULL, ?)`,
          [
            event.run_id,
            String(obligation.obligation_id),
            String(obligation.category),
            String(obligation.verifier_id),
            Number(obligation.minimum_trust),
            event.seq,
          ],
        );
      }
      this.#driver.run(
        `INSERT INTO outbox(outbox_id, run_id, kind, payload_jcs, status, event_seq)
         VALUES (?, ?, 'RUN_PREPARED', ?, 'PENDING', ?)`,
        [
          `${event.run_id}:prepared`,
          event.run_id,
          canonicalJson({ run_id: event.run_id, state: "PREPARED" }),
          event.seq,
        ],
      );
    } else {
      if (event.event_type === "RUN_STATE_CHANGED") {
        const nextState = String(payload.to) as RunState;
        this.#driver.run("UPDATE runs SET state = ? WHERE run_id = ?", [nextState, event.run_id]);
        const outbox = payload.outbox as Record<string, unknown>;
        this.#driver.run(
          `INSERT INTO outbox(outbox_id, run_id, kind, payload_jcs, status, event_seq)
           VALUES (?, ?, 'RUN_STATE_CHANGED', ?, 'PENDING', ?)`,
          [
            String(outbox.outbox_id),
            event.run_id,
            canonicalJson({ run_id: event.run_id, from: asJson(payload.from), to: asJson(payload.to) }),
            event.seq,
          ],
        );
        if (nextState === "CANCELLED" || nextState === "DONE") {
          this.#driver.run("UPDATE leases SET live = 0 WHERE run_id = ?", [event.run_id]);
        }
      } else if (event.event_type === "OWNER_APPROVAL_RECORDED") {
        const receipt = payload.receipt as Record<string, string>;
        this.#driver.run(
          `INSERT INTO approvals(
            receipt_id, run_id, actor_id, authn_method, action, authorization,
            approval_ref, owner_turn_digest, request_digest, approved_at,
            receipt_digest, last_event_seq
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            receipt.receipt_id ?? "",
            event.run_id,
            receipt.actor_id ?? "",
            receipt.authn_method ?? "",
            receipt.action ?? "",
            receipt.authorization ?? "",
            receipt.approval_ref ?? "",
            receipt.owner_turn_digest ?? "",
            receipt.request_digest ?? "",
            receipt.approved_at ?? "",
            String(payload.receipt_digest),
            event.seq,
          ],
        );
      } else if (event.event_type === "OWNER_CANCELLATION_RECORDED") {
        const receipt = payload.receipt as Record<string, string>;
        const run = this.#driver.get<{ readonly request_digest: string }>(
          "SELECT request_digest FROM runs WHERE run_id = ?",
          [event.run_id],
        );
        if (run === undefined) throw new Error("OWNER_CANCELLATION_REPLAY_RUN_MISSING");
        this.#driver.run(
          `INSERT INTO approvals(
            receipt_id, run_id, actor_id, authn_method, action, authorization,
            approval_ref, owner_turn_digest, request_digest, approved_at,
            receipt_digest, last_event_seq
          ) VALUES (?, ?, ?, ?, 'cancel_run', 'IMPLEMENT', ?, ?, ?, ?, ?, ?)`,
          [
            receipt.receipt_id ?? "",
            event.run_id,
            receipt.actor_id ?? "",
            receipt.authn_method ?? "",
            `local-cancel://${event.run_id}/${receipt.idempotency_key ?? ""}`,
            receipt.challenge_binding_digest ?? "",
            run.request_digest,
            receipt.decided_at ?? "",
            String(payload.receipt_digest),
            event.seq,
          ],
        );
        if (payload.from === "PREPARED" && payload.to === "EXECUTING") {
          this.#driver.run(
            "UPDATE outbox SET status = 'DELIVERED', event_seq = ? WHERE outbox_id = ? AND run_id = ? AND kind = 'RUN_PREPARED' AND status = 'PENDING'",
            [event.seq, `${event.run_id}:prepared`, event.run_id],
          );
        }
      } else if (event.event_type === "OBLIGATION_SATISFIED") {
        const receipt = payload.receipt as Record<string, string>;
        const trust = Number(payload.trust);
        this.#driver.run(
          `INSERT INTO verifier_receipts(
            verifier_receipt_id, run_id, obligation_id, verifier_id, trust_level,
            result, input_digest, result_digest, evidence_ref, last_event_seq
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            receipt.verifier_receipt_id ?? "",
            event.run_id,
            receipt.obligation_id ?? "",
            receipt.verifier_id ?? "",
            trust,
            receipt.result ?? "",
            receipt.input_digest ?? "",
            receipt.result_digest ?? "",
            receipt.evidence_ref ?? "",
            event.seq,
          ],
        );
        this.#driver.run(
          "UPDATE obligations SET status = 'SATISFIED', achieved_trust = ?, last_event_seq = ? WHERE run_id = ? AND obligation_id = ?",
          [trust, event.seq, event.run_id, receipt.obligation_id ?? ""],
        );
      } else if (event.event_type === "ARTIFACT_RECORDED") {
        const artifact = payload.artifact as Record<string, string>;
        this.#driver.run(
          "INSERT INTO artifacts(artifact_id, run_id, kind, location, artifact_digest, last_event_seq) VALUES (?, ?, ?, ?, ?, ?)",
          [artifact.artifact_id ?? "", event.run_id, artifact.kind ?? "", artifact.location ?? "", artifact.artifact_digest ?? "", event.seq],
        );
      } else if (event.event_type === "EVIDENCE_RECORDED") {
        const evidence = payload.evidence as Record<string, string | number>;
        this.#driver.run(
          `INSERT INTO evidence_records(
            evidence_id, run_id, candidate_revision, request_digest, objective_digest,
            envelope_digest, candidate_digest, evidence_digest,
            product_acceptance_status, last_event_seq
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(evidence.evidence_id),
            event.run_id,
            Number(evidence.candidate_revision),
            String(evidence.request_digest),
            String(evidence.objective_digest),
            String(evidence.envelope_digest),
            String(evidence.candidate_digest),
            String(payload.evidence_digest),
            String(evidence.product_acceptance_status),
            event.seq,
          ],
        );
      } else if (event.event_type === "LEASE_HEARTBEAT") {
        this.#driver.run(
          "UPDATE leases SET heartbeat_at = ?, expires_at = ? WHERE run_id = ?",
          [String(payload.heartbeat_at), String(payload.expires_at), event.run_id],
        );
      } else if (event.event_type === "SESSION_BOUND") {
        const session = payload.session as Record<string, unknown>;
        this.#driver.run(
          `INSERT INTO sessions(
            run_id, profile_id, thread_id, turn_id, status, capability_digest, last_event_seq
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(run_id, profile_id, thread_id) DO UPDATE SET
            turn_id = excluded.turn_id,
            status = excluded.status,
            capability_digest = excluded.capability_digest,
            last_event_seq = excluded.last_event_seq`,
          [
            event.run_id,
            String(session.profile_id),
            String(session.thread_id),
            session.turn_id === null ? null : String(session.turn_id),
            String(session.status),
            String(session.capability_digest),
            event.seq,
          ],
        );
      } else if (event.event_type === "WORKSPACE_BOUND") {
        const workspace = payload.workspace as Record<string, unknown>;
        this.#driver.run(
          `INSERT INTO workspaces(
            run_id, repository_full_name, base_sha, branch_name, worktree_path_digest,
            candidate_sha, candidate_revision, status, last_event_seq
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(run_id) DO UPDATE SET
            repository_full_name = excluded.repository_full_name,
            base_sha = excluded.base_sha,
            branch_name = excluded.branch_name,
            worktree_path_digest = excluded.worktree_path_digest,
            candidate_sha = excluded.candidate_sha,
            candidate_revision = excluded.candidate_revision,
            status = excluded.status,
            last_event_seq = excluded.last_event_seq`,
          [
            event.run_id,
            String(workspace.repository_full_name),
            String(workspace.base_sha),
            String(workspace.branch_name),
            String(workspace.worktree_path_digest),
            workspace.candidate_sha === null ? null : String(workspace.candidate_sha),
            Number(workspace.candidate_revision),
            String(workspace.status),
            event.seq,
          ],
        );
      } else if (event.event_type === "EXTERNAL_EFFECT_INTENT_RECORDED") {
        const intent = payload.intent as Record<string, unknown>;
        const effectPayload = intent.payload as JsonObject;
        this.#driver.run(
          `INSERT INTO outbox(outbox_id, run_id, kind, payload_jcs, status, event_seq)
           VALUES (?, ?, ?, ?, 'PENDING', ?)`,
          [
            String(intent.outbox_id),
            event.run_id,
            String(intent.effect_kind),
            canonicalJson(effectPayload),
            event.seq,
          ],
        );
        this.#driver.run(
          `INSERT INTO publications(
            run_id, effect_kind, identity_key, outbox_id, target_ref, candidate_sha,
            status, result_ref, readback_digest, last_event_seq
          ) VALUES (?, ?, ?, ?, ?, ?, 'INTENT_COMMITTED', NULL, NULL, ?)`,
          [
            event.run_id,
            String(intent.effect_kind),
            String(intent.identity_key),
            String(intent.outbox_id),
            String(intent.target_ref),
            intent.candidate_sha === null ? null : String(intent.candidate_sha),
            event.seq,
          ],
        );
      } else if (event.event_type === "EXTERNAL_EFFECT_RECONCILED") {
        const result = payload.result as Record<string, unknown>;
        this.#driver.run(
          "UPDATE outbox SET status = 'DELIVERED', event_seq = ? WHERE outbox_id = ?",
          [event.seq, String(result.outbox_id)],
        );
        this.#driver.run(
          `UPDATE publications SET status = 'CONFIRMED', result_ref = ?, readback_digest = ?,
             last_event_seq = ? WHERE outbox_id = ?`,
          [
            String(result.result_ref),
            String(result.readback_digest),
            event.seq,
            String(result.outbox_id),
          ],
        );
      } else if (event.event_type === "EVIDENCE_CORRECTION_RECONCILED") {
        const correction = payload.correction as Record<string, unknown>;
        this.#driver.run(
          "UPDATE publications SET readback_digest = ?, last_event_seq = ? WHERE outbox_id = ?",
          [
            String(correction.corrected_comment_readback_digest),
            event.seq,
            String(correction.evidence_outbox_id),
          ],
        );
      }
      this.#driver.run(
        "UPDATE runs SET updated_at = ?, last_event_seq = ?, last_event_hash = ? WHERE run_id = ?",
        [event.occurred_at, event.seq, event.event_hash, event.run_id],
      );
    }
    this.#driver.run(
      "UPDATE projection_meta SET last_event_seq = ?, last_event_hash = ? WHERE singleton = 1",
      [event.seq, event.event_hash],
    );
  }


  #governanceNow(): string {
    const at = this.#now(); const ms = Date.parse(at);
    if (!Number.isSafeInteger(ms)) throw new Error('CLOCK_UNTRUSTED');
    this.#governanceTimeHighWater = Math.max(this.#governanceTimeHighWater,ms);
    return at;
  }

  #requireGovernance(): void {
    if (!this.#governance) throw new Error('STORE_KIND_MISMATCH');
  }

  #readGovernance(id: string): AnyGovernanceRecord | undefined {
    this.#requireGovernance();
    const row = this.#driver.get<{ readonly state_json: string }>('SELECT state_json FROM governance_delegations WHERE delegation_id=?',[id]);
    return row === undefined ? undefined : readVersionedGovernanceRecord(row.state_json);
  }

  public getGovernance(id: string): GovernanceRecord {
    const record = this.#readGovernance(id);
    if (record === undefined) throw new Error('DELEGATION_NOT_FOUND');
    if (record.schema_version !== 'governance-delegation/v0.1') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return record;
  }

  public getGovernanceRecord(id: string): AnyGovernanceRecord {
    const record = this.#readGovernance(id);
    if (record === undefined) throw new Error('DELEGATION_NOT_FOUND');
    return record;
  }

  public listGovernanceRecords(): readonly AnyGovernanceRecord[] {
    this.#requireGovernance();
    return this.#driver.all<{ readonly state_json: string }>('SELECT state_json FROM governance_delegations ORDER BY delegation_id').map(row => readVersionedGovernanceRecord(row.state_json));
  }

  public listGovernance(): readonly GovernanceRecord[] {
    return this.listGovernanceRecords().map(record => {
      if (record.schema_version !== 'governance-delegation/v0.1') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
      return record;
    });
  }

  #writeGovernanceProjection(record: AnyGovernanceRecord): void {
    this.#driver.run(
      'INSERT INTO governance_delegations(delegation_id,pinned_digest,revision,state_json,last_event_seq,last_event_hash) VALUES (?,?,?,?,?,?) ON CONFLICT(delegation_id) DO UPDATE SET revision=excluded.revision,state_json=excluded.state_json,last_event_seq=excluded.last_event_seq,last_event_hash=excluded.last_event_hash',
      [record.delegation_id,record.seed.pinned_digest,record.revision,canonicalJson(asJson(record)),record.last_event_seq,record.last_event_hash]);
    for (const effect of record.effects) {
      this.#driver.run('INSERT INTO governance_effects(delegation_id,effect_id,logical_key,action_digest,admission_revision,status,effect_json,last_event_seq) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(delegation_id,logical_key) DO UPDATE SET status=excluded.status,effect_json=excluded.effect_json,last_event_seq=excluded.last_event_seq',
        [record.delegation_id,effect.effect_id,effect.logical_key,effect.action_digest,effect.admission_revision,effect.status,canonicalJson(asJson(effect)),record.last_event_seq]);
    }
    this.#driver.run('INSERT INTO governance_leases(delegation_id,holder_id,fencing_token,expires_at,live,last_event_seq) VALUES (?,?,?,?,?,?) ON CONFLICT(delegation_id) DO UPDATE SET holder_id=excluded.holder_id,fencing_token=excluded.fencing_token,expires_at=excluded.expires_at,live=excluded.live,last_event_seq=excluded.last_event_seq',
      [record.delegation_id,record.lease.holder_id,record.lease.fencing_token,record.lease.expires_at,record.lease.live?1:0,record.last_event_seq]);
  }

  #governanceEvent(id: string, type: `governance.v1.${string}`, data: JsonObject, revision: number, fence: number, at: string, pinned?: string): GovernanceRecord;
  #governanceEvent(id: string, type: `governance.v2.${string}`, data: JsonObject, revision: number, fence: number, at: string, pinned?: string): GovernanceRecordV2;
  #governanceEvent(id: string, type: `governance.v3.${string}`, data: JsonObject, revision: number, fence: number, at: string, pinned?: string): GovernanceRecordV3;
  #governanceEvent(id: string, type: `governance.v4.${string}`, data: JsonObject, revision: number, fence: number, at: string, pinned?: string): GovernanceRecordV4;
  #governanceEvent(id: string, type: string, data: JsonObject, revision: number, fence: number, at: string, pinned?: string): AnyGovernanceRecord;
  #governanceEvent(id: string, type: string, data: JsonObject, revision: number, fence: number, at: string, pinned?: string): AnyGovernanceRecord {
    const previous = this.#readGovernance(id);
    if (this.#injectedGovernanceClock && previous !== undefined && !previous.seed.synthetic) throw new Error('CLOCK_UNTRUSTED');
    const version = governanceEventVersion(type);
    const payload: JsonObject = {
      schema_version: `governance-event/${version}`,
      observed_time_floor_ms: Math.max(this.#governanceTimeHighWater, previous?.last_seen_ms ?? 0, Date.parse(at)),
      event_binding: { binding_version: `governance-binding/${version}`, subject_kind: 'governance-delegation',
        delegation_id: id, pinned_digest: previous?.seed.pinned_digest ?? pinned ?? '', revision },
      data,
    };
    const appended = this.#appendEvent(id,type,payload,this.#idFactory('gov-event'),fence,at);
    const row = this.#driver.get<EventRow>('SELECT * FROM events WHERE seq=?',[appended.seq]);
    if (row === undefined) throw new Error('EVENT_NOT_FOUND');
    const next = reduceVersionedGovernanceEvent(previous,row);
    this.#writeGovernanceProjection(next);
    return next;
  }

  #verifyGovernanceProjectionConsistency(): void {
    const expected = new Map<string,AnyGovernanceRecord>();
    for (const event of this.#driver.all<EventRow>("SELECT * FROM events WHERE run_id LIKE 'gov:%' ORDER BY seq")) {
      expected.set(event.run_id,reduceVersionedGovernanceEvent(expected.get(event.run_id),event));
    }
    const actual = this.listGovernanceRecords();
    if (actual.length !== expected.size) throw new Error('GOVERNANCE_PROJECTION_DRIFT');
    for (const record of actual) {
      const identity = this.#driver.get<{ readonly pinned_digest: string; readonly revision: number; readonly last_event_seq: number; readonly last_event_hash: string }>('SELECT pinned_digest,revision,last_event_seq,last_event_hash FROM governance_delegations WHERE delegation_id=?',[record.delegation_id]);
      if (identity?.pinned_digest !== record.seed.pinned_digest || identity.revision !== record.revision || identity.last_event_seq !== record.last_event_seq || identity.last_event_hash !== record.last_event_hash) throw new Error('GOVERNANCE_PROJECTION_DRIFT');
      if (canonicalJson(asJson(record)) !== canonicalJson(asJson(expected.get(record.delegation_id)))) throw new Error('GOVERNANCE_PROJECTION_DRIFT');
      const index = this.#driver.all<{ readonly effect_json: string; readonly action_digest: string; readonly effect_id: string; readonly admission_revision: number; readonly status: string; readonly last_event_seq: number }>('SELECT * FROM governance_effects WHERE delegation_id=? ORDER BY effect_id',[record.delegation_id]);
      if (index.length !== record.effects.length) throw new Error('GOVERNANCE_EFFECT_PROJECTION_DRIFT');
      for (const row of index) {
        const effect = record.effects.find(e => e.effect_id === row.effect_id);
        if (effect === undefined || row.effect_json !== canonicalJson(asJson(effect)) || row.action_digest !== effect.action_digest || row.admission_revision !== effect.admission_revision || row.status !== effect.status || row.last_event_seq !== record.last_event_seq) throw new Error('GOVERNANCE_EFFECT_PROJECTION_DRIFT');
      }
      const lease = this.#driver.get<{ readonly holder_id: string; readonly fencing_token: number; readonly expires_at: string; readonly live: number; readonly last_event_seq: number }>('SELECT * FROM governance_leases WHERE delegation_id=?',[record.delegation_id]);
      if (lease?.holder_id !== record.lease.holder_id || lease.fencing_token !== record.lease.fencing_token || lease.expires_at !== record.lease.expires_at || lease.live !== (record.lease.live?1:0) || lease.last_event_seq !== record.last_event_seq) throw new Error('GOVERNANCE_LEASE_PROJECTION_DRIFT');
    }
  }

  #governanceWriter(id: string, lease: GovernanceLease, observation = false): AnyGovernanceRecord {
    const record = this.getGovernanceRecord(id);
    if (this.#injectedGovernanceClock && !record.seed.synthetic) throw new Error('CLOCK_UNTRUSTED');
    const now = Date.parse(this.#governanceNow());
    if (!record.lease.live || record.lease.holder_id !== lease.holder_id || record.lease.fencing_token !== lease.fencing_token || lease.delegation_id !== id ||
      (!observation && now >= Date.parse(record.lease.expires_at))) throw new Error('LEASE_FENCED');
    return record;
  }

  #governanceWriterV1(id: string, lease: GovernanceLease, observation = false): GovernanceRecord {
    const record = this.#governanceWriter(id,lease,observation);
    if (record.schema_version !== 'governance-delegation/v0.1') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return record;
  }

  #governanceEventType(record: AnyGovernanceRecord, suffix: string): string {
    switch(record.schema_version) {
      case 'governance-delegation/v0.1': return `governance.v1.${suffix}`;
      case 'governance-delegation/v0.2': return `governance.v2.${suffix}`;
      case 'governance-delegation/v0.3': return `governance.v3.${suffix}`;
      case 'governance-delegation/v0.4': return `governance.v4.${suffix}`;
      default: throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    }
  }

  #validateGovernanceReceipt(record: GovernanceRecord, receipt: GovernanceReceipt, candidate = false): boolean {
    const duplicate = record.receipts.find(r => r.receipt_id === receipt.receipt_id);
    if (duplicate !== undefined) {
      if (canonicalJson(asJson(duplicate)) !== canonicalJson(asJson(receipt))) throw new Error('STALE_DECISION');
      return false;
    }
    if (receipt.delegation_id !== record.delegation_id || receipt.expected_revision !== record.revision ||
      receipt.candidate_digest !== (candidate ? record.candidate?.digest : governanceCardDigest(record))) throw new Error('STALE_DECISION');
    const synthetic = receipt.controller_id === 'synthetic-test-controller/v0.1' && receipt.authn_method === 'synthetic';
    const real = receipt.controller_id === 'local-owner-console/v0.1' && receipt.authn_method === 'os_user_presence';
    if (receipt.actor_id !== record.seed.owner_actor_id || (record.seed.synthetic ? !synthetic : !real)) throw new Error('OWNER_CHANNEL_REQUIRED');
    const now = Date.parse(this.#governanceNow()); const issued = Date.parse(receipt.issued_at);
    if (!Number.isSafeInteger(issued) || issued > now || issued < now - 5 * 60 * 1000 || receipt.actor_id.length === 0 || receipt.receipt_id.length === 0) throw new Error('STALE_DECISION');
    return true;
  }

  public createGovernance(seed: GovernanceSeed, holderId: string, ttlSeconds = 30): GovernanceRecord {
    this.#requireGovernance();
    if (this.#injectedGovernanceClock && !seed.synthetic) throw new Error('CLOCK_UNTRUSTED');
    return this.#transaction(() => {
      if (this.#readGovernance(seed.delegation_id) !== undefined) throw new Error('DELEGATION_ALREADY_EXISTS');
      const at = this.#governanceNow();
      const lease: GovernanceLease = { delegation_id: seed.delegation_id,holder_id:holderId,fencing_token:1,
        expires_at:new Date(Date.parse(at)+ttlSeconds*1000).toISOString(),live:true };
      return this.#governanceEvent(seed.delegation_id,'governance.v1.created',{seed:asJson(seed),lease:asJson(lease)},1,1,at,seed.pinned_digest);
    });
  }

  public acquireGovernanceLease(id: string, holderId: string, ttlSeconds = 30): GovernanceLease {
    return this.#transaction(() => {
      const record = this.getGovernanceRecord(id); const at = this.#governanceNow();
      if (record.lease.live && Date.parse(record.lease.expires_at) > Date.parse(at)) throw new Error('LEASE_HELD');
      const lease: GovernanceLease = { delegation_id:id,holder_id:holderId,fencing_token:record.lease.fencing_token+1,
        expires_at:new Date(Date.parse(at)+ttlSeconds*1000).toISOString(),live:true };
      return this.#governanceEvent(id,this.#governanceEventType(record,'lease'),{lease:asJson(lease)},record.revision,lease.fencing_token,at).lease;
    });
  }

  public heartbeatGovernanceLease(id: string, lease: GovernanceLease, ttlSeconds = 30): GovernanceLease {
    return this.#transaction(() => {
      const record = this.#governanceWriter(id,lease); const at = this.#governanceNow();
      if (Date.parse(at) < Math.max(record.last_seen_ms,this.#governanceTimeHighWater)) throw new Error('CLOCK_UNTRUSTED');
      const next = { ...record.lease, expires_at:new Date(Date.parse(at)+ttlSeconds*1000).toISOString() };
      return this.#governanceEvent(id,this.#governanceEventType(record,'lease'),{lease:asJson(next)},record.revision,next.fencing_token,at).lease;
    });
  }

  public releaseGovernanceLease(id: string, lease: GovernanceLease): void {
    this.#transaction(() => {
      const record = this.#governanceWriter(id,lease,true);
      this.#governanceEvent(id,this.#governanceEventType(record,'lease'),{lease:asJson({...record.lease,live:false})},record.revision,lease.fencing_token,this.#governanceNow());
    });
  }

  public approveGovernance(id: string, lease: GovernanceLease, receipt: GovernanceReceipt): GovernanceRecord {
    return this.#transaction(() => {
      const record = this.#governanceWriterV1(id,lease);
      if (!this.#validateGovernanceReceipt(record,receipt)) return record;
      if (receipt.action !== 'APPROVE' || record.grant !== null || record.control_state !== 'OPEN') throw new Error('AUTHORITY_CLOSED');
      const at = this.#governanceNow(); const now = Date.parse(at);
      if (now < Math.max(record.last_seen_ms,this.#governanceTimeHighWater)) throw new Error('CLOCK_UNTRUSTED');
      const grant: GovernanceGrant = { grant_id:id+':grant:'+receipt.receipt_id,issuer:receipt.actor_id,subject:record.subject,
        delegation_id:id,not_before_ms:now,expires_at_ms:now+60*60*1000,max_effects:record.current_max_effects,allowed_actions:record.current_scope };
      return this.#governanceEvent(id,'governance.v1.approved',{receipt:asJson(receipt),grant:asJson(grant)},record.revision+1,lease.fencing_token,at);
    });
  }

  public controlGovernance(id: string, lease: GovernanceLease, receipt: GovernanceReceipt, restriction?: GovernanceRestriction): GovernanceRecord {
    return this.#transaction(() => {
      const record = this.#governanceWriterV1(id,lease,receipt.action === 'CANCEL' || receipt.action === 'PAUSE');
      if (!this.#validateGovernanceReceipt(record,receipt)) return record;
      if (record.control_state === 'CANCELLED' || record.control_state === 'ACCEPTED') throw new Error('AUTHORITY_CLOSED');
      const at = this.#governanceNow(); const now = Date.parse(at);
      if (receipt.action === 'RESUME') {
        if (record.control_state !== 'PAUSED') throw new Error('STALE_DECISION');
        if (now < Math.max(record.last_seen_ms,this.#governanceTimeHighWater)) throw new Error('CLOCK_UNTRUSTED');
        if (record.has_unknown || record.effects.some(e => ['DISPATCHING','RUNNING','UNKNOWN'].includes(e.status))) throw new Error('EFFECT_UNKNOWN');
        if (record.grant === null || now >= record.grant.expires_at_ms) throw new Error('AUTHORITY_CLOSED');
      } else if (receipt.action === 'RESTRICT') {
        if (restriction === undefined || !Number.isSafeInteger(restriction.max_effects) || restriction.max_effects < 0 || restriction.max_effects > record.current_max_effects ||
            !restriction.allowed_actions.every(scope => record.current_scope.some(old => canonicalJson(asJson(scope)) === canonicalJson(asJson(old))))) throw new Error('SCOPE_MISMATCH');
      } else if (receipt.action !== 'PAUSE' && receipt.action !== 'CANCEL') throw new Error('INVALID_INPUT');
      return this.#governanceEvent(id,'governance.v1.control',{receipt:asJson(receipt),...(restriction===undefined?{}:{restriction:asJson(restriction)})},record.revision+1,lease.fencing_token,at);
    });
  }

  public admitGovernance(id: string, lease: GovernanceLease, proposal: GovernanceAction | string, expectedRevision: number, validateInputs?: (action: GovernanceAction) => void): GovernanceAdmission {
    // Parse before opening the transaction: malformed input cannot change quota or events.
    const action = parseGovernanceAction(typeof proposal === 'string' ? proposal : JSON.stringify(proposal));
    return this.#transaction(() => {
      const record = this.#governanceWriterV1(id,lease); const at = this.#governanceNow(); const now = Date.parse(at);
      const existing = record.effects.find(e => e.logical_key === action.logical_key);
      const decision = evaluateLogicalAdmission(record,action,{now_ms:now,expected_revision:expectedRevision,clock_trusted:now>=Math.max(record.last_seen_ms,this.#governanceTimeHighWater)},existing);
      if (decision.status === 'EXISTING' && existing !== undefined) return {status:'EXISTING',effect:existing};
      if (decision.status === 'REJECTED') return {status:'REJECTED',decision:decision.decision,reason:decision.reason,revision:record.revision};
      validateInputs?.(action);
      const effect: GovernanceEffect = {
        effect_id:this.#idFactory('effect'),logical_key:action.logical_key,action,action_digest:governanceActionDigest(action),
        admission_revision:record.revision,attempt:1,reservation:'RESERVED',status:'INTENT_RECORDED',cancel_status:'NONE',
        verification_status:'NOT_CHECKED',backend_identity:null,evidence:{},artifacts:[],reason:'ADMITTED',
        admitted_at:at,observed_at:at,observations:[],
      };
      this.#governanceEvent(id,'governance.v1.admitted',{effect:asJson(effect)},record.revision,lease.fencing_token,at);
      return {status:'ADMITTED',effect};
    });
  }

  #assertPlannedGovernanceEffect(record: GovernanceRecordV2 | GovernanceRecordV3 | GovernanceRecordV4, effect: GovernanceEffect): void {
    if (!record.plan.operation_refs.includes(effect.logical_key)) throw new Error('STALE_PLAN');
    const action = record.schema_version === 'governance-delegation/v0.2' ? actionFromOperationV2(record, effect.logical_key) : record.schema_version === 'governance-delegation/v0.3' ? actionFromOperationV3(record, effect.logical_key) : actionFromOperationV4(record, effect.logical_key);
    if (governanceActionDigest(action) !== effect.action_digest || governanceActionDigest(effect.action) !== effect.action_digest ||
        !record.proposal_links.some(link => link.effect_id === effect.effect_id && link.action_digest === effect.action_digest)) throw new Error('PROPOSAL_SOURCE_CONFLICT');
    if (effect.cancel_status !== 'NONE' || effect.backend_identity !== null || effect.verification_status !== 'NOT_CHECKED' || effect.artifacts.length !== 0) throw new Error('EFFECT_NOT_DISPATCHABLE');
  }

  public dispatchGovernance(id: string, lease: GovernanceLease, effectId: string, validateInputs?: (action: GovernanceAction) => void): GovernanceEffect {
    return this.#transaction(() => {
      const record = this.#governanceWriter(id,lease); const effect = record.effects.find(e=>e.effect_id===effectId);
      if (effect === undefined || effect.status !== 'INTENT_RECORDED') throw new Error('EFFECT_NOT_DISPATCHABLE');
      if (record.schema_version === 'governance-delegation/v0.2' || record.schema_version === 'governance-delegation/v0.3' || record.schema_version === 'governance-delegation/v0.4') {
        if (effect.reservation !== 'RESERVED') throw new Error('EFFECT_NOT_DISPATCHABLE');
        this.#assertPlannedGovernanceEffect(record, effect);
      }
      const at=this.#governanceNow(); const now=Date.parse(at);
      // This effect already reserved a slot. Revalidate scope/revision/time without charging again.
      const decision=evaluateAdmission({...record,consumed:Math.max(0,record.consumed-1)},effect.action,{now_ms:now,expected_revision:record.revision,clock_trusted:now>=Math.max(record.last_seen_ms,this.#governanceTimeHighWater)});
      if (decision.decision !== 'ALLOW') throw new Error(decision.reason);
      const active=this.#driver.get<{readonly count:number}>("SELECT count(*) AS count FROM governance_effects WHERE status IN ('DISPATCHING','RUNNING','UNKNOWN') OR json_extract(effect_json,'$.cancel_status') IN ('REQUESTED','FAILED','UNKNOWN')");
      if ((active?.count??0)>0) throw new Error('EFFECT_UNKNOWN');
      validateInputs?.(effect.action);
      const updated=this.#governanceEvent(id,this.#governanceEventType(record,'dispatching'),{effect_id:effectId},record.revision,lease.fencing_token,at);
      return updated.effects.find(e=>e.effect_id===effectId)!;
    });
  }

  /** Recheck after synchronous preparation, immediately before the controlled spawn.
   * This is not a reusable permit and does not make SQLite and OS spawn atomic. */
  public assertGovernanceWorkerLaunch(id: string, lease: GovernanceLease, effectId: string): void {
    this.#transaction(() => {
      const record = this.#governanceWriter(id, lease);
      const effect = record.effects.find(item => item.effect_id === effectId);
      if (effect === undefined || effect.status !== 'DISPATCHING' || effect.cancel_status !== 'NONE') throw new Error('EFFECT_NOT_DISPATCHABLE');
      if (record.schema_version === 'governance-delegation/v0.2' || record.schema_version === 'governance-delegation/v0.3' || record.schema_version === 'governance-delegation/v0.4') {
        if (effect.reservation !== 'CONSUMED') throw new Error('EFFECT_NOT_DISPATCHABLE');
        this.#assertPlannedGovernanceEffect(record, effect);
        const active = this.#driver.get<{ readonly count: number }>("SELECT count(*) AS count FROM governance_effects WHERE effect_id<>? AND (status IN ('DISPATCHING','RUNNING','UNKNOWN') OR json_extract(effect_json,'$.cancel_status') IN ('REQUESTED','FAILED','UNKNOWN'))", [effectId]);
        if ((active?.count ?? 0) > 0) throw new Error('EFFECT_UNKNOWN');
      }
      const now = Date.parse(this.#governanceNow());
      const decision = evaluateAdmission({ ...record, consumed: Math.max(0, record.consumed - 1) }, effect.action, {
        now_ms: now, expected_revision: record.revision, clock_trusted: now >= Math.max(record.last_seen_ms, this.#governanceTimeHighWater),
      });
      if (decision.decision !== 'ALLOW') throw new Error(decision.reason);
    });
  }

  public observeGovernance(id: string, lease: GovernanceLease, effectId: string, observation: GovernanceObservation): GovernanceEffect {
    return this.#transaction(() => {
      // Observation is deliberately separate from business authority: closed delegations retain late facts.
      const record=this.#governanceWriter(id,lease,true); const effect=record.effects.find(e=>e.effect_id===effectId);
      if (effect===undefined) throw new Error('EFFECT_NOT_FOUND');
      validateGovernanceObservation(effect,observation);
      const updated=this.#governanceEvent(id,this.#governanceEventType(record,'observed'),{effect_id:effectId,observation:asJson(observation)},record.revision,lease.fencing_token,this.#governanceNow());
      return updated.effects.find(e=>e.effect_id===effectId)!;
    });
  }

  public setGovernanceCandidate(id: string, lease: GovernanceLease, candidate: GovernanceCandidate): GovernanceRecord {
    return this.#transaction(() => {
      const record=this.#governanceWriterV1(id,lease);
      assertGovernanceCandidate(record,candidate);
      if (record.candidate?.digest===candidate.digest) return record;
      return this.#governanceEvent(id,'governance.v1.candidate',{candidate:asJson(candidate)},record.revision,lease.fencing_token,this.#governanceNow());
    });
  }

  public decideGovernanceCandidate(id: string, lease: GovernanceLease, receipt: GovernanceReceipt): GovernanceRecord {
    return this.#transaction(() => {
      const record=this.#governanceWriterV1(id,lease);
      if (!this.#validateGovernanceReceipt(record,receipt,true)) return record;
      if (receipt.action!=='ACCEPT' && receipt.action!=='REJECT') throw new Error('INVALID_INPUT');
      if (record.candidate===null) throw new Error('VERIFICATION_FAILED');
      assertGovernanceCandidate(record,record.candidate);
      return this.#governanceEvent(id,'governance.v1.decision',{receipt:asJson(receipt)},record.revision+1,lease.fencing_token,this.#governanceNow());
    });
  }

  public getGovernanceV2(id: string): GovernanceRecordV2 {
    const record = this.getGovernanceRecord(id);
    if (record.schema_version !== 'governance-delegation/v0.2') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return record;
  }

  #governanceWriterV2(id: string, lease: GovernanceLease, observation = false): GovernanceRecordV2 {
    const record = this.#governanceWriter(id,lease,observation);
    if (record.schema_version !== 'governance-delegation/v0.2') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return record;
  }

  #validateGovernanceReceiptV2(record: GovernanceRecordV2, receipt: GovernanceReceiptV2): boolean {
    validateReceiptV2(receipt);
    const duplicate = record.receipts.find(item => item.receipt_id === receipt.receipt_id);
    if (duplicate !== undefined) {
      if (canonicalJson(asJson(duplicate)) !== canonicalJson(asJson(receipt))) throw new Error('STALE_DECISION');
      return false;
    }
    if (receipt.delegation_id !== record.delegation_id || receipt.decision.expected_revision !== record.revision ||
        receipt.decision.card_digest !== governanceCardDigestV2(record)) throw new Error('STALE_DECISION');
    const synthetic = receipt.controller_id === 'synthetic-test-controller/v0.1' && receipt.authn_method === 'synthetic';
    const real = receipt.controller_id === 'local-owner-console/v0.1' && receipt.authn_method === 'os_user_presence';
    if (receipt.actor_id !== record.seed.owner_actor_id || (record.seed.synthetic ? !synthetic : !real)) throw new Error('OWNER_CHANNEL_REQUIRED');
    const now = Date.parse(this.#governanceNow()); const issued = Date.parse(receipt.issued_at);
    if (!Number.isSafeInteger(issued) || issued > now || issued < now - 5 * 60 * 1000) throw new Error('STALE_DECISION');
    return true;
  }

  public createGovernanceV2(seed: GovernanceSeedV2, holderId: string, ttlSeconds = 30): GovernanceRecordV2 {
    this.#requireGovernance();
    validateSeedV2(seed);
    if (this.#injectedGovernanceClock && !seed.synthetic) throw new Error('CLOCK_UNTRUSTED');
    return this.#transaction(() => {
      if (this.#readGovernance(seed.delegation_id) !== undefined) throw new Error('DELEGATION_ALREADY_EXISTS');
      const at = this.#governanceNow();
      const lease: GovernanceLease = { delegation_id: seed.delegation_id,holder_id:holderId,fencing_token:1,
        expires_at:new Date(Date.parse(at)+ttlSeconds*1000).toISOString(),live:true };
      return this.#governanceEvent(seed.delegation_id,'governance.v2.created',{seed:asJson(seed),lease:asJson(lease)},1,1,at,seed.pinned_digest);
    });
  }

  public approveGovernanceV2(id: string, lease: GovernanceLease, receipt: GovernanceReceiptV2): GovernanceRecordV2 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV2(id,lease);
      if (!this.#validateGovernanceReceiptV2(record,receipt)) return record;
      if (receipt.decision.action !== 'APPROVE' || record.grant !== null || record.control_state !== 'OPEN') throw new Error('AUTHORITY_CLOSED');
      const at = this.#governanceNow(); const now = Date.parse(at);
      if (now < Math.max(record.last_seen_ms,this.#governanceTimeHighWater)) throw new Error('CLOCK_UNTRUSTED');
      const grant: GovernanceGrant = { grant_id:id+':grant:'+receipt.receipt_id,issuer:receipt.actor_id,subject:record.subject,
        delegation_id:id,not_before_ms:now,expires_at_ms:now+60*60*1000,max_effects:record.current_max_effects,allowed_actions:record.current_scope };
      return this.#governanceEvent(id,'governance.v2.approved',{receipt:asJson(receipt),grant:asJson(grant)},record.revision+1,lease.fencing_token,at);
    });
  }

  /** One event and one SQLite transaction bind the complete visible decision, including both APPLY_CHANGE payloads. */
  public controlGovernanceV2(id: string, lease: GovernanceLease, receipt: GovernanceReceiptV2): GovernanceRecordV2 {
    return this.#transaction(() => {
      const action = receipt.decision.action;
      const record = this.#governanceWriterV2(id,lease,action === 'CANCEL' || action === 'PAUSE');
      if (!this.#validateGovernanceReceiptV2(record,receipt)) return record;
      if (record.control_state === 'CANCELLED' || record.control_state === 'ACCEPTED') throw new Error('AUTHORITY_CLOSED');
      const at = this.#governanceNow(); const now = Date.parse(at);
      if (action === 'RESUME') {
        if (record.control_state !== 'PAUSED') throw new Error('STALE_DECISION');
        if (now < Math.max(record.last_seen_ms,this.#governanceTimeHighWater)) throw new Error('CLOCK_UNTRUSTED');
        if (record.has_unknown || record.effects.some(effect => ['DISPATCHING','RUNNING','UNKNOWN'].includes(effect.status))) throw new Error('EFFECT_UNKNOWN');
        if (record.grant === null || now >= record.grant.expires_at_ms) throw new Error('AUTHORITY_CLOSED');
      }
      if (!['PAUSE','RESUME','CANCEL','RESTRICT_PERMISSION','REVISE_REQUIREMENTS','APPLY_CHANGE'].includes(action)) throw new Error('INVALID_INPUT');
      // The versioned reducer validates every payload before projections are committed. Any error rolls back the event too.
      return this.#governanceEvent(id,'governance.v2.control',{receipt:asJson(receipt)},record.revision+1,lease.fencing_token,at);
    });
  }

  public reviseGovernancePlan(id: string, lease: GovernanceLease, plan: PlanV2, expectedRevision: number, authenticatedSubject: string): GovernanceRecordV2 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV2(id,lease);
      validatePlanV2(plan,record.seed.capabilities);
      if (authenticatedSubject !== record.subject) throw new Error('PROPOSAL_SUBJECT_MISMATCH');
      if (record.revision !== expectedRevision || plan.revision !== record.plan.revision+1) throw new Error('STALE_PLAN');
      if (['CANCELLED','ACCEPTED'].includes(record.control_state)) throw new Error('AUTHORITY_CLOSED');
      return this.#governanceEvent(id,'governance.v2.plan',{plan:asJson(plan),authenticated_subject:authenticatedSubject},record.revision+1,lease.fencing_token,this.#governanceNow());
    });
  }

  public recordGovernanceProposalSource(id: string, lease: GovernanceLease, source: ProposalSourceV2): ProposalSourceV2 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV2(id,lease);
      validateSourceV2(source,record,{currentPlan:false});
      const previous = record.sources.find(item => item.source_record_id === source.source_record_id);
      if (previous !== undefined) {
        if (canonicalJson(asJson(previous)) !== canonicalJson(asJson(source))) throw new Error('PROPOSAL_SOURCE_CONFLICT');
        return previous;
      }
      if (['CANCELLED','ACCEPTED'].includes(record.control_state)) throw new Error('AUTHORITY_CLOSED');
      validateSourceV2(source,record,{currentPlan:true});
      const at = this.#governanceNow();
      if (Date.parse(source.created_at) > Date.parse(at)) throw new Error('PROPOSAL_SOURCE_INVALID');
      const updated = this.#governanceEvent(id,'governance.v2.source',{source:asJson(source)},record.revision,lease.fencing_token,at);
      return updated.sources.find(item => item.source_record_id === source.source_record_id)!;
    });
  }

  /** The sole v2 admission route re-reads the immutable source inside the latest-state transaction. */
  public submitGovernanceProposal(id: string, lease: GovernanceLease, sourceRecordId: string, validateInputs?: (action: GovernanceAction) => void): GovernanceAdmission {
    return this.#transaction(() => {
      const record = this.#governanceWriterV2(id,lease);
      const source = record.sources.find(item => item.source_record_id === sourceRecordId);
      if (source === undefined) throw new Error('PROPOSAL_SOURCE_NOT_FOUND');
      validateSourceV2(source,record,{currentPlan:false});
      const priorLink = record.proposal_links.find(item => item.source_record_id === sourceRecordId);
      if (priorLink !== undefined) {
        const prior = record.effects.find(effect => effect.effect_id === priorLink.effect_id);
        if (prior === undefined || prior.action_digest !== priorLink.action_digest) throw new Error('PROPOSAL_SOURCE_CONFLICT');
        return {status:'EXISTING',effect:prior};
      }
      if (['CANCELLED','ACCEPTED'].includes(record.control_state)) throw new Error('AUTHORITY_CLOSED');
      validateSourceV2(source,record,{currentPlan:true});
      const action = actionFromSourceV2(record,source);
      const at = this.#governanceNow(); const now = Date.parse(at);
      const existing = record.effects.find(effect => effect.logical_key === action.logical_key);
      const decision = evaluateLogicalAdmission(record,action,{now_ms:now,expected_revision:record.revision,clock_trusted:now>=Math.max(record.last_seen_ms,this.#governanceTimeHighWater)},existing);
      if (decision.status === 'REJECTED') return {status:'REJECTED',decision:decision.decision,reason:decision.reason,revision:record.revision};
      if (decision.status === 'EXISTING' && existing !== undefined) {
        const link: ProposalLinkV2 = {source_record_id:sourceRecordId,action_digest:existing.action_digest,effect_id:existing.effect_id};
        this.#governanceEvent(id,'governance.v2.linked',{link:asJson(link)},record.revision,lease.fencing_token,at);
        return {status:'EXISTING',effect:existing};
      }
      validateInputs?.(action);
      const effect: GovernanceEffect = {
        effect_id:this.#idFactory('effect'),logical_key:action.logical_key,action,action_digest:governanceActionDigest(action),
        admission_revision:record.revision,attempt:1,reservation:'RESERVED',status:'INTENT_RECORDED',cancel_status:'NONE',
        verification_status:'NOT_CHECKED',backend_identity:null,evidence:{},artifacts:[],reason:'ADMITTED',
        admitted_at:at,observed_at:at,observations:[],
      };
      const link: ProposalLinkV2 = {source_record_id:sourceRecordId,action_digest:effect.action_digest,effect_id:effect.effect_id};
      this.#governanceEvent(id,'governance.v2.admitted',{effect:asJson(effect),link:asJson(link)},record.revision,lease.fencing_token,at);
      return {status:'ADMITTED',effect};
    });
  }

  public setGovernanceCandidateV2(id: string, lease: GovernanceLease, candidate: GovernanceCandidateV2): GovernanceRecordV2 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV2(id,lease);
      assertGovernanceCandidateV2(record,candidate);
      if (record.candidate?.digest === candidate.digest) return record;
      return this.#governanceEvent(id,'governance.v2.candidate',{candidate:asJson(candidate)},record.revision,lease.fencing_token,this.#governanceNow());
    });
  }

  public decideGovernanceCandidateV2(id: string, lease: GovernanceLease, receipt: GovernanceReceiptV2): GovernanceRecordV2 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV2(id,lease);
      if (!this.#validateGovernanceReceiptV2(record,receipt)) return record;
      const decision = receipt.decision;
      if (decision.action !== 'ACCEPT' && decision.action !== 'REJECT') throw new Error('INVALID_INPUT');
      if (record.candidate === null) throw new Error('VERIFICATION_FAILED');
      if (decision.payload.candidate_digest !== record.candidate.digest || decision.payload.requirements_revision !== record.requirements.revision) throw new Error('STALE_DECISION');
      assertGovernanceCandidateV2(record,record.candidate);
      return this.#governanceEvent(id,'governance.v2.decision',{receipt:asJson(receipt)},record.revision+1,lease.fencing_token,this.#governanceNow());
    });
  }

  public getGovernanceV3(id: string): GovernanceRecordV3 {
    const record = this.getGovernanceRecord(id);
    if (record.schema_version !== 'governance-delegation/v0.3') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return record;
  }

  #governanceWriterV3(id: string, lease: GovernanceLease, observation = false): GovernanceRecordV3 {
    const record = this.#governanceWriter(id,lease,observation);
    if (record.schema_version !== 'governance-delegation/v0.3') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return record;
  }

  #validateGovernanceReceiptV3(record: GovernanceRecordV3, receipt: GovernanceReceiptV3): boolean {
    validateReceiptV3(receipt);
    const duplicate = record.receipts.find(item => item.receipt_id === receipt.receipt_id);
    if (duplicate !== undefined) {
      if (canonicalJson(asJson(duplicate)) !== canonicalJson(asJson(receipt))) throw new Error('STALE_DECISION');
      return false;
    }
    if (receipt.delegation_id !== record.delegation_id || receipt.decision.expected_revision !== record.revision ||
        receipt.decision.card_digest !== governanceCardDigestV3(record)) throw new Error('STALE_DECISION');
    const synthetic = receipt.controller_id === 'synthetic-test-controller/v0.1' && receipt.authn_method === 'synthetic';
    const real = receipt.controller_id === 'local-owner-console/v0.1' && receipt.authn_method === 'os_user_presence';
    if (receipt.actor_id !== record.seed.owner_actor_id || (record.seed.synthetic ? !synthetic : !real)) throw new Error('OWNER_CHANNEL_REQUIRED');
    const now = Date.parse(this.#governanceNow()); const issued = Date.parse(receipt.issued_at);
    if (!Number.isSafeInteger(issued) || issued > now || issued < now - 5 * 60 * 1000) throw new Error('STALE_DECISION');
    return true;
  }

  public createGovernanceV3(seed: GovernanceSeedV3, holderId: string, ttlSeconds = 30): GovernanceRecordV3 {
    this.#requireGovernance();
    validateSeedV3(seed);
    if (this.#injectedGovernanceClock && !seed.synthetic) throw new Error('CLOCK_UNTRUSTED');
    return this.#transaction(() => {
      if (this.#readGovernance(seed.delegation_id) !== undefined) throw new Error('DELEGATION_ALREADY_EXISTS');
      const at = this.#governanceNow();
      const lease: GovernanceLease = { delegation_id: seed.delegation_id,holder_id:holderId,fencing_token:1,
        expires_at:new Date(Date.parse(at)+ttlSeconds*1000).toISOString(),live:true };
      return this.#governanceEvent(seed.delegation_id,'governance.v3.created',{seed:asJson(seed),lease:asJson(lease)},1,1,at,seed.pinned_digest);
    });
  }

  public approveGovernanceV3(id: string, lease: GovernanceLease, receipt: GovernanceReceiptV3): GovernanceRecordV3 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV3(id,lease);
      if (!this.#validateGovernanceReceiptV3(record,receipt)) return record;
      if (receipt.decision.action !== 'APPROVE' || record.grant !== null || record.control_state !== 'OPEN') throw new Error('AUTHORITY_CLOSED');
      const at = this.#governanceNow(); const now = Date.parse(at);
      if (now < Math.max(record.last_seen_ms,this.#governanceTimeHighWater)) throw new Error('CLOCK_UNTRUSTED');
      const grant: GovernanceGrant = { grant_id:id+':grant:'+receipt.receipt_id,issuer:receipt.actor_id,subject:record.subject,
        delegation_id:id,not_before_ms:now,expires_at_ms:now+60*60*1000,max_effects:record.current_max_effects,allowed_actions:record.current_scope };
      return this.#governanceEvent(id,'governance.v3.approved',{receipt:asJson(receipt),grant:asJson(grant)},record.revision+1,lease.fencing_token,at);
    });
  }

  /** One event and one SQLite transaction bind the complete visible decision, including both APPLY_CHANGE payloads. */
  public controlGovernanceV3(id: string, lease: GovernanceLease, receipt: GovernanceReceiptV3): GovernanceRecordV3 {
    return this.#transaction(() => {
      const action = receipt.decision.action;
      const record = this.#governanceWriterV3(id,lease,action === 'CANCEL' || action === 'PAUSE');
      if (!this.#validateGovernanceReceiptV3(record,receipt)) return record;
      if (record.control_state === 'CANCELLED' || record.control_state === 'ACCEPTED') throw new Error('AUTHORITY_CLOSED');
      const at = this.#governanceNow(); const now = Date.parse(at);
      if (action === 'RESUME') {
        if (record.control_state !== 'PAUSED') throw new Error('STALE_DECISION');
        if (now < Math.max(record.last_seen_ms,this.#governanceTimeHighWater)) throw new Error('CLOCK_UNTRUSTED');
        if (record.has_unknown || record.model_calls.some(call => ['DISPATCH_MARKED','UNKNOWN'].includes(call.status)) || record.effects.some(effect => ['DISPATCHING','RUNNING','UNKNOWN'].includes(effect.status))) throw new Error('EFFECT_UNKNOWN');
        if (record.grant === null || now >= record.grant.expires_at_ms) throw new Error('AUTHORITY_CLOSED');
      }
      if (!['PAUSE','RESUME','CANCEL','RESTRICT_PERMISSION','REVISE_REQUIREMENTS','APPLY_CHANGE'].includes(action)) throw new Error('INVALID_INPUT');
      // The versioned reducer validates every payload before projections are committed. Any error rolls back the event too.
      return this.#governanceEvent(id,'governance.v3.control',{receipt:asJson(receipt)},record.revision+1,lease.fencing_token,at);
    });
  }

  public reviseGovernancePlanV3(id: string, lease: GovernanceLease, plan: PlanV3, expectedRevision: number, authenticatedSubject: string): GovernanceRecordV3 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV3(id,lease);
      validatePlanV3(plan,record.seed.capabilities);
      if (authenticatedSubject !== record.subject) throw new Error('PROPOSAL_SUBJECT_MISMATCH');
      if (record.revision !== expectedRevision || plan.revision !== record.plan.revision+1) throw new Error('STALE_PLAN');
      if (['CANCELLED','ACCEPTED'].includes(record.control_state)) throw new Error('AUTHORITY_CLOSED');
      return this.#governanceEvent(id,'governance.v3.plan',{plan:asJson(plan),authenticated_subject:authenticatedSubject},record.revision+1,lease.fencing_token,this.#governanceNow());
    });
  }

  public recordGovernanceProposalSourceV3(id: string, lease: GovernanceLease, source: ProposalSourceV3): ProposalSourceV3 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV3(id,lease);
      validateSourceV3(source,record,false);
      const previous = record.sources.find(item => item.source_record_id === source.source_record_id);
      if (previous !== undefined) {
        if (canonicalJson(asJson(previous)) !== canonicalJson(asJson(source))) throw new Error('PROPOSAL_SOURCE_CONFLICT');
        return previous;
      }
      if (['CANCELLED','ACCEPTED'].includes(record.control_state)) throw new Error('AUTHORITY_CLOSED');
      validateSourceV3(source,record,true);
      const at = this.#governanceNow();
      if (Date.parse(at) >= Date.parse(record.seed.model_policy.expiresAt)) throw new Error('AUTHORITY_CLOSED');
      if (Date.parse(source.created_at) > Date.parse(at)) throw new Error('PROPOSAL_SOURCE_INVALID');
      const updated = this.#governanceEvent(id,'governance.v3.source',{source:asJson(source)},record.revision,lease.fencing_token,at);
      return updated.sources.find(item => item.source_record_id === source.source_record_id)!;
    });
  }

  /** The v3 admission route re-reads the immutable source inside the latest-state transaction. */
  public submitGovernanceProposalV3(id: string, lease: GovernanceLease, sourceRecordId: string, validateInputs?: (action: GovernanceAction) => void): GovernanceAdmission {
    return this.#transaction(() => {
      const record = this.#governanceWriterV3(id,lease);
      const source = record.sources.find(item => item.source_record_id === sourceRecordId);
      if (source === undefined) throw new Error('PROPOSAL_SOURCE_NOT_FOUND');
      validateSourceV3(source,record,false);
      const priorLink = record.proposal_links.find(item => item.source_record_id === sourceRecordId);
      if (priorLink !== undefined) {
        const prior = record.effects.find(effect => effect.effect_id === priorLink.effect_id);
        if (prior === undefined || prior.action_digest !== priorLink.action_digest) throw new Error('PROPOSAL_SOURCE_CONFLICT');
        return {status:'EXISTING',effect:prior};
      }
      if (['CANCELLED','ACCEPTED'].includes(record.control_state)) throw new Error('AUTHORITY_CLOSED');
      validateSourceV3(source,record,true);
      const action = actionFromSourceV3(record,source);
      const at = this.#governanceNow(); const now = Date.parse(at);
      if (now >= Date.parse(record.seed.model_policy.expiresAt)) throw new Error('AUTHORITY_CLOSED');
      const existing = record.effects.find(effect => effect.logical_key === action.logical_key);
      const decision = evaluateLogicalAdmission(record,action,{now_ms:now,expected_revision:record.revision,clock_trusted:now>=Math.max(record.last_seen_ms,this.#governanceTimeHighWater)},existing);
      if (decision.status === 'REJECTED') return {status:'REJECTED',decision:decision.decision,reason:decision.reason,revision:record.revision};
      if (decision.status === 'EXISTING' && existing !== undefined) {
        const link: ProposalLinkV2 = {source_record_id:sourceRecordId,action_digest:existing.action_digest,effect_id:existing.effect_id};
        this.#governanceEvent(id,'governance.v3.linked',{link:asJson(link)},record.revision,lease.fencing_token,at);
        return {status:'EXISTING',effect:existing};
      }
      validateInputs?.(action);
      const effect: GovernanceEffect = {
        effect_id:this.#idFactory('effect'),logical_key:action.logical_key,action,action_digest:governanceActionDigest(action),
        admission_revision:record.revision,attempt:1,reservation:'RESERVED',status:'INTENT_RECORDED',cancel_status:'NONE',
        verification_status:'NOT_CHECKED',backend_identity:null,evidence:{},artifacts:[],reason:'ADMITTED',
        admitted_at:at,observed_at:at,observations:[],
      };
      const link: ProposalLinkV2 = {source_record_id:sourceRecordId,action_digest:effect.action_digest,effect_id:effect.effect_id};
      this.#governanceEvent(id,'governance.v3.admitted',{effect:asJson(effect),link:asJson(link)},record.revision,lease.fencing_token,at);
      return {status:'ADMITTED',effect};
    });
  }

  public setGovernanceCandidateV3(id: string, lease: GovernanceLease, candidate: GovernanceCandidateV3): GovernanceRecordV3 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV3(id,lease);
      assertGovernanceCandidateV3(record,candidate);
      if (record.candidate?.digest === candidate.digest) return record;
      return this.#governanceEvent(id,'governance.v3.candidate',{candidate:asJson(candidate)},record.revision,lease.fencing_token,this.#governanceNow());
    });
  }

  public decideGovernanceCandidateV3(id: string, lease: GovernanceLease, receipt: GovernanceReceiptV3): GovernanceRecordV3 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV3(id,lease);
      if (!this.#validateGovernanceReceiptV3(record,receipt)) return record;
      const decision = receipt.decision;
      if (decision.action !== 'ACCEPT' && decision.action !== 'REJECT') throw new Error('INVALID_INPUT');
      if (record.candidate === null) throw new Error('VERIFICATION_FAILED');
      if (decision.payload.candidate_digest !== record.candidate.digest || decision.payload.requirements_revision !== record.requirements.revision) throw new Error('STALE_DECISION');
      assertGovernanceCandidateV3(record,record.candidate);
      return this.#governanceEvent(id,'governance.v3.decision',{receipt:asJson(receipt)},record.revision+1,lease.fencing_token,this.#governanceNow());
    });
  }

  /** Request bytes exist before PREPARED; only this persisted record grants send eligibility. */
  public prepareGovernanceModelCallV3(id:string,lease:GovernanceLease,call:PreparedModelCallV3,validateRequest?:()=>void):ModelCallV3 {
    return this.#transaction(()=>{
      validateRequest?.();
      const record=this.#governanceWriterV3(id,lease);validateModelCallV3(call);
      const existing=record.model_calls.find(item=>item.call_id===call.call_id);
      if(existing){if(canonicalJson(asJson(existing))!==canonicalJson(asJson(call)))throw new Error('MODEL_CALL_CONFLICT');return existing;}
      const at=this.#governanceNow();assertModelAdmissionV3(record,call,Date.parse(at));
      const updated=this.#governanceEvent(id,'governance.v3.model_prepared',{call:asJson(call)},record.revision,lease.fencing_token,at);
      return updated.model_calls.find(item=>item.call_id===call.call_id)!;
    });
  }

  /** Atomic quota reservation, current control/context/lease check and durable send marker. */
  public markGovernanceModelDispatchV3(id:string,lease:GovernanceLease,callId:string,validateRequest?:()=>void):ModelCallV3 {
    return this.#transaction(()=>{
      validateRequest?.();
      const record=this.#governanceWriterV3(id,lease),call=record.model_calls.find(item=>item.call_id===callId);
      if(!call||call.status!=='PREPARED')throw new Error('MODEL_CALL_NOT_PREPARED');
      const at=this.#governanceNow();assertModelAdmissionV3(record,call,Date.parse(at));
      const updated=this.#governanceEvent(id,'governance.v3.model_dispatch',{call_id:callId},record.revision,lease.fencing_token,at);
      return updated.model_calls.find(item=>item.call_id===callId)!;
    });
  }

  /** Final synchronous check immediately before the single network send; not a reusable permit. */
  public assertGovernanceModelSendV3(id:string,lease:GovernanceLease,callId:string,validateRequest?:()=>void):void {
    this.#transaction(()=>{
      validateRequest?.();
      const record=this.#governanceWriterV3(id,lease),call=record.model_calls.find(item=>item.call_id===callId);
      if(!call||call.status!=='DISPATCH_MARKED')throw new Error('MODEL_CALL_NOT_DISPATCHABLE');
      assertModelAdmissionV3(record,call,Date.parse(this.#governanceNow()),true);
    });
  }

  /** Completion records facts even after pause; stale response never receives current context. */
  public finishGovernanceModelCallV3(id:string,lease:GovernanceLease,callId:string,status:'SUCCEEDED'|'FAILED'|'STALE'|'NOT_SENT'|'UNKNOWN',response:ModelResponseV3|null,reason:string):ModelCallV3 {
    return this.#transaction(()=>{
      const record=this.#governanceWriterV3(id,lease,true),call=record.model_calls.find(item=>item.call_id===callId);
      if(!call)throw new Error('MODEL_CALL_NOT_FOUND');
      if(!['PREPARED','DISPATCH_MARKED'].includes(call.status)){
        if(call.status===status&&canonicalJson(asJson(call.response))===canonicalJson(asJson(response))&&call.reason===reason)return call;
        throw new Error('MODEL_CALL_CONFLICT');
      }
      const updated=this.#governanceEvent(id,'governance.v3.model_finished',{call_id:callId,status,response:asJson(response),reason},record.revision,lease.fencing_token,this.#governanceNow());
      return updated.model_calls.find(item=>item.call_id===callId)!;
    });
  }

  public getGovernanceV4(id: string): GovernanceRecordV4 {
    const record = this.getGovernanceRecord(id);
    if (record.schema_version !== 'governance-delegation/v0.4') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return record;
  }

  #governanceWriterV4(id: string, lease: GovernanceLease, observation = false): GovernanceRecordV4 {
    const record = this.#governanceWriter(id, lease, observation);
    if (record.schema_version !== 'governance-delegation/v0.4') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return record;
  }

  #validateGovernanceReceiptV4(record: GovernanceRecordV4, receipt: GovernanceReceiptV4): boolean {
    validateReceiptV4(receipt);
    const duplicate = record.receipts.find(item => item.receipt_id === receipt.receipt_id);
    if (duplicate !== undefined) {
      if (canonicalJson(asJson(duplicate)) !== canonicalJson(asJson(receipt))) throw new Error('STALE_DECISION');
      return false;
    }
    if (receipt.delegation_id !== record.delegation_id || receipt.decision.expected_revision !== record.revision || receipt.decision.card_digest !== governanceCardDigestV4(record)) throw new Error('STALE_DECISION');
    if (receipt.actor_id !== record.seed.owner_actor_id || record.seed.synthetic !== (receipt.authn_method === 'synthetic')) throw new Error('OWNER_CHANNEL_REQUIRED');
    const now = Date.parse(this.#governanceNow()), issued = Date.parse(receipt.issued_at);
    if (!Number.isSafeInteger(issued) || issued > now || issued < now - 300000) throw new Error('STALE_DECISION');
    return true;
  }

  public createGovernanceV4(seed: GovernanceSeedV4, holderId: string, ttlSeconds = 30): GovernanceRecordV4 {
    this.#requireGovernance(); validateSeedV4(seed);
    if (this.#injectedGovernanceClock && !seed.synthetic) throw new Error('CLOCK_UNTRUSTED');
    return this.#transaction(() => {
      if (this.#readGovernance(seed.delegation_id) !== undefined) throw new Error('DELEGATION_ALREADY_EXISTS');
      const at = this.#governanceNow();
      const lease: GovernanceLease = { delegation_id: seed.delegation_id, holder_id: holderId, fencing_token: 1,
        expires_at: new Date(Date.parse(at) + ttlSeconds * 1000).toISOString(), live: true };
      return this.#governanceEvent(seed.delegation_id, 'governance.v4.created', { seed: asJson(seed), lease: asJson(lease) }, 1, 1, at, seed.pinned_digest);
    });
  }

  public approveGovernanceV4(id: string, lease: GovernanceLease, receipt: GovernanceReceiptV4): GovernanceRecordV4 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV4(id, lease);
      if (!this.#validateGovernanceReceiptV4(record, receipt)) return record;
      if (receipt.decision.action !== 'APPROVE' || record.grant !== null || record.control_state !== 'OPEN') throw new Error('AUTHORITY_CLOSED');
      const at = this.#governanceNow(), now = Date.parse(at);
      if (now < Math.max(record.last_seen_ms, this.#governanceTimeHighWater)) throw new Error('CLOCK_UNTRUSTED');
      const grant: GovernanceGrant = { grant_id: id + ':grant:' + receipt.receipt_id, issuer: receipt.actor_id, subject: record.subject,
        delegation_id: id, not_before_ms: now, expires_at_ms: now + 3600000, max_effects: record.current_max_effects, allowed_actions: record.current_scope };
      return this.#governanceEvent(id, 'governance.v4.approved', { receipt: asJson(receipt), grant: asJson(grant) }, record.revision + 1, lease.fencing_token, at);
    });
  }

  public controlGovernanceV4(id: string, lease: GovernanceLease, receipt: GovernanceReceiptV4): GovernanceRecordV4 {
    return this.#transaction(() => {
      const action = receipt.decision.action;
      const record = this.#governanceWriterV4(id, lease, action === 'CANCEL' || action === 'PAUSE');
      if (!this.#validateGovernanceReceiptV4(record, receipt)) return record;
      if (['CANCELLED', 'ACCEPTED'].includes(record.control_state)) throw new Error('AUTHORITY_CLOSED');
      if (!['PAUSE', 'RESUME', 'CONTINUE', 'CANCEL', 'RESTRICT_PERMISSION', 'REVISE_REQUIREMENTS', 'APPLY_CHANGE'].includes(action)) throw new Error('INVALID_INPUT');
      return this.#governanceEvent(id, 'governance.v4.control', { receipt: asJson(receipt) }, record.revision + 1, lease.fencing_token, this.#governanceNow());
    });
  }

  public reviseGovernancePlanV4(id: string, lease: GovernanceLease, plan: PlanV4, expectedRevision: number, authenticatedSubject: string): GovernanceRecordV4 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV4(id, lease); validatePlanV4(plan, record.seed.capabilities);
      if (authenticatedSubject !== record.subject) throw new Error('PROPOSAL_SUBJECT_MISMATCH');
      if (record.revision !== expectedRevision || plan.revision !== record.plan.revision + 1) throw new Error('STALE_PLAN');
      if (['CANCELLED', 'ACCEPTED'].includes(record.control_state)) throw new Error('AUTHORITY_CLOSED');
      return this.#governanceEvent(id, 'governance.v4.plan', { plan: asJson(plan), authenticated_subject: authenticatedSubject }, record.revision + 1, lease.fencing_token, this.#governanceNow());
    });
  }

  public recordGovernanceProposalSourceV4(id: string, lease: GovernanceLease, source: ExternalSourceV4): ExternalSourceV4 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV4(id, lease); validateSourceV4(source, record);
      const previous = record.sources.find(item => item.source_record_id === source.source_record_id);
      if (previous) {
        if (canonicalJson(asJson(previous)) !== canonicalJson(asJson(source))) throw new Error('PROPOSAL_SOURCE_CONFLICT');
        return previous;
      }
      const nativeKey = nativeInvocationKeyV4(source);
      const nativeDuplicate = nativeKey === null ? undefined : record.sources.find(item => nativeInvocationKeyV4(item) === nativeKey);
      if (nativeDuplicate) {
        if (nativeDuplicate.raw_payload !== source.raw_payload) throw new Error('PROPOSAL_SOURCE_CONFLICT');
        return nativeDuplicate;
      }
      if (['CANCELLED', 'ACCEPTED'].includes(record.control_state)) throw new Error('AUTHORITY_CLOSED');
      const args = JSON.parse(source.raw_payload) as ExternalProposalArguments;
      const unlinked = record.sources.find(item => item.context.semantic_digest === source.context.semantic_digest &&
        (JSON.parse(item.raw_payload) as ExternalProposalArguments).operation_ref === args.operation_ref && !record.proposal_links.some(link => link.source_record_id === item.source_record_id));
      if (unlinked) throw new Error(`RECOVERY_REQUIRED:${unlinked.source_record_id}`);
      const at = this.#governanceNow(); if (Date.parse(source.created_at) > Date.parse(at)) throw new Error('PROPOSAL_SOURCE_INVALID');
      const updated = this.#governanceEvent(id, 'governance.v4.source', { source: asJson(source) }, record.revision, lease.fencing_token, at);
      const saved = updated.sources.find(item => item.source_record_id === source.source_record_id)!;
      this.#externalIntakesV4.set(saved, { sourceId: saved.source_record_id, holderId: lease.holder_id, fence: lease.fencing_token });
      return saved;
    });
  }

  /** Immutable source and current authorization are checked in one admission transaction. */
  public submitGovernanceProposalV4(id: string, lease: GovernanceLease, sourceRecordId: string, validateInputs?: (action: GovernanceAction) => void,
    options: { readonly intakeSource?: ExternalSourceV4; readonly recoveryReceiptId?: string } = {}): GovernanceAdmission {
    return this.#transaction(() => {
      const record = this.#governanceWriterV4(id, lease), source = record.sources.find(item => item.source_record_id === sourceRecordId);
      if (!source) throw new Error('PROPOSAL_SOURCE_NOT_FOUND'); validateSourceV4(source, record);
      const priorLink = record.proposal_links.find(item => item.source_record_id === sourceRecordId);
      if (priorLink) {
        const prior = record.effects.find(effect => effect.effect_id === priorLink.effect_id);
        if (!prior || prior.action_digest !== priorLink.action_digest) throw new Error('PROPOSAL_SOURCE_CONFLICT');
        return { status: 'EXISTING', effect: prior };
      }
      const operationRef = (JSON.parse(source.raw_payload) as ExternalProposalArguments).operation_ref;
      if (!record.effects.some(effect => effect.logical_key === operationRef) && options.recoveryReceiptId === undefined) {
        const intake = options.intakeSource === undefined ? undefined : this.#externalIntakesV4.get(options.intakeSource);
        if (options.intakeSource !== undefined) this.#externalIntakesV4.delete(options.intakeSource);
        if (!intake || intake.sourceId !== sourceRecordId || intake.holderId !== lease.holder_id || intake.fence !== lease.fencing_token ||
            canonicalJson(asJson(options.intakeSource)) !== canonicalJson(asJson(source))) throw new Error('RECOVERY_DECISION_REQUIRED');
      }
      const action = actionFromSourceV4(record, source);
      if (source.context.semantic_digest !== semanticContextDigestV4(record)) throw new Error('STALE_EXTERNAL_CONTEXT');
      const existing = record.effects.find(effect => effect.logical_key === action.logical_key);
      // An already-admitted operation stays an existing fact even after a transport retry.
      if (existing) {
        const recognized = evaluateLogicalAdmission(record, action, { now_ms: Date.parse(this.#governanceNow()), expected_revision: record.revision, clock_trusted: true }, existing);
        if (recognized.status !== 'EXISTING') throw new Error('PROPOSAL_SOURCE_CONFLICT');
        if (['CANCELLED', 'ACCEPTED'].includes(record.control_state)) return { status: 'EXISTING', effect: existing };
        const link: ProposalLinkV2 = { source_record_id: sourceRecordId, action_digest: existing.action_digest, effect_id: existing.effect_id };
        this.#governanceEvent(id, 'governance.v4.linked', { link: asJson(link) }, record.revision, lease.fencing_token, this.#governanceNow());
        return { status: 'EXISTING', effect: existing };
      }
      if (options.recoveryReceiptId !== undefined) {
        const recovery = record.receipts.find(receipt => receipt.receipt_id === options.recoveryReceiptId);
        if (!recovery || recovery.decision.action !== 'CONTINUE' || recovery.decision.payload.source_record_id !== sourceRecordId || recovery.decision.payload.effect_id !== null ||
            recovery.decision.expected_revision + 1 !== record.revision || recovery.decision.payload.context_digest !== semanticContextDigestV4(record)) throw new Error('RECOVERY_DECISION_REQUIRED');
      } else if (source.context.revision !== record.revision) throw new Error('STALE_EXTERNAL_CONTEXT');
      const at = this.#governanceNow(), now = Date.parse(at);
      const decision = evaluateLogicalAdmission(record, action, { now_ms: now, expected_revision: record.revision,
        clock_trusted: now >= Math.max(record.last_seen_ms, this.#governanceTimeHighWater) }, undefined);
      if (decision.status === 'REJECTED') return { status: 'REJECTED', decision: decision.decision, reason: decision.reason, revision: record.revision };
      if (decision.status !== 'ADMITTED') throw new Error('PROPOSAL_SOURCE_CONFLICT');
      validateInputs?.(action);
      const effect: GovernanceEffect = { effect_id: this.#idFactory('effect'), logical_key: action.logical_key, action, action_digest: governanceActionDigest(action),
        admission_revision: record.revision, attempt: 1, reservation: 'RESERVED', status: 'INTENT_RECORDED', cancel_status: 'NONE', verification_status: 'NOT_CHECKED',
        backend_identity: null, evidence: {}, artifacts: [], reason: 'ADMITTED', admitted_at: at, observed_at: at, observations: [] };
      const link: ProposalLinkV2 = { source_record_id: sourceRecordId, action_digest: effect.action_digest, effect_id: effect.effect_id };
      this.#governanceEvent(id, 'governance.v4.admitted', { effect: asJson(effect), link: asJson(link), recovery_receipt_id: options.recoveryReceiptId ?? null }, record.revision, lease.fencing_token, at);
      return { status: 'ADMITTED', effect };
    });
  }

  public setGovernanceCandidateV4(id: string, lease: GovernanceLease, candidate: GovernanceCandidateV4): GovernanceRecordV4 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV4(id, lease); assertGovernanceCandidateV4(record, candidate);
      if (record.candidate?.digest === candidate.digest) return record;
      return this.#governanceEvent(id, 'governance.v4.candidate', { candidate: asJson(candidate) }, record.revision, lease.fencing_token, this.#governanceNow());
    });
  }

  public decideGovernanceCandidateV4(id: string, lease: GovernanceLease, receipt: GovernanceReceiptV4): GovernanceRecordV4 {
    return this.#transaction(() => {
      const record = this.#governanceWriterV4(id, lease);
      if (!this.#validateGovernanceReceiptV4(record, receipt)) return record;
      const decision = receipt.decision;
      if (decision.action !== 'ACCEPT' && decision.action !== 'REJECT') throw new Error('INVALID_INPUT');
      if (!record.candidate) throw new Error('VERIFICATION_FAILED');
      if (decision.payload.candidate_digest !== record.candidate.digest || decision.payload.requirements_revision !== record.requirements.revision) throw new Error('STALE_DECISION');
      assertGovernanceCandidateV4(record, record.candidate);
      return this.#governanceEvent(id, 'governance.v4.decision', { receipt: asJson(receipt) }, record.revision + 1, lease.fencing_token, this.#governanceNow());
    });
  }

  public testOnlyExec(sql: string): void {
    if (process.env.NODE_ENV !== "test") {
      throw new Error("TEST_ONLY_DATABASE_MUTATION_DISABLED");
    }
    this.#driver.exec(sql);
  }

  public close(): void {
    this.#driver.close();
  }
}
