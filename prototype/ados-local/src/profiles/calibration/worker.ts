import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256Text } from '../../canonical/index.js';
import { artifactIdentity, withinOutput, type GovernanceArtifact } from '../governance-profiles.js';
import { CALIBRATION_ARTIFACTS, calibrationMetadataDigest, parseCalibrationWorkerRequest, validateBoundCalibrationInput, type CalibrationReceipt, type CalibrationWorkerRequest } from './index.js';
import { fitCalibration } from './fit.js';
import { renderCalibrationHtml, renderCalibrationResiduals, renderCalibrationSvg } from './renderer.js';

function writeNew(request: CalibrationWorkerRequest, name: string, contents: string): void {
  const path = withinOutput(request.output_dir, name);
  if (existsSync(path)) throw new Error('EFFECT_UNKNOWN:calibration output already exists; reconcile instead of rerun');
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${request.attempt}`;
  writeFileSync(temporary, contents, { encoding: 'utf8', flag: 'wx' });
  renameSync(temporary, path);
}
async function checkpoint(request: CalibrationWorkerRequest): Promise<void> {
  if (!request.synthetic_checkpoint) return;
  if (!process.send) throw new Error('INVALID_INPUT:calibration test checkpoint requires IPC');
  await new Promise<void>((resolvePromise, reject) => {
    const disconnect = (): void => reject(new Error('EFFECT_UNKNOWN:test host disconnected at checkpoint'));
    process.once('disconnect', disconnect);
    process.on('message', function release(message: unknown): void {
      if (message !== null && typeof message === 'object' && Object.keys(message).length === 1 && (message as { type?: unknown }).type === 'release_checkpoint') {
        process.off('message', release); process.off('disconnect', disconnect); resolvePromise();
      }
    });
    process.send!({ type: 'checkpoint', label: 'INJECTED_CHECKPOINT_WAIT', effect_id: request.effect_id });
  });
}
/** Only the governed dispatcher launches this fixed entry for an admitted effect. */
export async function executeCalibrationWorker(input: CalibrationWorkerRequest): Promise<void> {
  const request = parseCalibrationWorkerRequest(JSON.stringify(input));
  if (existsSync(withinOutput(request.output_dir, 'receipt.json'))) throw new Error('EFFECT_UNKNOWN:existing calibration receipt');
  const parsed = validateBoundCalibrationInput(request.input_path, request.input_digest, request.input_identity);
  await checkpoint(request);
  // Snapshot identity is rechecked immediately after any test-host wait.
  validateBoundCalibrationInput(request.input_path, request.input_digest, request.input_identity);
  const { analysis, residuals } = fitCalibration(request, parsed.points, parsed.summary);
  const contents = [JSON.stringify(analysis, null, 2) + '\n', renderCalibrationResiduals(residuals), renderCalibrationSvg(analysis, residuals, 'fit'), renderCalibrationSvg(analysis, residuals, 'residuals'), renderCalibrationHtml(analysis)];
  const artifacts: GovernanceArtifact[] = [];
  for (let i = 0; i < CALIBRATION_ARTIFACTS.length; i++) {
    const [path, kind] = CALIBRATION_ARTIFACTS[i]!, content = contents[i]!;
    writeNew(request, path, content); artifacts.push({ path, kind, digest: sha256Text(content) });
  }
  const receipt: CalibrationReceipt = { schema_version: 'calibration-worker-receipt/v0.3', effect_id: request.effect_id,
    attempt: request.attempt, profile_id: request.profile_id, input_digest: request.input_digest, input_identity: request.input_identity,
    metadata_digest: calibrationMetadataDigest(request.metadata), method: request.method, resource: request.resource,
    output_identity: artifactIdentity(artifacts), artifacts };
  writeNew(request, 'receipt.json', JSON.stringify(receipt, null, 2) + '\n');
  process.send?.({ type: 'artifacts_written', effect_id: request.effect_id });
}
const isEntry = process.argv[1] !== undefined && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
if (isEntry) {
  try {
    if (process.argv.length !== 3) throw new Error('INVALID_INPUT:one calibration worker request required');
    await executeCalibrationWorker(parseCalibrationWorkerRequest(process.argv[2]!)); process.disconnect?.();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNKNOWN_WORKER_FAILURE';
    process.stderr.write(message.replace(/[\u0000-\u001f\u007f-\u009f]/gu, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`) + '\n');
    process.exitCode = 1; process.disconnect?.();
  }
}
