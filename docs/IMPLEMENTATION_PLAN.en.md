# ADOS implementation plan and code map

[中文](IMPLEMENTATION_PLAN.md) · [Architecture](ARCHITECTURE.en.md) · [Status](STATUS.md) · [Phase 1 contract](contracts/GOVERNED_PROPOSALS_PHASE1.en.md)

**Updated 8 December 2026.** Phase 2 is implemented and was merged into `main` through [PR #6](https://github.com/ian-721/ados/pull/6), at merge baseline `eabc24ee71a889b0d86187cf83dfc439ca737f95`. The [Phase 2 implementation report](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md) records real CSV work, the DeepSeek loop, and verification after the fixes. Actual Owner experience and result acceptance remain pending. Phase 1 remains accepted and merged. Phase 3 design and local implementation/offline verification were authorized on 8 December; runtime implementation has not started.

This page describes the implementation sequence and code responsibilities. [Architecture v0.3](ARCHITECTURE.en.md) describes the complete system design; [Governed Proposals v0.2](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md) describes the retained template interface. The [Phase 2 contract](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md) and implementation report record v0.3's requirements and actual results respectively. The original planning review used `8da284ab9a4f3a47035b669a2059e8defc222b6b`; its v0.1 architecture and implementation records remain in their original documents.

## 1. What Phase 1 delivered

A task now expresses capabilities, plans, permission and delivery requirements separately. For example, permission may cover A and B while the user requires only A and the plan executes only A. A can form a candidate once it is complete and verified. If the user still requires A and B but prohibits new B fits, B remains a missing deliverable.

Built-in templates drive real workers through the common proposal entry. A proposal's source is saved, parsed again at admission, then passed through the existing authority, quota, execution and verification path. This entry provides the foundation for model proposals while keeping the template source visible.

The same console supports creation, approval, change previews, pause, continuation, result inspection and acceptance. The [implementation report](../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md) records Phase 1 verification, repairs and the actual Owner experience.

## 2. Delivery sequence

| Phase | Observable result | Status and dependencies | Implementation scope |
| --- | --- | --- | --- |
| **1: Separate requirements and a common proposal entry** | Requirements, permission, plans and sources have distinct views; template proposals drive real execution; changes preserve each object's meaning. | Completed, accepted and merged. | Two fixed local profiles, finite operations, the existing console and event store. |
| **2: Real data and model proposals** | The user selects real data; a model proposes an action; ADOS executes and independently verifies it; actual results return to the model and become a reviewable deliverable. | Implemented and merged through PR #6; original DeepSeek live evidence and fixes are recorded. Owner experience and result acceptance remain pending. | One CSV linear-calibration task, a provider-neutral interface, controlled API calls and the existing CLI. |
| **3: Integrate an existing harness** | Native Codex retains its loop, proposes and completes the existing finite CSV operation through ADOS, then reads the verified result. | Design authorized on 2026-12-08; local implementation is approved and pending. | Propose a temporary loopback Streamable HTTP MCP endpoint inside the Owner CLI, using stateless MCP and the same coordinator and ledger. |

Adaptive assistance and experience adoption develop through use: identify a problem, verify the improvement, then adopt reusable parts as shared rules or capabilities.

## 3. Current code responsibilities

Paths below are relative to `prototype/ados-local/`.

| Module | Current responsibility | Connection to the next implementation |
| --- | --- | --- |
| [`src/compiler/validator.ts`](../prototype/ados-local/src/compiler/validator.ts) and compiler helpers | Validate source text, selections and digests. Parts of the flow depend on the earlier benchmark's `case_id`, `CaseExpectation` and sensitive-output rules. | Retain these validation assets; finite CSV tasks use the dedicated preparation entry below. |
| [`src/compiler/calibration-task.ts`](../prototype/ados-local/src/compiler/calibration-task.ts) | Prepare v3 calibration delegations, input snapshots, exact capabilities, model policy and implementation bindings. | Reuse input and capability preparation; external harness delegations need distinct source and delivery semantics. |
| [`src/application/governed-task.ts`](../prototype/ados-local/src/application/governed-task.ts), [`owner-context.ts`](../prototype/ados-local/src/application/owner-context.ts) and [`model-configuration.ts`](../prototype/ados-local/src/application/model-configuration.ts) | Provide a process-local task entry, read-only queries, Owner decisions bound to the current card, and model configuration. | Extend the same application entry with finite external proposals and result reads; retain Owner controls in the trusted host. |
| [`src/cognition/provider.ts`](../prototype/ados-local/src/cognition/provider.ts), [`transport.ts`](../prototype/ados-local/src/cognition/transport.ts), [`context.ts`](../prototype/ados-local/src/cognition/context.ts), [`turn-wire.ts`](../prototype/ados-local/src/cognition/turn-wire.ts) and [`providers/deepseek.ts`](../prototype/ados-local/src/cognition/providers/deepseek.ts) | Common model interface, bounded disclosure, two-turn protocol, actual sends and response evidence. | Preserve the v3 model loop; native Codex manages its own model loop in the proposed integration. |
| [`src/authority/governance.ts`](../prototype/ados-local/src/authority/governance.ts) | Parse `governance-action/v0.1`; check subject, delegation, exact scope, expiry, quota, control and UNKNOWN. | Retain the business admission core; model and CSV details belong to its callers. |
| [`src/governance/v2-types.ts`](../prototype/ados-local/src/governance/v2-types.ts), [`v2-wire.ts`](../prototype/ados-local/src/governance/v2-wire.ts), [`v2-reducer.ts`](../prototype/ados-local/src/governance/v2-reducer.ts), [`v2-coverage.ts`](../prototype/ados-local/src/governance/v2-coverage.ts) | Independent requirements, plans, proposals/sources, control decisions and artifact coverage. | Introduce an explicit version for new semantics; interpret old records according to their original version. |
| [`src/governance/v3-types.ts`](../prototype/ados-local/src/governance/v3-types.ts), [`v3-wire.ts`](../prototype/ados-local/src/governance/v3-wire.ts), [`v3-reducer.ts`](../prototype/ados-local/src/governance/v3-reducer.ts) and [`v3-coverage.ts`](../prototype/ados-local/src/governance/v3-coverage.ts) | Model policy, call facts, actual response provenance, and calibration candidates requiring a second explanation turn. | Preserve v3 semantics; design an explicit new version for external tool sources and result receipts. |
| [`src/governance/storage-types.ts`](../prototype/ados-local/src/governance/storage-types.ts), [`storage-reducer.ts`](../prototype/ados-local/src/governance/storage-reducer.ts) and [`version-dispatcher.ts`](../prototype/ados-local/src/governance/version-dispatcher.ts) | v1 records, shared effect structures and version dispatch. | Reuse common logic and recognize each supported version explicitly. |
| [`src/storage/event-store.ts`](../prototype/ados-local/src/storage/event-store.ts) | SQLite transactions, quota reservation, deduplication, leases/fencing, v1/v2/v3 events, model calls, projections and readback. | Keep external sources and business effects in the same task ledger. |
| [`src/coordinator/governance.ts`](../prototype/ados-local/src/coordinator/governance.ts) | Template and v3 model loops, task creation, proposal admission, final dispatch checks, process observation, cancellation, recovery and candidate assembly. | Reuse dispatch, verification and controls; leave the external harness loop in its original host. |
| [`src/profiles/governance-operations-v2.ts`](../prototype/ados-local/src/profiles/governance-operations-v2.ts) and [`src/proposals/builtin-v2.ts`](../prototype/ados-local/src/proposals/builtin-v2.ts) | Map fixed profiles to capabilities, requirements, plans and template proposals. | Retain the v2 template entry and its original meaning. |
| [`src/profiles/governance-profiles.ts`](../prototype/ados-local/src/profiles/governance-profiles.ts), [`governance-worker.ts`](../prototype/ados-local/src/profiles/governance-worker.ts) and [`src/verifiers/governance-profiles.ts`](../prototype/ados-local/src/verifiers/governance-profiles.ts) | Fixed A/B fits, a fixed software repair and independent checks. | Retain the old execution modules and task evidence. |
| [`src/profiles/calibration/index.ts`](../prototype/ados-local/src/profiles/calibration/index.ts), [`input.ts`](../prototype/ados-local/src/profiles/calibration/input.ts), [`worker.ts`](../prototype/ados-local/src/profiles/calibration/worker.ts) and [`src/verifiers/calibration.ts`](../prototype/ados-local/src/verifiers/calibration.ts) | Bounded CSV snapshots, a fixed OLS worker, five scientific artifact kinds and independent QR verification. | Reuse the same profile, worker and verifier for the first external integration. |
| [`src/governance/console.ts`](../prototype/ados-local/src/governance/console.ts), [`console-v3.ts`](../prototype/ados-local/src/governance/console-v3.ts), [`v3-view.ts`](../prototype/ados-local/src/governance/v3-view.ts) and [`src/evidence/governance-v3-report.ts`](../prototype/ados-local/src/evidence/governance-v3-report.ts) | Local Owner interaction, menu 6 calibration, model evidence and read-only result pages; v1/v2 views are retained. | Start temporary MCP access from the existing Owner entry and show external sources and result receipts. |
| [`formal/authority/Governance.lean`](../prototype/ados-local/formal/authority/Governance.lean) and parity tests | Prove properties of the formal model and compare finite cases between TypeScript and Lean. | Retain the current checks and cover new runtime behavior with corresponding regressions. |

### 3.1 Record versions

The v1 `RESTRICT` operation narrows scope and changes delivery requirements together. v2 separates permission, requirements and plans, so it uses distinct objects and `governance.v2.*` events. v3 uses `governance.v3.*` events for model sends, response provenance and calibration candidates; normal completion requires verified scientific artifacts and a second explanation turn. Business actions still use `governance-action/v0.1`.

Version dispatch replays each record using its declared version and rejects unknown versions. Existing delegations retain their original meaning. Architecture v0.3 is a document version maintained separately from these runtime protocols.

### 3.2 Storage and rollback

[`0007_governance_v1.sql`](../prototype/ados-local/migrations/0007_governance_v1.sql) provides events, `state_json`, `effect_json` and leases. v2 and v3 reuse those physical tables. `store_kind = governance-v1` and `schema_version = governance-store/v0.1` identify the physical storage format; the record version determines its business semantics.

An older program refuses records with unsupported events. Rollback requires a compatible backup and the original pinned build while retaining the execution facts in the newer event ledger.

### 3.3 Implementation bindings

A task records the identities of its compiled execution modules, Node binary, lockfile, contract and baseline. v2 also binds trusted modules for proposal parsing, coverage, coordination, storage and views; v3's `phase2Binding()` includes the entire compiled `src` JavaScript tree. The relevant admission, execution and acceptance paths check these identities again.

After shared modules change or compiled files are added, an older task may need its original pinned build to continue. Old events, acceptance records and stored bindings retain their values; new tasks adopt a new implementation binding. Phase 2 used a separate worktree and runtime directory, preserving the original live build and earlier environment.

## 4. Retained v0.2 template proposal path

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

The proposal entry takes a persisted source ID and parses the original payload again. A trusted profile determines the subject, input, method and complete parameters, and the ledger links the source to the admitted effect. A plan is an ordered list of finite operation references. v0.2 sources are `builtin_template` or the test-only `synthetic_test`. The next section describes the v0.3 real-model path.

### 4.1 Three implemented scenarios

| User decision | Behavior |
| --- | --- |
| Permit A and B; require A; plan A. | A forms a candidate after execution and verification. B is neither executed nor counted as missing. |
| Require A and B; prohibit new B fits; no valid B result exists. | New B actions are denied, while the B requirement remains visible as missing. |
| Remove the B requirement and prohibit new B fits together. | One decision changes requirements and permission in one transaction; history and obligations for work already in flight are retained. |

The fixed A/B profile shares the entire `measurements.csv`; its parser reads and validates all ten rows. Prohibiting a new B fit constrains the operation. The current profile has no per-group read isolation or per-row input-reuse mechanism.

## 5. Phase 2: real CSV and DeepSeek

The first task is **linear calibration and diagnostics for two-column measurement data**. The user selects a CSV and states the analysis request. The original remains read-only and outputs go into a new managed directory. The first input is the public NIST Norris calibration dataset; the same profile accepts other CSV files within the agreed contract.

The implemented deliverable includes:

- Deterministic task preparation, an input snapshot and a reviewable scope.
- Provider-neutral encoding/decoding, with the existing DeepSeek API as the first live adapter.
- Model-use permission, a disclosure allowlist, send records, call limits and control while a call is pending.
- Model proposals through the same business admission path, followed by actual OLS, residuals and plots.
- Independent numerical checks and a second model turn explaining verified results.
- Inspection and acceptance through the existing CLI and read-only result pages.

The [Phase 2 execution contract](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md) fixes the CSV format, numerical range, method, artifacts, error tolerances, exact baseline and call limits. The [implementation report](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md) records the original live run's two actual DeepSeek requests and one worker, followed by fixes for statistics, source recovery and large-offset inputs. The live run used `SYNTHETIC_CONTROL`; real model evidence and automated test control are recorded separately. No result was accepted on the Owner's behalf.

The model receives approved task context and proposes finite operations. The trusted host owns credentials, request transmission, action expansion and dispatch. Pause, cancellation, stale context and uncertain calls use the same task control state.

The Owner can use menu 6 in `npm run governance` for a formal task. Inspecting existing results makes no model call; a new task sends requests only after approval. Owner experience and result acceptance remain pending. A second provider's live verification is deferred; explicit protocol boundaries and offline contract checks maintain the common interface. An analysis may find a poor fit or limitations in applicability. Delivery quality depends on whether the calculations and explanation accurately represent the data.

## 6. Phase 3 design: native Codex integration

Design and local implementation/offline verification are authorized; the Owner will start the real Codex experience. The first proposal lets native Codex use the existing CSV calibration capability through finite tools: read the task and capability, propose a fixed operation reference, and receive an independently verified result. Codex retains its model loop, context and session. ADOS maintains the delegation, admission, effects, verification and Owner decisions.

The proposed temporary loopback Streamable HTTP MCP endpoint runs inside the existing Owner CLI process and uses stateless MCP. The listener closes with the CLI; the finite request interface uses task-scoped authentication and input limits. Owner approval, pause, cancellation and acceptance stay in that control host, with the coordinator as the sole writer.

External tool sources and result receipts need distinct version semantics. Phase 2's model-call records and second explanation turn remain part of v3. The first external proposal reuses the five existing scientific artifact kinds and verifier, linking the result to the actual external proposal and effect. Transport retries recognize that original effect and preserve one execution.

## 7. Verification and delivery

Phase 1 regressions cover independent requirements and permission, atomic combined changes, plans that grant no authority, source binding, duplicate admission, UNKNOWN recovery, version replay, candidate freshness, old pins and artifact readback. The [Phase 1 contract](contracts/GOVERNED_PROPOSALS_PHASE1.en.md) preserves the full list.

Changes to shared governance code use the existing verification entry in `prototype/ados-local/package.json`:

```bash
npm run verify:governance
```

Results identify the actual commit, environment, commands, exit codes and artifacts. Documentation changes are checked for content, links and scope; runtime results retain their original execution records.

Product delivery includes a readable console or result page, actual outputs and missing-item explanations, and acceptance bound to the current candidate. Automated scenarios identify their test control channel; actual Owner experience is recorded separately.

The Phase 2 implementation report records its runtime results. The [Phase 3 contract](../prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.en.md) fixes integration, authentication, source, receipt, recovery and experience acceptance requirements. Local implementation is approved; old task pins and historical semantics are retained.

## 8. Documentation responsibilities

| Document | Maintained content |
| --- | --- |
| README | Product introduction, entry points and maturity. |
| Architecture | Responsibilities, common objects and collaboration. |
| This plan | Implementation sequence and code map. |
| Execution contract for each phase | The baseline, inputs, permission and acceptance conditions adopted for that implementation. |
| Implementation report for each phase | Actual changes, verification, evidence and Owner acceptance. |
| Historical architecture and frozen protocols | The original meaning of the corresponding version. |

Current guides evolve with delivery. Historical reports and bindings for tasks already run retain their original identities.
