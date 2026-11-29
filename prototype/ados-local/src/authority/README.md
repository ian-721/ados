# Formal authority core v0.1 — offline candidate

This isolated experiment separates Owner grants, Agent requests, current authority,
authorization decisions and execution results. It does not modify the existing
coordinator, EventStore, Git/GitHub paths, authentication or real mail services.
The existing pure `canonicalJson` helper is reused for exact content comparison.
Status: candidate awaiting Owner acceptance, subject to the checks below.

## Run

From `prototype/ados-local`, using the repository's unchanged Node 22.23.1,
npm 10.9.x and locked dependencies:

```powershell
npm run verify:authority
```

This single entry typechecks and builds TypeScript, checks the Lean project and
printed axiom dependencies, runs new core tests and the shared-case comparison,
runs the existing contracts / Slice 2 / lifecycle / Slice 3b offline regressions,
then runs the offline demo. It fails if Lean is absent; no checks are silently skipped.
For only the demo: `npm run demo:authority`.

Lean is pinned to **leanprover/lean4:v4.36.0** in
[`lean-toolchain`](../../formal/authority/lean-toolchain). No mathlib or third-party
Lean package is used. The verification test uses `ADOS_AUTHORITY_LAKE` when set,
otherwise the isolated Windows installation at
`.ados-local/toolchains/lean-4.36.0-windows/bin/lake.exe`, otherwise `lake` on PATH.
It checks the exact compiler version. It does not change any global Lean default.

