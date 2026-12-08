# ADOS Phase 3 — Codex integration design and execution contract

[中文](GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.md)

**8 December 2026 · Contract 0.1 · PLAN and local IMPLEMENT/offline verification approved**

Contract ID: ADOS-GOVERNED-HARNESS-PHASE3.

On 8 December 2026, the Owner approved local implementation and offline verification under this contract. The Owner will start the first real Codex experience when the candidate is ready; this approval does not authorize the implementer to initiate that live episode. The Chinese and English files describe the same contract; any material discrepancy must be resolved before the affected work begins.

## 1. Decision brief

**Goal.** Use an existing Codex conversation to request a real calibration operation, have ADOS authorize and execute it, and return the verified result to that conversation. The Owner can pause the work, inspect the actual artifacts, and accept the specific candidate through the existing ADOS console.

**Recommendation.** Add one temporary, task-scoped MCP endpoint inside the existing Owner console process. Codex connects using Streamable HTTP on 127.0.0.1. The existing Coordinator remains the sole writer and worker owner. Use the SDK's stateless handler; no persistent MCP session, separate bridge, custom IPC, or background daemon.

**What changes.** A small agent-facing application port, explicit external-harness v0.4 records, an MCP adapter, and the corresponding console/report branch. Reuse the calibration input/profile, authority, EventStore tables, effect lifecycle, worker, and independent verifier.

**New responsibilities.** Maintain one bounded localhost endpoint, its task-scoped bearer credential and temporary Codex configuration; pin two runtime SDK packages and one test client. The endpoint lives only while the Owner opens that task for external access.

**Alternatives.** A CLI/file handoff is simpler but leaves result transfer and supervision with the user. A stdio MCP bridge preserves the native UI but requires another process and custom IPC to the Owner process. App-server dynamic tools allow deeper embedding but add experimental callback and conversation-client responsibilities. Implement only the recommended HTTP route.

**Scope.** One public Norris CSV, one existing OLS operation, one real worker, one Codex CLI conversation. Codex owns its conversation and model traffic; ADOS owns the delegated calibration, its evidence and acceptance. The browser extension, private-data confinement, other hosts and cross-project scheduling remain separate work.

**Rollback and stopping.** Close external admission, stop the endpoint, invalidate its credential, and retain the ledger/artifacts. Leave previous checkouts and stored pins intact. Stop if the installed Codex cannot use the verified seam, a required control would bypass the Owner/lease boundary, or implementation needs a materially different architecture.

**Acceptance.** A real Codex tool request is linked to one admitted effect, one worker, existing-verifier PASS, and the result visible in Codex. A retry reads the same effect. The Owner can exercise controls and review the candidate. Automated control remains marked synthetic; human acceptance is recorded only through the real Owner channel.

Local implementation and offline verification in sections 12–14 are now authorized. The Owner starts the real Codex episode described in section 14. Push, PR creation, merge and release are outside this approval.

## 2. Verified starting point

| Item | Exact starting fact |
| --- | --- |
| Product repository | https://github.com/ian-721/ados |
| Current inspected main / implementation base | eabc24ee71a889b0d86187cf83dfc439ca737f95 |
| Phase 2 merge | PR #6, https://github.com/ian-721/ados/pull/6 |
| Phase 2 reviewed source | 2291b6f438408d9151ea6a4d6165b6e57cdf3e14 |
| Existing workspaces to retain | I:\ados-p1 and I:\ados-p2, including their builds and evidence |
| Implementation branch | codex/governed-harness-phase3 |
| Proposed new worktree | I:\ados-p3; its availability must be checked locally |
| Toolchain | Existing Node 22.23.1, npm 10.9.8; Lean 4.36.0 for the integrated gate |
| Normal product entry | npm.cmd run governance, from prototype\ados-local |
| Contract location | prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_EXECUTION_CONTRACT.md, with its English counterpart |
| One implementation report | prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md |

Phase 2 engineering review and merge are completed. Its recorded 350-test Windows run, independent review and original DeepSeek evidence remain attached to their original commits. Its real Owner experience is still pending. That remaining product check does not reopen the review or prevent this design.

The approved architecture already assigns planning/checkpoints to an existing Harness and delegated authority/effects/acceptance to ADOS. At the inspected base, its current-status paragraphs and implementation map lag behind Phase 2; the accompanying bilingual update corrects those sections.

### Sources actually inspected

- ADOS architecture, implementation plan, status, Phase 2 contract/report and the source modules listed in section 10, at the base above.
- Local cloud Codex CLI 0.172.0-alpha.2 help and generated app-server schema. This is not the user's Windows version.
- Official Codex source at 47a3465a581e8d3f1c86628a6ba6d478d2a92e29 and current official MCP/app-server documentation.
- Official TypeScript MCP SDK release v2.4.0 at 951fe5603a7ec0b2dcb6a0b95d92cd86f93ad9e5, including package manifests and server/Node adapter source.

