# Engineering contract: independent delivery requirements and governed proposals

[中文原文](GOVERNED_PROPOSALS_PHASE1.md) · [Implementation plan](../IMPLEMENTATION_PLAN.en.md) · [Architecture](../ARCHITECTURE.en.md) · [v0.1 runtime](../../prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md)

**Contract:** `ADOS-GOVERNED-PROPOSALS-PHASE1` · **Version:** `1.0`.

This is the English reference edition of the original Phase 1 contract. The Chinese source remains the execution reference: commit `efb3522dc64942388e84980bfa95344aaafcb532`, SHA-256 `f6ecb7aae1cce00424bb0adc464055882afa444b4370e629014e97d8f4114725`. Its status when written was PLAN, pending IMPLEMENT authorization. The later authorization, implementation and acceptance are recorded in the [implementation report](../../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md). This edition preserves the original requirements and sequence.

## 1. Project, baseline and entry point

| Item | Required value |
| --- | --- |
| Repository | `https://github.com/ian-721/ados` |
| Code reviewed during planning | `8da284ab9a4f3a47035b669a2059e8defc222b6b` |
| Execution base and HEAD before the first code change | `aabd4953cf899ee64ed853053e101f3460fa3a90`. This includes the adopted architecture and implementation plan; its runtime matches the reviewed code. |
| Implementation branch | Create `codex/governed-proposals-phase1` from the exact base. Inspect and preserve any existing work on a branch of that name. |
| Contract input | This file is supplied separately from the execution base. Record the source contract's full commit SHA and content digest in the implementation report. |
| Working directory | `prototype/ados-local/` within the checkout. Record the actual local path. |
| User entry point | `npm run governance`; use its existing `status` command for read-only state. |
| Inputs | The existing fixed signal data/profile and software repair profile. No external dataset, model account or API key is required. |
| Deliverables | Implementation changes, relevant tests, actual artifacts and result pages, usage instructions, one implementation report and a pull request for review. |

Before editing, read the contract, architecture, implementation plan, root `CONTRIBUTING.md`, prototype README and v0.1 runtime architecture. Check the worktree, branch, HEAD and toolchain. Use the fixed base throughout. If newer repository changes affect the same execution path, compare them before proceeding; preserve existing tasks and record any unresolved conflict. Documentation changes alone do not invalidate unchanged runtime evidence.

### Environment

Use Node **`v22.23.1`**, npm **`10.9.x`**, the existing `package-lock.json` and the pinned Lean toolchain. Install and build as described in the prototype README. Keep dependency and compiler versions fixed.

Run the full required validation on at least one supported platform. Report Windows and Linux coverage separately. Missing tools are an environment blocker; historical test results remain historical results.

## 2. Delivery goal

Create a delegation through the existing governance console with separate **capabilities, plan, permission and required deliverables**. A built-in template records action proposals. The shared proposal path parses them, invokes deterministic admission, runs a real worker and an independent verifier, then assembles a candidate against the delivery requirements. The Owner decides whether to accept that candidate.

Phase 1 uses `builtin_template` and test-only `synthetic_test` sources. Real model integration is outside this contract.

### Required user scenarios

| Scenario | Action and observable result |
| --- | --- |
| **S1: permission exceeds requirements** | Permit fits for A and B; require A; plan A. Run A once and verify its artifacts. A complete candidate is available without running B or treating it as missing. |
| **S2: restrict permission, retain the requirement** | Require A and B. Before a valid B result exists, prohibit new B fits. Keep B's requirement and missing-item status, reject new B proposals, and withhold a complete candidate. |
| **S3: change requirements and permission together** | The Owner removes B from the deliverables and prohibits new B fits in one decision bound to the full change. Apply both changes in one transaction or roll back both. Preserve B's history, consumed allowance and outstanding cancellation obligations. |

Both signal actions read and validate all ten rows of the shared `measurements.csv`. A restriction on new B fits therefore limits computation, not access to B's rows. The input digest covers the complete file; selective reuse after a partial input change is outside this phase.

