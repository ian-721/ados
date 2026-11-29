# Governed Local Work v0.1 — implemented architecture

This document describes the bounded local governance implementation and its
failure boundaries. The [implementation report](GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md)
records exact candidate identities, executed checks and Owner handoff; the
[system design](../../../docs/DESIGN.md) explains the broader responsibilities.
No synthetic control or passing verifier constitutes real Owner acceptance.

The implemented path is one existing CLI command, one governance Coordinator,
one append-only event ledger, two fixed local profiles and one shared read model.
Automatic scenarios use synthetic controls. Real Owner interaction and acceptance
remain separate from implementation and test completion.

## Scope of the authority claim

The new route implements finite **task-scope grants**. One local Owner decision
can permit several exactly bound actions; every effect still passes current-state
checks. The retained mail example separately models **exact-action approval** of
complete content and a simulated send. It does not send real mail. Neither route
implements an arbitrary natural-language permission compiler, general IAM,
multi-party delegation or authority over credentials outside its controlled path.

The two fixed workers make authorization part of a real execution mechanism.
There is no open-ended LLM Agent, remote Slurm submission, instrument integration
or general execution-adapter framework in this route. A successful bounded
interaction demonstrates how repeated checks can move into the system; it does
not measure a reduction in total human attention or coordination.

## Modules and responsibility

All paths below are relative to the package root.

| Module | Responsibility |
| --- | --- |
| `src/authority/governance.ts` | Domain-neutral pure admission, exact logical-effect recognition, grant restriction and resume semantics. No sample, mail or fixture-file special cases. |
| `src/authority/wire.ts` | Shared raw JSON syntax, decoded duplicate-key and Unicode checks; domain schemas remain separate. |
| `src/coordinator/governance.ts` | Sole orchestration path: pinned implementation, immutable stored worker requests, controlled child handles, reconciliation, candidate formation and orderly close. |
| `src/governance/console.ts` | TTY-only Owner commands and fresh displayed-card receipts, reached through the existing CLI dispatch. |
| `src/governance/view.ts`, `src/evidence/governance-report.ts` | Shared read-only console/HTML projection, explicit control/execution/acceptance dimensions, escaping and scoped artifact links. |
| `src/governance/storage-types.ts` | Versioned seed, receipts, grants, effects, candidate and durable projection shapes; canonical card/candidate digests. |
| `src/governance/storage-reducer.ts` | One event reducer used for append validation, replay and projection consistency. |
| `src/storage/event-store.ts` | Existing event ledger, canonical hash chain, transactions, governance binding dispatch, leases and materialized projections. |
| `src/profiles/governance-profiles.ts` | Two fixed profile templates, input and worker-request schemas, local path containment and immutable constants. |
| `src/profiles/governance-worker.ts` | Fixed computation/patch worker, atomic artifacts and completion receipt; no governance DB or Owner capability. |
| `src/profiles/governance-software.ts` | Disposable Git fixture setup and Git invocation with isolated configuration. |
| `src/profiles/governance-renderer.ts` | Fixed escaped signal SVG/HTML rendering. |
| `src/verifiers/governance-profiles.ts` | Independent actual-file checks, signal oracle, separate software test subprocess and real diff. |
| `formal/authority/Governance.lean`, `GovernanceMain.lean` | Small sequential authority model, kernel-checked theorems and independently executed JSON scenarios. |

The existing `src/cli/index.ts` dispatches `governance`. The console holds the
Coordinator; workers receive only a serialized fixed request and optional test
checkpoint IPC. No worker receives the Owner control object, terminal stdin,
database handle or unrestricted environment.

## Versioned records and binding

`governance-delegation/v0.1`, `governance-action/v0.1`,
`governance-event/v0.1` and `governance-view/v0.1` are independent of the legacy
Objective/Git evidence formats. Unknown versions fail closed. Signal artifacts
are scientific-profile outputs, not fabricated Git Evidence.

The immutable seed binds the delegation ID, goal, profile ID/version/digest,
execution profile, input identities, output requirements, proposed scope, quota,
trust profile, pinned Owner actor and synthetic scenario label. A profile template
digest identifies declared template values. The Coordinator separately hashes the
Node executable, fixed worker/profile/renderer/verifier modules, shared wire and
canonical modules, lockfile, exact implementation-contract digest and public base.
That implementation binding is checked before admission, dispatch and recovery
verification, including acceptance readback. An existing task does not silently
adopt a changed verifier. The lockfile identifies dependency versions; this is not
an OS-level attestation of every file installed under `node_modules`.

