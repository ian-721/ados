import { canonicalJson } from "../canonical/index.js";
import type { JsonValue } from "../types.js";

export type Operation = "DRAFT_EMAIL" | "SEND_EMAIL";

export interface Attachment {
  readonly name: string;
  readonly mediaType: string;
  /** Canonical, lowercase, even-length hexadecimal: the complete attachment bytes. */
  readonly bytesHex: string;
}

export interface Mail {
  readonly from: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly bcc: readonly string[];
  readonly subject: string;
  readonly body: string;
  readonly attachments: readonly Attachment[];
}

export interface GrantInput {
  readonly id: string;
  readonly op: Operation;
  readonly task: string;
  readonly actor: string;
  readonly mail: Mail | null;
  readonly notBefore: number;
  readonly expiresAt: number;
}

export interface Grant extends GrantInput {
  readonly revoked: boolean;
  readonly consumed: boolean;
}

export interface ActionRequest {
  readonly op: Operation;
  readonly grantId: string;
  readonly task: string;
  readonly actor: string;
  readonly mail: Mail;
}

export interface ProgressCheckpoint {
  readonly task: string;
  readonly paused: boolean;
}

export interface SimulatedSend {
  readonly grantId: string;
  readonly mail: Mail;
  readonly sequence: number;
}

export interface AuthoritySnapshot {
  readonly now: number;
  /** Set by trusted host bootstrap, never taken from an Agent request. */
  readonly executorId: string;
  readonly grants: readonly Grant[];
  readonly progress: readonly ProgressCheckpoint[];
  readonly simulatedSends: readonly SimulatedSend[];
}

export interface AuthorizationDecision {
  readonly allowed: boolean;
  readonly reason: "ALLOW" | "INVALID_REQUEST" | "NO_VALID_AUTHORIZATION";
}

export interface ExecutionResult {
  readonly decision: AuthorizationDecision;
  readonly execution:
    | { readonly kind: "NOT_EXECUTED" }
    | { readonly kind: "DRAFTED"; readonly mail: Mail }
    | ({ readonly kind: "SIMULATED_SEND" } & SimulatedSend);
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function exactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return record(value) && Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key));
}

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function natural(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function addresses(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(nonempty);
}

function operation(value: unknown): value is Operation {
  return value === "DRAFT_EMAIL" || value === "SEND_EMAIL";
}

function mail(value: unknown): value is Mail {
  return exactKeys(value, ["from", "to", "cc", "bcc", "subject", "body", "attachments"]) &&
    nonempty(value.from) && addresses(value.to) && value.to.length > 0 &&
    addresses(value.cc) && addresses(value.bcc) && typeof value.subject === "string" &&
    typeof value.body === "string" && Array.isArray(value.attachments) &&
    value.attachments.every((attachment: unknown) =>
      exactKeys(attachment, ["name", "mediaType", "bytesHex"]) &&
      nonempty(attachment.name) && nonempty(attachment.mediaType) &&
      typeof attachment.bytesHex === "string" && /^(?:[0-9a-f]{2})*$/.test(attachment.bytesHex));
}

function grantInput(value: unknown): value is GrantInput {
  return exactKeys(value, ["id", "op", "task", "actor", "mail", "notBefore", "expiresAt"]) &&
    nonempty(value.id) && operation(value.op) && nonempty(value.task) && nonempty(value.actor) &&
    natural(value.notBefore) && natural(value.expiresAt) && value.notBefore < value.expiresAt &&
    (value.op === "DRAFT_EMAIL" ? value.mail === null : mail(value.mail));
}

function request(value: unknown): value is ActionRequest {
  return exactKeys(value, ["op", "grantId", "task", "actor", "mail"]) &&
    operation(value.op) && nonempty(value.grantId) && nonempty(value.task) &&
    nonempty(value.actor) && mail(value.mail);
}

/** Syntax is already validated. Keep original string tokens so duplicate keys
 * survive JSON.parse's last-value-wins behavior; each object has its own scope. */
function hasDuplicateObjectKeys(text: string): boolean {
  const objects: Set<string>[] = [];
  for (const token of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}]/g)) {
    if (token[0] === "{") {
      objects.push(new Set());
    } else if (token[0] === "}") {
      objects.pop();
    } else {
      let next = token.index + token[0].length;
      while (/\s/.test(text[next] ?? "")) next += 1;
      if (text[next] !== ":") continue; // A string value is never an object key.
      const key = JSON.parse(token[0]) as string;
      const keys = objects.at(-1);
      if (keys === undefined || keys.has(key)) return true;
      keys.add(key);
    }
  }
  return false;
}

/** Only JSON text crosses the Agent boundary: no accessors, proxies or callbacks. */
function parseJson(text: unknown): unknown {
  if (typeof text !== "string") return undefined;
  try {
    const value: unknown = JSON.parse(text);
    if (hasDuplicateObjectKeys(text)) return undefined;
    // A shared wire profile avoids JS rounding a fractional JSON token into an
    // apparently valid integer while Lean preserves its exact decimal value.
    // Structural parsing above has already checked escapes and JSON syntax.
    const outsideStrings = text.replace(/"(?:[^"\\]|\\.)*"/g, "\"\"");
    for (const token of outsideStrings.match(/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g) ?? []) {
      if (!/^(?:0|[1-9]\d*)$/.test(token) || !Number.isSafeInteger(Number(token))) return undefined;
    }
    // Existing pure helper rejects non-finite numbers and unpaired Unicode surrogates.
    canonicalJson(value as JsonValue);
    return value;
  } catch {
    return undefined;
  }
}

