# ADOS system design

[Home](../README.md) · [中文](../README.zh-CN.md) · [Architecture](ARCHITECTURE.en.md) · [Implementation plan](IMPLEMENTATION_PLAN.en.md) · [Status](STATUS.md)

ADOS follows a delegated task from the user's request through permission, action, evidence and acceptance. The architecture separates four questions: what the system can do, what it plans to do, what it is allowed to do and what it must deliver.

An agent or an existing harness proposes work. The deterministic authority checks each action, the coordinator records and dispatches it, and verifiers check the resulting artifacts. Domain profiles describe the operations and evidence appropriate to a particular task. The same division of responsibilities supports a minimal model loop, an existing agent harness or a complete execution backend.

## Design and implementation guides

| Document | Contents |
| --- | --- |
| [Architecture v0.3](ARCHITECTURE.en.md) · [中文](ARCHITECTURE.md) | Responsibilities, common objects, execution and recovery, domain integration, adaptive collaboration and experience adoption. |
| [Implementation plan](IMPLEMENTATION_PLAN.en.md) · [中文](IMPLEMENTATION_PLAN.md) | Current code, completed work and the next implementation. |
| [Governed Proposals v0.2](../prototype/ados-local/docs/GOVERNED_PROPOSALS_V0.2.md) | Implemented plan, permission, delivery-requirement and proposal interfaces. |
| [Phase 1 implementation report](../prototype/ados-local/docs/GOVERNED_PROPOSALS_PHASE1_IMPLEMENTATION_REPORT.en.md) | Exact commits, automated checks, independent review and Owner acceptance. |
| [Governed Local Work v0.1 architecture](../prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md) | The earlier transaction, control, execution, recovery and formal-model design retained for v1 tasks. |
| [Prototype README](../prototype/ados-local/README.md) | Installation, operation and verification commands. |
| [Research](RESEARCH.md) | WSEOM and the empirical questions behind the design. |

Architecture v0.3 was approved on 3 December 2026. Phase 1 was accepted and merged through [PR #4](https://github.com/ian-721/ados/pull/4) on 4 December. The next implementation has been approved: a real CSV task using a provider-neutral model interface, with DeepSeek as the first live integration. Its implementation and live results are still pending.

Architecture versions describe the design. Runtime schemas and the contract, profile and implementation identities pinned by each task are versioned separately.