This design review did not install the SDK, run the new integration, call a model, change user configuration, or rerun the previously accepted test suites. The Windows client version, provider/account and actual negotiated protocol remain local implementation observations.

## 3. The product experience

The ordinary entry remains the existing governance console. Add one clearly labelled choice, proposed as “7: connect Codex to a calibration task.” The implementation may fit it into the current menu without changing existing choices.

1. The Owner selects the public Norris calibration task and reviews its input, existing OLS method, five scientific outputs, one-effect allowance and 60-minute permission. The card also explains what task summary and verified facts Codex can read.
2. The Owner explicitly approves the task and opens its Codex connection. This grants the bounded operation and exposes the temporary agent interface. It does not generate a proposal or start a worker.
3. ADOS prepares a dedicated connection workspace and displays one native command: codex -C followed by that workspace's absolute path. The generated project configuration contains the local endpoint and a task-scoped credential. The user does not copy IDs, digests or credentials between interfaces.
4. In that native Codex conversation the user asks, for example: “Use the connected ADOS task to calibrate this dataset. Read the verified result and explain the fit and its limitations.”
5. Codex reads the task, submits the registered operation reference, and reads the result. ADOS expands the reference into the exact action, checks current permission and runs the existing worker. Codex receives verified facts and artifact references through the same tool interface.
6. The Owner's original console remains responsive. The Owner opens the actual result page and accepts or rejects the current candidate. Codex's final text remains part of its own conversation.

The proposed connection workspace is under a new task-specific directory in the Phase 3 runtime root. It contains only the generated connection configuration and a short public task description. The input snapshot and scientific outputs stay in ADOS's managed task directories. The model is not asked to calculate a replacement result or to edit ADOS.

The CLI is the first client target for verification. Support documented for a desktop or IDE product does not establish that the user's installed version has been exercised. A later frontend can reuse the application port and provide a new trusted Owner channel under its own approved design.

## 4. One coordinator, separate responsibilities

~~~mermaid
flowchart TD
  Owner["Owner console"] -->|"decisions"| App["Existing application and Coordinator"]
  Codex["Native Codex conversation"] -->|"three MCP tools"| MCP["Temporary localhost MCP"]
  MCP -->|"agent requests"| App
  App -->|"authorize and record"| Store["Authority and EventStore"]
  App -->|"controlled dispatch"| Work["Existing worker and verifier"]
  Work -->|"facts and artifacts"| App
  App -->|"verified result"| MCP
  App -->|"candidate and controls"| Owner
~~~

The diagram groups logical responsibilities. The Owner console, MCP handler, application and Coordinator are in one process. The worker remains its existing controlled child.

| State | Owner |
| --- | --- |
| Conversation, planning, model selection, retries, compaction, checkpoints | Codex |
| Input/operation/requirement binding | ADOS compiler and profile |
| Grant, controls, quota, source/action/effect association | Existing ADOS Coordinator and EventStore |
| Running worker handle and reconciliation | Existing Coordinator |
| Numerical and artifact checks | Existing calibration verifier |
| Candidate and acceptance | ADOS; decisions through the real Owner console |
| HTTP sockets and temporary credential | The active Owner process; no durable work state |

The MCP handler gets an agent-only port. It cannot access the EventStore directly, construct TrustedOwnerContext, run arbitrary commands, launch a worker, or invoke an Owner method. The protocol factory and initialize/tools-list operations have no business side effects.

Codex's native tools remain under Codex's own policy. This integration establishes the route by which ADOS accepts and delivers its delegated operation. It does not mediate all Codex shell commands or all provider traffic. The first case uses public data and retains the existing trusted-host/same-OS-user boundary.

## 5. A new source envelope, with the existing execution core

### Why v0.4 is needed

The existing v0.3 is an ADOS-owned two-turn model workflow. Its source must match an actual successful ModelCallV3; its candidate requires a second observation response and explanation/model-history digests. Its start method drives that provider loop. These are substantive contract rules.

An external Codex tool call is a different observed fact. Define governance-delegation/v0.4 and governance.v4.* events for that source and candidate. Keep v1, v2 and v3 dispatch and meanings intact. Continue using local-calibration/v0.3 and calibration-worker-request/v0.3.

### Minimum records

Reuse existing OperationV2, DeliveryRequirement, ProposalLinkV2, RequirementCoverageV2, GovernanceAction, GovernanceEffect, lease and shared effect helpers. New types describe only changed envelopes:

- GovernanceSeedV4: existing task/profile/input/requirement/plan fields, the fixed operation, one-effect limit, and an external-access policy. It has no ADOS model_policy.
- ExternalSourceV4: source ID, task and authenticated ADOS subject, adapter/activation identity, received native metadata, canonical tool arguments and digest, original receipt time, and the context shown to the caller.
- GovernanceRecordV4: existing authority/effect/control/projection fields plus external sources and proposal links. It has no synthetic ModelCallV3 records.
- GovernanceCandidateV4: scientific coverage, original source/action/effect linkage, artifacts, implementation pins and a deterministic result receipt. It has no explanation_call_id or model_history_digest.

A real native source is labelled external_harness. Offline protocol fixtures use synthetic_test through the existing injected test host; a network argument cannot select that label. Source provenance and controller provenance are separate: a real Codex request can be observed in a synthetic-control test, but that test is not a human approval or acceptance.

The external-access policy binds the adapter version, published tool schemas, disclosure projection and selected operation. The volatile port and secret do not enter the scientific input identity. Each opening gets an ADOS activation ID; sources record it. Secrets stay out of the ledger.

### Provenance and duplicate requests

Preserve the complete decoded tool arguments after SDK envelope/schema validation and before ADOS business validation or normalization. Store their canonical JSON and digest without dropping fields. Calls rejected by the SDK schema create no ADOS source or effect. Canonical JSON represents the decoded argument object, not the original HTTP wire bytes. Preserve relevant received metadata separately, including Codex call/thread/session IDs when actually supplied. Missing fields remain null. Provider bodies, model identity and usage stay unknown unless separately observed.

The source of authority is the configured task-scoped endpoint, not those client-supplied metadata strings. They correlate a recorded Codex run; they do not prove human identity or prevent another same-user process from impersonating a client.

Two duplicate checks have distinct purposes:

1. A received stable native invocation identity, scoped to the ADOS activation and any supplied native session identity, can identify a repeated source. The same identity and same canonical payload reuse that source; changed payload is a conflict.
2. The pinned operation reference determines the existing logical effect identity. A new native ID, HTTP request ID or source for that same operation recognizes the original effect and cannot reserve or execute another one.

HTTP/JSON-RPC request IDs are correlation fields, not durable idempotency keys. If no stable native identity exists, assign an ADOS source ID, retain that limitation and rely on operation-level effect identity. Do not require the model to manufacture a “trusted” call ID.

### Context and recovery

A new incoming proposal carries the displayed control revision and semantic context digest. The semantic digest covers input, operation, requirements, plan, profile and adapter/schema binding. Both are checked before accepting a new source for execution; the admission transaction checks current authority again.

A saved source is immutable. Explicit Owner recovery may re-evaluate it after a pause/restart using a fresh decision bound to the current card and named stored source/intent. Recovery requires the saved semantic-context digest to be unchanged. The fresh decision supplies current control eligibility; current permission, time, quota, lease and UNKNOWN checks still apply. The original revision, timestamp and payload are retained, with a separate recovery decision. Any semantic-context change requires a fresh proposal. Network retries and read-only opens cannot perform this recovery.

Before accepting a new source, check for an existing unlinked source for that operation and unchanged semantic context. If one exists, return recovery_required and its original reference, including when the retry has fresh native/protocol IDs or a new activation. Only explicit Owner continuation may admit that stored source. This is derived from existing sources and proposal links, with no new queue. A source just written by the current live intake may proceed to its first admission; a later request cannot take over that continuation.

## 6. The application and MCP interface

The following are proposed interfaces, not existing exported symbols. Implement them through the current GovernedTaskApplication and Coordinator.

~~~ts
interface AgentTaskPort {
  readTask(): Promise<AgentTaskView>;
  submitProposal(
    identity: ExternalIngressContext,
    args: ExternalProposalArguments,
    signal: AbortSignal
  ): Promise<ExternalSubmission>;
  readResult(): Promise<AgentResultView>;
}

interface ExternalProposalArguments {
  operation_ref: string;
  expected_revision: number;
  context_digest: string;
  reason?: string;
}

interface ExternalIngressContext {
  activation_id: string;       // issued by the active ADOS host
  adapter_ref: string;         // from trusted host configuration
  native_call_id: string | null;
  native_thread_id: string | null;
  native_session_id: string | null;
  protocol_request_id: string | number | null;
}
~~~

All input objects use strict schemas with additional properties rejected. The optional reason is descriptive, bounded to 1,024 characters and never interpreted as an instruction. The model cannot select a task path, executable, method, effect ID, actor, grant, expiry or output directory.

