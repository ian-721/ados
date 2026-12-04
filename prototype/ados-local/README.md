# ADOS Local — governance and prototype source

Phase 2 adds **real measurement calibration (menu 6)** to the same `npm.cmd run governance` entrance. It prepares a content-bound CSV snapshot without network access, then requires an explicit task-card approval for one OLS effect and up to four bounded model attempts. The provider interface is neutral; the adopted live configuration is the existing official DeepSeek service. Exact verification and live results are recorded only in the [Phase 2 implementation report](docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md). Owner experience acceptance remains pending.

From `I:\ados-p2\prototype\ados-local`, run `npm.cmd run governance`, select **6**, and press Enter for the supplied Norris CSV and request. Inspect the disclosure card, then explicitly approve. The normal path makes two model calls and produces analysis, residuals, charts, an independently checked report, and a separately labelled model explanation. `DEEPSEEK_API_KEY` must already be set locally; never paste credentials into the console task text. Viewing a result does not accept it. Old task bindings remain unchanged; use their original fixed build to continue them.

[中文](README.zh-CN.md) · [ADOS overview](../../README.md) · [Current status](../../docs/STATUS.md) · [Implemented architecture](docs/GOVERNANCE_ARCHITECTURE_V0.1.md) · [Implementation report](docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md)

[Phase 1 implementation report](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md) records the actual checks, evidence and Owner acceptance; the v0.1 report above is historical.

**Governed Proposals v0.2 is the Owner-accepted Phase 1 implementation in the same local governance entry.** It separates capabilities, permissions, delivery requirements and plans, and routes `builtin_template` proposals through the existing deterministic admission, SQLite ledger, real workers and independent verifiers. Existing v0.1 delegations retain their original meaning. The Owner completed real local experience acceptance and authorized PR #4 to merge on 4 December 2026; see report section 11. Automated controls remain visibly labelled `SYNTHETIC_CONTROL`; they do not accept work on the Owner's behalf. No real model or Agent integration is claimed.

This directory also preserves the earlier ADOS Local compiler, browser extension, Windows Native Host, execution/Forge adapters, tests and nine pinned protocol snapshots. Those routes have their own fixed environment and evidence boundaries. New terminal-governance checks do not establish live Chrome, Codex or Forge integration.

Private Git history, real task/approval records, device secrets, credentials and runtime databases are excluded from the source distribution. The original publication and dependency review are retained as [historical evidence](review/OWNER_REVIEW.md); current governance results belong in the implementation report.

## What the current route does

| Profile | Actual work | Scope and limits |
| --- | --- | --- |
| Synthetic signal analysis | Read the fixed A/B CSV, compute OLS with intercept, write JSON/SVG/HTML, and independently check parameters and residuals. | Up to two logical effects, one per selected resource. Real computation on synthetic data; no model, remote cluster or instrument. |
| Disposable Git repair | Create a local Git fixture after approval, apply one fixed subtraction-to-addition patch, run independent positive/negative/zero tests, and produce a real diff. | One logical effect; no remote, inherited Git hooks/configuration, arbitrary generated patch or production repository. |

One approval grants the displayed fixed scope for **60 minutes**. The Coordinator checks each action against current authority; the next permitted step does not require another approval. Restrictions can remove scope or lower the effect-count limit. Resume cannot extend expiry, restore consumed quota, enlarge the mandate or revive a cancelled delegation.

The quota counts **logical business effects**, not money, CPU time or an OS resource cap. An artifact can pass independent checks and become a candidate while acceptance remains pending. Neither a worker's output nor a green test result is an Owner decision.

The current trust boundary is a trusted local OS user and host. Workers receive fixed requests and no Owner terminal or governance database handle. This is not an OS sandbox against arbitrary code running as the same user. General IAM, open-ended model agents, semantic permission compilation and remote execution adapters are not implemented in this route.

## Run the offline prototype

