# ADOS system design

[Home](../README.md) · [Research](RESEARCH.md) · [Status](STATUS.md) · [Implemented governance architecture](../prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md) · [Reference kit](CONTRACT_KIT.md)

## Design goal and current implementation

ADOS aims to let a person delegate an outcome while retaining control over the mandate and final acceptance. The system should preserve that delegation through multiple steps, interruption and approved change: what the person wants, what may happen now, what has happened already, which evidence remains applicable, and which decision is still needed.

The immediate engineering question is whether these responsibilities can be connected to actual execution without making the person repeat every permission check or move state between tools. **Governed Local Work v0.1 implements that connection for two fixed local tasks.** A trusted local terminal controls real signal-analysis and disposable-Git workers through a common authorization core, durable ledger and independent verification. It supplies evidence about those mechanisms. Reduced human workload remains a product hypothesis.

This document explains the broader design and how the implementation fits it. The [implemented architecture](../prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md) is the source for detailed runtime semantics; the [implementation report](../prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md) records actual verification. General agents, remote schedulers, instruments, organizational IAM and a semantic permission compiler are not present in the new route.

## 1. The unit of continuing work is a delegation

An agent session holds one executor's context. A delegation binds an intended outcome to a scope and an accountable execution path. Several sessions or tools might eventually contribute without creating new authority or discarding valid decisions.

A Delivery Request describes what the person wants. A project Harness supplies the project's commands, constraints and evidence requirements. The execution record binds the applicable versions and the actual run. These sources serve different purposes; a summary or newer instruction file cannot silently replace the rules of an active task.

| Object | Responsibility | What it cannot establish alone |
| --- | --- | --- |
| Delivery Request | Express the requested outcome and proposed boundaries. | An authenticated authorization or a correct environment. |
| Owner decision | Approve, narrow, pause, cancel or accept a specific current object. | Unlimited permission for future tasks. |
| Objective/delegation | Preserve identity, goal, scope, lifecycle and the applicable rule versions. | That the resulting artifact is good. |
| Harness/profile | Define project or domain operations, inputs, limits and checks. | That those checks ran or the inputs are scientifically valid. |
| Grant | Bind a subject, permitted actions, resources, input/method/parameter identities, validity and quota. | Permission beyond the grant or after a valid restriction. |
| Effect record | Identify an intended operation, its admission and observations. | A confirmed external result merely because an intent was recorded. |
| Artifact and evidence | Give inspectable output and checks bound to the same candidate. | Acceptance or truth merely because records are structurally valid. |
| Owner acceptance | Record acceptance of the current result. | Authority to start an unrelated next task. |

The Python **Objective & Evidence Kit** validates a subset of these relationships in supplied records. The TypeScript **governance runtime** additionally controls its fixed execution path. Their schema versions and guarantees are separate.

## 2. Authority and useful information are different

A model may explain a goal, propose a plan or recommend a tool call. Those outputs are information. They cannot issue their own grants, authenticate an Owner, enlarge a scope or decide that their own work has been accepted.

The same distinction applies to retrieved instructions, memory and successful tests. An old approval may explain why an earlier effect was valid; it cannot establish that a new effect is valid now. A passing verifier may qualify an artifact; it cannot create permission to publish it.

The design therefore keeps authority outside the model. The host accepts a structured proposal, reads the current authoritative state and applies deterministic checks. The executor gets only the capability needed for its bounded work. The common core does not ask a model whether a request is authorized.

The current implementation makes this concrete with a trusted local Owner TTY and fixed workers. TTY presence is a limited local-host assumption, not proof of institutional identity. Host code and the same OS user remain trusted. Enforcement applies to effects routed through this Coordinator; it does not revoke unrelated tools or credentials outside ADOS.

## 3. Two forms of permission

