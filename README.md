# Agentic Delivery OS (ADOS)

*Governed AI orchestration and reliable task delegation.*

[中文](README.zh-CN.md) · [Architecture](docs/ARCHITECTURE.en.md) · [Run the prototype](#try-governed-local-work) · [Implementation status](docs/STATUS.md)

ADOS keeps a task's goal, permissions, execution history and accepted results connected. An agent or workflow proposes actions. Deterministic rules decide which actions may run, the coordinator records what happens, and verifiers check the resulting artifacts against the delivery requirements. The person delegating the task remains responsible for changing its scope and accepting the result.

The project addresses a practical problem in long-running work: after a change, interruption or failed attempt, someone has to reconstruct what is still allowed, what has already happened and what remains to be delivered. ADOS records those facts as work proceeds so the task can continue from an established state. Reducing that coordination work is a central product goal.

**Available now: Governed Proposals v0.2.** Two local tasks—synthetic-data analysis and a disposable code repair—exercise the complete approval, execution, verification and acceptance path. Phase 1 passed Owner experience review and was merged in [PR #4](https://github.com/ian-721/ados/pull/4) on 4 December 2026. The next approved implementation connects a real CSV task to DeepSeek through a provider-neutral interface. That integration is being developed separately; the current executable tasks use explicit template proposals.

## Try Governed Local Work

Follow the [prototype setup](prototype/ados-local/README.md#run-the-offline-prototype) for **Node 22.23.1**, **npm 10.9.x**, Git and the matching official `better-sqlite3` prebuilt binary. The two current tasks run offline.

From `prototype/ados-local/`:

```bash
npm run governance
```

In PowerShell, use `npm.cmd run governance` when required by the script execution policy. The console currently uses Chinese labels. Select a task, review its proposed scope, and choose **批准并开始** (“approve and start”). The same session lets you inspect results, adjust the task, accept or reject a candidate, and start another task.

| Task | Work and deliverables |
| --- | --- |
| Synthetic A/B analysis | Fit a line to fixed measurement data; produce JSON values, SVG charts and HTML; independently check coefficients and residuals. |
| Disposable code repair | Create a local Git repository without a remote, apply a fixed subtraction-to-addition repair, run independent tests and produce the actual diff. |

One approval covers the displayed scope for 60 minutes. Each action is checked against the remaining permission and logical-effect allowance. `pause` closes new admission while the current worker may finish; `cancel` also requests worker termination. The result page is a timestamped, read-only snapshot. Acceptance is a separate decision in the terminal.

Existing tasks can be inspected or reopened:

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

`status` reads the stored state. `open` reconciles available evidence and displays the task; explicit `continue` or `resume` advances it. See the [console guide](prototype/ados-local/README.md#new-v02-choose-what-to-receive) for task changes, recovery and the differences between v0.1 and v0.2.

## Four separate parts of a task

| Object | Meaning |
| --- | --- |
| Capability | Operations the deployment can perform. |
| Plan | Operations proposed for this task, in their intended order. |
| Permission | Operations currently authorized, with their limits and expiry. |
| Delivery requirements | Results and evidence the task must produce. |

Governed Proposals v0.2 keeps these objects separate. For example, permission may cover A and B while the requested delivery and plan contain only A. Completing A can then satisfy the task without executing B. If B is required, restricting further B operations leaves that requirement visible until the owner changes it or suitable existing evidence covers it.

A plan can change within the available permission. Changes to permission and delivery requirements have their own decisions and recorded consequences. Completed work remains in the history, and its suitability for the current requirements is checked before reuse.

## Architecture

```mermaid
flowchart TD
    Owner["Task owner"] --> Intake["Request and decision interface"]
    Intake --> Coordinator["Coordinator and event store"]
    Agent["Agent or workflow"] -->|"action proposal"| Coordinator
    Coordinator --> Authority["Deterministic authority core"]
    Authority -->|"admission result"| Coordinator
    Coordinator -->|"admitted action"| Execution["Domain profile and execution adapter"]
    Execution --> Backend["Tools or backend"]
    Backend --> Verification["Observation and result verification"]
    Verification --> Coordinator
    Coordinator --> View["Task and result view"]
    View --> Owner
```

The [architecture](docs/ARCHITECTURE.en.md) defines these responsibilities and their interfaces. Architecture v0.3 is the design version; the current runtime protocol is v0.2.

The authority core checks the actor, resource, input, method, validity period and allowance. The coordinator combines admission with durable effect records and follows execution through completion, cancellation or an unresolved outcome. The event store preserves decisions and observations for recovery. Domain profiles define operations and result requirements; adapters connect actual tools; verifiers inspect their outputs.

Three interfaces allow the surrounding systems to vary:

- **Requests and decisions:** a terminal, browser extension or workbench supplies user intent and explicit decisions.
- **Cognition and proposals:** a model, agent or existing workflow supplies a plan or action proposal.
- **Execution and observations:** a local process or backend accepts permitted work and reports its actual state.

These responsibilities can share one process. The current implementation uses a local terminal, SQLite and fixed workers.

### Working with existing systems

| Existing system | ADOS integration | Existing responsibilities |
| --- | --- | --- |
| Model endpoint | A small execution loop, task permissions and result checks. | Model inference and domain tools. |
| Agent or harness | Task-level authority and delivery checks at its tool or resource boundary. | Planning, context, checkpoints and native controls. |
| Business or scientific platform | Job-level delegation, evidence handoff and acceptance. | Internal scheduling, access control, resources and recovery. |

The integration's control granularity follows the available interface: an individual action, a backend job, or result inspection. For each case, the architecture identifies which system owns the underlying facts and which decisions ADOS can enforce.

Software work needs file and revision boundaries; data work needs input, method and disclosure rules; business tools need account and record identities; device workflows need operating conditions and stopping semantics. Those details belong in the domain profile and backend adapter. Device safety remains with the device control system.

## Implementation and next steps

| Work | Status |
| --- | --- |
| Separate permissions, plans and delivery requirements; preserve proposal-to-effect history | Implemented and Owner-accepted in Phase 1. |
| Real local CSV analysis and a real model proposal/feedback loop | Approved for implementation, starting with DeepSeek behind a provider-neutral interface. |
| Integration with an existing harness | Planned after the local model/data path has been evaluated. |
| Adaptive delegation and reusable experience | Architectural design, to be developed from actual use. |

The next local task is linear calibration and diagnostics: preserve the selected input, compute coefficients and residuals, produce charts, verify the numerical results independently, and return them to the model for explanation. The core remains separate from the model provider and user interface. See the [implementation plan](docs/IMPLEMENTATION_PLAN.en.md).

Adaptive delegation concerns the work needed around a decision: preparing an authorization scope, explaining a change, and choosing when to ask a question. Predictions can help prepare those choices; explicit decisions still establish permission. Evaluation will measure total human effort, result quality and control together.

Experience from a task can improve its profile, tests, tools or harness. Shared rules should come from improvements that also prove useful across projects. Running tasks keep the contract and implementation versions they started with, while adopted changes apply to later tasks.

## Verification and operating boundary

The integrated suite requires **Lean 4.36.0** in addition to the runtime dependencies:

```bash
npm run verify:governance
```

It checks TypeScript, storage and control behavior, the retained protocol fixtures, and shared TypeScript/Lean scenarios. The [Phase 1 report](prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md) records the exact revisions, environments, test results and Owner experience. Automated control scenarios are labelled `SYNTHETIC_CONTROL`.

The executable prototype assumes a trusted local OS user and host. It runs fixed workers and does not isolate hostile code running under that same user. Recovery uses recorded intents, receipts and independent artifact checks; an uncertain external outcome remains unresolved. Lean covers the stated authority models, while the database, process handling and domain verification have their own tests. Details are in the [runtime interfaces](prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md) and [threat model](prototype/ados-local/docs/THREAT_MODEL.md).

## Documentation and source

- [Architecture](docs/ARCHITECTURE.en.md): objects, responsibilities, interfaces and integration modes.
- [Implementation plan](docs/IMPLEMENTATION_PLAN.en.md) and [current status](docs/STATUS.md): completed work, the code map and the next delivery.
- [Phase 1 contract](docs/contracts/GOVERNED_PROPOSALS_PHASE1.en.md) and [implementation report](prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md): the accepted scope and its evidence.
- [Prototype README](prototype/ados-local/README.md): installation, commands, compatibility and retained integration experiments.
- Source: [authority](prototype/ados-local/src/authority/governance.ts), [coordinator](prototype/ados-local/src/coordinator/governance.ts), [event store](prototype/ados-local/src/storage/event-store.ts), [verifiers](prototype/ados-local/src/verifiers/governance-profiles.ts) and [Lean model](prototype/ados-local/formal/authority/Governance.lean).

## Objective & Evidence Kit

The repository also includes a Python tool for checking objective records, approval references, state transitions and evidence bindings. It runs with **Python 3.10 or later** and has no additional Python dependencies. The recorded publication environment was Linux / Python 3.13.5.

```bash
git clone https://github.com/ian-721/ados.git
cd ados
python tools/ados.py demo
python -m unittest discover -s tests -v
python tools/ados.py validate-binding examples/objectives/minimal-objective.json examples/evidence/minimal-evidence.json
```

Use `python3` where appropriate. The demo expects `Result: 14/14 expected outcomes`. The kit validates the supplied records; execution systems and verifiers supply the underlying identity and artifact evidence. See [kit commands](docs/CONTRACT_KIT.md) and [demo output](docs/DEMO.md).

## Research and collaboration

ADOS was created by **Yanyang (Ian) Zhao**, an independent AI researcher and research engineer. It is part of the WSEOM research agenda, *What Should Exist Outside the Model?*, which studies how external support, verification and authority mechanisms affect agent behavior and delivery.

AI4Science is one application area: local data analysis, computational jobs and workflows connected to existing laboratories. Collaboration starts from a concrete task, the systems already in use, how results are checked, and where people spend time coordinating. Comparisons with the existing workflow guide the engineering priorities.

[GitHub](https://github.com/ian-721) · [LinkedIn](https://www.linkedin.com/in/yanyang-zhao/) · [ORCID](https://orcid.org/0009-0000-7190-4574) · [WSEOM agenda](https://doi.org/10.5281/zenodo.22992066) · [Research questions](docs/RESEARCH.md) · [Contributing](CONTRIBUTING.md)

Code and documentation use [Apache-2.0](LICENSE); see [NOTICE](NOTICE). Linked material retains its own terms. To cite this project, use [CITATION.cff](CITATION.cff) and record the commit used. Cite the research agenda separately.
