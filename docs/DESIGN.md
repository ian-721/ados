# ADOS system design

[Home](../README.md) · [中文](../README.zh-CN.md) · [Architecture](ARCHITECTURE.md) · [Implementation plan](IMPLEMENTATION_PLAN.md) · [Implementation status](STATUS.md)

The overall design is now maintained in the [architecture report](ARCHITECTURE.md), written in Chinese for product, engineering and research collaborators. The [English README](../README.md) gives a shorter introduction. This page retains the existing design link and directs readers to the appropriate level of detail.

The architecture follows a delegated task from its initial request through approval, execution, change, recovery and acceptance. It separates capabilities, plans, permission and delivery requirements, and explains how the same responsibilities compose with a model endpoint, an existing agent harness or a complete backend. Domain interfaces retain the meaning of software, data, business and scientific operations. Adaptive assistance prepares suggestions; adopted experience may improve future work. Neither predictions nor stored reflections authorize execution.

## Reading the design and the implementation

- [Overall architecture](ARCHITECTURE.md): responsibilities, information relationships, domain integration, deployment contexts, adaptive delegation and the development sequence. It distinguishes the implemented local path from future interfaces.
- [Implementation plan and code map](IMPLEMENTATION_PLAN.md): existing code, necessary changes and the bounded first engineering contract.
- [Governed Local Work v0.1 architecture](../prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md): the current transaction, control, execution, recovery and formal-model semantics.
- [Implementation and independent review](../prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md): the exact reviewed code, tests and remaining runtime limitations.
- [Prototype README](../prototype/ados-local/README.md): installation and execution instructions.
- [Research questions](RESEARCH.md): the relationship to WSEOM and the questions that need empirical evidence.

Architecture v0.3 was approved by the Owner on 3 December 2026. The implementation reviewed for it is [8da284ab](https://github.com/ian-721/ados/commit/8da284ab9a4f3a47035b669a2059e8defc222b6b), which still provides Governed Local Work v0.1. A design version does not upgrade the runtime, change permissions or migrate the rules pinned by an existing task.