Use **Node 22.23.1**, npm **10.9.x**, and Git. The Coordinator checks the exact Node version. `better-sqlite3@12.11.1` is the only native addon: install its matching official prebuilt binary, and stop if none is available. Do not replace it with a local `node-gyp` build or change the pinned dependency files to bypass installation.

From this directory on Linux:

```bash
npm ci --ignore-scripts
cd node_modules/better-sqlite3
node ../prebuild-install/bin.js
cd ../..
npm run governance
```

Or in PowerShell:

```powershell
npm.cmd ci --ignore-scripts
Push-Location node_modules/better-sqlite3
node ../prebuild-install/bin.js
Pop-Location
npm.cmd run governance
```

Run each command only after the previous one succeeds. The separate `prebuild-install` invocation has no native-compilation fallback. `npm ci --ignore-scripts` avoids dependency install hooks. Keep `package.json`, `package-lock.json` and `.node-version` unchanged. Phase 2 validation uses npm 10.9.8 exactly.

Use a fresh checkout and new `.ados-local/` data. Never copy a private installation's database, device key or approval records. No Native Host registration, API key, model, browser extension or server is required by the governance command. The actual console is currently Chinese; the command tokens below are the same in both README languages.

### New v0.2: choose what to receive

Run `npm.cmd run governance` in PowerShell (or `npm run governance` on Linux). Menu **1** offers **1 = A**, **2 = B**, **3 = A and B**. Menu **2** directly proposes the single fixed software repair. The normal draft uses separate copies of the selected deliveries for requirements, plan and requested permission; later changes remain independent. Signal quota stays **2**, even when only A is selected.

For independent configuration, select **a** at the signal goal prompt, or **调整／高级设置** on the unapproved card. The console separately asks for:

1. **Permission**: resources whose operations may be newly performed, such as `A,B`.
2. **Requirements**: resources whose verified artifacts must be delivered, such as `A`.
3. **Plan**: the ordered operations to propose, such as `A`; use `-` for an empty plan.

Enter selects only the displayed configuration default. Invalid choices retry the same field without losing earlier selections. `back` abandons unconfirmed input, and `q` exits. Read the complete authorization card and explicitly choose **批准并开始** or `approve`. No empty input, default, return or report viewing approves or accepts anything. Approval grants the displayed bounded permission for 60 minutes and starts only the current plan. Allowed operations absent from the plan are never filled in automatically. Adjusting an unapproved draft leaves that old draft intact and creates a new unapproved draft.

Daily updates show delivery, execution, acceptance and blockers; `inspect` shows full details. Numbered task actions are bound to the displayed snapshot. A stale menu refreshes without executing the old number. After a background update, press Enter to show the current actions. `new`, `list` and `menu` remain in the same program; they close new business, wait for the current observation and release the old coordinator. They never accept the old candidate. Only `q` / `quit`, Ctrl-C or EOF exits to the shell.

EOF and Ctrl-C start orderly shutdown immediately, even while opening a report. Already admitted work may finish observation; queued input cannot start another task. Leaving an approved, unaccepted task pauses new business even when a candidate already exists. An original intent that has never been dispatched has a visible “尝试恢复未派发动作（重新检查）” action; a paused task offers “恢复原许可并重新检查”. These are explicit attempts using the existing guards, not permission to retry running or unknown effects; opening alone never dispatches.

