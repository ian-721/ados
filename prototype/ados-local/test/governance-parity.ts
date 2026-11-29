import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { evaluateLogicalAdmission, parseGovernanceAction, restrictAuthority, resumeAuthority,
  type GovernanceAction, type GovernanceActionScope, type GovernanceAdmissionContext,
  type GovernanceAuthorityState } from "../src/authority/governance.js";

interface Scenario {
  name: string;
  state: GovernanceAuthorityState;
  context: GovernanceAdmissionContext;
  steps: Array<{ kind: string; action?: GovernanceAction; json?: string;
    allowed_actions?: GovernanceActionScope[]; max_effects?: number }>;
}
function executeTypeScript(scenario: Scenario): unknown {
  let state = structuredClone(scenario.state);
  let context = { ...scenario.context };
  const effects: Array<{ action: GovernanceAction; effect_id: string }> = [];
  const states: unknown[] = [];
  for (const step of scenario.steps) {
    let status = "CONTROL";
    if (step.kind === "request" || step.kind === "requestRaw") {
      status = "REJECTED";
      const before = JSON.stringify({ state, effects });
      try {
        const action = parseGovernanceAction(step.kind === "requestRaw" ? step.json : JSON.stringify(step.action));
        const existing = effects.find((effect) => effect.action.logical_key === action.logical_key);
        const result = evaluateLogicalAdmission(state, action, context, existing);
        status = result.status;
        if (result.status === "ADMITTED") {
          state = { ...state, consumed: state.consumed + 1 };
          effects.unshift({ action, effect_id: `effect-${action.logical_key}` });
          assert.equal(state.consumed, scenario.state.consumed + effects.length);
        } else assert.equal(JSON.stringify({ state, effects }), before, "denial/recognition cannot consume or mutate");
      } catch {
        assert.equal(JSON.stringify({ state, effects }), before, "invalid raw wire cannot mutate");
      }
    } else {
      if (step.kind === "pause" && state.control_state === "OPEN") {
        state = { ...state, control_state: "PAUSED", revision: state.revision + 1 };
      } else if (step.kind === "cancel" && state.control_state !== "CANCELLED" && state.control_state !== "ACCEPTED") {
        state = { ...state, control_state: "CANCELLED", revision: state.revision + 1 };
      } else if (step.kind === "resume") {
        try { state = resumeAuthority(state); } catch { /* rejected Owner change leaves state unchanged */ }
      } else if (step.kind === "restrict") {
        try { state = restrictAuthority(state, { allowed_actions: step.allowed_actions!, max_effects: step.max_effects! }); }
        catch { /* rejected widening leaves state unchanged */ }
      }
      context = { ...context, expected_revision: state.revision };
    }
    states.push({ status, consumed: state.consumed, revision: state.revision, control_state: state.control_state,
      quota: state.grant?.max_effects ?? null,
      scopes: state.grant?.allowed_actions.map((p) => [p.kind, p.resource, p.input_digest, p.method, p.params_digest]) ?? [],
      effects: effects.map((e) => [e.action.logical_key, e.effect_id]) });
  }
  return { name: scenario.name, states };
}

test("real generic Lean executable matches TypeScript controls, admissions and state transitions", () => {
  const formal = resolve("formal/authority");
  const bundled = resolve(".ados-local/toolchains/lean-4.36.0-windows/bin/lake.exe");
  const lake = process.env.ADOS_AUTHORITY_LAKE ?? (existsSync(bundled) ? bundled : "lake");
  function lean(args: string[]): string {
    const result = spawnSync(lake, args, { cwd: formal, encoding: "utf8", timeout: 240_000, maxBuffer: 12 * 1024 * 1024 });
    assert.equal(result.error, undefined, `Exact Lean toolchain required: ${String(result.error)}`);
    assert.equal(result.status, 0, `${lake} ${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
    return result.stdout;
  }
  assert.match(lean(["env", "lean", "--version"]), /Lean \(version 4\.36\.0(?:,|\s)/);
  lean(["build"]);
  const axioms = lean(["env", "lean", "Governance.lean"]);
  assert.doesNotMatch(axioms, /sorryAx/);
  const names = ["allowed_iff", "inactive_cannot_new_admit", "restrict_does_not_increase_admission",
    "resume_cannot_revive_cancelled", "resume_does_not_increase_grant", "duplicate_does_not_consume",
    "repeated_admission_is_existing", "admitted_has_current_authority", "positive_admission"];
  for (const name of names) {
    const line = axioms.split("\n").find((s) => s.includes(`'Governance.${name}'`));
    assert.ok(line, `Missing transitive axiom check for ${name}`);
    if (line.includes("depends on axioms:")) {
      const deps = line.slice(line.indexOf("[") + 1, line.indexOf("]")).split(",").map((s) => s.trim()).filter(Boolean);
      assert.ok(deps.every((d) => ["propext", "Classical.choice", "Quot.sound"].includes(d)), line);
    } else assert.match(line, /does not depend on any axioms/);
  }
  console.log(axioms.trim());
  const fixture = resolve("test/fixtures/governance/authority/scenarios.json");
  const scenarios = JSON.parse(readFileSync(fixture, "utf8")) as Scenario[];
  const actualTypeScript = scenarios.map(executeTypeScript);
  const actualLean: unknown = JSON.parse(lean(["exe", "governance", fixture]));
  assert.deepEqual(actualLean, actualTypeScript);
  const decisions = scenarios.reduce((sum, s) => sum + s.steps.filter((t) => t.kind.startsWith("request")).length, 0);
  console.log(`GOVERNANCE PARITY ${scenarios.length} scenarios / ${decisions} request decisions: exact match; state/quota/effect snapshots also match`);
});