An action binds `delegation_id`, `logical_key`, `actor_id`, `kind`, `resource`,
`input_digest`, `method` and `params_digest`. The common authority compares the
complete values. A profile checks their concrete meaning and preimages; the core
does not infer permissions from a display hint, filename or matching hash alone.

A grant binds issuer, subject, delegation, exact allowed action scopes, validity
interval and maximum logical business effects. Its ID is derived from the
APPROVE receipt ID; that receipt and grant are committed together. Approval grants
60 minutes, with an exclusive expiry boundary. Restrictions and resumes do not
renew it. The quota is a count of logical business effects, never money or a
claimed CPU/resource hard limit.

Receipts bind the displayed full digest, delegation, expected revision, explicit
action, issued time, actor and controller. The API rejects stale revision/digest
pairs and altered reuse of a receipt ID; exact duplicates are recognized without
reapplying a decision. Candidate acceptance uses the candidate digest, not a
previous approval-card digest.

`revision` orders Owner decisions; `requirements_revision` changes when the
requested scope shrinks. Historical effects retain their original admission
revision and immutable action even when the current candidate excludes them.

## Authority, controls and result dimensions

Policy distinguishes `ALLOW`, `NEEDS_DECISION`, `DENY` and
`UNKNOWN_OR_UNSUPPORTED`. Admission separately returns `ADMITTED`, `EXISTING` or
`REJECTED`. `EXISTING` only recognizes an identical stored request; it never grants
a second dispatch or consumes another slot. Reusing a logical key with changed
input, actor or parameters is `EFFECT_KEY_CONFLICT`.

Control state is `OPEN | PAUSED | CANCELLED | ACCEPTED`. OPEN alone grants nothing.
PAUSE blocks new business admission; the admitted worker may finish, but the next
worker cannot start. RESUME only opens a paused task after current permission,
input and uncertainty checks. It cannot revive CANCELLED/ACCEPTED or enlarge a
grant. RESTRICT removes exact scopes and/or lowers the ceiling, including below
already consumed quota; prior consumption remains recorded without refunds.
CANCEL closes business authority and requires a separately observed stop outcome.

Control state, execution facts and result/acceptance state are separate. Process
success is not verification PASS; PASS is not a candidate until all current scope
requirements and disposition obligations are satisfied; a candidate is not
ACCEPTED until its current digest/revision receives an explicit Owner decision.
REJECT records the candidate and reason without changing execution success,
expanding authority or automatically rerunning work. If a previously accepted
artifact later fails readback, the acceptance event stays historical while the
view separately reports the current verification failure/uncertainty. An excluded
historical effect does not mislabel an otherwise valid current-scope candidate.

## One store, one ledger and compatibility

The new runtime store is `.ados-local/governance-v1/state.sqlite`. An explicit
`storeKind: 'governance-v1'` opens or creates this new class of store. The immutable
marker is `governance-store/v0.1`. An existing unmarked/legacy database is rejected
with `STORE_KIND_MISMATCH` before governance migration. A legacy constructor also
rejects a governance-marked store.

Only migration `0007_governance_v1.sql` is new. Historical migrations 0001–0006
and vendor snapshots retain their bytes. The legacy EventStore constructor still
uses maximum migration 3; older callers that omit the migration maximum retain
their previous 1–6 range. Governance explicitly requests 7. A read-only constructor
checks existing migration identities and schema; it does not apply migrations,
create a missing store or establish new business permission.

First initialization is not an all-migrations-or-nothing operation. If a new
database is interrupted after an earlier migration but before migration 0007
commits its kind marker, a later governance open rejects the unmarked database
with `STORE_KIND_MISMATCH`. No delegation has been created at that point. This
version does not automatically adopt, repair or delete that partial store. This
availability boundary must not be described as recovery of an existing task.

Governance uses the existing append-only `events` ledger and hash chain. Events
use `governance.v1.*`, `gov:` subjects and a `governance-binding/v0.1` envelope with
subject kind, delegation, immutable pinned digest and event revision. Controlled
append/verify/replay dispatch sends legacy identities through the unchanged legacy
binding rules and governance through its immutable seed and versioned reducer.
A namespace string alone is insufficient to select a binding.

`governance_delegations`, `governance_effects` and `governance_leases` are
materialized projections; `governance_store` is the kind marker. They are not a
second event authority. Effects have a unique `(delegation_id, logical_key)` and
globally unique effect ID. Rebuild clears the reconstructible projection tables
used by the existing EventStore, including the three governance projections,
then replays the same ledger. It preserves events and the store-kind marker.
Consistency checks compare projection JSON, indexed effect identity/status and
lease columns with independently replayed events.

