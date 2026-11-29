import Governance
import Lean.Data.Json

open Lean Governance

namespace GovWire
def hexDigit (c : Char) : Option Nat :=
  if '0' ≤ c && c ≤ '9' then some (c.toNat - '0'.toNat)
  else if 'a' ≤ c && c ≤ 'f' then some (c.toNat - 'a'.toNat + 10)
  else if 'A' ≤ c && c ≤ 'F' then some (c.toNat - 'A'.toNat + 10)
  else none

def hex4 (a b c d : Char) : Option Nat := do
  return (← hexDigit a) * 4096 + (← hexDigit b) * 256 +
    (← hexDigit c) * 16 + (← hexDigit d)

/-- Lean's standard parser replaces lone surrogate escapes. Reject them before parsing,
    as the TypeScript canonical JSON boundary does. Escaped backslashes remain literal. -/
def scalarEscapes : List Char → Bool
  | '\\' :: 'u' :: a :: b :: c :: d :: rest =>
    match hex4 a b c d with
    | none => false
    | some n =>
      if 0xD800 ≤ n && n < 0xDC00 then
        match rest with
        | '\\' :: 'u' :: e :: f :: g :: h :: tail =>
          match hex4 e f g h with
          | some low => 0xDC00 ≤ low && low < 0xE000 && scalarEscapes tail
          | none => false
        | _ => false
      else if 0xDC00 ≤ n && n < 0xE000 then false
      else scalarEscapes rest
  | '\\' :: _ :: rest => scalarEscapes rest
  | _ :: rest => scalarEscapes rest
  | [] => true

def outsideNumber (c : Char) : Option Nat :=
  if c = '"' then some 1
  else if c = '0' then some 4
  else if '1' ≤ c && c ≤ '9' then some 3
  else if c = '-' || c = '+' || c = '.' then none
  else some 0

/-- Modes: outside, in string, escaped string character, nonzero number, zero. -/
def numberNext (mode : Nat) (c : Char) : Option Nat :=
  if mode = 1 then
    if c = '\\' then some 2 else if c = '"' then some 0 else some 1
  else if mode = 2 then some 1
  else if mode = 3 || mode = 4 then
    if '0' ≤ c && c ≤ '9' then if mode = 4 then none else some 3
    else if c = 'e' || c = 'E' || c = '.' || c = '+' || c = '-' then none
    else outsideNumber c
  else outsideNumber c

def canonicalNumbers : List Char → Nat → Bool
  | [], _ => true
  | c :: rest, mode =>
    match numberNext mode c with
    | none => false
    | some next => canonicalNumbers rest next

def parse (raw : String) : Except String Json :=
  if !scalarEscapes raw.toList then .error "non-scalar Unicode escape"
  else if !canonicalNumbers raw.toList 0 then .error "noncanonical integer token"
  else Json.parse raw

def exactKeys (j : Json) (keys : List String) : Except String Unit := do
  let o ← j.getObj?
  if o.foldl (fun n _ _ => n + 1) 0 != keys.length ||
      !o.all (fun k _ => keys.contains k) then throw "unexpected fields"

def text (j : Json) (nonempty : Bool := true) : Except String String := do
  let s ← j.getStr?
  if nonempty && s.isEmpty then throw "empty identifier"
  return s

def fieldText (j : Json) (key : String) (nonempty : Bool := true) : Except String String := do
  text (← j.getObjVal? key) nonempty

def safeNat (j : Json) : Except String Nat := do
  let number ← j.getNum?
  let divisor := 10 ^ number.exponent
  if number.mantissa < 0 || number.mantissa % divisor != 0 then throw "natural required"
  let n := (number.mantissa / divisor).toNat
  if n > 9007199254740991 then throw "unsafe integer"
  return n

def boolean (j : Json) : Except String Bool := j.getBool?
def fieldNat (j : Json) (key : String) : Except String Nat := do safeNat (← j.getObjVal? key)
def fieldBool (j : Json) (key : String) : Except String Bool := do boolean (← j.getObjVal? key)

def scope (j : Json) : Except String Scope := do
  exactKeys j ["kind", "resource", "input_digest", "method", "params_digest"]
  return ⟨← fieldText j "kind", ← fieldText j "resource", ← fieldText j "input_digest",
    ← fieldText j "method", ← fieldText j "params_digest"⟩

def scopes (j : Json) : Except String (List Scope) := do
  (← j.getArr?).toList.mapM scope

def action (j : Json) : Except String Action := do
  exactKeys j ["schema_version", "delegation_id", "logical_key", "actor_id", "kind",
    "resource", "input_digest", "method", "params_digest"]
  if (← fieldText j "schema_version") != "governance-action/v0.1" then throw "unsupported version"
  return ⟨← fieldText j "delegation_id", ← fieldText j "logical_key", ← fieldText j "actor_id",
    ⟨← fieldText j "kind", ← fieldText j "resource", ← fieldText j "input_digest",
      ← fieldText j "method", ← fieldText j "params_digest"⟩⟩

