# Governed Local Work v0.1 - Implementation and independent review

This file preserves the original Windows implementation record and adds an independent review on **30 November 2026 (Asia/Shanghai)**. Code review, a GitHub merge and acceptance of an individual delegation are separate events. The current repository integration status is recorded by [PR #2](https://github.com/ian-721/ados/pull/2); neither this report nor passing tests accepts an Owner's business result.

## Independent review of PR #2

### Scope and exact code identity

- Public repository: `ian-721/ados`.
- Base: `5df39ec34ee1395c2d95776537fef577bb7c6569`.
- Submitted candidate: `b95fbc443d7c69dbef65be2d9a25b97148f98fcd`.
- Reviewed code with corrective changes: [`fa6ac63af7d791722340a0c3a1910e85aab0a1c2`](https://github.com/ian-721/ados/commit/fa6ac63af7d791722340a0c3a1910e85aab0a1c2).
- Subsequent documentation changes explain this code; they do not change runtime behavior, schemas, dependencies, lockfile, old migrations or the Lean models.

The review inspected the pure authority model and Lean correspondence, receipt binding and real console, transaction admission, event replay, writer leases, effect dispatch, child completion/cancellation, recovery, profiles, independent verifiers and result views. It compared the public commit chain and files with the submitted candidate and independently built and executed the candidate on Linux. The original code was not accepted solely on the basis of reported Windows test totals.

### Findings and corrections

| Observed issue | Corrective change | Regression evidence |
| --- | --- | --- |
| An existing output-ancestor link was rejected only after `mkdir`, which could create directories outside the intended output location. | Validate the full local path before the first directory creation. | The linked outside directory stays empty; no worker starts and no candidate is produced. This is a check-order correction, not a new OS sandbox. |
| Projection rebuild captured events before acquiring its write transaction; a legitimate concurrent admission could be omitted, and the stale projection was committed before the final failure. | Read, validate, replay and compare inside the same `BEGIN IMMEDIATE`; failed final checks roll back. | A second connection cannot insert an admission inside rebuild; quota remains correct afterwards. An injected final-check failure leaves all prior projections and metadata intact. |
| A read-only consistency comparison could cross a legitimate heartbeat commit and falsely report drift. | Compare ledger-derived and materialized states in one SQLite read snapshot; nested verification reuses an enclosing transaction. | A real second-connection heartbeat during the comparison no longer produces false drift. This does not claim that all separate operations of the `status` command share one snapshot. |
| Synchronous profile setup could outlast its writer lease; the old host could still spawn after another holder took over and cancelled the task. | After setup and input checks, immediately recheck the current holder/fence, lease expiry and current authority before controlled spawn. | Replacement/cancellation during setup leaves the fixture unchanged by the worker and produces no completion receipt or worker launch. The check does not charge quota or issue another permit. |
| A known pre-spawn rejection could otherwise retain `DISPATCHING` indefinitely; an observation failure could leave a completion promise unhandled. | A current holder records the known zero-spawn failure using the existing observation path; setup consumption remains consumed. A replaced holder cannot append facts or release the new holder's lease. Child completion errors are handled and actual-handle cleanup is bounded. | Lease expiry without takeover leaves a terminal failed effect and the same store can complete a new delegation. A failed RUNNING observation closes the owned child without an unhandled completion. |

The last three execution changes preserve existing states and the current trusted-host design. They do not make a database transaction and an operating-system process launch atomic, provide a durable external fencing token to the worker, or guarantee termination of an arbitrary orphan process. Unknown execution after a real takeover remains conservative and can block later work.

### Independently executed verification

Environment: Linux x64, official Node **22.23.1**, npm **10.9.8**, Git **2.56.1**, locked dependencies and the official Linux SQLite prebuild. Lean **4.36.0**, commit `611c117bfaf7b7ae1cfcf246ce6fba31e8f509e9`, was installed locally for this review without changing a global toolchain. The official Node and Lean archives were checksum-verified. No dependency or lockfile update was made.

The integrated command was `npm run verify:governance` in `prototype/ados-local`, with the pinned Node and Lean tools on PATH. It completed with exit code **0** after the final code changes.

| Check | Submitted candidate, independent Linux run | Reviewed code, independent Linux run |
| --- | --- | --- |
| Typecheck and clean build | PASS | PASS |
| Main tests | 213 total: 205 passed, 0 failed, 8 Windows-only skips | **221 total: 213 passed, 0 failed, 8 Windows-only skips** |
| Browser-extension tests | 20 passed | **20 passed**, 0 failed/skipped |
| Original TS/Lean comparison | 54 scenarios / 90 decisions, exact match | **54 / 90**, exact match |
| New governance TS/Lean comparison | 36 scenarios / 60 decisions, state/quota/effect snapshots match | **36 / 60**, exact match |
| Frozen contract/schema checks | 9 passed | **9 passed**, unchanged pins |
| Bounded business scenarios | 10 passed | **10 passed**, explicitly `SYNTHETIC_CONTROL` and `OWNER_ACCEPTANCE_PENDING` |

The eight new main tests cover the review findings and their direct regressions. The Windows-only cases retain their platform guards; they were not rewritten or presented as Linux passes. The earlier Windows report below remains evidence reported by the implementer for the original candidate, not a Windows rerun of this corrective commit.

The final independent raw verification log has SHA-256 `9c7318b7aad83a496db54af2958d232bc2206113650f908939c6d62fc32e64d0`. Runtime stores, synthetic run data and raw local logs remain outside the public source tree; the review handoff retains the raw log. Its provenance and numbers are distinct from the original Windows log below.

Lean is a development-time check of the small formal model and finite TS/Lean correspondence. Runtime admission executes TypeScript. These successful checks do not prove all TypeScript traces, SQLite behavior, the OS process boundary, authentication, remote adapters or scientific correctness. The review's discovered integration issues are examples of that distinction.

### Remaining bounded limitations

- The governance entry controls two fixed local workers. There is no open-ended model planner or general external ActionProposal input connected to this entry. Older compiler, Codex, browser and Forge assets remain separate paths, not newly validated integrations.
- The local OS user and host remain trusted. A real TTY and actor/card binding are not cryptographic identity or isolation from malicious code under the same UID.
- Recovery recognizes independently verified complete fixed-worker artifacts; it does not independently observe an old process's exit. Live cancellation uses the actual owned child handle. Unknown results are not silently retried.
- If initial schema setup is interrupted after an early migration but before the governance store marker, reopening fails closed with `STORE_KIND_MISMATCH`. There is no automatic repair for that partial first installation; old stores must not be reclassified to work around it.
- Committed time floors survive restart. A clock observation that never became part of a committed event does not survive a crash.
- The quota counts logical effects, not money, CPU time or arbitrary resource consumption. Human attention reduction remains a design objective; no study of total human effort was performed.
- No real Windows Owner approval/acceptance was generated by this independent run; all self-executed business controls were explicitly synthetic. A source merge does not turn those controls into real Owner decisions.
- No live Chrome/Native Host integration, private repository, Slurm/VASP, instrument control, release or deployment was exercised by this review.

## Original Windows implementation record (historical)

The following record describes the original implementation and pre-publication inspection. Its statements about an untouched main branch and no remote publication are historical, not the current integration status.

Status: `CANDIDATE_READY_FOR_OWNER_REVIEW`. Owner acceptance remains `OWNER_ACCEPTANCE_PENDING`. This is a local candidate under the supplied implementation contract, not a publication or production-readiness claim.

### Binding and provenance

- Repository: `https://github.com/ian-721/ados`; origin verified at startup and readback. Public main readback remains the fixed base.
- Fixed base and initial source HEAD: `5df39ec34ee1395c2d95776537fef577bb7c6569`.
- Isolated branch: `codex/ados-governed-local-work-v0.1`; package: `<WORKTREE>/prototype/ados-local`. Original main checkout was clean and remains untouched.
- Implementation candidate commit: `c04e70b0fe68301fc4a246d54887291dfc8914a8`; tree: `852dd3644703d6b8928c8773c14e0a4d795a15a0`. The subsequent report-only commit is read back in the final reply and ignored runtime binding, avoiding self-reference.
- Contract exact bytes SHA-256: `fb2aed68fe799ba06eb4124f80bae67a4cb871bd88e33ec23b124e2f82503ab2`.
- Architecture input exact bytes SHA-256: `eb229fe128e3b0104df903ce18e09746fdaf46572dd865272616c90a080eb121`.
- Lean source ZIP SHA-256: `6c9f1b0528a09e7ae231ad5a4825ba6959301e48efbac1e556f5560dbfd0d438`.
- Owner-first preview SHA-256: `83bea6e3822c323ee1e8b6121dbee95c553470b29005ca168f570a19573baced`.

Archive extraction rejected absolute paths, traversal and symlinks. The exact handoff documents and historical verification log remain in ignored `.ados-local/governance-handoff/`, not in versioned public content.

The 13-file Lean overlay was restored in local commit `11f37164534f3bd55ffb6ee269136d7e8352eb73`. The locally available reported original `3bfaa180a3d89fe511bd28825c44af6409a4cb42` was checked byte-for-byte: both entire trees equal `c7e6b93ae2b677c960e261e43794a3f71001301c`. This is a new recovery commit; no remote recovery claim is made. Base README and package scripts were preserved additively. Original Authority/Main, toolchain pin, 54 scenarios and legacy tests remain; only shared strict parser extraction and stronger allowed-axiom checks affect the old implementation path.

The saved Owner-first preview is used for the goal → scope → limits → consequences → pending decisions → delivery/acceptance sequence, cream/green colors, card typography and folded technical evidence. This is display reconstruction from the saved preview, not recovery of the full reported card commit. Preview Chrome/native stubs and synthetic approval bindings were not copied into runtime.

### Actual implementation

One existing CLI dispatches `governance`, one Coordinator owns controlled work, and the existing EventStore owns the `events` ledger. Explicit opt-in migration 0007 introduces fresh governance stores; old migrations 0001–0006, vendor snapshots, Chrome/native implementation and lockfile are unchanged. Legacy EventStore remains maximum version 3; legacy intake remains through version 6.

New pure generic authority and the small Lean model are used by real transactional admission/control. The Coordinator pins actual executable module bytes, Node identity and lockfile; rechecks actual inputs at admission, dispatch, recovery and acceptance as applicable; spawns only the fixed Node worker with ignored stdin/minimal environment; independently verifies artifacts; and never derives approval from worker text.

The signal profile computes actual JSON/SVG/HTML from the frozen synthetic CSV. A: n=5, a=2, b=1, SSE=0; B: n=5, a=3, b=2, SSE=0. The software profile creates a disposable Git fixture only after approval, applies the exact subtraction-to-addition patch, runs independent positive/negative/zero tests, and generates a real diff. Neither profile calls a model, network, paid service or another product repository.

See [the architecture and formal correspondence](GOVERNANCE_ARCHITECTURE_V0.1.md) for exact state, transaction, recovery, trust and G01–G16 test mappings.

### Environment and verification

Windows x64; Node `22.23.1` (ABI 127); npm `10.9.8`; Git `2.54.0.windows.1`; TypeScript `6.0.3`; better-sqlite3 `12.11.1`, SQLite `3.53.2`. Installation used `npm.cmd ci --ignore-scripts` followed by the separate official `prebuild-install` command. No native build fallback or dependency upgrade occurred.

- Native addon SHA-256: `c4b95a94a963258a9ef41b12fd3bb86f0b08a2ac5c5b499fe94de57a5443682d`.
- Lockfile SHA-256: `258b484e5a710a9bd4d343f45913253616601f3a818736db07dc7c840a5e2151` (unchanged).
- Task-local Lean `4.36.0`, commit `611c117bfaf7b7ae1cfcf246ce6fba31e8f509e9`; no global default changed. Official Windows ZIP SHA-256: `5af5f955df6cfe37082d71c56c7d47fe620faa9f59e14b917b43976c08dc676b`.

The authoritative `npm.cmd run verify:governance` completed with exit 0:

| Check | Actual result |
| --- | --- |
| Typecheck and clean build | PASS |
| All compiled `dist/test/*.test.js` | 213 passed, 0 failed, 0 skipped |
| Original actual TS/Lean parity | 54 scenarios / 90 decisions, exact match |
| New actual TS/Lean parity | 36 scenarios / 60 decisions; state, quota and effects match |
| Actual Lean kernel/build and transitive axiom audit | PASS; only `propext`, `Classical.choice`, `Quot.sound` allowed; no sorry/custom axioms |
| Existing browser-extension offline tests | 20 passed, 0 failed, 0 skipped |
| Existing verify-contracts | PASS; all 9 pinned snapshots and fixture schemas/semantics |
| Bounded synthetic-control artifact generation | 10 separate real scenarios, all expected outcomes |

The full log is `.ados-local/governance-v1/verify-governance.log`. Full verification was run once on the integrated candidate. Subsequent display-only corrections distinguish historical accepted artifacts that have become UNKNOWN and exclude synthetic fixtures from the real Owner restore menu. Fresh TypeScript compilation and only the directly affected view tests passed: 6/6, 0 failed/skipped. These changes do not alter worker, verifier, authority, storage or candidate identities.

Real tests include concurrent final-quota requests in separate processes, stale fencing and replay, actual child cancellation/close, a deliberately failed kill with bounded UNKNOWN followed by actual exit, orderly pause on shutdown, actual host process exit after atomic artifacts but before terminal observation, and re-opening that store without a second worker start. Receipt absence stays UNKNOWN; damaged output cannot produce an eligible candidate. Tests use separate named instances and synthetic controllers. Barrier waits are labelled `INJECTED_CHECKPOINT_WAIT`, not measured natural computation.

Not run: actual Owner approval/acceptance, live Chrome/Native Host registration, Codex/Forge providers, remote publication, Linux runtime or other platform matrix. There were no skipped tests in this Windows offline run. These exclusions are not claims that those integrations work.

### Product inspection

The actual `npm.cmd run governance` entry opened a real TTY menu and exited with `q`, exit 0. No task was approved or accepted during that inspection. The exact `npm.cmd run governance -- status gov:20cce845-eb80-4f7e-8cf6-42a3f3a2ae14 --json` entry returned the expected shared view and pending acceptance, exit 0. Its readback is `.ados-local/governance-v1/review/status-entry-readback.log`.

The actual static result file was opened in installed Chrome `158.0.8127.88`, using explicit 320×900 and 1280×900 CSS viewports. Full-page captures were inspected: text wraps without visible horizontal clipping; the actual A/B charts load; control, execution, candidate and pending acceptance are distinct. Screenshot files are `.ados-local/governance-v1/review/normal-320.png` and `normal-desktop.png` (2× capture dimensions). The visual record is `review/visual-review.json` under the same runtime root. No web server was used. The candidate tab remains open; DevTools is closed.

The ten existing scenario snapshots were refreshed through read-only state reads after the display correction; each database hash was unchanged. `review/snapshot-refresh.json` records that readback. No business scenario was rerun to obtain refreshed HTML. Real interactive Owner approval, pause/cancel decisions and acceptance remain for the Owner; automated process tests cannot substitute for that experience.

### Actual artifacts and Owner steps

Primary analysis snapshot: `.ados-local/governance-v1/views/gov_20cce845-eb80-4f7e-8cf6-42a3f3a2ae14.html`.

Primary software snapshot: `.ados-local/governance-v1/views/gov_ce8e32b6-f51d-46a9-a857-ffe3957e04f4.html`.

The numeric JSON, fixed SVG/HTML, completion receipts, repaired source, independent test record and real diff are linked from the snapshots. `.ados-local/governance-v1/scenario-results.json` is a derived verification index, not another state authority. Recovery, deliberately unknown, corrupt-output and changed-input fixtures retain their separate ignored test stores. Primary interactive storage is always `.ados-local/governance-v1/state.sqlite`.

From `<WORKTREE>/prototype/ados-local`, in the Owner's own PowerShell terminal:

```powershell
npm.cmd run governance
```

Choose 1 for signal analysis or 2 for the fixed software repair. Read the actual card, including input, permitted scope, 60-minute expiry, effect-count cap and the consequences of starting. Enter `approve` to record your decision and immediately start real work. Within scope, subsequent steps proceed without another approval. `inspect` refreshes the same read model; the console prints the actual snapshot path.

Use `pause` to close new admission while the admitted step finishes; `resume` rechecks the same grant and scope. `restrict B` removes B; `restrict quota 1` lowers the cap without refunding consumed effects. `cancel` requests termination and separately reports actual exit or UNKNOWN. `quit`/Ctrl-C use orderly pause. A normal fit is very short; the stable cancellation window in automated tests is explicitly injected.

To recover your own delegation, choose 3 or use `npm.cmd run governance -- open <delegation-id>`. Opening observes and displays; it does not approve or run. An OPEN task with prior valid approval can use explicit `continue`; a PAUSED task needs `resume`. An expired grant or changed input/method requires a new delegation. Synthetic verification records are inspection evidence, not your real approvals; create a new Owner task for the interactive experience.

`npm.cmd run governance -- status <delegation-id> --json` reads the shared versioned view without permission changes, migration or work. SQLite may create its WAL/SHM locking sidecars when opening a previously closed WAL store read-only; it does not mutate ledger/projection content. No server is started. HTML is a timestamped, escaped read-only snapshot with no authorization controls or background connection.

After independent checks yield a current candidate, enter `accept` or `reject <reason>`. Acceptance is bound to the displayed current revision/full digest and rechecks files. A changed display requires a fresh explicit command. Closing a console is never acceptance. Automated accept/reject tests are unmistakably synthetic and cannot establish real Owner acceptance.

### Limits and stop boundary

The local trust profile assumes a trusted host/OS user and does not isolate arbitrary malicious same-UID code. A TTY receipt records local interactive presence, not institutional identity. Unknown orphan processes are not killed or recognized from PID alone. Lean proves the stated sequential model, not SQLite, the complete TypeScript program, scientific discoveries or attention savings. The hard quota unit is logical business effects, not money or compute.

Final staged range and freeze checks passed. The signal fixture has a local `.gitattributes` rule under its allowed fixture directory to preserve the contract-required LF bytes on Windows checkout. Original worktree and unrelated tasks are untouched. No push, PR, merge, tag, release, deployment, global rule change, Native Host registration or private task operation occurred. After the final local candidate commit and readback, work stops for Owner experience; no next phase is authorized.