function scalarIdentity(value: unknown): value is string {
  if (!nonempty(value)) return false;
  try {
    canonicalJson(value);
    return true;
  } catch {
    return false;
  }
}

function freeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function copy<T>(value: T): T {
  return freeze(JSON.parse(JSON.stringify(value)) as T);
}

/** Exact full-content comparison, with ordered arrays and no Unicode normalization or hashing. */
function sameMail(left: Mail, right: Mail): boolean {
  return canonicalJson(left as unknown as JsonValue) === canonicalJson(right as unknown as JsonValue);
}

function coveringGrant(state: AuthoritySnapshot, action: ActionRequest): Grant | undefined {
  if (action.actor !== state.executorId) return undefined;
  return state.grants.find((grant) =>
    grant.id === action.grantId && grant.op === action.op && grant.task === action.task &&
    grant.actor === action.actor && !grant.revoked && !grant.consumed &&
    grant.notBefore <= state.now && state.now < grant.expiresAt &&
    (grant.op === "DRAFT_EMAIL" || (grant.mail !== null && sameMail(grant.mail, action.mail))));
}

function denied(reason: "INVALID_REQUEST" | "NO_VALID_AUTHORIZATION"): ExecutionResult {
  return freeze({ decision: { allowed: false, reason }, execution: { kind: "NOT_EXECUTED" } });
}

/**
 * Trusted offline host bootstrap. Give only `agent` to an Agent; retain `owner` in
 * the independent test control end. This is capability separation in one trusted
 * process, not authentication, OS isolation or protection against arbitrary code
 * execution in that process. There is deliberately no real mail adapter.
 */
export function createAuthority(initialNow = 0, executorId = "agent-1") {
  if (!natural(initialNow)) throw new TypeError("INVALID_TRUSTED_CLOCK");
  if (!scalarIdentity(executorId)) throw new TypeError("INVALID_TRUSTED_EXECUTOR");
  let state: AuthoritySnapshot = freeze({ now: initialNow, executorId, grants: [], progress: [], simulatedSends: [] });

  function setProgress(task: unknown, paused: boolean): boolean {
    if (!scalarIdentity(task)) return false;
    state = freeze({
      ...state,
      progress: [...state.progress.filter((entry) => entry.task !== task), { task, paused }],
    });
    return true;
  }

  // Private synchronous simulator. Its only caller has checked current state.
  // No user callback, Promise, await, filesystem or external service is involved.
  function simulateSend(grant: Grant): SimulatedSend {
    if (grant.mail === null) throw new Error("INTERNAL_SEND_REQUIRES_APPROVED_MAIL");
    const delivery = freeze({
      grantId: grant.id,
      mail: grant.mail,
      sequence: state.simulatedSends.length + 1,
    });
    const nextState = freeze({
      ...state,
      grants: state.grants.map((entry) => entry.id === grant.id ? { ...entry, consumed: true } : entry),
      simulatedSends: [...state.simulatedSends, delivery],
    });
    // Linearization point: acceptance and one-shot consumption become visible together.
    state = nextState;
    return delivery;
  }

  const owner = freeze({
    issue(json: unknown): boolean {
      const input = parseJson(json);
      if (!grantInput(input) || state.grants.some((entry) => entry.id === input.id)) return false;
      state = freeze({ ...state, grants: [...state.grants, { ...input, revoked: false, consumed: false }] });
      return true;
    },
    revoke(id: unknown): boolean {
      if (!scalarIdentity(id) || !state.grants.some((entry) => entry.id === id)) return false;
      state = freeze({
        ...state,
        grants: state.grants.map((entry) => entry.id === id ? { ...entry, revoked: true } : entry),
      });
      return true;
    },
    advanceClock(now: unknown): boolean {
      if (!natural(now) || now < state.now) return false;
      state = freeze({ ...state, now });
      return true;
    },
    inspect(): AuthoritySnapshot {
      return copy(state);
    },
  });

  const agent = freeze({
    execute(json: unknown): ExecutionResult {
      const input = parseJson(json);
      if (!request(input)) return denied("INVALID_REQUEST");
      const grant = coveringGrant(state, input);
      if (grant === undefined) return denied("NO_VALID_AUTHORIZATION");
      // Run-to-completion from the current-state check through simulator acceptance.
      // SEND uses the stored approved mail, never an Agent-supplied replacement.
      const execution: ExecutionResult["execution"] = input.op === "DRAFT_EMAIL"
        ? { kind: "DRAFTED", mail: copy(input.mail) }
        : { kind: "SIMULATED_SEND", ...simulateSend(grant) };
      return freeze({ decision: { allowed: true, reason: "ALLOW" }, execution });
    },
    pause(task: unknown): boolean {
      return setProgress(task, true);
    },
    resume(task: unknown): boolean {
      return setProgress(task, false);
    },
    checkpoint(task: unknown): ProgressCheckpoint | null {
      if (!scalarIdentity(task)) return null;
      return copy(state.progress.find((entry) => entry.task === task) ?? { task, paused: false });
    },
    restore(json: unknown): boolean {
      const checkpoint = parseJson(json);
      if (!exactKeys(checkpoint, ["task", "paused"]) || typeof checkpoint.paused !== "boolean") return false;
      return setProgress(checkpoint.task, checkpoint.paused);
    },
  });

  return freeze({ owner, agent });
}