| MCP tool | Arguments | Result and effect |
| --- | --- | --- |
| ados_get_task | Empty object | Sanitized goal, approved public input summary, allowed operation reference, requirement, control revision, context digest, current status and next action. No execution. |
| ados_submit_proposal | ExternalProposalArguments | Durable source/effect reference and current admission status. Only this tool may lead to the one controlled worker. |
| ados_read_result | Empty object | Status or the bounded verified result for the task bound to this endpoint. No new admission. |

Prepare and Owner-decision methods are not MCP tools. No general resource/file reader, shell tool, sampling, elicitation, prompt injection route, OAuth server or approval callback is added.

Expose at least these meaningful outcomes: awaiting_owner, rejected, admitted, running, succeeded, failed, unknown and recovery_required. Include a stable reason code and the stored source/effect reference where one exists. Do not collapse all of them into a success boolean.

### Prompt acknowledgements require a real Coordinator change

Current submitProposal awaits worker completion. Wrapping it in an HTTP handler would therefore still hold the tool call open.

The v4 ingress must first persist the source and admission, then register any continuation in the same Coordinator's tracked driver/submission lifecycle, and promptly return its durable status. Reuse the existing dispatch function, final launch check and worker ownership. Do not leave an untracked promise in the HTTP callback or add a durable queue.

Admission and registration in the Coordinator's tracked lifecycle define the handoff. A known HTTP abort before admission prevents new admission. After that handoff, HTTP abort affects response delivery only; the Coordinator continues to own progression and observation. Owner controls, expiry and fencing still apply at the final launch check. If the process dies in the handoff window, the stored intent requires explicit recovery. Existing workers remain owned until the normal close path finishes. Preserve v2/v3 submit semantics.

### Result contents

After independent verification, return:

- Input digest, operation and effect references, and verifier identity.
- n, intercept, slope, SSE, residual_standard_deviation, R2 and R2_status, copied from checked scientific output.
- Existing warnings and the five artifact kinds/references/digests.
- A deterministic result digest, current candidate/acceptance state, and an instruction to review through the Owner interface.

Do not send the raw CSV, arbitrary paths, credentials or entire ledger through these tools. Artifact references are task-scoped identifiers; actual local links are provided on the Owner result page. This limits what the ADOS endpoint supplies, without claiming that it confines all other native Codex reads.

## 7. Candidate and result semantics

The v4 candidate contains the five existing scientific artifacts:

1. analysis.json;
2. residuals.csv;
3. fit.svg;
4. residuals.svg;
5. report.html.

Their existing profile names, content rules and verifier remain unchanged.

Add a pure, deterministic result projection from the source-linked verified effect. The result receipt binds the original admitted source, exact action/effect, input, observation/verifier and bounded scientific facts/artifact digests. Bind that receipt in the existing candidate-formation event; do not create a second result lifecycle or a separate transport ledger. Its digest excludes current wall-clock time and later HTTP request IDs. The outer response can include the current candidate digest separately, avoiding a circular hash.

A receipt means the checked result is available to return. A successful HTTP write does not prove that Codex consumed it. The real Codex transcript provides evidence of the observed return-and-use for the live case.

Codex can explain these facts in its conversation. That text is not a mandatory v4 scientific artifact and does not inherit verifier PASS. Consequently, a missing or interrupted Codex answer does not rerun the scientific work or make verified artifacts disappear. The existing v3 requirement for a second model explanation is unchanged.

Acceptance still reads back the actual input/binding/artifacts and current candidate. A stale or tampered result is rejected. Read-only access, Codex saying “done,” an MCP response and closing a page never constitute acceptance.

## 8. Endpoint, configuration and lifetime

Use a single /mcp endpoint bound to 127.0.0.1 on an OS-assigned port. Use the official stateless handler; do not issue MCP session IDs, retain a session map, add SSE replay storage or heartbeat-based conversation tracking.

The SDK may use its normal per-request SSE framing for legacy clients. That is transport framing for a single exchange, not a persistent subscription or durable session. Prefer JSON mode where the negotiated protocol supports it. Do not hand-implement another JSON-RPC transport to remove this SDK detail.

### Access rules

- Generate one fresh random 256-bit bearer credential per activation. Require that credential on every request, including discovery. It grants only these three tools for the selected task.
- Validate the actual loopback Host/port. Reject requests carrying an Origin header in this native-client-only route. Return no permissive CORS headers.
- Limit request and structured-response bodies to 64 KiB. Enforce the incoming limit while reading, not only through Content-Length. Keep tool results bounded; no raw artifact downloads through this endpoint.
- Bound active HTTP requests to eight and mutating proposal admission to one at a time. These are finite local transport limits, not another work queue. Report busy/rejected without enqueueing.
- Close idle/oversized/broken requests using bounded server timeouts. Tool acknowledgement/read operations must not wait for an Owner decision or entire worker execution.
- Keep credentials out of console logs, reports, traces, screenshots and committed configuration. Redact the Authorization header before diagnostic capture.

