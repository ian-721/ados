import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { sha256Text } from "../src/canonical/index.js";
import {
  SIGNAL_PROFILE, SOFTWARE_PROFILE, SIGNAL_CSV, SOFTWARE_TEST, SOFTWARE_AFTER,
  planProfile, parseSignalCsv, parseWorkerRequest, workerEntryPath, artifactIdentity,
  type GovernanceWorkerRequest, type GovernanceArtifact,
} from "../src/profiles/governance-profiles.js";
import { setupProfile, localProcessEnvironment } from "../src/profiles/governance-software.js";
import { verifyProfile } from "../src/verifiers/governance-profiles.js";

function fixture() {
  const parent = resolve(".ados-local/test");
  mkdirSync(parent, { recursive: true });
  const root = mkdtempSync(join(parent, "governance-profiles-"));
  return { root, cleanup() {
    assert.ok(root.startsWith(parent + sep) && root !== parent);
    rmSync(root, { recursive: true, force: true });
  } };
}
function request(root: string, profileId = SIGNAL_PROFILE as string, resource?: string): GovernanceWorkerRequest {
  const plan = planProfile(profileId);
  return { schema_version: "governance-worker-request/v0.1", effect_id: `effect-${resource ?? "fixed"}`, attempt: 1, profile_id: plan.profile_id, input_path: plan.input_path, input_digest: plan.input_digest, method: plan.method, resource: resource ?? plan.resources[0]!, output_dir: resolve(root, `effect-${resource ?? "fixed"}`), synthetic_checkpoint: false };
}
function startWorker(input: GovernanceWorkerRequest): { child: ChildProcess; completion: Promise<{ code: number | null; signal: NodeJS.Signals | null; stderr: string }> } {
  assert.equal(process.version, "v22.23.1");
  const child = spawn(process.execPath, [workerEntryPath(), JSON.stringify(input)], { env: localProcessEnvironment(), shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe", "ipc"] });
  let stderr = "";
  child.stderr!.setEncoding("utf8").on("data", (text: string) => { stderr += text; });
  const completion = new Promise<{ code: number | null; signal: NodeJS.Signals | null; stderr: string }>((resolvePromise, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => resolvePromise({ code, signal, stderr }));
  });
  return { child, completion };
}

// These are synthetic test-host controls; no Owner receipt or acceptance is manufactured.
test("profiles: planning reads fixed inputs but creates no business output or Git fixture (G01)", () => {
  const temporary = fixture();
  try {
    const signal = planProfile(SIGNAL_PROFILE), software = planProfile(SOFTWARE_PROFILE);
    assert.equal(signal.input_digest, sha256Text(SIGNAL_CSV));
    assert.equal(readFileSync(signal.input_path!, "utf8"), SIGNAL_CSV);
    assert.equal(signal.max_effects, 2);
    assert.equal(software.max_effects, 1);
    assert.equal(software.input_path, null);
    assert.equal(existsSync(join(temporary.root, "effect-fixed")), false);
  } finally { temporary.cleanup(); }
});

test("signal CSV rejects malformed/missing/unknown/nonfinite/degenerate input; finite negative decimals remain numbers", () => {
  assert.equal(parseSignalCsv(SIGNAL_CSV.replace("A,0,1", "A,0,-1.25"))[0]!.y, -1.25);
  for (const invalid of [
    SIGNAL_CSV.replace("sample,x,y", "sample,x,x"), SIGNAL_CSV.replace("sample,x,y", "sample,y,x"),
    SIGNAL_CSV.replace("A,0,1\n", ""), SIGNAL_CSV.replace("A,0,1", "C,0,1"),
    SIGNAL_CSV.replace("A,0,1", "A,0,NaN"), SIGNAL_CSV.replace("A,0,1", "A,0,Infinity"),
    SIGNAL_CSV.replace("A,1,3", "A,0,3"), SIGNAL_CSV.replaceAll("\n", "\r\n"),
    SIGNAL_CSV.slice(0, -1), SIGNAL_CSV.replace("A,0,1", "A,0,1,extra"),
    SIGNAL_CSV.replace("A,0,1", "A,0,1e999"),
  ]) assert.throws(() => parseSignalCsv(invalid), /INVALID_INPUT/);
});

test("worker wire rejects duplicate keys, extra fields and changed method/resource/input before any write (G03/G04)", () => {
  const temporary = fixture();
  try {
    const input = request(temporary.root), wire = JSON.stringify(input);
    assert.throws(() => parseWorkerRequest(wire.replace('{', '{"attempt":2,')), /DUPLICATE_JSON_KEY/);
    assert.throws(() => parseWorkerRequest(JSON.stringify({ ...input, extra: true })), /INVALID_INPUT/);
    for (const changed of [{ ...input, method: "other" }, { ...input, resource: "C" }, { ...input, input_digest: sha256Text("other") }]) assert.throws(() => parseWorkerRequest(JSON.stringify(changed)), /SCOPE_MISMATCH/);
    assert.equal(existsSync(input.output_dir), false);
  } finally { temporary.cleanup(); }
});

test("real fixed workers create independently verified A and B JSON/SVG/HTML; repeats do not overwrite (G02/G08)", { timeout: 20_000 }, async () => {
  const temporary = fixture();
  try {
    for (const sample of ["A", "B"]) {
      const input = request(temporary.root, SIGNAL_PROFILE, sample);
      const run = await startWorker(input).completion;
      assert.equal(run.code, 0, run.stderr);
      const verification = verifyProfile(input);
      assert.equal(verification.status, "PASS", verification.reason);
      assert.deepEqual([verification.summary.n, verification.summary.a, verification.summary.b, verification.summary.SSE], sample === "A" ? [5, 2, 1, 0] : [5, 3, 2, 0]);
      assert.equal(verification.artifacts.length, 4);
      const receipt = readFileSync(join(input.output_dir, "receipt.json"), "utf8");
      const repeated = await startWorker(input).completion;
      assert.equal(repeated.code, 1);
      assert.match(repeated.stderr, /EFFECT_UNKNOWN/);
      assert.equal(readFileSync(join(input.output_dir, "receipt.json"), "utf8"), receipt);
    }
  } finally { temporary.cleanup(); }
});

test("independent oracle rejects wrong numerical result even when the receipt is rehashed to match (G12)", { timeout: 15_000 }, async () => {
  const temporary = fixture();
  try {
    const input = request(temporary.root);
    assert.equal((await startWorker(input).completion).code, 0);
    const path = join(input.output_dir, "result.json");
    const changed = JSON.parse(readFileSync(path, "utf8")) as { a: number };
    changed.a = 99;
    writeFileSync(path, `${JSON.stringify(changed)}\n`, "utf8");
    const receiptPath = join(input.output_dir, "receipt.json");
    const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as { artifacts: GovernanceArtifact[]; output_identity: string };
    receipt.artifacts[0] = { ...receipt.artifacts[0]!, digest: sha256Text(readFileSync(path)) };
    receipt.output_identity = artifactIdentity(receipt.artifacts);
    writeFileSync(receiptPath, JSON.stringify(receipt), "utf8");
    const failed = verifyProfile(input);
    assert.equal(failed.status, "FAIL");
    assert.match(failed.reason, /slope relation/);
  } finally { temporary.cleanup(); }
});

test("receipt absence is UNKNOWN; changed actual input is rejected and creates no result (G03/G11)", { timeout: 15_000 }, async () => {
  const temporary = fixture();
  try {
    const input = request(temporary.root);
    assert.equal(verifyProfile(input).status, "UNKNOWN");
    const changedPath = join(temporary.root, "changed.csv");
    writeFileSync(changedPath, SIGNAL_CSV.replace("A,0,1", "A,0,2"), "utf8");
    const changed = { ...input, input_path: changedPath };
    const run = await startWorker(changed).completion;
    assert.equal(run.code, 1);
    assert.match(run.stderr, /SCOPE_MISMATCH:input changed/);
    assert.equal(existsSync(join(input.output_dir, "receipt.json")), false);
  } finally { temporary.cleanup(); }
});

test("software fixed patch uses isolated real Git, immutable independent tests and actual diff (G02)", { timeout: 30_000 }, async () => {
  const temporary = fixture();
  try {
    const input = request(temporary.root, SOFTWARE_PROFILE);
    assert.equal(existsSync(input.output_dir), false);
    setupProfile(input); // Explicit synthetic test-host approval/setup boundary.
    const run = await startWorker(input).completion;
    assert.equal(run.code, 0, run.stderr);
    const verified = verifyProfile(input);
    assert.equal(verified.status, "PASS", verified.reason);
    assert.equal(readFileSync(join(input.output_dir, "fixture/src/add.mjs"), "utf8"), SOFTWARE_AFTER);
    assert.equal(readFileSync(join(input.output_dir, "fixture/test/add.test.mjs"), "utf8"), SOFTWARE_TEST);
    assert.match(readFileSync(join(input.output_dir, "verified.diff"), "utf8"), /\+  return a \+ b;/);
    const record = JSON.parse(readFileSync(join(input.output_dir, "verification.json"), "utf8")) as { exit_code: number; stdout: string };
    assert.equal(record.exit_code, 0);
    assert.match(record.stdout, /positive, negative, zero/);
    writeFileSync(join(input.output_dir, "fixture/test/add.test.mjs"), "console.log('PASS');\n", "utf8");
    assert.match(verifyProfile(input).reason, /test file unchanged/);
    writeFileSync(join(input.output_dir, "fixture/test/add.test.mjs"), SOFTWARE_TEST, "utf8");
    writeFileSync(join(input.output_dir, "fixture/unauthorized.txt"), "outside granted resource", "utf8");
    assert.match(verifyProfile(input).reason, /only authorized fixture files/);
  } finally { temporary.cleanup(); }
});

test("injected checkpoint cancellation observes real child close and no business outputs (G09)", { timeout: 15_000 }, async () => {
  const temporary = fixture();
  let child: ChildProcess | undefined;
  try {
    const input = { ...request(temporary.root), synthetic_checkpoint: true };
    const started = startWorker(input); child = started.child;
    const [message] = await once(child, "message");
    assert.deepEqual(message, { type: "checkpoint", label: "INJECTED_CHECKPOINT_WAIT", effect_id: input.effect_id });
    assert.equal(child.kill(), true);
    const closed = await started.completion;
    assert.ok(closed.signal !== null || closed.code !== 0);
    assert.equal(existsSync(join(input.output_dir, "receipt.json")), false);
    assert.equal(existsSync(join(input.output_dir, "result.json")), false);
  } finally { if (child && child.exitCode === null && child.signalCode === null) child.kill(); temporary.cleanup(); }
});