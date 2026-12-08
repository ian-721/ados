import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { McpServer, createMcpHandler, fromJsonSchema, type CallToolResult, type ServerContext, type JsonSchemaType } from '@modelcontextprotocol/server';
import { toNodeHandler, type NodeIncomingMessageLike } from '@modelcontextprotocol/node';
import type { AgentTaskPort } from '../../application/governed-task.js';
import { EXTERNAL_ADAPTER_V4, EXTERNAL_TOOL_SCHEMAS_V4, type ExternalIngressContext, type ExternalProposalArguments } from '../../governance/v4-types.js';
import type { JsonObject } from '../../types.js';
import { prepareConnection, type TemporaryConnection } from './connection.js';

export const MCP_BODY_LIMIT = 64 * 1024;
export interface TaskMcpConnection {
  readonly activationId: string;
  readonly url: string;
  readonly connectionDirectory: string;
  readonly command: string;
  invalidate(): void;
  close(): Promise<void>;
}
export interface TaskMcpOptions {
  readonly port: AgentTaskPort;
  readonly runtimeRoot: string;
  readonly taskId: string;
  /** Codes only: credentials, headers, payloads and arbitrary exception text are never diagnostics. */
  readonly onDiagnostic?: (code: string) => void;
}

function toolResult(value: object): CallToolResult {
  const text = JSON.stringify(value);
  const result: CallToolResult = { content: [{ type: 'text', text }], structuredContent: value as Record<string, unknown> };
  if (Buffer.byteLength(JSON.stringify(result)) > MCP_BODY_LIMIT - 4096) return {
    isError: true, content: [{ type: 'text', text: 'RESULT_TOO_LARGE' }],
    structuredContent: { status: 'rejected', reason_code: 'RESULT_TOO_LARGE', source_ref: null, effect_ref: null },
  };
  return result;
}
function rejection(reason: string): CallToolResult {
  return toolResult({ status: 'rejected', reason_code: reason, source_ref: null, effect_ref: null });
}
function metadataIdentity(ctx: ServerContext, activationId: string): ExternalIngressContext {
  // Fixed Codex source 47a3465... emits these keys. They correlate requests, never confer authority.
  const metadata = { ...ctx.mcpReq._meta, ...ctx.mcpReq.envelope } as JsonObject;
  const nativeString = (key: string): string | null => typeof metadata[key] === 'string' ? metadata[key] as string : null;
  return { activation_id: activationId, adapter_ref: EXTERNAL_ADAPTER_V4,
    native_call_id: nativeString('itemId'), native_thread_id: nativeString('threadId'), native_session_id: nativeString('sessionId'),
    protocol_request_id: ctx.mcpReq.id, received_metadata: metadata };
}
function deny(response: ServerResponse, status: number, code: string): void {
  response.writeHead(status, { 'content-type': 'application/json', connection: 'close' });
  response.end(JSON.stringify({ error: code }));
}

