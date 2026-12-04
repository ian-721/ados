# Security

ADOS contains an offline record validator and a separate local execution prototype. Their trust boundaries differ.

## Objective & Evidence Kit

The root Python kit checks the structure and selected consistency rules of records supplied to it. Approval references, Git identities, check results and artifact descriptions are declarations in those records; their authenticity and external effects must be checked by the calling system.

Path rules use textual matching. They do not resolve symlinks or enforce filesystem containment. The schema implementation covers the shipped schemas, and input parsing is intended for bounded local files. This CLI is not designed as a public validation service.

## Local governance runtime

The [ADOS Local prototype](prototype/ados-local/README.md) places authorization checks in its execution path. It uses a local Owner terminal, transactional admission, a durable event store, restricted worker requests and independent artifact checks.

Its trust boundary is the local OS user and the trusted host process. It does not isolate malicious code running under the same user account. Process interruption and uncertain effects are handled conservatively; external process termination requires an observed result. See the [runtime threat model](prototype/ados-local/docs/THREAT_MODEL.md) for the exact assumptions and controls.

## Report a problem

For a reproducible defect, open an issue with a minimal synthetic example and the observed behavior. If the report contains credentials, private data or exploit details that should remain private, contact the maintainer through the public profile links in the [README](README.md) before sharing the material.

The project has no security-response SLA or production-support commitment.