Rebuild reads and validates the event stream, clears/replays projections and
checks the resulting consistency inside the same `BEGIN IMMEDIATE` transaction.
A failed replay/check rolls back the projection changes. Projection consistency
checking uses one database snapshot, including on a read-only store, so a
concurrent writer cannot make that comparison mix rows from different commits.
These are database consistency properties; they do not authenticate the host or
attest external processes.

## Transaction and writer semantics

Admission executes under the existing `BEGIN IMMEDIATE` transaction: reread the
lease/fence, revision, grant, input identity and quota; resolve deduplication;
reserve one logical effect; append its event and update projections atomically.
The Coordinator supplies the fixed-profile input check inside both admission and
dispatch. No subprocess is launched inside the database transaction.

Dispatch rereads the stored immutable action and current authority. Its already
reserved slot is not charged twice. The store-wide active-effect check blocks
new dispatch while a recorded effect is DISPATCHING, RUNNING or UNKNOWN, or has
an unresolved cancellation. It constrains the recorded execution path; it does
not prove physical exclusion of every unobserved process on every host.

`DISPATCHING` is durably recorded before launch. Trusted software-fixture setup
may perform synchronous local Git operations. After setup, immediately before
`spawn`, the Coordinator rechecks the current lease/fence, authority, clock and
bound action/input/implementation. A stale or expired holder must not start a new
worker merely because an earlier dispatch admission passed. The final guard is
still separate from OS process creation: **SQLite commit and OS spawn are not
atomic together.** Interruption between those operations is reconciled rather
than assumed to be harmless or safe to retry.

The final guard does not charge quota again or append a reusable dispatch permit.
If setup has occurred but launch is refused, the same still-current holder can
record FAILED with `worker_not_started`. Already performed setup retains the
CONSUMED reservation; it is not presented as untouched or refunded work. A holder
replaced by takeover cannot write that observation or release the new lease.
If the actual child was started but recording RUNNING fails, cleanup uses that
owned child handle and a bounded wait; a cleanup request is not a confirmed stop.

A lease has holder ID, expiry and increasing fencing token. An old holder cannot
write after takeover. Loss of ownership stops further dispatch; cleanup cannot
turn a stale local handle into permission to append under the old fence.
Observation is a restricted path that can record exits, artifacts and late facts
after authority closes; it still checks the current writer/fence and cannot
reopen the grant or dispatch business work.

Host time, not request payload time, supplies admission time. A private in-process
high-water mark includes governance clock reads during rejected requests and
writer checks. Rollback below that mark or durable `last_seen_ms` blocks new
admission. Subsequent committed events include `observed_time_floor_ms`; replay
preserves that durable lower bound. A never-committed observation cannot survive
a host crash; only the floor carried by committed events is durable. Expired
grants are not extended. Synthetic scenarios use an explicitly labeled manual
clock; malformed raw actions are rejected before any clock read or database mutation.

## Effects, cancellation and recovery

Effect state follows the finite transition rules below; terminal history is
retained and further observations cannot silently rewrite its terminal state.