| Form | Suitable use | Binding and current status |
| --- | --- | --- |
| **Task-scope authorization** | Several operations whose individual inputs and limits can be checked against a comprehensible mandate. | The new governance runtime implements finite templates with exact permitted action/resource/input/method/parameter combinations, a bound actor, an expiry and a logical-effect quota. |
| **Exact-action approval** | One consequential operation whose important content must not change between approval and execution. | The retained formal authority example binds a complete email and simulates a single send. It does not connect to a mail provider. |

A task grant can avoid repeated approval for each permitted step. It still requires an action check each time. Exact approval is useful when the person needs to approve the content itself, such as a particular publication or outbound message. These are complementary designs; neither means “approve the agent generally.”

The broader contract also distinguishes **DISCOVERY, PLAN, IMPLEMENT, MERGE and RELEASE**. These levels identify different decisions. They are not an automatic sequence, and a task grant must not quietly turn implementation permission into merge or deployment permission. The current local profiles do not implement a general policy engine for all five levels or external repository permissions.

For a new action, effective authority is bounded by the approved mandate, subsequent valid restrictions, current control state, validity period, remaining allowance and any unresolved effects. If a connected institution or facility has its own permissions, those are additional conditions. ADOS cannot confer authority that the external system has not granted.

A resume restores eligible progress inside the remaining mandate. It cannot widen a grant, extend expiry, restore consumed quota or revive a cancelled delegation. Changing input identity, method or scope beyond the original grant requires a new decision; v0.1 handles those changes by creating a new delegation.

## 4. Separate responsibilities, then connect them

```mermaid
flowchart TD
    Owner["Owner: mandate and acceptance"] --> Control["Control interface"]
    Proposal["Agent or workflow proposal"] --> Coordinator["Coordinator"]
    Control --> Coordinator
    Coordinator --> Authority["Deterministic authority core"]
    Coordinator --> Ledger["Transactional event ledger"]
    Coordinator --> Profile["Domain profile and execution adapter"]
    Profile --> Backend["Worker or existing execution backend"]
    Backend --> Verify["Observation and independent verification"]
    Verify --> Coordinator
    Ledger --> View["Current state and result view"]
    View --> Owner
```

Today, the proposal and execution are supplied by two fixed profiles. The open-ended agent and remote-backend roles in this diagram describe integration responsibilities, not deployed components.

| Part | Owns | Boundary |
| --- | --- | --- |
| Owner interface | Clear goal, scope, limits, consequences, pending decisions and results. | Display text cannot grant authority. A decision must bind the actual current object. |
| Authority core | Pure checks of complete actions against current subject, grant, revision, time, quota and control state. | No model call, database write, process launch or identity-provider role. |
| Coordinator | Control handling, admission, dispatch, observation, continuity and handoff. | Must use current durable state; cannot convert its own plan or output into Owner approval. |
| Event ledger | Ordered durable facts, reconstructible projections, effect identity, leases and fencing. | An intent is not a completed external effect; a hash chain is not protection against a hostile same-user host. |
| Domain profile | Operation/resource types, meaningful input and method bindings, parameter limits and output requirements. | A generic core cannot decide the scientific or product meaning of those values. |
| Execution adapter | Submission, backend identity, observation, cancellation and reconciliation. | Must state the backend's actual guarantees. Local child handles do not imply remote process control. |
| Verifier | Checks of real inputs and artifacts under the profile's rules. | PASS can qualify a candidate; only the Owner accepts it. |
| Lean specification | Explicit properties of a small authority model and executable comparison points. | Development-time proof checking, not a runtime approval server or proof of the complete system. |

A project continues to own its code, Harness, data and actual execution evidence. A future shared coordinator should bind to those sources and retain enough governance facts to decide the next action. It should not duplicate the project's changing logs as a competing source of truth.

## 5. An allowed action must reach a controlled execution boundary

The implemented path is more than a policy function that returns ALLOW:

1. **Prepare a fixed proposal.** Bind the goal, inputs, method, permitted resources, outputs, quota, trust profile and implementation identities. No business worker runs at this point.
2. **Record an explicit decision.** Bind the local Owner's receipt to the displayed full digest, delegation, current revision, action, actor and time. Stale displays require a fresh decision.
3. **Admit inside a transaction.** Re-read the writer lease and current authority, validate inputs, recognize duplicates, reserve quota and append one immutable logical-effect intent with its projection update.
4. **Prepare and recheck dispatch.** Use the stored request, pinned implementation and current inputs. Recheck current authority and the writer lease after synchronous setup and immediately before worker creation.
5. **Observe actual effects.** Record child-process facts and inspect real output. A sent signal is not an observed exit. A receipt is a reconciliation input, not an independent correctness verdict.
6. **Verify and form a current candidate.** Check the result against the current scope and unresolved obligations. Bind the exact verified artifact set and requirements revision.
7. **Ask for acceptance of that candidate.** Re-read actual files and bind acceptance to the current candidate digest and revision.

In v0.1, admission and event/projection updates are atomic SQLite operations. **The database commit and OS process creation are not one atomic operation.** Durable dispatch state and reconciliation make uncertainty explicit. A crash or lost lease can leave a recorded intent without a confirmed process outcome; the system must not invent a success, stop or safe retry.

Logical effect identity prevents the same request from spending quota again or authorizing another dispatch. Reusing its key with changed actor, input or parameters is a conflict. This bounded deduplication is not an exactly-once guarantee for arbitrary external services.

## 6. Controls preserve the history of what happened

| Control | New business work | Already admitted or completed work |
| --- | --- | --- |
| Pause | New admission stops. | The current admitted step may finish; normal pause is not a kill command. |
| Restrict | Future actions must fit the smaller scope or quota. | An excluded running worker receives a termination request. Completed work stays historical and is excluded from the new candidate when no longer applicable. |
| Cancel | The delegation closes to further business work. | The Coordinator requests termination through its owned child handle and records whether exit was actually observed. |
| Resume | Eligible paused work may continue after current checks. | Grant identity, expiry, scope and prior consumption remain binding. |
| Accept/reject | No additional business permission is created. | The Owner decides on the current checked candidate. Rejection does not automatically rerun the task. |

Control state, execution state and acceptance answer different questions. A cancelled task may contain a successful effect that finished before the stop took effect. An accepted artifact may later fail readback. The system must preserve the historical decision and separately report the current evidence.

The current grant lasts **60 minutes** from approval; restriction and resume do not renew it. Its quota counts logical business effects. It is not a CPU, wall-time or monetary budget. Reservation is released only when an effect is established as not sent while still reserved; consumed or uncertain work is not automatically refunded.

The Python kit's older lifecycle remains its own model: READY, RUNNING, BLOCKED, OWNER_REVIEW and DONE with selected allowed transitions. It does not acquire the runtime's pause, restriction or cancellation protocol merely by sharing the ADOS name.

## 7. Recovery must distinguish knowledge from uncertainty

Recovery begins with the ledger, current writer authority and the fixed implementation/input bindings. Reconstructible projections are checked against replay. Rebuild reads the ledger, replays and verifies consistency within the same write transaction; projection consistency checks compare replay and stored projections within one database snapshot. A takeover increments the fencing token so an old writer cannot continue committing under its old lease.

An immutable completion receipt identifies an effect and its artifacts. Independent verification then checks actual files. The implemented crash scenario recovers completed work after the original host exited between worker completion and terminal observation, without launching the worker again.

That evidence has a precise boundary. A verified receipt can recover the **logical result**, but it does not independently prove that a process from another host has exited. PID-only identification is insufficient for safe termination. Missing or conflicting evidence remains UNKNOWN or verification failure; it is not permission for a blind retry.

The fresh store and time source also have explicit limits. Interruption during first initialization before the governance marker is committed can leave an unmarked store that fails closed on reopen. It contains no created delegation data, and the runtime does not silently repair it as a legacy migration. Committed events persist the observed clock floor; a higher clock observation never committed before a crash is not durable. These conditions bound recovery claims rather than disappearing behind a generic “crash safe” label.

## 8. A shared core still needs domain knowledge

