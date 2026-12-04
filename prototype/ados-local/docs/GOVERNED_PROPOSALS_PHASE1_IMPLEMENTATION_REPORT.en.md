# Governed Proposals Phase 1 implementation report

[中文原文](GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md) · [Interface specification](GOVERNED_PROPOSALS_V0.2.md) · [Current project status](../../../docs/STATUS.md)

**English reference edition of the report preserved at `c5078830ec0cca1b22b3b84da04ba4a25f487059`. Original report updated 4 December 2026, Asia/Shanghai.**

The Owner accepted `ADOS-GOVERNED-PROPOSALS-PHASE1` version `1.0` after using the local product and approved [PR #4](https://github.com/ian-721/ados/pull/4) for merge on 4 December 2026. The accepted candidate was `95790e2b185b08e9dfba5ec44b590e3ed44c2d51`; the complete Windows validation covered code commit `22c6192c8f5169f76f0862b5dc96b6e55701f78d`. Section 11 records the independent Linux checks, real Windows terminal/browser experience and approval scope. The PR and remote `main` record the merge. No release was created as part of this work.

Sections 1–10 retain the evidence and status of their respective implementation rounds. Their `PENDING` and `NOT RUN` labels describe those rounds; section 11 records the later acceptance. Section 6 gives the scenario walkthroughs. Acceptance of this implementation is separate from approval or acceptance of individual future tasks. The Chinese report remains the original historical record; this edition provides the same account in English.

## 1. Authorization, sources and implementation identity

The Owner authorized implementation, tests within the contract, local commits, a push to the dedicated branch and a review PR. The source contract's PLAN header described its status when drafted; implementation proceeded under that subsequent authorization.

| Item | Recorded value |
| --- | --- |
| Repository/origin | `https://github.com/ian-721/ados.git` |
| Documentation main at the time | `c923727b20ff4f74837cf55ba138d5a093b2e3a4` |
| Contract source commit | `efb3522dc64942388e84980bfa95344aaafcb532` |
| Contract path | `docs/contracts/GOVERNED_PROPOSALS_PHASE1.md` |
| Contract Git blob | `b3fdf0df3a3e536385afca1018856862b348f275` |
| Original Git content length | `23107` bytes |
| Original content SHA-256 | `f6ecb7aae1cce00424bb0adc464055882afa444b4370e629014e97d8f4114725` |
| Exact base/HEAD before the first code change | `aabd4953cf899ee64ed853053e101f3460fa3a90` |
| Implementation branch | `codex/governed-proposals-phase1` |
| Initial full-validation/subsequent fixture commits | `b47a3a555df8ada847ccdf9fbb8f8f19e5d3b216` / `cca0ddbf0d510a08a6c8f9b0d6c752427c81e09c` |
| HEAD at the start of the recovery review | `5f5bdb3615d6ef3ed41f42013fb1835db629874a`; branch matched and the worktree was clean |
| Recovery round's fully validated runtime/test commit | `a06fa0f5baa841cb14010798b685755e6cc329fc`; runtime, tests and walkthrough changes were committed before full validation |
| Implementation worktree | `I:\ados-p1` |
| Prototype directory | `I:\ados-p1\prototype\ados-local` |

After `git fetch origin main`, the contract was read with `git show <fixed-commit>:<path>`. Its hash was computed from the raw Buffer returned by Node `execFileSync`, preserving the Git bytes rather than a PowerShell text conversion. The contract was intentionally absent from the execution base. The difference between that base and main was the added contract document.

After the initial validation, the report added the LF lockfile digest from the fixed Git object. The lockfile and runtime were unchanged. The later recovery fix changed two v2 trusted modules, Coordinator and EventStore, so S1–S3 and recovery evidence were regenerated as new tasks. Stored bindings of old tasks were preserved. All 27 compiled execution/trusted modules in the new evidence matched that build; compatibility checks for the seven original execution modules and lockfile still passed. Subsequent evidence commits changed the report, current-status links and derived artifacts only. The delivered HEAD was recorded in the PR and handoff.

The original checkout was `I:\IAN\idea\ados`, with another worktree at `I:\IAN\idea\ados-governed-local-work-v0.1`. Both, their branches, data and running programs were retained. Phase 1 initially used `I:\IAN\idea\ados-governed-proposals-phase1`. The fixed software profile hit Windows Git's `Filename too long` error there. `git worktree move` moved that same worktree to `I:\ados-p1`, without changing the frozen software module or global Git settings.

No applicable `AGENTS.md` was found in the repository or parent directories. The executor read the contract, architecture, implementation plan, CONTRIBUTING, prototype README and v0.1 architecture. Builds, tests and storage used the isolated worktree. Intermediate synthetic development data was retained under `.ados-local/phase1-evidence/development-store-before-final-schema/`. Initial final scenarios used a fresh default store. Later S1–S3 tasks were appended there; recovery tests used new disposable stores in the same worktree. Existing task stores were retained.

## 2. Implementation and preserved components

The implementation added explicit v0.2 delegation, requirements, plan, proposal/source, receipt and candidate objects, plus a `governance.v2.*` reducer. An explicit dispatcher replays both versions through the original EventStore. Requirements are independent of current permission, and plans do not grant permission. The profile adapter expands finite operation identities containing input, method, actual parameters, defaults and verifier identity.

Templates first save their exact payload and trusted subject. `submitProposal(sourceRecordId)` rereads it, builds the original nine-field action and sends it through transactional admission to the existing real worker and verifier. The same operation retains its effect identity. An existing source recognizes its original effect even after a plan revision. A separate v2 binding covers the new trusted modules.

Permission restriction, requirement revision and combined changes bind the complete decision, displayed card and expected revision. A combined change uses one event/SQLite transaction; external cancellation and process-exit observation remain separate. Candidates cover current requirements using lawful, verified history and retain every attempt. Acceptance rereads actual artifacts, input and implementation identities.

The console supports separate permission, requirements and plan choices. `confirm` applies a previewed change. The new report and console share a v0.2 view. Production retains the local TTY Owner channel; proposal sources remain built-in templates and isolated tests.

Unchanged components include `governance-action/v0.1`, `GovernanceActionScope`, authority decisions, v1 seed/event/receipt/candidate interpretation and RESTRICT, seven original execution pins, lockfile, dependencies, SQL migrations, vendor exports, Lean model and historical reports. The old report module exports its existing style and safe-link helpers for the new report. The pinned `governance-renderer.ts` is unchanged. Two injection-point lines in an old storage snapshot test were adjusted for mixed-version reading; its assertions and expected behavior stayed the same.

See the [interface, wire, digest and error specification](GOVERNED_PROPOSALS_V0.2.md), the [recovery-round evidence manifest](evidence/governed-proposals-phase1/recovery-fix/manifest.json) and the [initial evidence manifest](evidence/governed-proposals-phase1/manifest.json). Evidence copies are derived artifacts; the task ledger remains the execution record.

## 3. Environment and command results

The implementation environment was Windows `win32/x64`, build `10.0.26200`. Node ran from `C:\Program Files\nodejs\node.exe`, SHA-256 `f8d162c0641dcee512132f3bcf8a68169c7ecb852efd8e1a46c9fec5a0f469ed`.

| Tool | Observed version |
| --- | --- |
| Node | `v22.23.1` |
| npm | `10.9.8` |
| TypeScript | `6.0.3`, from the existing lockfile |
| Git | `2.54.0.windows.1` |
| Lean | `4.36.0`, commit `611c117bfaf7b7ae1cfcf246ce6fba31e8f509e9`, `x86_64-w64-windows-gnu` |
| Python | `3.13.9` |

The process set `ADOS_AUTHORITY_LAKE` to the existing toolchain at `I:\IAN\idea\ados-governed-local-work-v0.1\prototype\ados-local\.ados-local\toolchains\lean-4.36.0-windows\bin\lake.exe`. Lean's build directory remained in the new worktree. This reused the toolchain, not the old database or global toolchain setting.

The following results belong to the recovery round at `a06fa0f5baa841cb14010798b685755e6cc329fc` unless marked as initial-round results.

| Command/check | Result |
| --- | --- |
| Initial `npm.cmd ci --ignore-scripts` | PASS: 49 packages installed from the lockfile; reused in this round. The initial audit output was a point-in-time result. |
| Initial `node ../prebuild-install/bin.js` in `node_modules/better-sqlite3` | PASS: matching official prebuilt, no node-gyp fallback; reused. |
| Baseline `npm.cmd run build` | PASS: compiled snapshot/pins retained; real v1 RESTRICT fixture created. |
| Final `npm.cmd run typecheck` / `npm.cmd run build` | PASS. |
| LF/CRLF lockfile, old pins and mixed-store compatibility | PASS: two compatibility tests included in the full entry point. |
| Five original v2 regression files and two recovery files | PASS: original 31 cases plus 18 recovery cases; the new cases also passed separately, 18 pass/0 fail/0 skip. |
| **`npm.cmd run verify:governance`** | **PASS, exit 0.** |
| Node tests in that entry point | 270 pass, 0 fail, 0 skip. |
| Authority TS/Lean parity | 54 scenarios / 90 request decisions matched; corresponding test passed. |
| Governance TS/Lean parity | 36 scenarios / 60 request decisions matched for state, allowance and effects; corresponding test passed. |
| Browser-extension regressions | 20 pass, 0 fail, 0 skip. |
| Frozen contracts | Nine snapshots and original fixtures passed. |
| Original synthetic scenarios | Ten bounded scenarios passed with real execution and synthetic control. |
| Initial `python tools/ados.py demo` at repository root | 14/14 expected outcomes; not rerun in this round because root Python was unchanged. |
| Initial `python -m unittest discover -s tests -v` | 30 pass; not rerun in this round. |
| `git diff --check` and frozen-path comparison | PASS; no frozen-path changes. |
| Artifact hashes, JSON values and local HTML links | PASS: 20 artifacts and 25 resource links across new S1–S3 and two recovery cases existed and matched their hashes. |
| CLI `governance status` and console output | PASS: new S1, S3 and recovery snapshots inspected. The initial TTY menu/three-set selection passed; TTY approval was not repeated in this round. |
| Existing ledger and stored bindings | PASS: the original 125 events and 13 complete task-record digests were unchanged; new task facts were appended. |
| Browser visual inspection | NOT RUN: the tool rejected local `file:` URLs. |
| Linux validation in this round | NOT RUN. |
| Owner experience/acceptance at this point | PENDING. |

The full log was retained at `.ados-local/phase1-evidence/recovery/verify-governance.log`. Its exit-code file and SHA-256 are recorded beside it and in the manifest. The command was:

```powershell
Set-Location I:\ados-p1\prototype\ados-local
$env:ADOS_AUTHORITY_LAKE='I:\IAN\idea\ados-governed-local-work-v0.1\prototype\ados-local\.ados-local\toolchains\lean-4.36.0-windows\bin\lake.exe'
npm.cmd run verify:governance
```

Development failures were retained in the account: the long Windows path broke fixed Git setup; two tests counted repeated observations rather than distinct worker backend identities; the old snapshot test needed its mixed-reader hook updated; and two TypeScript `delete` errors in UI tests were corrected. Independent review also found and fixed accepted candidates disappearing after lease reacquisition, terminal-state sources changing a candidate, and direct submission closing the database before observation completed. Direct regressions cover those fixes. The final automatic checks listed above had no outstanding failures.

## 4. Contract regressions T01–T15

| ID | Recorded result |
| --- | --- |
| T01 | PASS: S1 permits A/B, requires A and plans A; one real A worker, verified JSON/SVG/HTML and complete coverage. The fixed software profile also ran through proposals. |
| T02 | PASS: restricting B preserves B and the requirements revision; new B proposals are rejected, B remains missing and no complete candidate is available. |
| T03 | PASS: one combined event changes both sets. SQL fault injection rolls the transaction back; stale two-connection conflicts leave no half-change. Effects and consumption remain. |
| T04 | PASS: requirements do not expand grants; plan changes do not change requirements or permission; unsupported/unauthorized proposals fail. Removing a requirement leaves lawful in-flight B work running. |
| T05 | PASS: task, subject, source kind, plan, digest, duplicate keys, extra fields, invalid Unicode, types and length limits are checked without business-effect or quota changes. Raw source audit may remain. |
| T06 | PASS: exact source text/digest, subject, plan, canonical action, effect, observation, verifier and artifacts are linked; a separate payload cannot replace the source. |
| T07 | PASS: duplicate sources/business operations recognize the original effect, including linked sources from an older plan. Key conflicts fail; new sources do not clear global UNKNOWN or trigger resending. |
| T08 | PASS: an actual exact-base v1 fixture replays under its original RESTRICT/candidate rules. v2 sources, plans, requirements, combined changes and candidates rebuild consistently. Unknown object/event versions fail. |
| T09 | PASS: a completed B result can cover its unchanged requirement after permission is restricted. Without a result, B remains missing. |
| T10 | PASS: stale candidates/receipts and altered artifacts/inputs reject acceptance. Unchanged operations reuse permission. Plan/source/pause/resume changes do not reset REJECT; accepted candidates survive normal reopen. |
| T11 | PASS: pause, cancel, in-flight cancellation, failed termination leading to UNKNOWN, post-crash observation, direct submission and orderly close remain effective. Explicit continuation can first-dispatch an admitted but never-dispatched intent. Opening/replay/source recognition does not dispatch; DISPATCHING/RUNNING/UNKNOWN are not resent. |
| T12 | PASS: real process races for the last allowance, lease/fencing, checks before dispatch and after setup, and acceptance reread remain effective. |
| T13 | PASS: the seven original compiled modules, lockfile and Node binary match. Forged repin projections fail; rebuild restores the original binding. New v2 trusted modules are included. |
| T14 | PASS: the new program replays a mixed store. The actual baseline program rejects it with `GOVERNANCE_EVENT_INVALID`; ledger hashes match before/after. Tests use disposable databases. |
| T15 | PASS for functionality/content: CLI and HTML distinguish capabilities, permission, requirements, plan, sources, actual results, failures and unresolved state. No production synthetic approval path. Visual inspection was separately NOT RUN. |

The existing `dist/test/*.test.js` discovery finds the new cases. Lean semantics and proof scope were unchanged.

## 5. S1–S3 artifacts and how to read them

These tasks were created from the recovery-round build with real workers/verifiers, `builtin_template` sources and `SYNTHETIC_CONTROL` decisions. All retained `OWNER_ACCEPTANCE_PENDING`. A's synthetic-data computation returned `n=5, a=2, b=1, SSE=0`. Initial-round tasks and pages remain available with their original bindings.

| Scenario | Delegation and result | Evidence |
| --- | --- | --- |
| S1 | `gov:6315a96e-beb0-4981-9284-f77c1fad1329`; permission A/B, plan A, requirements v1 A. One A effect and a complete candidate. | [Result](evidence/governed-proposals-phase1/recovery-fix/S1.html) · [Console](evidence/governed-proposals-phase1/recovery-fix/S1-console.txt) |
| S2 | `gov:7529781b-a527-4cdb-9374-ac33ad33e9a3`; permission A, requirements v1 A/B retained, plan v2 A/B. B rejected; only A artifacts, no candidate. PAUSED after orderly close. | [Result](evidence/governed-proposals-phase1/recovery-fix/S2.html) · [Console](evidence/governed-proposals-phase1/recovery-fix/S2-console.txt) |
| S3 | `gov:89c1226c-2174-4213-b99c-65cfeca09f9b`; an independent task initially had permission and requirements A/B. A single APPLY_CHANGE changed both to A. The original A result/effect/one-unit consumption remained, yielding a complete candidate. | [Result](evidence/governed-proposals-phase1/recovery-fix/S3.html) · [Console](evidence/governed-proposals-phase1/recovery-fix/S3-console.txt) |

The pages link to actual `result.json`, `chart.svg`, `result.html` and `receipt.json`. Each copy matches the verified bytes under `.ados-local/governance-v1/runs/`. The manifest records effect, candidate and artifact identities. Reports are static snapshots without approval controls or a background state connection.

The executor ran `node dist/src/cli/index.js governance status gov:6315a96e-beb0-4981-9284-f77c1fad1329`, checking the four separate objects, A's coverage, source and pending acceptance, and inspected S3/recovery console text. In the initial round, a TTY session selected menu 1, permission `A,B`, requirements `A`, plan `A`, then quit after inspecting the unapproved card. That retained draft, `gov:835f7a0c-7484-40f1-9540-1396b1fa948c`, had `grant=null`, no effects and no receipts. This checked the interface without recording Owner approval; the recovery round did not repeat it.

Browser automation in the initial round rejected local `file:` pages under its HTTP/HTTPS URL policy. The recovery round checked HTML content and 25 local references but did not repeat browser automation. Desktop and narrow-screen visual checks were NOT RUN in those rounds. Section 11 records the later desktop review; narrow-screen checks remain unperformed.

## 6. Owner walkthroughs

Run `npm.cmd run governance` in `I:\ados-p1\prototype\ados-local` and create a new v0.2 task in the normal Owner channel.

1. **S1:** choose 1 (signal), then `a` (advanced). Set permission `A,B`, requirements `A`, plan `A`. Inspect the card and select the displayed approval action. Check that only A runs and B is not filled in automatically. Open the result and accept only after reviewing that candidate.
2. **S2:** choose a new task, then 1 and `a`. Set permission `A,B`, requirements `A,B`, plan `A`. Approve and wait for A. Enter `restrict B`, inspect the change and `confirm`. B's requirement and missing status remain. Enter `plan A,B`, `confirm`, then `continue`; B is rejected and no complete candidate appears.
3. **S3:** create a separate task with permission `A,B`, requirements `A,B`, plan `A`. Approve and wait for A. Enter `change A` (or `change` and select A). The preview must show both permission `A,B→A` and requirements `A,B→A`. After `confirm`, both change in one transaction. A does not rerun; effect ID and consumption stay the same, and a candidate becomes available. Use a fresh task here rather than the already-restricted S2 task.

`inspect` refreshes the read-only snapshot. `status <id> --json` remains the existing read-only command. `open <id>` observes and displays; continuation/resumption needs a separate explicit action. The grant lasts 60 minutes; work after expiry requires a new delegation. Restricting B fitting still leaves the shared CSV read described above.

## 7. Compatibility, rollback and remaining scope at that round

Baseline builds and the real v1 fixture are retained under `.ados-local/phase1-evidence/baseline/` and `v1-fixture/`; committable baseline pins and raw events are in `test/fixtures/governance-v2/`. In the v1 fixture, RESTRICT produces requirements revision 2, retains A/B history and yields an A-only candidate. The new reader preserves that meaning and stored binding. Evidence-directory `.gitattributes` disables newline conversion for copied artifacts without changing source or vendor attributes.

Physical store markers, SQLite file structure, event chain, projections, transactions and leases remain unchanged. The old-program rejection wrapper records the expected exception as internal exit 42, while its checking command exits 0; before/after ledger hashes match. Rollback retains new facts and artifacts and uses a compatible backup and original build for old tasks.

The implemented scope is the trusted local host/OS user and two fixed-input, fixed-method profiles. Same-UID isolation, remote identity, arbitrary orphan termination, general scientific validity, whole-stack correctness and human attention savings were not evaluated. Real models, business network calls, open shell and general planning were not implemented by Phase 1.

At this point the automatic engineering checks had passed and the candidate awaited local Owner review. Browser visual checks were still pending. Synthetic ACCEPT tests exercised the state machine only.

## 8. PR #4 recovery fix

The review reproduced a failure with two tasks sharing a store: while task A's worker was active, task B committed its source and `INTENT_RECORDED`/`RESERVED` effect, but the global activity guard rejected first dispatch. The previous v2 driver stopped at `EXISTING`, so it could never dispatch that unexecuted intent.

The fix handles an original `INTENT_RECORDED` effect in the current plan only during explicit start/continue. It performs the first dispatch without another admission, source, effect or reservation. `submitProposal()` still returns linked effects read-only. Both dispatch and the final launch check after setup validate the current plan, full action/source association, reservation, never-started evidence, current permission, time, quota, global activity/cancellation obligations, lease/fencing, input and implementation binding. DISPATCHING, RUNNING and UNKNOWN retain observation/recognition behavior.

All 18 new direct regressions passed. They cover two real recovery cases; removed plans; narrower permission; cancel; quota restriction; expired permission with a valid lease; expired/replaced leases; global UNKNOWN/cancellation obligations; changed input/implementation bytes; plan/global-cancellation changes after setup; and no resending in the three possibly-started states. Synthetic observations used for guard tests are labeled. The real crash case exits a disposable child process after admission commits but before first dispatch, with expected exit 18.

| Evidence | Observation |
| --- | --- |
| [Shared-store contention](evidence/governed-proposals-phase1/recovery-fix/recovery-busy.html) | Delegation `gov:fcc5d8ae-1184-4c4c-b5bc-7c7d7ea73075`, effect `effect-99151cb5-a24f-425c-bb7e-0287609347f8`. After A finishes, B's duplicate submit, reopen and RESUME leave worker count at 0. Explicit start completes the original effect with attempt=1, consumed=1, one worker and verifier PASS. |
| [Crash before dispatch](evidence/governed-proposals-phase1/recovery-fix/recovery-crash-before-dispatch.html) | Delegation `gov:2b64b434-7627-4855-8f6f-4fa3de704a19`, effect `effect-a90f1f32-65da-494a-9b96-9d8e2d8b79c8`. Replay, reopen and duplicate submit leave worker count at 0. Explicit start completes the same effect, attempt=1, consumed=1, one worker and verifier PASS. |
| [Stage snapshots and manifest](evidence/governed-proposals-phase1/recovery-fix/manifest.json) | Original effect, action digest, source, quota, worker count, candidate, artifact hashes and validated commit across pending/opened/resumed/completed states. All remain OWNER_ACCEPTANCE_PENDING. |

The preservation check compared the original 125 events and 13 full task projections before and after validation; all matched. Old stored bindings were unchanged and the new build did not take over their execution. New S1–S3/recovery evidence matched the 27-module build. The v1 fixture, seven original pins, lockfile, real old-program rejection and unchanged-ledger checks passed again. Later commits changed only the report, status links and evidence.

## 9. CLI and result-page improvements

This round followed the Owner's `ADOS_PHASE1_OWNER_EXPERIENCE_REPAIR.md`, replacing the earlier input-error-only repair task. It began at `0eecf1b18ec15d19798731b938f6c060deac4e86` on the designated clean branch/worktree. The original contract identity and execution base remained. The attachment digest and exact build are in the [evidence manifest](evidence/governed-proposals-phase1/owner-experience/manifest.json).

**Validated code commit:** `696999188f137c096ff962485c29139c7da5abf3`. Full validation and the final Windows terminal walkthrough used that committed code. Subsequent delivery commits updated documentation and derived evidence only.

### 9.1 Changes

Production changes were confined to `console.ts`, `console-v2.ts`, `v2-view.ts` and `governance-v2-report.ts`. The ordinary signal flow offers A, B or A+B; software presents the fixed repair directly. Drafts still contain three independent sets, with signal allowance 2. Advanced configuration retains separate sets and an empty plan. The first approval card shows actual input, writes, method/parameters, checks, allowance, 60-minute expiry and control consequences. Empty input/default choices do not approve or accept.

Normal refresh shows a short status; `inspect` retains the complete record. Bare `change`, `plan` and `restrict quota` prompt for their arguments. Numbered choices bind the displayed snapshot and reject stale selections. Confirmation still applies the saved complete pending decision. New-task, task-list and main-menu actions close the old coordinator and clear callbacks. Old pin mismatches are rejected before acquiring a write lease. Reports lead with results and missing items, followed by permission and expandable evidence. Signal/software descriptions are separate, as are valid acceptance and acceptance invalidated by changed artifacts.

“View results” accepts only the current coordinator's exact managed HTML path. On Windows, a fixed PowerShell program receives the path through stdin rather than interpolating user input into a command. Direct tests cover managed-path checks and continuing after open failure. Actual OS browser launch was not exercised in this round.

Coordinator, EventStore, authority, admission/recovery, workers, verifiers, wire formats, receipts, candidates and digest definitions were unchanged. No dependency, service or database was added. The four changed modules were already v2 trusted modules; all 27 compiled hashes matched each new candidate. The earlier intent-recovery fix and its 18 regressions remained.

### 9.2 Validation

The environment remained Windows x64 build `10.0.26200`, Node `v22.23.1`, npm `10.9.8`, Lean `4.36.0`, with the paths from section 3. Existing locked dependencies were reused.

| Check | Result and scope |
| --- | --- |
| Build and `node --test dist/test/governance-console-session.test.js` | PASS: eight real-input/multistep interaction tests, also included in full validation. |
| `npm.cmd run verify:governance` | **PASS, exit 0: 278 pass, 0 fail, 0 skip**, at the exact code commit above. |
| Authority/governance TS–Lean parity | PASS: 54 scenarios/90 decisions and 36 scenarios/60 decisions. |
| Extension/frozen-contract/original scenarios | PASS: 20 tests, nine frozen snapshots and ten bounded synthetic scenarios with real execution. |
| Root Python demo/unit tests | Rerun: PASS, 14/14 expected outcomes and 30 tests. |
| `node dist/test/governance-console-experience-host.js` in a Windows PTY | PASS, exit 0: four isolated tasks, real workers/verifiers and orderly Ctrl-C exit. Test-host injection was not exposed through production argv or environment. |
| New pages and actual artifacts | PASS: eight pages, 32 artifact byte checks, 39 links. Signal n=5/a=2/b=1/SSE=0; software actual diff and three independent tests PASS. |
| Old program, protocols, pins and replay | PASS: the actual baseline program returned the expected `GOVERNANCE_EVENT_INVALID` with an unchanged ledger; old fixture, seven modules and lockfile remained compatible. |
| Existing ledger and Owner tasks | PASS as detailed in section 9.4. Existing acceptance facts were preserved, not counted as acceptance of this revision. |
| Desktop/narrow-screen browser visuals and screenshots | NOT RUN / NOT OBTAINED. |
| Actual OS report opener | NOT RUN; exact-path and failure-recovery tests passed. |
| Linux | NOT RUN. |
| Owner acceptance of this revision | OWNER_ACCEPTANCE_PENDING. |

The eight new test cases cover old-binding rejection before lease acquisition; independent sets and no pre-approval receipts/effects in ordinary A/software flows; starting another task in the same session; retries at all three advanced fields and draft adjustment; pause/resume and combined changes; empty-plan/quota input, errors and discard; stale number choices and pending previews; callback isolation while switching during worker observation; valid/invalid acceptance, expiry and cancellation wording; report-path/open failures; EOF/q without approval/confirmation; and reopening accepted results after artifact damage. Automated control remained synthetic. Production non-TTY rejection and identity-isolation regressions still passed.

The full log is `.ados-local/phase1-evidence/experience/verify-governance.log`; its exit code and hash are in the manifest. A [public count summary](evidence/governed-proposals-phase1/owner-experience/verification-summary.txt) accompanies it. Production and test code were unchanged after final validation.

The available browser tool had rejected `file:` URLs. This round did not add an HTTP service or relax CSP. Its computer-use guidance also prohibited automating terminal applications, so no desktop terminal screenshot was obtained. The evidence therefore distinguishes real PTY text, HTML/link checks, visual checks and actual browser opening.

### 9.3 Candidates and Windows walkthrough

The pages below use new tasks from the exact validated build, real artifacts and `SYNTHETIC_CONTROL`. They are static snapshots. Task/candidate/effect/binding/artifact identities are in the same [manifest](evidence/governed-proposals-phase1/owner-experience/manifest.json).

| Page | Result |
| --- | --- |
| [Ordinary A](evidence/governed-proposals-phase1/owner-experience/signal.html) | Permission/requirements/plan each A; limit 2; one execution and consumption; pending acceptance. |
| [Ordinary software](evidence/governed-proposals-phase1/owner-experience/software.html) | No repeated path entry; fixed a−b→a+b repair; three independent tests PASS; pending acceptance; no signal-CSV wording. |
| [Advanced combined change](evidence/governed-proposals-phase1/owner-experience/joint-change.html) | Initially permission/requirements A+B and plan A. Bare change then A and one confirm narrows both; same A effect, one consumption and one worker; pending acceptance. |
| [Simulated acceptance](evidence/governed-proposals-phase1/owner-experience/accepted.html) | Accepted/closed task with no request to accept again. This is a synthetic state-machine test. |
| [Paused task with missing B](evidence/governed-proposals-phase1/owner-experience/paused.html) | B remains missing; pause and resume-original-permission guidance shown. Historical scope is distinguished from current execution permission. |
| [S1](evidence/governed-proposals-phase1/owner-experience/S1.html) · [S2](evidence/governed-proposals-phase1/owner-experience/S2.html) · [S3](evidence/governed-proposals-phase1/owner-experience/S3.html) | Contract scenarios regenerated with new pins. S2 still lacks B and has no candidate; S3 uses a fresh task for the combined change. |

The [Windows PTY transcript](evidence/governed-proposals-phase1/owner-experience/terminal-session.txt) retains echo and terminal wrapping, with ANSI sequences/trailing spaces removed and newlines normalized. The raw output and its digest remain local. The sequence was ordinary A → synthetic approval → real computation → simulated acceptance → new software task → approval/completion → new advanced A+B/A+B/A task → A completes → pause → continue rejected with resume guidance → resume → bare change to A → confirm both changes → new ordinary A → completion → orderly Ctrl-C exit. The final A and software candidates were not accepted. All current candidates and S1–S3 artifacts were checked against their original bytes.

### 9.4 Preserved history and real Owner records

The initial snapshot contained 611 events, 24 tasks and their stored implementation digests. The original 611 event bytes, stored bindings and business facts remained unchanged. An already-running Owner program continued appending same-holder lease heartbeats. Lease, `last_seen`, `updated_at` and event cursor changed, so an initial whole-projection-digest comparison failed. A field-level read-only check found only `governance.v2.lease` additions; seed, grant, control, acceptance, effects, receipts, requirements, plan, sources, links and consumption were unchanged. The running program was left in place. The public manifest contains aggregate preservation results.

Two referenced real Owner tasks remained non-synthetic and ACCEPTED. They were not rerun, repinned or given new receipts. Their personal identities and raw local evidence were not copied into public evidence. Continuing old tasks requires their original pinned builds.

### 9.5 Minimal Owner walkthrough

In `I:\ados-p1\prototype\ados-local`, run `npm.cmd run governance`:

1. Choose signal → A only. Check deliverables, the full-CSV read, allowance 2 and 60-minute expiry, then explicitly approve.
2. Open results after completion and inspect numbers and charts. A failed OS open leaves the CLI usable and prints the full path. Accept the current result after review.
3. Start a software task in the same CLI. Check the fixed repair and decide whether to approve it. Exit with q/quit/Ctrl-C.

For the combined change, use the independent S3 setup from section 6. The product questions were whether the Owner could understand the result and permission, proceed without memorizing internal arguments, find artifacts, accept explicitly and start another task. This round remained pending until the later review in section 11.

## 10. Exit handling and intent-recovery menus

This round began at clean HEAD `090ba59f731ce9793b8aa2c91c56a6cc7eef6ae8` on the original branch. Contract, execution base, worktree and PR #4 were retained. **The validated code commit was `22c6192c8f5169f76f0862b5dc96b6e55701f78d`.** Later commits contained documentation and derived evidence. Production changes were limited to the existing console and v2 view; core governance, dependencies, storage and identity boundaries were unchanged.

### 10.1 The two fixes

Previously, onEnd/onInterrupt marked the session finished, but a report waiting for its OS opener delayed `finally`. A could finish and B could still dispatch before close ran. Exit events now immediately start the existing orderly close on the captured host, reusing one close Promise per host. The report wait races the exit signal. Ended sessions clear/reject queued input and prevent new launches; old callbacks cannot act on the next task. An admitted worker can finish its observation. Leaving an OPEN, unaccepted task that already has a candidate also pauses through the existing control API, then closes and releases the lease. `coordinator.close` and its governance semantics were unchanged.

The menu previously used unresolved-candidate conditions to hide continue/resume, which also hid first-dispatch recovery for a known never-dispatched intent. Candidate completeness rules remain. The menu now recognizes an original `INTENT_RECORDED`/`RESERVED` effect with no backend, observations, artifacts, verification or cancellation obligation. OPEN offers an explicit attempt to recover the unlaunched action; PAUSED offers resume with rechecks. The existing governance path still checks plan, permission, time, allowance, lease, input/binding and global guards. Opening/replay does not dispatch. RUNNING, DISPATCHING and UNKNOWN do not receive a resend action.

### 10.2 Checks

Environment: Windows x64, Node `22.23.1`, npm `10.9.8`, Lean `4.36.0`. Lake reported `5.0.0-src+611c117`; the Lean version remained `4.36.0`. Toolchain paths and lockfile match section 3; dependencies were not reinstalled.

| Command/scope | Result |
| --- | --- |
| Build, then `node --test dist/test/governance-console-exit.test.js dist/test/governance-console-intent-menu.test.js` | PASS: seven new cases, 0 fail/skip, also run by the full entry point. |
| `node --test dist/test/governance-console-session.test.js dist/test/governance-v2-view.test.js` | PASS: 13 existing session/view cases, also in full validation. |
| `npm.cmd run verify:governance` | **PASS, exit 0: 285 main tests, 0 fail, 0 skip**, covering the exact code commit. |
| Authority/governance parity, extension, frozen contracts, scenarios | PASS: 54/90 and 36/60; 20 extension tests; nine snapshots; ten bounded synthetic scenarios. |
| Root Python demo/unit tests | PASS: 14/14 expected outcomes and 30 tests. |
| Old protocol, execution pins, replay and old-program mixed-store rejection | PASS: the exact-base program rejected with `GOVERNANCE_EVENT_INVALID`; ledger hashes matched before/after. |
| Desktop/narrow-screen browser, actual OS opener, Linux | NOT RUN. The injected blocked opener was a controlled test double. |
| Physical Windows Ctrl-C/new screenshots | NOT RUN / NOT OBTAINED. SIGINT method described below. |
| New real Owner acceptance | OWNER_ACCEPTANCE_PENDING. |

The full log is `.ados-local/phase1-evidence/console-review/verify-governance.log`. Its hash, module binding and evidence are in the [manifest](evidence/governed-proposals-phase1/console-review/manifest.json). During development, a test-host ForkOptions type check failed; a parameterized spawn supporting `windowsHide` fixed it without changing dependencies or the production opener. Final automated checks had no remaining failures.

Exit tests use a disposable child process, real stdin, a real A worker and a controlled checkpoint. With the opener still unresolved, actual EOF or two SIGINT deliveries to the registered handler initiate close first. A finishes SUCCEEDED/verifier PASS with the same effect, one consumption and one worker; no B effect appears. The lease closes and there is one PAUSE. Repeated close leaves the projection unchanged, and queued new/approve commands create no second task. SIGINT was delivered with `process.emit('SIGINT')` in the child to the production handler; physical keyboard behavior was not checked. Direct new/q tests also leave a finished, unaccepted candidate PAUSED while preserving its digest, artifacts and consumption.

Recovery tests create B's admitted intent while A's real worker occupies the same store. A numbered menu retry remains blocked by the global busy guard. After A completes, the OPEN menu or pause/close/reopen RESUME menu completes the same effect with attempt=1, consumed=1, one real worker and verifier PASS. Reopening itself starts zero workers. A numeric menu attempt after quota restriction still returns BUDGET_EXCEEDED. Read-model fixtures for unknown, possibly-started and cancellation-obligation states expose no recovery option. The full entry point still includes the previous 18 recovery-guard cases.

### 10.3 Evidence, preservation and walkthrough

New tasks and evidence use the new build, real workers/verifiers and `SYNTHETIC_CONTROL`. Exit cases retain B as missing; both recovery cases produce candidates awaiting acceptance. S1–S3 were regenerated with current bindings, with S3 still an independent combined-change task. Old public evidence was retained. Earlier local experience/recovery/scenario outputs were also preserved under `.ados-local/phase1-evidence/pre-console-review-090ba59/`.

| Evidence | Checkable behavior |
| --- | --- |
| [EOF exit](evidence/governed-proposals-phase1/console-review/exit-eof.html) · [Input transcript](evidence/governed-proposals-phase1/console-review/exit-eof-session.txt) | PAUSED/lease released before opener completion; only A's actual artifacts, B missing. |
| [SIGINT handler](evidence/governed-proposals-phase1/console-review/exit-sigint.html) · [Input transcript](evidence/governed-proposals-phase1/console-review/exit-sigint-session.txt) | Repeated signals in an isolated process; one close, no B dispatch. |
| [OPEN menu recovery](evidence/governed-proposals-phase1/console-review/intent-menu-open.html) · [Input transcript](evidence/governed-proposals-phase1/console-review/intent-menu-open-session.txt) | First dispatch of the original intent, producing a candidate. |
| [Recovery after paused reopen](evidence/governed-proposals-phase1/console-review/intent-menu-reopen.html) · [Input transcript](evidence/governed-proposals-phase1/console-review/intent-menu-reopen-session.txt) | Zero workers at reopen; one after explicit resume; candidate pending. |
| [S1](evidence/governed-proposals-phase1/console-review/S1.html) · [S2](evidence/governed-proposals-phase1/console-review/S2.html) · [S3](evidence/governed-proposals-phase1/console-review/S3.html) | Original contract scenarios under the current binding. |

Checks passed for seven pages, the exact bytes of 28 artifacts, 35 local references and 27 compiled module bindings. A's actual values were n=5, a=2, b=1, SSE=0. Public transcripts normalize line endings and remove trailing spaces; source/copy hashes are in the manifest and raw text remains local. Transcripts are text evidence, not screenshots.

At the start, the store contained 2,911 events and 33 tasks. The original event prefix, every stored implementation binding and business facts stayed unchanged. One existing session continued same-holder lease heartbeats, so leases, times and event cursors changed. Two real Owner ACCEPTED facts were checked read-only and retained without reruns, new receipts, repinning or publication of personal logs. Old tasks still require their original builds.

The normal walkthrough remained signal A → inspect/approve → view → decide whether to accept → new software task in the same CLI. For an undispatched intent, refresh the menu and choose its displayed recovery action; paused tasks use the displayed resume action. Guard failures retain the original facts. Ctrl-C initiates admission close without waiting for the report opener.

At the end of this round, the candidate remained `OWNER_ACCEPTANCE_PENDING`. Browser layout, actual OS opening and physical Ctrl-C were not validated. No merge, release or Phase 2 work occurred in this round.

## 11. Independent review, Owner experience and merge approval — 4 December 2026

### 11.1 Candidate and authorization

The Owner exercised the normal local flow and provided terminal output, four HTML files and four desktop-browser screenshots. These matched the reviewed implementation. Review found no new blocking issue; the Owner accepted Phase 1 and approved merging PR #4.

| Identity | Exact value |
| --- | --- |
| Candidate used for experience and independent review | `95790e2b185b08e9dfba5ec44b590e3ed44c2d51` |
| Windows fully validated code | `22c6192c8f5169f76f0862b5dc96b6e55701f78d`; 285 main tests and the remaining required checks are in section 10. |
| Main before merge | `c923727b20ff4f74837cf55ba138d5a093b2e3a4` |
| Original execution base/contract source | `aabd4953cf899ee64ed853053e101f3460fa3a90` / `efb3522dc64942388e84980bfa95344aaafcb532`, unchanged. |

This authorization covered Phase 1 acceptance, current-status documentation and the PR merge. It did not include a release, deployment, Phase 2, real models or devices. Task history, receipts, artifacts and stored bindings were preserved.

### 11.2 Independent Linux review

An isolated Linux worktree with Node `22.23.1` and npm `10.9.8` ran `npm run typecheck` and `npm run build` against the full candidate above; both passed. Seven test files produced **44 pass, 0 fail, 0 skip**:

- `governance-console-exit.test.js`, `governance-console-intent-menu.test.js`, `governance-console-session.test.js`;
- `governance-v2-view.test.js`, `governance-view.test.js`;
- `governance-v2-recovery.test.js`, `governance-v2-recovery-guards.test.js`.

Independent disposable stores and real workers also rechecked the original counterexamples under `SYNTHETIC_CONTROL`:

| Scenario | Observed result |
| --- | --- |
| Recover an OPEN task's undispatched intent through the numbered menu | Same effect/action digest; attempt=1, one source, one consumption, one worker, verifier PASS. |
| Pause, close, reopen and recover through the displayed menu | Zero workers on reopen; explicit recovery completes the original effect without another charge or duplicate execution. |
| EOF while A runs and the report opener waits | Console closes before opener release; A succeeds/PASS, no B effect, PAUSED, lease released, one PAUSE. Queued input creates no second task; repeated close and late opener completion leave the record unchanged. |

The seven new regressions use a registered SIGINT handler in an isolated child; the independent counterexample script checks EOF. This Linux review did not run full `verify:governance` or Lean parity. Windows full-suite results remain attributed to the Windows execution.

### 11.3 Actual Owner experience

In Windows PowerShell, the Owner created tasks, inspected details, switched tasks, approved execution, opened browser reports, accepted results, reopened from the task list and exited normally in one CLI session.

- Two software tasks each had one SUCCEEDED/verifier PASS effect, one consumption and one proposal source. Real local-channel receipts followed `APPROVE → ACCEPT`; each acceptance matched its candidate digest and the final page displayed ACCEPTED.
- A new v0.2 signal draft and a historical v0.1 signal draft remained unapproved with no effects or consumption. Viewing/opening/leaving them did not execute work. This added no new Owner signal-execution acceptance evidence.
- One software plan preview was discarded. Plan revision stayed at v1 with no new change receipt. Reopening accepted tasks retained their results without new execution records.
- Screenshots showed actual local `file:` reports with readable titles, state, results and links in the captured desktop viewport. Pending and accepted snapshots of the same software task matched the interaction sequence. Static pages do not refresh themselves.

Candidate, decision, raw proposal digests and ACCEPT bindings matched. The three v0.2 pages' 27 module bindings matched the reviewed build, as did the v0.1 page's seven execution modules. Review inspected the pages and embedded evidence. Referenced files under `runs/` were not attached and were not independently reread in this step. Narrow screens, every scroll position and physical Windows Ctrl-C were not added to the test scope. Scientific results and overall attention savings were not inferred from screenshots.

Original Owner HTML, receipts, terminal conversations and screenshots containing personal browser content stayed outside the public repository. This report records a deidentified acceptance account; automated evidence retains its synthetic labels.

### 11.4 Documentation closeout

Merge closeout synchronized the current README, STATUS, implementation-plan entry and this report. Sections 1–10 and the original engineering contract were retained. Runtime, tests, dependencies, protocols, Lean and existing evidence bytes were unchanged relative to the accepted candidate, so documentation closeout did not rerun runtime validation. Main differed from the original execution base only by the contract document, which the normal merge retained without changing the base.

The software adjustment menu still contained a nonblocking “prohibit new B fits” label. It was left for later authorized UI work rather than changing code during merge closeout. Phase 1 acceptance ended here; subsequent data/model integration required its own plan and authorization.
