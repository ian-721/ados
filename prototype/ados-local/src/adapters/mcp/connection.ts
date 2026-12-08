import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, lstatSync, readFileSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';

export interface TemporaryConnection {
  readonly directory: string;
  readonly command: string;
  cleanup(): void;
}

/** This directory is new and private before a credential is written. No global configuration changes. */
export function prepareConnection(runtimeRoot: string, taskId: string, activationId: string, url: string, bearer: string): TemporaryConnection {
  const taskDirectory = createHash('sha256').update(taskId).digest('hex');
  const parent = resolve(runtimeRoot, 'connections', taskDirectory);
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  const directory = join(parent, activationId);
  mkdirSync(directory, { mode: 0o700 }); // exclusive activation; never overwrite an existing directory
  if (process.platform === 'win32') {
    const user = execFileSync('whoami.exe', [], { encoding: 'utf8', windowsHide: true }).trim();
    execFileSync('icacls.exe', [directory, '/inheritance:r', '/grant:r', `${user}:(OI)(CI)F`], { stdio: 'pipe', windowsHide: true });
  }
  const configDirectory = join(directory, '.codex');
  mkdirSync(configDirectory, { mode: 0o700 });
  const configPath = join(configDirectory, 'config.toml');
  // Values are host-generated UUID, loopback URL and hex secret, never user/model TOML.
  const content = `[mcp_servers.ados]\nurl = '${url}'\nhttp_headers = { Authorization = 'Bearer ${bearer}' }\nenabled_tools = ['ados_get_task', 'ados_submit_proposal', 'ados_read_result']\nrequired = true\nstartup_timeout_sec = 10\ntool_timeout_sec = 60\n`;
  writeFileSync(configPath, content, { flag: 'wx', mode: 0o600 });
  const identity = lstatSync(configPath);
  writeFileSync(join(directory, 'README.md'), '# ADOS public Norris calibration\n\nThis workspace connects native Codex to one Owner-approved public calibration task. Use ados_get_task, submit its registered operation through ados_submit_proposal, then read ados_read_result. The existing ADOS worker and independent verifier produce the scientific output. Explain those returned facts and their limits. Owner acceptance happens only in the ADOS console. No model/provider changes are needed. Keep the ADOS console open. The connection expires when it closes.\n', { flag: 'wx', mode: 0o600 });
  let cleaned = false;
  return { directory, command: `codex -C "${directory}"`, cleanup() {
    if (cleaned) return;
    cleaned = true;
    try {
      const current = lstatSync(configPath);
      if (current.isFile() && !current.isSymbolicLink() && current.dev === identity.dev && current.ino === identity.ino &&
          current.birthtimeMs === identity.birthtimeMs && readFileSync(configPath, 'utf8') === content) unlinkSync(configPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  } };
}
