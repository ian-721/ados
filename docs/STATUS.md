# Implementation status

[Home](../README.md) · [Architecture](ARCHITECTURE.en.md) · [Implementation plan](IMPLEMENTATION_PLAN.en.md) · [Reference kit](CONTRACT_KIT.md)

**13 December 2026 (Asia/Shanghai).** Governed Harness v0.4 connects native Codex to the existing governance runtime. The Owner completed a real Codex conversation, inspected the scientific artifacts and accepted the candidate on this date; the integration was merged in [PR #7](https://github.com/ian-721/ados/pull/7). The [Phase 3 implementation report](../prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md) records the implementation, call-identity repair, verification and actual acceptance.

The Phase 2 CSV/DeepSeek path remains available. Its separate original candidate and pending Owner acceptance are recorded in the [Phase 2 report](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md).

Phase 1 was accepted by the Owner and merged through [PR #4](https://github.com/ian-721/ados/pull/4) on 4 December. Its merge commit is [`c5078830ec0cca1b22b3b84da04ba4a25f487059`](https://github.com/ian-721/ados/commit/c5078830ec0cca1b22b3b84da04ba4a25f487059).

| Component | Status |
| --- | --- |
| Governed Proposals v0.2 | Implemented, reviewed, accepted and merged. |
| Governed Local Work v0.1 | Retained runtime and history for earlier tasks. |
| Architecture v0.4 | Approved design, available in [English](ARCHITECTURE.en.md) and [Chinese](ARCHITECTURE.md). |
| Governed Real Work v0.3: CSV and model proposals | Implemented with DeepSeek; real-run evidence and review fixes recorded; Owner experience pending. |
| Governed Harness v0.4: native Codex | Implemented, independently reviewed and Owner-accepted on 13 December; merged in PR #7. |
| Objective & Evidence Kit | Published offline Python record validator. |

## Governed Proposals v0.2

Phase 1 separates capabilities, plans, permission and delivery requirements. A persisted `builtin_template` proposal enters the deterministic authority, SQLite event store, worker and independent verifier. Explicit v0.2 objects and `governance.v2.*` events coexist with v1 replay and its original `RESTRICT` semantics, using the existing physical storage tables.

The implemented behaviors include:

- **Independent requirements and permission.** A task may permit A and B while requiring and planning only A. Restricting future B fits leaves an outstanding B requirement intact. A single explicit decision can change both requirements and permission atomically.
- **Proposal-to-effect binding.** A saved source is parsed again before admission and linked to the resulting logical effect. Repeated submission recognizes that association.
- **Explicit recovery.** A known `INTENT_RECORDED` effect that never reached dispatch can be continued after its current guards are checked. It retains one effect identity, one quota reservation and one worker execution. Opening or replaying a task remains observational.
- **Owner workflow.** The terminal offers delivery-first creation, advanced configuration, approval, guided changes, result inspection and task navigation. Static result pages show artifacts, coverage and acceptance state.
- **Session closure.** EOF and SIGINT close new admission promptly, including while the report opener is waiting. The menu exposes continuation of eligible undispatched intents.

The [runtime interface](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md) describes the implemented records and operations. The [Phase 1 report](../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md) contains the complete sequence of changes, commands and evidence.

### Recorded verification and acceptance

| Check | Build and result |
| --- | --- |
| Windows integrated verification | Code commit `22c6192c8f5169f76f0862b5dc96b6e55701f78d`; **285 main tests**, **0 failures**, **0 skips**, plus the extension, parity, frozen-snapshot and scenario checks recorded in report section 10. |
| Independent Linux review | Candidate `95790e2b185b08e9dfba5ec44b590e3ed44c2d51`; Node 22.23.1/npm 10.9.8; typecheck and build passed; **44 related tests**, **0 failures**, **0 skips**; three targeted counterexample checks passed. |
| Owner experience | The same candidate was used in Windows PowerShell and desktop Chrome on 4 December: task creation, inspection, switching, approval, report opening, acceptance, reopening and orderly exit. |
| Additional coverage | Narrow-screen behavior, physical Windows Ctrl-C and the Linux full gate/Lean parity were not newly tested in that review. |

The Windows suite and independent Linux checks are separate runs. Their full details appear in [report section 11](../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md). These results belong to the listed builds.

Evidence bundles cover [intent recovery](../prototype/ados-local/docs/evidence/governed-proposals-phase1/recovery-fix/manifest.json), [Owner experience changes](../prototype/ados-local/docs/evidence/governed-proposals-phase1/owner-experience/manifest.json) and [console closure/recovery](../prototype/ados-local/docs/evidence/governed-proposals-phase1/console-review/manifest.json). Automated scenarios identify their control channel as `SYNTHETIC_CONTROL`; the actual Owner experience is recorded separately.

## Governed Real Work v0.3: real data and DeepSeek

Phase 2 adds menu **6: real measurement calibration** to `npm run governance`. The user selects a local `x,y` CSV and reviews a task card before permitting model calls and analysis. The bundled first input is public NIST Norris calibration data; the same profile accepts other CSV files within its declared format and numerical range.

The implemented path uses the existing authority, coordinator and EventStore:

- Task preparation creates a content-bound input snapshot. A narrow application port separates user decisions and read-only inspection from execution.
- A provider-neutral model interface supplies a bounded DeepSeek adapter. The approved task permits one scientific effect and at most four model-send attempts; normal completion uses a proposal call and an explanation call.
- A fixed OLS worker preserves all observations. An independent QR verifier checks numerical relationships, residuals, plots and artifact bindings. A complete candidate requires both the verified scientific artifacts and a valid second-turn explanation.
- Exact request/response evidence, model-call states and proposal-to-effect links share the existing task ledger. Explicit recovery reuses committed sources and completed scientific work. Unresolved sends retain their conservative counts and stop the model loop.

The [Phase 2 implementation report](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md) records the original DeepSeek run and the numerical/recovery fixes verified on 7 December. The original live task keeps its stored build and evidence; those fixes were checked with new offline-fixture tasks and real local workers. Existing v1/v2 tasks, acceptance history and bindings are retained. No new SQL migration or dependency upgrade was required.

Use **Node 22.23.1**, **npm 10.9.8** and a locally configured `DEEPSEEK_API_KEY` to execute menu 6. Task preparation, existing-result inspection and the offline template tasks do not call the model. See the [CSV setup](../prototype/ados-local/README.md#new-v03-real-csv-calibration-with-deepseek) and [execution contract](../prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md). The common interface has offline coverage; another provider has not been verified live. The separate Phase 2 candidate still awaits Owner experience and acceptance.

## Governed Harness v0.4: native Codex

Menu **7** connects an installed Codex CLI to a public Norris calibration task through `ados_get_task`, `ados_submit_proposal` and `ados_read_result`. Approval opens temporary loopback MCP inside the Owner CLI; Codex then proposes the registered operation. The existing coordinator admits it, observes one worker, verifies the five scientific artifacts and returns a deterministic result receipt. The Owner inspects and accepts the current candidate in ADOS.

Codex keeps its model loop, session, project trust and tool approvals. V0.4 stores the original tool arguments and received metadata in the existing event store. A missing native call ID remains null; operation-level deduplication still constrains the scientific effect. Reopening observes history, and recovery of a saved source or undispatched intent requires explicit continuation.

| Check | Recorded result |
| --- | --- |
| Reviewed candidate | `cd4b9cb894d10d18ee716ed57cab72166f2205cd`; runtime tested at `2b85b63d41d0de703e80f178e2e01847c8e05bf5`, followed only by documentation. |
| Windows integrated verification | **384/384 main tests**, both Lean parity suites, **20/20 extension tests**, nine frozen snapshots and ten bounded scenarios passed. |
| Linux ext4 implementation verification | **24/24** affected MCP, runtime, recovery and console tests passed. |
| Independent review | Typecheck, build and a separate **24/24** run of those affected suites passed on Linux with Node 22.23.1. |
| Actual Owner experience | Native Codex read the task, corrected a rejected operation reference and read the verified result. One scientific effect passed independent numerical checks; the Owner inspected the artifacts and recorded `ACCEPTED` on 13 December 2026. |

The original offline SDK scenarios retain their `SYNTHETIC_CONTROL` identity. Actual native-tool and Owner evidence is recorded separately in [report section 9](../prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md). This delivery uses the existing CLI; connection setup and native tool confirmations remain visible parts of the workflow. V0.4 identifies the runtime protocol; the architecture remains v0.3.

## Retained Governed Local Work v0.1

The v1 route established the local execution foundation: a trusted Owner terminal approves a task, deterministic admission reserves its quota and records an effect intent, a fixed worker executes it, and the coordinator observes and verifies its output. Pause, restriction, cancellation, recovery and acceptance share the durable task record.

| Part | Implemented behavior | Operating scope |
| --- | --- | --- |
| Authority | Exact actor, delegation, operation, resource, input, method and parameter bindings; expiry, quota and control checks. | Fixed local profiles. |
| Execution | Transactional admission, deduplication, leases, fencing, controlled dispatch and reconciliation. | Uncertain effects block new work; process creation remains outside the SQLite transaction. |
| Owner controls | Approval, pause, resume, restriction, cancellation, acceptance and rejection. | Local interactive terminal; automated test controls carry a separate identity. |
| Signal profile | OLS on synthetic A/B data, JSON/SVG/HTML output and independent parameter/residual checks. | The fixed input and method. |
| Software profile | A fixed subtraction-to-addition repair, independent tests and a real diff. | A disposable Git fixture without a remote. |
| Results | Shared console and read-only HTML projections; acceptance bound to a candidate. | Timestamped views of recorded observations. |
| Formal checks | Mail authority and sequential governance Lean models, proofs and TypeScript/Lean comparisons. | The specified models and finite comparison cases. |

The [v1 architecture](../prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md) documents the state transitions and trust assumptions. Its [implementation report](../prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md) preserves the original Windows and independent Linux results.

## Run the verification

Use the [prototype setup](../prototype/ados-local/README.md): Node **22.23.1**, npm **10.9.8**, Git and the matching official `better-sqlite3` prebuilt binary. The integrated verification command also requires **Lean 4.36.0**.

From `prototype/ados-local/`:

```bash
npm run verify:governance
```

It typechecks and builds TypeScript, runs the offline Node tests, performs both Lean parity checks, runs the extension tests, checks nine frozen protocol snapshots and exercises the governance scenarios. Process tests use real workers and SQLite contention; injected checkpoints make interruption cases reproducible.

For the product workflow, run `npm run governance` in a local interactive terminal and create a task. Synthetic test records remain available as evidence rather than as tasks approved by the real Owner.

## Earlier source and publication history

The local directory retains the earlier compiler, coordinator, browser extension, Windows Native Host, execution/Forge adapters and tests. Migrations 0001–0006 and nine vendored protocol snapshots precede the separate governance store introduced by migration 0007. Browser, Native Host, Codex and Forge live integration have their own verification requirements.

The earlier public source candidate, `75f5c44a5aa2cd894bd6c62c2efab547255f136d`, was approved on **25 October 2026**. Its [publication review](../prototype/ados-local/review/OWNER_REVIEW.md) records a Linux clean build, **86 main tests passed**, **8 Windows-only skips**, **20 extension tests passed**, safety-negative cases and a dependency audit with zero known vulnerabilities at that time. Those records describe that build.

The Formal Authority Core was recovered from its 13-file source package. The earlier Owner-first Delegation Experience supplied a saved HTML presentation reference; its complete UI commit and browser integration were unavailable in that recovery.

## Objective & Evidence Kit

The root Python kit provides two JSON schemas, record validators, a CLI and fictional example records. It checks declarations and lifecycle relationships. The local runtime separately controls workers and acquires execution evidence.

From the repository root:

```bash
python tools/ados.py demo
python -m unittest discover -s tests -v
```

The published demonstration has **14 expected outcomes** and was run on Linux with Python **3.13.5**. Python 3.10 is the intended minimum; a complete Python-version and Windows matrix has not been run. See the [captured output](DEMO.md), [commands](CONTRACT_KIT.md) and [security assumptions](../SECURITY.md).

## Current operating limits

The runtime trusts the local OS user and host. Worker requests are restricted, but same-user malicious code is outside the isolation boundary. A verified receipt can recover a logical result; an old external process still needs an observation of its state.

A fresh store interrupted between an earlier migration and its kind-marker commit reopens with `STORE_KIND_MISMATCH`. The last committed clock floor survives a restart; an uncommitted in-process observation does not.

Cross-host continuity, multi-user authorization, distributed scheduling, general adapter composition, Slurm/instrument control and automatic cross-project experience transfer remain future work. Total human effort has not yet been measured against a comparable workflow. That evaluation will need real outcomes, control failures, resource use, review time and rework.

## Version identities

| Identity | Meaning |
| --- | --- |
| `VERSION` | The public reference-kit package version. |
| `objective-record/v0.2`, `evidence-manifest/v0.1` | Python kit record schemas. |
| `governance-delegation/v0.1` through `governance-delegation/v0.4` | Runtime record semantics. |
| Architecture v0.4 | The system design revision. |
| Lean 4.36.0 | The formal toolchain version. |
| A task's contract, profile and implementation pins | The exact rules and code adopted for that task. |

Existing tasks retain their recorded identities when source code changes. Use the exact commit and toolchain from the relevant report when reproducing a result.
