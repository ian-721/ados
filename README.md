# Agentic Delivery OS (ADOS)

[中文](README.zh-CN.md) · [Architecture (Chinese)](docs/ARCHITECTURE.md) · [Run the prototype](#try-governed-local-work) · [Implementation status](docs/STATUS.md)

ADOS manages continuing work delegated to AI. A person defines the goal, permitted operations and expected result. The system preserves those decisions, checks actions as work proceeds, and connects the actual output to the same delegation. The aim is to reduce repeated approvals, status tracking and recovery work, leaving people more time for decisions that need their judgment.

This repository contains **Governed Local Work v0.1**, a runnable local prototype that connects authorization, task controls, execution records, result checks and human review. Two fixed tasks exercise that path: synthetic-data analysis and a disposable code repair. The broader design extends it to real agents and scientific workflows, including support for preparing authorization suggestions and choosing useful moments for human involvement.

## Start with a research task

Consider a request to compare two sets of measurements using an agreed method, preserve the original inputs, write only to a designated directory, and deliver plots with the checks performed on them.

Once work begins, the researcher might remove one dataset, pause the task or return to it the next day. The system then needs to establish which operations remain permitted, which results still apply, whether an operation has actually stopped, and which inputs produced the final output. When these facts are scattered across conversations and tool logs, the person has to reconstruct them and explain the request again.

ADOS represents this work as a versioned delegation. Approved scope, later changes, execution facts and acceptance are recorded separately. Each action is checked against current permission; recovery starts by reconciling what has already happened. Work can proceed within the agreed boundary, while changes to that boundary and acceptance of the result remain decisions for the task owner.

The same relationship applies to software changes, image processing and materials calculations. Each domain needs its own operations and checks, while the connection between the delegation and its execution must persist.

## How the responsibilities fit together

A model or existing workflow proposes plans and actions. The authority core checks the actor, resources, inputs, method, validity period and allowance using explicit rules. The coordinator sends permitted actions to execution tools and follows their outcomes. A transactional ledger preserves authority and execution records so interrupted work can continue from an established state.

Domain rules give these records concrete meaning: which files may change, which computational methods are allowed, and what makes a result usable. Execution adapters connect to local processes, clusters or laboratory platforms. Existing schedulers, data platforms and instrument controllers retain their responsibilities; ADOS connects their observed state and evidence to the delegation.

```mermaid
flowchart TD
    Human["Task owner: approve, adjust and accept"] --> Core["Authority core and coordinator"]
    Agent["Agent or workflow: propose actions"] --> Core
    Adaptive["Adaptive delegation: suggestions and timing"] -.-> Human
    Core --> Ledger["Transactional ledger: authority and effects"]
    Core --> Domain["Domain rules and execution adapters"]
    Domain --> Backend["Local tools, clusters or laboratory platforms"]
    Backend --> Verify["Observation and result checks"]
    Verify --> Core
```

The diagram describes the overall design. The current prototype uses a local terminal and two fixed workers; real agents, remote backends and adaptive delegation are future integrations. The [architecture report](docs/ARCHITECTURE.md) explains the interfaces and implementation status in detail.

Permission may cover a bounded set of operations or bind one specific action. The former suits continuing data processing or code changes; the latter suits sending or publishing content that needs explicit review. The governance prototype implements fixed task-scope templates. A retained formal authority example separately demonstrates approval of complete email content and a simulated send.

## Adaptive delegation: preparing better decisions

Even with clear execution boundaries, understanding a task, configuring permissions and handling exceptions take attention. The proposed adaptive-delegation design helps prepare three kinds of decision:

- **Authorization suggestions.** Assemble permitted operations, resource limits and matters requiring separate approval from the current request and explicit preferences.
- **Intervention suggestions.** Prepare options and their consequences when an important choice or a potential source of rework appears.
- **Question timing.** Present related questions together where useful, while delivering required decisions in time.

This design draws on [Modeling Distinct Human Interaction in Web Agents](https://aclanthology.org/2026.findings-emnlp.2029/), which studies when users intervene in web-agent tasks. Applying that idea to authorization candidates and decision timing in ADOS remains a design hypothesis to evaluate.

Predictions produce suggestions. Effective permission still comes from explicit approval, and execution still passes deterministic checks. A prediction that someone will probably agree cannot expand a grant, hide required approval or turn a timeout into consent. Explicit preferences, observed behavior and permission for a particular task must remain distinct records. Silence does not establish that intervention was unnecessary, and permission from an earlier task does not automatically carry into a new one.

The initial approach can reuse existing events and explicit preferences, with simple rules for preparing candidates and reminders. Learned models would be considered after that baseline. Evaluation should include total time spent preparing, understanding, handling exceptions and reworking results, alongside quality and control. Adaptive delegation is currently a design, not an implemented runtime feature.

## What you can run today

| Task | Actual execution and output |
| --- | --- |
| Synthetic A/B measurement analysis | Fit a linear model to a fixed CSV; produce JSON, SVG and HTML; independently check parameter and residual relationships. |
| Disposable code repair | Create a Git repository without a remote, apply a fixed subtraction-to-addition patch, run independent tests and produce a real diff. |

Both paths use the same authority core and execution ledger. One approval covers the current scope, with each subsequent action checked against it. Work can be paused, narrowed, cancelled and resumed. A cancellation request is recorded separately from an observed exit; recovery reads existing artifacts. Results meeting the current requirements form a candidate for the task owner to accept or reject.

The current grant lasts 60 minutes and counts logical business effects. Restrictions only narrow it; resuming retains the original permission. New inputs, a different method, wider scope or continued work after expiry require a new delegation. The result page is a timestamped, read-only snapshot; control remains in the local terminal.

The prototype assumes a trusted local OS user and host, and runs fixed workers. It does not isolate hostile code under the same OS user or connect to a real laboratory or remote scheduler. Its recovery and deduplication are bounded, rather than an exactly-once guarantee for arbitrary external services. Lean checks properties of a small authority model and finite comparisons with TypeScript; execution also depends on the database, processes and domain checks. These boundaries and the recorded tests are documented in the [implemented architecture](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md) and [implementation report](prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md).

The earlier Owner-first design informs the console and result page: explain the goal, scope and consequences before pending decisions and output. The original authority model is also retained. Compiler, browser-extension and Windows Native Host source remains available for further integration, with its own environment requirements in the [prototype README](prototype/ados-local/README.md).

## Try Governed Local Work

Follow the [prototype installation instructions](prototype/ados-local/README.md#run-the-offline-prototype) for Node 22.23.1, npm 10.9.x, Git and the matching official `better-sqlite3` prebuilt binary. The terminal route runs offline; ordinary tasks require neither a model API nor Lean.

From `prototype/ados-local/`, run:

```bash
npm run governance
```

In PowerShell, use `npm.cmd run governance` if the script execution policy requires it. Choose a task, read its proposed delegation card and enter `approve` to start the described local work. The console prints the result-page path. Inspect the artifacts, then enter `accept` or `reject <reason>`.

During a task, use `pause`, `resume`, `restrict quota N` or `cancel`; the analysis task also supports `restrict B` to remove B. Pause lets the current step finish; cancellation requests termination of the controlled worker. To inspect or reopen an existing delegation:

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

`status` is read-only. `open` reconciles and displays state without starting work. Use `continue` for an eligible approved OPEN task, or `resume` for a paused task. Real approval requires an interactive local terminal.

The verification suite additionally requires Lean 4.36.0:

```bash
npm run verify:governance
```

Automated test controls are labelled `SYNTHETIC_CONTROL`. Recorded toolchains, test results and platform differences are in the [implementation report](prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md).

## Next steps

The immediate goal is to connect real requests and agent action proposals to the existing governance path. The first integration should reuse applicable compiler code and serve one real, local, reversible task. A subsequent scientific workflow can test the domain interfaces before adding a remote execution service where needed. Adaptive delegation should begin with explainable suggestion rules; actual use will determine whether a learned model helps.

The shared core should preserve the relationship between the delegation, permission, execution and acceptance. Personal and scientific applications supply their own resource meanings, operation rules, verification methods and interfaces. Existing platform permissions, data provenance and device-safety mechanisms remain integration requirements. A useful collaboration starts with one concrete task: how it runs today, where people repeatedly coordinate or intervene, how results are checked, and how the costs change after integration.

Further reading:

- [Architecture report](docs/ARCHITECTURE.md): overall design, adaptive delegation, scientific integration and development sequence.
- [Implemented architecture](prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md): current transaction, state, control and recovery semantics.
- [Source](prototype/ados-local/src): [authority core](prototype/ados-local/src/authority/governance.ts), [coordinator](prototype/ados-local/src/coordinator/governance.ts), [ledger](prototype/ados-local/src/storage/event-store.ts), [domain verification](prototype/ados-local/src/verifiers/governance-profiles.ts) and [Lean model](prototype/ados-local/formal/authority/Governance.lean).
- [Implementation status](docs/STATUS.md) and [research questions](docs/RESEARCH.md).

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