For reproduction, obtain that exact stable toolchain from the
[official Lean release](https://github.com/leanprover/lean4/releases/tag/v4.36.0).
The official Windows archive is `lean-4.36.0-windows.zip`, SHA-256:
`5af5f955df6cfe37082d71c56c7d47fe620faa9f59e14b917b43976c08dc676b`.
Unpack under the ignored `.ados-local/toolchains/` directory, or point
`ADOS_AUTHORITY_LAKE` at an existing compatible `lake`.
No toolchain binaries or download are committed. Dependencies follow the parent
README's `npm ci --ignore-scripts` and official SQLite prebuild procedure; never
substitute a local native compilation.

## Authority and content semantics

The trusted offline host calls `createAuthority(initialNow, executorId)`, retains
the `owner` capability and passes only `agent` to the simulated Agent. The fixed
executor identity is checked against the request and grant. Supplying an Owner
name, approval field, grant object or different actor in an Agent request cannot
create authority. Bootstrap/control access is an explicit trust assumption, not
an implemented identity provider or OS security boundary.

Owner `issue` and Agent `execute` accept JSON text, with exact keys and validated
types; direct objects, unknown operations and extra approval fields fail closed.
The shared JSON boundary also rejects duplicate keys in every object, including
equal values and keys equal after escape decoding (such as `op` and `o\u0070`).
It checks the original text before any business state change. Identical keys in
separate objects and JSON-like text inside string values remain valid.
Owner grants have immutable IDs, operation, task, actor, mail and validity interval.
No ID may be reissued, including after revocation or consumption. A fresh Owner
decision may issue a distinct ID. Agent checkpoint/restore accepts only
`{task, paused}`; authority and time never come from a checkpoint. Pause is task
progress, not revocation, and does not itself change authority.

A draft grant carries `mail: null` and permits local in-memory draft generation
for its bound task/actor. It never permits sending. A send grant carries the full
mail: `from`, ordered `to/cc/bcc` arrays, `subject`, `body`, and ordered
`attachments` containing `name/mediaType/bytesHex`. At least one To recipient
is required. Addresses are opaque nonempty identifiers, not RFC mailbox parsing.
All strings contain valid Unicode scalar values. No case, whitespace, Unicode,
recipient-order or MIME normalization occurs. Attachment contents are complete
bytes represented by lowercase even-length hexadecimal, including empty bytes.
Comparison uses full canonical JSON equality, not a digest or collision assumption.

Time uses trusted, monotone nonnegative safe integers, representing milliseconds
on the host's selected clock, with `notBefore <= now < expiresAt`.
JSON number tokens use unsigned decimal integer syntax (`0` or `[1-9][0-9]*`);
fractions, exponents and negative zero are rejected, avoiding cross-parser rounding.
Tests/demo use a manual clock; the host must advance it before an execution.
This is not a wall-clock service. Failed/invalid clock updates preserve current
state. Missing authorization, invalid requests and invalid Owner input deny access.

The private synchronous simulator receives **stored approved mail**, never a new
Agent-supplied payload. No await, callback or user hook occurs between parsing,
current-state checking and acceptance. One state assignment records acceptance
and consumes the send permit. All exposed records are immutable snapshots.
Revocation before acceptance denies; revocation afterwards does not erase an
accepted send. Repeated requests and restoring old progress cannot reuse a
consumed, revoked or expired permission.

## Formal model and implementation correspondence

[`Authority.lean`](../../formal/authority/Authority.lean) defines a separate
relational authorization specification (`Authorized/Valid/Covers`), executable
`allowed`, and Owner issue/revoke, Agent request, progress and clock transitions.
`allowed_iff` relates the executable function to the independent specification.

- P1: `no_unauthorized_send`, `draft_only_cannot_send`.
- P2: `exact_send_binding`, `mismatched_send_denied`; full Mail equality includes
  account, every recipient list and complete attachment content.
- `trusted_executor_binding` binds the request to the host-selected executor.
- P3: `revocation_recovery_safety`, `revoked_then_trace_denied` cover arbitrary
  transition traces, including attempts to reissue an old ID.
- `single_use` prevents reuse after accepted consumption through arbitrary traces.
- `expired_recovery_safety` and `expired_grant_stays_invalid` cover expiry across
  recovery and later transitions; an old issued ID cannot regain validity.
- `positive_send` checks a successful send by kernel reduction.

The model stores revoked/consumed IDs as sets represented by lists; TypeScript
stores flags on grants. Both preserve IDs and those terminal properties.
Lean natural-number time is restricted to JavaScript safe integers by its wire
parser. Progress representation is irrelevant to authorization. The model covers
authorization and consumption, not the simulator's output log or Node's runtime.

[`Main.lean`](../../formal/authority/Main.lean) independently parses and executes
the same [shared JSON scenarios](../../test/fixtures/authority/scenarios.json) as
the actual TypeScript core. [The parity test](../../test/authority-parity.ts)
compares their actual decision sequences; it contains no duplicated expected
answer table. [Core tests](../../test/authority.test.ts) separately assert every
denial leaves the actual private simulator call log unchanged and every accepted
send contains the previously approved content. Additional tests cover raw malformed
JSON, hostile objects, frozen snapshots, checkpoint injection and execution ordering.
Raw-text shared cases also exercise malformed JSON, lone-surrogate rejection,
valid surrogate pairs and escaped literal backslashes independently in both parsers.

The verifier prints key theorem axiom dependencies. Kernel proof checking and
finite differential tests are distinct evidence: these cases do **not** establish
a full refinement/equivalence proof from TypeScript to Lean. Lean's kernel and
toolchain, the trusted Node host/control endpoint, correct capability distribution
and trusted monotone time are assumptions. Arbitrary code execution in the host,
prototype tampering, resource exhaustion, process crashes, persistence, real
authentication and OS isolation are outside this candidate. There is no real
email service, durable delivery, real-provider exactly-once claim, or proof of
the whole ADOS system or general AI safety.

## Governed Local Work extension

The original mail model, simulator, 54 shared scenarios and 90 decisions remain a
compatibility example. `governance.ts` is the separate, domain-neutral pure policy
used by the Governed Local Work coordinator and its SQLite admission transaction.
It binds a delegation, execution subject, current revision, exact profile scope,
host time, logical effect quota and uncertainty. `EXISTING` only recognizes a
stored logical effect; it is never permission to dispatch the worker again.

`wire.ts` shares only JSON syntax, decoded duplicate-key and Unicode validation.
The mail core explicitly keeps `integerOnly: true`; scientific profile schemas
may accept finite negative and fractional numbers. An extra field is still
rejected by the schema of each boundary.

`Governance.lean` models finite sequential control/admission semantics, and
`GovernanceMain.lean` independently executes the shared governance traces. Run
`npm run verify:governance` for the integrated checks. The actual implementation,
theorem-to-runtime correspondence, trust assumptions and limits are recorded in
[the governance architecture](../../docs/GOVERNANCE_ARCHITECTURE_V0.1.md).
Neither the finite comparison nor these theorems proves all TypeScript code,
SQLite, process containment or the entire ADOS system correct.
