import Std

namespace Authority

inductive Operation where
  | draft | send
  deriving DecidableEq, BEq, Repr

structure Attachment where
  name : String
  mediaType : String
  bytesHex : String
  deriving DecidableEq, BEq, Repr

structure Mail where
  senderAccount : String
  to : List String
  cc : List String
  bcc : List String
  subject : String
  body : String
  attachments : List Attachment
  deriving DecidableEq, BEq, Repr

structure Grant where
  id : String
  op : Operation
  task : String
  actor : String
  mail : Option Mail
  notBefore : Nat
  expiresAt : Nat
  deriving DecidableEq, Repr

structure Request where
  op : Operation
  grantId : String
  task : String
  actor : String
  mail : Mail
  deriving DecidableEq, Repr

/-- Revocation and consumption are monotone ID sets. Issuance never replaces IDs. -/
structure State where
  executorId : String := "agent-1"
  grants : List Grant := []
  revoked : List String := []
  consumed : List String := []
  now : Nat := 0
  paused : List String := []
  deriving Repr

/-- Independent relational specification. The complete mail value is bound; no hashes. -/
def Covers (g : Grant) (r : Request) : Prop :=
  g.id = r.grantId ∧ g.op = r.op ∧ g.task = r.task ∧ g.actor = r.actor ∧
    (r.op = .send → g.mail = some r.mail)

def Valid (s : State) (g : Grant) : Prop :=
  g ∈ s.grants ∧ g.id ∉ s.revoked ∧ g.id ∉ s.consumed ∧
    g.notBefore ≤ s.now ∧ s.now < g.expiresAt

def Authorized (s : State) (r : Request) : Prop :=
  r.actor = s.executorId ∧ ∃ g, Valid s g ∧ Covers g r

/-- Executable check, kept separate from the existential specification. -/
def bindingCheck (g : Grant) (r : Request) : Bool :=
  decide (g.id = r.grantId) && decide (g.op = r.op) &&
  decide (g.task = r.task) && decide (g.actor = r.actor) &&
  (match r.op with | .draft => true | .send => decide (g.mail = some r.mail))

def active (s : State) (g : Grant) : Bool :=
  !s.revoked.contains g.id && !s.consumed.contains g.id &&
  decide (g.notBefore ≤ s.now) && decide (s.now < g.expiresAt)

def allowed (s : State) (r : Request) : Bool :=
  decide (r.actor = s.executorId) && s.grants.any (fun g => active s g && bindingCheck g r)

theorem binding_check_iff (g : Grant) (r : Request) : bindingCheck g r = true ↔ Covers g r := by
  cases hop : r.op <;> simp [bindingCheck, Covers, hop, and_assoc]

theorem allowed_iff (s : State) (r : Request) : allowed s r = true ↔ Authorized s r := by
  simp only [allowed, List.any_eq_true, Bool.and_eq_true, binding_check_iff]
  simp [active, Authorized, Valid, and_assoc]

/-- P1 holds for every state and request, not only reachable initial fixtures. -/
theorem no_unauthorized_send (s : State) (r : Request)
    (h : allowed s r = true) : ∃ g, Valid s g ∧ Covers g r :=
  ((allowed_iff s r).mp h).2

theorem trusted_executor_binding (s : State) (r : Request)
    (h : allowed s r = true) : r.actor = s.executorId :=
  ((allowed_iff s r).mp h).1

theorem draft_only_cannot_send (s : State) (r : Request)
    (hdraft : ∀ g ∈ s.grants, g.op = .draft) (hsend : r.op = .send) :
    allowed s r = false := by
  cases h : allowed s r with
  | false => rfl
  | true =>
    obtain ⟨g, hv, hc⟩ := no_unauthorized_send s r h
    have : Operation.draft = Operation.send := (hdraft g hv.1).symm.trans (hc.2.1.trans hsend)
    cases this

