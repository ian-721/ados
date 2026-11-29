# Agentic Delivery OS (ADOS)

### Sustained work. Authority outside the model.

**Delegate an outcome; keep control over what may happen next.**

[中文](README.zh-CN.md) · [Run local governance](#try-governed-local-work) · [Implemented architecture](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md) · [System design](docs/DESIGN.md) · [Research](docs/RESEARCH.md) · [Status & evidence](docs/STATUS.md)

ADOS is a local-first research and systems project for **governing delegated work outside the model**. A person approves a goal and its boundaries. The surrounding system keeps those permissions explicit, checks proposed actions against current authority, records actual effects, and carries valid work through interruptions and approved changes. The person retains the decisions that change the mandate and the acceptance of the delivered result.

This repository is the **public home of Yanyang Zhao's ADOS design, reference kit and local prototype source**. Its executable governance reference implementation, **Governed Local Work v0.1**, connects a trusted local Owner terminal, a deterministic authority core, SQLite transactions, controlled worker processes and independent result checks. Two fixed local profiles exercise the shared mechanism: synthetic-data analysis and a disposable Git repair. The broader architecture also defines how replaceable agents, scientific workflows and execution services could use the same governance responsibilities.

## Why current authority matters

Suppose you authorize an agent to improve a checkout page, preserve payment behavior and deliver a preview, with no permission to deploy. Or you authorize a research workflow to compare two inputs using a fixed method and a bounded amount of computation. Work starts; then you remove one input, pause the task, or lose the controlling process.

The system must answer more than “was this task approved once?” It needs to know **what remains permitted now**, which operation was already sent, which result belongs to the approved inputs, and what an interruption leaves unresolved. An agent's plan, a successful test or a restored conversation cannot supply missing permission.

ADOS treats a **versioned delegation** as the unit of continuing work. It keeps the approved scope, current control state, actual execution facts and acceptance separate. The governing question is concrete: *may this actor perform this action on these resources, with these inputs and parameters, under the authority that is effective at this moment?*

The intended benefit is less repeated preparation, permission checking, coordination and rework for the person. Whether that reduces total human work must be measured alongside task quality and control failures.

## Two forms of permission

| Form | Intended use | Binding |
| --- | --- | --- |
| **Task-scope authorization** | Let a workflow perform several operations inside an agreed boundary without asking at every step. | Actor, delegation, allowed actions/resources, input and method versions, parameter constraints, validity period and budget. |
| **Exact-action approval** | Approve a particular consequential action whose important content must not change, such as a specific publication or message. | The complete approved action and its relevant content; changing that content requires a new decision. |

The new governance route implements **finite, fixed task-scope templates**. Each action is checked against exact profile-defined bindings. The retained formal authority example separately models exact approval of a complete email and a simulated send; it does not send real mail. Arbitrary natural-language permission compilation, general grant composition and institution-wide identity policies remain architecture work.

Current permission is constrained by the original mandate and subsequent valid control decisions. A restriction can narrow it; a resume cannot enlarge it or revive a cancelled delegation. A domain profile supplies the meaning of its resources, methods and limits. Existing organizational or facility permissions must still be satisfied when an external system is connected.

## Architecture and responsibilities

```mermaid
flowchart TD
    Owner["Owner interface: approve, change, stop, accept"] --> Coordinator["Coordinator: current state and execution"]
    Agent["Agent or workflow: propose an action"] --> Coordinator
    Coordinator --> Authority["Deterministic authority core"]
    Coordinator --> Ledger["Transactional event ledger"]
    Coordinator --> Domain["Domain profile and execution adapter"]
    Domain --> Backend["Worker or existing execution system"]
    Backend --> Verify["Observations and independent checks"]
    Verify --> Coordinator
    Ledger --> Owner
    Lean["Lean specification and proof checks"] -.-> Authority
```

This diagram describes the responsibility split. **Today, the new route uses the local terminal and two fixed workers.** An open-ended model agent, remote cluster or instrument is not connected to it. Lean's dotted relationship is development-time verification, not an online approval service.

| Part | Owns | Relationship to the other parts |
| --- | --- | --- |
| **Owner interface** | An understandable view of the goal, scope, consequences, pending decisions and results. | Presents the same structured state that execution uses; display text cannot create authority. |
| **Authority core** | Pure, deterministic checks of the current subject, action, scope, time, quota and control state. | Does not call a model, start a process or authenticate a person by itself. |
| **Coordinator** | Control commands, task continuity, admission, dispatch, observations and handoff. | Connects the core to real execution and keeps one governance writer for a task. |
| **Event ledger** | Durable ordered events, projections, leases, fencing and effect identities. | Records authority and effect reservations atomically; supports checked reconstruction. |
| **Domain profile** | Concrete action/resource types, input bindings, allowed parameters and result checks. | Keeps scientific or software semantics out of the common core. |
| **Execution adapter** | Submission, observation, cancellation and reconciliation with an execution backend. | Must report what the backend can actually guarantee. The current route has a fixed local execution path. |
| **Verifier** | Checks of the actual inputs and artifacts using the profile's rules. | A successful check can qualify a candidate; it cannot accept work for the Owner. |
| **Lean specification** | Explicit properties of a small authorization model and executable comparisons with TypeScript. | Provides bounded formal evidence; does not prove the database, OS or whole runtime correct. |

Projects retain their own source code, Harness, input data and execution facts. A Harness supplies the applicable commands, tests, constraints and evidence requirements. A future ADOS adapter should connect those facts to the delegation rather than establish a competing record of the external system's state. Shared experience may inform later rules only through explicit evaluation and adoption.

## From permission to an actual effect

The implemented governance path connects seven responsibilities:

1. **Describe the proposed delegation.** A fixed profile prepares the input identities, allowed operations, limits and expected artifacts. Its card remains a proposal until approved.
2. **Record the Owner's decision.** The local console binds the decision to the displayed card's full digest, delegation, current revision, actor and time.
3. **Evaluate current authority.** The common core checks the complete action against its grant, control state, deadline, quota and unresolved effects. Unknown facts do not authorize new work.
4. **Admit transactionally.** Inside the existing SQLite transaction, re-read current state, check the writer lease, identify duplicates, reserve quota and record the immutable effect intent. A policy result alone does not start a worker.
5. **Recheck before dispatch.** The execution path checks current conditions and pinned implementation/input identities, then sends the stored request to the fixed worker. Recognizing an existing effect does not authorize another dispatch.
6. **Observe and verify.** Record actual child-process outcomes and inspect real files. A completion receipt helps identify the work; independent checks still examine its contents. Uncertain previous effects remain explicit during recovery.
7. **Offer the current candidate for acceptance.** Bind the candidate to the applicable requirements and verified artifacts. Owner acceptance is a separate decision; neither a worker message nor a passing test substitutes for it.

[The implemented architecture](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md) specifies the actual transaction, failure, recovery and formal-model boundaries. This is an implementation strategy with focused evidence, not an assertion that every possible failure has been eliminated.

### Control has a defined effect

| Owner action | Behavior in Governed Local Work v0.1 |
| --- | --- |
| `approve` | Approve the displayed current template and start work; the initial grant lasts 60 minutes. |
| `pause` | Close new business admission. The current already-admitted worker may finish. |
| `restrict B` | Remove B from the signal task. Unsent work is blocked; an affected running worker is asked to stop; completed B remains historical and is excluded from the new candidate. |
| `restrict quota N` | Lower the logical-effect limit without restoring already consumed quota. It does not impose a money or CPU budget. |
| `resume` | Resume a paused delegation only within its still-valid authority and after the relevant state checks. |
| `cancel` | Close the delegation to new business and request termination of its controlled worker. A stop request and confirmed process exit remain distinct facts. |
| `accept` / `reject <reason>` | Decide on the current checked candidate. Rejection does not create permission to change the task or rerun it. |

Input replacement, a new method, a wider scope or an expired grant are not silently treated as an ordinary resume. This version requires a new delegation for those changes. Closing the console pauses orderly; it does not accept the result.

## How this can simplify authorization

The person should be able to decide on a comprehensible task boundary once. The system then performs the repeated action checks, tracks the remaining allowance, remembers restrictions and retains evidence. Another human decision is needed when the mandate must change or the result is ready for acceptance—not simply because the next permitted step starts.

The earlier **Owner-first Delegation Experience** contributes the presentation order: goal, scope, limits, consequences, unresolved decisions and delivery. This version rebuilds that expression from its saved preview; it does not claim to restore the entire earlier UI commit or its browser integration.

The earlier **Formal Authority Core** contributes the complete mail-binding example, one-use/revocation/expiry properties and strict input handling. The new governance model adds task-level control and admission properties. The executable runtime remains TypeScript plus SQLite and local processes; Lean is used for proof checking and finite differential validation during development.

These mechanisms support the attention-cost objective. A successful two-step run demonstrates a bounded interaction path; it does not establish a measured reduction in total human workload.

## What is available in this repository

| Component | Actual scope | Evidence and limits |
| --- | --- | --- |
| **Governed Local Work v0.1** | Shared authority, transactional admission, controls, effect records, bounded recovery, verification and result views. | A local reference implementation with focused tests and implementation records; trusted host and fixed workers. |
| **Signal-analysis profile** | Real OLS on the fixed synthetic A/B CSV; JSON, SVG and HTML; independent parameter/residual checks. | Real computation and files, synthetic scientific inputs. No scientific discovery or external laboratory integration is claimed. |
| **Software-repair profile** | A fixed subtraction-to-addition patch in a disposable Git repository, separate tests and a real diff. | A deterministic bounded repair, with no model-generated patch or production repository access. |
| **Lean authority examples** | Original mail model plus the new sequential governance model, proofs and executable comparisons. | Model properties and finite TypeScript/Lean agreement; not a proof of all TypeScript or external effects. |
| **Earlier ADOS Local routes** | Compiler, browser extension, Windows Native Host, storage, execution/Forge adapters and historical tests. | Preserved source with its own fixed environment and integration limits; the new terminal route does not establish live browser/Forge integration. |
| **Objective & Evidence Kit** | Python schemas, fictional examples, validators and transition/binding checks. | Record validation only. This older kit does not authorize or control a running worker. |
| **WSEOM** | [Public research agenda](https://doi.org/10.5281/zenodo.22992066). | Research questions about cognition, experience, verification and authority; separate from product validation. |

The **new governance runtime** and the **Python record kit** have different jobs. The runtime connects authorization checks to its fixed local execution path. The Python kit checks supplied records; it does not authenticate their approval references, inspect their artifacts or observe external effects.

The current trust boundary is the local OS user and trusted host. Workers receive fixed requests, without the Owner terminal or a governance database handle. This is not OS isolation from hostile same-user code, general identity authentication, or enforcement over tools and credentials that bypass ADOS. Multi-user roles, distributed execution, remote credential control, arbitrary orphan-process management and general cross-device continuity remain future work. See the [implemented trust boundaries](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md) and [security policy](SECURITY.md).

## A common core for personal work and AI4Science

Personal software work and scientific workflows can share delegation identity, current authority, effect tracking and acceptance, while requiring different resource types and checks. Software may bind a file and patch; scientific work may bind samples, a dataset version, a method, units and convergence criteria. Those meanings belong in profiles and domain verifiers.

The two local profiles are an initial check that the authority core is not tied to mail, a particular source file or a specific sample. They do not establish coverage of arbitrary chemistry or physics workflows. Future cluster, data-platform and instrument adapters must supply actual submission identities, observation and cancellation behavior, credential boundaries and domain-specific validation. Scientific systems remain responsible for scientific evidence and device safety.

The immediate architectural direction is to connect a real executor through the same controlled route, then add a bounded domain workflow. ADOS does not need to replace an existing scheduler, provenance store or laboratory platform to govern its use within a delegation.

## Try Governed Local Work

Start with the pinned installation instructions in the [prototype README](prototype/ados-local/README.md#run-the-offline-prototype): **Node 22.23.1, npm 10.9.x, Git and the matching official `better-sqlite3` prebuilt binary**. Do not run the historical Native Host registration or live-provider demos as part of this route.

After completing that setup, from `prototype/ados-local/`:

```bash
npm run governance
```

In PowerShell, use `npm.cmd run governance` if the script execution policy requires it. Choose a profile, read the proposed card and enter `approve` to begin the described local work. The console prints the actual result-page path. Review the files, then enter `accept` or `reject <reason>`. The page is a static snapshot; it cannot approve work or refresh itself.

To inspect or reopen an existing delegation:

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

`status` is read-only. `open` recovers and displays the task without starting work; `continue` advances an eligible OPEN task and `resume` handles a paused one. Real control requires an interactive local terminal. The public CLI has no automatic approval switch.

For the bounded verification suite:

```bash
npm run verify:governance
```

The suite requires the pinned **Lean 4.36.0** toolchain in addition to the runtime dependencies. Lean is not needed for each ordinary task execution. Automated test controls are explicitly labelled `SYNTHETIC_CONTROL`; they are not Owner decisions. Consult the [implementation report](prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md) for the recorded environment, checks and limitations, and the [status page](docs/STATUS.md) for the broader evidence boundary.

## Review the implementation

| Question | Source entry |
| --- | --- |
| Where is an action allowed or rejected? | [Pure authority](prototype/ados-local/src/authority/governance.ts) |
| How does a decision become a durable effect intent? | [EventStore](prototype/ados-local/src/storage/event-store.ts) and [governance reducer](prototype/ados-local/src/governance/storage-reducer.ts) |
| What actually starts, cancels and reconciles work? | [Governance Coordinator](prototype/ados-local/src/coordinator/governance.ts) |
| How is Owner approval bound to what was displayed? | [Local console](prototype/ados-local/src/governance/console.ts) and [read model](prototype/ados-local/src/governance/view.ts) |
| What do the two permitted tasks actually do? | [Profiles](prototype/ados-local/src/profiles/governance-profiles.ts), [worker](prototype/ados-local/src/profiles/governance-worker.ts) and [independent verifier](prototype/ados-local/src/verifiers/governance-profiles.ts) |
| What is formally proved and what is tested? | [Lean model](prototype/ados-local/formal/authority/Governance.lean), [formal mapping](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md#形式对应--formal-correspondence) and [tests](prototype/ados-local/test) |
| How did the earlier prototype work? | [Prototype overview](prototype/ados-local/README.md), [compiler](prototype/ados-local/src/compiler), [safety checks](prototype/ados-local/src/safety) and [historical review](prototype/ados-local/review/OWNER_REVIEW.md) |

## Try the reference kit

Python **3.10+** is the intended language baseline; the current publication was tested with **Python 3.13.5 on Linux**. No third-party Python dependencies, API key, model, account or network connection is required to run the kit after obtaining the files.

```bash
git clone https://github.com/ian-721/ados.git
cd ados
python tools/ados.py demo
python -m unittest discover -s tests -v
```

Use `python3` when that is the Python executable on your system. The demo runs fictional valid and invalid records and ends with:

```text
Result: 14/14 expected outcomes
```

For example, it rejects a transition record that escalates from `IMPLEMENT` to `MERGE` without an approval reference, a record declaring `DONE` without an acceptance reference, and evidence bound to the wrong task rules. The checks are about **what the records say**, not proof of real-world authorization or completion.

Validate an Objective and its Evidence together:

```bash
python tools/ados.py validate-binding examples/objectives/minimal-objective.json examples/evidence/minimal-evidence.json
```

[Commands, exit codes and integration boundaries →](docs/CONTRACT_KIT.md) · [Actual demo output →](docs/DEMO.md)

## Why research is part of the project

ADOS grew out of building products with AI agents. Repeated problems with keeping decisions, applying earlier guidance and judging completion led to **WSEOM—What Should Exist Outside the Model?** The relationship runs both ways: practical failures motivate controlled studies; research helps question the system's assumptions.

The agenda asks when external support helps or harms, which experience transfers, how guidance differs from enforceable authority, and whether the whole arrangement reduces human work. It does not assume that adding more memory, rules or agents improves delivery.

For ADOS, this means evaluating **decisions, evidence quality, delivered results, resource cost and human work separately**. Lower token use is not automatically lower total cost. A better citation is not automatically a better decision. Information that influences an action is not the same thing as authority that permits it.

[Research questions and evidence boundaries →](docs/RESEARCH.md)

## Author and collaboration

Created by **Yanyang (Ian) Zhao**, an independent AI researcher and research engineer. His work connects agent evaluation with the practical problems of sustained task delivery: what belongs in the model, what belongs in surrounding systems, and what must remain under human control.

[GitHub](https://github.com/ian-721) · [LinkedIn](https://www.linkedin.com/in/yanyang-zhao/) · [ORCID](https://orcid.org/0009-0000-7190-4574) · [WSEOM agenda](https://doi.org/10.5281/zenodo.22992066)

Feedback is especially useful when it exposes a concrete failure case, an unclear trust boundary or a reproducible improvement to the reference kit. See [contributing](CONTRIBUTING.md). Research collaborations and product adoption should preserve the distinction between a useful hypothesis, an implemented mechanism and a demonstrated benefit.

## License and project identity

The code and documentation in **this repository** are available under [Apache-2.0](LICENSE); see [NOTICE](NOTICE). Linked publications and material not included here retain their own terms. This release does not license private implementations, personal records or unpublished research data.

This is **Yanyang Zhao's ADOS project at `ian-721/ados`**, not an affiliation with other projects using the same name. ADOS remains a working project name. To reference this repository, use [CITATION.cff](CITATION.cff) and the exact commit used; cite the research agenda separately.
