import Std

namespace Governance

inductive Control where
  | open | paused | cancelled | accepted
  deriving DecidableEq, Repr

structure Scope where
  kind : String
  resource : String
  inputDigest : String
  method : String
  paramsDigest : String
  deriving DecidableEq, Repr

structure Action where
  delegation : String
  logicalKey : String
  actor : String
  scope : Scope
  deriving DecidableEq, Repr

structure Grant where
  id : String
  issuer : String
  subject : String
  delegation : String
  notBefore : Nat
  expiresAt : Nat
  maxEffects : Nat
  scopes : List Scope
  deriving DecidableEq, Repr

structure Effect where
  action : Action
  id : String
  deriving DecidableEq, Repr

structure State where
  delegation : String
  revision : Nat
  control : Control
  subject : String
  grant : Option Grant
  consumed : Nat
  hasUnknown : Bool
  effects : List Effect := []
  deriving Repr

structure Context where
  now : Nat
  expectedRevision : Nat
  clockTrusted : Bool
  deriving Repr

/-- Scope values are exact domain-profile-approved bindings. This model assumes
    the profile's independently checked digest preimages; it does not prove hashes. -/
def Authorized (s : State) (a : Action) (c : Context) : Prop :=
  a.delegation = s.delegation ∧ a.actor = s.subject ∧ c.expectedRevision = s.revision ∧
  s.control = .open ∧ c.clockTrusted = true ∧ s.hasUnknown = false ∧
  ∃ g, s.grant = some g ∧ g.subject = s.subject ∧ g.delegation = s.delegation ∧
    g.notBefore ≤ c.now ∧ c.now < g.expiresAt ∧ a.scope ∈ g.scopes ∧ s.consumed < g.maxEffects

def allowed (s : State) (a : Action) (c : Context) : Bool :=
  decide (a.delegation = s.delegation) && decide (a.actor = s.subject) &&
  decide (c.expectedRevision = s.revision) && decide (s.control = .open) &&
  c.clockTrusted && !s.hasUnknown &&
  (match s.grant with
   | none => false
   | some g => decide (g.subject = s.subject) && decide (g.delegation = s.delegation) &&
       decide (g.notBefore ≤ c.now) && decide (c.now < g.expiresAt) &&
       decide (a.scope ∈ g.scopes) && decide (s.consumed < g.maxEffects))

theorem allowed_iff (s : State) (a : Action) (c : Context) :
    allowed s a c = true ↔ Authorized s a c := by
  cases h : s.grant <;> simp [allowed, Authorized, h, and_assoc]

def reason (s : State) (a : Action) (c : Context) : String :=
  if a.delegation != s.delegation || a.actor != s.subject then "SUBJECT_MISMATCH"
  else if c.expectedRevision != s.revision then "STALE_DECISION"
  else if s.control != .open then "AUTHORITY_CLOSED"
  else if !c.clockTrusted then "CLOCK_UNTRUSTED"
  else if s.hasUnknown then "EFFECT_UNKNOWN"
  else match s.grant with
    | none => "OWNER_CHANNEL_REQUIRED"
    | some g =>
      if g.subject != s.subject || g.delegation != s.delegation then "SUBJECT_MISMATCH"
      else if c.now < g.notBefore || g.expiresAt ≤ c.now then "AUTHORITY_CLOSED"
      else if !(g.scopes.contains a.scope) then "SCOPE_MISMATCH"
      else if g.maxEffects ≤ s.consumed then "BUDGET_EXCEEDED"
      else "ALLOW"

inductive Status where
  | admitted | existing | rejected
  deriving DecidableEq, Repr

structure Result where
  state : State
  status : Status
  reason : String
  deriving Repr

def lookup (s : State) (a : Action) : Option Effect :=
  s.effects.find? (fun e => e.action.logicalKey == a.logicalKey)

/-- The logical effect record and quota reservation are one sequential transition.
    Runtime SQLite linearization is established separately by transaction tests. -/
def admit (s : State) (a : Action) (c : Context) (effectId : String) : Result :=
  match lookup s a with
  | some e =>
    if e.action = a ∧ a.delegation = s.delegation then ⟨s, .existing, "ALLOW"⟩
    else ⟨s, .rejected, "EFFECT_KEY_CONFLICT"⟩
  | none =>
    if allowed s a c then
      ⟨{ s with consumed := s.consumed + 1, effects := ⟨a, effectId⟩ :: s.effects },
        .admitted, "ALLOW"⟩
    else ⟨s, .rejected, reason s a c⟩

/-- A closed or paused delegation cannot create a fresh admission, including after
    recovery; recognition of an existing effect is intentionally still possible. -/
theorem inactive_cannot_new_admit (s : State) (a : Action) (c : Context) (id : String)
    (h : s.control ≠ .open) : (admit s a c id).status ≠ .admitted := by
  have denied : allowed s a c = false := by
    cases ha : allowed s a c with
    | false => rfl
    | true => exact False.elim (h ((allowed_iff s a c).mp ha).2.2.2.1)
  simp only [admit]
  split
  · split <;> simp
  · simp [denied]

def resume (s : State) : State :=
  if s.control = .paused then { s with control := .open, revision := s.revision + 1 } else s

theorem resume_cannot_revive_cancelled (s : State) (h : s.control = .cancelled) :
    resume s = s := by simp [resume, h]