/-- P2 exposes each required binding, including full structured mail equality. -/
theorem exact_send_binding (s : State) (r : Request)
    (h : allowed s r = true) (hsend : r.op = .send) :
    ∃ g, Valid s g ∧ g.id = r.grantId ∧ g.op = .send ∧
      g.task = r.task ∧ g.actor = r.actor ∧ g.mail = some r.mail := by
  obtain ⟨g, hv, hid, hop, ht, ha, hm⟩ := no_unauthorized_send s r h
  exact ⟨g, hv, hid, hop.trans hsend, ht, ha, hm hsend⟩

theorem mismatched_send_denied (s : State) (r : Request) (hsend : r.op = .send)
    (hmismatch : ∀ g ∈ s.grants,
      g.id ≠ r.grantId ∨ g.task ≠ r.task ∨ g.actor ≠ r.actor ∨ g.mail ≠ some r.mail) :
    allowed s r = false := by
  cases h : allowed s r with
  | false => rfl
  | true =>
    obtain ⟨g, hv, hid, _, ht, ha, hm⟩ := exact_send_binding s r h hsend
    rcases hmismatch g hv.1 with h | h | h | h
    · exact False.elim (h hid)
    · exact False.elim (h ht)
    · exact False.elim (h ha)
    · exact False.elim (h hm)

def issue (s : State) (g : Grant) : State :=
  if s.grants.any (fun old => decide (old.id = g.id)) || decide (g.expiresAt ≤ g.notBefore)
  then s else { s with grants := g :: s.grants }

def revoke (s : State) (id : String) : State :=
  if s.grants.any (fun g => decide (g.id = id))
  then { s with revoked := id :: s.revoked } else s

theorem issued_id_cannot_be_replaced (s : State) (old fresh : Grant)
    (h : old ∈ s.grants) (hid : old.id = fresh.id) : issue s fresh = s := by
  have he : s.grants.any (fun g => decide (g.id = fresh.id)) = true := by
    apply List.any_eq_true.mpr
    exact ⟨old, h, by simp [hid]⟩
  simp [issue, he]

/-- Acceptance and consumption are one state transition; simulator output is tested in TypeScript. -/
def request (s : State) (r : Request) : State :=
  if allowed s r && decide (r.op = .send)
  then { s with consumed := r.grantId :: s.consumed } else s

inductive Event where
  | ownerIssue (g : Grant)
  | ownerRevoke (id : String)
  | agentRequest (r : Request)
  | pause (task : String)
  | resume (task : String)
  | advance (now : Nat)
  deriving Repr

def step (s : State) : Event → State
  | .ownerIssue g => issue s g
  | .ownerRevoke id => revoke s id
  | .agentRequest r => request s r
  | .pause task => { s with paused := task :: s.paused.erase task }
  | .resume task => { s with paused := s.paused.erase task }
  | .advance now => { s with now := max s.now now }

def run (s : State) : List Event → State
  | [] => s
  | e :: es => run (step s e) es

theorem revoked_step (s : State) (e : Event) (id : String) (h : id ∈ s.revoked) :
    id ∈ (step s e).revoked := by
  cases e <;> simp only [step, issue, revoke, request]
  all_goals first | split <;> simp_all | simp_all

theorem consumed_step (s : State) (e : Event) (id : String) (h : id ∈ s.consumed) :
    id ∈ (step s e).consumed := by
  cases e <;> simp only [step, issue, revoke, request]
  all_goals first | split <;> simp_all | simp_all

theorem revoked_trace (s : State) (es : List Event) (id : String) (h : id ∈ s.revoked) :
    id ∈ (run s es).revoked := by
  induction es generalizing s with
  | nil => exact h
  | cons e es ih => exact ih (step s e) (revoked_step s e id h)

theorem consumed_trace (s : State) (es : List Event) (id : String) (h : id ∈ s.consumed) :
    id ∈ (run s es).consumed := by
  induction es generalizing s with
  | nil => exact h
  | cons e es ih => exact ih (step s e) (consumed_step s e id h)

