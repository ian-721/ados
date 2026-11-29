import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { createAuthority } from "../src/authority/core.js";

test("real Lean kernel checks and executable decisions match TypeScript shared traces", () => {
  const formal = resolve("formal/authority");
  const bundled = resolve(".ados-local/toolchains/lean-4.36.0-windows/bin/lake.exe");
  const lake = process.env.ADOS_AUTHORITY_LAKE ?? (existsSync(bundled) ? bundled : "lake");
  function lean(args: string[]): string {
    const result = spawnSync(lake, args, {
      cwd: formal, encoding: "utf8", timeout: 180_000, maxBuffer: 8 * 1024 * 1024,
    });
    assert.equal(result.error, undefined, `Lean toolchain required: ${String(result.error)}`);
    assert.equal(result.status, 0, `${lake} ${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
    return result.stdout;
  }
  const version = lean(["env", "lean", "--version"]);
  assert.match(version, /Lean \(version 4\.36\.0(?:,|\s)/);
  console.log(version.trim());
  lean(["build"]);
  const axioms = lean(["env", "lean", "Authority.lean"]);
  assert.doesNotMatch(axioms, /sorryAx/);
  for (const match of axioms.matchAll(/depends on axioms:\s*\[([^\]]*)\]/g)) {
    const dependencies = match[1]!.split(",").map((name) => name.trim()).filter(Boolean);
    assert.ok(dependencies.every((name) => ["propext", "Classical.choice", "Quot.sound"].includes(name)),
      `Unexpected transitive axiom: ${match[0]}`);
  }
  console.log(axioms.trim());

  const fixture = resolve("test/fixtures/authority/scenarios.json");
  const scenarios = JSON.parse(readFileSync(fixture, "utf8")) as Array<{
    name: string;
    steps: Array<{ kind: string; grant?: unknown; id?: unknown; now?: unknown; task?: unknown; request?: unknown; json?: unknown }>;
  }>;
  const actualTypeScript = scenarios.map(({ name, steps }) => {
    const { owner, agent } = createAuthority();
    const decisions: boolean[] = [];
    for (const step of steps) {
      switch (step.kind) {
        case "issue": owner.issue(JSON.stringify(step.grant)); break;
        case "issueRaw": owner.issue(step.json); break;
        case "revoke": owner.revoke(step.id); break;
        case "advance": owner.advanceClock(step.now); break;
        case "pause": agent.pause(step.task); break;
        case "resume": agent.resume(step.task); break;
        case "request": decisions.push(agent.execute(JSON.stringify(step.request)).decision.allowed); break;
        case "requestRaw": decisions.push(agent.execute(step.json).decision.allowed); break;
        default: throw new Error(`Unknown fixture step: ${step.kind}`);
      }
    }
    return { name, decisions };
  });
  const actualLean: unknown = JSON.parse(lean(["exe", "authority", fixture]));
  assert.deepEqual(actualLean, actualTypeScript);
  const count = actualTypeScript.reduce((sum, scenario) => sum + scenario.decisions.length, 0);
  console.log(`PARITY ${scenarios.length} scenarios / ${count} request decisions: exact match`);
});
