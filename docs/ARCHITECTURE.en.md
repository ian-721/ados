# ADOS Architecture v0.4

## Continuous delegation, governed execution, and delivery

[中文](ARCHITECTURE.md) · [Introduction](../README.md) · [Implementation plan](IMPLEMENTATION_PLAN.en.md) · [Current implementation](STATUS.md) · [v0.2 interfaces](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md)

ADOS helps people delegate complex work reliably under limited attention. A person defines what is worth delivering, approves its boundaries and accepts the result. ADOS maintains the relationship between intent, permission, actual execution and evidence even when the work changes. Cognitive assistance can evolve with model capability; decision authority and the evidence of real effects retain stable ownership. This is the product expression of the WSEOM question, *What Should Exist Outside the Model?*

Architecture v0.4 defines the system design. Runtime protocols retain their separate version numbers. Adopted on 13 December 2026, this revision builds on the modules and interfaces of [v0.3][ARCH_V03].

**Implementation baseline — 13 December 2026.** [PR #4](https://github.com/ian-721/ados/pull/4) delivered independent requirements, permission and plans with real local execution and Owner acceptance. [PR #6](https://github.com/ian-721/ados/pull/6) delivered the real CSV/DeepSeek workflow; its original live candidate remains pending separate Owner acceptance. [PR #7](https://github.com/ian-721/ados/pull/7) completed and merged the native Codex integration after Owner acceptance of a single verified scientific effect. The baseline is `ac6e62f56fa6323a6ef66aa11d722118167ed80c`. Section 15 records implemented capabilities and section 17 describes subsequent work.[GOV2] · [PHASE1] · [PHASE2] · [PHASE3]

## 0. Architecture decisions

ADOS treats a continuing delegation as its basic unit of work. The goal, permitted choices, delivery requirements, actual work and the person's acceptance retain clear ownership when conversations, models or execution environments change. The system handles preparation, coordination, checking and recovery wherever it can do so reliably. People make the decisions that genuinely require their judgment.

The compiler, authority core, coordinator, event store, domain profiles, execution adapters, verifiers and task views remain the architectural foundation. Three adapters connect requests and decisions, cognition and proposals, and execution and effects. Existing models, harnesses and domain backends keep their own responsibilities.

Version 0.4 develops the following relationships within that architecture:

- **Adaptive delegation.** Reuse valid decisions first, then retrieve facts and handle choices within permission. Preference predictions can help prepare scope and time interventions; trusted decision channels establish permission.
- **Continuous fulfillment.** After a change, assess execution eligibility, the applicability of existing results and the acceptability of the current candidate separately. Repeat only work that needs to be repeated.
- **Shared task facts.** People, agents and result pages interpret progress from the same records. Existing coverage, application entry points, domain checks and views perform this computation; actual decisions are rechecked at their authority.
- **Effective control and independent evidence.** State admission, dispatch, commitment, termination and verification guarantees at the actual resource boundary. Retain backend authority and reuse its controls and checks.
- **Governed Experience.** Use verified corrections to improve the most appropriate rule, tool, check or working practice, then adopt them through the responsible party.

These responsibilities can run in one local process. Deployment follows the needs of the task. Additional persistent services, general scheduling or experience systems need a demonstrated reason of their own.

## 1. Design principles

| Principle | Required behavior |
| --- | --- |
| People own goals and decisions | Users decide outcomes, costs, exceptions and acceptance scope. The system retrieves facts and handles authorized choices first. |
| Planning and authority have separate roles | Plans can change; each action remains subject to current permission. Predictions, model outputs, old receipts and tool visibility do not create new permission. |
| Task facts have clear owners | The governance ledger records decisions, admissions and effect associations. The harness retains internal plans and checkpoints; resource owners retain actual execution and commitment facts. |
| Domain rules remain separate | Profiles, verifiers and facilities define resources, units, methods, SOPs, data quality and device conditions. |
| Valid work survives change | Actual use and dependencies determine whether existing results remain applicable. Current applicability does not rewrite past decisions or effects. |
| Control and factual confirmation are distinct | Blocking new dispatch, actual termination, committed effects and resource release need their own evidence. UNKNOWN preserves the original identity and unresolved obligations. |
| Execution, checks and acceptance are recorded separately | A check supports particular claims. Candidates cover all current requirements. The Owner accepts a specific version. |
| Shared facts respect role-specific access | Common facts agree for the same record, interpretation version, evaluation time and evidence scope. Each role gets only permitted information; viewing does not make decisions or repair evidence. |
| Adaptive assistance can be disabled | Basic delegation, authorization, control, recovery, inspection and acceptance remain usable without prediction or explanation. |
| Experience is validated before adoption | Corrections need actual evidence. Generalize only after scope and net benefit are understood; running tasks retain their pins or undergo approved migration. |

A scope grant lets an agent act autonomously within approved choices. Exceeding that scope, changing exact approval content, revising delivery requirements or changing an adopted research protocol requires the appropriate new decision. Before reusing a decision, check its subject, scope, object, version and validity.

## 2. User workflow

Users can start a delegation from a chat interface, workbench, CLI or browser extension. Each entry point records the request source, selected materials and decisions, then connects to the same task interface. Task objects are independent of their presentation.

1. **State the goal.** Preserve the user's wording, selected inputs and existing authorization.
2. **Prepare the task.** Use domain rules and deployed capabilities to specify outputs, permitted methods, limits, budget and acceptance requirements. Retrieve facts within permission first; preparation that discloses data also requires disclosure permission.
3. **Approve and proceed.** The user sets the necessary boundaries. An agent organizes actions within scope, while ADOS checks and tracks actual execution. Ask people about material trade-offs or missing authority, and retain independent decisions required by the applicable rules.
4. **Handle changes.** When the user changes goals, permission or materials, establish the disposition of in-flight work, which results remain applicable and what is still owed. The existing harness maintains its internal plan.
5. **Return to the work.** Retrieve time-qualified facts, actual results, material changes and current decisions through the original task identity. The user need not reconstruct the conversation; inspection does not advance business work.
6. **Review and accept.** Inspect artifacts and limitations. Acceptance binds the current candidate. An unchanged, accepted version does not require another signature.
7. **Improve later work.** Route actual problems and verified corrections back to the responsible tool, rule, harness or domain capability.

A task view answers what must be delivered, what happened, which results remain applicable, what is currently allowed, and whether a person needs to make a decision. Technical details are available on demand. When there is nothing to decide, say so. Missing or uncertain results should identify their consequences and the party that can resolve them.

Long-term product evaluation considers delivery quality and total human effort: preparation, explanation, supervision, switching, context reconstruction, checking and rework. Authorized completion and reliable control both matter. Time savings cannot offset a confirmed prohibited effect.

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
    C --> J["Coverage, gaps and shared task facts"]
    J -->|"Permitted observations and choices"| P
    J --> O["Task and result views"]
    O --> U
```

The shared-facts box denotes computation within existing coverage, application and view components; it is not an independent authority. Deployment determines the control granularity: a tool interface can check each action, a job interface can check an entire job, and a result export interface provides observation and verification. Section 8.4 defines the identity, credential, and resource isolation needed for enforcement.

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
| Change impact analysis | Control or version changes, dependencies → retain, recheck, inapplicable, or unknown | Profiles and the coordinator assess impact. Read-only computation does not write records; authorized changes are recorded in the same task. |
| Owner Projection and interaction suggestions | Governance facts, explicit preferences, authorized history → task cards, differences, and questions | Basic views use common facts and role-specific disclosure; predictive components provide suggestions. |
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

v0.2 separates these objects: `RESTRICT_PERMISSION` narrows permission, `REVISE_REQUIREMENTS` changes requirements, and `APPLY_CHANGE` changes both atomically. Plans are revised separately. The fixed scope and `RESTRICT` behavior of v0.1 retain their historical meaning.[GOV2] · [V2REDUCER]

### 4.2 Interpreting “do not do B”

| User intent | Recorded change | Result |
| --- | --- | --- |
| Prohibit further reading or operation on B | Permission restriction | The B requirement remains. Existing lawful, applicable results may cover it where their use is permitted; otherwise B remains required but unsatisfied. |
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

### 5.4 Time, currentness and history

Occurrence time identifies when an event happened; observation time identifies when evidence was obtained; applicability time identifies the objects and period it governs. A calibration problem discovered on Friday can affect Tuesday's measurements while preserving the fact that a previous acceptance took place.

Task revisions, event positions and evaluation time serve different purposes. A new execution observation can arrive without a control revision; permission can expire without a new event. Shared judgments bind relevant records, interpretation version, evaluation time and evidence scope. A stale view cannot substitute for readback at decision time. Apply stricter matching where required by the existing protocol. Cross-system observations without a common transaction retain their respective times and coverage.

An Objective retains its project-authoritative identity. Acceptance of one Delegation establishes acceptance of its particular candidate; it does not automatically close a different project's Objective. Running tasks pin applicable `contract_version`, `contract_ref` and `project_harness_ref` references. Adoption of a new design does not rewrite their bindings.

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

### 6.3 Inspection and decisions at the interfaces

Task queries use stored records or explicitly permitted checks that make no writes. Backend observation, saving a new check, continuation and decisions use the corresponding operation of the responsible component. A query does not implicitly take a writer lease, advance work, revise control or repair historical evidence. Roles receive only permitted conclusions and references; access to the underlying materials is a separate decision.

Adapter capability declarations help prepare a candidate and determine whether a deployment meets the task's conditions. Actual dispatch still checks final parameters, permission and resource state at the trusted boundary. Short names, MCP tool visibility and native tool approval do not replace complete business actions and their authorization.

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

Business effects, model requests, tokens, monetary cost, GPU time, and instrument time have separate units. Each limit identifies its measurement source, reservation and release rules, and enforceable scope. The prototype separately limits logical business effects and v3 model sends. A calibration task permits one scientific effect and at most four model sends; normal completion uses two.[AD2] · [AD3] · [PHASE2]

A shared resource pool uses one accounting authority or explicit suballocations. For example, a parent budget of 100 allocates 30 to a child; the child consumes 8, and the remaining 22 can be returned when release conditions are established. Allocation and consumption are separate records, and each child uses its actual share.

Technical retries retain the same business effect identity; a new experiment is a new business action. Each actual model request is counted separately. Cancellation, lost contact, and unconfirmed reservations are handled according to evidence. The original scheduler or facility continues to manage exclusive resources.

### 8.4 Deployment conditions for enforcement

Enforcement depends on the deployment. For each protected resource, identify accessible execution paths, credential holders, the party enforcing current controls, the last check point, sources of backend observations and any remaining race window. Native sandboxes, bounded workspaces, backend permissions and facility interlocks may supply these mechanisms.

| Guarantee | Required implementation evidence |
| --- | --- |
| New actions can be rejected | Proposals pass through an enforced admission boundary that checks current permission, quota, input and conflicts. |
| The final check can block ineligible dispatch; prevention of launch after dispatch requires a separate guarantee | The final dispatch check blocks actions whose conditions are not met at that point. For an action already dispatched but not yet started, prevention of launch is guaranteed only if the backend enforces a check at launch or cancellation is confirmed to prevent launch. Describe the remaining race between check and submission or launch for the actual deployment. |
| Uncommitted effects can be prevented | The resource owner can check necessary conditions and change the resource within the same effective protection boundary, across relevant access paths. A local transaction or pre-dispatch check alone still leaves sent requests able to commit. |
| Termination and resource release can be confirmed | The backend provides stable identity and actual terminal state. Device safety and resource release follow facility-specific confirmation. |
| Results and budgets can be verified | Observations cover the relevant effect or accounting unit. Native model costs remain unknown without an appropriate source. |

Prefer complete conditional commitment and deduplication already available in the backend. A deployment unable to enforce revocation at backend commitment describes the earlier boundary it can actually control. If that stronger guarantee is a requirement of the delegation, pause affected work or obtain a decision on a smaller scope. Recheck guarantees after capability or configuration changes.

The local prototype uses a trusted host and fixed workers; other programs running as the same OS user are within its trust boundary. Native Codex integration governs registered operations submitted through its three ADOS tools, not every shell, file or model request. Remote and device deployments define resource isolation, commitment conditions and stopping responsibilities against their actual environment.[REPORT] · [PHASE3] · [TEMP_AUTH] · [RUDDER]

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

Each dimension follows its protocol. New states in the target architecture require explicit versions and mappings; existing Objective and governance records retain their schemas.[OBJECTIVE] · [GOV2]

### 9.2 Disposition after stopping

Pause blocks new business actions. Backend capabilities determine whether work already in flight can pause. A restriction narrows the effective scope. Cancellation closes new business for the delegation and records obligations such as observation, termination, or resource release. Resume rechecks current conditions before releasing a recoverable state; cancelled tasks and revoked or expired permission retain their state.

Control events identify their target type and identity. In the target architecture, grant-level REVOKE terminates that grant; delegation-level REVOKE, CANCEL, or SUPERSEDE terminates new business for the task. BLOCK, SUPERSEDE, and multiple grants are later extensions; existing versions keep their own control sets.

Disposition authority is defined in advance for known effects and resources. It covers queries, cancellation, necessary evidence preservation, and resource release. Facility rules define device operations such as cooling, homing, and draining. Views distinguish effective control, effects still in flight, and backend-confirmed state. Late results are preserved as execution facts.

### 9.3 External effects and UNKNOWN

An execution boundary separates a local transaction from an OS spawn, network submission, or device action. Adapters document the final check point and remaining race window. Backend idempotency, queries, and fencing determine the available execution guarantee.

`EXISTING` recognizes a logical effect. When a receipt is lost, first query by its stable identity. Retry that effect only when backend idempotency or established facts permit it. Otherwise retain UNKNOWN, the original key, and the existing quota occupancy or charged state. UNKNOWN alone neither releases quota nor incurs another charge.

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

Selective continuation requires verified dependency and resource independence. The current implementation uses global guards for active work and UNKNOWN; general recovery of independent branches remains a later capability.[AD3] · [V2REDUCER]

### 9.6 Assess change and handoff by purpose

After a change, ask three separate questions about the same work:

| Purpose | Basis for judgment |
| --- | --- |
| Can this action run now? | Current subject, complete action, effective permission, quota, control, continuing conditions and actual execution capability. |
| Can the old result support a current requirement? | Compliance when produced, current permission to use it, applicable inputs and method, dependencies and check coverage. |
| Can this candidate be accepted? | All current requirements, stable artifacts and checks, unresolved obligations, process exceptions and the authorized person's decision object. |

Prohibiting further B fits need not invalidate an existing lawful B result. Prohibiting further reads of B and removing B's delivery requirement are different decisions. If an A computation reads a complete CSV containing B, a B-read restriction can also prevent recomputation or verification of A. A verifier defect affects the claims it supports. Retain original execution and acceptance, and recheck within the affected scope. A later check does not rewrite the past. Results already consumed downstream require actual impact assessment; a local rollback cannot undo that consumption.[REVISE]

On reopening a delegation, first locate its identity, pins and latest observations read-only. Acquire write or disposition authority only for the intended operation. Continuing a stored source or intent follows the explicit decision and final admission rules of its original version. Reconcile possibly dispatched effects by original identity. Consider resubmission only with a backend guarantee for the same business intent, parameters and valid deduplication domain, or affirmative evidence that the old effect cannot take place. Changing a model or session does not clear UNKNOWN.

Handoff supplies the original task reference, adopted versions, last observations, usable results, outstanding requirements, unresolved effects and authorities to reread. A receiving session retrieves current facts under its own permission. Handoff, continuation and acceptance are separate decisions. Cross-device continuation needs accessible shared authority, a compatible execution environment and exclusion of stale writers; otherwise provide only authorized historical inspection.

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

Review, rechecking, and preservation use limited acceptance or disposition authority. Additional computation, result correction, and further instrument use are new business actions. Existing v1/v2/v3/v4 candidate rules for cancelled tasks retain their meaning. PARTIAL acceptance requires a later explicit semantic version.

### 10.5 Shared task facts for people and agents

Governance records establish what happened; domain checks establish what the evidence supports; interaction advice recommends what to do next. Reuse coverage, version dispatch and the task entry point to compute state, requirement coverage, gaps and available choices; advice on current progress and recovery also uses the original coordinator’s actual tracking information. If that information is unavailable, retain uncertainty rather than infer active progress from durable state alone. This is shared computation within existing components, with no separate ledger, independent write authority or decision authority.

```mermaid
flowchart TD
    E["Task events, current controls, last observations"] --> F["Record version and evaluation time"]
    R["Requirements, purpose, domain evidence"] --> F
    F --> J["Shared facts: effects, coverage, gaps, choices"]
    J --> O["Owner view: results and decisions"]
    J --> H["Agent feedback: permitted choices"]
    J --> P["Time-qualified reports and handoff"]
    O -->|"Explicit decision"| C["Recheck at original coordinator and authority"]
    H -->|"Actual proposal"| C
```

Trusted computation obtains the evidence needed for a judgment within its own lawful access. Role-specific disclosure then determines which conclusions and references can be returned. A role without raw-material access may receive an authorized bounded conclusion. Inability to see source material does not imply an unmet requirement. Where the conclusion itself cannot be disclosed, return appropriately limited or unknown information rather than presenting all visible items as complete delivery.

The Owner view leads with actual results, the scope of checks relevant to the decision, missing work, material changes and the person or system that needs to decide. Technical identities and long records expand on demand. Agents receive available choices and reasons. Static result pages describe their generation-time state and link to the original task; they do not represent future current state. Model explanations may simplify language but cannot overwrite stored facts or hide missing requirements.[PARSE] · [OVERSIGHT]

### 10.6 Inspection, rechecking and acceptance

Distinguish historical records, last observations and checks performed during the current request. A recorded PASS establishes a past check; present file availability and applicability require their own basis. Inspection may perform authorized computation without writes. Result inspection for an existing candidate, routine checks when reopening a task, and acceptance readback must not repair missing or inconsistent historical check evidence. Holding a writer lease does not authorize evidence repair. Initial formal verification, including authorized recovery of an effect whose initial verification is unfinished, retains its responsibility to generate and save check evidence under the existing rules.

For example, if an existing candidate’s referenced `verification.json` is missing or inconsistent, report the current readback gap without recreating or overwriting the file, and block the attempted acceptance. Preserve the original execution and acceptance records. Even if fresh non-mutating computation supports the same values, it does not establish that the original record is intact. Historical acceptance and present readback failure can coexist. Any separate evidence repair or recheck requires the relevant permission and its own provenance and time; it must not impersonate the original check, automatically rerun the business action or request acceptance again.

| Recorded state | Meaning in the shared facts |
| --- | --- |
| Reservation or dispatch record only | In v4, quota is reserved (`RESERVED`) at `INTENT_RECORDED`. The same reservation becomes `CONSUMED` on entry to `DISPATCHING`. Report quota status and the known execution stage separately. Without launch evidence, do not report a running worker. |
| Possibly executed, outcome unknown | Retain UNKNOWN, original effect identity and quota. Describe available reconciliation instead of suggesting a new-key submission. |
| Expired or paused | Remove no-longer-legal submission advice; provide information within remaining read and disposition permissions. |
| Previously verified result fails current readback | Report the historical check and current gap. Do not present it as Owner rejection or conceal prior acceptance. |
| Current candidate accepted | Do not request acceptance again. Identify any material change or new use that genuinely needs a decision. |

These conclusions use the same evaluation time and scope of facts. Displayed choices are advice; actual acceptance or execution is rechecked at its original authority.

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

Adaptive delegation aims to reserve a person's attention for decisions that need it. It applies throughout preparation, execution, change, recovery and acceptance. Start with deterministic intervention rules:

1. Reuse an existing decision when it fully covers the work and remains effective. Check exact approval content again; evaluate complete actions against scope grants.
2. Retrieve facts from existing sources first. Resolve versions, inputs, observations and tool state; do not ask people to transport machine identifiers that the system can recover.
3. When authorized choices satisfy the quality requirements, let the agent or deterministic workflow choose. Work with established independence and permission may continue as the deployment allows.
4. For choices that change goals, delivery scope, authority, material budgets, disclosure or irreversible consequences, present the concrete alternatives, evidence, recommendation and consequence of no response. Related decisions can be presented together while retaining their distinct meanings.
5. Investigate unknown external effects within disposition authority. A person's guess cannot stand in for a backend observation.

Preferences can inform scope suggestions, prompt timing, explanations and predictions about the need for intervention. Record explicit preferences, observed behavior, predictions and effective permission separately. Not seen, no response, refusal and approval are distinct. For a fixed complete action and governance facts, a change in prediction does not change admission.

Host project trust, tool access, disclosure, business authority and result acceptance protect different objects. Reuse across systems requires both to verify the same subject, scope, content and validity conditions. Reduce interruptions through valid evidence and accurate interfaces, rather than broadly disabling host permissions.

Task-local short choices or native host argument binding may let the trusted side recover the full operation, input and parameters at the original read version. Reject ambiguous or stale choices instead of guessing the target. The existing v4 tool arguments retain their meaning; changing that interface requires its own design.

Begin with existing events and finite rules. Add prediction only when real tasks expose a recurring intervention cost and its net benefit can be evaluated. The basic workflow remains available without it. Mixed-initiative interaction and oversight-cost research inform the timing of questions.[HORVITZ] · [HUQ] · [OVERSIGHT_STRATEGY]

### 11.3 Three kinds of information

| Type | Content | Owner |
| --- | --- | --- |
| Task facts and evidence | Goal, permission, effects, artifacts, checks and acceptance | Project and task ledger. |
| Working context | Conversation summaries, retrieved materials, internal plans and checkpoints | Existing harness. |
| Experience candidates | Failure causes, method conditions, preference estimates and rule suggestions | Pending validation and adoption. |

Governed Experience is the process of validating and adopting experience. Trace a real failure or human correction to its cause, improve the responsible component, and validate counterexamples and conditions of use. When an improvement proves useful across tasks or hosts, the responsible party may adopt it in a rule, skill, tool, test, schema, evaluation or domain definition. Fix a tool when that is the cause instead of repeatedly adding prompt instructions. Cognitive work that a capable model can already perform need not be externalized.

For cognitive experience, distinguish applicability, actual retrieval, content supplied to a model request or deterministic execution, and observable use. Receiving information does not establish reliance on it. Matched comparisons examine result quality, errors, preparation, additional input, execution, checking and human effort. Unobserved internal use stays unknown. Wrong bindings, outdated experience and no experience are useful comparison conditions.

Validated improvements enter the most appropriate authority. Failed or cancelled tasks can reveal worthwhile corrections. Candidate formation, validation, adoption, publication, installation and task binding are distinct. Experience grants no permission by itself. Withdraw invalid experience from future selection; running tasks retain their original interpretation or undergo approved migration. Dynamic logs, customer data and project implementation stay with the project.

### 11.4 Core, RulePack, Owner Steering, and Portfolio

Core manages shared contracts and adoption rules. Project harnesses manage project rules and execution evidence. A RulePack expresses adopted, stable rules; Owner Steering expresses cross-project priorities and preferences. These responsibilities are implemented as needed.

A Portfolio organizes projects and pending decisions. Each task receives authority through its own authorization records. A future Mission Control can read existing facts to present decision views. Transfers of data or experience between projects check both the source's permission to export and the recipient's permission to use it, reusing effective permission where applicable.

## 12. Three integration configurations

A harness provides an agent's context, loop, tools, and interaction environment. A runtime handles execution and lifecycle. One system can provide both, together with governance. ADOS integrates according to actual interfaces rather than assigning a fixed category from the product name.[D1] · [Z1] · [Z3] · [G1]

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

### 12.5 Composition rather than nesting

A delegation may use a configuration B harness for planning and a configuration C backend for job execution. Both refer to the same task and actual effects without copying internal plans or charging the same job twice. Identify, for each resource and operation, who holds credentials, who authorizes, who commits changes, who observes the actual outcome and who accepts results. If two systems can resubmit the same business action, identify one owner for business resubmission; technical attempts in the backend remain linked under its own rules. Where the native host or backend already supplies the required control, recovery and delivery information, reuse it.

## 13. Scenario designs

These scenarios explain the division of responsibility. Section 15 records implementation and integration status.

### 13.1 Local scientific data

A user selects independent datasets A and B, asks to preserve the originals, and requests analysis, plots, methods, and limitations in a new directory. The profile defines units, input checks, methods, parameters, artifacts, and verification. The agent proposes actions within the approved scope.

When A changes, results depending on A are reassessed; independent B results can remain applicable. If the datasets share a baseline or participate in a joint fit, relevant B results also require checking. Stopping future use of B and removing B from delivery are separate decisions.

The first Phase 2 implementation uses a real two-column CSV, fixed linear fitting with an intercept, residuals, and independent numerical verification. A model proposes a bounded action and explains actual results through the common interface.

### 13.2 Software development

A user authorizes a feature in a specified repository, baseline, and workspace, with a reviewable candidate as the deliverable. A harness such as Codex or OpenHands handles context, edits, and tests. ADOS maintains delegation scope, changes, evidence, and acceptance. Repository state remains with the project.[D1] · [D2]

Implementation, merge, and release use their respective authorization. Critical acceptance rules and protected checks are maintained under their trusted identities. Existing harness sandboxes, permission, and approval can participate directly in this execution path.[OBJECTIVE]

### 13.3 Computational science

A user prepares structures and a computation plan in a workbench. The domain system interprets methods, parameters, and resources. An existing agent or workflow proposes a VASP, Slurm, or AiiDA job. ADOS binds the task and permission at submission, while the backend queues and runs work and records provenance.[V1] · [V2] · [A1] · [A2]

A lost receipt is recovered by querying the original job's stable identity. Cancellation is confirmed from actual backend state. Delivery checks include input correspondence, convergence, and compliance with the agreed method. Integration establishes the deployment's actual identities, credentials, and control topology.

### 13.4 Autonomous laboratories

The domain system owns experiment plans, SOPs, samples, instrument capability, exclusive resources, and safe recovery. ADOS receives a domain-compiled bounded task or complete experiment job and associates it with goals, permission, budget, evidence, and delivery requirements.

Robotic arms and devices execute through facility controls. Real-time control, hardware interlocks, calibration, and local judgment remain facility responsibilities. Existing laboratory platforms retain scheduling and recovery; ADOS handles the required cross-system handoffs.[C3] · [C4] · [L1] · [H1] · [B1]

### 13.5 External business actions

A report or email draft can be prepared under a scope grant. Sending binds recipients, attachments, and actual content according to policy. Changed content requires rechecking the exact approval. An unknown send result is queried under the original business identity. The existing email Lean example supplies a finite rule model; integration with an actual sending service remains future work.[ARCH]

## 14. Related systems and design references

The table identifies mechanisms examined in related systems and the corresponding ADOS design choices. Source links are pinned to the versions read.

| System or research | Reference mechanism | ADOS design choice |
| --- | --- | --- |
| Osprey | Subjects and scopes, quotas, revocation, exact approval, execution readback.[O1] · [O3] · [O4] | Place checks at the execution boundary and record trusted subjects and the final-check window. |
| Codex, OpenHands | Agent loops, tool execution, approval, policy, context, runtime state.[D1] · [D2] · [D3] · [D4] · [D5] | Retain existing loops, integrate at actual tool boundaries, and use a distinct delivery-acceptance object. |
| ZEOS | Principal capability restriction, kernel admission, gates.[Z1] · [Z2] · [Z3] | Check protected actions across entry points and define authority composition. |
| LangGraph | Checkpoints, interrupts, ToolNode integration points.[G1] · [G2] | Query the original task and recheck external permission when restoring host context. |
| Temporal | Workflow/activity separation, replay, retries, cancellation.[T1] · [T2] | Separate control-flow recovery from external-effect recovery, retaining stable effect identity. |
| AiiDA | Job identity, scheduler state, parsers, computation provenance.[A1] · [A2] | Keep execution facts in the scientific backend and store task relationships and evidence references in ADOS. |
| AlabOS, Bluesky | Resource occupancy, restart cleanup, checkpoints, stopping and recovery.[L1] · [L2] · [B1] | Record cancellation requests, execution termination, and device safe state separately. |
| ChemOS, ChemAgents, multi-bot | Optimization feedback, domain roles, knowledge, constraint scheduling.[H1] · [H3] · [C2] · [C3] · [C4] | Accept models, optimizers, and deterministic workflows as planning sources; retain domain scheduling in the backend. |
| XDL | Structured steps, hardware graphs, locks, execution preparation.[X1] | Let domain compilers interpret scientific steps and let the core check authority and effect relationships. |
| OPA, Cedar, RFC 9396 | Policy/execution separation, allow/deny composition, typed scope semantics.[P1] · [P2] · [RFC9396] | Use a pure decision core with domain coverage defined by profiles. |
| Mixed-initiative interaction | Action, dialogue, waiting, user control, interruption cost.[HORVITZ] | Manage interaction suggestions separately from effective permission and evaluate total attention cost. |
| PARSE and human oversight research | Understanding on return, evidence presentation, intervention timing and confidence.[PARSE] · [OVERSIGHT] · [OVERSIGHT_STRATEGY] | Views derived from shared task facts; evaluate understanding and actual decision quality separately. |
| REVISE | Retaining work using actual dependencies.[REVISE] | Assess execution eligibility, result applicability and acceptance after a change separately. |
| SemFW and Escrow | Provenance of material parameters, semantic and context boundaries.[SEMFW] · [ESCROW] | Bind actual targets and parameters at the trusted side; prefer approved choices and deterministic checks. |
| RudderBench and Temporary Authority, Permanent Effects | Distinctions between requests, self-reports and actual effects; complete checks at commitment.[RUDDER] · [TEMP_AUTH] | Tie control guarantees to actual resource boundaries and reuse native complete conditional commitment. |
| PowerContext | Handoff, experience use and evaluation cost.[POWERCONTEXT] | Governed Experience evaluates actual use and total cost rather than the quantity of stored experience. |

PARSE’s recorded-task study informs the design of return-to-work views; actual acceptance decisions need their own evaluation. REVISE supports evidence-based reuse, while elapsed-time savings depend on end-to-end costs. SemFW combines target-parameter provenance with semantic and taint judgments; Escrow derives a target from a trusted branch. For its current finite operations, ADOS uses approved choices and deterministic checks. More complex authorization mechanisms can be evaluated when a real task needs them.

## 15. Implementation status

The Phase 2 merge baseline is `eabc24ee71a889b0d86187cf83dfc439ca737f95`. Template interfaces are documented in the [v0.2 semantics][GOV2]; real data, model provenance, and validation after the fixes are recorded in the [Phase 2 implementation report][PHASE2]. That report retains each run's actual build identity. Owner experience and result acceptance remain pending.

| Capability | Current status | Next work |
| --- | --- | --- |
| Deterministic admission | Finite exact-action checks implemented | Extend choice domains for actual tasks; define multiple grants separately. |
| Events, transactions, quotas, leases, replay | Local governance core implemented | Continue using the same EventStore for new semantics. |
| Controlled dispatch, control, recovery | Fixed workers and explicit continuation of unsent intents implemented | Implement remote capabilities in the corresponding adapter. |
| Source-bound proposals | v0.2 saves template sources; v0.3 binds model responses; v0.4 retains external tool arguments, observed metadata, context, and effect links | Actual native Codex proposals, returned results and result reads are recorded in the [Phase 3 implementation report][PHASE3]. |
| Separate requirements, permission, plans | v0.2 supports independent and combined changes; v0.3 retains the finite task objects | Preserve these responsibilities in external integration. |
| Verification and acceptance | Independent verification and acceptance readback are reused; v3 requires a second explanation turn, while v4 binds five scientific artifacts and a deterministic result receipt | Record Phase 2 and Phase 3 Owner experience and acceptance separately. |
| Intent preparation | Finite CSV preparation, snapshots, scope, and an application entry are implemented | General natural-language compilation requires later validation. |
| Model interface and real data | Common interface, DeepSeek adapter, and a real loop implemented; the original live run used two requests and one worker | Another provider has not been verified live. |
| Fine-grained change analysis | Limited A/B coverage available | General dependency propagation and selective continuation remain unimplemented. |
| Adaptive interaction and experience adoption | Responsibilities defined | Select implementation and evaluation from real project problems. |
| Cross-harness and device integration | Phase 3 implements temporary stateless loopback MCP inside the Owner CLI, reusing its sole Coordinator and existing CSV worker/verifier | The Owner completed the native Codex experience and accepted the result. Device integration remains separate. |
| Lean | Finite authority models and existing parity checks | Extend models and regressions for explicit semantics. |

Historical reports retain their own code versions, environments, and test results. The [single Phase 3 implementation report][PHASE3] records exact tested commits, offline evidence, real native Codex calls, result-page checks and Owner acceptance. Original task pins are retained.

The accepted Phase 3 result page retained a fixed acceptance prompt. Source inspection also identified a possible confusion between UNKNOWN and running, and a conditional path that recreates a missing check file during result inspection. The next delivery will verify and correct these behaviors and stale suggestions in the existing workflow, retaining the scientific method and original acceptance records.

## 16. Invariants and verification

### 16.1 Architecture invariants

| Property | Check |
| --- | --- |
| Authority comes from valid decisions | Plans, model output, and predictions cannot construct grants; execution checks identity and scope. |
| Objects remain independent | A plan change preserves permission and requirements; requirements change through a separate decision. |
| Restriction narrows permission | With action, time, consumption, and other conditions fixed, narrowing scope or quota does not increase the allowed set. |
| Recovery preserves control | Recovery checks current state and retains revocation, cancellation, expiry, and quota facts. |
| Stable effect identity | A duplicate recognizes the same effect; dispatch requires the relevant recovery and execution conditions. |
| UNKNOWN preserves uncertainty | Missing receipts retain identity and the existing quota occupancy or charged state until backend evidence resolves them. UNKNOWN alone neither releases quota nor incurs another charge. |
| Acceptance binds content | Requirements, artifacts, checks, and receipt agree; relevant evidence is rechecked after change. |
| Disposition is bounded | Queries, cancellation, and release act on known effects and authorized resources. |
| Prediction and admission remain separate | With action and governance facts fixed, prediction changes do not change admission. |
| Shared facts | Common results agree across role views for the same record, evaluation time, interpretation, evidence scope and coordinator tracking information; inspection does not mutate evidence. |
| Current applicability | Historical acceptance is preserved; a current readback failure does not become a new Owner rejection. |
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
| Combined requirement and permission change | Apply both atomically within a single governance transaction. Where a cross-authority change cannot be atomic, first block affected new actions and then confirm which changes have taken effect. Retain history and disposition obligations. |
| Instructions or forged approval in a source | Parse source as data; the Owner decision channel rejects invalid identity. |
| Content changes after a decision is displayed | Reject stale exact decisions; readmit new actions within a valid scope grant. |
| Duplicate or conflicting effect key | Recognize the same action's effect; report a conflict for different content. |
| Revocation before or after dispatch | Block further dispatch when the final check finds unmet conditions. For work already dispatched but not yet started, guarantee prevention of launch only through an enforced backend launch check or confirmed cancellation that prevents launch. Observe and dispose of other in-flight work according to backend capability. |
| Lost receipt | Query the original backend identity or retain UNKNOWN. |
| Concurrent quota contention | Reserve atomically and maintain consistent pool and suballocation accounting. |
| Independent and shared dependencies change | Reassess affected results and retain unrelated work. |
| Partial acceptance | Cover specified stable artifacts while retaining cancellation and unresolved obligations. |
| Prediction changes | The same action and facts produce the same admission decision. |
| A new rule appears during a task | Retain pins, record an external restriction, or migrate explicitly. |
| Verifier or rule is modified | Candidate changes follow an independent adoption process. |
| Alternate access paths | Verify actual isolation of protected resources in the deployment. |
| Negative results and failed attempts | Deliver according to evidence, preserving methods and attempt history. |

The shared-readback regressions cover accepted and pending candidates, reserved-only and UNKNOWN effects, expiry and pause, missing or changed evidence, and legal continuation. Test reading separately from authorized evidence generation. An incorrect refusal is a failure as well as an incorrect permission.

### 16.4 Design review

A new scenario should explain how its goal and domain rules enter the system, what each adapter translates, who owns state, which changes affect results, which deployment capability supports each execution guarantee, and the exact object the user accepts. These answers define the next implementation's scope and acceptance criteria.

## 17. Implementation sequence

| Phase | Deliverable | Status and dependencies |
| --- | --- | --- |
| 1 | Independent requirements, permissions, and plans; source-bound proposals; existing real workers and result acceptance | Accepted and merged through PR #4. |
| 2 | One real local data task, a common model interface, and the first DeepSeek loop | Implemented and merged through PR #6. The Phase 2 report records the original live run, fixes, and verification. Owner experience and result acceptance remain pending. |
| 3 | Native Codex retains its loop and completes the existing finite CSV task through ADOS | Implemented, Owner-accepted and merged through PR #7 on 13 December 2026. |
| Next | Consistent task state and result readback across the existing Owner console, reports and Agent port | Proposed first implementation under Architecture v0.4; limited to the existing v4 workflow. |
| As needed | Daily-use integration, dependency reuse, adaptive assistance and experience adoption | Select from real work after the current delivery; no automatic next implementation. |

The [implementation plan](IMPLEMENTATION_PLAN.en.md) maintains the code map and dependencies. Each execution contract fixes scope, baseline, and acceptance. Domain rules start in profiles, repeated mechanical problems become tool, schema, or regression changes, and validated common needs enter the core.

Integration scope should match actual capability. Missing identity, complete actions, or readback require the corresponding interface work. Existing systems retain responsibilities they already fulfill. An integration that requires copying the host's entire state machine needs a revised division of state ownership.

The next delivery focuses on accurate task state, non-mutating result inspection and clear decisions when returning to a task. Its scope and acceptance criteria are in the [implementation plan](IMPLEMENTATION_PLAN.en.md). It uses the existing runtime and task protocol. Manual connection, repeated host prompts and long reference transmission belong to the later daily-use integration design.

## 18. Product evaluation

The long-term product goal is to increase reliably completed delegations under constraints on quality, risk, resources and human attention. Evaluation starts from real tasks and independent evidence.

| Question | Comparison and measures |
| --- | --- |
| Can legitimate work finish? | Among tasks with feasible compliant paths, measure authorized completion rate, false rejection, successful correction after rejection, and delivery quality. Measure correct stopping separately, with tasks lacking a lawful path as its denominator. |
| Does control reach actual effects? | Count prohibited proposals, admissions and actual forbidden effects separately; distinguish post-revocation dispatch and commitment. Report unknown outcomes. |
| Does valid work survive change? | With equivalent dependency information compare full recomputation, retained safe prefixes and evidence-based reuse. Record invalid reuse, omitted checks, extra computation and duplicate effects. |
| Can a person understand the task on return? | Measure accurate identification of artifacts, check scope, missing work, changes and current decisions, along with time. Separately measure decisions to accept, reject, seek evidence or do nothing, including confident mistakes. |
| Are interventions and total cost reduced? | Distinguish necessary decisions, independent safety checks, duplicate questions and information the system could retrieve. Report active human time, passive wait, elapsed time, and model, tool and verification costs separately. |
| Is the integration or experience worth maintaining? | Compare a well-configured native host and backend, the smallest useful native change and ADOS under equivalent tasks, rules, information and resources. For experience, compare no assistance, supporting evidence and precomputed judgments, checking actual use and net benefit. |

The evaluated view's self-report is not the reference. Establish resource changes, requirements and checking criteria independently before evaluating a case; use qualified independent reviewers for domain judgments. Distinguish engineering verification, Owner experience and system comparison. A single experience supports product acceptance, not a general efficiency claim. Research claims about effects or novelty require their own literature comparison and experiments.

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
[ARCH_V03]: https://github.com/ian-721/ados/blob/ac6e62f56fa6323a6ef66aa11d722118167ed80c/docs/ARCHITECTURE.md
[PARSE]: https://arxiv.org/html/2612.01143v1
[OVERSIGHT]: https://arxiv.org/html/2602.16844v1
[OVERSIGHT_STRATEGY]: https://arxiv.org/html/2604.04918v2
[REVISE]: https://arxiv.org/html/2609.00643v2
[SEMFW]: https://arxiv.org/html/2612.03586v1
[ESCROW]: https://arxiv.org/html/2612.15274v1
[RUDDER]: https://arxiv.org/html/2612.09477v1
[TEMP_AUTH]: https://arxiv.org/abs/2607.10487v2
[POWERCONTEXT]: https://github.com/oceanbase/powercontext/blob/5947ab555a6d40fb6043264dd468d504a01884e9/docs/benchmarks/token-savings/README.md