| v0.2 command | Effect |
| --- | --- |
| `approve` / `continue` | Approve and start the current plan / advance an already approved OPEN delegation. Every proposal still passes current admission. |
| `restrict B` | Preview `RESTRICT_PERMISSION`: prohibit new B fitting while preserving the B requirement and all history. |
| `restrict quota N` | Preview a lower logical-effect limit; prior consumption remains. |
| `require A` or `require A,B` | Preview `REVISE_REQUIREMENTS`; permission and plan remain unchanged. Legal in-flight actions are not automatically cancelled. |
| `change A` | Preview `APPLY_CHANGE`: require A only and intersect the current permission with A, atomically. Plan remains unchanged. History, quota consumption and cancellation obligations remain. |
| `plan A`, `plan A,B` or `plan -` | Preview an ordered plan revision; neither permission nor requirements change. |
| `confirm` / `discard` | Apply the exact displayed change / discard it. A stale preview is rejected. Confirming a change does not start work; use `continue` when ready. |
| `pause` / `resume` / `cancel` | Preserve the existing conservative stop/resume behavior; cancellation requests and actual exit observations are shown separately. |
| `inspect` | Print the current separated state and write a read-only HTML snapshot from the same view. |
| `report` / 查看成果 | Open only the current task's generated managed HTML. It is read-only; failure prints the full path and keeps the CLI available. No arbitrary path or URL is accepted. |
| `new` / `list` / `menu` | Start another task, select an existing task by number, or return to the main menu after orderly closing the current task. |
| `accept` / `reject <reason>` | Decide the current candidate after artifact readback; no candidate is available while required coverage or execution obligations are unresolved. |
| `quit` / Ctrl-C | Orderly pause and close; never accepts a candidate. |

Permission and requirements can differ. A missing requirement with no current execution permission is a visible blocked state. A legal historical B result can still cover B after new B fitting is prohibited, provided its exact input, method, artifacts and verifier remain valid. A/B share one CSV: the parser reads and checks all ten rows. Prohibiting new B fitting does **not** mean that B rows are not read.

Bare `change`, `require`, `plan` and `restrict quota` guide parameter selection before creating a preview. `inspect` within a change preview shows the full saved decision; `confirm` applies that exact object. A paused task needs explicit **恢复原许可并重新检查** / `resume`; `continue` does not resume it implicitly.

The static page puts current delivery and real results first, with purpose-labelled chart, values, repair, diff and test links. Permission, requirements and plan remain separate. Limits, sources, history and technical identities are expandable. Valid acceptance closes the business and offers viewing or a new task, while invalidated accepted artifacts still show historical acceptance and current failure. Software pages show their own fixture/test boundary instead of signal CSV text.

### Experience S1–S3 in the same console

Each scenario starts a fresh menu-1 delegation using **a** for advanced configuration. These are real local computations on fixed synthetic data. Your explicit TTY choices create real Owner controls; automated scenario evidence remains separately labelled synthetic. S3 is independent, never the S2 task after restriction.

| Scenario | Initial selections: permission / requirements / plan | Steps and expected result |
| --- | --- | --- |
| S1 | `A,B` / `A` / `A` | Enter `approve`. A runs once, its three actual artifacts pass the original verifier, and a candidate covers A. B is neither run nor reported missing. Use `inspect` and open the printed result page. |
| S2 | `A,B` / `A,B` / `A` | Enter `approve` and wait for A. Enter `restrict B`, inspect the complete permission-only difference, then `confirm`. B stays required and missing. Enter `plan A,B`, `confirm`, then `continue`: the new B proposal is refused and no complete candidate is formed. |
| S3 | `A,B` / `A,B` / `A` | Enter `approve` and wait for A. Enter `change A`, inspect the complete joint difference, then `confirm`. Requirements and permission change in one transaction; A can cover the new requirements. All prior effects and consumed quota remain visible. |

`accept` is optional and belongs to the real Owner after inspecting the current task candidate. Acceptance of the Phase 1 implementation does not approve or accept future tasks; engineering tests do not supply an Owner decision.

### Retained v0.1: approve, control and inspect

Choose **4** for the old signal template or **5** for the old fixed software-repair template. Existing v0.1 records also keep this command interpretation when opened. Read the displayed goal, input identities, allowed scope, limits and starting consequences. Enter `approve` to record the decision and start the described local work. Before approval, no business worker or disposable software fixture is created.

