DROP SCHEMA IF EXISTS ledger_dm CASCADE;
CREATE SCHEMA ledger_dm;
CREATE SEQUENCE ledger_dm.seq;
SELECT setval('ledger_dm.seq', (SELECT max(seq) FROM ledger.events));

CREATE TABLE ledger_dm.link_log (
  org_id text NOT NULL,
  seq bigint NOT NULL DEFAULT nextval('ledger_dm.seq'),
  key bytea NOT NULL,
  op text NOT NULL CHECK (op IN ('assert', 'retract')),
  from_ref text COLLATE "C" NOT NULL,
  to_ref text COLLATE "C" NOT NULL,
  rel text NOT NULL,
  tier text NOT NULL CHECK (tier IN ('extracted', 'inferred', 'confirmed', 'rejected')),
  confidence real NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  method text NOT NULL,
  linker_version text NOT NULL,
  evidence jsonb NOT NULL DEFAULT '[]',
  evidence_hash bytea NOT NULL DEFAULT '',
  decided_by text,
  PRIMARY KEY (org_id, seq)
);
CREATE INDEX link_log_key ON ledger_dm.link_log (org_id, key, seq DESC);

CREATE TABLE ledger_dm.edges (
  org_id text NOT NULL,
  key bytea NOT NULL,
  from_ref text COLLATE "C" NOT NULL,
  to_ref text COLLATE "C" NOT NULL,
  rel text NOT NULL,
  rel_class text NOT NULL CHECK (rel_class IN ('cluster', 'shared', 'context')),
  tier text NOT NULL CHECK (tier IN ('verified', 'asserted', 'extracted', 'inferred', 'confirmed', 'rejected')),
  confidence real NOT NULL,
  bridge boolean NOT NULL,
  version text NOT NULL DEFAULT 'envelope',
  evidence_hash bytea NOT NULL DEFAULT '',
  seq bigint NOT NULL,
  until_seq bigint,
  PRIMARY KEY (org_id, key, seq)
);
CREATE UNIQUE INDEX edges_current ON ledger_dm.edges (org_id, key) WHERE until_seq IS NULL;
CREATE INDEX edges_from ON ledger_dm.edges (org_id, from_ref) WHERE until_seq IS NULL;
CREATE INDEX edges_to ON ledger_dm.edges (org_id, to_ref) WHERE until_seq IS NULL;
CREATE INDEX edges_from_closed ON ledger_dm.edges (org_id, from_ref) WHERE until_seq IS NOT NULL;
CREATE INDEX edges_to_closed ON ledger_dm.edges (org_id, to_ref) WHERE until_seq IS NOT NULL;

CREATE TABLE ledger_dm.work_items (
  org_id text NOT NULL,
  id text COLLATE "C" NOT NULL,
  state text NOT NULL CHECK (state IN ('open', 'closed', 'merged')),
  anchor text COLLATE "C" NOT NULL,
  merged_into text COLLATE "C",
  opened_at timestamptz NOT NULL,
  last_at timestamptz NOT NULL,
  seq bigint NOT NULL,
  PRIMARY KEY (org_id, id)
);

CREATE TABLE ledger_dm.work_members (
  org_id text NOT NULL,
  subject text COLLATE "C" NOT NULL,
  work_id text COLLATE "C" NOT NULL,
  kind text NOT NULL CHECK (kind IN ('part_of', 'touches')),
  via_key bytea,
  seq bigint NOT NULL,
  until_seq bigint,
  PRIMARY KEY (org_id, subject, work_id, seq)
);
CREATE UNIQUE INDEX work_members_primary ON ledger_dm.work_members (org_id, subject)
  WHERE kind = 'part_of' AND until_seq IS NULL;
CREATE UNIQUE INDEX work_members_current ON ledger_dm.work_members (org_id, subject, work_id)
  WHERE until_seq IS NULL;
CREATE INDEX work_members_work ON ledger_dm.work_members (org_id, work_id, subject);

CREATE TABLE ledger_dm.identity_log (
  org_id text NOT NULL,
  seq bigint NOT NULL DEFAULT nextval('ledger_dm.seq'),
  actor text NOT NULL,
  person_id text NOT NULL,
  op text NOT NULL CHECK (op IN ('assert', 'retract')),
  tier text NOT NULL CHECK (tier IN ('verified', 'extracted', 'inferred', 'confirmed', 'rejected')),
  confidence real NOT NULL,
  method text NOT NULL,
  linker_version text NOT NULL,
  decided_by text,
  PRIMARY KEY (org_id, seq)
);

CREATE TABLE ledger_dm.identities (
  org_id text NOT NULL,
  actor text NOT NULL,
  person_id text NOT NULL,
  tier text NOT NULL,
  confidence real NOT NULL,
  applied boolean NOT NULL,
  seq bigint NOT NULL,
  PRIMARY KEY (org_id, actor, person_id)
);
CREATE UNIQUE INDEX identities_applied ON ledger_dm.identities (org_id, actor) WHERE applied;
CREATE INDEX identities_person ON ledger_dm.identities (org_id, person_id, actor) WHERE applied;

CREATE TABLE ledger_dm.trigger_state (
  org_id text NOT NULL,
  trigger_id text NOT NULL,
  work_id text COLLATE "C" NOT NULL,
  holds boolean NOT NULL,
  seq bigint NOT NULL,
  PRIMARY KEY (org_id, trigger_id, work_id)
);

CREATE TABLE ledger_dm.fires (
  org_id text NOT NULL,
  trigger_id text NOT NULL,
  work_id text COLLATE "C" NOT NULL,
  cause text COLLATE "C" NOT NULL,
  op text NOT NULL CHECK (op IN ('fire', 'compensate')),
  cause_seq bigint NOT NULL,
  seq bigint NOT NULL DEFAULT nextval('ledger_dm.seq'),
  PRIMARY KEY (org_id, trigger_id, work_id, cause, op)
);
