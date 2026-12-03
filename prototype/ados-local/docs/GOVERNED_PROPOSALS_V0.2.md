# Governed proposals v0.2: wire and semantic contract

This describes the Phase 1 implementation interfaces. It is not an execution report or Owner acceptance record. The controlling engineering contract is `ADOS-GOVERNED-PROPOSALS-PHASE1`, version `1.0`, from `efb3522dc64942388e84980bfa95344aaafcb532`. Its raw Git blob SHA-256 is `f6ecb7aae1cce00424bb0adc464055882afa444b4370e629014e97d8f4114725`; the execution base is `aabd4953cf899ee64ed853053e101f3460fa3a90`.

## Versions and trusted boundaries

The existing `governance-action/v0.1` nine-field wire, pure authority engine, finite workers, profile definitions and independent verifiers retain their original meaning. New delegations opt into `governance-delegation/v0.2`. A version dispatcher selects the v1 or v2 reducer by the exact event namespace and rejects a mismatch with the record version. There is no fallback for an unknown namespace or object version.

Both versions use the same EventStore, SQLite event chain, JSON projections, transactions and lease/fencing mechanism. `governance-v1` / `governance-store/v0.1` remain physical store markers; they are not a declaration that all contained events have v1 semantics. No migration or old record rewrite is introduced.

The trusted local host constructs identities, timestamps and actions. Source payloads cannot supply Owner identity, grants, approvals, execution keys, shell commands, file paths or arbitrary parameters. This remains the existing trusted-host/same-OS-user prototype boundary, not an isolation mechanism against malicious same-user programs. Only `builtin_template` and test-isolated `synthetic_test` sources are supported. A real-model adapter is explicitly unsupported.

## Exact object shapes

The executable definitions are [`v2-types.ts`](../src/governance/v2-types.ts) and [`v2-wire.ts`](../src/governance/v2-wire.ts). Every listed object rejects extra or missing keys. Raw JSON first passes the unchanged duplicate-key and Unicode validator, including escaped duplicate keys. A proposer payload has a maximum of **16,384 UTF-8 bytes**, measured before parsing. The seed, requirement, plan, source and receipt object parsers additionally cap the full serialized object at 256 KiB. Identifier/text fields are bounded to 4,096 UTF-8 bytes unless a smaller dedicated bound applies; collections in requirements, plans and permissions have at most 32 entries. Revisions are positive safe integers; quotas are nonnegative safe integers. Timestamps use valid ISO UTC milliseconds with an exact calendar roundtrip, and digests are lowercase `sha256:` plus 64 hexadecimal characters.

| Object | Exact fields |
| --- | --- |
| Operation | `operation_ref`, `profile_id`, `profile_version`, `profile_digest`, `scope`, `parameters`, `verifier_ref`, `artifact_kinds` |
| Delivery requirement | `requirement_id`, `operation_ref`, `required_artifact_kinds`, `verifier_ref` |
| `governance-requirements/v0.2` | `schema_version`, `revision`, `items` |
| `governance-plan/v0.2` | `schema_version`, `revision`, `operation_refs`, `source_ref` |
| `governance-proposal/v0.2` | `schema_version`, `operation_ref` |
| `governance-proposal-source/v0.2` | `schema_version`, `source_record_id`, `delegation_id`, `authenticated_subject`, `source_kind`, `proposer_ref`, `plan_revision`, `raw_payload`, `raw_payload_digest`, `created_at` |
| Source/effect link | `source_record_id`, `action_digest`, `effect_id` |
| Complete decision | `action`, `expected_revision`, `card_digest`, `payload` |
| `governance-receipt/v0.2` | `schema_version`, `receipt_id`, `delegation_id`, `actor_id`, `controller_id`, `authn_method`, `decision`, `decision_digest`, `issued_at`, `reason` |
| Requirement coverage | `requirement_id`, `operation_ref`, `verifier_ref`, `effect_id`, `status`, `artifacts`, `reason` |
| `governance-candidate/v0.2` | `schema_version`, `requirements_revision`, `requirements_digest`, `pinned_digest`, `profile_digest`, `input_digest`, `coverage`, `effect_ids`, `artifacts`, `summary`, `digest` |

The v2 seed contains `schema_version`, `delegation_id`, `goal`, `profile_id`, `profile_version`, `profile_digest`, `execution_profile`, `pinned_digest`, `trust_profile`, `subject`, `owner_actor_id`, `inputs`, `output_requirements`, `capabilities`, `requirements`, `plan`, `proposed_scope`, `max_effects`, `scenario` and `synthetic`. Its `inputs` contains `input_path`, `input_digest`, `method`, `implementation`, `setup_description` and `verification_description`. The implementation object contains compiled-module/Node/lockfile and fixed-contract pins produced by the Coordinator. It is not proposer input.

