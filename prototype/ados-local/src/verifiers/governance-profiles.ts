import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { sha256Text } from "../canonical/index.js";
import { parseStrictJson } from "../authority/wire.js";
import {
  SIGNAL_PROFILE, SIGNAL_METHOD, SIGNAL_CSV, SOFTWARE_BEFORE, SOFTWARE_AFTER, SOFTWARE_TEST,
  parseWorkerRequest, exactObject, withinOutput, artifactIdentity,
  type GovernanceWorkerRequest, type GovernanceArtifact, type SignalResult, type SignalPoint,
} from "../profiles/governance-profiles.js";
import { isolatedGit, localProcessEnvironment, softwareFixtureFiles } from "../profiles/governance-software.js";
import { renderSignalSvg, renderSignalHtml } from "../profiles/governance-renderer.js";

export interface GovernanceVerification {
  readonly status: "PASS" | "FAIL" | "UNKNOWN";
  readonly reason: string;
  readonly artifacts: readonly GovernanceArtifact[];
  readonly summary: Record<string, string | number | boolean>;
}

function writeVerificationArtifact(path: string, contents: string): void {
  if (existsSync(path) && readFileSync(path, "utf8") === contents) return;
  const temporary = `${path}.tmp-verifier`;
  writeFileSync(temporary, contents, { encoding: "utf8", flag: "wx" });
  renameSync(temporary, path);
}

function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Error(`VERIFICATION_FAILED:${reason}`);
}
function near(left: number, right: number): boolean { return Number.isFinite(left) && Number.isFinite(right) && Math.abs(left - right) <= 1e-10; }

/** Separate oracle: normal equations and actual residuals, never the worker's fitting function. */
function verifySignal(request: GovernanceWorkerRequest): Record<string, string | number | boolean> {
  const bytes = readFileSync(request.input_path!);
  check(sha256Text(bytes) === request.input_digest && sha256Text(bytes) === sha256Text(SIGNAL_CSV), "actual input version");
  const lines = bytes.toString("utf8").split("\n");
  check(lines.shift() === "sample,x,y" && lines.pop() === "" && lines.length === 10, "oracle CSV shape");
  const points: SignalPoint[] = lines.map(line => {
    const fields = line.split(",");
    check(fields.length === 3 && (fields[0] === "A" || fields[0] === "B"), "oracle sample");
    const x = Number(fields[1]), y = Number(fields[2]);
    check(Number.isFinite(x) && Number.isFinite(y), "oracle finite input");
    return { sample: fields[0], x, y };
  });
  const rows = points.filter(row => row.sample === request.resource);
  check(rows.length === 5, "oracle observation count");
  const value = exactObject(parseStrictJson(readFileSync(withinOutput(request.output_dir, "result.json"), "utf8")), ["schema_version", "synthetic_data", "effect_id", "attempt", "input_digest", "method", "sample", "n", "a", "b", "SSE"]);
  check(value.schema_version === "governance-signal-result/v0.1" && value.synthetic_data === true && value.effect_id === request.effect_id && value.attempt === request.attempt && value.input_digest === request.input_digest && value.method === SIGNAL_METHOD && value.sample === request.resource, "result binding");
  check(value.n === rows.length && [value.a, value.b, value.SSE].every(number => typeof number === "number" && Number.isFinite(number)), "finite result values and count");
  const result = value as unknown as SignalResult;
  let sumX = 0, sumY = 0, sumXX = 0, sumXY = 0, residualSum = 0, weightedResidualSum = 0, squaredError = 0;
  for (const row of rows) {
    sumX += row.x; sumY += row.y; sumXX += row.x * row.x; sumXY += row.x * row.y;
    const residual = row.y - result.a * row.x - result.b;
    residualSum += residual; weightedResidualSum += row.x * residual; squaredError += residual * residual;
  }
  const determinant = rows.length * sumXX - sumX * sumX;
  check(determinant > 0, "oracle nondegenerate variance");
  check(near(result.a * determinant, rows.length * sumXY - sumX * sumY), "slope relation");
  check(near(rows.length * result.b + result.a * sumX, sumY), "intercept relation");
  check(near(residualSum, 0) && near(weightedResidualSum, 0) && near(result.SSE, squaredError), "residual relation");
  check(near(result.a, request.resource === "A" ? 2 : 3) && near(result.b, request.resource === "A" ? 1 : 2) && near(result.SSE, 0), "frozen fixture oracle");
  const svg = renderSignalSvg(result, points);
  check(readFileSync(withinOutput(request.output_dir, "chart.svg"), "utf8") === svg, "fixed SVG renderer output");
  check(readFileSync(withinOutput(request.output_dir, "result.html"), "utf8") === renderSignalHtml(result, svg), "fixed HTML renderer output");
  return { sample: result.sample, n: result.n, a: result.a, b: result.b, SSE: result.SSE, independent_oracle: "normal-equations-and-residuals/v1", synthetic_data: true };
}

