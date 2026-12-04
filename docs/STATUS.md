# Status and evidence boundaries

## Phase 2 local implementation candidate

The authorized Phase 2 branch adds explicit v0.3 tasks, a provider-neutral model port, a bounded DeepSeek adapter, real CSV calibration and an independent numerical verifier through the original Coordinator/EventStore and governance console. Menu 6 is the product entrance; normal completion requires both the scientific result and a valid second-turn explanation. The [single Phase 2 implementation report](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md) records the exact code, checks, live evidence, local result links and remaining Owner acceptance. This branch does not authorize push, merge or release; another provider's live substitution is unverified.

The Phase 1 facts below remain historical evidence. Its preserved worktree, execution modules, task facts, pins and acceptance are not repinned or replaced by Phase 2.

[Home](../README.md) · [Design](DESIGN.md) · [Reference kit](CONTRACT_KIT.md) · [Phase 1 implementation report](../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md)

Snapshot: **4 December 2026 (Asia/Shanghai)**. This page distinguishes the Owner-accepted Phase 1 implementation, retained v0.1 baseline and earlier public source. It is not a live task ledger. Exact implementation identities, executed commands and platform-specific results belong in the linked reports.

The [overall architecture](ARCHITECTURE.md) targets delegated work across domains. The current executable reference remains limited to the two local profiles described below; broader interfaces and deployment settings are design work.

## Owner-accepted Phase 1: Governed Proposals v0.2

The explicitly authorized `ADOS-GOVERNED-PROPOSALS-PHASE1` implementation separates finite capabilities, ordered plans, permission and delivery requirements. Persisted `builtin_template` proposals enter the existing deterministic authority, SQLite ledger, workers and independent verifiers. New `governance.v2.*` events and explicit v0.2 objects retain v1 replay and its original RESTRICT meaning; no SQL migration, dependency upgrade or frozen execution-module change is included.

S1 executes only required/planned A under A/B permission. S2 keeps missing B after permission restriction. S3 uses a separate task to change both requirements and permission from A/B to A atomically. Explicit continuation can now recover an admitted intent whose first dispatch was blocked or interrupted, retaining its original effect and quota; source resubmission and opening remain read-only recognition. The same console and read-only result pages display these distinctions. [Current synthetic-control and recovery outputs](../prototype/ados-local/docs/evidence/governed-proposals-phase1/recovery-fix/manifest.json), [runtime interfaces](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md) and the [single implementation report](../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md) provide the evidence and limitations.

The latest console repair adds delivery-first creation, independent advanced settings, explicit approval, short feedback, guided changes and another task in the same session. The static page puts actual results first and distinguishes accepted results from historical acceptance whose delivery is now invalid. [Current experience evidence](../prototype/ados-local/docs/evidence/governed-proposals-phase1/owner-experience/manifest.json) uses new tasks and the new trusted-module binding; older records and evidence are retained.

The latest review repair closes admission immediately on EOF/SIGINT even while a report opener waits, and exposes explicit menu recovery for a known never-dispatched intent. The Windows integrated checks passed at code commit `22c6192c8f5169f76f0862b5dc96b6e55701f78d` (285 main tests). [Current review evidence](../prototype/ados-local/docs/evidence/governed-proposals-phase1/console-review/manifest.json) records real stdin EOF, isolated SIGINT handler tests, numbered-menu recovery, artifact bytes and local links. Earlier PTY evidence is retained at its original build.