| Command | Effect |
| --- | --- |
| `approve` | Approve the current displayed template and start work. |
| `continue` | Advance an already approved OPEN delegation under its still-valid grant. |
| `pause` | Close new business admission; the current admitted step may finish. |
| `resume` | Recheck a paused delegation and continue within its remaining authority. |
| `restrict B` | Remove B from the signal task. Unsent B is blocked, running B is asked to stop, completed B remains historical and is excluded from the new candidate. |
| `restrict quota N` | Lower the logical-effect limit; already consumed effects are not refunded. |
| `cancel` | Close business authority and request termination of the owned worker. The view reports actual exit or unresolved state separately. |
| `inspect` | Refresh the current state and generate the result snapshot. |
| `accept` | Recheck artifacts and accept the displayed current candidate. |
| `reject <reason>` | Record a separate rejection decision without authorizing a rerun or larger task. |
| `quit` / Ctrl-C | Stop further launches and orderly pause unfinished approved work; wait for admitted work as required. Closing never accepts a candidate. |

Real control requires both stdin and stdout to be a TTY. There is no `--yes` switch or environment-variable approval. A stale displayed revision or digest is refreshed without applying the requested decision; read the new card and make a fresh explicit decision.

The console prints the actual HTML snapshot path. Open that file to review the numerical results, charts, repaired source or diff. It is a timestamped read-only snapshot with no controls, background refresh or web server. `inspect` produces an updated snapshot; a previously saved page can be stale.

Normal fixed fits are short. Automated cancellation scenarios use explicitly labelled `INJECTED_CHECKPOINT_WAIT` barriers to expose race conditions; they do not demonstrate natural long-running workload or measured attention savings.

### Open an existing delegation

From this directory:

```bash
npm run governance -- status <delegation-id> --json
npm run governance -- open <delegation-id>
```

Use `npm.cmd` in PowerShell when needed. `status` verifies and reads the existing store without business changes or migration. SQLite may create WAL/SHM locking sidecars while opening an existing WAL store read-only; ledger/projection content is not changed.

`open` acquires the writer lease, reconciles available evidence and displays the state. It does **not** start, approve or resume work. Use `continue` for an eligible OPEN task, or `resume` for a paused task. The menu's option 3 offers the same recovery path for real Owner delegations. Synthetic verification records are inspection evidence and are excluded from that menu.

If admission committed but first dispatch was blocked or interrupted, explicit continuation can dispatch the original `INTENT_RECORDED` effect after current checks pass. It retains the original effect and reserved quota. Reopening or submitting the same proposal source only recognizes the stored fact; it does not start a worker. Effects that may already have started (`DISPATCHING`, `RUNNING`, `UNKNOWN`) are never resent through this path.

An expired grant, changed input or changed method requires a new delegation. Existing tasks also pin implementation identities; updating a worker or verifier does not silently migrate a previously approved task.

### Files and recovery boundaries

The governance route uses one fixed runtime root:

| Path beneath `.ados-local/governance-v1/` | Purpose |
| --- | --- |
| `state.sqlite` | Governance events, current projections, leases and effect identities. |
| `runs/` | Per-delegation/effect worker outputs, receipts and profile verification artifacts. |
| `views/` | Derived read-only HTML snapshots. |
| `scenario-results.json` | Generated only by the synthetic scenario suite; a derived evidence index, not another state authority. |

The store explicitly opts into migration `0007_governance_v1.sql` and the `governance-store/v0.1` physical-format marker. Both v0.1 and v0.2 objects and events use this same ledger and projection tables; Phase 1 adds no SQL migration. Older migrations and stores are not relabelled or silently migrated into governance. An existing unmarked/legacy database is rejected with `STORE_KIND_MISMATCH`. A fresh initialization interrupted before the marker is committed can also fail closed with that error on reopening.

New code dispatches v1/v2 events explicitly and rejects unknown versions. Old code does not support v2 data: do not point an older build at a mixed ledger and assume downgrade compatibility. Preserve the complete new ledger and artifacts; use a compatible backup and the original pinned build for old tasks. Restoring a database cannot undo effects that already happened. Existing task bindings are never silently repinned.