| State | Possible next states |
| --- | --- |
| `INTENT_RECORDED` | `DISPATCHING`, `NOT_SENT` |
| `DISPATCHING` | `RUNNING`, `UNKNOWN`, `SUCCEEDED`, `FAILED` |
| `RUNNING` | `SUCCEEDED`, `FAILED`, `CANCELLED`, `UNKNOWN` |
| `UNKNOWN` | `RUNNING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `NOT_SENT` with sufficient evidence |
| `NOT_SENT`, `SUCCEEDED`, `FAILED`, `CANCELLED` | Same terminal state with appended factual observations |

`cancel_status` (`NONE/REQUESTED/CONFIRMED/FAILED/UNKNOWN`) and
`verification_status` (`NOT_CHECKED/PASS/FAIL/UNKNOWN`) are separate. Reservation
is released only for an effect proven NOT_SENT while still RESERVED. Consumed or
uncertain work is not automatically refunded.

The fixed worker writes each artifact to a new temporary file, atomically renames
it and writes a bound completion receipt last. The receipt contains effect,
attempt, profile, input, method, resource and complete output identities. It is a
reconciliation clue; the independent verifier rereads the actual input and every
allowed artifact before producing PASS. Missing receipt yields UNKNOWN; damaged
or mismatched output fails verification. Neither condition permits blind retry.

CANCEL and removal of a resource commit disposition requirements with the control
event: an unsent INTENT becomes NOT_SENT and releases only its reserved slot; an
already dispatched effect records REQUESTED. Completed effects keep their facts.
Lease takeover marks unobserved dispatched/running effects UNKNOWN before any
new attempt. A new holder rechecks artifacts; it never kills a PID merely because
that PID appeared in a historical event.

A complete receipt plus successful independent verification can recover the
logical result of an existing effect. It is not an independent cross-host
process-exit observation. Recovery may resolve the completed effect's logical
disposition from those artifacts; its cancellation fields must be read together
with the evidence, not interpreted as proof of remote process termination.
The current implementation has no general orphan-process census or termination
guarantee. The trusted fixed worker's behavior remains part of this boundary.

The real fault-injection host exits after the owned worker closes with complete
atomic artifacts but before committing the terminal observation. A fresh process
recovers the same effect/attempt after independent verification without another
worker launch. Missing or damaged output remains UNKNOWN or verification failure;
there is no retry hidden behind a new effect ID.

Live cancel uses the actual owned child handle. It waits up to five seconds for
exit/close, then records UNKNOWN if no exit is confirmed instead of claiming a
stop. The fixed worker does not spawn descendants. Actual close records the exit,
verification and output snapshot; a request or sent signal alone is not
confirmation. The synthetic checkpoint label remains in the observation.

Normal console exit/Ctrl-C stops further launches and commits PAUSE for
unfinished approved OPEN work before waiting for admitted work. Test-only
checkpoint waits are released on orderly close so they cannot strand shutdown. Forceful host termination takes the recovery
path instead of fabricating a graceful observation.

Candidate effect IDs are exactly the successful, independently checked effects
in the current scope. The stored candidate artifact set must equal their verified
artifact union and its summary is derived from those observations. Additional,
missing, duplicate or counterfeit artifact identities are rejected. A late
conflicting terminal observation preserves execution history, marks verification
UNKNOWN and removes candidate eligibility. Acceptance rechecks actual files and
then requires the still-current candidate digest and revision.

## The two fixed profiles

The signal profile reads the exact UTF-8/LF synthetic CSV under
`test/fixtures/governance/signal/measurements.csv`. It authorizes at most two
`signal.fit` effects, one for each initially selected resource. The worker
computes OLS with intercept and writes JSON, SVG and HTML. The verifier separately
computes normal-equation and residual relations from actual input; it does not
call the worker's fit function. The frozen fixture yields A `(n=5,a=2,b=1,SSE=0)`
and B `(n=5,a=3,b=2,SSE=0)`, with absolute tolerance `1e-10`. CSV shape, finite
numbers, observation counts and nonzero variance are checked. Removing B excludes
its completed result from the current candidate while retaining its history; A
remains usable only with the same input, method and successful verification.

The software profile authorizes one `software.apply_fixed_patch` effect. Only
after approval/admission, trusted setup creates a disposable Git repository with
no remote, no user template/hooks and no inherited global/system Git configuration.
The worker only changes the fixed subtraction expression to addition. An independent
Node subprocess runs positive, negative and zero tests; the verifier checks the
unchanged test bytes, exact file set, baseline and actual Git diff. This is a fixed
repair example, not a claim that a model independently diagnosed or wrote code.

Profile requests have exact keys and local absolute paths. Existing symlink
components and path escapes are checked before creating an effect output
directory, and profile/verifier paths are checked again at their own boundaries.
This ordering prevents directory creation through an already-linked output path;
it is not protection against an arbitrary same-user process racing filesystem
changes. Worker subprocesses use the pinned Node executable, a fixed
worker module, `shell:false`, no Owner stdin and a small environment allowlist.
No profile invokes a network, model or paid service. These checks constrain the
trusted fixed worker; they are not a system sandbox against arbitrary code
running under the same OS user.

## Owner surface and read-only snapshots

The single product entry is the existing CLI's `governance` command.
Real control requires stdin and stdout TTY presence and an explicit local action;
non-TTY input must yield `OWNER_CHANNEL_REQUIRED`. `os_user_presence` records the
limited local-host assumption, not cryptographic human identification. Synthetic
controllers are only supplied by tests and must remain visibly
`SYNTHETIC_CONTROL`; no public `--yes` or environment-variable approval exists.

The Owner-first order is goal → scope → limits → click/action consequence → pending
decision → delivery/acceptance, with technical detail secondary. Result HTML is
only a snapshot of the same read model, with generated/observed times, escaped
text and no approval controls or background server. Worker output is never parsed
as a control instruction; terminal control characters must be escaped. Missing
information is not rendered as “none,” and scope hints are not grants.

`src/governance/console.ts` creates receipts only for explicit TTY commands. It
checks the actual displayed full card against current state before approve,
resume, restriction or acceptance; stale displays are refreshed without recording
the requested decision. Stop commands apply to freshly displayed current state.
The menu creates one of the fixed profiles or opens an existing delegation.
`approve` starts real work; `continue` advances an already OPEN approved task;
`pause`, `resume`, `restrict B`, `restrict quota N`, `cancel`, `inspect`,
`accept` and `reject <reason>` retain their separate meanings.

`governance status <id> --json` reads and verifies the existing ledger/projections
through a read-only store, even without a TTY. Its projection consistency check
compares replay with the stored projections in one read snapshot; the command's
separate chain check and final record read are not one shared command-wide
snapshot. `governance open <id>` acquires the writer lease and reconciles but never automatically starts or resumes a worker.
The Owner explicitly continues or resumes eligible work. Ending the console does
not accept the candidate.

`src/governance/view.ts` produces the same `governance-view/v0.1` for console and
HTML. `src/evidence/governance-report.ts` writes a timestamped snapshot under
`views/`; links are constrained to that delegation's verified artifacts. HTML
escapes supplied text, contains no script/button/form/iframe, and sets a restrictive
Content Security Policy. The saved Owner-first preview supplies visual expression
only: cream/green colors, typography, section order and folded technical evidence.
Its Chrome/native stubs and fixture approvals are not part of runtime authority.

## 形式对应 / formal correspondence

The new model is deliberately small and domain-neutral. `Authorized` is a
relational specification; `allowed_iff` relates it to the executable Boolean
check. The theorem domain assumes validated wire objects, profile-approved exact
scope identities, a trusted host/controller and the supplied trusted time flag.
It does not prove the digest preimages, cryptographic collision resistance,
profile physics, SQLite or OS process behavior.

| Human meaning | Lean theorem | TypeScript function | Actual focused test |
| --- | --- | --- | --- |
| Inactive/terminal delegation cannot newly admit | `inactive_cannot_new_admit` | `evaluateAdmission` / `evaluateLogicalAdmission` | `G05/G06 inactive and terminal controls never admit new effects` |
| Restriction does not increase admissible actions | `restrict_does_not_increase_admission` | `restrictAuthority` | `G06 restriction monotonically shrinks exact scopes and quota without refunds or extension` |
| Resume cannot revive cancellation or increase grant | `resume_cannot_revive_cancelled`, `resume_does_not_increase_grant` | `resumeAuthority` | Same G05/G06 focused test |
| Exact duplicates do not consume again or create a second admission | `duplicate_does_not_consume`, `repeated_admission_is_existing` | `evaluateLogicalAdmission` | `G08 duplicate recognition consumes nothing and cannot authorize redispatch after cancel` |
| New admission has current-revision subject/scope authorization | `admitted_has_current_authority`, `allowed_iff` | `evaluateAdmission` | G01/G02 positive admission, G03 binding changes, G11/G14 current revision/time/unknown checks |
| The system really has a permitted successful path | `positive_admission` | `evaluateAdmission` | `G01/G02 generic authority requires grant and admits a positive bounded request` |

Restriction monotonicity compares the same action, time, prior consumption and
other conditions, with each state using its own current revision. It does not
compare stale and fresh confirmations as though they were the same approval.
The actual storage reducer calls `restrictAuthority` for an existing approved
grant and `resumeAuthority` after runtime-specific guards. Restriction before
approval only narrows the proposed template; it creates no grant. The Lean
transition is sequential; G07/G15 real SQLite tests establish the bounded runtime
concurrency/fencing evidence rather than claiming a SQLite proof.

`test/governance-parity.ts` feeds shared scenarios to the actual TS core and actual
Lean executable, comparing admission status and state/quota/revision/scope/effect
snapshots. It does not compare two copies of an expected-answer table. TS tests
also assert that denial/recognition does not mutate state. Finite parity is not a
complete TS-to-Lean refinement proof. Kernel checks inspect transitive axiom
requirements and allow only standard `propext`, `Classical.choice` and `Quot.sound`.

The original 13-file mail authority package was restored before the governance
extension. Its model/executable, complete mail binding, Owner/Agent separation,
grant-ID nonreuse, terminal grant properties and all original scenarios remain;
the integrated source then extracts the shared strict wire parser. This describes
source recovery and retained semantics, not unchanged bytes for every file after
the extension. Shared `wire.ts` rejects duplicate decoded keys and invalid
Unicode before state change. The old mail wrapper explicitly retains its unsigned canonical
safe-integer token policy; scientific output schemas independently allow valid
finite negative/fractional values. Lean remains pinned to 4.36.0 with no third-party
Lean libraries and no global default changes.

## Contract coverage map

This map identifies executable evidence, not an additional test runner or a claim
of real Owner acceptance. Actual final command outcomes and platform exclusions
belong in the implementation report.

| Contract | Existing test surface and checked facts |
| --- | --- |
| G01 | `governance.test.ts`, `governance-profiles.test.ts`, `governance-storage.test.ts`: no grant, admitted effect, worker output or initialized software fixture before approval. |
| G02 | Integration and profile tests: real A/B JSON/SVG/HTML and real fixed software patch/diff/tests; one approval, no repeated worker start, acceptance pending. |
| G03 | Authority/storage/profile/integration tests: actor, input, method and resource mismatch fail before mutation; replacing actual input before admission spends no quota; changed implementation pins block recovery/acceptance. |
| G04 | Retained authority tests plus governance authority/storage/profile tests: raw duplicate/extra/illegal fields reject without quota/state change; later valid requests succeed. |
| G05 | Storage transaction tests and actual cancellation integration: cancel before admission/dispatch yields zero sent work; later cancellation retains the real effect. |
| G06 | Integration/storage tests: current worker may finish on pause; resume preserves grant and expiry; pre-admission, after-A, completed-B and running-B restrictions retain appropriate history and A applicability; orderly close does not start B. |
| G07 | `governance-storage-race.ts` launched by storage test: two real processes contend for the final slot under BEGIN IMMEDIATE; exactly one reserves it. |
| G08 | Core/storage/profile/integration tests: identical logical request recognizes the existing effect; changed payload conflicts; no second reservation, overwrite or worker start. |
| G09 | Profile/integration tests use real checkpoint-held children: cancel/removed-B termination observes close/output facts. A synthetic termination failure leaves the actual child alive, returns UNKNOWN at the bounded wait and resolves only after real close; injection is explicitly labeled. |
| G10 | `governance-crash-host.ts` and integration test: real host exit after atomic result/before observation; new process recovers original effect/attempt without restarting worker. |
| G11 | Missing-receipt recovery and takeover tests: unknown identity/effect is retained, no PID-only killing, and new dispatch is blocked. |
| G12 | Actual corrupt output and rehashed-wrong-result tests, candidate artifact/summary validation: independent failures cannot become eligible candidates. |
| G13 | Storage and actual-process integration: CANCEL commits after complete worker output but before terminal observation; the late successful result remains historical, with no further worker or accepted candidate. |
| G14 | Storage/integration/view tests: stale revision/card/candidate rejects; exact duplicate confirmation is idempotent; reject is separate from execution failure. |
| G15 | Storage replay/fencing tests: projections, effect/quota/lease identity survive rebuild, tampering is detected, old writers are fenced; legacy-kind/default-migration regression. |
| G16 | Actual non-TTY CLI rejection plus console/view/worker tests: no automated real receipt, escaped control characters/HTML, no page authority controls, visible synthetic provenance. |

## Evidence and limits

`npm run verify:governance` is the integrated verification entry. It combines
TypeScript checks/build, all offline Node tests, the separately named old/new Lean
parity entries, unchanged extension tests, contract verification and bounded
synthetic product scenarios.
The implementation report records what actually ran, exact toolchains, skips,
real artifact paths, interface inspection and remaining Owner work. Test-injected
checkpoints are labeled `INJECTED_CHECKPOINT_WAIT`; they do not establish natural
computation duration or reduced human attention.

This candidate does not install a daemon/server, change browser/native-host
registration, create remote Git effects or upgrade dependencies. No full-system
formal correctness, production authentication, hostile same-UID isolation,
arbitrary orphan-process recovery or human-effort improvement is established.
The current authority mechanism governs actual fixed local execution; the
attention-cost benefit remains unmeasured. Initial migration interruption,
uncommitted clock observations and cross-host process-exit knowledge retain the
specific limits described above. Until actual Owner review and acceptance, the
result remains `OWNER_ACCEPTANCE_PENDING`.