### Temporary native configuration

Generate a dedicated per-activation workspace with its own .codex/config.toml. Use the observed URL, required=true, the three-tool allowlist, a bounded tool timeout, and an Authorization entry in http_headers containing the ephemeral capability. The Owner launches the native CLI in that workspace. Do not modify global Codex configuration, change account/model/provider, or assume an already-open desktop process inherits new environment variables.

The generated configuration uses the actual port and credential, not the illustrative values below:

~~~toml
[mcp_servers.ados]
url = 'http://127.0.0.1:ACTUAL_PORT/mcp'
http_headers = { Authorization = 'Bearer EPHEMERAL_CAPABILITY' }
enabled_tools = ['ados_get_task', 'ados_submit_proposal', 'ados_read_result']
required = true
startup_timeout_sec = 10
tool_timeout_sec = 60
~~~

Do not combine that Authorization header with bearer_token_env_var. The endpoint adds an exact Host/port check and rejects the presence of Origin before SDK dispatch; the SDK's generic hostname/origin helpers alone do not express both exact rules.

Use exclusive creation and restrictive local file permissions supported by the platform. On close, first invalidate the capability and then remove only the generated configuration whose identity/content still matches what ADOS created. Preserve user edits and scientific evidence. A stale configuration must fail rather than attach to another task. A new task or host opening uses a new credential.

Project trust prompts are Codex's native user decision; do not silently change its trust configuration. Record the actual launch and negotiated protocol during implementation. The credential is an ADOS agent capability, not a provider API key or Owner authority.

### Control and transport are separate

| Event | Required behavior |
| --- | --- |
| Owner approved, Codex has not started yet | Wait for a proposal; no worker and no extra approval just for delayed connection. |
| HTTP request ends normally | Keep the task open under its existing permission. |
| Response is lost or the request is aborted | Stop waiting; preserve committed source/effect facts. A known abort before admission prevents that admission. After admission and tracked handoff, the signal affects response delivery only; the owned driver and worker remain observed. |
| Codex stops or goes idle | No claim that stateless HTTP can instantly detect this. ADOS permission expires or closes through its actual Owner controls. |
| Owner pauses | Close new admission immediately. Reads remain available; a current worker may finish. A late tool request cannot resume it. |
| Owner explicitly continues | Recheck the current task and any named stored work. Resume only the permitted path. No provider call or generated proposal. |
| Owner cancels | Existing cancellation, termination request and confirmation rules apply. |
| Owner accepts/rejects | Use the current candidate-bound decision semantics. Acceptance closes business work. |
| Owner closes/EOF/SIGINT | Close application admission and invalidate the external capability first, stop the listener and active HTTP exchanges, then perform existing worker observation/lease cleanup. Repeat close is harmless. |
| Host restarts or task is reopened | Observation only. A new endpoint is exposed only by explicit Owner action; stale endpoints/credentials fail. |

Do not translate MCP cancellation, HTTP DELETE or a Codex approval into an ADOS Owner CANCEL, APPROVE or ACCEPT. The stateless route can reject unsupported GET/DELETE operations as the SDK/specification permits.

## 9. Recovery obligations

| Stored boundary | Recovery |
| --- | --- |
| No source committed | No effect exists. A subsequent explicit proposal is evaluated normally. |
| Source committed, admission absent | Preserve its ID, time and payload. Retries, including fresh IDs/activations, return recovery_required. Explicit Owner continuation re-evaluates that source against the unchanged semantic digest and current authority. |
| INTENT_RECORDED, dispatch absent | Duplicates recognize the one reservation. Explicit continuation can complete first dispatch after current guards. |
| Dispatch recorded, spawn outcome uncertain | Preserve UNKNOWN/reconciliation; no automatic second worker. |
| Worker completed, observation missing | Reconcile the original worker evidence and independently verify it. |
| Verified output exists, HTTP response lost | Return the same deterministic result; no second effect or quota charge. |
| Owner pause/expiry or another lease wins | Current authority/fence prevents new dispatch, including work started by an earlier request handler. |
| Candidate/artifact changes before acceptance | Readback rejects the stale candidate; original facts remain recorded. |

Keep the existing distinction between EXISTING and permission to dispatch. Tool retry, initialize, list, read, server startup and replay never act as explicit continuation.

## 10. Module-level work

All paths below are relative to prototype/ados-local.

