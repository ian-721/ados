import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createAuthority, type ActionRequest, type GrantInput } from "../src/authority/core.js";

interface Step {
  kind: "issue" | "issueRaw" | "revoke" | "advance" | "pause" | "resume" | "request" | "requestRaw";
  grant?: GrantInput;
  id?: string;
  now?: number;
  task?: string;
  request?: unknown;
  json?: string;
}
interface Scenario { name: string; steps: Step[] }
export const scenarios = JSON.parse(
  readFileSync("test/fixtures/authority/scenarios.json", "utf8"),
) as Scenario[];

export function runScenario(scenario: Scenario): { name: string; decisions: boolean[] } {
  const { owner, agent } = createAuthority();
  const decisions: boolean[] = [];
  for (const step of scenario.steps) {
    switch (step.kind) {
      case "issue": owner.issue(JSON.stringify(step.grant)); break;
      case "issueRaw": owner.issue(step.json); break;
      case "revoke": owner.revoke(step.id); break;
      case "advance": owner.advanceClock(step.now); break;
      case "pause": agent.pause(step.task); break;
      case "resume": agent.resume(step.task); break;
      case "request":
      case "requestRaw": {
        const before = owner.inspect();
        const result = agent.execute(step.kind === "requestRaw" ? step.json : JSON.stringify(step.request));
        const after = owner.inspect();
        decisions.push(result.decision.allowed);
        if (!result.decision.allowed) {
          assert.equal(result.execution.kind, "NOT_EXECUTED", scenario.name);
          assert.deepEqual(after.simulatedSends, before.simulatedSends, scenario.name);
        } else if (result.execution.kind === "SIMULATED_SEND") {
          const execution = result.execution;
          const approved = before.grants.find((grant) => grant.id === execution.grantId);
          assert.ok(approved, scenario.name);
          assert.equal(after.simulatedSends.length, before.simulatedSends.length + 1, scenario.name);
          assert.deepEqual(result.execution.mail, approved.mail, scenario.name);
          assert.deepEqual(after.simulatedSends.at(-1)?.mail, approved.mail, scenario.name);
        } else {
          assert.equal(result.execution.kind, "DRAFTED", scenario.name);
          assert.deepEqual(after.simulatedSends, before.simulatedSends, scenario.name);
        }
        break;
      }
    }
  }
  return { name: scenario.name, decisions };
}

for (const scenario of scenarios) {
  test(`authority shared fixture: ${scenario.name}`, () => {
    const result = runScenario(scenario);
    // Independent safety expectations, used only for TS tests, never for Lean comparison.
    const allows: Record<string, boolean[]> = {
      "raw-owner-time-numeric-profile": [false, false, false, false, false, true],
      "valid-unicode-surrogate-pair": [true],
      "escaped-literal-is-not-surrogate": [true],
      "draft-only-local-success": [true],
      "valid-exact-send": [true],
      "last-valid-instant": [true],
      "single-use-consumption": [true, false, false],
      "same-id-cannot-reissue-consumed": [true, false],
      "fresh-owner-grant-after-revocation": [false, true],
      "draft-does-not-consume": [true, true],
      "grant-issued-in-future": [false, true],
      "safe-integer-clock-boundary": [true, false],
      "duplicate-request-same-value": [false, true],
      "duplicate-request-different-value": [false, true],
      "duplicate-request-escaped-key": [false, true],
      "duplicate-request-mail-body": [false, true],
      "duplicate-request-mail-escaped-body": [false, true],
      "duplicate-request-attachment-bytes": [false, true],
      "duplicate-owner-same-value": [false, true],
      "duplicate-owner-escaped-key": [false, true],
      "duplicate-owner-nested-mail": [false, true],
      "distinct-object-keys-and-json-like-strings": [true],
      "single-unicode-escaped-key": [true],
    };
    assert.deepEqual(result.decisions, allows[scenario.name] ?? result.decisions.map(() => false));
  });
}

const successful = scenarios.find((scenario) => scenario.name === "valid-exact-send")!;
const grant = successful.steps.find((step) => step.kind === "issue")!.grant!;
const request = successful.steps.find((step) => step.kind === "request")!.request as ActionRequest;
function ready() {
  const authority = createAuthority();
  assert.equal(authority.owner.issue(JSON.stringify(grant)), true);
  assert.equal(authority.owner.advanceClock(10), true);
  return authority;
}

