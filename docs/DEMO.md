# Captured kit demonstration

[Home](../README.md) · [Commands](CONTRACT_KIT.md) · [Status](STATUS.md)

This run was captured on **24 October 2026**, using Python 3.13.5 on Linux. It exercises the root kit's synthetic record cases.

```bash
python tools/ados.py demo
```

Standard output, exit code `0`:

```text
Objective & Evidence Contract Kit — offline demo
[PASS] valid synthetic objective
[PASS] valid synthetic evidence
[PASS] evidence binds to its objective
[PASS] reject mutable contract pin
[PASS] reject unapproved authority escalation
[PASS] reject DONE without Owner acceptance
[PASS] reject illegal status transition
[PASS] reject engineering as product acceptance
[PASS] reject invalid patch-byte accounting
[PASS] reject incomplete state writeback
[PASS] reject duplicate candidate identity
[PASS] reject unauthorized merge
[PASS] reject changed path beyond scope
[PASS] reject un-restored execution surface
Result: 14/14 expected outcomes
```

Each `PASS` means a constructed record produced the expected validation result. Re-run the command to check your checkout. For tasks that execute workers and produce artifacts, use the separate [local governance demo](../prototype/ados-local/docs/OWNER_DEMO.md).