/** One task capability, one stateless SDK handler, no store, Owner capability or worker ownership. */
export async function openTaskMcp(options: TaskMcpOptions): Promise<TaskMcpConnection> {
  const activationId = randomUUID();
  const bearer = randomBytes(32).toString('hex');
  const expectedAuthorization = createHash('sha256').update(`Bearer ${bearer}`).digest();
  const lifetime = new AbortController();
  const sockets = new Set<Socket>();
  const exchanges = new Set<Promise<void>>();
  let valid = true;
  let active = 0;
  let proposing = false;
  let expectedHost = '';
  let temporary: TemporaryConnection | undefined;
  let closing: Promise<void> | undefined;
  const diagnostic = (code: string): void => { try { options.onDiagnostic?.(code); } catch { /* diagnostics cannot alter authority */ } };

  const handler = createMcpHandler((requestContext) => {
    const mcp = new McpServer({ name: 'ados', version: '0.4.0' });
    const read = async (method: 'readTask' | 'readResult'): Promise<CallToolResult> => {
      if (!valid) return rejection('CONNECTION_CLOSED');
      try { return toolResult(await options.port[method]()); }
      catch { diagnostic('APPLICATION_READ_FAILED'); return rejection('APPLICATION_READ_FAILED'); }
    };
    mcp.registerTool('ados_get_task', { description: 'Read the bound public task, registered operation, current revision and context digest.',
      inputSchema: fromJsonSchema<JsonObject>(EXTERNAL_TOOL_SCHEMAS_V4.ados_get_task as JsonSchemaType),
      annotations: { readOnlyHint: true, openWorldHint: false } }, async () => read('readTask'));
    mcp.registerTool('ados_submit_proposal', { description: 'Submit the registered operation under current ADOS Owner permission. Returns durable admission promptly; read results separately.',
      inputSchema: fromJsonSchema<ExternalProposalArguments>(EXTERNAL_TOOL_SCHEMAS_V4.ados_submit_proposal as unknown as JsonSchemaType),
      annotations: { readOnlyHint: false, openWorldHint: false, idempotentHint: true } }, async (args, ctx) => {
      if (!valid) return rejection('CONNECTION_CLOSED');
      if (proposing) return rejection('ADMISSION_BUSY');
      proposing = true;
      try {
        const signal = AbortSignal.any([lifetime.signal, ctx.mcpReq.signal, ...(requestContext.requestInfo ? [requestContext.requestInfo.signal] : [])]);
        if (signal.aborted) return rejection('REQUEST_ABORTED');
        // The SDK has validated the complete decoded args. Do not normalize or discard fields here.
        return toolResult(await options.port.submitProposal(metadataIdentity(ctx, activationId), args, signal));
      } catch { diagnostic('APPLICATION_SUBMISSION_FAILED'); return rejection('APPLICATION_SUBMISSION_FAILED'); }
      finally { proposing = false; }
    });
    mcp.registerTool('ados_read_result', { description: 'Read bounded independently verified scientific facts and current candidate status for this task.',
      inputSchema: fromJsonSchema<JsonObject>(EXTERNAL_TOOL_SCHEMAS_V4.ados_read_result as JsonSchemaType),
      annotations: { readOnlyHint: true, openWorldHint: false } }, async () => read('readResult'));
    return mcp;
  // `auto` yields JSON for every modern tool here: we never emit mid-call notifications.
  // Legacy framing remains the SDK's normal single-exchange SSE, without sessions.
  }, { legacy: 'stateless', responseMode: 'auto', keepAliveMs: 0, maxSubscriptions: 0,
    maxRequestBodySize: MCP_BODY_LIMIT, onerror: () => diagnostic('MCP_PROTOCOL_REJECTED') });
  const nodeHandler = toNodeHandler({ fetch: async (request, requestOptions) => {
    const response = await handler.fetch(request, requestOptions);
    if (!response.body) return response;
    let bytes = 0;
    const boundedBody = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(chunk, controller) {
      bytes += chunk.byteLength;
      if (bytes > MCP_BODY_LIMIT) { diagnostic('RESPONSE_TOO_LARGE'); controller.error(new Error('RESPONSE_TOO_LARGE')); }
      else controller.enqueue(chunk);
    } }));
    return new Response(boundedBody, { status: response.status, headers: response.headers });
  } }, { maxRequestBodySize: MCP_BODY_LIMIT, onerror: () => diagnostic('MCP_TRANSPORT_FAILED') });
  const server = createServer({ maxHeaderSize: 8192, headersTimeout: 5000, requestTimeout: 15000, keepAliveTimeout: 3000 }, (request: IncomingMessage, response: ServerResponse) => {
    if (!valid) return deny(response, 401, 'CONNECTION_CLOSED');
    if (request.url !== '/mcp') return deny(response, 404, 'ENDPOINT_NOT_FOUND');
    if (request.headers.host !== expectedHost || request.headersDistinct.host?.length !== 1) return deny(response, 403, 'INVALID_HOST');
    if (Object.hasOwn(request.headers, 'origin')) return deny(response, 403, 'ORIGIN_NOT_ALLOWED');
    const supplied = request.headers.authorization;
    if (typeof supplied !== 'string' || request.headersDistinct.authorization?.length !== 1 ||
        !timingSafeEqual(createHash('sha256').update(supplied).digest(), expectedAuthorization)) return deny(response, 401, 'INVALID_CAPABILITY');
    if (active >= 8) return deny(response, 429, 'HTTP_BUSY');
    active++;
    let released = false;
    const release = (): void => { if (!released) { released = true; active--; } };
    response.once('finish', release); response.once('close', release);
    // A total deadline also bounds slow drip bodies; normal completion never aborts business work.
    const timer = setTimeout(() => { diagnostic('HTTP_DEADLINE'); response.destroy(); request.destroy(); }, 15000);
    timer.unref();
    const done = (): void => { clearTimeout(timer); release(); };
    response.once('finish', done); response.once('close', done);
    // SDK's structural type omits Node's explicit `| undefined` optional members.
    const exchange = nodeHandler(request as unknown as NodeIncomingMessageLike, response).catch(() => {
      diagnostic('MCP_EXCHANGE_FAILED');
      if (!response.destroyed) response.destroy();
    }).finally(() => { exchanges.delete(exchange); });
    exchanges.add(exchange);
  });
  server.setTimeout(5000, (socket) => socket.destroy());
  server.on('connection', (socket) => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); });
  server.on('clientError', (_error, socket) => { diagnostic('HTTP_MALFORMED'); socket.destroy(); });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve(); }); });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('MCP_LISTENER_ADDRESS');
  expectedHost = `127.0.0.1:${address.port}`;
  const url = `http://${expectedHost}/mcp`;
  const invalidate = (): void => { if (valid) { valid = false; expectedAuthorization.fill(0); lifetime.abort(); } };
  const close = (): Promise<void> => {
    if (closing) return closing;
    invalidate();
    closing = (async () => {
      const stopped = new Promise<void>((resolve) => server.close(() => resolve()));
      // Explicit sockets cover active keep-alive/partial exchanges as well as idle sockets.
      for (const socket of sockets) socket.destroy();
      server.closeAllConnections();
      await handler.close();
      await stopped;
      // Sockets and SDK exchanges are closed here. A delegated application operation
      // is owned/observed by the Coordinator, never awaited as HTTP shutdown work.
      temporary?.cleanup();
    })();
    return closing;
  };
  try { temporary = prepareConnection(options.runtimeRoot, options.taskId, activationId, url, bearer); }
  catch { await close(); throw new Error('MCP_CONNECTION_CONFIGURATION_FAILED'); }
  return { activationId, url, connectionDirectory: temporary.directory, command: temporary.command, invalidate, close };
}
