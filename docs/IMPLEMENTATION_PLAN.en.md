# ADOS implementation plan and code map

[中文](IMPLEMENTATION_PLAN.md) · [Architecture](ARCHITECTURE.en.md) · [Status](STATUS.md) · [Phase 1 contract](contracts/GOVERNED_PROPOSALS_PHASE1.en.md)

**Updated 4 December 2026.** The Owner accepted Phase 1, which was merged through [PR #4](https://github.com/ian-721/ados/pull/4). The current code baseline is `c5078830ec0cca1b22b3b84da04ba4a25f487059`. Phase 2 implementation has been approved: retain a provider-neutral model interface and use DeepSeek to complete the first real CSV task. Its implementation and live results are pending.

This page describes the implementation sequence and code responsibilities. [Architecture v0.3](ARCHITECTURE.en.md) describes the complete system design; [Governed Proposals v0.2](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md) describes the current runtime interface. The original planning review used `8da284ab9a4f3a47035b669a2059e8defc222b6b`; its v0.1 architecture and implementation records remain in their original documents.

## 1. What Phase 1 delivered

A task now expresses capabilities, plans, permission and delivery requirements separately. For example, permission may cover A and B while the user requires only A and the plan executes only A. A can form a candidate once it is complete and verified. If the user still requires A and B but prohibits new B fits, B remains a missing deliverable.

Built-in templates drive real workers through the common proposal entry. A proposal's source is saved, parsed again at admission, then passed through the existing authority, quota, execution and verification path. This entry provides the foundation for model proposals while keeping the template source visible.

The same console supports creation, approval, change previews, pause, continuation, result inspection and acceptance. The [implementation report](../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md) records Phase 1 verification, repairs and the actual Owner experience.

## 2. Delivery sequence

| Phase | Observable result | Status and dependencies | Implementation scope |
| --- | --- | --- | --- |
| **1: Separate requirements and a common proposal entry** | Requirements, permission, plans and sources have distinct views; template proposals drive real execution; changes preserve each object's meaning. | Completed, accepted and merged. | Two fixed local profiles, finite operations, the existing console and event store. |
| **2: Real data and model proposals** | The user selects real data; a model proposes an action; ADOS executes and independently verifies it; actual results return to the model and become a reviewable deliverable. | Approved from the current merged baseline; DeepSeek is the first provider. | One CSV linear-calibration task, a provider-neutral interface, controlled API calls and the existing CLI. |
| **3: Integrate an existing harness** | An existing host uses the same delivery and permission semantics while retaining its own loop and work state. | Select a host with a demonstrated need and inspectable integration points after the first two phases provide execution evidence. | One concrete host and its necessary adapter. |

Adaptive assistance and experience adoption develop through use: identify a problem, verify the improvement, then adopt reusable parts as shared rules or capabilities.

## 3. Current code responsibilities

Paths below are relative to `prototype/ados-local/`.

| Module | Current responsibility | Connection to the next implementation |
| --- | --- | --- |
| [`src/compiler/validator.ts`](../prototype/ados-local/src/compiler/validator.ts) and compiler helpers | Validate source text, selections and digests. Parts of the flow depend on the earlier benchmark's `case_id`, `CaseExpectation` and sensitive-output rules. | Reuse independent source-validation helpers and add limited preparation for the real-data task. |
| [`src/authority/governance.ts`](../prototype/ados-local/src/authority/governance.ts) | Parse `governance-action/v0.1`; check subject, delegation, exact scope, expiry, quota, control and UNKNOWN. | Retain the business admission core; model and CSV details belong to its callers. |
| [`src/governance/v2-types.ts`](../prototype/ados-local/src/governance/v2-types.ts), [`v2-wire.ts`](../prototype/ados-local/src/governance/v2-wire.ts), [`v2-reducer.ts`](../prototype/ados-local/src/governance/v2-reducer.ts), [`v2-coverage.ts`](../prototype/ados-local/src/governance/v2-coverage.ts) | Independent requirements, plans, proposals/sources, control decisions and artifact coverage. | Introduce an explicit version for new semantics; interpret old records according to their original version. |
| [`src/governance/storage-types.ts`](../prototype/ados-local/src/governance/storage-types.ts), [`storage-reducer.ts`](../prototype/ados-local/src/governance/storage-reducer.ts) and [`version-dispatcher.ts`](../prototype/ados-local/src/governance/version-dispatcher.ts) | v1 records, shared effect structures and version dispatch. | Reuse common logic and recognize each supported version explicitly. |
| [`src/storage/event-store.ts`](../prototype/ados-local/src/storage/event-store.ts) | SQLite transactions, quota reservation, deduplication, leases/fencing, events, projections and readback. | Keep model calls and business effects in the same task ledger. |
| [`src/coordinator/governance.ts`](../prototype/ados-local/src/coordinator/governance.ts) | Task creation, proposal admission, final dispatch checks, process observation, cancellation, recovery and candidate assembly. | Add the limited model loop and real-data profile; the same coordinator owns the lifecycle. |
| [`src/profiles/governance-operations-v2.ts`](../prototype/ados-local/src/profiles/governance-operations-v2.ts) and [`src/proposals/builtin-v2.ts`](../prototype/ados-local/src/proposals/builtin-v2.ts) | Map fixed profiles to capabilities, requirements, plans and template proposals. | Retain compatible templates; real models supply new proposals with recorded sources. |
| [`src/profiles/governance-profiles.ts`](../prototype/ados-local/src/profiles/governance-profiles.ts), [`governance-worker.ts`](../prototype/ados-local/src/profiles/governance-worker.ts) and [`src/verifiers/governance-profiles.ts`](../prototype/ados-local/src/verifiers/governance-profiles.ts) | Fixed A/B fits, a fixed software repair and independent checks. | Give the new task its own profile, worker and verifier while preserving the old execution modules. |
| [`src/governance/console.ts`](../prototype/ados-local/src/governance/console.ts), [`v2-view.ts`](../prototype/ados-local/src/governance/v2-view.ts) and [`src/evidence/governance-v2-report.ts`](../prototype/ados-local/src/evidence/governance-v2-report.ts) | Local Owner interaction, current state and read-only result pages. | Define stable application actions and views so the CLI and future frontends share task semantics. |
| [`formal/authority/Governance.lean`](../prototype/ados-local/formal/authority/Governance.lean) and parity tests | Prove properties of the formal model and compare finite cases between TypeScript and Lean. | Retain the current checks and cover new runtime behavior with corresponding regressions. |

### 3.1 Record versions

The v1 `RESTRICT` operation narrows scope and changes delivery requirements together. v2 separates permission, requirements and plans, so it uses distinct objects and `governance.v2.*` events. Business actions still use `governance-action/v0.1`.

Version dispatch replays each record using its declared version and rejects unknown versions. Existing delegations retain their original meaning. Architecture v0.3 is a document version maintained separately from these runtime protocols.

### 3.2 Storage and rollback

[`0007_governance_v1.sql`](../prototype/ados-local/migrations/0007_governance_v1.sql) provides events, `state_json`, `effect_json` and leases. v2 reuses those physical tables. `store_kind = governance-v1` and `schema_version = governance-store/v0.1` identify the physical storage format; the record version determines its business semantics.

An older program refuses records with unsupported events. Rollback requires a compatible backup and the original pinned build while retaining the execution facts in the newer event ledger.

### 3.3 Implementation bindings

A task records the identities of its compiled execution modules, Node binary, lockfile, contract and baseline. v2 also binds trusted modules for proposal parsing, coverage, coordination, storage and views. The relevant admission, execution and acceptance paths check these identities again.

After shared modules change, an older task may need its original pinned build to continue. Old events, acceptance records and stored bindings retain their values; new tasks adopt a new implementation binding. Phase 2 uses a separate worktree and runtime directory while preserving the earlier environment.

## 4. Current proposal execution path

```mermaid
flowchart TD
  Intake["Console: requirements, permission, plan"] --> Seed["v0.2 delegation"]
  Seed --> Source["Generate and save a template proposal"]
  Source --> Normalize["Parse source and expand exact action"]
  Normalize --> Admission["Transactional admission"]
  Admission -->|Allowed| Worker["Actual worker and observation"]
  Admission -->|Denied or decision needed| View["Task view"]
  Worker --> Verify["Independent checks and coverage"]
  Verify --> Candidate["Current candidate and Owner acceptance"]
  Verify -->|Missing or unknown| View
```

The proposal entry takes a persisted source ID and parses the original payload again. A trusted profile determines the subject, input, method and complete parameters, and the ledger links the source to the admitted effect. A plan is an ordered list of finite operation references. Current sources are `builtin_template` or the test-only `synthetic_test`.

### 4.1 Three implemented scenarios

| User decision | Behavior |
| --- | --- |
| Permit A and B; require A; plan A. | A forms a candidate after execution and verification. B is neither executed nor counted as missing. |
| Require A and B; prohibit new B fits; no valid B result exists. | New B actions are denied, while the B requirement remains visible as missing. |
| Remove the B requirement and prohibit new B fits together. | One decision changes requirements and permission in one transaction; history and obligations for work already in flight are retained. |

The fixed A/B profile shares the entire `measurements.csv`; its parser reads and validates all ten rows. Prohibiting a new B fit constrains the operation. The current profile has no per-group read isolation or per-row input-reuse mechanism.

## 5. Phase 2: real CSV and DeepSeek

The first task is **linear calibration and diagnostics for two-column measurement data**. The user selects a CSV and states the analysis request. The original remains read-only and outputs go into a new managed directory. The first input is the public NIST Norris calibration dataset; the same profile accepts other CSV files within the agreed contract.

The approved deliverable includes:

- Deterministic task preparation, an input snapshot and a reviewable scope.
- Provider-neutral encoding/decoding, with the existing DeepSeek API as the first live adapter.
- Model-use permission, a disclosure allowlist, send records, call limits and control while a call is pending.
- Model proposals through the same business admission path, followed by actual OLS, residuals and plots.
- Independent numerical checks and a second model turn explaining verified results.
- Inspection and acceptance through the existing CLI and read-only result pages.

The execution contract issued to local Codex fixes the CSV format, numerical range, method, artifacts, error tolerances, exact baseline and call limits. Implementation and verification results will appear in the Phase 2 report. They are pending capabilities in the current code.

The model receives approved task context and proposes finite operations. The trusted host owns credentials, request transmission, action expansion and dispatch. Pause, cancellation, stale context and uncertain calls use the same task control state.

One complete DeepSeek path is the current delivery target. A second provider's live verification is deferred; explicit protocol boundaries and offline contract checks maintain the common interface. An analysis may find a poor fit or limitations in applicability. Delivery quality depends on whether the calculations and explanation accurately represent the data.

## 6. Verification and delivery

Phase 1 regressions cover independent requirements and permission, atomic combined changes, plans that grant no authority, source binding, duplicate admission, UNKNOWN recovery, version replay, candidate freshness, old pins and artifact readback. The [Phase 1 contract](contracts/GOVERNED_PROPOSALS_PHASE1.en.md) preserves the full list.

Changes to shared governance code use the existing verification entry in `prototype/ados-local/package.json`:

```bash
npm run verify:governance
```

Results identify the actual commit, environment, commands, exit codes and artifacts. Documentation changes are checked for content, links and scope; runtime results retain their original execution records.

Product delivery includes a readable console or result page, actual outputs and missing-item explanations, and acceptance bound to the current candidate. Automated scenarios identify their test control channel; actual Owner experience is recorded separately.

Phase 2 has an agreed implementation scope. A conflict requiring changes to frozen protocols, old task pins, physical database structure, dependencies or the identity boundary needs a concrete explanation and alternatives before the scope changes.

## 7. Documentation responsibilities

| Document | Maintained content |
| --- | --- |
| README | Product introduction, entry points and maturity. |
| Architecture | Responsibilities, common objects and collaboration. |
| This plan | Implementation sequence and code map. |
| Execution contract for each phase | The baseline, inputs, permission and acceptance conditions adopted for that implementation. |
| Implementation report for each phase | Actual changes, verification, evidence and Owner acceptance. |
| Historical architecture and frozen protocols | The original meaning of the corresponding version. |

Current guides evolve with delivery. Historical reports and bindings for tasks already run retain their original identities.
