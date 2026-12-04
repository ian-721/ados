# Agentic Delivery OS (ADOS)

*A general-purpose foundation for governed AI orchestration and reliable task delegation.*

[中文](README.zh-CN.md) · [Architecture (Chinese)](docs/ARCHITECTURE.md) · [Run the prototype](#try-governed-local-work) · [Implementation status](docs/STATUS.md)

ADOS is building a general foundation for keeping a person's continuing delegation coherent from intent and permission through execution, evidence and Owner acceptance. A person defines the goal, permitted operations and expected result. The system preserves those decisions, checks actions as work proceeds, and connects the actual output to the same delegation. The aim is to reduce repeated approvals, status tracking and recovery work, leaving people more time for decisions that need their judgment.

The design connects delegation, authorization, execution, recovery, results and the adoption of validated lessons. These responsibilities can form a shared foundation for software, data, business tools and device workflows. Domain rules and adapters define the operations, connect the actual systems and check their results. Different organizations and deployment settings also need their own identity, credential and policy arrangements.

This repository provides **Governed Proposals v0.2**, the Owner-accepted first implementation phase, while preserving Governed Local Work v0.1 and its historical semantics. Two fixed tasks, synthetic-data analysis and a disposable code repair, connect independent permission, delivery requirements and plans through persisted template proposals, authorization, execution, result checks and human review. The Owner accepted the local experience and authorized PR #4 to merge on 4 December 2026; see the [Phase 1 implementation report](prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md). Real agents, other domains, external execution systems and adaptive delegation remain further integrations to design and evaluate.

**Architecture v0.3 was approved by the Owner on 3 December 2026.** It is the target design documented in [the architecture](docs/ARCHITECTURE.md), with an [implementation plan](docs/IMPLEMENTATION_PLAN.md). This design version does not change the runtime, existing task contracts or recorded test results. Broader capabilities remain pending implementation and evaluation.

## Keeping a delegation coherent as work continues

A delegation might involve changing code, processing data, updating business records or performing device operations. Work often passes through several steps: preparing inputs, choosing an approach, calling tools, waiting for results and checking the output. A person may narrow or pause the task along the way, and an execution process may fail.

Before continuing, the system needs to establish which operations remain permitted, what has actually happened, which results still apply and what remains uncertain. When these facts are scattered across conversations and tool logs, the person has to reconstruct them and explain the request again.

ADOS represents this work as a versioned delegation. Approved scope, later changes, execution facts and acceptance are recorded separately. Each action is checked against current permission; recovery starts by reconciling what has already happened. Work can proceed within the agreed boundary, while changes to that boundary and acceptance of the result remain decisions for the task owner.

For example, cancelling an unpublished content change and stopping a running device require different operations. Both need to distinguish a request to stop from confirmation that work has stopped. The shared core preserves that relationship, while each domain implementation establishes the relevant facts.

## How the responsibilities fit together

A model or existing workflow proposes plans and actions. The authority core checks the actor, resources, inputs, validity period and allowance using explicit rules. The coordinator sends permitted actions to execution tools and follows their outcomes. A transactional ledger preserves authority and execution records so interrupted work can continue from an established state.

The target design separates four meanings:

| Object | Question it answers |
| --- | --- |
| Capability view | What does this deployment actually support? |
| Plan | How does the agent or workflow propose to meet the goal? |
| Effective permission | Which actions are currently allowed? |
| Delivery requirements | Which results and evidence must be delivered? |

A permitted method need not be used. A plan change cannot enlarge permission or waive a deliverable. Within an approved choice domain, an agent may adapt its plan while each concrete action is checked. The current fixed templates still couple some of these objects; separating them with explicit version compatibility is the first implementation step.

Domain rules give these objects their practical meaning. The examples below describe what prospective integrations would need to define; they are not a list of currently supported domains.

| Task type | What domain rules and adapters need to establish |
| --- | --- |
| Software and content work | Files and versions that may change, publication scope, and tests or review requirements. |
| Data work | Input versions, processing methods, data-sharing boundaries and result checks. |
| Business tools | Account and record identities, writable fields, monetary or count limits, and reversal and reconciliation behavior. |
| Devices and compute jobs | Operating conditions, backend job identities, stopping behavior, resource measurement and device safeguards. |

Execution adapters handle submission, observation, cancellation and result readback, reporting the backend's actual capabilities. Local personal use, team collaboration and remote services also require different identity and credential arrangements. Existing platform permissions and organizational rules constrain effective authority. ADOS retains the task-level relationships, while the connected systems remain the sources of their business facts.

Three adapter boundaries connect the design: **intake and decisions**, **cognition and action proposals**, and **execution and observations**. Domain profiles define operation meanings, parameters and dependencies; verifiers check actual results. These are logical responsibilities, not a requirement to deploy separate services or duplicate an existing platform's state.

```mermaid
flowchart TD
    Human["Task owner: approve, adjust and accept"] --> Core["Authority core and coordinator"]
    Agent["Agent or workflow: propose actions"] --> Core
    Adaptive["Adaptive delegation: suggestions and timing"] -.-> Human
    Core --> Ledger["Transactional ledger: authority and effects"]
    Core --> Domain["Domain rules and execution adapters"]
    Domain --> Backend["Local programs, business systems or devices"]
    Backend --> Verify["Observation and result checks"]
    Verify --> Core
```

The diagram describes the overall design. The current prototype uses a local terminal and two fixed workers; real agents, external backends and adaptive delegation are future integrations. The [architecture report (Chinese)](docs/ARCHITECTURE.md) explains the interfaces and implementation status in detail.

Permission may cover a bounded set of operations or bind one specific action. The former suits continuing data processing or code changes; the latter suits sending or publishing content that needs explicit review. The governance prototype implements fixed task-scope templates. A retained formal authority example separately demonstrates approval of complete email content and a simulated send.

### Composing with existing systems

| Existing environment | Intended ADOS contribution | Responsibility retained by the existing system |
| --- | --- | --- |
| Model endpoint, without an agent loop | Supply the necessary minimal loop alongside delegation, governed execution and delivery checks. | Model service and domain tools. |
| Agent or harness with its own loop | Integrate missing task semantics and checks at the actual tool or resource boundary. | Planning, context, checkpoints and native controls. |
| Complete business or scientific backend | Add needed job-level delegation, evidence handoff or Owner acceptance. | Internal scheduling, permissions, resource management and recovery. |

These are target compositions. A job-level connection does not establish control over every internal action; a result-only connection provides observation and verification. Where the existing system already meets the task's needs, no extra ADOS layer is required.

## Adaptive delegation: preparing better decisions

Even with clear execution boundaries, understanding a task, configuring permissions and handling exceptions take attention. The proposed adaptive-delegation design helps prepare three kinds of decision:

- **Authorization suggestions.** Assemble permitted operations, resource limits and matters requiring separate approval from the current request and explicit preferences.
- **Intervention suggestions.** Prepare options and their consequences when an important choice or a potential source of rework appears.
- **Question timing.** Present related questions together where useful, while delivering required decisions in time.

This design draws on [Modeling Distinct Human Interaction in Web Agents](https://aclanthology.org/2026.findings-emnlp.2029/), which studies when users intervene in web-agent tasks. Applying that idea to authorization candidates and decision timing in ADOS remains a design hypothesis to evaluate.

Predictions produce suggestions. Effective permission still comes from explicit approval, and execution still passes deterministic checks. A prediction that someone will probably agree cannot expand a grant, hide required approval or turn a timeout into consent. Explicit preferences, observed behavior and permission for a particular task must remain distinct records. Silence does not establish that intervention was unnecessary, and permission from an earlier task does not automatically carry into a new one.

The initial approach can reuse existing events and explicit preferences, with simple rules for preparing candidates and reminders. Learned models would be considered after that baseline. Evaluation should include total time spent preparing, understanding, handling exceptions and reworking results, alongside quality and control. Adaptive delegation is currently a design, not an implemented runtime feature.

## Governed experience: adopting validated improvements

The target architecture distinguishes task facts and evidence, a harness's working context, and lessons proposed for reuse. Task records stay with their owning project; a stored reflection does not become a rule or an approval.

An improvement should be supported by an actual case, tested in real work, and adopted into the nearest appropriate profile, harness, test, tool or shared rule. Cross-project promotion also requires evidence of transfer. Running tasks retain their pinned contracts and implementations unless an authorized migration changes them. This is an adoption responsibility; a general online learning or memory service has not been implemented.

## What you can run today

| Task | Actual execution and output |
| --- | --- |
| Synthetic A/B measurement analysis | Fit a linear model to a fixed CSV; produce JSON, SVG and HTML; independently check parameter and residual relationships. |
| Disposable code repair | Create a Git repository without a remote, apply a fixed subtraction-to-addition patch, run independent tests and produce a real diff. |

Both paths use the same authority core and execution ledger. One approval covers the current scope, with each subsequent action checked against it. Work can be paused, narrowed, cancelled and resumed. A cancellation request is recorded separately from an observed exit; recovery reads existing artifacts. Results meeting the current requirements form a candidate for the task owner to accept or reject.

The current grant lasts 60 minutes and counts logical business effects. Restrictions only narrow it; resuming retains the original permission. New inputs, a different method, wider scope or continued work after expiry require a new delegation. The result page is a timestamped, read-only snapshot; control remains in the local terminal.

The prototype assumes a trusted local OS user and host, and runs fixed workers. It does not isolate hostile code under the same OS user. This governance route has yet to connect to business platforms, remote schedulers or device controllers. Its recovery and deduplication are bounded, rather than an exactly-once guarantee for arbitrary external services. Lean checks properties of a small authority model and finite comparisons with TypeScript; execution also depends on the database, processes and domain checks. These boundaries and the recorded tests are documented in the [v0.2 runtime interfaces](prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md) and [Phase 1 implementation report](prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md).

The earlier Owner-first design informs the console and result page: explain the goal, scope and consequences before pending decisions and output. The original authority model is also retained. Compiler, browser-extension and Windows Native Host source remains available for further integration, with its own environment requirements in the [prototype README](prototype/ados-local/README.md).

## Try Governed Local Work

Follow the [prototype installation instructions](prototype/ados-local/README.md#run-the-offline-prototype) for Node 22.23.1, npm 10.9.x, Git and the matching official `better-sqlite3` prebuilt binary. The terminal route runs offline; ordinary tasks require neither a model API nor Lean.

From `prototype/ados-local/`, run:

```bash
npm run governance
```

In PowerShell, use `npm.cmd run governance` if the script execution policy requires it. Choose a deliverable, read its proposed delegation card and explicitly select approval to start the described local work. The numbered menu can open the read-only result page and start another task in the same session. Inspect the artifacts, then choose acceptance or rejection. Text commands such as `approve`, `accept` and `reject <reason>` remain available.

During a task, use `pause`, `resume`, `restrict quota N` or `cancel`; in v0.2 analysis tasks, `restrict B` forbids new B fits while retaining any B delivery requirement. Pause lets the current step finish; cancellation requests termination of the controlled worker. To inspect or reopen an existing delegation:

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

`status` is read-only. `open` reconciles and displays state without starting work. Use `continue` for an eligible approved OPEN task, or `resume` for a paused task. Real approval requires an interactive local terminal.

The verification suite additionally requires Lean 4.36.0:

```bash
npm run verify:governance
```

Automated test controls are labelled `SYNTHETIC_CONTROL`. Recorded toolchains, test results, platform differences and real Owner experience are in the [Phase 1 implementation report](prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md).

## Implementation progress and next steps

The [implementation plan](docs/IMPLEMENTATION_PLAN.md) follows the approved architecture in dependency order:

1. **Completed and Owner-accepted: separate task meanings and open the proposal boundary.** Phase 1 preserves the existing authority, ledger and execution path while separating permission, plans and delivery requirements. Fixed template proposals remain explicit; old records retain their semantics. The [Phase 1 engineering contract](docs/contracts/GOVERNED_PROPOSALS_PHASE1.md) defines the accepted bounded scope.
2. **Connect one real data task and one model provider.** Use actual local input, bound proposal sources and independent verification to establish an inspectable end-to-end delivery. Model calls must already be covered by the applicable data and cost permission.
3. **Integrate one structurally different existing harness.** Keep its loop and backend facts, and test whether the same delegation and delivery semantics transfer without duplicate control.

Steps 2 and 3 remain planned work and require separate authorization; Phase 1 acceptance does not start them. Adaptive suggestions and experience promotion develop from real task evidence; they do not require a prediction or memory platform first.

Each integration should start with a concrete task: how it runs today, where people repeatedly coordinate, how results are checked and what the existing system already handles. Compare against that workflow and its simplest credible improvements, measuring result quality, total human time, operating cost and control. Those observations should determine whether shared governance adds value.

Further reading:

- [Approved architecture v0.3 (Chinese)](docs/ARCHITECTURE.md): responsibilities, interfaces, change handling, integration modes and evidence boundaries.
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md) and [Phase 1 engineering contract](docs/contracts/GOVERNED_PROPOSALS_PHASE1.md): code reuse, bounded changes and planned validation.
- [Implemented architecture](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md): current transaction, state, control and recovery semantics.
- [Source](prototype/ados-local/src): [authority core](prototype/ados-local/src/authority/governance.ts), [coordinator](prototype/ados-local/src/coordinator/governance.ts), [ledger](prototype/ados-local/src/storage/event-store.ts), [domain verification](prototype/ados-local/src/verifiers/governance-profiles.ts) and [Lean model](prototype/ados-local/formal/authority/Governance.lean).
- [Implementation status](docs/STATUS.md) and [research questions](docs/RESEARCH.md).

## Scientific applications and collaboration

AI4Science is a priority area for exploration. Data analysis, scientific computation and autonomous experiments in chemistry, physics, biology and other fields can use the same delegation and authority mechanisms, while domain implementations handle sample identities, methods, units, device conditions and scientific checks. Evaluating and interpreting results still requires the relevant expertise; device protection remains with the actual control system.

Prospective cases include local research-data analysis, computational jobs and delegation to an existing automated laboratory. Public interfaces such as VASPilot and scientific workbenches provide comparison points; their relationship to any institution's production deployment must be confirmed with the relevant team. No such ADOS integration is currently claimed. The [architecture](docs/ARCHITECTURE.md) describes cross-domain examples and the evidence needed for a useful connection.

## Record-validation kit

The repository also retains the Objective & Evidence Kit, which checks relationships among objectives, approval references, state transitions and evidence records. This Python record-validation tool is separate from the executable governance prototype above.

Python 3.10 is the minimum language version; the recorded publication environment is Linux / Python 3.13.5. After obtaining the source, no additional Python dependencies or network access are needed:

```bash
git clone https://github.com/ian-721/ados.git
cd ados
python tools/ados.py demo
python -m unittest discover -s tests -v
```

Use `python3` where that is the system's Python command. The expected demo result is `Result: 14/14 expected outcomes`. The kit checks approval and acceptance references, task versions and evidence bindings in supplied records; the relevant systems must still establish actual identity, artifact contents and external execution.

```bash
python tools/ados.py validate-binding examples/objectives/minimal-objective.json examples/evidence/minimal-evidence.json
```

[Kit commands and integration notes](docs/CONTRACT_KIT.md) · [Demo output](docs/DEMO.md)

## Author, research and collaboration

ADOS was created by Yanyang (Ian) Zhao, an independent AI researcher and research engineer working on agent evaluation, sustained task delivery and systems that support models from the outside.

The project is connected to the WSEOM research agenda, *What Should Exist Outside the Model?* Practical work raises questions; controlled studies examine when external support, verification and authority mechanisms help. ADOS evaluation considers result quality, evidence, resource use and human work separately.

[GitHub](https://github.com/ian-721) · [LinkedIn](https://www.linkedin.com/in/yanyang-zhao/) · [ORCID](https://orcid.org/0009-0000-7190-4574) · [WSEOM agenda](https://doi.org/10.5281/zenodo.22992066)

Workflow examples, concrete failures and reproducible improvements are welcome. See [CONTRIBUTING](CONTRIBUTING.md) for participation.

Code and documentation in this repository use [Apache-2.0](LICENSE); see [NOTICE](NOTICE). Linked material retains its own terms. This is Yanyang Zhao's ADOS project at `ian-721/ados`, with no affiliation to other projects using the same name. Cite the repository through [CITATION.cff](CITATION.cff) and record the commit used; cite the research agenda separately.
