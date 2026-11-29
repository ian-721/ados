import { canonicalJson } from "../canonical/index.js";
import type { JsonValue } from "../types.js";
import { parseStrictJson, WireError } from "./wire.js";

export type GovernanceControlState = "OPEN" | "PAUSED" | "CANCELLED" | "ACCEPTED";
export interface GovernanceAction {
  readonly schema_version: "governance-action/v0.1";
  readonly delegation_id: string;
  readonly logical_key: string;
  readonly actor_id: string;
  readonly kind: string;
  readonly resource: string;
  readonly input_digest: string;
  readonly method: string;
  readonly params_digest: string;
}
export type GovernanceActionScope = Pick<GovernanceAction,
  "kind" | "resource" | "input_digest" | "method" | "params_digest">;
export interface GovernanceGrant {
  readonly grant_id: string;
  readonly issuer: string;
  readonly subject: string;
  readonly delegation_id: string;
  readonly not_before_ms: number;
  readonly expires_at_ms: number;
  readonly max_effects: number;
  readonly allowed_actions: readonly GovernanceActionScope[];
}
export interface GovernanceAuthorityState {
  readonly delegation_id: string;
  readonly revision: number;
  readonly control_state: GovernanceControlState;
  readonly subject: string;
  readonly grant: GovernanceGrant | null;
  /** Consumed plus reserved logical business effects; no implicit refund. */
  readonly consumed: number;
  readonly has_unknown: boolean;
}
export interface GovernanceAdmissionContext {
  readonly now_ms: number;
  readonly expected_revision: number;
  readonly clock_trusted: boolean;
}
export type GovernanceReason = "ALLOW" | "INVALID_INPUT" | "DUPLICATE_JSON_KEY" |
  "SUBJECT_MISMATCH" | "STALE_DECISION" | "AUTHORITY_CLOSED" | "SCOPE_MISMATCH" |
  "BUDGET_EXCEEDED" | "EFFECT_KEY_CONFLICT" | "EFFECT_UNKNOWN" | "CLOCK_UNTRUSTED" |
  "OWNER_CHANNEL_REQUIRED" | "UNSUPPORTED_CAPABILITY";
export interface GovernanceDecision {
  readonly decision: "ALLOW" | "NEEDS_DECISION" | "DENY" | "UNKNOWN_OR_UNSUPPORTED";
  readonly reason: GovernanceReason;
}
export interface GovernanceLogicalDecision extends GovernanceDecision {
  readonly status: "ADMITTED" | "EXISTING" | "REJECTED";
  readonly effect_id?: string;
}
export class GovernanceAuthorityError extends Error {
  constructor(readonly code: GovernanceReason) { super(code); this.name = "GovernanceAuthorityError"; }
}
const actionKeys = ["schema_version", "delegation_id", "logical_key", "actor_id", "kind",
  "resource", "input_digest", "method", "params_digest"] as const;
const scopeKeys = ["kind", "resource", "input_digest", "method", "params_digest"] as const;
function exactStrings(value: unknown, keys: readonly string[]): value is Record<string, string> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  return Object.keys(obj).length === keys.length && keys.every((key) =>
    Object.hasOwn(obj, key) && typeof obj[key] === "string" && obj[key].length > 0);
}
function natural(value: number): boolean { return Number.isSafeInteger(value) && value >= 0; }
export function parseGovernanceAction(raw: unknown): GovernanceAction {
  const value = parseStrictJson(raw);
  if (!exactStrings(value, actionKeys)) throw new WireError("INVALID_INPUT");
  if (value.schema_version !== "governance-action/v0.1") {
    throw new GovernanceAuthorityError("UNSUPPORTED_CAPABILITY");
  }
  return Object.freeze(value) as unknown as GovernanceAction;
}
export function governanceActionScope(action: GovernanceAction): GovernanceActionScope {
  return { kind: action.kind, resource: action.resource, input_digest: action.input_digest,
    method: action.method, params_digest: action.params_digest };
}
export function sameGovernanceAction(a: GovernanceAction, b: GovernanceAction): boolean {
  return actionKeys.every((key) => a[key] === b[key]);
}
export function sameGovernanceScope(a: GovernanceActionScope, b: GovernanceActionScope): boolean {
  return scopeKeys.every((key) => a[key] === b[key]);
}
function validState(s: GovernanceAuthorityState): boolean {
  if (!natural(s.revision) || !natural(s.consumed) || typeof s.has_unknown !== "boolean" ||
      !["OPEN", "PAUSED", "CANCELLED", "ACCEPTED"].includes(s.control_state)) return false;
  if (s.grant === null) return true;
  const g = s.grant;
  return natural(g.not_before_ms) && natural(g.expires_at_ms) && g.not_before_ms < g.expires_at_ms &&
    natural(g.max_effects) && Array.isArray(g.allowed_actions) &&
    g.allowed_actions.every((scope) => exactStrings(scope, scopeKeys));
}

