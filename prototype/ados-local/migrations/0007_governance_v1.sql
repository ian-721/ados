CREATE TABLE governance_store (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  store_kind TEXT NOT NULL CHECK (store_kind = 'governance-v1'),
  schema_version TEXT NOT NULL CHECK (schema_version = 'governance-store/v0.1')
) STRICT;
INSERT INTO governance_store VALUES (1, 'governance-v1', 'governance-store/v0.1');
CREATE TRIGGER governance_store_no_update BEFORE UPDATE ON governance_store
BEGIN SELECT RAISE(ABORT, 'STORE_KIND_IMMUTABLE'); END;
CREATE TRIGGER governance_store_no_delete BEFORE DELETE ON governance_store
BEGIN SELECT RAISE(ABORT, 'STORE_KIND_IMMUTABLE'); END;

CREATE TABLE governance_delegations (
  delegation_id TEXT PRIMARY KEY CHECK (delegation_id GLOB 'gov:*'),
  pinned_digest TEXT NOT NULL CHECK (length(pinned_digest) = 71),
  revision INTEGER NOT NULL CHECK (revision > 0),
  state_json TEXT NOT NULL CHECK (json_valid(state_json)),
  last_event_seq INTEGER NOT NULL REFERENCES events(seq),
  last_event_hash TEXT NOT NULL
) STRICT;
CREATE TABLE governance_effects (
  delegation_id TEXT NOT NULL REFERENCES governance_delegations(delegation_id),
  effect_id TEXT NOT NULL UNIQUE,
  logical_key TEXT NOT NULL,
  action_digest TEXT NOT NULL,
  admission_revision INTEGER NOT NULL CHECK (admission_revision > 0),
  status TEXT NOT NULL CHECK (status IN ('INTENT_RECORDED','DISPATCHING','RUNNING','UNKNOWN','NOT_SENT','SUCCEEDED','FAILED','CANCELLED')),
  effect_json TEXT NOT NULL CHECK (json_valid(effect_json)),
  last_event_seq INTEGER NOT NULL REFERENCES events(seq),
  PRIMARY KEY (delegation_id, logical_key)
) STRICT;
CREATE TABLE governance_leases (
  delegation_id TEXT PRIMARY KEY REFERENCES governance_delegations(delegation_id),
  holder_id TEXT NOT NULL,
  fencing_token INTEGER NOT NULL CHECK (fencing_token > 0),
  expires_at TEXT NOT NULL,
  live INTEGER NOT NULL CHECK (live IN (0,1)),
  last_event_seq INTEGER NOT NULL REFERENCES events(seq)
) STRICT;
