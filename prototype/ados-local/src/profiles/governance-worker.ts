import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256Text } from "../canonical/index.js";
import {
  SIGNAL_PROFILE, SIGNAL_METHOD, SOFTWARE_BEFORE, SOFTWARE_AFTER,
  parseSignalCsv, parseWorkerRequest, withinOutput, artifactIdentity,
  type GovernanceWorkerRequest, type GovernanceArtifact, type GovernanceWorkerReceipt,
  type SignalResult,
} from "./governance-profiles.js";

import { renderSignalHtml, renderSignalSvg } from "./governance-renderer.js";

function atomicWrite(request: GovernanceWorkerRequest, relativePath: string, content: string, replace = false): void {
  const path = withinOutput(request.output_dir, relativePath);
  if (!replace && existsSync(path)) throw new Error("EFFECT_UNKNOWN:refusing to overwrite an existing effect output");
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${request.attempt}`;
  writeFileSync(temporary, content, { encoding: "utf8", flag: "wx" });
  renameSync(temporary, path);
}

async function checkpoint(request: GovernanceWorkerRequest): Promise<void> {
  if (!request.synthetic_checkpoint) return;
  if (!process.send) throw new Error("INVALID_INPUT:synthetic checkpoint requires test-host IPC");
  await new Promise<void>((resolve, reject) => {
    const onDisconnect = (): void => reject(new Error("EFFECT_UNKNOWN:test host disconnected at checkpoint"));
    process.once("disconnect", onDisconnect);
    process.on("message", function release(message: unknown): void {
      if (message !== null && typeof message === "object" && Object.keys(message).length === 1 && (message as { type?: unknown }).type === "release_checkpoint") {
        process.off("message", release);
        process.off("disconnect", onDisconnect);
        resolve();
      }
    });
    process.send!({ type: "checkpoint", label: "INJECTED_CHECKPOINT_WAIT", effect_id: request.effect_id });
  });
}

export async function executeFixedWorker(request: GovernanceWorkerRequest): Promise<void> {
  const validated = parseWorkerRequest(JSON.stringify(request));
  if (existsSync(withinOutput(validated.output_dir, "receipt.json"))) throw new Error("EFFECT_UNKNOWN:existing receipt is for reconciliation, not redispatch");
  const artifacts: GovernanceArtifact[] = [];
  const writeArtifact = (path: string, contents: string, kind: string, replace = false): void => {
    atomicWrite(validated, path, contents, replace);
    artifacts.push({ path, digest: sha256Text(contents), kind });
  };
  if (validated.profile_id === SIGNAL_PROFILE) {
    const bytes = readFileSync(validated.input_path!);
    if (sha256Text(bytes) !== validated.input_digest) throw new Error("SCOPE_MISMATCH:input changed before worker read");
    const points = parseSignalCsv(bytes.toString("utf8"));
    const group = points.filter(point => point.sample === validated.resource);
    await checkpoint(validated);
    const n = group.length;
    const mx = group.reduce((sum, point) => sum + point.x, 0) / n;
    const my = group.reduce((sum, point) => sum + point.y, 0) / n;
    const a = group.reduce((sum, point) => sum + (point.x - mx) * (point.y - my), 0) / group.reduce((sum, point) => sum + (point.x - mx) ** 2, 0);
    const b = my - a * mx;
    const SSE = group.reduce((sum, point) => sum + (point.y - (a * point.x + b)) ** 2, 0);
    if (![a, b, SSE].every(Number.isFinite)) throw new Error("INVALID_INPUT:nonfinite fit");
    const result: SignalResult = { schema_version: "governance-signal-result/v0.1", synthetic_data: true, effect_id: validated.effect_id, attempt: validated.attempt, input_digest: validated.input_digest, method: SIGNAL_METHOD, sample: validated.resource as "A" | "B", n, a, b, SSE };
    const svg = renderSignalSvg(result, points);
    writeArtifact("result.json", `${JSON.stringify(result, null, 2)}\n`, "signal-json");
    writeArtifact("chart.svg", svg, "signal-svg");
    writeArtifact("result.html", renderSignalHtml(result, svg), "signal-html");
  } else {
    const target = withinOutput(validated.output_dir, "fixture/src/add.mjs");
    if (readFileSync(target, "utf8") !== SOFTWARE_BEFORE) throw new Error("SCOPE_MISMATCH:software input changed");
    await checkpoint(validated);
    writeArtifact("fixture/src/add.mjs", SOFTWARE_AFTER, "software-candidate", true);
  }
  const receipt: GovernanceWorkerReceipt = {
    schema_version: "governance-worker-receipt/v0.1", effect_id: validated.effect_id, attempt: validated.attempt,
    profile_id: validated.profile_id, input_digest: validated.input_digest, method: validated.method,
    resource: validated.resource, output_identity: artifactIdentity(artifacts), artifacts,
  };
  atomicWrite(validated, "receipt.json", `${JSON.stringify(receipt, null, 2)}\n`);
  process.send?.({ type: "artifacts_written", effect_id: validated.effect_id });
}

// A fixed module entry; imported helpers do not dispatch a business effect.
const isEntry = process.argv[1] !== undefined && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
if (isEntry) {
  try {
    if (process.argv.length !== 3) throw new Error("INVALID_INPUT:one structured worker request required");
    await executeFixedWorker(parseWorkerRequest(process.argv[2]!));
    process.disconnect?.();
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN_WORKER_FAILURE";
    process.stderr.write(`${message.replace(/[\u0000-\u001f\u007f-\u009f]/g, character => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`)}\n`);
    process.exitCode = 1;
    process.disconnect?.();
  }
}