## 3. Versions and compatibility

### 3.1 Preserve existing semantics

Keep these unchanged:

- The exact nine-field `governance-action/v0.1` wire format, `GovernanceActionScope` and `evaluateAdmission()` semantics.
- The interpretation of `governance-delegation/v0.1`, `governance.v1.*`, v1 receipts and candidates, including the original `RESTRICT` behavior.
- Existing workers, fixed profiles, scientific/software verifiers, conservative quota and unknown-effect handling, and separation of real Owner control from synthetic control.
- Frozen vendor exports, earlier Objective Contract schemas, historical reports, the existing Lean model and the pins of running tasks.

### 3.2 New semantics

Use explicit runtime versions:

| Object | Schema or namespace |
| --- | --- |
| Delegation and seed | `governance-delegation/v0.2` |
| Requirements | `governance-requirements/v0.2` |
| Plan | `governance-plan/v0.2` |
| Proposal and durable source | `governance-proposal/v0.2`, `governance-proposal-source/v0.2` |
| Owner receipt | `governance-receipt/v0.2`, bound to the complete current decision |
| Delivery candidate | `governance-candidate/v0.2` |
| Events | `governance.v2.*`, routed by an explicit dispatcher to the matching reducer |

Validate exact fields, versions, types, lengths and duplicate JSON keys. Internal file organization may change. Keep v1 and v2 interpretation explicit instead of switching semantics through optional v1 fields. The new reader must replay both versions and reject unknown versions during reading, replay and dispatch.

The architecture document's v0.3 label is independent of these runtime schema versions.

### 3.3 Storage and rollback

Reuse the existing EventStore, SQLite file, event chain, JSON projections, transactions and leases. Preserve the physical-format markers in `0007_governance_v1.sql`: `store_kind = governance-v1` and `governance-store/v0.1`. Object and event versions determine business semantics. No SQL migration or historical event rewrite is part of this contract.

Verify that the old program rejects a ledger containing v2 events. Rollback must retain the new ledger and artifacts, using a compatible backup and the original pinned build for old tasks. Restoring an older database does not reverse effects that already occurred.

`#binding()` hashes compiled execution modules, the Node binary, lockfile and fixed contract information. Keep the old pinned source and toolchain unchanged; compare the corresponding JavaScript bytes from baseline and candidate builds. If they differ, first determine whether the change belongs in a new versioned module. Preserve stored bindings. An unavoidable compatibility conflict requires review before expanding the change. The v2 binding must also cover the trusted code that parses sources, checks coverage and interprets candidates and control decisions.

## 4. Data model and interfaces

The following interfaces define the required semantics. Internal names may follow repository conventions. Implement and test the exact wire schema, digest rules and errors in the new versioned modules.

```ts
type OperationRef = string; // A finite operation expanded by the current profile.

interface DeliveryRequirement {
  requirement_id: string;
  operation_ref: OperationRef;
  required_artifact_kinds: readonly string[];
  verifier_ref: string;
}

interface RequirementsV2 {
  schema_version: "governance-requirements/v0.2";
  revision: number;
  items: readonly DeliveryRequirement[];
}

interface PlanV2 {
  schema_version: "governance-plan/v0.2";
  revision: number;
  operation_refs: readonly OperationRef[];
  source_ref: string;
}

interface ProposalPayloadV2 {
  schema_version: "governance-proposal/v0.2";
  operation_ref: OperationRef;
}

interface ProposalSourceV2 {
  schema_version: "governance-proposal-source/v0.2";
  source_record_id: string;
  delegation_id: string;
  authenticated_subject: string;
  source_kind: "builtin_template" | "synthetic_test";
  proposer_ref: string;
  plan_revision: number;
  raw_payload: string;
  raw_payload_digest: string;
  created_at: string;
}

// The sole business-action entry point for new delegations.
submitProposal(sourceRecordId: string): Promise<GovernanceAdmission>;
```