| Module | Required change |
| --- | --- |
| src/authority/governance.ts | Reuse deterministic admission/logical-effect rules unchanged. |
| src/profiles/calibration/* and src/verifiers/calibration.ts | Reuse input, operation, fixed method, five artifacts and verifier. No scientific-method change. |
| src/compiler/calibration-task.ts and a narrow v4 compiler | Reuse lower-level preparation; build the external-harness seed without v3 provider policy/explanation requirements. Factor only shared preparation that is actually needed. |
| src/governance/v4-types.ts, v4-wire.ts, v4-reducer.ts, v4-coverage.ts | Strict new envelopes; reuse shared effects and existing operation/requirement types. No copied model-call state machine. |
| src/governance/version-dispatcher.ts and src/storage/event-store.ts | Explicit v4 event/record routing, source association, admission and candidate/Owner decisions in existing tables/transactions. No SQL migration expected. |
| src/coordinator/governance.ts | Widen validated calibration selection to v4; implement tracked prompt acknowledgement and stored-source/intent continuation; retain one worker lifecycle. V4 never enters #runV3. |
| src/application/governed-task.ts | Add the narrow agent port, v4 task preparation and versioned Owner preview/decision path. |
| src/application/owner-context.ts | Reuse current TTY/WeakSet checks unchanged. Never expose this capability through HTTP. |
| src/adapters/mcp/* | Three tool schemas, stateless SDK binding, bounded localhost handler, temporary connection configuration. No SQLite, arbitrary file reader, own worker or task scheduler. |
| Current governance console and versioned view/report modules | Add the normal v4 route, connection status, real result links and candidate controls. Show absent provider telemetry honestly. |
| package.json / package-lock.json | Only the approved SDK additions below and their required transitive lock changes. |

Proposed new filenames can be adjusted to the repository's conventions. The responsibility and scope boundaries are contractual; unnecessary plugin registries or generalized transport frameworks are not part of this task.

### Dependencies

| Role | Exact direct dependency |
| --- | --- |
| Runtime MCP server | @modelcontextprotocol/server 2.4.0 |
| Runtime Node HTTP adapter | @modelcontextprotocol/node 2.1.2 |
| Offline protocol test client | @modelcontextprotocol/client 2.4.0, development dependency |

These versions were checked against the official v2.4.0 release/source. The server/client support Node >=20. The Node adapter brings its declared transitive dependencies; do not claim that it has none. Use public SDK exports, including McpServer, fromJsonSchema, createMcpHandler and toNodeHandler. Do not add a direct Zod schema layer, Express server, Inspector or a second test framework.

## 11. Compatibility and implementation bindings

Existing v3 phase2Binding hashes the complete compiled src tree. Existing versions also bind package-lock or other shared modules. Adding this adapter changes the new build identity even if a scientific function is unchanged.

Retain old tasks, raw events, accepted records, original evidence and stored bindings. Do not repin, migrate or relabel them. Keep I:\ados-p1 and I:\ados-p2 usable with their corresponding builds. New integration tasks use the Phase 3 build and v4 records.

The new build can read supported historical records through the existing read-only route. Execution of an old task under an incompatible build must continue to fail clearly. “Compatible replay” is not a promise that the latest build may execute every old task.

V4 pins include its approved contract identity/bytes, schema/profile, compiled trusted application/adapter modules, lockfile and Node binary. Use the existing binding approach with explicit v4 semantics; a new general dependency-analysis system is unnecessary. Keep earlier protocol snapshots and binding rules intact.

## 12. Local implementation instructions

1. Read the repository instructions and this approved contract. Inspect worktrees, status, remotes, exact HEAD and branch before writing. Fetching remote facts is allowed; no automatic rebase or overwrite.
2. The original base remains eabc24ee71a889b0d86187cf83dfc439ca737f95. The handoff Git bundle contains one documentation commit on that base: the approved bilingual contract and four current-status documents. The bundle carries the complete reachable branch history. Clone it into a new independent checkout at I:\ados-p3 on codex/governed-harness-phase3, at the initial HEAD specified in the handoff; the earlier checkouts need no change. The documentation HEAD does not replace the original base. If either the directory or branch already exists, inspect and preserve it; do not remove it to satisfy this plan.
3. Record actual Windows Codex version, executable, CLI availability and supported URL/header configuration through help/config inspection. Do not expose provider credentials, upgrade Codex, change its provider/account, or contact a model during this check. If the required seam is absent, stop with the exact incompatibility.
4. The approved contracts are already adopted in the handoff documentation commit. Verify that commit and both contract digests from the handoff, then bind that commit/digest in the new protocol. Do not recommit, regenerate or alter contract bytes to obtain another contract identity. Contract adoption and implementation remain distinct commits.
5. Implement the versioned application/source/candidate changes, then the SDK endpoint and console connection flow. Use only the new worktree/runtime directories. Prefer the shared internal effect helpers over copying reducers.
6. Add the direct regressions in section 13 and run the established verification entry. Fix only failures caused by this scope or a newly exposed blocking defect. Do not change scientific acceptance rules to make a test pass.
7. Inspect the actual console, result page, all linked artifacts and actual protocol responses. For visual checks use a supported local serving route or direct browser/OS opening where available; do not count a generated screenshot fixture as an observed rendered page.
8. Record one implementation report with exact tested code SHA, later documentation-only commits, environment, commands/results, remaining limits, evidence paths and shortest Owner experience.

### Fixed input and output

First input: prototype/ados-local/fixtures/calibration/norris-calibration.csv at the base above.

SHA-256: 74ad6373719fea7bc97ddcafc9c1276705afed853a6e7bd1e61904997aa0fc3b.

Reuse the existing public-data description, units/metadata convention and numerical domain. Copy/bind it through the existing input preparation; never alter the fixture to achieve a result.

Use a new Phase 3 runtime root and task-specific run/output/connection directories under I:\ados-p3\prototype\ados-local. Do not reuse the original Phase 2 live ledger. Temporary transport files and logs are separate from immutable scientific evidence.

## 13. Necessary regression and product checks

These are semantic cases, not predetermined test counts.

| ID | Direct obligation |
| --- | --- |
| P3-01 | Initialize/list/read/discovery are observational; an unapproved native-shaped proposal starts no worker and creates no approval. |
| P3-02 | No tool exposes Owner methods. Forged actor/approval/path/method fields, wrong task capability, unknown operation and unsupported schema are rejected. |
| P3-03 | The actual SDK client discovers exactly the three tools, sends a proposal and reads the structured result over real loopback HTTP. No model needed for this regression. |
| P3-04 | A deliberately slow worker does not hold the proposal acknowledgement or Owner UI hostage. The Coordinator tracks that worker through completion/close. |
| P3-05 | Same observed native invocation plus same payload reuses its source; conflict is rejected. New request/native IDs for the same operation retain one effect, reservation and worker. Missing native metadata is handled honestly. |
| P3-06 | Source-commit interruption retains the original source/time. A fresh-ID/new-activation retry still returns recovery_required. Intent-before-dispatch recovery performs first dispatch only after explicit current Owner continuation. Reopening or retrying a tool does not dispatch. |
| P3-07 | Dispatch uncertainty remains UNKNOWN. Response loss after success returns the same result digest without another worker. |
| P3-08 | Pause/cancel/expiry/lease fencing and CLI closure beat a delayed proposal's final launch check. Test an actual aborted HTTP exchange and active keep-alive request during close. |
| P3-09 | Normal HTTP completion and idle Codex do not masquerade as business cancellation. Repeated close cleans up once; stale credentials and configuration cannot attach to another task. |
| P3-10 | Non-loopback binding is not offered; wrong/missing bearer, Host, browser Origin, oversized streamed body and excess concurrent admission are rejected without business effects. Diagnostics contain no credential. |
| P3-11 | V4 candidate binds five checked artifacts and its source/effect/result projection without invented model records. Native final text cannot accept it. Tampering is rejected on readback. |
| P3-12 | Original v1/v2/v3 replay, original pins and accepted facts remain unchanged; the old executable rejects v4 records. New same-profile tasks use new pins. |
| P3-13 | Existing poor-fit/statistics, large-offset/row-order, degeneracy and artifact-tamper checks retain their meaning. The adapter does not replace the numerical verifier. |
| P3-14 | Real terminal flow: create/review/approve/connect, use native Codex, view actual results, explicit acceptance or rejection, reopen, exit. No mandatory copying of machine IDs or editing global configuration. |

Because this plan changes shared Coordinator/storage/replay paths and the lockfile, run npm.cmd run verify:governance in the pinned Windows environment. Record all downstream checks from the actual output. Run the directly affected HTTP/lifecycle cases on Linux when available; identify platform-specific skips and do not claim an unrun platform. Documentation-only follow-up does not justify repeating the suite.

Use the existing Node test runner and genuine local worker/process boundaries. Synthetic Owner controls must remain synthetic. Actual human acceptance is a separate event.

## 14. Real Codex allowance and handoff

This IMPLEMENT approval covers local implementation and offline verification, without an implementer-initiated real Codex episode. The earlier DeepSeek allowance does not transfer to Codex live usage.

After local implementation and offline tests, deliver an entry the Owner can start. The first experience is **one native Codex conversation started and supervised by the Owner**, using the already configured account/provider without switching it, for the one public Norris task and at most one scientific effect. If the Owner later explicitly authorizes the implementer to conduct it, follow that later authorization.

One conversation does not mean one provider request. Native Codex may make multiple calls, retries or compactions outside ADOS's visibility. Do not invent a hard generation-call/token/currency limit or report unknown usage as zero. Any spending cap required by the Owner must first be enforced in the actual provider/host controls. Without an explicit live allowance, leave the episode for the Owner to start. An explicit one-episode allowance permits that episode without inventing a numerical call or spending cap.

Do not automatically retry failed live episodes, switch providers/models, or spend on a broader host/provider matrix. Keep the failed evidence and return the concrete cause. Offline protocol fixtures and implementation completion may proceed without that live allowance.

The live evidence must show the actual native tool call/result in Codex and its ADOS source → action → effect → worker → verification → candidate chain. Client/version and observed metadata are recorded; bearer/provider secrets are not.

A fully implemented but unexperienced candidate is reported as **candidate ready, awaiting Owner experience and acceptance**. If the live episode has not been authorized or observed, say that the native integration is still unverified; do not label an SDK test as the real Codex run.

## 15. Documentation, exclusions and stop conditions

Maintenance accompanying this work is limited to the current-state paragraphs, implementation map and matching links in:

- docs/ARCHITECTURE.md and docs/ARCHITECTURE.en.md;
- docs/IMPLEMENTATION_PLAN.md and docs/IMPLEMENTATION_PLAN.en.md.

The Phase 3 implementation can update current README/STATUS with its actual completed scope when that scope is verified. Preserve historical contracts/reports, source evidence and the central private rules repository. Do not create a second portfolio or project log.

Do not add a frontend, arbitrary-code tool, model gateway, second provider experiment, database migration, daemon/service installation, cross-project orchestrator, new scientific method, private-data isolation claim, or multiple host adapters.

Stop and present the concrete conflict if:

- Local HEAD/base, existing worktrees or inputs do not match and preserving work cannot resolve it.
- The chosen Codex/SDK seam requires a different persistent service, conversation controller, auth boundary or dependency family.
- An Owner decision would need to be fabricated from MCP/client metadata, or another writer would need to bypass the lease.
- Original records, accepted results, frozen contracts or pins would need rewriting.
- The same structural integration failure recurs twice and the next proposed change would add another compensating layer. Compare the root cause and total path complexity before proceeding.

Do not stop merely because a fitting result is scientifically poor. The existing profile must compute and report it honestly.

At the approved endpoint, leave the new worktree clean after local commits, retain all actual evidence, and deliver the one report and candidate. No push, PR, merge or release is implied by approval of local implementation.

## 16. Primary sources

### ADOS at the inspected base

- [Architecture](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/docs/ARCHITECTURE.en.md), especially existing-Harness integration and state ownership.
- [Implementation plan](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/docs/IMPLEMENTATION_PLAN.en.md) and [current status](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/docs/STATUS.md).
- [Phase 2 implementation report](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md).
- [Application port](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/application/governed-task.ts), [Owner context](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/application/owner-context.ts), [Coordinator](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/coordinator/governance.ts), [EventStore](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/storage/event-store.ts).
- [V3 source rules](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/governance/v3-wire.ts), [candidate rules](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/governance/v3-coverage.ts), [compiler/binding](https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/compiler/calibration-task.ts).

### Native seam and SDK

- [Codex MCP documentation](https://learn.chatgpt.com/docs/extend/mcp?surface=cli): Streamable HTTP, project configuration, http_headers, tool restrictions.
- [Codex app-server documentation](https://learn.chatgpt.com/docs/app-server): dynamicTools/item-tool callbacks and their experimental status.
- [Codex tool request metadata](https://github.com/openai/codex/blob/47a3465a581e8d3f1c86628a6ba6d478d2a92e29/codex-rs/core/src/mcp_tool_call.rs).
- [Codex MCP client](https://github.com/openai/codex/blob/47a3465a581e8d3f1c86628a6ba6d478d2a92e29/codex-rs/rmcp-client/src/rmcp_client.rs): request headers, stateless HTTP behavior and actual client plumbing.
- [Codex elicitation](https://github.com/openai/codex/blob/47a3465a581e8d3f1c86628a6ba6d478d2a92e29/codex-rs/codex-mcp/src/elicitation.rs): native permission answers are not the ADOS Owner capability.
- [MCP transport specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports): loopback/Origin/authentication, JSON responses, optional sessions and disconnection semantics.
- [Official SDK v2.4.0 release](https://github.com/modelcontextprotocol/typescript-sdk/releases/tag/v2.4.0) and [pinned source tree](https://github.com/modelcontextprotocol/typescript-sdk/tree/951fe5603a7ec0b2dcb6a0b95d92cd86f93ad9e5).

Source inspection establishes the proposed seam and its constraints. Its actual compatibility and product behavior are implementation acceptance work.
