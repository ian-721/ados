import { resolve } from 'node:path';
import { governanceConsoleSession } from '../src/governance/console.js';
import { GovernanceCoordinator, readGovernanceRecordStatus } from '../src/coordinator/governance.js';

// Isolated synthetic test process: stdin is real, and SIGINT exercises the same
// registered handler as Ctrl-C without Windows forcibly terminating a child.
const runtimeRoot = resolve(process.argv[2]!);
let releaseOpener!: () => void;
const opener = new Promise<void>(done => { releaseOpener = done; });
let current: GovernanceCoordinator | undefined, id: string | undefined, closeCalls = 0;
let openerReleased = false;
const send = (value: unknown): void => { process.send?.(value); };
process.on('message', message => {
  if (message === 'interrupt') { process.emit('SIGINT'); process.emit('SIGINT'); }
  if (message === 'release-opener') { openerReleased = true; releaseOpener(); }
  if (message === 'duplicate-close') void current!.close().then(() => send({ type: 'duplicate-closed', record: readGovernanceRecordStatus(process.cwd(), id!, runtimeRoot) }));
  if (message === 'finish') { process.disconnect(); process.stdin.destroy(); }
});
await governanceConsoleSession({ input: process.stdin, output: process.stdout, runtimeRoot,
  testHost: { synthetic: true, checkpoint: () => true,
    onCheckpoint: () => send({ type: 'checkpoint' }),
    onCoordinator: host => {
      current = host;
      const originalClose = host.close.bind(host);
      host.close = async () => {
        closeCalls++;
        await originalClose();
        if (id && closeCalls === 1) send({ type: 'closed', closeCalls, openerReleased, record: readGovernanceRecordStatus(process.cwd(), id, runtimeRoot) });
      };
    },
    openReport: async () => {
      id = current!.currentV2().delegation_id;
      send({ type: 'opener', record: current!.currentV2() });
      await opener;
    },
  } });
send({ type: 'session-ended', closeCalls });
