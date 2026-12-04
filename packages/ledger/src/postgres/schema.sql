CREATE SCHEMA IF NOT EXISTS ledger;

CREATE TABLE IF NOT EXISTS ledger.watermarks (
  org_id text PRIMARY KEY,
  seq bigint NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ledger.sources (
  org_id text NOT NULL,
  id text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  PRIMARY KEY (org_id, id)
);

CREATE TABLE IF NOT EXISTS ledger.events (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text COLLATE "C" PRIMARY KEY,
  org_id text NOT NULL,
  source_id text NOT NULL,
  type text NOT NULL,
  subject text NOT NULL,
  actor text,
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL,
  time_source text NOT NULL,
  dedupe_key text NOT NULL,
  fingerprint text NOT NULL,
  body jsonb NOT NULL,
  search_terms text[] NOT NULL,
  FOREIGN KEY (org_id, source_id) REFERENCES ledger.sources (org_id, id),
  UNIQUE (org_id, source_id, dedupe_key)
);

CREATE TABLE IF NOT EXISTS ledger.refs (
  org_id text NOT NULL,
  event_id text COLLATE "C" NOT NULL REFERENCES ledger.events (id),
  target text COLLATE "C" NOT NULL,
  rel text NOT NULL,
  basis text NOT NULL CHECK (basis IN ('asserted', 'derived', 'verified')),
  PRIMARY KEY (org_id, event_id, target, rel, basis)
);

CREATE TABLE IF NOT EXISTS ledger.people (
  org_id text NOT NULL,
  id text NOT NULL,
  name text NOT NULL,
  PRIMARY KEY (org_id, id)
);

CREATE TABLE IF NOT EXISTS ledger.identities (
  org_id text NOT NULL,
  actor text NOT NULL,
  person_id text NOT NULL,
  PRIMARY KEY (org_id, actor),
  FOREIGN KEY (org_id, person_id) REFERENCES ledger.people (org_id, id)
);

CREATE TABLE IF NOT EXISTS ledger.triggers (
  org_id text NOT NULL,
  id text NOT NULL,
  body jsonb NOT NULL,
  PRIMARY KEY (org_id, id)
);

CREATE INDEX IF NOT EXISTS ledger_events_org_time ON ledger.events (org_id, occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS ledger_events_actor_time ON ledger.events (org_id, actor, occurred_at DESC, id DESC) WHERE actor IS NOT NULL;
CREATE INDEX IF NOT EXISTS ledger_events_type_time ON ledger.events (org_id, type text_pattern_ops, occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS ledger_events_subject_time ON ledger.events (org_id, subject, occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS ledger_events_search ON ledger.events USING gin (search_terms);
CREATE INDEX IF NOT EXISTS ledger_refs_target ON ledger.refs (org_id, target, event_id);
CREATE INDEX IF NOT EXISTS ledger_identities_person ON ledger.identities (org_id, person_id, actor);