/** Pure decision; the caller must re-read this state inside its admission transaction. */
export function evaluateAdmission(s: GovernanceAuthorityState, a: GovernanceAction,
  ctx: GovernanceAdmissionContext): GovernanceDecision {
  try {
    if (!exactStrings(a, actionKeys) || !validState(s) || !natural(ctx.expected_revision)) {
      return { decision: "DENY", reason: "INVALID_INPUT" };
    }
    canonicalJson(a as unknown as JsonValue);
    if (a.schema_version !== "governance-action/v0.1") {
      return { decision: "UNKNOWN_OR_UNSUPPORTED", reason: "UNSUPPORTED_CAPABILITY" };
    }
  } catch { return { decision: "DENY", reason: "INVALID_INPUT" }; }
  if (a.delegation_id !== s.delegation_id || a.actor_id !== s.subject) {
    return { decision: "DENY", reason: "SUBJECT_MISMATCH" };
  }
  if (ctx.expected_revision !== s.revision) return { decision: "DENY", reason: "STALE_DECISION" };
  if (s.control_state !== "OPEN") return { decision: "DENY", reason: "AUTHORITY_CLOSED" };
  if (!ctx.clock_trusted || !natural(ctx.now_ms)) {
    return { decision: "UNKNOWN_OR_UNSUPPORTED", reason: "CLOCK_UNTRUSTED" };
  }
  if (s.has_unknown) return { decision: "UNKNOWN_OR_UNSUPPORTED", reason: "EFFECT_UNKNOWN" };
  const g = s.grant;
  if (g === null) return { decision: "NEEDS_DECISION", reason: "OWNER_CHANNEL_REQUIRED" };
  if (g.subject !== s.subject || g.delegation_id !== s.delegation_id) {
    return { decision: "DENY", reason: "SUBJECT_MISMATCH" };
  }
  if (ctx.now_ms < g.not_before_ms || ctx.now_ms >= g.expires_at_ms) {
    return { decision: "NEEDS_DECISION", reason: "AUTHORITY_CLOSED" };
  }
  if (!g.allowed_actions.some((scope) => sameGovernanceScope(scope, a))) {
    return { decision: "DENY", reason: "SCOPE_MISMATCH" };
  }
  if (s.consumed >= g.max_effects) return { decision: "DENY", reason: "BUDGET_EXCEEDED" };
  return { decision: "ALLOW", reason: "ALLOW" };
}

/** EXISTING is recognition, never a fresh permission to dispatch. */
export function evaluateLogicalAdmission(s: GovernanceAuthorityState, a: GovernanceAction,
  ctx: GovernanceAdmissionContext, existing?: { readonly action: GovernanceAction; readonly effect_id: string }): GovernanceLogicalDecision {
  if (existing !== undefined) {
    if (sameGovernanceAction(existing.action, a) && a.delegation_id === s.delegation_id) {
      return { status: "EXISTING", decision: "ALLOW", reason: "ALLOW", effect_id: existing.effect_id };
    }
    return { status: "REJECTED", decision: "DENY", reason: "EFFECT_KEY_CONFLICT" };
  }
  const decision = evaluateAdmission(s, a, ctx);
  return { ...decision, status: decision.decision === "ALLOW" ? "ADMITTED" : "REJECTED" };
}

/** Restriction preserves validity times/subject/identity and only shrinks exact scopes. */
export function restrictAuthority<T extends GovernanceAuthorityState>(s: T, restriction: {
  readonly allowed_actions: readonly GovernanceActionScope[]; readonly max_effects: number;
}): T {
  if (s.control_state === "CANCELLED" || s.control_state === "ACCEPTED") {
    throw new GovernanceAuthorityError("AUTHORITY_CLOSED");
  }
  const g = s.grant;
  if (g === null) throw new GovernanceAuthorityError("OWNER_CHANNEL_REQUIRED");
  if (!natural(restriction.max_effects) || restriction.max_effects > g.max_effects ||
      !restriction.allowed_actions.every((scope) => exactStrings(scope, scopeKeys) &&
        g.allowed_actions.some((old) => sameGovernanceScope(old, scope)))) {
    throw new GovernanceAuthorityError("SCOPE_MISMATCH");
  }
  return { ...s, revision: s.revision + 1, grant: { ...g,
    allowed_actions: restriction.allowed_actions.map((scope) => ({ ...scope })),
    max_effects: restriction.max_effects } };
}
export function resumeAuthority<T extends GovernanceAuthorityState>(s: T): T {
  if (s.control_state === "CANCELLED" || s.control_state === "ACCEPTED") {
    throw new GovernanceAuthorityError("AUTHORITY_CLOSED");
  }
  if (s.control_state === "OPEN") return s;
  return { ...s, revision: s.revision + 1, control_state: "OPEN" };
}