The two profiles test whether the common core can avoid mail-, sample- or filename-specific authorization rules:

| Profile | Authorized operation | Independent result checks | What this establishes |
| --- | --- | --- | --- |
| Synthetic signal analysis | Fit OLS separately to fixed A/B resources under the same input/method identity. | Re-read the actual CSV and artifacts; check normal-equation and residual relations and the fixed output contract. | Real local computation with a bounded scientific-data profile. |
| Disposable software repair | Apply the one fixed subtraction-to-addition patch in a newly created local Git fixture. | Check the baseline, unchanged tests, exact file set, positive/negative/zero cases and real diff. | Real local file modification and validation under the same governance responsibilities. |

A future AI4Science profile might bind sample identity, a dataset version, method, units, resource allocation and convergence criteria. An existing scheduler or instrument would still own execution and its device-level safety conditions. The adapter would need real submission IDs, observation and cancellation behavior, credential boundaries and domain verification.

Those are integration requirements, not evidence that Slurm, laboratory instruments, arbitrary chemistry/physics workflows or external data platforms are already supported. The fixed OLS fixture cannot establish scientific novelty, and the fixed software patch cannot establish agentic coding competence.

## 9. Formal evidence is narrower than system correctness

The original mail authority example models exact content binding, one-use grants, revocation and expiry. The governance model adds task control, monotone restriction, current-authority admission and duplicate recognition. Lean checks proofs of the stated model under its assumptions.

TypeScript remains the executing implementation. The offline test entry runs both the actual TypeScript core and actual Lean executable on finite shared scenarios. Agreement checks a concrete implementation correspondence on those cases; it is not a complete refinement proof of TypeScript, the database or OS behavior.

Lean is pinned to **4.36.0** with no third-party Lean libraries. Ordinary tasks do not consult Lean at each step. The proof assumptions, theorem/function/test mapping and excluded layers are listed in the [formal correspondence](../prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md#形式对应--formal-correspondence).

This distinction also applies to engineering tests: a successful concurrency test supports the tested SQLite behavior; it does not inherit a formal theorem about every crash schedule. A complete scientific artifact or good UI still needs the appropriate domain and product assessment.

## 10. Make the necessary human decisions easy to make

The intended interaction puts goal, scope, limits, consequences, unresolved decisions and delivery before implementation detail. The saved Owner-first preview informs that order and visual expression. The new route reconstructs them in a terminal and a static result page; it does not claim restoration of the whole earlier browser experience.

A useful interface should answer: What have I approved? What can happen next? What has actually happened? What is uncertain? What result am I accepting? The console and HTML use the same versioned read model so that their presentation does not invent a different authorization state.

The page is read-only and timestamped. It cannot approve, refresh itself, execute a worker or accept a result. Real controls remain in the local terminal. An inspectable, independently checked candidate is the engineering handoff; Owner experience and acceptance are still required.

The attention-cost claim must be tested with actual human work: preparation, permission decisions, monitoring, intervention, recovery and rework, alongside outcome quality and control failures. Fewer prompts or tokens alone cannot establish that the system helped.

## 11. Adopt experience deliberately and keep the scope bounded

A delivery may reveal a recurring failure, useful recovery or project-specific constraint. That is evidence to evaluate, not an automatic new global rule. Preserve the source, applicability, exclusions and uncertainty. Keep local lessons local; promote shared rules only when they have demonstrated cross-project value and receive explicit adoption.

An executor must not draft a rule, approve it, migrate its own active task and certify compliance on its own authority. Running Objectives keep their pinned rules and Harness references unless an approved migration changes them. New source versions ordinarily affect new work.

The immediate architecture should remain small enough to inspect: one authority path for the supported task, one durable event source, explicit adapters and a result the Owner can experience. A daemon, scheduler, database layer, model gateway or orchestration platform belongs only where a demonstrated workflow requires it. The current local reference implementation is a basis for the next bounded integration decision, not a commitment to build every box in a future diagram.