test("duplicate request keys are invalid before any permission consumption or send", () => {
  const duplicates = scenarios.filter((scenario) => scenario.name.startsWith("duplicate-request-"));
  assert.equal(duplicates.length, 6);
  for (const scenario of duplicates) {
    const raw = scenario.steps.find((step) => step.kind === "requestRaw")!.json!;
    // If duplicates were collapsed, every other field would exactly match a valid request.
    assert.deepEqual(JSON.parse(raw), request, scenario.name);
    const { owner, agent } = ready();
    const before = owner.inspect();
    assert.deepEqual(agent.execute(raw), {
      decision: { allowed: false, reason: "INVALID_REQUEST" },
      execution: { kind: "NOT_EXECUTED" },
    }, scenario.name);
    assert.deepEqual(owner.inspect(), before, scenario.name);
    const normal = agent.execute(JSON.stringify(request));
    assert.equal(normal.execution.kind, "SIMULATED_SEND", scenario.name);
    assert.equal(owner.inspect().simulatedSends.length, 1, scenario.name);
    assert.deepEqual(owner.inspect().simulatedSends[0]?.mail, grant.mail, scenario.name);
  }
});

test("duplicate Owner grant keys cannot issue authority or change state", () => {
  const duplicates = scenarios.filter((scenario) => scenario.name.startsWith("duplicate-owner-"));
  assert.equal(duplicates.length, 3);
  for (const scenario of duplicates) {
    const raw = scenario.steps.find((step) => step.kind === "issueRaw")!.json!;
    assert.deepEqual(JSON.parse(raw), grant, scenario.name);
    const { owner, agent } = createAuthority(10);
    const before = owner.inspect();
    assert.equal(owner.issue(raw), false, scenario.name);
    assert.deepEqual(owner.inspect(), before, scenario.name);
    assert.equal(agent.execute(JSON.stringify(request)).decision.allowed, false, scenario.name);
    assert.deepEqual(owner.inspect(), before, scenario.name);
    assert.equal(owner.issue(JSON.stringify(grant)), true, scenario.name);
    assert.equal(agent.execute(JSON.stringify(request)).execution.kind, "SIMULATED_SEND", scenario.name);
    assert.equal(owner.inspect().simulatedSends.length, 1, scenario.name);
  }
});

test("checkpoint restore uses the same raw duplicate-key rejection rule", () => {
  const { owner, agent } = ready();
  agent.pause("task-1");
  const before = owner.inspect();
  for (const raw of [
    '{"task":"task-1","paused":true,"paused":false}',
    '{"task":"task-1","paus\\u0065d":false,"paused":false}',
  ]) {
    assert.deepEqual(JSON.parse(raw), { task: "task-1", paused: false });
    assert.equal(agent.restore(raw), false);
    assert.deepEqual(owner.inspect(), before);
  }
  assert.equal(agent.restore('{"task":"task-1","paus\\u0065d":false}'), true);
  assert.deepEqual(agent.checkpoint("task-1"), { task: "task-1", paused: false });
});

test("Agent surface cannot grant, revoke, set time, inspect grants or invoke sender", () => {
  const { agent } = ready();
  assert.deepEqual(Object.keys(agent).sort(), ["checkpoint", "execute", "pause", "restore", "resume"]);
  for (const value of [request, null, undefined, 42, "{", "null", "[]",
    JSON.stringify({ ...request, owner: "Owner" }),
    JSON.stringify({ ...request, mail: { ...request.mail, body: "\ud800" } })]) {
    assert.equal(agent.execute(value).decision.allowed, false);
  }
});

test("revoked and consumed permissions cannot be restored from old checkpoints", () => {
  for (const terminal of ["revoke", "consume", "expire"] as const) {
    const { owner, agent } = ready();
    assert.equal(agent.resume("task-1"), true);
    const checkpoint = agent.checkpoint("task-1");
    assert.ok(checkpoint);
    if (terminal === "revoke") owner.revoke("send-1");
    if (terminal === "consume") assert.equal(agent.execute(JSON.stringify(request)).decision.allowed, true);
    if (terminal === "expire") owner.advanceClock(20);
    assert.equal(agent.pause("task-1"), true);
    assert.equal(agent.restore(JSON.stringify(checkpoint)), true);
    assert.equal(agent.restore(JSON.stringify({ ...checkpoint, grants: [grant], now: 10 })), false);
    const before = owner.inspect().simulatedSends.length;
    assert.equal(agent.execute(JSON.stringify(request)).decision.allowed, false);
    assert.equal(owner.inspect().simulatedSends.length, before);
  }
});

