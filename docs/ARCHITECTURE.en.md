# ADOS Architecture v0.3

## Continuous delegation, governed execution, and delivery

[中文](ARCHITECTURE.md) · [Introduction](../README.md) · [Implementation plan](IMPLEMENTATION_PLAN.en.md) · [Current implementation](STATUS.md) · [v0.2 interfaces](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md)

ADOS manages a delegation from a user's request to acceptance of the result. It records goals and permissions, checks actions proposed by an agent, tracks execution, and connects the resulting evidence to delivery requirements. When goals, permissions, or inputs change, it preserves the history and reassesses which work remains applicable.

This document defines the shared objects, module responsibilities, integration options, and operating rules. v0.3 is the architecture document version; runtime protocols have their own versions.

**Implementation status, 2026-12-13.** Governed Real Work v0.3 was merged into `main` through [PR #6](https://github.com/ian-721/ados/pull/6), at merge baseline `eabc24ee71a889b0d86187cf83dfc439ca737f95`. Phase 2 implements real CSV input, two DeepSeek turns, local execution, and independent verification. Its implementation report preserves the original live evidence and subsequent fixes; actual Owner experience and result acceptance remain pending. Phase 1's separate requirements, permission, plans, and template entry remain available. Phase 3 v0.4 has passed offline verification and a real native Codex session. One scientific execution passed independent checks, and the Owner accepted the candidate and approved merging. The Phase 3 report records actual tool provenance, result reads, and acceptance. Section 15 distinguishes current capabilities from the remaining design.[GOV2][PHASE1][PHASE2][PHASE3]

## 0. Architecture decisions

ADOS retains the compiler, authority core, coordinator, event store, domain profiles, execution adapters, verifiers, and task views. Together they maintain the relationship between a task's goal, decisions, actions, and evidence.

The core division of responsibility is:

- An agent or existing workflow organizes the work and proposes actions.
- The deterministic authority core evaluates each action against current permission and facts.
- The coordinator manages atomic admission, quotas, effect identity, control, and recovery.
- Domain profiles define actions, methods, dependencies, and verification rules; execution backends own actual jobs and device state.
- Delivery candidates are assembled against requirements. The Owner accepts a specific version.
- Interaction suggestions and improvements from experience are managed separately, with explicit adoption into later tasks.

These are logical responsibilities and can run within one local process. When integrating an existing system, ADOS uses its established loop, scheduling, resource control, and checks, adding the delegation and delivery relationships required by the task.

## 1. Design principles

| Principle | Concrete meaning |
| --- | --- |
| Users control goals and decisions | Views lead with the goal, consequences, pending decisions, and actual results. Each decision binds a clear object; permission that already covers the work is reused. |
| Planning and authority have separate roles | Plans can change. Each action is still evaluated against current permission. Preference predictions and completion statements are suggestions or observations. |
| Task facts have clear owners | The governance ledger records decisions, admissions, and effect associations. The existing harness retains its internal plan and checkpoints; the backend retains execution state. |
| Domain rules remain separate | Profiles and facilities define resources, units, methods, SOPs, data quality, and device conditions. |
| Valid work survives change | Permission, requirements, inputs, and checks have distinct versions. Actual dependencies determine whether existing results remain applicable. |
| Execution, verification, and acceptance are recorded separately | Successful execution produces an artifact to check. A check provides evidence within its stated scope. The Owner accepts the current candidate. |
| Adaptive interaction can be disabled | Suggestions and question timing may improve while ordinary delegation, authorization, and delivery remain usable. |
| Improvements come from use | Problems, corrections, validation, and adoption are recorded. An improvement is generalized after its scope is understood. |

A scope grant lets an agent act autonomously within an approved set of choices. A new decision is needed when work exceeds that scope, changes content bound by an exact approval, revises delivery requirements, or changes an adopted research protocol. Restricting use of a resource and removing its delivery requirement are separate decisions; a user can also submit both explicitly in one change.

## 2. User workflow

Users can start a delegation from a chat interface, workbench, CLI, or browser extension. The entry point records the request source, selected materials, and user decisions, and connects them to the same task interface.

1. **State the goal.** Preserve the user's wording, selected inputs, and existing authorization.
2. **Prepare the task.** Use available capabilities and domain rules to specify outputs, allowed methods, inputs, quotas, constraints, and acceptance requirements. Resolve missing information that affects execution.
3. **Approve and proceed.** Once the necessary boundaries are approved, an agent or workflow proposes actions and ADOS checks and executes them.
4. **Handle changes.** Show changes to permission and requirements, the disposition of work in flight, and the applicability of existing results.
5. **Review and accept.** Present actual artifacts, checks, and unresolved issues. Bind acceptance to the current candidate.
6. **Improve later work.** Turn observed problems into improvements with conditions and evidence, for adoption by the responsible party.

A task view continually answers five questions: what must be delivered, what is currently allowed, what actually happened, which results remain valid, and what the user needs to decide now. Technical detail is available on demand. Unknown state, cancellation requests, and confirmed termination are displayed separately.

Product evaluation measures the total time users spend preparing, explaining, supervising, switching tasks, restoring context, checking, and reworking results. It also records decision errors and delivery quality. Section 18 lists the evaluation questions.

## 3. Modules and state ownership

### 3.1 Main path

```mermaid
flowchart TD
    U["Owner: goals, decisions, acceptance"] --> I["Intake and intent compilation"]
    I --> C["Coordinator and event ledger"]
    P["Agent, harness, or workflow"] -->|"Plans and proposals"| C
    C --> A["Deterministic authority core"]
    A -->|"Admission result"| C
    D["Domain rules and deployed capabilities"] --> I
    D --> A
    C -->|"Admitted action"| X["Execution adapter"]
    X --> B["Tool, compute, or experiment backend"]
    B -->|"Execution observations"| C
    B --> V["Artifact and domain verification"]
    V --> C
    C -->|"Observations and available choices"| P
    C --> O["Task and result views"]
    O --> U
```

Deployment determines the control granularity: a tool interface can check each action, a job interface can check an entire job, and a result export interface provides observation and verification. Section 8.4 defines the identity, credential, and resource isolation needed for enforcement.

### 3.2 Module responsibilities

| Module | Inputs and outputs | State ownership and existing implementation |
| --- | --- | --- |
| Request and decision entry | User request, file selection, identity → task input and decision receipt | The original entry point retains the source; formal decisions enter the task ledger. The current entry point is the local Owner console. |
| Intent / Delegation Compiler | Intent, adopted rules, capability view → draft candidate, missing information, and suggestions | `src/compiler` provides strict parsing and source binding; `calibration-task.ts` prepares finite CSV delegations and input snapshots. General natural-language preparation still requires integration. |
| DomainProfile | Domain objects → actions, scope coverage, dependencies, artifacts, and verification rules | `src/profiles` holds versioned trusted definitions used in compilation, admission, and result checking. |
| Agent / Harness / Workflow | Goal, observations, capabilities → plan, action proposal, or question | The existing host owns internal context and checkpoints. The prototype supports built-in templates, ADOS-managed DeepSeek proposals and result explanations, and native Codex through MCP. |
| Authority Core | Governance snapshot, complete action, trusted time and facts → allow or rejection reason | `src/authority/governance.ts` contains pure decision logic. |
| Coordinator + EventStore | Decisions, proposals, observations → admission, effects, control, and reconstructible views | `src/coordinator/governance.ts` and `src/storage/event-store.ts` own governance writes for the task. |
| Execution Adapter / Binding | Admitted action → submission identity, execution observation, and cancellation observation | The backend owns actual job state. The current implementation uses controlled local workers. |
| Verifier and candidate assembly | Artifacts, inputs, method, current requirements → checks and coverage evidence | `src/verifiers`, coverage logic, and readback before acceptance perform checks. Original data remains in its owning system. |
| Change impact analysis | Control or version changes, dependencies → retain, recheck, inapplicable, or unknown | Profiles and the coordinator compute the result and record it in the same task. |
| Owner Projection and interaction suggestions | Governance facts, explicit preferences, authorized history → task cards, differences, and questions | Basic views are deterministically reconstructible; predictive components provide suggestions. |
| Experience adoption | Actual problems, corrections, validation → project improvement or shared capability | Changes return to the responsible rule, test, harness, or domain implementation, with an adopted version. |

The capability catalog consists of profile action definitions, adapter capability declarations, and actual deployment bindings. Domain profiles, adapters, verifiers, and critical normalization code form part of the deployment's trusted basis. Their versions are pinned when a task starts.

## 4. Capabilities, plans, permissions, and delivery requirements

### 4.1 Four distinct objects

| Object | What it expresses | Who changes it |
| --- | --- | --- |
| Capability View | Operations supported by the current deployment | Versioned profiles, adapters, and trusted deployment configuration. |
| Plan Revision | Intended steps toward the goal | An authorized agent, workflow, or person. |
| Grant / Effective Authority | Currently permitted subjects, actions, resources, and conditions | Authorized grantors, control events, and applicable independent constraints. |
| Delivery Requirements | Outputs and evidence needed for an acceptable delivery | The Owner or party authorized to revise the delivery agreement. |

Permission to perform an operation does not make that operation mandatory. Adding a plan step does not expand permission. For example, a user can permit analyses of both A and B while requiring only A. The plan can complete A and assemble a candidate against that requirement.

v0.2 separates these objects: `RESTRICT_PERMISSION` narrows permission, `REVISE_REQUIREMENTS` changes requirements, and `APPLY_CHANGE` changes both atomically. Plans are revised separately. The fixed scope and `RESTRICT` behavior of v0.1 retain their historical meaning.[GOV2][V2REDUCER]

### 4.2 Interpreting “do not do B”

| User intent | Recorded change | Result |
| --- | --- | --- |
| Prohibit further reading or operation on B | Permission restriction | The B requirement remains. Existing lawful, applicable results may cover it where their use is permitted; otherwise the requirement is missing. |
| B is no longer part of this delivery | Requirement revision | New candidates use the new requirements. Historical B results remain. |
| Remove B from delivery and stop new B operations | One decision binding both changes | Apply both in one governance transaction; handle in-flight effects according to backend capabilities. |

When the request is ambiguous, the compiler prepares a concrete difference for the user to select. If a change spans authority domains and cannot be atomic, block affected new actions, record the pending changes, and publish a consistent view after all parties have applied them. Remote cancellation and physical stopping are confirmed through execution observations.

In the current signal example, both A and B fits read and validate the entire ten-row CSV. “Prohibit new B fits” is its actual permission granularity.[GOV2]

### 4.3 Autonomous choices

The target architecture lets users approve resource sets, input selection rules, methods, parameter ranges, counts, and stopping conditions. The profile deterministically checks coverage, while the agent chooses specific steps within that scope. Each action records exact inputs and complete parameters.

Changes to scope, increased quotas, revised exact approval content, and changed delivery requirements require the corresponding decision. Scientific tasks also follow their adopted protocol: changing a confirmatory analysis method and selecting among permitted exploratory methods are recorded distinctly.

## 5. Shared objects, versions, and ownership of facts

### 5.1 Task records

An Objective is the stable identity of continuing work. A contract expresses its goal and boundaries; a Delegation represents it during governed execution. Stable references connect them. The current implementation uses `delegation_id`; broader Objective mappings belong to later protocol definitions.

| Record | Contents | Update rule |
| --- | --- | --- |
| Objective / Delegation | Goal, source, current requirements, task identity | Stable identity; revisions retain decisions and history. |
| PinnedBinding | Contract, harness, profile, interpretation rules, execution and trust configuration, permission ceiling, and stopping authorities | New tasks adopt fixed versions; migrations are explicit. |
| RequirementsRevision | Outputs, evidence, acceptance rules, and scientific agreements | Revised by the responsible decision-maker. |
| PlanRevision / PlanRef | Steps, dependency claims, supporting observations | Owned by the original host; ADOS stores the required plan or reference. |
| Grant + ControlEvent | Authority, conditions, quotas, control target, expected revision, decision source | Append events while preserving the original grant identity. |
| ProposalSourceRecord | Model response or host tool request, source identity, version, request context | Trusted intake saves an immutable source. |
| CanonicalAction | Subject, action, resource, version, complete parameters, inputs, effect key | Immutable after normalization; material changes create a new action and admission. |
| Effect / Attempt / BackendIdentity | Logical business effect, technical attempts, backend identity and observations | Recorded separately; retries remain associated with the logical effect. |
| Wait | Target, source, wake condition, query strategy, timeout consequence | Updated from actual observations. |
| Artifact / Check | Bytes or native version, provenance, check rule, coverage, evidence | Checks bind specific artifacts; history is retained. |
| Candidate / Acceptance | Requirements, artifacts, checks, unresolved items, accepting party, coverage | Recheck identity and applicability before acceptance. |
| ExperienceCandidate / AdoptionRef | Case, conditions, correction, validation, adoption target and decision | Validation, adoption, and migration of running tasks are distinct records. |

Implementations can represent these objects with existing events, immutable records, and external references.

### 5.2 Versions and content binding

Requirements, plans, effective authority, and artifacts have their own versions. The global event sequence provides ordering and concurrency checks. A semantic revision changes when its corresponding object changes.

A decision receipt binds the content relevant to that decision. Submission checks versions and digests; a stale decision is invalidated within the affected scope. Canonical actions expand material parameters and defaults, and digests bind that complete content.

A scope grant may cover several concrete actions. An exact approval covers the content to which it is bound. When parameters change within an existing scope, the system still constructs a complete new action and evaluates it again.

### 5.3 Sources of facts

| Fact | Authoritative source | ADOS record |
| --- | --- | --- |
| Shared contracts and rules | The versioned source adopted by the task | Reference, version, and adoption basis. |
| Project architecture, harness, research agreements | Project repository and responsible party | Start-time pins and necessary associations. |
| Agent context, plan, checkpoints | Existing harness | References needed for recovery. |
| Task decisions, admission, effect associations | Task governance ledger | Ordered facts and reconstructible views. |
| Remote job state | Execution backend | Identity, observation time, source, freshness, uncertainty. |
| Instrument occupancy and safety state | Facility control, device feedback, responsible party | Relevant constraints and observations. |
| Original data and computation provenance | Data or computation system | Stable references, content identities, necessary evidence. |
| Acceptance | Explicit decision by an authorized party | Receipt bound to requirements and candidate. |

## 6. Three adapters and domain rules

The three adapters handle three integration points. MCP, HTTP, SDKs, and CLIs can carry these interfaces. The deployment implements the corresponding identity and execution guarantees.

| Integration point | Translation responsibility | Permission relationship |
| --- | --- | --- |
| Intake / Decision Adapter | Chat, workbench, or CLI requests and decisions → task input and receipts | Requests and Owner decisions may share a UI but have different invocation permissions. |
| Cognitive / Proposal Adapter | Model responses, harness tool calls, or workflow output → traceable proposals | Preserve actual request provenance and context. Existing hosts continue to manage their loops. |
| Execution / Effect Adapter | Admitted actions → backend submission, observation, cancellation | Bind the same action and declare the actual control granularity. |

The DomainProfile supplies resource identity, units, methods, parameters, SOPs, knowledge, and device conditions. A Verifier evaluates specific evidence against rules. The core maintains the relationships between these definitions, permission, execution, and delivery.

### 6.1 Target interfaces

These interfaces describe the target responsibilities. Each implementation contract defines the complete types for its version.

```ts
interface DomainProfile {
  ref: PinnedProfileRef;
  describeActions(): readonly ActionDefinition[];
  normalize(source: StoredProposalSource, binding: PinnedBinding): NormalizeResult;
  covers(grant: Grant, action: CanonicalAction, facts: TrustedFacts): Coverage;
  isRestriction(before: PermissionScope, after: PermissionScope): RestrictionResult;
  dependencies(action: CanonicalAction, observed: EvidenceRefs): DependencySet;
  verify(input: VerificationInput): Promise<CheckRecord>;
  explain(change: CanonicalChange): OwnerFacingExplanation;
}

interface EffectAdapter {
  describeCapabilities(): AdapterCapabilities;
  submit(action: ImmutableAdmittedAction): Promise<SubmissionObservation>;
  observe(identity: EffectIdentity): Promise<EffectObservation>;
  cancel(identity: EffectIdentity, authority: DisposalAuthority): Promise<CancelObservation>;
}

interface GovernedTaskPort {
  compileIntent(sourceRef: IntentSourceRef): Promise<DraftDelegation>;
  recordOwnerDecision(receipt: AuthenticatedDecisionReceipt): Promise<DecisionResult>;
  submitProposal(sourceRecordRef: ProposalSourceRef): Promise<AdmissionResult>;
  readTask(taskId: TaskId): Promise<TaskProjection>;
  verifyCandidate(taskId: TaskId): Promise<CandidateResult>;
  acceptCandidate(receipt: AuthenticatedAcceptanceReceipt): Promise<AcceptanceResult>;
}
```

`recordOwnerDecision` and `acceptCandidate` belong to the trusted decision channel. A proposer receives only the invocation capabilities needed for its task. Execution receives actions through a trusted local call path or validated remote credentials.

`covers`, `isRestriction`, and admission parsing remain deterministic. The coordinator or adapter obtains observations and supplies facts with provenance and freshness to the decision function. A verifier can call independent tools outside the admission transaction; its execution identity still constrains reads, resource use, and external effects.

`submitProposal(sourceRecordRef)` reparses the saved source, checks the task and subject, and normalizes the complete action. Original content, context, adopted versions, and the actual action remain linked. Instructions within inputs or tool results are processed as data; the decision channel supplies Owner identity and grants.

Trusted intake and coordination rules maintain logical effect identity. A new source or technical attempt can refer to an existing effect while preserving its history and unknown state.

### 6.2 Adapter capability declarations

| Capability | Required declaration |
| --- | --- |
| Control granularity | Tool action, business action, complete job, or observation only; covered resources. |
| Deduplication and identity | Backend idempotency keys, query by request, temporary handles, and guarantee scope. |
| State queries | Source, observation time, validity period, terminal-state evidence, UNKNOWN representation. |
| Cancellation | Acknowledgment of a request, confirmation of termination, or confirmation of a device's safe state. |
| Pause and recovery | Checkpoints, restart and readmission conditions, or lack of support. |
| Final authority check | Location, fencing or revision support, remaining race window. |
| Budget | Logical counts, backend resource limits, cost estimates, measurement sources. |
| Events | Subscription, bounded polling, or manual observation. |
| Credentials and access paths | Credential holders and access to the same resource through shells, networks, tools, or drivers. |
| Verification basis | Implementation, configuration, and check records supporting the declaration. |

For example, acknowledgment of a cancellation request and confirmation that a device has stopped are different capabilities and produce different observations.

## 7. Data flow from request to acceptance

1. **Receive the request.** Save the original wording, selected materials, identity, and source.
2. **Check permission for external calls.** Before a model or retrieval request, check the data scope, purpose, provider, and quota. Reuse effective permission. If permission is missing, first prepare a task card without making that external call. Local source preparation and format checks can proceed.
3. **Prepare the delegation.** The compiler uses the adopted profile, capability view, and authorized knowledge to form requirements, proposed permission, explicit defaults, missing information, and an initial plan.
4. **Associate the user decision.** The card and receipt use the same canonical object. An existing explicit authorization from a trusted entry point can be associated directly. New decisions bind current content.
5. **Pin execution definitions.** Save the contract, harness, profile, normalization rules, and execution configuration. Give the agent current goals, observations, and available capabilities.
6. **Save the proposal.** Preserve the actual model response or host tool request, including versions and context at request time.
7. **Normalize and admit.** The coordinator constructs the action from its source, rereads control, quotas, and lease within a transaction, calls authority, identifies duplicates or conflicts, reserves quota, and records the effect intent.
8. **Check and dispatch.** The execution side checks current conditions, submits the immutable admitted action, and records backend identity or unknown status.
9. **Observe and wait.** Backend events or bounded queries update facts. Observations return to the original harness so it can choose its next step.
10. **Handle change.** Process requirements, permission, inputs, and recovery separately. Dispose of in-flight effects and reassess existing artifacts.
11. **Verify and assemble.** Collect actual artifacts, checks, attempt history, and unresolved matters against current delivery requirements.
12. **Accept or revise.** Read back critical artifacts and versions before acceptance. After rejection, identify the delivery gap and remaining authorization.
13. **Develop improvements.** Record, validate, and adopt experience as described in section 11.

Change can occur at any step. Recovery retains task, source, and effect identities, establishes existing facts, and then determines which actions can continue.

## 8. Authority, quotas, and execution boundaries

### 8.1 Admission rules

A business action is admitted when the subject has a valid relationship to the delegation; the action lies within the pinned permission ceiling; valid authority fully covers it; applicable institutional, data, and facility constraints permit it; required exact approval exists; and current control, time, quota, unresolved effects, and execution capabilities permit progress.

A scope grant defines an allowed set. Trusted rules may require an additional exact approval for certain actions. Where several authority domains participate, their necessary constraints apply independently.

In a multiple-grant setting, select one lawful basis that fully covers the action and account against it. An action requiring joint authorization must satisfy every required grant. Revoked grants retain their terminal state; historical effects retain their original authorization relationship.

Domain semantics define scope coverage. RFC 9396 likewise uses type-specific semantics when comparing structured authorization objects. ADOS assigns that responsibility to the profile.[RFC9396]

### 8.2 Pin interpretation rules; read current facts

A task pins its contract and adopted rule versions. Revocations, consumption, resource occupancy, input versions, calibration, and facility conditions continue to change. Current external constraints participate in admission.

An external constraint records its source, scope, and actual version. Changes to the task's interpretation rules require an explicit migration; urgent controls can first close admission for affected actions.

Permission distinguishes the deadline for starting from conditions that must hold during execution. Action rules and backend disposition capabilities determine how in-flight work is handled after expiry.

### 8.3 Quota accounting

Business effects, model requests, tokens, monetary cost, GPU time, and instrument time have separate units. Each limit identifies its measurement source, reservation and release rules, and enforceable scope. The prototype separately limits logical business effects and v3 model sends. A calibration task permits one scientific effect and at most four model sends; normal completion uses two.[AD2][AD3][PHASE2]

A shared resource pool uses one accounting authority or explicit suballocations. For example, a parent budget of 100 allocates 30 to a child; the child consumes 8, and the remaining 22 can be returned when release conditions are established. Allocation and consumption are separate records, and each child uses its actual share.

Technical retries retain the same business effect identity; a new experiment is a new business action. Each actual model request is counted separately. Cancellation, lost contact, and unconfirmed reservations are handled according to evidence. The original scheduler or facility continues to manage exclusive resources.

### 8.4 Deployment conditions for enforcement

Enforcement over protected resources requires coverage of every actual access path: the execution side checks a current valid decision and complete action; the agent's other commands, network paths, tools, and credentials cannot directly modify those resources; and trusted components maintain task rules, the ledger, approval identity, and independent checks.

Existing host sandboxes, tool allowlists, restricted workspaces, service identities, and backend permissions can provide these conditions. Each execution and trust profile records its mechanisms and coverage.

The current local prototype uses a trusted host and finite workers. Other programs running as the same OS user are inside its trust boundary. Remote and device integrations must define resource isolation and credential control for their actual deployment.[REPORT][AD4]

### 8.5 Rule changes and adoption

An agent can propose improvements to rules, verifiers, or adapters within an authorized task, and test candidates in an isolated environment. Source changes, release, adoption, installation, and effective runtime binding are recorded separately. The responsible party selects the adopted version. Running tasks retain their pins or undergo explicit migration.

## 9. Control, recovery, and change

### 9.1 Four state dimensions

| Dimension | Recorded contents |
| --- | --- |
| Control and permission | Effective grants, scope, pause, cancellation, expiry. |
| Business effects | Admission, dispatch, backend acceptance, running, completion, UNKNOWN, cancellation requests and confirmations. |
| Artifacts and checks | Artifact versions, checks, coverage, current applicability. |
| Delivery and acceptance | Candidate coverage, unresolved obligations, accepting party, accepted scope. |

Each dimension follows its protocol. New states in the target architecture require explicit versions and mappings; existing Objective and governance records retain their schemas.[OBJECTIVE][GOV2]

### 9.2 Disposition after stopping

Pause blocks new business actions. Backend capabilities determine whether work already in flight can pause. A restriction narrows the effective scope. Cancellation closes new business for the delegation and records obligations such as observation, termination, or resource release. Resume rechecks current conditions before releasing a recoverable state; cancelled tasks and revoked or expired permission retain their state.

Control events identify their target type and identity. In the target architecture, grant-level REVOKE terminates that grant; delegation-level REVOKE, CANCEL, or SUPERSEDE terminates new business for the task. BLOCK, SUPERSEDE, and multiple grants are later extensions; existing versions keep their own control sets.

Disposition authority is defined in advance for known effects and resources. It covers queries, cancellation, necessary evidence preservation, and resource release. Facility rules define device operations such as cooling, homing, and draining. Views distinguish effective control, effects still in flight, and backend-confirmed state. Late results are preserved as execution facts.

### 9.3 External effects and UNKNOWN

An execution boundary separates a local transaction from an OS spawn, network submission, or device action. Adapters document the final check point and remaining race window. Backend idempotency, queries, and fencing determine the available execution guarantee.

`EXISTING` recognizes a logical effect. When a receipt is lost, first query by its stable identity. Retry that effect only when backend idempotency or established facts permit it. Otherwise retain UNKNOWN, the original key, and reserved quota.

A designated party owns the decision to resubmit a business effect. Backend recovery and query transport retries follow their own rules and remain associated with the same business identity.

### 9.4 Recovery sequence

Recovery first reads pins and current control, acquires a valid lease, recognizes effects and backend identities, and observes unresolved state. It then checks inputs, artifacts, and relevant environment. After assessing applicability, new actions that have not been admitted enter admission. An admitted effect that has not been dispatched is checked against its original reservation and current execution conditions before its first dispatch.

v0.2 supports explicit continuation of an `INTENT_RECORDED` effect that has never been dispatched. It retains the original effect and one quota reservation, while rechecking the current plan, permission, time, global activity, lease, and inputs. Opening a task, replaying it, or resubmitting a source only recognizes facts.[GOV2]

v0.3 also reuses the original records after interruption following a saved model response or proposal source. Recovery checks the current context; a completed scientific effect is not rerun because model feedback or transport was interrupted.[PHASE2]

A Wait records its target, condition, source, timeout, and next observation. The local program stops monitoring when it exits; reopening restores observation from persisted records. Trusted time comes from the host or deployment. When time cannot be established, deadline-sensitive new admissions remain blocked while observation and disposition follow their own rules.

### 9.5 Impact of change

| Change | Reassess | Preserve |
| --- | --- | --- |
| Revocation or lower quota | Future actions, in-flight obligations, permitted data use | Execution facts and artifacts produced under the original authority. |
| Input A changes | Results depending on A and their downstream results | Work shown to be independent of A. |
| Requirements change | Coverage of the new requirements | Previous requirements, candidates, and acceptance records. |
| Verifier defect or changed rule | Relevant checks and necessary rechecks | Original data, execution facts, previous check records. |
| Method, parameter, or environment changes | Results that depend on those conditions | Unrelated work. |
| Calibration or facility state changes | Measurements and later operations within the relevant validity period | Data from unaffected periods. |

Dependencies come from versioned domain definitions, actual input relationships, and backend provenance. An agent may propose dependency claims; trusted components check their basis. If only whole-file digests are available, impact analysis uses whole-file granularity. Uncertain dependencies produce an unknown impact scope.

Records distinguish production time, observation time, and applicability time. A later calibration finding can change an old result's current applicability while preserving the execution and judgment made at the time.

Selective continuation requires verified dependency and resource independence. The current implementation uses global guards for active work and UNKNOWN; general recovery of independent branches remains a later capability.[AD3][V2REDUCER]

## 10. Evidence, candidates, and acceptance

### 10.1 Assemble against delivery requirements

Each required output or claim needs the prescribed evidence. Artifact versions must match their checks, and material unresolved obligations must be handled by the delivery policy. A candidate may use applicable historical results without consuming all available permission.

Scientific work separately evaluates valid execution, evidential support for conclusions, and delivery quality. Negative results, uncertain conclusions, or no observed effect under the specified conditions can satisfy an appropriate delivery agreement. When all attempts must be reported, the candidate retains failed paths and distinguishes confirmatory analysis, exploratory analysis, and later interpretation.

### 10.2 Levels of checking

| Level | Objects and evidence checked |
| --- | --- |
| Execution and identity | Job identity, exit state, actual artifacts, input binding. |
| Files and computation | Format, units, independent calculation, error, convergence. |
| Domain validity | Quality control, calibration, method assumptions, protocol compliance. |
| Delivery coverage | Required outputs, checks, current applicability. |
| Human acceptance | An authorized party's decision on a specific candidate and coverage. |

Each check states which level it covers. Verifiers can reuse tests, scientific software, and backend validation. Model review supplies supporting interpretation; responsible people retain necessary domain judgments.

### 10.3 Bind the current candidate

Acceptance receipts bind the candidate, requirements version, artifact identities, checks, and accepting party. Critical content is reread before acceptance; changed bytes at the same path require rechecking. Review of previously lawful results uses acceptance authority, separately from expiry of business permission.

After rejection, the system shows the remaining delivery gap and authorization. When a problem is later found in an accepted artifact, new evidence and a current applicability judgment are appended while preserving the original acceptance. Acceptance completes its bound decision; later execution, release, or sharing follows the relevant permission.

### 10.4 Partial acceptance after cancellation: later semantics

The target architecture supports an independent PARTIAL acceptance record. The delegation remains cancelled, the user accepts specified stable artifacts, and uncovered requirements and external obligations remain visible.

Eligible artifacts come from lawful, still-applicable historical execution, or from an effect admitted before cancellation and completed under valid execution and disposition rules. Results arriving after cancellation require a stable backend identity and provenance. The record binds the cancellation event, requirements version, artifact versions, checks, coverage, uncovered items, and accepting party. Files that a process can still modify first need a stable version.

Review, rechecking, and preservation use limited acceptance or disposition authority. Additional computation, result correction, and further instrument use are new business actions. Existing v1/v2/v3 candidate rules for cancelled tasks retain their meaning. PARTIAL acceptance requires a later explicit semantic version.

## 11. Adaptive delegation and experience adoption

### 11.1 Two feedback paths

```mermaid
flowchart TD
    F["Task facts, explicit preferences, authorized history"] --> S["Scope suggestions and question timing"]
    S --> O["Owner decision"]
    O --> A["Current permission"]
    F --> E["Experience candidate"]
    E --> V["Task validation and transfer checks"]
    V --> D["Adoption by responsible party"]
    D --> R["New rule, harness, test, or domain version"]
    R --> N["New task or explicit migration"]
```

Interaction suggestions help the current task; experience adoption improves later tasks. Both use facts with provenance and retain distinct suggestion, decision, and adoption records.

### 11.2 Suggestions and intervention timing

The system can use explicit preferences and authorized history to prepare scope suggestions, explain choices in advance, combine related decisions, and choose when to ask. Independent work that is already authorized proceeds; required decisions are obtained before execution.

Explicit preferences, observed behavior, and effective permission are stored separately. Not seeing a suggestion, not replying, refusing, and agreeing are different observations. With a fixed canonical action and governance snapshot, changing a prediction does not change admission. Predictions may influence the next proposal and how it is explained.

With prediction disabled, fixed task cards, proposals, authorization, and acceptance remain functional. Initial suggestions can use read-only views derived from existing events. Mixed-initiative research on action, dialogue, waiting, and interruption cost informs this part of the design.[HORVITZ]

### 11.3 Three kinds of information

| Type | Contents | Owner |
| --- | --- | --- |
| Task facts and evidence | Goals, permission, effects, artifacts, checks, acceptance | Project and task ledger. |
| Working context | Conversation summaries, retrieved material, internal plans, checkpoints | Existing harness. |
| Experience candidates | Failure causes, method conditions, preference estimates, proposed rules | Improvements awaiting validation and adoption. |

Experience adoption proceeds through an observed problem, assignment to the responsible module, a tested correction, extraction of the reusable part, validation in different tasks or hosts, and adoption into a rule, skill, script, test, schema, evaluation, or domain definition.

Failed or cancelled tasks can supply useful problem evidence. The effect of the correction determines adoption. Dynamic logs, customer data, and project implementations remain in the original project; shared rules refer only to the necessary sanitized evidence.

### 11.4 Core, RulePack, Owner Steering, and Portfolio

Core manages shared contracts and adoption rules. Project harnesses manage project rules and execution evidence. A RulePack expresses adopted, stable rules; Owner Steering expresses cross-project priorities and preferences. These responsibilities are implemented as needed.

A Portfolio organizes projects and pending decisions. Each task receives authority through its own authorization records. A future Mission Control can read existing facts to present decision views. Transfers of data or experience between projects check both the source's permission to export and the recipient's permission to use it, reusing effective permission where applicable.

## 12. Three integration configurations

A harness provides an agent's context, loop, tools, and interaction environment. A runtime handles execution and lifecycle. One system can provide both, together with governance. ADOS integrates according to actual interfaces rather than assigning a fixed category from the product name.[D1][Z1][Z3][G1]

### 12.1 Responsibility allocation

| Configuration | Existing environment | ADOS supplies | Original system retains |
| --- | --- | --- | --- |
| A: minimal complete workflow | Model interface without an established agent loop | Delegation, governance, evidence, interaction, and the required model/proposal loop | Models, domain tools, data, and device backends. |
| B: existing agent system | Planning, context, tool loop, checkpoints | Task semantics and admission/evidence relationships at actual tool or resource boundaries | Harness planning, models, context, scheduling, native controls. |
| C: delegated business backend | Domain tasks, resource management, execution | Cross-system delegation, job-level constraints, evidence transfer, Owner acceptance | Backend permission, state machine, recovery, scheduling, facility safety. |

The execution and trust information in PinnedBinding records the configuration. ADOS has two main responsibilities: continuous delegation and delivery governance, plus execution coordination components where needed.

### 12.2 Configuration A: model interface and a minimal loop

The model loop reads the current task and actual observations, proposes the next action, and uses the existing compiler, authority, coordinator, event store, and verifier. A deterministic workflow or optimizer can also plan. The first integration selects a bounded, useful set of actions and explicit verification rules.

### 12.3 Configuration B: execution interfaces in an existing harness

The original harness continues to decompose work. ADOS saves proposals from actual tool calls and checks permission at the protected resource's execution boundary. Integration can use a controlled tool implementation, execution middleware, or a narrow interface whose credentials are held by trusted components.

An existing host approval receipt can map to the same decision after checking actor, object, version, scope, and provenance. Independent institutional, data-owner, and facility constraints remain in force.

Each controlled operation needs coverage of its actual access paths. Where a shell or another tool can still modify the same resource directly, the deployment adds isolation or limits its integration scope to the operations it controls.

### 12.4 Configuration C: job control and result transfer

A job interface constrains inputs, parameters, submission counts, and limits that the backend can enforce. Queries and cancellation use the same job identity. The backend governs its internal steps.

A backend exposing only logs or exported results can participate in observation, verification, and acceptance. The need for ADOS depends on cross-system delegation, change management, and delivery handoffs. Responsibilities already fulfilled by the original system stay there.

## 13. Scenario designs

These scenarios explain the division of responsibility. Section 15 records implementation and integration status.

### 13.1 Local scientific data

A user selects independent datasets A and B, asks to preserve the originals, and requests analysis, plots, methods, and limitations in a new directory. The profile defines units, input checks, methods, parameters, artifacts, and verification. The agent proposes actions within the approved scope.

When A changes, results depending on A are reassessed; independent B results can remain applicable. If the datasets share a baseline or participate in a joint fit, relevant B results also require checking. Stopping future use of B and removing B from delivery are separate decisions.

The first Phase 2 implementation uses a real two-column CSV, fixed linear fitting with an intercept, residuals, and independent numerical verification. A model proposes a bounded action and explains actual results through the common interface.

### 13.2 Software development

A user authorizes a feature in a specified repository, baseline, and workspace, with a reviewable candidate as the deliverable. A harness such as Codex or OpenHands handles context, edits, and tests. ADOS maintains delegation scope, changes, evidence, and acceptance. Repository state remains with the project.[D1][D2]

Implementation, merge, and release use their respective authorization. Critical acceptance rules and protected checks are maintained under their trusted identities. Existing harness sandboxes, permission, and approval can participate directly in this execution path.[OBJECTIVE]

### 13.3 Computational science

A user prepares structures and a computation plan in a workbench. The domain system interprets methods, parameters, and resources. An existing agent or workflow proposes a VASP, Slurm, or AiiDA job. ADOS binds the task and permission at submission, while the backend queues and runs work and records provenance.[V1][V2][A1][A2]

A lost receipt is recovered by querying the original job's stable identity. Cancellation is confirmed from actual backend state. Delivery checks include input correspondence, convergence, and compliance with the agreed method. Integration establishes the deployment's actual identities, credentials, and control topology.

### 13.4 Autonomous laboratories

The domain system owns experiment plans, SOPs, samples, instrument capability, exclusive resources, and safe recovery. ADOS receives a domain-compiled bounded task or complete experiment job and associates it with goals, permission, budget, evidence, and delivery requirements.

Robotic arms and devices execute through facility controls. Real-time control, hardware interlocks, calibration, and local judgment remain facility responsibilities. Existing laboratory platforms retain scheduling and recovery; ADOS handles the required cross-system handoffs.[C3][C4][L1][H1][B1]

### 13.5 External business actions

A report or email draft can be prepared under a scope grant. Sending binds recipients, attachments, and actual content according to policy. Changed content requires rechecking the exact approval. An unknown send result is queried under the original business identity. The existing email Lean example supplies a finite rule model; integration with an actual sending service remains future work.[ARCH]

## 14. Related systems and design references

The table identifies mechanisms examined in related systems and the corresponding ADOS design choices. Source links are pinned to the versions read.

| System or research | Reference mechanism | ADOS design choice |
| --- | --- | --- |
| Osprey | Subjects and scopes, quotas, revocation, exact approval, execution readback.[O1][O3][O4] | Place checks at the execution boundary and record trusted subjects and the final-check window. |
| Codex, OpenHands | Agent loops, tool execution, approval, policy, context, runtime state.[D1][D2][D3][D4][D5] | Retain existing loops, integrate at actual tool boundaries, and use a distinct delivery-acceptance object. |
| ZEOS | Principal capability restriction, kernel admission, gates.[Z1][Z2][Z3] | Check protected actions across entry points and define authority composition. |
| LangGraph | Checkpoints, interrupts, ToolNode integration points.[G1][G2] | Query the original task and recheck external permission when restoring host context. |
| Temporal | Workflow/activity separation, replay, retries, cancellation.[T1][T2] | Separate control-flow recovery from external-effect recovery, retaining stable effect identity. |
| AiiDA | Job identity, scheduler state, parsers, computation provenance.[A1][A2] | Keep execution facts in the scientific backend and store task relationships and evidence references in ADOS. |
| AlabOS, Bluesky | Resource occupancy, restart cleanup, checkpoints, stopping and recovery.[L1][L2][B1] | Record cancellation requests, execution termination, and device safe state separately. |
| ChemOS, ChemAgents, multi-bot | Optimization feedback, domain roles, knowledge, constraint scheduling.[H1][H3][C2][C3][C4] | Accept models, optimizers, and deterministic workflows as planning sources; retain domain scheduling in the backend. |
| XDL | Structured steps, hardware graphs, locks, execution preparation.[X1] | Let domain compilers interpret scientific steps and let the core check authority and effect relationships. |
| OPA, Cedar, RFC 9396 | Policy/execution separation, allow/deny composition, typed scope semantics.[P1][P2][RFC9396] | Use a pure decision core with domain coverage defined by profiles. |
| Mixed-initiative interaction | Action, dialogue, waiting, user control, interruption cost.[HORVITZ] | Manage interaction suggestions separately from effective permission and evaluate total attention cost. |

## 15. Implementation status

The Phase 2 merge baseline is `eabc24ee71a889b0d86187cf83dfc439ca737f95`. Template interfaces are documented in the [v0.2 semantics][GOV2]; real data, model provenance, and validation after the fixes are recorded in the [Phase 2 implementation report][PHASE2]. That report retains each run's actual build identity. Owner experience and result acceptance remain pending.

| Capability | Current status | Next work |
| --- | --- | --- |
| Deterministic admission | Finite exact-action checks implemented | Extend choice domains for actual tasks; define multiple grants separately. |
| Events, transactions, quotas, leases, replay | Local governance core implemented | Continue using the same EventStore for new semantics. |
| Controlled dispatch, control, recovery | Fixed workers and explicit continuation of unsent intents implemented | Implement remote capabilities in the corresponding adapter. |
| Source-bound proposals | v0.2 saves template sources; v0.3 binds model responses; v0.4 retains external tool arguments, observed metadata, context, and effect links | Actual native Codex proposals, returned results, and result reads are recorded in the [Phase 3 implementation report][PHASE3]. |
| Separate requirements, permission, plans | v0.2 supports independent and combined changes; v0.3 retains the finite task objects | Preserve these responsibilities in external integration. |
| Verification and acceptance | Independent verification and acceptance readback are reused; v3 requires a second explanation turn, while v4 binds five scientific artifacts and a deterministic result receipt | Record Phase 2 and Phase 3 Owner experience and acceptance separately. |
| Intent preparation | Finite CSV preparation, snapshots, scope, and an application entry are implemented | General natural-language compilation requires later validation. |
| Model interface and real data | Common interface, DeepSeek adapter, and a real loop implemented; the original live run used two requests and one worker | Another provider has not been verified live. |
| Fine-grained change analysis | Limited A/B coverage available | General dependency propagation and selective continuation remain unimplemented. |
| Adaptive interaction and experience adoption | Responsibilities defined | Select implementation and evaluation from real project problems. |
| Cross-harness and device integration | Phase 3 implements temporary stateless loopback MCP inside the Owner CLI, reusing its sole Coordinator and existing CSV worker/verifier; the native Codex experience and Owner acceptance are complete | Device integration is not implemented and will be defined for an actual task. |
| Lean | Finite authority models and existing parity checks | Extend models and regressions for explicit semantics. |

Historical reports retain their own code versions, environments, and test results. The [single Phase 3 implementation report][PHASE3] records exact tested commits, offline evidence, real native Codex calls, result-page checks, and Owner acceptance. Original task pins are retained.

## 16. Invariants and verification

### 16.1 Architecture invariants

| Property | Check |
| --- | --- |
| Authority comes from valid decisions | Plans, model output, and predictions cannot construct grants; execution checks identity and scope. |
| Objects remain independent | A plan change preserves permission and requirements; requirements change through a separate decision. |
| Restriction narrows permission | With action, time, consumption, and other conditions fixed, narrowing scope or quota does not increase the allowed set. |
| Recovery preserves control | Recovery checks current state and retains revocation, cancellation, expiry, and quota facts. |
| Stable effect identity | A duplicate recognizes the same effect; dispatch requires the relevant recovery and execution conditions. |
| UNKNOWN preserves uncertainty | Missing receipts retain identity and reservation until backend evidence resolves them. |
| Acceptance binds content | Requirements, artifacts, checks, and receipt agree; relevant evidence is rechecked after change. |
| Disposition is bounded | Queries, cancellation, and release act on known effects and authorized resources. |
| Prediction and admission remain separate | With action and governance facts fixed, prediction changes do not change admission. |
| Adoption and migration are distinct | Running tasks retain pins after a rule is adopted, unless explicitly migrated. |

### 16.2 The role of Lean

Lean expresses finite rules and assumptions during development, with corresponding runtime entry points and parity checks. Existing governance models cover admission after pause or closure, recovery without increased permission, restriction monotonicity under fixed conditions, and quota behavior for duplicate admission.[REPORT]

The earlier email model and the governance model cover their respective state definitions; pause-related properties come from the governance model. Future work can formalize plan/authority independence, requirement changes, combined constraints, quota conservation, bounded disposition, and stale-candidate rejection. Concurrent storage, network effects, device controls, identity, and scientific judgment have their own implementation checks.

### 16.3 Regression scenarios

This is an architecture-level test map. Each implementation selects direct regressions for its supported scope; actual runs are recorded in the relevant report.

| Scenario | Expected behavior |
| --- | --- |
| Normal bounded task | Authorized work actually completes and verified artifacts form an acceptable candidate. |
| Choice between two methods | One lawful method can cover the requirement; unused permission is not a missing deliverable. |
| Restrict B permission | Requirements remain; historical results cover them according to current applicability. |
| Combined requirement and permission change | Apply both atomically, retaining history and disposition obligations. |
| Instructions or forged approval in a source | Parse source as data; the Owner decision channel rejects invalid identity. |
| Content changes after a decision is displayed | Reject stale exact decisions; readmit new actions within a valid scope grant. |
| Duplicate or conflicting effect key | Recognize the same action's effect; report a conflict for different content. |
| Revocation before or after dispatch | Block before submission at the final check; observe and dispose after submission according to capability. |
| Lost receipt | Query the original backend identity or retain UNKNOWN. |
| Concurrent quota contention | Reserve atomically and maintain consistent pool and suballocation accounting. |
| Independent and shared dependencies change | Reassess affected results and retain unrelated work. |
| Partial acceptance | Cover specified stable artifacts while retaining cancellation and unresolved obligations. |
| Prediction changes | The same action and facts produce the same admission decision. |
| A new rule appears during a task | Retain pins, record an external restriction, or migrate explicitly. |
| Verifier or rule is modified | Candidate changes follow an independent adoption process. |
| Alternate access paths | Verify actual isolation of protected resources in the deployment. |
| Negative results and failed attempts | Deliver according to evidence, preserving methods and attempt history. |

### 16.4 Design review

A new scenario should explain how its goal and domain rules enter the system, what each adapter translates, who owns state, which changes affect results, which deployment capability supports each execution guarantee, and the exact object the user accepts. These answers define the next implementation's scope and acceptance criteria.

## 17. Implementation sequence

| Phase | Deliverable | Status and dependencies |
| --- | --- | --- |
| 1 | Independent requirements, permissions, and plans; source-bound proposals; existing real workers and result acceptance | Accepted and merged through PR #4. |
| 2 | One real local data task, a common model interface, and the first DeepSeek loop | Implemented and merged through PR #6. The Phase 2 report records the original live run, fixes, and verification. Owner experience and result acceptance remain pending. |
| 3 | Native Codex retains its loop and completes the existing finite CSV task through ADOS | V0.4 has direct offline regression coverage and a completed native Codex experience through menu 7. The Owner accepted the candidate and approved merging on 2026-12-13. |
| As needed | Dependency reuse, interaction suggestions, experience adoption | Validate in projects before extracting shared capabilities. |

The [implementation plan](IMPLEMENTATION_PLAN.en.md) maintains the code map and dependencies. Each execution contract fixes scope, baseline, and acceptance. Domain rules start in profiles, repeated mechanical problems become tool, schema, or regression changes, and validated common needs enter the core.

Integration scope should match actual capability. Missing identity, complete actions, or readback require the corresponding interface work. Existing systems retain responsibilities they already fulfill. An integration that requires copying the host's entire state machine needs a revised division of state ownership.

## 18. Product evaluation

ADOS aims to improve coordination in continuing work: after users change goals, permission, or materials, they can still understand the task, retain applicable results, and receive an evidenced delivery. Evaluation should use actual tasks.

| Question | Comparison | Measures |
| --- | --- | --- |
| Is the task easier to manage? | Native system, necessary small changes, ADOS integration; matched tasks and resources | Active user time, clarification, switching, misunderstanding, rework, delivery quality. |
| Is work retained correctly after change? | Revocation, requirement/input changes, repaired checks, lost receipts | Incorrect reuse, unnecessary recomputation, incorrect acceptance, duplicate effects, recovery cost. |
| Is integration maintainable? | Structurally different hosts or backends | Added code and configuration, maintenance responsibilities, duplicated state, retained native capabilities. |
| Do interaction suggestions help? | Fixed cards, heuristics, predictive suggestions | Total attention cost, incorrect decisions, missed necessary intervention. |
| Does adopted experience improve later tasks? | Validated correction compared with the original workflow | Recurring errors, applicability, delivery quality. |

These evaluations require the corresponding implementation and user tasks. Their results will inform project evidence and later design decisions.

## 19. Sources

### 19.1 ADOS

- [Earlier architecture][ARCH]: the 2026-11-30 design baseline.
- [Governed Local Work v0.1 architecture][RUNTIME] and [implementation report][REPORT]: behavior and validation for that version.
- [Governed Proposals v0.2][GOV2] and [Phase 1 implementation report][PHASE1]: template proposals, coverage, control, and acceptance implementation.
- [Phase 2 execution contract][PHASE2CONTRACT] and [implementation report][PHASE2]: real CSV, model calls, independent checks, fixes, and original live evidence.
- [Frozen Objective Contract][OBJECTIVE] and [Contract Kit](CONTRACT_KIT.md): shared-contract references.
- Phase 1 code: [compiler][AD1], [authority][AD2], [EventStore][AD3], [coordinator][AD4], [profiles][AD5], [verifiers][AD6], [v1 reducer][AD7], [v2 reducer][V2REDUCER], and [coverage][COVERAGE].
- Phase 2 code: [CSV compiler][P2COMPILER], [application entry][P2APPLICATION], [model interface][P2PROVIDER], [coordinator][P2COORDINATOR], [calibration profile][P2CALIBRATION], [verifier][P2VERIFIER], and [v3 reducer][P2REDUCER].

### 19.2 External references

Section 14 draws on static inspection of key paths at fixed commits and on official documentation. The XDL reference version is the published `2.0.1.dev12+g8fdf586b`. These sources support architectural comparison; production deployments are checked during integration.

| Area | Primary sources |
| --- | --- |
| Authority and execution | Osprey [authorization][O1], [approval records][O3], [safety chain][O4]; ZEOS [principals][Z1], [gates][Z2], [kernel][Z3]. |
| Agent hosts | Codex [tool execution][D1], [MCP][D2]; OpenHands [hooks][D3], [policy rails][D4], [agent][D5]. |
| Durable control flow | LangGraph [interrupts][G1], [ToolNode][G2]; Temporal [workflow][T1], [activity][T2]. |
| Computation and experiments | AiiDA [execution][A1], [CalcJob][A2]; AlabOS [actor][L1], [manager][L2]; [Bluesky][B1]; ChemOS [example][H1], [compute workflow][H3]. |
| Domain compilation and scheduling | ChemAgents [task manager][C2], [robot operator][C3]; [multi-bot scheduling][C4]; [XDL][X1]; VASPilot [Crew][V1], [submission tool][V2]. |
| Policy and interaction | [OPA][P1], [Cedar][P2], [RFC 9396 §6.1][RFC9396], [Horvitz][HORVITZ]. Early adaptive-delegation discussions also referred to the [official record for Huq et al.][HUQ]. |

[ARCH]: https://github.com/ian-721/ados/blob/8da284ab9a4f3a47035b669a2059e8defc222b6b/docs/ARCHITECTURE.md
[RUNTIME]: https://github.com/ian-721/ados/blob/8da284ab9a4f3a47035b669a2059e8defc222b6b/prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md
[AD4]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/coordinator/governance.ts
[AD7]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/governance/storage-reducer.ts
[RFC9396]: https://www.rfc-editor.org/rfc/rfc9396.html#section-6.1
[AD2]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/authority/governance.ts
[AD3]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/storage/event-store.ts
[REPORT]: https://github.com/ian-721/ados/blob/8da284ab9a4f3a47035b669a2059e8defc222b6b/prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md
[OBJECTIVE]: https://github.com/ian-721/ados/blob/8da284ab9a4f3a47035b669a2059e8defc222b6b/prototype/ados-local/vendor/ados/contracts/OBJECTIVE_CONTRACT.md
[HORVITZ]: https://www.erichorvitz.com/chi99horvitz.pdf
[HUQ]: https://aclanthology.org/2026.findings-emnlp.2029/
[D1]: https://github.com/openai/codex/blob/1396b2e0e72648cb63530dd2e968ee8dd8508da3/codex-rs/core/src/tools/orchestrator.rs
[Z1]: https://github.com/metacognitionai/zeos/blob/b912653b9f5aac84969bca43a152fb149b00dfb0/src/zeos/core/principals.py
[Z3]: https://github.com/metacognitionai/zeos/blob/b912653b9f5aac84969bca43a152fb149b00dfb0/src/zeos/core/kernel.py
[G1]: https://docs.langchain.com/oss/python/langgraph/interrupts
[D2]: https://github.com/openai/codex/blob/1396b2e0e72648cb63530dd2e968ee8dd8508da3/codex-rs/core/src/mcp_tool_call.rs
[V1]: https://github.com/JiaxuanLiu-Arsko/VASPilot/blob/2d9b2dfaf6e0508dd73f74396352f1965e9e860c/src/vaspilot/crew/vasp_crew.py
[V2]: https://github.com/JiaxuanLiu-Arsko/VASPilot/blob/2d9b2dfaf6e0508dd73f74396352f1965e9e860c/src/vaspilot/tools/mcp/vasp_calculate.py
[A1]: https://github.com/aiidateam/aiida-core/blob/7c0b1bbc2e33068d8f234f71ef159d7a1eced70d/src/aiida/engine/daemon/execmanager.py
[A2]: https://github.com/aiidateam/aiida-core/blob/7c0b1bbc2e33068d8f234f71ef159d7a1eced70d/src/aiida/engine/processes/calcjobs/calcjob.py
[C3]: https://github.com/pic-ai-robotic-chemistry/ChemAgents/blob/08713e5b790ec1147f60f61f1cd5b860e3f9b2f9/codes_for_paper/chem_agent/robot_operator.py
[C4]: https://github.com/pic-ai-robotic-chemistry/multi-bot-coordinator/blob/94740744684ca24dce11908970887915866f742f/multi-robot-multi-task_scheduling/hello_world_example/fespb/fespb.py
[L1]: https://github.com/CederGroupHub/alabos/blob/6cdb956b6bdede80cc59565321dabecc82e23883/alab_management/task_actor.py
[H1]: https://github.com/malcolmsimgithub/ChemOS2.0/blob/3223db1e4c8e6cc639bdc1a9a338cbcb9ea25463/ChemOS2.0-simulation/laserworkflow.py
[B1]: https://github.com/bluesky/bluesky/blob/b24e0537abbb0cdd970e1b62250645aabdaa022a/src/bluesky/run_engine.py
[O1]: https://github.com/als-apg/osprey/blob/af65b21150a71d0d002ed6c3e392563361829158/packages/osprey-connectors/src/osprey_connectors/write_authorization.py
[O3]: https://github.com/als-apg/osprey/blob/af65b21150a71d0d002ed6c3e392563361829158/src/osprey/mcp_server/approval_record.py
[O4]: https://als-apg.github.io/osprey/latest/architecture/safety-chain.html
[D3]: https://github.com/OpenHands/software-agent-sdk/blob/8d806dc2013070807f9666785c4e3f463ea1708a/openhands-sdk/openhands/sdk/hooks/conversation_hooks.py
[D4]: https://github.com/OpenHands/software-agent-sdk/blob/8d806dc2013070807f9666785c4e3f463ea1708a/openhands-sdk/openhands/sdk/security/defense_in_depth/policy_rails.py
[D5]: https://github.com/OpenHands/software-agent-sdk/blob/8d806dc2013070807f9666785c4e3f463ea1708a/openhands-sdk/openhands/sdk/agent/agent.py
[Z2]: https://github.com/metacognitionai/zeos/blob/b912653b9f5aac84969bca43a152fb149b00dfb0/src/zeos/core/gates.py
[G2]: https://github.com/langchain-ai/langgraph/blob/a43e9586aea6886f0e447510c919e5befdc2f1eb/libs/prebuilt/langgraph/prebuilt/tool_node.py
[T1]: https://github.com/temporalio/sdk-python/blob/d0b2bfebf4964730a21009b74587ef13dae27764/temporalio/worker/_workflow_instance.py
[T2]: https://github.com/temporalio/sdk-python/blob/d0b2bfebf4964730a21009b74587ef13dae27764/temporalio/worker/_activity.py
[L2]: https://github.com/CederGroupHub/alabos/blob/6cdb956b6bdede80cc59565321dabecc82e23883/alab_management/task_manager/task_manager.py
[H3]: https://github.com/malcolmsimgithub/ChemOS2.0/blob/3223db1e4c8e6cc639bdc1a9a338cbcb9ea25463/ChemOS2.0-deploy/aiida-workchain/laser_workchain.py
[C2]: https://github.com/pic-ai-robotic-chemistry/ChemAgents/blob/08713e5b790ec1147f60f61f1cd5b860e3f9b2f9/codes_for_paper/chem_agent/task_manager.py
[X1]: https://croningroup.gitlab.io/chemputer/xdl/_modules/xdl/xdl.html
[P1]: https://github.com/open-policy-agent/opa/blob/04e5c9859b984fcbe277d2b6b2f56ebc6b66c5c5/docs/docs/agent-tool-calling.mdx
[P2]: https://github.com/cedar-policy/cedar/blob/ce28493db6a8285d082d3bc0f3f3b4940dbad4e2/cedar-policy-core/src/authorizer.rs
[AD1]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/compiler/validator.ts
[AD5]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/profiles/governance-profiles.ts
[AD6]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/verifiers/governance-profiles.ts
[GOV2]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md
[PHASE1]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.md
[COVERAGE]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/governance/v2-coverage.ts
[V2REDUCER]: https://github.com/ian-721/ados/blob/c5078830ec0cca1b22b3b84da04ba4a25f487059/prototype/ados-local/src/governance/v2-reducer.ts
[PHASE2]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_IMPLEMENTATION_REPORT.md
[PHASE2CONTRACT]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/docs/GOVERNED_REAL_WORK_PHASE2_EXECUTION_CONTRACT.md
[P2COMPILER]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/compiler/calibration-task.ts
[P2APPLICATION]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/application/governed-task.ts
[P2PROVIDER]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/cognition/provider.ts
[P2COORDINATOR]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/coordinator/governance.ts
[P2CALIBRATION]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/profiles/calibration/index.ts
[P2VERIFIER]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/verifiers/calibration.ts
[P2REDUCER]: https://github.com/ian-721/ados/blob/eabc24ee71a889b0d86187cf83dfc439ca737f95/prototype/ados-local/src/governance/v3-reducer.ts

[PHASE3]: ../prototype/ados-local/docs/GOVERNED_HARNESS_PHASE3_IMPLEMENTATION_REPORT.md