Requirements are nonempty and have unique requirement IDs and operation references. Their verifier and required artifact kinds must match the fixed operation definition. A plan is an ordered, nonduplicated operation-reference list and may be empty. Changing a plan does not change requirements or permission. Requirements can remain present when current permission cannot satisfy them.

## Digests and operation expansion

`raw_payload_digest` hashes the exact UTF-8 bytes of the saved payload string. Whitespace and key ordering are preserved in `raw_payload`; the payload is not reserialized before this digest. Other content digests use the repository's unchanged `hashCanonical` helper over canonical JSON.

An operation reference is `operation:` followed by the canonical digest of its complete operation definition without `operation_ref`. The definition binds profile ID/version/digest, exact action scope, actual fixed parameters/defaults, verifier and artifact kinds. Signal fitting declares the intercept, numerical tolerance, observations per resource and entire-CSV read scope. Software repair declares the fixed target, replacement and independent test cases. Parameters cannot be supplied by a proposal.

The action's `params_digest` retains the existing worker/profile rule: canonical digest of `{profile_digest, resource, method}`. The operation reference additionally binds the expanded parameter/default definition. The host creates the unchanged nine-field action using the delegation, pinned execution subject, operation scope and `logical_key = operation_ref`. Changing a source ID or plan revision therefore cannot create a fresh business effect for the same operation.

The card digest binds the seed, overall revision, requirements, plan, control state, current permission/quota, grant, consumed quota and candidate digest. A receipt's `decision_digest` binds its complete decision, including every proposed permission and requirement change. The candidate digest binds its complete body without `digest`: requirements version/digest, input/profile/implementation pins, coverage, effects, artifacts and the complete attempt/source evidence summary.

The v2 implementation binding retains the original execution-module, Node and lockfile pins and adds the compiled v2 parsing, operation adapter, proposal template, reducer, coverage, dispatcher, EventStore, Coordinator and UI/control interpretation modules. `V2_EXECUTION_MODULE_PATHS`, `V2_TRUSTED_MODULE_PATHS` and `PHASE1_CONTRACT_V2` are shared exact definitions for construction and wire validation. The binding has exact fields `node_version`, `node_digest`, `modules`, `lock_digest`, `contract_digest`, `base`, `semantic_version`, `trusted_modules` and `phase1_contract`; both module maps must contain precisely their declared names and valid SHA-256 digests. Seed validation recomputes `pinned_digest` from `{profile_digest, capabilities, implementation, input_digest}`. Synthetic seeds follow the same schema. Existing stored bindings are never repinned. Source-only documentation edits do not change compiled pins; changing trusted executable bytes requires a new v2 delegation.

## Source submission and replay

The business entrance is `GovernanceCoordinator.submitProposal(sourceRecordId)`. `recordProposal(rawPayload, sourceKind, proposerRef)` is the trusted intake helper; it derives the delegation, subject, plan revision, digest and timestamp. The template helper creates the same immutable source shape. It never invokes a worker.

Inside the existing write transaction, submission proceeds in this order:

1. Read the stored source and validate its immutable bytes/digest, task, subject and supported source type.
2. If a source/effect link already exists, return `EXISTING` for that effect. A changed plan does not erase this historical association. Recognition does not dispatch or reserve quota.
3. For a previously unaccepted source, require the current plan revision, strictly parse the saved payload and expand the trusted operation.
4. Use the existing exact logical-admission function against the current lease-protected state. A known operation under a new source can only link to the existing effect. A key conflict or global UNKNOWN remains governed by the original authority rules.
5. For a new admission, write the source/action/effect link and original effect reservation in the same event and transaction. The Coordinator performs the existing dispatch and last worker-launch checks, then uses the actual existing worker and verifier.

Invalid raw payloads may remain as source audit records, but they cannot create an effect, reserve quota or modify requirements/permission. Replaying sources and opening a task never starts a worker. Source creation and effect links invalidate a candidate whose evidence summary would otherwise become stale; an explicit subsequent refresh derives the current candidate.

Admission can commit before first dispatch is possible, for example while another delegation has a running worker. Explicit `start()` / console `continue` can advance that original `INTENT_RECORDED` effect when it is still `RESERVED` and has never started. This does not resubmit the source, allocate another effect or charge another slot. Dispatch rechecks the current plan, exact operation/action/source association, permission, time, quota, global activity and cancellation obligations, lease/fencing, inputs and implementation. The final check after setup again checks authority, plan and global activity before spawning. A changed plan revision is acceptable only if it still includes that exact operation. `DISPATCHING`, `RUNNING` and `UNKNOWN` remain observation/recognition cases. Opening, replay, source resubmission and the `RESUME` control by itself do not dispatch.

## Complete Owner decisions