**On 4 December 2026, the Owner accepted the Phase 1 experience at `95790e2b185b08e9dfba5ec44b590e3ed44c2d51` and authorized [PR #4](https://github.com/ian-721/ados/pull/4) to merge.** Actual Windows terminal use and desktop screenshots establish report opening, review, acceptance and same-session task navigation. Independent Linux typecheck/build, 44 related tests and three targeted counterexample checks also passed with Node 22.23.1. [Implementation report section 11](../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md#11-独立复核真实-owner-体验与合并批准2026-12-04) separates those checks from the Windows full suite. Narrow-screen behavior, physical Windows Ctrl-C and the Linux full gate/Lean parity were not newly tested. The PR and remote main provide the actual merge state and commit identity. No release, real model integration, Phase 2 work or new formal proof is claimed; each new task still requires its own permission and acceptance.

## Design adoption: 3 December 2026

The Owner approved **architecture design v0.3**: continuing delegation across intent, permission, execution, evidence and acceptance, with adaptive collaboration and governed adoption of validated lessons. The [architecture](ARCHITECTURE.md) is the target design; its version is not a runtime or schema release.

| Design responsibility | Current position and planned work |
| --- | --- |
| Capabilities, plans, permission and delivery requirements | Separated in the Owner-accepted Phase 1 v0.2 implementation; retained v1 records keep the earlier coupled semantics. |
| Proposal sources and deterministic admission | Phase 1 persists builtin-template proposals and uses the existing authority/worker chain. Real-model and real-data integration remains a later, separately authorized phase. |
| Integration composition | Minimal loop, existing-harness integration and complete-backend delegation are design options. Actual control may be action-level, job-level or observation-only; no general adapters are claimed. |
| Relevant change, adaptive collaboration and experience | Responsibilities are specified. General dependency-based reuse, prediction and cross-project learning remain unimplemented or unproven. |

The [implementation plan](IMPLEMENTATION_PLAN.md) maps these responsibilities to existing code and staged work; the [Phase 1 engineering contract](contracts/GOVERNED_PROPOSALS_PHASE1.md) defines the first bounded change. These documents do not authorize automatic migration of running tasks or change their pinned rules.

This adoption is a documentation change. **The 30 November execution snapshot and historical reports below are retained; no runtime tests were rerun for this documentation update.** Approval of the architecture does not constitute product acceptance of the existing prototype or proof of the proposed integrations.

## Retained baseline: Governed Local Work v0.1

The [local governance route](../prototype/ados-local/README.md) connects authorization to actual execution. A trusted local Owner terminal approves a fixed task scope; a deterministic core checks each proposed effect; SQLite transactions bind current authority, quota reservation and an immutable effect intent; the Coordinator starts a fixed worker, records observations and independently checks artifacts. Pause, restriction, cancellation, recovery and acceptance use the same durable task state.

This is a local reference implementation with an inspectable candidate. **Product acceptance remains `OWNER_ACCEPTANCE_PENDING` until the Owner reviews the actual experience and result.** Source review, test success and permission to publish source are separate from that acceptance.

| Part | Implemented and inspectable | Evidence boundary |
| --- | --- | --- |
| Task-scope authority | Exact actor/delegation/action/resource/input/method/parameter bindings; expiry; logical-effect quota; current control state. | Finite profile templates on a trusted host. No arbitrary natural-language permission compiler, general IAM or multi-party delegation. |
| Execution control | Transactional admission and deduplication, durable events/projections, leases and fencing, controlled dispatch and bounded reconciliation. | SQLite transactions do not make OS process creation atomic. Uncertain effects block new business; arbitrary orphan-process termination is not guaranteed. |
| Owner controls | `approve`, `pause`, `resume`, `restrict B`, `restrict quota N`, `cancel`, `accept` and `reject`. | Real control requires the local TTY. Automated controls are labelled `SYNTHETIC_CONTROL` and do not represent a person. |
| Signal analysis | Actual OLS on fixed synthetic A/B data, JSON/SVG/HTML and independent parameter/residual checks. | Computation and files are real; the scientific inputs are synthetic. No scientific discovery, external instrument or remote compute integration is claimed. |
| Software repair | One fixed subtraction-to-addition change in a disposable Git repository, independent tests and a real diff. | No remote, arbitrary patch generation, model agent or production repository is involved. |
| Result and acceptance | A shared console/read-only HTML view, current candidate binding and separate Owner acceptance. | A page is a timestamped snapshot; verifier PASS cannot accept work or renew authority. |
| Formal evidence | Original mail authority model, new sequential governance model, Lean proofs and executable TypeScript/Lean comparisons. | Model properties and finite differential agreement do not prove SQLite, OS processes, all TypeScript or the full system correct. |

The [implemented architecture](../prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md) gives the state transitions, transaction boundaries, trust assumptions and test mapping. The [implementation report](../prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md) records the original Windows candidate and the subsequent independent Linux review separately. Historical Windows results are not Linux observations, and Linux skips are not passes.

## Reproduce the bounded checks

Use the pinned setup in the [prototype README](../prototype/ados-local/README.md#run-the-offline-prototype): **Node 22.23.1**, npm **10.9.x**, Git and the matching official `better-sqlite3` prebuilt binary. The integrated verification entry also needs **Lean 4.36.0**; ordinary governance execution does not run Lean.

From `prototype/ados-local/`:

```bash
npm run verify:governance
```

This entry typechecks and builds TypeScript, runs the offline Node tests, executes the old and new Lean parity checks, checks the retained extension tests and nine frozen protocol snapshots, and generates bounded synthetic-control artifacts. Its process tests exercise actual workers, actual SQLite contention and fault injection. Test checkpoints are explicitly injected; they are not measurements of natural computation duration or human attention.

For an Owner experience, run `npm run governance` in an interactive local terminal and create a new task. Test-generated records remain synthetic inspection evidence. They cannot be reopened as a real Owner approval or inherited as acceptance.

Current command outcomes, counts, toolchain provenance, candidate identity and exclusions are recorded in the implementation report rather than duplicated here. The original Windows report and the earlier publication review retain their historical evidence; neither is silently relabelled as a fresh run of the current revision.

## Retained source and its history

The [ADOS Local directory](../prototype/ados-local/README.md) also preserves the earlier coordinator, compiler, browser extension, Windows Native Host, execution/Forge adapters and tests. Historical migrations 0001–0006 and the nine vendored protocol snapshots remain distinct from the new opt-in governance migration 0007 and its fresh store. New terminal-governance tests do not establish live browser, Native Host, Codex or Forge integration.

The Owner approved the earlier public source candidate `75f5c44a5aa2cd894bd6c62c2efab547255f136d` on **25 October 2026**. Its [pre-publication review](../prototype/ados-local/review/OWNER_REVIEW.md), inventories and captured demo output remain historical records, including their earlier `OWNER_REVIEW` wording. That publication changed the entry documentation; the statement does not describe the later governance implementation.

The historical review records a Linux clean build, **86 main tests passed with 8 Windows-only skips**, **20 extension tests passed**, safety negatives and a dependency audit with zero known vulnerabilities at that time. The audit is historical, not a current security certification. Exact Windows restrictions and unverified live integration remain documented in that report.

The earlier **Formal Authority Core** was recovered from its 13-file source package before the governance extension. Its mail model and scenarios are retained; shared strict JSON parsing supports the new route. The **Owner-first Delegation Experience** contributes the saved HTML preview's presentation and visual semantics. The full earlier UI commit and its browser integration were not recovered from that preview.

## Objective & Evidence Kit

The root-level Python kit remains a separate, smaller component. It contains two JSON schemas, validators, a command-line interface, fictional example records and focused regressions. It checks supplied records; it does not authorize or control the new workers.

From the repository root:

```bash
python tools/ados.py demo
python -m unittest discover -s tests -v
```

The published demo has **14 expected outcomes**. Publication verification used **Linux / Python 3.13.5**; the intended language minimum is Python 3.10, without a completed multi-version or Windows matrix. See [the captured demonstration](DEMO.md) and [kit boundaries](CONTRACT_KIT.md).

The validator does not authenticate people, resolve Git pins, execute declared tests, inspect artifacts, discover undeclared changes or observe external effects. A plausible approval string, a non-resolving pin and a declared failed check can still form structurally valid records. These limits apply to the Python record kit; they must not be used to erase the separate runtime controls now implemented in the governance route.

## What is still unproven or absent

General cross-device or cross-host continuity, an open-ended model agent in the new route, multi-user identity and role policies, distributed scheduling, general adapter composition, remote Slurm or instrument control, protected external credentials, arbitrary orphan-process management and automatic cross-project experience transfer are not established capabilities.

The local trust boundary assumes a trusted OS user and host. A fixed worker receives a restricted request and no Owner terminal/database handle, but same-user malicious code is not isolated by an OS sandbox. A complete verified receipt can recover a logical result; it does not establish that an old process on another host has exited.

A fresh governance store interrupted after an earlier migration but before its kind marker is committed fails closed on reopen with `STORE_KIND_MISMATCH`; it does not transparently complete that initialization. The last committed clock floor persists, while an in-process clock observation that was never committed cannot survive a crash. These are explicit limits, not generic crash-recovery guarantees.

**Authorization is now a mechanism in the actual execution chain. A reduction in total human work is still unmeasured.** A bounded run with one approval and subsequent scope-contained steps demonstrates the interaction path, not the product benefit across real work.

The next evidence that would answer the product question is an authorized real workflow with a comparable baseline: can it preserve valid decisions through an interruption or approved change, deliver an inspectable artifact, and reduce coordination and rework without exceeding permission? That calls for outcome, control-failure, resource and human-work measurements. It does not require a universal orchestration platform first.

## Versioning

`VERSION` identifies the public reference-kit package. `objective-record/v0.2` and `evidence-manifest/v0.1` identify its record schemas. `governance-delegation/v0.1` and the related governance versions identify the new runtime records. Lean's `4.36.0` identifies its toolchain, not an ADOS release.

An Objective's `contract_version` identifies the rules bound to that task. A running delegation also binds its profile, input and implementation identities. Later source changes do not silently migrate already approved work. These identities must not be conflated.

Cite the exact public commit used for reproduction. The first public history began with selected files, not an import of the private development history.
