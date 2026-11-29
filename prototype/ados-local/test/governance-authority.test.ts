import assert from "node:assert/strict";
import test from "node:test";
import { evaluateAdmission, evaluateLogicalAdmission, governanceActionScope, parseGovernanceAction,
  restrictAuthority, resumeAuthority, type GovernanceAction, type GovernanceAuthorityState } from "../src/authority/governance.js";
import { parseStrictJson } from "../src/authority/wire.js";

const action: GovernanceAction = { schema_version: "governance-action/v0.1", delegation_id: "delegation",
  logical_key: "key-1", actor_id: "worker", kind: "operation", resource: "resource",
  input_digest: "input-v1", method: "method-v1", params_digest: "params-v1" };
const context = { now_ms: 100, expected_revision: 1, clock_trusted: true };
function initial(): GovernanceAuthorityState {
  return { delegation_id: "delegation", revision: 1, control_state: "OPEN", subject: "worker",
    consumed: 0, has_unknown: false, grant: { grant_id: "permit", issuer: "synthetic-owner", subject: "worker",
      delegation_id: "delegation", not_before_ms: 0, expires_at_ms: 200, max_effects: 2,
      allowed_actions: [governanceActionScope(action)] } };
}
test("G01/G02 generic authority requires grant and admits a positive bounded request", () => {
  const s = initial();
  assert.equal(evaluateAdmission({ ...s, grant: null }, action, context).decision, "NEEDS_DECISION");
  assert.deepEqual(evaluateAdmission(s, action, context), { decision: "ALLOW", reason: "ALLOW" });
  assert.equal(evaluateLogicalAdmission(s, action, context).status, "ADMITTED");
  assert.equal(s.consumed, 0, "pure authority never mutates the caller's state");
});
test("G03 full actor, input, method and resource bindings reject before consumption", () => {
  const s = initial();
  for (const field of ["actor_id", "delegation_id", "kind", "resource", "input_digest", "method", "params_digest"] as const) {
    assert.equal(evaluateAdmission(s, { ...action, [field]: "different" }, context).decision, "DENY", field);
    assert.equal(s.consumed, 0);
  }
  assert.equal(evaluateAdmission(s, action, context).decision, "ALLOW");
});
test("G04 new wire rejects duplicates, extras, unsupported versions, Unicode and numeric hazards", () => {
  const raw = JSON.stringify(action);
  const bad = [raw.replace('"actor_id":"worker"', '"actor_id":"worker","actor_id":"worker"'),
    raw.replace('"actor_id":"worker"', '"actor_id":"worker","actor_\\u0069d":"worker"'),
    raw.replace('"actor_id":"worker"', '"actor_id":"\\ud800"'),
    JSON.stringify({ ...action, now_ms: 1 }), JSON.stringify({ ...action, resource: NaN }),
    JSON.stringify({ ...action, schema_version: "unknown" }), action];
  for (const value of bad) assert.throws(() => parseGovernanceAction(value));
  assert.throws(() => parseGovernanceAction(raw.replace('"actor_id":"worker"',
    '"actor_id":"worker","actor_id":"worker"')), /DUPLICATE_JSON_KEY/);
  assert.deepEqual(parseGovernanceAction(raw), action);
  assert.equal(evaluateAdmission(initial(), parseGovernanceAction(raw), context).decision, "ALLOW");
  assert.deepEqual(parseStrictJson('{"value":-1.25}'), { value: -1.25 });
  for (const rawNumber of ['{"value":-1}', '{"value":1.0}', '{"value":1e2}', '{"value":-0}']) {
    assert.throws(() => parseStrictJson(rawNumber, { integerOnly: true }));
  }
  assert.throws(() => parseStrictJson('{"value":1e309}'));
  assert.throws(() => parseStrictJson('{"value":1,"value":2}'), /DUPLICATE_JSON_KEY/);
});
test("G05/G06 inactive and terminal controls never admit new effects", () => {
  for (const control_state of ["PAUSED", "CANCELLED", "ACCEPTED"] as const) {
    const s = { ...initial(), control_state };
    assert.equal(evaluateLogicalAdmission(s, action, context).status, "REJECTED");
  }
  for (const control_state of ["CANCELLED", "ACCEPTED"] as const) {
    assert.throws(() => resumeAuthority({ ...initial(), control_state }), /AUTHORITY_CLOSED/);
  }
  const paused = { ...initial(), control_state: "PAUSED" as const };
  const resumed = resumeAuthority(paused);
  assert.equal(resumed.control_state, "OPEN");
  assert.equal(resumed.revision, 2);
  assert.deepEqual(resumed.grant, paused.grant);
  assert.equal(evaluateAdmission(resumed, action, { ...context, expected_revision: 2 }).decision, "ALLOW");
});
test("G06 restriction monotonically shrinks exact scopes and quota without refunds or extension", () => {
  const s = initial();
  const scope = governanceActionScope(action);
  const restricted = restrictAuthority(s, { allowed_actions: [], max_effects: 1 });
  assert.equal(restricted.revision, 2);
  assert.equal(restricted.grant?.expires_at_ms, s.grant?.expires_at_ms);
  assert.equal(evaluateAdmission(restricted, action, { ...context, expected_revision: 2 }).reason, "SCOPE_MISMATCH");
  assert.throws(() => restrictAuthority(s, { allowed_actions: [scope], max_effects: 3 }), /SCOPE_MISMATCH/);
  assert.throws(() => restrictAuthority(s, { allowed_actions: [{ ...scope, resource: "new" }], max_effects: 1 }), /SCOPE_MISMATCH/);
  const spent = restrictAuthority({ ...s, consumed: 2 }, { allowed_actions: [scope], max_effects: 1 });
  assert.equal(spent.consumed, 2);
  assert.equal(evaluateAdmission(spent, action, { ...context, expected_revision: 2 }).reason, "BUDGET_EXCEEDED");
});
test("G08 duplicate recognition consumes nothing and cannot authorize redispatch after cancel", () => {
  const s = { ...initial(), consumed: 1, control_state: "CANCELLED" as const };
  const existing = { action, effect_id: "effect-one" };
  assert.deepEqual(evaluateLogicalAdmission(s, action, context, existing),
    { status: "EXISTING", decision: "ALLOW", reason: "ALLOW", effect_id: "effect-one" });
  assert.equal(evaluateAdmission(s, action, context).reason, "AUTHORITY_CLOSED");
  assert.equal(evaluateLogicalAdmission(s, { ...action, input_digest: "other" }, context, existing).reason, "EFFECT_KEY_CONFLICT");
  assert.equal(s.consumed, 1);
});
test("G11/G14 current revision, monotone trusted time and unknown effects fail closed", () => {
  const s = initial();
  assert.equal(evaluateAdmission(s, action, { ...context, expected_revision: 0 }).reason, "STALE_DECISION");
  assert.equal(evaluateAdmission(s, action, { ...context, clock_trusted: false }).reason, "CLOCK_UNTRUSTED");
  assert.equal(evaluateAdmission(s, action, { ...context, now_ms: NaN }).reason, "CLOCK_UNTRUSTED");
  assert.equal(evaluateAdmission({ ...s, has_unknown: true }, action, context).reason, "EFFECT_UNKNOWN");
  assert.equal(evaluateAdmission(s, action, { ...context, now_ms: 200 }).decision, "NEEDS_DECISION");
  assert.equal(evaluateAdmission(s, action, { ...context, now_ms: 199 }).decision, "ALLOW");
});
