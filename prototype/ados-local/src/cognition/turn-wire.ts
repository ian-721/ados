import { parseStrictJson } from '../authority/wire.js';
import type { ModelTurn, TurnKind } from './provider.js';

export const MAX_MODEL_TEXT_BYTES = 16 * 1024;
function exact(value: unknown, keys: readonly string[]): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) throw new Error('INVALID_MODEL_TURN:fields');
}
function text(value: unknown, maximum: number): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0 || Buffer.byteLength(value, 'utf8') > maximum) throw new Error('INVALID_MODEL_TURN:text');
}
/** One strict host parser is used after every provider/output mode. No fence extraction. */
export function parseModelTurn(raw: string, turnKind?: TurnKind): ModelTurn {
  if (typeof raw !== 'string' || Buffer.byteLength(raw, 'utf8') > MAX_MODEL_TEXT_BYTES) throw new Error('INVALID_MODEL_TURN:16 KiB limit');
  const value = parseStrictJson(raw);
  if (value === null || typeof value !== 'object' || Array.isArray(value) || !Object.hasOwn(value, 'kind')) throw new Error('INVALID_MODEL_TURN:object');
  const kind = (value as Record<string, unknown>).kind;
  switch (kind) {
    case 'propose':
      exact(value, ['kind', 'operation_ref', 'reason']); text(value.operation_ref, 256); text(value.reason, 4096);
      if (turnKind === 'observation') throw new Error('INVALID_MODEL_TURN:wrong turn');
      break;
    case 'explain':
      exact(value, ['kind', 'fact_refs', 'text']); text(value.text, 12 * 1024);
      if (turnKind === 'proposal' || !Array.isArray(value.fact_refs) || value.fact_refs.length < 1 || value.fact_refs.length > 32) throw new Error('INVALID_MODEL_TURN:facts or turn');
      value.fact_refs.forEach(ref => text(ref, 256));
      if (new Set(value.fact_refs).size !== value.fact_refs.length) throw new Error('INVALID_MODEL_TURN:duplicate fact');
      break;
    case 'need_input': exact(value, ['kind', 'question']); text(value.question, 4096); break;
    case 'unsupported':
      if (turnKind === 'observation') throw new Error('INVALID_MODEL_TURN:wrong turn');
      exact(value, ['kind', 'reason']); text(value.reason, 4096); break;
    case 'stop': exact(value, ['kind', 'reason']); text(value.reason, 4096); break;
    default: throw new Error('INVALID_MODEL_TURN:kind');
  }
  return value as unknown as ModelTurn;
}

export function validateTurnReferences(turn: ModelTurn, turnKind: TurnKind, operationRefs: readonly string[], factRefs: readonly string[]): void {
  // Recheck exact shape even when a caller provides a plain object.
  parseModelTurn(JSON.stringify(turn), turnKind);
  if (turn.kind === 'propose' && !operationRefs.includes(turn.operation_ref)) throw new Error('UNSUPPORTED_CAPABILITY:model operation');
  if (turn.kind === 'explain' && turn.fact_refs.some(ref => !factRefs.includes(ref))) throw new Error('INVALID_MODEL_TURN:unknown fact reference');
}
