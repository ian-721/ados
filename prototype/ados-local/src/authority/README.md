# Formal authority core

The offline authority example separates Owner grants, Agent requests, current permission and execution results. It uses an in-memory mail simulator to make exact-content approval, expiry, revocation and single-use permission observable. The governance runtime extends the same approach to local task actions through a separate policy module.

## Run

From `prototype/ados-local`, with Node **22.23.1**, npm **10.9.x**, the locked dependencies and Lean **4.36.0**:

```powershell
npm run verify:authority
```

This command typechecks and builds TypeScript, checks the Lean project and theorem axiom dependencies, compares the executable implementations on shared scenarios, runs the core and retained contracts/SQL lifecycle/Slice 2/Slice 3b regressions, then runs the offline demo. Missing Lean stops verification. Use `npm run demo:authority` for the demo alone.

[`lean-toolchain`](../../formal/authority/lean-toolchain) pins `leanprover/lean4:v4.36.0`; the project uses no mathlib or other third-party Lean packages. The runner selects `ADOS_AUTHORITY_LAKE` when set, otherwise `.ados-local/toolchains/lean-4.36.0-windows/bin/lake.exe` if present, then `lake` on PATH. It checks the exact version and leaves global defaults unchanged.

Obtain the toolchain from the [official Lean 4.36.0 release](https://github.com/leanprover/lean4/releases/tag/v4.36.0). The Windows archive is `lean-4.36.0-windows.zip`, SHA-256:

```text
5af5f955df6cfe37082d71c56c7d47fe620faa9f59e14b917b43976c08dc676b
```

Unpack it under the ignored `.ados-local/toolchains/` directory or set `ADOS_AUTHORITY_LAKE` to an existing matching `lake`. Runtime dependency setup follows the [parent README](../../README.md#run-the-offline-prototype), including `npm ci --ignore-scripts` and the official SQLite prebuild.

## Owner and Agent capabilities

The trusted host calls `createAuthority(initialNow, executorId)`, retains the `owner` capability and passes `agent` to the simulated Agent. Requests and grants bind the host-selected executor identity. The host is responsible for distributing these capabilities and supplying trusted time.

Owner `issue` and Agent `execute` accept JSON text with exact keys and validated types. Extra fields, unknown operations and direct object inputs are rejected. The shared parser checks duplicate keys before state changes, including keys equal after escape decoding, such as `op` and `o\u0070`. Matching keys in separate objects and JSON-like strings remain valid.

Grants have immutable IDs, operation, task, actor, mail and validity interval. An issued ID remains reserved after revocation or consumption; a later Owner decision uses a new ID. Agent checkpoint/restore contains only `{task, paused}`. Task progress and authorization are separate state, so pausing a task leaves its grant unchanged.

## Exact content and time

A draft grant has `mail: null` and permits in-memory drafting for its task and actor. A send grant contains the complete message:

- `from`, ordered `to`, `cc` and `bcc` lists;
- `subject` and `body`;
- ordered attachments with `name`, `mediaType` and complete `bytesHex` content.

At least one To recipient is required. Addresses are opaque nonempty identifiers. Strings must contain valid Unicode scalar values. Comparison preserves case, whitespace, Unicode, recipient order and MIME fields, using full canonical JSON equality. Attachment bytes use lowercase, even-length hexadecimal; empty content is valid.

The trusted clock is a monotone, nonnegative safe integer measured in milliseconds, with `notBefore <= now < expiresAt`. JSON time tokens use unsigned decimal integer syntax: `0` or `[1-9][0-9]*`. Fractions, exponents and negative zero are rejected to keep the wire interpretation consistent. Tests and the demo advance a manual clock; invalid clock updates retain the prior state.

The private simulator receives the stored approved message. Parsing, current-state checks, acceptance and consumption run synchronously, with one state assignment and no callback between them. Exposed records are immutable snapshots. Revocation before acceptance denies the request; later revocation preserves the already-recorded send. A repeated request or restored checkpoint cannot reuse consumed, revoked or expired permission.

## Formal specification

[`Authority.lean`](../../formal/authority/Authority.lean) defines the relational specification `Authorized/Valid/Covers`, the executable predicate `allowed`, and transitions for issuing and revoking grants, Agent requests, progress and time. `allowed_iff` relates the executable predicate to the specification.

| Property | Theorems or check |
| --- | --- |
| A send requires permission | `no_unauthorized_send`, `draft_only_cannot_send` |
| Accepted content matches approved content | `exact_send_binding`, `mismatched_send_denied` |
| Executor identity matches the trusted host's selection | `trusted_executor_binding` |
| Revocation survives recovery and later transitions | `revocation_recovery_safety`, `revoked_then_trace_denied` |
| Accepted permission is used once | `single_use` |
| Expiry survives recovery and later transitions | `expired_recovery_safety`, `expired_grant_stays_invalid` |
| A valid send can succeed | `positive_send`, checked by kernel reduction |

The Lean model represents revoked and consumed IDs as list-backed sets; TypeScript stores flags on grants. Both retain the ID and terminal status. The wire parser restricts Lean natural-number time to JavaScript's safe integer domain. These properties concern authorization and consumption.

## Implementation comparison

[`Main.lean`](../../formal/authority/Main.lean) independently parses and executes the same [JSON scenarios](../../test/fixtures/authority/scenarios.json) as the TypeScript core. The [parity test](../../test/authority-parity.ts) compares their produced decision sequences. The mail example retains 54 scenarios and 90 decisions.

[Core tests](../../test/authority.test.ts) check the simulator's actual log: denied requests leave it unchanged, and accepted sends contain the stored approved content. They also exercise malformed JSON, hostile objects, immutable snapshots, checkpoint injection and execution ordering. Shared raw-text cases include malformed JSON, lone surrogates, valid surrogate pairs and escaped literal backslashes.

Proof checking establishes the stated Lean properties; finite executable comparison covers the shared scenarios. The model assumes the Lean toolchain, trusted Node host, correct capability distribution and monotone time. Persistence, crash recovery, OS isolation and a real mail transport belong outside this in-memory example. The TypeScript implementation and the broader runtime therefore also require their own tests.

## Governed Local Work policy

`governance.ts` is the domain-neutral pure policy used by the governance coordinator's SQLite admission transaction. It binds the delegation, execution subject, current revision, exact profile scope, trusted time, logical-effect quota and uncertainty. `EXISTING` recognizes a recorded effect; dispatch eligibility is checked separately by the coordinator.

`wire.ts` shares JSON syntax, duplicate-key and Unicode validation. The mail core keeps `integerOnly: true`, while scientific profile schemas may admit finite negative and fractional numbers. Each boundary enforces its own exact schema.

`Governance.lean` models finite sequential control and admission. `GovernanceMain.lean` independently executes the shared governance traces. Run `npm run verify:governance` for the integrated checks; the [runtime architecture](../../docs/GOVERNANCE_ARCHITECTURE_V0.1.md) describes the relationship between the formal policy, storage transitions and process observations.