| Action | Exact payload | Effect |
| --- | --- | --- |
| `APPROVE`, `PAUSE`, `RESUME`, `CANCEL` | `{}` | Retain the existing bounded grant/control meanings. |
| `RESTRICT_PERMISSION` | `{permission: {allowed_actions, max_effects}}` | Only shrink exact scope/quota; requirements revision stays unchanged. |
| `REVISE_REQUIREMENTS` | `{requirements}` | Advance the requirements revision by one; grant and in-flight effects remain unchanged. |
| `APPLY_CHANGE` | `{permission, requirements}` | Validate and apply both complete changes in one SQLite transaction. Any error rolls back the whole event and projection. |
| `ACCEPT`, `REJECT` | `{candidate_digest, requirements_revision}` | Bind the current candidate and current requirements; rejection also requires a reason. |

All controls require the trusted Owner channel, current overall revision/card digest and a fresh receipt. Exact duplicate receipts are read-only recognition; changed reuse is rejected. Production controls require the real local TTY identity path. Synthetic receipts have a separate controller and are valid only for synthetic test records.

Plan revisions and Owner decisions advance the overall revision. Requirements and plans have their own revisions; source, effect, observation and candidate events do not pretend to revise either semantic object. A permission change can cancel unsent work or create in-flight disposition obligations, but it never deletes history or refunds consumed effects. Removing a requirement alone does not cancel work. PAUSE/RESUME, plan changes and additional sources do not undo an Owner rejection. An explicit requirements revision establishes a new delivery object.

## Candidate coverage and acceptance

Coverage uses current requirements and exact operation identities, successful legal effects with source/action links, verified artifact identities and the fixed verifier. Current permission is deliberately not a coverage filter: a valid historical B result can still cover a B requirement after new B fits are forbidden. Missing B remains visible if there is no such result.

All attempts and failures remain in the candidate evidence summary, separately from the subset used for coverage. A candidate is not available with missing requirements, active work, UNKNOWN, unresolved cancellation obligations, cancellation, rejection or an already accepted terminal state. Wider unused permission never schedules additional work; only plan proposals drive execution.

Before acceptance, the Coordinator checks the pinned implementation and rereads the actual artifacts using the original independent verifier. Altered inputs, bytes or verification evidence cannot retain a stale green candidate. The receipt must still match the current card, candidate digest and requirements revision. Test receipts and test artifacts do not constitute real Owner acceptance.

## Event envelope and errors

Each `governance.v2.*` event has exact envelope fields `schema_version = governance-event/v0.2`, `event_binding`, `observed_time_floor_ms` and `data`. Its binding has `binding_version = governance-binding/v0.2`, `subject_kind = governance-delegation`, `delegation_id`, `pinned_digest` and `revision`. The existing chain supplies sequence, event hash, occurrence time and fencing token.

| Event suffix | Exact `data` fields |
| --- | --- |
| `created` | `seed`, `lease` |
| `lease` | `lease` |
| `approved` | `receipt`, `grant` |
| `control` | `receipt` |
| `source` | `source` |
| `plan` | `plan`, `authenticated_subject` |
| `admitted` | `effect`, `link` |
| `linked` | `link` |
| `dispatching` | `effect_id` |
| `observed` | `effect_id`, `observation` |
| `candidate` | `candidate` |
| `decision` | `receipt` |

| Error family | Meaning |
| --- | --- |
| `INVALID_INPUT`, `DUPLICATE_JSON_KEY` | Invalid exact schema/type/length/Unicode or duplicate raw key. |
| `UNSUPPORTED_CAPABILITY`, `UNSUPPORTED_GOVERNANCE_VERSION` | Unknown object/event/profile/operation/source semantics; no version fallback. |
| `SOURCE_DIGEST_MISMATCH`, `PROPOSAL_SOURCE_CONFLICT`, `PROPOSAL_SOURCE_NOT_FOUND`, `PROPOSAL_SOURCE_INVALID` | Stored bytes/identity mismatch, conflicting immutable source, absent source or invalid source timing. |
| `SUBJECT_MISMATCH`, `PROPOSAL_SUBJECT_MISMATCH`, `OWNER_CHANNEL_REQUIRED` | Task/execution-subject or Owner/test-channel mismatch. |
| `STALE_PLAN`, `STALE_DECISION`, `DECISION_DIGEST_MISMATCH` | Stale semantic revision/card/candidate, changed receipt or mismatched complete decision payload. |
| `GOVERNANCE_EVENT_INVALID`, `GOVERNANCE_CANDIDATE_INVALID` | Replay/transition invariants or derived candidate contents do not match. |
| `AUTHORITY_CLOSED`, `SCOPE_MISMATCH`, `BUDGET_EXCEEDED`, `EFFECT_KEY_CONFLICT`, `EFFECT_UNKNOWN`, `CLOCK_UNTRUSTED`, `LEASE_FENCED`, `VERIFICATION_FAILED` | Retained execution, quota, uncertainty, fencing and verification safeguards. |

Errors can include a diagnostic suffix after `:`. Rejection may be a returned admission result or a thrown validation error; neither authorizes dispatch. The sole authoritative implementation report records the actual tests, environments, artifacts and outstanding Owner experience. This interface description makes no additional test or deployment claims.
