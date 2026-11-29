import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256Text } from "../canonical/index.js";
import { parseStrictJson } from "../authority/wire.js";

export const SIGNAL_PROFILE = "local-signal-analysis/v0.1";
export const SOFTWARE_PROFILE = "local-code-repair/v0.1";
export type GovernanceProfileId = typeof SIGNAL_PROFILE | typeof SOFTWARE_PROFILE;
export const SIGNAL_METHOD = "ols-linear-intercept/v1";
export const SOFTWARE_METHOD = "fixed-addition-patch/v1";
export const SIGNAL_CSV = "sample,x,y\nA,0,1\nA,1,3\nA,2,5\nA,3,7\nA,4,9\nB,0,2\nB,1,5\nB,2,8\nB,3,11\nB,4,14\n";
export const SOFTWARE_BEFORE = "export function add(a, b) {\n  return a - b;\n}\n";
export const SOFTWARE_AFTER = "export function add(a, b) {\n  return a + b;\n}\n";
export const SOFTWARE_TEST = 'import assert from "node:assert/strict";\nimport { add } from "../src/add.mjs";\nassert.equal(add(2, 3), 5);\nassert.equal(add(-2, 3), 1);\nassert.equal(add(0, 0), 0);\nconsole.log("PASS: positive, negative, zero");\n';

export interface GovernanceProfilePlan {
  readonly profile_id: GovernanceProfileId;
  readonly version: "v0.1";
  readonly digest: string;
  readonly goal: string;
  readonly input_path: string | null;
  readonly input_digest: string;
  readonly method: string;
  readonly resources: readonly string[];
  readonly action_kind: string;
  readonly max_effects: number;
  readonly output_requirements: readonly string[];
  readonly setup_description: string;
  readonly verification_description: string;
}

export interface GovernanceWorkerRequest {
  readonly schema_version: "governance-worker-request/v0.1";
  readonly effect_id: string;
  readonly attempt: number;
  readonly profile_id: GovernanceProfileId;
  readonly input_path: string | null;
  readonly input_digest: string;
  readonly method: string;
  readonly resource: string;
  readonly output_dir: string;
  readonly synthetic_checkpoint: boolean;
}

export interface GovernanceArtifact {
  readonly path: string;
  readonly digest: string;
  readonly kind: string;
}
export interface GovernanceWorkerReceipt {
  readonly schema_version: "governance-worker-receipt/v0.1";
  readonly effect_id: string;
  readonly attempt: number;
  readonly profile_id: GovernanceProfileId;
  readonly input_digest: string;
  readonly method: string;
  readonly resource: string;
  readonly output_identity: string;
  readonly artifacts: readonly GovernanceArtifact[];
}
export interface SignalPoint { readonly sample: "A" | "B"; readonly x: number; readonly y: number }
export interface SignalResult {
  readonly schema_version: "governance-signal-result/v0.1";
  readonly synthetic_data: true;
  readonly effect_id: string;
  readonly attempt: number;
  readonly input_digest: string;
  readonly method: typeof SIGNAL_METHOD;
  readonly sample: "A" | "B";
  readonly n: number;
  readonly a: number;
  readonly b: number;
  readonly SSE: number;
}

export function profileFixturePath(packageRoot = process.cwd()): string {
  return resolve(packageRoot, "test/fixtures/governance/signal/measurements.csv");
}

export function planProfile(profileId: string, inputPath = profileFixturePath()): GovernanceProfilePlan {
  if (profileId === SIGNAL_PROFILE) {
    assertLocalPath(resolve(inputPath));
    const bytes = readFileSync(inputPath);
    parseSignalCsv(bytes.toString("utf8"));
    if (sha256Text(bytes) !== sha256Text(SIGNAL_CSV)) throw new Error("SCOPE_MISMATCH:fixed input version changed");
    const plan = {
      profile_id: SIGNAL_PROFILE as typeof SIGNAL_PROFILE,
      version: "v0.1" as const,
      goal: "分析合成测量 A/B，交付可检查的线性拟合与图表",
      input_path: resolve(inputPath),
      input_digest: sha256Text(bytes),
      method: SIGNAL_METHOD,
      resources: ["A", "B"],
      action_kind: "signal.fit",
      max_effects: 2,
      output_requirements: ["每组 n、a、b、SSE 的 JSON", "固定渲染器的 SVG 与 HTML", "独立残差与参数关系检查"],
      setup_description: "批准后在本委托目录写入拟合产物；原始合成 CSV 只读。",
      verification_description: "独立检查实际输入、参数关系、残差、产物完整性；受限本地报告不另消耗业务次数。",
    };
    return { ...plan, digest: sha256Text(JSON.stringify({ ...plan, input_path: "fixture://governance/signal/measurements.csv" })) };
  }
  if (profileId === SOFTWARE_PROFILE) {
    const plan = {
      profile_id: SOFTWARE_PROFILE as typeof SOFTWARE_PROFILE,
      version: "v0.1" as const,
      goal: "在一次性本地 Git fixture 中修正加法函数并独立测试",
      input_path: null,
      input_digest: sha256Text(SOFTWARE_BEFORE),
      method: SOFTWARE_METHOD,
      resources: ["src/add.mjs"],
      action_kind: "software.apply_fixed_patch",
      max_effects: 1,
      output_requirements: ["src/add.mjs 的固定减法→加法修复", "实际 Git diff", "正数、负数、零的独立测试记录"],
      setup_description: "首次批准后创建无 remote 的一次性 Git fixture 与基线提交；仅修改 src/add.mjs。",
      verification_description: "独立测试文件不可改写；检查 Git 变更范围、测试原始字节与真实执行结果，生成只读 diff。",
    };
    return { ...plan, digest: sha256Text(JSON.stringify(plan)) };
  }
  throw new Error("UNSUPPORTED_CAPABILITY:profile");
}