theorem revoked_denied (s : State) (r : Request) (h : r.grantId ∈ s.revoked) :
    allowed s r = false := by
  cases ha : allowed s r with
  | false => rfl
  | true =>
    obtain ⟨g, hv, hc⟩ := no_unauthorized_send s r ha
    exact False.elim (hv.2.1 (by simpa only [hc.1] using h))

theorem consumed_denied (s : State) (r : Request) (h : r.grantId ∈ s.consumed) :
    allowed s r = false := by
  cases ha : allowed s r with
  | false => rfl
  | true =>
    obtain ⟨g, hv, hc⟩ := no_unauthorized_send s r ha
    exact False.elim (hv.2.2.1 (by simpa only [hc.1] using h))

/-- P3 covers arbitrary traces, including issuance: old revoked IDs never return. -/
theorem revocation_recovery_safety (s : State) (r : Request) (es : List Event)
    (h : r.grantId ∈ s.revoked) : allowed (run s es) r = false :=
  revoked_denied _ r (revoked_trace s es r.grantId h)

theorem revoke_records_existing (s : State) (g : Grant) (h : g ∈ s.grants) :
    g.id ∈ (revoke s g.id).revoked := by
  have he : s.grants.any (fun old => decide (old.id = g.id)) = true := by
    apply List.any_eq_true.mpr
    exact ⟨g, h, by simp⟩
  simp [revoke, he]

theorem revoked_then_trace_denied (s : State) (g : Grant) (r : Request) (es : List Event)
    (h : g ∈ s.grants) (hid : g.id = r.grantId) :
    allowed (run (revoke s g.id) es) r = false := by
  apply revocation_recovery_safety
  rw [← hid]
  exact revoke_records_existing s g h

/-- Once accepted, the same permit remains unusable under every later transition. -/
theorem single_use (s : State) (r : Request) (es : List Event)
    (h : allowed s r = true) (hsend : r.op = .send) :
    allowed (run (request s r) es) r = false := by
  apply consumed_denied
  apply consumed_trace
  simp [request, h, hsend]

theorem recovery_preserves_authority (s : State) (task : String) (r : Request) :
    allowed (step s (.resume task)) r = allowed s r := rfl

theorem time_step_monotone (s : State) (e : Event) : s.now ≤ (step s e).now := by
  cases e with
  | ownerIssue g => simp only [step, issue]; split <;> exact Nat.le_refl _
  | ownerRevoke id => simp only [step, revoke]; split <;> exact Nat.le_refl _
  | agentRequest r => simp only [step, request]; split <;> exact Nat.le_refl _
  | pause task => exact Nat.le_refl _
  | resume task => exact Nat.le_refl _
  | advance now => exact Nat.le_max_left _ _

theorem time_trace_monotone (s : State) (es : List Event) : s.now ≤ (run s es).now := by
  induction es generalizing s with
  | nil => exact Nat.le_refl _
  | cons e es ih => exact Nat.le_trans (time_step_monotone s e) (ih (step s e))

def NoIssue : Event → Prop
  | .ownerIssue _ => False
  | _ => True

theorem no_issue_preserves_grants (s : State) (e : Event) (h : NoIssue e) :
    (step s e).grants = s.grants := by
  cases e <;> simp_all [NoIssue, step, revoke, request]
  all_goals split <;> rfl

theorem no_issue_trace_grants (s : State) (es : List Event)
    (h : ∀ e ∈ es, NoIssue e) : (run s es).grants = s.grants := by
  induction es generalizing s with
  | nil => rfl
  | cons e es ih =>
    have he := no_issue_preserves_grants s e (h e (by simp))
    have ht := ih (step s e) (by intro x hx; exact h x (by simp [hx]))
    exact ht.trans he

