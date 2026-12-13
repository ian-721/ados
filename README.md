# Agentic Delivery OS (ADOS)

*Governed AI orchestration and reliable task delegation.*

[中文](README.zh-CN.md) · [Architecture](docs/ARCHITECTURE.en.md) · [Run the prototype](#try-governed-local-work) · [Implementation status](docs/STATUS.md)

ADOS keeps a task's goal, permissions, execution history and accepted results connected. An agent or workflow proposes actions. Deterministic rules decide which actions may run, the coordinator records what happens, and verifiers check the resulting artifacts against the delivery requirements. The person delegating the task remains responsible for changing its scope and accepting the result.

The project addresses a practical problem in long-running work: after a change, interruption or failed attempt, someone has to reconstruct what is still allowed, what has already happened and what remains to be delivered. ADOS records those facts as work proceeds so the task can continue from an established state. Reducing that coordination work is a central product goal.

**Current prototype: Governed Harness v0.4.** Native Codex can read an approved task, propose its registered operation and retrieve verified results through three MCP tools. ADOS uses the existing authority, coordinator, worker and event store. On 13 December 2026, the Owner completed the native Codex workflow, inspected the artifacts and accepted the scientific candidate; the integration was merged in [PR #7](https://github.com/ian-721/ados/pull/7). See the [Phase 3 implementation report](prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md).

Menu 6 retains the CSV/DeepSeek workflow, whose original candidate and separate acceptance status are recorded in the [Phase 2 report](prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md). The offline synthetic-data and disposable code-repair tasks remain available; Phase 1 was accepted and merged in [PR #4](https://github.com/ian-721/ados/pull/4).

## Try Governed Local Work

Follow the [prototype setup](prototype/ados-local/README.md#run-the-offline-prototype) for **Node 22.23.1**, **npm 10.9.8**, Git and the matching official `better-sqlite3` prebuilt binary. The two template tasks run offline. Menu **6**, real CSV calibration, requires a locally configured `DEEPSEEK_API_KEY` for model calls. Menu **7** uses an installed Codex CLI with its existing account and provider. Inspecting existing results requires no model call.

From `prototype/ados-local/`:

```bash
npm run governance
```

In PowerShell, use `npm.cmd run governance` when required by the script execution policy. The console currently uses Chinese labels. Select a task and review its proposed scope. Approval starts the template and DeepSeek paths; for menu **7**, approval opens the Codex connection and waits for a tool proposal. The same session lets you inspect results, adjust the task, accept or reject a candidate, and start another task.

| Task | Work and deliverables |
| --- | --- |
| Synthetic A/B analysis | Fit a line to fixed measurement data; produce JSON values, SVG charts and HTML; independently check coefficients and residuals. |
| Disposable code repair | Create a local Git repository without a remote, apply a fixed subtraction-to-addition repair, run independent tests and produce the actual diff. |
| Real CSV calibration · menu 6 | Snapshot the selected `x,y` CSV, obtain a DeepSeek proposal, run one OLS fit, independently verify its artifacts and obtain a separate explanation of the verified results. |
| Native Codex calibration · menu 7 | Let Codex propose the public Norris calibration operation through MCP; produce and independently check five scientific artifacts, then return the results to Codex. |

Business permission lasts 60 minutes from approval; the menu-6 task also shows its model-use expiry on the card. Each action is checked against the current permission and remaining allowance. `pause` closes new business admission and, in menu 6, model sends, while an admitted worker may finish; `cancel` also requests worker termination. The result page is a timestamped, read-only snapshot. Acceptance is a separate decision in the terminal.

To use native Codex, choose **7**, approve the task card, keep ADOS open and run its generated `codex -C` command in another terminal. Codex retains its own project-trust and tool-approval prompts. Return to ADOS to inspect and accept the result. See the [Codex workflow](prototype/ados-local/README.md#new-v04-calibration-through-native-codex).

For the DeepSeek path, choose **6**, use the bundled public NIST Norris CSV or select a supported local file, review the task and disclosure card, then approve. Normal completion uses two model requests and one local analysis effect. See [CSV and DeepSeek setup](prototype/ados-local/README.md#new-v03-real-csv-calibration-with-deepseek).

Existing tasks can be inspected or reopened:

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

`status` reads the stored state. For v0.3 and v0.4 tasks, `open` first shows read-only history; entering task operations explicitly acquires the lease and rechecks evidence without starting work. V0.3 `continue` or `resume` advances eligible work. For v0.4, `resume` restores the original permission without dispatch; `continue` explicitly resumes saved work. Older tasks retain their original behavior and require their compatible build. See the [console guide](prototype/ados-local/README.md#open-an-existing-delegation).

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

The [architecture](docs/ARCHITECTURE.en.md) defines these responsibilities and their interfaces. Architecture v0.4 defines the current system design. Runtime v0.4 adds external-harness sources and result receipts alongside the retained v0.1–v0.3 protocols.

The authority core checks the actor, resource, input, method, validity period and allowance. The coordinator combines admission with durable effect records and follows execution through completion, cancellation or an unresolved outcome. The event store preserves decisions and observations for recovery. Domain profiles define operations and result requirements; adapters connect actual tools; verifiers inspect their outputs.

Three interfaces allow the surrounding systems to vary:

- **Requests and decisions:** a terminal, browser extension or workbench supplies user intent and explicit decisions.
- **Cognition and proposals:** a model, agent or existing workflow supplies a plan or action proposal.
- **Execution and observations:** a local process or backend accepts permitted work and reports its actual state.

A local coordinator manages these responsibilities using a terminal, SQLite, a bounded model interface and fixed workers.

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
| Real local CSV analysis and a real model proposal/feedback loop | Implemented with DeepSeek behind a provider-neutral interface; the candidate awaits Owner experience. |
| Integration with an existing harness | Native Codex workflow implemented and Owner-accepted on 13 December 2026; merged in PR #7. |
| Adaptive delegation and reusable experience | Architectural design, to be developed from actual use. |

The accepted Codex task preserves the public input, executes one registered analysis operation, verifies its outputs and returns those facts to the agent. This first integration keeps the CLI and existing workers. Further product work will be chosen from actual use. The [current status](docs/STATUS.md) records progress; the [implementation plan](docs/IMPLEMENTATION_PLAN.en.md) describes the delivery sequence.

Adaptive delegation concerns the work needed around a decision: preparing an authorization scope, explaining a change, and choosing when to ask a question. Predictions can help prepare those choices; explicit decisions still establish permission. Evaluation will measure total human effort, result quality and control together.

Experience from a task can improve its profile, tests, tools or harness. Shared rules should come from improvements that also prove useful across projects. Running tasks keep the contract and implementation versions they started with, while adopted changes apply to later tasks.

## Verification and operating boundary

The integrated suite requires **Lean 4.36.0** in addition to the runtime dependencies:

```bash
npm run verify:governance
```

It checks TypeScript, storage and control behavior, the retained protocol fixtures, and shared TypeScript/Lean scenarios. The [Phase 3 report](prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md) records the MCP integration, call-identity fix, offline regressions and actual Owner acceptance. The [Phase 2 report](prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md) records the real model run, subsequent review fixes and their verification. The [Phase 1 report](prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md) preserves the earlier accepted result. Automated control scenarios are labelled `SYNTHETIC_CONTROL`; ordinary verification uses offline model fixtures.

The executable prototype assumes a trusted local OS user and host. It runs fixed workers and does not isolate hostile code running under that same user. Recovery uses recorded intents, receipts and independent artifact checks; an uncertain external outcome remains unresolved. Lean covers the stated authority models, while the database, process handling and domain verification have their own tests. Details are in the [runtime interfaces](prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md) and [threat model](prototype/ados-local/docs/THREAT_MODEL.md).

## Documentation and source

- [Architecture](docs/ARCHITECTURE.en.md): objects, responsibilities, interfaces and integration modes.
- [Implementation plan](docs/IMPLEMENTATION_PLAN.en.md) and [current status](docs/STATUS.md): completed work, the code map and the next delivery.
- [Phase 1 contract](docs/contracts/GOVERNED_PROPOSALS_PHASE1.en.md) and [implementation report](prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md): the accepted scope and its evidence.
- [Phase 2 contract](prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md) and [implementation report](prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md) (Chinese): the CSV/model scope, actual evidence and review fixes.
- [Phase 3 contract](prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.en.md) and [implementation report](prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md): native Codex integration and acceptance evidence.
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