def grant (j : Json) : Except String Grant := do
  exactKeys j ["grant_id", "issuer", "subject", "delegation_id", "not_before_ms",
    "expires_at_ms", "max_effects", "allowed_actions"]
  return ⟨← fieldText j "grant_id", ← fieldText j "issuer", ← fieldText j "subject",
    ← fieldText j "delegation_id", ← fieldNat j "not_before_ms", ← fieldNat j "expires_at_ms",
    ← fieldNat j "max_effects", ← scopes (← j.getObjVal? "allowed_actions")⟩

def control (j : Json) : Except String Control := do
  match ← text j with
  | "OPEN" => return .open
  | "PAUSED" => return .paused
  | "CANCELLED" => return .cancelled
  | "ACCEPTED" => return .accepted
  | _ => throw "unsupported control"

def state (j : Json) : Except String State := do
  exactKeys j ["delegation_id", "revision", "control_state", "subject", "grant", "consumed", "has_unknown"]
  let g ← j.getObjVal? "grant"
  let parsed ← if g.isNull then pure none else some <$> grant g
  return ⟨← fieldText j "delegation_id", ← fieldNat j "revision",
    ← control (← j.getObjVal? "control_state"), ← fieldText j "subject", parsed,
    ← fieldNat j "consumed", ← fieldBool j "has_unknown", []⟩

def context (j : Json) : Except String Context := do
  exactKeys j ["now_ms", "expected_revision", "clock_trusted"]
  return ⟨← fieldNat j "now_ms", ← fieldNat j "expected_revision", ← fieldBool j "clock_trusted"⟩

def statusText : Status → String
  | .admitted => "ADMITTED"
  | .existing => "EXISTING"
  | .rejected => "REJECTED"
def controlText : Control → String
  | .open => "OPEN"
  | .paused => "PAUSED"
  | .cancelled => "CANCELLED"
  | .accepted => "ACCEPTED"

def snapshot (s : State) (status : String) : Json :=
  Json.mkObj [("status", .str status), ("consumed", toJson s.consumed),
    ("revision", toJson s.revision), ("control_state", .str (controlText s.control)),
    ("quota", match s.grant with | none => .null | some g => toJson g.maxEffects),
    ("scopes", toJson (s.grant.toList.flatMap fun g => g.scopes.map fun p =>
      [p.kind, p.resource, p.inputDigest, p.method, p.paramsDigest])),
    ("effects", toJson (s.effects.map fun e => [e.action.logicalKey, e.id]))]

def evalStep (s : State) (c : Context) (j : Json) : Except String (State × Context × String) := do
  match ← fieldText j "kind" with
  | "request" | "requestRaw" =>
    let parsed ← if (← fieldText j "kind") = "requestRaw" then
      pure (parse (← fieldText j "json" false) >>= action)
      else pure (action (← j.getObjVal? "action"))
    match parsed with
    | .error _ => return (s, c, "REJECTED")
    | .ok a =>
      let r := admit s a c ("effect-" ++ a.logicalKey)
      return (r.state, c, statusText r.status)
  | "pause" =>
    let next := if s.control = .open then { s with control := .paused, revision := s.revision + 1 } else s
    return (next, { c with expectedRevision := next.revision }, "CONTROL")
  | "cancel" =>
    let next := if s.control = .accepted ∨ s.control = .cancelled then s
      else { s with control := .cancelled, revision := s.revision + 1 }
    return (next, { c with expectedRevision := next.revision }, "CONTROL")
  | "resume" =>
    let next := resume s
    return (next, { c with expectedRevision := next.revision }, "CONTROL")
  | "restrict" =>
    let next := restrict s (← scopes (← j.getObjVal? "allowed_actions")) (← fieldNat j "max_effects")
    return (next, { c with expectedRevision := next.revision }, "CONTROL")
  | _ => throw "unknown step"

def evalCase (j : Json) : Except String Json := do
  let name ← fieldText j "name"
  let mut s ← state (← j.getObjVal? "state")
  let mut c ← context (← j.getObjVal? "context")
  let mut states : Array Json := #[]
  for event in ← (← j.getObjVal? "steps").getArr? do
    let (next, ctx, status) ← evalStep s c event
    s := next
    c := ctx
    states := states.push (snapshot s status)
  return Json.mkObj [("name", .str name), ("states", .arr states)]

def evaluate (input : Json) : Except String Json := do
  return .arr (← (← input.getArr?).mapM evalCase)

end GovWire

def main (args : List String) : IO UInt32 := do
  let [path] := args | do
    IO.eprintln "usage: lake exe governance <shared-scenarios.json>"
    return 2
  let raw ← IO.FS.readFile path
  match GovWire.parse raw >>= GovWire.evaluate with
  | .ok result => IO.println result.compress; return 0
  | .error error => IO.eprintln error; return 1
