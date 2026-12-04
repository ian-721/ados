import { request as httpsRequest } from 'node:https';
import { request as httpRequest, type IncomingMessage, type ClientRequest } from 'node:http';
import { mkdirSync, openSync, writeFileSync, fsyncSync, closeSync, renameSync, existsSync, readFileSync, unlinkSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { sha256Text } from '../canonical/index.js';
import type { ModelCallLimits, PreparedProviderRequest, ProviderTransport, RecordedProviderResponse, TransportStatus } from './provider.js';
import { validateModelCallLimits, validateProviderEndpoint } from './validation.js';

function safeResponseHeaders(response: IncomingMessage): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const key of ['x-request-id', 'request-id', 'content-type']) {
    const value = response.headers[key];
    if (typeof value === 'string' && /^[\x20-\x7e]{1,256}$/.test(value)) headers[key] = value;
  }
  return headers;
}
/** One request only. Node http(s) never follows redirects; no SDK retry or decompression. */
export class HttpProviderTransport implements ProviderTransport {
  constructor(private readonly options: { allowLoopbackHttpForTests?: boolean } = {}) {}
  send(prepared: PreparedProviderRequest, limits: ModelCallLimits, options: { apiKey: string; signal?: AbortSignal }): Promise<RecordedProviderResponse> {
    validateModelCallLimits(limits);
    const url = validateProviderEndpoint(prepared.endpoint, this.options.allowLoopbackHttpForTests === true);
    if (prepared.method !== 'POST' || prepared.contentType !== 'application/json' || typeof prepared.body !== 'string' || sha256Text(prepared.body) !== prepared.bodyDigest) throw new Error('REQUEST_BYTES_MISMATCH');
    const body = Buffer.from(prepared.body, 'utf8');
    if (body.length > limits.maxRequestBytes) throw new Error('MODEL_REQUEST_TOO_LARGE');
    if (typeof options.apiKey !== 'string' || options.apiKey.length === 0 || /[\r\n]/.test(options.apiKey)) throw new Error('MODEL_CREDENTIAL_UNAVAILABLE');
    const startedAt = new Date().toISOString();
    return new Promise(resolveResponse => {
      let settled = false;
      let req: ClientRequest | undefined;
      let response: IncomingMessage | undefined;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      let receivedBytes = 0;
      let savedBytes = 0;
      const chunks: Buffer[] = [];
      let statusCode: number | null = null;
      let safeHeaders: Record<string, string> = {};
      const finish = (transportStatus: TransportStatus, complete = false): void => {
        if (settled) return;
        settled = true;
        if (timeout !== undefined) clearTimeout(timeout);
        options.signal?.removeEventListener('abort', abort);
        const result: RecordedProviderResponse = { statusCode, safeHeaders, body: Buffer.concat(chunks, savedBytes), complete, receivedBytes, transportStatus, startedAt, completedAt: new Date().toISOString() };
        if (!complete) { response?.destroy(); req?.destroy(); }
        resolveResponse(result);
      };
      const abort = (): void => finish('aborted');
      if (options.signal?.aborted) { finish('aborted'); return; }
      options.signal?.addEventListener('abort', abort, { once: true });
      timeout = setTimeout(() => finish('timeout'), limits.timeoutMs);
      try {
        const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
        req = send(url, { method: 'POST', headers: { 'content-type': prepared.contentType, 'content-length': String(body.byteLength), authorization: `Bearer ${options.apiKey}`, accept: 'application/json', 'accept-encoding': 'identity' }, maxHeaderSize: 16 * 1024, agent: false }, incoming => {
          response = incoming;
          statusCode = incoming.statusCode ?? null;
          safeHeaders = safeResponseHeaders(incoming);
          incoming.on('data', (chunk: Buffer | string) => {
            if (settled) return;
            const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            receivedBytes += bytes.byteLength;
            const keep = Math.min(bytes.byteLength, limits.maxResponseBytes - savedBytes);
            if (keep > 0) { chunks.push(Buffer.from(bytes.subarray(0, keep))); savedBytes += keep; }
            if (receivedBytes > limits.maxResponseBytes) finish('response_too_large');
          });
          incoming.on('end', () => finish(incoming.complete ? 'complete' : 'network_error', incoming.complete));
          incoming.on('aborted', () => finish('network_error'));
          incoming.on('error', () => finish('network_error'));
          incoming.on('close', () => { if (!incoming.complete) finish('network_error'); });
        });
        req.on('error', () => finish('network_error'));
        // All checks and the actual send stay in this synchronous turn. No network await precedes end().
        if (options.signal?.aborted || settled) { finish('aborted'); req.destroy(); return; }
        req.end(body);
      } catch { finish('network_error'); }
    });
  }
}

