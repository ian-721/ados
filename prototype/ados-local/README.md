# ADOS Local

[中文](README.zh-CN.md) · [Project overview](../../README.md) · [Architecture](../../docs/ARCHITECTURE.en.md) · [Current status](../../docs/STATUS.md) · [Phase 1 report](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md) · [Phase 2 report](docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md) · [Phase 3 report](docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md)

**Governed Harness v0.4** connects native Codex to the existing local governance path. Codex reads a task, proposes its registered operation and retrieves verified results through three MCP tools; ADOS keeps admission, worker execution, evidence and Owner decisions in the same coordinator and event store. The Owner completed this workflow and accepted the scientific candidate on **13 December 2026**; merge is approved. The [Phase 3 report](docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md) records the offline verification and actual experience.

**Governed Real Work v0.3** retains the CSV/DeepSeek path, with model-call records and a separate explanation turn behind a provider-neutral interface.

The retained **Governed Proposals v0.2** tasks keep permissions, delivery requirements and plans separate. Their persisted `builtin_template` proposals select finite operations; the coordinator binds each proposal to an action and tracks its effect.

Phase 1 passed Owner experience review and was merged in [PR #4](https://github.com/ian-721/ados/pull/4) on 4 December 2026. The [Phase 2 implementation report](docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md) records the first real DeepSeek run and subsequent numerical/recovery fixes. The Phase 2 candidate awaits Owner experience and acceptance. Existing v0.1–v0.3 delegations retain their original semantics and stored bindings.

## Available tasks

| Profile | Work | Deliverables and limits |
| --- | --- | --- |
| Synthetic signal analysis | Read the fixed A/B CSV and fit an OLS line with intercept. | JSON, SVG and HTML, checked independently. Up to two logical effects, one per selected resource. |
| Disposable Git repair | Create a local Git fixture, apply a fixed subtraction-to-addition patch and run positive, negative and zero tests. | Repaired source, actual diff and independent test records. One logical effect; the fixture has no remote and uses isolated Git configuration. |
| Real CSV calibration · menu 6 | Snapshot a selected CSV; obtain a DeepSeek proposal; run a fixed OLS fit and return verified results for explanation. | Numerical JSON, row residuals, plots, HTML, execution/verification records and a separate model explanation. One scientific effect; at most four model-send attempts. |
| Native Codex calibration · menu 7 | Receive a native tool proposal for the public Norris data, execute the existing OLS worker and return independently verified results. | Five scientific artifacts and a deterministic result receipt. One scientific effect; Codex manages its own model session. |

Business permission lasts **60 minutes** from approval. The menu-6 task also has a model-use expiry shown on its card. Each subsequent operation passes current admission. Restrictions narrow the permission or lower the effect-count ceiling. Resume uses the original scope, expiry and consumption. The allowance measures logical business effects, rather than money or CPU time.

The runtime assumes a trusted local OS user and host. Workers receive fixed requests without an Owner terminal or governance database handle. Same-user malicious code is outside this process boundary. The offline templates use fixed inputs and methods. Calibration fixes the input snapshot and method. Menu 6 also fixes its model binding; menu 7 uses Codex’s own account and provider.

## Run the offline prototype

Use **Node 22.23.1**, **npm 10.9.8** and Git. The coordinator checks the exact Node version. Install the matching official prebuilt binary for **better-sqlite3 12.11.1**, the only native addon. This setup uses the pinned dependency files and a prebuilt binary; local native compilation is outside the supported installation path.

From this directory on Linux:

```bash
npm ci --ignore-scripts
cd node_modules/better-sqlite3
node ../prebuild-install/bin.js
cd ../..
npm run governance
```

In PowerShell:

```powershell
npm.cmd ci --ignore-scripts
Push-Location node_modules/better-sqlite3
node ../prebuild-install/bin.js
Pop-Location
npm.cmd run governance
```

Run each command after the previous one succeeds. `npm ci --ignore-scripts` skips dependency installation hooks; the separate `prebuild-install` command has no compilation fallback. If the official prebuilt binary is unavailable, stop installation and retain `package.json`, `package-lock.json` and `.node-version`.

Use a fresh checkout with its own `.ados-local/` directory. Keep other installations' databases, device keys and approvals in their original locations. Offline tasks and existing-result inspection need no API key. Executing menu **6** requires `DEEPSEEK_API_KEY` in the local process environment. Menu **7** requires an installed Codex CLI and opens a temporary loopback MCP connection inside the ADOS process. Ordinary task execution needs no Lean, browser extension, Native Host registration or separate server. The console uses Chinese labels; the command tokens documented here are unchanged.

### New v0.4: calibration through native Codex

Use the same `npm run governance` entry and an installed Codex CLI with its existing account, model and provider.

1. Choose **7: 通过 Codex 使用公开 Norris 校准任务**. Review the fixed public input, one OLS operation, five scientific artifacts and 60-minute permission.
2. Choose **批准所示任务并打开 Codex 连接**. This opens the temporary MCP interface and displays a command; it does not start a model request or worker.
3. Keep ADOS open. In another terminal, run the exact generated `codex -C "..."` command and handle Codex’s project-trust and tool-approval prompts. Ask: “Use the connected ADOS task to complete calibration, read the verified results, and explain the fit and its limitations.”
4. Codex uses `ados_get_task`, `ados_submit_proposal` and `ados_read_result`. ADOS checks the proposed operation, runs the existing worker once and independently verifies its outputs.
5. Return to ADOS, press Enter to refresh, use `report` to view the artifacts, then choose `accept` or `reject`. Use `q` for orderly closure.

The scientific candidate contains `analysis.json`, `residuals.csv`, `fit.svg`, `residuals.svg` and `report.html`, with execution and verification records. Codex’s explanation remains in its conversation. `pause` closes new ADOS admission while a running worker may finish; Codex’s own session and permissions remain with Codex. `connect` displays the connection command. `continue` resumes a specifically saved source or undispatched intent after current checks.

The Owner accepted this workflow on 13 December 2026. See the [Phase 3 contract](docs/GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.en.md) and [implementation report](docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md) for its exact scope and evidence.

### New v0.3: real CSV calibration with DeepSeek

After the setup above, use the same `npm run governance` command (`npm.cmd run governance` in PowerShell). The installed configuration uses `deepseek-flash` at `https://api.deepseek.com/chat/completions`. Load the existing `DEEPSEEK_API_KEY` into the process environment before approving a live task; it is read by the transport, not supplied in the task description. `DEEPSEEK_MODEL` and `DEEPSEEK_BASE_URL` are optional and must match the adopted [DeepSeek configuration](src/application/model-configuration.ts).

1. Select **6: 真实测量数据校准**. Enter a CSV path or press Enter for the bundled public NIST Norris data. Enter the analysis request or accept the displayed default.
2. Review the task card: input summary, OLS method, output directory, model recipient, permitted disclosure, attempt limit and expiry. Preparation creates a local snapshot and sends nothing.
3. Choose **批准所示任务与模型披露并开始** or enter `approve`. The first model response proposes the permitted operation. ADOS checks admission, runs one local worker, verifies its outputs and asks the model to explain the verified results.
4. Use `report` to inspect the candidate, then explicitly `accept` or `reject`. Viewing results does not make another model request or accept the task.

The profile accepts a UTF-8 CSV headed exactly `x,y`, with 3–10,000 finite observations, at most 1 MiB and values within ±1e9. It preserves all observations and leaves the selected source file unchanged. See the [Phase 2 contract](docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md) for the complete input and numerical rules.

Normal completion uses **two model requests and one scientific effect**. The task permits at most four model-send attempts, with no automatic retry or model switch. The model receives the user's request, column meanings and units, format/range summaries and verified result facts. The full CSV and local paths are not included in that context. A complete candidate contains `analysis.json`, `residuals.csv`, `fit.svg`, `residuals.svg`, `report.html`, execution and independent verification records, plus a separately labelled model explanation.

`pause` closes new model sends and business admission; `cancel` also requests termination of a running worker. An explicitly continued failed explanation reuses the successful OLS result. A send with an unknown outcome stops the model loop and retains its attempt count. Input or model changes require a new task and approval. The common commands are `approve`, `pause`, `resume`, `continue`, `cancel`, `inspect`, `report`, `accept`, `reject`, `new`, `list`, `menu` and `quit`; the v0.2 change commands below apply to the template tasks.

The [Phase 2 report](docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md) identifies the real DeepSeek run, later offline review fixes and their exact builds. Its original live task keeps its stored binding; new tasks use the installed build. Another provider has not been verified live.

### New v0.2: choose what to receive

Menu **1** starts signal analysis: **1 = A**, **2 = B**, **3 = A and B**. Menu **2** proposes the fixed software repair. The initial delivery selection supplies separate copies for requirements, plan and requested permission; later changes affect each independently. Signal quota remains **2** when only A is selected.

To set those objects independently, choose **a** at the signal goal prompt or **调整／高级设置** on an unapproved card:

1. **Permission:** resources whose operations may be performed, for example `A,B`.
2. **Requirements:** resources whose verified artifacts must be delivered, for example `A`.
3. **Plan:** operations to propose in order, for example `A`; use `-` for an empty plan.

Enter selects the displayed configuration default. Invalid input repeats the current question and retains earlier choices. `back` abandons unconfirmed input; `q` exits. Read the task card, then choose **批准并开始** or enter `approve` to start its current plan. Viewing, returning or accepting a default leaves approval pending. Adjusting an unapproved draft creates another unapproved draft and retains the previous one.

The task view shows delivery coverage, execution, acceptance and any blockers. `inspect` opens the full detail. Numbered actions refer to the displayed state: a background update invalidates old menu numbers, and Enter displays the current choices. `new`, `list` and `menu` close new business, wait for current observation and release the coordinator before navigating within the program.

EOF, Ctrl-C and `quit` begin orderly shutdown, including while a report opener is pending. Already admitted work may finish observation; queued input cannot launch another task. Leaving an approved, unaccepted task pauses new business. Acceptance always requires the separate `accept` decision.

| v0.2 command | Effect |
| --- | --- |
| `approve` | Approve the displayed task and start its current plan. |
| `continue` | Advance an approved OPEN task after current admission checks. |
| `restrict B` | Preview a permission restriction that prevents new B fits while retaining B requirements and history. |
| `restrict quota N` | Preview a lower logical-effect limit; existing consumption remains. |
| `require A` / `require A,B` | Preview changed delivery requirements, keeping permission and plan. In-flight actions continue under their existing controls. |
| `change A` | Preview an atomic change to require only A and intersect permission with A. Plan, history, consumption and cancellation obligations remain. |
| `plan A` / `plan A,B` / `plan -` | Preview an ordered plan revision with unchanged permission and requirements. |
| `confirm` / `discard` | Apply or discard the exact preview. A stale preview is rejected. After applying a change, use `continue` to advance. |
| `pause` / `resume` | Close new admission / recheck and resume within the original permission. |
| `cancel` | Close the task and request termination of its worker; show the exit observation separately. |
| `inspect` | Print full state and write a read-only HTML snapshot. |
| `report` / 查看成果 | Open the current task's generated HTML. If opening fails, show the path and retain the CLI session. |
| `new` / `list` / `menu` | Start a task, select an existing one, or return to the main menu after closing the current coordinator. |
| `accept` / `reject <reason>` | Decide the current candidate after artifact readback. Missing deliverables or unresolved execution obligations prevent acceptance. |
| `quit` / Ctrl-C / EOF | Close the session in order. |

Bare `change`, `require`, `plan` and `restrict quota` prompt for parameters before presenting a preview. `inspect` within that preview shows the saved decision. A paused task requires **恢复原许可并重新检查** or `resume`; `continue` applies to an OPEN task.

A missing requirement without execution permission remains visible. Suitable historical results can satisfy a requirement after further execution has been restricted, provided their input, method, artifacts and verification still match. Both A and B operations read and validate the entire ten-row CSV. `restrict B` restricts fitting B, not access to its rows.

The result page shows delivery coverage and actual results first, followed by permission, requirements and plan. Chart, values, repair, diff and test links identify the artifacts by purpose. Sources, limits and technical identities can be expanded. After acceptance, the task is closed for business and remains available for review. If an accepted artifact later fails verification, the page retains the acceptance history and displays the current failure.

### Experience S1–S3 in the same console

Start each scenario as a fresh menu-1 task with **a** for advanced configuration. S3 starts independently of S2. The workers perform real local computations on fixed synthetic input; automatic test controls are labelled `SYNTHETIC_CONTROL`, while explicit terminal choices use the local Owner channel.

| Scenario | Permission / requirements / plan | Steps and expected result |
| --- | --- | --- |
| S1 | `A,B` / `A` / `A` | `approve`; A runs once, its three artifacts pass verification and cover the task. B is absent from both execution and missing-delivery lists. Inspect the result page. |
| S2 | `A,B` / `A,B` / `A` | Approve and wait for A. Run `restrict B`, review, then `confirm`. B remains missing. Apply `plan A,B`, then `continue`: the B proposal is refused and the task remains incomplete. |
| S3 | `A,B` / `A,B` / `A` | Approve and wait for A. Run `change A`, review, then `confirm`. Permission and requirements change together, and the existing A result covers the revised task. Prior effects and consumption remain recorded. |

After inspecting a complete candidate, the task owner can accept or reject it. The [Phase 1 report](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md) records both automated evidence and actual Owner experience.

### Retained v0.1: approve, control and inspect

Menu **4** creates the v0.1 signal template; **5** creates its software template. Existing v0.1 records use their original command semantics. Approval starts the work described on the card, including preparation of the disposable software fixture.

The common commands are `approve`, `continue`, `pause`, `resume`, `restrict quota N`, `cancel`, `inspect`, `accept`, `reject <reason>` and `quit`. **The meaning of `restrict B` differs:** v0.1 removes B from the scope and new candidate, blocks unsent B, requests termination of running B, and retains completed B as history. In v0.2 it restricts permission while leaving delivery requirements unchanged.

Both stdin and stdout must be interactive TTYs for real Owner controls. A stale revision or card digest causes a refresh so the user can decide against the current card. The HTML page is a timestamped snapshot; `inspect` generates the latest version. Its controls remain in the terminal.

### Open an existing delegation

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

Use `npm.cmd` in PowerShell as needed. `status` checks and reads the existing store without business changes or migration. SQLite may create WAL/SHM locking sidecars when opening a WAL store read-only; ledger and projection contents remain unchanged.

For v0.3 and v0.4, `open` first displays read-only history without taking a writer lease or rechecking artifacts. Selecting **进入当前任务操作** then acquires the lease and reconciles evidence without starting work. The retained v0.1/v0.2 `open` path acquires the lease and reconciles on entry. V0.3 advancement requires explicit `continue` for an eligible OPEN task or `resume` for a paused one. In v0.4, `resume` restores the original permission without dispatching; `continue` explicitly advances saved work. Menu **3** provides these paths for real Owner tasks; synthetic test records stay outside that list.

If admission committed but first dispatch was blocked or interrupted, **尝试恢复未派发动作（重新检查）** retries the first dispatch of the original `INTENT_RECORDED` effect after checking current authority. It preserves the effect identity and its reserved quota. A paused task uses **恢复原许可并重新检查**. Reopening and submitting a duplicate proposal only recognize existing records. `DISPATCHING`, `RUNNING` and `UNKNOWN` effects are excluded from this first-dispatch recovery path.

For v0.3, a proposal source committed before an interruption is reused on explicit continuation, with its original model call and timestamp. A completed scientific result is also reused when only the explanation remains. Opening alone performs neither model sends nor worker dispatch.

Expired permission, changed inputs or changed methods require a new delegation. Tasks also pin their implementation identities. Continue an older task with its original compatible build rather than changing its stored binding.

### Files and recovery

V0.1–v0.3 tasks use `.ados-local/governance-v1/`. Menu-7 v0.4 tasks use `.ados-local/governance-phase3/`. Both use the same storage implementation:

| Path | Purpose |
| --- | --- |
| `state.sqlite` | Events, projections, leases and effect identities. |
| `inputs/` | Content-bound CSV snapshots for v0.3/v0.4 tasks. |
| `model-evidence/` | V0.3 prepared requests and complete responses or recorded response prefixes. |
| `connections/` | V0.4 temporary Codex project configuration; unchanged generated configuration is removed when the connection closes. |
| `runs/` | Per-task/effect worker outputs, receipts and verification artifacts. |
| `views/` | Generated read-only HTML snapshots. |
| `scenario-results.json` | Derived index produced by the synthetic scenario suite. |

The physical format is `governance-store/v0.1`, initialized by `0007_governance_v1.sql`. v0.1–v0.4 records use these tables; their explicit record/event versions determine the semantics. Phases 1–3 add no SQL migration. An unmarked or unrelated database is rejected with `STORE_KIND_MISMATCH`; an interrupted initial creation before the marker commits can also produce that error.

The current program dispatches v1–v4 explicitly and rejects unknown versions. Older builds reject record versions they do not support. Preserve complete ledgers and artifacts, and use a compatible backup with the original build when recovering old tasks. Database restoration leaves any already-performed effects in the outside world unchanged.

Recovery recognizes completed effects from their bound receipts and independently checked artifacts. Missing or conflicting evidence stays unresolved or failed. SQLite commits and OS process creation are separate operations, and historical process IDs alone are insufficient to establish or terminate an orphaned worker. The [runtime architecture](docs/GOVERNANCE_ARCHITECTURE_V0.1.md) describes those transaction and observation boundaries.

## Verify the governance implementation

Install **Lean 4.36.0** alongside the runtime dependencies. The runner checks `ADOS_AUTHORITY_LAKE`, the documented local Windows toolchain, then `lake` on PATH. It requires the exact version and uses no third-party Lean libraries. See [formal toolchain setup](src/authority/README.md#run).

```bash
npm run verify:governance
```

This entry runs TypeScript typechecking and build, offline Node tests, executable TypeScript/Lean comparisons, extension tests, nine protocol snapshot checks and synthetic-control scenarios with real artifacts. Ordinary governance tasks do not invoke Lean.

The [Phase 3 report](docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md) records the native Codex implementation, call-identity fix, actual Owner acceptance and verification scope: 384 Windows main tests and 24 affected Linux tests, with the separate independent review run identified. The [Phase 2 report](docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md) records the CSV/model implementation, live evidence and review fixes. The [Phase 1 report](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md) preserves its tested revisions and accepted experience; earlier Windows and Linux checks remain in the [v0.1 report](docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md). Each report identifies its builds and actual verification scope. The ordinary test entry uses offline model fixtures and makes no paid model calls.

Formal proofs cover the stated sequential authority models. Shared executable scenarios compare selected TypeScript and Lean behaviors. Storage, process handling and scientific results have separate tests and checks. Cancellation tests use labelled `INJECTED_CHECKPOINT_WAIT` barriers to make short-worker races observable.

## Source map

| Source | Responsibility |
| --- | --- |
| [Authority](src/authority/governance.ts), [wire parsing](src/authority/wire.ts) | Current-authority checks, exact effect recognition and strict JSON parsing. |
| [Coordinator](src/coordinator/governance.ts) | Input/implementation bindings, governed model calls, worker dispatch, observation, recovery and candidates. |
| [Application port](src/application/governed-task.ts), [Owner context](src/application/owner-context.ts) | Task preparation, read-only inspection and authenticated, version-bound decisions. |
| [Model interface](src/cognition/provider.ts), [DeepSeek adapter](src/cognition/providers/deepseek.ts), [transport](src/cognition/transport.ts) | Bounded context encoding, controlled sends, response evidence and strict proposal parsing. |
| [EventStore](src/storage/event-store.ts), [v1 reducer](src/governance/storage-reducer.ts), [v2 reducer](src/governance/v2-reducer.ts), [v3 reducer](src/governance/v3-reducer.ts) | Durable events, transactional admission, projections, quota, receipts and fencing. |
| [v2 types](src/governance/v2-types.ts), [coverage](src/governance/v2-coverage.ts), [version dispatcher](src/governance/version-dispatcher.ts) | Independent plan, permission and requirement semantics, with version-specific replay. |
| [Console](src/governance/console.ts), [v2 view](src/governance/v2-view.ts), [v2 report](src/evidence/governance-v2-report.ts) | Owner interaction and the shared result projection. |
| [Profiles](src/profiles/governance-profiles.ts), [worker](src/profiles/governance-worker.ts), [verifier](src/verifiers/governance-profiles.ts) | Retained fixed tasks and artifact checks. |
| [Calibration preparation](src/compiler/calibration-task.ts), [profile](src/profiles/calibration/index.ts), [verifier](src/verifiers/calibration.ts) | CSV snapshots, OLS artifacts and independent numerical verification. |
| [Lean model](formal/authority/Governance.lean), [executable](formal/authority/GovernanceMain.lean) | Formal policy and independently executed shared scenarios. |
| `src/compiler`, `src/capture`, `src/intake` | Earlier selected-turn capture, model-output validation, Delivery Cards and durable intake. |
| `src/safety/slice4`, `src/resolver`, earlier coordinator/adapters | Earlier identity, scope, project bindings and Forge reconciliation. |
| `browser-extension`, `native-host`, `scripts` | Chrome side panel, Native Messaging and Windows registration. |

## Formal authority example

The [authority example](src/authority/README.md) contains an in-memory draft/send simulator, exact email-content grants, Lean proofs and shared scenarios. It illustrates single-use permission, expiry, revocation and recovery. Run `npm run verify:authority` for its checks or `npm run demo:authority` for the offline demonstration. The governance runtime reuses strict JSON parsing and has its own policy module.

## Earlier integration experiments

The repository retains the original compiler, browser extension, Windows Native Host and Forge adapters for further work. Their installation and live-provider requirements are separate from the governance quickstart.

The [historical review](review/OWNER_REVIEW.md) records the earlier candidate `75f5c44a5aa2cd894bd6c62c2efab547255f136d`, accepted on 25 October 2026. Its dependency review included the transitive `fast-uri` update from 3.1.5 to 3.1.9. Historical results remain attached to that candidate and environment.

### Offline demonstrations and fixtures

`demo:walking-skeleton` exercises real SQLite transitions and verifier processes with a fake executor, then simulates T4 acceptance. Its [recorded output](docs/OWNER_DEMO.md) and `.ados-local/evidence/` artifacts belong to that synthetic scenario. Other retained offline demos cover duplicates, crash recovery, forged approval, false completion, cancellation, scope and transition violations, storage integrity, rebuild and backup/restore.

`fixtures/public-bindings.json` provides synthetic capture, candidate, request and card records with reproducible digests. Tests rebuild those bindings. `fixture.invalid/...` and synthetic Git-style revisions identify fixture data. The earlier `-public.1` bindings distinguish the public fixture from private installations. The historical Forge route requires its exact private fixture repository; the current software profile instead creates a local repository without a remote.

Nine protocol snapshots retain their original Git blob identities. Their manifest hashes use CRLF checkout bytes, preserved by `.gitattributes`; distribution archives must retain those line endings. The package excludes runtime databases, credentials, device secrets, private history and real approval records.

### Windows and live-provider setup

| Retained route | Required environment |
| --- | --- |
| Native Host | Windows x64, Node 22.23.1, Chrome Native Messaging and `HKCU` Registry64. Registration rejects administrator execution, collisions and layout drift. |
| Public Native Host fixture | Exact path `C:\ADOS-Public-Fixture\prototype\ados-local`, pinned `fixtures/public-native-host-manifest.json` and launcher bytes, with its own extension key/origin and host name. |
| Later Codex compiler/executor | Exact `codex-cli 0.147.0-alpha.1.2` binary/version gate. |
| Earlier Codex path | Exact `codex-cli 0.146.0-alpha.9.2` binary/version gate. |

`native:slice3a-register` writes the current user's registry and requires that fixed Windows layout; `native:slice3a-unregister` removes it. Use these only when working on the Native Host integration.

`demo:gate0a`, `demo:gate0a-card`, `demo:gate0b`, `demo:slice2*`, `demo:slice3b-dispatch/resume`, `demo:slice4-safety-card` and the historical `reports` command require their original live environment and evidence. Some perform authorized Git/GitHub writes. `demo:gate0s` and `verify:storage` retain a Windows binary gate. The governance checks do not exercise these live paths; their available source and historical evidence are documented separately in the [threat model](docs/THREAT_MODEL.md).

## License

Project code and documentation use [Apache-2.0](../../LICENSE). Dependencies and linked publications retain their own licenses. The source distribution excludes dependency binaries and private records. `package.json` retains `private: true` to prevent accidental npm publication.