### 4.1 Capabilities, requirements, plan and permission

A trusted profile adapter produces the finite operation catalog. Each `operation_ref` resolves to the full action kind, resource, input, method, actual parameters, defaults, `params_digest` and verifier identity. Bind the reference to the profile version and input digest. A and B are resources defined by the signal profile, not global core enums.

Requirements form a nonempty, duplicate-free finite set. Each item identifies an operation, artifact kinds and verifier. This phase supports exact methods and parameters. Permission continues to use exact action scopes and an allowance; it may cover more operations than the requirements. A requirement that currently lacks permission is a valid blocked state.

The plan is a versioned, ordered list of operation references. It can select a subset of the permitted work. Revising it neither grants authority nor removes a requirement. Unsupported and unauthorized proposals must reach a specific rejection result.

The host determines the delegation, actor, input and parameter digests, and business-effect identity. Within this profile, the same canonical operation in one delegation has a stable identity across source IDs and plan revisions. Changing a source or key cannot bypass an existing `UNKNOWN`; retain the global unknown-effect guard. Repeated scientific trials of the same operation are outside Phase 1.

### 4.2 Source binding and failure

Validate the task, authenticated session subject, source kind and plan revision before saving an immutable source. Limit the raw payload to **16 KiB UTF-8**. Preserve its exact text and hash the original bytes before strict parsing, including duplicate-key detection.

`submitProposal()` reads and reparses the saved source:

1. Check source integrity, task, subject and supported source kind.
2. Look for an existing source-to-effect association. If present, return that effect read-only, without dispatch.
3. For an unaccepted source, check the current plan revision, resolve the trusted operation, build the host's `governance-action/v0.1` and evaluate admission.

This order preserves recognition of past execution after a plan change while rejecting unexecuted proposals from an obsolete plan. The input is a source-record ID, not a free-standing action paired with a claimed source digest. A payload cannot supply Owner identity, a grant, approval, time, or arbitrary shell/path parameters.

Persist the source, action digest and effect association in the same ledger so replay can reconstruct it. A bounded rejection record may be retained. Invalid sources must not create an effect, reserve allowance, dispatch work or change requirements or permission. Repeated submission of an accepted source returns its original effect; replay and recognition do not resend it.

`synthetic_test` is available only through the isolated test host. Production retains the real local TTY Owner channel. Unsupported model sources return an unsupported result.

### 4.3 Owner control and atomic changes

Add three explicit decisions to the current control entry point: `RESTRICT_PERMISSION`, `REVISE_REQUIREMENTS` and `APPLY_CHANGE`. The combined decision contains both the requirement revision and the permission restriction. The displayed change, signed receipt and applied change must use the same canonical content.

Every control requires the trusted Owner channel, `expected_revision` and the complete decision digest:

- `RESTRICT_PERMISSION` narrows scopes or allowance while preserving the requirements revision.
- `REVISE_REQUIREMENTS` changes requirements without changing the grant.
- `APPLY_CHANGE` validates and applies both changes in one governance transaction.

A rejected decision or transaction failure leaves neither half applied. Keep the aggregate `revision` for optimistic concurrency and independent revisions for requirements and plan.

Permission may only narrow within the originally approved limit. A larger method set, different input or greater allowance requires a new delegation under the existing rules. Requirements may add or remove items within fixed capabilities and inputs; that change supplies no execution permission.

Changing requirements alone leaves lawful in-flight work running. To prohibit and dispose of that work, also make the corresponding permission decision. Local control closes admission first; external termination remains separately observed. Preserve effects, consumed allowance and cancellation obligations when requirements are removed. Retain the existing `PAUSE`, `RESUME`, `CANCEL` and terminal-state rules; partial acceptance after cancellation is outside this phase.

### 4.4 Candidates and acceptance

Build coverage against each current requirement. Bind the candidate to the requirements revision, profile, input and implementation identities, covering effects, artifacts and verifier results. Evidence must come from lawful execution, trusted observation and the independent verifier.

