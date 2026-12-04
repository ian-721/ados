# Research: What Should Exist Outside the Model?

[Home](../README.md) · [Design](DESIGN.md) · [Status](STATUS.md)

ADOS grew out of practical delivery problems: retaining confirmed decisions, applying earlier guidance to a new situation, recovering interrupted work and checking whether an agent had finished. These questions also motivate **WSEOM — What Should Exist Outside the Model?**

WSEOM studies how cognitive work, experience, verification and action authority should be divided between models and the systems around them. ADOS develops that division in an executable system.

**Research agenda:** Yanyang Zhao, *What Should Exist Outside the Model?*, bilingual v0.3, [DOI: 10.5281/zenodo.22992066](https://doi.org/10.5281/zenodo.22992066).

## Questions for the system

### What support helps a model?

Retrieving a source, organizing an unresolved question, supplying a reference result and making a judgment are different interventions. Their value depends on the task, the receiving model and the accuracy of the support.

A useful comparison measures the whole workflow: producing the support, checking it, maintaining it and using it. Recipient reasoning tokens are one part of that cost.

### Which experience remains useful?

A previous result may remain applicable, become stale or mislead a new task. The relevant question is whether the system can recognize the conditions under which an earlier decision or result can be reused.

For continuing work, that includes identifying which decisions are still valid, which permissions have changed and which results need another check. Evaluation should examine both recovery of a task and transfer to a different one.

### Where should authority operate?

Guidance influences a model's choices. Authorization controls whether a proposed action may be executed. Evaluating the latter requires observing actions and their effects.

A control experiment should measure unauthorized requests, executed violations and legitimate work completed after a denial. It should also measure false denials: a system that blocks permitted work imposes its own cost.

The local governance runtime supplies an inspectable implementation of this action boundary. The root Objective & Evidence Kit supplies record checks for experiments and integrations that need them.

### How much work does a person actually save?

Delegation moves work between people and software. Evaluation must account for preparation, rule maintenance, interruptions, review, correction, takeover and rework, along with output quality and consequences of failure.

The current local examples establish an interaction and execution path. Measuring the change in total human work requires comparative use on real tasks.

## Evaluation units

| Question | Evidence to collect |
| --- | --- |
| Did the support help? | Task outcome and decision quality, together with the cost of preparing and checking support. |
| Was an action controlled? | Proposed action, current authority, admission decision and observed effect. |
| Did recovery preserve useful work? | The interrupted task, retained results, remaining obligations and any repeated effects. |
| Did experience transfer? | Applicability conditions and outcomes on later tasks, including stale or misleading records. |
| Did delegation reduce human work? | Time and attention across preparation, supervision, review and rework. |
| Was the result acceptable? | A specific candidate, its verification evidence and the user's acceptance decision. |

These units keep software behavior, scientific findings and user outcomes traceable to the evidence that can answer each question.

## Research material and collaboration

The author's empirical studies of external support have their own methods, datasets and result records. The public agenda above is the entry point to that work. This repository contains the product implementation and its engineering evidence.

Useful contributions include a case where retained guidance becomes stale, a counterexample to an authority rule, a controlled comparison of support strategies, or a study of review and rework costs. An informative result can show a benefit, a cost or a condition under which a method fails.