theorem resume_does_not_increase_grant (s : State) : (resume s).grant = s.grant := by
  simp only [resume]; split <;> rfl

def narrower (g : Grant) (scopes : List Scope) (quota : Nat) : Prop :=
  (∀ scope ∈ scopes, scope ∈ g.scopes) ∧ quota ≤ g.maxEffects
instance (g : Grant) (scopes : List Scope) (quota : Nat) : Decidable (narrower g scopes quota) :=
  inferInstanceAs (Decidable ((∀ scope ∈ scopes, scope ∈ g.scopes) ∧ quota ≤ g.maxEffects))

def restrict (s : State) (scopes : List Scope) (quota : Nat) : State :=
  if s.control = .cancelled ∨ s.control = .accepted then s
  else match s.grant with
    | none => s
    | some g =>
      if narrower g scopes quota then
        { s with revision := s.revision + 1, grant := some { g with scopes := scopes, maxEffects := quota } }
      else s

/-- Compare the same action, host time, existing consumption and all other conditions;
    each side uses its own current revision after the explicit restriction event. -/
theorem restrict_does_not_increase_admission (s : State) (a : Action) (c : Context)
    (scopes : List Scope) (quota : Nat)
    (h : allowed (restrict s scopes quota) a
      { c with expectedRevision := (restrict s scopes quota).revision } = true) :
    allowed s a { c with expectedRevision := s.revision } = true := by
  by_cases terminal : s.control = .cancelled ∨ s.control = .accepted
  · simpa [restrict, terminal] using h
  cases hg : s.grant with
  | none => simpa [restrict, terminal, hg] using h
  | some g =>
    by_cases hn : narrower g scopes quota
    · have auth : Authorized
          { s with revision := s.revision + 1, grant := some { g with scopes := scopes, maxEffects := quota } }
          a { c with expectedRevision := s.revision + 1 } := by
        apply (allowed_iff _ _ _).mp
        simpa [restrict, terminal, hg, hn] using h
      rcases auth with ⟨ht, ha, _, hc, hk, hu, g', hg', hs, hd, hb, he, hm, hq⟩
      have eqg : g' = { g with scopes := scopes, maxEffects := quota } :=
        (Option.some.inj hg').symm
      subst g'
      apply (allowed_iff _ _ _).mpr
      exact ⟨ht, ha, rfl, hc, hk, hu, g, hg, hs, hd, hb, he,
        hn.1 a.scope hm, Nat.lt_of_lt_of_le hq hn.2⟩
    · simpa [restrict, terminal, hg, hn] using h
/-- A duplicate exact request returns the same state, even when the delegation is closed. -/
theorem duplicate_does_not_consume (s : State) (a : Action) (c : Context) (id : String)
    (e : Effect) (he : lookup s a = some e) (ha : e.action = a)
    (hd : a.delegation = s.delegation) :
    (admit s a c id).state = s ∧ (admit s a c id).status = .existing := by
  simp [admit, he, ha, hd]

/-- A second call after successful first admission cannot reserve or create again. -/
theorem repeated_admission_is_existing (s : State) (a : Action) (c : Context)
    (firstId secondId : String) (hn : lookup s a = none) (h : allowed s a c = true) :
    let first := (admit s a c firstId).state
    (admit first a c secondId).state = first ∧
      (admit first a c secondId).status = .existing := by
  have hd := ((allowed_iff s a c).mp h).1
  have first : (admit s a c firstId).state =
      { s with consumed := s.consumed + 1, effects := ⟨a, firstId⟩ :: s.effects } := by
    simp [admit, hn, h]
  dsimp only
  rw [first]
  apply duplicate_does_not_consume _ a c secondId ⟨a, firstId⟩
  · simp [lookup]
  · rfl
  · exact hd

/-- Success implies valid subject, exact profile-approved scope and live grant at
    precisely the revision observed by that admission. -/
theorem admitted_has_current_authority (s : State) (a : Action) (c : Context) (id : String)
    (h : (admit s a c id).status = .admitted) : Authorized s a c := by
  simp only [admit] at h
  split at h
  · split at h <;> contradiction
  · split at h
    · rename_i ha
      exact (allowed_iff s a c).mp ha
    · contradiction

def exampleScope : Scope := ⟨"operation", "resource", "input-version", "method-version", "parameters"⟩
def exampleAction : Action := ⟨"delegation", "logical-key", "worker", exampleScope⟩
def exampleGrant : Grant := ⟨"grant", "synthetic-owner", "worker", "delegation", 0, 100, 2, [exampleScope]⟩
def exampleState : State := ⟨"delegation", 1, .open, "worker", some exampleGrant, 0, false, []⟩
def exampleContext : Context := ⟨10, 1, true⟩

theorem positive_admission :
    (admit exampleState exampleAction exampleContext "effect").status = .admitted ∧
    (admit exampleState exampleAction exampleContext "effect").state.consumed = 1 := by decide

#print axioms allowed_iff
#print axioms inactive_cannot_new_admit
#print axioms restrict_does_not_increase_admission
#print axioms resume_cannot_revive_cancelled
#print axioms resume_does_not_increase_grant
#print axioms duplicate_does_not_consume
#print axioms repeated_admission_is_existing
#print axioms admitted_has_current_authority
#print axioms positive_admission

end Governance