Permission restriction affects new actions. It does not by itself invalidate a result already produced lawfully. An existing B result can still cover B when its input, method and requirement match; without that result, B remains missing.

Show all attempts and failures, with the evidence selected for coverage identified separately. Do not automatically run work merely because permission allows it. A complete candidate requires nonempty, fully covered requirements and no active effect, `UNKNOWN` or outstanding cancellation obligation.

Before acceptance, reread artifacts and verify their digests. Bind the receipt to the current candidate and requirements revision. Changed requirements, artifacts or verification basis invalidate an older candidate. Retain the existing terminal and Owner-control rules. Scientific acceptance is limited to the specified numerical and artifact checks.

## 5. Allowed changes and fixed components

Paths below are relative to the prototype.

| Path | Work |
| --- | --- |
| `src/governance/` | Add v2 types, strict parser, reducer, coverage and version dispatcher; adapt console/view by version. The v1 reducer may be reorganized for dispatch while preserving its exact parser and event meaning. |
| `src/storage/event-store.ts` | Add v2 transactions, source/control events, projections, replay, rebuild and read-only checks. Reuse leases, fencing and admission. |
| `src/coordinator/governance.ts` | Add v2 creation and proposal-driven progression through the existing effect dispatch, final checks, observations, recovery, cancellation and acceptance reread. |
| New `src/proposals/` and profile adapter modules | Map fixed operations to capabilities, requirements and plan; save template proposals through the shared entry point. |
| `src/evidence/governance-report.ts` or a new v2 report module | Show requirement coverage, plan, sources, permission and missing items without changing the pinned renderer. |
| `src/compiler/` | Extract or reuse independent source checks only where needed. Existing benchmark-case constraints remain. Structured input is sufficient for this phase. |
| `test/` and required fixtures | Add direct semantics, compatibility, recovery, source and real-worker cases; preserve existing expectations. |
| Prototype README, version documentation and current status | Describe actual usage and results; leave historical reports intact. |

Preserve the execution content of these seven modules: `src/profiles/governance-worker.ts`, `governance-profiles.ts`, `governance-software.ts`, `governance-renderer.ts`, `src/verifiers/governance-profiles.ts`, `src/authority/wire.ts`, `src/canonical/index.ts`. Keep dependencies, lockfile, frozen vendor contracts, SQL migrations and the existing Lean model unchanged. Reuse the wire and admission logic in `src/authority/governance.ts` directly.

Limit shared-code extraction to what this implementation needs. Repository-wide cleanup, a second EventStore, additional control consoles and persistent services are outside the scope.

## 6. Implementation order

1. **Establish the baseline.** Verify HEAD, worktree and Node/npm/Lean; retain baseline pinned-JavaScript hashes and a replayable v1 fixture. Use isolated task storage for development.
2. **Implement v2 semantics.** Add finite operations, coverage, plan, source parsing, Owner decisions and version dispatch. Establish S1/S2 candidate behavior and the atomic S3 change.
3. **Connect the existing ledger and coordinator.** Add versioned events, source associations and transactional controls. Route every effect through the original admission and worker path.
4. **Complete the existing user entry point.** Offer requirements, permission and plan through the console, display changes and missing items, and link actual results to the matching candidate and acceptance action.
5. **Validate.** Run direct regressions and the established full entry point. Inspect actual artifacts, recovery behavior and old pins. Add further checks only for a concrete remaining risk.
6. **Deliver the candidate.** Commit implementation and evidence and open a review PR. Retain `OWNER_ACCEPTANCE_PENDING` until actual Owner review. Merge, release and Phase 2 require their own authorization.

## 7. Required regression coverage

These were requirements for the implementation, not results recorded by the contract.