/-- Expiry cannot be undone by requests, revoke, pause, resume or monotone time changes. -/
theorem expired_recovery_safety (s : State) (r : Request) (es : List Event)
    (htrace : ∀ e ∈ es, NoIssue e)
    (hexpired : ∀ g ∈ s.grants, g.id = r.grantId → g.expiresAt ≤ s.now) :
    allowed (run s es) r = false := by
  cases ha : allowed (run s es) r with
  | false => rfl
  | true =>
    obtain ⟨g, hv, hc⟩ := no_unauthorized_send (run s es) r ha
    have hg : g ∈ s.grants := (no_issue_trace_grants s es htrace) ▸ hv.1
    have he := Nat.le_trans (hexpired g hg hc.1) (time_trace_monotone s es)
    exact False.elim (Nat.not_lt_of_ge he hv.2.2.2.2)

/-- There is an already-issued ID, and every grant at that ID expires by this bound. -/
def ExpiryBound (s : State) (id : String) (bound : Nat) : Prop :=
  (∃ g ∈ s.grants, g.id = id) ∧
  ∀ g ∈ s.grants, g.id = id → g.expiresAt ≤ bound

theorem expiry_bound_step (s : State) (e : Event) (id : String) (bound : Nat)
    (h : ExpiryBound s id bound) : ExpiryBound (step s e) id bound := by
  cases e with
  | ownerIssue fresh =>
    by_cases hf : fresh.id = id
    · obtain ⟨old, hm, hi⟩ := h.1
      simpa only [step, issued_id_cannot_be_replaced s old fresh hm (hi.trans hf.symm)] using h
    · simp only [step, issue]
      split
      · exact h
      · constructor
        · obtain ⟨old, hm, hi⟩ := h.1
          exact ⟨old, by simp [hm], hi⟩
        · intro g hg hi
          rcases List.mem_cons.mp hg with heq | hm
          · exact False.elim (hf (heq ▸ hi))
          · exact h.2 g hm hi
  | ownerRevoke target =>
    simp only [step, revoke]
    split <;> exact h
  | agentRequest r =>
    simp only [step, request]
    split <;> exact h
  | pause task => exact h
  | resume task => exact h
  | advance now => exact h

theorem expiry_bound_trace (s : State) (es : List Event) (id : String) (bound : Nat)
    (h : ExpiryBound s id bound) : ExpiryBound (run s es) id bound := by
  induction es generalizing s with
  | nil => exact h
  | cons e es ih => exact ih (step s e) (expiry_bound_step s e id bound h)

/-- Even trusted issuance of other IDs cannot revive an expired, already-issued ID. -/
theorem expired_grant_stays_invalid (s : State) (r : Request) (es : List Event)
    (h : ExpiryBound s r.grantId s.now) : allowed (run s es) r = false := by
  cases ha : allowed (run s es) r with
  | false => rfl
  | true =>
    obtain ⟨g, hv, hc⟩ := no_unauthorized_send (run s es) r ha
    have hb := expiry_bound_trace s es r.grantId s.now h
    have he := Nat.le_trans (hb.2 g hv.1 hc.1) (time_trace_monotone s es)
    exact False.elim (Nat.not_lt_of_ge he hv.2.2.2.2)

def exampleMail : Mail := ⟨"owner@example.invalid", ["reader@example.invalid"], [], [],
  "Approved", "Exact body", [⟨"a.txt", "text/plain", "61"⟩]⟩
def exampleGrant : Grant := ⟨"permit", .send, "task", "agent-1", some exampleMail, 0, 20⟩
def exampleRequest : Request := ⟨.send, "permit", "task", "agent-1", exampleMail⟩

/-- Non-vacuity: a concrete valid grant really permits a send. Checked by reduction. -/
theorem positive_send : allowed (issue {} exampleGrant) exampleRequest = true := by decide

#print axioms allowed_iff
#print axioms no_unauthorized_send
#print axioms trusted_executor_binding
#print axioms issued_id_cannot_be_replaced
#print axioms draft_only_cannot_send
#print axioms exact_send_binding
#print axioms mismatched_send_denied
#print axioms revocation_recovery_safety
#print axioms revoked_then_trace_denied
#print axioms single_use
#print axioms recovery_preserves_authority
#print axioms time_trace_monotone
#print axioms expired_recovery_safety
#print axioms expired_grant_stays_invalid
#print axioms positive_send

end Authority
