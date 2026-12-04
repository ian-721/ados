import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { governanceConsoleSession } from '../src/governance/console.js';
import { GovernanceCoordinator, readGovernanceRecordStatus } from '../src/coordinator/governance.js';
import { testRuntime } from './governance-support.js';

// Test-only real terminal exercise. Never wired into the production command line.
const runtimeRoot = testRuntime('experience-terminal');
const hosts: GovernanceCoordinator[] = [];
process.stdout.write('SYNTHETIC_CONTROL · 隔离 Windows 终端演练；不构成真实 Owner 批准或体验验收。\n');
await governanceConsoleSession({ input: process.stdin, output: process.stdout, runtimeRoot,
  testHost: { synthetic: true, onCoordinator: host => hosts.push(host),
    openReport: async () => { throw new Error('终端演练未请求浏览器打开；保留真实报告供本地检查'); } } });
const observer = new GovernanceCoordinator({ runtimeRoot, testHost: { synthetic: true } });
try {
  const records = observer.listRecords().map(record => readGovernanceRecordStatus(process.cwd(), record.delegation_id, runtimeRoot));
  const evidenceRoot = resolve('.ados-local/phase1-evidence/experience'); mkdirSync(evidenceRoot, { recursive: true });
  writeFileSync(join(evidenceRoot, 'terminal-records.json'), JSON.stringify({ control: 'SYNTHETIC_CONTROL', runtimeRoot, records }, null, 2));
  process.stdout.write(`终端演练记录：${evidenceRoot}\n`);
} finally { await observer.close(); }