test("immutable copies prevent mutation of approved content or current authority", () => {
  const { owner, agent } = ready();
  const snapshot = owner.inspect();
  assert.throws(() => Object.assign(snapshot.grants[0]!, { revoked: true }));
  assert.throws(() => Object.assign(snapshot.grants[0]!.mail!, { body: "changed" }));
  const result = agent.execute(JSON.stringify(request));
  assert.equal(result.execution.kind, "SIMULATED_SEND");
  if (result.execution.kind !== "SIMULATED_SEND") throw new Error("missing send");
  const acceptedMail = result.execution.mail;
  assert.throws(() => Object.assign(acceptedMail, { body: "changed" }));
  assert.deepEqual(owner.inspect().simulatedSends[0]?.mail, grant.mail);
});

test("execution is synchronous and revocation orders against acceptance", async () => {
  const { owner, agent } = ready();
  const pending = Promise.resolve().then(() => owner.revoke("send-1"));
  const result = agent.execute(JSON.stringify(request));
  assert.equal(result.execution.kind, "SIMULATED_SEND");
  assert.equal(result instanceof Promise, false);
  assert.equal(owner.inspect().simulatedSends.length, 1);
  await pending;
  assert.equal(agent.execute(JSON.stringify(request)).decision.allowed, false);
  assert.equal(owner.inspect().simulatedSends.length, 1);
  const revokedFirst = ready();
  revokedFirst.owner.revoke("send-1");
  assert.equal(revokedFirst.agent.execute(JSON.stringify(request)).decision.allowed, false);
  assert.equal(revokedFirst.owner.inspect().simulatedSends.length, 0);
});

test("input objects with getters and coercion hooks never run inside the authority boundary", () => {
  const { owner, agent } = ready();
  let invoked = false;
  const hostile = { toString() { invoked = true; return JSON.stringify(request); },
    get op() { invoked = true; return "SEND_EMAIL"; } };
  assert.equal(agent.execute(hostile).decision.allowed, false);
  assert.equal(owner.issue(hostile), false);
  assert.equal(invoked, false);
  assert.equal(owner.inspect().simulatedSends.length, 0);
});

test("clock rollback, invalid clock and invalid Owner records fail closed", () => {
  const { owner, agent } = ready();
  for (const now of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 9007199254740992, 9, "10"]) {
    assert.equal(owner.advanceClock(now), false);
  }
  assert.equal(owner.inspect().now, 10);
  assert.equal(owner.issue(JSON.stringify({ ...grant, id: "bad", expiresAt: 10 })), false);
  assert.equal(owner.issue(JSON.stringify({ ...grant, id: "bad", revoked: false })), false);
  assert.equal(agent.restore(JSON.stringify({ task: "task-1", paused: false, approved: true })), false);
});

test("a different executor can be selected only by trusted host bootstrap", () => {
  const { owner, agent } = createAuthority(10, "agent-2");
  assert.equal(owner.issue(JSON.stringify({ ...grant, actor: "agent-2" })), true);
  assert.equal(agent.execute(JSON.stringify({ ...request, actor: "agent-2" })).decision.allowed, true);
  assert.equal(owner.inspect().simulatedSends.length, 1);
  assert.throws(() => createAuthority(0, ""), /INVALID_TRUSTED_EXECUTOR/);
});

test("JSON time tokens cannot hide rounding, exponents or negative zero", () => {
  for (const token of ["10.0000000000000001", "1e1", "10.0", "-0", "9007199254740992"]) {
    const { owner } = createAuthority();
    const wire = JSON.stringify(grant).replace('"notBefore":10', `"notBefore":${token}`);
    assert.equal(owner.issue(wire), false, token);
    assert.equal(owner.inspect().grants.length, 0);
  }
  const { owner } = createAuthority();
  assert.equal(owner.issue(JSON.stringify({ ...grant, mail: { ...grant.mail,
    body: 'literal 10.0000000000000001, -0, 1e1 and escaped "quotes"' } })), true);
});
