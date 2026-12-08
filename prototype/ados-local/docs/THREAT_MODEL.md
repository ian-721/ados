# ADOS Local threat model

This document describes the trust assumptions and controls of the local governance runtime, followed by the earlier integration experiments retained in the repository. Test coverage and observed behavior are recorded in the [Phase 1 report](GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md) and the [historical review](../review/OWNER_REVIEW.md).

## Trust boundary

The runtime trusts the local OS user, the Node host and its installed dependencies. Owner decisions enter through the local interactive terminal. Profiles, canonicalization, the authority implementation, verifiers and execution bindings are trusted code because they determine which operation runs and what counts as a valid result.

Proposal payloads and worker outputs are input to those checks. They cannot supply Owner decisions. Workers receive bounded requests without the governance database handle or an Owner terminal. The current process arrangement assumes cooperative fixed workers; it does not isolate malicious code running under the same OS account.

The protected records are the approved scope, expiry, effect allowance, delivery requirements, plan, execution identities, observations and acceptance. In the earlier Objective/Envelope routes, the protected records also include the harness/base revision, obligations and publication identities.

## Current governance controls

| Threat | Control |
| --- | --- |
| A proposal claims approval or enlarges its operation | Exact schemas reject extra fields; the trusted profile expands an operation into the full action. The deterministic authority core checks the current grant. |
| A source is reused for a different task, subject or action | Persisted payloads are re-parsed and bound to the delegation, execution subject, plan revision and action/effect association. |
| A stale screen applies a decision to changed state | Owner receipts bind the displayed revision and card digest. A mismatch requires a refreshed decision. |
| A worker reports completion without adequate output | Independent verification reads the artifacts. Candidate coverage is evaluated against current requirements, with another readback before acceptance. |
| A plan change silently removes a deliverable or adds permission | Permission, requirements and plans have separate records. A combined change applies its explicitly bound parts in one transaction. |
| Duplicate admission consumes quota or executes twice | Admission records the logical effect and reserves its allowance atomically. Existing effects are recognized by identity; dispatch follows the recorded execution state. |
| A crash leaves the execution outcome uncertain | Recovery reconciles receipts, artifacts and process observations. `UNKNOWN` blocks automatic resend. Explicit first-dispatch recovery applies only to an eligible `INTENT_RECORDED` effect. |
| Concurrent or stale coordinators write conflicting state | SQLite transactions, one writer lease and monotonically increasing fencing tokens protect transitions. |
| Event and projection state disagree | The append-only event chain, exact projections, integrity checks and replay detect inconsistent state. |
| Pause, cancellation or console exit races with dispatch | New admission closes immediately; final dispatch checks re-read control and lease state. Cancellation requests and observed termination are separate facts. |
| Updated code is used for an older approved task | Task bindings pin the contract, inputs, methods and relevant implementation identities. Compatibility checks preserve stored pins. |

The current allowance counts logical business effects. File integrity checks and fixed execution requests constrain the supported tasks; general CPU, memory, network and same-user filesystem isolation require OS-level controls.

## Retained integration experiments

The earlier compiler, Native Host and Forge routes have their own bound environments. Their source controls include:

| Area | Control |
| --- | --- |
| Owner Receipt | Exact action, authorization, request and Owner-turn binding; canonical digest; unique receipt ID; atomic rollback. |
| Objective completion | Agent claims carry T0 trust, engineering evidence requires independent T2, and `DONE` requires the T4 Owner obligation. |
| Protected transitions | A `BEGIN IMMEDIATE` transaction commits events, projections, lease, obligations and outbox together. |
| Model/tool use | Gate 0A disables tools. Gate 0B intercepts approval, confines one turn to a disposable working directory, disables network/MCP and checks allowed/denied operations. |
| Cancellation | The turn/tool process is interrupted; delayed writes are checked, and `CANCELLED` closes protected mutation. |
| Forge effects | An immutable intent and outbox record precede bounded Git/GitHub writes. Branch, commit, draft PR and evidence identities are read back and reconciled. |
| Credentials | The executor receives no SQLite handle, credential variables or PATH entries containing `gh.exe`; Forge authentication belongs to the bounded Forge process. |
| Repository scope | Exact repository, base, worktree and branch bindings, plus traversal, nested-root, symlink, submodule, mode, binary, size and path-allowlist checks. |
| Native dependencies | Exact package/lock integrity, official ABI 127 Windows x64 prebuild and binary hashes, and embedded SQLite identity. |
| Public evidence | Synthetic fixtures, bounded and redacted diagnostics, digest-based thread references and an ignored runtime directory. |

The [prototype README](../README.md#earlier-integration-experiments) lists the exact Windows paths and Codex versions for those routes. Governance regression results apply to the current governance path; live Chrome, Native Host, Codex and Forge operation must be checked in their own environment.

## Evidence and remaining coverage

The suite includes malformed and injected inputs, forged decisions, transaction races, process interruption, cancellation, stale bindings and artifact tampering. Automatic control records are labelled `SYNTHETIC_CONTROL`; real Owner experience is reported separately.

The Lean models cover stated sequential authority properties. Executable comparisons check the shared TypeScript/Lean scenarios. Database behavior, process lifecycle and domain output are evaluated by their corresponding runtime tests. External backend guarantees and physical device safety remain the responsibility of each integration's deployment and control system.
