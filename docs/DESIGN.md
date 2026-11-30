# ADOS system design

[Home](../README.md) · [中文](../README.zh-CN.md) · [Architecture report](ARCHITECTURE.md) · [Implementation status](STATUS.md)

The overall design is now maintained in the [architecture report](ARCHITECTURE.md), written in Chinese for product, engineering and research collaborators. The [English README](../README.md) gives a shorter introduction. This page retains the existing design link and directs readers to the appropriate level of detail.

The report follows a delegated task from its initial request through approval, execution, change, recovery and acceptance. It explains a shared governance core for software, data, business and scientific work, together with domain interfaces, deployment conditions, user interaction and the proposed adaptive-delegation design. Chapter 11 discusses workflows associated with the Institute of Physics, Chinese Academy of Sciences, as a prospective collaboration example. Predictive assistance prepares suggestions and helps time optional interactions; current authority still determines which actions may execute.

## Reading the design and the implementation

- [Overall architecture](ARCHITECTURE.md): responsibilities, information relationships, domain integration, deployment contexts, adaptive delegation and the development sequence. It distinguishes the implemented local path from future interfaces.
- [Governed Local Work v0.1 architecture](../prototype/ados-local/docs/GOVERNANCE_ARCHITECTURE_V0.1.md): the current transaction, control, execution, recovery and formal-model semantics.
- [Implementation and independent review](../prototype/ados-local/docs/GOVERNANCE_IMPLEMENTATION_REPORT_V0.1.md): the exact reviewed code, tests and remaining runtime limitations.
- [Prototype README](../prototype/ados-local/README.md): installation and execution instructions.
- [Research questions](RESEARCH.md): the relationship to WSEOM and the questions that need empirical evidence.

The runtime baseline for this architecture is [0871e607](https://github.com/ian-721/ados/commit/0871e60790de54f8f49a23e43a4e3a830a66acb7). Adding adaptive delegation to the design does not change that runtime, its permissions or the rules pinned by an existing task.
