import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Writable } from 'node:stream';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { governanceConsoleSession } from '../src/governance/console.js';
import { readTaskList } from '../src/application/governed-task.js';
import type { TaskMcpConnection } from '../src/adapters/mcp/server.js';
import { testRuntime } from './governance-support.js';

// Isolated real-terminal exercise. Production argv/environment never enables this controller.
const runtimeRoot = testRuntime('phase3-terminal');
const evidenceRoot = resolve('.ados-local/phase3-evidence/terminal');
let transcript = '', protocolFailure: unknown;
const protocolResults: unknown[] = [], pending = new Set<Promise<void>>();
const output = new Writable({ write(chunk, _encoding, done) { transcript += chunk.toString(); process.stdout.write(chunk, done); } });
output.write('SYNTHETIC_CONTROL / SYNTHETIC_PROTOCOL · 隔离的真实终端与 SDK 演练；没有调用模型，不代表 Owner 批准、接受或真实 Codex 体验。\n');

async function exercise(connection: TaskMcpConnection): Promise<void> {
  const config = readFileSync(join(connection.connectionDirectory, '.codex/config.toml'), 'utf8');
  const authorization = /Authorization = '([^']+)'/.exec(config)?.[1];
  if (!authorization) throw new Error('TEST_CAPABILITY_MISSING');
  const client = new Client({ name: 'synthetic-terminal-fixture', version: '0.4' });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(connection.url), { requestInit: { headers: { Authorization: authorization } } }));
    const tools = await client.listTools();
    const task = (await client.callTool({ name: 'ados_get_task', arguments: {} })).structuredContent as Record<string, unknown>;
    const submission = await client.callTool({ name: 'ados_submit_proposal', arguments: {
      operation_ref: task.operation_ref, expected_revision: task.expected_revision, context_digest: task.context_digest,
      reason: 'SYNTHETIC_PROTOCOL: isolated terminal exercise using SDK; no native Codex session.',
    } });
    output.write('SYNTHETIC_PROTOCOL：实际 SDK 已读取任务并提交固定操作；等待独立检查，原终端可 pause/cancel。\n');
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const result = (await client.callTool({ name: 'ados_read_result', arguments: {} })).structuredContent as Record<string, unknown>;
      if (result.status === 'succeeded' || result.status === 'failed' || result.status === 'unknown' || result.status === 'rejected') {
        protocolResults.push({ tools: tools.tools.map(tool => tool.name), task, submission: submission.structuredContent, result });
        output.write(`SYNTHETIC_PROTOCOL：实际返回 ${String(result.status)}；按回车刷新并选择查看成果。此处未接受候选。\n`); return;
      }
      await new Promise(done => setTimeout(done, 100));
    }
    throw new Error('TEST_RESULT_TIMEOUT');
  } finally { await client.close(); }
}

try {
  await governanceConsoleSession({ input: process.stdin, output, runtimeRoot,
    testHost: { synthetic: true, onConnection: connection => {
      const run = exercise(connection).catch(error => { protocolFailure = error; output.write(`SYNTHETIC_PROTOCOL：测试停止 ${error instanceof Error ? error.message : 'unknown'}\n`); }).finally(() => pending.delete(run));
      pending.add(run);
    } } });
} finally {
  await Promise.allSettled([...pending]);
  mkdirSync(evidenceRoot, { recursive: true });
  writeFileSync(join(evidenceRoot, 'console-transcript.txt'), transcript);
  writeFileSync(join(evidenceRoot, 'records.json'), JSON.stringify({ control: 'SYNTHETIC_CONTROL', protocol: 'SYNTHETIC_PROTOCOL',
    real_codex: false, runtime_root: runtimeRoot, records: readTaskList(process.cwd(), runtimeRoot), protocol_results: protocolResults,
    protocol_failure: protocolFailure instanceof Error ? protocolFailure.message : null }, null, 2));
  process.stdout.write(`实际终端与协议证据：${evidenceRoot}\n`);
}
