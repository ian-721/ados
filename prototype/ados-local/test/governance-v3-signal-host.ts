import { resolve } from 'node:path';
import { governanceConsoleSession } from '../src/governance/console.js';
import { GovernanceCoordinator, readGovernanceRecordStatus } from '../src/coordinator/governance.js';
import { fakeServices } from './governance-v3-support.js';

// Real child-process stdin and the production console's registered SIGINT handler.
// The pending model transport is explicitly synthetic and never opens a socket.
if (!process.send || process.argv.length !== 3) throw new Error('ISOLATED_IPC_TEST_HOST_REQUIRED');
const runtimeRoot = resolve(process.argv[2]!);
let current: GovernanceCoordinator | undefined, taskId: string | undefined;
let closeCalls = 0, abortCount = 0;
const send = (value: unknown): void => { process.send?.(value); };
const fixture = fakeServices((_request, _count, signal) => new Promise(resolveResponse => {
  taskId = current!.currentV3().delegation_id;
  const startedAt = new Date().toISOString();
  const abort = (): void => {
    abortCount++;
    send({ type: 'transport-aborted', abortCount, sends: fixture.sent.length });
    resolveResponse({ statusCode: null, safeHeaders: {}, body: Buffer.alloc(0), complete: false, receivedBytes: 0,
      transportStatus: 'aborted', startedAt, completedAt: new Date().toISOString() });
  };
  if (!signal) throw new Error('MODEL_ABORT_SIGNAL_REQUIRED');
  signal.addEventListener('abort', abort, { once: true });
  if (signal.aborted) abort();
  send({ type: 'model-pending', sends: fixture.sent.length, record: current!.currentV3() });
}));
process.on('message', message => {
  if (message === 'interrupt') { process.emit('SIGINT'); process.emit('SIGINT'); }
  if (message === 'duplicate-close') void current!.close().then(() => send({ type: 'duplicate-closed', record: readGovernanceRecordStatus(process.cwd(), taskId!, runtimeRoot) }));
  if (message === 'finish') { process.disconnect(); process.stdin.destroy(); }
});
process.stdout.write('SYNTHETIC_CONTROL / SYNTHETIC MODEL TRANSPORT / NO API REQUEST\n');
await governanceConsoleSession({ input: process.stdin, output: process.stdout, runtimeRoot,
  testHost: { synthetic: true, modelServices: fixture.services, onCoordinator: host => {
    current = host;
    const originalClose = host.close.bind(host);
    host.close = async () => {
      closeCalls++;
      await originalClose();
      if (taskId && closeCalls === 1) send({ type: 'closed', closeCalls, abortCount, sends: fixture.sent.length,
        record: readGovernanceRecordStatus(process.cwd(), taskId, runtimeRoot) });
    };
  } },
});
send({ type: 'session-ended', closeCalls, abortCount, sends: fixture.sent.length });
