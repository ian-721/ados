import { canonicalJson } from "../canonical/index.js";
import type { JsonValue } from "../types.js";

export class WireError extends Error {
  constructor(readonly code: "INVALID_INPUT" | "DUPLICATE_JSON_KEY") {
    super(code);
    this.name = "WireError";
  }
}

/** Syntax is validated first. Track decoded keys independently in each object. */
function hasDuplicateObjectKeys(text: string): boolean {
  const objects: Set<string>[] = [];
  for (const token of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}]/g)) {
    if (token[0] === "{") objects.push(new Set());
    else if (token[0] === "}") objects.pop();
    else {
      let next = token.index + token[0].length;
      while (/\s/.test(text[next] ?? "")) next += 1;
      if (text[next] !== ":") continue;
      const key = JSON.parse(token[0]) as string;
      const keys = objects.at(-1);
      if (keys === undefined || keys.has(key)) return true;
      keys.add(key);
    }
  }
  return false;
}

/** Common JSON/Unicode policy. Domain schemas still decide keys and number ranges.
 * Legacy mail opts into its original unsigned canonical safe-integer policy. */
export function parseStrictJson(text: unknown, options: { integerOnly?: boolean } = {}): unknown {
  if (typeof text !== "string") throw new WireError("INVALID_INPUT");
  try {
    const value: unknown = JSON.parse(text);
    if (hasDuplicateObjectKeys(text)) throw new WireError("DUPLICATE_JSON_KEY");
    if (options.integerOnly === true) {
      const outsideStrings = text.replace(/"(?:[^"\\]|\\.)*"/g, '""');
      for (const token of outsideStrings.match(/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g) ?? []) {
        if (!/^(?:0|[1-9]\d*)$/.test(token) || !Number.isSafeInteger(Number(token))) {
          throw new WireError("INVALID_INPUT");
        }
      }
    }
    canonicalJson(value as JsonValue);
    return value;
  } catch (error) {
    if (error instanceof WireError) throw error;
    throw new WireError("INVALID_INPUT");
  }
}