function writeEvidence(path: string, bytes: Uint8Array): void {
  if (existsSync(path)) {
    if (!lstatSync(path).isFile() || lstatSync(path).isSymbolicLink() || !readFileSync(path).equals(Buffer.from(bytes))) throw new Error('MODEL_EVIDENCE_COLLISION');
    return;
  }
  const temp = `${path}.${randomUUID()}.tmp`;
  const fd = openSync(temp, 'wx', 0o600);
  try { writeFileSync(fd, bytes); fsyncSync(fd); } finally { closeSync(fd); }
  try { renameSync(temp, path); } catch (error) { if (existsSync(temp)) unlinkSync(temp); throw error; }
}
export interface ModelBodyEvidence {
  bodyRef: string;
  bodyDigest: string | null;
  prefixDigest: string | null;
  byteLength: number;
  receivedBytes: number;
  complete: boolean;
}
function callDirectory(evidenceRoot: string, callId: string): string {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(callId)) throw new Error('INVALID_MODEL_CALL_ID');
  const directory = join(resolve(evidenceRoot), callId);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (!lstatSync(directory).isDirectory() || lstatSync(directory).isSymbolicLink()) throw new Error('MODEL_EVIDENCE_DIRECTORY_INVALID');
  return directory;
}
export function savePreparedRequest(evidenceRoot: string, callId: string, request: PreparedProviderRequest): ModelBodyEvidence {
  if (sha256Text(request.body) !== request.bodyDigest) throw new Error('REQUEST_BYTES_MISMATCH');
  const body = Buffer.from(request.body, 'utf8');
  const bodyRef = join(callDirectory(evidenceRoot, callId), 'request.body');
  writeEvidence(bodyRef, body);
  return { bodyRef, bodyDigest: sha256Text(body), prefixDigest: null, byteLength: body.length, receivedBytes: body.length, complete: true };
}
export function saveRecordedResponse(evidenceRoot: string, callId: string, response: RecordedProviderResponse): ModelBodyEvidence {
  if (response.body.length > 1024 * 1024 || response.receivedBytes < response.body.length || (response.complete && (response.transportStatus !== 'complete' || response.receivedBytes !== response.body.length))) throw new Error('INVALID_RESPONSE_EVIDENCE');
  const directory = callDirectory(evidenceRoot, callId);
  const bodyRef = join(directory, response.complete ? 'response.body' : 'response.partial');
  writeEvidence(bodyRef, response.body);
  const evidence: ModelBodyEvidence = { bodyRef, bodyDigest: response.complete ? sha256Text(response.body) : null, prefixDigest: response.complete ? null : sha256Text(response.body), byteLength: response.body.length, receivedBytes: response.receivedBytes, complete: response.complete };
  const metadata = { ...evidence, statusCode: response.statusCode, safeHeaders: response.safeHeaders, transportStatus: response.transportStatus, startedAt: response.startedAt, completedAt: response.completedAt };
  writeEvidence(join(directory, 'response.metadata.json'), Buffer.from(JSON.stringify(metadata, null, 2) + '\n', 'utf8'));
  return evidence;
}