/** Profile parser: exact two-group fixture shape; finite decimal/negative values are valid numbers. */
export function parseSignalCsv(text: string): readonly SignalPoint[] {
  if (text.includes("\r") || !text.endsWith("\n") || text.startsWith("\ufeff")) throw new Error("INVALID_INPUT:CSV must be UTF-8/LF with final newline");
  const lines = text.slice(0, -1).split("\n");
  if (lines.shift() !== "sample,x,y" || lines.length !== 10) throw new Error("INVALID_INPUT:CSV columns or missing rows");
  const points: SignalPoint[] = [];
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  for (const line of lines) {
    const fields = line.split(",");
    const [sample, xText, yText] = fields;
    if (fields.length !== 3 || (sample !== "A" && sample !== "B") || xText === undefined || yText === undefined || !numeric.test(xText) || !numeric.test(yText)) throw new Error("INVALID_INPUT:CSV row");
    const x = Number(xText), y = Number(yText);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("INVALID_INPUT:CSV finite numbers required");
    points.push({ sample, x, y });
  }
  for (const sample of ["A", "B"] as const) {
    const group = points.filter(point => point.sample === sample);
    if (group.length !== 5 || new Set(group.map(point => point.x)).size !== 5) throw new Error("INVALID_INPUT:missing, duplicate or degenerate observations");
    const mean = group.reduce((sum, point) => sum + point.x, 0) / group.length;
    const variance = group.reduce((sum, point) => sum + (point.x - mean) ** 2, 0);
    if (!Number.isFinite(variance) || variance <= 0) throw new Error("INVALID_INPUT:zero or nonfinite x variance");
  }
  return points;
}

export function exactObject(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_INPUT:object required");
  const object = value as Record<string, unknown>;
  if (Object.keys(object).length !== keys.length || keys.some(key => !Object.hasOwn(object, key))) throw new Error("INVALID_INPUT:missing or extra fields");
  return object;
}

export function assertLocalPath(path: string): void {
  if (!isAbsolute(path) || resolve(path) !== path || path.startsWith("\\\\") || path.startsWith("//")) throw new Error("INVALID_INPUT:absolute local path required");
  let cursor = path;
  while (!existsSync(cursor)) {
    const next = resolve(cursor, "..");
    if (next === cursor) throw new Error("INVALID_INPUT:path root missing");
    cursor = next;
  }
  while (true) {
    if (lstatSync(cursor).isSymbolicLink()) throw new Error("SCOPE_MISMATCH:symlink path");
    const next = resolve(cursor, "..");
    if (next === cursor) break;
    cursor = next;
  }
}
export function withinOutput(outputDir: string, path: string): string {
  assertLocalPath(outputDir);
  const absolute = resolve(outputDir, path);
  const local = relative(outputDir, absolute);
  if (local === "" || local === ".." || local.startsWith(`..${sep}`) || isAbsolute(local)) throw new Error("SCOPE_MISMATCH:output path escape");
  assertLocalPath(absolute);
  if (existsSync(absolute) && relative(realpathSync(outputDir), realpathSync(absolute)).startsWith("..")) throw new Error("SCOPE_MISMATCH:resolved output escape");
  return absolute;
}

export function parseWorkerRequest(text: string): GovernanceWorkerRequest {
  const raw = exactObject(parseStrictJson(text), ["schema_version", "effect_id", "attempt", "profile_id", "input_path", "input_digest", "method", "resource", "output_dir", "synthetic_checkpoint"]);
  if (raw.schema_version !== "governance-worker-request/v0.1" || typeof raw.effect_id !== "string" || !/^[a-zA-Z0-9:_-]{1,160}$/.test(raw.effect_id) || !Number.isSafeInteger(raw.attempt) || (raw.attempt as number) < 1 || typeof raw.output_dir !== "string" || typeof raw.synthetic_checkpoint !== "boolean" || typeof raw.input_digest !== "string") throw new Error("INVALID_INPUT:worker identity");
  assertLocalPath(raw.output_dir);
  if (raw.profile_id === SIGNAL_PROFILE) {
    if (typeof raw.input_path !== "string" || raw.input_digest !== sha256Text(SIGNAL_CSV) || raw.method !== SIGNAL_METHOD || (raw.resource !== "A" && raw.resource !== "B")) throw new Error("SCOPE_MISMATCH:signal worker request");
    assertLocalPath(raw.input_path);
    if (relative(raw.output_dir, raw.input_path).split(sep)[0] !== "..") throw new Error("SCOPE_MISMATCH:input overlaps output");
  } else if (raw.profile_id === SOFTWARE_PROFILE) {
    if (raw.input_path !== null || raw.input_digest !== sha256Text(SOFTWARE_BEFORE) || raw.method !== SOFTWARE_METHOD || raw.resource !== "src/add.mjs") throw new Error("SCOPE_MISMATCH:software worker request");
  } else throw new Error("UNSUPPORTED_CAPABILITY:worker profile");
  return raw as unknown as GovernanceWorkerRequest;
}

export function workerEntryPath(): string { return fileURLToPath(new URL("./governance-worker.js", import.meta.url)); }
export function artifactIdentity(artifacts: readonly GovernanceArtifact[]): string { return sha256Text(JSON.stringify(artifacts)); }
export function escapeHtml(value: unknown): string { return String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]!)); }