function verifySoftware(request: GovernanceWorkerRequest, artifacts: GovernanceArtifact[]): Record<string, string | number | boolean> {
  const fixture = withinOutput(request.output_dir, "fixture");
  const target = withinOutput(request.output_dir, "fixture/src/add.mjs");
  const tests = withinOutput(request.output_dir, "fixture/test/add.test.mjs");
  check(JSON.stringify(softwareFixtureFiles(fixture)) === JSON.stringify(["src/add.mjs", "test/add.test.mjs"]), "only authorized fixture files exist");
  check(readFileSync(target, "utf8") === SOFTWARE_AFTER, "exact fixed patch");
  check(readFileSync(tests, "utf8") === SOFTWARE_TEST, "test file unchanged");
  check(isolatedGit(fixture, ["show", "HEAD:src/add.mjs"]) === SOFTWARE_BEFORE && isolatedGit(fixture, ["show", "HEAD:test/add.test.mjs"]) === SOFTWARE_TEST, "Git baseline bytes");
  check(sha256Text(SOFTWARE_BEFORE) === request.input_digest, "input baseline identity");
  check(isolatedGit(fixture, ["remote"]).trim() === "", "no Git remote");
  check(isolatedGit(fixture, ["ls-tree", "-r", "--name-only", "HEAD"]).trim() === "src/add.mjs\ntest/add.test.mjs", "baseline file scope");
  check(isolatedGit(fixture, ["diff", "--no-ext-diff", "--no-textconv", "--name-only", "HEAD", "--"]).trim() === "src/add.mjs", "only permitted path changed");
  check(sha256Text(readFileSync(tests)) === sha256Text(SOFTWARE_TEST), "independent test input identity");
  check(process.version === "v22.23.1", "pinned verifier Node");
  const execution = spawnSync(process.execPath, [tests], { cwd: fixture, env: localProcessEnvironment(), shell: false, encoding: "utf8", windowsHide: true, timeout: 10_000, maxBuffer: 1024 * 1024 });
  check(execution.error === undefined && execution.status === 0, "independent positive/negative/zero tests");
  check(readFileSync(tests, "utf8") === SOFTWARE_TEST && readFileSync(target, "utf8") === SOFTWARE_AFTER, "test execution leaves fixed files unchanged");
  const diff = isolatedGit(fixture, ["diff", "--no-ext-diff", "--no-textconv", "--binary", "HEAD", "--", "src/add.mjs"]);
  check(diff.includes("-  return a - b;") && diff.includes("+  return a + b;"), "actual diff contains fixed repair");
  const record = `${JSON.stringify({ schema_version: "governance-software-check/v0.1", effect_id: request.effect_id, attempt: request.attempt, verifier: "independent-node-tests/v1", status: "PASS", exit_code: execution.status, stdout: execution.stdout, stderr: execution.stderr, test_digest: sha256Text(SOFTWARE_TEST), candidate_digest: sha256Text(SOFTWARE_AFTER), baseline_commit: isolatedGit(fixture, ["rev-parse", "HEAD"]).trim() }, null, 2)}\n`;
  for (const [path, contents, kind] of [["verified.diff", diff, "software-diff"], ["verification.json", record, "software-test-record"]] as const) {
    writeVerificationArtifact(withinOutput(request.output_dir, path), contents);
    artifacts.push({ path, digest: sha256Text(contents), kind });
  }
  return { repaired_file: "src/add.mjs", independent_tests: 3, test_status: "PASS", patch: "a - b → a + b", model_generated: false };
}

/** A completion receipt is only a clue: every binding and actual file is independently checked. */
export function verifyProfile(request: GovernanceWorkerRequest): GovernanceVerification {
  const artifacts: GovernanceArtifact[] = [];
  try {
    parseWorkerRequest(JSON.stringify(request));
    const receiptPath = withinOutput(request.output_dir, "receipt.json");
    if (!existsSync(receiptPath)) return { status: "UNKNOWN", reason: "EFFECT_UNKNOWN:completion receipt missing; do not redispatch", artifacts, summary: {} };
    const receipt = exactObject(parseStrictJson(readFileSync(receiptPath, "utf8")), ["schema_version", "effect_id", "attempt", "profile_id", "input_digest", "method", "resource", "output_identity", "artifacts"]);
    check(receipt.schema_version === "governance-worker-receipt/v0.1" && receipt.effect_id === request.effect_id && receipt.attempt === request.attempt && receipt.profile_id === request.profile_id && receipt.input_digest === request.input_digest && receipt.method === request.method && receipt.resource === request.resource, "completion receipt identity");
    const expected = request.profile_id === SIGNAL_PROFILE ? [["result.json", "signal-json"], ["chart.svg", "signal-svg"], ["result.html", "signal-html"]] : [["fixture/src/add.mjs", "software-candidate"]];
    check(Array.isArray(receipt.artifacts) && receipt.artifacts.length === expected.length, "receipt artifact count");
    receipt.artifacts.forEach((entry: unknown, index: number) => {
      const artifact = exactObject(entry, ["path", "digest", "kind"]);
      const wanted = expected[index]!;
      check(artifact.path === wanted[0] && artifact.kind === wanted[1] && typeof artifact.digest === "string", "artifact identity/path allowlist");
      const digest = sha256Text(readFileSync(withinOutput(request.output_dir, artifact.path as string)));
      check(digest === artifact.digest, "actual artifact digest");
      artifacts.push({ path: artifact.path as string, digest, kind: artifact.kind as string });
    });
    check(receipt.output_identity === artifactIdentity(artifacts), "complete output identity");
    const allowedRootFiles = request.profile_id === SIGNAL_PROFILE
      ? ["chart.svg", "receipt.json", "result.html", "result.json"]
      : ["fixture", "receipt.json", "verification.json", "verified.diff"];
    check(readdirSync(request.output_dir).every(path => allowedRootFiles.includes(path)), "unexpected effect output");
    const summary = request.profile_id === SIGNAL_PROFILE ? verifySignal(request) : verifySoftware(request, artifacts);
    artifacts.push({ path: "receipt.json", digest: sha256Text(readFileSync(receiptPath)), kind: "worker-completion-receipt" });
    return { status: "PASS", reason: "independent verification passed", artifacts, summary };
  } catch (error) {
    return { status: "FAIL", reason: error instanceof Error ? error.message : "VERIFICATION_FAILED", artifacts: [], summary: {} };
  }
}