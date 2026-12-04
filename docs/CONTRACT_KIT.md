# Objective & Evidence Kit

[Home](../README.md) · [Design](DESIGN.md) · [Security](../SECURITY.md)

## Records and checks

The kit is a Python library and CLI for validating two supplied records and their lifecycle relationships.

- An **Objective** records an outcome, scope, authorization, exact rule and harness references, quality requirements, acceptance and stop conditions.
- **Evidence** records a candidate's declared changes, checks, reviewable artifact, publication identity and acceptance state.
- **Binding validation** checks that the records refer to the same task, rules, authorization and status, and checks declared paths against the supported scope entries.

The schemas are [Objective Record v0.2](../contracts/schemas/objective-record-v0.2.schema.json) and [Evidence Manifest v0.1](../contracts/schemas/evidence-manifest-v0.1.schema.json). The implementation covers the JSON Schema features used by these files.

## Run it

The intended baseline is Python 3.10 or later, with no third-party runtime dependencies. Publication testing used Python 3.13.5 on Linux.

From the repository root:

```bash
python tools/ados.py demo
python tools/ados.py validate-objective examples/objectives/minimal-objective.json
python tools/ados.py validate-evidence examples/evidence/minimal-evidence.json
python tools/ados.py validate-binding examples/objectives/minimal-objective.json examples/evidence/minimal-evidence.json
python tools/ados.py validate-transition BEFORE.json AFTER.json
python -m unittest discover -s tests -v
```

Replace `BEFORE.json` and `AFTER.json` with your Objective records. The included examples are fictional: their Git references illustrate the required format, and their `local://` values are identifiers rather than files created by the demo.

| Exit code | Meaning |
| --- | --- |
| `0` | Validation found no errors, or every demo case produced its expected outcome. |
| `1` | The supplied records violated a checked rule. |
| `2` | File access, JSON parsing or CLI usage failed. |

Errors include a stable code and field path:

```text
ERROR [E_REF_NOT_IMMUTABLE] $.contract_ref: reference must use owner/repository@<40-hex-commit>, optionally followed by #path; branches and short SHAs are forbidden
```

## Python API

```python
import json
from pathlib import Path
from tools.ados_core import validate_objective
from tools.ados_evidence import validate_evidence_binding

objective = json.loads(Path("examples/objectives/minimal-objective.json").read_text("utf-8"))
evidence = json.loads(Path("examples/evidence/minimal-evidence.json").read_text("utf-8"))
errors = validate_objective(objective) + validate_evidence_binding(objective, evidence)
for error in errors:
    print(error.render())
```

The valid example pair produces no output.

## Validation rules

A reference must use `owner/repository@<40-character-commit>#optional/path`. The kit checks authorization escalation, migration records for changed frozen references, required references for `DONE` and acceptance, candidate identity, declared patch-byte totals and restoration of temporary execution activation. Binding checks reconcile Evidence with its Objective.

These checks operate on the supplied declarations. An integration must obtain authentic decisions, inspect the actual artifacts and acquire execution observations separately. A recorded failed check can be a valid piece of evidence; validation assesses its representation and relationships, not whether the work succeeded.

Scope rules use textual paths rather than filesystem resolution or containment. Parsing is designed for bounded local records, and schema support is limited to the shipped schemas. See [SECURITY.md](../SECURITY.md) for these assumptions and [DEMO.md](DEMO.md) for the captured demonstration.
