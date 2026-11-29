import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { SOFTWARE_BEFORE, SOFTWARE_TEST, SOFTWARE_PROFILE, parseWorkerRequest, withinOutput, type GovernanceWorkerRequest } from "./governance-profiles.js";

/** No inherited user credentials, NODE_OPTIONS, Git hooks, templates or global/system Git config. */
export function localProcessEnvironment(): NodeJS.ProcessEnv {
  const result: NodeJS.ProcessEnv = {};
  for (const name of ["PATH", "Path", "SystemRoot", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "TMPDIR"]) {
    if (process.env[name] !== undefined) result[name] = process.env[name];
  }
  return result;
}

export function isolatedGit(fixture: string, args: readonly string[]): string {
  const env = {
    ...localProcessEnvironment(),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
    GIT_CONFIG_SYSTEM: process.platform === "win32" ? "NUL" : "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
    GIT_OPTIONAL_LOCKS: "0",
  };
  const command = spawnSync("git", [
    "-c", `core.hooksPath=${join(fixture, ".git", "disabled-hooks")}`,
    "-c", "core.autocrlf=false", "-c", "core.fsmonitor=false", "-c", "commit.gpgsign=false",
    "-c", "user.name=ADOS Synthetic Fixture", "-c", "user.email=synthetic@fixture.invalid",
    ...args,
  ], { cwd: fixture, env, shell: false, encoding: "utf8", windowsHide: true, timeout: 15_000, maxBuffer: 1024 * 1024 });
  if (command.error || command.status !== 0) throw new Error(`VERIFICATION_FAILED:isolated git:${command.error?.message ?? command.stderr.trim()}`);
  return command.stdout;
}

/** Trusted Coordinator calls this ONLY after the first approved admission. Never called by planning. */
export function setupProfile(request: GovernanceWorkerRequest): void {
  const validated = parseWorkerRequest(JSON.stringify(request));
  if (validated.profile_id !== SOFTWARE_PROFILE) return;
  const fixture = withinOutput(request.output_dir, "fixture");
  if (existsSync(fixture)) {
    if (!existsSync(join(fixture, ".git"))) throw new Error("EFFECT_UNKNOWN:incomplete software setup");
    if (isolatedGit(fixture, ["remote"]).trim() !== "" || isolatedGit(fixture, ["show", "HEAD:src/add.mjs"]) !== SOFTWARE_BEFORE || readFileSync(join(fixture, "test/add.test.mjs"), "utf8") !== SOFTWARE_TEST) throw new Error("SCOPE_MISMATCH:software fixture binding changed");
    return;
  }
  mkdirSync(fixture, { recursive: true });
  for (const [name, contents] of [["src/add.mjs", SOFTWARE_BEFORE], ["test/add.test.mjs", SOFTWARE_TEST]] as const) {
    const path = withinOutput(request.output_dir, `fixture/${name}`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents, { encoding: "utf8", flag: "wx" });
  }
  isolatedGit(fixture, ["init", "--template=", "--initial-branch=fixture-baseline"]);
  isolatedGit(fixture, ["add", "--", "src/add.mjs", "test/add.test.mjs"]);
  isolatedGit(fixture, ["commit", "--no-gpg-sign", "-m", "Synthetic disposable subtraction-bug baseline"]);
  if (isolatedGit(fixture, ["remote"]).trim() !== "" || isolatedGit(fixture, ["status", "--porcelain=v1"]).trim() !== "") throw new Error("VERIFICATION_FAILED:fixture initialization");
}

export function softwareFixtureFiles(fixture: string): string[] {
  const files: string[] = [];
  function visit(path: string): void {
    for (const item of readdirSync(path, { withFileTypes: true })) {
      if (path === fixture && item.name === ".git") continue;
      if (item.isSymbolicLink()) throw new Error("SCOPE_MISMATCH:fixture symlink");
      const next = join(path, item.name);
      if (item.isDirectory()) visit(next);
      else files.push(resolve(next).slice(resolve(fixture).length + 1).replace(/\\/g, "/"));
    }
  }
  visit(fixture);
  return files.sort();
}