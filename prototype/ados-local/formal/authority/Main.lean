import Authority
import Lean.Data.Json

open Lean Authority

namespace Wire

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

def operation (j : Json) : Except String Operation := do
  match ← j.getStr? with
  | "DRAFT_EMAIL" => return .draft
  | "SEND_EMAIL" => return .send
  | _ => throw "unknown operation"

def addresses (j : Json) : Except String (List String) := do
  let a ← j.getArr?
  a.toList.mapM fun x => text x

def attachment (j : Json) : Except String Attachment := do
  exactKeys j ["name", "mediaType", "bytesHex"]
  let name ← fieldText j "name"
  let mediaType ← fieldText j "mediaType"
  let bytesHex ← fieldText j "bytesHex" false
  if bytesHex.length % 2 != 0 || !bytesHex.toList.all (fun c =>
      ('0' ≤ c && c ≤ '9') || ('a' ≤ c && c ≤ 'f')) then throw "invalid hex"
  return ⟨name, mediaType, bytesHex⟩

def mail (j : Json) : Except String Mail := do
  exactKeys j ["from", "to", "cc", "bcc", "subject", "body", "attachments"]
  let sender ← fieldText j "from"
  let to ← addresses (← j.getObjVal? "to")
  if to.isEmpty then throw "recipient required"
  let cc ← addresses (← j.getObjVal? "cc")
  let bcc ← addresses (← j.getObjVal? "bcc")
  let subject ← fieldText j "subject" false
  let body ← fieldText j "body" false
  let attachments ← (← (← j.getObjVal? "attachments").getArr?).toList.mapM attachment
  return ⟨sender, to, cc, bcc, subject, body, attachments⟩

def grant (j : Json) : Except String Grant := do
  exactKeys j ["id", "op", "task", "actor", "mail", "notBefore", "expiresAt"]
  let id ← fieldText j "id"
  let op ← operation (← j.getObjVal? "op")
  let task ← fieldText j "task"
  let actor ← fieldText j "actor"
  let rawMail ← j.getObjVal? "mail"
  let approvedMail ← match op with
    | .draft => if rawMail.isNull then pure none else throw "draft mail must be null"
    | .send => some <$> mail rawMail
  let notBefore ← safeNat (← j.getObjVal? "notBefore")
  let expiresAt ← safeNat (← j.getObjVal? "expiresAt")
  if expiresAt ≤ notBefore then throw "empty validity interval"
  return ⟨id, op, task, actor, approvedMail, notBefore, expiresAt⟩

def request (j : Json) : Except String Request := do
  exactKeys j ["op", "grantId", "task", "actor", "mail"]
  return ⟨← operation (← j.getObjVal? "op"), ← fieldText j "grantId",
    ← fieldText j "task", ← fieldText j "actor", ← mail (← j.getObjVal? "mail")⟩

/-- Fixture controls are trusted; the request payload is independently validated as untrusted. -/
def evalStep (s : State) (j : Json) : Except String (State × Option Bool) := do
  match ← fieldText j "kind" with
  | "issue" =>
    match grant (← j.getObjVal? "grant") with
    | .ok g => return (issue s g, none)
    | .error _ => return (s, none)
  | "issueRaw" =>
    let raw ← fieldText j "json" false
    match parse raw >>= grant with
    | .ok g => return (issue s g, none)
    | .error _ => return (s, none)
  | "revoke" => return (revoke s (← fieldText j "id"), none)
  | "advance" =>
    match safeNat (← j.getObjVal? "now") with
    | .ok now => return (step s (.advance now), none)
    | .error _ => return (s, none)
  | "pause" => return (step s (.pause (← fieldText j "task")), none)
  | "resume" => return (step s (.resume (← fieldText j "task")), none)
  | "request" =>
    match request (← j.getObjVal? "request") with
    | .ok r => return (Authority.request s r, some (allowed s r))
    | .error _ => return (s, some false)
  | "requestRaw" =>
    let raw ← fieldText j "json" false
    match parse raw >>= request with
    | .ok r => return (Authority.request s r, some (allowed s r))
    | .error _ => return (s, some false)
  | _ => throw "unknown fixture step"

def evalCase (j : Json) : Except String Json := do
  let name ← fieldText j "name"
  let steps ← (← j.getObjVal? "steps").getArr?
  let mut state : State := {}
  let mut decisions : Array Json := #[]
  for event in steps do
    let (next, decision) ← evalStep state event
    state := next
    if let some b := decision then decisions := decisions.push (.bool b)
  return Json.mkObj [("name", .str name), ("decisions", .arr decisions)]

def evaluate (input : Json) : Except String Json := do
  return .arr (← (← input.getArr?).mapM evalCase)

end Wire

def main (args : List String) : IO UInt32 := do
  let [path] := args | do
    IO.eprintln "usage: lake exe authority <shared-scenarios.json>"
    return 2
  let raw ← IO.FS.readFile path
  match Wire.parse raw >>= Wire.evaluate with
  | .ok result => IO.println result.compress; return 0
  | .error error => IO.eprintln error; return 1