Recovery can recognize a completed logical effect from a bound receipt plus independent artifact verification without launching it again. Missing or conflicting evidence remains unresolved or failed. A receipt does not prove an old cross-host process has exited, and this version does not safely terminate arbitrary orphan processes from historical PIDs. SQLite commits and OS worker creation are separate operations. See [transaction and recovery semantics](docs/GOVERNANCE_ARCHITECTURE_V0.1.md).

## Verify the governance implementation

Install the exact **Lean 4.36.0** toolchain in addition to the runtime dependencies. No third-party Lean libraries are needed. The test runner uses `ADOS_AUTHORITY_LAKE` when set, then the documented local Windows toolchain, then `lake` on PATH; it verifies the exact Lean version and does not change a global default. See [formal toolchain setup](src/authority/README.md#run).

From this directory:

```bash
npm run verify:governance
```

This is the integrated check: TypeScript typecheck/build, all offline Node tests, actual old/new Lean executable comparisons, retained extension tests, nine frozen contract snapshots, and bounded synthetic-control artifact generation. Lean is needed for these proof/parity checks, not for each ordinary governance task.

Use the [Phase 1 implementation report](docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md) for the accepted implementation's exact identities, environment, command outcomes, totals, skips, actual artifact paths and interface inspection. The [v0.1 historical report](docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md) records its original Windows run and independent Linux reproduction separately; those are not new Phase 1 results. An untested platform remains unverified.

The Lean model proves stated sequential authority properties; finite TypeScript/Lean agreement supports the checked cases. Neither proves all TypeScript, SQLite, process creation, domain science or the whole ADOS system correct. The system enforces current authority in the real fixed execution chain, while a reduction in total human work remains unmeasured.

## Source map

| Source | Responsibility |
| --- | --- |
| [Authority](src/authority/governance.ts) and [strict wire parsing](src/authority/wire.ts) | Pure current-authority checks, exact logical-effect recognition, restriction/resume and strict JSON boundaries. |
| [Governance Coordinator](src/coordinator/governance.ts) | Pinned inputs/implementation, controlled worker startup, observation, recovery and candidate formation. |
| [EventStore](src/storage/event-store.ts), [reducer](src/governance/storage-reducer.ts) and [records](src/governance/storage-types.ts) | Durable events, transactional admission, projections, quota, receipts and fencing. |
| [Console](src/governance/console.ts), [view](src/governance/view.ts) and [report](src/evidence/governance-report.ts) | Owner commands and the shared read-only result model. |
| [Profiles](src/profiles/governance-profiles.ts), [worker](src/profiles/governance-worker.ts) and [verifier](src/verifiers/governance-profiles.ts) | The two fixed tasks and checks of real artifacts. |
| [Lean model](formal/authority/Governance.lean) and [executable](formal/authority/GovernanceMain.lean) | Small formal specification and independently executed scenarios. |
| `src/compiler`, `src/capture`, `src/intake` | Retained selected-turn capture, untrusted model-output validation, Delivery Cards and durable intake. |
| `src/safety/slice4`, `src/resolver`, older coordinator/adapters | Retained identity/scope checks, fixed project/host bindings and Forge reconciliation. |
| `browser-extension`, `native-host`, `scripts` | Retained Chrome side panel, Native Messaging and Windows registration. |

## Retained formal authority example

The [formal authority core](src/authority/README.md) contains the original TypeScript draft/send simulator, complete email-content binding, Lean model/proofs and shared scenarios. Its 13-file source package was restored before the governance extension; the original mail example remains separate from the new runtime. Shared strict JSON syntax validation is reused without changing the mail example into a live service.

Run `npm run verify:authority` for that example's checks or `npm run demo:authority` for its offline demonstration. It does not send mail or authorize the historical Git/Forge path. The saved Owner-first HTML preview separately informs the new result presentation; it is not recovery of the entire earlier UI commit or its browser stubs.

## Earlier prototype routes and historical evidence

The Owner approved the earlier public-source candidate `75f5c44a5aa2cd894bd6c62c2efab547255f136d` on **25 October 2026**. The [pre-publication report](review/OWNER_REVIEW.md), inventories and demo output preserve that candidate's evidence, including its earlier OWNER_REVIEW wording. Statements there about unchanged implementation bytes and publication-only documentation changes describe that historical release, not the later governance addition.

The approved historical dependency fix changed transitive `fast-uri` from `3.1.5` to `3.1.9`. Its clean regression and audit reported zero known vulnerabilities at that validation time. This is historical evidence, not a current audit or security certification. The governance work retains the lockfile rather than upgrading dependencies.

### Historical offline commands

`demo:walking-skeleton` uses a fake executor with real SQLite transactions and verifier processes. It reaches `OWNER_REVIEW` and then exercises explicitly simulated T4 acceptance to `DONE`. Its evidence under `.ados-local/evidence/` belongs to the synthetic fixture; no real Objective is accepted or published.

Other retained offline commands are `demo:duplicate`, `demo:crash-recovery`, `demo:forged-approval`, `demo:false-completion`, `demo:cancel`, `demo:scope-violation`, `demo:invalid-transition`, `demo:storage-integrity`, `demo:storage-rebuild` and `demo:storage-backup-restore`. They are separate historical demonstrations, not the new governance entry or its result records.

### Fixture isolation

`fixtures/public-bindings.json` contains synthetic capture/candidate/request/card records and the preimages of their fixed digests. It contains no device secret, signed challenge token or real approval. Tests rederive the bindings using the retained validators and builders. Synthetic Git-style revision labels identify fixtures; they do not assert that remote commits exist.

The earlier bindings have `-public.1` versions and intentionally differ from private installations. `fixture.invalid/...` references are non-live. No GitHub fixture repository is provisioned. The historical Forge route still requires one exact **private** fixture repository; public source availability does not authorize public repository writes. The new software governance profile instead uses a disposable local repository with no remote.

Nine protocol snapshots retain their Git blob identities. Their manifest hashes describe CRLF checkout bytes, preserved by `.gitattributes`; archives must retain those line endings. Historical approval/installation manifest metadata was removed for publication without changing protocol versions or file hashes.

### Windows and live-provider limits

The retained Native Host remains **Windows x64 / Node 22.23.1 only**, using Chrome Native Messaging and `HKCU` Registry64. Registration rejects administrator execution, collisions and layout drift. The public fixture has its own extension key/origin and Host name.

Its fixed installation path is `C:\ADOS-Public-Fixture\prototype\ados-local`. `fixtures/public-native-host-manifest.json` and the launcher bytes are pinned in admission. Moving the directory causes rejection. This is a fixture layout, not a general installer.

Do not include `native:slice3a-register` in the governance/offline quickstart. It writes the current user's registry and requires that Windows layout; `native:slice3a-unregister` removes it. Actual registration and Chrome-to-Host operation have not been established for this distribution by the new governance checks.

The live compiler/executor retains exact Codex binary/version gates: `codex-cli 0.147.0-alpha.1.2` for the later path and `0.146.0-alpha.9.2` for the earlier path. This distribution does not establish those binaries' availability or behavior. Unknown binaries remain rejected.

`demo:gate0a`, `demo:gate0a-card`, `demo:gate0b`, `demo:slice2*`, `demo:slice3b-dispatch/resume`, `demo:slice4-safety-card` and the historical `reports` command are **not offline setup commands**. They require their original live environment/evidence; some can write Git/GitHub effects after authorization. Non-live fixture references do not make those paths independently runnable. `demo:gate0s` / `verify:storage` retain the Windows-specific binary gate.

Real-product Dogfood, current ChatGPT browser capture, live Chrome/Native Host/Codex/Forge delivery, general portability and actual human-work reduction remain unverified. The [threat model](docs/THREAT_MODEL.md) documents control intentions and boundaries; it is not an independent security certification.

## License

Included project code and documentation use the repository's [Apache-2.0 license](../../LICENSE). Dependencies retain their own licenses and are not bundled in the source distribution. Private history, excluded records and external publications are not included in this grant. `private: true` remains in `package.json` to prevent accidental npm publication.