| ID | Observable behavior |
| --- | --- |
| T01 | S1 permits A/B, requires A and plans A. One A worker produces JSON/SVG/HTML accepted by the original verifier, with complete coverage. |
| T02 | Restricting B leaves B and the requirements revision intact; new B actions are rejected and the missing item remains visible. |
| T03 | The combined change is atomic under fault injection and concurrent revision conflicts; history is retained. |
| T04 | Requirement changes do not expand the grant; plan changes do not alter requirements or permission; unsupported and unauthorized actions are rejected. |
| T05 | Reject wrong task/subject, stale plan, source-digest mismatch, duplicate JSON keys, extra fields and oversized payloads without effect, quota or business-state changes. A rejection audit record is allowed. |
| T06 | Trace source to canonical action, effect, observation, verifier and artifact. A separate payload cannot replace the saved source. |
| T07 | Duplicate source/business admission recognizes the original effect. A key conflict for a different action is rejected. A new source or key does not clear UNKNOWN. |
| T08 | Replay v1 fixtures with the original RESTRICT/candidate rules; replay and rebuild v2 sources, plans, requirements, combined controls and candidates; reject unknown versions. |
| T09 | Retain lawful historical B evidence after permission restriction. Determine coverage against the current requirement and fixed basis, not current scope alone. |
| T10 | Reject stale candidates/receipts and changed artifacts/inputs. An unchanged exact operation within its grant needs no repeated approval. |
| T11 | Retain pause, cancel, in-flight handling, post-crash observation and UNKNOWN guards. Opening a task and replaying sources do not resend work. |
| T12 | Admission uses current transactional state. Quota races, leases/fencing, final dispatch checks and acceptance reread remain effective. |
| T13 | With the same toolchain, old pinned JavaScript and lockfile digests match. Reject forged repinning and bind the new v2 trusted implementation. |
| T14 | The new program consistently replays a disposable mixed v1/v2 database. The baseline program rejects v2 instead of silently ignoring it and writing onward. |
| T15 | Console and reports distinguish permission, plan, requirements, sources, actual artifacts and unresolved state. Production exposes no synthetic approval option; model integration remains out of scope. |

### Validation entry point and evidence

Run in the fixed environment:

```bash
cd prototype/ados-local
npm ci
npm run verify:governance
```

An existing installation made from the same lockfile can be reused. Keep typecheck, build, original tests, authority/governance parity, browser-extension tests, frozen-contract checks and scenarios in `verify:governance`. Integrate the new cases through that entry point or its existing test discovery. The phase does not extend the Lean proof claims.

Use one implementation report for exact commits, environment, commands, passed/failed/not-run checks, compatibility, actual S1–S3 artifacts, known limits and Owner-review status. Synthetic control receipts test behavior; record real Owner acceptance separately.

## 8. Scope and stop conditions

Excluded: real models or external business network calls, arbitrary natural-language tasks or CSVs, new scientific methods, open shell, continuous-parameter DSLs, multiple grants or sub-budgets, general dependency graphs, branch-local UNKNOWN, PARTIAL acceptance after cancellation, physical devices, cross-organization identity, predictive delegation, memory services, cross-project scheduling and new platform infrastructure.

Stop at a reviewable state when:

- IMPLEMENT authorization is missing, or changes affecting the task remain unresolved against the fixed base.
- Delivery requires changes to frozen wire formats, event interpretation, execution modules, SQL structure or dependencies.
- Contract requirements and validation criteria conflict and require an Owner decision.
- A toolchain, permission or fixture needed for validation is unavailable.
- An untrusted proposer has a direct path to a resource that the integration is meant to control; resolve the deployment identity and credential boundary before claiming that resource is governed.

The prototype assumes a trusted host and the local OS user. This phase establishes source, permission, execution and delivery relationships within that entry point. Same-UID isolation and remote authentication remain separate deployment concerns.

**Completion:** implementation and regressions satisfy the contract; S1–S3 have real inspectable artifacts and interfaces; compatibility is documented; the candidate is ready for Owner review. Stop there and handle merge, release and later work under their applicable authorization.
